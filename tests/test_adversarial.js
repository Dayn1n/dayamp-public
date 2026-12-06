"use strict";
/* Adversarial security & malformed-binary fuzz tests for DayAmp JS guards/parsers. */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.resolve(__dirname, "..");
const readJs = name => fs.readFileSync(path.join(ROOT, "src", "js", name), "utf8");

function makeCtx() {
  const ctx = {
    Math, Number, String, Boolean, Array, Object, Set, Map, WeakMap, RegExp, Date, JSON, URL, Error,
    Uint8Array, Int32Array, Float32Array, Float64Array, TextDecoder, TextEncoder, Blob, atob, btoa,
    isFinite, parseFloat, parseInt, decodeURIComponent, encodeURIComponent,
  };
  vm.createContext(ctx);
  return ctx;
}

function mockFile(u8) {
  return {
    size: u8.length,
    slice(a = 0, b = u8.length) {
      const sub = u8.slice(a, b);
      return { arrayBuffer: async () => sub.buffer.slice(sub.byteOffset, sub.byteOffset + sub.byteLength) };
    },
  };
}

// ---- 1. Adversarial MILK-GUARD bypass attempts ----
{
  const ctx = makeCtx();
  vm.runInContext(readJs("milk-guard.js"), ctx, { filename: "milk-guard.js" });

  // Valid converter constructs must still pass cleanly
  const validEqs = [
    "a['warp'] = Math.sin(a['time']) * above(a['bass'], 1.2);",
    "a['q1'] = Math.PI * 2 + Math.E;",
    "var mdparser_i; for(mdparser_i=0;mdparser_i<8;mdparser_i++){a['megabuf'][mdparser_i]=0;}",
    "for(var mdparser_idx762=0;mdparser_idx762<(1024*a['c']);mdparser_idx762++){a['q1']=mdparser_idx762;}",
    "var mdparser_k=0; while(mdparser_k<4){mdparser_k++; a['x']=a['x']+0.01;}",
    "var mdparser_k=0; while(Math.abs(a['x'])>0.00001 && mdparser_k<1048576){mdparser_k+=1; a['x']=a['x']*0.5;}",
    "var mdparser_n=0; do{mdparser_n++; a['q1']=mdparser_n;}while(mdparser_n<3);",
    "var mdparser_n=0; do{mdparser_n+=1; a['q1']=mdparser_n;}while(Math.abs(a['x'])>0.00001 && mdparser_n<1048576);",
  ];
  for (const eq of validEqs) {
    assert.strictEqual(ctx.milkEqBad(eq), null, `expected valid converter eq to pass: ${eq}`);
  }

  // Hostile bypass payloads must all be refused (non-null)
  const hostileEqs = [
    "while(1){ var mdparser_x = 0 < 1; }",
    "for(;;){ var mdparser_x = 0 < 1; }",
    "var mdparser_n=0; do{mdparser_n++;}while(1);",
    "while (1 || mdparser_i < 1) {}",
    "for (var mdparser_i = 0; mdparser_i < 1; ) {}",
    "for (var mdparser_i = 0; 0 < 1; ) {}",
    "for (var mdparser_i = 0; mdparser_i < 1, 1; mdparser_i++) {}",
    "do { a['x'] = 1; } while (1 || mdparser_i < 1)",
    "for (var mdparser_i = 0; mdparser_i < 1 || 1; mdparser_i++) {}",
    "for (var mdparser_i = 0; mdparser_i < 1 | 1; mdparser_i++) {}",
    "for (var mdparser_i = 0; mdparser_i < 1 < 2; mdparser_i++) {}",
    "for (var mdparser_i = 0; mdparser_i < 1 == 0; mdparser_i++) {}",
    "for (var mdparser_i = 0; mdparser_i < mdparser_i + 1; mdparser_i++) {}",
    "for (var mdparser_i = 0; mdparser_i < 10; mdparser_i--) {}",
    "for (var mdparser_i = 0; mdparser_i < 10; mdparser_i++) { mdparser_i = 0; }",
    "for (var mdparser_i = 0; mdparser_i < 10; mdparser_i++) { mdparser_i = mdparser_i + 1 - 2; }",
    "while (mdparser_i < 10) { a['x'] = 1; }",
    "do { a['x'] = 1; } while (mdparser_i < 10)",
    "do { mdparser_i = 0; mdparser_i++; } while (mdparser_i < 10)",
    "a['megabuf'][0]()",
    "a['gmegabuf'][0]()",
    "a['x']()",
    "var above = 1",
    "var Math = 1",
    "Math.sin + 1",
    "above + 1",
    "above = 1",
    "Math.mdparser_x",
    "Math.Math",
    "(function(above){ return 1; })()",
    "var mdparser_i; for(mdparser_i=0;mdparser_i<2;mdparser_i++){} a['megabuf'] = 1;",
    "var mdparser_i; for(mdparser_i=0;mdparser_i<2;mdparser_i++){} a['megabuf']++;",
    "a['megabuf'] + 1;",
    "a['gmegabuf'] -= 2;",
    "a['q1'] = ({} + 1)[0];",
    "a['q1'] = (function(){ return 1; } + 1)[0];",
    "Function('return 1')();",
    "a['constructor'] = 1;",
    "a['__proto__'] = 1;",
    "Math;",
    "a['x'] = (1 + 2;",
    "a['x'] = 1 + 2);",
    "var mdparser_i; for(mdparser_i=0;mdparser_i<2;mdparser_i++){",
    "alert(1)",
    123,
    "x".repeat(262145),
  ];
  for (const eq of hostileEqs) {
    assert.notStrictEqual(ctx.milkEqBad(eq), null, `expected hostile payload to fail: ${String(eq).slice(0, 60)}`);
  }

  const badPresets = [
    null,
    [],
    { init_eqs_str: "a['q1']=1;", baseVals: "bad" },
    { baseVals: JSON.parse('{"__proto__": 1}') },
    { baseVals: { megabuf: 1 } },
    { baseVals: { zoom: NaN } },
    { shapes: [{ baseVals: { x: "alert(1)" } }] },
    { waves: [{ point_eqs_str: "window.location='http://evil'" }] },
  ];
  for (const p of badPresets) {
    assert.notStrictEqual(ctx.milkPresetBad(p), null, "expected hostile preset to be rejected");
  }

  // Real corpus scan: vendored butterchurnPresets*.min.js bundles + optional local ./presets/**/*.json
  const badKeysSet = vm.runInContext("MILK_EQ_BAD_KEYS", ctx);
  const vendorBundles = [
    "butterchurnPresets.min.js",
    "butterchurnPresetsExtra.min.js",
    "butterchurnPresetsExtra2.min.js",
    "butterchurnPresetsMD1.min.js",
  ];
  let vendoredCount = 0;
  for (const vf of vendorBundles) {
    const vp = path.join(ROOT, "vendor", vf);
    if (!fs.existsSync(vp)) continue;
    const vc = { window: {}, self: {}, globalThis: {} };
    vc.window = vc; vc.self = vc; vc.globalThis = vc;
    vm.createContext(vc);
    vm.runInContext(fs.readFileSync(vp, "utf8"), vc, { filename: vf });
    let foundBundle = false;
    for (const k of Object.keys(vc)) {
      const mod = vc[k]?.default || vc[k];
      if (!mod || typeof mod.getPresets !== "function") continue;
      foundBundle = true;
      const ps = mod.getPresets();
      for (const [pn, po] of Object.entries(ps)) {
        vendoredCount++;
        // Vendored bundles are Closure-minified upstream presets (a.foo, var b) trusted via SRI,
        // NOT untrusted converter JSON; verify their baseVals are clean numeric objects and
        // verify milkEqBad never crashes on any vendored equation string.
        const groups = [po, ...(Array.isArray(po.shapes) ? po.shapes : []), ...(Array.isArray(po.waves) ? po.waves : [])];
        for (const g of groups) {
          if (!g || typeof g !== "object") continue;
          if (g.baseVals !== undefined) {
            assert(g.baseVals && typeof g.baseVals === "object" && !Array.isArray(g.baseVals), `${vf}:${pn} invalid baseVals`);
            for (const bk of Object.getOwnPropertyNames(g.baseVals)) {
              assert(!badKeysSet.has(bk), `${vf}:${pn} bad baseVals key ${bk}`);
              const bv = g.baseVals[bk];
              assert(typeof bv === "number" && Number.isFinite(bv), `${vf}:${pn} non-numeric baseVals.${bk}`);
            }
          }
          for (const ek of Object.keys(g)) {
            if (/_eqs_str$/.test(ek) && typeof g[ek] === "string") {
              const res = ctx.milkEqBad(g[ek]);
              assert(res === null || typeof res === "string", `${vf}:${pn}.${ek} unexpected milkEqBad result`);
            }
          }
        }
      }
    }
    assert(foundBundle, `expected vendored bundle ${vf} to export getPresets()`);
  }
  assert(vendoredCount >= 400, `expected >= 400 vendored presets scanned, got ${vendoredCount}`);

  // If local converted ./presets/**/*.json corpus exists, every equation string must pass milkEqBad with zero false positives
  const localPresetsDir = path.join(ROOT, "presets");
  let localPresetCount = 0, localEqCount = 0;
  if (fs.existsSync(localPresetsDir)) {
    for (const cat of fs.readdirSync(localPresetsDir)) {
      const cp = path.join(localPresetsDir, cat);
      if (!fs.statSync(cp).isDirectory() || cat.startsWith("!")) continue;
      for (const fn of fs.readdirSync(cp)) {
        if (!fn.endsWith(".json")) continue;
        localPresetCount++;
        const po = JSON.parse(fs.readFileSync(path.join(cp, fn), "utf8"));
        const groups = [po, ...(Array.isArray(po.shapes) ? po.shapes : []), ...(Array.isArray(po.waves) ? po.waves : [])];
        for (const g of groups) {
          if (!g || typeof g !== "object") continue;
          for (const ek of Object.keys(g)) {
            if (!/_eqs_str$/.test(ek)) continue;
            localEqCount++;
            assert.strictEqual(ctx.milkEqBad(g[ek]), null, `false positive on local preset ${cat}/${fn} ${ek}: ${ctx.milkEqBad(g[ek])}`);
          }
        }
      }
    }
  }

  // visuals.js DAYAMP_CUSTOM_PRESETS must fail closed when milkPresetBad is absent or rejects a preset
  {
    const failClosedBoot = makeBootContext();
    const origGuard = failClosedBoot.milkPresetBad;
    const snapBefore = vm.runInContext("Object.keys(presets).length", failClosedBoot);
    assert.strictEqual(snapBefore, 0);
    failClosedBoot.milkPresetBad = undefined;
    vm.runInContext("vizMergePresets({});", failClosedBoot);
    assert.strictEqual(vm.runInContext("Object.keys(presets).length", failClosedBoot), 0, "DAYAMP_CUSTOM_PRESETS must fail closed when milkPresetBad is absent");
    failClosedBoot.milkPresetBad = () => "forced reject";
    vm.runInContext("vizMergePresets({});", failClosedBoot);
    assert.strictEqual(vm.runInContext("Object.keys(presets).length", failClosedBoot), 0, "DAYAMP_CUSTOM_PRESETS must fail closed when milkPresetBad rejects");
    failClosedBoot.milkPresetBad = origGuard;
    vm.runInContext("vizMergePresets({});", failClosedBoot);
    assert.strictEqual(vm.runInContext("Object.keys(presets).length", failClosedBoot), 3, "All 3 DAYAMP_CUSTOM_PRESETS must merge when milkPresetBad accepts");
  }

  console.log(
    "OK MILK-GUARD adversarial test suite (" + hostileEqs.length + " eqs, " + badPresets.length + " presets, " +
    vendoredCount + " vendored scanned" + (localPresetCount ? `, ${localPresetCount} local/${localEqCount} eqs clean` : "") + ")"
  );
}

// ---- 2. Malformed/corrupt binary audio tag fuzz suite ----
async function runAudioFuzz() {
  const ctx = makeCtx();
  vm.runInContext(readJs("audio-tags.js"), ctx, { filename: "audio-tags.js" });

  const eqPlain = (a, b) => assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), b);

  // Truncated / bogus ID3 inputs
  assert.strictEqual(ctx.locID3(new Uint8Array(0)), null);
  assert.strictEqual(ctx.locID3(new Uint8Array([0x49, 0x44, 0x33, 3, 0])), null);
  eqPlain(ctx.locID3(Uint8Array.from([0x49, 0x44, 0x33, 3, 0, 0x40, 0, 0, 0, 10, 0, 0, 0, 0])), {});
  // ID3v2 with zero-length frame exits cleanly
  eqPlain(
    ctx.locID3(Uint8Array.from([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 12, 0x54, 0x49, 0x54, 0x32, 0, 0, 0, 0, 0, 0])),
    {}
  );

  // Truncated FLAC picture / Vorbis comment overflow length
  assert.strictEqual(ctx.locFlacPic(new Uint8Array(10)), null);
  assert.strictEqual(ctx.locFlacPic(Uint8Array.from(new Array(36).fill(0xff))), null);
  eqPlain(ctx.locVorbis(new Uint8Array(4), {}), {});
  eqPlain(ctx.locVorbis(Uint8Array.from([0xff, 0xff, 0xff, 0x7f, 0, 0, 0, 0]), {}), {});

  // Malformed MP4: tiny sz=12 '©nam' box & sz=0 extend-to-EOF box must not throw or hang
  const smallNam = Uint8Array.from([
    0, 0, 0, 40, ..."moov".split("").map(c => c.charCodeAt(0)),
    0, 0, 0, 32, ..."udta".split("").map(c => c.charCodeAt(0)),
    0, 0, 0, 24, ..."ilst".split("").map(c => c.charCodeAt(0)),
    0, 0, 0, 16, 0xa9, 110, 97, 109, ..."dataxxxx".split("").map(c => c.charCodeAt(0)),
  ]);
  eqPlain(await ctx.locMP4(mockFile(smallNam)), {});

  const eofMp4 = Uint8Array.from([0, 0, 0, 0, ..."free".split("").map(c => c.charCodeAt(0))]);
  assert.strictEqual(await ctx.locMP4(mockFile(eofMp4)), null);

  // Odd-sized RIFF chunk terminates cleanly
  const oddWav = Uint8Array.from([
    ..."RIFF".split("").map(c => c.charCodeAt(0)), 17, 0, 0, 0,
    ..."WAVE".split("").map(c => c.charCodeAt(0)),
    ..."LIST".split("").map(c => c.charCodeAt(0)), 9, 0, 0, 0,
    ..."INFO".split("").map(c => c.charCodeAt(0)),
    ..."INAM".split("").map(c => c.charCodeAt(0)), 0, 0, 0, 0, 0,
  ]);
  eqPlain(await ctx.locRIFF(mockFile(oddWav)), {});

  // Goal 1: Extended binary fuzzing (ID3v2.2/v2.4 unsync + data-length-indicator, odd UTF-16, bogus TCON/gnre/trkn, truncated WAV fmt/MP3)
  assert.strictEqual(ctx.audioFormatGenre(null), "");
  assert.strictEqual(ctx.audioFormatGenre(9999), "");
  assert.strictEqual(ctx.audioFormatGenre("(((("), "(((");
  assert.strictEqual(ctx.audioFormatGenre("((Literal)"), "(Literal)");
  assert.strictEqual(ctx.audioFormatGenre("\x00\x01\x7f"), "");
  const hugeTcon = "(17)".repeat(15000);
  const t0Genre = Date.now();
  assert.strictEqual(ctx.audioFormatGenre(hugeTcon), "Rock");
  assert(Date.now() - t0Genre < 500, "audioFormatGenre must cap input length to avoid quadratic slicing");
  assert.strictEqual(ctx.audioTagsEstimateBitrate(NaN, Infinity), 0);
  assert.strictEqual(ctx.audioTagsEstimateBitrate(-100, 10), 0);

  // Truncated ID3v2.2 3-byte frame & huge frame size
  const bad22 = Uint8Array.from([0x49, 0x44, 0x33, 2, 0, 0, 0, 0, 0, 10, 0x54, 0x54, 0x32, 0x7f, 0xff, 0xff, 0, 65]);
  eqPlain(ctx.locID3(bad22), {});

  // ID3v2.4 with unsync flag + data-length-indicator bit (0x03) and truncated payload + odd UTF-16 bytes
  const bad24 = Uint8Array.from([
    0x49, 0x44, 0x33, 4, 0, 0x80, 0, 0, 0, 24,
    0x54, 0x49, 0x54, 0x32, 0, 0, 0, 7, 0, 0x03, 0, 0, 0, 3, 1, 0xff, 0xfe, 0x41,
  ]);
  const rBad24 = ctx.locID3(bad24);
  assert(rBad24 && typeof rBad24 === "object");

  // Truncated USLT frame (too short for lang + text)
  const badUslt = Uint8Array.from([0x49, 0x44, 0x33, 3, 0, 0, 0, 0, 0, 13, 0x55, 0x53, 0x4c, 0x54, 0, 0, 0, 3, 0, 0, 1, 0x65, 0x6e]);
  eqPlain(ctx.locID3(badUslt), {});

  // Bogus MP4 gnre/trkn & truncated ©lyr
  const badMp4 = Uint8Array.from([
    0, 0, 0, 56, ..."moov".split("").map(c => c.charCodeAt(0)),
    0, 0, 0, 48, ..."udta".split("").map(c => c.charCodeAt(0)),
    0, 0, 0, 40, ..."ilst".split("").map(c => c.charCodeAt(0)),
    0, 0, 0, 16, ..."gnre".split("").map(c => c.charCodeAt(0)), 0, 0, 0, 8, 0, 0, 0, 0,
    0, 0, 0, 16, 0xa9, 108, 121, 114, 0, 0, 0, 8, 0, 0, 0, 0,
  ]);
  eqPlain(await ctx.locMP4(mockFile(badMp4)), {});

  // Truncated RIFF fmt chunk
  const badFmtWav = Uint8Array.from([
    ..."RIFF".split("").map(c => c.charCodeAt(0)), 18, 0, 0, 0,
    ..."WAVE".split("").map(c => c.charCodeAt(0)),
    ..."fmt ".split("").map(c => c.charCodeAt(0)), 4, 0, 0, 0, 1, 0, 2, 0,
  ]);
  eqPlain(await ctx.locRIFF(mockFile(badFmtWav)), {});

  // Malformed MP3 sync bytes (reserved bitrate 0xf / reserved sample rate 3)
  assert.strictEqual(ctx.locMp3Header(new Uint8Array(0)), null);
  assert.strictEqual(ctx.locMp3Header(Uint8Array.from([0xff, 0xfb, 0xfc, 0x00])), null);

  console.log("OK audio-tags.js corrupt/adversarial binary suite");
}

// ---- 3. Adversarial .wsz / zip parser tests (skinUnzip) ----
function buildZip(entries, eocdCountOverride = null) {
  const pushU16 = (a, v) => a.push(v & 0xff, (v >> 8) & 0xff);
  const pushU32 = (a, v) => a.push(v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >>> 24) & 0xff);
  const local = [];
  const cds = [];
  for (const e of entries) {
    const nameBytes = Buffer.from(e.name, "utf8");
    const data = Buffer.from(e.data || "");
    const lo = local.length;
    pushU32(local, 0x04034b50);
    pushU16(local, 20);
    pushU16(local, e.flags || 0);
    pushU16(local, e.method || 0);
    pushU16(local, 0); pushU16(local, 0); pushU32(local, 0);
    pushU32(local, e.csize ?? data.length);
    pushU32(local, e.usize ?? data.length);
    pushU16(local, nameBytes.length);
    pushU16(local, 0);
    local.push(...nameBytes, ...data);

    pushU32(cds, 0x02014b50);
    pushU16(cds, 20); pushU16(cds, 20);
    pushU16(cds, e.flags || 0);
    pushU16(cds, e.method || 0);
    pushU16(cds, 0); pushU16(cds, 0); pushU32(cds, 0);
    pushU32(cds, e.csize ?? data.length);
    pushU32(cds, e.usize ?? data.length);
    pushU16(cds, nameBytes.length);
    pushU16(cds, 0); pushU16(cds, 0); pushU16(cds, 0); pushU16(cds, 0);
    pushU32(cds, 0);
    pushU32(cds, lo);
    cds.push(...nameBytes);
  }
  const cdOff = local.length;
  const eocd = [];
  pushU32(eocd, 0x06054b50);
  pushU16(eocd, 0); pushU16(eocd, 0);
  const cnt = eocdCountOverride ?? entries.length;
  pushU16(eocd, cnt); pushU16(eocd, cnt);
  pushU32(eocd, cds.length);
  pushU32(eocd, cdOff);
  pushU16(eocd, 0);
  const out = Uint8Array.from([...local, ...cds, ...eocd]);
  return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
}

