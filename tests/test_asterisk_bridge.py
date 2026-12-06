"""Unit & live loopback tests for tools/asterisk_bridge.py."""

import http.client
import json
import math
import pathlib
import struct
import subprocess
import sys
import threading
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
import serve  # noqa: E402
from tools import asterisk_bridge  # noqa: E402


class AsteriskBridgeTests(unittest.TestCase):
    def test_self_test_cli_passes(self):
        proc = subprocess.run(
            [sys.executable, str(ROOT / "tools" / "asterisk_bridge.py"), "--self-test"],
            capture_output=True, text=True, timeout=10,
        )
        self.assertEqual(proc.returncode, 0, proc.stdout + proc.stderr)
        self.assertIn("OK asterisk_bridge self-test", proc.stdout)

    def test_dsp_codecs_and_dtmf_detection(self):
        sr = 8000
        sine_a4 = [0.6 * math.sin(2.0 * math.pi * 440.0 * i / sr) for i in range(400)]
        pcm = struct.pack(f"<{len(sine_a4)}h", *[int(s * 32767) for s in sine_a4])
        dec = asterisk_bridge.decode_slin16_frame(pcm)
        hz, clar = asterisk_bridge.yin_pitch(dec, sample_rate=sr)
        self.assertAlmostEqual(hz, 440.0, delta=4.0)
        self.assertGreater(clar, 0.85)

        ulaw = bytes(asterisk_bridge.encode_ulaw_sample(s) for s in sine_a4)
        dec_u = asterisk_bridge.decode_ulaw_frame(ulaw)
        hz_u, clar_u = asterisk_bridge.yin_pitch(dec_u, sample_rate=sr)
        self.assertAlmostEqual(hz_u, 440.0, delta=5.0)
        self.assertGreater(clar_u, 0.8)

        silence = [0.0] * 320
        self.assertEqual(asterisk_bridge.yin_pitch(silence, sr), (0.0, 0.0))

        dtmf_star = [
            0.4 * (math.sin(2 * math.pi * 941.0 * i / sr) + math.sin(2 * math.pi * 1209.0 * i / sr))
            for i in range(320)
        ]
        self.assertEqual(asterisk_bridge.detect_dtmf(dtmf_star, sr), "*")

        dtmf_d = [
            0.4 * (math.sin(2 * math.pi * 941.0 * i / sr) + math.sin(2 * math.pi * 1633.0 * i / sr))
            for i in range(320)
        ]
        self.assertEqual(asterisk_bridge.detect_dtmf(dtmf_d, sr), "D")
        self.assertIsNone(asterisk_bridge.detect_dtmf(sine_a4[:320], sr))

    def test_loopback_bridge_to_serve_room(self):
        srv = serve.http.server.ThreadingHTTPServer(("127.0.0.1", 0), serve.Handler)
        port = srv.server_address[1]
        t = threading.Thread(target=srv.serve_forever, daemon=True)
        t.start()
        try:
            conn = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
            conn.request("POST", "/api/room", body=b"{}", headers={"X-DayAmp": "1", "Content-Type": "application/json"})
            room = json.loads(conn.getresponse().read())

            conn.request(
                "POST", f"/api/room/{room['code']}/invite",
                body=json.dumps({"k": room["key"], "slot": 2, "label": "TrunkLine2"}).encode(),
                headers={"X-DayAmp": "1", "Content-Type": "application/json"},
            )
            inv = json.loads(conn.getresponse().read())
            conn.close()

            sse = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
            sse.request("GET", f"/api/room/{room['code']}/events?k={room['key']}")
            sse_resp = sse.getresponse()

            client = asterisk_bridge.DayAmpRoomClient(f"http://127.0.0.1:{port}", room["code"])
            joined = client.join(call_pin=inv["pin"], slot=2, label="TrunkLine2")
            self.assertIsNotNone(joined)
            self.assertEqual(joined["slot"], 2)
            self.assertTrue(client.sync_clock())

            bridge = asterisk_bridge.AsteriskUdpBridge(client, codec="slin16", sample_rate=8000)
            sr = 8000
            samples = [int(0.6 * 32767 * math.sin(2 * math.pi * 440.0 * i / sr)) for i in range(320)]
            slin_pkt = struct.pack("!BBHII", 0x80, 10, 1, 320, 0xABCDEF01) + struct.pack("<320h", *samples)
            for seq in range(4):
                bridge.process_packet(slin_pkt, now_ms=1000.0 + seq * 40)

            rfc_pkt = struct.pack("!BBHII", 0x80, 101, 5, 640, 0xABCDEF01) + struct.pack("!BBH", 12, 0x8A, 800)  # 'A'
            res_dtmf = bridge.process_packet(rfc_pkt)
            self.assertEqual(res_dtmf["dtmf"], "A")

            c2 = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
            c2.request("POST", f"/api/room/{room['code']}/close", body=json.dumps({"k": room["key"]}).encode(), headers={"X-DayAmp": "1", "Content-Type": "application/json"})
            c2.getresponse().read()
            c2.close()

            stream = sse_resp.read().decode("utf-8")
            sse.close()
            self.assertIn('"via":"asterisk"', stream)
            self.assertIn("event: pitch\n", stream)
            self.assertIn("event: dtmf\n", stream)
            self.assertIn('"digit":"A"', stream)
        finally:
            with serve.MIC_LOCK:
                for r in serve.MIC.values():
                    r["closed"] = True
                serve.MIC.clear()
                serve.MIC_LOCK.notify_all()
            srv.shutdown()
            srv.server_close()
            t.join(timeout=2)


if __name__ == "__main__":
    unittest.main()
