/* MUGEN stage reader and painter (MIT, by Dayn1n, bundled as a standalone data-only module):
   DATA ONLY: a stage file can describe sprites, numbers and timings; nothing in one is ever run.
   No stage ships with DayAmp. Stages are files the user picks; they stay in that browser. */
window.DayMugen = (function () {
/* stand-ins for what the two files expect from StepGen's player */
var FILES = new Map();   /* "folder/rel/path" (lower case) -> Blob: the stage the user picked */
function fetch(url) {   /* the files ask for /mugen/<folder>/<path>; they are answered from FILES, never the network */
  var key = String(url).replace(/^\/mugen\//, "").split("/").map(decodeURIComponent).join("/").toLowerCase(), f = FILES.get(key);
  return Promise.resolve(f ? new Response(f, { status: 200, headers: { "Content-Length": String(f.size) } }) : new Response("", { status: 404 }));
}
function $() { return null; }
function liteOn() { return false; }
var bg = { dim: 0.7, mode: "off" }, audio = { playing: false }, DPR = 1, curPalette = "", mods = { reduceFlash: false, mugenThemeArt: true }, app = { song: null, title: "", artist: "" };
/* ============================ MUGEN STAGES: parsers ===========================
 * Text + binary readers for imported MUGEN stages (README "MUGEN stages",
 * docs/MUGEN-STAGES.md; the drawing is 88-mugen-stage.js). Everything here is
 * DATA ONLY: no eval, no Function, no script or URL in a file is ever used, a
 * stage file can only describe sprites, numbers and timings.
 *   .def / .air  mugenParseDef(text): [Info] [Camera] [StageInfo] [BGdef] [BG x]
 *                [Begin Action n] [BGCtrlDef x] [BGCtrl x], keys case-insensitive,
 *                ";" comments, defaults per Elecbyte's bgs.html / air.html
 *   .sff         mugenDecodeSff(bytes): v1 (PCX RLE, shared / own 768-byte
 *                palettes, linked sprites) and v2 / v2.01 (raw, RLE8, RLE5, LZ5,
 *                PNG8 / PNG24 / PNG32, the palette table, linked sprites and palettes)
 *                INDEXES the file (sizes, axes, palettes, where each sprite's bytes
 *                are); mugenSpriteDecode(s) decodes one sprite's pixels when the stage
 *                first needs it (88 decodes the visible layers' sprites, releases the
 *                ones off screen: a 200 MB stage never sits decoded in memory)
 * Robust by construction: every count, offset and size is checked against the
 * buffer and MUGEN_LIMITS before it is used, every decode loop is bounded by its
 * output size and its input length, the whole stage decode runs in slices
 * (yields every MUGEN_LIMITS.sliceMs) under a time budget; a malformed sprite is
 * skipped with a warning, a malformed file loses its sprites - nothing throws
 * out of here and nothing loops. */
// real stages run ~200 MB (D 2026-10-31 06:10): 384 MB a file, 512 MB a stage. stagePixels caps the pixels DECODED at
// once (88 frees the least recently drawn sprites to make room), eagerPixels = a stage this small decodes whole at load,
// liveMs = a sprite not drawn for this long is released (a big stage). budgetMs = the CPU time the sff INDEX may take
// once its bytes are in (never the fetch: R-0065); firstPaintMs = how long a load waits on the layers' first sprites
// before showing what it has (the rest decode as they are drawn); ahead / aheadTicks = a big stage's anim decodes up to
// `ahead` frames in advance, those due within `aheadTicks` ticks (0.2 s)
var MUGEN_LIMITS = { fileBytes: 384 * 1024 * 1024, stageBytes: 512 * 1024 * 1024, defBytes: 2 * 1024 * 1024,
  sprites: 8192, palettes: 4096, dim: 4096, stagePixels: 48 * 1000 * 1000, eagerPixels: 8 * 1000 * 1000, liveMs: 1000, budgetMs: 5000, sliceMs: 8,
  firstPaintMs: 1500, ahead: 3, aheadTicks: 12,
  bgs: 512, ctrlDefs: 128, ctrls: 1024, actions: 2048, frames: 8192, lines: 200000, links: 64,
  charFileBytes: 128 * 1024 * 1024, charBytes: 128 * 1024 * 1024, charPixels: 32 * 1000 * 1000, charEagerPixels: 12 * 1000 * 1000, charMaxPalettes: 12,
  sndFileBytes: 32 * 1024 * 1024, sndEntries: 1024 };
const MG_MB = n => Math.round(n / 1048576) + " MB";

/* ---- text ---------------------------------------------------------------- */
function mugenNums(v, n, dflt) {   // "1, .5,-2" -> [1, 0.5, -2] (n values; NaN / missing -> dflt[i]); clamped to +-1e6
  const parts = String(v == null ? "" : v).split(",");
  const out = [];
  for (let i = 0; i < n; i++) {
    const x = parseFloat(parts[i]);
    out.push(Number.isFinite(x) ? Math.max(-1e6, Math.min(1e6, x)) : dflt[i]);
  }
  return out;
}
function mugenStr(v) { return String(v == null ? "" : v).trim().replace(/^"(.*)"$/, "$1").trim(); }
/** [{head (original case), name (lower), keys: Map(lower key -> raw value), rows: [raw lines]}] */
function mugenSections(text) {
  const out = [];
  let cur = { head: "", name: "", keys: new Map(), rows: [] };
  out.push(cur);
  const lines = String(text).replace(/^(?:\uFEFF|\xEF\xBB\xBF)/, "").split(/\r\n|\r|\n/);
  const n = Math.min(lines.length, MUGEN_LIMITS.lines);
  for (let i = 0; i < n; i++) {
    let s = lines[i];
    let q = false, cut = -1;   // ";" starts a comment unless inside double quotes
    for (let k = 0; k < s.length; k++) { const c = s[k]; if (c === '"') q = !q; else if (c === ";" && !q) { cut = k; break; } }
    if (cut >= 0) s = s.slice(0, cut);
    s = s.trim();
    if (!s) continue;
    const m = /^\[([^\]]*)\]/.exec(s);
    if (m) { cur = { head: m[1].trim(), name: m[1].trim().toLowerCase().replace(/\s+/g, " "), keys: new Map(), rows: [] }; out.push(cur); continue; }
    cur.rows.push(s);
    const eq = s.indexOf("=");
    if (eq > 0) { const k = s.slice(0, eq).trim().toLowerCase(); if (!cur.keys.has(k)) cur.keys.set(k, s.slice(eq + 1).trim()); }
  }
  return out;
}
const MUGEN_BG_TYPES = ["normal", "anim", "parallax", "dummy"];
const MUGEN_TRANS = ["default", "none", "add", "add1", "sub", "addalpha"];
const MUGEN_CTRL_TYPES = ["null", "visible", "enabled", "velset", "veladd", "posset", "posadd", "anim", "sinx", "siny"];
/** one [Begin Action n] block's rows -> {frames: [{g, n, x, y, t, fh, fv, trans, alpha, clsn1, clsn2}], loop} */
function mugenParseAction(rows, warn, label) {
  const frames = [];
  let loop = 0;
  let clsn1Def = [], clsn2Def = [], clsn1 = null, clsn2 = null;
  let expect1 = 0, expect2 = 0, fill1 = null, fill2 = null;
  const clampClsn = v => Number.isFinite(v) ? Math.max(-4096, Math.min(4096, v)) : NaN;
  for (const r of rows) {
    if (/^loopstart\b/i.test(r)) { loop = frames.length; continue; }
    let cm;
    if ((cm = /^clsn([12])default\s*:\s*(-?\d+)/i.exec(r))) {
      const cnt = Math.max(0, Math.min(16, parseInt(cm[2], 10) || 0));
      if (cm[1] === "1") { clsn1Def = []; expect1 = cnt; fill1 = clsn1Def; }
      else { clsn2Def = []; expect2 = cnt; fill2 = clsn2Def; }
      continue;
    }
    if ((cm = /^clsn([12])\s*:\s*(-?\d+)/i.exec(r))) {
      const cnt = Math.max(0, Math.min(16, parseInt(cm[2], 10) || 0));
      if (cm[1] === "1") { clsn1 = []; expect1 = cnt; fill1 = clsn1; }
      else { clsn2 = []; expect2 = cnt; fill2 = clsn2; }
      continue;
    }
    if ((cm = /^clsn([12])\[\s*\d+\s*\]\s*=\s*(.+)$/i.exec(r))) {
      const is1 = cm[1] === "1";
      const target = is1 ? fill1 : fill2;
      const exp = is1 ? expect1 : expect2;
      if (target && exp > 0 && target.length < 16) {
        const nums = cm[2].split(",").slice(0, 4).map(x => clampClsn(parseFloat(x)));
        if (nums.length === 4 && nums.every(Number.isFinite)) target.push(nums);
        if (is1) expect1--; else expect2--;
      }
      continue;
    }
    if (/^(clsn|interpolate)/i.test(r) || r.includes("=") || r.includes(":")) continue;   // unsupported clsn/interpolation: not drawn
    const p = r.split(",").map(x => x.trim());
    if (p.length < 5) { warn(`${label}: element "${r.slice(0, 40)}" has fewer than 5 fields, skipped`); continue; }
    const v = p.slice(0, 5).map(x => parseInt(x, 10));
    if (!Number.isFinite(v[0]) || !Number.isFinite(v[1])) { warn(`${label}: element "${r.slice(0, 40)}" is not numeric, skipped`); continue; }
    // the offsets and the time read like C atoi, as MUGEN does: a field that is not a number is 0 (Shadow Moses'
    // action 4 writes "2,3, 0,o, 60" - a letter o for the y offset; MUGEN draws the frame at y 0, it was skipped)
    for (let i = 2; i < 5; i++) if (!Number.isFinite(v[i])) v[i] = 0;
    const flip = (p[5] || "").toUpperCase(), tr = (p[6] || "").toUpperCase().replace(/\s+/g, "");
    const fClsn1 = (clsn1 !== null ? clsn1 : clsn1Def).slice(0, 16).map(b => b.slice());
    const fClsn2 = (clsn2 !== null ? clsn2 : clsn2Def).slice(0, 16).map(b => b.slice());
    clsn1 = null; clsn2 = null; expect1 = 0; expect2 = 0; fill1 = null; fill2 = null;
    const f = { g: v[0], n: v[1], x: v[2], y: v[3], t: v[4] < 0 ? -1 : Math.max(1, v[4]), fh: flip.includes("H"), fv: flip.includes("V"), trans: null, alpha: [256, 256], clsn1: fClsn1, clsn2: fClsn2 };
    let m;
    if (tr === "A") f.trans = "add";
    else if (tr === "A1") { f.trans = "add"; f.alpha = [256, 128]; }   // air.html: "A1" = additive with the destination at half
    else if (tr === "S") f.trans = "sub";
    else if ((m = /^AS(\d+)D(\d+)$/.exec(tr))) { f.trans = "addalpha"; f.alpha = [Math.min(256, +m[1]), Math.min(256, +m[2])]; }
    frames.push(f);
    if (frames.length >= MUGEN_LIMITS.frames) { warn(`${label}: over ${MUGEN_LIMITS.frames} elements, the rest skipped`); break; }
  }
  return { frames, loop: loop < frames.length ? loop : 0 };
}
/** a stage .def (or an .air: actions only) -> the stage description; never throws */
function mugenParseDef(text, warnings) {
  const W = warnings || [];
  const warn = s => { if (W.length < 200) W.push(s); };
  const S = { info: {}, camera: {}, playerInfo: {}, bound: {}, stage: {}, bgdef: {}, bgs: [], actions: new Map(), ctrlDefs: [], warnings: W };
  let secs;
  try { secs = mugenSections(text); } catch (e) { warn("def: unreadable (" + e.message + ")"); return S; }
  let def = null;
  for (const s of secs) {
    const nm = s.name, K = k => s.keys.get(k);
    let m;
    if (nm === "info") S.info = { name: mugenStr(K("name")), displayname: mugenStr(K("displayname")), author: mugenStr(K("author")), mugenversion: mugenStr(K("mugenversion")) };
    else if (nm === "camera") {
      const c = {};
      for (const k of ["startx", "starty", "boundleft", "boundright", "boundhigh", "boundlow", "tension", "verticalfollow", "floortension", "cuthigh", "cutlow", "overdrawhigh", "overdrawlow", "startzoom", "zoomout", "zoomin"])
        if (s.keys.has(k)) c[k] = mugenNums(K(k), 1, [0])[0];
      S.camera = c;
    } else if (nm === "playerinfo") {
      const pi = {};
      for (const k of ["p1startx", "p2startx", "leftbound", "rightbound"])
        if (s.keys.has(k)) pi[k] = mugenNums(K(k), 1, [0])[0];
      S.playerInfo = pi;
    } else if (nm === "bound") {
      const bd = {};
      for (const k of ["screenleft", "screenright"])
        if (s.keys.has(k)) bd[k] = mugenNums(K(k), 1, [15])[0];
      S.bound = bd;
    } else if (nm === "stageinfo") {
      S.stage = { zoffset: mugenNums(K("zoffset"), 1, [NaN])[0], zoffsetlink: mugenNums(K("zoffsetlink"), 1, [NaN])[0], localcoord: mugenNums(K("localcoord"), 2, [320, 240]),
        xscale: mugenNums(K("xscale"), 1, [1])[0], yscale: mugenNums(K("yscale"), 1, [1])[0], hires: mugenNums(K("hires"), 1, [0])[0] ? 1 : 0 };
    } else if (nm === "bgdef") S.bgdef = { spr: mugenStr(K("spr")), debugbg: mugenNums(K("debugbg"), 1, [0])[0] };
    else if ((m = /^begin action (-?\d+)/.exec(nm))) {
      if (S.actions.size >= MUGEN_LIMITS.actions) { if (S.actions.size === MUGEN_LIMITS.actions) warn(`over ${MUGEN_LIMITS.actions} actions, the rest skipped`); continue; }
      const no = parseInt(m[1], 10);
      if (!S.actions.has(no)) S.actions.set(no, mugenParseAction(s.rows, warn, "action " + no));
    } else if (/^bgctrldef\b/.test(nm)) {
      if (S.ctrlDefs.length >= MUGEN_LIMITS.ctrlDefs) continue;
      def = { label: s.head, looptime: Math.round(mugenNums(K("looptime"), 1, [-1])[0]), ids: s.keys.has("ctrlid") ? mugenNums(K("ctrlid"), 10, Array(10).fill(NaN)).filter(Number.isFinite).map(Math.round) : null, ctrls: [] };
      S.ctrlDefs.push(def);
    } else if (/^bgctrl\b/.test(nm)) {
      const type = (K("type") || "null").trim().toLowerCase().replace(/^enable$/, "enabled");
      if (!MUGEN_CTRL_TYPES.includes(type)) { warn(`[${s.head}]: controller type "${type}" not supported, skipped`); continue; }
      if (!def) { def = { label: "(implicit)", looptime: -1, ids: null, ctrls: [] }; S.ctrlDefs.push(def); }
      if (S.ctrlDefs.reduce((a, d) => a + d.ctrls.length, 0) >= MUGEN_LIMITS.ctrls) continue;
      if (!s.keys.has("time")) { warn(`[${s.head}]: no time, skipped`); continue; }
      const tm = mugenNums(K("time"), 3, [NaN, NaN, -1]);
      if (!Number.isFinite(tm[0])) { warn(`[${s.head}]: bad time, skipped`); continue; }
      const c = { label: s.head, type, start: Math.round(tm[0]), end: Math.round(Number.isFinite(tm[1]) ? tm[1] : tm[0]), loop: Math.round(tm[2]),
        ids: s.keys.has("ctrlid") ? mugenNums(K("ctrlid"), 10, Array(10).fill(NaN)).filter(Number.isFinite).map(Math.round) : null,
        x: s.keys.has("x") ? mugenNums(K("x"), 1, [0])[0] : null, y: s.keys.has("y") ? mugenNums(K("y"), 1, [0])[0] : null,
        value: mugenNums(K("value"), 3, [0, 0, 0]) };
      def.ctrls.push(c);
    } else if (/^bg\b/.test(nm)) {
      if (S.bgs.length >= MUGEN_LIMITS.bgs) { if (S.bgs.length === MUGEN_LIMITS.bgs) warn(`over ${MUGEN_LIMITS.bgs} elements, the rest skipped`); continue; }
      // MUGEN reads the type by its FIRST LETTER (Ikemen-GO's stage.go readBackGround mirrors it: n / a / p / d), so
      // CvS2_Aomori's "type = ani" is an anim there; a normal with an actionno and no spriteno draws the action too
      const tw = (K("type") || "normal").trim().toLowerCase();
      let type = { n: "normal", a: "anim", p: "parallax", d: "dummy" }[tw[0]] || null;
      if (!type) { warn(`[${s.head}]: type "${tw}" not supported, skipped`); continue; }
      if (type === "normal" && s.keys.has("actionno") && !s.keys.has("spriteno")) type = "anim";
      const trans = (K("trans") || "default").trim().toLowerCase();
      const b = { label: s.head, type, layerno: mugenNums(K("layerno"), 1, [0])[0] >= 1 ? 1 : 0,
        spriteno: mugenNums(K("spriteno"), 2, [0, 0]).map(Math.round), actionno: s.keys.has("actionno") ? Math.round(mugenNums(K("actionno"), 1, [0])[0]) : null,
        start: mugenNums(K("start"), 2, [0, 0]), delta: mugenNums(K("delta"), 2, [1, 1]),
        tile: mugenNums(K("tile"), 2, [0, 0]).map(v => Math.max(0, Math.round(v))), tilespacing: mugenNums(K("tilespacing"), 2, [0, 0]),
        trans: MUGEN_TRANS.includes(trans) ? trans : "default", alpha: mugenNums(K("alpha"), 2, [256, 256]).map(v => Math.max(0, Math.min(256, v))),
        id: Math.round(mugenNums(K("id"), 1, [0])[0]), positionlink: mugenNums(K("positionlink"), 1, [0])[0] ? 1 : 0,
        velocity: mugenNums(K("velocity"), 2, [0, 0]), sinx: mugenNums(K("sin.x"), 3, [0, 0, 0]), siny: mugenNums(K("sin.y"), 3, [0, 0, 0]),
        maskwindow: s.keys.has("maskwindow") ? mugenNums(K("maskwindow"), 4, [0, 0, 0, 0]) : null,
        window: s.keys.has("window") ? mugenNums(K("window"), 4, [0, 0, 0, 0]) : null, windowdelta: mugenNums(K("windowdelta"), 2, [0, 0]),
        scalestart: mugenNums(K("scalestart"), 2, [1, 1]), scaledelta: mugenNums(K("scaledelta"), 2, [0, 0]),
        width: s.keys.has("width") ? mugenNums(K("width"), 2, [0, 0]) : null, xscale: s.keys.has("xscale") ? mugenNums(K("xscale"), 2, [1, 1]) : null };
      if (MUGEN_TRANS.includes(trans) === false) warn(`[${s.head}]: trans "${trans}" not supported, drawn as default`);
      // bgs.html: mask defaults to 0, to 1 when trans = add / sub; animated elements are always masked
      b.mask = type === "anim" ? 1 : s.keys.has("mask") ? (mugenNums(K("mask"), 1, [0])[0] ? 1 : 0) : (/^(add|add1|sub|addalpha)$/.test(b.trans) ? 1 : 0);
      if (type === "anim" && b.actionno == null) { warn(`[${s.head}]: anim without actionno, skipped`); continue; }
      if (type === "parallax" && !b.width && !b.xscale) b.xscale = [1, 1];
      if (type === "parallax") b.tile[1] = 0;   // y tiling is ignored for parallax (bgs.html)
      S.bgs.push(b);
    }
  }
  return S;
}

/* ---- binary --------------------------------------------------------------- */
const MUGEN_SIG = [69, 108, 101, 99, 98, 121, 116, 101, 83, 112, 114, 0];   // "ElecbyteSpr\0"
function mugenYielder(budget) {   // await y() in loops: yields every sliceMs, throws "budget" past the stage budget
  let t0 = performance.now();
  const y = async () => {
    const now = performance.now();
    if (now > budget.deadline) throw new Error("decode time budget (" + MUGEN_LIMITS.budgetMs + " ms) used up");
    if (now - t0 > MUGEN_LIMITS.sliceMs) { await new Promise(r => setTimeout(r, 0)); t0 = performance.now(); }
  };
  return y;
}
/* decoders: out = Uint8Array(w * h); every loop ends at the output size or the end of the input
 * (a truncated stream leaves the rest 0 and reports short) */
function mugenRle8(src, out) {
  let i = 0, j = 0;
  const n = out.length, L = src.length;
  while (j < n && i < L) {
    let d = src[i++], k = 1;
    if ((d & 0xC0) === 0x40) { k = d & 0x3F; if (i >= L) break; d = src[i++]; }
    while (k-- > 0 && j < n) out[j++] = d;
  }
  return j;
}
function mugenRle5(src, out) {
  let i = 0, j = 0;
  const n = out.length, L = src.length;
  while (j < n && i + 1 < L) {
    let rl = src[i++];
    const b = src[i++];
    let dl = b & 0x7F, c = 0;
    if (b & 0x80) { if (i >= L) break; c = src[i++]; }
    for (;;) {
      for (let k = 0; k <= rl && j < n; k++) out[j++] = c;
      if (dl-- <= 0 || i >= L) break;
      const e = src[i++];
      c = e & 0x1F; rl = e >> 5;
    }
  }
  return j;
}
function mugenLz5(src, out) {
  const n = out.length, L = src.length;
  if (!L) return 0;
  let i = 1, j = 0, ct = src[0], cts = 0, rb = 0, rbc = 0;
  while (j < n && i < L) {
    let d = src[i++];
    if (ct & (1 << cts)) {
      let dist, k;
      if ((d & 0x3F) === 0) {
        if (i + 1 >= L) break;
        dist = ((d << 2) | src[i++]) + 1;
        k = src[i++] + 3;
      } else {
        rb |= (d & 0xC0) >> rbc;
        rbc += 2;
        k = (d & 0x3F) + 1;
        if (rbc < 8) { if (i >= L) break; dist = src[i++] + 1; } else { dist = rb + 1; rb = 0; rbc = 0; }
      }
      if (dist > j) return j;   // a copy from before the image start: corrupt
      for (let q = 0; q < k && j < n; q++) { out[j] = out[j - dist]; j++; }
    } else {
      let k;
      if ((d & 0xE0) === 0) { if (i >= L) break; k = src[i++] + 8; } else { k = d >> 5; d &= 0x1F; }
      for (let q = 0; q < k && j < n; q++) out[j++] = d;
    }
    if (++cts >= 8) { if (i >= L) break; ct = src[i++]; cts = 0; }
  }
  return j;
}
/** PCX RLE (one scanline at a time, bytes per line = bpl; runs never cross lines) */
function mugenPcxRle(src, out, w, h, bpl) {
  let i = 0, j = 0;
  const L = src.length;
  for (let y = 0; y < h && i < L; y++) {
    let x = 0;
    while (x < bpl && i < L) {
      let d = src[i++], k = 1;
      if (d >= 0xC0) { k = d & 0x3F; if (i >= L) break; d = src[i++]; }
      for (; k > 0 && x < bpl; k--, x++) if (x < w) out[y * w + x] = d;
    }
    j = (y + 1) * w;
  }
  return Math.min(j, out.length);
}
/** zlib inflate through the browser's DecompressionStream, capped (a bomb is cut off at `cap` bytes) */
async function mugenInflate(bytes, cap) {
  if (typeof DecompressionStream !== "function") throw new Error("no DecompressionStream in this browser");
  const ds = new DecompressionStream("deflate");
  const w = ds.writable.getWriter();
  w.write(bytes).catch(() => {}); w.close().catch(() => {});
  const r = ds.readable.getReader();
  const parts = [];
  let n = 0;
  for (;;) {
    const { value, done } = await r.read();
    if (done) break;
    n += value.length;
    if (n > cap) { try { r.cancel(); } catch (e) {} throw new Error("PNG data inflates past its declared size"); }
    parts.push(value);
  }
  const out = new Uint8Array(n);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
/** an indexed PNG (SFF v2 PNG8) -> Uint8Array indices (our own reader: the SFF palette applies, not the PNG's) */
async function mugenPng8(b, w, h) {
  if (b.length < 33 || b[0] !== 0x89 || b[1] !== 0x50 || b[2] !== 0x4E || b[3] !== 0x47) throw new Error("not a PNG");
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let i = 8, ihdr = null;
  const idat = [];
  let total = 0;
  while (i + 12 <= b.length) {
    const len = dv.getUint32(i), type = String.fromCharCode(b[i + 4], b[i + 5], b[i + 6], b[i + 7]);
    if (len > b.length - i - 12) throw new Error("PNG chunk past the end");
    if (type === "IHDR") ihdr = { w: dv.getUint32(i + 8), h: dv.getUint32(i + 12), depth: b[i + 16], ct: b[i + 17], il: b[i + 20] };
    else if (type === "IDAT") { idat.push(b.subarray(i + 8, i + 8 + len)); total += len; }
    else if (type === "IEND") break;
    i += 12 + len;
  }
  if (!ihdr) throw new Error("PNG without IHDR");
  if (ihdr.w > MUGEN_LIMITS.dim || ihdr.h > MUGEN_LIMITS.dim || !ihdr.w || !ihdr.h) throw new Error(`PNG ${ihdr.w}x${ihdr.h} over the ${MUGEN_LIMITS.dim} px cap`);
  if (ihdr.ct !== 3 || ihdr.il !== 0 || ![1, 2, 4, 8].includes(ihdr.depth)) throw new Error(`PNG8 colour type ${ihdr.ct} depth ${ihdr.depth} interlace ${ihdr.il} not supported`);
  if (ihdr.w !== w || ihdr.h !== h) throw new Error(`PNG is ${ihdr.w}x${ihdr.h}, the sprite says ${w}x${h}`);
  const cat = new Uint8Array(total);
  let o = 0;
  for (const p of idat) { cat.set(p, o); o += p.length; }
  const stride = Math.ceil(w * ihdr.depth / 8);
  const raw = await mugenInflate(cat, (stride + 1) * h + 64);
  if (raw.length < (stride + 1) * h) throw new Error("PNG data short");
  const out = new Uint8Array(w * h), prev = new Uint8Array(stride), row = new Uint8Array(stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], base = y * (stride + 1) + 1;
    for (let x = 0; x < stride; x++) {
      const a = x ? row[x - 1] : 0, up = prev[x], c = x ? prev[x - 1] : 0, v = raw[base + x];
      let r;
      if (f === 0) r = v; else if (f === 1) r = v + a; else if (f === 2) r = v + up; else if (f === 3) r = v + ((a + up) >> 1);
      else if (f === 4) { const p = a + up - c, pa = Math.abs(p - a), pb = Math.abs(p - up), pc = Math.abs(p - c); r = v + (pa <= pb && pa <= pc ? a : pb <= pc ? up : c); }
      else throw new Error("PNG filter " + f);
      row[x] = r & 255;
    }
    if (ihdr.depth === 8) out.set(row.subarray(0, w), y * w);
    else { const per = 8 / ihdr.depth, mask = (1 << ihdr.depth) - 1; for (let x = 0; x < w; x++) out[y * w + x] = (row[(x / per) | 0] >> ((per - 1 - (x % per)) * ihdr.depth)) & mask; }
    prev.set(row);
  }
  return out;
}
/** an RGB / RGBA PNG (PNG24 / PNG32) -> ImageData, through the browser's decoder after an IHDR size check */
async function mugenPngRgba(b, w, h) {
  if (b.length < 33 || b[0] !== 0x89 || b[1] !== 0x50) throw new Error("not a PNG");
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength), pw = dv.getUint32(16), ph = dv.getUint32(20);
  if (!pw || !ph || pw > MUGEN_LIMITS.dim || ph > MUGEN_LIMITS.dim) throw new Error(`PNG ${pw}x${ph} over the ${MUGEN_LIMITS.dim} px cap`);
  const bmp = await createImageBitmap(new Blob([b], { type: "image/png" }), { colorSpaceConversion: "none", premultiplyAlpha: "none" });
  const c = document.createElement("canvas"); c.width = bmp.width; c.height = bmp.height;
  const g = c.getContext("2d"); g.drawImage(bmp, 0, 0); bmp.close && bmp.close();
  return g.getImageData(0, 0, c.width, c.height);
}
function mugenPal(src, off, ncol, stride) {   // -> Uint8Array(1024) RGBA, alpha 255 (index 0's transparency is the mask's job)
  const p = new Uint8Array(1024);
  for (let i = 0; i < 256; i++) p[i * 4 + 3] = 255;
  for (let i = 0; i < Math.min(256, ncol); i++) {
    const o = off + i * stride;
    if (o + 2 >= src.length) break;
    p[i * 4] = src[o]; p[i * 4 + 1] = src[o + 1]; p[i * 4 + 2] = src[o + 2];
  }
  return p;
}
/** bytes (Uint8Array) -> {ver, sprites: Map("g,n" -> {g, n, w, h, ax, ay, pal|null, d})} ; warnings pushed.
 *  An INDEX: no pixel is decoded here. d = the pixel holder a linked sprite shares with its source:
 *  {src (where the bytes are), idx|null, rgba|null, cv: {} (88's canvases), px, used, bad} */
async function mugenDecodeSff(b, warnings, budget) {
  const W = warnings || [];
  const warn = s => { if (W.length < 200) W.push(s); };
  const out = { ver: 0, sprites: new Map(), palettes: [], pixels: 0 };
  budget = budget || { deadline: performance.now() + MUGEN_LIMITS.budgetMs, pixels: 0 };
  const y = mugenYielder(budget);
  if (!(b instanceof Uint8Array) || b.length < 64) { warn("sff: file too short"); return out; }
  if (b.length > MUGEN_LIMITS.fileBytes) { warn("sff: over the " + MG_MB(MUGEN_LIMITS.fileBytes) + " file cap"); return out; }
  for (let i = 0; i < 12; i++) if (b[i] !== MUGEN_SIG[i]) { warn("sff: not an Elecbyte sprite file (wrong header)"); return out; }
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const u32 = o => o + 4 <= b.length ? dv.getUint32(o, true) : NaN, u16 = o => o + 2 <= b.length ? dv.getUint16(o, true) : NaN, i16 = o => o + 2 <= b.length ? dv.getInt16(o, true) : 0;
  const ver = b[15];
  out.ver = ver;
  const add = (key, s) => { out.pixels += s.w * s.h; if (!out.sprites.has(key)) out.sprites.set(key, s); return true; };
  const holder = (src, w, h) => ({ src, idx: null, rgba: null, cv: {}, px: w * h, used: 0, bad: false });
  const dimOk = (key, w, h) => {
    if (!(w >= 1 && h >= 1)) { warn(`sprite ${key}: empty size ${w}x${h}, skipped`); return false; }
    if (w > MUGEN_LIMITS.dim || h > MUGEN_LIMITS.dim) { warn(`sprite ${key}: ${w}x${h} over the ${MUGEN_LIMITS.dim} px cap, skipped`); return false; }
    return true;
  };
  try {
    if (ver === 1) {
      const n = u32(20), first = u32(24);
      if (!(n >= 0) || n > MUGEN_LIMITS.sprites) { warn(`sff v1: ${n} sprites over the cap`); return out; }
      const list = [];   // [key | null, sprite | null] by index (links)
      let off = first, prevPal = null, firstPal = null;
      const seen = new Set();
      for (let k = 0; k < n; k++) {
        await y();
        if (!(off >= 32 && off + 32 <= b.length) || seen.has(off)) { warn(`sff v1: sprite ${k} header offset ${off} invalid, the rest skipped`); break; }
        seen.add(off);
        const next = u32(off), ax = i16(off + 8), ay = i16(off + 10), g = u16(off + 12), nn = u16(off + 14), link = u16(off + 16), same = b[off + 18];
        const key = g + "," + nn, data = off + 32;
        // the length as written, cut to the bytes really there (up to the next header / the end of the file): some
        // writers count a 768-byte palette a shared-palette sprite does not carry (observed on an SF2 stage's last sprite)
        let len = u32(off + 4);
        const room = next > data ? next - data : b.length - data;
        if (len > room && room >= 128) len = room;
        if (len === 0) {
          const L = list[link];
          if (link < k && L && L[1]) { const s = Object.assign({}, L[1], { g, n: nn, ax, ay, sharedPal: !!(L[1].sharedPal && (g !== 9000 || nn === 0)) }); out.sprites.has(key) || out.sprites.set(key, s); list.push([key, s]); if (L[1].pal) prevPal = L[1].pal; }
          else { warn(`sprite ${key}: link to ${link} invalid, skipped`); list.push([key, null]); }
        } else if (data + len > b.length || len < 128) { warn(`sprite ${key}: data runs past the end of the file, skipped`); list.push([key, null]); }
        else {
          const pc = b.subarray(data, data + len);
          const pdv = new DataView(pc.buffer, pc.byteOffset, pc.byteLength);
          const enc = pc[2], bpp = pc[3], w = pdv.getUint16(8, true) - pdv.getUint16(4, true) + 1, h = pdv.getUint16(10, true) - pdv.getUint16(6, true) + 1, planes = pc[65], bpl = pdv.getUint16(66, true);
          let s = null;
          if (pc[0] !== 10 || bpp !== 8 || planes !== 1) warn(`sprite ${key}: PCX ${bpp}-bit / ${planes} planes not supported, skipped`);
          else if (dimOk(key, w, h) && bpl >= w && bpl <= w + 8) {
            const own = !(same && prevPal);
            const palBytes = own ? 768 : 0;
            if (own && len < 128 + 768) warn(`sprite ${key}: no room for its palette, skipped`);
            else {
              const pal = own ? mugenPal(pc, len - 768, 256, 3) : prevPal;
              if (!firstPal && pal && g !== 9000) firstPal = pal;
              const sharedPal = !!((g !== 9000 || nn === 0) && (!firstPal || pal === firstPal));
              prevPal = pal;
              s = { g, n: nn, w, h, ax, ay, pal, sharedPal, d: holder({ k: "pcx", pc, enc, bpl, palBytes }, w, h) };
              add(key, s);
            }
          } else if (dimOk(key, w, h)) warn(`sprite ${key}: PCX bytes per line ${bpl} for width ${w}, skipped`);
          list.push([key, s]);
        }
        if (!next) break;
        off = next;
      }
      if (!firstPal && prevPal) firstPal = prevPal;
      if (firstPal) out.palettes.push({ g: 1, n: 1, rgba: firstPal });
      return out;
    }
    if (ver !== 2) { warn(`sff: version ${ver} not supported (1 and 2 are)`); return out; }
    const sprOff = u32(36), n = u32(40), palOff = u32(44), np = u32(48), lofs = u32(52), tofs = u32(60);
    if (!(n <= MUGEN_LIMITS.sprites) || !(np <= MUGEN_LIMITS.palettes)) { warn(`sff v2: ${n} sprites / ${np} palettes over the cap`); return out; }
    if (!(sprOff + 28 * n <= b.length) || !(palOff + 16 * np <= b.length)) { warn("sff v2: the node tables run past the end of the file"); return out; }
    const pals = [], palMeta = [];
    for (let k = 0; k < np; k++) {
      const o = palOff + 16 * k, pg = u16(o), pn = u16(o + 2), ncol = u16(o + 4), link = u16(o + 6), poff = u32(o + 8), plen = u32(o + 12);
      if (plen === 0) {
        const ref = link < k ? pals[link] : null;
        pals.push(ref);
        palMeta.push(ref ? { g: pg, n: pn, rgba: ref } : null);
      } else if (lofs + poff + plen > b.length) {
        warn(`palette ${k}: runs past the end of the file`); pals.push(null); palMeta.push(null);
      } else {
        const pal = mugenPal(b, lofs + poff, Math.min(ncol, plen >> 2), 4);
        pals.push(pal);
        palMeta.push({ g: pg, n: pn, rgba: pal });
      }
    }
    out.palettes = palMeta.filter(Boolean).slice(0, MUGEN_LIMITS.palettes);
    const nodes = [];
    for (let k = 0; k < n; k++) {
      const o = sprOff + 28 * k;
      nodes.push({ g: u16(o), n: u16(o + 2), w: u16(o + 4), h: u16(o + 6), ax: i16(o + 8), ay: i16(o + 10), link: u16(o + 12), fmt: b[o + 14], depth: b[o + 15],
        off: u32(o + 16), len: u32(o + 20), pal: u16(o + 24), flags: u16(o + 26) });
    }
    const done = [];
    for (let k = 0; k < n; k++) {
      await y();
      const N = nodes[k], key = N.g + "," + N.n;
      let src = N, hops = 0;
      while (src.len === 0 && hops++ < MUGEN_LIMITS.links) { if (src.link >= n || src.link === nodes.indexOf(src)) { src = null; break; } src = nodes[src.link]; }
      if (!src || src.len === 0) { warn(`sprite ${key}: link invalid, skipped`); done.push(null); continue; }
      if (src !== N) {   // a link: the source's pixels (one shared holder), this node's axis
        const si = nodes.indexOf(src), S0 = done[si];
        if (si < k && S0) { const s = Object.assign({}, S0, { g: N.g, n: N.n, ax: N.ax, ay: N.ay }); if (!out.sprites.has(key)) out.sprites.set(key, s); done.push(s); }
        else { warn(`sprite ${key}: links forward or to a skipped sprite, skipped`); done.push(null); }
        continue;
      }
      if (!dimOk(key, N.w, N.h)) { done.push(null); continue; }
      const base = ((N.flags & 1) ? tofs : lofs) + N.off;
      if (!(base >= 0) || base + N.len > b.length) { warn(`sprite ${key}: data runs past the end of the file, skipped`); done.push(null); continue; }
      if (N.fmt === 0 && N.depth > 8) { warn(`sprite ${key}: raw ${N.depth}-bit sprites not supported, skipped`); done.push(null); continue; }
      if (![0, 2, 3, 4, 10, 11, 12].includes(N.fmt)) { warn(`sprite ${key}: compression ${N.fmt} unknown, skipped`); done.push(null); continue; }
      const pm = palMeta[N.pal];
      const s = { g: N.g, n: N.n, w: N.w, h: N.h, ax: N.ax, ay: N.ay, pal: null, palIdx: N.pal, palGroup: pm ? pm.g : null, palNum: pm ? pm.n : null, d: holder({ k: "v2", fmt: N.fmt, body: b.subarray(base, base + N.len) }, N.w, N.h) };
      if (N.fmt <= 10) s.pal = pals[N.pal] || pals[0] || mugenPal(new Uint8Array(0), 0, 0, 3);
      add(key, s);
      done.push(s);
    }
  } catch (e) {
    warn("sff: " + (e && e.message || e) + " - the remaining sprites were skipped");
  }
  return out;
}
/** decode one indexed sprite's pixels into its holder (s.d.idx, or s.d.rgba for PNG24 / 32): true when it has them.
 *  A malformed sprite warns once and stays skipped (d.bad); short data keeps the decoded part (the rest index 0) */
async function mugenSpriteDecode(s, warnings) {
  const d = s && s.d;
  if (!d) return false;
  if (d.idx || d.rgba) return true;
  if (d.bad) return false;
  const W = warnings || [], warn = m => { if (W.length < 200) W.push(m); };
  const key = s.g + "," + s.n, w = s.w, h = s.h, S = d.src;
  try {
    if (S.k === "pcx") {
      const px = new Uint8Array(w * h), pc = S.pc, len = pc.length;
      const got = S.enc === 1 ? mugenPcxRle(pc.subarray(128, len - S.palBytes), px, w, h, S.bpl) : (px.set(pc.subarray(128, 128 + Math.min(w * h, len - 128 - S.palBytes))), w * h);
      if (got < w * h) warn(`sprite ${key}: PCX data short (${got} of ${w * h} px)`);
      d.idx = px;
    } else {
      const body = S.body;
      if (S.fmt === 0) { const px = new Uint8Array(w * h); px.set(body.subarray(0, Math.min(w * h, body.length))); if (body.length < w * h) warn(`sprite ${key}: raw data short`); d.idx = px; }
      else if (S.fmt >= 2 && S.fmt <= 4) {
        const px = new Uint8Array(w * h);
        const got = (S.fmt === 2 ? mugenRle8 : S.fmt === 3 ? mugenRle5 : mugenLz5)(body.subarray(4), px);
        if (got < w * h) warn(`sprite ${key}: ${["", "", "RLE8", "RLE5", "LZ5"][S.fmt]} data short (${got} of ${w * h} px)`);
        d.idx = px;
      } else if (S.fmt === 10) d.idx = await mugenPng8(body.subarray(4), w, h);
      else { const id = await mugenPngRgba(body.subarray(4), w, h); if (id.width !== w || id.height !== h) throw new Error(`PNG is ${id.width}x${id.height}, the sprite says ${w}x${h}`); d.rgba = id; }
    }
  } catch (e) {
    warn(`sprite ${key}: ${e && e.message || e}, skipped`); d.bad = true; return false;
  }
  return true;
}
/** RGBA for one decoded sprite (masked: index 0 transparent), as ImageData; PNG24/32 keep their own alpha.
 *  A v1 sheet whose palette index 0 is exactly #ff00ff is a magenta key, whatever the element's mask says: authors
 *  wrote mask = 0 on stages MUGEN still drew clear there (R-0070: Spain's [BG 0]). Any other index 0 obeys mask. */
function mugenSpriteImage(s, masked, palOverride) {
  const D = s.d || s;
  if (D.rgba) return D.rgba;
  const id = new ImageData(s.w, s.h), d = id.data, p = palOverride || s.pal || new Uint8Array(1024), px = D.idx;
  const key = masked || (p[0] === 255 && p[1] === 0 && p[2] === 255);
  for (let i = 0, n = s.w * s.h; i < n; i++) {
    const c = px[i], o = i * 4, q = c * 4;
    d[o] = p[q]; d[o + 1] = p[q + 1]; d[o + 2] = p[q + 2]; d[o + 3] = c === 0 && key ? 0 : 255;
  }
  return id;
}
/** External 768-byte .act palette (Elecbyte reverse order: index 0 at byte 765..767, index 255 at 0..2) -> RGBA Uint8Array(1024) */
function mugenDecodeAct(b, warnings) {
  const W = warnings || [];
  if (!(b instanceof Uint8Array) || b.length < 768) {
    if (W.length < 200) W.push("act: palette file under 768 bytes, skipped");
    return null;
  }
  const p = new Uint8Array(1024);
  for (let i = 0; i < 256; i++) {
    const o = (255 - i) * 3, q = i * 4;
    p[q] = b[o]; p[q + 1] = b[o + 1]; p[q + 2] = b[o + 2]; p[q + 3] = 255;
  }
  return p;
}
const MUGEN_SND_SIG = [69, 108, 101, 99, 98, 121, 116, 101, 83, 110, 100, 0];   // "ElecbyteSnd\0"
/** ElecbyteSnd (.snd) WAV bank decoder -> { ver, count, sounds: Map("g,n" -> Uint8Array), keys: string[] }; data-only & bounded */
function mugenDecodeSnd(b, warnings) {
  const W = warnings || [];
  const warn = s => { if (W.length < 200) W.push(s); };
  const out = { ver: 0, count: 0, sounds: new Map(), keys: [] };
  if (!(b instanceof Uint8Array) || b.length < 24) { warn("snd: file too short"); return out; }
  if (b.length > MUGEN_LIMITS.sndFileBytes) { warn("snd: over the " + MG_MB(MUGEN_LIMITS.sndFileBytes) + " file cap"); return out; }
  for (let i = 0; i < 12; i++) if (b[i] !== MUGEN_SND_SIG[i]) { warn("snd: not an Elecbyte sound file (wrong header)"); return out; }
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const u32 = o => o + 4 <= b.length ? dv.getUint32(o, true) : NaN;
  const i32 = o => o + 4 <= b.length ? dv.getInt32(o, true) : 0;
  out.ver = b[15] || b[14] || b[12] || 1;
  const n = u32(16), first = u32(20);
  if (!(n >= 0)) { warn("snd: invalid sound count"); return out; }
  const maxN = Math.min(n, MUGEN_LIMITS.sndEntries);
  if (n > MUGEN_LIMITS.sndEntries) warn(`snd: ${n} entries over the ${MUGEN_LIMITS.sndEntries} cap, remaining skipped`);
  let off = first;
  const seen = new Set();
  for (let k = 0; k < maxN; k++) {
    if (!(off >= 24 && off + 16 <= b.length) || seen.has(off)) {
      warn(`snd: subheader ${k} offset ${off} invalid, remaining skipped`);
      break;
    }
    seen.add(off);
    const nextOff = u32(off), len = u32(off + 4), g = i32(off + 8), idx = i32(off + 12);
    const dataOff = off + 16;
    if (len > 0) {
      if (dataOff + len > b.length) {
        warn(`snd ${g},${idx}: data runs past the end of the file, skipped`);
      } else if (len < 4 || b[dataOff] !== 0x52 || b[dataOff + 1] !== 0x49 || b[dataOff + 2] !== 0x46 || b[dataOff + 3] !== 0x46) {
        warn(`snd ${g},${idx}: not RIFF WAV data, skipped`);
      } else {
        const key = g + "," + idx;
        if (!out.sounds.has(key)) {
          out.sounds.set(key, b.slice(dataOff, dataOff + len));
          out.keys.push(key);
        }
      }
    }
    if (nextOff > 0) {
      off = nextOff;
    } else if (k + 1 < maxN && dataOff + len + 16 <= b.length && len > 0) {
      // sequential fallback if a writer omitted nextOff mid-bank
      off = dataOff + len;
    } else {
      break;
    }
  }
  out.count = out.sounds.size;
  return out;
}
const MUGEN_CHAR_SCRIPT_KEYS = ["cmd", "cns", "st", "stcommon", "st0", "st1", "st2", "st3", "st4", "st5", "st6", "st7", "st8", "st9", "intro.storyboard", "ending.storyboard"];
/** Strictly data-only character .cns constants reader: parses ONLY [Data], [Size], [Velocity], [Movement]; counts [Statedef] as ignored without executing logic. */
function mugenParseCharCns(text, warnings) {
  const W = warnings || [];
  const warn = s => { if (W.length < 200) W.push(s); };
  const clamp = (v, lo, hi, fb) => Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : fb;
  const raw = String(text == null ? "" : text).replace(/^(?:\uFEFF|\xEF\xBB\xBF)/, "");
  if (raw.length > MUGEN_LIMITS.defBytes) {
    warn("cns: exceeds 2 MB cap");
    return {
      ok: false,
      data: { life: 1000, attack: 100, defence: 100, power: 3000, airjuggle: 15, sparkno: null, guardSparkno: null },
      size: { xscale: 1, yscale: 1, groundBack: 15, groundFront: 16, height: 60, headPos: [-5, -90], midPos: [-5, -60] },
      velocity: { walkFwd: 2.6, walkBack: -2.2, runFwd: [4.6, 0], runBack: [-4.5, -3.5], jumpNeu: [0, -8.6], jumpFwd: 2.5, jumpBack: -2.5 },
      movement: { yaccel: 0.52, airjumpNum: 0, airjumpHeight: 35, standFriction: 0.85, crouchFriction: 0.82 },
      ignoredStateDefs: 0,
      warnings: W
    };
  }
  const secMap = { data: new Map(), size: new Map(), velocity: new Map(), movement: new Map() };
  const seen = { data: false, size: false, velocity: false, movement: false };
  let curSec = "", ignoredStateDefs = 0;
  const lines = raw.split(/\r\n|\r|\n/);
  const nLines = Math.min(lines.length, MUGEN_LIMITS.lines);
  for (let i = 0; i < nLines; i++) {
    let s = lines[i];
    let q = false, cut = -1;
    for (let k = 0; k < s.length; k++) { const c = s[k]; if (c === '"') q = !q; else if (c === ";" && !q) { cut = k; break; } }
    if (cut >= 0) s = s.slice(0, cut);
    s = s.trim();
    if (!s) continue;
    const m = /^\[([^\]]*)\]/.exec(s);
    if (m) {
      const nm = m[1].trim().toLowerCase().replace(/\s+/g, " ");
      if (/^statedef\b/.test(nm)) { ignoredStateDefs++; curSec = ""; }
      else if (nm in secMap) { curSec = nm; seen[nm] = true; }
      else curSec = "";
      continue;
    }
    if (!curSec) continue;
    const eq = s.indexOf("=");
    if (eq > 0) {
      const k = s.slice(0, eq).trim().toLowerCase();
      if (!secMap[curSec].has(k)) secMap[curSec].set(k, s.slice(eq + 1).trim());
    }
  }
  const numOf = (m, k, fb) => {
    if (!m.has(k)) return fb;
    const v = parseFloat(m.get(k));
    return Number.isFinite(v) ? v : fb;
  };
  const sparkOf = (m, k) => {
    if (!m.has(k)) return null;
    const sm = /^\s*s?(-?\d+)/i.exec(String(m.get(k) || ""));
    if (!sm) return null;
    const n = parseInt(sm[1], 10);
    return Number.isFinite(n) ? n : null;
  };
  const D = secMap.data, Z = secMap.size, V = secMap.velocity, M = secMap.movement;
  const rawWb = numOf(V, "walk.back", -2.2);
  const rawJb = numOf(V, "jump.back", -2.5);
  const rf = mugenNums(V.get("run.fwd"), 2, [4.6, 0]);
  const rb = mugenNums(V.get("run.back"), 2, [-4.5, -3.5]);
  const jn = mugenNums(V.get("jump.neu"), 2, [0, -8.6]);
  const data = {
    life: Math.round(clamp(numOf(D, "life", 1000), 100, 10000, 1000)),
    attack: clamp(numOf(D, "attack", 100), 25, 400, 100),
    defence: clamp(D.has("defence") ? numOf(D, "defence", 100) : numOf(D, "defense", 100), 25, 400, 100),
    power: Math.round(clamp(numOf(D, "power", 3000), 500, 9000, 3000)),
    airjuggle: Math.round(clamp(numOf(D, "airjuggle", 15), 0, 128, 15)),
    sparkno: sparkOf(D, "sparkno"),
    guardSparkno: sparkOf(D, "guard.sparkno")
  };
  const size = {
    xscale: clamp(numOf(Z, "xscale", 1), 0.35, 3, 1),
    yscale: clamp(numOf(Z, "yscale", 1), 0.35, 3, 1),
    groundBack: clamp(numOf(Z, "ground.back", 15), 4, 240, 15),
    groundFront: clamp(numOf(Z, "ground.front", 16), 4, 240, 16),
    height: clamp(numOf(Z, "height", 60), 20, 720, 60),
    headPos: Z.has("head.pos") ? mugenNums(Z.get("head.pos"), 2, [-5, -90]) : [-5, -90],
    midPos: Z.has("mid.pos") ? mugenNums(Z.get("mid.pos"), 2, [-5, -60]) : [-5, -60]
  };
  const velocity = {
    walkFwd: clamp(numOf(V, "walk.fwd", 2.6), 0.8, 48, 2.6),
    walkBack: clamp(rawWb > 0 ? -rawWb : rawWb, -48, -0.6, -2.2),
    runFwd: [clamp(rf[0], 0, 64, 4.6), clamp(rf[1], -48, 48, 0)],
    runBack: [clamp(rb[0] > 0 ? -rb[0] : rb[0], -64, 0, -4.5), clamp(rb[1], -48, 0, -3.5)],
    jumpNeu: [clamp(jn[0], -32, 32, 0), jn[1] < 0 ? clamp(jn[1], -72, -4, -8.6) : -8.6],
    jumpFwd: clamp(numOf(V, "jump.fwd", 2.5), 0.5, 48, 2.5),
    jumpBack: clamp(rawJb > 0 ? -rawJb : rawJb, -48, -0.5, -2.5)
  };
  const movement = {
    yaccel: clamp(numOf(M, "yaccel", 0.52), 0.2, 6.0, 0.52),
    airjumpNum: Math.round(clamp(numOf(M, "airjump.num", 0), 0, 3, 0)),
    airjumpHeight: clamp(numOf(M, "airjump.height", 35), 10, 480, 35),
    standFriction: clamp(numOf(M, "stand.friction", 0.85), 0.5, 0.98, 0.85),
    crouchFriction: clamp(numOf(M, "crouch.friction", 0.82), 0.5, 0.98, 0.82)
  };
  const ok = !!(seen.data || seen.size || seen.velocity || seen.movement);
  return { ok, data, size, velocity, movement, ignoredStateDefs, warnings: W };
}
/** Strictly data-only .cns/.def [Quotes] parser: extracts victory0-victory99 lines with XSS/control-char stripping. */
function mugenParseCharQuotes(texts) {
  const list = Array.isArray(texts) ? texts : (typeof texts === "string" ? [texts] : []);
  const byIdx = new Map();
  for (const raw of list) {
    if (typeof raw !== "string" || !raw) continue;
    let secs;
    try { secs = mugenSections(raw); } catch { continue; }
    for (const s of secs) {
      if (s.name !== "quotes") continue;
      for (const [k, v] of s.keys.entries()) {
        const km = /^victory(\d{1,2})$/.exec(k);
        if (!km) continue;
        const idx = parseInt(km[1], 10);
        const clean = mugenStr(v).replace(/[\x00-\x1f\x7f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, 140);
        if (clean && !byIdx.has(idx)) byIdx.set(idx, clean);
      }
    }
  }
  return [...byIdx.entries()].sort((a, b) => a[0] - b[0]).slice(0, 24).map(e => e[1]);
}
/** Strictly data-only .cns/.st move extractor: parses [Statedef N] HitDef/VelSet/SuperPause metadata without script execution. */
function mugenParseCharMoves(texts, localcoordX, warnings) {
  const W = warnings || [];
  const list = Array.isArray(texts) ? texts : (typeof texts === "string" ? [texts] : []);
  const lcX = Number.isFinite(+localcoordX) && +localcoordX > 0 ? +localcoordX : 320;
  const charUnit = 320 / lcX;
  const clamp = (v, lo, hi, fb) => Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : fb;
  const parseVelNum = (expr, scaleMul) => {
    if (!expr) return NaN;
    let s = String(expr).replace(/const\s*\(\s*size\.[xy]scale\s*\)/gi, "1");
    const ifm = /ifelse\s*\([^,]+,\s*([^,]+),/i.exec(s);
    if (ifm) s = ifm[1];
    const factors = s.split("*").map(x => parseFloat(x.trim()));
    if (!factors.length || factors.some(n => !Number.isFinite(n))) return NaN;
    const raw = factors.reduce((a, b) => a * b, 1);
    return Number.isFinite(raw) ? raw * (scaleMul || 1) : NaN;
  };
  const parsePair = (expr, scaleMul) => {
    const clean = String(expr || "").replace(/\([^)]*\)/g, m => m.replace(/,/g, ";"));
    const parts = clean.split(",").map(p => p.replace(/;/g, ","));
    const a = parseVelNum(parts[0], scaleMul);
    const b = parts.length > 1 ? parseVelNum(parts[1], scaleMul) : NaN;
    return [a, b];
  };
  const parseSndPair = expr => {
    let s = String(expr || "").trim();
    const isFightFx = /^f/i.test(s);
    s = s.replace(/^[sf]/i, "").trim();
    const ifm = /ifelse\s*\([^,]+,\s*([^,)]+)/i.exec(s);
    const clean = s.replace(/ifelse\s*\([^)]+\)/gi, m => {
      const mm = /,\s*([^,)]+)\s*,/i.exec(m);
      return mm ? mm[1].trim() : "0";
    });
    const parts = clean.split(",");
    const p0 = parseInt((parts[0] || "").replace(/^[sf]/i, "").trim(), 10);
    let p1 = parts.length > 1 ? parseInt((parts[1] || "").replace(/^[sf]/i, "").trim(), 10) : 0;
    if (!Number.isFinite(p1) && ifm) p1 = parseInt(ifm[1].trim(), 10);
    return Number.isFinite(p0) ? { g: p0, n: Number.isFinite(p1) ? p1 : 0, isFightFx } : null;
  };
  const out = new Map();
  let totalChars = 0;
  for (const rawIn of list) {
    if (typeof rawIn !== "string" || !rawIn) continue;
    totalChars += rawIn.length;
    if (totalChars > MUGEN_LIMITS.defBytes * 2) break;
    const raw = rawIn.replace(/^(?:\uFEFF|\xEF\xBB\xBF)/, "");
    const lines = raw.split(/\r\n|\r|\n/);
    const nLines = Math.min(lines.length, MUGEN_LIMITS.lines);
    let cur = null, stType = "", inHit = null;
    const flushHit = () => {
      if (cur && inHit && inHit.hasAny) {
        cur.hitCount = Math.min(5, cur.hitCount + 1);
        if (!Number.isFinite(cur.dmg) && Number.isFinite(inHit.dmg) && inHit.dmg > 0) cur.dmg = inHit.dmg;
        if (!Number.isFinite(cur.chip) && Number.isFinite(inHit.chip)) cur.chip = inHit.chip;
        if (Number.isFinite(inHit.gvx) && !Number.isFinite(cur.gvx)) cur.gvx = inHit.gvx;
        if (Number.isFinite(inHit.gvy) && (!Number.isFinite(cur.gvy) || inHit.gvy < cur.gvy)) cur.gvy = inHit.gvy;
        if (Number.isFinite(inHit.avx) && !Number.isFinite(cur.avx)) cur.avx = inHit.avx;
        if (Number.isFinite(inHit.avy) && (!Number.isFinite(cur.avy) || inHit.avy < cur.avy)) cur.avy = inHit.avy;
        if (Number.isFinite(inHit.stop) && !Number.isFinite(cur.stop)) cur.stop = inHit.stop;
        if (inHit.fall) cur.fall = true;
      }
      inHit = null;
    };
    const commitDef = () => {
      flushHit();
      if (!cur) return;
      if (cur.hitCount > 0 || cur.hasSuperPause || Number.isFinite(cur.moveVx) || cur.snds.length > 0) {
        out.set(cur.id, cur);
        if (Number.isFinite(cur.anim) && cur.anim >= 180 && cur.anim !== cur.id && !out.has(cur.anim)) {
          out.set(cur.anim, cur);
        }
      }
      cur = null; stType = "";
    };
    for (let i = 0; i < nLines; i++) {
      let s = lines[i];
      let q = false, cut = -1;
      for (let k = 0; k < s.length; k++) { const c = s[k]; if (c === '"') q = !q; else if (c === ";" && !q) { cut = k; break; } }
      if (cut >= 0) s = s.slice(0, cut);
      s = s.trim();
      if (!s) continue;
      const hm = /^\[([^\]]+)\]/.exec(s);
      if (hm) {
        const hdr = hm[1].trim().toLowerCase().replace(/\s+/g, " ");
        const dm = /^statedef (-?\d+)/.exec(hdr);
        if (dm) {
          commitDef();
          const sid = parseInt(dm[1], 10);
          if ((sid >= 180 && sid <= 4999) || (sid >= 5000 && sid <= 5200)) {
            cur = { id: sid, anim: sid, hitCount: 0, dmg: NaN, chip: NaN, gvx: NaN, gvy: NaN, avx: NaN, avy: NaN, stop: NaN, fall: false, hasSuperPause: false, superFreeze: 10, moveVx: NaN, moveVy: NaN, snds: [] };
          }
          stType = "def";
          continue;
        }
        if (/^state\b/.test(hdr) && cur) { flushHit(); stType = "state"; continue; }
        commitDef();
        continue;
      }
      if (!cur) continue;
      const eq = s.indexOf("=");
      if (eq <= 0) continue;
      const k = s.slice(0, eq).trim().toLowerCase();
      const v = s.slice(eq + 1).trim();
      if (stType === "def") {
        if (k === "anim") { const an = parseInt(v, 10); if (Number.isFinite(an) && an >= 0) cur.anim = an; }
        continue;
      }
      if (k === "type") {
        const tl = v.toLowerCase();
        stType = tl;
        if (tl === "hitdef") inHit = { hasAny: true, dmg: NaN, chip: NaN, gvx: NaN, gvy: NaN, avx: NaN, avy: NaN, stop: NaN, fall: false };
        else if (tl === "superpause") cur.hasSuperPause = true;
        continue;
      }
      if (stType === "hitdef" && inHit) {
        if (k === "damage") {
          const [d0, d1] = parsePair(v, 1);
          if (Number.isFinite(d0) && d0 > 0) inHit.dmg = clamp(d0, 14, 280, d0);
          if (Number.isFinite(d1) && d1 >= 0) inHit.chip = clamp(d1, 0, 48, 0);
        } else if (k === "ground.velocity") {
          const [gx, gy] = parsePair(v, charUnit);
          if (Number.isFinite(gx)) inHit.gvx = clamp(gx, -18, 18, 0);
          if (Number.isFinite(gy)) inHit.gvy = clamp(gy, -28, 12, 0);
        } else if (k === "air.velocity") {
          const [ax, ay] = parsePair(v, charUnit);
          if (Number.isFinite(ax)) inHit.avx = clamp(ax, -18, 18, 0);
          if (Number.isFinite(ay)) inHit.avy = clamp(ay, -28, 12, 0);
        } else if (k === "pausetime") {
          const [p0, p1] = parsePair(v, 1);
          const pMax = Math.max(Number.isFinite(p0) ? p0 : 0, Number.isFinite(p1) ? p1 : 0);
          if (pMax > 0) inHit.stop = clamp(Math.round(pMax * 0.65), 3, 14, 6);
        } else if (k === "fall" || k === "air.fall") {
          if (parseInt(v, 10) === 1) inHit.fall = true;
        }
      } else if (stType === "velset") {
        if (k === "x") { const vx = parseVelNum(v, charUnit); if (Number.isFinite(vx) && vx > 0.2 && !Number.isFinite(cur.moveVx)) cur.moveVx = clamp(vx, 0.5, 9.0, vx); }
        else if (k === "y") { const vy = parseVelNum(v, charUnit); if (Number.isFinite(vy) && vy < -0.5 && !Number.isFinite(cur.moveVy)) cur.moveVy = clamp(vy, -10.5, -1.5, vy); }
      } else if (stType === "superpause" && k === "time") {
        const tm = parseInt(v, 10);
        if (Number.isFinite(tm) && tm > 0) cur.superFreeze = clamp(Math.round(tm * 0.3), 8, 16, 11);
      } else if (stType === "playsnd" && k === "value" && cur.snds.length < 4) {
        const sp = parseSndPair(v);
        if (sp && !cur.snds.some(x => x.g === sp.g && x.n === sp.n && x.isFightFx === sp.isFightFx)) cur.snds.push(sp);
      }
    }
    commitDef();
  }
  return out;
}
/** Strictly data-only character .cmd parser: extracts [Defaults] and [Command] motion names/notations; ignores [Statedef -1]/[State -1] triggers. */
function mugenParseCharCmd(text, warnings) {
  const W = warnings || [];
  const warn = s => { if (W.length < 200) W.push(s); };
  const raw = String(text == null ? "" : text).replace(/^(?:\uFEFF|\xEF\xBB\xBF)/, "");
  const defaults = { time: 15, bufferTime: 1 };
  if (raw.length > MUGEN_LIMITS.defBytes) {
    warn("cmd: exceeds 2 MB cap");
    return { ok: false, defaults, commands: [], aiSkipped: 0, warnings: W };
  }
  const DIRS = new Set(["B", "DB", "D", "DF", "F", "UF", "U", "UB"]);
  const classify = dirs => {
    const ds = dirs.join(",");
    if (/^D,DF,F,D,DF(?:,F)?$/.test(ds) || /^D,F,D,F$/.test(ds)) return { motion: "2qcf", tier: "hyper" };
    if (/^D,DB,B,D,DB(?:,B)?$/.test(ds) || /^D,B,D,B$/.test(ds)) return { motion: "2qcb", tier: "hyper" };
    if (/^F,D,DF(?:,F)?$/.test(ds)) return { motion: "dp", tier: "special" };
    if (/^B,D,DB(?:,B)?$/.test(ds)) return { motion: "rdp", tier: "special" };
    if (/^B,DB,D,DF,F$/.test(ds)) return { motion: "hcf", tier: "special" };
    if (/^F,DF,D,DB,B$/.test(ds)) return { motion: "hcb", tier: "special" };
    if (/^D,DF,F$/.test(ds) || /^D,F$/.test(ds)) return { motion: "qcf", tier: "special" };
    if (/^D,DB,B$/.test(ds) || /^D,B$/.test(ds)) return { motion: "qcb", tier: "special" };
    if (/^F,F$/.test(ds)) return { motion: "ff", tier: "dash" };
    if (/^B,B$/.test(ds)) return { motion: "bb", tier: "dash" };
    return { motion: "basic", tier: "basic" };
  };
  const blocks = [];
  let curKind = "", curObj = null;
  const lines = raw.split(/\r\n|\r|\n/);
  const nLines = Math.min(lines.length, MUGEN_LIMITS.lines);
  for (let i = 0; i < nLines; i++) {
    let s = lines[i];
    let q = false, cut = -1;
    for (let k = 0; k < s.length; k++) { const c = s[k]; if (c === '"') q = !q; else if (c === ";" && !q) { cut = k; break; } }
    if (cut >= 0) s = s.slice(0, cut);
    s = s.trim();
    if (!s) continue;
    const m = /^\[([^\]]*)\]/.exec(s);
    if (m) {
      const nm = m[1].trim().toLowerCase().replace(/\s+/g, " ");
      if (nm === "defaults" || nm === "command") {
        curKind = nm;
        curObj = nm === "command" ? { name: "", command: "", time: NaN } : null;
        if (curObj) blocks.push(curObj);
      } else {
        curKind = "";
        curObj = null;
      }
      continue;
    }
    if (!curKind) continue;
    const eq = s.indexOf("=");
    if (eq <= 0) continue;
    const k = s.slice(0, eq).trim().toLowerCase();
    const v = s.slice(eq + 1).trim();
    if (curKind === "defaults") {
      if (k === "command.time") { const n = parseInt(v, 10); if (Number.isFinite(n)) defaults.time = Math.max(1, Math.min(90, n)); }
      else if (k === "command.buffer.time") { const n = parseInt(v, 10); if (Number.isFinite(n)) defaults.bufferTime = Math.max(1, Math.min(30, n)); }
    } else if (curObj) {
      if (k === "name" && !curObj.name) curObj.name = mugenStr(v).replace(/[^\x20-\x7e]/g, "").trim().slice(0, 48);
      else if (k === "command" && !curObj.command) curObj.command = mugenStr(v).slice(0, 140);
      else if (k === "time" && !Number.isFinite(curObj.time)) { const n = parseInt(v, 10); if (Number.isFinite(n)) curObj.time = Math.max(1, Math.min(90, n)); }
    }
  }
  const commands = [], seenNames = new Set();
  let aiSkipped = 0;
  for (const blk of blocks) {
    if (!blk.name || !blk.command) continue;
    const tm = Number.isFinite(blk.time) ? blk.time : defaults.time;
    if (/^(?:cpu|ai)[\w-]*$/i.test(blk.name) || tm <= 1) { aiSkipped++; continue; }
    const normKey = blk.name.toLowerCase();
    if (seenNames.has(normKey)) continue;
    const parts = blk.command.split(",");
    const dirs = [], btns = [];
    for (let pi = 0; pi < parts.length; pi++) {
      let tok = parts[pi].trim().replace(/^[~/>$]+/g, "").replace(/^\d+/, "").replace(/^[$~/>]+/, "");
      if (!tok) continue;
      if (tok.includes("+")) {
        const sub = tok.split("+").map(x => x.trim().replace(/^[~/>$]+/g, "").replace(/^\d+/, ""));
        const bList = [];
        for (const sb of sub) {
          const up = sb.toUpperCase();
          if (DIRS.has(up)) { if (!dirs.length || dirs[dirs.length - 1] !== up) dirs.push(up); }
          else if (/^[a-z]$/i.test(sb)) bList.push(sb.toLowerCase());
        }
        if (bList.length) btns.push(bList.join("+"));
        continue;
      }
      const up = tok.toUpperCase();
      if (DIRS.has(up)) dirs.push(up);
      else if (/^[a-z]$/i.test(tok)) btns.push(tok.toLowerCase());
    }
    if (!dirs.length && !btns.length) continue;
    const { motion, tier } = classify(dirs);
    const fmtBtns = btns.map(b => b.split("+").map(x => /^[xyz]$/i.test(x) ? "P" : /^[abc]$/i.test(x) ? "K" : x.toUpperCase()).join("+"));
    const uniqBtns = [...new Set(fmtBtns)];
    const notation = (dirs.join(" ") + (uniqBtns.length ? (dirs.length ? " + " : "") + uniqBtns.join(" ") : "")).slice(0, 44);
    seenNames.add(normKey);
    commands.push({ name: blk.name, raw: blk.command, motion, notation, tier, time: tm });
    if (commands.length >= 16) break;
  }
  return { ok: commands.length > 0, defaults, commands, aiSkipped, warnings: W };
}
/** Strictly data-only character .def reader: reads [Info], [Files] sprite/anim/sound/pal1..pal12/cns/cmd, and inline [Begin Action n]; records script keys as ignored ONLY. */
function mugenParseCharDef(text, warnings) {
  const W = warnings || [];
  const warn = s => { if (W.length < 200) W.push(s); };
  const C = {
    info: { name: "", displayname: "", author: "", mugenversion: "", localcoord: [320, 240], palDefaults: [1] },
    arcade: { introStoryboard: null, endingStoryboard: null },
    files: { sprite: null, anim: null, sound: null, cns: null, cmd: null, pals: [], stFiles: [] },
    actions: new Map(),
    ignoredScripts: [],
    warnings: W
  };
  let secs;
  try { secs = mugenSections(text); } catch (e) { warn("char def: unreadable (" + e.message + ")"); return C; }
  for (const s of secs) {
    const nm = s.name, K = k => s.keys.get(k);
    let m;
    if (nm === "info") {
      const lc = mugenNums(K("localcoord"), 2, [320, 240]).map((v, i) => Math.max(64, Math.min(4096, Math.round(v) || (i ? 240 : 320))));
      const pdRaw = String(K("pal.defaults") || "1").split(",").map(x => parseInt(x, 10)).filter(v => Number.isFinite(v) && v >= 1 && v <= MUGEN_LIMITS.charMaxPalettes);
      C.info = {
        name: mugenStr(K("name")),
        displayname: mugenStr(K("displayname")),
        author: mugenStr(K("author")),
        mugenversion: mugenStr(K("mugenversion")),
        localcoord: lc,
        palDefaults: pdRaw.length ? pdRaw : [1]
      };
    } else if (nm === "files") {
      const sprRaw = mugenStr(K("sprite"));
      if (sprRaw) C.files.sprite = mgSafeRel(sprRaw, W, "char [Files] sprite");
      else warn("char [Files]: no sprite file named");
      const animRaw = mugenStr(K("anim"));
      if (animRaw) C.files.anim = mgSafeRel(animRaw, W, "char [Files] anim");
      const sndRaw = mugenStr(K("sound"));
      if (sndRaw) C.files.sound = mgSafeRel(sndRaw, W, "char [Files] sound");
      const cnsRaw = mugenStr(K("cns") || K("st"));
      if (cnsRaw) C.files.cns = mgSafeRel(cnsRaw, W, "char [Files] cns");
      const cmdRaw = mugenStr(K("cmd"));
      if (cmdRaw) C.files.cmd = mgSafeRel(cmdRaw, W, "char [Files] cmd");
      const seenSt = new Set();
      if (C.files.cns) seenSt.add(C.files.cns.toLowerCase());
      for (const stk of ["st", "st0", "st1", "st2", "st3", "st4", "st5", "st6", "st7", "st8", "st9"]) {
        const sv = mugenStr(K(stk));
        if (!sv) continue;
        const sRel = mgSafeRel(sv, W, "char [Files] " + stk);
        if (sRel && !seenSt.has(sRel.toLowerCase())) {
          seenSt.add(sRel.toLowerCase());
          C.files.stFiles.push(sRel);
        }
      }
      for (let i = 1; i <= MUGEN_LIMITS.charMaxPalettes; i++) {
        const pv = mugenStr(K("pal" + i));
        if (!pv) continue;
        const rel = mgSafeRel(pv, W, "char [Files] pal" + i);
        if (rel) C.files.pals.push({ slot: i, rel });
      }
      for (const sk of MUGEN_CHAR_SCRIPT_KEYS) {
        if (s.keys.has(sk) && !C.ignoredScripts.includes(sk)) C.ignoredScripts.push(sk);
      }
    } else if (nm === "arcade") {
      const inSb = mugenStr(K("intro.storyboard"));
      const edSb = mugenStr(K("ending.storyboard"));
      if (inSb) C.arcade.introStoryboard = mgSafeRel(inSb, W, "char [Arcade] intro.storyboard");
      if (edSb) C.arcade.endingStoryboard = mgSafeRel(edSb, W, "char [Arcade] ending.storyboard");
      for (const sk of ["intro.storyboard", "ending.storyboard"]) {
        if (s.keys.has(sk) && !C.ignoredScripts.includes(sk)) C.ignoredScripts.push(sk);
      }
    } else if ((m = /^begin action (-?\d+)/.exec(nm))) {
      if (C.actions.size >= MUGEN_LIMITS.actions) {
        if (C.actions.size === MUGEN_LIMITS.actions) warn(`char: over ${MUGEN_LIMITS.actions} actions, the rest skipped`);
        continue;
      }
      const no = parseInt(m[1], 10);
      if (!C.actions.has(no)) C.actions.set(no, mugenParseAction(s.rows, warn, "char action " + no));
    }
  }
  return C;
}

/* ============================ MUGEN STAGES: the stage ===========================
 * An imported MUGEN stage (87 parses it) as the backdrop behind the arrows (README
 * "MUGEN stages", docs/MUGEN-STAGES.md). Setup > Backdrop: "MUGEN stage" = off /
 * random per song (seeded by title + artist: a song keeps its stage) / one stage;
 * import a .zip or a folder (zipped here, stored, then the same safe server
 * extraction: tools/mugen_store.py). ZIP ONLY (docs/SECURITY.md): a .rar / .7z is
 * refused - extract it on the PC and zip the folder (or import the folder).
 * Hidden unless the server says so (index.mugen: never guests / the demo host,
 * whose routes answer 403).
 * Drawing: every element is rendered at the stage's own resolution (localcoord, or
 * a half / quarter of it when the screen needs less) into two offscreen canvases,
 * layerno 0 (back) and layerno 1 (front), then blitted crisp (no smoothing) to
 * cover the window at any aspect:
 *   #mugenCv     the back, a backdrop like a still: above the video / skin, under
 *                MilkDrop / the theme scene / the visualizer
 *   #mugenFront  layerno 1, above the theme scene and the visualizer, BELOW #cv
 *                (the notefield canvas: lane filter, receptors, notes) - never over
 *                gameplay; the lane column (the field + 16 px each side: the lane
 *                panel, the notes' keep-out) is cut out of it
 * The theme's own backdrop scenery (#themeFx: sky, grid, sun, tags) is off while the
 * stage shows (html.mugenOn); the lanes, the HUD, fighters and the cast stay.
 * Memory: the .sff stays as its bytes; a sprite decodes when a layer first draws it
 * (a small stage, <= MUGEN_LIMITS.eagerPixels, decodes whole at load); in a big one a
 * sprite not drawn for MUGEN_LIMITS.liveMs is released and the decoded pixels never
 * pass MUGEN_LIMITS.stagePixels (the least recently drawn go first).
 * The virtual camera: no fighters, so it stands on the floor at the stage centre
 * (x 0, y 0 = the zoffset ground in view) and sways with the music: x = A sin(beat
 * phase over 16 beats), A = min(24, the camera bounds) stage units; prefers-reduced-
 * motion = still. Stage time is MUGEN's 60 ticks a second (velocity, anim frames,
 * sin, BGCtrl timers), stepped at ~30 fps redraws.
 * Fighting themes (sf, kof): "MUGEN stage in fighting themes" = replace (default:
 * the theme's far stage art is swapped for the MUGEN back layers inside its scene,
 * its crowd and stage props are off, the fighters / HUD stay) or keep (the theme
 * keeps its own stage). Replace: the camera puts the stage's floor line (zoffset)
 * where the theme's ground is (mgThemeGround: sf 80 %, kof 74 % down, a phone just
 * above its bottom bar) and the fighters stand on that line (mugenFloorY: 74 / 75
 * ask it, through the same camera).
 * Zoom (mgView): the smallest scale that covers the window with the stage's art
 * (localcoord widened by the camera's travel) with the floor line on the ground; from
 * 2x up an INTEGER (pixel art: every stage px the same size on screen), never above
 * that need nor MG_ZOOM_CAP (3x); a hires stage zooms to MUGEN's own window fitted to
 * the screen when that is more (1366x768: 3.2). What the stage then leaves uncovered is the
 * letterbox: a dimmed, blurred copy at the cover scale behind it (mgFill); under the
 * art, its last rows mirrored (mgUnder); beside it, its edge columns (mgSide). Every blit
 * runs with imageSmoothingEnabled = false and the canvases are image-rendering:
 * pixelated (a DPR 3 phone upscales the 2x canvases by 1.5: nearest, not bilinear).
 * Precedence: a playing song video or a MilkDrop backdrop the user picked wins (the
 * stage steps aside), the stage wins over still backdrop art and theme scenes.
 * Test hooks: mugenState(), mugenCam(x, y | null), mugenSeekTick(n), mugenProbe(o) (o.only = labels, o.idx = element
 * indices), mugenLayerTable() (every element: type, sprite, decoded, where the last paint put it),
 * mugenSpritePixels(g, n) (async), mugenLoadId(id), mugenImportBlob(blob, name),
 * mugenFloorY(w, h), mugenFrontKeep(). */
function mgResetFighter(slot) {
  return {
    slot: slot === 1 ? 1 : 0,
    x: slot === 0 ? -64 : 64,
    y: 0,
    vx: 0,
    vy: 0,
    hp: 1000,
    maxHp: 1000,
    redHp: 1000,
    superMeter: 0,
    guardGauge: 100,
    state: "idle",
    atkKind: "",
    atkAct: null,
    atkHitDone: false,
    atkStartTick: 0,
    atkTicks: 0,
    atkMaxTicks: 18,
    bufAct: null,
    bufTicks: 0,
    parryTicks: 0,
    parryCd: 0,
    lightChain: 0,
    juggleCount: 0,
    bounced: false,
    wallBounced: false,
    otgUsed: false,
    atkMultiTicks: [],
    atkSpec: null,
    kdTicks: 0,
    wakeupTicks: 0,
    parryPoseTicks: 0,
    transTicks: 0,
    transNext: null,
    tauntTicks: 0,
    superJump: false,
    hitFlash: 0,
    hitVib: 0,
    ghosts: [],
    ai: { plan: "idle", ticks: 0, reactCd: 0, comboNext: "", archetype: slot === 0 ? "rushdown" : "parry" },
    stun: 0,
    regenDelay: 0,
    comboCount: 0,
    comboDamage: 0,
    lastGrade: "",
    lastGradeAt: 0,
    lastMoveName: "",
    lastDamage: 0,
    motionBonus: false,
    dashTicks: 0,
    dashDir: 0,
    invulnTicks: 0,
    airJumpsLeft: 0,
    lastDir: 5,
    dirHist: [],
    inputTape: [],
    inp: { l: false, r: false, u: false, d: false, lp: false, hp: false, sp: false, grd: false, tnt: false },
    prevInp: { u: false, lp: false, hp: false, sp: false, grd: false, tnt: false }
  };
}
var MG = { list: [], listed: false, pick: "off", fight: "replace", stage: null, loading: null, seq: 0, err: "",
  cv: null, g: null, fcv: null, fg: null, off: null, offF: null, t0: 0, tick: 0, acc: 0, fps: 30,
  cam: { x: 0, y: 0, zoom: 1, shakeX: 0, shakeY: 0 }, force: null, phase: 0, songKey: null, lastImport: null, on: false, onF: false,
  stats: { frames: 0, ms: [] }, fightOn: false, frame: "center", voff: 0,
  chars: [null, null], charSeq: [0, 0], beat: { avg: 0, lastAt: 0, count: 0 },
  layerVis: new Map(), layerFreeze: new Map(), soloIdx: -1, hoverIdx: -1,
  guides: { on: false, floor: true, rails: true, axis: true, art: true, layer: true, hitboxes: false },
  paused: false, speed: 1, tickAcc: 0, lastPaintMs: 0, camY: 0,
  motifStyle: "off", motifData: null, motifMeta: null,
  fightFx: null, fonts: [],
  sparks: { list: [], max: 24, seq: 0, totalSpawned: 0 },
  banner: null,
  vsSplash: { enabled: true, active: false, born: 0, dur: 1650, p1Name: "", p2Name: "", stageName: "", p1Sub: "", p2Sub: "" },
  cutscene: { active: false, kind: "rival", born: 0, dur: 2900, p1Name: "", p2Name: "", title: "", line1: "", line2: "", quote: "", stageLabel: "", winner: -1, arcadeClear: false, stats: "" },
  brawler: {
    active: false, mode: "training", cpuMode: "stand", rhythmBonus: true,
    round: 1, roundsToWin: 2, wins: [0, 0], roundOverTicks: 0, matchWinner: -1,
    perfectRound: false, doubleKo: false, shakeTicks: 0, shakeAmp: 0, trainingHud: false, slowMo: false,
    superFlash: 0, superSlot: -1, superName: "", koFlash: 0, firstAttackDone: false,
    projectiles: [], projSeq: 0, popups: [], popupSeq: 0,
    comboDisplay: [{ count: 0, dmg: 0, ticks: 0, pop: 0 }, { count: 0, dmg: 0, ticks: 0, pop: 0 }],
    timerFrames: 99 * 60, tick: 0, introTicks: 0, useIntro: false, liveUi: false, koFreeze: 0, hitstop: 0,
    stallTicks: 0,
    winner: -1, lastBeatMs: 0, beatPeriodMs: 500, beatWindowMs: 145,
    soundEvents: [],
    comboLab: { active: false, mode: "off", trialIdx: 0, trials: [], stepIdx: 0, tick: 0, cleared: false, loop: true, clearTicks: 0, script: [] },
    frameData: { adv: 0, startup: 0, recovery: 0, onBlock: false, label: "", ticks: 0 },
    dummyLab: { recActive: false, playActive: false, loop: true, recTick: 0, playTick: 0, frames: [], maxTicks: 360, reversal: "off", prevState: "idle" },
    exhibition: { betOpen: false, archetypes: ["rushdown", "parry"], odds: [1.8, 2.0], streaks: [0, 0] },
    arcade: { active: false, stageIdx: 0, totalStages: 0, queue: [], streak: 0, stageClear: false, cleared: false },
    f: [mgResetFighter(0), mgResetFighter(1)]
  } };
function mgResetInspect() {
  if (MG.layerVis) MG.layerVis.clear(); else MG.layerVis = new Map();
  if (MG.layerFreeze) MG.layerFreeze.clear(); else MG.layerFreeze = new Map();
  MG.soloIdx = -1;
  MG.hoverIdx = -1;
  MG.guides = { on: false, floor: true, rails: true, axis: true, art: true, layer: true, hitboxes: false };
  MG.paused = false;
  MG.speed = 1;
  MG.tickAcc = 0;
  MG.lastPaintMs = 0;
  MG.camY = 0;
  MG.cam.zoom = 1;
  MG.cam.shakeX = 0;
  MG.cam.shakeY = 0;
  if (MG.sparks) MG.sparks.list = [];
  MG.banner = null;
  if (MG.vsSplash) MG.vsSplash.active = false;
  if (MG.cutscene) MG.cutscene.active = false;
  if (MG.fillCv) MG.fillCv._key = "";
  MG.dirty = true;
}
const MG_FIGHT = ["sf", "kof"];
function mgEsc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
function mgCan() { return document.body.classList.contains("canMugen"); }
function mgRM() { return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches; }
function mgLoadPref() {
  try { MG.pick = localStorage.getItem("stepgen.mugen") || "off"; MG.fight = localStorage.getItem("stepgen.mugenFight") === "keep" ? "keep" : "replace"; const sw = localStorage.getItem("stepgen.mugenSway"); MG.sway = ["off", "low", "normal", "high"].includes(sw) ? sw : "normal"; } catch (e) {}
}
function mgSavePref() { try { localStorage.setItem("stepgen.mugen", MG.pick); localStorage.setItem("stepgen.mugenFight", MG.fight); localStorage.setItem("stepgen.mugenSway", MG.sway || "normal"); } catch (e) {} }
/* ---- precedence (30 world / 34 milk fallback / 39 scene ask these) ---- */
function mugenPicked() { return !!(MG && MG.pick && MG.pick !== "off" && mgCan()); }
function mgFightTheme() { return MG_FIGHT.includes(typeof curPalette === "string" ? curPalette : ""); }
/** the stage is on screen (its back on #mugenCv, or inside a fighting theme's scene) */
function mugenShowing() {
  if (liteOn()) return false;   // phone lite (92): no stage
  if (!MG || !mugenPicked() || !MG.stage || !MG.stage.ok) return false;
  if (typeof bgActive === "function" && bgActive()) return false;   // a playing video wins
  if (bg.mode === "milkdrop" || (bg.mode === "songmilk" && !bgWantedUrl())) return false;   // MilkDrop picked: it wins
  if (mgFightTheme() && MG.fight === "keep") return false;
  return true;
}
/** the stage replaces a fighting theme's own stage (sf / kof scene keeps fighters and HUD; its crowd and props go) */
function mugenFightReplace() { return mugenShowing() && mgFightTheme() && MG.fight === "replace" && typeof themeHasBackdrop === "function" && themeHasBackdrop(curPalette); }
/** the stage owns the backdrop: a theme scene steps aside like it does for a still (39 sceneBusy) */
function mugenOwnsScene() { return mugenShowing() && !mugenFightReplace(); }

/* ---- loading ---- */
function mgUrl(folder, rel) { return "/mugen/" + [folder, ...String(rel).split("/")].map(encodeURIComponent).join("/"); }
/** a path from the def (spr = ...) made safe: no absolute, no drive, no ".." - else null + a warning */
function mgSafeRel(p, W, label) {
  const s = String(p || "").replace(/\\/g, "/").trim();
  const tag = label || "BGdef: spr";
  if (!s) { if (!label && W) W.push("BGdef: no spr file named"); return null; }
  if (/\0/.test(s) || /^\//.test(s) || /^[a-z]:/i.test(s) || s.split("/").some(x => x === "..")) { if (W) W.push(`${tag} "${s.slice(0, 60)}" escapes folder: refused`); return null; }
  return s.split("/").filter(x => x && x !== ".").join("/");
}
/** where MUGEN may have meant the spr file, in order, all inside the stage folder: the path as written (from the def's
 *  folder, then the stage root), the path without a leading "stages/" (the def was written relative to a MUGEN
 *  install root: `spr = stages/x.sff`), then the bare file name */
function mgSprCands(dir, spr) {
  const clean = String(spr || "").replace(/^\.\//, "");
  const base = clean.split("/").pop();
  const strip = clean.replace(/^(?:data|chars)\//i, "").replace(/^stages\//i, "");
  return [dir + clean, clean, dir + strip, strip, dir + base, base];
}
async function mgFetch(url, cap, budget) {
  const r = await fetch(url, { cache: "no-store" });
  if (!r.ok) { const e = new Error("HTTP " + r.status); e.status = r.status; throw e; }
  const len = +r.headers.get("Content-Length") || 0, capMsg = `over the ${MG_MB(cap)} file cap`, stMsg = `the stage is over its ${MG_MB(MUGEN_LIMITS.stageBytes)} cap`;
  if (len > cap) throw new Error(capMsg);
  if (budget.bytes + len > MUGEN_LIMITS.stageBytes) throw new Error(stMsg);
  const rd = r.body.getReader();
  let n = 0, out = len ? new Uint8Array(len) : null;   // a known length: one buffer, filled in place (no second copy)
  const parts = [];
  for (;;) {
    const { value, done } = await rd.read();
    if (done) break;
    if (n + value.length > cap) { try { rd.cancel(); } catch (e) {} throw new Error(capMsg); }
    if (budget.bytes + n + value.length > MUGEN_LIMITS.stageBytes) { try { rd.cancel(); } catch (e) {} throw new Error(stMsg); }
    if (out && n + value.length <= out.length) out.set(value, n); else { if (out) { parts.push(out.subarray(0, n)); out = null; } parts.push(value); }
    n += value.length;
  }
  budget.bytes += n;
  if (out) return n === out.length ? out : out.subarray(0, n);
  const all = new Uint8Array(n);
  let o = 0;
  for (const p of parts) { all.set(p, o); o += p.length; }
  return all;
}
async function mgFetchFirst(folder, cands, cap, budget) {   // the first candidate path that answers 200
  let last = null;
  for (const c of [...new Set(cands)]) {
    try { return { rel: c, bytes: await mgFetch(mgUrl(folder, c), cap, budget) }; }
    catch (e) { last = e; if (e.status !== 404 && e.status !== 403) break; }
  }
  throw last || new Error("not found");
}
function mgStatus(text) { const e = $("mugenStat"); if (e) e.textContent = text; }
/** the sprite keys an element can show (its action's frames, or its sprite) */
function mgElemKeys(st, b) { return b.actionno != null && st.D.actions.has(b.actionno) ? st.D.actions.get(b.actionno).frames.map(f => f.g + "," + f.n) : [b.spriteno.join(",")]; }
/** the rows of MUGEN's own window (localcoord x 0..W, camera 0) the back layer's art covers, in stage units: {top,
 *  bottom} = the first / last row where opaque-blended back elements (first frames, tiles included) span >= half of
 *  W. From the sprite index only (no decode). mgWant reads the top (a phone's floor rule), mgDraw the bottom (the
 *  rows a tall view shows under the art: CvS2_Kinderdijk's ground ends at 240, the kof / qtile view goes 26-37 px
 *  lower). null when nothing qualifies. */
function mgArtSpan(st) {
  const k = st.k || 1, R = [];
  for (const e of st.elems) {
    const b = e.b;
    if (b.layerno !== 0 || b.type === "dummy" || e.missing || /add|sub/.test(b.trans)) continue;
    const act = b.actionno != null ? st.D.actions.get(b.actionno) : null, f = act && act.frames.length ? act.frames[0] : null;
    const s = st.sprites.get(f ? f.g + "," + f.n : b.spriteno.join(","));
    if (!s) continue;
    const scx = b.scalestart[0] || 1, scy = b.scalestart[1] || 1, fx = f ? f.x : 0, fy = f ? f.y : 0;
    let x0, w;
    if (b.type === "parallax" && b.width) { w = Math.max(b.width[0], b.width[1]); x0 = b.start[0] - w / 2; }
    else { w = s.w * scx * (b.type === "parallax" && b.xscale ? Math.max(1, b.xscale[1] / (b.xscale[0] || 1)) : 1); x0 = b.start[0] + fx - s.ax * scx; }
    const y0 = b.start[1] + fy - s.ay * scy, h = s.h * scy;
    const tx = b.tile[0] === 1, ty = b.tile[1] === 1;
    R.push([tx ? -1e9 : st.W / 2 + x0 * k, tx ? 1e9 : st.W / 2 + (x0 + w) * k, ty ? -1e9 : y0 * k, ty ? 1e9 : (y0 + h) * k]);
  }
  if (!R.length) return null;
  const lo = Math.max(-1024, Math.floor(Math.min(...R.map(r => r[2])))), hi = Math.min(2048, Math.ceil(Math.max(...R.map(r => r[3]))));
  const covered = y => {
    const iv = R.filter(r => r[2] <= y && r[3] > y).map(r => [Math.max(0, r[0]), Math.min(st.W, r[1])]).filter(r => r[1] > r[0]).sort((a, b) => a[0] - b[0]);
    let sum = 0, cx = 0;
    for (const [a, c] of iv) { if (c <= cx) continue; sum += c - Math.max(a, cx); cx = c; }
    return sum >= st.W * 0.5;
  };
  let top = null, bottom = null;
  for (let y = lo; y < hi; y++) if (covered(y + 0.5)) { top = y; break; }
  for (let y = hi - 1; y >= lo; y--) if (covered(y + 0.5)) { bottom = y + 1; break; }
  return top == null ? null : { top, bottom };
}
async function mugenLoad(id) {
  const seq = ++MG.seq;
  const ent = MG.list.find(s => s.id === id);
  if (!ent) { MG.stage = null; MG.loading = null; mgStatus(id && id !== "off" ? "stage not found" : ""); return null; }
  mgResetInspect();
  MG.loading = id;
  mgStatus("loading " + ent.name + "...");
  const W = [], budget = { deadline: performance.now() + MUGEN_LIMITS.budgetMs, pixels: 0, bytes: 0 };
  const st = { id, name: ent.name, ok: false, warnings: W, sprites: new Map(), elems: [], defs: [], W: 320, H: 240, zoff: 200, bounds: [-150, 150], ver: 0, ms: 0,
    spr: null, lazy: false, mem: { live: 0, peak: 0, decoded: 0, freed: 0, canvases: 0 }, q: [], pumping: false, gcAt: 0 };
  const t0 = performance.now();
  try {
    const defBytes = await mgFetch(mgUrl(ent.folder, ent.def), MUGEN_LIMITS.defBytes, budget);
    const D = mugenParseDef(new TextDecoder("latin1").decode(defBytes), W);
    const dir = ent.def.includes("/") ? ent.def.slice(0, ent.def.lastIndexOf("/") + 1) : "";
    const spr = mgSafeRel(D.bgdef.spr, W);
    if (spr) {
      try {   // MUGEN resolves spr from its install root; a stage folder holds it beside the def (mgSprCands)
        const got = await mgFetchFirst(ent.folder, mgSprCands(dir, spr), MUGEN_LIMITS.fileBytes, budget);
        st.spr = got.rel;
        // R-0065: the budget is for DECODING. It used to start before the fetch, so reading CvS2_Aomori's 152 MB from
        // a cold disk ate most of the 5 s and the index ran out mid-file ("the remaining sprites were skipped"): black
        // or missing layers, timing-marginal. The clock starts once the bytes are in.
        budget.deadline = performance.now() + MUGEN_LIMITS.budgetMs;
        const sff = await mugenDecodeSff(got.bytes, W, budget);
        st.sprites = sff.sprites; st.ver = sff.ver;
      } catch (e) { W.push(`sff "${spr}": ${e.message}`); }
    }
    const missing = D.bgs.filter(b => b.actionno != null && !D.actions.has(b.actionno));
    if (missing.length) {   // the actions may sit in an .air beside the def (same name)
      const air = ent.def.replace(/\.def$/i, ".air");
      try {
        const got = await mgFetch(mgUrl(ent.folder, air), MUGEN_LIMITS.defBytes, budget);
        const A = mugenParseDef(new TextDecoder("latin1").decode(got), W);
        for (const [k, v] of A.actions) if (!D.actions.has(k)) D.actions.set(k, v);
      } catch (e) {}
      for (const b of missing) if (!D.actions.has(b.actionno)) W.push(`[${b.label}]: action ${b.actionno} not defined, not drawn`);
    }
    if (seq !== MG.seq) { mgFree(st); return null; }
    const lc = D.stage.localcoord || [320, 240];
    st.W = Math.max(16, Math.min(4096, Math.round(lc[0]) || 320)); st.H = Math.max(16, Math.min(4096, Math.round(lc[1]) || 240));
    st.zoff = Number.isFinite(D.stage.zoffset) ? D.stage.zoffset : Math.round(st.H * 0.83);
    // [StageInfo] hires = 1 (the WinMUGEN hi-res hack MUGEN 1.0 still honours, history.html RC1): every BG element's
    // numbers - sprite px, axis, start, velocity, tile spacing, window, the camera's pull (delta x camera) - are in a
    // space TWICE the stage's, drawn at half size. Ikemen-GO's Stage.draw: bgscl = 0.5 multiplies the whole element
    // position (start - camera x delta + offset) and its scale. zoffset and the camera bounds stay in stage units.
    // Both CvS2 stages set it: drawn at full size their floors landed 200+ px under the view.
    st.k = D.stage.hires ? 0.5 : 1;
    // zoffsetlink: MUGEN takes the floor from the named BG element's POSITION instead of zoffset (China sets
    // zoffset = 0 with zoffsetlink = 30, so a theme that trusted zoffset put the floor on the stage's top edge
    // and the camera showed sky - R-0070). The named element is often a dummy with positionlink, whose start is
    // an offset from the element before it (China: BG 10 at y 232, then the dummy at -24 = 208), so resolve the
    // chain the way the painter does (mgPaintLayer) rather than reading start.
    if (Number.isFinite(D.stage.zoffsetlink)) {
      const lk = Math.round(D.stage.zoffsetlink);
      let y = 0, found = null;
      for (const b of D.bgs) {
        y = b.positionlink ? y + b.start[1] : b.start[1];
        if (b.id === lk && found == null) found = y;
      }
      if (found != null) st.zoff = found * st.k;
      else W.push(`[StageInfo]: zoffsetlink ${lk} names no BG element, zoffset ${st.zoff} kept`);
    }
    const C = D.camera;
    st.bounds = [Number.isFinite(C.boundleft) ? C.boundleft : -150, Number.isFinite(C.boundright) ? C.boundright : 150];
    st.bh = Number.isFinite(C.boundhigh) ? Math.min(0, C.boundhigh) : 0;   // MUGEN's camera rises at most this far (negative = up)
    st.D = D;
    st.elems = D.bgs.map(b => ({ b, x: 0, y: 0, vx: b.velocity[0], vy: b.velocity[1], visible: true, enabled: true, actNo: b.actionno, fi: 0, ft: 0,
      sinx: b.sinx.slice(), siny: b.siny.slice(), st: 0, px: 0, py: 0, missing: false }));
    st.defs = D.ctrlDefs.map(d => ({ d, t: 0, ctrls: d.ctrls.map(c => ({ c, t: 0 })) }));
    // the sprites the elements use: a small stage decodes them all now (baked: the first frames never decode); a big
    // one decodes each element's first sprite now, the rest when a layer first draws them (mgSpriteCv). Every
    // element's FIRST sprite goes first (def order), then the rest; past MUGEN_LIMITS.firstPaintMs the load stops
    // waiting and the remainder decodes lazily as the layers ask (the stage shows its layers as they arrive - it never
    // goes black because a decode took long: this loop used to share the budget's throw, and a throw left st.ok false)
    const y = mugenYielder({ deadline: Infinity });
    const use = new Map();   // holder -> [sprite, masked, first]
    for (const e of st.elems) {
      const b = e.b;
      if (b.type === "dummy") continue;
      mgElemKeys(st, b).forEach((k, i) => {
        if (!st.sprites.has(k)) { if (!e.missing) W.push(`[${b.label}]: sprite ${k} not in the sff, not drawn`); e.missing = true; return; }
        const s = st.sprites.get(k), u = use.get(s.d);
        if (!u) use.set(s.d, [s, b.mask, i === 0]); else if (i === 0) u[2] = true;
      });
    }
    let px = 0; for (const d of use.keys()) px += d.px;
    st.lazy = px > MUGEN_LIMITS.eagerPixels;
    const order = [...use.values()].filter(u => u[2]).concat([...use.values()].filter(u => !u[2]));
    const until = performance.now() + MUGEN_LIMITS.firstPaintMs;
    for (const [s, masked, first] of order) {
      if (st.lazy && !first) continue;
      if (performance.now() > until) { st.lazy = true; st.deferred = true; break; }   // the rest: on first draw
      await y();
      if (seq !== MG.seq) { mgFree(st); return null; }
      if (await mgDecode(st, s)) mgSpriteCv(st, s, masked, 1, performance.now());
    }
    st.ok = st.sprites.size > 0 && st.elems.some(e => e.b.type !== "dummy" && !e.missing);
    st.span = mgArtSpan(st);
    if (!st.ok) W.push("nothing drawable: the stage stays off");
  } catch (e) {
    W.push("stage: " + (e && e.message || e));
  }
  if (seq !== MG.seq) { mgFree(st); return null; }
  st.ms = Math.round(performance.now() - t0);
  if (MG.stage && MG.stage !== st) mgFree(MG.stage);
  MG.stage = st; MG.loading = null; MG.t0 = performance.now(); MG.tick = 0; MG.acc = 1e9;
  mgResetInspect();
  const why = typeof mgWhyHidden === "function" ? mgWhyHidden() : "";   // loaded but not on screen: say so here too, the pick-time line is long gone by now
  mgStatus((st.ok ? `${st.name}: ${st.elems.length} elements, ${st.sprites.size} sprites${W.length ? ", " + W.length + " warning" + (W.length > 1 ? "s" : "") : ""}` : `${st.name}: not drawable`) + (why ? ` - ${why}` : ""));
  mgShowWarnings(st);
  mugenStageCredit();   // R-0063: the stage may have swapped (random per song) while already on
  if (typeof sceneSync === "function") sceneSync();
  return st;
}
function mgShowWarnings(st) {
  const box = $("mugenWarn");
  if (!box) return;
  box.hidden = !st || !st.warnings.length;
  box.innerHTML = st && st.warnings.length ? "stage warnings:<br>" + st.warnings.slice(0, 8).map(mgEsc).join("<br>") + (st.warnings.length > 8 ? `<br>+${st.warnings.length - 8} more` : "") : "";
}
/* ---- sprite memory: decode on first use, release what is not drawn (a big stage) ---- */
/** decode one sprite into its holder, making room under the pixel cap first (the least recently drawn released) */
async function mgDecode(st, s) {
  const d = s.d;
  if (d.idx || d.rgba) return true;
  if (d.bad) return false;
  if (d.px > MUGEN_LIMITS.stagePixels) { d.bad = true; st.warnings.push(`sprite ${s.g},${s.n}: over the ${MUGEN_LIMITS.stagePixels / 1e6} M pixel cap, skipped`); return false; }
  if (st.mem.live + d.px > MUGEN_LIMITS.stagePixels) mgFreeLru(st, st.mem.live + d.px - MUGEN_LIMITS.stagePixels);
  if (st.mem.live + d.px > MUGEN_LIMITS.stagePixels) { if (!d.capWarned) { d.capWarned = true; st.warnings.push(`sprite ${s.g},${s.n}: the stage is at its ${MUGEN_LIMITS.stagePixels / 1e6} M decoded pixels, not drawn now`); } return false; }
  const ok = await mugenSpriteDecode(s, st.warnings);
  if (ok && !d.counted) { d.counted = true; st.mem.live += d.px; st.mem.decoded++; st.mem.peak = Math.max(st.mem.peak, st.mem.live); }
  return ok;
}
function mgRelease(st, d) {
  if (!d.counted) return;
  for (const c of Object.values(d.cv)) if (c && c.close) c.close();   // an ImageBitmap: its pixels go now
  d.idx = null; d.rgba = null; d.cv = {}; d.counted = false;
  st.mem.live -= d.px; st.mem.freed++;
}
/** release the least recently drawn holders (not drawn in the last 250 ms) until `need` pixels are free */
function mgFreeLru(st, need) {
  const now = performance.now(), all = [];
  for (const s of st.sprites.values()) if (s.d.counted && now - s.d.used > 250 && !all.includes(s.d)) all.push(s.d);
  all.sort((a, b) => a.used - b.used);
  for (const d of all) { if (need <= 0) break; need -= d.px; mgRelease(st, d); }
}
function mgFree(st) { if (st && st.sprites) for (const s of st.sprites.values()) mgRelease(st, s.d); }
/** a big stage: every second, the sprites not drawn for liveMs go */
function mgGc(st, now) {
  if (!st.lazy || now - st.gcAt < 250) return;
  st.gcAt = now;
  for (const s of st.sprites.values()) if (s.d.counted && now - s.d.used > MUGEN_LIMITS.liveMs) mgRelease(st, s.d);
}
/** queue a sprite's decode (drawn once it is in: the layer skips it until then) */
function mgQueue(st, s) {
  if (s.d.bad || s.d.queued || (!s.d.want && (s.d.idx || s.d.rgba))) return;
  s.d.queued = true; st.q.push(s);
  if (st.pumping) return;
  st.pumping = true;
  (async () => {
    const y = mugenYielder({ deadline: Infinity });
    while (st.q.length && MG.stage === st) {
      const s = st.q.shift(), d = s.d; d.queued = false;
      // asked for over 500 ms ago and not drawn since: an anim frame the layer has moved past (a 610-frame action that
      // briefly fell behind) - skip it, so the pump works on what is on screen now; a layer that wants it asks again
      if (d.want && !d.idx && !d.rgba && performance.now() - d.used > 500) { d.want = null; st.mem.stale = (st.mem.stale || 0) + 1; continue; }
      await y();
      if (!(await mgDecode(st, s)) || !d.want) continue;
      const [masked, q, key] = d.want; d.want = null;
      if (d.cv[key]) continue;
      // a big stage: the bitmap is built here, off the draw (createImageBitmap scales it to q), then the indices go
      try {
        const img = mugenSpriteImage(s, masked), o = q < 1 ? { resizeWidth: Math.max(1, Math.round(s.w * q)), resizeHeight: Math.max(1, Math.round(s.h * q)), resizeQuality: "pixelated" } : {};   // nearest, like every MUGEN blit
        const bmp = await createImageBitmap(img, o);
        if (d.counted) { d.cv[key] = bmp; st.mem.canvases++; d.idx = null; } else bmp.close();
      } catch (e) { d.bad = true; st.warnings.push(`sprite ${s.g},${s.n}: ${e.message}, skipped`); }
      d.used = performance.now(); MG.dirty = true;
    }
    st.pumping = false;
  })();
}
/** the sprite's canvas (masked or opaque, at scale q of the stage px: a downscale where the screen needs less),
 *  built from the decoded pixels and cached on the holder; null while its decode is queued */
function mgSpriteCv(st, s, masked, q, now) {
  const d = s.d;
  d.used = now;
  q = q < 1 && s.w * s.h >= 4096 ? q : 1;
  const key = (masked || d.rgba ? "m" : "o") + q;   // a link shares its source's holder and palette
  if (d.cv[key]) return d.cv[key];
  if (st.lazy || (!d.idx && !d.rgba)) { if (!d.want) d.want = [masked, q, key]; mgQueue(st, s); return null; }   // a big stage: built in the pump
  const full = document.createElement("canvas"); full.width = s.w; full.height = s.h;
  full.getContext("2d").putImageData(mugenSpriteImage(s, masked), 0, 0);
  let c = full;
  if (q < 1) { c = document.createElement("canvas"); c.width = Math.max(1, Math.round(s.w * q)); c.height = Math.max(1, Math.round(s.h * q)); const g = c.getContext("2d"); g.imageSmoothingEnabled = false; g.drawImage(full, 0, 0, c.width, c.height); mgLogBlit(g, q, "sprite-q"); full.width = 0; }
  d.cv[key] = c; st.mem.canvases++;
  return c;
}

/* ---- simulation: MUGEN ticks (60 / s) ---- */
function mgReset(st) {
  for (const e of st.elems) { e.x = 0; e.y = 0; e.vx = e.b.velocity[0]; e.vy = e.b.velocity[1]; e.visible = true; e.enabled = true; e.actNo = e.b.actionno; e.fi = 0; e.ft = 0; e.sinx = e.b.sinx.slice(); e.siny = e.b.siny.slice(); e.st = 0; }
  for (const d of st.defs) { d.t = 0; for (const c of d.ctrls) c.t = 0; }
}
function mgApply(st, d, cc) {
  const c = cc.c, ids = c.ids || d.d.ids;
  for (const e of st.elems) {
    if (ids && !ids.includes(e.b.id)) continue;
    switch (c.type) {
      case "visible": e.visible = !!c.value[0]; break;
      case "enabled": e.enabled = !!c.value[0]; break;
      case "velset": if (c.x != null) e.vx = c.x; if (c.y != null) e.vy = c.y; break;
      case "veladd": if (c.x != null) e.vx += c.x; if (c.y != null) e.vy += c.y; break;
      case "posset": if (c.x != null) e.x = c.x; if (c.y != null) e.y = c.y; break;
      case "posadd": if (c.x != null) e.x += c.x; if (c.y != null) e.y += c.y; break;
      case "anim": if (e.actNo !== Math.round(c.value[0])) { e.actNo = Math.round(c.value[0]); e.fi = 0; e.ft = 0; } break;
      case "sinx": e.sinx = c.value.slice(); break;
      case "siny": e.siny = c.value.slice(); break;
    }
  }
}
function mgStep(st) {
  for (const d of st.defs) {
    for (const cc of d.ctrls) {
      if (cc.t >= cc.c.start && cc.t <= cc.c.end) mgApply(st, d, cc);
      cc.t++;
      if (cc.c.loop > 0 && cc.t >= cc.c.loop) cc.t = 0;
    }
    d.t++;
    if (d.d.looptime > 0 && d.t >= d.d.looptime) { d.t = 0; for (const cc of d.ctrls) cc.t = 0; }
  }
  const A = st.D.actions;
  for (let ei = 0; ei < st.elems.length; ei++) {
    const e = st.elems[ei];
    if (!e.enabled) continue;   // bgs.html: a disabled element's time does not pass
    if (MG.layerFreeze && MG.layerFreeze.get(ei)) continue;
    e.x += e.vx; e.y += e.vy;
    if (Math.abs(e.x) > 1e6) e.x = 0;
    if (Math.abs(e.y) > 1e6) e.y = 0;
    e.st++;
    const act = e.actNo != null ? A.get(e.actNo) : null;
    if (act && act.frames.length) {
      const f = act.frames[Math.min(e.fi, act.frames.length - 1)];
      if (f.t !== -1 && ++e.ft >= f.t) { e.ft = 0; e.fi++; if (e.fi >= act.frames.length) e.fi = act.loop; }
    }
  }
  MG.tick++;
}
/** test hook: the stage at tick n from a fresh start (deterministic) */
function mugenSeekTick(n) {
  const st = MG.stage;
  if (!st || !st.D) return -1;
  mgReset(st); MG.tick = 0;
  n = Math.max(0, Math.min(200000, n | 0));
  for (let i = 0; i < n; i++) mgStep(st);
  MG.t0 = performance.now() - n * 1000 / 60;
  MG.frozen = true;
  return MG.tick;
}

/* ---- the camera: the view and the floor line ---- */
// MUGEN's sub blends by SUBTRACTING the source from the destination; canvas has no such operator, and "difference"
// (|d - s|) is not it - a dark source over a dark destination brightens instead of staying dark. The closest honest
// stand-in we have is a multiply-style darken; anything else lit pixels that MUGEN leaves black.
const MG_OPS = { add: "lighter", add1: "lighter", sub: "multiply", addalpha: "lighter" };
/** a FRONT element whose trans blends with what is under it (add / add1 / sub / addalpha other than a plain 256 / 0
 *  mix). bgs.html: trans = add "colors are added to the screen" - MUGEN blends onto everything drawn before it. The
 *  front offscreen starts transparent, and "lighter" onto nothing is the sprite itself, opaque: Shadow Moses' two
 *  snow sheets (780 x 410, tiled, no index-0 pixel) covered the whole stage in black outside the lane column. So these
 *  composite onto the stage art: a second pass into the BACK offscreen, after every back element (the theme scene
 *  and the fighters between back and front are not brightened - the player has no one screen buffer). */
function mgBlendsOnArt(b, st) {
  if (b.layerno !== 1) return false;
  const blends = (t, a) => !!MG_OPS[t] && !(t === "addalpha" && a[0] + a[1] === 256);
  if (b.trans !== "default") return blends(b.trans, b.alpha);
  // trans = default: the frames' own flags count (Shadow Moses' front searchlights, actions 20 / 21: AS150D256 ...)
  const act = b.actionno != null && st ? st.D.actions.get(b.actionno) : null;
  return !!act && act.frames.some(f => f.trans && blends(f.trans, f.alpha));
}
/** the back offscreen's second pass: the front layer's blending elements onto the art drawn so far, kept to where that
 *  art is (destination-in with a copy of it): "lighter" onto a transparent pixel is the sprite itself, so a tiled
 *  snow sheet would otherwise turn the rows under the art and its holes opaque black, over the letterbox and mgUnder.
 *  MUGEN's own window ends with its art, so it never shows those rows. c: a canvas the size of the offscreen. */
function mgPaintBlendFront(st, c, V2, o) {
  if (!st.elems.some((e, ei) => {
    if (!mgBlendsOnArt(e.b, st)) return false;
    if (MG.soloIdx >= 0 && ei !== MG.soloIdx) return false;
    if (MG.soloIdx < 0 && MG.layerVis && MG.layerVis.get(ei) === false) return false;
    return true;
  })) return 0;
  const g = c._g || c.getContext("2d");
  if (MG.soloIdx >= 0) {
    return mgPaintLayer(st, g, 1, V2, Object.assign({}, o, { blendOnly: true }));
  }
  const keep = mgEnsureOff("offA", c.width, c.height);
  keep._g.setTransform(1, 0, 0, 1, 0, 0); keep._g.clearRect(0, 0, c.width, c.height); keep._g.drawImage(c, 0, 0);
  const n = mgPaintLayer(st, g, 1, V2, Object.assign({}, o, { blendOnly: true }));
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = "destination-in"; g.drawImage(keep, 0, 0); g.restore();
  return n;
}
// the author's own debug switch ([BGdef] debugbg=1, left on in all 10 KOF98 stages): MUGEN paints its 320x240 window
// magenta where no art covers it. We show MORE than that window, so uncovered px went PINK on screen (R-0070: China
// 67.6 % of the back layer in a fighting theme, top 100 %). The fill is a stage-authoring aid, not something a player
// shows: it only paints when a dev asks for it.
const MG_DEBUGBG = { on: false };
/** where a fighting theme's ground is on its screen (CSS px): sf 80 %, kof 74 % down (their own floor lines); a phone
 *  (portrait / < 600 px): just above its bottom bar (the chrome at the bottom: the dock, the touch bar), never under it */
function mgThemeGround(sw, sh) {
  const th = typeof curPalette === "string" ? curPalette : "";
  const phone = document.body.classList.contains("phonePortrait") || innerWidth < 600;
  if (!phone) {   // sf: where its own layout stood the fighters (it searches round 80 % for a floor clear of the panels)
    const L = th === "sf" && typeof sx === "object" && sx && sx.lay;
    if (L && L.you && L.foot && L.h && !L.phone) return Math.round(L.foot * sh / L.h);
    return Math.round(sh * (th === "kof" ? 0.74 : 0.8));
  }
  const k = sh / (innerHeight || sh);
  let bar = innerHeight;
  for (const id of ["hud", "playDock", "barDrawer"]) {   // #hud = the slim song line along the bottom (counted shown or not: the floor stays put)
    const e = document.getElementById(id), r = e && e.getBoundingClientRect(), cs = e && getComputedStyle(e);
    if (!r || r.height <= 0 || r.width < innerWidth * 0.5 || r.top < innerHeight * 0.7 || cs.display === "none" || (id !== "hud" && (cs.visibility === "hidden" || +cs.opacity < 0.05))) continue;
    bar = Math.min(bar, r.top);
  }
  return Math.round(Math.min(sh - 10 * k, (bar - 8) * k));
}
/** the view: s (CSS px per stage px), the visible stage rect (stage units), floor = the screen y of the floor line
 *  (zoffset); want = the screen y it should land on (a fighting theme's ground) or null. Continuous art-span scaling
 *  (capped at MG_ZOOM_CAP) frames stages centered horizontally and vertically across viewports without bottom sag;
 *  cover = hole-free cover scale for the blurred letterbox; fill = uncovered viewport edges exist (letterbox shows). */
const MG_PANEL_A = 0.62;   // the lane panel's alpha over a stage (21: the screen filter's strip topped up to it; "off" stays off)
const MG_ZOOM_CAP = 12;  // upper zoom cap per CSS/stage px so 1080p/1440p/4K stages frame crisply without bottom sag
function mgStageArtBounds(st) {
  const H = Math.max(16, (st && st.H) || 240);
  const zoff = st && Number.isFinite(st.zoff) ? st.zoff : Math.round(H * 0.83);
  const zRef = Math.max(0, Math.min(H * 1.5, zoff));
  const bh = st && Number.isFinite(st.bh) ? Math.min(0, st.bh) : 0;
  const loLim = bh - Math.round(H * 0.15);
  const hiLim = Math.max(H, Math.round(zRef + H * 0.25));
  const rawTop = st && st.span && Number.isFinite(st.span.top) ? st.span.top : 0;
  const rawBot = st && st.span && Number.isFinite(st.span.bottom) ? st.span.bottom : H;
  const artTop = Math.max(loLim, Math.min(Math.round(H * 0.4), rawTop));
  const artBot = Math.min(hiLim, Math.max(zRef, Math.max(artTop + 16, rawBot)));
  const artH = Math.max(16, artBot - artTop);
  return { artTop, artBot, artH, artMidY: (artTop + artBot) / 2, zRef };
}
function mgView(st, sw, sh, want) {
  sw = Math.max(1, Number(sw) || 1);
  sh = Math.max(1, Number(sh) || 1);
  const frame = ["center", "fit", "ground"].includes(MG.frame) ? MG.frame : "center";
  const voff = Number.isFinite(MG.voff) ? Math.max(-35, Math.min(35, MG.voff)) : 0;
  const { artTop, artBot, artH, artMidY, zRef } = mgStageArtBounds(st);
  const b0 = st.bounds && Number.isFinite(st.bounds[0]) ? st.bounds[0] : -150;
  const b1 = st.bounds && Number.isFinite(st.bounds[1]) ? st.bounds[1] : 150;
  const ext = Math.max(st.W, st.W + Math.max(0, b1 - b0));
  const ok = want != null && Number.isFinite(want);
  let s, baseTop;
  if (ok) {
    const above = Math.max(1, zRef - artTop);
    const sNeed = Math.max(sw / ext, sh / artH, want / above);
    s = Math.max(0.25, Math.min(MG_ZOOM_CAP, sNeed));
    baseTop = zRef - want / s;
  } else if (MG.brawler && MG.brawler.active && sw < sh) {
    const c0 = MG.chars[0], c1 = MG.chars[1];
    const stX = (st.W || 320) / 320;
    const sep = (c0 && c0.ok && c1 && c1.ok) ? Math.abs(c1.x - c0.x) : 112;
    const span = Math.max(255, Math.min(350, sep + 175)) * stX;
    s = Math.max(0.25, Math.min(MG_ZOOM_CAP, Math.min(sw / span, (sh * 0.54) / Math.max(120 * stX, artH))));
    baseTop = artTop - Math.round(60 / s);
  } else if (frame === "fit") {
    const sFit = Math.min(sw / st.W, sh / artH);
    s = Math.max(0.25, Math.min(MG_ZOOM_CAP, sFit));
    baseTop = artMidY - (sh / s) / 2;
  } else {
    const sH = sh / artH, sW = sw / ext;
    const sRaw = Math.min(Math.max(sH, sW), sH * 1.25);
    const dynZoom = (MG.brawler && MG.brawler.active && sw >= sh && Number.isFinite(MG.cam.zoom)) ? Math.max(1.0, Math.min(1.18, MG.cam.zoom)) : 1;
    s = Math.max(0.25, Math.min(MG_ZOOM_CAP, sRaw * dynZoom));
    baseTop = artMidY - (sh / s) / 2;
  }
  const vw = sw / s, vh = sh / s;
  const top = baseTop - (voff / 100) * vh;
  const left = st.W / 2 - vw / 2;
  const floor = (st.zoff - top) * s;
  const hUncovered = vw > ext + 0.5;
  const vUncovered = top < artTop - 0.5 || top + vh > artBot + 0.5;
  const fill = hUncovered || vUncovered;
  const visTop = Math.max(top, artTop), visBot = Math.min(top + vh, artBot);
  const hasVis = visBot - visTop >= 16;
  const visH = hasVis ? visBot - visTop : artH;
  const visMidY = hasVis ? (visTop + visBot) / 2 : artMidY;
  const sCover = Math.max(s, sw / st.W, sh / visH);
  const cover = {
    s: sCover, vw: sw / sCover, vh: sh / sCover,
    left: st.W / 2 - (sw / sCover) / 2, top: visMidY - (sh / sCover) / 2
  };
  return {
    s, vw, vh, left, top, floor, need: s, cover, fill,
    sw, sh, frame: ok ? "ground" : frame, voff, zoff: st.zoff,
    artTop, artBot, artMidY,
    artScreenTop: (artTop - top) * s,
    artScreenBot: (artBot - top) * s,
    artScreenMidY: (artMidY - top) * s,
    artScreenCenterX: (st.W / 2 - left) * s
  };
}
const MG_GROUND = 0.80;   // classic floor line when framing is explicitly set to "ground"
function mgWant(sw, sh) {
  const st = MG && MG.stage;
  if (!mugenShowing() || !st || !st.ok) return null;
  if (MG.frame !== "ground") return null;
  const g = Math.round(sh * MG_GROUND), phone = mgPhone();
  if (phone) {
    const { artTop, artH, zRef } = mgStageArtBounds(st);
    const b0 = st.bounds && Number.isFinite(st.bounds[0]) ? st.bounds[0] : -150;
    const b1 = st.bounds && Number.isFinite(st.bounds[1]) ? st.bounds[1] : 150;
    const ext = Math.max(st.W, st.W + Math.max(0, b1 - b0));
    const sBase = Math.max(0.25, Math.min(MG_ZOOM_CAP, Math.max(sw / ext, sh / artH)));
    return zRef > 0 ? Math.min(g, Math.floor((zRef - artTop) * sBase)) : g;
  }
  return mugenFightReplace() ? mgThemeGround(sw, sh) : g;
}
const mgPhone = () => document.body.classList.contains("phonePortrait") || innerWidth < 600;
/** a fighting theme's fighters stand here (px from the top of a sw x sh screen): the stage's floor line as drawn, or
 *  null when no MUGEN stage replaces the theme's own. Reads mgWant, never its own copy of the rule: on a phone the
 *  floor is clamped to the art (R-0073) and the fighters have to follow it or they stand in the air. */
function mugenFloorY(sw, sh) {
  const st = MG && MG.stage;
  if (!st || !st.ok || !mugenFightReplace()) return null;
  return Math.round(mgView(st, sw, sh, mgWant(sw, sh)).floor);
}
/** the front layer's keep-out: the lane column (the field + 16 px each side, every row: the lane panel and the notes),
 *  CSS px [x0, x1] or null outside play */
function mugenFrontKeep() {
  const F = typeof retroField === "function" ? retroField() : null;
  return F ? [Math.floor(F.l - 16), Math.ceil(F.r + 16)] : null;
}
function mgEnsureOff(which, w, h) {
  let c = MG[which];
  if (!c) { c = MG[which] = document.createElement("canvas"); c._g = c.getContext("2d"); }
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  return c;
}
/** paint one layer (0 back / 1 front) of the stage into g: g's origin = the view's top-left, 1 unit = 1 stage px
 *  (the caller's transform scales it); sprites at V.q of their size (a downscale) */
function mgPaintLayer(st, g, layer, V, opt) {
  // hires (st.k = 0.5): paint in the element space (twice the stage's px) under a half-size transform
  const k = st.k || 1;
  if (k !== 1) { g.save(); g.scale(k, k); V = Object.assign({}, V, { left: V.left / k, top: V.top / k, vw: V.vw / k, vh: V.vh / k, q: (V.q || 1) * k }); }
  const camX = MG.cam.x, camY = MG.cam.y, A = st.D.actions, q = V.q || 1, now = performance.now();
  const only = opt && opt.only, vw = Math.ceil(V.vw) + 2, vh = Math.ceil(V.vh) + 2;
  const idx = opt && opt.idx;   // test hook (mugenProbe): only these element indices, in def order
  let prev = null, drawn = 0, ei = -1;
  for (const e of st.elems) {
    const b = e.b;
    ei++;
    if (layer === 0 && !(opt && opt.blendOnly)) { e.cover = null; e.coverOpaque = false; }   // set again below when this frame paints it (mgSides)
    // positionlink: the previous element's position (start = an offset from it, delta: the previous one's)
    if (b.positionlink && prev) { e.px = prev.px + b.start[0] + e.x; e.py = prev.py + b.start[1] + e.y; e.dx = prev.dx; e.dy = prev.dy; }
    else { e.px = b.start[0] + e.x; e.py = b.start[1] + e.y; e.dx = b.delta[0]; e.dy = b.delta[1]; }
    prev = e;
    if (b.layerno !== layer || b.type === "dummy" || !e.visible || !e.enabled || e.missing) continue;
    if (MG.soloIdx >= 0 && ei !== MG.soloIdx) continue;
    if (MG.soloIdx < 0 && MG.layerVis && MG.layerVis.get(ei) === false) continue;
    // a blending element (add / sub) in the FRONT layer composites onto the stage art: opt.blendOnly (the back
    // offscreen's second pass) draws just those, the front offscreen (opt.noBlend) skips them (mgBlendsOnArt)
    if (opt && (opt.blendOnly || opt.noBlend) && mgBlendsOnArt(b, st) !== !!opt.blendOnly) continue;
    if (only && !only.includes(b.label)) continue;
    if (idx && !idx.includes(ei)) continue;
    const sx = e.sinx[1] ? e.sinx[0] * Math.sin(2 * Math.PI * e.st / e.sinx[1] + e.sinx[2] * Math.PI / 180) : 0;
    const sy = e.siny[1] ? e.siny[0] * Math.sin(2 * Math.PI * e.st / e.siny[1] + e.siny[2] * Math.PI / 180) : 0;
    let f = null;
    const act = e.actNo != null ? A.get(e.actNo) : null;
    if (act && act.frames.length) {
      const fi = Math.min(e.fi, act.frames.length - 1);
      f = act.frames[fi];
      // a big stage: the frames due in the next MUGEN_LIMITS.aheadTicks (up to MUGEN_LIMITS.ahead of them) decode ahead:
      // Aomori's 610-frame festival action (3 ticks a frame) keeps up, a slow action of huge frames does not hoard pixels
      if (st.lazy && act.frames.length > 1) for (let a = 1, due = 0; a <= Math.min(MUGEN_LIMITS.ahead, act.frames.length - 1); a++) {
        due += Math.max(1, act.frames[(fi + a - 1) % act.frames.length].t); if (due > MUGEN_LIMITS.aheadTicks) break;
        const nf = act.frames[(fi + a) % act.frames.length], ns = st.sprites.get(nf.g + "," + nf.n); if (ns) mgSpriteCv(st, ns, !!(b.mask || ns.d.rgba), q, now);
      }
    }
    const key = f ? f.g + "," + f.n : b.spriteno.join(",");
    let s = st.sprites.get(key);
    if (!s) continue;
    let img = mgSpriteCv(st, s, !!(b.mask || s.d.rgba), q, now);
    // a frame still decoding: the element keeps its last drawn frame, it never blinks out while the decode catches up
    if (img) e.hold = [img, s, f];
    else if (e.hold && e.hold[0].width > 0 && e.hold[1].d.counted) { [img, s, f] = e.hold; s.d.used = now; e.held = (e.held || 0) + 1; }
    if (!img) { e.blank = (e.blank || 0) + 1; continue; }
    const kx = img.width / s.w, ky = img.height / s.h;
    let trans = b.trans === "default" && f && f.trans ? f.trans : b.trans, alpha = b.trans === "default" && f && f.trans ? f.alpha : b.alpha;
    g.save();
    g.globalCompositeOperation = MG_OPS[trans] || "source-over";
    let ga = 1;
    if (trans === "add" || trans === "add1" || trans === "addalpha") ga = alpha[0] / 256;
    if (trans === "addalpha" && alpha[0] + alpha[1] === 256) g.globalCompositeOperation = "source-over";
    g.globalAlpha = Math.max(0, Math.min(1, ga * (mods.reduceFlash && /add/.test(trans) ? 0.6 : 1)));
    const ox = st.W / 2 / k - V.left, oy = -V.top;   // the stage origin (top centre at camera 0) in view px
    const win = b.maskwindow || b.window;
    if (win) {
      const wdx = b.windowdelta[0] * camX, wdy = b.windowdelta[1] * camY;
      if (b.maskwindow) { g.beginPath(); g.rect(ox + win[0] - wdx, oy + win[1] - wdy, win[2] - win[0], win[3] - win[1]); g.clip(); }
      else { g.beginPath(); g.rect(win[0] - V.left - wdx, win[1] - V.top - wdy, win[2] - win[0] + 1, win[3] - win[1] + 1); g.clip(); }
    }
    const scx = b.scalestart[0] || 1, scy = b.scalestart[1] || 1;
    // the box this element's opaque art covers in this view (mgSides): back layer, plain blend, no clip window
    const coverOk = layer === 0 && !(opt && opt.blendOnly) && !win && !/add|sub/.test(trans) && ga === 1;
    if (b.type === "parallax") {
      // MUGEN's raster rule (Ikemen-GO, the reference: Stage.draw's xras shear for xscale, render.go's trapezoid
      // "convergence" for width): the TOP row sits where a normal element would (start - camera x delta) and every
      // row below is that top row stretched about the screen centre, by 1 + fr x (ratio - 1) at the row fraction fr;
      // ratio = bottom / top (width or xscale). bgs.html (1.1): "the ratio of top_width to bottom_width affects the
      // amount of shearing"; with xscale = 1, 2 the top moves at delta x 1 and the bottom at delta x 2. Only the
      // ratio counts: the player used to scale the top's pull by width / sprite width (Aomori's floor top moved 1.9x
      // the camera) and by xscale's top value (Kinderdijk's ground, xscale 2, 2.53: 2x). xscale sprites are drawn
      // unstretched ("preprocessed for perspective"), width sprites span top..bottom width.
      const w = s.w, h = s.h;
      const y0 = oy + e.py - camY * e.dy + sy - s.ay * scy;
      const ratio = b.width ? (b.width[0] ? b.width[1] / b.width[0] : 1) : (b.xscale[0] ? b.xscale[1] / b.xscale[0] : 1);
      const X = e.px - camX * e.dx + sx;   // the top row's centre (width) / axis (xscale), from the screen centre
      // rows are a linear trapezoid: draw them in bands whose x drifts < half a px (Kinderdijk's 15 ground strips at
      // 158 rows each were 2370 drawImage calls a frame)
      const drift = Math.abs(X * (ratio - 1)) + (b.width ? Math.abs(b.width[1] - b.width[0]) / 2 : 0);
      const band = Math.max(1, Math.ceil(h / 256), Math.floor(0.5 * Math.max(1, h - 1) / Math.max(drift, 1e-6)));
      if (coverOk) {   // the narrower of the top and bottom rows (a conservative box: mgSides fills under the art)
        const row = (m, rw) => b.width ? [ox + X * m - rw / 2, ox + X * m + rw / 2] : [ox + X * m - s.ax * scx, ox + X * m - s.ax * scx + w * scx];
        const t0 = row(1, b.width ? b.width[0] : 0), t1 = row(ratio, b.width ? b.width[1] : 0), tiled = b.tile[0] === 1;
        e.cover = [tiled ? -Infinity : Math.max(t0[0], t1[0]), tiled ? Infinity : Math.min(t0[1], t1[1]), y0, y0 + h * scy];
        e.coverOpaque = !b.mask;
      }
      for (let r = 0; r < h; r += band) {
        const fr = h > 1 ? r / (h - 1) : 0, m = 1 + fr * (ratio - 1);
        let rw, x0;
        if (b.width) { rw = b.width[0] + (b.width[1] - b.width[0]) * fr; x0 = ox + X * m - rw / 2; }   // width: the x axis is the centre
        else { rw = w * scx; x0 = ox + X * m - s.ax * scx; }
        const rh = Math.min(band, h - r), yy = y0 + r * scy;
        if (r === 0) e.rect = [x0, yy, rw, h * scy, 0];   // test hook (mugenLayerTable): the top row, where it lands
        if (yy > vh || yy + rh * scy < 0) continue;
        if (b.tile[0] && Number.isFinite(rw) && rw >= 1 && rw >= w / 8) {   // a stride under 1 px or under 1/8 of the sprite never tiles
          const stride = rw;
          const k0 = b.tile[0] === 1 ? Math.ceil((-rw - x0) / stride) : 0, k1 = b.tile[0] === 1 ? Math.floor((vw - x0) / stride) : b.tile[0] - 1;
          for (let k = k0; k <= k1 && k - k0 < 512; k++) { if (!mgDrawOk(st, rw, rh * scy, vw, vh, x0 + k * stride, yy)) break; g.drawImage(img, 0, r * ky, img.width, rh * ky, x0 + k * stride, yy, rw, rh * scy); }
        } else if (mgDrawOk(st, rw, rh * scy, vw, vh, x0, yy)) g.drawImage(img, 0, r * ky, img.width, rh * ky, x0, yy, rw, rh * scy);
      }
      drawn++;
    } else {
      const fx = f ? f.x : 0, fy = f ? f.y : 0, fh = f && f.fh, fv = f && f.fv;
      const w = s.w * scx, h = s.h * scy;
      const ax = ox + e.px - camX * e.dx + sx + fx, ay = oy + e.py - camY * e.dy + sy + fy;   // where the sprite's axis lands
      const x0 = fh ? ax - (s.w - s.ax) * scx : ax - s.ax * scx, y0 = fv ? ay - (s.h - s.ay) * scy : ay - s.ay * scy;
      const tx = b.tile[0], ty = b.tile[1];
      const strX = b.type === "anim" ? (b.tilespacing[0] || w) : w + b.tilespacing[0], strY = b.type === "anim" ? (b.tilespacing[1] || h) : h + b.tilespacing[1];
      // a stride under 1 px or not a number = no tiling on that axis (tilespacing = -w, -h used to spin forever)
      const okX = tx && Number.isFinite(strX) && strX >= 1 && strX >= w / 8, okY = ty && Number.isFinite(strY) && strY >= 1 && strY >= h / 8;
      const [kx0, kx1] = mgTileRange(okX ? tx : 0, x0, w, vw, strX), [ky0, ky1] = mgTileRange(okY ? ty : 0, y0, h, vh, strY);
      if (coverOk) {
        e.cover = [okX && tx === 1 ? -Infinity : x0, okX && tx === 1 ? Infinity : x0 + (okX ? (tx - 1) * strX : 0) + w,
          okY && ty === 1 ? -Infinity : y0, okY && ty === 1 ? Infinity : y0 + (okY ? (ty - 1) * strY : 0) + h];
        e.coverOpaque = !b.mask;
      }
      let n = 0;
      for (let ky_ = ky0; ky_ <= ky1 && n < 4096; ky_++, n++) for (let kx_ = kx0; kx_ <= kx1 && n < 4096; kx_++, n++) {
        const X = x0 + kx_ * (okX ? strX : 0), Y = y0 + ky_ * (okY ? strY : 0);
        if (X > vw || Y > vh || X + w < 0 || Y + h < 0) continue;
        if (!mgDrawOk(st, w, h, vw, vh, X, Y)) break;
        if (fh || fv) { g.save(); g.translate(X + (fh ? w : 0), Y + (fv ? h : 0)); g.scale(fh ? -1 : 1, fv ? -1 : 1); g.drawImage(img, 0, 0, w, h); g.restore(); }
        else g.drawImage(img, X, Y, w, h);
      }
      e.rect = [x0, y0, w, h, n];   // test hook (mugenLayerTable): the first tile and the tile count
      drawn++;
    }
    g.restore();
  }
  if (k !== 1) g.restore();
  return drawn;
}
/** tile index range [k0, k1] on one axis: t = 0 one copy, 1 = repeat across the view, n > 1 = n copies; the range
 *  is clamped to what the view can show (at most view / stride + 2 copies), never infinite */
function mgTileRange(t, p0, size, view, stride) {
  if (!t) return [0, 0];
  if (t !== 1) return [0, Math.max(0, Math.min(t - 1, Math.ceil(view / stride) + 2))];
  const k0 = Math.ceil((-size - p0) / stride), k1 = Math.floor((view - p0) / stride);
  if (!Number.isFinite(k0) || !Number.isFinite(k1)) return [0, 0];
  return [k0, Math.min(k1, k0 + Math.ceil(view / stride) + 2)];
}
/* per-frame draw budget (docs/SECURITY.md): a stage that asks for more pixels drawn in one frame than
 * ~4 viewports per layer is cut off there, with one warning - a crafted .def can never stall the frame.
 * MG_DRAW_BUDGET_BLITS is a backstop on the call count itself. The area is what a blit puts IN the view
 * (x, y given: clipped to 0..vw x 0..vh), and each layer (back, front) has its own: a whole tile counted
 * when most of it is off view cut real stages short (cvs2 fix round: Shadow Moses' 780 px wide tiled
 * background + 883 px ground + two snow sheets + two light cones, all inside the view, summed 5x+ unclipped;
 * CvS2_Aomori and CvS2_Kinderdijk tripped it too). Overlapping copies still count once each: a stack of
 * full-view tiles trips it as before. */
const MG_DRAW_BUDGET_BLITS = 20000;
const MG_DRAW_BUDGET_AREA = 4;   // x the viewport area per layer
function mgDrawOk(st, w, h, vw, vh, x, y) {
  if (w != null && h != null && vw != null && vh != null) {
    const area = Number.isFinite(x) && Number.isFinite(y) ? Math.max(0, Math.min(x + w, vw) - Math.max(x, 0)) * Math.max(0, Math.min(y + h, vh) - Math.max(y, 0)) : w * h;
    MG.area = (MG.area || 0) + area;
    if (MG.area > vw * vh * MG_DRAW_BUDGET_AREA) {
      if (st && !st.budgetWarned) {
        st.budgetWarned = true;
        const msg = `over ${MG_DRAW_BUDGET_AREA}x the viewport drawn in one frame: the rest of the frame is skipped (tile / parallax settings)`;
        st.warnings.push(msg); console.warn("mugen: " + msg);
      }
      return false;
    }
  }
  if ((MG.draws || 0) < MG_DRAW_BUDGET_BLITS) { MG.draws = (MG.draws || 0) + 1; return true; }
  if (st && !st.budgetWarned) {
    st.budgetWarned = true;
    const msg = `over ${MG_DRAW_BUDGET_BLITS} blits in one frame: the rest of the frame is skipped (tile / parallax settings)`;
    st.warnings.push(msg); console.warn("mugen: " + msg);
  }
  return false;
}
/** the offscreen scale: the stage's own px, or a half / quarter of it when the screen shows it smaller */
function mgQ(k) { return k >= 0.75 ? 1 : k >= 0.375 ? 0.5 : 0.25; }
/** render both layers of the stage for a target of sw x sh px (CSS) at dpr: {back, front, V} offscreen canvases */
function mgRender(st, sw, sh, dpr) {
  const V = mgView(st, sw, sh, mgWant(sw, sh)), q = mgQ(V.s * (dpr || 1));
  const ow = Math.ceil((Math.ceil(V.vw) + 2) * q), oh = Math.ceil((Math.ceil(V.vh) + 2) * q);
  const left = Math.floor(V.left), top = Math.floor(V.top), V2 = Object.assign({}, V, { left, top, q });
  const back = mgEnsureOff("off", ow, oh), front = mgEnsureOff("offF", ow, oh);
  for (const c of [back, front]) { c._g.setTransform(1, 0, 0, 1, 0, 0); c._g.clearRect(0, 0, ow, oh); c._g.imageSmoothingEnabled = false; c._g.setTransform(q, 0, 0, q, 0, 0); }
  if (MG_DEBUGBG.on && st.D.bgdef.debugbg) { back._g.fillStyle = "#f0f"; back._g.fillRect(0, 0, ow / q, oh / q); }
  MG.draws = 0; MG.area = 0;   // the per-frame budgets (mgDrawOk): the call count covers both layers, the area is per layer
  const nb = mgPaintLayer(st, back._g, 0, V2);
  MG.area = 0;   // the front layer's own area: its blending elements (onto the art, in the back offscreen) + the rest
  MG.drawn = [nb + mgPaintBlendFront(st, back, V2), mgPaintLayer(st, front._g, 1, V2, { noBlend: true })];
  mgLogBlit(back._g, q, "layer-back"); mgLogBlit(front._g, q, "layer-front");
  mgGc(st, performance.now());
  return { back, front, V, q, frac: [V.left - left, V.top - top], o: [left, top], sides: mgSides(st, V2, V.left - left) };
}
/** a MUGEN blit happened on g at k device px per source px (the black box reads MG.blit: smoothing never on) */
function mgLogBlit(g, k, what) {
  const B = MG.blit || (MG.blit = { n: 0, smooth: 0, last: [], kinds: {} });
  B.n++; if (g.imageSmoothingEnabled) B.smooth++;
  B.kinds[what] = (B.kinds[what] || 0) + 1;
  B.last.push([what, +k.toFixed(4), !!g.imageSmoothingEnabled]); if (B.last.length > 24) B.last.shift();
}
/** draw a rendered layer (R.back / R.front) into g (identity transform, D device px per CSS px), crisp: smoothing off,
 *  the device offset rounded, V.s * D px per stage px; the back with V.fill gets the letterbox behind it first */
/** a shallow falloff inside the art's four edges: the letterbox join reads as a join, not a hard 3x box */
function mgFeather(g, R, D) {
  const st = MG.stage, sp = st && st.span, V = R.V;
  if (!sp) return;
  const k = V.s * D, dx = -R.frac[0] * k, dy = -R.frac[1] * k, W = (g.canvas && g.canvas.width) || Math.round((V.sw || 320) * D), H = (g.canvas && g.canvas.height) || Math.round((V.sh || 240) * D),
    E = Math.max(12, Math.min(44, Math.round(H / D * 0.04))), fill = typeof V.fill === "string" && /^#[0-9a-f]{6}$/i.test(V.fill) ? V.fill : "#060606",
    rgb = [1, 3, 5].map(i => parseInt(fill.slice(i, i + 2), 16)), clear = `rgba(${rgb.join(",")},0)`;
  let n = 0; g.save(); g.globalAlpha = 0.04;
  const fade = (x0, y0, x1, y1, rx, ry, rw, rh) => { if (![x0, y0, x1, y1, rx, ry, rw, rh].every(Number.isFinite) || rw <= 0 || rh <= 0) return;
    const gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, fill); gr.addColorStop(1, clear); g.fillStyle = gr; g.fillRect(rx, ry, rw, rh); n++; };
  const sides = (a, b, l, r) => { const T = dy + a * k, B = dy + b * k, L = dx + l * k, Rr = dx + r * k;
    fade(L, 0, L + E, 0, L, T, E, B - T); fade(Rr, 0, Rr - E, 0, Rr - E, T, E, B - T); };
  if (R.sides && R.sides.length) for (const [a, b, l, r] of R.sides) sides(a, b, l, r);
  const L = Number.isFinite(sp.left) && Number.isFinite(sp.right) ? dx + (sp.left - V.left) * k : 0,
    Rr = Number.isFinite(sp.left) && Number.isFinite(sp.right) ? dx + (sp.right + 1 - V.left) * k : W;
  if (Number.isFinite(sp.top)) { const T = dy + (sp.top - V.top) * k; fade(0, T, 0, T + E, L, T, Rr - L, E); }
  if (Number.isFinite(sp.bottom)) { const B = dy + (sp.bottom + 1 - V.top) * k; fade(0, B, 0, B - E, L, B - E, Rr - L, E); }
  g.restore(); MG.feather = n ? E : 0; MG.bl && (MG.bl.feather = MG.feather);
}
function mgDraw(g, R, D, back) {
  const src = back ? R.back : R.front, k = R.V.s * D, fitMode = R.V.frame === "fit";
  g.imageSmoothingEnabled = false;
  if (back && R.V.fill) mgFill(g, R, D);
  if (back && !fitMode) mgUnder(g, R, k);
  if (back && !fitMode) mgSide(g, R, k);
  g.drawImage(src, Math.round(-R.frac[0] * k), Math.round(-R.frac[1] * k), src.width * k / R.q, src.height * k / R.q);
  mgLogBlit(g, k, back ? "back" : "front");
  if (back) mgFeather(g, R, D);
}
/** the rows a view shows UNDER the stage's art (st.span.bottom: CvS2_Kinderdijk's ground ends on MUGEN's 240 line,
 *  the 80 % floor puts 26 px more on a 1366 screen, kof's 74 % 37): MUGEN never shows them (its window ends there),
 *  so this is the player's own fill, not a MUGEN rule. It is the art's last rows mirrored downward, crisp, at the
 *  stage's scale - the ground's own colour and texture continue instead of the dark letterbox strip that read as
 *  "the floor stops short". Drawn before the art (so a masked edge row still shows the art over it); up to the art's
 *  own height, past that the letterbox shows. */
function mgUnder(g, R, k) {
  const st = MG.stage, sp = st && st.span;
  if (!sp) return;
  const V = R.V, bot = sp.bottom, end = V.top + V.vh;
  if (!(bot < end - 0.5) || bot <= R.o[1]) return;
  const src = R.back, q = R.q;
  let mh = Math.min(end - bot, bot - Math.max(R.o[1], sp.top));   // stage px mirrored
  if (MG.brawler && MG.brawler.active) mh = Math.min(mh, Math.max(36, (bot - (st.zoff || bot)) * 1.15));
  const sy = Math.round((bot - R.o[1]) * q), sh = Math.max(1, Math.min(sy, Math.round(mh * q)));
  if (sh < 1 || sy > src.height) return;
  const dx = Math.round(-R.frac[0] * k), dw = src.width * k / q, Yb = Math.round(-R.frac[1] * k + sy * k / q), H = sh * k / q;
  g.save();
  g.translate(0, 2 * Yb); g.scale(1, -1);   // flipped about the art's bottom edge
  g.drawImage(src, 0, sy - sh, src.width, sh, dx, Yb - H, dw, H);
  g.restore();
  mgLogBlit(g, k, "under");
}
/** The columns a view shows BESIDE the stage's art, row band by row band: [[y0, y1, left, right]] in stage px from the
 *  back offscreen's origin, where left..right is the run of back-layer art boxes (e.cover, this frame's camera, tiles
 *  included) around the view's centre in that band. MUGEN never shows past them: [Camera] boundleft / boundright
 *  keep its 320 px window (localcoord) inside the art at every camera x (bgs.html / the stage docs: the bounds are
 *  how far the camera may travel, and the author draws the art wide enough for it). The player's 16:9 view is wider
 *  than that window, so at a camera sway the art's own end shows (CvS2_Aomori at 1366: a hard cut at x 30 with
 *  camera -24, at x 1332 with +24, the dimmed letterbox beside it). Only those bands are returned; the rows above /
 *  under the art are mgUnder's and the letterbox's. */
function mgSides(st, V2, f0) {
  const k = st.k || 1, opaqueC = [], allC = [];
  for (const e of st.elems) if (e.cover && e.b.layerno === 0) {
    const box = e.cover.map(v => v * k);
    allC.push(box);
    if (e.coverOpaque) opaqueC.push(box);
  }
  const C = opaqueC.length ? opaqueC : allC;
  if (!C.length) return [];
  const ys = [...new Set(C.flatMap(c => [c[2], c[3]]).filter(Number.isFinite).map(y => Math.max(0, Math.min(V2.vh + 2, y))))].sort((a, b) => a - b);
  ys.unshift(0); ys.push(V2.vh + 2);
  const cx = f0 + V2.vw / 2, out = [];   // the view's centre column in offscreen stage px
  for (let i = 0; i + 1 < ys.length && out.length < 64; i++) {
    const a = ys[i], b = ys[i + 1];
    if (b - a < 1e-6) continue;
    const m = (a + b) / 2, iv = C.filter(c => c[2] <= m && c[3] > m).map(c => [c[0], c[1]]).sort((p, r) => p[0] - r[0]);
    const runs = [];
    for (const r of iv) { const last = runs[runs.length - 1]; if (last && r[0] <= last[1] + 0.5) last[1] = Math.max(last[1], r[1]); else runs.push([r[0], r[1]]); }
    if (!runs.length) continue;
    const run = runs.find(r => r[0] <= cx && r[1] >= cx) || runs.reduce((p, r) => (r[1] - r[0] > p[1] - p[0] ? r : p));
    const last = out[out.length - 1];
    if (last && last[1] === a && last[2] === run[0] && last[3] === run[1]) last[1] = b;
    else out.push([a, b, run[0], run[1]]);
  }
  return out;
}
/** the columns beside the art (mgSides) carry the art's edge columns mirrored outward, crisp, at the stage's scale -
 *  mgUnder's rule turned sideways (not a flat colour, not a stretched column): the hard cut and the dim letterbox strip
 *  beside it go. Up to the art's own width; past that the letterbox shows. Drawn before the art, like mgUnder. */
function mgSide(g, R, k) {
  const S = R.sides;
  if (!S || !S.length) return;
  const src = R.back, q = R.q, V = R.V, f0 = R.frac[0], dx = Math.round(-f0 * k), dy = Math.round(-R.frac[1] * k);
  let n = 0;
  for (const [a, b, L, Rr] of S) {
    const sy = Math.max(0, Math.round(a * q)), sh = Math.min(src.height, Math.round(b * q)) - sy;
    if (sh < 1) continue;
    const Y = dy + sy * k / q, H = sh * k / q;
    const gl = L - f0, gr = f0 + V.vw - Rr;   // stage px the view shows beyond each edge
    if (gl * V.s > 0.5 && Number.isFinite(L)) {
      const x = Math.ceil(L * q - 1e-6), sw = Math.min(src.width - x, Math.ceil(Math.min(gl, Rr - L) * q) + 1);   // the axis on the first whole art column, one spare column: the screen's edge pixel is never left out
      if (sw >= 1 && x >= 0) { const X = dx + x * k / q; g.save(); g.translate(2 * X, 0); g.scale(-1, 1); g.drawImage(src, x, sy, sw, sh, X, Y, sw * k / q, H); g.restore(); n++; }
    }
    if (gr * V.s > 0.5 && Number.isFinite(Rr)) {
      const x1 = Math.floor(Rr * q + 1e-6), sw = Math.min(x1, Math.ceil(Math.min(gr, Rr - L) * q) + 1);
      if (sw >= 1 && x1 <= src.width) { const X = dx + x1 * k / q; g.save(); g.translate(2 * X, 0); g.scale(-1, 1); g.drawImage(src, x1 - sw, sy, sw, sh, X - sw * k / q, Y, sw * k / q, H); g.restore(); n++; }
    }
  }
  if (n) mgLogBlit(g, k, "side");
}
/** the letterbox: the same render seen at the cover scale (V.cover), blurred and dimmed, behind the stage. Built at a
 *  quarter of the device px (blur 2 px there = 8 on screen) with an 8 px margin (no faded screen edge), blitted up 4x
 *  crisp: the blur filter softens it, never image smoothing. Rebuilt every 200 ms (or on a new size / scale): a dim
 *  blur shows no lag (the camera sway is slow), and the filter is the costly part */
function mgFill(g, R, D) {
  const st = MG.stage, sid = st ? st.id : "", sname = st ? st.name : "";
  const C = R.V.cover, Q = 4, M = 8, f = mgEnsureOff("fillCv", Math.ceil(g.canvas.width / Q) + 2 * M, Math.ceil(g.canvas.height / Q) + 2 * M), fg = f._g;
  const kc = C.s * D / Q, now = performance.now();
  const key = [sid, sname, R.V.frame, R.V.voff, f.width, f.height, kc.toFixed(4)].join("|");
  if (f._key !== key || !(now - f._at < 200)) {
    f._key = key; f._at = now;
    fg.setTransform(1, 0, 0, 1, 0, 0); fg.clearRect(0, 0, f.width, f.height); fg.imageSmoothingEnabled = false;
    fg.filter = "blur(2px) brightness(0.45)";
    fg.drawImage(R.back, M + (R.o[0] - C.left) * kc, M + (R.o[1] - C.top) * kc, R.back.width * kc / R.q, R.back.height * kc / R.q);
    fg.filter = "none";
    mgLogBlit(fg, kc, "fill-build");
  }
  g.drawImage(f, -M * Q, -M * Q, f.width * Q, f.height * Q);
  mgLogBlit(g, Q, "fill");
}
/* a phone's top HUD row stands on a strip of its own: the same blurred, dimmed copy the letterbox uses, over the
 * stage art (D 2026-11-02: keep mock-A's clean strip behind the panels while the art fills to the top edge as in
 * mock-B). Its depth comes from the row's own boxes, never a fixed number. */
const MG_BAND_PAD = 6, MG_BAND_FADE = 9;
/** the strip a phone's top HUD row stands on: ONE continuous box across the screen, from the top edge down past the
 *  lowest thing in that row, as [x, y, right, bottom, fade]. Three shapes were wrong before this one: cut to the
 *  panels' depth it sliced the life bar in half (the bar is drawn on the canvas, runs the full width and sits lower
 *  than the panels - y 76-100 at 390x844 against panel bottoms of 85-91); masked to each box on its own it left a
 *  window of raw art between the time box and the score box; and full-strength to 89 with a 9 px fade it faded
 *  ACROSS the bar, washing out templeos's fill and its LIFE label. The fade now starts at or below the bar's
 *  bottom edge - never across a panel. */
function mgTopBandRects() {
  if (!mgPhone()) {
    // qtile's translucent desktop stats box needs the same blurred/dimmed stage band as the phone top row; without it
    // a bright stage flag paints straight through LIFE and the counts (R-0085). Other desktop chrome stays unchanged.
    if (curPalette !== "qtile") return [];
    const e = $("sideLife"); if (!e) return [];
    const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
    if (r.width <= 0 || r.height <= 0 || cs.display === "none" || cs.visibility === "hidden" || +cs.opacity < 0.05) return [];
    return [[Math.max(0, r.left - MG_BAND_PAD), Math.max(0, r.top - MG_BAND_PAD), Math.min(innerWidth, r.right + MG_BAND_PAD), Math.min(innerHeight, r.bottom + MG_BAND_PAD), MG_BAND_FADE]];
  }
  const A = app.layout, lim = Math.round(innerHeight * 0.35);
  // the receptors' own GLYPH, not the row's box: a receptor is drawn centred on recY at noteSize (38, 21), so the
  // row rect's top (recY - noteSize) sits a whole note above anything that is actually painted
  const ns = A && A.laneW ? A.laneW * 0.6 : 0, recY = A && isFinite(A.recY) ? SY + A.recY : 0;
  const glyphTop = recY > 0 && ns > 0 ? Math.round(recY - ns / 2) : lim;
  const cap = Math.min(lim, glyphTop - 1);   // never a band pixel on a receptor arrow
  let low = 0;
  for (const id of ["topbar", "miniHud", "playDock", "scoreBox", "hud", "autoBadge"]) {
    const e = $(id); if (!e) continue;
    const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
    if (r.width <= 0 || r.height <= 0 || cs.visibility === "hidden" || +cs.opacity < 0.05 || cs.display === "none") continue;
    if (r.top > innerHeight * 0.3) continue;   // the TOP row only, never a mid-screen panel
    low = Math.max(low, r.bottom);
  }
  const L = app.lifeBarRect;   // drawn on the canvas, not a DOM panel, so it has to be asked for by name
  const barB = L && isFinite(L.y) && L.y < innerHeight * 0.3 ? Math.round(L.y + L.h) : 0;
  low = Math.max(low, barB);
  if (low <= 0) return [];
  // room under the bar decides the fade: the full 9 px when there is space for it, 2 px when there is not
  // (a crisp edge below the bar avoids a gradient bleeding through it)
  const room = cap - barB;
  const fade = barB <= 0 ? MG_BAND_FADE : (room >= 4 ? Math.min(MG_BAND_FADE, room) : 2);
  const b = Math.min(cap, Math.max(Math.round(low + MG_BAND_PAD), barB + fade));
  return b > 4 ? [[0, 0, innerWidth, b, fade]] : [];
}
/** the band's lowest edge: what the keep-out checks read */
function mgTopBandY() { const r = mgTopBandRects(); return r.length ? Math.max(...r.map(a => a[3])) : 0; }
function mgBlit(dst, g, R, dpr, back, keep) {   // a rendered layer onto its screen canvas (crisp), the veil, the keep-out
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, dst.width, dst.height);
  mgDraw(g, R, dpr, back);
  if (back) { const rects = mgTopBandRects(); if (rects.length) mgTopBand(g, R, dpr, rects); }
  const dim = mgDim();
  if (dim > 0) { g.globalAlpha = dim; g.fillStyle = "#000"; g.fillRect(0, 0, dst.width, dst.height); g.globalAlpha = 1; }
  if (keep) g.clearRect(Math.floor(keep[0] * dpr), 0, Math.ceil((keep[1] - keep[0]) * dpr), dst.height);   // the lane column: never under a front layer
}
/** paint the band: mgFill's own blurred, dimmed copy masked to those boxes, each with a soft bottom edge so it
 *  reads as a strip the panels sit on and not as a cut. The mask is built first and the fill drawn through it
 *  (source-in) on an offscreen the size of the screen canvas, which keeps mgFill's own cache key stable. */
function mgTopBand(g, R, D, rects) {
  const cv = g.canvas, o = mgEnsureOff("bandCv", cv.width, cv.height), og = o._g;
  og.setTransform(1, 0, 0, 1, 0, 0);
  og.globalCompositeOperation = "source-over";
  og.clearRect(0, 0, o.width, o.height);
  for (const [x, y, r, b, fd] of rects) {
    const X = x * D, W = (r - x) * D, fade = Math.max(1, Math.min(fd || MG_BAND_FADE, (b - y) / 2)) * D, B = b * D;
    og.fillStyle = "#fff";
    og.fillRect(X, y * D, W, Math.max(0, B - fade - y * D));
    const gr = og.createLinearGradient(0, B - fade, 0, B);
    gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    og.fillStyle = gr; og.fillRect(X, B - fade, W, fade);
  }
  og.globalCompositeOperation = "source-in";
  og.imageSmoothingEnabled = false;
  mgFill(og, R, D);
  og.globalCompositeOperation = "source-over";
  g.drawImage(o, 0, 0);
}
function mgDim() { return Math.max(0, Math.min(0.92, 1 - (bg.dim || 0.7) / 0.7 * 0.8)); }   // the backdrop brightness slider (0.7 = a 20 % veil)
function mgEnsureCv() {
  if (MG.cv) return;
  const stg = $("stage");
  const mk = id => { const c = document.createElement("canvas"); c.id = id; c.setAttribute("aria-hidden", "true"); return c; };
  MG.cv = mk("mugenCv"); MG.g = MG.cv.getContext("2d");
  stg.insertBefore(MG.cv, $("milkCv"));            // the back: above the video / skin still, under MilkDrop / scene / viz
  MG.fcv = mk("mugenFront"); MG.fg = MG.fcv.getContext("2d");
  stg.insertBefore(MG.fcv, $("themeFx"));          // the front: over the scene + viz, under #cv (lanes, receptors, notes)
}
function mgCamFrame(t, tim, st) {
  if (MG.force) { MG.cam.x = MG.force[0]; MG.cam.y = MG.force[1]; return; }
  if (MG.brawler && MG.brawler.active) return;
  if (mgRM()) { MG.cam.x = 0; MG.cam.y = MG.camY || 0; return; }
  const A0 = Math.max(0, Math.min(24, -st.bounds[0], st.bounds[1]));
  const A = A0 * ({ off: 0, low: 0.4, normal: 1, high: 1.8 }[MG.sway] ?? 1);
  if (tim && audio.playing && typeof tim.beatAtTime === "function") { const b = tim.beatAtTime(t); if (Number.isFinite(b)) MG.phase = b * 2 * Math.PI / 16; }
  MG.cam.x = A * Math.sin(MG.phase); MG.cam.y = MG.camY || 0;
}
function mgSongPick() {   // random per song: seeded by title + artist, so a song keeps its stage
  if (MG.pick !== "random") return MG.pick;
  const s = app.song, key = ((s && s.title) || "") + "|" + ((s && s.artist) || "");
  if (key === MG.songKey && MG.songPick) return MG.songPick;
  MG.songKey = key;
  if (!MG.list.length) return null;
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
  MG.songPick = MG.list[(h >>> 0) % MG.list.length].id;
  return MG.songPick;
}
/** per frame from worldFrame (30): load / step / draw; ~30 fps */
function mugenFrame(t, tim, now) {
  if (!MG || !mgCan() || liteOn()) { if (MG && (MG.on || MG.onF)) mgShow(false, false); return; }   // phone lite (92): no stage, nothing loads
  if (mugenPicked() && MG.listed) {
    const want = mgSongPick();
    if (want && !MG.loading && (!MG.stage || MG.stage.id !== want)) mugenLoad(want);
  }
  const show = mugenShowing(), st = MG.stage, inScene = show && mugenFightReplace();
  mgShow(show && !inScene, show, inScene);
  if (!show) return;
  MG.acc += (now - (MG._last || now)); MG._last = now;
  if (MG.acc < 1000 / MG.fps && !MG.dirty) return;
  MG.acc = 0; MG.dirty = false;
  const t0 = performance.now();
  if (!MG.frozen) {   // stage time: 60 ticks a second
    const target = Math.floor((now - MG.t0) * 60 / 1000);
    let n = target - MG.tick;
    if (n > 600) { MG.tick = target - 600; n = 600; }   // a long gap (a hidden tab): skip ahead, simulate the last 10 s
    for (let i = 0; i < n; i++) mgStep(st);
  }
  mgCamFrame(t, tim, st);
  const sw = innerWidth, sh = innerHeight, dpr = Math.min(2, DPR || 1);
  const cw = Math.round(sw * dpr), ch = Math.round(sh * dpr);
  for (const c of [MG.cv, MG.fcv]) if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; }
  const R = mgRender(st, sw, sh, dpr);
  MG.lastR = R;
  if (!inScene) mgBlit(MG.cv, MG.g, R, dpr, true);
  mgBlit(MG.fcv, MG.fg, R, dpr, false, mugenFrontKeep());
  const ms = performance.now() - t0;
  MG.stats.frames++; MG.stats.ms.push(ms); if (MG.stats.ms.length > 600) MG.stats.ms.shift();
}
function mgShow(back, front, fight) {
  if ((back || front) && !MG.cv) mgEnsureCv();
  if (!MG.cv) return;
  if (back !== MG.on) { MG.on = back; MG.cv.classList.toggle("on", back); }
  if (front !== MG.onF) { MG.onF = front; MG.fcv.classList.toggle("on", front); }
  document.documentElement.classList.toggle("mugenOn", !!(back || front));   // the theme's own scenery (#themeFx) steps out
  document.documentElement.classList.toggle("mugenFight", !!fight);           // the stage inside sf / kof's scene: #sceneCv pixelated
  if (!!back !== !!MG._credOn) { MG._credOn = !!back; mugenStageCredit(); }   // R-0063: the readout line swaps with the skin's backdrop line
}
/* the bottom-left readout credits the imported stage like the skins' backdrop
 * line (30): "stage: <name> - by <author>" while a MUGEN stage is up; the
 * .def's own [Info] author, never guessed; no author -> just the name */
function mugenStageCredit() {
  const e = $("mStage"); if (!e) return;
  const st = MG && MG.stage;
  if (MG && MG.on && st && st.ok) {
    const info = st.info || {}, by = (info.author || "").trim();
    const t = "stage: " + (st.name || info.name || "") + (by ? " - by " + by : "");
    e.textContent = t; e.title = t;
  } else if (typeof skinStageCreditSync === "function") skinStageCreditSync();
}
/** a fighting theme's far stage, replaced (sf-far / kof-far wrap below): the back layers into the scene canvas */
function mgPaintInto(g, w, h) {
  const st = MG.stage;
  if (!st || !st.ok) return;
  const R = MG.lastR && MG.lastR.V && Math.abs(MG.lastR.V.vw * MG.lastR.V.s - w) < 2 && Math.abs(MG.lastR.V.vh * MG.lastR.V.s - h) < 2 ? MG.lastR : mgRender(st, w, h, 1);
  g.save();
  const D = g.canvas.width / w;   // the scene canvas's device px per CSS px: draw in device px, like the screen blit
  g.setTransform(1, 0, 0, 1, 0, 0);
  mgDraw(g, R, D, true);
  const dim = mgDim();
  if (dim > 0) { g.globalAlpha = dim; g.fillStyle = "#000"; g.fillRect(0, 0, g.canvas.width, g.canvas.height); }
  g.restore();
  MG.fightOn = true; MG.fightFrames = (MG.fightFrames || 0) + 1;
}
if (typeof RETRO_SCENE === "object" && RETRO_SCENE) {
  for (const k of ["sf-far", "kof-far"]) {
    const orig = RETRO_SCENE[k];
    if (typeof orig !== "function") continue;
    RETRO_SCENE[k] = function (g, L, w, h, el) {
      if (mugenFightReplace()) { if (typeof cv2Real !== "function" || cv2Real(g)) mgPaintInto(g, w, h); return; }
      return orig.apply(this, arguments);
    };
  }
}

/* ---- the list + setup UI ---- */
async function mugenList() {
  try {
    const r = await fetch("/api/mugen", { cache: "no-store" });
    if (!r.ok) throw new Error("HTTP " + r.status);
    const j = await r.json();
    MG.list = Array.isArray(j.stages) ? j.stages : [];
    MG.listed = true; MG.root = j.root || ""; MG.archives = Array.isArray(j.archives) ? j.archives : ["zip"];
  } catch (e) { MG.list = []; MG.listed = true; MG.err = e.message; }
  mgSyncUi();
  return MG.list;
}
function mgSyncUi() {
  const sel = $("mugenSel");
  if (!sel) return;
  let html = '<option value="off">off</option><option value="random">random per song</option>';
  const by = new Map();
  for (const s of MG.list) { if (!by.has(s.folder)) by.set(s.folder, []); by.get(s.folder).push(s); }
  for (const [f, arr] of by) html += `<optgroup label="${mgEsc(f)}">` + arr.map(s => `<option value="${mgEsc(s.id)}">${mgEsc(s.name)}</option>`).join("") + "</optgroup>";
  sel.innerHTML = html;
  sel.value = [...sel.options].some(o => o.value === MG.pick) ? MG.pick : "off";
  const fs = $("mugenFight"); if (fs) fs.value = MG.fight;
  const sw = $("mugenSway"); if (sw) sw.value = ["off", "low", "normal", "high"].includes(MG.sway) ? MG.sway : "normal";
  for (const id of ["mugenThemeArt", "modMugenThemeArt"]) { const e = $(id); if (e) e.value = mods.mugenThemeArt === false ? "off" : "on"; }
  const n = $("mugenCount"); if (n) n.textContent = MG.list.length ? `${MG.list.length} stage${MG.list.length > 1 ? "s" : ""} imported` : "none imported yet";
  const z = $("mugenZip"); if (z) z.accept = (MG.archives || ["zip"]).map(a => "." + a).join(",") + ",application/zip";
  const zb = $("mugenZipBtn"); if (zb) zb.textContent = "import " + (MG.archives || ["zip"]).map(a => "." + a).join(" / ") + "…";
}
/** 25 applyGuestMode calls this once the index says whether MUGEN stages exist here */
function mugenSync() {
  if (mgCan() && !MG.listed) mugenList();
  if (!mgCan()) mgShow(false, false);
}
/** why a picked stage is not on screen, as a sentence for the Backdrop panel, or "" when it is showing. D
 *  2026-10-31: "a pick made mid-session can look dead until the next song" - these are the ways a stage can be
 *  picked and invisible, and every one of them used to be silent. */
function mgWhyHidden() {
  if (!mgCan()) return "";
  if (!MG.list.length) return MG.listed ? "none imported yet" : "";
  if (!mugenPicked()) return "";
  if (typeof bgActive === "function" && bgActive()) return "a background video is playing: it wins until the video ends";
  if (bg.mode === "milkdrop" || (bg.mode === "songmilk" && typeof bgWantedUrl === "function" && !bgWantedUrl()))
    return "MilkDrop is the background right now: set background to off and the stage shows";
  if (mgFightTheme() && MG.fight === "keep") return `${curPalette} keeps its own stage: set "in fighting themes" to replace`;
  if (MG.pick === "random" && !(app && app.chart)) return "a stage per song: it shows when a song starts";
  return "";
}
/** the Backdrop page opened, or an import finished: re-read the list so stages that appeared since this page
 *  loaded show up without a reload (D 2026-10-31), keeping the current pick. Debounced; says what changed. */
async function mugenRefresh(force) {
  if (!mgCan()) { mgSyncUi(); return; }
  const now = performance.now();
  if (!force && MG._listAt && now - MG._listAt < 1500) { mgSyncUi(); return; }
  MG._listAt = now;
  const had = new Set(MG.list.map(s => s.id));
  await mugenList();
  const added = MG.list.filter(s => !had.has(s.id)).length;
  if (added > 0) mgStatus(`${added} new stage${added > 1 ? "s" : ""} since this page loaded`);
  else if (!MG.loading && !MG.stage) { const why = mgWhyHidden(); if (why) mgStatus(why); }
}
function mugenSetPick(v) {
  MG.pick = v || "off"; MG.songPick = null; MG.songKey = null; MG.frozen = false;
  mgSavePref();
  if (MG.pick === "off") { MG.seq++; mgFree(MG.stage); MG.stage = null; MG.loading = null; mgStatus(""); mgShowWarnings(null); }
  if (typeof sceneSync === "function") sceneSync();
  // say something: every reason a pick stays invisible was silent before, and so was the wait for the next frame
  if (MG.pick !== "off") {
    const why = mgWhyHidden(), want = mgSongPick();
    if (why) mgStatus(why);
    else if (!MG.stage || MG.stage.id !== want) mgStatus("loading...");   // the frame loop picks it up and reports
  }
}
async function mugenLoadId(id) { mugenSetPick(id); const want = mgSongPick(); return want ? mugenLoad(want) : null; }
/* ---- import: a .zip / .rar / .7z as is, a folder zipped here (stored, CRC-32) - one server path ---- */
const MG_CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function mgCrc(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = MG_CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
async function mgZipFiles(files) {   // [{name (relative path), file}] -> a stored zip Blob (the files' own blobs: never all in memory)
  const enc = new TextEncoder(), parts = [], cen = [];
  let off = 0, total = 0;
  for (const { name, file } of files) {
    total += file.size;
    if (total > MUGEN_LIMITS.stageBytes) throw new Error(`the folder is over the ${MG_MB(MUGEN_LIMITS.stageBytes)} stage cap`);
    const nm = enc.encode(name), size = file.size, crc = mgCrc(new Uint8Array(await file.arrayBuffer()));
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
    lh.setUint32(14, crc, true); lh.setUint32(18, size, true); lh.setUint32(22, size, true); lh.setUint16(26, nm.length, true);
    parts.push(lh.buffer, nm, file);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true);
    ch.setUint32(16, crc, true); ch.setUint32(20, size, true); ch.setUint32(24, size, true); ch.setUint16(28, nm.length, true);
    ch.setUint32(38, 0o100644 << 16, true); ch.setUint32(42, off, true);
    cen.push(ch.buffer, nm);
    off += 30 + nm.length + size;
  }
  let clen = 0; for (const c of cen) clen += c.byteLength;
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, clen, true); end.setUint32(16, off, true);
  return new Blob([...parts, ...cen, end.buffer], { type: "application/zip" });
}
/** the import result: what was written, the stages it holds, and EVERY rejected entry, one per line with its reason */
function mgImportHtml(j) {
  const rej = j.rejected || [], found = j.found || [];
  let head;
  if (!j.stage) head = `not imported: ${mgEsc(j.error || "failed")}`;
  else if (j.already) head = `<b>${mgEsc(j.stage)}</b> is already imported (the same files): nothing new written`;
  else head = `imported <b>${mgEsc(j.stage)}</b>: ${(j.written || []).length} file${(j.written || []).length === 1 ? "" : "s"} written`;
  if (j.stage) head += `, ${found.length} stage${found.length === 1 ? "" : "s"} in it${found.length ? " (" + found.map(f => mgEsc(f.split("/").slice(1).join("/"))).join(", ") + ")" : ""}`;
  head += rej.length ? `; ${rej.length} rejected:` : "; nothing rejected";
  const rows = rej.map(x => `<tr><td class="mgP">${mgEsc(x.path)}</td><td class="mgR">${mgEsc(x.reason)}</td></tr>`).join("");
  return `<div class="mgHead">${head}</div>` + (rej.length ? `<div class="mgRejBox"><table class="mgRej"><tbody>${rows}</tbody></table></div>` : "");
}
async function mugenImportBlob(blob, name) {
  const out = $("mugenOut");
  if (out) { out.hidden = false; out.textContent = "importing " + name + "..."; }
  let j = null, code = 0;
  try {
    const zip = /\.zip$/i.test(name) || blob.type === "application/zip";
    const r = await fetch("/api/mugen/import?name=" + encodeURIComponent(name), { method: "POST", headers: { "Content-Type": zip ? "application/zip" : "application/octet-stream" }, body: blob });
    code = r.status;
    try { j = await r.json(); } catch (e) {}
  } catch (e) { j = { error: e.message }; }
  j = j || { error: "HTTP " + code };
  MG.lastImport = Object.assign({ code }, j);
  if (out) out.innerHTML = mgImportHtml(j);
  if (j.stage) {
    if (Array.isArray(j.stages)) { MG.list = j.stages; MG.listed = true; mgSyncUi(); }
    const first = MG.list.find(s => s.folder === j.stage);
    if (first) { mugenSetPick(first.id); mgSyncUi(); }
  }
  return MG.lastImport;
}
function mgWireUi() {
  const sel = $("mugenSel");
  if (!sel || sel._mg) return;
  sel._mg = true;
  sel.addEventListener("change", () => mugenSetPick(sel.value));
  const fs = $("mugenFight");
  if (fs) fs.addEventListener("change", () => { MG.fight = fs.value === "keep" ? "keep" : "replace"; mgSavePref(); if (typeof sceneSync === "function") sceneSync(); });
  const sw = $("mugenSway");
  if (sw) sw.addEventListener("change", () => { MG.sway = ["off", "low", "normal", "high"].includes(sw.value) ? sw.value : "normal"; mgSavePref(); });
  const themeArt = value => { mods.mugenThemeArt = value !== "off"; modsSave(); for (const id of ["mugenThemeArt", "modMugenThemeArt"]) { const e = $(id); if (e) e.value = mods.mugenThemeArt ? "on" : "off"; } if (typeof sceneSync === "function") sceneSync(); };
  for (const id of ["mugenThemeArt", "modMugenThemeArt"]) { const e = $(id); if (e) e.addEventListener("change", () => themeArt(e.value)); }
  const z = $("mugenZip");
  if (z) z.addEventListener("change", async () => { const f = z.files && z.files[0]; z.value = ""; if (f) await mugenImportBlob(f, f.name); });
  const d = $("mugenDir");
  if (d) d.addEventListener("change", async () => {
    const files = [...(d.files || [])].map(f => ({ name: f.webkitRelativePath || f.name, file: f }));
    d.value = "";
    if (!files.length) return;
    const top = files[0].name.split("/")[0] || "stage";
    try { await mugenImportBlob(await mgZipFiles(files), top); }
    catch (e) { const out = $("mugenOut"); if (out) { out.hidden = false; out.textContent = "not imported: " + e.message; } }
  });
}
(() => {   // styles: the two canvases (viewport-fixed like every backdrop layer) + owner-only rows + the import result
  const css = document.createElement("style");
  css.textContent = `#mugenCv, #mugenFront { position: fixed; inset: 0; width: 100vw; height: 100vh; z-index: -1; pointer-events: none; opacity: 0; transition: opacity 400ms ease; image-rendering: pixelated; }
  html.mugenFight #sceneCv { image-rendering: pixelated; }
  #mugenCv.on, #mugenFront.on { opacity: 1; }
  html.mugenOn #themeFx { display: none !important; }
  body:not(.canMugen) .mugenOnly { display: none !important; }
  #mugenOut, #mugenWarn { grid-column: 1 / -1; width: 100%; box-sizing: border-box; font-size: 12px; line-height: 1.45; margin-top: 4px; }
  #mugenWarn { max-height: 180px; overflow: auto; word-break: break-word; }
  #mugenOut .mgHead { margin-bottom: 4px; }
  #mugenOut .mgRejBox { max-height: 60vh; overflow: auto; border: 1px solid rgb(from var(--text, #fff) r g b / 0.15); }
  #mugenOut table.mgRej { border-collapse: collapse; width: 100%; font-size: 12px; }
  #mugenOut table.mgRej td { white-space: nowrap; padding: 2px 8px; vertical-align: top; border-bottom: 1px solid rgb(from var(--text, #fff) r g b / 0.08); }
  #mugenOut table.mgRej td.mgP { font-family: ui-monospace, Consolas, monospace; }
  #mugenOut table.mgRej td.mgR { color: var(--dim); width: 100%; }`;
  document.head.appendChild(css);
})();
/* ---- test hooks ---- */
function mugenState() {
  const st = MG.stage;
  return { pick: MG.pick, fight: MG.fight, listed: MG.listed, list: MG.list.map(s => s.id), loading: MG.loading, showing: mugenShowing(), fightReplace: mugenFightReplace(),
    on: MG.on, onF: MG.onF, tick: MG.tick, cam: [MG.cam.x, MG.cam.y], drawn: MG.drawn || null, fightFrames: MG.fightFrames || 0,
    view: MG.lastR ? { s: MG.lastR.V.s, sw: MG.lastR.V.sw, sh: MG.lastR.V.sh, left: MG.lastR.V.left, top: MG.lastR.V.top, vw: MG.lastR.V.vw, vh: MG.lastR.V.vh, floor: MG.lastR.V.floor, q: MG.lastR.q, need: MG.lastR.V.need, fill: MG.lastR.V.fill, cover: MG.lastR.V.cover.s, artTop: MG.lastR.V.artTop, artBot: MG.lastR.V.artBot, artScreenTop: MG.lastR.V.artScreenTop, artScreenBot: MG.lastR.V.artScreenBot, artScreenMidY: MG.lastR.V.artScreenMidY, artScreenCenterX: MG.lastR.V.artScreenCenterX, zoff: MG.lastR.V.zoff, frame: MG.lastR.V.frame, voff: MG.lastR.V.voff } : null,
    blit: MG.blit ? { n: MG.blit.n, smooth: MG.blit.smooth, kinds: Object.assign({}, MG.blit.kinds), last: MG.blit.last.slice() } : null,
    stage: st ? { id: st.id, name: st.name, ok: st.ok, ver: st.ver, W: st.W, H: st.H, zoff: st.zoff, sprites: st.sprites.size, warnings: st.warnings.slice(), ms: st.ms, spr: st.spr,
      lazy: st.lazy, deferred: !!st.deferred, mem: Object.assign({}, st.mem),
      elems: st.elems.map(e => ({ label: e.b.label, type: e.b.type, layer: e.b.layerno, visible: e.visible, enabled: e.enabled, x: e.x, y: e.y, fi: e.fi, missing: e.missing })) } : null,
    stats: { frames: MG.stats.frames, p95: (() => { const a = MG.stats.ms.slice().sort((x, y) => x - y); return a.length ? a[Math.floor(a.length * 0.95)] : 0; })() } };
}
/** the stage's elements in def order as the player sees them (test hook / the layer-table dumps): what each one is,
 *  whether its sprite is decoded, and where the last paint put it (view px at the stage's scale, or null) */
function mugenLayerTable() {
  const st = MG.stage;
  if (!st || !st.D) return null;
  return st.elems.map((e, i) => {
    const b = e.b, act = e.actNo != null ? st.D.actions.get(e.actNo) : null, f = act && act.frames.length ? act.frames[Math.min(e.fi, act.frames.length - 1)] : null;
    const key = f ? f.g + "," + f.n : b.spriteno.join(","), s = st.sprites.get(key);
    return { i, label: b.label, type: b.type, layerno: b.layerno, sprite: key, action: e.actNo, frames: act ? act.frames.length : 0, fi: e.fi, trans: b.trans, mask: b.mask,
      tile: b.tile.slice(), delta: b.delta.slice(), start: b.start.slice(), visible: e.visible, enabled: e.enabled, missing: e.missing, vel: [e.vx, e.vy], pos: [e.x, e.y],
      held: e.held || 0, blank: e.blank || 0,
      hidden: !!(MG.layerVis && MG.layerVis.get(i) === false),
      frozen: !!(MG.layerFreeze && MG.layerFreeze.get(i)),
      solo: MG.soloIdx === i,
      size: s ? [s.w, s.h] : null, decoded: !!(s && (s.d.idx || s.d.rgba || Object.keys(s.d.cv).length)), rect: e.rect ? e.rect.map((v, j) => j < 4 ? Math.round(v * (st.k || 1) * 10) / 10 : v) : null };
  });
}
function mugenCam(x, y) { MG.force = x == null ? null : [+x || 0, +y || 0]; if (MG.force) { MG.cam.x = MG.force[0]; MG.cam.y = MG.force[1]; } MG.dirty = true; return MG.force; }
/** render (a subset of) the stage now at sw x sh: {back, front, V} (o.only = element labels; o.w / o.h; o.want = the
 *  floor's screen y, default the live rule) at the stage's own px */
function mugenProbe(o) {
  const st = MG.stage;
  if (!st || !st.ok) return null;
  o = o || {};
  const sw = o.w || innerWidth, sh = o.h || innerHeight, V = mgView(st, sw, sh, o.want !== undefined ? o.want : mgWant(sw, sh));
  const ow = Math.ceil(V.vw) + 2, oh = Math.ceil(V.vh) + 2, V2 = Object.assign({}, V, { left: Math.floor(V.left), top: Math.floor(V.top), q: 1 });
  const mk = () => { const c = document.createElement("canvas"); c.width = ow; c.height = oh; const g = c.getContext("2d"); g.imageSmoothingEnabled = false; return c; };
  const back = mk(), front = mk();
  MG.draws = 0; MG.area = 0;   // a probe is a frame of its own (mgDrawOk budget)
  mgPaintLayer(st, back.getContext("2d"), 0, V2, o);
  MG.area = 0;   // per layer, as mgRender
  mgPaintBlendFront(st, back, V2, o);
  mgPaintLayer(st, front.getContext("2d"), 1, V2, Object.assign({}, o, { noBlend: true }));
  return { back, front, V: V2 };
}
/** the real screen path at w x h (CSS) and dpr into a fresh canvas: the back layer as #mugenCv shows it (the
 *  letterbox included): {cv, V} */
function mugenBlitProbe(o) {
  const st = MG.stage;
  if (!st || !st.ok) return null;
  o = o || {};
  const sw = o.w || innerWidth, sh = o.h || innerHeight, dpr = o.dpr || 1;
  const R = mgRender(st, sw, sh, dpr), cv = document.createElement("canvas");
  cv.width = Math.round(sw * dpr); cv.height = Math.round(sh * dpr);
  mgDraw(cv.getContext("2d"), R, dpr, true);
  MG.lastR = null; MG.dirty = true;   // the live canvases re-render next frame
  return { cv, V: R.V };
}
async function mugenSpritePixels(g, n) {
  const st = MG.stage, s = st && st.sprites.get(g + "," + n);
  if (!s || !(await mgDecode(st, s))) return null;
  const id = mugenSpriteImage(s, true);
  return { w: s.w, h: s.h, ax: s.ax, ay: s.ay, data: Array.from(id.data) };
}

/* ---- data-only characters (SFF/AIR/DEF cast grounded on the active stage) ---- */
function mgCharResolveActions(actions, sprites) {
  const allIds = [...actions.keys()].filter(id => {
    const a = actions.get(id);
    return a && Array.isArray(a.frames) && a.frames.length > 0;
  }).sort((a, b) => a - b);
  const clsn1Ids = allIds.filter(id => {
    const a = actions.get(id);
    return a && Array.isArray(a.frames) && a.frames.some(fr => fr && Array.isArray(fr.clsn1) && fr.clsn1.length > 0);
  });
  const pick = (cands, fb) => {
    for (const c of cands) if (allIds.includes(c)) return c;
    return fb != null ? fb : (allIds.length ? allIds[0] : null);
  };
  const idle = pick([0, 1, 20], allIds[0] ?? null);
  let refH = 100;
  if (sprites && idle != null) {
    const iAct = actions.get(idle);
    if (iAct && Array.isArray(iAct.frames)) {
      let bestH = 0;
      for (const fr of iAct.frames.slice(0, 6)) {
        if (!fr || fr.g < 0) continue;
        const sp = sprites.get(fr.g + "," + fr.n);
        if (sp && sp.h > bestH) bestH = sp.h;
      }
      if (bestH >= 24) refH = bestH;
    }
  }
  const crouch = pick([11, 10, 12], idle);
  const crouchIn = (allIds.includes(10) && crouch !== 10) ? 10 : null;
  const crouchOut = (allIds.includes(12) && idle !== 12) ? 12 : null;
  const turn = allIds.includes(5) ? 5 : null;
  const walkF = pick([20, 100], idle);
  const walkB = pick([21, 20, 105], walkF);
  const runF = pick([100, 20], walkF);
  const runB = pick([105, 21], walkB);
  const walk = walkF;
  const jump = pick([41, 40, 42, 43], idle);
  const jumpStart = (allIds.includes(40) && jump !== 40) ? 40 : null;
  const jumpLand = allIds.includes(47) ? 47 : null;
  const guard = pick([130, 120, 131, 132], crouch);
  const parry = pick([700, 701, 702, 130, 120], guard);
  const intro = pick([190, 191, 195, 181, 180], idle);
  const taunt = pick([195, 190, 191, 180], idle);
  const win = pick([180, 181, 182, 195, 190], idle);
  const standingClsn = clsn1Ids.filter(id => id >= 195 && id < 400);
  const airClsn = clsn1Ids.filter(id => id >= 600 && id < 700);
  const crouchClsn = clsn1Ids.filter(id => id >= 400 && id < 500);
  const projCands = clsn1Ids.filter(id => {
    if (id < 1000 || id > 4500) return false;
    const act = actions.get(id);
    if (!act || !Array.isArray(act.frames)) return false;
    const nb = act.frames.filter(fr => fr && fr.g >= 0);
    if (nb.length < 4) return false;
    let maxH = 0, firstW = 0, c1Count = 0, maxC1Bot = -1e9, c2Count = 0;
    for (const fr of act.frames) {
      if (Array.isArray(fr.clsn2)) c2Count += fr.clsn2.length;
      if (Array.isArray(fr.clsn1)) {
        for (const b of fr.clsn1) {
          c1Count++;
          maxC1Bot = Math.max(maxC1Bot, b[1], b[3]);
        }
      }
      if (sprites && fr.g >= 0) {
        const sp = sprites.get(fr.g + "," + fr.n);
        if (sp) {
          if (!firstW) firstW = sp.w;
          if (sp.h > maxH) maxH = sp.h;
        }
      }
    }
    if (!c1Count) return false;
    if (sprites && maxH > 0) {
      const compactSprite = maxH < refH * 0.66 && (firstW || maxH) < refH * 1.8;
      return compactSprite && (c2Count === 0 || maxC1Bot <= -16);
    }
    return c2Count === 0;
  });
  const projSet = new Set(projCands);
  const projAct = projCands.length ? projCands[0] : null;
  const hyperProjAct = projCands.find(id => id !== projAct) ?? projAct;
  const specClsn = clsn1Ids.filter(id => id >= 1000 && id < 4000 && !projSet.has(id));
  const pickHit = (cands, fb) => {
    for (const c of cands) if (clsn1Ids.includes(c)) return c;
    return pick(cands, fb);
  };
  const light = pick([200, 201, 230, 231, 205, 206, ...standingClsn], clsn1Ids[0] ?? idle);
  const heavy = pick([210, 211, 240, 241, 220, 221, 250, 251, ...standingClsn.filter(id => id !== light)], clsn1Ids.find(id => id !== light && !projSet.has(id)) ?? light);
  const crouchAtk = pick([400, 401, 410, 411, 430, 431, 440, 441, ...crouchClsn], light);
  const sweep = pick([450, 451, 440, 441, 420, 421, 410, 411, 430, 431, ...crouchClsn.filter(id => id !== crouchAtk)], crouchAtk);
  const airAtk = pick([600, 601, 610, 611, 630, 631, 640, 641, ...airClsn], heavy);
  const special = pickHit([1000, 1001, 1010, 1050, ...specClsn, 3000, 3001], clsn1Ids.find(id => id >= 1000 && !projSet.has(id)) ?? heavy);
  const dp = pickHit([1100, 1101, 1050, 2230, 1020, 1010, 1151, ...specClsn.filter(id => id !== special)], special);
  const rush = pickHit([1200, 1201, 1300, 1301, 1020, 1010, ...specClsn.filter(id => id !== special && id !== dp)], special);
  const hyper = pickHit([3000, 3001, 3050, 3100, ...specClsn.filter(id => id >= 3000)], special);
  const throwAtk = pick([800, 801, 810, 811, 210, 211, 220, 221], heavy);
  const attack = light;
  const hit = pick([5000, 5001, 5010, 5020, 5030], idle);
  const fall = pick([5050, 5030, 5070, 5100, 5110], hit);
  const ko = pick([5050, 5110, 5070, 5030], hit);
  const wakeup = pick([5120, 5121, 5122], null);
  return {
    sem: { idle, crouch, crouchIn, crouchOut, turn, walk, walkF, walkB, runF, runB, jump, jumpStart, jumpLand, guard, parry, intro, taunt, win, light, heavy, crouchAtk, sweep, airAtk, special, dp, rush, hyper, throwAtk, projAct, hyperProjAct, attack, hit, fall, ko, wakeup },
    actionIds: allIds
  };
}
function mgCharFree(ch) {
  if (!ch) return;
  if (ch.sprites) for (const s of ch.sprites.values()) mgCharRelease(ch, s.d);
  ch.lastRect = null;
  ch._portCache = null;
  ch._lastDraw = null;
}
function mgCharRelease(ch, d) {
  if (!d) return;
  for (const c of Object.values(d.cv || {})) if (c && c.close) c.close();
  d.idx = null; d.rgba = null; d.cv = {};
  if (d.counted) {
    d.counted = false;
    ch.mem.live = Math.max(0, ch.mem.live - d.px);
    ch.mem.freed++;
  }
}
function mgCharFreeLru(ch, need) {
  const now = performance.now(), all = [];
  for (const s of ch.sprites.values()) if (s.d.counted && now - s.d.used > 250 && !all.includes(s.d)) all.push(s.d);
  all.sort((a, b) => a.used - b.used);
  for (const d of all) { if (need <= 0) break; need -= d.px; mgCharRelease(ch, d); }
}
function mgCharDecodeSync(ch, s) {
  const d = s && s.d;
  if (!d) return false;
  if (d.idx || d.rgba) return true;
  if (d.bad) return false;
  const S = d.src;
  if (!S || (S.k === "v2" && S.fmt >= 10)) return false;
  if (d.px > MUGEN_LIMITS.charPixels) { d.bad = true; return false; }
  if (ch.mem.live + d.px > MUGEN_LIMITS.charPixels) mgCharFreeLru(ch, ch.mem.live + d.px - MUGEN_LIMITS.charPixels);
  if (ch.mem.live + d.px > MUGEN_LIMITS.charPixels) return false;
  const key = s.g + "," + s.n, w = s.w, h = s.h;
  try {
    if (S.k === "pcx") {
      const px = new Uint8Array(w * h), pc = S.pc, len = pc.length;
      const got = S.enc === 1 ? mugenPcxRle(pc.subarray(128, len - S.palBytes), px, w, h, S.bpl) : (px.set(pc.subarray(128, 128 + Math.min(w * h, len - 128 - S.palBytes))), w * h);
      if (got < w * h && ch.warnings.length < 200) ch.warnings.push(`char sprite ${key}: PCX short (${got}/${w * h})`);
      d.idx = px;
    } else if (S.k === "v2") {
      const body = S.body, px = new Uint8Array(w * h);
      if (S.fmt === 0) px.set(body.subarray(0, Math.min(w * h, body.length)));
      else if (S.fmt >= 2 && S.fmt <= 4) (S.fmt === 2 ? mugenRle8 : S.fmt === 3 ? mugenRle5 : mugenLz5)(body.subarray(4), px);
      d.idx = px;
    }
    if (!d.counted) { d.counted = true; ch.mem.live += d.px; ch.mem.decoded++; ch.mem.peak = Math.max(ch.mem.peak, ch.mem.live); }
    return true;
  } catch (e) {
    d.bad = true; return false;
  }
}
async function mgCharDecode(ch, s) {
  const d = s && s.d;
  if (!d) return false;
  if (d.idx || d.rgba) return true;
  if (d.bad) return false;
  if (mgCharDecodeSync(ch, s)) return true;
  if (d.px > MUGEN_LIMITS.charPixels) { d.bad = true; return false; }
  if (ch.mem.live + d.px > MUGEN_LIMITS.charPixels) mgCharFreeLru(ch, ch.mem.live + d.px - MUGEN_LIMITS.charPixels);
  if (ch.mem.live + d.px > MUGEN_LIMITS.charPixels) return false;
  const ok = await mugenSpriteDecode(s, ch.warnings);
  if (ok && !d.counted) { d.counted = true; ch.mem.live += d.px; ch.mem.decoded++; ch.mem.peak = Math.max(ch.mem.peak, ch.mem.live); }
  return ok;
}
function mgCharQueue(ch, s, palIdx) {
  if (!s || s.d.bad || s.d.queued) return;
  s.d.queued = true;
  Promise.resolve().then(async () => {
    s.d.queued = false;
    if (!MG.chars.includes(ch)) return;
    if (await mgCharDecode(ch, s)) {
      mgCharSpriteCv(ch, s, palIdx, performance.now());
      MG.dirty = true;
    }
  }).catch(() => { s.d.queued = false; });
}
function mgCharPaletteFor(ch, s, palIdx) {
  if (!ch || !s || !ch.palettes || !ch.palettes.length) return null;
  const idx = Math.max(0, Math.min(ch.palettes.length - 1, palIdx | 0));
  if (ch.ver === 1) return ch.isExternalPal && s.sharedPal ? ch.palettes[idx].rgba : null;
  if (ch.ver === 2 && idx > 0 && (s.palGroup === 1 || s.palIdx == null || s.palIdx === 0) && !(s.g === 9000 && s.n === 1)) return ch.palettes[idx].rgba;
  return null;
}
function mgCharSpriteCv(ch, s, palIdx, now) {
  const d = s && s.d;
  if (!d || d.bad) return null;
  d.used = now;
  const palOverride = mgCharPaletteFor(ch, s, palIdx);
  const key = "c" + (palOverride ? Math.max(0, palIdx | 0) : "base");
  if (d.cv[key]) return d.cv[key];
  if (!d.idx && !d.rgba) {
    if (!mgCharDecodeSync(ch, s)) { mgCharQueue(ch, s, palIdx); return null; }
  }
  const c = document.createElement("canvas");
  c.width = s.w; c.height = s.h;
  c.getContext("2d").putImageData(mugenSpriteImage(s, true, palOverride), 0, 0);
  d.cv[key] = c;
  ch.mem.canvases++;
  return c;
}
async function mgReadBlobBytes(item, cap, budget) {
  if (!item) return null;
  let b;
  if (item instanceof Uint8Array) b = item;
  else if (typeof item.arrayBuffer === "function") {
    if (Number.isFinite(item.size) && item.size > cap) throw new Error("file over " + MG_MB(cap) + " cap");
    b = new Uint8Array(await item.arrayBuffer());
  } else return null;
  if (b.length > cap) throw new Error("file over " + MG_MB(cap) + " cap");
  if (budget.bytes + b.length > MUGEN_LIMITS.charBytes) throw new Error("character over " + MG_MB(MUGEN_LIMITS.charBytes) + " cap");
  budget.bytes += b.length;
  return b;
}
function mgCharResolveModeAct(ch, mode) {
  if (!ch) return 0;
  if (mode === "idle") return ch.sem.idle ?? 0;
  if (mode === "taunt") return ch.sem.taunt ?? ch.sem.idle ?? 0;
  if (mode === "win") return ch.sem.win ?? ch.sem.idle ?? 0;
  if (mode === "attack") return ch.sem.attack ?? ch.sem.idle ?? 0;
  if (typeof mode === "string" && mode.startsWith("action:")) {
    const n = parseInt(mode.slice(7), 10);
    if (Number.isFinite(n) && ch.actions.has(n)) return n;
  }
  return ch.sem.idle ?? 0;
}
function mgCharSetAction(ch, actNo, oneShot) {
  if (!ch || !ch.actions.size) return;
  const target = ch.actions.has(actNo) ? actNo : (ch.sem.idle ?? ch.actionIds[0]);
  if (target == null) return;
  ch.actNo = target;
  ch.fi = 0;
  ch.ft = 0;
  ch.holdTicks = 0;
  ch.oneShot = !!oneShot;
  const actQ = ch.actions.get(target);
  if (actQ && Array.isArray(actQ.frames)) {
    let queued = 0;
    for (let k = 0; k < actQ.frames.length && queued < 8; k++) {
      const fq = actQ.frames[k];
      if (!fq || fq.g < 0) continue;
      const sq = ch.sprites.get(fq.g + "," + fq.n);
      if (sq && sq.d && !sq.d.idx && !sq.d.rgba && !sq.d.bad && !sq.d.queued) {
        mgCharQueue(ch, sq, ch.palIdx);
        queued++;
      }
    }
  }
  MG.dirty = true;
}
function mgCharApplyConfig(ch, cfg) {
  if (!ch || !cfg || typeof cfg !== "object") return;
  if ("enabled" in cfg) ch.enabled = !!cfg.enabled;
  if ("x" in cfg && Number.isFinite(+cfg.x)) ch.x = Math.max(-180, Math.min(180, Math.round(+cfg.x)));
  if ("flip" in cfg) ch.flip = !!cfg.flip;
  if ("scale" in cfg && Number.isFinite(+cfg.scale)) ch.scale = Math.max(0.4, Math.min(2.5, Math.round(+cfg.scale * 20) / 20));
  if ("palIdx" in cfg && Number.isFinite(+cfg.palIdx)) {
    const maxP = Math.max(0, (ch.palettes ? ch.palettes.length : 1) - 1);
    ch.palIdx = Math.max(0, Math.min(maxP, Math.round(+cfg.palIdx)));
  }
  if ("mode" in cfg && typeof cfg.mode === "string") {
    const m = cfg.mode;
    const valid = m === "auto" || m === "idle" || m === "taunt" || m === "win" || m === "attack" || (/^action:-?\d+$/.test(m) && ch.actions.has(parseInt(m.slice(7), 10)));
    ch.mode = valid ? m : "auto";
    mgCharSetAction(ch, mgCharResolveModeAct(ch, ch.mode), false);
  }
  MG.dirty = true;
}
async function mugenLoadChar(slotIdx, spec) {
  const slot = slotIdx === 1 ? 1 : slotIdx === 0 ? 0 : -1;
  if (slot < 0 || !spec || typeof spec !== "object") return null;
  const seq = ++MG.charSeq[slot];
  const W = [], warn = s => { if (W.length < 200) W.push(s); };
  const budget = { deadline: performance.now() + MUGEN_LIMITS.budgetMs, pixels: 0, bytes: 0 };
  const fileMap = new Map();
  const addFile = (rawRel, blob) => {
    const rel = mgSafeRel(rawRel, W, "char file");
    if (rel && blob) fileMap.set(rel.toLowerCase(), { rel, blob });
  };
  if (spec.files instanceof Map) { for (const [k, v] of spec.files) addFile(k, v); }
  else if (Array.isArray(spec.files)) { for (const f of spec.files) if (f && f.rel) addFile(f.rel, f.blob || f.bytes); }
  const findFile = cands => {
    for (const c of cands) {
      if (!c) continue;
      const k = String(c).replace(/\\/g, "/").toLowerCase();
      if (fileMap.has(k)) return fileMap.get(k);
    }
    return null;
  };
  let defEntry = spec.def ? findFile([spec.def]) : null;
  if (!defEntry) {
    for (const v of fileMap.values()) if (/\.def$/i.test(v.rel)) { defEntry = v; break; }
  }
  const ch = {
    slot, id: String(spec.id || ""), name: String(spec.name || spec.id || "Fighter"), author: "", ver: 0,
    ok: false, localcoord: [320, 240], sprites: new Map(), palettes: [], isExternalPal: false,
    sounds: new Map(), soundKeys: [], hasHitboxes: false, _portCache: null,
    cns: null, cnsMoves: new Map(), cmd: null, quotes: [], introStoryboard: null, endingStoryboard: null,
    actions: new Map(), sem: { idle: 0, taunt: 0, win: 0, attack: 0, walk: 0 }, actionIds: [],
    ignoredScripts: [], warnings: W, mem: { live: 0, peak: 0, decoded: 0, freed: 0, canvases: 0 },
    enabled: true, x: slot === 0 ? -64 : 64, y: 0, flip: slot === 1, scale: 1, mode: "auto", palIdx: 0,
    actNo: 0, fi: 0, ft: 0, oneShot: false, holdTicks: 0, lastRect: null
  };
  try {
    if (!defEntry) throw new Error("char: no .def file found");
    const defBytes = await mgReadBlobBytes(defEntry.blob, MUGEN_LIMITS.defBytes, budget);
    const defStr = new TextDecoder("latin1").decode(defBytes);
    const C = mugenParseCharDef(defStr, W);
    ch.name = String(spec.name || C.info.displayname || C.info.name || ch.name);
    ch.author = C.info.author || "";
    ch.localcoord = C.info.localcoord || [320, 240];
    ch.introStoryboard = C.arcade?.introStoryboard || null;
    ch.endingStoryboard = C.arcade?.endingStoryboard || null;
    ch.ignoredScripts = C.ignoredScripts.slice();
    for (const [k, v] of C.actions) ch.actions.set(k, v);
    const dir = defEntry.rel.includes("/") ? defEntry.rel.slice(0, defEntry.rel.lastIndexOf("/") + 1) : "";
    if (C.files.sprite) {
      const sprEntry = findFile(mgSprCands(dir, C.files.sprite));
      if (!sprEntry) warn(`char: sprite "${C.files.sprite}" not in bundle`);
      else {
        const sprBytes = await mgReadBlobBytes(sprEntry.blob, MUGEN_LIMITS.charFileBytes, budget);
        budget.deadline = performance.now() + MUGEN_LIMITS.budgetMs;
        const sff = await mugenDecodeSff(sprBytes, W, budget);
        ch.sprites = sff.sprites; ch.ver = sff.ver; ch.palettes = sff.palettes || [];
        if (ch.ver === 2 && ch.palettes.length) {
          const g1 = ch.palettes.filter(p => p && p.g === 1);
          if (g1.length) {
            const order = Array.isArray(C.info.palDefaults) ? C.info.palDefaults : [1];
            g1.sort((a, b) => {
              const ia = order.indexOf(a.n), ib = order.indexOf(b.n);
              if (ia >= 0 && ib >= 0) return ia - ib;
              if (ia >= 0) return -1;
              if (ib >= 0) return 1;
              return a.n - b.n;
            });
            ch.palettes = g1.slice(0, MUGEN_LIMITS.charMaxPalettes);
          } else {
            ch.palettes = ch.palettes.slice(0, MUGEN_LIMITS.charMaxPalettes);
          }
        }
      }
    }
    const animName = C.files.anim || defEntry.rel.replace(/\.def$/i, ".air");
    let airEntry = findFile(mgSprCands(dir, animName));
    if (!airEntry && !C.files.anim) {
      for (const v of fileMap.values()) if (/\.air$/i.test(v.rel)) { airEntry = v; break; }
    }
    if (airEntry) {
      const airBytes = await mgReadBlobBytes(airEntry.blob, MUGEN_LIMITS.defBytes, budget);
      const A = mugenParseDef(new TextDecoder("latin1").decode(airBytes), W);
      for (const [k, v] of A.actions) if (!ch.actions.has(k)) ch.actions.set(k, v);
    } else if (C.files.anim) {
      warn(`char: anim "${C.files.anim}" not in bundle`);
    }
    if (C.files.sound) {
      let sndEntry = findFile(mgSprCands(dir, C.files.sound));
      if (!sndEntry) {
        const sndBase = C.files.sound.split("/").pop().toLowerCase();
        for (const v of fileMap.values()) {
          if (/\.snd$/i.test(v.rel) && v.rel.split("/").pop().toLowerCase() === sndBase) { sndEntry = v; break; }
        }
      }
      if (!sndEntry) warn(`char: sound "${C.files.sound}" not in bundle`);
      else {
        try {
          const sndBytes = await mgReadBlobBytes(sndEntry.blob, MUGEN_LIMITS.sndFileBytes, budget);
          const snd = mugenDecodeSnd(sndBytes, W);
          ch.sounds = snd.sounds; ch.soundKeys = snd.keys;
        } catch (se) {
          warn(`char: sound "${C.files.sound}": ${se && se.message || se}`);
        }
      }
    }
    const findAuxText = (relPath, extRe) => {
      if (relPath) {
        const hit = findFile(mgSprCands(dir, relPath));
        if (hit) return hit;
        const base = relPath.split("/").pop().toLowerCase();
        for (const v of fileMap.values()) {
          if (v.rel.split("/").pop().toLowerCase() === base) return v;
        }
      }
      for (const v of fileMap.values()) if (extRe.test(v.rel)) return v;
      return null;
    };
    const cnsTexts = [];
    if (typeof spec.cnsText === "string" && spec.cnsText) {
      ch.cns = mugenParseCharCns(spec.cnsText, W);
      cnsTexts.push(spec.cnsText);
      if (Array.isArray(spec.stTexts)) for (const t of spec.stTexts) if (typeof t === "string" && t) cnsTexts.push(t);
    } else {
      const cnsEntry = findAuxText(C.files.cns, /\.cns$/i) || findAuxText("", /cns[^/]*\.txt$/i);
      const seenAux = new Set();
      if (cnsEntry) {
        seenAux.add(cnsEntry.rel.toLowerCase());
        try {
          const cnsBytes = await mgReadBlobBytes(cnsEntry.blob, MUGEN_LIMITS.defBytes, budget);
          const cnsStr = new TextDecoder("latin1").decode(cnsBytes);
          ch.cns = mugenParseCharCns(cnsStr, W);
          cnsTexts.push(cnsStr);
        } catch (ce) { warn("char cns: " + (ce && ce.message || ce)); }
      }
      const extraSts = Array.isArray(C.files.stFiles) ? C.files.stFiles.slice(0, 6) : [];
      for (const stRel of extraSts) {
        const stEnt = findAuxText(stRel, /$^/);
        if (!stEnt || seenAux.has(stEnt.rel.toLowerCase())) continue;
        seenAux.add(stEnt.rel.toLowerCase());
        try {
          const stBytes = await mgReadBlobBytes(stEnt.blob, MUGEN_LIMITS.defBytes, budget);
          cnsTexts.push(new TextDecoder("latin1").decode(stBytes));
        } catch (ste) { warn("char st: " + (ste && ste.message || ste)); }
      }
      if (!extraSts.length) {
        for (const ent of fileMap.values()) {
          if (cnsTexts.length >= 4) break;
          if (!seenAux.has(ent.rel.toLowerCase()) && /(?:\.(?:st|cns)|cns[^/]*\.txt)$/i.test(ent.rel) && !/common|old_iwakick|master/i.test(ent.rel)) {
            seenAux.add(ent.rel.toLowerCase());
            try {
              const sb = await mgReadBlobBytes(ent.blob, MUGEN_LIMITS.defBytes, budget);
              cnsTexts.push(new TextDecoder("latin1").decode(sb));
            } catch {}
          }
        }
      }
    }
    if (cnsTexts.length) ch.cnsMoves = mugenParseCharMoves(cnsTexts, ch.localcoord[0], W);
    const quoteInputs = [];
    if (typeof spec.cnsText === "string" && spec.cnsText) quoteInputs.push(spec.cnsText);
    for (const qt of cnsTexts) if (!quoteInputs.includes(qt)) quoteInputs.push(qt);
    quoteInputs.push(defStr);
    ch.quotes = mugenParseCharQuotes(quoteInputs);
    if (typeof spec.cmdText === "string" && spec.cmdText) {
      ch.cmd = mugenParseCharCmd(spec.cmdText, W);
    } else {
      const cmdEntry = findAuxText(C.files.cmd, /\.cmd$/i) || findAuxText("", /cmd[^/]*\.txt$/i);
      if (cmdEntry) {
        try {
          const cmdBytes = await mgReadBlobBytes(cmdEntry.blob, MUGEN_LIMITS.defBytes, budget);
          ch.cmd = mugenParseCharCmd(new TextDecoder("latin1").decode(cmdBytes), W);
        } catch (me) { warn("char cmd: " + (me && me.message || me)); }
      }
    }
    const actPals = [];
    for (const p of C.files.pals) {
      const pEntry = findFile(mgSprCands(dir, p.rel));
      if (!pEntry) continue;
      const pb = await mgReadBlobBytes(pEntry.blob, 4096, budget);
      const pal = mugenDecodeAct(pb, W);
      if (pal) actPals.push({ g: 1, n: p.slot, rgba: pal });
    }
    if (actPals.length && ch.ver === 1) {
      ch.palettes = actPals.slice(0, MUGEN_LIMITS.charMaxPalettes);
      ch.isExternalPal = true;
    } else if (!ch.palettes.length && actPals.length) {
      ch.palettes = actPals.slice(0, MUGEN_LIMITS.charMaxPalettes);
      ch.isExternalPal = true;
    }
    if (ch.actions.size === 0 && ch.sprites.size > 0) {
      const firstSp = ch.sprites.get("0,0") || ch.sprites.values().next().value;
      ch.actions.set(0, { frames: [{ g: firstSp.g, n: firstSp.n, x: 0, y: 0, t: 10, fh: false, fv: false, trans: null, alpha: [256, 256], clsn1: [], clsn2: [] }], loop: 0 });
      warn("char: no [Begin Action], synthesized idle frame");
    }
    for (const act of ch.actions.values()) {
      for (const fr of act.frames) {
        if ((fr.clsn1 && fr.clsn1.length) || (fr.clsn2 && fr.clsn2.length)) { ch.hasHitboxes = true; break; }
      }
      if (ch.hasHitboxes) break;
    }
    const res = mgCharResolveActions(ch.actions, ch.sprites);
    ch.sem = res.sem; ch.actionIds = res.actionIds;
    mgCharApplyConfig(ch, spec.config);
    if (seq !== MG.charSeq[slot]) { mgCharFree(ch); return null; }
    ch.ok = ch.sprites.size > 0 && ch.actionIds.length > 0;
    if (ch.ok) {
      const eagerSprites = [];
      const seenSp = new Set();
      for (const pk of ["9000,0", "9000,1"]) {
        const ps = ch.sprites.get(pk);
        if (ps && !ps.d.bad && !seenSp.has(ps)) { seenSp.add(ps); eagerSprites.push(ps); }
      }
      const eagerActs = new Set([
        ch.sem.idle, ch.sem.light, ch.sem.heavy, ch.sem.guard, ch.sem.parry,
        ch.sem.crouch, ch.sem.crouchAtk, ch.sem.sweep, ch.sem.jump, ch.sem.airAtk,
        ch.sem.special, ch.sem.dp, ch.sem.rush, ch.sem.hyper, ch.sem.throwAtk,
        ch.sem.hit, ch.sem.fall, ch.sem.ko, ch.sem.wakeup, ch.sem.intro,
        ch.sem.taunt, ch.sem.win, ch.sem.walkF, ch.sem.walkB,
        ch.sem.projAct, ch.sem.hyperProjAct, ch.actNo
      ].filter(a => a != null));
      for (const aNo of eagerActs) {
        const act = ch.actions.get(aNo);
        if (!act) continue;
        for (const f of act.frames.slice(0, 6)) {
          if (f.g < 0) continue;
          const s = ch.sprites.get(f.g + "," + f.n);
          if (s && !s.d.bad && !seenSp.has(s)) { seenSp.add(s); eagerSprites.push(s); }
        }
      }
      let pxSum = 0;
      const until = performance.now() + MUGEN_LIMITS.firstPaintMs;
      for (const s of eagerSprites) {
        if (!s.d.idx && !s.d.rgba) {
          if (pxSum + s.d.px > MUGEN_LIMITS.charEagerPixels || performance.now() > until) continue;
          pxSum += s.d.px;
          if (!(await mgCharDecode(ch, s))) continue;
          if (seq !== MG.charSeq[slot]) { mgCharFree(ch); return null; }
        }
        mgCharSpriteCv(ch, s, ch.palIdx, performance.now());
      }
      if (ch.palIdx >= ch.palettes.length) ch.palIdx = 0;
    } else warn("char: nothing drawable");
  } catch (e) {
    warn("char: " + (e && e.message || e));
  }
  if (seq !== MG.charSeq[slot]) { mgCharFree(ch); return null; }
  if (MG.chars[slot]) mgCharFree(MG.chars[slot]);
  MG.chars[slot] = ch;
  MG.dirty = true;
  return ch;
}
function mgStepChar(ch) {
  if (!ch || !ch.ok || !ch.enabled) return;
  const act = ch.actions.get(ch.actNo) || ch.actions.get(ch.sem.idle);
  if (!act || !act.frames.length) return;
  const f = act.frames[Math.min(ch.fi, act.frames.length - 1)];
  if (f.t === -1) {
    if (ch.oneShot && ch.mode === "auto" && ++ch.holdTicks >= 45) {
      mgCharSetAction(ch, ch.sem.idle, false);
    }
    return;
  }
  if (++ch.ft >= Math.max(1, f.t)) {
    ch.ft = 0;
    ch.fi++;
    if (ch.fi >= act.frames.length) {
      if (ch.oneShot && ch.mode === "auto") mgCharSetAction(ch, ch.sem.idle, false);
      else ch.fi = act.loop < act.frames.length ? act.loop : 0;
    }
  }
}
function mgStepChars() {
  for (let i = 0; i < 2; i++) if (MG.chars[i]) mgStepChar(MG.chars[i]);
}
function mgCharBeatUpdate(now, audioCtx) {
  const bRaw = Number(audioCtx && audioCtx.bass);
  const bass = Number.isFinite(bRaw) ? Math.max(0, Math.min(1.5, bRaw)) : 0;
  const playing = !!(audioCtx && audioCtx.playing);
  const bpm = Number(audioCtx && audioCtx.bpm) || 0;
  if (MG.brawler && MG.brawler.active) return;
  if (mgRM()) { MG.beat.avg = MG.beat.avg * 0.85 + bass * 0.15; return; }
  const dt = now - (MG.beat.lastAt || 0);
  const bassHit = bass >= 0.42 && bass > MG.beat.avg * 1.25 && dt >= 320;
  const bpmHit = playing && bpm >= 55 && bpm <= 240 && dt >= (60000 / bpm) * 0.95;
  MG.beat.avg = MG.beat.avg * 0.85 + bass * 0.15;
  if (!bassHit && !bpmHit) return;
  MG.beat.count = (MG.beat.count || 0) + 1;
  MG.beat.lastAt = now;
  const cycle = ["attack", "taunt", "win"];
  for (let i = 0; i < 2; i++) {
    const ch = MG.chars[i];
    if (!ch || !ch.ok || !ch.enabled || ch.mode !== "auto") continue;
    if (ch.oneShot || ch.actNo !== ch.sem.idle) continue;
    const hitSlot = i === 0 ? (MG.beat.count % 4 === 1 || bass >= 0.72) : (MG.beat.count % 4 === 3 || bass >= 0.78);
    if (!hitSlot) continue;
    const role = cycle[(MG.beat.count + i) % cycle.length];
    const actNo = ch.sem[role];
    if (actNo != null && actNo !== ch.sem.idle) {
      mgCharSetAction(ch, actNo, true);
      if (role === "attack" || bass >= 0.72) {
        mgSpawnSpark(bass >= 0.8 ? "heavy" : (role === "taunt" ? "dust" : "hit"), { slot: i });
      }
    }
  }
}
function mgDrawHitboxes(g, f, axPx, ayPx, dir, pxScaleX, pxScaleY) {
  if (!g || !f) return;
  const c2 = Array.isArray(f.clsn2) ? f.clsn2 : [];
  const c1 = Array.isArray(f.clsn1) ? f.clsn1 : [];
  if (!c2.length && !c1.length) return;
  const sy = Number.isFinite(pxScaleY) ? pxScaleY : pxScaleX;
  g.save();
  g.imageSmoothingEnabled = false;
  g.lineWidth = 1;
  const drawList = (boxes, fillCol, strokeCol) => {
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (!b || b.length < 4) continue;
      const xA = axPx + dir * b[0] * pxScaleX, xB = axPx + dir * b[2] * pxScaleX;
      const yA = ayPx + b[1] * sy, yB = ayPx + b[3] * sy;
      const rx = Math.round(Math.min(xA, xB));
      const ry = Math.round(Math.min(yA, yB));
      const rw = Math.max(1, Math.round(Math.max(xA, xB)) - rx);
      const rh = Math.max(1, Math.round(Math.max(yA, yB)) - ry);
      g.fillStyle = fillCol;
      if (typeof g.fillRect === "function") g.fillRect(rx, ry, rw, rh);
      g.strokeStyle = strokeCol;
      if (typeof g.strokeRect === "function") g.strokeRect(rx + 0.5, ry + 0.5, rw, rh);
    }
  };
  drawList(c2, "rgba(56,182,255,0.22)", "#38b6ff");
  drawList(c1, "rgba(255,59,92,0.28)", "#ff3b5c");
  g.restore();
}
function mgDrawChars(g, R, D, now, audioCtx) {
  const st = MG.stage;
  if (!st || !st.ok || !R || !R.V) return;
  const k = st.k || 1, V = R.V;
  const floorCssY = V.floor - MG.cam.y * k * V.s;
  const centerCssX = (st.W / 2 - MG.cam.x * k - V.left) * V.s;
  const stageXScale = st.W / 320;
  const B = MG.brawler && MG.brawler.active ? MG.brawler : null;
  if (B && B.rhythmBonus && audioCtx && audioCtx.playing && typeof g.fillRect === "function") {
    const bp = Math.max(200, B.beatPeriodMs || 500);
    const tNow = Number.isFinite(now) ? now : 0;
    const phMs = ((tNow - (B.lastBeatMs || 0)) % bp + bp) % bp;
    const beatDist = Math.min(phMs, bp - phMs);
    const hot = beatDist <= 85;
    const fy = Math.round(floorCssY * D);
    const cw = (g.canvas && g.canvas.width) || Math.round((V.sw || 1280) * D);
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = hot ? 0.55 : 0.22;
    g.fillStyle = hot ? "#5ef2ff" : "#38bdf8";
    g.fillRect(0, fy, cw, Math.max(1, Math.round((hot ? 2.5 : 1.5) * D)));
    g.restore();
  }
  const order = [0, 1];
  if (B) {
    const f0 = B.f[0], f1 = B.f[1];
    const p0Atk = B.superFlash > 0 ? (B.superSlot === 0) : (f0 && f0.state === "attack" && (!f1 || f1.state !== "attack"));
    if (p0Atk) { order[0] = 1; order[1] = 0; }
  }
  const rm = mgRM();
  for (const i of order) {
    const ch = MG.chars[i];
    if (!ch || !ch.ok || !ch.enabled) { if (ch) ch.lastRect = null; continue; }
    const fi = B && B.f ? B.f[i] : null;
    const lcX = (ch.localcoord && ch.localcoord[0]) || 320;
    const charUnit = 320 / lcX;
    const cnsSx = (ch.cns && ch.cns.ok && Number.isFinite(ch.cns.size.xscale)) ? ch.cns.size.xscale : 1;
    const cnsSy = (ch.cns && ch.cns.ok && Number.isFinite(ch.cns.size.yscale)) ? ch.cns.size.yscale : 1;
    const cssScaleX = V.s * stageXScale * charUnit * ch.scale * cnsSx;
    const cssScaleY = V.s * stageXScale * charUnit * ch.scale * cnsSy;
    const arenaCss = V.s * stageXScale;
    const pxScale = cssScaleX * D;
    const vibCss = (B && B.hitstop > 0 && fi && fi.hitVib > 0 && !rm) ? ((B.tick % 2 ? 1 : -1) * fi.hitVib) : 0;
    if (B && fi && Array.isArray(fi.ghosts) && fi.ghosts.length) {
      const alphas = [0.14, 0.22, 0.30, 0.38, 0.44];
      for (let gi = 0; gi < fi.ghosts.length; gi++) {
        const gh = fi.ghosts[gi];
        const gAct = ch.actions.get(gh.actNo) || ch.actions.get(ch.sem.idle);
        const gf = gAct && gAct.frames && gAct.frames.length ? gAct.frames[Math.min(gh.fi, gAct.frames.length - 1)] : null;
        if (!gf || gf.g < 0) continue;
        const gs = ch.sprites.get(gf.g + "," + gf.n);
        if (!gs) continue;
        const gcv = mgCharSpriteCv(ch, gs, ch.palIdx, now);
        if (!gcv) continue;
        const gDir = gh.flip ? -1 : 1;
        const gFlipH = gh.flip !== !!gf.fh;
        const gFootX = centerCssX + gh.x * arenaCss;
        const gAx = gFootX + gDir * gf.x * cssScaleX;
        const gAy = floorCssY + gh.y * arenaCss + gf.y * cssScaleY;
        const gDx = Math.round((gAx - (gFlipH ? (gs.w - gs.ax) : gs.ax) * cssScaleX) * D);
        const gDy = Math.round((gAy - (gf.fv ? (gs.h - gs.ay) : gs.ay) * cssScaleY) * D);
        const gDw = Math.max(1, Math.round(gs.w * cssScaleX * D)), gDh = Math.max(1, Math.round(gs.h * cssScaleY * D));
        g.save();
        g.imageSmoothingEnabled = false;
        g.globalAlpha = alphas[Math.min(alphas.length - 1, gi)] * (1 - (gh.age || 0) * 0.08);
        g.translate(gDx + (gFlipH ? gDw : 0), gDy + (gf.fv ? gDh : 0));
        g.scale(gFlipH ? -1 : 1, gf.fv ? -1 : 1);
        g.drawImage(gcv, 0, 0, gDw, gDh);
        mgLogBlit(g, pxScale, "char-ghost");
        g.restore();
      }
    }
    const act = ch.actions.get(ch.actNo) || ch.actions.get(ch.sem.idle);
    if (!act || !act.frames.length) { ch.lastRect = null; continue; }
    const f = act.frames[Math.min(ch.fi, act.frames.length - 1)];
    const footCssX = centerCssX + ch.x * arenaCss + vibCss, footCssY = floorCssY;
    if (f.g < 0) {
      ch.lastRect = { footX: footCssX, footY: footCssY, x: footCssX, y: footCssY, w: 0, h: 0, action: ch.actNo, fi: ch.fi, sprite: f.g + "," + f.n, blank: true };
      continue;
    }
    const s = ch.sprites.get(f.g + "," + f.n);
    if (!s) { ch.lastRect = null; continue; }
    let cv = mgCharSpriteCv(ch, s, ch.palIdx, now);
    let drawS = s, drawFh = !!f.fh, drawFv = !!f.fv, drawFx = f.x || 0, drawFy = f.y || 0;
    if (cv) {
      ch._lastDraw = { cv, s, fh: drawFh, fv: drawFv, fx: drawFx, fy: drawFy };
    } else {
      let fb = (ch._lastDraw && ch._lastDraw.cv) ? ch._lastDraw : null;
      if (!fb) {
        const ia = ch.actions.get(ch.sem.idle);
        if (ia && Array.isArray(ia.frames)) {
          for (const ifr of ia.frames) {
            if (!ifr || ifr.g < 0) continue;
            const isp = ch.sprites.get(ifr.g + "," + ifr.n);
            const icv = isp ? mgCharSpriteCv(ch, isp, ch.palIdx, now) : null;
            if (icv) { fb = { cv: icv, s: isp, fh: !!ifr.fh, fv: !!ifr.fv, fx: ifr.x || 0, fy: ifr.y || 0 }; break; }
          }
        }
      }
      if (!fb) { ch.lastRect = null; continue; }
      cv = fb.cv; drawS = fb.s; drawFh = fb.fh; drawFv = fb.fv; drawFx = fb.fx; drawFy = fb.fy;
    }
    const wCss = drawS.w * cssScaleX, hCss = drawS.h * cssScaleY;
    const dir = ch.flip ? -1 : 1;
    const finalFlipH = ch.flip !== drawFh;
    const liftY = Number.isFinite(ch.y) ? ch.y : 0;
    const axCss = footCssX + dir * drawFx * cssScaleX;
    const ayCss = footCssY + liftY * arenaCss + drawFy * cssScaleY;
    const leftCss = axCss - (finalFlipH ? (drawS.w - drawS.ax) : drawS.ax) * cssScaleX;
    const topCss = ayCss - (drawFv ? (drawS.h - drawS.ay) : drawS.ay) * cssScaleY;
    const footPxX = Math.round(footCssX * D), footPxY = Math.round(footCssY * D);
    const dx = Math.round(leftCss * D), dy = Math.round(topCss * D);
    const dw = Math.max(1, Math.round(wCss * D)), dh = Math.max(1, Math.round(hCss * D));
    g.save();
    g.imageSmoothingEnabled = false;
    const shAir = Math.max(0.45, Math.min(1, 1 + liftY / 220));
    const baseShW = Math.min(drawS.w * charUnit * cnsSx, 64);
    const shRx = Math.max(8, baseShW * 0.42 * arenaCss * ch.scale * D * shAir), shRy = Math.max(2, 4 * arenaCss * ch.scale * D * shAir);
    if (typeof g.ellipse === "function") {
      g.fillStyle = "rgba(0,0,0,0.34)";
      g.beginPath();
      g.ellipse(footPxX, footPxY, shRx, shRy, 0, 0, Math.PI * 2);
      g.fill();
    } else {
      g.fillStyle = "rgba(0,0,0,0.34)";
      g.fillRect(Math.round(footPxX - shRx), Math.round(footPxY - shRy), Math.round(shRx * 2), Math.round(shRy * 2));
    }
    if (B && fi && fi.superMeter >= 500 && fi.state !== "ko" && !rm) {
      const aPhase = Math.sin((now || 0) * 0.012 + i * 2) * 0.5 + 0.5;
      const arW = Math.max(12, Math.round(shRx * (1.28 + aPhase * 0.16)));
      const arH = Math.max(3, Math.round(shRy * (1.35 + aPhase * 0.16)));
      g.strokeStyle = i === 0 ? "#5ef2ff" : "#ff4fd8";
      g.lineWidth = Math.max(1.5, Math.round(2 * D));
      g.globalAlpha = 0.5 + aPhase * 0.38;
      if (typeof g.ellipse === "function") {
        g.beginPath();
        g.ellipse(footPxX, footPxY, arW, arH, 0, 0, Math.PI * 2);
        g.stroke();
      } else if (typeof g.strokeRect === "function") {
        g.strokeRect(Math.round(footPxX - arW) + 0.5, Math.round(footPxY - arH) + 0.5, arW * 2, arH * 2);
      }
      g.globalAlpha = 1;
    }
    g.globalCompositeOperation = (f.trans && MG_OPS[f.trans]) || "source-over";
    let ga = 1;
    if (f.trans === "add" || f.trans === "add1" || f.trans === "addalpha") ga = (f.alpha ? f.alpha[0] : 256) / 256;
    if (f.trans === "addalpha" && f.alpha && f.alpha[0] + f.alpha[1] === 256) g.globalCompositeOperation = "source-over";
    g.globalAlpha = Math.max(0, Math.min(1, ga * (mods.reduceFlash && /add/.test(f.trans || "") ? 0.6 : 1)));
    g.translate(dx + (finalFlipH ? dw : 0), dy + (drawFv ? dh : 0));
    g.scale(finalFlipH ? -1 : 1, drawFv ? -1 : 1);
    g.drawImage(cv, 0, 0, dw, dh);
    if (fi && fi.hitFlash > 0 && !mods.reduceFlash) {
      g.globalCompositeOperation = "lighter";
      g.globalAlpha = Math.min(0.65, fi.hitFlash * 0.11);
      g.drawImage(cv, 0, 0, dw, dh);
    }
    g.restore();
    mgLogBlit(g, pxScale, "char");
    if (MG.guides && MG.guides.hitboxes) mgDrawHitboxes(g, f, axCss * D, ayCss * D, dir, pxScale, cssScaleY * D);
    ch.lastRect = { footX: footCssX, footY: footCssY, x: leftCss, y: topCss, w: wCss, h: hCss, action: ch.actNo, fi: ch.fi, sprite: f.g + "," + f.n };
  }
}

function mgCharRefHeight(ch) {
  if (!ch) return 72;
  if (Number.isFinite(ch._refH) && ch._refH >= 16) return ch._refH;
  const idleAct = ch.actions.get(ch.sem.idle) || ch.actions.get(0);
  if (idleAct && Array.isArray(idleAct.frames)) {
    for (const fr of idleAct.frames) {
      if (!fr || fr.g < 0) continue;
      const sp = ch.sprites.get(fr.g + "," + fr.n);
      if (sp && sp.h >= 16) {
        ch._refH = sp.h;
        return sp.h;
      }
    }
  }
  const curAct = ch.actions.get(ch.actNo);
  const curFr = curAct && curAct.frames && curAct.frames[0];
  const curSp = curFr && curFr.g >= 0 ? ch.sprites.get(curFr.g + "," + curFr.n) : null;
  const h = (curSp && curSp.h >= 16) ? curSp.h : 72;
  ch._refH = h;
  return h;
}

function mugenStepCharsStandalone(now, audioCtx) {
  const t = Number.isFinite(now) ? now : (typeof performance !== "undefined" ? performance.now() : Date.now());
  if (!MG.charLastMs || t < MG.charLastMs) MG.charLastMs = t - 17;
  const n = Math.min(4, Math.floor((t - MG.charLastMs) / 16.667));
  if (n > 0) {
    for (let i = 0; i < n; i++) mgStepChars();
    MG.charLastMs = t;
  }
  mgCharBeatUpdate(t, audioCtx || {});
  return MG.chars.some(c => c && c.ok && c.enabled);
}

function mugenDrawCharOn(slotIdx, g, footX, footY, targetH, opts) {
  const slot = slotIdx === 1 ? 1 : slotIdx === 0 ? 0 : -1;
  const ch = slot >= 0 ? MG.chars[slot] : null;
  if (!ch || !ch.ok || !ch.enabled || !g) return null;
  const act = ch.actions.get(ch.actNo) || ch.actions.get(ch.sem.idle);
  if (!act || !act.frames || !act.frames.length) return null;
  const f = act.frames[Math.min(ch.fi, act.frames.length - 1)];
  if (!f) return null;
  if (f.g < 0) return { ok: true, blank: true, slot, name: ch.name, actNo: ch.actNo };
  const s = ch.sprites.get(f.g + "," + f.n);
  if (!s) return null;
  const o = opts && typeof opts === "object" ? opts : {};
  const nowMs = Number.isFinite(o.now) ? o.now : (typeof performance !== "undefined" ? performance.now() : Date.now());
  const cv = mgCharSpriteCv(ch, s, ch.palIdx, nowMs);
  if (!cv) return null;
  const refH = mgCharRefHeight(ch);
  const scaleMul = Number.isFinite(+o.scaleMul) && +o.scaleMul > 0 ? +o.scaleMul : 1;
  const sc = Math.max(0.25, Math.min(8, (Number(targetH) || 96) / refH)) * scaleMul;
  const flip = typeof o.flip === "boolean" ? o.flip : !!ch.flip;
  const dir = flip ? -1 : 1;
  const finalFlipH = flip !== !!f.fh;
  const ax = footX + dir * f.x * sc;
  const ay = footY + f.y * sc;
  const dx = Math.round(ax - (finalFlipH ? (s.w - s.ax) : s.ax) * sc);
  const dy = Math.round(ay - (f.fv ? (s.h - s.ay) : s.ay) * sc);
  const dw = Math.max(1, Math.round(s.w * sc));
  const dh = Math.max(1, Math.round(s.h * sc));
  g.save();
  g.imageSmoothingEnabled = false;
  if (o.shadow !== false) {
    const shRx = Math.max(6, Math.min(s.w, 64) * 0.4 * sc);
    const shRy = Math.max(2, 3.6 * sc);
    g.fillStyle = "rgba(0,0,0,0.34)";
    if (typeof g.ellipse === "function") {
      g.beginPath();
      g.ellipse(Math.round(footX), Math.round(footY), shRx, shRy, 0, 0, Math.PI * 2);
      g.fill();
    } else if (typeof g.fillRect === "function") {
      g.fillRect(Math.round(footX - shRx), Math.round(footY - shRy), Math.round(shRx * 2), Math.round(shRy * 2));
    }
  }
  g.globalCompositeOperation = (f.trans && MG_OPS[f.trans]) || "source-over";
  let ga = Number.isFinite(+o.alpha) ? +o.alpha : 1;
  if (f.trans === "add" || f.trans === "add1" || f.trans === "addalpha") ga *= (f.alpha ? f.alpha[0] : 256) / 256;
  if (f.trans === "addalpha" && f.alpha && f.alpha[0] + f.alpha[1] === 256) g.globalCompositeOperation = "source-over";
  g.globalAlpha = Math.max(0, Math.min(1, ga * (mods.reduceFlash && /add/.test(f.trans || "") ? 0.6 : 1)));
  g.translate(dx + (finalFlipH ? dw : 0), dy + (f.fv ? dh : 0));
  g.scale(finalFlipH ? -1 : 1, f.fv ? -1 : 1);
  g.drawImage(cv, 0, 0, dw, dh);
  g.restore();
  if (MG.guides && MG.guides.hitboxes && o.hitboxes !== false) mgDrawHitboxes(g, f, ax, ay, dir, sc);
  return { ok: true, slot, name: ch.name, actNo: ch.actNo, x: dx, y: dy, w: dw, h: dh, footX, footY };
}

/* ---- sound, portraits, palette swatches, and screenpack/motif helpers ---- */
function mgCharSndList(slotIdx) {
  const slot = slotIdx === 1 ? 1 : slotIdx === 0 ? 0 : -1;
  const ch = slot >= 0 ? MG.chars[slot] : null;
  return ch && Array.isArray(ch.soundKeys) ? ch.soundKeys.slice() : [];
}
function mgCharSndWav(slotIdx, g, n) {
  const slot = slotIdx === 1 ? 1 : slotIdx === 0 ? 0 : -1;
  const ch = slot >= 0 ? MG.chars[slot] : null;
  if (!ch || !ch.sounds) return null;
  const key = (n === undefined && typeof g === "string") ? g : (Math.round(Number(g)) + "," + Math.round(Number(n)));
  return ch.sounds.get(key) || null;
}
function mgCharSndForRole(slotIdx, role) {
  const slot = slotIdx === 1 ? 1 : slotIdx === 0 ? 0 : -1;
  const ch = slot >= 0 ? MG.chars[slot] : null;
  if (!ch || !ch.sounds || !ch.sounds.size || !ch.soundKeys.length) return null;
  if (typeof role === "string" && ch.sounds.has(role)) return { key: role, wav: ch.sounds.get(role) };
  const roleGroups = {
    attack: [0, 1, 5, 20, 200],
    taunt: [195, 190, 180, 1, 0],
    win: [180, 181, 195, 1],
    intro: [190, 191, 195, 180, 1, 0],
    hit: [5000, 5, 11, 2, 0],
    guard: [6, 120, 130, 3, 0],
    parry: [700, 6, 3, 1, 0],
    jump: [40, 41, 1, 0],
    ko: [11, 5000, 5050, 2, 0]
  };
  const rName = String(role || "").toLowerCase();
  const groups = roleGroups[rName] || [];
  for (const grp of groups) {
    const matches = [];
    for (const k of ch.soundKeys) {
      if (parseInt(k.split(",")[0], 10) === grp) {
        const wav = ch.sounds.get(k);
        if (wav) matches.push({ key: k, wav });
      }
    }
    if (matches.length) {
      ch._sndPickIdx = ((ch._sndPickIdx || 0) + 1) >>> 0;
      return matches[ch._sndPickIdx % matches.length];
    }
  }
  const fb = ch.soundKeys[0];
  const wav = ch.sounds.get(fb);
  return wav ? { key: fb, wav } : null;
}
function mgCharSndForMove(slotIdx, actNo, moveKind, fallbackRole) {
  const slot = slotIdx === 1 ? 1 : slotIdx === 0 ? 0 : -1;
  const ch = slot >= 0 ? MG.chars[slot] : null;
  if (ch && ch.sounds && ch.sounds.size && ch.cnsMoves instanceof Map && ch.cnsMoves.size) {
    const k = String(moveKind || "");
    const fallbackIds = {
      light: [200, 201], crouchAtk: [400, 401], heavy: [210, 211, 225], sweep: [440, 451, 420],
      airAtk: [600, 601, 610], special: [1000, 1001], dp: [1100, 1101, 2230, 1050],
      rush: [1200, 1201, 1020], hyper: [3000, 3001, 3050, 4000], throw: [800, 801, 810],
      ko: [5150, 5050, 5000], hit: [5000, 5010], taunt: [195, 190], win: [180, 181]
    };
    let mv = actNo != null ? ch.cnsMoves.get(actNo) : null;
    if (!mv && ch.sem && k && k in ch.sem) mv = ch.cnsMoves.get(ch.sem[k]);
    if (!mv && fallbackIds[k]) {
      for (const sid of fallbackIds[k]) { if (ch.cnsMoves.has(sid)) { mv = ch.cnsMoves.get(sid); break; } }
    }
    if (mv && Array.isArray(mv.snds) && mv.snds.length) {
      const collect = onlyFx => {
        const out = [];
        for (const s of mv.snds) {
          if (!!s.isFightFx !== !!onlyFx) continue;
          const key = `${s.g},${s.n}`;
          const wav = ch.sounds.get(key);
          if (wav) out.push({ key, wav, isFightFx: !!onlyFx });
        }
        return out;
      };
      const hits = collect(false);
      const pool = hits.length ? hits : collect(true);
      if (pool.length) {
        ch._sndPickIdx = ((ch._sndPickIdx || 0) + 1) >>> 0;
        return pool[ch._sndPickIdx % pool.length];
      }
    }
  }
  return mgCharSndForRole(slotIdx, fallbackRole || moveKind || "attack");
}
function mgMotifSndForRole(role) {
  const md = MG.motifData;
  if (!md || !(md.sounds instanceof Map) || !md.sounds.size) return null;
  const r = String(role || "").toLowerCase();
  const defaults = {
    round1: "0,1", round2: "0,2", round3: "0,3", final: "0,10",
    fight: "1,0", ko: "2,0", dko: "2,1", to: "2,2",
    win: "2,3", perfect: "2,6", draw: "2,5",
    cursor: "100,0", confirm: "100,1", cancel: "100,2", select: "100,3"
  };
  if (md.roundSnds && r in md.roundSnds) {
    const k = String(md.roundSnds[r] || "");
    if (!k || k.startsWith("-")) return null;
    if (md.sounds.has(k)) return { key: k, wav: md.sounds.get(k) };
    if (/^round[1-9]$/.test(r) && md.roundSnds.default && !String(md.roundSnds.default).startsWith("-") && md.sounds.has(md.roundSnds.default)) {
      return { key: md.roundSnds.default, wav: md.sounds.get(md.roundSnds.default) };
    }
    return null;
  }
  if (/^round[1-9]$/.test(r)) {
    const dk = defaults[r];
    if (dk && md.sounds.has(dk)) return { key: dk, wav: md.sounds.get(dk) };
    const defK = md.roundSnds && md.roundSnds.default;
    if (defK && !String(defK).startsWith("-") && md.sounds.has(defK)) return { key: defK, wav: md.sounds.get(defK) };
    return null;
  }
  const key = defaults[r];
  if (key && md.sounds.has(key)) return { key, wav: md.sounds.get(key) };
  return null;
}
function mgPalCandidates(rgba) {
  if (!(rgba instanceof Uint8Array) || rgba.length < 1024) return [];
  const hex2 = v => Math.max(0, Math.min(255, v | 0)).toString(16).padStart(2, "0");
  const vibrant = [], fallback = [];
  for (let i = 1; i < 256; i++) {
    const q = i * 4, r = rgba[q], g = rgba[q + 1], b = rgba[q + 2], a = rgba[q + 3];
    if (a === 0) continue;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const sat = max - min, lum = (r * 299 + g * 587 + b * 114) / 1000;
    const hex = "#" + hex2(r) + hex2(g) + hex2(b);
    const item = { r, g, b, hex, sat, lum };
    if (max >= 25 && min <= 245 && sat >= 18) {
      item.score = sat * 2 + (max >= 60 ? 40 : 0) - Math.abs(lum - 140) * 0.2;
      vibrant.push(item);
    } else if (max >= 25 && min <= 245) {
      item.score = max * 0.5 - Math.abs(lum - 130) * 0.2;
      fallback.push(item);
    } else {
      item.score = max * 0.1;
      fallback.push(item);
    }
  }
  const list = vibrant.length ? vibrant : fallback;
  list.sort((a, b) => b.score - a.score);
  return list;
}
function mgCharPaletteSwatches(slotIdx) {
  const slot = slotIdx === 1 ? 1 : slotIdx === 0 ? 0 : -1;
  const ch = slot >= 0 ? MG.chars[slot] : null;
  if (!ch || !Array.isArray(ch.palettes) || !ch.palettes.length) return [];
  const out = [];
  for (const p of ch.palettes.slice(0, MUGEN_LIMITS.charMaxPalettes)) {
    const cands = p && p.rgba ? mgPalCandidates(p.rgba) : [];
    out.push(cands.length ? cands[0].hex : "#667788");
  }
  return out;
}
function mgCharPortrait(slotIdx, opts) {
  const slot = slotIdx === 1 ? 1 : slotIdx === 0 ? 0 : -1;
  const ch = slot >= 0 ? MG.chars[slot] : null;
  if (!ch || !ch.ok || !ch.sprites || !ch.sprites.size) return null;
  const o = opts && typeof opts === "object" ? opts : {};
  const size = o.size === "large" ? "large" : "small";
  const maxP = Math.max(0, (ch.palettes ? ch.palettes.length : 1) - 1);
  const palIdx = Number.isFinite(+o.palIdx) ? Math.max(0, Math.min(maxP, Math.round(+o.palIdx))) : (ch.palIdx || 0);
  const cacheKey = size + "|" + palIdx;
  if (ch._portCache && ch._portCache[cacheKey]) return ch._portCache[cacheKey];
  const order = size === "large" ? ["9000,1", "9000,0", "idle-bust"] : ["9000,0", "9000,1", "idle-bust"];
  const now = typeof performance !== "undefined" ? performance.now() : Date.now();
  let chosen = null;
  for (const kind of order) {
    let sp = null;
    if (kind === "idle-bust") {
      const act = ch.actions.get(ch.sem.idle) || ch.actions.get(0);
      if (act && Array.isArray(act.frames)) {
        for (const fr of act.frames) {
          if (fr && fr.g >= 0) { sp = ch.sprites.get(fr.g + "," + fr.n); if (sp) break; }
        }
      }
      if (!sp) sp = ch.sprites.get("0,0") || ch.sprites.values().next().value;
    } else {
      sp = ch.sprites.get(kind);
    }
    if (!sp) continue;
    const cv = mgCharSpriteCv(ch, sp, palIdx, now);
    if (cv) { chosen = { source: kind, sp, cv }; break; }
  }
  if (!chosen) return null;
  const { source, sp, cv } = chosen;
  const srcW = Math.max(1, cv.width || sp.w);
  const srcH = source === "idle-bust" ? Math.max(1, Math.round((cv.height || sp.h) * 0.58)) : Math.max(1, cv.height || sp.h);
  let outW, outH, dx, dy, dw, dh;
  if (size === "large") {
    const maxDim = 128;
    const sc = Math.max(1, Math.min(maxDim / srcW, maxDim / srcH));
    const fitSc = Math.max(srcW, srcH) > maxDim ? Math.min(maxDim / srcW, maxDim / srcH) : sc;
    outW = Math.max(1, Math.round(srcW * fitSc));
    outH = Math.max(1, Math.round(srcH * fitSc));
    dx = 0; dy = 0; dw = outW; dh = outH;
  } else {
    outW = 48; outH = 48;
    const sc = Math.min(outW / srcW, outH / srcH);
    dw = Math.max(1, Math.round(srcW * sc));
    dh = Math.max(1, Math.round(srcH * sc));
    dx = Math.round((outW - dw) / 2);
    dy = Math.round((outH - dh) / 2);
  }
  const outCv = document.createElement("canvas");
  outCv.width = outW; outCv.height = outH;
  const pg = outCv.getContext("2d");
  if (!pg) return null;
  pg.imageSmoothingEnabled = false;
  if (typeof pg.clearRect === "function") pg.clearRect(0, 0, outW, outH);
  if (typeof pg.drawImage === "function") pg.drawImage(cv, 0, 0, srcW, srcH, dx, dy, dw, dh);
  let dataUrl = "";
  if (typeof outCv.toDataURL === "function") {
    try { dataUrl = outCv.toDataURL("image/png"); } catch (e) { dataUrl = ""; }
  }
  const res = { source, w: outW, h: outH, canvas: outCv, dataUrl };
  if (!ch._portCache) ch._portCache = {};
  ch._portCache[cacheKey] = res;
  return res;
}
function mgExtractAccentColors(palettes, sprites) {
  const pool = [];
  const seenPal = new Set();
  for (const p of (palettes || []).slice(0, 32)) {
    const rgba = p && p.rgba ? p.rgba : p;
    if (!(rgba instanceof Uint8Array) || seenPal.has(rgba)) continue;
    seenPal.add(rgba);
    const cands = mgPalCandidates(rgba);
    for (const c of cands.slice(0, 4)) pool.push(c);
  }
  if (!pool.length && sprites) {
    for (const s of sprites.values()) {
      if (s && s.pal && !seenPal.has(s.pal)) {
        seenPal.add(s.pal);
        for (const c of mgPalCandidates(s.pal).slice(0, 3)) pool.push(c);
      }
      if (pool.length >= 24) break;
    }
  }
  pool.sort((a, b) => b.score - a.score);
  const picked = [];
  for (const c of pool) {
    if (picked.every(p => Math.abs(p.r - c.r) + Math.abs(p.g - c.g) + Math.abs(p.b - c.b) >= 48)) {
      picked.push(c);
      if (picked.length >= 3) break;
    }
  }
  for (const c of pool) {
    if (picked.length >= 3) break;
    if (!picked.some(p => p.hex === c.hex)) picked.push(c);
  }
  return picked.slice(0, 3).map(c => c.hex);
}
const MG_MOTIF_STYLES = ["off", "cps2", "cyber", "broadcast", "custom"];
function mgSetMotifStyle(style) {
  const s = String(style || "off").toLowerCase();
  MG.motifStyle = MG_MOTIF_STYLES.includes(s) ? s : "off";
  MG.dirty = true;
  return MG.motifStyle;
}
function mgSetMotifData(data) {
  if (!data || typeof data !== "object") {
    MG.motifData = null;
    MG.motifMeta = null;
    MG.dirty = true;
    return null;
  }
  const acc = Array.isArray(data.accentColors)
    ? data.accentColors.filter(c => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c)).slice(0, 3)
    : [];
  const cleanName = String(data.name || "Custom Motif").replace(/[^\x20-\x7e]/g, "").trim().slice(0, 80) || "Custom Motif";
  const cleanAuthor = String(data.author || "").replace(/[^\x20-\x7e]/g, "").trim().slice(0, 80);
  const lc = Array.isArray(data.localcoord) && data.localcoord.length >= 2
    ? [Math.max(64, Math.min(4096, Math.round(+data.localcoord[0]) || 320)), Math.max(64, Math.min(4096, Math.round(+data.localcoord[1]) || 240))]
    : [320, 240];
  const fightFx = data.fightFx && data.fightFx.ok ? data.fightFx : null;
  const fonts = Array.isArray(data.fonts) ? data.fonts.filter(f => f && f.ok) : [];
  const sounds = data.sounds instanceof Map ? data.sounds : new Map();
  const roundSnds = data.roundSnds && typeof data.roundSnds === "object" ? Object.assign({}, data.roundSnds) : {};
  MG.motifData = {
    name: cleanName,
    author: cleanAuthor,
    localcoord: lc,
    ver: Number(data.ver) || 0,
    spriteCount: Math.max(0, Number(data.spriteCount) | 0),
    paletteCount: Math.max(0, Number(data.paletteCount) | 0),
    sndCount: Math.max(0, Number(data.sndCount) | 0),
    sounds,
    roundSnds,
    fightFx,
    fightFxCount: fightFx ? fightFx.actionCount : Math.max(0, Number(data.fightFxCount) | 0),
    fonts,
    fontCount: fonts.length,
    fontNames: fonts.map(f => f.name || f.role || "font"),
    accentColors: acc,
    previewSprites: Array.isArray(data.previewSprites) ? data.previewSprites.slice(0, 10) : []
  };
  MG.motifMeta = {
    name: cleanName,
    author: cleanAuthor,
    localcoord: lc,
    ver: MG.motifData.ver,
    spriteCount: MG.motifData.spriteCount,
    paletteCount: MG.motifData.paletteCount,
    sndCount: MG.motifData.sndCount,
    fightFxCount: MG.motifData.fightFxCount,
    fontCount: MG.motifData.fontCount,
    fontNames: MG.motifData.fontNames.slice()
  };
  MG.dirty = true;
  return MG.motifData;
}
function mgGetMotifState() {
  return {
    style: MG.motifStyle || "off",
    hasData: !!MG.motifData,
    data: MG.motifData ? Object.assign({}, MG.motifData, { accentColors: MG.motifData.accentColors.slice(), fontNames: (MG.motifData.fontNames || []).slice() }) : null,
    meta: MG.motifMeta ? Object.assign({}, MG.motifMeta, { fontNames: (MG.motifMeta.fontNames || []).slice() }) : null
  };
}
const MUGEN_FNT_SIG = [69, 108, 101, 99, 98, 121, 116, 101, 70, 110, 116, 0];   // "ElecbyteFnt\0"
function mugenParseFntToken(tok) {
  const s = String(tok || "").trim();
  if (!s) return NaN;
  if (/^0x[0-9a-f]+$/i.test(s)) {
    const code = parseInt(s, 16);
    return Number.isFinite(code) && code >= 0 && code <= 0x10ffff ? code : NaN;
  }
  return s.codePointAt(0);
}
function mgFntInferRole(key, rel) {
  const s = (String(key || "") + " " + String(rel || "")).toLowerCase();
  if (/timer|time|clock|num72|num48/.test(s)) return "timer";
  if (/combo|hit|arcade|enter48|winner|banner/.test(s)) return "combo";
  if (/name|pwr|f-4x6|f-6x/.test(s)) return "name";
  return "general";
}
function mugenDecodeFntV1(b, warnings) {
  const W = warnings || [];
  const warn = s => { if (W.length < 200) W.push(s); };
  const fail = msg => { if (msg) warn(msg); return { ok: false, ver: 1, name: "", bankType: "palette", size: [8, 8], spacing: [0, 0], offset: [0, 0], bankCount: 0, glyphCount: 0, glyphs: new Map(), warnings: W }; };
  if (!(b instanceof Uint8Array) || b.length < 64) return fail("fnt v1: file too short");
  if (b.length > 16 * 1024 * 1024) return fail("fnt v1: file exceeds 16 MB cap");
  for (let i = 0; i < 12; i++) if (b[i] !== MUGEN_FNT_SIG[i]) return fail("fnt v1: invalid ElecbyteFnt header");
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const u32 = o => dv.getUint32(o, true);
  const u16 = (src, o) => src[o] | (src[o + 1] << 8);
  const pcxOff = u32(16), pcxLen = u32(20), txtOff = u32(24), txtLen = u32(28);
  if (pcxOff < 32 || pcxLen < 128 + 768 || pcxOff + pcxLen > b.length) return fail("fnt v1: corrupt PCX offsets");
  if (txtLen <= 0 || txtLen > 2 * 1024 * 1024 || txtOff + txtLen > b.length) return fail("fnt v1: corrupt text offsets");
  const pcx = b.subarray(pcxOff, pcxOff + pcxLen);
  const bpp = pcx[3], planes = pcx[65];
  if (pcx[0] !== 10 || bpp !== 8 || planes !== 1) return fail(`fnt v1: unsupported PCX (${bpp}bpp/${planes}p)`);
  const imgW = u16(pcx, 8) - u16(pcx, 4) + 1, imgH = u16(pcx, 10) - u16(pcx, 6) + 1, bpl = u16(pcx, 66);
  if (imgW < 1 || imgW > 8192 || imgH < 1 || imgH > 2048 || imgW * imgH > 8 * 1024 * 1024) return fail(`fnt v1: invalid atlas dimensions ${imgW}x${imgH}`);
  if (bpl < imgW || bpl > imgW + 32) return fail(`fnt v1: invalid bytes-per-line ${bpl}`);
  const sheetPal = mugenPal(pcx, pcx.length - 768, 256, 3);
  sheetPal[3] = 0;
  const sheetIdx = new Uint8Array(imgW * imgH);
  mugenPcxRle(pcx.subarray(128, pcx.length - 768), sheetIdx, imgW, imgH, bpl);
  const txtStr = new TextDecoder("latin1").decode(b.subarray(txtOff, txtOff + txtLen)).replace(/^(?:\uFEFF|\xEF\xBB\xBF)/, "");
  let size = [8, Math.min(256, imgH)], spacing = [0, 0], offset = [0, 0], colors = 255, type = "variable";
  const glyphs = new Map();
  let inSection = "", mapSeq = 0;
  const lines = txtStr.split(/\r\n|\r|\n/);
  for (let li = 0; li < lines.length; li++) {
    const rawLine = lines[li];
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith(";")) {
      if (inSection === "map" && trimmed.startsWith(";")) {
        const mSemi = /^;\s+(-?\d+)\s+(-?\d+)/.exec(trimmed);
        if (mSemi) {
          const gx = parseInt(mSemi[1], 10), gw = parseInt(mSemi[2], 10);
          if (gx >= 0 && gx < imgW && gw > 0) glyphs.set(59, { code: 59, x: gx, y: 0, w: Math.min(gw, imgW - gx), h: Math.min(size[1] || imgH, imgH) });
        } else if (type === "fixed" && /^\s*;\s*(?:;.*)?$/.test(rawLine)) {
          const fx = mapSeq * Math.max(1, size[0]);
          if (fx < imgW) glyphs.set(59, { code: 59, x: fx, y: 0, w: Math.min(size[0], imgW - fx), h: Math.min(size[1] || imgH, imgH) });
          mapSeq++;
        }
      }
      continue;
    }
    const secM = /^\[([^\]]+)\]/.exec(trimmed);
    if (secM) {
      inSection = secM[1].trim().toLowerCase().replace(/\s+/g, " ");
      continue;
    }
    if (inSection === "def") {
      let sNoCmt = trimmed;
      const cIdx = sNoCmt.indexOf(";");
      if (cIdx >= 0) sNoCmt = sNoCmt.slice(0, cIdx).trim();
      const eq = sNoCmt.indexOf("=");
      if (eq > 0) {
        const k = sNoCmt.slice(0, eq).trim().toLowerCase();
        const v = sNoCmt.slice(eq + 1).trim();
        if (k === "size") size = mugenNums(v, 2, [8, 8]).map(n => Math.max(1, Math.min(512, Math.round(n) || 8)));
        else if (k === "spacing") spacing = mugenNums(v, 2, [0, 0]).map(n => Math.max(-64, Math.min(128, Math.round(n))));
        else if (k === "offset") offset = mugenNums(v, 2, [0, 0]).map(n => Math.max(-256, Math.min(256, Math.round(n))));
        else if (k === "colors") colors = Math.max(1, Math.min(255, Math.round(mugenNums(v, 1, [255])[0])));
        else if (k === "type") type = mugenStr(v).toLowerCase().startsWith("f") ? "fixed" : "variable";
      }
    } else if (inSection === "map") {
      const mVar = /^(\S+)\s+(-?\d+)\s+(-?\d+)/.exec(trimmed);
      if (mVar && type !== "fixed") {
        const code = mugenParseFntToken(mVar[1]);
        const gx = parseInt(mVar[2], 10), gw = parseInt(mVar[3], 10);
        if (Number.isFinite(code) && Number.isFinite(gx) && Number.isFinite(gw) && gx >= 0 && gx < imgW && gw > 0) {
          glyphs.set(code, { code, x: gx, y: 0, w: Math.min(gw, imgW - gx), h: Math.min(size[1] || imgH, imgH) });
        }
      } else {
        const tok = trimmed.split(/\s+/)[0];
        const code = mugenParseFntToken(tok);
        const stepW = Math.max(1, size[0] || 8);
        const gx = mapSeq * stepW;
        mapSeq++;
        if (Number.isFinite(code) && gx < imgW) {
          glyphs.set(code, { code, x: gx, y: 0, w: Math.min(stepW, imgW - gx), h: Math.min(size[1] || imgH, imgH) });
        }
      }
    }
  }
  const gh = Math.min(size[1] || imgH, imgH);
  for (const gl of glyphs.values()) gl.h = gh;
  const bankCount = (colors >= 2 && colors <= 128) ? Math.max(1, Math.min(16, Math.floor(255 / colors))) : 1;
  return {
    ok: glyphs.size > 0, ver: 1, name: "", role: "general", type, bankType: "palette",
    size, spacing, offset, colors, bankCount, imgW, imgH,
    glyphs, glyphCount: glyphs.size, sheetIdx, sheetPal, bankCanvases: new Map(), warnings: W
  };
}
function mgFntV1BankSheet(font, bankIdx) {
  if (!font || font.ver !== 1 || !font.sheetIdx || !font.sheetPal) return null;
  const bank = Math.max(0, Math.min(Math.max(0, (font.bankCount || 1) - 1), bankIdx | 0));
  if (font.bankCanvases.has(bank)) return font.bankCanvases.get(bank);
  const w = font.imgW, h = font.imgH;
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  const cg = cv.getContext("2d");
  if (!cg) return null;
  const id = typeof ImageData === "function" ? new ImageData(w, h) : { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
  const dst = id.data, pal = font.sheetPal, idx = font.sheetIdx;
  const col = font.colors || 255;
  const shift = (bank > 0 && col >= 2 && col <= 128) ? bank * col : 0;
  const bandStart = 256 - col;
  for (let i = 0, n = w * h; i < n; i++) {
    const ci = idx[i], o = i * 4;
    if (ci === 0) { dst[o + 3] = 0; continue; }
    const pi = (shift > 0 && ci >= bandStart) ? Math.max(1, ci - shift) : ci;
    const q = pi * 4;
    dst[o] = pal[q]; dst[o + 1] = pal[q + 1]; dst[o + 2] = pal[q + 2]; dst[o + 3] = 255;
  }
  if (typeof cg.putImageData === "function") cg.putImageData(id, 0, 0);
  font.bankCanvases.set(bank, cv);
  return cv;
}
async function mugenDecodeFntV2(defText, sffBytesOrDecoded, warnings) {
  const W = warnings || [];
  const warn = s => { if (W.length < 200) W.push(s); };
  const fail = (extra) => Object.assign({
    ok: false, ver: 2, name: "", role: "general", type: "bitmap", bankType: "palette",
    size: [8, 8], spacing: [0, 0], offset: [0, 0], file: "", bankCount: 0, glyphCount: 0,
    glyphs: new Map(), banks: new Map(), bankIds: [], palettes: [], glyphCache: new Map(), warnings: W
  }, extra || {});
  if (typeof defText !== "string" || !defText.trim()) { warn("fnt v2: empty .def"); return fail(); }
  let name = "", type = "bitmap", bankType = "palette", size = [8, 8], spacing = [0, 0], offset = [0, 0], file = "";
  for (const s of mugenSections(defText)) {
    const K = k => s.keys.get(k);
    if (s.name === "fnt v2" || s.name === "info") {
      if (s.keys.has("name")) name = mugenStr(K("name"));
    } else if (s.name === "def") {
      if (s.keys.has("type")) type = mugenStr(K("type")).toLowerCase() || "bitmap";
      if (s.keys.has("banktype")) bankType = mugenStr(K("banktype")).toLowerCase() === "sprite" ? "sprite" : "palette";
      if (s.keys.has("size")) size = mugenNums(K("size"), 2, [8, 8]).map(v => Math.max(1, Math.min(512, Math.round(v) || 8)));
      if (s.keys.has("spacing")) spacing = mugenNums(K("spacing"), 2, [0, 0]).map(v => Math.max(-64, Math.min(128, Math.round(v))));
      if (s.keys.has("offset")) offset = mugenNums(K("offset"), 2, [0, 0]).map(v => Math.max(-256, Math.min(256, Math.round(v))));
      if (s.keys.has("file")) file = mugenStr(K("file"));
    }
  }
  if (type === "truetype") {
    warn(`fnt v2 "${name || file}": truetype font ignored (bitmap-only)`);
    return fail({ truetype: true, name, type: "truetype", file });
  }
  if (!sffBytesOrDecoded) { warn(`fnt v2 "${name || file}": no .sff data`); return fail({ name, file }); }
  let sff = null;
  if (sffBytesOrDecoded instanceof Uint8Array) {
    const budget = { deadline: performance.now() + MUGEN_LIMITS.budgetMs, pixels: 0, bytes: 0 };
    sff = await mugenDecodeSff(sffBytesOrDecoded, W, budget);
  } else if (sffBytesOrDecoded.sprites instanceof Map) {
    sff = sffBytesOrDecoded;
  }
  if (!sff || !sff.sprites || !sff.sprites.size) { warn(`fnt v2 "${name || file}": no glyph sprites`); return fail({ name, file }); }
  const banks = new Map(), glyphs = new Map();
  let primaryGrp = 0;
  if (![...sff.sprites.values()].some(sp => sp.g === 0)) {
    let minG = Infinity;
    for (const sp of sff.sprites.values()) if (sp.g < minG) minG = sp.g;
    if (Number.isFinite(minG)) primaryGrp = minG;
  }
  for (const sp of sff.sprites.values()) {
    if (!banks.has(sp.g)) banks.set(sp.g, new Map());
    banks.get(sp.g).set(sp.n, sp);
    if (sp.g === primaryGrp) glyphs.set(sp.n, sp);
  }
  const bankIds = [...banks.keys()].sort((a, b) => a - b);
  const pals = Array.isArray(sff.palettes) ? sff.palettes : [];
  const bankCount = bankType === "sprite" ? Math.max(1, bankIds.length) : Math.max(1, pals.length);
  const toDecode = [];
  const seenSp = new Set();
  const pushCodeList = bankType === "sprite"
    ? [...banks.values()].flatMap(m => [...m.entries()].sort((a, b) => a[0] - b[0]).map(e => e[1]))
    : [...glyphs.entries()].sort((a, b) => ((a[0] >= 32 && a[0] <= 126) ? 0 : 1) - ((b[0] >= 32 && b[0] <= 126) ? 0 : 1) || a[0] - b[0]).map(e => e[1]);
  for (const sp of pushCodeList) {
    if (!sp || seenSp.has(sp)) continue;
    seenSp.add(sp);
    toDecode.push(sp);
    if (toDecode.length >= 256) break;
  }
  for (const sp of toDecode) await mugenSpriteDecode(sp, W);
  const count = bankType === "sprite" ? (banks.get(bankIds[0])?.size || glyphs.size) : glyphs.size;
  return {
    ok: count > 0, ver: 2, name, role: "general", type: "bitmap", bankType,
    size, spacing, offset, file, bankCount, glyphCount: count,
    glyphs, banks, bankIds, palettes: pals, glyphCache: new Map(), warnings: W
  };
}
function mgFntV2GlyphCanvas(font, code, bankIdx) {
  if (!font || font.ver !== 2) return null;
  const bank = Math.max(0, Math.min(Math.max(0, (font.bankCount || 1) - 1), bankIdx | 0));
  const cKey = bank + ":" + code;
  if (font.glyphCache.has(cKey)) return font.glyphCache.get(cKey);
  let sp = null;
  if (font.bankType === "sprite") {
    const gid = font.bankIds[bank] ?? font.bankIds[0];
    sp = (gid != null && font.banks.get(gid)?.get(code)) || font.glyphs.get(code) || null;
  } else {
    sp = font.glyphs.get(code) || null;
  }
  if (!sp || sp.d.bad || (!sp.d.idx && !sp.d.rgba)) return null;
  let palOverride = null;
  if (font.bankType === "palette" && bank > 0 && !sp.d.rgba && font.palettes && font.palettes[bank] && font.palettes[bank].rgba) {
    palOverride = font.palettes[bank].rgba;
  }
  const cv = document.createElement("canvas");
  cv.width = sp.w; cv.height = sp.h;
  const cg = cv.getContext("2d");
  if (!cg) return null;
  const img = mugenSpriteImage(sp, true, palOverride);
  if (typeof cg.putImageData === "function") cg.putImageData(img, 0, 0);
  const entry = { cv, sp };
  font.glyphCache.set(cKey, entry);
  return entry;
}
function mgFntResolveGlyph(font, chChar) {
  if (!font || !font.ok) return null;
  const code0 = chChar.codePointAt(0);
  if (font.glyphs.has(code0)) return { code: code0, info: font.glyphs.get(code0) };
  const up = chChar.toUpperCase().codePointAt(0);
  if (font.glyphs.has(up)) return { code: up, info: font.glyphs.get(up) };
  const lo = chChar.toLowerCase().codePointAt(0);
  if (font.glyphs.has(lo)) return { code: lo, info: font.glyphs.get(lo) };
  return null;
}
function mugenMeasureBitmapText(font, text, scale) {
  const sc = Number.isFinite(+scale) && +scale > 0 ? +scale : 1;
  const s = String(text == null ? "" : text);
  if (!font || !font.ok || !s) return { width: 0, height: 0, count: 0 };
  const spW = Math.max(2, (font.size && font.size[0]) || 8);
  const lineH = Math.max(4, (font.size && font.size[1]) || 8);
  const kerning = (font.spacing && font.spacing[0]) || 0;
  let curW = 0, maxH = lineH, count = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === " ") { curW += spW + (i < s.length - 1 ? kerning : 0); continue; }
    const hit = mgFntResolveGlyph(font, ch);
    if (!hit) { curW += Math.round(spW * 0.6); continue; }
    const gw = font.ver === 1 ? hit.info.w : hit.info.w;
    const gh = font.ver === 1 ? hit.info.h : hit.info.h;
    curW += gw + (i < s.length - 1 ? kerning : 0);
    if (gh > maxH) maxH = gh;
    count++;
  }
  return { width: Math.max(0, curW) * sc, height: maxH * sc, count };
}
function mugenDrawBitmapText(g, font, text, x, y, opts) {
  const o = opts && typeof opts === "object" ? opts : {};
  const s = String(text == null ? "" : text);
  if (!g || !font || !font.ok || !s) return { drawn: false, drawnCount: 0, width: 0, height: 0 };
  let sc = Number.isFinite(+o.scale) && +o.scale > 0 ? +o.scale : 1;
  const rawM = mugenMeasureBitmapText(font, s, sc);
  if (o.maxWidth > 0 && rawM.width > o.maxWidth && rawM.width > 0) {
    sc *= o.maxWidth / rawM.width;
  }
  const m = sc === (o.scale || 1) ? rawM : mugenMeasureBitmapText(font, s, sc);
  const align = o.align || "left", baseline = o.baseline || "top";
  let curX = align === "center" ? x - m.width / 2 : align === "right" ? x - m.width : x;
  const baseY = baseline === "middle" ? y - m.height / 2 : baseline === "bottom" ? y - m.height : y;
  const bank = Math.max(0, o.bank | 0);
  const sheet = font.ver === 1 ? mgFntV1BankSheet(font, bank) : null;
  const spW = Math.max(2, (font.size && font.size[0]) || 8);
  const kerning = (font.spacing && font.spacing[0]) || 0;
  let drawnCount = 0;
  g.save();
  g.imageSmoothingEnabled = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === " ") { curX += (spW + kerning) * sc; continue; }
    const hit = mgFntResolveGlyph(font, ch);
    if (!hit) { curX += Math.round(spW * 0.6) * sc; continue; }
    if (font.ver === 1) {
      const gl = hit.info;
      if (sheet && typeof g.drawImage === "function") {
        const dx = Math.round(curX), dy = Math.round(baseY), dw = Math.max(1, Math.round(gl.w * sc)), dh = Math.max(1, Math.round(gl.h * sc));
        g.drawImage(sheet, gl.x, gl.y, gl.w, gl.h, dx, dy, dw, dh);
        mgLogBlit(g, sc, "font");
        drawnCount++;
      }
      curX += (gl.w + kerning) * sc;
    } else {
      const entry = mgFntV2GlyphCanvas(font, hit.code, bank);
      if (entry && entry.cv && typeof g.drawImage === "function") {
        const sp = entry.sp;
        const dx = Math.round(curX - (sp.ax || 0) * sc), dy = Math.round(baseY - (sp.ay || 0) * sc);
        const dw = Math.max(1, Math.round(sp.w * sc)), dh = Math.max(1, Math.round(sp.h * sc));
        g.drawImage(entry.cv, dx, dy, dw, dh);
        mgLogBlit(g, sc, "font");
        drawnCount++;
      }
      curX += ((entry?.sp?.w || hit.info.w) + kerning) * sc;
    }
  }
  g.restore();
  return { drawn: drawnCount > 0, drawnCount, width: m.width, height: m.height };
}
function mgResolveFightFxSem(actions) {
  const allIds = actions instanceof Map ? [...actions.keys()].filter(k => actions.get(k)?.frames?.length > 0).sort((a, b) => a - b) : [];
  const pick = (cands, fb) => {
    for (const c of cands) if (allIds.includes(c)) return c;
    return fb != null ? fb : (allIds[0] ?? null);
  };
  const hit = pick([0, 1, 2, 10, 11], allIds[0] ?? null);
  const heavy = pick([3, 2, 1, 12, 11, 0], hit);
  const guard = pick([40, 41, 20, 21, 1, 0], hit);
  const superFx = pick([102, 101, 100, 130, 30, 62, 60, 3, 2], heavy);
  const dust = pick([120, 121, 60, 61, 122, 70, 0], hit);
  return { sem: { hit, heavy, guard, super: superFx, dust }, actionIds: allIds };
}
async function mgLoadFightFx(spec, opts) {
  const W = [];
  const warn = s => { if (W.length < 200) W.push(s); };
  const empty = () => ({ ok: false, ver: 0, scale: 1, sprites: new Map(), actions: new Map(), sem: { hit: null, heavy: null, guard: null, super: null, dust: null }, actionIds: [], spriteCount: 0, actionCount: 0, warnings: W });
  if (!spec || typeof spec !== "object") return empty();
  const budget = { deadline: performance.now() + MUGEN_LIMITS.budgetMs, pixels: 0, bytes: 0 };
  let sffBytes = spec.sffBytes || null, airText = typeof spec.airText === "string" ? spec.airText : null;
  if ((!sffBytes || airText == null) && (spec.files instanceof Map || Array.isArray(spec.files))) {
    const fileMap = new Map();
    const add = (r, bl) => { const rel = mgSafeRel(r, W, "fightfx"); if (rel && bl) fileMap.set(rel.toLowerCase(), { rel, blob: bl }); };
    if (spec.files instanceof Map) for (const [k, v] of spec.files) add(k, v);
    else for (const f of spec.files) if (f && f.rel) add(f.rel, f.blob || f.bytes);
    const findOne = (hint, re) => {
      if (hint) {
        const clean = String(hint).replace(/\\/g, "/").toLowerCase();
        if (fileMap.has(clean)) return fileMap.get(clean);
        const base = clean.split("/").pop();
        for (const v of fileMap.values()) if (v.rel.split("/").pop().toLowerCase() === base) return v;
      }
      for (const v of fileMap.values()) if (re.test(v.rel)) return v;
      return null;
    };
    const sEnt = findOne(spec.sff, /fightfx\.sff$/i) || findOne("", /\.sff$/i);
    const aEnt = findOne(spec.air, /fightfx\.air$/i) || findOne("", /\.air$/i);
    if (!sffBytes && sEnt) sffBytes = await mgReadBlobBytes(sEnt.blob, MUGEN_LIMITS.charFileBytes, budget);
    if (airText == null && aEnt) airText = new TextDecoder("latin1").decode(await mgReadBlobBytes(aEnt.blob, MUGEN_LIMITS.defBytes, budget));
  }
  if (!(sffBytes instanceof Uint8Array) || !airText) { warn("fightfx: missing sff or air"); return empty(); }
  const sff = await mugenDecodeSff(sffBytes, W, budget);
  const parsedAir = mugenParseDef(airText, W);
  const actions = parsedAir.actions;
  const resolved = mgResolveFightFxSem(actions);
  const preDecodeIds = [...new Set(Object.values(resolved.sem).filter(v => v != null))];
  const seenKeys = new Set();
  let decodedSp = 0;
  for (const actNo of preDecodeIds) {
    const act = actions.get(actNo);
    if (!act || !Array.isArray(act.frames)) continue;
    for (const f of act.frames) {
      if (f.g < 0 || decodedSp >= 96) continue;
      const key = f.g + "," + f.n;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      const sp = sff.sprites.get(key);
      if (!sp || sp.d.bad) continue;
      if (await mugenSpriteDecode(sp, W)) {
        const cv = document.createElement("canvas");
        cv.width = sp.w; cv.height = sp.h;
        const cg = cv.getContext("2d");
        if (cg && typeof cg.putImageData === "function") cg.putImageData(mugenSpriteImage(sp, true), 0, 0);
        sp.d.cv.fx = cv;
        decodedSp++;
      }
    }
  }
  const scale = Number.isFinite(+spec.scale) && +spec.scale > 0 ? Math.max(0.25, Math.min(8, +spec.scale)) : 1;
  const fx = {
    ok: sff.sprites.size > 0 && actions.size > 0,
    ver: sff.ver, scale, sprites: sff.sprites, actions,
    sem: resolved.sem, actionIds: resolved.actionIds,
    spriteCount: sff.sprites.size, actionCount: actions.size, warnings: W
  };
  if (!opts || opts.store !== false) { MG.fightFx = fx.ok ? fx : null; MG.dirty = true; }
  return fx;
}
function mgActiveFightFx() {
  if (MG.fightFx && MG.fightFx.ok) return MG.fightFx;
  if (MG.motifStyle === "custom" && MG.motifData && MG.motifData.fightFx && MG.motifData.fightFx.ok) return MG.motifData.fightFx;
  return null;
}
function mgActiveFonts() {
  const list = [];
  if (MG.motifStyle === "custom" && MG.motifData && Array.isArray(MG.motifData.fonts)) {
    for (const f of MG.motifData.fonts) if (f && f.ok) list.push(f);
  }
  if (Array.isArray(MG.fonts)) {
    for (const f of MG.fonts) if (f && f.ok && !list.includes(f)) list.push(f);
  }
  return list;
}
function mgPickMotifFont(role) {
  const fonts = mgActiveFonts();
  if (!fonts.length) return null;
  if (role) {
    const exact = fonts.find(f => f.role === role);
    if (exact) return exact;
  }
  return fonts[0];
}
function mgSpawnSpark(kind, opts) {
  const k = ["hit", "heavy", "guard", "super", "dust"].includes(kind) ? kind : "hit";
  const o = opts && typeof opts === "object" ? opts : {};
  let nx = 0.5, ny = k === "dust" ? 0.78 : 0.52;
  const r0 = MG.chars[0]?.lastRect, r1 = MG.chars[1]?.lastRect;
  const sw = MG.lastR?.V?.sw || 1280, sh = MG.lastR?.V?.sh || 720;
  if (Number.isFinite(+o.nx)) nx = Math.max(0.06, Math.min(0.94, +o.nx));
  else if (o.slot === 0) nx = r0 && r0.w > 0 ? Math.max(0.1, Math.min(0.9, (r0.x + r0.w * 0.65) / sw)) : 0.36;
  else if (o.slot === 1) nx = r1 && r1.w > 0 ? Math.max(0.1, Math.min(0.9, (r1.x + r1.w * 0.35) / sw)) : 0.64;
  else if (r0 && r1) nx = Math.max(0.15, Math.min(0.85, ((r0.footX + r1.footX) * 0.5) / sw));
  if (Number.isFinite(+o.ny)) ny = Math.max(0.08, Math.min(0.92, +o.ny));
  else if (o.slot === 0 && r0 && r0.h > 0) ny = Math.max(0.15, Math.min(0.88, (k === "dust" ? r0.footY - 6 : r0.y + r0.h * 0.42) / sh));
  else if (o.slot === 1 && r1 && r1.h > 0) ny = Math.max(0.15, Math.min(0.88, (k === "dust" ? r1.footY - 6 : r1.y + r1.h * 0.42) / sh));
  const fx = mgActiveFightFx();
  const actNo = fx && fx.sem ? fx.sem[k] : null;
  const act = fx && actNo != null ? fx.actions.get(actNo) : null;
  let source = "procedural", maxTicks = k === "super" ? 26 : k === "heavy" ? 18 : 14;
  if (fx && act && act.frames && act.frames.length) {
    source = "fightfx";
    let sumT = 0;
    for (const fr of act.frames) sumT += fr.t < 0 ? 6 : Math.max(1, fr.t);
    maxTicks = Math.max(6, Math.min(90, sumT));
  }
  const pool = MG.sparks || (MG.sparks = { list: [], max: 24, seq: 0, totalSpawned: 0 });
  while (pool.list.length >= pool.max) pool.list.shift();
  const item = {
    id: ++pool.seq, kind: k, source, actNo,
    nx, ny, flip: !!o.flip || o.slot === 1,
    scale: Number.isFinite(+o.scale) && +o.scale > 0 ? Math.max(0.4, Math.min(3, +o.scale)) : 1,
    tick: 0, maxTicks, fi: 0, ft: 0
  };
  pool.list.push(item);
  pool.totalSpawned++;
  MG.dirty = true;
  return Object.assign({}, item);
}
function mgStepSparks() {
  const pool = MG.sparks;
  if (!pool || !pool.list.length) return;
  const fx = mgActiveFightFx();
  const next = [];
  for (let i = 0; i < pool.list.length; i++) {
    const s = pool.list[i];
    s.tick++;
    if (s.tick >= s.maxTicks) continue;
    if (s.source === "fightfx" && fx) {
      const act = fx.actions.get(s.actNo);
      if (!act || !act.frames || s.fi >= act.frames.length) continue;
      const fr = act.frames[s.fi];
      const dur = fr.t < 0 ? 6 : Math.max(1, fr.t);
      if (++s.ft >= dur) { s.ft = 0; s.fi++; }
      if (s.fi >= act.frames.length) continue;
    }
    next.push(s);
  }
  pool.list = next;
}
function mgSparkState() {
  const pool = MG.sparks || { list: [], max: 24, seq: 0, totalSpawned: 0 };
  const fx = mgActiveFightFx();
  return {
    activeCount: pool.list.length,
    totalSpawned: pool.totalSpawned || 0,
    max: pool.max || 24,
    hasFightFx: !!fx,
    fightFxActions: fx ? fx.actionCount : 0,
    active: pool.list.map(s => ({ id: s.id, kind: s.kind, source: s.source, tick: s.tick, maxTicks: s.maxTicks, fi: s.fi }))
  };
}
function mgShowBanner(text, opts) {
  const clean = String(text || "").replace(/[^\x20-\x7e]/g, "").trim().slice(0, 32);
  if (!clean) { MG.banner = null; return null; }
  const o = opts && typeof opts === "object" ? opts : {};
  MG.banner = {
    text: clean,
    sub: String(o.sub || "").replace(/[^\x20-\x7e]/g, "").trim().slice(0, 36),
    kind: String(o.kind || "combo"),
    born: Number.isFinite(+o.now) ? +o.now : (MG.lastPaintMs > 0 ? MG.lastPaintMs : (typeof performance !== "undefined" ? performance.now() : Date.now())),
    dur: Math.max(300, Math.min(3500, Number(o.dur) || 1150)),
    bank: Math.max(0, o.bank | 0)
  };
  MG.dirty = true;
  return Object.assign({}, MG.banner);
}
function mgSetVsSplashEnabled(on) {
  if (!MG.vsSplash) MG.vsSplash = { enabled: true, active: false, born: 0, dur: 1650, p1Name: "", p2Name: "", stageName: "" };
  MG.vsSplash.enabled = !!on;
  if (!MG.vsSplash.enabled) MG.vsSplash.active = false;
  MG.dirty = true;
  return MG.vsSplash.enabled;
}
function mgTriggerVsSplash(opts) {
  const o = opts && typeof opts === "object" ? opts : {};
  if (!MG.vsSplash) MG.vsSplash = { enabled: true, active: false, born: 0, dur: 1650, p1Name: "", p2Name: "", stageName: "" };
  if (!o.force && (!MG.vsSplash.enabled || mgRM())) return false;
  MG.vsSplash.active = true;
  MG.vsSplash.born = Number.isFinite(+o.now) ? +o.now : (typeof performance !== "undefined" ? performance.now() : Date.now());
  MG.vsSplash.dur = Math.max(400, Math.min(4000, Number(o.dur) || 1650));
  MG.vsSplash.p1Name = String(o.p1Name || MG.chars[0]?.name || "PLAYER 1").slice(0, 36);
  MG.vsSplash.p2Name = String(o.p2Name || MG.chars[1]?.name || "PLAYER 2").slice(0, 36);
  MG.vsSplash.stageName = String(o.stageName || MG.stage?.name || "").slice(0, 48);
  MG.vsSplash.p1Sub = String(o.p1Sub || "").slice(0, 40);
  MG.vsSplash.p2Sub = String(o.p2Sub || "").slice(0, 40);
  MG.dirty = true;
  return true;
}
function mgDismissVsSplash() {
  if (MG.vsSplash) MG.vsSplash.active = false;
  if (MG.cutscene) MG.cutscene.active = false;
  MG.dirty = true;
}
function mgDrawFightFx(g, R, D, now) {
  const pool = MG.sparks;
  if (!g || !pool || !pool.list.length) return;
  const cw = (g.canvas && g.canvas.width) || Math.round(((R && R.V && R.V.sw) || 1280) * D);
  const ch = (g.canvas && g.canvas.height) || Math.round(((R && R.V && R.V.sh) || 720) * D);
  const fx = mgActiveFightFx();
  const stUnit = (MG.stage && MG.stage.W) ? (MG.stage.W / 320) : 1;
  const basePx = (R && R.V ? R.V.s * stUnit : Math.max(1, ch / 480)) * D;
  const rm = mgRM();
  for (let i = 0; i < pool.list.length; i++) {
    const s = pool.list[i];
    const px = Math.round(s.nx * cw), py = Math.round(s.ny * ch);
    const prog = Math.max(0, Math.min(1, s.tick / Math.max(1, s.maxTicks)));
    let drewFx = false;
    if (s.source === "fightfx" && fx) {
      const act = fx.actions.get(s.actNo);
      const fr = act && act.frames && act.frames[Math.min(s.fi, act.frames.length - 1)];
      if (fr && fr.g >= 0) {
        const sp = fx.sprites.get(fr.g + "," + fr.n);
        let cv = sp && sp.d.cv && sp.d.cv.fx;
        if (!cv && sp && !sp.d.bad && (sp.d.idx || sp.d.rgba)) {
          cv = document.createElement("canvas"); cv.width = sp.w; cv.height = sp.h;
          const cg = cv.getContext("2d");
          if (cg && typeof cg.putImageData === "function") cg.putImageData(mugenSpriteImage(sp, true), 0, 0);
          sp.d.cv.fx = cv;
        }
        if (cv && typeof g.drawImage === "function") {
          const motifUnit = ((MG.motifData && MG.motifData.localcoord && MG.motifData.localcoord[0]) || 320) / 320;
          const relFxScale = fx.scale ? (fx.scale / motifUnit) : 1;
          const fxNorm = Math.min(2.2, Math.max(0.45, 1 / Math.sqrt(Math.max(0.25, relFxScale))));
          const sc = Math.max(0.6, basePx * 0.85 * fxNorm * s.scale);
          const flipH = s.flip !== !!fr.fh, flipV = !!fr.fv;
          const dw = Math.max(1, Math.round(sp.w * sc)), dh = Math.max(1, Math.round(sp.h * sc));
          const left = Math.round(px + (s.flip ? -1 : 1) * fr.x * sc - (flipH ? (sp.w - sp.ax) : sp.ax) * sc);
          const top = Math.round(py + fr.y * sc - (flipV ? (sp.h - sp.ay) : sp.ay) * sc);
          g.save();
          g.setTransform(1, 0, 0, 1, 0, 0);
          g.imageSmoothingEnabled = false;
          g.globalCompositeOperation = (fr.trans && MG_OPS[fr.trans]) || (s.kind === "dust" ? "source-over" : "lighter");
          const fadeOut = prog > 0.7 ? Math.max(0.15, (1 - prog) / 0.3) : 1;
          g.globalAlpha = Math.max(0.1, Math.min(1, fadeOut * (rm ? 0.65 : 1)));
          g.translate(left + (flipH ? dw : 0), top + (flipV ? dh : 0));
          g.scale(flipH ? -1 : 1, flipV ? -1 : 1);
          g.drawImage(cv, 0, 0, dw, dh);
          mgLogBlit(g, sc, "fightfx");
          g.restore();
          drewFx = true;
        }
      }
    }
    if (!drewFx) {
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.imageSmoothingEnabled = false;
      const pxSz = Math.max(2, Math.round(3 * D * s.scale));
      const rad = Math.round((8 + prog * (s.kind === "super" ? 42 : s.kind === "heavy" ? 30 : 20)) * D * s.scale);
      g.globalAlpha = Math.max(0.1, (1 - prog * 0.9) * (rm ? 0.6 : 0.95));
      if (typeof g.fillRect === "function") {
        if (s.kind === "guard") {
          g.fillStyle = "#5ef2ff";
          for (let a = 0; a < 8; a++) {
            const ang = (a / 8) * Math.PI * 2;
            const rx = Math.round(px + Math.cos(ang) * rad * 0.55);
            const ry = Math.round(py + Math.sin(ang) * rad);
            g.fillRect(rx - pxSz, ry - pxSz, pxSz * 2, pxSz * 2);
          }
          g.fillStyle = "#ffffff";
          g.fillRect(px - pxSz, py - Math.round(rad * 0.7), pxSz * 2, Math.max(4, Math.round(rad * 1.4)));
        } else if (s.kind === "dust") {
          g.fillStyle = "rgba(218,226,245,0.88)";
          for (let k = -2; k <= 2; k++) {
            const ox = Math.round(px + k * rad * 0.38);
            const oy = Math.round(py - Math.abs(k) * pxSz - prog * 8 * D);
            const sz = Math.max(pxSz, Math.round(pxSz * (2.6 - Math.abs(k) * 0.4)));
            g.fillRect(ox - sz / 2, oy - sz / 2, sz, sz);
          }
        } else {
          const cols = s.kind === "super" ? ["#ffffff", "#5ef2ff", "#ff4fd8"] : s.kind === "heavy" ? ["#ffffff", "#ffd166", "#ff5e3a"] : ["#ffffff", "#ffe066", "#ff9f43"];
          g.fillStyle = cols[0];
          g.fillRect(px - Math.round(rad * 0.85), py - pxSz, Math.round(rad * 1.7), pxSz * 2);
          g.fillRect(px - pxSz, py - Math.round(rad * 0.85), pxSz * 2, Math.round(rad * 1.7));
          g.fillStyle = cols[1];
          for (let r = 0; r < 8; r++) {
            const ang = (r / 8) * Math.PI * 2 + prog * 0.8;
            const dist = Math.round(rad * (0.45 + (r % 2) * 0.4));
            g.fillRect(Math.round(px + Math.cos(ang) * dist) - pxSz, Math.round(py + Math.sin(ang) * dist) - pxSz, pxSz * 2, pxSz * 2);
          }
          if (s.kind === "super" || s.kind === "heavy") {
            g.fillStyle = cols[2];
            g.fillRect(px - pxSz * 2, py - pxSz * 2, pxSz * 4, pxSz * 4);
          }
        }
      }
      g.restore();
    }
  }
}
function mgDrawProjectiles(g, R, D, now) {
  const B = MG.brawler, st = MG.stage;
  if (!g || !B || !B.active || !st || !R || !R.V || !Array.isArray(B.projectiles) || !B.projectiles.length) return;
  const rm = mgRM();
  const stX = (st.W || 320) / 320;
  for (let i = 0; i < B.projectiles.length; i++) {
    const p = B.projectiles[i];
    const k = st.k || 1, V = R.V;
    const cx = Math.round(((st.W / 2 - MG.cam.x * k - V.left) * V.s + p.x * stX * V.s) * D);
    const cy = Math.round((V.floor - MG.cam.y * k * V.s + p.y * stX * V.s) * D);
    const dir = p.vx >= 0 ? 1 : -1;
    let drewSprite = false;
    const ch = MG.chars[p.slot];
    if (p.actNo != null && ch && ch.ok && ch.actions) {
      const pAct = ch.actions.get(p.actNo);
      const fr = pAct && Array.isArray(pAct.frames) && pAct.frames.length ? pAct.frames[Math.min(p.fi || 0, pAct.frames.length - 1)] : null;
      const sp = fr && fr.g >= 0 ? ch.sprites.get(fr.g + "," + fr.n) : null;
      const cv = sp ? mgCharSpriteCv(ch, sp, ch.palIdx, now) : null;
      if (cv && sp && typeof g.drawImage === "function") {
        const lcX = (ch.localcoord && ch.localcoord[0]) || 320;
        const charUnit = 320 / lcX;
        const cnsSx = (ch.cns && ch.cns.ok && Number.isFinite(ch.cns.size.xscale)) ? ch.cns.size.xscale : 1;
        const cnsSy = (ch.cns && ch.cns.ok && Number.isFinite(ch.cns.size.yscale)) ? ch.cns.size.yscale : 1;
        const hMul = p.isHyper ? 1.18 : 1;
        const pxScX = V.s * stX * charUnit * (ch.scale || 1) * cnsSx * D * hMul;
        const pxScY = V.s * stX * charUnit * (ch.scale || 1) * cnsSy * D * hMul;
        const flipH = (dir < 0) !== !!fr.fh;
        const dw = Math.max(2, Math.round(sp.w * pxScX));
        const dh = Math.max(2, Math.round(sp.h * pxScY));
        const b1 = Array.isArray(fr.clsn1) && fr.clsn1[0] ? fr.clsn1[0] : null;
        const cMidX = b1 ? (b1[0] + b1[2]) * 0.5 : 0;
        const cMidY = b1 ? (b1[1] + b1[3]) * 0.5 : (sp.ay - sp.h * 0.5);
        const axPx = cx - dir * cMidX * pxScX + dir * (fr.x || 0) * pxScX;
        const ayPx = cy - cMidY * pxScY + (fr.y || 0) * pxScY;
        const dx = Math.round(axPx - (flipH ? (sp.w - sp.ax) : sp.ax) * pxScX);
        const dy = Math.round(ayPx - (fr.fv ? (sp.h - sp.ay) : sp.ay) * pxScY);
        g.save();
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.imageSmoothingEnabled = false;
        g.globalCompositeOperation = (fr.trans && MG_OPS[fr.trans]) || "source-over";
        g.translate(dx + (flipH ? dw : 0), dy + (fr.fv ? dh : 0));
        g.scale(flipH ? -1 : 1, fr.fv ? -1 : 1);
        g.drawImage(cv, 0, 0, dw, dh);
        if (p.isHyper && !rm) {
          g.globalCompositeOperation = "lighter";
          g.globalAlpha = 0.28;
          g.drawImage(cv, 0, 0, dw, dh);
        }
        mgLogBlit(g, pxScX, "proj-sprite");
        g.restore();
        drewSprite = true;
      }
    }
    if (!drewSprite) {
      const rad = Math.max(5, Math.round(p.radius * stX * V.s * D));
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.imageSmoothingEnabled = false;
      g.globalCompositeOperation = "lighter";
      if (typeof g.fillRect === "function") {
        if (!rm) {
          g.fillStyle = p.colorA;
          for (let t = 1; t <= 4; t++) {
            const tx = cx - dir * Math.round(rad * (0.65 * t));
            const th = Math.max(2, Math.round(rad * (1.2 - t * 0.22)));
            g.globalAlpha = Math.max(0.14, 0.52 - t * 0.1);
            g.fillRect(tx - Math.round(th * 0.5), cy - Math.round(th * 0.5), th, th);
          }
        }
        g.globalAlpha = 0.88;
        g.fillStyle = p.colorA;
        g.fillRect(cx - rad, cy - Math.round(rad * 0.78), rad * 2, Math.round(rad * 1.56));
        const coreR = Math.max(3, Math.round(rad * 0.56));
        g.globalAlpha = 1;
        g.fillStyle = p.colorB || "#ffffff";
        g.fillRect(cx - coreR, cy - Math.round(coreR * 0.72), coreR * 2, Math.round(coreR * 1.44));
      }
      g.restore();
    }
  }
}
function mgDrawSuperFlash(g, R, w, h, D, phase) {
  const B = MG.brawler;
  if (!g || !B || !B.active) return;
  const cw = (g.canvas && g.canvas.width) || Math.round(w * D);
  const ch = (g.canvas && g.canvas.height) || Math.round(h * D);
  const rm = mgRM();
  if (phase === "back" && B.superFlash > 0 && typeof g.fillRect === "function") {
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.imageSmoothingEnabled = false;
    g.fillStyle = "rgba(4,8,24,0.68)";
    g.fillRect(0, 0, cw, ch);
    g.restore();
    return;
  }
  if (phase === "front") {
    if (B.koFlash > 0 && !rm && !mods.reduceFlash && typeof g.fillRect === "function") {
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = `rgba(255,255,255,${Math.min(0.45, B.koFlash * 0.055).toFixed(2)})`;
      g.fillRect(0, 0, cw, ch);
      g.restore();
    }
    if (B.superFlash > 0) {
      const chCaster = MG.chars[B.superSlot === 1 ? 1 : 0];
      const lr = chCaster && chCaster.lastRect;
      const fx = lr && lr.w > 0 ? Math.round((lr.x + lr.w * 0.5) * D) : Math.round(cw * (B.superSlot === 1 ? 0.65 : 0.35));
      const fy = lr && lr.h > 0 ? Math.round((lr.y + lr.h * 0.42) * D) : Math.round(ch * 0.54);
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.imageSmoothingEnabled = false;
      if (!rm && typeof g.fillRect === "function") {
        const pulseR = Math.round((24 + (12 - Math.min(12, B.superFlash)) * 12) * D);
        const px = Math.max(2, Math.round(3 * D));
        g.globalCompositeOperation = "lighter";
        g.fillStyle = B.superSlot === 1 ? "#ff4fd8" : "#5ef2ff";
        for (let a = 0; a < 12; a++) {
          const ang = (a / 12) * Math.PI * 2 + B.superFlash * 0.14;
          for (let r = 1; r <= 3; r++) {
            const dist = Math.round(pulseR * (0.45 + r * 0.28));
            const sx = Math.round(fx + Math.cos(ang) * dist);
            const sy = Math.round(fy + Math.sin(ang) * dist);
            const bw = px * (4 - r);
            g.globalAlpha = 0.85 - r * 0.2;
            g.fillRect(sx - Math.round(bw / 2), sy - Math.round(bw / 2), bw, bw);
          }
        }
        g.globalCompositeOperation = "source-over";
      }
      if (B.superName && typeof g.fillText === "function") {
        const sfPx = Math.max(12, Math.round(Math.min(20, w * 0.024) * D));
        g.globalAlpha = 1;
        g.font = `bold ${sfPx}px Consolas,monospace`;
        g.textAlign = "center";
        g.textBaseline = "middle";
        const ty = Math.max(Math.round(ch * 0.26), fy - Math.round(52 * D));
        if (typeof g.strokeText === "function") {
          g.strokeStyle = "#060c1a";
          g.lineWidth = Math.max(2, Math.round(4 * D));
          g.strokeText(B.superName, fx, ty, Math.round(cw * 0.6));
        }
        g.fillStyle = "#5ef2ff";
        g.fillText(B.superName, fx, ty, Math.round(cw * 0.6));
      }
      g.restore();
    }
  }
}
function mgDrawCombatCallouts(g, R, w, h, D) {
  const B = MG.brawler, st = MG.stage;
  if (!g || !B || !B.active) return;
  const cw = (g.canvas && g.canvas.width) || Math.round(w * D);
  const ch = (g.canvas && g.canvas.height) || Math.round(h * D);
  const rm = mgRM();
  // Floating world popups (COUNTER!, PARRY!, BEAT PARRY!, THROW!, SUPER CANCEL!, CLASH!)
  if (st && R && R.V && Array.isArray(B.popups) && B.popups.length && typeof g.fillText === "function") {
    const k = st.k || 1, V = R.V, stX = (st.W || 320) / 320;
    const fpx = Math.max(10, Math.round(Math.min(16, w * 0.019) * D));
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.imageSmoothingEnabled = false;
    g.textAlign = "center";
    g.textBaseline = "middle";
    for (let i = 0; i < B.popups.length; i++) {
      const p = B.popups[i];
      const prog = Math.max(0, Math.min(1, p.tick / Math.max(1, p.dur)));
      const lift = rm ? 0 : prog * 26;
      const px = Math.round(((st.W / 2 - MG.cam.x * k - V.left) * V.s + p.wx * stX * V.s) * D);
      const py = Math.round((V.floor - MG.cam.y * k * V.s + (p.wy - lift) * stX * V.s) * D);
      const cx = Math.max(Math.round(52 * D), Math.min(cw - Math.round(52 * D), px));
      const cy = Math.max(Math.round(64 * D), Math.min(ch - Math.round(48 * D), py));
      const scFpx = Math.max(9, Math.round(fpx * (p.scale || 1) * (p.tick < 5 && !rm ? 1.18 : 1)));
      g.globalAlpha = prog > 0.72 ? Math.max(0.05, (1 - prog) / 0.28) : 1;
      g.font = `bold ${scFpx}px Consolas,monospace`;
      if (typeof g.strokeText === "function") {
        g.strokeStyle = "#060c1a";
        g.lineWidth = Math.max(2, Math.round(3.5 * D));
        g.strokeText(p.text, cx, cy, Math.round(cw * 0.44));
      }
      g.fillStyle = p.color || "#ffd166";
      g.fillText(p.text, cx, cy, Math.round(cw * 0.44));
    }
    g.restore();
  }
  // Bold arcade side Combo Counter (P1 left / P2 right)
  const cds = Array.isArray(B.comboDisplay) ? B.comboDisplay : [];
  const { safeTopY } = mgHudSafeBounds(g, D);
  const uiScale = Math.max(0.55, Math.min(1.2, w / 960)) * D;
  for (const side of [0, 1]) {
    const cd = cds[side];
    if (!cd || cd.count < 2 || cd.ticks <= 0 || typeof g.fillText !== "function") continue;
    const isLeft = side === 0;
    const fade = cd.ticks < 16 ? Math.max(0.1, cd.ticks / 16) : 1;
    const bump = !rm && cd.pop > 0 ? (1 + (cd.pop / 10) * 0.25) : 1;
    const padX = Math.round(14 * uiScale);
    const labShift = (B.mode === "training" && B.trainingHud && side === 0);
    const labY0 = w < 640 ? 84 : 74;
    const y0 = Math.round(safeTopY + (labShift ? (labY0 + 22) : 68) * uiScale);
    const numFpx = Math.max(18, Math.round(28 * uiScale * bump));
    const subFpx = Math.max(9, Math.round(10.5 * uiScale));
    const flavor = cd.count >= 8 ? "UNREAL!" : cd.count >= 5 ? "STYLISH!" : cd.count >= 3 ? "GREAT!" : "NICE!";
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.imageSmoothingEnabled = false;
    g.globalAlpha = fade;
    g.textAlign = isLeft ? "left" : "right";
    g.textBaseline = "top";
    const ax = isLeft ? (labShift ? Math.round((12 + 86) * uiScale) : padX) : cw - padX;
    g.font = `bold ${numFpx}px Consolas,monospace`;
    const numTxt = `${cd.count} HIT${cd.count === 1 ? "" : "S"}!`;
    if (typeof g.strokeText === "function") {
      g.strokeStyle = "#060c1a";
      g.lineWidth = Math.max(2, Math.round(4 * D));
      g.strokeText(numTxt, ax, y0);
    }
    g.fillStyle = isLeft ? "#5ef2ff" : "#ff4fd8";
    g.fillText(numTxt, ax, y0);
    g.font = `bold ${subFpx}px Consolas,monospace`;
    const subTxt = `${cd.dmg || 0} DMG · ${flavor}`;
    if (typeof g.strokeText === "function") {
      g.strokeStyle = "#060c1a";
      g.lineWidth = Math.max(2, Math.round(3 * D));
      g.strokeText(subTxt, ax, y0 + numFpx + Math.round(2 * uiScale));
    }
    g.fillStyle = "#ffd166";
    g.fillText(subTxt, ax, y0 + numFpx + Math.round(2 * uiScale));
    g.restore();
  }
}
function mgDrawVsSplash(g, w, h, D, now, st) {
  const vs = MG.vsSplash;
  if (!g || !vs || !vs.active) return;
  const elapsed = now - vs.born;
  if (elapsed < 0 || elapsed >= vs.dur) { vs.active = false; MG.dirty = true; return; }
  const cw = (g.canvas && g.canvas.width) || Math.round(w * D);
  const ch = (g.canvas && g.canvas.height) || Math.round(h * D);
  const rm = mgRM();
  let env = 1;
  if (elapsed < 160) env = Math.max(0.15, elapsed / 160);
  else if (elapsed > vs.dur - 300) env = Math.max(0, (vs.dur - elapsed) / 300);
  const slide = rm ? 0 : Math.round((1 - Math.min(1, elapsed / 220)) * 36 * D);
  const p0 = mgCharPortrait(0, { size: "large" });
  const p1 = mgCharPortrait(1, { size: "large" });
  const boxH = Math.max(54, Math.min(Math.round(ch * 0.44), Math.round(140 * D)));
  const boxW = Math.max(64, Math.min(Math.round(cw * 0.36), Math.round(180 * D)));
  const hasSub = !!(vs.p1Sub || vs.p2Sub);
  const portraitMode = ch > cw * 1.15;
  const topY = Math.max(Math.round(14 * D), Math.round((ch - boxH) * (portraitMode && MG.brawler?.mode === "exhibition" ? 0.34 : 0.5)));
  const p1X = Math.max(Math.round(12 * D), Math.round(cw * 0.08)) - slide;
  const p2X = Math.min(cw - boxW - Math.round(12 * D), Math.round(cw * 0.92 - boxW)) + slide;
  const bandTop = Math.max(0, topY - Math.round(18 * D)), bandH = Math.min(ch - bandTop, boxH + Math.round((hasSub ? 62 : 46) * D));
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.imageSmoothingEnabled = false;
  g.globalAlpha = Math.max(0.05, Math.min(1, env));
  if (typeof g.fillRect === "function") {
    g.fillStyle = "rgba(6,10,24,0.82)";
    g.fillRect(0, bandTop, cw, bandH);
    if (!rm) {
      const scanOff = Math.round((elapsed * 0.25) % Math.max(16, Math.round(36 * D)));
      g.fillStyle = "rgba(94,242,255,0.08)";
      for (let sl = -scanOff; sl < cw; sl += Math.max(18, Math.round(36 * D))) {
        g.fillRect(sl, bandTop + Math.round(4 * D), Math.max(2, Math.round(3 * D)), Math.max(4, bandH - Math.round(8 * D)));
      }
    }
    g.fillStyle = "#42f5ff";
    g.fillRect(0, bandTop, Math.round(cw / 2), Math.max(2, Math.round(3 * D)));
    g.fillStyle = "#ff4fd8";
    g.fillRect(Math.round(cw / 2), bandTop, cw - Math.round(cw / 2), Math.max(2, Math.round(3 * D)));
    g.fillStyle = "#ffd166";
    g.fillRect(0, bandTop + bandH - Math.max(2, Math.round(3 * D)), cw, Math.max(2, Math.round(3 * D)));
  }
  const drawSide = (port, bx, name, sub, borderCol, align) => {
    if (typeof g.fillRect === "function") {
      g.fillStyle = "rgba(10,16,36,0.92)";
      g.fillRect(bx, topY, boxW, boxH);
    }
    if (typeof g.strokeRect === "function") {
      g.strokeStyle = borderCol;
      g.lineWidth = Math.max(2, Math.round(2 * D));
      g.strokeRect(bx + 0.5, topY + 0.5, boxW - 1, boxH - 1);
    }
    if (port && port.canvas && typeof g.drawImage === "function") {
      const pad = Math.round(4 * D), aw = Math.max(1, boxW - pad * 2), ah = Math.max(1, boxH - pad * 2);
      const pw = Math.max(1, port.w || port.canvas.width), ph = Math.max(1, port.h || port.canvas.height);
      const sc = Math.min(aw / pw, ah / ph);
      const dw = Math.max(1, Math.round(pw * sc)), dh = Math.max(1, Math.round(ph * sc));
      const dx = Math.round(bx + pad + (aw - dw) / 2), dy = Math.round(topY + pad + (ah - dh) / 2);
      g.save();
      g.imageSmoothingEnabled = false;
      if (align === "right" && port.source === "9000,1") {
        g.translate(dx + dw, dy);
        g.scale(-1, 1);
        g.drawImage(port.canvas, 0, 0, dw, dh);
      } else {
        g.drawImage(port.canvas, dx, dy, dw, dh);
      }
      mgLogBlit(g, sc, "vscard");
      g.restore();
    }
    const lbl = String(name || "").toUpperCase();
    const fnt = mgPickMotifFont("name");
    const ny = topY + boxH + Math.round(14 * D);
    const nx = align === "right" ? bx + boxW - Math.round(4 * D) : bx + Math.round(4 * D);
    let drew = false;
    if (fnt) {
      const res = mugenDrawBitmapText(g, fnt, lbl, nx, ny, { scale: Math.max(1, Math.round(1.4 * D)), align, baseline: "middle", maxWidth: boxW });
      drew = !!(res && res.drawnCount >= Math.min(3, lbl.replace(/\s+/g, "").length));
    }
    if (!drew && typeof g.fillText === "function") {
      g.font = `bold ${Math.max(11, Math.round(13 * D))}px Consolas,monospace`;
      g.fillStyle = "#ffffff";
      g.textAlign = align;
      g.textBaseline = "middle";
      g.fillText(lbl, nx, ny, boxW);
    }
    if (sub && typeof g.fillText === "function") {
      const subMax = Math.max(40, boxW - Math.round(8 * D));
      const sy = ny + Math.round(13 * D);
      g.font = `bold ${Math.max(8, Math.round(9.5 * D))}px Consolas,monospace`;
      g.textAlign = align;
      g.textBaseline = "middle";
      if (typeof g.strokeText === "function") {
        g.strokeStyle = "rgba(6,10,24,0.92)";
        g.lineWidth = Math.max(2, Math.round(3 * D));
        g.strokeText(String(sub).toUpperCase(), nx, sy, subMax);
      }
      g.fillStyle = borderCol;
      g.fillText(String(sub).toUpperCase(), nx, sy, subMax);
    }
  };
  drawSide(p0, p1X, vs.p1Name || MG.chars[0]?.name || "PLAYER 1", vs.p1Sub || "", "#42f5ff", "left");
  drawSide(p1, p2X, vs.p2Name || MG.chars[1]?.name || "PLAYER 2", vs.p2Sub || "", "#ff4fd8", "right");
  const vsFont = mgPickMotifFont("combo") || mgPickMotifFont("timer");
  const cx = Math.round(cw / 2), cy = Math.round(topY + boxH / 2);
  let drewVs = false;
  if (vsFont) {
    const rVs = mugenDrawBitmapText(g, vsFont, "VS", cx, cy, { scale: Math.max(1, Math.round(2 * D)), align: "center", baseline: "middle", maxWidth: Math.round(cw * 0.22) });
    drewVs = !!(rVs && rVs.drawnCount >= 2);
  }
  if (!drewVs && typeof g.fillText === "function") {
    g.font = `bold ${Math.max(22, Math.round(32 * D))}px Consolas,monospace`;
    g.textAlign = "center"; g.textBaseline = "middle";
    if (typeof g.strokeText === "function") { g.strokeStyle = "#060c1a"; g.lineWidth = Math.max(2, Math.round(4 * D)); g.strokeText("VS", cx, cy); }
    g.fillStyle = "#ffd166";
    g.fillText("VS", cx, cy);
  }
  if (vs.stageName && typeof g.fillText === "function") {
    const stLbl = "STAGE: " + vs.stageName.toUpperCase();
    const stY = Math.min(ch - Math.round(12 * D), bandTop + bandH + Math.round(12 * D));
    const stMax = Math.round(cw * 0.9);
    g.font = `bold ${Math.max(10, Math.round(11 * D))}px Consolas,monospace`;
    g.textAlign = "center"; g.textBaseline = "middle";
    if (typeof g.strokeText === "function") { g.strokeStyle = "rgba(6,10,24,0.92)"; g.lineWidth = Math.max(2, Math.round(3 * D)); g.strokeText(stLbl, cx, stY, stMax); }
    g.fillStyle = "#b8d4ff";
    g.fillText(stLbl, cx, stY, stMax);
  }
  g.restore();
}
function mgCharIdentityTag(ch) {
  const s = ((ch && ch.name ? ch.name : "") + " " + (ch && ch.id ? ch.id : "")).toLowerCase();
  if (/ryu/.test(s)) return "ryu";
  if (/girl|kfg/.test(s)) return "kfg";
  if (/kfm|kung\s*fu\s*man/.test(s)) return "kfm";
  return "other";
}
function mgPickRivalDialogue(ch0, ch1, opts) {
  const o = opts && typeof opts === "object" ? opts : {};
  const p1Name = String(o.p1Name || ch0?.name || "PLAYER 1").trim().slice(0, 32);
  const p2Name = String(o.p2Name || ch1?.name || "PLAYER 2").trim().slice(0, 32);
  const stageLabel = String(o.stageLabel || MG.stage?.name || "DAYAMP ARENA").trim().slice(0, 44);
  const t0 = mgCharIdentityTag(ch0), t1 = mgCharIdentityTag(ch1);
  const stIdx = Number.isFinite(+o.stageIdx) ? Math.max(0, +o.stageIdx | 0) : (MG.brawler?.arcade?.stageIdx || 0);
  const tot = Number.isFinite(+o.totalStages) ? Math.max(1, +o.totalStages | 0) : (MG.brawler?.arcade?.totalStages || 1);
  const isBoss = tot > 1 && stIdx >= tot - 1;
  let title = isBoss ? "ARCADE GRAND FINALS · RIVAL SHOWDOWN" : `ARCADE STAGE ${stIdx + 1}/${tot} · RIVAL ENCOUNTER`;
  let line1 = `Step up, ${p2Name}. Show me everything your style has!`;
  let line2 = `No holding back on ${stageLabel}, ${p1Name} — bring the fight!`;
  if (t0 === t1 && t0 !== "other") {
    title = `MIRROR CLASH · ECHOES OF ${p1Name.toUpperCase()}`;
    line1 = t0 === "ryu" ? "A phantom of my own fists? I will shatter every illusion!" : "Someone copied my stance? Let's test whose rhythm hits harder!";
    line2 = "Two styles collide — only one true technique leaves standing!";
  } else if ((t0 === "ryu" && t1 === "kfm") || (t0 === "kfm" && t1 === "ryu")) {
    title = isBoss ? "DESTINY MATCH · WAY OF THE WARRIOR" : "CROSSOVER RIVALRY · HADOUKEN MEETS KUNG FU PALM";
    line1 = t0 === "ryu" ? "Your spirit is sharp, Kung Fu Man. Meet my Hadouken head-on!" : "A traveling martial artist? Let me test my Kung Fu Palm against your fireball!";
    line2 = t0 === "ryu" ? "Master that Palm strike, and show me your resolve!" : "This dojo has waited for a true challenger!";
  } else if ((t0 === "kfg" && t1 === "kfm") || (t0 === "kfm" && t1 === "kfg")) {
    title = "DOJO SPARRING · MASTER VS APPRENTICE";
    line1 = t0 === "kfg" ? "Don't go easy on me today, Sensei — watch my parry!" : "Show me how crisp your footwork and Just-Guard have become!";
    line2 = t0 === "kfg" ? "Time to prove I'm ready for the main event!" : "First strike lands on the beat!";
  } else if ((t0 === "ryu" && t1 === "kfg") || (t0 === "kfg" && t1 === "ryu")) {
    title = "ARCADE EXHIBITION · PARRY MASTER SHOWCASE";
    line1 = t0 === "ryu" ? "Impressive focus! Let's trade parries and see who breaks through!" : "Wait till you see what a clean Beat Parry does to a Shoryuken!";
    line2 = "Lock your guard, read the beat, and strike!";
  } else if (isBoss) {
    line1 = `All roads lead to ${stageLabel}. One match decides the crown!`;
    line2 = `Give me your finest combo, ${p1Name} — no regrets!`;
  }
  return { title, line1, line2, p1Name, p2Name, stageLabel };
}
function mgPickVictoryQuote(winCh, loseCh, opts) {
  const o = opts && typeof opts === "object" ? opts : {};
  const qs = Array.isArray(winCh?.quotes) ? winCh.quotes.filter(q => typeof q === "string" && q.trim()) : [];
  if (qs.length) {
    const salt = Math.abs(Math.round(Number(o.salt ?? MG.brawler?.tick ?? 0))) >>> 0;
    return qs[salt % qs.length];
  }
  const tag = mgCharIdentityTag(winCh);
  const foe = String(loseCh?.name || "challenger").trim();
  if (tag === "ryu") return `The answer lies in the heart of battle. Sharpen your spirit, ${foe}!`;
  if (tag === "kfg") return `Whew! Clean parry and a crisp finish — wanna run another set, ${foe}?`;
  if (tag === "kfm") return `You must defeat Tu Shou to stand a chance, ${foe}!`;
  return `Victory sealed! Keep pushing your combos on the beat, ${foe}!`;
}
function mgTriggerCutscene(opts) {
  const o = opts && typeof opts === "object" ? opts : {};
  const ch0 = MG.chars[0], ch1 = MG.chars[1];
  const B = MG.brawler;
  const kind = ["rival", "victory", "arcade_clear"].includes(o.kind) ? o.kind : "rival";
  const winner = o.winner === 1 ? 1 : o.winner === 0 ? 0 : -1;
  const dlg = mgPickRivalDialogue(ch0, ch1, o);
  let quote = String(o.quote || "").replace(/[\x00-\x1f\x7f<>]/g, " ").trim().slice(0, 140);
  if ((kind === "victory" || kind === "arcade_clear") && !quote) {
    const winCh = winner === 1 ? ch1 : ch0;
    const loseCh = winner === 1 ? ch0 : ch1;
    quote = mgPickVictoryQuote(winCh, loseCh, { salt: o.salt ?? ((B?.tick || 0) + (B?.round || 1)) });
  }
  if (MG.vsSplash) MG.vsSplash.active = false;
  MG.cutscene = {
    active: true,
    kind,
    born: Number.isFinite(+o.now) ? +o.now : (MG.lastPaintMs > 0 ? MG.lastPaintMs : (typeof performance !== "undefined" ? performance.now() : Date.now())),
    dur: Math.max(800, Math.min(8000, Number(o.dur) || (kind === "rival" ? 2900 : 3400))),
    p1Name: dlg.p1Name,
    p2Name: dlg.p2Name,
    title: String(o.title || (kind === "arcade_clear" ? "ARCADE TOURNAMENT CONQUERED!" : kind === "victory" ? `${(winner === 1 ? dlg.p2Name : dlg.p1Name).toUpperCase()} VICTORY QUOTE` : dlg.title)).slice(0, 64),
    line1: String(o.line1 || dlg.line1).slice(0, 140),
    line2: String(o.line2 || dlg.line2).slice(0, 140),
    quote,
    stageLabel: dlg.stageLabel,
    winner,
    arcadeClear: !!o.arcadeClear || kind === "arcade_clear",
    stats: String(o.stats || "").slice(0, 72)
  };
  MG.dirty = true;
  return Object.assign({}, MG.cutscene);
}
function mgDismissCutscene() {
  if (MG.cutscene) MG.cutscene.active = false;
  MG.dirty = true;
}
function mgWrapText(g, text, maxW, maxLines) {
  const words = String(text || "").split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const lines = [];
  let cur = words[0];
  const measure = s => (typeof g.measureText === "function" ? g.measureText(s).width : s.length * 7);
  for (let i = 1; i < words.length; i++) {
    const nxt = cur + " " + words[i];
    if (measure(nxt) <= maxW) {
      cur = nxt;
    } else {
      lines.push(cur);
      if (lines.length >= (maxLines || 3)) return lines;
      cur = words[i];
    }
  }
  if (cur && lines.length < (maxLines || 3)) lines.push(cur);
  return lines;
}
function mgDrawCutscene(g, w, h, D, now) {
  const cs = MG.cutscene;
  if (!g || !cs || !cs.active) return;
  let rawElapsed = now - cs.born;
  if (rawElapsed < -200) { cs.born = now; rawElapsed = 0; }
  const elapsed = Math.max(0, rawElapsed);
  if (elapsed >= cs.dur) { cs.active = false; MG.dirty = true; return; }
  const cw = (g.canvas && g.canvas.width) || Math.round(w * D);
  const ch = (g.canvas && g.canvas.height) || Math.round(h * D);
  const rm = mgRM();
  let env = 1;
  if (!rm && elapsed < 120) env = Math.max(0.92, 0.92 + 0.08 * (elapsed / 120));
  else if (!rm && elapsed > cs.dur - 260) env = Math.max(0, (cs.dur - elapsed) / 260);
  const portraitMode = ch > cw * 1.15;
  const cardW = Math.min(Math.round(cw * 0.94), Math.round(740 * D));
  const cardH = Math.min(Math.round(ch * (portraitMode ? 0.26 : 0.56)), Math.round((portraitMode ? 204 : 178) * D));
  const cardX = Math.round((cw - cardW) / 2);
  const cardY = portraitMode ? Math.round(ch * 0.148) : Math.max(Math.round(58 * D), Math.round(ch - cardH - 64 * D));
  const p0 = mgCharPortrait(0, { size: "large" });
  const p1 = mgCharPortrait(1, { size: "large" });
  const drawPort = (port, bx, by, bw, bh, col, flipX) => {
    if (typeof g.fillRect === "function") {
      g.fillStyle = "rgba(12,18,40,0.95)";
      g.fillRect(bx, by, bw, bh);
    }
    if (typeof g.strokeRect === "function") {
      g.strokeStyle = col;
      g.lineWidth = Math.max(1.5, Math.round(2 * D));
      g.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
    }
    if (port && port.canvas && typeof g.drawImage === "function") {
      const pad = Math.round(3 * D), aw = Math.max(1, bw - pad * 2), ah = Math.max(1, bh - pad * 2);
      const pw = Math.max(1, port.w || port.canvas.width), ph = Math.max(1, port.h || port.canvas.height);
      const sc = Math.min(aw / pw, ah / ph);
      const dw = Math.max(1, Math.round(pw * sc)), dh = Math.max(1, Math.round(ph * sc));
      const dx = Math.round(bx + pad + (aw - dw) / 2), dy = Math.round(by + pad + (ah - dh) / 2);
      g.save();
      g.imageSmoothingEnabled = false;
      if (flipX && port.source === "9000,1") {
        g.translate(dx + dw, dy);
        g.scale(-1, 1);
        g.drawImage(port.canvas, 0, 0, dw, dh);
      } else {
        g.drawImage(port.canvas, dx, dy, dw, dh);
      }
      mgLogBlit(g, sc, "cutscene");
      g.restore();
    }
  };
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.imageSmoothingEnabled = false;
  g.globalAlpha = Math.max(0.08, Math.min(1, env));
  if (typeof g.fillRect === "function") {
    g.fillStyle = "rgba(5,9,22,0.95)";
    g.fillRect(cardX, cardY, cardW, cardH);
    g.fillStyle = cs.kind === "arcade_clear" ? "#ffd166" : cs.winner === 1 ? "#ff4fd8" : "#42f5ff";
    g.fillRect(cardX, cardY, cardW, Math.max(2, Math.round(3 * D)));
    g.fillStyle = "#ffd166";
    g.fillRect(cardX, cardY + cardH - Math.max(2, Math.round(3 * D)), cardW, Math.max(2, Math.round(3 * D)));
  }
  if (typeof g.strokeRect === "function") {
    g.strokeStyle = "rgba(94,242,255,0.45)";
    g.lineWidth = Math.max(1, Math.round(1.5 * D));
    g.strokeRect(cardX + 0.5, cardY + 0.5, cardW - 1, cardH - 1);
  }
  const pad = Math.round((portraitMode ? 9 : 12) * D);
  const titleFpx = Math.max(10, Math.round(11.5 * D));
  const bodyFpx = Math.max(10, Math.round((portraitMode ? 11 : 12) * D));
  if (typeof g.fillText === "function") {
    g.font = `bold ${titleFpx}px Consolas,monospace`;
    g.fillStyle = "#ffd166";
    g.textAlign = "left";
    g.textBaseline = "top";
    g.fillText(cs.title, cardX + pad, cardY + pad, cardW - pad * 2);
  }
  const contentY = cardY + pad + titleFpx + Math.round((portraitMode ? 6 : 8) * D);
  const contentH = Math.max(36, cardH - (contentY - cardY) - pad - Math.round(14 * D));
  const portSz = Math.max(44, Math.min(portraitMode ? Math.round(62 * D) : Math.round(92 * D), contentH));
  if (cs.kind === "rival") {
    drawPort(p0, cardX + pad, contentY, portSz, portSz, "#42f5ff", false);
    drawPort(p1, cardX + cardW - pad - portSz, contentY, portSz, portSz, "#ff4fd8", true);
    const tx = cardX + pad + portSz + Math.round(10 * D);
    const tw = Math.max(60, cardW - (pad + portSz) * 2 - Math.round(20 * D));
    if (typeof g.fillText === "function") {
      g.font = `bold ${bodyFpx}px "Segoe UI",Tahoma,sans-serif`;
      g.textAlign = "left";
      g.textBaseline = "top";
      g.fillStyle = "#7cf6ff";
      let ly = contentY;
      for (const ln of mgWrapText(g, `${cs.p1Name}: "${cs.line1}"`, tw, portraitMode ? 3 : 2)) {
        g.fillText(ln, tx, ly, tw);
        ly += bodyFpx + Math.round(4 * D);
      }
      ly += Math.round(6 * D);
      g.fillStyle = "#ff9ee9";
      for (const ln of mgWrapText(g, `${cs.p2Name}: "${cs.line2}"`, tw, portraitMode ? 3 : 2)) {
        g.fillText(ln, tx, ly, tw);
        ly += bodyFpx + Math.round(4 * D);
      }
    }
  } else {
    const winSlot = cs.winner === 1 ? 1 : 0;
    const winPort = winSlot === 1 ? p1 : p0;
    const col = winSlot === 1 ? "#ff4fd8" : "#42f5ff";
    drawPort(winPort, cardX + pad, contentY, portSz, portSz, col, winSlot === 1);
    const tx = cardX + pad + portSz + Math.round(12 * D);
    const tw = Math.max(60, cardW - pad * 2 - portSz - Math.round(12 * D));
    if (typeof g.fillText === "function") {
      g.font = `bold ${Math.max(12, Math.round(13.5 * D))}px "Segoe UI",Tahoma,sans-serif`;
      g.textAlign = "left";
      g.textBaseline = "top";
      g.fillStyle = "#eef6ff";
      let qy = contentY + Math.round(4 * D);
      for (const ln of mgWrapText(g, `"${cs.quote}"`, tw, 3)) {
        g.fillText(ln, tx, qy, tw);
        qy += Math.round(16 * D);
      }
      if (cs.stats) {
        g.font = `bold ${Math.max(9.5, Math.round(10.5 * D))}px Consolas,monospace`;
        g.fillStyle = "#5effa8";
        g.fillText(cs.stats, tx, qy + Math.round(6 * D), tw);
      }
    }
  }
  if (typeof g.fillText === "function") {
    g.font = `bold ${Math.max(8.5, Math.round(9.5 * D))}px Consolas,monospace`;
    g.fillStyle = "#9eb4dc";
    g.textAlign = "right";
    g.textBaseline = "bottom";
    g.fillText(cs.stageLabel + " · [ATTACK / ESC TO SKIP]", cardX + cardW - pad, cardY + cardH - Math.round(6 * D), cardW - pad * 2);
  }
  g.restore();
}
/** Strictly data-only Screenpack / Motif parser (fight.def / system.def + .sff + .snd + fightfx + .fnt) */
async function mgParseMotif(spec) {
  const W = [];
  const warn = s => { if (W.length < 200) W.push(s); };
  const empty = () => ({
    ok: false, name: "", author: "", localcoord: [320, 240], ver: 0,
    spriteCount: 0, paletteCount: 0, accentColors: [], previewSprites: [],
    sndCount: 0, sounds: new Map(), roundSnds: {}, fightFx: null, fightFxCount: 0, fonts: [], fontCount: 0, warnings: W
  });
  if (!spec || typeof spec !== "object") { warn("motif: invalid spec"); return empty(); }
  const budget = { deadline: performance.now() + MUGEN_LIMITS.budgetMs, pixels: 0, bytes: 0 };
  const fileMap = new Map();
  const addFile = (rawRel, blob) => {
    const rel = mgSafeRel(rawRel, W, "motif file");
    if (rel && blob) fileMap.set(rel.toLowerCase(), { rel, blob });
  };
  if (spec.files instanceof Map) { for (const [k, v] of spec.files) addFile(k, v); }
  else if (Array.isArray(spec.files)) { for (const f of spec.files) if (f && f.rel) addFile(f.rel, f.blob || f.bytes); }
  const findFile = cands => {
    for (const c of cands) {
      if (!c) continue;
      const k = String(c).replace(/\\/g, "/").toLowerCase();
      if (fileMap.has(k)) return fileMap.get(k);
    }
    return null;
  };
  const findCaseInsensitive = (dir, relPath, extRe) => {
    if (relPath) {
      const hit = findFile(mgSprCands(dir, relPath));
      if (hit) return hit;
      const base = relPath.split("/").pop().toLowerCase();
      for (const v of fileMap.values()) {
        if ((!extRe || extRe.test(v.rel)) && v.rel.split("/").pop().toLowerCase() === base) return v;
      }
      return null;
    }
    for (const v of fileMap.values()) if (extRe && extRe.test(v.rel)) return v;
    return null;
  };
  let defEntry = spec.def ? findCaseInsensitive("", spec.def, /\.def$/i) : null;
  if (!defEntry) {
    const defs = [...fileMap.values()].filter(v => /\.def$/i.test(v.rel));
    defEntry = defs.find(v => /(?:^|\/)fight\.def$/i.test(v.rel))
      || defs.find(v => /(?:^|\/)system\.def$/i.test(v.rel))
      || defs[0] || null;
  }
  const out = empty();
  out.name = String(spec.name || "").replace(/[^\x20-\x7e]/g, "").trim().slice(0, 80);
  try {
    let rawSff = null, rawSnd = null, rawFxSff = null, rawFxAir = null, fxScale = 1;
    let sffRel = null, sndRel = null, fxSffRel = null, fxAirRel = null, defDir = "";
    const rawFonts = [];
    const readInfoAndFiles = async (ent, dirHint) => {
      const bytes = await mgReadBlobBytes(ent.blob, MUGEN_LIMITS.defBytes, budget);
      const secs = mugenSections(new TextDecoder("latin1").decode(bytes));
      const info = { name: "", author: "", localcoord: null };
      let sffK = "", sndK = "", fxSffK = "", fxAirK = "", fScale = 1;
      const fontRefs = [], roundSnds = {};
      const rKeyMap = [
        ["round1.snd", "round1"], ["round2.snd", "round2"], ["round3.snd", "round3"],
        ["round.final.snd", "final"], ["round.default.snd", "default"],
        ["fight.snd", "fight"], ["ko.snd", "ko"], ["dko.snd", "dko"], ["to.snd", "to"],
        ["p1.win.snd", "win"], ["p1.perfect.snd", "perfect"], ["draw.snd", "draw"]
      ];
      for (const s of secs) {
        const K = k => s.keys.get(k);
        if (s.name === "info") {
          info.name = mugenStr(K("name"));
          info.author = mugenStr(K("author"));
          if (s.keys.has("localcoord")) {
            info.localcoord = mugenNums(K("localcoord"), 2, [320, 240]).map((v, i) => Math.max(64, Math.min(4096, Math.round(v) || (i ? 240 : 320))));
          }
        } else if (s.name === "files") {
          sffK = mugenStr(K("sff") || K("spr") || K("fightfx.sff"));
          sndK = mugenStr(K("snd") || K("sound"));
          fxSffK = mugenStr(K("fightfx.sff"));
          fxAirK = mugenStr(K("fightfx.air"));
          for (let fi = 1; fi <= 9; fi++) {
            const fv = mugenStr(K("font" + fi));
            if (fv) fontRefs.push({ key: "font" + fi, rel: fv, dir: dirHint || "" });
          }
        } else if (s.name === "fightfx") {
          if (s.keys.has("scale")) fScale = Math.max(0.25, Math.min(8, mugenNums(K("scale"), 1, [1])[0] || 1));
        } else if (s.name === "round") {
          for (const [iniK, roleK] of rKeyMap) {
            if (!s.keys.has(iniK)) continue;
            const pair = mugenNums(K(iniK), 2, [NaN, NaN]);
            if (Number.isFinite(pair[0]) && Number.isFinite(pair[1])) {
              roundSnds[roleK] = Math.round(pair[0]) + "," + Math.round(pair[1]);
            }
          }
        }
      }
      return { info, sffK, sndK, fxSffK, fxAirK, fScale, fontRefs, roundSnds };
    };
    if (defEntry) {
      defDir = defEntry.rel.includes("/") ? defEntry.rel.slice(0, defEntry.rel.lastIndexOf("/") + 1) : "";
      const parsed = await readInfoAndFiles(defEntry, defDir);
      if (parsed.info.name) out.name = parsed.info.name;
      if (parsed.info.author) out.author = parsed.info.author;
      if (parsed.info.localcoord) out.localcoord = parsed.info.localcoord;
      rawSff = parsed.sffK;
      rawSnd = parsed.sndK;
      rawFxSff = parsed.fxSffK;
      rawFxAir = parsed.fxAirK;
      fxScale = parsed.fScale || 1;
      for (const fr of parsed.fontRefs) rawFonts.push(fr);
      Object.assign(out.roundSnds, parsed.roundSnds || {});
      if (!/(?:^|\/)system\.def$/i.test(defEntry.rel)) {
        const sysDef = [...fileMap.values()].find(v => /(?:^|\/)system\.def$/i.test(v.rel));
        if (sysDef) {
          const sysDir = sysDef.rel.includes("/") ? sysDef.rel.slice(0, sysDef.rel.lastIndexOf("/") + 1) : "";
          const sysParsed = await readInfoAndFiles(sysDef, sysDir);
          if (!out.name && sysParsed.info.name) out.name = sysParsed.info.name;
          if (!out.author && sysParsed.info.author) out.author = sysParsed.info.author;
          if (!parsed.info.localcoord && sysParsed.info.localcoord) out.localcoord = sysParsed.info.localcoord;
          if (!rawFonts.length) for (const fr of sysParsed.fontRefs) rawFonts.push(fr);
        }
      }
      if (rawSff) sffRel = mgSafeRel(rawSff, W, "motif [Files] sff");
      if (rawSnd) sndRel = mgSafeRel(rawSnd, W, "motif [Files] snd");
      if (rawFxSff) fxSffRel = mgSafeRel(rawFxSff, W, "motif [Files] fightfx.sff");
      if (rawFxAir) fxAirRel = mgSafeRel(rawFxAir, W, "motif [Files] fightfx.air");
    } else {
      warn("motif: no .def file found");
    }
    let sffEntry = null;
    if (sffRel) sffEntry = findCaseInsensitive(defDir, sffRel, /\.sff$/i);
    else if (!rawSff) sffEntry = findCaseInsensitive(defDir, "", /\.sff$/i);
    if (!sffEntry) {
      warn(rawSff ? `motif: sff "${rawSff}" not found` : "motif: no .sff file found");
    } else {
      const sffBytes = await mgReadBlobBytes(sffEntry.blob, MUGEN_LIMITS.charFileBytes, budget);
      budget.deadline = performance.now() + MUGEN_LIMITS.budgetMs;
      const sff = await mugenDecodeSff(sffBytes, W, budget);
      out.ver = sff.ver;
      out.spriteCount = sff.sprites.size;
      out.paletteCount = sff.palettes.length;
      out.accentColors = mgExtractAccentColors(sff.palettes, sff.sprites);
      const prioGroups = [0, 1, 2, 10, 40, 100, 200, 9000];
      const byGroup = new Map();
      for (const sp of sff.sprites.values()) {
        if (!byGroup.has(sp.g)) byGroup.set(sp.g, []);
        byGroup.get(sp.g).push(sp);
      }
      const chosen = [], seenKey = new Set();
      const pickSp = sp => {
        const key = sp.g + "," + sp.n;
        if (!seenKey.has(key) && chosen.length < 10) { seenKey.add(key); chosen.push(sp); }
      };
      for (const pg of prioGroups) { const arr = byGroup.get(pg); if (arr && arr[0]) pickSp(arr[0]); }
      for (const pg of prioGroups) { const arr = byGroup.get(pg); if (arr && arr[1]) pickSp(arr[1]); }
      for (const sp of sff.sprites.values()) { if (chosen.length >= 10) break; pickSp(sp); }
      for (const sp of chosen) {
        if (!(await mugenSpriteDecode(sp, W))) continue;
        const maxDim = 256;
        const sc = Math.max(sp.w, sp.h) > maxDim ? maxDim / Math.max(sp.w, sp.h) : 1;
        const ow = Math.max(1, Math.round(sp.w * sc)), oh = Math.max(1, Math.round(sp.h * sc));
        const thumb = document.createElement("canvas");
        thumb.width = ow; thumb.height = oh;
        const tg = thumb.getContext("2d");
        if (tg) {
          tg.imageSmoothingEnabled = false;
          const img = mugenSpriteImage(sp, true);
          if (sc === 1 && typeof tg.putImageData === "function") {
            tg.putImageData(img, 0, 0);
          } else {
            const tmp = document.createElement("canvas");
            tmp.width = sp.w; tmp.height = sp.h;
            const sg = tmp.getContext("2d");
            if (sg && typeof sg.putImageData === "function") sg.putImageData(img, 0, 0);
            if (typeof tg.drawImage === "function") tg.drawImage(tmp, 0, 0, ow, oh);
          }
        }
        let dataUrl = "";
        if (typeof thumb.toDataURL === "function") {
          try { dataUrl = thumb.toDataURL("image/png"); } catch (e) { dataUrl = ""; }
        }
        out.previewSprites.push({ key: sp.g + "," + sp.n, g: sp.g, n: sp.n, w: ow, h: oh, origW: sp.w, origH: sp.h, canvas: thumb, dataUrl });
        sp.d.idx = null; sp.d.rgba = null;
      }
    }
    let sndEntry = null;
    if (sndRel) sndEntry = findCaseInsensitive(defDir, sndRel, /\.snd$/i);
    else if (!rawSnd) sndEntry = findCaseInsensitive(defDir, "", /\.snd$/i);
    if (sndEntry) {
      try {
        const sndBytes = await mgReadBlobBytes(sndEntry.blob, MUGEN_LIMITS.sndFileBytes, budget);
        const snd = mugenDecodeSnd(sndBytes, W);
        out.sndCount = snd.count;
        out.sounds = snd.sounds;
      } catch (se) {
        warn("motif snd: " + (se && se.message || se));
      }
    }
    // Load fightfx.sff + fightfx.air if declared or bundled alongside fight.def
    const fxSffEnt = fxSffRel ? findCaseInsensitive(defDir, fxSffRel, /\.sff$/i) : findCaseInsensitive(defDir, "fightfx.sff", /fightfx\.sff$/i);
    const fxAirEnt = fxAirRel ? findCaseInsensitive(defDir, fxAirRel, /\.air$/i) : findCaseInsensitive(defDir, "fightfx.air", /fightfx\.air$/i);
    if (fxSffEnt && fxAirEnt) {
      try {
        const fxSffB = await mgReadBlobBytes(fxSffEnt.blob, MUGEN_LIMITS.charFileBytes, budget);
        const fxAirT = new TextDecoder("latin1").decode(await mgReadBlobBytes(fxAirEnt.blob, MUGEN_LIMITS.defBytes, budget));
        const fx = await mgLoadFightFx({ sffBytes: fxSffB, airText: fxAirT, scale: fxScale }, { store: false });
        if (fx && fx.ok) {
          out.fightFx = fx;
          out.fightFxCount = fx.actionCount;
        }
        if (fx && fx.warnings && fx.warnings.length) for (const fw of fx.warnings.slice(0, 8)) warn(fw);
      } catch (fe) {
        warn("motif fightfx: " + (fe && fe.message || fe));
      }
    }
    // Load Elecbyte .fnt (v1) & [FNT v2] fonts referenced by [Files] or bundled cleanly
    const seenFontEnts = new Set();
    const fontQueue = [];
    for (const fr of rawFonts) {
      const safeRel = mgSafeRel(fr.rel, W, "motif font");
      if (!safeRel) continue;
      const ent = findCaseInsensitive(fr.dir || defDir, safeRel, /\.(?:fnt|def)$/i)
        || findCaseInsensitive(defDir + "font/", safeRel, /\.(?:fnt|def)$/i);
      if (ent && !seenFontEnts.has(ent)) {
        seenFontEnts.add(ent);
        fontQueue.push({ ent, key: fr.key, dir: fr.dir || defDir });
      }
    }
    for (const ent of fileMap.values()) {
      if (fontQueue.length >= 6) break;
      if (/\.fnt$/i.test(ent.rel) && !seenFontEnts.has(ent)) {
        seenFontEnts.add(ent);
        fontQueue.push({ ent, key: "", dir: defDir });
      }
    }
    if (fontQueue.length < 6) {
      for (const ent of fileMap.values()) {
        if (fontQueue.length >= 6) break;
        if (!/\.def$/i.test(ent.rel) || seenFontEnts.has(ent)) continue;
        if (ent === defEntry && !spec.isFontDef) {
          try {
            const peek = new TextDecoder("latin1").decode(await mgReadBlobBytes(ent.blob, 4096, budget));
            if (!/^\s*\[fnt\s+v2\]/im.test(peek)) continue;
          } catch (e) { continue; }
        }
        seenFontEnts.add(ent);
        fontQueue.push({ ent, key: "", dir: defDir });
      }
    }
    const fontSffCache = new Map();
    for (const fq of fontQueue.slice(0, 6)) {
      try {
        if (/\.fnt$/i.test(fq.ent.rel)) {
          const fb = await mgReadBlobBytes(fq.ent.blob, 8 * 1024 * 1024, budget);
          const fnt = mugenDecodeFntV1(fb, W);
          if (fnt && fnt.ok) {
            fnt.name = fnt.name || fq.ent.rel.split("/").pop().replace(/\.fnt$/i, "");
            fnt.role = mgFntInferRole(fq.key, fq.ent.rel);
            out.fonts.push(fnt);
          }
        } else if (/\.def$/i.test(fq.ent.rel)) {
          const dt = new TextDecoder("latin1").decode(await mgReadBlobBytes(fq.ent.blob, MUGEN_LIMITS.defBytes, budget));
          if (!/^\s*\[fnt\s+v2\]/im.test(dt)) continue;
          let fSffRef = "";
          for (const sec of mugenSections(dt)) if (sec.name === "def" && sec.keys.has("file")) fSffRef = mugenStr(sec.keys.get("file"));
          const fDir = fq.ent.rel.includes("/") ? fq.ent.rel.slice(0, fq.ent.rel.lastIndexOf("/") + 1) : fq.dir;
          const sEnt = fSffRef ? (findCaseInsensitive(fDir, fSffRef, /\.sff$/i) || findCaseInsensitive(defDir, fSffRef, /\.sff$/i)) : null;
          let decodedSff = sEnt ? fontSffCache.get(sEnt) : null;
          if (sEnt && !decodedSff) {
            const sb = await mgReadBlobBytes(sEnt.blob, MUGEN_LIMITS.charFileBytes, budget);
            decodedSff = await mugenDecodeSff(sb, W, budget);
            fontSffCache.set(sEnt, decodedSff);
          }
          const fnt = await mugenDecodeFntV2(dt, decodedSff, W);
          if (fnt && fnt.ok) {
            fnt.name = fnt.name || fq.ent.rel.split("/").pop().replace(/\.def$/i, "");
            fnt.role = mgFntInferRole(fq.key, fq.ent.rel);
            out.fonts.push(fnt);
          }
        }
      } catch (fnte) {
        warn("motif font: " + (fnte && fnte.message || fnte));
      }
    }
    out.fontCount = out.fonts.length;
    if (!out.name) out.name = "M.U.G.E.N. Motif";
    out.ok = out.spriteCount > 0 || out.fightFxCount > 0 || out.fontCount > 0;
  } catch (e) {
    warn("motif: " + (e && e.message || e));
  }
  return out;
}

function mgHudSafeBounds(g, D) {
  let safeTopY = 6 * D;
  let exitBox = null;
  const botBoxes = [];
  if (g.canvas && g.canvas.id === "mgcv" && typeof document !== "undefined" && typeof document.querySelector === "function") {
    const hud = document.querySelector("#fs_hud.on:not(.dim)");
    if (hud && typeof hud.querySelector === "function") {
      const topBar = hud.querySelector(".fsh_top");
      const tr = topBar && typeof topBar.getBoundingClientRect === "function" ? topBar.getBoundingClientRect() : null;
      if (tr && tr.height > 0 && tr.bottom > tr.top) safeTopY = Math.max(safeTopY, Math.ceil(tr.bottom * D + 6 * D));
      const exEl = hud.querySelector(".fsh_exit");
      const er = exEl && typeof exEl.getBoundingClientRect === "function" ? exEl.getBoundingClientRect() : null;
      if (er && er.width > 0 && er.height > 0) {
        exitBox = [er.left * D - 4 * D, er.top * D - 4 * D, er.right * D + 4 * D, er.bottom * D + 4 * D];
        safeTopY = Math.max(safeTopY, Math.ceil(er.bottom * D + 6 * D));
      }
      const botEl = hud.querySelector(".fsh_bot");
      const br = botEl && typeof botEl.getBoundingClientRect === "function" ? botEl.getBoundingClientRect() : null;
      if (br && br.width > 0 && br.height > 0) botBoxes.push([br.left * D - 4 * D, br.top * D - 4 * D, br.right * D + 4 * D, br.bottom * D + 4 * D]);
    }
  }
  return { safeTopY, exitBox, botBoxes };
}

function mgDrawFightHud(g, w, h, D, now, audioCtx, st) {
  const style = MG.motifStyle;
  if (!style || style === "off" || !g) return;
  const cw = (g.canvas && g.canvas.width) || Math.round(w * D);
  const ch = (g.canvas && g.canvas.height) || Math.round(h * D);
  const { safeTopY } = mgHudSafeBounds(g, D);
  const bassRaw = Number(audioCtx && audioCtx.bass);
  const bass = Number.isFinite(bassRaw) ? Math.max(0, Math.min(1.5, bassRaw)) : 0;
  const customAcc = MG.motifData && Array.isArray(MG.motifData.accentColors) ? MG.motifData.accentColors : [];
  const themes = {
    cps2: { bg: "rgba(12,18,48,0.88)", border: "#ffd633", p1a: "#ffe44d", p1b: "#ff8800", p2a: "#ffe44d", p2b: "#ff8800", track: "#4e0b16", text: "#fff8d6", tagBg: "#b01828", tagFg: "#ffd633", badge: "KO" },
    cyber: { bg: "rgba(8,12,28,0.82)", border: "#3cf0ff", p1a: "#42f5ff", p1b: "#2563eb", p2a: "#ff55dc", p2b: "#9333ea", track: "rgba(255,255,255,0.10)", text: "#e6faff", tagBg: "rgba(18,24,54,0.92)", tagFg: "#5ef2ff", badge: "SYNC" },
    broadcast: { bg: "rgba(14,18,26,0.90)", border: "rgba(255,255,255,0.28)", p1a: "#22d3ee", p1b: "#0284c7", p2a: "#fb7185", p2b: "#e11d48", track: "rgba(255,255,255,0.12)", text: "#f8fafc", tagBg: "#0f172a", tagFg: "#e2e8f0", badge: "LIVE" },
    custom: {
      bg: "rgba(10,14,26,0.86)",
      border: customAcc[0] || "#38bdf8",
      p1a: customAcc[0] || "#38bdf8",
      p1b: customAcc[2] || customAcc[0] || "#0ea5e9",
      p2a: customAcc[1] || customAcc[0] || "#f472b6",
      p2b: customAcc[2] || customAcc[1] || "#db2777",
      track: "rgba(255,255,255,0.12)",
      text: "#f8fafc",
      tagBg: "rgba(12,16,32,0.92)",
      tagFg: customAcc[2] || "#ffd166",
      badge: "VS"
    }
  };
  const th = themes[style] || themes.cps2;
  const uiScale = Math.max(0.55, Math.min(1.25, w / 960)) * D;
  const padX = Math.round(12 * uiScale);
  const gap = Math.round(6 * uiScale);
  const portSz = Math.round(Math.max(24, Math.min(40, w * 0.042)) * D);
  const timerW = Math.round(44 * uiScale);
  const barW = Math.max(36, Math.floor((cw - padX * 2 - portSz * 2 - timerW - gap * 4) / 2));
  const barH = Math.round(14 * uiScale);
  const topY = Math.round(safeTopY + 2 * uiScale);
  const timerH = Math.round(portSz * 0.78);
  const timerX = Math.round((cw - timerW) / 2);
  const barY = Math.round(topY + (portSz - barH) * 0.25);
  const p1BarX = padX + portSz + gap;
  const p2BarX = timerX + timerW + gap;
  const p2PortX = p2BarX + barW + gap;
  const fitStr = (txt, maxW, fpx) => {
    const raw = String(txt || "");
    if (!raw) return "";
    const mw = s => (typeof g.measureText === "function" ? g.measureText(s).width : s.length * fpx * 0.6);
    if (mw(raw) <= maxW) return raw;
    let out = raw;
    while (out.length > 1 && mw(out + "…") > maxW) out = out.slice(0, -1);
    return out + "…";
  };
  const fillGrad = (x0, y0, x1, y1, cA, cB) => {
    if (typeof g.createLinearGradient === "function") {
      const gr = g.createLinearGradient(x0, y0, x1, y1);
      gr.addColorStop(0, cA); gr.addColorStop(1, cB);
      return gr;
    }
    return cA;
  };
  const drawPort = (slot, px, py, borderCol) => {
    g.fillStyle = th.bg;
    if (typeof g.fillRect === "function") g.fillRect(px, py, portSz, portSz);
    const port = mgCharPortrait(slot, { size: "small" });
    if (port && port.canvas && typeof g.drawImage === "function") {
      const pad = Math.max(1, Math.round(2 * D));
      g.drawImage(port.canvas, px + pad, py + pad, Math.max(1, portSz - pad * 2), Math.max(1, portSz - pad * 2));
    } else {
      g.fillStyle = th.text;
      g.font = `bold ${Math.max(8, Math.round(10 * uiScale))}px Consolas,monospace`;
      g.textAlign = "center"; g.textBaseline = "middle";
      if (typeof g.fillText === "function") g.fillText("P" + (slot + 1), px + portSz / 2, py + portSz / 2);
    }
    if (typeof g.strokeRect === "function") {
      g.strokeStyle = borderCol;
      g.lineWidth = Math.max(1, Math.round(1.5 * D));
      g.strokeRect(px + 0.5, py + 0.5, portSz - 1, portSz - 1);
    }
  };
  const B = MG.brawler && MG.brawler.active ? MG.brawler : null;
  const ch0 = MG.chars[0], ch1 = MG.chars[1];
  const pulse = Math.min(1, bass * 0.7);
  const p1Ratio = B
    ? Math.max(0, Math.min(1, B.f[0].hp / B.f[0].maxHp))
    : Math.max(0.78, Math.min(1, 0.92 + (ch0 && ch0.actNo !== ch0.sem.idle ? 0.08 : pulse * 0.08)));
  const p2Ratio = B
    ? Math.max(0, Math.min(1, B.f[1].hp / B.f[1].maxHp))
    : Math.max(0.78, Math.min(1, 0.92 + (ch1 && ch1.actNo !== ch1.sem.idle ? 0.08 : pulse * 0.08)));
  const p1RedRatio = B ? Math.max(p1Ratio, Math.min(1, B.f[0].redHp / B.f[0].maxHp)) : p1Ratio;
  const p2RedRatio = B ? Math.max(p2Ratio, Math.min(1, B.f[1].redHp / B.f[1].maxHp)) : p2Ratio;
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.imageSmoothingEnabled = false;
  drawPort(0, padX, topY, style === "cps2" ? th.border : th.p1a);
  drawPort(1, p2PortX, topY, style === "cps2" ? th.border : th.p2a);
  // HP / Beat Bars (P1 drains right-to-left toward center; P2 drains left-to-right toward center)
  for (const side of [0, 1]) {
    const bx = side === 0 ? p1BarX : p2BarX;
    const ratio = side === 0 ? p1Ratio : p2Ratio;
    const redR = side === 0 ? p1RedRatio : p2RedRatio;
    const fw = ratio <= 0 ? 0 : Math.max(2, Math.round(barW * ratio));
    const rw = redR <= 0 ? 0 : Math.max(2, Math.round(barW * redR));
    const fx = side === 0 ? bx + (barW - fw) : bx;
    const rx = side === 0 ? bx + (barW - rw) : bx;
    g.fillStyle = th.track;
    if (typeof g.fillRect === "function") g.fillRect(bx, barY, barW, barH);
    if (B && rw > fw && typeof g.fillRect === "function") {
      g.fillStyle = "#e11d48";
      g.fillRect(rx, barY + 1, rw, Math.max(1, barH - 2));
    }
    if (fw > 0 && typeof g.fillRect === "function") {
      const danger = !!(B && B.f[side].hp > 0 && B.f[side].hp <= 250);
      const dPulse = danger && !mgRM() && (Math.floor((now || 0) / 140) % 2 === 0);
      g.fillStyle = danger ? (dPulse ? "#ff9f43" : "#ff3b5c") : (side === 0 ? fillGrad(fx, barY, fx + fw, barY, th.p1a, th.p1b) : fillGrad(fx, barY, fx + fw, barY, th.p2a, th.p2b));
      g.fillRect(fx, barY + 1, fw, Math.max(1, barH - 2));
      g.fillStyle = `rgba(255,255,255,${(0.18 + pulse * 0.25).toFixed(2)})`;
      g.fillRect(fx, barY + 1, fw, Math.max(1, Math.round(barH * 0.28)));
    }
    if (typeof g.strokeRect === "function") {
      g.strokeStyle = th.border;
      g.lineWidth = Math.max(1, D);
      g.strokeRect(bx + 0.5, barY + 0.5, barW - 1, barH - 1);
    }
  }
  // Center Timer & Beat Energy Bar
  g.fillStyle = th.bg;
  if (typeof g.fillRect === "function") g.fillRect(timerX, topY, timerW, timerH);
  if (typeof g.strokeRect === "function") {
    g.strokeStyle = th.border;
    g.lineWidth = Math.max(1, Math.round(1.5 * D));
    g.strokeRect(timerX + 0.5, topY + 0.5, timerW - 1, timerH - 1);
  }
  const timerStr = B
    ? (B.mode === "training" ? "TR" : String(Math.max(0, Math.min(99, Math.ceil((B.timerFrames || 0) / 60)))).padStart(2, "0"))
    : "99";
  const timerFpx = Math.max(11, Math.round(16 * uiScale));
  const timerFont = mgPickMotifFont("timer");
  let drewBitmapTimer = false;
  if (timerFont && timerFont.ok) {
    const tScale = Math.max(0.4, Math.min(3, (timerH * 0.68) / Math.max(8, (timerFont.size && timerFont.size[1]) || 16)));
    const bRes = mugenDrawBitmapText(g, timerFont, timerStr, timerX + timerW / 2, topY + timerH * 0.54, { scale: tScale, align: "center", baseline: "middle", maxWidth: Math.max(12, timerW - 6) });
    drewBitmapTimer = !!(bRes && bRes.drawnCount >= timerStr.length);
  }
  if (!drewBitmapTimer) {
    g.font = `bold ${timerFpx}px Consolas,monospace`;
    g.fillStyle = th.tagFg;
    g.textAlign = "center"; g.textBaseline = "middle";
    if (typeof g.fillText === "function") g.fillText(B && B.mode === "training" ? "INF" : timerStr, timerX + timerW / 2, topY + timerH * 0.54);
  }
  const badgeFpx = Math.max(7, Math.round(8 * uiScale));
  g.font = `bold ${badgeFpx}px Consolas,monospace`;
  g.fillStyle = th.tagBg;
  if (typeof g.fillRect === "function") g.fillRect(timerX + 4, topY - Math.round(4 * uiScale), timerW - 8, Math.round(9 * uiScale));
  g.fillStyle = th.tagFg;
  g.textAlign = "center"; g.textBaseline = "middle";
  if (typeof g.fillText === "function") g.fillText(B ? (B.rhythmBonus ? "BEAT" : "KO") : th.badge, timerX + timerW / 2, topY);
  // Beat energy strip directly under timer
  const beatBarY = topY + timerH + Math.round(3 * uiScale);
  const beatBarH = Math.max(2, Math.round(3 * uiScale));
  let beatFrac = Math.max(0.12, Math.min(1, bass));
  let beatHot = false;
  if (B && B.rhythmBonus) {
    const bp = Math.max(200, B.beatPeriodMs || 500);
    const phMs = ((now - (B.lastBeatMs || 0)) % bp + bp) % bp;
    const dist = Math.min(phMs, bp - phMs);
    beatFrac = Math.max(0.14, 1 - dist / (bp * 0.5));
    beatHot = dist <= 85;
  }
  const beatW = Math.max(2, Math.round((timerW - 2) * beatFrac));
  g.fillStyle = th.track;
  if (typeof g.fillRect === "function") g.fillRect(timerX, beatBarY, timerW, beatBarH);
  g.fillStyle = beatHot ? "#5ef2ff" : th.tagFg;
  if (typeof g.fillRect === "function") g.fillRect(timerX + Math.round((timerW - beatW) / 2), beatBarY, beatW, beatBarH);
  // Fighter names & Motif/Stage tag
  const nameFpx = Math.max(9, Math.round(10.5 * uiScale));
  const nameY = barY + barH + Math.round(8 * uiScale);
  const nameFont = mgPickMotifFont("name");
  const rawN0 = (ch0 && ch0.name) ? ch0.name.toUpperCase() : "PLAYER 1";
  const rawN1 = (ch1 && ch1.name) ? ch1.name.toUpperCase() : "PLAYER 2";
  let drewN0 = false, drewN1 = false;
  if (nameFont && nameFont.ok) {
    const nSc = Math.max(0.5, Math.min(2, nameFpx / Math.max(6, (nameFont.size && nameFont.size[1]) || 12)));
    const r0 = mugenDrawBitmapText(g, nameFont, rawN0, p1BarX + 2, nameY, { scale: nSc, align: "left", baseline: "middle", maxWidth: Math.max(24, barW - 4) });
    drewN0 = !!(r0 && r0.drawnCount >= Math.min(3, rawN0.length));
    const r1 = mugenDrawBitmapText(g, nameFont, rawN1, p2BarX + barW - 2, nameY, { scale: nSc, align: "right", baseline: "middle", maxWidth: Math.max(24, barW - 4) });
    drewN1 = !!(r1 && r1.drawnCount >= Math.min(3, rawN1.length));
  }
  g.font = `bold ${nameFpx}px Consolas,monospace`;
  g.fillStyle = th.text;
  g.textBaseline = "middle";
  if (!drewN0 && typeof g.fillText === "function") { g.textAlign = "left"; g.fillText(fitStr(rawN0, barW - 4, nameFpx), p1BarX + 2, nameY); }
  if (!drewN1 && typeof g.fillText === "function") { g.textAlign = "right"; g.fillText(fitStr(rawN1, barW - 4, nameFpx), p2BarX + barW - 2, nameY); }
  // Stage 2 Super / Beat Meter bars & active combo counters directly under fighter names
  if (B) {
    const smW = Math.max(32, Math.round(barW * 0.62));
    const smH = Math.max(4, Math.round(5 * uiScale));
    const smY = nameY + Math.round(9 * uiScale);
    for (const side of [0, 1]) {
      const fi = B.f[side];
      const sx = side === 0 ? p1BarX : p2BarX + barW - smW;
      const fillR = Math.max(0, Math.min(1, fi.superMeter / 1000));
      const sw = fillR <= 0 ? 0 : Math.max(2, Math.round(smW * fillR));
      const sfX = side === 0 ? sx : sx + (smW - sw);
      const hyperReady = fi.superMeter >= 500;
      g.fillStyle = "rgba(6,10,22,0.72)";
      if (typeof g.fillRect === "function") g.fillRect(sx, smY, smW, smH);
      if (sw > 0 && typeof g.fillRect === "function") {
        g.fillStyle = hyperReady ? "#5ef2ff" : (side === 0 ? th.p1a : th.p2a);
        g.fillRect(sfX, smY, sw, smH);
      }
      if (typeof g.strokeRect === "function") {
        g.strokeStyle = hyperReady ? "#fff" : th.border;
        g.lineWidth = Math.max(1, D * 0.8);
        g.strokeRect(sx + 0.5, smY + 0.5, smW - 1, smH - 1);
      }
      const gg = Number.isFinite(fi.guardGauge) ? fi.guardGauge : 100;
      const showGg = gg < 96;
      if (showGg && typeof g.fillRect === "function") {
        const ggY = smY + smH + Math.max(2, Math.round(2 * uiScale));
        const ggH = Math.max(2, Math.round(3 * uiScale));
        const ggRatio = Math.max(0, Math.min(1, gg / 100));
        const ggW = ggRatio <= 0 ? 0 : Math.max(2, Math.round(smW * ggRatio));
        const ggX = side === 0 ? sx : sx + (smW - ggW);
        g.fillStyle = "rgba(6,10,22,0.72)";
        g.fillRect(sx, ggY, smW, ggH);
        if (ggW > 0) {
          g.fillStyle = gg < 35 ? "#ff4d6d" : "#ffd166";
          g.fillRect(ggX, ggY, ggW, ggH);
        }
      }
      const lblY = smY + smH + Math.round((showGg ? 11 : 8) * uiScale);
      const subParts = [];
      if (fi.comboCount >= 2) subParts.push(fi.comboCount + " HIT" + (fi.comboCount === 1 ? "" : "S"));
      if (fi.lastGrade && (now - (fi.lastGradeAt || 0)) < 1100) subParts.push(fi.lastGrade);
      else if (hyperReady) subParts.push("HYPER READY");
      if (subParts.length && typeof g.fillText === "function") {
        g.font = `bold ${Math.max(8, Math.round(9 * uiScale))}px Consolas,monospace`;
        g.fillStyle = fi.comboCount >= 2 ? "#ffd166" : "#5ef2ff";
        g.textAlign = side === 0 ? "left" : "right";
        g.textBaseline = "middle";
        g.fillText(subParts.join(" · "), side === 0 ? sx : sx + smW, lblY);
      }
      if (B.mode !== "training" && B.roundsToWin > 0) {
        const pipSz = Math.max(4, Math.round(5.5 * uiScale));
        const pipGap = Math.max(3, Math.round(4 * uiScale));
        const pipY = Math.round(smY - pipSz * 0.15);
        const totalW = B.roundsToWin * pipSz + (B.roundsToWin - 1) * pipGap;
        const innerStart = side === 0 ? (p1BarX + barW - totalW) : p2BarX;
        for (let pi = 0; pi < B.roundsToWin; pi++) {
          const won = (B.wins && B.wins[side] > pi);
          const pIdx = side === 0 ? (B.roundsToWin - 1 - pi) : pi;
          const pxPip = Math.round(innerStart + pIdx * (pipSz + pipGap));
          g.fillStyle = won ? (side === 0 ? "#5ef2ff" : "#ff4fd8") : "rgba(6,10,22,0.72)";
          if (typeof g.fillRect === "function") g.fillRect(pxPip, pipY, pipSz, pipSz);
          if (typeof g.strokeRect === "function") {
            g.strokeStyle = won ? "#ffd166" : th.border;
            g.lineWidth = Math.max(1, D * 0.8);
            g.strokeRect(pxPip + 0.5, pipY + 0.5, pipSz - 1, pipSz - 1);
          }
        }
      }
    }
  }
  const tagRaw = B
    ? (B.arcade && B.arcade.active
      ? `ARCADE ${(B.arcade.stageIdx || 0) + 1}/${Math.max(1, B.arcade.totalStages || 1)} · RD ${B.round || 1}`
      : B.mode === "training" ? "TRAINING LAB"
      : (B.wins && B.roundsToWin > 1 && B.wins[0] === B.roundsToWin - 1 && B.wins[1] === B.roundsToWin - 1 ? "FINAL ROUND" : `ROUND ${B.round || 1}`))
    : ((style === "custom" && MG.motifData && MG.motifData.name) ? MG.motifData.name : (st && st.name ? st.name : style.toUpperCase()));
  const tagTxt = fitStr(tagRaw, Math.max(60, w * 0.34 * D), Math.max(8, Math.round(8.5 * uiScale)));
  if (tagTxt && ch > topY + portSz + 24 * uiScale) {
    const tfpx = Math.max(8, Math.round(8.5 * uiScale));
    g.font = `bold ${tfpx}px Consolas,monospace`;
    const tw = typeof g.measureText === "function" ? g.measureText(tagTxt).width : tagTxt.length * tfpx * 0.6;
    const pw = Math.round(tw + 10 * uiScale), ph = Math.round(tfpx + 5 * uiScale);
    const px = Math.round((cw - pw) / 2), py = beatBarY + beatBarH + Math.round(3 * uiScale);
    g.fillStyle = th.tagBg;
    if (typeof g.fillRect === "function") g.fillRect(px, py, pw, ph);
    g.fillStyle = th.tagFg;
    g.textAlign = "center";
    if (typeof g.fillText === "function") g.fillText(tagTxt, cw / 2, py + ph / 2);
  }
  g.restore();
}

function mgDrawTrainingLab(g, w, h, D) {
  const B = MG.brawler;
  if (!g || !B || !B.active || B.mode !== "training" || (!B.trainingHud && !(B.comboLab && B.comboLab.active))) return;
  const f0 = B.f && B.f[0], ch0 = MG.chars && MG.chars[0];
  if (!f0) return;
  const { safeTopY } = mgHudSafeBounds(g, D);
  const cw = (g.canvas && g.canvas.width) || Math.round(w * D);
  const uiScale = Math.max(0.55, Math.min(1.15, w / 960)) * D;
  const x0 = Math.round(12 * uiScale);
  const y0 = Math.round(safeTopY + (w < 640 ? 84 : 74) * uiScale);
  const fpx = Math.max(8, Math.round(9.5 * uiScale));
  const rowH = Math.round(fpx + 6 * uiScale);
  const dirGly = { 1: "DL", 2: "D", 3: "DR", 4: "B", 5: ".", 6: "F", 7: "UB", 8: "U", 9: "UF" };
  const dirVis = { 1: "↙", 2: "↓", 3: "↘", 4: "←", 5: "•", 6: "→", 7: "↖", 8: "↑", 9: "↗" };
  const cns = ch0 && ch0.cns && ch0.cns.ok ? ch0.cns : null;
  const spd0 = ch0 ? mgFighterPhys(ch0).walkFwd : (cns ? cns.velocity.walkFwd : 2.6);
  const scalePct = Math.round(Math.max(0.35, Math.pow(0.9, Math.max(0, (f0.comboCount || 0) - 1))) * 100);
  const dl = B.dummyLab || {};
  const dumTag = dl.recActive ? " ● REC DUMMY" : dl.playActive ? " ▶ PLAY DUMMY" : (dl.reversal && dl.reversal !== "off" ? ` | REV ${dl.reversal.toUpperCase()}` : "");
  const statsTxt = `LAST: ${f0.lastMoveName || "-"} ${f0.lastDamage || 0}dmg | COMBO: ${f0.comboCount || 0} (${f0.comboDamage || 0}) | SCALE ${scalePct}%`
    + (cns ? ` | HP ${cns.data.life} SPD ${spd0.toFixed(1)}` : "") + dumTag;
  const cancelTxt = dl.recActive ? "RECORDING P2..."
    : dl.playActive ? "DUMMY PLAYBACK"
    : (f0.state === "attack" && f0.atkHitDone)
      ? ((["special", "dp", "rush"].includes(f0.atkKind) && f0.superMeter >= 500) ? "SUPER CANCEL!"
        : (f0.superMeter >= 250) ? "BEAT CANCEL!" : "CANCEL OK")
      : (B.slowMo ? "SLOW-MO ON" : "");
  const tape = Array.isArray(f0.inputTape) ? f0.inputTape.slice(-10).reverse() : [];
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.imageSmoothingEnabled = false;
  g.font = `bold ${fpx}px Consolas,monospace`;
  const stW = typeof g.measureText === "function" ? g.measureText(statsTxt).width : statsTxt.length * fpx * 0.6;
  const boxW = Math.min(Math.round((w - 24) * D), Math.max(Math.round(140 * uiScale), Math.round(stW + 14 * uiScale)));
  if (typeof g.fillRect === "function") {
    g.fillStyle = "rgba(6,10,24,0.84)";
    g.fillRect(x0, y0, boxW, rowH);
  }
  if (typeof g.strokeRect === "function") {
    g.strokeStyle = dl.recActive ? "rgba(255,94,58,0.75)" : "rgba(94,242,255,0.45)";
    g.lineWidth = Math.max(1, D * 0.8);
    g.strokeRect(x0 + 0.5, y0 + 0.5, boxW - 1, rowH - 1);
  }
  if (typeof g.fillText === "function") {
    g.fillStyle = "#e6faff";
    g.textAlign = "left";
    g.textBaseline = "middle";
    g.fillText(statsTxt, x0 + Math.round(7 * uiScale), y0 + rowH / 2);
  }
  // Scaling gauge bar right beneath stats telemetry
  const scBarY = y0 + rowH + Math.round(2 * uiScale), scBarH = Math.max(2, Math.round(3 * uiScale));
  if (typeof g.fillRect === "function") {
    g.fillStyle = "rgba(6,10,24,0.75)";
    g.fillRect(x0, scBarY, boxW, scBarH);
    g.fillStyle = scalePct >= 75 ? "#5ef2ff" : scalePct >= 50 ? "#ffd166" : "#ff4fd8";
    g.fillRect(x0, scBarY, Math.max(2, Math.round(boxW * (scalePct / 100))), scBarH);
  }
  // Frame Advantage Bar (when recent frame data active)
  const fd = B.frameData;
  let fdBotY = scBarY + scBarH;
  if (fd && fd.ticks > 0 && fd.label) {
    const fdY = fdBotY + Math.round(3 * uiScale);
    const fdBarW = Math.min(boxW, Math.round(196 * uiScale));
    const fdH = Math.max(12, Math.round(rowH * 0.92));
    const advVal = Math.max(-14, Math.min(14, fd.adv || 0));
    const advCol = advVal >= 1 ? "#4ade80" : advVal === 0 ? "#5ef2ff" : "#fb7185";
    if (typeof g.fillRect === "function") {
      g.fillStyle = "rgba(6,10,24,0.86)";
      g.fillRect(x0, fdY, fdBarW, fdH);
      const midX = x0 + Math.round(fdBarW * 0.5);
      const halfW = Math.max(4, Math.round((Math.abs(advVal) / 14) * (fdBarW * 0.36)));
      g.fillStyle = advCol;
      g.fillRect(advVal >= 0 ? midX : (midX - halfW), fdY + 2, advVal === 0 ? 3 : halfW, Math.max(3, fdH - 4));
      g.fillStyle = "rgba(255,255,255,0.45)";
      g.fillRect(midX, fdY, 1, fdH);
    }
    if (typeof g.strokeRect === "function") {
      g.strokeStyle = advCol;
      g.lineWidth = Math.max(1, D * 0.7);
      g.strokeRect(x0 + 0.5, fdY + 0.5, fdBarW - 1, fdH - 1);
    }
    if (typeof g.fillText === "function") {
      g.fillStyle = advCol;
      g.textAlign = "left";
      g.textBaseline = "middle";
      g.fillText(`${fd.label} (S${fd.startup || 0} R${fd.recovery || 0})`, x0 + Math.round(5 * uiScale), fdY + fdH / 2, fdBarW - Math.round(10 * uiScale));
    }
    fdBotY = fdY + fdH;
  }
  if (cancelTxt) {
    const cwTxt = typeof g.measureText === "function" ? g.measureText(cancelTxt).width : cancelTxt.length * fpx * 0.62;
    const tagW = Math.round(cwTxt + 12 * uiScale);
    const tagX = Math.min(cw - tagW - x0, x0 + boxW + Math.round(6 * uiScale));
    if (tagX > x0 + boxW * 0.7 && typeof g.fillRect === "function") {
      g.fillStyle = cancelTxt === "SUPER CANCEL!" ? "rgba(255,209,102,0.92)" : cancelTxt === "BEAT CANCEL!" ? "rgba(66,245,255,0.92)" : dl.recActive ? "rgba(255,94,58,0.92)" : "rgba(34,197,94,0.88)";
      g.fillRect(tagX, y0, tagW, rowH);
      if (typeof g.fillText === "function") {
        g.fillStyle = "#06101c";
        g.fillText(cancelTxt, tagX + Math.round(6 * uiScale), y0 + rowH / 2);
      }
    }
  }
  const tapeW = Math.round(78 * uiScale);
  const tapeTopY = fdBotY + Math.round(4 * uiScale);
  for (let i = 0; i < tape.length; i++) {
    const e = tape[i];
    const ry = tapeTopY + i * (rowH + 2);
    if (ry + rowH > Math.round(h * D * 0.72)) break;
    const lbl = `${dirVis[e.dir] || dirGly[e.dir] || "•"}${e.btn ? " + " + e.btn : ""}`;
    if (typeof g.fillRect === "function") {
      g.fillStyle = e.btn === "BC" ? "rgba(12,68,94,0.90)" : e.btn ? "rgba(18,32,68,0.86)" : "rgba(6,10,24,0.74)";
      g.fillRect(x0, ry, tapeW, rowH);
    }
    if (typeof g.strokeRect === "function") {
      g.strokeStyle = e.btn === "BC" ? "#5ef2ff" : e.btn ? "#ffd166" : "rgba(120,160,235,0.34)";
      g.lineWidth = Math.max(1, D * 0.7);
      g.strokeRect(x0 + 0.5, ry + 0.5, tapeW - 1, rowH - 1);
    }
    if (typeof g.fillText === "function") {
      g.fillStyle = e.btn === "BC" ? "#5ef2ff" : e.btn ? "#ffd166" : "#9bd8ff";
      g.textAlign = "left";
      g.textBaseline = "middle";
      g.fillText(lbl, x0 + Math.round(6 * uiScale), ry + rowH / 2);
    }
  }
  // Desk Combo Reel / Trial Checklist card on top-right
  const cl = B.comboLab;
  if (cl && cl.active && Array.isArray(cl.trials) && cl.trials[cl.trialIdx]) {
    const tr = cl.trials[cl.trialIdx];
    const steps = Array.isArray(tr.steps) ? tr.steps : [];
    const cardW = Math.min(Math.round(w * D * 0.44), Math.round(230 * uiScale));
    const cardX = cw - x0 - cardW;
    const cardY = w < 640 ? (y0 + rowH + scBarH + Math.round(6 * uiScale)) : y0;
    const hdrTxt = (cl.mode === "demo" ? "DESK REEL: " : "COMBO TRIAL: ") + tr.name.toUpperCase();
    const cardH = Math.round(rowH + 6 * uiScale + steps.length * (rowH + 2));
    if (cardY + cardH <= Math.round(h * D * 0.68) && cardX > x0 + Math.round(80 * uiScale)) {
      if (typeof g.fillRect === "function") {
        g.fillStyle = "rgba(6,10,24,0.86)";
        g.fillRect(cardX, cardY, cardW, cardH);
        g.fillStyle = cl.cleared ? "rgba(34,197,94,0.28)" : "rgba(94,242,255,0.16)";
        g.fillRect(cardX, cardY, cardW, rowH);
      }
      if (typeof g.strokeRect === "function") {
        g.strokeStyle = cl.cleared ? "#4ade80" : "#5ef2ff";
        g.lineWidth = Math.max(1, D * 0.9);
        g.strokeRect(cardX + 0.5, cardY + 0.5, cardW - 1, cardH - 1);
      }
      if (typeof g.fillText === "function") {
        g.fillStyle = cl.cleared ? "#86efac" : "#5ef2ff";
        g.textAlign = "left";
        g.textBaseline = "middle";
        g.fillText(hdrTxt, cardX + Math.round(6 * uiScale), cardY + rowH / 2, cardW - Math.round(12 * uiScale));
      }
      for (let si = 0; si < steps.length; si++) {
        const stp = steps[si];
        const sy = cardY + rowH + Math.round(4 * uiScale) + si * (rowH + 2);
        const done = cl.cleared || si < cl.stepIdx;
        const cur = !cl.cleared && si === cl.stepIdx;
        if (cur && typeof g.fillRect === "function") {
          g.fillStyle = "rgba(94,242,255,0.18)";
          g.fillRect(cardX + 2, sy, cardW - 4, rowH);
        }
        if (typeof g.fillText === "function") {
          g.fillStyle = done ? "#4ade80" : cur ? "#ffd166" : "#94a3b8";
          const mark = done ? "✓ " : cur ? "▶ " : "• ";
          g.fillText(mark + stp.label, cardX + Math.round(7 * uiScale), sy + rowH / 2, cardW - Math.round(14 * uiScale));
        }
      }
    }
  }
  g.restore();
}

function mgDrawBanner(g, w, h, D, now) {
  const b = MG.banner;
  if (!g || !b) return;
  const age = now - b.born;
  if (age < 0 || age >= b.dur) { MG.banner = null; return; }
  const cw = (g.canvas && g.canvas.width) || Math.round(w * D);
  const { safeTopY } = mgHudSafeBounds(g, D);
  const fade = age > b.dur - 240 ? Math.max(0.05, (b.dur - age) / 240) : Math.min(1, age / 90 + 0.25);
  const uiScale = Math.max(0.6, Math.min(1.25, w / 960)) * D;
  const y = Math.round(safeTopY + 74 * uiScale);
  const fnt = mgPickMotifFont("combo") || mgPickMotifFont("timer") || mgPickMotifFont("name");
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.imageSmoothingEnabled = false;
  g.globalAlpha = Math.max(0.05, Math.min(1, fade));
  let drew = false;
  if (fnt && fnt.ok) {
    const bSc = Math.max(0.45, Math.min(2.2, (24 * uiScale) / Math.max(8, (fnt.size && fnt.size[1]) || 24)));
    const res = mugenDrawBitmapText(g, fnt, b.text, cw / 2, y, { scale: bSc, align: "center", baseline: "middle", bank: b.bank || 0, maxWidth: Math.round(cw * 0.65) });
    drew = !!(res && res.drawnCount >= Math.min(2, b.text.replace(/\s+/g, "").length));
  }
  if (!drew && typeof g.fillText === "function") {
    const fpx = Math.max(14, Math.round(22 * uiScale));
    g.font = `bold ${fpx}px Consolas,monospace`;
    g.textAlign = "center"; g.textBaseline = "middle";
    if (typeof g.strokeText === "function") { g.strokeStyle = "#060a16"; g.lineWidth = Math.max(2, Math.round(4 * uiScale)); g.strokeText(b.text, cw / 2, y); }
    g.fillStyle = b.kind === "clash" ? "#5ef2ff" : b.kind === "super" ? "#ff4fd8" : "#ffd166";
    g.fillText(b.text, cw / 2, y);
  }
  g.restore();
}
/* DayAmp Stage Architect inspection overlay (drawn crisply with imageSmoothingEnabled=false; never logs blit) */
function mgDrawGuides(g, R, D, st) {
  const V = R && R.V;
  if (!st || !st.ok || !V || !g) return;
  const G = MG.guides || {};
  const k = st.k || 1;
  const cw = (g.canvas && g.canvas.width) || Math.round((V.sw || 320) * D);
  const ch = (g.canvas && g.canvas.height) || Math.round((V.sh || 180) * D);
  const floorCssY = V.floor - MG.cam.y * k * V.s;
  const centerCssX = (st.W / 2 - MG.cam.x * k - V.left) * V.s;
  const { safeTopY, exitBox, botBoxes } = mgHudSafeBounds(g, D);
  const line = (x1, y1, x2, y2, col, dash, lw) => {
    if (typeof g.beginPath !== "function" || typeof g.moveTo !== "function" || typeof g.lineTo !== "function" || typeof g.stroke !== "function") return;
    g.save();
    g.strokeStyle = col;
    g.lineWidth = Math.max(1, (lw || 1.2) * D);
    if (typeof g.setLineDash === "function") g.setLineDash((dash || []).map(v => Math.max(1, v * D)));
    g.beginPath();
    g.moveTo(Math.round(x1) + 0.5, Math.round(y1) + 0.5);
    g.lineTo(Math.round(x2) + 0.5, Math.round(y2) + 0.5);
    g.stroke();
    g.restore();
  };
  const pill = (x, y, text, fg, borderCol) => {
    const fpx = Math.max(9, Math.round(10.5 * D));
    g.save();
    g.font = `bold ${fpx}px Consolas,monospace`;
    const padX = Math.round(5 * D), ph = Math.round(fpx + 6 * D);
    const tw = typeof g.measureText === "function" ? g.measureText(text).width : text.length * fpx * 0.6;
    const pw = Math.round(tw + padX * 2);
    let bx = Math.max(Math.round(4 * D), Math.min(cw - pw - Math.round(4 * D), Math.round(x)));
    let by = Math.max(Math.round(4 * D), Math.min(ch - ph - Math.round(4 * D), Math.round(y)));
    if (exitBox && bx < exitBox[2] && bx + pw > exitBox[0] && by < exitBox[3] && by + ph > exitBox[1]) {
      bx = Math.max(Math.round(4 * D), Math.round(exitBox[0] - pw - 4 * D));
    }
    for (const bb of botBoxes) {
      if (bx < bb[2] && bx + pw > bb[0] && by < bb[3] && by + ph > bb[1]) {
        by = Math.max(Math.round(4 * D), Math.round(bb[1] - ph - 4 * D));
      }
    }
    g.fillStyle = "rgba(6,10,22,0.86)";
    if (typeof g.fillRect === "function") g.fillRect(bx, by, pw, ph);
    if (borderCol && typeof g.strokeRect === "function") {
      g.strokeStyle = borderCol;
      g.lineWidth = Math.max(1, D);
      g.strokeRect(bx + 0.5, by + 0.5, pw, ph);
    }
    g.textBaseline = "middle";
    g.textAlign = "left";
    if (typeof g.strokeText === "function") {
      g.strokeStyle = "rgba(0,0,0,0.9)";
      g.lineWidth = Math.max(1, 2 * D);
      g.strokeText(text, bx + padX, by + ph / 2);
    }
    g.fillStyle = fg;
    if (typeof g.fillText === "function") g.fillText(text, bx + padX, by + ph / 2);
    g.restore();
  };
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.imageSmoothingEnabled = false;
  if (G.on && G.art) {
    const topY = V.artScreenTop * D, botY = V.artScreenBot * D;
    line(0, topY, cw, topY, "#5bf58c", [2, 4], 1.2);
    line(0, botY, cw, botY, "#5bf58c", [2, 4], 1.2);
    pill(cw - 74 * D, topY + 4 * D, "ART TOP", "#5bf58c", "#5bf58c");
    pill(cw - 74 * D, botY - 20 * D, "ART BOT", "#5bf58c", "#5bf58c");
  }
  const railTagY = safeTopY + 22 * D;
  if (G.on && G.rails) {
    const b0 = st.bounds && Number.isFinite(st.bounds[0]) ? st.bounds[0] : -150;
    const b1 = st.bounds && Number.isFinite(st.bounds[1]) ? st.bounds[1] : 150;
    const blX = (centerCssX + b0 * V.s) * D;
    const brX = (centerCssX + b1 * V.s) * D;
    line(blX, 0, blX, ch, "#ffd166", [5, 4], 1.3);
    line(brX, 0, brX, ch, "#ffd166", [5, 4], 1.3);
    if (blX >= 0 && blX <= cw) pill(blX + 4 * D, railTagY, `BL ${b0}`, "#ffd166", "#ffd166");
    if (brX >= 0 && brX <= cw) pill(brX - 58 * D, railTagY, `BR ${b1}`, "#ffd166", "#ffd166");
    const fmtC = n => { const r = Math.round(n || 0); return String(r === 0 ? 0 : r); };
    pill(6 * D, safeTopY, `CAM [${fmtC(MG.cam.x)}, ${fmtC(MG.cam.y)}] · ${V.s.toFixed(2)}x · T${MG.tick}${MG.paused ? " PAUSED" : ""}`, "#ffd166", "#ffd166");
  }
  if (G.on && G.axis) {
    const axX = centerCssX * D;
    line(axX, 0, axX, ch, "#ff6cf0", [5, 4], 1.4);
    pill(axX + 5 * D, railTagY, "X=0", "#ff6cf0", "#ff6cf0");
  }
  if (G.on && G.floor) {
    const flY = floorCssY * D;
    line(0, flY, cw, flY, "#42f5ff", [6, 4], 1.5);
    pill(6 * D, flY - 22 * D, `ZOFFSET ${st.zoff} · FLOOR ${Math.round(floorCssY)}px`, "#42f5ff", "#42f5ff");
  }
  if (G.layer && (MG.hoverIdx >= 0 || MG.soloIdx >= 0)) {
    const idx = MG.hoverIdx >= 0 ? MG.hoverIdx : MG.soloIdx;
    const e = st.elems && st.elems[idx];
    if (e && e.b) {
      const b = e.b;
      const tag = `#${idx + 1} ${b.label} · Δ(${b.delta[0].toFixed(2)},${b.delta[1].toFixed(2)}) · L${b.layerno}`;
      if (e.rect && Number.isFinite(e.rect[0])) {
        const fx = R.frac ? R.frac[0] : 0, fy = R.frac ? R.frac[1] : 0;
        const rx = (e.rect[0] * k - fx) * V.s * D;
        const ry = (e.rect[1] * k - fy) * V.s * D;
        const rw = Math.max(2, e.rect[2] * k * V.s * D);
        const rh = Math.max(2, e.rect[3] * k * V.s * D);
        if (typeof g.strokeRect === "function") {
          g.save();
          g.strokeStyle = "#ffe354";
          g.lineWidth = Math.max(1.5, 2 * D);
          if (typeof g.setLineDash === "function") g.setLineDash([]);
          g.strokeRect(Math.round(rx) + 0.5, Math.round(ry) + 0.5, Math.round(rw), Math.round(rh));
          g.restore();
        }
        pill(Math.max(6 * D, rx), Math.max(6 * D, ry - 22 * D), tag, "#ffe354", "#ffe354");
      } else {
        pill(6 * D, ch - 26 * D, tag, "#ffe354", "#ffe354");
      }
    }
  }
  g.restore();
}

/** Strictly data-only M.U.G.E.N. / Ikemen-GO select.def parser ([Characters], [ExtraStages], [Options]) */
function mugenParseSelectDef(text, warnings) {
  const W = warnings || [];
  const warn = s => { if (W.length < 200) W.push(s); };
  const raw = String(text == null ? "" : text).replace(/^(?:\uFEFF|\xEF\xBB\xBF)/, "");
  if (raw.length > 512 * 1024) {
    warn("select.def: exceeds 512 KB cap");
    return { ok: false, characters: [], extraStages: [], options: {}, ignoredScripts: [], warnings: W };
  }
  const characters = [], extraStages = [], ignoredScripts = [];
  const options = { arcadeMaxMatches: [], teamMaxMatches: [] };
  let sec = "", inSlot = 0, slotGroup = 0;
  const parseParams = parts => {
    const p = { order: 1, includeStage: true, exclude: false, hidden: 0, music: "", single: false, selectCmd: "" };
    for (let i = 0; i < parts.length; i++) {
      const seg = parts[i].trim();
      if (!seg) continue;
      const eq = seg.indexOf("=");
      if (eq < 0) continue;
      const k = seg.slice(0, eq).trim().toLowerCase();
      const v = seg.slice(eq + 1).trim();
      if (k === "unlock" || k === "arcadepath") {
        ignoredScripts.push(k + ":" + v.slice(0, 64));
        if (k === "unlock") break; // everything after unlock= can be Lua code
        continue;
      }
      if (k === "order") { const n = parseInt(v, 10); if (Number.isFinite(n)) p.order = n; }
      else if (k === "includestage") p.includeStage = parseInt(v, 10) !== 0;
      else if (k === "exclude") p.exclude = parseInt(v, 10) === 1;
      else if (k === "hidden") { const n = parseInt(v, 10); if (Number.isFinite(n)) p.hidden = Math.max(0, Math.min(3, n)); }
      else if (k === "music") p.music = mugenStr(v).slice(0, 120);
      else if (k === "single") p.single = parseInt(v, 10) === 1;
      else if (k === "select") p.selectCmd = v.slice(0, 48);
    }
    return p;
  };
  const lines = raw.split(/\r?\n/);
  for (let li = 0; li < lines.length && li < 12000; li++) {
    const clean = lines[li].replace(/;.*$/, "").trim();
    if (!clean) continue;
    const hm = /^\[\s*([^\]]+?)\s*\]$/.exec(clean);
    if (hm) { sec = hm[1].toLowerCase().replace(/\s+/g, ""); inSlot = 0; continue; }
    if (sec === "characters") {
      if (/^slot\s*\{$/i.test(clean)) { inSlot++; if (inSlot === 1) slotGroup++; continue; }
      if (clean === "}") { inSlot = Math.max(0, inSlot - 1); continue; }
      if (/^randomselect\b/i.test(clean)) {
        characters.push({ isRandom: true, char: "randomselect", name: "Random", stage: "", stages: [], slotGroup: inSlot ? slotGroup : 0, order: 1, exclude: false, hidden: 0, includeStage: false, music: "", single: false });
        continue;
      }
      const parts = clean.split(",");
      const charTok = mugenStr(parts[0]).replace(/\\/g, "/");
      if (!charTok) continue;
      const stages = [], rest = [];
      for (let pi = 1; pi < parts.length; pi++) {
        const s = parts[pi].trim();
        if (!s) continue;
        if (s.includes("=") && !/^stages\//i.test(s)) { for (let rk = pi; rk < parts.length; rk++) rest.push(parts[rk]); break; }
        stages.push(mugenStr(s).replace(/\\/g, "/"));
      }
      const meta = parseParams(rest);
      const base = charTok.replace(/\.def$/i, "").replace(/\.zip$/i, "").split("/").pop() || charTok;
      characters.push(Object.assign({
        isRandom: false,
        char: charTok,
        id: base.toLowerCase(),
        name: base,
        stage: stages[0] || "",
        stages,
        slotGroup: inSlot ? slotGroup : 0
      }, meta));
    } else if (sec === "extrastages") {
      if (/^slot\s*\{$/i.test(clean)) { inSlot++; continue; }
      if (clean === "}") { inSlot = Math.max(0, inSlot - 1); continue; }
      const parts = clean.split(",");
      const stTok = mugenStr(parts[0]).replace(/\\/g, "/");
      if (!stTok) continue;
      const meta = parseParams(parts.slice(1));
      const base = stTok.replace(/\.def$/i, "").replace(/\.zip$/i, "").split("/").pop() || stTok;
      extraStages.push({ rel: stTok, name: base, order: meta.order, music: meta.music, includeStage: meta.includeStage });
    } else if (sec === "options") {
      const eq = clean.indexOf("=");
      if (eq > 0) {
        const k = clean.slice(0, eq).trim().toLowerCase();
        const v = clean.slice(eq + 1).trim();
        if (k === "arcade.maxmatches") options.arcadeMaxMatches = mugenNums(v, 10, new Array(10).fill(0));
        else if (k === "team.maxmatches") options.teamMaxMatches = mugenNums(v, 10, new Array(10).fill(0));
        else options[k] = v;
      }
    }
  }
  return {
    ok: characters.length > 0 || extraStages.length > 0,
    characters,
    extraStages,
    options,
    ignoredScripts: ignoredScripts.slice(0, 32),
    warnings: W
  };
}

/* ---- Stage 2 / 2.5 / 2.6 DayFight! 60 Hz Rhythm-Fighter Game-Feel Engine ---- */
const MG_ATK_SPEC = {
  light:     { dmg: 55,  stun: 14, stop: 4, push: 7,  meter: 42,  minT: 2, maxT: 14, spark: "hit",   low: false, overhead: false },
  crouchAtk: { dmg: 58,  stun: 15, stop: 4, push: 7,  meter: 44,  minT: 2, maxT: 15, spark: "hit",   low: true,  overhead: false },
  heavy:     { dmg: 96,  stun: 20, stop: 7, push: 13, meter: 68,  minT: 4, maxT: 22, spark: "heavy", low: false, overhead: false },
  sweep:     { dmg: 84,  stun: 24, stop: 7, push: 10, meter: 58,  minT: 3, maxT: 22, spark: "heavy", low: true,  overhead: false, knockdown: true, launchVy: -4.2 },
  airAtk:    { dmg: 76,  stun: 18, stop: 6, push: 9,  meter: 55,  minT: 3, maxT: 18, spark: "hit",   low: false, overhead: true  },
  special:   { dmg: 132, stun: 24, stop: 8, push: 16, meter: 85,  minT: 4, maxT: 26, spark: "super", low: false, overhead: false },
  dp:        { dmg: 128, stun: 28, stop: 9, push: 12, meter: 80,  minT: 3, maxT: 26, spark: "super", low: false, overhead: false, knockdown: true, launchVy: -7.4, rising: true },
  rush:      { dmg: 68,  stun: 20, stop: 6, push: 11, meter: 54,  minT: 3, maxT: 24, spark: "heavy", low: false, overhead: false, multiHit: 2 },
  hyper:     { dmg: 220, stun: 30, stop: 11, push: 22, meter: 0,  minT: 4, maxT: 30, spark: "super", low: false, overhead: false },
  throw:     { dmg: 115, stun: 30, stop: 8, push: 24, meter: 75,  minT: 2, maxT: 18, spark: "heavy", low: false, overhead: false, unblockable: true, knockdown: true, launchVy: -5.4 }
};
function mgCharMoveSpec(ch, kind, actNo) {
  const k = kind in MG_ATK_SPEC ? kind : "light";
  const base = Object.assign({ hits: k === "rush" ? 2 : k === "hyper" ? 3 : 1, superFreeze: k === "hyper" ? 10 : 0, moveVx: NaN, moveVy: NaN, wallBounce: false }, MG_ATK_SPEC[k]);
  const mvMap = ch && ch.cnsMoves;
  if (!(mvMap instanceof Map) || !mvMap.size) return base;
  const fallbackIds = { light: [200, 201], crouchAtk: [400, 401], heavy: [210, 211, 225], sweep: [440, 451, 420], airAtk: [600, 601, 610], special: [1000, 1001], dp: [1100, 1101, 2230, 1050], rush: [1200, 1201, 1020], hyper: [3000, 3001, 3050, 4000], throw: [800, 801, 810] };
  let mv = actNo != null ? mvMap.get(actNo) : null;
  if (!mv && ch.sem && k in ch.sem) mv = mvMap.get(ch.sem[k]);
  if (!mv && fallbackIds[k]) {
    for (const sid of fallbackIds[k]) { if (mvMap.has(sid)) { mv = mvMap.get(sid); break; } }
  }
  if (!mv) return base;
  const isNormal = k === "light" || k === "crouchAtk" || k === "heavy" || k === "sweep" || k === "airAtk";
  if (Number.isFinite(mv.dmg) && mv.dmg > 0) {
    if (isNormal) base.dmg = k === "heavy" ? Math.max(92, Math.min(132, Math.round(mv.dmg * 1.45))) : Math.max(Math.round(base.dmg * 0.78), Math.min(Math.round(base.dmg * 1.45), Math.round(mv.dmg * 1.3)));
    else if (mv.hitCount >= 2) base.dmg = Math.max(Math.round(base.dmg * 0.72), Math.min(220, Math.round(mv.dmg * 1.1)));
    else base.dmg = Math.max(Math.round(base.dmg * 0.85), Math.min(270, Math.round(mv.dmg * 1.25)));
  }
  if (Number.isFinite(mv.stop) && mv.stop >= 3) base.stop = Math.max(3, Math.min(13, mv.stop));
  if (Number.isFinite(mv.gvx)) {
    const absPush = Math.round(Math.abs(mv.gvx) * 2.1);
    const minP = (base.knockdown || k === "sweep") ? base.push : (isNormal ? 6 : 10);
    base.push = Math.max(minP, Math.min(26, absPush || base.push));
    if (!isNormal && Math.abs(mv.gvx) >= 6.5) base.wallBounce = true;
  }
  if (Number.isFinite(mv.gvy) && mv.gvy < -1.5) {
    base.launchVy = Math.max(-9.8, Math.min(-3.8, mv.gvy * 0.65));
    if (mv.gvy <= -3.2) base.knockdown = true;
  }
  if (mv.fall && !isNormal) base.knockdown = true;
  if (mv.hitCount >= 2) base.hits = Math.max(base.hits, Math.min(4, mv.hitCount));
  if (mv.hasSuperPause && k === "hyper") base.superFreeze = Math.max(6, Math.min(10, Math.round((mv.superFreeze || 20) * 0.25)));
  if (Number.isFinite(mv.moveVx)) base.moveVx = mv.moveVx;
  if (Number.isFinite(mv.moveVy)) base.moveVy = mv.moveVy;
  if (Array.isArray(mv.snds) && mv.snds.length) base.snds = mv.snds.slice();
  if ((k === "rush" || k === "special") && base.push >= 15) base.wallBounce = true;
  return base;
}
function mgAddPopup(text, wx, wy, color, opts) {
  const B = MG.brawler;
  if (!B || !text) return;
  if (!Array.isArray(B.popups)) B.popups = [];
  while (B.popups.length >= 12) B.popups.shift();
  const o = opts && typeof opts === "object" ? opts : {};
  B.popups.push({
    id: ++B.popupSeq,
    text: String(text).slice(0, 26),
    wx: Number(wx) || 0,
    wy: Number.isFinite(+wy) ? +wy : -58,
    color: color || "#ffd166",
    scale: Number.isFinite(+o.scale) ? +o.scale : 1,
    tick: 0,
    dur: Math.max(20, Math.min(80, o.dur || 44))
  });
}
function mgSpawnProj(slot, ch, opts) {
  const B = MG.brawler;
  if (!B || !ch) return null;
  if (!Array.isArray(B.projectiles)) B.projectiles = [];
  const own = B.projectiles.filter(p => p.slot === slot);
  if (own.length >= 2 || B.projectiles.length >= 6) return null;
  const o = opts && typeof opts === "object" ? opts : {};
  const dir = ch.flip ? -1 : 1;
  const projAct = o.actNo != null ? o.actNo : (o.isHyper ? (ch.sem?.hyperProjAct ?? ch.sem?.projAct ?? null) : (ch.sem?.projAct ?? null));
  const p = {
    id: ++B.projSeq,
    slot,
    x: (ch.x || 0) + dir * 28,
    y: Number.isFinite(+o.y) ? +o.y : -60,
    vx: Number.isFinite(+o.vx) ? +o.vx : dir * (Number(o.speed) || 4.8),
    actNo: projAct,
    fi: 0,
    ft: 0,
    flip: !!ch.flip,
    radius: Number(o.radius) || (o.isHyper ? 18 : 11),
    dmg: Number(o.dmg) || (o.isHyper ? 92 : 76),
    chip: Number(o.chip) || (o.isHyper ? 18 : 12),
    stun: Number(o.stun) || (o.isHyper ? 18 : 14),
    hitsLeft: Math.max(1, (o.hits | 0) || (o.isHyper ? 3 : 1)),
    hitCd: 0,
    isHyper: !!o.isHyper,
    moveName: o.moveName || (o.isHyper ? "HYPER WAVE" : "ENERGY WAVE"),
    colorA: o.colorA || (slot === 0 ? "#5ef2ff" : "#ff4fd8"),
    colorB: o.colorB || "#ffffff",
    tick: 0,
    maxTicks: o.isHyper ? 96 : 84
  };
  B.projectiles.push(p);
  return p;
}
function mgRecordGhost(ch, fi, tint) {
  if (!ch || !fi || mgRM()) return;
  if (!Array.isArray(fi.ghosts)) fi.ghosts = [];
  while (fi.ghosts.length >= 5) fi.ghosts.shift();
  fi.ghosts.push({
    x: ch.x || 0,
    y: ch.y || 0,
    actNo: ch.actNo,
    fi: ch.fi || 0,
    flip: !!ch.flip,
    tint: tint || "#5ef2ff",
    age: 0
  });
}
function mgStageArenaBounds(st) {
  const stW = (st && st.W) || 320;
  const stX = stW / 320;
  const camLo = (st && st.bounds && Number.isFinite(st.bounds[0]) ? st.bounds[0] : -150) / stX;
  const camHi = (st && st.bounds && Number.isFinite(st.bounds[1]) ? st.bounds[1] : 150) / stX;
  const rawScrL = (st && st.D && st.D.bound && Number.isFinite(st.D.bound.screenleft)) ? st.D.bound.screenleft : 15 * stX;
  const rawScrR = (st && st.D && st.D.bound && Number.isFinite(st.D.bound.screenright)) ? st.D.bound.screenright : 15 * stX;
  const scrL = Math.max(8, Math.min(80, rawScrL / stX));
  const scrR = Math.max(8, Math.min(80, rawScrR / stX));
  const rawPL = (st && st.D && st.D.playerInfo && Number.isFinite(st.D.playerInfo.leftbound)) ? st.D.playerInfo.leftbound : -1000 * stX;
  const rawPR = (st && st.D && st.D.playerInfo && Number.isFinite(st.D.playerInfo.rightbound)) ? st.D.playerInfo.rightbound : 1000 * stX;
  const pLeft = rawPL / stX;
  const pRight = rawPR / stX;
  const left = Math.max(-520, Math.min(-110, Math.max(pLeft, camLo - (160 - scrL))));
  const right = Math.min(520, Math.max(110, Math.min(pRight, camHi + (160 - scrR))));
  const maxSep = Math.max(210, Math.min(300, 320 - scrL - scrR));
  return { left, right, maxSep, scrL, scrR, camLo, camHi, stX };
}
function mgFighterPhys(ch) {
  const cns = ch && ch.cns && ch.cns.ok ? ch.cns : null;
  const lcX = (ch && ch.localcoord && ch.localcoord[0]) || 320;
  const hdScale = lcX !== 320 ? (320 / lcX) : 1;
  const norm = v => v * hdScale;
  const walkFwd = cns ? Math.max(1.2, Math.min(5.5, norm(cns.velocity.walkFwd))) : 2.6;
  const walkBack = cns ? Math.max(1.0, Math.min(4.8, Math.abs(norm(cns.velocity.walkBack)))) : 2.1;
  const rawRf = cns ? Math.abs(norm(cns.velocity.runFwd[0])) : 4.6;
  const runFwdX = rawRf > 0.5 ? Math.max(3.4, Math.min(8.5, rawRf)) : Math.max(3.6, walkFwd * 1.7);
  const rawRbX = cns ? Math.abs(norm(cns.velocity.runBack[0])) : 4.5;
  const runBackX = rawRbX > 0.5 ? Math.max(3.0, Math.min(8.0, rawRbX)) : Math.max(3.4, walkBack * 1.7);
  const runBackY = cns && cns.velocity.runBack[1] < 0 ? Math.max(-6, Math.min(-1.5, norm(cns.velocity.runBack[1]))) : -3.5;
  const jumpVy = cns ? Math.max(-13, Math.min(-6, norm(cns.velocity.jumpNeu[1]))) : -8.6;
  const jumpVxF = cns ? Math.max(1.2, Math.min(6.0, norm(cns.velocity.jumpFwd))) : 2.5;
  const jumpVxB = cns ? Math.max(-6.0, Math.min(-1.2, norm(cns.velocity.jumpBack))) : -2.5;
  const yaccel = cns ? Math.max(0.32, Math.min(0.85, norm(cns.movement.yaccel))) : 0.52;
  const airjumpNum = cns ? Math.max(0, Math.min(3, cns.movement.airjumpNum | 0)) : 0;
  const atkMult = cns ? Math.max(0.7, Math.min(1.5, cns.data.attack / 100)) : 1;
  const defMult = cns ? Math.max(0.7, Math.min(1.6, (cns.data.defence / 100) * (cns.data.life / 1000))) : 1;
  const pushW = cns ? Math.max(18, Math.min(44, norm(cns.size.groundBack + cns.size.groundFront))) : 28;
  const xscale = cns ? cns.size.xscale : 1;
  const yscale = cns ? cns.size.yscale : 1;
  return { walkFwd, walkBack, runFwdX, runBackX, runBackY, jumpVy, jumpVxF, jumpVxB, yaccel, airjumpNum, atkMult, defMult, pushW, xscale, yscale, charUnit: hdScale };
}
function mgDetectMotion(fi, tick) {
  if (!fi || !Array.isArray(fi.dirHist) || !fi.dirHist.length) return null;
  const matchSeq = (seq, winTicks) => {
    const recent = fi.dirHist.filter(e => (tick - e.tick) <= winTicks);
    if (recent.length < seq.length) return false;
    let si = seq.length - 1;
    let tailCount = 0;
    for (let i = recent.length - 1; i >= 0; i--) {
      const d = recent[i].dir;
      if (si === seq.length - 1 && d === 5 && tailCount === 0 && (tick - recent[i].tick) <= 4) continue;
      tailCount++;
      if (d === seq[si]) {
        si--;
        if (si < 0) return true;
      }
    }
    return false;
  };
  if (matchSeq([2, 3, 6, 2, 3, 6], 26) || matchSeq([2, 6, 2, 6], 24) || matchSeq([2, 3, 6, 2, 3], 24)) return "2qcf";
  if (matchSeq([6, 2, 3], 18) || matchSeq([6, 2, 6], 18)) return "dp";
  if (matchSeq([2, 3, 6], 18) || matchSeq([2, 6], 14)) return "qcf";
  if (matchSeq([2, 1, 4], 18) || matchSeq([2, 4], 14)) return "qcb";
  if (matchSeq([4, 2, 1], 18)) return "rdp";
  return null;
}
function mgMatchCmdName(ch, motion, fallbackLabel) {
  const cmds = ch && ch.cmd && Array.isArray(ch.cmd.commands) ? ch.cmd.commands : [];
  if (motion) {
    const hit = cmds.find(c => c.motion === motion);
    if (hit) return hit.name.toUpperCase();
  }
  return fallbackLabel;
}
function mgBrawlerBoxes(ch, st) {
  if (!ch || !ch.ok || !st) return { clsn1: [], clsn2: [], push: [0, -64, 0, 0], hasFrameClsn1: false };
  const act = ch.actions.get(ch.actNo) || ch.actions.get(ch.sem.idle);
  const fr = act && act.frames && act.frames.length ? act.frames[Math.min(ch.fi, act.frames.length - 1)] : null;
  const charUnit = 320 / ((ch.localcoord && ch.localcoord[0]) || 320);
  const cnsSx = (ch.cns && ch.cns.ok && Number.isFinite(ch.cns.size.xscale)) ? ch.cns.size.xscale : 1;
  const cnsSy = (ch.cns && ch.cns.ok && Number.isFinite(ch.cns.size.yscale)) ? ch.cns.size.yscale : 1;
  const bScaleX = charUnit * (ch.scale || 1) * cnsSx;
  const bScaleY = charUnit * (ch.scale || 1) * cnsSy;
  const dir = ch.flip ? -1 : 1;
  const ox = ch.x || 0, oy = Number.isFinite(ch.y) ? ch.y : 0;
  const xform = boxes => {
    const out = [];
    if (!Array.isArray(boxes)) return out;
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (!b || b.length < 4) continue;
      const xA = ox + dir * b[0] * bScaleX, xB = ox + dir * b[2] * bScaleX;
      const yA = oy + b[1] * bScaleY, yB = oy + b[3] * bScaleY;
      out.push([Math.min(xA, xB), Math.min(yA, yB), Math.max(xA, xB), Math.max(yA, yB)]);
    }
    return out;
  };
  const clsn1 = fr ? xform(fr.clsn1) : [];
  let clsn2 = fr ? xform(fr.clsn2) : [];
  if (!clsn2.length) clsn2 = [[ox - 15, oy - 72, ox + 15, oy]];
  let minX = clsn2[0][0], minY = clsn2[0][1], maxX = clsn2[0][2], maxY = clsn2[0][3];
  for (let i = 1; i < clsn2.length; i++) {
    minX = Math.min(minX, clsn2[i][0]); minY = Math.min(minY, clsn2[i][1]);
    maxX = Math.max(maxX, clsn2[i][2]); maxY = Math.max(maxY, clsn2[i][3]);
  }
  const hasAnyClsn1InAct = !!(act && Array.isArray(act.frames) && act.frames.some(x => x && Array.isArray(x.clsn1) && x.clsn1.length > 0));
  return { clsn1, clsn2, push: [minX, minY, maxX, maxY], hasAnyClsn1InAct, dir };
}
function mgBoxesOverlap(listA, listB) {
  for (let i = 0; i < listA.length; i++) {
    const a = listA[i];
    for (let j = 0; j < listB.length; j++) {
      const b = listB[j];
      const ox0 = Math.max(a[0], b[0]), oy0 = Math.max(a[1], b[1]);
      const ox1 = Math.min(a[2], b[2]), oy1 = Math.min(a[3], b[3]);
      if (ox1 > ox0 && oy1 > oy0) return [(ox0 + ox1) * 0.5, (oy0 + oy1) * 0.5];
    }
  }
  return null;
}
function mgArenaToNorm(st, wx, wy) {
  const V = MG.lastR && MG.lastR.V;
  if (!V || !st) return { nx: 0.5, ny: 0.52 };
  const k = st.k || 1;
  const floorCssY = V.floor - MG.cam.y * k * V.s;
  const centerCssX = (st.W / 2 - MG.cam.x * k - V.left) * V.s;
  const stX = (st.W || 320) / 320;
  const cssX = centerCssX + wx * stX * V.s;
  const cssY = floorCssY + wy * stX * V.s;
  return {
    nx: Math.max(0.06, Math.min(0.94, cssX / (V.sw || 1280))),
    ny: Math.max(0.1, Math.min(0.9, cssY / (V.sh || 720)))
  };
}
function mgFightBeginMove(ch, fi, kind, opts) {
  const B = MG.brawler;
  const o = opts && typeof opts === "object" ? opts : {};
  const k = kind in MG_ATK_SPEC ? kind : "light";
  const semKey = k === "throw" ? "throwAtk" : (k === "hyper" ? (ch.sem?.hyper != null ? "hyper" : "special") : k);
  const actNo = (o.actNo != null && ch.actions.has(o.actNo))
    ? o.actNo
    : ((ch.sem && ch.sem[semKey] != null) ? ch.sem[semKey] : (ch.sem?.attack ?? ch.sem?.idle ?? 0));
  const act = ch.actions.get(actNo);
  let rawDur = 0;
  if (act && Array.isArray(act.frames)) {
    for (const fr of act.frames) rawDur += fr.t < 0 ? 6 : Math.max(1, fr.t);
  }
  const spec = mgCharMoveSpec(ch, k, actNo);
  const face = ch.flip ? -1 : 1;
  fi.state = "attack";
  fi.atkKind = k;
  fi.atkAct = actNo;
  fi.atkSpec = spec;
  fi.atkHitDone = false;
  fi.atkTicks = 0;
  fi.atkMaxTicks = Math.max(spec.maxT, Math.min(34, rawDur || spec.maxT));
  const mHits = Math.max(1, Math.min(4, spec.hits || 1));
  fi.atkMultiTicks = [];
  if (mHits >= 2) {
    const span = Math.max(6, fi.atkMaxTicks - spec.minT - 4);
    for (let hi = 1; hi < mHits; hi++) {
      fi.atkMultiTicks.push(Math.min(fi.atkMaxTicks - 2, spec.minT + 1 + Math.round((span * hi) / mHits)));
    }
  }
  fi.motionBonus = !!o.motionBonus;
  if (k !== "light") fi.lightChain = 0;
  fi.lastMoveName = o.moveName || ({ light: "Light", crouchAtk: "Crouch Atk", heavy: "Heavy", sweep: "Sweep", airAtk: "Air Atk", special: "Special", dp: "Rising Upper", rush: "Rush Strike", hyper: "Hyper", throw: "Throw" }[k] || k);
  if (k === "dp") {
    fi.vx = face * (Number.isFinite(spec.moveVx) ? Math.min(4.8, spec.moveVx) : 2.2);
    fi.vy = Number.isFinite(spec.moveVy) ? spec.moveVy : -7.2;
    ch.y = Math.min(ch.y || 0, -2);
    fi.invulnTicks = Math.max(fi.invulnTicks || 0, 6);
  } else if (k === "rush") {
    fi.vx = face * (Number.isFinite(spec.moveVx) ? Math.max(4.2, spec.moveVx) : 6.0);
  } else if (k === "heavy" || k === "sweep") {
    fi.vx = face * (Number.isFinite(spec.moveVx) ? Math.min(3.5, spec.moveVx) : 1.4);
  } else if (k === "special" || k === "hyper") {
    fi.vx = face * (Number.isFinite(spec.moveVx) ? Math.min(5.2, spec.moveVx) : 2.1);
  } else if (k !== "airAtk") {
    fi.vx = 0;
  }
  if (k === "hyper" && B) {
    B.superFlash = mgRM() ? 3 : (spec.superFreeze || 10);
    B.superSlot = fi.slot;
    B.superName = fi.lastMoveName || "HYPER!";
    const ptN = mgArenaToNorm(MG.stage, ch.x, (ch.y || 0) - 42);
    mgSpawnSpark("super", { nx: ptN.nx, ny: ptN.ny, scale: 1.4 });
    B.soundEvents.push({ slot: fi.slot, role: "win", kind: "superFlash", actNo, moveKind: k, duckMs: 420 });
  }
  mgCharSetAction(ch, actNo, false);
}
function mgStepCpuAi(cpu, opp, chOpp, chSelf, B, sideIdx) {
  const aiSlot = sideIdx === 0 ? 0 : 1;
  const oppSlot = 1 - aiSlot;
  cpu.inp = { l: false, r: false, u: false, d: false, lp: false, hp: false, sp: false, grd: false, tnt: false };
  if (B.winner >= 0 || cpu.state === "ko") return;
  if (B.mode === "exhibition" && B.exhibition && B.exhibition.betOpen) {
    if (B.tick % 48 === 8 + aiSlot * 16 && cpu.state === "idle") cpu.inp.tnt = true;
    return;
  }
  const dx = chOpp.x - chSelf.x;
  const dist = Math.abs(dx);
  if (B.mode !== "exhibition" && B.cpuMode === "guard") {
    cpu.inp.grd = true;
    if (opp.state === "attack" && (opp.atkKind === "crouchAtk" || opp.atkKind === "sweep")) cpu.inp.d = true;
    return;
  }
  if (B.mode !== "exhibition" && B.cpuMode !== "sparring") return;
  const ai = cpu.ai || (cpu.ai = { plan: "idle", ticks: 0, reactCd: 0, comboNext: "", archetype: aiSlot === 0 ? "rushdown" : "parry" });
  const arch = (B.mode === "exhibition" && B.exhibition && Array.isArray(B.exhibition.archetypes) && B.exhibition.archetypes[aiSlot]) || ai.archetype || "rushdown";
  const stageIdx = B.mode === "arcade" ? (B.arcade.stageIdx || 0) : B.mode === "exhibition" ? 3 : 1;
  const level = Math.min(5, 1 + stageIdx);
  if (ai.reactCd > 0) ai.reactCd--;
  if (ai.ticks > 0) ai.ticks--;

  // Anti-stall guarantee in Exhibition mode
  if (B.mode === "exhibition" && (B.stallTicks || 0) >= 85) {
    if (dist > 44) {
      if (dx < 0) cpu.inp.l = true; else cpu.inp.r = true;
      if (B.tick % 2 === 0 && arch === "zoner" && dist > 95) cpu.inp.sp = true;
      return;
    }
    if (cpu.state !== "attack") {
      if (cpu.superMeter >= 500) cpu.inp.sp = true;
      else if (B.tick % 3 === 0) { cpu.inp.lp = true; cpu.inp.hp = true; }
      else cpu.inp.hp = true;
      ai.reactCd = 10;
      return;
    }
  }

  // React to opponent projectiles
  const inProj = (B.projectiles || []).find(p => p.slot === oppSlot && Math.abs(p.x - chSelf.x) < 115 && ((p.vx > 0 && p.x <= chSelf.x) || (p.vx < 0 && p.x >= chSelf.x)));
  if (inProj && ai.reactCd <= 0) {
    if ((B.tick + stageIdx + aiSlot) % 3 === 0) {
      cpu.inp.u = true;
      if (dx < 0) cpu.inp.l = true; else cpu.inp.r = true;
      ai.reactCd = 18;
      return;
    }
    cpu.inp.grd = true;
    return;
  }

  // Hit-confirm chains & Beat Cancel while in an attack that connected
  if (cpu.state === "attack" && cpu.atkHitDone) {
    if (arch === "rushdown" && cpu.superMeter >= 250 && cpu.atkKind === "heavy" && (B.tick + aiSlot) % 3 === 0) {
      if (dx < 0) cpu.inp.l = true; else cpu.inp.r = true;
      cpu.inp.grd = true;
      return;
    }
    if (cpu.atkKind === "light") {
      cpu.inp.hp = true;
      return;
    }
    if ((cpu.atkKind === "heavy" || cpu.atkKind === "sweep") && (level >= 2 || B.mode === "exhibition")) {
      cpu.inp.sp = true;
      return;
    }
    if (cpu.atkKind === "rush" && cpu.superMeter >= 500) {
      cpu.inp.sp = true;
      return;
    }
  }

  // Defense against close attacks & jump-ins
  if (opp.state === "attack" && dist < 82) {
    if (chOpp.y < -18 && dist < 70 && level >= 2 && ai.reactCd <= 0 && ((B.tick + aiSlot) % 3 === 0)) {
      cpu.inp.sp = true;
      ai.reactCd = 24;
      return;
    }
    if (arch === "parry" && ai.reactCd <= 0 && ((B.tick + aiSlot) % 5 === 0)) {
      ai.plan = "parry";
      cpu.inp.grd = true;
      ai.reactCd = 10;
      return;
    }
    if (B.mode === "exhibition" ? ((B.tick + aiSlot * 2) % 5 < 2) : (((B.tick + aiSlot * 2) % (6 - Math.min(3, stageIdx))) !== 0)) {
      cpu.inp.grd = true;
      if (opp.atkKind === "crouchAtk" || opp.atkKind === "sweep") cpu.inp.d = true;
      return;
    }
  }

  if (ai.ticks <= 0) {
    const slotRoll = (B.tick + stageIdx * 7 + aiSlot * 5) % 10;
    if (dist > 115) {
      const zoneCut = arch === "zoner" ? 7 : arch === "rushdown" ? 1 : 3;
      ai.plan = slotRoll < zoneCut ? "zone" : "approach";
      ai.ticks = ai.plan === "zone" ? 8 : 20;
    } else if (dist > 56) {
      const zoneCut = arch === "zoner" ? 4 : 0;
      ai.plan = slotRoll < zoneCut ? "zone" : (slotRoll === 9 ? "back" : "approach");
      ai.ticks = ai.plan === "back" ? 10 : 16;
    } else {
      if (arch === "brawler") ai.plan = slotRoll < 4 ? "pressure_heavy" : slotRoll < 7 ? "sweep" : slotRoll === 8 ? "throw" : "pressure_light";
      else if (arch === "parry") ai.plan = slotRoll < 3 ? "parry" : slotRoll < 6 ? "pressure_heavy" : "pressure_light";
      else ai.plan = slotRoll < 3 ? "pressure_heavy" : slotRoll < 7 ? "pressure_light" : slotRoll === 7 ? "sweep" : "shimmy";
      ai.ticks = 14;
    }
  }

  if (ai.plan === "zone" && cpu.state !== "attack") {
    cpu.inp.sp = true;
    ai.plan = arch === "zoner" ? "back" : "approach";
    ai.ticks = 16;
  } else if (ai.plan === "approach" && dist > 42) {
    if (dx < 0) cpu.inp.l = true; else cpu.inp.r = true;
  } else if (ai.plan === "back" || ai.plan === "shimmy") {
    if (dx < 0) cpu.inp.r = true; else cpu.inp.l = true;
  } else if (dist <= 64 && ai.reactCd <= 0) {
    if (cpu.superMeter >= 500 && ((cpu.hp <= 350 && arch === "brawler") || (B.tick + aiSlot) % 16 === 0)) {
      cpu.inp.sp = true;
      ai.reactCd = 24;
    } else if (ai.plan === "throw" && dist <= 42) {
      cpu.inp.lp = true;
      cpu.inp.hp = true;
      ai.reactCd = 24;
    } else if (ai.plan === "sweep") {
      cpu.inp.d = true;
      cpu.inp.hp = true;
      ai.reactCd = 20;
    } else if (ai.plan === "pressure_heavy") {
      cpu.inp.hp = true;
      ai.reactCd = 18;
    } else {
      cpu.inp.lp = true;
      ai.reactCd = Math.max(10, 20 - stageIdx * 2);
    }
  } else if (dist > 46) {
    if (dx < 0) cpu.inp.l = true; else cpu.inp.r = true;
  }
}
function mgFightBuildArcadeQueue(rosterChars, libraryList, demoIds, p1Id) {
  const libMap = new Map((Array.isArray(libraryList) ? libraryList : []).map(n => [String(n).toLowerCase(), n]));
  const demoMap = new Map((Array.isArray(demoIds) ? demoIds : ["demo:synth_striker", "demo:beat_breaker"]).map(id => [id.replace(/^demo:/, "").toLowerCase(), id]));
  const queue = [], seen = new Set();
  const pushOpp = (id, name, stage, order) => {
    if (!id || seen.has(id)) return;
    seen.add(id);
    queue.push({ id, name: name || id.replace(/^demo:/, ""), stage: stage || "", order: order || 1 });
  };
  const sel = Array.isArray(rosterChars) ? rosterChars : [];
  const sorted = sel.filter(c => c && !c.exclude && !c.isRandom && c.hidden !== 2).slice().sort((a, b) => (a.order || 1) - (b.order || 1));
  for (const sc of sorted) {
    const low = String(sc.id || "").toLowerCase();
    const hit = libMap.get(low) || demoMap.get(low);
    if (!hit || hit === p1Id) continue;
    pushOpp(hit, sc.name || hit, sc.stage || "", sc.order || 1);
    if (queue.length >= 8) break;
  }
  for (const n of (Array.isArray(libraryList) ? libraryList : [])) {
    if (n !== p1Id) pushOpp(n, n, "", 1);
    if (queue.length >= 8) break;
  }
  for (const did of demoMap.values()) {
    if (did !== p1Id) pushOpp(did, did === "demo:beat_breaker" ? "Nova-808" : "Kairo-95", "", 1);
  }
  if (!queue.length) pushOpp(p1Id === "demo:beat_breaker" ? "demo:synth_striker" : "demo:beat_breaker", p1Id === "demo:beat_breaker" ? "Kairo-95" : "Nova-808", "", 1);
  return queue.slice(0, 8);
}
function mgFightNextRound() {
  const B = MG.brawler;
  B.round = (B.round || 1) + 1;
  B.timerFrames = 99 * 60;
  B.koFreeze = 0;
  B.hitstop = 0;
  B.superFlash = 0;
  B.superSlot = -1;
  B.superName = "";
  B.koFlash = 0;
  B.firstAttackDone = false;
  B.roundOverTicks = 0;
  B.winner = -1;
  B.introTicks = 0;
  B.perfectRound = false;
  B.doubleKo = false;
  B.shakeTicks = 0;
  B.shakeAmp = 0;
  B.projectiles = [];
  B.popups = [];
  B.comboDisplay = [{ count: 0, dmg: 0, ticks: 0, pop: 0 }, { count: 0, dmg: 0, ticks: 0, pop: 0 }];
  MG.cam.x = 0; MG.cam.y = 0; MG.cam.zoom = 1; MG.cam.shakeX = 0; MG.cam.shakeY = 0;
  for (let i = 0; i < 2; i++) {
    const prevMeter = B.f[i] ? B.f[i].superMeter : 0;
    const prevInp = B.f[i] ? Object.assign({}, B.f[i].inp) : { l: false, r: false, u: false, d: false, lp: false, hp: false, sp: false, grd: false };
    B.f[i] = mgResetFighter(i);
    B.f[i].superMeter = prevMeter;
    B.f[i].inp = prevInp;
    const ch = MG.chars[i];
    if (ch) {
      ch.mode = "manual";
      ch.x = i === 0 ? -64 : 64;
      ch.y = 0;
      ch.flip = i === 1;
      ch.enabled = true;
      B.f[i].airJumpsLeft = mgFighterPhys(ch).airjumpNum;
      mgCharSetAction(ch, ch.sem?.idle ?? 0, false);
    }
  }
  const isFinal = B.roundsToWin > 1 && B.wins[0] === B.roundsToWin - 1 && B.wins[1] === B.roundsToWin - 1;
  const role = isFinal ? "final" : ("round" + Math.min(3, B.round));
  if (B.useIntro) {
    B.introTicks = 46;
    for (let i = 0; i < 2; i++) {
      B.f[i].state = "intro";
      const ch = MG.chars[i];
      if (ch) mgCharSetAction(ch, ch.sem?.intro ?? ch.sem?.taunt ?? ch.sem?.idle ?? 0, false);
    }
    B.soundEvents.push({ slot: 0, role: "intro", kind: "clash", announcer: role });
    mgShowBanner(isFinal ? "FINAL ROUND" : `ROUND ${B.round}`, { kind: "clash", dur: 900 });
  } else {
    B.soundEvents.push({ slot: 0, role: "taunt", kind: "clash", announcer: role });
    mgShowBanner(isFinal ? "FINAL ROUND - FIGHT!" : `ROUND ${B.round} - FIGHT!`, { kind: "clash", dur: 1100 });
  }
  MG.dirty = true;
}
function mgFightStart(opts) {
  const o = opts && typeof opts === "object" ? opts : {};
  const B = MG.brawler;
  if (o.mode && ["training", "versus", "2p", "arcade", "exhibition"].includes(o.mode)) B.mode = o.mode;
  if (o.cpuMode && ["stand", "guard", "sparring", "p2"].includes(o.cpuMode)) B.cpuMode = o.cpuMode;
  if ((B.mode === "arcade" || B.mode === "exhibition") && B.cpuMode === "p2") B.cpuMode = "sparring";
  if ("rhythmBonus" in o && o.rhythmBonus !== undefined) B.rhythmBonus = !!o.rhythmBonus;
  if ("trainingHud" in o && o.trainingHud !== undefined) B.trainingHud = !!o.trainingHud;
  if ("liveUi" in o) B.liveUi = !!o.liveUi;
  B.useIntro = ("intro" in o ? !!o.intro : !!B.liveUi) && B.mode !== "training";
  B.active = true;
  B.round = 1;
  B.roundsToWin = B.mode === "training" ? 0 : B.mode === "exhibition" ? 1 : (Number.isFinite(+o.roundsToWin) ? Math.max(1, Math.min(5, Math.round(+o.roundsToWin))) : 2);
  B.wins = [0, 0];
  B.roundOverTicks = 0;
  B.matchWinner = -1;
  B.perfectRound = false;
  B.doubleKo = false;
  B.shakeTicks = 0;
  B.shakeAmp = 0;
  B.superFlash = 0;
  B.superSlot = -1;
  B.superName = "";
  B.koFlash = 0;
  B.firstAttackDone = false;
  B.projectiles = [];
  B.popups = [];
  B.comboDisplay = [{ count: 0, dmg: 0, ticks: 0, pop: 0 }, { count: 0, dmg: 0, ticks: 0, pop: 0 }];
  B.timerFrames = 99 * 60;
  B.tick = 0;
  B.stallTicks = 0;
  if (!o.keepCutscene && MG.cutscene) MG.cutscene.active = false;
  B.frameData = { adv: 0, startup: 0, recovery: 0, onBlock: false, label: "", ticks: 0 };
  if (B.dummyLab) { B.dummyLab.recActive = false; B.dummyLab.playActive = false; B.dummyLab.recTick = 0; B.dummyLab.playTick = 0; B.dummyLab.prevState = "idle"; }
  if (B.comboLab) { B.comboLab.active = false; B.comboLab.mode = "off"; B.comboLab.tick = 0; B.comboLab.cleared = false; }
  if (o.exhibition && typeof o.exhibition === "object") {
    B.exhibition = Object.assign({ betOpen: false, archetypes: ["rushdown", "parry"], odds: [1.8, 2.0], streaks: [0, 0] }, o.exhibition);
  } else if (B.mode === "exhibition") {
    B.exhibition = Object.assign({ betOpen: false, archetypes: ["rushdown", "parry"], odds: [1.8, 2.0], streaks: [0, 0] }, B.exhibition || {});
  }
  B.introTicks = 0;
  B.koFreeze = 0;
  B.hitstop = 0;
  B.winner = -1;
  B.soundEvents = [];
  if (MG.cutscene) MG.cutscene.active = false;
  B.lastBeatMs = typeof performance !== "undefined" ? performance.now() : 0;
  MG.cam.x = 0; MG.cam.y = 0; MG.cam.zoom = 1; MG.cam.shakeX = 0; MG.cam.shakeY = 0;
  if (Array.isArray(o.arcadeQueue)) {
    B.arcade = {
      active: B.mode === "arcade",
      stageIdx: Math.max(0, o.arcadeStageIdx | 0),
      totalStages: o.arcadeQueue.length,
      queue: o.arcadeQueue.slice(),
      streak: Math.max(0, o.arcadeStreak | 0),
      stageClear: false,
      cleared: false
    };
  } else if (B.mode !== "arcade") {
    B.arcade = { active: false, stageIdx: 0, totalStages: 0, queue: [], streak: 0, stageClear: false, cleared: false };
  }
  B.f = [mgResetFighter(0), mgResetFighter(1)];
  for (let i = 0; i < 2; i++) {
    const ch = MG.chars[i];
    if (ch) {
      ch.mode = "manual";
      ch.x = i === 0 ? -64 : 64;
      ch.y = 0;
      ch.flip = i === 1;
      ch.enabled = true;
      B.f[i].airJumpsLeft = mgFighterPhys(ch).airjumpNum;
      mgCharSetAction(ch, B.useIntro ? (ch.sem?.intro ?? ch.sem?.taunt ?? ch.sem?.idle ?? 0) : (ch.sem?.idle ?? 0), false);
    }
  }
  if (MG.motifStyle === "off") MG.motifStyle = "cps2";
  MG.paused = false;
  MG.dirty = true;
  if (B.mode !== "training") {
    const stageTag = B.arcade && B.arcade.active ? `STAGE ${(B.arcade.stageIdx || 0) + 1} - ` : "";
    if (B.useIntro) {
      B.introTicks = 46;
      B.f[0].state = "intro";
      B.f[1].state = "intro";
      B.soundEvents.push({ slot: 0, role: "intro", kind: "clash", announcer: "round1" });
      mgShowBanner(stageTag + "ROUND 1", { kind: "clash", dur: 900 });
    } else {
      B.soundEvents.push({ slot: 0, role: "taunt", kind: "clash", announcer: "round1" });
      mgShowBanner(stageTag + "ROUND 1 - FIGHT!", { kind: "clash", dur: 1100 });
    }
  } else {
    mgShowBanner("TRAINING!", { kind: "clash", dur: 1100 });
  }
  return mgFightState();
}
function mgFightStop() {
  const B = MG.brawler;
  B.active = false;
  if (B.comboLab) { B.comboLab.active = false; B.comboLab.mode = "off"; B.comboLab.tick = 0; }
  B.frameData = { adv: 0, startup: 0, recovery: 0, onBlock: false, label: "", ticks: 0 };
  if (B.dummyLab) { B.dummyLab.recActive = false; B.dummyLab.playActive = false; B.dummyLab.recTick = 0; B.dummyLab.playTick = 0; B.dummyLab.prevState = "idle"; }
  B.slowMo = false;
  B.koFreeze = 0;
  B.hitstop = 0;
  B.superFlash = 0;
  B.superSlot = -1;
  B.superName = "";
  B.koFlash = 0;
  B.firstAttackDone = false;
  B.projectiles = [];
  B.popups = [];
  B.comboDisplay = [{ count: 0, dmg: 0, ticks: 0, pop: 0 }, { count: 0, dmg: 0, ticks: 0, pop: 0 }];
  B.roundOverTicks = 0;
  B.shakeTicks = 0;
  B.shakeAmp = 0;
  B.soundEvents = [];
  if (MG.cutscene) MG.cutscene.active = false;
  MG.cam.y = MG.camY || 0;
  MG.cam.zoom = 1;
  MG.cam.shakeX = 0;
  MG.cam.shakeY = 0;
  for (let i = 0; i < 2; i++) {
    const ch = MG.chars[i];
    if (ch) {
      ch.y = 0;
      ch.mode = "auto";
      mgCharSetAction(ch, ch.sem?.idle ?? 0, false);
    }
  }
  MG.dirty = true;
  return false;
}
function mgFightReset() {
  const B = MG.brawler;
  return mgFightStart(B.arcade && B.arcade.active ? { mode: B.mode, intro: B.useIntro || B.liveUi, arcadeQueue: B.arcade.queue, arcadeStageIdx: B.arcade.stageIdx, arcadeStreak: B.arcade.streak } : { intro: B.useIntro || B.liveUi });
}
function mgFightSetMode(mode) {
  const B = MG.brawler;
  if (["training", "versus", "2p", "arcade", "exhibition"].includes(mode)) B.mode = mode;
  if (mode === "2p") B.cpuMode = "p2";
  else if (B.cpuMode === "p2" || mode === "exhibition") B.cpuMode = (mode === "versus" || mode === "arcade" || mode === "exhibition") ? "sparring" : "stand";
  if (B.active) mgFightStart({});
  return B.mode;
}
function mgFightSetExhibition(cfg) {
  const B = MG.brawler;
  const o = cfg && typeof cfg === "object" ? cfg : {};
  const ex = B.exhibition || (B.exhibition = { betOpen: false, archetypes: ["rushdown", "parry"], odds: [1.8, 2.0], streaks: [0, 0] });
  if ("betOpen" in o) ex.betOpen = !!o.betOpen;
  if (Array.isArray(o.archetypes) && o.archetypes.length >= 2) ex.archetypes = [String(o.archetypes[0] || "rushdown"), String(o.archetypes[1] || "parry")];
  if (Array.isArray(o.odds) && o.odds.length >= 2) ex.odds = [Number(o.odds[0]) || 1.8, Number(o.odds[1]) || 1.8];
  if (Array.isArray(o.streaks) && o.streaks.length >= 2) ex.streaks = [o.streaks[0] | 0, o.streaks[1] | 0];
  if (B.f && B.f[0] && B.f[0].ai) B.f[0].ai.archetype = ex.archetypes[0];
  if (B.f && B.f[1] && B.f[1].ai) B.f[1].ai.archetype = ex.archetypes[1];
  B.stallTicks = 0;
  MG.dirty = true;
  return Object.assign({}, ex);
}
function mgFightSetCpu(cpu) {
  const B = MG.brawler;
  if (["stand", "guard", "sparring", "p2"].includes(cpu)) B.cpuMode = cpu;
  if (cpu === "p2") B.mode = "2p";
  return B.cpuMode;
}
function mgFightSetRhythm(on) {
  MG.brawler.rhythmBonus = !!on;
  return MG.brawler.rhythmBonus;
}
function mgBuildComboReels(ch0) {
  const cmds = ch0 && ch0.cmd && Array.isArray(ch0.cmd.commands) ? ch0.cmd.commands : [];
  const nameOf = (mot, fb) => {
    const hit = cmds.find(c => c.motion === mot);
    return hit ? hit.name.replace(/[_-]+/g, " ").slice(0, 18) : fb;
  };
  const spName = nameOf("qcf", "Special Strike");
  const dpName = nameOf("dp", "Rising Upper");
  const rushName = nameOf("qcb", "Rush Assault");
  const hypName = nameOf("2qcf", "Hyper Finale");
  return [
    {
      id: "bnb",
      name: "Magic Series B&B",
      p1Offset: -42, p2Offset: 0, meter: 400,
      steps: [
        { label: "Light Strike (LP)", match: "light" },
        { label: "Heavy Followup (HP)", match: "heavy" },
        { label: spName + " (QCF)", match: "special" }
      ],
      script: [
        [2, 0, { lp: true }], [5, 0, { lp: false }],
        [7, 0, { hp: true }], [10, 0, { hp: false }],
        [13, 0, { d: true, l: false, r: false }], [14, 0, { d: true, r: true }], [15, 0, { d: false, r: true, hp: true }], [19, 0, { r: false, hp: false, d: false }]
      ]
    },
    {
      id: "wallbounce",
      name: "Wall-Bounce Beat Cancel",
      nearWall: true, meter: 750,
      steps: [
        { label: "Heavy Starter (HP)", match: "heavy" },
        { label: rushName + " Wall Bounce", match: "rush" },
        { label: "Beat Cancel (→ + Guard)", match: "beatCancel" },
        { label: dpName + " Juggle", match: "dp" },
        { label: "Sweep OTG (↓+HP)", match: "sweep" }
      ],
      script: [
        [2, 0, { hp: true }], [5, 0, { hp: false }],
        [7, 0, { d: true, l: false, r: false }], [8, 0, { d: true, l: true }], [9, 0, { d: false, l: true, hp: true }], [12, 0, { l: false, hp: false, d: false }],
        [16, 0, { d: false, l: false, r: true, grd: true }], [19, 0, { r: false, grd: false }],
        [25, 0, { d: false, l: false, r: true }], [26, 0, { r: false, d: true }], [27, 0, { d: true, r: true, hp: true }], [30, 0, { d: false, r: false, hp: false }],
        [52, 0, { l: false, r: false, d: true, hp: true }], [57, 0, { d: false, hp: false }]
      ]
    },
    {
      id: "desk",
      name: "Desk Showcase Reel",
      nearWall: true, meter: 1000,
      steps: [
        { label: "Beat Parry (Tap Guard)", match: "parry" },
        { label: "Light → Heavy Confirm", match: "light" },
        { label: "Heavy Punish (HP)", match: "heavy" },
        { label: "Beat Cancel (→ + Guard)", match: "beatCancel" },
        { label: rushName + " (↓↙←+HP)", match: "rush" },
        { label: "Super Cancel → " + hypName, match: "hyper" }
      ],
      script: [
        [2, 0, { grd: true }], [3, 1, { lp: true }], [6, 0, { grd: false }], [7, 1, { lp: false }],
        [9, 0, { lp: true }], [12, 0, { lp: false }],
        [14, 0, { hp: true }], [17, 0, { hp: false }],
        [19, 0, { l: false, d: false, r: true, grd: true }], [22, 0, { r: false, grd: false }],
        [27, 0, { l: false, r: false, d: true }], [28, 0, { d: true, l: true }], [29, 0, { d: false, l: true, hp: true }], [32, 0, { d: false, l: false, hp: false }],
        [36, 0, { l: false, r: false, d: true }], [37, 0, { d: true, r: true }], [38, 0, { d: false, r: true }], [39, 0, { r: false, d: true }], [40, 0, { d: true, r: true }], [41, 0, { d: false, r: true, hp: true, sp: true }], [47, 0, { d: false, r: false, hp: false, sp: false }]
      ]
    }
  ];
}
function mgComboLabNoteAction(B, kind) {
  const cl = B && B.comboLab;
  if (!cl || !cl.active || cl.cleared) return;
  const tr = Array.isArray(cl.trials) ? cl.trials[cl.trialIdx] : null;
  if (!tr || !Array.isArray(tr.steps) || cl.stepIdx >= tr.steps.length) return;
  const cur = tr.steps[cl.stepIdx];
  const ok = cur.match === kind
    || (cur.match === "rush" && (kind === "special" || kind === "rush"))
    || (cur.match === "dp" && (kind === "dp" || kind === "special" || kind === "heavy"))
    || (cur.match === "sweep" && (kind === "sweep" || kind === "crouchAtk" || kind === "otg"));
  if (!ok) return;
  cl.stepIdx++;
  if (cl.stepIdx >= tr.steps.length) {
    cl.cleared = true;
    cl.clearTicks = 56;
    const txt = cl.mode === "demo" ? "SHOWCASE CLEAR!" : "TRIAL CLEAR!";
    mgAddPopup(txt, (MG.chars[0]?.x || 0), -86, "#4ade80", { scale: 1.25 });
    mgShowBanner(txt, { kind: "super", dur: 1500 });
    B.soundEvents.push({ slot: 0, role: "win", kind: "superFlash" });
  }
}
function mgComboLabSetupTrial(trialIdx, mode, opts) {
  const o = opts && typeof opts === "object" ? opts : {};
  const B = MG.brawler;
  if (!B.active || B.mode !== "training") {
    mgFightStart({ mode: "training", cpuMode: "stand", rhythmBonus: B.rhythmBonus, trainingHud: true, intro: false, liveUi: B.liveUi });
  } else {
    mgFightStart({ mode: "training", cpuMode: "stand", rhythmBonus: B.rhythmBonus, trainingHud: true, intro: false, liveUi: B.liveUi });
  }
  const trials = mgBuildComboReels(MG.chars[0]);
  const idx = Math.max(0, Math.min(trials.length - 1, trialIdx | 0));
  const tr = trials[idx];
  const st = MG.stage;
  const br = mgStageArenaBounds(st).right;
  const c0 = MG.chars[0], c1 = MG.chars[1];
  if (c0 && c1) {
    if (tr.nearWall) { c0.x = Math.min(br - 46, 56); c1.x = c0.x + 28; }
    else { c0.x = tr.p1Offset ?? -42; c1.x = tr.p2Offset ?? 0; }
    c0.y = 0; c1.y = 0; c0.flip = false; c1.flip = true;
    mgCharSetAction(c0, c0.sem?.idle ?? 0, false);
    mgCharSetAction(c1, c1.sem?.idle ?? 0, false);
  }
  B.f[0].superMeter = tr.meter ?? 1000;
  B.f[0].hp = B.f[0].maxHp;
  B.f[1].hp = B.f[1].maxHp;
  B.comboLab = {
    active: true,
    mode: mode === "trial" ? "trial" : "demo",
    trialIdx: idx,
    trials,
    stepIdx: 0,
    tick: 0,
    cleared: false,
    loop: "loop" in o ? !!o.loop : (mode !== "trial"),
    clearTicks: 0,
    script: tr.script.map(ev => [ev[0], ev[1], Object.assign({}, ev[2])])
  };
  mgShowBanner(mode === "demo" ? ("DESK REEL: " + tr.name.toUpperCase()) : ("TRIAL: " + tr.name.toUpperCase()), { kind: "clash", dur: 1100 });
  MG.dirty = true;
  return mgFightComboTrials();
}
function mgFightComboTrials() {
  const B = MG.brawler;
  const trials = (B.comboLab && Array.isArray(B.comboLab.trials) && B.comboLab.trials.length)
    ? B.comboLab.trials
    : mgBuildComboReels(MG.chars[0]);
  const cl = B.comboLab || {};
  return {
    active: !!cl.active,
    mode: cl.mode || "off",
    trialIdx: cl.trialIdx || 0,
    stepIdx: cl.stepIdx || 0,
    cleared: !!cl.cleared,
    slowMo: !!B.slowMo,
    trials: trials.map((t, i) => ({
      idx: i, id: t.id, name: t.name,
      steps: t.steps.map((s, si) => ({ label: s.label, match: s.match, done: !!cl.active && i === cl.trialIdx && (!!cl.cleared || si < (cl.stepIdx || 0)) }))
    }))
  };
}
function mgFightStartComboDemo(trialIdx, opts) { return mgComboLabSetupTrial(trialIdx ?? 2, "demo", opts); }
function mgFightStartComboTrial(trialIdx) { return mgComboLabSetupTrial(trialIdx ?? 0, "trial", { loop: false }); }
function mgFightStopComboLab() {
  const B = MG.brawler;
  if (B && B.comboLab) {
    B.comboLab.active = false;
    B.comboLab.mode = "off";
    B.comboLab.tick = 0;
  }
  for (const fi of (B.f || [])) fi.inp = { l: false, r: false, u: false, d: false, lp: false, hp: false, sp: false, grd: false, tnt: false };
  MG.dirty = true;
  return false;
}
function mgFightSetTrainingHud(on) {
  MG.brawler.trainingHud = !!on;
  MG.dirty = true;
  return MG.brawler.trainingHud;
}
function mgFightSetSlowMo(on) {
  MG.brawler.slowMo = !!on;
  MG.dirty = true;
  return MG.brawler.slowMo;
}
function mgFightDummyRecord(on) {
  const B = MG.brawler;
  if (!B || !B.dummyLab) return false;
  const want = on !== undefined ? !!on : !B.dummyLab.recActive;
  if (want) {
    if (!B.active || B.mode !== "training") mgFightStart({ mode: "training", cpuMode: "stand", trainingHud: true, intro: false, liveUi: B.liveUi });
    B.cpuMode = "stand";
    B.dummyLab.playActive = false;
    B.dummyLab.recActive = true;
    B.dummyLab.recTick = 0;
    B.dummyLab.frames = [];
    B.dummyLab._prevSnap = "";
    mgShowBanner("REC DUMMY (USE P1 CONTROLS)", { kind: "clash", dur: 950 });
  } else {
    B.dummyLab.recActive = false;
    B.dummyLab._prevSnap = "";
    if (B.f && B.f[1]) B.f[1].inp = { l: false, r: false, u: false, d: false, lp: false, hp: false, sp: false, grd: false, tnt: false };
    mgShowBanner(`SAVED DUMMY (${B.dummyLab.frames.length} EVENTS)`, { kind: "clash", dur: 850 });
  }
  MG.dirty = true;
  return B.dummyLab.recActive;
}
function mgFightDummyPlay(on, opts) {
  const B = MG.brawler;
  const o = opts && typeof opts === "object" ? opts : {};
  if (!B || !B.dummyLab) return false;
  const want = on !== undefined ? !!on : !B.dummyLab.playActive;
  if (want && B.dummyLab.frames.length) {
    if (!B.active || B.mode !== "training") mgFightStart({ mode: "training", cpuMode: "stand", trainingHud: true, intro: false, liveUi: B.liveUi });
    B.cpuMode = "stand";
    B.dummyLab.recActive = false;
    B.dummyLab.playActive = true;
    B.dummyLab.loop = "loop" in o ? !!o.loop : true;
    B.dummyLab.playTick = 0;
    B.dummyLab.playLen = Math.max(12, B.dummyLab.recTick || (B.dummyLab.frames[B.dummyLab.frames.length - 1][0] + 6));
    mgShowBanner("PLAYING DUMMY ROUTINE", { kind: "clash", dur: 800 });
  } else {
    B.dummyLab.playActive = false;
    if (B.f && B.f[1]) B.f[1].inp = { l: false, r: false, u: false, d: false, lp: false, hp: false, sp: false, grd: false, tnt: false };
  }
  MG.dirty = true;
  return B.dummyLab.playActive;
}
function mgFightDummyReversal(mode) {
  const B = MG.brawler;
  if (!B || !B.dummyLab) return "off";
  const allow = ["off", "light", "dp", "parry", "sweep"];
  if (mode && allow.includes(mode)) B.dummyLab.reversal = mode;
  else B.dummyLab.reversal = allow[(allow.indexOf(B.dummyLab.reversal) + 1) % allow.length];
  B.trainingHud = true;
  if (B.dummyLab.reversal !== "off") mgShowBanner("REVERSAL: " + B.dummyLab.reversal.toUpperCase(), { kind: "clash", dur: 850 });
  MG.dirty = true;
  return B.dummyLab.reversal;
}
function mgFightExportComboRecipe(trialIdx) {
  const B = MG.brawler;
  const trials = (B.comboLab && Array.isArray(B.comboLab.trials) && B.comboLab.trials.length)
    ? B.comboLab.trials
    : mgBuildComboReels(MG.chars[0]);
  const idx = Math.max(0, Math.min(trials.length - 1, trialIdx ?? (B.comboLab?.trialIdx || 0)));
  const tr = trials[idx];
  if (!tr) return null;
  return JSON.stringify({
    v: 1,
    name: String(tr.name || "Custom Recipe").slice(0, 36),
    nearWall: !!tr.nearWall,
    meter: Math.max(0, Math.min(1000, Number(tr.meter) || 1000)),
    steps: (tr.steps || []).slice(0, 12).map(s => ({ label: String(s.label || "").slice(0, 32), match: String(s.match || "light").slice(0, 16) })),
    script: (tr.script || []).slice(0, 120)
  });
}
function mgFightImportComboRecipe(rawInput) {
  let obj;
  try { obj = typeof rawInput === "string" ? JSON.parse(rawInput) : rawInput; } catch { return { ok: false, error: "invalid_json" }; }
  if (!obj || typeof obj !== "object" || Array.isArray(obj) || obj.v !== 1) return { ok: false, error: "unsupported_recipe_version" };
  if (!Array.isArray(obj.steps) || obj.steps.length < 1 || obj.steps.length > 12) return { ok: false, error: "invalid_steps" };
  if (!Array.isArray(obj.script) || obj.script.length < 1 || obj.script.length > 120) return { ok: false, error: "invalid_script" };
  const validKeys = new Set(["l", "r", "u", "d", "lp", "hp", "sp", "grd", "tnt"]);
  const validMatch = new Set(["parry", "light", "heavy", "crouchAtk", "sweep", "airAtk", "special", "dp", "rush", "hyper", "throw", "beatCancel", "otg"]);
  const cleanSteps = [];
  for (const s of obj.steps) {
    if (!s || typeof s !== "object" || Array.isArray(s)) return { ok: false, error: "bad_step" };
    const m = String(s.match || "");
    if (!validMatch.has(m)) return { ok: false, error: "bad_step_match" };
    cleanSteps.push({ label: String(s.label || m).replace(/[^\x20-\x7e]/g, "").trim().slice(0, 36) || m, match: m });
  }
  const cleanScript = [];
  for (const ev of obj.script) {
    if (!Array.isArray(ev) || ev.length < 3 || !ev[2] || typeof ev[2] !== "object" || Array.isArray(ev[2])) return { ok: false, error: "bad_script_event" };
    const tick = Math.round(Number(ev[0]));
    const slot = ev[1] === 1 ? 1 : (ev[1] === 0 ? 0 : -1);
    if (!Number.isInteger(tick) || tick < 0 || tick > 400 || slot < 0) return { ok: false, error: "bad_script_tick" };
    const cleanPatch = {};
    for (const k of Object.keys(ev[2])) {
      if (!validKeys.has(k) || typeof ev[2][k] !== "boolean") return { ok: false, error: "bad_script_key" };
      cleanPatch[k] = ev[2][k];
    }
    cleanScript.push([tick, slot, cleanPatch]);
  }
  cleanScript.sort((a, b) => a[0] - b[0]);
  const cleanName = String(obj.name || "Imported Recipe").replace(/[^\x20-\x7e]/g, "").trim().slice(0, 36) || "Imported Recipe";
  const customTrial = {
    id: "custom_recipe",
    name: cleanName,
    nearWall: !!obj.nearWall,
    meter: Math.max(0, Math.min(1000, Math.round(Number(obj.meter) || 1000))),
    steps: cleanSteps,
    script: cleanScript
  };
  const B = MG.brawler;
  const baseTrials = mgBuildComboReels(MG.chars[0]).filter(t => t.id !== "custom_recipe");
  baseTrials.push(customTrial);
  const idx = baseTrials.length - 1;
  mgFightStart({ mode: "training", cpuMode: "stand", rhythmBonus: B.rhythmBonus, trainingHud: true, intro: false, liveUi: B.liveUi });
  const c0 = MG.chars[0], c1 = MG.chars[1];
  const br = mgStageArenaBounds(MG.stage).right;
  if (c0 && c1) {
    if (customTrial.nearWall) { c0.x = Math.min(br - 46, 56); c1.x = c0.x + 28; }
    else { c0.x = -42; c1.x = 0; }
    c0.y = 0; c1.y = 0; c0.flip = false; c1.flip = true;
    mgCharSetAction(c0, c0.sem?.idle ?? 0, false);
    mgCharSetAction(c1, c1.sem?.idle ?? 0, false);
  }
  B.f[0].superMeter = customTrial.meter;
  B.comboLab = {
    active: true,
    mode: "demo",
    trialIdx: idx,
    trials: baseTrials,
    stepIdx: 0,
    tick: 0,
    cleared: false,
    loop: true,
    clearTicks: 0,
    script: cleanScript.map(ev => [ev[0], ev[1], Object.assign({}, ev[2])])
  };
  mgShowBanner("RECIPE: " + cleanName.toUpperCase(), { kind: "clash", dur: 1100 });
  MG.dirty = true;
  return { ok: true, trialIdx: idx, name: cleanName };
}
function mgFightSetInput(slotIdx, patch) {
  const slot = slotIdx === 1 ? 1 : 0;
  const fi = MG.brawler && MG.brawler.f && MG.brawler.f[slot];
  if (!fi || !patch || typeof patch !== "object") return;
  for (const k of ["l", "r", "u", "d", "lp", "hp", "sp", "grd", "tnt"]) {
    if (k in patch && patch[k] !== undefined) fi.inp[k] = !!patch[k];
  }
}
function mgStepFight(st, now, audioCtx) {
  const B = MG.brawler;
  if (!B || !B.active || !st || !st.ok) return;
  const tNow = Number.isFinite(now) ? now : (typeof performance !== "undefined" ? performance.now() : B.tick * 16.667);
  const playing = !!(audioCtx && audioCtx.playing);
  const bpm = Number(audioCtx && audioCtx.bpm) || 0;
  const bass = Number(audioCtx && audioCtx.bass) || 0;
  B.beatPeriodMs = (playing && bpm >= 55 && bpm <= 240) ? Math.round(60000 / bpm) : 500;
  if (!B.lastBeatMs) B.lastBeatMs = tNow;
  if (playing && bass >= 0.48 && (tNow - B.lastBeatMs) >= B.beatPeriodMs * 0.68) B.lastBeatMs = tNow;
  else if ((tNow - B.lastBeatMs) > B.beatPeriodMs * 4) B.lastBeatMs = tNow;

  B.tick++;
  if (B.koFlash > 0) B.koFlash--;
  if (Array.isArray(B.popups) && B.popups.length) {
    B.popups = B.popups.filter(p => { p.tick++; return p.tick < p.dur; });
  }
  if (Array.isArray(B.comboDisplay)) {
    for (const cd of B.comboDisplay) {
      if (cd.pop > 0) cd.pop--;
      if (cd.ticks > 0) cd.ticks--;
    }
  }
  if (B.shakeTicks > 0 && !mgRM()) {
    B.shakeTicks--;
    const mag = Math.max(1, Math.round(B.shakeAmp * (B.shakeTicks / 14)));
    MG.cam.shakeX = (B.tick % 2 ? 1 : -1) * mag;
    MG.cam.shakeY = ((B.tick >> 1) % 2 ? 1 : -1) * Math.max(1, Math.floor(mag * 0.6));
  } else {
    B.shakeTicks = 0;
    MG.cam.shakeX = 0;
    MG.cam.shakeY = 0;
  }

  const c0 = MG.chars[0], c1 = MG.chars[1];
  if (!c0 || !c0.ok || !c1 || !c1.ok) return;

  // Deterministic Desk Combo Showcase driver (advances only outside freezes so hitstop/superFlash never desyncs)
  const cl = B.comboLab;
  const demoSlowSkip = (B.koFreeze > 0 && (B.koFreeze % 3 !== 0)) || (B.slowMo && (B.f[0].comboCount >= 3 || B.f[1].comboCount >= 3) && (B.tick % 2 === 1));
  if (cl && cl.active && cl.mode === "demo" && !demoSlowSkip && B.superFlash <= 0 && B.hitstop <= 0 && B.introTicks <= 0) {
    cl.tick++;
    for (const ev of cl.script) {
      if (ev[0] === cl.tick && B.f[ev[1]]) {
        const tgtInp = B.f[ev[1]].inp;
        for (const key of Object.keys(ev[2])) tgtInp[key] = !!ev[2][key];
      }
    }
    if (cl.cleared) {
      if (cl.loop && --cl.clearTicks <= 0) {
        mgComboLabSetupTrial(cl.trialIdx, "demo", { loop: true });
        return;
      }
    } else if (cl.loop && cl.tick >= 165) {
      mgComboLabSetupTrial(cl.trialIdx, "demo", { loop: true });
      return;
    }
  }

  // Compute CPU inputs for Exhibition (both P1+P2) or VS/Arcade/Training (P2 only), or Training Dummy Record/Play/Reversal
  const dl = B.dummyLab;
  const dummyBusy = !!(B.mode === "training" && dl && (dl.recActive || dl.playActive));
  if (B.mode === "training" && dl && !(cl && cl.active && cl.mode === "demo") && B.superFlash <= 0 && B.hitstop <= 0 && B.introTicks <= 0) {
    if (dl.recActive) {
      dl.recTick++;
      const cur2 = B.f[1].inp;
      const snap = ["l", "r", "u", "d", "lp", "hp", "sp", "grd", "tnt"].map(k => cur2[k] ? "1" : "0").join("");
      if (snap !== dl._prevSnap) {
        dl._prevSnap = snap;
        const patch = {};
        for (const k of ["l", "r", "u", "d", "lp", "hp", "sp", "grd", "tnt"]) patch[k] = !!cur2[k];
        dl.frames.push([dl.recTick, patch]);
      }
      if (dl.recTick >= (dl.maxTicks || 360) || dl.frames.length >= 240) {
        dl.recActive = false;
        mgShowBanner(`DUMMY RECORDED (${dl.frames.length} STEPS)`, { kind: "clash", dur: 900 });
      }
    } else if (dl.playActive && dl.frames.length) {
      dl.playTick++;
      for (const ev of dl.frames) {
        if (ev[0] === dl.playTick) {
          for (const k of Object.keys(ev[1])) B.f[1].inp[k] = !!ev[1][k];
        }
      }
      const maxLen = Math.max(12, dl.playLen || dl.recTick || (dl.frames[dl.frames.length - 1][0] + 6));
      if (dl.playTick >= maxLen) {
        if (dl.loop) {
          dl.playTick = 0;
          B.f[1].inp = { l: false, r: false, u: false, d: false, lp: false, hp: false, sp: false, grd: false, tnt: false };
        } else {
          dl.playActive = false;
        }
      }
    }
  }
  if (B.frameData && B.frameData.ticks > 0) B.frameData.ticks--;

  if (B.mode === "exhibition" && !(cl && cl.active && cl.mode === "demo")) {
    mgStepCpuAi(B.f[0], B.f[1], c1, c0, B, 0);
    mgStepCpuAi(B.f[1], B.f[0], c0, c1, B, 1);
    if (B.winner < 0 && B.introTicks <= 0 && !(B.exhibition && B.exhibition.betOpen)) B.stallTicks = (B.stallTicks || 0) + 1;
  } else if (B.cpuMode !== "p2" && !dummyBusy && !(cl && cl.active && cl.mode === "demo")) {
    mgStepCpuAi(B.f[1], B.f[0], c0, c1, B, 1);
  }
  if (B.mode === "training" && dl && dl.reversal && dl.reversal !== "off" && B.winner < 0 && !(cl && cl.active && cl.mode === "demo")) {
    const f1 = B.f[1];
    const prevS = dl.prevState || "idle";
    if ((prevS === "hit" || prevS === "guard" || prevS === "wakeup" || prevS === "knockdown") && f1.state === "idle") {
      if (dl.reversal === "parry") {
        f1.parryTicks = 8;
        f1.inp.grd = true;
        mgAddPopup("REVERSAL PARRY!", c1.x, -68, "#5ef2ff", { scale: 1.05 });
      } else {
        const revKind = dl.reversal === "sweep" ? "sweep" : dl.reversal === "dp" ? "dp" : "light";
        mgFightBeginMove(c1, f1, revKind, { motionBonus: revKind === "dp", moveName: "REVERSAL " + revKind.toUpperCase() });
        mgAddPopup("REVERSAL!", c1.x, -68, "#ffd166", { scale: 1.08 });
      }
    }
    dl.prevState = f1.state;
  }

  // Sample controls & buffer inputs EVERY tick so hitstop / superFlash never swallows player presses
  const stepCtrl = [{}, {}];
  for (const side of [0, 1]) {
    const ch = MG.chars[side], fi = B.f[side];
    const inp = fi.inp;
    const edgeU = inp.u && !fi.prevInp.u;
    const edgeLp = inp.lp && !fi.prevInp.lp;
    const edgeHp = inp.hp && !fi.prevInp.hp;
    const edgeSp = inp.sp && !fi.prevInp.sp;
    const edgeGrd = inp.grd && !fi.prevInp.grd;
    const edgeTnt = !!inp.tnt && !fi.prevInp.tnt;
    fi.prevInp.u = inp.u; fi.prevInp.lp = inp.lp; fi.prevInp.hp = inp.hp; fi.prevInp.sp = inp.sp; fi.prevInp.grd = inp.grd; fi.prevInp.tnt = !!inp.tnt;
    if (fi.state !== "guard" && !inp.grd && fi.state !== "ko") {
      fi.guardGauge = Math.min(100, (fi.guardGauge ?? 100) + 0.32);
    }
    if ((side === 0 || B.cpuMode === "p2") && (edgeLp || edgeHp || edgeSp)) {
      if (MG.vsSplash && MG.vsSplash.active && (tNow - MG.vsSplash.born) > 280) mgDismissVsSplash();
      if (MG.cutscene && MG.cutscene.active && (tNow - MG.cutscene.born) > 280) mgDismissCutscene();
    }
    if (fi.parryTicks > 0) fi.parryTicks--;
    if (fi.parryCd > 0) fi.parryCd--;
    if (fi.hitFlash > 0) fi.hitFlash--;
    if (fi.bufTicks > 0) { if (--fi.bufTicks <= 0) fi.bufAct = null; }
    if (Array.isArray(fi.ghosts) && fi.ghosts.length) {
      fi.ghosts = fi.ghosts.filter(gh => { gh.age = (gh.age || 0) + 1; return gh.age < 10; });
    }
    const facing = ch.flip ? -1 : 1;
    const dxInp = (inp.r ? 1 : 0) - (inp.l ? 1 : 0);
    const relX = dxInp * facing;
    const relY = (inp.u ? 1 : 0) - (inp.d ? 1 : 0);
    const relDir = relY < 0 ? (relX < 0 ? 1 : relX > 0 ? 3 : 2) : relY > 0 ? (relX < 0 ? 7 : relX > 0 ? 9 : 8) : (relX < 0 ? 4 : relX > 0 ? 6 : 5);
    const btnTag = edgeSp ? "SP" : edgeHp ? "HP" : edgeLp ? "LP" : edgeGrd ? "G" : "";
    const prevDir = fi.lastDir;
    const dirChanged = relDir !== prevDir;
    if (dirChanged) {
      fi.dirHist.push({ dir: relDir, tick: B.tick });
      if (fi.dirHist.length > 24) fi.dirHist.shift();
    }
    if (dirChanged || btnTag) {
      fi.inputTape.push({ dir: relDir, btn: btnTag, tick: B.tick });
      if (fi.inputTape.length > 12) fi.inputTape.shift();
    }
    fi.lastDir = relDir;
    // Beat Parry window on guard tap or back-tap from neutral (never for guard dummy)
    const canParry = B.mode === "exhibition"
      ? (fi.ai?.plan === "parry")
      : (side === 0 || B.cpuMode === "p2" || (B.cpuMode === "sparring" && fi.ai?.plan === "parry"));
    if (canParry && B.winner < 0 && fi.state !== "hit" && fi.state !== "knockdown" && fi.state !== "ko" && fi.state !== "attack" && fi.parryCd <= 0) {
      if (edgeGrd || (dirChanged && relDir === 4 && prevDir === 5)) {
        fi.parryTicks = 6;
        fi.parryCd = 12;
      }
    }
    const motion = (edgeLp || edgeHp) ? mgDetectMotion(fi, B.tick) : null;
    if ((B.hitstop > 0 || B.superFlash > 0) && fi.state === "attack" && fi.atkHitDone && fi.superMeter >= 250 && edgeGrd && (relDir === 6 || inp.r || inp.l)) {
      fi.bufAct = { kind: "beatCancel" };
      fi.bufTicks = Math.max(8, B.hitstop + 4);
    }
    if ((B.hitstop > 0 || B.superFlash > 0 || fi.state === "attack" || (B.introTicks > 0 && B.introTicks <= 14)) && (edgeLp || edgeHp || edgeSp || edgeU)) {
      const req = (edgeLp && inp.hp) || (edgeHp && inp.lp) ? "throw"
        : motion === "2qcf" && fi.superMeter >= 500 ? "hyper"
        : motion === "dp" ? "dp"
        : (motion === "qcb" || motion === "rdp") ? "rush"
        : motion === "qcf" ? "special"
        : edgeSp ? (fi.superMeter >= 500 ? "hyper" : "special")
        : edgeHp ? (inp.d ? "sweep" : "heavy")
        : edgeLp ? (inp.d ? "crouchAtk" : "light")
        : edgeU ? "jump" : null;
      if (req) {
        fi.bufAct = { kind: req, motion, down: !!inp.d };
        fi.bufTicks = B.introTicks > 0 ? Math.max(7, B.introTicks + 2) : 7;
      }
    }
    stepCtrl[side] = { edgeU, edgeLp, edgeHp, edgeSp, edgeGrd, edgeTnt, relDir, dirChanged, prevDir, motion };
  }

  // Camera zoom punch & superFlash / hitstop freezes
  if (B.superFlash > 0) {
    B.superFlash--;
    MG.cam.zoom = Math.min(1.22, (MG.cam.zoom || 1) + ((mgRM() ? 1.04 : 1.20) - (MG.cam.zoom || 1)) * 0.25);
    MG.dirty = true;
    return;
  }
  if (B.hitstop > 0) {
    B.hitstop--;
    MG.dirty = true;
    return;
  }

  // Round-start intro choreography: Round N -> FIGHT!
  if (B.introTicks > 0) {
    B.introTicks--;
    mgStepChars();
    if (B.introTicks === 14) {
      for (let i = 0; i < 2; i++) {
        B.f[i].state = "idle";
        const chI = MG.chars[i];
        if (chI) mgCharSetAction(chI, chI.sem?.idle ?? 0, false);
      }
      B.soundEvents.push({ slot: 0, role: "", kind: "superFlash", announcer: "fight" });
      mgShowBanner("FIGHT!", { kind: "super", dur: 750 });
    } else if (B.introTicks === 0) {
      for (let i = 0; i < 2; i++) {
        if (B.f[i].state === "intro") B.f[i].state = "idle";
      }
    }
    MG.dirty = true;
    return;
  }

  // Dramatic 1/3-speed K.O. slow-motion or Desk impact slow-mo toggle
  let slowPause = false;
  if (B.koFreeze > 0) {
    B.koFreeze--;
    slowPause = (B.koFreeze % 3 !== 0);
  } else if (B.slowMo && (B.f[0].comboCount >= 3 || B.f[1].comboCount >= 3)) {
    slowPause = (B.tick % 2 === 1);
  }
  if (!slowPause) mgStepChars();

  const physList = [mgFighterPhys(c0), mgFighterPhys(c1)];

  // Multi-round post-KO countdown
  if (B.winner >= 0 && B.matchWinner < 0 && B.mode !== "training" && B.roundOverTicks > 0) {
    B.roundOverTicks--;
    if (B.roundOverTicks <= 0) {
      const w0 = B.wins[0] >= B.roundsToWin, w1 = B.wins[1] >= B.roundsToWin;
      if (w0 || w1) {
        const mw = (w0 && !w1) ? 0 : (w1 && !w0) ? 1 : (B.f[0].hp >= B.f[1].hp ? 0 : 1);
        B.matchWinner = mw;
        const winChar = MG.chars[mw];
        const winName = (winChar && winChar.name ? winChar.name : ("PLAYER " + (mw + 1))).toUpperCase();
        B.soundEvents.push({ slot: mw, role: "win", kind: "ko", announcer: "win" });
        if (B.mode === "arcade" && mw === 0) {
          B.arcade.streak = (B.arcade.streak || 0) + 1;
          B.arcade.stageClear = true;
          if ((B.arcade.stageIdx + 1) >= Math.max(1, B.arcade.totalStages)) {
            B.arcade.cleared = true;
            mgShowBanner("ARCADE CLEAR!", { kind: "super", dur: 2600 });
            mgTriggerCutscene({
              kind: "arcade_clear", winner: 0, arcadeClear: true, salt: B.tick + B.round, dur: 4400, now: tNow,
              stats: `STREAK ${B.arcade.streak}W · REMAINING HP ${Math.round(B.f[0].hp)}/${B.f[0].maxHp}`
            });
          } else {
            mgShowBanner("STAGE CLEAR! " + winName + " WINS!", { kind: "super", dur: 2200 });
            mgTriggerCutscene({
              kind: "victory", winner: 0, salt: B.tick + B.round, dur: 3200, now: tNow,
              stats: `STAGE ${(B.arcade.stageIdx || 0) + 1}/${B.arcade.totalStages} CLEAR · HP ${Math.round(B.f[0].hp)}`
            });
          }
        } else {
          mgShowBanner(winName + " WINS!", { kind: "super", dur: 2200 });
          if (B.mode === "arcade" || B.mode === "versus" || B.mode === "2p") {
            mgTriggerCutscene({
              kind: "victory", winner: mw, salt: B.tick + B.round, dur: 3200, now: tNow,
              stats: `FINAL SCORE ${B.wins[0]}-${B.wins[1]} · HP ${Math.round(B.f[mw].hp)}`
            });
          }
        }
      } else {
        mgFightNextRound();
        return;
      }
    }
  }

  const startMove = (side, ch, fi, phys, req, isMotion, customName) => {
    fi.bufAct = null; fi.bufTicks = 0;
    const face = ch.flip ? -1 : 1;
    if (req === "hyper" && fi.superMeter >= 500) {
      fi.superMeter -= 500;
      mgFightBeginMove(ch, fi, "hyper", { motionBonus: !!isMotion, moveName: customName || mgMatchCmdName(ch, "2qcf", "HYPER WAVE") });
      return true;
    }
    if (req === "dp") {
      mgFightBeginMove(ch, fi, "dp", { motionBonus: true, moveName: customName || mgMatchCmdName(ch, "dp", "RISING UPPER") });
      B.soundEvents.push({ slot: side, role: "attack", kind: "super", actNo: fi.atkAct, moveKind: "dp" });
      return true;
    }
    if (req === "rush") {
      mgFightBeginMove(ch, fi, "rush", { motionBonus: true, moveName: customName || mgMatchCmdName(ch, "qcb", "RUSH STRIKE") });
      B.soundEvents.push({ slot: side, role: "attack", kind: "super", actNo: fi.atkAct, moveKind: "rush" });
      return true;
    }
    if (req === "special") {
      const mName = customName || mgMatchCmdName(ch, "qcf", isMotion ? "QCF SPECIAL!" : "Special");
      mgFightBeginMove(ch, fi, "special", { motionBonus: !!isMotion, moveName: mName });
      B.soundEvents.push({ slot: side, role: "attack", kind: "super", actNo: fi.atkAct, moveKind: "special" });
      return true;
    }
    if (req === "throw") {
      mgFightBeginMove(ch, fi, "throw", { moveName: "THROW!" });
      B.soundEvents.push({ slot: side, role: "attack", kind: "whiff", actNo: fi.atkAct, moveKind: "throw" });
      return true;
    }
    if (req === "sweep") {
      mgFightBeginMove(ch, fi, "sweep", { moveName: "SWEEP" });
      B.soundEvents.push({ slot: side, role: "attack", kind: "whiff", actNo: fi.atkAct, moveKind: "sweep" });
      return true;
    }
    if (req === "heavy" || req === "crouchAtk" || req === "light" || req === "airAtk") {
      mgFightBeginMove(ch, fi, req);
      B.soundEvents.push({ slot: side, role: "", kind: "whiff", actNo: fi.atkAct, moveKind: req });
      return true;
    }
    if (req === "jump" && ch.y >= 0) {
      const hadDown = (fi.dirHist || []).some(e => (B.tick - e.tick) <= 10 && (e.dir === 1 || e.dir === 2 || e.dir === 3));
      fi.state = "jump";
      fi.vy = phys.jumpVy * (hadDown ? 1.22 : 1);
      fi.superJump = hadDown;
      fi.vx = fi.inp.r ? phys.jumpVxF : fi.inp.l ? phys.jumpVxB : face * 0.4;
      ch.y = -2;
      const ptN = mgArenaToNorm(st, ch.x, 0);
      mgSpawnSpark("dust", { nx: ptN.nx, ny: ptN.ny, scale: hadDown ? 1.25 : 0.75 });
      if (hadDown) B.soundEvents.push({ slot: side, role: "", kind: "dash" });
      mgCharSetAction(ch, ch.sem?.jump ?? ch.sem?.idle ?? 0, false);
      return true;
    }
    return false;
  };
  const arenaB = mgStageArenaBounds(st);
  const stageLeft = arenaB.left, stageRight = arenaB.right, maxSep = arenaB.maxSep;

  if (!slowPause) {
    for (const side of [0, 1]) {
      const ch = MG.chars[side], other = MG.chars[1 - side];
      const fi = B.f[side], otherF = B.f[1 - side];
      const phys = physList[side];
      const inp = fi.inp;
      const sc = stepCtrl[side];
      const face2 = ch.flip ? -1 : 1;

      if (fi.redHp > fi.hp) fi.redHp = Math.max(fi.hp, fi.redHp - Math.max(0.8, (fi.redHp - fi.hp) * 0.08));
      if (fi.invulnTicks > 0) fi.invulnTicks--;

      if (fi.state === "ko" || B.winner >= 0) {
        if ((B.winner === side || B.matchWinner === side) && fi.state !== "win") {
          fi.state = "win";
          mgCharSetAction(ch, ch.sem?.win ?? ch.sem?.idle ?? 0, false);
        }
        if (ch.y < 0) { ch.y = Math.min(0, ch.y + (fi.vy += phys.yaccel)); if (ch.y >= 0) { ch.y = 0; fi.vy = 0; } }
        continue;
      }

      if (fi.parryPoseTicks > 0) fi.parryPoseTicks--;
      if (fi.transTicks > 0) {
        if (--fi.transTicks <= 0 && fi.transNext != null) {
          if (fi.state === "crouch" || fi.state === "idle") mgCharSetAction(ch, fi.transNext, false);
          fi.transNext = null;
        }
      }

      if (fi.state === "wakeup") {
        fi.vx = 0;
        ch.y = 0;
        if (--fi.wakeupTicks <= 0) {
          fi.state = "idle";
          mgCharSetAction(ch, ch.sem?.idle ?? 0, false);
        }
        continue;
      }

      if (fi.state === "knockdown") {
        const nextX = ch.x + fi.vx;
        if ((nextX <= stageLeft || nextX >= stageRight) && Math.abs(fi.vx) >= 2.7 && !fi.wallBounced) {
          const onLeft = nextX <= stageLeft;
          fi.wallBounced = true;
          ch.x = onLeft ? stageLeft : stageRight;
          fi.vx = (onLeft ? 1 : -1) * 3.1;
          fi.vy = -6.4;
          ch.y = Math.min(ch.y || 0, -4);
          fi.kdTicks = 18;
          fi.bounced = false;
          B.shakeTicks = Math.max(B.shakeTicks, 8);
          B.shakeAmp = Math.max(B.shakeAmp, 4);
          const wPt = mgArenaToNorm(st, ch.x, -44);
          mgSpawnSpark("heavy", { nx: wPt.nx, ny: wPt.ny, scale: 1.2 });
          mgSpawnSpark("dust", { nx: wPt.nx, ny: wPt.ny, scale: 1.1 });
          mgAddPopup("WALL BOUNCE!", ch.x, -62, "#ffd166", { scale: 1.15 });
          B.soundEvents.push({ slot: side, role: "", kind: "heavy" });
        } else {
          ch.x = nextX;
        }
        if (ch.y < 0 || fi.vy < 0) {
          ch.y += fi.vy;
          fi.vy += phys.yaccel * (0.78 + Math.min(0.46, (fi.juggleCount || 0) * 0.06));
          if (ch.y >= 0) {
            if (!fi.bounced && fi.vy >= 5.2) {
              fi.bounced = true;
              ch.y = -1;
              fi.vy = -3.4;
              fi.vx *= 0.65;
              const ptN = mgArenaToNorm(st, ch.x, 0);
              mgSpawnSpark("dust", { nx: ptN.nx, ny: ptN.ny });
              B.soundEvents.push({ slot: side, role: "", kind: "land" });
            } else {
              ch.y = 0; fi.vy = 0; fi.vx *= 0.5;
            }
          }
        } else {
          fi.vx *= 0.72;
          if (--fi.kdTicks <= 0) {
            ch.y = 0; fi.vy = 0; fi.vx = 0;
            fi.juggleCount = 0;
            fi.bounced = false;
            fi.wallBounced = false;
            fi.otgUsed = false;
            if (B.comboLab && B.comboLab.active && B.comboLab.mode === "trial" && side === 1 && !B.comboLab.cleared) B.comboLab.stepIdx = 0;
            otherF.comboCount = 0;
            otherF.comboDamage = 0;
            if (ch.sem?.wakeup != null) {
              fi.state = "wakeup";
              fi.wakeupTicks = 12;
              fi.invulnTicks = 14;
              mgCharSetAction(ch, ch.sem.wakeup, false);
            } else {
              fi.invulnTicks = 8;
              fi.state = "idle";
              mgCharSetAction(ch, ch.sem?.idle ?? 0, false);
            }
          }
        }
        continue;
      }

      if (fi.state === "hit" || fi.state === "guard") {
        const nextX = ch.x + fi.vx;
        if (fi.state === "hit" && (nextX <= stageLeft || nextX >= stageRight) && Math.abs(fi.vx) >= 3.2 && !fi.wallBounced) {
          const onLeft = nextX <= stageLeft;
          fi.wallBounced = true;
          fi.state = "knockdown";
          ch.x = onLeft ? stageLeft : stageRight;
          fi.vx = (onLeft ? 1 : -1) * 3.1;
          fi.vy = -6.4;
          ch.y = -4;
          fi.kdTicks = 18;
          fi.bounced = false;
          B.shakeTicks = Math.max(B.shakeTicks, 8);
          B.shakeAmp = Math.max(B.shakeAmp, 4);
          const wPt = mgArenaToNorm(st, ch.x, -44);
          mgSpawnSpark("heavy", { nx: wPt.nx, ny: wPt.ny, scale: 1.2 });
          mgSpawnSpark("dust", { nx: wPt.nx, ny: wPt.ny, scale: 1.1 });
          mgAddPopup("WALL BOUNCE!", ch.x, -62, "#ffd166", { scale: 1.15 });
          B.soundEvents.push({ slot: side, role: "", kind: "heavy" });
          mgCharSetAction(ch, ch.sem?.fall ?? ch.sem?.hit ?? ch.sem?.idle ?? 0, false);
          continue;
        }
        ch.x = nextX;
        fi.vx *= 0.82;
        if (ch.y < 0) { ch.y += fi.vy; fi.vy += phys.yaccel; if (ch.y >= 0) { ch.y = 0; fi.vy = 0; fi.airJumpsLeft = phys.airjumpNum; } }
        if (--fi.stun <= 0) {
          fi.state = ch.y < 0 ? "jump" : "idle";
          fi.vx = 0;
          fi.wallBounced = false;
          fi.otgUsed = false;
          if (B.comboLab && B.comboLab.active && B.comboLab.mode === "trial" && side === 1 && !B.comboLab.cleared) B.comboLab.stepIdx = 0;
          otherF.comboCount = 0;
          otherF.comboDamage = 0;
          mgCharSetAction(ch, ch.y < 0 ? (ch.sem?.jump ?? ch.sem?.idle ?? 0) : (ch.sem?.idle ?? 0), false);
        }
        continue;
      }

      if (B.mode === "training" && fi.hp < fi.maxHp && fi.stun <= 0) {
        if (++fi.regenDelay >= 90) { fi.hp = Math.min(fi.maxHp, fi.hp + 14); fi.redHp = Math.max(fi.hp, fi.redHp); }
      } else fi.regenDelay = 0;

      if (fi.state === "taunt") {
        if (fi.tauntTicks <= 16 && (sc.edgeLp || sc.edgeHp || sc.edgeSp || sc.edgeU)) {
          fi.tauntTicks = 0;
          if (sc.edgeSp) startMove(side, ch, fi, phys, fi.superMeter >= 500 ? "hyper" : "special", false);
          else if (sc.edgeHp) startMove(side, ch, fi, phys, "heavy", false);
          else if (sc.edgeLp) startMove(side, ch, fi, phys, "light", false);
          else startMove(side, ch, fi, phys, "jump", false);
          continue;
        }
        if (--fi.tauntTicks <= 0) {
          fi.state = "idle";
          mgCharSetAction(ch, ch.sem?.idle ?? 0, false);
        }
        continue;
      }

      if (fi.state === "dash" || fi.state === "backdash") {
        if (fi.dashTicks % 3 === 0) mgRecordGhost(ch, fi, side === 0 ? "#5ef2ff" : "#ff4fd8");
        ch.x += fi.vx;
        if (fi.state === "backdash" && ch.y < 0) {
          ch.y += fi.vy;
          fi.vy += phys.yaccel * 0.72;
          if (ch.y >= 0) { ch.y = 0; fi.vy = 0; }
        }
        if (fi.state === "dash" && (sc.edgeLp || sc.edgeHp || sc.edgeSp)) {
          fi.dashTicks = 0;
          if (sc.edgeSp) startMove(side, ch, fi, phys, fi.superMeter >= 500 ? "hyper" : "special", false);
          else startMove(side, ch, fi, phys, sc.edgeHp ? "heavy" : "light", false);
          continue;
        }
        if (--fi.dashTicks <= 0) {
          ch.y = 0; fi.vy = 0; fi.vx = 0; fi.state = "idle";
          mgCharSetAction(ch, ch.sem?.idle ?? 0, false);
        }
        continue;
      }

      if (fi.state === "attack") {
        fi.atkTicks++;
        if (["special", "dp", "rush", "hyper"].includes(fi.atkKind) && fi.atkTicks % 2 === 1) {
          mgRecordGhost(ch, fi, fi.atkKind === "hyper" ? "#ffd166" : (side === 0 ? "#5ef2ff" : "#ff4fd8"));
        }
        if (Array.isArray(fi.atkMultiTicks) && fi.atkMultiTicks.includes(fi.atkTicks)) fi.atkHitDone = false;
        // Release QCF / Hyper projectile on active frame
        const distNow = Math.abs(other.x - ch.x);
        const hasRealProj = !!(ch.sem && (ch.sem.projAct != null || ch.sem.hyperProjAct != null));
        if (fi.atkKind === "special" && fi.atkTicks === 5 && (hasRealProj || distNow > 46 || /palm|wave|hadou|fire|qcf|beam|shot|sonic|pulse|special/i.test(fi.lastMoveName || ""))) {
          if (mgSpawnProj(side, ch, { speed: 4.8, moveName: fi.lastMoveName })) {
            B.soundEvents.push({ slot: side, role: "", kind: "proj" });
          }
        } else if (fi.atkKind === "hyper" && fi.atkTicks === 6 && (hasRealProj || distNow > 56)) {
          if (mgSpawnProj(side, ch, { speed: 6.2, hits: 3, isHyper: true, radius: 18, dmg: 90, moveName: fi.lastMoveName })) {
            B.soundEvents.push({ slot: side, role: "", kind: "proj" });
          }
        }
        ch.x += fi.vx;
        fi.vx *= (fi.atkKind === "rush" ? 0.86 : 0.80);
        if (ch.y < 0) {
          ch.y += fi.vy;
          fi.vy += phys.yaccel;
          if (ch.y >= 0) {
            ch.y = 0; fi.vy = 0; fi.airJumpsLeft = phys.airjumpNum;
            if (fi.atkKind === "airAtk") {
              fi.vx = 0; fi.state = inp.d ? "crouch" : "idle";
              mgCharSetAction(ch, fi.state === "crouch" ? (ch.sem?.crouch ?? ch.sem?.idle ?? 0) : (ch.sem?.idle ?? 0), false);
              continue;
            }
          }
        }
        // Beat-Sync Roman / Dash Cancel (costs 250 meter on hit or block) & Magic Series Cancel
        if (fi.atkHitDone && fi.atkTicks >= 2 && fi.superMeter >= 250 && ((sc.edgeGrd && (sc.relDir === 6 || inp.r || inp.l)) || (fi.bufAct && fi.bufAct.kind === "beatCancel"))) {
          fi.superMeter -= 250;
          fi.bufAct = null; fi.bufTicks = 0;
          fi.state = "dash";
          fi.dashTicks = 7;
          fi.vx = face2 * phys.runFwdX * 1.12;
          fi.atkHitDone = false;
          fi.lightChain = 0;
          B.hitstop = Math.max(B.hitstop, 5);
          if (otherF.state === "hit") otherF.stun = Math.max(otherF.stun, 16);
          else if (otherF.state === "knockdown") otherF.vy = Math.min(otherF.vy || 0, -3.4);
          mgCharSetAction(ch, ch.sem?.runF ?? ch.sem?.walkF ?? ch.sem?.idle ?? 0, false);
          mgRecordGhost(ch, fi, "#5ef2ff");
          const bcPt = mgArenaToNorm(st, ch.x, (ch.y || 0) - 42);
          mgSpawnSpark("super", { nx: bcPt.nx, ny: bcPt.ny, scale: 1.25 });
          mgAddPopup("BEAT CANCEL!", ch.x, -76, "#5ef2ff", { scale: 1.15 });
          if (side === 0) mgComboLabNoteAction(B, "beatCancel");
          B.soundEvents.push({ slot: side, role: "", kind: "superFlash" });
          fi.inputTape.push({ dir: 6, btn: "BC", tick: B.tick });
          if (fi.inputTape.length > 12) fi.inputTape.shift();
          continue;
        }
        // Magic Series & Special/Super Cancel window after connecting hit or block
        if (fi.atkHitDone && fi.atkTicks >= 3 && (ch.y >= 0 || (ch.y >= -24 && fi.superMeter >= 500))) {
          const bReq = fi.bufAct && fi.bufTicks > 0 ? fi.bufAct.kind : null;
          const wantAct = bReq || (sc.motion === "2qcf" && fi.superMeter >= 500 ? "hyper" : sc.motion === "dp" ? "dp" : (sc.motion === "qcb" || sc.motion === "rdp") ? "rush" : sc.motion === "qcf" ? "special" : sc.edgeSp ? (fi.superMeter >= 500 ? "hyper" : "special") : sc.edgeHp ? (inp.d ? "sweep" : "heavy") : sc.edgeLp ? (inp.d ? "crouchAtk" : "light") : null);
          let cancelTo = null;
          if (wantAct) {
            if (fi.atkKind === "light" || fi.atkKind === "crouchAtk") {
              if (wantAct === "light" && (fi.lightChain || 0) < 1) { fi.lightChain = (fi.lightChain || 0) + 1; cancelTo = "light"; }
              else if (["heavy", "sweep", "dp", "rush", "special", "hyper"].includes(wantAct)) cancelTo = wantAct;
            } else if (fi.atkKind === "heavy" || fi.atkKind === "sweep") {
              if (["dp", "rush", "special", "hyper"].includes(wantAct)) cancelTo = wantAct;
            } else if (["special", "dp", "rush"].includes(fi.atkKind) && wantAct === "hyper" && fi.superMeter >= 500) {
              cancelTo = "hyper";
              mgAddPopup("SUPER CANCEL!", ch.x, -76, "#5ef2ff", { scale: 1.08 });
            }
          }
          if (cancelTo && startMove(side, ch, fi, phys, cancelTo, !!(sc.motion || (fi.bufAct && fi.bufAct.motion)))) continue;
        }
        if (fi.atkTicks >= fi.atkMaxTicks) {
          fi.state = ch.y < 0 ? "jump" : (inp.d ? "crouch" : "idle");
          fi.vx = 0;
          fi.lightChain = 0;
          const nextA = fi.state === "jump" ? (ch.sem?.jump ?? ch.sem?.idle ?? 0) : (fi.state === "crouch" ? (ch.sem?.crouch ?? ch.sem?.idle ?? 0) : (ch.sem?.idle ?? 0));
          mgCharSetAction(ch, nextA, false);
        }
        continue;
      }

      // Free state (idle / walk / crouch / jump): auto-face when grounded
      if (ch.y >= 0) { ch.flip = other.x < ch.x; fi.airJumpsLeft = phys.airjumpNum; fi.lightChain = 0; fi.wallBounced = false; }
      if (ch.y < 0) {
        if (fi.superJump && fi.vy < -2 && B.tick % 2 === 0) mgRecordGhost(ch, fi, side === 0 ? "#5ef2ff" : "#ff4fd8");
        if (sc.edgeU && fi.airJumpsLeft > 0) {
          fi.airJumpsLeft--;
          fi.vy = phys.jumpVy * 0.9;
          fi.vx = inp.r ? phys.jumpVxF : inp.l ? phys.jumpVxB : fi.vx * 0.7;
          const ptN = mgArenaToNorm(st, ch.x, ch.y);
          mgSpawnSpark("dust", { nx: ptN.nx, ny: ptN.ny });
        }
        ch.x += fi.vx;
        ch.y += fi.vy;
        fi.vy += phys.yaccel;
        if (sc.edgeSp || sc.edgeHp || sc.edgeLp) {
          startMove(side, ch, fi, phys, "airAtk", false);
          continue;
        }
        if (ch.y >= 0) {
          if (fi.vy > 5.5) {
            const ptN = mgArenaToNorm(st, ch.x, 0);
            mgSpawnSpark("dust", { nx: ptN.nx, ny: ptN.ny, scale: 0.85 });
            B.soundEvents.push({ slot: side, role: "", kind: "land" });
          }
          ch.y = 0; fi.vy = 0; fi.vx = 0; fi.state = "idle"; fi.airJumpsLeft = phys.airjumpNum; fi.superJump = false;
          if (ch.sem?.jumpLand != null) {
            fi.transTicks = 4; fi.transNext = ch.sem?.idle ?? 0;
            mgCharSetAction(ch, ch.sem.jumpLand, false);
          } else {
            mgCharSetAction(ch, ch.sem?.idle ?? 0, false);
          }
        }
        continue;
      }

      if (sc.edgeTnt) {
        fi.state = "taunt";
        fi.tauntTicks = 22;
        fi.vx = 0;
        fi.superMeter = Math.min(1000, fi.superMeter + 35);
        mgCharSetAction(ch, ch.sem?.taunt ?? ch.sem?.win ?? ch.sem?.idle ?? 0, false);
        mgAddPopup("TAUNT!", ch.x, -70, "#ffd166", { scale: 1.05 });
        B.soundEvents.push({ slot: side, role: "taunt", kind: "dash" });
        continue;
      }

      // Consume buffered action on recovery frame
      if (fi.bufAct && fi.bufTicks > 0) {
        const ba = fi.bufAct;
        if (startMove(side, ch, fi, phys, ba.kind, !!ba.motion)) continue;
      }

      // Close Throw check (lp+hp together OR fwd+grd close)
      const closeEnough = Math.abs(other.x - ch.x) <= 44 && (other.y || 0) >= -10 && otherF.state !== "ko" && otherF.state !== "knockdown";
      if (closeEnough && ((sc.edgeLp && inp.hp) || (sc.edgeHp && inp.lp) || (sc.edgeGrd && sc.relDir === 6))) {
        startMove(side, ch, fi, phys, "throw", false);
        continue;
      }

      const motion = sc.motion;
      if (motion === "2qcf" && fi.superMeter >= 500) {
        startMove(side, ch, fi, phys, "hyper", true);
        continue;
      }
      if (motion === "dp") {
        startMove(side, ch, fi, phys, "dp", true);
        continue;
      }
      if (motion === "qcb" || motion === "rdp") {
        startMove(side, ch, fi, phys, "rush", true);
        continue;
      }
      if (motion === "qcf") {
        startMove(side, ch, fi, phys, "special", true);
        continue;
      }
      if (sc.edgeSp) {
        startMove(side, ch, fi, phys, fi.superMeter >= 500 ? "hyper" : "special", false);
        continue;
      }
      if (sc.edgeHp) {
        startMove(side, ch, fi, phys, inp.d ? "sweep" : "heavy", false);
        continue;
      }
      if (sc.edgeLp) {
        startMove(side, ch, fi, phys, inp.d ? "crouchAtk" : "light", false);
        continue;
      }

      if (sc.dirChanged && (sc.relDir === 6 || sc.relDir === 4) && fi.dirHist.length >= 3) {
        const h = fi.dirHist;
        const a = h[h.length - 3], b = h[h.length - 2], c = h[h.length - 1];
        if (a.dir === sc.relDir && b.dir === 5 && c.dir === sc.relDir && (c.tick - a.tick) <= 14) {
          if (sc.relDir === 6) {
            fi.state = "dash";
            fi.dashTicks = 12;
            fi.vx = face2 * phys.runFwdX;
            mgCharSetAction(ch, ch.sem?.runF ?? ch.sem?.walkF ?? ch.sem?.idle ?? 0, false);
            const ptN = mgArenaToNorm(st, ch.x, 0);
            mgSpawnSpark("dust", { nx: ptN.nx, ny: ptN.ny });
            B.soundEvents.push({ slot: side, role: "", kind: "dash" });
            continue;
          } else {
            fi.state = "backdash";
            fi.dashTicks = 11;
            fi.invulnTicks = 7;
            fi.vx = -face2 * phys.runBackX;
            fi.vy = phys.runBackY * 0.45;
            ch.y = -1;
            mgCharSetAction(ch, ch.sem?.runB ?? ch.sem?.walkB ?? ch.sem?.idle ?? 0, false);
            const ptN = mgArenaToNorm(st, ch.x, 0);
            mgSpawnSpark("dust", { nx: ptN.nx, ny: ptN.ny });
            B.soundEvents.push({ slot: side, role: "", kind: "dash" });
            continue;
          }
        }
      }

      if (inp.u) {
        const hadDown = (fi.dirHist || []).some(e => (B.tick - e.tick) <= 10 && (e.dir === 1 || e.dir === 2 || e.dir === 3));
        fi.state = "jump";
        fi.vy = phys.jumpVy * (hadDown ? 1.22 : 1);
        fi.superJump = hadDown;
        fi.vx = inp.r ? phys.jumpVxF : inp.l ? phys.jumpVxB : 0;
        ch.y = -2;
        const ptN = mgArenaToNorm(st, ch.x, 0);
        mgSpawnSpark("dust", { nx: ptN.nx, ny: ptN.ny, scale: hadDown ? 1.25 : 0.75 });
        B.soundEvents.push({ slot: side, role: "jump", kind: hadDown ? "dash" : "" });
        if (ch.sem?.jumpStart != null) {
          fi.transTicks = 3; fi.transNext = ch.sem?.jump ?? ch.sem?.idle ?? 0;
          mgCharSetAction(ch, ch.sem.jumpStart, false);
        } else {
          mgCharSetAction(ch, ch.sem?.jump ?? ch.sem?.idle ?? 0, false);
        }
      } else if (inp.d) {
        if (fi.state !== "crouch") {
          fi.state = "crouch";
          if (ch.sem?.crouchIn != null) {
            fi.transTicks = 4; fi.transNext = ch.sem?.crouch ?? ch.sem?.idle ?? 0;
            mgCharSetAction(ch, ch.sem.crouchIn, false);
          } else {
            mgCharSetAction(ch, ch.sem?.crouch ?? ch.sem?.idle ?? 0, false);
          }
        }
        fi.vx = 0;
      } else if (inp.grd) {
        if (fi.state !== "guard" && fi.parryPoseTicks <= 0) { fi.state = "guard"; mgCharSetAction(ch, ch.sem?.guard ?? ch.sem?.crouch ?? ch.sem?.idle ?? 0, false); }
        fi.vx = 0;
      } else if (inp.l !== inp.r) {
        const moveDir = inp.r ? 1 : -1;
        const isFwd = moveDir === face2;
        fi.vx = moveDir * (isFwd ? phys.walkFwd : phys.walkBack);
        ch.x += fi.vx;
        const tgt = isFwd ? "walkF" : "walkB";
        if (fi.state !== tgt) {
          fi.state = tgt; fi.transTicks = 0; fi.transNext = null;
          mgCharSetAction(ch, isFwd ? (ch.sem?.walkF ?? ch.sem?.idle ?? 0) : (ch.sem?.walkB ?? ch.sem?.walkF ?? ch.sem?.idle ?? 0), false);
        }
      } else {
        fi.vx = 0;
        if (fi.state !== "idle") {
          const wasCrouch = fi.state === "crouch";
          fi.state = "idle";
          if (fi.parryPoseTicks <= 0) {
            if (wasCrouch && ch.sem?.crouchOut != null) {
              fi.transTicks = 4; fi.transNext = ch.sem?.idle ?? 0;
              mgCharSetAction(ch, ch.sem.crouchOut, false);
            } else {
              mgCharSetAction(ch, ch.sem?.idle ?? 0, false);
            }
          }
        } else if (fi.parryPoseTicks <= 0 && fi.transTicks <= 0 && ch.actNo === ch.sem?.parry && ch.sem?.parry !== ch.sem?.idle) {
          mgCharSetAction(ch, ch.sem?.idle ?? 0, false);
        }
      }
    }
  }

  // Pushbox (ground.back/front & clsn2) separation, real stage corner clamps & M.U.G.E.N. screen-edge separation
  const b0 = mgBrawlerBoxes(c0, st), b1 = mgBrawlerBoxes(c1, st);
  const p0 = b0.push, p1 = b1.push;
  const physSep = physList ? ((physList[0].pushW + physList[1].pushW) * 0.48) : 28;
  const boxSep = ((p0[2] - p0[0]) + (p1[2] - p1[0])) * 0.45;
  const minSep = Math.max(20, Math.min(34, Math.min(boxSep, physSep)));
  const midYOverlap = p0[3] > p1[1] && p1[3] > p0[1];
  const centerDx = c1.x - c0.x;
  if (midYOverlap && Math.abs(centerDx) < minSep) {
    const pushHalf = (minSep - Math.abs(centerDx)) * 0.5;
    const sign = centerDx >= 0 ? 1 : -1;
    c0.x -= sign * pushHalf;
    c1.x += sign * pushHalf;
  }
  c0.x = Math.max(stageLeft, Math.min(stageRight, c0.x));
  c1.x = Math.max(stageLeft, Math.min(stageRight, c1.x));
  const curSep = Math.abs(c1.x - c0.x);
  if (curSep > maxSep) {
    const midX = (c0.x + c1.x) * 0.5;
    const halfMax = maxSep * 0.5;
    const signSep = c1.x >= c0.x ? 1 : -1;
    c0.x = Math.max(stageLeft, Math.min(stageRight, midX - signSep * halfMax));
    c1.x = Math.max(stageLeft, Math.min(stageRight, midX + signSep * halfMax));
  }

  // Real clsn1 vs clsn2 + Projectiles + Parries + Counter-Hits + Beat-Sync + Guard Crush + Knockdown/Juggle
  if (B.winner < 0 && !slowPause) {
    const bp = Math.max(200, B.beatPeriodMs || 500);
    const phase = ((tNow - (B.lastBeatMs || 0)) % bp + bp) % bp;
    const beatDist = Math.min(phase, bp - phase);
    const hitBoth = [mgBrawlerBoxes(c0, st), mgBrawlerBoxes(c1, st)];
    const koList = [];

    const applyStrike = (atkIdx, defIdx, opt) => {
      const fiAtk = B.f[atkIdx], fiDef = B.f[defIdx];
      const chAtk = MG.chars[atkIdx], chDef = MG.chars[defIdx];
      if (!fiAtk || !fiDef || fiDef.state === "ko" || fiDef.invulnTicks > 0) return;
      B.stallTicks = 0;
      const spec = opt.spec;
      const normPt = mgArenaToNorm(st, opt.ptX, opt.ptY);
      const onBeatPerfect = B.rhythmBonus && beatDist <= 75;
      const onBeatGood = B.rhythmBonus && beatDist <= B.beatWindowMs;

      // Beat Parry check (cannot parry throws)
      if (!spec.unblockable && fiDef.parryTicks > 0 && fiDef.state !== "hit" && fiDef.state !== "knockdown") {
        fiDef.parryTicks = 0;
        fiDef.stun = 0;
        fiDef.hitFlash = 8;
        fiDef.parryPoseTicks = 10;
        fiDef.superMeter = Math.min(1000, fiDef.superMeter + (onBeatGood ? 160 : 120));
        B.hitstop = Math.max(B.hitstop, 7);
        mgCharSetAction(chDef, chDef.sem?.parry ?? chDef.sem?.guard ?? chDef.sem?.idle ?? 0, false);
        mgSpawnSpark("guard", { nx: normPt.nx, ny: normPt.ny, scale: 1.5 });
        mgAddPopup(onBeatGood ? "BEAT PARRY!" : "PARRY!", chDef.x, (chDef.y || 0) - 66, "#5ef2ff", { scale: 1.15 });
        if (defIdx === 0) mgComboLabNoteAction(B, "parry");
        B.soundEvents.push({ slot: defIdx, role: "parry", kind: "parry" });
        return;
      }

      const defAwayKey = chDef.x < chAtk.x ? "l" : "r";
      const blocking = !spec.unblockable
        && (fiDef.state === "guard" || fiDef.inp.grd || (fiDef.inp[defAwayKey] && fiDef.state !== "attack" && fiDef.state !== "hit" && fiDef.state !== "knockdown"))
        && !(spec.low && !fiDef.inp.d && !fiDef.inp.grd)
        && !(spec.overhead && fiDef.inp.d && !fiDef.inp.grd);

      let mult = 1, grade = "", extraMeter = 0;
      if (B.rhythmBonus) {
        if (onBeatPerfect) { mult = 1.35; grade = "PERFECT BEAT!"; extraMeter = 55; }
        else if (onBeatGood) { mult = 1.2; grade = "ON-BEAT!"; extraMeter = 30; }
      }
      if (opt.motionBonus) mult *= 1.15;
      const cnsScale = (physList[atkIdx].atkMult || 1) / (physList[defIdx].defMult || 1);

      if (blocking) {
        const chip = Math.max(4, Math.round((opt.chip || spec.dmg * 0.14) * cnsScale));
        if (B.mode !== "training" || fiDef.hp > chip) fiDef.hp = Math.max(1, fiDef.hp - chip);
        const pushDir = chDef.x < chAtk.x ? -1 : 1;
        const pAmt = spec.push * 0.25;
        const preX = chDef.x;
        chDef.x = Math.max(stageLeft, Math.min(stageRight, chDef.x + pushDir * pAmt));
        if (Math.abs(chDef.x - preX) < pAmt * 0.5 && chDef.y >= 0) chAtk.x = Math.max(stageLeft, Math.min(stageRight, chAtk.x - pushDir * pAmt * 0.5));
        fiAtk.lastDamage = chip;
        const dAtk = fiAtk.hp > 0 && fiAtk.hp <= 250 ? 1.25 : 1;
        const dDef = fiDef.hp > 0 && fiDef.hp <= 250 ? 1.25 : 1;
        fiAtk.superMeter = Math.min(1000, fiAtk.superMeter + Math.round((spec.meter || 30) * 0.4 * dAtk));
        fiDef.superMeter = Math.min(1000, fiDef.superMeter + Math.round(25 * dDef));
        const gDrain = spec.dmg >= 180 ? 34 : spec.dmg >= 110 ? 24 : spec.dmg >= 80 ? 18 : 9;
        fiDef.guardGauge = Math.max(0, (fiDef.guardGauge ?? 100) - gDrain);
        if (fiDef.guardGauge <= 0) {
          fiDef.guardGauge = 100;
          fiDef.state = "hit";
          fiDef.stun = 34;
          fiDef.hitFlash = 10;
          fiDef.hitVib = 5;
          fiDef.vx = pushDir * spec.push * 0.45;
          B.hitstop = Math.max(B.hitstop, 10);
          B.shakeTicks = Math.max(B.shakeTicks, 9);
          B.shakeAmp = Math.max(B.shakeAmp, 4);
          mgCharSetAction(chDef, chDef.sem?.hit ?? chDef.sem?.idle ?? 0, false);
          mgSpawnSpark("super", { nx: normPt.nx, ny: normPt.ny, scale: 1.45 });
          mgAddPopup("GUARD CRUSH!", chDef.x, (chDef.y || 0) - 70, "#ff5e3a", { scale: 1.2 });
          B.soundEvents.push({ slot: defIdx, role: "hit", kind: "guardCrush" });
        } else {
          fiDef.state = "guard";
          fiDef.stun = Math.max(8, Math.round(spec.stun * 0.55));
          fiDef.vx = pushDir * spec.push * 0.22;
          mgCharSetAction(chDef, chDef.sem?.guard ?? chDef.sem?.crouch ?? chDef.sem?.idle ?? 0, false);
          mgSpawnSpark("guard", { nx: normPt.nx, ny: normPt.ny });
          B.hitstop = Math.max(B.hitstop, Math.max(3, spec.stop - 2));
          B.soundEvents.push({ slot: defIdx, role: "guard", kind: "guard", moveKind: "guard" });
          if (atkIdx === 0 && B.mode === "training" && !opt.isProj) {
            const stpT = Math.max(1, fiAtk.atkTicks || spec.minT || 3);
            const recT = Math.max(2, (fiAtk.atkMaxTicks || spec.maxT || 16) - stpT);
            const adv = (fiDef.stun || 8) - recT;
            B.frameData = {
              adv,
              startup: stpT,
              recovery: recT,
              onBlock: true,
              label: adv > 0 ? `BLK +${adv}f` : adv === 0 ? "BLK 0f" : `BLK ${adv}f`,
              ticks: 120
            };
          }
        }
      } else {
        const isCounter = !opt.isProj && fiDef.state === "attack" && !fiDef.atkHitDone;
        if (isCounter) mult *= 1.2;
        fiAtk.comboCount++;
        const comboScale = Math.max(0.35, Math.pow(0.9, Math.max(0, fiAtk.comboCount - 1)));
        const baseDmg = opt.dmg != null ? opt.dmg : spec.dmg;
        const dmg = Math.max(1, Math.round(baseDmg * mult * comboScale * cnsScale));
        fiDef.hp = Math.max(0, fiDef.hp - dmg);
        fiDef.regenDelay = 0;
        fiAtk.lastDamage = dmg;
        fiAtk.comboDamage = fiAtk.comboCount <= 1 ? dmg : (fiAtk.comboDamage || 0) + dmg;
        let firstAtkBonus = 0;
        if (!B.firstAttackDone) {
          B.firstAttackDone = true;
          firstAtkBonus = 75;
          mgAddPopup("FIRST ATTACK!", chAtk.x, -78, "#ffd166", { scale: 1.0 });
        }
        const dAtk = fiAtk.hp > 0 && fiAtk.hp <= 250 ? 1.25 : 1;
        const dDef = fiDef.hp > 0 && fiDef.hp <= 250 ? 1.25 : 1;
        fiAtk.superMeter = Math.min(1000, fiAtk.superMeter + Math.round(((spec.meter || 30) + extraMeter + firstAtkBonus) * dAtk));
        fiDef.superMeter = Math.min(1000, fiDef.superMeter + Math.round(35 * dDef));
        fiDef.hitFlash = 6;
        fiDef.hitVib = spec.stop >= 7 ? 4 : 2;
        if (grade) {
          fiAtk.lastGrade = grade;
          fiAtk.lastGradeAt = tNow;
          if (onBeatPerfect) mgAddPopup("PERFECT BEAT!", chDef.x, (chDef.y || 0) - 72, "#5ef2ff", { scale: 1.05 });
        }
        if (isCounter) mgAddPopup("COUNTER!", chDef.x, (chDef.y || 0) - 56, "#ff5e3a", { scale: 1.15 });
        if (opt.isOtg) mgAddPopup("OTG!", chDef.x, -44, "#ffd166", { scale: 1.08 });
        if (spec.unblockable) mgAddPopup("THROW!", chDef.x, -62, "#ffd166", { scale: 1.12 });
        if (fiAtk.comboCount >= 2 && Array.isArray(B.comboDisplay)) {
          B.comboDisplay[atkIdx] = { count: fiAtk.comboCount, dmg: fiAtk.comboDamage, ticks: 75, pop: 10 };
        }
        mgSpawnSpark(spec.spark, { nx: normPt.nx, ny: normPt.ny, scale: grade || isCounter ? 1.25 : 1 });
        B.hitstop = Math.max(B.hitstop, spec.stop + (isCounter ? 3 : 0));
        if (opt.heavyShake || fiAtk.atkKind === "heavy" || fiAtk.atkKind === "sweep" || fiAtk.atkKind === "dp" || fiAtk.atkKind === "special" || fiAtk.atkKind === "hyper" || fiAtk.atkKind === "throw" || isCounter) {
          B.shakeTicks = Math.max(B.shakeTicks, fiAtk.atkKind === "hyper" ? 12 : 6);
          B.shakeAmp = Math.max(B.shakeAmp, fiAtk.atkKind === "hyper" ? 5 : 3);
        }
        B.soundEvents.push({ slot: atkIdx, role: "attack", kind: isCounter ? "counter" : spec.spark, actNo: fiAtk.atkAct, moveKind: fiAtk.atkKind });
        if (fiAtk.comboCount >= 5) B.soundEvents.push({ slot: atkIdx, role: "", kind: "comboHype", comboCount: fiAtk.comboCount });
        if (atkIdx === 0) mgComboLabNoteAction(B, opt.isOtg ? "otg" : (fiAtk.atkKind || "light"));
        if (fiDef.hp <= 0) koList.push({ atkIdx, defIdx });
        else if ((spec.knockdown || (chDef.y || 0) < -4) && (fiDef.juggleCount || 0) < 8) {
          const pushDir = chDef.x < chAtk.x ? -1 : 1;
          fiDef.state = "knockdown";
          fiDef.vy = opt.isOtg ? -5.4 : (spec.launchVy || -5.0);
          fiDef.vx = pushDir * (spec.wallBounce ? 5.2 : spec.push * 0.28);
          chDef.y = Math.min(chDef.y || 0, -2);
          fiDef.kdTicks = 14;
          fiDef.bounced = false;
          fiDef.juggleCount = (fiDef.juggleCount || 0) + 1;
          mgCharSetAction(chDef, chDef.sem?.fall ?? chDef.sem?.hit ?? chDef.sem?.idle ?? 0, false);
        } else {
          const pushDir = chDef.x < chAtk.x ? -1 : 1;
          const pAmt = spec.push * 0.42;
          const preX = chDef.x;
          chDef.x = Math.max(stageLeft, Math.min(stageRight, chDef.x + pushDir * pAmt));
          if (Math.abs(chDef.x - preX) < pAmt * 0.5 && chDef.y >= 0) chAtk.x = Math.max(stageLeft, Math.min(stageRight, chAtk.x - pushDir * pAmt * 0.55));
          fiDef.state = "hit";
          fiDef.stun = spec.stun + (isCounter ? 4 : 0);
          fiDef.vx = pushDir * (spec.wallBounce ? Math.max(4.8, spec.push * 0.42) : spec.push * 0.36);
          mgCharSetAction(chDef, chDef.sem?.hit ?? chDef.sem?.idle ?? 0, false);
          if (fiAtk.comboCount >= 2) {
            mgShowBanner(fiAtk.comboCount + " HITS!" + (grade ? " · " + grade.replace("!", "") : ""), { kind: "combo", dur: 950 });
          } else if (opt.motionBonus && opt.moveName) {
            mgShowBanner(opt.moveName + (grade ? " · " + grade.replace("!", "") : ""), { kind: "clash", dur: 820 });
          } else if (grade) {
            mgShowBanner(grade, { kind: "clash", dur: 750 });
          }
        }
        if (atkIdx === 0 && B.mode === "training" && !opt.isProj) {
          const stpT = Math.max(1, fiAtk.atkTicks || spec.minT || 3);
          const recT = Math.max(2, (fiAtk.atkMaxTicks || spec.maxT || 16) - stpT);
          const defLock = spec.knockdown ? (recT + 14) : (fiDef.stun || spec.stun || 14);
          const adv = defLock - recT;
          B.frameData = {
            adv,
            startup: stpT,
            recovery: recT,
            onBlock: false,
            label: spec.knockdown ? `KD +${adv}f` : (adv > 0 ? `+${adv}f ADV` : adv === 0 ? "0f EVEN" : `${adv}f PUNISH`),
            ticks: 120
          };
        }
      }
    };

    // Melee attacks (including 1 OTG pickup per knockdown)
    for (const atkIdx of [0, 1]) {
      const defIdx = 1 - atkIdx;
      const fiAtk = B.f[atkIdx], fiDef = B.f[defIdx];
      const chAtk = MG.chars[atkIdx];
      if (fiAtk.state !== "attack" || fiAtk.atkHitDone || fiDef.state === "ko" || fiDef.invulnTicks > 0) continue;
      const onFloorKd = fiDef.state === "knockdown" && (MG.chars[defIdx]?.y || 0) >= -2;
      const canOtg = onFloorKd && fiDef.kdTicks > 4 && !fiDef.otgUsed && ["sweep", "crouchAtk", "dp", "hyper"].includes(fiAtk.atkKind);
      if (onFloorKd && !canOtg) continue;
      const spec = fiAtk.atkSpec || mgCharMoveSpec(chAtk, fiAtk.atkKind, fiAtk.atkAct);
      let atkBoxes = hitBoth[atkIdx].clsn1;
      if (!atkBoxes.length && (!hitBoth[atkIdx].hasAnyClsn1InAct || spec.unblockable || canOtg) && fiAtk.atkTicks >= spec.minT && fiAtk.atkTicks <= spec.maxT - 3) {
        const dirA = hitBoth[atkIdx].dir;
        atkBoxes = [[chAtk.x + dirA * 4, (chAtk.y || 0) - 62, chAtk.x + dirA * 56, (chAtk.y || 0) - 2]];
      }
      if (!atkBoxes.length) continue;
      const pt = mgBoxesOverlap(atkBoxes, hitBoth[defIdx].clsn2);
      if (!pt) continue;
      fiAtk.atkHitDone = true;
      if (canOtg) fiDef.otgUsed = true;
      applyStrike(atkIdx, defIdx, { spec, ptX: pt[0], ptY: pt[1], motionBonus: fiAtk.motionBonus, moveName: fiAtk.lastMoveName, isOtg: canOtg });
    }

    // Projectile stepping, clashes, parries & hits
    if (Array.isArray(B.projectiles) && B.projectiles.length) {
      const dead = new Set();
      const camCenterX = (MG.cam.x || 0) / (((st.W || 320) / 320) / (st.k || 1));
      for (const p of B.projectiles) {
        p.tick++;
        p.x += p.vx;
        if (p.hitCd > 0) p.hitCd--;
        if (p.actNo != null) {
          const chP = MG.chars[p.slot];
          const pAct = chP && chP.actions ? chP.actions.get(p.actNo) : null;
          if (pAct && Array.isArray(pAct.frames) && pAct.frames.length) {
            const pFr = pAct.frames[Math.min(p.fi || 0, pAct.frames.length - 1)];
            if (pFr && pFr.t !== -1 && ++p.ft >= Math.max(1, pFr.t)) {
              p.ft = 0;
              p.fi++;
              if (p.fi >= pAct.frames.length) p.fi = pAct.loop < pAct.frames.length ? pAct.loop : 0;
            }
          }
        }
        if (p.tick >= p.maxTicks || p.x < stageLeft - 36 || p.x > stageRight + 36 || Math.abs(p.x - camCenterX) > 210) dead.add(p.id);
      }
      // Projectile vs Projectile clash
      for (let i = 0; i < B.projectiles.length; i++) {
        const a = B.projectiles[i];
        if (dead.has(a.id)) continue;
        for (let j = i + 1; j < B.projectiles.length; j++) {
          const b = B.projectiles[j];
          if (dead.has(b.id) || a.slot === b.slot) continue;
          if (Math.abs(a.x - b.x) <= a.radius + b.radius && Math.abs(a.y - b.y) <= a.radius + b.radius + 14) {
            if (!a.isHyper || b.isHyper) dead.add(a.id);
            if (!b.isHyper || a.isHyper) dead.add(b.id);
            const ptN = mgArenaToNorm(st, (a.x + b.x) * 0.5, (a.y + b.y) * 0.5);
            mgSpawnSpark("super", { nx: ptN.nx, ny: ptN.ny, scale: 1.35 });
            mgAddPopup("CLASH!", (a.x + b.x) * 0.5, -58, "#ffd166", { scale: 1.15 });
            B.soundEvents.push({ slot: 0, role: "", kind: "parry" });
          }
        }
      }
      // Projectile vs Fighter
      for (const p of B.projectiles) {
        if (dead.has(p.id) || p.hitCd > 0) continue;
        const defIdx = 1 - p.slot;
        const pBox = [[p.x - p.radius, p.y - p.radius, p.x + p.radius, p.y + p.radius]];
        const pt = mgBoxesOverlap(pBox, hitBoth[defIdx].clsn2);
        if (!pt) continue;
        p.hitsLeft--;
        p.hitCd = 6;
        if (p.hitsLeft <= 0) dead.add(p.id);
        applyStrike(p.slot, defIdx, {
          spec: { dmg: p.dmg, stun: p.stun, stop: p.isHyper ? 7 : 5, push: p.isHyper ? 15 : 10, meter: 30, spark: "super", low: false, overhead: false, knockdown: p.isHyper && p.hitsLeft <= 0, launchVy: -4.6 },
          dmg: p.dmg,
          chip: p.chip,
          ptX: pt[0],
          ptY: pt[1],
          isProj: true,
          heavyShake: p.isHyper,
          motionBonus: true,
          moveName: p.moveName
        });
      }
      B.projectiles = B.projectiles.filter(p => !dead.has(p.id));
    }

    if (koList.length === 2 || (B.f[0].hp <= 0 && B.f[1].hp <= 0)) {
      for (const s of [0, 1]) {
        const chL = MG.chars[s], chO = MG.chars[1 - s];
        B.f[s].state = "ko";
        B.f[s].vx = (chL.x < chO.x ? -1 : 1) * 5.2;
        B.f[s].vy = -4.5;
        chL.y = -2;
        mgCharSetAction(chL, chL.sem?.ko ?? chL.sem?.hit ?? chL.sem?.idle ?? 0, false);
        if (B.mode !== "training" && B.wins[s] < Math.max(0, B.roundsToWin - 1)) B.wins[s]++;
      }
      B.doubleKo = true;
      B.winner = 2;
      B.koFreeze = 42;
      B.koFlash = (mgRM() || mods.reduceFlash) ? 0 : 8;
      B.roundOverTicks = B.mode === "training" ? 0 : 96;
      B.shakeTicks = 14;
      B.shakeAmp = 6;
      mgShowBanner("DOUBLE K.O.!", { kind: "super", dur: 2200 });
      B.soundEvents.push({ slot: 0, role: "win", kind: "ko", announcer: "dko" });
    } else if (koList.length === 1) {
      const { atkIdx, defIdx } = koList[0];
      const chAtk = MG.chars[atkIdx], chDef = MG.chars[defIdx];
      const fiAtk = B.f[atkIdx], fiDef = B.f[defIdx];
      fiDef.state = "ko";
      fiDef.vx = (chDef.x < chAtk.x ? -1 : 1) * 5.2;
      fiDef.vy = -4.5;
      chDef.y = -2;
      mgCharSetAction(chDef, chDef.sem?.ko ?? chDef.sem?.hit ?? chDef.sem?.idle ?? 0, false);
      B.winner = atkIdx;
      fiAtk.state = "win";
      mgCharSetAction(chAtk, chAtk.sem?.win ?? chAtk.sem?.idle ?? 0, false);
      if (B.mode !== "training") {
        B.wins[atkIdx]++;
        B.roundOverTicks = 96;
      }
      B.perfectRound = fiAtk.hp >= fiAtk.maxHp;
      B.koFreeze = 42;
      B.koFlash = (mgRM() || mods.reduceFlash) ? 0 : 8;
      B.shakeTicks = 14;
      B.shakeAmp = 6;
      mgShowBanner(B.perfectRound ? "PERFECT K.O.!" : "K.O.!", { kind: "super", dur: 2200 });
      B.soundEvents.push({ slot: defIdx, role: "ko", kind: "ko", announcer: B.perfectRound ? "perfect" : "ko" });
    }
  }

  // Round timer in Versus / Arcade / 2P mode
  if (B.winner < 0 && B.mode !== "training") {
    if (B.timerFrames > 0) B.timerFrames--;
    if (B.timerFrames <= 0) {
      if (B.f[0].hp === B.f[1].hp) {
        B.winner = 2;
        if (B.wins[0] < Math.max(0, B.roundsToWin - 1)) B.wins[0]++;
        if (B.wins[1] < Math.max(0, B.roundsToWin - 1)) B.wins[1]++;
      } else {
        B.winner = B.f[0].hp > B.f[1].hp ? 0 : 1;
        B.wins[B.winner]++;
      }
      B.koFreeze = 40;
      B.roundOverTicks = 96;
      mgShowBanner("TIME OVER!", { kind: "clash", dur: 2000 });
      B.soundEvents.push({ slot: B.winner === 1 ? 1 : 0, role: "win", kind: "ko", announcer: "to" });
    }
  }

  // Dynamic M.U.G.E.N. stage camera: tension + verticalfollow + zoomin (>= 1.0 so stage edges never show void) + KO punch
  const stCam = (st.D && st.D.camera) || {};
  const camScale = (st.W / 320) / (st.k || 1);
  const bLo = st.bounds && Number.isFinite(st.bounds[0]) ? st.bounds[0] : -140;
  const bHi = st.bounds && Number.isFinite(st.bounds[1]) ? st.bounds[1] : 140;
  const rawCamX = ((c0.x + c1.x) * 0.5) * camScale;
  const tgtCamX = Math.max(bLo, Math.min(bHi, rawCamX));
  MG.cam.x += (tgtCamX - MG.cam.x) * 0.22;
  const vf = Number.isFinite(stCam.verticalfollow) ? Math.max(0.15, Math.min(1, stCam.verticalfollow)) : 0.25;
  const minY = Math.min(c0.y || 0, c1.y || 0);
  const bhLim = Math.min(-48 * arenaB.stX, st.bh || 0);
  const tgtCamY = Math.max(bhLim, Math.min(0, minY * arenaB.stX * vf));
  MG.cam.y += (tgtCamY - MG.cam.y) * 0.2;
  const zIn = Number.isFinite(stCam.zoomin) && stCam.zoomin > 1 ? Math.min(1.14, stCam.zoomin) : 1.10;
  const zOut = 1.0;
  const sep = Math.abs(c1.x - c0.x);
  const zFrac = Math.max(0, Math.min(1, (sep - 55) / 170));
  const comboPunch = (B.f[0].comboCount >= 5 || B.f[1].comboCount >= 5 || B.f[0].atkKind === "hyper" || B.f[1].atkKind === "hyper") && !mgRM() ? 0.05 : 0;
  const isFinalKo = B.koFreeze > 0 && (B.mode === "exhibition" || B.matchWinner >= 0 || (B.winner >= 0 && B.wins && B.wins[B.winner] >= Math.max(1, B.roundsToWin)));
  const punchZoom = (B.koFreeze > 0 && !mgRM()) ? (isFinalKo ? 0.16 : 0.06) : comboPunch;
  const tgtZoom = Math.min(isFinalKo ? 1.28 : 1.22, zIn + (zOut - zIn) * zFrac + punchZoom);
  MG.cam.zoom = (MG.cam.zoom || 1) + (tgtZoom - (MG.cam.zoom || 1)) * 0.14;
  B.f[0].x = c0.x; B.f[0].y = c0.y;
  B.f[1].x = c1.x; B.f[1].y = c1.y;
  MG.dirty = true;
}
function mgFightState() {
  const B = MG.brawler;
  return {
    active: !!B.active,
    mode: B.mode,
    cpuMode: B.cpuMode,
    rhythmBonus: !!B.rhythmBonus,
    trainingHud: !!B.trainingHud,
    round: B.round,
    roundsToWin: B.roundsToWin,
    wins: Array.isArray(B.wins) ? B.wins.slice() : [0, 0],
    matchWinner: B.matchWinner,
    perfectRound: !!B.perfectRound,
    doubleKo: !!B.doubleKo,
    timerSec: B.mode === "training" ? 99 : Math.max(0, Math.ceil((B.timerFrames || 0) / 60)),
    introTicks: B.introTicks || 0,
    winner: B.winner,
    hitstop: B.hitstop,
    superFlash: B.superFlash || 0,
    koFreeze: B.koFreeze || 0,
    slowMo: !!B.slowMo,
    stallTicks: B.stallTicks || 0,
    exhibition: B.exhibition ? Object.assign({}, B.exhibition) : null,
    comboLab: mgFightComboTrials(),
    frameData: B.frameData ? Object.assign({}, B.frameData) : { adv: 0, startup: 0, recovery: 0, onBlock: false, label: "", ticks: 0 },
    dummyLab: B.dummyLab ? { recActive: !!B.dummyLab.recActive, playActive: !!B.dummyLab.playActive, loop: !!B.dummyLab.loop, frameCount: (B.dummyLab.frames || []).length, reversal: B.dummyLab.reversal || "off" } : { recActive: false, playActive: false, loop: true, frameCount: 0, reversal: "off" },
    projectiles: Array.isArray(B.projectiles) ? B.projectiles.length : 0,
    popups: Array.isArray(B.popups) ? B.popups.map(p => p.text) : [],
    tick: B.tick,
    camY: Math.round((MG.cam.y || 0) * 100) / 100,
    camZoom: Math.round((MG.cam.zoom || 1) * 1000) / 1000,
    arcade: B.arcade ? Object.assign({}, B.arcade, { queue: (B.arcade.queue || []).slice() }) : null,
    cutscene: MG.cutscene ? Object.assign({}, MG.cutscene) : { active: false },
    f: B.f.map((fi, i) => {
      const ch = MG.chars[i];
      return {
        slot: i,
        name: ch ? ch.name : ("Player " + (i + 1)),
        x: ch ? Math.round(ch.x * 10) / 10 : fi.x,
        y: ch ? Math.round((ch.y || 0) * 10) / 10 : fi.y,
        hp: Math.round(fi.hp),
        maxHp: fi.maxHp,
        superMeter: Math.round(fi.superMeter),
        guardGauge: Math.round(fi.guardGauge ?? 100),
        state: fi.state,
        atkKind: fi.atkKind,
        comboCount: fi.comboCount,
        comboDamage: fi.comboDamage || 0,
        lastDamage: fi.lastDamage || 0,
        lastMoveName: fi.lastMoveName || "",
        lastGrade: fi.lastGrade,
        inputTape: Array.isArray(fi.inputTape) ? fi.inputTape.slice() : []
      };
    })
  };
}
function mgDrainFightSounds() {
  const B = MG.brawler;
  if (!B || !B.soundEvents || !B.soundEvents.length) return [];
  return B.soundEvents.splice(0, B.soundEvents.length);
}

/* DayAmp shows a stage whenever one is loaded; StepGen's theme rules do not apply */
mugenShowing = function () { return !!(MG.stage && MG.stage.ok); };
mugenFightReplace = function () { return false; };
return { MG: MG, LIMITS: MUGEN_LIMITS, FILES: FILES,
  load: function (id) { return mugenLoad(id); },
  free: function () { MG.seq++; MG.loading = null; if (MG.stage) mgFree(MG.stage); MG.stage = null; MG.lastR = null; MG.t0 = 0; MG.tick = 0; MG.force = null; mgResetInspect(); },
  parseCharDef: mugenParseCharDef,
  parseCharCns: mugenParseCharCns,
  parseCharQuotes: mugenParseCharQuotes,
  parseCharMoves: mugenParseCharMoves,
  parseCharCmd: mugenParseCharCmd,
  decodeAct: mugenDecodeAct,
  decodeSnd: mugenDecodeSnd,
  loadChar: mugenLoadChar,
  stepChars: mugenStepCharsStandalone,
  drawCharOn: mugenDrawCharOn,
  charSndList: mgCharSndList,
  charSndWav: mgCharSndWav,
  charSndForRole: mgCharSndForRole,
  charSndForMove: mgCharSndForMove,
  motifSndForRole: mgMotifSndForRole,
  charPortrait: mgCharPortrait,
  charPaletteSwatches: mgCharPaletteSwatches,
  setMotifStyle: mgSetMotifStyle,
  setMotifData: mgSetMotifData,
  getMotifState: mgGetMotifState,
  parseMotif: mgParseMotif,
  decodeFntV1: mugenDecodeFntV1,
  decodeFntV2: mugenDecodeFntV2,
  measureBitmapText: mugenMeasureBitmapText,
  drawBitmapText: mugenDrawBitmapText,
  loadFightFx: mgLoadFightFx,
  spawnSpark: mgSpawnSpark,
  sparkState: mgSparkState,
  showBanner: mgShowBanner,
  bannerState: function () { return MG.banner ? Object.assign({}, MG.banner) : null; },
  triggerVsSplash: mgTriggerVsSplash,
  dismissVsSplash: mgDismissVsSplash,
  setVsSplashEnabled: mgSetVsSplashEnabled,
  vsSplashState: function () { return Object.assign({}, MG.vsSplash); },
  pickRivalDialogue: mgPickRivalDialogue,
  pickVictoryQuote: mgPickVictoryQuote,
  triggerCutscene: mgTriggerCutscene,
  dismissCutscene: mgDismissCutscene,
  cutsceneState: function () { return Object.assign({}, MG.cutscene); },
  parseSelectDef: mugenParseSelectDef,
  fightStart: mgFightStart,
  fightStop: mgFightStop,
  fightReset: mgFightReset,
  fightSetMode: mgFightSetMode,
  fightSetCpu: mgFightSetCpu,
  fightSetRhythm: mgFightSetRhythm,
  fightSetTrainingHud: mgFightSetTrainingHud,
  fightSetSlowMo: mgFightSetSlowMo,
  fightSetExhibition: mgFightSetExhibition,
  fightComboTrials: mgFightComboTrials,
  fightStartComboDemo: mgFightStartComboDemo,
  fightStartComboTrial: mgFightStartComboTrial,
  fightStopComboLab: mgFightStopComboLab,
  fightDummyRecord: mgFightDummyRecord,
  fightDummyPlay: mgFightDummyPlay,
  fightDummyReversal: mgFightDummyReversal,
  fightExportComboRecipe: mgFightExportComboRecipe,
  fightImportComboRecipe: mgFightImportComboRecipe,
  fightArcadeQueue: mgFightBuildArcadeQueue,
  fightSetInput: mgFightSetInput,
  fightBounds: function () { return mgStageArenaBounds(MG.stage); },
  fightState: mgFightState,
  drainFightSounds: mgDrainFightSounds,
  clearChar: function (slotIdx) {
    const slot = slotIdx === 1 ? 1 : slotIdx === 0 ? 0 : -1;
    if (slot < 0) return false;
    MG.charSeq[slot]++;
    if (MG.chars[slot]) mgCharFree(MG.chars[slot]);
    MG.chars[slot] = null;
    MG.dirty = true;
    return true;
  },
  freeChars: function () {
    for (let i = 0; i < 2; i++) {
      MG.charSeq[i]++;
      if (MG.chars[i]) mgCharFree(MG.chars[i]);
      MG.chars[i] = null;
    }
    MG.dirty = true;
  },
  setCharSlot: function (slotIdx, cfg) {
    const slot = slotIdx === 1 ? 1 : slotIdx === 0 ? 0 : -1;
    if (slot < 0 || !MG.chars[slot]) return null;
    mgCharApplyConfig(MG.chars[slot], cfg);
    return MG.chars[slot];
  },
  triggerChar: function (slotIdx, kindOrActNo) {
    const slot = slotIdx === 1 ? 1 : slotIdx === 0 ? 0 : -1;
    const ch = slot >= 0 ? MG.chars[slot] : null;
    if (!ch || !ch.ok || !ch.enabled) return false;
    let actNo = null;
    if (typeof kindOrActNo === "number" && Number.isFinite(kindOrActNo)) actNo = Math.round(kindOrActNo);
    else if (typeof kindOrActNo === "string") {
      if (kindOrActNo in ch.sem) actNo = ch.sem[kindOrActNo];
      else if (/^-?\d+$/.test(kindOrActNo)) actNo = parseInt(kindOrActNo, 10);
    }
    if (actNo == null || !ch.actions.has(actNo)) return false;
    mgCharSetAction(ch, actNo, ch.mode === "auto" && actNo !== ch.sem.idle);
    return true;
  },
  charState: function () {
    return MG.chars.map((ch, idx) => {
      if (!ch) return null;
      const act = ch.actions && (ch.actions.get(ch.actNo) || ch.actions.get(ch.sem.idle));
      const curF = act && act.frames && act.frames.length ? act.frames[Math.min(ch.fi, act.frames.length - 1)] : null;
      return {
        slot: idx, id: ch.id, name: ch.name, author: ch.author, ver: ch.ver, ok: ch.ok,
        enabled: ch.enabled, x: ch.x, flip: ch.flip, scale: ch.scale, mode: ch.mode,
        palIdx: ch.palIdx, palCount: ch.palettes ? ch.palettes.length : 0,
        sndCount: ch.sounds ? ch.sounds.size : 0,
        hasHitboxes: !!ch.hasHitboxes,
        clsn1Count: curF && Array.isArray(curF.clsn1) ? curF.clsn1.length : 0,
        clsn2Count: curF && Array.isArray(curF.clsn2) ? curF.clsn2.length : 0,
        actNo: ch.actNo, fi: ch.fi, sprites: ch.sprites.size, actions: ch.actions.size,
        actionIds: ch.actionIds.slice(), sem: Object.assign({}, ch.sem),
        cns: ch.cns && ch.cns.ok ? {
          ok: true, life: ch.cns.data.life, attack: ch.cns.data.attack, defence: ch.cns.data.defence,
          walkFwd: ch.cns.velocity.walkFwd, normWalkFwd: Math.round(mgFighterPhys(ch).walkFwd * 10) / 10, walkBack: ch.cns.velocity.walkBack,
          jumpY: ch.cns.velocity.jumpNeu[1], yaccel: ch.cns.movement.yaccel,
          airjumpNum: ch.cns.movement.airjumpNum, xscale: ch.cns.size.xscale, yscale: ch.cns.size.yscale
        } : null,
        cnsMoveCount: ch.cnsMoves ? ch.cnsMoves.size : 0,
        quotesCount: Array.isArray(ch.quotes) ? ch.quotes.length : 0,
        quotes: Array.isArray(ch.quotes) ? ch.quotes.slice(0, 8) : [],
        commands: ch.cmd && ch.cmd.ok ? ch.cmd.commands.slice(0, 8).map(c => ({ name: c.name, motion: c.motion, notation: c.notation, tier: c.tier })) : [],
        ignoredScripts: ch.ignoredScripts.slice(), warnings: ch.warnings.slice(),
        lastRect: ch.lastRect ? Object.assign({}, ch.lastRect) : null
      };
    });
  },
  state: mugenState,
  layers: mugenLayerTable,
  cam: mugenCam,
  setSway: function (v) { MG.sway = ["off", "low", "normal", "high"].includes(v) ? v : "normal"; MG.dirty = true; return MG.sway; },
  setFrame: function (v) { MG.frame = ["center", "fit", "ground"].includes(v) ? v : "center"; if (MG.fillCv) MG.fillCv._key = ""; MG.dirty = true; return MG.frame; },
  setVoff: function (v) { var n = Number(v); MG.voff = Number.isFinite(n) ? Math.max(-35, Math.min(35, Math.round(n))) : 0; if (MG.fillCv) MG.fillCv._key = ""; MG.dirty = true; return MG.voff; },
  setLayer: function (i, opts) {
    var idx = Math.round(Number(i));
    if (!Number.isFinite(idx) || idx < 0 || (MG.stage && MG.stage.elems && idx >= MG.stage.elems.length)) return null;
    if (opts && typeof opts === "object") {
      if ("show" in opts && opts.show !== undefined) {
        if (opts.show) MG.layerVis.delete(idx); else MG.layerVis.set(idx, false);
      }
      if ("mute" in opts && opts.mute !== undefined) {
        if (opts.mute) MG.layerVis.set(idx, false); else MG.layerVis.delete(idx);
      }
      if ("freeze" in opts && opts.freeze !== undefined) {
        if (opts.freeze) MG.layerFreeze.set(idx, true); else MG.layerFreeze.delete(idx);
      }
    }
    if (MG.fillCv) MG.fillCv._key = "";
    MG.dirty = true;
    return { i: idx, hidden: MG.layerVis.get(idx) === false, frozen: !!MG.layerFreeze.get(idx) };
  },
  soloLayer: function (i) {
    var idx = i == null ? -1 : Math.round(Number(i));
    MG.soloIdx = (!Number.isFinite(idx) || idx < 0 || (MG.stage && MG.stage.elems && idx >= MG.stage.elems.length)) ? -1 : idx;
    if (MG.fillCv) MG.fillCv._key = "";
    MG.dirty = true;
    return MG.soloIdx;
  },
  hoverLayer: function (i) {
    var idx = i == null ? -1 : Math.round(Number(i));
    MG.hoverIdx = (!Number.isFinite(idx) || idx < 0 || (MG.stage && MG.stage.elems && idx >= MG.stage.elems.length)) ? -1 : idx;
    MG.dirty = true;
    return MG.hoverIdx;
  },
  setGuides: function (opts) {
    if (!MG.guides) MG.guides = { on: false, floor: true, rails: true, axis: true, art: true, layer: true, hitboxes: false };
    if (typeof opts === "boolean") MG.guides.on = opts;
    else if (opts && typeof opts === "object") {
      for (var k of ["on", "floor", "rails", "axis", "art", "layer", "hitboxes"]) {
        if (k in opts && opts[k] !== undefined) MG.guides[k] = !!opts[k];
      }
    }
    MG.dirty = true;
    return Object.assign({}, MG.guides);
  },
  setPlay: function (opts) {
    var valid = [0.25, 0.5, 1, 1.5, 2];
    if (opts && typeof opts === "object") {
      if ("paused" in opts && opts.paused !== undefined) { MG.paused = !!opts.paused; MG.tickAcc = 0; }
      if ("speed" in opts && opts.speed !== undefined) {
        var sp = Number(opts.speed);
        if (Number.isFinite(sp)) {
          MG.speed = valid.reduce(function (best, cur) { return Math.abs(cur - sp) < Math.abs(best - sp) ? cur : best; }, 1);
        }
      }
    }
    MG.dirty = true;
    return { paused: MG.paused, speed: MG.speed, tick: MG.tick };
  },
  stepFrame: function (n) {
    MG.paused = true;
    MG.tickAcc = 0;
    var st = MG.stage;
    var steps = Math.max(1, Math.min(60, (n == null ? 1 : Number(n)) | 0 || 1));
    if (st && st.ok) {
      for (var k = 0; k < steps; k++) {
        mgStep(st);
        if (MG.brawler && MG.brawler.active) mgStepFight(st, performance.now(), {});
        else mgStepChars();
        mgStepSparks();
      }
    }
    MG.dirty = true;
    return MG.tick;
  },
  setCamY: function (y) {
    var n = Number(y);
    MG.camY = Number.isFinite(n) ? Math.max(-120, Math.min(120, Math.round(n))) : 0;
    if (MG.force) MG.force[1] = MG.camY;
    MG.cam.y = MG.camY;
    MG.dirty = true;
    return MG.camY;
  },
  resetInspect: function () { mgResetInspect(); return true; },
  defSnippet: function () {
    var st = MG.stage;
    if (!st || !st.ok || !st.D) return "";
    var C = st.D.camera || {}, S = st.D.stage || {};
    var b0 = Number.isFinite(C.boundleft) ? C.boundleft : (st.bounds ? st.bounds[0] : -150);
    var b1 = Number.isFinite(C.boundright) ? C.boundright : (st.bounds ? st.bounds[1] : 150);
    var bh = Number.isFinite(C.boundhigh) ? C.boundhigh : (st.bh || 0);
    var bl = Number.isFinite(C.boundlow) ? C.boundlow : 0;
    var sx = Number.isFinite(C.startx) ? C.startx : 0;
    var sy = Number.isFinite(C.starty) ? C.starty : Math.round(MG.camY || 0);
    var lines = [
      "; DayAmp Inspect: frame=" + (MG.frame || "center") + " voff=" + (MG.voff || 0) + "% cam=[" + Math.round(MG.cam.x || 0) + ", " + Math.round(MG.cam.y || 0) + "] tick=" + MG.tick,
      "[Camera]",
      "startx = " + sx,
      "starty = " + sy,
      "boundleft = " + b0,
      "boundright = " + b1,
      "boundhigh = " + bh,
      "boundlow = " + bl
    ];
    if (Number.isFinite(C.tension)) lines.push("tension = " + C.tension);
    if (Number.isFinite(C.verticalfollow)) lines.push("verticalfollow = " + C.verticalfollow);
    lines.push("", "[StageInfo]", "zoffset = " + Math.round(st.zoff));
    if (Number.isFinite(S.zoffsetlink)) lines.push("zoffsetlink = " + Math.round(S.zoffsetlink));
    lines.push("localcoord = " + st.W + ", " + st.H);
    lines.push("xscale = " + (Number.isFinite(S.xscale) ? S.xscale : 1));
    lines.push("yscale = " + (Number.isFinite(S.yscale) ? S.yscale : 1));
    lines.push("hires = " + (S.hires ? 1 : 0));
    return lines.join("\n");
  },
  view: function (w, h) {
    var st = MG.stage;
    if (!st || !st.ok) return null;
    var sw = w || (typeof innerWidth === "number" ? innerWidth : 1280);
    var sh = h || (typeof innerHeight === "number" ? innerHeight : 720);
    return mgView(st, sw, sh, mgWant(sw, sh));
  },
  ground: function (w, h) {
    var st = MG.stage;
    if (!st || !st.ok) return null;
    var sw = w || (typeof innerWidth === "number" ? innerWidth : 1280);
    var sh = h || (typeof innerHeight === "number" ? innerHeight : 720);
    var useCached = !MG.dirty && MG.lastR && MG.lastR.V && Math.abs((MG.lastR.V.sw || 0) - sw) <= 1 && Math.abs((MG.lastR.V.sh || 0) - sh) <= 1;
    var V = useCached ? MG.lastR.V : mgView(st, sw, sh, mgWant(sw, sh));
    var k = st.k || 1;
    return {
      zoff: st.zoff,
      floorY: V.floor - MG.cam.y * k * V.s,
      centerX: (st.W / 2 - MG.cam.x * k - V.left) * V.s,
      originX: V.artScreenCenterX,
      scale: V.s,
      camX: MG.cam.x,
      camY: MG.cam.y,
      bounds: (st.bounds || []).slice(),
      stageW: st.W,
      stageH: st.H,
      artTop: V.artTop,
      artBot: V.artBot,
      artScreenTop: V.artScreenTop,
      artScreenBot: V.artScreenBot,
      artScreenMidY: V.artScreenMidY,
      frame: V.frame,
      voff: V.voff
    };
  },
  /* one frame: advance the stage to `now`, then paint it over a w x h CSS px canvas context */
  paint: function (g, w, h, now, audioCtx) {
    var st = MG.stage; if (!st || !st.ok) return false;
    if (!MG.t0) { MG.t0 = now; MG.tick = 0; MG.tickAcc = 0; MG.lastPaintMs = now; }
    if (!MG.lastPaintMs) { MG.lastPaintMs = now; MG.tickAcc = 0; }
    if (!MG.paused) {
      var dt = Math.max(0, Math.min(10000, now - (MG.lastPaintMs || now)));
      MG.lastPaintMs = now;
      MG.tickAcc += (dt * 60 / 1000) * (MG.speed || 1);
      var n = Math.min(600, Math.floor(MG.tickAcc));
      MG.tickAcc -= n;
      for (var i = 0; i < n; i++) {
        mgStep(st);
        if (MG.brawler && MG.brawler.active) mgStepFight(st, now, audioCtx);
        else mgStepChars();
        mgStepSparks();
      }
      mgCharBeatUpdate(now, audioCtx);
      MG.phase += (dt / 5000) * (MG.speed || 1);
    } else {
      MG.lastPaintMs = now;
    }
    mgCamFrame(0, null, st);
    var D = (g.canvas && w) ? g.canvas.width / w : 1;
    var R = mgRender(st, w, h, D); MG.lastR = R; MG.dirty = false;
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
    if (g.canvas && typeof g.clearRect === "function") g.clearRect(0, 0, g.canvas.width, g.canvas.height);
    var sx = Math.round((MG.cam.shakeX || 0) * D), sy = Math.round((MG.cam.shakeY || 0) * D);
    if (sx || sy) { g.save(); g.translate(sx, sy); }
    mgDraw(g, R, D, true);
    mgDrawSuperFlash(g, R, w, h, D, "back");
    mgDrawChars(g, R, D, now, audioCtx);
    mgDraw(g, R, D, false);
    mgDrawProjectiles(g, R, D, now);
    mgDrawFightFx(g, R, D, now);
    mgDrawSuperFlash(g, R, w, h, D, "front");
    if (sx || sy) g.restore();
    if (!(MG.guides && MG.guides.on)) mgDrawCombatCallouts(g, R, w, h, D);
    if (MG.motifStyle && MG.motifStyle !== "off" && !(MG.guides && MG.guides.on)) mgDrawFightHud(g, w, h, D, now, audioCtx, st);
    if (!(MG.guides && MG.guides.on)) mgDrawTrainingLab(g, w, h, D);
    if (!(MG.guides && MG.guides.on)) mgDrawBanner(g, w, h, D, now);
    if (!(MG.guides && MG.guides.on)) mgDrawVsSplash(g, w, h, D, now, st);
    if (!(MG.guides && MG.guides.on)) mgDrawCutscene(g, w, h, D, now);
    if (MG.guides && (MG.guides.on || MG.hoverIdx >= 0 || MG.soloIdx >= 0)) mgDrawGuides(g, R, D, st);
    g.restore(); return true;
  } };
})();
