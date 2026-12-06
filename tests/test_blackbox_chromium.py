"""Headless Chromium (CDP) blackbox E2E browser tests for DayAmp (never imports serve.py)."""
import base64
import hashlib
import http.client
import json
import os
import pathlib
import re
import shutil
import socket
import struct
import subprocess
import sys
import tempfile
import time
import unittest
import urllib.parse

ROOT = pathlib.Path(__file__).resolve().parent.parent
SERVE_PY = ROOT / "serve.py"


def find_chromium_bin():
    env_bin = os.environ.get("DAYAMP_CHROMIUM_BIN")
    if env_bin and os.path.isfile(env_bin) and os.access(env_bin, os.X_OK):
        return env_bin
    for name in ("chromium", "chromium-browser", "google-chrome", "google-chrome-stable"):
        found = shutil.which(name)
        if found:
            return found
    cft = pathlib.Path.home() / ".local" / "share" / "chrome-for-testing" / "chrome-linux64" / "chrome"
    if cft.is_file() and os.access(cft, os.X_OK):
        return str(cft)
    return None


CHROMIUM_BIN = find_chromium_bin()
SKIP_CHROMIUM = os.environ.get("DAYAMP_SKIP_CHROMIUM") == "1"


def _free_port():
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def _http_req(port, method, path, body=None, headers=None):
    conn = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
    try:
        conn.request(method, path, body=body, headers=headers or {})
        r = conn.getresponse()
        return r.status, r.read()
    finally:
        conn.close()


class CdpClient:
    """Minimal stdlib RFC 6455 WebSocket + Chrome DevTools Protocol client."""

    _WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"

    def __init__(self, ws_url, timeout=15.0):
        u = urllib.parse.urlsplit(ws_url)
        host = u.hostname or "127.0.0.1"
        port = u.port or 80
        path = u.path or "/"
        if u.query:
            path += "?" + u.query

        self.timeout = timeout
        self.sock = socket.create_connection((host, port), timeout=timeout)
        self.sock.settimeout(timeout)
        self._buf = bytearray()
        self._next_id = 1
        self._req_urls = {}
        self.exceptions = []
        self.console_errors = []
        self.failed_requests = []

        key = base64.b64encode(os.urandom(16)).decode("ascii")
        req = (
            f"GET {path} HTTP/1.1\r\n"
            f"Host: {host}:{port}\r\n"
            f"Upgrade: websocket\r\n"
            f"Connection: Upgrade\r\n"
            f"Sec-WebSocket-Key: {key}\r\n"
            f"Sec-WebSocket-Version: 13\r\n\r\n"
        ).encode("ascii")
        self.sock.sendall(req)

        while b"\r\n\r\n" not in self._buf:
            chunk = self.sock.recv(8192)
            if not chunk:
                raise EOFError("CDP WebSocket handshake EOF")
            self._buf.extend(chunk)
        sep = self._buf.index(b"\r\n\r\n")
        hdr_bytes = bytes(self._buf[:sep])
        del self._buf[: sep + 4]

        lines = hdr_bytes.decode("latin1").split("\r\n")
        if " 101 " not in lines[0]:
            raise RuntimeError(f"CDP WebSocket handshake failed: {lines[0]}")
        hdrs = {}
        for ln in lines[1:]:
            if ":" in ln:
                k, v = ln.split(":", 1)
                hdrs[k.strip().lower()] = v.strip()
        expected = base64.b64encode(
            hashlib.sha1((key + self._WS_GUID).encode("ascii")).digest()
        ).decode("ascii")
        if hdrs.get("sec-websocket-accept") != expected:
            raise RuntimeError("Invalid Sec-WebSocket-Accept from CDP")

        for domain in ("Page.enable", "Runtime.enable", "Network.enable", "Log.enable"):
            self.cmd(domain)

    def _read_exact(self, n):
        while len(self._buf) < n:
            chunk = self.sock.recv(max(8192, n - len(self._buf)))
            if not chunk:
                raise EOFError("CDP WebSocket closed unexpectedly")
            self._buf.extend(chunk)
        out = bytes(self._buf[:n])
        del self._buf[:n]
        return out

    def _ws_send(self, opcode, data):
        mask = os.urandom(4)
        length = len(data)
        hdr = bytearray([0x80 | (opcode & 0x0F)])
        if length < 126:
            hdr.append(0x80 | length)
        elif length < 65536:
            hdr.append(0x80 | 126)
            hdr.extend(struct.pack("!H", length))
        else:
            hdr.append(0x80 | 127)
            hdr.extend(struct.pack("!Q", length))
        hdr.extend(mask)
        masked = bytes(b ^ mask[i & 3] for i, b in enumerate(data))
        self.sock.sendall(bytes(hdr) + masked)

    def _ws_recv_msg(self):
        chunks = []
        msg_opcode = None
        while True:
            b1, b2 = self._read_exact(2)
            fin = bool(b1 & 0x80)
            opcode = b1 & 0x0F
            masked = bool(b2 & 0x80)
            length = b2 & 0x7F
            if length == 126:
                (length,) = struct.unpack("!H", self._read_exact(2))
            elif length == 127:
                (length,) = struct.unpack("!Q", self._read_exact(8))
            mask = self._read_exact(4) if masked else None
            payload = self._read_exact(length) if length else b""
            if mask:
                payload = bytes(b ^ mask[i & 3] for i, b in enumerate(payload))
            if opcode == 0x8:  # Close
                try:
                    self._ws_send(0x8, payload[:2])
                except OSError:
                    pass
                raise EOFError("CDP WebSocket closed by browser")
            if opcode == 0x9:  # Ping -> Pong
                self._ws_send(0xA, payload)
                continue
            if opcode == 0xA:  # Pong
                continue
            if msg_opcode is None:
                msg_opcode = opcode
            chunks.append(payload)
            if fin:
                break
        data = b"".join(chunks)
        return json.loads(data.decode("utf-8")) if msg_opcode == 0x1 else {}

    def _record_event(self, msg):
        method = msg.get("method")
        if not method:
            return
        params = msg.get("params") or {}
        if method == "Runtime.exceptionThrown":
            details = params.get("exceptionDetails") or {}
            exc = details.get("exception") or {}
            text = exc.get("description") or exc.get("value") or details.get("text") or repr(details)
            self.exceptions.append(f"{text} ({details.get('url', '')}:{details.get('lineNumber', '')})")
        elif method == "Runtime.consoleAPICalled" and params.get("type") == "error":
            parts = []
            for arg in params.get("args") or []:
                parts.append(str(arg.get("value") if "value" in arg else arg.get("description", arg.get("type", ""))))
            self.console_errors.append(" ".join(parts) or "console.error")
        elif method == "Log.entryAdded":
            entry = params.get("entry") or {}
            if entry.get("level") == "error" and entry.get("source") != "network":
                self.console_errors.append(f"[{entry.get('source', 'log')}] {entry.get('text', '')}")
        elif method == "Network.requestWillBeSent":
            req_id = params.get("requestId")
            url = (params.get("request") or {}).get("url", "")
            if req_id and url:
                self._req_urls[req_id] = url
        elif method == "Network.loadingFailed":
            url = self._req_urls.get(params.get("requestId"), "")
            err = params.get("errorText", "")
            if params.get("canceled") or err == "net::ERR_ABORTED":
                return
            if "127.0.0.1" in url or "localhost" in url:
                self.failed_requests.append(f"loadingFailed {err} {url}")
        elif method == "Network.responseReceived":
            resp = params.get("response") or {}
            status = int(resp.get("status") or 0)
            url = resp.get("url", "")
            if status >= 400 and ("127.0.0.1" in url or "localhost" in url):
                p = urllib.parse.urlsplit(url).path
                if p in ("/", "/index.html") or p.startswith("/src/") or p.startswith("/vendor/"):
                    self.failed_requests.append(f"HTTP {status} {url}")

    def cmd(self, method, params=None, timeout=None):
        cid = self._next_id
        self._next_id += 1
        self._ws_send(0x1, json.dumps({"id": cid, "method": method, "params": params or {}}).encode("utf-8"))
        deadline = time.monotonic() + (timeout or self.timeout)
        while True:
            rem = deadline - time.monotonic()
            if rem <= 0:
                raise TimeoutError(f"CDP command {method} timed out")
            self.sock.settimeout(rem)
            try:
                msg = self._ws_recv_msg()
            finally:
                self.sock.settimeout(self.timeout)
            if msg.get("id") == cid:
                if "error" in msg:
                    raise RuntimeError(f"CDP error in {method}: {msg['error']!r}")
                return msg.get("result") or {}
            self._record_event(msg)

    def drain_events(self, wait_sec=0.12):
        deadline = time.monotonic() + wait_sec
        while True:
            rem = deadline - time.monotonic()
            if rem <= 0:
                break
            self.sock.settimeout(min(0.05, rem))
            try:
                msg = self._ws_recv_msg()
            except (TimeoutError, socket.timeout):
                continue
            finally:
                self.sock.settimeout(self.timeout)
            self._record_event(msg)

    def reset_diagnostics(self):
        self.drain_events(0.05)
        self.exceptions.clear()
        self.console_errors.clear()
        self.failed_requests.clear()

    def assert_clean(self, tc, wait_sec=0.15):
        self.drain_events(wait_sec)
        tc.assertEqual(self.exceptions, [], f"Uncaught JS exceptions: {self.exceptions}")
        tc.assertEqual(self.console_errors, [], f"Console/log errors: {self.console_errors}")
        tc.assertEqual(self.failed_requests, [], f"Failed static asset requests: {self.failed_requests}")

    def navigate(self, url):
        res = self.cmd("Page.navigate", {"url": url})
        if res.get("errorText"):
            raise RuntimeError(f"Navigation to {url} failed: {res['errorText']}")
        return res

    def set_viewport(self, width, height, mobile=False):
        self.cmd(
            "Emulation.setDeviceMetricsOverride",
            {
                "width": int(width),
                "height": int(height),
                "deviceScaleFactor": 1,
                "mobile": bool(mobile),
            },
        )
        self.eval_js("window.dispatchEvent(new Event('resize'));")

    def eval_js(self, body, await_promise=False):
        expr = f"(function(){{\n{body}\n}})()"
        res = self.cmd(
            "Runtime.evaluate",
            {
                "expression": expr,
                "returnByValue": True,
                "awaitPromise": bool(await_promise),
            },
        )
        if "exceptionDetails" in res:
            details = res["exceptionDetails"]
            exc = details.get("exception") or {}
            raise RuntimeError(f"eval_js threw: {exc.get('description') or details.get('text') or details!r}")
        return (res.get("result") or {}).get("value")

    page_js = eval_js

    def click_point(self, x, y):
        x, y = float(x), float(y)
        self.cmd("Input.dispatchMouseEvent", {"type": "mouseMoved", "x": x, "y": y})
        self.cmd("Input.dispatchMouseEvent", {"type": "mousePressed", "x": x, "y": y, "button": "left", "clickCount": 1})
        self.cmd("Input.dispatchMouseEvent", {"type": "mouseReleased", "x": x, "y": y, "button": "left", "clickCount": 1})

    def screenshot(self, path):
        res = self.cmd("Page.captureScreenshot", {"format": "png", "fromSurface": True})
        pathlib.Path(path).write_bytes(base64.b64decode(res["data"]))

    def wait_until(self, predicate, timeout=12.0, step=0.12, desc="condition"):
        deadline = time.monotonic() + timeout
        last = None
        while time.monotonic() < deadline:
            last = predicate()
            if last:
                return last
            time.sleep(step)
        raise AssertionError(f"Timed out waiting for {desc} (last={last!r})")

    def close(self):
        try:
            self.cmd("Browser.close")
        except Exception:
            pass
        try:
            self.sock.close()
        except Exception:
            pass


