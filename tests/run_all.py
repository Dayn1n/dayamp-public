#!/usr/bin/env python3
"""Unified DayAmp test and manifest consistency runner (stdlib only)."""
import argparse
import os
import pathlib
import re
import shutil
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent


def check_manifest():
    sys.path.insert(0, str(ROOT))
    import serve

    html = (ROOT / "index.html").read_text(encoding="utf-8")
    loader = (ROOT / "src" / "js" / "boot-loader.js").read_text(encoding="utf-8")
    refs = set(re.findall(r'(?:href|src)="(/src/[^"]+)"', html))
    refs |= set(re.findall(r'"(/src/js/[^"]+)"', loader))

    missing_in_static = sorted(r for r in refs if r not in serve.STATIC)
    missing_on_disk = sorted(r for r in serve.STATIC if not (ROOT / serve.STATIC[r][0]).is_file())
    orphan_src = sorted(
        "/" + str(p.relative_to(ROOT)).replace("\\", "/")
        for pat in ("src/css/*.css", "src/js/*.js")
        for p in ROOT.glob(pat)
        if ("/" + str(p.relative_to(ROOT)).replace("\\", "/")) not in serve.STATIC
    )
    if missing_in_static or missing_on_disk or orphan_src:
        raise AssertionError(
            f"Manifest mismatch: missing_in_static={missing_in_static} "
            f"missing_on_disk={missing_on_disk} orphan_src={orphan_src}"
        )
    print(f"OK manifest: {len(refs)} referenced /src/* assets match {len(serve.STATIC)} serve.STATIC entries")


def check_docs_parity():
    """Verify UI docs, guides, tours, and README stay aligned with source constants."""
    errors = []
    readme = (ROOT / "README.md").read_text(encoding="utf-8")
    index_html = (ROOT / "index.html").read_text(encoding="utf-8")
    core_js = (ROOT / "src" / "js" / "core-state.js").read_text(encoding="utf-8")
    demo_js = (ROOT / "src" / "js" / "demo-ride.js").read_text(encoding="utf-8")
    win_js = (ROOT / "src" / "js" / "windows-ui.js").read_text(encoding="utf-8")
    vis_js = (ROOT / "src" / "js" / "visuals.js").read_text(encoding="utf-8")
    eq_js = (ROOT / "src" / "js" / "eq-playlist.js").read_text(encoding="utf-8")
    eggs_js = (ROOT / "src" / "js" / "song-eggs.js").read_text(encoding="utf-8")

    acts_m = re.search(r"const DEMO_RIDE_ACTS = \[(.*?)\n\];", demo_js, re.S)
    act_count = len(re.findall(r'^\s{4}id\s*:\s*"[^"]+"', acts_m.group(1), re.M)) if acts_m else 0
    if act_count < 1:
        errors.append("Could not parse DEMO_RIDE_ACTS ids in src/js/demo-ride.js")
    else:
        act_tag = f"{act_count}-act"
        if act_tag not in eggs_js or re.search(r"\b8-act\b", eggs_js):
            errors.append(f"src/js/song-eggs.js should document {act_tag} Showcase Tour cleanly")
        if act_tag not in readme or re.search(r"\b8-act\b", readme):
            errors.append(f"README.md should document {act_tag} Showcase Tour cleanly")
        if re.search(r"DEMO_RIDE_ACTS\.length\s*:\s*\b(?!{0}\b)\d+".format(act_count), win_js):
            errors.append(f"src/js/windows-ui.js fallback Demo Tour count should match {act_count}")
        if re.search(r"DEMO_RIDE_ACTS\.length\s*:\s*\b(?!{0}\b)\d+".format(act_count), eq_js):
            errors.append(f"src/js/eq-playlist.js fallback Quick-Launch act count should match {act_count}")

    themes_m = re.search(r"const THEMES = \{(.*?)\n\};", core_js, re.S)
    theme_count = len(re.findall(r"^\s{2}[a-z0-9_]+\s*:\s*\{", themes_m.group(1), re.M)) if themes_m else 0
    if theme_count < 1:
        errors.append("Could not parse THEMES count in src/js/core-state.js")
    if "Object.keys(THEMES).length" not in win_js:
        errors.append("src/js/windows-ui.js theme filter placeholder should derive theme count dynamically")

    if "61-key VirtualPiano Studio" in eggs_js or "61-key VirtualPiano Studio" in readme:
        errors.append("Stale '61-key VirtualPiano Studio' string found (should be 88-key)")
    if "DAYAMP VISUALS" not in index_html or 'id="vizsrc"' not in index_html:
        errors.append("index.html #viz must use DAYAMP VISUALS title and #vizsrc switcher")
    if "Photos & Scrapbook Studio" not in eq_js:
        errors.append("src/js/eq-playlist.js quickLaunchRows() must surface Photos & Scrapbook Studio")
    if "INTEREST_PROFILES" not in win_js or "HOW_CATS" not in win_js:
        errors.append("src/js/windows-ui.js must define INTEREST_PROFILES and HOW_CATS")

    how_m = re.search(r"const HOW = \[(.*?)\n\];", win_js, re.S)
    how_txt = how_m.group(1) if how_m else ""
    if "<b>Backdrop</b> chooses" in how_txt or "<b>Theme</b> has the colour" in how_txt:
        errors.append("src/js/windows-ui.js HOW contains legacy Backdrop/Theme menu names")
    if "vizSurfSet" not in vis_js or "Channel Surf" not in how_txt or "Channel Surf" not in readme or '"surf"' not in eggs_js:
        errors.append("Channel Surf Auto-Mix should stay aligned across visuals.js, HOW, song-eggs.js, and README.md")
    if "photoDownloadPoster" not in vis_js or "PNG Poster" not in how_txt or "PNG Poster" not in readme or '"poster"' not in eggs_js:
        errors.append("Scrapbook PNG Poster export should stay aligned across visuals.js, HOW, song-eggs.js, and README.md")

    if errors:
        raise AssertionError("Docs parity check failed:\n  - " + "\n  - ".join(errors))
    print(f"OK docs_parity: acts={act_count} themes={theme_count} (Visuals Hub, HOW, Eggs, README aligned)")