async function runZipAdversarial() {
  const ctx = makeCtx();
  // Extract SKIN_FILES, SKIN_MAX, skinUnzip by running windows-ui slice of those pure definitions
  const wsrc = readJs("windows-ui.js");
  const start = wsrc.indexOf("const SKIN_FILES =");
  const end = wsrc.indexOf("async function skinBitmap");
  assert(start > 0 && end > start);
  vm.runInContext(wsrc.slice(start, end), ctx, { filename: "skinUnzip.js" });

  // Valid stored zip: allowlisted basename normalization + ignores traversal evil script + skips encrypted/oversized
  const buf = buildZip([
    { name: "MySkin/MAIN.BMP", data: "BM1234" },
    { name: "pledit.txt", data: "[Text]\nNormal=#00FF00\n" },
    { name: "../../evil.js", data: "alert(1)" },
    { name: "titlebar.bmp", data: "secret", flags: 1 },
    { name: "eqmain.bmp", data: "x", usize: 5000000 },
  ]);
  const files = await ctx.skinUnzip(buf);
  assert.strictEqual(Buffer.from(files["main.bmp"]).toString(), "BM1234");
  assert.ok(files["pledit.txt"]);
  assert.strictEqual(files["evil.js"], undefined);
  assert.strictEqual(files["titlebar.bmp"], undefined);
  assert.strictEqual(files["eqmain.bmp"], undefined);

  // Hostile zips must reject cleanly
  await assert.rejects(() => ctx.skinUnzip(buildZip([{ name: "main.bmp", data: "x" }], 0xffff)), /zip64/i);
  await assert.rejects(() => ctx.skinUnzip(Uint8Array.from(new Array(30).fill(0)).buffer), /not a zip/i);
  await assert.rejects(() => ctx.skinUnzip(new ArrayBuffer(10)), /too big or not a skin/i);
  console.log("OK .wsz skinUnzip adversarial suite");
}

async function runOicAdversarial() {
  const ctx = makeCtx();
  const ssrc = readJs("sing.js");
  const start = ssrc.indexOf("const OIC_HOSTS =");
  const end = ssrc.indexOf("/* a row ->");
  assert(start > 0 && end > start);
  vm.runInContext("const simName = v => String(v || ''); function singParse(){ return { notes:[{t:0,d:1,m:60,k:'n'}] }; }\n" + ssrc.slice(start, end), ctx, { filename: "oic.js" });

  const evilPayload = JSON.stringify([
    { url: "https://usdb.animux.de/?link=detail&id=42", title: "Valid\x07\x1bSong", artist: "Artist\nOne", kind: "ultrastar" },
    { url: "javascript:alert(1)", title: "XSS1", artist: "A", kind: "etterna" },
    { url: "data:text/html,<script>alert(1)</script>", title: "XSS2", artist: "A", kind: "etterna" },
    { url: "http://usdb.animux.de/?id=1", title: "InsecureHTTP", artist: "A", kind: "ultrastar" },
    { url: "https://user:pass@usdb.animux.de/?id=1", title: "Userinfo", artist: "A", kind: "ultrastar" },
    { url: "https://usdb.animux.de:8443/?id=1", title: "Port", artist: "A", kind: "ultrastar" },
    { url: "https://evil.usdb.animux.de/?id=1", title: "SubdomainSpoof", artist: "A", kind: "ultrastar" },
  ]);
  const res = ctx.oicRows(evilPayload);
  assert.strictEqual(res.rows.length, 1);
  assert.strictEqual(res.bad, 6);
  assert.strictEqual(res.rows[0].title, "Valid Song");
  assert.strictEqual(res.rows[0].artist, "Artist One");

  // Prototype-pollution attempt in JSON must never pollute Object.prototype
  const protoJson = '{"rows":[{"url":"https://etternaonline.com/pack/1","kind":"etterna","title":"Safe","__proto__":{"polluted":true}}]}';
  const r2 = ctx.oicRows(protoJson);
  assert.strictEqual(r2.rows.length, 1);
  assert.strictEqual(({}).polluted, undefined);
  assert.strictEqual(ctx.oicRows("{bad json"), null);
  console.log("OK OIC URL/XSS/prototype adversarial suite");
}

function makeBootContext(initialStore = {}, opts = {}) {
  const store = new Map(Object.entries(initialStore));
  const excl = new Set(Array.isArray(opts?.exclude) ? opts.exclude : []);
  const noop = () => {};
  const ctx2d = new Proxy({
    canvas: { width: 259, height: 50, clientWidth: 259, clientHeight: 50 },
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: () => ({ addColorStop: noop }),
    measureText: () => ({ width: 24 }),
    getImageData: () => ({ data: new Uint8ClampedArray(16) }),
  }, { get: (t, prop) => (prop in t ? t[prop] : noop) });
  const makeEl = () => {
    const classes = new Set();
    const el = {
      style: new Proxy({ setProperty: noop, removeProperty: noop, getPropertyValue: () => "" }, { get: (t, k) => (k in t ? t[k] : ""), set: () => true }),
      dataset: {},
      classList: {
        add: c => classes.add(c),
        remove: c => classes.delete(c),
        toggle: (c, f) => (f === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : f ? classes.add(c) : classes.delete(c)),
        contains: c => classes.has(c),
      },
      children: [{ style: {} }, { style: {} }, { style: {} }, { style: {} }],
      width: 259, height: 50, clientWidth: 259, clientHeight: 50, offsetWidth: 259, offsetHeight: 50, clientLeft: 0,
      textContent: "", innerHTML: "", value: "", title: "", hidden: false,
      addEventListener: noop, removeEventListener: noop, appendChild: noop, append: noop,
      prepend: noop, insertBefore: noop, replaceChildren: noop, after: noop, before: noop, remove: noop,
      setPointerCapture: noop, blur: noop, focus: noop, click: noop,
      setAttribute: noop, removeAttribute: noop, getAttribute: () => null, hasAttribute: () => false,
      contains: () => false, closest: () => null, parentElement: null,
      querySelector: () => makeEl(), querySelectorAll: () => [],
      getContext: () => ctx2d,
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 20, right: 100, bottom: 20 }),
      canPlayType: () => "probably",
    };
    el.parentElement = el;
    return el;
  };
  const els = new Map();
  const getEl = sel => {
    if (excl.has("milkdrop") && sel === "#viz") return null;
    if (!els.has(sel)) els.set(sel, makeEl());
    return els.get(sel);
  };
  const ctx = {
    Math, Number, String, Boolean, Array, Object, Set, Map, WeakMap, RegExp, Date, JSON, URL, URLSearchParams, Error,
    Uint8Array, Int32Array, Float32Array, Float64Array, Uint8ClampedArray, TextDecoder, TextEncoder, Blob, Intl, atob, btoa,
    isFinite, parseFloat, parseInt, decodeURIComponent, encodeURIComponent,
    AbortController: typeof AbortController !== "undefined" ? AbortController : class { abort() {} },
    localStorage: {
      getItem: k => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: k => store.delete(k),
    },
    location: { origin: "http://127.0.0.1:8600", pathname: "/", hash: "", href: "http://127.0.0.1:8600/", search: "" },
    history: { replaceState: noop },
    navigator: { mediaDevices: null, getGamepads: () => [] },
    performance: { now: () => 0 },
    crypto: { getRandomValues: a => a.fill(1), subtle: null },
    indexedDB: { open: () => ({}) },
    getComputedStyle: () => ({ fontFamily: "Arial", getPropertyValue: () => "" }),
    AudioContext: null, webkitAudioContext: null,
    innerWidth: 1400, innerHeight: 900, devicePixelRatio: 1, MIC_PAGE: false,
    $: getEl, $$: () => [], Image: class { constructor() { this.crossOrigin = ""; } },
    addEventListener: noop, removeEventListener: noop, requestAnimationFrame: () => 0, cancelAnimationFrame: noop,
    setInterval: () => 0, clearInterval: noop, setTimeout: () => 0, clearTimeout: noop,
    fetch: async () => ({ ok: false, status: 404, json: async () => ({}), text: async () => "" }),
    console: { log: noop, warn: noop, error: console.error },
    document: {
      body: makeEl(), head: makeEl(), documentElement: makeEl(), title: "", hidden: false, visibilityState: "visible",
      querySelector: getEl, querySelectorAll: () => [], createElement: () => makeEl(), createTextNode: s => String(s), createDocumentFragment: () => makeEl(),
      addEventListener: noop, removeEventListener: noop, fonts: null,
    },
  };
  ctx.window = ctx;
  ctx.self = ctx;
  if (excl.size) {
    ctx.DAYAMP_MODULES = new Set(["core", "eq", "discovery", "sing", "steps"].filter(m => !excl.has(m)));
  }
  vm.createContext(ctx);
  const loader = readJs("boot-loader.js");
  const mods = [...loader.matchAll(/"\/src\/js\/([^"]+)"/g)].map(m => m[1]);
  for (const name of ["sing-pitch.js", ...mods]) {
    vm.runInContext(readJs(name), ctx, { filename: name });
  }
  return ctx;
}