class ChromiumSession:
    """Starts headless Chromium + connects CdpClient using short /tmp socket paths."""

    def __init__(self, width=1280, height=840, allow_autoplay=True):
        self.width = width
        self.height = height
        self.allow_autoplay = allow_autoplay
        self.prof_dir = None
        self.stderr_file = None
        self.proc = None
        self.client = None

    def __enter__(self):
        short_tmp = "/tmp" if os.path.isdir("/tmp") and os.access("/tmp", os.W_OK) else None
        self.prof_dir = tempfile.mkdtemp(prefix="dcr_", dir=short_tmp)
        self.stderr_file = tempfile.TemporaryFile(mode="w+", dir=short_tmp)
        cdp_port = _free_port()
        cmd = [
            CHROMIUM_BIN,
            "--headless=new",
            f"--remote-debugging-port={cdp_port}",
            "--remote-allow-origins=*",
            f"--user-data-dir={self.prof_dir}",
            "--no-first-run",
            "--no-default-browser-check",
            "--disable-background-networking",
            "--disable-sync",
            "--disable-extensions",
            "--disable-dev-shm-usage",
            "--no-proxy-server",
            "--disable-gpu",
            "--use-gl=angle",
            "--use-angle=swiftshader",
            "--enable-unsafe-swiftshader",
            f"--window-size={self.width},{self.height}",
        ]
        if self.allow_autoplay:
            cmd.append("--autoplay-policy=no-user-gesture-required")
        env = dict(os.environ)
        if short_tmp:
            env["TMPDIR"] = short_tmp
        self.proc = subprocess.Popen(
            cmd,
            env=env,
            stdout=subprocess.DEVNULL,
            stderr=self.stderr_file,
        )

        ws_url = None
        deadline = time.monotonic() + 15.0
        while time.monotonic() < deadline:
            if self.proc.poll() is not None:
                self.stderr_file.seek(0)
                raise RuntimeError(
                    f"Chromium exited early ({self.proc.returncode}): {self.stderr_file.read()[:1500]}"
                )
            try:
                st, raw = _http_req(cdp_port, "GET", "/json/list")
                if st == 200:
                    targets = json.loads(raw.decode("utf-8"))
                    pages = [t for t in targets if t.get("type") == "page" and t.get("webSocketDebuggerUrl")]
                    if pages:
                        ws_url = pages[0]["webSocketDebuggerUrl"]
                        break
            except Exception:
                pass
            time.sleep(0.1)
        if not ws_url:
            raise RuntimeError("Chromium CDP endpoint did not become ready")

        self.client = CdpClient(ws_url, timeout=15.0)
        self.client.set_viewport(self.width, self.height, mobile=False)
        return self.client

    def __exit__(self, exc_type, exc, tb):
        if self.client is not None:
            self.client.close()
            self.client = None
        if self.proc is not None and self.proc.poll() is None:
            self.proc.terminate()
            try:
                self.proc.wait(timeout=4)
            except subprocess.TimeoutExpired:
                self.proc.kill()
                self.proc.wait(timeout=2)
        self.proc = None
        if self.stderr_file is not None:
            try:
                self.stderr_file.close()
            except Exception:
                pass
            self.stderr_file = None
        if self.prof_dir:
            shutil.rmtree(self.prof_dir, ignore_errors=True)
            self.prof_dir = None


def _start_serve(serve_script=SERVE_PY, cwd=ROOT, guest_port=None, require_pin=False):
    port = _free_port()
    cmd = [sys.executable, str(serve_script), "--no-open", "--port", str(port)]
    if guest_port is not None:
        cmd.extend(["--guest-port", str(guest_port)])
    if require_pin:
        cmd.append("--require-pin")
    proc = subprocess.Popen(cmd, cwd=str(cwd), stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True)
    deadline = time.monotonic() + 10.0
    while time.monotonic() < deadline:
        if proc.poll() is not None:
            err = proc.stderr.read() if proc.stderr else ""
            raise RuntimeError(f"serve.py exited early ({proc.returncode}): {err}")
        try:
            st, _ = _http_req(port, "GET", "/api/version")
            if st == 200:
                if guest_port is not None:
                    sg, _ = _http_req(guest_port, "GET", "/")
                    if sg != 200:
                        time.sleep(0.06)
                        continue
                return port, proc
        except OSError:
            pass
        time.sleep(0.08)
    proc.terminate()
    proc.wait(timeout=4)
    raise RuntimeError("serve.py did not become ready in time")


def _stop_proc(proc):
    if proc is None:
        return
    if proc.poll() is None:
        proc.terminate()
        try:
            proc.wait(timeout=4)
        except subprocess.TimeoutExpired:
            proc.kill()
            proc.wait(timeout=2)
    if proc.stderr:
        try:
            proc.stderr.close()
        except Exception:
            pass


