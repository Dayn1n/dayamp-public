#!/usr/bin/env python3
"""Tests for tools/build_release.py and live HTTP + Firefox E2E boot of a bare-bones release."""
import hashlib
import json
import pathlib
import shutil
import subprocess
import sys
import tempfile
import time
import unittest
import urllib.error
import urllib.request
import zipfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
import build_release  # noqa: E402

from test_blackbox_browser import FIREFOX_BIN, MarionetteClient, _free_port  # noqa: E402


class ReleaseBuilderTest(unittest.TestCase):
    def test_dependency_resolution_profiles_and_overrides(self):
        self.assertEqual(build_release.resolve_modules("bare-bones"), ["core"])
        mods = build_release.resolve_modules("bare-bones", enable=["weird"])
        self.assertEqual(mods, ["core", "midi", "weird"])
        arc = build_release.resolve_modules("bare-bones", enable=["arcade"])
        self.assertEqual(arc, ["core", "phones", "arcade"])
        trimmed = build_release.resolve_modules("rhythm", disable=["milkdrop"])
        self.assertEqual(trimmed, ["core", "discovery", "sing", "midi"])
        with self.assertRaises(ValueError):
            build_release.resolve_modules("full", disable=["core"])

    def test_list_cli_and_bare_bones_zip_bundle(self):
        r = subprocess.run(
            [sys.executable, str(ROOT / "tools" / "build_release.py"), "--list"],
            cwd=str(ROOT), capture_output=True, text=True, check=True,
        )
        self.assertIn("bare-bones", r.stdout)
        self.assertIn("weird", r.stdout)

        with tempfile.TemporaryDirectory() as td:
            out_lite = pathlib.Path(td) / "lite"
            zip_out = pathlib.Path(td) / "lite.zip"
            out_full = pathlib.Path(td) / "full"

            m_lite = build_release.build_release(out_lite, profile="bare-bones", zip_path=zip_out)
            m_full = build_release.build_release(out_full, profile="full")

            self.assertEqual(m_lite["modules"], ["core"])
            self.assertLess(m_lite["total_bytes"], m_full["total_bytes"] // 3)
            self.assertFalse((out_lite / "vendor" / "butterchurn.min.js").exists())
            self.assertFalse((out_lite / "src" / "js" / "party-games.js").exists())
            self.assertFalse((out_lite / "src" / "js" / "twitch-show.js").exists())
            self.assertFalse((out_lite / "oauth-callback.html").exists())
            self.assertTrue((out_lite / "src" / "js" / "module-shims.js").is_file())
            self.assertTrue((out_full / "src" / "js" / "twitch-show.js").is_file())
            self.assertTrue((out_full / "oauth-callback.html").is_file())
            self.assertTrue((out_lite / "MANIFEST.json").is_file())

            with zipfile.ZipFile(zip_out) as zf:
                names = set(zf.namelist())
            self.assertIn("dayamp-bare-bones/serve.py", names)
            self.assertIn("dayamp-bare-bones/index.html", names)
            self.assertIn("dayamp-bare-bones/MANIFEST.json", names)

            srv_txt = (out_lite / "serve.py").read_text(encoding="utf-8")
            html_txt = (out_lite / "index.html").read_text(encoding="utf-8")
            loader_txt = (out_lite / "src" / "js" / "boot-loader.js").read_text(encoding="utf-8")
            self.assertNotIn('id="viz"', html_txt)
            self.assertNotIn("party-page.js", html_txt)
            self.assertIn("/src/js/module-shims.js", loader_txt)
            self.assertNotIn("party-games.js", srv_txt)
            self.assertNotIn("twitch-show.js", srv_txt)
            self.assertNotIn("oauth-callback.html", srv_txt)

    def test_stripped_build_vendor_mime_photo_guard_and_readme_cli(self):
        # Unit check extension-based MIME mapping in _prune_serve_py
        raw_serve = (ROOT / "serve.py").read_text(encoding="utf-8")
        pruned_sample = build_release._prune_serve_py(
            raw_serve,
            {
                "index.html",
                "src/css/base.css",
                "src/js/boot-loader.js",
                "vendor/demo-sprite.png",
                "vendor/a.jpg",
                "vendor/b.jpeg",
                "vendor/c.webp",
                "vendor/d.gif",
                "vendor/e.svg",
                "vendor/f.js",
                "vendor/g.css",
            },
        )
        for route, expected_mime in [
            ("/vendor/demo-sprite.png", "image/png"),
            ("/vendor/a.jpg", "image/jpeg"),
            ("/vendor/b.jpeg", "image/jpeg"),
            ("/vendor/c.webp", "image/webp"),
            ("/vendor/d.gif", "image/gif"),
            ("/vendor/e.svg", "image/svg+xml"),
            ("/vendor/f.js", "text/javascript; charset=utf-8"),
            ("/vendor/g.css", "text/css; charset=utf-8"),
        ]:
            self.assertIn(f'"{route}": ("{route.lstrip("/")}", "{expected_mime}", "max-age=86400")', pruned_sample)

        with tempfile.TemporaryDirectory() as td:
            for prof in ("party", "rhythm"):
                out_dir = pathlib.Path(td) / f"build_{prof}"
                build_release.build_release(out_dir, profile=prof)
                srv_txt = (out_dir / "serve.py").read_text(encoding="utf-8")
                loader_txt = (out_dir / "src" / "js" / "boot-loader.js").read_text(encoding="utf-8")
                readme_txt = (out_dir / "RELEASE_README.txt").read_text(encoding="utf-8")
                self.assertIn('(typeof PHOTO_PAGE !== "undefined" && PHOTO_PAGE)', loader_txt)
                self.assertIn("--require-pin", readme_txt)
                self.assertNotIn("--require-pin 1234", readme_txt)

            # Also verify bare-bones + sing stripped build emits PHOTO_PAGE guard cleanly
            sing_dir = pathlib.Path(td) / "build_sing"
            build_release.build_release(sing_dir, profile="bare-bones", enable=["sing"])
            self.assertIn(
                '(typeof PHOTO_PAGE !== "undefined" && PHOTO_PAGE)',
                (sing_dir / "src" / "js" / "boot-loader.js").read_text(encoding="utf-8"),
            )

            # Live HTTP verification of stripped party build with --guest-port + --require-pin (no bogus positional arg)
            party_dir = pathlib.Path(td) / "build_party"
            port = _free_port()
            guest_port = _free_port()
            while guest_port == port:
                guest_port = _free_port()
            proc = subprocess.Popen(
                [
                    sys.executable,
                    str(party_dir / "serve.py"),
                    "--no-open",
                    "--port", str(port),
                    "--guest-port", str(guest_port),
                    "--require-pin",
                ],
                cwd=str(party_dir),
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
            )
            try:
                deadline = time.monotonic() + 8.0
                while time.monotonic() < deadline:
                    if proc.poll() is not None:
                        self.fail(f"stripped party serve.py exited early: {proc.stderr.read().decode('utf-8', 'replace')}")
                    try:
                        with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/version", timeout=1.0) as resp:
                            if resp.status == 200:
                                break
                    except Exception:
                        time.sleep(0.1)
                else:
                    self.fail("stripped party serve.py did not start in time")

                req = urllib.request.Request(
                    f"http://127.0.0.1:{port}/vendor/daypardy-pack.js",
                    headers={"Accept-Encoding": "gzip"},
                )
                with urllib.request.urlopen(req, timeout=2.0) as resp:
                    self.assertEqual(resp.status, 200)
                    self.assertIn("text/javascript", resp.headers.get("Content-Type", ""))
                    self.assertEqual(resp.headers.get("X-Content-Type-Options"), "nosniff")
                    data = resp.read()
                    self.assertGreater(len(data), 1000)
            finally:
                proc.terminate()
                proc.wait(timeout=5)
                proc.stdout.close()
                proc.stderr.close()

    def test_bare_bones_live_http_and_firefox_e2e_boot(self):
        with tempfile.TemporaryDirectory() as td:
            out_lite = pathlib.Path(td) / "lite"
            build_release.build_release(out_lite, profile="bare-bones")
            port = _free_port()
            proc = subprocess.Popen(
                [sys.executable, str(out_lite / "serve.py"), "--no-open", "--port", str(port)],
                cwd=str(out_lite),
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
            )
            try:
                deadline = time.monotonic() + 8.0
                while time.monotonic() < deadline:
                    try:
                        with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/version", timeout=1.0) as resp:
                            if resp.status == 200:
                                break
                    except Exception:
                        time.sleep(0.1)
                else:
                    self.fail("bare-bones serve.py did not come up in time")

                with urllib.request.urlopen(f"http://127.0.0.1:{port}/", timeout=2.0) as r:
                    self.assertEqual(r.status, 200)
                    body = r.read().decode("utf-8")
                    self.assertIn('id="main"', body)
                    self.assertNotIn('id="stp"', body)

                for excluded in ("/src/js/party-games.js", "/src/js/twitch-show.js", "/oauth-callback.html", "/vendor/butterchurn.min.js"):
                    with self.assertRaises(urllib.error.HTTPError) as ctx:
                        urllib.request.urlopen(f"http://127.0.0.1:{port}{excluded}", timeout=2.0)
                    self.assertEqual(ctx.exception.code, 404)

                if FIREFOX_BIN:
                    prof_dir = tempfile.mkdtemp(prefix="dayamp-lite-ff-")
                    m_port = _free_port()
                    prefs = "\n".join([
                        f'user_pref("marionette.port", {m_port});',
                        'user_pref("marionette.enabled", true);',
                        'user_pref("browser.shell.checkDefaultBrowser", false);',
                        'user_pref("toolkit.telemetry.reportingpolicy.firstRun", false);',
                        'user_pref("datareporting.policy.dataSubmissionEnabled", false);',
                        'user_pref("network.proxy.no_proxies_on", "127.0.0.1,localhost");',
                    ]) + "\n"
                    (pathlib.Path(prof_dir) / "user.js").write_text(prefs, encoding="utf-8")
                    ff_proc = subprocess.Popen(
                        [FIREFOX_BIN, "--headless", "--no-remote", "--marionette", "--profile", prof_dir],
                        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                    )
                    try:
                        c = None
                        deadline_ff = time.monotonic() + 15.0
                        while time.monotonic() < deadline_ff:
                            try:
                                c = MarionetteClient("127.0.0.1", m_port)
                                c.cmd("WebDriver:NewSession", {})
                                break
                            except Exception:
                                if c:
                                    c.close()
                                    c = None
                                time.sleep(0.15)
                        self.assertIsNotNone(c, "Marionette did not start for bare-bones check")
                        try:
                            c.navigate(f"http://127.0.0.1:{port}/")
                            c.wait_until(
                                lambda: c.eval_js("return typeof openJump === 'function' && !!window.DAYAMP_MODULES && window.DAYAMP_MODULES.has('core');"),
                                timeout=12.0,
                                desc="bare-bones desktop boot",
                            )
                            c.eval_js(
                                "window.__liteErrors = [];"
                                "window.addEventListener('error', e => window.__liteErrors.push(e.message || String(e)));"
                                "window.addEventListener('unhandledrejection', e => window.__liteErrors.push(String(e.reason || e)));"
                            )
                            info = c.eval_js(
                                "document.querySelector('#cl')?.click();"
                                "showKeys();"
                                "const helpOpen = document.querySelector('#setup').classList.contains('show');"
                                "document.querySelector('#dlgx')?.click();"
                                "const dlgxClosed = !document.querySelector('#setup').classList.contains('show');"
                                "tipDraw();"
                                "openJump();"
                                "const jCount = document.querySelectorAll('#j_list .jitem').length;"
                                "document.querySelector('#cl')?.click();"
                                "applyTheme('amber');"
                                "return { helpOpen, dlgxClosed, jCount, profile: window.DAYAMP_PROFILE?.profile, hasMain: !!document.querySelector('#main'), hasViz: !!document.querySelector('#viz'), errs: window.__liteErrors };"
                            )
                            self.assertTrue(info["helpOpen"])
                            self.assertTrue(info["dlgxClosed"])
                            self.assertEqual(info["profile"], "bare-bones")
                            self.assertTrue(info["hasMain"])
                            self.assertFalse(info["hasViz"])
                            self.assertGreater(info["jCount"], 5)
                            self.assertEqual(info["errs"], [])
                        finally:
                            c.close()
                    finally:
                        ff_proc.terminate()
                        ff_proc.wait(timeout=5)
                        shutil.rmtree(prof_dir, ignore_errors=True)
            finally:
                proc.terminate()
                proc.wait(timeout=5)
                proc.stdout.close()
                proc.stderr.close()

    def test_all_profiles_deterministic_and_hacker_firefox_boot(self):
        with tempfile.TemporaryDirectory() as td:
            file_maps = {}
            for prof_name in build_release.PROFILES:
                out_dir = pathlib.Path(td) / f"build_{prof_name}"
                m = build_release.build_release(out_dir, profile=prof_name)
                fmap = {entry["path"]: entry["sha256"] for entry in m["files"]}
                file_maps[prof_name] = fmap
                for rel_path, expected_sha in fmap.items():
                    fp = out_dir / rel_path
                    self.assertTrue(fp.is_file(), f"missing manifest file {rel_path} in {prof_name}")
                    actual_sha = hashlib.sha256(fp.read_bytes()).hexdigest()
                    self.assertEqual(actual_sha, expected_sha, f"hash mismatch for {rel_path} in {prof_name}")

            # Deterministic reproducible output across two independent hacker builds
            h2_dir = pathlib.Path(td) / "build_hacker_2"
            m_h2 = build_release.build_release(h2_dir, profile="hacker")
            h2_map = {entry["path"]: entry["sha256"] for entry in m_h2["files"]}
            self.assertEqual(file_maps["hacker"], h2_map)

            if FIREFOX_BIN:
                hacker_dir = pathlib.Path(td) / "build_hacker"
                port = _free_port()
                proc = subprocess.Popen(
                    [sys.executable, str(hacker_dir / "serve.py"), "--no-open", "--port", str(port)],
                    cwd=str(hacker_dir),
                    stdout=subprocess.PIPE,
                    stderr=subprocess.PIPE,
                )
                try:
                    deadline = time.monotonic() + 8.0
                    while time.monotonic() < deadline:
                        try:
                            with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/version", timeout=1.0) as resp:
                                if resp.status == 200:
                                    break
                        except Exception:
                            time.sleep(0.1)
                    else:
                        self.fail("hacker serve.py did not start")

                    prof_dir = tempfile.mkdtemp(prefix="dayamp-hacker-ff-")
                    m_port = _free_port()
                    (pathlib.Path(prof_dir) / "user.js").write_text(
                        f'user_pref("marionette.port", {m_port});\n'
                        'user_pref("marionette.enabled", true);\n'
                        'user_pref("browser.shell.checkDefaultBrowser", false);\n'
                        'user_pref("toolkit.telemetry.reportingpolicy.firstRun", false);\n'
                        'user_pref("datareporting.policy.dataSubmissionEnabled", false);\n'
                        'user_pref("network.proxy.no_proxies_on", "127.0.0.1,localhost");\n',
                        encoding="utf-8",
                    )
                    ff_proc = subprocess.Popen(
                        [FIREFOX_BIN, "--headless", "--no-remote", "--marionette", "--profile", prof_dir],
                        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                    )
                    try:
                        c = None
                        dl = time.monotonic() + 15.0
                        while time.monotonic() < dl:
                            try:
                                c = MarionetteClient("127.0.0.1", m_port)
                                c.cmd("WebDriver:NewSession", {})
                                break
                            except Exception:
                                if c:
                                    c.close()
                                    c = None
                                time.sleep(0.15)
                        self.assertIsNotNone(c, "Marionette did not start for hacker check")
                        try:
                            c.navigate(f"http://127.0.0.1:{port}/")
                            c.wait_until(
                                lambda: c.eval_js("return typeof weirdLabOpen === 'function' && !!window.DAYAMP_MODULES && window.DAYAMP_MODULES.has('weird');"),
                                timeout=12.0,
                                desc="hacker profile boot",
                            )
                            c.eval_js(
                                "window.__hkErr = [];"
                                "window.addEventListener('error', e => window.__hkErr.push(e.message || String(e)));"
                                "window.addEventListener('unhandledrejection', e => window.__hkErr.push(String(e.reason || e)));"
                                "document.querySelector('#cl')?.click();"
                                "weirdLabOpen(4);"
                            )
                            c.wait_until(
                                lambda: c.eval_js("return !!document.querySelector('#wmrop_out') && document.querySelector('#wmrop_out').textContent.includes('2600 Hz');"),
                                timeout=5.0,
                                desc="hacker profile ROP tab",
                            )
                            c.eval_js("document.querySelector('[data-wt=\"0\"]')?.click(); document.querySelector('#wmp_triple')?.click();")
                            c.wait_until(
                                lambda: c.eval_js("const im = document.querySelector('#wmp_img'); return !!(im && !im.hidden && im.complete && im.naturalWidth === 16 && im.naturalHeight === 16);"),
                                timeout=5.0,
                                desc="hacker profile 3-way GIF89a decode",
                            )
                            errs = c.eval_js("document.querySelector('#cl')?.click(); return window.__hkErr;")
                            self.assertEqual(errs, [])

                            # Also boot party profile in Firefox and launch Jeopardy!
                            party_dir = pathlib.Path(td) / "build_party"
                            p_port = _free_port()
                            p_proc = subprocess.Popen(
                                [sys.executable, str(party_dir / "serve.py"), "--no-open", "--port", str(p_port)],
                                cwd=str(party_dir), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                            )
                            try:
                                dl_p = time.monotonic() + 8.0
                                while time.monotonic() < dl_p:
                                    try:
                                        with urllib.request.urlopen(f"http://127.0.0.1:{p_port}/api/version", timeout=1.0) as resp:
                                            if resp.status == 200:
                                                break
                                    except Exception:
                                        time.sleep(0.1)
                                c.navigate(f"http://127.0.0.1:{p_port}/")
                                c.wait_until(
                                    lambda: c.eval_js("return typeof jeopardyOpen === 'function' && typeof twitchShow === 'object' && !!window.DAYAMP_MODULES && window.DAYAMP_MODULES.has('party');"),
                                    timeout=12.0, desc="party profile boot",
                                )
                                with urllib.request.urlopen(f"http://127.0.0.1:{p_port}/oauth-callback.html", timeout=2.0) as cbr:
                                    self.assertEqual(cbr.status, 200)
                                    self.assertIn(b"dayamp-twitch-oauth-cb", cbr.read())
                                p_info = c.eval_js(
                                    "window.__ptErr = [];"
                                    "window.addEventListener('error', e => window.__ptErr.push(e.message || String(e)));"
                                    "document.querySelector('#cl')?.click();"
                                    "jeopardyOpen('classic');"
                                    "const tiles = document.querySelectorAll('#jp_grid button').length;"
                                    "document.querySelector('#dlgx')?.click();"
                                    "return { tiles, closed: !document.querySelector('#setup').classList.contains('show'), errs: window.__ptErr };"
                                )
                                self.assertEqual(p_info["tiles"], 30)
                                self.assertTrue(p_info["closed"])
                                self.assertEqual(p_info["errs"], [])
                            finally:
                                p_proc.terminate()
                                p_proc.wait(timeout=5)
                        finally:
                            c.close()
                    finally:
                        ff_proc.terminate()
                        ff_proc.wait(timeout=5)
                        shutil.rmtree(prof_dir, ignore_errors=True)
                finally:
                    proc.terminate()
                    proc.wait(timeout=5)
                    proc.stdout.close()
                    proc.stderr.close()


class DaypardyPackBuilderTest(unittest.TestCase):
    def _sample_cat(self, name="Test Cat", pool="general", prefix="Q"):
        return {
            "pool": pool,
            "name": name,
            "clues": [
                {
                    "val": val,
                    "clue": f"{prefix} clue for ${val} in {name}",
                    "choices": [f"Ans{val}A", f"Ans{val}B", f"Ans{val}C", f"Ans{val}D"],
                    "ans": 0,
                    "accept": [f"ans{val}a"],
                }
                for val in (200, 400, 600, 800, 1000)
            ],
        }

    def test_strip_json_fences_and_missing_overrides_fail_closed(self):
        sys.path.insert(0, str(ROOT / "tools"))
        import build_daypardy_pack  # noqa: E402

        raw = '{"categories": [], "finals": []}\nTrailing explanation.'
        self.assertEqual(build_daypardy_pack.strip_json_fences(raw), '{"categories": [], "finals": []}')
        fenced = '```json\n{"categories": []}\n```'
        self.assertEqual(build_daypardy_pack.strip_json_fences(fenced), '{"categories": []}')

        with tempfile.TemporaryDirectory() as td:
            batch = pathlib.Path(td) / "batch.json"
            batch.write_text(json.dumps({"categories": [self._sample_cat()], "finals": []}), encoding="utf-8")
            missing_ov = pathlib.Path(td) / "does_not_exist.json"
            with self.assertRaises(FileNotFoundError):
                build_daypardy_pack.build_pack([batch], overrides_path=missing_ov)

    def test_append_overrides_validation_and_cli_roundtrip(self):
        sys.path.insert(0, str(ROOT / "tools"))
        import build_daypardy_pack  # noqa: E402

        with tempfile.TemporaryDirectory() as td:
            tdp = pathlib.Path(td)
            batch = tdp / "batch.json"
            c1 = self._sample_cat("World Rivers", pool="general", prefix="River")
            f1 = {
                "pool": "general",
                "cat": "WORLD RIVERS",
                "clue": "Longest river in South America",
                "choices": ["Nile", "Amazon", "Danube", "Volga"],
                "ans": 1,
                "accept": ["amazon"],
            }
            batch.write_text(json.dumps({"categories": [c1], "finals": [f1]}), encoding="utf-8")

            bad_dup_ov = tdp / "bad_dup_ov.json"
            bad_dup_cat = self._sample_cat("Extra Cat", pool="general", prefix="Extra")
            bad_dup_cat["clues"][0]["clue"] = c1["clues"][0]["clue"]
            bad_dup_ov.write_text(json.dumps({"append_categories": [bad_dup_cat]}), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "duplicate clue text"):
                build_daypardy_pack.build_pack([batch], overrides_path=bad_dup_ov)

            bad_fin_ov = tdp / "bad_fin_ov.json"
            bad_fin_ov.write_text(json.dumps({"append_finals": [dict(f1)]}), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "duplicate clue text"):
                build_daypardy_pack.build_pack([batch], overrides_path=bad_fin_ov)

            bad_name_ov = tdp / "bad_name_ov.json"
            bad_name_ov.write_text(json.dumps({"append_categories": [{"pool": "general", "name": "", "clues": []}]}), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "missing name"):
                build_daypardy_pack.build_pack([batch], overrides_path=bad_name_ov)

            good_ov = tdp / "good_ov.json"
            c2 = self._sample_cat("World Peaks", pool="general", prefix="Peak")
            good_ov.write_text(json.dumps({"append_categories": [c2]}), encoding="utf-8")
            val_out = tdp / "validated.json"
            js_out = tdp / "pack.js"
            rc = build_daypardy_pack.main([
                "--in", str(batch),
                "--overrides", str(good_ov),
                "--validated-out", str(val_out),
                "--js-out", str(js_out),
                "--strict-warnings",
            ])
            self.assertEqual(rc, 0)
            doc = json.loads(val_out.read_text(encoding="utf-8"))
            self.assertEqual(doc["stats"]["packCategories"], 2)
            self.assertEqual(doc["stats"]["packFinals"], 1)
            js_txt = js_out.read_text(encoding="utf-8")
            self.assertIn("DAYAMP_DAYPARDY_PACK", js_txt)
            self.assertTrue(all(ord(ch) <= 127 for ch in js_txt))


if __name__ == "__main__":
    unittest.main()