async function runCorruptedStorageAndBoundaryTests() {
  const ctx = makeBootContext({
    ra_tok: JSON.stringify("123"),
    ra_cid: JSON.stringify(999),
    ra_theme: JSON.stringify(["evil"]),
    ra_pfav: JSON.stringify(42),
    ra_pban: JSON.stringify({ bad: true }),
    ra_pflat: JSON.stringify("bad"),
    ra_pos2: JSON.stringify([1, 2]),
    ra_vis: JSON.stringify("oops"),
    ra_eggc: JSON.stringify("not-obj"),
    ra_vol: JSON.stringify("NaN"),
    ra_eq: JSON.stringify("bad"),
    ra_genres: JSON.stringify(123),
    ra_mbg: JSON.stringify("bad"),
    ra_noise: JSON.stringify([1]),
    ra_years2: JSON.stringify("bad"),
    ra_kopt: JSON.stringify(99),
    ra_pace2: JSON.stringify("bad"),
    ra_sngbest: JSON.stringify(7),
    ra_year: JSON.stringify("NaN"),
    ra_tera: JSON.stringify(42),
    ra_apace: JSON.stringify(99),
    ra_amode: JSON.stringify("toString"),
    ra_mgstage: JSON.stringify({}),
    ra_stpj: JSON.stringify("toString"),
    ra_stpstyle: JSON.stringify("constructor"),
    ra_stpmix: JSON.stringify(["toString", "stream"]),
    ra_stpoff: JSON.stringify(1e9),
    ra_stplv: JSON.stringify(true),
    ra_stpc: JSON.stringify("NaN"),
    ra_idleMs: JSON.stringify(-999),
    ra_tv_layout: JSON.stringify("__proto__"),
    ra_tv_lyr: JSON.stringify("constructor"),
    ra_mgframe: JSON.stringify("__proto__"),
    ra_mgvoff: JSON.stringify(9999),
    ra_mgchars: JSON.stringify([42, null, "Alpha", ...Array.from({ length: 30 }, (_, i) => "C" + i)]),
    ra_mgcast: JSON.stringify([{ id: "constructor", enabled: "yes", x: 9999, flip: 1, scale: 99, mode: "__proto__", pal: -5 }, "bad"]),
    ra_wear: JSON.stringify({ play: "evil", stop: -50 }),
  });

  ctx.applyTheme("toString");
  const snap = vm.runInContext(
    "({ tok, clientId, themeName, vol: S.volume, pfavSize: pfav.size, pbanSize: pban.size, tYear, tEra, aPace, aMode, mgName: mgb.name, mgFrame: mgb.frame, mgVoff: mgb.voff, mgChars: mgb.charList, mgCast: mgb.cast, "
    + "stpLv: stp.lv, spJudge: sp.judge, spC: sp.c, spOff: sp.off, spStyle: sp.style, spMix: JSON.parse(JSON.stringify(sp.mix)), idleMs, tvLayout, tvLyrOn })",
    ctx
  );
  assert.strictEqual(snap.tok, null);
  assert.strictEqual(snap.clientId, "");
  assert.strictEqual(snap.themeName, "steel");
  assert.strictEqual(snap.vol, 70);
  assert.strictEqual(snap.pfavSize, 0);
  assert.strictEqual(snap.pbanSize, 0);
  assert.strictEqual(snap.tYear, 1997);
  assert.strictEqual(snap.tEra, "ALL");
  assert.strictEqual(snap.aPace, "20s");
  assert.strictEqual(snap.aMode, "sound");
  assert.strictEqual(snap.mgName, "");
  assert.strictEqual(snap.mgFrame, "center");
  assert.strictEqual(snap.mgVoff, 35);
  assert.strictEqual(snap.mgChars.length, 24);
  assert.strictEqual(snap.mgCast[0].id, "demo:synth_striker");
  assert.strictEqual(snap.mgCast[0].x, 180);
  assert.strictEqual(snap.mgCast[0].scale, 2.5);
  assert.strictEqual(snap.mgCast[0].mode, "auto");
  assert.strictEqual(snap.mgCast[0].pal, 0);
  assert.strictEqual(snap.mgCast[1].id, "demo:beat_breaker");
  assert.strictEqual(snap.stpLv, 5);
  assert.strictEqual(snap.spJudge, 4);
  assert.strictEqual(snap.spC, 450);
  assert.ok(Math.abs(snap.spOff) <= 0.3);
  assert.strictEqual(snap.spStyle, "auto");
  assert.deepStrictEqual(snap.spMix, ["stream"]);
  assert.strictEqual(snap.idleMs, 0);
  assert.strictEqual(snap.tvLayout, "cinema");
  assert.strictEqual(snap.tvLyrOn, true);

  // Override ra_theme = "constructor" cleanly falls back to "steel" on fresh boot too
  const ctxProtoTheme = makeBootContext({ ra_theme: JSON.stringify("constructor") });
  assert.strictEqual(vm.runInContext("themeName", ctxProtoTheme), "steel");

  // Prototype host/diff bypasses, corrupted patina wear, and local .lrc single-offset handling
  assert.strictEqual(ctx.oicUrl("https://constructor/chart"), null);
  assert.strictEqual(ctx.oicUrl("https://toString/chart"), null);
  const protoScore = ctx.singScore(
    ctx.singParse("#BPM:120\n: 0 4 0 a\nE\n"),
    [{ t: 0.1, hz: 261.63 }],
    { diff: "constructor" }
  );
  assert(Number.isFinite(protoScore.score) && protoScore.score >= 0);

  let setWearProp = null;
  const origQsa = ctx.document.querySelectorAll;
  ctx.document.querySelectorAll = sel => (sel === ".tr" ? [{ id: "play", style: { setProperty: (_k, v) => { setWearProp = v; } } }] : []);
  ctx.paintWear();
  ctx.document.querySelectorAll = origQsa;
  assert.strictEqual(setWearProp, "0.000");

  vm.runInContext(`
    vis.lyr = true;
    lyrFor = "";
    loc.q = [{ uri: "local:abc", file: { name: "song.mp3", webkitRelativePath: "song.mp3" } }];
    loc.lrc.set("/song", { text: async () => "[offset:500]\\n[00:10.50]Line\\n" });
  `, ctx);
  await ctx.locLyrics({ uri: "local:abc" });
  assert.strictEqual(vm.runInContext("lyr.lines[0].t", ctx), 10000);

  // apiSend blocks off-origin, protocol-relative, and /v1/ path-traversal URLs before touching token/network
  vm.runInContext('tok = { access_token: "dummy", expires_at: Date.now() + 3600000 };', ctx);
  await assert.rejects(() => ctx.apiSend("https://evil.example/steal"), /Blocked a request to an unexpected address/);
  await assert.rejects(() => ctx.apiSend("//evil.example/steal"), /Blocked a request to an unexpected address/);
  await assert.rejects(() => ctx.apiSend("/../oauth/token"), /Blocked a request to an unexpected address/);
  await assert.rejects(() => ctx.apiSend("https://api.spotify.com/v1/../oauth/token"), /Blocked a request to an unexpected address/);

  // mkTrack strips null artists and unsafe javascript: artwork URLs
  const tr = ctx.mkTrack({
    name: "SafeSong",
    uri: "spotify:track:1234567890123456789012",
    artists: [null, { name: "Real Artist" }, {}],
    album: {
      name: "Album",
      images: [
        { url: "javascript:alert(1)", height: 640 },
        { url: "https://i.scdn.co/ok.jpg", height: 300 },
      ],
    },
  });
  assert.strictEqual(tr.artists, "Real Artist");
  assert.strictEqual(tr.artBig, "https://i.scdn.co/ok.jpg");
  assert.strictEqual(ctx.mkTrack("not-an-object"), null);

  // loClean strips LO_NEVER secrets and prototype-pollution keys
  const maliciousLoadout = JSON.parse(
    '{"ra_theme":"amber","ra_tok":{"access_token":"secret-tok"},"ra_cid":"secret-cid","ra_found":{"SRCH:2600":1},"evil":123,"__proto__":{"polluted":true}}'
  );
  const cleaned = ctx.loClean(maliciousLoadout);
  assert.strictEqual(cleaned.kept, 1);
  assert.strictEqual(cleaned.v.ra_theme, "amber");
  assert.strictEqual(cleaned.v.ra_tok, undefined);
  assert.strictEqual(cleaned.v.ra_cid, undefined);
  assert.strictEqual(cleaned.v.ra_found, undefined);
  assert.strictEqual(cleaned.v.evil, undefined);
  assert.strictEqual(({}).polluted, undefined);

  // Malformed binary MIDI & VirtualPiano sheet fuzzing
  assert.throws(() => ctx.midiParse(new Uint8Array(0)), /MIDI/);
  assert.throws(() => ctx.midiParse(Uint8Array.from([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0x80, 0x01])), /SMPTE/);
  assert.throws(() => ctx.midiParse(Uint8Array.from([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0, 0])), /SMPTE/);
  assert.throws(() => ctx.midiParse(new Uint8Array(2 * 1024 * 1024 + 8)), /2 MB/);
  // Truncated MTrk & runaway VLQ must terminate cleanly without hanging
  const truncMidi = Uint8Array.from([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 1, 0xe0, 0x4d, 0x54, 0x72, 0x6b, 0, 0, 0, 40, 0xff, 0xff, 0xff, 0xff, 0x90, 60, 100]);
  const parsedTrunc = ctx.midiParse(truncMidi);
  assert(Array.isArray(parsedTrunc.notes));

  // Unclosed brackets & massive garbage sheet input must stay bounded
  const garbageSheet = "[" + "qwerasdf".repeat(30000);
  const parsedGarbage = ctx.vpParseSheet(garbageSheet);
  assert(parsedGarbage.events.length <= 4000);

  // Weird Machines safe Bytebeat, Quine AST, Brainfuck & ROP Gadget Synth adversarial checks (zero eval, bounded execution)
  for (const badExpr of ["constructor", "window", "eval(1)", "process.exit()", "t.toString", "1+2;alert(1)", "x".repeat(600), "(".repeat(40) + "t" + ")".repeat(40)]) {
    assert.throws(() => ctx.wmBytebeatCompile(badExpr), /.+/, `expected rejection for ${badExpr}`);
  }
  assert.strictEqual(ctx.wmBytebeatEval("t / 0 + (t % 0)", 99), 0);
  const infLoop = ctx.wmBfRun("+[]", [], 250);
  assert.strictEqual(infLoop.ok, true);
  assert.strictEqual(infLoop.halted, true);
  assert.strictEqual(infLoop.steps, 250);

  for (const badQuine of [
    'const a=["alert(1)",""];eval(a)',
    'const a=["x","y"];a[0]+JSON.stringify(a)+a[1];alert(1)',
    'const a={"__proto__":{"evil":1}};a[0]+JSON.stringify(a)+a[1]',
    "x".repeat(2500),
    ""
  ]) {
    const qr = ctx.wmQuineEval(badQuine);
    assert.strictEqual(qr.ok, false, `expected Quine AST rejection for ${badQuine.slice(0, 40)}`);
    assert.strictEqual(qr.match, false);
  }

  for (const badRip of ["0xdeadbeef", "0x0", "constructor", "__proto__", "toString"]) {
    const rr = ctx.wmRopRun(badRip, 64);
    assert.strictEqual(rr.ok, false);
    assert(rr.fault.includes("SIGSEGV"), `expected SIGSEGV for ${badRip}, got ${rr.fault}`);
  }
  for (const underflow of ["0x401000", "0x401008", "0x401010", "POP_FREQ"]) {
    const rr = ctx.wmRopRun(underflow, 64);
    assert.strictEqual(rr.ok, false);
    assert(rr.fault.includes("STACK_UNDERFLOW"), `expected STACK_UNDERFLOW for ${underflow}, got ${rr.fault}`);
  }
  assert.strictEqual(ctx.wmRopRun("0x401020 ".repeat(500), 64).ok, false);
  const clampedRop = ctx.wmRopRun("0x401000 9999999 0x401008 -500 0x401018 0x401030", 64);
  assert.strictEqual(clampedRop.ok, true);
  assert.strictEqual(clampedRop.tones[0].freqs[0], 4000);
  assert.strictEqual(clampedRop.tones[0].dur, 30);

  const bigMidi = ctx.wmBytesToMidi(new Uint8Array(1000), "Overflow");
  assert(ctx.midiParse(bigMidi).notes.length <= 256);
  const bigWav = ctx.wmMakeWav(new Uint8Array(22050 * 12), 22050);
  assert.strictEqual(bigWav.length, 44 + 22050 * 8);

  // Pass 39: CA bounds, empty/invalid inputs, and terminal fault locks on steppers
  assert.strictEqual(ctx.wmCaStep(null, 110).length, 0);
  const caClamped = ctx.wmCaRun(-99, 9999, 9999, "__proto__");
  assert.strictEqual(caClamped.rule, 0);
  assert.strictEqual(caClamped.width, 64);
  assert.strictEqual(caClamped.gens, 64);
  const bfBadSt = ctx.wmBfInit("[++", []);
  assert.strictEqual(bfBadSt.ok, false);
  assert.strictEqual(ctx.wmBfStep(bfBadSt, 5).ok, false);
  const ropFaultSt = ctx.wmRopInit("0x401020 0xDEADBEEF 0x401030");
  ctx.wmRopStep(ropFaultSt);
  const lockedFault = ctx.wmRopStep(ropFaultSt);
  assert.strictEqual(lockedFault.ok, false);
  assert.strictEqual(lockedFault.done, true);
  assert(lockedFault.fault.includes("SIGSEGV"));

  // Pass 38: Fuzz & bounds hardening for simParse, singParse, singScore 4P/Drive/filter, searchDial, routeTo & phreak
  assert.throws(() => ctx.simParse("#TITLE:X;"));
  assert.throws(() => ctx.simParse("#NOTES:dance-single::Easy:1::\n0000\n0000;"));
  assert.throws(() => ctx.simParse("X".repeat(3 * 1024 * 1024)));
  assert.strictEqual(ctx.singParse("#BPM:0\n: 0 4 0 a\nE"), null);
  assert.strictEqual(ctx.singParse("#BPM:120\n: 0 99999 0 a\nE"), null);
  assert.strictEqual(ctx.singParse("#BPM:120\n: 0 4 999 a\nE"), null);
  const fuzzedSing = ctx.singScore(
    ctx.singParse("#BPM:120\n: 0 4 0 a\n-\n* 4 4 4 b\nE"),
    [{ t: -1, hz: -50 }, { t: 0.1, hz: NaN }, { t: 0.6, hz: Infinity }, { t: 1.1, hz: 261.63 }],
    { diff: "__proto__", lineFilter: L => L > 0 }
  );
  assert(Number.isFinite(fuzzedSing.score) && Number.isFinite(fuzzedSing.stagePoints) && fuzzedSing.stars >= 0);
  for (const weirdQ of ["", "__proto__", "constructor", "toString", "1-800-INVALID-99999"]) {
    const sd = ctx.searchDial(weirdQ);
    assert.strictEqual(typeof sd, "string");
    assert.strictEqual(ctx.phreak(weirdQ), false);
    ctx.routeTo(weirdQ);
  }
  assert.strictEqual(ctx.searchDial("+1 (999) 000-0000"), "19990000000");
  assert.strictEqual(ctx.phreak("+1 (999) 000-0000"), true);
  assert.strictEqual(ctx.phreak("BLACKBOX"), true);
  assert.strictEqual(ctx.phreak("phreakarchive"), true);
  assert.strictEqual(ctx.routeTo("constructor"), "");
  const cats38 = vm.runInContext("({ PHREAK_TONES, PHREAK_TIMELINE, PHREAK_HIERARCHY, PHREAK_BOX_GUIDE })", ctx);
  assert(cats38.PHREAK_TONES.every(t => typeof t.name === "string" && typeof t.play === "function"));
  assert(cats38.PHREAK_TIMELINE.every(m => typeof m.year === "string" && typeof m.run === "function"));

  // Pass 55: Songless real-audio pools, normalization & URL/XSS boundary checks
  for (const badUrl of [
    "javascript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "http://plain.http/cover.jpg",
    "https://evil.com/space in url.jpg",
    "",
    null,
    12345,
    "https://" + "a".repeat(2500),
  ]) {
    assert.strictEqual(ctx.songlessSafeArtUrl(badUrl), "", `must reject unsafe art URL: ${String(badUrl).slice(0, 40)}`);
  }
  assert.strictEqual(ctx.songlessDefaultMode({ hasSpotify: false, hasLocal: false, savedMode: "__proto__", requestedMode: "constructor" }), "synth");
  assert.strictEqual(ctx.songlessDefaultMode({ hasSpotify: true, hasLocal: false, savedMode: "toString", requestedMode: "__proto__" }), "playlist");
  assert.strictEqual(ctx.songlessNormalize(null), "");
  assert.strictEqual(ctx.songlessNormalize("<img src=x onerror=alert(1)> - 2022 Remaster"), "img src x onerror alert");
  assert.strictEqual(ctx.songlessNormalize("Blue Monday - 2022 Remaster"), "blue monday");
  assert.strictEqual(ctx.songlessMatch("__proto__", { title: "Jump", artist: "Van Halen" }), false);
  assert.strictEqual(ctx.songlessMatch("toString", { title: "Jump", artist: "Van Halen" }), false);
  assert.strictEqual(ctx.songlessNormalizeSpotifyTrack({ uri: "spotify:playlist:123456789012345", name: "NotTrack" }, "X"), null);
  assert.strictEqual(ctx.songlessNormalizeSpotifyTrack({ uri: "spotify:track:1111111111111111111111", name: "Unplayable", is_playable: false }, "X"), null);
  const safeSp = ctx.songlessNormalizeSpotifyTrack({
    uri: "spotify:track:1111111111111111111111",
    name: "<script>alert(1)</script>",
    artists: [{ name: "<b>Bad</b>" }],
    album: { name: "Alb", images: [{ url: "javascript:alert(1)" }] },
  }, "Test");
  assert(safeSp && safeSp.art === "" && safeSp.title === "<script>alert(1)</script>");
  assert.strictEqual(ctx.songlessNormalizeLocalTrack(null, 0), null);

  // Pass 57: TV Mode layout/lyrics bounds & XSS-safe textContent assignment
  ctx.tvSetLayout("constructor", true);
  assert.strictEqual(vm.runInContext("tvLayout", ctx), "cinema");
  assert.strictEqual(ctx.loClean({ ra_tv_layout: "toString", ra_tv_lyr: 123 }).kept, 0);
  vm.runInContext(`
    idle = true;
    tvLyrOn = true;
    S.track = { uri: "spotify:track:xsstv", name: "<img src=x onerror=alert(1)>", artists: "<script>bad()</script>", album: "<b>Alb</b>" };
    lyrFor = "spotify:track:xsstv";
    lyr = { synced: true, lines: [{ t: 0, text: "<svg onload=alert(1)>" }] };
    lyrIdx = 0;
  `, ctx);
  ctx.idlePaint();
  assert.strictEqual(ctx.$("#idttl").textContent, "<img src=x onerror=alert(1)>");
  assert.strictEqual(ctx.$("#idsub").textContent, "<script>bad()</script>");
  assert.strictEqual(ctx.$("#idalbum").textContent, "<b>Alb</b>");
  assert.strictEqual(ctx.$("#idl_cur").textContent, "<svg onload=alert(1)>");
  assert.strictEqual(ctx.$("#idttl").innerHTML, "");
  assert.strictEqual(ctx.$("#idl_cur").innerHTML, "");
  vm.runInContext("idle = false; S.track = null; lyr = null; lyrFor = null; lyrIdx = -1;", ctx);

  // Pass 58: hostile M.U.G.E.N. zoffset/tile bounds + persisted ra_mgframe/ra_mgvoff roundtrip & NaN handling
  const ctxBool = makeBootContext({ ra_mgframe: JSON.stringify(true), ra_mgvoff: JSON.stringify(true) });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(vm.runInContext("({ f: mgb.frame, v: mgb.voff })", ctxBool))), { f: "center", v: 0 });
  for (const [rawF, rawV, expF, expV] of [
    ["fit", -20, "fit", -20],
    ["ground", 12, "ground", 12],
    ["center", -9999, "center", -35],
    ["center", "null", "center", 0],
    ["center", "abc", "center", 0],
    ["center", null, "center", 0],
    ["center", 1e309, "center", 0],
  ]) {
    const cBoot = makeBootContext({ ra_mgframe: JSON.stringify(rawF), ra_mgvoff: JSON.stringify(rawV) });
    assert.deepStrictEqual(JSON.parse(JSON.stringify(vm.runInContext("({ f: mgb.frame, v: mgb.voff })", cBoot))), { f: expF, v: expV });
  }
  let evilDraws = 0;
  const mSrc = fs.readFileSync(path.join(ROOT, "vendor", "stepgen-mugen.js"), "utf8");
  const mCtx = {
    Math, Number, String, Boolean, Array, Object, Set, Map, WeakMap, RegExp, Date, JSON, URL, Error, Promise,
    Uint8Array, DataView, TextDecoder, TextEncoder, Blob,
    Response: typeof Response !== "undefined" ? Response : undefined,
    isFinite, parseFloat, parseInt, decodeURIComponent, encodeURIComponent, setTimeout, clearTimeout,
    innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1,
    performance: { now: () => 1000 },
    ImageData: class { constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); } },
    matchMedia: () => ({ matches: false }),
    document: {
      body: { classList: { contains: () => false, toggle: () => {} } },
      documentElement: { classList: { toggle: () => {} } },
      head: { appendChild: () => {} },
      getElementById: () => null,
      createElement: () => ({ width: 320, height: 240, getContext: () => new Proxy({}, { get: (_t, prop) => prop === "drawImage" ? () => { evilDraws++; } : () => ({}) }) }),
    },
  };
  mCtx.window = mCtx; mCtx.self = mCtx;
  vm.createContext(mCtx);
  vm.runInContext(mSrc, mCtx, { filename: "stepgen-mugen.js" });
  const badDef = "[Info]\nname=\"<img src=x onerror=1>\"\n[StageInfo]\nzoffset=100000\nlocalcoord=320,240\n[BGdef]\nspr=e.sff\n[BG 0]\ntype=normal\nspriteno=0,0\nstart=0,0\ntile=1,1\n";
  const pal = new Uint8Array(1024); pal[4] = 255;
  const sffE = ctx.mugenBuildSffV2(pal, [{ g: 0, n: 0, w: 1, h: 1, ax: 0, ay: 0, pixels: new Uint8Array(1).fill(1) }]);
  mCtx.DayMugen.FILES.set("s/e.def", new Blob([badDef], { type: "text/plain" }));
  mCtx.DayMugen.FILES.set("s/e.sff", new Blob([sffE], { type: "application/octet-stream" }));
  mCtx.DayMugen.MG.list = [{ id: "s", folder: "s", def: "e.def", name: "<img src=x onerror=1>" }];
  mCtx.DayMugen.MG.listed = true; mCtx.DayMugen.MG.pick = "s";
  const stEvil = await mCtx.DayMugen.load("s");
  assert(stEvil && stEvil.ok);
  const vEvil = mCtx.DayMugen.view(1920, 1080);
  const gEvil = mCtx.DayMugen.ground(1920, 1080);
  assert(Number.isFinite(vEvil.s) && vEvil.s > 0 && vEvil.s <= 12);
  assert(Math.abs(vEvil.artScreenMidY - 540) <= 1.0, `hostile zoffset centered mid=${vEvil.artScreenMidY}`);
  assert(Number.isFinite(gEvil.floorY) && Number.isFinite(gEvil.centerX));
  evilDraws = 0;
  const evilCv = mCtx.document.createElement("canvas");
  evilCv.width = 3840; evilCv.height = 2160;
  mCtx.DayMugen.setFrame("center");
  assert.strictEqual(mCtx.DayMugen.paint(evilCv.getContext("2d"), 3840, 2160, 1100), true);
  assert(evilDraws > 0 && evilDraws <= 20000, `tile=1,1 1x1 4K paint bounded draws=${evilDraws}`);
  mCtx.DayMugen.setFrame("ground");
  const vEvilGround = mCtx.DayMugen.view(1920, 1080);
  const gEvilGround = mCtx.DayMugen.ground(1920, 1080);
  assert(Number.isFinite(vEvilGround.s) && vEvilGround.s > 0 && vEvilGround.s <= 12);
  assert(vEvilGround.artScreenMidY >= 0 && vEvilGround.artScreenMidY <= 1080, `hostile zoffset ground mid=${vEvilGround.artScreenMidY}`);
  assert(Number.isFinite(gEvilGround.floorY) && Number.isFinite(gEvilGround.centerX));
  mCtx.DayMugen.free();

  // Pass 59: Adversarial MIDI Library (validation, quotas, atomic rollback, prototype/XSS isolation) & BPM clamp bounds
  {
    const kv59 = new Map();
    const origKv59 = ctx.kvDb;
    const origQS59 = ctx.document.querySelector;
    const origCE59 = ctx.document.createElement;
    let failIndexPut59 = false;
    ctx.kvDb = async (op, key, val) => {
      if (op === "get") return kv59.get(key) ?? null;
      if (op === "put") {
        if (key === "midilib:index" && failIndexPut59) return false;
        kv59.set(key, val);
        return true;
      }
      if (op === "del") { kv59.delete(key); return true; }
      return null;
    };
    const mkNode59 = tag => {
      const attrs = new Map();
      const classes = new Set();
      const node = {
        tagName: String(tag || "DIV").toUpperCase(),
        children: [],
        textContent: "",
        innerHTML: "",
        value: "",
        hidden: false,
        dataset: {},
        classList: { add: c => classes.add(c), remove: c => classes.delete(c), toggle: (c, f) => (f ? classes.add(c) : classes.delete(c)), contains: c => classes.has(c) },
        setAttribute: (k, v) => attrs.set(k, String(v)),
        append: (...xs) => { for (const x of xs) if (x && typeof x === "object") node.children.push(x); },
        appendChild: x => { if (x && typeof x === "object") node.children.push(x); return x; },
      };
      return node;
    };
    const allChildren59 = (root, out = []) => {
      for (const ch of root.children || []) { out.push(ch); allChildren59(ch, out); }
      return out;
    };
    const goodSmf = ctx.midiBuildSmf({ bpm: 120, title: "Valid", notes: [{ m: 60, beat: 0, dur: 1, v: 0.8 }] });
    const emptySmf = ctx.midiBuildSmf({ bpm: 120, title: "Zero", notes: [] });
    try {
      await assert.rejects(() => ctx.midiLibSave(goodSmf, { filename: "song.mp3" }), /Only \.mid/);
      await assert.rejects(() => ctx.midiLibSave(new Uint8Array(2 * 1024 * 1024 + 5), { filename: "huge.mid" }), /2 MB/);
      await assert.rejects(() => ctx.midiLibSave(new Uint8Array(8), { filename: "tiny.mid" }), /valid MIDI/);
      await assert.rejects(() => ctx.midiLibSave(new Uint8Array(64).fill(0x41), { filename: "bad.mid" }));
      await assert.rejects(() => ctx.midiLibSave(emptySmf, { filename: "empty.mid" }), /no playable notes/);

      // Rollback blob if midilib:index put fails
      failIndexPut59 = true;
      await assert.rejects(() => ctx.midiLibSave(goodSmf, { filename: "rb.mid" }), /index/);
      failIndexPut59 = false;
      assert.strictEqual([...kv59.keys()].filter(k => k.startsWith("midilib:item:")).length, 0, "failed index write must roll back orphan blob");

      // >64 item cap and >24 MB byte cap
      const idx64 = Array.from({ length: 64 }, (_, i) => ({ id: `ml_item_${i}`, name: `t${i}.mid`, title: `t${i}`, bpm: 120, notes: 1, dur: 1, bytes: 100, addedAt: i }));
      kv59.set("midilib:index", idx64);
      await assert.rejects(() => ctx.midiLibSave(goodSmf, { filename: "overflow65.mid" }), /64 files/);

      const idxQuota = Array.from({ length: 12 }, (_, i) => ({ id: `ml_big_${i}`, name: `big${i}.mid`, title: `big${i}`, bpm: 120, notes: 1, dur: 1, bytes: 2 * 1024 * 1024, addedAt: i }));
      kv59.set("midilib:index", idxQuota);
      await assert.rejects(() => ctx.midiLibSave(goodSmf, { filename: "overquota.mid" }), /24 MB/);
      kv59.clear();

      // Sanitize corrupt/prototype-polluting index entries
      const protoPayload = JSON.parse('[{"id":"../evil","bytes":100},{"id":"ml_bad_sz","bytes":999999999},"str",null,{"id":"ml_ok_1","name":"\\u0007Bad\\nName.mid","bytes":128,"bpm":999,"__proto__":{"polluted":true}}]');
      const sanitized = ctx.midiLibSanitizeIndex(protoPayload);
      assert.strictEqual(sanitized.length, 1);
      assert.strictEqual(sanitized[0].id, "ml_ok_1");
      assert.strictEqual(sanitized[0].bpm, 300);
      assert.strictEqual(({}).polluted, undefined);

      // Deduplicate identical MIDI bytes by name+content, allow distinct content with same length, and permit explicit allowDuplicate
      const altSameLenSmf = ctx.midiBuildSmf({ bpm: 120, title: "Valid", notes: [{ m: 64, beat: 0, dur: 1, v: 0.8 }] });
      assert.strictEqual(altSameLenSmf.byteLength, goodSmf.byteLength);
      const dup1 = await ctx.midiLibSave(goodSmf, { filename: "same.mid", name: "same.mid" });
      const dup2 = await ctx.midiLibSave(goodSmf, { filename: "same.mid", name: "same.mid" });
      const sameLenDiff = await ctx.midiLibSave(altSameLenSmf, { filename: "same.mid", name: "same.mid" });
      const forcedDup = await ctx.midiLibSave(goodSmf, { filename: "same.mid", name: "same.mid", allowDuplicate: true });
      assert.strictEqual(dup1.deduplicated, false);
      assert.strictEqual(dup2.deduplicated, true);
      assert.strictEqual(dup2.entry.id, dup1.entry.id);
      assert.strictEqual(sameLenDiff.deduplicated, false);
      assert.strictEqual(forcedDup.deduplicated, false);
      assert.strictEqual((await ctx.midiLibList()).length, 3);
      kv59.clear();

      const mkAdvBatchFile = (name, u8, omitSize = false) => {
        const f = { name, async arrayBuffer() { return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength); } };
        if (!omitSize) f.size = u8.byteLength;
        return f;
      };
      const advAllowDup = await ctx.midiLibSaveBatch([
        mkAdvBatchFile("advdup.mid", goodSmf),
        mkAdvBatchFile("advdup.mid", goodSmf),
      ], { skipDupes: false });
      assert.strictEqual(advAllowDup.saved.length, 2);
      assert.strictEqual(advAllowDup.skipped.length, 0);
      assert.notStrictEqual(advAllowDup.saved[0].entry.id, advAllowDup.saved[1].entry.id);
      assert.strictEqual((await ctx.midiLibList()).length, 2);
      const advSkipNoSize = await ctx.midiLibSaveBatch([
        mkAdvBatchFile("advdup.mid", goodSmf, true),
      ]);
      assert.strictEqual(advSkipNoSize.saved.length, 0);
      assert.strictEqual(advSkipNoSize.skipped.length, 1);
      assert.strictEqual((await ctx.midiLibList()).length, 2);
      kv59.clear();

      // Hostile XSS filename renders via textContent only + blank rename rejected
      const hostName = "<img src=x onerror=alert(1)>.mid";
      const savedXss = await ctx.midiLibSave(goodSmf, { filename: hostName, name: hostName });
      await assert.rejects(() => ctx.midiLibRename(savedXss.entry.id, "  \x00\x07\n  "), /empty/);
      const libList59 = mkNode59("div");
      const libMsg59 = mkNode59("div");
      const libQuota59 = mkNode59("span");
      ctx.document.createElement = mkNode59;
      ctx.document.querySelector = sel => (sel === "#vp_lib_list" ? libList59 : sel === "#vp_lib_msg" ? libMsg59 : sel === "#vp_lib_quota" ? libQuota59 : origQS59(sel));
      await ctx.vpRenderMidiLibrary();
      const renderedNodes = allChildren59(libList59);
      assert.strictEqual(renderedNodes.some(n => n.tagName === "IMG" || n.tagName === "SCRIPT"), false, "no HTML injection allowed in library drawer");
      const xssBtn = renderedNodes.find(n => n.className === "vp_lib_name");
      assert(xssBtn && xssBtn.textContent === "<img src=x onerror=alert(1)>.mid" && xssBtn.innerHTML === "");

      // Numeric BPM clamping on NaN / Infinity / negative / extreme overflow
      const vpRef = vm.runInContext("({ vpSt, midiPl })", ctx);
      vpRef.vpSt.origBpm = 120;
      for (const [bad, exp] of [[NaN, 120], [Infinity, 120], [-50, 20], [99999, 300], ["abc", 120]]) {
        assert.strictEqual(ctx.vpSetBpm(bad), exp);
        assert(Number.isFinite(vpRef.vpSt.tempo) && vpRef.vpSt.tempo > 0);
        assert(Number.isFinite(vpRef.midiPl.tempo) && vpRef.midiPl.tempo > 0);
      }
      ctx.vpResetBpm();
    } finally {
      ctx.kvDb = origKv59;
      ctx.document.querySelector = origQS59;
      ctx.document.createElement = origCE59;
    }
  }

  // Pass 60: Adversarial menu/breadcrumb XSS isolation, NaN/missing coordinates, disabled/hidden/offscreen KeyTip skipping & 80-control chord stress
  {
    const origQS60 = ctx.document.querySelector;
    const origCE60 = ctx.document.createElement;
    const origCS60 = ctx.getComputedStyle;
    const origMouse60 = ctx.MouseEvent;
    const makeAdvEl60 = (tag = "DIV", opts = {}) => {
      const classes = new Set((opts.cls || "").split(/\s+/).filter(Boolean));
      const attrs = new Map();
      let rect = opts.rect || { left: 10, top: 10, width: 100, height: 22, right: 110, bottom: 32 };
      const el = {
        tagName: String(tag).toUpperCase(),
        id: opts.id || "",
        type: opts.type || "",
        disabled: !!opts.disabled,
        hidden: !!opts.hidden,
        isConnected: opts.isConnected !== false,
        textContent: opts.textContent || "",
        innerHTML: "",
        offsetWidth: 260,
        offsetHeight: 280,
        dataset: {},
        style: { display: "", left: "", top: "", visibility: "", pointerEvents: "", setProperty() {}, removeProperty() {}, getPropertyValue: () => "" },
        children: [],
        parentElement: null,
        classList: {
          add: (...cs) => cs.forEach(c => classes.add(c)),
          remove: (...cs) => cs.forEach(c => classes.delete(c)),
          toggle: (c, f) => (f === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : f ? classes.add(c) : classes.delete(c)),
          contains: c => classes.has(c),
        },
        get className() { return [...classes].join(" "); },
        set className(v) { classes.clear(); for (const c of String(v || "").trim().split(/\s+/)) if (c) classes.add(c); },
        setAttribute: (k, v) => attrs.set(k, String(v)),
        getAttribute: k => (attrs.has(k) ? attrs.get(k) : null),
        hasAttribute: k => attrs.has(k),
        getBoundingClientRect: () => rect,
        append: (...xs) => { for (const x of xs) if (x && typeof x === "object") { x.parentElement = el; el.children.push(x); } },
        appendChild: x => { if (x && typeof x === "object") { x.parentElement = el; el.children.push(x); } return x; },
        closest: sel => (sel === "[hidden],[inert]" && (el.hidden || attrs.has("inert")) ? el : null),
        querySelectorAll: () => (el.id === "dlg60" ? el.children : []),
        scrollIntoView: () => {},
        click: () => el.onclick?.({ stopPropagation() {} }),
      };
      return el;
    };
    const menuAdv = makeAdvEl60("DIV", { id: "menu" });
    const tipsAdv = makeAdvEl60("DIV", { id: "tips" });
    const setupAdv = makeAdvEl60("DIV", { id: "setup" });
    const dlgAdv = makeAdvEl60("DIV", { id: "dlg60", cls: "dlg" });
    const collect60 = (n, out = []) => { for (const c of n.children || []) { out.push(c); collect60(c, out); } return out; };
    ctx.document.createElement = t => makeAdvEl60(t);
    ctx.document.querySelector = sel => (sel === "#menu" ? menuAdv : sel === "#tips" ? tipsAdv : sel === "#setup" ? setupAdv : sel === "#setup .dlg" ? dlgAdv : origQS60(sel));
    ctx.getComputedStyle = () => ({ display: "block", visibility: "visible", pointerEvents: "auto", getPropertyValue: () => "" });
    try {
      const evilSub = "<img src=x onerror=window.__xss60=1>";
      ctx.showMenu({ clientX: NaN, clientY: Infinity, stopPropagation() {} }, [
        { hd: "<script>evil</script>" },
        { sub: evilSub, items: [{ label: "<b>Child</b>", fn: () => {} }] },
      ]);
      assert(!String(menuAdv.style.left).includes("NaN") && !String(menuAdv.style.top).includes("NaN"), "NaN/Infinity coordinates must clamp to finite px");
      const subRow = menuAdv.children.find(c => c.dataset?.sub === "1");
      assert(subRow);
      subRow.click();
      const allMenuNodes = collect60(menuAdv);
      assert.strictEqual(ctx.window.__xss60, undefined);
      assert.strictEqual(allMenuNodes.some(n => n.tagName === "IMG" || n.tagName === "SCRIPT" || n.tagName === "B" && n.innerHTML !== ""), false);
      const mbread = menuAdv.children.find(c => c.className === "mbread");
      assert(mbread && mbread.children.some(c => c.className === "mb_cur" && c.textContent === evilSub && c.innerHTML === ""));
      ctx.menuClose();

      // Disabled / aria-disabled / offscreen / detached / 80-button chord cap stress
      setupAdv.classList.add("show");
      const badDis = makeAdvEl60("BUTTON", { id: "dis", disabled: true, textContent: "Disabled" });
      const badAria = makeAdvEl60("BUTTON", { id: "aria", textContent: "AriaDis" });
      badAria.setAttribute("aria-disabled", "true");
      const badOff = makeAdvEl60("BUTTON", { id: "off", textContent: "Offscreen", rect: { left: 9999, top: 9999, width: 50, height: 20, right: 10049, bottom: 10019 } });
      const badDet = makeAdvEl60("BUTTON", { id: "det", isConnected: false, textContent: "Detached" });
      const okBtns = Array.from({ length: 80 }, (_, i) => makeAdvEl60("BUTTON", { id: `ok_${i}`, textContent: `Action ${i}` }));
      dlgAdv.append(badDis, badAria, badOff, badDet, ...okBtns);
      const tipsLex = vm.runInContext("tips", ctx);
      tipsLex.on = true;
      tipsLex.prefix = "Q"; // stale prefix must reset automatically
      ctx.tipDraw();
      assert.strictEqual(tipsLex.prefix, "");
      assert.strictEqual(tipsLex.prefixes.has("Y") && tipsLex.prefixes.has("Z"), true, "80 controls must use both Y and Z chord prefixes cleanly");
      for (const bad of [badDis, badAria, badOff, badDet]) {
        assert.strictEqual([...tipsLex.map.values()].some(it => it.el === bad), false, `ineligible element ${bad.id} must be excluded`);
      }
      ctx.tipKey("UNKNOWN_CHORD");
      assert.strictEqual(tipsLex.on, true, "unknown key keeps tips open safely");
      ctx.tipClose();
      setupAdv.classList.remove("show");
    } finally {
      ctx.menuClose();
      ctx.tipClose();
      setupAdv.classList.remove("show");
      ctx.document.querySelector = origQS60;
      ctx.document.createElement = origCE60;
      ctx.getComputedStyle = origCS60;
      ctx.MouseEvent = origMouse60;
    }
  }

  // Pass 61: Adversarial Hoedown MIDI import/stale-async/XSS/stop guards
  {
    const kv61 = new Map();
    const origKv61 = ctx.kvDb;
    const origQS61 = ctx.document.querySelector;
    const origQSA61 = ctx.document.querySelectorAll;
    const origCE61 = ctx.document.createElement;
    const origAC61 = ctx.AudioContext;
    const prevAc61 = vm.runInContext("ac", ctx);
    const mkDom61 = (tag = "DIV") => {
      const classes = new Set();
      const attrs = new Map();
      const node = {
        tagName: String(tag).toUpperCase(),
        id: "", value: "", textContent: "", innerHTML: "", title: "", hidden: false, disabled: false,
        dataset: {}, style: { display: "", setProperty() {}, removeProperty() {}, getPropertyValue: () => "" },
        children: [],
        classList: {
          add: (...cs) => cs.forEach(c => classes.add(c)),
          remove: (...cs) => cs.forEach(c => classes.delete(c)),
          toggle: (c, f) => (f === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : f ? classes.add(c) : classes.delete(c)),
          contains: c => classes.has(c),
        },
        setAttribute: (k, v) => attrs.set(k, String(v)),
        getAttribute: k => (attrs.has(k) ? attrs.get(k) : null),
        hasAttribute: k => attrs.has(k),
        append: (...xs) => { for (const x of xs) if (x && typeof x === "object") node.children.push(x); },
        appendChild: x => { if (x && typeof x === "object") node.children.push(x); return x; },
        replaceChildren: (...xs) => { node.children = []; node.append(...xs); },
        querySelector: () => mkDom61(),
        querySelectorAll: () => [],
        focus() {}, blur() {}, click() {},
      };
      return node;
    };
    const domMap61 = new Map();
    const getDom61 = sel => {
      if (!domMap61.has(sel)) {
        const n = mkDom61();
        if (sel === "#wl_beats") n.children = Array.from({ length: 8 }, () => mkDom61("I"));
        domMap61.set(sel, n);
      }
      return domMap61.get(sel);
    };
    const mkP61 = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {}, setTargetAtTime() {} });
    const mkN61 = () => ({
      gain: mkP61(), frequency: mkP61(), detune: mkP61(), Q: mkP61(),
      threshold: mkP61(), knee: mkP61(), ratio: mkP61(), attack: mkP61(), release: mkP61(), pan: mkP61(),
      fftSize: 512, smoothingTimeConstant: 0.5, frequencyBinCount: 256,
      connect() { return this; }, start() {}, stop() {}, getByteFrequencyData() {}, getByteTimeDomainData() {},
    });
    ctx.AudioContext = class {
      get currentTime() { return 1.0; }
      get sampleRate() { return 48000; }
      get state() { return "running"; }
      get destination() { return mkN61(); }
      resume() { return Promise.resolve(); }
      createGain() { return mkN61(); }
      createOscillator() { return mkN61(); }
      createBiquadFilter() { return mkN61(); }
      createDynamicsCompressor() { return mkN61(); }
      createConvolver() { return mkN61(); }
      createStereoPanner() { return mkN61(); }
      createAnalyser() { return mkN61(); }
      createBuffer(_c, l) { const a = new Float32Array(l); return { getChannelData: () => a }; }
      createBufferSource() { return mkN61(); }
    };
    let slowResolve61 = null;
    ctx.kvDb = async (op, key, val) => {
      if (op === "get") {
        if (key === "midilib:item:ml_slow" && slowResolve61) {
          return new Promise(res => { slowResolve61.push(res); });
        }
        return kv61.get(key) ?? null;
      }
      if (op === "put") { kv61.set(key, val); return true; }
      if (op === "del") { kv61.delete(key); return true; }
      return null;
    };
    const pmBtns61 = ["auto", "hero", "real"].map(pm => { const b = mkDom61("BUTTON"); b.dataset.pm = pm; return b; });
    const tabBtns61 = ["hoedown", "hat"].map(t => { const b = mkDom61("BUTTON"); b.dataset.wltab = t; return b; });
    const createdInputs61 = [];
    ctx.document.createElement = tag => {
      const n = mkDom61(tag);
      if (String(tag).toUpperCase() === "INPUT") createdInputs61.push(n);
      return n;
    };
    ctx.document.querySelector = sel => getDom61(sel);
    ctx.document.querySelectorAll = sel => (sel === "[data-pm]" ? pmBtns61 : sel === "#wl_wrap .wl_tabs button" ? tabBtns61 : origQSA61(sel));

    try {
      const validSmf = ctx.midiBuildSmf({ bpm: 140, title: "Valid", notes: [{ m: 60, beat: 0, dur: 1, v: 0.8 }] });
      const emptySmf = ctx.midiBuildSmf({ bpm: 140, title: "Empty", notes: [] });
      const evilRes = await ctx.midiLibSave(validSmf, { filename: "<img src=x onerror=window.__xss61=1>.mid", tag: "hoedown" });

      ctx.whoselineOpen("hoedown");
      await new Promise(r => setTimeout(r, 15));

      // Hostile filename rendered strictly via textContent (no innerHTML / DOM tag injection)
      const selNode = getDom61("#wl_music_src");
      const evilOpt = selNode.children.find(o => o.value === "midilib:" + evilRes.entry.id);
      assert(evilOpt && evilOpt.textContent.includes("<img src=x onerror=window.__xss61=1>.mid") && evilOpt.innerHTML === "");
      assert.strictEqual(ctx.window.__xss61, undefined);

      // Select valid hostile-named track, then attempt bad imports (.wav, corrupt bytes, empty SMF)
      selNode.value = "midilib:" + evilRes.entry.id;
      selNode.onchange({ target: selNode });
      await new Promise(r => setTimeout(r, 20));
      assert.strictEqual(selNode.value, "midilib:" + evilRes.entry.id);

      for (const badFile of [
        { name: "bad.wav", size: 64, arrayBuffer: async () => new Uint8Array(64).buffer },
        { name: "corrupt.mid", size: 64, arrayBuffer: async () => new Uint8Array(64).fill(0x58).buffer },
        { name: "empty.mid", size: emptySmf.length, arrayBuffer: async () => emptySmf.buffer.slice(0) },
      ]) {
        createdInputs61.length = 0;
        getDom61("#wl_midi_import").onclick();
        const inp = createdInputs61.at(-1);
        assert(inp);
        inp.files = [badFile];
        inp.onchange();
        await new Promise(r => setTimeout(r, 20));
        assert.strictEqual(selNode.value, "midilib:" + evilRes.entry.id, `bad file ${badFile.name} must not clobber active musicSource`);
        assert(getDom61("#wl_midi_stat").textContent.includes("failed"), `expected error stat for ${badFile.name}`);
      }

      // BIG FINALE! stops active MIDI playback cleanly
      getDom61("#wl_play_hoedown").onclick();
      assert.strictEqual(vm.runInContext("midiPl.playing", ctx), true);
      getDom61("#wl_finale").onclick();
      assert.strictEqual(vm.runInContext("midiPl.playing", ctx), false, "BIG FINALE must stop active custom MIDI playback");

      // Stale async midiLibLoad resolving after cleanup() must never start midiPl
      slowResolve61 = [];
      kv61.set("midilib:index", [...(kv61.get("midilib:index") || []), { id: "ml_slow", name: "slow.mid", title: "Slow", bpm: 140, notes: 1, dur: 1, bytes: validSmf.length, addedAt: 999, tag: "hoedown" }]);
      selNode.value = "midilib:ml_slow";
      selNode.onchange({ target: selNode });
      getDom61("#cl").onclick(); // closes modal before slow kvDb get resolves
      for (const r of slowResolve61) r(validSmf);
      slowResolve61 = null;
      await new Promise(r => setTimeout(r, 20));
      assert.strictEqual(vm.runInContext("midiPl.playing", ctx), false, "stale async load after close must not call midiStart");
    } finally {
      ctx.midiStop();
      slowResolve61 = null;
      ctx.kvDb = origKv61;
      ctx.document.querySelector = origQS61;
      ctx.document.querySelectorAll = origQSA61;
      ctx.document.createElement = origCE61;
      ctx.AudioContext = origAC61;
      ctx.__prevAc61 = prevAc61;
      vm.runInContext("ac = __prevAc61; midiPl.bus = null; delete globalThis.__prevAc61;", ctx);
    }
  }

  // Pass 62: Adversarial M.U.G.E.N. character path traversal, zip script stripping, corrupt SFF/ACT, hostile names & XSS
  {
    const badDef = "[Info]\nname=\"<img src=x onerror=window.__xss62=1>\"\n[Files]\nsprite=../../etc/passwd\nanim=/abs/evil.air\npal1=C:\\evil.act\npal2=ok\x00evil.act\ncmd=evil.cmd\ncns=evil.cns\n";
    const parsedBad = mCtx.DayMugen.parseCharDef(badDef);
    assert.strictEqual(parsedBad.files.sprite, null, "path traversal sprite rejected");
    assert.strictEqual(parsedBad.files.anim, null, "absolute path anim rejected");
    assert.strictEqual(parsedBad.files.pals.length, 0, "drive/null-byte palette paths rejected");
    assert.deepStrictEqual(Array.from(parsedBad.ignoredScripts), ["cmd", "cns"], "cmd/cns script keys ignored only");
    assert.strictEqual(mCtx.DayMugen.decodeAct(new Uint8Array(100)), null, "truncated .act rejected cleanly");
    const badRecipe86 = mCtx.DayMugen.fightImportComboRecipe('{"__proto__":{"p86RecipePolluted":true},"name":"Bad","steps":[]}');
    assert.strictEqual(badRecipe86.ok, false, "Recipe without steps must fail closed");
    assert.strictEqual(({}).p86RecipePolluted, undefined, "fightImportComboRecipe must not pollute Object.prototype");

    // Pass 87: Hostile [Quotes] XSS/length fuzz & Announcer upload rejection (path traversal, oversize, non-audio)
    const hostileQuotesSpec = "[Quotes]\n" + Array.from({ length: 40 }, (_, i) => `victory${i} = "<script>alert(1)</script>\\r\\n\\x00${"Q".repeat(260)}"`).join("\n");
    const qOut = mCtx.DayMugen.parseCharQuotes(hostileQuotesSpec);
    assert(qOut.length <= 24, "parseCharQuotes caps quotes at 24");
    assert(qOut.every(q => q.length <= 140 && !/[<>\r\n\x00]/.test(q)), "parseCharQuotes strips XSS/control chars and clamps length");

    // Hostile zip + script stripping + corrupt character rollback
    const evilZip = ctx.wszBuildZip([
      { name: "../bad.def", data: "[Files]\nsprite=a.sff\n" },
      { name: "evil/hack.cns", data: "[Statedef -2]\n" },
      { name: "evil/hack.cmd", data: "[Command]\n" },
      { name: "evil/hack.js", data: "throw new Error('must never run')" },
      { name: "evil/hack.svg", data: "<svg onload=window.__xss62=1/>" },
      { name: "evil/char.def", data: '[Info]\nname="<img src=x onerror=window.__xss62=1>"\n[Files]\nsprite=bad.sff\n' },
      { name: "evil/bad.sff", data: new Uint8Array(32).fill(77) },
    ]);
    const unz62 = await ctx.mugenUnzipArchive(evilZip, { allowAct: true });
    assert(unz62.rejected.some(r => r.reason === "path traversal"));
    assert.deepStrictEqual(Array.from(unz62.ignoredScripts), ["evil/hack.cns", "evil/hack.cmd"]);
    assert(!unz62.entries.some(e => /\.(js|svg|cns|cmd)$/i.test(e.rel)), "non-data js/svg/cns/cmd excluded");

    const kv62 = new Map(), origKv62 = ctx.kvDb, origLib62 = vm.runInContext("mgb.lib", ctx), origWinLib62 = ctx.window.DayMugen;
    ctx.kvDb = async (op, k, v) => op === "get" ? (kv62.get(k) ?? null) : op === "put" ? (kv62.set(k, v), true) : op === "del" ? (kv62.delete(k), true) : null;
    vm.runInContext("mgb.lib = null;", ctx);
    ctx.window.DayMugen = mCtx.DayMugen;
    vm.runInContext("mgb.lib = window.DayMugen;", ctx);
    try {
      const failAdd = await ctx.mugenCharAddZip({ name: "__proto__.zip", size: evilZip.length, arrayBuffer: async () => evilZip.buffer.slice(evilZip.byteOffset, evilZip.byteOffset + evilZip.byteLength) }, 0);
      assert.strictEqual(failAdd, null, "corrupt SFF fighter must not save to kvDb or crash");
      assert.strictEqual(kv62.size, 0, "failed fighter import leaves kvDb clean");

      // Pass 87: Adversarial announcer local soundbank validation (path traversal, oversize, proto-pack)
      const mgb87 = vm.runInContext("mgb", ctx);
      const prevPack87 = mgb87.announcer.pack;
      const badPack = await ctx.mugenAnnouncerImportFiles([{ name: "fight.wav", type: "audio/wav", bytes: new Uint8Array(64) }], "auto", "__proto__");
      assert.strictEqual(badPack.ok, false, "Announcer rejects __proto__ pack name");
      const badClips = await ctx.mugenAnnouncerImportFiles([
        { name: "../../etc/passwd.wav", type: "audio/wav", bytes: new Uint8Array(64) },
        { name: "evil.js", type: "application/javascript", bytes: new Uint8Array(64) },
        { name: "huge.wav", type: "audio/wav", bytes: new Uint8Array(4 * 1024 * 1024 + 8) },
      ], "auto", "safe_adv");
      assert.strictEqual(badClips.ok, false, "Announcer rejects path traversal, JS mime & >4MB clips");
      assert.strictEqual(({}).polluted, undefined);
      mgb87.announcer.pack = prevPack87;

      // Valid hostile-named fighter sanitizes name cleanly without XSS or prototype pollution
      const goodCh = ctx.mugenDemoChar("synth_striker");
      const hostileAir = "[Begin Action 0]\n-1,0, 0,0, 5\n0,0, 0,0, -1\n999,99, 0,0, 4\n";
      const hostileZip = ctx.wszBuildZip([
        { name: "<img src=x onerror=window.__xss62=1>/f.def", data: goodCh.defText.replace("synth_striker.air", "hostile.air") },
        { name: "<img src=x onerror=window.__xss62=1>/hostile.air", data: hostileAir },
        { name: "<img src=x onerror=window.__xss62=1>/synth_striker.sff", data: goodCh.sffBytes },
      ]);
      const okAdd = await ctx.mugenCharAddZip({ name: "<img src=x onerror=window.__xss62=1>.zip", size: hostileZip.length, arrayBuffer: async () => hostileZip.buffer.slice(hostileZip.byteOffset, hostileZip.byteOffset + hostileZip.byteLength) }, 0);
      assert(okAdd && okAdd.ok);
      assert(!okAdd.name.includes("<") && !okAdd.name.includes(">") && okAdd.name !== "__proto__");
      assert.strictEqual(({}).polluted, undefined);
      assert.strictEqual(ctx.window.__xss62, undefined);

      // Blank frame (-1,0) and missing sprite (999,99) never throw during paint()
      const stStage = ctx.mugenDemoStage("neon_rooftop");
      mCtx.DayMugen.FILES.set("s/" + stStage.defName, new Blob([stStage.defText]));
      mCtx.DayMugen.FILES.set("s/" + stStage.sffName, new Blob([stStage.sffBytes]));
      mCtx.DayMugen.MG.list = [{ id: "s", folder: "s", def: stStage.defName, name: "S" }];
      mCtx.DayMugen.MG.listed = true; mCtx.DayMugen.MG.pick = "s";
      await mCtx.DayMugen.load("s");
      const pCv = mCtx.document.createElement("canvas"); pCv.width = 1280; pCv.height = 720;
      for (let t = 1100; t <= 1600; t += 100) assert.strictEqual(mCtx.DayMugen.paint(pCv.getContext("2d"), 1280, 720, t), true);

      // Cancelling DayMugen.load() via free() mid-decode must bump MG.seq, discard MG.stage, and leak 0 sprite pixels
      const origSffBlob = mCtx.DayMugen.FILES.get("s/" + stStage.sffName);
      const origResp = mCtx.Response;
      let releaseSlowSff;
      const slowSffGate = new Promise(r => { releaseSlowSff = r; });
      let sffStarted;
      const onSffStarted = new Promise(r => { sffStarted = r; });
      mCtx.Response = class extends origResp {
        constructor(body, init) {
          if (body && body.__slowSff) {
            super(new ReadableStream({
              async start(ctrl) {
                sffStarted();
                await slowSffGate;
                ctrl.enqueue(body.bytes);
                ctrl.close();
              },
            }), init);
          } else {
            super(body, init);
          }
        }
      };
      try {
        mCtx.DayMugen.FILES.set("s/" + stStage.sffName, {
          __slowSff: true,
          size: stStage.sffBytes.length,
          bytes: stStage.sffBytes,
        });
        mCtx.DayMugen.free();
        const pendingLoad = mCtx.DayMugen.load("s");
        await onSffStarted;
        mCtx.DayMugen.free();
        releaseSlowSff();
        const canceledSt = await pendingLoad;
        assert.strictEqual(canceledSt, null, "Cancelled load after free() must return null");
        assert.strictEqual(mCtx.DayMugen.MG.stage, null, "Cancelled load must never populate MG.stage");
      } finally {
        mCtx.Response = origResp;
        mCtx.DayMugen.FILES.set("s/" + stStage.sffName, origSffBlob);
      }

      // Stale mugenUse("StageA") after mugenUse("") -> mugenUse("StageB") must NOT call L.free() and abort StageB
      kv62.set("mugen:StageA", {
        def: stStage.defName,
        files: [
          { rel: stStage.defName, blob: new ctx.Blob([stStage.defText]) },
          { rel: stStage.sffName, blob: new ctx.Blob([stStage.sffBytes]) },
        ],
      });
      kv62.set("mugen:StageB", {
        def: stStage.defName,
        files: [
          { rel: stStage.defName, blob: new ctx.Blob([stStage.defText]) },
          { rel: stStage.sffName, blob: new ctx.Blob([stStage.sffBytes]) },
        ],
      });
      const origLoad62 = mCtx.DayMugen.load;
      let loadCalls62 = 0;
      let releaseStageALoad;
      let stageALoadStarted;
      const stageALoadGate = new Promise(r => { releaseStageALoad = r; });
      const onStageALoadStarted = new Promise(r => { stageALoadStarted = r; });
      let stageAProm = null;
      mCtx.DayMugen.load = async id => {
        loadCalls62++;
        if (loadCalls62 === 1) {
          stageALoadStarted();
          await stageALoadGate;
          return { ok: true, warnings: [] };
        }
        if (loadCalls62 === 2) {
          const bLoad = origLoad62(id);
          releaseStageALoad();
          await stageAProm;
          return bLoad;
        }
        return origLoad62(id);
      };
      try {
        vm.runInContext("mgb.on = false; mgb.busy = false; mgb.name = ''; mgb.cast = [{ id:'', enabled:false }, { id:'', enabled:false }];", ctx);
        stageAProm = ctx.mugenUse("StageA");
        await onStageALoadStarted;
        await ctx.mugenUse("");
        const stageBProm = ctx.mugenUse("StageB");
        await Promise.all([stageAProm, stageBProm]);
        assert.strictEqual(vm.runInContext("mgb.on", ctx), true, "StageB must stay active after stale StageA resolves");
        assert.strictEqual(vm.runInContext("mgb.busy", ctx), false, "mgb.busy must settle to false after StageB completes");
        assert.strictEqual(vm.runInContext("mgb.name", ctx), "StageB", "mgb.name must reflect StageB");
        assert.strictEqual(!!(mCtx.DayMugen.MG.stage && mCtx.DayMugen.MG.stage.ok), true, "DayMugen.MG.stage must remain loaded for StageB");
      } finally {
        mCtx.DayMugen.load = origLoad62;
        await ctx.mugenUse("");
      }
    } finally {
      mCtx.DayMugen.freeChars(); mCtx.DayMugen.free();
      ctx.kvDb = origKv62; ctx.window.DayMugen = origWinLib62;
      vm.runInContext("mgb.lib = null; mgb.charList = []; mgb.cast = MUGEN_DEFAULT_CAST.map(s => ({ ...s }));", ctx);
      if (origLib62) { ctx.__origLib62 = origLib62; vm.runInContext("mgb.lib = __origLib62; delete globalThis.__origLib62;", ctx); }
    }
  }

  // Pass 63 adversarial photo/scrapbook security & race checks
  {
    const ctx63 = makeBootContext({
      ra_phlayout: JSON.stringify("__proto__"),
      ra_phfx: JSON.stringify("constructor"),
      ra_phtrans: JSON.stringify(["evil"]),
      ra_phevery: JSON.stringify("alert(1)"),
      ra_phpulse: JSON.stringify("toString"),
      ra_phkb: JSON.stringify("yes"),
      ra_phbright: JSON.stringify(999),
      ra_phshuf: JSON.stringify(1),
      ra_phbook: JSON.stringify("../etc/passwd"),
    });
    const phSnap63 = vm.runInContext("({ layout:ph.layout, fx:ph.fx, trans:ph.trans, every:ph.every, pulse:ph.pulse, kenBurns:ph.kenBurns, bright:ph.bright, shuffle:ph.shuffle, bookId:ph.bookId })", ctx63);
    assert.strictEqual(phSnap63.layout, "single");
    assert.strictEqual(phSnap63.fx, "none");
    assert.strictEqual(phSnap63.trans, "fade");
    assert.strictEqual(phSnap63.every, 30);
    assert.strictEqual(phSnap63.pulse, "subtle");
    assert.strictEqual(phSnap63.kenBurns, true);
    assert.strictEqual(phSnap63.bright, 1.2);
    assert.strictEqual(ctx63.photoSetBright("NaN"), 1);
    assert.strictEqual(phSnap63.shuffle, false);
    assert.strictEqual(phSnap63.bookId, "default");

    // Block prototype pollution, SVG files, spoofed magic bytes, oversized files, and quota bombs
    const idxSan = ctx63.photoSanitizeBookIndex([
      { id: "__proto__", name: "Evil", count: 5 },
      { id: "pb_good_1", name: "__proto__", count: 5 },
      { id: "pb_good_2", name: "Bad\u0000\u0007Trip", count: 999999, bytes: -5, layout: "toString", fx: "evil", trans: "bad", every: "999", pulse: "constructor", kenBurns: "no" },
      "not-an-obj",
    ]);
    assert.strictEqual(idxSan.length, 1);
    assert.strictEqual(idxSan[0].id, "pb_good_2");
    assert.strictEqual(idxSan[0].name, "Bad  Trip");
    assert.strictEqual(idxSan[0].count, 120);
    assert.strictEqual(idxSan[0].bytes, 0);
    assert.strictEqual(idxSan[0].layout, "single");
    assert.strictEqual(idxSan[0].fx, "none");
    assert.strictEqual(idxSan[0].trans, "fade");
    assert.strictEqual(idxSan[0].every, 30);
    assert.strictEqual(idxSan[0].pulse, "subtle");
    assert.strictEqual(idxSan[0].kenBurns, true);

    const pngHdr = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
    const svgBlob = new Blob(['<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'], { type: "image/svg+xml" });
    svgBlob.name = "xss.svg";
    const spoofedPngSvg = new Blob(['<?xml version="1.0"?><svg onload="alert(1)"/>'], { type: "image/png" });
    spoofedPngSvg.name = "fake.png";
    const spoofedJpgGarbage = new Blob([new Uint8Array([0x01, 0x02, 0x03, 0x04, 0x05])], { type: "image/jpeg" });
    spoofedJpgGarbage.name = "garbage.jpg";
    assert.strictEqual(await ctx63.photoValidateBlob(svgBlob), false);
    assert.strictEqual(await ctx63.photoValidateBlob(spoofedPngSvg), false);
    assert.strictEqual(await ctx63.photoValidateBlob(spoofedJpgGarbage), false);
    assert.strictEqual(ctx63.photoIsAllowedFile({ size: 31 * 1024 * 1024, type: "image/png", name: "huge.png" }), false);
    assert.strictEqual(ctx63.photoIsAllowedFile({ size: 0, type: "image/png", name: "empty.png" }), false);
    assert.strictEqual(ctx63.photoIsAllowedFile({ size: 128, type: "image/png", name: "payload.svgz" }), false);

    // IndexedDB persistence, quota cap, index-failure rollback, XSS textContent-only, and stale loadSeq race
    const kvStore63 = new Map();
    let failIndexPut = false;
    let delayFirstPhotosGet = null;
    const origCreate63 = ctx63.URL.createObjectURL;
    const origRevoke63 = ctx63.URL.revokeObjectURL;
    let urlCounter63 = 0;
    const revoked63 = [];
    ctx63.URL.createObjectURL = () => `blob:adv63/${++urlCounter63}`;
    ctx63.URL.revokeObjectURL = u => revoked63.push(u);
    ctx63.kvDb = async (op, k, v) => {
      if (op === "get") {
        if (k === "photos" && delayFirstPhotosGet) {
          const fn = delayFirstPhotosGet;
          delayFirstPhotosGet = null;
          await fn();
        }
        return kvStore63.get(k);
      }
      if (op === "put") {
        if (failIndexPut && k === "photobook:index") throw new Error("Simulated index write failure");
        kvStore63.set(k, v);
        return true;
      }
      if (op === "del") { kvStore63.delete(k); return true; }
    };
    try {
      const rejectRes = await ctx63.photoAdd([svgBlob, spoofedPngSvg, spoofedJpgGarbage]);
      assert.strictEqual(rejectRes.ok, false);
      assert.strictEqual(rejectRes.added, 0);
      assert.strictEqual(rejectRes.rejected, 3);

      const goodPng = new Blob([pngHdr], { type: "image/png" });
      goodPng.name = "<img src=x onerror=alert(1)>.png";
      const okRes = await ctx63.photoAdd([goodPng, spoofedPngSvg]);
      assert.strictEqual(okRes.ok, true);
      assert.strictEqual(okRes.added, 1);
      assert.strictEqual(okRes.rejected, 1);

      // Verify rollback deletes orphan item key when photobook:index write fails
      failIndexPut = true;
      await assert.rejects(() => ctx63.photoBookSave("RollbackBook"), /Simulated index write failure/);
      failIndexPut = false;
      const leftoverItems = [...kvStore63.keys()].filter(k => k.startsWith("photobook:item:"));
      assert.strictEqual(leftoverItems.length, 0, "Orphan scrapbook blob must be rolled back when index write fails");

      // XSS caption & book name never inject raw HTML children in stage rendering
      const createdTags = [];
      const origCreateEl63 = ctx63.document.createElement;
      ctx63.document.createElement = tag => {
        createdTags.push(tag);
        const el = origCreateEl63(tag);
        el.children = [];
        el.append = (...kids) => {
          for (const k of kids) if (k && typeof k === "object") el.children.push(k);
        };
        return el;
      };
      try {
        await ctx63.photoSetCaption(0, "<script>alert(1)</script><img src=x onerror=alert(2)>");
        const stageEl = ctx63.document.createElement("div");
        stageEl.dataset = {};
        stageEl.classList = { add() {}, remove() {}, contains() { return false; } };
        ctx63.photoRenderStageInto(stageEl, "polaroid", false);
        assert.strictEqual(stageEl.children.length, 1);
        const capNode = stageEl.children[0].children[1];
        assert.strictEqual(capNode.textContent, "<script>alert(1)</script><img src=x onerror=alert(2)>");
        assert.strictEqual(capNode.children.length, 0);
        assert.strictEqual(createdTags.includes("script"), false);
      } finally {
        ctx63.document.createElement = origCreateEl63;
      }

      // Max 16 scrapbooks cap
      const fakeIdx = Array.from({ length: 16 }, (_, i) => ({ id: "pb_cap_" + i + "abcd", name: "Book " + i, count: 1, bytes: 10 }));
      kvStore63.set("photobook:index", fakeIdx);
      await assert.rejects(() => ctx63.photoBookSave("Book 17"), /Scrapbook limit reached \(16 books\)/);
      kvStore63.set("photobook:index", []);

      // Overlapping photoLoad(true) must abort stale slowLoad before overwriting or leaking URLs
      let releaseFirst;
      let onSlowAtPhotos;
      const firstGate = new Promise(r => { releaseFirst = r; });
      const slowAtPhotos = new Promise(r => { onSlowAtPhotos = r; });
      delayFirstPhotosGet = () => {
        onSlowAtPhotos();
        return firstGate;
      };
      const slowLoad = ctx63.photoLoad(true);
      await slowAtPhotos;
      const fastLoad = ctx63.photoLoad(true);
      await fastLoad;
      const urlsAfterFast = vm.runInContext("[...ph.urls]", ctx63);
      const createdAfterFast = urlCounter63;
      releaseFirst();
      await slowLoad;
      assert.strictEqual(urlCounter63, createdAfterFast, "Stale slowLoad must exit cleanly on loadSeq mismatch without allocating new URLs");
      assert.deepStrictEqual(vm.runInContext("[...ph.urls]", ctx63), urlsAfterFast, "Stale slowLoad must not overwrite newer ph.urls");
      assert.ok(revoked63.length > 0, "Expected photoLoad cleanup revocations during Pass 63 suite");

      // Legacy >96MB and 120-photo rolls must NEVER be silently evicted on photoAdd; legacy .jfif must survive load/write-back
      const jpgHdr63 = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
      const legacyBigFiles = ["oldA.png", "oldB.png", "oldC.png", "oldD.png"].map(nm => {
        const b = Object.assign(new Blob([pngHdr], { type: "image/png" }), { name: nm });
        Object.defineProperty(b, "size", { value: 26 * 1024 * 1024 });
        return b;
      });
      kvStore63.set("photos", {
        files: legacyBigFiles,
        meta: legacyBigFiles.map((b, i) => ({ name: b.name, caption: "Old " + i })),
      });
      await ctx63.photoLoad(true);
      const smallNew = Object.assign(new Blob([pngHdr], { type: "image/png" }), { name: "newSmall.png" });
      const overByteRes = await ctx63.photoAdd([smallNew], { activate: false });
      assert.strictEqual(overByteRes.ok, false, "Over-96MB addition must be rejected");
      assert.strictEqual(kvStore63.get("photos").files.length, 4, "Pre-existing photos must never be silently evicted on byte cap");

      const fullRoll = Array.from({ length: 120 }, (_, i) => Object.assign(new Blob([pngHdr], { type: "image/png" }), { name: `p${i}.png` }));
      kvStore63.set("photos", { files: fullRoll, meta: [] });
      await ctx63.photoLoad(true);
      const overCountRes = await ctx63.photoAdd([smallNew], { activate: false });
      assert.strictEqual(overCountRes.ok, false, "Over-120-photo addition must be rejected");
      assert.strictEqual(kvStore63.get("photos").files.length, 120, "Pre-existing 120 photos must never be silently evicted");

      const jfifBlob = Object.assign(new Blob([jpgHdr63], { type: "image/jpeg" }), { name: "legacy.jfif" });
      kvStore63.set("photos", { files: [jfifBlob, goodPng], meta: [{ name: "legacy", caption: "Keep JFIF" }, { name: "good", caption: "OK" }] });
      const jfifCnt = await ctx63.photoLoad(true);
      assert.strictEqual(jfifCnt, 2, "Stored legacy .jfif blob must load without extension pruning");
      assert.strictEqual(vm.runInContext("ph.meta[0].caption", ctx63), "Keep JFIF");
      const addAfterJfif = await ctx63.photoAdd([smallNew], { activate: false });
      assert.strictEqual(addAfterJfif.ok, true);
      assert.strictEqual(kvStore63.get("photos").files.length, 3, "Write-back must keep legacy .jfif alongside new photo");

      // photoUseBook serializes behind in-flight photoAdd so books A and B never cross-contaminate
      const b1 = Object.assign(new Blob([pngHdr], { type: "image/png" }), { name: "b1.png" });
      const b2 = Object.assign(new Blob([pngHdr], { type: "image/png" }), { name: "b2.png" });
      kvStore63.set("photos", { files: [smallNew], meta: [{ name: "def", caption: "" }] });
      await ctx63.photoLoad(true);
      const bookA = await ctx63.photoBookSave("BookA", { quiet: true });
      kvStore63.set("photos", { files: [b1, b2], meta: [{ name: "b1", caption: "" }, { name: "b2", caption: "" }] });
      await ctx63.photoUseBook("default");
      const bookB = await ctx63.photoBookSave("BookB", { quiet: true });
      await ctx63.photoUseBook(bookA.id);

      const origKvPutRace = ctx63.kvDb;
      let releasePutA;
      let putAStarted;
      const putAGate = new Promise(r => { releasePutA = r; });
      const onPutA = new Promise(r => { putAStarted = r; });
      ctx63.kvDb = async (op, k, v) => {
        if (op === "put" && k === "photobook:item:" + bookA.id) {
          putAStarted();
          await putAGate;
        }
        return origKvPutRace(op, k, v);
      };
      const addOnA = ctx63.photoAdd([smallNew], { activate: false });
      await onPutA;
      const switchToB = ctx63.photoUseBook(bookB.id);
      releasePutA();
      await Promise.all([addOnA, switchToB]);
      ctx63.kvDb = origKvPutRace;
      const idxAfterRace = kvStore63.get("photobook:index");
      const rowA = idxAfterRace.find(x => x.id === bookA.id);
      const rowB = idxAfterRace.find(x => x.id === bookB.id);
      assert.strictEqual(vm.runInContext("ph.bookId", ctx63), bookB.id, "Active bookId must end on BookB");
      assert.strictEqual(vm.runInContext("ph.urls.length", ctx63), 2, "ph.urls must belong to BookB (2 photos), not BookA");
      assert.strictEqual(rowA.count, 2, "BookA index count must reflect BookA's 2 photos");
      assert.strictEqual(rowB.count, 2, "BookB index count must stay uncorrupted at 2 photos");

      // photoBookSave & photoPersistActiveMetaAndSettings align captions with filtered stored files (leading invalid blob must not shift/wipe)
      await ctx63.photoUseBook("default");
      const pngA = Object.assign(new Blob([pngHdr], { type: "image/png" }), { name: "capA.png" });
      const pngB = Object.assign(new Blob([pngHdr], { type: "image/png" }), { name: "capB.png" });
      kvStore63.set("photos", {
        files: [svgBlob, pngA, pngB],
        meta: [{ name: "bad", caption: "BadCap" }, { name: "A", caption: "Cap A" }, { name: "B", caption: "Cap B" }],
      });
      const cleanCnt63 = await ctx63.photoLoad(true);
      assert.strictEqual(cleanCnt63, 2, "Filtered load drops leading SVG only");
      assert.deepStrictEqual(Array.from(vm.runInContext("ph.meta.map(m => m.caption)", ctx63)), ["Cap A", "Cap B"]);
      await ctx63.photoSetCaption(0, "Edited A");
      assert.strictEqual(kvStore63.get("photos").files.length, 2, "photoPersistActiveMetaAndSettings writes filtered files");
      assert.deepStrictEqual(Array.from(kvStore63.get("photos").meta.map(m => m.caption)), ["Edited A", "Cap B"], "captions stay aligned after persist");
      kvStore63.set("photos", {
        files: [svgBlob, pngA, pngB],
        meta: [{ name: "bad", caption: "BadCap" }, { name: "A", caption: "Stale A" }, { name: "B", caption: "Stale B" }],
      });
      const cleanBook63 = await ctx63.photoBookSave("CleanMetaBook", { quiet: true });
      assert.strictEqual(cleanBook63.count, 2, "photoBookSave index count matches filtered files");
      assert.strictEqual(kvStore63.get("photobook:item:" + cleanBook63.id).files.length, 2);
      assert.deepStrictEqual(
        Array.from(kvStore63.get("photobook:item:" + cleanBook63.id).meta.map(m => m.caption)),
        ["Edited A", "Cap B"],
        "photoBookSave keeps ph.meta aligned with filtered files"
      );
      kvStore63.get("photobook:item:" + cleanBook63.id).files.unshift(svgBlob);
      kvStore63.get("photobook:item:" + cleanBook63.id).meta.unshift({ name: "bad", caption: "BadCap" });
      await ctx63.photoSetCaption(1, "Edited B");
      assert.strictEqual(kvStore63.get("photobook:item:" + cleanBook63.id).files.length, 2);
      assert.strictEqual(kvStore63.get("photobook:index").find(b => b.id === cleanBook63.id).count, 2);
      assert.deepStrictEqual(
        Array.from(kvStore63.get("photobook:item:" + cleanBook63.id).meta.map(m => m.caption)),
        ["Edited A", "Edited B"],
        "named book persist keeps captions aligned with filtered files"
      );

      // Post-await bgUse("photo") bookId guards prevent stale photoAdd/photoUseBook/photoBookDelete side effects
      const origBgUse63 = ctx63.bgUse;
      const origShow63 = ctx63.photoShow;
      const origFlash63 = ctx63.flash;
      let bgSwitchTarget = null;
      let postAwaitShows = 0;
      const flashes63 = [];
      ctx63.bgUse = async (k, n) => {
        const r = await origBgUse63(k, n);
        if (bgSwitchTarget) {
          const nextId = bgSwitchTarget;
          bgSwitchTarget = null;
          vm.runInContext(`ph.bookId = ${JSON.stringify(nextId)};`, ctx63);
        }
        return r;
      };
      ctx63.photoShow = (step, opts) => {
        if (!bgSwitchTarget) postAwaitShows++;
        return origShow63(step, opts);
      };
      ctx63.flash = msg => {
        flashes63.push(String(msg));
        return origFlash63(msg);
      };
      try {
        postAwaitShows = 0;
        flashes63.length = 0;
        bgSwitchTarget = bookB.id;
        await ctx63.photoUseBook(bookA.id);
        assert.strictEqual(postAwaitShows, 0, "Stale photoUseBook must not call photoShow after bookId changed during bgUse");
        assert.strictEqual(flashes63.some(m => m.includes("BookA")), false, "Stale photoUseBook must not flash BookA after bookId changed");

        postAwaitShows = 0;
        bgSwitchTarget = bookA.id;
        await ctx63.photoAdd([pngA], { activate: true });
        assert.strictEqual(postAwaitShows, 0, "Stale photoAdd must not call photoShow after bookId changed during bgUse");

        kvStore63.set("photos", { files: [], meta: [] });
        vm.runInContext(`ph.bookId = ${JSON.stringify(cleanBook63.id)}; ph.on = true;`, ctx63);
        const origPhotoLoad63 = ctx63.photoLoad;
        assert.strictEqual(typeof origPhotoLoad63, "function", "ctx63.photoLoad must be a VM global function");
        let bgMilkCalls = 0;
        let deleteLoadHookFired = false;
        ctx63.bgUse = async (k, n) => {
          if (k === "milk") bgMilkCalls++;
          return origBgUse63(k, n);
        };
        ctx63.photoLoad = async force => {
          const count = await origPhotoLoad63(force);
          deleteLoadHookFired = true;
          vm.runInContext(`ph.bookId = ${JSON.stringify(bookB.id)};`, ctx63);
          return count;
        };
        try {
          await ctx63.photoBookDelete(cleanBook63.id);
          assert.strictEqual(deleteLoadHookFired, true, "photoBookDelete test hook must execute after loading empty default book");
          assert.strictEqual(bgMilkCalls, 0, "photoBookDelete must not switch to milk if ph.bookId changed off default");
          assert.strictEqual(vm.runInContext("ph.bookId", ctx63), bookB.id, "ph.bookId stays on concurrent bookB after stale photoBookDelete");
        } finally {
          ctx63.photoLoad = origPhotoLoad63;
        }
      } finally {
        ctx63.bgUse = origBgUse63;
        ctx63.photoShow = origShow63;
        ctx63.flash = origFlash63;
      }
    } finally {
      ctx63.URL.createObjectURL = origCreate63;
      ctx63.URL.revokeObjectURL = origRevoke63;
    }
  }

  // Pass 64: Source-level duplicate-key & mapping verification + hostile Blue Box / Area Map fuzzing
  {
    const songEggsSrc = readJs("song-eggs.js");
    const phoneBoxesSrc = readJs("phone-boxes.js");

    // Extract literal keys directly from source so duplicate JS object keys (silently overwritten at runtime) fail hard
    const csBlockMatch = songEggsSrc.match(/const CODE_SONGS = \{([\s\S]*?)\nconst CODE_RUN\b/);
    assert(csBlockMatch, "missing CODE_SONGS block");
    const rawCodeKeys = [...csBlockMatch[1].matchAll(/[{,\s](\d{3,4}):\{/g)].map(m => m[1]);
    assert(rawCodeKeys.length >= 87, `expected >= 87 raw CODE_SONGS keys, got ${rawCodeKeys.length}`);
    assert.strictEqual(new Set(rawCodeKeys).size, rawCodeKeys.length, "duplicate literal key in CODE_SONGS");

    const zsBlockMatch = phoneBoxesSrc.match(/const ZIP_SONGS = \{([\s\S]*?)\nfunction zipCall\b/);
    assert(zsBlockMatch, "missing ZIP_SONGS block");
    const rawZipKeys = [...zsBlockMatch[1].matchAll(/"(\d{5})":\{/g)].map(m => m[1]);
    assert(rawZipKeys.length >= 59, `expected >= 59 raw ZIP_SONGS keys, got ${rawZipKeys.length}`);
    assert.strictEqual(new Set(rawZipKeys).size, rawZipKeys.length, "duplicate literal key in ZIP_SONGS");

    const leadsBlockMatch = phoneBoxesSrc.match(/const LEADS = \[([\s\S]*?)\n\];/);
    assert(leadsBlockMatch, "missing LEADS block");
    const rawLeadKeys = [...leadsBlockMatch[1].matchAll(/k:"([^"]+)"/g)].map(m => m[1]);
    assert.strictEqual(new Set(rawLeadKeys).size, rawLeadKeys.length, "duplicate key in LEADS");

    const areaRawMatch = songEggsSrc.match(/const AREA_RAW = "([^"]+)";/);
    assert(areaRawMatch, "missing AREA_RAW");
    const areaTokens = areaRawMatch[1].split("~");
    const areaSet = new Set();
    const overlayPairs = [];
    for (const tok of areaTokens) {
      if (tok.includes(">")) {
        const [c, p] = tok.split(">");
        assert(!areaSet.has(c), `duplicate AREA_RAW key ${c}`);
        areaSet.add(c);
        overlayPairs.push([c, p]);
      } else {
        const c = tok.split("|")[0];
        assert(!areaSet.has(c), `duplicate AREA_RAW key ${c}`);
        areaSet.add(c);
      }
    }
    for (const [c, p] of overlayPairs) {
      assert(areaSet.has(p), `broken AREA_RAW overlay parent ${c} -> ${p}`);
    }
    const amPtsMatch = phoneBoxesSrc.match(/const AM_PTS = new Map\("([^"]+)"/);
    assert(amPtsMatch, "missing AM_PTS");
    const amPtKeys = amPtsMatch[1].split(";").map(r => r.split(":")[0]);
    assert.strictEqual(new Set(amPtKeys).size, amPtKeys.length, "duplicate key in AM_PTS");
    assert.strictEqual(amPtKeys.length, areaSet.size, "AM_PTS size mismatch with AREA_RAW");
    for (const c of amPtKeys) assert(areaSet.has(c), `AM_PTS key ${c} missing in AREA_RAW`);

    // Runtime fuzzing with hostile keys, invalid ZIPs, and corrupt localStorage state
    const ctx64 = makeBootContext({
      ra_codes: '["__proto__","constructor","toString","212","99999"]',
      ra_amroute: '["z:../../etc","__proto__","z:10003","212"]',
      ra_found: '{"__proto__":{"polluted":true},"BLUE:212":123}',
    });

    assert.strictEqual(({}).polluted, undefined, "prototype must not be polluted by ra_found");
    for (const bad of ["__proto__", "constructor", "toString", "", "00000", "99999", "z:../../etc", "<script>"]) {
      assert.strictEqual(ctx64.codeSong(bad), "");
      assert.strictEqual(ctx64.routeTo(bad), "");
      assert.strictEqual(ctx64.route(bad), "");
      assert.deepStrictEqual({ ...ctx64.amSong(bad) }, {});
      assert.strictEqual(typeof ctx64.amName(bad), "string");
    }
    const filteredRoute = vm.runInContext("am.route", ctx64);
    assert.deepStrictEqual([...filteredRoute], ["z:10003", "212"]);
    const hintRes = ctx64.blueDiscoveryHint();
    assert(hintRes && typeof hintRes.text === "string" && hintRes.text.length > 10);
  }

  // Pass 65: Static Sing JS invariants + hostile Sing Free-Style/Paint/Async fuzzing
  {
    const singSrc = readJs("sing.js");
    assert(!/\bsngConfettiBurst\b/.test(singSrc), "sing.js must not call undefined sngConfettiBurst");
    assert(!singSrc.includes("rgba(34,22,8"), "sing.js must not retain hardcoded muddy brown SING_PLATE");

    const ctx65 = makeBootContext();
    const { singEnd, sng: sng65, S: S65 } = vm.runInContext("({ singEnd, sng, S })", ctx65);
    assert.strictEqual(singEnd(null), 0);
    assert.strictEqual(singEnd({}), 0);
    assert.strictEqual(singEnd({ notes: [] }), 0);

    ctx65.singFreeStart(true);
    assert.strictEqual(ctx65.singFreeFeed(null, 1, 440, 0.9), null);
    const fakePlayer = { trace: null };
    for (const [ts, hz, clar] of [
      [NaN, NaN, NaN],
      [1.0, Infinity, 1.0],
      [1.1, -440, 0.99],
      [1.2, 0, 0.99],
      [1.3, 99999, 0.99],
      [1.4, 440, NaN],
    ]) {
      const r = ctx65.singFreeFeed(fakePlayer, ts, hz, clar);
      assert(r && Number.isFinite(r.vibe));
    }
    assert(Array.isArray(fakePlayer.trace) && fakePlayer.trace.length === 6);
    ctx65.singTick(NaN);
    assert(Number.isFinite(sng65.freeVibe));

    // Tiny canvas paint with track lacking artists string must not throw or print "undefined"
    const drawnTexts = [];
    const tinyG = new Proxy({
      measureText: s => ({ width: String(s || "").length * 6 }),
      createLinearGradient: () => ({ addColorStop() {} }),
      createRadialGradient: () => ({ addColorStop() {} }),
      fillText: s => drawnTexts.push(String(s)),
    }, { get: (t, k) => (k in t ? t[k] : () => {}) });
    S65.track = { uri: "local:untitled", name: "Untitled", artists: "" };
    ctx65.singPaintFree(tinyG, 120, 60, 1, 5000, 11, "#24f06b", () => {}, () => {}, s => drawnTexts.push(String(s)));
    assert(drawnTexts.some(t => t.includes("Untitled")), "tiny canvas should render track name");
    assert(!drawnTexts.some(t => t.includes("undefined")), `rendered undefined in text: ${drawnTexts.join(" | ")}`);

    // Async singFor resolution while Free-Style is active must preserve sng.free and sng.freeVibe
    const savedVibe = sng65.freeVibe;
    let resolveDb;
    const dbDone = new Promise(r => { resolveDb = r; });
    const origIdb = ctx65.indexedDB.open;
    ctx65.indexedDB.open = () => {
      const req = {};
      queueMicrotask(() => {
        req.result = {
          transaction: () => ({
            objectStore: () => ({
              get: () => {
                const gr = {};
                queueMicrotask(() => {
                  gr.result = { c: ctx65.singParse("#BPM:120\n: 0 4 0 a\nE\n"), off: 0 };
                  if (typeof gr.onsuccess === "function") gr.onsuccess();
                  resolveDb();
                });
                return gr;
              },
            }),
          }),
        };
        if (typeof req.onsuccess === "function") req.onsuccess();
      });
      return req;
    };
    try {
      await ctx65.singFor();
      await dbDone;
      assert.strictEqual(sng65.free, true);
      assert.strictEqual(sng65.freeVibe, savedVibe);
    } finally {
      ctx65.indexedDB.open = origIdb;
      ctx65.singFreeStop();
      S65.track = null;
    }
  }

  // Pass 66: Piano Tone / Favorites / ViewMode prototype-pollution + CC64 unclosed pedal + batch import XSS + stale recital race guards
  {
    const ctxClean66 = makeBootContext();
    assert.strictEqual(ctxClean66.localStorage.getItem("ra_vptone"), null, "boot must never eagerly write ra_vptone");
    assert.strictEqual(ctxClean66.localStorage.getItem("ra_vpview"), null, "boot must never eagerly write ra_vpview");
    assert.strictEqual(ctxClean66.localStorage.getItem("ra_vpfavs"), null, "boot must never eagerly write ra_vpfavs");

    const poisonedTonePayload = JSON.parse('{"__proto__":{"polluted66":true},"velCurve":"constructor","room":"toString","lid":null,"damperRes":-99,"stereoWidth":1e99}');
    const ctx66 = makeBootContext({
      ra_vptone: JSON.stringify(poisonedTonePayload),
      ra_vpview: JSON.stringify("__proto__"),
      ra_vpfavs: JSON.stringify([123, null, "pd:__proto__", "javascript:alert(1)", "pd:C01", "orig:orig_stride", "pd:C01"]),
    });
    assert.strictEqual(({}).polluted66, undefined, "Object.prototype must never be polluted");
    assert.deepStrictEqual({ ...ctx66.midiGetTone() }, {
      velCurve: "concert",
      stereoWidth: 1,
      lid: 0.8,
      damperRes: 0,
      room: "parlor",
    });
    const { vpSt: vpSt66, midiPl: midiPl66 } = vm.runInContext("({ vpSt, midiPl })", ctx66);
    assert.strictEqual(vpSt66.viewMode, "disklavier");
    assert.deepStrictEqual(Array.from(vpSt66.favs), ["pd:C01", "orig:orig_stride"]);

    // Unclosed CC64 damper pedal cap & playback voice pool cap <= MIDI_MAX_VOICES (48)
    const unclosedSmf = ctx66.midiBuildSmf({
      bpm: 120,
      title: "Unclosed Pedal",
      notes: [{ m: 60, beat: 0, dur: 0.5, v: 0.8 }],
      pedals: [{ beat: 0, on: true, val: 1, ch: 0 }],
    });
    const parsedUnclosed = ctx66.midiParse(unclosedSmf);
    assert(Number.isFinite(parsedUnclosed.notes[0].sd));
    assert(parsedUnclosed.notes[0].sd <= parsedUnclosed.notes[0].d + 7.5001, "unclosed CC64 pedal must remain bounded");

    const mkParam66 = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {}, setTargetAtTime() {} });
    const mkNode66 = () => ({
      gain: mkParam66(), frequency: mkParam66(), detune: mkParam66(), Q: mkParam66(),
      threshold: mkParam66(), knee: mkParam66(), ratio: mkParam66(), attack: mkParam66(), release: mkParam66(),
      pan: mkParam66(), type: "", buffer: null, loop: false,
      fftSize: 512, smoothingTimeConstant: 0.5, frequencyBinCount: 256,
      connect() { return this; }, disconnect() {}, start() {}, stop() {},
      getByteFrequencyData() {}, getByteTimeDomainData() {},
    });
    ctx66.AudioContext = class MockAcAdv66 {
      get currentTime() { return 5; }
      get sampleRate() { return 48000; }
      get state() { return "running"; }
      get destination() { return mkNode66(); }
      resume() { return Promise.resolve(); }
      createGain() { return mkNode66(); }
      createOscillator() { return mkNode66(); }
      createBiquadFilter() { return mkNode66(); }
      createDynamicsCompressor() { return mkNode66(); }
      createConvolver() { return mkNode66(); }
      createStereoPanner() { return mkNode66(); }
      createAnalyser() { return mkNode66(); }
      createBuffer(_c, len) { const a = new Float32Array(len); return { getChannelData: () => a }; }
      createBufferSource() { return mkNode66(); }
    };
    const kv66 = new Map();
    ctx66.kvDb = async (op, k, v) => op === "get" ? (kv66.get(k) ?? null) : op === "put" ? (kv66.set(k, v), true) : op === "del" ? (kv66.delete(k), true) : null;

    for (let i = 0; i < 120; i++) ctx66.midiVoice(40 + (i % 48), 0.75, 2.0, 0, false, 5);
    assert(midiPl66.playVoices.length <= 48, `voice pool cap exceeded: ${midiPl66.playVoices.length}`);
    ctx66.midiStop();

    // Hostile batch import: XSS filename, traversal path, bad extensions, oversized, corrupt MThd + textContent check
    const goodSmf66 = ctx66.midiBuildSmf({ bpm: 120, title: "Safe", notes: [{ m: 60, beat: 0, dur: 1, v: 0.8 }] });
    const mkFile = (name, u8, sizeOverride) => ({
      name,
      size: sizeOverride ?? u8.length,
      async arrayBuffer() { return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength); },
    });
    const batchRes = await ctx66.midiLibSaveBatch([
      mkFile("<img src=x onerror=window.__xss66=1>Song.mid", goodSmf66),
      mkFile("../../evil.mid", goodSmf66),
      mkFile("notes.svg", goodSmf66),
      mkFile("script.js", goodSmf66),
      mkFile("huge.mid", goodSmf66, 2 * 1024 * 1024 + 5),
      mkFile("corrupt.mid", new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14])),
    ], { skipDupes: false });
    assert.strictEqual(batchRes.saved.length, 2);
    assert.strictEqual(batchRes.skipped.length, 2);
    assert.strictEqual(batchRes.failed.length, 2);

    const libRows66 = [];
    const origCEAdv = ctx66.document.createElement;
    ctx66.document.createElement = tag => {
      const node = origCEAdv(tag);
      node.children = [];
      node.append = (...args) => { for (const a of args) if (a && typeof a === "object") node.children.push(a); };
      node.replaceChildren = () => { node.children = []; };
      libRows66.push(node);
      return node;
    };
    await ctx66.vpRenderMidiLibrary();
    ctx66.document.createElement = origCEAdv;
    assert.strictEqual(ctx66.__xss66, undefined);
    for (const nd of libRows66) assert.strictEqual(nd.innerHTML, "", "MIDI library DOM rendering must never use innerHTML");

    // Stale async recital after closing Studio must never start playback
    vpSt66.open = true;
    vpSt66.stage = false;
    ctx66.DAYAMP_PD_MIDI_PACK = { items: [] };
    const prevKV = ctx66.kvDb;
    let resolveSlowList;
    ctx66.kvDb = () => new Promise(res => { resolveSlowList = () => res([]); });
    const raceProm = ctx66.vpStartRecital({});
    ctx66.vpClearRecitalTimer();
    vpSt66.open = false;
    resolveSlowList();
    const raceRes = await raceProm;
    assert.strictEqual(raceRes, null);
    assert.strictEqual(midiPl66.playing, false);
    ctx66.kvDb = prevKV;

    // Pass 68 adversarial boundaries: 80-note steal/release silent damper + bounded 20-corrupt recital retry <= 8
    let advBufSrc68 = 0;
    const prevCreateBufSrc68 = ctx66.AudioContext.prototype.createBufferSource;
    ctx66.AudioContext.prototype.createBufferSource = function() {
      advBufSrc68++;
      return prevCreateBufSrc68.call(this);
    };
    vm.runInContext("ac = null; midiPl.bus = null; noiseBuf = null; midiEnsureBus(); if(!noiseBuf) noiseBuf = ac.createBuffer(1, 4410, 44100);", ctx66);
    midiPl66.playing = true;
    advBufSrc68 = 0;
    for (let i = 0; i < 80; i++) ctx66.midiVoice(36 + (i % 60), 0.8, 2.0, 0, false, 5);
    assert.strictEqual(advBufSrc68, 80, `80-note steal burst must only emit 80 hammer sources, got ${advBufSrc68}`);
    advBufSrc68 = 0;
    ctx66.midiReleaseAll();
    assert.strictEqual(advBufSrc68, 0, "midiReleaseAll must emit 0 damper bursts");
    ctx66.midiStop();

    vpSt66.open = true;
    vpSt66.recitalOn = true;
    vpSt66.recitalIdx = 0;
    vpSt66.recitalQueue = Array.from({ length: 20 }, (_, i) => ({
      uid: "bad68:" + i, kind: "pd", b64: "AAAA", title: "Corrupt" + i,
    }));
    const seqBefore68 = vpSt66.playSeq;
    const advStepRes68 = await ctx66.vpRecitalStep(1, true);
    assert.strictEqual(advStepRes68, null);
    assert.strictEqual(vpSt66.recitalOn, false);
    assert(vpSt66.playSeq - seqBefore68 <= 8, `20-corrupt queue must cap retries at 8, tried ${vpSt66.playSeq - seqBefore68}`);
    vpSt66.open = false;

    // Pass 72 adversarial: 400-note Black MIDI bomb, truncated 0xf2/0xf3 fuzz, midiSetDrums + midiReleaseAll
    const blackNotes72 = [];
    for (let i = 0; i < 400; i++) blackNotes72.push({ m: 21 + (i % 88), beat: 0.05 + (i % 8) * 0.002, dur: 0.4, v: 0.85, ch: i % 4 });
    const blackParsed72 = ctx66.midiParse(ctx66.midiBuildSmf({ bpm: 120, title: "Black MIDI Bomb", notes: blackNotes72 }));
    assert(blackParsed72.notes.length === 400, "Black MIDI bomb SMF must parse all 400 notes without dropping");
    ctx66.midiSetDrums(false);
    ctx66.midiStart(blackParsed72, { tempo: 1.0, offset: 0 });
    const maxVoices72 = vm.runInContext("MIDI_MAX_VOICES", ctx66);
    assert(midiPl66.playVoices.length <= maxVoices72, "Black MIDI bomb must stay <= MIDI_MAX_VOICES");
    assert(ctx66.midiEngineStats().burstCapped > 0, "Black MIDI bomb must engage MAX_PER_TICK burst cap");
    ctx66.midiReleaseAll();
    assert.strictEqual(ctx66.midiEngineStats().activeVoices, 0);
    ctx66.midiSetDrums(true);
    ctx66.midiStop();

    const truncatedMidi72 = new Uint8Array([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0, 96, 0x4d, 0x54, 0x72, 0x6b, 0, 0, 0, 4, 0x00, 0xf2, 0x01]);
    try { ctx66.midiParse(truncatedMidi72); } catch (e) { assert(e && typeof e.message === "string"); }
    const trunc0xf3 = new Uint8Array([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0, 96, 0x4d, 0x54, 0x72, 0x6b, 0, 0, 0, 7, 0x00, 0xf3, 0x02, 0x00, 0x90, 60, 100]);
    const resF3 = ctx66.midiParse(trunc0xf3);
    assert(resF3 && Array.isArray(resF3.notes), "0xf3 fuzz must return valid parsed structure");
  }

  console.log("OK corrupted localStorage + spotify-api + loClean + MIDI/sheet/WeirdMachines/Songless fuzz boundary suite");
}