@unittest.skipIf(SKIP_CHROMIUM, "DAYAMP_SKIP_CHROMIUM=1")
@unittest.skipUnless(CHROMIUM_BIN, "chromium not installed")
class ChromiumBlackboxBrowserTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        assert "serve" not in globals(), "blackbox chromium test must not import serve"
        cls.srv_proc = None
        cls.session = None
        cls.client = None
        try:
            cls.srv_port, cls.srv_proc = _start_serve()
            cls.session = ChromiumSession(width=1280, height=840, allow_autoplay=True)
            cls.client = cls.session.__enter__()
        except Exception:
            cls.tearDownClass()
            raise

    @classmethod
    def tearDownClass(cls):
        if cls.session is not None:
            cls.session.__exit__(None, None, None)
            cls.session = None
            cls.client = None
        _stop_proc(cls.srv_proc)
        cls.srv_proc = None

    def setUp(self):
        self.assertNotIn("serve", globals())
        self.client.reset_diagnostics()

    def _boot_desktop(self):
        c = self.client
        c.navigate("about:blank")
        c.reset_diagnostics()
        c.set_viewport(1280, 840, mobile=False)
        c.navigate(f"http://127.0.0.1:{self.srv_port}/")
        c.wait_until(
            lambda: c.eval_js(
                "return typeof openSettings === 'function' && typeof openJump === 'function' "
                "&& typeof nextTheme === 'function' && !!document.querySelector('#setup')?.classList.contains('show');"
            ),
            timeout=15.0,
            desc="Chromium desktop boot and initial setup dialog",
        )
        return c

    def _dismiss_setup(self, c):
        c.eval_js(
            "for (let i = 0; i < 3; i++) {"
            "  if (!document.querySelector('#setup')?.classList.contains('show')) break;"
            "  if (typeof closeSetupModal === 'function') closeSetupModal();"
            "  else document.querySelector('#cl')?.click();"
            "}"
        )

    def test_chromium_desktop_boot_webgl_themes_and_mobile_layout(self):
        c = self._boot_desktop()
        c.set_viewport(1280, 800, mobile=False)

        boot = c.eval_js(
            "const wins = ['#main','#eq','#pl','#viz','#stp','#tun','#atl'].every(s => !!document.querySelector(s));"
            "const src = performance.getEntriesByType('resource').filter(e => e.name.includes('/src/'));"
            "const bad = src.filter(e => e.responseStatus >= 400).map(e => e.name);"
            "const cv = document.createElement('canvas');"
            "const gl = !!(cv.getContext('webgl2') || cv.getContext('webgl'));"
            "return { wins, total: src.length, bad, gl };"
        )
        self.assertTrue(boot["wins"], boot)
        self.assertGreaterEqual(boot["total"], 18, boot)
        self.assertEqual(boot["bad"], [], boot)
        self.assertTrue(boot["gl"], "Expected SwiftShader WebGL/WebGL2 support in headless Chromium")

        self._dismiss_setup(c)
        c.eval_js("applyTheme('steel'); if (typeof showWin === 'function') showWin('viz', true); if (typeof place === 'function') place();")
        viz = c.eval_js(
            "const mdc = document.querySelector('#mdc')?.getBoundingClientRect();"
            "const mdo = document.querySelector('#mdo')?.getBoundingClientRect();"
            "const vw = Math.max(mdc ? mdc.width : 0, mdo ? mdo.width : 0);"
            "const vh = Math.max(mdc ? mdc.height : 0, mdo ? mdo.height : 0);"
            "return { sw: document.documentElement.scrollWidth, iw: innerWidth, vw, vh, cls: document.body.className, pn: document.querySelector('#pname')?.textContent || '', hole: document.querySelector('#vizhole')?.getBoundingClientRect()?.width || 0 };"
        )
        self.assertLessEqual(viz["sw"], viz["iw"] + 1, viz)
        self.assertGreater(viz["vw"], 100, viz)
        self.assertGreater(viz["vh"], 50, viz)
        c.screenshot("/tmp/chromium_dark.png")

        c.eval_js("applyTheme('daycast');")
        time.sleep(0.15)
        light = c.eval_js("return { th: document.body.dataset.theme, sw: document.documentElement.scrollWidth, iw: innerWidth };")
        self.assertEqual(light["th"], "daycast")
        self.assertLessEqual(light["sw"], light["iw"] + 1, light)
        c.screenshot("/tmp/chromium_daycast.png")

        c.set_viewport(390, 844, mobile=True)
        mob = c.wait_until(
            lambda: c.eval_js(
                "if (!document.body.classList.contains('phone')) return null;"
                "return { sw: document.documentElement.scrollWidth, iw: innerWidth };"
            ),
            timeout=6.0,
            desc="Chromium phone layout settlement (390x844)",
        )
        self.assertLessEqual(mob["sw"], mob["iw"] + 1, mob)
        c.screenshot("/tmp/chromium_mobile_390.png")

        c.eval_js("applyTheme('steel');")
        c.set_viewport(1280, 840, mobile=False)
        c.assert_clean(self)

    def test_chromium_autochart_from_audio_and_sing_stage_e2e(self):
        c = self._boot_desktop()
        try:
            c.eval_js("""
                if (typeof closeSetupModal === 'function') closeSetupModal();
                const sr = 22050, dur = 3.2, N = Math.floor(sr * dur);
                const bytes = 44 + N * 4;
                const ab = new ArrayBuffer(bytes), dv = new DataView(ab);
                const wr = (off, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(off + i, s.charCodeAt(i)); };
                wr(0, 'RIFF'); dv.setUint32(4, bytes - 8, true); wr(8, 'WAVE');
                wr(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 2, true);
                dv.setUint32(24, sr, true); dv.setUint32(28, sr * 4, true); dv.setUint16(32, 4, true); dv.setUint16(34, 16, true);
                wr(36, 'data'); dv.setUint32(40, N * 4, true);
                for (let i = 0; i < N; i++) {
                  const t = i / sr;
                  const f = t < 0.8 ? 261.63 : t < 1.6 ? 329.63 : t < 2.4 ? 392.00 : 523.25;
                  const v = 0.45 * Math.sin(2 * Math.PI * f * t);
                  const side = 0.8 * Math.sin(2 * Math.PI * 440.0 * t);
                  const l = Math.max(-1, Math.min(1, v + side));
                  const r = Math.max(-1, Math.min(1, v));
                  dv.setInt16(44 + i * 4, Math.round(l * 32767), true);
                  dv.setInt16(44 + i * 4 + 2, Math.round(r * 32767), true);
                }
                const fObj = new File([ab], 'AutoSong.wav', { type: 'audio/wav' });
                loc.q = [{ name: 'AutoSong.wav', artists: 'Synth', uri: 'local:autochart_cr', file: fObj, isMidi: false }];
                loc.i = 0; loc.on = true;
                S.track = { uri: 'local:autochart_cr', id: 'autochart_cr', name: 'AutoSong', artists: 'Synth', local: true };
                lyrFor = S.track.uri;
                lyr = { synced: true, lines: [
                  { t: 100, text: 'First note low' },
                  { t: 900, text: 'Middle note climbs' },
                  { t: 1700, text: 'Fifth interval high' },
                  { t: 2500, text: 'Octave top glow' }
                ] };
                singChartBuilderOpen();
            """)
            c.wait_until(lambda: c.eval_js("return !!document.getElementById('scb_auto_local');"), timeout=6.0, desc="#scb_auto_local visible")
            c.eval_js("document.getElementById('scb_auto_local').click();")
            res = c.wait_until(
                lambda: c.eval_js(
                    "const st = document.getElementById('scb_stat')?.textContent || '';"
                    "return st.includes('AUDIO SYNC') ? st : null;"
                ),
                timeout=12.0,
                desc="Chromium Auto-Chart completes with AUDIO SYNC",
            )
            self.assertIn("AUDIO SYNC", res)
            c.eval_js("document.getElementById('scb_oct_up').click(); document.getElementById('scb_off_up').click();")
            polish = c.eval_js(
                "const cv = document.getElementById('scb_prev');"
                "const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;"
                "let painted = 0;"
                "for (let i = 0; i < d.length; i += 4) {"
                "  if (d[i] > 30 || d[i+1] > 40 || d[i+2] > 60) painted++;"
                "}"
                "return { st: document.getElementById('scb_stat')?.textContent || '', painted };"
            )
            self.assertIn("Oct +1", polish["st"])
            self.assertIn("+100ms", polish["st"])
            self.assertGreater(polish["painted"], 40, polish)
            c.screenshot("/tmp/chromium_autochart.png")

            c.eval_js("document.getElementById('scb_use').click();")
            stage = c.wait_until(
                lambda: c.eval_js(
                    "return document.body.classList.contains('sngstage') && sng.chart?.source === 'audio' "
                    "? { notes: sng.chart.notes.length, hasLyrics: !!sng.chart.hasLyrics } : null;"
                ),
                timeout=8.0,
                desc="Chromium Auto-Chart launches Sing Stage",
            )
            self.assertGreaterEqual(stage["notes"], 8, stage)
            self.assertTrue(stage["hasLyrics"], stage)
            c.assert_clean(self)
        finally:
            try:
                c.eval_js(
                    "try{setSingStage(false);}catch{} try{closeSetupModal();}catch{} "
                    "try{kvDb('del','sing:local:autochart_cr');}catch{} "
                    "try{loc.q=[];loc.i=-1;loc.on=false;S.track=null;lyr=null;lyrFor='';sng.chart=null;sng.uri='';}catch{}"
                )
            except Exception:
                pass

    def test_chromium_interactive_surfaces_piano_visuals_daydeck(self):
        c = self._boot_desktop()
        try:
            self._dismiss_setup(c)

            # 1. Virtual Piano 88-key + BPM 168 + playback
            c.eval_js("virtualPianoOpen();")
            c.wait_until(
                lambda: c.eval_js("return document.querySelectorAll('#vp_keys .vp_k').length === 61 && !!document.querySelector('#vp_88');"),
                timeout=8.0,
                desc="Chromium Virtual Piano open",
            )
            vp = c.eval_js(
                "document.querySelector('#vp_88').click();"
                "const keys = [...document.querySelectorAll('#vp_keys .vp_k')].map(k => Number(k.dataset.m));"
                "const bpmIn = document.querySelector('#vp_bpm');"
                "bpmIn.value = '168'; bpmIn.dispatchEvent(new Event('input', { bubbles: true })); bpmIn.dispatchEvent(new Event('change', { bubbles: true }));"
                "document.querySelector('#vp_play').click();"
                "return { n: keys.length, lo: Math.min(...keys), hi: Math.max(...keys), bpm: vpSt.bpm };"
            )
            self.assertEqual((vp["n"], vp["lo"], vp["hi"], vp["bpm"]), (88, 21, 108, 168), vp)
            c.wait_until(lambda: c.eval_js("return midiPl.playing && midiPosSec() > 0.1;"), timeout=5.0, desc="Chromium Virtual Piano plays")
            c.eval_js("document.querySelector('#vp_play')?.click(); if (typeof closeSetupModal === 'function') closeSetupModal();")

            # 2. Visuals Hub (MUGEN -> Cyber -> MilkDrop) + Scrapbook Studio
            c.eval_js("showWin('viz', true); place(); document.querySelector('#vs_mugen').click();")
            c.wait_until(lambda: c.eval_js("return !!mgb.on;"), timeout=6.0, desc="Visuals Hub switches to MUGEN in Chromium")
            c.eval_js("document.querySelector('#vs_cyber').click();")
            c.wait_until(lambda: c.eval_js("return !!cyber.on;"), timeout=5.0, desc="Visuals Hub switches to 3D Gibson in Chromium")
            c.eval_js("document.querySelector('#vs_milk').click();")
            c.wait_until(lambda: c.eval_js("return !cyber.on && !mgb.on;"), timeout=5.0, desc="Visuals Hub returns to MilkDrop in Chromium")

            c.eval_js("photoStudioOpen();")
            c.wait_until(
                lambda: c.eval_js("return !!document.querySelector('#setup')?.classList.contains('show') && !!document.querySelector('#phs_prev');"),
                timeout=5.0,
                desc="Scrapbook Studio opens in Chromium",
            )
            self._dismiss_setup(c)

            # 3. DayDeck WAV load + playback speed + DayEQ menu
            dd = c.eval_js("""
                const sr = 22050, frames = sr, bytes = 44 + frames * 2;
                const ab = new ArrayBuffer(bytes), dv = new DataView(ab);
                const wr = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
                wr(0, 'RIFF'); dv.setUint32(4, bytes - 8, true); wr(8, 'WAVE');
                wr(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
                dv.setUint32(24, sr, true); dv.setUint32(28, sr * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
                wr(36, 'data'); dv.setUint32(40, frames * 2, true);
                for (let i = 0; i < frames; i++) dv.setInt16(44 + i * 2, Math.round(Math.sin(2 * Math.PI * 440 * i / sr) * 9000), true);
                const f = new File([ab], 'chromium_deck.wav', { type: 'audio/wav' });
                const add = locAdd([f], false);
                locPlay(0);
                locSetSpeed(1.25);
                if (typeof openEqMenu === 'function') openEqMenu();
                const eqOpen = document.querySelector('#menu')?.style.display === 'block';
                return { added: add.n, qLen: loc.q.length, eqOpen, rate: typeof locGetDspState === 'function' ? locGetDspState().speed : locDsp?.speed };
            """)
            self.assertGreaterEqual(dd["added"], 1, dd)
            self.assertGreaterEqual(dd["qLen"], 1, dd)
            self.assertTrue(dd["eqOpen"], dd)
            self.assertAlmostEqual(dd["rate"], 1.25, places=2)
            c.assert_clean(self)
        finally:
            try:
                c.eval_js(
                    "try{if(typeof midiStop==='function') midiStop();}catch{} "
                    "try{locSetSpeed(1);}catch{} try{loc.q=[];loc.i=-1;loc.on=false;}catch{} "
                    "try{if(typeof menuClose==='function') menuClose();}catch{} try{closeSetupModal();}catch{}"
                )
            except Exception:
                pass

    def test_chromium_pass2_setup_dialogs_dayprep_and_mobile_polish(self):
        pat_native = re.compile(r"(?<![A-Za-z0-9_$.])(?:window\.)?(?:confirm|prompt)\s*\(")
        offenders = []
        for js_path in sorted((ROOT / "src" / "js").glob("*.js")):
            for idx, line in enumerate(js_path.read_text(encoding="utf-8").splitlines(), 1):
                if pat_native.search(line):
                    offenders.append(f"{js_path.name}:{idx}")
        self.assertEqual(offenders, [], f"Unexpected native confirm()/prompt() calls: {offenders}")

        c = self._boot_desktop()
        try:
            # 1. Cold-boot Setup hierarchy & IDs in steel + daycast + mobile 390x844
            for th in ("steel", "daycast"):
                c.eval_js(f"applyTheme({json.dumps(th)});")
                su = c.eval_js(
                    "const ids = ['#go','#cl','#s_loc','#s_tour','#oicb','#ru_cpy','#cid','#serr'].map(s => !!document.querySelector(s));"
                    "const b = document.querySelector('#setup .dlg .b');"
                    "return {"
                    "  show: !!document.querySelector('#setup')?.classList.contains('show'),"
                    "  allIds: ids.every(Boolean),"
                    "  noLogout: !document.querySelector('#lo'),"
                    "  sLocPri: !!document.querySelector('#s_loc')?.classList.contains('su_pri'),"
                    "  goPri: !!document.querySelector('#go')?.classList.contains('su_pri'),"
                    "  oicbLink: !!document.querySelector('#oicb')?.classList.contains('su_link'),"
                    "  sw: document.documentElement.scrollWidth, iw: innerWidth,"
                    "  bOver: b ? Math.max(0, b.scrollWidth - b.clientWidth) : -1"
                    "};"
                )
                self.assertTrue(su["show"] and su["allIds"] and su["noLogout"], (th, su))
                self.assertTrue(su["sLocPri"] and su["goPri"] and su["oicbLink"], (th, su))
                self.assertLessEqual(su["sw"], su["iw"] + 1, (th, su))
                self.assertLessEqual(su["bOver"], 1, (th, su))

            c.set_viewport(390, 844, mobile=True)
            mob_su = c.wait_until(
                lambda: c.eval_js(
                    "if (!document.body.classList.contains('phone')) return null;"
                    "const dx = document.querySelector('#dlgx')?.getBoundingClientRect();"
                    "const hdr = document.querySelector('#setup .dlg .h')?.getBoundingClientRect();"
                    "const b = document.querySelector('#setup .dlg .b');"
                    "return {"
                    "  dxRight: dx ? dx.right : 0, hdrRight: hdr ? hdr.right : 0,"
                    "  sw: document.documentElement.scrollWidth, iw: innerWidth,"
                    "  bOver: b ? Math.max(0, b.scrollWidth - b.clientWidth) : -1"
                    "};"
                ),
                timeout=6.0,
                desc="Mobile cold-boot setup layout (390x844)",
            )
            self.assertLessEqual(mob_su["dxRight"], mob_su["hdrRight"] + 1.5, mob_su)
            self.assertLessEqual(mob_su["sw"], mob_su["iw"] + 1, mob_su)
            self.assertLessEqual(mob_su["bOver"], 1, mob_su)

            c.set_viewport(1280, 840, mobile=False)
            c.wait_until(lambda: c.eval_js("return !document.body.classList.contains('phone');"), timeout=6.0, desc="Desktop width restore")

            # 2. Inline confirm/prompt replacements (guard native confirm/prompt)
            c.eval_js(
                "window.__p2OrigConfirm = window.confirm;"
                "window.__p2OrigPrompt = window.prompt;"
                "window.confirm = () => { throw new Error('native confirm called'); };"
                "window.prompt = () => { throw new Error('native prompt called'); };"
                "window.__p2OrigSpName = sp.name; window.__p2OrigSpLS = LS.get('ra_stpn1');"
                "closeSetupModal();"
                "return kvDb('put', 'oicx', { uris: ['spotify:track:p2'], urls: ['https://usdb.animux.de/p2'] })"
                ".then(() => oicDialog({ rows: [], bad: 0 }));",
                await_promise=True,
            )
            c.wait_until(lambda: c.eval_js("return !!document.querySelector('#oic_forget');"), timeout=6.0, desc="OIC forget button")
            arm1 = c.eval_js(
                "const btn = document.querySelector('#oic_forget');"
                "btn.click();"
                "return kvDb('get', 'oicx').then(x => ({ armed: btn.classList.contains('armed'), txt: btn.textContent, count: (x?.uris || []).length }));",
                await_promise=True,
            )
            self.assertTrue(arm1["armed"], arm1)
            self.assertEqual(arm1["count"], 1, arm1)
            c.eval_js("document.querySelector('#oic_forget').click();")
            arm2 = c.wait_until(
                lambda: c.eval_js(
                    "if (document.querySelector('#oic_prog')?.textContent !== 'Forgotten.') return null;"
                    "return kvDb('get', 'oicx').then(x => ({ count: (x?.uris || []).length, armed: !!document.querySelector('#oic_forget')?.classList.contains('armed') }));",
                    await_promise=True,
                ),
                timeout=6.0,
                desc="OIC 2-click forget clears oicx",
            )
            self.assertEqual(arm2, {"count": 0, "armed": False}, arm2)

            c.eval_js(
                "closeSetupModal();"
                "window.__p2LoCancel = undefined;"
                "loAsk('Save Loadout', 'Loadout name', 'Custom', 'Save').then(v => { window.__p2LoCancel = v; });"
            )
            c.wait_until(lambda: c.eval_js("return !!document.querySelector('#da_prompt_wrap #da_pr_in');"), timeout=6.0, desc="loAsk prompt open (Escape)")
            c.eval_js(
                "const inp = document.querySelector('#da_pr_in');"
                "inp.dispatchEvent(new KeyboardEvent('keydown', { key:'Escape', code:'Escape', bubbles:true, cancelable:true }));"
            )
            lo_cancel = c.wait_until(lambda: c.eval_js("return window.__p2LoCancel === null ? { ok:true } : null;"), timeout=6.0, desc="loAsk Escape returns null")
            self.assertTrue(lo_cancel["ok"])

            c.eval_js(
                "window.__p2LoOk = undefined;"
                "loAsk('Save Loadout', 'Loadout name', 'My Loadout', 'Save').then(v => { window.__p2LoOk = v; });"
            )
            c.wait_until(lambda: c.eval_js("return !!document.querySelector('#da_prompt_wrap #da_pr_in');"), timeout=6.0, desc="loAsk prompt open (Enter)")
            c.eval_js(
                "const inp = document.querySelector('#da_pr_in');"
                "inp.value = '  Pass 2 Rig!  ';"
                "inp.dispatchEvent(new KeyboardEvent('keydown', { key:'Enter', code:'Enter', bubbles:true, cancelable:true }));"
            )
            lo_ok = c.wait_until(lambda: c.eval_js("return typeof window.__p2LoOk === 'string' ? window.__p2LoOk : null;"), timeout=6.0, desc="loAsk Enter submits trimmed value")
            self.assertEqual(lo_ok, "Pass 2 Rig!")

            c.eval_js(
                "window.__p2NmDone = false;"
                "nameAsk(sp).then(() => { window.__p2NmDone = true; });"
            )
            nm_in = c.wait_until(
                lambda: c.eval_js("const inp = document.querySelector('#da_prompt_wrap #da_pr_in'); return inp ? { maxLen: inp.maxLength } : null;"),
                timeout=6.0,
                desc="nameAsk prompt open",
            )
            self.assertEqual(nm_in["maxLen"], 14, nm_in)
            c.eval_js(
                "const inp = document.querySelector('#da_pr_in');"
                "inp.value = 'ACE';"
                "inp.dispatchEvent(new KeyboardEvent('keydown', { key:'Enter', code:'Enter', bubbles:true, cancelable:true }));"
            )
            nm_res = c.wait_until(
                lambda: c.eval_js("return window.__p2NmDone ? { name: sp.name, ls: LS.get('ra_stpn1') } : null;"),
                timeout=6.0,
                desc="nameAsk updates P1 name",
            )
            self.assertEqual(nm_res, {"name": "ACE", "ls": "ACE"})

            # 3. DayPrep form field grouping & responsive layout in daycast
            c.eval_js("applyTheme('daycast'); closeSetupModal(); photoPrepOpen();")
            prep_desk = c.wait_until(
                lambda: c.eval_js(
                    "const t = document.querySelector('#prep_target'), mw = document.querySelector('#prep_maxdim'), ms = document.querySelector('#prep_maxsec');"
                    "const b = document.querySelector('#setup .dlg .b');"
                    "if (!t || !mw || !ms) return null;"
                    "return {"
                    "  grouped: [t, mw, ms].every(el => !!el.closest('.prep_field')),"
                    "  targetW: Math.round(t.getBoundingClientRect().width),"
                    "  sw: document.documentElement.scrollWidth, iw: innerWidth,"
                    "  bOver: b ? Math.max(0, b.scrollWidth - b.clientWidth) : -1"
                    "};"
                ),
                timeout=6.0,
                desc="DayPrep desktop layout",
            )
            self.assertTrue(prep_desk["grouped"], prep_desk)
            self.assertGreaterEqual(prep_desk["targetW"], 240, prep_desk)
            self.assertLessEqual(prep_desk["sw"], prep_desk["iw"] + 1, prep_desk)
            self.assertLessEqual(prep_desk["bOver"], 1, prep_desk)

            c.set_viewport(390, 844, mobile=True)
            prep_mob = c.wait_until(
                lambda: c.eval_js(
                    "if (!document.body.classList.contains('phone')) return null;"
                    "const b = document.querySelector('#setup .dlg .b');"
                    "return {"
                    "  sw: document.documentElement.scrollWidth, iw: innerWidth,"
                    "  bOver: b ? Math.max(0, b.scrollWidth - b.clientWidth) : -1"
                    "};"
                ),
                timeout=6.0,
                desc="DayPrep mobile layout (390x844)",
            )
            self.assertLessEqual(prep_mob["sw"], prep_mob["iw"] + 1, prep_mob)
            self.assertLessEqual(prep_mob["bOver"], 1, prep_mob)

            # 4. Mobile portrait Sing Stage #sng_st_bar & Steps Stage #stpcv bounds
            c.eval_js("closeSetupModal(); setSingStage(true);")
            sing_mob = c.wait_until(
                lambda: c.eval_js(
                    "const bar = document.querySelector('#sng_st_bar');"
                    "if (!bar || !document.body.classList.contains('sngstage')) return null;"
                    "const rects = [...bar.children].map(el => { const r = el.getBoundingClientRect(); return { id: el.id || el.className, l:r.left, r:r.right, t:r.top, b:r.bottom, w:r.width, h:r.height }; }).filter(r => r.w > 0 && r.h > 0);"
                    "let overlaps = 0;"
                    "for (let i = 0; i < rects.length; i++) {"
                    "  for (let j = i + 1; j < rects.length; j++) {"
                    "    const a = rects[i], b = rects[j];"
                    "    if (Math.min(a.r, b.r) - Math.max(a.l, b.l) > 1 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 1) overlaps++;"
                    "  }"
                    "}"
                    "return { sw: document.documentElement.scrollWidth, iw: innerWidth, overlaps, n: rects.length };"
                ),
                timeout=6.0,
                desc="Sing Stage mobile bar layout",
            )
            self.assertEqual(sing_mob["overlaps"], 0, sing_mob)
            self.assertGreater(sing_mob["n"], 3, sing_mob)
            self.assertLessEqual(sing_mob["sw"], sing_mob["iw"] + 1, sing_mob)
            c.eval_js("setSingStage(false);")

            c.eval_js("setStage(true);")
            stp_mob = c.wait_until(
                lambda: c.eval_js(
                    "const cv = document.querySelector('#stpcv');"
                    "if (!cv || !document.body.classList.contains('stage')) return null;"
                    "const r = cv.getBoundingClientRect();"
                    "return { left: r.left, right: r.right, iw: innerWidth, sw: document.documentElement.scrollWidth };"
                ),
                timeout=6.0,
                desc="Steps Stage mobile bounds",
            )
            self.assertGreaterEqual(stp_mob["left"], -1.5, stp_mob)
            self.assertLessEqual(stp_mob["right"], stp_mob["iw"] + 1.5, stp_mob)
            self.assertLessEqual(stp_mob["sw"], stp_mob["iw"] + 1, stp_mob)
            c.eval_js("setStage(false);")

            # 5. Secondary modals in daycast (Switchboard contrast + Hoedown + BBS Escape teardown)
            c.eval_js(
                "sng.room = { code:'9999', guestTunnel:true, base:'https://test.ts.net', phones: new Map() };"
                "singSwitchboardOpen();"
            )
            sb = c.wait_until(
                lambda: c.eval_js(
                    "const ok = document.querySelector('#setup.show .sng_ok');"
                    "const b = document.querySelector('#setup .dlg .b');"
                    "if (!ok) return null;"
                    "return { color: getComputedStyle(ok).color, sw: document.documentElement.scrollWidth, iw: innerWidth, bOver: b ? Math.max(0, b.scrollWidth - b.clientWidth) : -1 };"
                ),
                timeout=6.0,
                desc="Switchboard daycast mobile check",
            )
            self.assertNotEqual(sb["color"], "rgb(94, 255, 168)", sb)
            self.assertLessEqual(sb["sw"], sb["iw"] + 1, sb)
            self.assertLessEqual(sb["bOver"], 1, sb)

            c.eval_js("closeSetupModal(); whoselineOpen('hoedown');")
            wl = c.wait_until(
                lambda: c.eval_js(
                    "const b = document.querySelector('#setup.show .dlg .b');"
                    "if (!b) return null;"
                    "return { sw: document.documentElement.scrollWidth, iw: innerWidth, bOver: Math.max(0, b.scrollWidth - b.clientWidth) };"
                ),
                timeout=6.0,
                desc="Who's Line daycast mobile check",
            )
            self.assertLessEqual(wl["sw"], wl["iw"] + 1, wl)
            self.assertLessEqual(wl["bOver"], 1, wl)

            c.eval_js("closeSetupModal(); singChartBuilderOpen();")
            scb = c.wait_until(
                lambda: c.eval_js(
                    "const b = document.querySelector('#setup.show .dlg .b');"
                    "if (!b) return null;"
                    "return { sw: document.documentElement.scrollWidth, iw: innerWidth, bOver: Math.max(0, b.scrollWidth - b.clientWidth) };"
                ),
                timeout=6.0,
                desc="Chart Builder daycast mobile check",
            )
            self.assertLessEqual(scb["sw"], scb["iw"] + 1, scb)
            self.assertLessEqual(scb["bOver"], 1, scb)

            c.eval_js("closeSetupModal(); bbsOpen();")
            c.wait_until(lambda: c.eval_js("return !!document.querySelector('#setup.show #bbs_wrap');"), timeout=6.0, desc="BBS modal open")
            c.eval_js("document.dispatchEvent(new KeyboardEvent('keydown', { key:'Escape', code:'Escape', bubbles:true, cancelable:true }));")
            bbs_closed = c.wait_until(lambda: c.eval_js("return !document.querySelector('#setup')?.classList.contains('show');"), timeout=4.0, desc="BBS Escape teardown")
            self.assertTrue(bbs_closed)
            c.assert_clean(self)
        finally:
            try:
                c.eval_js(
                    "try{if(window.__p2OrigConfirm) window.confirm = window.__p2OrigConfirm;}catch{} "
                    "try{if(window.__p2OrigPrompt) window.prompt = window.__p2OrigPrompt;}catch{} "
                    "try{if(typeof window.__p2OrigSpName === 'string') sp.name = window.__p2OrigSpName;}catch{} "
                    "try{if(window.__p2OrigSpLS) LS.set('ra_stpn1', window.__p2OrigSpLS); else LS.del('ra_stpn1');}catch{} "
                    "try{sng.room = null; sng.lineQueue = []; kvDb('del', 'oicx'); oic.cur = null; oicChips();}catch{} "
                    "try{setSingStage(false);}catch{} try{setStage(false);}catch{} "
                    "try{if(typeof resetBonusCleanup==='function') resetBonusCleanup(null);}catch{} "
                    "try{closeSetupModal();}catch{} try{applyTheme('steel');}catch{}"
                )
            except Exception:
                pass
            c.set_viewport(1280, 840, mobile=False)

    def test_chromium_two_port_guest_party_and_mic_mobile_isolation(self):
        guest_port = _free_port()
        host_port, two_proc = _start_serve(guest_port=guest_port, require_pin=True)
        try:
            hdr = {"X-DayAmp": "1", "Content-Type": "application/json"}
            st_p, raw_p = _http_req(host_port, "POST", "/api/room", body=b'{"mode":"party"}', headers=hdr)
            self.assertEqual(st_p, 200)
            party_room = json.loads(raw_p.decode("utf-8"))
            st_m, raw_m = _http_req(host_port, "POST", "/api/room", body=b"{}", headers=hdr)
            self.assertEqual(st_m, 200)
            mic_room = json.loads(raw_m.decode("utf-8"))

            st_state, _ = _http_req(
                host_port,
                "POST",
                f"/api/room/{party_room['code']}/state",
                body=json.dumps({
                    "k": party_room["key"], "game": "trivia", "round": 1, "phase": "open",
                    "prompt": "Pick the synth waveform", "choices": ["Sine", "Sawtooth", "Square", "Triangle"], "reset": True,
                }).encode("utf-8"),
                headers=hdr,
            )
            self.assertEqual(st_state, 200)

            # Verify guest port blocks host room creation and desktop scripts while serving party-page.js
            st_b1, _ = _http_req(guest_port, "POST", "/api/room", body=b"{}", headers=hdr)
            st_b2, _ = _http_req(guest_port, "GET", "/src/js/core-state.js")
            st_ok, _ = _http_req(guest_port, "GET", "/src/js/party-page.js")
            self.assertEqual((st_b1, st_b2, st_ok), (404, 404, 200))

            c = self.client
            c.navigate("about:blank")
            c.reset_diagnostics()
            c.set_viewport(390, 844, mobile=True)
            c.navigate(f"http://127.0.0.1:{guest_port}/#party={party_room['code']}")
            c.wait_until(
                lambda: c.eval_js("return !!document.body?.classList.contains('partypage') && !!document.querySelector('#pp_pin');"),
                timeout=12.0,
                desc="Chromium mobile guest /party mounted",
            )
            iso = c.eval_js(
                "return { hasDesktop: typeof openSettings !== 'undefined' || typeof S !== 'undefined', "
                "sw: document.documentElement.scrollWidth, iw: innerWidth };"
            )
            self.assertFalse(iso["hasDesktop"], iso)
            self.assertLessEqual(iso["sw"], iso["iw"] + 1, iso)

            c.eval_js(
                "document.querySelector('#pp_name').value = 'ChromeGuest';"
                f"document.querySelector('#pp_pin').value = {json.dumps(party_room['pin'])};"
                "document.querySelector('#pp_join').click();"
            )
            c.wait_until(
                lambda: c.eval_js("return document.querySelectorAll('.pp_opt').length === 4 && !document.querySelector('#pp_ctrl')?.hidden;"),
                timeout=8.0,
                desc="Chromium guest PIN unlocks 4 trivia options",
            )
            lay = c.eval_js(
                "const opts = [...document.querySelectorAll('.pp_opt')].map(e => e.getBoundingClientRect());"
                "let noOverlap = true;"
                "for (let i = 0; i + 1 < opts.length; i++) if (opts[i].bottom > opts[i + 1].top + 1) noOverlap = false;"
                "return { sw: document.documentElement.scrollWidth, iw: innerWidth, noOverlap };"
            )
            self.assertLessEqual(lay["sw"], lay["iw"] + 1, lay)
            self.assertTrue(lay["noOverlap"], lay)

            c.navigate("about:blank")
            c.navigate(f"http://127.0.0.1:{guest_port}/#mic={mic_room['code']}")
            c.wait_until(
                lambda: c.eval_js("return !!document.body?.classList.contains('micpage') && !!document.querySelector('.mp_btn');"),
                timeout=12.0,
                desc="Chromium mobile guest /mic mounted",
            )
            mic_lay = c.eval_js(
                "const br = document.querySelector('.mp_btn').getBoundingClientRect();"
                "const cv = document.querySelector('.mp_cv').getBoundingClientRect();"
                "return { sw: document.documentElement.scrollWidth, iw: innerWidth, brR: Math.round(br.right), cvR: Math.round(cv.right), "
                "hasDesktop: typeof openSettings !== 'undefined' };"
            )
            self.assertFalse(mic_lay["hasDesktop"], mic_lay)
            self.assertLessEqual(mic_lay["sw"], mic_lay["iw"] + 1, mic_lay)
            self.assertLessEqual(mic_lay["brR"], mic_lay["iw"] + 1, mic_lay)
            self.assertLessEqual(mic_lay["cvR"], mic_lay["iw"] + 1, mic_lay)

            c.set_viewport(1280, 840, mobile=False)
            c.assert_clean(self)
        finally:
            try:
                self.client.set_viewport(1280, 840, mobile=False)
            except Exception:
                pass
            _stop_proc(two_proc)


