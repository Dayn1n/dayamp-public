#!/usr/bin/env python3
"""Red-failing public-release hygiene check for DayAmp (Python 3 stdlib only).

Verifies zero personal emails, hardcoded Spotify playlists in src/, local
machine paths, real Tailscale hostnames or CGNAT IPs, raw API keys/tokens,
and PNG metadata chunks before publishing a clean-room release.

Usage:
    python3 tools/check_public_hygiene.py
    python3 tools/check_public_hygiene.py --root /path/to/export
    python3 tools/check_public_hygiene.py --root /path/to/export --extra-deny-file /tmp/local_deny.txt
"""
import argparse
import ipaddress
import os
import pathlib
import re
import struct
import subprocess
import sys

ROOT_DEFAULT = pathlib.Path(__file__).resolve().parent.parent

SKIP_DIRS = {".git", "__pycache__", "node_modules", ".venv", ".cache", "presets"}
SKIP_FILES = {".git", ".DS_Store", "Thumbs.db"}
SKIP_BIN_EXTS = {
    ".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".mp3", ".ogg", ".wav",
    ".flac", ".mp4", ".webm", ".wsz", ".zip", ".wasm", ".ttf", ".woff", ".woff2",
}
SKIP_DATA_BLOBS = {
    "vendor/butterchurn.min.js",
    "vendor/butterchurnPresets.min.js",
    "vendor/butterchurnPresetsExtra.min.js",
    "vendor/butterchurnPresetsExtra2.min.js",
    "vendor/butterchurnPresetsMD1.min.js",
    "vendor/pd-piano-pack.js",
    "vendor/daypardy-pack.js",
}

ALLOWED_TS_PLACEHOLDERS = {
    "yourbox.your-tailnet.ts.net",
    "mybox.example.ts.net",
    "mybox.tailnet.ts.net",
    "box.tailnet.ts.net",
    "party.tail1234.ts.net",
    "host.tail1234.ts.net",
    "demo.tail999.ts.net",
    "test.ts.net",
}

PERSONAL_EMAIL_RE = re.compile(
    r"[A-Za-z0-9._%+-]+@(?:gmail\.com|yahoo\.com|hotmail\.com|outlook\.com|icloud\.com|proton\.me|protonmail\.com|local)\b",
    re.I,
)
LOCAL_PATH_RE = re.compile(
    r"(?:/home/[A-Za-z0-9._-]+|/Users/[A-Za-z0-9._-]+|[A-Z]:[/\\](?:Users|hermes|neon|dev|work|projects)[/\\][^\s'\"`)]+)",
    re.I,
)
TS_HOST_RE = re.compile(r"\b([a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9-]+)*\.ts\.net)\b", re.I)
IPV4_RE = re.compile(r"\b(\d{1,3}(?:\.\d{1,3}){3})\b")
ALLOWED_PUBLIC_SPOTIFY_PLAYLISTS = {
    "spotify:playlist:5QXI27iYeAGrt7iR8weYAv",  # Hackers (1995) OST (third-party public soundtrack)
    "spotify:playlist:3bXDI9pvtYP7cJG1auQihQ",  # Phone Losers of America / rbcp public playlist
}
SPOTIFY_PL_RE = re.compile(r"spotify:playlist:[A-Za-z0-9]{16,}")
SECRET_RE = re.compile(
    r"(?:ghp_[A-Za-z0-9]{20,}|gho_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}"
    r"|sk-[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{35}|AKIA[0-9A-Z]{16}"
    r"|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----"
    r"|discord(?:app)?\.com/api/webhooks/\d+/[A-Za-z0-9_-]+)",
    re.I,
)
PNG_META_CHUNKS = {b"tEXt", b"iTXt", b"zTXt", b"eXIf"}


def _is_tailscale_cgnat(ip_str: str) -> bool:
    try:
        ip = ipaddress.ip_address(ip_str)
    except ValueError:
        return False
    return ip in ipaddress.ip_network("100.64.0.0/10")


def _scan_png_metadata(path: pathlib.Path) -> list[str]:
    data = path.read_bytes()
    if not data.startswith(b"\x89PNG\r\n\x1a\n"):
        return ["invalid PNG header"]
    pos = 8
    found = []
    while pos + 8 <= len(data):
        length = struct.unpack(">I", data[pos:pos + 4])[0]
        ctype = data[pos + 4:pos + 8]
        if ctype in PNG_META_CHUNKS:
            found.append(ctype.decode("latin1"))
        pos += 12 + length
    return found


