#!/usr/bin/env python3
"""Fetch & organize Butterchurn-converted Cream of the Crop MilkDrop presets locally.

Uses Python 3 stdlib only:
1. Queries projectM-visualizer/presets-cream-of-the-crop git tree for canonical
   categories (Dancer, Drawing, Fractal, Geometric, Hypnotic, Particles, Reaction,
   Sparkle, Supernova, Waveform), ignoring "! Transition" entries.
2. Downloads pre-converted Butterchurn JSON presets from
   ansorre/tens-of-thousands-milkdrop-presets-for-butterchurn, validates each JSON
   preset safely in memory, and saves matched Cream of the Crop presets into
   <out>/<Category>/<name>.json ready for serve.py (--presets or auto ./presets).
"""
import argparse
import collections
import json
import pathlib
import re
import tempfile
import urllib.request
import zipfile

COTC_TREE_URL = "https://api.github.com/repos/projectM-visualizer/presets-cream-of-the-crop/git/trees/master?recursive=1"
JSON_ZIP_URL = "https://raw.githubusercontent.com/ansorre/tens-of-thousands-milkdrop-presets-for-butterchurn/master/milkdrop-presets-for-butterchurn.zip"


def norm_name(stem):
    return re.sub(r"[^a-z0-9]", "", str(stem).lower())


def safe_stem(name):
    cleaned = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "_", name).strip(". ")
    return cleaned[:140] or "preset"


def fetch_cotc_map():
    req = urllib.request.Request(COTC_TREE_URL, headers={"User-Agent": "DayAmp-COTC-Fetcher/1.0"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        tree = json.loads(resp.read().decode("utf-8"))
    cotc = {}
    for ent in tree.get("tree", []):
        p = ent.get("path", "")
        if not p.endswith(".milk") or p.startswith("!"):
            continue
        cat = p.split("/", 1)[0] if "/" in p else "Misc"
        stem = p.rsplit("/", 1)[-1][:-5]
        key = norm_name(stem)
        if key and key not in cotc:
            cotc[key] = (cat, stem)
    return cotc


def download_zip(dest_path):
    req = urllib.request.Request(JSON_ZIP_URL, headers={"User-Agent": "DayAmp-COTC-Fetcher/1.0"})
    with urllib.request.urlopen(req, timeout=90) as resp, open(dest_path, "wb") as out:
        while True:
            chunk = resp.read(1 << 16)
            if not chunk:
                break
            out.write(chunk)


def extract_cotc_presets(zip_path, cotc, out_dir, limit=0):
    out_root = pathlib.Path(out_dir).resolve()
    out_root.mkdir(parents=True, exist_ok=True)
    counts = collections.Counter()
    seen_keys = set()
    written = 0

    with zipfile.ZipFile(zip_path, "r") as zf:
        for info in zf.infolist():
            if info.is_dir() or not info.filename.lower().endswith(".json"):
                continue
            if info.file_size <= 16 or info.file_size > 2 * 1024 * 1024:
                continue
            stem = pathlib.PurePosixPath(info.filename.replace("\\", "/")).stem
            key = norm_name(stem)
            if not key or key not in cotc or key in seen_keys:
                continue
            try:
                raw = zf.read(info)
                obj = json.loads(raw.decode("utf-8"))
            except Exception:
                continue
            if not isinstance(obj, dict) or not isinstance(obj.get("baseVals"), dict):
                continue

            cat, canonical_stem = cotc[key]
            cat_dir = (out_root / safe_stem(cat)).resolve()
            if not cat_dir.is_relative_to(out_root):
                continue
            cat_dir.mkdir(parents=True, exist_ok=True)
            dst = (cat_dir / f"{safe_stem(canonical_stem)}.json").resolve()
            if not dst.is_relative_to(cat_dir):
                continue
            dst.write_bytes(raw)
            seen_keys.add(key)
            counts[cat] += 1
            written += 1
            if limit > 0 and written >= limit:
                break
    return written, counts


def main():
    ap = argparse.ArgumentParser(description="Fetch Cream of the Crop MilkDrop JSON presets for DayAmp")
    ap.add_argument("--out", default="presets", help="Output preset folder (default: ./presets)")
    ap.add_argument("--limit", type=int, default=0, help="Optional max preset count (0 = all matched)")
    args = ap.parse_args()

    print("Fetching Cream of the Crop catalog tree...")
    cotc = fetch_cotc_map()
    print(f"Indexed {len(cotc)} Cream of the Crop presets across categories.")

    with tempfile.TemporaryDirectory(prefix="dayamp_cotc_") as td:
        zpath = pathlib.Path(td) / "presets.zip"
        print("Downloading converted Butterchurn JSON pack...")
        download_zip(zpath)
        print(f"Downloaded {zpath.stat().st_size / (1024 * 1024):.1f} MiB; validating & extracting matches...")
        written, counts = extract_cotc_presets(zpath, cotc, args.out, limit=args.limit)

    print(f"Saved {written} Cream of the Crop JSON presets into {args.out}:")
    for cat in sorted(counts):
        print(f"  {cat}: {counts[cat]}")


if __name__ == "__main__":
    main()
