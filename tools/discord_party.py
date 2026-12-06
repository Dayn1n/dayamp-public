#!/usr/bin/env python3
"""Launch DayAmp locally on the host port while tunneling ONLY --guest-port for Discord friends."""

from __future__ import annotations

import argparse
import ipaddress
import json
import queue
import re
import shutil
import signal
import subprocess
import sys
import threading
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SERVE_PY = ROOT / "serve.py"
HOST_RE = re.compile(r"^[A-Za-z0-9.-]+(?::([0-9]{1,5}))?$")
TRYCLOUDFLARE_RE = re.compile(r"https://([A-Za-z0-9-]+\.trycloudflare\.com)(?:/|\s|$)")


def validate_port(port: int, label: str = "port") -> int:
    if isinstance(port, bool) or not isinstance(port, int) or port < 1024 or port > 65535:
        raise ValueError(f"{label} must be an integer between 1024 and 65535 (got {port!r})")
    return port


def validate_ports(port: int, guest_port: int) -> tuple[int, int]:
    p = validate_port(port, "--port")
    gp = validate_port(guest_port, "--guest-port")
    if p == gp:
        raise ValueError(f"--port and --guest-port must differ (both were {p})")
    return p, gp


def host_without_port(host: str) -> str:
    h = str(host or "").strip()
    if ":" in h:
        h = h.rsplit(":", 1)[0]
    return h


def validate_public_host(host: str) -> str:
    cleaned = str(host or "").strip()
    m = HOST_RE.fullmatch(cleaned)
    if not m or cleaned.startswith("-") or ".." in cleaned:
        raise ValueError(f"Invalid public hostname {host!r}: expected domain[:port] with no scheme or path")
    if m.group(1) is not None:
        port_num = int(m.group(1))
        if port_num < 1 or port_num > 65535:
            raise ValueError(f"Invalid port in public host {host!r}")
    bare = host_without_port(cleaned).rstrip(".").lower()
    if not bare or bare in {"localhost", "ip6-localhost"} or bare.endswith(".localhost") or bare.endswith(".local"):
        raise ValueError(f"Public host {host!r} cannot be a local/non-routable hostname")
    try:
        ip = ipaddress.ip_address(bare)
    except ValueError:
        ip = None
    if ip is not None and (ip.is_loopback or ip.is_private or ip.is_link_local or ip.is_unspecified or ip.is_multicast):
        raise ValueError(f"Public host {host!r} cannot be a private or loopback IP address")
    if not cleaned.endswith("."):
        return cleaned
    return cleaned.rstrip(".")


def build_tailscale_funnel_cmd(guest_port: int) -> list[str]:
    """Run Tailscale Funnel in the foreground so it closes automatically when terminated."""
    gp = validate_port(guest_port, "--guest-port")
    return ["tailscale", "funnel", "--https=443", f"http://127.0.0.1:{gp}"]


def build_cloudflared_cmd(guest_port: int) -> list[str]:
    gp = validate_port(guest_port, "--guest-port")
    return ["cloudflared", "tunnel", "--no-autoupdate", "--url", f"http://127.0.0.1:{gp}"]


def parse_trycloudflare_host(line: str) -> str | None:
    m = TRYCLOUDFLARE_RE.search(str(line or ""))
    if not m:
        return None
    return validate_public_host(m.group(1))


def detect_tailscale_host(runner=None) -> str | None:
    run_fn = runner or subprocess.run
    try:
        proc = run_fn(
            ["tailscale", "status", "--json"],
            capture_output=True,
            text=True,
            timeout=5,
            check=False,
        )
    except (OSError, subprocess.SubprocessError):
        return None
    if proc.returncode != 0 or not proc.stdout:
        return None
    try:
        data = json.loads(proc.stdout)
    except json.JSONDecodeError:
        return None
    dns_name = str((data.get("Self") or {}).get("DNSName") or "").strip().rstrip(".")
    if not dns_name:
        return None
    try:
        return validate_public_host(dns_name)
    except ValueError:
        return None