let __allAdvDone = false;
process.on("exit", code => {
  if (code === 0 && !__allAdvDone) {
    console.error("FATAL: test_adversarial exited before completion (unresolved await)");
    process.exitCode = 1;
  }
});

async function runTwitchShowAdversarial() {
  const ctx = makeCtx();
  const noop = () => {};
  const winListeners = new Map();
  ctx.URLSearchParams = URLSearchParams;
  ctx.AbortController = typeof AbortController !== "undefined" ? AbortController : class { abort() {} };
  ctx.crypto = { getRandomValues: a => a.fill(7), subtle: null };
  ctx.location = { origin: "http://127.0.0.1:8600", pathname: "/", href: "http://127.0.0.1:8600/" };
  ctx.addEventListener = (ev, fn) => {
    if (!winListeners.has(ev)) winListeners.set(ev, new Set());
    winListeners.get(ev).add(fn);
  };
  ctx.removeEventListener = (ev, fn) => { winListeners.get(ev)?.delete(fn); };
  ctx.localStorage = { getItem: () => null, setItem: noop, removeItem: noop };
  ctx.setTimeout = () => 0;
  ctx.clearTimeout = noop;
  ctx.setInterval = () => 0;
  ctx.clearInterval = noop;
  vm.runInContext(readJs("twitch-show.js"), ctx, { filename: "twitch-show.js" });

  // 1. XSS display-name & chat payload sanitization + textContent-only host rendering
  assert.strictEqual(ctx.twitchParseChatCommand("<img src=x onerror=alert(1)>"), null);
  assert.strictEqual(ctx.twitchParseChatCommand("<svg onload=alert(1)>!buzz"), null);
  assert.strictEqual(ctx.twitchParseChatCommand("!buzz\r\nPRIVMSG #evil :pwn"), null);
  assert.strictEqual(ctx.twitchParseChatCommand("!wager 9e9"), null);
  const cleanName = ctx.twitchSanitizeDisplayName("<img\x00 src=x onerror=alert(1)>\u202e");
  assert(!/[\x00-\x1f\u202e]/.test(cleanName));
  assert(Array.from(cleanName).length <= 20);

  // 2. Prototype pollution keys in IRC tags & JSON payloads must never touch Object.prototype
  const parsedTag = ctx.twitchParseIrcLine("@__proto__=polluted;constructor=bad;prototype=bad;id=m1;user-id=u1;display-name=A :a!a@a PRIVMSG #dayamp :!buzz");
  assert(parsedTag && parsedTag.kind === "PRIVMSG");
  assert.strictEqual(({}).polluted, undefined);

  // 3. CRLF / null / disallowed outbound IRC frames & hostile endpoint URLs
  for (const badLine of [
    "PRIVMSG #dayamp :hello",
    "WHISPER user :hi",
    "NOTICE #dayamp :hi",
    "PONG :a\r\nPRIVMSG #dayamp :x",
    "JOIN #a\x00b",
    "pong :lower",
  ]) {
    assert.strictEqual(ctx.twitchAllowOutboundIrc(badLine), false, `must block outbound IRC: ${badLine}`);
  }
  assert.strictEqual(ctx.twitchParseIrcLine("PING :ok\r\nPRIVMSG #x :y"), null);
  assert.strictEqual(ctx.twitchParseIrcLine("A".repeat(70000)), null);

  for (const badWs of [
    "ws://evil.example/ws",
    "wss://evil.example/ws",
    "wss://user:pass@irc-ws.chat.twitch.tv:443/",
    "javascript:alert(1)",
    "ws://127.0.0.1:8080/ws", // blocked unless explicit programmatic allowLoopback: true
  ]) {
    assert.strictEqual(ctx.twitchAllowedWsUrl(badWs, "eventsub", false), false, `must block WS: ${badWs}`);
    assert.strictEqual(ctx.twitchAllowedWsUrl(badWs, "irc", false), false, `must block IRC WS: ${badWs}`);
  }
  assert.strictEqual(ctx.twitchAllowedHttpUrl("https://evil.example/oauth2/token", "oauth", false), false);
  assert.strictEqual(ctx.twitchAllowedHttpUrl("https://id.twitch.tv/oauth2/token", "oauth", false), true);

  // 4. EventSub hostile reconnect_url & missing/wrong broadcaster checks
  assert.strictEqual(ctx.twitchValidateEventSubMessage({
    metadata: { message_id: "m1", message_type: "session_reconnect" },
    payload: { session: { reconnect_url: "wss://attacker.example/steal" } },
  }, { broadcasterUserId: "bc-1" }), null);

  // 5. 10,000-message flood soak: bounded queue/dedupe/perUser & zero PRIVMSG
  const gate = ctx.twitchCreateAdmissionGate();
  gate.newEpoch("clue:adv");
  for (let i = 0; i < 10000; i++) {
    gate.admit({
      v: 1, epoch: gate.epoch, round_id: "clue:adv", source: "twitch-irc",
      source_event_id: "adv-" + i, user_id: "u-" + (i % 700),
      display_name: "<img src=x onerror=alert(1)>", action: "vote", value: i % 4,
    }, 1000 + Math.floor(i / 200));
  }
  const snap = gate.snapshotCounters();
  assert(snap.queued <= 256, `queue overflow: ${snap.queued}`);
  assert(snap.dedupeSize <= 10000, `dedupe overflow: ${snap.dedupeSize}`);
  assert(snap.droppedDegraded > 0, "global 100/s flood must trigger rate drop");

  // 6. Pass 86 Channel Points XSS/bidi/length fuzzing, SSRF URL block, proto-pollution & dedupe guards
  const fuzzedIn = ctx.twitchSanitizeUserInput("\u202E<script>alert(1)</script>\r\n" + "X".repeat(250), 96);
  assert(!/[<>]|\\r|\\n|\u202E/.test(fuzzedIn) && fuzzedIn.length <= 96, "twitchSanitizeUserInput strips XSS/bidi/control chars and clamps length");
  assert.strictEqual(ctx.twitchAllowedHttpUrl("https://api.twitch.tv/helix/channel_points/custom_rewards", "helix", false), true);
  assert.strictEqual(ctx.twitchAllowedHttpUrl("https://evil.example/helix/channel_points/custom_rewards", "helix", false), false);
  assert.strictEqual(ctx.twitchAllowedHttpUrl("http://169.254.169.254/latest/meta-data", "helix", false), false);

  const pollJson = JSON.parse('{"data":[{"id":"r1","title":"X","cost":10,"__proto__":{"p86Polluted":true}}]}');
  ctx.twitchParseCustomRewardsResponse(pollJson);
  assert.strictEqual(({}).p86Polluted, undefined, "twitchParseCustomRewardsResponse must not pollute Object.prototype");

  ctx.twitchShow.attachGame({ game: "whoseline", roundId: "p86:adv", onIntent: () => {} });
  assert.strictEqual(ctx.twitchShow.simulateRedemption({ action: "eval_evil" }).ok, false, "simulateRedemption rejects unknown actions");
  assert.strictEqual(ctx.twitchShow.simulateRedemption({ action: "hat_prompt", userInput: "Safe hat", eventId: "dup-p86-ev" }).ok, true);
  assert.strictEqual(ctx.twitchShow.simulateRedemption({ action: "hat_prompt", userInput: "Replay hat", eventId: "dup-p86-ev" }).ok, false, "simulateRedemption dedupes matching eventId");

  // Pass 87: 10k flood of malicious !bet commands & duplicate IRC bets
  for (const evilBet of ["!bet p1 <img src=x>", "!bet p1 9999999", "!bet p2 -50", "!bet p1 NaN", "!bet p1 1e5"]) {
    assert.strictEqual(ctx.twitchParseBetCommand(evilBet), null);
  }
  gate.newEpoch("df:adv");
  for (let i = 0; i < 5000; i++) {
    gate.admit({
      v: 1, epoch: gate.epoch, round_id: "df:adv", source: "twitch-irc",
      source_event_id: "ab-" + i, user_id: "u-" + (i % 600),
      display_name: "BetBot" + i, action: "chat_bet", value: { side: i % 2, amount: 100, allIn: false },
    }, 5000 + Math.floor(i / 200));
  }
  assert(gate.snapshotCounters().rejectedRate > 0 || gate.snapshotCounters().rejectedDedupe > 0, "10k !bet flood bounds per-user rate & duplicate bets");
  ctx.twitchShowTeardown(true);
  console.log("OK Twitch Show adversarial suite (XSS, proto-pollution, CRLF, endpoints, 10k flood)");
}

