#!/usr/bin/env python3
"""DayAmp Modular Release Builder & Custom Installer (stdlib only).

Builds self-contained custom DayAmp bundles from preset profiles (`bare-bones`,
`classic`, `rhythm`, `party`, `hacker`, `full`) or pick-and-choose modules,
automatically resolving dependencies and pruning unused JS, vendor blobs,
HTML windows, and serve.STATIC routes.

Examples:
    python3 tools/build_release.py --list
    python3 tools/build_release.py --profile bare-bones --out /tmp/dayamp-lite
    python3 tools/build_release.py --profile bare-bones --enable midi,weird --out /tmp/dayamp-lab --zip /tmp/dayamp-lab.zip
    python3 tools/build_release.py --interactive
"""
import argparse
import hashlib
import json
import pathlib
import re
import shutil
import sys
import tarfile
import zipfile

ROOT = pathlib.Path(__file__).resolve().parent.parent

# Canonical desktop module load order matching src/js/boot-loader.js
CANONICAL_DESKTOP_JS = [
    ("core-state.js", "core"),
    ("spotify-api.js", "core"),
    ("audio-tags.js", "core"),
    ("midi-engine.js", "midi"),
    ("local-audio.js", "core"),
    ("milk-guard.js", "core"),
    ("visuals.js", "core"),
    ("steps.js", "steps"),
    ("sing.js", "sing"),
    ("sing-studio.js", "sing"),
    ("eq-playlist.js", "core"),
    ("phone-boxes.js", "phones"),
    ("bbs-cracktro.js", "arcade"),
    ("bonus-eggs.js", "arcade"),
    ("arcade-eggs.js", "arcade"),
    ("twitch-show.js", "party"),
    ("party-games.js", "party"),
    ("virtual-piano.js", "midi"),
    ("weird-machines.js", "weird"),
    ("song-eggs.js", "phones"),
    ("discovery-lyrics.js", "discovery"),
    ("demo-ride.js", "core"),
    ("windows-ui.js", "core"),
]

MODULES = {
    "core": {
        "required": True,
        "deps": [],
        "label": "Core Player + EQ + Playlist + Local Audio + Themes + .wsz Skins",
        "css": ["base.css", "windows.css", "overlays.css"],
        "boot_js": [],
        "vendor": [],
        "win_ids": ["main", "eq", "pl"],
    },
    "milkdrop": {
        "required": False,
        "deps": ["core"],
        "label": "MilkDrop / Butterchurn WebGL2 Visualizer + MUGEN Stages",
        "css": [],
        "boot_js": [],
        "vendor": [
            "butterchurn.min.js",
            "butterchurnPresets.min.js",
            "butterchurnPresetsExtra.min.js",
            "butterchurnPresetsExtra2.min.js",
            "butterchurnPresetsMD1.min.js",
            "stepgen-mugen.js",
        ],
        "win_ids": ["viz"],
    },
    "discovery": {
        "required": False,
        "deps": ["core"],
        "label": "Album Art, Synced Lyrics / Karaoke, Chrono Tuner & Noise Atlas",
        "css": [],
        "boot_js": [],
        "vendor": [],
        "win_ids": ["art", "lyr", "tun", "atl"],
    },
    "steps": {
        "required": False,
        "deps": ["core", "milkdrop"],
        "label": "Step Stream 4-Panel Rhythm Game (.sm/.ssc charts + The Glow)",
        "css": [],
        "boot_js": [],
        "vendor": [],
        "win_ids": ["stp"],
    },
    "sing": {
        "required": False,
        "deps": ["core"],
        "label": "DayAmp Sing Vocal Pitch Game + #mic Phone Mic Controller",
        "css": [],
        "boot_js": ["sing-pitch.js", "mic-page.js"],
        "vendor": [],
        "win_ids": ["sng"],
    },
    "midi": {
        "required": False,
        "deps": ["core"],
        "label": "Binary .mid SMF Synth, Audio-to-MIDI (AMT), 88-Key Disklavier Player Piano & Curated PD Pack",
        "css": [],
        "boot_js": ["sing-pitch.js"],
        "vendor": ["pd-piano-pack.js"],
        "win_ids": [],
    },
    "party": {
        "required": False,
        "deps": ["core"],
        "label": "QR+PIN Phone Host (#party=), Twitch Show, Dayless Buzz-In, DayTrivia, Daypardy! & Day's Line",
        "css": [],
        "boot_js": ["party-page.js"],
        "vendor": ["daypardy-pack.js"],
        "extra_files": ["oauth-callback.html"],
        "win_ids": [],
    },
    "phones": {
        "required": False,
        "deps": ["core"],
        "label": "Phreak Boxes (Blue/Red/Beige/Silver/Green/Black), Phreak Archive, Area Map, WOPR & Song Eggs",
        "css": [],
        "boot_js": [],
        "vendor": [],
        "win_ids": ["amap"],
    },
    "arcade": {
        "required": False,
        "deps": ["core", "phones"],
        "label": "1992 BBS, Keygen, Shortwave, TR-808, VL-100, TB-303, Breakout, Simon, Snake, Metronome",
        "css": [],
        "boot_js": [],
        "vendor": [],
        "win_ids": [],
    },
    "weird": {
        "required": False,
        "deps": ["core", "midi"],
        "label": "Weird Machines Lab (Polyglot Forge, Quine, BF VM, Bytebeat, ROP Synth, Rule 110 CA)",
        "css": [],
        "boot_js": [],
        "vendor": [],
        "win_ids": [],
    },
}