def scan_tree(root: pathlib.Path, extra_deny: list[str] | None = None) -> list[str]:
    root = root.resolve()
    findings: list[str] = []
    extra_rxs = [
        (term, re.compile(re.escape(term), re.I))
        for term in (extra_deny or [])
        if term.strip()
    ]

    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = sorted(d for d in dirnames if d not in SKIP_DIRS)
        for fn in sorted(filenames):
            if fn in SKIP_FILES:
                continue
            p = pathlib.Path(dirpath) / fn
            rel = p.relative_to(root).as_posix()
            ext = p.suffix.lower()

            if ext == ".png":
                chunks = _scan_png_metadata(p)
                if chunks:
                    findings.append(f"{rel}: PNG metadata chunks present: {chunks}")
                continue

            if ext in SKIP_BIN_EXTS or rel in SKIP_DATA_BLOBS:
                continue

            try:
                text = p.read_text(encoding="utf-8", errors="ignore")
            except OSError as exc:
                findings.append(f"{rel}: unreadable ({exc})")
                continue

            is_self = rel == "tools/check_public_hygiene.py"
            for ln, line in enumerate(text.splitlines(), 1):
                if not is_self:
                    for m in PERSONAL_EMAIL_RE.finditer(line):
                        findings.append(f"{rel}:{ln}: personal/local email match: {m.group(0)}")
                    for m in LOCAL_PATH_RE.finditer(line):
                        findings.append(f"{rel}:{ln}: local machine path match: {m.group(0)}")
                    for m in SECRET_RE.finditer(line):
                        findings.append(f"{rel}:{ln}: secret/token pattern match")
                    for m in TS_HOST_RE.finditer(line):
                        host = m.group(1).lower()
                        if host not in ALLOWED_TS_PLACEHOLDERS:
                            findings.append(f"{rel}:{ln}: non-placeholder Tailscale host: {host}")
                    for m in IPV4_RE.finditer(line):
                        if _is_tailscale_cgnat(m.group(1)):
                            findings.append(f"{rel}:{ln}: Tailscale CGNAT IP: {m.group(1)}")
                    if rel.startswith("src/"):
                        for m in SPOTIFY_PL_RE.finditer(line):
                            if m.group(0) not in ALLOWED_PUBLIC_SPOTIFY_PLAYLISTS:
                                findings.append(f"{rel}:{ln}: unapproved Spotify playlist URI in src/: {m.group(0)}")

                for term, rx in extra_rxs:
                    if rx.search(line):
                        findings.append(f"{rel}:{ln}: extra-deny match ({term})")

    return findings


def scan_git_metadata(root: pathlib.Path, extra_deny: list[str] | None = None) -> list[str]:
    findings: list[str] = []
    if not (root / ".git").exists():
        return findings
    r = subprocess.run(
        ["git", "log", "--all", "--format=%h %an <%ae> | %cn <%ce> | %s"],
        cwd=str(root),
        capture_output=True,
        text=True,
    )
    if r.returncode != 0:
        return [f"git log failed: {r.stderr.strip()}"]
    extra_rxs = [
        (term, re.compile(re.escape(term), re.I))
        for term in (extra_deny or [])
        if term.strip()
    ]
    for line in r.stdout.splitlines():
        if PERSONAL_EMAIL_RE.search(line):
            findings.append(f"git-meta: personal/local email in commit metadata: {line}")
        for term, rx in extra_rxs:
            if rx.search(line):
                findings.append(f"git-meta: extra-deny ({term}) in commit metadata: {line}")
    return findings


def main() -> int:
    ap = argparse.ArgumentParser(description="Verify public-release hygiene for DayAmp")
    ap.add_argument("--root", type=pathlib.Path, default=ROOT_DEFAULT, help="Directory to scan")
    ap.add_argument(
        "--extra-deny-file",
        type=pathlib.Path,
        default=None,
        help="Optional local newline-delimited list of extra private terms to assert absent",
    )
    ap.add_argument(
        "--check-git-history",
        action="store_true",
        help="Also scan git commit authors/committers/subjects in --root",
    )
    args = ap.parse_args()

    extra_deny: list[str] = []
    if args.extra_deny_file:
        extra_deny = [
            ln.strip()
            for ln in args.extra_deny_file.read_text(encoding="utf-8").splitlines()
            if ln.strip() and not ln.strip().startswith("#")
        ]

    findings = scan_tree(args.root, extra_deny=extra_deny)
    if args.check_git_history:
        findings.extend(scan_git_metadata(args.root, extra_deny=extra_deny))

    if findings:
        print(f"FAIL hygiene check ({len(findings)} finding(s)):", file=sys.stderr)
        for item in findings[:50]:
            print(f"  - {item}", file=sys.stderr)
        if len(findings) > 50:
            print(f"  ... and {len(findings) - 50} more", file=sys.stderr)
        return 1

    print(f"OK public hygiene: 0 findings in {args.root.resolve()}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