def inspect_tailscale_serve_state(guest_port: int, runner=None) -> tuple[str, str | None]:
    """Fail closed if tailscale serve status cannot be verified or port 443 already has a config.

    Returns (state, detail):
      - ("clean", None): no existing Web or TCP serve config
      - ("reuse", host_note): existing handler on :443 already proxies only to 127.0.0.1:<guest_port>
      - ("conflict", reason): unknown/error state or foreign :443 config
    """
    gp = validate_port(guest_port, "--guest-port")
    run_fn = runner or subprocess.run
    try:
        proc = run_fn(
            ["tailscale", "serve", "status", "--json"],
            capture_output=True,
            text=True,
            timeout=5,
            check=False,
        )
    except (OSError, subprocess.SubprocessError) as exc:
        return "conflict", f"Could not inspect tailscale serve status ({exc}); refusing to overwrite config. Use --tunnel cloudflared."
    if proc.returncode != 0:
        msg = (proc.stderr or proc.stdout or "").strip()
        return "conflict", f"tailscale serve status failed (exit {proc.returncode}: {msg}); refusing to overwrite config."
    raw = (proc.stdout or "").strip()
    if not raw or raw == "{}":
        return "clean", None
    try:
        data = json.loads(raw)
    except json.JSONDecodeError:
        return "conflict", "Could not parse 'tailscale serve status --json'; refusing to overwrite config."
    if not isinstance(data, dict):
        return "conflict", "Unexpected tailscale serve status payload; refusing to overwrite config."
    web = data.get("Web") or {}
    tcp = data.get("TCP") or {}
    if not web and not tcp:
        return "clean", None
    expected_proxy = f"http://127.0.0.1:{gp}"
    for key, cfg in web.items():
        if key.endswith(":443"):
            handlers = (cfg or {}).get("Handlers") or {}
            root_proxy = (handlers.get("/") or {}).get("Proxy")
            if len(handlers) == 1 and root_proxy == expected_proxy:
                return "reuse", f"Reusing pre-existing tailscale serve config on {key} -> {expected_proxy}"
            return "conflict", f"Existing tailscale serve config found on {key}; refusing to overwrite it. Clear it manually or use --tunnel cloudflared."
    if any(k == "443" or k.endswith(":443") for k in tcp):
        return "conflict", "Existing tailscale TCP forward found on port 443; refusing to overwrite it. Use --tunnel cloudflared."
    return "clean", None


def build_serve_cmd(
    python_exe: str,
    serve_path: Path | str,
    port: int,
    guest_port: int,
    public_host: str | None,
    no_open: bool = False,
    presets: bool | None = None,
) -> list[str]:
    p, gp = validate_ports(port, guest_port)
    cmd = [
        str(python_exe),
        str(serve_path),
        "--port",
        str(p),
        "--guest-port",
        str(gp),
        "--require-pin",
    ]
    if no_open:
        cmd.append("--no-open")
    if presets is True:
        cmd.append("--presets")
    elif presets is False:
        cmd.append("--no-presets")
    if public_host:
        validated = validate_public_host(public_host)
        cmd.extend([
            "--allow-host",
            host_without_port(validated),
            "--public-url",
            f"https://{validated}/",
        ])
    return cmd


def choose_tunnel_mode(requested: str, has_cloudflared: bool, has_tailscale: bool) -> str:
    if requested != "auto":
        return requested
    if has_cloudflared:
        return "cloudflared"
    if has_tailscale:
        return "tailscale"
    return "none"


def build_plan(args: argparse.Namespace) -> dict:
    port, guest_port = validate_ports(args.port, args.guest_port)
    has_cf = bool(shutil.which("cloudflared"))
    has_ts = bool(shutil.which("tailscale"))
    ts_host = detect_tailscale_host() if has_ts else None
    mode = choose_tunnel_mode(args.tunnel, has_cf, bool(has_ts and ts_host))

    public_host = validate_public_host(args.public_host) if args.public_host else None
    if mode == "tailscale" and not public_host:
        public_host = ts_host

    tunnel_cmd: list[str] | None = None
    if mode == "tailscale":
        tunnel_cmd = build_tailscale_funnel_cmd(guest_port)
    elif mode == "cloudflared":
        tunnel_cmd = build_cloudflared_cmd(guest_port)

    serve_cmd = build_serve_cmd(
        sys.executable,
        SERVE_PY,
        port,
        guest_port,
        public_host,
        no_open=args.no_open,
        presets=args.presets,
    )
    return {
        "mode": mode,
        "port": port,
        "guest_port": guest_port,
        "public_host": public_host,
        "tunnel_cmd": tunnel_cmd,
        "serve_cmd": serve_cmd,
    }


