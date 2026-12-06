"""Headless Firefox blackbox E2E browser tests for DayAmp (never imports serve.py)."""
import base64
import http.client
import json
import os
import pathlib
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import time
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent
SERVE_PY = ROOT / "serve.py"
FIREFOX_BIN = shutil.which("firefox")


def _free_port():
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def _mugen_assets_root(sub=""):
    raw = os.environ.get("DAYAMP_MUGEN_ASSETS_DIR", "").strip()
    if not raw:
        return None
    p = pathlib.Path(raw) / sub if sub else pathlib.Path(raw)
    return p if p.is_dir() else None


class MarionetteClient:
    """Minimal Python stdlib client for Firefox Marionette v3 TCP framing."""

    def __init__(self, host, port, timeout=15.0):
        self.sock = socket.create_connection((host, port), timeout=timeout)
        self.sock.settimeout(timeout)
        self._buf = b""
        self._next_id = 1
        self.hello = self._recv_msg()

    def _recv_msg(self):
        while b":" not in self._buf:
            chunk = self.sock.recv(8192)
            if not chunk:
                raise EOFError("Marionette connection closed before frame header")
            self._buf += chunk
        len_b, rest = self._buf.split(b":", 1)
        length = int(len_b)
        while len(rest) < length:
            chunk = self.sock.recv(max(8192, length - len(rest)))
            if not chunk:
                raise EOFError("Marionette connection closed mid-frame")
            rest += chunk
        payload = rest[:length]
        self._buf = rest[length:]
        return json.loads(payload.decode("utf-8"))

    def cmd(self, name, params=None):
        mid = self._next_id
        self._next_id += 1
        wire = json.dumps([0, mid, name, params or {}]).encode("utf-8")
        self.sock.sendall(f"{len(wire)}:".encode("ascii") + wire)
        msg = self._recv_msg()
        if not (isinstance(msg, list) and len(msg) == 4 and msg[0] == 1 and msg[1] == mid):
            raise RuntimeError(f"Unexpected Marionette frame for {name}: {msg!r}")
        if msg[2] is not None:
            raise RuntimeError(f"Marionette error in {name}: {msg[2]!r}")
        return msg[3]

    def navigate(self, url):
        return self.cmd("WebDriver:Navigate", {"url": url})

    def eval_js(self, script, args=None):
        res = self.cmd("WebDriver:ExecuteScript", {"script": script, "args": args or []})
        return res.get("value") if isinstance(res, dict) else res

    def page_js(self, body):
        return self.eval_js(
            "window.__bbRes = undefined; window.__bbErr = null;"
            "const s = document.createElement('script');"
            "s.textContent = 'try{window.__bbRes=(()=>{' + arguments[0] + '})();}"
            "catch(e){window.__bbErr=String(e&&e.stack||e);}';"
            "document.head.appendChild(s); s.remove();"
            "if(window.__bbErr) throw new Error(window.__bbErr);"
            "return window.__bbRes;",
            [body],
        )

    def wait_until(self, predicate, timeout=12.0, step=0.12, desc="condition"):
        deadline = time.time() + timeout
        last = None
        while time.time() < deadline:
            last = predicate()
            if last:
                return last
            time.sleep(step)
        raise AssertionError(f"Timed out waiting for {desc} (last={last!r})")

    def close(self):
        try:
            self.cmd("WebDriver:DeleteSession", {})
        except Exception:
            pass
        try:
            self.sock.close()
        except Exception:
            pass


@unittest.skipUnless(FIREFOX_BIN, "firefox not installed")
class BlackboxBrowserTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        assert "serve" not in globals(), "blackbox browser test must not import serve"
        cls.srv_port = _free_port()
        cls.mar_port = _free_port()
        cls.prof_dir = tempfile.mkdtemp(prefix="dayamp_ff_")
        cls.srv_proc = None
        cls.ff_proc = None
        cls.client = None

        try:
            cls.srv_proc = subprocess.Popen(
                [sys.executable, str(SERVE_PY), "--no-open", "--port", str(cls.srv_port)],
                cwd=str(ROOT),
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
            deadline = time.time() + 10.0
            while time.time() < deadline:
                if cls.srv_proc.poll() is not None:
                    raise RuntimeError(f"serve.py exited early with code {cls.srv_proc.returncode}")
                try:
                    st, _ = cls._http("GET", "/api/version")
                    if st == 200:
                        break
                except OSError:
                    time.sleep(0.08)
            else:
                raise RuntimeError("serve.py did not become ready")

            user_js = pathlib.Path(cls.prof_dir) / "user.js"
            user_js.write_text(
                "\n".join([
                    f'user_pref("marionette.port", {cls.mar_port});',
                    'user_pref("marionette.enabled", true);',
                    'user_pref("webgl.force-enabled", true);',
                    'user_pref("webgl.disabled", false);',
                    'user_pref("layers.acceleration.force-enabled", true);',
                    'user_pref("media.autoplay.default", 0);',
                    'user_pref("browser.shell.checkDefaultBrowser", false);',
                    'user_pref("toolkit.telemetry.reportingpolicy.firstRun", false);',
                    'user_pref("datareporting.policy.dataSubmissionEnabled", false);',
                    'user_pref("network.proxy.no_proxies_on", "127.0.0.1,localhost");',
                    'user_pref("toolkit.legacyUserProfileCustomizations.stylesheets", true);',
                ]) + "\n",
                encoding="utf-8",
            )
            chrome_dir = pathlib.Path(cls.prof_dir) / "chrome"
            chrome_dir.mkdir(exist_ok=True)
            (chrome_dir / "userChrome.css").write_text(
                ":root, #main-window, #navigator-toolbox, #nav-bar, #TabsToolbar { min-width: 0 !important; max-width: none !important; }\n"
                "#navigator-toolbox { visibility: collapse !important; }\n",
                encoding="utf-8",
            )

            cls.ff_proc = subprocess.Popen(
                [FIREFOX_BIN, "--headless", "--no-remote", "--marionette", "--profile", cls.prof_dir],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
            deadline = time.time() + 15.0
            while time.time() < deadline:
                if cls.ff_proc.poll() is not None:
                    raise RuntimeError(f"firefox exited early with code {cls.ff_proc.returncode}")
                try:
                    cls.client = MarionetteClient("127.0.0.1", cls.mar_port, timeout=15.0)
                    break
                except OSError:
                    time.sleep(0.15)
            else:
                raise RuntimeError("Firefox Marionette socket did not open")

            cls.client.cmd("WebDriver:NewSession", {"capabilities": {}})
        except Exception:
            cls.tearDownClass()
            raise

    @classmethod
    def tearDownClass(cls):
        if cls.client is not None:
            cls.client.close()
            cls.client = None
        for proc in (cls.ff_proc, cls.srv_proc):
            if proc is not None and proc.poll() is None:
                proc.terminate()
                try:
                    proc.wait(timeout=4)
                except subprocess.TimeoutExpired:
                    proc.kill()
                    proc.wait(timeout=2)
        cls.ff_proc = None
        cls.srv_proc = None
        if getattr(cls, "prof_dir", None):
            shutil.rmtree(cls.prof_dir, ignore_errors=True)

    @classmethod
    def _http(cls, method, path, body=None, headers=None):
        conn = http.client.HTTPConnection("127.0.0.1", cls.srv_port, timeout=5)
        try:
            conn.request(method, path, body=body, headers=headers or {})
            r = conn.getresponse()
            return r.status, r.read()
        finally:
            conn.close()

    def setUp(self):
        self.assertNotIn("serve", globals())

    def test_desktop_boot_themes_dialogs_and_zero_errors(self):
        c = self.client
        c.navigate(f"http://127.0.0.1:{self.srv_port}/")
        c.wait_until(
            lambda: c.eval_js(
                "return typeof openSettings === 'function' && typeof openJump === 'function' "
                "&& typeof nextTheme === 'function' && !!document.querySelector('#setup')?.classList.contains('show');"
            ),
            timeout=15.0,
            desc="desktop boot and initial setup dialog",
        )

        c.eval_js(
            "window.__bbErrors = [];"
            "window.addEventListener('error', e => window.__bbErrors.push(e.message || String(e)));"
            "window.addEventListener('unhandledrejection', e => window.__bbErrors.push(String(e.reason)));"
        )

        # Verify core DOM windows exist and zero same-origin /src/* requests failed
        dom_ok = c.eval_js(
            "return ['#main','#eq','#pl','#viz','#stp','#tun','#atl'].every(s => !!document.querySelector(s));"
        )
        self.assertTrue(dom_ok)

        res_info = c.eval_js(
            "const src = performance.getEntriesByType('resource').filter(e => e.name.includes('/src/'));"
            "return { total: src.length, bad: src.filter(e => e.responseStatus >= 400).map(e => e.name) };"
        )
        self.assertGreaterEqual(res_info["total"], 18)
        self.assertEqual(res_info["bad"], [])

        # Dismiss setup dialog and optional welcome card
        for _ in range(3):
            if not c.eval_js("return !!document.querySelector('#setup')?.classList.contains('show');"):
                break
            c.eval_js("document.querySelector('#cl')?.click();")
        self.assertFalse(c.eval_js("return !!document.querySelector('#setup')?.classList.contains('show');"))

        # Open Settings via keyboard ',' and click every theme button via real UI clicks
        tab_info = c.eval_js(
            "document.dispatchEvent(new KeyboardEvent('keydown', { key: ',', bubbles: true }));"
            "const tabs = [...document.querySelectorAll('#setupBody .tabs button')];"
            "const nTabs = tabs.length;"
            "const thQ = document.querySelector('#th_q');"
            "const nThemes = document.querySelectorAll('#setupBody .more button').length;"
            "const seenThemes = [];"
            "for (let i = 0; i < nThemes; i++) {"
            "  document.querySelectorAll('#setupBody .more button')[i].click();"
            "  seenThemes.push(document.body.dataset.theme);"
            "}"
            "let filteredTrans = 0;"
            "if (thQ) {"
            "  thQ.value = 'trans'; thQ.dispatchEvent(new Event('input', { bubbles: true }));"
            "  filteredTrans = document.querySelectorAll('#setupBody .more button').length;"
            "  thQ.value = ''; thQ.dispatchEvent(new Event('input', { bubbles: true }));"
            "}"
            "document.querySelectorAll('#setupBody .more button')[0]?.click();"
            "document.querySelectorAll('#setupBody .tabs button')[1]?.click();"
            "const shown = document.querySelector('#setup').classList.contains('show');"
            "document.querySelector('#cl')?.click();"
            "return { nTabs, nThemes, filteredTrans, seenThemes, finalTheme: document.body.dataset.theme, shown, "
            "closedAfter: !document.querySelector('#setup').classList.contains('show') };"
        )
        self.assertEqual(tab_info["nTabs"], 4)
        self.assertGreaterEqual(tab_info["nThemes"], 27)
        self.assertEqual(tab_info["filteredTrans"], 1)
        self.assertIn("pride", tab_info["seenThemes"])
        self.assertIn("trans", tab_info["seenThemes"])
        self.assertEqual(len(set(tab_info["seenThemes"])), tab_info["nThemes"])
        self.assertEqual(tab_info["finalTheme"], "steel")
        self.assertTrue(tab_info["shown"])
        self.assertTrue(tab_info["closedAfter"])

        # Open Jump to Anything via 'j', filter for 1994, and close with Escape
        jump_info = c.eval_js(
            "document.dispatchEvent(new KeyboardEvent('keydown', { key: 'j', bubbles: true }));"
            "const inp = document.querySelector('#j_in');"
            "inp.value = '1994';"
            "inp.dispatchEvent(new Event('input', { bubbles: true }));"
            "const items = [...document.querySelectorAll('#j_list .jitem')].map(el => el.textContent);"
            "document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));"
            "return { items, closedAfter: !document.querySelector('#setup').classList.contains('show') };"
        )
        self.assertTrue(any("1994" in t for t in jump_info["items"]))
        self.assertTrue(jump_info["closedAfter"])

        # Submit 'keygen' through real #q / #qgo UI (async doSearch awaits cheatTry), generate serial, and close
        c.eval_js(
            "const q = document.querySelector('#q');"
            "q.value = 'keygen';"
            "q.dispatchEvent(new Event('input', { bubbles: true }));"
            "document.querySelector('#qgo').click();"
        )
        c.wait_until(
            lambda: c.eval_js("return !!document.querySelector('#setup')?.classList.contains('show') && !!document.querySelector('#kg_cv');"),
            timeout=5.0,
            desc="keygen egg modal via search box",
        )
        kg_info = c.eval_js(
            "document.querySelector('#kg_gen')?.click();"
            "const serial = document.querySelector('#kg_key')?.textContent || '';"
            "document.querySelector('#cl')?.click();"
            "return { serial, closedAfter: !document.querySelector('#setup').classList.contains('show') };"
        )
        self.assertTrue(kg_info["serial"].startswith("G2SH-"), kg_info["serial"])
        self.assertTrue(kg_info["closedAfter"])

        # Verify [hidden] overrides inline flex on #pg_box in Jeopardy! and GIF89a+LRC decodes in Firefox
        jp_hidden_ok = c.eval_js(
            "jeopardyOpen('deep');"
            "const disp = getComputedStyle(document.querySelector('#pg_box')).display;"
            "document.querySelector('#cl')?.click();"
            "return { disp, closedAfter: !document.querySelector('#setup').classList.contains('show') };"
        )
        self.assertEqual(jp_hidden_ok["disp"], "none")
        self.assertTrue(jp_hidden_ok["closedAfter"])

        c.eval_js("weirdLabOpen(0); document.querySelector('#wmp_gif')?.click();")
        c.wait_until(
            lambda: c.eval_js(
                "const img = document.querySelector('#wmp_img');"
                "return !!(img && !img.hidden && img.complete && img.naturalWidth === 16 && img.naturalHeight === 16);"
            ),
            timeout=5.0,
            desc="GIF89a polyglot image decode in Firefox",
        )
        gif_px = c.eval_js(
            "const img = document.querySelector('#wmp_img');"
            "const cv = Object.assign(document.createElement('canvas'), { width: 16, height: 16 });"
            "const ctx = cv.getContext('2d');"
            "ctx.drawImage(img, 0, 0);"
            "const corner = [...ctx.getImageData(0, 0, 1, 1).data];"
            "const center = [...ctx.getImageData(7, 7, 1, 1).data];"
            "document.querySelector('#cl')?.click();"
            "return { corner, center, closedAfter: !document.querySelector('#setup').classList.contains('show') };"
        )
        self.assertLess(gif_px["corner"][0], 30)
        self.assertLess(gif_px["corner"][2], 45)
        self.assertGreater(gif_px["center"][0], 220)
        self.assertGreater(gif_px["center"][1], 180)
        self.assertLess(gif_px["center"][2], 130)
        self.assertTrue(gif_px["closedAfter"])

        errs = c.eval_js("return window.__bbErrors || [];")
        self.assertEqual(errs, [])

    def test_phone_mic_page_isolation_and_room_close(self):
        c = self.client
        st, raw = self._http("POST", "/api/room", body=b"{}", headers={"X-DayAmp": "1", "Content-Type": "application/json"})
        self.assertEqual(st, 200)
        room = json.loads(raw.decode("utf-8"))
        code, key = room["code"], room["key"]

        # Load about:blank first so #mic=<code> triggers a fresh document load
        c.navigate("about:blank")
        c.navigate(f"http://127.0.0.1:{self.srv_port}/#mic={code}")
        c.wait_until(
            lambda: c.eval_js(
                "return document.body.classList.contains('micpage') && !!window.micState && typeof window.micState.id === 'string';"
            ),
            timeout=12.0,
            desc="phone mic join",
        )

        iso = c.eval_js(
            "const res = performance.getEntriesByType('resource').map(e => e.name);"
            "return { hasMicFn: typeof micPage === 'function', hasSettings: typeof openSettings !== 'undefined', "
            "fetchedDesktop: res.some(u => u.includes('core-state.js') || u.includes('windows-ui.js')), "
            "btnDisabled: !!document.querySelector('.mp_btn')?.disabled };"
        )
        self.assertTrue(iso["hasMicFn"])
        self.assertFalse(iso["hasSettings"])
        self.assertFalse(iso["fetchedDesktop"])
        self.assertFalse(iso["btnDisabled"])

        # Closing the room transitions the phone mic UI cleanly to Room closed
        st_cl, _ = self._http(
            "POST",
            f"/api/room/{code}/close",
            body=json.dumps({"k": key}).encode("utf-8"),
            headers={"X-DayAmp": "1", "Content-Type": "application/json"},
        )
        self.assertEqual(st_cl, 200)
        c.eval_js("window.micState.resync();")
        c.wait_until(
            lambda: c.eval_js("return !!window.micState?.closed;"),
            timeout=10.0,
            desc="phone room closed state",
        )
        closed_ui = c.eval_js(
            "return { slot: document.querySelector('.mp_slot')?.textContent, "
            "btnDisabled: !!document.querySelector('.mp_btn')?.disabled };"
        )
        self.assertEqual(closed_ui["slot"], "Room closed")
        self.assertTrue(closed_ui["btnDisabled"])

    def test_bonus_eggs_e2e_open_and_cleanup(self):
        c = self.client
        c.navigate(f"http://127.0.0.1:{self.srv_port}/")
        c.wait_until(
            lambda: c.eval_js(
                "return typeof numbersOpen === 'function' && typeof drumboxOpen === 'function' "
                "&& typeof synthOpen === 'function' && typeof arcadeOpen === 'function' "
                "&& typeof acidOpen === 'function' && typeof simonOpen === 'function' "
                "&& !!document.querySelector('#setup')?.classList.contains('show');"
            ),
            timeout=15.0,
            desc="desktop boot for bonus eggs",
        )
        c.eval_js(
            "window.__bbErrors = [];"
            "window.addEventListener('error', e => window.__bbErrors.push(e.message || String(e)));"
            "window.addEventListener('unhandledrejection', e => window.__bbErrors.push(String(e.reason)));"
        )
        for _ in range(3):
            if not c.eval_js("return !!document.querySelector('#setup')?.classList.contains('show');"):
                break
            c.eval_js("document.querySelector('#cl')?.click();")

        # 1. Numbers station via #q / #qgo
        c.eval_js(
            "const q = document.querySelector('#q');"
            "q.value = 'numbers';"
            "q.dispatchEvent(new Event('input', { bubbles: true }));"
            "document.querySelector('#qgo').click();"
        )
        c.wait_until(
            lambda: c.eval_js("return !!document.querySelector('#ns_cv') && !!document.querySelector('#ns_log');"),
            timeout=5.0,
            desc="numbers station receiver modal",
        )
        ns_info = c.eval_js(
            "document.querySelector('#ns_s1')?.click();"
            "document.querySelector('#ns_otp')?.click();"
            "const freq = document.querySelector('#ns_freq')?.textContent || '';"
            "const logTxt = document.querySelector('#ns_log')?.textContent || '';"
            "document.querySelector('#cl')?.click();"
            "return { freq, hasOtp: logTxt.includes('DECODED OTP'), closedAfter: !document.querySelector('#setup').classList.contains('show') };"
        )
        self.assertIn("POACHER", ns_info["freq"])
        self.assertTrue(ns_info["hasOtp"])
        self.assertTrue(ns_info["closedAfter"])

        # 2. TR-808 drumbox via #q / #qgo
        c.eval_js(
            "const q = document.querySelector('#q');"
            "q.value = '808';"
            "q.dispatchEvent(new Event('input', { bubbles: true }));"
            "document.querySelector('#qgo').click();"
        )
        c.wait_until(
            lambda: c.eval_js("return !!document.querySelector('#dm_grid');"),
            timeout=5.0,
            desc="TR-808 drumbox modal",
        )
        dm_info = c.eval_js(
            "const cells = document.querySelectorAll('#dm_grid button');"
            "const n = cells.length;"
            "const before = cells[0].classList.contains('on');"
            "cells[0].click();"
            "const toggled = cells[0].classList.contains('on');"
            "document.querySelector('#dm_p1')?.click();"
            "const bpm = document.querySelector('#dm_bpm')?.textContent || '';"
            "document.querySelector('#cl')?.click();"
            "return { n, before, toggled, bpm, closedAfter: !document.querySelector('#setup').classList.contains('show') };"
        )
        self.assertEqual(dm_info["n"], 64)
        self.assertNotEqual(dm_info["before"], dm_info["toggled"])
        self.assertEqual(dm_info["bpm"], "124 BPM")
        self.assertTrue(dm_info["closedAfter"])

        # 3. Konami code real keyboard events on document
        k_info = c.eval_js(
            "for (const k of ['ArrowUp','ArrowUp','ArrowDown','ArrowDown','ArrowLeft','ArrowRight','ArrowLeft','ArrowRight','b','a']) {"
            "  document.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));"
            "}"
            "const found = JSON.parse(localStorage.getItem('ra_found') || '{}');"
            "return { konamiTs: found['SRCH:konami'] || 0, titleText: document.querySelector('#marq')?.textContent || '' };"
        )
        self.assertGreater(k_info["konamiTs"], 0)

        # 4. VL-100 Pocket Poly-Synth via #q / #qgo
        c.eval_js(
            "const q = document.querySelector('#q');"
            "q.value = 'synth';"
            "q.dispatchEvent(new Event('input', { bubbles: true }));"
            "document.querySelector('#qgo').click();"
        )
        c.wait_until(
            lambda: c.eval_js("return !!document.querySelector('#sy_keys') && !!document.querySelector('#sy_wave');"),
            timeout=5.0,
            desc="poly-synth modal",
        )
        sy_info = c.eval_js(
            "const nKeys = document.querySelectorAll('#sy_keys button').length;"
            "document.querySelector('#sy_wave')?.click();"
            "const waveTxt = document.querySelector('#sy_wave')?.textContent || '';"
            "document.querySelector('#sy_keys button')?.click();"
            "document.querySelector('#sy_r0')?.click();"
            "document.querySelector('#sy_stop')?.click();"
            "const infoTxt = document.querySelector('#sy_info')?.textContent || '';"
            "document.querySelector('#cl')?.click();"
            "return { nKeys, waveTxt, infoTxt, closedAfter: !document.querySelector('#setup').classList.contains('show') };"
        )
        self.assertEqual(sy_info["nKeys"], 13)
        self.assertIn("SAWTOOTH", sy_info["waveTxt"])
        self.assertIn("Hz", sy_info["infoTxt"])
        self.assertTrue(sy_info["closedAfter"])

        # 5. 1978 Neon Breakout Arcade via #q / #qgo
        c.eval_js(
            "const q = document.querySelector('#q');"
            "q.value = 'breakout';"
            "q.dispatchEvent(new Event('input', { bubbles: true }));"
            "document.querySelector('#qgo').click();"
        )
        c.wait_until(
            lambda: c.eval_js("return !!document.querySelector('#ar_cv') && !!document.querySelector('#ar_hud');"),
            timeout=5.0,
            desc="breakout arcade modal",
        )
        ar_info = c.eval_js(
            "const cv = document.querySelector('#ar_cv');"
            "document.querySelector('#ar_right')?.click();"
            "document.querySelector('#ar_pause')?.click();"
            "const pTxt = document.querySelector('#ar_pause')?.textContent || '';"
            "document.querySelector('#ar_new')?.click();"
            "const hud = document.querySelector('#ar_hud')?.textContent || '';"
            "document.querySelector('#cl')?.click();"
            "return { w: cv.width, h: cv.height, pTxt, hud, closedAfter: !document.querySelector('#setup').classList.contains('show') };"
        )
        self.assertEqual((ar_info["w"], ar_info["h"]), (404, 200))
        self.assertEqual(ar_info["pTxt"], "Resume")
        self.assertTrue(ar_info["hud"].startswith("SCORE 0"))
        self.assertTrue(ar_info["closedAfter"])

        # 6. TB-303 Acid XY Pad via #q / #qgo
        c.eval_js(
            "const q = document.querySelector('#q');"
            "q.value = 'acid';"
            "q.dispatchEvent(new Event('input', { bubbles: true }));"
            "document.querySelector('#qgo').click();"
        )
        c.wait_until(
            lambda: c.eval_js("return !!document.querySelector('#ac_cv') && !!document.querySelector('#ac_hud');"),
            timeout=5.0,
            desc="acid xy pad modal",
        )
        ac_info = c.eval_js(
            "document.querySelector('#ac_scale')?.click();"
            "const scaleTxt = document.querySelector('#ac_scale')?.textContent || '';"
            "document.querySelector('#ac_pulse')?.click();"
            "document.querySelector('#ac_seq')?.click();"
            "const seqTxt = document.querySelector('#ac_seq')?.textContent || '';"
            "document.querySelector('#cl')?.click();"
            "return { scaleTxt, seqTxt, closedAfter: !document.querySelector('#setup').classList.contains('show') };"
        )
        self.assertIn("Pentatonic", ac_info["scaleTxt"])
        self.assertEqual(ac_info["seqTxt"], "Seq: ON")
        self.assertTrue(ac_info["closedAfter"])

        # 7. 1978 Neon Simon via #q / #qgo
        c.eval_js(
            "const q = document.querySelector('#q');"
            "q.value = 'simon';"
            "q.dispatchEvent(new Event('input', { bubbles: true }));"
            "document.querySelector('#qgo').click();"
        )
        c.wait_until(
            lambda: c.eval_js("return !!document.querySelector('#sm_pads') && !!document.querySelector('#sm_hud');"),
            timeout=5.0,
            desc="neon simon modal",
        )
        sm_info = c.eval_js(
            "const nPads = document.querySelectorAll('#sm_pads button').length;"
            "document.querySelector('#sm_strict')?.click();"
            "const strictTxt = document.querySelector('#sm_strict')?.textContent || '';"
            "document.querySelector('#sm_start')?.click();"
            "const hud = document.querySelector('#sm_hud')?.textContent || '';"
            "document.querySelector('#cl')?.click();"
            "return { nPads, strictTxt, hud, closedAfter: !document.querySelector('#setup').classList.contains('show') };"
        )
        self.assertEqual(sm_info["nPads"], 4)
        self.assertEqual(sm_info["strictTxt"], "Strict: ON")
        self.assertTrue(sm_info["hud"].startswith("ROUND 1"))
        self.assertTrue(sm_info["closedAfter"])

        # 8. Songless Buzz-In Arena via #q / #qgo + Phone QR+PIN Host Room
        c.eval_js(
            "const q = document.querySelector('#q');"
            "q.value = 'songless';"
            "q.dispatchEvent(new Event('input', { bubbles: true }));"
            "document.querySelector('#qgo').click();"
        )
        c.wait_until(
            lambda: c.eval_js("return !!document.querySelector('#sl_hud') && !!document.querySelector('#sl_host');"),
            timeout=5.0,
            desc="songless buzz-in modal",
        )
        c.eval_js("document.querySelector('#sl_host').click();")
        c.wait_until(
            lambda: c.eval_js(
                "const bx = document.querySelector('#pg_box'), pin = document.querySelector('#pg_pin')?.textContent || '';"
                "return !!bx && !bx.hidden && /PIN:\\s*\\d{4}/.test(pin);"
            ),
            timeout=6.0,
            desc="songless phone QR+PIN host room",
        )
        sl_info = c.eval_js(
            "const nBars = document.querySelectorAll('#sl_bars > div').length;"
            "document.querySelector('#sl_buzz')?.click();"
            "const msg = document.querySelector('#sl_msg')?.textContent || '';"
            "document.querySelector('#cl')?.click();"
            "return { nBars, msg, closedAfter: !document.querySelector('#setup').classList.contains('show') };"
        )
        self.assertEqual(sl_info["nBars"], 6)
        self.assertIn("BUZZED", sl_info["msg"])
        self.assertTrue(sl_info["closedAfter"])

        # 9. Trivia Showdown (40 Qs) via #q / #qgo
        c.eval_js(
            "const q = document.querySelector('#q');"
            "q.value = 'trivia';"
            "q.dispatchEvent(new Event('input', { bubbles: true }));"
            "document.querySelector('#qgo').click();"
        )
        c.wait_until(
            lambda: c.eval_js("return !!document.querySelector('#tr_opts') && !!document.querySelector('#tr_q');"),
            timeout=5.0,
            desc="trivia showdown modal",
        )
        tr_info = c.eval_js(
            "const nOpts = document.querySelectorAll('#tr_opts button').length;"
            "document.querySelector('#tr_opts button')?.click();"
            "const msg = document.querySelector('#tr_msg')?.textContent || '';"
            "document.querySelector('#cl')?.click();"
            "return { nOpts, msg, closedAfter: !document.querySelector('#setup').classList.contains('show') };"
        )
        self.assertEqual(tr_info["nOpts"], 4)
        self.assertTrue("Correct" in tr_info["msg"] or "Wrong" in tr_info["msg"], tr_info["msg"])
        self.assertTrue(tr_info["closedAfter"])

        # 10. VirtualPiano 61-Key Studio + MIDI + Stage Mode over #wall
        c.eval_js(
            "const q = document.querySelector('#q');"
            "q.value = 'virtualpiano';"
            "q.dispatchEvent(new Event('input', { bubbles: true }));"
            "document.querySelector('#qgo').click();"
        )
        c.wait_until(
            lambda: c.eval_js("return !!document.querySelector('#vp_keys') && !!document.querySelector('#vp_stage');"),
            timeout=5.0,
            desc="virtualpiano studio modal",
        )
        vp_info = c.eval_js(
            "const nKeys = document.querySelectorAll('#vp_keys button').length;"
            "document.querySelector('#vp_demo2600')?.click();"
            "document.querySelector('#vp_stage')?.click();"
            "return { nKeys, stageOn: document.body.classList.contains('vpstage'), hasLayer: !!document.querySelector('#wall #vp_stage_layer') };"
        )
        self.assertEqual(vp_info["nKeys"], 61)
        self.assertTrue(vp_info["stageOn"])
        self.assertTrue(vp_info["hasLayer"])

        exit_info = c.eval_js(
            "document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));"
            "const backOpen = !!document.querySelector('#vp_keys');"
            "document.querySelector('#cl')?.click();"
            "return { backOpen, stageOff: !document.body.classList.contains('vpstage'), layerGone: !document.querySelector('#vp_stage_layer'), closedAfter: !document.querySelector('#setup').classList.contains('show') };"
        )
        self.assertTrue(exit_info["backOpen"])
        self.assertTrue(exit_info["stageOff"])
        self.assertTrue(exit_info["layerGone"])
        self.assertTrue(exit_info["closedAfter"])

        # 11. Full-Fledged Jeopardy! 6x5 Party Board via #q / #qgo
        c.eval_js(
            "const q = document.querySelector('#q');"
            "q.value = 'jeopardy';"
            "q.dispatchEvent(new Event('input', { bubbles: true }));"
            "document.querySelector('#qgo').click();"
        )
        c.wait_until(
            lambda: c.eval_js("return !!document.querySelector('#jp_grid') && !!document.querySelector('#jp_add_p');"),
            timeout=5.0,
            desc="jeopardy board modal",
        )
        jp_info = c.eval_js(
            "const nTiles = document.querySelectorAll('#jp_grid button').length;"
            "document.querySelector('#jp_add_p')?.click();"
            "document.querySelector('#jp_grid button')?.click();"
            "const stageVisible = !document.querySelector('#jp_stage').hidden;"
            "document.querySelector('#jp_skip')?.click();"
            "const nScores = document.querySelectorAll('#jp_scores > div').length;"
            "document.querySelector('#cl')?.click();"
            "return { nTiles, nScores, stageVisible, closedAfter: !document.querySelector('#setup').classList.contains('show') };"
        )
        self.assertEqual(jp_info["nTiles"], 30)
        self.assertEqual(jp_info["nScores"], 2)
        self.assertTrue(jp_info["stageVisible"])
        self.assertTrue(jp_info["closedAfter"])

        # 12. Upgraded The Glow (auto-ignite on song play + manual toggle) & Hack The Planet HUD
        glow_auto = c.eval_js(
            "applyState({ track:{ uri:'spotify:track:glowtest123456', name:'The Glow', artists:'Willie Hutch', duration_ms:210000 }, playing:true });"
            "const autoOn = !!document.querySelector('#glow.on') && !!document.querySelector('#glowcv');"
            "applyState({ track:{ uri:'spotify:track:othertest12345', name:'Other Song', artists:'Artist', duration_ms:180000 }, playing:true });"
            "const autoOff = !document.querySelector('#glow.on');"
            "const q = document.querySelector('#q');"
            "q.value = 'theglow'; q.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('#qgo').click();"
            "return { autoOn, autoOff };"
        )
        self.assertTrue(glow_auto["autoOn"])
        self.assertTrue(glow_auto["autoOff"])
        c.wait_until(
            lambda: c.eval_js("return !!document.querySelector('#glow.on');"),
            timeout=5.0,
            desc="manual theglow ignite",
        )
        c.eval_js("const q = document.querySelector('#q'); q.value = 'theglow'; q.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('#qgo').click();")
        c.wait_until(
            lambda: c.eval_js("return !document.querySelector('#glow.on');"),
            timeout=5.0,
            desc="manual theglow extinguish",
        )

        c.eval_js(
            "const q = document.querySelector('#q');"
            "q.value = 'hacktheplanet'; q.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('#qgo').click();"
        )
        c.wait_until(
            lambda: c.eval_js("return !!document.querySelector('#htphud') && document.body.classList.contains('cyber');"),
            timeout=5.0,
            desc="hacktheplanet Gibson HUD mount",
        )
        htp_info = c.eval_js(
            "document.querySelector('#htp_overdrive')?.click();"
            "const odActive = !!document.querySelector('#htp_overdrive')?.classList.contains('on');"
            "document.querySelector('#htp_out')?.click();"
            "const cleanExit = !document.querySelector('#htphud') && !document.body.classList.contains('cyber');"
            "return { odActive, cleanExit };"
        )
        self.assertTrue(htp_info["odActive"])
        self.assertTrue(htp_info["cleanExit"])

        # 13. Weird Machines Lab (Polyglots incl. real decoded GIF89a + Quine + BF + Safe Bytebeat)
        c.eval_js(
            "const q = document.querySelector('#q');"
            "q.value = 'weird'; q.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('#qgo').click();"
        )
        c.wait_until(
            lambda: c.eval_js("return !!document.querySelector('#wm_tabs') && !!document.querySelector('#wmp_res');"),
            timeout=5.0,
            desc="weird machines lab modal",
        )
        c.eval_js("document.querySelector('#wmp_gif')?.click();")
        c.wait_until(
            lambda: c.eval_js("const im = document.querySelector('#wmp_img'); return !!im && !im.hidden && im.complete && im.naturalWidth === 16 && im.naturalHeight === 16;"),
            timeout=5.0,
            desc="gif89a+lrc polyglot image decode",
        )
        wm_info = c.eval_js(
            "const gifRes = document.querySelector('#wmp_res')?.textContent || '';"
            "document.querySelector('[data-wt=\"1\"]')?.click();"
            "document.querySelector('#wmq_chk')?.click();"
            "const qMsg = document.querySelector('#wmq_msg')?.textContent || '';"
            "document.querySelector('[data-wt=\"2\"]')?.click();"
            "const bfOut = document.querySelector('#wmbf_out')?.textContent || '';"
            "document.querySelector('[data-wt=\"3\"]')?.click();"
            "const bbMsg = document.querySelector('#wmbb_msg')?.textContent || '';"
            "document.querySelector('#cl')?.click();"
            "return { gifRes, qMsg, bfOut, bbMsg, closedAfter: !document.querySelector('#setup').classList.contains('show') };"
        )
        self.assertIn("GIF89a PASS", wm_info["gifRes"])
        self.assertIn("VERIFIED", wm_info["qMsg"])
        self.assertIn("Hello World!", wm_info["bfOut"])
        self.assertIn("AST compiled safely", wm_info["bbMsg"])
        self.assertTrue(wm_info["closedAfter"])

        # 14. Multi-Board Jeopardy (Tech & Phreaking Deep Cuts + TV/Film/Books) & Snake + Metronome
        c.eval_js(
            "const q = document.querySelector('#q');"
            "q.value = 'deepcuts'; q.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('#qgo').click();"
        )
        c.wait_until(
            lambda: c.eval_js("return !!document.querySelector('#jp_m_culture') && document.querySelectorAll('#jp_grid button').length === 30;"),
            timeout=5.0,
            desc="jeopardy deepcuts board",
        )
        jp_boards = c.eval_js(
            "const deepTxt = document.querySelector('#jp_grid')?.textContent || '';"
            "document.querySelector('#jp_m_culture')?.click();"
            "const cultCats = Array.from(document.querySelectorAll('#jp_grid .jp_cat')).map((el) => el.textContent.trim().toUpperCase()).filter(Boolean);"
            "const cultPool = typeof jeopardyAllPoolCats === 'function' ? jeopardyAllPoolCats('culture').map((cat) => String(cat.name || '').trim().toUpperCase()) : [];"
            "const cultActive = !!document.querySelector('#jp_m_culture')?.classList?.contains('on');"
            "document.querySelector('#cl')?.click();"
            "return { deepHasPhreak: deepTxt.includes('PHREAKING'), cultActive, cultCount: cultCats.length, cultUniqueCount: new Set(cultCats).size, cultAllInPool: cultCats.length === 6 && cultCats.every((t) => cultPool.includes(t)), closedAfter: !document.querySelector('#setup').classList.contains('show') };"
        )
        self.assertTrue(jp_boards["deepHasPhreak"])
        self.assertTrue(jp_boards["cultActive"], jp_boards)
        self.assertEqual(jp_boards["cultCount"], 6, jp_boards)
        self.assertEqual(jp_boards["cultUniqueCount"], 6, jp_boards)
        self.assertTrue(jp_boards["cultAllInPool"], jp_boards)
        self.assertTrue(jp_boards["closedAfter"])

        for kw, sel in [("snake", "#snk_cv"), ("metronome", "#mt_read")]:
            c.eval_js(
                f"const q = document.querySelector('#q'); q.value = '{kw}'; q.dispatchEvent(new Event('input', {{ bubbles: true }})); document.querySelector('#qgo').click();"
            )
            c.wait_until(
                lambda s=sel: c.eval_js(f"return !!document.querySelector('{s}');"),
                timeout=5.0,
                desc=f"{kw} modal",
            )
            c.eval_js("document.querySelector('#cl')?.click();")
            self.assertFalse(c.eval_js("return document.querySelector('#setup').classList.contains('show');"))

        self.assertEqual(c.eval_js("return window.__bbErrors || [];"), [])

    def test_loadout_security_and_corrupted_storage_boot(self):
        c = self.client
        try:
            c.navigate(f"http://127.0.0.1:{self.srv_port}/")
            c.wait_until(
                lambda: c.eval_js("return typeof loTake === 'function' && typeof loLoad === 'function';"),
                timeout=15.0,
                desc="initial boot before storage corruption",
            )
            c.eval_js(
                "localStorage.setItem('ra_theme', JSON.stringify({bad:1}));"
                "localStorage.setItem('ra_eq', 'corrupt_string');"
                "localStorage.setItem('ra_found', '[1,2,3]');"
                "localStorage.setItem('ra_kopt', JSON.stringify({font:'evil',size:'huge',pos:'side'}));"
                "localStorage.setItem('ra_singbest', '{bad_json');"
                "localStorage.setItem('ra_arcadebest', JSON.stringify('NaN'));"
                "localStorage.setItem('ra_loadouts', JSON.stringify([{n:'bad',v:{ra_tok:'STEAL',ra_theme:'bogus',ra_vfull:true}}]));"
            )
            c.navigate("about:blank")
            c.navigate(f"http://127.0.0.1:{self.srv_port}/")
            c.wait_until(
                lambda: c.eval_js(
                    "return typeof loTake === 'function' && typeof loSave === 'function' "
                    "&& typeof loLoad === 'function' && !!document.querySelector('#setup')?.classList.contains('show');"
                ),
                timeout=15.0,
                desc="reboot after corrupted localStorage",
            )
            c.eval_js(
                "window.__bbErrors = [];"
                "window.addEventListener('error', e => window.__bbErrors.push(e.message || String(e)));"
                "window.addEventListener('unhandledrejection', e => window.__bbErrors.push(String(e.reason)));"
            )
            boot_theme = c.eval_js("return document.body.dataset.theme;")
            self.assertEqual(boot_theme, "steel")

            imp = c.eval_js(
                "const payload = JSON.stringify({"
                "  dayamp: 'loadout', version: 1, name: 'NightMix',"
                "  settings: { ra_theme: 'outrun', ra_vfull: true, ra_tok: 'LEAKED_TOKEN', ra_cid: 'STEAL_CID', bogusKey: 99 }"
                "});"
                "const res = loTake(payload);"
                "const stored = loAll().find(x => x.n === res.n);"
                "return { res, storedKeys: Object.keys(stored?.v || {}), tokAfter: localStorage.getItem('ra_tok') };"
            )
            self.assertGreaterEqual(imp["res"]["kept"], 2)
            self.assertGreaterEqual(imp["res"]["dropped"], 3)
            self.assertNotIn("ra_tok", imp["storedKeys"])
            self.assertNotIn("ra_cid", imp["storedKeys"])
            self.assertNotIn("bogusKey", imp["storedKeys"])
            self.assertIsNone(imp["tokAfter"])

            loaded_theme = c.eval_js(
                "return (async () => {"
                f"  await loLoad({json.dumps(imp['res']['n'])});"
                "  return { theme: document.body.dataset.theme, tok: localStorage.getItem('ra_tok') };"
                "})();"
            )
            self.assertEqual(loaded_theme["theme"], "outrun")
            self.assertIsNone(loaded_theme["tok"])
            self.assertEqual(c.eval_js("return window.__bbErrors || [];"), [])
        finally:
            c.eval_js("localStorage.clear();")

    def test_phone_mic_e2e_440hz_pitch_stream_over_sse(self):
        c = self.client
        st, raw = self._http("POST", "/api/room", body=b"{}", headers={"X-DayAmp": "1", "Content-Type": "application/json"})
        self.assertEqual(st, 200)
        room = json.loads(raw.decode("utf-8"))
        code, key = room["code"], room["key"]

        sse_results = []
        sse_stop = threading.Event()
        sse_ready = threading.Event()

        def read_sse():
            conn = http.client.HTTPConnection("127.0.0.1", self.srv_port, timeout=12)
            try:
                conn.request("GET", f"/api/room/{code}/events?k={key}")
                resp = conn.getresponse()
                if resp.status != 200:
                    return
                sse_ready.set()
                cur_ev = ""
                while not sse_stop.is_set():
                    line_b = resp.fp.readline()
                    if not line_b:
                        break
                    line = line_b.decode("utf-8", errors="replace").strip()
                    if line.startswith("event:"):
                        cur_ev = line.split(":", 1)[1].strip()
                    elif line.startswith("data:") and cur_ev == "pitch":
                        data = json.loads(line.split(":", 1)[1].strip())
                        for item in data.get("ev") or []:
                            if len(item) >= 3 and item[1] > 0:
                                sse_results.append((item[1], item[2]))
                                return
            finally:
                conn.close()

        t = threading.Thread(target=read_sse, daemon=True)
        t.start()
        try:
            self.assertTrue(sse_ready.wait(timeout=5.0), "SSE stream failed to open")
            c.navigate("about:blank")
            c.navigate(f"http://127.0.0.1:{self.srv_port}/#mic={code}")
            c.wait_until(
                lambda: c.eval_js(
                    "return document.body.classList.contains('micpage') && !!window.micState && typeof window.micState.id === 'string';"
                ),
                timeout=12.0,
                desc="phone mic ready for 440Hz fake",
            )
            c.eval_js(
                "window.MIC_FAKE = (buf, sr) => {"
                "  for (let i = 0; i < buf.length; i++) buf[i] = 0.25 * Math.sin(2 * Math.PI * 440 * i / sr);"
                "};"
                "document.querySelector('.mp_btn')?.click();"
            )
            c.wait_until(lambda: len(sse_results) > 0, timeout=10.0, desc="SSE 440Hz pitch packet from phone mic")
            hz, conf = sse_results[0]
            self.assertTrue(430.0 <= hz <= 450.0, f"expected ~440Hz pitch, got {hz}")
            self.assertGreaterEqual(conf, 0.7)
        finally:
            sse_stop.set()
            self._http(
                "POST",
                f"/api/room/{code}/close",
                body=json.dumps({"k": key}).encode("utf-8"),
                headers={"X-DayAmp": "1", "Content-Type": "application/json"},
            )
            t.join(timeout=4)
            self.assertFalse(t.is_alive())

    def test_party_guest_page_isolation_pin_and_buzz_e2e(self):
        c = self.client
        hdr = {"X-DayAmp": "1", "Content-Type": "application/json"}
        st, raw = self._http("POST", "/api/room", body=json.dumps({"mode": "party"}).encode("utf-8"), headers=hdr)
        self.assertEqual(st, 200)
        room = json.loads(raw.decode("utf-8"))
        code, key, pin = room["code"], room["key"], room["pin"]
        self.assertRegex(pin, r"^\d{4}$")

        try:
            st_s, _ = self._http(
                "POST",
                f"/api/room/{code}/state",
                body=json.dumps({
                    "k": key, "game": "songless", "round": 1, "phase": "open",
                    "prompt": "Guess this synth riff", "reset": True,
                }).encode("utf-8"),
                headers=hdr,
            )
            self.assertEqual(st_s, 200)

            c.navigate("about:blank")
            c.navigate(f"http://127.0.0.1:{self.srv_port}/#party={code}")
            c.wait_until(
                lambda: c.eval_js(
                    "return document.body.classList.contains('partypage') && !!window.partyState && !!document.querySelector('#pp_pin');"
                ),
                timeout=12.0,
                desc="party guest controller page mounted",
            )

            # Desktop runtime scripts must NEVER load on the guest controller route
            iso = c.eval_js(
                "return { hasDesktop: typeof openSettings !== 'undefined' || typeof S !== 'undefined', hasPin: !!document.querySelector('#pp_pin') };"
            )
            self.assertFalse(iso["hasDesktop"])
            self.assertTrue(iso["hasPin"])

            # Wrong PIN is rejected with clear UI feedback
            bad_pin = "0000" if pin != "0000" else "9999"
            c.eval_js(
                "document.querySelector('#pp_name').value = 'PlayerOne';"
                f"document.querySelector('#pp_pin').value = {json.dumps(bad_pin)};"
                "document.querySelector('#pp_join').click();"
            )
            c.wait_until(
                lambda: "Wrong PIN" in (c.eval_js("return document.querySelector('#pp_err')?.textContent || '';") or ""),
                timeout=6.0,
                desc="wrong PIN error feedback on party guest page",
            )

            # Correct PIN unlocks the controller and enables buzzing in as rank #1
            c.eval_js(
                f"document.querySelector('#pp_pin').value = {json.dumps(pin)};"
                "document.querySelector('#pp_join').click();"
            )
            c.wait_until(
                lambda: c.eval_js(
                    "const ctrl = document.querySelector('#pp_ctrl'), bz = document.querySelector('#pp_buzz');"
                    "return !!ctrl && !ctrl.hidden && !!bz && !bz.disabled;"
                ),
                timeout=8.0,
                desc="valid PIN unlocks party buzzer",
            )
            c.eval_js("document.querySelector('#pp_buzz').click();")
            c.wait_until(
                lambda: c.eval_js("return !!window.partyState && window.partyState.buzzed === true && window.partyState.rank === 1;"),
                timeout=6.0,
                desc="guest buzz registered as rank #1",
            )
        finally:
            self._http(
                "POST",
                f"/api/room/{code}/close",
                body=json.dumps({"k": key}).encode("utf-8"),
                headers=hdr,
            )

    def test_visual_layout_and_canvas_rendering_audit(self):
        c = self.client
        c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
        c.navigate("about:blank")
        c.navigate(f"http://127.0.0.1:{self.srv_port}/")
        c.wait_until(
            lambda: c.page_js(
                "return typeof weirdLabOpen === 'function' && typeof initViz === 'function' && !!document.querySelector('#main');"
            ),
            timeout=15.0,
            desc="desktop boot for visual audit",
        )
        c.eval_js(
            "window.__bbErrors = [];"
            "window.addEventListener('error', e => window.__bbErrors.push(e.message || String(e)));"
            "window.addEventListener('unhandledrejection', e => window.__bbErrors.push(String(e.reason || e)));"
            "for (let i = 0; i < 3; i++) {"
            "  if (!document.querySelector('#setup')?.classList.contains('show')) break;"
            "  document.querySelector('#cl')?.click();"
            "}"
        )
        c.page_js("""
            window.__audit = {
                distinct(sel){
                    const src = document.querySelector(sel);
                    if(!src || !src.width || !src.height) return -1;
                    const cv = Object.assign(document.createElement('canvas'), { width:32, height:32 });
                    const g = cv.getContext('2d');
                    g.drawImage(src, 0, 0, 32, 32);
                    const px = g.getImageData(0, 0, 32, 32).data;
                    const seen = new Set();
                    for(let i = 0; i < px.length; i += 4){
                        if(px[i + 3] === 0) continue;
                        seen.add(((px[i] >> 4) << 8) | ((px[i + 1] >> 4) << 4) | (px[i + 2] >> 4));
                    }
                    return seen.size;
                },
                dlgOk(sel = '#setup .dlg'){
                    const el = document.querySelector(sel);
                    if(!el) return null;
                    const r = el.getBoundingClientRect();
                    return {
                        ok: r.width > 50 && r.height > 40 && r.left >= -1 && r.top >= -1
                            && r.right <= window.innerWidth + 2 && r.bottom <= window.innerHeight + 2
                            && el.scrollWidth <= el.clientWidth + 4,
                        w: Math.round(r.width), h: Math.round(r.height),
                        sw: el.scrollWidth, cw: el.clientWidth,
                        right: Math.round(r.right), bottom: Math.round(r.bottom),
                        vw: window.innerWidth, vh: window.innerHeight
                    };
                }
            };
        """)

        try:
            # 1. Verify all 3 custom Butterchurn WebGL2 presets compile and draw non-zero varied colors
            c.page_js("""
                initAudio();
                try{ if(ac && ac.state === 'suspended') ac.resume(); }catch{}
                showWin('viz', true);
                const el = document.querySelector('#viz');
                el.style.left = '320px'; el.style.top = '30px'; el.style.width = '460px'; el.style.height = '380px';
                initViz();
            """)
            c.wait_until(
                lambda: c.page_js(
                    "return !!(typeof viz === 'object' && viz && typeof viz.render === 'function' "
                    "&& Array.isArray(presetNames) && presetNames.includes('DayAmp - Golden Glow Ki'));"
                ),
                timeout=20.0,
                desc="Butterchurn WebGL2 initialization for preset audit",
            )
            for pname in ("DayAmp - Rainbow Pride Prism", "DayAmp - Trans Pride Aurora", "DayAmp - Golden Glow Ki"):
                res = c.page_js(f"""
                    sizeViz();
                    setPresetByName({json.dumps(pname)}, 0);
                    for(let i = 0; i < 16; i++) viz.render();
                    const mdc = document.getElementById('mdc');
                    const gl = mdc && (mdc.getContext('webgl2') || mdc.getContext('webgl'));
                    let nonZero = 0;
                    if(gl && mdc.width > 0 && mdc.height > 0){{
                        const px = new Uint8Array(4 * 16);
                        for(let k = 0; k < 16; k++){{
                            gl.readPixels(Math.floor(mdc.width * (0.15 + 0.045 * k)), Math.floor(mdc.height * 0.5), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px.subarray(k*4, k*4+4));
                            if(px[k*4] + px[k*4+1] + px[k*4+2] > 15) nonZero++;
                        }}
                    }}
                    return {{ loaded: presetNames[pIdx], nonZero }};
                """)
                self.assertEqual(res["loaded"], pname)
                self.assertGreaterEqual(res["nonZero"], 8, f"blank WebGL render for {pname}: {res}")
            c.page_js("showWin('viz', false);")

            # 2. Verify all 2D canvas modes draw non-blank graphics and fit inside viewport
            canvas_checks = [
                ("wargames", "document.querySelector('#wg_gtw')?.click();", "#wg_cv"),
                ("keygen", "", "#kg_cv"),
                ("numbers", "", "#ns_cv"),
                ("acid", "", "#ac_cv"),
                ("breakout", "", "#ar_cv"),
                ("snake", "", "#snk_cv"),
            ]
            for kw, prep_js, cv_sel in canvas_checks:
                c.eval_js(
                    f"const q = document.querySelector('#q'); q.value = {json.dumps(kw)};"
                    "q.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('#qgo').click();"
                )
                c.wait_until(
                    lambda s=cv_sel: c.eval_js(f"return !!document.querySelector('{s}');"),
                    timeout=5.0,
                    desc=f"canvas modal mount for {kw}",
                )
                if prep_js:
                    c.eval_js(prep_js)
                c.wait_until(
                    lambda s=cv_sel: (c.eval_js(f"return window.__audit.distinct('{s}');") or 0) >= 2,
                    timeout=5.0,
                    desc=f"non-blank canvas pixels on {cv_sel}",
                )
                bounds = c.eval_js("return window.__audit.dlgOk();")
                self.assertTrue(bounds["ok"], f"{kw} dialog exceeded viewport: {bounds}")
                c.eval_js("document.querySelector('#cl')?.click();")
                self.assertFalse(c.eval_js("return document.querySelector('#setup').classList.contains('show');"))

            # 3. VirtualPiano Studio falling piano roll + Stage XSS guard
            c.page_js("virtualPianoOpen(); document.querySelector('#vp_play')?.click();")
            c.wait_until(
                lambda: (c.eval_js("return window.__audit.distinct('#vp_roll');") or 0) >= 2,
                timeout=5.0,
                desc="VirtualPiano non-blank roll canvas",
            )
            self.assertEqual(c.eval_js("return document.querySelectorAll('.vp_k').length;"), 61)
            self.assertTrue(c.eval_js("return window.__audit.dlgOk().ok;"))
            xss_res = c.page_js("""
                vpSt.timeline = { title:'<img src=x onerror=alert(1)>Safe', bpm:120, dur:2, notes:[{t:0,d:0.5,m:60,v:0.8,ch:0}] };
                vpSetStage(true);
                const el = document.querySelector('#vp_st_title');
                const out = { text: el?.textContent || '', imgCount: el ? el.querySelectorAll('img').length : -1 };
                vpSetStage(false);
                document.querySelector('#cl')?.click();
                return out;
            """)
            self.assertIn("<img", xss_res["text"])
            self.assertEqual(xss_res["imgCount"], 0)

            # 4. Songless QR canvas pixels & Jeopardy hidden flex/grid state transitions
            c.page_js("songlessOpen();")
            self.assertEqual(c.eval_js("return getComputedStyle(document.querySelector('#pg_box')).display;"), "none")
            c.eval_js("document.querySelector('#sl_host')?.click();")
            c.wait_until(
                lambda: c.eval_js("return !document.querySelector('#pg_box')?.hidden && window.__audit.distinct('#pg_qr') >= 2;"),
                timeout=6.0,
                desc="Songless non-blank black/white QR matrix",
            )
            c.eval_js("document.querySelector('#cl')?.click();")

            c.page_js("jeopardyOpen('culture');")
            jp_vis = c.eval_js(
                "const pg0 = getComputedStyle(document.querySelector('#pg_box')).display;"
                "const st0 = getComputedStyle(document.querySelector('#jp_stage')).display;"
                "const gr0 = getComputedStyle(document.querySelector('#jp_grid')).display;"
                "document.querySelector('#jp_grid button')?.click();"
                "const gr1 = getComputedStyle(document.querySelector('#jp_grid')).display;"
                "const st1 = getComputedStyle(document.querySelector('#jp_stage')).display;"
                "document.querySelector('#cl')?.click();"
                "return { pg0, st0, gr0, gr1, st1 };"
            )
            self.assertEqual(jp_vis["pg0"], "none")
            self.assertEqual(jp_vis["st0"], "none")
            self.assertEqual(jp_vis["gr0"], "grid")
            self.assertEqual(jp_vis["gr1"], "none")
            self.assertNotEqual(jp_vis["st1"], "none")

            # 5. Weird Machines Lab v2 all 5 tabs + 3-way GIF89a+SM+LRC decode + Quine tamper + BF tape + Bytebeat + ROP
            c.page_js("weirdLabOpen(0); document.querySelector('#wmp_triple')?.click();")
            c.wait_until(
                lambda: c.eval_js("const im = document.querySelector('#wmp_img'); return !!(im && !im.hidden && im.complete && im.naturalWidth === 16 && im.naturalHeight === 16);"),
                timeout=5.0,
                desc="triple polyglot GIF89a real decode",
            )
            triple_info = c.eval_js(
                "const im = document.querySelector('#wmp_img');"
                "const cv = Object.assign(document.createElement('canvas'), { width:16, height:16 });"
                "const g = cv.getContext('2d'); g.drawImage(im, 0, 0);"
                "return { res: document.querySelector('#wmp_res')?.textContent || '', corner: [...g.getImageData(0,0,1,1).data], center: [...g.getImageData(7,7,1,1).data], fit: window.__audit.dlgOk() };"
            )
            self.assertIn(".sm PASS", triple_info["res"])
            self.assertIn(".lrc PASS", triple_info["res"])
            self.assertLess(triple_info["corner"][0], 30)
            self.assertGreater(triple_info["center"][0], 220)
            self.assertTrue(triple_info["fit"]["ok"], triple_info["fit"])

            wm_tabs = c.eval_js(
                "document.querySelector('[data-wt=\"1\"]')?.click();"
                "const qOk = document.querySelector('#wmq_msg')?.textContent || '';"
                "document.querySelector('#wmq_tamper')?.click();"
                "const qTamper = document.querySelector('#wmq_msg')?.textContent || '';"
                "document.querySelector('#wmq_restore')?.click();"
                "const qRestore = document.querySelector('#wmq_msg')?.textContent || '';"
                "document.querySelector('[data-wt=\"2\"]')?.click();"
                "const bfCells = document.querySelectorAll('#wmbf_tape > div').length;"
                "document.querySelector('#wmbf_code').value = ',.,.';"
                "document.querySelector('#wmbf_in').value = 'OK';"
                "document.querySelector('#wmbf_run')?.click();"
                "const bfStdin = document.querySelector('#wmbf_out')?.textContent || '';"
                "document.querySelector('[data-wt=\"3\"]')?.click();"
                "const bbDistinct = window.__audit.distinct('#wmbb_cv');"
                "document.querySelector('[data-wt=\"4\"]')?.click();"
                "const ropOk = document.querySelector('#wmrop_out')?.textContent || '';"
                "document.querySelector('#wmrop_reset')?.click();"
                "document.querySelector('#wmrop_step')?.click();"
                "const ropStep1 = document.querySelector('#wmrop_out')?.textContent || '';"
                "const ropRsp1 = document.querySelector('#wmrop_cells')?.textContent || '';"
                "document.querySelector('#wmrop_segv')?.click();"
                "const ropSegv = document.querySelector('#wmrop_out')?.textContent || '';"
                "document.querySelector('[data-wt=\"2\"]')?.click();"
                "document.querySelector('#wmbf_reset')?.click();"
                "document.querySelector('#wmbf_step')?.click();"
                "const bfStep1 = document.querySelector('#wmbf_out')?.textContent || '';"
                "document.querySelector('[data-wt=\"5\"]')?.click();"
                "const caMsg110 = document.querySelector('#wmca_msg')?.textContent || '';"
                "const caDistinct = window.__audit.distinct('#wmca_cv');"
                "const ca110Data = [...document.querySelector('#wmca_cv').getContext('2d').getImageData(0,0,448,192).data.slice(0, 4096)];"
                "document.querySelector('[data-car=\"30\"]')?.click();"
                "const ca30Data = [...document.querySelector('#wmca_cv').getContext('2d').getImageData(0,0,448,192).data.slice(0, 4096)];"
                "document.querySelector('#wmca_step')?.click();"
                "const caMsg30 = document.querySelector('#wmca_msg')?.textContent || '';"
                "const ropFit = window.__audit.dlgOk();"
                "document.querySelector('#cl')?.click();"
                "return { qOk, qTamper, qRestore, bfCells, bfStdin, bfStep1, bbDistinct, ropOk, ropStep1, ropRsp1, ropSegv, caMsg110, caMsg30, caDistinct, caDiff: JSON.stringify(ca110Data) !== JSON.stringify(ca30Data), ropFit };"
            )
            self.assertIn("VERIFIED", wm_tabs["qOk"])
            self.assertIn("MISMATCH", wm_tabs["qTamper"])
            self.assertIn("VERIFIED", wm_tabs["qRestore"])
            self.assertEqual(wm_tabs["bfCells"], 16)
            self.assertIn('"OK"', wm_tabs["bfStdin"])
            self.assertIn("Steps: 1", wm_tabs["bfStep1"])
            self.assertGreaterEqual(wm_tabs["bbDistinct"], 2)
            self.assertIn("OK:", wm_tabs["ropOk"])
            self.assertIn("steps=1", wm_tabs["ropStep1"])
            self.assertIn("RSP -> [1]", wm_tabs["ropRsp1"])
            self.assertIn("SIGSEGV", wm_tabs["ropSegv"])
            self.assertIn("Rule 110", wm_tabs["caMsg110"])
            self.assertIn("Rule 30", wm_tabs["caMsg30"])
            self.assertGreaterEqual(wm_tabs["caDistinct"], 2)
            self.assertTrue(wm_tabs["caDiff"])
            self.assertTrue(wm_tabs["ropFit"]["ok"], wm_tabs["ropFit"])

            # Verify RIFF/WAVE + .lrc polyglot actually decodes via Firefox WebAudio ac.decodeAudioData()
            c.page_js(
                "window.__wavDec = null;"
                "const ac2 = new (window.AudioContext || window.webkitAudioContext)();"
                "const w = wmMakeWavLrcPolyglot();"
                "ac2.decodeAudioData(w.slice().buffer).then(b => { window.__wavDec = { ok:true, dur:b.duration, sr:b.sampleRate }; try{ac2.close();}catch{} })"
                ".catch(e => { window.__wavDec = { ok:false, err:String(e) }; });"
            )
            wav_dec = c.wait_until(lambda: c.eval_js("return window.__wavDec;"), timeout=5.0, desc="WAV+.lrc WebAudio decode")
            self.assertTrue(wav_dec["ok"], wav_dec)
            self.assertGreater(wav_dec["dur"], 0.8)

            # 6. Fullscreen #cyber + #htphud + #glowcv visual rendering checks
            c.page_js("cyberOn(); cyberTrigger('gibson');")
            c.wait_until(
                lambda: (c.eval_js("return window.__audit.distinct('#cyber');") or 0) >= 2,
                timeout=5.0,
                desc="non-blank Hack The Planet #cyber canvas",
            )
            hud_r = c.eval_js("const r = document.querySelector('#htphud')?.getBoundingClientRect(); return r ? { top:r.top, left:r.left, right:r.right, vw:innerWidth } : null;")
            self.assertIsNotNone(hud_r)
            self.assertGreaterEqual(hud_r["top"], 0)
            self.assertLessEqual(hud_r["right"], hud_r["vw"] + 1)
            c.page_js("cyberOff(); glowSet(true); glowBurst(1.0);")
            c.wait_until(
                lambda: (c.eval_js("return window.__audit.distinct('#glowcv');") or 0) >= 2,
                timeout=5.0,
                desc="non-blank The Glow #glowcv canvas",
            )

            self.assertEqual(c.eval_js("return window.__bbErrors || [];"), [])
        finally:
            try:
                c.page_js("if(typeof cyberOff==='function') cyberOff(); if(typeof glowSet==='function') glowSet(false); if(typeof setWall==='function') setWall(false); if(typeof showWin==='function') showWin('viz', false);")
                c.eval_js("document.querySelector('#cl')?.click();")
            except Exception:
                pass



    def test_remaining_windows_modals_skins_and_cleanup_audit(self):
        c = self.client
        c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
        c.navigate("about:blank")
        c.navigate(f"http://127.0.0.1:{self.srv_port}/")
        c.wait_until(
            lambda: c.page_js("return typeof phreakArchive==='function' && typeof blackBox==='function' && typeof singDemoStart==='function' && typeof skinApply==='function';"),
            timeout=15.0,
            desc="desktop boot for remaining audit",
        )
        c.eval_js(
            "window.__bbErrors = [];"
            "window.addEventListener('error', e => window.__bbErrors.push(e.message || String(e)));"
            "window.addEventListener('unhandledrejection', e => window.__bbErrors.push(String(e.reason || e)));"
            "for (let i = 0; i < 3; i++) { if (!document.querySelector('#setup')?.classList.contains('show')) break; document.querySelector('#cl')?.click(); }"
        )
        c.page_js("""
            window.__audit2 = {
                distinct(sel){
                    const src = document.querySelector(sel);
                    if(!src || !src.width || !src.height) return -1;
                    const cv = Object.assign(document.createElement('canvas'), { width:32, height:32 });
                    const g = cv.getContext('2d');
                    g.drawImage(src, 0, 0, 32, 32);
                    const px = g.getImageData(0, 0, 32, 32).data;
                    const seen = new Set();
                    for(let i = 0; i < px.length; i += 4){
                        if(px[i + 3] === 0) continue;
                        seen.add(((px[i] >> 4) << 8) | ((px[i + 1] >> 4) << 4) | (px[i + 2] >> 4));
                    }
                    return seen.size;
                },
                dlgOk(){
                    const el = document.querySelector('#setup .dlg');
                    if(!el) return null;
                    const r = el.getBoundingClientRect();
                    return {
                        ok: r.width > 50 && r.height > 40 && r.left >= -1 && r.top >= -1
                            && r.right <= window.innerWidth + 2 && r.bottom <= window.innerHeight + 2,
                        w: Math.round(r.width), h: Math.round(r.height), bottom: Math.round(r.bottom), vh: window.innerHeight
                    };
                }
            };
        """)
        try:
            # 1. Modal cleanup leak regressions: keygenOpen -> openJump -> Escape; bbsOpen 620px -> warGames -> #dlgx
            c.page_js("keygenOpen();")
            c.wait_until(lambda: c.eval_js("return !!document.querySelector('#kg_cv');"), timeout=4.0, desc="keygen modal")
            c.page_js("openJump();")
            leak1 = c.eval_js(
                "document.dispatchEvent(new KeyboardEvent('keydown', { key:'Escape', bubbles:true }));"
                "return { shown: document.querySelector('#setup').classList.contains('show'), kg: !!document.querySelector('#kg_cv') };"
            )
            self.assertFalse(leak1["shown"])
            self.assertFalse(leak1["kg"])

            c.page_js("bbsOpen();")
            c.wait_until(lambda: c.eval_js("return !!document.querySelector('#bbs_scr');"), timeout=4.0, desc="BBS modal")
            bbs_info = c.eval_js(
                "const fit = window.__audit2.dlgOk();"
                "const filesBtn = document.querySelector('#bbs_t');"
                "filesBtn?.click();"
                "const listTxt = document.querySelector('#bbs_scr')?.textContent || '';"
                "return { fit, has10: listTxt.includes('TANDEM.TXT') && listTxt.includes('BLUEBOX.TXT') };"
            )
            self.assertGreaterEqual(bbs_info["fit"]["w"], 580, bbs_info["fit"])
            self.assertTrue(bbs_info["fit"]["ok"], bbs_info["fit"])
            self.assertTrue(bbs_info["has10"])
            c.page_js("warGames();")
            c.eval_js("document.querySelector('#dlgx')?.click();")
            self.assertFalse(c.eval_js("return document.querySelector('#setup').classList.contains('show');"))

            # 2. All 6 Phone Boxes + Bell Phreak Archive
            c.page_js("blueBox();")
            bb_res = c.page_js(
                "document.querySelector('#bb_26').click();"
                "for(const k of ['KP','2','1','1','1','ST']) document.querySelector(`#setupBody .pad [data-k=\"${k}\"]`).click();"
                "const lcd2111 = document.querySelector('#bb_lcd').textContent;"
                "document.querySelector('#bb_intl').click();"
                "document.querySelector('#bb_kp2').click();"
                "document.querySelector('#bb_c11').click();"
                "document.querySelector('#setupBody .pad [data-k=\"ST\"]').click();"
                "const lcdC11 = document.querySelector('#bb_lcd').textContent;"
                "document.querySelector('#cl').click();"
                "return { lcd2111, lcdC11 };"
            )
            self.assertIn("CONNECTED", bb_res["lcd2111"])
            self.assertIn("CONNECTED", bb_res["lcdC11"])

            for fn, id_sel in [("beigeBox('3034997111')", "#gb_lcd"), ("redBox()", "#rb_std"), ("silverBox()", "#sb_lcd"), ("greenBox()", "#gr_lcd")]:
                c.page_js(fn + ";")
                self.assertTrue(c.eval_js(f"return !!document.querySelector('{id_sel}') && window.__audit2.dlgOk().ok;"), fn)
                if "redBox" in fn:
                    std1 = c.eval_js("document.querySelector('#rb_std').click(); return document.querySelector('#rb_std').textContent;")
                    self.assertIn("CA NT", std1)
                c.eval_js("document.querySelector('#cl')?.click();")

            c.page_js("blackBox();")
            c.wait_until(lambda: (c.eval_js("return window.__audit2.distinct('#blk_cv');") or 0) >= 2, timeout=4.0, desc="Black Box scope")
            blk_res = c.eval_js(
                "document.querySelector('#blk_ans').click();"
                "const aLcd = document.querySelector('#blk_lcd').textContent;"
                "document.querySelector('#blk_box').click();"
                "const bLcd = document.querySelector('#blk_lcd').textContent;"
                "const fit = window.__audit2.dlgOk();"
                "document.querySelector('#cl').click();"
                "return { aLcd, bLcd, fit };"
            )
            self.assertIn("-9V", blk_res["aLcd"])
            self.assertIn("-36V", blk_res["bLcd"])
            self.assertTrue(blk_res["fit"]["ok"])

            c.page_js("phreakArchive(1);")
            c.wait_until(lambda: (c.eval_js("return window.__audit2.distinct('#pa_scope');") or 0) >= 2, timeout=4.0, desc="Phreak Archive scope")
            pa_res = c.page_js(
                "document.querySelector('#pa_tgrid button')?.click();"
                "const fit = window.__audit2.dlgOk();"
                "const counts = [];"
                "for(let t = 0; t < 4; t++){ document.querySelector(`[data-pt=\"${t}\"]`).click(); counts.push(document.querySelector('#pa_view').children.length); }"
                "document.querySelector('#cl').click();"
                "return { fit, counts };"
            )
            self.assertTrue(pa_res["fit"]["ok"], pa_res["fit"])
            self.assertTrue(all(n >= 1 for n in pa_res["counts"]))

            # 3. Upgraded DayAmp Sing E2E (Demo Jam + 4P FFA + Encore Drive + Duet/Showdown/HotMic)
            c.page_js(
                "showWin('sng', true);"
                "singDemoStart(0, 'ffa');"
                "singTick(performance.now());"
            )
            c.wait_until(lambda: (c.eval_js("return window.__audit2.distinct('#sngc');") or 0) >= 2, timeout=5.0, desc="Sing Demo canvas draw")
            sng_info = c.page_js("""
                const c = sng.chart;
                const tNow = singPosSec();
                const nt = singNoteAt(c, Math.max(c.notes[0].t + 0.05, tNow)) || c.notes[0];
                const hz = midiHz(nt.m);
                for (let sl = 1; sl <= 4; sl++) {
                  const P = SING_PLAYERS[sl];
                  for (let dt = -0.15; dt <= 0.15; dt += 0.03) singFeed(P, nt.t + 0.1 + dt, hz * (1 + (sl - 1) * 0.02), 0.95);
                }
                sng.game.drive = 100;
                const odOk = singTriggerDrive(nt.t + 0.25);
                singDraw(nt.t + 0.2);
                const colCount = window.__audit2.distinct('#sngc');
                singMode('duet'); singMode('showdown'); singMode('hotmic');
                singDiff('shower'); singDiff('easy'); singDiff('normal'); singDiff('stage');
                const barState = { diff: document.querySelector('#s_diff').textContent, mode: document.querySelector('#s_mode').textContent, driveOn: document.querySelector('#s_drive').classList.contains('on') };
                singDemoStop(); showWin('sng', false);
                return { odOk, colCount, barState };
            """)
            self.assertTrue(sng_info["odOk"])
            self.assertGreaterEqual(sng_info["colCount"], 4)
            self.assertEqual(sng_info["barState"]["diff"], "STAGE")
            self.assertEqual(sng_info["barState"]["mode"], "HOT MIC")
            self.assertTrue(sng_info["barState"]["driveOn"])

            # 4. Docked windows (#tun, #atl, #stp + 2P + Stage, #amap) + extras (808, VL-100, Metronome, TV, Help)
            win_audit = c.page_js("""
                for (const id of ['tun', 'atl', 'stp', 'amap']) showWin(id, true);
                drawDial(); drawAtlas(performance.now()); amDraw();
                setTwo(true, true); stepTick(performance.now());
                const tunC = window.__audit2.distinct('#dial');
                const atlC = window.__audit2.distinct('#atlas');
                const stpC = window.__audit2.distinct('#stpcv');
                const amC = window.__audit2.distinct('#amcv');
                setTwo(false, true);
                for (const id of ['tun', 'atl', 'stp', 'amap']) showWin(id, false);
                return { tunC, atlC, stpC, amC };
            """)
            self.assertGreaterEqual(win_audit["tunC"], 2)
            self.assertGreaterEqual(win_audit["atlC"], 2)
            self.assertGreaterEqual(win_audit["stpC"], 2)
            self.assertGreaterEqual(win_audit["amC"], 2)

            for fn, sel in [("drumboxOpen()", "#dm_grid"), ("synthOpen()", "#sy_keys"), ("metronomeOpen()", "#mt_bpm"), ("showKeys()", "#setupBody table")]:
                c.page_js(fn + ";")
                ok_fit = c.eval_js(f"return !!document.querySelector('{sel}') && window.__audit2.dlgOk().ok;")
                self.assertTrue(ok_fit, fn)
                c.eval_js("document.querySelector('#cl')?.click();")

            c.page_js("enterTV();")
            self.assertTrue(c.eval_js("return document.body.classList.contains('idle');"))
            c.page_js("idleSet(false);")
            self.assertFalse(c.eval_js("return document.body.classList.contains('idle');"))

            # 5. Real In-Memory .wsz Classic Skin E2E via skinApply() + clean unload
            c.page_js("""
                window.__wszRes = null;
                (async () => {
                  try {
                    const mkBmp = (w, h, r, g, b) => {
                      const row = (w * 3 + 3) & ~3, pSz = row * h, u8 = new Uint8Array(54 + pSz), dv = new DataView(u8.buffer);
                      u8[0] = 66; u8[1] = 77; dv.setUint32(2, 54 + pSz, true); dv.setUint32(10, 54, true);
                      dv.setUint32(14, 40, true); dv.setInt32(18, w, true); dv.setInt32(22, h, true);
                      dv.setUint16(26, 1, true); dv.setUint16(28, 24, true);
                      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
                        const p = 54 + y * row + x * 3; u8[p] = b; u8[p + 1] = g; u8[p + 2] = r;
                      }
                      return u8;
                    };
                    const mkZip = ents => {
                      const enc = new TextEncoder(), loc = [], cds = [];
                      const u16 = (a, v) => a.push(v & 255, (v >>> 8) & 255);
                      const u32 = (a, v) => a.push(v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255);
                      for (const [nm, raw] of ents) {
                        const nb = enc.encode(nm), db = typeof raw === 'string' ? enc.encode(raw) : raw, off = loc.length;
                        u32(loc, 0x04034b50); u16(loc, 20); u16(loc, 0); u16(loc, 0); u16(loc, 0); u16(loc, 0);
                        u32(loc, 0); u32(loc, db.length); u32(loc, db.length); u16(loc, nb.length); u16(loc, 0);
                        loc.push(...nb, ...db);
                        u32(cds, 0x02014b50); u16(cds, 20); u16(cds, 20); u16(cds, 0); u16(cds, 0); u16(cds, 0); u16(cds, 0);
                        u32(cds, 0); u32(cds, db.length); u32(cds, db.length); u16(cds, nb.length); u16(cds, 0); u16(cds, 0);
                        u16(cds, 0); u16(cds, 0); u32(cds, 0); u32(cds, off); cds.push(...nb);
                      }
                      const cdOff = loc.length, eocd = [];
                      u32(eocd, 0x06054b50); u16(eocd, 0); u16(eocd, 0); u16(eocd, ents.length); u16(eocd, ents.length);
                      u32(eocd, cds.length); u32(eocd, cdOff); u16(eocd, 0);
                      return Uint8Array.from([...loc, ...cds, ...eocd]).buffer;
                    };
                    const visTxt = Array.from({ length: 24 }, (_, i) => `${i * 8},${Math.min(255, 60 + i * 7)},${255 - i * 8}`).join('\\n');
                    const regTxt = '[Normal]\\nNumPoints=4\\nPointList=0,0,275,0,275,116,0,116\\n';
                    const buf = mkZip([
                      ['MAIN.BMP', mkBmp(275, 116, 18, 32, 48)],
                      ['CBUTTONS.BMP', mkBmp(136, 36, 90, 120, 140)],
                      ['VISCOLOR.TXT', visTxt],
                      ['REGION.TXT', regTxt],
                    ]);
                    await skinApply(buf, 'TestWsz');
                    const on = document.body.classList.contains('skinned');
                    const nm = skin.name;
                    const css = document.querySelector('#skinCss').textContent;
                    const hasPoly = css.includes('clip-path:polygon');
                    const visBg = skin.vis?.bg;
                    applyTheme('steel');
                    const off = !document.body.classList.contains('skinned');
                    window.__wszRes = { on, nm, hasPoly, visBg, off };
                  } catch (e) {
                    window.__wszRes = { err: String(e) };
                  }
                })();
            """)
            wsz_ok = c.wait_until(lambda: c.eval_js("return window.__wszRes;"), timeout=6.0, desc="in-memory .wsz skinApply E2E")
            self.assertIsNone(wsz_ok.get("err"), wsz_ok)
            self.assertTrue(wsz_ok["on"])
            self.assertEqual(wsz_ok["nm"], "TestWsz")
            self.assertTrue(wsz_ok["hasPoly"])
            self.assertEqual(wsz_ok["visBg"], "#003cff")
            self.assertTrue(wsz_ok["off"])

            # 6. Modernized 12-Act Demo Showcase Ride + Keyboard / Pause-on-Interact / Restore + Idle Entry Points E2E
            c.page_js("applyTheme('amber'); localStorage.setItem('ra_sngstyle', JSON.stringify('lanes')); window.__rideOut = null; (async () => { await demoRideStart({ autoplay:false }); window.__rideOut = { step:0, act:DEMO_RIDE_STATE.act, classic, theme:themeName, badge:document.querySelector('#rh_badge')?.textContent || '', hasProg:!!document.querySelector('#rh_prog_bar') }; })().catch(e => { window.__rideOut = { err:String(e) }; });")
            r0 = c.wait_until(lambda: c.eval_js("return window.__rideOut;"), timeout=6.0, desc="ride act 1")
            self.assertIsNone(r0.get("err"), r0)
            self.assertIn("ACT 1/12", r0["badge"])
            self.assertEqual(r0["theme"], "steel")
            self.assertTrue(r0["classic"])
            self.assertTrue(r0["hasProg"])

            c.page_js("window.__rideOut = null; (async () => { await demoRideGo(1); window.__rideOut = { skinned:document.body.classList.contains('skinned'), skinName:skin.name, eq:!!document.querySelector('#eq') }; })().catch(e => { window.__rideOut = { err:String(e) }; });")
            r1 = c.wait_until(lambda: c.eval_js("return window.__rideOut;"), timeout=6.0, desc="ride act 2 chrome .wsz")
            self.assertIsNone(r1.get("err"), r1)
            self.assertTrue(r1["skinned"])
            self.assertEqual(r1["skinName"], "DayAmp-Chrome-98.wsz")

            c.page_js("window.__rideOut = null; (async () => { await demoRideGo(2); window.__rideOut = { skinned:document.body.classList.contains('skinned'), theme:themeName, tun:vis.tun, atl:vis.atl, stp:vis.stp, wall, hasViz:!!viz, mdo:document.querySelector('#mdo')?.textContent || '' }; })().catch(e => { window.__rideOut = { err:String(e) }; });")
            r2 = c.wait_until(lambda: c.eval_js("return window.__rideOut;"), timeout=6.0, desc="ride act 3 battle station")
            self.assertFalse(r2["skinned"])
            self.assertEqual(r2["theme"], "trans")
            self.assertTrue(r2["tun"] and r2["atl"] and r2["stp"] and r2["wall"] and r2["hasViz"], r2)
            self.assertNotIn("UNAVAILABLE", r2["mdo"])

            c.page_js("window.__rideOut = null; (async () => { await demoRideGo(3); const hudZ = Number(getComputedStyle(document.querySelector('#ride_hud')).zIndex) || 0; const setupZ = Number(getComputedStyle(document.querySelector('#setup')).zIndex) || 0; const dlgR = document.querySelector('#setup .dlg').getBoundingClientRect(); const hudR = document.querySelector('#ride_hud').getBoundingClientRect(); window.__rideOut = { mgOn:mgb.on, demoId:mgb.demoId, hasStudio:!!document.querySelector('#mgs_wrap'), hudZ, setupZ, noOverlap: dlgR.bottom <= hudR.top + 4 }; })().catch(e => { window.__rideOut = { err:String(e) }; });")
            r3 = c.wait_until(lambda: c.eval_js("return window.__rideOut;"), timeout=8.0, desc="ride act 4 MUGEN Studio")
            self.assertIsNone(r3.get("err"), r3)
            self.assertTrue(r3["mgOn"] and r3["hasStudio"], r3)
            self.assertEqual(r3["demoId"], "neon_rooftop")
            self.assertGreater(r3["hudZ"], r3["setupZ"])
            self.assertTrue(r3["noOverlap"], r3)

            c.page_js("window.__rideOut = null; (async () => { await demoRideGo(4); window.__rideOut = { hasScrap:!!document.querySelector('#phs_wrap'), sample:document.querySelector('#phs_prev')?.dataset?.sample || '', theme:themeName }; })().catch(e => { window.__rideOut = { err:String(e) }; });")
            r_scrap = c.wait_until(lambda: c.eval_js("return window.__rideOut;"), timeout=6.0, desc="ride act 5 Scrapbook Studio")
            self.assertIsNone(r_scrap.get("err"), r_scrap)
            self.assertTrue(r_scrap["hasScrap"])
            self.assertEqual(r_scrap["theme"], "daycast")

            c.page_js("window.__rideOut = null; (async () => { await demoRideGo(5); window.__rideOut = { lcd:document.querySelector('#bb_lcd')?.textContent || '' }; })().catch(e => { window.__rideOut = { err:String(e) }; });")
            r4 = c.wait_until(lambda: c.eval_js("return window.__rideOut;"), timeout=6.0, desc="ride act 6 blue box hijack")
            self.assertIn("CONNECTED", r4["lcd"])

            c.page_js("window.__rideOut = null; (async () => { await demoRideGo(6); window.__rideOut = { skinned:document.body.classList.contains('skinned'), skinName:skin.name, cyber:document.body.classList.contains('cyber'), hasPoly:document.querySelector('#skinCss')?.textContent.includes('clip-path:polygon') }; })().catch(e => { window.__rideOut = { err:String(e) }; });")
            r5 = c.wait_until(lambda: c.eval_js("return window.__rideOut;"), timeout=6.0, desc="ride act 7 hackers .wsz")
            self.assertTrue(r5["skinned"] and r5["cyber"] and r5["hasPoly"])
            self.assertEqual(r5["skinName"], "Hackers-Gibson-95.wsz")

            c.page_js("window.__rideOut = null; (async () => { await demoRideGo(7); window.__rideOut = { sngStage:document.body.classList.contains('sngstage'), style:singStyle(), driveOn:!!sng.game?.driveOn, mgOn:mgb.on, demoId:mgb.demoId, hasBar:!!document.querySelector('#sng_st_bar'), perfCount:singGetPerformers().filter(p => p.kind !== 'none').length }; })().catch(e => { window.__rideOut = { err:String(e) }; });")
            r6 = c.wait_until(lambda: c.eval_js("return window.__rideOut;"), timeout=10.0, desc="ride act 8 full-screen Sing Stage")
            self.assertIsNone(r6.get("err"), r6)
            self.assertTrue(r6["sngStage"] and r6["driveOn"] and r6["mgOn"] and r6["hasBar"] and r6["perfCount"] >= 2, r6)
            self.assertEqual(r6["style"], "stage")
            self.assertEqual(r6["demoId"], "sunset_pier")

            c.page_js("window.__rideOut = null; (async () => { await demoRideGo(8); window.__rideOut = { hasWl:!!document.querySelector('#wl_wrap'), bar:document.querySelector('#wl_bar_badge')?.textContent || '', keys:document.querySelectorAll('#wl_keys .vp_k').length }; })().catch(e => { window.__rideOut = { err:String(e) }; });")
            r7 = c.wait_until(lambda: c.eval_js("return window.__rideOut;"), timeout=6.0, desc="ride act 9 Whose Line Hoedown")
            self.assertIsNone(r7.get("err"), r7)
            self.assertTrue(r7["hasWl"])
            self.assertEqual(r7["bar"], "Bar 1/8")
            self.assertEqual(r7["keys"], 37)

            c.page_js("window.__rideOut = null; (async () => { await demoRideGo(9); const barR = document.querySelector('#vp_stage_layer .vp_st_bar').getBoundingClientRect(); const hudR = document.querySelector('#ride_hud').getBoundingClientRect(); const keysR = document.querySelector('#vp_st_keys').getBoundingClientRect(); const exitTxt = document.querySelector('#vp_st_exit')?.textContent || ''; window.__rideOut = { vpStage:document.body.classList.contains('vpstage'), hasLayer:!!document.querySelector('#vp_stage_layer'), oled:document.querySelector('#vp_st_oled')?.textContent || '', belowBar: hudR.top >= barR.bottom - 2, aboveKeys: hudR.bottom <= keysR.top + 2, exitTxt }; })().catch(e => { window.__rideOut = { err:String(e) }; });")
            r8 = c.wait_until(lambda: c.eval_js("return window.__rideOut;"), timeout=8.0, desc="ride act 10 Acoustic Piano Stage")
            self.assertIsNone(r8.get("err"), r8)
            self.assertTrue(r8["vpStage"] and r8["hasLayer"] and r8["belowBar"] and r8["aboveKeys"], r8)
            self.assertEqual(r8["exitTxt"], "Exit Stage", r8)
            self.assertIn("C Maj", r8["oled"])

            c.page_js("window.__rideOut = null; (async () => { await demoRideGo(10); window.__rideOut = { hasCa:!!document.querySelector('#wmca_cv'), caMsg:document.querySelector('#wmca_msg')?.textContent || '' }; })().catch(e => { window.__rideOut = { err:String(e) }; });")
            r9 = c.wait_until(lambda: c.eval_js("return window.__rideOut;"), timeout=6.0, desc="ride act 11 rule 110")
            self.assertTrue(r9["hasCa"])
            self.assertIn("Rule 110", r9["caMsg"])

            c.page_js("window.__rideOut = null; (async () => { await demoRideGo(11); window.__rideOut = { jpCount:document.querySelectorAll('#jp_grid button').length, skinned:document.body.classList.contains('skinned'), cyber:document.body.classList.contains('cyber') }; })().catch(e => { window.__rideOut = { err:String(e) }; });")
            r10 = c.wait_until(lambda: c.eval_js("return window.__rideOut;"), timeout=6.0, desc="ride act 12 finale")
            self.assertEqual(r10["jpCount"], 30)
            self.assertTrue(r10["skinned"] and r10["cyber"])

            # Keyboard controls (ArrowRight / ArrowLeft / Space pause & resume) + pause-on-interact + Escape exit from Sing/Piano stage
            c.page_js("demoRideStop(true); applyTheme('amber'); localStorage.setItem('ra_sngstyle', JSON.stringify('lanes')); window.__rideOut = null; (async () => { await demoRideStart({ autoplay:true, act:7 }); window.__rideOut = { act:DEMO_RIDE_STATE.act, paused:DEMO_RIDE_STATE.paused }; })().catch(e => { window.__rideOut = { err:String(e) }; });")
            rk = c.wait_until(lambda: c.eval_js("return window.__rideOut;"), timeout=8.0, desc="ride autoplay start at act 7")
            self.assertEqual(rk["act"], 7)
            self.assertFalse(rk["paused"])

            c.eval_js("document.querySelector('#sngov').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));")
            self.assertEqual(c.eval_js("return document.querySelector('#rh_state')?.textContent || '';"), "Paused (interacting)")
            self.assertTrue(c.eval_js("return !!document.querySelector('#rh_prog_bar.paused');"))

            c.eval_js("window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true }));")
            self.assertFalse(c.eval_js("return !!document.querySelector('#rh_prog_bar.paused');"))
            self.assertEqual(c.eval_js("return document.querySelector('#rh_state')?.textContent || '';"), "Auto")

            c.eval_js("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));")
            c.wait_until(lambda: c.page_js("return DEMO_RIDE_STATE.act === 8 && !!document.querySelector('#wl_wrap');"), timeout=6.0, desc="ArrowRight advances act 7 -> 8")
            c.eval_js("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));")
            c.wait_until(lambda: c.page_js("return DEMO_RIDE_STATE.act === 7 && document.body.classList.contains('sngstage');"), timeout=8.0, desc="ArrowLeft returns act 8 -> 7")

            c.eval_js("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));")
            restored = c.page_js("return { hud:!!document.querySelector('#ride_hud'), skinned:document.body.classList.contains('skinned'), cyber:document.body.classList.contains('cyber'), sngStage:document.body.classList.contains('sngstage'), vpStage:document.body.classList.contains('vpstage'), mgBg:document.body.classList.contains('mgbg'), modal:document.querySelector('#setup').classList.contains('show'), theme:themeName, style:singStyle(), bound:vpKeysBound, cleanup:bonusModalCleanup };")
            self.assertFalse(restored["hud"] or restored["skinned"] or restored["cyber"] or restored["sngStage"] or restored["vpStage"] or restored["mgBg"] or restored["modal"], restored)
            self.assertEqual(restored["theme"], "amber")
            self.assertEqual(restored["style"], "purist")
            self.assertFalse(restored["bound"])
            self.assertIsNone(restored["cleanup"])
            c.page_js("localStorage.removeItem('ra_sngstyle'); applyTheme('steel');")

            # Verify idle first-load entry points (#s_tour, #lyr_tour, Quick-Launch tour row)
            c.page_js("showSetup();")
            c.wait_until(lambda: c.eval_js("return !!document.querySelector('#s_tour');"), timeout=5.0, desc="showSetup #s_tour button")
            c.eval_js("document.querySelector('#s_tour').click();")
            c.wait_until(lambda: c.page_js("return !!document.querySelector('#ride_hud') && DEMO_RIDE_STATE.active;"), timeout=6.0, desc="#s_tour launches Showcase Ride")
            c.page_js("demoRideStop(true);")

            c.page_js("showWin('lyr', true); renderLyrics();")
            c.wait_until(lambda: c.eval_js("return !!document.querySelector('#lyr_tour') && !!document.querySelector('#lyr_piano');"), timeout=5.0, desc="Lyrics idle #lyr_tour CTA")
            c.eval_js("document.querySelector('#lyr_tour').click();")
            c.wait_until(lambda: c.page_js("return !!document.querySelector('#ride_hud') && DEMO_RIDE_STATE.active;"), timeout=6.0, desc="#lyr_tour launches Showcase Ride")
            c.page_js("demoRideStop(true);")

            ql_title = c.page_js("return quickLaunchRows()[0]?.label || '';")
            self.assertIn("Guided Showcase Tour", ql_title)
            c.page_js("quickLaunchRows()[0].act();")
            c.wait_until(lambda: c.page_js("return !!document.querySelector('#ride_hud') && DEMO_RIDE_STATE.active;"), timeout=6.0, desc="Quick-Launch tour row starts Showcase Ride")
            c.page_js("demoRideStop(true);")

            # 7. Clean flush Studio/Battle layouts, shade tuck, gap-free reflow
            lay = c.page_js(
                "applyLayout('studio');"
                "const R = id => document.querySelector('#' + id).getBoundingClientRect();"
                "const rM = R('main'), rV = R('viz'), rA = R('art'), rE0 = R('eq'), rP0 = R('pl');"
                "shade(document.querySelector('#eq'));"
                "const rPShaded = R('pl');"
                "shade(document.querySelector('#eq'));"
                "const rPRestored = R('pl');"
                "applyLayout('battle');"
                "const rS = R('stp'), rAt = R('atl');"
                "applyLayout('studio');"
                "return { studioGap1: Math.abs(rV.left - rM.right), studioGap2: Math.abs(rA.left - rV.right), topDiff: Math.abs(rV.top - rA.top), plDrop: rP0.top - rPShaded.top, plRestoreDiff: Math.abs(rPRestored.top - rP0.top), battleGap: Math.abs(rAt.left - rS.right) };"
            )
            self.assertLessEqual(lay["studioGap1"], 2, lay)
            self.assertLessEqual(lay["studioGap2"], 2, lay)
            self.assertLessEqual(lay["topDiff"], 2, lay)
            self.assertGreater(lay["plDrop"], 40, lay)
            self.assertLessEqual(lay["plRestoreDiff"], 2, lay)
            self.assertLessEqual(lay["battleGap"], 2, lay)

            # 8. M.U.G.E.N. Stage Studio: procedural SFF v2.010 demo stages, live render, sway/pan & layer inspector
            c.page_js(
                "window.__mgOut = null;"
                "(async () => {"
                "  mugenStudioOpen();"
                "  await mugenUseDemo('neon_rooftop');"
                "  for (let i = 0; i < 4; i++) await new Promise(r => requestAnimationFrame(r));"
                "  mugenTick(performance.now() + 40);"
                "  const st = mgb.lib.state(), layers = mgb.lib.layers();"
                "  mgb.lib.setSway('high');"
                "  mgb.lib.cam(40, 0);"
                "  const stCam = mgb.lib.state();"
                "  mgb.lib.cam(null);"
                "  const cv = document.querySelector('#mgcv');"
                "  const d = cv.getContext('2d').getImageData(0, 0, Math.min(80, cv.width), Math.min(80, cv.height)).data;"
                "  let nonZero = 0;"
                "  for (let i = 3; i < d.length; i += 4) if (d[i] > 0 && (d[i-3] + d[i-2] + d[i-1]) > 0) nonZero++;"
                "  await mugenUseDemo('sunset_pier');"
                "  const st2 = mgb.lib.state();"
                "  const rowCount = document.querySelectorAll('#mgs_layers tbody tr').length;"
                "  await bgUse('milk');"
                "  document.querySelector('#cl')?.click();"
                "  window.__mgOut = {"
                "    ok1: !!(st && st.stage && st.stage.ok), ver: st && st.stage && st.stage.ver,"
                "    warn1: st && st.stage ? st.stage.warnings : ['missing'],"
                "    layers: layers ? layers.length : 0, rowCount,"
                "    camX: stCam && stCam.cam ? stCam.cam[0] : null,"
                "    nonZero,"
                "    ok2: !!(st2 && st2.stage && st2.stage.ok), name2: st2 && st2.stage && st2.stage.name,"
                "    warn2: st2 && st2.stage ? st2.stage.warnings : ['missing'],"
                "    afterOn: mgb.on, modalOpen: document.querySelector('#setup').classList.contains('show')"
                "  };"
                "})().catch(e => { window.__mgOut = { err: String(e) }; });"
            )
            mg = c.wait_until(lambda: c.eval_js("return window.__mgOut;"), timeout=12.0, desc="MUGEN Stage Studio E2E")
            self.assertNotIn("err", mg, mg)
            self.assertTrue(mg["ok1"] and mg["ok2"], mg)
            self.assertEqual(mg["ver"], 2, mg)
            self.assertEqual(mg["warn1"], [], mg)
            self.assertEqual(mg["warn2"], [], mg)
            self.assertGreaterEqual(mg["layers"], 6, mg)
            self.assertGreaterEqual(mg["rowCount"], 6, mg)
            self.assertEqual(mg["camX"], 40, mg)
            self.assertGreater(mg["nonZero"], 50, mg)
            self.assertEqual(mg["name2"], "Sunset Arcade Pier", mg)
            self.assertFalse(mg["afterOn"] or mg["modalOpen"], mg)

            self.assertEqual(c.eval_js("return window.__bbErrors || [];"), [])

            # Reload-mid-tour crash recovery: ra_ride_snap restores pre-tour theme + sngstyle at boot
            c.page_js("applyTheme('amber'); localStorage.setItem('ra_sngstyle', JSON.stringify('lanes')); window.__rideRec = false; demoRideStart({ autoplay: false, act: 7 }).then(() => { window.__rideRec = !!localStorage.getItem('ra_ride_snap'); });")
            c.wait_until(lambda: c.eval_js("return window.__rideRec === true;"), timeout=8.0, desc="mid-ride snap persisted")
            c.navigate("about:blank")
            c.navigate(f"http://127.0.0.1:{self.srv_port}/")
            rec = c.wait_until(
                lambda: c.page_js("if(typeof themeName !== 'string' || typeof singStyle !== 'function') return null; return { theme: themeName, lsTheme: JSON.parse(localStorage.getItem('ra_theme') || 'null'), style: singStyle(), snap: localStorage.getItem('ra_ride_snap') };"),
                timeout=15.0,
                desc="boot recovery after mid-ride reload",
            )
            self.assertEqual(rec["theme"], "amber", rec)
            self.assertEqual(rec["lsTheme"], "amber", rec)
            self.assertEqual(rec["style"], "purist", rec)
            self.assertIsNone(rec["snap"], rec)
            c.page_js("localStorage.removeItem('ra_sngstyle'); applyTheme('steel'); document.querySelector('#cl')?.click();")
        finally:
            try:
                c.page_js("if(typeof demoRideStop==='function' && typeof DEMO_RIDE_STATE==='object' && DEMO_RIDE_STATE.active) demoRideStop(true); localStorage.removeItem('ra_sngstyle'); if(typeof bgUse==='function' && typeof mgb==='object' && mgb.on) bgUse('milk'); if(typeof singDemoStop==='function') singDemoStop(); if(typeof showWin==='function') for(const x of ['sng','tun','atl','stp','amap']) showWin(x, false); if(typeof applyTheme==='function') applyTheme('steel');")
                c.eval_js("document.querySelector('#cl')?.click();")
            except Exception:
                pass



    def test_mobile_guest_and_mic_visual_layout_audit(self):
        c = self.client
        hdr = {"X-DayAmp": "1", "Content-Type": "application/json"}
        st, raw = self._http("POST", "/api/room", body=json.dumps({"mode": "party"}).encode("utf-8"), headers=hdr)
        self.assertEqual(st, 200)
        party_room = json.loads(raw.decode("utf-8"))
        st_m, raw_m = self._http("POST", "/api/room", body=b"{}", headers=hdr)
        self.assertEqual(st_m, 200)
        mic_room = json.loads(raw_m.decode("utf-8"))

        try:
            c.cmd("WebDriver:SetWindowRect", {"width": 390, "height": 844})
            p_code, p_key, p_pin = party_room["code"], party_room["key"], party_room["pin"]
            self._http(
                "POST",
                f"/api/room/{p_code}/state",
                body=json.dumps({
                    "k": p_key, "game": "trivia", "round": 1, "phase": "open",
                    "prompt": "Decode 2600 Hz trunk signal",
                    "choices": ["Trunk Idle", "Busy Tone", "Dial Tone", "Ringback"],
                    "reset": True,
                }).encode("utf-8"),
                headers=hdr,
            )
            c.navigate("about:blank")
            c.navigate(f"http://127.0.0.1:{self.srv_port}/#party={p_code}")
            c.wait_until(
                lambda: c.eval_js("return document.body.classList.contains('partypage') && !!document.querySelector('#pp_pin');"),
                timeout=12.0,
                desc="mobile party guest login render",
            )
            login_lay = c.eval_js(
                "const cr = document.querySelector('.pp_card').getBoundingClientRect();"
                "return { sw: document.documentElement.scrollWidth, iw: window.innerWidth, ctrlDisp: getComputedStyle(document.querySelector('#pp_ctrl')).display, crW: Math.round(cr.width), crR: Math.round(cr.right) };"
            )
            self.assertLessEqual(login_lay["sw"], login_lay["iw"])
            self.assertEqual(login_lay["ctrlDisp"], "none")
            self.assertLessEqual(login_lay["crR"], login_lay["iw"] + 1)

            c.eval_js(
                "document.querySelector('#pp_name').value = 'MobileP1';"
                f"document.querySelector('#pp_pin').value = {json.dumps(p_pin)};"
                "document.querySelector('#pp_join').click();"
            )
            c.wait_until(
                lambda: c.eval_js("return document.querySelectorAll('.pp_opt').length === 4 && !document.querySelector('#pp_ctrl').hidden;"),
                timeout=8.0,
                desc="mobile trivia 4-choice buttons rendered",
            )
            trivia_lay = c.eval_js(
                "const opts = [...document.querySelectorAll('.pp_opt')].map(e => e.getBoundingClientRect());"
                "let noOverlap = true;"
                "for (let i = 0; i + 1 < opts.length; i++) if (opts[i].bottom > opts[i + 1].top + 1) noOverlap = false;"
                "const allIn = opts.every(r => r.left >= 0 && r.right <= window.innerWidth + 1);"
                "return { sw: document.documentElement.scrollWidth, iw: window.innerWidth, joinDisp: getComputedStyle(document.querySelector('#pp_join_box')).display, guessDisp: getComputedStyle(document.querySelector('#pp_guess_wrap')).display, noOverlap, allIn };"
            )
            self.assertLessEqual(trivia_lay["sw"], trivia_lay["iw"])
            self.assertEqual(trivia_lay["joinDisp"], "none")
            self.assertEqual(trivia_lay["guessDisp"], "none")
            self.assertTrue(trivia_lay["noOverlap"])
            self.assertTrue(trivia_lay["allIn"])

            # Verify #mic= mobile controller at 390x844
            m_code = mic_room["code"]
            c.navigate("about:blank")
            c.navigate(f"http://127.0.0.1:{self.srv_port}/#mic={m_code}")
            c.wait_until(
                lambda: c.eval_js("return document.body.classList.contains('micpage') && !!document.querySelector('.mp_btn');"),
                timeout=12.0,
                desc="mobile mic controller render",
            )
            mic_lay = c.eval_js(
                "const br = document.querySelector('.mp_btn').getBoundingClientRect();"
                "const cv = document.querySelector('.mp_cv').getBoundingClientRect();"
                "return { sw: document.documentElement.scrollWidth, iw: window.innerWidth, pinDisp: getComputedStyle(document.querySelector('.mp_pin')).display, brR: Math.round(br.right), cvR: Math.round(cv.right) };"
            )
            self.assertLessEqual(mic_lay["sw"], mic_lay["iw"])
            self.assertEqual(mic_lay["pinDisp"], "none")
            self.assertLessEqual(mic_lay["brR"], mic_lay["iw"] + 1)
            self.assertLessEqual(mic_lay["cvR"], mic_lay["iw"] + 1)

            # Verify desktop player in 390x844 phone mode mounts #phonebar cleanly with zero horizontal overflow
            c.navigate("about:blank")
            c.navigate(f"http://127.0.0.1:{self.srv_port}/")
            c.wait_until(
                lambda: c.eval_js("return document.body.classList.contains('phone') && !!document.querySelector('#phonebar');"),
                timeout=12.0,
                desc="phone desktop quick-nav #phonebar",
            )
            pbar = c.eval_js(
                "document.querySelector('#cl')?.click();"
                "const b = document.querySelector('#phonebar');"
                "const btns = [...b.querySelectorAll('button')].map(x => x.getBoundingClientRect());"
                "const accCnt = b.querySelectorAll('button.pb_acc').length;"
                "return { sw: document.documentElement.scrollWidth, iw: window.innerWidth, disp: getComputedStyle(b).display, n: btns.length, accCnt, allIn: btns.every(r => r.width > 10 && r.left >= 0 && r.right <= window.innerWidth + 1 && r.bottom <= 44) };"
            )
            self.assertEqual(pbar["disp"], "flex", pbar)
            self.assertEqual(pbar["n"], 6, pbar)
            self.assertEqual(pbar["accCnt"], 2, pbar)
            self.assertTrue(pbar["allIn"], pbar)
            self.assertLessEqual(pbar["sw"], pbar["iw"], pbar)

            # Verify Mobile Piano Stage (3-Oct Cozy 37 keys, OLED, zero overflow, clean Escape exit)
            c.page_js("vpSt.cozyUser = false; vpSetStage(true);")
            c.wait_until(
                lambda: c.eval_js("return document.body.classList.contains('vpstage') && !!document.querySelector('#vp_st_oled');"),
                timeout=8.0,
                desc="mobile piano stage open",
            )
            mp_stage = c.eval_js(
                "const nKeys = document.querySelectorAll('#vp_st_keys .vp_k').length;"
                "const rBtn = document.querySelector('#vp_st_range')?.textContent || '';"
                "const exitTxt = document.querySelector('#vp_st_exit')?.textContent || '';"
                "const oled = document.querySelector('#vp_st_oled');"
                "const oledRect = oled?.getBoundingClientRect();"
                "const oledLive = oled?.getAttribute('aria-live') || '';"
                "return { nKeys, rBtn, exitTxt, oledLive, oledVis: !!oledRect && oledRect.width > 60 && oledRect.right <= window.innerWidth + 1, sw: document.documentElement.scrollWidth, iw: window.innerWidth };"
            )
            self.assertEqual(mp_stage["nKeys"], 37, mp_stage)
            self.assertEqual(mp_stage["rBtn"], "3-Oct Cozy", mp_stage)
            self.assertEqual(mp_stage["exitTxt"], "Exit Stage", mp_stage)
            self.assertEqual(mp_stage["oledLive"], "polite", mp_stage)
            self.assertTrue(mp_stage["oledVis"], mp_stage)
            self.assertLessEqual(mp_stage["sw"], mp_stage["iw"], mp_stage)
            c.eval_js("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));")
            c.wait_until(
                lambda: c.eval_js("return !document.body.classList.contains('vpstage') && !document.querySelector('#vp_stage_layer');"),
                timeout=5.0,
                desc="mobile piano stage clean escape",
            )

            # Verify Mobile MilkDrop Fullscreen HUD (#fs_hud), hidden #phonebar, and #menu z-index above #wall
            c.eval_js("document.querySelectorAll('#phonebar button')[2].click();")
            c.wait_until(
                lambda: c.eval_js(
                    "return document.body.classList.contains('fill') && !!document.querySelector('#fs_hud.on');"
                ),
                timeout=10.0,
                desc="mobile fill fullscreen + #fs_hud",
            )
            fs_check = c.eval_js(
                "const pillCnt = document.querySelectorAll('#fs_hud .fsh_bot button').length;"
                "document.querySelector('#fs_menu').click();"
                "const m = document.querySelector('#menu');"
                "const mr = m.getBoundingClientRect();"
                "const pb = document.querySelector('#phonebar');"
                "const pbDisp = getComputedStyle(pb).display;"
                "const wallZ = Number(getComputedStyle(document.querySelector('#wall')).zIndex) || 0;"
                "const menuZ = Number(getComputedStyle(m).zIndex) || 0;"
                "const menuDisp = getComputedStyle(m).display;"
                "m.querySelector('.mx')?.click();"
                "document.querySelector('#fs_exit').click();"
                "return { pillCnt, wallZ, menuZ, menuDisp, pbDisp, sw: document.documentElement.scrollWidth, iw: window.innerWidth, mrL: Math.round(mr.left), mrR: Math.round(mr.right) };"
            )
            self.assertEqual(fs_check["pillCnt"], 5, fs_check)
            self.assertEqual(fs_check["pbDisp"], "none", fs_check)
            self.assertEqual(fs_check["menuDisp"], "block", fs_check)
            self.assertGreater(fs_check["menuZ"], fs_check["wallZ"], fs_check)
            self.assertGreaterEqual(fs_check["mrL"], 0, fs_check)
            self.assertLessEqual(fs_check["mrR"], fs_check["iw"] + 1, fs_check)
            self.assertLessEqual(fs_check["sw"], fs_check["iw"], fs_check)
            c.wait_until(
                lambda: c.eval_js("return !document.body.classList.contains('fill');"),
                timeout=5.0,
                desc="mobile exit fill restores #phonebar",
            )

            # Verify Mobile Demo Showcase Ride HUD clears modal Close row on Act 3 and top-docks on Piano Stage at 390x844
            c.page_js("window.__mobRide = null; (async () => { await demoRideStart({ autoplay:false, act:3 }); window.__mobRide = true; })().catch(e => { window.__mobRide = String(e); });")
            c.wait_until(
                lambda: c.eval_js("return window.__mobRide === true && !!document.querySelector('#mgs_wrap') && !!document.querySelector('#cl') && !!document.querySelector('#ride_hud');"),
                timeout=8.0,
                desc="mobile Demo Ride Act 3 MUGEN Studio open",
            )
            mob_mugen = c.eval_js(
                "document.querySelector('#cl').scrollIntoView({ block: 'nearest' });"
                "const hr = document.querySelector('#ride_hud').getBoundingClientRect();"
                "const dr = document.querySelector('#setup .dlg').getBoundingClientRect();"
                "const cr = document.querySelector('#cl').getBoundingClientRect();"
                "return { sw: document.documentElement.scrollWidth, iw: window.innerWidth, dlgB: Math.round(dr.bottom), clB: Math.round(cr.bottom), hudT: Math.round(hr.top) };"
            )
            self.assertLessEqual(mob_mugen["sw"], mob_mugen["iw"], mob_mugen)
            self.assertLessEqual(mob_mugen["dlgB"], mob_mugen["hudT"] + 2, mob_mugen)
            self.assertLessEqual(mob_mugen["clB"], mob_mugen["hudT"] + 2, mob_mugen)

            c.page_js("window.__mobRide = null; (async () => { await demoRideGo(9); window.__mobRide = true; })().catch(e => { window.__mobRide = String(e); });")
            c.wait_until(
                lambda: c.eval_js("return window.__mobRide === true && document.body.classList.contains('vpstage') && !!document.querySelector('#vp_stage_layer .vp_st_bar') && !!document.querySelector('#ride_hud') && !!document.querySelector('#vp_st_keys');"),
                timeout=8.0,
                desc="mobile Demo Ride Piano Stage open",
            )
            mob_ride = c.eval_js(
                "const br = document.querySelector('#vp_stage_layer .vp_st_bar').getBoundingClientRect();"
                "const hr = document.querySelector('#ride_hud').getBoundingClientRect();"
                "const kr = document.querySelector('#vp_st_keys').getBoundingClientRect();"
                "return { sw: document.documentElement.scrollWidth, iw: window.innerWidth, barB: Math.round(br.bottom), hL: Math.round(hr.left), hR: Math.round(hr.right), hT: Math.round(hr.top), hB: Math.round(hr.bottom), kT: Math.round(kr.top), badge: document.querySelector('#rh_badge')?.textContent || '', exitTxt: document.querySelector('#vp_st_exit')?.textContent || '' };"
            )
            self.assertLessEqual(mob_ride["sw"], mob_ride["iw"], mob_ride)
            self.assertGreaterEqual(mob_ride["hL"], 0, mob_ride)
            self.assertLessEqual(mob_ride["hR"], mob_ride["iw"] + 1, mob_ride)
            self.assertGreaterEqual(mob_ride["hT"], mob_ride["barB"] - 2, mob_ride)
            self.assertLessEqual(mob_ride["hB"], mob_ride["kT"] + 2, mob_ride)
            self.assertEqual(mob_ride["exitTxt"], "Exit Stage", mob_ride)
            self.assertIn("ACT 10/12", mob_ride["badge"])
            c.eval_js("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));")
            c.wait_until(
                lambda: c.page_js("return !DEMO_RIDE_STATE.active && !document.querySelector('#ride_hud') && !document.body.classList.contains('vpstage');"),
                timeout=5.0,
                desc="mobile Demo Ride clean Escape exit",
            )
        finally:
            try:
                c.page_js("if(typeof demoRideStop==='function' && typeof DEMO_RIDE_STATE==='object' && DEMO_RIDE_STATE.active) demoRideStop(true);")
                c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
            except Exception:
                pass


            for rm in (party_room, mic_room):
                self._http(
                    "POST",
                    f"/api/room/{rm['code']}/close",
                    body=json.dumps({"k": rm["key"]}).encode("utf-8"),
                    headers=hdr,
                )

    def test_sing_stage_groove_free_and_friend_voting_e2e(self):
        c = self.client
        c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
        c.navigate("about:blank")
        c.navigate(f"http://127.0.0.1:{self.srv_port}/")
        c.wait_until(
            lambda: c.eval_js("return typeof setSingStage === 'function' && typeof singVoteOpen === 'function' && !!document.querySelector('#main');"),
            timeout=15.0,
            desc="desktop player load for Sing Stage E2E",
        )
        main_handle = c.cmd("WebDriver:GetWindowHandle")["value"]
        mic_handle = None
        try:
            c.eval_js("window.__bbErrors = []; window.addEventListener('error', e => window.__bbErrors.push(e.message)); window.addEventListener('unhandledrejection', e => window.__bbErrors.push(String(e.reason || 'rejection'))); document.querySelector('#cl')?.click();")
            c.page_js("""
                (async () => {
                  await mugenUseDemo('neon_rooftop');
                  setSingStage(true);
                  singFreeFeed(sng, performance.now()/1000 - 0.1, 440, 0.96);
                  singDraw(performance.now()/1000);
                })();
            """)
            c.wait_until(
                lambda: c.eval_js(
                    "const cv = document.querySelector('#sngovc');"
                    "if(!document.body.classList.contains('sngstage') || !document.body.classList.contains('mgbg') || !cv || !cv.width) return false;"
                    "const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;"
                    "let nz = 0; for(let i = 3; i < d.length; i += 64) if(d[i] > 10) nz++;"
                    "return nz > 25 && !!document.querySelector('#sng_st_bar');"
                ),
                timeout=12.0,
                desc="Sing Stage over Neon Rooftop non-blank canvas render",
            )
            time.sleep(0.25)
            shot_cj = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/sing_stage_performers.png").write_bytes(base64.b64decode(shot_cj["value"]))
            st_info = c.page_js("""
                return {
                  free: sng.free,
                  style: singStyle(),
                  note: sng.freeNote,
                  barBtns: document.querySelectorAll('#sng_st_bar button').length,
                  drvTxt: document.querySelector('#sst_drv')?.textContent || '',
                  bgTxt: document.querySelector('#sst_bg')?.textContent || '',
                  fullTxt: document.querySelector('#s_sngstage')?.textContent || ''
                };
            """)
            self.assertEqual(st_info["fullTxt"], "FULL", st_info)
            self.assertTrue(st_info["free"], st_info)
            self.assertEqual(st_info["style"], "stage", st_info)
            self.assertEqual(st_info["note"], "A4", st_info)
            self.assertGreaterEqual(st_info["barBtns"], 9, st_info)
            self.assertIn("ENCORE", st_info["drvTxt"], st_info)
            self.assertEqual(st_info["bgTxt"], "BG: STAGE", st_info)

            # Cycle MUGEN backdrop -> Sunset Pier -> MilkDrop right from Sing Stage bar
            c.eval_js("document.querySelector('#sst_nextbg').click();")
            c.wait_until(
                lambda: c.page_js("return !!mgb.on && mgb.demoId === 'sunset_pier';"),
                timeout=8.0,
                desc="Sing Stage next-backdrop cycles to Sunset Pier",
            )
            c.eval_js("document.querySelector('#sst_nextbg').click();")
            c.wait_until(
                lambda: c.page_js("return !mgb.on && !document.body.classList.contains('mgbg') && document.body.classList.contains('sngstage') && document.querySelector('#sst_bg')?.textContent === 'BG: MILKDROP';"),
                timeout=8.0,
                desc="Sing Stage swaps live onto MilkDrop backdrop",
            )

            # Host opens Friend Vote (defaults: You, Alex, Sam, Jordan) + Phone casts vote via #mic= tab -> Host reveals winner
            c.page_js("window.__voteRoom = null; singVoteOpen().then(() => { window.__voteRoom = { code: sng.room.code, key: sng.room.key }; });")
            vroom = c.wait_until(lambda: c.eval_js("return window.__voteRoom && document.querySelector('#sng_vote_box.show') ? window.__voteRoom : null;"), timeout=10.0, desc="host Sing Vote box open")
            mic_handle = c.cmd("WebDriver:NewWindow", {"type": "tab"})["handle"]
            c.cmd("WebDriver:SwitchToWindow", {"handle": mic_handle})
            c.navigate(f"http://127.0.0.1:{self.srv_port}/#mic={vroom['code']}")
            c.wait_until(
                lambda: c.eval_js("return !!window.micState && typeof window.micState.id === 'string';"),
                timeout=10.0,
                desc="mic phone join for vote",
            )
            c.eval_js("window.micState.pollVote();")
            c.wait_until(
                lambda: c.eval_js("return !document.querySelector('#mp_vote')?.hidden && document.querySelectorAll('.mp_vbtn').length === 4;"),
                timeout=8.0,
                desc="mic phone vote choices shown",
            )
            v_labels = c.eval_js("return [...document.querySelectorAll('.mp_vbtn')].map(b => b.textContent.trim());")
            self.assertIn("Alex", v_labels)
            self.assertIn("Sam", v_labels)
            self.assertIn("Jordan", v_labels)
            c.eval_js("document.querySelectorAll('.mp_vbtn')[1].click();")
            c.wait_until(
                lambda: c.eval_js("return document.querySelectorAll('.mp_vbtn')[1].classList.contains('pick');"),
                timeout=6.0,
                desc="mic phone vote selected",
            )

            c.cmd("WebDriver:SwitchToWindow", {"handle": main_handle})
            c.wait_until(
                lambda: c.page_js("return sng.vote && sng.vote.counts[1] === 1;"),
                timeout=8.0,
                desc="host SSE tally updated from phone vote",
            )
            c.page_js("singVoteReveal();")
            c.wait_until(
                lambda: c.eval_js("return (document.querySelector('#sng_vote_box')?.textContent || '').includes('Winner: Alex');"),
                timeout=6.0,
                desc="host Crowd Favorite winner banner",
            )

            c.cmd("WebDriver:SwitchToWindow", {"handle": mic_handle})
            c.eval_js("window.micState.pollVote();")
            rev_txt = c.wait_until(
                lambda: c.eval_js("return document.querySelector('.mp_vrev')?.textContent || '';"),
                timeout=6.0,
                desc="mic phone Crowd Favorite reveal text",
            )
            self.assertIn("Alex", rev_txt)

            c.cmd("WebDriver:CloseWindow", {})
            mic_handle = None
            c.cmd("WebDriver:SwitchToWindow", {"handle": main_handle})
            c.page_js("singVoteClose(); setSingStage(false); singFreeStop(); if(mgb.on) bgUse('milk');")
            self.assertFalse(c.eval_js("return document.body.classList.contains('sngstage');"))
            self.assertEqual(c.eval_js("return window.__bbErrors || [];"), [])
        finally:
            try:
                if mic_handle:
                    c.cmd("WebDriver:SwitchToWindow", {"handle": mic_handle})
                    c.cmd("WebDriver:CloseWindow", {})
            except Exception:
                pass


            try:
                c.cmd("WebDriver:SwitchToWindow", {"handle": main_handle})
                c.page_js("if(typeof micRoomClose==='function' && sng.room) micRoomClose(); if(typeof setSingStage==='function') setSingStage(false); if(typeof mgb==='object' && mgb.on) bgUse('milk');")
            except Exception:
                pass



    def test_sing_stage_exit_desktop_and_mobile_e2e(self):
        c = self.client
        c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
        c.navigate("about:blank")
        c.navigate(f"http://127.0.0.1:{self.srv_port}/")
        c.wait_until(
            lambda: c.page_js("return typeof setSingStage === 'function' && !!document.querySelector('#main');"),
            timeout=15.0,
            desc="desktop boot for Sing Stage exit E2E",
        )
        try:
            c.eval_js("window.__bbErrors = []; window.addEventListener('error', e => window.__bbErrors.push(e.message)); window.addEventListener('unhandledrejection', e => window.__bbErrors.push(String(e.reason || 'rejection'))); document.querySelector('#cl')?.click();")
            # Enter with #sng closed (!vis.sng) and verify visible #sngov + clickable #sst_exit
            c.page_js("setSingStage(true);")
            desk = c.wait_until(
                lambda: c.eval_js(
                    "const ov = document.querySelector('#sngov'), ex = document.querySelector('#sst_exit');"
                    "if(!document.body.classList.contains('sngstage') || !ov || !ex) return null;"
                    "const cs = getComputedStyle(ov), r = ex.getBoundingClientRect();"
                    "return cs.display === 'block' && r.width > 50 ? { disp: cs.display, right: r.right, iw: innerWidth } : null;"
                ),
                timeout=6.0,
                desc="Sing Stage visible even with #sng window closed",
            )
            self.assertLessEqual(desk["right"], desk["iw"] + 1)

            # Exit via #sst_exit button
            c.eval_js("document.querySelector('#sst_exit').click();")
            self.assertFalse(c.eval_js("return document.body.classList.contains('sngstage') || document.querySelector('#sngov').classList.contains('on');"))

            # Re-enter and exit via Escape key
            c.page_js("setSingStage(true);")
            c.eval_js("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));")
            self.assertFalse(c.eval_js("return document.body.classList.contains('sngstage');"))

            # Re-enter and exit via top-level context menu item
            c.page_js("setSingStage(true); openMenu({ clientX: 24, clientY: 24, preventDefault(){} });")
            first_menu = c.eval_js("return document.querySelector('#menu .mi')?.textContent || '';")
            self.assertIn("Exit Sing Stage", first_menu)
            c.eval_js("document.querySelector('#menu .mi').click();")
            self.assertFalse(c.eval_js("return document.body.classList.contains('sngstage');"))
            self.assertEqual(c.eval_js("return window.__bbErrors || [];"), [])

            # Mobile 390x844 (?phone=1) checks sticky #sst_exit inside viewport
            c.cmd("WebDriver:SetWindowRect", {"width": 390, "height": 844})
            c.navigate("about:blank")
            c.navigate(f"http://127.0.0.1:{self.srv_port}/?phone=1")
            c.wait_until(
                lambda: c.page_js("return typeof setSingStage === 'function' && document.body.classList.contains('phone');"),
                timeout=15.0,
                desc="phone boot for Sing Stage exit",
            )
            c.page_js("document.querySelector('#cl')?.click(); setSingStage(true);")
            mob = c.wait_until(
                lambda: c.eval_js(
                    "const ex = document.querySelector('#sst_exit');"
                    "if(!document.body.classList.contains('sngstage') || !ex) return null;"
                    "const r = ex.getBoundingClientRect();"
                    "return r.width > 40 ? { left: r.left, right: r.right, top: r.top, height: r.height, iw: innerWidth } : null;"
                ),
                timeout=6.0,
                desc="mobile Sing Stage sticky EXIT STAGE button",
            )
            self.assertGreaterEqual(mob["left"], 0, mob)
            self.assertLessEqual(mob["right"], mob["iw"] + 1, mob)
            self.assertGreaterEqual(mob["height"], 28, mob)
            c.eval_js("document.querySelector('#sst_exit').click();")
            self.assertFalse(c.eval_js("return document.body.classList.contains('sngstage') || document.querySelector('#sngov').classList.contains('on');"))
        finally:
            try:
                c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
                c.page_js("if(typeof setSingStage==='function') setSingStage(false);")
            except Exception:
                pass



    def test_whoseline_piano_hoedown_and_phone_hat_e2e(self):
        c = self.client
        c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
        c.navigate("about:blank")
        c.navigate(f"http://127.0.0.1:{self.srv_port}/")
        c.wait_until(
            lambda: c.page_js("return typeof whoselineOpen === 'function' && !!document.querySelector('#main');"),
            timeout=15.0,
            desc="desktop boot for Whose Line E2E",
        )
        main_handle = c.cmd("WebDriver:GetWindowHandle")["value"]
        party_handle = None
        try:
            c.eval_js("window.__bbErrors = []; window.__xss = undefined; window.addEventListener('error', e => window.__bbErrors.push(e.message)); document.querySelector('#cl')?.click();")
            c.page_js("whoselineOpen('hoedown');")
            wl_init = c.wait_until(
                lambda: c.eval_js(
                    "return document.querySelector('#wl_wrap') && document.querySelectorAll('#wl_keys .vp_k').length === 37"
                    " ? { keys: document.querySelectorAll('#wl_keys .vp_k').length, autoOn: document.querySelector('[data-pm=\"auto\"]').classList.contains('on'), cast: [...document.querySelectorAll('.wl_chip')].map(x => x.textContent) }"
                    " : null;"
                ),
                timeout=8.0,
                desc="Whose Line Piano Hoedown modal + 37 keys",
            )
            self.assertEqual(wl_init["keys"], 37)
            self.assertTrue(wl_init["autoOn"])
            self.assertTrue(any("Alex" in s for s in wl_init["cast"]))

            # Switch through One-Finger Hero (beat-perfect 8+1 bar check) -> Real Piano -> Auto-Play LED animation -> Finale -> Award Pts
            hero_info = c.eval_js(
                "document.querySelector('[data-pm=\"hero\"]').click();"
                "const bars = [];"
                "for(let i = 0; i < 9; i++){ document.querySelector('#wl_smash').click(); bars.push(document.querySelector('#wl_bar_badge').textContent); }"
                "return { first8Ok: bars.slice(0, 8).every(b => b === 'Bar 1/8'), ninth: bars[8] };"
            )
            self.assertTrue(hero_info["first8Ok"], hero_info)
            self.assertEqual(hero_info["ninth"], "Bar 2/8", hero_info)
            c.eval_js("document.querySelector('[data-pm=\"real\"]').click();")
            self.assertEqual(c.eval_js("return document.querySelectorAll('#wl_keys .vp_k.target').length;"), 3)
            c.eval_js("document.querySelector('#wl_next_singer').click();")
            self.assertEqual(c.eval_js("return document.querySelector('#wl_bar_badge')?.textContent;"), "Bar 1/8")
            c.eval_js("document.querySelector('[data-pm=\"auto\"]').click(); document.querySelector('#wl_play_hoedown').click();")
            c.wait_until(
                lambda: c.eval_js(
                    "const pips = [...document.querySelectorAll('#wl_beats i')];"
                    "const idx = pips.findIndex(p => p.classList.contains('on'));"
                    "return idx >= 1 ? idx : null;"
                ),
                timeout=4.0,
                desc="Hoedown auto-play beat LEDs animating",
            )
            bpm_info = c.eval_js(
                "const b = document.querySelector('#wl_bpm');"
                "b.value = '176';"
                "b.dispatchEvent(new Event('input', { bubbles: true }));"
                "document.querySelector('#wl_bpm_up')?.click();"
                "const afterUp = document.querySelector('#wl_bpm')?.value;"
                "document.querySelector('#wl_bpm_dn')?.click();"
                "return { bpmV: document.querySelector('#wl_bpm')?.value, afterUp, noOldSlider: !document.querySelector('#wl_bpm_v'), playing: document.querySelector('#wl_play_hoedown')?.classList.contains('on') };"
            )
            self.assertEqual(bpm_info["bpmV"], "176", bpm_info)
            self.assertEqual(bpm_info["afterUp"], "181", bpm_info)
            self.assertTrue(bpm_info["noOldSlider"], bpm_info)
            self.assertTrue(bpm_info["playing"], bpm_info)
            c.wait_until(
                lambda: c.eval_js("return document.querySelector('#wl_bar_badge')?.textContent === 'Bar 2/8';"),
                timeout=4.0,
                desc="Hoedown auto-play advances cleanly to Bar 2/8",
            )
            c.eval_js("document.querySelector('#wl_finale').click();")
            c.eval_js("document.querySelectorAll('.wl_chip')[1].click(); document.querySelector('#wl_pts_1k').click();")
            self.assertIn("2,000", c.eval_js("return document.querySelectorAll('.wl_chip')[1].textContent;"))

            # Verify News, Questions Only & Party Quirks/SFX tabs
            c.eval_js("document.querySelector('[data-wltab=\"news\"]').click(); document.querySelector('#wl_news_roll').click();")
            self.assertEqual(c.eval_js("return document.querySelectorAll('#wl_news_grid .wl_card').length;"), 4)
            c.eval_js("document.querySelector('[data-wltab=\"questions\"]').click(); document.querySelector('#wl_q_foul').click();")
            self.assertEqual(c.eval_js("return document.querySelector('#wl_q_str').textContent;"), "1")
            c.eval_js("document.querySelector('[data-wltab=\"quirks\"]').click(); document.querySelector('[data-sfx=\"sad\"]').click();")
            self.assertIn("Wah-wah", c.eval_js("return document.querySelector('#wl_msg').textContent;"))

            # Switch to Scenes From a Hat, host Phone QR+PIN, connect #party= tab, send 2 Audience Hat suggestions (incl. XSS)
            c.eval_js("document.querySelector('[data-wltab=\"hat\"]').click(); document.querySelector('#wl_host').click();")
            room = c.wait_until(
                lambda: c.page_js("return !document.querySelector('#pg_box').hidden && partyHost.room ? { code: partyHost.room.code, pin: partyHost.room.pin } : null;"),
                timeout=8.0,
                desc="Whose Line phone room open",
            )
            party_handle = c.cmd("WebDriver:NewWindow", {"type": "tab"})["handle"]
            c.cmd("WebDriver:SwitchToWindow", {"handle": party_handle})
            c.navigate(f"http://127.0.0.1:{self.srv_port}/#party={room['code']}")
            c.wait_until(
                lambda: c.eval_js("return !!document.querySelector('#pp_pin');"),
                timeout=8.0,
                desc="party guest join page",
            )
            c.eval_js(
                "document.querySelector('#pp_name').value = 'PhonePal';"
                f"document.querySelector('#pp_pin').value = {json.dumps(room['pin'])};"
                "document.querySelector('#pp_join').click();"
            )
            c.wait_until(
                lambda: c.eval_js("return !!window.partyState && !!window.partyState.id && !document.querySelector('#pp_guess_wrap').hidden;"),
                timeout=8.0,
                desc="party guest joined whoseline room",
            )
            c.eval_js("document.querySelector('#pp_guess').value = 'Cats vs the Toaster'; document.querySelector('#pp_send').click();")
            c.wait_until(lambda: c.eval_js("return document.querySelector('#pp_guess').value === '' && !document.querySelector('#pp_send').disabled;"), timeout=5.0, desc="whoseline first suggestion sent without lock")
            c.eval_js("document.querySelector('#pp_guess').value = '<img src=x onerror=window.__xss=1>Midnight Sock Heist'; document.querySelector('#pp_send').click();")
            c.wait_until(lambda: c.eval_js("return document.querySelector('#pp_guess').value === '';"), timeout=5.0, desc="whoseline second suggestion sent")

            c.cmd("WebDriver:SwitchToWindow", {"handle": main_handle})
            c.wait_until(
                lambda: c.eval_js("return document.querySelector('#wl_hat_cnt')?.textContent === '2';"),
                timeout=8.0,
                desc="host Hat Queue received both phone suggestions",
            )
            c.eval_js("document.querySelector('#wl_hat_q button').click();")
            hat_txt = c.eval_js("return document.querySelector('#wl_hat_txt').textContent;")
            self.assertEqual(hat_txt, "<img src=x onerror=window.__xss=1>Midnight Sock Heist")
            self.assertIsNone(c.eval_js("return window.__xss;"))

            c.cmd("WebDriver:SwitchToWindow", {"handle": party_handle})
            c.cmd("WebDriver:CloseWindow", {})
            party_handle = None
            c.cmd("WebDriver:SwitchToWindow", {"handle": main_handle})
            c.eval_js("document.querySelector('#cl').click();")
            self.assertIsNone(c.page_js("return bonusModalCleanup;"))

            # Verify Whose Line -> Full Piano Stage handoff, patch carry-over, live OLED + Spacebar sustain + amber .sus key, and leak-free Escape exit
            c.page_js("whoselineOpen('hoedown');")
            c.wait_until(lambda: c.eval_js("return !!document.querySelector('#wl_fullpiano') && !!document.querySelector('#wl_patch');"), timeout=5.0, desc="wl_fullpiano button")
            c.eval_js("const p = document.querySelector('#wl_patch'); p.value = '3'; p.dispatchEvent(new Event('change')); document.querySelector('#wl_fullpiano').click();")
            c.wait_until(
                lambda: c.eval_js("return document.body.classList.contains('vpstage') && !!document.querySelector('#vp_st_oled');"),
                timeout=8.0,
                desc="Full Piano Stage from Hoedown",
            )
            st_check = c.eval_js(
                "const initKeys = document.querySelectorAll('#vp_st_keys .vp_k').length;"
                "const patchVal = document.querySelector('#vp_st_patch')?.value || '';"
                "document.querySelector('#vp_st_range')?.click();"
                "const cozyKeys = document.querySelectorAll('#vp_st_keys .vp_k').length;"
                "document.querySelector('#vp_st_range')?.click();"
                "const restoredKeys = document.querySelectorAll('#vp_st_keys .vp_k').length;"
                "document.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true }));"
                "document.dispatchEvent(new KeyboardEvent('keydown', { key: 't', code: 'KeyT', bubbles: true }));"
                "document.dispatchEvent(new KeyboardEvent('keyup', { key: 't', code: 'KeyT', bubbles: true }));"
                "const susTxt = document.querySelector('#vp_st_sus')?.textContent || '';"
                "const oledTxt = document.querySelector('#vp_st_oled')?.textContent || '';"
                "const hasAmber = !!document.querySelector('#vp_st_keys .vp_k[data-m=\"60\"].sus');"
                "const hasControls = !!document.querySelector('#vp_st_patch') && !!document.querySelector('#vp_st_range');"
                "document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));"
                "return { initKeys, patchVal, cozyKeys, restoredKeys, susTxt, oledTxt, hasAmber, hasControls };"
            )
            self.assertEqual(st_check["initKeys"], 61, st_check)
            self.assertEqual(st_check["patchVal"], "3", st_check)
            self.assertEqual(st_check["cozyKeys"], 37, st_check)
            self.assertEqual(st_check["restoredKeys"], 61, st_check)
            self.assertIn("HOLD", st_check["susTxt"], st_check)
            self.assertIn("C4", st_check["oledTxt"], st_check)
            self.assertTrue(st_check["hasAmber"], st_check)
            self.assertTrue(st_check["hasControls"], st_check)
            post_exit = c.page_js("return { stage: vpSt.stage, sustain: midiPl.sustain, held: midiPl.held.size, bound: vpKeysBound };")
            self.assertFalse(post_exit["stage"], post_exit)
            self.assertFalse(post_exit["sustain"], post_exit)
            self.assertEqual(post_exit["held"], 0, post_exit)
            self.assertFalse(post_exit["bound"], post_exit)
            self.assertEqual(c.eval_js("return window.__bbErrors || [];"), [])
        finally:
            try:
                if party_handle:
                    c.cmd("WebDriver:SwitchToWindow", {"handle": party_handle})
                    c.cmd("WebDriver:CloseWindow", {})
            except Exception:
                pass


            try:
                c.cmd("WebDriver:SwitchToWindow", {"handle": main_handle})
                c.page_js("if(typeof resetBonusCleanup==='function') resetBonusCleanup(null); document.querySelector('#cl')?.click();")
            except Exception:
                pass



    def test_laura_hall_discord_jeopardy_eggs_and_htp_mobile_e2e(self):
        c = self.client
        c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
        c.navigate("about:blank")
        c.navigate(f"http://127.0.0.1:{self.srv_port}/")
        c.wait_until(
            lambda: c.page_js("return typeof whoselineOpen === 'function' && typeof jeopardyOpen === 'function' && typeof discordPartyOpen === 'function';"),
            timeout=15.0,
            desc="desktop boot for Hoedown/Discord/Jeopardy/HTP E2E",
        )
        main_handle = c.cmd("WebDriver:GetWindowHandle")["value"]
        party_handle = None
        try:
            c.eval_js("window.__bbErrors = []; window.addEventListener('error', e => window.__bbErrors.push(e.message)); window.addEventListener('unhandledrejection', e => window.__bbErrors.push(String(e.reason || 'rejection'))); document.querySelector('#cl')?.click();")

            # 1. Verify Laura Hall G Major Hoedown defaults + 4 stomp buttons + Discord Invite Box
            c.page_js("whoselineOpen('hoedown');")
            wl_g = c.wait_until(
                lambda: c.eval_js(
                    "if(!document.querySelector('#wl_key')) return null;"
                    "return { keyTxt: document.querySelector('#wl_key').selectedOptions[0]?.textContent || '', chord: document.querySelector('#wl_chord_badge')?.textContent || '', stomps: document.querySelectorAll('.wl_stomp_row button').length };"
                ),
                timeout=6.0,
                desc="G Major Laura Hall Hoedown defaults",
            )
            self.assertEqual(wl_g["keyTxt"], "G Maj", wl_g)
            self.assertEqual(wl_g["chord"], "G", wl_g)
            self.assertEqual(wl_g["stomps"], 4, wl_g)

            # Switch to Trivia, open Host Room -> check Discord invite bar + test Space / 1-4 hotkeys on #party=
            c.page_js("triviaOpen();")
            c.wait_until(lambda: c.eval_js("return !!document.querySelector('#tr_host');"), timeout=5.0, desc="trivia host btn")
            c.eval_js("document.querySelector('#tr_host').click();")
            room = c.wait_until(
                lambda: c.page_js("return !document.querySelector('#pg_box').hidden && partyHost.room ? { code: partyHost.room.code, pin: partyHost.room.pin, key: partyHost.room.key, inv: partyDiscordInviteText(partyHost.room, partyHost.room.game), hasBar: !!document.querySelector('#pg_copy_discord') && !!document.querySelector('#pg_discord_help') } : null;"),
                timeout=8.0,
                desc="trivia Discord host bar",
            )
            self.assertTrue(room["hasBar"], room)
            self.assertIn(room["pin"], room["inv"])
            self.assertNotIn(room["key"], room["inv"])

            party_handle = c.cmd("WebDriver:NewWindow", {"type": "tab"})["handle"]
            c.cmd("WebDriver:SwitchToWindow", {"handle": party_handle})
            c.navigate(f"http://127.0.0.1:{self.srv_port}/#party={room['code']}")
            c.wait_until(lambda: c.eval_js("return !!document.querySelector('#pp_pin');"), timeout=8.0, desc="party join tab")
            c.eval_js(f"document.querySelector('#pp_name').value='DiscPal'; document.querySelector('#pp_pin').value={json.dumps(room['pin'])}; document.querySelector('#pp_join').click();")
            c.wait_until(lambda: c.eval_js("return !!window.partyState && !!window.partyState.id && !document.querySelector('#pp_ctrl').hidden;"), timeout=8.0, desc="party guest joined trivia")
            self.assertIn("Space = Buzz", c.eval_js("return document.querySelector('#pp_keys_hint')?.textContent || '';"))
            self.assertIn("DAYTRIVIA", c.eval_js("return document.querySelector('#pp_who')?.textContent || '';"))
            # Desktop Space -> buzz, key '1' -> pick choice A
            c.eval_js("document.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true }));")
            c.wait_until(lambda: c.eval_js("return !!window.partyState.buzzed;"), timeout=6.0, desc="Space hotkey buzz")
            c.eval_js("document.dispatchEvent(new KeyboardEvent('keydown', { key: '1', code: 'Digit1', bubbles: true }));")
            c.wait_until(lambda: c.eval_js("return !!window.partyState.answered && window.partyState.lastChoice === 0;"), timeout=6.0, desc="1 hotkey choice")
            c.cmd("WebDriver:CloseWindow", {})
            party_handle = None
            c.cmd("WebDriver:SwitchToWindow", {"handle": main_handle})
            c.eval_js("document.querySelector('#cl')?.click();")

            # 2. Optional Jeopardy Easter Eggs + clean backdrop teardown on close (tests both cyber + glow cleanup & pre-existing preservation)
            c.page_js("localStorage.removeItem('ra_jp_eggs'); jeopardyOpen('deep');")
            jp_off = c.wait_until(lambda: c.eval_js("return document.querySelector('#jp_eggs') ? { cls: document.querySelector('#jp_eggs').className, hidden: document.querySelector('#jp_egg_fx').hidden } : null;"), timeout=6.0, desc="jeopardy eggs OFF initially")
            self.assertNotIn("on", jp_off["cls"])
            self.assertTrue(jp_off["hidden"])
            c.eval_js("document.querySelector('#jp_eggs').click();")
            # Fire Telecom ($200 -> 2600 Hz Payphone cyber egg) + Final Jeopardy + Final Win (The Glow egg)
            c.page_js("document.querySelectorAll('#jp_grid button')[0].click();")
            c.wait_until(lambda: c.eval_js("return !document.querySelector('#jp_stage').hidden;"), timeout=5.0, desc="jeopardy first tile opened")
            c.page_js("document.querySelectorAll('#jp_choices button')[2].click();")
            c.wait_until(lambda: c.page_js("return document.body.classList.contains('cyber') && !document.querySelector('#jp_egg_fx').hidden;"), timeout=5.0, desc="jeopardy clue fired cyber egg")
            c.eval_js("document.querySelector('#jp_final').click();")
            c.wait_until(lambda: c.eval_js("return (document.querySelector('#jp_egg_fx')?.textContent || '').includes('WOPR NORAD');"), timeout=5.0, desc="final start WOPR egg")
            c.page_js("document.querySelectorAll('#jp_choices button').forEach((b, i) => { if(b.textContent.includes('fingerd') || b.textContent.includes('24-bit') || b.textContent.includes('bounds check')) b.click(); });")
            c.wait_until(lambda: c.eval_js("return document.body.classList.contains('glow-on') || !document.querySelector('#jp_egg_fx').hidden;"), timeout=5.0, desc="final submit egg fired")
            c.eval_js("document.querySelector('#cl').click();")
            self.assertFalse(c.eval_js("return document.body.classList.contains('cyber') || document.body.classList.contains('glow-on');"))

            # Verify pre-existing cyber + glow stays ON after Jeopardy closes
            c.page_js("cyberOn(); glowSet(true); jeopardyOpen('deep');")
            c.wait_until(lambda: c.eval_js("return !!document.querySelector('#jp_eggs');"), timeout=5.0, desc="jeopardy reopen")
            c.eval_js("document.querySelector('#cl').click();")
            self.assertTrue(c.eval_js("return document.body.classList.contains('cyber') && document.body.classList.contains('glow-on');"))
            c.page_js("glowSet(false); cyberOff(); localStorage.removeItem('ra_jp_eggs');")

            # 3. Hack the Planet mobile layout review (390x844)
            c.cmd("WebDriver:SetWindowRect", {"width": 390, "height": 844})
            c.navigate("about:blank")
            c.navigate(f"http://127.0.0.1:{self.srv_port}/?phone=1")
            c.wait_until(lambda: c.page_js("return typeof phreak === 'function' && document.body.classList.contains('phone');"), timeout=15.0, desc="phone boot for HTP")
            c.page_js("document.querySelector('#cl')?.click(); phreak('hacktheplanet'); cyberTrigger('cookie');")
            htp = c.wait_until(
                lambda: c.eval_js(
                    "const pb = document.querySelector('#phonebar'), h = document.querySelector('#htphud'), o = document.querySelector('#htp_out'), ch = document.querySelector('#htpchibi');"
                    "if(!pb || !h || !o || !ch || ch.style.display === 'none') return null;"
                    "const pr = pb.getBoundingClientRect(), hr = h.getBoundingClientRect(), or = o.getBoundingClientRect(), cr = ch.getBoundingClientRect();"
                    "return { pbBot: pr.bottom, hTop: hr.top, oLeft: or.left, oRight: or.right, oH: or.height, chW: cr.width, iw: innerWidth };"
                ),
                timeout=8.0,
                desc="HTP mobile HUD & chibi layout",
            )
            self.assertGreaterEqual(htp["hTop"], htp["pbBot"] - 1, htp)
            self.assertGreaterEqual(htp["oLeft"], 0, htp)
            self.assertLessEqual(htp["oRight"], htp["iw"] + 1, htp)
            self.assertGreaterEqual(htp["oH"], 26, htp)
            self.assertLessEqual(htp["chW"], 175, htp)
            # Also confirm HUD & Chibi stay above #wall in Fill mode on mobile
            c.page_js("setFill(true);")
            htp_fill = c.eval_js(
                "const hr = document.querySelector('#htphud')?.getBoundingClientRect();"
                "const cr = document.querySelector('#htpchibi')?.getBoundingClientRect();"
                "const hZ = Number(getComputedStyle(document.querySelector('#htphud')).zIndex) || 0;"
                "const wZ = Number(getComputedStyle(document.querySelector('#wall')).zIndex) || 0;"
                "return { hTop: hr?.top || 0, hZ, wZ, chW: cr?.width || 0 };"
            )
            self.assertGreater(htp_fill["hZ"], htp_fill["wZ"], htp_fill)
            self.assertGreaterEqual(htp_fill["hTop"], 50, htp_fill)
            self.assertGreater(htp_fill["chW"], 50, htp_fill)
            c.page_js("setFill(false);")
            c.eval_js("document.querySelector('#htp_out').click();")
            self.assertFalse(c.eval_js("return document.body.classList.contains('cyber') || !!document.querySelector('#htphud');"))
            self.assertEqual(c.eval_js("return window.__bbErrors || [];"), [])
        finally:
            try:
                if party_handle:
                    c.cmd("WebDriver:SwitchToWindow", {"handle": party_handle})
                    c.cmd("WebDriver:CloseWindow", {})
            except Exception:
                pass


            try:
                c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
                c.cmd("WebDriver:SwitchToWindow", {"handle": main_handle})
                c.page_js("if(typeof resetBonusCleanup==='function') resetBonusCleanup(null); if(typeof cyberOff==='function') cyberOff(); document.querySelector('#cl')?.click();")
            except Exception:
                pass



    def test_pass55_songless_real_audio_and_spoiler_shield_e2e(self):
        c = self.client
        c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
        c.navigate("about:blank")
        c.navigate(f"http://127.0.0.1:{self.srv_port}/")
        c.wait_until(
            lambda: c.page_js("return typeof songlessOpen === 'function' && typeof locAdd === 'function' && typeof isSpoilerMasked === 'function';"),
            timeout=15.0,
            desc="desktop boot for Pass 55 Songless E2E",
        )
        try:
            c.eval_js("window.__bbErrors = []; window.addEventListener('error', e => window.__bbErrors.push(e.message)); window.addEventListener('unhandledrejection', e => window.__bbErrors.push(String(e.reason || 'rejection'))); document.querySelector('#cl')?.click();")

            # 1. Local-audio primary: create real synthetic WAV File, load via locAdd, play prior local track, then open Songless
            c.page_js("""
                function makeWavFile(name, hz) {
                    const sr = 22050, dur = 1.6, n = Math.floor(sr * dur);
                    const buf = new ArrayBuffer(44 + n * 2);
                    const dv = new DataView(buf);
                    const ws = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
                    ws(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); ws(8, 'WAVEfmt ');
                    dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
                    dv.setUint32(24, sr, true); dv.setUint32(28, sr * 2, true);
                    dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); ws(36, 'data'); dv.setUint32(40, n * 2, true);
                    for (let i = 0; i < n; i++) dv.setInt16(44 + i * 2, Math.floor(Math.sin(2 * Math.PI * hz * i / sr) * 9000), true);
                    return new File([buf], name, { type: 'audio/wav' });
                }
                const f1 = makeWavFile('01 Neon Synthwave - Midnight Signal.wav', 440);
                locAdd([f1], false);
                locView();
                locPlay(0);
            """)
            c.wait_until(
                lambda: c.page_js("return document.querySelectorAll('#list .row').length === 1 && S.track && S.track.local === true;"),
                timeout=5.0,
                desc="local WAV track loaded and started before Songless",
            )
            c.page_js("localStorage.removeItem('ra_songless_src'); songlessOpen();")
            shielded = c.wait_until(
                lambda: c.eval_js(
                    "if(!document.querySelector('#sl_wrap')) return null;"
                    "return {"
                    "  masked: isSpoilerMasked(),"
                    "  bodyCls: document.body.classList.contains('sl-masked'),"
                    "  badge: document.querySelector('#sl_shield_badge')?.textContent || '',"
                    "  localOn: document.querySelector('#sl_p_local')?.classList.contains('on'),"
                    "  marq: marqueeText(),"
                    "  plstat: document.querySelector('#plstat')?.textContent || '',"
                    "  lyrstat: document.querySelector('#lyrstat')?.textContent || '',"
                    "  covTag: document.querySelector('#cover .cv_tag')?.textContent || '',"
                    "  title: document.title,"
                    "  curRows: document.querySelectorAll('#list .row.cur').length"
                    "};"
                ),
                timeout=6.0,
                desc="Songless local-primary shielded state",
            )
            self.assertTrue(shielded["masked"], shielded)
            self.assertTrue(shielded["bodyCls"], shielded)
            self.assertEqual(shielded["badge"], "SHIELD ON", shielded)
            self.assertTrue(shielded["localOn"], shielded)
            self.assertIn("MYSTERY TRACK", shielded["marq"], shielded)
            self.assertNotIn("Midnight Signal", shielded["marq"], shielded)
            self.assertEqual(shielded["plstat"], "DAYLESS SHIELD ACTIVE - TRACK HIDDEN", shielded)
            self.assertEqual(shielded["lyrstat"], "SHIELDED", shielded)
            self.assertEqual(shielded["covTag"], "MYSTERY TRACK", shielded)
            self.assertEqual(shielded["title"], "Dayless Mystery Round - DayAmp", shielded)
            self.assertEqual(shielded["curRows"], 0, shielded)
            self.assertTrue(c.eval_js("return document.querySelector('#list')?.classList.contains('sl-pl-hide') && getComputedStyle(document.querySelector('#list .row')).visibility === 'hidden';"))

            # Play local snippet -> remains shielded; Buzz stops audio & blocks 'j' shortcut leak
            c.page_js("document.querySelector('#sl_play').click();")
            c.wait_until(lambda: c.page_js("return S.track && S.track.local === true;"), timeout=5.0, desc="local snippet started")
            after_play = c.eval_js("return { marq: marqueeText(), title: document.title, cov: document.querySelector('#cover .cv_tag')?.textContent || '' };")
            self.assertNotIn("Midnight Signal", after_play["marq"])
            self.assertNotIn("Midnight Signal", after_play["title"])
            self.assertEqual(after_play["cov"], "MYSTERY TRACK")

            c.eval_js(
                "document.dispatchEvent(new KeyboardEvent('keydown', { key: 'j', code: 'KeyJ', bubbles: true }));"
                "document.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true }));"
            )
            buzz_msg = c.eval_js("return { msg: document.querySelector('#sl_msg')?.textContent || '', hText: document.querySelector('#setup .h')?.textContent || '' };")
            self.assertIn("BUZZED", buzz_msg["msg"], buzz_msg)
            self.assertEqual(buzz_msg["hText"], "Dayless Buzz-In Arena", buzz_msg)

            # Guess exact title -> win reveals #sl_reveal & lifts Spoiler Shield
            c.eval_js(
                "const inp = document.querySelector('#sl_in');"
                "inp.value = 'Midnight Signal';"
                "document.querySelector('#sl_submit').click();"
            )
            revealed = c.wait_until(
                lambda: c.eval_js(
                    "const rv = document.querySelector('#sl_reveal');"
                    "if(!rv || rv.hidden) return null;"
                    "return { masked: isSpoilerMasked(), badge: document.querySelector('#sl_shield_badge')?.textContent || '', ttl: document.querySelector('.sl_rev_title')?.textContent || '', docTitle: document.title, marq: marqueeText(), listHid: document.querySelector('#list')?.classList.contains('sl-pl-hide'), badgePos: getComputedStyle(document.querySelector('.sl_rev_badge')).position, badgeBot: document.querySelector('.sl_rev_badge').getBoundingClientRect().bottom, ttlTop: document.querySelector('.sl_rev_title').getBoundingClientRect().top };"
                ),
                timeout=5.0,
                desc="Songless win reveal",
            )
            self.assertFalse(revealed["masked"], revealed)
            self.assertEqual(revealed["badge"], "REVEALED", revealed)
            self.assertIn("Midnight Signal", revealed["ttl"], revealed)
            self.assertIn("Midnight Signal", revealed["docTitle"], revealed)
            self.assertIn("midnight signal", revealed["marq"].lower(), revealed)
            self.assertFalse(revealed["listHid"], revealed)
            self.assertEqual(revealed["badgePos"], "static", revealed)
            self.assertGreaterEqual(revealed["ttlTop"], revealed["badgeBot"] - 1, revealed)
            self.assertTrue(c.eval_js("return document.querySelector('#sl_play').disabled && document.querySelector('#sl_next').classList.contains('on');"))

            # Next song re-arms shield; closing via header X (#dlgx) also lifts shield & restores prior playback cleanly
            c.eval_js("document.querySelector('#sl_next').click();")
            c.wait_until(lambda: c.page_js("return isSpoilerMasked() === true && document.querySelector('#sl_reveal').hidden === true;"), timeout=5.0, desc="Next Song re-shields")
            c.eval_js("document.querySelector('#dlgx').click();")
            self.assertFalse(c.page_js("return isSpoilerMasked();"))

            # 2. Spotify-primary: mock Spotify playlists, ChronoTuner, Genre Atlas & XSS-safe reveal rendering
            c.page_js("""
                window.__p55SavedApi = api;
                window.__p55SavedTuner = tunerPick;
                window.__p55SavedAtlas = genreTracks;
                window.__p55Calls = [];
                tok = { access_token: 'mock_e2e', expires_at: Date.now() + 3600000 };
                S.deviceId = 'e2e-dev';
                api = async (p, opt = {}) => {
                    window.__p55Calls.push({ p, m: opt.method || 'GET', body: opt.body });
                    if (p === '/me/playlists?limit=50') return { items: [{ id: 'pl99', name: '<img src=x onerror=alert(1)> Playlist', tracks: { total: 1 } }] };
                    if (p === '/me/tracks?limit=50') return { items: [{ track: { uri: 'spotify:track:AAAAAAAAAAAAAAAAAAAAAA', id: 'AAAAAAAAAAAAAAAAAAAAAA', name: 'Liked Mystery Song - 2015 Remaster', artists: [{ name: 'Mock Artist' }], album: { name: 'Mock LP', release_date: '1999', images: [] } } }] };
                    if (p === '/playlists/pl99/items?limit=50') return { items: [{ track: { uri: 'spotify:track:BBBBBBBBBBBBBBBBBBBBBB', id: 'BBBBBBBBBBBBBBBBBBBBBB', name: '<b>Playlist Jam</b>', artists: [{ name: 'DJ X' }], album: { name: 'Mix', release_date: '2003', images: [{ url: 'javascript:alert(1)' }] } } }] };
                    return null;
                };
                tunerPick = async (y) => [{ uri: 'spotify:track:CCCCCCCCCCCCCCCCCCCCCC', id: 'CCCCCCCCCCCCCCCCCCCCCC', name: 'Tuner Retro ' + y, artists: [{ name: 'Year Band' }], album: { name: 'Tuner LP', release_date: String(y), images: [] } }];
                genreTracks = async (g) => [{ uri: 'spotify:track:DDDDDDDDDDDDDDDDDDDDDD', id: 'DDDDDDDDDDDDDDDDDDDDDD', name: 'Atlas Anthem', artists: [{ name: g }], album: { name: 'Atlas LP', release_date: '2005', images: [] } }];
                localStorage.removeItem('ra_songless_src');
                songlessOpen();
            """)
            spot_st = c.wait_until(
                lambda: c.eval_js(
                    "if(!document.querySelector('#sl_pl_sel') || document.querySelectorAll('#sl_pl_sel option').length < 2) return null;"
                    "return { plOn: document.querySelector('#sl_p_playlist').classList.contains('on'), opts: document.querySelectorAll('#sl_pl_sel option').length, imgs: document.querySelectorAll('#sl_wrap img').length, masked: isSpoilerMasked() };"
                ),
                timeout=6.0,
                desc="Spotify playlist primary pool loaded",
            )
            self.assertTrue(spot_st["plOn"], spot_st)
            self.assertGreaterEqual(spot_st["opts"], 2, spot_st)
            self.assertEqual(spot_st["imgs"], 0, spot_st)
            self.assertTrue(spot_st["masked"], spot_st)

            # Switch to pl99 (XSS payload title + javascript: art) and reveal via Give Up -> verify safe literal DOM & 0 images
            c.eval_js("const ps = document.querySelector('#sl_pl_sel'); ps.value = 'pl99'; ps.dispatchEvent(new Event('change'));")
            c.wait_until(
                lambda: c.eval_js("return (document.querySelector('#sl_msg')?.textContent || '').includes('<img src=x onerror=alert(1)> Playlist');"),
                timeout=5.0,
                desc="pl99 XSS playlist loaded safely",
            )
            c.eval_js("document.querySelector('#sl_giveup').click();")
            xss_rev = c.wait_until(
                lambda: c.eval_js(
                    "const rv = document.querySelector('#sl_reveal');"
                    "if(!rv || rv.hidden) return null;"
                    "return { imgs: rv.querySelectorAll('img').length, bolds: rv.querySelectorAll('b').length, ttl: rv.querySelector('.sl_rev_title')?.textContent || '' };"
                ),
                timeout=5.0,
                desc="pl99 reveal safe DOM",
            )
            self.assertEqual(xss_rev["imgs"], 0, xss_rev)
            self.assertEqual(xss_rev["bolds"], 0, xss_rev)
            self.assertEqual(xss_rev["ttl"], "<b>Playlist Jam</b>", xss_rev)

            # Switch to ChronoTuner, Genre Atlas, and Retro Synths cleanly
            c.eval_js("document.querySelector('#sl_p_tuner').click();")
            c.wait_until(lambda: c.eval_js("return document.querySelector('#sl_p_tuner').classList.contains('on') && !!document.querySelector('#sl_era_sel');"), timeout=5.0, desc="ChronoTuner pool active")
            c.eval_js("document.querySelector('#sl_p_atlas').click();")
            c.wait_until(lambda: c.eval_js("return document.querySelector('#sl_p_atlas').classList.contains('on') && !!document.querySelector('#sl_genre_sel');"), timeout=5.0, desc="Genre Atlas pool active")
            c.eval_js("document.querySelector('#sl_p_synth').click();")
            c.wait_until(lambda: c.eval_js("return document.querySelector('#sl_p_synth').classList.contains('on') && (document.querySelector('#sl_msg')?.textContent || '').includes('Synth round ready');"), timeout=5.0, desc="Retro Synths pool active")
            c.eval_js("document.querySelector('#cl').click();")
            self.assertFalse(c.page_js("return isSpoilerMasked();"))

            # 3. Mobile 390x844 layout check (zero horizontal overflow, 44px touch targets, phone copy, reveal card fit)
            c.cmd("WebDriver:SetWindowRect", {"width": 390, "height": 844})
            c.navigate("about:blank")
            c.navigate(f"http://127.0.0.1:{self.srv_port}/?phone=1")
            c.wait_until(lambda: c.page_js("return typeof songlessOpen === 'function' && document.body.classList.contains('phone');"), timeout=15.0, desc="phone boot for Songless mobile E2E")
            c.page_js("document.querySelector('#cl')?.click(); songlessOpen('synth');")
            mob = c.wait_until(
                lambda: c.eval_js(
                    "const w = document.querySelector('#sl_wrap'), dlg = document.querySelector('#setup .dlg'), b = document.querySelector('#sl_play'), inp = document.querySelector('#sl_in');"
                    "if(!w || !dlg || !b) return null;"
                    "return { sw: w.scrollWidth, cw: w.clientWidth, dlgRight: dlg.getBoundingClientRect().right, iw: innerWidth, btnH: b.getBoundingClientRect().height, ph: inp.placeholder, buzzTxt: document.querySelector('#sl_buzz').textContent, masked: isSpoilerMasked() };"
                ),
                timeout=6.0,
                desc="Songless mobile layout metrics",
            )
            self.assertLessEqual(mob["sw"], mob["cw"] + 2, mob)
            self.assertLessEqual(mob["dlgRight"], mob["iw"] + 2, mob)
            self.assertGreaterEqual(mob["btnH"], 44, mob)
            self.assertNotIn("couch buzzer", mob["ph"], mob)
            self.assertEqual(mob["buzzTxt"], "Buzz In", mob)
            self.assertTrue(mob["masked"], mob)
            c.eval_js("document.querySelector('#sl_giveup').click();")
            mob_rev = c.wait_until(
                lambda: c.eval_js("const rv = document.querySelector('#sl_reveal'); if(!rv || rv.hidden) return null; return { sw: document.querySelector('#sl_wrap').scrollWidth, cw: document.querySelector('#sl_wrap').clientWidth, rvH: rv.getBoundingClientRect().height };"),
                timeout=5.0,
                desc="Songless mobile reveal metrics",
            )
            self.assertLessEqual(mob_rev["sw"], mob_rev["cw"] + 2, mob_rev)
            self.assertGreater(mob_rev["rvH"], 40, mob_rev)
            c.eval_js("document.querySelector('#cl')?.click();")
            self.assertFalse(c.page_js("return isSpoilerMasked();"))
            self.assertEqual(c.eval_js("return window.__bbErrors || [];"), [])
        finally:
            try:
                c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
                c.page_js("if(typeof resetBonusCleanup==='function') resetBonusCleanup(null); if(typeof songlessSetShield==='function') songlessSetShield(false); if(typeof locOff==='function') locOff(); if(window.__p55SavedApi) api = window.__p55SavedApi; if(window.__p55SavedTuner) tunerPick = window.__p55SavedTuner; if(window.__p55SavedAtlas) genreTracks = window.__p55SavedAtlas; tok = null; S.track = null; S.playing = false; document.querySelector('#cl')?.click();")
            except Exception:
                pass



    def test_pass56_game_show_stage_mode_e2e(self):
        c = self.client
        try:
            c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 800})
            c.navigate("about:blank")
            c.navigate(f"http://127.0.0.1:{self.srv_port}/")
            c.wait_until(
                lambda: c.page_js(
                    "return typeof jeopardyOpen === 'function' && typeof triviaOpen === 'function' && typeof songlessOpen === 'function' && typeof whoselineOpen === 'function' && typeof partyStageSet === 'function';"
                ),
                timeout=15.0,
                desc="boot ready for Pass 56 Game Show Stage Mode E2E",
            )
            c.eval_js(
                "window.__bbErrors = [];"
                "window.addEventListener('error', e => window.__bbErrors.push(e.message));"
                "window.addEventListener('unhandledrejection', e => window.__bbErrors.push(String(e.reason)));"
                "document.querySelector('#cl')?.click();"
            )

            # 1. Jeopardy desktop stage toggle, board layout, clue/DD/Final spotlight, scrim, backdrop switch, Esc & F
            c.page_js("localStorage.removeItem('ra_pg_scrim'); jeopardyOpen('classic');")
            c.wait_until(lambda: c.eval_js("return !!document.querySelector('#jp_stage_btn');"), timeout=5.0, desc="Jeopardy modal open")
            c.eval_js("document.querySelector('#jp_stage_btn').click();")
            jp_stg = c.wait_until(
                lambda: c.eval_js(
                    "if(!document.body.classList.contains('pgstage') || !document.body.classList.contains('pgstage-jeopardy')) return null;"
                    "const w = document.querySelector('#jp_wrap'), dlg = document.querySelector('#setup .dlg'), bar = document.querySelector('#pg_stage_bar'), g = document.querySelector('#jp_grid'), sb = document.querySelector('#jp_stage_btn');"
                    "const cats = [...document.querySelectorAll('#jp_grid .jp_cat')], tiles = [...document.querySelectorAll('#jp_grid .jp_tile')];"
                    "const c0 = cats[0]?.getBoundingClientRect(), c5 = cats[5]?.getBoundingClientRect(), t0 = tiles[0]?.getBoundingClientRect(), t5 = tiles[5]?.getBoundingClientRect();"
                    "return { iw: innerWidth, ih: innerHeight, sw: w.scrollWidth, cw: w.clientWidth, dlgW: dlg.getBoundingClientRect().width, barH: bar.getBoundingClientRect().height, inGameStageDisp: getComputedStyle(sb).display, gridDisp: getComputedStyle(g).display, tiles: tiles.length, wallZ: getComputedStyle(document.querySelector('#wall')).zIndex, setupBg: getComputedStyle(document.querySelector('#setup')).backgroundColor, align0: c0 && t0 ? Math.abs(c0.left - t0.left) + Math.abs(c0.right - t0.right) : 99, align5: c5 && t5 ? Math.abs(c5.left - t5.left) + Math.abs(c5.right - t5.right) : 99 };"
                ),
                timeout=5.0,
                desc="Jeopardy desktop Stage Mode metrics",
            )
            self.assertEqual(jp_stg["iw"], 1280, jp_stg)
            self.assertEqual(jp_stg["ih"], 800, jp_stg)
            self.assertLessEqual(jp_stg["sw"], jp_stg["cw"] + 2, jp_stg)
            self.assertGreaterEqual(jp_stg["dlgW"], 1100, jp_stg)
            self.assertGreater(jp_stg["barH"], 20, jp_stg)
            self.assertEqual(jp_stg["inGameStageDisp"], "none", jp_stg)
            self.assertEqual(jp_stg["wallZ"], "55", jp_stg)
            self.assertEqual(jp_stg["gridDisp"], "grid", jp_stg)
            self.assertEqual(jp_stg["tiles"], 30, jp_stg)
            self.assertLessEqual(jp_stg["align0"], 1.5, jp_stg)
            self.assertLessEqual(jp_stg["align5"], 1.5, jp_stg)

            # Scrim cycle updates --pg-scrim background alpha and BG next switches backdrop
            c.eval_js("document.querySelector('#pg_st_scrim').click();")
            bg_deep = c.eval_js("return { btn: document.querySelector('#pg_st_scrim').textContent, bg: getComputedStyle(document.querySelector('#setup')).backgroundColor };")
            self.assertEqual(bg_deep["btn"], "Scrim: Deep", bg_deep)
            self.assertNotEqual(bg_deep["bg"], jp_stg["setupBg"], (jp_stg["setupBg"], bg_deep["bg"]))
            c.eval_js("document.querySelector('#pg_st_nextbg').click();")
            c.wait_until(
                lambda: c.eval_js("return (document.querySelector('#pg_st_bg')?.textContent || '').includes('Neon Rooftop');"),
                timeout=5.0,
                desc="Next BG switched stage backdrop to Neon Rooftop",
            )

            # New Board & Jeopardy -> Trivia handoff preserve Neon Rooftop in Stage Mode
            c.eval_js("document.querySelector('#jp_reset').click();")
            c.wait_until(
                lambda: c.eval_js("return document.body.classList.contains('pgstage-jeopardy') && !!document.querySelector('#jp_grid .jp_tile');"),
                timeout=5.0,
                desc="New Board stayed in Stage Mode",
            )
            self.assertIn("Neon Rooftop", c.eval_js("return document.querySelector('#pg_st_bg')?.textContent || '';"))
            self.assertTrue(c.page_js("return !!mgb.on;"))

            c.eval_js("document.querySelector('#jp_quick').click();")
            tr_stg = c.wait_until(
                lambda: c.eval_js(
                    "const w = document.querySelector('#tr_wrap'); if(!w || !document.body.classList.contains('pgstage-trivia')) return null;"
                    "return { sw: w.scrollWidth, cw: w.clientWidth, qDisp: getComputedStyle(document.querySelector('#tr_q')).display, opts: document.querySelectorAll('#tr_opts button').length, bgTxt: document.querySelector('#pg_st_bg')?.textContent || '' };"
                ),
                timeout=5.0,
                desc="Trivia preserved Stage Mode",
            )
            self.assertLessEqual(tr_stg["sw"], tr_stg["cw"] + 2, tr_stg)
            self.assertNotEqual(tr_stg["qDisp"], "none", tr_stg)
            self.assertEqual(tr_stg["opts"], 4, tr_stg)
            self.assertIn("Neon Rooftop", tr_stg["bgTxt"], tr_stg)
            self.assertTrue(c.page_js("return !!mgb.on;"))

            # Switch back to Daypardy, verify Clue -> Esc (Model A symmetrically restores Neon Rooftop & exits Stage keeping clue) -> F -> Final Daypardy
            c.eval_js("document.querySelector('#tr_jeop').click();")
            c.wait_until(lambda: c.eval_js("return document.body.classList.contains('pgstage-jeopardy') && !!document.querySelector('#jp_grid button');"), timeout=5.0, desc="Trivia -> Daypardy handoff")
            c.eval_js("document.querySelector('#jp_grid button').click();")
            c.wait_until(
                lambda: c.eval_js("return !document.querySelector('#jp_stage').hidden && ['clue','dd'].includes(document.querySelector('#jp_stage').dataset.phase);"),
                timeout=5.0,
                desc="Jeopardy clue opened in stage mode",
            )
            c.page_js("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));")
            after_esc = c.wait_until(
                lambda: c.page_js(
                    "if(document.body.classList.contains('pgstage') || mgb.on) return null;"
                    "return { pg: document.body.classList.contains('pgstage'), mgb: !!mgb.on, show: document.querySelector('#setup').classList.contains('show'), clueOpen: !document.querySelector('#jp_stage').hidden };"
                ),
                timeout=5.0,
                desc="Esc exits Stage Mode keeping clue and symmetrically restoring backdrop",
            )
            self.assertFalse(after_esc["pg"], after_esc)
            self.assertFalse(after_esc["mgb"], after_esc)
            self.assertTrue(after_esc["show"], after_esc)
            self.assertTrue(after_esc["clueOpen"], after_esc)
            # Esc in normal modal closes #setup and clears partyStage
            c.page_js("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));")
            c.wait_until(lambda: c.eval_js("return !document.querySelector('#setup').classList.contains('show') && !document.body.classList.contains('pgstage');"), timeout=5.0, desc="Normal-modal Esc closes cleanly")

            # Re-open Jeopardy Stage -> test Final Daypardy phase + Close button restore
            c.page_js("jeopardyOpen('classic', { stage: true }); document.querySelector('#jp_final').click();")
            fin_stg = c.wait_until(
                lambda: c.eval_js(
                    "const st = document.querySelector('#jp_stage'), w = document.querySelector('#jp_wrap');"
                    "if(!st || st.hidden || st.dataset.phase !== 'final') return null;"
                    "return { sw: w.scrollWidth, cw: w.clientWidth, choices: document.querySelectorAll('#jp_choices button').length };"
                ),
                timeout=5.0,
                desc="Final Daypardy desktop Stage Mode",
            )
            self.assertLessEqual(fin_stg["sw"], fin_stg["cw"] + 2, fin_stg)
            self.assertEqual(fin_stg["choices"], 4, fin_stg)
            c.eval_js("document.querySelector('#cl')?.click();")
            c.wait_until(lambda: c.page_js("return !document.body.classList.contains('pgstage') && !mgb.on;"), timeout=5.0, desc="#cl cleared body.pgstage and mgb.on")

            # 3. Songless Stage Mode + editable F guard + cheatOpen unmount close path
            c.page_js("songlessOpen('synth', { stage: true });")
            c.wait_until(
                lambda: c.eval_js("return document.body.classList.contains('pgstage-songless') && !!document.querySelector('#sl_in');"),
                timeout=5.0,
                desc="Songless Stage Mode open",
            )
            sl_metrics = c.eval_js(
                "const w = document.querySelector('#sl_wrap'), inp = document.querySelector('#sl_in');"
                "inp.focus();"
                "inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', bubbles: true, cancelable: true }));"
                "return { sw: w.scrollWidth, cw: w.clientWidth, stillStage: document.body.classList.contains('pgstage') };"
            )
            self.assertLessEqual(sl_metrics["sw"], sl_metrics["cw"] + 2, sl_metrics)
            self.assertTrue(sl_metrics["stillStage"], sl_metrics)
            c.eval_js("document.querySelector('#pg_st_close').click();")
            c.wait_until(lambda: c.eval_js("return !document.body.classList.contains('pgstage');"), timeout=5.0, desc="#pg_st_close cleared body.pgstage")

            # 4. Whose Line F guard across auto/hero/real Hoedown modes vs Shift+F, plus Hat tab plain F & cheatOpen unmount
            c.page_js("whoselineOpen('hoedown', { stage: true });")
            c.wait_until(
                lambda: c.eval_js("return document.body.classList.contains('pgstage-whoseline') && !!document.querySelector('[data-pm=\"real\"]');"),
                timeout=5.0,
                desc="Whose Line Stage Mode open",
            )
            self.assertEqual(c.eval_js("return getComputedStyle(document.querySelector('#wl_stage_btn')).display;"), "none")
            for pm in ("auto", "hero", "real"):
                c.eval_js(f"document.querySelector('[data-pm=\"{pm}\"]').click();")
                c.page_js("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', bubbles: true, cancelable: true }));")
                self.assertTrue(c.eval_js("return document.body.classList.contains('pgstage');"), pm)
                c.page_js("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'F', shiftKey: true, bubbles: true, cancelable: true }));")
                self.assertFalse(c.eval_js("return document.body.classList.contains('pgstage');"), pm)
                self.assertEqual(c.eval_js("return document.querySelector('#wl_stage_btn')?.textContent || '';"), "Stage Mode [Shift+F]", pm)
                c.page_js("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'F', shiftKey: true, bubbles: true, cancelable: true }));")
                self.assertTrue(c.eval_js("return document.body.classList.contains('pgstage');"), pm)
            c.page_js("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'j', bubbles: true, cancelable: true }));")
            self.assertTrue(c.eval_js("return !!document.querySelector('#wl_wrap') && document.body.classList.contains('pgstage');"))
            c.eval_js("document.querySelector('[data-wltab=\"hat\"]').click();")
            c.page_js("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', bubbles: true, cancelable: true }));")
            self.assertFalse(c.eval_js("return document.body.classList.contains('pgstage');"))
            self.assertEqual(c.eval_js("return document.querySelector('#wl_stage_btn')?.textContent || '';"), "Stage Mode [F]")
            c.page_js("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', bubbles: true, cancelable: true }));")
            self.assertTrue(c.eval_js("return document.body.classList.contains('pgstage');"))
            # cheatOpen() over active Stage Mode must cleanly clear body.pgstage + partyStage.mounted
            c.page_js("cheatOpen();")
            self.assertFalse(c.eval_js("return document.body.classList.contains('pgstage');"))
            self.assertFalse(c.page_js("return !!partyStage.mounted;"))
            c.eval_js("document.querySelector('#cl')?.click();")
            self.assertEqual(c.eval_js("return window.__bbErrors || [];"), [], "Zero JS/promise errors on desktop Phase 1-4")

            # 5. TRUE Mobile 390x844 phone viewport (enforced via userChrome.css): normal-modal + Stage Mode across all 4 games
            c.cmd("WebDriver:SetWindowRect", {"width": 390, "height": 844})
            c.navigate("about:blank")
            c.navigate(f"http://127.0.0.1:{self.srv_port}/?phone=1")
            c.wait_until(
                lambda: c.page_js("return typeof jeopardyOpen === 'function' && document.body.classList.contains('phone');"),
                timeout=15.0,
                desc="phone boot for Pass 56 true 390x844 mobile Stage Mode",
            )
            c.eval_js(
                "window.__bbErrors = [];"
                "window.addEventListener('error', e => window.__bbErrors.push(e.message));"
                "window.addEventListener('unhandledrejection', e => window.__bbErrors.push(String(e.reason)));"
                "document.querySelector('#cl')?.click();"
            )
            c.page_js("document.querySelector('#cl')?.click(); jeopardyOpen('classic');")
            mob_modal_jp = c.wait_until(
                lambda: c.eval_js(
                    "const w = document.querySelector('#jp_wrap'), t = document.querySelector('#jp_grid .jp_tile');"
                    "if(!w || !t) return null;"
                    "return { sw: w.scrollWidth, cw: w.clientWidth, docSw: document.documentElement.scrollWidth, iw: innerWidth, ih: innerHeight, view: w.dataset.jpView || '', tileBg: getComputedStyle(t).backgroundColor };"
                ),
                timeout=5.0,
                desc="Jeopardy normal-modal mobile 390x844 metrics",
            )
            self.assertEqual(mob_modal_jp["iw"], 390, mob_modal_jp)
            self.assertEqual(mob_modal_jp["ih"], 844, mob_modal_jp)
            self.assertLessEqual(mob_modal_jp["sw"], mob_modal_jp["cw"] + 2, mob_modal_jp)
            self.assertLessEqual(mob_modal_jp["docSw"], mob_modal_jp["iw"] + 2, mob_modal_jp)
            self.assertNotIn(mob_modal_jp["tileBg"], ("", "transparent", "rgba(0, 0, 0, 0)"), mob_modal_jp)
            mob_classic_bg = c.eval_js(
                "document.querySelector('#jp_view_btn')?.click();"
                "const w = document.querySelector('#jp_wrap'), t = document.querySelector('#jp_grid .jp_tile');"
                "const res = { view: w?.dataset?.jpView || '', tileBg: t ? getComputedStyle(t).backgroundColor : '' };"
                "document.querySelector('#jp_view_btn')?.click();"
                "return res;"
            )
            self.assertEqual(mob_classic_bg["view"], "classic", mob_classic_bg)
            self.assertEqual(mob_classic_bg["tileBg"], "rgb(13, 39, 128)", mob_classic_bg)

            c.page_js("document.querySelector('#cl')?.click(); jeopardyOpen('classic', { stage: true });")
            mob_jp = c.wait_until(
                lambda: c.eval_js(
                    "const w = document.querySelector('#jp_wrap'), bar = document.querySelector('#pg_stage_bar');"
                    "if(!w || !bar || !document.body.classList.contains('pgstage')) return null;"
                    "const cats = [...document.querySelectorAll('#jp_grid .jp_cat')], tiles = [...document.querySelectorAll('#jp_grid .jp_tile')];"
                    "const c0 = cats[0]?.getBoundingClientRect(), c5 = cats[5]?.getBoundingClientRect(), t0 = tiles[0]?.getBoundingClientRect(), t5 = tiles[5]?.getBoundingClientRect();"
                    "const barBtns = [...document.querySelectorAll('#pg_stage_bar button')].filter(b => getComputedStyle(b).display !== 'none');"
                    "const maxBtnRight = Math.max(...barBtns.map(b => b.getBoundingClientRect().right));"
                    "return { sw: w.scrollWidth, cw: w.clientWidth, docSw: document.documentElement.scrollWidth, iw: innerWidth, barH: bar.getBoundingClientRect().height, maxBtnRight, catFont: parseFloat(getComputedStyle(cats[0]).fontSize || '0'), align0: c0 && t0 ? Math.abs(c0.left - t0.left) + Math.abs(c0.right - t0.right) : 99, align5: c5 && t5 ? Math.abs(c5.left - t5.left) + Math.abs(c5.right - t5.right) : 99, phoneDisp: getComputedStyle(document.querySelector('#phonebar')).display, gridDisp: getComputedStyle(document.querySelector('#jp_grid')).display };"
                ),
                timeout=5.0,
                desc="Jeopardy mobile 390px Stage Mode metrics",
            )
            self.assertEqual(mob_jp["iw"], 390, mob_jp)
            self.assertLessEqual(mob_jp["sw"], mob_jp["cw"] + 2, mob_jp)
            self.assertLessEqual(mob_jp["docSw"], mob_jp["iw"] + 2, mob_jp)
            self.assertLessEqual(mob_jp["maxBtnRight"], mob_jp["iw"] + 1, mob_jp)
            self.assertLessEqual(mob_jp["barH"], 90, mob_jp)
            self.assertGreaterEqual(mob_jp["catFont"], 10, mob_jp)
            self.assertLessEqual(mob_jp["align0"], 1.5, mob_jp)
            self.assertLessEqual(mob_jp["align5"], 1.5, mob_jp)
            self.assertEqual(mob_jp["phoneDisp"], "none", mob_jp)
            self.assertEqual(mob_jp["gridDisp"], "grid", mob_jp)

            # Mobile clue spotlight + Trivia stage checks at 390x844
            c.eval_js("document.querySelector('#jp_grid button').click();")
            mob_clue = c.wait_until(
                lambda: c.eval_js("const st = document.querySelector('#jp_stage'), w = document.querySelector('#jp_wrap'); if(!st || st.hidden) return null; return { sw: w.scrollWidth, cw: w.clientWidth, docSw: document.documentElement.scrollWidth, iw: innerWidth };"),
                timeout=5.0,
                desc="Jeopardy mobile clue metrics",
            )
            self.assertLessEqual(mob_clue["sw"], mob_clue["cw"] + 2, mob_clue)
            self.assertLessEqual(mob_clue["docSw"], mob_clue["iw"] + 2, mob_clue)

            c.eval_js("document.querySelector('#jp_quick').click();")
            mob_tr = c.wait_until(
                lambda: c.eval_js(
                    "const w = document.querySelector('#tr_wrap'); if(!w || !document.body.classList.contains('pgstage-trivia')) return null;"
                    "return { sw: w.scrollWidth, cw: w.clientWidth, docSw: document.documentElement.scrollWidth, iw: innerWidth, opts: document.querySelectorAll('#tr_opts button').length };"
                ),
                timeout=5.0,
                desc="Trivia mobile 390px Stage Mode metrics",
            )
            self.assertLessEqual(mob_tr["sw"], mob_tr["cw"] + 2, mob_tr)
            self.assertLessEqual(mob_tr["docSw"], mob_tr["iw"] + 2, mob_tr)
            self.assertEqual(mob_tr["opts"], 4, mob_tr)

            c.page_js("songlessOpen('synth', { stage: true });")
            mob_sl = c.wait_until(
                lambda: c.eval_js(
                    "const w = document.querySelector('#sl_wrap'), inp = document.querySelector('#sl_in'); if(!w || !inp || !document.body.classList.contains('pgstage-songless')) return null;"
                    "return { sw: w.scrollWidth, cw: w.clientWidth, docSw: document.documentElement.scrollWidth, iw: innerWidth, inpH: inp.getBoundingClientRect().height, inpFs: parseFloat(getComputedStyle(inp).fontSize || '0') };"
                ),
                timeout=5.0,
                desc="Songless mobile Stage Mode metrics",
            )
            self.assertLessEqual(mob_sl["sw"], mob_sl["cw"] + 2, mob_sl)
            self.assertLessEqual(mob_sl["docSw"], mob_sl["iw"] + 2, mob_sl)
            self.assertGreaterEqual(mob_sl["inpH"], 44, mob_sl)
            self.assertGreaterEqual(mob_sl["inpFs"], 16, mob_sl)

            c.page_js("whoselineOpen('hoedown', { stage: true });")
            mob_wl_init = c.wait_until(
                lambda: c.eval_js(
                    "const w = document.querySelector('#wl_wrap'), bar = document.querySelector('#pg_stage_bar'), md = document.querySelector('#wl_music_drawer');"
                    "if(!w || !bar || !md || !document.body.classList.contains('pgstage-whoseline')) return null;"
                    "return { sw: w.scrollWidth, cw: w.clientWidth, docSw: document.documentElement.scrollWidth, iw: innerWidth, barH: bar.getBoundingClientRect().height, musicHidden: md.hidden };"
                ),
                timeout=5.0,
                desc="Whose Line mobile Stage Mode collapsed-drawer metrics",
            )
            self.assertTrue(mob_wl_init["musicHidden"], mob_wl_init)
            self.assertLessEqual(mob_wl_init["sw"], mob_wl_init["cw"] + 2, mob_wl_init)
            self.assertLessEqual(mob_wl_init["docSw"], mob_wl_init["iw"] + 2, mob_wl_init)
            self.assertLessEqual(mob_wl_init["barH"], 90, mob_wl_init)
            c.eval_js("document.querySelector('#wl_music_tog').click();")
            mob_wl = c.wait_until(
                lambda: c.eval_js(
                    "const w = document.querySelector('#wl_wrap'), md = document.querySelector('#wl_music_drawer'), keys = document.querySelector('#wl_keys');"
                    "if(!w || !md || md.hidden || !keys) return null;"
                    "return { sw: w.scrollWidth, cw: w.clientWidth, docSw: document.documentElement.scrollWidth, iw: innerWidth, keysH: keys.getBoundingClientRect().height };"
                ),
                timeout=5.0,
                desc="Whose Line mobile Stage Mode open music drawer metrics",
            )
            self.assertLessEqual(mob_wl["sw"], mob_wl["cw"] + 2, mob_wl)
            self.assertLessEqual(mob_wl["docSw"], mob_wl["iw"] + 2, mob_wl)
            self.assertGreaterEqual(mob_wl["keysH"], 70, mob_wl)

            c.eval_js("document.querySelector('#pg_st_close').click();")
            c.wait_until(lambda: c.eval_js("return !document.body.classList.contains('pgstage');"), timeout=5.0, desc="Mobile #pg_st_close cleared body.pgstage")
            self.assertEqual(c.eval_js("return window.__bbErrors || [];"), [])
        finally:
            try:
                c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
                c.page_js("if(typeof partyStageUnmount==='function') partyStageUnmount(); if(typeof resetBonusCleanup==='function') resetBonusCleanup(null); if(typeof glowSet==='function') glowSet(false); if(typeof cyberOff==='function') cyberOff(); if(typeof mugenUse==='function') mugenUse(''); localStorage.removeItem('ra_pg_scrim'); document.querySelector('#cl')?.click();")
            except Exception:
                pass



    def test_pass57_deluxe_tv_mode_e2e(self):
        c = self.client
        try:
            c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 800})
            c.navigate("about:blank")
            c.navigate(f"http://127.0.0.1:{self.srv_port}/")
            c.wait_until(
                lambda: c.page_js(
                    "return typeof enterTV === 'function' && typeof tvSetLayout === 'function' && typeof parseLRC === 'function';"
                ),
                timeout=15.0,
                desc="boot ready for Pass 57 Deluxe TV Mode E2E",
            )
            c.page_js("""
                window.__bbErrors = [];
                window.addEventListener('error', e => window.__bbErrors.push(e.message));
                window.addEventListener('unhandledrejection', e => window.__bbErrors.push(String(e.reason)));
                document.querySelector('#cl')?.click();
                localStorage.removeItem('ra_tv_layout');
                localStorage.removeItem('ra_tv_lyr');
                const cv = document.createElement('canvas');
                cv.width = 64; cv.height = 64;
                const g = cv.getContext('2d');
                g.fillStyle = '#ff4fd8'; g.fillRect(0, 0, 64, 64);
                g.fillStyle = '#5ef2ff'; g.fillRect(16, 16, 32, 32);
                const artUrl = cv.toDataURL('image/png');
                S.track = {
                    uri: 'spotify:track:tv57e2etrack',
                    id: 'tv57e2etrack',
                    name: 'Midnight TV Broadcast',
                    artists: 'Neon Quartet',
                    album: 'Night Dial LP',
                    artBig: artUrl,
                    art: artUrl
                };
                S.playing = true;
                S.dur = 180000;
                S.pos = 45000;
                S.ts = performance.now();
                rows = [
                    { uri: 'spotify:track:tv57e2etrack', label: 'Midnight TV Broadcast' },
                    { uri: 'spotify:track:tv57e2enext', label: 'Synthwave Horizon' }
                ];
                kara = false;
                vis.lyr = false;
                lyrFor = S.track.uri;
                lyr = {
                    synced: true,
                    lines: parseLRC('[00:10.00]First line\\n[00:40.00]Active spotlight line\\n[01:00.00]Upcoming next line\\n[01:30.00]Final chorus')
                };
                lyrIdx = -1;
                document.dispatchEvent(new KeyboardEvent('keydown', { key: 'T', shiftKey: true, bubbles: true, cancelable: true }));
            """)
            tv_info = c.wait_until(
                lambda: c.page_js("""
                    if (!document.body.classList.contains('idle')) return null;
                    tvFrame(performance.now());
                    const art = document.querySelector('#idart');
                    if (!art || !art.complete || art.naturalWidth !== 64) return null;
                    const cv = document.querySelector('#idspec'), ctx = cv.getContext('2d');
                    const px = ctx.getImageData(0, 0, cv.width, cv.height).data;
                    let nonZero = 0;
                    for (let i = 3; i < px.length; i += 4) if (px[i] > 0) nonZero++;
                    return {
                        layout: document.querySelector('#idle').dataset.layout,
                        ttl: document.querySelector('#idttl').textContent,
                        sub: document.querySelector('#idsub').textContent,
                        alb: document.querySelector('#idalbum').textContent,
                        src: document.querySelector('#idsrc').textContent,
                        elap: document.querySelector('#idelap').textContent,
                        rem: document.querySelector('#idrem').textContent,
                        next: document.querySelector('#idnext').textContent,
                        clock: document.querySelector('#idclock').textContent,
                        barW: document.querySelector('#idbar i').style.width,
                        lyrHidden: document.querySelector('#idlyr').hidden,
                        lPrev: document.querySelector('#idl_prev').textContent,
                        lCur: document.querySelector('#idl_cur').textContent,
                        lNext: document.querySelector('#idl_next').textContent,
                        karaDisp: getComputedStyle(document.querySelector('#kara')).display,
                        hudInert: document.querySelector('#tvhud').inert,
                        specPx: nonZero
                    };
                """),
                timeout=6.0,
                desc="Pass 57 TV Mode Cinema initial state",
            )
            self.assertEqual(tv_info["layout"], "cinema", tv_info)
            self.assertEqual(tv_info["ttl"], "Midnight TV Broadcast", tv_info)
            self.assertEqual(tv_info["sub"], "Neon Quartet", tv_info)
            self.assertEqual(tv_info["alb"], "Night Dial LP", tv_info)
            self.assertEqual(tv_info["src"], "SPOTIFY", tv_info)
            self.assertRegex(tv_info["elap"], r"^\d{2}:\d{2}$", tv_info)
            self.assertRegex(tv_info["rem"], r"^-\d{2}:\d{2}$", tv_info)
            self.assertIn("Synthwave Horizon", tv_info["next"], tv_info)
            self.assertTrue(len(tv_info["clock"]) >= 4, tv_info)
            self.assertTrue(tv_info["barW"].endswith("%") and float(tv_info["barW"][:-1]) > 15.0, tv_info)
            self.assertFalse(tv_info["lyrHidden"], tv_info)
            self.assertEqual(tv_info["lPrev"], "First line", tv_info)
            self.assertEqual(tv_info["lCur"], "Active spotlight line", tv_info)
            self.assertEqual(tv_info["lNext"], "Upcoming next line", tv_info)
            self.assertEqual(tv_info["karaDisp"], "none", tv_info)
            self.assertFalse(tv_info["hudInert"], tv_info)
            self.assertGreater(tv_info["specPx"], 20, tv_info)

            # Synced lyrics advance live via rAF -> tvFrame when kara=false & vis.lyr=false, and background hotkeys stay suppressed
            c.page_js("""
                S.pos = 65000;
                S.ts = performance.now();
                window.__preVisViz = !!vis.viz;
                document.dispatchEvent(new KeyboardEvent('keydown', { key: 'y', bubbles: true }));
                document.dispatchEvent(new KeyboardEvent('keydown', { key: 'm', bubbles: true }));
                document.dispatchEvent(new KeyboardEvent('keydown', { key: 'g', bubbles: true }));
            """)
            adv_lyr = c.wait_until(
                lambda: c.page_js("""
                    const cur = document.querySelector('#idl_cur')?.textContent;
                    if (cur !== 'Upcoming next line') return null;
                    return { lCur: cur, visLyr: !!vis.lyr, visAtl: !!vis.atl, visViz: !!vis.viz, preVisViz: window.__preVisViz };
                """),
                timeout=3.0,
                desc="live synced lyrics advance in TV Mode when kara=false and vis.lyr=false",
            )
            self.assertEqual(adv_lyr["lCur"], "Upcoming next line", adv_lyr)
            self.assertFalse(adv_lyr["visLyr"], adv_lyr)
            self.assertFalse(adv_lyr["visAtl"], adv_lyr)
            self.assertEqual(adv_lyr["visViz"], adv_lyr["preVisViz"], adv_lyr)

            # Mouse move and wheel MUST wake HUD and MUST NOT exit TV Mode
            time.sleep(0.45)
            c.page_js("""
                tvHudHide();
                window.__p57InertAfterHide = document.querySelector('#tvhud').inert;
                window.dispatchEvent(new PointerEvent('pointermove', { clientX: 640, clientY: 400, movementX: 45, movementY: 20, bubbles: true }));
            """)
            time.sleep(0.28)
            wake1 = c.page_js(
                "return { inertHide: window.__p57InertAfterHide, inertWake: document.querySelector('#tvhud').inert, idle: document.body.classList.contains('idle'), hudCls: document.body.classList.contains('tv-hud-show'), hudOp: parseFloat(getComputedStyle(document.querySelector('#tvhud')).opacity || '0') };"
            )
            self.assertTrue(wake1["inertHide"], wake1)
            self.assertFalse(wake1["inertWake"], wake1)
            self.assertTrue(wake1["idle"], wake1)
            self.assertTrue(wake1["hudCls"], wake1)
            self.assertGreater(wake1["hudOp"], 0.9, wake1)

            c.page_js("""
                tvHudHide();
                window.dispatchEvent(new WheelEvent('wheel', { deltaY: 120, bubbles: true }));
            """)
            wake2 = c.page_js(
                "return { idle: document.body.classList.contains('idle'), hudCls: document.body.classList.contains('tv-hud-show') };"
            )
            self.assertTrue(wake2["idle"], wake2)
            self.assertTrue(wake2["hudCls"], wake2)

            # L key toggles lyrics overlay without triggering toggleLike()
            lyr_tog = c.page_js("""
                window.__p57SavedLike = toggleLike;
                window.__p57LikeCount = 0;
                toggleLike = () => { window.__p57LikeCount++; };
                window.dispatchEvent(new KeyboardEvent('keydown', { key: 'l', bubbles: true, cancelable: true }));
                const off = document.querySelector('#idlyr').hidden;
                const ariaOff = document.querySelector('#tv_lyr').getAttribute('aria-pressed');
                window.dispatchEvent(new KeyboardEvent('keydown', { key: 'l', bubbles: true, cancelable: true }));
                const on = !document.querySelector('#idlyr').hidden;
                const ariaOn = document.querySelector('#tv_lyr').getAttribute('aria-pressed');
                toggleLike = window.__p57SavedLike;
                return { off, on, ariaOff, ariaOn, likes: window.__p57LikeCount };
            """)
            self.assertTrue(lyr_tog["off"], lyr_tog)
            self.assertTrue(lyr_tog["on"], lyr_tog)
            self.assertEqual(lyr_tog["ariaOff"], "false", lyr_tog)
            self.assertEqual(lyr_tog["ariaOn"], "true", lyr_tog)
            self.assertEqual(lyr_tog["likes"], 0, lyr_tog)

            # Layout cycling (cinema -> mtv -> minimal -> cinema) with zero overlap against #tvhud
            for want_lay in ("mtv", "minimal", "cinema"):
                c.eval_js("document.querySelector('#tv_lay').click();")
                time.sleep(0.32)
                lay_m = c.page_js("""
                    const idleEl = document.querySelector('#idle');
                    const card = document.querySelector('#idcard').getBoundingClientRect();
                    const hud = document.querySelector('#tvhud').getBoundingClientRect();
                    return {
                        layout: idleEl.dataset.layout,
                        sw: idleEl.scrollWidth,
                        cw: idleEl.clientWidth,
                        cardBot: card.bottom,
                        hudTop: hud.top
                    };
                """)
                self.assertEqual(lay_m["layout"], want_lay, lay_m)
                self.assertLessEqual(lay_m["sw"], lay_m["cw"] + 2, lay_m)
                if want_lay in ("mtv", "minimal"):
                    self.assertLessEqual(lay_m["cardBot"], lay_m["hudTop"] + 2, lay_m)

            # Backdrop switcher -> M.U.G.E.N. Neon Rooftop
            c.eval_js("document.querySelector('#tv_bgnext').click();")
            c.wait_until(
                lambda: c.page_js("return !!mgb.on && (document.querySelector('#tv_bg')?.textContent || '').includes('Neon Rooftop');"),
                timeout=6.0,
                desc="TV Mode switched live backdrop to Neon Rooftop",
            )

            # Instrumental lyrics hide cleanly + long 250-char lyric line clamps without colliding with card/HUD
            c.page_js("lyr = { instrumental: true }; tvPaintLyrics();")
            self.assertTrue(c.eval_js("return document.querySelector('#idlyr').hidden;"))
            long_m = c.page_js("""
                lyr = { synced: true, lines: [{ t: 0, text: ('Long chorus line ' + 'overflow-guard ').repeat(10).trim() }] };
                lyrIdx = 0; tvPaintLyrics(); tvHudWake(5000);
                const lyrR = document.querySelector('#idlyr').getBoundingClientRect();
                const cardR = document.querySelector('#idcard').getBoundingClientRect();
                const hudR = document.querySelector('#tvhud').getBoundingClientRect();
                return { hidden: document.querySelector('#idlyr').hidden, lyrH: lyrR.height, lyrTop: lyrR.top, lyrBot: lyrR.bottom, cardBot: cardR.bottom, hudTop: hudR.top };
            """)
            self.assertFalse(long_m["hidden"], long_m)
            self.assertLessEqual(long_m["lyrH"], 220, long_m)
            self.assertGreaterEqual(long_m["lyrTop"], long_m["cardBot"] - 2, long_m)
            self.assertLessEqual(long_m["lyrBot"], long_m["hudTop"] + 2, long_m)

            # Explicit Exit path 1: #tv_exit click (and restores MUGEN Neon Rooftop back off)
            c.eval_js("document.querySelector('#tv_exit').click();")
            c.wait_until(
                lambda: c.page_js("return !document.body.classList.contains('idle') && !mgb.on;"),
                timeout=5.0,
                desc="#tv_exit restores MUGEN backdrop",
            )
            self.assertFalse(c.page_js("return document.body.classList.contains('idle') || mgb.on;"))
            self.assertNotEqual(c.page_js("return localStorage.getItem('ra_bg');"), "mugen")

            # Explicit Exit path 2: Esc exits TV Mode even while on Gibson 3D backdrop
            c.page_js("enterTV(); tvPickBackdrop('cyber', 'overdrive');")
            c.wait_until(lambda: c.page_js("return document.body.classList.contains('idle') && !!cyber.on;"), timeout=5.0, desc="TV + Gibson 3D active")
            c.page_js("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));")
            self.assertFalse(c.page_js("return document.body.classList.contains('idle') || cyber.on;"))

            # Explicit Exit path 3: Shift+T toggles TV Mode off
            c.page_js("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'T', shiftKey: true, bubbles: true, cancelable: true }));")
            self.assertTrue(c.eval_js("return document.body.classList.contains('idle');"))
            c.page_js("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'T', shiftKey: true, bubbles: true, cancelable: true }));")
            self.assertFalse(c.eval_js("return document.body.classList.contains('idle');"))
            self.assertEqual(c.eval_js("return window.__bbErrors || [];"), [])

            # Mobile 390x844 Deluxe TV Mode E2E across all 3 layouts
            c.cmd("WebDriver:SetWindowRect", {"width": 390, "height": 844})
            c.navigate("about:blank")
            c.navigate(f"http://127.0.0.1:{self.srv_port}/?phone=1")
            c.wait_until(
                lambda: c.page_js("return typeof enterTV === 'function' && document.body.classList.contains('phone');"),
                timeout=15.0,
                desc="phone boot for Pass 57 mobile TV Mode E2E",
            )
            c.page_js("""
                window.__bbErrors = [];
                window.addEventListener('error', e => window.__bbErrors.push(e.message));
                window.addEventListener('unhandledrejection', e => window.__bbErrors.push(String(e.reason)));
                document.querySelector('#cl')?.click();
                localStorage.removeItem('ra_tv_layout');
                S.track = { uri: 'spotify:track:tv57mob', id: 'tv57mob', name: 'Pocket Broadcast', artists: 'Mobile Trio', album: 'Mini Album' };
                S.playing = true; S.dur = 90000; S.pos = 30000; S.ts = performance.now();
                lyrFor = S.track.uri;
                lyr = { synced: true, lines: parseLRC('[00:10.00]Prev line\\n[00:25.00]Mobile chorus line\\n[00:50.00]Next line') };
                lyrIdx = -1; tickLyrics(curPos());
                enterTV();
            """)
            time.sleep(0.32)
            for idx_m, want_lay in enumerate(("cinema", "mtv", "minimal")):
                if idx_m > 0:
                    c.eval_js("document.querySelector('#tv_lay').click();")
                    time.sleep(0.32)
                mob_tv = c.page_js("""
                    const hud = document.querySelector('#tvhud').getBoundingClientRect();
                    const layBtn = document.querySelector('#tv_lay').getBoundingClientRect();
                    const card = document.querySelector('#idcard').getBoundingClientRect();
                    const lyrR = document.querySelector('#idlyr').getBoundingClientRect();
                    const clk = document.querySelector('#idclkwrap').getBoundingClientRect();
                    return {
                        layout: document.querySelector('#idle').dataset.layout,
                        iw: innerWidth,
                        ih: innerHeight,
                        docSw: document.documentElement.scrollWidth,
                        docSh: document.documentElement.scrollHeight,
                        hudRight: hud.right,
                        hudTop: hud.top,
                        cardTop: card.top,
                        cardBot: card.bottom,
                        lyrTop: lyrR.top,
                        lyrBot: lyrR.bottom,
                        lyrH: lyrR.height,
                        clkBot: clk.bottom,
                        btnH: layBtn.height,
                        phoneDisp: getComputedStyle(document.querySelector('#phonebar')).display
                    };
                """)
                self.assertEqual(mob_tv["layout"], want_lay, mob_tv)
                self.assertEqual(mob_tv["iw"], 390, mob_tv)
                self.assertLessEqual(mob_tv["docSw"], mob_tv["iw"] + 2, mob_tv)
                self.assertLessEqual(mob_tv["docSh"], mob_tv["ih"] + 2, mob_tv)
                self.assertLessEqual(mob_tv["hudRight"], mob_tv["iw"] + 1, mob_tv)
                self.assertGreaterEqual(mob_tv["btnH"], 36, mob_tv)
                self.assertEqual(mob_tv["phoneDisp"], "none", mob_tv)
                self.assertLessEqual(mob_tv["lyrH"], 220, mob_tv)
                if want_lay == "cinema":
                    self.assertGreaterEqual(mob_tv["cardTop"], mob_tv["clkBot"] - 2, mob_tv)
                    self.assertLessEqual(mob_tv["lyrBot"], mob_tv["hudTop"] + 2, mob_tv)
                if want_lay in ("mtv", "minimal"):
                    self.assertGreaterEqual(mob_tv["lyrTop"], mob_tv["clkBot"] - 2, mob_tv)
                    self.assertLessEqual(mob_tv["cardBot"], mob_tv["hudTop"] + 2, mob_tv)

            c.eval_js("document.querySelector('#tv_exit').click();")
            self.assertFalse(c.eval_js("return document.body.classList.contains('idle');"))
            self.assertEqual(c.eval_js("return window.__bbErrors || [];"), [])

            # Landscape mobile 844x390 Deluxe TV Mode E2E (zero card/lyrics/clock/HUD overlap)
            c.cmd("WebDriver:SetWindowRect", {"width": 844, "height": 390})
            c.page_js("tvSetLayout('cinema', true); enterTV(); tvHudWake(5000);")
            time.sleep(0.32)
            for idx_l, want_lay in enumerate(("cinema", "mtv", "minimal")):
                if idx_l > 0:
                    c.eval_js("document.querySelector('#tv_lay').click();")
                    time.sleep(0.32)
                land_tv = c.page_js("""
                    const hud = document.querySelector('#tvhud').getBoundingClientRect();
                    const card = document.querySelector('#idcard').getBoundingClientRect();
                    const lyrR = document.querySelector('#idlyr').getBoundingClientRect();
                    return {
                        layout: document.querySelector('#idle').dataset.layout,
                        iw: innerWidth, ih: innerHeight,
                        docSw: document.documentElement.scrollWidth,
                        docSh: document.documentElement.scrollHeight,
                        hudTop: hud.top,
                        cardTop: card.top, cardBot: card.bottom, cardRight: card.right,
                        lyrTop: lyrR.top, lyrBot: lyrR.bottom, lyrLeft: lyrR.left
                    };
                """)
                self.assertEqual(land_tv["layout"], want_lay, land_tv)
                self.assertEqual(land_tv["ih"], 390, land_tv)
                self.assertLessEqual(land_tv["docSw"], land_tv["iw"] + 2, land_tv)
                self.assertLessEqual(land_tv["docSh"], land_tv["ih"] + 2, land_tv)
                if want_lay == "cinema":
                    self.assertLessEqual(land_tv["cardBot"], land_tv["lyrTop"] + 2, land_tv)
                    self.assertLessEqual(land_tv["lyrBot"], land_tv["hudTop"] + 2, land_tv)
                elif want_lay == "mtv":
                    self.assertLessEqual(land_tv["lyrBot"], land_tv["cardTop"] + 2, land_tv)
                    self.assertLessEqual(land_tv["cardBot"], land_tv["hudTop"] + 2, land_tv)
                else:
                    self.assertLessEqual(land_tv["cardRight"], land_tv["lyrLeft"] + 2, land_tv)
                    self.assertLessEqual(land_tv["cardBot"], land_tv["hudTop"] + 2, land_tv)
                    self.assertLessEqual(land_tv["lyrBot"], land_tv["hudTop"] + 2, land_tv)
            c.eval_js("document.querySelector('#tv_exit').click();")
            self.assertFalse(c.eval_js("return document.body.classList.contains('idle');"))
            self.assertEqual(c.eval_js("return window.__bbErrors || [];"), [])

            # Short narrow non-phone desktop window 700x460 (wrapped HUD clearance & compact labels)
            c.cmd("WebDriver:SetWindowRect", {"width": 700, "height": 460})
            c.navigate("about:blank")
            c.navigate(f"http://127.0.0.1:{self.srv_port}/")
            c.wait_until(lambda: c.page_js("return typeof enterTV === 'function';"), timeout=15.0, desc="short desktop boot")
            c.page_js("""
                document.querySelector('#cl')?.click();
                S.track = { uri: 'spotify:track:tv57short', id: 'tv57short', name: 'Short Window Track', artists: 'Trio' };
                S.playing = true; S.dur = 90000; S.pos = 15000; S.ts = performance.now();
                lyrFor = S.track.uri;
                lyr = { synced: true, lines: parseLRC('[00:05.00]Short window lyric') };
                enterTV(); tvSetLayout('mtv', true); tvHudWake(5000);
            """)
            time.sleep(0.32)
            short_m = c.page_js("""
                const hud = document.querySelector('#tvhud').getBoundingClientRect();
                const card = document.querySelector('#idcard').getBoundingClientRect();
                const lyrR = document.querySelector('#idlyr').getBoundingClientRect();
                return { ih: innerHeight, hudTop: hud.top, cardTop: card.top, cardBot: card.bottom, lyrBot: lyrR.bottom, exitTxt: document.querySelector('#tv_exit').textContent };
            """)
            self.assertEqual(short_m["exitTxt"], "Exit", short_m)
            self.assertLessEqual(short_m["lyrBot"], short_m["cardTop"] + 2, short_m)
            self.assertLessEqual(short_m["cardBot"], short_m["hudTop"] + 2, short_m)
            c.eval_js("document.querySelector('#tv_exit').click();")
            self.assertEqual(c.eval_js("return window.__bbErrors || [];"), [])
        finally:
            try:
                c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
                c.page_js("if(typeof idleSet==='function') idleSet(false); if(typeof cyberOff==='function') cyberOff(); if(typeof mugenUse==='function') mugenUse(''); if(window.__p57SavedLike) toggleLike = window.__p57SavedLike; S.track = null; S.playing = false; lyr = null; lyrFor = null; localStorage.removeItem('ra_tv_layout'); localStorage.removeItem('ra_tv_lyr'); document.querySelector('#cl')?.click();")
            except Exception:
                pass



    def test_pass58_mugen_centering_and_unified_swipe_e2e(self):
        c = self.client
        c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 800})
        c.navigate("about:blank")
        c.navigate(f"http://127.0.0.1:{self.srv_port}/")
        c.wait_until(
            lambda: c.eval_js("return typeof mugenUseDemo === 'function' && typeof stepBackdrop === 'function' && !!document.querySelector('#main');"),
            timeout=15.0,
            desc="desktop player load for Pass 58 E2E",
        )
        try:
            c.eval_js("window.__bbErrors = []; window.addEventListener('error', e => window.__bbErrors.push(e.message)); window.addEventListener('unhandledrejection', e => window.__bbErrors.push(String(e.reason || 'rejection'))); document.querySelector('#cl')?.click();")
            # 1. M.U.G.E.N. Center Fill pixel + geometry verification across 1280x800, 1280x720, plus 1080p/1440p/ultrawide API
            c.page_js("""
                window.__p58 = null;
                (async () => {
                  await mugenUseDemo('neon_rooftop');
                  for (let i = 0; i < 4; i++) await new Promise(r => requestAnimationFrame(r));
                  mugenTick(performance.now() + 60);
                  const cv = document.querySelector('#mgcv');
                  const g = cv.getContext('2d');
                  const bandNz = yFrac => {
                    const y = Math.min(cv.height - 2, Math.max(0, Math.round(cv.height * yFrac)));
                    const d = g.getImageData(0, y, cv.width, 1).data;
                    let nz = 0;
                    for (let i = 0; i < d.length; i += 16) if (d[i + 3] > 0 && (d[i] + d[i + 1] + d[i + 2]) > 8) nz++;
                    return nz;
                  };
                  const st = mgb.lib.state();
                  const gnd = mgb.lib.ground();
                  const v1080 = mgb.lib.view(1920, 1080);
                  const v1440 = mgb.lib.view(2560, 1440);
                  const vUltra = mgb.lib.view(3440, 1440);
                  window.__p58 = {
                    iw: innerWidth, ih: innerHeight, cw: cv.width, ch: cv.height,
                    topNz: bandNz(0.12), midNz: bandNz(0.50), botNz: bandNz(0.88),
                    midY: st.view.artScreenMidY, centerX: st.view.artScreenCenterX, frame: st.view.frame,
                    gndFloor: gnd.floorY, gndOriginX: gnd.originX,
                    v1080, v1440, vUltra
                  };
                })().catch(e => { window.__p58 = { err: String(e) }; });
            """)
            r1 = c.wait_until(lambda: c.eval_js("return window.__p58;"), timeout=12.0, desc="Neon Rooftop 1280x800 pixel centering")
            self.assertNotIn("err", r1, r1)
            self.assertEqual(r1["frame"], "center", r1)
            self.assertGreater(r1["topNz"], 15, r1)
            self.assertGreater(r1["midNz"], 15, r1)
            self.assertGreater(r1["botNz"], 15, r1)
            self.assertLessEqual(abs(r1["midY"] - r1["ih"] / 2), 1.5, r1)
            self.assertLessEqual(abs(r1["centerX"] - r1["iw"] / 2), 1.5, r1)
            self.assertLessEqual(abs(r1["v1080"]["artScreenMidY"] - 540), 1.0, r1)
            self.assertGreater(r1["v1080"]["s"], 3.0, r1)
            self.assertLessEqual(abs(r1["v1440"]["artScreenMidY"] - 720), 1.0, r1)
            self.assertLessEqual(abs(r1["vUltra"]["artScreenMidY"] - 720), 1.0, r1)

            c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 720})
            c.wait_until(lambda: c.eval_js("return innerWidth === 1280 && innerHeight === 720;"), timeout=5.0, desc="resize to 1280x720")
            r720 = c.page_js(
                "mugenTick(performance.now() + 60);"
                "const cv = document.querySelector('#mgcv'), g = cv.getContext('2d');"
                "const bandNz = yFrac => {"
                "  const y = Math.min(cv.height - 2, Math.max(0, Math.round(cv.height * yFrac)));"
                "  const d = g.getImageData(0, y, cv.width, 1).data;"
                "  let nz = 0;"
                "  for (let i = 0; i < d.length; i += 16) if (d[i + 3] > 0 && (d[i] + d[i + 1] + d[i + 2]) > 8) nz++;"
                "  return nz;"
                "};"
                "const v = mgb.lib.view(innerWidth, innerHeight), dpr = Math.min(2, devicePixelRatio || 1);"
                "return { iw: innerWidth, ih: innerHeight, cw: cv.width, ch: cv.height, expW: Math.round(innerWidth * dpr), expH: Math.round(innerHeight * dpr), topNz: bandNz(0.12), midNz: bandNz(0.50), botNz: bandNz(0.88), midY: v.artScreenMidY, cx: v.artScreenCenterX };"
            )
            self.assertEqual(r720["cw"], r720["expW"], r720)
            self.assertEqual(r720["ch"], r720["expH"], r720)
            self.assertGreater(r720["topNz"], 15, r720)
            self.assertGreater(r720["midNz"], 15, r720)
            self.assertGreater(r720["botNz"], 15, r720)
            self.assertLessEqual(abs(r720["midY"] - r720["ih"] / 2), 1.5, r720)
            self.assertLessEqual(abs(r720["cx"] - r720["iw"] / 2), 1.5, r720)

            # 2. M.U.G.E.N. Stage Studio Framing + Vertical Offset persistence & ground() tracking
            c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 800})
            c.wait_until(lambda: c.eval_js("return innerWidth === 1280 && innerHeight === 800;"), timeout=5.0, desc="resize back to 1280x800")
            c.page_js("mugenStudioOpen();")
            c.wait_until(lambda: c.eval_js("return !!document.querySelector('#mgs_frame') && !!document.querySelector('#mgs_voff');"), timeout=5.0, desc="MUGEN Stage Studio framing UI")
            st_ui = c.page_js("""
                const gBase = mgb.lib.ground().floorY;
                document.querySelector('#mgs_frame button[data-frame="fit"]').click();
                const fitMode = mgb.frame;
                document.querySelector('#mgs_frame button[data-frame="ground"]').click();
                const groundMode = mgb.frame;
                const gGround = mgb.lib.ground().floorY;
                document.querySelector('#mgs_frame button[data-frame="center"]').click();
                const sl = document.querySelector('#mgs_voff');
                sl.value = '20';
                sl.dispatchEvent(new Event('input', { bubbles: true }));
                const gShift = mgb.lib.ground().floorY;
                const lsFrame = localStorage.getItem('ra_mgframe');
                const lsVoff = localStorage.getItem('ra_mgvoff');
                const txtInfo = document.querySelector('#mgs_info').textContent;
                document.querySelector('#mgs_vreset').click();
                const gReset = mgb.lib.ground().floorY;
                document.querySelector('#cl').click();
                return { gBase, fitMode, groundMode, gGround, gShift, gReset, lsFrame, lsVoff, txtInfo, afterVoff: mgb.voff };
            """)
            self.assertEqual(st_ui["fitMode"], "fit", st_ui)
            self.assertEqual(st_ui["groundMode"], "ground", st_ui)
            self.assertLessEqual(abs(st_ui["gGround"] - 0.8 * 800), 2.0, st_ui)
            self.assertEqual(st_ui["lsFrame"], '"center"', st_ui)
            self.assertEqual(st_ui["lsVoff"], "20", st_ui)
            self.assertEqual(st_ui["afterVoff"], 0, st_ui)
            self.assertGreater(st_ui["gShift"], st_ui["gBase"] + 80, st_ui)
            self.assertLessEqual(abs(st_ui["gReset"] - st_ui["gBase"]), 1.5, st_ui)
            self.assertIn("Floor Y:", st_ui["txtInfo"], st_ui)

            # 3. Unified swipe router + #fs_hud prev/next/title across M.U.G.E.N. (demos + saved user stage), Photos & MilkDrop
            c.page_js("""
                window.__p58Sw = null;
                (async () => {
                  const waitCond = async (fn, ms = 3000) => {
                    const end = performance.now() + ms;
                    while (performance.now() < end) {
                      if (fn()) return true;
                      await new Promise(r => setTimeout(r, 25));
                    }
                    throw new Error('Timed out polling swipe state');
                  };
                  const demo = mugenDemoStage('neon_rooftop');
                  await kvDb('put', 'mugen:SavedStage58', {
                    def: demo.defName,
                    files: [
                      { rel: demo.defName, blob: new Blob([demo.defText.replace(/Neon Rooftop 1995/g, 'SavedStage58')], { type: 'text/plain' }) },
                      { rel: demo.sffName, blob: new Blob([demo.sffBytes], { type: 'application/octet-stream' }) }
                    ]
                  });
                  mgb.list = ['SavedStage58'];
                  LS.set('ra_mglist', mgb.list);

                  const mkPngBlob = (r, g, b) => new Promise(res => {
                    const cv = document.createElement('canvas'); cv.width = 48; cv.height = 48;
                    const ctx = cv.getContext('2d'); ctx.fillStyle = `rgb(${r},${g},${b})`; ctx.fillRect(0, 0, 48, 48);
                    cv.toBlob(bl => res(bl), 'image/png');
                  });
                  const b0 = await mkPngBlob(240, 60, 80);
                  const b1 = await mkPngBlob(40, 180, 240);
                  await kvDb('put', 'photos', { files: [b0, b1] });
                  ph.loaded = false;
                  await photoLoad();

                  setFill(true);
                  await bgUse('mugen', 'demo:neon_rooftop');
                  fsHudShow();
                  const wall = document.querySelector('#wall');
                  const swipe = (dx) => {
                    wall.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'mouse', button: 0, pointerId: 11, clientX: 500, clientY: 300, bubbles: true }));
                    window.dispatchEvent(new PointerEvent('pointerup', { pointerType: 'mouse', button: 0, pointerId: 11, clientX: 500 + dx, clientY: 302, bubbles: true }));
                  };
                  swipe(-140);
                  await waitCond(() => mgb.demoId === 'sunset_pier' && !mgb.busy);
                  const afterSw1 = { demoId: mgb.demoId, name: mgb.name, hud: document.querySelector('#fs_name')?.textContent || '', toast: document.querySelector('#bg_toast')?.textContent || '', favHidden: !!document.querySelector('#fs_fav')?.hidden };
                  swipe(-140);
                  await waitCond(() => mgb.name === 'SavedStage58' && !mgb.busy);
                  const afterSw2 = { demoId: mgb.demoId, name: mgb.name, hud: document.querySelector('#fs_name')?.textContent || '', toast: document.querySelector('#bg_toast')?.textContent || '' };
                  swipe(140);
                  await waitCond(() => mgb.demoId === 'sunset_pier' && !mgb.busy);
                  const afterBack = { demoId: mgb.demoId, name: mgb.name, hud: document.querySelector('#fs_name')?.textContent || '' };

                  await bgUse('photo');
                  await waitCond(() => ph.on && ph.i === 0 && document.querySelectorAll('#phbg img.on').length === 1);
                  const phInit = { idx: ph.i, hud: document.querySelector('#fs_name')?.textContent || '', favHidden: !!document.querySelector('#fs_fav')?.hidden };
                  swipe(-140);
                  await waitCond(() => ph.i === 1 && document.querySelectorAll('#phbg img.on').length === 1);
                  const phNext = { idx: ph.i, toast: document.querySelector('#bg_toast')?.textContent || '', onCount: document.querySelectorAll('#phbg img.on').length };
                  swipe(-140);
                  await waitCond(() => ph.i === 0 && document.querySelectorAll('#phbg img.on').length === 1);
                  const phWrap = { idx: ph.i, toast: document.querySelector('#bg_toast')?.textContent || '', onCount: document.querySelectorAll('#phbg img.on').length };

                  await bgUse('milk');
                  await waitCond(() => !mgb.on && !ph.on && !document.querySelector('#fs_fav')?.hidden);
                  const milkFavVisible = !document.querySelector('#fs_fav')?.hidden;
                  const milkPills = document.querySelectorAll('#fs_hud .fsh_bot button').length;
                  setFill(false);

                  window.__p58Sw = { afterSw1, afterSw2, afterBack, phInit, phNext, phWrap, milkFavVisible, milkPills };
                })().catch(e => { window.__p58Sw = { err: String(e) }; });
            """)
            sw = c.wait_until(lambda: c.eval_js("return window.__p58Sw;"), timeout=15.0, desc="unified swipe MUGEN + Photos + MilkDrop")
            self.assertNotIn("err", sw, sw)
            self.assertEqual(sw["afterSw1"]["demoId"], "sunset_pier", sw)
            self.assertTrue(sw["afterSw1"]["favHidden"], sw)
            self.assertIn("Sunset Arcade Pier", sw["afterSw1"]["hud"], sw)
            self.assertIn("Sunset Arcade Pier", sw["afterSw1"]["toast"], sw)
            self.assertEqual(sw["afterSw2"]["name"], "SavedStage58", sw)
            self.assertIn("SavedStage58", sw["afterSw2"]["hud"], sw)
            self.assertEqual(sw["afterBack"]["demoId"], "sunset_pier", sw)
            self.assertEqual(sw["phInit"]["idx"], 0, sw)
            self.assertTrue(sw["phInit"]["favHidden"], sw)
            self.assertEqual(sw["phNext"]["idx"], 1, sw)
            self.assertEqual(sw["phNext"]["onCount"], 1, sw)
            self.assertEqual(sw["phWrap"]["idx"], 0, sw)
            self.assertEqual(sw["phWrap"]["onCount"], 1, sw)
            self.assertTrue(sw["milkFavVisible"], sw)
            self.assertEqual(sw["milkPills"], 5, sw)

            # 4. Mobile 390x844 M.U.G.E.N. Center Fill + Fit All + touch swipe + Studio zero overflow
            c.cmd("WebDriver:SetWindowRect", {"width": 390, "height": 844})
            c.wait_until(lambda: c.eval_js("return innerWidth === 390 && innerHeight === 844 && document.body.classList.contains('phone');"), timeout=5.0, desc="resize to 390x844")
            c.page_js("""
                window.__p58Mob = null;
                (async () => {
                  const waitCond = async (fn, ms = 3000) => {
                    const end = performance.now() + ms;
                    while (performance.now() < end) {
                      if (fn()) return true;
                      await new Promise(r => setTimeout(r, 25));
                    }
                    throw new Error('Timed out polling mobile state');
                  };
                  setFill(true);
                  mgb.frame = 'center'; mgb.voff = 0;
                  await bgUse('mugen', 'demo:neon_rooftop');
                  fsHudShow(true);
                  mugenTick(performance.now() + 60);
                  const vC = mgb.lib.view(innerWidth, innerHeight);
                  const wall = document.querySelector('#wall');
                  wall.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', pointerId: 21, clientX: 300, clientY: 360, bubbles: true }));
                  window.dispatchEvent(new PointerEvent('pointerup', { pointerType: 'touch', pointerId: 21, clientX: 160, clientY: 364, bubbles: true }));
                  await waitCond(() => mgb.demoId === 'sunset_pier' && !mgb.busy);
                  const afterTouchDemo = mgb.demoId;
                  const wallTouchAction = getComputedStyle(wall).touchAction;
                  const vizTouchAction = getComputedStyle(document.querySelector('#vizhole')).touchAction;
                  const toastEl = document.querySelector('#bg_toast');
                  const hudTopEl = document.querySelector('#fs_hud.on .fsh_top');
                  const tr = toastEl ? toastEl.getBoundingClientRect() : null;
                  const hr = hudTopEl ? hudTopEl.getBoundingClientRect() : null;
                  mgb.frame = 'fit'; mugenApplyPrefs();
                  mugenTick(performance.now() + 60);
                  const vF = mgb.lib.view(innerWidth, innerHeight);
                  setFill(false);
                  mugenStudioOpen();
                  await waitCond(() => !!document.querySelector('#mgs_frame') && !!document.querySelector('#mgs_voff'));
                  const mobStudioSw = document.documentElement.scrollWidth;
                  const mobIw = window.innerWidth;
                  const rectRight = sel => {
                    const el = document.querySelector(sel);
                    return el ? Math.round(el.getBoundingClientRect().right) : 9999;
                  };
                  const mobBounds = {
                    dlg: rectRight('#setup .dlg'),
                    frame: rectRight('#mgs_frame'),
                    voff: rectRight('#mgs_voff'),
                    vreset: rectRight('#mgs_vreset'),
                  };
                  document.querySelector('#cl')?.click();
                  window.__p58Mob = { vC, vF, afterTouchDemo, wallTouchAction, vizTouchAction, mobStudioSw, mobIw, mobBounds, toastL: tr ? Math.round(tr.left) : -1, toastR: tr ? Math.round(tr.right) : 999, toastTop: tr ? Math.round(tr.top) : -1, hudBot: hr ? Math.round(hr.bottom) : -1 };
                })().catch(e => { window.__p58Mob = { err: String(e) }; });
            """)
            mob = c.wait_until(lambda: c.eval_js("return window.__p58Mob;"), timeout=12.0, desc="mobile 390x844 MUGEN centering + swipe + studio")
            self.assertNotIn("err", mob, mob)
            self.assertLessEqual(abs(mob["vC"]["artScreenMidY"] - 422), 1.5, mob)
            self.assertLessEqual(abs(mob["vC"]["artScreenCenterX"] - 195), 1.5, mob)
            self.assertEqual(mob["afterTouchDemo"], "sunset_pier", mob)
            self.assertEqual(mob["wallTouchAction"], "pan-y", mob)
            self.assertEqual(mob["vizTouchAction"], "pan-y", mob)
            self.assertGreaterEqual(mob["toastL"], 0, mob)
            self.assertLessEqual(mob["toastR"], mob["mobIw"] + 1, mob)
            self.assertGreater(mob["hudBot"], 0, mob)
            self.assertGreaterEqual(mob["toastTop"], mob["hudBot"] + 8, mob)
            self.assertEqual(mob["vF"]["frame"], "fit", mob)
            self.assertTrue(mob["vF"]["fill"], mob)
            self.assertLess(mob["vF"]["s"], mob["vC"]["s"], mob)
            self.assertLessEqual(mob["vF"]["s"] * 320, mob["mobIw"] + 0.6, mob)
            self.assertGreaterEqual(mob["vF"]["artScreenTop"], -0.6, mob)
            self.assertLessEqual(mob["vF"]["artScreenBot"], 844 + 0.6, mob)
            self.assertLessEqual(mob["mobStudioSw"], mob["mobIw"], mob)
            for k, r in mob["mobBounds"].items():
                self.assertLessEqual(r, mob["mobIw"] + 1, (k, mob))
            self.assertEqual(c.eval_js("return window.__bbErrors || [];"), [])
        finally:
            try:
                c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
                c.page_js("""
                    window.__p58Clean = false;
                    (async () => {
                      if(typeof setFill==='function') setFill(false);
                      if(typeof setWall==='function') setWall(false);
                      if(typeof bgUse==='function') await bgUse('milk');
                      if(typeof mugenUse==='function') await mugenUse('');
                      if(typeof kvDb==='function'){ await kvDb('del', 'mugen:SavedStage58'); await kvDb('del', 'photos'); }
                      mgb.list = []; mgb.frame = 'center'; mgb.voff = 0;
                      ph.on = false; ph.urls = []; ph.n = 0; ph.i = -1; ph.loaded = false;
                      localStorage.removeItem('ra_mglist'); localStorage.removeItem('ra_mgstage');
                      localStorage.removeItem('ra_mgframe'); localStorage.removeItem('ra_mgvoff');
                      localStorage.removeItem('ra_bg'); localStorage.removeItem('ra_phn');
                      document.querySelector('#cl')?.click();
                    })().finally(() => { window.__p58Clean = true; });
                """)
                c.wait_until(lambda: c.eval_js("return window.__p58Clean;"), timeout=5.0, desc="Pass 58 cleanup")
            except Exception:
                pass



    def test_pass59_virtual_piano_88key_bpm_scrub_library_e2e(self):
        import base64

        c = self.client
        c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 800})
        c.navigate("about:blank")
        c.navigate(f"http://127.0.0.1:{self.srv_port}/")
        c.wait_until(
            lambda: c.eval_js("return typeof virtualPianoOpen === 'function' && typeof midiLibSave === 'function' && !!document.querySelector('#main');"),
            timeout=15.0,
            desc="desktop player load for Pass 59 E2E",
        )
        try:
            c.eval_js("window.__bbErrors = []; window.addEventListener('error', e => window.__bbErrors.push(e.message)); window.addEventListener('unhandledrejection', e => window.__bbErrors.push(String(e.reason || 'rejection'))); document.querySelector('#cl')?.click();")
            # 1. Desktop Studio: hotkey leak guard (j/J/repeat j/Space/repeat Space)
            c.page_js("virtualPianoOpen();")
            c.wait_until(
                lambda: c.eval_js("return document.querySelectorAll('#vp_keys .vp_k').length === 61 && !!document.querySelector('#vp_bpm');"),
                timeout=8.0,
                desc="Desktop Piano Studio opened",
            )
            leak = c.page_js("""
              window.__p59PlayHits = 0;
              window.__p59PauseHits = 0;
              const oPlay = ctl.play, oPause = ctl.pause;
              ctl.play = () => { window.__p59PlayHits++; };
              ctl.pause = () => { window.__p59PauseHits++; };
              const wasJump = document.querySelector('#jump')?.classList.contains('show') || false;
              const fire = (type, init) => document.dispatchEvent(new KeyboardEvent(type, { bubbles: true, cancelable: true, ...init }));
              fire('keydown', { key: 'j', code: 'KeyJ' });
              fire('keyup', { key: 'j', code: 'KeyJ' });
              fire('keydown', { key: 'J', code: 'KeyJ', shiftKey: true });
              fire('keyup', { key: 'J', code: 'KeyJ', shiftKey: true });
              fire('keydown', { key: 'j', code: 'KeyJ', repeat: true });
              fire('keyup', { key: 'j', code: 'KeyJ' });
              fire('keydown', { key: ' ', code: 'Space' });
              fire('keydown', { key: ' ', code: 'Space', repeat: true });
              fire('keyup', { key: ' ', code: 'Space' });
              const jumpNow = document.querySelector('#jump')?.classList.contains('show') || false;
              const playHits = window.__p59PlayHits, pauseHits = window.__p59PauseHits;
              ctl.play = oPlay; ctl.pause = oPause;
              return { wasJump, jumpNow, playHits, pauseHits };
            """)
            self.assertFalse(leak["jumpNow"], leak)
            self.assertEqual(leak["playHits"], 0, leak)
            self.assertEqual(leak["pauseHits"], 0, leak)

            # 2. 88-key layout (21..108), numeric BPM = 168, Auto-Play, timeline scrub & roll vertical drag
            studio_act = c.page_js("""
              document.querySelector('#vp_88').click();
              const keys = [...document.querySelectorAll('#vp_keys .vp_k')].map(k => Number(k.dataset.m));
              const bpmIn = document.querySelector('#vp_bpm');
              bpmIn.value = '168';
              bpmIn.dispatchEvent(new Event('input', { bubbles: true }));
              bpmIn.dispatchEvent(new Event('change', { bubbles: true }));
              const noTmpSlider = !document.querySelector('#vp_tmp');
              document.querySelector('#vp_bpm_up')?.click();
              const bpmAfterUp = vpSt.bpm;
              document.querySelector('#vp_bpm_dn')?.click();
              document.querySelector('#vp_play').click();
              return { count: keys.length, lo: Math.min(...keys), hi: Math.max(...keys), has88: document.querySelector('#vp_keys').classList.contains('vp_88'), pressed: document.querySelector('#vp_88').getAttribute('aria-pressed'), bpm: vpSt.bpm, noTmpSlider, bpmAfterUp };
            """)
            self.assertEqual(studio_act["count"], 88, studio_act)
            self.assertEqual(studio_act["lo"], 21, studio_act)
            self.assertEqual(studio_act["hi"], 108, studio_act)
            self.assertTrue(studio_act["has88"], studio_act)
            self.assertEqual(studio_act["pressed"], "true", studio_act)
            self.assertEqual(studio_act["bpm"], 168, studio_act)
            self.assertTrue(studio_act["noTmpSlider"], studio_act)
            self.assertEqual(studio_act["bpmAfterUp"], 173, studio_act)
            c.wait_until(lambda: c.page_js("return midiPl.playing && midiPosSec() > 0.15;"), timeout=5.0, desc="playback advances in Studio")

            scrub_res = c.page_js("""
              const dur = vpSt.timeline.dur;
              const scrub = document.querySelector('#vp_scrub');
              scrub.value = '400';
              scrub.dispatchEvent(new Event('input', { bubbles: true }));
              scrub.dispatchEvent(new Event('change', { bubbles: true }));
              const posAfterSlider = midiPosSec();
              const tCurTxt = document.querySelector('#vp_t_cur')?.textContent || '';
              const tDurTxt = document.querySelector('#vp_t_dur')?.textContent || '';
              const cv = document.querySelector('#vp_roll');
              const r = cv.getBoundingClientRect();
              cv.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, pointerId: 11, clientX: r.left + 80, clientY: r.top + 30 }));
              window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 11, clientX: r.left + 80, clientY: r.top + 95 }));
              const posAfterDrag = midiPosSec();
              window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 11, clientX: r.left + 80, clientY: r.top + 95 }));
              return { dur, posAfterSlider, posAfterDrag, tCurTxt, tDurTxt, playingAfterDrag: midiPl.playing };
            """)
            self.assertGreater(scrub_res["posAfterSlider"], scrub_res["dur"] * 0.25, scrub_res)
            self.assertGreater(scrub_res["posAfterDrag"], scrub_res["posAfterSlider"] + 0.3, scrub_res)
            self.assertRegex(scrub_res["tCurTxt"], r"^\d{2,}:\d{2}$", scrub_res)
            self.assertRegex(scrub_res["tDurTxt"], r"^\d{2,}:\d{2}$", scrub_res)
            self.assertTrue(scrub_res["playingAfterDrag"], scrub_res)

            # 3. Studio -> Stage seamless preservation + screenshot + Stage -> Studio toggle
            c.page_js("document.querySelector('#vp_stage').click();")
            c.wait_until(
                lambda: c.eval_js("return document.body.classList.contains('vpstage') && document.querySelectorAll('#vp_st_keys .vp_k').length === 88;"),
                timeout=8.0,
                desc="Stage 88-key active",
            )
            st_state = c.page_js("""
              return {
                playing: midiPl.playing,
                pos: midiPosSec(),
                keys: document.querySelectorAll('#vp_st_keys .vp_k').length,
                bpm: document.querySelector('#vp_st_bpm')?.value || '',
                hasScrubInBar: !!document.querySelector('.vp_st_bar #vp_st_scrub'),
                hasStudioBtn: !!document.querySelector('#vp_st_studio'),
                sw: document.documentElement.scrollWidth,
                iw: window.innerWidth
              };
            """)
            self.assertTrue(st_state["playing"], st_state)
            self.assertGreater(st_state["pos"], 0.2, st_state)
            self.assertEqual(st_state["keys"], 88, st_state)
            self.assertEqual(st_state["bpm"], "168", st_state)
            self.assertTrue(st_state["hasScrubInBar"], st_state)
            self.assertTrue(st_state["hasStudioBtn"], st_state)
            self.assertLessEqual(st_state["sw"], st_state["iw"], st_state)
            shot_stage88 = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass59_desktop_stage88.png").write_bytes(base64.b64decode(shot_stage88["value"]))

            esc_bpm_res = c.page_js("""
              const stBpm = document.querySelector('#vp_st_bpm');
              stBpm.focus();
              stBpm.value = '245';
              stBpm.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
              return {
                stageStillOn: document.body.classList.contains('vpstage'),
                revertedVal: stBpm.value,
                blurred: document.activeElement !== stBpm
              };
            """)
            self.assertEqual(esc_bpm_res, {"stageStillOn": True, "revertedVal": "168", "blurred": True}, esc_bpm_res)

            esc_patch_res = c.page_js("""
              const stPatch = document.querySelector('#vp_st_patch');
              const origPatch = stPatch.value;
              stPatch.focus();
              stPatch.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
              const afterEsc = {
                stageStillOn: document.body.classList.contains('vpstage'),
                blurred: document.activeElement !== stPatch
              };
              const altOpt = Array.from(stPatch.options).find(o => o.value !== origPatch);
              stPatch.focus();
              if (altOpt) stPatch.value = altOpt.value;
              stPatch.dispatchEvent(new Event('change', { bubbles: true }));
              const afterChange = {
                stageStillOn: document.body.classList.contains('vpstage'),
                blurred: document.activeElement !== stPatch,
                patchUpdated: !altOpt || stPatch.value === altOpt.value
              };
              stPatch.value = origPatch;
              stPatch.dispatchEvent(new Event('change', { bubbles: true }));
              return { afterEsc, afterChange };
            """)
            self.assertEqual(
                esc_patch_res,
                {
                    "afterEsc": {"stageStillOn": True, "blurred": True},
                    "afterChange": {"stageStillOn": True, "blurred": True, "patchUpdated": True},
                },
                esc_patch_res,
            )

            c.page_js("document.querySelector('#vp_st_studio').click();")
            c.wait_until(
                lambda: c.eval_js("return !document.body.classList.contains('vpstage') && document.querySelectorAll('#vp_keys .vp_k').length === 88;"),
                timeout=8.0,
                desc="Return to Studio seamlessly",
            )
            ret_state = c.page_js("""
              const wasPlaying = midiPl.playing;
              const pos = midiPosSec();
              document.querySelector('#vp_play').click();
              document.querySelector('#vp_bpm_reset').click();
              return {
                open: vpSt.open,
                wasPlaying,
                pos,
                keys: document.querySelectorAll('#vp_keys .vp_k').length,
                bpmVal: document.querySelector('#vp_bpm')?.value || '',
                origBpm: vpSt.origBpm,
                tempo: vpSt.tempo,
                playingAfterPause: midiPl.playing
              };
            """)
            self.assertTrue(ret_state["open"], ret_state)
            self.assertTrue(ret_state["wasPlaying"], ret_state)
            self.assertGreater(ret_state["pos"], 0.2, ret_state)
            self.assertEqual(ret_state["keys"], 88, ret_state)
            self.assertEqual(ret_state["bpmVal"], str(ret_state["origBpm"]), ret_state)
            self.assertAlmostEqual(ret_state["tempo"], 1.0, places=4)
            self.assertFalse(ret_state["playingAfterPause"], ret_state)

            # 4. IndexedDB MIDI Library UI: hostile XSS filename -> textContent, inline rename, load, delete + desktop Studio screenshot
            c.page_js("""
              window.__p59Lib = null;
              (async () => {
                const smf = midiBuildSmf({ bpm: 132, title: 'LibTune59', notes: [{ m: 60, beat: 0, dur: 1, v: 0.8 }, { m: 64, beat: 1, dur: 1, v: 0.8 }] });
                await midiLibSave(smf, { filename: '<img src=x onerror=window.__xss=1>Test.mid', name: '<img src=x onerror=window.__xss=1>Test.mid' });
                document.querySelector('#vp_lib_tog').click();
                window.__p59Lib = true;
              })().catch(e => { window.__p59Lib = { err: String(e) }; });
            """)
            c.wait_until(lambda: c.eval_js("return window.__p59Lib && !!document.querySelector('#vp_lib_list .vp_lib_row .vp_lib_name');"), timeout=8.0, desc="MIDI Library row rendered")
            lib_xss = c.eval_js(
                "return {"
                " xss: typeof window.__xss,"
                " imgs: document.querySelectorAll('#vp_lib_box img').length,"
                " txt: document.querySelector('#vp_lib_list .vp_lib_name')?.textContent || '',"
                " sw: document.documentElement.scrollWidth,"
                " iw: window.innerWidth"
                "};"
            )
            self.assertEqual(lib_xss["xss"], "undefined", lib_xss)
            self.assertEqual(lib_xss["imgs"], 0, lib_xss)
            self.assertIn("<img src=x onerror=window.__xss=1>Test.mid", lib_xss["txt"], lib_xss)
            self.assertLessEqual(lib_xss["sw"], lib_xss["iw"], lib_xss)
            shot_studio = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass59_desktop_studio.png").write_bytes(base64.b64decode(shot_studio["value"]))

            c.page_js("""
              const acts = document.querySelector('#vp_lib_list .vp_lib_row .vp_lib_acts');
              [...acts.querySelectorAll('button')].find(b => b.textContent === 'Rename').click();
            """)
            c.wait_until(lambda: c.eval_js("return !!document.querySelector('#vp_lib_list .vp_lib_ren_in');"), timeout=5.0, desc="inline rename input")
            c.page_js("""
              const inp = document.querySelector('#vp_lib_list .vp_lib_ren_in');
              inp.value = 'Renamed Pass 59.mid';
              [...inp.parentElement.querySelectorAll('button')].find(b => b.textContent === 'Save').click();
            """)
            c.wait_until(lambda: c.eval_js("return document.querySelector('#vp_lib_list .vp_lib_name')?.textContent === 'Renamed Pass 59.mid';"), timeout=5.0, desc="renamed MIDI saved")
            c.page_js("""
              const acts = document.querySelector('#vp_lib_list .vp_lib_row .vp_lib_acts');
              [...acts.querySelectorAll('button')].find(b => b.textContent === 'Load').click();
            """)
            c.wait_until(lambda: c.page_js("return vpSt.timeline?.title === 'LibTune59' && vpSt.origBpm === 132 && midiPl.playing;"), timeout=5.0, desc="loaded MIDI from library playing")
            c.page_js("""
              if (midiPl.playing) document.querySelector('#vp_play').click();
              const acts = document.querySelector('#vp_lib_list .vp_lib_row .vp_lib_acts');
              [...acts.querySelectorAll('button')].find(b => b.textContent === 'Delete').click();
            """)
            c.wait_until(lambda: c.eval_js("return !!document.querySelector('#vp_lib_list .vp_lib_empty');"), timeout=5.0, desc="library row deleted")
            c.eval_js("document.querySelector('#cl').click();")

            # 5. Mobile 390x844 Piano Stage + Stage->Studio fit + screenshot
            c.cmd("WebDriver:SetWindowRect", {"width": 390, "height": 844})
            c.wait_until(lambda: c.eval_js("return window.innerWidth <= 400 && document.body.classList.contains('phone');"), timeout=8.0, desc="mobile resize + phone layout")
            c.page_js("vpSt.cozyUser = false; vpSt.full88 = false; vpSetStage(true);")
            c.wait_until(
                lambda: c.eval_js("return document.body.classList.contains('vpstage') && document.querySelectorAll('#vp_st_keys .vp_k').length === 37 && !!document.querySelector('#vp_st_studio');"),
                timeout=8.0,
                desc="Mobile Stage 37-key open",
            )
            mob = c.eval_js(
                "const stu = document.querySelector('#vp_st_studio')?.getBoundingClientRect();"
                "const scb = document.querySelector('.vp_st_bar #vp_st_scrub')?.getBoundingClientRect();"
                "return {"
                " nKeys: document.querySelectorAll('#vp_st_keys .vp_k').length,"
                " rTxt: document.querySelector('#vp_st_range')?.textContent || '',"
                " sw: document.documentElement.scrollWidth,"
                " iw: window.innerWidth,"
                " stuIn: !!stu && stu.width > 20 && stu.right <= window.innerWidth + 1,"
                " scbIn: !!scb && scb.width > 40 && scb.right <= window.innerWidth + 1"
                "};"
            )
            self.assertEqual(mob["nKeys"], 37, mob)
            self.assertEqual(mob["rTxt"], "3-Oct Cozy", mob)
            self.assertLessEqual(mob["sw"], mob["iw"], mob)
            self.assertTrue(mob["stuIn"], mob)
            self.assertTrue(mob["scbIn"], mob)
            shot_mob = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass59_mobile_stage.png").write_bytes(base64.b64decode(shot_mob["value"]))

            c.page_js("document.querySelector('#vp_st_studio').click();")
            c.wait_until(lambda: c.page_js("return !document.body.classList.contains('vpstage') && vpSt.open && !!document.querySelector('#vp_keys');"), timeout=8.0, desc="mobile Stage -> Studio")
            mob_st = c.eval_js("return { sw: document.documentElement.scrollWidth, iw: window.innerWidth, nKeys: document.querySelectorAll('#vp_keys .vp_k').length };")
            self.assertLessEqual(mob_st["sw"], mob_st["iw"], mob_st)
            self.assertEqual(mob_st["nKeys"], 37, mob_st)
            c.eval_js("document.querySelector('#cl')?.click();")
            self.assertEqual(c.eval_js("return window.__bbErrors || [];"), [])
        finally:
            try:
                c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 800})
                c.page_js("""
                    window.__p59Clean = false;
                    (async () => {
                      if (typeof midiStop === 'function') midiStop();
                      if (typeof vpSetStage === 'function' && typeof vpSt === 'object' && vpSt.stage) vpSetStage(false);
                      document.querySelector('#cl')?.click();
                      if (typeof vpSt === 'object' && vpSt) {
                        vpSt.full88 = false; vpSt.cozyUser = false; vpSt.cozy = false; vpSt.libOpen = false;
                        vpSt.open = false; vpSt.stage = false; vpSt.timeline = null; vpSt.lastSmf = null;
                      }
                      if (typeof kvDb === 'function') {
                        const idx = await kvDb('get', 'midilib:index');
                        if (Array.isArray(idx)) for (const it of idx) if (it?.id) await kvDb('del', 'midilib:item:' + it.id);
                        await kvDb('del', 'midilib:index');
                      }
                    })().finally(() => { window.__p59Clean = true; });
                """)
                c.wait_until(lambda: c.eval_js("return window.__p59Clean;"), timeout=6.0, desc="Pass 59 cleanup")
            except Exception:
                pass



    def test_pass60_keytips_and_menu_keyboard_nav_e2e(self):
        import base64

        c = self.client
        c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 800})
        c.navigate("about:blank")
        c.navigate(f"http://127.0.0.1:{self.srv_port}/")
        c.wait_until(
            lambda: c.eval_js("return typeof tipDraw === 'function' && typeof menuClose === 'function' && typeof virtualPianoOpen === 'function' && !!document.querySelector('#main');"),
            timeout=15.0,
            desc="desktop player load for Pass 60 E2E",
        )
        try:
            c.eval_js("window.__bbErrors = []; window.addEventListener('error', e => window.__bbErrors.push(e.message)); window.addEventListener('unhandledrejection', e => window.__bbErrors.push(String(e.reason || 'rejection'))); document.querySelector('#cl')?.click(); document.querySelector('#cl')?.click();")
            c.page_js("localStorage.removeItem('ra_snghelp'); showWin('sng', false);")

            # 1. Alt KeyTips -> 'I' opens Sing (#sng) and indexes its controls
            sng_tips = c.page_js("""
              const fireWinKey = (type, init) => window.dispatchEvent(new KeyboardEvent(type, { bubbles: true, cancelable: true, ...init }));
              fireWinKey('keydown', { key: 'Alt', code: 'AltLeft' });
              fireWinKey('keyup', { key: 'Alt', code: 'AltLeft' });
              const winScope = tips.scope;
              const winBar = document.querySelector('#tips .bar')?.textContent || '';
              fireWinKey('keydown', { key: 'i', code: 'KeyI' });
              return { winScope, winBar, visSng: vis.sng, tipsWin: tips.win };
            """)
            self.assertEqual(sng_tips["winScope"], "wins", sng_tips)
            self.assertIn("I SNG", sng_tips["winBar"], sng_tips)
            self.assertTrue(sng_tips["visSng"], sng_tips)
            self.assertEqual(sng_tips["tipsWin"], "sng", sng_tips)
            c.wait_until(lambda: c.eval_js("return document.querySelector('#tips').classList.contains('show') && document.querySelectorAll('#tips b').length >= 1;"), timeout=5.0, desc="KeyTips badges rendered for #sng")
            # Dismiss #snghelp via KeyTip ('G' on Got it) when present, confirming occluded #s_menu was skipped behind #snghelp, then reopen KeyTips on #sng controls
            help_res = c.page_js("""
              const helpEl = document.querySelector('#snghelp');
              if (helpEl && !helpEl.hidden) {
                const okKey = [...tips.map.entries()].find(([, it]) => it.el?.id === 'sh_ok')?.[0];
                const occludedSmenu = [...tips.map.entries()].some(([, it]) => it.el?.id === 's_menu');
                if (!okKey) throw new Error('sh_ok missing from KeyTips when snghelp is open');
                if (occludedSmenu) throw new Error('occluded s_menu should not appear behind snghelp');
                window.dispatchEvent(new KeyboardEvent('keydown', { key: okKey.toLowerCase(), bubbles: true, cancelable: true }));
                window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Alt', code: 'AltLeft', bubbles: true, cancelable: true }));
                window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Alt', code: 'AltLeft', bubbles: true, cancelable: true }));
                window.dispatchEvent(new KeyboardEvent('keydown', { key: 'i', code: 'KeyI', bubbles: true, cancelable: true }));
                return { hadHelp: true, occludedSmenu };
              }
              return { hadHelp: false };
            """)
            self.assertTrue(help_res.get("hadHelp", True), help_res)
            c.wait_until(lambda: c.eval_js("return document.querySelector('#tips').classList.contains('show') && document.querySelectorAll('#tips b').length >= 6;"), timeout=5.0, desc="KeyTips badges rendered cleanly for #sng bar")
            shot_sng = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass60_desktop_tips_sng.png").write_bytes(base64.b64decode(shot_sng["value"]))

            # Trigger #s_menu via KeyTip key -> #menu opens with KeyTips active, drill submenu, breadcrumb & ArrowLeft return
            smenu_res = c.page_js("""
              const smKey = [...tips.map.entries()].find(([, it]) => it.el?.id === 's_menu')?.[0];
              if (!smKey) throw new Error('missing s_menu KeyTip');
              window.dispatchEvent(new KeyboardEvent('keydown', { key: smKey.toLowerCase(), bubbles: true, cancelable: true }));
              const openedMenu = document.querySelector('#menu').style.display === 'block';
              const scopeAfter = tips.scope;
              const subKey = [...tips.map.entries()].find(([, it]) => it.el?.dataset?.sub === '1')?.[0];
              if (!subKey) throw new Error('missing submenu KeyTip in Sing menu');
              window.dispatchEvent(new KeyboardEvent('keydown', { key: subKey.toLowerCase(), bubbles: true, cancelable: true }));
              const subBread = document.querySelector('#menu .mbread')?.textContent || '';
              const mxRect = document.querySelector('#menu .mx')?.getBoundingClientRect();
              const bcRect = document.querySelector('#menu .mbread')?.getBoundingClientRect();
              window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', code: 'ArrowLeft', bubbles: true, cancelable: true }));
              const backIdx = menuNow.idx;
              const backActive = menuNow.rows[backIdx]?.classList.contains('active') || false;
              window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
              return { openedMenu, scopeAfter, subBread, overlap: mxRect && bcRect ? (bcRect.right > mxRect.left + 1 && bcRect.top < mxRect.bottom) : false, backIdx, backActive, menuOpenAfterEsc: document.querySelector('#menu').style.display, tipsOnAfterEsc: tips.on };
            """)
            self.assertTrue(smenu_res["openedMenu"], smenu_res)
            self.assertEqual(smenu_res["scopeAfter"], "menu", smenu_res)
            self.assertIn(">", smenu_res["subBread"], smenu_res)
            self.assertTrue(smenu_res["backActive"], smenu_res)
            self.assertEqual(smenu_res["menuOpenAfterEsc"], "none", smenu_res)
            self.assertFalse(smenu_res["tipsOnAfterEsc"], smenu_res)

            # 2. shutBy immunity + Alt -> O -> Games & Party submenu + desktop screenshot
            sub_res = c.page_js("""
              const mOpt = document.querySelector('#m_opt');
              mOpt.click();
              mOpt.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
              const shutTargetId = menuNow.shutBy?.id || '';
              window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Alt', code: 'AltLeft', bubbles: true, cancelable: true }));
              window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Alt', code: 'AltLeft', bubbles: true, cancelable: true }));
              window.dispatchEvent(new KeyboardEvent('keydown', { key: 'o', code: 'KeyO', bubbles: true, cancelable: true }));
              const openedAfterShut = document.querySelector('#menu').style.display === 'block';
              const gIdx = menuNow.rows.findIndex(r => (r.querySelector('.ml')?.textContent || '').includes('Games & Party'));
              if (gIdx < 0) throw new Error('Games & Party row missing');
              menuSetActive(gIdx);
              window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', code: 'ArrowRight', bubbles: true, cancelable: true }));
              const bread = document.querySelector('#menu .mbread')?.textContent || '';
              const badges = document.querySelectorAll('#tips b').length;
              const mxR = document.querySelector('#menu .mx')?.getBoundingClientRect();
              const firstCurR = document.querySelector('#menu .mb_cur')?.getBoundingClientRect();
              return { shutTargetId, openedAfterShut, bread, badges, curOverMx: !!(mxR && firstCurR && firstCurR.right > mxR.left), tipsScope: tips.scope };
            """)
            self.assertEqual(sub_res["shutTargetId"], "m_opt", sub_res)
            self.assertTrue(sub_res["openedAfterShut"], sub_res)
            self.assertIn("Games & Party", sub_res["bread"], sub_res)
            self.assertGreater(sub_res["badges"], 2, sub_res)
            self.assertFalse(sub_res["curOverMx"], sub_res)
            self.assertEqual(sub_res["tipsScope"], "menu", sub_res)
            shot_sub = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass60_desktop_menu_sub.png").write_bytes(base64.b64decode(shot_sub["value"]))
            c.page_js("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', code: 'Backspace', bubbles: true, cancelable: true })); window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));")

            # 3. Modal KeyTips in Piano Studio focusing <select> (#vp_patch) + screenshot
            c.page_js("virtualPianoOpen();")
            c.wait_until(lambda: c.eval_js("return !!document.querySelector('#vp_patch') && document.querySelector('#setup').classList.contains('show');"), timeout=8.0, desc="Piano Studio modal open")
            c.page_js("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Alt', code: 'AltLeft', bubbles: true, cancelable: true })); window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Alt', code: 'AltLeft', bubbles: true, cancelable: true }));")
            c.wait_until(lambda: c.page_js("return tips.on && tips.scope === 'modal' && document.querySelectorAll('#tips b').length >= 8;"), timeout=5.0, desc="Modal KeyTips rendered")
            shot_mod = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass60_desktop_modal_tips.png").write_bytes(base64.b64decode(shot_mod["value"]))
            sel_focus = c.page_js("""
              const patchKey = [...tips.map.entries()].find(([, it]) => it.el?.id === 'vp_patch')?.[0];
              if (!patchKey) throw new Error('vp_patch missing from modal KeyTips');
              if (patchKey.length === 2) {
                window.dispatchEvent(new KeyboardEvent('keydown', { key: patchKey[0].toLowerCase(), bubbles: true, cancelable: true }));
                window.dispatchEvent(new KeyboardEvent('keydown', { key: patchKey[1].toLowerCase(), bubbles: true, cancelable: true }));
              } else {
                window.dispatchEvent(new KeyboardEvent('keydown', { key: patchKey.toLowerCase(), bubbles: true, cancelable: true }));
              }
              const activeId = document.activeElement?.id || '';
              document.querySelector('#cl')?.click();
              return { patchKey, activeId, tipsOn: tips.on };
            """)
            self.assertEqual(sel_focus["activeId"], "vp_patch", sel_focus)
            self.assertFalse(sel_focus["tipsOn"], sel_focus)

            # 4. Mobile 390x844 KeyTips + menu submenu breadcrumb fit + screenshot
            c.cmd("WebDriver:SetWindowRect", {"width": 390, "height": 844})
            c.navigate("about:blank")
            c.navigate(f"http://127.0.0.1:{self.srv_port}/?phone=1")
            c.wait_until(lambda: c.page_js("return typeof tipDraw === 'function' && document.body.classList.contains('phone');"), timeout=15.0, desc="phone boot for Pass 60 mobile E2E")
            mob_res = c.page_js("""
              document.querySelector('#cl')?.click();
              document.querySelector('#cl')?.click();
              window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Alt', code: 'AltLeft', bubbles: true, cancelable: true }));
              window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Alt', code: 'AltLeft', bubbles: true, cancelable: true }));
              window.dispatchEvent(new KeyboardEvent('keydown', { key: 'o', code: 'KeyO', bubbles: true, cancelable: true }));
              const thIdx = menuNow.rows.findIndex(r => (r.querySelector('.ml')?.textContent || '').includes('Themes & Skins'));
              if (thIdx < 0) throw new Error('Themes & Skins row missing');
              menuSetActive(thIdx);
              window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', code: 'ArrowRight', bubbles: true, cancelable: true }));
              const barR = document.querySelector('#tips .bar')?.getBoundingClientRect();
              const menuR = document.querySelector('#menu')?.getBoundingClientRect();
              const mxR = document.querySelector('#menu .mx')?.getBoundingClientRect();
              const bcR = document.querySelector('#menu .mb_cur')?.getBoundingClientRect();
              return {
                iw: innerWidth,
                sw: document.documentElement.scrollWidth,
                barLeft: barR?.left ?? -1,
                barRight: barR?.right ?? 999,
                menuLeft: menuR?.left ?? -1,
                menuRight: menuR?.right ?? 999,
                menuBottom: menuR?.bottom ?? 999,
                maxBadgeBottom: Math.max(0, ...[...document.querySelectorAll('#tips b')].map(b => b.getBoundingClientRect().bottom)),
                bread: document.querySelector('#menu .mbread')?.textContent || '',
                curOverMx: !!(mxR && bcR && bcR.right > mxR.left),
                badges: document.querySelectorAll('#tips b').length
              };
            """)
            self.assertLessEqual(mob_res["sw"], mob_res["iw"] + 1, mob_res)
            self.assertGreaterEqual(mob_res["barLeft"], 0, mob_res)
            self.assertLessEqual(mob_res["barRight"], mob_res["iw"] + 1, mob_res)
            self.assertGreaterEqual(mob_res["menuLeft"], 0, mob_res)
            self.assertLessEqual(mob_res["menuRight"], mob_res["iw"] + 1, mob_res)
            self.assertLessEqual(mob_res["maxBadgeBottom"], mob_res["menuBottom"] + 2, mob_res)
            self.assertIn("Themes & Skins", mob_res["bread"], mob_res)
            self.assertFalse(mob_res["curOverMx"], mob_res)
            self.assertGreater(mob_res["badges"], 2, mob_res)
            shot_mob = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass60_mobile_menu_tips.png").write_bytes(base64.b64decode(shot_mob["value"]))
            c.page_js("menuClose(); tipClose();")
            self.assertEqual(c.eval_js("return window.__bbErrors || [];"), [])
        finally:
            try:
                c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 800})
                c.page_js("if(typeof menuClose==='function') menuClose(); if(typeof tipClose==='function') tipClose(); if(typeof closeSetupModal==='function') closeSetupModal(); if(typeof showWin==='function') showWin('sng', false);")
            except Exception:
                pass



    def test_pass61_whoseline_redesign_and_hoedown_midi_e2e(self):
        c = self.client
        import base64

        try:
            c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 800})
            c.navigate("about:blank")
            c.navigate(f"http://127.0.0.1:{self.srv_port}/")
            c.wait_until(
                lambda: c.page_js("return typeof whoselineOpen === 'function' && typeof midiLibSave === 'function';"),
                timeout=15.0,
                desc="boot ready for Pass 61 Whose Line redesign E2E",
            )
            c.eval_js(
                "window.__bbErrors = [];"
                "window.addEventListener('error', e => window.__bbErrors.push(e.message));"
                "window.addEventListener('unhandledrejection', e => window.__bbErrors.push(String(e.reason)));"
                "document.querySelector('#cl')?.click();"
            )

            # 1. Clean fun-first desktop modal: Setup & Music drawers collapsed, big topic card, Round Flow + Buzzer + uncluttered Scoreboard
            c.page_js("whoselineOpen('hoedown');")
            clean_st = c.wait_until(
                lambda: c.eval_js(
                    "const w = document.querySelector('#wl_wrap'), sd = document.querySelector('#wl_setup_drawer'), md = document.querySelector('#wl_music_drawer'), topic = document.querySelector('#wl_topic_txt'), playBtn = document.querySelector('#wl_play_hoedown'), buzz = document.querySelector('#wl_buzz');"
                    "if(!w || !sd || !md || !topic || !playBtn || !buzz) return null;"
                    "return { sdHidden: sd.hidden, mdHidden: md.hidden, topicTxt: topic.textContent, playH: playBtn.getBoundingClientRect().height, buzzTxt: buzz.textContent, sw: w.scrollWidth, cw: w.clientWidth };"
                ),
                timeout=8.0,
                desc="Whose Line fun-first clean desktop initial layout",
            )
            self.assertTrue(clean_st["sdHidden"], clean_st)
            self.assertTrue(clean_st["mdHidden"], clean_st)
            self.assertTrue(len(clean_st["topicTxt"]) > 5, clean_st)
            self.assertGreater(clean_st["playH"], 22, clean_st)
            self.assertLessEqual(clean_st["sw"], clean_st["cw"] + 2, clean_st)
            shot_clean = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass61_desktop_clean.png").write_bytes(base64.b64decode(shot_clean["value"]))

            # 2. Setup drawer toggle + Scoreboard + Music drawer + canonical midilib:* save/select/play/BPM/handoff/delete
            c.eval_js("document.querySelector('#wl_setup_tog').click(); document.querySelector('#wl_pts_1k').click();")
            self.assertFalse(c.eval_js("return document.querySelector('#wl_setup_drawer').hidden;"))
            self.assertIn("2,000", c.eval_js("return document.querySelector('.wl_chip').textContent;"))
            c.eval_js("document.querySelector('#wl_setup_tog').click();")
            self.assertTrue(c.eval_js("return document.querySelector('#wl_setup_drawer').hidden;"))

            c.page_js("""
              window.__p61Saved = null;
              (async () => {
                const smf = midiBuildSmf({
                  bpm: 138,
                  title: 'Hoedown Jig',
                  notes: [
                    { m: 55, beat: 0, dur: 1, v: 0.85 },
                    { m: 67, beat: 1, dur: 1, v: 0.85 },
                    { m: 71, beat: 2, dur: 1, v: 0.85 },
                    { m: 74, beat: 3, dur: 1, v: 0.85 },
                    { m: 79, beat: 4, dur: 2, v: 0.85 }
                  ]
                });
                const res = await midiLibSave(smf, { filename: 'hoedown-jig.mid', tag: 'hoedown' });
                window.__p61Saved = res.entry.id;
              })().catch(e => { window.__p61Saved = { err: String(e) }; });
            """)
            saved_id = c.wait_until(lambda: c.eval_js("return window.__p61Saved;"), timeout=8.0, desc="Pass 61 midiLibSave finished")
            self.assertIsInstance(saved_id, str, saved_id)
            self.assertTrue(saved_id)
            c.eval_js("document.querySelector('#wl_music_tog').click();")
            c.wait_until(
                lambda: c.eval_js(
                    f"const s = document.querySelector('#wl_music_src'); return s && [...s.options].some(o => o.value === 'midilib:{saved_id}');"
                ),
                timeout=6.0,
                desc="canonical midilib item listed in Hoedown music selector",
            )
            c.eval_js(
                f"const s = document.querySelector('#wl_music_src'); s.value = 'midilib:{saved_id}'; s.dispatchEvent(new Event('change', {{ bubbles: true }}));"
            )
            c.wait_until(
                lambda: c.eval_js("return document.querySelector('#wl_music_pill')?.textContent.includes('hoedown-jig.mid') && !document.querySelector('#wl_midi_del').disabled;"),
                timeout=6.0,
                desc="selected hoedown-jig.mid track active",
            )
            c.eval_js("document.querySelector('#wl_play_hoedown').click();")
            c.wait_until(
                lambda: c.page_js("return midiPl.playing && document.querySelectorAll('#wl_beats i.on').length === 1;"),
                timeout=5.0,
                desc="imported Hoedown MIDI playing and driving beat LEDs",
            )
            c.eval_js("const b = document.querySelector('#wl_bpm'); b.value = '172'; b.dispatchEvent(new Event('input', { bubbles: true }));")
            self.assertEqual(c.eval_js("return document.querySelector('#wl_bpm').value;"), "172")
            shot_drawer = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass61_desktop_music_drawer.png").write_bytes(base64.b64decode(shot_drawer["value"]))

            # Handoff to Full Piano Stage carries hoedown-jig.mid + 172 BPM, and shared midiLibList() holds the track
            c.eval_js("document.querySelector('#wl_fullpiano').click();")
            c.wait_until(lambda: c.eval_js("return document.body.classList.contains('vpstage') && !!document.querySelector('#vp_st_title');"), timeout=6.0, desc="Full Piano Stage handoff from Hoedown")
            handoff_info = c.page_js("return { title: document.querySelector('#vp_st_title')?.textContent || '', bpm: vpSt.bpm, fn: vpSt.midiFilename, libs: null };")
            self.assertEqual(handoff_info["bpm"], 172, handoff_info)
            self.assertEqual(handoff_info["fn"], "hoedown-jig.mid", handoff_info)
            c.eval_js("document.querySelector('#vp_st_exit').click();")

            # Re-open Hoedown, confirm shared library lists track, delete cleanly
            c.page_js("whoselineOpen('hoedown');")
            c.wait_until(lambda: c.eval_js("return !!document.querySelector('#wl_music_tog');"), timeout=5.0, desc="reopen Hoedown")
            c.eval_js("document.querySelector('#wl_music_tog').click();")
            c.wait_until(
                lambda: c.eval_js(f"const s = document.querySelector('#wl_music_src'); return s && [...s.options].some(o => o.value === 'midilib:{saved_id}');"),
                timeout=6.0,
                desc="shared MIDI library persisted across Hoedown/Piano",
            )
            c.eval_js(f"const s = document.querySelector('#wl_music_src'); s.value = 'midilib:{saved_id}'; s.dispatchEvent(new Event('change', {{ bubbles: true }}));")
            c.wait_until(lambda: c.eval_js("return !document.querySelector('#wl_midi_del').disabled;"), timeout=5.0, desc="delete button enabled")
            c.eval_js("document.querySelector('#wl_midi_del').click();")
            c.wait_until(
                lambda: c.eval_js(f"const s = document.querySelector('#wl_music_src'); return s && s.value === 'builtin' && ![...s.options].some(o => o.value === 'midilib:{saved_id}');"),
                timeout=6.0,
                desc="Hoedown MIDI delete removed track from shared library",
            )

            # 3. Desktop Stage Mode screenshot
            c.page_js("whoselineOpen('hoedown', { stage: true });")
            c.wait_until(lambda: c.eval_js("return document.body.classList.contains('pgstage-whoseline') && !!document.querySelector('#wl_topic_txt');"), timeout=6.0, desc="Whose Line Stage Mode desktop")
            shot_stage = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass61_desktop_stage.png").write_bytes(base64.b64decode(shot_stage["value"]))
            c.eval_js("document.querySelector('#pg_st_close').click();")
            c.wait_until(lambda: c.eval_js("return !document.body.classList.contains('pgstage');"), timeout=5.0, desc="Stage closed")

            # 4. Mobile 390x844 clean modal + open Music drawer screenshots
            c.cmd("WebDriver:SetWindowRect", {"width": 390, "height": 844})
            c.navigate("about:blank")
            c.navigate(f"http://127.0.0.1:{self.srv_port}/?phone=1")
            c.wait_until(lambda: c.page_js("return typeof whoselineOpen === 'function' && document.body.classList.contains('phone');"), timeout=15.0, desc="phone boot for Pass 61 mobile E2E")
            c.eval_js("window.__bbErrors = []; window.addEventListener('error', e => window.__bbErrors.push(e.message)); window.addEventListener('unhandledrejection', e => window.__bbErrors.push(String(e.reason))); document.querySelector('#cl')?.click();")
            c.page_js("whoselineOpen('hoedown');")
            mob_clean = c.wait_until(
                lambda: c.eval_js(
                    "const w = document.querySelector('#wl_wrap'), sd = document.querySelector('#wl_setup_drawer'), md = document.querySelector('#wl_music_drawer');"
                    "if(!w || !sd || !md) return null;"
                    "return { sdHidden: sd.hidden, mdHidden: md.hidden, sw: w.scrollWidth, cw: w.clientWidth, docSw: document.documentElement.scrollWidth, iw: innerWidth };"
                ),
                timeout=6.0,
                desc="Mobile clean Whose Line metrics",
            )
            self.assertTrue(mob_clean["sdHidden"], mob_clean)
            self.assertTrue(mob_clean["mdHidden"], mob_clean)
            self.assertLessEqual(mob_clean["sw"], mob_clean["cw"] + 2, mob_clean)
            self.assertLessEqual(mob_clean["docSw"], mob_clean["iw"] + 2, mob_clean)
            shot_mob_clean = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass61_mobile_clean.png").write_bytes(base64.b64decode(shot_mob_clean["value"]))

            c.eval_js("document.querySelector('#wl_music_tog').click();")
            mob_drawer = c.wait_until(
                lambda: c.eval_js(
                    "const w = document.querySelector('#wl_wrap'), md = document.querySelector('#wl_music_drawer'), keys = document.querySelector('#wl_keys');"
                    "if(!w || !md || md.hidden || !keys) return null;"
                    "return { sw: w.scrollWidth, cw: w.clientWidth, docSw: document.documentElement.scrollWidth, iw: innerWidth, keysH: keys.getBoundingClientRect().height };"
                ),
                timeout=6.0,
                desc="Mobile open Music drawer metrics",
            )
            self.assertLessEqual(mob_drawer["sw"], mob_drawer["cw"] + 2, mob_drawer)
            self.assertLessEqual(mob_drawer["docSw"], mob_drawer["iw"] + 2, mob_drawer)
            self.assertGreaterEqual(mob_drawer["keysH"], 70, mob_drawer)
            c.eval_js("document.querySelector('#wl_keys').scrollIntoView({ block: 'end' });")
            shot_mob_drawer = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass61_mobile_drawer.png").write_bytes(base64.b64decode(shot_mob_drawer["value"]))

            c.eval_js("document.querySelector('#cl')?.click();")
            self.assertEqual(c.eval_js("return window.__bbErrors || [];"), [])
        finally:
            try:
                c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 800})
                c.page_js("if(typeof resetBonusCleanup==='function') resetBonusCleanup(null); if(typeof midiStop==='function') midiStop(); if(typeof closeSetupModal==='function') closeSetupModal();")
            except Exception:
                pass



    def test_pass62_mugen_characters_cast_grounding_and_import_e2e(self):
        import base64

        c = self.client
        c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 800})
        c.navigate("about:blank")
        c.navigate(f"http://127.0.0.1:{self.srv_port}/")
        c.wait_until(
            lambda: c.eval_js("return typeof mugenStudioOpen === 'function' && typeof mugenDemoChar === 'function' && !!document.querySelector('#main');"),
            timeout=15.0,
            desc="desktop player load for Pass 62 E2E",
        )
        c.eval_js(
            "window.__bbErrors = [];"
            "window.addEventListener('error', e => window.__bbErrors.push(e.message));"
            "window.addEventListener('unhandledrejection', e => window.__bbErrors.push(String(e.reason)));"
            "document.querySelector('#cl')?.click();"
        )
        try:
            # 1. Desktop 1280x800: activate Neon Rooftop -> both demo fighters loaded, grounded on floorY, non-zero pixels, beat trigger
            c.page_js("""
                window.__p62Desk = null;
                (async () => {
                  setFill(true);
                  mgb.frame = 'center'; mgb.voff = 0;
                  await bgUse('mugen', 'demo:neon_rooftop');
                  mugenTick(performance.now() + 60);
                  const cv = document.querySelector('#mgcv'), g = cv.getContext('2d');
                  const dpr = Math.min(2, devicePixelRatio || 1);
                  const gnd = mgb.lib.ground(innerWidth, innerHeight);
                  const cs = mgb.lib.charState();
                  const countBoxNz = r => {
                    const x0 = Math.max(0, Math.round(r.x * dpr)), y0 = Math.max(0, Math.round(r.y * dpr));
                    const w = Math.max(1, Math.min(cv.width - x0, Math.round(r.w * dpr)));
                    const h = Math.max(1, Math.min(cv.height - y0, Math.round(r.h * dpr)));
                    const d = g.getImageData(x0, y0, w, h).data;
                    let nz = 0;
                    for (let i = 0; i < d.length; i += 16) if (d[i + 3] > 0 && (d[i] + d[i + 1] + d[i + 2]) > 20) nz++;
                    return nz;
                  };
                  const nz0 = countBoxNz(cs[0].lastRect), nz1 = countBoxNz(cs[1].lastRect);
                  // Trigger beat hit cleanly
                  mgb.lib.MG.beat = { avg: 0.04, lastAt: 0, count: 0 };
                  mgb.lib.paint(g, innerWidth, innerHeight, performance.now() + 500, { bass: 0.95, playing: true, bpm: 128 });
                  const csBeat = mgb.lib.charState();
                  mgb.lib.triggerChar(0, 'idle'); mgb.lib.triggerChar(1, 'idle');
                  mugenTick(performance.now() + 60);
                  window.__p62Desk = { gnd, cs, nz0, nz1, beatAct0: csBeat[0].actNo, smooth: mgb.lib.MG.blit?.smooth ?? -1 };
                })().catch(e => { window.__p62Desk = { err: String(e) }; });
            """)
            r1 = c.wait_until(lambda: c.eval_js("return window.__p62Desk;"), timeout=15.0, desc="Pass 62 desktop stage + demo cast")
            self.assertNotIn("err", r1, r1)
            self.assertEqual(r1["smooth"], 0, r1)
            self.assertGreater(r1["nz0"], 30, r1)
            self.assertGreater(r1["nz1"], 30, r1)
            self.assertNotEqual(r1["beatAct0"], 0, r1)
            for s in r1["cs"]:
                self.assertTrue(s and s["ok"] and s["enabled"], r1)
                self.assertLessEqual(abs(s["lastRect"]["footY"] - r1["gnd"]["floorY"]), 1.5, r1)
            c.eval_js("document.querySelector('#cl')?.click();")
            shot_stage = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass62_desktop_stage_cast.png").write_bytes(base64.b64decode(shot_stage["value"]))

            # 2. Studio cast controls (toggle, flip, palette, pos X, scale, pose triggers) + Fit All framing grounding
            c.page_js("mugenStudioOpen();")
            c.wait_until(lambda: c.eval_js("return !!document.querySelector('#mgs_cast') && !!document.querySelector('#mgs_c0_pick');"), timeout=6.0, desc="Studio Stage Cast mounted")
            shot_studio = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass62_desktop_studio_cast.png").write_bytes(base64.b64decode(shot_studio["value"]))

            st_res = c.page_js("""
                document.querySelector('#mgs_c1_on').click();
                const p2Hidden = !mgb.cast[1].enabled && !mgb.lib.charState()[1].enabled;
                document.querySelector('#mgs_c1_on').click();
                document.querySelector('#mgs_c0_flip').click();
                document.querySelector('#mgs_c0_pal').click();
                const xIn = document.querySelector('#mgs_c0_x');
                xIn.value = '-96'; xIn.dispatchEvent(new Event('input', { bubbles: true }));
                const scIn = document.querySelector('#mgs_c0_scale');
                scIn.value = '125'; scIn.dispatchEvent(new Event('input', { bubbles: true }));
                const actSel = document.querySelector('#mgs_c0_act');
                actSel.value = 'win'; actSel.dispatchEvent(new Event('change', { bubbles: true }));
                const cs = mgb.lib.charState();
                const lsCast = localStorage.getItem('ra_mgcast');
                document.querySelector('#mgs_frame button[data-frame="fit"]').click();
                mugenTick(performance.now() + 60);
                const fitGnd = mgb.lib.ground(innerWidth, innerHeight);
                const fitCs = mgb.lib.charState();
                document.querySelector('#cl').click();
                return { p2Hidden, cs0: cs[0], lsCast, fitGnd, fitCs };
            """)
            self.assertTrue(st_res["p2Hidden"], st_res)
            self.assertTrue(st_res["cs0"]["flip"], st_res)
            self.assertEqual(st_res["cs0"]["palIdx"], 1, st_res)
            self.assertEqual(st_res["cs0"]["x"], -96, st_res)
            self.assertAlmostEqual(st_res["cs0"]["scale"], 1.25, places=2)
            self.assertEqual(st_res["cs0"]["actNo"], 180, st_res)
            self.assertIn("beat_breaker", st_res["lsCast"], st_res)
            for s in st_res["fitCs"]:
                self.assertLessEqual(abs(s["lastRect"]["footY"] - st_res["fitGnd"]["floorY"]), 1.5, st_res)
            shot_fit = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass62_desktop_fit_cast.png").write_bytes(base64.b64decode(shot_fit["value"]))

            # 3. Client-side .zip character import (SFF v1 PCX + .act + ignored .cns + traversal rejection) + delete cleanup
            c.page_js("""
                window.__p62Zip = null;
                (async () => {
                  const mkPcx = (w, h, pxIdx, rgb) => {
                    const len = 128 + w * h + (rgb ? 768 : 0);
                    const pc = new Uint8Array(len), dv = new DataView(pc.buffer);
                    pc[0] = 10; pc[1] = 5; pc[2] = 0; pc[3] = 8;
                    dv.setUint16(8, w - 1, true); dv.setUint16(10, h - 1, true);
                    pc[65] = 1; dv.setUint16(66, w, true);
                    pc.fill(pxIdx, 128, 128 + w * h);
                    if (rgb) for (let i = 0; i < 256; i++) { const o = len - 768 + i * 3; pc[o] = rgb[i * 3]; pc[o + 1] = rgb[i * 3 + 1]; pc[o + 2] = rgb[i * 3 + 2]; }
                    return pc;
                  };
                  const p1 = new Uint8Array(768); p1[3] = 20; p1[4] = 240; p1[5] = 120;
                  const p2 = new Uint8Array(768); p2[3] = 250; p2[4] = 90; p2[5] = 200;
                  const mkAct = rgb => { const a = new Uint8Array(768); for (let i = 0; i < 256; i++) { const o = (255 - i) * 3; a[o] = rgb[i * 3]; a[o + 1] = rgb[i * 3 + 1]; a[o + 2] = rgb[i * 3 + 2]; } return a; };
                  const pc0 = mkPcx(24, 48, 1, p1);
                  const sff = new Uint8Array(512 + 32 + pc0.length), dv = new DataView(sff.buffer);
                  'ElecbyteSpr\\0'.split('').forEach((ch, idx) => sff[idx] = ch.charCodeAt(0));
                  sff[15] = 1; dv.setUint32(20, 1, true); dv.setUint32(24, 512, true);
                  dv.setUint32(512, 0, true); dv.setUint32(516, pc0.length, true); dv.setInt16(520, 12, true); dv.setInt16(522, 48, true);
                  sff.set(pc0, 544);
                  const zip = wszBuildZip([
                    { name: 'e2efighter/f.def', data: '[Info]\\nname="E2E Fighter"\\n[Files]\\nsprite=f.sff\\nanim=f.air\\npal1=p1.act\\npal2=p2.act\\ncmd=f.cmd\\n' },
                    { name: 'e2efighter/f.air', data: '[Begin Action 0]\\n0,0, 0,0, 8\\n' },
                    { name: 'e2efighter/f.sff', data: sff },
                    { name: 'e2efighter/p1.act', data: mkAct(p1) },
                    { name: 'e2efighter/p2.act', data: mkAct(p2) },
                    { name: 'e2efighter/evil.cns', data: '[Statedef -2]\\n' },
                    { name: '../evil.def', data: '[Info]\\n' }
                  ]);
                  const file = new File([zip], 'E2EZipFighter.zip', { type: 'application/zip' });
                  const addRes = await mugenCharAddZip(file, 0);
                  const savedRec = await kvDb('get', 'mugenchar:E2EZipFighter');
                  const cs = mgb.lib.charState()[0];
                  await mugenCharDelete('E2EZipFighter');
                  const afterDel = await kvDb('get', 'mugenchar:E2EZipFighter');
                  window.__p62Zip = { addRes, hasRec: !!savedRec, csVer: cs?.ver, csPal: cs?.palCount, csIgn: cs?.ignoredScripts, afterDel };
                })().catch(e => { window.__p62Zip = { err: String(e) }; });
            """)
            zr = c.wait_until(lambda: c.eval_js("return window.__p62Zip;"), timeout=12.0, desc="Pass 62 zip character import + cleanup")
            self.assertNotIn("err", zr, zr)
            self.assertTrue(zr["addRes"] and zr["addRes"]["ok"] and zr["hasRec"], zr)
            self.assertEqual(zr["csVer"], 1, zr)
            self.assertEqual(zr["csPal"], 2, zr)
            self.assertEqual(zr["csIgn"], ["cmd"], zr)
            self.assertIsNone(zr["afterDel"], zr)

            # 4. Mobile 390x844: grounded cast + Stage Studio zero horizontal overflow
            c.cmd("WebDriver:SetWindowRect", {"width": 390, "height": 844})
            c.wait_until(lambda: c.eval_js("return innerWidth === 390 && innerHeight === 844;"), timeout=5.0, desc="resize 390x844")
            c.page_js("""
                mgb.frame = 'center'; mgb.voff = 0;
                document.querySelector('#mgs_c_reset')?.click();
                mugenApplyPrefs();
                mugenTick(performance.now() + 60);
                window.__p62MobGnd = { gnd: mgb.lib.ground(innerWidth, innerHeight), cs: mgb.lib.charState() };
                mugenStudioOpen();
            """)
            c.wait_until(lambda: c.eval_js("return !!document.querySelector('#mgs_slot_1');"), timeout=6.0, desc="Mobile Stage Cast mounted")
            mob_res = c.page_js("""
                document.querySelector('#mgs_cast').scrollIntoView({ block: 'center' });
                const iw = innerWidth, docSw = document.documentElement.scrollWidth;
                const rights = {};
                for (const sel of ['#setup .dlg', '#mgs_cast', '#mgs_slot_0', '#mgs_slot_1', '#mgs_c0_pick', '#mgs_c1_pick']) {
                  const el = document.querySelector(sel);
                  rights[sel] = el ? Math.round(el.getBoundingClientRect().right) : 9999;
                }
                return { iw, docSw, rights, mg: window.__p62MobGnd };
            """)
            self.assertLessEqual(mob_res["docSw"], mob_res["iw"] + 1, mob_res)
            for k, r in mob_res["rights"].items():
                self.assertLessEqual(r, mob_res["iw"] + 1, (k, mob_res))
            for s in mob_res["mg"]["cs"]:
                self.assertLessEqual(abs(s["lastRect"]["footY"] - mob_res["mg"]["gnd"]["floorY"]), 1.5, mob_res)
            shot_mob = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass62_mobile_studio_cast.png").write_bytes(base64.b64decode(shot_mob["value"]))
            c.eval_js("document.querySelector('#cl')?.click();")
            self.assertEqual(c.eval_js("return window.__bbErrors || [];"), [])
        finally:
            try:
                c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 800})
                c.page_js("""
                    window.__p62Clean = false;
                    (async () => {
                      if(typeof resetBonusCleanup==='function') resetBonusCleanup(null);
                      if(typeof closeSetupModal==='function') closeSetupModal();
                      if(typeof setFill==='function') setFill(false);
                      if(typeof setWall==='function') setWall(false);
                      if(typeof bgUse==='function') await bgUse('milk');
                      if(typeof mugenUse==='function') await mugenUse('');
                      if(typeof kvDb==='function') await kvDb('del', 'mugenchar:E2EZipFighter');
                      mgb.frame = 'center'; mgb.voff = 0; mgb.charList = [];
                      mgb.cast = MUGEN_DEFAULT_CAST.map(s => ({ ...s }));
                      localStorage.removeItem('ra_mgcast'); localStorage.removeItem('ra_mgchars');
                      localStorage.removeItem('ra_mgframe'); localStorage.removeItem('ra_mgvoff');
                      localStorage.removeItem('ra_mgstage'); localStorage.removeItem('ra_bg');
                    })().finally(() => { window.__p62Clean = true; });
                """)
                c.wait_until(lambda: c.eval_js("return window.__p62Clean;"), timeout=5.0, desc="Pass 62 cleanup")
            except Exception:
                pass



    def test_pass63_photos_scrapbook_studio_fx_and_cadence_e2e(self):
        import base64, pathlib
        c = self.client
        c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 800})
        c.navigate(f"http://127.0.0.1:{self.srv_port}/")
        c.wait_until(
            lambda: c.eval_js(
                "return innerWidth === 1280 && innerHeight === 800 && !document.body.classList.contains('phone') "
                "&& typeof photoStudioOpen === 'function' && typeof photoLoadDemoScrapbook === 'function' && !!document.querySelector('#setup');"
            ),
            timeout=15.0,
            desc="Pass 63 photo API ready",
        )
        c.eval_js(
            "window.__bbErrors = [];"
            "window.addEventListener('error', e => window.__bbErrors.push(e.message || String(e)));"
            "window.addEventListener('unhandledrejection', e => window.__bbErrors.push(String(e.reason)));"
        )
        c.eval_js("document.querySelector('#cl')?.click();")

        try:
            # 1. Fresh boot LS hygiene check (zero eager ra_ph* writes)
            ls_init = c.eval_js(
                "return ['ra_phlayout','ra_phfx','ra_phtrans','ra_phbook'].map(k => localStorage.getItem(k));"
            )
            self.assertEqual(ls_init, [None, None, None, None], ls_init)

            # 2. Open Photos & Scrapbook Studio + Load Demo Scrapbook + capture desktop Studio screenshot
            c.page_js("photoStudioOpen();")
            c.wait_until(
                lambda: c.eval_js("return !!document.querySelector('#setup.show #phs_wrap') && !!document.querySelector('#phs_demo');"),
                timeout=6.0,
                desc="Pass 63 Studio mounted",
            )
            c.eval_js("document.querySelector('#phs_demo').click();")
            c.wait_until(
                lambda: c.eval_js("return document.body.classList.contains('phbg') && backdropInfo().total === 4 && document.querySelectorAll('#phs_roll .phs_thumb').length === 4;"),
                timeout=8.0,
                desc="Pass 63 demo scrapbook loaded",
            )

            # Switch to polaroid inside Studio so mini-preview shows polaroid collage too
            c.eval_js("document.querySelector('#phs_layouts button[data-val=\"polaroid\"]')?.click();")
            c.wait_until(
                lambda: c.eval_js(
                    "const st = [...document.querySelectorAll('#phstage img')];"
                    "const pv = [...document.querySelectorAll('#phs_prev_stage img')];"
                    "return document.querySelector('#phbg')?.dataset.layout === 'polaroid' && st.length === 4 && pv.length === 4 "
                    "&& st.every(i => i.complete && i.naturalWidth > 0) && pv.every(i => i.complete && i.naturalWidth > 0);"
                ),
                timeout=6.0,
                desc="Polaroid layout rendered in stage and mini-preview",
            )
            shot_studio = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass63_desktop_studio.png").write_bytes(base64.b64decode(shot_studio["value"]))

            # Verify auto-advance inside Studio updates .on in place without wiping #phs_roll or resetting scrollTop
            c.page_js("""
                window.__p63TickPres = (() => {
                  const roll = document.querySelector('#phs_roll');
                  const thumb0 = roll?.children[0] || null;
                  const chip0 = document.querySelector('#phs_layouts button') || null;
                  const prevMax = roll ? roll.style.maxHeight : '';
                  if (roll) { roll.style.maxHeight = '32px'; roll.scrollTop = 24; }
                  const stBefore = roll ? roll.scrollTop : 0;
                  const iBefore = ph.i;
                  photoShow(1, { auto: true });
                  const sameThumb = !!(thumb0 && roll?.children[0] === thumb0);
                  const sameChip = !!(chip0 && document.querySelector('#phs_layouts button') === chip0);
                  const stAfter = roll ? roll.scrollTop : -1;
                  const activeOn = !!roll?.children[ph.i]?.classList.contains('on') && !roll?.children[iBefore]?.classList.contains('on');
                  if (roll) roll.style.maxHeight = prevMax;
                  return { sameThumb, sameChip, stBefore, stAfter, iBefore, iAfter: ph.i, activeOn };
                })();
            """)
            tick_pres = c.wait_until(lambda: c.eval_js("return window.__p63TickPres;"), timeout=5.0, desc="Pass 63 Studio tick preservation")
            self.assertTrue(tick_pres["sameThumb"], tick_pres)
            self.assertTrue(tick_pres["sameChip"], tick_pres)
            self.assertGreater(tick_pres["stBefore"], 0, tick_pres)
            self.assertEqual(tick_pres["stAfter"], tick_pres["stBefore"], tick_pres)
            self.assertTrue(tick_pres["activeOn"], tick_pres)

            c.eval_js("document.querySelector('#cl')?.click();")
            c.wait_until(lambda: c.eval_js("return !document.querySelector('#setup.show');"), timeout=4.0, desc="Close studio")
            shot_polaroid = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass63_desktop_polaroid.png").write_bytes(base64.b64decode(shot_polaroid["value"]))

            # 3. Verify pinboard, grid, filmstrip (+ VHS FX in Fill), and single layouts + FX/Transitions/KB/Beat pulse
            c.eval_js("photoSetLayout('pinboard', true);")
            c.wait_until(
                lambda: c.eval_js(
                    "const imgs = [...document.querySelectorAll('#phstage .ph_pinboard img')];"
                    "return imgs.length === 4 && imgs.every(i => i.complete && i.naturalWidth > 0);"
                ),
                timeout=5.0,
                desc="Pinboard layout cards decoded",
            )
            c.eval_js("photoSetLayout('grid', true);")
            c.wait_until(
                lambda: c.eval_js(
                    "const imgs = [...document.querySelectorAll('#phstage .ph_grid img')];"
                    "return imgs.length === 4 && imgs.every(i => i.complete && i.naturalWidth > 0);"
                ),
                timeout=5.0,
                desc="Grid layout cards decoded",
            )
            c.eval_js("setFill(true); fsHudShow(true); photoSetLayout('filmstrip', true); photoSetFx('vhs', true);")
            c.wait_until(
                lambda: c.eval_js(
                    "const imgs = [...document.querySelectorAll('#phstage .ph_film_track .ph_filmstrip img')];"
                    "return document.querySelector('#phbg')?.dataset.fx === 'vhs' && imgs.length === 4 && imgs.every(i => i.complete && i.naturalWidth > 0);"
                ),
                timeout=5.0,
                desc="Filmstrip + VHS layout decoded",
            )
            shot_filmstrip = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass63_desktop_filmstrip_vhs.png").write_bytes(base64.b64decode(shot_filmstrip["value"]))
            c.eval_js("setFill(false);")

            # FX, transitions, Ken Burns, faster cadences, beat pulse, and single layout
            c.page_js("""
                window.__p63Fx = (() => {
                  const fxs = ['film','vhs','crt','duotone','vignette'].map(f => { photoSetFx(f, true); return document.querySelector('#phbg').dataset.fx; });
                  const trs = ['zoom','slide','flash'].map(t => { photoSetTrans(t, true); return document.querySelector('#phbg').dataset.trans; });
                  photoSetKenBurns(false, true); const kb0 = document.querySelector('#phbg').dataset.kb;
                  photoSetKenBurns(true, true); const kb1 = document.querySelector('#phbg').dataset.kb;
                  photoSetEvery(3, true); const fast3 = document.querySelector('#phbg').dataset.fast;
                  photoSetEvery('beat', true); const fastBeat = document.querySelector('#phbg').dataset.fast;
                  photoSetEvery(-1, true); const fastMan = document.querySelector('#phbg').dataset.fast;
                  photoSetPulse('strong', true); bass = 0.92; calm = false; const pVal = photoUpdatePulse();
                  const cssPulse = parseFloat(document.querySelector('#phbg').style.getPropertyValue('--ph-pulse') || '0');
                  bass = 0; photoSetFx('none', true); photoSetLayout('single', true);
                  return { fxs, trs, kb0, kb1, fast3, fastBeat, fastMan, pVal, cssPulse, stageKids: document.querySelector('#phstage').children.length };
                })();
            """)
            fx_check = c.wait_until(lambda: c.eval_js("return window.__p63Fx;"), timeout=5.0, desc="Pass 63 FX and beat pulse check")
            self.assertEqual(fx_check["fxs"], ["film", "vhs", "crt", "duotone", "vignette"], fx_check)
            self.assertEqual(fx_check["trs"], ["zoom", "slide", "flash"], fx_check)
            self.assertEqual(fx_check["kb0"], "0", fx_check)
            self.assertEqual(fx_check["kb1"], "1", fx_check)
            self.assertEqual((fx_check["fast3"], fx_check["fastBeat"], fx_check["fastMan"]), ("1", "1", "0"), fx_check)
            self.assertGreater(fx_check["pVal"], 0.1, fx_check)
            self.assertGreater(fx_check["cssPulse"], 0.1, fx_check)
            self.assertEqual(fx_check["stageKids"], 0, fx_check)
            c.wait_until(
                lambda: c.eval_js(
                    "const onImgs = [...document.querySelectorAll('#phbg > img.on')];"
                    "return onImgs.length === 1 && onImgs[0].complete && onImgs[0].naturalWidth > 0;"
                ),
                timeout=5.0,
                desc="Single layout active image ready",
            )

            # 4. Saved scrapbooks CRUD, XSS-safe caption, and real-browser SVG block
            c.page_js("""
                window.__p63Crud = null;
                (async () => {
                  const waitCond = async (fn, ms = 4000) => {
                    const end = performance.now() + ms;
                    while (performance.now() < end) {
                      if (fn()) return true;
                      await new Promise(r => setTimeout(r, 25));
                    }
                    throw new Error('Timed out polling Pass 63 CRUD');
                  };
                  photoSetLayout('polaroid', true);
                  photoStudioOpen();
                  await waitCond(() => !!document.querySelector('#phs_book_name'));
                  document.querySelector('#phs_book_name').value = 'Roadtrip 63';
                  document.querySelector('#phs_book_save').click();
                  await waitCond(() => ph.bookId !== 'default' && ph.books.length === 1);
                  const savedId = ph.bookId;

                  document.querySelector('#phs_cap_in').value = '<script>x</script> Sunset';
                  document.querySelector('#phs_cap_save').click();
                  await waitCond(() => document.querySelector('#phs_msg')?.textContent === 'Caption updated' && ph.meta[Math.max(0, ph.i)]?.caption === '<script>x</script> Sunset');
                  const xssCapText = document.querySelector('#phstage .ph_hero .ph_cap')?.textContent || '';
                  const injectedScripts = document.querySelectorAll('#phstage script').length;

                  document.querySelector('#phs_book_name').value = 'Neon Album';
                  document.querySelector('#phs_book_ren').click();
                  await waitCond(() => ph.books[0]?.name === 'Neon Album');
                  const renamed = ph.books[0]?.name;

                  await photoUseBook('default');
                  const backDef = ph.bookId;
                  await photoUseBook(savedId);
                  const backSaved = ph.bookId;
                  document.querySelector('#phs_book_del').click();
                  await waitCond(() => ph.bookId === 'default' && ph.books.length === 0);
                  document.querySelector('#cl')?.click();

                  const svgBlob = new Blob(['<svg xmlns="http://www.w3.org/2000/svg"></svg>'], { type: 'image/svg+xml' });
                  const spoofBlob = new Blob(['<?xml version="1.0"?><svg onload="alert(1)"/>'], { type: 'image/png' });
                  const rej = await photoAdd([svgBlob, spoofBlob]);
                  window.__p63Crud = { savedId, xssCapText, injectedScripts, renamed, backDef, backSaved, afterDelBooks: ph.books.length, rej };
                })().catch(e => { window.__p63Crud = { err: String(e) }; });
            """)
            crud = c.wait_until(lambda: c.eval_js("return window.__p63Crud;"), timeout=12.0, desc="Pass 63 scrapbook CRUD and SVG block")
            self.assertNotIn("err", crud, crud)
            self.assertEqual(crud["xssCapText"], "<script>x</script> Sunset", crud)
            self.assertEqual(crud["injectedScripts"], 0, crud)
            self.assertEqual(crud["renamed"], "Neon Album", crud)
            self.assertEqual(crud["backDef"], "default", crud)
            self.assertEqual(crud["backSaved"], crud["savedId"], crud)
            self.assertEqual(crud["afterDelBooks"], 0, crud)
            self.assertEqual((crud["rej"]["ok"], crud["rej"]["added"], crud["rej"]["rejected"]), (False, 0, 2), crud)

            # 5. Unified #wall swipe & #fs_hud #fs_menu Studio entry
            c.page_js("""
                window.__p63Sw = (() => {
                  setFill(true); photoSetLayout('polaroid', true); fsHudShow(true);
                  const i0 = ph.i;
                  const wall = document.querySelector('#wall');
                  wall.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'mouse', button: 0, pointerId: 31, clientX: 520, clientY: 320, bubbles: true }));
                  window.dispatchEvent(new PointerEvent('pointerup', { pointerType: 'mouse', button: 0, pointerId: 31, clientX: 220, clientY: 324, bubbles: true }));
                  const i1 = ph.i;
                  const toastTxt = document.querySelector('#bg_toast')?.textContent || '';
                  document.querySelector('#fs_menu')?.click();
                  const menuItems = [...document.querySelectorAll('#menu .mi')].map(el => el.textContent.trim());
                  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
                  setFill(false);
                  return { i0, i1, toastTxt, menuItems, swipeBound: !!wall._bgSwipeBound };
                })();
            """)
            sw = c.wait_until(lambda: c.eval_js("return window.__p63Sw;"), timeout=5.0, desc="Pass 63 unified swipe and HUD menu")
            self.assertNotEqual(sw["i0"], sw["i1"], sw)
            self.assertIn("Photo ", sw["toastTxt"], sw)
            self.assertTrue(any("Photos & Scrapbook Studio..." in x for x in sw["menuItems"]), sw)
            self.assertTrue(sw["swipeBound"], sw)

            # 6. Mobile 390x844 Pinboard backdrop + Studio modal zero horizontal overflow
            c.cmd("WebDriver:SetWindowRect", {"width": 390, "height": 844})
            c.wait_until(
                lambda: c.eval_js("return innerWidth === 390 && innerHeight === 844 && document.body.classList.contains('phone') && !!document.querySelector('#phonebar');"),
                timeout=6.0,
                desc="Pass 63 resize to 390x844 phone layout",
            )
            c.eval_js("photoSetLayout('pinboard', true); photoSetFx('film', true); setWall(true);")
            c.wait_until(
                lambda: c.eval_js(
                    "const imgs = [...document.querySelectorAll('#phstage .ph_pinboard img')];"
                    "return document.querySelector('#phbg')?.dataset.layout === 'pinboard' && imgs.length === 4 && imgs.every(i => i.complete && i.naturalWidth > 0);"
                ),
                timeout=5.0,
                desc="Mobile pinboard cards decoded",
            )
            mob_pin = c.eval_js("return { sw: document.documentElement.scrollWidth, iw: window.innerWidth };")
            self.assertLessEqual(mob_pin["sw"], mob_pin["iw"] + 1, mob_pin)
            shot_mob_pin = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass63_mobile_pinboard.png").write_bytes(base64.b64decode(shot_mob_pin["value"]))

            c.page_js("photoStudioOpen();")
            c.wait_until(
                lambda: c.eval_js("return !!document.querySelector('#setup.show #phs_wrap') && document.querySelectorAll('#phs_roll .phs_thumb').length === 4;"),
                timeout=6.0,
                desc="Mobile Studio opened",
            )
            mob_st = c.eval_js(
                "const rDlg = document.querySelector('#setup .dlg')?.getBoundingClientRect();"
                "const rWrap = document.querySelector('#phs_wrap')?.getBoundingClientRect();"
                "return { sw: document.documentElement.scrollWidth, iw: window.innerWidth, dlgR: rDlg ? Math.round(rDlg.right) : 9999, wrapR: rWrap ? Math.round(rWrap.right) : 9999 };"
            )
            self.assertLessEqual(mob_st["sw"], mob_st["iw"] + 1, mob_st)
            self.assertLessEqual(mob_st["dlgR"], mob_st["iw"] + 1, mob_st)
            self.assertLessEqual(mob_st["wrapR"], mob_st["iw"] + 1, mob_st)
            shot_mob_st = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass63_mobile_studio.png").write_bytes(base64.b64decode(shot_mob_st["value"]))

            self.assertEqual(c.eval_js("return window.__bbErrors || [];"), [])
        finally:
            try:
                c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
                c.page_js("""
                    window.__p63Clean = false;
                    (async () => {
                      document.querySelector('#cl')?.click();
                      if (typeof setFill === 'function') setFill(false);
                      if (typeof setWall === 'function') setWall(false);
                      if (typeof bgUse === 'function') await bgUse('milk');
                      if (typeof photoSetLayout === 'function') photoSetLayout('single', true);
                      if (typeof photoSetFx === 'function') photoSetFx('none', true);
                      if (typeof photoForgetAll === 'function') await photoForgetAll();
                      for (const k of ['ra_bg','ra_phn','ra_phevery','ra_phlayout','ra_phfx','ra_phtrans','ra_phpulse','ra_phkb','ra_phbright','ra_phshuf','ra_phbook']) {
                        localStorage.removeItem(k);
                      }
                    })().finally(() => { window.__p63Clean = true; });
                """)
                c.wait_until(lambda: c.eval_js("return window.__p63Clean;"), timeout=5.0, desc="Pass 63 cleanup")
            except Exception:
                pass



    def test_pass64_area_zip_eggs_bluebox_and_map_e2e(self):
        """Pass 64: Expanded area/ZIP eggs, Blue Box Hint & tally, Area Map zoomed ZIP pins & mobile check."""
        import base64, pathlib
        c = self.client
        c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 800})
        c.navigate("about:blank")
        c.navigate(f"http://127.0.0.1:{self.srv_port}/")
        c.wait_until(
            lambda: c.page_js("return typeof blueBox === 'function' && typeof blueDiscoveryStats === 'function' && !!document.querySelector('#main');"),
            timeout=15.0,
            desc="desktop boot for Pass 64 area/zip E2E",
        )
        try:
            c.eval_js(
                "window.__bbErrors = [];"
                "window.addEventListener('error', e => window.__bbErrors.push(e.message));"
                "window.addEventListener('unhandledrejection', e => window.__bbErrors.push(String(e.reason || 'rejection')));"
                "for (const k of ['ra_codes','ra_found','ra_notes','ra_amroute','ra_dialled','ra_faq']) localStorage.removeItem(k);"
                "document.querySelector('#cl')?.click();"
            )
            c.page_js("if (typeof am === 'object') { am.route = []; am.z = 1; am.cx = 0.5; am.cy = 0.5; am.said = ''; }")
            c.page_js("blueBox();")
            bb_init = c.wait_until(
                lambda: c.eval_js(
                    "const t = document.querySelector('#bb_tally span')?.textContent || '';"
                    "return document.querySelector('#setup.show #bb_hint') && t.includes('0/84 AREA') ? { tally: t, hasHint: true } : null;"
                ),
                timeout=6.0,
                desc="Pass 64 Blue Box open with tally and Hint button",
            )
            self.assertIn("0/60 ZIP", bb_init["tally"], bb_init)

            # Click Hint twice to verify discovery leads populate lore & notes cleanly
            c.eval_js("document.querySelector('#bb_hint').click();")
            hint1 = c.eval_js("return document.querySelector('#bb_lore')?.textContent || '';")
            c.eval_js("document.querySelector('#bb_hint').click();")
            hint2 = c.eval_js("return document.querySelector('#bb_lore')?.textContent || '';")
            self.assertIn("Binder ", hint1, hint1)
            self.assertIn("Binder ", hint2, hint2)
            self.assertNotEqual(hint1, hint2)

            # Dial 718, 212, 570 + ZIPs 11206, 10003, 18503 cleanly on Blue Box keypad
            dial_res = c.page_js("""
                const dial = digits => {
                  document.querySelector('#bb_26').click();
                  document.querySelector('#setupBody .pad [data-k="KP"]').click();
                  for (const ch of digits) document.querySelector(`#setupBody .pad [data-k="${ch}"]`).click();
                  document.querySelector('#setupBody .pad [data-k="ST"]').click();
                };
                dial('718');
                const lcd718 = document.querySelector('#bb_lcd')?.textContent || '';
                const lore718 = document.querySelector('#bb_lore')?.textContent || '';
                const hasMap = !!document.querySelector('#bb_map');
                dial('212');
                dial('570');
                dial('11206');
                dial('10003');
                dial('18503');
                const lcdZip = document.querySelector('#bb_lcd')?.textContent || '';
                const loreZip = document.querySelector('#bb_lore')?.textContent || '';
                const tallyAfter = document.querySelector('#bb_tally span')?.textContent || '';
                return { lcd718, lore718, hasMap, lcdZip, loreZip, tallyAfter };
            """)
            self.assertIn("CONNECTED", dial_res["lcd718"], dial_res)
            self.assertIn("Outer boroughs, 718.", dial_res["lore718"], dial_res)
            self.assertTrue(dial_res["hasMap"], dial_res)
            self.assertIn("CONNECTED", dial_res["lcdZip"], dial_res)
            self.assertIn("Scranton, 18503", dial_res["loreZip"], dial_res)
            self.assertIn("3/84 AREA - 3/60 ZIP", dial_res["tallyAfter"], dial_res)

            shot_bb = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass64_desktop_bluebox.png").write_bytes(base64.b64decode(shot_bb["value"]))

            # Open Area Code Map -> verify overview advertises ZIPs at 4x zoom
            c.eval_js("document.querySelector('#bb_map').click();")
            am_over = c.wait_until(
                lambda: c.eval_js(
                    "const st = document.querySelector('#amstat')?.textContent || '';"
                    "return document.querySelector('#amap')?.style.display !== 'none' && st.includes('ZIP AT 4X ZOOM') ? { st } : null;"
                ),
                timeout=6.0,
                desc="Area Map overview shows ZIP AT 4X ZOOM status",
            )
            self.assertIn("3 ON THE MAP (3 ZIP AT 4X ZOOM)", am_over["st"], am_over)
            shot_am1 = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass64_desktop_amap_overview.png").write_bytes(base64.b64decode(shot_am1["value"]))

            # Zoom 8x into NYC -> verify zoomed ZIP pins appear, build route, and confirm non-blank canvas
            c.page_js("amZoomTo('212', 8);")
            am_zoom = c.wait_until(
                lambda: c.page_js(
                    "const st = document.querySelector('#amstat')?.textContent || '';"
                    "const zItems = (am.items || []).filter(it => it.zip).map(it => it.id);"
                    "return st.includes('AREA +') && zItems.includes('z:10003') ? { st, zItems } : null;"
                ),
                timeout=6.0,
                desc="Area Map zoomed NYC ZIP pins rendered",
            )
            self.assertIn("3 AREA + 3 ZIP ON MAP", am_zoom["st"], am_zoom)
            self.assertIn("z:11206", am_zoom["zItems"], am_zoom)
            route_ok = c.page_js(
                "am.route = ['212', 'z:10003', 'z:11206']; amDraw();"
                "const cv = document.querySelector('#amcv');"
                "const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;"
                "let warm = 0; for(let i = 0; i < d.length; i += 40) if(d[i] > 200 && d[i+1] > 140) warm++;"
                "return { st: document.querySelector('#amstat')?.textContent || '', warm };"
            )
            self.assertIn("ROUTE: 212", route_ok["st"], route_ok)
            self.assertGreater(route_ok["warm"], 15, route_ok)
            shot_am2 = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass64_desktop_amap_zoom_zips.png").write_bytes(base64.b64decode(shot_am2["value"]))
            c.page_js("showWin('amap', false);")

            # Mobile 390x844 check for Blue Box Hint & tally fit
            c.cmd("WebDriver:SetWindowRect", {"width": 390, "height": 844})
            c.navigate("about:blank")
            c.navigate(f"http://127.0.0.1:{self.srv_port}/?phone=1")
            c.wait_until(
                lambda: c.page_js("return typeof blueBox === 'function' && document.body.classList.contains('phone');"),
                timeout=15.0,
                desc="mobile boot for Pass 64 Blue Box",
            )
            c.eval_js("document.querySelector('#cl')?.click();")
            c.page_js("blueBox(); document.querySelector('#bb_hint')?.click();")
            mob_bb = c.wait_until(
                lambda: c.eval_js(
                    "const dlg = document.querySelector('#setup.show .dlg');"
                    "const hint = document.querySelector('#bb_hint');"
                    "const tally = document.querySelector('#bb_tally');"
                    "if (!dlg || !hint || !tally) return null;"
                    "const dr = dlg.getBoundingClientRect(), hr = hint.getBoundingClientRect(), tr = tally.getBoundingClientRect();"
                    "return { sw: document.documentElement.scrollWidth, iw: window.innerWidth, dlgR: Math.round(dr.right), hintR: Math.round(hr.right), tallyR: Math.round(tr.right), lore: document.querySelector('#bb_lore')?.textContent || '' };"
                ),
                timeout=6.0,
                desc="mobile Blue Box Hint and tally layout",
            )
            self.assertLessEqual(mob_bb["sw"], mob_bb["iw"] + 1, mob_bb)
            self.assertLessEqual(mob_bb["dlgR"], mob_bb["iw"] + 1, mob_bb)
            self.assertLessEqual(mob_bb["hintR"], mob_bb["iw"] + 1, mob_bb)
            self.assertLessEqual(mob_bb["tallyR"], mob_bb["iw"] + 1, mob_bb)
            self.assertIn("Binder ", mob_bb["lore"], mob_bb)
            shot_mob = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass64_mobile_bluebox.png").write_bytes(base64.b64decode(shot_mob["value"]))

            self.assertEqual(c.eval_js("return window.__bbErrors || [];"), [])
        finally:
            try:
                c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
                c.page_js(
                    "document.querySelector('#cl')?.click();"
                    "if (typeof showWin === 'function') showWin('amap', false);"
                    "if (typeof am === 'object') { am.route = []; am.z = 1; am.cx = 0.5; am.cy = 0.5; am.said = ''; }"
                    "for (const k of ['ra_codes','ra_found','ra_notes','ra_amroute','ra_dialled','ra_faq']) localStorage.removeItem(k);"
                )
            except Exception:
                pass



    def test_pass65_sing_free_crash_fix_and_native_restyle_e2e(self):
        import base64
        css_st, css_raw = self._http("GET", "/src/css/windows.css")
        self.assertEqual(css_st, 200)
        win_css = css_raw.decode("utf-8")
        for tok in ("--frame", "--lcd", "--on", "--acc", "--tb1", "--tb2"):
            self.assertIn(tok, win_css)
        for legacy_col in ("#161b34", "#4e63a8", "#050505"):
            self.assertNotIn(legacy_col, win_css)
        c = self.client
        c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
        c.navigate("about:blank")
        c.navigate(f"http://127.0.0.1:{self.srv_port}/")
        c.wait_until(
            lambda: c.page_js("return typeof singFreeStart === 'function' && typeof singTheme === 'function' && !!document.querySelector('#main');"),
            timeout=15.0,
            desc="desktop boot for Pass 65 Sing E2E",
        )
        try:
            c.eval_js(
                "window.__bbErrors = [];"
                "window.addEventListener('error', e => window.__bbErrors.push(e.message));"
                "window.addEventListener('unhandledrejection', e => window.__bbErrors.push(String(e.reason || 'rejection')));"
                "localStorage.setItem('ra_snghelp', '1');"
                "document.querySelector('#cl')?.click();"
            )
            c.page_js("applyTheme('steel'); showWin('sng', true);")
            c.wait_until(
                lambda: c.eval_js("return document.querySelector('#sng')?.style.display === 'block' && !!document.querySelector('#s_free');"),
                timeout=6.0,
                desc="Sing window opened on steel theme",
            )
            c.eval_js("document.querySelector('#s_free').click();")
            win_res = c.page_js("""
                for (let i = 0; i < 70; i++) {
                  singFreeFeed(sng, performance.now()/1000 + i * 0.04, 440, 0.96);
                }
                singTick(performance.now() + 3000);
                singDraw(performance.now()/1000 + 3);
                const cv = document.querySelector('#sngc');
                const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
                const cols = new Set();
                for (let i = 0; i < d.length; i += 64) {
                  if (d[i + 3] > 20) cols.add(`${d[i]}_${d[i+1]}_${d[i+2]}`);
                }
                return {
                  free: sng.free,
                  streak: sng.freeStreak,
                  vibe: sng.freeVibe,
                  stat: document.querySelector('#sngstat')?.textContent || '',
                  colCount: cols.size,
                };
            """)
            self.assertTrue(win_res["free"], win_res)
            self.assertGreaterEqual(win_res["streak"], 70, win_res)
            self.assertEqual(win_res["vibe"], 100, win_res)
            self.assertIn("JUST SING", win_res["stat"], win_res)
            self.assertIn("VIBE 100%", win_res["stat"], win_res)
            self.assertGreaterEqual(win_res["colCount"], 3, win_res)
            shot_ws = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass65_desktop_window_steel.png").write_bytes(base64.b64decode(shot_ws["value"]))

            # Switch to Beige Box light theme + inspect #snghelp + light canvas theme tokens
            c.page_js("applyTheme('beige'); document.querySelector('#s_help').click();")
            beige_res = c.wait_until(
                lambda: c.page_js(
                    "const h = document.querySelector('#snghelp');"
                    "const cv = document.querySelector('#sngc');"
                    "if (!h || h.hidden) return null;"
                    "singDraw(performance.now()/1000 + 3);"
                    "const th = singTheme(cv, false);"
                    "return { bg: getComputedStyle(h).backgroundColor, col: getComputedStyle(h).color, light: th.light, accSafe: th.accSafe };"
                ),
                timeout=6.0,
                desc="Beige light theme Sing window + help overlay",
            )
            self.assertEqual(beige_res["bg"], "rgb(255, 255, 255)", beige_res)
            self.assertTrue(beige_res["light"], beige_res)
            self.assertNotIn(beige_res["accSafe"].lower(), {"#fff", "#ffffff"}, beige_res)
            shot_wb = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass65_desktop_window_beige.png").write_bytes(base64.b64decode(shot_wb["value"]))
            c.eval_js("document.querySelector('#sh_ok')?.click();")

            # Back to steel + Full-Screen Sing Stage + Encore Drive + Friend Voting box
            c.page_js("""
                (async () => {
                  applyTheme('steel');
                  await mugenUseDemo('neon_rooftop');
                  setSingStage(true);
                  for (let i = 0; i < 65; i++) {
                    singFreeFeed(sng, performance.now()/1000 + i * 0.04, 440, 0.96);
                  }
                  singTriggerDrive();
                  singTick(performance.now() + 2600);
                  singDraw(performance.now()/1000 + 2.6);
                  await singVoteOpen();
                })();
            """)
            st_res = c.wait_until(
                lambda: c.page_js(
                    "const bar = document.querySelector('#sng_st_bar'), lcd = document.querySelector('#sst_lcd'), vb = document.querySelector('#sng_vote_box.show');"
                    "if (!document.body.classList.contains('sngstage') || !bar || !lcd || !vb) return null;"
                    "const vbs = [...vb.querySelectorAll('.sv_btns button')].map(b => b.getBoundingClientRect());"
                    "const vbNoOverlap = vbs.length === 3 && vbs[0].right <= vbs[1].left + 1 && vbs[1].right <= vbs[2].left + 1;"
                    "return { lcd: lcd.textContent, barBg: getComputedStyle(bar).backgroundImage, vbBg: getComputedStyle(vb).backgroundColor, drv: document.querySelector('#sst_drv')?.textContent || '', vbBtns: vbs.length, vbNoOverlap };"
                ),
                timeout=12.0,
                desc="Pass 65 desktop Sing Stage + native bar + Vote box",
            )
            self.assertIn("VIBE", st_res["lcd"], st_res)
            self.assertIn("linear-gradient", st_res["barBg"], st_res)
            self.assertIn("ENCORE", st_res["drv"], st_res)
            self.assertNotEqual(st_res["vbBg"], "rgba(11, 13, 28, 0.94)", st_res)
            self.assertEqual(st_res["vbBtns"], 3, st_res)
            self.assertTrue(st_res["vbNoOverlap"], st_res)
            shot_ds = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass65_desktop_stage_steel.png").write_bytes(base64.b64decode(shot_ds["value"]))

            c.page_js("singVoteClose(); if (sng.room) micRoomClose(); setSingStage(false); singFreeStop(); if (mgb.on) bgUse('milk'); showWin('sng', false);")
            self.assertEqual(c.eval_js("return window.__bbErrors || [];"), [])

            # Mobile 390x844 Sing Stage Free-Style E2E
            c.cmd("WebDriver:SetWindowRect", {"width": 390, "height": 844})
            c.navigate("about:blank")
            c.navigate(f"http://127.0.0.1:{self.srv_port}/?phone=1")
            c.wait_until(
                lambda: c.page_js("return typeof setSingStage === 'function' && document.body.classList.contains('phone');"),
                timeout=15.0,
                desc="mobile boot for Pass 65 Sing Stage",
            )
            c.eval_js(
                "window.__bbErrors = [];"
                "window.addEventListener('error', e => window.__bbErrors.push(e.message));"
                "window.addEventListener('unhandledrejection', e => window.__bbErrors.push(String(e.reason || 'rejection')));"
                "document.querySelector('#cl')?.click();"
            )
            c.page_js("""
                setSingStage(true);
                for (let i = 0; i < 65; i++) {
                  singFreeFeed(sng, performance.now()/1000 + i * 0.04, 440, 0.96);
                }
                singTick(performance.now() + 2600);
                singDraw(performance.now()/1000 + 2.6);
            """)
            mob_res = c.wait_until(
                lambda: c.page_js(
                    "const ex = document.querySelector('#sst_exit'), ov = document.querySelector('#sngovc');"
                    "if (!document.body.classList.contains('sngstage') || !ex || !ov || !ov.width) return null;"
                    "const r = ex.getBoundingClientRect();"
                    "return { sw: document.documentElement.scrollWidth, iw: window.innerWidth, exLeft: r.left, exRight: r.right, vibe: sng.freeVibe };"
                ),
                timeout=8.0,
                desc="mobile Pass 65 Sing Stage Free-Style",
            )
            self.assertLessEqual(mob_res["sw"], mob_res["iw"] + 1, mob_res)
            self.assertGreaterEqual(mob_res["exLeft"], 0, mob_res)
            self.assertLessEqual(mob_res["exRight"], mob_res["iw"] + 1, mob_res)
            self.assertEqual(mob_res["vibe"], 100, mob_res)
            shot_mob = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass65_mobile_stage.png").write_bytes(base64.b64decode(shot_mob["value"]))

            c.eval_js("document.querySelector('#sst_exit').click();")
            self.assertFalse(c.eval_js("return document.body.classList.contains('sngstage');"))
            self.assertEqual(c.eval_js("return window.__bbErrors || [];"), [])
        finally:
            try:
                c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
                c.page_js("if(typeof singVoteClose==='function') singVoteClose(); if(typeof micRoomClose==='function' && sng.room) micRoomClose(); if(typeof setSingStage==='function') setSingStage(false); if(typeof singFreeStop==='function') singFreeStop(); if(typeof mgb==='object' && mgb.on) bgUse('milk'); if(typeof showWin==='function') showWin('sng', false); if(typeof applyTheme==='function') applyTheme('steel'); localStorage.removeItem('ra_snghelp');")
            except Exception:
                pass



    def test_pass66_disklavier_piano_engine_pd_repertoire_e2e(self):
        import base64

        c = self.client
        c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 800})
        c.navigate("about:blank")
        c.navigate(f"http://127.0.0.1:{self.srv_port}/")
        c.wait_until(
            lambda: c.eval_js("return typeof virtualPianoOpen === 'function' && typeof midiLibSaveBatch === 'function' && !!document.querySelector('#main');"),
            timeout=15.0,
            desc="desktop player load for Pass 66 E2E",
        )
        c.wait_until(lambda: c.eval_js("return window.innerWidth >= 1100 && !document.body.classList.contains('phone');"), timeout=8.0, desc="desktop 1280x800")

        c.page_js("window.__bbErrors = [];")
        try:
            # 1. Open Piano Studio -> verify 9 voices + Engine drawer parameters
            c.page_js("virtualPianoOpen();")
            c.wait_until(lambda: c.eval_js("return !!document.querySelector('#vp_wrap') && document.querySelectorAll('#vp_patch option').length === 9;"), timeout=8.0, desc="Studio 9 voices loaded")
            patches = c.eval_js("return [...document.querySelectorAll('#vp_patch option')].map(o => o.textContent);")
            self.assertEqual(patches[0], "Concert Grand")
            self.assertEqual(patches[2], "Honky-Tonk Hoedown")
            self.assertEqual(patches[3], "Rhodes Mk I")
            self.assertIn("Harpsichord", patches)
            self.assertIn("Clavinet D6", patches)

            c.eval_js("document.querySelector('#vp_eng_tog').click();")
            c.wait_until(lambda: c.eval_js("return !document.querySelector('#vp_eng_box').hidden;"), timeout=5.0, desc="Engine drawer visible")
            c.page_js("""
              const vc = document.querySelector('#vp_vel_curve');
              vc.value = 'soft';
              vc.dispatchEvent(new Event('change'));
              const rm = document.querySelector('#vp_room');
              rm.value = 'hall';
              rm.dispatchEvent(new Event('change'));
            """)
            tone = c.page_js("return midiGetTone();")
            self.assertEqual(tone["velCurve"], "soft", tone)
            self.assertEqual(tone["room"], "hall", tone)
            c.eval_js("document.querySelector('#vp_eng_tog').click();")

            # 2. Curated Public-Domain Repertoire lazy load (/vendor/pd-piano-pack.js, zero external calls)
            res_before = c.eval_js("return performance.getEntriesByType('resource').length;")
            c.eval_js("document.querySelector('#vp_pd_tog').click();")
            c.wait_until(lambda: c.eval_js("return document.querySelectorAll('#vp_pd_list .vp_pd_row').length === 39;"), timeout=10.0, desc="39 pieces (36 PD/CC0 + 3 originals) loaded")
            ext_hosts = c.eval_js(
                "return performance.getEntriesByType('resource').slice(arguments[0])"
                ".map(r => r.name)"
                ".filter(u => /^https?:/i.test(u) && !u.startsWith(location.origin));",
                [res_before],
            )
            self.assertEqual(ext_hosts, [], f"Zero external network calls allowed on PD pack load, saw: {ext_hosts}")
            pd_src_ok = c.eval_js(
                "return performance.getEntriesByType('resource')"
                ".some(r => r.name.startsWith(location.origin) && r.name.includes('/vendor/pd-piano-pack.js'));"
            )
            self.assertTrue(pd_src_ok, "Curated PD pack must lazy-load from local /vendor/pd-piano-pack.js")

            # Filter Ragtime -> R11 '2007 Live' badge; Search 'entertainer' + Favorite -> Favs filter
            c.eval_js("document.querySelector('#vp_pd_pills button[data-pdlane=\"ragtime\"]').click();")
            c.wait_until(lambda: c.eval_js("return !!document.querySelector('#vp_pd_list .vp_pd_row[data-uid=\"pd:R11\"] .vp_badge_warn');"), timeout=5.0, desc="R11 badge shown")
            r11_badge = c.eval_js("return document.querySelector('#vp_pd_list .vp_pd_row[data-uid=\"pd:R11\"] .vp_badge_warn')?.textContent || '';")
            self.assertEqual(r11_badge, "2007 Live")

            c.page_js("""
              const s = document.querySelector('#vp_pd_search');
              s.value = 'entertainer';
              s.dispatchEvent(new Event('input'));
            """)
            c.wait_until(lambda: c.eval_js("return document.querySelectorAll('#vp_pd_list .vp_pd_row').length >= 1 && document.querySelectorAll('#vp_pd_list .vp_pd_row').length <= 4;"), timeout=5.0, desc="search filtered Entertainer")
            c.eval_js("document.querySelector('#vp_pd_list .vp_pd_row .vp_fav_btn').click();")
            c.wait_until(lambda: c.eval_js("return !!document.querySelector('#vp_pd_list .vp_pd_row .vp_fav_btn.on');"), timeout=5.0, desc="favorite toggled")
            c.eval_js("document.querySelector('#vp_pd_pills button[data-pdlane=\"favs\"]').click();")
            c.wait_until(lambda: c.eval_js("return document.querySelectorAll('#vp_pd_list .vp_pd_row').length >= 1;"), timeout=5.0, desc="Favs pill shows favorited piece")
            c.page_js("""
              document.querySelector('#vp_pd_pills button[data-pdlane="all"]').click();
              const s = document.querySelector('#vp_pd_search');
              s.value = '';
              s.dispatchEvent(new Event('input'));
            """)
            c.wait_until(lambda: c.eval_js("return document.querySelectorAll('#vp_pd_list .vp_pd_row').length === 39;"), timeout=5.0, desc="restored 39-piece PD browser")
            shot_pd = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass66_desktop_pd_browser.png").write_bytes(base64.b64decode(shot_pd["value"]))

            # Play piece from PD browser -> collapse drawer -> Studio Disklavier shot
            c.eval_js("document.querySelector('#vp_pd_list .vp_pd_row[data-uid=\"orig:orig_nocturne\"] .vp_pd_play').click();")
            c.wait_until(lambda: c.page_js("return midiPl.playing && vpSt.recitalOn && vpSt.timeline?.title?.includes('Velvet Rain Nocturne');"), timeout=8.0, desc="Velvet Rain Nocturne playing")
            c.eval_js("document.querySelector('#vp_pd_tog').click();")
            c.wait_until(lambda: c.eval_js("return document.querySelector('#vp_pd_box').hidden && document.querySelectorAll('#vp_keys .vp_k').length === 88;"), timeout=5.0, desc="Studio Disklavier 88-key layout")
            c.page_js("window.__rafDone = 0; requestAnimationFrame(() => requestAnimationFrame(() => { window.__rafDone = 1; }));")
            c.wait_until(lambda: c.eval_js("return window.__rafDone === 1;"), timeout=5.0, desc="2 studio animation frames")
            stu_fit = c.page_js("return { sw: document.documentElement.scrollWidth, iw: window.innerWidth, view: vpSt.viewMode };")
            self.assertLessEqual(stu_fit["sw"], stu_fit["iw"], stu_fit)
            self.assertEqual(stu_fit["view"], "disklavier")
            shot_stu = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass66_desktop_studio_disklavier.png").write_bytes(base64.b64decode(shot_stu["value"]))

            # 3. Fullscreen Stage -> Recital next -> Disklavier shot -> Hammers shot -> Backdrop cycle -> Studio return
            c.eval_js("document.querySelector('#vp_stage').click();")
            c.wait_until(lambda: c.eval_js("return document.body.classList.contains('vpstage') && !!document.querySelector('#vp_st_recital') && document.querySelectorAll('#vp_st_keys .vp_k').length === 88;"), timeout=8.0, desc="Desktop Stage opened")
            title_before = c.eval_js("return document.querySelector('#vp_st_title')?.textContent || '';")
            c.eval_js("document.querySelector('#vp_st_next').click();")
            c.wait_until(lambda: c.page_js(f"return (document.querySelector('#vp_st_title')?.textContent || '') !== {json.dumps(title_before)} && midiPl.playing;"), timeout=8.0, desc="Recital Next switched piece")
            c.page_js("window.__rafDone = 0; requestAnimationFrame(() => requestAnimationFrame(() => { window.__rafDone = 1; }));")
            c.wait_until(lambda: c.eval_js("return window.__rafDone === 1;"), timeout=5.0, desc="stage disklavier frame")
            st_fit = c.eval_js("return { sw: document.documentElement.scrollWidth, iw: window.innerWidth };")
            self.assertLessEqual(st_fit["sw"], st_fit["iw"], st_fit)
            shot_st_disk = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass66_desktop_stage_disklavier.png").write_bytes(base64.b64decode(shot_st_disk["value"]))

            c.eval_js("document.querySelector('#vp_st_view').click();")
            c.wait_until(lambda: c.page_js("return vpSt.viewMode === 'hammers' && document.querySelector('#vp_st_view')?.textContent === 'View: Hammers';"), timeout=5.0, desc="Hammers view selected")
            c.page_js("window.__rafDone = 0; requestAnimationFrame(() => requestAnimationFrame(() => { window.__rafDone = 1; }));")
            c.wait_until(lambda: c.eval_js("return window.__rafDone === 1;"), timeout=5.0, desc="stage hammers frame")
            shot_st_ham = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass66_desktop_stage_hammers.png").write_bytes(base64.b64decode(shot_st_ham["value"]))

            c.eval_js("document.querySelector('#vp_st_bg').click();")
            c.eval_js("document.querySelector('#vp_st_view').click();")
            c.eval_js("document.querySelector('#vp_st_view').click();")
            c.wait_until(lambda: c.page_js("return vpSt.viewMode === 'disklavier';"), timeout=5.0, desc="cycled back to disklavier view")
            c.eval_js("document.querySelector('#vp_st_studio').click();")
            c.wait_until(lambda: c.page_js("return !document.body.classList.contains('vpstage') && vpSt.open && !!document.querySelector('#vp_lib_tog');"), timeout=8.0, desc="returned to Studio")

            # 4. Bulk save + Library Search & Fav filter
            c.page_js("""
              window.__p66Batch = null;
              (async () => {
                const mkF = (name, title) => {
                  const u8 = midiBuildSmf({ bpm: 124, title, notes: [{ m: 60, beat: 0, dur: 1, v: 0.8 }] });
                  return { name, size: u8.length, async arrayBuffer() { return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength); } };
                };
                const res = await midiLibSaveBatch([mkF('BatchOne.mid', 'Batch One'), mkF('BatchTwo.mid', 'Batch Two')]);
                await vpRenderMidiLibrary();
                if (res.saved[0]) await midiLibToggleFav(res.saved[0].entry.id);
                document.querySelector('#vp_lib_tog').click();
                window.__p66Batch = res.saved.map(s => s.entry.id);
              })().catch(e => { window.__p66Batch = { err: String(e) }; });
            """)
            c.wait_until(lambda: c.eval_js("return Array.isArray(window.__p66Batch) && document.querySelectorAll('#vp_lib_list .vp_lib_row').length === 2;"), timeout=8.0, desc="2 batch library rows rendered")
            c.eval_js("document.querySelector('#vp_lib_fav_only').click();")
            c.wait_until(lambda: c.eval_js("return document.querySelectorAll('#vp_lib_list .vp_lib_row').length === 1;"), timeout=5.0, desc="Fav filter shows 1 row")
            c.eval_js("document.querySelector('#vp_lib_fav_only').click();")
            c.page_js("""
              const s = document.querySelector('#vp_lib_search');
              s.value = 'BatchTwo';
              s.dispatchEvent(new Event('input'));
            """)
            c.wait_until(lambda: c.eval_js("return document.querySelectorAll('#vp_lib_list .vp_lib_row').length === 1 && (document.querySelector('#vp_lib_list .vp_lib_name')?.textContent || '').includes('BatchTwo');"), timeout=5.0, desc="library search matched BatchTwo")
            c.page_js("""
              window.__p66DelDone = false;
              (async () => {
                for (const id of (window.__p66Batch || [])) await midiLibDelete(id);
                window.__p66DelDone = true;
              })();
            """)
            c.wait_until(lambda: c.eval_js("return window.__p66DelDone === true;"), timeout=5.0, desc="batch test items deleted")
            c.eval_js("document.querySelector('#cl').click();")

            # 5. Mobile 390x844 Disklavier Stage fit + screenshot
            c.cmd("WebDriver:SetWindowRect", {"width": 390, "height": 844})
            c.wait_until(lambda: c.eval_js("return window.innerWidth <= 400 && document.body.classList.contains('phone');"), timeout=8.0, desc="mobile 390x844 layout")
            c.page_js("""
              vpSt.cozyUser = false;
              vpSt.full88 = false;
              vpSetStage(true);
              vpStartRecital({ startUid: 'orig:orig_stride' }).catch(() => {});
            """)
            c.wait_until(lambda: c.page_js("return document.body.classList.contains('vpstage') && !!document.querySelector('#vp_st_recital') && midiPl.playing;"), timeout=8.0, desc="Mobile Disklavier Stage active")
            c.page_js("window.__rafDone = 0; requestAnimationFrame(() => requestAnimationFrame(() => { window.__rafDone = 1; }));")
            c.wait_until(lambda: c.eval_js("return window.__rafDone === 1;"), timeout=5.0, desc="mobile disklavier frame")
            mob66 = c.eval_js(
                "const rec = document.querySelector('#vp_st_recital')?.getBoundingClientRect();"
                "const stu = document.querySelector('#vp_st_studio')?.getBoundingClientRect();"
                "const scb = document.querySelector('#vp_st_scrub')?.getBoundingClientRect();"
                "return {"
                " sw: document.documentElement.scrollWidth,"
                " iw: window.innerWidth,"
                " recIn: !!rec && rec.width > 20 && rec.right <= window.innerWidth + 1,"
                " stuIn: !!stu && stu.width > 20 && stu.right <= window.innerWidth + 1,"
                " scbIn: !!scb && scb.width > 40 && scb.right <= window.innerWidth + 1"
                "};"
            )
            self.assertLessEqual(mob66["sw"], mob66["iw"], mob66)
            self.assertTrue(mob66["recIn"], mob66)
            self.assertTrue(mob66["stuIn"], mob66)
            self.assertTrue(mob66["scbIn"], mob66)
            shot_mob66 = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass66_mobile_stage_disklavier.png").write_bytes(base64.b64decode(shot_mob66["value"]))

            c.eval_js("document.querySelector('#vp_st_exit').click();")
            self.assertFalse(c.eval_js("return document.body.classList.contains('vpstage');"))
            self.assertEqual(c.eval_js("return window.__bbErrors || [];"), [])
        finally:
            try:
                c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 800})
                c.page_js("""
                  window.__p66Clean = false;
                  (async () => {
                    if (typeof vpClearRecitalTimer === 'function') vpClearRecitalTimer();
                    if (typeof midiStop === 'function') midiStop();
                    if (typeof vpSetStage === 'function' && typeof vpSt === 'object' && vpSt.stage) vpSetStage(false);
                    document.querySelector('#cl')?.click();
                    if (typeof vpSt === 'object' && vpSt) {
                      vpSt.recitalOn = false; vpSt.pdOpen = false; vpSt.engOpen = false; vpSt.libOpen = false;
                      vpSt.pdLane = 'all'; vpSt.pdSearch = ''; vpSt.libSearch = ''; vpSt.libFavOnly = false;
                      vpSt.viewMode = 'disklavier'; vpSt.favs = new Set();
                    }
                    if (typeof midiSetTone === 'function') midiSetTone(MIDI_TONE_DEFAULTS, false);
                    localStorage.removeItem('ra_vptone');
                    localStorage.removeItem('ra_vpview');
                    localStorage.removeItem('ra_vpfavs');
                    if (typeof midiLibList === 'function') {
                      for (const it of await midiLibList()) await midiLibDelete(it.id).catch(() => {});
                    }
                    window.__p66Clean = true;
                  })();
                """)
                c.wait_until(lambda: c.eval_js("return window.__p66Clean === true;"), timeout=5.0, desc="Pass 66 browser cleanup")
            except Exception:
                pass



    def test_pass67_daypardy_twitch_show_and_privacy_e2e(self):
        import base64
        import hashlib
        import http.server
        import struct

        class MockTwitchShowServer:
            """Minimal stdlib RFC-6455 WS + OAuth/Helix HTTP server for E2E tests."""

            def __init__(self):
                self.lock = threading.Lock()
                self.irc_socks = []
                self.es_socks = []
                self.irc_rx = []
                self.es_paths = []
                self.helix_sub_count = 0
                self.closed = False
                parent = self

                class ReqHandler(http.server.BaseHTTPRequestHandler):
                    protocol_version = "HTTP/1.1"

                    def log_message(self, fmt, *args):
                        pass

                    def _cors(self):
                        self.send_header("Access-Control-Allow-Origin", "*")
                        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
                        self.send_header("Access-Control-Allow-Headers", "Authorization, Client-Id, Content-Type")

                    def do_OPTIONS(self):
                        self.send_response(204)
                        self._cors()
                        self.send_header("Content-Length", "0")
                        self.send_header("Connection", "close")
                        self.end_headers()
                        self.close_connection = True

                    def _send_json(self, obj, code=200):
                        raw = json.dumps(obj).encode("utf-8")
                        self.send_response(code)
                        self._cors()
                        self.send_header("Content-Type", "application/json")
                        self.send_header("Content-Length", str(len(raw)))
                        self.send_header("Connection", "close")
                        self.end_headers()
                        self.wfile.write(raw)
                        self.close_connection = True

                    def do_POST(self):
                        n = int(self.headers.get("Content-Length") or 0)
                        if n > 0:
                            self.rfile.read(n)
                        if self.path.startswith("/oauth2/device"):
                            self._send_json({
                                "device_code": "dc-e2e",
                                "user_code": "NEON-2026",
                                "verification_uri": f"http://127.0.0.1:{parent.port}/activate",
                                "expires_in": 600,
                                "interval": 1,
                            })
                            return
                        if self.path.startswith("/oauth2/token"):
                            self._send_json({"access_token": "ephemeral-e2e-tok", "token_type": "bearer"})
                            return
                        if self.path.startswith("/helix/eventsub/subscriptions"):
                            if self.headers.get("Authorization") != "Bearer ephemeral-e2e-tok":
                                self._send_json({"error": "unauthorized"}, 401)
                                return
                            with parent.lock:
                                parent.helix_sub_count += 1
                                sid = f"sub-e2e-{parent.helix_sub_count}"
                            self._send_json({"data": [{"id": sid}]}, 202)
                            return
                        self._send_json({"error": "not found"}, 404)

                    def do_GET(self):
                        if self.headers.get("Upgrade", "").lower() == "websocket":
                            ws_key = self.headers.get("Sec-WebSocket-Key", "")
                            accept = base64.b64encode(
                                hashlib.sha1((ws_key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").encode("ascii")).digest()
                            ).decode("ascii")
                            self.send_response(101, "Switching Protocols")
                            self.send_header("Upgrade", "websocket")
                            self.send_header("Connection", "Upgrade")
                            self.send_header("Sec-WebSocket-Accept", accept)
                            proto = self.headers.get("Sec-WebSocket-Protocol")
                            if proto:
                                self.send_header("Sec-WebSocket-Protocol", proto.split(",")[0].strip())
                            self.end_headers()
                            self.wfile.flush()
                            self.close_connection = True
                            parent._serve_ws(self.connection, self.path)
                            return
                        if self.path.startswith("/oauth2/validate"):
                            if self.headers.get("Authorization") != "OAuth ephemeral-e2e-tok":
                                self._send_json({"message": "invalid access token"}, 401)
                                return
                            self._send_json({
                                "client_id": "cid-e2e",
                                "scopes": ["channel:read:redemptions"],
                                "expires_in": 3600,
                                "user_id": "bc-e2e",
                            })
                            return
                        self._send_json({"error": "not found"}, 404)

                self.srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), ReqHandler)
                self.port = self.srv.server_address[1]
                self.thread = threading.Thread(target=self.srv.serve_forever, daemon=True)
                self.thread.start()

            def _send_ws_text(self, sock, text):
                payload = text.encode("utf-8")
                hdr = bytearray([0x81])
                n = len(payload)
                if n < 126:
                    hdr.append(n)
                elif n < 65536:
                    hdr.append(126)
                    hdr.extend(struct.pack("!H", n))
                else:
                    hdr.append(127)
                    hdr.extend(struct.pack("!Q", n))
                with self.lock:
                    sock.sendall(bytes(hdr) + payload)

            def _recv_exact(self, sock, n):
                buf = bytearray()
                while len(buf) < n:
                    chunk = sock.recv(n - len(buf))
                    if not chunk:
                        return None
                    buf.extend(chunk)
                return bytes(buf)

            def _serve_ws(self, sock, path):
                sock.settimeout(30.0)
                with self.lock:
                    if path.startswith("/irc"):
                        self.irc_socks.append(sock)
                    else:
                        self.es_socks.append(sock)
                        self.es_paths.append(path)
                if path.startswith("/irc"):
                    self._send_ws_text(sock, ":tmi.twitch.tv 001 justinfan12345 :Welcome, GLHF!\r\n")
                elif path.startswith("/eventsub"):
                    sess_id = "sess-rec-e2e" if "reconnect" in path else "sess-e2e-1"
                    self._send_ws_text(sock, json.dumps({
                        "metadata": {"message_id": f"wel-{sess_id}", "message_type": "session_welcome"},
                        "payload": {"session": {"id": sess_id, "keepalive_timeout_seconds": 15}},
                    }))
                try:
                    while not self.closed:
                        hdr = self._recv_exact(sock, 2)
                        if not hdr:
                            break
                        opcode = hdr[0] & 0x0F
                        masked = (hdr[1] & 0x80) != 0
                        plen = hdr[1] & 0x7F
                        if plen == 126:
                            ext = self._recv_exact(sock, 2)
                            if not ext:
                                break
                            plen = struct.unpack("!H", ext)[0]
                        elif plen == 127:
                            ext = self._recv_exact(sock, 8)
                            if not ext:
                                break
                            plen = struct.unpack("!Q", ext)[0]
                        mask = self._recv_exact(sock, 4) if masked else b"\x00\x00\x00\x00"
                        if mask is None:
                            break
                        data = self._recv_exact(sock, plen) if plen else b""
                        if data is None:
                            break
                        if masked:
                            data = bytes(b ^ mask[i % 4] for i, b in enumerate(data))
                        if opcode == 0x8:
                            break
                        if opcode == 0x1 and path.startswith("/irc"):
                            txt = data.decode("utf-8", errors="replace")
                            with self.lock:
                                for ln in txt.split("\r\n"):
                                    if ln:
                                        self.irc_rx.append(ln)
                except OSError:
                    pass
                finally:
                    with self.lock:
                        if sock in self.irc_socks:
                            self.irc_socks.remove(sock)
                        if sock in self.es_socks:
                            self.es_socks.remove(sock)
                    try:
                        sock.close()
                    except OSError:
                        pass

            def send_irc(self, line):
                with self.lock:
                    targets = list(self.irc_socks)
                for s in targets:
                    self._send_ws_text(s, line + "\r\n")

            def send_eventsub(self, obj):
                with self.lock:
                    targets = list(self.es_socks)
                if targets:
                    self._send_ws_text(targets[-1], json.dumps(obj))

            def close(self):
                self.closed = True
                with self.lock:
                    for s in list(self.irc_socks) + list(self.es_socks):
                        try:
                            s.close()
                        except OSError:
                            pass
                self.srv.shutdown()
                self.srv.server_close()

        c = self.client
        mock_tw = MockTwitchShowServer()
        try:
            c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 800})
            c.navigate("about:blank")
            c.navigate(f"http://127.0.0.1:{self.srv_port}/")
            c.wait_until(
                lambda: c.page_js("return typeof jeopardyOpen === 'function' && typeof twitchShow === 'object' && typeof partyStageSet === 'function';"),
                timeout=15.0,
                desc="boot ready for Pass 67 Daypardy Twitch Show E2E",
            )
            c.eval_js(
                "window.__bbErrors = [];"
                "window.addEventListener('error', e => window.__bbErrors.push(e.message));"
                "window.addEventListener('unhandledrejection', e => window.__bbErrors.push(String(e.reason)));"
                "document.querySelector('#cl')?.click();"
            )

            # 1. Open Daypardy, open Phone Room + Twitch Show panel in normal modal, screenshot, then enter Stage Mode (P0 DOM-absence check)
            c.page_js("jeopardyOpen('classic');")
            c.wait_until(lambda: c.eval_js("return !!document.querySelector('#jp_host') && !!document.querySelector('#jp_twitch');"), timeout=6.0, desc="Daypardy host controls ready")
            c.eval_js("document.querySelector('#jp_host').click(); document.querySelector('#jp_twitch').click();")
            room = c.wait_until(
                lambda: c.page_js("return !document.querySelector('#pg_box')?.hidden && !document.querySelector('#tw_host_panel')?.hidden && partyHost.room ? { pin: partyHost.room.pin, code: partyHost.room.code, key: partyHost.room.key } : null;"),
                timeout=8.0,
                desc="Phone room & Twitch host panel open outside Stage Mode",
            )
            shot_host = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass67_desktop_host_setup.png").write_bytes(base64.b64decode(shot_host["value"]))

            c.eval_js("document.querySelector('#jp_stage_btn').click();")
            priv = c.wait_until(
                lambda: c.page_js("""
                  if (!document.body.classList.contains('pgstage')) return null;
                  return {
                    hasHostRoot: !!document.querySelector('#pg_host_root'),
                    hasPgBox: !!document.querySelector('#pg_box'),
                    hasPgQr: !!document.querySelector('#pg_qr'),
                    hasTwPanel: !!document.querySelector('#tw_host_panel'),
                    bodyTxt: document.body.textContent || '',
                    wrapHtml: document.querySelector('#jp_wrap')?.innerHTML || '',
                  };
                """),
                timeout=6.0,
                desc="Stage Mode detached #pg_host_root completely",
            )
            self.assertFalse(priv["hasHostRoot"], priv)
            self.assertFalse(priv["hasPgBox"], priv)
            self.assertFalse(priv["hasPgQr"], priv)
            self.assertFalse(priv["hasTwPanel"], priv)
            for secret in (room["pin"], room["code"], room["key"], "#party="):
                self.assertNotIn(secret, priv["bodyTxt"])
                self.assertNotIn(secret, priv["wrapHtml"])

            # 2. Exit Stage Mode, close phone room, test consent-pending refusal, connect live IRC + Channel Points DCF
            c.page_js("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));")
            c.wait_until(lambda: c.eval_js("return !document.body.classList.contains('pgstage') && !!document.querySelector('#pg_host_root');"), timeout=6.0, desc="Stage exit reattached #pg_host_root")
            c.eval_js("document.querySelector('#jp_host').click();")
            c.page_js("""
              window.__origOpen67 = window.open;
              window.__stubPop67 = { closed: false, closeCalled: false, close() { this.closed = true; this.closeCalled = true; } };
              window.open = () => window.__stubPop67;
              twitchShow.startChannelPointsPkce({
                clientId: 'cid-e2e',
                broadcasterUserId: 'bc-e2e',
                redirectUri: location.origin + '/oauth-callback.html',
                endpoints: { authorizeUrl: 'https://id.twitch.tv/oauth2/authorize', tokenUrl: 'https://id.twitch.tv/oauth2/token' },
              });
            """)
            self.assertTrue(c.page_js("return twitchShow.isConsentPending();"))
            self.assertFalse(c.page_js("return partyStageSet(true);"), "Stage Mode entry must fail closed while OAuth consent is pending")
            c.page_js("twitchShow.disconnectChannelPoints(); window.open = window.__origOpen67;")

            ws_base = f"127.0.0.1:{mock_tw.port}"
            c.page_js(f"""
              twitchShow.connectChat('teststreamer', {{ allowLoopback: true, url: 'ws://{ws_base}/irc' }});
              twitchShow.startChannelPointsDcf({{
                clientId: 'cid-e2e',
                broadcasterUserId: 'bc-e2e',
                rewardPickId: 'rew-pick',
                rewardHintId: 'rew-hint',
                rewardBackdropId: 'rew-bg',
                rewardBackdropPreset: 'cyber:overdrive',
                allowLoopback: true,
                pollMs: 25,
                endpoints: {{
                  deviceUrl: 'http://{ws_base}/oauth2/device',
                  tokenUrl: 'http://{ws_base}/oauth2/token',
                  validateUrl: 'http://{ws_base}/oauth2/validate',
                  helixUrl: 'http://{ws_base}/helix/eventsub/subscriptions',
                  eventsubUrl: 'ws://{ws_base}/eventsub',
                }},
              }});
            """)
            c.wait_until(
                lambda: c.page_js(
                    "const s = twitchShow.getStatus();"
                    "return s.chat.status === 'LIVE' && s.points.status === 'LIVE' && s.points.subActive && document.querySelector('#jp_scores')?.textContent?.includes('Chat:');"
                ),
                timeout=10.0,
                desc="IRC + EventSub Channel Points LIVE and Chat seat added",
            )
            self.assertEqual(mock_tw.helix_sub_count, 1)

            # Re-enter Stage Mode & screenshot live board with Chat podium + Stage bar Twitch controls
            c.eval_js("document.querySelector('#jp_stage_btn').click();")
            c.wait_until(
                lambda: c.eval_js("return document.body.classList.contains('pgstage') && !document.querySelector('#pg_st_tw_grp')?.hidden && document.querySelector('#pg_host_root') === null;"),
                timeout=6.0,
                desc="Stage Mode live with #pg_st_tw_grp visible",
            )
            shot_live = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass67_desktop_stage_live.png").write_bytes(base64.b64decode(shot_live["value"]))

            # 3. EventSub Channel Points pick A200 -> EventSub hint + duplicate dedupe -> IRC PING/PONG + XSS !buzz + competing !buzz + 3 votes -> screenshot -> Lock Chat Vote
            mock_tw.send_eventsub({
                "metadata": {"message_id": "es-pick-1", "message_type": "notification", "subscription_type": "channel.channel_points_custom_reward_redemption.add", "subscription_version": "1"},
                "payload": {"subscription": {"id": "sub-e2e-1", "type": "channel.channel_points_custom_reward_redemption.add", "version": "1"}, "event": {"id": "red-pick-1", "broadcaster_user_id": "bc-e2e", "user_id": "v-pick", "user_name": "PickerPal", "reward": {"id": "rew-pick", "title": "Pick"}, "user_input": "A200"}},
            })
            c.wait_until(
                lambda: c.eval_js("return !document.querySelector('#jp_stage').hidden && document.querySelector('#jp_stage').dataset.phase === 'clue';"),
                timeout=6.0,
                desc="Channel Points pick opened clue A200",
            )
            mock_tw.send_eventsub({
                "metadata": {"message_id": "es-hint-1", "message_type": "notification", "subscription_type": "channel.channel_points_custom_reward_redemption.add", "subscription_version": "1"},
                "payload": {"subscription": {"id": "sub-e2e-1", "type": "channel.channel_points_custom_reward_redemption.add", "version": "1"}, "event": {"id": "red-hint-1", "broadcaster_user_id": "bc-e2e", "user_id": "v-h1", "user_name": "HintUser", "reward": {"id": "rew-hint", "title": "Hint"}, "user_input": ""}},
            })
            # Duplicate message_id must have zero second effect
            mock_tw.send_eventsub({
                "metadata": {"message_id": "es-hint-1", "message_type": "notification", "subscription_type": "channel.channel_points_custom_reward_redemption.add", "subscription_version": "1"},
                "payload": {"subscription": {"id": "sub-e2e-1", "type": "channel.channel_points_custom_reward_redemption.add", "version": "1"}, "event": {"id": "red-hint-2", "broadcaster_user_id": "bc-e2e", "user_id": "v-h2", "user_name": "HintDup", "reward": {"id": "rew-hint", "title": "Hint"}, "user_input": ""}},
            })
            c.wait_until(
                lambda: c.eval_js("return document.querySelectorAll('#jp_choices button[data-elim=\"1\"]').length === 1;"),
                timeout=6.0,
                desc="Channel Points hint eliminated 1 wrong choice before voting",
            )
            vote_cmds = c.page_js(
                "const ans = JEOPARDY_CATS[0].clues[0].ans;"
                "const btns = [...document.querySelectorAll('#jp_choices button')];"
                "const other = [0, 1, 2, 3].find(i => i !== ans && !btns[i]?.dataset.elim);"
                "const k = ['!a', '!b', '!c', '!d'];"
                "return [k[ans], k[other]];"
            )
            mock_tw.send_irc("PING :tmi.twitch.tv")
            mock_tw.send_irc("@id=irc-b1;user-id=tw-1;display-name=<img\\ssrc=x\\sonerror=window.__twXss=1>Alice :alice!a@a PRIVMSG #teststreamer :!buzz")
            mock_tw.send_irc("@id=irc-b2;user-id=tw-2;display-name=Bob :bob!b@b PRIVMSG #teststreamer :!buzz")
            mock_tw.send_irc(f"@id=irc-v1;user-id=tw-10;display-name=V1 :v1!v@v PRIVMSG #teststreamer :{vote_cmds[0]}")
            mock_tw.send_irc(f"@id=irc-v2;user-id=tw-11;display-name=V2 :v2!v@v PRIVMSG #teststreamer :{vote_cmds[1]}")
            mock_tw.send_irc(f"@id=irc-v3;user-id=tw-12;display-name=V3 :v3!v@v PRIVMSG #teststreamer :{vote_cmds[0]}")

            clue_st = c.wait_until(
                lambda: c.eval_js("""
                  const b = document.querySelector('#jp_tw_badge');
                  const t = document.querySelector('#jp_tw_tally');
                  const elims = document.querySelectorAll('#jp_choices button[data-elim="1"]').length;
                  if (!b || b.hidden || !t || t.hidden || elims !== 1 || !t.textContent.includes('3 votes')) return null;
                  return {
                    badge: b.textContent,
                    tally: t.textContent,
                    elims,
                    imgs: document.querySelectorAll('#jp_wrap img').length,
                    xss: window.__twXss || null,
                    podiums: document.querySelectorAll('#jp_scores .jp_podium').length,
                  };
                """),
                timeout=8.0,
                desc="XSS-safe Chat buzz, 3-vote tally, and 1 hint elimination rendered",
            )
            self.assertIsNone(clue_st["xss"], clue_st)
            self.assertEqual(clue_st["imgs"], 0, clue_st)
            self.assertEqual(clue_st["elims"], 1, clue_st)
            self.assertEqual(clue_st["podiums"], 2, clue_st)
            self.assertIn("Chat Buzz: <img src=x onerror=w", clue_st["badge"], clue_st)
            shot_tally = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass67_desktop_stage_clue_tally.png").write_bytes(base64.b64decode(shot_tally["value"]))

            c.eval_js("document.querySelector('#jp_tw_lock_vote')?.click();")
            c.wait_until(lambda: c.eval_js("return document.querySelector('#jp_stage').hidden && !document.querySelector('#jp_grid').hidden;"), timeout=6.0, desc="Lock Chat Vote resolved clue back to board")

            # 4. EventSub directed session_reconnect carryover + backdrop redemption + Pause + Teardown
            mock_tw.send_eventsub({
                "metadata": {"message_id": "es-rec-1", "message_type": "session_reconnect"},
                "payload": {"session": {"reconnect_url": f"ws://{ws_base}/eventsub-reconnect"}},
            })
            c.wait_until(lambda: any("eventsub-reconnect" in p for p in mock_tw.es_paths), timeout=6.0, desc="EventSub directed reconnect hit /eventsub-reconnect")
            self.assertEqual(mock_tw.helix_sub_count, 1, "directed reconnect must preserve subscription without re-POSTing")

            mock_tw.send_eventsub({
                "metadata": {"message_id": "es-bg-1", "message_type": "notification", "subscription_type": "channel.channel_points_custom_reward_redemption.add", "subscription_version": "1"},
                "payload": {"subscription": {"id": "sub-e2e-1", "type": "channel.channel_points_custom_reward_redemption.add", "version": "1"}, "event": {"id": "red-bg-1", "broadcaster_user_id": "bc-e2e", "user_id": "v-bg", "user_name": "BgFan", "reward": {"id": "rew-bg", "title": "BG"}, "user_input": ""}},
            })
            c.wait_until(lambda: c.page_js("return typeof cyber === 'object' && !!cyber.on;"), timeout=5.0, desc="Channel Points backdrop switched to Gibson 3D")

            c.eval_js("document.querySelector('#pg_st_tw_pause').click();")
            self.assertTrue(c.page_js("return twitchShow.getStatus().gate.paused;"))

            c.eval_js("document.querySelector('#pg_st_close').click();")
            c.wait_until(
                lambda: c.page_js("return !document.body.classList.contains('pgstage') && !twitchShow.isActive() && !twitchShow.isConsentPending();"),
                timeout=6.0,
                desc="#pg_st_close tore down Stage Mode and Twitch sessions",
            )
            with mock_tw.lock:
                rx_copy = list(mock_tw.irc_rx)
            self.assertTrue(any(ln.startswith("PONG :tmi.twitch.tv") for ln in rx_copy), rx_copy)
            self.assertFalse(any("PRIVMSG" in ln for ln in rx_copy), rx_copy)
            self.assertIsNone(c.page_js("return localStorage.getItem('ra_tok');"))

            # 5. Offline zero-config couch play works with zero Twitch connectivity
            c.page_js("jeopardyOpen('classic');")
            c.wait_until(lambda: c.eval_js("return !!document.querySelector('#jp_grid .jp_tile');"), timeout=5.0, desc="Offline Daypardy opened")
            c.eval_js("document.querySelector('#jp_grid .jp_tile').click();")
            c.wait_until(lambda: c.eval_js("return document.querySelectorAll('#jp_choices button').length === 4;"), timeout=5.0, desc="Offline clue choices visible")
            c.eval_js("document.querySelector('#jp_choices button').click(); document.querySelector('#cl').click();")
            self.assertEqual(c.page_js("return document.querySelectorAll('#jp_scores .jp_podium').length;"), 0)

            # 6. Mobile 390x844 Stage Mode + Twitch tally fit & zero horizontal overflow
            c.cmd("WebDriver:SetWindowRect", {"width": 390, "height": 844})
            c.navigate("about:blank")
            c.navigate(f"http://127.0.0.1:{self.srv_port}/?phone=1")
            c.wait_until(
                lambda: c.page_js("return typeof jeopardyOpen === 'function' && typeof twitchShow === 'object' && document.body.classList.contains('phone');"),
                timeout=15.0,
                desc="Mobile phone boot ready for Pass 67",
            )
            c.eval_js(
                "window.__bbErrors = [];"
                "window.addEventListener('error', e => window.__bbErrors.push(e.message));"
                "window.addEventListener('unhandledrejection', e => window.__bbErrors.push(String(e.reason)));"
                "document.querySelector('#cl')?.click();"
            )
            c.page_js(f"""
              jeopardyOpen('classic', {{ stage: true }});
              twitchShow.connectChat('teststreamer', {{ allowLoopback: true, url: 'ws://{ws_base}/irc' }});
            """)
            c.wait_until(
                lambda: c.page_js("return document.body.classList.contains('pgstage') && twitchShow.getStatus().chat.status === 'LIVE' && document.querySelectorAll('#jp_grid .jp_tile').length === 30;"),
                timeout=10.0,
                desc="Mobile Stage Mode + IRC LIVE",
            )
            c.eval_js("document.querySelector('#jp_grid .jp_tile').click();")
            c.wait_until(lambda: c.eval_js("return !document.querySelector('#jp_stage').hidden;"), timeout=5.0, desc="Mobile clue open")
            mock_tw.send_irc("@id=mob-b1;user-id=m-1;display-name=MobPal :m!m@m PRIVMSG #teststreamer :!buzz")
            mock_tw.send_irc("@id=mob-v1;user-id=m-2;display-name=MobV1 :v!v@v PRIVMSG #teststreamer :!c")
            mock_tw.send_irc("@id=mob-v2;user-id=m-3;display-name=MobV2 :w!w@w PRIVMSG #teststreamer :!d")
            mob67 = c.wait_until(
                lambda: c.eval_js("""
                  const t = document.querySelector('#jp_tw_tally'), w = document.querySelector('#jp_wrap');
                  if (!t || t.hidden || !t.textContent.includes('2 votes')) return null;
                  const btns = [...document.querySelectorAll('#pg_stage_bar button')].filter(b => getComputedStyle(b).display !== 'none');
                  return {
                    sw: w.scrollWidth, cw: w.clientWidth,
                    docSw: document.documentElement.scrollWidth, iw: innerWidth,
                    maxRight: Math.max(...btns.map(b => b.getBoundingClientRect().right)),
                    hasHostRoot: !!document.querySelector('#pg_host_root'),
                  };
                """),
                timeout=8.0,
                desc="Mobile Stage Mode Twitch tally fit",
            )
            self.assertLessEqual(mob67["sw"], mob67["cw"] + 2, mob67)
            self.assertLessEqual(mob67["docSw"], mob67["iw"] + 2, mob67)
            self.assertLessEqual(mob67["maxRight"], mob67["iw"] + 2, mob67)
            self.assertFalse(mob67["hasHostRoot"], mob67)
            shot_mob = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass67_mobile_stage_tally.png").write_bytes(base64.b64decode(shot_mob["value"]))

            c.eval_js("document.querySelector('#pg_st_close').click();")
            c.wait_until(lambda: c.page_js("return !document.body.classList.contains('pgstage') && !twitchShow.isActive();"), timeout=5.0, desc="Mobile close cleanup")
            self.assertEqual(c.eval_js("return window.__bbErrors || [];"), [])
        finally:
            mock_tw.close()
            try:
                c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 800})
                c.page_js("if(typeof twitchShowTeardown==='function') twitchShowTeardown(true); if(typeof partyStageUnmount==='function') partyStageUnmount(); if(typeof resetBonusCleanup==='function') resetBonusCleanup(null); if(typeof cyberOff==='function') cyberOff(); if(typeof glowSet==='function') glowSet(false); document.querySelector('#cl')?.click();")
            except Exception:
                pass



    def test_pass68_craft_polish_pack_e2e(self):
        import base64
        import pathlib

        c = self.client
        c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 800})
        c.navigate("about:blank")
        c.navigate(f"http://127.0.0.1:{self.srv_port}/")
        c.wait_until(
            lambda: c.eval_js("return typeof enterTV === 'function' && typeof stepBackdrop === 'function' && typeof jeopardyOpen === 'function';"),
            timeout=15.0,
            desc="desktop boot for Pass 68 E2E",
        )
        try:
            c.page_js(
                "window.__bbErrors = [];"
                "window.addEventListener('error', e => window.__bbErrors.push(e.message));"
                "window.addEventListener('unhandledrejection', e => window.__bbErrors.push(String(e.reason || 'rejection')));"
                "document.querySelector('#cl')?.click();"
            )

            # 1. Windowed #vizhole swipe steps MilkDrop without showing #bg_toast.on
            c.page_js("""
                window.__p68Viz = null;
                (async () => {
                  if (typeof applyTheme === 'function' && themeName === 'ghost') applyTheme('steel');
                  if (typeof setKara === 'function' && kara) setKara(false);
                  if (typeof fill === 'boolean' && fill) setFill(false);
                  if (typeof stage === 'number' && stage) setStage(false);
                  if (typeof wall === 'boolean' && wall) setWall(false);
                  if (typeof idle === 'boolean' && idle) idleSet(false);
                  await initViz();
                  const before = pIdx;
                  const vh = document.querySelector('#vizhole');
                  vh.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'mouse', button: 0, pointerId: 31, clientX: 220, clientY: 80, bubbles: true }));
                  window.dispatchEvent(new PointerEvent('pointerup', { pointerType: 'mouse', button: 0, pointerId: 31, clientX: 80, clientY: 82, bubbles: true }));
                  await new Promise(r => setTimeout(r, 40));
                  window.__p68Viz = {
                    before, after: pIdx,
                    wall, fill, stage, idle,
                    toastOn: !!document.querySelector('#bg_toast')?.classList.contains('on'),
                  };
                })().catch(e => { window.__p68Viz = { err: String(e) }; });
            """)
            viz_res = c.wait_until(lambda: c.eval_js("return window.__p68Viz;"), timeout=8.0, desc="windowed #vizhole swipe")
            self.assertNotIn("err", viz_res, viz_res)
            self.assertFalse(viz_res["wall"], viz_res)
            self.assertNotEqual(viz_res["before"], viz_res["after"], viz_res)
            self.assertFalse(viz_res["toastOn"], viz_res)

            # 2. TV Mode desktop toast obstacle clearance (cinema + mtv)
            c.page_js("""
                S.track = { uri: 'spotify:track:tv68', id: 'tv68', name: 'Signal Horizon', artists: 'DayAmp Trio', album: 'Polish Pack' };
                S.playing = true; S.dur = 120000; S.pos = 30000; S.ts = performance.now();
                lyrFor = S.track.uri;
                lyr = { synced: true, lines: [{ t: 10000, text: 'Prev' }, { t: 25000, text: 'Active Broadcast Line' }, { t: 50000, text: 'Next' }] };
                lyrIdx = -1; tickLyrics(curPos());
                enterTV();
            """)
            c.wait_until(
                lambda: c.page_js("return getComputedStyle(document.querySelector('#stack')).visibility === 'hidden' && document.body.classList.contains('tv-hud-show');"),
                timeout=4.0,
                desc="TV Mode steady state ready",
            )
            c.page_js("window.__p68TvD = stepBackdrop(1, { source: 'wall' });")
            tv_desk = c.wait_until(
                lambda: c.page_js("""
                    const t = document.querySelector('#bg_toast');
                    if (!t || !t.classList.contains('on')) return null;
                    const rect = s => {
                      const el = document.querySelector(s);
                      if (!el || el.hidden) return null;
                      const cs = getComputedStyle(el);
                      if (cs.display === 'none' || cs.visibility === 'hidden') return null;
                      const r = el.getBoundingClientRect();
                      return r.height > 0 ? { l: r.left, t: r.top, r: r.right, b: r.bottom } : null;
                    };
                    const ov = (a, b) => !!(a && b && a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t);
                    const tr = rect('#bg_toast');
                    const obs = ['card', 'clk', 'lyr', 'hud'].reduce((acc, k, i) => {
                      const sel = ['#idcard', '#idclkwrap', '#idlyr', '#tvhud'][i];
                      acc[k] = rect(sel);
                      return acc;
                    }, {});
                    return {
                      tr, obs,
                      ovCard: ov(tr, obs.card), ovClk: ov(tr, obs.clk),
                      ovLyr: ov(tr, obs.lyr), ovHud: ov(tr, obs.hud),
                      txt: t.textContent,
                    };
                """),
                timeout=5.0,
                desc="TV desktop toast rendered",
            )
            self.assertFalse(tv_desk["ovCard"], tv_desk)
            self.assertFalse(tv_desk["ovClk"], tv_desk)
            self.assertFalse(tv_desk["ovLyr"], tv_desk)
            self.assertFalse(tv_desk["ovHud"], tv_desk)
            shot_tv_d = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass68_tv_toast_desktop.png").write_bytes(base64.b64decode(shot_tv_d["value"]))
            c.page_js("tvSetLayout('mtv', true); stepBackdrop(1, { source: 'wall' });")
            tv_mtv = c.page_js("""
                const el = document.querySelector('#bg_toast');
                const tr = el.getBoundingClientRect();
                const lr = document.querySelector('#idlyr').getBoundingClientRect();
                const hr = document.querySelector('#tvhud').getBoundingClientRect();
                const ov = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
                return { ovLyr: ov(tr, lr), ovHud: ov(tr, hr), trTop: tr.top, trBot: tr.bottom, lrTop: lr.top, lrBot: lr.bottom, hrTop: hr.top };
            """)
            self.assertFalse(tv_mtv["ovLyr"], tv_mtv)
            self.assertFalse(tv_mtv["ovHud"], tv_mtv)
            c.page_js("idleSet(false);")

            # 3. Daypardy Stage Mode: Daily Double centering & #jp_ans_row hidden until wager lock
            c.page_js("""
                jeopardyOpen('classic', { stage: true });
                let ddFound = false;
                for (let i = 0; i < 30; i++) {
                  const tile = document.querySelectorAll('#jp_grid .jp_tile')[i];
                  if (!tile) break;
                  tile.click();
                  if (document.querySelector('#jp_stage')?.dataset.phase === 'dd') { ddFound = true; break; }
                  document.querySelector('#jp_skip')?.click();
                }
                window.__p68DdFound = ddFound;
            """)
            self.assertTrue(c.eval_js("return window.__p68DdFound === true;"), "No DD tile found on board")
            dd_m = c.eval_js("""
                const st = document.querySelector('#jp_stage').getBoundingClientRect();
                const dd = document.querySelector('#jp_dd_box').getBoundingClientRect();
                const ans = document.querySelector('#jp_ans_row');
                const ddCenter = (dd.left + dd.right) / 2;
                const stCenter = (st.left + st.right) / 2;
                return {
                  phase: document.querySelector('#jp_stage').dataset.phase,
                  ddCenter, stCenter, diff: Math.abs(ddCenter - stCenter),
                  ansDisp: getComputedStyle(ans).display,
                  ddHidden: document.querySelector('#jp_dd_box').hidden,
                };
            """)
            self.assertEqual(dd_m["phase"], "dd", dd_m)
            self.assertFalse(dd_m["ddHidden"], dd_m)
            self.assertLessEqual(dd_m["diff"], 6.0, dd_m)
            self.assertEqual(dd_m["ansDisp"], "none", dd_m)
            shot_dd = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass68_jp_dd_desktop.png").write_bytes(base64.b64decode(shot_dd["value"]))

            c.eval_js("document.querySelector('#jp_wager_go').click();")
            after_wager = c.eval_js("return { ddDisp: getComputedStyle(document.querySelector('#jp_dd_box')).display, ansDisp: getComputedStyle(document.querySelector('#jp_ans_row')).display };")
            self.assertEqual(after_wager["ddDisp"], "none", after_wager)
            self.assertNotEqual(after_wager["ansDisp"], "none", after_wager)
            c.eval_js("document.querySelector('#pg_st_close').click();")

            # 4. Mobile 390x844: TV Mode notched safe-area clearance + Daypardy #jp_in wrap
            c.cmd("WebDriver:SetWindowRect", {"width": 390, "height": 844})
            c.navigate("about:blank")
            c.navigate(f"http://127.0.0.1:{self.srv_port}/?phone=1")
            c.wait_until(
                lambda: c.page_js("return typeof enterTV === 'function' && typeof jeopardyOpen === 'function' && document.body.classList.contains('phone');"),
                timeout=15.0,
                desc="phone boot for Pass 68 E2E",
            )
            c.page_js("""
                window.__bbErrors = [];
                window.__p68MobReady = false;
                window.addEventListener('error', e => window.__bbErrors.push(e.message));
                window.addEventListener('unhandledrejection', e => window.__bbErrors.push(String(e.reason || 'rejection')));
                document.querySelector('#cl')?.click();
                localStorage.removeItem('ra_tv_layout');
                (async () => {
                  S.track = { uri: 'spotify:track:tv68mob', id: 'tv68mob', name: 'Pocket Signal', artists: 'Mobile Trio', album: 'Compact' };
                  S.playing = true; S.dur = 90000; S.pos = 30000; S.ts = performance.now();
                  lyrFor = S.track.uri;
                  lyr = { synced: true, lines: [{ t: 10000, text: 'Prev' }, { t: 25000, text: 'Mobile Broadcast Chorus' }, { t: 50000, text: 'Next' }] };
                  lyrIdx = -1; tickLyrics(curPos());
                  enterTV();
                  await initViz();
                  document.querySelector('#tvhud').style.bottom = '34px';
                  tvSyncHud();
                  await new Promise(r => setTimeout(r, 320));
                  await stepBackdrop(1, { source: 'wall' });
                  window.__p68MobReady = true;
                })().catch(e => { window.__p68MobErr = String(e); });
            """)
            tv_mob = c.wait_until(
                lambda: c.page_js("""
                    if (window.__p68MobErr) return { err: window.__p68MobErr };
                    if (!window.__p68MobReady) return null;
                    const t = document.querySelector('#bg_toast');
                    if (!t || !t.classList.contains('on')) return null;
                    if (getComputedStyle(document.querySelector('#stack')).visibility !== 'hidden') return null;
                    const rect = s => {
                      const el = document.querySelector(s);
                      if (!el || el.hidden) return null;
                      const cs = getComputedStyle(el);
                      if (cs.display === 'none' || cs.visibility === 'hidden') return null;
                      const r = el.getBoundingClientRect();
                      return { l: r.left, t: r.top, r: r.right, b: r.bottom, h: r.height };
                    };
                    const ov = (a, b) => !!(a && b && a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t);
                    const tr = rect('#bg_toast'), cr = rect('#idcard'), lr = rect('#idlyr'), hr = rect('#tvhud');
                    return {
                      hudVar: parseInt(document.querySelector('#idle').style.getPropertyValue('--tv-hud-h') || '0', 10),
                      minExpected: Math.ceil(hr.h + 34 + 12),
                      tr, cr, lr, hr,
                      ovCard: ov(tr, cr), ovLyr: ov(tr, lr), ovHud: ov(tr, hr),
                      lyrGap: hr.t - lr.b,
                      docSw: document.documentElement.scrollWidth, iw: innerWidth,
                    };
                """),
                timeout=8.0,
                desc="TV mobile notched-HUD + toast metrics",
            )
            self.assertNotIn("err", tv_mob, tv_mob)
            self.assertGreaterEqual(tv_mob["hudVar"], tv_mob["minExpected"], tv_mob)
            self.assertGreaterEqual(tv_mob["lyrGap"], 8, tv_mob)
            self.assertFalse(tv_mob["ovCard"], tv_mob)
            self.assertFalse(tv_mob["ovLyr"], tv_mob)
            self.assertFalse(tv_mob["ovHud"], tv_mob)
            self.assertLessEqual(tv_mob["docSw"], tv_mob["iw"] + 1, tv_mob)
            shot_tv_m = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass68_tv_toast_mobile.png").write_bytes(base64.b64decode(shot_tv_m["value"]))
            c.page_js("document.querySelector('#tvhud').style.bottom = ''; idleSet(false);")

            c.page_js("jeopardyOpen('classic', { stage: true }); document.querySelector('#jp_grid .jp_tile').click();")
            jp_mob = c.wait_until(
                lambda: c.eval_js("""
                    const st = document.querySelector('#jp_stage');
                    if (!st || st.hidden) return null;
                    if (st.dataset.phase === 'dd') document.querySelector('#jp_wager_go')?.click();
                    const inp = document.querySelector('#jp_in').getBoundingClientRect();
                    const go = document.querySelector('#jp_go').getBoundingClientRect();
                    const sk = document.querySelector('#jp_skip').getBoundingClientRect();
                    const w = document.querySelector('#jp_wrap');
                    return {
                      inpW: inp.width, inpBot: inp.bottom,
                      goTop: go.top, skipTop: sk.top,
                      sw: w.scrollWidth, cw: w.clientWidth,
                      docSw: document.documentElement.scrollWidth, iw: innerWidth,
                    };
                """),
                timeout=5.0,
                desc="mobile 390px #jp_in flex-wrap clue layout",
            )
            self.assertGreaterEqual(jp_mob["inpW"], 300, jp_mob)
            self.assertGreaterEqual(jp_mob["goTop"], jp_mob["inpBot"] - 2, jp_mob)
            self.assertLessEqual(abs(jp_mob["goTop"] - jp_mob["skipTop"]), 2, jp_mob)
            self.assertLessEqual(jp_mob["sw"], jp_mob["cw"] + 2, jp_mob)
            self.assertLessEqual(jp_mob["docSw"], jp_mob["iw"] + 2, jp_mob)
            shot_jp_m = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass68_jp_mobile_wrap.png").write_bytes(base64.b64decode(shot_jp_m["value"]))
            c.eval_js("document.querySelector('#pg_st_close').click();")
            self.assertEqual(c.eval_js("return window.__bbErrors || [];"), [])
        finally:
            try:
                c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 800})
                c.page_js("localStorage.removeItem('ra_kara'); if(typeof partyStageUnmount==='function') partyStageUnmount(); if(typeof resetBonusCleanup==='function') resetBonusCleanup(null); if(typeof idleSet==='function' && typeof idle==='boolean' && idle) idleSet(false); if(typeof cyberOff==='function') cyberOff(); if(typeof glowSet==='function') glowSet(false); document.querySelector('#cl')?.click();")
            except Exception:
                pass



    def test_pass69_mobile_landscape_layout_and_no_collisions(self):
        import base64
        c = self.client
        shot_dir = pathlib.Path("/tmp/landscape_after")
        shot_dir.mkdir(parents=True, exist_ok=True)
        c.cmd("WebDriver:SetWindowRect", {"width": 844, "height": 390})
        c.navigate("about:blank")
        c.navigate(f"http://127.0.0.1:{self.srv_port}/")
        c.wait_until(
            lambda: c.page_js(
                "return innerWidth === 844 && innerHeight === 390 "
                "&& typeof triviaOpen === 'function' && typeof whoselineOpen === 'function' "
                "&& typeof jeopardyOpen === 'function' && typeof virtualPianoOpen === 'function';"
            ),
            timeout=15.0,
            desc="desktop/landscape 844x390 boot",
        )
        try:
            c.eval_js(
                "window.__bbErrors = [];"
                "window.addEventListener('error', e => window.__bbErrors.push(e.message));"
                "window.addEventListener('unhandledrejection', e => window.__bbErrors.push(String(e.reason || 'rejection')));"
                "document.querySelector('#cl')?.click();"
            )

            # 1. Main landscape stack + sleek thin dark scrollbar on #menu and #list
            main_m = c.page_js("""
                openMenu({ clientX: 60, clientY: 30, stopPropagation() {} });
                const menu = document.getElementById('menu');
                const mr = menu.getBoundingClientRect();
                const menuStyle = getComputedStyle(menu);
                const listStyle = getComputedStyle(document.getElementById('list'));
                const ovx = document.documentElement.scrollWidth - document.documentElement.clientWidth;
                return {
                    phone: !!document.body.classList.contains('phone'),
                    ovx,
                    menuDisp: menuStyle.display,
                    menuSb: menuStyle.scrollbarWidth,
                    listSb: listStyle.scrollbarWidth,
                    menuTop: mr.top,
                    menuBot: mr.bottom,
                    ih: innerHeight,
                };
            """)
            self.assertFalse(main_m["phone"], main_m)
            self.assertLessEqual(main_m["ovx"], 1, main_m)
            self.assertEqual(main_m["menuDisp"], "block", main_m)
            self.assertEqual(main_m["menuSb"], "thin", main_m)
            self.assertEqual(main_m["listSb"], "thin", main_m)
            self.assertGreaterEqual(main_m["menuTop"], 0, main_m)
            self.assertLessEqual(main_m["menuBot"], main_m["ih"] + 1, main_m)
            shot = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            (shot_dir / "dayamp_menu_844x390.png").write_bytes(base64.b64decode(shot["value"]))
            c.page_js("document.getElementById('menu').style.display = 'none'; place();")
            shot = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            (shot_dir / "dayamp_stack_844x390.png").write_bytes(base64.b64decode(shot["value"]))

            # 2. DayTrivia Stage: zero #tr_q overlap with options, fits inside 390px height
            c.page_js("triviaOpen(); partyStageSet(true);")
            tr_m = c.wait_until(
                lambda: c.eval_js("""
                    const q = document.getElementById('tr_q');
                    const opts = document.getElementById('tr_opts');
                    const acts = document.querySelector('#tr_wrap .tr_acts');
                    const w = document.getElementById('tr_wrap');
                    if (!q || !opts || !acts || !w) return null;
                    const qr = q.getBoundingClientRect(), or = opts.getBoundingClientRect(), ar = acts.getBoundingClientRect();
                    return {
                        qScrollH: q.scrollHeight, qClientH: q.clientHeight,
                        qBot: qr.bottom, optsTop: or.top, actsBot: ar.bottom,
                        sw: w.scrollWidth, cw: w.clientWidth,
                        ovx: document.documentElement.scrollWidth - document.documentElement.clientWidth,
                        ih: innerHeight,
                    };
                """),
                timeout=5.0,
                desc="DayTrivia stage landscape metrics",
            )
            self.assertLessEqual(tr_m["qScrollH"], tr_m["qClientH"] + 2, tr_m)
            self.assertLessEqual(tr_m["qBot"], tr_m["optsTop"] + 1, tr_m)
            self.assertLessEqual(tr_m["actsBot"], tr_m["ih"] + 1, tr_m)
            self.assertLessEqual(tr_m["sw"], tr_m["cw"] + 2, tr_m)
            self.assertLessEqual(tr_m["ovx"], 1, tr_m)
            shot = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            (shot_dir / "dayamp_trivia_844x390.png").write_bytes(base64.b64decode(shot["value"]))
            c.eval_js("document.querySelector('#pg_st_close').click();")

            # 3. Day's Line Stage: zero #wl_stage collision with #wl_msg, buttons inside stage
            c.page_js("whoselineOpen('hoedown'); partyStageSet(true);")
            wl_m = c.wait_until(
                lambda: c.eval_js("""
                    const st = document.getElementById('wl_stage');
                    const flow = document.querySelector('#wl_wrap .wl_flow_bar');
                    const msg = document.getElementById('wl_msg');
                    const w = document.getElementById('wl_wrap');
                    if (!st || !flow || !msg || !w) return null;
                    const sr = st.getBoundingClientRect(), fr = flow.getBoundingClientRect(), mr = msg.getBoundingClientRect();
                    return {
                        stBot: sr.bottom, flowBot: fr.bottom,
                        msgTop: mr.top, msgBot: mr.bottom,
                        sw: w.scrollWidth, cw: w.clientWidth,
                        ovx: document.documentElement.scrollWidth - document.documentElement.clientWidth,
                        ih: innerHeight,
                    };
                """),
                timeout=5.0,
                desc="Day's Line stage landscape metrics",
            )
            self.assertLessEqual(wl_m["flowBot"], wl_m["stBot"] + 1, wl_m)
            self.assertLessEqual(wl_m["stBot"], wl_m["msgTop"] + 1, wl_m)
            self.assertLessEqual(wl_m["msgBot"], wl_m["ih"] + 2, wl_m)
            self.assertLessEqual(wl_m["sw"], wl_m["cw"] + 2, wl_m)
            self.assertLessEqual(wl_m["ovx"], 1, wl_m)
            shot = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            (shot_dir / "dayamp_whoseline_844x390.png").write_bytes(base64.b64decode(shot["value"]))
            c.eval_js("document.querySelector('#pg_st_close').click();")

            # 4. Daypardy! Stage: all 30 tiles fit inside 390px height + clue view fits cleanly
            c.page_js("jeopardyOpen('classic'); partyStageSet(true);")
            jp_m = c.wait_until(
                lambda: c.eval_js("""
                    const tiles = [...document.querySelectorAll('#jp_grid .jp_tile')];
                    const w = document.getElementById('jp_wrap');
                    if (tiles.length < 30 || !w) return null;
                    const last = tiles[tiles.length - 1].getBoundingClientRect();
                    const first = tiles[0].getBoundingClientRect();
                    return {
                        count: tiles.length, firstTop: first.top, lastBot: last.bottom,
                        sw: w.scrollWidth, cw: w.clientWidth,
                        ovx: document.documentElement.scrollWidth - document.documentElement.clientWidth,
                        ih: innerHeight,
                    };
                """),
                timeout=5.0,
                desc="Daypardy board landscape metrics",
            )
            self.assertEqual(jp_m["count"], 30, jp_m)
            self.assertLessEqual(jp_m["lastBot"], jp_m["ih"] + 2, jp_m)
            self.assertLessEqual(jp_m["sw"], jp_m["cw"] + 2, jp_m)
            self.assertLessEqual(jp_m["ovx"], 1, jp_m)
            shot = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            (shot_dir / "dayamp_daypardy_board_844x390.png").write_bytes(base64.b64decode(shot["value"]))

            c.eval_js("""
                const tiles = document.querySelectorAll('#jp_grid .jp_tile:not(.used)');
                for (const t of tiles) {
                    t.click();
                    const st = document.getElementById('jp_stage');
                    if (st && st.dataset.phase === 'dd') {
                        document.getElementById('jp_wager_go')?.click();
                    }
                    break;
                }
            """)
            jp_clue_m = c.wait_until(
                lambda: c.eval_js("""
                    const st = document.getElementById('jp_stage');
                    const ans = document.getElementById('jp_ans_row');
                    const msg = document.getElementById('jp_msg');
                    if (!st || st.hidden || !ans || !msg) return null;
                    const sr = st.getBoundingClientRect(), ar = ans.getBoundingClientRect(), mr = msg.getBoundingClientRect();
                    return { stBot: sr.bottom, ansBot: ar.bottom, msgTop: mr.top, msgBot: mr.bottom, ih: innerHeight };
                """),
                timeout=5.0,
                desc="Daypardy clue landscape metrics",
            )
            self.assertLessEqual(jp_clue_m["ansBot"], jp_clue_m["stBot"] + 2, jp_clue_m)
            self.assertLessEqual(jp_clue_m["stBot"], jp_clue_m["msgTop"] + 2, jp_clue_m)
            self.assertLessEqual(jp_clue_m["msgBot"], jp_clue_m["ih"] + 1, jp_clue_m)
            shot = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            (shot_dir / "dayamp_daypardy_clue_844x390.png").write_bytes(base64.b64decode(shot["value"]))
            c.eval_js("document.querySelector('#pg_st_close').click();")

            # 5. VirtualPiano Stage: tall playable keys >= 100px, roll >= 75px, zero bar collision
            c.page_js("virtualPianoOpen(); vpSetStage(true);")
            vp_m = c.wait_until(
                lambda: c.eval_js("""
                    const bar = document.querySelector('#vp_stage_layer .vp_st_bar');
                    const roll = document.getElementById('vp_st_roll');
                    const keys = document.getElementById('vp_st_keys');
                    if (!bar || !roll || !keys) return null;
                    const br = bar.getBoundingClientRect(), rr = roll.getBoundingClientRect(), kr = keys.getBoundingClientRect();
                    return {
                        barBot: br.bottom, rollTop: rr.top, rollH: rr.height,
                        keysTop: kr.top, keysH: kr.height, keysBot: kr.bottom,
                        ih: innerHeight,
                    };
                """),
                timeout=5.0,
                desc="VirtualPiano stage landscape metrics",
            )
            self.assertGreaterEqual(vp_m["keysH"], 100, vp_m)
            self.assertGreaterEqual(vp_m["rollH"], 75, vp_m)
            self.assertLessEqual(vp_m["barBot"], vp_m["rollTop"] + 1, vp_m)
            self.assertLessEqual(vp_m["keysBot"], vp_m["ih"] + 1, vp_m)
            shot = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            (shot_dir / "dayamp_piano_stage_844x390.png").write_bytes(base64.b64decode(shot["value"]))
            c.page_js("vpSetStage(false); closeSetupModal();")

            # 6. Sing Stage: all #sng_st_bar buttons fit without clipping behind EXIT STAGE
            c.page_js("setSingStage(true); singFreeStart(true);")
            sng_m = c.wait_until(
                lambda: c.eval_js("""
                    const bar = document.getElementById('sng_st_bar');
                    const ex = bar?.querySelector('button.exit');
                    if (!bar || !ex) return null;
                    const er = ex.getBoundingClientRect();
                    return {
                        sw: bar.scrollWidth, cw: bar.clientWidth,
                        h: bar.getBoundingClientRect().height,
                        exitRight: er.right, iw: innerWidth,
                    };
                """),
                timeout=5.0,
                desc="Sing stage landscape bar metrics",
            )
            self.assertLessEqual(sng_m["sw"], sng_m["cw"] + 2, sng_m)
            self.assertLessEqual(sng_m["h"], 42, sng_m)
            self.assertLessEqual(sng_m["exitRight"], sng_m["iw"] + 1, sng_m)
            shot = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            (shot_dir / "dayamp_sing_stage_844x390.png").write_bytes(base64.b64decode(shot["value"]))
            c.page_js("setSingStage(false);")

            # 7. TV Mode Cinema + 3-line synced lyrics + HUD: zero overlap
            c.page_js("""
                S.track = { uri: 'spotify:track:tv69l', id: 'tv69l', name: 'Midnight City (Extended Cut)', artists: 'M83', album: 'Hurry Up, Were Dreaming' };
                S.playing = true; S.dur = 243000; S.pos = 42000; S.ts = performance.now();
                lyrFor = S.track.uri;
                lyr = { synced: true, lines: [{ t: 38000, text: 'Waiting in a car' }, { t: 41000, text: 'Waiting for a ride in the dark' }, { t: 46000, text: 'The night city grows' }] };
                lyrIdx = -1; tickLyrics(curPos());
                enterTV(); tvSetLayout('cinema', true); tvSetLyrics(true, true); tvHudWake(20000); idlePaint(); tvPaintLyrics();
            """)
            tv_m = c.wait_until(
                lambda: c.page_js("""
                    if (!document.body.classList.contains('idle') || !document.body.classList.contains('tv-hud-show')) return null;
                    const lyrEl = document.getElementById('idlyr'), hudEl = document.getElementById('tvhud');
                    if (!lyrEl || !hudEl) return null;
                    if (parseFloat(getComputedStyle(hudEl).opacity) < 0.99) return null;
                    if (parseFloat(getComputedStyle(lyrEl).bottom) < 55) return null;
                    const r = id => { const el = document.getElementById(id); if (!el || el.hidden) return null; const b = el.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom }; };
                    const ov = (a, b) => !!(a && b && a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t);
                    const card = r('idcard'), clk = r('idclkwrap'), lyrB = r('idlyr'), hud = r('tvhud');
                    return {
                        card, clk, lyrB, hud, ih: innerHeight,
                        curTxt: document.getElementById('idl_cur')?.textContent || '',
                        ovCardClk: ov(card, clk), ovCardLyr: ov(card, lyrB), ovLyrHud: ov(lyrB, hud),
                    };
                """),
                timeout=5.0,
                desc="TV Mode cinema 844x390 layout",
            )
            self.assertIn("Waiting for a ride", tv_m["curTxt"], tv_m)
            self.assertFalse(tv_m["ovCardClk"], tv_m)
            self.assertFalse(tv_m["ovCardLyr"], tv_m)
            self.assertFalse(tv_m["ovLyrHud"], tv_m)
            self.assertLessEqual(tv_m["hud"]["b"], tv_m["ih"] + 1, tv_m)
            shot = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            (shot_dir / "dayamp_tv_cinema_844x390.png").write_bytes(base64.b64decode(shot["value"]))
            c.page_js("idleSet(false);")

            # 8. Compact mobile landscape 667x375 (iPhone SE landscape) sanity check
            c.cmd("WebDriver:SetWindowRect", {"width": 667, "height": 375})
            c.wait_until(lambda: c.eval_js("return innerWidth === 667 && innerHeight === 375;"), timeout=5.0, desc="resize 667x375")
            c.page_js("triviaOpen(); partyStageSet(true);")
            se_m = c.wait_until(
                lambda: c.eval_js("""
                    const q = document.getElementById('tr_q'), opts = document.getElementById('tr_opts');
                    if (!q || !opts) return null;
                    return {
                        qBot: q.getBoundingClientRect().bottom,
                        optsTop: opts.getBoundingClientRect().top,
                        ovx: document.documentElement.scrollWidth - document.documentElement.clientWidth,
                    };
                """),
                timeout=5.0,
                desc="667x375 DayTrivia sanity",
            )
            self.assertLessEqual(se_m["qBot"], se_m["optsTop"] + 1, se_m)
            self.assertLessEqual(se_m["ovx"], 1, se_m)
            c.eval_js("document.querySelector('#pg_st_close').click();")

            self.assertEqual(c.eval_js("return window.__bbErrors || [];"), [])
        finally:
            try:
                c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 800})
                c.page_js("localStorage.removeItem('ra_tv_layout'); localStorage.removeItem('ra_tv_lyr'); if(typeof partyStageUnmount==='function') partyStageUnmount(); if(typeof vpSetStage==='function' && typeof vpSt==='object' && vpSt.stage) vpSetStage(false); if(typeof setSingStage==='function' && document.body.classList.contains('sngstage')) setSingStage(false); if(typeof idleSet==='function' && typeof idle==='boolean' && idle) idleSet(false); closeSetupModal(); if(document.getElementById('menu')) document.getElementById('menu').style.display='none';")
            except Exception:
                pass



    def test_pass70_daypardy_bank_and_twitch_creator_rules(self):
        import base64
        c = self.client
        shot_dir = pathlib.Path("/tmp")
        try:
            c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 800})
            c.navigate("about:blank")
            c.navigate(f"http://127.0.0.1:{self.srv_port}/")
            c.wait_until(
                lambda: c.page_js("return typeof jeopardyOpen === 'function' && typeof twitchShow === 'object';"),
                timeout=15.0,
                desc="boot ready for Pass 70 Daypardy bank & Twitch creator rules",
            )
            c.eval_js(
                "window.__bbErrors = [];"
                "window.addEventListener('error', e => window.__bbErrors.push(e.message));"
                "window.addEventListener('unhandledrejection', e => window.__bbErrors.push(String(e.reason)));"
                "localStorage.removeItem('ra_jp_seen'); localStorage.removeItem('ra_tw_rules_v1');"
                "document.querySelector('#cl')?.click();"
            )

            # 1. Open Daypardy! and wait for lazy DAYAMP_DAYPARDY_PACK (90 cats / 1350 clues / depth 15)
            c.page_js("jeopardyOpen('classic');")
            stats70 = c.wait_until(
                lambda: c.page_js("const s = jeopardyStats(); return (s.packLoaded && s.categories === 90 && s.clues === 1350 && s.minDepth === 15) ? s : null;"),
                timeout=8.0,
                desc="lazy vendor/daypardy-pack.js hydrated full 90-category 1350-clue bank",
            )
            self.assertEqual(stats70["categories"], 90, stats70)
            self.assertEqual(stats70["clues"], 1350, stats70)
            self.assertEqual(stats70["minDepth"], 15, stats70)

            # 2. Switch to General & World mode and deal two Fresh Boards with zero overlap
            c.eval_js("document.querySelector('#jp_m_general').click();")
            cats1 = c.wait_until(
                lambda: c.page_js("const cs = [...document.querySelectorAll('#jp_grid .jp_cat')].map(e => e.textContent); return (document.querySelector('#jp_m_general')?.classList.contains('on') && cs.length === 6) ? cs : null;"),
                timeout=5.0,
                desc="General & World mode rendered 6 categories",
            )
            c.eval_js("document.querySelector('#jp_fresh').click();")
            cats1_js = json.dumps(cats1)
            cats2 = c.wait_until(
                lambda: c.page_js(f"const prev = {cats1_js}; const cs = [...document.querySelectorAll('#jp_grid .jp_cat')].map(e => e.textContent); return cs.length === 6 && cs.some((x, i) => x !== prev[i]) ? cs : null;"),
                timeout=5.0,
                desc="Fresh Board drew unseen categories",
            )
            self.assertTrue(set(cats1).isdisjoint(set(cats2)), f"expected disjoint general boards: {cats1} vs {cats2}")

            # 3. Open Twitch panel, switch presets, add custom rule, fire rule Test, Donor Swap, !1-!4 Poll, Hype 2X Fever
            c.eval_js("document.querySelector('#jp_twitch').click(); document.querySelector('#tw_rules_details').open = true;")
            c.wait_until(lambda: c.eval_js("return !document.querySelector('#tw_host_panel').hidden && !!document.querySelector('#tw_preset_donor');"), timeout=5.0)
            c.eval_js("document.querySelector('#tw_preset_donor').click();")
            c.page_js("""
                document.querySelector('#tw_new_trig').value = 'chat_cmd';
                document.querySelector('#tw_new_match').value = '!party';
                document.querySelector('#tw_new_act').value = 'sfx_callout';
                document.querySelector('#tw_new_param').value = 'fanfare';
                document.querySelector('#tw_rule_add').click();
            """)
            rules_ok = c.wait_until(
                lambda: c.page_js("const rows = [...document.querySelectorAll('#tw_rules_list .tw_rule_row')]; return rows.find(r => r.textContent.includes('!party')) ? rows.length : 0;"),
                timeout=5.0,
                desc="Custom !party rule added to Twitch rule list",
            )
            self.assertGreaterEqual(rules_ok, 5)
            c.page_js("const r = [...document.querySelectorAll('#tw_rules_list .tw_rule_row')].find(x => x.textContent.includes('!party')); r?.querySelectorAll('button')[1]?.click();")
            self.assertIn("SFX Shoutout", c.page_js("return document.querySelector('#jp_msg').textContent;"))

            c.page_js("document.querySelector('#tw_donor_name').value = 'AlexPatron'; document.querySelector('#tw_btn_donor_cat').click();")
            c.wait_until(lambda: c.eval_js("return !document.querySelector('#jp_donor_modal').hidden && !!document.querySelector('#jp_donor_apply');"), timeout=5.0)
            chosen_donor_cat = c.page_js("return document.querySelector('#jp_donor_cat').value;")
            c.eval_js("document.querySelector('#jp_donor_apply').click();")
            donor_up_js = json.dumps(chosen_donor_cat.upper())
            c.wait_until(
                lambda: c.page_js(f"return document.querySelector('#jp_donor_modal').hidden && document.querySelector('#jp_grid .jp_cat')?.textContent === {donor_up_js};"),
                timeout=5.0,
                desc="Donor Pick swapped Column 1 category live",
            )

            c.eval_js("document.querySelector('#tw_btn_cat_poll').click();")
            c.wait_until(lambda: c.eval_js("return !document.querySelector('#jp_cat_poll').hidden;"), timeout=5.0)
            poll_opt2 = c.page_js("""
                twitchShow.injectIntentForTest({ source: 'twitch-irc', source_event_id: 'e70-pv1', user_id: 'u-p1', display_name: 'V1', action: 'cat_vote', value: 1, received_ms: 100 });
                twitchShow.injectIntentForTest({ source: 'twitch-irc', source_event_id: 'e70-pv2', user_id: 'u-p2', display_name: 'V2', action: 'cat_vote', value: 1, received_ms: 110 });
                twitchShow.injectIntentForTest({ source: 'twitch-irc', source_event_id: 'e70-pv3', user_id: 'u-p3', display_name: 'V3', action: 'cat_vote', value: 0, received_ms: 120 });
                return document.querySelectorAll('#jp_cat_poll .jp_poll_name')[1]?.textContent || '';
            """)
            self.assertTrue(len(poll_opt2) > 0)
            c.eval_js("document.querySelector('#jp_poll_apply').click();")
            poll_up_js = json.dumps(poll_opt2.upper())
            c.wait_until(
                lambda: c.page_js(f"return document.querySelector('#jp_cat_poll').hidden && document.querySelector('#jp_grid .jp_cat')?.textContent === {poll_up_js};"),
                timeout=5.0,
                desc="!1-!4 category poll winner loaded cleanly",
            )

            # Pump Hype 4x -> 2X FEVER and verify $200 row-0 clue payout doubles to +$400
            c.page_js("for (let i = 0; i < 4; i++) document.querySelector('#tw_btn_hype').click();")
            c.wait_until(lambda: c.page_js("return document.querySelector('#jp_hype_lbl').textContent.includes('2X FEVER ACTIVE');"), timeout=5.0)
            shot_desk = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            (shot_dir / "pass70_desktop_1280x800.png").write_bytes(base64.b64decode(shot_desk["value"]))

            c.page_js("document.querySelectorAll('#jp_grid .jp_tile')[0]?.click();")
            c.wait_until(lambda: c.eval_js("return !document.querySelector('#jp_stage').hidden && document.querySelector('#jp_stage').dataset.phase === 'clue';"), timeout=5.0)
            c.page_js(f"""
                const catName = {poll_up_js};
                const catObj = jeopardyAllPoolCats('all').find(x => x.name.toUpperCase() === catName);
                const clueTxt = document.getElementById('jp_clue_txt')?.textContent?.trim() || '';
                const ansIdx = (catObj?.clues?.find(cl => cl.clue === clueTxt) || catObj?.clues?.[0])?.ans ?? 0;
                document.querySelectorAll('#jp_choices button')[ansIdx]?.click();
            """)
            c.wait_until(lambda: c.page_js("return document.querySelector('#jp_stage').hidden && (document.querySelector('#jp_scores')?.textContent || '').includes('$400');"), timeout=5.0, desc="2X Fever doubled $200 tile payout to +$400")

            # 4. Responsive zero-overflow checks at 1280x800, 390x844 (fresh phone boot), and 844x390 landscape Stage Mode
            desk_ov = c.eval_js("""
                const w = document.getElementById('jp_wrap'), tp = document.getElementById('tw_host_panel');
                return {
                    ov: document.documentElement.scrollWidth - document.documentElement.clientWidth,
                    jp: w ? w.scrollWidth - w.clientWidth : 0,
                    tw: (tp && !tp.hidden) ? tp.scrollWidth - tp.clientWidth : 0,
                };
            """)
            self.assertLessEqual(desk_ov["ov"], 1, desk_ov)
            self.assertLessEqual(desk_ov["jp"], 1, desk_ov)
            self.assertLessEqual(desk_ov["tw"], 1, desk_ov)
            c.eval_js("document.querySelector('#cl')?.click();")
            self.assertEqual(c.eval_js("return window.__bbErrors || [];"), [])

            for vw, vh in ((390, 844), (844, 390)):
                c.cmd("WebDriver:SetWindowRect", {"width": vw, "height": vh})
                c.navigate("about:blank")
                c.navigate(f"http://127.0.0.1:{self.srv_port}/")
                c.wait_until(
                    lambda w=vw, h=vh: c.page_js(f"return innerWidth === {w} && innerHeight === {h} && typeof jeopardyOpen === 'function';"),
                    timeout=10.0,
                    desc=f"fresh mobile boot {vw}x{vh}",
                )
                c.eval_js("window.__bbMobErr = []; window.addEventListener('error', e => window.__bbMobErr.push(e.message)); document.querySelector('#cl')?.click();")
                c.page_js("jeopardyOpen('general', { fresh: true });")
                c.wait_until(lambda: c.page_js("return jeopardyStats().packLoaded && document.querySelectorAll('#jp_grid .jp_tile').length === 30;"), timeout=8.0)
                if vw == 390:
                    c.eval_js("document.querySelector('#jp_twitch')?.click(); if (document.querySelector('#tw_rules_details')) document.querySelector('#tw_rules_details').open = true;")
                    c.wait_until(lambda: c.page_js("return !document.querySelector('#tw_host_panel')?.hidden;"), timeout=4.0)
                    shot_mob = c.cmd("WebDriver:TakeScreenshot", {"full": False})
                    (shot_dir / "pass70_mobile_390x844.png").write_bytes(base64.b64decode(shot_mob["value"]))
                    m_ov = c.eval_js("""
                        const w = document.getElementById('jp_wrap'), tp = document.getElementById('tw_host_panel');
                        const dlg = document.querySelector('#setup .dlg');
                        return {
                            sw: document.documentElement.scrollWidth,
                            iw: window.innerWidth,
                            cw: document.documentElement.clientWidth,
                            dlgR: dlg ? Math.round(dlg.getBoundingClientRect().right) : 0,
                            jp: w ? w.scrollWidth - w.clientWidth : 0,
                            tw: (tp && !tp.hidden) ? tp.scrollWidth - tp.clientWidth : 0,
                        };
                    """)
                    self.assertLessEqual(m_ov["sw"], m_ov["iw"] + 1, m_ov)
                    self.assertLessEqual(m_ov["dlgR"], m_ov["iw"] + 1, m_ov)
                    self.assertLessEqual(m_ov["jp"], 1, m_ov)
                    self.assertLessEqual(m_ov["tw"], 1, m_ov)
                else:
                    c.eval_js("partyStageSet(true);")
                    c.wait_until(lambda: c.eval_js("return document.body.classList.contains('pgstage');"), timeout=4.0)
                    st_ov = c.eval_js("""
                        const w = document.getElementById('jp_wrap');
                        return {
                            ov: document.documentElement.scrollWidth - document.documentElement.clientWidth,
                            jp: w ? w.scrollWidth - w.clientWidth : 0,
                        };
                    """)
                    self.assertLessEqual(st_ov["ov"], 1, st_ov)
                    self.assertLessEqual(st_ov["jp"], 1, st_ov)
                    c.eval_js("partyStageSet(false);")
                self.assertEqual(c.eval_js("return window.__bbMobErr || [];"), [])
                c.eval_js("document.querySelector('#cl')?.click();")
        finally:
            try:
                c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 800})
                c.page_js("localStorage.removeItem('ra_jp_seen'); localStorage.removeItem('ra_tw_rules_v1'); if(typeof twitchShowTeardown==='function') twitchShowTeardown(true); if(typeof partyStageUnmount==='function') partyStageUnmount(); closeSetupModal();")
            except Exception:
                pass



    def test_pass71_unified_skin_themes_and_daypardy_views(self):
        import base64
        c = self.client
        c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 800})
        c.navigate("about:blank")
        c.navigate(f"http://127.0.0.1:{self.srv_port}/")
        c.wait_until(
            lambda: c.page_js(
                "return innerWidth === 1280 && typeof applyTheme === 'function' "
                "&& typeof jeopardyOpen === 'function' && typeof partyStageSet === 'function';"
            ),
            timeout=15.0,
            desc="desktop 1280x800 boot for Pass 71",
        )
        try:
            c.eval_js(
                "window.__bbErrors71 = [];"
                "window.addEventListener('error', (e) => window.__bbErrors71.push(e.message));"
                "window.addEventListener('unhandledrejection', (e) => window.__bbErrors71.push(String(e.reason || 'rejection')));"
                "localStorage.removeItem('ra_jp_view');"
                "localStorage.removeItem('ra_jp_seen');"
                "document.querySelector('#cl')?.click();"
            )

            # 1. Verify unified --ui-* tokens & light/dark mode across 5 themes on real computed #menu
            theme_checks = {}
            for tname in ("vapor", "daycast", "dmg", "amber", "steel"):
                res = c.page_js(f"""
                    applyTheme({tname!r});
                    openMenu({{ clientX: 60, clientY: 30, stopPropagation() {{}} }});
                    const b = document.body;
                    const menu = document.getElementById('menu');
                    const cs = getComputedStyle(b);
                    const mcs = getComputedStyle(menu);
                    return {{
                        theme: b.dataset.theme || '',
                        mode: b.dataset.themeMode || '',
                        uiBg: cs.getPropertyValue('--ui-bg').trim(),
                        uiFg: cs.getPropertyValue('--ui-fg').trim(),
                        tileSolid: cs.getPropertyValue('--ui-tile-solid').trim(),
                        menuBg: mcs.backgroundColor,
                        menuFg: mcs.color,
                    }};
                """)
                self.assertEqual(res["theme"], tname, res)
                self.assertTrue(res["uiBg"] and res["uiFg"] and res["tileSolid"], res)
                if tname in ("daycast", "dmg"):
                    self.assertEqual(res["mode"], "light", res)
                else:
                    self.assertEqual(res["mode"], "dark", res)
                self.assertNotEqual(res["menuBg"], res["menuFg"], res)
                theme_checks[tname] = res

            self.assertNotEqual(theme_checks["vapor"]["menuBg"], theme_checks["daycast"]["menuBg"], theme_checks)
            self.assertNotEqual(theme_checks["dmg"]["menuBg"], theme_checks["amber"]["menuBg"], theme_checks)
            c.page_js("if(typeof closeMenu==='function') closeMenu(); else { const m = document.getElementById('menu'); if(m){ m.style.display='none'; m.classList.remove('open'); } }")

            # Verify Settings skin picker renders 3-dot swatches + ACTIVE pill + Daycast rename + legacy alias
            c.page_js("applyTheme('dreamcast'); openSettings('gen');")
            th_ui = c.wait_until(
                lambda: c.page_js(
                    "const on = document.querySelector('#setupBody .th_btn.on');"
                    "if(!on) return null;"
                    "return { theme: on.dataset.th || '', bodyTheme: document.body.dataset.theme || '', label: on.textContent.trim(), dots: on.querySelectorAll('.th_swatch i').length, hasActive: !!document.querySelector('#setupBody .th_active') };"
                ),
                timeout=5.0,
                desc="Settings skin swatches and active badge",
            )
            self.assertEqual(th_ui["theme"], "daycast", th_ui)
            self.assertEqual(th_ui["bodyTheme"], "daycast", th_ui)
            self.assertIn("Daycast '99", th_ui["label"], th_ui)
            self.assertNotIn("Dreamcast", th_ui["label"], th_ui)
            self.assertEqual(th_ui["dots"], 3, th_ui)
            self.assertTrue(th_ui["hasActive"], th_ui)
            c.page_js("closeSetupModal();")

            # 2. Daypardy! Themed view on Vapor + Skin Cycler (#jp_skin_next) + Screenshot 1
            c.page_js("applyTheme('vapor'); jeopardyOpen('classic');")
            jp_vapor = c.wait_until(
                lambda: c.page_js(
                    "const w = document.getElementById('jp_wrap'), t = document.querySelector('#jp_grid .jp_tile'), nxt = document.getElementById('jp_skin_next');"
                    "const s = typeof jeopardyStats === 'function' ? jeopardyStats() : null;"
                    "if(!w || !t || !nxt || !s || !s.packLoaded) return null;"
                    "return { view: w.dataset.jpView, tileBg: getComputedStyle(t).backgroundColor, nextTxt: nxt.textContent.trim(), sw: w.scrollWidth, cw: w.clientWidth, cats: document.querySelectorAll('#jp_grid .jp_cat').length };"
                ),
                timeout=8.0,
                desc="Daypardy Vapor themed view loaded",
            )
            self.assertEqual(jp_vapor["view"], "themed", jp_vapor)
            self.assertEqual(jp_vapor["cats"], 6, jp_vapor)
            self.assertLessEqual(jp_vapor["sw"], jp_vapor["cw"] + 2, jp_vapor)
            shot = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass71_daypardy_themed_vapor.png").write_bytes(base64.b64decode(shot["value"]))

            # Test live skin cycler button inside Daypardy
            cycled = c.page_js("const before = document.body.dataset.theme; document.getElementById('jp_skin_next')?.click(); return { before, after: document.body.dataset.theme };")
            self.assertNotEqual(cycled["before"], cycled["after"], cycled)

            # 3. Switch to light console skin Daycast while Daypardy is open + Screenshot 2
            c.page_js("applyTheme('daycast');")
            jp_dc = c.page_js(
                "const w = document.getElementById('jp_wrap'), t = document.querySelector('#jp_grid .jp_tile'), cat = document.querySelector('#jp_grid .jp_cat');"
                "return { mode: document.body.dataset.themeMode, view: w.dataset.jpView, tileBg: getComputedStyle(t).backgroundColor, catBg: getComputedStyle(cat).backgroundColor, catFg: getComputedStyle(cat).color, sw: w.scrollWidth, cw: w.clientWidth };"
            )
            self.assertEqual(jp_dc["mode"], "light", jp_dc)
            self.assertEqual(jp_dc["view"], "themed", jp_dc)
            self.assertNotEqual(jp_dc["tileBg"], jp_vapor["tileBg"], (jp_dc, jp_vapor))
            self.assertNotIn(jp_dc["tileBg"], ("", "transparent", "rgba(0, 0, 0, 0)"), jp_dc)
            self.assertLessEqual(jp_dc["sw"], jp_dc["cw"] + 2, jp_dc)
            shot = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass71_daypardy_themed_daycast.png").write_bytes(base64.b64decode(shot["value"]))

            # 4. Toggle to Classic TV Studio View + Persistence across reopen + Screenshot 3
            jp_classic = c.page_js(
                "document.getElementById('jp_view_btn')?.click();"
                "const w = document.getElementById('jp_wrap'), t = document.querySelector('#jp_grid .jp_tile'), btn = document.getElementById('jp_view_btn');"
                "return { view: w.dataset.jpView, lsView: LS.get('ra_jp_view'), tileBg: getComputedStyle(t).backgroundColor, btnTxt: btn ? btn.textContent.trim() : '' };"
            )
            self.assertEqual(jp_classic["view"], "classic", jp_classic)
            self.assertEqual(jp_classic["lsView"], "classic", jp_classic)
            self.assertEqual(jp_classic["tileBg"], "rgb(13, 39, 128)", jp_classic)
            shot = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass71_daypardy_classic_view.png").write_bytes(base64.b64decode(shot["value"]))

            c.page_js("closeSetupModal(); jeopardyOpen('classic');")
            jp_persisted = c.page_js("return document.getElementById('jp_wrap')?.dataset?.jpView || '';")
            self.assertEqual(jp_persisted, "classic", jp_persisted)

            # 5. Stage Mode Clue View (Themed Vapor) + Screenshot 4
            c.page_js(
                "document.getElementById('jp_view_btn')?.click();"
                "applyTheme('vapor');"
                "partyStageSet(true);"
            )
            c.wait_until(lambda: c.page_js("return document.body.classList.contains('pgstage');"), timeout=5.0, desc="Pass 71 Stage Mode active")
            c.page_js("const tile = Array.from(document.querySelectorAll('#jp_grid .jp_tile')).find((el) => !el.disabled); if (tile) tile.click();")
            clue_st = c.wait_until(
                lambda: c.page_js("""
                    const stage = document.getElementById('jp_stage');
                    const dd = document.getElementById('jp_dd_box');
                    if (!stage || stage.hidden) return null;
                    const op = parseFloat(getComputedStyle(stage).opacity || '0');
                    if (op < 0.98) return null;
                    const chips = dd && !dd.hidden ? document.querySelectorAll('#jp_dd_chips button').length : -1;
                    const sr = stage.getBoundingClientRect();
                    return {
                        hasStage: !stage.hidden,
                        op,
                        chips,
                        choices: document.querySelectorAll('#jp_choices button').length,
                        ovx: document.documentElement.scrollWidth - document.documentElement.clientWidth,
                        stBot: sr.bottom,
                        ih: innerHeight,
                    };
                """),
                timeout=5.0,
                desc="Pass 71 Stage clue visible & settled",
            )
            self.assertIsNotNone(clue_st, clue_st)
            self.assertTrue(clue_st["hasStage"], clue_st)
            self.assertGreaterEqual(clue_st["op"], 0.98, clue_st)
            self.assertLessEqual(clue_st["ovx"], 1, clue_st)
            shot = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass71_daypardy_clue_stage.png").write_bytes(base64.b64decode(shot["value"]))
            c.page_js("partyStageSet(false); closeSetupModal();")

            # 6. Mobile 390x844 layout & Stage bar button fit + Screenshot 5
            self.assertEqual(c.page_js("return window.__bbErrors71 || [];"), [])
            c.cmd("WebDriver:SetWindowRect", {"width": 390, "height": 844})
            c.navigate("about:blank")
            c.navigate(f"http://127.0.0.1:{self.srv_port}/?phone=1")
            c.wait_until(
                lambda: c.page_js("return innerWidth === 390 && document.body.classList.contains('phone') && typeof jeopardyOpen === 'function';"),
                timeout=10.0,
                desc="Mobile 390x844 phone boot for Pass 71",
            )
            c.page_js(
                "window.__bbErrors71Mob = [];"
                "window.addEventListener('error', (e) => window.__bbErrors71Mob.push(e.message));"
                "document.querySelector('#cl')?.click(); applyTheme('vapor'); jeopardyOpen('classic');"
            )
            mob71 = c.wait_until(
                lambda: c.page_js("""
                    const w = document.getElementById('jp_wrap');
                    const cats = Array.from(document.querySelectorAll('#jp_grid .jp_cat'));
                    if (!w || cats.length !== 6) return null;
                    return {
                        iw: innerWidth,
                        sw: w.scrollWidth,
                        cw: w.clientWidth,
                        docSw: document.documentElement.scrollWidth,
                        minCatFont: Math.min(...cats.map((el) => parseFloat(getComputedStyle(el).fontSize) || 0)),
                    };
                """),
                timeout=5.0,
                desc="Mobile 390x844 Daypardy metrics",
            )
            self.assertLessEqual(mob71["sw"], mob71["cw"] + 2, mob71)
            self.assertLessEqual(mob71["docSw"], mob71["iw"] + 2, mob71)
            self.assertGreaterEqual(mob71["minCatFont"], 8.0, mob71)
            shot = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass71_mobile_390x844.png").write_bytes(base64.b64decode(shot["value"]))

            c.page_js("partyStageSet(true);")
            mob_st_bar = c.wait_until(
                lambda: c.page_js(
                    "const bar = document.getElementById('pg_stage_bar'), th = document.getElementById('pg_st_theme');"
                    "if(!bar) return null;"
                    "return { themeDisp: th ? getComputedStyle(th).display : '', barRight: bar.getBoundingClientRect().right, iw: innerWidth };"
                ),
                timeout=4.0,
                desc="Mobile 390x844 Stage bar hides theme cycler",
            )
            self.assertEqual(mob_st_bar["themeDisp"], "none", mob_st_bar)
            self.assertLessEqual(mob_st_bar["barRight"], mob_st_bar["iw"] + 2, mob_st_bar)

            self.assertEqual(c.page_js("return window.__bbErrors71Mob || [];"), [])
        finally:
            try:
                c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 800})
                c.page_js("localStorage.removeItem('ra_jp_view'); localStorage.removeItem('ra_jp_seen'); if(typeof partyStageUnmount==='function') partyStageUnmount(); if(typeof closeSetupModal==='function') closeSetupModal(); if(typeof applyTheme==='function') applyTheme('steel');")
            except Exception:
                pass



    def test_pass72_piano_complex_midi_and_theme_polish(self):
        c = self.client
        try:
            c.navigate("about:blank")
            c.navigate(f"http://127.0.0.1:{self.srv_port}/")
            c.wait_until(
                lambda: c.page_js("return typeof virtualPianoOpen === 'function' && typeof midiBuildSmf === 'function' && typeof applyTheme === 'function';"),
                timeout=10.0,
                desc="DayAmp boot for Pass 72 Piano/Theme test",
            )
            c.page_js(
                "window.__bbErrors72 = [];"
                "window.addEventListener('error', (e) => window.__bbErrors72.push(e.message || 'err'));"
                "document.querySelector('#cl')?.click();"
                "applyTheme('vapor');"
            )

            # 1. Verify Quick-Jump includes Disklavier Piano Recital entry
            c.page_js("openJump();")
            jump_has_recital = c.wait_until(
                lambda: c.page_js("const txt = document.getElementById('setupBody')?.textContent || ''; return txt.includes('Start Disklavier Piano Recital') ? true : null;"),
                timeout=4.0,
                desc="Jump modal lists Disklavier Piano Recital",
            )
            self.assertTrue(jump_has_recital)
            c.page_js("closeSetupModal();")

            # 2. Open Piano Studio on vapor theme, inspect Engine drawer controls (#vp_drums, #vp_panic, #vp_midi_in, #vp_eng_stat)
            c.page_js("virtualPianoOpen();")
            studio_ready = c.wait_until(
                lambda: c.page_js("return (document.getElementById('vp_wrap') && document.getElementById('vp_eng_tog')) ? true : null;"),
                timeout=5.0,
                desc="Piano Studio opened",
            )
            self.assertTrue(studio_ready)
            c.page_js("document.getElementById('vp_eng_tog').click();")
            eng_ui = c.wait_until(
                lambda: c.page_js(
                    "const box = document.getElementById('vp_eng_box');"
                    "if(!box || box.hidden) return null;"
                    "return {"
                    "  hasDrums: !!document.getElementById('vp_drums'),"
                    "  hasPanic: !!document.getElementById('vp_panic'),"
                    "  hasMidiIn: !!document.getElementById('vp_midi_in'),"
                    "  statText: document.getElementById('vp_eng_stat')?.textContent || ''"
                    "};"
                ),
                timeout=4.0,
                desc="Engine drawer controls visible",
            )
            self.assertTrue(eng_ui["hasDrums"] and eng_ui["hasPanic"] and eng_ui["hasMidiIn"], eng_ui)
            self.assertIn("Voices ", eng_ui["statText"], eng_ui)

            # Test Drums toggle + Web MIDI In click (graceful without Web MIDI hardware/API)
            c.page_js("document.getElementById('vp_drums').click();")
            self.assertEqual(c.page_js("return document.getElementById('vp_drums').textContent;"), "Drums: OFF")
            c.page_js("document.getElementById('vp_drums').click();")
            self.assertEqual(c.page_js("return document.getElementById('vp_drums').textContent;"), "Drums: ON")
            c.page_js("document.getElementById('vp_midi_in').click();")

            # 3. Play dense PD piece R01 Maple Leaf Rag and complex 160-note multi-channel stress SMF
            c.page_js("document.getElementById('vp_pd_tog')?.click();")
            pd_r01 = c.wait_until(
                lambda: c.page_js("const btn = document.querySelector('#vp_pd_list [data-uid=\"pd:R01\"] .vp_pd_play'); if(btn){ btn.click(); return true; } return null;"),
                timeout=6.0,
                desc="Load & play R01 Maple Leaf Rag",
            )
            self.assertTrue(pd_r01)
            c.wait_until(
                lambda: c.page_js("if(midiPl.playing && vpSt.timeline?.notes?.length > 2000){ if(midiEngineStats().activeVoices === 0 && vpSt.timeline.notes[0].t > 0.05) vpSeekSec(vpSt.timeline.notes[0].t); return midiEngineStats().activeVoices > 0 ? true : null; } return null;"),
                timeout=6.0,
                desc="R01 produces active piano voices",
            )

            # Switch to dense 160-note multi-channel SMF (ch0 sustain + ch1 staccato + ch9 drums)
            c.page_js("""
                const notes = [];
                for (let i = 0; i < 160; i++) {
                    notes.push({ m: 24 + (i % 72), beat: 0.05 + Math.floor(i / 20) * 0.4 + (i % 4) * 0.002, dur: 0.35, v: 0.85, ch: i % 10 === 9 ? 9 : (i % 2) });
                }
                const smf = midiBuildSmf({
                    bpm: 132,
                    title: 'Stress Concert Etude',
                    notes,
                    pedals: [{ beat: 0.04, on: true, val: 1, ch: 0 }, { beat: 3.5, on: false, val: 0, ch: 0 }],
                });
                const parsed = midiParse(smf);
                vpApplyTimeline(parsed, { smf, filename: 'stress-etude.mid' });
                vpStartPlayback(0);
            """)
            stress_stats = c.wait_until(
                lambda: c.page_js(
                    "const st = midiEngineStats();"
                    "const w = document.getElementById('vp_wrap');"
                    "const es = document.getElementById('vp_eng_stat')?.textContent || '';"
                    "if(!w || st.activeVoices === 0) return null;"
                    "return { st, es, sw: w.scrollWidth, cw: w.clientWidth, docSw: document.documentElement.scrollWidth, iw: innerWidth };"
                ),
                timeout=4.0,
                desc="Stress SMF plays within voice cap",
            )
            self.assertLessEqual(stress_stats["st"]["activeVoices"], 48, stress_stats)
            self.assertLessEqual(stress_stats["sw"], stress_stats["cw"] + 2, stress_stats)
            self.assertLessEqual(stress_stats["docSw"], stress_stats["iw"] + 2, stress_stats)
            shot = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass72_piano_vapor.png").write_bytes(base64.b64decode(shot["value"]))

            # Panic button silences voices immediately
            c.page_js("document.getElementById('vp_panic').click();")
            after_panic = c.page_js("return midiEngineStats().activeVoices;")
            self.assertEqual(after_panic, 0, f"Panic must silence all active voices, got {after_panic}")

            # 4. Light theme Daycast in Piano Studio + Screenshot 2
            c.page_js("applyTheme('daycast');")
            dc_piano = c.page_js(
                "const box = document.getElementById('vp_eng_box'), stat = document.getElementById('vp_eng_stat'), oled = document.getElementById('vp_oled');"
                "return { mode: document.body.dataset.themeMode || '', boxBg: getComputedStyle(box).backgroundColor, statFg: getComputedStyle(stat).color, oledBg: getComputedStyle(oled).backgroundColor };"
            )
            self.assertEqual(dc_piano["mode"], "light", dc_piano)
            self.assertNotIn(dc_piano["boxBg"], ("", "transparent", "rgba(0, 0, 0, 0)"), dc_piano)
            shot = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass72_piano_daycast.png").write_bytes(base64.b64decode(shot["value"]))

            # 5. Stage Mode with dense MIDI playing + Screenshot 3
            c.page_js("applyTheme('vapor'); vpSetStage(true); vpStartPlayback(0);")
            st_ok = c.wait_until(
                lambda: c.page_js(
                    "const roll = document.getElementById('vp_st_roll');"
                    "const st = midiEngineStats();"
                    "if(!document.body.classList.contains('vpstage') || !roll || st.activeVoices === 0) return null;"
                    "return { st, rw: roll.width, rh: roll.height, docSw: document.documentElement.scrollWidth, iw: innerWidth };"
                ),
                timeout=5.0,
                desc="Piano Stage renders complex MIDI within voice cap",
            )
            self.assertLessEqual(st_ok["st"]["activeVoices"], 48, st_ok)
            self.assertLessEqual(st_ok["docSw"], st_ok["iw"] + 2, st_ok)
            shot = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass72_piano_stage_complex.png").write_bytes(base64.b64decode(shot["value"]))
            c.page_js("vpSetStage(false); closeSetupModal();")

            # 6. Day's Line in Daycast light theme + Screenshot 4
            c.page_js("applyTheme('daycast'); whoselineOpen();")
            wl_ok = c.wait_until(
                lambda: c.page_js(
                    "const w = document.getElementById('wl_wrap'), card = document.querySelector('#wl_wrap .wl_topic_card');"
                    "if(!w || !card) return null;"
                    "const cs = getComputedStyle(card);"
                    "return { mode: document.body.dataset.themeMode || '', cardBg: cs.backgroundColor, cardFg: cs.color, sw: w.scrollWidth, cw: w.clientWidth, docSw: document.documentElement.scrollWidth, iw: innerWidth };"
                ),
                timeout=5.0,
                desc="Day's Line rendered in Daycast light theme",
            )
            self.assertEqual(wl_ok["mode"], "light", wl_ok)
            self.assertNotEqual(wl_ok["cardBg"], "rgb(4, 8, 20)", wl_ok)
            self.assertNotEqual(wl_ok["cardBg"], wl_ok["cardFg"], wl_ok)
            self.assertLessEqual(wl_ok["sw"], wl_ok["cw"] + 2, wl_ok)
            self.assertLessEqual(wl_ok["docSw"], wl_ok["iw"] + 2, wl_ok)
            shot = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass72_whoseline_daycast.png").write_bytes(base64.b64decode(shot["value"]))

            self.assertEqual(c.page_js("return window.__bbErrors72 || [];"), [])
        finally:
            try:
                c.page_js("if(typeof vpSetStage==='function') vpSetStage(false); if(typeof midiStop==='function') midiStop(); if(typeof closeSetupModal==='function') closeSetupModal(); if(typeof applyTheme==='function') applyTheme('steel');")
            except Exception:
                pass



    def test_pass73_daypardy_dd_true_dd_and_depth(self):
        c = self.client
        try:
            c.navigate("about:blank")
            c.navigate(f"http://127.0.0.1:{self.srv_port}/")
            c.wait_until(
                lambda: c.page_js("return typeof jeopardyOpen === 'function' && typeof jeopardyStats === 'function';"),
                timeout=10.0,
                desc="DayAmp boot for Pass 73 Daypardy DD/depth test",
            )
            c.page_js(
                "window.__bbErrors73 = [];"
                "window.addEventListener('error', (e) => window.__bbErrors73.push(e.message || 'err'));"
                "localStorage.removeItem('ra_jp_seen'); localStorage.removeItem('ra_jp_seen_clues');"
                "document.querySelector('#cl')?.click();"
                "applyTheme('vapor');"
                "jeopardyOpen('deep', { fresh: true });"
            )
            bank73 = c.wait_until(
                lambda: c.page_js(
                    "const s = jeopardyStats();"
                    "const badge = document.getElementById('jp_bank_badge')?.textContent || '';"
                    "const cats = [...document.querySelectorAll('#jp_grid .jp_cat')].map(e => e.textContent);"
                    "return (s.packLoaded && s.categories === 90 && s.clues === 1350 && s.minDepth === 15 && cats.length === 6) ? { s, badge, cats } : null;"
                ),
                timeout=8.0,
                desc="Pass 73: Daypardy hydrated 90 categories / 1350 clues",
            )
            self.assertIn("1350 clues", bank73["badge"], bank73)

            # Scan rows 1..4 in non-phreaking columns until a Daily Double triggers
            dd_hit = c.page_js("""
                const cats = [...document.querySelectorAll('#jp_grid .jp_cat')].map(e => e.textContent.trim());
                for (let r = 1; r <= 4; r++) {
                    for (let col = 0; col < 6; col++) {
                        if (/PHREAK/i.test(cats[col])) continue;
                        const tiles = [...document.querySelectorAll('#jp_grid .jp_tile')];
                        const tile = tiles[r * 6 + col];
                        if (!tile || tile.disabled) continue;
                        tile.click();
                        const ddBox = document.getElementById('jp_dd_box');
                        if (ddBox && !ddBox.hidden) {
                            const hd = document.getElementById('jp_clue_hd')?.textContent || '';
                            const trueBtn = document.getElementById('jp_true_dd')?.textContent || '';
                            return { col, row: r, colCat: cats[col], hd, trueBtn };
                        }
                        document.getElementById('jp_skip')?.click();
                    }
                }
                return null;
            """)
            self.assertIsNotNone(dd_hit, "Deep board must place at least one DD in a non-phreaking column")
            self.assertIn(dd_hit["colCat"], dd_hit["hd"].upper(), dd_hit)
            self.assertNotIn("DECODE THE TONE", dd_hit["hd"].upper(), dd_hit)
            self.assertIn("True Day Double! ($1000)", dd_hit["trueBtn"], dd_hit)
            shot = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass73_daypardy_true_dd.png").write_bytes(base64.b64decode(shot["value"]))

            # Click 1-click True Day Double button -> locks $1000 and reveals actual category clue
            after_tdd = c.page_js("""
                document.getElementById('jp_true_dd')?.click();
                return {
                    ddHidden: !!document.getElementById('jp_dd_box')?.hidden,
                    wager: document.getElementById('jp_wager')?.value || '',
                    clue: document.getElementById('jp_clue_txt')?.textContent || '',
                    msg: document.getElementById('jp_msg')?.textContent || '',
                    choices: document.querySelectorAll('#jp_choices button').length,
                };
            """)
            self.assertTrue(after_tdd["ddHidden"], after_tdd)
            self.assertEqual(after_tdd["wager"], "1000", after_tdd)
            self.assertIn("TRUE DAY DOUBLE!", after_tdd["msg"], after_tdd)
            self.assertNotIn("DECODE THE TONE", after_tdd["clue"].upper(), after_tdd)
            self.assertEqual(after_tdd["choices"], 4, after_tdd)

            self.assertEqual(c.page_js("return window.__bbErrors73 || [];"), [])
        finally:
            try:
                c.page_js("localStorage.removeItem('ra_jp_seen'); localStorage.removeItem('ra_jp_seen_clues'); if(typeof closeSetupModal==='function') closeSetupModal(); if(typeof applyTheme==='function') applyTheme('steel');")
            except Exception:
                pass



    def test_pass74_debloat_gzip_menus_and_modal_theme_unity(self):
        import gzip
        c = self.client
        try:
            # 1. Live HTTP gzip check on heavy static assets
            for asset in ("/src/js/party-games.js", "/vendor/daypardy-pack.js"):
                raw_conn = http.client.HTTPConnection("127.0.0.1", self.srv_port, timeout=4)
                raw_conn.request("GET", asset, headers={"Accept-Encoding": "identity"})
                r_raw = raw_conn.getresponse()
                raw_b = r_raw.read()
                raw_conn.close()

                gz_conn = http.client.HTTPConnection("127.0.0.1", self.srv_port, timeout=4)
                gz_conn.request("GET", asset, headers={"Accept-Encoding": "gzip"})
                r_gz = gz_conn.getresponse()
                gz_b = r_gz.read()
                self.assertEqual(r_gz.status, 200)
                self.assertEqual(r_gz.getheader("Content-Encoding"), "gzip")
                self.assertEqual(r_gz.getheader("Vary"), "Accept-Encoding")
                self.assertLess(len(gz_b), len(raw_b) * 0.5)
                self.assertEqual(gzip.decompress(gz_b), raw_b)
                gz_conn.close()

            c.navigate("about:blank")
            c.navigate(f"http://127.0.0.1:{self.srv_port}/")
            c.wait_until(
                lambda: c.page_js("return typeof openMenu === 'function' && typeof openSettings === 'function' && typeof jeopardyOpen === 'function';"),
                timeout=10.0,
                desc="DayAmp boot for Pass 74 de-bloat & theme unity",
            )
            c.page_js(
                "window.__bbErrors74 = [];"
                "window.addEventListener('error', (e) => window.__bbErrors74.push(e.message || 'err'));"
                "localStorage.removeItem('ra_quiet_ui');"
                "document.querySelector('#cl')?.click();"
                "applyTheme('vapor');"
            )

            # 2. Clean Menu Pillars + Quiet Menus toggle + Menu screenshot
            c.page_js("eggFound('SRCH:jeopardy'); openMenu({ clientX: 60, clientY: 40, stopPropagation(){} });")
            menu_txt = c.wait_until(
                lambda: c.page_js("const m = document.getElementById('menu'); return (m && m.style.display === 'block') ? m.textContent : null;"),
                timeout=4.0,
                desc="Main menu open with consolidated pillars",
            )
            self.assertIn("Games & Party", menu_txt)
            self.assertIn("Piano & Studios", menu_txt)
            self.assertIn("Retro Vault", menu_txt)
            self.assertNotIn("Hidden Boxes & Toys", menu_txt)
            shot = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass74_menu_clean.png").write_bytes(base64.b64decode(shot["value"]))
            c.page_js("menuClose();")

            # Toggle Quiet Menus ON in Settings -> hides Retro Vault, then toggle back OFF
            c.page_js("openSettings('gen');")
            c.wait_until(
                lambda: c.page_js("""
                    const row = [...document.querySelectorAll('#setupBody .srow')].find(r => r.textContent.includes('Quiet Menus'));
                    const btn = row?.querySelector('button');
                    if(!btn) return null;
                    btn.click();
                    return btn.textContent;
                """),
                timeout=4.0,
                desc="Quiet Menus setting toggled ON",
            )
            c.page_js("closeSetupModal(); openMenu({ clientX: 60, clientY: 40, stopPropagation(){} });")
            menu_quiet = c.page_js("return document.getElementById('menu')?.textContent || '';")
            self.assertNotIn("Retro Vault", menu_quiet)
            c.page_js("menuClose(); openSettings('gen');")
            c.page_js("[...document.querySelectorAll('#setupBody .srow')].find(r => r.textContent.includes('Quiet Menus'))?.querySelector('button')?.click(); closeSetupModal();")

            # 3. Daypardy 1-click untouched category header swap + Enter wager lock
            c.page_js("jeopardyOpen('general', { fresh: true });")
            c.wait_until(
                lambda: c.page_js("const s = jeopardyStats(); return (s.packLoaded && document.querySelectorAll('#jp_grid .jp_cat[data-swap=\"1\"]').length === 6) ? true : null;"),
                timeout=8.0,
                desc="Daypardy general board loaded with 6 swappable untouched columns",
            )
            swapped = c.page_js("""
                const c0 = document.querySelector('#jp_grid .jp_cat');
                const before = c0.textContent;
                c0.click();
                const after = document.querySelector('#jp_grid .jp_cat').textContent;
                return { before, after };
            """)
            self.assertNotEqual(swapped["before"], swapped["after"], swapped)

            dd_enter = c.page_js("""
                for (let i = 6; i < 30; i++) {
                    const t = document.querySelectorAll('#jp_grid .jp_tile')[i];
                    t.click();
                    const box = document.getElementById('jp_dd_box');
                    if (box && !box.hidden) {
                        const inp = document.getElementById('jp_wager');
                        inp.value = '600';
                        inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
                        return {
                            hidden: box.hidden,
                            msg: document.getElementById('jp_msg')?.textContent || '',
                            clue: document.getElementById('jp_clue_txt')?.textContent || '',
                        };
                    }
                    document.getElementById('jp_skip')?.click();
                }
                return null;
            """)
            self.assertIsNotNone(dd_enter)
            self.assertTrue(dd_enter["hidden"], dd_enter)
            self.assertIn("$600", dd_enter["msg"], dd_enter)
            self.assertTrue(len(dd_enter["clue"]) > 5, dd_enter)
            c.page_js("closeSetupModal();")

            # 4. Daycast Light Theme on Dayless, MUGEN Studio, Photos Studio, and Discord Guide
            c.page_js("applyTheme('daycast'); songlessOpen();")
            sl_ok = c.wait_until(
                lambda: c.page_js("""
                    const w = document.getElementById('sl_wrap'), gup = document.getElementById('sl_giveup');
                    if(!w || !gup) return null;
                    gup.click();
                    const ttl = document.querySelector('#sl_reveal .sl_rev_title');
                    if(!ttl) return null;
                    return {
                        ttlColor: getComputedStyle(ttl).color,
                        sw: w.scrollWidth, cw: w.clientWidth,
                        docSw: document.documentElement.scrollWidth, iw: innerWidth,
                    };
                """),
                timeout=6.0,
                desc="Dayless reveal light theme check",
            )
            self.assertNotEqual(sl_ok["ttlColor"], "rgb(255, 255, 255)", sl_ok)
            self.assertLessEqual(sl_ok["sw"], sl_ok["cw"] + 2, sl_ok)
            self.assertLessEqual(sl_ok["docSw"], sl_ok["iw"] + 2, sl_ok)
            shot = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass74_dayless_daycast.png").write_bytes(base64.b64decode(shot["value"]))
            c.page_js("closeSetupModal();")

            c.page_js("mugenStudioOpen();")
            mgs_ok = c.wait_until(
                lambda: c.page_js("""
                    const w = document.getElementById('mgs_wrap'), card = document.querySelector('#mgs_wrap .mgs_card');
                    if(!w || !card) return null;
                    const cs = getComputedStyle(card);
                    return { bg: cs.backgroundColor, fg: cs.color, sw: w.scrollWidth, cw: w.clientWidth };
                """),
                timeout=6.0,
                desc="MUGEN Studio Daycast light theme check",
            )
            self.assertNotEqual(mgs_ok["bg"], mgs_ok["fg"], mgs_ok)
            self.assertLessEqual(mgs_ok["sw"], mgs_ok["cw"] + 2, mgs_ok)
            shot = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass74_mugen_daycast.png").write_bytes(base64.b64decode(shot["value"]))
            c.page_js("closeSetupModal();")

            c.page_js("photoStudioOpen();")
            phs_ok = c.wait_until(
                lambda: c.page_js("""
                    const w = document.getElementById('phs_wrap'), card = document.querySelector('#phs_wrap .phs_card');
                    if(!w || !card) return null;
                    const cs = getComputedStyle(card);
                    return { bg: cs.backgroundColor, fg: cs.color, sw: w.scrollWidth, cw: w.clientWidth };
                """),
                timeout=6.0,
                desc="Photos Studio Daycast light theme check",
            )
            self.assertNotEqual(phs_ok["bg"], phs_ok["fg"], phs_ok)
            self.assertLessEqual(phs_ok["sw"], phs_ok["cw"] + 2, phs_ok)
            shot = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass74_photos_daycast.png").write_bytes(base64.b64decode(shot["value"]))
            c.page_js("closeSetupModal();")

            c.page_js("discordPartyOpen();")
            dp_ok = c.wait_until(
                lambda: c.page_js("const s = document.getElementById('dp_status'), cm = document.getElementById('dp_cmd'); return (s && cm) ? { stFg: getComputedStyle(s).color, cmBg: getComputedStyle(cm.parentElement).backgroundColor } : null;"),
                timeout=4.0,
                desc="Discord invite guide light theme check",
            )
            self.assertNotEqual(dp_ok["stFg"], "rgb(255, 216, 122)", dp_ok)
            c.page_js("closeSetupModal();")

            self.assertEqual(c.page_js("return window.__bbErrors74 || [];"), [])
        finally:
            try:
                c.page_js("localStorage.removeItem('ra_quiet_ui'); localStorage.removeItem('ra_jp_seen'); localStorage.removeItem('ra_jp_seen_clues'); if(typeof closeSetupModal==='function') closeSetupModal(); if(typeof applyTheme==='function') applyTheme('steel');")
            except Exception:
                pass



    def test_pass75_mugen_fighters_everywhere_e2e(self):
        c = self.client
        try:
            c.navigate("about:blank")
            c.navigate(f"http://127.0.0.1:{self.srv_port}/")
            c.wait_until(
                lambda: c.page_js("return typeof mugenSetBuddies === 'function' && typeof mugenReact === 'function' && typeof jeopardyOpen === 'function' && typeof vpSetStage === 'function' && typeof setSingStage === 'function';"),
                timeout=15.0,
                desc="Pass 75 boot",
            )
            c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 800})
            c.page_js(
                "window.__bbErrors75 = [];"
                "window.addEventListener('error', (e) => window.__bbErrors75.push(String(e.message || 'error')));"
                "window.addEventListener('unhandledrejection', (e) => window.__bbErrors75.push(String(e.reason || 'rejection')));"
                "document.querySelector('#cl')?.click();"
                "applyTheme('vapor');"
            )

            # 1. Enable Fighters Everywhere inside MUGEN Studio over MilkDrop (NOT MUGEN stage) + Screenshot 1
            c.page_js("mugenStudioOpen();")
            bud_btn = c.wait_until(
                lambda: c.page_js("const b = document.getElementById('mgs_buddies'); if(!b) return null; b.click(); return b.textContent;"),
                timeout=6.0,
                desc="Toggle Fighters Everywhere in MUGEN Studio",
            )
            self.assertIn("ON", bud_btn, bud_btn)
            c.page_js("closeSetupModal(); if(!wall) setWall(true); initViz();")
            bud_ok = c.wait_until(
                lambda: c.page_js("""
                    const cv = document.getElementById('mg_buddies');
                    const cs = typeof mgb === 'object' && mgb.lib && mgb.lib.charState ? mgb.lib.charState() : null;
                    if (!mgb.buddies || mgb.on || !cv || getComputedStyle(cv).display !== 'block' || !cs || !cs[0]?.ok || !cs[1]?.ok) return null;
                    const g = cv.getContext('2d');
                    const sample = (x0, y0, w, h) => {
                      const d = g.getImageData(Math.max(0, x0), Math.max(0, y0), Math.max(1, w), Math.max(1, h)).data;
                      let nz = 0; for (let i = 3; i < d.length; i += 16) if (d[i] > 20) nz++;
                      return nz;
                    };
                    const leftNz = sample(10, cv.height - 160, 160, 150);
                    const rightNz = sample(cv.width - 170, cv.height - 160, 160, 150);
                    if (leftNz < 25 || rightNz < 25) return null;
                    return { leftNz, rightNz, cw: cv.width, ch: cv.height };
                """),
                timeout=10.0,
                desc="Fighters Everywhere draws P1 & P2 over MilkDrop",
            )
            self.assertGreaterEqual(bud_ok["leftNz"], 25, bud_ok)
            self.assertGreaterEqual(bud_ok["rightNz"], 25, bud_ok)
            shot1 = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass75_buddies_milkdrop.png").write_bytes(base64.b64decode(shot1["value"]))

            # 2. Daypardy Live Fighter Arena Strip + Twitch fighter rule clash + Daycast light theme + Screenshot 2
            c.page_js("applyTheme('daycast'); jeopardyOpen('classic', { fresh: true, persistSeen: false });")
            jp_f_ok = c.wait_until(
                lambda: c.page_js("""
                    const w = document.getElementById('jp_wrap'), bar = document.getElementById('jp_fighter_bar'), cv = document.getElementById('jp_fcv');
                    if (!w || !bar || bar.hidden || !cv) return null;
                    const g = cv.getContext('2d');
                    const sample = (x0, w0) => {
                      const d = g.getImageData(Math.max(0, x0), 0, Math.min(cv.width - x0, w0), cv.height).data;
                      let nz = 0; for (let i = 3; i < d.length; i += 16) if (d[i] > 20) nz++;
                      return nz;
                    };
                    const lNz = sample(8, 120), rNz = sample(Math.max(0, cv.width - 128), 120);
                    if (lNz < 20 || rNz < 20) return null;
                    return { lNz, rNz, sw: w.scrollWidth, cw: w.clientWidth, mode: document.body.dataset.themeMode };
                """),
                timeout=8.0,
                desc="Daypardy fighter strip renders P1 & P2",
            )
            self.assertEqual(jp_f_ok["mode"], "light", jp_f_ok)
            self.assertLessEqual(jp_f_ok["sw"], jp_f_ok["cw"] + 2, jp_f_ok)
            tw_f = c.page_js("""
                const res = twitchShow.triggerDonorAction('fighter', 'clash', 'Streamer75');
                return { res, fx0: mgb.fx[0]?.label || '', fx1: mgb.fx[1]?.label || '', msg: document.getElementById('jp_msg')?.textContent || '', fst: document.getElementById('jp_fstatus')?.textContent || '' };
            """)
            self.assertTrue(tw_f["res"]["ok"], tw_f)
            self.assertEqual(tw_f["fx0"], "Streamer75", tw_f)
            self.assertIn("M.U.G.E.N. Fighter CLASH", tw_f["msg"], tw_f)
            shot2 = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass75_daypardy_fighters.png").write_bytes(base64.b64decode(shot2["value"]))
            c.page_js("closeSetupModal();")

            # 3. Sing Stage (over MilkDrop) shows Stage Performers (left + right), #mg_buddies hidden + Screenshot 3
            c.page_js("applyTheme('vapor'); setSingStage(true); singFreeStart(true); mugenReact('hype', { label: 'CO-OP!', force: true });")
            sng_f_ok = c.wait_until(
                lambda: c.page_js("""
                    const cv = document.getElementById('sngovc'), bud = document.getElementById('mg_buddies');
                    if (!document.body.classList.contains('sngstage') || !cv || cv.width <= 0) return null;
                    if (bud && getComputedStyle(bud).display !== 'none') return null;
                    const g = cv.getContext('2d');
                    const rw = Math.min(180, Math.round(cv.width * 0.22));
                    const d = g.getImageData(cv.width - rw, Math.max(0, cv.height - 200), rw, Math.min(200, cv.height)).data;
                    let rNz = 0; for (let i = 3; i < d.length; i += 24) if (d[i] > 20) rNz++;
                    if (rNz < 25) return null;
                    return { rNz, budDisp: bud ? getComputedStyle(bud).display : 'none' };
                """),
                timeout=8.0,
                desc="Sing Stage renders Stage Performers left + right",
            )
            self.assertGreaterEqual(sng_f_ok["rNz"], 25, sng_f_ok)
            shot3 = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass75_sing_with_fighter.png").write_bytes(base64.b64decode(shot3["value"]))
            c.page_js("setSingStage(false); singFreeStop();")

            # 4. Piano Studio Stage Mode reacts & renders P1 & P2 flanking #vp_st_roll + Screenshot 4
            c.page_js("virtualPianoOpen(); vpSetStage(true); vpNoteDown(48, true, 0.9); vpNoteDown(72, true, 0.9);")
            vp_f_ok = c.wait_until(
                lambda: c.page_js("""
                    const roll = document.getElementById('vp_st_roll');
                    if (!document.body.classList.contains('vpstage') || !roll || roll.width < 640) return null;
                    const g = roll.getContext('2d');
                    const sample = (x0, w0) => {
                      const d = g.getImageData(Math.max(0, x0), Math.max(0, roll.height - 150), Math.min(w0, roll.width - x0), Math.min(150, roll.height)).data;
                      let nz = 0; for (let i = 3; i < d.length; i += 20) if (d[i] > 20) nz++;
                      return nz;
                    };
                    const lNz = sample(0, 120), rNz = sample(Math.max(0, roll.width - 120), 120);
                    if (lNz < 25 || rNz < 25 || !mgb.fx[0] || !mgb.fx[1]) return null;
                    return { lNz, rNz, act0: mgb.fx[0].kind, act1: mgb.fx[1].kind };
                """),
                timeout=8.0,
                desc="Piano Stage renders & reacts MUGEN P1 & P2 flanks",
            )
            self.assertGreaterEqual(vp_f_ok["lNz"], 25, vp_f_ok)
            self.assertGreaterEqual(vp_f_ok["rNz"], 25, vp_f_ok)
            shot4 = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass75_piano_fighters.png").write_bytes(base64.b64decode(shot4["value"]))

            self.assertEqual(c.page_js("return window.__bbErrors75 || [];"), [])
        finally:
            try:
                c.page_js("if(typeof vpSetStage==='function') vpSetStage(false); if(typeof setSingStage==='function') setSingStage(false); if(typeof singFreeStop==='function') singFreeStop(); if(typeof closeSetupModal==='function') closeSetupModal(); if(typeof mugenSetBuddies==='function') mugenSetBuddies(false, { quiet: true }); if(typeof setWall==='function' && wall) setWall(false); if(typeof applyTheme==='function') applyTheme('steel'); localStorage.removeItem('ra_mgbuddies'); localStorage.removeItem('ra_mgcast'); localStorage.removeItem('ra_jp_seen'); localStorage.removeItem('ra_jp_seen_clues');")
            except Exception:
                pass



    def test_pass76_scrapbook_personalization_and_tv_album_e2e(self):
        c = self.client
        shot_raw = os.environ.get("DAYAMP_SHOT_DIR", "").strip()
        shot_dir = pathlib.Path(shot_raw) if shot_raw else None

        def save_shot(name):
            raw = base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"])
            pathlib.Path("/tmp", name).write_bytes(raw)
            if shot_dir is not None:
                shot_dir.mkdir(parents=True, exist_ok=True)
                (shot_dir / name).write_bytes(raw)

        try:
            c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 800})
            c.navigate(f"http://127.0.0.1:{self.srv_port}/")
            c.wait_until(
                lambda: c.page_js("return typeof photoStudioOpen === 'function';"),
                timeout=15.0,
                desc="Pass 76 origin ready for LS reset",
            )
            c.eval_js(
                "for (const k of ['ra_phsurface','ra_phframe','ra_phlabels','ra_phmotion','ra_phaccent','ra_phtitle','ra_phtitlepos',"
                "'ra_tv_art_size','ra_tv_art_style','ra_tv_album','ra_tv_next','ra_tv_glow']) localStorage.removeItem(k);"
            )
            c.navigate("about:blank")
            c.navigate(f"http://127.0.0.1:{self.srv_port}/")
            c.wait_until(
                lambda: c.page_js(
                    "return innerWidth === 1280 && innerHeight === 800 && !document.body.classList.contains('phone') "
                    "&& typeof photoStudioOpen === 'function' && typeof photoApplyVibe === 'function' "
                    "&& typeof tvSetArtSize === 'function' && typeof tvOpenArtMenu === 'function' && typeof tvOpenCardMenu === 'function';"
                ),
                timeout=15.0,
                desc="Pass 76 boot ready",
            )
            c.page_js(
                "window.__bbErrors76 = [];"
                "window.addEventListener('error', e => window.__bbErrors76.push(String(e.message || 'error')));"
                "window.addEventListener('unhandledrejection', e => window.__bbErrors76.push(String(e.reason || 'rejection')));"
            )

            # Fresh boot LS hygiene for all new ra_ph* and ra_tv_* keys
            ls_init = c.eval_js(
                "return ['ra_phsurface','ra_phframe','ra_phlabels','ra_phmotion','ra_phaccent','ra_phtitle','ra_phtitlepos',"
                "'ra_tv_art_size','ra_tv_art_style','ra_tv_album','ra_tv_next','ra_tv_glow'].map(k => localStorage.getItem(k));"
            )
            self.assertEqual(ls_init, [None] * 12, ls_init)

            # 1. Studio UI on Daycast light theme: Load Demo Scrapbook + upload IMG_4821.png -> Smart Labels
            c.page_js("document.querySelector('#cl')?.click(); applyTheme('daycast'); photoStudioOpen();")
            c.wait_until(
                lambda: c.eval_js("return !!document.querySelector('#setup.show #phs_wrap') && !!document.querySelector('#phs_demo');"),
                timeout=6.0,
                desc="Pass 76 Studio mounted",
            )
            c.eval_js("document.querySelector('#phs_demo').click();")
            c.wait_until(
                lambda: c.page_js("return ph.urls.length === 4 && document.querySelectorAll('#phs_roll .phs_thumb').length === 4 && [...document.querySelectorAll('#phstage img')].every(i => i.complete && i.naturalWidth > 0);"),
                timeout=8.0,
                desc="Pass 76 demo scrapbook loaded",
            )

            c.page_js("""
                window.__p76Upload = null;
                (async () => {
                  const cv = Object.assign(document.createElement('canvas'), { width: 160, height: 120 });
                  const g = cv.getContext('2d');
                  g.fillStyle = '#3876c4'; g.fillRect(0, 0, 160, 120);
                  g.fillStyle = '#ffe066'; g.fillRect(24, 24, 112, 72);
                  const blob = await new Promise(r => cv.toBlob(r, 'image/png'));
                  const f = new File([blob], 'IMG_4821.png', { type: 'image/png' });
                  const res = await photoAdd([f]);
                  photoShow(0, { exactIndex: 4 });
                  const card4 = document.querySelector('#phstage .ph_card[data-idx="4"]');
                  const rollTxt5 = document.querySelector('#phs_roll .phs_thumb:nth-child(5) .phs_thumb_pick span')?.textContent || '';
                  window.__p76Upload = { res, hasCap4: !!card4?.querySelector('.ph_cap'), rollTxt5, labels: ph.labels };
                })().catch(e => { window.__p76Upload = { err: String(e) }; });
            """)
            up_res = c.wait_until(lambda: c.eval_js("return window.__p76Upload;"), timeout=8.0, desc="Upload IMG_4821.png")
            self.assertNotIn("err", up_res, up_res)
            self.assertTrue(up_res["res"]["ok"], up_res)
            self.assertEqual(up_res["labels"], "smart", up_res)
            self.assertFalse(up_res["hasCap4"], up_res)
            self.assertEqual(up_res["rollTxt5"], "Photo 5", up_res)

            # Apply "family" Vibe, set Board Title "Summer with the Kids", add XSS sticky note, reorder roll & pin #0
            c.page_js("""
                document.querySelector('#phs_vibes button[data-vibe="family"]')?.click();
                const ttlIn = document.querySelector('#phs_title_in');
                ttlIn.value = 'Summer with the Kids';
                ttlIn.dispatchEvent(new Event('input', { bubbles: true }));
                document.querySelector('#phs_sims_tog')?.click();
                const nIn = document.querySelector('#phs_note_in');
                const nCol = document.querySelector('#phs_note_col');
                nIn.value = '<img src=x onerror=1> Best Day!';
                nCol.value = 'butter';
                document.querySelector('#phs_note_add')?.click();
                photoShow(0, { exactIndex: 0 });
                document.querySelector('#phs_roll .phs_thumb:nth-child(1) .phs_thumb_pin')?.click();
                window.__p76MvBefore = [ph.meta[1].name, ph.meta[2].name];
                document.querySelector('#phs_roll .phs_thumb:nth-child(2) .phs_thumb_mv[title="Move later"]')?.click();
            """)
            studio_ok = c.wait_until(
                lambda: c.page_js("""
                    if (!window.__p76MvBefore || ph.meta[1].name !== window.__p76MvBefore[1] || ph.meta[2].name !== window.__p76MvBefore[0]) return null;
                    const pvImgs = [...document.querySelectorAll('#phs_prev_stage img')];
                    if (pvImgs.length < 4 || !pvImgs.every(i => i.complete && i.naturalWidth > 0)) return null;
                    const stImgs = [...document.querySelectorAll('#phstage img')];
                    if (stImgs.length < 4 || !stImgs.every(i => i.complete && i.naturalWidth > 0)) return null;
                    return true;
                """),
                timeout=8.0,
                desc="Family vibe, note, pin & roll reorder settled",
            )
            self.assertTrue(studio_ok)

            # Verify Daycast light theme contrast & zero horizontal overflow inside Studio
            studio_chk = c.page_js("""
                const bgEl = document.querySelector('#phbg');
                const pvEl = document.querySelector('#phs_prev');
                const bTitle = document.querySelector('#ph_board_title');
                const pvTitle = document.querySelector('#phs_prev_title');
                const noteEl = document.querySelector('#ph_notes_layer .ph_note');
                const pvNoteEl = document.querySelector('#phs_prev_notes .ph_note');
                const dlgB = document.querySelector('#setup .dlg .b');
                if (dlgB) dlgB.scrollTop = 0;

                const parseCol = s => {
                  const m = String(s || '').match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)(?:,\\s*([\\d.]+))?\\)/);
                  if (!m) return null;
                  return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])];
                };
                const effBg = el => {
                  const layers = [];
                  let cur = el;
                  while (cur && cur.nodeType === 1) {
                    const c = parseCol(getComputedStyle(cur).backgroundColor);
                    if (c && c[3] > 0) layers.push(c);
                    cur = cur.parentElement;
                  }
                  let r = 255, g = 255, b = 255;
                  for (let i = layers.length - 1; i >= 0; i--) {
                    const [lr, lg, lb, la] = layers[i];
                    r = lr * la + r * (1 - la);
                    g = lg * la + g * (1 - la);
                    b = lb * la + b * (1 - la);
                  }
                  return [r, g, b];
                };
                const lum = ([r, g, b]) => {
                  const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
                  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
                };
                const contrast = sel => {
                  const el = document.querySelector(sel);
                  if (!el) return 0;
                  const fg = parseCol(getComputedStyle(el).color) || [0, 0, 0, 1];
                  const bg = effBg(el);
                  const l1 = lum(fg), l2 = lum(bg);
                  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
                };
                const wrap = document.querySelector('#phs_wrap');
                const dlg = document.querySelector('#setup .dlg');
                return {
                  mode: document.body.dataset.themeMode,
                  surface: bgEl?.dataset.surface,
                  frame: bgEl?.dataset.frame,
                  labels: bgEl?.dataset.labels,
                  motion: bgEl?.dataset.motion,
                  pvSurface: pvEl?.dataset.surface,
                  pvFrame: pvEl?.dataset.frame,
                  titleTxt: bTitle?.textContent,
                  titleHidden: bTitle?.hidden,
                  pvTitleTxt: pvTitle?.textContent,
                  noteTxt: noteEl?.textContent,
                  pvNoteTxt: pvNoteEl?.textContent,
                  injectedImgs: document.querySelectorAll('#ph_notes_layer img, #phs_prev_notes img, .phs_notes_list img').length,
                  pinned0: !!ph.meta[0]?.pinned,
                  docSw: document.documentElement.scrollWidth,
                  iw: innerWidth,
                  wrapSw: wrap?.scrollWidth || 0,
                  wrapCw: wrap?.clientWidth || 0,
                  dlgR: Math.round(dlg?.getBoundingClientRect()?.right || 9999),
                  cInfo: contrast('#phs_info'),
                  cDrop: contrast('#phs_drop'),
                  cVibeOn: contrast('#phs_vibes button.on'),
                  cLayOn: contrast('#phs_layouts button.on'),
                };
            """)
            self.assertEqual(studio_chk["mode"], "light", studio_chk)
            self.assertEqual((studio_chk["surface"], studio_chk["frame"], studio_chk["labels"], studio_chk["motion"]), ("linen", "tape", "captions", "drift"), studio_chk)
            self.assertEqual((studio_chk["pvSurface"], studio_chk["pvFrame"]), ("linen", "tape"), studio_chk)
            self.assertEqual((studio_chk["titleHidden"], studio_chk["titleTxt"], studio_chk["pvTitleTxt"]), (False, "Summer with the Kids", "Summer with the Kids"), studio_chk)
            self.assertEqual(studio_chk["noteTxt"], "<img src=x onerror=1> Best Day!", studio_chk)
            self.assertEqual(studio_chk["pvNoteTxt"], "<img src=x onerror=1> Best Day!", studio_chk)
            self.assertEqual(studio_chk["injectedImgs"], 0, studio_chk)
            self.assertTrue(studio_chk["pinned0"], studio_chk)
            self.assertLessEqual(studio_chk["docSw"], studio_chk["iw"] + 1, studio_chk)
            self.assertLessEqual(studio_chk["wrapSw"], studio_chk["wrapCw"] + 2, studio_chk)
            self.assertLessEqual(studio_chk["dlgR"], studio_chk["iw"] + 1, studio_chk)
            self.assertGreaterEqual(studio_chk["cInfo"], 4.5, studio_chk)
            self.assertGreaterEqual(studio_chk["cDrop"], 4.5, studio_chk)
            self.assertGreaterEqual(studio_chk["cVibeOn"], 3.0, studio_chk)
            self.assertGreaterEqual(studio_chk["cLayOn"], 3.0, studio_chk)

            save_shot("pass76_scrapbook_studio.png")

            # Save two scrapbooks ("Family Summer" and "Evening Mix") for TV Mode #tv_bg switching, leaving Family Summer active
            c.page_js("""
                window.__p76Books = null;
                (async () => {
                  const fam = await photoBookSave('Family Summer', { quiet: true });
                  await photoUseBook('default');
                  photoSetSurface('midnight', true);
                  photoSetFrame('gallery', true);
                  const eve = await photoBookSave('Evening Mix', { quiet: true });
                  await photoUseBook(fam.id);
                  window.__p76Books = { famId: fam.id, eveId: eve.id, curId: ph.bookId, surface: ph.surface, count: ph.books.length };
                })().catch(e => { window.__p76Books = { err: String(e) }; });
            """)
            books_res = c.wait_until(lambda: c.eval_js("return window.__p76Books;"), timeout=8.0, desc="Save Family Summer & Evening Mix books")
            self.assertNotIn("err", books_res, books_res)
            self.assertEqual(books_res["curId"], books_res["famId"], books_res)
            self.assertEqual(books_res["surface"], "linen", books_res)
            self.assertGreaterEqual(books_res["count"], 2, books_res)

            # 2. Direct click on a live .ph_card opens #menu, and real horizontal #wall swipe advances photos cleanly
            c.eval_js("document.querySelector('#cl')?.click(); setFill(true); fsHudShow(true);")
            c.wait_until(lambda: c.eval_js("return !document.querySelector('#setup.show') && document.body.classList.contains('fill') && document.querySelectorAll('#phstage .ph_card').length >= 4;"), timeout=5.0, desc="Close Studio and show Fill scrapbook stage")
            card_click = c.page_js("""
                let hit = null;
                for (const card of document.querySelectorAll('#phstage .ph_card')) {
                  const r = card.getBoundingClientRect();
                  for (const fx of [0.5, 0.25, 0.75, 0.15, 0.85]) {
                    for (const fy of [0.5, 0.25, 0.75]) {
                      const cx = Math.round(r.left + r.width * fx);
                      const cy = Math.round(r.top + r.height * fy);
                      if (cx < 2 || cy < 2 || cx > innerWidth - 2 || cy > innerHeight - 2) continue;
                      const el = document.elementFromPoint(cx, cy);
                      if (el && el.closest && el.closest('.ph_card') === card) { hit = { el, cx, cy }; break; }
                    }
                    if (hit) break;
                  }
                  if (hit) break;
                }
                if (!hit) return { err: 'No unobstructed .ph_card hit point found' };
                hit.el.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'mouse', button: 0, pointerId: 71, clientX: hit.cx, clientY: hit.cy, bubbles: true }));
                hit.el.dispatchEvent(new PointerEvent('pointerup', { pointerType: 'mouse', button: 0, pointerId: 71, clientX: hit.cx, clientY: hit.cy, bubbles: true }));
                hit.el.dispatchEvent(new MouseEvent('click', { clientX: hit.cx, clientY: hit.cy, bubbles: true }));
                const disp = document.querySelector('#menu')?.style.display;
                const items = [...document.querySelectorAll('#menu .mi')].map(m => m.textContent.trim());
                menuClose();
                return { disp, items };
            """)
            self.assertNotIn("err", card_click, card_click)
            self.assertEqual(card_click["disp"], "block", card_click)
            self.assertTrue(any("Arrange" in x or "Pin" in x for x in card_click["items"]), card_click)

            swipe_res = c.page_js("""
                const wall = document.querySelector('#wall');
                const i0 = ph.i;
                let sx = 640, sy = 400, target = null;
                for (const cx of [640, 560, 720, 480, 980, 1080]) {
                  for (const cy of [400, 320, 520, 220]) {
                    const el = document.elementFromPoint(cx, cy);
                    if (el && (el === wall || wall.contains(el))) { sx = cx; sy = cy; target = el; break; }
                  }
                  if (target) break;
                }
                target = target || wall;
                target.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'mouse', button: 0, pointerId: 72, clientX: sx, clientY: sy, bubbles: true }));
                window.dispatchEvent(new PointerEvent('pointerup', { pointerType: 'mouse', button: 0, pointerId: 72, clientX: sx - 260, clientY: sy + 4, bubbles: true }));
                return { i0, i1: ph.i, menuDisp: document.querySelector('#menu')?.style.display || 'none', toast: document.querySelector('#bg_toast')?.textContent || '' };
            """)
            c.eval_js("setFill(false);")
            self.assertNotEqual(swipe_res["i0"], swipe_res["i1"], swipe_res)
            self.assertNotEqual(swipe_res["menuDisp"], "block", swipe_res)
            self.assertIn("Photo ", swipe_res["toast"], swipe_res)

            # 3. Live full-screen Arrange on Screen (#phs_arrange): pointer drag updates meta.x/y + .ph_placed, screenshot, Esc exits
            c.page_js("photoStudioOpen();")
            c.wait_until(lambda: c.eval_js("return !!document.querySelector('#phs_arrange');"), timeout=5.0, desc="Studio reopened for Arrange")
            c.eval_js("document.querySelector('#phs_arrange').click();")
            c.wait_until(
                lambda: c.page_js("return !!ph.arrange && document.body.classList.contains('ph-arrange') && !document.querySelector('#ph_arr_bar')?.hidden && document.querySelectorAll('#phstage .ph_card.ph_draggable').length >= 4 && parseFloat(getComputedStyle(document.querySelector('#stack')).opacity || '1') < 0.3;"),
                timeout=6.0,
                desc="Arrange Mode active",
            )
            drag_res = c.page_js("""
                const card = document.querySelector('#phstage .ph_card.ph_draggable');
                const idx = Number(card.dataset.idx);
                const r = card.getBoundingClientRect();
                const cx = Math.round(r.left + r.width / 2), cy = Math.round(r.top + r.height / 2);
                const dx = cx < 640 ? 110 : -110, dy = cy < 400 ? 45 : -45;
                card.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'mouse', button: 0, pointerId: 73, clientX: cx, clientY: cy, bubbles: true }));
                window.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse', button: 0, pointerId: 73, clientX: cx + dx, clientY: cy + dy, bubbles: true }));
                window.dispatchEvent(new PointerEvent('pointerup', { pointerType: 'mouse', button: 0, pointerId: 73, clientX: cx + dx, clientY: cy + dy, bubbles: true }));
                const afterCard = document.querySelector('#phstage .ph_card[data-idx="' + idx + '"]');
                return {
                  idx,
                  x: ph.meta[idx]?.x,
                  y: ph.meta[idx]?.y,
                  placed: !!afterCard?.classList.contains('ph_placed'),
                  sel: !!afterCard?.classList.contains('ph_sel'),
                  tools: !!afterCard?.querySelector('.ph_card_tools'),
                  stackOp: parseFloat(getComputedStyle(document.querySelector('#stack')).opacity || '1'),
                  mainPe: getComputedStyle(document.querySelector('#main')).pointerEvents,
                  barHidden: !!document.querySelector('#ph_arr_bar')?.hidden,
                };
            """)
            self.assertIsNotNone(drag_res["x"], drag_res)
            self.assertIsNotNone(drag_res["y"], drag_res)
            self.assertTrue(drag_res["placed"], drag_res)
            self.assertTrue(drag_res["sel"], drag_res)
            self.assertTrue(drag_res["tools"], drag_res)
            self.assertLess(drag_res["stackOp"], 0.3, drag_res)
            self.assertEqual(drag_res["mainPe"], "none", drag_res)
            self.assertFalse(drag_res["barHidden"], drag_res)

            save_shot("pass76_scrapbook_arrange.png")

            c.page_js("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));")
            esc_arr = c.wait_until(
                lambda: c.page_js("""
                    const op = parseFloat(getComputedStyle(document.querySelector('#stack')).opacity || '0');
                    if (ph.arrange || op <= 0.9) return null;
                    return {
                      arrange: !!ph.arrange,
                      cls: document.body.classList.contains('ph-arrange'),
                      barHidden: !!document.querySelector('#ph_arr_bar')?.hidden,
                      stackOp: op,
                      mainPe: getComputedStyle(document.querySelector('#main')).pointerEvents,
                    };
                """),
                timeout=4.0,
                desc="Arrange Mode Escape cleanup",
            )
            self.assertFalse(esc_arr["arrange"], esc_arr)
            self.assertFalse(esc_arr["cls"], esc_arr)
            self.assertTrue(esc_arr["barHidden"], esc_arr)
            self.assertGreater(esc_arr["stackOp"], 0.9, esc_arr)
            self.assertNotEqual(esc_arr["mainPe"], "none", esc_arr)

            # 4. TV Mode over Family Scrapbook + Album Art sizes/styles + direct clicks + multi-viewport checks
            c.page_js("""
                applyTheme('steel');
                const cv = Object.assign(document.createElement('canvas'), { width: 128, height: 128 });
                const g = cv.getContext('2d');
                const gr = g.createLinearGradient(0, 0, 128, 128);
                gr.addColorStop(0, '#ff4fd8'); gr.addColorStop(0.5, '#5ef2ff'); gr.addColorStop(1, '#ffd166');
                g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
                g.fillStyle = '#0c1020'; g.beginPath(); g.arc(64, 64, 34, 0, Math.PI * 2); g.fill();
                g.fillStyle = '#ffffff'; g.beginPath(); g.arc(64, 64, 10, 0, Math.PI * 2); g.fill();
                const artUrl = cv.toDataURL('image/png');
                S.track = { uri: 'spotify:track:tv76e2e', id: 'tv76e2e', name: 'Golden Hour Memory', artists: 'Sunlit Quartet', album: 'Summer Tapes LP', artBig: artUrl, art: artUrl };
                S.playing = true; S.dur = 180000; S.pos = 48000; S.ts = performance.now();
                rows = [{ uri: 'spotify:track:tv76e2e', label: 'Golden Hour Memory' }, { uri: 'spotify:track:tv76next', label: 'Lakeside Drive' }];
                lyrFor = S.track.uri;
                lyr = { synced: true, lines: parseLRC('[00:20.00]Warm light on the porch\\n[00:45.00]Golden hour memories stay\\n[01:10.00]Laughter through the trees') };
                lyrIdx = -1; tickLyrics(curPos());
                document.querySelector('#bg_toast')?.classList.remove('on');
                enterTV(); tvSetLayout('cinema', true); tvSetLyrics(true, true); tvSetArtSize('lg', true); tvSetArtStyle('framed', true); tvHudWake(20000); idlePaint(); tvPaintLyrics();
            """)
            c.wait_until(
                lambda: c.page_js(
                    "const idleEl = document.querySelector('#idle');"
                    "const art = document.querySelector('#idart');"
                    "const hud = document.querySelector('#tvhud');"
                    "const phImgs = [...document.querySelectorAll('#phstage img')];"
                    "return !!idle && ph.on && idleEl?.dataset.artSize === 'lg' && idleEl?.dataset.artStyle === 'framed' "
                    "&& parseFloat(getComputedStyle(hud).opacity) >= 0.99 && art?.complete && art.naturalWidth === 128 "
                    "&& phImgs.length >= 4 && phImgs.every(i => i.complete && i.naturalWidth > 0);"
                ),
                timeout=8.0,
                desc="TV Mode over Family Scrapbook ready",
            )

            def check_tv_layout(label):
                m = c.page_js("""
                    tvSyncHud();
                    const r = id => {
                      const el = document.getElementById(id);
                      if (!el || el.hidden || getComputedStyle(el).display === 'none') return null;
                      const b = el.getBoundingClientRect();
                      return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height };
                    };
                    const ov = (a, b) => !!(a && b && a.l < b.r - 1 && a.r > b.l + 1 && a.t < b.b - 1 && a.b > b.t + 1);
                    const clk = r('idclkwrap'), card = r('idcard'), lyrB = r('idlyr'), hud = r('tvhud');
                    return {
                      iw: innerWidth, ih: innerHeight,
                      sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight,
                      size: document.getElementById('idle')?.dataset.artSize,
                      style: document.getElementById('idle')?.dataset.artStyle,
                      artTxt: document.getElementById('tv_art')?.textContent || '',
                      clk, card, lyrB, hud,
                      ovClkCard: ov(clk, card), ovClkLyr: ov(clk, lyrB), ovClkHud: ov(clk, hud),
                      ovCardLyr: ov(card, lyrB), ovCardHud: ov(card, hud), ovLyrHud: ov(lyrB, hud),
                    };
                """)
                for k in ("ovClkCard", "ovClkLyr", "ovClkHud", "ovCardLyr", "ovCardHud", "ovLyrHud"):
                    self.assertFalse(m[k], f"{label}: collision {k} -> {m}")
                self.assertLessEqual(m["sw"], m["iw"] + 2, f"{label}: horiz overflow -> {m}")
                self.assertLessEqual(m["sh"], m["ih"] + 2, f"{label}: vert overflow -> {m}")
                for box_name in ("clk", "card", "lyrB", "hud"):
                    b = m[box_name]
                    if b:
                        self.assertGreaterEqual(b["l"], -2, f"{label} {box_name}: {m}")
                        self.assertGreaterEqual(b["t"], -2, f"{label} {box_name}: {m}")
                        self.assertLessEqual(b["r"], m["iw"] + 2, f"{label} {box_name}: {m}")
                        self.assertLessEqual(b["b"], m["ih"] + 2, f"{label} {box_name}: {m}")
                return m

            check_tv_layout("desktop-1280x800-lg-lyr")
            save_shot("pass76_scrapbook_family_tv.png")

            # Direct click tests inside TV Mode:
            # #idartwrap click -> Album Art menu
            art_menu = c.page_js("""
                document.querySelector('#idartwrap').dispatchEvent(new MouseEvent('click', { clientX: 120, clientY: 120, bubbles: true }));
                const disp = document.querySelector('#menu')?.style.display;
                const hd = document.querySelector('#menu .hd')?.textContent || '';
                return { disp, hd };
            """)
            self.assertEqual(art_menu["disp"], "block", art_menu)
            self.assertEqual(art_menu["hd"], "TV ALBUM ART", art_menu)

            # #idartwrap dblclick -> toggles Showcase xl (closes menu cleanly)
            c.page_js("document.querySelector('#idartwrap').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));")
            self.assertEqual(c.eval_js("return document.querySelector('#idle').dataset.artSize;"), "xl")
            self.assertNotEqual(c.eval_js("return document.querySelector('#menu').style.display;"), "block")
            check_tv_layout("desktop-1280x800-xl-lyr")

            # Centered Showcase xl with lyrics hidden -> pass76_tv_album_showcase.png
            c.page_js("tvSetLyrics(false, true); tvSyncHud();")
            time.sleep(0.3)
            xl_show = check_tv_layout("desktop-1280x800-xl-nolyr")
            self.assertTrue(abs((xl_show["card"]["l"] + xl_show["card"]["r"]) / 2 - 640) < 40, xl_show)
            save_shot("pass76_tv_album_showcase.png")
            c.page_js("tvSetLyrics(true, true);")

            # #idclkwrap click -> toggles 12h / 24h clock
            clk_res = c.page_js("""
                const before12 = tv12h, txt0 = document.querySelector('#idclock').textContent;
                document.querySelector('#idclkwrap').dispatchEvent(new MouseEvent('click', { bubbles: true }));
                const after12 = tv12h, txt1 = document.querySelector('#idclock').textContent;
                return { before12, after12, txt0, txt1 };
            """)
            self.assertNotEqual(clk_res["before12"], clk_res["after12"], clk_res)
            self.assertNotEqual(clk_res["txt0"], clk_res["txt1"], clk_res)

            # #idcard click -> opens NOW PLAYING card menu
            card_menu = c.page_js("""
                document.querySelector('#idttl').dispatchEvent(new MouseEvent('click', { clientX: 300, clientY: 120, bubbles: true }));
                const disp = document.querySelector('#menu')?.style.display;
                const hd = document.querySelector('#menu .hd')?.textContent || '';
                menuClose();
                return { disp, hd };
            """)
            self.assertEqual(card_menu["disp"], "block", card_menu)
            self.assertEqual(card_menu["hd"], "NOW PLAYING · TV MODE", card_menu)

            # A hotkey cycles sizes (xl -> off -> md -> lg -> xl)
            a_cycle = c.page_js("""
                const seq = [];
                for (let k = 0; k < 4; k++) {
                  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true }));
                  seq.push(document.querySelector('#idle').dataset.artSize);
                }
                return seq;
            """)
            self.assertEqual(a_cycle, ["off", "md", "lg", "xl"], a_cycle)

            # Styles: cover, framed, disc
            for st_id in ("cover", "framed", "disc"):
                st_chk = c.page_js(f"""
                    tvSetArtStyle({json.dumps(st_id)}, true);
                    const vDisp = getComputedStyle(document.querySelector('#idvinyl')).display;
                    const artEl = document.querySelector('#idart');
                    const artCs = getComputedStyle(artEl);
                    return {{ attr: document.querySelector('#idle').dataset.artStyle, vDisp, br: artCs.borderTopLeftRadius, w: artEl.getBoundingClientRect().width }};
                """)
                self.assertEqual(st_chk["attr"], st_id, st_chk)
                self.assertEqual(st_chk["vDisp"], "none", st_chk)
                if st_id == "disc":
                    is_round = st_chk["br"] == "50%" or (st_chk["br"].endswith("px") and abs(float(st_chk["br"][:-2]) - st_chk["w"] / 2) <= 2.0)
                    self.assertTrue(is_round, st_chk)

            # #tv_bg menu lists & switches saved scrapbooks
            bg_switch = c.page_js("""
                document.querySelector('#tv_bg').click();
                const labels = [...document.querySelectorAll('#menu .mi')].map(el => el.textContent.trim());
                const eveRow = [...document.querySelectorAll('#menu .mi')].find(el => el.textContent.includes('Scrapbook: Evening Mix'));
                if (eveRow) eveRow.click();
                return { labels, clicked: !!eveRow };
            """)
            self.assertTrue(any("Scrapbook: Family Summer" in x for x in bg_switch["labels"]), bg_switch)
            self.assertTrue(bg_switch["clicked"], bg_switch)
            c.wait_until(
                lambda: c.page_js(f"return ph.bookId === {json.dumps(books_res['eveId'])} && ph.surface === 'midnight';"),
                timeout=6.0,
                desc="TV Mode switched saved scrapbook to Evening Mix",
            )

            # Remaining 1280x800 checks (lg without lyrics)
            c.page_js("tvSetArtSize('lg', true); tvSetArtStyle('framed', true); tvSetLyrics(false, true);")
            time.sleep(0.28)
            check_tv_layout("desktop-1280x800-lg-nolyr")

            # 390x844 phone checks (lg & xl, with & without lyrics, HUD <= 2 rows, compact Art button)
            c.cmd("WebDriver:SetWindowRect", {"width": 390, "height": 844})
            c.wait_until(
                lambda: c.eval_js("return innerWidth === 390 && innerHeight === 844 && document.body.classList.contains('phone');"),
                timeout=6.0,
                desc="Resize 390x844 phone",
            )
            c.page_js("tvHudWake(20000); tvSyncHud();")
            time.sleep(0.32)
            for sz in ("lg", "xl"):
                for lyr_on in (True, False):
                    c.page_js(f"tvSetArtSize({json.dumps(sz)}, true); tvSetLyrics({json.dumps(lyr_on)}, true); tvHudWake(20000); tvSyncHud();")
                    time.sleep(0.3)
                    pm = check_tv_layout(f"phone-390x844-{sz}-lyr{lyr_on}")
                    self.assertEqual(pm["artTxt"], "Art", pm)
                    self.assertLessEqual(pm["hud"]["h"], 96, pm)

            # 844x390 landscape checks (lg & xl, with & without lyrics)
            c.cmd("WebDriver:SetWindowRect", {"width": 844, "height": 390})
            c.wait_until(lambda: c.eval_js("return innerWidth === 844 && innerHeight === 390;"), timeout=6.0, desc="Resize 844x390 landscape")
            c.page_js("tvHudWake(20000); tvSyncHud();")
            time.sleep(0.32)
            for sz in ("lg", "xl"):
                for lyr_on in (True, False):
                    c.page_js(f"tvSetArtSize({json.dumps(sz)}, true); tvSetLyrics({json.dumps(lyr_on)}, true); tvHudWake(20000); tvSyncHud();")
                    time.sleep(0.3)
                    lm = check_tv_layout(f"land-844x390-{sz}-lyr{lyr_on}")
                    self.assertEqual(lm["artTxt"], "Art", lm)

            self.assertEqual(c.page_js("return window.__bbErrors76 || [];"), [])
        finally:
            try:
                c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
                c.page_js("""
                    window.__p76Clean = false;
                    (async () => {
                      if (typeof menuClose === 'function') menuClose();
                      if (typeof idleSet === 'function') idleSet(false);
                      if (typeof photoArrangeSet === 'function') photoArrangeSet(false);
                      if (typeof closeSetupModal === 'function') closeSetupModal();
                      if (typeof setFill === 'function' && fill) setFill(false);
                      if (typeof setWall === 'function' && wall) setWall(false);
                      if (typeof bgUse === 'function') await bgUse('milk');
                      if (typeof photoBooksList === 'function' && typeof photoBookDelete === 'function') {
                        for (const b of await photoBooksList()) await photoBookDelete(b.id);
                      }
                      if (typeof photoSetLayout === 'function') photoSetLayout('single', true);
                      if (typeof photoSetSurface === 'function') photoSetSurface('classic', true);
                      if (typeof photoSetFrame === 'function') photoSetFrame('classic', true);
                      if (typeof photoSetLabels === 'function') photoSetLabels('smart', true);
                      if (typeof photoSetMotion === 'function') photoSetMotion('kb', true);
                      if (typeof photoSetAccent === 'function') photoSetAccent('classic', true);
                      if (typeof photoSetTitle === 'function') photoSetTitle('', 'off', true);
                      if (typeof photoForgetAll === 'function') await photoForgetAll();
                      if (typeof tvSetArtSize === 'function') tvSetArtSize('md', true);
                      if (typeof tvSetArtStyle === 'function') tvSetArtStyle('vinyl', true);
                      if (typeof tvSetShowAlbum === 'function') tvSetShowAlbum(true, true);
                      if (typeof tvSetShowNext === 'function') tvSetShowNext(true, true);
                      if (typeof tvSetArtGlow === 'function') tvSetArtGlow(true, true);
                      if (typeof applyTheme === 'function') applyTheme('steel');
                      S.track = null; S.playing = false; lyr = null; lyrFor = null;
                      for (const k of ['ra_bg','ra_phn','ra_phevery','ra_phlayout','ra_phfx','ra_phtrans','ra_phpulse','ra_phkb','ra_phbright','ra_phshuf','ra_phbook',
                        'ra_phsurface','ra_phframe','ra_phlabels','ra_phmotion','ra_phaccent','ra_phtitle','ra_phtitlepos',
                        'ra_tv_layout','ra_tv_lyr','ra_tv12h','ra_tv_art_size','ra_tv_art_style','ra_tv_album','ra_tv_next','ra_tv_glow']) {
                        localStorage.removeItem(k);
                      }
                    })().finally(() => { window.__p76Clean = true; });
                """)
                c.wait_until(lambda: c.eval_js("return window.__p76Clean;"), timeout=6.0, desc="Pass 76 cleanup")
            except Exception:
                pass



    def test_pass77_dual_audience_steps_and_mugen_e2e(self):
        c = self.client
        c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 800})
        c.navigate("about:blank")
        c.navigate(f"http://127.0.0.1:{self.srv_port}/")
        c.wait_until(
            lambda: c.eval_js(
                "return typeof stepApplyProfile === 'function' && typeof mugenStudioOpen === 'function' && typeof mugenApplyScenePreset === 'function' && !!document.querySelector('#main');"
            ),
            timeout=15.0,
            desc="desktop load for Pass 77 E2E",
        )
        # Clear any persisted keys from prior tests in shared profile, reload, and verify zero eager LS writes
        c.page_js("""
            for (const k of [
              'ra_stpprof','ra_stpcol','ra_stphud','ra_stpcov','ra_stpcovt','ra_stpmini','ra_stphist',
              'ra_stpdown','ra_stpc','ra_stpj','ra_stpmsd','ra_stpfeet','ra_stpskin','ra_stplv',
              'ra_mgcrt','ra_mgcast','ra_mgchars','ra_mgsfx','ra_mgmotif','ra_mgmotiflist','ra_mgmotifname',
              'ra_mgframe','ra_mgvoff','ra_mgsway','ra_mgbright','ra_mgstage','ra_bg'
            ]) localStorage.removeItem(k);
        """)
        c.navigate("about:blank")
        c.navigate(f"http://127.0.0.1:{self.srv_port}/")
        c.wait_until(
            lambda: c.eval_js("return typeof stepApplyProfile === 'function' && typeof mugenStudioOpen === 'function' && !!document.querySelector('#main');"),
            timeout=15.0,
            desc="clean boot after Pass 77 key clear",
        )
        hygiene = c.page_js("""
            const keys = ['ra_stpprof','ra_stpcol','ra_stphud','ra_stpcov','ra_stpcovt','ra_stpmini','ra_stphist','ra_mgcrt','ra_mgcast','ra_mgchars','ra_mgsfx','ra_mgmotif','ra_mgmotiflist','ra_mgmotifname'];
            return Object.fromEntries(keys.map(k => [k, localStorage.getItem(k)]));
        """)
        for k, v in hygiene.items():
            self.assertIsNone(v, (k, hygiene))

        c.page_js("""
            window.__bbErrors = [];
            window.addEventListener('error', e => window.__bbErrors.push(e.message));
            window.addEventListener('unhandledrejection', e => window.__bbErrors.push(String(e.reason)));
            if (typeof closeSetupModal === 'function') closeSetupModal();
            document.querySelector('#cl')?.click();
        """)
        try:
            # 1. Steps Dual-Audience: DDRMAX2 Arcade vs Etterna Cracked on real #stpcv at 1280x800
            arcade_info = c.page_js("""
                if (typeof closeSetupModal === 'function') closeSetupModal();
                document.querySelector('#cl')?.click();
                if (typeof stepLevel === 'function') stepLevel(8);
                setStage(true);
                stepApplyProfile('arcade');
                stepTick(performance.now());
                stepPlay(true);
                const now = performance.now() - 50 * 25 - 40;
                for (let i = 0; i < 50; i++) stepJudge({ lane: i % 4, t: 0 }, (i % 2 ? -10 : 12), now + i * 25);
                stepTick(performance.now());
                const cv = document.querySelector('#stpcv'), g = cv.getContext('2d');
                const img = g.getImageData(0, 0, cv.width, cv.height).data;
                const cols = new Set();
                for (let i = 0; i < img.length; i += 32) if (img[i + 3] > 0) cols.add((img[i] << 16) | (img[i + 1] << 8) | img[i + 2]);
                return {
                  distinct: cols.size,
                  profile: sp.profile, colMode: sp.colMode, down: sp.down, c: sp.c,
                  feet: sp.feet, hud: sp.hud, cover: sp.cover, mini: sp.mini,
                  combo: sp.combo, mileN: sp.mileN,
                  spdTxt: document.querySelector('#s_spd')?.textContent,
                  dirTxt: document.querySelector('#s_dir')?.textContent,
                  setMenuCheck: (() => {
                    document.querySelector('#s_set')?.click();
                    const labels = [...document.querySelectorAll('#menu .mi')].map(el => el.textContent);
                    if (typeof menuClose === 'function') menuClose();
                    return labels;
                  })()
                };
            """)
            self.assertGreaterEqual(arcade_info["distinct"], 4, arcade_info)
            self.assertEqual(arcade_info["profile"], "daydayrev", arcade_info)
            self.assertEqual(arcade_info["colMode"], "note", arcade_info)
            self.assertFalse(arcade_info["down"], arcade_info)
            self.assertEqual(arcade_info["c"], 400, arcade_info)
            self.assertTrue(arcade_info["feet"], arcade_info)
            self.assertFalse(arcade_info["hud"], arcade_info)
            self.assertEqual(arcade_info["cover"], 0, arcade_info)
            self.assertEqual(arcade_info["mini"], 100, arcade_info)
            self.assertEqual(arcade_info["combo"], 50, arcade_info)
            self.assertEqual(arcade_info["spdTxt"], "C400", arcade_info)
            self.assertEqual(arcade_info["dirTxt"], "UP", arcade_info)
            joined_menu = " | ".join(arcade_info["setMenuCheck"])
            for label in ("Play Profile", "Arrow colors", "Playfield & HUD"):
                self.assertIn(label, joined_menu, arcade_info["setMenuCheck"])
            shot_arc = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            arc_bytes = base64.b64decode(shot_arc["value"])
            pathlib.Path("/tmp/pass77_steps_ddrmax2.png").write_bytes(arc_bytes)
            pathlib.Path("/tmp/pass78_steps_daydayrev.png").write_bytes(arc_bytes)
            shot_raw78 = os.environ.get("DAYAMP_SHOT_DIR", "").strip()
            if shot_raw78:
                scratch_dir78 = pathlib.Path(shot_raw78)
                scratch_dir78.mkdir(parents=True, exist_ok=True)
                (scratch_dir78 / "pass78_steps_daydayrev.png").write_bytes(arc_bytes)

            etterna_info = c.page_js("""
                stepApplyProfile('etterna');
                const normChecks = {
                  arcade: stepNormalizeProfile('arcade'),
                  ddrmax2: stepNormalizeProfile('ddrmax2'),
                  etterna: stepNormalizeProfile('etterna'),
                  proto: stepNormalizeProfile('__proto__')
                };
                const now = performance.now() - 24 * 20 - 40;
                for (let i = 0; i < 24; i++) stepJudge({ lane: i % 4, t: 0 }, (i - 12) * 3, now + i * 20);
                stepScoreReset(true);
                const histTotal = sp.res?.pls?.[0]?.hist?.total || 0;
                const histBins = sp.res?.pls?.[0]?.hist?.bins?.length || 0;
                stepTick(performance.now());
                const resCv = document.querySelector('#stpcv'), rg = resCv.getContext('2d').getImageData(0, 0, resCv.width, resCv.height).data;
                let resNz = 0;
                for (let i = 0; i < rg.length; i += 32) if (rg[i + 3] > 0 && rg[i] + rg[i + 1] + rg[i + 2] > 20) resNz++;
                // Resume live play so screenshot shows DayMania Live HUD + Sudden+ 15% cover + Mini 85% lanes
                stepPlay(true);
                const now2 = performance.now() - 22 * 35 - 40;
                for (let i = 0; i < 22; i++) stepJudge({ lane: i % 4, t: 0 }, (i - 11) * 2, now2 + i * 35);
                stepTick(performance.now());
                return {
                  profile: sp.profile, c: sp.c, judge: sp.judge, hud: sp.hud, cover: sp.cover,
                  coverType: sp.coverType, mini: sp.mini, hist: sp.hist, histTotal, histBins, resNz, normChecks,
                  spdTxt: document.querySelector('#s_spd')?.textContent,
                  judgeTxt: document.querySelector('#s_judge')?.textContent
                };
            """)
            self.assertEqual(etterna_info["profile"], "daymania", etterna_info)
            self.assertEqual(etterna_info["normChecks"], {"arcade": "daydayrev", "ddrmax2": "daydayrev", "etterna": "daymania", "proto": "custom"}, etterna_info)
            self.assertEqual(etterna_info["c"], 750, etterna_info)
            self.assertEqual(etterna_info["judge"], 6, etterna_info)
            self.assertTrue(etterna_info["hud"], etterna_info)
            self.assertEqual(etterna_info["cover"], 15, etterna_info)
            self.assertEqual(etterna_info["coverType"], "sudden", etterna_info)
            self.assertEqual(etterna_info["mini"], 85, etterna_info)
            self.assertTrue(etterna_info["hist"], etterna_info)
            self.assertEqual(etterna_info["histTotal"], 24, etterna_info)
            self.assertEqual(etterna_info["histBins"], 15, etterna_info)
            self.assertGreater(etterna_info["resNz"], 50, etterna_info)
            self.assertEqual(etterna_info["spdTxt"], "C750", etterna_info)
            self.assertEqual(etterna_info["judgeTxt"], "J6", etterna_info)
            shot_ett = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass77_steps_etterna.png").write_bytes(base64.b64decode(shot_ett["value"]))
            c.page_js("stepPlay(false); setStage(false); showWin('stp', false);")

            # 2. M.U.G.E.N. Dual-Audience: Stage Studio, Presets, Fight Director, Live Preview drag/tap, Stage Architect
            c.page_js("mugenStudioOpen();")
            c.wait_until(
                lambda: c.eval_js("return !!document.querySelector('#mgs_presets') && !!document.querySelector('#mgs_director') && !!document.querySelector('#mgs_arch') && !!document.querySelector('#mgs_layers');"),
                timeout=6.0,
                desc="Pass 77 MUGEN Studio sections mounted",
            )
            c.page_js("[...document.querySelectorAll('#mgs_demos button')].find(b => b.textContent.includes('Neon Rooftop'))?.click();")
            c.wait_until(
                lambda: c.page_js("return !!mgb.on && !!mgb.lib?.state()?.stage?.ok && !!mgb.lib?.charState()?.[0]?.ok && !!mgb.lib?.charState()?.[1]?.ok && document.querySelectorAll('#mgs_layers tbody tr').length > 0;"),
                timeout=12.0,
                desc="Neon Rooftop stage + fighters + layers ready",
            )

            # Click Arcade VS preset, then Fight Director CLASH + SWAP + SHUFFLE, then return to Neon Rooftop
            c.page_js("document.querySelector('#mgs_presets button[data-preset=\"arcade_vs\"]')?.click();")
            c.wait_until(lambda: c.page_js("return mgb.scenePreset === 'arcade_vs' && mgb.frame === 'center';"), timeout=4.0, desc="arcade_vs preset applied")
            dir_res = c.page_js("""
                const x0Before = mgb.cast[0].x, x1Before = mgb.cast[1].x;
                const f0Before = mgb.cast[0].flip, f1Before = mgb.cast[1].flip;
                document.querySelector('#mgs_dir_clash').click();
                const clashActs = mgb.lib.charState().map(s => s?.actNo);
                document.querySelector('#mgs_dir_swap').click();
                const x0After = mgb.cast[0].x, x1After = mgb.cast[1].x;
                const f0After = mgb.cast[0].flip, f1After = mgb.cast[1].flip;
                document.querySelector('#mgs_dir_swap').click();
                document.querySelector('#mgs_dir_flash').click();
                const flashOn = document.querySelector('#mgs_prev').classList.contains('mgs_superflash');
                return { x0Before, x1Before, f0Before, f1Before, x0After, x1After, f0After, f1After, clashActs, flashOn };
            """)
            self.assertNotEqual(dir_res["clashActs"], [0, 0], dir_res)
            self.assertEqual(dir_res["x0After"], dir_res["x1Before"], dir_res)
            self.assertEqual(dir_res["x1After"], dir_res["x0Before"], dir_res)
            self.assertEqual(dir_res["f0After"], (not dir_res["f0Before"]), dir_res)
            self.assertEqual(dir_res["f1After"], (not dir_res["f1Before"]), dir_res)
            self.assertTrue(dir_res["flashOn"], dir_res)

            prev_stage = c.page_js("return mgb.demoId || mgb.name;")
            c.page_js("document.querySelector('#mgs_dir_shuf').click();")
            c.wait_until(lambda: c.page_js(f"return (mgb.demoId || mgb.name) !== {json.dumps(prev_stage)} && !!mgb.lib?.state()?.stage?.ok;"), timeout=8.0, desc="SHUFFLE MATCH switched stage")
            c.page_js("[...document.querySelectorAll('#mgs_demos button')].find(b => b.textContent.includes('Neon Rooftop'))?.click();")
            c.wait_until(lambda: c.page_js("return mgb.demoId === 'neon_rooftop' && !!mgb.lib?.state()?.stage?.ok;"), timeout=8.0, desc="restored Neon Rooftop")
            c.page_js("document.querySelector('#mgs_presets button[data-preset=\"arcade_vs\"]')?.click();")
            c.wait_until(lambda: c.page_js("return mgb.scenePreset === 'arcade_vs';"), timeout=4.0, desc="arcade_vs restored")

            # Live Preview pointer drag -> pans camX; tap left half -> P1 reaction
            pv_res = c.page_js("""
                const pv = document.querySelector('#mgs_prev'), r = pv.getBoundingClientRect();
                const sx = Math.round(r.left + r.width * 0.25), sy = Math.round(r.top + r.height * 0.5);
                pv.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'mouse', button: 0, pointerId: 1, clientX: sx, clientY: sy, bubbles: true }));
                pv.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse', button: 0, pointerId: 1, clientX: sx + 80, clientY: sy, bubbles: true }));
                pv.dispatchEvent(new PointerEvent('pointerup', { pointerType: 'mouse', button: 0, pointerId: 1, clientX: sx + 80, clientY: sy, bubbles: true }));
                const dragCamX = mgb.camX;
                mgb.lib.triggerChar(0, 'idle');
                pv.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'mouse', button: 0, pointerId: 2, clientX: sx, clientY: sy, bubbles: true }));
                pv.dispatchEvent(new PointerEvent('pointerup', { pointerType: 'mouse', button: 0, pointerId: 2, clientX: sx, clientY: sy, bubbles: true }));
                const tapAct = mgb.lib.charState()[0]?.actNo;
                mugenTick(performance.now() + 80);
                return { dragCamX, tapAct };
            """)
            self.assertIsNotNone(pv_res["dragCamX"], pv_res)
            self.assertNotEqual(pv_res["dragCamX"], 0, pv_res)
            self.assertNotEqual(pv_res["tapAct"], 0, pv_res)
            shot_studio = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass77_mugen_studio.png").write_bytes(base64.b64decode(shot_studio["value"]))

            # Stage Architect controls: switch to Architect Lab tab, Pause, +1f tick, layer vis/solo, def snippet, preset guides ON
            c.page_js("document.querySelector('#mgs_tabs button[data-tab=\"architect\"]')?.click();")
            arch_res = c.page_js("""
                document.querySelector('#mgs_pause').click();
                const paused1 = !!mgb.lib.MG.paused;
                const tPaused = mgb.lib.state().tick;
                mugenTick(performance.now() + 100);
                const tStillPaused = mgb.lib.state().tick;
                document.querySelector('#mgs_stepf').click();
                const tStepped = mgb.lib.state().tick;

                document.querySelector('#mgs_layers button[data-lact="vis"][data-li="0"]').click();
                const hidden0 = mgb.lib.layers()[0].hidden;
                document.querySelector('#mgs_layers button[data-lact="solo"][data-li="1"]').click();
                const solo1 = mgb.lib.layers()[1].solo;
                document.querySelector('#mgs_all_layers').click();
                const allResetOk = !mgb.lib.layers()[0].hidden && mgb.lib.MG.soloIdx === -1;

                const defTxt = document.querySelector('#mgs_def').textContent || '';
                document.querySelector('#mgs_presets button[data-preset="architect"]').click();
                return { paused1, tPaused, tStillPaused, tStepped, hidden0, solo1, allResetOk, defTxt };
            """)
            self.assertTrue(arch_res["paused1"], arch_res)
            self.assertEqual(arch_res["tStillPaused"], arch_res["tPaused"], arch_res)
            self.assertEqual(arch_res["tStepped"], arch_res["tPaused"] + 1, arch_res)
            self.assertTrue(arch_res["hidden0"], arch_res)
            self.assertTrue(arch_res["solo1"], arch_res)
            self.assertTrue(arch_res["allResetOk"], arch_res)
            self.assertIn("[Camera]", arch_res["defTxt"], arch_res)
            self.assertIn("[StageInfo]", arch_res["defTxt"], arch_res)
            c.wait_until(lambda: c.page_js("return mgb.scenePreset === 'architect' && !!mgb.lib?.MG?.guides?.on;"), timeout=4.0, desc="Stage Architect preset guides enabled")

            # Close modal to verify full-viewport crisp guides + grounding + capture screenshot
            guides_check = c.page_js("""
                document.querySelector('#cl').click();
                setFill(true);
                mgb.at = -1e9;
                mugenTick(performance.now() + 60);
                const gnd = mgb.lib.ground(innerWidth, innerHeight);
                const cs = mgb.lib.charState();
                return {
                  guidesOn: !!mgb.lib.MG.guides.on,
                  smooth: mgb.lib.MG.blit?.smooth ?? -1,
                  floorY: gnd.floorY,
                  footYs: cs.map(s => s?.lastRect?.footY)
                };
            """)
            self.assertTrue(guides_check["guidesOn"], guides_check)
            self.assertEqual(guides_check["smooth"], 0, guides_check)
            for fy in guides_check["footYs"]:
                self.assertIsNotNone(fy, guides_check)
                self.assertLessEqual(abs(fy - guides_check["floorY"]), 1.5, guides_check)
            shot_guides = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass77_mugen_guides.png").write_bytes(base64.b64decode(shot_guides["value"]))

            # Daycast light theme contrast check inside Studio + mobile 390x844 overflow check
            c.page_js("applyTheme('daycast'); mugenStudioOpen();")
            daycast_ok = c.wait_until(
                lambda: c.page_js("""
                    const w = document.getElementById('mgs_wrap'), card = document.querySelector('#mgs_wrap .mgs_card'), pre = document.getElementById('mgs_def');
                    if (!w || !card || !pre) return null;
                    const csC = getComputedStyle(card), csP = getComputedStyle(pre);
                    return {
                      theme: document.body.dataset.theme,
                      cardBg: csC.backgroundColor, cardFg: csC.color,
                      preBg: csP.backgroundColor, preFg: csP.color,
                      sw: w.scrollWidth, cw: w.clientWidth
                    };
                """),
                timeout=6.0,
                desc="Pass 77 MUGEN Studio Daycast contrast check",
            )
            self.assertEqual(daycast_ok["theme"], "daycast", daycast_ok)
            self.assertNotEqual(daycast_ok["cardBg"], daycast_ok["cardFg"], daycast_ok)
            self.assertNotEqual(daycast_ok["preBg"], daycast_ok["preFg"], daycast_ok)
            self.assertLessEqual(daycast_ok["sw"], daycast_ok["cw"] + 2, daycast_ok)

            c.cmd("WebDriver:SetWindowRect", {"width": 390, "height": 844})
            c.wait_until(lambda: c.eval_js("return innerWidth === 390 && innerHeight === 844;"), timeout=5.0, desc="resize 390x844")
            mob_ok = c.page_js("""
                const iw = innerWidth, docSw = document.documentElement.scrollWidth;
                const rights = {};
                for (const sel of ['#setup .dlg', '#mgs_wrap', '#mgs_arch', '#mgs_wrap .mgs_tbl', '#mgs_def']) {
                  const el = document.querySelector(sel);
                  rights[sel] = el ? Math.round(el.getBoundingClientRect().right) : 9999;
                }
                return { iw, docSw, rights };
            """)
            self.assertLessEqual(mob_ok["docSw"], mob_ok["iw"] + 1, mob_ok)
            for k, r in mob_ok["rights"].items():
                self.assertLessEqual(r, mob_ok["iw"] + 1, (k, mob_ok))

            self.assertEqual(c.eval_js("return window.__bbErrors || [];"), [])
        finally:
            try:
                c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 800})
                c.page_js("""
                    window.__p77Clean = false;
                    (async () => {
                      if (typeof menuClose === 'function') menuClose();
                      if (typeof resetBonusCleanup === 'function') resetBonusCleanup(null);
                      if (typeof closeSetupModal === 'function') closeSetupModal();
                      if (typeof stepPlay === 'function') stepPlay(false);
                      if (typeof setStage === 'function') setStage(false);
                      if (typeof showWin === 'function') showWin('stp', false);
                      if (typeof stepApplyProfile === 'function') stepApplyProfile('custom', true);
                      if (typeof setFill === 'function' && fill) setFill(false);
                      if (typeof setWall === 'function' && wall) setWall(false);
                      if (typeof mugenSetCrt === 'function') mugenSetCrt(false, true);
                      if (typeof bgUse === 'function') await bgUse('milk');
                      if (typeof mugenUse === 'function') await mugenUse('');
                      if (typeof applyTheme === 'function') applyTheme('steel');
                      if (typeof MUGEN_DEFAULT_CAST !== 'undefined') mgb.cast = MUGEN_DEFAULT_CAST.map(s => ({ ...s }));
                      mgb.frame = 'center'; mgb.voff = 0; mgb.sway = 'normal'; mgb.camX = null; mgb.camY = 0; mgb.scenePreset = '';
                      for (const k of [
                        'ra_stpprof','ra_stpcol','ra_stphud','ra_stpcov','ra_stpcovt','ra_stpmini','ra_stphist',
                        'ra_stpdown','ra_stpc','ra_stpj','ra_stpmsd','ra_stpfeet','ra_stpskin','ra_stplv',
                        'ra_mgcrt','ra_mgcast','ra_mgchars','ra_mgsfx','ra_mgmotif','ra_mgmotiflist','ra_mgmotifname',
                        'ra_mgframe','ra_mgvoff','ra_mgsway','ra_mgbright','ra_mgstage','ra_bg'
                      ]) localStorage.removeItem(k);
                    })().finally(() => { window.__p77Clean = true; });
                """)
                c.wait_until(lambda: c.eval_js("return window.__p77Clean;"), timeout=6.0, desc="Pass 77 cleanup")
            except Exception:
                pass



    def test_pass78_modern_studio_portraits_motifs_and_real_assets_e2e(self):
        c = self.client
        shot_raw = os.environ.get("DAYAMP_SHOT_DIR", "").strip()
        scratch_dir = pathlib.Path(shot_raw) if shot_raw else None

        def save_shot(name):
            raw = base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"])
            pathlib.Path(f"/tmp/{name}").write_bytes(raw)
            if scratch_dir is not None:
                scratch_dir.mkdir(parents=True, exist_ok=True)
                (scratch_dir / name).write_bytes(raw)

        def upload_zip_parts(zip_path):
            data = pathlib.Path(zip_path).read_bytes()
            c.page_js("window.__p78ZipParts = [];")
            chunk_sz = 1500000
            for off in range(0, len(data), chunk_sz):
                b64 = base64.b64encode(data[off:off + chunk_sz]).decode("ascii")
                c.eval_js("const s = atob(arguments[0]), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); window.__p78ZipParts.push(a);", [b64])
            return len(data)

        c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 800})
        c.navigate("about:blank")
        c.navigate(f"http://127.0.0.1:{self.srv_port}/")
        c.wait_until(
            lambda: c.eval_js("return typeof mugenStudioOpen === 'function' && typeof mugenImportDropFiles === 'function' && !!document.querySelector('#main');"),
            timeout=15.0,
            desc="Pass 78 desktop boot",
        )
        c.page_js("""
            window.__bbErrors = [];
            window.addEventListener('error', e => window.__bbErrors.push(e.message));
            window.addEventListener('unhandledrejection', e => window.__bbErrors.push(String(e.reason)));
            if (typeof closeSetupModal === 'function') closeSetupModal();
        """)
        kv_stages, kv_chars, kv_motifs = [], [], []
        try:
            # 1. Modern 4-tab Studio, .mgs_mon_bezel, portraits, swatches, hitboxes, Fight HUD styles, Daycast & 390x844 mobile
            c.page_js("mugenStudioOpen();")
            c.wait_until(
                lambda: c.page_js("return !!document.querySelector('.mgs_mon_bezel') && !!document.querySelector('#mgs_tabs') && !!document.querySelector('#mgs_vs_bar') && !!document.querySelector('#mgs_drop');"),
                timeout=6.0,
                desc="Pass 78 modernized Studio mounted",
            )
            c.page_js("[...document.querySelectorAll('#mgs_demos button')].find(b => b.textContent.includes('Neon Rooftop'))?.click();")
            c.wait_until(
                lambda: c.page_js("return !!mgb.on && !!mgb.lib?.state()?.stage?.ok && !!mgb.lib?.charState()?.[0]?.ok && !!mgb.lib?.charState()?.[1]?.ok && !document.querySelector('#mgs_vs_p0')?.hidden;"),
                timeout=12.0,
                desc="Neon Rooftop + demo portraits ready",
            )
            c.page_js("window.__p78MotOk = false; mugenSetMotifStyle('cyber', true).then(() => { mugenTick(performance.now() + 80); window.__p78MotOk = true; });")
            c.wait_until(lambda: c.eval_js("return window.__p78MotOk;"), timeout=5.0, desc="Cyber HUD rendered")
            stage_tab_ok = c.page_js("""
                const bezel = document.querySelector('.mgs_mon_bezel');
                const pill = document.querySelector('#mgs_stage_pill')?.textContent || '';
                const tickv = document.querySelector('#mgs_tickv')?.textContent || '';
                const vs0 = document.querySelector('#mgs_vs_p0')?.src || '';
                const vs1 = document.querySelector('#mgs_vs_p1')?.src || '';
                const tabs = [...document.querySelectorAll('#mgs_tabs button[data-tab]')].map(b => b.dataset.tab);
                const hiddenPanels = [...document.querySelectorAll('#mgs_wrap .mgs_panel')].filter(p => !p.hidden).map(p => p.dataset.panel);
                return { bezelH: bezel ? Math.round(bezel.getBoundingClientRect().height) : 0, pill, tickv, vs0, vs1, tabs, hiddenPanels, smooth: mgb.lib.MG.blit?.smooth ?? -1 };
            """)
            self.assertGreater(stage_tab_ok["bezelH"], 14, stage_tab_ok)
            self.assertIn("Neon Rooftop", stage_tab_ok["pill"], stage_tab_ok)
            self.assertTrue(stage_tab_ok["tickv"].startswith("T"), stage_tab_ok)
            self.assertTrue(stage_tab_ok["vs0"].startswith("data:image/png"), stage_tab_ok)
            self.assertTrue(stage_tab_ok["vs1"].startswith("data:image/png"), stage_tab_ok)
            self.assertEqual(stage_tab_ok["tabs"], ["stage", "fighters", "camera", "architect"], stage_tab_ok)
            self.assertEqual(stage_tab_ok["hiddenPanels"], ["stage"], stage_tab_ok)
            self.assertEqual(stage_tab_ok["smooth"], 0, stage_tab_ok)
            save_shot("pass78_mugen_studio_modern.png")

            # Test Fight HUD styles (cps2, cyber, broadcast, off) maintain MG.blit.smooth === 0
            c.page_js("""
                window.__p78HudStyles = null;
                (async () => {
                  const res = {};
                  for (const st of ['cps2', 'cyber', 'broadcast', 'off']) {
                    await mugenSetMotifStyle(st, true);
                    mgb.at = -1e9; mgb.lib.MG.blit = null;
                    mugenTick(performance.now() + 80);
                    res[st] = { style: mgb.lib.getMotifState().style, smooth: mgb.lib.MG.blit?.smooth ?? -1 };
                  }
                  window.__p78HudStyles = res;
                })();
            """)
            hud_res = c.wait_until(lambda: c.eval_js("return window.__p78HudStyles;"), timeout=6.0, desc="Fight HUD styles checked")
            for st in ("cps2", "cyber", "broadcast", "off"):
                self.assertEqual(hud_res[st], {"style": st, "smooth": 0}, hud_res)

            # Switch to Fighters tab: portraits, swatch palette click, hitboxes + SFX toggles
            fight_res = c.page_js("""
                document.querySelector('#mgs_tabs button[data-tab="fighters"]').click();
                const p0 = document.querySelector('#mgs_c0_port')?.src || '';
                const p1 = document.querySelector('#mgs_c1_port')?.src || '';
                const sw1 = document.querySelector('#mgs_c0_swatches button[data-sw="1"]');
                sw1?.click();
                const palAfter = mgb.cast[0].pal;
                document.querySelector('#mgs_hitboxes').click();
                const hbOn = !!mgb.lib.MG.guides.hitboxes;
                mgb.lib.triggerChar(0, 'attack');
                mgb.at = -1e9; mugenTick(performance.now() + 80);
                document.querySelector('#mgs_sfx').click();
                const sfxOff = mgb.sfx;
                document.querySelector('#mgs_sfx').click();
                const activePanel = [...document.querySelectorAll('#mgs_wrap .mgs_panel')].find(p => !p.hidden)?.dataset.panel;
                return { p0, p1, palAfter, hbOn, sfxOff, activePanel, hasSw: !!sw1 };
            """)
            self.assertEqual(fight_res["activePanel"], "fighters", fight_res)
            self.assertTrue(fight_res["p0"].startswith("data:image/png"), fight_res)
            self.assertTrue(fight_res["p1"].startswith("data:image/png"), fight_res)
            self.assertTrue(fight_res["hasSw"] and fight_res["palAfter"] == 1, fight_res)
            self.assertTrue(fight_res["hbOn"], fight_res)
            self.assertFalse(fight_res["sfxOff"], fight_res)
            save_shot("pass78_mugen_studio_fighters.png")
            c.page_js("document.querySelector('#mgs_hitboxes').click();")

            # Architect preset auto-switches tab + data-guide="hitboxes" present
            c.page_js("document.querySelector('#mgs_tabs button[data-tab=\"stage\"]').click();")
            c.page_js("document.querySelector('#mgs_presets button[data-preset=\"architect\"]').click();")
            c.wait_until(
                lambda: c.page_js("return mgb.studioTab === 'architect' && !!document.querySelector('#mgs_guide_opts button[data-guide=\"hitboxes\"]');"),
                timeout=4.0,
                desc="architect preset auto-activated Architect Lab",
            )

            # Daycast contrast check + capture screenshot
            c.page_js("applyTheme('daycast'); document.querySelector('#mgs_tabs button[data-tab=\"stage\"]').click();")
            dc_res = c.page_js("""
                const w = document.getElementById('mgs_wrap'), card = document.querySelector('#mgs_wrap .mgs_card'),
                      bezel = document.querySelector('.mgs_mon_bezel'), pre = document.getElementById('mgs_def');
                const csC = getComputedStyle(card), csB = getComputedStyle(bezel), csP = getComputedStyle(pre);
                return {
                  theme: document.body.dataset.theme,
                  cardBg: csC.backgroundColor, cardFg: csC.color,
                  bezelBg: csB.backgroundColor, bezelFg: csB.color,
                  preBg: csP.backgroundColor, preFg: csP.color
                };
            """)
            self.assertEqual(dc_res["theme"], "daycast", dc_res)
            self.assertNotEqual(dc_res["cardBg"], dc_res["cardFg"], dc_res)
            self.assertNotEqual(dc_res["bezelBg"], dc_res["bezelFg"], dc_res)
            self.assertNotEqual(dc_res["preBg"], dc_res["preFg"], dc_res)
            save_shot("pass78_mugen_studio_daycast.png")
            c.page_js("applyTheme('steel');")

            # Mobile 390x844 overflow check across ALL tabs (Stage & Match, Fighters, Camera & Look, Architect Lab)
            c.cmd("WebDriver:SetWindowRect", {"width": 390, "height": 844})
            c.wait_until(lambda: c.eval_js("return innerWidth === 390 && innerHeight === 844 && document.body.classList.contains('phone');"), timeout=5.0, desc="Pass 78 resize 390x844")
            for tab in ("stage", "fighters", "camera", "architect"):
                mob_t = c.page_js(f"""
                    document.querySelector('#mgs_tabs button[data-tab="{tab}"]')?.click();
                    const iw = innerWidth, docSw = document.documentElement.scrollWidth;
                    const dlgR = Math.round(document.querySelector('#setup .dlg').getBoundingClientRect().right);
                    const wrapR = Math.round(document.querySelector('#mgs_wrap').getBoundingClientRect().right);
                    const panEl = document.querySelector('#mgs_wrap .mgs_panel[data-panel="{tab}"]');
                    const panR = panEl ? Math.round(panEl.getBoundingClientRect().right) : 9999;
                    return {{ tab: "{tab}", iw, docSw, dlgR, wrapR, panR }};
                """)
                self.assertLessEqual(mob_t["docSw"], mob_t["iw"] + 1, mob_t)
                self.assertLessEqual(mob_t["dlgR"], mob_t["iw"] + 1, mob_t)
                self.assertLessEqual(mob_t["wrapR"], mob_t["iw"] + 1, mob_t)
                self.assertLessEqual(mob_t["panR"], mob_t["iw"] + 1, mob_t)

            c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 800})
            c.wait_until(lambda: c.eval_js("return innerWidth === 1280 && innerHeight === 800 && !document.body.classList.contains('phone');"), timeout=5.0, desc="Pass 78 restore 1280x800")

            # 2. Real Downloaded M.U.G.E.N. Asset Stress Test (skips cleanly if external zips absent)
            zips_root = _mugen_assets_root("zips")
            if zips_root is not None:
                c.page_js("document.querySelector('#cl')?.click();")

                # (a) mountainside_temple_kfm.zip + kfm.zip + sf3_ryu.zip + CPS2 Fight HUD
                for zp, call_js in [
                    (zips_root / "stages/mountainside_temple_kfm.zip", "await mugenImportDropFiles([window.__p78CurFile], 0);"),
                    (zips_root / "chars/kfm.zip", "const r0 = await mugenCharAddZip(window.__p78CurFile, 0); if (r0?.name) window.__p78KChars.push(r0.name);"),
                    (zips_root / "chars/sf3_ryu.zip", "const r1 = await mugenCharAddZip(window.__p78CurFile, 1); if (r1?.name) window.__p78KChars.push(r1.name);"),
                ]:
                    self.assertTrue(zp.exists(), f"missing asset {zp}")
                    upload_zip_parts(zp)
                    c.page_js(f"""
                        window.__p78KChars = window.__p78KChars || [];
                        window.__p78StepRes = null;
                        window.__p78CurFile = new File(window.__p78ZipParts, {json.dumps(zp.name)}, {{ type: 'application/zip' }});
                        (async () => {{ {call_js} window.__p78StepRes = {{ ok: true, st: mgb.name }}; }})().catch(e => {{ window.__p78StepRes = {{ err: String(e) }}; }});
                    """)
                    sr = c.wait_until(lambda: c.eval_js("return window.__p78StepRes;"), timeout=30.0, desc=f"load {zp.name}")
                    self.assertNotIn("err", sr, sr)

                a_check = c.page_js("""
                    window.__p78ACheck = null;
                    (async () => {
                      await mugenSetMotifStyle('cps2', true);
                      mgb.frame = 'center'; mgb.voff = 0; mgb.camX = null; mgb.camY = 0;
                      mgb.lib.setGuides({ on: false, hitboxes: false });
                      mugenApplyPrefs();
                      mgb.lib.triggerChar(0, 'taunt'); mgb.lib.triggerChar(1, 'taunt');
                      setFill(true); mgb.at = -1e9; mgb.lib.MG.blit = null;
                      mugenTick(performance.now() + 80);
                      const st = mgb.lib.state(), gnd = mgb.lib.ground(innerWidth, innerHeight), cs = mgb.lib.charState();
                      const p0 = mgb.lib.charPortrait(0, { size: 'small' }), p1 = mgb.lib.charPortrait(1, { size: 'small' });
                      window.__p78ACheck = {
                        stOk: !!st?.stage?.ok, smooth: mgb.lib.MG.blit?.smooth ?? -1,
                        floorY: gnd?.floorY, cs, p0: p0?.dataUrl || '', p1: p1?.dataUrl || '',
                        stages: [...mgb.list], chars: [...mgb.charList]
                      };
                    })().catch(e => { window.__p78ACheck = { err: String(e) }; });
                """)
                ar = c.wait_until(lambda: c.eval_js("return window.__p78ACheck;"), timeout=15.0, desc="real KFM vs Ryu verify")
                self.assertNotIn("err", ar, ar)
                self.assertTrue(ar["stOk"], ar)
                self.assertEqual(ar["smooth"], 0, ar)
                self.assertTrue(ar["cs"][0]["ok"] and ar["cs"][1]["ok"], ar)
                self.assertGreater(ar["cs"][0]["sndCount"], 0, ar)
                self.assertTrue(ar["cs"][0]["hasHitboxes"], ar)
                self.assertTrue(ar["p0"].startswith("data:image/png") and ar["p1"].startswith("data:image/png"), ar)
                for s in ar["cs"]:
                    self.assertLessEqual(abs(s["lastRect"]["footY"] - ar["floorY"]), 1.5, ar)
                save_shot("pass78_real_kfm_temple.png")

                # (b) training_room_720.zip (1280x720) + kfm (320x240) + kfm720 (1280x720) + hitboxes
                for zp, call_js in [
                    (zips_root / "stages/training_room_720.zip", "await mugenAddZip(window.__p78CurFile, false);"),
                    (zips_root / "chars/kfm720.zip", "await mugenCharAddZip(window.__p78CurFile, 1);"),
                ]:
                    self.assertTrue(zp.exists(), f"missing asset {zp}")
                    upload_zip_parts(zp)
                    c.page_js(f"""
                        window.__p78StepRes = null;
                        window.__p78CurFile = new File(window.__p78ZipParts, {json.dumps(zp.name)}, {{ type: 'application/zip' }});
                        (async () => {{ {call_js} window.__p78StepRes = {{ ok: true }}; }})().catch(e => {{ window.__p78StepRes = {{ err: String(e) }}; }});
                    """)
                    sr = c.wait_until(lambda: c.eval_js("return window.__p78StepRes;"), timeout=30.0, desc=f"load {zp.name}")
                    self.assertNotIn("err", sr, sr)

                b_check = c.page_js("""
                    window.__p78BCheck = null;
                    (async () => {
                      await mugenSetMotifStyle('off', true);
                      mgb.lib.setGuides({ on: false, hitboxes: true });
                      mgb.lib.setCharSlot(1, { palIdx: 1 });
                      mgb.lib.triggerChar(0, 'attack'); mgb.lib.triggerChar(1, 'attack');
                      for (let step = 0; step < 20; step++) {
                        if (mgb.lib.charState()[0]?.clsn1Count > 0) break;
                        mgb.lib.stepFrame(1);
                      }
                      mgb.at = -1e9; mgb.lib.MG.blit = null;
                      mugenTick(performance.now() + 80);
                      const st = mgb.lib.state(), gnd = mgb.lib.ground(innerWidth, innerHeight), cs = mgb.lib.charState();
                      window.__p78BCheck = {
                        stW: st?.stage?.W, stH: st?.stage?.H, smooth: mgb.lib.MG.blit?.smooth ?? -1,
                        floorY: gnd?.floorY, cs, palAfter: cs[1]?.palIdx
                      };
                    })().catch(e => { window.__p78BCheck = { err: String(e) }; });
                """)
                br = c.wait_until(lambda: c.eval_js("return window.__p78BCheck;"), timeout=15.0, desc="real 720p cross-res verify")
                self.assertNotIn("err", br, br)
                self.assertEqual((br["stW"], br["stH"]), (1280, 720), br)
                self.assertEqual(br["smooth"], 0, br)
                self.assertEqual(br["palAfter"], 1, br)
                h0, h1 = br["cs"][0]["lastRect"]["h"], br["cs"][1]["lastRect"]["h"]
                self.assertLess(abs(h0 - h1), max(h0, h1) * 0.45, br)
                self.assertGreater(br["cs"][1]["lastRect"]["footX"] - br["cs"][0]["lastRect"]["footX"], 300, br)
                for s in br["cs"]:
                    self.assertLessEqual(abs(s["lastRect"]["footY"] - br["floorY"]), 1.5, br)
                save_shot("pass78_real_kfm720_hitboxes.png")

                # (c) Smoke-test zenan_bridge, kung_fu_girl, ikemen1_fight_motif, broken98_lifebar_skin + real Studio view
                for zp, call_js in [
                    (zips_root / "stages/zenan_bridge.zip", "await mugenAddZip(window.__p78CurFile, false);"),
                    (zips_root / "chars/kung_fu_girl.zip", "await mugenCharAddZip(window.__p78CurFile, 0);"),
                    (zips_root / "skins/broken98_lifebar_skin.zip", "await mugenMotifAddZip(window.__p78CurFile);"),
                    (zips_root / "skins/ikemen1_fight_motif.zip", "await mugenMotifAddZip(window.__p78CurFile);"),
                ]:
                    self.assertTrue(zp.exists(), f"missing asset {zp}")
                    upload_zip_parts(zp)
                    c.page_js(f"""
                        window.__p78StepRes = null;
                        window.__p78CurFile = new File(window.__p78ZipParts, {json.dumps(zp.name)}, {{ type: 'application/zip' }});
                        (async () => {{ {call_js} window.__p78StepRes = {{ ok: true }}; }})().catch(e => {{ window.__p78StepRes = {{ err: String(e) }}; }});
                    """)
                    sr = c.wait_until(lambda: c.eval_js("return window.__p78StepRes;"), timeout=45.0, desc=f"smoke {zp.name}")
                    self.assertNotIn("err", sr, sr)

                c_check = c.page_js("""
                    window.__p78CCheck = null;
                    (async () => {
                      const kfgOk = !!mgb.lib.charState()[0]?.ok && mgb.lib.charState()[0]?.sprites > 0;
                      const mData = mgb.lib.getMotifState();
                      const ryuName = mgb.charList.find(n => /ryu/i.test(n));
                      const kfmName = mgb.charList.find(n => /kfm$/i.test(n) || n === 'kfm');
                      if (kfmName) mgb.cast[0].id = kfmName;
                      if (ryuName) mgb.cast[1].id = ryuName;
                      mgb.cast[0].pal = 0; mgb.cast[1].pal = 0;
                      mugenSaveCast();
                      await mugenSyncCast(true);
                      mgb.lib.setPlay({ paused: false });
                      mgb.lib.setGuides({ on: false, hitboxes: false });
                      mgb.at = -1e9; mugenTick(performance.now() + 80);
                      mgb.studioTab = 'stage';
                      mugenStudioOpen();
                      const motPrevTxt = document.querySelector('#mgs_motif_prev')?.textContent || '';
                      window.__p78CCheck = {
                        kfgOk, motifOk: !!mData?.hasData, sprCnt: mData?.data?.spriteCount || 0,
                        motPrevTxt, smooth: mgb.lib.MG.blit?.smooth ?? -1,
                        kvStages: [...mgb.list], kvChars: [...mgb.charList], kvMotifs: [...mgb.motifList]
                      };
                    })().catch(e => { window.__p78CCheck = { err: String(e) }; });
                """)
                cr = c.wait_until(lambda: c.eval_js("return window.__p78CCheck;"), timeout=15.0, desc="real Studio + imported motif check")
                self.assertNotIn("err", cr, cr)
                self.assertTrue(cr["kfgOk"] and cr["motifOk"] and cr["sprCnt"] > 0, cr)
                self.assertEqual(cr["smooth"], 0, cr)
                kv_stages, kv_chars, kv_motifs = cr["kvStages"], cr["kvChars"], cr["kvMotifs"]
                save_shot("pass78_real_studio_imported.png")
                self.assertNotIn("undefined", cr["motPrevTxt"], cr["motPrevTxt"])

            self.assertEqual(c.eval_js("return window.__bbErrors || [];"), [])
        finally:
            try:
                c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 800})
                c.page_js(f"""
                    window.__p78Clean = false;
                    (async () => {{
                      if (typeof menuClose === 'function') menuClose();
                      if (typeof resetBonusCleanup === 'function') resetBonusCleanup(null);
                      if (typeof closeSetupModal === 'function') closeSetupModal();
                      if (typeof setFill === 'function' && fill) setFill(false);
                      if (typeof setWall === 'function' && wall) setWall(false);
                      if (typeof mugenSetCrt === 'function') mugenSetCrt(false, true);
                      if (typeof mugenSetSfx === 'function') mugenSetSfx(true, true);
                      if (typeof mugenSetMotifStyle === 'function') await mugenSetMotifStyle('off', true);
                      if (typeof bgUse === 'function') await bgUse('milk');
                      if (typeof mugenUse === 'function') await mugenUse('');
                      if (typeof applyTheme === 'function') applyTheme('steel');
                      if (typeof kvDb === 'function') {{
                        for (const s of {json.dumps(kv_stages)}) await kvDb('del', 'mugen:' + s);
                        for (const ch of {json.dumps(kv_chars)}) await kvDb('del', 'mugenchar:' + ch);
                        for (const m of {json.dumps(kv_motifs)}) await kvDb('del', 'mugenmotif:' + m);
                      }}
                      mgb.list = []; mgb.charList = []; mgb.motifList = []; mgb.motifName = ''; mgb.motifData = null;
                      if (typeof MUGEN_DEFAULT_CAST !== 'undefined') mgb.cast = MUGEN_DEFAULT_CAST.map(s => ({{ ...s }}));
                      mgb.frame = 'center'; mgb.voff = 0; mgb.sway = 'normal'; mgb.camX = null; mgb.camY = 0; mgb.scenePreset = '';
                      for (const k of [
                        'ra_mgcrt','ra_mgcast','ra_mgchars','ra_mglist','ra_mgsfx','ra_mgmotif','ra_mgmotiflist','ra_mgmotifname',
                        'ra_mgframe','ra_mgvoff','ra_mgsway','ra_mgbright','ra_mgstage','ra_bg'
                      ]) localStorage.removeItem(k);
                    }})().finally(() => {{ window.__p78Clean = true; }});
                """)
                c.wait_until(lambda: c.eval_js("return window.__p78Clean;"), timeout=8.0, desc="Pass 78 cleanup")
            except Exception:
                pass



    def test_pass79_mugen_stage1_and_scrapbook_qr_polish(self):
        c = self.client
        assets_root = _mugen_assets_root()
        asset_srv = None
        asset_port = 0
        asset_thread = None
        if assets_root is not None:
            zips_root = assets_root / "zips"
            font_dir = assets_root / "sources" / "Ikemen-GO-Screenpack" / "font"
            req_assets = [
                zips_root / "stages" / "mountainside_temple_kfm.zip",
                zips_root / "chars" / "kfm.zip",
                zips_root / "chars" / "sf3_ryu.zip",
                zips_root / "chars" / "kung_fu_girl.zip",
                zips_root / "skins" / "ikemen1_fight_motif.zip",
                zips_root / "skins" / "broken98_lifebar_skin.zip",
                zips_root / "skins" / "ikemen1_system_screenpack.zip",
                font_dir / "arcade.def",
                font_dir / "arcade.sff",
                font_dir / "num72.def",
                font_dir / "num72.sff",
                font_dir / "f-4x6.fnt",
            ]
            for p in req_assets:
                self.assertTrue(p.is_file(), f"Missing external test asset: {p}")

            import http.server

            class _AssetHandler(http.server.SimpleHTTPRequestHandler):
                def __init__(self, *args, **kwargs):
                    super().__init__(*args, directory=str(assets_root), **kwargs)
                def end_headers(self):
                    self.send_header("Access-Control-Allow-Origin", "*")
                    super().end_headers()
                def log_message(self, *args):
                    pass

            asset_srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), _AssetHandler)
            asset_port = asset_srv.server_address[1]
            asset_thread = threading.Thread(target=asset_srv.serve_forever, daemon=True)
            asset_thread.start()

        c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 800})
        c.navigate(f"http://127.0.0.1:{self.srv_port}/")
        c.wait_until(
            lambda: c.eval_js("return typeof mugenStudioOpen === 'function' && typeof photoStudioOpen === 'function' && typeof enterTV === 'function' && typeof applyTheme === 'function';"),
            timeout=15.0,
            desc="Pass 79 app boot",
        )
        c.eval_js("window.__p79Errors = []; window.addEventListener('error', e => window.__p79Errors.push(e.message || String(e))); window.addEventListener('unhandledrejection', e => window.__p79Errors.push(String(e.reason)));")
        for _ in range(3):
            if not c.eval_js("return !!document.querySelector('#setup')?.classList.contains('show');"):
                break
            c.eval_js("document.querySelector('#cl')?.click();")
        main_handle = c.cmd("WebDriver:GetWindowHandle")["value"]
        photo_handle = None
        kv_stages, kv_chars, kv_motifs = [], [], []
        try:
            # 1. M.U.G.E.N. Stage 1 Completion: fightfx sparks, FNT v1 & FNT v2, and 9000,1 VS splash on real assets
            if asset_srv is not None:
                asset_base = f"http://127.0.0.1:{asset_port}"
                c.page_js(f"""
                    window.__p79MugenRes = null;
                    window.__p79MugenErr = null;
                    (async () => {{
                      const base = {json.dumps(asset_base)};
                      const fetchBlob = async rel => {{
                        const r = await fetch(base + '/' + rel);
                        if (!r.ok) throw new Error('HTTP ' + r.status + ' for ' + rel);
                        return r.blob();
                  }};
                  const fetchFile = async (rel, mime) => {{
                    const b = await fetchBlob(rel);
                    return new File([b], rel.split('/').pop(), {{ type: mime || 'application/zip' }});
                  }};
                  const fetchU8 = async rel => new Uint8Array(await (await fetchBlob(rel)).arrayBuffer());
                  const fetchLatin1 = async rel => new TextDecoder('latin1').decode(await fetchU8(rel));

                  const stOk = await mugenAddZip(await fetchFile('zips/stages/mountainside_temple_kfm.zip'), false);
                  if (!stOk || !mgb.name) throw new Error('Failed importing mountainside_temple_kfm.zip');
                  const stageName = mgb.name;
                  const c1 = await mugenCharAddZip(await fetchFile('zips/chars/kfm.zip'), 0);
                  const c2 = await mugenCharAddZip(await fetchFile('zips/chars/sf3_ryu.zip'), 1);
                  const c3 = await mugenCharAddZip(await fetchFile('zips/chars/kung_fu_girl.zip'), 1);
                  if (!c1?.name || !c2?.name || !c3?.name) throw new Error('Failed importing real character zips');
                  const mIke = await mugenMotifAddZip(await fetchFile('zips/skins/ikemen1_fight_motif.zip'));
                  const mB98 = await mugenMotifAddZip(await fetchFile('zips/skins/broken98_lifebar_skin.zip'));
                  const mSys = await mugenMotifAddZip(await fetchFile('zips/skins/ikemen1_system_screenpack.zip'));
                  if (!mIke?.name || !mB98?.name || !mSys?.name) throw new Error('Failed importing real motif zips');

                  const f1 = await DayMugen.decodeFntV1(await fetchU8('sources/Ikemen-GO-Screenpack/font/f-4x6.fnt'), []);
                  const f2Pal = await DayMugen.decodeFntV2(
                    await fetchLatin1('sources/Ikemen-GO-Screenpack/font/arcade.def'),
                    await fetchU8('sources/Ikemen-GO-Screenpack/font/arcade.sff'),
                    []
                  );
                  const f2Spr = await DayMugen.decodeFntV2(
                    await fetchLatin1('sources/Ikemen-GO-Screenpack/font/num72.def'),
                    await fetchU8('sources/Ikemen-GO-Screenpack/font/num72.sff'),
                    []
                  );

                  setWall(true);
                  await mugenUse(stageName);
                  await mugenUseMotif(mIke.name, {{ quiet: true }});
                  mgb.cast[0] = Object.assign({{}}, mgb.cast[0] || {{}}, {{ id: c1.name, enabled: true, mode: 'auto', x: -72, flip: false }});
                  mgb.cast[1] = Object.assign({{}}, mgb.cast[1] || {{}}, {{ id: c2.name, enabled: true, mode: 'auto', x: 72, flip: true }});
                  mugenSaveCast();
                  await mugenSyncCast(true);
                  await mugenApplyScenePreset('arcade_vs');
                  await mugenUseMotif(mIke.name, {{ quiet: true }});
                  mugenReact('clash', {{ force: true }});
                  DayMugen.triggerVsSplash({{ force: true, p1Name: 'KFM', p2Name: 'Ryu', stageName: 'Temple', now: performance.now() }});
                  DayMugen.paint(document.querySelector('#mgcv').getContext('2d'), innerWidth, innerHeight, performance.now(), {{ bass: 0.85, playing: true }});

                  window.__p79MugenRes = {{
                    stageName,
                    chars: [c1.name, c2.name, c3.name],
                    motifs: [mIke.name, mB98.name, mSys.name],
                    v1Ok: !!(f1 && f1.ok && f1.glyphCount >= 60),
                    v2PalOk: !!(f2Pal && f2Pal.ok && f2Pal.bankType === 'palette' && f2Pal.glyphCount >= 30),
                    v2SprOk: !!(f2Spr && f2Spr.ok && f2Spr.bankType === 'sprite' && f2Spr.glyphCount >= 10),
                    vsActive: !!DayMugen.vsSplashState().active,
                    hasFightFx: !!DayMugen.sparkState().hasFightFx,
                    fxCount: DayMugen.getMotifState().data?.fightFxCount || 0,
                    sparks: DayMugen.sparkState().activeCount,
                    smooth: DayMugen.MG.blit.smooth,
                    banner: DayMugen.bannerState()?.text || '',
                  }};
                }})().catch(e => {{ window.__p79MugenErr = String(e && e.stack || e); }});
                """)
                m_res = c.wait_until(
                    lambda: c.eval_js("if (window.__p79MugenErr) throw new Error(window.__p79MugenErr); return window.__p79MugenRes;"),
                    timeout=35.0,
                    desc="Pass 79 real MUGEN stage/chars/motifs/fonts/VS splash load",
                )
                kv_stages.append(m_res["stageName"])
                kv_chars.extend([x for x in m_res["chars"] if x])
                kv_motifs.extend([x for x in m_res["motifs"] if x])
                self.assertTrue(all(m_res["chars"]), m_res)
                self.assertTrue(all(m_res["motifs"]), m_res)
                self.assertTrue(m_res["v1Ok"], m_res)
                self.assertTrue(m_res["v2PalOk"], m_res)
                self.assertTrue(m_res["v2SprOk"], m_res)
                self.assertTrue(m_res["vsActive"], m_res)
                self.assertTrue(m_res["hasFightFx"], m_res)
                self.assertGreaterEqual(m_res["fxCount"], 1)
                self.assertGreaterEqual(m_res["sparks"], 1)
                self.assertEqual(m_res["smooth"], 0)
                self.assertEqual(m_res["banner"], "CLASH!")

                shot_mg = c.cmd("WebDriver:TakeScreenshot", {"full": False})
                pathlib.Path("/tmp/pass79_mugen_vs_sparks.png").write_bytes(base64.b64decode(shot_mg["value"]))

                c.page_js("DayMugen.dismissVsSplash(); bgUse('milk'); setWall(false);")

            # 2. Scrapbook Studio + Live QR Photo Drop (#photo=) + Daycast Light/Dark Desktop screenshots
            c.page_js("window.__p79PhReady = false; (async () => { await photoLoadDemoScrapbook(); if (typeof applyTheme === 'function') applyTheme('daycast'); photoStudioOpen(); })().finally(() => { window.__p79PhReady = true; });")
            c.wait_until(
                lambda: c.page_js("return !!window.__p79PhReady && !!document.querySelector('#phs_qr_btn') && document.body.dataset.theme === 'daycast' && ph.urls.length >= 4;"),
                timeout=10.0,
                desc="Scrapbook Studio open in Daycast light theme",
            )
            c.eval_js("document.querySelector('#phs_qr_btn').click();")
            qr_room = c.wait_until(
                lambda: c.page_js("""
                    const r = phQr.room;
                    const card = document.querySelector('#phs_qr_card');
                    const cv = card && card.querySelector('.ph_qr_cv');
                    return (r && card && !card.hidden && cv && cv.width >= 100) ? { code: r.code, pin: r.pin, link: r.link } : null;
                """),
                timeout=8.0,
                desc="Host Phone QR Drop started in Studio",
            )
            self.assertRegex(qr_room["pin"], r"^\d{4}$")
            self.assertIn("#photo=" + qr_room["code"], qr_room["link"])
            shot_st_dc = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass79_scrapbook_studio_daycast_desktop.png").write_bytes(base64.b64decode(shot_st_dc["value"]))

            c.page_js("if (typeof applyTheme === 'function') applyTheme('steel');")
            shot_st_dk = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass79_scrapbook_studio_dark_desktop.png").write_bytes(base64.b64decode(shot_st_dk["value"]))

            # Open #photo= guest page in a second tab, test wrong PIN + SVG rejection + PNG upload with caption
            photo_handle = c.cmd("WebDriver:NewWindow", {"type": "tab"})["handle"]
            c.cmd("WebDriver:SwitchToWindow", {"handle": photo_handle})
            c.navigate(f"http://127.0.0.1:{self.srv_port}/#photo={qr_room['code']}")
            c.wait_until(lambda: c.eval_js("return !!document.querySelector('#phg_pin');"), timeout=8.0, desc="Photo guest PIN screen")

            bad_pin = "0000" if qr_room["pin"] != "0000" else "9999"
            c.eval_js(f"""
                document.querySelector('#phg_name').value = 'PhoneTester';
                document.querySelector('#phg_pin').value = {json.dumps(bad_pin)};
                document.querySelector('#phg_join').click();
            """)
            c.wait_until(lambda: c.eval_js("return (document.querySelector('#phg_err').textContent || '').includes('Wrong PIN');"), timeout=5.0, desc="Wrong PIN shows error")

            c.eval_js(f"""
                document.querySelector('#phg_pin').value = {json.dumps(qr_room['pin'])};
                document.querySelector('#phg_join').click();
            """)
            c.wait_until(lambda: c.eval_js("return !!window.photoDropState && !!window.photoDropState.id && !document.querySelector('#phg_upload_box').hidden;"), timeout=8.0, desc="Photo guest joined")

            c.eval_js("""
                document.querySelector('#phg_cap').value = 'Pass 79 QR Sunset';
                const cv = document.createElement('canvas');
                cv.width = 64; cv.height = 64;
                const ctx = cv.getContext('2d');
                ctx.fillStyle = '#0ea5e9'; ctx.fillRect(0, 0, 64, 64);
                ctx.fillStyle = '#ffd166'; ctx.fillRect(16, 16, 32, 32);
                const svgFile = new File(['<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'], 'evil.svg', { type: 'image/svg+xml' });
                cv.toBlob(blob => {
                    const pngFile = new File([blob], 'sunset.png', { type: 'image/png' });
                    window.photoDropState.sendFiles([svgFile, pngFile]);
                }, 'image/png');
            """)
            c.wait_until(
                lambda: c.eval_js("return window.photoDropState.sent === 1 && document.querySelectorAll('#phg_sent li').length === 1;"),
                timeout=8.0,
                desc="Guest skipped SVG and uploaded valid PNG",
            )

            c.cmd("WebDriver:SwitchToWindow", {"handle": photo_handle})
            c.cmd("WebDriver:CloseWindow", {})
            photo_handle = None
            c.cmd("WebDriver:SwitchToWindow", {"handle": main_handle})

            # Wait for SSE delivery into host Scrapbook
            c.wait_until(
                lambda: c.page_js("return ph.n >= 5 && (ph.meta[ph.n - 1]?.caption || '') === 'Pass 79 QR Sunset' && (phQr.room?.received || 0) === 1;"),
                timeout=8.0,
                desc="Host received QR photo via SSE into Scrapbook with caption",
            )
            c.eval_js("document.querySelector('#cl').click();")

            # 3. Scrapbook TV Mode Photo Wand & Daycast Light/Dark Desktop + Mobile (390x844)
            c.page_js("if (typeof applyTheme === 'function') applyTheme('daycast'); enterTV(); tvHudWake(8000);")
            c.wait_until(
                lambda: c.page_js("return document.body.classList.contains('idle') && !document.querySelector('#tv_wand').hidden && document.querySelector('#tv_wand').textContent === 'Photo Wand';"),
                timeout=8.0,
                desc="TV Mode Photo Wand button visible on desktop",
            )
            c.eval_js("document.querySelector('#tv_wand').click();")
            c.wait_until(
                lambda: c.eval_js("const p = document.querySelector('#tv_wand_pop'); return !!(p && !p.hidden && p.querySelector('#tv_wand_qr .ph_qr_cv'));"),
                timeout=6.0,
                desc="TV Photo Wand popover open with QR upload canvas",
            )
            c.eval_js("""
                const btns = [...document.querySelectorAll('#tv_wand_pop .tvw_chips button')];
                const film = btns.find(b => b.textContent === '35mm Filmstrip');
                if (film) film.click();
            """)
            self.assertEqual(c.page_js("return ph.layout;"), "filmstrip")
            desk_hud = c.wait_until(
                lambda: c.page_js("""
                    const hud = document.querySelector('#tvhud');
                    const pop = document.querySelector('#tv_wand_pop');
                    if (!hud || !pop) return null;
                    const cs = getComputedStyle(hud);
                    if (parseFloat(cs.opacity) < 0.98) return null;
                    const hr = hud.getBoundingClientRect();
                    const pr = pop.getBoundingClientRect();
                    return {
                        hudLeft: hr.left, hudRight: hr.right, hudTop: hr.top, hudBot: hr.bottom,
                        popBot: pr.bottom, winW: window.innerWidth, winH: window.innerHeight,
                        scrollW: document.documentElement.scrollWidth,
                    };
                """),
                timeout=6.0,
                desc="Desktop TV HUD settled visible below Photo Wand",
            )
            self.assertLessEqual(desk_hud["scrollW"], desk_hud["winW"] + 1)
            self.assertGreaterEqual(desk_hud["hudLeft"], 0)
            self.assertLessEqual(desk_hud["hudRight"], desk_hud["winW"] + 1)
            self.assertLessEqual(desk_hud["hudBot"], desk_hud["winH"] + 1)
            self.assertLessEqual(desk_hud["popBot"], desk_hud["hudTop"] + 2)
            shot_tv_dc = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass79_tv_wand_daycast_desktop.png").write_bytes(base64.b64decode(shot_tv_dc["value"]))

            # Mobile 390x844 Daycast Light & Dark checks
            c.cmd("WebDriver:SetWindowRect", {"width": 390, "height": 844})
            c.page_js("tvSyncHud(); tvHudWake(8000);")
            mob_dc = c.wait_until(
                lambda: c.page_js("""
                    const hud = document.querySelector('#tvhud');
                    const wand = document.querySelector('#tv_wand');
                    const pop = document.querySelector('#tv_wand_pop');
                    const card = document.querySelector('#idcard');
                    const clk = document.querySelector('#idclkwrap');
                    if (!hud || !wand || !pop || !card || !clk || wand.textContent !== 'Wand') return null;
                    if (parseFloat(getComputedStyle(hud).opacity) < 0.98) return null;
                    const hr = hud.getBoundingClientRect();
                    const pr = pop.getBoundingClientRect();
                    const cr = card.getBoundingClientRect();
                    const kr = clk.getBoundingClientRect();
                    if (hr.left < 0 || hr.right > window.innerWidth + 1 || cr.top < kr.bottom - 1) return null;
                    return {
                        hudH: hr.height,
                        hudLeft: hr.left,
                        hudRight: hr.right,
                        popRight: pr.right,
                        popBot: pr.bottom,
                        hudTop: hr.top,
                        cardTop: cr.top,
                        clkBot: kr.bottom,
                        winW: window.innerWidth,
                        scrollW: document.documentElement.scrollWidth,
                        wandTxt: wand.textContent,
                    };
                """),
                timeout=6.0,
                desc="Mobile 390x844 TV Wand + HUD settled layout check",
            )
            self.assertLessEqual(mob_dc["scrollW"], mob_dc["winW"] + 1)
            self.assertLessEqual(mob_dc["popRight"], mob_dc["winW"] + 1)
            self.assertGreaterEqual(mob_dc["hudLeft"], 0)
            self.assertLessEqual(mob_dc["hudRight"], mob_dc["winW"] + 1)
            self.assertLessEqual(mob_dc["hudH"], 96, f"Mobile TV HUD height wrapped past 96px: {mob_dc}")
            self.assertGreaterEqual(mob_dc["cardTop"], mob_dc["clkBot"] - 1, f"Card overlapped clock on mobile: {mob_dc}")
            shot_mob_dc = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass79_tv_wand_daycast_mobile.png").write_bytes(base64.b64decode(shot_mob_dc["value"]))

            c.page_js("if (typeof applyTheme === 'function') applyTheme('steel');")
            shot_mob_dk = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass79_tv_wand_dark_mobile.png").write_bytes(base64.b64decode(shot_mob_dk["value"]))

            # Escape closes Wand first, then exits TV mode
            c.page_js("tvOnKeyDown({ key: 'Escape', ctrlKey: false, metaKey: false, altKey: false, target: document.body, preventDefault(){}, stopImmediatePropagation(){} });")
            self.assertEqual(c.page_js("return { wand: tv.wandOpen, idle };"), {"wand": False, "idle": True})
            c.page_js("tvOnKeyDown({ key: 'Escape', ctrlKey: false, metaKey: false, altKey: false, target: document.body, preventDefault(){}, stopImmediatePropagation(){} });")
            self.assertEqual(c.page_js("return idle;"), False)

            self.assertEqual(c.eval_js("return window.__p79Errors;"), [])
        finally:
            if asset_srv is not None:
                try:
                    asset_srv.shutdown()
                    asset_srv.server_close()
                    asset_thread.join(timeout=2)
                except Exception:
                    pass


            if photo_handle:
                try:
                    c.cmd("WebDriver:SwitchToWindow", {"handle": photo_handle})
                    c.cmd("WebDriver:CloseWindow", {})
                except Exception:
                    pass
                try:
                    c.cmd("WebDriver:SwitchToWindow", {"handle": main_handle})
                except Exception:
                    pass
            try:
                c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
            except Exception:
                pass


            try:
                c.page_js(f"""
                    window.__p79Clean = false;
                    (async () => {{
                      try {{ await photoQrStop(true); }} catch {{}}
                      try {{ if (typeof idleSet === 'function') idleSet(false); }} catch {{}}
                      try {{ if (typeof photoForgetAll === 'function') await photoForgetAll(); }} catch {{}}
                      try {{ bgUse('milk'); setWall(false); }} catch {{}}
                      if (typeof applyTheme === 'function') applyTheme('steel');
                      if (typeof kvDb === 'function') {{
                        for (const s of {json.dumps(kv_stages)}) await kvDb('del', 'mugen:' + s);
                        for (const ch of {json.dumps(kv_chars)}) await kvDb('del', 'mugenchar:' + ch);
                        for (const m of {json.dumps(kv_motifs)}) await kvDb('del', 'mugenmotif:' + m);
                      }}
                      mgb.list = []; mgb.charList = []; mgb.motifList = []; mgb.motifName = ''; mgb.motifData = null;
                      for (const k of [
                        'ra_mgcrt','ra_mgcast','ra_mgchars','ra_mglist','ra_mgsfx','ra_mgmotif','ra_mgmotiflist','ra_mgmotifname',
                        'ra_mgframe','ra_mgvoff','ra_mgsway','ra_mgbright','ra_mgstage','ra_bg','ra_phn','ra_phlayout','ra_phsurface','ra_phframe','ra_phfx','ra_phlabels','ra_phmotion','ra_phpulse','ra_phevery','ra_phaccent'
                      ]) localStorage.removeItem(k);
                    }})().finally(() => {{ window.__p79Clean = true; }});
                """)
                c.wait_until(lambda: c.eval_js("return window.__p79Clean;"), timeout=8.0, desc="Pass 79 cleanup")
            except Exception:
                pass
    def test_pass80_dayfight_sandbox_and_select_roster_e2e(self):
        c = self.client
        assets_root = _mugen_assets_root()
        if assets_root is None:
            self.skipTest("External M.U.G.E.N. test assets dir not set (DAYAMP_MUGEN_ASSETS_DIR)")
        req_assets = [
            assets_root / "zips" / "stages" / "mountainside_temple_kfm.zip",
            assets_root / "zips" / "chars" / "kfm.zip",
            assets_root / "zips" / "chars" / "sf3_ryu.zip",
            assets_root / "zips" / "skins" / "ikemen1_fight_motif.zip",
            assets_root / "sources" / "Ikemen-GO-Screenpack" / "data" / "select.def",
        ]
        for p in req_assets:
            self.assertTrue(p.is_file(), f"Missing external test asset: {p}")

        import http.server

        class _AssetHandler(http.server.SimpleHTTPRequestHandler):
            def __init__(self, *args, **kwargs):
                super().__init__(*args, directory=str(assets_root), **kwargs)
            def end_headers(self):
                self.send_header("Access-Control-Allow-Origin", "*")
                super().end_headers()
            def log_message(self, *args):
                pass

        asset_srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), _AssetHandler)
        asset_port = asset_srv.server_address[1]
        asset_thread = threading.Thread(target=asset_srv.serve_forever, daemon=True)
        asset_thread.start()

        c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
        c.navigate(f"http://127.0.0.1:{self.srv_port}/")
        c.wait_until(
            lambda: c.eval_js("return typeof mugenStudioOpen === 'function' && typeof mugenFightEnter === 'function' && typeof mugenSelectAdd === 'function' && typeof applyTheme === 'function';"),
            timeout=15.0,
            desc="Pass 80 app boot",
        )
        c.eval_js("window.__p80Errors = []; window.addEventListener('error', e => window.__p80Errors.push(e.message || String(e))); window.addEventListener('unhandledrejection', e => window.__p80Errors.push(String(e.reason)));")
        for _ in range(3):
            if not c.eval_js("return !!document.querySelector('#setup')?.classList.contains('show');"):
                break
            c.eval_js("document.querySelector('#cl')?.click();")

        kv_stages, kv_chars, kv_motifs = [], [], []
        try:
            asset_base = f"http://127.0.0.1:{asset_port}"
            c.page_js(f"""
                window.__p80SetupRes = null;
                window.__p80SetupErr = null;
                (async () => {{
                  const base = {json.dumps(asset_base)};
                  const fetchBlob = async rel => {{
                    const r = await fetch(base + '/' + rel);
                    if (!r.ok) throw new Error('HTTP ' + r.status + ' for ' + rel);
                    return r.blob();
                  }};
                  const fetchFile = async (rel, mime) => {{
                    const b = await fetchBlob(rel);
                    return new File([b], rel.split('/').pop(), {{ type: mime || 'application/zip' }});
                  }};
                  const stOk = await mugenAddZip(await fetchFile('zips/stages/mountainside_temple_kfm.zip'), false);
                  if (!stOk || !mgb.name) throw new Error('Failed importing mountainside_temple_kfm.zip');
                  const c1 = await mugenCharAddZip(await fetchFile('zips/chars/kfm.zip'), 0);
                  const c2 = await mugenCharAddZip(await fetchFile('zips/chars/sf3_ryu.zip'), 1);
                  if (!c1?.name || !c2?.name) throw new Error('Failed importing kfm.zip / sf3_ryu.zip');
                  const mMot = await mugenMotifAddZip(await fetchFile('zips/skins/ikemen1_fight_motif.zip'));
                  if (!mMot?.name) throw new Error('Failed importing ikemen1_fight_motif.zip');
                  const selRes = await mugenSelectAdd(await fetchFile('sources/Ikemen-GO-Screenpack/data/select.def', 'text/plain'));
                  if (!selRes?.ok || !mgb.selectRoster?.characters?.length) throw new Error('Failed parsing select.def');
                  window.__p80SetupRes = {{
                    stageName: mgb.name,
                    c1Id: c1.name,
                    c2Id: c2.name,
                    motifName: mMot.name,
                    rosterCount: mgb.selectRoster.characters.length,
                    allStages: [...(mgb.list || [])],
                    allChars: [...(mgb.charList || [])],
                    allMotifs: [...(mgb.motifList || [])],
                  }};
                }})().catch(e => {{ window.__p80SetupErr = String(e && e.stack || e); }});
            """)
            setup_res = c.wait_until(
                lambda: c.page_js("""
                    if (window.__p80SetupErr) throw new Error(window.__p80SetupErr);
                    return window.__p80SetupRes;
                """),
                timeout=35.0,
                desc="Import real M.U.G.E.N. assets and select.def",
            )
            kv_stages = setup_res["allStages"]
            kv_chars = setup_res["allChars"]
            kv_motifs = setup_res["allMotifs"]
            c1_id = setup_res["c1Id"]
            c2_id = setup_res["c2Id"]
            self.assertGreaterEqual(setup_res["rosterCount"], 2)

            # Open Studio -> Fighters tab -> verify Roster Matrix, 9000,0 portraits, and assign P1=kfm & P2=sf3_ryu
            c.page_js("""
                if (typeof applyTheme === 'function') applyTheme('daycast');
                mugenStudioOpen();
                const fTab = document.querySelector('#mgs_tabs button[data-tab="fighters"]');
                if (fTab) fTab.click();
            """)
            roster_info = c.wait_until(
                lambda: c.page_js(f"""
                    const box = document.querySelector('#mgs_roster');
                    if (!box) return null;
                    const tiles = [...box.querySelectorAll('button.mgs_rtile')];
                    const hasC1 = tiles.some(t => t.dataset.rid === {json.dumps(c1_id)});
                    const hasC2 = tiles.some(t => t.dataset.rid === {json.dumps(c2_id)});
                    const imgs = box.querySelectorAll('.mgs_rpic img').length;
                    if (tiles.length < 4 || !hasC1 || !hasC2 || imgs < 2) return null;
                    return {{
                      tileCount: tiles.length,
                      imgCount: imgs,
                      scrollW: document.documentElement.scrollWidth,
                      winW: window.innerWidth,
                      hasPlayBtn: !!document.querySelector('#mgs_play_fight') && !document.querySelector('#mgs_play_fight').hidden,
                    }};
                """),
                timeout=12.0,
                desc="Roster Matrix renders select.def slots & 9000,0 portraits",
            )
            self.assertGreaterEqual(roster_info["tileCount"], 4)
            self.assertGreaterEqual(roster_info["imgCount"], 2)
            self.assertTrue(roster_info["hasPlayBtn"])
            self.assertLessEqual(roster_info["scrollW"], roster_info["winW"] + 1)

            # Re-assign P1 & P2 via Pick P1 / Pick P2 + tile clicks (swap first then assign KFM/Ryu cleanly)
            c.page_js(f"""
                document.querySelector('#mgs_pick_p1')?.click();
                document.querySelector('#mgs_roster button.mgs_rtile[data-rid="' + {json.dumps(c2_id)} + '"]')?.click();
                document.querySelector('#mgs_pick_p2')?.click();
                document.querySelector('#mgs_roster button.mgs_rtile[data-rid="' + {json.dumps(c1_id)} + '"]')?.click();
                document.querySelector('#mgs_pick_p1')?.click();
                document.querySelector('#mgs_roster button.mgs_rtile[data-rid="' + {json.dumps(c1_id)} + '"]')?.click();
                document.querySelector('#mgs_pick_p2')?.click();
                document.querySelector('#mgs_roster button.mgs_rtile[data-rid="' + {json.dumps(c2_id)} + '"]')?.click();
            """)
            cast_ok = c.wait_until(
                lambda: c.page_js(f"""
                    const cs = mgb.lib?.charState?.() || [];
                    if (mgb.cast[0]?.id !== {json.dumps(c1_id)} || mgb.cast[1]?.id !== {json.dumps(c2_id)}) return null;
                    if (!cs[0]?.ok || !cs[1]?.ok) return null;
                    return {{ p0: mgb.cast[0].id, p1: mgb.cast[1].id, name0: cs[0].name, name1: cs[1].name }};
                """),
                timeout=12.0,
                desc="Assign P1=kfm and P2=sf3_ryu via Roster Matrix",
            )
            self.assertEqual(cast_ok["p0"], c1_id)
            self.assertEqual(cast_ok["p1"], c2_id)

            shot_r_dc = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass80_roster_daycast_desktop.png").write_bytes(base64.b64decode(shot_r_dc["value"]))

            c.page_js("if (typeof applyTheme === 'function') applyTheme('steel');")
            c.wait_until(lambda: c.eval_js("return document.body.dataset.theme === 'steel';"), timeout=4.0, desc="Dark theme applied on Roster")
            shot_r_dk = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass80_roster_dark_desktop.png").write_bytes(base64.b64decode(shot_r_dk["value"]))

            # Launch DayFight! from #mgs_play_fight
            c.page_js("document.querySelector('#mgs_play_fight')?.click();")
            fight_ready = c.wait_until(
                lambda: c.page_js("""
                    if (!document.body.classList.contains('mgfight') || !mgb.fightOn) return null;
                    const hud = document.querySelector('#mgf_hud');
                    const st = mgb.lib?.fightState?.();
                    if (!hud || !st || !st.active) return null;
                    mgb.lib.fightSetCpu('stand');
                    return { active: st.active, mode: st.mode, p0x: st.f[0].x, p1x: st.f[1].x };
                """),
                timeout=12.0,
                desc="DayFight! active after clicking #mgs_play_fight",
            )
            self.assertTrue(fight_ready["active"])

            # Drive P1 right toward P2 via real KeyboardEvent and wait until in strike range
            c.page_js("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', code: 'KeyD', bubbles: true }));")
            c.wait_until(
                lambda: c.page_js("""
                    const st = mgb.lib?.fightState?.();
                    if (!st) return null;
                    return (st.f[1].x - st.f[0].x) <= 56 ? { dx: st.f[1].x - st.f[0].x } : null;
                """),
                timeout=8.0,
                desc="P1 walks into strike range via KeyD",
            )
            c.page_js("window.dispatchEvent(new KeyboardEvent('keyup', { key: 'd', code: 'KeyD', bubbles: true }));")

            # Execute real attacks (Heavy + Light) via keyboard and wait for real collision damage + spark + meter
            for code_k, key_k in [("KeyK", "k"), ("KeyJ", "j"), ("KeyK", "k")]:
                c.page_js(f"window.dispatchEvent(new KeyboardEvent('keydown', {{ key: '{key_k}', code: '{code_k}', bubbles: true }}));")
                time.sleep(0.18)
                c.page_js(f"window.dispatchEvent(new KeyboardEvent('keyup', {{ key: '{key_k}', code: '{code_k}', bubbles: true }}));")
                time.sleep(0.32)

            hit_res = c.wait_until(
                lambda: c.page_js("""
                    const st = mgb.lib?.fightState?.();
                    const sp = mgb.lib?.sparkState?.();
                    if (!st || !sp) return null;
                    if (st.f[1].hp < 1000 && sp.totalSpawned >= 1 && st.f[0].superMeter > 0) {
                      return { p2hp: st.f[1].hp, sparks: sp.totalSpawned, meter: st.f[0].superMeter, smooth: mgb.lib.MG?.blit?.smooth };
                    }
                    return null;
                """),
                timeout=6.0,
                desc="DayFight! hit lands with real clsn1/clsn2 collision",
            )
            self.assertLess(hit_res["p2hp"], 1000)
            self.assertGreaterEqual(hit_res["sparks"], 1)
            self.assertGreater(hit_res["meter"], 0)
            self.assertEqual(hit_res["smooth"], 0)

            # Toggle Hitboxes ON and capture dark + daycast desktop screenshots
            c.page_js("document.querySelector('#mgf_hb')?.click();")
            c.wait_until(lambda: c.page_js("return !!(mgb.lib?.MG?.guides?.hitboxes);"), timeout=4.0, desc="Hitboxes toggled ON")
            time.sleep(0.12)
            shot_f_dk = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass80_dayfight_desktop_dark.png").write_bytes(base64.b64decode(shot_f_dk["value"]))

            c.page_js("if (typeof applyTheme === 'function') applyTheme('daycast');")
            c.wait_until(lambda: c.eval_js("return document.body.dataset.theme === 'daycast';"), timeout=4.0, desc="Daycast theme in DayFight!")
            time.sleep(0.12)
            shot_f_dc = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass80_dayfight_desktop_daycast.png").write_bytes(base64.b64decode(shot_f_dc["value"]))

            # Resize to 390x844 mobile and verify touch arcade pad + zero overflow
            c.cmd("WebDriver:SetWindowRect", {"width": 390, "height": 844})
            c.page_js("mgb.fightShowPad = null; window.dispatchEvent(new Event('resize')); mugenFightSyncHud();")
            mob_fight = c.wait_until(
                lambda: c.page_js("""
                    const pad = document.querySelector('#mgf_pad');
                    const bar = document.querySelector('#mgf_bar');
                    const hud = document.querySelector('#mgf_hud');
                    if (!pad || pad.hidden || !bar || !hud) return null;
                    const br = bar.getBoundingClientRect();
                    const pr = pad.getBoundingClientRect();
                    if (pr.width < 100 || br.height < 16) return null;
                    return {
                      scrollW: document.documentElement.scrollWidth,
                      winW: window.innerWidth,
                      winH: window.innerHeight,
                      barLeft: br.left,
                      barRight: br.right,
                      barTop: br.top,
                      padTop: pr.top,
                      padBottom: pr.bottom,
                    };
                """),
                timeout=8.0,
                desc="Mobile 390x844 DayFight! touch pad and bar geometry",
            )
            self.assertLessEqual(mob_fight["scrollW"], mob_fight["winW"] + 1)
            self.assertGreaterEqual(mob_fight["barLeft"], -1)
            self.assertLessEqual(mob_fight["barRight"], mob_fight["winW"] + 1)
            self.assertLessEqual(mob_fight["padBottom"], mob_fight["winH"] + 1)
            shot_f_mob = c.cmd("WebDriver:TakeScreenshot", {"full": False})
            pathlib.Path("/tmp/pass80_dayfight_mobile_390.png").write_bytes(base64.b64decode(shot_f_mob["value"]))

            # Escape cleanly exits DayFight!
            c.page_js("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));")
            exited = c.wait_until(
                lambda: c.page_js("""
                    if (document.body.classList.contains('mgfight') || mgb.fightOn || document.querySelector('#mgf_hud')) return null;
                    return true;
                """),
                timeout=5.0,
                desc="Escape cleanly exits DayFight!",
            )
            self.assertTrue(exited)
            self.assertEqual(c.eval_js("return window.__p80Errors;"), [])
        finally:
            try:
                asset_srv.shutdown()
                asset_srv.server_close()
                asset_thread.join(timeout=2)
            except Exception:
                pass
            try:
                c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
            except Exception:
                pass
            try:
                c.page_js(f"""
                    window.__p80Clean = false;
                    (async () => {{
                      try {{ if (typeof mugenFightExit === 'function' && mgb.fightOn) mugenFightExit(); }} catch {{}}
                      try {{ bgUse('milk'); setWall(false); }} catch {{}}
                      if (typeof applyTheme === 'function') applyTheme('steel');
                      if (typeof kvDb === 'function') {{
                        for (const s of {json.dumps(kv_stages)}) await kvDb('del', 'mugen:' + s);
                        for (const ch of {json.dumps(kv_chars)}) await kvDb('del', 'mugenchar:' + ch);
                        for (const m of {json.dumps(kv_motifs)}) await kvDb('del', 'mugenmotif:' + m);
                      }}
                      mgb.list = []; mgb.charList = []; mgb.motifList = []; mgb.motifName = ''; mgb.motifData = null;
                      mgb.selectRoster = null; mgb.portThumbCache?.clear?.();
                      for (const k of [
                        'ra_mgcrt','ra_mgcast','ra_mgchars','ra_mglist','ra_mgsfx','ra_mgmotif','ra_mgmotiflist','ra_mgmotifname',
                        'ra_mgframe','ra_mgvoff','ra_mgsway','ra_mgbright','ra_mgstage','ra_bg','ra_mgvs','ra_mgfight','ra_mgroster'
                      ]) localStorage.removeItem(k);
                    }})().finally(() => {{ window.__p80Clean = true; }});
                """)
                c.wait_until(lambda: c.eval_js("return window.__p80Clean;"), timeout=8.0, desc="Pass 80 cleanup")
            except Exception:
                pass

    def test_pass81_dayfight_cns_arcade_and_lab_e2e(self):
        c = self.client
        assets_root = _mugen_assets_root()
        if assets_root is None:
            self.skipTest("External M.U.G.E.N. test assets dir not set (DAYAMP_MUGEN_ASSETS_DIR)")
        req_assets = [
            assets_root / "zips" / "stages" / "mountainside_temple_kfm.zip",
            assets_root / "zips" / "chars" / "kfm.zip",
            assets_root / "zips" / "chars" / "sf3_ryu.zip",
            assets_root / "zips" / "skins" / "ikemen1_fight_motif.zip",
            assets_root / "sources" / "Ikemen-GO-Screenpack" / "data" / "select.def",
        ]
        for p in req_assets:
            self.assertTrue(p.is_file(), f"Missing external test asset: {p}")

        import http.server

        class _AssetHandler(http.server.SimpleHTTPRequestHandler):
            def __init__(self, *args, **kwargs):
                super().__init__(*args, directory=str(assets_root), **kwargs)
            def end_headers(self):
                self.send_header("Access-Control-Allow-Origin", "*")
                super().end_headers()
            def log_message(self, *args):
                pass

        asset_srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), _AssetHandler)
        asset_port = asset_srv.server_address[1]
        asset_thread = threading.Thread(target=asset_srv.serve_forever, daemon=True)
        asset_thread.start()

        c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
        c.navigate(f"http://127.0.0.1:{self.srv_port}/")
        c.wait_until(
            lambda: c.eval_js("return typeof mugenStudioOpen === 'function' && typeof mugenStartArcade === 'function' && typeof mugenFightNextArcadeStage === 'function';"),
            timeout=15.0,
            desc="Pass 81 app boot",
        )
        c.eval_js("window.__p81Errors = []; window.addEventListener('error', e => window.__p81Errors.push(e.message || String(e))); window.addEventListener('unhandledrejection', e => window.__p81Errors.push(String(e.reason)));")
        for _ in range(3):
            if not c.eval_js("return !!document.querySelector('#setup')?.classList.contains('show');"):
                break
            c.eval_js("document.querySelector('#cl')?.click();")

        kv_stages, kv_chars, kv_motifs = [], [], []
        try:
            asset_base = f"http://127.0.0.1:{asset_port}"
            c.page_js(f"""
                window.__p81SetupRes = null;
                window.__p81SetupErr = null;
                (async () => {{
                  const base = {json.dumps(asset_base)};
                  const fetchFile = async (rel, mime) => {{
                    const r = await fetch(base + '/' + rel);
                    if (!r.ok) throw new Error('HTTP ' + r.status + ' for ' + rel);
                    const b = await r.blob();
                    return new File([b], rel.split('/').pop(), {{ type: mime || 'application/zip' }});
                  }};
                  const stOk = await mugenAddZip(await fetchFile('zips/stages/mountainside_temple_kfm.zip'), false);
                  if (!stOk || !mgb.name) throw new Error('Failed importing mountainside_temple_kfm.zip');
                  const c1 = await mugenCharAddZip(await fetchFile('zips/chars/kfm.zip'), 0);
                  const c2 = await mugenCharAddZip(await fetchFile('zips/chars/sf3_ryu.zip'), 1);
                  if (!c1?.name || !c2?.name) throw new Error('Failed importing kfm.zip / sf3_ryu.zip');
                  const mMot = await mugenMotifAddZip(await fetchFile('zips/skins/ikemen1_fight_motif.zip'));
                  if (!mMot?.name) throw new Error('Failed importing ikemen1_fight_motif.zip');
                  await mugenSelectAdd(await fetchFile('sources/Ikemen-GO-Screenpack/data/select.def', 'text/plain'));
                  const cs = mgb.lib.charState();
                  window.__p81SetupRes = {{
                    c1Id: c1.name,
                    c2Id: c2.name,
                    cs0: cs[0] ? {{ cns: cs[0].cns, commands: cs[0].commands }} : null,
                    cs1: cs[1] ? {{ cns: cs[1].cns, commands: cs[1].commands }} : null,
                    sndR1: mgb.lib.motifSndForRole('round1')?.key || null,
                    sndFight: mgb.lib.motifSndForRole('fight')?.key || null,
                    sndKo: mgb.lib.motifSndForRole('ko')?.key || null,
                    allStages: [...(mgb.list || [])],
                    allChars: [...(mgb.charList || [])],
                    allMotifs: [...(mgb.motifList || [])],
                  }};
                }})().catch(e => {{ window.__p81SetupErr = String(e && e.stack || e); }});
            """)
            setup_res = c.wait_until(
                lambda: c.page_js("""
                    if (window.__p81SetupErr) throw new Error(window.__p81SetupErr);
                    return window.__p81SetupRes;
                """),
                timeout=35.0,
                desc="Pass 81 import real kfm, sf3_ryu (>512KB RyuCns), and ikemen1 motif",
            )
            kv_stages = setup_res["allStages"]
            kv_chars = setup_res["allChars"]
            kv_motifs = setup_res["allMotifs"]
            self.assertEqual(setup_res["cs0"]["cns"]["life"], 1000)
            self.assertAlmostEqual(setup_res["cs0"]["cns"]["walkFwd"], 2.4, places=1)
            self.assertEqual(setup_res["cs1"]["cns"]["life"], 1150)
            self.assertAlmostEqual(setup_res["cs1"]["cns"]["walkFwd"], 3.25, places=2)
            self.assertTrue(any(cm["name"] in ("TripleKFPalm", "upper_x") for cm in setup_res["cs0"]["commands"]))
            self.assertTrue(len(setup_res["cs1"]["commands"]) >= 1)
            self.assertEqual(setup_res["sndR1"], "0,1")
            self.assertEqual(setup_res["sndFight"], "1,0")
            self.assertEqual(setup_res["sndKo"], "2,0")

            # Studio Fighters tab displays CNS stats & command chips + Arcade Ladder button
            c.page_js("""
                mugenStudioOpen();
                document.querySelector('#mgs_tabs button[data-tab="fighters"]')?.click();
            """)
            studio_ok = c.wait_until(
                lambda: c.page_js("""
                    const st0 = document.querySelector('#mgs_c0_stat')?.textContent || '';
                    const mv0 = document.querySelectorAll('#mgs_c0_moves .mgs_cmv').length;
                    const arcB = document.querySelector('#mgs_play_arcade');
                    if (!st0.includes('HP 1000') || mv0 < 2 || !arcB || arcB.hidden) return null;
                    return { st0, mv0 };
                """),
                timeout=8.0,
                desc="Studio shows CNS stats, move chips, and Arcade Ladder CTA",
            )
            self.assertGreaterEqual(studio_ok["mv0"], 2)

            # Launch DayFight! -> Lab HUD + Moves popover + real jump/dash/attacks
            c.page_js("document.querySelector('#mgs_play_fight')?.click();")
            c.wait_until(
                lambda: c.page_js("""
                    const st = mgb.lib?.fightState?.();
                    if (!document.body.classList.contains('mgfight') || !mgb.fightOn || !document.querySelector('#mgf_lab')) return null;
                    if (!st || st.introTicks > 0) return null;
                    return true;
                """),
                timeout=10.0,
                desc="DayFight! active with #mgf_lab and intro finished",
            )
            c.page_js("mgb.lib.fightSetCpu('stand'); document.querySelector('#mgf_lab')?.click(); document.querySelector('#mgf_moves_btn')?.click();")
            c.wait_until(
                lambda: c.page_js("""
                    const pop = document.querySelector('#mgf_moves_pop');
                    const st = mgb.lib?.fightState?.();
                    if (!pop || pop.hidden || !st?.trainingHud) return null;
                    return { rows: pop.querySelectorAll('.mgf_mv_row').length };
                """),
                timeout=6.0,
                desc="Lab HUD and Moves popover visible",
            )

            # Jump to check dynamic verticalfollow camY < 0
            c.page_js("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'w', code: 'KeyW', bubbles: true }));")
            cam_jump = c.wait_until(
                lambda: c.page_js("const st = mgb.lib?.fightState?.(); return (st && st.f[0].y < -8 && st.camY < 0) ? { y: st.f[0].y, camY: st.camY } : null;"),
                timeout=5.0,
                desc="Jump activates verticalfollow camY < 0",
            )
            self.assertLess(cam_jump["camY"], 0)
            c.page_js("window.dispatchEvent(new KeyboardEvent('keyup', { key: 'w', code: 'KeyW', bubbles: true }));")
            c.wait_until(lambda: c.page_js("return mgb.lib?.fightState?.()?.f?.[0]?.y === 0;"), timeout=5.0, desc="Fighter lands after jump")

            # Walk in + strike so Training Lab inputTape & lastMoveName populate
            c.page_js("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', code: 'KeyD', bubbles: true }));")
            c.wait_until(lambda: c.page_js("const st = mgb.lib?.fightState?.(); return st && (st.f[1].x - st.f[0].x) <= 56;"), timeout=6.0, desc="Walk into range")
            c.page_js("window.dispatchEvent(new KeyboardEvent('keyup', { key: 'd', code: 'KeyD', bubbles: true }));")
            c.page_js("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', code: 'KeyK', bubbles: true }));")
            time.sleep(0.16)
            c.page_js("window.dispatchEvent(new KeyboardEvent('keyup', { key: 'k', code: 'KeyK', bubbles: true }));")
            lab_res = c.wait_until(
                lambda: c.page_js("""
                    const st = mgb.lib?.fightState?.();
                    if (!st || !st.f[0].inputTape?.length || !st.f[0].lastDamage) return null;
                    return { tape: st.f[0].inputTape.length, dmg: st.f[0].lastDamage, smooth: mgb.lib.MG?.blit?.smooth };
                """),
                timeout=5.0,
                desc="Training Lab records inputTape & hit telemetry",
            )
            self.assertEqual(lab_res["smooth"], 0)
            pathlib.Path("/tmp/pass81_lab_desktop_dark.png").write_bytes(base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"]))

            c.page_js("if (typeof applyTheme === 'function') applyTheme('daycast');")
            c.wait_until(lambda: c.eval_js("return document.body.dataset.theme === 'daycast';"), timeout=4.0, desc="Daycast theme in Training Lab")
            time.sleep(0.1)
            pathlib.Path("/tmp/pass81_lab_desktop_daycast.png").write_bytes(base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"]))
            c.page_js("if (typeof applyTheme === 'function') applyTheme('steel'); document.querySelector('#mgf_moves_btn')?.click();")

            # Switch to Best-of-3 Arcade Ladder via Studio #mgs_play_arcade
            c.page_js("""
                mugenFightExit();
                mugenStudioOpen();
            """)
            c.wait_until(lambda: c.page_js("return !!document.querySelector('#mgs_play_arcade');"), timeout=6.0, desc="Studio reopened for Arcade")
            c.page_js("document.querySelector('#mgs_play_arcade')?.click();")
            arc_ready = c.wait_until(
                lambda: c.page_js("""
                    const st = mgb.lib?.fightState?.();
                    if (!mgb.fightOn || !st || st.mode !== 'arcade' || !st.arcade?.active) return null;
                    mgb.lib.fightSetCpu('stand');
                    return { mode: st.mode, roundsToWin: st.roundsToWin, stageIdx: st.arcade.stageIdx, total: st.arcade.totalStages };
                """),
                timeout=12.0,
                desc="Arcade Ladder launches in Best-of-3 mode",
            )
            self.assertEqual(arc_ready["roundsToWin"], 2)
            self.assertGreaterEqual(arc_ready["total"], 2)

            # Win Round 1 and Round 2 via real keyboard movement & attacks
            for target_round in (1, 2):
                c.wait_until(lambda: c.page_js(f"const st = mgb.lib?.fightState?.(); return st && st.round === {target_round} && st.winner < 0 && st.introTicks === 0;"), timeout=8.0, desc=f"Arcade Round {target_round} active")
                c.page_js("mgb.lib.fightSetCpu('stand');")
                for _ in range(36):
                    st_now = c.page_js("return mgb.lib?.fightState?.();")
                    if not st_now or st_now["winner"] >= 0:
                        break
                    dx = st_now["f"][1]["x"] - st_now["f"][0]["x"]
                    if dx > 52:
                        c.page_js("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', code: 'KeyD', bubbles: true }));")
                        time.sleep(0.22)
                        c.page_js("window.dispatchEvent(new KeyboardEvent('keyup', { key: 'd', code: 'KeyD', bubbles: true }));")
                        st_now = c.page_js("return mgb.lib?.fightState?.();")
                        if not st_now or st_now["winner"] >= 0:
                            break
                        dx = st_now["f"][1]["x"] - st_now["f"][0]["x"]
                        if dx > 60:
                            continue
                    atk_code, atk_key = ("KeyL", "l") if st_now["f"][0]["superMeter"] >= 500 else ("KeyK", "k")
                    c.page_js(f"window.dispatchEvent(new KeyboardEvent('keydown', {{ key: '{atk_key}', code: '{atk_code}', bubbles: true }}));")
                    time.sleep(0.12)
                    c.page_js(f"window.dispatchEvent(new KeyboardEvent('keyup', {{ key: '{atk_key}', code: '{atk_code}', bubbles: true }}));")
                    time.sleep(0.32)
                c.wait_until(lambda: c.page_js(f"const st = mgb.lib?.fightState?.(); return st && st.wins[0] >= {target_round};"), timeout=8.0, desc=f"Arcade Round {target_round} won")

            next_ready = c.wait_until(
                lambda: c.page_js("""
                    const st = mgb.lib?.fightState?.();
                    const btn = document.querySelector('#mgf_next_stage');
                    if (!st || st.matchWinner !== 0 || !st.arcade?.stageClear || !btn || btn.hidden) return null;
                    return { streak: st.arcade.streak, txt: btn.textContent };
                """),
                timeout=8.0,
                desc="Arcade Best-of-3 win unlocks #mgf_next_stage",
            )
            self.assertEqual(next_ready["streak"], 1)
            pathlib.Path("/tmp/pass81_arcade_desktop.png").write_bytes(base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"]))

            c.page_js("document.querySelector('#mgf_next_stage')?.click();")
            next_st = c.wait_until(
                lambda: c.page_js("""
                    const st = mgb.lib?.fightState?.();
                    if (!st || st.arcade?.stageIdx !== 1 || st.round !== 1) return null;
                    return { stageIdx: st.arcade.stageIdx, oppName: st.f[1].name };
                """),
                timeout=12.0,
                desc="Next Stage advances Arcade Ladder to stageIdx=1",
            )
            self.assertEqual(next_st["stageIdx"], 1)

            # Mobile 390x844 layout & overflow check
            c.cmd("WebDriver:SetWindowRect", {"width": 390, "height": 844})
            c.page_js("mgb.fightShowPad = null; window.dispatchEvent(new Event('resize')); mugenFightSyncHud();")
            mob81 = c.wait_until(
                lambda: c.page_js("""
                    const pad = document.querySelector('#mgf_pad');
                    const bar = document.querySelector('#mgf_bar');
                    if (!pad || pad.hidden || !bar) return null;
                    const br = bar.getBoundingClientRect();
                    const pr = pad.getBoundingClientRect();
                    return {
                      scrollW: document.documentElement.scrollWidth,
                      winW: window.innerWidth,
                      winH: window.innerHeight,
                      barLeft: br.left,
                      barRight: br.right,
                      padBottom: pr.bottom,
                    };
                """),
                timeout=8.0,
                desc="Pass 81 390x844 mobile geometry",
            )
            self.assertLessEqual(mob81["scrollW"], mob81["winW"] + 1)
            self.assertGreaterEqual(mob81["barLeft"], -1)
            self.assertLessEqual(mob81["barRight"], mob81["winW"] + 1)
            self.assertLessEqual(mob81["padBottom"], mob81["winH"] + 1)
            pathlib.Path("/tmp/pass81_mobile_390.png").write_bytes(base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"]))

            if c.page_js("return !!mgb.lib?.cutsceneState?.()?.active;"):
                c.page_js("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));")
                c.wait_until(lambda: c.page_js("return !mgb.lib?.cutsceneState?.()?.active;"), timeout=4.0, desc="First Escape skips Next Stage Rival Cutscene")
            c.page_js("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));")
            c.wait_until(lambda: c.page_js("return !document.body.classList.contains('mgfight') && !mgb.fightOn && !document.querySelector('#mgf_hud');"), timeout=5.0, desc="Escape exits DayFight! cleanly")
            self.assertEqual(c.eval_js("return window.__p81Errors;"), [])
        finally:
            try:
                asset_srv.shutdown()
                asset_srv.server_close()
                asset_thread.join(timeout=2)
            except Exception:
                pass
            try:
                c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
            except Exception:
                pass
            try:
                c.page_js(f"""
                    window.__p81Clean = false;
                    (async () => {{
                      try {{ if (typeof mugenFightExit === 'function' && mgb.fightOn) mugenFightExit(); }} catch {{}}
                      try {{ bgUse('milk'); setWall(false); }} catch {{}}
                      if (typeof applyTheme === 'function') applyTheme('steel');
                      if (typeof kvDb === 'function') {{
                        for (const s of {json.dumps(kv_stages)}) await kvDb('del', 'mugen:' + s);
                        for (const ch of {json.dumps(kv_chars)}) await kvDb('del', 'mugenchar:' + ch);
                        for (const m of {json.dumps(kv_motifs)}) await kvDb('del', 'mugenmotif:' + m);
                      }}
                      mgb.list = []; mgb.charList = []; mgb.motifList = []; mgb.motifName = ''; mgb.motifData = null;
                      mgb.selectRoster = null; mgb.portThumbCache?.clear?.();
                      for (const k of [
                        'ra_mgcrt','ra_mgcast','ra_mgchars','ra_mglist','ra_mgsfx','ra_mgmotif','ra_mgmotiflist','ra_mgmotifname',
                        'ra_mgframe','ra_mgvoff','ra_mgsway','ra_mgbright','ra_mgstage','ra_bg','ra_mgvs','ra_mgfight','ra_mgroster'
                      ]) localStorage.removeItem(k);
                    }})().finally(() => {{ window.__p81Clean = true; }});
                """)
                c.wait_until(lambda: c.eval_js("return window.__p81Clean;"), timeout=8.0, desc="Pass 81 cleanup")
            except Exception:
                pass

    def test_pass82_dayfight_game_feel_e2e(self):
        c = self.client
        c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
        c.navigate(f"http://127.0.0.1:{self.srv_port}/")
        c.wait_until(
            lambda: c.page_js("return typeof mugenFightEnter === 'function' && typeof bgUse === 'function';"),
            timeout=15.0,
            desc="Pass 82 app boot",
        )
        c.page_js("window.__p82Errors = []; window.addEventListener('error', e => window.__p82Errors.push(e.message || String(e))); window.addEventListener('unhandledrejection', e => window.__p82Errors.push(String(e.reason)));")
        for _ in range(3):
            if not c.eval_js("return !!document.querySelector('#setup')?.classList.contains('show');"):
                break
            c.eval_js("document.querySelector('#cl')?.click();")

        try:
            c.page_js("window.__p82Enter = false; (async () => { await bgUse('mugen', 'demo:cyber_arena'); await mugenFightEnter({ mode:'training', cpuMode:'stand', trainingHud:true, vs:false, rhythmBonus:true }); window.__p82Enter = true; })();")
            c.wait_until(lambda: c.page_js("return window.__p82Enter && mgb.fightOn && !!document.querySelector('#mgf_hud');"), timeout=12.0, desc="Pass 82 DayFight entry")

            # 1. Fire QCF projectile & capture live action + Magic Series combo chain
            c.page_js("""
                mgb.lib.fightSetCpu('stand');
                // Close in to combo distance, then chain Light -> Heavy -> Special (fires energy wave!)
                window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', code: 'KeyD', bubbles: true }));
            """)
            time.sleep(0.55)
            c.page_js("""
                window.dispatchEvent(new KeyboardEvent('keyup', { key: 'd', code: 'KeyD', bubbles: true }));
                window.dispatchEvent(new KeyboardEvent('keydown', { key: 'j', code: 'KeyJ', bubbles: true }));
            """)
            time.sleep(0.09)
            c.page_js("""
                window.dispatchEvent(new KeyboardEvent('keyup', { key: 'j', code: 'KeyJ', bubbles: true }));
                window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', code: 'KeyK', bubbles: true }));
            """)
            time.sleep(0.14)
            c.page_js("""
                window.dispatchEvent(new KeyboardEvent('keyup', { key: 'k', code: 'KeyK', bubbles: true }));
                window.dispatchEvent(new KeyboardEvent('keydown', { key: 'l', code: 'KeyL', bubbles: true }));
            """)
            combo_res = c.wait_until(
                lambda: c.page_js("""
                    const st = mgb.lib?.fightState?.();
                    if (!st || (st.f[0].comboCount < 2 && st.projectiles < 1)) return null;
                    return { combo: st.f[0].comboCount, dmg: st.f[0].comboDamage, proj: st.projectiles, zoom: st.camZoom, smooth: mgb.lib.MG.blit?.smooth };
                """),
                timeout=6.0,
                desc="Magic Series combo & Special/Projectile active",
            )
            self.assertGreaterEqual(combo_res["zoom"], 1.0)
            self.assertEqual(combo_res["smooth"], 0)
            c.page_js("window.dispatchEvent(new KeyboardEvent('keyup', { key: 'l', code: 'KeyL', bubbles: true }));")
            pathlib.Path("/tmp/pass82_combo_fireball.png").write_bytes(base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"]))

            # 2. Super Flash activation & dramatic freeze screenshot
            c.page_js("""
                mgb.lib.MG.brawler.f[0].superMeter = 800;
                mgb.lib.fightSetInput(0, { l: false, r: false, u: false, d: false, lp: false, hp: false, sp: false, grd: false });
            """)
            time.sleep(0.35)
            c.page_js("mgb.lib.MG.brawler.f[0].state = 'idle'; window.dispatchEvent(new KeyboardEvent('keydown', { key: 'l', code: 'KeyL', bubbles: true }));")
            sf_res = c.wait_until(
                lambda: c.page_js("""
                    const st = mgb.lib?.fightState?.();
                    if (!st || st.superFlash <= 0) return null;
                    return { sf: st.superFlash, name: mgb.lib.MG.brawler.superName, zoom: st.camZoom };
                """),
                timeout=4.0,
                desc="Super Flash freeze triggers on Hyper",
            )
            self.assertGreater(sf_res["sf"], 0)
            pathlib.Path("/tmp/pass82_super_flash.png").write_bytes(base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"]))
            c.page_js("window.dispatchEvent(new KeyboardEvent('keyup', { key: 'l', code: 'KeyL', bubbles: true }));")

            # 3. Mobile 390x844 sliding touch D-pad + Enter rematch check + zero overflow
            c.cmd("WebDriver:SetWindowRect", {"width": 390, "height": 844})
            c.page_js("mgb.fightShowPad = null; window.dispatchEvent(new Event('resize')); mugenFightSyncHud();")
            mob_slide = c.wait_until(
                lambda: c.page_js("""
                    const dpad = document.querySelector('#mgf_pad .mgf_dpad');
                    const bar = document.querySelector('#mgf_bar');
                    if (!dpad || !bar || dpad.offsetParent === null) return null;
                    const r = dpad.getBoundingClientRect();
                    if (r.width < 20 || r.height < 20) return null;
                    dpad.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 7, clientX: r.left + r.width * 0.5, clientY: r.top + r.height * 0.85, bubbles: true }));
                    dpad.dispatchEvent(new PointerEvent('pointermove', { pointerId: 7, clientX: r.left + r.width * 0.88, clientY: r.top + r.height * 0.85, bubbles: true }));
                    const heldDr = !!(mgFightCtrl.touch[0].d && mgFightCtrl.touch[0].r);
                    const heldCls = [...dpad.querySelectorAll('button[data-fk].held')].map(b => b.dataset.fk);
                    return {
                        heldDr,
                        heldCls,
                        scrollW: document.documentElement.scrollWidth,
                        winW: window.innerWidth,
                    };
                """),
                timeout=6.0,
                desc="Mobile sliding D-pad detects diagonal down-forward",
            )
            self.assertTrue(mob_slide["heldDr"])
            self.assertIn("d", mob_slide["heldCls"])
            self.assertIn("r", mob_slide["heldCls"])
            self.assertLessEqual(mob_slide["scrollW"], mob_slide["winW"] + 1)
            pathlib.Path("/tmp/pass82_mobile_feel.png").write_bytes(base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"]))

            c.page_js("document.querySelector('#mgf_pad')?.dispatchEvent(new PointerEvent('pointerup', { pointerId: 7, bubbles: true }));")
            # Quick Enter Rematch after matchWinner >= 0
            c.page_js("mgb.lib.fightSetMode('versus'); mgb.lib.MG.brawler.matchWinner = 0; mgb.lib.MG.brawler.round = 2; window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true }));")
            c.wait_until(lambda: c.page_js("const st = mgb.lib?.fightState?.(); return st && st.matchWinner === -1 && st.round === 1;"), timeout=5.0, desc="Enter key rematches cleanly after match win")

            c.page_js("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));")
            c.wait_until(lambda: c.page_js("return !document.body.classList.contains('mgfight') && !mgb.fightOn;"), timeout=5.0, desc="Escape exits DayFight! cleanly")
            self.assertEqual(c.eval_js("return window.__p82Errors;"), [])
        finally:
            try:
                c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
            except Exception:
                pass
            try:
                c.page_js("""
                    try { if (typeof mugenFightExit === 'function' && mgb.fightOn) mugenFightExit(); } catch {}
                    try { bgUse('milk'); setWall(false); } catch {}
                    for (const k of ['ra_mgcrt','ra_mgcast','ra_mglist','ra_mgsfx','ra_mgmotif','ra_mgframe','ra_mgvoff','ra_mgsway','ra_bg','ra_mgvs','ra_mgfight']) localStorage.removeItem(k);
                """)
            except Exception:
                pass

    def test_pass83_arcade_feel_polish_e2e(self):
        c = self.client
        c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
        c.navigate(f"http://127.0.0.1:{self.srv_port}/")
        c.wait_until(
            lambda: c.page_js("return typeof mugenFightEnter === 'function' && typeof stepPlay === 'function' && typeof setStage === 'function';"),
            timeout=15.0,
            desc="Pass 83 app boot",
        )
        c.page_js("window.__p83Errors = []; window.addEventListener('error', e => window.__p83Errors.push(e.message || String(e))); window.addEventListener('unhandledrejection', e => window.__p83Errors.push(String(e.reason)));")
        for _ in range(3):
            if not c.eval_js("return !!document.querySelector('#setup')?.classList.contains('show');"):
                break
            c.eval_js("document.querySelector('#cl')?.click();")

        try:
            # Part A: DayFight! Guard Crush, DANGER HP pulse, Hyper Aura & Taunt
            c.page_js("window.__p83F = false; (async () => { await bgUse('mugen', 'demo:neon_rooftop'); await mugenFightEnter({ mode:'versus', cpuMode:'guard', vs:false, rhythmBonus:true }); window.__p83F = true; })();")
            c.wait_until(lambda: c.page_js("const st = mgb.lib?.fightState?.(); return window.__p83F && mgb.fightOn && st && st.introTicks === 0;"), timeout=12.0, desc="Pass 83 DayFight entry and intro finish")

            # Taunt + position for Guard Crush with low HP Danger & Hyper Ready ground aura
            c.page_js("window.dispatchEvent(new KeyboardEvent('keydown', { key: 't', code: 'KeyT', bubbles: true }));")
            c.wait_until(lambda: c.page_js("const st = mgb.lib?.fightState?.(); return st && st.popups.some(p => p.includes('TAUNT'));"), timeout=4.0, desc="Taunt popup triggers")
            c.page_js("""
                window.dispatchEvent(new KeyboardEvent('keyup', { key: 't', code: 'KeyT', bubbles: true }));
                const B = mgb.lib.MG.brawler;
                B.f[0].hp = 210; B.f[0].redHp = 210; B.f[0].superMeter = 720;
                B.f[1].guardGauge = 12;
                mgb.lib.MG.chars[0].x = -24; mgb.lib.MG.chars[1].x = 20;
                B.f[0].state = 'idle';
                window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', code: 'KeyK', bubbles: true }));
            """)
            gc_res = c.wait_until(
                lambda: c.page_js("""
                    const st = mgb.lib?.fightState?.();
                    if (!st || !st.popups.some(p => p.includes('GUARD CRUSH'))) return null;
                    return { gg: st.f[1].guardGauge, p2State: st.f[1].state, popups: st.popups, smooth: mgb.lib.MG.blit?.smooth };
                """),
                timeout=5.0,
                desc="DayFight Guard Crush triggers",
            )
            self.assertEqual(gc_res["p2State"], "hit")
            self.assertEqual(gc_res["smooth"], 0)
            c.page_js("window.dispatchEvent(new KeyboardEvent('keyup', { key: 'k', code: 'KeyK', bubbles: true }));")
            pathlib.Path("/tmp/pass83_dayfight_tension.png").write_bytes(base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"]))
            c.page_js("mugenFightExit();")

            # Part B: DayDayRevolution touch hold & visual hit burst/beam juice in Stage Mode
            c.page_js("""
                bgUse('milk');
                setStage(true);
                stepApplyProfile('daydayrev', true);
                stepPlay(true);
                if (!ac) { ac = { currentTime: 10 }; }
                S.playing = true;
                sp.hitSfx = true;
                stepTick(performance.now());
                const tNow = ac.currentTime || 0;
                const baseOff = typeof stepOff === 'function' ? stepOff() : 0;
                sp.combo = 12; sp.maxCombo = 12;
                stp.notes.length = 0;
                stp.notes.push({ t: tNow - baseOff + 0.005, lane: 1, q: 4, len: 1.5, k: 1 });
                stp.notes.push({ t: tNow - baseOff + 0.35, lane: 2, q: 8 });
            """)
            step_res = c.wait_until(
                lambda: c.page_js("""
                    const cv = document.querySelector('#stpcv');
                    if (!cv || !document.body.classList.contains('stage')) return null;
                    const r = cv.getBoundingClientRect();
                    if (r.width < 100) return null;
                    const tNow = ac ? ac.currentTime : 0;
                    const baseOff = typeof stepOff === 'function' ? stepOff() : 0;
                    if (!stp.notes.some(n => !n.done && n.lane === 1)) {
                      stp.notes.unshift({ t: tNow - baseOff + 0.005, lane: 1, q: 4, len: 1.5, k: 1 });
                    }
                    const lane1X = r.left + r.width * (0.5 - 52 / 259);
                    const lane1Y = r.top + r.height * 0.25;
                    cv.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 9, clientX: lane1X, clientY: lane1Y, bubbles: true }));
                    const held = !!(sp.held && sp.held[1]);
                    const bursts = sp.bursts ? sp.bursts.length : 0;
                    stepTick(performance.now());
                    return { held, bursts, combo: sp.combo, act: (sp.act || []).length };
                """),
                timeout=6.0,
                desc="DayDayRevolution touch hold & hit burst",
            )
            self.assertTrue(step_res["held"])
            self.assertGreaterEqual(step_res["bursts"], 1)
            pathlib.Path("/tmp/pass83_steps_juice.png").write_bytes(base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"]))

            c.page_js("document.querySelector('#stpcv')?.dispatchEvent(new PointerEvent('pointerup', { pointerId: 9, bubbles: true }));")
            released = c.wait_until(lambda: c.page_js("return !sp.held?.[1];"), timeout=3.0, desc="Touch pointerup releases held lane")
            self.assertTrue(released)
            self.assertEqual(c.eval_js("return window.__p83Errors;"), [])
        finally:
            try:
                c.page_js("""
                    try { if (typeof mugenFightExit === 'function' && mgb.fightOn) mugenFightExit(); } catch {}
                    try { stepPlay(false); setStage(false); } catch {}
                    try { bgUse('milk'); setWall(false); } catch {}
                    S.playing = false;
                    for (const k of ['ra_mgcrt','ra_mgcast','ra_mglist','ra_mgsfx','ra_mgmotif','ra_mgframe','ra_mgvoff','ra_mgsway','ra_bg','ra_mgvs','ra_mgfight','ra_stpsfx','ra_stpprof','ra_stpdown','ra_stpc','ra_stpj','ra_stpfeet','ra_stpskin','ra_stpcol','ra_stphud','ra_stpcov','ra_stpcovt','ra_stpmini','ra_stphist']) localStorage.removeItem(k);
                """)
            except Exception:
                pass

    def test_pass84_dayfight_real_assets_visual_qa(self):
        c = self.client
        assets_root = _mugen_assets_root()
        if assets_root is None:
            self.skipTest("External M.U.G.E.N. test assets dir not set (DAYAMP_MUGEN_ASSETS_DIR)")
        req = [
            assets_root / "zips" / "chars" / "kfm720.zip",
            assets_root / "zips" / "chars" / "sf3_ryu.zip",
            assets_root / "zips" / "chars" / "kung_fu_girl.zip",
            assets_root / "zips" / "chars" / "kfm.zip",
            assets_root / "zips" / "stages" / "training_room_720.zip",
            assets_root / "zips" / "stages" / "zenan_bridge.zip",
            assets_root / "zips" / "stages" / "magus_castle.zip",
            assets_root / "zips" / "stages" / "black_omen_elevator.zip",
            assets_root / "zips" / "skins" / "ikemen1_fight_motif.zip",
            assets_root / "zips" / "skins" / "broken98_lifebar_skin.zip",
            assets_root / "zips" / "skins" / "winmugen_lifebar_skin.zip",
        ]
        for p in req:
            self.assertTrue(p.is_file(), f"Missing real asset: {p}")

        import http.server

        class _RealAssetHandler(http.server.SimpleHTTPRequestHandler):
            def __init__(self, *args, **kwargs):
                super().__init__(*args, directory=str(assets_root), **kwargs)
            def end_headers(self):
                self.send_header("Access-Control-Allow-Origin", "*")
                super().end_headers()
            def log_message(self, *args):
                pass

        asset_srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), _RealAssetHandler)
        asset_port = asset_srv.server_address[1]
        asset_thread = threading.Thread(target=asset_srv.serve_forever, daemon=True)
        asset_thread.start()

        c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
        c.navigate(f"http://127.0.0.1:{self.srv_port}/")
        c.wait_until(
            lambda: c.page_js("return typeof mugenFightEnter === 'function' && typeof mugenAddZip === 'function' && typeof mugenCharAddZip === 'function' && typeof mugenMotifAddZip === 'function';"),
            timeout=15.0,
            desc="Pass 84 app boot",
        )
        c.page_js("window.__p84Errors = []; window.addEventListener('error', e => window.__p84Errors.push(e.message || String(e))); window.addEventListener('unhandledrejection', e => window.__p84Errors.push(String(e.reason)));")
        for _ in range(3):
            if not c.eval_js("return !!document.querySelector('#setup')?.classList.contains('show');"):
                break
            c.eval_js("document.querySelector('#cl')?.click();")

        kv_stages, kv_chars, kv_motifs = [], [], []
        try:
            asset_base = f"http://127.0.0.1:{asset_port}"
            c.page_js(f"""
                window.__p84Setup = null;
                window.__p84Err = null;
                (async () => {{
                  const base = {json.dumps(asset_base)};
                  const fetchFile = async rel => {{
                    const r = await fetch(base + '/' + rel);
                    if (!r.ok) throw new Error('HTTP ' + r.status + ' for ' + rel);
                    const b = await r.blob();
                    return new File([b], rel.split('/').pop(), {{ type: 'application/zip' }});
                  }};
                  const impStage = async rel => {{
                    await mugenAddZip(await fetchFile(rel), false);
                    if (!mgb.name) throw new Error('Failed importing stage ' + rel);
                    return mgb.name;
                  }};
                  const stElev = await impStage('zips/stages/black_omen_elevator.zip');
                  const stMagus = await impStage('zips/stages/magus_castle.zip');
                  const stZenan = await impStage('zips/stages/zenan_bridge.zip');
                  const st720 = await impStage('zips/stages/training_room_720.zip');
                  const cKfm = (await mugenCharAddZip(await fetchFile('zips/chars/kfm.zip'), 0))?.name;
                  const cKfg = (await mugenCharAddZip(await fetchFile('zips/chars/kung_fu_girl.zip'), 0))?.name;
                  const c720 = (await mugenCharAddZip(await fetchFile('zips/chars/kfm720.zip'), 0))?.name;
                  const cRyu = (await mugenCharAddZip(await fetchFile('zips/chars/sf3_ryu.zip'), 1))?.name;
                  const mBrk = (await mugenMotifAddZip(await fetchFile('zips/skins/broken98_lifebar_skin.zip')))?.name;
                  const mWin = (await mugenMotifAddZip(await fetchFile('zips/skins/winmugen_lifebar_skin.zip')))?.name;
                  const mIke = (await mugenMotifAddZip(await fetchFile('zips/skins/ikemen1_fight_motif.zip')))?.name;
                  window.__p84Setup = {{
                    st720, stZenan, stMagus, stElev,
                    cKfm, c720, cKfg, cRyu,
                    mIke, mBrk, mWin,
                    allStages: [...(mgb.list || [])],
                    allChars: [...(mgb.charList || [])],
                    allMotifs: [...(mgb.motifList || [])],
                  }};
                }})().catch(e => {{ window.__p84Err = String(e && e.stack || e); }});
            """)
            setup = c.wait_until(
                lambda: c.page_js("""
                    if (window.__p84Err) throw new Error(window.__p84Err);
                    return window.__p84Setup;
                """),
                timeout=45.0,
                desc="Import all real MUGEN chars, stages, and motifs",
            )
            kv_stages = setup["allStages"]
            kv_chars = setup["allChars"]
            kv_motifs = setup["allMotifs"]
            for k in ("st720", "stZenan", "stMagus", "stElev", "cKfm", "c720", "cKfg", "cRyu", "mIke", "mBrk", "mWin"):
                self.assertTrue(setup[k], f"Expected {k} to import cleanly")

            # 1. Mixed 720p vs 240p matchup on Training Room 720 + Ikemen1 motif + real Ryu Hadouken sprite & FightFX
            c.page_js(f"""
                window.__p84S1 = false;
                (async () => {{
                  await mugenUse({json.dumps(setup["st720"])});
                  await mugenUseMotif({json.dumps(setup["mIke"])}, {{ quiet: true }});
                  mgb.cast[0] = Object.assign({{}}, mgb.cast[0], {{ id: {json.dumps(setup["c720"])}, enabled: true, pal: 0 }});
                  mgb.cast[1] = Object.assign({{}}, mgb.cast[1], {{ id: {json.dumps(setup["cRyu"])}, enabled: true, pal: 0 }});
                  mugenSaveCast();
                  await mugenFightEnter({{ mode: 'training', cpuMode: 'stand', rhythmBonus: true, trainingHud: false, vs: false }});
                  window.__p84S1 = true;
                }})();
            """)
            s1_ready = c.wait_until(
                lambda: c.page_js("""
                    if (!window.__p84S1 || !mgb.fightOn) return null;
                    const cs = mgb.lib?.charState?.();
                    if (!cs || !cs[0]?.lastRect || !cs[1]?.lastRect || !cs[0].lastRect.h || !cs[1].lastRect.h) return null;
                    return { cs, fx: mgb.lib.sparkState(), smooth: mgb.lib.MG.blit?.smooth };
                """),
                timeout=12.0,
                desc="Scenario 1 kfm720 vs sf3_ryu ready on training_room_720",
            )
            h0, h1 = s1_ready["cs"][0]["lastRect"]["h"], s1_ready["cs"][1]["lastRect"]["h"]
            self.assertGreater(h0 / h1, 0.85)
            self.assertLess(h0 / h1, 1.18)
            self.assertLessEqual(abs(s1_ready["cs"][0]["lastRect"]["footY"] - s1_ready["cs"][1]["lastRect"]["footY"]), 2.5)
            self.assertEqual(s1_ready["cs"][1]["sem"]["projAct"], 1011)
            self.assertTrue(s1_ready["fx"]["hasFightFx"])
            self.assertEqual(s1_ready["smooth"], 0)

            # Fire SF3_Ryu Hadouken from P2 & spawn real FightFX heavy spark
            c.page_js("""
                mgb.lib.fightSetCpu('p2');
                mgb.fightCpu = 'p2';
                if (typeof mugenFightSyncHud === 'function') mugenFightSyncHud();
                mgb.lib.MG.chars[0].x = -76; mgb.lib.MG.chars[1].x = 76;
                mgb.lib.fightSetInput(1, { sp: true });
            """)
            ryu_proj = c.wait_until(
                lambda: c.page_js("""
                    const st = mgb.lib?.fightState?.();
                    const bl = mgb.lib?.MG?.blit?.kinds || {};
                    if (!st || st.projectiles < 1 || !(bl['proj-sprite'] > 0)) return null;
                    mgb.lib.fightSetInput(1, { sp: false });
                    mgb.lib.spawnSpark('heavy', { slot: 0, scale: 1.25 });
                    mugenTick(performance.now() + 20);
                    return { proj: st.projectiles, projBlit: bl['proj-sprite'], smooth: mgb.lib.MG.blit?.smooth, actNo: mgb.lib.MG.brawler.projectiles[0]?.actNo };
                """),
                timeout=6.0,
                desc="SF3_Ryu fires real .air Hadouken sprite",
            )
            self.assertEqual(ryu_proj["actNo"], 1011)
            self.assertEqual(ryu_proj["smooth"], 0)
            pathlib.Path("/tmp/pass84_720p_ryu_hadouken.png").write_bytes(base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"]))

            # 2. Zenan Bridge wide stage roam + Kung Fu Girl Beat Parry 700 vs KFM
            c.page_js(f"""
                window.__p84S2 = false;
                (async () => {{
                  mugenFightExit();
                  await mugenUse({json.dumps(setup["stZenan"])});
                  await mugenUseMotif({json.dumps(setup["mIke"])}, {{ quiet: true }});
                  mgb.cast[0] = Object.assign({{}}, mgb.cast[0], {{ id: {json.dumps(setup["cKfg"])}, enabled: true, pal: 0 }});
                  mgb.cast[1] = Object.assign({{}}, mgb.cast[1], {{ id: {json.dumps(setup["cKfm"])}, enabled: true, pal: 0 }});
                  mugenSaveCast();
                  await mugenFightEnter({{ mode: '2p', cpuMode: 'p2', rhythmBonus: true, trainingHud: false, vs: false }});
                  mgb.lib.MG.chars[0].x = 192; mgb.lib.MG.chars[1].x = 238;
                  window.__p84S2 = true;
                }})();
            """)
            s2_roam = c.wait_until(
                lambda: c.page_js("""
                    if (!window.__p84S2 || !mgb.fightOn) return null;
                    const st = mgb.lib?.fightState?.();
                    const b = mgb.lib?.fightBounds?.();
                    if (!st || !b || st.introTicks > 0 || b.right < 400 || st.f[1].x <= 190) return null;
                    return { b, p1x: st.f[0].x, p2x: st.f[1].x, kfgParry: mgb.lib.charState()[0]?.sem?.parry };
                """),
                timeout=12.0,
                desc="Scenario 2 zenan_bridge wide stage roam",
            )
            self.assertGreaterEqual(s2_roam["b"]["right"], 400)
            self.assertGreater(s2_roam["p2x"], 190)
            self.assertEqual(s2_roam["kfgParry"], 700)

            # Trigger Kung Fu Girl Beat Parry 700 vs KFM attack via real controller input state
            c.page_js("""
                mgb.lib.MG.chars[0].x = 200; mgb.lib.MG.chars[1].x = 236;
                mgFightCtrl.touch[0].grd = true;
                mgFightCtrl.touch[1].lp = true;
            """)
            s2_parry = c.wait_until(
                lambda: c.page_js("""
                    const st = mgb.lib?.fightState?.();
                    const cs0 = mgb.lib?.charState?.()?.[0];
                    if (!st || !cs0 || !st.popups.some(t => t.includes('PARRY'))) return null;
                    return { actNo: cs0.actNo, popups: st.popups, smooth: mgb.lib.MG.blit?.smooth };
                """),
                timeout=6.0,
                desc="Kung Fu Girl Beat Parry triggers action 700",
            )
            c.page_js("mgFightCtrl.touch[0].grd = false; mgFightCtrl.touch[1].lp = false;")
            self.assertEqual(s2_parry["actNo"], 700)
            self.assertEqual(s2_parry["smooth"], 0)
            pathlib.Path("/tmp/pass84_zenan_kfg_parry.png").write_bytes(base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"]))

            # 3. Black Omen Elevator tight arena + WinMUGEN announcer intro + Wall Bounce + Wakeup 5120
            c.page_js(f"""
                window.__p84S3 = false;
                (async () => {{
                  mugenFightExit();
                  await mugenUse({json.dumps(setup["stElev"])});
                  await mugenUseMotif({json.dumps(setup["mWin"])}, {{ quiet: true }});
                  mgb.cast[0] = Object.assign({{}}, mgb.cast[0], {{ id: {json.dumps(setup["cRyu"])}, enabled: true, pal: 0 }});
                  mgb.cast[1] = Object.assign({{}}, mgb.cast[1], {{ id: {json.dumps(setup["cKfg"])}, enabled: true, pal: 0 }});
                  mugenSaveCast();
                  await mugenFightEnter({{ mode: 'versus', cpuMode: 'stand', rhythmBonus: true, trainingHud: false, vs: false }});
                  window.__p84S3 = true;
                }})();
            """)
            intro_st = c.wait_until(
                lambda: c.page_js("""
                    if (!window.__p84S3 || !mgb.fightOn) return null;
                    const st = mgb.lib?.fightState?.();
                    const b = mgb.lib?.fightBounds?.();
                    if (!st || !b) return null;
                    return {
                      b, introTicks: st.introTicks, f0: st.f[0].state,
                      r1: mgb.lib.motifSndForRole('round1')?.key || null,
                      ft: mgb.lib.motifSndForRole('fight')?.key || null,
                    };
                """),
                timeout=12.0,
                desc="Scenario 3 black_omen_elevator ROUND 1 intro starts",
            )
            self.assertLessEqual(intro_st["b"]["right"], 155)
            self.assertTrue(intro_st["r1"] and intro_st["ft"])
            c.wait_until(lambda: c.page_js("const st = mgb.lib?.fightState?.(); return st && st.introTicks === 0;"), timeout=5.0, desc="Intro finishes into FIGHT!")

            # Corner wall bounce at tight Black Omen Elevator wall
            c.page_js("""
                mgb.lib.fightSetCpu('stand');
                const br = mgb.lib.fightBounds().right;
                mgb.lib.MG.chars[0].x = br - 52; mgb.lib.MG.chars[1].x = br - 10;
                window.__p84WakeObs = null;
                (function trackWake() {
                  if (!mgb.fightOn || window.__p84WakeObs) return;
                  const stW = mgb.lib?.fightState?.();
                  const cs1W = mgb.lib?.charState?.()?.[1];
                  if (stW && cs1W && stW.f[1].state === 'wakeup') {
                    window.__p84WakeObs = { state: stW.f[1].state, actNo: cs1W.actNo };
                    return;
                  }
                  requestAnimationFrame(trackWake);
                })();
                mgFightCtrl.touch[0].d = true; mgFightCtrl.touch[0].hp = true;
            """)
            wb_res = c.wait_until(
                lambda: c.page_js("""
                    const st = mgb.lib?.fightState?.();
                    if (!st || !st.popups.some(t => t.includes('WALL BOUNCE'))) return null;
                    mgFightCtrl.touch[0].d = false; mgFightCtrl.touch[0].hp = false;
                    return { popups: st.popups, p2x: st.f[1].x, smooth: mgb.lib.MG.blit?.smooth };
                """),
                timeout=5.0,
                desc="Black Omen Elevator tight wall bounce",
            )
            self.assertEqual(wb_res["smooth"], 0)
            pathlib.Path("/tmp/pass84_elevator_wallbounce.png").write_bytes(base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"]))

            wk_res = c.wait_until(
                lambda: c.page_js("""
                    if (window.__p84WakeObs) return window.__p84WakeObs;
                    const st = mgb.lib?.fightState?.();
                    const cs1 = mgb.lib?.charState?.()?.[1];
                    if (!st || !cs1 || st.f[1].state !== 'wakeup') return null;
                    return { state: st.f[1].state, actNo: cs1.actNo };
                """),
                timeout=5.0,
                desc="Kung Fu Girl plays wakeup action 5120",
            )
            self.assertEqual(wk_res["actNo"], 5120)

            # 4. Magus Castle + Broken98 + kfm720 vs Kung Fu Girl in Daycast light theme
            c.page_js(f"""
                window.__p84S4 = false;
                (async () => {{
                  mugenFightExit();
                  if (typeof applyTheme === 'function') applyTheme('daycast');
                  await mugenUse({json.dumps(setup["stMagus"])});
                  await mugenUseMotif({json.dumps(setup["mBrk"])}, {{ quiet: true }});
                  mgb.cast[0] = Object.assign({{}}, mgb.cast[0], {{ id: {json.dumps(setup["c720"])}, enabled: true, pal: 0 }});
                  mgb.cast[1] = Object.assign({{}}, mgb.cast[1], {{ id: {json.dumps(setup["cKfg"])}, enabled: true, pal: 0 }});
                  mugenSaveCast();
                  await mugenFightEnter({{ mode: 'training', cpuMode: 'stand', rhythmBonus: true, trainingHud: true, vs: false }});
                  mgb.lib.MG.chars[0].x = -36; mgb.lib.MG.chars[1].x = 28;
                  window.__p84S4 = true;
                }})();
            """)
            c.wait_until(
                lambda: c.page_js("""
                    if (!window.__p84S4 || !mgb.fightOn || document.body.dataset.theme !== 'daycast') return null;
                    const cs = mgb.lib?.charState?.();
                    if (!cs || !cs[0]?.lastRect?.h || !cs[1]?.lastRect?.h) return null;
                    mgb.lib.MG.chars[0].x = -24; mgb.lib.MG.chars[1].x = 24;
                    mgFightCtrl.touch[0].hp = true;
                    return true;
                """),
                timeout=12.0,
                desc="Scenario 4 magus_castle Daycast ready for Heavy",
            )
            s4_ok = c.wait_until(
                lambda: c.page_js("""
                    const b = mgb.lib?.fightBounds?.();
                    const st = mgb.lib?.fightState?.();
                    const cs = mgb.lib?.charState?.();
                    if (!b || !st || !cs || !cs[0]?.lastRect?.h || !cs[1]?.lastRect?.h) return null;
                    if (st.f[0].state !== 'attack' && st.f[1].hp >= 1000) return null;
                    return { b, r0: cs[0].lastRect, r1: cs[1].lastRect, hp1: st.f[1].hp, state0: st.f[0].state, smooth: mgb.lib.MG.blit?.smooth };
                """),
                timeout=6.0,
                desc="Scenario 4 KFM720 visible Heavy strike in Daycast light theme",
            )
            c.page_js("mgFightCtrl.touch[0].hp = false;")
            self.assertLessEqual(s4_ok["b"]["right"], 190)
            self.assertGreater(s4_ok["r0"]["w"], 20)
            self.assertGreater(s4_ok["r0"]["h"] / s4_ok["r1"]["h"], 0.85)
            self.assertLess(s4_ok["r0"]["h"] / s4_ok["r1"]["h"], 1.18)
            self.assertEqual(s4_ok["smooth"], 0)
            time.sleep(0.08)
            pathlib.Path("/tmp/pass84_magus_daycast.png").write_bytes(base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"]))

            # 5. 390x844 Mobile layout check with mixed 720p Training Room + kfm720 vs sf3_ryu
            c.page_js(f"""
                window.__p84S5 = false;
                (async () => {{
                  mugenFightExit();
                  if (typeof applyTheme === 'function') applyTheme('steel');
                  await mugenUse({json.dumps(setup["st720"])});
                  await mugenUseMotif({json.dumps(setup["mIke"])}, {{ quiet: true }});
                  mgb.cast[0] = Object.assign({{}}, mgb.cast[0], {{ id: {json.dumps(setup["cRyu"])}, enabled: true, pal: 0 }});
                  mgb.cast[1] = Object.assign({{}}, mgb.cast[1], {{ id: {json.dumps(setup["c720"])}, enabled: true, pal: 0 }});
                  mugenSaveCast();
                  await mugenFightEnter({{ mode: 'training', cpuMode: 'stand', rhythmBonus: true, trainingHud: false, vs: false }});
                  window.__p84S5 = true;
                }})();
            """)
            c.cmd("WebDriver:SetWindowRect", {"width": 390, "height": 844})
            c.page_js("mgb.fightShowPad = null; window.dispatchEvent(new Event('resize')); mugenFightSyncHud();")
            s5_mob = c.wait_until(
                lambda: c.page_js("""
                    if (!window.__p84S5 || !mgb.fightOn || window.innerWidth > 410) return null;
                    const pad = document.querySelector('#mgf_pad');
                    const cs = mgb.lib?.charState?.();
                    if (!pad || pad.hidden || !cs || !cs[0]?.lastRect?.h || !cs[1]?.lastRect?.h) return null;
                    mgFightCtrl.touch[0].lp = true;
                    mugenTick(performance.now() + 20);
                    return {
                      scrollW: document.documentElement.scrollWidth,
                      winW: window.innerWidth,
                      r0: cs[0].lastRect,
                      r1: cs[1].lastRect,
                      smooth: mgb.lib.MG.blit?.smooth,
                    };
                """),
                timeout=12.0,
                desc="Scenario 5 mobile 390x844 on training_room_720",
            )
            c.page_js("mgFightCtrl.touch[0].lp = false;")
            self.assertLessEqual(s5_mob["scrollW"], s5_mob["winW"] + 1)
            self.assertGreaterEqual(s5_mob["r0"]["footX"], 20)
            self.assertLessEqual(s5_mob["r1"]["footX"], s5_mob["winW"] - 20)
            self.assertEqual(s5_mob["smooth"], 0)
            pathlib.Path("/tmp/pass84_mobile_real_390.png").write_bytes(base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"]))

            c.page_js("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));")
            c.wait_until(lambda: c.page_js("return !mgb.fightOn && !document.body.classList.contains('mgfight');"), timeout=5.0, desc="Pass 84 Escape exits cleanly")
            self.assertEqual(c.eval_js("return window.__p84Errors;"), [])
        finally:
            try:
                asset_srv.shutdown()
                asset_srv.server_close()
                asset_thread.join(timeout=2)
            except Exception:
                pass
            try:
                c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
            except Exception:
                pass
            try:
                c.page_js(f"""
                    window.__p84Clean = false;
                    (async () => {{
                      try {{ if (typeof mugenFightExit === 'function' && mgb.fightOn) mugenFightExit(); }} catch {{}}
                      try {{ bgUse('milk'); setWall(false); }} catch {{}}
                      if (typeof applyTheme === 'function') applyTheme('steel');
                      if (typeof kvDb === 'function') {{
                        for (const s of {json.dumps(kv_stages)}) await kvDb('del', 'mugen:' + s);
                        for (const ch of {json.dumps(kv_chars)}) await kvDb('del', 'mugenchar:' + ch);
                        for (const m of {json.dumps(kv_motifs)}) await kvDb('del', 'mugenmotif:' + m);
                      }}
                      mgb.list = []; mgb.charList = []; mgb.motifList = []; mgb.motifName = ''; mgb.motifData = null;
                      mgb.selectRoster = null; mgb.portThumbCache?.clear?.();
                      for (const k of [
                        'ra_mgcrt','ra_mgcast','ra_mgchars','ra_mglist','ra_mgsfx','ra_mgmotif','ra_mgmotiflist','ra_mgmotifname',
                        'ra_mgframe','ra_mgvoff','ra_mgsway','ra_mgbright','ra_mgstage','ra_bg','ra_mgvs','ra_mgfight','ra_mgroster'
                      ]) localStorage.removeItem(k);
                    }})().finally(() => {{ window.__p84Clean = true; }});
                """)
                c.wait_until(lambda: c.eval_js("return window.__p84Clean;"), timeout=8.0, desc="Pass 84 cleanup")
            except Exception:
                pass

    def test_pass85_dayfight_desk_daybet_and_select_visual_qa(self):
        assets_root = _mugen_assets_root()
        if assets_root is None:
            self.skipTest("External M.U.G.E.N. test assets dir not set (DAYAMP_MUGEN_ASSETS_DIR)")
        req_assets = [
            assets_root / "zips" / "stages" / "training_room_720.zip",
            assets_root / "zips" / "stages" / "zenan_bridge.zip",
            assets_root / "zips" / "stages" / "magus_castle.zip",
            assets_root / "zips" / "stages" / "black_omen_elevator.zip",
            assets_root / "zips" / "chars" / "sf3_ryu.zip",
            assets_root / "zips" / "chars" / "kung_fu_girl.zip",
            assets_root / "zips" / "chars" / "kfm720.zip",
            assets_root / "zips" / "chars" / "kfm.zip",
            assets_root / "zips" / "skins" / "ikemen1_fight_motif.zip",
            assets_root / "zips" / "skins" / "broken98_lifebar_skin.zip",
        ]
        for p in req_assets:
            self.assertTrue(p.is_file(), f"Missing external test asset: {p}")

        import http.server

        class _AssetHandler(http.server.SimpleHTTPRequestHandler):
            def __init__(self, *args, **kwargs):
                super().__init__(*args, directory=str(assets_root), **kwargs)
            def end_headers(self):
                self.send_header("Access-Control-Allow-Origin", "*")
                super().end_headers()
            def log_message(self, *args):
                pass

        asset_srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), _AssetHandler)
        asset_port = asset_srv.server_address[1]
        asset_thread = threading.Thread(target=asset_srv.serve_forever, daemon=True)
        asset_thread.start()

        c = self.client
        c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
        c.navigate(f"http://127.0.0.1:{self.srv_port}/")
        c.wait_until(
            lambda: c.page_js("return typeof mugenFightEnter === 'function' && typeof mugenStartDayBet === 'function' && typeof mugenArcadeSelectOpen === 'function';"),
            timeout=15.0,
            desc="Pass 85 app boot",
        )
        c.page_js("window.__p85Errors = []; window.addEventListener('error', e => window.__p85Errors.push(e.message || String(e))); window.addEventListener('unhandledrejection', e => window.__p85Errors.push(String(e.reason)));")
        for _ in range(3):
            if not c.eval_js("return !!document.querySelector('#setup')?.classList.contains('show');"):
                break
            c.eval_js("document.querySelector('#cl')?.click();")

        kv_stages, kv_chars, kv_motifs = [], [], []
        try:
            asset_base = f"http://127.0.0.1:{asset_port}"
            c.page_js(f"""
                window.__p85Setup = null;
                window.__p85Err = null;
                (async () => {{
                  const base = {json.dumps(asset_base)};
                  const fetchFile = async (rel) => {{
                    const r = await fetch(base + '/' + rel);
                    if (!r.ok) throw new Error('HTTP ' + r.status + ' for ' + rel);
                    const b = await r.blob();
                    return new File([b], rel.split('/').pop(), {{ type: 'application/zip' }});
                  }};
                  await mugenAddZip(await fetchFile('zips/stages/training_room_720.zip'), false);
                  const st720 = mgb.name;
                  await mugenAddZip(await fetchFile('zips/stages/zenan_bridge.zip'), false);
                  const stZenan = mgb.name;
                  await mugenAddZip(await fetchFile('zips/stages/magus_castle.zip'), false);
                  const stMagus = mgb.name;
                  await mugenAddZip(await fetchFile('zips/stages/black_omen_elevator.zip'), false);
                  const stElev = mgb.name;
                  const cRyu = (await mugenCharAddZip(await fetchFile('zips/chars/sf3_ryu.zip'), 0))?.name;
                  const c720 = (await mugenCharAddZip(await fetchFile('zips/chars/kfm720.zip'), 1))?.name;
                  const cKfg = (await mugenCharAddZip(await fetchFile('zips/chars/kung_fu_girl.zip'), 0))?.name;
                  const cKfm = (await mugenCharAddZip(await fetchFile('zips/chars/kfm.zip'), 1))?.name;
                  const mIke = (await mugenMotifAddZip(await fetchFile('zips/skins/ikemen1_fight_motif.zip')))?.name;
                  const mBrk = (await mugenMotifAddZip(await fetchFile('zips/skins/broken98_lifebar_skin.zip')))?.name;
                  window.__p85Setup = {{
                    st720, stZenan, stMagus, stElev, cRyu, c720, cKfg, cKfm, mIke, mBrk,
                    allStages: [...(mgb.list || [])],
                    allChars: [...(mgb.charList || [])],
                    allMotifs: [...(mgb.motifList || [])],
                  }};
                }})().catch(e => {{ window.__p85Err = String(e && e.stack || e); }});
            """)
            setup = c.wait_until(
                lambda: c.page_js("""
                    if (window.__p85Err) throw new Error(window.__p85Err);
                    return window.__p85Setup;
                """),
                timeout=45.0,
                desc="Import real MUGEN assets for Pass 85",
            )
            kv_stages = setup["allStages"]
            kv_chars = setup["allChars"]
            kv_motifs = setup["allMotifs"]
            for k in ("st720", "stZenan", "stMagus", "stElev", "cRyu", "c720", "cKfg", "cKfm", "mIke", "mBrk"):
                self.assertTrue(setup[k], f"Expected {k} to import cleanly")

            # 1. Desk-level Combo Lab Reel (SF3_Ryu vs KFM720 on training_room_720)
            c.page_js(f"""
                window.__p85S1 = false;
                (async () => {{
                  await mugenUse({json.dumps(setup["st720"])});
                  await mugenUseMotif({json.dumps(setup["mIke"])}, {{ quiet: true }});
                  mgb.cast[0] = Object.assign({{}}, mgb.cast[0], {{ id: {json.dumps(setup["cRyu"])}, enabled: true, pal: 0 }});
                  mgb.cast[1] = Object.assign({{}}, mgb.cast[1], {{ id: {json.dumps(setup["c720"])}, enabled: true, pal: 0 }});
                  mugenSaveCast();
                  await mugenFightEnter({{ mode: 'training', cpuMode: 'stand', trainingHud: true, rhythmBonus: true, vs: false }});
                  mgb.lib.fightStartComboDemo(2, {{ loop: true }});
                  mugenFightSyncHud();
                  window.__p85S1 = true;
                }})().catch(e => {{ window.__p85Err = String(e && e.stack || e); }});
            """)
            s1_reel = c.wait_until(
                lambda: c.page_js("""
                    if (window.__p85Err) throw new Error(window.__p85Err);
                    if (!window.__p85S1 || !mgb.fightOn) return null;
                    const st = mgb.lib?.fightState?.();
                    const cs = mgb.lib?.charState?.();
                    window.__p85S1Dbg = { tick: st?.tick, c0: st?.f?.[0]?.comboCount, st0: st?.f?.[0]?.state, step: st?.comboLab?.stepIdx, lr: cs?.[0]?.lastRect?.h, sem0: cs?.[0]?.sem?.heavy };
                    if (!st || !cs || !cs[0]?.lastRect?.h || st.f[0].comboCount < 3 || st.comboLab.stepIdx < 3) return null;
                    return { combo: st.f[0].comboCount, dmg: st.f[0].comboDamage, step: st.comboLab.stepIdx, cnsMoves: cs[1]?.cnsMoveCount, smooth: mgb.lib.MG.blit?.smooth };
                """),
                timeout=12.0,
                desc="Desk Combo Showcase Reel hits >= 3 combo with input tape & trial card",
            )
            self.assertGreaterEqual(s1_reel["combo"], 3)
            self.assertGreater(s1_reel["cnsMoves"], 5)
            self.assertEqual(s1_reel["smooth"], 0)
            pathlib.Path("/tmp/pass85_desk_combo_reel.png").write_bytes(base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"]))

            # 2. DayBet! Exhibition CPU-vs-CPU match (Kung Fu Girl vs SF3_Ryu on zenan_bridge)
            c.page_js(f"""
                window.__p85S2 = false;
                (async () => {{
                  mugenFightExit();
                  await mugenUse({json.dumps(setup["stZenan"])});
                  await mugenUseMotif({json.dumps(setup["mIke"])}, {{ quiet: true }});
                  mgb.cast[0] = Object.assign({{}}, mgb.cast[0], {{ id: {json.dumps(setup["cKfg"])}, enabled: true, pal: 0 }});
                  mgb.cast[1] = Object.assign({{}}, mgb.cast[1], {{ id: {json.dumps(setup["cRyu"])}, enabled: true, pal: 0 }});
                  mugenSaveCast();
                  await mugenStartDayBet({{ keepCast: true, keepMatch: true, noVs: true, betMs: 60000 }});
                  window.__p85S2 = true;
                }})();
            """)
            c.wait_until(
                lambda: c.page_js("return window.__p85S2 && mgb.fightOn && !document.querySelector('#mgf_bet')?.hidden;"),
                timeout=12.0,
                desc="DayBet Exhibition betting HUD visible",
            )
            c.page_js("""
                document.querySelector('#mgf_bet button[data-w="250"]')?.click();
                document.querySelector('#mgf_bet_p1')?.click();
                document.querySelector('#mgf_bet_go')?.click();
            """)
            s2_live = c.wait_until(
                lambda: c.page_js("""
                    const st = mgb.lib?.fightState?.();
                    if (!st || st.introTicks > 0 || (st.f[0].hp >= 1000 && st.f[1].hp >= 1000)) return null;
                    return {
                      hp0: st.f[0].hp, hp1: st.f[1].hp,
                      pick: mgb.daybet.pick, wager: mgb.daybet.wager, phase: mgb.daybet.phase,
                      smooth: mgb.lib.MG.blit?.smooth,
                      betText: document.querySelector('#mgf_bet_bal')?.textContent || '',
                    };
                """),
                timeout=14.0,
                desc="DayBet Exhibition live CPU-vs-CPU deals real damage",
            )
            self.assertEqual(s2_live["pick"], 0)
            self.assertEqual(s2_live["wager"], 250)
            self.assertEqual(s2_live["phase"], "live")
            self.assertEqual(s2_live["smooth"], 0)
            pathlib.Path("/tmp/pass85_daybet_exhibition.png").write_bytes(base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"]))

            # 3. Seamless Widescreen Magus Castle edge fill (opaque sky behind foreground trees)
            c.page_js(f"""
                window.__p85S3 = false;
                (async () => {{
                  mugenFightExit();
                  await mugenUse({json.dumps(setup["stMagus"])});
                  await mugenUseMotif({json.dumps(setup["mBrk"])}, {{ quiet: true }});
                  mgb.cast[0] = Object.assign({{}}, mgb.cast[0], {{ id: {json.dumps(setup["c720"])}, enabled: true, pal: 0 }});
                  mgb.cast[1] = Object.assign({{}}, mgb.cast[1], {{ id: {json.dumps(setup["cKfg"])}, enabled: true, pal: 0 }});
                  mugenSaveCast();
                  await mugenFightEnter({{ mode: 'training', cpuMode: 'stand', rhythmBonus: true, trainingHud: false, vs: false }});
                  window.__p85S3 = true;
                }})();
            """)
            s3_mag = c.wait_until(
                lambda: c.page_js("""
                    if (!window.__p85S3 || !mgb.fightOn) return null;
                    const cs = mgb.lib?.charState?.();
                    const elems = mgb.lib?.MG?.stage?.elems || [];
                    if (!cs || !cs[0]?.lastRect?.h || !cs[1]?.lastRect?.h || !elems.length) return null;
                    return {
                      r0: cs[0].lastRect, r1: cs[1].lastRect,
                      hasOpaque: elems.some(e => e.coverOpaque),
                      hasMasked: elems.some(e => e.cover && !e.coverOpaque),
                      smooth: mgb.lib.MG.blit?.smooth,
                    };
                """),
                timeout=12.0,
                desc="Widescreen Magus Castle opaque sky side fill",
            )
            self.assertTrue(s3_mag["hasOpaque"])
            self.assertEqual(s3_mag["smooth"], 0)
            pathlib.Path("/tmp/pass85_widescreen_magus.png").write_bytes(base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"]))

            # 4 & 5. Animated Arcade Character Select (Dark & Daycast light theme with real 9000,1 portraits + palette switch)
            c.page_js("window.__p85Sel = false; (async () => { await mugenArcadeSelectOpen(); window.__p85Sel = true; })();")
            sel_ok = c.wait_until(
                lambda: c.page_js("""
                    if (!window.__p85Sel) return null;
                    const im0 = document.querySelector('#mgf_sel_img0');
                    const im1 = document.querySelector('#mgf_sel_img1');
                    if (!im0 || !im1 || im0.hidden || im1.hidden || !im0.complete || !im1.complete || im0.naturalWidth < 10) return null;
                    return { w0: im0.naturalWidth, w1: im1.naturalWidth, tiles: document.querySelectorAll('.mgf_sel_rtile').length };
                """),
                timeout=10.0,
                desc="Arcade Select opens with real 9000,1 portraits",
            )
            self.assertGreater(sel_ok["w0"], 10)
            c.page_js("document.querySelector('#mgf_sel_pal1n')?.click();")
            time.sleep(0.15)
            pathlib.Path("/tmp/pass85_arcade_select_dark.png").write_bytes(base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"]))

            c.page_js("if (typeof applyTheme === 'function') applyTheme('daycast');")
            c.wait_until(lambda: c.page_js("return document.body.dataset.theme === 'daycast';"), timeout=5.0, desc="Daycast theme active on Arcade Select")
            time.sleep(0.12)
            pathlib.Path("/tmp/pass85_arcade_select_daycast.png").write_bytes(base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"]))

            # 6. Mobile 390x844 DayBet! Exhibition layout check
            c.page_js("""
                if (typeof applyTheme === 'function') applyTheme('steel');
                document.querySelector('#mgf_sel_modes button[data-sm="exhibition"]')?.click();
                window.__p85Mob = false;
                document.querySelector('#mgf_sel_go')?.click();
            """)
            c.cmd("WebDriver:SetWindowRect", {"width": 390, "height": 844})
            c.page_js("mgb.fightShowPad = false; window.dispatchEvent(new Event('resize')); mugenFightSyncHud();")
            s6_mob = c.wait_until(
                lambda: c.page_js("""
                    if (!mgb.fightOn || mgb.fightMode !== 'exhibition' || window.innerWidth > 410) return null;
                    const bet = document.querySelector('#mgf_bet');
                    const cs = mgb.lib?.charState?.();
                    if (!bet || bet.hidden || !cs || !cs[0]?.lastRect?.h || !cs[1]?.lastRect?.h) return null;
                    return {
                      scrollW: document.documentElement.scrollWidth,
                      winW: window.innerWidth,
                      r0: cs[0].lastRect, r1: cs[1].lastRect,
                      smooth: mgb.lib.MG.blit?.smooth,
                    };
                """),
                timeout=12.0,
                desc="Mobile 390x844 DayBet Exhibition layout",
            )
            self.assertLessEqual(s6_mob["scrollW"], s6_mob["winW"] + 1)
            self.assertGreaterEqual(s6_mob["r0"]["footX"], 16)
            self.assertLessEqual(s6_mob["r1"]["footX"], s6_mob["winW"] - 16)
            self.assertEqual(s6_mob["smooth"], 0)
            pathlib.Path("/tmp/pass85_mobile_daybet_390.png").write_bytes(base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"]))

            c.page_js("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));")
            c.wait_until(lambda: c.page_js("return !mgb.fightOn && !document.body.classList.contains('mgfight');"), timeout=5.0, desc="Pass 85 Escape exits cleanly")
            self.assertEqual(c.eval_js("return window.__p85Errors;"), [])
        finally:
            try:
                asset_srv.shutdown()
                asset_srv.server_close()
                asset_thread.join(timeout=2)
            except Exception:
                pass
            try:
                c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
            except Exception:
                pass
            try:
                c.page_js(f"""
                    window.__p85Clean = false;
                    (async () => {{
                      try {{ if (typeof mugenArcadeSelectClose === 'function') mugenArcadeSelectClose(); }} catch {{}}
                      try {{ if (typeof mugenFightExit === 'function' && mgb.fightOn) mugenFightExit(); }} catch {{}}
                      try {{ bgUse('milk'); setWall(false); }} catch {{}}
                      if (typeof applyTheme === 'function') applyTheme('steel');
                      if (typeof kvDb === 'function') {{
                        for (const s of {json.dumps(kv_stages)}) await kvDb('del', 'mugen:' + s);
                        for (const ch of {json.dumps(kv_chars)}) await kvDb('del', 'mugenchar:' + ch);
                        for (const m of {json.dumps(kv_motifs)}) await kvDb('del', 'mugenmotif:' + m);
                      }}
                      mgb.list = []; mgb.charList = []; mgb.motifList = []; mgb.motifName = ''; mgb.motifData = null;
                      mgb.selectRoster = null; mgb.portThumbCache?.clear?.();
                      for (const k of [
                        'ra_mgcrt','ra_mgcast','ra_mgchars','ra_mglist','ra_mgsfx','ra_mgmotif','ra_mgmotiflist','ra_mgmotifname',
                        'ra_mgframe','ra_mgvoff','ra_mgsway','ra_mgbright','ra_mgstage','ra_bg','ra_mgvs','ra_mgfight','ra_mgroster'
                      ]) localStorage.removeItem(k);
                    }})().finally(() => {{ window.__p85Clean = true; }});
                """)
                c.wait_until(lambda: c.eval_js("return window.__p85Clean;"), timeout=8.0, desc="Pass 85 cleanup")
            except Exception:
                pass

    def test_pass86_dayfight_audio_lab_tournament_and_twitch_channel_points_e2e(self):
        import base64, http.server
        assets_root = _mugen_assets_root()
        if assets_root is None:
            self.skipTest("External M.U.G.E.N. test assets dir not set (DAYAMP_MUGEN_ASSETS_DIR)")
        req_assets = [
            assets_root / "zips" / "stages" / "training_room_720.zip",
            assets_root / "zips" / "stages" / "zenan_bridge.zip",
            assets_root / "zips" / "stages" / "magus_castle.zip",
            assets_root / "zips" / "stages" / "black_omen_elevator.zip",
            assets_root / "zips" / "chars" / "sf3_ryu.zip",
            assets_root / "zips" / "chars" / "kung_fu_girl.zip",
            assets_root / "zips" / "chars" / "kfm720.zip",
            assets_root / "zips" / "chars" / "kfm.zip",
            assets_root / "zips" / "skins" / "ikemen1_fight_motif.zip",
        ]
        for p in req_assets:
            self.assertTrue(p.is_file(), f"Missing external test asset: {p}")

        class _AssetHandler86(http.server.SimpleHTTPRequestHandler):
            def __init__(self, *args, **kwargs):
                super().__init__(*args, directory=str(assets_root), **kwargs)
            def end_headers(self):
                self.send_header("Access-Control-Allow-Origin", "*")
                super().end_headers()
            def log_message(self, *args):
                pass

        asset_srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), _AssetHandler86)
        asset_port = asset_srv.server_address[1]
        asset_thread = threading.Thread(target=asset_srv.serve_forever, daemon=True)
        asset_thread.start()

        c = self.client
        c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
        c.navigate(f"http://127.0.0.1:{self.srv_port}/")
        c.wait_until(
            lambda: c.page_js(
                "return typeof mugenFightEnter === 'function' && typeof mugenStartDayBetTournament === 'function' "
                "&& typeof twitchShow === 'object' && typeof twitchShow.simulateRedemption === 'function' "
                "&& typeof jeopardyOpen === 'function' && typeof whoselineOpen === 'function';"
            ),
            timeout=15.0,
            desc="Pass 86 app boot",
        )
        c.page_js(
            "window.__p86Errors = [];"
            "window.addEventListener('error', e => window.__p86Errors.push(e.message || String(e)));"
            "window.addEventListener('unhandledrejection', e => window.__p86Errors.push(String(e.reason)));"
        )
        for _ in range(3):
            if not c.eval_js("return !!document.querySelector('#setup')?.classList.contains('show');"):
                break
            c.eval_js("document.querySelector('#cl')?.click();")

        kv_stages, kv_chars, kv_motifs = [], [], []
        try:
            asset_base = f"http://127.0.0.1:{asset_port}"
            c.page_js(f"""
                window.__p86Setup = null;
                window.__p86Err = null;
                (async () => {{
                  const base = {json.dumps(asset_base)};
                  const fetchFile = async (rel) => {{
                    const r = await fetch(base + '/' + rel);
                    if (!r.ok) throw new Error('HTTP ' + r.status + ' for ' + rel);
                    const b = await r.blob();
                    return new File([b], rel.split('/').pop(), {{ type: 'application/zip' }});
                  }};
                  await mugenAddZip(await fetchFile('zips/stages/training_room_720.zip'), false);
                  const st720 = mgb.name;
                  await mugenAddZip(await fetchFile('zips/stages/zenan_bridge.zip'), false);
                  const stZenan = mgb.name;
                  await mugenAddZip(await fetchFile('zips/stages/magus_castle.zip'), false);
                  const stMagus = mgb.name;
                  await mugenAddZip(await fetchFile('zips/stages/black_omen_elevator.zip'), false);
                  const stElev = mgb.name;
                  const cRyu = (await mugenCharAddZip(await fetchFile('zips/chars/sf3_ryu.zip'), 0))?.name;
                  const c720 = (await mugenCharAddZip(await fetchFile('zips/chars/kfm720.zip'), 1))?.name;
                  const cKfg = (await mugenCharAddZip(await fetchFile('zips/chars/kung_fu_girl.zip'), 0))?.name;
                  const cKfm = (await mugenCharAddZip(await fetchFile('zips/chars/kfm.zip'), 1))?.name;
                  const mIke = (await mugenMotifAddZip(await fetchFile('zips/skins/ikemen1_fight_motif.zip')))?.name;
                  window.__p86Setup = {{
                    st720, stZenan, stMagus, stElev, cRyu, c720, cKfg, cKfm, mIke,
                    allStages: [...(mgb.list || [])],
                    allChars: [...(mgb.charList || [])],
                    allMotifs: [...(mgb.motifList || [])],
                  }};
                }})().catch(e => {{ window.__p86Err = String(e && e.stack || e); }});
            """)
            setup = c.wait_until(
                lambda: c.page_js("""
                    if (window.__p86Err) throw new Error(window.__p86Err);
                    return window.__p86Setup;
                """),
                timeout=45.0,
                desc="Import real MUGEN assets for Pass 86",
            )
            kv_stages = setup["allStages"]
            kv_chars = setup["allChars"]
            kv_motifs = setup["allMotifs"]
            for k in ("st720", "stZenan", "cRyu", "c720", "cKfg", "cKfm", "mIke"):
                self.assertTrue(setup[k], f"Expected {k} to import")

            # 1. Training Lab: PlaySnd metadata + Frame Advantage Bar + Dummy Record/Play/Reversal + Recipe JSON round-trip
            c.page_js(f"""
                window.__p86S1 = false;
                (async () => {{
                  await mugenUse({json.dumps(setup["st720"])});
                  await mugenUseMotif({json.dumps(setup["mIke"])}, {{ quiet: true }});
                  mgb.cast[0] = Object.assign({{}}, mgb.cast[0], {{ id: {json.dumps(setup["cRyu"])}, enabled: true, pal: 0 }});
                  mgb.cast[1] = Object.assign({{}}, mgb.cast[1], {{ id: {json.dumps(setup["c720"])}, enabled: true, pal: 0 }});
                  mugenSaveCast();
                  await mugenFightEnter({{ mode: 'training', cpuMode: 'stand', trainingHud: true, rhythmBonus: true, vs: false }});
                  mgb.lib.MG.chars[0].x = -16; mgb.lib.MG.chars[1].x = 16;
                  mgFightCtrl.touch[0].hp = true;
                  setTimeout(() => {{ mgFightCtrl.touch[0].hp = false; }}, 120);
                  window.__p86S1 = true;
                }})().catch(e => {{ window.__p86Err = String(e && e.stack || e); }});
            """)
            c.wait_until(
                lambda: c.page_js("""
                    if (window.__p86Err) throw new Error(window.__p86Err);
                    const st = mgb.lib?.fightState?.();
                    return window.__p86S1 && st?.frameData?.label ? st.frameData : null;
                """),
                timeout=12.0,
                desc="Frame Advantage Bar updates on strike in Training Lab",
            )
            lab_res = c.page_js("""
                const ch0 = mgb.lib.MG.chars[0];
                let sndTotal = 0;
                if (ch0?.cnsMoves) ch0.cnsMoves.forEach(m => { if (Array.isArray(m.snds)) sndTotal += m.snds.length; });
                document.querySelector('#mgf_reel')?.click();
                document.querySelector('#mgf_dum_rec')?.click();
                mgFightCtrl.touch[0].l = true;
                mgFightCtrl.touch[0].lp = true;
                setTimeout(() => {
                  mgFightCtrl.touch[0].l = false;
                  mgFightCtrl.touch[0].lp = false;
                }, 100);
                setTimeout(() => {
                  mgFightCtrl.touch[0].hp = true;
                  setTimeout(() => { mgFightCtrl.touch[0].hp = false; }, 90);
                }, 150);
                setTimeout(() => document.querySelector('#mgf_dum_rec')?.click(), 300);
                setTimeout(() => {
                  document.querySelector('#mgf_dum_play')?.click();
                  document.querySelector('#mgf_dum_rev')?.click();
                  window.__p86DumDone = true;
                }, 400);
                return { sndTotal, smooth: mgb.lib.MG.blit?.smooth };
            """)
            self.assertGreater(lab_res["sndTotal"], 0)
            self.assertEqual(lab_res["smooth"], 0)
            c.wait_until(
                lambda: c.page_js("const dl = mgb.lib?.fightState?.()?.dummyLab; return window.__p86DumDone && dl?.playActive && dl.frameCount > 0 && dl.reversal !== 'off';"),
                timeout=8.0,
                desc="Dummy Lab playback & reversal trainer active",
            )
            c.page_js("""
                document.querySelector('#mgf_rec_exp')?.click();
                const io = document.querySelector('#mgf_recipe_io');
                if (io && io.value) {
                  const obj = JSON.parse(io.value);
                  obj.name = 'Pass86 Desk Combo';
                  io.value = JSON.stringify(obj);
                  document.querySelector('#mgf_rec_imp')?.click();
                }
                mgb.lib.MG.chars[0].x = -16; mgb.lib.MG.chars[1].x = 16;
                mgFightCtrl.touch[0].hp = true;
                setTimeout(() => { mgFightCtrl.touch[0].hp = false; }, 120);
            """)
            c.wait_until(
                lambda: c.page_js("const st = mgb.lib?.fightState?.(); return !!st?.frameData?.label && !!st?.comboLab?.trials?.some(t => t.name === 'Pass86 Desk Combo');"),
                timeout=8.0,
                desc="Combo Recipe JSON import & Frame Advantage Bar active",
            )
            pathlib.Path("/tmp/pass86_lab_frame_dummy_recipe.png").write_bytes(base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"]))
            c.page_js("document.querySelector('#mgf_reel')?.click();")

            # 2. DayFight! Twitch Channel Points drawer + XSS-safe banner toast + +500 Meter & Force Taunt
            c.page_js("""
                document.querySelector('#mgf_twitch')?.click();
                const si = document.querySelector('#tw_cp_sim_input');
                if (si) si.value = '<img src=x onerror=alert(1)> Hadouken!';
                document.querySelector('#tw_sim_meter')?.click();
                document.querySelector('#tw_sim_taunt')?.click();
            """)
            cp_df = c.wait_until(
                lambda: c.page_js("""
                    const t = document.querySelector('#tw_cp_toast');
                    const st = mgb.lib?.fightState?.();
                    if (!t || t.hidden || !st || st.f[0].superMeter < 450) return null;
                    return {
                      toast: t.textContent || '',
                      childTags: t.children.length,
                      meter: st.f[0].superMeter,
                      twPopHidden: document.querySelector('#mgf_tw_pop')?.hidden,
                      smooth: mgb.lib.MG.blit?.smooth,
                    };
                """),
                timeout=8.0,
                desc="DayFight Channel Points toast & meter applied safely",
            )
            self.assertIn("Hadouken!", cp_df["toast"])
            self.assertNotIn("<img", cp_df["toast"])
            self.assertEqual(cp_df["childTags"], 0)
            self.assertEqual(cp_df["twPopHidden"], False)
            self.assertEqual(cp_df["smooth"], 0)
            pathlib.Path("/tmp/pass86_dayfight_twitch_cp.png").write_bytes(base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"]))

            # 3. DayBet! Top-8 Auto-Tournament & Bracket + Crowd Pot Hype
            c.page_js(f"""
                window.__p86S3 = false;
                (async () => {{
                  mugenFightExit();
                  await mugenUse({json.dumps(setup["stZenan"])});
                  await mugenStartDayBetTournament({{ noVs: true, betMs: 60000 }});
                  document.querySelector('#mgf_bet_brk')?.click();
                  twitchShow.simulateRedemption({{
                    displayName: 'TournamentFan',
                    userInput: 'Grand Finals Hype!',
                    title: 'DayBet Crowd Pot',
                    cost: 600,
                    action: 'bet_hype',
                    value: 250,
                  }});
                  window.__p86S3 = true;
                }})().catch(e => {{ window.__p86Err = String(e && e.stack || e); }});
            """)
            s3_trn = c.wait_until(
                lambda: c.page_js("""
                    if (window.__p86Err) throw new Error(window.__p86Err);
                    const bp = document.querySelector('#mgf_bracket_pop');
                    if (!window.__p86S3 || !mgb.fightOn || !mgb.daybet?.tournament || !bp || bp.hidden) return null;
                    return {
                      text: bp.textContent || '',
                      pot: mgb.daybet.crowdPot,
                      betBal: document.querySelector('#mgf_bet_bal')?.textContent || '',
                      smooth: mgb.lib.MG.blit?.smooth,
                    };
                """),
                timeout=12.0,
                desc="DayBet Top-8 Tournament bracket and crowd pot visible",
            )
            self.assertIn("QUARTERFINALS", s3_trn["text"])
            self.assertIn("GRAND FINALS", s3_trn["text"])
            self.assertGreaterEqual(s3_trn["pot"], 250)
            self.assertEqual(s3_trn["smooth"], 0)
            pathlib.Path("/tmp/pass86_daybet_tournament_bracket.png").write_bytes(base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"]))

            # 4. Daycast light theme: Daypardy! + Channel Points (1M Fake Pts + 50/50 Hint + Fighter Clash)
            c.page_js("""
                mugenFightExit();
                applyTheme('daycast');
                jeopardyOpen('classic');
            """)
            c.wait_until(lambda: c.page_js("return !!document.querySelector('#jp_grid .jp_tile');"), timeout=6.0, desc="Daypardy grid mounted")
            c.page_js("""
                document.querySelector('#jp_grid .jp_tile')?.click();
                const dd = document.querySelector('#jp_dd_box');
                if (dd && !dd.hidden) document.querySelector('#jp_wager_go')?.click();
            """)
            c.wait_until(lambda: c.page_js("return !!document.querySelector('#jp_choices button');"), timeout=5.0, desc="Daypardy clue open")
            c.page_js("""
                twitchShow.simulateRedemption({ displayName: 'CastVIP', userInput: 'Light Mode Gag', title: '1M Meaningless Points', cost: 1000, action: 'points_gag', value: 1000000 });
                twitchShow.simulateRedemption({ displayName: 'CastVIP', userInput: '', title: '50/50 Hint', cost: 450, action: 'song_hint' });
                twitchShow.simulateRedemption({ displayName: 'CastVIP', userInput: 'sf3', title: 'Fighter Clash', cost: 500, action: 'fighter', value: 'clash' });
            """)
            s4_jp = c.wait_until(
                lambda: c.page_js("""
                    const t = document.querySelector('#tw_cp_toast');
                    const elim = document.querySelectorAll('#jp_choices button[data-elim="1"]').length;
                    if (!t || t.hidden || elim < 1) return null;
                    return { elim, toast: t.textContent || '', theme: document.body.getAttribute('data-theme'), msg: document.querySelector('#jp_msg')?.textContent || '' };
                """),
                timeout=6.0,
                desc="Daycast Daypardy Channel Points 50/50 & banner verified",
            )
            self.assertEqual(s4_jp["theme"], "daycast")
            self.assertGreaterEqual(s4_jp["elim"], 1)
            pathlib.Path("/tmp/pass86_daycast_daypardy_cp.png").write_bytes(base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"]))
            c.page_js("document.querySelector('#cl')?.click(); applyTheme('steel');")

            # 5. Who's Line + Channel Points Hat Prompt & 1M Fake Points cast award
            c.page_js("whoselineOpen('hat');")
            c.wait_until(lambda: c.page_js("return !!document.querySelector('#wl_hat_q');"), timeout=6.0, desc="Who's Line Hat mounted")
            c.page_js("""
                document.querySelector('#wl_hat_q_tog')?.click();
                twitchShow.simulateRedemption({ displayName: 'ImprovVIP', userInput: 'Ninja chef cooking ramen mid-air', title: 'Drop In Hat', cost: 300, action: 'hat_prompt' });
                twitchShow.simulateRedemption({ displayName: 'ImprovVIP', userInput: '', title: '1M Points That Dont Matter', cost: 1000, action: 'points_gag', value: 1000000 });
            """)
            s5_wl = c.wait_until(
                lambda: c.page_js("""
                    const q = document.querySelector('#wl_hat_q')?.textContent || '';
                    const cTxt = document.querySelector('#wl_cast')?.textContent || '';
                    const t = document.querySelector('#tw_cp_toast');
                    if (!q.includes('Ninja chef') || !t || t.hidden) return null;
                    return { q, cTxt, toast: t.textContent || '' };
                """),
                timeout=6.0,
                desc="Who's Line Hat queue & points updated by Channel Points",
            )
            self.assertIn("Ninja chef cooking ramen mid-air", s5_wl["q"])
            self.assertIn("1,001,000", s5_wl["cTxt"])
            pathlib.Path("/tmp/pass86_whoseline_hat_cp.png").write_bytes(base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"]))
            c.page_js("document.querySelector('#cl')?.click();")

            # 6. Mobile 390x844 DayFight! + Twitch Channel Points toast & drawer overflow check
            c.cmd("WebDriver:SetWindowRect", {"width": 390, "height": 844})
            c.wait_until(lambda: c.page_js("return window.innerWidth === 390;"), timeout=5.0, desc="Mobile 390x844 resize")
            c.page_js(f"""
                window.__p86S6 = false;
                (async () => {{
                  await mugenUse({json.dumps(setup["stZenan"])});
                  mgb.cast[0] = Object.assign({{}}, mgb.cast[0], {{ id: {json.dumps(setup["cKfg"])}, enabled: true, pal: 0 }});
                  mgb.cast[1] = Object.assign({{}}, mgb.cast[1], {{ id: {json.dumps(setup["cKfm"])}, enabled: true, pal: 0 }});
                  mugenSaveCast();
                  await mugenFightEnter({{ mode: 'training', cpuMode: 'stand', trainingHud: true, vs: false }});
                  document.querySelector('#mgf_twitch')?.click();
                  document.querySelector('#tw_sim_pts')?.click();
                  window.__p86S6 = true;
                }})().catch(e => {{ window.__p86Err = String(e && e.stack || e); }});
            """)
            s6_mob = c.wait_until(
                lambda: c.page_js("""
                    if (window.__p86Err) throw new Error(window.__p86Err);
                    const t = document.querySelector('#tw_cp_toast');
                    const twp = document.querySelector('#mgf_tw_pop');
                    const cs = mgb.lib?.charState?.();
                    if (!window.__p86S6 || !mgb.fightOn || !t || t.hidden || !twp || twp.hidden || !cs || !cs[0]?.lastRect?.h) return null;
                    const tr = t.getBoundingClientRect();
                    const pr = twp.getBoundingClientRect();
                    return {
                      scrollW: document.documentElement.scrollWidth,
                      winW: window.innerWidth,
                      toastLeft: tr.left, toastRight: tr.right,
                      popLeft: pr.left, popRight: pr.right,
                      smooth: mgb.lib.MG.blit?.smooth,
                    };
                """),
                timeout=12.0,
                desc="Mobile 390x844 DayFight + Twitch Channel Points toast & drawer",
            )
            self.assertLessEqual(s6_mob["scrollW"], s6_mob["winW"] + 1)
            self.assertGreaterEqual(s6_mob["toastLeft"], -1)
            self.assertLessEqual(s6_mob["toastRight"], s6_mob["winW"] + 1)
            self.assertGreaterEqual(s6_mob["popLeft"], -1)
            self.assertLessEqual(s6_mob["popRight"], s6_mob["winW"] + 1)
            self.assertEqual(s6_mob["smooth"], 0)
            pathlib.Path("/tmp/pass86_mobile_390_cp.png").write_bytes(base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"]))

            c.page_js("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));")
            c.wait_until(lambda: c.page_js("return mgb.fightOn && !!document.querySelector('#mgf_tw_pop')?.hidden;"), timeout=5.0, desc="Pass 86 first Escape closes #mgf_tw_pop popover")
            c.page_js("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));")
            c.wait_until(lambda: c.page_js("return !mgb.fightOn && !document.body.classList.contains('mgfight');"), timeout=5.0, desc="Pass 86 second Escape exits cleanly")
            self.assertEqual(c.eval_js("return window.__p86Errors;"), [])
        finally:
            try:
                asset_srv.shutdown()
                asset_srv.server_close()
                asset_thread.join(timeout=2)
            except Exception:
                pass
            try:
                c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
            except Exception:
                pass
            try:
                c.page_js(f"""
                    window.__p86Clean = false;
                    (async () => {{
                      try {{ if (typeof resetBonusCleanup === 'function') resetBonusCleanup(null); }} catch {{}}
                      try {{ if (typeof closeSetupModal === 'function') closeSetupModal(); }} catch {{}}
                      try {{ if (typeof mgFightCtrl !== 'undefined' && mgFightCtrl.touch?.[0]) mgFightCtrl.touch[0].hp = false; }} catch {{}}
                      try {{ if (typeof mugenArcadeSelectClose === 'function') mugenArcadeSelectClose(); }} catch {{}}
                      try {{ if (typeof mugenFightExit === 'function' && mgb.fightOn) mugenFightExit(); }} catch {{}}
                      try {{ if (typeof twitchShowTeardown === 'function') twitchShowTeardown(true); }} catch {{}}
                      try {{ bgUse('milk'); setWall(false); }} catch {{}}
                      if (typeof applyTheme === 'function') applyTheme('steel');
                      if (typeof kvDb === 'function') {{
                        for (const s of {json.dumps(kv_stages)}) await kvDb('del', 'mugen:' + s);
                        for (const ch of {json.dumps(kv_chars)}) await kvDb('del', 'mugenchar:' + ch);
                        for (const m of {json.dumps(kv_motifs)}) await kvDb('del', 'mugenmotif:' + m);
                      }}
                      mgb.list = []; mgb.charList = []; mgb.motifList = []; mgb.motifName = ''; mgb.motifData = null;
                      mgb.selectRoster = null; mgb.portThumbCache?.clear?.();
                      for (const k of [
                        'ra_mgcrt','ra_mgcast','ra_mgchars','ra_mglist','ra_mgsfx','ra_mgmotif','ra_mgmotiflist','ra_mgmotifname',
                        'ra_mgframe','ra_mgvoff','ra_mgsway','ra_mgbright','ra_mgstage','ra_bg','ra_mgvs','ra_mgfight','ra_mgroster',
                        'ra_daybet_rec','ra_twitchshow_rules_v1'
                      ]) localStorage.removeItem(k);
                    }})().finally(() => {{ window.__p86Clean = true; }});
                """)
                c.wait_until(lambda: c.eval_js("return window.__p86Clean;"), timeout=8.0, desc="Pass 86 cleanup")
            except Exception:
                pass

    def test_pass87_cutscenes_announcer_and_daybet_chat_predictions_e2e(self):
        import base64, http.server
        assets_root = _mugen_assets_root()
        if assets_root is None:
            self.skipTest("External M.U.G.E.N. test assets dir not set (DAYAMP_MUGEN_ASSETS_DIR)")
        req_assets = [
            assets_root / "zips" / "stages" / "training_room_720.zip",
            assets_root / "zips" / "stages" / "zenan_bridge.zip",
            assets_root / "zips" / "stages" / "mountainside_temple_kfm.zip",
            assets_root / "zips" / "chars" / "sf3_ryu.zip",
            assets_root / "zips" / "chars" / "kung_fu_girl.zip",
            assets_root / "zips" / "chars" / "kfm720.zip",
            assets_root / "zips" / "chars" / "kfm.zip",
            assets_root / "zips" / "skins" / "ikemen1_fight_motif.zip",
        ]
        for p in req_assets:
            self.assertTrue(p.is_file(), f"Missing external test asset: {p}")

        class _AssetHandler87(http.server.SimpleHTTPRequestHandler):
            def __init__(self, *args, **kwargs):
                super().__init__(*args, directory=str(assets_root), **kwargs)
            def end_headers(self):
                self.send_header("Access-Control-Allow-Origin", "*")
                super().end_headers()
            def log_message(self, *args):
                pass

        asset_srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), _AssetHandler87)
        asset_port = asset_srv.server_address[1]
        asset_thread = threading.Thread(target=asset_srv.serve_forever, daemon=True)
        asset_thread.start()

        c = self.client
        c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
        c.navigate(f"http://127.0.0.1:{self.srv_port}/")
        c.wait_until(
            lambda: c.page_js(
                "return typeof mugenStartArcade === 'function' && typeof mugenStartDayBetTournament === 'function' "
                "&& typeof mugenAnnouncerImportFiles === 'function' && typeof twitchShow?.simulateChatBet === 'function';"
            ),
            timeout=15.0,
            desc="Pass 87 app boot",
        )
        c.page_js(
            "window.__p87Errors = [];"
            "window.addEventListener('error', e => window.__p87Errors.push(e.message || String(e)));"
            "window.addEventListener('unhandledrejection', e => window.__p87Errors.push(String(e.reason)));"
        )
        for _ in range(3):
            if not c.eval_js("return !!document.querySelector('#setup')?.classList.contains('show');"):
                break
            c.eval_js("document.querySelector('#cl')?.click();")

        kv_stages, kv_chars, kv_motifs = [], [], []
        try:
            asset_base = f"http://127.0.0.1:{asset_port}"
            c.page_js(f"""
                window.__p87Setup = null;
                window.__p87Err = null;
                (async () => {{
                  const base = {json.dumps(asset_base)};
                  const fetchFile = async (rel) => {{
                    const r = await fetch(base + '/' + rel);
                    if (!r.ok) throw new Error('HTTP ' + r.status + ' for ' + rel);
                    const b = await r.blob();
                    return new File([b], rel.split('/').pop(), {{ type: 'application/zip' }});
                  }};
                  await mugenAddZip(await fetchFile('zips/stages/training_room_720.zip'), false);
                  const st720 = mgb.name;
                  await mugenAddZip(await fetchFile('zips/stages/zenan_bridge.zip'), false);
                  const stZenan = mgb.name;
                  await mugenAddZip(await fetchFile('zips/stages/mountainside_temple_kfm.zip'), false);
                  const stTemple = mgb.name;
                  const cRyu = (await mugenCharAddZip(await fetchFile('zips/chars/sf3_ryu.zip'), 0))?.name;
                  const cKfg = (await mugenCharAddZip(await fetchFile('zips/chars/kung_fu_girl.zip'), 0))?.name;
                  const c720 = (await mugenCharAddZip(await fetchFile('zips/chars/kfm720.zip'), 1))?.name;
                  const cKfm = (await mugenCharAddZip(await fetchFile('zips/chars/kfm.zip'), 1))?.name;
                  const mIke = (await mugenMotifAddZip(await fetchFile('zips/skins/ikemen1_fight_motif.zip')))?.name;
                  window.__p87Setup = {{
                    st720, stZenan, stTemple, cRyu, cKfg, c720, cKfm, mIke,
                    allStages: [...(mgb.list || [])],
                    allChars: [...(mgb.charList || [])],
                    allMotifs: [...(mgb.motifList || [])],
                  }};
                }})().catch(e => {{ window.__p87Err = String(e && e.stack || e); }});
            """)
            setup = c.wait_until(
                lambda: c.page_js("""
                    if (window.__p87Err) throw new Error(window.__p87Err);
                    return window.__p87Setup;
                """),
                timeout=45.0,
                desc="Import real MUGEN assets for Pass 87",
            )
            kv_stages = setup["allStages"]
            kv_chars = setup["allChars"]
            kv_motifs = setup["allMotifs"]
            for k in ("st720", "stZenan", "stTemple", "cRyu", "cKfg", "c720", "cKfm", "mIke"):
                self.assertTrue(setup[k], f"Expected {k} to import cleanly")

            # 1. Arcade Rival Dialogue Cutscene (SF3_Ryu vs KFM on mountainside_temple_kfm)
            c.page_js(f"""
                window.__p87S1 = false;
                (async () => {{
                  await mugenUse({json.dumps(setup["stTemple"])});
                  await mugenUseMotif({json.dumps(setup["mIke"])}, {{ quiet: true }});
                  mgb.cast[0] = Object.assign({{}}, mgb.cast[0], {{ id: {json.dumps(setup["cRyu"])}, enabled: true, pal: 0 }});
                  mgb.cast[1] = Object.assign({{}}, mgb.cast[1], {{ id: {json.dumps(setup["cKfm"])}, enabled: true, pal: 0 }});
                  mugenSaveCast();
                  await mugenStartArcade({{}});
                  window.__p87S1 = true;
                }})().catch(e => {{ window.__p87Err = String(e && e.stack || e); }});
            """)
            s1_cut = c.wait_until(
                lambda: c.page_js("""
                    if (window.__p87Err) throw new Error(window.__p87Err);
                    const cs = mgb.lib?.cutsceneState?.();
                    const chs = mgb.lib?.charState?.();
                    if (!window.__p87S1 || !mgb.fightOn || !cs?.active || !chs?.[1]?.quotesCount) return null;
                    return { cs, kfmQuotes: chs[1].quotesCount, smooth: mgb.lib.MG.blit?.smooth };
                """),
                timeout=12.0,
                desc="Arcade Rival Dialogue cutscene & real KFM [Quotes] loaded",
            )
            self.assertEqual(s1_cut["cs"]["kind"], "rival")
            self.assertGreater(s1_cut["kfmQuotes"], 0)
            self.assertEqual(s1_cut["smooth"], 0)
            pathlib.Path("/tmp/pass87_arcade_rival_cutscene.png").write_bytes(base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"]))

            # 2. Match Win Auto Victory Quote Cutscene using real Kung Fu Girl [Quotes]
            c.page_js(f"""
                window.__p87S2 = false;
                (async () => {{
                  mugenFightExit();
                  await mugenUse({json.dumps(setup["st720"])});
                  mgb.cast[0] = Object.assign({{}}, mgb.cast[0], {{ id: {json.dumps(setup["cKfg"])}, enabled: true, pal: 0 }});
                  mgb.cast[1] = Object.assign({{}}, mgb.cast[1], {{ id: {json.dumps(setup["cRyu"])}, enabled: true, pal: 0 }});
                  mugenSaveCast();
                  await mugenFightEnter({{ mode: 'versus', cpuMode: 'stand', roundsToWin: 1, vs: false }});
                  mgb.lib.fightStart({{ mode: 'versus', cpuMode: 'stand', roundsToWin: 1, intro: false, liveUi: true }});
                  if (mgb.lib.MG.brawler) mgb.lib.MG.brawler.introTicks = 0;
                  mgb.lib.MG.chars[0].x = -16; mgb.lib.MG.chars[1].x = 16;
                  mgb.lib.MG.brawler.f[1].hp = 5;
                  mgFightCtrl.touch[0].hp = true;
                  window.__p87S2 = true;
                }})().catch(e => {{ window.__p87Err = String(e && e.stack || e); }});
            """)
            s2_win = c.wait_until(
                lambda: c.page_js("""
                    if (window.__p87Err) throw new Error(window.__p87Err);
                    const st = mgb.lib?.fightState?.();
                    if (window.__p87S2 && st && st.matchWinner !== 0) {
                      const b = mgb.lib?.MG?.brawler;
                      if (b && b.f?.[0] && b.f?.[1] && b.f[1].hp > 0 && mgb.lib?.MG?.chars?.[0] && mgb.lib?.MG?.chars?.[1]) {
                        b.introTicks = 0;
                        mgb.lib.MG.chars[0].x = -16; mgb.lib.MG.chars[1].x = 16;
                        b.f[1].hp = Math.min(b.f[1].hp, 5);
                        mgFightCtrl.touch[0].hp = !b.f[0].prevInp?.hp;
                      } else {
                        mgFightCtrl.touch[0].hp = false;
                      }
                    } else if (window.__p87S2) {
                      mgFightCtrl.touch[0].hp = false;
                    }
                    const ch0 = mgb.lib?.charState?.()?.[0];
                    if (!window.__p87S2 || !st || st.matchWinner !== 0 || !st.cutscene?.active) return null;
                    return { cs: st.cutscene, quotes: ch0?.quotes || [], smooth: mgb.lib.MG.blit?.smooth };
                """),
                timeout=12.0,
                desc="1-Round VS KO auto-triggers real Kung Fu Girl Victory Quote cutscene",
            )
            self.assertEqual(s2_win["cs"]["kind"], "victory")
            self.assertGreater(len(s2_win["quotes"]), 0)
            self.assertIn(s2_win["cs"]["quote"], s2_win["quotes"])
            self.assertEqual(s2_win["smooth"], 0)
            pathlib.Path("/tmp/pass87_arcade_victory_quote.png").write_bytes(base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"]))

            # 3. Custom Local Announcer Soundbank + DayFight Voice Popover + Broadcast Caption Banner
            c.page_js("""
                mgb.lib.dismissCutscene();
                window.__p87AnnReady = false;
                (async () => {
                  const mkWav = () => {
                    const b = new Uint8Array(44);
                    b.set([82,73,70,70, 36,0,0,0, 87,65,86,69, 102,109,116,32, 16,0,0,0, 1,0,1,0, 68,172,0,0, 136,88,1,0, 2,0,16,0, 100,97,116,97, 0,0,0,0], 0);
                    return b;
                  };
                  await mugenAnnouncerImportFiles([
                    new File([mkWav()], 'round_1_intro.wav', { type: 'audio/wav' }),
                    new File([mkWav()], 'fight_go.wav', { type: 'audio/wav' }),
                    new File([mkWav()], 'ko_finish.wav', { type: 'audio/wav' })
                  ], 'auto', 'neon87');
                  document.querySelector('#mgf_voice')?.click();
                  document.querySelector('#mgf_voice_test')?.click();
                  window.__p87AnnReady = true;
                })();
            """)
            s3_ann = c.wait_until(
                lambda: c.page_js("""
                    const ab = document.querySelector('#mgf_ann_banner');
                    const vp = document.querySelector('#mgf_voice_pop');
                    if (!window.__p87AnnReady || !ab || ab.hidden || !vp || vp.hidden) return null;
                    return { banner: ab.textContent || '', pop: vp.textContent || '', pack: mgb.announcer.pack, smooth: mgb.lib.MG.blit?.smooth };
                """),
                timeout=8.0,
                desc="Custom local announcer soundbank & HUD banner active",
            )
            self.assertEqual(s3_ann["pack"], "custom:neon87")
            self.assertIn("FIGHT", s3_ann["banner"])
            self.assertEqual(s3_ann["smooth"], 0)
            pathlib.Path("/tmp/pass87_announcer_soundbank_overlay.png").write_bytes(base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"]))

            # 4. DayBet! Exhibition + Top-8 Tournament + Live Twitch !bet Chat Predictions Pool & Leaderboard
            c.page_js(f"""
                window.__p87S4 = false;
                (async () => {{
                  mugenFightExit();
                  await mugenUse({json.dumps(setup["stZenan"])});
                  await mugenStartDayBetTournament({{ noVs: true, betMs: 60000 }});
                  twitchShow.simulateChatBet({{ displayName: 'StreamAlice', side: 0, amount: 500 }});
                  twitchShow.simulateChatBet({{ displayName: 'StreamBob', side: 1, amount: 200 }});
                  twitchShow.simulateChatBet({{ displayName: 'StreamWhale', side: 0, amount: 300 }});
                  document.querySelector('#mgf_bet_chat_btn')?.click();
                  window.__p87S4 = true;
                }})().catch(e => {{ window.__p87Err = String(e && e.stack || e); }});
            """)
            s4_bet = c.wait_until(
                lambda: c.page_js("""
                    if (window.__p87Err) throw new Error(window.__p87Err);
                    const cp = mgb.daybet?.chatPool;
                    const lbp = document.querySelector('#mgf_chat_lb_pop');
                    const poolLbl = document.querySelector('#mgf_bet_pool .mgf_pool_lbl')?.textContent || '';
                    if (!window.__p87S4 || !mgb.fightOn || !lbp || lbp.hidden || !cp || cp.wagers.size < 3) return null;
                    return {
                      totals: cp.totals.slice(),
                      odds: mgb.daybet.odds.slice(),
                      poolLbl,
                      lbTxt: lbp.textContent || '',
                      chatBtn: document.querySelector('#mgf_bet_chat_btn')?.textContent || '',
                      smooth: mgb.lib.MG.blit?.smooth,
                    };
                """),
                timeout=12.0,
                desc="DayBet Chat !bet pool bar, dynamic odds & leaderboard visible",
            )
            self.assertEqual(s4_bet["totals"], [800, 200])
            self.assertLess(s4_bet["odds"][0], s4_bet["odds"][1])
            self.assertIn("80%", s4_bet["poolLbl"])
            self.assertIn("StreamAlice", s4_bet["lbTxt"])
            self.assertEqual(s4_bet["smooth"], 0)
            pathlib.Path("/tmp/pass87_daybet_chat_predictions_dark.png").write_bytes(base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"]))

            # Settle one DayBet tournament match & verify chat wallets persist cleanly
            c.page_js("""
                mugenDayBetLockFight();
                mgb.lib.MG.brawler.introTicks = 0;
                mgb.lib.MG.chars[0].x = -16; mgb.lib.MG.chars[1].x = 16;
                mgb.lib.MG.brawler.f[0].hp = 1000;
                mgb.lib.MG.brawler.f[1].hp = 1;
                mgb.lib.fightSetInput(0, { hp: true });
            """)
            c.wait_until(
                lambda: c.page_js("return mgb.daybet.phase === 'payout' && (mgb.daybet.chatPool?.wallets?.['chat-streamalice']?.bucks || 0) > 1000;"),
                timeout=10.0,
                desc="DayBet chat pool settlement credits winning viewers",
            )

            # 5. Daycast light theme: Stage Studio Announcer & Custom Soundbank Card
            c.page_js("""
                mugenFightExit();
                applyTheme('daycast');
                mugenStudioOpen();
            """)
            c.wait_until(lambda: c.page_js("return !!document.querySelector('#setup.show #mgs_ann_card');"), timeout=6.0, desc="Studio Announcer card mounted")
            c.page_js("""
                document.querySelector('#mgs_ann_card')?.scrollIntoView?.({ block: 'center' });
                document.querySelector('#mgs_ann_card [data-ann-test="upset"]')?.click();
            """)
            s5_dc = c.wait_until(
                lambda: c.page_js("""
                    const ab = document.querySelector('#mgf_ann_banner');
                    if (!ab || ab.hidden) return null;
                    return { theme: document.body.getAttribute('data-theme'), pack: document.querySelector('#mgs_ann_pack')?.value, banner: ab.textContent || '' };
                """),
                timeout=6.0,
                desc="Daycast Studio Announcer test overlay visible",
            )
            self.assertEqual(s5_dc["theme"], "daycast")
            self.assertEqual(s5_dc["pack"], "custom:neon87")
            self.assertIn("UPSET", s5_dc["banner"])
            pathlib.Path("/tmp/pass87_daycast_studio_announcer.png").write_bytes(base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"]))
            c.page_js("document.querySelector('#cl')?.click(); applyTheme('steel');")

            # 6. Mobile 390x844 DayBet! Chat Pool + Rival Cutscene Portrait Card zero overflow
            c.cmd("WebDriver:SetWindowRect", {"width": 390, "height": 844})
            c.wait_until(lambda: c.page_js("return window.innerWidth === 390;"), timeout=5.0, desc="Mobile 390x844 resize")
            c.page_js(f"""
                window.__p87S6 = false;
                (async () => {{
                  await mugenUse({json.dumps(setup["stTemple"])});
                  mgb.cast[0] = Object.assign({{}}, mgb.cast[0], {{ id: {json.dumps(setup["cKfg"])}, enabled: true, pal: 0 }});
                  mgb.cast[1] = Object.assign({{}}, mgb.cast[1], {{ id: {json.dumps(setup["cRyu"])}, enabled: true, pal: 0 }});
                  mugenSaveCast();
                  await mugenStartDayBet({{ keepCast: true, keepMatch: true, noVs: true, betMs: 60000 }});
                  twitchShow.simulateChatBet({{ displayName: 'MobP1', side: 0, amount: 300 }});
                  twitchShow.simulateChatBet({{ displayName: 'MobP2', side: 1, amount: 300 }});
                  document.querySelector('#mgf_cutscene')?.click();
                  window.__p87S6 = true;
                }})().catch(e => {{ window.__p87Err = String(e && e.stack || e); }});
            """)
            s6_mob = c.wait_until(
                lambda: c.page_js("""
                    if (window.__p87Err) throw new Error(window.__p87Err);
                    const cs = mgb.lib?.cutsceneState?.();
                    const bet = document.querySelector('#mgf_bet');
                    const pool = document.querySelector('#mgf_bet_pool .mgf_pool_lbl')?.textContent || '';
                    if (!window.__p87S6 || !mgb.fightOn || !bet || bet.hidden || !cs?.active || !pool.includes('50%')) return null;
                    return {
                      scrollW: document.documentElement.scrollWidth,
                      winW: window.innerWidth,
                      betRight: bet.getBoundingClientRect().right,
                      smooth: mgb.lib.MG.blit?.smooth,
                    };
                """),
                timeout=12.0,
                desc="Mobile 390x844 DayBet Chat Pool & Cutscene layout",
            )
            self.assertLessEqual(s6_mob["scrollW"], s6_mob["winW"] + 1)
            self.assertLessEqual(s6_mob["betRight"], s6_mob["winW"] + 1)
            self.assertEqual(s6_mob["smooth"], 0)
            pathlib.Path("/tmp/pass87_mobile_390_daybet_chat_cutscene.png").write_bytes(base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"]))

            c.page_js("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));")
            c.wait_until(lambda: c.page_js("return mgb.fightOn && !mgb.lib?.cutsceneState?.()?.active;"), timeout=5.0, desc="First Escape dismisses active Cutscene")
            c.page_js("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));")
            c.wait_until(lambda: c.page_js("return !mgb.fightOn && !document.body.classList.contains('mgfight');"), timeout=5.0, desc="Second Escape exits DayFight cleanly")
            self.assertEqual(c.eval_js("return window.__p87Errors;"), [])
        finally:
            try:
                asset_srv.shutdown()
                asset_srv.server_close()
                asset_thread.join(timeout=2)
            except Exception:
                pass
            try:
                c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
            except Exception:
                pass
            try:
                c.page_js(f"""
                    window.__p87Clean = false;
                    (async () => {{
                      try {{ if (typeof resetBonusCleanup === 'function') resetBonusCleanup(null); }} catch {{}}
                      try {{ if (typeof closeSetupModal === 'function') closeSetupModal(); }} catch {{}}
                      try {{ if (typeof mgFightCtrl !== 'undefined' && mgFightCtrl.touch?.[0]) mgFightCtrl.touch[0].hp = false; }} catch {{}}
                      try {{ if (typeof mugenArcadeSelectClose === 'function') mugenArcadeSelectClose(); }} catch {{}}
                      try {{ if (typeof mugenFightExit === 'function' && mgb.fightOn) mugenFightExit(); }} catch {{}}
                      try {{ if (typeof mugenAnnouncerClearCustom === 'function') await mugenAnnouncerClearCustom(); }} catch {{}}
                      try {{ if (typeof mugenClearAnnouncerOverlay === 'function') mugenClearAnnouncerOverlay(); }} catch {{}}
                      try {{ if (typeof twitchShowTeardown === 'function') twitchShowTeardown(true); }} catch {{}}
                      try {{ bgUse('milk'); setWall(false); }} catch {{}}
                      if (typeof applyTheme === 'function') applyTheme('steel');
                      if (typeof kvDb === 'function') {{
                        for (const s of {json.dumps(kv_stages)}) await kvDb('del', 'mugen:' + s);
                        for (const ch of {json.dumps(kv_chars)}) await kvDb('del', 'mugenchar:' + ch);
                        for (const m of {json.dumps(kv_motifs)}) await kvDb('del', 'mugenmotif:' + m);
                      }}
                      mgb.list = []; mgb.charList = []; mgb.motifList = []; mgb.motifName = ''; mgb.motifData = null;
                      mgb.selectRoster = null; mgb.portThumbCache?.clear?.();
                      for (const k of [
                        'ra_mgcrt','ra_mgcast','ra_mgchars','ra_mglist','ra_mgsfx','ra_mgmotif','ra_mgmotiflist','ra_mgmotifname',
                        'ra_mgframe','ra_mgvoff','ra_mgsway','ra_mgbright','ra_mgstage','ra_bg','ra_mgvs','ra_mgfight','ra_mgroster',
                        'ra_daybet_rec','ra_daybet_chat','ra_mgann','ra_twitchshow_rules_v1'
                      ]) localStorage.removeItem(k);
                    }})().finally(() => {{ window.__p87Clean = true; }});
                """)
                c.wait_until(lambda: c.eval_js("return window.__p87Clean;"), timeout=8.0, desc="Pass 87 cleanup")
            except Exception:
                pass

    def test_daygroove_studio_and_shortwave_e2e(self):
        import base64

        c = self.client
        c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
        c.navigate(f"http://127.0.0.1:{self.srv_port}/")
        c.wait_until(
            lambda: c.page_js(
                "return typeof dayGrooveOpen === 'function' && typeof drumboxOpen === 'function' "
                "&& typeof acidOpen === 'function' && typeof synthOpen === 'function' "
                "&& typeof metronomeOpen === 'function' && typeof numbersOpen === 'function' "
                "&& typeof virtualPianoOpen === 'function';"
            ),
            timeout=15.0,
            desc="DayGroove! Studio app boot",
        )
        c.page_js(
            "window.__dgErrors = [];"
            "window.addEventListener('error', e => window.__dgErrors.push('err:' + (e.message || e)));"
            "window.addEventListener('unhandledrejection', e => window.__dgErrors.push('rej:' + String(e.reason || e)));"
        )

        try:
            # 0. Zero eager localStorage writes on boot for DayGroove!
            self.assertIsNone(c.eval_js("return localStorage.getItem('ra_daygroove');"))

            # 1. Unified DayGroove! Studio + legacy entrypoints + synchronized tab switching
            c.page_js("dayGrooveOpen('jam');")
            c.wait_until(
                lambda: c.page_js("return !!document.querySelector('#setup.show #dg_wrap') && !document.querySelector('#dg_p_jam').hidden;"),
                timeout=5.0,
                desc="dayGrooveOpen('jam') opens Jam Mix tab",
            )
            self.assertIsNone(c.eval_js("return localStorage.getItem('ra_daygroove');"))
            pathlib.Path("/tmp/daygroove_desktop_dark.png").write_bytes(
                base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"])
            )

            # Verify every legacy entrypoint lands on its dedicated tab
            for fn_call, panel_sel in [
                ("drumboxOpen()", "#dg_p_drums"),
                ("acidOpen()", "#dg_p_acid"),
                ("synthOpen()", "#dg_p_synth"),
                ("metronomeOpen()", "#dg_p_metro"),
            ]:
                c.page_js(fn_call + ";")
                c.wait_until(
                    lambda ps=panel_sel: c.page_js(f"return !!document.querySelector('#setup.show #dg_wrap') && !document.querySelector({json.dumps(ps)}).hidden;"),
                    timeout=5.0,
                    desc=f"Legacy entrypoint {fn_call} opens {panel_sel}",
                )

            # Start unified transport on Jam tab and switch across all 5 tabs without stopping clock
            c.page_js("dayGrooveOpen('jam'); document.querySelector('#dg_play').click();")
            tab_sync = c.page_js("""
                const playingStates = [];
                for (const t of ['drums', 'acid', 'synth', 'metro', 'jam']) {
                  document.querySelector(`.dg_tab[data-tab="${t}"]`)?.click();
                  const panel = document.querySelector(`#dg_p_${t}`);
                  playingStates.push({
                    tab: t,
                    visible: !!panel && !panel.hidden,
                    playing: !!document.querySelector('#dg_play')?.classList.contains('on'),
                  });
                }
                return playingStates;
            """)
            self.assertTrue(all(x["visible"] and x["playing"] for x in tab_sync), f"Tab switch broke sync: {tab_sync}")

            # 2a. 808 Beat: 64-button #dm_grid + 32-button #dm_grid_ext, Euclidean generator & Bank A/B
            c.page_js("document.querySelector('.dg_tab[data-tab=\"drums\"]')?.click();")
            dm_res = c.page_js("""
                const nCore = document.querySelectorAll('#dm_grid button').length;
                const nExt = document.querySelectorAll('#dm_grid_ext button').length;
                document.querySelector('#dm_euc_v').value = '2';
                document.querySelector('#dm_euc_k').value = '5';
                document.querySelector('#dm_euc_r').value = '2';
                document.querySelector('#dm_euc_go').click();
                const chRowOn = dgSession.getState().drumBanks[0][2].filter(Boolean).length;
                document.querySelector('.dg_dm_bank[data-bank="1"]').click();
                const bankB = dgSession.getState().activeBank;
                document.querySelector('.dg_dm_bank[data-bank="0"]').click();
                const bankA = dgSession.getState().activeBank;
                return { nCore, nExt, chRowOn, bankB, bankA };
            """)
            self.assertEqual(dm_res["nCore"], 64)
            self.assertEqual(dm_res["nExt"], 32)
            self.assertEqual(dm_res["chRowOn"], 5)
            self.assertEqual(dm_res["bankB"], 1)
            self.assertEqual(dm_res["bankA"], 0)

            # 2b. 303 Acid: editable 16-step note/accent/slide + XY pad pointer drag
            c.page_js("document.querySelector('.dg_tab[data-tab=\"acid\"]')?.click();")
            ac_res = c.page_js("""
                const steps = document.querySelectorAll('#ac_steps .dg_ac_step');
                const nSteps = steps.length;
                steps[1].click();
                const beforeNote = dgSession.getState().acid.steps[1].note;
                document.querySelector('#ac_ed_nup').click();
                document.querySelector('#ac_ed_acc').click();
                document.querySelector('#ac_ed_sld').click();
                const st1 = Object.assign({}, dgSession.getState().acid.steps[1]);
                const hudBefore = document.querySelector('#ac_hud').textContent || '';
                const cv = document.querySelector('#ac_cv');
                const r = cv.getBoundingClientRect();
                cv.dispatchEvent(new PointerEvent('pointerdown', { clientX: r.left + r.width * 0.85, clientY: r.top + r.height * 0.15, pointerId: 1, buttons: 1, bubbles: true }));
                cv.dispatchEvent(new PointerEvent('pointermove', { clientX: r.left + r.width * 0.25, clientY: r.top + r.height * 0.82, pointerId: 1, buttons: 1, bubbles: true }));
                cv.dispatchEvent(new PointerEvent('pointerup', { clientX: r.left + r.width * 0.25, clientY: r.top + r.height * 0.82, pointerId: 1, buttons: 0, bubbles: true }));
                const hudAfter = document.querySelector('#ac_hud').textContent || '';
                return { nSteps, beforeNote, st1, hudBefore, hudAfter };
            """)
            self.assertEqual(ac_res["nSteps"], 16)
            self.assertEqual(ac_res["st1"]["note"], (ac_res["beforeNote"] + 1) % 12)
            self.assertEqual(ac_res["st1"]["accent"], 1)
            self.assertEqual(ac_res["st1"]["slide"], 1)
            self.assertNotEqual(ac_res["hudBefore"], ac_res["hudAfter"])

            # 2c. DaySynth: 2-octave keyboard + 1-Finger Chord + Tempo-Synced Arp
            c.page_js("document.querySelector('.dg_tab[data-tab=\"synth\"]')?.click();")
            sy_res = c.page_js("""
                const nLo = document.querySelectorAll('#dg_sy_keys_lo button').length;
                const nHi = document.querySelectorAll('#sy_keys button').length;
                document.querySelector('#sy_mode').click();
                document.querySelector('#sy_arp').click();
                document.querySelector('#sy_keys button').click();
                return {
                  nLo, nHi,
                  modeTxt: document.querySelector('#sy_mode').textContent || '',
                  arpTxt: document.querySelector('#sy_arp').textContent || '',
                  infoTxt: document.querySelector('#sy_info').textContent || '',
                };
            """)
            self.assertEqual(sy_res["nLo"], 12)
            self.assertEqual(sy_res["nHi"], 13)
            self.assertIn("Chord", sy_res["modeTxt"])
            self.assertIn("UP", sy_res["arpTxt"])
            self.assertIn("Hz", sy_res["infoTxt"])
            self.assertIn("CHORD", sy_res["infoTxt"])

            # 2d. Metronome: signature, subdivision & bidirectional lockedBpm sync
            c.page_js("document.querySelector('.dg_tab[data-tab=\"metro\"]')?.click();")
            mt_res = c.page_js("""
                document.querySelector('#mt_sig').click();
                document.querySelector('#mt_sub').click();
                const slider = document.querySelector('#mt_bpm');
                slider.value = '136';
                slider.dispatchEvent(new Event('input', { bubbles: true }));
                document.querySelector('#mt_sync_push').click();
                return {
                  sigTxt: document.querySelector('#mt_sig').textContent || '',
                  subTxt: document.querySelector('#mt_sub').textContent || '',
                  nLeds: document.querySelectorAll('#mt_leds .dg_mt_led').length,
                  syncStat: document.querySelector('#mt_sync_stat').textContent || '',
                  locked: typeof lockedBpm === 'number' ? lockedBpm : -1,
                };
            """)
            self.assertIn("3/4", mt_res["sigTxt"])
            self.assertIn("1/8", mt_res["subTxt"])
            self.assertEqual(mt_res["nLeds"], 3)
            self.assertEqual(mt_res["locked"], 136)
            self.assertIn("136 BPM", mt_res["syncStat"])

            # 2e. Groove Snapshot Save/Load/Reset (writes localStorage ONLY on explicit click)
            c.page_js("document.querySelector('.dg_tab[data-tab=\"jam\"]')?.click();")
            slot_res = c.page_js("""
                document.querySelector('.dg_sl_save[data-s="slot1"]').click();
                const savedRaw = localStorage.getItem('ra_daygroove') || '';
                document.querySelector('#dg_bpm_dn').click();
                document.querySelector('#dg_bpm_dn').click();
                const bpmChanged = dgSession.getState().bpm;
                document.querySelector('.dg_sl_load[data-s="slot1"]').click();
                const bpmRestored = dgSession.getState().bpm;
                document.querySelector('.dg_sl_rst[data-s="slot1"]').click();
                return { hasSlot1: savedRaw.includes('slot1'), bpmChanged, bpmRestored };
            """)
            self.assertTrue(slot_res["hasSlot1"])
            self.assertEqual(slot_res["bpmChanged"], 134)
            self.assertEqual(slot_res["bpmRestored"], 136)

            # 2f. Stage Jam Dock over MilkDrop + Esc clean exit + zero #fs_hud overlap
            c.page_js("document.querySelector('#dg_stage_btn').click();")
            st_info = c.wait_until(
                lambda: c.page_js("""
                    const dock = document.querySelector('#dg_stage_dock');
                    if (!document.body.classList.contains('dgstage') || !dock) return null;
                    const dr = dock.getBoundingClientRect();
                    const fsHud = document.querySelector('#fs_hud');
                    const fsDisp = fsHud ? getComputedStyle(fsHud).display : 'none';
                    return {
                      setupShown: document.querySelector('#setup').classList.contains('show'),
                      dockW: dr.width, dockRight: dr.right, dockBottom: dr.bottom,
                      winW: window.innerWidth, winH: window.innerHeight,
                      fsDisp,
                      playing: !!document.querySelector('#dg_st_play')?.classList.contains('on'),
                    };
                """),
                timeout=6.0,
                desc="Stage Jam dock active over MilkDrop",
            )
            self.assertFalse(st_info["setupShown"])
            self.assertTrue(st_info["playing"])
            self.assertEqual(st_info["fsDisp"], "none")
            self.assertLessEqual(st_info["dockRight"], st_info["winW"] + 1)
            self.assertLessEqual(st_info["dockBottom"], st_info["winH"] + 1)

            c.page_js("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));")
            c.wait_until(
                lambda: c.page_js("return !document.body.classList.contains('dgstage') && !document.querySelector('#dg_stage_dock') && document.querySelector('#setup').classList.contains('show');"),
                timeout=5.0,
                desc="Escape exits Stage Jam cleanly back to studio",
            )

            # 2g. Send to Piano Studio bridge opens VirtualPiano with loaded DayGroove timeline
            c.page_js("document.querySelector('#dg_to_vp').click();")
            vp_bridge = c.wait_until(
                lambda: c.page_js("""
                    if (!document.querySelector('#setup.show #vp_wrap') || !vpSt?.timeline) return null;
                    return {
                      title: vpSt.timeline.title || '',
                      nNotes: (vpSt.timeline.notes || []).length,
                      hasDrums: (vpSt.timeline.notes || []).some(n => n.ch === 9),
                      bpm: vpSt.bpm,
                    };
                """),
                timeout=8.0,
                desc="Send to Piano Studio loads DayGroove SMF timeline",
            )
            self.assertIn("DayGroove!", vp_bridge["title"])
            self.assertGreaterEqual(vp_bridge["nNotes"], 20)
            self.assertTrue(vp_bridge["hasDrums"])
            c.page_js("document.querySelector('#cl')?.click();")

            # 3. Upgraded Numbers Station: continuous 3000-12000 kHz dial + cipher readout offline
            c.page_js("numbersOpen(0);")
            c.wait_until(lambda: c.page_js("return !!document.querySelector('#setup.show #ns_wrap #ns_dial');"), timeout=5.0, desc="Upgraded Numbers Station modal")
            ns_res = c.page_js("""
                const dial = document.querySelector('#ns_dial');
                const minK = Number(dial.min), maxK = Number(dial.max);
                const nPresets = [0,1,2,3,4].filter(i => !!document.querySelector('#ns_s' + i)).length;
                dial.value = '9420';
                dial.dispatchEvent(new Event('input', { bubbles: true }));
                const lockFreq = document.querySelector('#ns_freq').textContent || '';
                const lockMeter = document.querySelector('#ns_smeter').textContent || '';
                const lockCipher = document.querySelector('#ns_cipher').textContent || '';
                dial.value = '8200';
                dial.dispatchEvent(new Event('input', { bubbles: true }));
                const offMeter = document.querySelector('#ns_smeter').textContent || '';
                const offCipher = document.querySelector('#ns_cipher').textContent || '';
                document.querySelector('#ns_s4').click();
                document.querySelector('#ns_trk').click();
                const logTxt = document.querySelector('#ns_log').textContent || '';
                document.querySelector('#cl').click();
                return { minK, maxK, nPresets, lockFreq, lockMeter, lockCipher, offMeter, offCipher, logTxt };
            """)
            self.assertEqual((ns_res["minK"], ns_res["maxK"]), (3000, 12000))
            self.assertEqual(ns_res["nPresets"], 5)
            self.assertIn("CHERRY RIPE", ns_res["lockFreq"])
            self.assertIn("LOCKED", ns_res["lockMeter"])
            self.assertIn("94218", ns_res["lockCipher"])
            self.assertIn("STATIC", ns_res["offMeter"])
            self.assertIn("NO CARRIER LOCK", ns_res["offCipher"])
            self.assertIn("OFFLINE SYNTH BROADCAST", ns_res["logTxt"])

            # 4. Surgical shell bugfixes verified
            # 4a. tvOpenLyrMenu nudge signs match discovery-lyrics.js (Earlier += 500, Later -= 500)
            lyr_res = c.page_js("""
                lyrOff = 0;
                tvOpenLyrMenu({ clientX: 40, clientY: 40, stopPropagation(){} });
                const items = Array.from(document.querySelectorAll('#menu .mi, #menu button, #menu div')).filter(el => typeof el.onclick === 'function');
                const earlier = items.find(el => (el.textContent || '').includes('Earlier'));
                const later = items.find(el => (el.textContent || '').includes('Later'));
                if (!earlier || !later) return { found: false };
                earlier.click();
                const afterEarlier = lyrOff;
                later.click();
                const afterLater = lyrOff;
                if (typeof menuClose === 'function') menuClose();
                return { found: true, afterEarlier, afterLater };
            """)
            self.assertTrue(lyr_res["found"], "tvOpenLyrMenu Earlier/Later items not found")
            self.assertEqual(lyr_res["afterEarlier"], 500)
            self.assertEqual(lyr_res["afterLater"], 0)

            # 4b. pipFrame does not throw ReferenceError on theme lookup
            pip_res = c.page_js("""
                const props = {};
                const mkNode = () => ({ textContent: '', style: {}, setAttribute(){}, width: 0, height: 0, getContext(){ return { filter:'', drawImage(){} }; } });
                const mockDoc = {
                  documentElement: { style: { setProperty(k, v){ props[k] = v; } } },
                  getElementById: () => mkNode(),
                  querySelector: () => mkNode(),
                };
                const prevPip = pip;
                try {
                  pip = { innerWidth: 320, innerHeight: 132, devicePixelRatio: 1, document: mockDoc, _g: { filter:'', drawImage(){} }, _t: 0, _k: '' };
                  pipFrame(performance.now() + 100);
                  return { ok: true, hasLcd: typeof props['--lcd'] === 'string', hasOn: typeof props['--on'] === 'string' };
                } finally {
                  pip = prevPip;
                }
            """)
            self.assertTrue(pip_res["ok"])
            self.assertTrue(pip_res["hasLcd"])
            self.assertTrue(pip_res["hasOn"])

            # 5. Responsive + Theme QA (Daycast Light desktop, 390x844 mobile portrait, 844x390 landscape)
            c.page_js("applyTheme('daycast'); dayGrooveOpen('jam');")
            c.wait_until(
                lambda: c.page_js("return document.body.dataset.theme === 'daycast' && !!document.querySelector('#setup.show #dg_wrap');"),
                timeout=5.0,
                desc="Daycast light theme on DayGroove! Studio",
            )
            dc_geo = c.page_js("return { scrollW: document.documentElement.scrollWidth, winW: window.innerWidth, theme: document.body.dataset.theme };")
            self.assertEqual(dc_geo["theme"], "daycast")
            self.assertLessEqual(dc_geo["scrollW"], dc_geo["winW"] + 1)
            pathlib.Path("/tmp/daygroove_desktop_daycast.png").write_bytes(
                base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"])
            )

            # 5b. Mobile Portrait 390x844 — zero overflow & >=34px 2x8 tappable drum pads
            c.cmd("WebDriver:SetWindowRect", {"width": 390, "height": 844})
            c.wait_until(
                lambda: c.page_js("return window.innerWidth <= 420 && window.innerHeight > window.innerWidth && document.body.classList.contains('phone');"),
                timeout=8.0,
                desc="Mobile 390x844 resize + body.phone layout",
            )
            c.page_js("document.querySelector('.dg_tab[data-tab=\"drums\"]')?.click();")
            mob_p = c.wait_until(
                lambda: c.page_js("""
                    const wrap = document.querySelector('#dg_wrap');
                    const step = document.querySelector('#dm_grid .dg_step');
                    if (!wrap || !step) return null;
                    const wr = wrap.getBoundingClientRect(), sr = step.getBoundingClientRect();
                    return {
                      scrollW: document.documentElement.scrollWidth,
                      winW: window.innerWidth,
                      wrapRight: wr.right,
                      stepH: sr.height,
                      stepW: sr.width,
                    };
                """),
                timeout=5.0,
                desc="Mobile 390x844 808 Beat geometry",
            )
            self.assertLessEqual(mob_p["scrollW"], mob_p["winW"] + 1)
            self.assertLessEqual(mob_p["wrapRight"], mob_p["winW"] + 1)
            self.assertGreaterEqual(mob_p["stepH"], 34)
            pathlib.Path("/tmp/daygroove_mobile_390_drums.png").write_bytes(
                base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"])
            )

            # 5c. Mobile Landscape 844x390 — Stage Jam zero overflow & zero #fs_hud overlap
            c.cmd("WebDriver:SetWindowRect", {"width": 844, "height": 390})
            c.wait_until(
                lambda: c.page_js("return window.innerWidth >= 800 && window.innerHeight <= 420 && !document.body.classList.contains('phone');"),
                timeout=8.0,
                desc="Mobile landscape 844x390 resize + desktop layout",
            )
            c.page_js("applyTheme('steel'); document.querySelector('#dg_stage_btn')?.click();")
            mob_l = c.wait_until(
                lambda: c.page_js("""
                    const dock = document.querySelector('#dg_stage_dock');
                    if (!document.body.classList.contains('dgstage') || !dock) return null;
                    const dr = dock.getBoundingClientRect();
                    const fsHud = document.querySelector('#fs_hud');
                    return {
                      scrollW: document.documentElement.scrollWidth,
                      winW: window.innerWidth,
                      winH: window.innerHeight,
                      dockRight: dr.right,
                      dockBottom: dr.bottom,
                      fsDisp: fsHud ? getComputedStyle(fsHud).display : 'none',
                    };
                """),
                timeout=6.0,
                desc="Mobile landscape 844x390 Stage Jam geometry",
            )
            self.assertLessEqual(mob_l["scrollW"], mob_l["winW"] + 1)
            self.assertLessEqual(mob_l["dockRight"], mob_l["winW"] + 1)
            self.assertLessEqual(mob_l["dockBottom"], mob_l["winH"] + 1)
            self.assertEqual(mob_l["fsDisp"], "none")
            pathlib.Path("/tmp/daygroove_mobile_844_stage.png").write_bytes(
                base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"])
            )

            self.assertEqual(c.eval_js("return window.__dgErrors;"), [])
        finally:
            try:
                c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
            except Exception:
                pass
            try:
                c.page_js("""
                    try { if (typeof resetBonusCleanup === 'function') resetBonusCleanup(null); } catch {}
                    try { if (typeof menuClose === 'function') menuClose(); } catch {}
                    try { document.querySelector('#setupBody').innerHTML = ''; document.querySelector('#setup')?.classList.remove('show'); } catch {}
                    try { if (typeof lockedBpm === 'number') lockedBpm = 0; } catch {}
                    try { if (typeof lyrOff === 'number') lyrOff = 0; } catch {}
                    try { if (typeof applyTheme === 'function') applyTheme('steel'); } catch {}
                    try { localStorage.removeItem('ra_daygroove'); } catch {}
                """)
            except Exception:
                pass

    def test_daydeck_eq_dsp_and_offline_playlist_e2e(self):
        import base64

        c = self.client
        c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
        c.navigate(f"http://127.0.0.1:{self.srv_port}/")
        c.wait_until(
            lambda: c.page_js(
                "return typeof locAdd === 'function' && typeof locSetSpeed === 'function' "
                "&& typeof eqSaveCustomPreset === 'function' && typeof parseM3u === 'function' "
                "&& typeof plShowTrackInfo === 'function' && typeof openEqMenu === 'function';"
            ),
            timeout=15.0,
            desc="DayDeck & DayEQ app boot",
        )
        c.page_js(
            "window.__ddErrors = [];"
            "window.addEventListener('error', e => window.__ddErrors.push('err:' + (e.message || e)));"
            "window.addEventListener('unhandledrejection', e => window.__ddErrors.push('rej:' + String(e.reason || e)));"
        )

        try:
            # 0. Zero eager localStorage writes on boot for all new Goal 1 keys
            boot_ls = c.eval_js(
                "return ['ra_eqcustom','ra_dsp','ra_locshuf','ra_locrep','ra_locfavs','ra_locrecent']"
                ".filter(k => localStorage.getItem(k) !== null);"
            )
            self.assertEqual(boot_ls, [], f"Eager boot writes detected: {boot_ls}")

            # 1. Load synthetic in-memory RIFF/WAV files with embedded LIST/INFO tags & audio telemetry
            loaded = c.page_js("""
                function buildTestWav(opts) {
                  const sr = opts.sr || 44100, ch = opts.ch || 2, sec = opts.sec || 1.2;
                  const frames = Math.floor(sr * sec), bps = 2, dataLen = frames * ch * bps;
                  const enc = s => Array.from(new TextEncoder().encode(s));
                  const u32 = n => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255];
                  const u16 = n => [n & 255, (n >> 8) & 255];
                  const tagChunk = (id, val) => {
                    const b = enc(val + '\\0');
                    const pad = b.length & 1 ? [0] : [];
                    return [...enc(id), ...u32(b.length), ...b, ...pad];
                  };
                  const info = [
                    ...enc('INFO'),
                    ...tagChunk('INAM', opts.title),
                    ...tagChunk('IART', opts.artist),
                    ...tagChunk('IPRD', opts.album),
                    ...tagChunk('ICRD', opts.year),
                    ...tagChunk('IGNR', opts.genre),
                  ];
                  const fmtChunk = [
                    ...enc('fmt '), ...u32(16), ...u16(1), ...u16(ch), ...u32(sr),
                    ...u32(sr * ch * bps), ...u16(ch * bps), ...u16(16),
                  ];
                  const listChunk = [...enc('LIST'), ...u32(info.length), ...info];
                  const dataHdr = [...enc('data'), ...u32(dataLen)];
                  const total = 4 + fmtChunk.length + listChunk.length + dataHdr.length + dataLen;
                  const out = new Uint8Array(8 + total);
                  let p = 0;
                  const put = arr => { out.set(arr, p); p += arr.length; };
                  put([...enc('RIFF'), ...u32(total), ...enc('WAVE')]);
                  put(fmtChunk); put(listChunk); put(dataHdr);
                  const dv = new DataView(out.buffer, p, dataLen);
                  for (let i = 0; i < frames; i++) {
                    const sample = Math.round(Math.sin(2 * Math.PI * (opts.hz || 440) * i / sr) * 9000);
                    for (let k = 0; k < ch; k++) dv.setInt16((i * ch + k) * 2, sample, true);
                  }
                  return new File([out], opts.filename, { type: 'audio/wav' });
                }
                const f1 = buildTestWav({ filename: '01 Neon - Pulse.wav', title: 'Neon Pulse', artist: 'DayAmp Crew', album: 'DayDeck EP', year: '2026', genre: 'Synthwave', sr: 44100, ch: 2, sec: 1.5, hz: 440 });
                const f2 = buildTestWav({ filename: '02 Mono - Echo.wav', title: 'Mono Echo', artist: 'Tape Lab', album: 'Mono Test', year: '1998', genre: 'Ambient', sr: 22050, ch: 1, sec: 1.5, hz: 330 });
                const res = locAdd([f1, f2], false);
                loc.q[0].lyrics = '[00:00.20]Welcome to DayDeck\\n[00:00.80]Audiophile DSP Active';
                locPlay(0);
                return { n: res.n, count: loc.q.length };
            """)
            self.assertEqual(loaded["n"], 2)
            tele = c.wait_until(
                lambda: c.page_js("""
                    if (!loc.on || loc.i !== 0 || loc.q[0]?.year !== '2026' || loc.q[0]?.sampleRate !== 44100) return null;
                    return {
                      title: loc.q[0].name,
                      year: loc.q[0].year,
                      genre: loc.q[0].genre,
                      kbps: document.querySelector('#kbps')?.textContent,
                      khz: document.querySelector('#khz')?.textContent,
                      stereo: document.querySelector('#stereo')?.classList.contains('on'),
                      mono: document.querySelector('#mono')?.classList.contains('on'),
                    };
                """),
                timeout=8.0,
                desc="Local WAV tags & deck telemetry populated",
            )
            self.assertEqual(tele["title"], "Neon Pulse")
            self.assertEqual(tele["year"], "2026")
            self.assertEqual(tele["genre"], "Synthwave")
            self.assertEqual(tele["khz"], "44")
            self.assertTrue(tele["stereo"])
            self.assertFalse(tele["mono"])

            # Verify Mono track lights #mono and turns off #stereo
            c.page_js("locPlay(1);")
            tele_mono = c.wait_until(
                lambda: c.page_js("""
                    if (!loc.on || loc.i !== 1 || loc.q[1]?.sampleRate !== 22050 || !document.querySelector('#mono')?.classList.contains('on')) return null;
                    return {
                      khz: document.querySelector('#khz')?.textContent,
                      mono: document.querySelector('#mono')?.classList.contains('on'),
                      stereo: document.querySelector('#stereo')?.classList.contains('on'),
                    };
                """),
                timeout=8.0,
                desc="Mono WAV switches deck indicator to mono",
            )
            self.assertEqual(tele_mono["khz"], "22")
            self.assertTrue(tele_mono["mono"])
            self.assertFalse(tele_mono["stereo"])
            c.page_js("locPlay(0);")
            c.wait_until(
                lambda: c.page_js("return loc.on && loc.i === 0 && loc.q[0]?.sampleRate === 44100;"),
                timeout=8.0,
                desc="Return to stereo WAV track 0",
            )
            c.page_js("try { loc.el?.pause(); } catch {}")

            # 2. EQ sliders: ARIA attributes, wheel ±1 dB, keyboard arrows/PageUp, double-click reset to 0 dB & #bal center snap
            slider_res = c.page_js("""
                const b0 = eqEls[0];
                const role = b0.getAttribute('role');
                const vmin = b0.getAttribute('aria-valuemin');
                const vmax = b0.getAttribute('aria-valuemax');
                const tab = b0.tabIndex;
                b0.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true }));
                const afterWheel = eqVals[0];
                b0.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageUp', bubbles: true, cancelable: true }));
                const afterPageUp = eqVals[0];
                b0.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));
                const afterDbl = eqVals[0];
                const balEl = document.querySelector('#bal');
                balEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
                balEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
                const balMoved = bal;
                balEl.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));
                return { role, vmin, vmax, tab, afterWheel, afterPageUp, afterDbl, balMoved, balReset: bal, volRole: document.querySelector('#vol')?.getAttribute('role') };
            """)
            self.assertEqual(slider_res["role"], "slider")
            self.assertEqual(slider_res["vmin"], "-12")
            self.assertEqual(slider_res["vmax"], "12")
            self.assertEqual(slider_res["tab"], 0)
            self.assertEqual(slider_res["afterWheel"], 1)
            self.assertEqual(slider_res["afterPageUp"], 4)
            self.assertEqual(slider_res["afterDbl"], 0)
            self.assertGreater(slider_res["balMoved"], 0.5)
            self.assertEqual(slider_res["balReset"], 0.5)
            self.assertEqual(slider_res["volRole"], "slider")

            # 3. #eqpre opens EQ Presets & DSP Menu + Custom EQ Preset save/apply/delete + DSP Rack & A-B Loop overlay
            c.page_js("document.querySelector('#eqpre')?.click();")
            eq_menu = c.wait_until(
                lambda: c.page_js("""
                    const m = document.querySelector('#menu');
                    if (!m || getComputedStyle(m).display !== 'block') return null;
                    return m.textContent || '';
                """),
                timeout=5.0,
                desc="Clicking #eqpre opens EQ & DSP menu",
            )
            self.assertIn("DAYEQ", eq_menu.upper())
            self.assertIn("SOFT LIMITER", eq_menu.upper())
            self.assertIn("BASS BOOST", eq_menu.upper())
            c.page_js("menuClose();")

            # Save custom preset via modal, apply it, verify persistence, then delete it
            c.page_js("""
                eqVals[0] = 5; eqVals[9] = 4; eqEls.forEach(e => e._draw()); drawEQ();
                eqOpenSavePresetModal();
            """)
            c.wait_until(
                lambda: c.page_js("return !!document.querySelector('#setup.show #eq_save_wrap #eqp_name');"),
                timeout=5.0,
                desc="Save Custom EQ Preset modal opens",
            )
            c.page_js("""
                const inp = document.querySelector('#eqp_name');
                inp.value = 'E2E Warm Studio';
                document.querySelector('#eqp_save')?.click();
            """)
            c.wait_until(
                lambda: c.page_js("return !document.querySelector('#setup')?.classList.contains('show');"),
                timeout=5.0,
                desc="Custom EQ Preset modal closes after save",
            )
            custom_ok = c.page_js("""
                eqResetFlat();
                const applied = applyEqPreset('E2E Warm Studio');
                const b0 = eqVals[0];
                const deleted = eqDeleteCustomPreset('E2E Warm Studio');
                eqResetFlat();
                return { applied, b0, deleted };
            """)
            self.assertTrue(custom_ok["applied"])
            self.assertEqual(custom_ok["b0"], 5)
            self.assertTrue(custom_ok["deleted"])

            # DSP toggles + A-B Loop overlay (#pos_ab)
            dsp_res = c.page_js("""
                locSetLimiter(true);
                locSetBassBoost(true);
                locSetSpeed(1.25, false);
                S.dur = 120000;
                locSetLoopA(15000);
                locSetLoopB(60000);
                const ab = document.querySelector('#pos_ab');
                const st = locGetDspState();
                return {
                  abVisible: !!(ab && !ab.hidden),
                  abWidth: ab ? parseFloat(ab.style.width) : 0,
                  bass: st.bassBoost,
                  speed: st.speed,
                  pitchLock: st.pitchLock,
                };
            """)
            self.assertTrue(dsp_res["abVisible"])
            self.assertGreater(dsp_res["abWidth"], 20)
            self.assertTrue(dsp_res["bass"])
            self.assertEqual(dsp_res["speed"], 1.25)
            self.assertFalse(dsp_res["pitchLock"])

            # 4. All 6 offline Playlist tabs + .m3u round-trip + keygen search egg intact + Track Tag Inspector modal
            tabs_res = c.page_js("""
                const out = {};
                // LISTS keeps Quick Launch Crate accessible with local files loaded
                setView('lists');
                out.listsHasQuick = rows.some(r => r.kind === 'quick');
                out.listsHasLocalEntry = rows.some(r => String(r.label || '').includes('Songs from this PC'));

                // LIKED: toggle local favorite via #like click
                loc.i = 0; S.track = locS(loc.q[0]);
                document.querySelector('#like')?.click();
                setView('liked');
                out.likedCount = rows.length;
                out.likeLit = document.querySelector('#like')?.classList.contains('on');

                // QUEUE: add Up-Next item, verify display, clear
                locQueueAdd(1, true);
                setView('queue');
                out.queueHasUpNext = rows.some(r => r.kind === 'loc_queue');
                locQueueClear();

                // RECENT
                setView('recent');
                out.recentCount = rows.length;

                // SEARCH: live local filter by genre
                setView('search');
                const qEl = document.querySelector('#q');
                qEl.value = 'synthwave';
                qEl.dispatchEvent(new Event('input', { bubbles: true }));
                out.searchMatches = rows.length;
                out.searchFirst = rows[0]?.trackObj?.name || '';

                // DEVICE: offline audio engine & DSP summary
                setView('devices');
                out.deviceRows = rows.length;

                // .m3u export/import reorder round-trip
                const m3u = buildM3u([loc.q[1], loc.q[0]]);
                const imp = plImportM3u(m3u);
                out.m3uMatched = imp.matched;
                out.firstAfterM3u = loc.q[0]?.name || '';
                return out;
            """)
            self.assertTrue(tabs_res["listsHasQuick"])
            self.assertTrue(tabs_res["listsHasLocalEntry"])
            self.assertGreaterEqual(tabs_res["likedCount"], 1)
            self.assertTrue(tabs_res["likeLit"])
            self.assertTrue(tabs_res["queueHasUpNext"])
            self.assertGreaterEqual(tabs_res["recentCount"], 1)
            self.assertEqual(tabs_res["searchMatches"], 1)
            self.assertEqual(tabs_res["searchFirst"], "Neon Pulse")
            self.assertGreaterEqual(tabs_res["deviceRows"], 8)
            self.assertEqual(tabs_res["m3uMatched"], 2)
            self.assertEqual(tabs_res["firstAfterM3u"], "Mono Echo")

            # Verify offline search still triggers 'keygen' easter egg cleanly
            c.page_js("""
                const qEl = document.querySelector('#q');
                qEl.value = 'keygen';
                document.querySelector('#qgo')?.click();
            """)
            c.wait_until(
                lambda: c.page_js("return !!document.querySelector('#setup.show') && (document.querySelector('#setup .h')?.textContent || '').toLowerCase().includes('keygen');"),
                timeout=6.0,
                desc="Offline search still triggers Keygen easter egg",
            )
            c.page_js("closeSetupModal();")

            # Screenshot Desktop Dark (with A-B loop visible on #pos and local playlist open)
            c.page_js("locView();")
            pathlib.Path("/tmp/daydeck_desktop_dark.png").write_bytes(
                base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"])
            )

            # Open Track Tag Inspector modal & verify tags + embedded lyrics render cleanly in Daycast Light
            c.page_js("applyTheme('daycast'); plShowTrackInfo(loc.q[1]);")
            info_check = c.wait_until(
                lambda: c.page_js("""
                    const wrap = document.querySelector('#setup.show #pl_info_wrap');
                    if (!wrap) return null;
                    return {
                      text: wrap.textContent || '',
                      lyr: document.querySelector('#pl_info_lyr')?.textContent || '',
                      theme: document.body.dataset.theme,
                      scrollW: document.documentElement.scrollWidth,
                      winW: window.innerWidth,
                    };
                """),
                timeout=5.0,
                desc="Track Tag Inspector modal opens in Daycast light theme",
            )
            self.assertEqual(info_check["theme"], "daycast")
            self.assertIn("Neon Pulse", info_check["text"])
            self.assertIn("Synthwave", info_check["text"])
            self.assertIn("Welcome to DayDeck", info_check["lyr"])
            self.assertLessEqual(info_check["scrollW"], info_check["winW"] + 1)
            pathlib.Path("/tmp/daydeck_desktop_daycast.png").write_bytes(
                base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"])
            )

            # 5. Mobile Portrait 390x844 — zero horizontal overflow with Track Info modal & DayDeck windows
            c.cmd("WebDriver:SetWindowRect", {"width": 390, "height": 844})
            c.wait_until(
                lambda: c.page_js("return window.innerWidth <= 420 && window.innerHeight > window.innerWidth && document.body.classList.contains('phone');"),
                timeout=8.0,
                desc="Mobile 390x844 resize + body.phone layout",
            )
            mob_p = c.page_js("return { scrollW: document.documentElement.scrollWidth, winW: window.innerWidth };")
            self.assertLessEqual(mob_p["scrollW"], mob_p["winW"] + 1)
            pathlib.Path("/tmp/daydeck_mobile_390.png").write_bytes(
                base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"])
            )

            # 6. Mobile Landscape 844x390 — zero horizontal overflow
            c.cmd("WebDriver:SetWindowRect", {"width": 844, "height": 390})
            c.wait_until(
                lambda: c.page_js("return window.innerWidth >= 800 && window.innerHeight <= 420 && !document.body.classList.contains('phone');"),
                timeout=8.0,
                desc="Mobile landscape 844x390 resize + desktop layout",
            )
            c.page_js("closeSetupModal(); applyTheme('steel');")
            mob_l = c.page_js("return { scrollW: document.documentElement.scrollWidth, winW: window.innerWidth };")
            self.assertLessEqual(mob_l["scrollW"], mob_l["winW"] + 1)
            pathlib.Path("/tmp/daydeck_mobile_844.png").write_bytes(
                base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"])
            )

            self.assertEqual(c.eval_js("return window.__ddErrors;"), [])
        finally:
            try:
                c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
            except Exception:
                pass
            try:
                c.page_js("""
                    try { if (typeof closeSetupModal === 'function') closeSetupModal(); } catch {}
                    try { if (typeof menuClose === 'function') menuClose(); } catch {}
                    try { if (typeof locClearLoop === 'function') locClearLoop(true); } catch {}
                    try { if (typeof locSetSpeed === 'function') locSetSpeed(1.0, true); } catch {}
                    try { if (typeof locSetLimiter === 'function') locSetLimiter(true); } catch {}
                    try { if (typeof locSetBassBoost === 'function') locSetBassBoost(false); } catch {}
                    try { if (typeof locSetStereoWidth === 'function') locSetStereoWidth(1.0); } catch {}
                    try { if (typeof locClearLibrary === 'function') locClearLibrary(); } catch {}
                    try { if (typeof eqResetFlat === 'function') eqResetFlat(); } catch {}
                    try { if (typeof applyTheme === 'function') applyTheme('steel'); } catch {}
                    for (const k of ['ra_eqcustom','ra_dsp','ra_locshuf','ra_locrep','ra_locfavs','ra_locrecent','ra_eq','ra_pre']) {
                      try { localStorage.removeItem(k); } catch {}
                    }
                """)
            except Exception:
                pass

    def test_visuals_hub_scrapbook_mobile_and_onboarding(self):
        import base64

        c = self.client
        c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
        c.navigate(f"http://127.0.0.1:{self.srv_port}/")
        c.wait_until(
            lambda: c.page_js(
                "return typeof vizSyncBar === 'function' && typeof photoStudioOpen === 'function' "
                "&& typeof showHello === 'function' && typeof showHow === 'function' "
                "&& typeof interestsGet === 'function';"
            ),
            timeout=15.0,
            desc="DayAmp Visuals Hub, Scrapbook & Onboarding boot",
        )
        c.page_js("localStorage.removeItem('ra_interests');")
        c.navigate("about:blank")
        c.navigate(f"http://127.0.0.1:{self.srv_port}/")
        c.wait_until(
            lambda: c.page_js(
                "return typeof vizSyncBar === 'function' && typeof photoStudioOpen === 'function' "
                "&& typeof showHello === 'function' && typeof showHow === 'function' "
                "&& typeof interestsGet === 'function';"
            ),
            timeout=15.0,
            desc="DayAmp Visuals Hub clean boot",
        )
        c.page_js(
            "window.__gvErrors = [];"
            "window.addEventListener('error', e => window.__gvErrors.push('err:' + (e.message || e)));"
            "window.addEventListener('unhandledrejection', e => window.__gvErrors.push('rej:' + String(e.reason || e)));"
        )

        try:
            # 0. Zero eager ra_interests write on boot + Visuals Hub switcher checks
            self.assertEqual(c.eval_js("return localStorage.getItem('ra_interests');"), None)
            c.page_js("closeSetupModal(); applyTheme('outrun'); showWin('viz', true); place();")
            hub_init = c.page_js("""
                return {
                  ttl: document.querySelector('#viz .tb .ttl')?.textContent,
                  hasSrc: !!document.querySelector('#vizsrc'),
                  milkOn: document.querySelector('#vs_milk')?.classList.contains('on'),
                  vizW: document.querySelector('#viz')?.getBoundingClientRect?.().width || 0,
                };
            """)
            self.assertEqual(hub_init["ttl"], "DAYAMP VISUALS")
            self.assertTrue(hub_init["hasSrc"])
            self.assertTrue(hub_init["milkOn"])
            self.assertGreaterEqual(hub_init["vizW"], 270)

            # Switch sources directly from #vizsrc
            c.page_js("document.querySelector('#vs_mugen').click();")
            c.wait_until(
                lambda: c.page_js("return mgb.on && document.querySelector('#vs_mugen')?.classList.contains('on') && String(document.querySelector('#pname')?.textContent || '').includes('M.U.G.E.N.:');"),
                timeout=8.0,
                desc="Visuals Hub switches to MUGEN stage",
            )
            pathlib.Path("/tmp/goal_desktop_viz_hub.png").write_bytes(
                base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"])
            )
            c.page_js("document.querySelector('#vs_cyber').click();")
            c.wait_until(
                lambda: c.page_js("return cyber.on && document.querySelector('#vs_cyber')?.classList.contains('on') && String(document.querySelector('#pname')?.textContent || '').includes('Gibson');"),
                timeout=5.0,
                desc="Visuals Hub switches to 3D Gibson",
            )
            c.page_js("document.querySelector('#vs_milk').click();")
            c.wait_until(
                lambda: c.page_js("return !cyber.on && !mgb.on && document.querySelector('#vs_milk')?.classList.contains('on');"),
                timeout=5.0,
                desc="Visuals Hub switches back to MilkDrop",
            )

            # 1. Open Photos & Scrapbook Studio empty -> sample preview & live vibe update + screenshot
            c.page_js("photoStudioOpen();")
            c.wait_until(
                lambda: c.page_js("return document.querySelector('#setup')?.classList.contains('show') && document.querySelector('#phs_prev')?.dataset?.sample === '1';"),
                timeout=5.0,
                desc="Scrapbook Studio empty sample preview visible",
            )
            c.page_js("document.querySelector('#phs_vibes button[data-vibe=\"kitchen\"]')?.click();")
            sample_vibe = c.page_js("""
                return {
                  sample: document.querySelector('#phs_prev')?.dataset?.sample,
                  ovHidden: !!document.querySelector('#phs_sample_ov')?.hidden,
                  layout: document.querySelector('#phs_prev')?.dataset?.layout,
                  surface: document.querySelector('#phs_prev')?.dataset?.surface,
                  stageKids: document.querySelector('#phs_prev_stage')?.children?.length || 0,
                  fullDis: !!document.querySelector('#phs_full')?.disabled,
                };
            """)
            self.assertEqual(sample_vibe["sample"], "1")
            self.assertFalse(sample_vibe["ovHidden"])
            self.assertEqual(sample_vibe["layout"], "pinboard")
            self.assertEqual(sample_vibe["surface"], "cork")
            self.assertGreater(sample_vibe["stageKids"], 0)
            self.assertTrue(sample_vibe["fullDis"])
            pathlib.Path("/tmp/goal_desktop_dark_visuals.png").write_bytes(
                base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"])
            )

            # 2. Interest-driven showHello() + progressive showHow() in Daycast Light theme
            c.page_js("""
                applyTheme('daycast');
                showHello();
            """)
            c.wait_until(
                lambda: c.page_js("return !!document.querySelector('#hl_ints') && !!document.querySelector('#hl_justplay');"),
                timeout=5.0,
                desc="Redesigned showHello in Daycast theme",
            )
            c.page_js("""
                document.querySelector('.hl_icard[data-int=\"visuals\"]').click();
                document.querySelector('.hl_icard[data-int=\"party\"]').click();
                const qcb = document.querySelector('#hl_quiet');
                if (qcb && !qcb.checked) qcb.click();
            """)
            hello_st = c.page_js("""
                return {
                  ints: interestsGet(),
                  mainPinned: document.querySelector('.hl_pinned')?.textContent || '',
                  scrollW: document.documentElement.scrollWidth,
                  winW: window.innerWidth,
                };
            """)
            self.assertEqual(hello_st["ints"], ["visuals", "party"])
            self.assertIn("MAIN", hello_st["mainPinned"])
            self.assertLessEqual(hello_st["scrollW"], hello_st["winW"] + 1)
            pathlib.Path("/tmp/goal_desktop_daycast_welcome.png").write_bytes(
                base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"])
            )
            c.page_js("document.querySelector('#hw').click();")
            c.wait_until(
                lambda: c.page_js("return !!document.querySelector('.how_tabs button[data-hcat=\"foryou\"].on') && !!document.querySelector('details.how_deep');"),
                timeout=5.0,
                desc="Progressive showHow defaults to For You with Go deeper drawers",
            )
            c.page_js("document.querySelector('#cl').click();")

            # 3. Mobile Portrait 390x844 — Scrapbook Studio + Sliders + Demo -> Fullscreen -> Inline Arrange -> TV Toast non-overlap
            c.cmd("WebDriver:SetWindowRect", {"width": 390, "height": 844})
            c.wait_until(
                lambda: c.page_js("return window.innerWidth <= 420 && window.innerHeight > window.innerWidth && document.body.classList.contains('phone');"),
                timeout=8.0,
                desc="Mobile portrait 390x844 settlement",
            )
            c.page_js("applyTheme('daycast'); photoStudioOpen();")
            c.wait_until(
                lambda: c.page_js("return !!document.querySelector('#phs_wrap') && !!document.querySelector('#phs_bright');"),
                timeout=5.0,
                desc="Mobile Scrapbook Studio open",
            )
            mob_sb = c.page_js("""
                const br = document.querySelector('#phs_bright')?.getBoundingClientRect?.();
                return {
                  scrollW: document.documentElement.scrollWidth,
                  winW: window.innerWidth,
                  sliderH: br ? br.height : 0,
                  sampleVisible: !document.querySelector('#phs_sample_ov')?.hidden,
                  vizMsgTxt: document.querySelector('#vizmsg')?.textContent || '',
                };
            """)
            self.assertLessEqual(mob_sb["scrollW"], mob_sb["winW"] + 1)
            self.assertLessEqual(mob_sb["sliderH"], 36)
            self.assertTrue(mob_sb["sampleVisible"])
            self.assertNotIn("DOUBLE-CLICK", mob_sb["vizMsgTxt"])
            pathlib.Path("/tmp/goal_mobile_portrait_scrapbook.png").write_bytes(
                base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"])
            )

            # Demo -> Fullscreen -> Arrange (in-app inline note prompt!) -> TV Mode non-overlapping toast
            c.page_js("applyTheme('noir'); document.querySelector('#phs_demo').click();")
            c.wait_until(
                lambda: c.page_js("return ph.urls.length === 4 && !document.querySelector('#phs_full')?.disabled;"),
                timeout=8.0,
                desc="Mobile Demo Scrapbook loaded 4 frames",
            )
            c.page_js("document.querySelector('#phs_full').click();")
            c.wait_until(
                lambda: c.page_js("return ph.on && document.body.classList.contains('fill');"),
                timeout=5.0,
                desc="View Fullscreen opens fill backdrop on phone",
            )
            c.page_js("setFill(false); photoArrangeSet(true);")
            c.wait_until(
                lambda: c.page_js("return ph.arrange && !document.querySelector('#ph_arr_bar')?.hidden;"),
                timeout=5.0,
                desc="Mobile Arrange Mode opens",
            )
            arr_ui = c.page_js("""
                const hint = document.querySelector('#ph_arr_bar .ph_arr_hint');
                const hDisp = hint ? getComputedStyle(hint).display : 'none';
                document.querySelector('#ph_arr_note')?.click();
                return { hDisp, hasInlinePop: !!document.querySelector('#ph_inline_pop') };
            """)
            self.assertNotEqual(arr_ui["hDisp"], "none")
            self.assertTrue(arr_ui["hasInlinePop"])
            c.page_js("photoArrangeSet(false); idleSet(true, { showHud:true }); tvWandToggle(true); backdropFeedback('Photo 1/4', 'photo');")
            c.wait_until(
                lambda: c.page_js("return document.body.classList.contains('idle') && !document.querySelector('#tv_wand_pop')?.hidden && document.querySelector('#bg_toast')?.classList?.contains('on') && parseFloat(getComputedStyle(document.querySelector('#bg_toast')).opacity) > 0.9;"),
                timeout=5.0,
                desc="Mobile TV Mode + Wand + bg_toast faded in",
            )
            tv_toast_geo = c.page_js("""
                const overlap = (a, b) => !!(a && b && a.height > 0 && b.height > 0 && a.top < b.bottom && a.bottom > b.top && a.left < b.right && a.right > b.left);
                const tr = document.querySelector('#bg_toast')?.getBoundingClientRect?.();
                const cr = document.querySelector('#idcard')?.getBoundingClientRect?.();
                const wr = document.querySelector('#tv_wand_pop')?.getBoundingClientRect?.();
                return {
                  toastTop: tr ? tr.top : -1,
                  hitsCard: overlap(tr, cr),
                  hitsWand: overlap(tr, wr),
                };
            """)
            self.assertFalse(tv_toast_geo["hitsCard"], f"bg_toast overlapped #idcard: {tv_toast_geo}")
            self.assertFalse(tv_toast_geo["hitsWand"], f"bg_toast overlapped #tv_wand_pop: {tv_toast_geo}")
            pathlib.Path("/tmp/goal_mobile_portrait_tv.png").write_bytes(
                base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"])
            )

            # 4. Mobile Landscape 844x390 — zero horizontal overflow on progressive HOW guide
            c.page_js("idleSet(false);")
            c.cmd("WebDriver:SetWindowRect", {"width": 844, "height": 390})
            c.wait_until(
                lambda: c.page_js("return window.innerWidth >= 800 && window.innerHeight <= 420 && !document.body.classList.contains('phone');"),
                timeout=8.0,
                desc="Mobile landscape 844x390 settlement",
            )
            c.page_js("showHow('visuals');")
            c.wait_until(
                lambda: c.page_js("return document.querySelector('#setup')?.classList.contains('show') && !!document.querySelector('.how');"),
                timeout=5.0,
                desc="Mobile landscape progressive HOW open",
            )
            mob_l = c.page_js("return { scrollW: document.documentElement.scrollWidth, winW: window.innerWidth };")
            self.assertLessEqual(mob_l["scrollW"], mob_l["winW"] + 1)
            pathlib.Path("/tmp/goal_mobile_landscape_how.png").write_bytes(
                base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"])
            )

            self.assertEqual(c.eval_js("return window.__gvErrors;"), [])
        finally:
            try:
                c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
            except Exception:
                pass
            try:
                c.page_js("""
                    try { if (typeof photoArrangeSet === 'function') photoArrangeSet(false); } catch {}
                    try { if (typeof setFill === 'function') setFill(false); } catch {}
                    try { if (typeof idleSet === 'function') idleSet(false); } catch {}
                    try { if (typeof cyberOff === 'function') cyberOff(); } catch {}
                    try { if (typeof photoForgetAll === 'function') photoForgetAll(); } catch {}
                    try { if (typeof closeSetupModal === 'function') closeSetupModal(); } catch {}
                    try { if (typeof menuClose === 'function') menuClose(); } catch {}
                    try { if (typeof applyTheme === 'function') applyTheme('steel'); } catch {}
                    for (const k of ['ra_interests','ra_hello','ra_quiet_ui','ra_bg','ra_mgstage','ra_phlayout','ra_phsurface','ra_phframe','ra_phlabels','ra_phmotion','ra_phkb','ra_phfx','ra_phpulse','ra_phevery','ra_phaccent','ra_phn']) {
                      try { localStorage.removeItem(k); } catch {}
                    }
                """)
            except Exception:
                pass

    def test_channel_surf_stickers_and_png_poster_e2e(self):
        c = self.client
        c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
        c.navigate(f"http://127.0.0.1:{self.srv_port}/")
        c.wait_until(lambda: c.page_js("return typeof vizSurfSet === 'function' && typeof photoDownloadPoster === 'function';"))
        c.page_js("window.__gvErrors = []; window.addEventListener('error', e => window.__gvErrors.push(e.message || String(e)));")
        try:
            # 1. Visuals Hub Channel Surf (MilkDrop -> MUGEN -> Photos) + TV Mode HUD & Photo Wand integration
            c.page_js("if (typeof closeSetupModal === 'function') closeSetupModal(); photoLoadDemoScrapbook();")
            c.wait_until(lambda: c.page_js("return typeof ph === 'object' && ph.urls.length >= 4;"))
            c.page_js("""
                showWin('viz', true);
                vizSelectSource('milk');
                vizSurfSet(true, { every: '60s' });
            """)
            c.wait_until(lambda: c.page_js("return document.querySelector('#viz')?.classList.contains('surf-on') && document.querySelector('#pname')?.textContent.startsWith('⟳ ') && document.querySelector('#vs_milk')?.classList.contains('on');"))
            c.page_js("vizSurfStep(1);")
            c.wait_until(lambda: c.page_js("return document.querySelector('#vs_mugen')?.classList.contains('on');"))
            c.page_js("vizSurfStep(1);")
            c.wait_until(lambda: c.page_js("return document.querySelector('#vs_photo')?.classList.contains('on') && typeof ph === 'object' && ph.on;"))

            c.page_js("idleSet(true); tvWandToggle(true);")
            c.wait_until(lambda: c.page_js("return document.body.classList.contains('idle') && !document.querySelector('#tv_wand_pop')?.hidden && !!document.querySelector('#tv_wand_surf') && !!document.querySelector('#tv_wand_export');"))
            tv_bg_txt = c.page_js("return document.querySelector('#tv_bg')?.textContent || '';")
            self.assertIn("⟳", tv_bg_txt)
            pathlib.Path("/tmp/goal2_tv_channel_surf.png").write_bytes(
                base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"])
            )
            c.page_js("idleSet(false); vizSurfSet(false, { quiet: true });")

            # 2. Refresh docs/screenshots/main.png showing modern DAYAMP VISUALS hub + Outrun/Studio look
            c.page_js("""
                applyTheme('outrun');
                applyLayout('studio');
                showWin('viz', true);
                if (typeof setWall === 'function') setWall(false);
                vizSelectSource('milk');
                if (typeof initViz === 'function') initViz(true);
                if (typeof place === 'function') place();
                if (typeof closeSetupModal === 'function') closeSetupModal();
                if (typeof menuClose === 'function') menuClose();
            """)
            c.wait_until(
                lambda: c.page_js("return !!document.querySelector('#vizsrc') && !document.querySelector('#setup')?.classList.contains('show') && (!!(typeof viz === 'object' && viz) || !!(typeof viz2d === 'object' && viz2d));"),
                timeout=8.0,
                desc="Desktop showcase state settled for main.png",
            )
            time.sleep(0.6)
            main_png = ROOT / "docs" / "screenshots" / "main.png"
            main_png.write_bytes(base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"]))
            self.assertGreater(main_png.stat().st_size, 25000, "Refreshed docs/screenshots/main.png looks non-empty")

            # 3. Arrange Mode + Stickers + Scrapbook Studio Canvas 2D PNG Poster Export + Daycast light theme QA
            c.page_js("applyTheme('steel'); bgUse('photo');")
            c.wait_until(lambda: c.page_js("return typeof ph === 'object' && ph.on;"))
            c.page_js("photoArrangeSet(true);")
            c.wait_until(lambda: c.page_js("return !!document.querySelector('#ph_arr_stk') && !document.querySelector('#ph_arr_bar')?.hidden;"))
            c.page_js("photoArrangeSet(false); photoStudioOpen();")
            c.wait_until(lambda: c.page_js("return !!document.querySelector('#phs_export') && !!document.querySelector('#phs_export_fmt') && !!document.querySelector('#phs_stickers_bar');"))

            # Toggle poster aspect ratio 16:9 -> 9:16 -> 16:9
            c.page_js("document.querySelector('#phs_export_fmt').click();")
            self.assertEqual(c.page_js("return document.querySelector('#phs_export_fmt')?.textContent;"), "9:16")
            c.page_js("document.querySelector('#phs_export_fmt').click();")
            self.assertEqual(c.page_js("return document.querySelector('#phs_export_fmt')?.textContent;"), "16:9")

            c.page_js("""
                if (!ph.simsOpen) document.querySelector('#phs_sims_tog').click();
                document.querySelector('[data-stk-kind="cassette"]')?.click();
                document.querySelector('[data-stk-kind="star"]')?.click();
                document.querySelector('[data-stk-kind="heart"]')?.click();
            """)
            c.wait_until(lambda: c.page_js("return document.querySelectorAll('#phs_prev_notes .ph_sticker').length === 3 && document.querySelectorAll('#phs_stickers_list .phs_stk_chip').length === 3;"))

            c.page_js("""
                window.__bbPosterRes = null;
                window.__bbPosterErr = null;
                (async () => {
                  const l = await photoExportPosterCanvas({ format: 'landscape' });
                  const s = await photoExportPosterCanvas({ format: 'story' });
                  const urlL = l.canvas.toDataURL('image/png');
                  const urlS = s.canvas.toDataURL('image/png');
                  window.__bbPosterRes = { lw: l.width, lh: l.height, sw: s.width, sh: s.height, pngL: urlL.startsWith('data:image/png;base64,'), lenL: urlL.length, pngS: urlS.startsWith('data:image/png;base64,'), lenS: urlS.length };
                })().catch(e => { window.__bbPosterErr = String(e); });
            """)
            c.wait_until(lambda: c.page_js("return window.__bbPosterRes !== null || window.__bbPosterErr !== null;"), timeout=8.0)
            self.assertIsNone(c.page_js("return window.__bbPosterErr;"))
            poster_check = c.page_js("return window.__bbPosterRes;")
            self.assertEqual([poster_check["lw"], poster_check["lh"], poster_check["sw"], poster_check["sh"]], [1600, 900, 1080, 1920])
            self.assertTrue(poster_check["pngL"] and poster_check["lenL"] > 5000)
            self.assertTrue(poster_check["pngS"] and poster_check["lenS"] > 5000)
            pathlib.Path("/tmp/goal2_scrapbook_stickers_desktop.png").write_bytes(
                base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"])
            )

            # Daycast light theme Studio visual check
            c.page_js("applyTheme('daycast');")
            time.sleep(0.25)
            pathlib.Path("/tmp/goal2_scrapbook_daycast.png").write_bytes(
                base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"])
            )

            # 4. Mobile Portrait (390x844) & Landscape (844x390) zero horizontal overflow with stickers + export controls open
            c.cmd("WebDriver:SetWindowRect", {"width": 390, "height": 844})
            c.wait_until(lambda: c.page_js("return window.innerWidth <= 420 && document.body.classList.contains('phone');"), timeout=8.0)
            port = c.page_js("return { scrollW: document.documentElement.scrollWidth, winW: window.innerWidth };")
            self.assertLessEqual(port["scrollW"], port["winW"] + 1)
            pathlib.Path("/tmp/goal2_mobile_portrait_studio.png").write_bytes(
                base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"])
            )

            c.cmd("WebDriver:SetWindowRect", {"width": 844, "height": 390})
            c.wait_until(lambda: c.page_js("return window.innerWidth >= 800 && window.innerHeight <= 420 && !document.body.classList.contains('phone');"), timeout=8.0)
            land = c.page_js("return { scrollW: document.documentElement.scrollWidth, winW: window.innerWidth };")
            self.assertLessEqual(land["scrollW"], land["winW"] + 1)
            pathlib.Path("/tmp/goal2_mobile_landscape_studio.png").write_bytes(
                base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"])
            )

            self.assertEqual(c.eval_js("return window.__gvErrors;"), [])
        finally:
            try:
                c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
            except Exception:
                pass
            try:
                c.page_js("""
                    try { if (typeof photoArrangeSet === 'function') photoArrangeSet(false); } catch {}
                    try { if (typeof idleSet === 'function') idleSet(false); } catch {}
                    try { if (typeof vizSurfSet === 'function') vizSurfSet(false, { quiet: true }); } catch {}
                    try { if (typeof photoForgetAll === 'function') photoForgetAll(); } catch {}
                    try { if (typeof closeSetupModal === 'function') closeSetupModal(); } catch {}
                    try { if (typeof applyTheme === 'function') applyTheme('steel'); } catch {}
                    try { if (typeof applyLayout === 'function') applyLayout('studio'); } catch {}
                    for (const k of ['ra_vsurf','ra_interests','ra_hello','ra_quiet_ui','ra_bg','ra_mgstage','ra_phlayout','ra_phsurface','ra_phframe','ra_phlabels','ra_phmotion','ra_phkb','ra_phfx','ra_phpulse','ra_phevery','ra_phaccent','ra_phn']) {
                      try { localStorage.removeItem(k); } catch {}
                    }
                """)
            except Exception:
                pass

    def test_scrapbook_video_milkdrop_songkit_dayprep_jcard_e2e(self):
        c = self.client
        c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
        c.navigate(f"http://127.0.0.1:{self.srv_port}/")
        c.wait_until(lambda: c.page_js("return typeof photoLoadDemoScrapbook === 'function' && typeof songKitOpen === 'function' && typeof photoPrepOpen === 'function';"))
        try:
            c.page_js("""
                if (typeof closeSetupModal === 'function') closeSetupModal();
                window.__skErrors = [];
                window.addEventListener('error', e => window.__skErrors.push(e.message || String(e.error)));
                window.addEventListener('unhandledrejection', e => window.__skErrors.push(e.reason?.message || String(e.reason)));
            """)

            # 1. Load Demo Scrapbook (includes procedural animated GIF89a in card #3)
            c.page_js("photoLoadDemoScrapbook();")
            c.wait_until(lambda: c.page_js("return typeof ph === 'object' && ph.urls.length >= 4;"), timeout=8.0, desc="Demo scrapbook loaded with animated GIF")
            demo_meta = c.page_js("return { count: ph.urls.length, card2Kind: ph.meta[2]?.kind, card2Name: ph.meta[2]?.name };")
            self.assertGreaterEqual(demo_meta["count"], 4)
            self.assertEqual(demo_meta["card2Kind"], "gif")

            # Generate real short WebM clip via MediaRecorder and verify muted/loop/playsInline + Pause Motion + calm pause
            c.page_js("""
                window.__webmRes = null;
                (async () => {
                  try {
                    if (typeof MediaRecorder !== 'function' || typeof HTMLCanvasElement === 'undefined') {
                      window.__webmRes = { supported: false }; return;
                    }
                    const cv = document.createElement('canvas');
                    cv.width = 96; cv.height = 64;
                    if (typeof cv.captureStream !== 'function') { window.__webmRes = { supported: false }; return; }
                    const g = cv.getContext('2d');
                    const stream = cv.captureStream(12);
                    const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp8') ? 'video/webm;codecs=vp8'
                      : (MediaRecorder.isTypeSupported('video/webm') ? 'video/webm' : '');
                    if (!mime) { window.__webmRes = { supported: false }; return; }
                    const chunks = [];
                    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 250000 });
                    rec.ondataavailable = ev => { if (ev.data && ev.data.size) chunks.push(ev.data); };
                    const stopped = new Promise(res => { rec.onstop = res; });
                    rec.start(100);
                    for (let f = 0; f < 4; f++) {
                      g.fillStyle = f % 2 ? '#5ef2ff' : '#ff4fd8';
                      g.fillRect(0, 0, 96, 64);
                      g.fillStyle = '#090d1a';
                      g.fillRect(10 + f * 14, 16, 20, 32);
                      await new Promise(r => setTimeout(r, 85));
                    }
                    rec.stop();
                    await stopped;
                    stream.getTracks().forEach(t => t.stop());
                    const blob = new Blob(chunks, { type: 'video/webm' });
                    const file = new File([blob], 'loop_clip.webm', { type: 'video/webm' });
                    const addR = await photoAdd([file]);
                    photoSetLayout('single', true);
                    photoShow(0, { exactIndex: ph.urls.length - 1 });
                    await new Promise(r => setTimeout(r, 200));
                    const activeV = document.querySelector('#phbg > video.on') || document.querySelector('#phstage video');
                    const before = activeV ? { muted: activeV.muted, loop: activeV.loop, inline: activeV.playsInline } : null;
                    photoSetMotionPaused(true);
                    const pausedMotion = activeV ? activeV.paused : null;
                    photoSetMotionPaused(false);
                    setCalm(true, true);
                    const pausedCalm = activeV ? activeV.paused : null;
                    setCalm(false, true);
                    window.__webmRes = { supported: true, ok: addR.ok, kind: ph.meta[ph.i]?.kind, before, pausedMotion, pausedCalm };
                  } catch (e) {
                    window.__webmRes = { supported: true, error: String(e) };
                  }
                })();
            """)
            webm_res = c.wait_until(lambda: c.page_js("return window.__webmRes;"), timeout=10.0, desc="WebM clip capture & Scrapbook video test")
            if webm_res.get("supported"):
                self.assertIsNone(webm_res.get("error"), f"WebM capture error: {webm_res.get('error')}")
                self.assertTrue(webm_res.get("ok"), f"WebM add failed: {webm_res}")
                self.assertEqual(webm_res.get("kind"), "video")
                self.assertIsNotNone(webm_res["before"])
                self.assertTrue(webm_res["before"]["muted"])
                self.assertTrue(webm_res["before"]["loop"])
                self.assertTrue(webm_res["before"]["inline"])
                self.assertTrue(webm_res["pausedMotion"])
                self.assertTrue(webm_res["pausedCalm"])

            # 2. Switch to Live MilkDrop Surface on single -> auto-switch to polaroid + Studio MilkDrop controls
            c.page_js("""
                photoSetSurface('classic', true);
                photoSetLayout('single', true);
                photoSetSurface('milkdrop', true);
                photoStudioOpen();
            """)
            milk_chk = c.wait_until(lambda: c.page_js("""
                const bar = document.getElementById('phs_milk_bar');
                const spans = document.querySelectorAll('#phs_roll .phs_thumb_pick span').length;
                if (!bar || bar.hidden || spans < 4) return null;
                return {
                  autoSwitched: ph.layout,
                  hasClass: document.body.classList.contains('ph-milk'),
                  badges: [...document.querySelectorAll('#phs_roll .phs_media_badge')].map(el => el.textContent),
                  pickSpans: spans,
                  milkBarVisible: !bar.hidden
                };
            """), timeout=6.0, desc="Scrapbook Studio Live MilkDrop + roll badges")
            self.assertEqual(milk_chk["autoSwitched"], "polaroid")
            self.assertTrue(milk_chk["hasClass"])
            self.assertTrue(milk_chk["milkBarVisible"])
            self.assertIn("GIF", milk_chk["badges"])
            self.assertGreaterEqual(milk_chk["pickSpans"], 4)
            pathlib.Path("/tmp/dayamp_e2e_scrapbook_milkdrop.png").write_bytes(
                base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"])
            )

            # 3. TV Mode Photo Wand MilkDrop & Pause controls
            c.page_js("""
                document.getElementById('cl')?.click();
                enterTV();
            """)
            c.wait_until(lambda: c.page_js("return document.body.classList.contains('idle');"), timeout=5.0)
            c.page_js("tvWandToggle(true);")
            wand_ids = c.wait_until(lambda: c.page_js("""
                const pop = document.getElementById('tv_wand_pop');
                if (!pop || pop.hidden) return null;
                return ['tv_wand_pause','tv_wand_jcard','tv_wand_kit','tv_wand_mprev','tv_wand_mnext'].filter(id => !!document.getElementById(id));
            """), timeout=5.0, desc="TV Mode Photo Wand MilkDrop + J-Card controls")
            self.assertEqual(len(wand_ids), 5)
            c.page_js("tvWandToggle(false); idleSet(false);")
            c.wait_until(lambda: c.page_js("return !document.body.classList.contains('idle');"), timeout=5.0)

            # 4. DayPrep Converter UI (dark)
            c.page_js("""
                photoPrepOpen();
                const heicFake = new File([new Uint8Array([0,0,0,20,0x66,0x74,0x79,0x70,0x68,0x65,0x69,0x63])], 'trip.heic', { type: 'image/heic' });
                const dt = new DataTransfer(); dt.items.add(heicFake);
                const inEl = document.getElementById('prep_file');
                Object.defineProperty(inEl, 'files', { value: dt.files, configurable: true });
                inEl.dispatchEvent(new Event('change'));
            """)
            prep_txt = c.wait_until(lambda: c.page_js("""
                const txt = (document.getElementById('prep_list')?.textContent || '') + '\\n' + (document.getElementById('prep_cli_out')?.textContent || '');
                return txt.includes('trip.heic') && txt.includes('ffmpeg') ? txt : null;
            """), timeout=5.0, desc="DayPrep HEIC inspect & CLI generator")
            self.assertIn("trip.heic", prep_txt)
            self.assertIn("ffmpeg", prep_txt)
            pathlib.Path("/tmp/dayamp_e2e_dayprep.png").write_bytes(
                base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"])
            )

            # 5. DayKit Song Kit modal (SM + UltraStar + Memory badges)
            c.page_js("""
                window.__skReady = false;
                (async () => {
                  try {
                    const smTxt = '#TITLE:Arcade Song;\\n#BPMS:0.000=120.000;\\n#NOTES:\\n     dance-single:\\n     :\\n     Challenge:\\n     10:\\n     0,0,0,0,0:\\n1000\\n0100\\n0010\\n0001\\n,\\n1000\\n0100\\n0010\\n0001\\n;';
                    const usTxt = '#TITLE:Arcade Song\\n#ARTIST:DayAmp\\n#BPM:120\\n#GAP:0\\n: 0 4 60 Ar\\n: 4 4 62 cade\\nE';
                    await songKitHandleFiles([
                      new File([smTxt], 'arcade.sm', { type: 'text/plain' }),
                      new File([usTxt], 'arcade.txt', { type: 'text/plain' })
                    ], 'spotify:track:blackbox_kit_1', { name: 'Arcade Song', artists: 'DayAmp' });
                    await songKitSave('spotify:track:blackbox_kit_1', { bookId: 'default', cardIdx: 2, note: 'Neon Arcade Liner Note', autoApply: true }, { name: 'Arcade Song', artists: 'DayAmp' });
                    await songKitOpen('spotify:track:blackbox_kit_1', { name: 'Arcade Song', artists: 'DayAmp' });
                    window.__skReady = true;
                  } catch (e) { window.__skReady = { error: String(e) }; }
                })();
            """)
            sk_ready = c.wait_until(lambda: c.page_js("return window.__skReady;"), timeout=8.0, desc="Song Kit files saved & modal opened")
            self.assertTrue(sk_ready is True, f"Song Kit setup error: {sk_ready}")
            sk_pills = c.wait_until(lambda: c.page_js("""
                const pills = [...document.querySelectorAll('#sk_badges .sk_pill.on')].map(x => x.textContent);
                return pills.includes('StepMania') && pills.includes('UltraStar') && pills.includes('Memory') ? pills : null;
            """), timeout=5.0, desc="Song Kit pills active")
            self.assertIn("StepMania", sk_pills)
            self.assertIn("UltraStar", sk_pills)
            self.assertIn("Memory", sk_pills)
            pathlib.Path("/tmp/dayamp_e2e_songkit.png").write_bytes(
                base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"])
            )

            # 6. Cassette J-Card 1600x1040 PNG export
            c.page_js("""
                window.__jcardRes = null;
                (async () => {
                  try {
                    S.track = { uri: 'spotify:track:blackbox_kit_1', name: 'Arcade Song', artists: 'DayAmp', dur: 185000 };
                    const res = await photoExportPosterCanvas({ format: 'jcard' });
                    window.__jcardRes = { width: res.width, height: res.height, url: res.canvas.toDataURL('image/png') };
                  } catch (e) { window.__jcardRes = { error: String(e) }; }
                })();
            """)
            jcard_b64 = c.wait_until(lambda: c.page_js("return window.__jcardRes;"), timeout=8.0, desc="J-Card PNG generated")
            self.assertIsNone(jcard_b64.get("error"), f"J-Card error: {jcard_b64.get('error')}")
            self.assertEqual([jcard_b64["width"], jcard_b64["height"]], [1600, 1040])
            pathlib.Path("/tmp/dayamp_e2e_jcard.png").write_bytes(base64.b64decode(jcard_b64["url"].split(",", 1)[1]))

            # 7. Daycast Light desktop + 390x844 mobile zero-overflow check
            c.page_js("applyTheme('daycast');")
            time.sleep(0.2)
            pathlib.Path("/tmp/dayamp_e2e_daycast_desktop.png").write_bytes(
                base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"])
            )
            c.cmd("WebDriver:SetWindowRect", {"width": 390, "height": 844})
            time.sleep(0.25)
            mob_ov = c.page_js("return { sw: document.documentElement.scrollWidth, iw: window.innerWidth };")
            self.assertLessEqual(mob_ov["sw"], mob_ov["iw"] + 2)
            pathlib.Path("/tmp/dayamp_e2e_mobile_390.png").write_bytes(
                base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"])
            )
            c.cmd("WebDriver:SetWindowRect", {"width": 844, "height": 390})
            time.sleep(0.2)
            land_ov = c.page_js("return { sw: document.documentElement.scrollWidth, iw: window.innerWidth };")
            self.assertLessEqual(land_ov["sw"], land_ov["iw"] + 2)
            self.assertEqual(c.eval_js("return window.__skErrors;"), [])
        finally:
            try:
                c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
            except Exception:
                pass
            try:
                c.page_js("""
                    window.__skCleanDone = false;
                    (async () => {
                      try { if (typeof songKitClear === 'function') await songKitClear('spotify:track:blackbox_kit_1'); } catch {}
                      try { if (typeof kvDb === 'function') { await kvDb('del', 'sim:spotify:track:blackbox_kit_1'); await kvDb('del', 'sing:spotify:track:blackbox_kit_1'); } } catch {}
                      try { S.track = null; } catch {}
                      try { if (typeof photoArrangeSet === 'function') photoArrangeSet(false); } catch {}
                      try { if (typeof idleSet === 'function') idleSet(false); } catch {}
                      try { if (typeof photoForgetAll === 'function') await photoForgetAll(); } catch {}
                      try { if (typeof setCalm === 'function') setCalm(false, true); } catch {}
                      try { if (typeof photoSetSurface === 'function') photoSetSurface('classic', true); } catch {}
                      try { if (typeof closeSetupModal === 'function') closeSetupModal(); } catch {}
                      try { if (typeof applyTheme === 'function') applyTheme('steel'); } catch {}
                      try { if (typeof applyLayout === 'function') applyLayout('studio'); } catch {}
                      for (const k of ['ra_bg','ra_phlayout','ra_phsurface','ra_phvidpause','ra_phn','ra_calm']) {
                        try { localStorage.removeItem(k); } catch {}
                      }
                      window.__skCleanDone = true;
                    })();
                """)
                c.wait_until(lambda: c.page_js("return window.__skCleanDone;"), timeout=5.0)
            except Exception:
                pass

    def test_sing_upgrade_features_e2e(self):
        c = self.client
        c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
        c.navigate(f"http://127.0.0.1:{self.srv_port}/")
        c.wait_until(lambda: c.eval_js("return typeof setDayBand === 'function' && typeof singSwitchboardOpen === 'function';"), timeout=15.0, desc="Sing Studio loaded")
        try:
            # 1. Stage Default + Stage Performers + Local Syllable Chart
            c.page_js("""
                window.__su1Ready = false;
                (async () => {
                  if (typeof closeSetupModal === 'function') closeSetupModal();
                  if (typeof mugenEnsureCast === 'function') await mugenEnsureCast();
                  S.track = { uri: 'local:singup1', id: 'singup1', name: 'Encore Song', artists: 'DayAmp', local: true };
                  const txt = '#TITLE:Encore Song\\n#ARTIST:DayAmp\\n#BPM:120\\n#GAP:500\\n: 0 4 0 Hel \\n: 4 4 2 lo \\n: 8 4 4 world\\nE';
                  sng.chart = singParse(txt, { keepLyrics: true });
                  sng.uri = S.track.uri; sng.free = false;
                  setSingStage(true);
                  singDraw(1.1);
                  window.__su1Ready = true;
                })();
            """)
            st_ok = c.wait_until(lambda: c.page_js("return window.__su1Ready && document.body.classList.contains('sngstage') && document.getElementById('sngovc')?.width > 0;"), timeout=10.0)
            self.assertTrue(st_ok)
            pathlib.Path("/tmp/sing_upgrade_stage_default.png").write_bytes(base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"]))

            # 2. Purist UltraStar toggle (classic 5-line staff + sharp bars + no performers/Encore)
            c.page_js("document.getElementById('sst_style').click(); singDraw(1.1);")
            pur_info = c.page_js("return { style: singStyle(), perfHidden: document.getElementById('sst_perf').hidden, drvHidden: document.getElementById('sst_drv').hidden };")
            self.assertEqual(pur_info, {"style": "purist", "perfHidden": True, "drvHidden": True})
            pathlib.Path("/tmp/sing_upgrade_purist.png").write_bytes(base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"]))
            c.page_js("document.getElementById('sst_style').click();")

            # 3. DayBand Co-op split stage (#sngov top 38% + #stpcv bottom 62%)
            c.page_js("setDayBand(true);")
            db_m = c.wait_until(lambda: c.page_js("""
                if (!dayBandOn()) return null;
                const ov = document.getElementById('sngov').getBoundingClientRect();
                const stp = document.getElementById('stpcv').getBoundingClientRect();
                return { ovH: ov.height, ih: innerHeight, stpTop: stp.top, stpH: stp.height };
            """), timeout=6.0, desc="DayBand split stage geometry")
            self.assertLessEqual(abs(db_m["ovH"] / db_m["ih"] - 0.38), 0.05, db_m)
            self.assertGreaterEqual(db_m["stpTop"], db_m["ovH"] - 4, db_m)
            pathlib.Path("/tmp/sing_upgrade_dayband_split.png").write_bytes(base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"]))
            c.page_js("setDayBand(false); setSingStage(false);")

            # 4. Quick Chart Builder synchronous frame-0 canvas preview
            c.page_js("singChartBuilderOpen();")
            cb_px = c.wait_until(lambda: c.page_js("""
                const cv = document.getElementById('scb_prev');
                if (!cv || !document.getElementById('setup')?.classList.contains('show')) return null;
                const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
                let nz = 0; for (let i = 0; i < d.length; i += 40) if (d[i] > 10 || d[i+1] > 10 || d[i+2] > 10) nz++;
                return nz;
            """), timeout=5.0, desc="Quick Chart Builder synchronous canvas preview")
            self.assertGreater(cb_px, 20)
            pathlib.Path("/tmp/sing_upgrade_chart_builder.png").write_bytes(base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"]))

            # 5. DayLine Switchboard in Daycast light theme + 390x844 mobile zero overflow
            c.page_js("applyTheme('daycast'); singSwitchboardOpen(); document.getElementById('sb_sim').click();")
            c.wait_until(lambda: c.page_js("return !!document.getElementById('sng_sb_wrap') && sng.lineQueue.length > 0;"), timeout=5.0)
            pathlib.Path("/tmp/sing_upgrade_switchboard_daycast.png").write_bytes(base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"]))

            c.cmd("WebDriver:SetWindowRect", {"width": 390, "height": 844})
            time.sleep(0.25)
            mob_m = c.page_js("return { sw: document.documentElement.scrollWidth, iw: innerWidth };")
            self.assertLessEqual(mob_m["sw"], mob_m["iw"] + 2, mob_m)
            pathlib.Path("/tmp/sing_upgrade_mobile_390.png").write_bytes(base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"]))
        finally:
            try:
                c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
            except Exception:
                pass
            try:
                c.page_js("try{setDayBand(false);}catch{} try{setSingStage(false);}catch{} try{closeSetupModal();}catch{} try{applyTheme('steel');}catch{} try{LS.del('ra_sngstyle');}catch{} try{sng.chart=null;sng.uri='';S.track=null;}catch{}")
            except Exception:
                pass

    def test_sing_autochart_from_audio_e2e(self):
        c = self.client
        c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
        c.navigate(f"http://127.0.0.1:{self.srv_port}/")
        c.wait_until(lambda: c.eval_js("return typeof singChartBuilderOpen === 'function' && typeof singAutoChartFromFile === 'function';"), timeout=15.0, desc="Auto-Chart Builder loaded")
        try:
            c.page_js("""
                if (typeof closeSetupModal === 'function') closeSetupModal();
                const sr = 22050, dur = 3.2, N = Math.floor(sr * dur);
                const bytes = 44 + N * 4;
                const ab = new ArrayBuffer(bytes), dv = new DataView(ab);
                const wr = (off, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(off + i, s.charCodeAt(i)); };
                wr(0, 'RIFF'); dv.setUint32(4, bytes - 8, true); wr(8, 'WAVE');
                wr(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 2, true);
                dv.setUint32(24, sr, true); dv.setUint32(28, sr * 4, true); dv.setUint16(32, 4, true); dv.setUint16(34, 16, true);
                wr(36, 'data'); dv.setUint32(40, N * 4, true);
                for (let i = 0; i < N; i++) {
                  const t = i / sr;
                  const f = t < 0.8 ? 261.63 : t < 1.6 ? 329.63 : t < 2.4 ? 392.00 : 523.25;
                  const v = 0.45 * Math.sin(2 * Math.PI * f * t);
                  const side = 0.8 * Math.sin(2 * Math.PI * 440.0 * t);
                  const l = Math.max(-1, Math.min(1, v + side));
                  const r = Math.max(-1, Math.min(1, v));
                  dv.setInt16(44 + i * 4, Math.round(l * 32767), true);
                  dv.setInt16(44 + i * 4 + 2, Math.round(r * 32767), true);
                }
                const fObj = new File([ab], 'AutoSong.wav', { type: 'audio/wav' });
                loc.q = [{ name: 'AutoSong.wav', artists: 'Synth', uri: 'local:autochart1', file: fObj, isMidi: false }];
                loc.i = 0; loc.on = true;
                S.track = { uri: 'local:autochart1', id: 'autochart1', name: 'AutoSong', artists: 'Synth', local: true };
                lyrFor = S.track.uri;
                lyr = { synced: true, lines: [
                  { t: 100, text: 'First note low' },
                  { t: 900, text: 'Middle note climbs' },
                  { t: 1700, text: 'Fifth interval high' },
                  { t: 2500, text: 'Octave top glow' }
                ] };
                singChartBuilderOpen();
            """)
            c.wait_until(lambda: c.page_js("return !!document.getElementById('scb_auto_local');"), timeout=6.0, desc="Auto-Chart button visible for local file")
            c.eval_js("document.getElementById('scb_auto_local').click();")
            res = c.wait_until(
                lambda: c.page_js("""
                    const st = document.getElementById('scb_stat')?.textContent || '';
                    if (!st.includes('AUDIO SYNC')) return null;
                    return { st, astat: document.getElementById('scb_audio_stat')?.textContent || '' };
                """),
                timeout=12.0,
                desc="1-click audio extraction finishes with AUDIO SYNC",
            )
            self.assertIn("AUDIO SYNC", res["st"], res)
            c.page_js("document.getElementById('scb_oct_up').click(); document.getElementById('scb_off_up').click();")
            polish_st = c.page_js("return document.getElementById('scb_stat')?.textContent || '';")
            self.assertIn("Oct +1", polish_st)
            self.assertIn("+100ms", polish_st)
            pathlib.Path("/tmp/autochart_dark.png").write_bytes(base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"]))

            c.page_js("applyTheme('daycast');")
            time.sleep(0.15)
            pathlib.Path("/tmp/autochart_daycast.png").write_bytes(base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"]))

            c.cmd("WebDriver:SetWindowRect", {"width": 390, "height": 844})
            time.sleep(0.25)
            mob = c.page_js("return { sw: document.documentElement.scrollWidth, iw: innerWidth };")
            self.assertLessEqual(mob["sw"], mob["iw"] + 2, mob)
            pathlib.Path("/tmp/autochart_mobile_390.png").write_bytes(base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"]))

            c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
            c.page_js("applyTheme('steel'); document.getElementById('scb_use').click();")
            st_ok = c.wait_until(lambda: c.page_js("return document.body.classList.contains('sngstage') && sng.chart?.source === 'audio' ? { notes: sng.chart.notes.length, hasLyrics: !!sng.chart.hasLyrics } : null;"), timeout=8.0, desc="Auto-Chart saves and launches Sing Stage")
            self.assertGreaterEqual(st_ok["notes"], 8, st_ok)
            self.assertTrue(st_ok["hasLyrics"], st_ok)
            pathlib.Path("/tmp/autochart_stage.png").write_bytes(base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"]))
        finally:
            try:
                c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
            except Exception:
                pass
            try:
                c.page_js("try{setSingStage(false);}catch{} try{closeSetupModal();}catch{} try{applyTheme('steel');}catch{} try{kvDb('del','sing:local:autochart1');}catch{} try{loc.q=[];loc.i=-1;loc.on=false;S.track=null;lyr=null;lyrFor='';sng.chart=null;sng.uri='';}catch{}")
            except Exception:
                pass

    def test_95_ux_volume_bpm_piano_stage_mugen_bulk(self):
        c = self.client
        c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
        c.navigate(f"http://127.0.0.1:{self.srv_port}/")
        c.wait_until(
            lambda: c.eval_js("return typeof virtualPianoOpen === 'function' && typeof mugenImportDropFiles === 'function' && typeof dayGrooveOpen === 'function' && typeof numbersOpen === 'function';"),
            timeout=15.0,
            desc="Pass 95 UX overhaul modules loaded",
        )
        c.eval_js("window.__p95Errors = []; window.addEventListener('error', e => window.__p95Errors.push(e.message || String(e))); window.addEventListener('unhandledrejection', e => window.__p95Errors.push(String(e.reason))); if (typeof closeSetupModal === 'function') closeSetupModal();")

        try:
            # 1. Volume sliders & master sync + local independent volume + BPM steppers / captions
            c.page_js("setMasterVol(64, { commit: true, flash: false });")
            c.page_js("dayGrooveOpen('metro');")
            dg_info = c.wait_until(
                lambda: c.page_js("""
                    const volEl = document.querySelector('#dg_vol');
                    const mtBpm = document.querySelector('#mt_bpm');
                    const mtCap = document.querySelector('.dg_mt_cap');
                    if (!volEl || !mtBpm || !mtCap) return null;
                    volEl.value = '33';
                    volEl.dispatchEvent(new Event('input', { bubbles: true }));
                    return { dgVal: volEl.value, masterAfterDg: S.volume, mtCap: mtCap.textContent };
                """),
                timeout=8.0,
                desc="DayGroove local volume & Metronome caption",
            )
            self.assertEqual(dg_info["dgVal"], "33")
            self.assertEqual(dg_info["masterAfterDg"], 64)
            self.assertIn("BPM", dg_info["mtCap"])

            c.page_js("closeSetupModal(); numbersOpen();")
            ns_info = c.wait_until(
                lambda: c.page_js("""
                    const volEl = document.querySelector('#ns_vol');
                    if (!volEl) return null;
                    volEl.value = '29';
                    volEl.dispatchEvent(new Event('input', { bubbles: true }));
                    return { nsVal: volEl.value, masterAfterNs: S.volume };
                """),
                timeout=8.0,
                desc="Shortwave local volume independent of master",
            )
            self.assertEqual(ns_info["nsVal"], "29")
            self.assertEqual(ns_info["masterAfterNs"], 64)

            c.page_js("closeSetupModal(); keygenOpen();")
            kg_has_vol = c.wait_until(lambda: c.page_js("return document.querySelector('#kg_vol')?.dataset?.volSlider === 'master';"), timeout=6.0, desc="Keygen volume pill wired")
            self.assertTrue(kg_has_vol)

            c.page_js("closeSetupModal(); setSingStage(true); singDemoStart(0);")
            sst_ok = c.wait_until(lambda: c.page_js("return document.body.classList.contains('sngstage') && document.querySelector('#sst_vol')?.dataset?.volSlider === 'master';"), timeout=8.0, desc="Sing Stage volume pill wired")
            self.assertTrue(sst_ok)
            c.page_js("setSingStage(false); enterTV();")
            tv_ok = c.wait_until(lambda: c.page_js("return document.querySelector('#tv_vol')?.dataset?.volSlider === 'master';"), timeout=6.0, desc="Top bar #tv_vol pill wired")
            self.assertTrue(tv_ok)
            c.page_js("if (typeof idleSet === 'function') idleSet(false);")

            # 2. VirtualPiano Studio & Stage Mode UX overhaul
            c.page_js("""
                const sr = 8000, N = 4000, ab = new ArrayBuffer(44 + N * 2), dv = new DataView(ab);
                const wr = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
                wr(0, 'RIFF'); dv.setUint32(4, 36 + N * 2, true); wr(8, 'WAVE'); wr(12, 'fmt ');
                dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
                dv.setUint32(24, sr, true); dv.setUint32(28, sr * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
                wr(36, 'data'); dv.setUint32(40, N * 2, true);
                loc.q = [{ name: 'StageJamTrack.wav', artists: 'Test Artist', uri: 'local:p95stage', file: new File([ab], 'StageJamTrack.wav', { type: 'audio/wav' }), isMidi: false }];
                loc.i = 0; loc.on = false;
                virtualPianoOpen();
            """)
            vp_stu = c.wait_until(
                lambda: c.page_js("""
                    const v = document.querySelector('#vp_vol');
                    const bpm = document.querySelector('#vp_bpm');
                    if (!v || !bpm) return null;
                    v.value = '48';
                    v.dispatchEvent(new Event('input', { bubbles: true }));
                    const vol48 = S.volume;
                    const winVol48 = document.querySelector('#vp_vol_val')?.textContent;
                    const knobLeft = document.querySelector('#vol .knob')?.style?.left || '';
                    document.querySelector('#vp_vol_mute')?.click();
                    const muted = S.volume;
                    document.querySelector('#vp_vol_mute')?.click();
                    const unmuted = S.volume;
                    const b0 = Number(bpm.value);
                    document.querySelector('#vp_bpm_up')?.click();
                    const bUp = Number(document.querySelector('#vp_bpm')?.value);
                    document.querySelector('#vp_bpm_dn')?.click();
                    return { noTmp: !document.querySelector('#vp_tmp'), vol48, winVol48, knobLeft, scale: masterVolScale(), muted, unmuted, b0, bUp };
                """),
                timeout=8.0,
                desc="Piano Studio volume sync/mute and numeric BPM stepper",
            )
            self.assertTrue(vp_stu["noTmp"])
            self.assertEqual(vp_stu["vol48"], 48)
            self.assertEqual(vp_stu["winVol48"], "48%")
            self.assertTrue(vp_stu["knobLeft"].endswith("px"))
            self.assertAlmostEqual(vp_stu["scale"], 0.48, places=2)
            self.assertEqual(vp_stu["muted"], 0)
            self.assertEqual(vp_stu["unmuted"], 48)
            self.assertEqual(vp_stu["bUp"], vp_stu["b0"] + 5)

            # Enter Stage Mode and test Songs popover (Play-Along local queue + Quick Song load + auto-close)
            c.page_js("vpSetStage(true);")
            c.wait_until(lambda: c.page_js("return document.body.classList.contains('vpstage') && !!document.querySelector('#vp_st_songs') && !!document.querySelector('#vp_st_vol');"), timeout=8.0, desc="Piano Stage Mode active")
            c.page_js("document.querySelector('#vp_st_songs')?.click();")
            songs_pop = c.wait_until(
                lambda: c.page_js("""
                    const pop = document.querySelector('#vp_st_songs_pop');
                    if (!pop || pop.hidden) return null;
                    const txt = pop.textContent || '';
                    const quick2600 = [...pop.querySelectorAll('.vp_quick_name')].find(b => b.textContent.includes('Secret 2600 Arp'));
                    if (!txt.includes('StageJamTrack') || !quick2600) return null;
                    return { hasPlayAlong: txt.includes('StageJamTrack'), tabs: pop.querySelectorAll('.vp_songs_tabs button').length };
                """),
                timeout=6.0,
                desc="Piano Stage Songs popover shows Play-Along local queue & Quick Songs",
            )
            self.assertTrue(songs_pop["hasPlayAlong"])
            self.assertGreaterEqual(songs_pop["tabs"], 3)

            c.page_js("[...document.querySelectorAll('#vp_st_songs_pop .vp_quick_name')].find(b => b.textContent.includes('Secret 2600 Arp'))?.click();")
            loaded_song = c.wait_until(
                lambda: c.page_js("""
                    const pop = document.querySelector('#vp_st_songs_pop');
                    const title = document.querySelector('#vp_st_title')?.textContent || '';
                    if (!pop || !pop.hidden || !title.includes('2600')) return null;
                    return { closed: pop.hidden, title };
                """),
                timeout=6.0,
                desc="Picking song from Stage Songs popover loads it and closes popover",
            )
            self.assertTrue(loaded_song["closed"])

            # Shift + black key release cleanly + Practice out-of-range folding + dark/Daycast screenshots
            c.page_js("""
                vpTransportStop();
                vpSt.active.clear();
                document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Q', code: 'KeyQ', shiftKey: true, bubbles: true }));
                const afterDown = vpSt.active.has(54);
                document.dispatchEvent(new KeyboardEvent('keyup', { key: 'Shift', code: 'ShiftLeft', shiftKey: false, bubbles: true }));
                document.dispatchEvent(new KeyboardEvent('keyup', { key: 'q', code: 'KeyQ', shiftKey: false, bubbles: true }));
                window.__p95ShiftOk = { afterDown, stuck54: vpSt.active.has(54), activeLeft: vpSt.active.size, heldLeft: vpSt.heldCodes.size };
                vpApplyTimeline({ format: 0, ppq: 480, tracks: 1, title: 'LowNote', bpm: 120, dur: 2, notes: [{ t: 0, d: 0.5, m: 24, v: 0.8, ch: 0 }] });
                vpSt.full88 = false; vpSt.cozy = false;
                document.querySelector('#vp_st_opts')?.click();
                document.querySelector('#vp_st_prac')?.click();
                vpSt.pracIdx = 0; vpPracticeSync();
            """)
            prac_res = c.page_js("return { shift: window.__p95ShiftOk, foldHas36: vpSt.pracNeed.has(36), optsOpen: !document.querySelector('#vp_st_opts_pop')?.hidden };")
            self.assertTrue(prac_res["shift"]["afterDown"])
            self.assertFalse(prac_res["shift"]["stuck54"])
            self.assertEqual(prac_res["shift"]["activeLeft"], 0)
            self.assertEqual(prac_res["shift"]["heldLeft"], 0)
            self.assertTrue(prac_res["foldHas36"])
            self.assertTrue(prac_res["optsOpen"])

            # Close Options popover for clean stage screenshots, check dark & Daycast contrast
            c.page_js("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));")
            esc1 = c.wait_until(lambda: c.page_js("return document.querySelector('#vp_st_opts_pop')?.hidden && document.body.classList.contains('vpstage');"), timeout=4.0, desc="First Escape closes Stage popover")
            self.assertTrue(esc1)
            pathlib.Path("/tmp/ux_qa_piano_stage_dark.png").write_bytes(base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"]))

            c.page_js("applyTheme('daycast');")
            time.sleep(0.15)
            pathlib.Path("/tmp/ux_qa_piano_stage_daycast.png").write_bytes(base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"]))

            # Mobile portrait (390x844) + cozyUser preservation + zero horizontal overflow
            c.cmd("WebDriver:SetWindowRect", {"width": 390, "height": 844})
            c.page_js("applyTheme('steel'); vpSetStage(false); vpSt.cozyUser = true; vpSt.full88 = true; vpSt.cozy = false; vpSetStage(true);")
            time.sleep(0.25)
            mob_vp = c.page_js("return { full88: vpSt.full88, sw: document.documentElement.scrollWidth, iw: innerWidth };")
            self.assertTrue(mob_vp["full88"])
            self.assertLessEqual(mob_vp["sw"], mob_vp["iw"] + 2, mob_vp)
            pathlib.Path("/tmp/ux_qa_mobile_390.png").write_bytes(base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"]))

            # Second Escape exits Stage Mode cleanly
            c.page_js("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));")
            esc2 = c.wait_until(lambda: c.page_js("return !document.body.classList.contains('vpstage');"), timeout=4.0, desc="Second Escape exits Piano Stage")
            self.assertTrue(esc2)
            c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
            c.page_js("closeSetupModal();")

            # 3. Games & Party -> DayFight entry, Bulk Multi-Zip M.U.G.E.N. Import, Select & Decluttered HUD
            c.page_js("openMenu({ clientX: 60, clientY: 40, stopPropagation(){} });")
            c.wait_until(lambda: c.page_js("return [...document.querySelectorAll('#menu .mi')].some(el => el.textContent.includes('Games & Party'));"), timeout=5.0, desc="Games & Party menu item visible")
            c.page_js("[...document.querySelectorAll('#menu .mi')].find(el => el.textContent.includes('Games & Party'))?.click();")
            has_df_menu = c.wait_until(lambda: c.page_js("return [...document.querySelectorAll('#menu .mi')].some(el => el.textContent.includes('DayFight! Arcade & Character Select'));"), timeout=5.0, desc="DayFight menu entry inside Games & Party")
            self.assertTrue(has_df_menu)
            c.page_js("menuClose(); mugenStudioOpen();")
            c.wait_until(lambda: c.page_js("return !!document.querySelector('#mgs_drop');"), timeout=6.0, desc="MUGEN Studio open")

            # Bulk drop/import 3 zips (2 fighters + 1 stage) in a single call
            c.page_js("""
                window.__p95Bulk = null;
                (async () => {
                  const pal = new Uint8Array(1024); pal[4] = 240; pal[5] = 90; pal[6] = 220; pal[7] = 255;
                  const px = new Uint8Array(32 * 32).fill(1);
                  const portPx = new Uint8Array(40 * 40).fill(1);
                  const chSff = mugenBuildSffV2(pal, [
                    { g: 0, n: 0, w: 32, h: 32, ax: 16, ay: 32, pixels: px },
                    { g: 9000, n: 0, w: 40, h: 40, ax: 0, ay: 0, pixels: portPx },
                    { g: 9000, n: 1, w: 40, h: 40, ax: 0, ay: 0, pixels: portPx },
                  ]);
                  const mkCh = nm => wszBuildZip([
                    { name: nm + '/' + nm + '.def', data: '[Info]\\nname="' + nm + '"\\n[Files]\\nsprite=' + nm + '.sff\\nanim=' + nm + '.air\\n' },
                    { name: nm + '/' + nm + '.air', data: '[Begin Action 0]\\n0,0, 0,0, 5\\n' },
                    { name: nm + '/' + nm + '.sff', data: chSff },
                  ]);
                  const stSff = mugenBuildSffV2(pal, [{ g: 0, n: 0, w: 32, h: 32, ax: 16, ay: 0, pixels: px }]);
                  const stZip = wszBuildZip([
                    { name: 'BulkArena/BulkArena.def', data: '[Info]\\nname="BulkArena"\\n[StageInfo]\\nzoffset=200\\nlocalcoord=320,240\\n[BGdef]\\nspr=BulkArena.sff\\n[BG 0]\\ntype=normal\\nspriteno=0,0\\nstart=0,0\\n' },
                    { name: 'BulkArena/BulkArena.sff', data: stSff },
                  ]);
                  const files = [
                    new File([mkCh('BulkAlpha')], 'BulkAlpha.zip', { type: 'application/zip' }),
                    new File([mkCh('BulkBeta')], 'BulkBeta.zip', { type: 'application/zip' }),
                    new File([stZip], 'BulkArena.zip', { type: 'application/zip' }),
                  ];
                  window.__p95Bulk = await mugenImportDropFiles(files, 'auto');
                })();
            """)
            bulk_ok = c.wait_until(
                lambda: c.page_js("""
                    const r = window.__p95Bulk;
                    if (!r) return null;
                    const stat = document.querySelector('#mgs_import_stat')?.textContent || '';
                    return { ok: r.ok, bulk: r.bulk, chars: r.chars?.length || 0, stages: r.stages?.length || 0, c0: mgb.cast[0]?.id, c1: mgb.cast[1]?.id, stat };
                """),
                timeout=15.0,
                desc="Multi-zip bulk MUGEN import completes",
            )
            self.assertTrue(bulk_ok["ok"] and bulk_ok["bulk"])
            self.assertEqual(bulk_ok["chars"], 2)
            self.assertEqual(bulk_ok["stages"], 1)
            self.assertEqual(bulk_ok["c0"], "BulkAlpha")
            self.assertEqual(bulk_ok["c1"], "BulkBeta")

            # Open Character Select, verify bulk button & mode description & Shift-click P2
            c.page_js("closeSetupModal(); mugenArcadeSelectOpen();")
            sel_res = c.wait_until(
                lambda: c.page_js("""
                    const imp = document.querySelector('#mgf_sel_imp');
                    const desc = document.querySelector('#mgf_sel_mode_desc')?.textContent || '';
                    const tileA = [...document.querySelectorAll('.mgf_sel_rtile')].find(t => t.dataset.charid === 'BulkAlpha');
                    if (!imp || !desc || !tileA) return null;
                    tileA.dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }));
                    return { hasImp: !!imp, descLen: desc.length, p2AfterShift: mgb.cast[1]?.id };
                """),
                timeout=8.0,
                desc="Arcade Select bulk import button & Shift-click P2",
            )
            self.assertTrue(sel_res["hasImp"])
            self.assertGreater(sel_res["descLen"], 5)
            self.assertEqual(sel_res["p2AfterShift"], "BulkAlpha")

            # Click FIGHT! and inspect decluttered DayFight HUD, Mode/Options popovers, Escape, Dark/Daycast/Landscape screenshots
            c.page_js("document.querySelector('#mgf_sel_go')?.click();")
            df_hud = c.wait_until(
                lambda: c.page_js("""
                    const st = mgb.lib?.fightState?.();
                    if (!document.body.classList.contains('mgfight') || !mgb.fightOn || !st) return null;
                    const modeB = document.querySelector('#mgf_mode');
                    const moreB = document.querySelector('#mgf_more_btn');
                    const volEl = document.querySelector('#mgf_vol');
                    const hint = document.querySelector('#mgf_keys_hint');
                    if (!modeB || !moreB || !volEl || !hint) return null;
                    return { mode: st.mode, cpu: mgb.fightCpu, volSlider: volEl.dataset.volSlider, labDisabled: !!document.querySelector('#mgf_lab')?.disabled };
                """),
                timeout=10.0,
                desc="DayFight starts in versus/sparring with decluttered HUD",
            )
            self.assertEqual(df_hud["mode"], "versus")
            self.assertEqual(df_hud["cpu"], "sparring")
            self.assertEqual(df_hud["volSlider"], "master")
            self.assertFalse(df_hud["labDisabled"])

            # Verify Options popover opens and Escape closes popover without exiting DayFight
            c.page_js("document.querySelector('#mgf_more_btn')?.click();")
            self.assertFalse(c.page_js("return document.querySelector('#mgf_more_pop')?.hidden;"))
            c.page_js("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));")
            df_esc = c.wait_until(lambda: c.page_js("return document.querySelector('#mgf_more_pop')?.hidden && document.body.classList.contains('mgfight');"), timeout=4.0, desc="First Escape closes DayFight Options popover")
            self.assertTrue(df_esc)
            pathlib.Path("/tmp/ux_qa_mugen_dark.png").write_bytes(base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"]))

            c.page_js("applyTheme('daycast');")
            time.sleep(0.15)
            pathlib.Path("/tmp/ux_qa_mugen_daycast.png").write_bytes(base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"]))

            c.cmd("WebDriver:SetWindowRect", {"width": 844, "height": 390})
            c.page_js("applyTheme('steel');")
            time.sleep(0.25)
            land = c.page_js("return { sw: document.documentElement.scrollWidth, iw: innerWidth };")
            self.assertLessEqual(land["sw"], land["iw"] + 2, land)
            pathlib.Path("/tmp/ux_qa_landscape_844.png").write_bytes(base64.b64decode(c.cmd("WebDriver:TakeScreenshot", {"full": False})["value"]))

            errs = c.eval_js("return window.__p95Errors || [];")
            self.assertEqual(errs, [], f"Unexpected JS errors: {errs}")
        finally:
            try:
                c.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 840})
            except Exception:
                pass
            try:
                c.page_js("""
                    window.__p95Clean = false;
                    (async () => {
                      try { mugenFightExit(); } catch {}
                      try { vpSetStage(false); } catch {}
                      try { singDemoStop(); } catch {}
                      try { setSingStage(false); } catch {}
                      try { if (typeof idleSet === 'function') idleSet(false); } catch {}
                      try { closeSetupModal(); } catch {}
                      try { menuClose(); } catch {}
                      try { applyTheme('steel'); } catch {}
                      try { setMasterVol(70, { commit: true, flash: false }); } catch {}
                      try { loc.q = []; loc.i = -1; loc.on = false; S.track = null; } catch {}
                      try { await bgUse('milk'); } catch {}
                      try {
                        for (const nm of ['BulkAlpha', 'BulkBeta']) { try { await mugenCharDelete(nm); } catch {} }
                        for (const st of ['BulkArena']) { try { await kvDb('del', 'mugen:' + st); mgb.list = (mgb.list || []).filter(n => n !== st); } catch {} }
                        for (const k of ['ra_mgcast', 'ra_mgchars', 'ra_mugen', 'ra_mgstage', 'ra_mglist', 'ra_bg']) {
                          try { localStorage.removeItem(k); } catch {}
                        }
                      } catch {}
                      window.__p95Clean = true;
                    })();
                """)
                c.wait_until(lambda: c.eval_js("return window.__p95Clean;"), timeout=6.0, desc="Pass 95 cleanup")
            except Exception:
                pass


