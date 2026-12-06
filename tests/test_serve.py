"""Unit and integration tests for DayAmp local HTTP server (serve.py)."""
import base64
import gzip
import http.client
import json
import os
import pathlib
import socket
import sys
import tempfile
import threading
import time
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
import serve  # noqa: E402


class ServeTestCase(unittest.TestCase):
    def setUp(self):
        self._orig_hosts = set(serve.ALLOWED_HOSTS)
        self._orig_static = dict(serve.STATIC)
        self._orig_presets = dict(serve.PRESETS)
        self._orig_preset_idx = serve.PRESET_INDEX
        self._orig_genre_map = serve.GENRE_MAP
        self._orig_public = serve.PUBLIC_URL

        serve.ALLOWED_HOSTS.clear()
        serve.ALLOWED_HOSTS.update({"127.0.0.1", "localhost"})
        with serve.LOOKUP_LOCK:
            serve.LOOKUP.clear()
        with serve.MIC_LOCK:
            for r in serve.MIC.values():
                r["closed"] = True
            serve.MIC.clear()
            serve.MIC_COUNT.clear()
            serve.MIC_LOCK.notify_all()
        with serve.VERSION_LOCK:
            serve.VERSION_CACHE["sig"] = None
            serve.VERSION_CACHE["hash"] = ""

        self.srv = serve.http.server.ThreadingHTTPServer(("127.0.0.1", 0), serve.Handler)
        self.port = self.srv.server_address[1]
        self.thread = threading.Thread(target=self.srv.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self):
        with serve.MIC_LOCK:
            for r in serve.MIC.values():
                r["closed"] = True
            serve.MIC.clear()
            serve.MIC_LOCK.notify_all()
        self.srv.shutdown()
        self.srv.server_close()
        self.thread.join(timeout=2)

        serve.ALLOWED_HOSTS.clear()
        serve.ALLOWED_HOSTS.update(self._orig_hosts)
        serve.STATIC.clear()
        serve.STATIC.update(self._orig_static)
        serve.PRESETS.clear()
        serve.PRESETS.update(self._orig_presets)
        serve.PRESET_INDEX = self._orig_preset_idx
        serve.GENRE_MAP = self._orig_genre_map
        serve.PUBLIC_URL = self._orig_public

    def _req(self, method, path, body=None, headers=None):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        hdrs = dict(headers or {})
        raw = None
        if body is not None:
            raw = body.encode("utf-8") if isinstance(body, str) else body
            hdrs.setdefault("Content-Type", "application/json")
        conn.request(method, path, body=raw, headers=hdrs)
        resp = conn.getresponse()
        data = resp.read()
        rh = dict(resp.getheaders())
        conn.close()
        return resp.status, rh, data

    def _post_json(self, path, obj, origin=None, xdayamp="1"):
        hdrs = {"Content-Type": "application/json"}
        if xdayamp is not None:
            hdrs["X-DayAmp"] = xdayamp
        if origin is not None:
            hdrs["Origin"] = origin
        return self._req("POST", path, json.dumps(obj), headers=hdrs)

    def _recv_http(self, sock, timeout=3.0):
        """Read a complete HTTP response from a raw socket across TCP segments."""
        sock.settimeout(timeout)
        buf = bytearray()
        body_start = None
        content_len = None
        while True:
            chunk = sock.recv(4096)
            if not chunk:
                break
            buf.extend(chunk)
            if body_start is None:
                sep = buf.find(b"\r\n\r\n")
                if sep != -1:
                    body_start = sep + 4
                    for line in bytes(buf[:sep]).split(b"\r\n")[1:]:
                        k, _, v = line.partition(b":")
                        if k.strip().lower() == b"content-length":
                            try:
                                parsed = int(v.strip())
                                if parsed >= 0:
                                    content_len = parsed
                            except ValueError:
                                pass
                            break
            if body_start is not None and content_len is not None and len(buf) - body_start >= content_len:
                break
        return bytes(buf)

    def test_static_allowlist_and_security_headers(self):
        for route, (_, ctype, _) in serve.STATIC.items():
            status, hdrs, body = self._req("GET", route)
            self.assertEqual(status, 200, route)
            self.assertEqual(hdrs.get("Content-Type"), ctype)
            self.assertEqual(hdrs.get("X-Content-Type-Options"), "nosniff")
            self.assertGreater(len(body), 0)
            if ctype.startswith("text/html"):
                self.assertEqual(hdrs.get("X-Frame-Options"), "DENY")
        for vp in [
            "/vendor/butterchurnPresets.min.js",
            "/vendor/butterchurnPresetsExtra.min.js",
            "/vendor/butterchurnPresetsExtra2.min.js",
            "/vendor/butterchurnPresetsMD1.min.js",
            "/oauth-callback.html",
            "/src/js/twitch-show.js",
        ]:
            self.assertIn(vp, serve.STATIC)
            self.assertNotIn(vp, serve.GUEST_STATIC)

        st_cb, hdrs_cb, body_cb = self._req("GET", "/oauth-callback.html")
        self.assertEqual(st_cb, 200)
        self.assertEqual(hdrs_cb.get("Content-Type"), "text/html; charset=utf-8")
        self.assertEqual(hdrs_cb.get("X-Frame-Options"), "DENY")
        self.assertEqual(hdrs_cb.get("Referrer-Policy"), "no-referrer")
        self.assertEqual(hdrs_cb.get("Cache-Control"), "no-store")
        self.assertIn(b"dayamp-twitch-oauth-cb", body_cb)
        self.assertNotIn(b"boot-loader.js", body_cb)

        status, _, head_body = self._req("HEAD", "/")
        self.assertEqual(status, 200)
        self.assertEqual(head_body, b"")

        for bad in ["/serve.py", "/README.md", "/../etc/passwd", "/src/js/missing.js", "/start.bat"]:
            status, _, _ = self._req("GET", bad)
            self.assertEqual(status, 404, bad)

    def test_host_header_ipv4_ipv6_and_filtering(self):
        for ok_host in [f"127.0.0.1:{self.port}", f"localhost:{self.port}", "LOCALHOST"]:
            status, _, _ = self._req("GET", "/api/version", headers={"Host": ok_host})
            self.assertEqual(status, 200, ok_host)

        for bad_host in [
            "evil.example.com",
            "evil.example.com:8600",
            "[::1]:8600",
            "[malformed",
            "user@127.0.0.1",
            "127.0.0.1#evil.com",
            "127.0.0.1?evil.com",
            "127.0.0.1\\evil.com",
            "127.0.0.1:notaport",
            "127.0.0.1:99999",
            "127.0.0.1:0",
            "127.0.0.1:",
            "127.0.0.1:+80",
            "127.0.0.1:8_0",
            "127.0.0.1:8600:9999",
        ]:
            self.assertEqual(serve._normalize_host(bad_host) if bad_host not in ("evil.example.com", "evil.example.com:8600", "[::1]:8600") else "", "", bad_host)
            status, _, _ = self._req("GET", "/api/version", headers={"Host": bad_host})
            self.assertEqual(status, 403, bad_host)

        for ctrl_host in ["127.0.0.1\x00", "127.0.0.1\r", "127.0.0.1\n", "127.0.0.1\x1f", "127.0.0.1\x7f", "127.0.0.1 extra", "[::1]:99999", "[::1]:notaport", "[127.0.0.1]:8600"]:
            self.assertEqual(serve._normalize_host(ctrl_host), "", repr(ctrl_host))

        # Allowlisted IPv6 bracketed Host header parses cleanly to "::1".
        serve.ALLOWED_HOSTS.add(serve._normalize_host("::1"))
        status, _, _ = self._req("GET", "/api/version", headers={"Host": "[::1]:8600"})
        self.assertEqual(status, 200)

        # Duplicate Host header or duplicate Content-Length header must be rejected
        with socket.create_connection(("127.0.0.1", self.port), timeout=5) as s:
            s.sendall(b"GET /api/version HTTP/1.1\r\nHost: 127.0.0.1\r\nHost: evil.example\r\nConnection: close\r\n\r\n")
            first_line = s.recv(4096).split(b"\r\n", 1)[0]
            self.assertIn(b" 403 ", first_line)

        with socket.create_connection(("127.0.0.1", self.port), timeout=5) as s:
            s.sendall(
                b"POST /api/lookup HTTP/1.1\r\nHost: 127.0.0.1\r\nX-DayAmp: 1\r\n"
                b"Content-Type: application/json\r\nContent-Length: 2\r\nContent-Length: 2\r\n"
                b"Connection: close\r\n\r\n{}"
            )
            first_line = s.recv(4096).split(b"\r\n", 1)[0]
            self.assertIn(b" 400 ", first_line)

        # Duplicate / smuggled Transfer-Encoding headers (e.g. identity + chunked) must be rejected
        with socket.create_connection(("127.0.0.1", self.port), timeout=5) as s:
            s.sendall(
                b"POST /api/lookup HTTP/1.1\r\nHost: 127.0.0.1\r\nX-DayAmp: 1\r\n"
                b"Content-Type: application/json\r\n"
                b"Transfer-Encoding: identity\r\nTransfer-Encoding: chunked\r\n"
                b"Content-Length: 2\r\nConnection: close\r\n\r\n{}"
            )
            first_line = s.recv(4096).split(b"\r\n", 1)[0]
            self.assertIn(b" 400 ", first_line)

    def test_photo_preauth_mode_guard_and_socket_timeout_vs_sse(self):
        # 1. Wrong room mode rejects POST /photo BEFORE reading a 9 MB body
        st, _, rb = self._post_json("/api/room", {"mode": "mic"})
        self.assertEqual(st, 200)
        mic_room = json.loads(rb)
        try:
            with socket.create_connection(("127.0.0.1", self.port), timeout=3) as s:
                # Claim a 9 MB body without ever sending body bytes: server must answer 400 immediately
                s.sendall(
                    f"POST /api/room/{mic_room['code']}/photo HTTP/1.1\r\n"
                    f"Host: 127.0.0.1:{self.port}\r\n"
                    f"X-DayAmp: 1\r\nContent-Type: application/json\r\n"
                    f"Content-Length: {serve.PHOTO_BODY_MAX}\r\nConnection: close\r\n\r\n".encode("ascii")
                )
                resp = self._recv_http(s)
                self.assertIn(b" 400 ", resp.split(b"\r\n", 1)[0])
                self.assertIn(b"wrong room mode", resp)
        finally:
            self._post_json(f"/api/room/{mic_room['code']}/close", {"k": mic_room["key"]})

        # 2. Empty photo room (no joined guests) rejects POST /photo BEFORE reading a 9 MB body
        st, _, pb = self._post_json("/api/room", {"mode": "photo"})
        self.assertEqual(st, 200)
        photo_room = json.loads(pb)
        try:
            with socket.create_connection(("127.0.0.1", self.port), timeout=3) as s:
                s.sendall(
                    f"POST /api/room/{photo_room['code']}/photo HTTP/1.1\r\n"
                    f"Host: 127.0.0.1:{self.port}\r\n"
                    f"X-DayAmp: 1\r\nContent-Type: application/json\r\n"
                    f"Content-Length: {serve.PHOTO_BODY_MAX}\r\nConnection: close\r\n\r\n".encode("ascii")
                )
                resp = self._recv_http(s)
                self.assertIn(b" 404 ", resp.split(b"\r\n", 1)[0])
                self.assertIn(b"no such room", resp)
        finally:
            self._post_json(f"/api/room/{photo_room['code']}/close", {"k": photo_room["key"]})

        # 3. Socket read timeout drops stalled clients, while SSE stays alive past REQUEST_TIMEOUT
        orig_to = serve.Handler.REQUEST_TIMEOUT
        serve.Handler.REQUEST_TIMEOUT = 0.25
        try:
            t0 = time.monotonic()
            with socket.create_connection(("127.0.0.1", self.port), timeout=3) as s:
                s.sendall(b"GET /api/version HTTP/1.1\r\nHost: 127.0.0.1\r\n")  # never finishes headers
                data = s.recv(1024)
            elapsed = time.monotonic() - t0
            self.assertEqual(data, b"")
            self.assertLess(elapsed, 2.0)

            st, _, rb2 = self._post_json("/api/room", {"mode": "mic"})
            self.assertEqual(st, 200)
            r2 = json.loads(rb2)
            try:
                sse = http.client.HTTPConnection("127.0.0.1", self.port, timeout=3)
                sse.request("GET", f"/api/room/{r2['code']}/events?k={r2['key']}")
                resp = sse.getresponse()
                self.assertEqual(resp.status, 200)
                time.sleep(0.45)  # exceed REQUEST_TIMEOUT (0.25s)
                st_j, _, _ = self._post_json(f"/api/room/{r2['code']}/join", {"name": "StillAlive"})
                self.assertEqual(st_j, 200)
                st_c, _, _ = self._post_json(f"/api/room/{r2['code']}/close", {"k": r2["key"]})
                self.assertEqual(st_c, 200)
                stream = resp.read().decode("utf-8")
                sse.close()
                self.assertIn("StillAlive", stream)
                self.assertIn("event: closed\n", stream)
            finally:
                self._post_json(f"/api/room/{r2['code']}/close", {"k": r2["key"]})
        finally:
            serve.Handler.REQUEST_TIMEOUT = orig_to

    def test_version_endpoint_tracks_file_changes(self):
        with tempfile.TemporaryDirectory() as tmp:
            p = pathlib.Path(tmp) / "probe.js"
            p.write_text("console.log(1);", encoding="utf-8")
            rel = str(p)
            serve.STATIC["/src/js/probe.js"] = (rel, "text/javascript; charset=utf-8", "no-store")
            _, _, b1 = self._req("GET", "/api/version")
            v1 = json.loads(b1)["version"]
            self.assertEqual(len(v1), 16)

            p.write_text("console.log(222);", encoding="utf-8")
            _, _, b2 = self._req("GET", "/api/version")
            v2 = json.loads(b2)["version"]
            self.assertNotEqual(v1, v2)

    def test_lookup_csrf_validation_ttl_and_lru(self):
        track = {"uri": "spotify:track:1234567890abcdef", "name": "Blue", "artists": ["Miles"]}

        # Missing X-DayAmp or bad Origin -> 403
        st, _, _ = self._post_json("/api/lookup", {"k": "blue", "tracks": [track]}, xdayamp=None)
        self.assertEqual(st, 403)
        st, _, _ = self._post_json("/api/lookup", {"k": "blue", "tracks": [track]}, origin="https://evil.example")
        self.assertEqual(st, 403)

        # Wrong Content-Type -> 403
        st, _, _ = self._req("POST", "/api/lookup", body='{"k":"a","tracks":[]}',
                             headers={"X-DayAmp": "1", "Content-Type": "text/plain"})
        self.assertEqual(st, 403)

        # Oversized -> 413
        big = json.dumps({"k": "x" * (serve.LOOKUP_MAX_BODY + 100), "tracks": []})
        st, _, _ = self._req("POST", "/api/lookup", body=big,
                             headers={"X-DayAmp": "1", "Content-Type": "application/json"})
        self.assertEqual(st, 413)

        # Invalid track URI -> 400
        st, _, _ = self._post_json("/api/lookup", {"k": "bad", "tracks": [{"uri": "spotify:track:bad", "name": "a", "artists": ["b"]}]})
        self.assertEqual(st, 400)

        # Store and retrieve -> 200
        st, _, _ = self._post_json("/api/lookup", {"k": "  Blue  Song  ", "tracks": [track]},
                                   origin=f"http://127.0.0.1:{self.port}")
        self.assertEqual(st, 200)
        st, _, data = self._req("GET", "/api/lookup?k=blue+song")
        self.assertEqual(st, 200)
        self.assertEqual(json.loads(data)["tracks"], [track])

        # TTL expiry -> 404
        with serve.LOOKUP_LOCK:
            serve.LOOKUP["blue song"] = (time.time() - serve.LOOKUP_TTL - 5, [track])
        st, _, _ = self._req("GET", "/api/lookup?k=blue+song")
        self.assertEqual(st, 404)

        # LRU eviction respects LOOKUP_MAX
        orig_max = serve.LOOKUP_MAX
        serve.LOOKUP_MAX = 2
        try:
            for k in ["k1", "k2", "k3"]:
                st, _, _ = self._post_json("/api/lookup", {"k": k, "tracks": [track]})
                self.assertEqual(st, 200)
            st, _, _ = self._req("GET", "/api/lookup?k=k1")
            self.assertEqual(st, 404)
            st, _, _ = self._req("GET", "/api/lookup?k=k3")
            self.assertEqual(st, 200)
        finally:
            serve.LOOKUP_MAX = orig_max

    def test_room_lifecycle_validation_and_sse_cap(self):
        # Create room + enforce MIC_ROOMS=2
        st, _, b1 = self._post_json("/api/room", {})
        self.assertEqual(st, 200)
        r1 = json.loads(b1)
        st, _, b2 = self._post_json("/api/room", {})
        self.assertEqual(st, 200)
        r2 = json.loads(b2)
        st, _, _ = self._post_json("/api/room", {})
        self.assertEqual(st, 429)

        # Unknown room or wrong key gives uniform 404; oversized phone payload gets 413
        st, _, _ = self._req("GET", "/api/room/AAAAAAAAAAAAAAAAAAAA/clock")
        self.assertEqual(st, 404)
        st, _, _ = self._req("GET", f"/api/room/{r1['code']}/events?k=wrong")
        self.assertEqual(st, 404)
        st, _, _ = self._req("POST", f"/api/room/{r1['code']}/pitch",
                             body='{"x":"' + ("a" * (serve.MIC_BODY + 50)) + '"}',
                             headers={"X-DayAmp": "1", "Content-Type": "application/json"})
        self.assertEqual(st, 413)

        # Open 2 concurrent SSE streams (MIC_STREAMS == 2); 3rd must get 429
        sse1 = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        sse1.request("GET", f"/api/room/{r1['code']}/events?k={r1['key']}")
        resp1 = sse1.getresponse()
        self.assertEqual(resp1.status, 200)

        sse2 = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        sse2.request("GET", f"/api/room/{r1['code']}/events?k={r1['key']}")
        resp2 = sse2.getresponse()
        self.assertEqual(resp2.status, 200)

        st, _, _ = self._req("GET", f"/api/room/{r1['code']}/events?k={r1['key']}")
        self.assertEqual(st, 429)

        # Phone joins, sends valid + invalid pitch, hits rate limit, leaves, closes room
        st, _, jb = self._post_json(f"/api/room/{r1['code']}/join", {})
        self.assertEqual(st, 200)
        pid = json.loads(jb)["id"]

        for bad_ev in [[], [[0, 10, 0.5]], [[0, 440, 2.0]], [[-1, 440, 0.5]]]:
            st, _, _ = self._post_json(f"/api/room/{r1['code']}/pitch", {"id": pid, "ev": bad_ev})
            self.assertEqual(st, 400, bad_ev)

        st, _, _ = self._req("POST", f"/api/room/{r1['code']}/pitch",
                             body=f'{{"id":"{pid}","ev":[[1000,NaN,0.5]]}}',
                             headers={"X-DayAmp": "1", "Content-Type": "application/json"})
        self.assertEqual(st, 400)

        st, _, _ = self._post_json(f"/api/room/{r1['code']}/pitch", {"id": pid, "ev": [[1000.0, 440.0, 0.95]]})
        self.assertEqual(st, 200)
        st, _, _ = self._post_json(f"/api/room/{r1['code']}/slot", {"k": r1["key"], "id": pid, "slot": 2})
        self.assertEqual(st, 200)

        # Rapid burst hits MIC_RATE (40/s) with 429
        got_429 = False
        for _ in range(serve.MIC_RATE + 2):
            st, _, _ = self._post_json(f"/api/room/{r1['code']}/pitch", {"id": pid, "ev": [[1010.0, 0, 0]]})
            if st == 429:
                got_429 = True
                break
        self.assertTrue(got_429)

        st, _, _ = self._post_json(f"/api/room/{r1['code']}/leave", {"id": pid})
        self.assertEqual(st, 200)
        st, _, _ = self._post_json(f"/api/room/{r1['code']}/close", {"k": r1["key"]})
        self.assertEqual(st, 200)

        stream_text = resp1.read().decode("utf-8")
        sse1.close()
        sse2.close()
        self.assertIn("event: join\n", stream_text)
        self.assertIn("id: ", stream_text)
        self.assertIn("event: pitch\n", stream_text)
        self.assertIn("event: leave\n", stream_text)
        self.assertIn("event: closed\n", stream_text)

        # Close second room cleanly
        st, _, _ = self._post_json(f"/api/room/{r2['code']}/close", {"k": r2["key"]})
        self.assertEqual(st, 200)

    def test_room_four_player_slots(self):
        st, _, rb = self._post_json("/api/room", {})
        self.assertEqual(st, 200)
        room = json.loads(rb)
        code, key = room["code"], room["key"]
        pids = []
        try:
            for want_slot in (1, 2, 3, 4):
                st, _, jb = self._post_json(f"/api/room/{code}/join", {"name": f"Player{want_slot}"})
                self.assertEqual(st, 200)
                j = json.loads(jb)
                self.assertEqual(j["slot"], want_slot)
                pids.append(j["id"])
            st, _, _ = self._post_json(f"/api/room/{code}/join", {"name": "Fifth"})
            self.assertEqual(st, 429)
            for test_slot in (3, 4, 0, 1):
                st, _, _ = self._post_json(f"/api/room/{code}/slot", {"k": key, "id": pids[0], "slot": test_slot})
                self.assertEqual(st, 200)
            for bad_slot in (5, -1):
                st, _, _ = self._post_json(f"/api/room/{code}/slot", {"k": key, "id": pids[0], "slot": bad_slot})
                self.assertEqual(st, 400)
        finally:
            self._post_json(f"/api/room/{code}/close", {"k": key})

    def test_load_genres_and_presets_filtering(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = pathlib.Path(tmp)
            gfile = root / "genres.json"
            gfile.write_text(json.dumps({
                "credit": "Test Map",
                "genres": [
                    ["  Synth   Pop  ", 12.345, 67.891, 150, "#112233"],
                    ["bad coord", 101, 50],
                    ["bad color", 10, 20, 100, "not-hex"],
                    ["synth pop", 1, 2],  # duplicate normalized name skipped
                ],
            }), encoding="utf-8")
            count = serve.load_genres(gfile)
            self.assertEqual(count, 2)
            st, _, gdata = self._req("GET", "/api/genres")
            self.assertEqual(st, 200)
            parsed = json.loads(gdata.decode("utf-8"))
            self.assertEqual(parsed["credit"], "Test Map")
            self.assertEqual(parsed["genres"][0], ["synth pop", 12.35, 67.89, 150, "#112233"])
            self.assertIsNone(parsed["genres"][1][4])

            pdir = root / "presets"
            (pdir / "good").mkdir(parents=True)
            (pdir / "!ignored").mkdir()
            (pdir / "good" / "ok.json").write_text('{"a":1}', encoding="utf-8")
            (pdir / "good" / "broken.json").write_text('{"a":2}', encoding="utf-8")
            (pdir / "!ignored" / "nope.json").write_text('{"a":3}', encoding="utf-8")
            outside = root / "secret.json"
            outside.write_text('{"secret":true}', encoding="utf-8")
            os.symlink(outside, pdir / "good" / "escape.json")
            (pdir / "link-skip.json").write_text('{"fails":["good/broken"]}', encoding="utf-8")
            pcount = serve.load_presets(pdir)
            self.assertEqual(pcount, 1)
            self.assertEqual(list(serve.PRESETS.keys()), ["good"])
            self.assertEqual(list(serve.PRESETS["good"].keys()), ["ok"])
            st, _, pdata = self._req("GET", "/presets?c=good&n=ok")
            self.assertEqual(st, 200)
            self.assertEqual(pdata, b'{"a":1}')
            st, _, _ = self._req("GET", "/presets?c=good&n=broken")
            self.assertEqual(st, 404)
            st, _, _ = self._req("GET", "/presets?c=good&n=escape")
            self.assertEqual(st, 404)

    def test_party_room_pin_lockout_buzz_answer_and_guest_plane(self):
        guest_srv = serve.http.server.ThreadingHTTPServer(("127.0.0.1", 0), serve.GuestHandler)
        guest_port = guest_srv.server_address[1]
        gt = threading.Thread(target=guest_srv.serve_forever, daemon=True)
        gt.start()

        def guest_req(method, path, body=None, headers=None):
            conn = http.client.HTTPConnection("127.0.0.1", guest_port, timeout=5)
            hdrs = dict(headers or {})
            raw = body.encode("utf-8") if isinstance(body, str) else body
            if raw is not None:
                hdrs.setdefault("Content-Type", "application/json")
            conn.request(method, path, body=raw, headers=hdrs)
            resp = conn.getresponse()
            data = resp.read()
            conn.close()
            return resp.status, data

        try:
            # Host port creates a party room (with 4-digit PIN automatically enabled)
            st, _, rb = self._post_json("/api/room", {"mode": "party"})
            self.assertEqual(st, 200)
            room = json.loads(rb)
            self.assertEqual(room["mode"], "party")
            pin = room["pin"]
            self.assertRegex(pin, r"^\d{4}$")
            code, key = room["code"], room["key"]

            # Guest plane serves only guest static assets & guest room endpoints
            for ok_path in ["/", "/src/js/party-page.js", "/src/js/boot-loader.js"]:
                gst, _ = guest_req("GET", ok_path)
                self.assertEqual(gst, 200, ok_path)
            for blocked_get in ["/src/js/core-state.js", "/src/js/twitch-show.js", "/oauth-callback.html", "/vendor/butterchurnPresets.min.js", "/vendor/butterchurnPresetsExtra2.min.js", "/api/lookup?k=x", "/api/version", f"/api/room/{code}/events?k={key}"]:
                gst, _ = guest_req("GET", blocked_get)
                self.assertEqual(gst, 404, blocked_get)
            for blocked_post in ["/api/room", f"/api/room/{code}/close", f"/api/room/{code}/state"]:
                gst, _ = guest_req("POST", blocked_post, body=json.dumps({"k": key}), headers={"X-DayAmp": "1"})
                self.assertEqual(gst, 404, blocked_post)

            # Wrong PIN -> 403, then brute-force lockout -> 429 on 6th try even with right PIN
            bad_pin = "0000" if pin != "0000" else "9999"
            for i in range(serve.PIN_MAX_FAILS):
                gst, _ = guest_req("POST", f"/api/room/{code}/join", body=json.dumps({"name": f"Bad{i}", "pin": bad_pin}), headers={"X-DayAmp": "1"})
                self.assertEqual(gst, 403)
            gst, _ = guest_req("POST", f"/api/room/{code}/join", body=json.dumps({"name": "Late", "pin": pin}), headers={"X-DayAmp": "1"})
            self.assertEqual(gst, 429)

            # Clear lockout window in room state and join two real guests with the valid PIN
            with serve.MIC_LOCK:
                serve.MIC[code]["pin_fails"].clear()
            gst, jb1 = guest_req("POST", f"/api/room/{code}/join", body=json.dumps({"name": "Alice", "pin": pin}), headers={"X-DayAmp": "1"})
            self.assertEqual(gst, 200)
            p1 = json.loads(jb1)
            gst, jb2 = guest_req("POST", f"/api/room/{code}/join", body=json.dumps({"name": "Bob", "pin": pin}), headers={"X-DayAmp": "1"})
            self.assertEqual(gst, 200)
            p2 = json.loads(jb2)

            # Host rejects invalid state mutations and bad host key
            st, _, _ = self._post_json(f"/api/room/{code}/state", {"k": "wrong", "phase": "open"})
            self.assertEqual(st, 404)
            st, _, _ = self._post_json(f"/api/room/{code}/state", {"k": key, "phase": "bogus"})
            self.assertEqual(st, 400)

            # Host opens round 1 with multiple-choice options and scores
            st, _, _ = self._post_json(f"/api/room/{code}/state", {
                "k": key, "game": "songless", "round": 1, "phase": "open",
                "prompt": "Name that 80s synth riff", "choices": ["Blue Monday", "Take On Me", "Jump", "Axel F"],
                "scores": {"Alice": 10}, "reset": True,
            })
            self.assertEqual(st, 200)

            # Guests buzz in + idempotent re-buzz + submit answer
            gst, bz1 = guest_req("POST", f"/api/room/{code}/buzz", body=json.dumps({"id": p1["id"]}), headers={"X-DayAmp": "1"})
            self.assertEqual(gst, 200)
            self.assertEqual(json.loads(bz1)["rank"], 1)
            self.assertEqual(json.loads(bz1)["delta_ms"], 0.0)
            gst, bz1b = guest_req("POST", f"/api/room/{code}/buzz", body=json.dumps({"id": p1["id"]}), headers={"X-DayAmp": "1"})
            self.assertEqual((gst, json.loads(bz1b)["rank"]), (200, 1))
            gst, bz2 = guest_req("POST", f"/api/room/{code}/buzz", body=json.dumps({"id": p2["id"]}), headers={"X-DayAmp": "1"})
            self.assertEqual(gst, 200)
            self.assertEqual(json.loads(bz2)["rank"], 2)

            gst, _ = guest_req("POST", f"/api/room/{code}/answer", body=json.dumps({"id": p1["id"], "choice": 0, "text": "Blue Monday"}), headers={"X-DayAmp": "1"})
            self.assertEqual(gst, 200)

            # guest-state never exposes host key, room pin, or other guests' secret IDs
            gst, gsb = guest_req("GET", f"/api/room/{code}/guest-state?id={p1['id']}")
            self.assertEqual(gst, 200)
            snap = json.loads(gsb)
            raw_snap = gsb.decode("utf-8")
            self.assertEqual(snap["party"]["winner"], "Alice")
            self.assertTrue(snap["party"]["buzzed"])
            self.assertTrue(snap["party"]["answered"])
            self.assertEqual(snap["party"]["scores"], {"Alice": 10})
            self.assertNotIn(key, raw_snap)
            self.assertNotIn(p2["id"], raw_snap)
            gst, _ = guest_req("GET", f"/api/room/{code}/guest-state?id=nonexistent")
            self.assertEqual(gst, 404)

            st, _, _ = self._post_json(f"/api/room/{code}/close", {"k": key})
            self.assertEqual(st, 200)
        finally:
            guest_srv.shutdown()
            guest_srv.server_close()
            gt.join(timeout=2)

    def test_photo_drop_room_pin_magic_and_pop(self):
        guest_srv = serve.http.server.ThreadingHTTPServer(("127.0.0.1", 0), serve.GuestHandler)
        guest_port = guest_srv.server_address[1]
        gt = threading.Thread(target=guest_srv.serve_forever, daemon=True)
        gt.start()

        def guest_req(method, path, body=None, headers=None):
            conn = http.client.HTTPConnection("127.0.0.1", guest_port, timeout=5)
            hdrs = dict(headers or {})
            raw = body.encode("utf-8") if isinstance(body, str) else body
            if raw is not None:
                hdrs.setdefault("Content-Type", "application/json")
            conn.request(method, path, body=raw, headers=hdrs)
            resp = conn.getresponse()
            data = resp.read()
            conn.close()
            return resp.status, data

        try:
            st, _, rb = self._post_json("/api/room", {"mode": "photo"})
            self.assertEqual(st, 200)
            room = json.loads(rb)
            self.assertEqual(room["mode"], "photo")
            pin = room["pin"]
            self.assertRegex(pin, r"^\d{4}$")
            code, key = room["code"], room["key"]

            # Wrong PIN -> 403, valid PIN -> 200
            bad_pin = "0000" if pin != "0000" else "9999"
            gst, _ = guest_req("POST", f"/api/room/{code}/join", body=json.dumps({"name": "Phone", "pin": bad_pin}), headers={"X-DayAmp": "1"})
            self.assertEqual(gst, 403)
            gst, jb = guest_req("POST", f"/api/room/{code}/join", body=json.dumps({"name": "PhoneCam", "pin": pin}), headers={"X-DayAmp": "1"})
            self.assertEqual(gst, 200)
            guest_id = json.loads(jb)["id"]

            # Guest plane cannot fetch host photo binary or SSE stream
            gst, _ = guest_req("GET", f"/api/room/{code}/photo?k={key}&pid=anything")
            self.assertEqual(gst, 404)

            # Reject SVG and disguised HTML bytes regardless of claimed filename or MIME
            svg_b64 = base64.b64encode(b'<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>').decode("ascii")
            gst, _ = guest_req("POST", f"/api/room/{code}/photo", body=json.dumps({"id": guest_id, "name": "evil.svg", "data": "data:image/svg+xml;base64," + svg_b64}), headers={"X-DayAmp": "1"})
            self.assertEqual(gst, 400)
            html_b64 = base64.b64encode(b"<html><script>alert(1)</script></html>").decode("ascii")
            gst, _ = guest_req("POST", f"/api/room/{code}/photo", body=json.dumps({"id": guest_id, "name": "fake.jpg", "data": "data:image/jpeg;base64," + html_b64}), headers={"X-DayAmp": "1"})
            self.assertEqual(gst, 400)

            # Accept valid magic-byte PNG and JPEG uploads
            png_bytes = (
                b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00\x1f\x15\xc4\x89"
                b"\x00\x00\x00\nIDATx\x9cc`\x00\x00\x00\x02\x00\x01\xe2!\xbc3\x00\x00\x00\x00IEND\xaeB`\x82"
            )
            png_b64 = base64.b64encode(png_bytes).decode("ascii")
            gst, ub1 = guest_req("POST", f"/api/room/{code}/photo", body=json.dumps({"id": guest_id, "name": "../sunset.png", "caption": "Beach Sunset", "data": "data:image/png;base64," + png_b64}), headers={"X-DayAmp": "1"})
            self.assertEqual(gst, 200)
            up1 = json.loads(ub1)
            self.assertTrue(up1["ok"])
            self.assertEqual(up1["mime"], "image/png")
            self.assertNotIn("..", up1["name"])

            jpg_bytes = b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00\xff\xd9"
            jpg_b64 = base64.b64encode(jpg_bytes).decode("ascii")
            gst, ub2 = guest_req("POST", f"/api/room/{code}/photo", body=json.dumps({"id": guest_id, "name": "party.JPG", "data": "data:image/jpeg;base64," + jpg_b64}), headers={"X-DayAmp": "1"})
            self.assertEqual(gst, 200)
            up2 = json.loads(ub2)
            self.assertEqual(up2["mime"], "image/jpeg")

            # guest-state reports photoCount without leaking host key or PIN
            gst, gsb = guest_req("GET", f"/api/room/{code}/guest-state?id={guest_id}")
            self.assertEqual(gst, 200)
            snap = json.loads(gsb)
            self.assertEqual(snap["photoCount"], 2)
            self.assertNotIn(key, gsb.decode("utf-8"))
            self.assertNotIn(pin, gsb.decode("utf-8"))

            # Wrong host key returns 404 without popping photo
            st, _, _ = self._req("GET", f"/api/room/{code}/photo?k=wrong&pid={up1['photo_id']}")
            self.assertEqual(st, 404)

            # Host GET returns exact bytes + security headers, and pops photo from memory (second fetch -> 404)
            st, hdrs, data = self._req("GET", f"/api/room/{code}/photo?k={key}&pid={up1['photo_id']}")
            self.assertEqual(st, 200)
            self.assertEqual(data, png_bytes)
            self.assertEqual(hdrs.get("Content-Type"), "image/png")
            self.assertEqual(hdrs.get("X-Content-Type-Options"), "nosniff")
            self.assertEqual(hdrs.get("Content-Security-Policy"), "default-src 'none'")
            st, _, _ = self._req("GET", f"/api/room/{code}/photo?k={key}&pid={up1['photo_id']}")
            self.assertEqual(st, 404)

            st, _, data2 = self._req("GET", f"/api/room/{code}/photo?k={key}&pid={up2['photo_id']}")
            self.assertEqual(st, 200)
            self.assertEqual(data2, jpg_bytes)

            # Closing room cleans memory and blocks further uploads
            st, _, _ = self._post_json(f"/api/room/{code}/close", {"k": key})
            self.assertEqual(st, 200)
            with serve.MIC_LOCK:
                self.assertNotIn(code, serve.MIC)
            gst, _ = guest_req("POST", f"/api/room/{code}/photo", body=json.dumps({"id": guest_id, "name": "x.png", "data": "data:image/png;base64," + png_b64}), headers={"X-DayAmp": "1"})
            self.assertEqual(gst, 404)
        finally:
            guest_srv.shutdown()
            guest_srv.server_close()
            gt.join(timeout=2)

    def test_photo_drop_video_gif_and_rejections(self):
        st, _, rb = self._post_json("/api/room", {"mode": "photo", "host": "Test", "title": "Clips"})
        self.assertEqual(st, 200)
        room = json.loads(rb.decode("utf-8"))
        code, pin, key = room["code"], room["pin"], room["key"]

        gst, _, jb = self._post_json(f"/api/room/{code}/join", {"name": "PhoneClip", "pin": pin})
        self.assertEqual(gst, 200)
        guest_id = json.loads(jb.decode("utf-8"))["id"]

        accepted = []
        # Valid WebM EBML header + webm doctype accepted
        webm_raw = b"\x1a\x45\xdf\xa3\x9f\x42\x82\x84webm\x00\x00"
        st, _, b_webm = self._post_json(
            f"/api/room/{code}/photo",
            {"id": guest_id, "name": "loop.webm", "data": "data:video/webm;base64," + base64.b64encode(webm_raw).decode("ascii")},
        )
        self.assertEqual(st, 200)
        up_webm = json.loads(b_webm.decode("utf-8"))
        self.assertEqual(up_webm["mime"], "video/webm")
        accepted.append((up_webm["photo_id"], "video/webm", webm_raw))

        # Valid MP4 ftypisom accepted
        mp4_raw = b"\x00\x00\x00\x14ftypisom\x00\x00\x02\x00isommp41"
        st, _, b_mp4 = self._post_json(
            f"/api/room/{code}/photo",
            {"id": guest_id, "name": "clip.mp4", "data": "data:video/mp4;base64," + base64.b64encode(mp4_raw).decode("ascii")},
        )
        self.assertEqual(st, 200)
        up_mp4 = json.loads(b_mp4.decode("utf-8"))
        self.assertEqual(up_mp4["mime"], "video/mp4")
        accepted.append((up_mp4["photo_id"], "video/mp4", mp4_raw))

        # Valid QuickTime ftypqt accepted
        qt_raw = b"\x00\x00\x00\x14ftypqt  \x00\x00\x00\x00qt  "
        st, _, b_qt = self._post_json(
            f"/api/room/{code}/photo",
            {"id": guest_id, "name": "clip.mov", "data": "data:video/quicktime;base64," + base64.b64encode(qt_raw).decode("ascii")},
        )
        self.assertEqual(st, 200)
        up_qt = json.loads(b_qt.decode("utf-8"))
        self.assertEqual(up_qt["mime"], "video/quicktime")
        accepted.append((up_qt["photo_id"], "video/quicktime", qt_raw))

        # Valid GIF89a accepted
        gif_raw = b"GIF89a\x01\x00\x01\x00\x80\x00\x00\x00\x00\x00\xff\xff\xff,\x00\x00\x00\x00\x01\x00\x01\x00\x00\x02\x02D\x01\x00;"
        st, _, b_gif = self._post_json(
            f"/api/room/{code}/photo",
            {"id": guest_id, "name": "anim.gif", "data": "data:image/gif;base64," + base64.b64encode(gif_raw).decode("ascii")},
        )
        self.assertEqual(st, 200)
        up_gif = json.loads(b_gif.decode("utf-8"))
        self.assertEqual(up_gif["mime"], "image/gif")
        accepted.append((up_gif["photo_id"], "image/gif", gif_raw))

        # HEIC disguised as video/mp4 must be rejected (400)
        heic_raw = b"\x00\x00\x00\x14ftypheic\x00\x00\x00\x00mif1"
        st, _, _ = self._post_json(
            f"/api/room/{code}/photo",
            {"id": guest_id, "name": "iphone.mp4", "data": "data:video/mp4;base64," + base64.b64encode(heic_raw).decode("ascii")},
        )
        self.assertEqual(st, 400)

        # Non-WebM Matroska disguised as video/webm must be rejected (400)
        mkv_raw = b"\x1a\x45\xdf\xa3\x9f\x42\x82\x88matroska\x00\x00"
        st, _, _ = self._post_json(
            f"/api/room/{code}/photo",
            {"id": guest_id, "name": "loop.webm", "data": "data:video/webm;base64," + base64.b64encode(mkv_raw).decode("ascii")},
        )
        self.assertEqual(st, 400)

        # SVG payload disguised as JPEG must be rejected (400)
        svg_raw = b'<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'
        st, _, _ = self._post_json(
            f"/api/room/{code}/photo",
            {"id": guest_id, "name": "evil.jpg", "data": "data:image/jpeg;base64," + base64.b64encode(svg_raw).decode("ascii")},
        )
        self.assertEqual(st, 400)

        for pid, expected_mime, expected_raw in accepted:
            st, hdrs, data = self._req("GET", f"/api/room/{code}/photo?k={key}&pid={pid}")
            self.assertEqual(st, 200)
            self.assertEqual(data, expected_raw)
            self.assertEqual(hdrs.get("Content-Type"), expected_mime)
            self.assertEqual(hdrs.get("X-Content-Type-Options"), "nosniff")
            self.assertEqual(hdrs.get("Content-Security-Policy"), "default-src 'none'")

        st, _, _ = self._post_json(f"/api/room/{code}/close", {"k": key})
        self.assertEqual(st, 200)

    def test_gzip_compression_and_vary_header(self):
        raw_disk = (ROOT / "src" / "js" / "party-games.js").read_bytes()

        conn1 = http.client.HTTPConnection("127.0.0.1", self.port, timeout=3)
        conn1.request("GET", "/src/js/party-games.js", headers={"Accept-Encoding": "gzip, deflate"})
        r1 = conn1.getresponse()
        b1 = r1.read()
        self.assertEqual(r1.status, 200)
        self.assertEqual(r1.getheader("Content-Encoding"), "gzip")
        self.assertEqual(r1.getheader("Vary"), "Accept-Encoding")
        self.assertLess(len(b1), len(raw_disk) * 0.5)
        self.assertEqual(gzip.decompress(b1), raw_disk)
        conn1.close()

        conn2 = http.client.HTTPConnection("127.0.0.1", self.port, timeout=3)
        conn2.request("GET", "/src/js/party-games.js", headers={"Accept-Encoding": "identity"})
        r2 = conn2.getresponse()
        b2 = r2.read()
        self.assertEqual(r2.status, 200)
        self.assertIsNone(r2.getheader("Content-Encoding"))
        self.assertEqual(r2.getheader("Vary"), "Accept-Encoding")
        self.assertEqual(b2, raw_disk)
        conn2.close()

        conn3 = http.client.HTTPConnection("127.0.0.1", self.port, timeout=3)
        conn3.request("GET", "/src/js/party-games.js", headers={"Accept-Encoding": "gzip;q=0"})
        r3 = conn3.getresponse()
        b3 = r3.read()
        self.assertEqual(r3.status, 200)
        self.assertIsNone(r3.getheader("Content-Encoding"))
        self.assertEqual(b3, raw_disk)
        conn3.close()

    def test_dayline_invite_kick_requests_hype_and_dtmf(self):
        st, _, rb = self._post_json("/api/room", {"mode": "mic"})
        self.assertEqual(st, 200)
        room = json.loads(rb)
        code, key = room["code"], room["key"]

        sse = http.client.HTTPConnection("127.0.0.1", self.port, timeout=4)
        sse.request("GET", f"/api/room/{code}/events?k={key}")
        sse_resp = sse.getresponse()
        self.assertEqual(sse_resp.status, 200)
        try:
            # 1. Host mints single-use invite PIN
            st_inv, _, ib = self._post_json(f"/api/room/{code}/invite", {"k": key, "slot": 4, "label": "SIP-Line4"})
            self.assertEqual(st_inv, 200)
            inv = json.loads(ib)
            self.assertEqual(inv["slot"], 4)
            self.assertEqual(len(inv["pin"]), 6)

            # 2. Caller joins with single-use callPin + via="asterisk"
            st_j, _, jb = self._post_json(f"/api/room/{code}/join", {"name": "SIP-Line4", "callPin": inv["pin"], "via": "asterisk"})
            self.assertEqual(st_j, 200)
            joined = json.loads(jb)
            self.assertEqual(joined["slot"], 4)

            # 3. Single-use invite replay is rejected
            st_rep, _, _ = self._post_json(f"/api/room/{code}/join", {"name": "Replay", "callPin": inv["pin"]})
            self.assertEqual(st_rep, 403)

            # 4. Guest posts song request, hype, valid & invalid DTMF
            st_rq, _, _ = self._post_json(f"/api/room/{code}/request", {"id": joined["id"], "title": "Take On Me", "artist": "a-ha"})
            self.assertEqual(st_rq, 200)
            st_hy, _, _ = self._post_json(f"/api/room/{code}/hype", {"id": joined["id"], "kind": "encore"})
            self.assertEqual(st_hy, 200)
            st_dt_bad, _, _ = self._post_json(f"/api/room/{code}/dtmf", {"id": joined["id"], "digit": "Z"})
            self.assertEqual(st_dt_bad, 400)
            st_dt_ok, _, _ = self._post_json(f"/api/room/{code}/dtmf", {"id": joined["id"], "digit": "A"})
            self.assertEqual(st_dt_ok, 200)

            # 5. Host clears requests and kicks caller
            self.assertEqual(self._post_json(f"/api/room/{code}/request-clear", {"k": key})[0], 200)
            self.assertEqual(self._post_json(f"/api/room/{code}/kick", {"k": key, "id": joined["id"]})[0], 200)
            self.assertEqual(self._post_json(f"/api/room/{code}/close", {"k": key})[0], 200)

            stream = sse_resp.read().decode("utf-8")
            self.assertIn('"via":"asterisk"', stream)
            self.assertIn("event: request\n", stream)
            self.assertIn("Take On Me", stream)
            self.assertIn("event: hype\n", stream)
            self.assertIn("event: dtmf\n", stream)
            self.assertIn('"kicked":true', stream)
        finally:
            sse.close()
            self._post_json(f"/api/room/{code}/close", {"k": key})

    def test_daycut_room_12_choices_and_turn_fields(self):
        guest_srv = serve.http.server.ThreadingHTTPServer(("127.0.0.1", 0), serve.GuestHandler)
        guest_port = guest_srv.server_address[1]
        gt = threading.Thread(target=guest_srv.serve_forever, daemon=True)
        gt.start()

        def guest_req(method, path, body=None, headers=None):
            conn = http.client.HTTPConnection("127.0.0.1", guest_port, timeout=5)
            hdrs = dict(headers or {})
            raw = body.encode("utf-8") if isinstance(body, str) else body
            if raw is not None:
                hdrs.setdefault("Content-Type", "application/json")
            conn.request(method, path, body=raw, headers=hdrs)
            resp = conn.getresponse()
            data = resp.read()
            conn.close()
            return resp.status, data

        code, key = "", ""
        try:
            st, _, rb = self._post_json("/api/room", {"mode": "party"})
            self.assertEqual(st, 200)
            room = json.loads(rb)
            code, key, pin = room["code"], room["key"], room["pin"]

            gst, jb1 = guest_req("POST", f"/api/room/{code}/join", body=json.dumps({"name": "Alex", "pin": pin}), headers={"X-DayAmp": "1"})
            self.assertEqual(gst, 200)
            p1 = json.loads(jb1)

            # 12 choices allowed, 13 rejected
            twelve = [f"Track {i+1}" for i in range(12)]
            st12, _, _ = self._post_json(f"/api/room/{code}/state", {
                "k": key, "game": "daycut", "phase": "open", "choices": twelve,
                "disabledChoices": [0, 3], "voteMode": "cut", "activeTurn": "Alex", "allowRevote": False, "reset": True
            })
            self.assertEqual(st12, 200)

            st13, _, _ = self._post_json(f"/api/room/{code}/state", {"k": key, "choices": twelve + ["Track 13"]})
            self.assertEqual(st13, 400)

            # guest-state exposes DayCut fields safely
            gst, gsb = guest_req("GET", f"/api/room/{code}/guest-state?id={p1['id']}")
            self.assertEqual(gst, 200)
            pt = json.loads(gsb)["party"]
            self.assertEqual(pt["game"], "daycut")
            self.assertEqual(len(pt["choices"]), 12)
            self.assertEqual(pt["disabledChoices"], [0, 3])
            self.assertEqual(pt["voteMode"], "cut")
            self.assertEqual(pt["activeTurn"], "Alex")
            self.assertEqual(pt["allowRevote"], False)

            # Disabled choice rejected with 409, out-of-range / bool rejected with 400, 1..11 accepted
            self.assertEqual(guest_req("POST", f"/api/room/{code}/answer", body=json.dumps({"id": p1["id"], "choice": 0}), headers={"X-DayAmp": "1"})[0], 409)
            self.assertEqual(guest_req("POST", f"/api/room/{code}/answer", body=json.dumps({"id": p1["id"], "choice": -1}), headers={"X-DayAmp": "1"})[0], 400)
            self.assertEqual(guest_req("POST", f"/api/room/{code}/answer", body=json.dumps({"id": p1["id"], "choice": 12}), headers={"X-DayAmp": "1"})[0], 400)
            self.assertEqual(guest_req("POST", f"/api/room/{code}/answer", body=json.dumps({"id": p1["id"], "choice": True}), headers={"X-DayAmp": "1"})[0], 400)
            self.assertEqual(guest_req("POST", f"/api/room/{code}/answer", body=json.dumps({"id": p1["id"], "choice": 11}), headers={"X-DayAmp": "1"})[0], 200)

            # Switching games clears DayCut-specific fields
            self.assertEqual(self._post_json(f"/api/room/{code}/state", {"k": key, "game": "jeopardy", "choices": ["A", "B", "C", "D"]})[0], 200)
            gst, gsb2 = guest_req("GET", f"/api/room/{code}/guest-state?id={p1['id']}")
            self.assertEqual(gst, 200)
            pt2 = json.loads(gsb2)["party"]
            self.assertEqual(pt2["disabledChoices"], [])
            self.assertEqual(pt2["voteMode"], "")
            self.assertEqual(pt2["activeTurn"], "")
            self.assertEqual(pt2["allowRevote"], False)
        finally:
            if code and key:
                self._post_json(f"/api/room/{code}/close", {"k": key})
            guest_srv.shutdown()
            guest_srv.server_close()
            gt.join(timeout=2)

    def test_media_search_validation_filtering_cache_and_guest_isolation(self):
        guest_srv = serve.http.server.ThreadingHTTPServer(("127.0.0.1", 0), serve.GuestHandler)
        guest_port = guest_srv.server_address[1]
        gt = threading.Thread(target=guest_srv.serve_forever, daemon=True)
        gt.start()

        with serve.MEDIA_SEARCH_LOCK:
            serve.MEDIA_SEARCH_CACHE.clear()
            serve.MEDIA_SEARCH_RATE.clear()
        orig_fetch = serve._media_search_fetch_upstream
        calls = []

        def fake_fetch(q_norm):
            calls.append(q_norm)
            return {
                "d": [
                    {
                        "l": "Interstellar",
                        "qid": "movie",
                        "y": 2014,
                        "s": "Matthew McConaughey",
                        "i": {"imageUrl": "https://m.media-amazon.com/images/M/MV5BTESTMOVIE._V1_.jpg"},
                    },
                    {
                        "l": "Spoofed Movie",
                        "qid": "movie",
                        "y": 2014,
                        "s": "Attacker",
                        "i": {"imageUrl": "https://evil.example/bad.jpg"},
                    },
                    {
                        "l": "Lolita from Space",
                        "qid": "tvMovie",
                        "rank": 47971,
                        "y": 2014,
                        "s": "Slop",
                        "i": {"imageUrl": "https://m.media-amazon.com/images/M/MV5BSKIP._V1_.jpg"},
                    },
                    {
                        "l": "Breaking Bad",
                        "qid": "tvSeries",
                        "y": 2008,
                        "s": "Bryan Cranston",
                        "i": {"imageUrl": "https://m.media-amazon.com/images/M/MV5BTESTTV._V1_QL75_UX1000_.jpg"},
                    },
                    {
                        "l": "Chrono Trigger",
                        "qid": "videoGame",
                        "y": 1995,
                        "s": "Square",
                        "i": {"imageUrl": "https://m.media-amazon.com/images/M/MV5BTESTGAME._V1_.jpg"},
                    },
                ]
            }

        serve._media_search_fetch_upstream = fake_fetch
        try:
            # Invalid type / empty query -> 400
            self.assertEqual(self._req("GET", "/api/media-search?type=bad&q=halo")[0], 400)
            self.assertEqual(self._req("GET", "/api/media-search?type=movie&q=%20%20")[0], 400)

            # Guest plane blocks /api/media-search with 404
            gconn = http.client.HTTPConnection("127.0.0.1", guest_port, timeout=5)
            gconn.request("GET", "/api/media-search?type=movie&q=interstellar")
            self.assertEqual(gconn.getresponse().status, 404)
            gconn.close()

            # Filtering per type + Amazon UX500 rewrite + spoofed host dropped
            st_m, _, bm = self._req("GET", "/api/media-search?type=movie&q=Interstellar")
            self.assertEqual(st_m, 200)
            rm = json.loads(bm)["results"]
            self.assertEqual(len(rm), 1)
            self.assertEqual(rm[0]["title"], "Interstellar")
            self.assertEqual(rm[0]["year"], "2014")
            self.assertEqual(rm[0]["art"], "https://m.media-amazon.com/images/M/MV5BTESTMOVIE._V1_UX500_.jpg")

            st_t, _, bt = self._req("GET", "/api/media-search?type=tv&q=Breaking+Bad")
            self.assertEqual(st_t, 200)
            rt = json.loads(bt)["results"]
            self.assertEqual([x["title"] for x in rt], ["Breaking Bad"])
            self.assertEqual(rt[0]["art"], "https://m.media-amazon.com/images/M/MV5BTESTTV._V1_UX500_.jpg")

            st_g, _, bg = self._req("GET", "/api/media-search?type=game&q=Chrono+Trigger")
            self.assertEqual(st_g, 200)
            rg = json.loads(bg)["results"]
            self.assertEqual([x["title"] for x in rg], ["Chrono Trigger"])
            self.assertEqual(len(calls), 3)

            # Repeat query serves from cache without calling upstream again
            st_m2, _, bm2 = self._req("GET", "/api/media-search?type=movie&q=Interstellar")
            self.assertEqual(st_m2, 200)
            self.assertEqual(json.loads(bm2)["results"], rm)
            self.assertEqual(len(calls), 3)
        finally:
            serve._media_search_fetch_upstream = orig_fetch
            with serve.MEDIA_SEARCH_LOCK:
                serve.MEDIA_SEARCH_CACHE.clear()
                serve.MEDIA_SEARCH_RATE.clear()
            guest_srv.shutdown()
            guest_srv.server_close()
            gt.join(timeout=2)

    def test_media_discover_year_genre_exclude_and_guest_isolation(self):
        guest_srv = serve.http.server.ThreadingHTTPServer(("127.0.0.1", 0), serve.GuestHandler)
        guest_port = guest_srv.server_address[1]
        gt = threading.Thread(target=guest_srv.serve_forever, daemon=True)
        gt.start()

        with serve.MEDIA_SEARCH_LOCK:
            serve.MEDIA_POOL_CACHE.clear()
            serve.MEDIA_TITLE_CACHE.clear()
            serve.MEDIA_DISCOVER_RATE.clear()
            serve.MEDIA_AUX_FEED_CACHE.clear()
        orig_imdb = serve._media_search_fetch_upstream
        orig_wiki = serve._wiki_get_json
        orig_https = serve._https_get_json
        wiki_calls = []
        tvmaze_calls = []

        def fake_wiki(params):
            wiki_calls.append(dict(params))
            if params.get("prop") == "sections":
                return {"parse": {"sections": [{"index": "2", "line": "Highest-grossing films"}]}}
            return {
                "parse": {
                    "wikitext": {
                        "*": (
                            "* ''[[The Matrix]]''<ref>''[[Variety]]''</ref>\n"
                            "* ''[[Fight Club]]''\n"
                            "* ''[[The Sixth Sense]]''\n"
                            "* ''[[Toy Story 2]]''\n"
                            "* ''[[Edge (magazine)|Edge]]''\n"
                        )
                    }
                }
            }

        imdb_map = {
            "the matrix": {"l": "The Matrix", "qid": "movie", "y": 1999, "s": "Keanu Reeves", "i": {"imageUrl": "https://m.media-amazon.com/images/M/MATRIX._V1_.jpg"}},
            "fight club": {"l": "Fight Club", "qid": "movie", "y": 1999, "s": "Brad Pitt", "i": {"imageUrl": "https://m.media-amazon.com/images/M/FIGHT._V1_.jpg"}},
            "the sixth sense": {"l": "The Sixth Sense", "qid": "movie", "y": 1999, "s": "Bruce Willis", "i": {"imageUrl": "https://m.media-amazon.com/images/M/SIXTH._V1_.jpg"}},
            "toy story 2": {"l": "Toy Story 2", "qid": "movie", "y": 1999, "s": "Tom Hanks", "i": {"imageUrl": "https://m.media-amazon.com/images/M/TOY2._V1_.jpg"}},
        }

        def fake_imdb(q_norm):
            row = imdb_map.get(q_norm)
            return {"d": [row]} if row else {"d": []}

        def fake_https(host, path, **kwargs):
            if host == "api.tvmaze.com":
                tvmaze_calls.append(path)
                if "page=0" in path:
                    return [
                        {"name": "Parks and Recreation", "premiered": "2009-04-09", "genres": ["Comedy"], "weight": 95, "rating": {"average": 8.6}, "image": {"medium": "https://static.tvmaze.com/uploads/images/medium_portrait/1/1.jpg"}},
                        {"name": "Community", "premiered": "2009-09-17", "genres": ["Comedy"], "weight": 94, "rating": {"average": 8.5}, "image": {"medium": "https://static.tvmaze.com/uploads/images/medium_portrait/2/2.jpg"}},
                        {"name": "Breaking Bad", "premiered": "2008-01-20", "genres": ["Drama", "Crime"], "weight": 99, "rating": {"average": 9.3}, "image": {"medium": "https://static.tvmaze.com/uploads/images/medium_portrait/3/3.jpg"}},
                    ]
                return []
            return orig_https(host, path, **kwargs)

        serve._media_search_fetch_upstream = fake_imdb
        serve._wiki_get_json = fake_wiki
        serve._https_get_json = fake_https
        try:
            # Validation errors -> 400
            self.assertEqual(self._req("GET", "/api/media-discover?type=bad&mode=year&value=1999")[0], 400)
            self.assertEqual(self._req("GET", "/api/media-discover?type=movie&mode=bad&value=1999")[0], 400)
            self.assertEqual(self._req("GET", "/api/media-discover?type=movie&mode=year&value=1890")[0], 400)
            self.assertEqual(self._req("GET", "/api/media-discover?type=movie&mode=decade&value=xyz")[0], 400)

            # GuestHandler blocks /api/media-discover with 404
            gconn = http.client.HTTPConnection("127.0.0.1", guest_port, timeout=5)
            gconn.request("GET", "/api/media-discover?type=movie&mode=year&value=1999")
            self.assertEqual(gconn.getresponse().status, 404)
            gconn.close()

            # Year discovery returns first 2 unseen movies and filters magazine links
            st1, _, b1 = self._req("GET", "/api/media-discover?type=movie&mode=year&value=1999&count=2&seed=1")
            self.assertEqual(st1, 200)
            d1 = json.loads(b1)
            titles1 = [r["title"] for r in d1["results"]]
            self.assertEqual(len(titles1), 2)
            self.assertEqual(d1["poolSize"], 4)
            self.assertNotIn("Edge", titles1)
            self.assertNotIn("Variety", titles1)
            wiki_n = len(wiki_calls)

            # Exclude first batch -> pulls strictly unseen remainder without re-hitting Wikipedia
            excl = serve.urllib.parse.quote("|".join(titles1))
            st2, _, b2 = self._req("GET", f"/api/media-discover?type=movie&mode=year&value=1999&count=2&seed=2&exclude={excl}")
            self.assertEqual(st2, 200)
            d2 = json.loads(b2)
            titles2 = [r["title"] for r in d2["results"]]
            self.assertEqual(len(titles2), 2)
            self.assertEqual(set(titles1) & set(titles2), set())
            self.assertEqual(set(titles1) | set(titles2), {"The Matrix", "Fight Club", "The Sixth Sense", "Toy Story 2"})
            self.assertEqual(len(wiki_calls), wiki_n)

            # TV genre filter pulls direct TVMaze art and caches feed across calls
            st3, _, b3 = self._req("GET", "/api/media-discover?type=tv&mode=genre&value=comedy&count=4")
            self.assertEqual(st3, 200)
            tv_titles = [r["title"] for r in json.loads(b3)["results"]]
            self.assertEqual(set(tv_titles), {"Parks and Recreation", "Community"})
            tv_calls_first = len(tvmaze_calls)
            st4, _, b4 = self._req("GET", "/api/media-discover?type=tv&mode=genre&value=comedy&count=4&seed=5")
            self.assertEqual(st4, 200)
            self.assertEqual(len(tvmaze_calls), tv_calls_first)
        finally:
            serve._media_search_fetch_upstream = orig_imdb
            serve._wiki_get_json = orig_wiki
            serve._https_get_json = orig_https
            with serve.MEDIA_SEARCH_LOCK:
                serve.MEDIA_POOL_CACHE.clear()
                serve.MEDIA_TITLE_CACHE.clear()
                serve.MEDIA_DISCOVER_RATE.clear()
                serve.MEDIA_AUX_FEED_CACHE.clear()
            guest_srv.shutdown()
            guest_srv.server_close()
            gt.join(timeout=2)

    def test_discord_voice_overlay_and_guest_speak_isolation(self):
        guest_srv = serve.http.server.ThreadingHTTPServer(("127.0.0.1", 0), serve.GuestHandler)
        guest_port = guest_srv.server_address[1]
        gt = threading.Thread(target=guest_srv.serve_forever, daemon=True)
        gt.start()
        try:
            # 1. Host plane GET / POST /api/discord/state works & sanitizes
            st0, _, b0 = self._req("GET", "/api/discord/state")
            self.assertEqual(st0, 200)
            self.assertIn("members", json.loads(b0))

            payload = json.dumps({
                "channel": "Late Night Couch",
                "game": "whoseline",
                "gameTitle": "Day's Line · Hoedown",
                "topic": "Awkward elevator small talk",
                "spotlight": {"up": "Wayne", "next": "Colin", "role": "ON MIC"},
                "members": [
                    {"name": "Wayne", "speaking": True, "avatar": "https://cdn.discordapp.com/avatars/1/abc.png"},
                    {"name": "Colin", "speaking": False, "avatar": "https://evil.example/tracker.png"},
                ],
            }).encode()
            st1, _, b1 = self._req(
                "POST", "/api/discord/state",
                body=payload,
                headers={"X-DayAmp": "1", "Content-Type": "application/json", "Origin": f"http://127.0.0.1:{self.port}"},
            )
            self.assertEqual(st1, 200)
            d1 = json.loads(b1)["state"]
            self.assertEqual(d1["channel"], "Late Night Couch")
            self.assertEqual(d1["spotlight"]["up"], "Wayne")
            self.assertEqual(d1["members"][0]["avatar"], "https://cdn.discordapp.com/avatars/1/abc.png")
            self.assertEqual(d1["members"][1]["avatar"], "", "non-Discord avatar URL must be stripped")

            # 2. Missing X-DayAmp or cross-origin CSRF write to /api/discord/state is rejected (403)
            st_nohdr, _, _ = self._req(
                "POST", "/api/discord/state",
                body=payload,
                headers={"Content-Type": "application/json", "Origin": f"http://127.0.0.1:{self.port}"},
            )
            self.assertEqual(st_nohdr, 403)
            st_csrf, _, _ = self._req(
                "POST", "/api/discord/state",
                body=payload,
                headers={"X-DayAmp": "1", "Content-Type": "application/json", "Origin": "https://evil.example"},
            )
            self.assertEqual(st_csrf, 403)

            # 3. GuestHandler blocks /api/discord/* completely (404)
            gconn = http.client.HTTPConnection("127.0.0.1", guest_port, timeout=5)
            gconn.request("GET", "/api/discord/state")
            self.assertEqual(gconn.getresponse().status, 404)
            gconn.close()
            gconn2 = http.client.HTTPConnection("127.0.0.1", guest_port, timeout=5)
            gconn2.request("POST", "/api/discord/state", body=payload, headers={"X-DayAmp": "1", "Content-Type": "application/json"})
            self.assertEqual(gconn2.getresponse().status, 404)
            gconn2.close()

            # 4. Guest /api/room/<code>/speak updates voice ring state for joined PIN-authenticated guest
            st_rm, _, b_rm = self._req("POST", "/api/room", body=b'{"kind":"party","game":"whoseline"}', headers={"X-DayAmp": "1", "Content-Type": "application/json"})
            self.assertEqual(st_rm, 200)
            rm = json.loads(b_rm)
            code, pin, key = rm["code"], rm["pin"], rm["key"]
            ghdr = {"X-DayAmp": "1", "Content-Type": "application/json"}
            gjoin = http.client.HTTPConnection("127.0.0.1", guest_port, timeout=5)
            gjoin.request("POST", f"/api/room/{code}/join", body=json.dumps({"name": "Ryan", "pin": pin}).encode(), headers=ghdr)
            jr = gjoin.getresponse()
            self.assertEqual(jr.status, 200)
            gid = json.loads(jr.read())["id"]
            gjoin.close()

            gspeak = http.client.HTTPConnection("127.0.0.1", guest_port, timeout=5)
            gspeak.request("POST", f"/api/room/{code}/speak", body=json.dumps({"id": gid, "speaking": True, "muted": False}).encode(), headers=ghdr)
            sr = gspeak.getresponse()
            self.assertEqual(sr.status, 200)
            sdata = json.loads(sr.read())
            self.assertTrue(sdata.get("ok"))
            gspeak.close()

            # Unknown guest id -> 404
            gbad = http.client.HTTPConnection("127.0.0.1", guest_port, timeout=5)
            gbad.request("POST", f"/api/room/{code}/speak", body=json.dumps({"id": "bogus", "speaking": True}).encode(), headers=ghdr)
            self.assertEqual(gbad.getresponse().status, 404)
            gbad.close()

            # Close room cleanly
            self._req("DELETE", f"/api/room/{code}", headers={"X-DayAmp": "1", "X-Room-Key": key})
        finally:
            guest_srv.shutdown()
            guest_srv.server_close()
            gt.join(timeout=2)


if __name__ == "__main__":
    unittest.main()