def _print_discord_banner(port: int, guest_port: int, public_host: str | None, mode: str) -> None:
    guest_url = f"https://{public_host}/" if public_host else f"http://127.0.0.1:{guest_port}/"
    print("")
    print("=== DayAmp Discord Party Launcher ===")
    print(f"Host app (local ONLY, never tunneled): http://127.0.0.1:{port}/")
    print(f"Guest portal (PIN required):           {guest_url}  (tunnel={mode}, local port={guest_port})")
    print("Discord steps:")
    print("  1. Join your Discord Voice Channel and share the DayAmp browser window (enable Tab/Application Audio).")
    print("  2. Open Whose Line Hoedown, Jeopardy!, Trivia, Songless, or Sing Stage in DayAmp.")
    print("  3. Click 'Host Room (Phone / Discord)' -> 'Copy Discord Invite' and paste it into Discord chat.")
    print("Press Ctrl+C to shut down DayAmp and close the guest tunnel.")
    print("")


def _pump_pipe_to_queue(stream, q: queue.Queue[str | None]) -> None:
    """Continuously drain process output so pipe buffer never fills and blocks the child."""
    try:
        for line in iter(stream.readline, ""):
            q.put(line)
            if q.qsize() > 200:
                try:
                    q.get_nowait()
                except queue.Empty:
                    pass
    except OSError:
        pass
    finally:
        try:
            q.put(None)
        except Exception:
            pass
        try:
            stream.close()
        except OSError:
            pass


def _stop_proc(proc: subprocess.Popen | None) -> None:
    if proc is None or proc.poll() is not None:
        return
    try:
        proc.terminate()
        proc.wait(timeout=3)
    except subprocess.TimeoutExpired:
        try:
            proc.kill()
            proc.wait(timeout=2)
        except OSError:
            pass
    except OSError:
        pass


def _start_cloudflared_guest_tunnel(guest_port: int, timeout_s: float = 20.0) -> tuple[subprocess.Popen, str]:
    cmd = build_cloudflared_cmd(guest_port)
    try:
        proc = subprocess.Popen(
            cmd,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            bufsize=1,
        )
    except OSError as exc:
        raise RuntimeError(f"Failed to launch cloudflared ({exc})") from exc

    assert proc.stdout is not None
    q: queue.Queue[str | None] = queue.Queue()
    reader = threading.Thread(target=_pump_pipe_to_queue, args=(proc.stdout, q), daemon=True)
    reader.start()

    deadline = time.monotonic() + timeout_s
    seen_lines: list[str] = []
    try:
        while True:
            rem = deadline - time.monotonic()
            if rem <= 0:
                break
            try:
                line = q.get(timeout=min(0.25, rem))
            except queue.Empty:
                if proc.poll() is not None:
                    break
                continue
            if line is None:
                break
            seen_lines.append(line.strip())
            host = parse_trycloudflare_host(line)
            if host:
                return proc, host
    except BaseException:
        _stop_proc(proc)
        raise

    rc = proc.poll()
    if rc is None:
        _stop_proc(proc)
        raise RuntimeError("Timed out waiting for cloudflared *.trycloudflare.com guest URL")
    tail = " | ".join(seen_lines[-4:])
    raise RuntimeError(f"cloudflared exited early ({rc}): {tail}")


def _start_tailscale_guest_tunnel(guest_port: int) -> subprocess.Popen:
    cmd = build_tailscale_funnel_cmd(guest_port)
    try:
        proc = subprocess.Popen(
            cmd,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            bufsize=1,
        )
    except OSError as exc:
        raise RuntimeError(f"Failed to launch tailscale funnel ({exc})") from exc

    assert proc.stdout is not None
    q: queue.Queue[str | None] = queue.Queue()
    reader = threading.Thread(target=_pump_pipe_to_queue, args=(proc.stdout, q), daemon=True)
    reader.start()
    try:
        time.sleep(0.35)
        rc = proc.poll()
        if rc is not None:
            lines: list[str] = []
            while not q.empty():
                item = q.get_nowait()
                if item:
                    lines.append(item.strip())
            raise RuntimeError(f"tailscale funnel exited early ({rc}): {' | '.join(lines[-4:])}")
        return proc
    except BaseException:
        _stop_proc(proc)
        raise


