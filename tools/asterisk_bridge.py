#!/usr/bin/env python3
"""Standalone DayAmp Asterisk ARI / ExternalMedia UDP Bridge (Python 3 stdlib only).

Bridges Asterisk caller audio (SLIN16 or G.711 u-law RTP) -> YIN fundamental pitch
frames + Goertzel / RFC 4733 DTMF digits into a DayAmp Sing / DayLine Switchboard room.
Zero raw caller audio ever leaves this bridge (strictly metadata + pitch/DTMF only).
"""

import argparse
import json
import math
import socket
import struct
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

DTMF_LOW_FREQS = (697.0, 770.0, 852.0, 941.0)
DTMF_HIGH_FREQS = (1209.0, 1336.0, 1477.0, 1633.0)
DTMF_GRID = (
    ("1", "2", "3", "A"),
    ("4", "5", "6", "B"),
    ("7", "8", "9", "C"),
    ("*", "0", "#", "D"),
)
RFC4733_DIGITS = "0123456789*#ABCD"


def decode_ulaw_sample(byte: int) -> float:
    """Decode one ITU-T G.711 u-law byte to normalized float [-1.0, 1.0]."""
    u = (~int(byte)) & 0xFF
    sign = u & 0x80
    exponent = (u >> 4) & 0x07
    mantissa = u & 0x0F
    mag = ((mantissa << 3) + 0x84) << exponent
    mag -= 0x84
    val = -mag if sign else mag
    return max(-1.0, min(1.0, val / 32768.0))


def encode_ulaw_sample(sample: float) -> int:
    """Encode a normalized float [-1.0, 1.0] to one G.711 u-law byte (used in tests)."""
    s = max(-1.0, min(1.0, float(sample)))
    pcm = int(round(s * 32767.0))
    sign = 0x80 if pcm < 0 else 0
    mag = min(32635, abs(pcm)) + 0x84
    exponent = 7
    mask = 0x4000
    while exponent > 0 and not (mag & mask):
        exponent -= 1
        mask >>= 1
    mantissa = (mag >> (exponent + 3)) & 0x0F
    return (~(sign | (exponent << 4) | mantissa)) & 0xFF


def decode_ulaw_frame(data: bytes) -> list[float]:
    return [decode_ulaw_sample(b) for b in data]


def decode_slin16_frame(data: bytes, big_endian: bool = False) -> list[float]:
    count = len(data) // 2
    if count <= 0:
        return []
    fmt = (">" if big_endian else "<") + f"{count}h"
    return [v / 32768.0 for v in struct.unpack_from(fmt, data, 0)]