// ---- 6. DayGroove! & Shortwave adversarial fuzz + stripped-build safety ----
async function runDayGrooveAdversarial() {
  const noop = () => {};
  const lsWrites = [];
  let lsMap = {};
  const htmlSinks = [];
  const mkEl = () => {
    let _ih = "";
    const el = {
      style: {}, dataset: {}, value: "", textContent: "", hidden: false,
      get innerHTML() { return _ih; },
      set innerHTML(v) { _ih = String(v); htmlSinks.push(_ih); },
      classList: {
        _s: new Set(),
        add(c) { this._s.add(c); },
        remove(c) { this._s.delete(c); },
        toggle(c, v) { v === undefined ? (this._s.has(c) ? this._s.delete(c) : this._s.add(c)) : (v ? this._s.add(c) : this._s.delete(c)); },
        contains(c) { return this._s.has(c); },
      },
      children: [],
      append(...a) { this.children.push(...a); },
      prepend(...a) { this.children.unshift(...a); },
      remove: noop,
      setAttribute: noop,
      getAttribute: () => null,
      addEventListener: noop,
      removeEventListener: noop,
      querySelector: () => mkEl(),
      querySelectorAll: () => [],
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 390, height: 156 }),
      // Minimal Canvas 2D mock deliberately omitting measureText/ellipse/setLineDash/createLinearGradient/roundRect
      getContext: () => ({
        fillStyle: "", strokeStyle: "", lineWidth: 1, font: "",
        fillRect: noop, beginPath: noop, moveTo: noop, lineTo: noop, stroke: noop, arc: noop, fill: noop, fillText: noop,
      }),
    };
    return el;
  };

  // Stripped-build sandbox: ONLY core-state.js + bonus-eggs.js (NO local-audio, midi-engine, virtual-piano, visuals!)
  const ctx = makeCtx();
  ctx.performance = { now: () => 1000 };
  ctx.setTimeout = () => 1;
  ctx.clearTimeout = noop;
  ctx.setInterval = () => 1;
  ctx.clearInterval = noop;
  ctx.requestAnimationFrame = () => 1;
  ctx.cancelAnimationFrame = noop;
  ctx.location = { protocol: "http:", origin: "http://127.0.0.1:8787", pathname: "/", search: "", hash: "" };
  ctx.navigator = { userAgent: "adversarial" };
  ctx.localStorage = {
    getItem: k => (Object.hasOwn(lsMap, k) ? lsMap[k] : null),
    setItem: (k, v) => { lsWrites.push([k, v]); lsMap[k] = String(v); },
    removeItem: k => { delete lsMap[k]; },
  };
  ctx.document = {
    body: mkEl(),
    documentElement: mkEl(),
    addEventListener: noop,
    removeEventListener: noop,
    querySelector: () => mkEl(),
    querySelectorAll: () => [],
    createElement: () => mkEl(),
    getElementById: () => mkEl(),
  };
  ctx.window = ctx;
  vm.runInContext(readJs("core-state.js"), ctx, { filename: "core-state.js" });
  vm.runInContext(readJs("bonus-eggs.js"), ctx, { filename: "bonus-eggs.js" });

  // 1. Prototype pollution, NaN, Infinity, giant arrays & XSS payloads on dgParseState
  const hostileJson = '{"__proto__":{"dgPolluted":true},"constructor":{"prototype":{"dgPolluted2":true}},"bpm":1e308,"swing":null,"vol":-999,"activeBank":999,"drumPreset":-42,"drumBanks":[[[99,-1,"<img src=x onerror=alert(1)>"]]],"acid":{"wave":"<script>","cutoff":-1,"res":999,"envMod":99,"decay":0,"drive":-5,"steps":[{"note":999,"oct":99,"gate":"x","accent":1,"slide":1}]},"synth":{"playMode":"__proto__","chordType":"constructor","arpMode":"eval","arpDiv":999,"oct":99,"arpNotes":[1,2,3,4,5,6,7,8,9,10,11,12]}}';
  const cleaned = ctx.dgParseState(hostileJson);
  assert(cleaned && typeof cleaned === "object");
  assert.strictEqual(({}).dgPolluted, undefined, "dgParseState must not pollute Object.prototype");
  assert.strictEqual(({}).dgPolluted2, undefined, "dgParseState must not pollute constructor.prototype");
  assert(Number.isFinite(cleaned.bpm) && cleaned.bpm >= 50 && cleaned.bpm <= 200);
  assert(Number.isFinite(cleaned.swing) && cleaned.swing >= 0 && cleaned.swing <= 65);
  assert(Number.isFinite(cleaned.vol) && cleaned.vol >= 0 && cleaned.vol <= 1);
  assert.strictEqual(cleaned.activeBank, 3);
  assert.strictEqual(cleaned.drumBanks.length, 4);
  assert.strictEqual(cleaned.drumBanks[0].length, 6);
  assert.strictEqual(cleaned.drumBanks[0][0].length, 16);
  assert(cleaned.drumBanks[0][0].every(v => v === 0 || v === 1 || v === 2));
  assert.strictEqual(cleaned.acid.wave, "sawtooth");
  assert.strictEqual(cleaned.acid.steps.length, 16);
  assert.strictEqual(cleaned.synth.playMode, "single");
  assert.strictEqual(cleaned.synth.chordType, "minor");
  assert.strictEqual(cleaned.synth.arpMode, "off");
  assert(cleaned.synth.arpNotes.length <= 8);

  // Giant-array DoS bounding + null/boolean/empty/sparse-array/null-proto coercion guards
  const nullProto = Object.create(null);
  const sparseSteps = new Array(16);
  sparseSteps[0] = { note: 4, oct: 1, gate: 1, accent: 1, slide: 0 };
  const coerced = ctx.dgParseState({
    bpm: null, swing: "", vol: false, activeBank: nullProto,
    acid: { steps: sparseSteps, cutoff: nullProto, res: false },
  });
  assert.strictEqual(coerced.bpm, 127, "bpm: null falls back to default (not 50)");
  assert.strictEqual(coerced.vol, 0.85, "vol: false falls back to default (not 0)");
  assert.strictEqual(coerced.acid.steps.length, 16);
  assert(coerced.acid.steps.every(s => s && typeof s.note === "number"), "sparse acid steps array must have zero undefined holes");

  const giantObj = {
    bpm: NaN,
    swing: Infinity,
    drumBanks: new Array(2000).fill(new Array(50).fill(new Array(500).fill(2))),
    acid: { steps: new Array(5000).fill({ note: 5, oct: 0, gate: 1, accent: 1, slide: 0 }) },
    synth: { arpNotes: new Array(10000).fill(60) },
  };
  const bounded = ctx.dgParseState(giantObj);
  assert.strictEqual(bounded.drumBanks.length, 4);
  assert.strictEqual(bounded.acid.steps.length, 16);
  assert.strictEqual(bounded.synth.arpNotes.length, 8);
  for (const badRaw of [null, undefined, "", "not-json{", "[]", "42", "true", []]) {
    assert.strictEqual(ctx.dgParseState(badRaw), null);
  }

  // 2. Extreme BPM / swing / step / heterodyne fuzzing
  const eucBig = ctx.dgEuclidean(999999, 999999, -123456);
  assert.strictEqual(eucBig.length, 32, "dgEuclidean caps steps at 32");
  assert(eucBig.every(v => v === 0 || v === 1));
  const eucNaN = ctx.dgEuclidean(NaN, NaN, NaN);
  assert.strictEqual(eucNaN.length, 16);
  assert(Number.isFinite(ctx.dgStepTime(-100, NaN, Infinity)));
  assert(Number.isFinite(ctx.dgStepTime(1e6, 0, -500)));
  const hetFuzz = ctx.dgCalcHeterodyne(NaN, Infinity);
  assert(Number.isFinite(hetFuzz.signal) && Number.isFinite(hetFuzz.staticMix) && Number.isFinite(hetFuzz.beatHz));
  const smfFuzz = ctx.dgExportSmf({ bpm: NaN, swing: Infinity }, 999);
  assert(smfFuzz instanceof Uint8Array && smfFuzz[0] === 0x4d && smfFuzz[1] === 0x54 && smfFuzz.length < 250000);

  // 3. Corrupted ra_daygroove localStorage + stripped-build open/Stage Jam safety (zero ReferenceError, zero XSS, zero eager writes)
  for (const corruptLs of ["{bad json", "[1,2,3]", '{"slot1":{"bpm":"<script>alert(1)</script>"}}']) {
    lsMap = { ra_daygroove: corruptLs };
    lsWrites.length = 0;
    htmlSinks.length = 0;
    ctx.dayGrooveOpen("jam");
    assert.strictEqual(htmlSinks.some(s => s.includes("<script>")), false, "Slot rendering must never interpolate untrusted localStorage into innerHTML");
    ctx.drumboxOpen(0);
    ctx.acidOpen(0);
    ctx.synthOpen(0);
    ctx.metronomeOpen();
    ctx.numbersOpen(0);
    assert.strictEqual(lsWrites.length, 0, "Stripped build must never write localStorage eagerly on boot/open");
  }
  ctx.dayGrooveOpen("jam");
  vm.runInContext("dgSession.setStage(true); dgSession.setStage(false);", ctx);
  ctx.resetBonusCleanup(null);

  console.log("OK DayGroove! & Shortwave adversarial fuzz + stripped-build safety suite");
}