def _run_live(args: argparse.Namespace) -> int:
    port, guest_port = validate_ports(args.port, args.guest_port)
    has_cf = bool(shutil.which("cloudflared"))
    has_ts = bool(shutil.which("tailscale"))
    ts_host = detect_tailscale_host() if has_ts else None
    mode = args.tunnel
    if mode == "auto":
        mode = choose_tunnel_mode("auto", has_cf, bool(has_ts and ts_host))
        if mode == "none":
            print(
                "Error: No supported public tunnel found (neither 'cloudflared' nor an active 'tailscale' node).\n"
                "Install cloudflared (Quick Tunnel) or sign in to Tailscale, or pass --tunnel none --public-host <host>.",
                file=sys.stderr,
            )
            return 2

    tunnel_proc: subprocess.Popen | None = None
    serve_proc: subprocess.Popen | None = None
    public_host = validate_public_host(args.public_host) if args.public_host else None

    def cleanup() -> None:
        _stop_proc(serve_proc)
        _stop_proc(tunnel_proc)

    def on_sig(signum, _frame) -> None:
        raise KeyboardInterrupt(f"signal {signum}")

    prev_int = signal.signal(signal.SIGINT, on_sig)
    prev_term = signal.signal(signal.SIGTERM, on_sig)
    try:
        if mode == "cloudflared":
            print(f"Starting cloudflared guest tunnel -> http://127.0.0.1:{guest_port} ...")
            tunnel_proc, detected_host = _start_cloudflared_guest_tunnel(guest_port)
            public_host = public_host or detected_host
        elif mode == "tailscale":
            ts_state, detail = inspect_tailscale_serve_state(guest_port)
            if ts_state == "conflict":
                print(f"Error: {detail}", file=sys.stderr)
                return 2
            if not public_host:
                public_host = ts_host or detect_tailscale_host()
            if not public_host:
                print("Error: tailscale node DNS name unavailable (pass --public-host or check 'tailscale status').", file=sys.stderr)
                return 2
            if ts_state == "reuse":
                print(detail)
            else:
                tunnel_proc = _start_tailscale_guest_tunnel(guest_port)

        serve_cmd = build_serve_cmd(
            sys.executable,
            SERVE_PY,
            port,
            guest_port,
            public_host,
            no_open=args.no_open,
            presets=args.presets,
        )
        _print_discord_banner(port, guest_port, public_host, mode)
        try:
            serve_proc = subprocess.Popen(serve_cmd)
        except OSError as exc:
            print(f"Error launching serve.py: {exc}", file=sys.stderr)
            return 2
        return serve_proc.wait()
    except KeyboardInterrupt:
        print("\nShutting down DayAmp Discord party server...")
        return 0
    except RuntimeError as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 2
    finally:
        cleanup()
        signal.signal(signal.SIGINT, prev_int)
        signal.signal(signal.SIGTERM, prev_term)


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    ap = argparse.ArgumentParser(
        description="Launch DayAmp for Discord Game Night (tunnels ONLY --guest-port with --require-pin).",
    )
    ap.add_argument("--port", type=int, default=8600, help="Local host UI port (default: 8600)")
    ap.add_argument("--guest-port", type=int, default=8601, help="Guest-only portal port to tunnel (default: 8601)")
    ap.add_argument("--tunnel", choices=("auto", "tailscale", "cloudflared", "none"), default="auto",
                    help="Public tunnel provider for --guest-port only (default: auto)")
    ap.add_argument("--public-host", default="", help="Override public HTTPS hostname[:port] for --public-url")
    ap.add_argument("--no-open", action="store_true", help="Pass --no-open to serve.py")
    presets_grp = ap.add_mutually_exclusive_group()
    presets_grp.add_argument("--presets", dest="presets", action="store_const", const=True, default=None,
                             help="Pass --presets to serve.py")
    presets_grp.add_argument("--no-presets", dest="presets", action="store_const", const=False,
                             help="Pass --no-presets to serve.py")
    ap.add_argument("--dry-run", action="store_true", help="Validate config and print planned commands as JSON")
    return ap.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    try:
        if args.dry_run:
            plan = build_plan(args)
            print(json.dumps(plan, indent=2))
            return 0
        return _run_live(args)
    except ValueError as exc:
        print(f"Configuration error: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