@unittest.skipIf(SKIP_CHROMIUM, "DAYAMP_SKIP_CHROMIUM=1")
@unittest.skipUnless(CHROMIUM_BIN, "chromium not installed")
class ChromiumStrictAutoplayAndStrippedBuildTest(unittest.TestCase):
    def setUp(self):
        self.assertNotIn("serve", globals())

    def test_chromium_strict_default_autoplay_and_gesture_resume(self):
        srv_port, srv_proc = _start_serve()
        try:
            with ChromiumSession(width=1280, height=840, allow_autoplay=False) as c:
                c.navigate(f"http://127.0.0.1:{srv_port}/")
                c.wait_until(
                    lambda: c.eval_js("return typeof initAudio === 'function' && !!document.querySelector('#main');"),
                    timeout=15.0,
                    desc="strict autoplay boot",
                )
                c.assert_clean(self)

                pre = c.eval_js(
                    "initAudio();"
                    "return typeof ac === 'object' && ac ? ac.state : null;"
                )
                self.assertIn(pre, ("suspended", "running"), pre)
                c.assert_clean(self)

                pt = c.eval_js(
                    "const el = document.querySelector('#setup.show #cl') || document.querySelector('#main');"
                    "const r = el.getBoundingClientRect();"
                    "return { x: r.left + r.width / 2, y: r.top + r.height / 2 };"
                )
                c.click_point(pt["x"], pt["y"])
                state_after = c.wait_until(
                    lambda: c.eval_js("return typeof ac === 'object' && ac && ac.state === 'running' ? ac.state : null;"),
                    timeout=6.0,
                    desc="AudioContext resumes to running on trusted CDP click",
                )
                self.assertEqual(state_after, "running")
                c.assert_clean(self)
        finally:
            _stop_proc(srv_proc)

    def test_chromium_stripped_bare_bones_build_boot(self):
        with tempfile.TemporaryDirectory() as td:
            out_dir = pathlib.Path(td) / "lite"
            subprocess.run(
                [sys.executable, str(ROOT / "tools" / "build_release.py"), "--profile", "bare-bones", "--out", str(out_dir)],
                cwd=str(ROOT),
                stdout=subprocess.DEVNULL,
                stderr=subprocess.PIPE,
                check=True,
            )
            srv_port, srv_proc = _start_serve(serve_script=out_dir / "serve.py", cwd=out_dir)
            try:
                with ChromiumSession(width=1280, height=840, allow_autoplay=True) as c:
                    c.navigate(f"http://127.0.0.1:{srv_port}/")
                    c.wait_until(
                        lambda: c.eval_js(
                            "return typeof openJump === 'function' && !!window.DAYAMP_MODULES && window.DAYAMP_MODULES.has('core');"
                        ),
                        timeout=12.0,
                        desc="bare-bones Chromium boot",
                    )
                    info = c.eval_js(
                        "document.querySelector('#cl')?.click();"
                        "showKeys();"
                        "const helpOpen = !!document.querySelector('#setup')?.classList.contains('show');"
                        "document.querySelector('#dlgx')?.click();"
                        "const dlgxClosed = !document.querySelector('#setup')?.classList.contains('show');"
                        "return { helpOpen, dlgxClosed, profile: window.DAYAMP_PROFILE?.profile, "
                        "hasMain: !!document.querySelector('#main'), hasViz: !!document.querySelector('#viz') };"
                    )
                    self.assertTrue(info["helpOpen"], info)
                    self.assertTrue(info["dlgxClosed"], info)
                    self.assertEqual(info["profile"], "bare-bones")
                    self.assertTrue(info["hasMain"], info)
                    self.assertFalse(info["hasViz"], info)
                    c.assert_clean(self)
            finally:
                _stop_proc(srv_proc)


