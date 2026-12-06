#!/usr/bin/env python3
"""Stage a clean-room public export of DayAmp with zero prior git history (stdlib only).

Copies only clean repository files into an output directory, runs the red-failing
public hygiene gate (`tools/check_public_hygiene.py`), and optionally packs a
`.zip` release archive. Does NOT run `git commit` or `git push`.

Usage:
    python3 tools/export_clean_room.py --out /tmp/dayamp-public
    python3 tools/export_clean_room.py --out /tmp/dayamp-public --zip /tmp/dayamp-public.zip
"""
import argparse
import os
import pathlib
import shutil
import sys
import zipfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
import check_public_hygiene  # noqa: E402

EXCLUDED_TOP = {
    ".git",
    "__pycache__",
    ".venv",
    "node_modules",
    ".cache",
    "presets",
    "private",
    "wsz",
    "skins",
    "stages",
    "photos",
}
EXCLUDED_EXTS = {".pyc", ".pyo", ".log", ".wsz", ".wal", ".sm", ".ssc", ".sff", ".def", ".air"}
EXCLUDED_NAMES = {".git", ".DS_Store", "Thumbs.db"}


def iter_clean_files(src_root: pathlib.Path):
    for dirpath, dirnames, filenames in os.walk(src_root):
        rel_dir = pathlib.Path(dirpath).relative_to(src_root)
        dirnames[:] = sorted(
            d for d in dirnames
            if d not in EXCLUDED_TOP and d != "__pycache__" and not (rel_dir == pathlib.Path(".") and d in EXCLUDED_TOP)
        )
        for fn in sorted(filenames):
            if fn in EXCLUDED_NAMES or pathlib.Path(fn).suffix.lower() in EXCLUDED_EXTS:
                continue
            full = pathlib.Path(dirpath) / fn
            yield full, full.relative_to(src_root)


def export_clean_room(
    src_root: pathlib.Path,
    out_dir: pathlib.Path,
    zip_path: pathlib.Path | None = None,
    extra_deny: list[str] | None = None,
    force: bool = False,
) -> dict:
    src_root = src_root.resolve()
    out_dir = out_dir.resolve()
    if out_dir == src_root or src_root in out_dir.parents:
        raise ValueError(f"Output directory {out_dir} must be outside source repo {src_root}")
    if out_dir.exists():
        if not force:
            raise FileExistsError(f"Output directory already exists: {out_dir} (pass --force to replace)")
        shutil.rmtree(out_dir)

    out_dir.mkdir(parents=True, exist_ok=True)
    copied = 0
    for src_file, rel in iter_clean_files(src_root):
        dst_file = out_dir / rel
        dst_file.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src_file, dst_file)
        copied += 1

    findings = check_public_hygiene.scan_tree(out_dir, extra_deny=extra_deny)
    if findings:
        shutil.rmtree(out_dir)
        raise RuntimeError(
            f"Clean-room export aborted: {len(findings)} hygiene finding(s):\n  - "
            + "\n  - ".join(findings[:20])
        )

    if zip_path is not None:
        zip_path = zip_path.resolve()
        zip_path.parent.mkdir(parents=True, exist_ok=True)
        with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            for dirpath, _, filenames in os.walk(out_dir):
                for fn in sorted(filenames):
                    fp = pathlib.Path(dirpath) / fn
                    zf.write(fp, arcname=f"dayamp/{fp.relative_to(out_dir).as_posix()}")

    return {"files": copied, "out_dir": str(out_dir), "zip_path": str(zip_path) if zip_path else None}


def main() -> int:
    ap = argparse.ArgumentParser(description="Stage a clean-room public export of DayAmp")
    ap.add_argument("--out", type=pathlib.Path, required=True, help="Target clean-room output directory")
    ap.add_argument("--zip", type=pathlib.Path, default=None, help="Optional .zip output path")
    ap.add_argument("--extra-deny-file", type=pathlib.Path, default=None, help="Optional private deny-list file")
    ap.add_argument("--force", action="store_true", help="Replace existing --out directory")
    args = ap.parse_args()

    extra_deny = []
    if args.extra_deny_file:
        extra_deny = [
            ln.strip()
            for ln in args.extra_deny_file.read_text(encoding="utf-8").splitlines()
            if ln.strip() and not ln.strip().startswith("#")
        ]

    res = export_clean_room(ROOT, args.out, zip_path=args.zip, extra_deny=extra_deny, force=args.force)
    print(f"OK clean-room export: {res['files']} files staged at {res['out_dir']} (hygiene=PASS)")
    if res["zip_path"]:
        print(f"OK zip archive: {res['zip_path']}")
    print("\nNext steps when you are ready to publish a fresh public repo:")
    print(f"  cd {res['out_dir']}")
    print("  git init -b main")
    print('  git config user.name "Dayn1n"')
    print('  git config user.email "138536835+Dayn1n@users.noreply.github.com"')
    print("  git add .")
    print('  git commit -m "Initial public release of DayAmp (MIT)"')
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