def check_doc_freshness(min_commits=3, min_lines=200, fail_on_due=False):
    """Report whether cumulative src/ changes warrant reviewing onboarding and docs."""
    try:
        r = subprocess.run(
            ["git", "log", "-n", "1", "--format=%H", "--", "README.md"],
            cwd=str(ROOT), capture_output=True, text=True, check=True,
        )
        base_rev = r.stdout.strip()
        commits = 0
        lines = 0
        changed_files = set()
        if base_rev:
            rc = subprocess.run(
                ["git", "rev-list", "--count", f"{base_rev}..HEAD", "--", "src/"],
                cwd=str(ROOT), capture_output=True, text=True, check=True,
            )
            commits = int((rc.stdout or "0").strip() or "0")
            rn = subprocess.run(
                ["git", "diff", "--numstat", f"{base_rev}..HEAD", "--", "src/"],
                cwd=str(ROOT), capture_output=True, text=True, check=True,
            )
            for row in (rn.stdout or "").splitlines():
                parts = row.split("\t")
                if len(parts) >= 3:
                    a = int(parts[0]) if parts[0].isdigit() else 0
                    d = int(parts[1]) if parts[1].isdigit() else 0
                    lines += a + d
                    changed_files.add(parts[2])
        rw = subprocess.run(
            ["git", "diff", "--numstat", "--", "src/", "README.md"],
            cwd=str(ROOT), capture_output=True, text=True, check=True,
        )
        readme_dirty = False
        work_lines = 0
        for row in (rw.stdout or "").splitlines():
            parts = row.split("\t")
            if len(parts) >= 3:
                if parts[2] == "README.md":
                    readme_dirty = True
                elif parts[2].startswith("src/"):
                    a = int(parts[0]) if parts[0].isdigit() else 0
                    d = int(parts[1]) if parts[1].isdigit() else 0
                    work_lines += a + d
                    changed_files.add(parts[2])
        if not readme_dirty:
            lines += work_lines
            if work_lines > 0:
                commits += 1
        due = (commits >= min_commits) or (lines >= min_lines)
        status = "DUE" if due else "OK"
        sample = ", ".join(sorted(changed_files)[:6])
        extra = f" touched=[{sample}]" if due and sample else ""
        print(f"{status} freshness: commits={commits}/{min_commits} src_lines={lines}/{min_lines}{extra}")
        if due and fail_on_due:
            raise AssertionError(
                f"Documentation freshness review due (commits={commits}, src_lines={lines}). "
                f"Review README.md, HOW/showHello in src/js/windows-ui.js, and EGG_DOC in src/js/song-eggs.js."
            )
        return not due
    except Exception as exc:
        if fail_on_due:
            raise
        print(f"NOTE freshness check skipped: {exc}")
        return True


def run_python_tests(skip_chromium=False):
    print("=== Running Python unit + blackbox HTTP + browser E2E tests ===")
    env = dict(os.environ)
    if skip_chromium:
        env["DAYAMP_SKIP_CHROMIUM"] = "1"
    r = subprocess.run([sys.executable, "-m", "unittest", "discover", "-s", "tests", "-v"], cwd=str(ROOT), env=env)
    if r.returncode != 0:
        raise SystemExit(r.returncode)