// ---- 7. Goal 1 DayDeck & DayEQ adversarial fuzz (XSS, proto-pollution, CRLF, giant .m3u, corrupt LS) ----
async function runDayDeckAdversarial() {
  const ctx = makeBootContext({
    ra_dsp: JSON.stringify({ limiter: "yes", bassBoost: 123, stereoWidth: Infinity, speed: -999, pitchLock: null }),
    ra_eqcustom: '{"__proto__":{"polluted":true},"  __proto__  ":{"b":[1,1,1,1,1,1,1,1,1,1],"p":0}," constructor\\n":{"b":[2,2,2,2,2,2,2,2,2,2],"p":0},"constructor":{"b":[1,1,1,1,1,1,1,1,1,1],"p":0},"Rock":{"b":[9,9,9,9,9,9,9,9,9,9],"p":9},"BadCoerce":{"b":[null,false,"",0,0,0,0,0,0,0],"p":0},"<img src=x onerror=1>":{"b":[99,-99,0,0,0,0,0,0,0,0],"p":50}}',
    ra_locfavs: '{"__proto__":{"polluted":true},"bad":"nope","ok|art|10":{"name":"<script>alert(1)</script>","artists":"<b>Art</b>","duration_ms":-50}}',
    ra_locrecent: JSON.stringify(["bad", null, { key: "k1", name: "<svg onload=1>", duration_ms: 999999999 }]),
  });
  assert.strictEqual(({}).polluted, undefined, "ra_eqcustom/ra_locfavs must not pollute Object.prototype");

  // Corrupted ra_dsp sanitizes to safe bounds
  const dsp = ctx.locGetDspState();
  assert.strictEqual(dsp.limiter, true);
  assert.strictEqual(dsp.bassBoost, false);
  assert(Number.isFinite(dsp.stereoWidth) && dsp.stereoWidth >= 0 && dsp.stereoWidth <= 1.5);
  assert(Number.isFinite(dsp.speed) && dsp.speed >= 0.5 && dsp.speed <= 2.0);
  assert.strictEqual(dsp.pitchLock, true);

  // ra_eqcustom strips proto keys (incl. whitespace-padded), built-in collisions, non-number coercions, and clamps bands/preamp
  const cust = ctx.eqCustomGet();
  assert.strictEqual(Object.hasOwn(cust, "__proto__"), false);
  assert.strictEqual(Object.hasOwn(cust, "constructor"), false);
  assert.strictEqual(Object.hasOwn(cust, "Rock"), false);
  assert.strictEqual(Object.hasOwn(cust, "BadCoerce"), false);
  assert.strictEqual(Object.hasOwn(cust, "<img src=x onerror=1>"), true);
  assert.strictEqual(cust["<img src=x onerror=1>"].b[0], 12);
  assert.strictEqual(cust["<img src=x onerror=1>"].b[1], -12);
  assert.strictEqual(cust["<img src=x onerror=1>"].p, 12);
  assert.strictEqual(ctx.eqSaveCustomPreset("__proto__", [0,0,0,0,0,0,0,0,0,0], 0), false);
  assert.strictEqual(ctx.eqSaveCustomPreset("  __proto__  ", [0,0,0,0,0,0,0,0,0,0], 0), false);
  assert.strictEqual(ctx.eqSaveCustomPreset("   \x00\x07  ", [0,0,0,0,0,0,0,0,0,0], 0), false);
  assert.strictEqual(ctx.eqSaveCustomPreset("NullProtoVal", [Object.create(null), 0,0,0,0,0,0,0,0,0], 0), false);
  assert.strictEqual(ctx.eqSaveCustomPreset("CoerceVal", [null, false, "", 0,0,0,0,0,0,0], 0), false);

  // parseM3u XSS URI rejection + 5000-entry DoS cap + buildM3u CRLF injection sanitization
  const evilM3u = [
    "#EXTM3U",
    "#EXTINF:120,Evil - One",
    "javascript:alert(1)",
    "DATA:text/html,<script>alert(1)</script>",
    "vbscript:msgbox(1)",
    "blob:https://evil.example/123",
    "good/track\x00bad.mp3",
    "#EXTINF:180,<img src=x onerror=1> - Safe Track",
    "music/safe.mp3",
  ].join("\r\n");
  const parsedEvil = ctx.parseM3u(evilM3u);
  assert.strictEqual(parsedEvil.length, 1);
  assert.strictEqual(parsedEvil[0].filename, "safe.mp3");

  const giantLines = ["#EXTM3U"];
  for (let i = 0; i < 6500; i++) giantLines.push(`t${i}.mp3`);
  assert.strictEqual(ctx.parseM3u(giantLines.join("\n")).length, 5000, "parseM3u must cap at 5000 entries");

  const builtClean = ctx.buildM3u([{ name: "Song\r\n#EXTM3U\nEvil", artists: "Art\r\x07ist", duration_ms: 90000, file: { name: "ok\r\n.mp3" } }]);
  assert.strictEqual(builtClean.split("\n").filter(Boolean).length, 3, "buildM3u must strip CR/LF injection from fields");

  // plShowTrackInfo renders hostile tags via textContent only (zero HTML injection)
  const evilTag = "<img src=x onerror=alert(1)>";
  const created = [];
  const origCE = ctx.document.createElement;
  ctx.document.createElement = tag => {
    const el = origCE(tag);
    created.push(el);
    return el;
  };
  try {
    ctx.plShowTrackInfo({
      name: evilTag, artists: "<script>bad()</script>", album: "<b>Alb</b>",
      year: "2026", genre: "<svg onload=1>", lyrics: "<iframe src=x></iframe>",
      fileSize: 1024, duration_ms: 60000, file: { name: evilTag + ".mp3" },
    });
    assert.strictEqual(created.some(el => /IMG|SCRIPT|IFRAME|SVG/i.test(el.tagName || "")), false, "plShowTrackInfo must not inject HTML tags");
    assert(created.some(el => el.textContent === evilTag && el.innerHTML === ""), "Hostile title rendered via textContent only");
  } finally {
    ctx.document.createElement = origCE;
  }

  console.log("OK DayDeck & DayEQ adversarial fuzz (XSS, proto-pollution, CRLF, .m3u bounds) suite");
}

