#!/usr/bin/env python3
"""Unit and CLI dry-run tests for tools/discord_party.py (zero live tunnels)."""

from __future__ import annotations

import json
import subprocess
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))

import discord_party as dp  # noqa: E402


class TestDiscordPartyLauncher(unittest.TestCase):
    def test_validate_ports_rejects_equal_and_out_of_range(self):
        self.assertEqual(dp.validate_ports(8600, 8601), (8600, 8601))
        for bad in [(8600, 8600), (80, 8601), (8600, 1023), (8600, 70000), (True, 8601)]:
            with self.subTest(bad=bad):
                with self.assertRaises(ValueError):
                    dp.validate_ports(*bad)

    def test_validate_public_host_allows_public_and_blocks_local_or_urls(self):
        self.assertEqual(dp.validate_public_host("mybox.example.ts.net."), "mybox.example.ts.net")
        self.assertEqual(dp.validate_public_host("quick-fox.trycloudflare.com"), "quick-fox.trycloudflare.com")
        self.assertEqual(dp.validate_public_host("party.example.com:8443"), "party.example.com:8443")
        for bad in [
            "",
            "localhost",
            "foo.localhost",
            "box.local",
            "127.0.0.1",
            "0.0.0.0",
            "192.168.1.42",
            "10.0.0.5",
            "172.16.0.9",
            "https://example.com",
            "example.com/path",
            "bad host",
            "example..com",
            "example.com:99999",
        ]:
            with self.subTest(bad=bad):
                with self.assertRaises(ValueError):
                    dp.validate_public_host(bad)

    def test_tunnel_commands_target_guest_port_only(self):
        ts_cmd = dp.build_tailscale_funnel_cmd(8601)
        self.assertIn("http://127.0.0.1:8601", ts_cmd)
        self.assertNotIn("8600", " ".join(ts_cmd))

        cf_cmd = dp.build_cloudflared_cmd(8602)
        self.assertIn("http://127.0.0.1:8602", cf_cmd)
        self.assertNotIn("8600", " ".join(cf_cmd))

    def test_build_serve_cmd_enforces_pin_allow_host_and_public_url(self):
        cmd = dp.build_serve_cmd(
            sys.executable,
            ROOT / "serve.py",
            8600,
            8601,
            "party.tail1234.ts.net:8443",
            no_open=True,
            presets=False,
        )
        self.assertIn("--require-pin", cmd)
        self.assertIn("--no-open", cmd)
        self.assertIn("--no-presets", cmd)
        self.assertEqual(cmd[cmd.index("--port") + 1], "8600")
        self.assertEqual(cmd[cmd.index("--guest-port") + 1], "8601")
        self.assertEqual(cmd[cmd.index("--allow-host") + 1], "party.tail1234.ts.net")
        self.assertEqual(cmd[cmd.index("--public-url") + 1], "https://party.tail1234.ts.net:8443/")

    def test_parse_trycloudflare_and_detect_tailscale(self):
        line = "2026-11-24 INF | https://silver-wave-99.trycloudflare.com |"
        self.assertEqual(dp.parse_trycloudflare_host(line), "silver-wave-99.trycloudflare.com")
        self.assertIsNone(dp.parse_trycloudflare_host("https://127.0.0.1:8601/"))

        ok_runner = lambda *a, **kw: SimpleNamespace(
            returncode=0,
            stdout=json.dumps({"Self": {"DNSName": "host.tail1234.ts.net."}}),
        )
        self.assertEqual(dp.detect_tailscale_host(ok_runner), "host.tail1234.ts.net")

        local_runner = lambda *a, **kw: SimpleNamespace(
            returncode=0,
            stdout=json.dumps({"Self": {"DNSName": "localhost"}}),
        )
        self.assertIsNone(dp.detect_tailscale_host(local_runner))

    def test_tailscale_conflict_and_pipe_pump(self):
        empty_runner = lambda *a, **kw: SimpleNamespace(returncode=0, stdout="{}")
        self.assertEqual(dp.inspect_tailscale_serve_state(8601, empty_runner), ("clean", None))

        same_runner = lambda *a, **kw: SimpleNamespace(
            returncode=0,
            stdout=json.dumps({"Web": {"host:443": {"Handlers": {"/": {"Proxy": "http://127.0.0.1:8601"}}}}}),
        )
        state, detail = dp.inspect_tailscale_serve_state(8601, same_runner)
        self.assertEqual(state, "reuse")
        self.assertIn("Reusing", detail)

        other_runner = lambda *a, **kw: SimpleNamespace(
            returncode=0,
            stdout=json.dumps({"Web": {"host:443": {"Handlers": {"/": {"Proxy": "http://127.0.0.1:8600"}}}}}),
        )
        state, conflict = dp.inspect_tailscale_serve_state(8601, other_runner)
        self.assertEqual(state, "conflict")
        self.assertIn("refusing to overwrite", conflict)

        tcp_runner = lambda *a, **kw: SimpleNamespace(returncode=0, stdout=json.dumps({"TCP": {"443": {}}}))
        state, detail = dp.inspect_tailscale_serve_state(8601, tcp_runner)
        self.assertEqual(state, "conflict")
        self.assertTrue(detail)

        err_runner = lambda *a, **kw: SimpleNamespace(returncode=1, stdout="", stderr="not logged in")
        state, detail = dp.inspect_tailscale_serve_state(8601, err_runner)
        self.assertEqual(state, "conflict")
        self.assertIn("refusing to overwrite", detail)

        import io, queue
        q = queue.Queue()
        buf = io.StringIO("line1\nhttps://blue-cat-7.trycloudflare.com\n" * 150)
        dp._pump_pipe_to_queue(buf, q)
        self.assertLessEqual(q.qsize(), 201)

    def test_cli_dry_run_and_validation_errors(self):
        script = str(ROOT / "tools" / "discord_party.py")
        p = subprocess.run(
            [
                sys.executable,
                script,
                "--tunnel",
                "tailscale",
                "--public-host",
                "demo.tail999.ts.net",
                "--port",
                "8610",
                "--guest-port",
                "8611",
                "--no-open",
                "--dry-run",
            ],
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(p.returncode, 0, p.stderr)
        plan = json.loads(p.stdout)
        self.assertEqual(plan["mode"], "tailscale")
        self.assertIn("http://127.0.0.1:8611", plan["tunnel_cmd"])
        self.assertNotIn("8610", " ".join(plan["tunnel_cmd"]))
        self.assertIn("--require-pin", plan["serve_cmd"])
        self.assertIn("https://demo.tail999.ts.net/", plan["serve_cmd"])

        cf = subprocess.run(
            [
                sys.executable,
                script,
                "--tunnel",
                "cloudflared",
                "--port",
                "8620",
                "--guest-port",
                "8621",
                "--dry-run",
            ],
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(cf.returncode, 0, cf.stderr)
        cf_plan = json.loads(cf.stdout)
        self.assertIn("http://127.0.0.1:8621", cf_plan["tunnel_cmd"])

        bad_ports = subprocess.run(
            [sys.executable, script, "--port", "8600", "--guest-port", "8600", "--dry-run"],
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertNotEqual(bad_ports.returncode, 0)

        bad_host = subprocess.run(
            [sys.executable, script, "--tunnel", "none", "--public-host", "127.0.0.1", "--dry-run"],
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertNotEqual(bad_host.returncode, 0)


if __name__ == "__main__":
    unittest.main()