COMBINED_VM_SNIPPET = r"""
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const loader = fs.readFileSync(path.join(BASE, "src/js/boot-loader.js"), "utf8");
const mods = [...loader.matchAll(/"\/src\/js\/([^"]+)"/g)].map(m => m[1]);
const files = ["sing-pitch.js", ...mods];
const code = files.map(f => "// === " + f + " ===\n" + fs.readFileSync(path.join(BASE, "src/js", f), "utf8")).join("\n");
new vm.Script(code, { filename: "dayamp-combined.js" });
console.log("OK combined vm.Script parse (" + files.length + " desktop modules, " + code.length + " bytes)");
""".strip()


def run_js_tests(node_cmd=None, node_ssh=None):
    js_files = [
        *sorted(ROOT.glob("src/js/*.js")),
        ROOT / "vendor" / "stepgen-mugen.js",
        ROOT / "vendor" / "pd-piano-pack.js",
        ROOT / "vendor" / "daypardy-pack.js",
    ]
    if node_cmd:
        print(f"=== Running Node syntax + combined vm.Script + unit + adversarial checks via {node_cmd} ===")
        for jf in js_files:
            subprocess.run([node_cmd, "--check", str(jf)], cwd=str(ROOT), check=True)
        subprocess.run([node_cmd, "-e", f"const BASE = {str(ROOT)!r};\n" + COMBINED_VM_SNIPPET], cwd=str(ROOT), check=True)
        for test_script in ("tests/test_js_modules.js", "tests/test_adversarial.js"):
            subprocess.run([node_cmd, str(ROOT / test_script)], cwd=str(ROOT), check=True)
        return

    if node_ssh:
        host, remote_node = node_ssh.split(":", 1)
        print(f"=== Running Node syntax + combined vm.Script + unit + adversarial checks via ssh {host} ===")
        tar_p = subprocess.Popen(
            [
                "tar", "cf", "-",
                "src/js",
                "vendor/butterchurnPresets.min.js",
                "vendor/butterchurnPresetsExtra.min.js",
                "vendor/butterchurnPresetsExtra2.min.js",
                "vendor/butterchurnPresetsMD1.min.js",
                "vendor/stepgen-mugen.js",
                "vendor/pd-piano-pack.js",
                "vendor/daypardy-pack.js",
                "tests/test_js_modules.js",
                "tests/test_adversarial.js",
            ],
            cwd=str(ROOT), stdout=subprocess.PIPE,
        )
        vm_js = COMBINED_VM_SNIPPET.replace('"', '\\"').replace("\n", " ")
        remote_cmd = (
            f'd=$(mktemp -d); trap "rm -rf $d" EXIT; tar xf - -C "$d" && '
            f'for f in "$d"/src/js/*.js "$d"/vendor/stepgen-mugen.js "$d"/vendor/pd-piano-pack.js "$d"/vendor/daypardy-pack.js; do {remote_node} --check "$f" || exit 1; done && '
            f'{remote_node} -e "const BASE=\\"$d\\"; {vm_js}" && '
            f'{remote_node} "$d/tests/test_js_modules.js" && '
            f'{remote_node} "$d/tests/test_adversarial.js"'
        )
        ssh_p = subprocess.run(["ssh", "-o", "BatchMode=yes", host, remote_cmd], stdin=tar_p.stdout)
        tar_p.stdout.close()
        tar_p.wait()
        if tar_p.returncode != 0 or ssh_p.returncode != 0:
            raise SystemExit(1)
        return

    print("NOTE: node not found locally (skipping Node JS tests; pass --node-ssh user@host:/path/to/node to run remotely)")


def main():
    ap = argparse.ArgumentParser(description="Run DayAmp verification suites")
    ap.add_argument("--node-ssh", metavar="HOST:NODE_PATH",
                    help="run JS tests remotely over SSH using an ephemeral temp directory")
    ap.add_argument("--skip-chromium", action="store_true",
                    help="skip headless Chromium E2E tests (sets DAYAMP_SKIP_CHROMIUM=1)")
    ap.add_argument("--freshness-check", action="store_true",
                    help="check git history for work-scaled documentation freshness")
    ap.add_argument("--fail-on-due", action="store_true",
                    help="exit non-zero if --freshness-check reports a doc review is due")
    ap.add_argument("--min-commits", type=int, default=3,
                    help="minimum src/ commits since last doc sync to trigger freshness due (default: 3)")
    ap.add_argument("--min-lines", type=int, default=200,
                    help="minimum changed src/ lines since last doc sync to trigger freshness due (default: 200)")
    args = ap.parse_args()

    check_manifest()
    check_docs_parity()
    if args.freshness_check or args.fail_on_due:
        check_doc_freshness(args.min_commits, args.min_lines, args.fail_on_due)
    run_python_tests(skip_chromium=args.skip_chromium)
    local_node = shutil.which("node")
    run_js_tests(node_cmd=local_node, node_ssh=None if local_node else args.node_ssh)
    print("ALL SELECTED CHECKS PASSED")


if __name__ == "__main__":
    main()