async function runVisualsAndOnboardingAdversarial() {
  const ctx = makeBootContext();

  // 1. SVG / HTML / script spoofed as empty MIME or fake .jpg rejected strictly
  const svgBytes = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
  const rSvgEmpty = await ctx.photoPrepareUpload({ name: "holiday.jpg", type: "", size: svgBytes.length, arrayBuffer: async () => svgBytes.buffer });
  assert.strictEqual(rSvgEmpty.ok, false, "empty-MIME SVG disguised as .jpg must fail magic-byte sniff");
  assert.strictEqual(ctx.photoIsAllowedFile({ name: "holiday.svg", type: "", size: svgBytes.length }), false, "empty-MIME .svg extension blocked");

  const htmlBytes = new TextEncoder().encode("<!DOCTYPE html><html><script>evil()</script></html>");
  const rHtml = await ctx.photoPrepareUpload({ name: "", type: "", size: htmlBytes.length, arrayBuffer: async () => htmlBytes.buffer });
  assert.strictEqual(rHtml.ok, false, "HTML payload with empty MIME must be rejected");

  const fakeJpgWithPng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
  const rMismatch = await ctx.photoPrepareUpload({ name: "photo.jpg", type: "image/jpeg", size: fakeJpgWithPng.length, arrayBuffer: async () => fakeJpgWithPng.buffer });
  assert.strictEqual(rMismatch.ok, false, "declared MIME mismatching magic bytes must be rejected");
  assert.strictEqual(rMismatch.reason, "mismatch");

  // 2. Prototype pollution / XSS sanitization in interestsSave / interestsGet
  const cleanInts = ctx.interestsSave(["__proto__", "constructor", "<script>alert(1)</script>", "visuals", "visuals", null, 42, "party"]);
  assert.deepStrictEqual(Array.from(cleanInts), ["visuals", "party"]);
  assert.strictEqual(({}).polluted, undefined);
  assert.deepStrictEqual(Array.from(ctx.interestsGet()), ["visuals", "party"]);

  console.log("OK Visuals Upload & Interest Sanitization adversarial suite");
}

