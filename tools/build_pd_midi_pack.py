#!/usr/bin/env python3
"""Deterministic builder for DayAmp's curated public-domain MIDI pack.

Reads the curated pre-1929 inventory, downloads and verifies each pinned
MIDI binary (exact SHA-256, byte count, SMF header, playable note count, and
CC64 pedal presence), and writes:
  - vendor/pd-piano-pack.js (ASCII-clean local bundle, zero external runtime fetch)
  - vendor/pd-piano-pack.NOTICE.txt (upstream NOTICE + per-file provenance table)

Standard-library only. Plain ASCII only.
"""
from __future__ import annotations

import argparse
import base64
import hashlib
import json
import pathlib
import struct
import sys
import urllib.request
from typing import Any

ROOT = pathlib.Path(__file__).resolve().parent.parent
DEFAULT_INVENTORY = ROOT.parent / "research" / "2026-11-25-pd-piano-midi" / "inventory.json"
DEFAULT_UPSTREAM_NOTICE = (
    ROOT.parent / "research" / "2026-11-25-pd-piano-midi" / "sources" / "tactile_pd_NOTICE.txt"
)
OUT_JS = ROOT / "vendor" / "pd-piano-pack.js"
OUT_NOTICE = ROOT / "vendor" / "pd-piano-pack.NOTICE.txt"

EXPECTED_COMMIT = "09b39605e6654f3e71756ce19c1b505d63f90054"
EXPECTED_PREFIX = (
    "https://raw.githubusercontent.com/tactilegalactic/public-domain-midi/"
    f"{EXPECTED_COMMIT}/midi/"
)
EXPECTED_IDS = (
    [f"C{i:02d}" for i in range(1, 19)]
    + [f"R{i:02d}" for i in range(1, 12)]
    + [f"T{i:02d}" for i in range(1, 8)]
)
ALLOWED_LICENSES = {"Public Domain", "CC0-1.0"}
MAX_MIDI_BYTES = 2 * 1024 * 1024

# Recommended DayAmp voice index per inventory ID:
# 0=Concert Grand, 1=Intimate Felt Upright, 2=Honky-Tonk Hoedown,
# 5=Harpsichord, 6=Celesta.
PATCH_BY_ID = {
    "C02": 5,
    "C12": 1,
    "C15": 1,
    "C16": 1,
    **{f"R{i:02d}": 2 for i in range(1, 11)},
    **{f"T{i:02d}": 6 for i in range(1, 8)},
}


def clean_ascii(text: Any) -> str:
    """Normalize text to plain printable ASCII with standard '-' hyphens."""
    s = str(text or "")
    s = s.replace("\u2014", "-").replace("\u2013", "-").replace("\u2212", "-")
    s = " ".join(s.split())
    return s.encode("ascii", "replace").decode("ascii")


def assert_plain_ascii(text: str, label: str) -> None:
    if "\u2014" in text or "\u2013" in text:
        raise ValueError(f"Non-ASCII em/en dash found in {label}")
    for idx, ch in enumerate(text):
        if ord(ch) >= 128:
            raise ValueError(f"Non-ASCII byte U+{ord(ch):04X} at offset {idx} in {label}")