MODULE_ORDER = list(MODULES.keys())

PROFILES = {
    "bare-bones": ["core"],
    "classic": ["core", "milkdrop", "discovery"],
    "rhythm": ["core", "milkdrop", "discovery", "steps", "sing", "midi"],
    "party": ["core", "milkdrop", "discovery", "sing", "party"],
    "hacker": ["core", "milkdrop", "discovery", "midi", "phones", "arcade", "weird"],
    "full": list(MODULE_ORDER),
}


def resolve_modules(profile="full", enable=(), disable=()):
    """Resolve final ordered module list from base profile + enable/disable overrides."""
    if profile not in PROFILES:
        raise ValueError(f"Unknown profile {profile!r}. Choose from: {', '.join(PROFILES)}")
    selected = set(PROFILES[profile])
    for item in enable:
        name = item.strip().lower()
        if not name:
            continue
        if name not in MODULES:
            raise ValueError(f"Unknown module {name!r}. Choose from: {', '.join(MODULE_ORDER)}")
        selected.add(name)

    # Transitive dependency closure for enabled modules
    changed = True
    while changed:
        changed = False
        for mod in list(selected):
            for dep in MODULES[mod]["deps"]:
                if dep not in selected:
                    selected.add(dep)
                    changed = True

    for item in disable:
        name = item.strip().lower()
        if not name:
            continue
        if name not in MODULES:
            raise ValueError(f"Unknown module {name!r}. Choose from: {', '.join(MODULE_ORDER)}")
        if MODULES[name]["required"]:
            raise ValueError(f"Cannot disable required module {name!r}")
        selected.discard(name)

    # Prune dependents whose required dependency was explicitly disabled
    changed = True
    while changed:
        changed = False
        for mod in list(selected):
            if any(dep not in selected for dep in MODULES[mod]["deps"]):
                selected.discard(mod)
                changed = True

    selected.add("core")
    return [m for m in MODULE_ORDER if m in selected]


def _snip_win_div(html, win_id):
    """Remove a balanced `<div class="win..." id="<win_id>">...</div>` block cleanly."""
    pat = re.compile(rf'[ \t]*<div\s+class="win[^"]*"\s+id="{re.escape(win_id)}"[^>]*>')
    m = pat.search(html)
    if not m:
        return html
    pos = m.end()
    depth = 1
    tag_re = re.compile(r"<div\b[^>]*>|</div>")
    while depth > 0:
        nxt = tag_re.search(html, pos)
        if not nxt:
            return html
        if nxt.group(0).startswith("</"):
            depth -= 1
        else:
            depth += 1
        pos = nxt.end()
    while pos < len(html) and html[pos] in "\r\n":
        pos += 1
    return html[:m.start()] + html[pos:]


