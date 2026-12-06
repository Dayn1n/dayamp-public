"""Blackbox HTTP/TCP subprocess tests for DayAmp serve.py (never imports serve.py)."""
import http.client
import json
import os
import pathlib
import re
import socket
import subprocess
import sys
import tempfile
import threading
import time
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent
SERVE_PY = ROOT / "serve.py"


def _free_port():
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


class BlackboxServerTest(unittest.TestCase):
    def setUp(self):
        self.assertNotIn("serve", globals(), "blackbox test must not import serve")
        self.port = _free_port()
        self.tmp = tempfile.TemporaryDirectory()
        troot = pathlib.Path(self.tmp.name)

        gfile = troot / "genres.json"
        gfile.write_text(json.dumps({
            "credit": "Blackbox",
            "genres": [["breakbeat", 65.5, 48.2, 120, "#00ff88"]],
        }), encoding="utf-8")

        pdir = troot / "presets"
        (pdir / "demo").mkdir(parents=True)
        (pdir / "demo" / "ok.json").write_text('{"init_eqs_str":""}', encoding="utf-8")
        outside = troot / "outside_secret.json"
        outside.write_text('{"secret":"leak"}', encoding="utf-8")
        os.symlink(outside, pdir / "demo" / "symlink_escape.json")

        self.proc = subprocess.Popen(
            [
                sys.executable,
                str(SERVE_PY),
                "--no-open",
                "--port", str(self.port),
                "--genres", str(gfile),
                "--presets", str(pdir),
            ],
            cwd=str(ROOT),
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
        )

        deadline = time.time() + 8
        while time.time() < deadline:
            if self.proc.poll() is not None:
                out = self.proc.stdout.read()
                raise RuntimeError(f"serve.py exited early ({self.proc.returncode}): {out}")
            try:
                status, _, _ = self._http("GET", "/api/version")
                if status == 200:
                    break
            except OSError:
                time.sleep(0.05)
        else:
            raise RuntimeError("serve.py did not become ready in time")

    def tearDown(self):
        if self.proc.poll() is None:
            self.proc.terminate()
            try:
                self.proc.wait(timeout=3)
            except subprocess.TimeoutExpired:
                self.proc.kill()
                self.proc.wait(timeout=2)
        if self.proc.stdout:
            self.proc.stdout.close()
        self.tmp.cleanup()

    def _http(self, method, path, body=None, headers=None):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        try:
            conn.request(method, path, body=body, headers=headers or {})
            resp = conn.getresponse()
            return resp.status, dict(resp.getheaders()), resp.read()
        finally:
            conn.close()

    def _raw(self, payload):
        with socket.create_connection(("127.0.0.1", self.port), timeout=5) as s:
            s.sendall(payload)
            chunks = []
            while True:
                buf = s.recv(4096)
                if not buf:
                    break
                chunks.append(buf)
        raw = b"".join(chunks)
        line = raw.split(b"\r\n", 1)[0]
        return int(line.split()[1]), raw

    def test_blackbox_dynamic_asset_discovery_and_headers(self):
        st, hdrs, index_bytes = self._http("GET", "/")
        self.assertEqual(st, 200)
        self.assertEqual(hdrs.get("X-Frame-Options"), "DENY")
        self.assertEqual(hdrs.get("X-Content-Type-Options"), "nosniff")
        html = index_bytes.decode("utf-8")

        assets = set(re.findall(r'(?:href|src)="(/src/[^"]+)"', html))
        self.assertIn("/src/js/boot-loader.js", assets)

        st_loader, _, loader_bytes = self._http("GET", "/src/js/boot-loader.js")
        self.assertEqual(st_loader, 200)
        assets |= set(re.findall(r'"(/src/js/[^"]+)"', loader_bytes.decode("utf-8")))
        self.assertGreaterEqual(len(assets), 16)

        for route in sorted(assets):
            st_a, h_a, body_a = self._http("GET", route)
            self.assertEqual(st_a, 200, route)
            self.assertGreater(len(body_a), 0, route)
            self.assertEqual(h_a.get("X-Content-Type-Options"), "nosniff")
            if route.endswith(".css"):
                self.assertTrue(h_a.get("Content-Type", "").startswith("text/css"), route)
            else:
                self.assertTrue(h_a.get("Content-Type", "").startswith("text/javascript"), route)

    def test_blackbox_raw_tcp_protocol_abuse_and_symlink_escape(self):
        # Evil host, duplicate host, and malformed host/port smuggling -> 403
        for bad_host_hdr in [
            b"Host: evil.example\r\n",
            b"Host: 127.0.0.1\r\nHost: evil.example\r\n",
            b"Host: 127.0.0.1#evil.com\r\n",
            b"Host: 127.0.0.1?evil.com\r\n",
            b"Host: 127.0.0.1\\evil.com\r\n",
            b"Host: 127.0.0.1:notaport\r\n",
            b"Host: 127.0.0.1:99999\r\n",
        ]:
            code, _ = self._raw(b"GET /api/version HTTP/1.1\r\n" + bad_host_hdr + b"Connection: close\r\n\r\n")
            self.assertEqual(code, 403, bad_host_hdr)

        # Ambiguous/invalid POST framing -> 400
        for hdr in [
            b"Content-Length: 2\r\nContent-Length: 2\r\n",
            b"Transfer-Encoding: chunked\r\n",
            b"Transfer-Encoding: identity\r\nTransfer-Encoding: chunked\r\n",
            b"Transfer-Encoding: identity\r\nTransfer-Encoding: CHUNKED\r\n",
            b"Content-Length: -5\r\n",
        ]:
            req = (
                b"POST /api/lookup HTTP/1.1\r\nHost: 127.0.0.1\r\n"
                b"X-DayAmp: 1\r\nContent-Type: application/json\r\n"
                + hdr + b"Connection: close\r\n\r\n{}"
            )
            code, _ = self._raw(req)
            self.assertEqual(code, 400, hdr)

        # Pre-auth 9 MB photo buffering rejected immediately on wrong room mode without waiting for body bytes
        st_rm, _, rb_rm = self._http(
            "POST", "/api/room", body=b'{"mode":"party"}',
            headers={"X-DayAmp": "1", "Content-Type": "application/json"},
        )
        self.assertEqual(st_rm, 200)
        party_rm = json.loads(rb_rm)
        try:
            code, raw_resp = self._raw(
                f"POST /api/room/{party_rm['code']}/photo HTTP/1.1\r\n"
                f"Host: 127.0.0.1:{self.port}\r\nX-DayAmp: 1\r\nContent-Type: application/json\r\n"
                f"Content-Length: 9437184\r\nConnection: close\r\n\r\n".encode("ascii")
            )
            self.assertEqual(code, 400, raw_resp)
        finally:
            self._http(
                "POST", f"/api/room/{party_rm['code']}/close",
                body=json.dumps({"k": party_rm["key"]}).encode(),
                headers={"X-DayAmp": "1", "Content-Type": "application/json"},
            )

        # Traversal & source files stay unreachable (404)
        for bad in ["/%2e%2e/serve.py", "/../serve.py", "/serve.py", "/OVERNIGHT_NOTES.md"]:
            st, _, _ = self._http("GET", bad)
            self.assertEqual(st, 404, bad)

        # Genres + presets load, out-of-tree symlink preset stays hidden & returns 404
        st, _, g = self._http("GET", "/api/genres")
        self.assertEqual(st, 200)
        self.assertEqual(json.loads(g)["genres"][0][0], "breakbeat")

        st, _, plist = self._http("GET", "/api/presets")
        self.assertEqual(st, 200)
        self.assertEqual(json.loads(plist)["cats"], {"demo": ["ok"]})

        st, _, _ = self._http("GET", "/presets?c=demo&n=symlink_escape")
        self.assertEqual(st, 404)

    def test_blackbox_concurrent_sse_stream_race(self):
        st, _, room_b = self._http(
            "POST", "/api/room",
            body=b"{}",
            headers={"X-DayAmp": "1", "Content-Type": "application/json"},
        )
        self.assertEqual(st, 200)
        room = json.loads(room_b)

        n_threads = 8
        barrier = threading.Barrier(n_threads)
        statuses = []
        conns = []
        lock = threading.Lock()

        def worker():
            conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=6)
            barrier.wait()
            conn.request("GET", f"/api/room/{room['code']}/events?k={room['key']}")
            resp = conn.getresponse()
            with lock:
                statuses.append(resp.status)
                if resp.status == 200:
                    conns.append((conn, resp))
                else:
                    resp.read()
                    conn.close()

        threads = [threading.Thread(target=worker) for _ in range(n_threads)]
        for t in threads:
            t.start()

        # Wait until all 8 HTTP responses arrive before closing room
        deadline = time.time() + 5
        while time.time() < deadline:
            with lock:
                if len(statuses) == n_threads:
                    break
            time.sleep(0.02)

        st_c, _, _ = self._http(
            "POST", f"/api/room/{room['code']}/close",
            body=json.dumps({"k": room["key"]}).encode(),
            headers={"X-DayAmp": "1", "Content-Type": "application/json"},
        )
        self.assertEqual(st_c, 200)

        for conn, resp in conns:
            resp.read()
            conn.close()
        for t in threads:
            t.join(timeout=3)
            self.assertFalse(t.is_alive())

        self.assertEqual(statuses.count(200), 2, statuses)
        self.assertEqual(statuses.count(429), 6, statuses)

    def test_blackbox_cli_rejects_unlisted_public_url(self):
        r = subprocess.run(
            [sys.executable, str(SERVE_PY), "--no-open", "--port", str(_free_port()), "--public-url", "https://evil.example/"],
            cwd=str(ROOT),
            capture_output=True,
            text=True,
            timeout=5,
        )
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("--public-url", r.stderr)

    def test_blackbox_adversarial_body_limits_and_rate_limit(self):
        # 1. CSRF checks and oversized JSON bodies (413)
        st, _, _ = self._http("POST", "/api/lookup", body=b"{}", headers={"Content-Type": "application/json"})
        self.assertEqual(st, 403)
        st, _, _ = self._http(
            "POST", "/api/lookup", body=b"{}",
            headers={"X-DayAmp": "1", "Content-Type": "application/json", "Origin": "http://evil.example"},
        )
        self.assertEqual(st, 403)
        st, _, _ = self._http(
            "POST", "/api/lookup", body=b"{" + b" " * 8000,
            headers={"X-DayAmp": "1", "Content-Type": "application/json"},
        )
        self.assertEqual(st, 413)
        st, _, _ = self._http(
            "POST", "/api/room", body=b"{" + b" " * 8192,
            headers={"X-DayAmp": "1", "Content-Type": "application/json"},
        )
        self.assertEqual(st, 413)

        # 2. Room cap (MIC_ROOMS = 2) -> 429 on 3rd -> frees on close
        hdr = {"X-DayAmp": "1", "Content-Type": "application/json"}
        st1, _, b1 = self._http("POST", "/api/room", body=b"{}", headers=hdr)
        st2, _, b2 = self._http("POST", "/api/room", body=b"{}", headers=hdr)
        st3, _, _ = self._http("POST", "/api/room", body=b"{}", headers=hdr)
        self.assertEqual((st1, st2, st3), (200, 200, 429))
        r1, r2 = json.loads(b1), json.loads(b2)

        try:
            # Close room 2 so a fresh room can be opened immediately
            st_c2, _, _ = self._http("POST", f"/api/room/{r2['code']}/close", body=json.dumps({"k": r2["key"]}).encode(), headers=hdr)
            self.assertEqual(st_c2, 200)
            st_r3, _, b3 = self._http("POST", "/api/room", body=b"{}", headers=hdr)
            self.assertEqual(st_r3, 200)
            r3 = json.loads(b3)
            self._http("POST", f"/api/room/{r3['code']}/close", body=json.dumps({"k": r3["key"]}).encode(), headers=hdr)

            # 3. Invalid pitch payload rejection (400) + sliding 1s rate limit (MIC_RATE = 40) -> 429 -> recovery
            st_j, _, bj = self._http("POST", f"/api/room/{r1['code']}/join", body=b"{}", headers=hdr)
            self.assertEqual(st_j, 200)
            pid = json.loads(bj)["id"]

            for bad_ev in [[], [[1000, 99999, 0.9]], [[1000, 440, 1.5]]]:
                st_b, _, _ = self._http(
                    "POST", f"/api/room/{r1['code']}/pitch",
                    body=json.dumps({"id": pid, "ev": bad_ev}).encode(),
                    headers=hdr,
                )
                self.assertEqual(st_b, 400, bad_ev)

            # The 3 invalid pitch requests above count against the 40/s window, leaving 37 of 45 slots.
            good_body = json.dumps({"id": pid, "ev": [[1000, 440.0, 0.9]]}).encode()
            burst_codes = []
            for _ in range(45):
                stp, _, _ = self._http("POST", f"/api/room/{r1['code']}/pitch", body=good_body, headers=hdr)
                burst_codes.append(stp)
            self.assertEqual(burst_codes.count(200), 37, burst_codes)
            self.assertEqual(burst_codes.count(429), 8, burst_codes)

            time.sleep(1.08)
            st_rec, _, _ = self._http("POST", f"/api/room/{r1['code']}/pitch", body=good_body, headers=hdr)
            self.assertEqual(st_rec, 200)
        finally:
            self._http("POST", f"/api/room/{r1['code']}/close", body=json.dumps({"k": r1["key"]}).encode(), headers=hdr)

    def test_blackbox_two_port_guest_isolation_and_pin(self):
        host_port = _free_port()
        guest_port = _free_port()
        while guest_port == host_port:
            guest_port = _free_port()

        proc = subprocess.Popen(
            [
                sys.executable,
                str(SERVE_PY),
                "--no-open",
                "--port", str(host_port),
                "--guest-port", str(guest_port),
                "--require-pin",
            ],
            cwd=str(ROOT),
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
        )

        def req(port, method, path, body=None, headers=None):
            conn = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
            try:
                conn.request(method, path, body=body, headers=headers or {})
                resp = conn.getresponse()
                return resp.status, resp.read()
            finally:
                conn.close()

        try:
            deadline = time.time() + 8
            while time.time() < deadline:
                if proc.poll() is not None:
                    raise RuntimeError(f"two-port serve.py exited early: {proc.stdout.read()}")
                try:
                    st_h, _ = req(host_port, "GET", "/api/version")
                    st_g, _ = req(guest_port, "GET", "/")
                    if st_h == 200 and st_g == 200:
                        break
                except OSError:
                    time.sleep(0.05)
            else:
                raise RuntimeError("two-port serve.py did not become ready")

            hdr = {"X-DayAmp": "1", "Content-Type": "application/json"}
            # Host creates default room -> --require-pin forces a 4-digit PIN
            st_r, rb = req(host_port, "POST", "/api/room", body=b"{}", headers=hdr)
            self.assertEqual(st_r, 200)
            room = json.loads(rb)
            self.assertRegex(room["pin"], r"^\d{4}$")

            # Guest port isolates admin/desktop routes (404) while serving guest controller (200)
            st_block1, _ = req(guest_port, "POST", "/api/room", body=b"{}", headers=hdr)
            st_block2, _ = req(guest_port, "GET", "/src/js/core-state.js")
            st_block3, _ = req(guest_port, "GET", f"/api/room/{room['code']}/events?k={room['key']}")
            st_block4, _ = req(guest_port, "POST", f"/api/room/{room['code']}/invite",
                               body=json.dumps({"k": room["key"], "slot": 2}).encode(), headers=hdr)
            st_block5, _ = req(guest_port, "POST", f"/api/room/{room['code']}/kick",
                               body=json.dumps({"k": room["key"], "id": "any"}).encode(), headers=hdr)
            self.assertEqual((st_block1, st_block2, st_block3, st_block4, st_block5), (404, 404, 404, 404, 404))
            st_ok, _ = req(guest_port, "GET", "/src/js/party-page.js")
            self.assertEqual(st_ok, 200)

            # Host mints single-use callPin invite -> guest joins once (200), replay fails (403), request/hype/dtmf work
            st_inv, inv_raw = req(host_port, "POST", f"/api/room/{room['code']}/invite",
                                  body=json.dumps({"k": room["key"], "slot": 3, "label": "Phone3"}).encode(), headers=hdr)
            self.assertEqual(st_inv, 200)
            inv = json.loads(inv_raw)
            st_ij, ij_raw = req(guest_port, "POST", f"/api/room/{room['code']}/join",
                                body=json.dumps({"name": "Phone3", "callPin": inv["pin"]}).encode(), headers=hdr)
            self.assertEqual(st_ij, 200)
            ij = json.loads(ij_raw)
            self.assertEqual(ij["slot"], 3)
            st_replay, _ = req(guest_port, "POST", f"/api/room/{room['code']}/join",
                               body=json.dumps({"name": "Attacker", "callPin": inv["pin"]}).encode(), headers=hdr)
            self.assertEqual(st_replay, 403)
            st_req_ok, _ = req(guest_port, "POST", f"/api/room/{room['code']}/request",
                               body=json.dumps({"id": ij["id"], "title": "Take On Me"}).encode(), headers=hdr)
            st_hype_ok, _ = req(guest_port, "POST", f"/api/room/{room['code']}/hype",
                                body=json.dumps({"id": ij["id"], "kind": "encore"}).encode(), headers=hdr)
            st_dtmf_ok, _ = req(guest_port, "POST", f"/api/room/{room['code']}/dtmf",
                                body=json.dumps({"id": ij["id"], "digit": "A"}).encode(), headers=hdr)
            self.assertEqual((st_req_ok, st_hype_ok, st_dtmf_ok), (200, 200, 200))

            # Guest port enforces PIN on join
            bad_pin = "0000" if room["pin"] != "0000" else "9999"
            st_bad, _ = req(guest_port, "POST", f"/api/room/{room['code']}/join",
                            body=json.dumps({"name": "Guest", "pin": bad_pin}).encode(), headers=hdr)
            self.assertEqual(st_bad, 403)
            st_good, bj = req(guest_port, "POST", f"/api/room/{room['code']}/join",
                              body=json.dumps({"name": "Guest", "pin": room["pin"]}).encode(), headers=hdr)
            self.assertEqual(st_good, 200)
            self.assertIn("id", json.loads(bj))

            req(host_port, "POST", f"/api/room/{room['code']}/close",
                body=json.dumps({"k": room["key"]}).encode(), headers=hdr)
        finally:
            if proc.poll() is None:
                proc.terminate()
                try:
                    proc.wait(timeout=3)
                except subprocess.TimeoutExpired:
                    proc.kill()
                    proc.wait(timeout=2)
            if proc.stdout:
                proc.stdout.close()


if __name__ == "__main__":
    unittest.main()