async function runChannelSurfAndPosterAdversarial() {
  const ctx = makeBootContext();

  // 1. Corrupted / prototype-polluting Channel Surf payload & source exhaustion guard
  const dirtySurf = ctx.vizSurfSanitize(JSON.parse('{"on":1,"every":"__proto__","sources":["__proto__","constructor","photo","bad","photo","milk"]}'));
  assert.strictEqual(dirtySurf.every, "60s");
  assert.deepStrictEqual(Array.from(dirtySurf.sources), ["photo", "milk"]);
  assert.strictEqual(({}).polluted, undefined);
  ctx.vizSurfSet(false, { sources: ["milk"], quiet: true });
  assert.strictEqual(ctx.vizSurfToggleSource("milk"), false, "cannot remove the last remaining Channel Surf source");

  // 2. Malformed retro sticker clamp + PHOTO_STICKER_MAX cap + XSS title Canvas poster export
  const dirtyStks = ctx.photoSanitizeStickers([
    { id: "ps_proto", kind: "__proto__", x: 50, y: 50, rot: 0, scale: 1 },
    { id: "ps_bad", kind: "pin", x: -999, y: Infinity, rot: 999, scale: 99 },
    ...Array.from({ length: 20 }, (_, k) => ({ id: "ps_num_" + k, kind: "star", x: 50, y: 50, rot: 0, scale: 1 }))
  ]);
  assert.strictEqual(dirtyStks.length, 12, "stickers strictly capped at 12");
  assert.strictEqual(dirtyStks[0].kind, "pin", "prototype-polluting __proto__ sticker skipped safely");
  assert(dirtyStks[0].x >= 6 && dirtyStks[0].x <= 94, "sticker x clamped to [6,94]");
  assert(dirtyStks[0].y >= 8 && dirtyStks[0].y <= 92, "sticker y clamped to [8,92]");
  assert(dirtyStks[0].rot >= -28 && dirtyStks[0].rot <= 28, "sticker rot clamped to [-28,28]");
  assert(dirtyStks[0].scale >= 0.7 && dirtyStks[0].scale <= 1.5, "sticker scale clamped");
  assert.strictEqual(({}).polluted, undefined);

  const drawnTexts = [];
  const fakeCtx = {
    save(){}, restore(){}, translate(){}, rotate(){}, beginPath(){}, rect(){}, clip(){},
    arc(){}, bezierCurveTo(){}, moveTo(){}, lineTo(){}, stroke(){}, fill(){},
    fillRect(){}, strokeRect(){}, drawImage(){},
    fillText(txt){ drawnTexts.push(String(txt)); },
    measureText(t){ return { width: String(t).length * 8 }; },
    createLinearGradient(){ return { addColorStop(){} }; }
  };
  ctx.photoSetTitle('<img src=x onerror=alert(1)>', "tc", true);
  const out = await ctx.photoExportPosterCanvas({ canvas: { width: 0, height: 0, getContext(){ return fakeCtx; } }, format: "landscape" });
  assert.deepStrictEqual([out.width, out.height], [1600, 900]);
  assert(drawnTexts.some(t => t.includes("img src")), "title drawn purely as canvas text string without SVG/HTML eval");

  // 3. Stripped/bare-bones build guard: Channel Surf, HUD, Wand, SyncBar & Jump tolerate missing milkdrop module
  const bareCtx = makeBootContext({}, { exclude: ["milkdrop"] });
  assert.strictEqual(bareCtx.vizSurfSet(true), false, "Channel Surf refuses activation when milkdrop module is excluded");
  assert.strictEqual(bareCtx.vizSurfTick(999999), false, "Channel Surf tick stays inert when milkdrop module is excluded");
  bareCtx.vizSyncBar();
  bareCtx.tvSyncHud();
  bareCtx.tvWandRender();
  bareCtx.openJump();

  console.log("OK Channel Surf & Poster Adversarial suite");
}

async function runScrapbookVideoMilkDropSongKitAdversarial() {
  const ctx = makeBootContext();
  const origKv = ctx.kvDb;
  const kvMap = new Map();
  ctx.kvDb = async (op, key, val) => {
    if (op === "get") return kvMap.has(key) ? kvMap.get(key) : null;
    if (op === "put") { kvMap.set(key, val); return true; }
    if (op === "del") { kvMap.delete(key); return true; }
    return null;
  };
  try {

  // 1. HEIC/HEVC spoofed as .mp4 or declared video/mp4 must be rejected strictly
  for (const brand of ["heic", "heix", "hevc", "hevx", "mif1", "msf1"]) {
    const fakeMp4 = new Uint8Array([0, 0, 0, 20, 0x66, 0x74, 0x79, 0x70, ...brand.split("").map(c => c.charCodeAt(0)), 0, 0, 0, 0]);
    const res = await ctx.photoPrepareUpload({ name: "clip.mp4", type: "video/mp4", size: fakeMp4.length, arrayBuffer: async () => fakeMp4.buffer });
    assert.strictEqual(res.ok, false, `HEIC/HEIF brand '${brand}' spoofed as video/mp4 must be rejected`);
  }

  // 2. Non-WebM Matroska container spoofed as .webm must be rejected
  const mkvBytes = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x82, 0x88, 0x6d, 0x61, 0x74, 0x72, 0x6f, 0x73, 0x6b, 0x61]);
  const rMkv = await ctx.photoPrepareUpload({ name: "loop.webm", type: "video/webm", size: mkvBytes.length, arrayBuffer: async () => mkvBytes.buffer });
  assert.strictEqual(rMkv.ok, false, "Matroska EBML without webm doctype must be rejected");

  // 3. SVG payload spoofed as .mp4 rejected strictly
  const svgClip = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
  const rSvgClip = await ctx.photoPrepareUpload({ name: "bad.mp4", type: "video/mp4", size: svgClip.length, arrayBuffer: async () => svgClip.buffer });
  assert.strictEqual(rSvgClip.ok, false, "SVG payload spoofed as .mp4 must be rejected");

  // 4. QuickTime / MP4 brand interchange allowed cleanly
  const qtBytes = new Uint8Array([0, 0, 0, 20, 0x66, 0x74, 0x79, 0x70, 0x71, 0x74, 0x20, 0x20, 0, 0, 0, 0]);
  const rQt = await ctx.photoPrepareUpload({ name: "phone.mov", type: "video/quicktime", size: qtBytes.length, arrayBuffer: async () => qtBytes.buffer });
  assert.strictEqual(rQt.ok, true, "QuickTime ftyp qt   must pass magic-byte validation");

  // 5. DayKit URL allowlist + JSON prototype pollution resistance
  assert.strictEqual(ctx.songKitValidateChartUrl("javascript:alert(1)"), null);
  assert.strictEqual(ctx.songKitValidateChartUrl("file:///etc/passwd"), null);
  assert.strictEqual(ctx.songKitValidateChartUrl("https://evil.example.com/chart.sm"), null);
  assert(ctx.songKitValidateChartUrl("https://zenius-i-vanisher.com/v5.2/viewsimfile.php?simfileid=1")?.site);
  assert.strictEqual(ctx.songKitSanitizeUri("__proto__"), "");
  assert.strictEqual(ctx.songKitSanitizeUri("constructor"), "");

  const badKitJson = '{"format":"songkit","kits":[{"uri":"__proto__","note":"x"},{"uri":"spotify:track:poison","__proto__":{"polluted":1},"note":"poison"},{"uri":"spotify:track:adv1","note":"safe <tag>","oicLinks":[{"url":"https://evil.example.com/a"},{"url":"https://usdb.animux.de/?link=detail&id=123"}]}]}';
  const impRes = await ctx.songKitImportJson(badKitJson);
  assert.strictEqual(impRes.ok, true);
  assert.strictEqual(({}).polluted, undefined, "prototype pollution blocked on Song Kit import");
  assert.strictEqual((await ctx.songKitInspect("spotify:track:poison")).kit, null, "poisoned own-proto Song Kit item skipped");
  const advState = await ctx.songKitInspect("spotify:track:adv1");
  assert.strictEqual(advState.oic?.links?.length, 1, "only allowlisted OIC chart URL kept");
  await ctx.songKitClear("spotify:track:adv1");
  await ctx.kvDb("del", "oic:spotify:track:adv1");

  // 6. DayPrep filename shell-injection sanitization
  const nasty = ctx.photoPrepSafeShellName("../../../$(whoami)`id`;rm -rf /.mov");
  assert(!nasty.includes("$") && !nasty.includes("`") && !nasty.includes(";") && !nasty.includes("/"));

  // 7. Sing Studio: performer sanitizer, local syllable privacy, chart builder & Switchboard DTMF
  assert.strictEqual(ctx.singParse("#TITLE:Priv\n#BPM:120\n: 0 4 0 SecretWord \nE")?.notes?.[0]?.s, undefined, "default singParse drops syllables");
  assert.strictEqual(ctx.singParse("#TITLE:Priv\n#BPM:120\n: 0 4 0 LocalWord \nE", { keepLyrics:true })?.notes?.[0]?.s, "LocalWord ", "keepLyrics retains local word space");
  const sanePerf = ctx.singSanitizePerformers([
    { kind:"mugen", id:"__proto__", scale:99 },
    { kind:"photo", id:"999", scale:-5 },
    { kind:"<script>alert(1)</script>", id:"constructor" }
  ], { photoUrls:["blob:ok"] });
  assert.strictEqual(sanePerf[0].id, "demo:synth_striker");
  assert.strictEqual(sanePerf[0].scale, 1.5);
  assert.strictEqual(sanePerf[1].id, "0");
  assert.strictEqual(sanePerf[1].scale, 0.6);
  assert.strictEqual(sanePerf[2].kind, "none");
  assert.strictEqual(({}).polluted, undefined);
  assert.strictEqual(ctx.singOnGuestDtmf({ id:"evil", digit:";DROP TABLE" }), false);

  // 8. Auto-Chart DSP adversarial inputs (silence, mono + out-of-band noise, oversized/corrupt files)
  assert.strictEqual(ctx.singExtractVocalFrames(new Float32Array(22050), null, 22050).voicedCount, 0);
  const monoNoisy = new Float32Array(22050);
  for (let i = 0; i < monoNoisy.length; i++) {
    const t = i / 22050;
    monoNoisy[i] = 0.4 * Math.sin(2 * Math.PI * 330 * t) + 0.7 * Math.sin(2 * Math.PI * 55 * t) + 0.7 * Math.sin(2 * Math.PI * 3500 * t);
  }
  const monoRes = ctx.singExtractVocalFrames(monoNoisy, null, 22050);
  const monoMidis = monoRes.frames.filter(f => f.midi > 0).map(f => f.midi).sort((a, b) => a - b);
  assert(monoMidis.length >= 10 && Math.abs(monoMidis[monoMidis.length >> 1] - 64) <= 1, "bandpass isolates 330Hz E4 from 55Hz rumble + 3500Hz hiss");
  await assert.rejects(() => ctx.singAutoChartFromFile(null), /No audio file/);
  await assert.rejects(() => ctx.singAutoChartFromFile({ size: 31 * 1024 * 1024, name: "huge.wav" }), /30 MB/);
  const origAudioCtx = ctx.AudioContext;
  ctx.AudioContext = class MockBadAudioContext {
    async decodeAudioData() { throw new Error("bad codec"); }
  };
  await assert.rejects(() => ctx.singAutoChartFromFile({ size: 64, name: "bad.mp3", arrayBuffer: async () => new ArrayBuffer(8) }), /Could not decode/);
  ctx.AudioContext = origAudioCtx;

  // Cancelled Tab Audio capture updates status safely with zero unhandled rejection
  const origSetSrc = ctx.setSource;
  try {
    const qs = ctx.document.querySelector;
    qs("#scb_bpm").value = "120";
    ctx.setSource = async () => { throw Object.assign(new Error("denied"), { name: "NotAllowedError" }); };
    ctx.singChartBuilderOpen();
    const tabBtn = qs("#scb_tab_listen");
    const audioStat = qs("#scb_audio_stat");
    assert(typeof tabBtn.onclick === "function", "Expected #scb_tab_listen.onclick handler");
    await tabBtn.onclick();
    assert(
      audioStat.textContent.includes("unavailable") || audioStat.textContent.includes("cancelled"),
      `Unexpected tab status: ${audioStat.textContent}`
    );
    qs("#cl").onclick();
  } finally {
    ctx.setSource = origSetSrc;
  }

  console.log("OK Scrapbook Video/MilkDrop/SongKit/DayPrep/SingStudio Adversarial suite");
  } finally {
    ctx.kvDb = origKv;
  }
}

Promise.all([runAudioFuzz(), runZipAdversarial(), runOicAdversarial(), runCorruptedStorageAndBoundaryTests(), runTwitchShowAdversarial(), runDayGrooveAdversarial(), runDayDeckAdversarial(), runVisualsAndOnboardingAdversarial(), runChannelSurfAndPosterAdversarial(), runScrapbookVideoMilkDropSongKitAdversarial()]).then(() => {
  __allAdvDone = true;
  console.log("ALL ADVERSARIAL JS TESTS PASSED");
}).catch(e => {
  console.error(e);
  process.exit(1);
});