def _prune_index_html(html, enabled_set, needed_boot_js):
    for mod_name, info in MODULES.items():
        if mod_name not in enabled_set:
            for wid in info["win_ids"]:
                html = _snip_win_div(html, wid)
    all_boot = ["sing-pitch.js", "mic-page.js", "party-page.js"]
    for js_name in all_boot:
        if js_name not in needed_boot_js:
            html = re.sub(
                rf'[ \t]*<script\s+src="/src/js/{re.escape(js_name)}"></script>\r?\n?',
                "",
                html,
            )
    return html


def _generate_shims_js(profile_name, enabled_list):
    enabled_set = set(enabled_list)
    parts = [
        '"use strict";',
        '/* Auto-generated by tools/build_release.py for modular DayAmp build. */',
        f'window.DAYAMP_PROFILE = {json.dumps({"profile": profile_name, "modules": enabled_list})};',
        f'window.DAYAMP_MODULES = new Set({json.dumps(enabled_list)});',
    ]
    if "discovery" not in enabled_set:
        parts.append(
            "const Y0 = 1950, Y1 = new Date().getFullYear(), GENRES = [], KFONTS = {}, KSIZES = {}, KPOS = {}, kopt = { font:'sans', size:'m', pos:'bot', band:false };\n"
            "let aScan = null, aPace = '20s', aHopping = false, tEra = 'ALL', tTuning = false,\n"
            "  tuner = { year:0, order:[] }, tunerUris = new Set(), tYear = 1997, tMore = false,\n"
            "  aMore = false, mbOn = false, kara = false, lyrOff = 0, lyr = null, lyrFor = null, lyrIdx = -1;\n"
            "function drawDial(){}\n"
            "function showCover(){}\n"
            "function renderLyrics(){}\n"
            "function loadLyrics(){}\n"
            "function followYear(){}\n"
            "function hop(){}\n"
            "function tune(){}\n"
            "function loadOwnMap(){}\n"
            "function sizeAtlas(){}\n"
            "function updateHere(){}\n"
            "function setScan(){}\n"
            "function drawAtlas(){}\n"
            "function tickLyrics(){}\n"
            "function setKara(){}\n"
            "function paintKara(){}\n"
            "function applyKara(){}\n"
            "function karaRows(){ return []; }\n"
            "function karaTiming(){ return []; }\n"
            "function atlasMenu(){}"
        )
    if "steps" not in enabled_set:
        parts.append(
            "const STP_MAX = 15, JSCALE = {4:1,5:.84,6:.66,7:.5,8:.38}, STEP_STYLES = {}, STEP_SKINS = {};\n"
            "const stp = { lv:5, notes:[], k:0, styMemo:null, fig:null, run:0 }, sim = { cur:null, ci:0 };\n"
            "const sp = { lv:5, msdT:0, c:450, down:false, judge:4, off:0, auto:true, style:'auto', mash:false, mix:[], skin:'', keys:[], pad:[], feet:false, lone:0, name:'PLAYER 1', two:false };\n"
            "const p2 = { lv:0, notes:[], gen:null, keys:[], pad:[], feet:false, name:'PLAYER 2' };\n"
            "function okKeys(){ return false; }\n"
            "function okPad(){ return false; }\n"
            "function plName(v, d){ return String(v || d || ''); }\n"
            "function setTwo(){}\n"
            "function oicTrack(){}\n"
            "function stepScoreReset(){}\n"
            "function stepUi(){}\n"
            "function lvLabel(){ return 'LV 5'; }\n"
            "function stepTick(){}\n"
            "function padPoll(){}\n"
            "function glowTrack(){}\n"
            "function glowToggle(){}\n"
            "function simOn(){ return false; }\n"
            "function simAttach(){ flash('Step Stream module is not included in this build'); }\n"
            "function stepSetup(){}"
        )
    if "sing" not in enabled_set:
        parts.append(
            "function singChip(){}\n"
            "function singTick(){}\n"
            "function singStart(){}\n"
            "function singFor(){}\n"
            "function singMicOff(){}\n"
            "function singHelp(){}\n"
            "function oicPick(){}\n"
            "function singItems(){ return []; }"
        )
    if "phones" not in enabled_set:
        parts.append(
            "let fakeTitle = null;\n"
            "function foundGet(){ return {}; }\n"
            "function faqOn(){ return false; }\n"
            "function eggFound(){}\n"
            "function eggKey(s){ return String(s || '').toLowerCase(); }\n"
            "function phreak(){ return false; }\n"
            "function fakeTrack(){}\n"
            "function mtvTrack(){}\n"
            "function oicTrack(){}\n"
            "function amNow(){}\n"
            "function amDraw(){}\n"
            "function cheatOpen(){}\n"
            "function showCredits(){ showHow(); }\n"
            "async function doSearch(){\n"
            "  const q = $('#q')?.value.trim(); if(!q) return;\n"
            "  LS.set('ra_view', 'lists');\n"
            "  nav(() => { view = 'search'; markView('search'); setStat('Searching…');\n"
            "    return safe(async () => { const j = await api('/search?type=track,album,artist&limit=10&q=' + encodeURIComponent(q)), ok = x => (x?.items || []).filter(Boolean);\n"
            "      const tr = j => ok(j.tracks).map(t => trackRow(t, playRows)); more(j.tracks?.next, j => [tr(j), j.tracks?.next]);\n"
            "      renderRows([...ok(j.artists).slice(0,3).map(artistRow), ...ok(j.albums).slice(0,4).map(albumRow), ...tr(j)], 'Results for \"' + q + '\"'); }); }, false, true);\n"
            "}\n"
            "function openAlbum(id){ nav(() => { view = 'album'; setStat('Loading album…');\n"
            "  return safe(async () => { const a = await api('/albums/' + id), map = j => (j.items||[]).filter(Boolean).map(t => trackRow(t, () => ctl.playCtx({ context_uri:a.uri, offset:{ uri:t.uri } }), a));\n"
            "    more(a.tracks?.next, j => [map(j), j.next]); renderRows(map(a.tracks || {}), a.name + ' - ' + names(a.artists)); }); }, true); }\n"
            "function openArtist(id, name){ nav(() => { view = 'artist'; setStat('Loading ' + name + '…');\n"
            "  return safe(async () => { const j = await api('/artists/' + id + '/albums?include_groups=album,single&limit=10');\n"
            "    more(j.next, j => [j.items.filter(Boolean).map(albumRow), j.next]); renderRows(j.items.filter(Boolean).map(albumRow), name); }); }, true); }\n"
            "const moreFrom = () => { const t = S.track; if(!t) return; if(t.local) return flash(LOC_OFF); showWin('pl', true); if(t.artistId) openArtist(t.artistId, t.artistName); else if(t.albumId) openAlbum(t.albumId); };\n"
            "async function loadMore(){ if(!nextUrl || !moreFn || loadingMore) return; loadingMore = true; const me = curLoad, fn = moreFn; try{ const j = await api(nextUrl); if(me === curLoad){ const [r, n] = fn(j); nextUrl = n || null; appendRows(r); } }catch(e){ flash(e.message); nextUrl = null; } loadingMore = false; }\n"
            "function rowMenu(ev, i){ const r = rows[i]; if(!r) return; selRow(i); openMenu(ev); }\n"
            "setTimeout(() => {\n"
            "  const q = s => document.querySelector(s);\n"
            "  if(q('#plsearch')) q('#plsearch').onsubmit = e => { e.preventDefault(); doSearch(); };\n"
            "  if(q('#qgo')) q('#qgo').onclick = doSearch;\n"
            "  if(q('#qclr')) q('#qclr').onclick = () => { const el = q('#q'); if(el){ el.value = ''; el.dispatchEvent(new Event('input')); el.focus(); } };\n"
            "  if(q('#plback')) q('#plback').onclick = () => { if(stack.length){ curLoad = stack.pop(); nextUrl = null; moreFn = null; const el = q('#q'); if(el) el.value = ''; curLoad(); } };\n"
            "  if(q('#plmore')) q('#plmore').onclick = loadMore;\n"
            "}, 0);"
        )
    if "party" not in enabled_set:
        parts.append(
            "function partyHostClose(){}\n"
            "function twitchShowTeardown(){}\n"
            "function twitchShowIsConsentPending(){ return false; }"
        )
    return "\n".join(parts) + "\n"