@unittest.skipIf(SKIP_CHROMIUM, "DAYAMP_SKIP_CHROMIUM=1")
@unittest.skipUnless(CHROMIUM_BIN, "chromium not installed")
class ChromiumCouchPartyUpgradeTest(unittest.TestCase):
    def setUp(self):
        self.assertNotIn("serve", globals())

    def test_daycut_couch_daypardy_dayless_artist_and_universal_favoriting_e2e(self):
        guest_port = _free_port()
        host_port, srv_proc = _start_serve(guest_port=guest_port, require_pin=True)
        try:
            with ChromiumSession(width=1280, height=840, allow_autoplay=True) as host:
                host.navigate(f"http://127.0.0.1:{host_port}/")
                host.wait_until(
                    lambda: host.eval_js(
                        "return typeof daycutOpen === 'function' && typeof songlessOpen === 'function' "
                        "&& typeof jeopardyOpen === 'function' && typeof toggleTrackFavorite === 'function';"
                    ),
                    timeout=15.0,
                    desc="Couch & Party modules booted",
                )
                host.eval_js("document.querySelector('#cl')?.click();")

                # 1. Universal Song Favoriting (Playlist .h click + Main Menu item + #fs_like preserving 5 bottom buttons)
                fav_res = host.eval_js(
                    "loc.q = ["
                    "  { name:'Neon Expressway', artists:'Chrome Horizon', album:'Night Drive', year:'1984', duration_ms:190000, file:{ name:'neon.mp3' } },"
                    "  { name:'Laser Skyline', artists:'Vector Pulse', album:'Arcade Nights', year:'1986', duration_ms:185000, file:{ name:'laser.mp3' } }"
                    "];"
                    "locView();"
                    "const firstH = document.querySelector('#list .row .h.fav_h');"
                    "const beforeText = firstH ? firstH.textContent : '';"
                    "firstH?.click();"
                    "const afterText = firstH ? firstH.textContent : '';"
                    "const locFavOn = locIsFav(loc.q[0]);"
                    "const didAutoPlay = loc.on;"
                    "S.track = { uri:'local:0', name:'Neon Expressway', artists:'Chrome Horizon', local:true };"
                    "loc.i = 0;"
                    "paintHearts();"
                    "openMenu();"
                    "const menuHasFav = [...document.querySelectorAll('#menu .mi')].some(m => /Favorites/i.test(m.textContent || ''));"
                    "document.dispatchEvent(new KeyboardEvent('keydown', { key:'Escape', bubbles:true }));"
                    "if (typeof ensureFsHud === 'function') ensureFsHud();"
                    "const fsBotCount = document.querySelectorAll('#fs_hud .fsh_bot button').length;"
                    "const hasFsLike = !!document.querySelector('#fs_hud #fs_like');"
                    "return { beforeText, afterText, locFavOn, didAutoPlay, menuHasFav, fsBotCount, hasFsLike };"
                )
                self.assertEqual(fav_res["beforeText"], "♡", fav_res)
                self.assertEqual(fav_res["afterText"], "♥", fav_res)
                self.assertTrue(fav_res["locFavOn"], fav_res)
                self.assertFalse(fav_res["didAutoPlay"], fav_res)
                self.assertTrue(fav_res["menuHasFav"], fav_res)
                self.assertEqual(fav_res["fsBotCount"], 5, fav_res)
                self.assertTrue(fav_res["hasFsLike"], fav_res)

                # 2. Dayless Artist Mode + Artist Hint + Buzz/Cancel + Backdrop Guard + Reveal Add-to-Playlist
                host.eval_js("songlessOpen('artist', { artist:'Daft Punk' });")
                sl_info = host.wait_until(
                    lambda: host.eval_js(
                        "const hb = document.querySelector('#sl_artist_hint');"
                        "const badge = document.querySelector('#sl_artist_badge');"
                        "if (!hb || !badge) return null;"
                        "if (!hb.classList.contains('on')) hb.click();"
                        "const steps = document.querySelectorAll('#sl_bars > div').length;"
                        "const hasVinyl = !!document.querySelector('#sl_vinyl');"
                        "const imgCount = document.querySelectorAll('#sl_wrap img').length;"
                        "document.querySelector('#setup')?.click();"
                        "const stayedOpen = document.querySelector('#setup')?.classList.contains('show') && !!document.querySelector('#sl_wrap');"
                        "document.querySelector('#sl_buzz')?.click();"
                        "const unbuzzVis = document.querySelector('#sl_unbuzz') ? !document.querySelector('#sl_unbuzz').hidden : false;"
                        "document.querySelector('#sl_unbuzz')?.click();"
                        "const unbuzzCleared = document.querySelector('#sl_unbuzz') ? document.querySelector('#sl_unbuzz').hidden : false;"
                        "return { active: hb.classList.contains('on'), badgeHidden: badge.hidden, badgeText: badge.textContent, steps, hasVinyl, imgCount, stayedOpen, unbuzzVis, unbuzzCleared };"
                    ),
                    timeout=8.0,
                    desc="Dayless redesigned stage + Cancel Buzz + backdrop guard",
                )
                self.assertTrue(sl_info["active"], sl_info)
                self.assertFalse(sl_info["badgeHidden"], sl_info)
                self.assertIn("Artist:", sl_info["badgeText"])
                self.assertEqual(sl_info["steps"], 6, sl_info)
                self.assertTrue(sl_info["hasVinyl"], sl_info)
                self.assertEqual(sl_info["imgCount"], 0, sl_info)
                self.assertTrue(sl_info["stayedOpen"], sl_info)
                self.assertTrue(sl_info["unbuzzVis"], sl_info)
                self.assertTrue(sl_info["unbuzzCleared"], sl_info)

                host.eval_js("document.querySelector('#sl_giveup')?.click();")
                sl_rev = host.wait_until(
                    lambda: host.eval_js(
                        "const rev = document.querySelector('#sl_reveal');"
                        "if (!rev || rev.hidden) return null;"
                        "return { hasFav: !!document.querySelector('#sl_rev_fav'), hasPlayArtist: !!document.querySelector('#sl_play_artist'), hasAddPl: !!document.querySelector('#sl_rev_addpl') };"
                    ),
                    timeout=6.0,
                    desc="Dayless Reveal Fav + Play Artist + Add to Playlist buttons",
                )
                self.assertTrue(sl_rev["hasFav"], sl_rev)
                self.assertTrue(sl_rev["hasPlayArtist"], sl_rev)
                self.assertTrue(sl_rev["hasAddPl"], sl_rev)

                host.eval_js("document.querySelector('#sl_rev_addpl')?.click();")
                pop_res = host.wait_until(
                    lambda: host.eval_js(
                        "const inp = document.querySelector('#plap_new_in');"
                        "const btn = document.querySelector('#plap_new_btn');"
                        "if (!inp || !btn) return null;"
                        "inp.value = 'Friday Hits';"
                        "btn.click();"
                        "const msg = document.querySelector('#plap_msg')?.textContent || '';"
                        "if (!msg.includes('Friday Hits')) return null;"
                        "document.dispatchEvent(new KeyboardEvent('keydown', { key:'Escape', bubbles:true, cancelable:true }));"
                        "return { msg, popClosed: !document.querySelector('#pl_add_pop'), slStillOpen: document.querySelector('#setup')?.classList.contains('show') && !!document.querySelector('#sl_wrap') };"
                    ),
                    timeout=8.0,
                    desc="Dayless Add to Playlist creates Friday Hits and Escape keeps Dayless open",
                )
                self.assertIn("Friday Hits", pop_res["msg"], pop_res)
                self.assertTrue(pop_res["popClosed"], pop_res)
                self.assertTrue(pop_res["slStillOpen"], pop_res)
                host.eval_js("document.querySelector('#setup.show #cl')?.click(); loadLists();")
                pl_row_res = host.wait_until(
                    lambda: host.eval_js(
                        "const txt = document.querySelector('#list')?.textContent || '';"
                        "return txt.includes('Friday Hits') ? { hasFridayHits: true } : null;"
                    ),
                    timeout=5.0,
                    desc="loadLists renders newly created Friday Hits local playlist",
                )
                self.assertTrue(pl_row_res["hasFridayHits"], pl_row_res)

                # 3. Couch Daypardy! Mode (clean board + shout-it-out reveal + direct judge)
                host.eval_js("jeopardyOpen('classic', { fresh:true, couch:true });")
                jp_board = host.wait_until(
                    lambda: host.eval_js(
                        "const w = document.querySelector('#jp_wrap');"
                        "const tile = document.querySelector('#jp_grid .jp_tile:not(.used)');"
                        "const r = document.querySelector('#jp_couch_roster');"
                        "if (!w || !tile || !r) return null;"
                        "return { couchAttr: w.getAttribute('data-jp-couch'), chips: r.querySelectorAll('button').length };"
                    ),
                    timeout=8.0,
                    desc="Couch Daypardy board mounted",
                )
                self.assertEqual(jp_board["couchAttr"], "1", jp_board)
                self.assertGreaterEqual(jp_board["chips"], 4, jp_board)

                host.eval_js("document.querySelector('#jp_grid .jp_tile:not(.used)')?.click();")
                jp_clue = host.wait_until(
                    lambda: host.eval_js(
                        "const st = document.querySelector('#jp_stage');"
                        "const ctrl = document.querySelector('#jp_couch_ctrl');"
                        "if (!st || st.hidden || !ctrl || ctrl.hidden) return null;"
                        "const revBtn = [...ctrl.querySelectorAll('button')].find(b => /Reveal/i.test(b.textContent));"
                        "revBtn?.click();"
                        "const ansBox = document.querySelector('#jp_couch_ans_box');"
                        "const ansVisible = !!(ansBox && !ansBox.hidden);"
                        "const ansText = ansBox ? ansBox.textContent : '';"
                        "const okBtn = [...document.querySelectorAll('#jp_couch_judge button')].find(b => b.textContent.includes('✓'));"
                        "okBtn?.click();"
                        "const scoreText = document.querySelector('#jp_scores')?.textContent || '';"
                        "return { ansVisible, hasAnsText: ansText.length > 0, hasOkBtn: !!okBtn, scoreText };"
                    ),
                    timeout=8.0,
                    desc="Couch Daypardy shout-it-out reveal + direct judge",
                )
                self.assertTrue(jp_clue["ansVisible"], jp_clue)
                self.assertTrue(jp_clue["hasAnsText"], jp_clue)
                self.assertTrue(jp_clue["hasOkBtn"], jp_clue)
                host.eval_js("document.querySelector('#setup.show #cl')?.click();")

                # 4. DayCut! End-to-End Flow: Consensus Cut + Undo -> Final 2 -> Deathmatch -> Champion Results + Artifacts
                host.eval_js("daycutOpen({ fresh:true });")
                dc_init = host.wait_until(
                    lambda: host.eval_js(
                        "const cards = document.querySelectorAll('#dc_grid .dc_card');"
                        "if (cards.length !== 8) return null;"
                        "document.querySelector('#setup')?.click();"
                        "const dcStayedOpen = document.querySelector('#setup')?.classList.contains('show') && !!document.querySelector('#dc_wrap');"
                        "const lastCardBot = Math.round(cards[cards.length - 1].getBoundingClientRect().bottom);"
                        "const buddyDisp = ($('#mg_buddies') && getComputedStyle($('#mg_buddies')).display) || 'none';"
                        "document.querySelector('#pg_st_songs')?.click();"
                        "const popOpen = !!document.querySelector('#pg_st_music_pop') && !document.querySelector('#pg_st_music_pop').hidden;"
                        "document.querySelector('#pg_st_mp_close')?.click();"
                        "return { n: cards.length, sw: document.documentElement.scrollWidth, iw: innerWidth, ih: innerHeight, lastCardBot, inStage: document.body.classList.contains('pgstage-daycut'), buddyDisp, hasMusicBar: !!document.querySelector('#pg_st_play') && !!document.querySelector('#pg_st_songs'), popOpen, dcStayedOpen };"
                    ),
                    timeout=8.0,
                    desc="DayCut 8-card board mounted in Stage Mode + music drawer",
                )
                self.assertEqual(dc_init["n"], 8, dc_init)
                self.assertLessEqual(dc_init["sw"], dc_init["iw"] + 1, dc_init)
                self.assertTrue(dc_init["inStage"], dc_init)
                self.assertEqual(dc_init["buddyDisp"], "none", dc_init)
                self.assertTrue(dc_init["hasMusicBar"], dc_init)
                self.assertTrue(dc_init["popOpen"], dc_init)
                self.assertLessEqual(dc_init["lastCardBot"], dc_init["ih"] + 4, dc_init)
                self.assertTrue(dc_init["dcStayedOpen"], dc_init)

                # Cut 2 tracks, Undo 1 -> verify 7 remaining, then cut down to Final 2
                dc_prog = host.eval_js(
                    "document.querySelectorAll('.dc_btn_cut')[0]?.click();"
                    "document.querySelectorAll('.dc_btn_cut')[0]?.click();"
                    "document.querySelector('#dc_undo_btn')?.click();"
                    "const afterUndo = document.querySelectorAll('.dc_card:not(.elim)').length;"
                    "for (let i = 0; i < 5; i++) document.querySelector('.dc_card:not(.elim) .dc_btn_cut')?.click();"
                    "const remFinal2 = document.querySelectorAll('.dc_card:not(.elim)').length;"
                    "const hasDmBtn = !!document.querySelector('#dc_go_dm');"
                    "return { afterUndo, remFinal2, hasDmBtn };"
                )
                self.assertEqual(dc_prog["afterUndo"], 7, dc_prog)
                self.assertEqual(dc_prog["remFinal2"], 2, dc_prog)
                self.assertTrue(dc_prog["hasDmBtn"], dc_prog)

                # Enter Deathmatch -> pick winner -> Champion Results & Canvas exports
                host.eval_js("document.querySelector('#dc_go_dm')?.click();")
                dm_pick = host.wait_until(
                    lambda: host.eval_js(
                        "const dm = document.querySelector('#dc_dm_box');"
                        "if (!dm) return null;"
                        "document.querySelector('#dc_dm_box .dc_dm_pick')?.click();"
                        "return true;"
                    ),
                    timeout=6.0,
                    desc="DayCut Deathmatch pick",
                )
                self.assertTrue(dm_pick)

                dc_res = host.wait_until(
                    lambda: host.eval_js(
                        "const rb = document.querySelector('#dc_res_box');"
                        "if (!rb) return null;"
                        "const dna = document.querySelectorAll('.dc_dna_chip').length;"
                        "const modeBarHidden = !!document.querySelector('#dc_mode_bar')?.hidden;"
                        "const rw = [...rb.querySelectorAll('.dc_rewards button')].map(b => b.textContent);"
                        "const mixBtn = [...rb.querySelectorAll('.dc_rewards button')].find(b => /Save Mixtape to Playlist/i.test(b.textContent));"
                        "mixBtn?.click();"
                        "const popOpen = !!document.querySelector('#pl_add_pop');"
                        "const resKeptOpen = !!document.querySelector('#dc_res_box');"
                        "document.querySelector('#plap_done')?.click();"
                        "const sampleDna = { label:'QA', modeLabel:'Consensus', champion:{ title:'Champ', artist:'Art', year:'1984', palette:['#f06','#102'] }, savedTracks:[], decadesLabel:'1980s', cutCount:6 };"
                        "const c16 = daycutRenderArtifactCanvas(sampleDna, '16:9', document);"
                        "const cJc = daycutRenderArtifactCanvas(sampleDna, 'jcard', document);"
                        "return { dna, modeBarHidden, hasMixBtn: !!mixBtn, popOpen, resKeptOpen, rwCount: rw.length, w16: c16.width, h16: c16.height, wJc: cJc.width, hJc: cJc.height };"
                    ),
                    timeout=6.0,
                    desc="DayCut Results & Mixtape Save & Canvas exports",
                )
                self.assertEqual(dc_res["dna"], 4, dc_res)
                self.assertTrue(dc_res["modeBarHidden"], dc_res)
                self.assertTrue(dc_res["hasMixBtn"], dc_res)
                self.assertTrue(dc_res["popOpen"], dc_res)
                self.assertTrue(dc_res["resKeptOpen"], dc_res)
                self.assertGreaterEqual(dc_res["rwCount"], 8, dc_res)
                self.assertEqual((dc_res["w16"], dc_res["h16"]), (1920, 1080))
                self.assertEqual((dc_res["wJc"], dc_res["hJc"]), (1600, 1040))

                # 5. Secret Phone Vote + Live #party= Guest Controller
                host.eval_js("document.querySelector('#setup.show #cl')?.click(); daycutOpen({ fresh:true, mode:'vote' }); document.querySelector('#dc_host')?.click();")
                room_meta = host.wait_until(
                    lambda: host.eval_js(
                        "return (typeof partyHost === 'object' && partyHost.room && document.querySelector('#dc_host')?.classList.contains('on')) "
                        "? { code: partyHost.room.code, pin: partyHost.room.pin || '' } : null;"
                    ),
                    timeout=8.0,
                    desc="DayCut Phone Vote room opened",
                )
                with ChromiumSession(width=390, height=844, allow_autoplay=True) as guest:
                    guest.set_viewport(390, 844, mobile=True)
                    guest.navigate(f"http://127.0.0.1:{guest_port}/#party={room_meta['code']}")
                    guest.wait_until(
                        lambda: guest.eval_js("return !!document.body?.classList.contains('partypage') && !!document.querySelector('#pp_pin');"),
                        timeout=10.0,
                        desc="Guest #party DayCut PIN screen",
                    )
                    guest.eval_js(
                        "document.querySelector('#pp_name').value = 'CouchGuest';"
                        f"document.querySelector('#pp_pin').value = {json.dumps(room_meta['pin'])};"
                        "document.querySelector('#pp_join').click();"
                    )
                    g_opts = guest.wait_until(
                        lambda: guest.eval_js(
                            "const opts = document.querySelectorAll('.pp_opt');"
                            "if (opts.length !== 8) return null;"
                            "return { count: opts.length, sw: document.documentElement.scrollWidth, iw: innerWidth };"
                        ),
                        timeout=8.0,
                        desc="Guest DayCut 8-choice grid mounted",
                    )
                    self.assertEqual(g_opts["count"], 8, g_opts)
                    self.assertLessEqual(g_opts["sw"], g_opts["iw"] + 1, g_opts)

                    # Host cuts card #0 -> guest sees choice 0 disabled & crossed out; guest votes on card #1 -> host reveals voter pill
                    host.eval_js("document.querySelector('.dc_card[data-card-idx=\"0\"] .dc_btn_cut')?.click();")
                    g_cut = guest.wait_until(
                        lambda: guest.eval_js(
                            "const first = document.querySelector('.pp_opt[data-idx=\"0\"]');"
                            "if (!first || !first.disabled) return null;"
                            "return { disabled: first.disabled, hasCutClass: first.classList.contains('cut') };"
                        ),
                        timeout=8.0,
                        desc="Guest option 0 disabled after host cut",
                    )
                    self.assertTrue(g_cut["disabled"], g_cut)
                    self.assertTrue(g_cut["hasCutClass"], g_cut)

                    guest.eval_js("document.querySelector('.pp_opt[data-idx=\"1\"]')?.click();")
                    host_rev = host.wait_until(
                        lambda: host.eval_js(
                            "const rev = [...document.querySelectorAll('#dc_mode_bar button')].find(b => /Reveal Votes \\(1\\)/.test(b.textContent));"
                            "if (!rev) return null;"
                            "rev.click();"
                            "const pill = document.querySelector('.dc_vpill');"
                            "const bar = document.querySelector('.dc_vpct_bar');"
                            "return pill && bar ? { pillText: pill.textContent, width: bar.style.width } : null;"
                        ),
                        timeout=8.0,
                        desc="Host reveals guest vote pill & percentage bar",
                    )
                    self.assertEqual(host_rev["pillText"], "CouchGuest", host_rev)
                    self.assertEqual(host_rev["width"], "100%", host_rev)
                    guest.assert_clean(self)

                # 6. Responsive Viewports & Daycast Theme Overflow Checks
                host.eval_js("applyTheme('daycast');")
                for vw, vh, mob in [(1280, 840, False), (390, 844, True), (844, 390, True)]:
                    host.set_viewport(vw, vh, mobile=mob)
                    ov = host.wait_until(
                        lambda: host.eval_js(
                            "const w = document.querySelector('#dc_wrap');"
                            "return w ? { theme: document.body.dataset.theme, sw: document.documentElement.scrollWidth, iw: innerWidth } : null;"
                        ),
                        timeout=5.0,
                        desc=f"Daycast DayCut viewport {vw}x{vh}",
                    )
                    self.assertEqual(ov["theme"], "daycast", ov)
                    self.assertLessEqual(ov["sw"], ov["iw"] + 1, ov)

                host.set_viewport(1280, 840, mobile=False)
                host.eval_js("document.querySelector('#setup.show #cl')?.click();")
                host.assert_clean(self)
        finally:
            _stop_proc(srv_proc)


if __name__ == "__main__":
    unittest.main()