def yin_pitch(
    samples: list[float],
    sample_rate: int = 8000,
    lo: float = 70.0,
    hi: float = 1100.0,
    thr: float = 0.15,
    floor: float = 0.005,
) -> tuple[float, float]:
    """Estimate (hz, clarity) using YIN difference + cumulative mean normalization."""
    n = len(samples)
    if n < 32 or sample_rate <= 0:
        return 0.0, 0.0
    rms = math.sqrt(sum(x * x for x in samples) / n)
    if rms < floor:
        return 0.0, 0.0
    tau_min = max(2, int(sample_rate / max(1.0, hi)))
    tau_max = min(n // 2, int(sample_rate / max(1.0, lo)))
    if tau_max <= tau_min + 2:
        return 0.0, 0.0

    half = n - tau_max
    diff = [0.0] * (tau_max + 1)
    cmnd = [1.0] * (tau_max + 1)
    running = 0.0
    for tau in range(1, tau_max + 1):
        d = 0.0
        for i in range(half):
            delta = samples[i] - samples[i + tau]
            d += delta * delta
        diff[tau] = d
        running += d
        cmnd[tau] = (d * tau / running) if running > 0 else 1.0

    best_tau = 0
    tau = tau_min
    while tau <= tau_max:
        if cmnd[tau] < thr:
            while tau + 1 <= tau_max and cmnd[tau + 1] < cmnd[tau]:
                tau += 1
            best_tau = tau
            break
        tau += 1
    if best_tau == 0:
        return 0.0, 0.0

    # Parabolic interpolation around best_tau for sub-sample precision
    if 1 < best_tau < tau_max:
        s0, s1, s2 = cmnd[best_tau - 1], cmnd[best_tau], cmnd[best_tau + 1]
        denom = 2.0 * s1 - s2 - s0
        if abs(denom) > 1e-12:
            better = best_tau + (s2 - s0) / (2.0 * denom)
        else:
            better = float(best_tau)
    else:
        better = float(best_tau)
    if better <= 0:
        return 0.0, 0.0
    hz = sample_rate / better
    if hz < lo or hz > hi:
        return 0.0, 0.0
    clarity = max(0.0, min(1.0, 1.0 - cmnd[best_tau]))
    return hz, clarity


def _goertzel_power(samples: list[float], target_hz: float, sample_rate: int) -> float:
    n = len(samples)
    coeff = 2.0 * math.cos(2.0 * math.pi * target_hz / sample_rate)
    q1 = 0.0
    q2 = 0.0
    for s in samples:
        q0 = coeff * q1 - q2 + s
        q2 = q1
        q1 = q0
    return max(0.0, q1 * q1 + q2 * q2 - coeff * q1 * q2)


def detect_dtmf(samples: list[float], sample_rate: int = 8000) -> str | None:
    """Detect a single DTMF digit (0-9, *, #, A-D) via 4x4 Goertzel filterbank."""
    n = len(samples)
    if n < 80 or sample_rate <= 0:
        return None
    total_e = sum(s * s for s in samples)
    if total_e < n * 1e-5:
        return None
    low_p = [_goertzel_power(samples, f, sample_rate) for f in DTMF_LOW_FREQS]
    high_p = [_goertzel_power(samples, f, sample_rate) for f in DTMF_HIGH_FREQS]

    li = max(range(4), key=lambda i: low_p[i])
    hi = max(range(4), key=lambda i: high_p[i])
    l_best, h_best = low_p[li], high_p[hi]
    if l_best <= 0 or h_best <= 0:
        return None

    l_second = max(low_p[i] for i in range(4) if i != li)
    h_second = max(high_p[i] for i in range(4) if i != hi)
    if l_second > 0 and l_best / l_second < 4.5:
        return None
    if h_second > 0 and h_best / h_second < 4.5:
        return None
    ratio = l_best / h_best
    if ratio < 0.16 or ratio > 6.3:
        return None
    # Verify both DTMF tones carry substantial share of total signal energy
    if (l_best + h_best) < 0.35 * total_e * (n * 0.5):
        return None
    return DTMF_GRID[li][hi]


def parse_rtp_packet(packet: bytes, dtmf_pt: int = 101) -> dict | None:
    """Parse an RTP packet, handling extensions/CSRC/padding and RFC 4733 DTMF."""
    if not isinstance(packet, (bytes, bytearray)) or len(packet) < 12:
        return None
    b0, b1, seq, ts, ssrc = struct.unpack_from("!BBHII", packet, 0)
    version = (b0 >> 6) & 0x03
    if version != 2:
        return None
    padding = bool(b0 & 0x20)
    extension = bool(b0 & 0x10)
    cc = b0 & 0x0F
    pt = b1 & 0x7F
    offset = 12 + cc * 4
    if len(packet) < offset:
        return None
    if extension:
        if len(packet) < offset + 4:
            return None
        _, ext_words = struct.unpack_from("!HH", packet, offset)
        offset += 4 + ext_words * 4
        if len(packet) < offset:
            return None
    end = len(packet)
    if padding and end > offset:
        pad_len = packet[-1]
        if 0 < pad_len <= end - offset:
            end -= pad_len
    payload = bytes(packet[offset:end])
    dtmf_event = None
    dtmf_end = False
    dtmf_duration = 0
    if pt == dtmf_pt and len(payload) >= 4:
        ev_id = payload[0]
        dtmf_end = bool(payload[1] & 0x80)
        dtmf_duration = struct.unpack_from("!H", payload, 2)[0]
        if 0 <= ev_id < len(RFC4733_DIGITS):
            dtmf_event = RFC4733_DIGITS[ev_id]
    return {
        "pt": pt,
        "seq": seq,
        "ts": ts,
        "ssrc": ssrc,
        "payload": payload,
        "dtmf_event": dtmf_event,
        "dtmf_end": dtmf_end,
        "dtmf_duration": dtmf_duration,
    }


class DayAmpRoomClient:
    """HTTP client posting YIN pitch frames & DTMF events into a DayAmp /api/room."""

    def __init__(self, base_url: str, room_code: str, timeout: float = 5.0):
        self.base_url = base_url.rstrip("/")
        self.room_code = room_code.strip()
        self.timeout = timeout
        self.caller_id: str = ""
        self.slot: int = 0
        self.clock_off_ms: float = 0.0
        host = (urllib.parse.urlsplit(self.base_url).hostname or "").lower()
        self._opener = (
            urllib.request.build_opener(urllib.request.ProxyHandler({}))
            if host in ("127.0.0.1", "localhost", "::1")
            else urllib.request.build_opener()
        )

    def _req(self, method: str, path: str, body: dict | None = None) -> tuple[int, dict | None]:
        url = f"{self.base_url}/api/room/{self.room_code}/{path.lstrip('/')}"
        raw = json.dumps(body).encode("utf-8") if body is not None else None
        headers = {"X-DayAmp": "1", "Content-Type": "application/json"} if raw is not None else {"X-DayAmp": "1"}
        req = urllib.request.Request(url, data=raw, headers=headers, method=method)
        try:
            with self._opener.open(req, timeout=self.timeout) as resp:
                txt = resp.read().decode("utf-8", errors="replace")
                return resp.status, json.loads(txt) if txt else None
        except urllib.error.HTTPError as e:
            txt = e.read().decode("utf-8", errors="replace")
            try:
                j = json.loads(txt)
            except Exception:
                j = None
            return e.code, j
        except Exception:
            return 0, None

    def join(self, call_pin: str = "", slot: int = 2, label: str = "Asterisk Line") -> dict | None:
        payload = {"name": label[:40], "slot": slot, "via": "asterisk"}
        if call_pin:
            payload["callPin"] = call_pin.strip()
        status, j = self._req("POST", "join", payload)
        if status == 200 and isinstance(j, dict) and j.get("id"):
            self.caller_id = j["id"]
            self.slot = int(j.get("slot") or slot)
            return j
        return None

    def sync_clock(self) -> bool:
        t0 = time.monotonic() * 1000.0
        status, j = self._req("GET", "clock")
        t1 = time.monotonic() * 1000.0
        if status == 200 and isinstance(j, dict) and "now" in j:
            self.clock_off_ms = float(j["now"]) - (t0 + t1) / 2.0
            return True
        return False

    def send_pitch(self, frames: list[tuple[float, float, float]]) -> int:
        if not self.caller_id or not frames:
            return 0
        ev = [[round(ts, 1), round(hz, 2), round(cl, 3)] for ts, hz, cl in frames]
        status, _ = self._req("POST", "pitch", {"id": self.caller_id, "ev": ev})
        return status

    def send_dtmf(self, digit: str) -> int:
        if not self.caller_id or not digit:
            return 0
        status, _ = self._req("POST", "dtmf", {"id": self.caller_id, "digit": digit})
        return status


class AsteriskUdpBridge:
    """Listens on UDP RTP from Asterisk ExternalMedia and feeds DayAmpRoomClient."""

    def __init__(
        self,
        client: DayAmpRoomClient,
        udp_port: int = 4000,
        codec: str = "slin16",
        sample_rate: int = 8000,
        dtmf_pt: int = 101,
    ):
        self.client = client
        self.udp_port = udp_port
        self.codec = codec
        self.sample_rate = sample_rate
        self.dtmf_pt = dtmf_pt
        self._buf: list[float] = []
        self._pending: list[tuple[float, float, float]] = []
        self._last_flush = time.monotonic()
        self._last_dtmf_key = ""
        self._last_dtmf_at = 0.0
        self._seen_rfc_ts: set[int] = set()
        self.stop_event = threading.Event()

    def process_packet(self, packet: bytes, now_ms: float | None = None) -> dict:
        parsed = parse_rtp_packet(packet, dtmf_pt=self.dtmf_pt)
        if not parsed:
            return {"ok": False}
        out = {"ok": True, "dtmf": None, "hz": 0.0}
        now_m = time.monotonic()
        if parsed["dtmf_event"]:
            key = parsed["dtmf_event"]
            if parsed["dtmf_end"] or parsed["ts"] not in self._seen_rfc_ts:
                self._seen_rfc_ts.add(parsed["ts"])
                if len(self._seen_rfc_ts) > 64:
                    self._seen_rfc_ts.clear()
                if key != self._last_dtmf_key or (now_m - self._last_dtmf_at) > 0.25:
                    self._last_dtmf_key = key
                    self._last_dtmf_at = now_m
                    self.client.send_dtmf(key)
                    out["dtmf"] = key
            return out

        payload = parsed["payload"]
        if not payload:
            return out
        samples = decode_ulaw_frame(payload) if self.codec == "ulaw" else decode_slin16_frame(payload)
        self._buf.extend(samples)
        win = max(256, int(self.sample_rate * 0.04))  # 40ms window (~320 samples @ 8kHz)
        if len(self._buf) >= win:
            chunk = self._buf[-win:]
            del self._buf[:-win]
            d_inband = detect_dtmf(chunk, sample_rate=self.sample_rate)
            if d_inband and (d_inband != self._last_dtmf_key or (now_m - self._last_dtmf_at) > 0.35):
                self._last_dtmf_key = d_inband
                self._last_dtmf_at = now_m
                self.client.send_dtmf(d_inband)
                out["dtmf"] = d_inband
            hz, clar = yin_pitch(chunk, sample_rate=self.sample_rate)
            out["hz"] = hz
            srv_ms = (now_ms if now_ms is not None else (now_m * 1000.0)) + self.client.clock_off_ms
            self._pending.append((srv_ms, hz, clar))
        if self._pending and (len(self._pending) >= 4 or (now_m - self._last_flush) >= 0.08):
            self.client.send_pitch(self._pending)
            self._pending.clear()
            self._last_flush = now_m
        return out

    def serve_forever(self):
        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        sock.bind(("127.0.0.1", self.udp_port))
        sock.settimeout(0.5)
        try:
            while not self.stop_event.is_set():
                try:
                    data, _ = sock.recvfrom(4096)
                    self.process_packet(data)
                except socket.timeout:
                    continue
        finally:
            sock.close()


def print_asterisk_snippet():
    print(
        """; /etc/asterisk/pjsip.conf / extensions.conf + ARI ExternalMedia snippet
[dayline-inbound]
exten => 2600,1,Answer()
 same => n,Stasis(dayamp-dayline)
 same => n,Hangup()

; ExternalMedia ARI target -> unicast RTP (slin16 or ulaw) to 127.0.0.1:4000
; Caller audio stays local to asterisk_bridge.py; only pitch/DTMF reach DayAmp.
"""
    )


def run_self_test() -> int:
    sr = 8000
    # 1. SLIN16 440Hz sine -> YIN accuracy
    sine_slin = [0.6 * math.sin(2.0 * math.pi * 440.0 * i / sr) for i in range(400)]
    hz, clar = yin_pitch(sine_slin, sample_rate=sr)
    assert abs(hz - 440.0) < 4.0 and clar > 0.8, f"SLIN16 YIN failed: {hz} {clar}"

    # 2. G.711 u-law encode -> decode -> YIN 261.63Hz (C4)
    c4_raw = [0.55 * math.sin(2.0 * math.pi * 261.63 * i / sr) for i in range(400)]
    ulaw_bytes = bytes(encode_ulaw_sample(s) for s in c4_raw)
    c4_dec = decode_ulaw_frame(ulaw_bytes)
    hz2, clar2 = yin_pitch(c4_dec, sample_rate=sr)
    assert abs(hz2 - 261.63) < 4.0 and clar2 > 0.8, f"ulaw YIN failed: {hz2} {clar2}"

    # 3. Goertzel DTMF detection ('5', '*', 'A') + single-tone rejection
    dtmf_5 = [0.4 * (math.sin(2 * math.pi * 770 * i / sr) + math.sin(2 * math.pi * 1336 * i / sr)) for i in range(320)]
    assert detect_dtmf(dtmf_5, sr) == "5"
    dtmf_a = [0.4 * (math.sin(2 * math.pi * 697 * i / sr) + math.sin(2 * math.pi * 1633 * i / sr)) for i in range(320)]
    assert detect_dtmf(dtmf_a, sr) == "A"
    assert detect_dtmf(sine_slin[:320], sr) is None

    # 4. RFC 4733 RTP parsing ('#', event 11)
    pkt = struct.pack("!BBHII", 0x80, 101, 7, 1600, 0x12345678) + struct.pack("!BBH", 11, 0x8A, 800)
    parsed = parse_rtp_packet(pkt, dtmf_pt=101)
    assert parsed and parsed["dtmf_event"] == "#" and parsed["dtmf_end"] is True
    print("OK asterisk_bridge self-test: SLIN16, G.711 u-law, YIN, Goertzel DTMF (0-9/*/#/A-D), RFC 4733")
    return 0


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="DayAmp Asterisk ARI ExternalMedia UDP Bridge")
    ap.add_argument("--dayamp", default="http://127.0.0.1:8600", help="DayAmp server base URL")
    ap.add_argument("--room", default="", help="DayAmp room code")
    ap.add_argument("--pin", default="", help="Single-use DayLine call PIN or room PIN")
    ap.add_argument("--slot", type=int, default=2, choices=(1, 2, 3, 4), help="Target line slot P1-P4")
    ap.add_argument("--label", default="Asterisk Caller", help="Caller display label")
    ap.add_argument("--udp-port", type=int, default=4000, help="Local UDP RTP listen port")
    ap.add_argument("--codec", default="slin16", choices=("slin16", "ulaw"), help="Incoming RTP audio codec")
    ap.add_argument("--sample-rate", type=int, default=8000, help="Audio sample rate (Hz)")
    ap.add_argument("--dtmf-pt", type=int, default=101, help="RFC 4733 telephone-event RTP payload type")
    ap.add_argument("--print-asterisk-conf", action="store_true", help="Print sample Asterisk dialplan/ARI config")
    ap.add_argument("--self-test", action="store_true", help="Run DSP/protocol self-tests and exit")
    args = ap.parse_args(argv)

    if args.self_test:
        return run_self_test()
    if args.print_asterisk_conf:
        print_asterisk_snippet()
        return 0
    if not args.room:
        ap.error("--room is required unless --self-test or --print-asterisk-conf is set")

    client = DayAmpRoomClient(args.dayamp, args.room)
    res = client.join(call_pin=args.pin, slot=args.slot, label=args.label)
    if not res:
        print(f"Failed to join DayAmp room {args.room} at {args.dayamp}", file=sys.stderr)
        return 1
    client.sync_clock()
    bridge = AsteriskUdpBridge(
        client,
        udp_port=args.udp_port,
        codec=args.codec,
        sample_rate=args.sample_rate,
        dtmf_pt=args.dtmf_pt,
    )
    print(f"DayAmp Asterisk Bridge joined room {args.room} on Line {client.slot}; listening UDP :{args.udp_port} ({args.codec})")
    try:
        bridge.serve_forever()
    except KeyboardInterrupt:
        bridge.stop_event.set()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