def _prune_serve_py(serve_src, present_files):
    """Rewrite STATIC and GUEST_STATIC in serve.py so only shipped files are routable."""
    route_lines = [
        'STATIC = {',
        '    "/": ("index.html", "text/html; charset=utf-8", "no-store"),',
        '    "/index.html": ("index.html", "text/html; charset=utf-8", "no-store"),',
    ]
    ext_mime = {
        ".html": "text/html; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".js": "text/javascript; charset=utf-8",
        ".png": "image/png",
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".webp": "image/webp",
        ".gif": "image/gif",
        ".svg": "image/svg+xml",
    }
    for rel in sorted(present_files):
        if rel in ("index.html", "serve.py", "MANIFEST.json", "RELEASE_README.txt"):
            continue
        url = "/" + rel
        suffix = pathlib.Path(rel).suffix.lower()
        mime = ext_mime.get(suffix, "application/octet-stream")
        cc = "max-age=86400" if rel.startswith("vendor/") else "no-store"
        route_lines.append(f'    "{url}": ("{rel}", "{mime}", "{cc}"),')
    route_lines.append("}")

    guest_want = [
        "/", "/index.html",
        "/src/css/base.css", "/src/css/windows.css", "/src/css/overlays.css",
        "/src/js/sing-pitch.js", "/src/js/mic-page.js", "/src/js/party-page.js",
        "/src/js/module-shims.js", "/src/js/boot-loader.js",
    ]
    guest_keys = [k for k in guest_want if k in ("/", "/index.html") or k.lstrip("/") in present_files]
    guest_block = "GUEST_STATIC = {k: STATIC[k] for k in (\n    " + ", ".join(f'"{k}"' for k in guest_keys) + ",\n)}"

    new_block = "\n".join(route_lines) + "\n" + guest_block
    pat = re.compile(r"STATIC = \{.*?\nGUEST_STATIC = \{.*?\)\}", re.S)
    replaced, count = pat.subn(new_block, serve_src, count=1)
    if count != 1:
        raise RuntimeError("Could not patch STATIC / GUEST_STATIC block in serve.py")
    return replaced