def inspect_smf(raw: bytes) -> dict[str, Any]:
    """Parse Standard MIDI File format 0/1/2 bytes and extract musical stats."""
    if len(raw) < 14 or raw[:4] != b"MThd":
        raise ValueError("Missing MThd header")
    hdr_len = struct.unpack(">I", raw[4:8])[0]
    if hdr_len < 6 or 8 + hdr_len > len(raw):
        raise ValueError("Truncated MThd header")
    fmt, num_tracks, division = struct.unpack(">HHH", raw[8:14])
    if fmt > 2 or num_tracks < 1 or division == 0 or (division & 0x8000):
        raise ValueError(f"Unsupported SMF header fmt={fmt} tracks={num_tracks} div={division}")

    pos = 8 + hdr_len
    tempo_events: list[tuple[int, int]] = [(0, 500000)]
    raw_notes: list[tuple[int, int, int]] = []
    has_pedal = False
    max_tick = 0

    for _ in range(num_tracks):
        if pos + 8 > len(raw):
            break
        tag = raw[pos : pos + 4]
        trk_len = struct.unpack(">I", raw[pos + 4 : pos + 8])[0]
        pos += 8
        tr_end = min(len(raw), pos + trk_len)
        if tag != b"MTrk":
            pos = tr_end
            continue

        tick = 0
        status = 0
        open_notes: dict[tuple[int, int], list[int]] = {}

        def read_vlq() -> int:
            nonlocal pos
            val = 0
            for _ in range(4):
                if pos >= tr_end:
                    return -1
                b = raw[pos]
                pos += 1
                val = (val << 7) | (b & 0x7F)
                if not (b & 0x80):
                    return val
            return -1

        while pos < tr_end:
            dt = read_vlq()
            if dt < 0:
                break
            tick += dt
            if tick > max_tick:
                max_tick = tick
            if pos >= tr_end:
                break

            b = raw[pos]
            if b & 0x80:
                status = b
                pos += 1
            elif not status:
                break

            if status == 0xFF:
                if pos >= tr_end:
                    break
                meta_type = raw[pos]
                pos += 1
                mlen = read_vlq()
                if mlen < 0 or pos + mlen > tr_end:
                    pos = tr_end
                    break
                if meta_type == 0x51 and mlen == 3:
                    us = (raw[pos] << 16) | (raw[pos + 1] << 8) | raw[pos + 2]
                    us = max(20000, min(5000000, us or 500000))
                    tempo_events.append((tick, us))
                pos += mlen
                if meta_type == 0x2F:
                    break
            elif status in (0xF0, 0xF7):
                status = 0
                slen = read_vlq()
                if slen < 0 or pos + slen > tr_end:
                    pos = tr_end
                    break
                pos += slen
            elif status >= 0xF1:
                if status == 0xF2:
                    pos += 2
                elif status == 0xF3:
                    pos += 1
                status = 0
            else:
                hi = status & 0xF0
                ch = status & 0x0F
                two_byte = hi in (0xC0, 0xD0)
                need = 1 if two_byte else 2
                if pos + need > tr_end:
                    pos = tr_end
                    break
                d1 = raw[pos]
                d2 = 0 if two_byte else raw[pos + 1]
                pos += need
                if hi == 0x90 and (d2 & 0x7F) > 0:
                    note = d1 & 0x7F
                    open_notes.setdefault((ch, note), []).append(tick)
                elif hi in (0x80, 0x90):
                    note = d1 & 0x7F
                    stack = open_notes.get((ch, note))
                    if stack:
                        t0 = stack.pop()
                        raw_notes.append((t0, max(t0, tick), note))
                elif hi == 0xB0 and (d1 & 0x7F) == 64:
                    has_pedal = True

        for (ch, note), stack in open_notes.items():
            while stack:
                t0 = stack.pop()
                raw_notes.append((t0, max(t0 + division // 2, max_tick), note))
        pos = tr_end

    if not raw_notes:
        raise ValueError("MIDI contains zero playable notes")

    tempo_events.sort(key=lambda x: x[0])
    segs: list[tuple[int, float, int]] = []
    cur_tick = 0
    cur_sec = 0.0
    cur_us = 500000
    for ev_tick, ev_us in tempo_events:
        if ev_tick > cur_tick:
            cur_sec += ((ev_tick - cur_tick) / division) * (cur_us / 1_000_000.0)
            cur_tick = ev_tick
        cur_us = ev_us
        if not segs or segs[-1][0] < ev_tick:
            segs.append((ev_tick, cur_sec, ev_us))
        else:
            segs[-1] = (ev_tick, cur_sec, ev_us)

    def tick_to_sec(t: int) -> float:
        lo, hi, idx = 0, len(segs) - 1, 0
        while lo <= hi:
            mid = (lo + hi) >> 1
            if segs[mid][0] <= t:
                idx = mid
                lo = mid + 1
            else:
                hi = mid - 1
        s_tick, s_sec, s_us = segs[idx]
        return s_sec + ((t - s_tick) / division) * (s_us / 1_000_000.0)

    dur_sec = 0.0
    min_note = 127
    max_note = 0
    for t0, t1, note in raw_notes:
        s0 = tick_to_sec(t0)
        s1 = tick_to_sec(t1)
        d = max(0.05, s1 - s0)
        if s0 + d > dur_sec:
            dur_sec = s0 + d
        if note < min_note:
            min_note = note
        if note > max_note:
            max_note = note

    init_bpm = max(20, min(300, round(60_000_000 / segs[0][2])))
    return {
        "noteCount": len(raw_notes),
        "minNote": min_note,
        "maxNote": max_note,
        "hasPedal": has_pedal,
        "bpm": init_bpm,
        "durSec": round(dur_sec, 2),
    }


def fetch_verified_bytes(
    url: str, expected_sha: str, expected_bytes: int, cache_dir: pathlib.Path | None
) -> bytes:
    """Read verified cached MIDI bytes or fetch from pinned GitHub raw URL."""
    if not url.startswith(EXPECTED_PREFIX):
        raise ValueError(f"URL escapes pinned repository/commit: {url}")
    if expected_bytes <= 0 or expected_bytes > MAX_MIDI_BYTES:
        raise ValueError(f"Invalid byte length {expected_bytes} for {url}")

    cache_path = None
    if cache_dir is not None:
        cache_dir.mkdir(parents=True, exist_ok=True)
        cache_path = cache_dir / f"{expected_sha}.mid"
        if cache_path.is_file():
            raw = cache_path.read_bytes()
            if len(raw) == expected_bytes and hashlib.sha256(raw).hexdigest() == expected_sha:
                return raw

    req = urllib.request.Request(
        url,
        headers={"User-Agent": "DayAmp-PD-Midi-Packer/1.0 (+https://github.com/tactilegalactic/public-domain-midi)"},
    )
    with urllib.request.urlopen(req, timeout=25) as resp:
        if getattr(resp, "status", 200) != 200:
            raise RuntimeError(f"HTTP {resp.status} fetching {url}")
        raw = resp.read()

    if len(raw) != expected_bytes:
        raise ValueError(f"Byte count mismatch for {url}: got {len(raw)}, expected {expected_bytes}")
    got_sha = hashlib.sha256(raw).hexdigest()
    if got_sha != expected_sha:
        raise ValueError(f"SHA-256 mismatch for {url}: got {got_sha}, expected {expected_sha}")

    if cache_path is not None:
        cache_path.write_bytes(raw)
    return raw


def validate_inventory(inv: dict[str, Any]) -> list[dict[str, Any]]:
    if inv.get("schema_version") != 1:
        raise ValueError(f"Unexpected inventory schema_version: {inv.get('schema_version')!r}")
    if inv.get("card_id") != "CARD-036":
        raise ValueError(f"Unexpected card_id: {inv.get('card_id')!r}")
    if inv.get("source_commit") != EXPECTED_COMMIT:
        raise ValueError(f"Unexpected source_commit: {inv.get('source_commit')!r}")
    items = inv.get("items")
    if not isinstance(items, list) or len(items) != 36 or inv.get("count") != 36:
        raise ValueError("Inventory must contain exactly 36 allowlisted items")
    got_ids = [it.get("inventory_id") for it in items]
    if got_ids != EXPECTED_IDS:
        raise ValueError(f"Inventory IDs drifted from allowlist: {got_ids!r}")

    for it in items:
        cid = it["inventory_id"]
        mf = it.get("midi_file")
        if not isinstance(mf, dict):
            raise ValueError(f"{cid}: missing midi_file object")
        if mf.get("license") not in ALLOWED_LICENSES:
            raise ValueError(f"{cid}: unsupported license {mf.get('license')!r}")
        if not str(mf.get("pinned_raw_url", "")).startswith(EXPECTED_PREFIX):
            raise ValueError(f"{cid}: invalid pinned_raw_url {mf.get('pinned_raw_url')!r}")
        for req_key in ("title", "composer", "historical_date_basis"):
            if not str(it.get(req_key, "")).strip():
                raise ValueError(f"{cid}: empty required field {req_key}")
        if not isinstance(it.get("historical_year"), int):
            raise ValueError(f"{cid}: missing integer historical_year")
        for mf_key in ("file", "provider", "contributor", "source_url", "sha256", "kind"):
            if not str(mf.get(mf_key, "")).strip():
                raise ValueError(f"{cid}: empty midi_file.{mf_key}")
        if not isinstance(mf.get("bytes"), int) or mf["bytes"] <= 0:
            raise ValueError(f"{cid}: invalid midi_file.bytes")
    return items


def build_pack(
    inventory_path: pathlib.Path,
    upstream_notice_path: pathlib.Path,
    out_js: pathlib.Path,
    out_notice: pathlib.Path,
    cache_dir: pathlib.Path | None,
) -> dict[str, Any]:
    inv = json.loads(inventory_path.read_text(encoding="utf-8"))
    items = validate_inventory(inv)

    raw_notice = upstream_notice_path.read_text(encoding="utf-8") if upstream_notice_path.is_file() else ""
    notice_lines = []
    for line in raw_notice.splitlines():
        if line.startswith(("URL:", "Fetched:")):
            continue
        notice_lines.append(clean_ascii(line))
    upstream_notice_clean = "\n".join(notice_lines).strip()

    packed_items = []
    provenance_rows = []
    total_midi_bytes = 0

    for it in items:
        iid = it["inventory_id"]
        mf = it["midi_file"]
        raw = fetch_verified_bytes(mf["pinned_raw_url"], mf["sha256"], mf["bytes"], cache_dir)
        stats = inspect_smf(raw)
        total_midi_bytes += len(raw)

        kind = clean_ascii(mf["kind"])
        perf_note = ""
        if "live_performance" in kind:
            perf_note = f"{it['historical_year']} work, 2007 live piano MIDI (Public Domain)"

        rec_patch = PATCH_BY_ID.get(iid, 0)
        entry = {
            "id": clean_ascii(iid),
            "lane": clean_ascii(it["repertoire"]),
            "title": clean_ascii(it["title"]),
            "composer": clean_ascii(it["composer"]),
            "year": int(it["historical_year"]),
            "kind": kind,
            "performanceNote": perf_note,
            "license": clean_ascii(mf["license"]),
            "provider": clean_ascii(mf["provider"]),
            "contributor": clean_ascii(mf["contributor"]),
            "sourceUrl": clean_ascii(mf["source_url"]),
            "bytes": len(raw),
            "sha256": clean_ascii(mf["sha256"]),
            "minNote": stats["minNote"],
            "maxNote": stats["maxNote"],
            "noteCount": stats["noteCount"],
            "hasPedal": bool(stats["hasPedal"]),
            "durSec": stats["durSec"],
            "bpm": stats["bpm"],
            "recommendedPatch": rec_patch,
            "b64": base64.b64encode(raw).decode("ascii"),
        }
        packed_items.append(entry)
        provenance_rows.append(
            f"| {entry['id']} | {entry['lane']} | {entry['title']} | {entry['composer']} "
            f"| {entry['year']} | {entry['license']} | {entry['provider']} ({entry['contributor']}) "
            f"| {entry['bytes']} | {entry['sha256'][:12]} | {entry['noteCount']} | {'Y' if entry['hasPedal'] else 'N'} "
            f"| {entry['sourceUrl']} |"
        )

    pack_obj = {
        "schemaVersion": 1,
        "sourceRepo": clean_ascii(inv.get("source_repository", "")),
        "sourceCommit": EXPECTED_COMMIT,
        "rightsNotice": clean_ascii(inv.get("rights_notice", "")),
        "noticeSummary": (
            "Curated pre-1929 public-domain and CC0-1.0 piano MIDI editions verified against "
            "pinned catalog checksums (conservative US product filter; not independent legal "
            "certification; zero runtime network calls)."
        ),
        "items": packed_items,
    }

    js_text = (
        '"use strict";\n'
        "/* Auto-generated by tools/build_pd_midi_pack.py from curated PD/CC0 inventory.\n"
        " * See vendor/pd-piano-pack.NOTICE.txt for full upstream NOTICE and per-file provenance.\n"
        " */\n"
        f"globalThis.DAYAMP_PD_MIDI_PACK = {json.dumps(pack_obj, ensure_ascii=True, separators=(',', ':'))};\n"
        'if (typeof window !== "undefined") window.DAYAMP_PD_MIDI_PACK = globalThis.DAYAMP_PD_MIDI_PACK;\n'
    )
    assert_plain_ascii(js_text, str(out_js))

    notice_doc = "\n".join([
        "DayAmp Curated Public-Domain Piano MIDI Pack - Provenance & Notices",
        "====================================================================",
        "",
        f"Source Repository: {pack_obj['sourceRepo']}",
        f"Pinned Commit:     {EXPECTED_COMMIT}",
        f"Total Files:       {len(packed_items)} ({total_midi_bytes} raw MIDI bytes)",
        "Territorial Scope: Conservative US pre-1929 product filter with explicit",
        "                   per-edition Public Domain or CC0-1.0 source declarations.",
        "                   Documented candidates only; not independent legal certification",
        "                   or worldwide public-domain clearance.",
        "",
        "Upstream NOTICE (including PDMX v9 CC-BY-4.0 compilation attribution):",
        "---------------------------------------------------------------------",
        upstream_notice_clean or "(upstream notice missing)",
        "",
        "Per-File Provenance Table:",
        "--------------------------",
        "| ID | Lane | Title | Composer | Anchor | License | Source / Contributor | Bytes | SHA-256 | Notes | CC64 | Source URL |",
        "| --- | --- | --- | --- | ---: | --- | --- | ---: | --- | ---: | --- | --- |",
        *provenance_rows,
        "",
    ])
    assert_plain_ascii(notice_doc, str(out_notice))

    out_js.parent.mkdir(parents=True, exist_ok=True)
    out_js.write_text(js_text, encoding="utf-8")
    out_notice.write_text(notice_doc, encoding="utf-8")
    return {
        "count": len(packed_items),
        "raw_midi_bytes": total_midi_bytes,
        "js_bytes": len(js_text.encode("utf-8")),
        "pedal_count": sum(1 for x in packed_items if x["hasPedal"]),
        "out_js": str(out_js),
        "out_notice": str(out_notice),
    }


def main() -> None:
    ap = argparse.ArgumentParser(description="Build DayAmp's verified public-domain MIDI pack")
    ap.add_argument("--inventory", type=pathlib.Path, default=DEFAULT_INVENTORY)
    ap.add_argument("--notice", type=pathlib.Path, default=DEFAULT_UPSTREAM_NOTICE)
    ap.add_argument("--out-js", type=pathlib.Path, default=OUT_JS)
    ap.add_argument("--out-notice", type=pathlib.Path, default=OUT_NOTICE)
    ap.add_argument("--cache-dir", type=pathlib.Path, default=pathlib.Path("/tmp/dayamp-pd-midi-cache"))
    args = ap.parse_args()

    res = build_pack(args.inventory, args.notice, args.out_js, args.out_notice, args.cache_dir)
    print(json.dumps({"ok": True, **res}, indent=2))


if __name__ == "__main__":
    main()