def build_release(out_dir, profile="full", enable=(), disable=(), force=False, zip_path=None, tar_path=None):
    """Build a standalone custom DayAmp release directory (and optional archives)."""
    enabled_list = resolve_modules(profile=profile, enable=enable, disable=disable)
    enabled_set = set(enabled_list)
    is_full = enabled_set == set(MODULE_ORDER)

    out = pathlib.Path(out_dir).resolve()
    if out == ROOT:
        raise ValueError("Refusing to overwrite source repository directory")
    if out.exists() and any(out.iterdir()):
        if not force:
            raise FileExistsError(f"Output directory {out} is not empty (use --force to overwrite)")
        shutil.rmtree(out)
    (out / "src" / "css").mkdir(parents=True, exist_ok=True)
    (out / "src" / "js").mkdir(parents=True, exist_ok=True)

    present = set()
    # 1. CSS
    for css in MODULES["core"]["css"]:
        shutil.copy2(ROOT / "src" / "css" / css, out / "src" / "css" / css)
        present.add(f"src/css/{css}")

    # 2. Boot scripts (pre-loader)
    needed_boot_js = []
    for mod in enabled_list:
        for bjs in MODULES[mod]["boot_js"]:
            if bjs not in needed_boot_js:
                needed_boot_js.append(bjs)
                shutil.copy2(ROOT / "src" / "js" / bjs, out / "src" / "js" / bjs)
                present.add(f"src/js/{bjs}")

    # 3. Desktop JS modules in canonical order
    desktop_js = []
    if not is_full:
        shims_txt = _generate_shims_js(profile, enabled_list)
        (out / "src" / "js" / "module-shims.js").write_text(shims_txt, encoding="utf-8")
        desktop_js.append("module-shims.js")
        present.add("src/js/module-shims.js")

    for js_file, owner in CANONICAL_DESKTOP_JS:
        if owner in enabled_set:
            shutil.copy2(ROOT / "src" / "js" / js_file, out / "src" / "js" / js_file)
            desktop_js.append(js_file)
            present.add(f"src/js/{js_file}")

    # 4. Vendor assets & module extra files
    need_vendor = []
    for mod in enabled_list:
        need_vendor.extend(MODULES[mod]["vendor"])
    if need_vendor:
        (out / "vendor").mkdir(parents=True, exist_ok=True)
        for vfile in need_vendor:
            src_v = ROOT / "vendor" / vfile
            if src_v.is_file():
                shutil.copy2(src_v, out / "vendor" / vfile)
                present.add(f"vendor/{vfile}")
    for mod in enabled_list:
        for efile in MODULES[mod].get("extra_files", ()):
            src_e = ROOT / efile
            if src_e.is_file():
                dst_e = out / efile
                dst_e.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(src_e, dst_e)
                present.add(efile)

    # 5. boot-loader.js
    if is_full:
        shutil.copy2(ROOT / "src" / "js" / "boot-loader.js", out / "src" / "js" / "boot-loader.js")
    else:
        mods_json = json.dumps(["/src/js/" + f for f in desktop_js], indent=4)
        loader_txt = (
            '"use strict";\n'
            '(() => {\n'
            '  if ((typeof MIC_PAGE !== "undefined" && MIC_PAGE) || (typeof PARTY_PAGE !== "undefined" && PARTY_PAGE) || (typeof PHOTO_PAGE !== "undefined" && PHOTO_PAGE)) return;\n'
            f'  const modules = {mods_json};\n'
            '  for (const src of modules) {\n'
            '    const s = document.createElement("script");\n'
            '    s.src = src; s.async = false;\n'
            '    s.onerror = () => console.error("DayAmp: failed to load module", src);\n'
            '    document.body.appendChild(s);\n'
            '  }\n'
            '})();\n'
        )
        (out / "src" / "js" / "boot-loader.js").write_text(loader_txt, encoding="utf-8")
    present.add("src/js/boot-loader.js")

    # 6. index.html
    raw_html = (ROOT / "index.html").read_text(encoding="utf-8")
    pruned_html = raw_html if is_full else _prune_index_html(raw_html, enabled_set, set(needed_boot_js))
    (out / "index.html").write_text(pruned_html, encoding="utf-8")
    present.add("index.html")

    # 7. serve.py
    raw_serve = (ROOT / "serve.py").read_text(encoding="utf-8")
    pruned_serve = raw_serve if is_full else _prune_serve_py(raw_serve, present)
    (out / "serve.py").write_text(pruned_serve, encoding="utf-8")
    present.add("serve.py")

    # 8. Documentation + Manifest
    readme_txt = (
        f"DayAmp Custom Modular Release\n"
        f"=============================\n"
        f"Profile: {profile}\n"
        f"Modules ({len(enabled_list)}/{len(MODULE_ORDER)}): {', '.join(enabled_list)}\n\n"
        f"Quick Start:\n"
        f"  python3 serve.py\n"
        f"  python3 serve.py --guest-port 8601 --require-pin\n"
    )
    (out / "RELEASE_README.txt").write_text(readme_txt, encoding="utf-8")

    files_meta = []
    total_bytes = 0
    for rel in sorted(present | {"RELEASE_README.txt"}):
        data = (out / rel).read_bytes()
        total_bytes += len(data)
        files_meta.append({
            "path": rel,
            "bytes": len(data),
            "sha256": hashlib.sha256(data).hexdigest(),
        })
    manifest = {
        "profile": profile,
        "modules": enabled_list,
        "total_bytes": total_bytes,
        "files": files_meta,
    }
    (out / "MANIFEST.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")

    if zip_path:
        zp = pathlib.Path(zip_path).resolve()
        zp.parent.mkdir(parents=True, exist_ok=True)
        with zipfile.ZipFile(zp, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            for p in sorted(out.rglob("*")):
                if p.is_file():
                    zf.write(p, arcname=f"dayamp-{profile}/{p.relative_to(out)}")

    if tar_path:
        tp = pathlib.Path(tar_path).resolve()
        tp.parent.mkdir(parents=True, exist_ok=True)
        with tarfile.open(tp, "w:gz") as tf:
            for p in sorted(out.rglob("*")):
                if p.is_file():
                    tf.add(p, arcname=f"dayamp-{profile}/{p.relative_to(out)}")

    return manifest


def _module_size(mod_name):
    total = 0
    for bjs in MODULES[mod_name]["boot_js"]:
        total += (ROOT / "src" / "js" / bjs).stat().st_size
    for vf in MODULES[mod_name]["vendor"]:
        p = ROOT / "vendor" / vf
        if p.is_file():
            total += p.stat().st_size
    for ef in MODULES[mod_name].get("extra_files", ()):
        p = ROOT / ef
        if p.is_file():
            total += p.stat().st_size
    for js_file, owner in CANONICAL_DESKTOP_JS:
        if owner == mod_name:
            total += (ROOT / "src" / "js" / js_file).stat().st_size
    return total


def print_catalog():
    print("DayAmp Profiles:")
    for name, mods in PROFILES.items():
        print(f"  {name:12s} -> {', '.join(mods)}")
    print("\nDayAmp Modules:")
    for mod in MODULE_ORDER:
        info = MODULES[mod]
        kb = _module_size(mod) / 1024
        deps = f" [deps: {', '.join(info['deps'])}]" if info["deps"] else " [required]"
        print(f"  {mod:10s} ({kb:7.1f} KB){deps:22s} - {info['label']}")


def interactive_wizard():
    print_catalog()
    prof = input("\nBase profile [bare-bones/classic/rhythm/party/hacker/full] (default bare-bones): ").strip().lower() or "bare-bones"
    if prof not in PROFILES:
        print(f"Unknown profile {prof!r}", file=sys.stderr)
        sys.exit(1)
    en_raw = input("Extra modules to enable (comma-separated, optional): ").strip()
    dis_raw = input("Modules to disable (comma-separated, optional): ").strip()
    out_dir = input("Output directory (default ./dayamp-custom): ").strip() or "./dayamp-custom"
    zip_out = input("Optional .zip output path (blank to skip): ").strip() or None
    m = build_release(
        out_dir=out_dir,
        profile=prof,
        enable=[x for x in en_raw.split(",") if x.strip()],
        disable=[x for x in dis_raw.split(",") if x.strip()],
        force=True,
        zip_path=zip_out,
    )
    print(f"\nBuilt DayAmp release at {out_dir}: profile={m['profile']}, {len(m['modules'])} modules, {m['total_bytes'] / 1024:.1f} KB")


def main():
    ap = argparse.ArgumentParser(description="DayAmp Modular Release Builder & Installer")
    ap.add_argument("--list", action="store_true", help="List available profiles, modules, dependencies, and sizes")
    ap.add_argument("--profile", default="full", help="Base preset profile (default: full)")
    ap.add_argument("--enable", action="append", default=[], help="Comma-separated modules to enable")
    ap.add_argument("--disable", action="append", default=[], help="Comma-separated modules to disable")
    ap.add_argument("--out", help="Destination directory for standalone release")
    ap.add_argument("--force", action="store_true", help="Overwrite non-empty output directory")
    ap.add_argument("--zip", help="Also write compressed .zip archive")
    ap.add_argument("--tar", help="Also write .tar.gz archive")
    ap.add_argument("--interactive", action="store_true", help="Run interactive module picker wizard")
    args = ap.parse_args()

    if args.list:
        print_catalog()
        return
    if args.interactive:
        interactive_wizard()
        return
    if not args.out:
        ap.error("--out is required unless --list or --interactive is passed")

    enable = [x for chunk in args.enable for x in chunk.split(",") if x.strip()]
    disable = [x for chunk in args.disable for x in chunk.split(",") if x.strip()]
    manifest = build_release(
        out_dir=args.out,
        profile=args.profile,
        enable=enable,
        disable=disable,
        force=args.force,
        zip_path=args.zip,
        tar_path=args.tar,
    )
    print(f"OK built profile={manifest['profile']} modules={manifest['modules']} files={len(manifest['files'])} total={manifest['total_bytes']} bytes")


if __name__ == "__main__":
    main()
