"use strict";
/* DayAmp JS unit tests (zero npm deps; uses Node stdlib assert + fs + vm). */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.resolve(__dirname, "..");
const readJs = name => fs.readFileSync(path.join(ROOT, "src", "js", name), "utf8");

const getLex = (ctx, names) => vm.runInContext(`({ ${names.join(", ")} })`, ctx);

function makePureContext(extra = {}) {
  const store = new Map();
  const ctx = {
    Math, Number, String, Boolean, Array, Object, Set, Map, WeakMap, RegExp, Date, JSON, URL, URLSearchParams, Error,
    Uint8Array, Int32Array, Float32Array, Float64Array, TextDecoder, TextEncoder, Blob, Intl, atob, btoa,
    isFinite, parseFloat, parseInt, decodeURIComponent, encodeURIComponent,
    AbortController: typeof AbortController !== "undefined" ? AbortController : class { abort() {} },
    localStorage: {
      getItem: k => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: k => store.delete(k),
    },
    ...extra,
  };
  vm.createContext(ctx);
  return ctx;
}

function makeMockEl() {
  const noop = () => {};
  const ctx2d = new Proxy({
    canvas: { width: 259, height: 50, clientWidth: 259, clientHeight: 50 },
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: () => ({ addColorStop: noop }),
    measureText: () => ({ width: 24 }),
    getImageData: () => ({ data: new Uint8ClampedArray(16) }),
  }, { get: (t, prop) => (prop in t ? t[prop] : noop) });
  const classes = new Set();
  const base = {
    style: new Proxy({ setProperty: noop, removeProperty: noop, getPropertyValue: () => "" }, {
      get: (t, k) => (k in t ? t[k] : ""),
      set: () => true,
    }),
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
    prepend: noop, insertBefore: noop, replaceChildren: noop, replaceChild: noop, after: noop, before: noop, remove: noop,
    setPointerCapture: noop, blur: noop, focus: noop, click: noop,
    setAttribute: noop, removeAttribute: noop, getAttribute: () => null, hasAttribute: () => false,
    contains: () => false, closest: () => null, parentElement: null,
    querySelector: () => makeMockEl(),
    querySelectorAll: () => [],
    getContext: () => ctx2d,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 20, right: 100, bottom: 20 }),
    canPlayType: () => "probably",
  };
  base.parentElement = base;
  return base;
}

function makeBrowserContext() {
  const bootDocListeners = [];
  const bootWinListeners = [];
  const els = new Map();
  const getEl = sel => {
    if (!els.has(sel)) els.set(sel, makeMockEl());
    return els.get(sel);
  };
  const ctx = makePureContext({
    Uint8ClampedArray,
    location: { origin: "http://127.0.0.1:8600", pathname: "/", hash: "", href: "http://127.0.0.1:8600/", search: "" },
    history: { replaceState: () => {} },
    navigator: { mediaDevices: null, getGamepads: () => [] },
    performance: { now: () => 0 },
    crypto: { getRandomValues: a => a.fill(1), subtle: null },
    indexedDB: { open: () => ({}) },
    getComputedStyle: () => ({ fontFamily: "Arial", getPropertyValue: () => "" }),
    AudioContext: null,
    webkitAudioContext: null,
    innerWidth: 1400, innerHeight: 900, devicePixelRatio: 1,
    MIC_PAGE: false,
    PARTY_PAGE: false,
    PHOTO_PAGE: false,
    $: getEl,
    $$: () => [],
    Image: class { constructor() { this.crossOrigin = ""; } },
    Element: class {},
    addEventListener: (ev, fn, cap) => bootWinListeners.push({ ev, fn, cap: !!cap }),
    removeEventListener: (ev, fn, cap) => {
      for (let i = bootWinListeners.length - 1; i >= 0; i--) {
        if (bootWinListeners[i].ev === ev && bootWinListeners[i].fn === fn && bootWinListeners[i].cap === !!cap) bootWinListeners.splice(i, 1);
      }
    },
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
    setInterval: () => 0,
    clearInterval: () => {},
    setTimeout: () => 0,
    clearTimeout: () => {},
    fetch: async () => ({ ok: false, status: 404, json: async () => ({}), text: async () => "" }),
    console: { log: () => {}, warn: () => {}, error: console.error },
    document: {
      body: makeMockEl(),
      head: makeMockEl(),
      documentElement: makeMockEl(),
      title: "",
      hidden: false,
      visibilityState: "visible",
      querySelector: getEl,
      querySelectorAll: () => [],
      getElementById: id => getEl("#" + id),
      createElement: () => makeMockEl(),
      createTextNode: s => String(s),
      createDocumentFragment: () => makeMockEl(),
      addEventListener: (ev, fn, cap) => bootDocListeners.push({ ev, fn, cap: !!cap }),
      removeEventListener: (ev, fn, cap) => {
        for (let i = bootDocListeners.length - 1; i >= 0; i--) {
          if (bootDocListeners[i].ev === ev && bootDocListeners[i].fn === fn && bootDocListeners[i].cap === !!cap) bootDocListeners.splice(i, 1);
        }
      },
      fonts: null,
    },
  });
  ctx.__bootDocListeners = bootDocListeners;
  ctx.__bootWinListeners = bootWinListeners;
  ctx.window = ctx;
  ctx.self = ctx;
  return ctx;
}

function sine(hz, sr = 48000, n = 2048, amp = 0.5) {
  const buf = new Float32Array(n);
  for (let i = 0; i < n; i++) buf[i] = amp * Math.sin(2 * Math.PI * hz * i / sr);
  return buf;
}

// ---- 1. Pure sing-pitch.js tests ----
{
  const ctx = makePureContext();
  vm.runInContext(readJs("sing-pitch.js"), ctx, { filename: "sing-pitch.js" });
  const { hzMidi, singFold, SING_FLOOR, SING_LO, SING_HI } = getLex(ctx, ["hzMidi", "singFold", "SING_FLOOR", "SING_LO", "SING_HI"]);

  assert(Math.abs(hzMidi(440) - 69) < 1e-6);
  assert(Math.abs(singFold(57, 69) - 69) < 1e-6);

  for (const target of [440, 261.63]) {
    const rYin = ctx.singYin(sine(target), 48000);
    assert(rYin.hz !== null && Math.abs(rYin.hz - target) < 1.5, `singYin ${target} -> ${rYin.hz}`);
    assert(rYin.clarity > 0.85, `singYin clarity ${rYin.clarity}`);

    const T = ctx.singDywaNew();
    const rDy = ctx.singDywa(sine(target), 48000, SING_FLOOR, SING_LO, SING_HI, T);
    assert(rDy.hz !== null && Math.abs(rDy.hz - target) < 2.0, `singDywa ${target} -> ${rDy.hz}`);
  }

  assert.strictEqual(ctx.singYin(new Float32Array(2048), 48000).hz, null);
  assert.strictEqual(ctx.singYin(sine(440, 48000, 2048, 0.0005), 48000).hz, null);
  assert.strictEqual(ctx.singYin(sine(40), 48000).hz, null);
  // Fundamental below lo gate (440 Hz when lo=500) cannot match any subharmonic and must return null
  assert.strictEqual(ctx.singYin(sine(440), 48000, SING_FLOOR, 500, 1100).hz, null);
  console.log("OK sing-pitch.js unit tests");
}

// ---- 2. Pure milk-guard.js tests ----
{
  const ctx = makePureContext();
  vm.runInContext(readJs("milk-guard.js"), ctx, { filename: "milk-guard.js" });

  assert.strictEqual(ctx.milkEqBad(""), null);
  assert.strictEqual(ctx.milkEqBad(null), null);
  assert.strictEqual(ctx.milkEqBad("a['zoom'] = a['zoom'] + 0.1 * Math.sin(a['time']);"), null);
  assert.strictEqual(ctx.milkEqBad("a['megabuf'][0] = a['gmegabuf'][1] * 2;"), null);
  assert.strictEqual(
    ctx.milkEqBad("var mdparser_i; for(mdparser_i=0;mdparser_i<10;mdparser_i++){a['x']=a['x']+1;}"),
    null
  );
  assert.strictEqual(
    ctx.milkEqBad("a['q1'] = (function(){ return Math.max(0, a['bass']); })();"),
    null
  );
  assert.strictEqual(ctx.milkPresetBad({ init_eqs_str: "a['q1'] = 1;", shapes: [{ frame_eqs_str: "a['r'] = 0.5;" }] }), null);

  assert.notStrictEqual(ctx.milkEqBad("window.alert(1)"), null);
  assert.notStrictEqual(ctx.milkEqBad("a['megabuf'] = 1;"), null);
  assert.notStrictEqual(ctx.milkEqBad("a['constructor'] = 1;"), null);
  console.log("OK milk-guard.js unit tests");
}

// ---- 3. Pure audio-tags.js tests ----
function u16be(n) { return [(n >> 8) & 0xff, n & 0xff]; }
function u32be(n) { return [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff]; }
function u32le(n) { return [n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff, (n >>> 24) & 0xff]; }
function synchsafe(n) { return [(n >> 21) & 0x7f, (n >> 14) & 0x7f, (n >> 7) & 0x7f, n & 0x7f]; }
function ascii(s) { return [...s].map(c => c.charCodeAt(0)); }
function mockFile(u8) {
  return {
    size: u8.length,
    slice(a = 0, b = u8.length) {
      const sub = u8.slice(a, b);
      return { arrayBuffer: async () => sub.buffer.slice(sub.byteOffset, sub.byteOffset + sub.byteLength) };
    },
  };
}

async function runAudioTagTests() {
  const ctx = makePureContext();
  vm.runInContext(readJs("audio-tags.js"), ctx, { filename: "audio-tags.js" });

  // ID3v2.3
  const f1 = [...ascii("TIT2"), ...u32be(6), 0, 0, 3, ...ascii("Hello")];
  const f2 = [...ascii("TPE1"), ...u32be(6), 0, 0, 3, ...ascii("Miles")];
  const id3v23 = Uint8Array.from([...ascii("ID3"), 3, 0, 0, ...synchsafe(f1.length + f2.length), ...f1, ...f2]);
  const r23 = ctx.locID3(id3v23);
  assert.strictEqual(r23.title, "Hello");
  assert.strictEqual(r23.artist, "Miles");

  // ID3v2.4 synchsafe frame
  const f24 = [...ascii("TALB"), ...synchsafe(7), 0, 0, 3, ...ascii("Blue\0!")];
  const id3v24 = Uint8Array.from([...ascii("ID3"), 4, 0, 0, ...synchsafe(f24.length), ...f24]);
  const r24 = ctx.locID3(id3v24);
  assert.strictEqual(r24.album, "Blue");

  // ID3v1
  const v1 = new Uint8Array(128);
  v1.set(ascii("TAG"), 0);
  v1.set(ascii("TrackName"), 3);
  v1.set(ascii("ArtistName"), 33);
  v1.set(ascii("AlbumName"), 63);
  const rv1 = ctx.locV1(v1);
  assert.strictEqual(rv1.title, "TrackName");
  assert.strictEqual(rv1.artist, "ArtistName");
  assert.strictEqual(rv1.album, "AlbumName");

  // FLAC VORBIS_COMMENT
  const vendor = ascii("test");
  const c1 = ascii("TITLE=FlacSong");
  const c2 = ascii("ARTIST=FlacBand");
  const vc = [...u32le(vendor.length), ...vendor, ...u32le(2), ...u32le(c1.length), ...c1, ...u32le(c2.length), ...c2];
  const flac = Uint8Array.from([...ascii("fLaC"), 0x84, (vc.length >> 16) & 0xff, (vc.length >> 8) & 0xff, vc.length & 0xff, ...vc]);
  const rFlac = ctx.locFLAC(flac);
  assert.strictEqual(rFlac.title, "FlacSong");
  assert.strictEqual(rFlac.artist, "FlacBand");

  // Ogg OpusTags
  const ogg = Uint8Array.from([...ascii("OggS\x00\x02"), ...ascii("OpusTags"), ...vc]);
  const rOgg = ctx.locOgg(ogg);
  assert.strictEqual(rOgg.title, "FlacSong");

  // RIFF WAVE LIST/INFO
  const inam = [...ascii("INAM"), ...u32le(4), ...ascii("Wav1")];
  const listBody = [...ascii("INFO"), ...inam];
  const wav = Uint8Array.from([...ascii("RIFF"), ...u32le(4 + 8 + listBody.length), ...ascii("WAVE"), ...ascii("LIST"), ...u32le(listBody.length), ...listBody]);
  const rWav = await ctx.locRIFF(mockFile(wav));
  assert.strictEqual(rWav.title, "Wav1");

  // MP4 moov -> udta -> meta -> ilst -> ©nam
  const atom = (ty, payload) => [...u32be(8 + payload.length), ...ascii(ty), ...payload];
  const dataBox = atom("data", [0, 0, 0, 1, 0, 0, 0, 0, ...ascii("Mp4Song")]);
  const namBox = [...u32be(8 + dataBox.length), 0xa9, ...ascii("nam"), ...dataBox];
  const metaPayload = [0, 0, 0, 0, ...atom("ilst", namBox)];
  const moovBox = atom("moov", atom("udta", atom("meta", metaPayload)));
  const rMp4 = await ctx.locMP4(mockFile(Uint8Array.from(moovBox)));
  assert.strictEqual(rMp4.title, "Mp4Song");
  assert.strictEqual(u16be(1)[1], 1);

  // Goal 1: Extended audio-tags.js helpers & rich metadata (year, genre, track, lyrics, audio telemetry, ID3v2.2)
  assert.strictEqual(ctx.audioTagsEstimateBitrate(4800000, 120), 320);
  assert.strictEqual(ctx.audioTagsEstimateBitrate(0, 120), 0);
  assert.strictEqual(ctx.audioTagsEstimateBitrate(1000, 0), 0);
  assert.strictEqual(ctx.audioFormatGenre("(17)"), "Rock");
  assert.strictEqual(ctx.audioFormatGenre("(0)"), "Blues");
  assert.strictEqual(ctx.audioFormatGenre("(17)Indie Rock"), "Indie Rock");
  assert.strictEqual(ctx.audioFormatGenre("(17)(18)"), "Rock, Techno");
  assert.strictEqual(ctx.audioFormatGenre("13"), "Pop");
  assert.strictEqual(ctx.audioFormatGenre(17), "Rock");
  assert.strictEqual(ctx.audioFormatGenre("Synthwave"), "Synthwave");
  assert.strictEqual(ctx.audioFormatGenre("(999)"), "");
  assert.strictEqual(ctx.audioParseYear("2024-05-12"), "2024");
  assert.strictEqual(ctx.audioParseTrack("03/12"), 3);

  // ID3v2.3/2.4 extended frames: TDRC, TCON, TRCK, USLT (LRC synced) + plain text
  const mk23 = (id, payload) => [...ascii(id), ...u32be(payload.length), 0, 0, ...payload];
  const usltBody = [3, ...ascii("eng"), 0, ...ascii("[00:01.00]Hello DayDeck\n[00:05.00]Keep Rolling")];
  const ext23Frames = [
    ...mk23("TIT2", [3, ...ascii("Neon Pulse")]),
    ...mk23("TPE1", [3, ...ascii("DayAmp Crew")]),
    ...mk23("TDRC", [3, ...ascii("2026-11-27")]),
    ...mk23("TCON", [3, ...ascii("(18)")]),
    ...mk23("TRCK", [3, ...ascii("4/10")]),
    ...mk23("USLT", usltBody),
  ];
  const rExt23 = ctx.locID3(Uint8Array.from([...ascii("ID3"), 3, 0, 0, ...synchsafe(ext23Frames.length), ...ext23Frames]));
  assert.strictEqual(rExt23.year, "2026");
  assert.strictEqual(rExt23.genre, "Techno");
  assert.strictEqual(rExt23.track, 4);
  assert(rExt23.lyrics.includes("[00:01.00]Hello DayDeck"));

  // ID3v2.2 3-byte headers: TT2, TP1, TAL, TYE, TCO, TRK, ULT
  const mk22 = (id, payload) => [...ascii(id), (payload.length >> 16) & 0xff, (payload.length >> 8) & 0xff, payload.length & 0xff, ...payload];
  const ext22Frames = [
    ...mk22("TT2", [0, ...ascii("Retro Wave")]),
    ...mk22("TP1", [0, ...ascii("Analog")]),
    ...mk22("TAL", [0, ...ascii("Tape 98")]),
    ...mk22("TYE", [0, ...ascii("1998")]),
    ...mk22("TCO", [0, ...ascii("(8)")]),
    ...mk22("TRK", [0, ...ascii("2/8")]),
    ...mk22("ULT", [0, ...ascii("eng"), 0, ...ascii("Plain lyric line 1\nLine 2")]),
  ];
  const rExt22 = ctx.locID3(Uint8Array.from([...ascii("ID3"), 2, 0, 0, ...synchsafe(ext22Frames.length), ...ext22Frames]));
  assert.strictEqual(rExt22.title, "Retro Wave");
  assert.strictEqual(rExt22.artist, "Analog");
  assert.strictEqual(rExt22.album, "Tape 98");
  assert.strictEqual(rExt22.year, "1998");
  assert.strictEqual(rExt22.genre, "Jazz");
  assert.strictEqual(rExt22.track, 2);
  assert(rExt22.lyrics.includes("Plain lyric line 1"));

  // ID3v1.1 year, track, genre
  const v11 = new Uint8Array(128);
  v11.set(ascii("TAG"), 0);
  v11.set(ascii("V11 Song"), 3);
  v11.set(ascii("V11 Art"), 33);
  v11.set(ascii("V11 Alb"), 63);
  v11.set(ascii("1999"), 93);
  v11[125] = 0; v11[126] = 7; v11[127] = 17;
  const rv11 = ctx.locV1(v11);
  assert.strictEqual(rv11.year, "1999");
  assert.strictEqual(rv11.track, 7);
  assert.strictEqual(rv11.genre, "Rock");

  // FLAC STREAMINFO (48kHz stereo) + Vorbis DATE/GENRE/TRACKNUMBER/LYRICS
  const si = new Array(34).fill(0);
  si[10] = (48000 >>> 12) & 0xff; si[11] = (48000 >>> 4) & 0xff; si[12] = ((48000 & 0xf) << 4) | (1 << 1);
  const vcEntry = s => { const a = ascii(s); return [...u32le(a.length), ...a]; };
  const vcRich = [
    ...vcEntry("test"), ...u32le(5),
    ...vcEntry("TITLE=FlacRich"),
    ...vcEntry("DATE=2023"),
    ...vcEntry("GENRE=Electronic"),
    ...vcEntry("TRACKNUMBER=5"),
    ...vcEntry("LYRICS=Line A\nB"),
  ];
  const flacRich = Uint8Array.from([
    ...ascii("fLaC"),
    0x00, 0, 0, 34, ...si,
    0x84, (vcRich.length >> 16) & 0xff, (vcRich.length >> 8) & 0xff, vcRich.length & 0xff, ...vcRich,
  ]);
  const rFlacRich = ctx.locFLAC(flacRich);
  assert.strictEqual(rFlacRich.sampleRate, 48000);
  assert.strictEqual(rFlacRich.channels, 2);
  assert.strictEqual(rFlacRich.year, "2023");
  assert.strictEqual(rFlacRich.genre, "Electronic");
  assert.strictEqual(rFlacRich.track, 5);
  assert(rFlacRich.lyrics.includes("Line A"));

  // MP4 ©day, ©gen, gnre (1-based), trkn, ©lyr
  const mp4Data = (typeInt, bytes) => atom("data", [0, 0, 0, typeInt, 0, 0, 0, 0, ...bytes]);
  const mp4Ilst = [
    ...[...u32be(8 + mp4Data(1, ascii("2021-03-04")).length), 0xa9, ...ascii("day"), ...mp4Data(1, ascii("2021-03-04"))],
    ...atom("gnre", mp4Data(0, [0, 18])), // 18 -> 1-based -> index 17 = Rock
    ...atom("trkn", mp4Data(0, [0, 0, 0, 6, 0, 12, 0, 0])),
    ...[...u32be(8 + mp4Data(1, ascii("MP4 Lyrics")).length), 0xa9, ...ascii("lyr"), ...mp4Data(1, ascii("MP4 Lyrics"))],
  ];
  const rMp4Rich = await ctx.locMP4(mockFile(Uint8Array.from(atom("moov", atom("udta", atom("meta", [0, 0, 0, 0, ...atom("ilst", mp4Ilst)]))))));
  assert.strictEqual(rMp4Rich.year, "2021");
  assert.strictEqual(rMp4Rich.genre, "Rock");
  assert.strictEqual(rMp4Rich.track, 6);
  assert.strictEqual(rMp4Rich.lyrics, "MP4 Lyrics");

  // RIFF/WAV fmt chunk (44100 Hz, 2ch, 16-bit PCM = 1411 kbps) + LIST/INFO ICRD/IGNR/ITRK
  const fmtBody = [1, 0, 2, 0, ...u32le(44100), ...u32le(176400), 4, 0, 16, 0];
  const infoRich = [
    ...ascii("INFO"),
    ...ascii("INAM"), ...u32le(6), ...ascii("Studio"),
    ...ascii("ICRD"), ...u32le(4), ...ascii("2025"),
    ...ascii("IGNR"), ...u32le(4), ...ascii("Funk"),
    ...ascii("ITRK"), ...u32le(2), ...ascii("09"),
  ];
  const wavRich = Uint8Array.from([
    ...ascii("RIFF"), ...u32le(4 + 8 + fmtBody.length + 8 + infoRich.length), ...ascii("WAVE"),
    ...ascii("fmt "), ...u32le(fmtBody.length), ...fmtBody,
    ...ascii("LIST"), ...u32le(infoRich.length), ...infoRich,
  ]);
  const rWavRich = await ctx.locRIFF(mockFile(wavRich));
  assert.strictEqual(rWavRich.title, "Studio");
  assert.strictEqual(rWavRich.year, "2025");
  assert.strictEqual(rWavRich.genre, "Funk");
  assert.strictEqual(rWavRich.track, 9);
  assert.strictEqual(rWavRich.sampleRate, 44100);
  assert.strictEqual(rWavRich.channels, 2);
  assert.strictEqual(rWavRich.kbps, 1411);

  // MP3 frame header scan (MPEG-1 Layer III, 320 kbps = idx 14, 44100 Hz = idx 0, Stereo = mode 0)
  const mp3Hdr = Uint8Array.from([0x00, 0x00, 0xff, 0xfb, 0xe0, 0x00, 0x00, 0x00]);
  const rMp3 = ctx.locMp3Header(mp3Hdr);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(rMp3)), { kbps: 320, sampleRate: 44100, channels: 2 });

  // ID3v2.4 frame unsync + DLI order: unsync MUST run before stripping 4-byte DLI (so 0xFF 0x00 inside DLI does not corrupt encoding byte)
  const dliUnsyncPayload = [0x00, 0x00, 0xff, 0x00, 0x03, 0x03, ...ascii("Hi")]; // DLI after unsync = [0,0,0xff,3] (4 bytes), body = [3, 'H', 'i']
  const f24Unsync = [...ascii("TIT2"), ...synchsafe(dliUnsyncPayload.length), 0, 0x03, ...dliUnsyncPayload];
  const r24Unsync = ctx.locID3(Uint8Array.from([...ascii("ID3"), 4, 0, 0, ...synchsafe(f24Unsync.length), ...f24Unsync]));
  assert.strictEqual(r24Unsync.title, "Hi", "ID3v2.4 unsync must run before stripping 4-byte DLI");

  console.log("OK audio-tags.js unit tests");
}

// ---- 4. Mock-browser full script load + simfile / Sing / OIC / LRC parser tests ----
async function runParserTests() {
  const ctx = makeBrowserContext();
  const loader = readJs("boot-loader.js");
  const order = ["sing-pitch.js", ...[...loader.matchAll(/"\/src\/js\/([^"]+)"/g)].map(m => m[1])];
  assert(order.includes("arcade-eggs.js"), "boot-loader.js missing arcade-eggs.js");
  for (const name of order) {
    vm.runInContext(readJs(name), ctx, { filename: name });
  }

  // simfile parser
  const sm = [
    "#TITLE:Test Chart;",
    "#ARTIST:D;",
    "#OFFSET:0.000;",
    "#BPMS:0.000=120.000;",
    "#NOTES:dance-single::Easy:3::",
    "1000\n0100\n0010\n0001,",
    "1000\n0100\n0010\n0001;",
  ].join("\n");
  const parsedSm = ctx.simParse(sm);
  assert.strictEqual(parsedSm.title, "Test Chart");
  assert.strictEqual(parsedSm.charts.length, 1);
  assert.strictEqual(parsedSm.charts[0].sec.length, 8);

  // Sing UltraStar parser + scorer
  const usTxt = [
    "#TITLE:Sing Song",
    "#ARTIST:Singer",
    "#BPM:120",
    "#GAP:0",
    ": 0 4 9 La",
    ": 4 4 9 La",
    "E",
  ].join("\n");
  const chart = ctx.singParse(usTxt);
  assert(chart && chart.notes.length === 2);
  const frames = [];
  for (let t = 0; t < 1.0; t += 0.02) frames.push({ t, hz: 440 });
  const score = ctx.singScore(chart, frames, { diff: "normal" });
  assert(score.score >= 9500 && score.grade === "S", `expected S score, got ${score.score}`);

  // Oops I Charted row filtering
  const oicJson = JSON.stringify([
    { url: "https://usdb.animux.de/?link=detail&id=1", title: "Sing Song", artist: "Singer", kind: "ultrastar", txt: usTxt },
    { url: "https://evil.example/chart", title: "Bad Host", artist: "X", kind: "ultrastar" },
    { url: "javascript:alert(1)", title: "XSS", artist: "X", kind: "etterna" },
  ]);
  const oicParsed = ctx.oicRows(oicJson);
  assert.strictEqual(oicParsed.rows.length, 1);
  assert.strictEqual(oicParsed.bad, 2);

  // LRC parser: multi-tags, CRLF, BOM, and [offset:+/-ms] header support
  const lrc = ctx.parseLRC("\uFEFF[offset:500]\r\n[00:10.50][00:30.00]Chorus\r\n[00:00.20]Intro\r\n");
  assert.strictEqual(lrc.length, 3);
  assert.strictEqual(lrc[0].text, "Intro");
  assert.strictEqual(lrc[0].t, 0);
  assert.strictEqual(lrc[1].t, 10000);
  assert.strictEqual(lrc[2].t, 29500);
  const lrcDelay = ctx.parseLRC("[offset:-300]\n[00:01.00]Delayed\n");
  assert.strictEqual(lrcDelay[0].t, 1300);

  // Theme integrity across all built-in + new retro themes
  const themeKeys = vm.runInContext("Object.keys(THEMES)", ctx);
  assert(themeKeys.length >= 21, `expected >= 21 themes, got ${themeKeys.length}`);
  for (const k of ["steel", "phosphor", "minidisc", "dmg", "outrun", "cassette", "tr808", "nomad", "paper", "vfd", "daycast", "snes", "noir", "chameleon"]) {
    assert(themeKeys.includes(k), `missing theme ${k}`);
  }
  for (const k of themeKeys) {
    const info = vm.runInContext(`THEMES[${JSON.stringify(k)}]`, ctx);
    assert(typeof info.name === "string" && info.name.length > 0, `empty theme name for ${k}`);
    if (k !== "chameleon") {
      assert(Array.isArray(info.vis) && info.vis.length === 3, `invalid vis array for ${k}`);
      for (const tokKey of ["frame", "lcd", "on", "acc"]) {
        assert(typeof info[tokKey] === "string" && info[tokKey].length > 0, `missing ${tokKey} for ${k}`);
      }
    }
    ctx.applyTheme(k);
    assert.strictEqual(ctx.document.body.dataset.theme, k);
    assert.strictEqual(ctx.loClean({ ra_theme: k }).kept, 1);
    const cols = ctx.stepCols(vm.runInContext("T.lcd", ctx));
    assert(cols[4] && cols[8] && cols[16], `missing stepCols for ${k}`);
  }
  assert.strictEqual(vm.runInContext("THEMES.daycast.name", ctx), "Daycast '99");
  assert.strictEqual(vm.runInContext("Object.hasOwn(THEMES, 'dreamcast')", ctx), false);
  ctx.applyTheme("dreamcast");
  assert.strictEqual(ctx.document.body.dataset.theme, "daycast");
  const legacyDcLo = ctx.loClean({ ra_theme: "dreamcast" });
  assert.strictEqual(legacyDcLo.kept, 1);
  assert.strictEqual(legacyDcLo.v.ra_theme, "daycast");
  ctx.applyTheme("steel");

  // Egg registry integrity + bonus interactive eggs + Konami overlap handling
  const cheatList = ctx.cheatRows();
  assert(Array.isArray(cheatList) && cheatList.length > 50, `expected > 50 cheatRows, got ${cheatList.length}`);
  const cheatKeys = new Set();
  for (const row of cheatList) {
    assert(typeof row.key === "string" && row.key.length > 0, "empty cheat key");
    assert(!cheatKeys.has(row.key), `duplicate cheat key ${row.key}`);
    cheatKeys.add(row.key);
    assert.notStrictEqual(row.v, "(no description yet)", `missing description for ${row.k}`);
  }
  for (const k of ["SRCH:numbers", "SRCH:808", "SRCH:synth", "SRCH:virtualpiano", "SRCH:arcade", "SRCH:acid", "SRCH:simon", "SRCH:songless", "SRCH:trivia", "SRCH:jeopardy", "SRCH:whoseline", "SRCH:theglow", "SRCH:konami"]) {
    assert(cheatKeys.has(k), `missing cheat key ${k}`);
  }

  const presets = getLex(ctx, ["DRUM_PRESETS"]).DRUM_PRESETS;
  assert.strictEqual(presets.length, 4);
  for (const p of presets) {
    assert(Number.isInteger(p.bpm) && p.bpm >= 80 && p.bpm <= 160, `invalid bpm ${p.bpm}`);
    assert.strictEqual(p.rows.length, 4);
    for (const r of p.rows) {
      assert.strictEqual(r.length, 16);
      assert(r.every(v => v === 0 || v === 1));
    }
  }

  const bonusConst = getLex(ctx, ["SYNTH_KEYS", "SYNTH_RIFFS", "ARCADE_COLS", "ARCADE_ROWS", "ACID_SCALES", "SIMON_PADS"]);
  assert.strictEqual(bonusConst.SYNTH_KEYS.length, 13);
  assert.strictEqual(bonusConst.SYNTH_RIFFS.length, 3);
  for (const riff of bonusConst.SYNTH_RIFFS) {
    assert(riff.seq.every(idx => idx === -1 || (Number.isInteger(idx) && idx >= 0 && idx < 13)));
  }
  assert.strictEqual(bonusConst.ARCADE_COLS, 8);
  assert.strictEqual(bonusConst.ARCADE_ROWS, 4);
  assert.strictEqual(bonusConst.ACID_SCALES.length, 3);
  for (const sc of bonusConst.ACID_SCALES) {
    assert(Array.isArray(sc.hz) && sc.hz.length === 8 && sc.hz.every(v => typeof v === "number" && v > 0));
  }
  assert.strictEqual(bonusConst.SIMON_PADS.length, 4);
  for (const pad of bonusConst.SIMON_PADS) {
    assert(typeof pad.hz === "number" && pad.hz > 100);
  }

  assert.strictEqual(ctx.phreak("numbers"), true);
  assert.strictEqual(ctx.phreak("uvb76"), true);
  assert.strictEqual(ctx.phreak("808"), true);
  assert.strictEqual(ctx.phreak("drumbox"), true);
  assert.strictEqual(ctx.phreak("synth"), true);
  assert.strictEqual(ctx.phreak("casio"), true);
  assert.strictEqual(ctx.phreak("arcade"), true);
  assert.strictEqual(ctx.phreak("breakout"), true);
  assert.strictEqual(ctx.phreak("acid"), true);
  assert.strictEqual(ctx.phreak("303"), true);
  assert.strictEqual(ctx.phreak("simon"), true);
  assert.strictEqual(ctx.phreak("tones"), true);
  assert.strictEqual(ctx.phreak("songless"), true);
  assert.strictEqual(ctx.phreak("dayless"), true);
  assert.strictEqual(ctx.phreak("heardle"), true);
  assert.strictEqual(ctx.phreak("trivia"), true);
  assert.strictEqual(ctx.phreak("daytrivia"), true);
  assert.strictEqual(ctx.phreak("quiz"), true);
  assert.strictEqual(ctx.phreak("dayquiz"), true);
  assert.strictEqual(ctx.phreak("jeopardy"), true);
  assert.strictEqual(ctx.phreak("daypardy"), true);
  assert.strictEqual(ctx.phreak("hackerdaypardy"), true);
  assert.strictEqual(ctx.phreak("popdaypardy"), true);
  assert.strictEqual(ctx.phreak("whoseline"), true);
  assert.strictEqual(ctx.phreak("daysline"), true);
  assert.strictEqual(ctx.phreak("itsdaysline"), true);
  assert.strictEqual(ctx.phreak("Daypardy!"), true);
  assert.strictEqual(ctx.phreak("Day's Line"), true);
  assert.strictEqual(ctx.phreak("It's Day's Line Anyway!"), true);
  assert.strictEqual(ctx.phreak("Dayless Buzz-In"), true);
  assert.strictEqual(ctx.phreak("DayTrivia Showdown"), true);
  assert.strictEqual(ctx.phreak("virtualpiano"), true);
  getLex(ctx, ["bonusModalCleanup"]).bonusModalCleanup?.();

  // Full Jeopardy! 6x5 board, Daily Doubles & solver Board Control
  const jCats = getLex(ctx, ["JEOPARDY_CATS"]).JEOPARDY_CATS;
  assert.strictEqual(jCats.length, 6);
  assert.strictEqual(jCats.reduce((a, c) => a + c.clues.length, 0), 30);
  assert.strictEqual(ctx.jeopardyStripPrefix("Who is New Order?"), "new order");
  assert.strictEqual(ctx.jeopardyCheckAnswer("What is Blue Monday?", jCats[0].clues[0]), true);
  const jpSt = ctx.jeopardyNewState(["P1", "P2"]);
  assert.strictEqual(jpSt.controller, "P1");
  jpSt.active = jpSt.board[0][1];
  jpSt.phase = "clue";
  const wrongRes = ctx.jeopardyJudge(jpSt, "P1", false);
  assert.strictEqual(wrongRes.rebound, true);
  assert.strictEqual(jpSt.scores.P1, -400);
  const winRes = ctx.jeopardyJudge(jpSt, "P2", true);
  assert.strictEqual(winRes.ok, true);
  assert.strictEqual(winRes.controller, "P2");
  assert.strictEqual(jpSt.controller, "P2");
  assert.strictEqual(jpSt.scores.P2, 400);
  // Daily Double custom wager
  jpSt.active = jpSt.board[1][2];
  jpSt.phase = "dd";
  const ddRes = ctx.jeopardyJudge(jpSt, "P1", true, 900);
  assert.strictEqual(ddRes.delta, 900);
  ddRes.controller; // verified
  assert.strictEqual(ddRes.controller, "P1");

  // Upgraded The Glow & Hack The Planet (Overdrive + HUD)
  assert.strictEqual(ctx.glowIs({ name:"The Glow", artists:"Willie Hutch", uri:"spotify:track:x" }), true);
  assert.strictEqual(ctx.glowIs({ name:"The Glow (Last Dragon)", artists:"Unknown", uri:"local:123" }), true);
  assert.strictEqual(ctx.glowIs({ name:"Other Song", artists:"Willie Hutch", uri:"spotify:track:y" }), false);
  ctx.glowSet(true);
  assert.strictEqual(ctx.glowSt().on, true);
  ctx.glowSet(false);
  assert.strictEqual(ctx.glowSt().on, false);
  assert.strictEqual(ctx.phreak("theglow"), true);
  ctx.glowToggle(); // back off
  const cyEv = getLex(ctx, ["CY_EV"]).CY_EV;
  assert(cyEv.overdrive > 0, "missing CY_EV.overdrive");
  ctx.cyberTrigger("overdrive");
  assert.strictEqual(getLex(ctx, ["cyber"]).cyber.ev.k, "overdrive");

  // VirtualPiano 61-key mapping, sheet parser, motif Easter eggs, Binary SMF & Audio-to-MIDI (AMT)
  const vpKeys = getLex(ctx, ["VP_KEYS"]).VP_KEYS;
  assert.strictEqual(vpKeys.length, 61);
  assert.strictEqual(ctx.vpKeyToMidi("1"), 36);
  assert.strictEqual(ctx.vpKeyToMidi("m"), 96);
  const sh = ctx.vpParseSheet("[qet] y - u");
  assert.strictEqual(sh.events.length, 3);
  assert.strictEqual(sh.events[0].notes.length, 3);
  for (const note of [62, 64, 60, 48]) assert.strictEqual(ctx.vpCheckMotif(note), "");
  assert.strictEqual(ctx.vpCheckMotif(55), "encounters");

  const smfBytes = ctx.midiBuildSmf({
    bpm: 120, ppq: 480, title: "Unit Test MIDI",
    notes: [
      { m: 60, beat: 0, dur: 0.5, v: 0.8 },
      { m: 64, beat: 0.5, dur: 0.5, v: 0.8 },
      { m: 36, beat: 1, dur: 0.25, ch: 9, v: 0.9 },
    ],
  });
  const parsedMidi = ctx.midiParse(smfBytes);
  assert.strictEqual(parsedMidi.title, "Unit Test MIDI");
  assert.strictEqual(parsedMidi.bpm, 120);
  assert.strictEqual(parsedMidi.notes.length, 3);
  assert.strictEqual(parsedMidi.notes[2].ch, 9);

  // Format 1 MIDI with Set Tempo mid-track + running status
  const f1 = Uint8Array.from([
    0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, 0, 2, 1, 0xe0,
    0x4d, 0x54, 0x72, 0x6b, 0, 0, 0, 11, 0, 0xff, 0x51, 0x03, 0x07, 0xa1, 0x20, 0, 0xff, 0x2f, 0,
    0x4d, 0x54, 0x72, 0x6b, 0, 0, 0, 13, 0, 0x90, 69, 100, 0x83, 0x60, 69, 0, 0, 0xff, 0x2f, 0,
  ]);
  const parsedF1 = ctx.midiParse(f1);
  assert.strictEqual(parsedF1.format, 1);
  assert.strictEqual(parsedF1.notes.length, 1);
  assert.strictEqual(parsedF1.notes[0].m, 69);

  // Audio-to-MIDI (AMT) cover transcription on synthetic A4 (440) -> C5 (523.25) -> E5 (659.25)
  const sr = 44100, segN = Math.floor(sr * 0.45), pcm = new Float32Array(segN * 3);
  [440.0, 523.251, 659.255].forEach((hz, idx) => {
    for (let i = 0; i < segN; i++) pcm[idx * segN + i] = 0.4 * Math.sin(2 * Math.PI * hz * i / sr);
  });
  const amt = ctx.midiTranscribePcm(pcm, sr, { title: "Synth Trio" });
  assert(amt.smf[0] === 0x4d && amt.smf[1] === 0x54, "expected MThd SMF output");
  const amtMidis = amt.parsed.notes.map(n => n.m);
  for (const wantM of [69, 72, 76]) assert(amtMidis.includes(wantM), `AMT missing MIDI ${wantM} in ${amtMidis}`);

  // Songless & Trivia data + pure helpers
  const partyConst = getLex(ctx, ["SONGLESS_LADDER", "SONGLESS_RIFFS", "TRIVIA_BANK"]);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(partyConst.SONGLESS_LADDER)), [0.5, 1, 2, 4, 7, 12]);
  assert(partyConst.SONGLESS_RIFFS.length >= 20, `expected >= 20 riffs, got ${partyConst.SONGLESS_RIFFS.length}`);
  assert.strictEqual(ctx.songlessNormalize("The Final Countdown (Remastered)"), "final countdown");
  const blueMonday = partyConst.SONGLESS_RIFFS[0];
  assert.strictEqual(ctx.songlessMatch("Blue Monday", blueMonday), true);
  assert.strictEqual(ctx.songlessMatch("blu monday", blueMonday), true);
  assert.strictEqual(ctx.songlessMatch("new order blue monday", blueMonday), true);
  assert.strictEqual(ctx.songlessMatch("a", blueMonday), false);
  assert.strictEqual(ctx.songlessMatch("totally wrong track", blueMonday), false);

  assert.strictEqual(partyConst.TRIVIA_BANK.length, 40);
  for (const q of partyConst.TRIVIA_BANK) {
    assert(typeof q.cat === "string" && typeof q.q === "string" && q.q.length > 10);
    assert(Array.isArray(q.choices) && q.choices.length === 4);
    assert(Number.isInteger(q.ans) && q.ans >= 0 && q.ans <= 3);
  }
  assert.strictEqual(ctx.triviaScore(false, 500, 3), 0);
  assert.strictEqual(ctx.triviaScore(true, 0, 0), 200);
  assert.strictEqual(ctx.triviaScore(true, 15000, 4), 200);

  assert.strictEqual(ctx.konamiFeed("ArrowUp"), false);
  assert.strictEqual(ctx.konamiFeed("KeyX"), false);
  // Extra leading ArrowUp at pos 2 must stay aligned so full sequence still completes
  for (const k of ["ArrowUp", "ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "b"]) {
    assert.strictEqual(ctx.konamiFeed(k), false, `premature trigger at ${k}`);
  }
  assert.strictEqual(ctx.konamiFeed("a"), true);
  const foundMap = getLex(ctx, ["foundGet"]).foundGet();
  assert(
    foundMap["SRCH:numbers"] > 0 && foundMap["SRCH:808"] > 0
    && foundMap["SRCH:synth"] > 0 && foundMap["SRCH:arcade"] > 0
    && foundMap["SRCH:acid"] > 0 && foundMap["SRCH:simon"] > 0 && foundMap["SRCH:virtualpiano"] > 0
    && foundMap["SRCH:songless"] > 0 && foundMap["SRCH:trivia"] > 0 && foundMap["SRCH:jeopardy"] > 0 && foundMap["SRCH:theglow"] > 0 && foundMap["SRCH:konami"] > 0
  );

  // Step Stream timing telemetry helper (mean + standard deviation)
  const eqObj = (a, b) => assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), b);
  eqObj(ctx.stepTimingStats(0, 0, 0), { mean: 0, sd: 0 });
  eqObj(ctx.stepTimingStats(4, 20, 100), { mean: 5, sd: 0 });
  eqObj(ctx.stepTimingStats(2, 0, 200), { mean: 0, sd: 10 });

  // QR generator (Reed-Solomon byte mode v1-10)
  const qrShort = ctx.qrMake("DAYAMP");
  assert(qrShort && qrShort.ver === 1 && qrShort.size === 21);
  assert(qrShort.mask >= 0 && qrShort.mask <= 7);
  assert.strictEqual(qrShort.mods[0][0], true);
  assert.strictEqual(qrShort.mods[0][6], true);
  assert.strictEqual(qrShort.mods[3][3], true);
  assert.strictEqual(qrShort.mods[0][20], true);
  assert.strictEqual(qrShort.mods[20][0], true);
  const qrMic = ctx.qrMake("https://mybox.tailnet.ts.net:8443/#mic=AbCdEfGhIjKlMnOpQrStUvWx");
  assert(qrMic && qrMic.ver >= 2 && qrMic.ver <= 10 && qrMic.size === qrMic.ver * 4 + 17);
  assert.strictEqual(ctx.qrMake("x".repeat(400)), null);

  // EQ presets pack + prototype-safe applyEqPreset
  const eqPresets = getLex(ctx, ["PRESETS"]).PRESETS;
  const eqNames = Object.keys(eqPresets);
  assert(eqNames.length >= 10, `expected >= 10 EQ presets, got ${eqNames.length}`);
  for (const name of ["Flat", "Rock", "Jazz", "Acoustic", "Late Night", "Bass & Treble"]) {
    assert(eqNames.includes(name), `missing EQ preset ${name}`);
    const bands = eqPresets[name];
    assert(Array.isArray(bands) && bands.length === 10 && bands.every(v => Number.isInteger(v) && v >= -12 && v <= 12));
  }
  assert.strictEqual(ctx.applyEqPreset("Jazz"), true);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(getLex(ctx, ["eqVals"]).eqVals)), [3, 2, 1, 2, -1, -1, 0, 1, 2, 3]);
  assert.strictEqual(ctx.applyEqPreset("constructor"), false);

  // Step Stream new arrow skins + clear badges (MFC / PFC / FC)
  const stepSkins = getLex(ctx, ["STEP_SKINS"]).STEP_SKINS;
  assert(Object.keys(stepSkins).length >= 9, `expected >= 9 STEP_SKINS, got ${Object.keys(stepSkins).length}`);
  for (const sk of ["diamond", "chevron", "crt"]) {
    assert(Object.hasOwn(stepSkins, sk), `missing arrow skin ${sk}`);
    assert.strictEqual(ctx.loClean({ ra_stpskin: sk }).kept, 1);
  }
  assert.strictEqual(ctx.stepClearTag([20, 0, 0, 0, 0, 0], 20), "MFC");
  assert.strictEqual(ctx.stepClearTag([15, 5, 0, 0, 0, 0], 20), "PFC");
  assert.strictEqual(ctx.stepClearTag([10, 5, 5, 0, 0, 0], 20), "FC");
  assert.strictEqual(ctx.stepClearTag([10, 5, 4, 1, 0, 0], 20), "");
  assert.strictEqual(ctx.stepClearTag([19, 0, 0, 0, 0, 0], 19), "");

  // Weird Machines Lab (Pass 30): Polyglots, Audio-Quine, Brainfuck VM, Safe Bytebeat
  const midiPoly = ctx.wmVerifyPolyglot("midi_lrc");
  assert.strictEqual(midiPoly.ok, true);
  assert(ctx.midiParse(midiPoly.bytes).notes.length >= 4);
  assert(ctx.parseLRC(ctx.wmBytesToLatin1(midiPoly.bytes)).length >= 4);

  const smPoly = ctx.wmVerifyPolyglot("sm_lrc");
  assert.strictEqual(smPoly.ok, true);
  assert(ctx.simParse(smPoly.text).charts[0].sec.length >= 8);
  assert(ctx.parseLRC(smPoly.text).length >= 4);

  const gifPoly = ctx.wmVerifyPolyglot("gif_lrc");
  assert.strictEqual(gifPoly.ok, true);
  assert.strictEqual(gifPoly.bytes[gifPoly.bytes.length - 1], 0x3b);
  assert(ctx.parseLRC(ctx.wmBytesToLatin1(gifPoly.bytes)).length >= 2);

  // Pass 35: Weird Machines v2 (3-way GIF89a+.sm+.lrc polyglot, zero-eval Quine AST, BF->MIDI, WAV, ROP synth)
  const tripleA = ctx.wmMakeTripleGifSmLrcPolyglot();
  const tripleB = ctx.wmMakeTripleGifSmLrcPolyglot();
  assert.deepStrictEqual(Array.from(tripleA), Array.from(tripleB));
  const triplePoly = ctx.wmVerifyPolyglot("gif_sm_lrc");
  assert.strictEqual(triplePoly.ok, true);
  assert(triplePoly.smArrows >= 12, `expected >=12 .sm arrows, got ${triplePoly.smArrows}`);
  assert(triplePoly.lrcCount >= 2, `expected >=2 .lrc lines, got ${triplePoly.lrcCount}`);

  const quineRes = ctx.wmQuineVerify();
  assert.strictEqual(quineRes.match, true);
  assert.strictEqual(vm.runInNewContext(ctx.wmQuineSource(0)), ctx.wmQuineSource(0));
  assert.strictEqual(ctx.wmQuineEval(ctx.wmQuineSource(1)).match, true);
  assert.strictEqual(vm.runInNewContext(ctx.wmQuineSource(1)), ctx.wmQuineSource(1));
  const mutatedValid = ctx.wmQuineSource(0).replace('"const a="', '"const X="');
  const mutEval = ctx.wmQuineEval(mutatedValid);
  assert.strictEqual(mutEval.ok, true);
  assert.strictEqual(mutEval.match, false);

  const bfProgs = getLex(ctx, ["WM_BF_PROGS"]).WM_BF_PROGS;
  const bfRes = ctx.wmBfRun(bfProgs[0].code, [], 50000);
  assert.strictEqual(bfRes.ok, true);
  assert(bfRes.outText.includes("Hello"), `unexpected BF text: ${bfRes.outText}`);
  assert.strictEqual(ctx.wmBfRun(",.,.", "Hi", 1000).outText, "Hi");
  const bfMidi = ctx.wmBytesToMidi([60, 64, 67], "BF Test");
  assert.strictEqual(ctx.midiParse(bfMidi).notes.length, 3);
  const wav = ctx.wmMakeWav(Uint8Array.from([128, 200, 50, 128]), 8000);
  assert.strictEqual(Buffer.from(wav.slice(0, 4)).toString("ascii"), "RIFF");
  assert.strictEqual(Buffer.from(wav.slice(8, 12)).toString("ascii"), "WAVE");
  assert.strictEqual(wav.length, 48);

  const ropChains = getLex(ctx, ["WM_ROP_CHAINS"]).WM_ROP_CHAINS;
  assert.strictEqual(ropChains.length, 3);
  for (const rc of ropChains) {
    const r = ctx.wmRopRun(rc.stack, 128);
    assert.strictEqual(r.ok, true, `ROP chain failed: ${rc.name} -> ${r.fault}`);
    assert(r.tones.length >= 2, `ROP chain emitted too few tones: ${rc.name}`);
  }
  assert.strictEqual(ctx.wmBfRun("[+[-", [], 1000).ok, false);
  const bfInf = ctx.wmBfRun("+[]", [], 500);
  assert.strictEqual(bfInf.ok, true);
  assert.strictEqual(bfInf.halted, true);
  assert.strictEqual(bfInf.steps, 500);

  assert.strictEqual(ctx.wmBytebeatEval("t * (t >> 8 | t >> 9) & 46", 1234), (1234 * ((1234 >> 8) | (1234 >> 9)) & 46) & 255);
  for (const bb of getLex(ctx, ["WM_BYTEBEATS"]).WM_BYTEBEATS) {
    const fn = ctx.wmBytebeatCompile(bb.expr);
    assert(Number.isInteger(fn(1024)), `bytebeat preset failed: ${bb.name}`);
  }
  assert.strictEqual(ctx.wmBytebeatEval("t ? 42 : 7", 1), 42);
  assert.strictEqual(ctx.wmBytebeatEval("t ? 42 : 7", 0), 7);

  // Pass 39: WAV+.lrc polyglot, BF/ROP single-steppers & Rule 110 Elementary CA synth
  const wavLrc = ctx.wmMakeWavLrcPolyglot();
  assert.strictEqual(Buffer.from(wavLrc.slice(0, 4)).toString("ascii"), "RIFF");
  assert.strictEqual(Buffer.from(wavLrc.slice(8, 12)).toString("ascii"), "WAVE");
  const wavDv = new DataView(wavLrc.buffer, wavLrc.byteOffset, wavLrc.byteLength);
  assert.strictEqual(wavDv.getUint32(4, true), wavLrc.length - 8);
  const wavPoly = ctx.wmVerifyPolyglot("wav_lrc");
  assert.strictEqual(wavPoly.ok, true);
  assert(wavPoly.lrcCount >= 4, `expected >=4 .lrc cues in WAV, got ${wavPoly.lrcCount}`);

  const bfSt = ctx.wmBfInit("+++.>++.", []);
  assert.strictEqual(bfSt.ok, true);
  let bfS = ctx.wmBfStep(bfSt, 1);
  assert.strictEqual(bfS.steps, 1);
  assert.strictEqual(bfS.head16[0], 1);
  bfS = ctx.wmBfStep(bfSt, 10);
  assert.strictEqual(bfS.done, true);
  assert.deepStrictEqual(Array.from(bfS.bytes), [3, 2]);

  const ropSt = ctx.wmRopInit("POP_FREQ 880 POP_DUR 120 EMIT_TONE EMIT_2600 HALT");
  assert.strictEqual(ropSt.ok, true);
  let rStep = ctx.wmRopStep(ropSt);
  assert.strictEqual(rStep.freq, 880);
  assert.strictEqual(rStep.rsp, 2);
  rStep = ctx.wmRopStep(ropSt);
  assert.strictEqual(rStep.dur, 120);
  rStep = ctx.wmRopStep(ropSt);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(rStep.lastTone)), { freqs:[880], dur:120 });
  rStep = ctx.wmRopStep(ropSt);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(rStep.lastTone)), { freqs:[2600], dur:240 });
  rStep = ctx.wmRopStep(ropSt);
  assert.strictEqual(rStep.done, true);

  const caRow0 = ctx.wmCaInit(8, "right");
  assert.strictEqual(caRow0[6], 1);
  // Rule 110: 00000010 -> neighbors around idx 5 = 0,0,1 (pattern 001 -> 1); idx 6 = 0,1,0 (010 -> 1); idx 7 = 1,0,0 (100 -> 0)
  const caRow1 = ctx.wmCaStep(caRow0, 110);
  assert.deepStrictEqual(Array.from(caRow1), [0, 0, 0, 0, 0, 1, 1, 0]);
  const ca110 = ctx.wmCaRun(110, 32, 32, "right");
  const ca30 = ctx.wmCaRun(30, 32, 32, "center");
  assert.strictEqual(ca110.rows.length, 32);
  assert.notDeepStrictEqual(Array.from(ca110.rows[31]), Array.from(ca30.rows[31]));
  const caMid = ctx.wmCaToMidi(ca110.rows, 110);
  assert(ctx.midiParse(caMid).notes.length >= 16, "Rule 110 MIDI export missing notes");

  // Pass 31: Multi-board Jeopardy (Classic + Tech Deep Cuts + TV/Film/Books + Mix) & Tap Metronome BPM
  const deepCats = getLex(ctx, ["JEOPARDY_DEEP_CATS"]).JEOPARDY_DEEP_CATS;
  const cultCats = getLex(ctx, ["JEOPARDY_CULTURE_CATS"]).JEOPARDY_CULTURE_CATS;
  assert.strictEqual(deepCats.length, 6);
  assert.strictEqual(cultCats.length, 6);
  for (const cat of [...deepCats, ...cultCats]) {
    assert.strictEqual(cat.clues.length, 5, `category ${cat.name} missing 5 clues`);
  }
  const deepSt = ctx.jeopardyNewState(["P1", "P2"], "deep");
  assert.strictEqual(deepSt.mode, "deep");
  assert.strictEqual(deepSt.remaining, 30);
  const ddTiles = deepSt.board.flat().filter(t => t.dd);
  assert.strictEqual(ddTiles.length, 2);
  assert(ddTiles.every(t => t.cat === deepSt.cats[t.col].name), "deep board Daily Doubles must match their column category");
  assert(ddTiles.every(t => ctx.jeopardyIsPhreakCat(t.cat) ? (!!t.ddTone && !!t.ddTone.audio) : !t.ddTone), "Decode-the-Tone DD must only appear in phreaking categories");
  assert.strictEqual(deepSt.finalClue.cat, "POST-MORTEM");
  assert.strictEqual(ctx.jeopardyCheckAnswer("What is 1700 and 2200 or KP and ST?", deepCats[0].clues[3]), true);

  const cultSt = ctx.jeopardyNewState(["P1"], "culture");
  assert.strictEqual(cultSt.mode, "culture");
  assert.strictEqual(cultSt.finalClue.cat, "SCI-FI MONOLOGUES");
  assert.strictEqual(ctx.jeopardyCheckAnswer("What are tears in rain?", cultSt.finalClue), true);

  const mixSt = ctx.jeopardyNewState(["P1"], "mix");
  assert.strictEqual(mixSt.cats.length, 6);
  assert.strictEqual(new Set(mixSt.cats.map(c => c.name)).size, 6);

  assert.strictEqual(ctx.metronomeCalcBpm([1000, 1500, 2000, 2500]), 120);
  assert.strictEqual(ctx.metronomeCalcBpm([1000]), 0);
  assert.strictEqual(ctx.metronomeCalcBpm([1000, 5000]), 0);

  // Pass 33: 27 themes (incl. pride, trans, solarized, gruvbox, dracula, synthsunset) + MILK-GUARD-verified custom MilkDrop presets
  const themesObj = getLex(ctx, ["THEMES"]).THEMES;
  assert.strictEqual(Object.keys(themesObj).length, 27);
  for (const tid of ["pride", "trans", "solarized", "gruvbox", "dracula", "synthsunset"]) {
    assert(Object.hasOwn(themesObj, tid), `missing theme ${tid}`);
    assert.strictEqual(ctx.loClean({ ra_theme: tid }).kept, 1);
  }
  const customPresets = getLex(ctx, ["DAYAMP_CUSTOM_PRESETS"]).DAYAMP_CUSTOM_PRESETS;
  const themePresets = getLex(ctx, ["THEME_PRESETS"]).THEME_PRESETS;
  assert.strictEqual(Object.keys(customPresets).length, 3);
  for (const [pname, pobj] of Object.entries(customPresets)) {
    assert.strictEqual(ctx.milkPresetBad(pobj), null, `custom preset ${pname} failed MILK-GUARD`);
    assert(pobj.baseVals && Array.isArray(pobj.shapes) && pobj.shapes.length === 4 && Array.isArray(pobj.waves) && pobj.waves.length === 4);
    assert(typeof pobj.warp === "string" && pobj.warp.includes("shader_body"));
    assert(typeof pobj.comp === "string" && pobj.comp.includes("shader_body"));
  }
  assert(Object.hasOwn(customPresets, themePresets.pride));
  assert(Object.hasOwn(customPresets, themePresets.trans));

  // Pass 36: Phreaking polish, Bell Archive, Black Box, 10-file BBS & central modal cleanup
  const p36 = getLex(ctx, ["PHREAK_TONES", "PHREAK_TIMELINE", "PHREAK_HIERARCHY", "PHREAK_BOX_GUIDE", "BBS_TXT", "BBS_TONE_QUIZ", "LEADS"]);
  assert.strictEqual(p36.PHREAK_TONES.length, 14);
  assert.strictEqual(p36.PHREAK_TIMELINE.length, 15);
  assert.strictEqual(p36.PHREAK_HIERARCHY.length, 5);
  assert.strictEqual(p36.PHREAK_BOX_GUIDE.length, 12);
  assert.strictEqual(p36.BBS_TXT.length, 10);
  assert.strictEqual(p36.BBS_TONE_QUIZ.length, 10);
  const leadSet = new Set(p36.LEADS.map(l => l.k));
  for (const l of p36.LEADS) {
    assert(cheatKeys.has(l.k), `LEADS key missing from cheatRows: ${l.k}`);
  }
  for (const tf of p36.BBS_TXT) {
    assert(Array.isArray(tf.leads) && tf.leads.length >= 1, `BBS file ${tf.file} missing leads`);
    for (const k of tf.leads) assert(leadSet.has(k), `BBS file ${tf.file} unknown lead ${k}`);
  }
  for (const k of ["MIDI:2600", "PIANO:encounters", "SRCH:blackbox", "SRCH:phreak", "BLUE:141", "BLUE:C11", "BLUE:C12", "BLUE:33", "BEIGE:3034997111", "BEIGE:959"]) {
    assert(cheatKeys.has(k), `missing Pass 36 cheatKey ${k}`);
  }
  assert(/late-1960s/i.test(partyConst.TRIVIA_BANK[17].q) && /blind phreaks/i.test(partyConst.TRIVIA_BANK[17].q));
  assert(/1986/.test(partyConst.TRIVIA_BANK[31].q) && !/1992/.test(partyConst.TRIVIA_BANK[31].q));
  const sitDeepClue = deepCats[0].clues[1];
  assert(sitDeepClue.clue.includes("913.8") && sitDeepClue.clue.includes("1776.7"));
  assert.strictEqual(ctx.phreak("blackbox"), true);
  assert.strictEqual(ctx.phreak("phreak"), true);
  for (const dial of ["2111", "C11", "33"]) {
    const out = ctx.routeTo(dial);
    assert(typeof out === "string" && out.length > 10, `routeTo(${dial}) empty`);
  }
  const fAfter36 = getLex(ctx, ["foundGet"]).foundGet();
  assert(fAfter36["BLUE:2111"] > 0 && fAfter36["BLUE:C11"] > 0 && fAfter36["BLUE:33"] > 0);
  let cleaned = 0;
  ctx.resetBonusCleanup(() => { cleaned++; });
  ctx.closeSetupModal();
  assert.strictEqual(cleaned, 1);
  assert.strictEqual(getLex(ctx, ["bonusModalCleanup"]).bonusModalCleanup, null);

  // Pass 37+: DayAmp Sing Stage Mode, Encore Drive, 5-Star ratings, 5 Party Modes, 4P Roster, & Built-in Demo Jams
  const p37 = getLex(ctx, ["SING_DEMOS", "SING_MODES", "SING_DIFFS", "SING_PLAYERS", "singSent"]);
  assert.strictEqual(p37.singSent, false);
  assert.strictEqual(p37.SING_DEMOS.length, 3);
  for (const d of p37.SING_DEMOS) {
    const c = ctx.singParse(d.txt);
    assert(c && c.notes.length >= 16, `demo chart ${d.title} too short`);
    assert(c.lines.length >= 4, `demo chart ${d.title} missing lines`);
  }
  const offPitchChart = ctx.singParse("#BPM:120\n#GAP:0\n: 0 4 9 La\n: 4 4 9 La\n-\n* 8 4 9 Star\n: 12 4 9 End\nE\n");
  const offFrames = [];
  const off15Hz = 440 * Math.pow(2, 1.5 / 12);
  for (let t = 0; t < 2.0; t += 0.02) offFrames.push({ t, hz: off15Hz });
  const scNormalOff = ctx.singScore(offPitchChart, offFrames, { diff: "normal" });
  const scStageOff = ctx.singScore(offPitchChart, offFrames, { diff: "stage" });
  const scShowerOff = ctx.singScore(offPitchChart, offFrames, { diff: "shower" });
  assert(scStageOff.score >= 7500 && scStageOff.stars >= 4, `expected forgiving stage score, got ${scStageOff.score}`);
  assert(scShowerOff.score >= scStageOff.score && scStageOff.score > scNormalOff.score, `expected shower >= stage > normal (${scShowerOff.score}, ${scStageOff.score}, ${scNormalOff.score})`);
  assert(scStageOff.stagePoints >= 7000 && scStageOff.maxMult >= 2, `stagePoints should reflect hype multipliers, got ${scStageOff.stagePoints}`);
  // Multi-phrase Demo Jam accumulates > 10,000 Stage Points via combo + Encore Drive
  const demo0 = ctx.singParse(p37.SING_DEMOS[0].txt);
  const demoFrames = [];
  for (const nt of demo0.notes) for (let t = nt.t; t < nt.t + nt.d; t += 0.03) demoFrames.push({ t, hz: 440 * Math.pow(2, (nt.m - 69) / 12) });
  const demoSc = ctx.singScore(demo0, demoFrames, { diff: "stage" });
  assert(demoSc.score >= 9500 && demoSc.stagePoints > demoSc.score && demoSc.maxMult >= 4, `expected big Demo Stage score, got ${JSON.stringify(demoSc)}`);
  assert.strictEqual(ctx.singStarsOf(9500).gold, true);
  assert.strictEqual(ctx.singStarsOf(8400).stars, 5);
  assert.strictEqual(ctx.singBoostPhrase(offPitchChart, 1), true);
  assert.strictEqual(ctx.singPhraseOwner("duet", 0, 2), 1);
  assert.strictEqual(ctx.singPhraseOwner("duet", 1, 2), 2);
  assert.strictEqual(ctx.singPhraseOwner("duet", 2, 2), "both");
  assert.strictEqual(ctx.singPhraseOwner("hotmic", 2, 3), 2);
  assert.strictEqual(ctx.singPhraseOwner("ffa", 0, 4), "all");
  assert.strictEqual(p37.SING_PLAYERS.length, 5);
  assert.strictEqual(ctx.singDemoStart(0, "duet"), true);
  const gDemo = getLex(ctx, ["sng"]).sng.game;
  gDemo.drive = 80;
  assert.strictEqual(ctx.singTriggerDrive(1.0), true);
  assert.strictEqual(gDemo.driveOn, true);
  ctx.singDemoStop();
  assert.strictEqual(getLex(ctx, ["sng"]).sng.demo, null);

  // Pass 40 + 54: Procedural .wsz Skin Forge & Modernized 11-Act Showcase Ride
  const wszChrome = ctx.skinMakeWsz("chrome");
  const wszHackers = ctx.skinMakeWsz("hackers");
  const filesChrome = await ctx.skinUnzip(wszChrome.buffer.slice(wszChrome.byteOffset, wszChrome.byteOffset + wszChrome.byteLength));
  const filesHackers = await ctx.skinUnzip(wszHackers.buffer.slice(wszHackers.byteOffset, wszHackers.byteOffset + wszHackers.byteLength));
  assert(filesChrome["main.bmp"] && filesChrome["main.bmp"][0] === 0x42 && filesChrome["main.bmp"][1] === 0x4d, "chrome main.bmp missing BM header");
  const mainDv = new DataView(filesChrome["main.bmp"].buffer, filesChrome["main.bmp"].byteOffset, filesChrome["main.bmp"].byteLength);
  assert.strictEqual(mainDv.getInt32(18, true), 275);
  assert.strictEqual(mainDv.getInt32(22, true), 116);
  assert(filesChrome["viscolor.txt"] && filesChrome["eqmain.bmp"] && filesChrome["pledit.bmp"], "chrome .wsz missing companion files");
  assert(filesHackers["region.txt"], "hackers .wsz missing octagonal region.txt");
  const rideLex = getLex(ctx, ["DEMO_RIDE_ACTS", "DEMO_RIDE_STATE", "themeName"]);
  assert.strictEqual(rideLex.DEMO_RIDE_ACTS.length, 12);
  assert.deepStrictEqual(
    Array.from(rideLex.DEMO_RIDE_ACTS, a => a.id),
    [
      "classic1998", "wszClassic", "layersMilkdrop", "mugenStudio",
      "scrapbookStudio", "blueboxHijack", "hackersWsz", "singStage",
      "whoselineHoedown", "pianoStage", "weirdCa", "grandFinale"
    ]
  );
  const origHeadAppend = ctx.document.head.appendChild;
  ctx.document.head.appendChild = el => { if (el && typeof el.onerror === "function") el.onerror(); };
  try {
    await ctx.demoRideStart({ autoplay: false });
    for (let i = 0; i < 12; i++) {
      await ctx.demoRideGo(i);
      assert.strictEqual(rideLex.DEMO_RIDE_STATE.act, i);
    }
    ctx.demoRideStop(true);
    assert.strictEqual(rideLex.DEMO_RIDE_STATE.active, false);
    assert.strictEqual(rideLex.DEMO_RIDE_STATE.keysBound, false);
  } finally {
    ctx.document.head.appendChild = origHeadAppend;
  }

  // Pass 42: Clean flush layouts (applyLayout), shade-aware winH, gap-free showWin/tidy reflow
  const layLex = getLex(ctx, ["LAYOUT_PRESETS", "vis", "pos", "wsize", "classic"]);
  assert(Object.keys(layLex.LAYOUT_PRESETS).includes("studio") && Object.keys(layLex.LAYOUT_PRESETS).includes("battle"));
  ctx.applyLayout("battle");
  assert.strictEqual(layLex.vis.stp, true);
  assert.strictEqual(layLex.vis.atl, true);
  assert.strictEqual(layLex.vis.art, false);
  assert.strictEqual(layLex.pos.stp[0], 550);
  assert.strictEqual(layLex.pos.atl[0], 825);
  ctx.applyLayout("studio");
  assert.strictEqual(layLex.vis.tun, true);
  assert.strictEqual(layLex.vis.lyr, true);
  assert.strictEqual(layLex.vis.atl, false);
  assert.strictEqual(layLex.pos.art[0], 550);
  ctx.applyLayout("classic");
  assert.strictEqual(getLex(ctx, ["classic"]).classic, true);
  ctx.applyLayout("studio");
  assert.strictEqual(getLex(ctx, ["classic"]).classic, false);
  assert.strictEqual(getLex(ctx, ["winH"]).winH("eq"), 116);

  // Pass 43: M.U.G.E.N. Stage Studio, procedural SFF v2.010 demo stages & .zip importer
  assert.strictEqual(typeof ctx.mugenBuildSffV2, "function");
  assert.strictEqual(typeof ctx.mugenDemoStage, "function");
  assert.strictEqual(typeof ctx.mugenUnzipArchive, "function");
  assert.strictEqual(typeof ctx.mugenStudioOpen, "function");
  const demoRooftop = ctx.mugenDemoStage("neon_rooftop");
  const demoPier = ctx.mugenDemoStage("sunset_pier");
  assert(demoRooftop.defText.includes("[StageInfo]") && demoRooftop.defText.includes("[BGdef]") && demoRooftop.defText.includes("[Begin Action 10]"));
  assert(demoPier.defText.includes("[StageInfo]") && demoPier.defText.includes("[BGdef]") && demoPier.defText.includes("[Begin Action 20]"));
  const sffB = demoRooftop.sffBytes;
  assert.strictEqual(Buffer.from(sffB.subarray(0, 12)).toString("ascii"), "ElecbyteSpr\0");
  assert.strictEqual(sffB[15], 2);
  const sffDv = new DataView(sffB.buffer, sffB.byteOffset, sffB.byteLength);
  assert(sffDv.getUint32(40, true) >= 6);
  assert.strictEqual(sffDv.getUint32(48, true), 1);
  const mugenZip = ctx.wszBuildZip([
    { name: "stages/neon.def", data: demoRooftop.defText },
    { name: "stages/neon_rooftop.sff", data: sffB },
    { name: "../evil.def", data: "[Info]\n" },
    { name: "ignore.txt", data: "skip" }
  ]);
  const unzipped = await ctx.mugenUnzipArchive(mugenZip);
  assert.strictEqual(unzipped.entries.length, 2);
  assert(unzipped.rejected.some(r => r.path.includes("..") && r.reason === "path traversal"));
  assert.strictEqual(typeof getLex(ctx, ["EGG_WORDS"]).EGG_WORDS.mugen, "function");

  // Pass 44: Hackers OST pinned track IDs, amap default closed, Screen Wake Lock toggle
  const hLex = getLex(ctx, ["HACKERS_OPENERS", "stayAwake", "vis"]);
  assert.strictEqual(hLex.HACKERS_OPENERS[0][0][2], "6l0LbTF2V77M3LPpcOBmqX");
  assert.strictEqual(hLex.HACKERS_OPENERS[1][0][2], "0IYlWIpSsxobpYlFz38VbJ");
  assert.strictEqual(hLex.vis.amap, false);
  assert.strictEqual(hLex.stayAwake, true);
  ctx.setStayAwake(false);
  assert.strictEqual(getLex(ctx, ["stayAwake"]).stayAwake, false);
  ctx.setStayAwake(true);
  assert.strictEqual(getLex(ctx, ["stayAwake"]).stayAwake, true);

  // Pass 45-46: MilkDrop WebGL2 options + 2D fallback, Sing Stage Groove + Just Sing-Along + Voting, Tap-Tempo + Room Mic preamp + #fs_hud
  const p45 = getLex(ctx, ["VIZ_GL_OPTS", "viz2d", "sng", "lockedBpm", "micBoost", "bpmMap", "srcMode", "singStyle", "singOvOn", "S", "LS"]);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(p45.VIZ_GL_OPTS)), {
    alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: false,
  });
  ctx.setViz2d(true, "No WebGL2");
  assert.strictEqual(getLex(ctx, ["viz2d"]).viz2d, true);
  assert.strictEqual(ctx.document.body.classList.contains("viz2d"), true);
  ctx.setViz2d(false);
  assert.strictEqual(getLex(ctx, ["viz2d"]).viz2d, false);

  assert.strictEqual(p45.singStyle(), "stage");
  p45.LS.set("ra_sngstyle", "purist");
  assert.strictEqual(p45.singStyle(), "purist");
  p45.LS.set("ra_sngstyle", "lanes");
  assert.strictEqual(p45.singStyle(), "purist");
  p45.LS.del("ra_sngstyle");
  assert.strictEqual(ctx.singFreeStart(), true);
  assert.strictEqual(p45.sng.free, true);
  ctx.singFreeFeed(p45.sng, 10.0, 440, 0.96);
  assert.strictEqual(p45.sng.freeNote, "A4");
  assert(p45.sng.freeVibe > 22, "Just Sing-Along vibe should increase on voiced pitch");
  assert.strictEqual(ctx.setSingStage(true), true);
  assert.strictEqual(p45.sng.stage, true);
  assert.strictEqual(ctx.document.body.classList.contains("sngstage"), true);
  assert.strictEqual(p45.singOvOn(), true);
  assert.strictEqual(ctx.setSingStage(false), false);
  assert.strictEqual(ctx.document.body.classList.contains("sngstage"), false);
  ctx.singFreeStop();
  assert.strictEqual(p45.sng.free, false);

  assert.strictEqual(typeof ctx.singDrawPerformers, "function");
  assert.deepStrictEqual(Array.from(ctx.singVoteChoicesDefault()), ["You", "Alex", "Sam", "Jordan"]);
  await ctx.singVoteOpen();
  assert.strictEqual(p45.sng.vote.open, true);
  assert.strictEqual(ctx.singVoteOnAnswer({ id: "v1", choice: 1 }), true);
  assert.strictEqual(ctx.singVoteOnAnswer({ id: "v2", choice: 1 }), true);
  assert.deepStrictEqual(Array.from(p45.sng.vote.counts), [0, 2, 0, 0]);
  const revMsg = await ctx.singVoteReveal();
  assert(revMsg.includes("Alex") && revMsg.includes("2 votes"), `unexpected vote reveal: ${revMsg}`);
  ctx.singVoteClose();
  assert.strictEqual(p45.sng.vote.open, false);

  ctx.setMicBoost(3.4);
  assert.strictEqual(getLex(ctx, ["micBoost"]).micBoost, 3.4);
  const origNow = ctx.performance.now;
  let fakeClock = 1000;
  ctx.performance.now = () => fakeClock;
  try {
    p45.S.track = { uri: "spotify:track:taptest", id: "taptest", name: "Tap Song", artists: "DJ" };
    ctx.tapBeatSync();
    fakeClock += 500;
    ctx.tapBeatSync();
    fakeClock += 500;
    const locked = ctx.tapBeatSync();
    assert.strictEqual(locked, 120);
    assert.strictEqual(getLex(ctx, ["lockedBpm"]).lockedBpm, 120);
    assert.strictEqual(p45.bpmMap["spotify:track:taptest"], 120);
    ctx.clearTapBeat();
    assert.strictEqual(getLex(ctx, ["lockedBpm"]).lockedBpm, 0);
  } finally {
    ctx.performance.now = origNow;
    p45.S.track = null;
  }
  await ctx.setSource("tab");
  ctx.ensureFsHud();
  ctx.fsHudSync();

  // Pass 49 + 54: Whose Line Is It Anyway? + Laura Hall G Major Hoedown unit checks
  const wlB0 = ctx.whoselineHoedownBar(0, 55, 4);
  assert.strictEqual(wlB0.verseBar, 0);
  assert.strictEqual(wlB0.chordName, "G");
  assert.strictEqual(wlB0.chordDisplay, "G");
  assert.strictEqual(wlB0.singerIdx, 0);
  assert.strictEqual(wlB0.chordNotes.length, 3);
  const wlB2 = ctx.whoselineHoedownBar(2, 55, 4);
  assert.strictEqual(wlB2.chordName, "G");
  assert.strictEqual(wlB2.chordName2, "A7");
  assert.strictEqual(wlB2.chordDisplay, "G -> A7");
  const wlB5 = ctx.whoselineHoedownBar(5, 55, 4);
  assert.strictEqual(wlB5.chordName, "C");
  assert.strictEqual(wlB5.chordName2, "C#dim7");
  assert.strictEqual(wlB5.chordDisplay, "C -> C#dim7");
  const wlB10 = ctx.whoselineHoedownBar(10, 48, 4);
  assert.strictEqual(wlB10.verseBar, 2);
  assert.strictEqual(wlB10.chordName, "C");
  assert.strictEqual(wlB10.chordName2, "D7");
  assert.strictEqual(wlB10.singerIdx, 1);
  assert.strictEqual(ctx.whoselineHoedownBar(6, 55, 4).chordDisplay, "G/D -> D7");
  assert.strictEqual(ctx.whoselineHoedownBar(7, 55, 4).chordName2, "D7");
  assert.strictEqual(ctx.whoselineHoedownBar(0, 50, 4).chordName, "D");
  for(const kind of ["I", "I7", "IV", "#IVdim7", "II7", "V7", "I/5"]){
    const cn = ctx.whoselineChordNotes(kind, 55);
    assert.strictEqual(cn.chordNotes.length, 3, `expected 3 target keys for ${kind}`);
  }

  const wlSeen = new Set();
  const p1 = ctx.whoselinePickPrompt(["Alpha", "Beta"], wlSeen);
  const p2 = ctx.whoselinePickPrompt(["Alpha", "Beta"], wlSeen);
  assert.notStrictEqual(p1, p2);
  const p3 = ctx.whoselinePickPrompt(["Alpha", "Beta"], wlSeen);
  assert(p3 === "Alpha" || p3 === "Beta");

  const news = ctx.whoselineWeirdCast(["You", "Alex", "Sam", "Jordan"]);
  assert.strictEqual(news.length, 4);
  assert.strictEqual(news[0].role, "Anchor");
  assert.strictEqual(new Set(news.slice(1).map(x => x.quirk)).size, 3);

  const wlSc = { Alex: 1000 };
  assert.strictEqual(ctx.whoselineAwardPoints(wlSc, "Alex", 1000), 2000);
  assert.strictEqual(ctx.whoselineAwardPoints(wlSc, "Sam", 500), 500);

  const wlHat = [];
  assert.strictEqual(ctx.whoselineAddSuggestion(wlHat, "   \x00  ", "Anon"), false);
  assert.strictEqual(ctx.whoselineAddSuggestion(wlHat, "  Midnight\nSnack\tRun  ", "Sam"), true);
  assert.strictEqual(wlHat[0].text, "Midnight Snack Run");
  assert.strictEqual(wlHat[0].author, "Sam");

  const vpSheets = getLex(ctx, ["VP_SHEETS"]).VP_SHEETS;
  const hoedownSheet = vpSheets.find(s => s.name.includes("Hoedown"));
  assert(hoedownSheet, "missing Whose Line Hoedown sheet in VP_SHEETS");
  assert(hoedownSheet.name.includes("G Major"), `expected G Major Hoedown sheet, got ${hoedownSheet.name}`);
  const hoedownTl = ctx.vpToTimeline(ctx.vpParseSheet(hoedownSheet.sheet), hoedownSheet.bpm, hoedownSheet.name);
  assert(hoedownTl.notes.length >= 40, `expected >= 40 Laura Hall Hoedown sheet notes, got ${hoedownTl.notes.length}`);

  ctx.whoselineOpen("hoedown");
  assert.strictEqual(typeof getLex(ctx, ["bonusModalCleanup"]).bonusModalCleanup, "function");
  getLex(ctx, ["bonusModalCleanup"]).bonusModalCleanup();
  assert.strictEqual(getLex(ctx, ["bonusModalCleanup"]).bonusModalCleanup, null);
  assert(getLex(ctx, ["foundGet"]).foundGet()["SRCH:whoseline"] > 0);

  // Pass 50: Acoustic Piano patches, held-note API & Stage Performers config
  const p50 = getLex(ctx, ["MIDI_PATCHES", "midiNoteOn", "midiNoteOff", "midiReleaseAll", "singGetPerformers"]);
  assert(p50.MIDI_PATCHES.length >= 9);
  assert(p50.MIDI_PATCHES.includes("Honky-Tonk Hoedown"));
  assert(p50.MIDI_PATCHES.includes("Concert Grand"));
  assert(p50.MIDI_PATCHES.includes("Harpsichord"));
  assert(p50.MIDI_PATCHES.includes("Wurlitzer 200A"));
  assert(p50.MIDI_PATCHES.includes("Celesta"));
  assert(p50.MIDI_PATCHES.includes("Clavinet D6"));
  assert.strictEqual(typeof p50.midiNoteOn, "function");
  assert.strictEqual(typeof p50.midiNoteOff, "function");
  assert.strictEqual(typeof p50.midiReleaseAll, "function");
  assert.strictEqual(typeof p50.singGetPerformers, "function");
  p50.midiNoteOn(60, 0.8, 2);
  p50.midiNoteOff(60);
  p50.midiReleaseAll();

  // Pass 51-52: Sustain pedal buffering, voice release, blur/cleanup reset, chord detector, singleClick & showCover
  const p51 = getLex(ctx, ["midiSetSustain", "midiPl", "vpDetectChord", "quickLaunchRows", "locRows", "virtualPianoOpen", "vpSt", "showCover", "S", "bonusModalCleanup"]);
  const mkParam = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {}, setTargetAtTime() {} });
  const mkNode = () => ({
    gain: mkParam(), frequency: mkParam(), detune: mkParam(), Q: mkParam(),
    threshold: mkParam(), knee: mkParam(), ratio: mkParam(), attack: mkParam(), release: mkParam(),
    pan: mkParam(), type: "", fftSize: 512, smoothingTimeConstant: 0.5, frequencyBinCount: 256,
    buffer: null, loop: false,
    connect() { return this; }, start() {}, stop() {},
    getByteFrequencyData() {}, getByteTimeDomainData() {},
  });
  ctx.AudioContext = class MockAudioContext {
    constructor() { this.currentTime = 1.0; this.sampleRate = 48000; this.state = "running"; this.destination = mkNode(); }
    resume() { return Promise.resolve(); }
    createGain() { return mkNode(); }
    createOscillator() { return mkNode(); }
    createBiquadFilter() { return mkNode(); }
    createDynamicsCompressor() { return mkNode(); }
    createConvolver() { return mkNode(); }
    createStereoPanner() { return mkNode(); }
    createAnalyser() { return mkNode(); }
    createBuffer(_ch, len) { const arr = new Float32Array(len); return { getChannelData: () => arr }; }
    createBufferSource() { return mkNode(); }
  };

  p51.midiSetSustain(true);
  p50.midiNoteOn(60, 0.8, 0);
  p50.midiNoteOff(60);
  assert(p51.midiPl.sustained.has(60), "sustained note 60 should wait for pedal release");
  assert(p51.midiPl.held.has(60), "held voice should remain active while sustain is down");
  p51.midiSetSustain(false);
  assert.strictEqual(p51.midiPl.sustained.has(60), false);
  assert.strictEqual(p51.midiPl.held.has(60), false, "released sustained note must leave held map");
  assert.strictEqual(p51.midiPl.sustained.size, 0);

  // Key still held physically when pedal releases stays sounding until keyup
  p51.midiSetSustain(true);
  p50.midiNoteOn(64, 0.8, 0);
  p51.midiSetSustain(false);
  assert(p51.midiPl.held.has(64), "key still held when pedal lifts must stay active");
  p50.midiNoteOff(64);
  assert.strictEqual(p51.midiPl.held.has(64), false, "key must release cleanly on noteOff after pedal up");

  // Piano Studio cleanup must clear sustain even if closed mid-pedal/Space
  p51.virtualPianoOpen();
  p51.vpSt.sustain = true;
  p51.midiSetSustain(true);
  p50.midiNoteOn(67, 0.8, 0);
  getLex(ctx, ["bonusModalCleanup"]).bonusModalCleanup();
  assert.strictEqual(p51.midiPl.sustain, false, "cleanup must clear midiPl.sustain");
  assert.strictEqual(p51.vpSt.sustain, false, "cleanup must clear vpSt.sustain");
  assert.strictEqual(p51.midiPl.held.size, 0, "cleanup must release all held voices");

  assert.strictEqual(ctx.vpDetectChord([60, 64, 67]), "C Maj");
  assert.strictEqual(ctx.vpDetectChord([57, 60, 64]), "A Min");
  assert.strictEqual(ctx.vpDetectChord([55, 59, 62, 65]), "G7");
  assert(p51.quickLaunchRows().length >= 6, "expected >= 6 Quick-Launch crate items");
  assert(p51.quickLaunchRows().every(r => r.singleClick === true), "all Quick-Launch rows should single-click");
  assert(p51.locRows().every(r => r.singleClick === true), "all locRows launcher items should single-click");

  // showCover idle vs artless playing track
  const createdNodes = [];
  const origCE = ctx.document.createElement;
  ctx.document.createElement = tag => {
    const el = origCE(tag);
    createdNodes.push(el);
    return el;
  };
  try {
    p51.S.track = null;
    p51.showCover();
    assert(ctx.document.querySelector("#cover").title.includes("Drop audio files"), "idle cover title mismatch");
    assert(createdNodes.some(n => n.textContent === "DAYAMP"), "idle cover missing DAYAMP tag");
    assert(createdNodes.some(n => n.textContent.includes("Click to open files")), "idle cover missing open files prompt");

    createdNodes.length = 0;
    p51.S.track = { name: "Voodoo People", artists: "The Prodigy", local: true };
    p51.showCover();
    assert(ctx.document.querySelector("#cover").title.includes("Voodoo People"), "artless track title mismatch");
    assert(createdNodes.some(n => n.textContent === "Voodoo People"), "artless cover missing track title");
    assert(!createdNodes.some(n => n.textContent.includes("Click to open files")), "artless track must not show idle open-files prompt");
  } finally {
    p51.S.track = null;
    ctx.document.createElement = origCE;
  }

  // Pass 53: Unified Stage/Studio keyboard+sustain controller, sustained chord OLED, #wob bounds, Hoedown Hero bar sync
  const p53 = getLex(ctx, [
    "vpSetStage", "vpSt", "vpOnKeyDown", "vpOnKeyUp", "vpNoteDown", "vpNoteUp", "vpUpdateOled",
    "vpKeysBound", "visibleBounds", "syncWobBox", "pos"
  ]);
  const origQSA = ctx.document.querySelectorAll;
  const stOled = makeMockEl();
  const stSusBtn = makeMockEl();
  const studioSusBtn = makeMockEl();
  const heroBtn = makeMockEl(); heroBtn.dataset.pm = "hero";
  const autoBtn = makeMockEl(); autoBtn.dataset.pm = "auto";
  const realBtn = makeMockEl(); realBtn.dataset.pm = "real";
  ctx.document.querySelectorAll = sel => {
    if(sel === "#vp_oled, #vp_st_oled") return [stOled];
    if(sel === "#vp_sus, #vp_st_sus") return [studioSusBtn, stSusBtn];
    if(sel === "[data-pm]") return [autoBtn, heroBtn, realBtn];
    return origQSA(sel);
  };
  try {
    p51.vpSt.open = false;
    p51.vpSt.stage = false;
    p53.vpSetStage(true);
    assert.strictEqual(p51.vpSt.stage, true, "vpSetStage(true) must activate stage");
    assert.strictEqual(getLex(ctx, ["vpKeysBound"]).vpKeysBound, true, "stage entry must bind keyboard + sustain listeners");

    p53.vpOnKeyDown({ code: "Space", key: " ", target: {}, preventDefault() {}, stopPropagation() {} });
    assert.strictEqual(p51.vpSt.spaceHeld, true, "Spacebar must hold sustain in stage");
    assert.strictEqual(p51.midiPl.sustain, true, "Spacebar sustain must engage midiPl.sustain");
    assert(stSusBtn.textContent.includes("HOLD"), "stage sustain button must show HOLD");

    p53.vpNoteDown(60, true); p53.vpNoteUp(60, true);
    p53.vpNoteDown(64, true); p53.vpNoteUp(64, true);
    p53.vpNoteDown(67, true); p53.vpNoteUp(67, true);
    assert.strictEqual(p51.midiPl.sustained.size, 3, "C4/E4/G4 must remain in sustained set");
    assert(stOled.textContent.includes("Chord: C Maj"), `OLED should read C Maj across sustained notes, got: ${stOled.textContent}`);
    assert(stOled.textContent.includes("[PED]"), "OLED should indicate pedal hold");

    p53.vpOnKeyUp({ code: "Space", key: " ", target: {}, preventDefault() {} });
    assert.strictEqual(p51.midiPl.sustain, false, "Spacebar release must clear sustain");
    assert.strictEqual(p51.midiPl.sustained.size, 0, "Spacebar release must clear sustained notes");
    assert.strictEqual(p51.midiPl.held.size, 0, "Spacebar release must release held voices");

    p53.vpOnKeyDown({ code: "Space", key: " ", target: {}, preventDefault() {}, stopPropagation() {} });
    p53.vpNoteDown(60, true);
    p53.vpSetStage(false);
    assert.strictEqual(p51.vpSt.stage, false, "vpSetStage(false) must exit stage");
    assert.strictEqual(p51.midiPl.sustain, false, "exiting direct stage must clear sustain");
    assert.strictEqual(p51.midiPl.held.size, 0, "exiting direct stage must release voices");
    assert.strictEqual(getLex(ctx, ["vpKeysBound"]).vpKeysBound, false, "exiting direct stage must detach key listeners");

    // Studio -> STAGE -> Esc -> Studio round-trip + pause/resume + replay-after-end + external cleanup while in stage
    p51.virtualPianoOpen();
    assert.strictEqual(p51.vpSt.open, true);
    const tlDur = ctx.vpToTimeline(ctx.vpParseSheet("t u o"), 120, "T");
    assert(tlDur.dur > 0, "vpToTimeline must set positive dur");
    p53.vpSetStage(true);
    assert.strictEqual(p51.vpSt.stage, true);
    assert.strictEqual(getLex(ctx, ["vpKeysBound"]).vpKeysBound, true);
    // Pause/resume offset preservation & replay-after-end rewind in Stage
    p51.vpSt.timeline = { format: 0, ppq: 480, tracks: 1, title: "Custom MIDI", bpm: 120, dur: 5, notes: [{ t: 0, d: 1, m: 60, v: 0.8, ch: 0 }, { t: 2, d: 1, m: 64, v: 0.8, ch: 0 }] };
    p51.midiPl.parsed = p51.vpSt.timeline;
    p51.midiPl.playing = false;
    p51.midiPl.offset = 1.2;
    ctx.document.querySelector("#vp_st_play").onclick();
    assert.strictEqual(p51.midiPl.playing, true, "Stage play must start playback");
    assert(Math.abs(p51.midiPl.offset - 1.2) < 0.01, `Stage play must resume from 1.2s, got ${p51.midiPl.offset}`);
    p51.midiPl.playing = false;
    p51.midiPl.offset = 5.0;
    ctx.document.querySelector("#vp_st_play").onclick();
    assert.strictEqual(p51.midiPl.offset, 0, "Stage play at end must rewind to 0");

    // Exit stage back to Studio (and verify custom MIDI keeps sheet selector unselected)
    p53.vpSetStage(false);
    assert.strictEqual(p51.vpSt.stage, false, "exit stage returns to Studio");
    assert.strictEqual(p51.vpSt.open, true, "Studio remains open after stage exit");
    assert.strictEqual(ctx.document.querySelector("#vp_sheet_sel").selectedIndex, -1, "custom timeline must not select sheet 0");
    assert.strictEqual(getLex(ctx, ["vpKeysBound"]).vpKeysBound, true, "keys stay bound back in Studio");
    assert.strictEqual(typeof getLex(ctx, ["bonusModalCleanup"]).bonusModalCleanup, "function", "Studio cleanup re-registered");
    ctx.document.querySelector("#cl").onclick();
    assert.strictEqual(p51.vpSt.open, false, "#cl must close Studio after stage return");
    assert.strictEqual(getLex(ctx, ["vpKeysBound"]).vpKeysBound, false, "#cl must detach keys");
    assert.strictEqual(p51.midiPl.held.size, 0, "#cl must release voices");

    // Direct Stage entry (!vpSt.open) must register cleanup with bonusModalCleanup
    p51.vpSt.open = false;
    p53.vpSetStage(true);
    p53.vpOnKeyDown({ code: "Space", key: " ", target: {}, preventDefault() {}, stopPropagation() {} });
    p53.vpNoteDown(60, true);
    assert.strictEqual(typeof getLex(ctx, ["bonusModalCleanup"]).bonusModalCleanup, "function", "direct stage must register bonusModalCleanup");
    getLex(ctx, ["bonusModalCleanup"]).bonusModalCleanup();
    assert.strictEqual(p51.vpSt.stage, false, "external cleanup must exit direct stage");
    assert.strictEqual(p51.midiPl.sustain, false, "external cleanup must clear sustain");
    assert.strictEqual(p51.midiPl.held.size, 0, "external cleanup must release voices");
    assert.strictEqual(getLex(ctx, ["vpKeysBound"]).vpKeysBound, false, "external cleanup must detach keys");

    // #wob bounds alignment across positive & negative offset coordinates
    const origPos = JSON.parse(JSON.stringify(p53.pos));
    const wob = ctx.document.querySelector("#wob");
    const origWobStyle = wob.style;
    wob.style = { setProperty() {}, removeProperty() {}, getPropertyValue: () => "" };
    try {
      for(const k of Object.keys(p53.pos)) p53.pos[k] = [p53.pos[k][0] + 200, p53.pos[k][1] + 100];
      const bnd = p53.visibleBounds();
      assert.strictEqual(bnd[0], 200);
      assert.strictEqual(bnd[1], 100);
      p53.syncWobBox(...bnd);
      assert.strictEqual(wob.style.left, "0px");
      assert.strictEqual(wob.style.top, "0px");
      assert(parseFloat(wob.style.width) >= bnd[2], `expected wob width >= ${bnd[2]}, got ${wob.style.width}`);
      assert(parseFloat(wob.style.height) >= bnd[3], `expected wob height >= ${bnd[3]}, got ${wob.style.height}`);
      assert.strictEqual(wob.style.transformOrigin, `${(bnd[0] + bnd[2]) / 2}px ${(bnd[1] + bnd[3]) / 2}px`);

      for(const k of Object.keys(origPos)) p53.pos[k] = [origPos[k][0] - 100, origPos[k][1] - 50];
      const negBnd = p53.visibleBounds();
      assert.strictEqual(negBnd[0], -100);
      p53.syncWobBox(...negBnd);
      assert(parseFloat(wob.style.width) >= negBnd[2] - negBnd[0], "wob width must cover negative x0 span");
    } finally {
      for(const k of Object.keys(origPos)) p53.pos[k] = origPos[k];
      wob.style = origWobStyle;
    }

    // Hoedown Hero beat-perfect 8-step bar sync + mode-switch carry-over + Auto-Play fake-timer stop carry-over
    ctx.whoselineOpen("hoedown");
    heroBtn.onclick();
    for(let i = 0; i < 8; i++){
      ctx.document.querySelector("#wl_smash").onclick();
      assert.strictEqual(ctx.document.querySelector("#wl_bar_badge").textContent, "Bar 1/8", `hero step ${i} must stay on Bar 1/8`);
    }
    autoBtn.onclick();
    assert.strictEqual(ctx.document.querySelector("#wl_bar_badge").textContent, "Bar 2/8", "mode switch after 8th hero step must carry over to Bar 2/8");
    ctx.document.querySelector("#wl_next_singer").onclick();
    assert.strictEqual(ctx.document.querySelector("#wl_bar_badge").textContent, "Bar 1/8", "next singer starts at Bar 1/8");
    heroBtn.onclick();
    for(let i = 0; i < 9; i++) ctx.document.querySelector("#wl_smash").onclick();
    assert.strictEqual(ctx.document.querySelector("#wl_bar_badge").textContent, "Bar 2/8", "9th hero step must advance to Bar 2/8");
    getLex(ctx, ["bonusModalCleanup"]).bonusModalCleanup();

    const pendingTimers = [];
    const origSetTimeout = ctx.setTimeout;
    ctx.setTimeout = fn => { pendingTimers.push(fn); return pendingTimers.length; };
    try {
      ctx.whoselineOpen("hoedown");
      ctx.document.querySelector("#wl_play_hoedown").onclick();
      assert.strictEqual(ctx.document.querySelector("#wl_bar_badge").textContent, "INTRO", "fresh Hoedown start plays 1-bar INTRO pickup");
      for(let t = 0; t < 7; t++) pendingTimers.pop()();
      assert.strictEqual(ctx.document.querySelector("#wl_bar_badge").textContent, "INTRO", "8th intro tick completes pickup bar");
      pendingTimers.pop()();
      assert.strictEqual(ctx.document.querySelector("#wl_bar_badge").textContent, "Bar 1/8", "verse begins on Bar 1/8 right after intro pickup");
      for(let t = 0; t < 7; t++) pendingTimers.pop()();
      assert.strictEqual(ctx.document.querySelector("#wl_bar_badge").textContent, "Bar 1/8", "8th auto-play verse tick stays Bar 1/8");
      ctx.document.querySelector("#wl_play_hoedown").onclick();
      assert.strictEqual(ctx.document.querySelector("#wl_bar_badge").textContent, "Bar 2/8", "stop after 8th tick must carry over to Bar 2/8");
      pendingTimers.length = 0;
      ctx.document.querySelector("#wl_play_hoedown").onclick();
      assert.strictEqual(ctx.document.querySelector("#wl_bar_badge").textContent, "Bar 2/8", "resuming mid-song skips intro and resumes on Bar 2/8");
      pendingTimers.pop()();
      ctx.document.querySelector("#wl_play_hoedown").onclick();
      assert.strictEqual(ctx.document.querySelector("#wl_bar_badge").textContent, "Bar 2/8", "mid-bar stop keeps Bar 2/8");
      getLex(ctx, ["bonusModalCleanup"]).bonusModalCleanup();
    } finally {
      ctx.setTimeout = origSetTimeout;
    }

    // Pass 54: Sing Stage hardened exit (desync recovery, autoFree cleanup, synchronous #sngov.on clear)
    ctx.setSingStage(true);
    assert.strictEqual(p45.sng.stage, true);
    assert.strictEqual(p45.sng.autoFree, true);
    assert.strictEqual(ctx.document.querySelector("#sngov").classList.contains("on"), true);
    assert.strictEqual(ctx.setSingStage(false), false);
    assert.strictEqual(p45.sng.free, false, "auto-started free mode stops when leaving Sing Stage");
    assert.strictEqual(ctx.document.querySelector("#sngov").classList.contains("on"), false);

    // Simulate desynced DOM state where sng.stage is false but body.sngstage / #sngov.on remain set
    ctx.document.body.classList.add("sngstage");
    ctx.document.querySelector("#sngov").classList.add("on");
    assert.strictEqual(ctx.setSingStage(false), false);
    assert.strictEqual(ctx.document.body.classList.contains("sngstage"), false);
    assert.strictEqual(ctx.document.querySelector("#sngov").classList.contains("on"), false);

    // Top-level menu item for Sing Stage exit and Gibson logout
    const origShowMenu = ctx.showMenu;
    let lastMenuItems = [];
    ctx.showMenu = (ev, items, back) => {
      if(!back) lastMenuItems = items || [];
      return origShowMenu(ev, items, back);
    };
    try {
      // Simulate desynced DOM state where sng.stage is false but body.sngstage remains set
      ctx.document.body.classList.add("sngstage");
      ctx.document.querySelector("#sngov").classList.add("on");
      assert.strictEqual(ctx.setSingStage(false), false);
      assert.strictEqual(ctx.document.body.classList.contains("sngstage"), false);
      assert.strictEqual(ctx.document.querySelector("#sngov").classList.contains("on"), false);

      // Normal Sing overlay (#sngov.on while sng.stage is false & !body.sngstage) must NOT trigger setSingStage(false) teardown
      ctx.document.querySelector("#sngov").classList.add("on");
      p45.sng.free = true;
      ctx.setSingStage(false);
      assert.strictEqual(ctx.document.querySelector("#sngov").classList.contains("on"), true, "normal non-stage Sing overlay must not be torn down by setSingStage(false)");
      ctx.document.querySelector("#sngov").classList.remove("on");
      p45.sng.free = false;

      // Top-level menu item for Sing Stage exit and Gibson logout
      ctx.setSingStage(true);
      ctx.openMenu({ clientX: 20, clientY: 20, preventDefault() {} });
      assert(lastMenuItems.some(it => String(it.label || "").includes("Exit Sing Stage")), "openMenu must expose top-level Exit Sing Stage item");
      ctx.document.querySelector("#menu").style.display = "none";
      ctx.setSingStage(false);

      // Discord invite helpers (no room.key leak + public/guestTunnel trust boundary + clean friend invite)
      assert.strictEqual(ctx.partyIsPublicLink("https://mybox.example.ts.net/#party=abc"), true);
      assert.strictEqual(ctx.partyIsPublicLink("https://127.0.0.1:8601/#party=abc"), false);
      assert.strictEqual(ctx.partyIsPublicLink("http://mybox.example.ts.net/#party=abc"), false);
      assert.strictEqual(ctx.partyIsDiscordReady({ guestTunnel:true, link:"https://demo.trycloudflare.com/#party=CODE123" }), true);
      assert.strictEqual(ctx.partyIsDiscordReady({ guestTunnel:false, link:"https://mybox.example.ts.net/#party=CODE123" }), false);
      const pubInv = ctx.partyDiscordInviteText({ code:"CODE123", pin:"4321", key:"SECRETKEY99", guestTunnel:true, game:"whoseline", link:"https://demo.trycloudflare.com/#party=CODE123" }, "whoseline");
      assert(pubInv.includes("4321") && pubInv.includes("https://demo.trycloudflare.com/#party=CODE123"));
      assert(!pubInv.includes("SECRETKEY99"), "Discord invite must NEVER leak host room key");
      assert(!/local only|tools\/discord_party\.py/i.test(pubInv), "friend invite must not include host launcher instructions");

      // Discord Voice & Spotlight Overlay across party games + Twitch demotion
      assert.strictEqual(ctx.discordVoiceMatchRole("Wayne", { up:"Wayne", next:"Colin", role:"ON MIC" }).label, "ON MIC");
      assert.strictEqual(ctx.discordVoiceMatchRole("Colin", { up:"Wayne", next:"Colin", role:"ON MIC" }).label, "NEXT");
      assert.strictEqual(ctx.discordVoiceMatchRole("Ryan", { buzzed:"Ryan", up:"Wayne", role:"ON MIC" }).cls, "buzzed");
      const { discordVoice } = getLex(ctx, ["discordVoice"]);
      ctx.whoselineOpen("hoedown");
      assert.strictEqual(discordVoice.game, "whoseline", "Hoedown must push game to discordVoice");
      assert.strictEqual(discordVoice.spotlight.role, "ON MIC", "Hoedown must spotlight ON MIC role in discordVoice");
      assert(discordVoice.castNames.length >= 2, "Hoedown must publish cast names to discordVoice");
      const dvMembers = ctx.discordVoiceMergedMembers();
      assert(dvMembers.length >= 2, "discordVoiceMergedMembers must populate cast avatars");
      ctx.discordVoiceSetOpen(true);
      assert.strictEqual(discordVoice.on, true, "discordVoiceSetOpen(true) must activate Discord overlay");
      const savedSq = ctx.discordSquadSave(["Host", "Alex", "Sam", "Jordan", "GuestX"]);
      assert.deepStrictEqual(Array.from(savedSq), ["Host", "Alex", "Sam", "Jordan", "GuestX"], "discordSquadSave must persist edited squad");
      ctx.discordCallModeSet(true);
      assert.strictEqual(ctx.discordCallModeGet(), true, "discordCallModeSet(true) must enable Call Mode");
      const pickedName = ctx.discordVoicePickRandom();
      assert(typeof pickedName === "string" && pickedName.length > 0, "discordVoicePickRandom must spotlight a call member");
      ctx.discordCallModeSet(false);
      ctx.discordSquadSave(["Host", "Alex", "Sam", "Jordan"]);
      ctx.discordVoiceSetOpen(false);
      assert.strictEqual(discordVoice.on, false, "discordVoiceSetOpen(false) must deactivate Discord overlay");
      ctx.document.querySelector("#cl").onclick();

      // Daypardy! Twitch demotion: #jp_engage_bar hidden by default, auto-reveals on Hype/+25% or Options
      ctx.jeopardyOpen("classic");
      assert.strictEqual(discordVoice.game, "jeopardy", "Daypardy must push game to discordVoice");
      assert.strictEqual(discordVoice.spotlight.role, "PICKING CLUE", "Daypardy board must spotlight PICKING CLUE");
      assert.strictEqual(ctx.document.querySelector("#jp_engage_bar").hidden, true, "Daypardy #jp_engage_bar must be hidden by default (Twitch demoted)");
      ctx.document.querySelector("#jp_hype_btn").onclick();
      assert.strictEqual(ctx.document.querySelector("#jp_engage_bar").hidden, false, "Pumping Hype must auto-reveal #jp_engage_bar");
      ctx.document.querySelector("#cl").onclick();

      // DayCut! Default Discord squad (Host, Alex, Sam, Jordan) + Hall of Champions & Second Chance (Runners-Up) Vault
      const dcDefHeat = ctx.daycutCreateHeat({ targetCount: 8 });
      assert.deepStrictEqual(Array.from(dcDefHeat.players), ["Host", "Alex", "Sam", "Jordan"], "DayCut default squad must be Host, Alex, Sam, Jordan");
      const vaultStore = new Map();
      const fakeLs = { get: k => vaultStore.get(k) || null, set: (k, v) => { vaultStore.set(k, v); return true; } };
      // Finish Heat 1 (cut indices 0..6 so index 7 wins #1, and indices 6,5,4 are Top-3 runners-up!)
      const h1 = ctx.daycutCreateHeat({ targetCount: 8 });
      for (let ci = 0; ci < 7; ci++) ctx.daycutApplyCut(h1, ci, "Host");
      const v1 = ctx.daycutVaultRecord(h1, fakeLs, 3);
      assert.strictEqual(v1.champions.length, 1, "Heat 1 must bank 1 #1 champion");
      assert.strictEqual(v1.runners.length, 3, "Heat 1 must bank Top-3 runners-up (#2-#4)");
      assert.strictEqual(v1.runners[0].key, h1.cards[6].track.key, "Last eliminated (#2) must be first runner-up");
      assert(!v1.runners.some(r => r.key === h1.cards[7].track.key), "Second Chance must NEVER contain a #1 champion");
      const runnersDeal = ctx.daycutVaultDeal("runners", 8, fakeLs);
      assert.strictEqual(runnersDeal.tracks.length, 3, "Second Chance deals banked runners-up");
      // Finish Heat 2 (different starter heat) -> Hall of Champions now has 2 #1s ready to battle!
      const { DAYCUT_STARTER_HEATS } = getLex(ctx, ["DAYCUT_STARTER_HEATS"]);
      const h2 = ctx.daycutCreateHeat({ targetCount: 8, tracks: DAYCUT_STARTER_HEATS[1].tracks });
      for (let ci = 0; ci < 7; ci++) ctx.daycutApplyCut(h2, ci, "Alex");
      const v2 = ctx.daycutVaultRecord(h2, fakeLs, 3);
      assert.strictEqual(v2.champions.length, 2, "Heat 2 must bank a second #1 champion");
      const hofDeal = ctx.daycutVaultDeal("champions", 8, fakeLs);
      assert.strictEqual(hofDeal.tracks.length, 2, "Hall of Champions deals banked #1 winners");

      // Pass 54: Optional Jeopardy Easter Eggs (selector + OFF default + cyber/glow cleanup + pre-existing preservation)
      assert.strictEqual(ctx.jeopardyPickEgg("dd", { ddTone:true }).id, "payphone_intercept");
      assert.strictEqual(ctx.jeopardyPickEgg("dd", { ddTone:false }).id, "gibson_overdrive");
      assert.strictEqual(ctx.jeopardyPickEgg("correct", { cat:"Phone Phreaks", clue:"2600 Hz trunk" }).id, "trunk_2600");
      assert.strictEqual(ctx.jeopardyPickEgg("correct", { cat:"Synths & Gear", clue:"Roland TB-303" }).id, "acid_303");
      assert.strictEqual(ctx.jeopardyPickEgg("correct", { cat:"90s", clue:"easy", streak:3 }).id, "the_glow");
      assert.strictEqual(ctx.jeopardyPickEgg("wrong", { cat:"Low-Level & Memory", clue:"stack" }).id, "cookie_monster");
      assert.strictEqual(ctx.jeopardyPickEgg("final_start", {}).id, "wopr_final");
      assert.strictEqual(ctx.jeopardyPickEgg("final_win", {}).id, "the_glow");
      assert.strictEqual(ctx.jeopardyPickEgg("final_miss", {}).id, "sad_trombone");

      const { LS, foundGet, cyber } = getLex(ctx, ["LS", "foundGet", "cyber"]);
      const hadWargames = !!foundGet()["SRCH:wargames"];
      LS.del("ra_jp_eggs");
      ctx.jeopardyOpen("deep");
      assert.strictEqual(ctx.document.querySelector("#jp_eggs").classList.contains("on"), false, "Jeopardy Egg FX must default OFF");
      ctx.document.querySelector("#jp_final").onclick();
      assert.strictEqual(ctx.document.querySelector("#jp_egg_fx").hidden, true, "no egg banner when Egg FX is Off");
      ctx.document.querySelector("#jp_eggs").onclick();
      assert.strictEqual(LS.get("ra_jp_eggs"), 1);
      ctx.document.querySelector("#jp_final").onclick();
      assert.strictEqual(ctx.document.querySelector("#jp_egg_fx").hidden, false);
      assert(ctx.document.querySelector("#jp_egg_fx").textContent.includes("WOPR NORAD"));
      if(!hadWargames) assert(!foundGet()["SRCH:wargames"], "Jeopardy Egg FX must not auto-unlock secret search eggs");

      // Answer Final Jeopardy correctly -> glow active, then torn down cleanly on close
      const finTxt = ctx.document.querySelector("#jp_clue_txt").textContent || "";
      ctx.document.querySelector("#jp_in").value = finTxt.includes("Heartbleed") ? "bounds check" : finTxt.includes("WEP") ? "24-bit iv" : "fingerd";
      ctx.document.querySelector("#jp_go").onclick();
      ctx.document.querySelector("#cl").onclick();
      assert.strictEqual(cyber.on, false, "Jeopardy close must turn off Jeopardy-started cyber");
      assert.strictEqual(ctx.glowSt().on, false, "Jeopardy close must turn off Jeopardy-started glow");

      // Preserve pre-existing cyber / glow when Jeopardy opens & closes
      ctx.cyberOn();
      ctx.glowSet(true);
      ctx.jeopardyOpen("deep");
      ctx.document.querySelector("#cl").onclick();
      assert.strictEqual(cyber.on, true, "Jeopardy close must preserve pre-existing cyber.on");
      assert.strictEqual(ctx.glowSt().on, true, "Jeopardy close must preserve pre-existing glowSt().on");
      ctx.glowSet(false);
      ctx.cyberOff();
      LS.del("ra_jp_eggs");

      // Pass 54: Hack the Planet menu logout + Cyber toggle check
      ctx.cyberOn();
      assert.strictEqual(cyber.on, true);
      ctx.openMenu({ clientX: 20, clientY: 20, preventDefault() {} });
      assert(lastMenuItems.some(it => String(it.label || "").includes("Logout of Gibson")), "openMenu must expose Gibson logout while active");
      ctx.document.querySelector("#menu").style.display = "none";
      ctx.cyberOff();
      assert.strictEqual(cyber.on, false);
      ctx.setWall(false);

      // Pass 54: Modernized Demo Ride keyboard, pause-on-interact, snapshot/restore & idle entry points
      const winListeners = { keydown: [], pagehide: [], resize: [] };
      const docListeners = { pointerdown: [], input: [] };
      const origWinAdd = ctx.addEventListener;
      const origWinRem = ctx.removeEventListener;
      const origDocAdd = ctx.document.addEventListener;
      const origDocRem = ctx.document.removeEventListener;
      const origGetById = ctx.document.getElementById;
      const origPerfNow = ctx.performance.now;
      const origSetTimeout = ctx.setTimeout;
      const origClearTimeout = ctx.clearTimeout;
      let fakeNow = 1000;
      let nextTimerId = 1;
      const fakeTimers = new Map();
      ctx.performance.now = () => fakeNow;
      ctx.setTimeout = (fn, ms) => { const id = nextTimerId++; fakeTimers.set(id, { fn, ms }); return id; };
      ctx.clearTimeout = id => { fakeTimers.delete(id); };
      let mockHud = null;
      ctx.addEventListener = (ev, fn, cap) => {
        if(winListeners[ev]) winListeners[ev].push({ fn, cap });
        return origWinAdd(ev, fn, cap);
      };
      ctx.removeEventListener = (ev, fn, cap) => {
        if(winListeners[ev]) winListeners[ev] = winListeners[ev].filter(x => x.fn !== fn || x.cap !== cap);
        return origWinRem(ev, fn, cap);
      };
      ctx.document.addEventListener = (ev, fn, cap) => {
        if(docListeners[ev]) docListeners[ev].push({ fn, cap });
        return origDocAdd(ev, fn, cap);
      };
      ctx.document.removeEventListener = (ev, fn, cap) => {
        if(docListeners[ev]) docListeners[ev] = docListeners[ev].filter(x => x.fn !== fn || x.cap !== cap);
        return origDocRem(ev, fn, cap);
      };
      ctx.document.getElementById = id => (id === "ride_hud" ? mockHud : origGetById(id));
      const origAppendBody = ctx.document.body.appendChild;
      ctx.document.body.appendChild = el => {
        if(el && el.id === "ride_hud") mockHud = el;
        return origAppendBody(el);
      };
      const { mgb } = getLex(ctx, ["mgb"]);
      const origMgLib = mgb.lib;
      const origVizAssets = ctx.vizAssets;
      const origHeadAppend2 = ctx.document.head.appendChild;
      ctx.document.head.appendChild = el => { if (el && typeof el.onerror === "function") el.onerror(); };
      if (ctx.initViz) { ctx.initViz.p = null; ctx.initViz.busy = false; }
      if (origVizAssets) origVizAssets.p = null;
      ctx.vizAssets = () => Promise.reject(new Error("vm mock vizAssets"));
      mgb.lib = {
        FILES: new Map(),
        MG: {},
        load: async () => ({ ok: true, warnings: [] }),
        free() {},
        paint() {},
        setSway() {},
        cam() {},
        state: () => ({ cam: [0, 0], stage: { ok: true, warnings: [], ms: 1, W: 320, H: 240, zoff: 212, sprites: 6, ver: 2, name: "Mock" } }),
        layers: () => [],
      };
      const menuEl = ctx.document.querySelector("#menu");
      const origMenuStyle = menuEl.style;
      menuEl.style = { display: "none", setProperty() {}, removeProperty() {}, getPropertyValue() { return ""; } };
      try {
        const { DEMO_RIDE_STATE } = getLex(ctx, ["DEMO_RIDE_STATE"]);
        const insideEl = makeMockEl();
        const outsideEl = makeMockEl();
        ctx.applyTheme("amber");
        LS.set("ra_sngstyle", "lanes");
        LS.set("ra_sngmode", "duet");
        p45.sng.mode = "duet";
        p51.vpSt.patch = 2;
        p51.vpSt.timeline = { format: 0, ppq: 480, tracks: 1, title: "OrigMidi", bpm: 100, dur: 2, notes: [] };
        mgb.sway = "low";
        mgb.bright = 0.75;

        await ctx.demoRideStart({ autoplay: true, act: 0 });
        if(mockHud) mockHud.contains = el => el === insideEl;
        assert.strictEqual(DEMO_RIDE_STATE.active, true);
        assert.strictEqual(DEMO_RIDE_STATE.paused, false);
        assert.strictEqual(DEMO_RIDE_STATE.keysBound, true);
        assert(winListeners.keydown.some(x => x.fn === ctx.demoRideOnKeyDown), "keydown listener attached");
        assert(docListeners.pointerdown.some(x => x.fn === ctx.demoRideOnInteract), "pointerdown listener attached");

        const settleRide = async () => {
          for (let i = 0; i < 30 && DEMO_RIDE_STATE.entering; i++) await new Promise(r => setImmediate(r));
        };
        const fireKey = opts => {
          const ev = { ctrlKey: false, metaKey: false, altKey: false, repeat: false, target: {}, preventDefault() {}, stopImmediatePropagation() {}, ...opts };
          for(const l of winListeners.keydown.slice()) l.fn(ev);
        };
        fireKey({ key: "ArrowRight" });
        await settleRide();
        assert.strictEqual(DEMO_RIDE_STATE.act, 1, "ArrowRight advances act 0 -> 1");
        fireKey({ key: "ArrowRight", repeat: true });
        await settleRide();
        assert.strictEqual(DEMO_RIDE_STATE.act, 1, "repeat ArrowRight ignored");
        fireKey({ key: "ArrowRight", target: { tagName: "INPUT" } });
        await settleRide();
        assert.strictEqual(DEMO_RIDE_STATE.act, 1, "ArrowRight inside INPUT ignored");
        fireKey({ key: "ArrowLeft" });
        await settleRide();
        assert.strictEqual(DEMO_RIDE_STATE.act, 0, "ArrowLeft returns act 1 -> 0");
        fireKey({ key: "ArrowLeft" });
        await settleRide();
        assert.strictEqual(DEMO_RIDE_STATE.act, 11, "ArrowLeft wraps 0 -> 11");

        fireKey({ key: " ", code: "Space" });
        assert.strictEqual(DEMO_RIDE_STATE.paused, true, "Space pauses active tour");
        fireKey({ key: " ", code: "Space", repeat: true });
        assert.strictEqual(DEMO_RIDE_STATE.paused, true, "repeat Space ignored");
        fireKey({ key: " ", code: "Space" });
        assert.strictEqual(DEMO_RIDE_STATE.paused, false, "Space resumes paused tour");

        // Pause-on-interact: click inside HUD keeps autoplay; click outside pauses with interacting reason
        for(const l of docListeners.pointerdown.slice()) l.fn({ target: insideEl });
        assert.strictEqual(DEMO_RIDE_STATE.paused, false, "interaction inside #ride_hud must not pause");
        for(const l of docListeners.pointerdown.slice()) l.fn({ target: outsideEl });
        assert.strictEqual(DEMO_RIDE_STATE.paused, true, "interaction outside #ride_hud must pause");
        assert.strictEqual(DEMO_RIDE_STATE.pausedReason, "Paused (interacting)");
        assert.strictEqual(ctx.document.querySelector("#rh_state").textContent, "Paused (interacting)");
        fireKey({ key: " ", code: "Space" });
        assert.strictEqual(DEMO_RIDE_STATE.paused, false);
        assert.strictEqual(DEMO_RIDE_STATE.pausedReason, "");

        // Visit Passes 43-53 highlight acts and verify Escape swallows #menu first, then stops & restores cleanly
        for(const actIdx of [3, 4, 7, 8, 9]){
          await ctx.demoRideGo(actIdx);
          assert.strictEqual(DEMO_RIDE_STATE.act, actIdx);
          if(actIdx === 3 || actIdx === 7) assert.strictEqual(mgb.on, true, `act ${actIdx} must activate mgb.on`);
        }
        ctx.document.querySelector("#menu").style.display = "block";
        fireKey({ key: "Escape" });
        assert.strictEqual(ctx.document.querySelector("#menu").style.display, "none", "first Escape closes menu only");
        assert.strictEqual(DEMO_RIDE_STATE.active, true, "tour stays active when Escape closes #menu");
        fireKey({ key: "Escape" });
        assert.strictEqual(DEMO_RIDE_STATE.active, false, "second Escape exits tour");
        assert.strictEqual(DEMO_RIDE_STATE.keysBound, false, "Escape exit detaches listeners");
        assert.strictEqual(winListeners.keydown.some(x => x.fn === ctx.demoRideOnKeyDown), false);
        assert.strictEqual(docListeners.pointerdown.some(x => x.fn === ctx.demoRideOnInteract), false);
        assert.strictEqual(getLex(ctx, ["themeName"]).themeName, "amber", "theme restored");
        assert.strictEqual(LS.get("ra_sngstyle"), "lanes", "ra_sngstyle restored");
        assert.strictEqual(LS.get("ra_sngmode"), "duet", "ra_sngmode restored");
        assert.strictEqual(p45.sng.mode, "duet", "sng.mode restored");
        assert.strictEqual(p45.sng.stage, false, "Sing Stage exited");
        assert.strictEqual(p45.sng.demo, null, "Sing demo stopped");
        assert.strictEqual(p45.sng.free, false, "Sing free stopped");
        assert.strictEqual(p51.vpSt.stage, false, "Piano Stage exited");
        assert.strictEqual(p51.vpSt.open, false, "Piano Studio closed");
        assert.strictEqual(getLex(ctx, ["vpKeysBound"]).vpKeysBound, false, "Piano keys detached");
        assert.strictEqual(p51.midiPl.sustain, false, "Piano sustain cleared");
        assert.strictEqual(p51.midiPl.held.size, 0, "Piano held notes cleared");
        assert.strictEqual(p51.vpSt.patch, 2, "vpSt.patch restored");
        assert.strictEqual(p51.vpSt.timeline?.title, "OrigMidi", "vpSt.timeline restored");
        assert.strictEqual(mgb.on, false, "MUGEN stage cleared");
        assert.strictEqual(mgb.sway, "low", "MUGEN sway restored");
        assert.strictEqual(mgb.bright, 0.75, "MUGEN bright restored");
        assert.strictEqual(getLex(ctx, ["bonusModalCleanup"]).bonusModalCleanup, null, "bonusModalCleanup cleared");

        // Idle entry points: Quick-Launch row 0, Lyrics idle CTA, showSetup #s_tour, showHello #hl_tour
        const qlRows = p51.quickLaunchRows();
        assert(qlRows[0].label.includes("Guided Showcase Tour") && qlRows[0].right === "12 ACTS", `unexpected Quick-Launch row 0: ${JSON.stringify(qlRows[0])}`);
        await qlRows[0].act();
        assert.strictEqual(DEMO_RIDE_STATE.active, true, "Quick-Launch row 0 starts tour");
        ctx.demoRideStop(true);

        const lyrNodes = [];
        const origCE2 = ctx.document.createElement;
        ctx.document.createElement = tag => {
          const el = origCE2(tag);
          lyrNodes.push(el);
          return el;
        };
        try {
          p45.S.track = null;
          ctx.renderLyrics();
        } finally {
          ctx.document.createElement = origCE2;
        }
        const tourLyrBtn = lyrNodes.find(n => n.id === "lyr_tour");
        assert(tourLyrBtn && tourLyrBtn.textContent === "Demo Tour", "renderLyrics missing #lyr_tour CTA");
        assert(lyrNodes.some(n => n.id === "lyr_piano" && n.textContent === "Piano"), "renderLyrics missing #lyr_piano CTA");
        await tourLyrBtn.onclick();
        assert.strictEqual(DEMO_RIDE_STATE.active, true, "#lyr_tour starts tour");
        ctx.demoRideStop(true);

        ctx.showSetup();
        assert(ctx.document.querySelector("#setupBody").innerHTML.includes('id="s_tour"'), "showSetup missing #s_tour");
        await ctx.document.querySelector("#s_tour").onclick();
        assert.strictEqual(DEMO_RIDE_STATE.active, true, "#s_tour starts tour");
        ctx.demoRideStop(true);

        ctx.showHello();
        assert(ctx.document.querySelector("#setupBody").innerHTML.includes('id="hl_tour"'), "showHello missing #hl_tour");
        await ctx.document.querySelector("#hl_tour").onclick();
        assert.strictEqual(DEMO_RIDE_STATE.active, true, "#hl_tour starts tour");
        ctx.demoRideStop(true);

        // Round 2 Pass 54 hardening checks:
        // (a) Delayed mugenUseDemo after stop + post-exit Sing Stage -> single restore & no Sing Stage wipe
        assert.strictEqual(ctx.localStorage.getItem("ra_mgsway"), null, "unset ra_mgsway must stay null after restore");
        assert.strictEqual(ctx.localStorage.getItem("ra_mgbright"), null, "unset ra_mgbright must stay null after restore");
        const origMugenUseDemo2 = ctx.mugenUseDemo;
        const origSkinApply2 = ctx.skinApply;
        const origSkinBoot2 = ctx.skinBoot;
        const { skin: rideSkinObj } = getLex(ctx, ["skin"]);
        try {
          // Autoplay timer advance + zero-flicker pause/resume remainingMs + in-place HUD preservation
          fakeTimers.clear();
          fakeNow = 2000;
          await ctx.demoRideStart({ autoplay: true, act: 0 });
          assert(ctx.localStorage.getItem("ra_ride_snap"), "ra_ride_snap persisted on start");
          const hudBefore = ctx.document.getElementById("ride_hud");
          const pauseBtnBefore = ctx.document.querySelector("#rh_pause");
          fakeNow = 3200;
          fireKey({ key: " ", code: "Space" });
          assert.strictEqual(DEMO_RIDE_STATE.remainingMs, 4400, "pause preserves remainingMs");
          assert.strictEqual(DEMO_RIDE_STATE.stepStartedAt, 0, "pause zeroes stepStartedAt");
          assert.strictEqual(fakeTimers.size, 0, "pause clears pending timer");
          assert.strictEqual(ctx.document.getElementById("ride_hud"), hudBefore, "HUD element reused on pause");
          assert.strictEqual(ctx.document.querySelector("#rh_pause"), pauseBtnBefore, "Pause button node preserved");
          fakeNow = 4000;
          fireKey({ key: " ", code: "Space" });
          const timerEntries = [...fakeTimers.values()];
          assert.strictEqual(timerEntries.length, 1, "resume schedules remaining timer");
          assert.strictEqual(timerEntries[0].ms, 4400, "resume schedules exact remainingMs");
          assert.strictEqual(DEMO_RIDE_STATE.stepStartedAt, 4000, "resume stamps fresh stepStartedAt");
          timerEntries[0].fn();
          await settleRide();
          assert.strictEqual(DEMO_RIDE_STATE.act, 1, "autoplay timer advances act 0 -> 1");
          assert.strictEqual(ctx.document.querySelector("#rh_pause"), pauseBtnBefore, "HUD button node preserved across act transition");

          // Keyboard guards: Escape on INPUT ignored; non-tour key pauses autoplay; Space on Piano Stage not hijacked
          fireKey({ key: "Escape", target: { tagName: "INPUT" } });
          assert.strictEqual(DEMO_RIDE_STATE.active, true, "Escape in INPUT must not close tour");
          fireKey({ key: "a", target: outsideEl });
          assert.strictEqual(DEMO_RIDE_STATE.paused, true, "non-tour keydown outside HUD pauses autoplay");
          assert.strictEqual(DEMO_RIDE_STATE.pausedReason, "Paused (interacting)");
          await ctx.demoRideGo(9);
          await settleRide();
          if (DEMO_RIDE_STATE.paused) fireKey({ key: " ", code: "Space", target: insideEl });
          let pianoSpacePrevented = false;
          const pianoSpaceEv = { key: " ", code: "Space", ctrlKey: false, metaKey: false, altKey: false, repeat: false, target: outsideEl, preventDefault() { pianoSpacePrevented = true; }, stopImmediatePropagation() {} };
          for (const l of winListeners.keydown.slice()) l.fn(pianoSpaceEv);
          assert.strictEqual(pianoSpacePrevented, false, "Space on Piano Stage must not hijack sustain pedal");
          assert.strictEqual(DEMO_RIDE_STATE.paused, true, "Space on Piano Stage pauses autoplay politely");
          ctx.demoRideStop(true);
          assert.strictEqual(ctx.localStorage.getItem("ra_ride_snap"), null, "ra_ride_snap removed on stop");

          // Rapid switch + delayed stop vs pending async mugenUseDemo
          let resDemo = null;
          ctx.mugenUseDemo = id => new Promise(r => {
            resDemo = () => { mgb.on = true; mgb.demoId = id; r(); };
          });
          const p3 = ctx.demoRideGo(3);
          await ctx.demoRideGo(4);
          resDemo();
          await p3;
          assert.strictEqual(DEMO_RIDE_STATE.act, 4);
          assert.strictEqual(mgb.on, false, "rapid switch Act 3 -> Act 4 clears stale MUGEN stage");

          const p3b = ctx.demoRideGo(3);
          ctx.demoRideStop(true);
          ctx.setSingStage(true);
          resDemo();
          await p3b;
          assert.strictEqual(mgb.on, false, "delayed demo settles cleanly without keeping rooftop stage");
          assert.strictEqual(p45.sng.stage, true, "post-exit Sing Stage survives single restore");
          ctx.setSingStage(false);
          ctx.mugenUseDemo = origMugenUseDemo2;

          // Rapid switch Act 10 -> Act 0 while skinApply pending
          let resSkin = null;
          ctx.skinApply = (_b, nm) => new Promise(r => {
            resSkin = () => { rideSkinObj.on = true; rideSkinObj.name = nm; r(); };
          });
          const p10 = ctx.demoRideGo(11);
          for (let i = 0; i < 8 && !resSkin; i++) await Promise.resolve();
          assert.strictEqual(typeof resSkin, "function", "skinApply must be pending before rapid preemption");
          await ctx.demoRideGo(0);
          resSkin();
          await p10;
          assert.strictEqual(rideSkinObj.on, false, "stale grandFinale skinApply cleared on rapid switch");
          ctx.skinApply = origSkinApply2;
          ctx.demoRideStop(true);

          // pagehide restore + ra_skin/cyber/glow preservation + simulated hard reload recovery
          let skinBootCalls = 0;
          ctx.skinBoot = async () => { skinBootCalls++; return true; };
          ctx.localStorage.setItem("ra_skin", JSON.stringify("CustomSaved.wsz"));
          rideSkinObj.on = true;
          rideSkinObj.name = "CustomSaved.wsz";
          ctx.glowSet(true);
          ctx.cyberOn();
          await ctx.demoRideStart({ autoplay: false, act: 0 });
          assert(ctx.localStorage.getItem("ra_ride_snap"), "ra_ride_snap exists before pagehide");
          assert(winListeners.pagehide.length >= 1, "pagehide listener attached");
          for (const l of winListeners.pagehide.slice()) l.fn();
          assert.strictEqual(DEMO_RIDE_STATE.active, false, "pagehide stops active tour");
          assert.strictEqual(ctx.localStorage.getItem("ra_ride_snap"), null, "pagehide clears ra_ride_snap");
          assert.strictEqual(LS.get("ra_skin"), "CustomSaved.wsz", "ra_skin preserved intact after restore");
          assert.strictEqual(skinBootCalls, 1, "skinBoot invoked on hadSkin restore");
          assert.strictEqual(getLex(ctx, ["cyber"]).cyber.on, true, "pre-existing cyber restored");
          ctx.glowSet(false);
          ctx.cyberOff();
          rideSkinObj.on = false;
          rideSkinObj.name = "";
          LS.del("ra_skin");

          // Simulated crash/reload mid-tour recovered by demoRideRecoverPersistedSnap
          ctx.applyTheme("amber");
          LS.set("ra_sngstyle", "lanes");
          await ctx.demoRideStart({ autoplay: false, act: 7 });
          ctx.applyTheme("pride");
          DEMO_RIDE_STATE.active = false;
          DEMO_RIDE_STATE.snap = null;
          ctx.demoRideDetachListeners();
          ctx.demoRideRenderHud();
          assert.strictEqual(ctx.demoRideRecoverPersistedSnap(), true, "recover finds persisted snapshot");
          assert.strictEqual(ctx.demoRideRecoverPersistedSnap(), false, "recover clears persisted snapshot");
          assert.strictEqual(LS.get("ra_theme"), "amber", "hard reload recovery restores pre-tour theme");
          assert.strictEqual(LS.get("ra_sngstyle"), "lanes", "hard reload recovery restores pre-tour sngstyle");
        } finally {
          ctx.mugenUseDemo = origMugenUseDemo2;
          ctx.skinApply = origSkinApply2;
          ctx.skinBoot = origSkinBoot2;
          rideSkinObj.on = false;
          rideSkinObj.name = "";
          LS.del("ra_skin");
          ctx.localStorage.removeItem("ra_ride_snap");
          ctx.glowSet(false);
          ctx.cyberOff();
        }

        LS.del("ra_sngstyle");
        LS.del("ra_sngmode");
        LS.del("ra_hello");
        ctx.applyTheme("steel");
        ctx.setWall(false);
      } finally {
        ctx.performance.now = origPerfNow;
        ctx.setTimeout = origSetTimeout;
        ctx.clearTimeout = origClearTimeout;
        menuEl.style = origMenuStyle;
        mgb.lib = origMgLib;
        ctx.vizAssets = origVizAssets;
        if (origVizAssets) origVizAssets.p = null;
        if (ctx.initViz) { ctx.initViz.p = null; ctx.initViz.busy = false; }
        ctx.document.head.appendChild = origHeadAppend2;
        ctx.addEventListener = origWinAdd;
        ctx.removeEventListener = origWinRem;
        ctx.document.addEventListener = origDocAdd;
        ctx.document.removeEventListener = origDocRem;
        ctx.document.getElementById = origGetById;
        ctx.document.body.appendChild = origAppendBody;
      }
    } finally {
      ctx.showMenu = origShowMenu;
    }
  } finally {
    ctx.document.querySelectorAll = origQSA;
  }

  // ---- Pass 55: Songless Real-Audio Primary, 5 Pools & Full Spoiler Shield ----
  {
    assert.strictEqual(ctx.songlessNormalize("Jump - 2015 Remaster"), "jump");
    assert.strictEqual(ctx.songlessNormalize("Take On Me - Radio Edit"), "take on me");
    assert.strictEqual(ctx.songlessNormalize("Don't Stop Believin'"), "dont stop believin");
    assert.strictEqual(ctx.songlessNormalize("Rock & Roll (Live)"), "rock and roll");
    assert.strictEqual(ctx.songlessNormalize("Ingrata - Café Tacvba"), "ingrata cafe tacvba");
    assert.strictEqual(ctx.songlessMatch("dont stop believin", { title: "Don't Stop Believin'", artist: "Journey" }), true);
    assert.strictEqual(ctx.songlessMatch("new order blue monday", { title: "Blue Monday - 2015 Remaster", artist: "New Order, Guest" }), true);
    assert.strictEqual(ctx.songlessMatch("wrong title", { title: "Jump - 2015 Remaster", artist: "Van Halen" }), false);

    assert.strictEqual(ctx.songlessDefaultMode({ hasSpotify: true, hasLocal: true, savedMode: "synth" }), "playlist");
    assert.strictEqual(ctx.songlessDefaultMode({ hasSpotify: true, hasLocal: false, savedMode: "tuner" }), "tuner");
    assert.strictEqual(ctx.songlessDefaultMode({ hasSpotify: true, hasLocal: true, savedMode: "local" }), "local");
    assert.strictEqual(ctx.songlessDefaultMode({ hasSpotify: false, hasLocal: true, savedMode: "playlist" }), "local");
    assert.strictEqual(ctx.songlessDefaultMode({ hasSpotify: false, hasLocal: false, savedMode: "playlist" }), "synth");
    assert.strictEqual(ctx.songlessDefaultMode({ hasSpotify: true, hasLocal: false, requestedMode: "atlas" }), "atlas");
    assert.strictEqual(ctx.songlessDefaultMode({ hasSpotify: false, hasLocal: false, requestedMode: "playlist" }), "synth");

    assert.strictEqual(ctx.songlessSafeArtUrl("https://i.scdn.co/image/abc"), "https://i.scdn.co/image/abc");
    assert.strictEqual(ctx.songlessSafeArtUrl("blob:http://127.0.0.1:8600/123"), "blob:http://127.0.0.1:8600/123");
    assert.strictEqual(ctx.songlessSafeArtUrl("javascript:alert(1)"), "");
    assert.strictEqual(ctx.songlessSafeArtUrl("data:image/svg+xml,<svg/>"), "");
    assert.strictEqual(ctx.songlessSafeArtUrl("http://insecure.example/a.jpg"), "");

    const normSpot = ctx.songlessNormalizeSpotifyTrack({
      uri: "spotify:track:1111111111111111111111",
      name: "Secret Song - 2020 Remaster",
      artists: [{ name: "Secret Band" }],
      album: { name: "Secret LP", release_date: "1994-05-01", images: [{ url: "https://i.scdn.co/image/cov" }] },
    }, "Liked Songs");
    assert(normSpot && normSpot.kind === "spotify" && normSpot.year === "1994" && normSpot.art === "https://i.scdn.co/image/cov");
    assert.strictEqual(ctx.songlessNormalizeSpotifyTrack({ uri: "bad:uri", name: "X" }, "P"), null);

    const p55 = getLex(ctx, ["S", "loc", "LS", "spoilerShield", "isSpoilerMasked", "rows", "view"]);
    const origTok = getLex(ctx, ["tok"]).tok;
    const origApi = ctx.api;
    const origTunerPick = ctx.tunerPick;
    const origGenreTracks = ctx.genreTracks;
    const origFollowYear = ctx.followYear;
    const origUpdateHere = ctx.updateHere;
    const origSetStat = ctx.setStat;
    const origNav = ctx.navigator;
    const origDocAdd55 = ctx.document.addEventListener;
    const origDocRem55 = ctx.document.removeEventListener;
    const origQSA55 = ctx.document.querySelectorAll;
    const origJump = ctx.openJump;
    const createdNodes = new Map();
    const origCE55 = ctx.document.createElement;
    const origQS55 = ctx.document.querySelector;
    const origDollar55 = ctx.$;
    const docListeners55 = { keydown: [] };
    const mediaMetaSet = [];
    let origPlayCtx55 = null;
    try {
      ctx.document.createElement = tag => {
        const el = origCE55(tag);
        let _id = "";
        Object.defineProperty(el, "id", {
          configurable: true,
          get() { return _id; },
          set(v) { _id = String(v || ""); if (_id) createdNodes.set("#" + _id, el); },
        });
        Object.defineProperty(el, "selectedOptions", {
          configurable: true,
          get() { return [{ textContent: el.value }]; },
        });
        return el;
      };
      ctx.document.querySelector = sel => createdNodes.get(sel) || origQS55(sel);
      ctx.$ = sel => createdNodes.get(sel) || origDollar55(sel);
      ctx.navigator.mediaSession = {
        playbackState: "none",
        set metadata(v) { mediaMetaSet.push(v); },
        get metadata() { return mediaMetaSet[mediaMetaSet.length - 1] || null; },
      };
      ctx.MediaMetadata = class { constructor(o) { Object.assign(this, o); } };
      ctx.document.addEventListener = (ev, fn, cap) => {
        if (docListeners55[ev]) docListeners55[ev].push({ fn, cap });
        return origDocAdd55(ev, fn, cap);
      };
      ctx.document.removeEventListener = (ev, fn, cap) => {
        if (docListeners55[ev]) docListeners55[ev] = docListeners55[ev].filter(x => x.fn !== fn || x.cap !== cap);
        return origDocRem55(ev, fn, cap);
      };

      const fakeListRow = makeMockEl();
      ctx.document.querySelectorAll = sel => (sel === "#list .row" ? [fakeListRow] : origQSA55(sel));
      vm.runInContext("rows = [{ kind:'track', uri:'spotify:track:9999999999999999999999', label:'Prior - Track' }]; view = 'lists';", ctx);
      p55.S.track = { uri: "spotify:track:9999999999999999999999", name: "Prior Song", artists: "Prior Artist", album: "Prior Album", art: "https://i.scdn.co/image/p", artBig: "https://i.scdn.co/image/p" };
      p55.S.playing = true;
      p55.S.pos = 12345;
      p55.S.dur = 200000;
      p55.S.deviceId = "dev-1";
      p55.S.ctx = "spotify:playlist:prior";
      ctx.setStat("Ready from Prior");

      // Mock Spotify token + API responses + ChronoTuner + Genre Atlas
      const apiCalls = [];
      let resolveSlowPlaylist = null;
      vm.runInContext("tok = { access_token:'mock_tok', expires_at: Date.now() + 3600000 };", ctx);
      ctx.api = async (p, opt = {}) => {
        apiCalls.push({ path: p, method: opt.method || "GET", body: opt.body });
        if (p === "/me/playlists?limit=50") {
          return { items: [{ id: "pl1", name: "90s Bangers", tracks: { total: 2 } }, { id: "pl403", name: "Locked List", tracks: { total: 5 } }] };
        }
        if (p === "/me/tracks?limit=50") {
          return {
            items: [{
              track: {
                uri: "spotify:track:2222222222222222222222",
                id: "2222222222222222222222",
                name: "Secret Mystery Hit - 2015 Remaster",
                artists: [{ name: "Mystery Band" }],
                album: { name: "Hidden Album", release_date: "1997-01-01", images: [{ url: "https://i.scdn.co/image/secret" }] },
              },
            }],
          };
        }
        if (p === "/playlists/pl403/items?limit=50") {
          throw new Error("403 Forbidden");
        }
        if (p === "/playlists/pl1/items?limit=50") {
          return await new Promise(res => { resolveSlowPlaylist = () => res({ items: [{ track: { uri: "spotify:track:3333333333333333333333", id: "3333333333333333333333", name: "Banger One", artists: [{ name: "Artist One" }], album: { name: "Alb", release_date: "1998", images: [] } } }] }); });
        }
        return null;
      };
      ctx.tunerPick = async (y) => [{
        uri: "spotify:track:4444444444444444444444",
        id: "4444444444444444444444",
        name: "Era Cut " + y,
        artists: [{ name: "Era Artist" }],
        album: { name: "Era LP", release_date: String(y), images: [] },
      }];
      ctx.genreTracks = async (g) => [{
        uri: "spotify:track:5555555555555555555555",
        id: "5555555555555555555555",
        name: "Atlas Track",
        artists: [{ name: g + " Hero" }],
        album: { name: "Atlas LP", release_date: "2001", images: [] },
      }];

      ctx.songlessOpen();
      // Wait for initial async /me/tracks + /me/playlists load
      for (let i = 0; i < 20; i++) await new Promise(r => setImmediate(r));

      assert.strictEqual(p55.isSpoilerMasked(), true, "Songless must engage Spoiler Shield on open");
      assert.strictEqual(ctx.document.body.classList.contains("sl-masked"), true);
      assert.strictEqual(ctx.document.querySelector("#sl_p_playlist").classList.contains("on"), true, "Spotify connected -> playlist pool active by default");
      assert.strictEqual(ctx.document.title, "Dayless Mystery Round - DayAmp", "document.title masked");
      assert.strictEqual(mediaMetaSet[mediaMetaSet.length - 1]?.title, "Mystery Track", "mediaSession title masked");
      assert.strictEqual(ctx.marqueeText(), "DAYLESS *** MYSTERY TRACK - LISTEN & BUZZ IN ***", "marquee masked");
      assert.strictEqual(ctx.document.querySelector("#plstat").textContent, "DAYLESS SHIELD ACTIVE - TRACK HIDDEN", "#plstat masked");
      assert.strictEqual(ctx.document.querySelector("#lyrstat").textContent, "SHIELDED", "#lyrstat shielded");
      assert.strictEqual(ctx.document.querySelector("#cover").title, "Album art hidden during Dayless round", "album art title masked");
      assert.strictEqual(fakeListRow.classList.contains("cur"), false, "playlist .cur cleared while shielded");

      // Calling flash() with a secret title must not stick on marquee while masked
      ctx.flash("Secret Mystery Hit", true);
      assert.strictEqual(ctx.marqueeText(), "DAYLESS *** MYSTERY TRACK - LISTEN & BUZZ IN ***");

      // Play snippet -> sends PUT /me/player/play for mystery track, shield stays ON, cover/marquee remain masked
      await ctx.document.querySelector("#sl_play").onclick();
      assert(apiCalls.some(c => c.method === "PUT" && c.path.startsWith("/me/player/play")), "Spotify play endpoint called");
      assert.strictEqual(p55.isSpoilerMasked(), true);
      assert.strictEqual(ctx.marqueeText(), "DAYLESS *** MYSTERY TRACK - LISTEN & BUZZ IN ***");
      assert.strictEqual(ctx.document.title, "Dayless Mystery Round - DayAmp");

      // Keyboard guard: pressing 'j' must NOT trigger openJump (and invokes stopImmediatePropagation), Space must buzz & stop playback
      let jumpTriggered = false;
      ctx.openJump = () => { jumpTriggered = true; };
      let jPrevented = false, jStopped = false;
      for (const l of docListeners55.keydown.slice()) {
        l.fn({ key: "j", ctrlKey: false, metaKey: false, altKey: false, repeat: false, target: {}, preventDefault() { jPrevented = true; }, stopImmediatePropagation() { jStopped = true; } });
      }
      assert.strictEqual(jPrevented, true, "Songless intercepts 'j' while open");
      assert.strictEqual(jStopped, true, "Songless calls stopImmediatePropagation on blocked keys");
      assert.strictEqual(jumpTriggered, false, "Songless prevents 'j' Jump leak");

      for (const l of docListeners55.keydown.slice()) {
        l.fn({ key: " ", code: "Space", ctrlKey: false, metaKey: false, altKey: false, repeat: false, target: {}, preventDefault() {}, stopImmediatePropagation() {} });
      }
      assert(ctx.document.querySelector("#sl_msg").textContent.includes("BUZZED"), "Space buzzes in");
      assert.strictEqual(p55.S.playing, false, "Buzz pauses snippet audio");

      // Submit correct guess -> reveals track & unshields chrome cleanly
      ctx.document.querySelector("#sl_in").value = "Secret Mystery Hit";
      ctx.document.querySelector("#sl_submit").onclick();
      assert.strictEqual(p55.isSpoilerMasked(), false, "Win lifts Spoiler Shield");
      assert.strictEqual(ctx.document.querySelector("#sl_reveal").hidden, false, "#sl_reveal visible on win");
      assert(ctx.document.querySelector("#sl_msg").textContent.includes("Secret Mystery Hit - 2015 Remaster"));
      assert(ctx.document.title.includes("Secret Mystery Hit - 2015 Remaster"), "document.title unmasked on win");

      // Next Song re-engages shield before next track loads
      ctx.document.querySelector("#sl_next").onclick();
      for (let i = 0; i < 10; i++) await new Promise(r => setImmediate(r));
      assert.strictEqual(p55.isSpoilerMasked(), true, "Next Song re-arms Spoiler Shield");
      assert.strictEqual(ctx.document.querySelector("#sl_reveal").hidden, true, "#sl_reveal hidden on Next Song");

      // Switch to ChronoTuner Era and Genre Atlas pools cleanly
      ctx.document.querySelector("#sl_p_tuner").onclick();
      for (let i = 0; i < 10; i++) await new Promise(r => setImmediate(r));
      assert.strictEqual(ctx.document.querySelector("#sl_p_tuner").classList.contains("on"), true);
      assert(ctx.document.querySelector("#sl_msg").textContent.includes("ChronoTuner"), "ChronoTuner pool loaded");

      ctx.document.querySelector("#sl_p_atlas").onclick();
      for (let i = 0; i < 10; i++) await new Promise(r => setImmediate(r));
      assert.strictEqual(ctx.document.querySelector("#sl_p_atlas").classList.contains("on"), true);
      assert(ctx.document.querySelector("#sl_msg").textContent.includes("Genre Atlas"), "Genre Atlas pool loaded");

      // Close Songless -> restores prior Spotify track + unmasks + clears listeners idempotently
      ctx.document.querySelector("#cl").onclick();
      assert.strictEqual(p55.isSpoilerMasked(), false, "Close removes Spoiler Shield");
      assert.strictEqual(p55.S.track?.uri, "spotify:track:9999999999999999999999", "Prior Spotify track restored on close");
      assert(apiCalls.some(c => c.method === "PUT" && c.path.startsWith("/me/player/play") && c.body?.offset?.uri === "spotify:track:9999999999999999999999"), "Prior Spotify playback resumed on close");
      assert.strictEqual(docListeners55.keydown.length, 0, "Songless keydown listener cleaned up");

      // Test stale async pool fetch (reqGen race) + 403 playlist error + Local-primary without Spotify
      vm.runInContext("tok = null;", ctx);
      p55.loc.q = [{ name: "Local Demo Song", artists: "Local Band", album: "Local LP", uri: "local:demo1", art: "", file: { name: "01 Local Band - Local Demo Song.wav" } }];
      ctx.songlessOpen();
      for (let i = 0; i < 10; i++) await new Promise(r => setImmediate(r));
      assert.strictEqual(ctx.document.querySelector("#sl_p_local").classList.contains("on"), true, "Without Spotify, Local Files becomes primary when loc.q non-empty");
      assert.strictEqual(p55.isSpoilerMasked(), true);
      ctx.document.querySelector("#cl").onclick();
      assert.strictEqual(p55.isSpoilerMasked(), false);

      // 403 unowned playlist handling
      vm.runInContext("tok = { access_token:'mock_tok', expires_at: Date.now() + 3600000 };", ctx);
      ctx.songlessOpen("playlist");
      for (let i = 0; i < 10; i++) await new Promise(r => setImmediate(r));
      const plSel = ctx.document.querySelector("#sl_pl_sel");
      plSel.value = "pl403";
      plSel.onchange();
      for (let i = 0; i < 10; i++) await new Promise(r => setImmediate(r));
      assert(ctx.document.querySelector("#sl_msg").textContent.includes("someone else's playlist"), "403 playlist gives actionable guidance");
      ctx.document.querySelector("#cl").onclick();

      // Test async stale playlist fetch resolved after close does NOT mutate cur or shield
      ctx.songlessOpen("playlist");
      for (let i = 0; i < 10; i++) await new Promise(r => setImmediate(r));
      const plSel2 = ctx.document.querySelector("#sl_pl_sel");
      plSel2.value = "pl1";
      plSel2.onchange();
      ctx.document.querySelector("#cl").onclick();
      if (resolveSlowPlaylist) resolveSlowPlaylist();
      for (let i = 0; i < 10; i++) await new Promise(r => setImmediate(r));
      assert.strictEqual(p55.isSpoilerMasked(), false, "Stale resolved fetch after close keeps shield OFF");

      // P1 verification: Open-then-close WITHOUT playing a snippet (including Synth mode) restores paused Spotify track
      apiCalls.length = 0;
      p55.S.track = { uri: "spotify:track:9999999999999999999999", name: "Prior Song", artists: "Prior Artist", album: "Prior Album" };
      p55.S.playing = true;
      p55.S.pos = 54321;
      p55.S.deviceId = "dev-1";
      p55.S.ctx = "spotify:playlist:prior";
      ctx.songlessOpen("synth");
      for (let i = 0; i < 6; i++) await new Promise(r => setImmediate(r));
      assert.strictEqual(p55.S.playing, false, "Opening Songless pauses running prior track");
      // Simulate closing via #dlgx / Escape (resetBonusCleanup)
      ctx.resetBonusCleanup(null);
      assert.strictEqual(p55.isSpoilerMasked(), false, "resetBonusCleanup removes Spoiler Shield");
      assert.strictEqual(docListeners55.keydown.length, 0, "resetBonusCleanup removes keydown listener");
      assert(apiCalls.some(c => c.method === "PUT" && c.path.startsWith("/me/player/play") && c.body?.offset?.uri === "spotify:track:9999999999999999999999"), "Open-then-close in synth mode without snippet restores prior track");

      // P1 verification: SDK device (`player` + S.deviceId === myDevice) restores via playCtx when mystery URI replaced prior URI
      let sdkResumeCalled = 0;
      vm.runInContext("myDevice = 'sdk-dev';", ctx);
      vm.runInContext("player = { pause: async () => {}, seek: async () => {}, resume: async () => { __sdkResumeCount++; } };", ctx);
      ctx.__sdkResumeCount = 0;
      apiCalls.length = 0;
      p55.S.track = { uri: "spotify:track:9999999999999999999999", name: "Prior Song", artists: "Prior Artist", album: "Prior Album" };
      p55.S.playing = true;
      p55.S.deviceId = "sdk-dev";
      p55.S.ctx = "spotify:playlist:prior";
      ctx.songlessOpen("playlist");
      for (let i = 0; i < 15; i++) await new Promise(r => setImmediate(r));
      await ctx.document.querySelector("#sl_play").onclick();
      assert.strictEqual(p55.S.track?.uri, "spotify:track:2222222222222222222222");
      ctx.document.querySelector("#cl").onclick();
      assert.strictEqual(ctx.__sdkResumeCount, 0, "SDK restore must NOT resume mystery track on player when S.track changed");
      assert(apiCalls.some(c => c.method === "PUT" && c.path.startsWith("/me/player/play") && c.body?.offset?.uri === "spotify:track:9999999999999999999999"), "SDK restore reloads prior track via playCtx");

      // P1 verification: !wasPlaying Spotify snippet keeps S.track honest rather than faking prior track back
      apiCalls.length = 0;
      p55.S.track = { uri: "spotify:track:9999999999999999999999", name: "Prior Paused", artists: "Prior Artist", album: "Prior Album" };
      p55.S.playing = false;
      p55.S.deviceId = "sdk-dev";
      ctx.songlessOpen("playlist");
      for (let i = 0; i < 15; i++) await new Promise(r => setImmediate(r));
      await ctx.document.querySelector("#sl_play").onclick();
      ctx.document.querySelector("#cl").onclick();
      assert.strictEqual(p55.S.playing, false, "!wasPlaying remains paused on close");
      assert.strictEqual(p55.S.track?.uri, "spotify:track:2222222222222222222222", "!wasPlaying keeps S.track synced with real device instead of faking prior URI");
      vm.runInContext("myDevice = null; player = null;", ctx);

      // P1 verification: stale in-flight play PUT resolving after close does NOT leak mystery S.track; double-click Play and Play->Next/Buzz in flight
      let releasePlayPut = null;
      const prevApi = ctx.api;
      ctx.api = async (p, opt = {}) => {
        if (opt.method === "PUT" && p.startsWith("/me/player/play") && opt.body?.uris?.[0] === "spotify:track:2222222222222222222222") {
          return await new Promise(res => { releasePlayPut = () => res(null); });
        }
        return prevApi(p, opt);
      };
      p55.S.track = { uri: "spotify:track:9999999999999999999999", name: "Prior Song", artists: "Prior Artist", album: "Prior Album" };
      p55.S.playing = true;
      p55.S.deviceId = "dev-1";
      ctx.songlessOpen("playlist");
      for (let i = 0; i < 15; i++) await new Promise(r => setImmediate(r));
      const pendingPlay = ctx.document.querySelector("#sl_play").onclick();
      ctx.document.querySelector("#cl").onclick();
      if (releasePlayPut) releasePlayPut();
      await pendingPlay;
      assert.strictEqual(p55.isSpoilerMasked(), false);
      assert.strictEqual(p55.S.track?.uri, "spotify:track:9999999999999999999999", "Stale play PUT resolving after close must NOT overwrite S.track with mystery track");

      // Double-click Play: resolving Play #1 after Play #2 started must NOT pause Play #2
      const releaseQueue = [];
      ctx.api = async (p, opt = {}) => {
        apiCalls.push({ path: p, method: opt.method || "GET", body: opt.body });
        if (opt.method === "PUT" && p.startsWith("/me/player/play") && opt.body?.uris?.[0] === "spotify:track:2222222222222222222222") {
          return await new Promise(res => releaseQueue.push(() => res(null)));
        }
        return prevApi(p, opt);
      };
      ctx.songlessOpen("playlist");
      for (let i = 0; i < 15; i++) await new Promise(r => setImmediate(r));
      apiCalls.length = 0;
      const play1 = ctx.document.querySelector("#sl_play").onclick();
      const play2 = ctx.document.querySelector("#sl_play").onclick();
      if (releaseQueue[1]) releaseQueue[1]();
      await play2;
      if (releaseQueue[0]) releaseQueue[0]();
      await play1;
      assert(!apiCalls.some(c => c.method === "PUT" && c.path.startsWith("/me/player/pause")), "Double-click Play resolving stale Play #1 must NOT pause Play #2");
      ctx.document.querySelector("#cl").onclick();

      // Play then Buzz while PUT is in flight: stale PUT resolving after Buzz must force pause even when S.playing was false
      releaseQueue.length = 0;
      p55.S.playing = false;
      ctx.songlessOpen("playlist");
      for (let i = 0; i < 15; i++) await new Promise(r => setImmediate(r));
      apiCalls.length = 0;
      const playInFlight = ctx.document.querySelector("#sl_play").onclick();
      ctx.document.querySelector("#sl_buzz").onclick();
      if (releaseQueue[0]) releaseQueue[0]();
      await playInFlight;
      assert(apiCalls.some(c => c.method === "PUT" && c.path.startsWith("/me/player/pause")), "In-flight PUT resolving after Buzz must force pause on device");
      ctx.document.querySelector("#cl").onclick();
      ctx.api = prevApi;

      // P1 verification: myDevice ('sdk-dev') overrides external S.deviceId ('ext-phone') and pauseSnippetAudio pauses sdk-dev (player.pause) not ext-phone
      ctx.__sdkPauseCount = 0;
      vm.runInContext("myDevice = 'sdk-dev';", ctx);
      vm.runInContext("player = { pause: async () => { __sdkPauseCount++; }, seek: async () => {}, resume: async () => {} };", ctx);
      p55.S.track = { uri: "spotify:track:9999999999999999999999", name: "Prior Ext", artists: "Artist", album: "Alb" };
      p55.S.playing = true;
      p55.S.deviceId = "ext-phone";
      ctx.songlessOpen("playlist");
      for (let i = 0; i < 15; i++) await new Promise(r => setImmediate(r));
      apiCalls.length = 0;
      await ctx.document.querySelector("#sl_play").onclick();
      assert(apiCalls.some(c => c.method === "PUT" && c.path.includes("device_id=sdk-dev")), "Snippet PUT targets myDevice over external S.deviceId");
      ctx.document.querySelector("#sl_buzz").onclick();
      assert.strictEqual(ctx.__sdkPauseCount, 1, "Buzz pauses active snippet device (player.pause on sdk-dev), not ext-phone");
      assert(!apiCalls.some(c => c.method === "PUT" && c.path.startsWith("/me/player/pause?device_id=ext-phone")), "Must NOT send snippet pause to wrong external device");
      ctx.document.querySelector("#cl").onclick();
      vm.runInContext("myDevice = null; player = null;", ctx);

      // P1/P2 verification: Hear Full Song transfers ownership so Close keeps discovered song playing even while S.playing === true
      const ctl55 = getLex(ctx, ["ctl"]).ctl;
      origPlayCtx55 = ctl55.playCtx;
      ctl55.playCtx = async body => {
        apiCalls.push({ path: "/me/player/play?device_id=" + (p55.S.deviceId || ""), method: "PUT", body });
        return true;
      };
      p55.S.track = { uri: "spotify:track:9999999999999999999999", name: "Prior Song", artists: "Prior Artist", album: "Prior Album" };
      p55.S.playing = true;
      p55.S.deviceId = "dev-1";
      ctx.songlessOpen("playlist");
      for (let i = 0; i < 15; i++) await new Promise(r => setImmediate(r));
      ctx.document.querySelector("#sl_giveup").onclick();
      await ctx.document.querySelector("#sl_full").onclick();
      p55.S.playing = true;
      p55.S.track = { uri: "spotify:track:2222222222222222222222", name: "Secret Mystery Hit - 2015 Remaster", artists: "Mystery Band", album: "Hidden Album" };
      apiCalls.length = 0;
      ctx.document.querySelector("#cl").onclick();
      assert.strictEqual(p55.S.playing, true, "After Hear Full Song, Closing must NOT pause the full song");
      assert(!apiCalls.some(c => c.method === "PUT" && c.path.startsWith("/me/player/pause")), "After Hear Full Song, Closing must NOT send pause");
      assert(!apiCalls.some(c => c.method === "PUT" && c.body?.offset?.uri === "spotify:track:9999999999999999999999"), "After Hear Full Song, Closing must not revert to prior track");
    } finally {
      if (typeof getLex(ctx, ["ctl"]).ctl === "object" && typeof origPlayCtx55 === "function") getLex(ctx, ["ctl"]).ctl.playCtx = origPlayCtx55;
      vm.runInContext(`tok = ${origTok ? JSON.stringify(origTok) : "null"}; rows = []; view = "lists"; myDevice = null; player = null;`, ctx);
      p55.loc.q = [];
      p55.loc.on = false;
      p55.S.track = null;
      p55.S.playing = false;
      p55.S.ctx = null;
      p55.S.pos = 0;
      p55.S.dur = 0;
      p55.S.deviceId = null;
      ctx.songlessSetShield(false, { restoreStat: "-" });
      ctx.api = origApi;
      ctx.tunerPick = origTunerPick;
      ctx.genreTracks = origGenreTracks;
      ctx.followYear = origFollowYear;
      ctx.updateHere = origUpdateHere;
      ctx.setStat = origSetStat;
      ctx.document.addEventListener = origDocAdd55;
      ctx.document.removeEventListener = origDocRem55;
      ctx.document.querySelectorAll = origQSA55;
      ctx.document.querySelector = origQS55;
      ctx.document.createElement = origCE55;
      ctx.$ = origDollar55;
      ctx.openJump = origJump;
      p55.LS.del("ra_songless_src");
      p55.LS.del("ra_songlessbest");
    }
  }

  // Pass 56: Game Show Stage Mode + Pass 55 R3 [P2] + Fable R1 & Opus R2 hardening
  {
    const p56 = getLex(ctx, [
      "partyStage", "MUGEN_DEMO_STAGES", "LS", "wall", "cyber", "mgb", "ph",
      "streamer", "vpSt", "sng", "S", "loc", "ctl", "EGG_WORDS", "EGG_WORD_ALIASES"
    ]);
    const els56 = new Map();
    const docStyleProps = new Map();
    const docAdded56 = [];
    const docRemoved56 = [];
    const winAdded56 = [];
    const winRemoved56 = [];
    const noop56 = () => {};
    const ctx2d56 = new Proxy({
      canvas: { width: 259, height: 50, clientWidth: 259, clientHeight: 50 },
      createLinearGradient: () => ({ addColorStop: noop56 }),
      createRadialGradient: () => ({ addColorStop: noop56 }),
      measureText: () => ({ width: 24 }),
      getImageData: () => ({ data: new Uint8ClampedArray(16) }),
    }, { get: (t, prop) => (prop in t ? t[prop] : noop56) });

    const makeStageEl = (tag = "div") => {
      const classes = new Set();
      const children = [];
      const elStyleProps = new Map();
      let _id = "";
      let _html = "";
      const el = {
        tagName: String(tag || "div").toUpperCase(),
        style: {
          display: "",
          setProperty: (k, v) => elStyleProps.set(k, String(v)),
          removeProperty: k => elStyleProps.delete(k),
          getPropertyValue: k => elStyleProps.get(k) || ""
        },
        _styleProps: elStyleProps,
        dataset: {},
        hidden: false,
        disabled: false,
        value: "",
        textContent: "",
        width: 300,
        height: 150,
        clientWidth: 300,
        clientHeight: 150,
        children,
        parentElement: null,
        contains: child => !!child && (children.includes(child) || children.some(c => c.contains?.(child))),
        className: "",
        classList: {
          add: c => { classes.add(c); el.className = [...classes].join(" "); },
          remove: c => { classes.delete(c); el.className = [...classes].join(" "); },
          contains: c => classes.has(c),
          toggle: (c, f) => {
            const on = f === undefined ? !classes.has(c) : !!f;
            if (on) classes.add(c);
            else classes.delete(c);
            el.className = [...classes].join(" ");
            return on;
          },
        },
        get id() { return _id; },
        set id(v) {
          _id = String(v || "");
          if (_id) els56.set("#" + _id, el);
        },
        get innerHTML() { return _html; },
        set innerHTML(s) {
          _html = String(s || "");
          if (_id === "setupBody") {
            for (const k of [...els56.keys()]) {
              if (/^#(sl_|tr_|jp_|wl_|pg_st_|pg_box|pg_host_root|pg_stage_bar|tw_|cl$|eg_|eg_aud)/.test(k) || k.startsWith("[data-pm=") || k.startsWith("[data-wltab=")) {
                els56.delete(k);
              }
            }
          } else if (_id === "wl_stage") {
            for (const k of [...els56.keys()]) {
              if (k.startsWith("[data-pm=")) els56.delete(k);
            }
          } else if (_id === "vp_stage_layer") {
            for (const k of [...els56.keys()]) {
              if (k.startsWith("#vp_st_")) els56.delete(k);
            }
          }
          if (_id === "setupBody" || _id === "wl_stage" || _id === "vp_stage_layer" || _id === "sng_st_bar") {
            const matches = [..._html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
            for (const m of matches) {
              if (!els56.has("#" + m)) {
                const sub = makeStageEl(m.includes("roll") || m.includes("cv") ? "canvas" : "div");
                sub.id = m;
              }
            }
            for (const pm of ["hero", "auto", "real"]) {
              if (_html.includes(`data-pm="${pm}"`)) {
                const pmBtn = makeStageEl("button");
                pmBtn.dataset.pm = pm;
                els56.set(`[data-pm="${pm}"]`, pmBtn);
              }
            }
            for (const wt of ["hoedown", "hat", "news", "questions", "quirks"]) {
              if (_html.includes(`data-wltab="${wt}"`)) {
                const wtBtn = makeStageEl("button");
                wtBtn.dataset.wltab = wt;
                els56.set(`[data-wltab="${wt}"]`, wtBtn);
              }
            }
          }
        },
        append: (...nodes) => {
          for (const n of nodes) {
            if (n && typeof n === "object") {
              if (n.parentElement && n.parentElement !== el && Array.isArray(n.parentElement.children)) {
                const idx = n.parentElement.children.indexOf(n);
                if (idx >= 0) n.parentElement.children.splice(idx, 1);
              }
              n.parentElement = el;
              children.push(n);
              if (n.id) els56.set("#" + n.id, n);
            }
          }
        },
        prepend: (...nodes) => {
          for (let i = nodes.length - 1; i >= 0; i--) {
            const n = nodes[i];
            if (n && typeof n === "object") {
              if (n.parentElement && n.parentElement !== el && Array.isArray(n.parentElement.children)) {
                const idx = n.parentElement.children.indexOf(n);
                if (idx >= 0) n.parentElement.children.splice(idx, 1);
              }
              n.parentElement = el;
              children.unshift(n);
              if (n.id) els56.set("#" + n.id, n);
            }
          }
        },
        appendChild: n => { el.append(n); return n; },
        replaceChildren: (...nodes) => { for (const c of children) c.parentElement = null; children.length = 0; el.append(...nodes); },
        insertBefore: (n, ref) => {
          if (n && typeof n === "object") {
            if (n.parentElement && n.parentElement !== el && Array.isArray(n.parentElement.children)) {
              const oldIdx = n.parentElement.children.indexOf(n);
              if (oldIdx >= 0) n.parentElement.children.splice(oldIdx, 1);
            }
            n.parentElement = el;
            const rIdx = ref ? children.indexOf(ref) : -1;
            if (rIdx >= 0) children.splice(rIdx, 0, n);
            else children.push(n);
            const reg = node => {
              if (!node || typeof node !== "object") return;
              if (node.id) els56.set("#" + node.id, node);
              if (Array.isArray(node.children)) node.children.forEach(reg);
            };
            reg(n);
          }
          return n;
        },
        after: () => {},
        before: () => {},
        click: () => { if (typeof el.onclick === "function") el.onclick(); },
        remove: () => {
          const unreg = node => {
            if (!node || typeof node !== "object") return;
            if (node.id) els56.delete("#" + node.id);
            if (Array.isArray(node.children)) node.children.forEach(unreg);
          };
          unreg(el);
          if (el.parentElement && Array.isArray(el.parentElement.children)) {
            const idx = el.parentElement.children.indexOf(el);
            if (idx >= 0) el.parentElement.children.splice(idx, 1);
            el.parentElement = null;
          }
        },
        querySelector: s => {
          if (typeof s === "string" && s.startsWith("#")) {
            const want = s.slice(1);
            const findId = node => {
              if (!node || typeof node !== "object") return null;
              if (node.id === want) return node;
              if (Array.isArray(node.children)) {
                for (const c of node.children) {
                  const hit = findId(c);
                  if (hit) return hit;
                }
              }
              return null;
            };
            const localHit = findId(el);
            if (localHit) return localHit;
          }
          return els56.get(s) || null;
        },
        querySelectorAll: s => {
          if (s === "#jp_scores > div") return els56.get("#jp_scores")?.children || [];
          if (s === "#tr_opts .tr_opt") return els56.get("#tr_opts")?.children || [];
          if (s === "[data-pm]") return ["hero", "auto", "real"].map(k => els56.get(`[data-pm="${k}"]`)).filter(Boolean);
          return [];
        },
        getContext: () => ctx2d56,
        focus: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        setAttribute: () => {},
        getAttribute: () => null,
      };
      return el;
    };

    for (const fixed of ["#setup", "#setupBody", "#wall", "#stack", "#vizhole", "#menu", "#kara", "#phonebar", "#htphud", "#mdc", "#mdo", "#plstat", "#sngov", "#sngstat", "#s_sngstage", "#s_mic", "#s_free", "#s_diff", "#s_mode", "#s_drive", "#m_sing"]) {
      const e = makeStageEl(fixed === "#mdc" || fixed === "#mdo" ? "canvas" : "div");
      e.id = fixed.slice(1);
    }

    const origQS56 = ctx.document.querySelector;
    const origQSA56 = ctx.document.querySelectorAll;
    const origCE56 = ctx.document.createElement;
    const origDollar56 = ctx.$;
    const origDocAdd56 = ctx.document.addEventListener;
    const origDocRem56 = ctx.document.removeEventListener;
    const origWinAdd56 = ctx.addEventListener;
    const origWinRem56 = ctx.removeEventListener;
    const origBgUse56 = ctx.bgUse;
    const origMugenUseDemo56 = ctx.mugenUseDemo;
    const origMugenUse56 = ctx.mugenUse;
    const origCyberOn56 = ctx.cyberOn;
    const origCyberOff56 = ctx.cyberOff;
    const origCyberTrig56 = ctx.cyberTrigger;
    const origGlowSet56 = ctx.glowSet;
    const origGlowSt56 = ctx.glowSt;
    const origGlowBurst56 = ctx.glowBurst;
    const origInitViz56 = ctx.initViz;
    const origSizeViz56 = ctx.sizeViz;
    const origShowMenu56 = ctx.showMenu;
    const origFlash56 = ctx.flash;
    const origSetStage56 = ctx.setStage;
    const origSetFill56 = ctx.setFill;
    const origIdleSet56 = ctx.idleSet;
    const origVpSetStage56 = ctx.vpSetStage;
    const origSetSingStage56 = ctx.setSingStage;
    const origOpenJump56 = ctx.openJump;
    const origOpenSettings56 = ctx.openSettings;
    const origShowKeys56 = ctx.showKeys;
    const origEnterTV56 = ctx.enterTV;
    const origJeopardyOpen56 = ctx.jeopardyOpen;
    const origTriviaOpen56 = ctx.triviaOpen;
    const origSonglessOpen56 = ctx.songlessOpen;
    const origWhoselineOpen56 = ctx.whoselineOpen;
    const origFsEl56 = ctx.document.fullscreenElement;
    const origReqFs56 = ctx.document.documentElement.requestFullscreen;
    const origExitFs56 = ctx.document.exitFullscreen;
    const origDocElStyle56 = ctx.document.documentElement.style;
    const origBodyAppend56 = ctx.document.body.append;
    const origApi56 = ctx.api;
    const origPlayCtx56 = p56.ctl?.playCtx;

    let glowMockOn = false;
    let menuItems56 = [];
    const flashes56 = [];
    let fsReqCalls = 0, fsExitCalls = 0;

    const waitFor56 = async (pred, label = "condition", limit = 60) => {
      for (let i = 0; i < limit; i++) {
        const res = pred();
        if (res) return res;
        await new Promise(r => setImmediate(r));
      }
      throw new Error("Timed out waiting for " + label);
    };

    try {
      ctx.document.querySelector = s => {
        if (els56.has(s)) return els56.get(s);
        if (/^#(pg_stage_bar|pg_st_|pg_host_root|tw_|vp_stage_layer|vp_st_|sng_st_bar|sng_vote_box|sl_|tr_|jp_|wl_|pg_box|cl$|setup$|setupBody$|menu$|wall$|stack$|vizhole$)|^\[data-pm=/.test(s)) return null;
        return origQS56(s);
      };
      ctx.document.querySelectorAll = s => {
        const res = els56.get(s);
        if (s === "#jp_scores > div") return els56.get("#jp_scores")?.children || [];
        if (s === "#tr_opts .tr_opt") return els56.get("#tr_opts")?.children || [];
        if (s === "[data-pm]") return ["hero", "auto", "real"].map(k => els56.get(`[data-pm="${k}"]`)).filter(Boolean);
        if (s === "#wl_wrap .wl_tabs button") return ["hoedown", "hat", "news", "questions", "quirks"].map(k => els56.get(`[data-wltab="${k}"]`)).filter(Boolean);
        return res ? [res] : [];
      };
      ctx.document.createElement = tag => makeStageEl(tag);
      ctx.$ = s => ctx.document.querySelector(s);
      ctx.document.documentElement.style = {
        setProperty: (k, v) => docStyleProps.set(k, String(v)),
        removeProperty: k => docStyleProps.delete(k)
      };
      ctx.document.body.append = (...nodes) => {
        for (const n of nodes) {
          if (n && typeof n === "object") {
            if (n.parentElement && n.parentElement !== ctx.document.body && Array.isArray(n.parentElement.children)) {
              const idx = n.parentElement.children.indexOf(n);
              if (idx >= 0) n.parentElement.children.splice(idx, 1);
            }
            n.parentElement = ctx.document.body;
          }
        }
      };
      const addList56 = (arr, ev, fn, cap) => {
        if (!arr.some(l => l.ev === ev && l.fn === fn && l.cap === !!cap)) arr.push({ ev, fn, cap: !!cap });
      };
      const remList56 = (arr, ev, fn, cap) => {
        for (let i = arr.length - 1; i >= 0; i--) {
          if (arr[i].ev === ev && arr[i].fn === fn && arr[i].cap === !!cap) arr.splice(i, 1);
        }
      };
      ctx.document.addEventListener = (ev, fn, cap) => addList56(docAdded56, ev, fn, cap);
      ctx.document.removeEventListener = (ev, fn, cap) => remList56(docAdded56, ev, fn, cap);
      ctx.addEventListener = (ev, fn, cap) => addList56(winAdded56, ev, fn, cap);
      ctx.removeEventListener = (ev, fn, cap) => remList56(winAdded56, ev, fn, cap);

      const fireDocKey56 = (key, extra = {}) => {
        const active = docAdded56.filter(a => a.ev === "keydown");
        let prevented = false, stopped = false;
        const ev = {
          key,
          code: extra.code || "",
          shiftKey: !!extra.shiftKey,
          ctrlKey: !!extra.ctrlKey,
          metaKey: !!extra.metaKey,
          altKey: !!extra.altKey,
          repeat: !!extra.repeat,
          target: extra.target || { tagName: "BODY" },
          preventDefault: () => { prevented = true; },
          stopPropagation: () => {},
          stopImmediatePropagation: () => { stopped = true; }
        };
        for (const l of active) {
          l.fn(ev);
          if (stopped) break;
        }
        if (extra.includeBoot && !stopped) {
          for (const l of (ctx.__bootDocListeners || []).filter(a => a.ev === "keydown")) {
            l.fn(ev);
            if (stopped) break;
          }
        }
        return { prevented, stopped };
      };

      ctx.cyberOn = () => { p56.cyber.on = true; };
      ctx.cyberOff = () => { p56.cyber.on = false; };
      ctx.cyberTrigger = k => { p56.cyber._last = k; };
      ctx.glowSet = v => { glowMockOn = !!v; };
      ctx.glowSt = () => ({ on: glowMockOn, manual: false, fromSong: false });
      ctx.glowBurst = () => {};
      ctx.mugenUseDemo = async id => {
        p56.mgb.on = true;
        p56.mgb.demoId = id;
        p56.mgb.name = id;
        ctx.localStorage.setItem("ra_bg", "mugen:" + id);
        ctx.localStorage.setItem("ra_mgstage", id);
      };
      ctx.mugenUse = async name => {
        p56.mgb.on = !!name;
        p56.mgb.name = name || "";
        if (!name) p56.mgb.demoId = "";
      };
      ctx.bgUse = async (kind, arg) => {
        if (kind === "milk") {
          p56.mgb.on = false; p56.mgb.name = ""; p56.mgb.demoId = ""; p56.ph.on = false;
          ctx.localStorage.setItem("ra_bg", "milk");
        } else if (kind === "mugen") {
          if (typeof arg === "string" && arg.startsWith("demo:")) await ctx.mugenUseDemo(arg.slice(5));
          else await ctx.mugenUse(arg || "saved1");
        } else if (kind === "photo") {
          p56.mgb.on = false; p56.mgb.name = ""; p56.mgb.demoId = ""; p56.ph.on = true;
          ctx.localStorage.setItem("ra_bg", "photo");
        }
      };
      ctx.initViz = async () => {};
      ctx.sizeViz = () => {};
      ctx.showMenu = (_ev, items) => { menuItems56 = items; };
      ctx.flash = m => { flashes56.push(String(m)); };
      let setStageCalls = [], setFillCalls = [], idleCalls = [];
      ctx.setStage = v => { setStageCalls.push(v); origSetStage56(v); };
      ctx.setFill = v => { setFillCalls.push(v); origSetFill56(v); };
      ctx.idleSet = v => { idleCalls.push(v); origIdleSet56(v); };

      ctx.document.fullscreenElement = null;
      ctx.document.documentElement.requestFullscreen = async () => {
        fsReqCalls++;
        ctx.document.fullscreenElement = ctx.document.documentElement;
      };
      ctx.document.exitFullscreen = async () => {
        fsExitCalls++;
        ctx.document.fullscreenElement = null;
      };

      // 1. Jeopardy Stage Mode: button, F, Esc, dataset.phase, switch -> Trivia preservation
      p56.mgb.on = false; p56.mgb.name = ""; p56.mgb.demoId = ""; p56.ph.on = false;
      p56.LS.del("ra_pg_scrim");
      ctx.document.body.classList.remove("pgstage");
      ctx.jeopardyOpen("classic");
      assert.strictEqual(ctx.partyStageOn(), false, "Stage Mode starts off on normal open");
      assert(els56.has("#jp_stage_btn"), "Jeopardy has #jp_stage_btn");
      els56.get("#jp_stage_btn").onclick();
      assert.strictEqual(ctx.partyStageOn(), true, "Stage button enters Stage Mode");
      assert(ctx.document.body.classList.contains("pgstage"), "body.pgstage set");
      assert(ctx.document.body.classList.contains("pgstage-jeopardy"), "body.pgstage-jeopardy set");
      assert.strictEqual(els56.get("#pg_st_title").textContent, "DAYPARDY! STAGE");

      // Pick tile -> dataset.phase === 'clue'
      const firstTile = els56.get("#jp_grid").children.find(c => c.tagName === "BUTTON");
      assert(firstTile, "Jeopardy tile present");
      firstTile.onclick();
      assert.strictEqual(els56.get("#jp_stage").dataset.phase, "clue", "#jp_stage dataset.phase becomes clue");

      // Editable target ignores F key
      fireDocKey56("f", { target: { tagName: "INPUT" } });
      assert.strictEqual(ctx.partyStageOn(), true, "F in input must not toggle Stage Mode");
      // Esc exits Stage Mode WITHOUT closing #setup or clearing clue state (and returns stopped:true)
      const escStageRes = fireDocKey56("Escape", { includeBoot: true });
      assert.strictEqual(escStageRes.stopped, true, "Esc inside Stage Mode calls stopImmediatePropagation");
      assert.strictEqual(ctx.partyStageOn(), false, "Esc exits Stage Mode");
      assert(els56.get("#setup").classList.contains("show"), "Esc from Stage Mode keeps modal open");
      assert.strictEqual(els56.get("#jp_stage").dataset.phase, "clue", "Esc from Stage Mode preserves active clue");

      // F re-enters Stage Mode
      fireDocKey56("f");
      assert.strictEqual(ctx.partyStageOn(), true, "F re-enters Stage Mode");

      // Scrim cycling & persistence + CSS vars directly on documentElement.style
      assert.strictEqual(docStyleProps.get("--pg-scrim"), "0.4");
      assert.strictEqual(docStyleProps.get("--pg-panel-a"), "0.78");
      els56.get("#pg_st_scrim").onclick();
      assert.strictEqual(p56.LS.get("ra_pg_scrim"), "deep");
      assert.strictEqual(docStyleProps.get("--pg-scrim"), "0.66");
      els56.get("#pg_st_scrim").onclick();
      assert.strictEqual(p56.LS.get("ra_pg_scrim"), "clear");
      assert.strictEqual(docStyleProps.get("--pg-scrim"), "0.16");

      // Backdrop menu + switching + Model A symmetric restore on Exit Stage + handoff preservation
      els56.get("#pg_st_bg").onclick({});
      assert(menuItems56.some(it => it.label === "Gibson 3D Overdrive"), "BG menu exposes Gibson 3D Overdrive");
      assert(menuItems56.some(it => it.label === "Payphone2Shell (2600 Hz)"), "BG menu exposes Payphone2Shell");
      await ctx.partyStagePickBackdrop("mugen", "demo:neon_rooftop");
      assert.strictEqual(p56.mgb.on, true);
      assert.strictEqual(els56.get("#pg_st_bg").textContent, "BG: Neon Rooftop 1995");
      await ctx.partyStageCycleBackdrop();
      assert.strictEqual(p56.mgb.demoId, "sunset_pier");
      vm.runInContext("viz = { loadPreset: () => {} }; presetNames = ['P0', 'P1']; presets = { P0: {}, P1: {} }; pIdx = 0;", ctx);
      await ctx.partyStagePickBackdrop("preset");
      assert.strictEqual(p56.mgb.on, false, "Switching to MilkDrop preset turns off MUGEN backdrop");
      assert.strictEqual(getLex(ctx, ["pIdx"]).pIdx, 1, "preset pick stepped real MilkDrop preset index");
      assert.strictEqual(els56.get("#pg_st_bg").textContent, "BG: MilkDrop");
      vm.runInContext("viz = null; presetNames = []; presets = {}; pIdx = 0;", ctx);

      // Exit Stage (Esc / Exit Stage button) symmetrically restores MUGEN backdrop & backdropChanged=false
      await ctx.partyStagePickBackdrop("mugen", "demo:neon_rooftop");
      assert.strictEqual(p56.mgb.on, true);
      els56.get("#pg_st_exit").onclick();
      await waitFor56(() => p56.mgb.on === false && p56.partyStage.backdropChanged === false, "Model A Exit Stage restore");
      assert.strictEqual(ctx.partyStageOn(), false, "Exit Stage exited Stage Mode");
      assert.strictEqual(p56.mgb.on, false, "Exit Stage symmetrically reverted stage MUGEN backdrop");
      assert.strictEqual(p56.partyStage.backdropChanged, false, "Exit Stage cleared backdropChanged");
      // Re-enter Stage Mode -> switch to Neon Rooftop again -> test in-stage handoffs
      els56.get("#jp_stage_btn").onclick();
      await ctx.partyStagePickBackdrop("mugen", "demo:neon_rooftop");
      assert.strictEqual(p56.mgb.on, true);
      assert.strictEqual(p56.mgb.demoId, "neon_rooftop");

      // Fullscreen toggle + streamer guard
      vm.runInContext("streamer = true", ctx);
      ctx.partyStageToggleFs();
      assert.strictEqual(fsReqCalls, 0, "Streamer mode blocks requestFullscreen");
      assert(flashes56.some(f => f.includes("Streamer mode")), "Streamer flash shown");
      vm.runInContext("streamer = false", ctx);
      ctx.partyStageToggleFs();
      await waitFor56(() => p56.partyStage.fsOwned === true, "requestFullscreen completion");
      assert.strictEqual(fsReqCalls, 1, "Fullscreen requested when not streamer");
      assert.strictEqual(p56.partyStage.fsOwned, true);
      assert.strictEqual(ctx.document.fullscreenElement, ctx.document.documentElement);

      // In-stage switches (#jp_reset, #jp_m_deep, #jp_quick -> Trivia, #tr_jeop -> Jeopardy) MUST preserve fullscreen & backdrop
      els56.get("#jp_reset").onclick();
      assert.strictEqual(ctx.partyStageOn(), true, "#jp_reset preserves Stage Mode");
      assert.strictEqual(fsExitCalls, 0, "#jp_reset does NOT exit fullscreen");
      assert.strictEqual(p56.partyStage.fsOwned, true, "#jp_reset keeps fsOwned");
      assert(ctx.document.fullscreenElement !== null, "#jp_reset keeps fullscreenElement");
      assert.strictEqual(p56.mgb.on, true, "#jp_reset keeps MUGEN backdrop");
      assert.strictEqual(p56.mgb.demoId, "neon_rooftop", "#jp_reset keeps Neon Rooftop");

      els56.get("#jp_m_deep").onclick();
      assert.strictEqual(ctx.partyStageOn(), true, "#jp_m_deep preserves Stage Mode");
      assert.strictEqual(fsExitCalls, 0, "#jp_m_deep does NOT exit fullscreen");
      assert.strictEqual(p56.mgb.demoId, "neon_rooftop", "#jp_m_deep keeps Neon Rooftop");

      els56.get("#jp_quick").onclick();
      assert.strictEqual(ctx.partyStageOn(), true, "Switching Jeopardy -> Trivia preserves Stage Mode");
      assert(ctx.document.body.classList.contains("pgstage-trivia"));
      assert(!ctx.document.body.classList.contains("pgstage-jeopardy"));
      assert.strictEqual(els56.get("#pg_st_title").textContent, "DAYTRIVIA STAGE");
      assert.strictEqual(els56.get("#pg_st_bg").textContent, "BG: Neon Rooftop 1995");
      assert(els56.has("#tr_stage_btn"));
      assert.strictEqual(fsExitCalls, 0, "Jeopardy -> Trivia handoff keeps fullscreen");
      assert.strictEqual(p56.partyStage.fsOwned, true, "Jeopardy -> Trivia handoff keeps fsOwned");
      assert(ctx.document.fullscreenElement !== null, "Jeopardy -> Trivia handoff keeps fullscreenElement");
      assert.strictEqual(p56.mgb.on, true, "Jeopardy -> Trivia handoff keeps MUGEN backdrop");

      // Also test cyber backdrop survival across Trivia -> Jeopardy handoff
      await ctx.partyStagePickBackdrop("cyber", "overdrive");
      assert.strictEqual(p56.cyber.on, true);
      els56.get("#tr_jeop").onclick();
      assert.strictEqual(ctx.partyStageOn(), true, "Trivia -> Jeopardy preserves Stage Mode");
      assert(ctx.document.body.classList.contains("pgstage-jeopardy"));
      assert(!ctx.document.body.classList.contains("pgstage-trivia"));
      assert.strictEqual(fsExitCalls, 0, "Trivia -> Jeopardy handoff keeps fullscreen");
      assert.strictEqual(p56.cyber.on, true, "Trivia -> Jeopardy handoff preserves Gibson 3D backdrop");

      // Close exits Stage Mode + exits owned fullscreen + restores backdrop (including cyber started during stage)
      els56.get("#pg_st_close").onclick();
      assert.strictEqual(ctx.partyStageOn(), false, "Close exits Stage Mode");
      assert(!ctx.document.body.classList.contains("pgstage"), "Close removes body.pgstage");
      assert.strictEqual(fsExitCalls, 1, "Unmount exits owned fullscreen ONLY on final Close");
      assert.strictEqual(ctx.document.fullscreenElement, null);
      assert.strictEqual(p56.mgb.on, false, "Unmount turns off non-preexisting MUGEN backdrop");
      assert.strictEqual(p56.cyber.on, false, "Unmount turns off stage-started cyber backdrop");
      assert.strictEqual(getLex(ctx, ["bonusModalCleanup"]).bonusModalCleanup, null, "Close clears live bonusModalCleanup");

      // Handoff error resilience: throwing callback cleanly resets handoff & unmounts
      ctx.triviaOpen({ stage: true });
      let threwHandoff = false;
      try {
        ctx.partyStageHandoff(() => { throw new Error("handoff boom"); });
      } catch (e) {
        threwHandoff = /handoff boom/.test(e.message);
      }
      assert(threwHandoff, "partyStageHandoff rethrows callback error");
      assert.strictEqual(p56.partyStage.handoff, false, "partyStage.handoff reset after throw");
      assert.strictEqual(p56.partyStage.mounted, false, "partyStage unmounted after handoff throw");
      assert.strictEqual(ctx.partyStageOn(), false, "Stage Mode exited after handoff throw");
      els56.get("#cl")?.onclick?.();

      // 2. Wall-on rollback parity, Photos restore, pre-existing Demo Stage restore & pagehide LS restore
      vm.runInContext("wall = true", ctx);
      ctx.localStorage.setItem("ra_bg", "milk");
      ctx.localStorage.removeItem("ra_mgstage");
      ctx.triviaOpen({ stage: true });
      await ctx.partyStagePickBackdrop("mugen", "demo:neon_rooftop");
      assert.strictEqual(p56.mgb.on, true);
      els56.get("#pg_st_close").onclick();
      assert.strictEqual(p56.mgb.on, false, "Backdrop MUGEN rolls back even when wall was already true");
      assert.strictEqual(ctx.localStorage.getItem("ra_bg"), "milk", "ra_bg restored to milk when wall was true");
      assert.strictEqual(ctx.localStorage.getItem("ra_mgstage"), null, "ra_mgstage restored when wall was true");

      // Mid-restore mount test: if Exit Stage -> mugenUse("") is still pending, immediately opening Quick Trivia reuses pre-restore snap
      let resPendingRestore;
      const savedMugenUseTmp = ctx.mugenUse;
      ctx.mugenUse = () => new Promise(res => { resPendingRestore = res; });
      ctx.jeopardyOpen("classic", { stage: true });
      await ctx.partyStagePickBackdrop("mugen", "demo:sunset_pier");
      assert.strictEqual(p56.mgb.on, true);
      els56.get("#pg_st_exit").onclick(); // mgb.on still true while restorePending awaits resPendingRestore
      els56.get("#jp_quick").onclick(); // closes Jeopardy (unmount) & opens Trivia while restore still mid-flight
      assert.strictEqual(p56.partyStage.snap?.rawBg, "milk", "New mount during pending restore preserves pre-stage rawBg");
      assert.strictEqual(p56.partyStage.snap?.wasMgbOn, false, "New mount during pending restore preserves pre-stage wasMgbOn");
      p56.mgb.on = false; p56.mgb.name = ""; p56.mgb.demoId = "";
      resPendingRestore();
      await waitFor56(() => !p56.partyStage.restorePending, "pending restore settles");
      ctx.mugenUse = savedMugenUseTmp;
      els56.get("#cl").onclick();

      // 2b. Pre-existing Photos restore
      p56.ph.on = true;
      ctx.localStorage.setItem("ra_bg", "photo");
      ctx.triviaOpen({ stage: true });
      await ctx.partyStagePickBackdrop("milk");
      assert.strictEqual(p56.ph.on, false, "Switching to MilkDrop temporarily turns off Photos");
      els56.get("#cl").onclick();
      await waitFor56(() => p56.ph.on === true && !p56.partyStage.restorePending, "Photos restore after close");
      assert.strictEqual(p56.ph.on, true, "Unmount restores pre-existing Photos via bgUse('photo')");
      assert.strictEqual(ctx.localStorage.getItem("ra_bg"), "photo", "ra_bg restored to photo");
      p56.ph.on = false;

      // 2c. Pre-existing Demo Stage (wasMgbDemoId) restores via mugenUseDemo, not saved stage name
      await ctx.mugenUseDemo("neon_rooftop");
      ctx.localStorage.setItem("ra_bg", "mugen:neon_rooftop");
      ctx.localStorage.setItem("ra_mgstage", "demo:neon_rooftop");
      let demoRestoreCalls = 0;
      const savedDemoFn = ctx.mugenUseDemo;
      ctx.mugenUseDemo = async id => {
        if (id === "neon_rooftop") demoRestoreCalls++;
        return savedDemoFn(id);
      };
      ctx.triviaOpen({ stage: true });
      await ctx.partyStagePickBackdrop("milk");
      assert.strictEqual(p56.mgb.on, false, "MilkDrop pick temporarily clears demo stage");
      els56.get("#pg_st_close").onclick();
      await waitFor56(() => p56.mgb.on === true && p56.mgb.demoId === "neon_rooftop" && !p56.partyStage.restorePending, "demo stage restore");
      assert(demoRestoreCalls >= 1, "Pre-existing demo stage restores via mugenUseDemo");
      assert.strictEqual(p56.mgb.demoId, "neon_rooftop", "Restored exact prior demoId");
      ctx.mugenUseDemo = savedDemoFn;
      await ctx.mugenUse("");
      vm.runInContext("wall = false", ctx);
      ctx.localStorage.removeItem("ra_bg");
      ctx.localStorage.removeItem("ra_mgstage");

      // 2d. Jeopardy/Trivia pagehide synchronously restores ra_bg & ra_mgstage on tab close/reload
      ctx.localStorage.setItem("ra_bg", "milk");
      ctx.localStorage.removeItem("ra_mgstage");
      ctx.jeopardyOpen("classic", { stage: true });
      await ctx.partyStagePickBackdrop("mugen", "demo:sunset_pier");
      assert.strictEqual(ctx.localStorage.getItem("ra_mgstage"), "sunset_pier");
      const pgHide = winAdded56.find(a => a.ev === "pagehide");
      assert(pgHide, "partyStageMount registers pagehide listener for all party games");
      pgHide.fn({ persisted: false });
      assert.strictEqual(ctx.localStorage.getItem("ra_bg"), "milk", "pagehide synchronously restores ra_bg in Daypardy");
      assert.strictEqual(ctx.localStorage.getItem("ra_mgstage"), null, "pagehide synchronously restores ra_mgstage in Daypardy");
      els56.get("#cl").onclick();

      // 2e. Late-resolving requestFullscreen after Close immediately calls exitFullscreen and does not stick fsOwned
      let resolveLateFs;
      ctx.document.documentElement.requestFullscreen = () => new Promise(res => { resolveLateFs = res; });
      ctx.triviaOpen({ stage: true });
      ctx.partyStageToggleFs();
      els56.get("#pg_st_close").onclick();
      ctx.document.fullscreenElement = ctx.document.documentElement;
      resolveLateFs();
      await waitFor56(() => fsExitCalls >= 2, "late fullscreen exitFullscreen call");
      assert.strictEqual(fsExitCalls, 2, "Late fullscreen resolve after Close immediately calls exitFullscreen");
      assert.strictEqual(p56.partyStage.fsOwned, false, "Late fullscreen resolve keeps fsOwned false");
      assert.strictEqual(ctx.document.fullscreenElement, null);
      ctx.document.documentElement.requestFullscreen = async () => {
        fsReqCalls++;
        ctx.document.fullscreenElement = ctx.document.documentElement;
      };

      // 2f. Pre-existing cyber & glow preservation + stage mutual exclusion (asserting FRESH live state + REAL vpSetStage/setSingStage)
      p56.cyber.on = true; glowMockOn = true;
      setStageCalls = []; setFillCalls = []; idleCalls = [];
      ctx.setStage(true);
      assert(getLex(ctx, ["stage"]).stage > 0, "Real setStage(true) sets stage > 0");
      ctx.triviaOpen({ stage: true });
      assert(setStageCalls.includes(false), "partyStageSet(true) calls setStage(false)");
      assert.strictEqual(getLex(ctx, ["stage"]).stage, 0, "Entering Game Show Stage turns off live visualizer stage");
      await ctx.partyStagePickBackdrop("milk");
      assert.strictEqual(p56.cyber.on, false, "MilkDrop pick temporarily hides pre-existing cyber");
      els56.get("#cl").onclick();
      assert.strictEqual(p56.cyber.on, true, "Unmount restores pre-existing cyber");
      assert.strictEqual(glowMockOn, true, "Unmount preserves pre-existing glow");
      p56.cyber.on = false; glowMockOn = false;

      ctx.setFill(true);
      assert.strictEqual(getLex(ctx, ["fill"]).fill, true);
      ctx.triviaOpen({ stage: true });
      assert(setFillCalls.includes(false), "partyStageSet(true) calls setFill(false)");
      assert.strictEqual(getLex(ctx, ["fill"]).fill, false, "Entering Game Show Stage turns off live fill");
      els56.get("#cl").onclick();

      ctx.idleSet(true);
      assert.strictEqual(getLex(ctx, ["idle"]).idle, true);
      ctx.triviaOpen({ stage: true });
      assert(idleCalls.includes(false), "partyStageSet(true) calls idleSet(false)");
      assert.strictEqual(getLex(ctx, ["idle"]).idle, false, "Entering Game Show Stage turns off live idle");
      els56.get("#cl").onclick();

      // Mutual exclusion calling REAL vpSetStage(true) (with vpSt.open=true so resetBonusCleanup isn't masking) and REAL setSingStage(true)
      ctx.setStage = origSetStage56;
      ctx.setFill = origSetFill56;
      ctx.idleSet = origIdleSet56;
      ctx.triviaOpen({ stage: true });
      assert.strictEqual(ctx.partyStageOn(), true);
      p56.vpSt.open = true;
      origVpSetStage56(true);
      assert.strictEqual(ctx.partyStageOn(), false, "Real vpSetStage(true) exits Game Show Stage");
      assert(!ctx.document.body.classList.contains("pgstage"), "Real vpSetStage(true) clears body.pgstage");
      assert(ctx.document.body.classList.contains("vpstage"), "Real vpSetStage(true) activates vpstage cleanly");
      p56.vpSt.open = false;
      origVpSetStage56(false);

      ctx.partyStageSet(true);
      assert.strictEqual(ctx.partyStageOn(), true);
      p56.sng.demo = { idx: 0 };
      origSetSingStage56(true);
      assert.strictEqual(ctx.partyStageOn(), false, "Real setSingStage(true) exits Game Show Stage");
      assert(!ctx.document.body.classList.contains("pgstage"), "Real setSingStage(true) clears body.pgstage");
      assert(ctx.document.body.classList.contains("sngstage"), "Real setSingStage(true) activates sngstage");
      origSetSingStage56(false);
      p56.sng.demo = null;
      els56.get("#cl").onclick();

      // Restore spy wrappers for any remaining tests
      ctx.setStage = v => { setStageCalls.push(v); origSetStage56(v); };
      ctx.setFill = v => { setFillCalls.push(v); origSetFill56(v); };
      ctx.idleSet = v => { idleCalls.push(v); origIdleSet56(v); };

      // 3. Whose Line Hoedown F guard across auto/hero/real vs Shift+F + non-Hoedown tab plain F + Stage button hint
      ctx.whoselineOpen("hoedown", { stage: true });
      assert.strictEqual(ctx.partyStageOn(), true);
      assert.strictEqual(els56.get("#pg_st_title").textContent, "DAY'S LINE STAGE");
      assert(els56.has("#wl_stage_btn"));
      assert.strictEqual(els56.get("#wl_stage_btn").textContent, "Exit Stage [Shift+F]");
      for (const pm of ["auto", "hero", "real"]) {
        assert(els56.has(`[data-pm="${pm}"]`), `Piano mode ${pm} button mounted`);
        els56.get(`[data-pm="${pm}"]`).onclick();
        fireDocKey56("f");
        assert.strictEqual(ctx.partyStageOn(), true, `Plain F must NOT toggle Stage Mode in Whose Line ${pm} mode`);
        fireDocKey56("F", { shiftKey: true });
        assert.strictEqual(ctx.partyStageOn(), false, `Shift+F exits Stage Mode in Whose Line ${pm} mode`);
        assert.strictEqual(els56.get("#wl_stage_btn").textContent, "Stage Mode [Shift+F]");
        fireDocKey56("F", { shiftKey: true });
        assert.strictEqual(ctx.partyStageOn(), true, `Shift+F re-enters Stage Mode in Whose Line ${pm} mode`);
      }
      const hatTabBtn = els56.get('[data-wltab="hat"]');
      assert(hatTabBtn && typeof hatTabBtn.onclick === "function", "Hat tab button mounted");
      hatTabBtn.onclick();
      assert.strictEqual(els56.get("#wl_stage_btn").textContent, "Exit Stage [F]");
      fireDocKey56("f");
      assert.strictEqual(ctx.partyStageOn(), false, "Plain F toggles Stage Mode on non-Hoedown tab");
      fireDocKey56("f");
      assert.strictEqual(ctx.partyStageOn(), true, "Plain F re-enters Stage Mode on non-Hoedown tab");

      // 3b. Global shortcuts + positive control (boot listeners > 0, ArrowUp still works, ? runs after close)
      const bootKeyListeners = (ctx.__bootDocListeners || []).filter(a => a.ev === "keydown");
      assert(bootKeyListeners.length > 0, "Boot keydown listeners present for global shortcut guard test");
      const bodyBeforeShortcuts = els56.get("#setupBody").innerHTML;
      for (const sc of [["j", {}], [",", {}], ["?", {}], ["T", { shiftKey: true }]]) {
        fireDocKey56(sc[0], { ...sc[1], includeBoot: true });
        assert.strictEqual(els56.get("#setupBody").innerHTML, bodyBeforeShortcuts, `Global shortcut ${sc[0]} must not overwrite active party modal`);
      }
      const volBefore = p56.S.volume;
      fireDocKey56("ArrowUp", { includeBoot: true });
      assert.strictEqual(p56.S.volume, Math.min(100, volBefore + 5), "ArrowUp volume remains allowed in Game Show Stage");

      // 3c. resetBonusCleanup / cheatOpen / showKeys unmount partyStage and clear body.pgstage cleanly
      ctx.cheatOpen();
      assert.strictEqual(ctx.partyStageOn(), false, "cheatOpen() unmounts partyStage");
      assert.strictEqual(p56.partyStage.mounted, false, "cheatOpen() resets partyStage.mounted");
      assert(!ctx.document.body.classList.contains("pgstage"), "cheatOpen() clears body.pgstage");
      assert.strictEqual(docAdded56.length, 0, "cheatOpen() cleans up party document listeners");
      els56.get("#cl").onclick();
      // Positive control for 3b: pressing '?' when party modal is CLOSED runs showKeys!
      els56.get("#setupBody").innerHTML = "";
      fireDocKey56("?", { includeBoot: true });
      assert(els56.get("#setupBody").innerHTML.includes("Game Show Stage Mode"), "Positive control: '?' opens shortcuts when party modal closed");
      els56.get("#cl").onclick();

      // Re-test showKeys() directly over an active Stage Mode session + resetBonusCleanup(null) with null cleanup
      ctx.triviaOpen({ stage: true });
      assert.strictEqual(p56.partyStage.mounted, true);
      ctx.showKeys();
      assert.strictEqual(p56.partyStage.mounted, false, "showKeys() unmounts partyStage via resetBonusCleanup");
      assert(!ctx.document.body.classList.contains("pgstage"), "showKeys() clears body.pgstage");
      els56.get("#cl").onclick();
      ctx.partyStageMount({ game: "trivia", wrapId: "tr_wrap" });
      vm.runInContext("bonusModalCleanup = null;", ctx);
      ctx.resetBonusCleanup(null);
      assert.strictEqual(p56.partyStage.mounted, false, "resetBonusCleanup(null) unmounts partyStage even if bonusModalCleanup was null");

      // 3d. #vizhole fullscreen + body.pgstage calls exitFullscreen and syncs bar instead of hiding #setup outside fs subtree
      const vizholeEl = els56.get("#vizhole");
      const setupEl = els56.get("#setup");
      vizholeEl.append(setupEl);
      ctx.document.fullscreenElement = vizholeEl;
      ctx.triviaOpen();
      ctx.partyStageSet(true);
      assert.strictEqual(ctx.document.fullscreenElement, null, "Stage entry from #vizhole fullscreen exits fullscreen");
      assert.strictEqual(setupEl.parentElement, ctx.document.body, "Stage entry reparents #setup back to document.body");
      // Also test fullscreenchange firing directly with #vizhole fullscreen while pgstage is set
      ctx.document.fullscreenElement = vizholeEl;
      for (const l of (ctx.__bootDocListeners || []).filter(a => a.ev === "fullscreenchange")) l.fn();
      assert.strictEqual(ctx.document.fullscreenElement, null, "fullscreenchange exits #vizhole fullscreen if pgstage is active");
      els56.get("#cl").onclick();

      // 3e. phreak() normalizer table & EGG_WORD_ALIASES completeness check
      let openedGame56 = "";
      ctx.jeopardyOpen = mode => { openedGame56 = "jeop:" + (mode || "classic"); };
      ctx.whoselineOpen = tab => { openedGame56 = "wl:" + (tab || "hoedown"); };
      ctx.songlessOpen = () => { openedGame56 = "songless"; };
      ctx.triviaOpen = () => { openedGame56 = "trivia"; };
      for (const [q, expectGame] of [
        ["Daypardy!", "jeop:classic"],
        ["Daypardy! Board", "jeop:classic"],
        ["It's Day's Line Anyway!", "wl:hoedown"],
        ["It\u2019s Day\u2019s Line Anyway!", "wl:hoedown"],
        ["Day's Line Hoedown", "wl:hoedown"],
        ["Dayless Buzz-In", "songless"],
        ["DayTrivia Showdown", "trivia"],
      ]) {
        openedGame56 = "";
        assert.strictEqual(ctx.phreak(q), true, `phreak(${JSON.stringify(q)}) matches`);
        assert.strictEqual(openedGame56, expectGame, `phreak(${JSON.stringify(q)}) opens ${expectGame}`);
      }
      for (const nonEgg of ["9.09", "3.03", "C.A.", "Party!"]) {
        openedGame56 = "";
        assert.strictEqual(ctx.phreak(nonEgg), false, `phreak(${JSON.stringify(nonEgg)}) must NOT false-match egg`);
        assert.strictEqual(openedGame56, "", `phreak(${JSON.stringify(nonEgg)}) must not open game`);
      }
      for (const k of ["daylessbuzzin", "daytriviashowdown", "daypardypartyboard", "daypardyboard", "cinemadaypardy", "dayslinehoedown", "itsdayslineanyway"]) {
        assert(Object.hasOwn(p56.EGG_WORDS, k), `EGG_WORDS missing ${k}`);
        assert(p56.EGG_WORD_ALIASES.has(k), `EGG_WORD_ALIASES missing ${k}`);
      }
      ctx.jeopardyOpen = origJeopardyOpen56;
      ctx.triviaOpen = origTriviaOpen56;
      ctx.songlessOpen = origSonglessOpen56;
      ctx.whoselineOpen = origWhoselineOpen56;

      // 4. Async race-safe backdrop pick (including snapBefore !== partyStage.snap across close -> reopen) + Songless Pass 55 R3 [P2]
      let resolveDeferredMugen;
      ctx.mugenUseDemo = () => new Promise(res => { resolveDeferredMugen = res; });
      ctx.localStorage.setItem("ra_bg", "milk");
      ctx.localStorage.removeItem("ra_mgstage");

      p56.S.track = { uri: "spotify:track:1111111111111111111111", name: "Prior Track", artists: "Artist", album: "Alb", art: "", artBig: "" };
      p56.S.playing = true;
      p56.S.ctx = "spotify:playlist:37i9dQZF1DXcBWIGoYBM5M";
      p56.S.pos = 18000;
      p56.S.dur = 210000;
      p56.S.deviceId = "dev-p56";
      vm.runInContext('tok = "tok-p56"', ctx);
      const restoredCalls = [];
      p56.ctl.playCtx = (body, mode, keep) => { restoredCalls.push({ body, mode, keep }); return true; };
      ctx.api = async p => {
        if (String(p).includes("/me/player/currently-playing")) return null;
        if (String(p).includes("/me/tracks")) {
          return { items: [{ track: { uri: "spotify:track:2222222222222222222222", id: "2222222222222222222222", name: "Guess Me", artists: [{ name: "Singer" }], album: { name: "Rec", images: [] }, duration_ms: 190000 } }] };
        }
        return {};
      };

      ctx.songlessOpen("playlist", { stage: true });
      await waitFor56(() => els56.get("#sl_msg")?.textContent?.includes("Mystery track ready"), "Songless playlist track loaded");
      assert.strictEqual(ctx.partyStageOn(), true, "Songless Stage Mode open");
      assert.strictEqual(els56.get("#pg_st_title").textContent, "DAYLESS STAGE");

      // Verify SONGLESS_HOTKEY_BLOCK blocks global player hotkeys ('j', 'l') when not editing
      const hkBlocked = fireDocKey56("j");
      assert.strictEqual(hkBlocked.prevented, true, "Songless blocks player hotkey 'j'");
      assert.strictEqual(hkBlocked.stopped, true, "Songless stops propagation for player hotkey 'j'");
      const hkInput = fireDocKey56("j", { target: { tagName: "INPUT" } });
      assert.strictEqual(hkInput.prevented, false, "Songless allows typing 'j' in input");

      // Start slow async backdrop pick, close via pagehide, then immediately open Trivia BEFORE slow pick resolves!
      const slowPick = ctx.partyStagePickBackdrop("mugen", "demo:sunset_pier");
      const pageHideEntry = winAdded56.find(a => a.ev === "pagehide");
      assert(pageHideEntry, "Songless registers pagehide cleanup");
      pageHideEntry.fn({ persisted: true });
      assert.strictEqual(ctx.partyStageOn(), false, "pagehide unmounts Stage Mode");
      assert.strictEqual(p56.S.playing, false, "pagehide leaves paused playback paused without remote PUT");
      assert.strictEqual(restoredCalls.length, 0, "pagehide skips remote ctl.playCtx during unload");
      // Open a brand new Trivia session so partyStage.mounted is TRUE again while slowPick from old session resolves!
      ctx.triviaOpen();
      assert.strictEqual(p56.partyStage.mounted, true);
      p56.mgb.on = true; p56.mgb.name = "sunset_pier";
      ctx.localStorage.setItem("ra_bg", "mugen:sunset_pier");
      ctx.localStorage.setItem("ra_mgstage", "sunset_pier");
      resolveDeferredMugen();
      await slowPick;
      assert.strictEqual(p56.mgb.on, false, "Late-resolving MUGEN across close -> new game open still rolls back");
      assert.strictEqual(ctx.localStorage.getItem("ra_bg"), "milk", "Raw ra_bg restored across new game open");
      assert.strictEqual(ctx.localStorage.getItem("ra_mgstage"), null, "Raw ra_mgstage restored across new game open");
      els56.get("#cl").onclick();

      // Songless Hear Full Song (swappedSpotify=true) -> Next Song -> Close keeps paused state paused and clears stale track
      p56.S.playing = false;
      p56.S.track = { uri: "spotify:track:1111111111111111111111", name: "Prior Track", artists: "Artist", album: "Alb" };
      ctx.songlessOpen("playlist");
      await waitFor56(() => els56.get("#sl_msg")?.textContent?.includes("Mystery track ready"), "Songless for Hear Full Song");
      els56.get("#sl_giveup").onclick();
      await els56.get("#sl_full").onclick();
      els56.get("#sl_next").onclick();
      await waitFor56(() => els56.get("#sl_msg")?.textContent?.includes("Mystery track ready"), "Songless next round ready");
      restoredCalls.length = 0;
      p56.S.playing = true;
      els56.get("#cl").onclick();
      assert(!restoredCalls.some(c => c.body?.offset?.uri === "spotify:track:1111111111111111111111"), "After Hear Full Song + Next, Closing does not revert into paused prior track");

      // Normal close restores playlist context_uri + offset, and artist fallback restores uris array
      restoredCalls.length = 0;
      p56.S.playing = true;
      p56.S.ctx = "spotify:playlist:37i9dQZF1DXcBWIGoYBM5M";
      p56.S.track = { uri: "spotify:track:1111111111111111111111", name: "Prior Track", artists: "Artist", album: "Alb", art: "", artBig: "" };
      ctx.songlessOpen("playlist");
      await waitFor56(() => els56.get("#sl_msg")?.textContent?.includes("Mystery track ready"), "Playlist Songless ready");
      els56.get("#cl").onclick();
      assert(restoredCalls.some(c => c.body?.context_uri === "spotify:playlist:37i9dQZF1DXcBWIGoYBM5M" && c.body?.offset?.uri === "spotify:track:1111111111111111111111"), "Playlist context_uri + offset restored");

      restoredCalls.length = 0;
      p56.S.playing = true;
      p56.S.ctx = "spotify:artist:123456";
      ctx.songlessOpen("playlist");
      await waitFor56(() => els56.get("#sl_msg")?.textContent?.includes("Mystery track ready"), "Artist fallback Songless ready");
      els56.get("#cl").onclick();
      assert(restoredCalls.some(c => Array.isArray(c.body?.uris) && c.body.uris[0] === "spotify:track:1111111111111111111111"), "Artist context falls back to uris array");

      // Verify zero leaked document/window listeners from Pass 56
      assert.strictEqual(docAdded56.length, 0, "Zero leaked document listeners after closing Stage Mode");
      assert.strictEqual(winAdded56.length, 0, "Zero leaked window listeners after closing Songless");
    } finally {
      try { ctx.partyStageUnmount(); } catch {}
      try { if (p56.vpSt?.stage) origVpSetStage56(false); } catch {}
      try { if (p56.sng?.stage) origSetSingStage56(false); } catch {}
      p56.vpSt.open = false;
      if (p56.sng) p56.sng.demo = null;
      p56.mgb.on = false; p56.mgb.name = ""; p56.mgb.demoId = ""; p56.ph.on = false; p56.cyber.on = false;
      ctx.document.body.classList.remove("pgstage");
      for (const g of ["jeopardy", "trivia", "songless", "whoseline"]) ctx.document.body.classList.remove("pgstage-" + g);
      vm.runInContext("wall = false; streamer = false; stage = 0; fill = false; idle = false; tok = null; bonusModalCleanup = null; viz = null; presetNames = []; presets = {}; pIdx = 0;", ctx);
      p56.S.track = null;
      p56.S.playing = false;
      p56.S.ctx = null;
      p56.S.pos = 0;
      p56.S.dur = 0;
      p56.S.deviceId = null;
      p56.LS.del("ra_pg_scrim");
      p56.ctl.playCtx = origPlayCtx56;
      ctx.api = origApi56;
      ctx.jeopardyOpen = origJeopardyOpen56;
      ctx.triviaOpen = origTriviaOpen56;
      ctx.songlessOpen = origSonglessOpen56;
      ctx.whoselineOpen = origWhoselineOpen56;
      ctx.openJump = origOpenJump56;
      ctx.openSettings = origOpenSettings56;
      ctx.showKeys = origShowKeys56;
      ctx.enterTV = origEnterTV56;
      ctx.document.querySelector = origQS56;
      ctx.document.querySelectorAll = origQSA56;
      ctx.document.createElement = origCE56;
      ctx.$ = origDollar56;
      ctx.document.addEventListener = origDocAdd56;
      ctx.document.removeEventListener = origDocRem56;
      ctx.addEventListener = origWinAdd56;
      ctx.removeEventListener = origWinRem56;
      ctx.bgUse = origBgUse56;
      ctx.mugenUseDemo = origMugenUseDemo56;
      ctx.mugenUse = origMugenUse56;
      ctx.cyberOn = origCyberOn56;
      ctx.cyberOff = origCyberOff56;
      ctx.cyberTrigger = origCyberTrig56;
      ctx.glowSet = origGlowSet56;
      ctx.glowSt = origGlowSt56;
      ctx.glowBurst = origGlowBurst56;
      ctx.initViz = origInitViz56;
      ctx.sizeViz = origSizeViz56;
      ctx.showMenu = origShowMenu56;
      ctx.flash = origFlash56;
      ctx.setStage = origSetStage56;
      ctx.setFill = origSetFill56;
      ctx.idleSet = origIdleSet56;
      ctx.vpSetStage = origVpSetStage56;
      ctx.setSingStage = origSetSingStage56;
      ctx.document.fullscreenElement = origFsEl56;
      ctx.document.documentElement.requestFullscreen = origReqFs56;
      ctx.document.exitFullscreen = origExitFs56;
      ctx.document.documentElement.style = origDocElStyle56;
      ctx.document.body.append = origBodyAppend56;
      ctx.localStorage.removeItem("ra_bg");
      ctx.localStorage.removeItem("ra_mgstage");
    }
  }

  // Pass 57: Deluxe TV Mode (mouse-move HUD wake fix, layouts, lyrics overlay, backdrop switching, Wake Lock)
  {
    const p57 = getLex(ctx, ["S", "LS", "tv", "mgb", "ph", "cyber", "bars", "an"]);
    const origNavWake = ctx.navigator.wakeLock;
    const origBgUse57 = ctx.bgUse;
    const origMugenDemo57 = ctx.mugenUseDemo;
    const origMugenUse57 = ctx.mugenUse;
    const origCyberOn57 = ctx.cyberOn;
    const origCyberOff57 = ctx.cyberOff;
    const origCyberTrig57 = ctx.cyberTrigger;
    const origToggleLike57 = ctx.toggleLike;
    const origInitViz57 = ctx.initViz;
    const origSizeViz57 = ctx.sizeViz;
    const origSetWall57 = ctx.setWall;
    const origDayampMods57 = ctx.window.DAYAMP_MODULES;
    const origFlash57 = ctx.flash;
    const origPhN57 = p57.ph.n;
    const origGlowSet57 = ctx.glowSet;
    const origGlowSt57 = ctx.glowSt;
    const origGlowBurst57 = ctx.glowBurst;
    const origPerfNow57 = ctx.performance.now;
    const origReqFs57 = ctx.document.documentElement.requestFullscreen;
    const origExitFs57 = ctx.document.exitFullscreen;
    const origDocElContains57 = ctx.document.documentElement.contains;
    const origFsEl57 = ctx.document.fullscreenElement;

    const origLyrKids57 = ctx.$("#lyrlist").children;
    const karaEl57 = ctx.$("#kara");
    const origKaraStyle57 = karaEl57.style;
    const origKaraFirst57 = karaEl57.firstChild;
    const origKaraLast57 = karaEl57.lastChild;
    let fakeNow57 = 10000;
    let wakeReqCount = 0, wakeReleaseCount = 0, likeCalls = 0, fsExitCalls57 = 0;
    let deferredMugenRes = null;

    try {
      karaEl57.style = { display: "", setProperty: () => {}, removeProperty: () => {}, getPropertyValue: () => "" };
      karaEl57.firstChild = { textContent: "stale" };
      karaEl57.lastChild = { textContent: "stale2" };
      ctx.performance.now = () => fakeNow57;
      ctx.navigator.wakeLock = {
        request: async () => {
          wakeReqCount++;
          const sentinel = {
            released: false,
            addEventListener: () => {},
            release: async () => { sentinel.released = true; wakeReleaseCount++; }
          };
          return sentinel;
        }
      };
      ctx.initViz = async () => {};
      ctx.sizeViz = () => {};
      ctx.toggleLike = () => { likeCalls++; };
      ctx.cyberOn = () => { p57.cyber.on = true; };
      ctx.cyberOff = () => { p57.cyber.on = false; };
      ctx.cyberTrigger = k => { p57.cyber._last = k; };
      ctx.mugenUseDemo = id => new Promise(res => {
        deferredMugenRes = () => { p57.mgb.on = true; p57.mgb.demoId = id; p57.mgb.name = id; res(); };
      });
      ctx.mugenUse = async name => { p57.mgb.on = !!name; p57.mgb.name = name || ""; if (!name) p57.mgb.demoId = ""; };
      ctx.bgUse = async (kind, id) => {
        if (kind === "milk") { p57.mgb.on = false; p57.mgb.demoId = ""; p57.mgb.name = ""; p57.ph.on = false; }
        else if (kind === "mugen" && String(id).startsWith("demo:")) await ctx.mugenUseDemo(String(id).slice(5));
        else if (kind === "mugen") await ctx.mugenUse(id);
        else if (kind === "photo") { p57.mgb.on = false; p57.ph.on = true; }
      };
      ctx.document.fullscreenElement = null;
      ctx.document.documentElement.requestFullscreen = async () => { ctx.document.fullscreenElement = ctx.document.documentElement; };
      ctx.document.exitFullscreen = async () => { fsExitCalls57++; ctx.document.fullscreenElement = null; };

      // 1. Loadout key validation for ra_tv_layout and ra_tv_lyr
      assert.strictEqual(ctx.loClean({ ra_tv_layout: "mtv", ra_tv_lyr: false }).kept, 2);
      assert.strictEqual(ctx.loClean({ ra_tv_layout: "invalid", ra_tv_lyr: "yes" }).kept, 0);

      // 2. Enter TV Mode with track + synced lyrics + Next track
      p57.S.track = { uri: "spotify:track:tv57test", id: "tv57test", name: "Broadcast Dream", artists: "Signal Crew", album: "Night Dial", artBig: "https://i.scdn.co/tv57.jpg" };
      p57.S.playing = true;
      p57.S.dur = 120000;
      p57.S.pos = 25000;
      p57.S.ts = fakeNow57;
      ctx.$("#lyrlist").children = [];
      vm.runInContext(`
        stayAwake = false;
        kara = true;
        rows = [{ uri: "spotify:track:tv57test", label: "Broadcast Dream" }, { uri: "spotify:track:tv57next", label: "Next Signal" }];
        lyrFor = "spotify:track:tv57test";
        lyr = { synced: true, lines: [{ t: 5000, text: "Line one" }, { t: 20000, text: "Line two active" }, { t: 40000, text: "Line three next" }] };
        lyrIdx = -1;
        tickLyrics(25000);
      `, ctx);

      ctx.enterTV();
      await new Promise(r => setImmediate(r));
      const stEnter = getLex(ctx, ["idle", "tvLayout", "tvLyrOn", "wakeSent"]);
      assert.strictEqual(stEnter.idle, true);
      assert(stEnter.wakeSent !== null, "Wake Lock sentinel held while in TV Mode");
      assert.strictEqual(stEnter.tvLayout, "cinema");
      assert.strictEqual(ctx.document.body.classList.contains("idle"), true);
      assert.strictEqual(ctx.document.body.classList.contains("tv-hud-show"), true);
      assert.strictEqual(ctx.$("#idle").dataset.layout, "cinema");
      assert.strictEqual(ctx.$("#idttl").textContent, "Broadcast Dream");
      assert.strictEqual(ctx.$("#idsub").textContent, "Signal Crew");
      assert.strictEqual(ctx.$("#idalbum").textContent, "Night Dial");
      assert.strictEqual(ctx.$("#idsrc").textContent, "SPOTIFY");
      assert(ctx.$("#idnext").textContent.includes("Next Signal"), "Up Next pill set");
      assert.strictEqual(ctx.$("#idlyr").hidden, false);
      assert.strictEqual(ctx.$("#idl_prev").textContent, "Line one");
      assert.strictEqual(ctx.$("#idl_cur").textContent, "Line two active");
      assert.strictEqual(ctx.$("#idl_next").textContent, "Line three next");
      assert.strictEqual(ctx.$("#kara").style.display, "none", "#kara suppressed in TV Mode");
      assert.strictEqual(karaEl57.firstChild.textContent, "", "#kara cleared in TV Mode");
      assert.strictEqual(wakeReqCount, 1, "Wake Lock requested while in TV Mode");

      // 3. Mouse-move & wheel bug fix: MUST NOT exit TV Mode, MUST wake HUD (0px synthetic pointermove ignored)
      fakeNow57 += 2000;
      ctx.tvHudHide();
      assert.strictEqual(ctx.document.body.classList.contains("tv-hud-show"), false);
      const pmListeners = ctx.__bootWinListeners.filter(l => l.ev === "pointermove");
      const whListeners = ctx.__bootWinListeners.filter(l => l.ev === "wheel");
      const pdListeners = ctx.__bootWinListeners.filter(l => l.ev === "pointerdown");
      const tsListeners = ctx.__bootWinListeners.filter(l => l.ev === "touchstart");
      assert(pmListeners.length >= 1 && whListeners.length >= 1, "TV idleWake listeners registered");
      pmListeners.forEach(l => l.fn({ type: "pointermove", movementX: 0, movementY: 0, clientX: 500, clientY: 320 }));
      assert.strictEqual(ctx.document.body.classList.contains("tv-hud-show"), false, "0px synthetic pointermove does not wake HUD");
      pmListeners.forEach(l => l.fn({ type: "pointermove", movementX: 30, movementY: 12, clientX: 540, clientY: 340 }));
      assert.strictEqual(getLex(ctx, ["idle"]).idle, true, "pointermove keeps TV Mode active");
      assert.strictEqual(ctx.document.body.classList.contains("tv-hud-show"), true, "pointermove wakes HUD");
      ctx.tvHudHide();
      whListeners.forEach(l => l.fn({ type: "wheel", deltaY: 120 }));
      assert.strictEqual(getLex(ctx, ["idle"]).idle, true, "wheel keeps TV Mode active");
      assert.strictEqual(ctx.document.body.classList.contains("tv-hud-show"), true, "wheel wakes HUD");
      ctx.tvHudHide();
      pdListeners.forEach(l => l.fn({ type: "pointerdown" }));
      assert.strictEqual(getLex(ctx, ["idle"]).idle, true);
      assert.strictEqual(ctx.document.body.classList.contains("tv-hud-show"), true);
      ctx.tvHudHide();
      tsListeners.forEach(l => l.fn({ type: "touchstart" }));
      assert.strictEqual(getLex(ctx, ["idle"]).idle, true);
      assert.strictEqual(ctx.document.body.classList.contains("tv-hud-show"), true);

      // 4. Layout preset cycling via HUD button
      ctx.$("#tv_lay").onclick({ stopPropagation: () => {} });
      assert.strictEqual(getLex(ctx, ["tvLayout"]).tvLayout, "mtv");
      assert.strictEqual(ctx.$("#idle").dataset.layout, "mtv");
      ctx.$("#tv_lay").onclick({ stopPropagation: () => {} });
      assert.strictEqual(getLex(ctx, ["tvLayout"]).tvLayout, "minimal");
      ctx.$("#tv_lay").onclick({ stopPropagation: () => {} });
      assert.strictEqual(getLex(ctx, ["tvLayout"]).tvLayout, "cinema");

      // 5. L key toggles TV lyrics without triggering toggleLike(), plus plain lyrics & instrumental hide
      const winKeyCaps = ctx.__bootWinListeners.filter(l => l.ev === "keydown" && l.cap);
      let lPrev = false, lStop = false;
      const fireTvWinKey = (key, extra = {}) => {
        lPrev = false; lStop = false;
        const ev = {
          key, shiftKey: !!extra.shiftKey, ctrlKey: false, metaKey: false, altKey: false,
          target: { tagName: "BODY" },
          preventDefault: () => { lPrev = true; },
          stopImmediatePropagation: () => { lStop = true; }
        };
        for (const l of winKeyCaps) { l.fn(ev); if (lStop) break; }
        return { lPrev, lStop };
      };
      const lRes = fireTvWinKey("l");
      assert.strictEqual(lRes.lStop, true);
      assert.strictEqual(getLex(ctx, ["tvLyrOn"]).tvLyrOn, false);
      assert.strictEqual(ctx.$("#idlyr").hidden, true);
      assert.strictEqual(likeCalls, 0, "L in TV Mode must not call toggleLike");
      fireTvWinKey("l");
      assert.strictEqual(getLex(ctx, ["tvLyrOn"]).tvLyrOn, true);
      assert.strictEqual(ctx.$("#idlyr").hidden, false);

      // Plain lyrics honest excerpt + instrumental hide
      vm.runInContext(`lyr = { synced: false, lines: [{ text: "Plain A" }, { text: "Plain B" }, { text: "Plain C" }, { text: "Plain D" }] }; S.pos = 60000;`, ctx);
      ctx.tvPaintLyrics();
      assert.strictEqual(ctx.$("#idlyr").hidden, false);
      assert.strictEqual(ctx.$("#idlyr").dataset.mode, "plain");
      assert.strictEqual(ctx.$("#idl_prev").textContent, "UNSYNCED LYRICS");
      assert.strictEqual(ctx.$("#idl_cur").textContent, "Plain A");
      assert.strictEqual(ctx.$("#idl_next").textContent, "Plain B");
      vm.runInContext(`lyr = { instrumental: true };`, ctx);
      ctx.tvPaintLyrics();
      assert.strictEqual(ctx.$("#idlyr").hidden, true);

      // 6. Backdrop switching & stale async rollback + Gibson Esc exit + Wake Lock release
      ctx.tvPickBackdrop("cyber", "overdrive");
      assert.strictEqual(p57.cyber.on, true);
      assert.strictEqual(ctx.$("#tv_bg").textContent, "BG: Gibson 3D");
      fireTvWinKey("Escape");
      assert.strictEqual(getLex(ctx, ["idle"]).idle, false, "Esc exits TV Mode even on Gibson 3D");
      assert.strictEqual(p57.cyber.on, false, "Exiting TV Mode turns off TV-started Gibson 3D");
      await new Promise(r => setImmediate(r));
      assert.strictEqual(wakeReleaseCount, 1, "Wake Lock released on exit when stayAwake is false");
      assert.strictEqual(getLex(ctx, ["wakeSent"]).wakeSent, null, "wakeSent cleared after exit release");

      // Shift+T toggle + stale mid-flight MUGEN load rollback
      ctx.enterTV();
      const slowDemo = ctx.tvPickBackdrop("mugen", "demo:neon_rooftop");
      assert(deferredMugenRes, "deferred mugen loader captured");
      fireTvWinKey("T", { shiftKey: true });
      assert.strictEqual(getLex(ctx, ["idle"]).idle, false, "Shift+T toggles TV Mode off");
      deferredMugenRes();
      await slowDemo;
      assert.strictEqual(p57.mgb.on, false, "Stale async MUGEN backdrop load rolled back after TV exit");

      // #tv_exit click + Wake Lock race check (exit before wl.request resolves)
      let resDeferredWake = null;
      let deferredSentinelReleased = false;
      ctx.navigator.wakeLock = {
        request: () => new Promise(r => {
          resDeferredWake = () => r({
            released: false,
            addEventListener: () => {},
            release: async () => { deferredSentinelReleased = true; }
          });
        })
      };
      ctx.enterTV();
      assert.strictEqual(ctx.$("#tvhud").inert, false, "#tvhud inert=false when awake");
      ctx.tvHudHide();
      assert.strictEqual(ctx.$("#tvhud").inert, true, "#tvhud inert=true when hidden");
      ctx.$("#tv_exit").onclick({ stopPropagation: () => {} });
      assert.strictEqual(getLex(ctx, ["idle"]).idle, false, "#tv_exit button exits TV Mode");
      resDeferredWake();
      await new Promise(r => setImmediate(r));
      assert.strictEqual(deferredSentinelReleased, true, "Late-resolving Wake Lock released immediately after TV exit");
      assert.strictEqual(getLex(ctx, ["wakeSent"]).wakeSent, null);

      // Mutual exclusion: enterTV exits stage & fill
      ctx.setStage(true);
      assert(getLex(ctx, ["stage"]).stage > 0);
      ctx.enterTV();
      assert.strictEqual(getLex(ctx, ["stage"]).stage, 0, "enterTV turns off stage");
      ctx.setFill(true);
      assert.strictEqual(getLex(ctx, ["idle"]).idle, false, "setFill(true) turns off TV Mode");
      ctx.enterTV();
      assert.strictEqual(getLex(ctx, ["fill"]).fill, false, "enterTV turns off fill");
      ctx.idleSet(false);

      // Default user (kara=false, vis.lyr=false): tvFrame advances synced lyrics automatically
      vm.runInContext(`
        kara = false; vis.lyr = false; lyrIdx = -1;
        lyrFor = "spotify:track:tv57test";
        lyr = { synced: true, lines: [{ t: 5000, text: "Line one" }, { t: 20000, text: "Line two active" }, { t: 40000, text: "Line three next" }] };
        S.pos = 22000; S.ts = ${fakeNow57};
      `, ctx);
      ctx.enterTV();
      assert.strictEqual(ctx.$("#idl_cur").textContent, "Line two active", "enterTV syncs lyrics even with kara=false, vis.lyr=false");
      fakeNow57 += 500;
      p57.S.pos = 42000;
      vm.runInContext(`S.ts = ${fakeNow57};`, ctx);
      ctx.tvFrame(fakeNow57);
      assert.strictEqual(ctx.$("#idl_cur").textContent, "Line three next", "tvFrame advances synced lyrics automatically");
      ctx.idleSet(false);

      // Pre-existing Gibson + Glow (even manual:true) snapshot restore + Photo teardown + MUGEN A->B & re-entry races
      let mockGlow = false;
      ctx.glowSt = () => ({ on: mockGlow, manual: true, fromSong: false });
      ctx.glowSet = v => { mockGlow = !!v; };
      ctx.glowBurst = () => {};
      p57.cyber.on = true;
      ctx.enterTV();
      await ctx.tvPickBackdrop("milk");
      assert.strictEqual(p57.cyber.on, false, "MilkDrop pick temporarily hides Gibson");
      await ctx.tvPickBackdrop("glow");
      assert.strictEqual(mockGlow, true);
      ctx.idleSet(false);
      assert.strictEqual(p57.cyber.on, true, "Exiting TV Mode restores pre-existing Gibson");
      assert.strictEqual(mockGlow, false, "Exiting TV Mode rolls back TV-enabled Glow even with manual:true");
      p57.cyber.on = false;

      // Photo pick in TV Mode calls bgUse("milk") teardown on exit and restores ra_bg
      let bgUseLog = [];
      const savedBgUseForLog = ctx.bgUse;
      ctx.bgUse = async (kind, id) => {
        bgUseLog.push([kind, id]);
        if (kind === "photo") { ctx.localStorage.setItem("ra_bg", "photo"); p57.ph.on = true; }
        else if (kind === "milk") { ctx.localStorage.setItem("ra_bg", "milk"); p57.ph.on = false; }
        else await savedBgUseForLog(kind, id);
      };
      ctx.localStorage.setItem("ra_bg", "milk");
      ctx.enterTV();
      await ctx.tvPickBackdrop("photo");
      assert.strictEqual(p57.ph.on, true);
      ctx.idleSet(false);
      await new Promise(r => setImmediate(r));
      assert.strictEqual(p57.ph.on, false, "Photo pick torn down cleanly on TV exit");
      assert.strictEqual(ctx.localStorage.getItem("ra_bg"), "milk", "ra_bg restored after TV photo exit");
      assert(bgUseLog.some(e => e[0] === "milk"), "Photo teardown routes through bgUse('milk')");
      ctx.bgUse = savedBgUseForLog;

      // Pre-existing MUGEN stage A -> pick B -> Esc before B resolves -> slow B rolls back to stage A
      let resolveStageB = null;
      ctx.bgUse = async (kind, id) => {
        if (kind === "mugen" && id === "stageB") {
          return new Promise(res => {
            resolveStageB = () => {
              p57.mgb.on = true; p57.mgb.demoId = ""; p57.mgb.name = "stageB";
              ctx.localStorage.setItem("ra_bg", "mugen"); ctx.localStorage.setItem("ra_mgstage", "stageB");
              res();
            };
          });
        }
        if (kind === "mugen") {
          p57.mgb.on = !!id; p57.mgb.demoId = ""; p57.mgb.name = id || "";
          ctx.localStorage.setItem("ra_bg", "mugen"); ctx.localStorage.setItem("ra_mgstage", id || "");
        }
      };
      p57.mgb.on = true; p57.mgb.demoId = ""; p57.mgb.name = "stageA";
      ctx.localStorage.setItem("ra_bg", "mugen"); ctx.localStorage.setItem("ra_mgstage", "stageA");
      ctx.enterTV();
      const slowB = ctx.tvPickBackdrop("mugen", "stageB");
      assert(resolveStageB, "deferred stageB loader captured");
      fireTvWinKey("Escape");
      resolveStageB();
      await slowB;
      await new Promise(r => setImmediate(r));
      assert.strictEqual(p57.mgb.name, "stageA", "Late stageB after TV exit rolls back to pre-existing stageA");
      assert.strictEqual(ctx.localStorage.getItem("ra_mgstage"), "stageA");
      p57.mgb.on = false; p57.mgb.name = "";
      ctx.localStorage.removeItem("ra_bg"); ctx.localStorage.removeItem("ra_mgstage");
      ctx.bgUse = savedBgUseForLog;

      // Re-entry race: pick demo -> Shift+T off -> Shift+T back ON before resolve -> rolled back cleanly in new session
      deferredMugenRes = null;
      ctx.enterTV();
      const slowReenter = ctx.tvPickBackdrop("mugen", "demo:neon_rooftop");
      assert(deferredMugenRes);
      fireTvWinKey("T", { shiftKey: true });
      ctx.enterTV(); // immediate re-entry before deferredMugenRes resolves
      deferredMugenRes();
      await slowReenter;
      await new Promise(r => setImmediate(r));
      assert.strictEqual(p57.mgb.on, false, "Stale Session 1 demo load rolled back even after immediate Session 2 re-entry");
      ctx.idleSet(false);

      // Slow stage + synchronous glow + Esc race (mySess !== tv.sessionGen rolls back slow stage AND glow)
      deferredMugenRes = null;
      mockGlow = false;
      ctx.glowSt = () => ({ on: mockGlow, manual: true, fromSong: false });
      ctx.glowSet = v => { mockGlow = !!v; };
      ctx.glowBurst = () => {};
      ctx.localStorage.setItem("ra_bg", "milk");
      ctx.localStorage.removeItem("ra_mgstage");
      ctx.enterTV();
      const slowPlusGlow = ctx.tvPickBackdrop("mugen", "demo:neon_rooftop");
      assert(deferredMugenRes, "deferred mugen load captured before glow");
      await ctx.tvPickBackdrop("glow");
      assert.strictEqual(mockGlow, true, "Glow enabled synchronously while mugen load pending");
      fireTvWinKey("Escape");
      assert.strictEqual(mockGlow, false, "Esc rolls back TV-enabled glow");
      deferredMugenRes();
      await slowPlusGlow;
      await new Promise(r => setImmediate(r));
      assert.strictEqual(p57.mgb.on, false, "Slow stage rolled back even after subsequent synchronous glow pick");
      assert.strictEqual(ctx.localStorage.getItem("ra_bg"), "milk");
      assert.strictEqual(ctx.localStorage.getItem("ra_mgstage"), null);

      // Rejected tvPickBackdrop error handling (active TV flashes; exited TV does not flash or leak)
      const flashes57 = [];
      ctx.flash = m => { flashes57.push(String(m)); };
      let rejectDeferredBg = null;
      ctx.bgUse = async kind => {
        if (kind === "photo") throw new Error("boom photo");
        if (kind === "mugen") {
          p57.mgb.on = true; p57.mgb.name = "partial";
          ctx.localStorage.setItem("ra_bg", "mugen");
          return new Promise((_, rej) => { rejectDeferredBg = () => rej(new Error("late fail")); });
        }
        await savedBgUseForLog(kind);
      };
      ctx.enterTV();
      await ctx.tvPickBackdrop("photo");
      assert(flashes57.some(f => f.includes("Couldn't switch TV backdrop")), "Active TV flashes backdrop failure");
      flashes57.length = 0;
      const lateFail = ctx.tvPickBackdrop("mugen", "partial");
      assert(rejectDeferredBg);
      fireTvWinKey("Escape");
      rejectDeferredBg();
      await lateFail;
      await new Promise(r => setImmediate(r));
      assert.strictEqual(flashes57.length, 0, "Stale backdrop rejection after exit stays quiet");
      assert.strictEqual(p57.mgb.on, false, "Stale backdrop rejection cleans up partial mutation");
      assert.strictEqual(ctx.localStorage.getItem("ra_bg"), "milk");
      ctx.flash = origFlash57;
      ctx.bgUse = savedBgUseForLog;

      // tvRestoreBackdrop wasPhOn and wasMgbDemoId branches + pagehide raw LS restore
      ctx.bgUse = async (kind, id) => {
        if (kind === "milk") {
          p57.mgb.on = false; p57.mgb.demoId = ""; p57.mgb.name = ""; p57.ph.on = false;
          ctx.localStorage.setItem("ra_bg", "milk"); ctx.localStorage.setItem("ra_mgstage", "");
        } else if (kind === "photo") {
          p57.mgb.on = false; p57.mgb.demoId = ""; p57.mgb.name = ""; p57.ph.on = true;
          ctx.localStorage.setItem("ra_bg", "photo");
        } else if (kind === "mugen" && String(id).startsWith("demo:")) {
          p57.ph.on = false; p57.mgb.on = true; p57.mgb.demoId = String(id).slice(5); p57.mgb.name = "Demo";
          ctx.localStorage.setItem("ra_bg", "mugen"); ctx.localStorage.setItem("ra_mgstage", id);
        }
      };
      ctx.mugenUseDemo = async id => ctx.bgUse("mugen", "demo:" + id);
      ctx.mugenUse = async name => { p57.mgb.on = !!name; p57.mgb.name = name || ""; if (!name) p57.mgb.demoId = ""; };

      p57.ph.on = true;
      ctx.localStorage.setItem("ra_bg", "photo");
      ctx.enterTV();
      await ctx.tvPickBackdrop("milk");
      assert.strictEqual(p57.ph.on, false);
      ctx.idleSet(false);
      await new Promise(r => setImmediate(r));
      assert.strictEqual(p57.ph.on, true, "tvRestoreBackdrop restores wasPhOn");
      assert.strictEqual(ctx.localStorage.getItem("ra_bg"), "photo");
      p57.ph.on = false;

      p57.mgb.on = true; p57.mgb.demoId = "neon_rooftop"; p57.mgb.name = "Neon Rooftop 1995";
      ctx.localStorage.setItem("ra_bg", "mugen"); ctx.localStorage.setItem("ra_mgstage", "demo:neon_rooftop");
      ctx.enterTV();
      await ctx.tvPickBackdrop("milk");
      assert.strictEqual(p57.mgb.on, false);
      ctx.idleSet(false);
      await new Promise(r => setImmediate(r));
      assert.strictEqual(p57.mgb.on, true, "tvRestoreBackdrop restores wasMgbDemoId");
      assert.strictEqual(p57.mgb.demoId, "neon_rooftop");
      assert.strictEqual(ctx.localStorage.getItem("ra_mgstage"), "demo:neon_rooftop");
      p57.mgb.on = false; p57.mgb.demoId = ""; p57.mgb.name = "";
      ctx.localStorage.setItem("ra_bg", "milk");
      ctx.localStorage.removeItem("ra_mgstage");

      ctx.enterTV();
      await ctx.tvPickBackdrop("mugen", "demo:sunset_pier");
      assert.strictEqual(ctx.localStorage.getItem("ra_bg"), "mugen");
      const phListeners = ctx.__bootWinListeners.filter(l => l.ev === "pagehide");
      assert(phListeners.length >= 1, "TV pagehide listener registered");
      phListeners.forEach(l => l.fn({ type: "pagehide" }));
      assert.strictEqual(ctx.localStorage.getItem("ra_bg"), "milk", "pagehide restores raw ra_bg");
      assert.strictEqual(ctx.localStorage.getItem("ra_mgstage"), null, "pagehide clears TV-only ra_mgstage");
      ctx.idleSet(false);
      await new Promise(r => setImmediate(r));

      // tvCycleBackdrop order: MilkDrop -> demos -> photo -> cyber -> MilkDrop
      p57.ph.n = 2;
      p57.mgb.on = false; p57.mgb.demoId = ""; p57.mgb.name = ""; p57.ph.on = false; p57.cyber.on = false;
      ctx.enterTV();
      await ctx.tvCycleBackdrop();
      assert.strictEqual(p57.mgb.demoId, "neon_rooftop", "Cycle step 1: MilkDrop -> first demo");
      await ctx.tvCycleBackdrop();
      assert.strictEqual(p57.mgb.demoId, "sunset_pier", "Cycle step 2: first demo -> second demo");
      await ctx.tvCycleBackdrop();
      assert.strictEqual(p57.ph.on, true, "Cycle step 3: last demo -> photos");
      await ctx.tvCycleBackdrop();
      assert.strictEqual(p57.cyber.on, true, "Cycle step 4: photos -> cyber overdrive");
      await ctx.tvCycleBackdrop();
      assert.strictEqual(p57.cyber.on, false, "Cycle step 5: cyber -> MilkDrop");
      assert.strictEqual(p57.mgb.on, false);
      assert.strictEqual(p57.ph.on, false);
      ctx.idleSet(false);
      await new Promise(r => setImmediate(r));
      p57.ph.n = origPhN57;
      ctx.bgUse = savedBgUseForLog;

      // Passive auto-idle privacy gate + first-press consent enable without toggling off
      ctx.localStorage.removeItem("ra_tv_lyr");
      p57.S.track = { uri: "spotify:track:tv57newconsent", id: "tv57newconsent", name: "Consent Test", artists: "Tester" };
      vm.runInContext("lyr = null; lyrFor = null; lyrIdx = -1;", ctx);
      ctx.idleSet(true, { auto: true });
      assert.strictEqual(ctx.tvLyricsCanFetch(), false, "Passive auto-idle blocks unsolicited LRCLIB lookups");
      assert.strictEqual(ctx.$("#tv_lyr").textContent, "Lyrics: Enable", "HUD shows Enable prompt when waiting on consent");
      fireTvWinKey("l");
      assert.strictEqual(ctx.tvLyricsCanFetch(), true, "First L press grants lyrics consent instead of toggling OFF");
      assert.strictEqual(ctx.$("#tv_lyr").textContent, "Lyrics: ON");
      ctx.idleSet(false);
      ctx.localStorage.removeItem("ra_tv_lyr");

      // Phone hint copy + tvAutoIdleAllowed() fullscreen & mode exclusions
      ctx.document.body.classList.add("phone");
      ctx.idleSet(true);
      assert.strictEqual(ctx.$("#idhint").textContent, "TAP SCREEN FOR TV CONTROLS", "Phone TV hint is concise & touch-oriented");
      ctx.idleSet(false);
      ctx.document.body.classList.remove("phone");

      vm.runInContext(`idleMs = 30000; idleAt = ${fakeNow57 - 40000};`, ctx);
      p57.S.playing = true;
      ctx.document.fullscreenElement = null;
      assert.strictEqual(ctx.tvAutoIdleAllowed(), true, "Auto-idle allowed when idleMs elapsed & unobstructed");
      ctx.document.fullscreenElement = ctx.$("#vizhole");
      assert.strictEqual(ctx.tvAutoIdleAllowed(), false, "Auto-idle blocked while non-ancestor element fullscreen");
      ctx.document.documentElement.contains = el => el === ctx.$("#idle") || el === ctx.document.documentElement;
      ctx.document.fullscreenElement = ctx.document.documentElement;
      assert.strictEqual(ctx.tvAutoIdleAllowed(), true, "Auto-idle allowed when full document is fullscreen");
      ctx.document.fullscreenElement = null;
      ctx.document.documentElement.contains = origDocElContains57;
      vm.runInContext("idleMs = 0;", ctx);

      // Stripped build (window.DAYAMP_MODULES = empty Set -> discovery/milkdrop false): buttons hidden and L ignores safely
      ctx.window.DAYAMP_MODULES = new Set();
      ctx.enterTV();
      assert.strictEqual(ctx.$("#tv_bg").hidden, true);
      assert.strictEqual(ctx.$("#tv_bgnext").hidden, true);
      assert.strictEqual(ctx.$("#tv_lyr").hidden, true);
      const lStrip = fireTvWinKey("l");
      assert.strictEqual(lStrip.lStop, true);
      assert.strictEqual(getLex(ctx, ["tvLyrOn"]).tvLyrOn, true, "Stripped build L key does not toggle missing lyrics");
      assert.strictEqual(likeCalls, 0, "Stripped build L key in TV Mode does not like track");
      ctx.idleSet(false);
      if (origDayampMods57 === undefined) delete ctx.window.DAYAMP_MODULES; else ctx.window.DAYAMP_MODULES = origDayampMods57;

      // Fullscreen ownership survives backdrop pick and clears on fullscreenchange(null) + exits sub-element FS
      ctx.enterTV();
      ctx.tvToggleFs();
      await ctx.tvPickBackdrop("milk");
      await new Promise(r => setImmediate(r));
      assert.strictEqual(p57.tv.fsOwned, true, "Backdrop pick does not cancel TV fullscreen ownership");
      ctx.document.fullscreenElement = null;
      ctx.tvOnFullscreenChange();
      assert.strictEqual(p57.tv.fsOwned, false, "fullscreenchange clears fsOwned when browser Esc exits FS");
      ctx.idleSet(false);

      ctx.document.fullscreenElement = ctx.$("#vizhole");
      fsExitCalls57 = 0;
      ctx.idleSet(true);
      assert.strictEqual(fsExitCalls57, 1, "Manual TV entry exits non-ancestor element fullscreen");
      ctx.idleSet(false);
    } finally {
      ctx.$("#lyrlist").children = origLyrKids57;
      karaEl57.style = origKaraStyle57;
      karaEl57.firstChild = origKaraFirst57;
      karaEl57.lastChild = origKaraLast57;
      vm.runInContext("stayAwake = true; kara = false; wall = false; idle = false; rows = []; lyr = null; lyrFor = null; lyrIdx = -1; tvLayout = 'cinema'; tvLyrOn = true;", ctx);
      p57.S.track = null; p57.S.playing = false; p57.S.pos = 0; p57.S.dur = 0;
      p57.mgb.on = false; p57.mgb.name = ""; p57.mgb.demoId = ""; p57.ph.on = false; p57.cyber.on = false;
      ctx.document.body.classList.remove("idle");
      ctx.document.body.classList.remove("tv-hud-show");
      ctx.navigator.wakeLock = origNavWake;
      ctx.bgUse = origBgUse57;
      ctx.mugenUseDemo = origMugenDemo57;
      ctx.mugenUse = origMugenUse57;
      ctx.cyberOn = origCyberOn57;
      ctx.cyberOff = origCyberOff57;
      ctx.cyberTrigger = origCyberTrig57;
      ctx.toggleLike = origToggleLike57;
      ctx.initViz = origInitViz57;
      ctx.sizeViz = origSizeViz57;
      ctx.setWall = origSetWall57;
      if (origDayampMods57 === undefined) delete ctx.window.DAYAMP_MODULES; else ctx.window.DAYAMP_MODULES = origDayampMods57;
      ctx.flash = origFlash57;
      p57.ph.n = origPhN57;
      ctx.glowSet = origGlowSet57;
      ctx.glowSt = origGlowSt57;
      ctx.glowBurst = origGlowBurst57;
      ctx.performance.now = origPerfNow57;
      ctx.document.fullscreenElement = origFsEl57;
      ctx.document.documentElement.requestFullscreen = origReqFs57;
      ctx.document.exitFullscreen = origExitFs57;
      ctx.document.documentElement.contains = origDocElContains57;
      vm.runInContext("idleMs = 0;", ctx);
      ctx.localStorage.removeItem("ra_tv_layout");
      ctx.localStorage.removeItem("ra_tv_lyr");
    }
  }

  // Pass 58: M.U.G.E.N. stage centering/framing (vendor/stepgen-mugen.js) + unified backdrop swipe switcher
  {
    const mugenCode = fs.readFileSync(path.join(ROOT, "vendor", "stepgen-mugen.js"), "utf8");
    const makeCanvasMock = () => {
      const cv = {
        width: 300, height: 150,
        classList: { toggle: () => {} },
        setAttribute: () => {},
        getContext: () => ({
          canvas: cv,
          imageSmoothingEnabled: false,
          globalCompositeOperation: "source-over",
          globalAlpha: 1,
          filter: "none",
          fillStyle: "#000",
          save: () => {}, restore: () => {}, scale: () => {}, translate: () => {},
          setTransform: () => {}, clearRect: () => {}, fillRect: () => {},
          drawImage: () => {}, putImageData: () => {}, beginPath: () => {}, rect: () => {}, clip: () => {},
          createLinearGradient: () => ({ addColorStop: () => {} }),
        }),
      };
      return cv;
    };
    let mNow = 1000;
    const mWin = {
      Math, Number, String, Boolean, Array, Object, Set, Map, WeakMap, RegExp, Date, JSON, URL, Error, Promise,
      Uint8Array, Int32Array, Float32Array, Float64Array, Uint8ClampedArray, DataView, TextDecoder, TextEncoder, Blob,
      Response: typeof Response !== "undefined" ? Response : undefined,
      isFinite, parseFloat, parseInt, decodeURIComponent, encodeURIComponent, setTimeout, clearTimeout,
      innerWidth: 1920, innerHeight: 1080, devicePixelRatio: 1,
      performance: { now: () => mNow },
      ImageData: class { constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); } },
      matchMedia: () => ({ matches: false }),
      document: {
        body: { classList: { contains: () => false, toggle: () => {}, add: () => {}, remove: () => {} } },
        documentElement: { classList: { toggle: () => {}, contains: () => false } },
        head: { appendChild: () => {} },
        getElementById: () => null,
        createElement: tag => tag === "canvas" ? makeCanvasMock() : { textContent: "", style: {} },
      },
    };
    mWin.window = mWin; mWin.self = mWin;
    vm.createContext(mWin);
    vm.runInContext(mugenCode, mWin, { filename: "stepgen-mugen.js" });
    const dm = mWin.DayMugen;
    assert(dm && typeof dm.ground === "function" && typeof dm.setFrame === "function" && typeof dm.setVoff === "function" && typeof dm.view === "function");

    for (const demoId of ["neon_rooftop", "sunset_pier"]) {
      const demo = ctx.mugenDemoStage(demoId);
      dm.free(); dm.FILES.clear();
      dm.FILES.set("s/" + demo.defName.toLowerCase(), new Blob([demo.defText], { type: "text/plain" }));
      dm.FILES.set("s/" + demo.sffName.toLowerCase(), new Blob([demo.sffBytes], { type: "application/octet-stream" }));
      dm.MG.list = [{ id: "s", folder: "s", def: demo.defName, name: demo.name }];
      dm.MG.listed = true; dm.MG.pick = "s";
      const st = await dm.load("s");
      assert(st && st.ok, `${demoId} load ok`);

      dm.setFrame("center"); dm.setVoff(0);
      for (const [w, h] of [[1280, 720], [1920, 1080], [2560, 1440], [3440, 1440], [3840, 2160], [1280, 800], [390, 844], [844, 390]]) {
        mWin.innerWidth = w; mWin.innerHeight = h;
        const V = dm.view(w, h);
        const gnd = dm.ground(w, h);
        assert(Math.abs(V.artScreenMidY - h / 2) <= 0.6, `${demoId} ${w}x${h} center vertical mid=${V.artScreenMidY}`);
        assert(Math.abs(V.artScreenCenterX - w / 2) <= 0.6, `${demoId} ${w}x${h} center horiz mid=${V.artScreenCenterX}`);
        assert.strictEqual(V.frame, "center");
        assert.strictEqual(gnd.zoff, st.zoff);
        assert.strictEqual(gnd.originX, V.artScreenCenterX);
        if (w >= 1920) assert(V.s > 3, `${demoId} ${w}x${h} uncapped zoom s=${V.s} > 3`);
      }

      // Fit All preserves full stage width & art height centered over blurred letterbox without mgUnder/mgSide
      mWin.innerWidth = 390; mWin.innerHeight = 844;
      dm.setFrame("center");
      const vCenterPort = dm.view(390, 844);
      dm.setFrame("fit");
      const vFit = dm.view(390, 844);
      assert.strictEqual(vFit.frame, "fit");
      assert.strictEqual(vFit.fill, true, "Fit All on portrait phone marks fill=true");
      assert(vFit.s < vCenterPort.s, `Fit All zoom ${vFit.s} < Center Fill ${vCenterPort.s} on portrait`);
      assert(vFit.s * st.W <= 390 + 0.6, `Fit All fits full stage width ${vFit.s * st.W} <= 390`);
      assert((0 - vFit.left) * vFit.s >= -0.6 && (st.W - vFit.left) * vFit.s <= 390 + 0.6, "Fit All keeps stage 0..W inside viewport");
      assert(vFit.artScreenTop >= -0.6 && vFit.artScreenBot <= 844 + 0.6, "Fit All keeps full art vertical span inside viewport");
      assert(Math.abs(vFit.artScreenMidY - 422) <= 0.6);
      const fitCv = makeCanvasMock(); fitCv.width = 390; fitCv.height = 844;
      dm.MG.blit = null;
      assert.strictEqual(dm.paint(fitCv.getContext("2d"), 390, 844, mNow += 50), true);
      assert.strictEqual(dm.MG.blit.kinds.under || 0, 0, "Fit All skips mgUnder");
      assert.strictEqual(dm.MG.blit.kinds.side || 0, 0, "Fit All skips mgSide");

      // Classic Floor ("ground") anchors floor to 80% desktop without 3x cap sag + voff shifts symmetrically
      mWin.innerWidth = 1920; mWin.innerHeight = 1080;
      dm.setFrame("ground"); dm.setVoff(0);
      const gGround = dm.ground(1920, 1080);
      assert(Math.abs(gGround.floorY - Math.round(1080 * 0.8)) <= 1.5, `ground floorY=${gGround.floorY}`);
      dm.setFrame("center");
      const g0 = dm.ground(1920, 1080);
      dm.setVoff(20);
      const gPlus = dm.ground(1920, 1080);
      dm.setVoff(-20);
      const gMinus = dm.ground(1920, 1080);
      assert(Math.abs((gPlus.artScreenMidY - g0.artScreenMidY) - 1080 * 0.2) <= 1.0, "voff +20 moves stage down 20%");
      assert(Math.abs((g0.artScreenMidY - gMinus.artScreenMidY) - 1080 * 0.2) <= 1.0, "voff -20 moves stage up 20%");
      assert(gPlus.floorY > g0.floorY && gMinus.floorY < g0.floorY, "ground().floorY tracks voff");

      // Changing framing / voff invalidates fillCv._key immediately, while camera sway honors 200ms blur throttle
      dm.setFrame("fit");
      dm.MG.blit = null;
      const fillCv = makeCanvasMock(); fillCv.width = 390; fillCv.height = 844;
      dm.paint(fillCv.getContext("2d"), 390, 844, mNow += 250);
      assert.strictEqual(dm.MG.dirty, false, "paint clears MG.dirty");
      const gCached = dm.ground(390, 844);
      assert(Number.isFinite(gCached.floorY) && Number.isFinite(gCached.centerX));
      const k1 = dm.MG.fillCv._key;
      dm.MG.cam.x = -20;
      dm.paint(fillCv.getContext("2d"), 390, 844, mNow += 30);
      dm.MG.cam.x = 20;
      dm.paint(fillCv.getContext("2d"), 390, 844, mNow += 169);
      assert.strictEqual(dm.MG.blit.kinds["fill-build"] || 0, 1, "camera sway within 199ms reuses fillCv without rebuilding blur");
      dm.MG.cam.x = -10;
      dm.paint(fillCv.getContext("2d"), 390, 844, mNow += 2);
      assert.strictEqual(dm.MG.blit.kinds["fill-build"] || 0, 2, "expired 200ms window rebuilds fillCv cleanly");
      dm.MG.cam.x = 0;
      dm.setVoff(15);
      assert.strictEqual(dm.MG.fillCv._key, "", "setVoff invalidates fillCv._key");
      dm.paint(fillCv.getContext("2d"), 390, 844, mNow += 50);
      assert.notStrictEqual(dm.MG.fillCv._key, k1);
      dm.setFrame("center");
      assert.strictEqual(dm.MG.fillCv._key, "", "setFrame invalidates fillCv._key");
      dm.setVoff(0);
    }

    // Classic 320x240, hires=1, and tile=1,1 stages stay bounded and centered
    for (const [label, defText] of [
      ["classic320", "[Info]\nname=\"C320\"\n[StageInfo]\nzoffset=200\nlocalcoord=320,240\n[BGdef]\nspr=t.sff\n[BG 0]\ntype=normal\nspriteno=0,0\nstart=0,0\n"],
      ["hires1", "[Info]\nname=\"H1\"\n[StageInfo]\nzoffset=200\nlocalcoord=320,240\nhires=1\n[BGdef]\nspr=t.sff\n[BG 0]\ntype=normal\nspriteno=0,0\nstart=0,0\n"],
      ["tile11", "[Info]\nname=\"T11\"\n[StageInfo]\nzoffset=210\nlocalcoord=320,240\n[BGdef]\nspr=t.sff\n[BG 0]\ntype=normal\nspriteno=0,0\nstart=0,0\ntile=1,1\n"],
    ]) {
      const px = new Uint8Array(320 * 240).fill(1);
      const pal = new Uint8Array(1024); pal[4] = 255; pal[7] = 255;
      const sff = ctx.mugenBuildSffV2(pal, [{ g: 0, n: 0, w: 320, h: 240, ax: 160, ay: 0, pixels: px }]);
      dm.free(); dm.FILES.clear();
      dm.FILES.set("s/t.def", new Blob([defText], { type: "text/plain" }));
      dm.FILES.set("s/t.sff", new Blob([sff], { type: "application/octet-stream" }));
      dm.MG.list = [{ id: "s", folder: "s", def: "t.def", name: label }];
      dm.MG.listed = true; dm.MG.pick = "s";
      const st = await dm.load("s");
      assert(st && st.ok, `${label} loaded`);
      dm.setFrame("center"); dm.setVoff(0);
      const V = dm.view(1920, 1080);
      assert(Number.isFinite(V.s) && V.s > 0 && V.s <= 12, `${label} finite bounded zoom ${V.s}`);
      assert(Math.abs(V.artScreenMidY - 540) <= 0.6, `${label} vertically centered`);
      assert(Math.abs(V.artScreenCenterX - 960) <= 0.6, `${label} horizontally centered`);
      if (label === "hires1") {
        dm.MG.dirty = true; dm.MG.cam.x = 20; dm.MG.cam.y = -10;
        const gHires = dm.ground(1920, 1080);
        assert(Math.abs(gHires.centerX - (320 / 2 - 20 * 0.5 - V.left) * V.s) <= 0.5, "hires1 ground centerX applies st.k=0.5");
        assert(Math.abs(gHires.floorY - (V.floor - (-10) * 0.5 * V.s)) <= 0.5, "hires1 ground floorY applies st.k=0.5");
        dm.MG.cam.x = 0; dm.MG.cam.y = 0;
      }
    }
    dm.free();
  }

  {
    // Pass 58: M.U.G.E.N. Stage Studio controls, unset localStorage hygiene, photoShow & unified swipe router
    const p58 = getLex(ctx, ["mgb", "ph", "cyber", "wall", "fill", "stage", "vis", "viz", "viz2d", "presets", "presetNames", "pIdx", "pfav", "S", "idle", "DEMO_RIDE_STATE", "partyStage"]);
    assert.strictEqual(p58.mgb.frame, "center", "default mgb.frame is center");
    assert.strictEqual(p58.mgb.voff, 0, "default mgb.voff is 0");
    assert.strictEqual(ctx.localStorage.getItem("ra_mgframe"), null, "unset ra_mgframe stays null on boot");
    assert.strictEqual(ctx.localStorage.getItem("ra_mgvoff"), null, "unset ra_mgvoff stays null on boot");
    assert.strictEqual(ctx.$("#wall")._bgSwipeBound, true, "#wall swipe bound at boot");
    assert.strictEqual(ctx.$("#vizhole")._bgSwipeBound, true, "#vizhole swipe bound at boot");

    const origBgUse58 = ctx.bgUse, origMugenDemo58 = ctx.mugenUseDemo, origMugenUse58 = ctx.mugenUse;
    const origSetPreset58 = ctx.setPreset, origTvPick58 = ctx.tvPickBackdrop, origPgPick58 = ctx.partyStagePickBackdrop;
    const origShowMenu58 = ctx.showMenu, origMugenTick58 = ctx.mugenTick, origPaceTick58 = ctx.paceTick;
    const origSetFill58 = ctx.setFill, origMgbLib58 = p58.mgb.lib, origVisViz58 = p58.vis.viz, origStage58 = p58.stage;
    const origPerfNow58 = ctx.performance.now, origCreateEl58 = ctx.document.createElement;
    const origAddEv58 = ctx.addEventListener, origRemEv58 = ctx.removeEventListener;
    const origQ58 = ctx.$, origQuerySel58 = ctx.document.querySelector, origGetById58 = ctx.document.getElementById;
    const origFsEl58 = ctx.document.fullscreenElement, origExitFs58 = ctx.document.exitFullscreen;
    const origDayampMods58 = ctx.window.DAYAMP_MODULES;
    const createdById58 = new Map();
    const winEvs58 = new Map();
    let now58 = 5000;
    const makeSwipeEl58 = () => {
      const listeners = {};
      return {
        listeners,
        addEventListener(ev, fn) { (listeners[ev] ||= []).push(fn); },
        removeEventListener(ev, fn) { if (listeners[ev]) listeners[ev] = listeners[ev].filter(f => f !== fn); },
        fire(ev, data = {}) { for (const fn of (listeners[ev] || []).slice()) fn(data); },
      };
    };
    const makeDomNode58 = tag => {
      const classes = new Set();
      const attrs = new Map();
      const children = [];
      let _id = "";
      let _html = "";
      const node = {
        tagName: String(tag || "div").toUpperCase(),
        style: { setProperty() {}, removeProperty() {} },
        dataset: {},
        children,
        get innerHTML() { return _html; },
        set innerHTML(v) { _html = String(v); if (!v) children.length = 0; },
        classList: {
          add: c => classes.add(c),
          remove: c => classes.delete(c),
          toggle: (c, f) => (f === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : (f ? classes.add(c) : classes.delete(c))),
          contains: c => classes.has(c),
        },
        setAttribute: (k, v) => attrs.set(k, String(v)),
        getAttribute: k => (attrs.has(k) ? attrs.get(k) : null),
        removeAttribute: k => attrs.delete(k),
        append(...items) {
          for (const it of items) if (it && typeof it === "object") { it.parentElement = node; children.push(it); }
        },
        remove() {},
        querySelector: sel => {
          const walk = root => {
            for (const ch of root.children || []) {
              if (sel.startsWith("#") && ch.id === sel.slice(1)) return ch;
              if (sel.startsWith(".") && ch.classList?.contains(sel.slice(1))) return ch;
              const hit = walk(ch);
              if (hit) return hit;
            }
            return null;
          };
          return walk(node);
        },
        get id() { return _id; },
        set id(v) { _id = v; if (v) createdById58.set("#" + v, node); },
      };
      return node;
    };

    try {
      ctx.performance.now = () => now58;
      ctx.addEventListener = (ev, fn, cap) => { (winEvs58.get(ev) || winEvs58.set(ev, []).get(ev)).push({ fn, cap: !!cap }); };
      ctx.removeEventListener = (ev, fn, cap) => {
        const arr = winEvs58.get(ev);
        if (arr) winEvs58.set(ev, arr.filter(x => !(x.fn === fn && x.cap === !!cap)));
      };
      ctx.document.createElement = tag => makeDomNode58(tag);
      for (const sid of ["#mgs_frame", "#mgs_sway", "#mgs_demos", "#mgs_saved", "#mgs_info", "#mgs_voff", "#mgs_voffv", "#mgs_vreset"]) {
        const n = makeDomNode58("div");
        n.id = sid.slice(1);
        createdById58.set(sid, n);
      }
      const lookup58 = sel => (createdById58.has(sel) ? createdById58.get(sel) : origQ58(sel));
      ctx.$ = lookup58;
      ctx.document.querySelector = lookup58;
      ctx.document.getElementById = id => lookup58("#" + id);

      // M.U.G.E.N. Stage Studio controls + localStorage persistence + Demo Ride non-pollution
      let libCalls58 = [];
      p58.mgb.lib = {
        setFrame: v => { libCalls58.push(["frame", v]); return v; },
        setVoff: v => { libCalls58.push(["voff", v]); return v; },
        setSway: v => { libCalls58.push(["sway", v]); return v; },
        cam: (x, y) => libCalls58.push(["cam", x, y]),
        state: () => ({ cam: [0, 0], view: { s: 3.86 }, stage: { name: "Neon Rooftop 1995", ver: 2, W: 320, H: 240, zoff: 212, sprites: 9, ms: 5, warnings: [] } }),
        layers: () => [],
        ground: () => ({ floorY: 540, scale: 3.86, zoff: 212 }),
        paint: () => true,
        free: () => {},
      };
      p58.mgb.on = true; p58.mgb.demoId = "neon_rooftop"; p58.mgb.name = "demo:neon_rooftop";
      ctx.mugenStudioOpen();
      const studioHtml = ctx.$("#setupBody").innerHTML;
      assert(studioHtml.includes('id="mgs_frame"') && studioHtml.includes('id="mgs_voff"') && studioHtml.includes('id="mgs_vreset"'), "Studio renders framing + voff controls");
      const fitBtn = createdById58.get("#mgs_frame").children.find(b => b.dataset.frame === "fit");
      const gndBtn = createdById58.get("#mgs_frame").children.find(b => b.dataset.frame === "ground");
      const ctrBtn = createdById58.get("#mgs_frame").children.find(b => b.dataset.frame === "center");
      assert(fitBtn && gndBtn && ctrBtn, "Center/Fit/Ground buttons built");
      fitBtn.onclick();
      assert.strictEqual(p58.mgb.frame, "fit");
      assert.strictEqual(ctx.localStorage.getItem("ra_mgframe"), JSON.stringify("fit"));
      assert(libCalls58.some(c => c[0] === "frame" && c[1] === "fit"));
      gndBtn.onclick();
      assert.strictEqual(p58.mgb.frame, "ground");
      assert.strictEqual(ctx.localStorage.getItem("ra_mgframe"), JSON.stringify("ground"));
      assert(libCalls58.some(c => c[0] === "frame" && c[1] === "ground"));
      ctrBtn.onclick();
      assert.strictEqual(p58.mgb.frame, "center");
      assert.strictEqual(ctx.localStorage.getItem("ra_mgframe"), JSON.stringify("center"));
      ctx.$("#mgs_voff").oninput({ target: { value: "20" } });
      assert.strictEqual(p58.mgb.voff, 20);
      assert.strictEqual(ctx.$("#mgs_voffv").textContent, "+20%");
      assert.strictEqual(ctx.localStorage.getItem("ra_mgvoff"), "20");
      ctx.$("#mgs_vreset").onclick();
      assert.strictEqual(p58.mgb.voff, 0);
      assert.strictEqual(ctx.$("#mgs_voffv").textContent, "0%");
      assert.strictEqual(ctx.localStorage.getItem("ra_mgvoff"), "0");
      assert(ctx.$("#mgs_info").innerHTML.includes("Floor Y: 540px"), "Studio info shows Floor Y");
      ctx.closeSetupModal();

      // Hostile markup stage name escapes safely in Studio innerHTML & uses textContent in #fs_name / #bg_toast
      const xssName58 = "<img src=x onerror=1>";
      p58.mgb.lib.state = () => ({ cam: [0, 0], view: { s: 2 }, stage: { name: xssName58, ver: 2, W: 320, H: 240, zoff: 212, sprites: 1, ms: 1, warnings: [] } });
      p58.mgb.demoId = ""; p58.mgb.name = xssName58;
      ctx.mugenStudioOpen();
      assert(!ctx.$("#mgs_info").innerHTML.includes("<img"), "Studio info escapes stage name HTML");
      assert(ctx.$("#mgs_info").innerHTML.includes("&lt;img src=x onerror=1&gt;"));
      ctx.closeSetupModal();
      const xssToast58 = ctx.backdropFeedback("M.U.G.E.N.: " + xssName58, "mugen");
      assert.strictEqual(xssToast58.textContent, "M.U.G.E.N.: " + xssName58);
      assert.strictEqual(xssToast58.innerHTML, "");

      p58.mgb.frame = "center"; p58.mgb.voff = 0; p58.mgb.on = false; p58.mgb.demoId = ""; p58.mgb.name = ""; p58.mgb.lib = null;
      ctx.localStorage.removeItem("ra_mgframe"); ctx.localStorage.removeItem("ra_mgvoff");

      // Real bgUse() exits #vizhole browser fullscreen and enters fill mode when switching to MUGEN
      let fsExitVizCalls58 = 0, fillVizCalls58 = [];
      ctx.document.fullscreenElement = origQ58("#vizhole");
      ctx.document.exitFullscreen = async () => { fsExitVizCalls58++; ctx.document.fullscreenElement = null; };
      ctx.setFill = v => { fillVizCalls58.push(v); origSetFill58(v); };
      ctx.mugenUse = async n => { p58.mgb.on = !!n; p58.mgb.name = n || ""; p58.mgb.demoId = n?.startsWith("demo:") ? n.slice(5) : ""; };
      await origBgUse58("mugen", "demo:neon_rooftop");
      assert.strictEqual(fsExitVizCalls58, 1, "bgUse exits #vizhole fullscreen when switching to MUGEN");
      assert(fillVizCalls58.includes(true), "bgUse promotes to setFill(true) so MUGEN shows immediately");
      ctx.setFill = origSetFill58;
      origSetFill58(false);
      ctx.document.fullscreenElement = origFsEl58;
      ctx.document.exitFullscreen = origExitFs58;
      p58.mgb.on = false; p58.mgb.name = ""; p58.mgb.demoId = "";
      vm.runInContext("wall = false;", ctx);
      ctx.localStorage.removeItem("ra_bg"); ctx.localStorage.removeItem("ra_mgstage");

      // Demo Ride capture/restore keeps unset ra_mgframe/ra_mgvoff null and restores prior framing
      p58.mgb.frame = "fit"; p58.mgb.voff = -12;
      await ctx.demoRideStart({ autoplay: false, act: 0 });
      assert.strictEqual(p58.DEMO_RIDE_STATE.snap.mgFrame, "fit");
      assert.strictEqual(p58.DEMO_RIDE_STATE.snap.mgVoff, -12);
      ctx.demoRideRestoreSnap({ ...p58.DEMO_RIDE_STATE.snap, mgVoff: 9999 });
      assert.strictEqual(p58.mgb.voff, 35, "demoRideRestoreSnap clamps out-of-range mgVoff");
      p58.mgb.frame = "ground"; p58.mgb.voff = 18;
      ctx.demoRideStop(true);
      assert.strictEqual(p58.mgb.frame, "fit");
      assert.strictEqual(p58.mgb.voff, -12);
      assert.strictEqual(ctx.localStorage.getItem("ra_mgframe"), null);
      assert.strictEqual(ctx.localStorage.getItem("ra_mgvoff"), null);
      p58.mgb.frame = "center"; p58.mgb.voff = 0;

      // photoShow signed deltas, 1-photo refresh, and 2-photo already-complete immediate reveal
      const ph0 = makeDomNode58("img"), ph1 = makeDomNode58("img");
      createdById58.set("#ph0", ph0); createdById58.set("#ph1", ph1);
      p58.ph.urls = ["blob:p0", "blob:p1"]; p58.ph.i = -1; p58.ph.flip = 0; p58.ph.loaded = true;
      assert.strictEqual(ctx.photoShow(1), true);
      assert.strictEqual(p58.ph.i, 0);
      ph1.setAttribute("src", "blob:p0"); ph1.complete = true; ph1.naturalWidth = 10; ph1.onload();
      assert.strictEqual(ph1.classList.contains("on"), true);
      assert.strictEqual(ctx.photoShow(1), true);
      assert.strictEqual(p58.ph.i, 1);
      ph0.setAttribute("src", "blob:p1"); ph0.complete = true; ph0.naturalWidth = 10; ph0.onload();
      assert.strictEqual(ph0.classList.contains("on"), true);
      assert.strictEqual(ph1.classList.contains("on"), false);
      // Wrap back onto #ph1 which is ALREADY loaded with blob:p0 -> reveals synchronously without waiting on onload!
      assert.strictEqual(ctx.photoShow(-1), true);
      assert.strictEqual(p58.ph.i, 0);
      assert.strictEqual(ph1.classList.contains("on"), true, "already-complete 2-photo wrap activates immediately");
      assert.strictEqual(ph0.classList.contains("on"), false);
      p58.ph.urls = ["blob:solo"]; p58.ph.i = 0; p58.ph.flip = 1;
      assert.strictEqual(ctx.photoShow(1), true);
      assert.strictEqual(p58.ph.i, 0);
      assert(ph0.src === "blob:solo", "1-photo swipe stays at index 0 cleanly");

      // Out-of-order stale onload ignored by ph.seq
      p58.ph.urls = ["blob:race0", "blob:race1"]; p58.ph.i = 0; p58.ph.flip = 0;
      ph0.classList.remove("on"); ph1.classList.remove("on");
      ph0.complete = false; ph1.complete = false;
      assert.strictEqual(ctx.photoShow(1), true);
      const staleOnload58 = ph1.onload;
      assert.strictEqual(ctx.photoShow(1), true);
      assert.strictEqual(ph1.onload, null, "previous target onload cleared");
      ph0.onload();
      assert.strictEqual(ph0.classList.contains("on"), true);
      staleOnload58();
      assert.strictEqual(ph0.classList.contains("on"), true, "stale onload cannot deactivate current photo");
      assert.strictEqual(ph1.classList.contains("on"), false, "stale onload cannot activate old photo");

      // Unified swipe router + stepBackdrop across MilkDrop, M.U.G.E.N. (demos + saved), Photos, and Gibson 3D
      vm.runInContext(`
        viz = { loadPreset(){} };
        viz2d = false;
        presetNames = ["Preset A", "Preset B", "Preset C"];
        pIdx = 0;
        wall = true;
        fill = true;
      `, ctx);
      p58.mgb.list = ["CustomStage"];
      p58.ph.urls = ["blob:a", "blob:b"]; p58.ph.i = 0; p58.ph.n = 2; p58.ph.loaded = true;
      ctx.bgUse = async (kind, id) => {
        if (kind === "mugen") {
          p58.ph.on = false; p58.mgb.on = true; p58.mgb.name = id;
          p58.mgb.demoId = String(id).startsWith("demo:") ? id.slice(5) : "";
        } else if (kind === "photo") {
          p58.mgb.on = false; p58.mgb.demoId = ""; p58.mgb.name = ""; p58.ph.on = true;
        } else {
          p58.mgb.on = false; p58.mgb.demoId = ""; p58.mgb.name = ""; p58.ph.on = false;
        }
        ctx.fsHudSync();
      };
      ctx.mugenUseDemo = async id => ctx.bgUse("mugen", "demo:" + id);
      ctx.mugenUse = async n => { if (!n) { p58.mgb.on = false; p58.mgb.demoId = ""; p58.mgb.name = ""; } };

      const wallSw = makeSwipeEl58();
      ctx.bindBackdropSwipe(wallSw, "wall");
      // MilkDrop left drag -> next preset + #bg_toast + #fs_hud sync
      const fsBot58 = makeDomNode58("div"), fsExit58 = makeDomNode58("button"), fsName58 = makeDomNode58("b"), fsTrack58 = makeDomNode58("small");
      fsBot58.classList.add("fsh_bot");
      fsExit58.id = "fs_exit"; fsName58.id = "fs_name"; fsTrack58.id = "fs_track";
      createdById58.set("#fs_hud", null);
      createdById58.set("#fs_hud .fsh_bot", fsBot58);
      createdById58.set("#bg_toast", null);
      const origCreateElInner58 = ctx.document.createElement;
      ctx.document.createElement = tag => {
        const nd = makeDomNode58(tag);
        nd.querySelector = sel => (sel === ".fsh_bot" ? fsBot58 : sel === "#fs_exit" ? fsExit58 : makeDomNode58("div"));
        return nd;
      };
      ctx.ensureFsHud();
      ctx.document.createElement = origCreateElInner58;
      ctx.fsHudSync();
      assert.strictEqual(ctx.$("#fs_hud .fsh_bot").children.length, 5, "MilkDrop keeps 5 HUD buttons");
      assert.strictEqual(ctx.$("#fs_fav").hidden, false);
      wallSw.fire("pointerdown", { pointerType: "mouse", button: 0, pointerId: 1, clientX: 200, clientY: 120, target: { closest: () => null } });
      now58 += 150;
      wallSw.fire("pointerup", { pointerType: "mouse", button: 0, pointerId: 1, clientX: 110, clientY: 124, target: { closest: () => null } });
      assert.strictEqual(getLex(ctx, ["pIdx"]).pIdx, 1, "left swipe advances MilkDrop preset");
      assert(ctx.$("#bg_toast").textContent.includes("Preset B"), "toast displays MilkDrop preset");
      assert(ctx.$("#fs_name").textContent.includes("Preset B"));

      // M.U.G.E.N. swipe cycles demos + saved mgb.list + wraps, hides #fs_fav
      await ctx.bgUse("mugen", "demo:neon_rooftop");
      assert.strictEqual(ctx.$("#fs_fav").hidden, true, "MUGEN hides #fs_fav");
      assert.strictEqual(ctx.$("#fs_fav").disabled, true);
      assert.strictEqual(ctx.$("#fs_name").textContent, "M.U.G.E.N.: Neon Rooftop 1995 (1/3)");
      let rMg = await ctx.stepBackdrop(1, { source: "wall" });
      assert.strictEqual(rMg.name, "Sunset Arcade Pier");
      rMg = await ctx.stepBackdrop(1, { source: "wall" });
      assert.strictEqual(rMg.name, "CustomStage");
      rMg = await ctx.stepBackdrop(1, { source: "wall" });
      assert.strictEqual(rMg.name, "Neon Rooftop 1995", "MUGEN wraps back to first demo");
      rMg = await ctx.stepBackdrop(-1, { source: "wall" });
      assert.strictEqual(rMg.name, "CustomStage", "MUGEN backward wraps to last saved stage");
      assert(ctx.$("#bg_toast").textContent.includes("CustomStage (3/3)"));

      // Photos swipe forward/backward + touch swipe
      await ctx.bgUse("photo");
      assert.strictEqual(ctx.$("#fs_fav").hidden, true);
      wallSw.fire("pointerdown", { pointerType: "touch", pointerId: 7, clientX: 220, clientY: 200, target: { closest: () => null } });
      now58 += 120;
      wallSw.fire("pointerup", { pointerType: "touch", pointerId: 7, clientX: 120, clientY: 205, target: { closest: () => null } });
      assert.strictEqual(p58.ph.i, 1, "touch swipe left advances Photo");
      assert.strictEqual(ctx.$("#bg_toast").textContent, "Photo 2/2");

      // Gibson 3D ignores swipes without mutating hidden MilkDrop
      p58.cyber.on = true;
      const preCyberIdx = getLex(ctx, ["pIdx"]).pIdx;
      const rCy = await ctx.stepBackdrop(1, { source: "wall" });
      assert.strictEqual(rCy.ok, false);
      assert.strictEqual(rCy.kind, "cyber");
      assert.strictEqual(getLex(ctx, ["pIdx"]).pIdx, preCyberIdx, "cyber does not mutate hidden MilkDrop");
      p58.cyber.on = false;

      // Negative gesture guards: right-click, vertical drag, slow drag >900ms, interactive target, below-threshold, pointercancel, multi-touch + recovery
      await ctx.bgUse("milk");
      let negIdx = getLex(ctx, ["pIdx"]).pIdx;
      wallSw.fire("pointerdown", { pointerType: "mouse", button: 2, pointerId: 1, clientX: 200, clientY: 120, target: { closest: () => null } });
      wallSw.fire("pointerup", { pointerType: "mouse", button: 2, pointerId: 1, clientX: 90, clientY: 120, target: { closest: () => null } });
      assert.strictEqual(getLex(ctx, ["pIdx"]).pIdx, negIdx, "right-click drag ignored");
      wallSw.fire("pointerdown", { pointerType: "touch", pointerId: 2, clientX: 200, clientY: 120, target: { closest: () => null } });
      wallSw.fire("pointerup", { pointerType: "touch", pointerId: 2, clientX: 185, clientY: 260, target: { closest: () => null } });
      assert.strictEqual(getLex(ctx, ["pIdx"]).pIdx, negIdx, "vertical touch drag ignored");
      wallSw.fire("pointerdown", { pointerType: "mouse", button: 0, pointerId: 3, clientX: 200, clientY: 120, target: { closest: () => null } });
      now58 += 1100;
      wallSw.fire("pointerup", { pointerType: "mouse", button: 0, pointerId: 3, clientX: 100, clientY: 120, target: { closest: () => null } });
      assert.strictEqual(getLex(ctx, ["pIdx"]).pIdx, negIdx, "slow >900ms drag ignored");
      wallSw.fire("pointerdown", { pointerType: "mouse", button: 0, pointerId: 4, clientX: 200, clientY: 120, target: { closest: s => s.includes("#vp_stage_layer") ? {} : null } });
      now58 += 100;
      wallSw.fire("pointerup", { pointerType: "mouse", button: 0, pointerId: 4, clientX: 90, clientY: 120, target: { closest: () => null } });
      assert.strictEqual(getLex(ctx, ["pIdx"]).pIdx, negIdx, "interactive target drag ignored");
      wallSw.fire("pointerdown", { pointerType: "touch", pointerId: 8, clientX: 200, clientY: 120, target: { closest: () => null } });
      now58 += 80;
      wallSw.fire("pointerup", { pointerType: "touch", pointerId: 8, clientX: 165, clientY: 120, target: { closest: () => null } });
      assert.strictEqual(getLex(ctx, ["pIdx"]).pIdx, negIdx, "below-50px threshold drag ignored");
      wallSw.fire("pointerdown", { pointerType: "touch", pointerId: 9, clientX: 200, clientY: 120, target: { closest: () => null } });
      wallSw.fire("pointercancel", { pointerType: "touch", pointerId: 9 });
      wallSw.fire("pointerup", { pointerType: "touch", pointerId: 9, clientX: 80, clientY: 120, target: { closest: () => null } });
      assert.strictEqual(getLex(ctx, ["pIdx"]).pIdx, negIdx, "pointercancel aborts swipe cleanly");
      wallSw.fire("pointerdown", { pointerType: "touch", pointerId: 5, clientX: 200, clientY: 120, target: { closest: () => null } });
      wallSw.fire("pointerdown", { pointerType: "touch", pointerId: 6, clientX: 220, clientY: 140, target: { closest: () => null } });
      wallSw.fire("pointerup", { pointerType: "touch", pointerId: 5, clientX: 80, clientY: 120, target: { closest: () => null } });
      wallSw.fire("pointerup", { pointerType: "touch", pointerId: 6, clientX: 80, clientY: 140, target: { closest: () => null } });
      assert.strictEqual(getLex(ctx, ["pIdx"]).pIdx, negIdx, "multi-touch aborts swipe");
      assert.strictEqual((winEvs58.get("pointerup") || []).length, 0, "no leaked window pointerup listeners");
      assert.strictEqual((winEvs58.get("pointercancel") || []).length, 0, "no leaked window pointercancel listeners");
      wallSw.fire("pointerdown", { pointerType: "touch", pointerId: 10, clientX: 220, clientY: 120, target: { closest: () => null } });
      now58 += 90;
      wallSw.fire("pointerup", { pointerType: "touch", pointerId: 10, clientX: 110, clientY: 122, target: { closest: () => null } });
      assert.strictEqual(getLex(ctx, ["pIdx"]).pIdx, (negIdx + 1) % 3, "clean recovery swipe works after multi-touch & cancel");
      assert.strictEqual((winEvs58.get("pointerup") || []).length, 0, "window pointerup balanced after recovery swipe");
      assert.strictEqual((winEvs58.get("pointercancel") || []).length, 0, "window pointercancel balanced after recovery swipe");

      // #fs_menu adapts per active backdrop + TV Mode & Party Stage delegation + [ / ] key + stripped build
      let tvPickCalls = [], pgPickCalls = [];
      ctx.tvPickBackdrop = async (k, id) => { tvPickCalls.push([k, id]); await ctx.bgUse(k, id); };
      ctx.partyStagePickBackdrop = async (k, id) => { pgPickCalls.push([k, id]); await ctx.bgUse(k, id); };
      await ctx.bgUse("mugen", "demo:neon_rooftop");
      vm.runInContext("idle = true;", ctx);
      await ctx.stepBackdrop(1, { source: "wall" });
      assert.deepStrictEqual(tvPickCalls[0], ["mugen", "demo:sunset_pier"], "TV Mode MUGEN swipe routes via tvPickBackdrop");
      vm.runInContext("idle = false;", ctx);
      p58.partyStage.mounted = true;
      p58.partyStage.on = true;
      await ctx.stepBackdrop(-1, { source: "wall" });
      assert.deepStrictEqual(pgPickCalls[0], ["mugen", "demo:neon_rooftop"], "Party Stage MUGEN swipe routes via partyStagePickBackdrop");
      p58.partyStage.on = false;
      p58.partyStage.mounted = false;

      // Stripped build disables stepBackdrop cleanly
      ctx.window.DAYAMP_MODULES = new Set();
      assert.deepStrictEqual(JSON.parse(JSON.stringify(await ctx.stepBackdrop(1))), { ok: false, kind: "disabled" });
      if (origDayampMods58 === undefined) delete ctx.window.DAYAMP_MODULES; else ctx.window.DAYAMP_MODULES = origDayampMods58;

      // #wall ondblclick ignores interactive HUD/button targets, triggers goFull on bare backdrop
      vm.runInContext("fill = true;", ctx);
      const bootWall58 = origQ58("#wall");
      bootWall58.ondblclick({ target: { closest: s => (s.includes("button") ? {} : null) } });
      assert.strictEqual(getLex(ctx, ["fill"]).fill, true, "dblclick on HUD button does not exit fill");
      bootWall58.ondblclick({ target: { closest: () => null } });
      assert.strictEqual(getLex(ctx, ["fill"]).fill, false, "dblclick on backdrop exits fill");

      // cyberOn / cyberOff syncs #fs_hud disabled state & #fs_menu omits Random preset while Gibson 3D active
      vm.runInContext("fill = true; wall = true;", ctx);
      let capturedMenu58 = null;
      ctx.showMenu = (ev, items) => { capturedMenu58 = items; };
      ctx.cyberOn();
      assert.strictEqual(ctx.$("#fs_prev").disabled, true, "cyberOn disables #fs_prev");
      assert.strictEqual(ctx.$("#fs_next").disabled, true, "cyberOn disables #fs_next");
      assert.strictEqual(ctx.$("#fs_name").textContent, "Gibson 3D Overdrive");
      ctx.$("#fs_menu").onclick({ stopPropagation: () => {} });
      assert(Array.isArray(capturedMenu58) && capturedMenu58.some(x => x.label === "Exit Gibson 3D"), "cyber #fs_menu offers Exit Gibson 3D");
      assert(!capturedMenu58.some(x => x.label === "Random preset"), "cyber #fs_menu hides MilkDrop Random preset");
      ctx.cyberOff();
      assert.strictEqual(ctx.$("#fs_prev").disabled, false, "cyberOff re-enables #fs_prev");
      assert.strictEqual(ctx.$("#fs_next").disabled, false, "cyberOff re-enables #fs_next");

      // hacktheplanet / cyberOn({ fill: true }) enters fullscreen fill & cyberOff restores prior fill state
      vm.runInContext("fill = false; wall = false; stage = 0;", ctx);
      ctx.cyberOn();
      assert.strictEqual(getLex(ctx, ["fill"]).fill, false, "plain cyberOn() does not force fullscreen fill");
      ctx.cyberOff();
      vm.runInContext("fill = false; wall = false; stage = 0; EGG_WORDS.hacktheplanet();", ctx);
      assert.strictEqual(getLex(ctx, ["cyber"]).cyber.on, true, "hacktheplanet activates cyber.on");
      assert.strictEqual(getLex(ctx, ["fill"]).fill, true, "hacktheplanet enters fullscreen fill");
      assert(ctx.document.body.classList.contains("fill"), "body gets fill class on hacktheplanet");
      ctx.cyberOff();
      assert.strictEqual(getLex(ctx, ["cyber"]).cyber.on, false, "cyberOff disables cyber.on");
      assert.strictEqual(getLex(ctx, ["fill"]).fill, false, "cyberOff restores fill=false when autoFill triggered it");
      vm.runInContext("fill = true; wall = true; cyberOn(HACKERS_PL, null, { fill: true });", ctx);
      assert.strictEqual(getLex(ctx, ["fill"]).fill, true, "pre-existing fill remains true on cyberOn");
      ctx.cyberOff();
      assert.strictEqual(getLex(ctx, ["fill"]).fill, true, "cyberOff preserves pre-existing fill=true");

      // Hidden MUGEN stage when !wall && !fill && !stage && !idle: real [ / ] keydown steps MilkDrop quietly and leaves wall & storage untouched
      vm.runInContext("wall = false; fill = false; stage = 0; idle = false; pIdx = 0;", ctx);
      await ctx.bgUse("mugen", "demo:neon_rooftop");
      ctx.localStorage.setItem("ra_bg", "mugen");
      ctx.localStorage.setItem("ra_mgstage", "demo:neon_rooftop");
      ctx.$("#bg_toast").textContent = "PRIOR_TOAST";
      assert.strictEqual(ctx.backdropActiveKind("keyboard"), "milk", "hidden stage reports milk when full-stage surface is off");
      for (const l of ctx.__bootDocListeners.filter(x => x.ev === "keydown")) {
        l.fn({ key: "]", ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, target: {}, preventDefault() {}, stopImmediatePropagation() {} });
      }
      assert.strictEqual(getLex(ctx, ["pIdx"]).pIdx, 1, "real ] keydown advances MilkDrop preset");
      assert.strictEqual(ctx.$("#bg_toast").textContent, "PRIOR_TOAST", "windowed ] key does not pop #bg_toast over player");
      assert.strictEqual(p58.mgb.demoId, "neon_rooftop", "hidden MUGEN stage is not changed");
      assert.strictEqual(getLex(ctx, ["wall"]).wall, false, "wall remains false");
      assert.strictEqual(ctx.localStorage.getItem("ra_bg"), "mugen");
      assert.strictEqual(ctx.localStorage.getItem("ra_mgstage"), "demo:neon_rooftop");

      // frame() renders mugenTick when fill && !wall && mgb.on (body.fill shows #wall), and viz.render when !fill && !wall && mgb.on
      let mgTickCount58 = 0;
      ctx.mugenTick = () => { mgTickCount58++; };
      ctx.paceTick = () => true;
      vm.runInContext("viz = { render() { globalThis.__vizRender58++; }, loadPreset(){} }; globalThis.__vizRender58 = 0; vis.viz = true;", ctx);
      vm.runInContext("wall = false; fill = true; stage = 0;", ctx);
      p58.mgb.on = true; p58.cyber.on = false;
      ctx.frame(2000);
      assert.strictEqual(mgTickCount58, 1, "fill && !wall && mgb.on ticks MUGEN on #wall");
      assert.strictEqual(ctx.__vizRender58, 0, "fill && !wall && mgb.on suppresses MilkDrop under #mgcv");
      vm.runInContext("fill = false;", ctx);
      ctx.frame(2050);
      assert.strictEqual(mgTickCount58, 1, "!fill && !wall && mgb.on does not tick hidden MUGEN");
      assert.strictEqual(ctx.__vizRender58, 1, "!fill && !wall && mgb.on renders windowed MilkDrop");
      p58.mgb.on = false;

      // #bg_toast positions cleanly below measured #fs_hud.on .fsh_top bottom
      createdById58.set("#fs_hud.on .fsh_top", { getBoundingClientRect: () => ({ height: 64, bottom: 72 }) });
      const tEl58 = ctx.backdropFeedback("M.U.G.E.N.: Sunset Arcade Pier (2/2)", "mugen");
      assert.strictEqual(tEl58.style.top, "82px", "toast clears tall #fs_hud top bar with 10px margin");
    } finally {
      try { if (p58.DEMO_RIDE_STATE.active) ctx.demoRideStop(true); } catch {}
      delete ctx.__vizRender58;
      ctx.bgUse = origBgUse58;
      ctx.mugenUseDemo = origMugenDemo58;
      ctx.mugenUse = origMugenUse58;
      ctx.setPreset = origSetPreset58;
      ctx.tvPickBackdrop = origTvPick58;
      ctx.partyStagePickBackdrop = origPgPick58;
      ctx.showMenu = origShowMenu58;
      ctx.mugenTick = origMugenTick58;
      ctx.paceTick = origPaceTick58;
      ctx.setFill = origSetFill58;
      ctx.performance.now = origPerfNow58;
      ctx.document.createElement = origCreateEl58;
      ctx.addEventListener = origAddEv58;
      ctx.removeEventListener = origRemEv58;
      ctx.$ = origQ58;
      ctx.document.querySelector = origQuerySel58;
      ctx.document.getElementById = origGetById58;
      ctx.document.fullscreenElement = origFsEl58;
      ctx.document.exitFullscreen = origExitFs58;
      if (origDayampMods58 === undefined) delete ctx.window.DAYAMP_MODULES; else ctx.window.DAYAMP_MODULES = origDayampMods58;
      vm.runInContext(`viz = null; viz2d = false; wall = false; fill = false; idle = false; stage = ${Number(origStage58) || 0}; vis.viz = ${!!origVisViz58}; pIdx = 0; presets = {}; presetNames = [];`, ctx);
      p58.mgb.on = false; p58.mgb.demoId = ""; p58.mgb.name = ""; p58.mgb.list = []; p58.mgb.lib = origMgbLib58; p58.mgb.frame = "center"; p58.mgb.voff = 0;
      p58.ph.on = false; p58.ph.urls = []; p58.ph.i = -1; p58.ph.n = 0; p58.ph.loaded = false;
      p58.cyber.on = false; p58.partyStage.on = false; p58.partyStage.mounted = false;
      ctx.localStorage.removeItem("ra_mgframe"); ctx.localStorage.removeItem("ra_mgvoff"); ctx.localStorage.removeItem("ra_mgstage"); ctx.localStorage.removeItem("ra_bg");
    }
  }

  {
    // Pass 58 / 5S-002 C8: mugenTick checks #mgcv resize before 33ms frame throttle (and exits cleanly when mgb.lib is null)
    const p58r = getLex(ctx, ["mgb", "mugenTick"]);
    const origIw = ctx.innerWidth, origIh = ctx.innerHeight, origDpr = ctx.devicePixelRatio;
    const origAt = p58r.mgb.at, origLib = p58r.mgb.lib;
    const cv = ctx.$("#mgcv");
    const origW = cv.width, origH = cv.height;
    try {
      const paintCalls = [];
      p58r.mgb.lib = null;
      p58r.mgb.at = 1000;
      p58r.mugenTick(1500);
      assert.strictEqual(p58r.mgb.at, 1000, "mugenTick exits without updating mgb.at when mgb.lib is missing");

      ctx.innerWidth = 1280;
      ctx.innerHeight = 800;
      ctx.devicePixelRatio = 1;
      cv.width = 1280;
      cv.height = 800;
      p58r.mgb.lib = { paint(_g, w, h, now) { paintCalls.push({ w, h, now }); } };
      p58r.mgb.at = 1000;

      p58r.mugenTick(1010);
      assert.strictEqual(paintCalls.length, 0, "same-size mugenTick within 33ms is throttled");
      assert.strictEqual(p58r.mgb.at, 1000, "throttled mugenTick leaves mgb.at unchanged");

      ctx.innerHeight = 720;
      p58r.mugenTick(1010);
      assert.strictEqual(cv.width, 1280, "viewport height change preserves #mgcv width");
      assert.strictEqual(cv.height, 720, "viewport height change resizes #mgcv immediately within 33ms without resize event");
      assert.strictEqual(paintCalls.length, 1, "resize bypasses 33ms throttle and repaints");
      assert.deepStrictEqual(paintCalls[0], { w: 1280, h: 720, now: 1010 }, "paint receives updated CSS dimensions");
      assert.strictEqual(p58r.mgb.at, 1010, "resize repaint updates mgb.at");

      p58r.mugenTick(1020);
      assert.strictEqual(paintCalls.length, 1, "post-resize same-size mugenTick within 33ms throttles again");

      ctx.devicePixelRatio = 1.5;
      p58r.mugenTick(1025);
      assert.strictEqual(cv.width, 1920, "dpr change resizes #mgcv width immediately");
      assert.strictEqual(cv.height, 1080, "dpr change resizes #mgcv height immediately");
      assert.strictEqual(paintCalls.length, 2, "dpr resize bypasses 33ms throttle and repaints");
      assert.deepStrictEqual(paintCalls[1], { w: 1280, h: 720, now: 1025 }, "paint still receives CSS dimensions on dpr resize");
    } finally {
      ctx.innerWidth = origIw;
      ctx.innerHeight = origIh;
      ctx.devicePixelRatio = origDpr;
      cv.width = origW;
      cv.height = origH;
      p58r.mgb.at = origAt;
      p58r.mgb.lib = origLib;
    }
  }

  // Pass 59: VirtualPiano shortcut leak fix, 88-key 21..108, Studio<->Stage seamless toggle, numeric BPM + live no-jump tempo, timeline scrub + roll drag, IndexedDB MIDI library
  {
    const p59 = getLex(ctx, [
      "vpSt", "vpOnKeyDown", "vpOnKeyUp", "vpNoteDown", "vpNoteUp", "vpBuildDeck", "vpDrawRoll",
      "vpPulseKey", "vpSetStage", "vpSwitchToStudio", "vpSetBpm", "vpResetBpm", "vpSeekSec",
      "vpFmtTime", "vpPracIndexForTime", "vpPracticeSync", "vpBindRollScrub", "vpClearRollScrub",
      "vpApplyTimeline", "vpRenderMidiLibrary", "midiPl", "midiSetTempo", "midiStart", "midiPause",
      "midiStop", "midiPosSec", "midiBuildSmf", "midiParse", "midiLibSave", "midiLibList",
      "midiLibLoad", "midiLibRename", "midiLibDelete", "midiLibExport", "virtualPianoOpen",
      "ctl", "S", "URL"
    ]);
    const origQSA59 = ctx.document.querySelectorAll;
    const origCE59 = ctx.document.createElement;
    const origAC59 = ctx.AudioContext;
    const origKV59 = ctx.kvDb;
    const origFetch59 = ctx.fetch;
    const origOpenJump59 = ctx.openJump;
    const origPerfNow59 = ctx.performance.now;
    const origCtlPlay59 = p59.ctl.play;
    const origCtlPause59 = p59.ctl.pause;
    const origUrlCreate59 = p59.URL.createObjectURL;
    const origUrlRevoke59 = p59.URL.revokeObjectURL;

    ctx.performance.now = () => 5000;
    let fakeAcNow = 10.0;
    const recordedPans = [];
    const panTargets59 = [];
    const mkParam59 = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {}, setTargetAtTime() {} });
    const mkNode59 = () => ({
      gain: mkParam59(), frequency: mkParam59(), detune: mkParam59(), Q: mkParam59(),
      threshold: mkParam59(), knee: mkParam59(), ratio: mkParam59(), attack: mkParam59(), release: mkParam59(),
      pan: mkParam59(), type: "", fftSize: 512, smoothingTimeConstant: 0.5, frequencyBinCount: 256,
      buffer: null, loop: false, connect(dst) { if (dst && dst._isPan59) panTargets59.push(dst.pan); return this; }, start() {}, stop() {},
      getByteFrequencyData() {}, getByteTimeDomainData() {},
    });
    ctx.AudioContext = class MockAudioContext59 {
      get currentTime() { return fakeAcNow; }
      get sampleRate() { return 48000; }
      get state() { return "running"; }
      get destination() { return mkNode59(); }
      resume() { return Promise.resolve(); }
      createGain() { return mkNode59(); }
      createOscillator() { return mkNode59(); }
      createBiquadFilter() { return mkNode59(); }
      createDynamicsCompressor() { return mkNode59(); }
      createConvolver() { return mkNode59(); }
      createStereoPanner() { const n = mkNode59(); n._isPan59 = true; recordedPans.push(n.pan); return n; }
      createAnalyser() { return mkNode59(); }
      createBuffer(_ch, len) { const arr = new Float32Array(len); return { getChannelData: () => arr }; }
      createBufferSource() { return mkNode59(); }
    };
    const prevAc59 = getLex(ctx, ["ac"]).ac;
    const prevBus59 = p59.midiPl.bus;
    vm.runInContext("ac = null; midiPl.bus = null;", ctx);

    const kvMap59 = new Map();
    ctx.kvDb = async (op, key, val) => {
      if (op === "get") return kvMap59.get(key) ?? null;
      if (op === "put") { kvMap59.set(key, val); return true; }
      if (op === "del") { kvMap59.delete(key); return true; }
      return null;
    };

    let fetchCount59 = 0;
    ctx.fetch = async (...a) => { fetchCount59++; return origFetch59(...a); };

    const makeDomNode = tag => {
      const classes = new Set();
      const attrs = new Map();
      const el = {
        tagName: String(tag || "DIV").toUpperCase(),
        style: new Proxy({}, { get: (t, k) => t[k] || "", set: (t, k, v) => { t[k] = v; return true; } }),
        dataset: {},
        children: [],
        _listeners: [],
        textContent: "",
        innerHTML: "",
        value: "",
        title: "",
        hidden: false,
        classList: {
          add: c => classes.add(c),
          remove: c => classes.delete(c),
          toggle: (c, f) => (f === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : f ? classes.add(c) : classes.delete(c)),
          contains: c => classes.has(c),
        },
        get className() { return [...classes].join(" "); },
        set className(v) { classes.clear(); for (const c of String(v || "").trim().split(/\s+/)) if (c) classes.add(c); },
        setAttribute: (k, v) => attrs.set(k, String(v)),
        getAttribute: k => (attrs.has(k) ? attrs.get(k) : null),
        remove: () => {},
        focus: () => {},
        blur: () => {},
        replaceChildren: () => { el.children = []; },
        prepend: (...nodes) => { for (const n of nodes) if (n && typeof n === "object") el.children.unshift(n); },
        querySelector: () => null,
        querySelectorAll: () => [],
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 880, height: 140, right: 880, bottom: 140 }),
        append: (...nodes) => { for (const n of nodes) if (n && typeof n === "object") el.children.push(n); },
        appendChild: n => { if (n && typeof n === "object") el.children.push(n); return n; },
        addEventListener: (ev, fn) => el._listeners.push({ ev, fn }),
        removeEventListener: (ev, fn) => { el._listeners = el._listeners.filter(l => !(l.ev === ev && l.fn === fn)); },
        click() { if (typeof el.onclick === "function") el.onclick(); },
      };
      return el;
    };
    const collectAll = (root, out = []) => {
      for (const ch of root?.children || []) {
        out.push(ch);
        collectAll(ch, out);
      }
      return out;
    };
    const host88 = makeDomNode("div");
    let jumpOpened59 = 0, ctlPlayCount59 = 0, ctlPauseCount59 = 0;
    ctx.openJump = () => { jumpOpened59++; };
    p59.ctl.play = () => { ctlPlayCount59++; };
    p59.ctl.pause = () => { ctlPauseCount59++; };

    const blobDownloads = [];
    p59.URL.createObjectURL = b => { blobDownloads.push(b); return "blob:dayamp-p59-test"; };
    p59.URL.revokeObjectURL = () => {};

    const dispatchDocKey59 = (type, init = {}) => {
      let stoppedImm = false;
      const ev = {
        type, target: {}, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, repeat: false,
        ...init,
        preventDefault() {},
        stopPropagation() {},
        stopImmediatePropagation() { stoppedImm = true; },
      };
      const caps = ctx.__bootDocListeners.filter(l => l.ev === type && l.cap);
      const bubs = ctx.__bootDocListeners.filter(l => l.ev === type && !l.cap);
      for (const l of [...caps, ...bubs]) {
        l.fn(ev);
        if (stoppedImm) break;
      }
    };

    ctx.document.createElement = makeDomNode;
    ctx.document.querySelectorAll = sel => {
      if (sel.includes(".vp_k[data-m=")) {
        const out = [];
        for (const mMatch of sel.matchAll(/data-m="(\d+)"/g)) {
          const mm = mMatch[1];
          for (const k of host88.children) if (k.dataset?.m === mm) out.push(k);
        }
        return out;
      }
      if (sel.includes("#vp_keys .vp_k") || sel.includes("#vp_st_keys .vp_k")) return host88.children;
      return origQSA59(sel);
    };

    try {
      // (a) Shortcut leak fix through real document listener ordering (capture VP + bubble spotify-api)
      p59.virtualPianoOpen();
      assert.strictEqual(p59.vpSt.open, true);
      p59.S.playing = false;
      dispatchDocKey59("keydown", { key: "j", code: "KeyJ" });
      dispatchDocKey59("keydown", { key: "J", code: "KeyJ", shiftKey: true });
      dispatchDocKey59("keydown", { key: "j", code: "KeyJ", repeat: true });
      dispatchDocKey59("keydown", { key: " ", code: "Space" });
      dispatchDocKey59("keydown", { key: " ", code: "Space", repeat: true });
      dispatchDocKey59("keyup", { key: "j", code: "KeyJ" });
      dispatchDocKey59("keyup", { key: " ", code: "Space" });
      assert.strictEqual(jumpOpened59, 0, "j/J/repeat j must never trigger openJump while Piano Studio is open");
      assert.strictEqual(ctlPlayCount59 + ctlPauseCount59, 0, "Space/repeat Space must never toggle Spotify while Piano Studio is open");

      // Also verify spotify-api guard protects when VP capture fails to match (e.g. non-note key or after Stage entry)
      p59.vpSetStage(true);
      dispatchDocKey59("keydown", { key: "j", code: "KeyJ" });
      dispatchDocKey59("keydown", { key: " ", code: "Space" });
      dispatchDocKey59("keyup", { key: " ", code: "Space" });
      assert.strictEqual(jumpOpened59, 0, "j must remain blocked in Stage");
      assert.strictEqual(ctlPlayCount59 + ctlPauseCount59, 0, "Space must remain blocked in Stage");
      p59.vpSetStage(false);
      ctx.$("#cl").onclick();
      assert.strictEqual(p59.vpSt.open, false);

      // Once Piano is closed, normal j / Space hotkeys must work again
      dispatchDocKey59("keydown", { key: "j", code: "KeyJ" });
      dispatchDocKey59("keydown", { key: " ", code: "Space" });
      assert.strictEqual(jumpOpened59, 1, "j must work normally after Piano closes");
      assert.strictEqual(ctlPlayCount59, 1, "Space must play normally after Piano closes");

      // (b) 88-key range (21..108): 52 white + 36 black, vpPulseKey(21/108), vpDrawRoll without fold, transpose & stereo pan, auto-88 load
      const col88 = p59.vpBuildDeck(host88, () => {}, () => {}, "88");
      assert.strictEqual(host88.classList.contains("vp_88"), true, "vpBuildDeck('88') must toggle .vp_88");
      assert.strictEqual(host88.children.length, 88, "88-key deck must render 88 keys");
      assert.strictEqual(host88.children.filter(k => k.classList.contains("vp_w")).length, 52, "88-key deck must have 52 white keys");
      assert.strictEqual(host88.children.filter(k => k.classList.contains("vp_b")).length, 36, "88-key deck must have 36 black keys");
      assert.strictEqual(col88.has(21) && col88.has(108), true, "88-key colOf must span A0 (21) to C8 (108)");
      assert.strictEqual(col88.has(20) || col88.has(109), false);

      p59.vpPulseKey(21, 180);
      assert.strictEqual(host88.children.find(k => k.dataset.m === "21").classList.contains("on"), true, "A0 key must light on vpPulseKey(21)");
      p59.vpPulseKey(108, 180);
      assert.strictEqual(host88.children.find(k => k.dataset.m === "108").classList.contains("on"), true, "C8 key must light on vpPulseKey(108)");

      const rects88 = [];
      const recCanvas = {
        width: 880, height: 140, clientWidth: 880, clientHeight: 140,
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 880, height: 140, right: 880, bottom: 140 }),
        getContext: () => ({
          clearRect() {}, fillRect(x, y, w, h) { rects88.push({ fill: this.fillStyle, x, y, w, h }); },
          beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, arc() {}, fill() {}, roundRect(x, y, w, h) { rects88.push({ fill: this.fillStyle, x, y, w, h }); },
          createLinearGradient: () => ({ addColorStop() {} }),
          createRadialGradient: () => ({ addColorStop() {} }),
        }),
      };
      p59.vpSt.timeline = { format: 0, ppq: 480, tracks: 1, title: "88-Key Test", bpm: 120, dur: 4, notes: [{ t: 0.5, d: 0.5, m: 21, v: 0.8, ch: 0 }, { t: 0.5, d: 0.5, m: 108, v: 0.8, ch: 0 }] };
      p59.midiPl.offset = 0; p59.midiPl.playing = false; p59.vpSt.practice = false;
      p59.vpDrawRoll(recCanvas, col88);
      const a0Note = rects88.find(r => r.fill === "#38f5ff" && r.x < 12);
      const c8Note = rects88.find(r => r.fill === "#38f5ff" && r.x > 850);
      assert(a0Note, "vpDrawRoll must plot A0 (21) at far-left lane without folding");
      assert(c8Note, "vpDrawRoll must plot C8 (108) at far-right lane without folding");

      // Transpose down reaches MIDI 24 (C1), up reaches 108 (C8)
      p59.vpSt.transpose = -12;
      p59.vpNoteDown(36, true);
      assert.strictEqual(p59.vpSt.active.has(24), true, "transpose -12 from 36 must hit MIDI 24");
      p59.vpNoteUp(36, true);
      p59.vpSt.transpose = 12;
      p59.vpNoteDown(96, true);
      assert.strictEqual(p59.vpSt.active.has(108), true, "transpose +12 from 96 must hit MIDI 108");
      p59.vpNoteUp(96, true);
      p59.vpSt.transpose = 0;

      // Stereo pan across 21..108 routed via shared bus panSlots
      panTargets59.length = 0;
      ctx.midiSpawnNote(21, 0.8, 0);
      ctx.midiSpawnNote(108, 0.8, 0);
      assert(recordedPans.length >= 2 && panTargets59.length >= 2);
      assert(Math.abs(panTargets59[0].value - (-0.45)) < 1e-6, `pan at MIDI 21 expected -0.45, got ${panTargets59[0].value}`);
      assert(Math.abs(panTargets59[panTargets59.length - 1].value - 0.45) < 1e-6, `pan at MIDI 108 expected +0.45, got ${panTargets59[panTargets59.length - 1].value}`);
      ctx.midiReleaseAll();

      // Auto-88 when loaded MIDI uses notes outside 36..96
      p59.vpSt.full88 = false;
      p59.vpApplyTimeline({ format: 0, ppq: 480, tracks: 1, title: "Wide", bpm: 110, dur: 2, notes: [{ t: 0, d: 0.5, m: 24, v: 0.8, ch: 0 }] });
      assert.strictEqual(p59.vpSt.full88, true, "vpApplyTimeline must auto-switch to 88-key when notes < 36 or > 96");

      // (c) Numeric BPM + live no-jump midiSetTempo + reset + seamless Studio<->Stage toggle
      const tlPlay = { format: 0, ppq: 480, tracks: 1, title: "Tempo Song", bpm: 120, dur: 12, notes: [{ t: 0, d: 0.5, m: 60, v: 0.8, ch: 0 }, { t: 4, d: 0.5, m: 64, v: 0.8, ch: 0 }, { t: 8, d: 0.5, m: 67, v: 0.8, ch: 0 }] };
      p59.vpApplyTimeline(tlPlay);
      assert.strictEqual(p59.vpSt.origBpm, 120);
      assert.strictEqual(p59.vpSt.bpm, 120);
      fakeAcNow = 10.0;
      p59.midiStart(tlPlay, { tempo: 1.0, offset: 0 });
      fakeAcNow = 12.0; // elapsed = 2.0s
      assert(Math.abs(p59.midiPosSec() - 2.0) < 1e-6);
      assert.strictEqual(p59.vpSetBpm(168), 168);
      assert(Math.abs(p59.vpSt.tempo - 1.4) < 1e-6 && Math.abs(p59.midiPl.tempo - 1.4) < 1e-6);
      assert(Math.abs(p59.midiPosSec() - 2.0) < 1e-6, "live BPM change must not jump midiPosSec()");
      fakeAcNow = 13.0; // +1s at 1.4x = 3.4s
      assert(Math.abs(p59.midiPosSec() - 3.4) < 1e-6);
      assert.strictEqual(ctx.$("#vp_bpm").value, "168");
      assert.strictEqual(readJs("virtual-piano.js").includes('id="vp_tmp"'), false, "#vp_tmp range slider removed in favor of numeric stepper");
      ctx.$("#vp_bpm_dn")?.onclick?.();
      assert.strictEqual(p59.vpSt.bpm, 163, "BPM stepper minus steps down by 5");
      ctx.$("#vp_bpm_up")?.onclick?.();
      assert.strictEqual(p59.vpSt.bpm, 168, "BPM stepper plus steps up by 5");

      // Seamless Stage -> Studio (direct Stage entry !vpSt.open) preserves playback, position, patch, sustain, bpm, full88
      p59.vpSt.open = false;
      p59.vpSt.patch = 2;
      p59.midiPl.patch = 2;
      p59.vpSt.sustain = true;
      p59.vpSetStage(true);
      assert.strictEqual(ctx.$("#vp_st_bpm").value, "168");
      ctx.$("#vp_st_bpm_dn")?.onclick?.();
      assert.strictEqual(p59.vpSt.bpm, 163, "Stage BPM stepper minus steps down by 5");
      ctx.$("#vp_st_bpm_up")?.onclick?.();
      assert.strictEqual(p59.vpSt.bpm, 168, "Stage BPM stepper plus steps up by 5");
      assert.strictEqual(p59.midiPl.playing, true);
      assert(p59.midiPosSec() >= 3.39);
      p59.vpSwitchToStudio();
      assert.strictEqual(p59.vpSt.stage, false, "vpSwitchToStudio exits stage");
      assert.strictEqual(p59.vpSt.open, true, "vpSwitchToStudio opens Studio");
      assert.strictEqual(p59.midiPl.playing, true, "vpSwitchToStudio keeps playback running");
      assert(p59.midiPosSec() >= 3.39, "vpSwitchToStudio keeps playback position");
      assert.strictEqual(p59.vpSt.patch, 2);
      assert.strictEqual(p59.vpSt.sustain, true);
      assert.strictEqual(p59.vpSt.bpm, 168);
      assert.strictEqual(p59.vpSt.full88, true);

      p59.vpResetBpm();
      assert.strictEqual(p59.vpSt.bpm, 120);
      assert(Math.abs(p59.vpSt.tempo - 1.0) < 1e-6);

      // (d) Timeline scrubber, vpFmtTime, Practice sync & canvas drag-seek + cleanup
      assert.strictEqual(p59.vpFmtTime(0), "00:00");
      assert.strictEqual(p59.vpFmtTime(125.9), "02:05");
      assert.strictEqual(p59.vpFmtTime(-4), "00:00");
      p59.vpSt.practice = true;
      p59.vpSeekSec(4.1);
      assert.strictEqual(p59.vpSt.pracIdx, 2, "vpSeekSec(4.1) advances Practice target to index 2 (t=8s)");
      assert.strictEqual(ctx.$("#vp_t_cur").textContent, "00:04");
      assert.strictEqual(ctx.$("#vp_t_dur").textContent, "00:12");
      p59.vpSt.practice = false;

      const cvListeners = {};
      const fakeRollCv = {
        clientHeight: 140, height: 140,
        addEventListener: (ev, fn) => { cvListeners[ev] = fn; },
        removeEventListener: (ev, fn) => { if (cvListeners[ev] === fn) delete cvListeners[ev]; },
      };
      p59.vpBindRollScrub(fakeRollCv);
      const winCountBeforeDrag = ctx.__bootWinListeners.length;
      p59.vpSeekSec(3.0);
      cvListeners.pointerdown({ pointerId: 9, pointerType: "mouse", button: 0, clientY: 20, preventDefault() {} });
      assert(ctx.__bootWinListeners.length > winCountBeforeDrag, "pointerdown attaches window drag listeners");
      for (const l of ctx.__bootWinListeners.filter(x => x.ev === "pointermove")) l.fn({ pointerId: 9, clientY: 98 });
      assert(p59.midiPosSec() > 4.5, `vertical roll drag must seek forward from 3.0s, got ${p59.midiPosSec()}`);
      for (const l of ctx.__bootWinListeners.filter(x => x.ev === "pointerup")) l.fn({ pointerId: 9 });
      assert.strictEqual(ctx.__bootWinListeners.length, winCountBeforeDrag, "pointerup detaches window drag listeners");
      p59.vpClearRollScrub();

      // (e) IndexedDB MIDI Library full CRUD + zero fetch + ObjectURL download + textContent drawer
      fetchCount59 = 0;
      blobDownloads.length = 0;
      const smfBytes = p59.midiBuildSmf({ bpm: 132, title: "LibTune", notes: [{ m: 60, beat: 0, dur: 1, v: 0.8 }, { m: 64, beat: 1, dur: 1, v: 0.8 }] });
      const saved59 = await p59.midiLibSave(smfBytes, { filename: "LibTune.mid", name: "LibTune.mid" });
      assert(saved59 && saved59.entry && saved59.entry.id);
      const list1 = await p59.midiLibList();
      assert.strictEqual(list1.length, 1);
      assert.strictEqual(list1[0].name, "LibTune.mid");
      const loaded59 = await p59.midiLibLoad(saved59.entry.id);
      assert.strictEqual(loaded59.parsed.notes.length, 2);
      const ren59 = await p59.midiLibRename(saved59.entry.id, "RenamedTune.mid");
      assert.strictEqual(ren59.name, "RenamedTune.mid");
      await p59.midiLibExport(saved59.entry.id);
      assert.strictEqual(blobDownloads.length, 1, "midiLibExport must trigger local Blob ObjectURL download");

      const libListEl = makeDomNode("div");
      const libMsgEl = makeDomNode("div");
      const libQuotaEl = makeDomNode("span");
      const origQS59 = ctx.document.querySelector;
      ctx.document.querySelector = sel => (sel === "#vp_lib_list" ? libListEl : sel === "#vp_lib_msg" ? libMsgEl : sel === "#vp_lib_quota" ? libQuotaEl : origQS59(sel));
      try {
        await p59.vpRenderMidiLibrary();
        const nodes59 = collectAll(libListEl);
        const nameBtn59 = nodes59.find(n => n.className === "vp_lib_name");
        assert(nameBtn59 && nameBtn59.textContent === "RenamedTune.mid");
        assert.strictEqual(nameBtn59.innerHTML, "", "MIDI library drawer must use textContent only");
      } finally {
        ctx.document.querySelector = origQS59;
      }

      await p59.midiLibDelete(saved59.entry.id);
      assert.strictEqual((await p59.midiLibList()).length, 0);
      assert.strictEqual(fetchCount59, 0, "MIDI library operations must never make network fetch calls");

      p59.midiStop();
      p59.vpSt.full88 = false;
      p59.vpSt.sustain = false;
      ctx.$("#cl").onclick();
    } finally {
      p59.vpClearRollScrub();
      p59.midiStop();
      p59.vpSt.open = false;
      p59.vpSt.stage = false;
      p59.vpSt.full88 = false;
      p59.vpSt.sustain = false;
      ctx.document.querySelectorAll = origQSA59;
      ctx.document.createElement = origCE59;
      ctx.AudioContext = origAC59;
      ctx.__prevAc59 = prevAc59; ctx.__prevBus59 = prevBus59;
      vm.runInContext("ac = __prevAc59; midiPl.bus = __prevBus59; delete globalThis.__prevAc59; delete globalThis.__prevBus59;", ctx);
      ctx.kvDb = origKV59;
      ctx.fetch = origFetch59;
      ctx.openJump = origOpenJump59;
      ctx.performance.now = origPerfNow59;
      p59.ctl.play = origCtlPlay59;
      p59.ctl.pause = origCtlPause59;
      p59.URL.createObjectURL = origUrlCreate59;
      p59.URL.revokeObjectURL = origUrlRevoke59;
    }
  }

  // Pass 60: Excel-style Alt KeyTips (sng in TIP_WINS, modal/select/input/stage/menu indexing, 2-char Y/Z chords, shutBy immunity) & full keyboard menu navigation + breadcrumbs
  {
    const p60 = getLex(ctx, [
      "TIP_WINS", "tips", "menuNow", "vis", "sng", "vpSt", "DEMO_RIDE_STATE",
      "showMenu", "menuClose", "menuSetActive", "openMenu", "tipDraw", "tipKey", "tipClose",
      "tipDetectScope", "tipQueryControls", "tipAssignKeys", "tipActivateEl", "showWin",
      "setSingStage", "vpSetStage", "demoRideStart", "demoRideStop", "openSettings",
      "virtualPianoOpen", "closeSetupModal"
    ]);
    const origQS60 = ctx.document.querySelector;
    const origQSA60 = ctx.document.querySelectorAll;
    const origGetId60 = ctx.document.getElementById;
    const origCE60 = ctx.document.createElement;
    const origCS60 = ctx.getComputedStyle;
    const origPerf60 = ctx.performance.now;
    const origRAF60 = ctx.requestAnimationFrame;
    const origMouseEv60 = ctx.MouseEvent;

    let fakeNow60 = 2000;
    ctx.performance.now = () => fakeNow60;
    ctx.requestAnimationFrame = () => 0;
    ctx.MouseEvent = class MockMouseEvent60 {
      constructor(type, init = {}) {
        this.type = type;
        Object.assign(this, init);
      }
      stopPropagation() {}
      preventDefault() {}
    };

    const mkNode60 = (tag = "DIV", opts = {}) => {
      const classes = new Set((opts.cls || "").split(/\s+/).filter(Boolean));
      const attrs = new Map(Object.entries(opts.attrs || {}));
      const styleObj = { display: opts.display || "", left: "", top: "", visibility: "", pointerEvents: "", setProperty() {}, removeProperty() {}, getPropertyValue: () => "" };
      let rect = opts.rect || { left: 24, top: 24, width: 120, height: 22, right: 144, bottom: 46 };
      const node = {
        tagName: String(tag).toUpperCase(),
        id: opts.id || "",
        type: opts.type || "",
        title: opts.title || "",
        placeholder: opts.placeholder || "",
        value: opts.value || "",
        disabled: !!opts.disabled,
        hidden: !!opts.hidden,
        isConnected: true,
        selectedIndex: opts.selectedIndex ?? 0,
        options: opts.options || [],
        textContent: opts.textContent || "",
        innerHTML: "",
        offsetWidth: opts.offsetWidth ?? 280,
        offsetHeight: opts.offsetHeight ?? 300,
        dataset: { ...(opts.dataset || {}) },
        style: styleObj,
        children: [],
        parentElement: null,
        _scrolls: [],
        _focusCount: 0,
        _selectCount: 0,
        _pickerCount: 0,
        _clicks: 0,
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
        setRect: r => { rect = r; },
        append: (...xs) => { for (const x of xs) if (x && typeof x === "object") { x.parentElement = node; node.children.push(x); } },
        appendChild: x => { if (x && typeof x === "object") { x.parentElement = node; node.children.push(x); } return x; },
        prepend: (...xs) => { for (let i = xs.length - 1; i >= 0; i--) { const x = xs[i]; if (x && typeof x === "object") { x.parentElement = node; node.children.unshift(x); } } },
        replaceChildren: (...xs) => { node.children = []; node.append(...xs); },
        remove: () => { if (node.parentElement) node.parentElement.children = node.parentElement.children.filter(c => c !== node); node.parentElement = null; },
        contains: other => {
          let cur = other;
          while (cur) { if (cur === node) return true; cur = cur.parentElement; }
          return false;
        },
        closest: sel => {
          let cur = node;
          while (cur) {
            if (sel === "#menu" && cur.id === "menu") return cur;
            if (sel === "#wl_piano" && cur.id === "wl_piano") return cur;
            if (sel === "[id]" && cur.id) return cur;
            if (sel === "[hidden],[inert]" && (cur.hidden || cur.hasAttribute?.("inert"))) return cur;
            if (sel === ".tabs,#pg_stage_bar" && (cur.classList?.contains("tabs") || cur.id === "pg_stage_bar")) return cur;
            cur = cur.parentElement;
          }
          return null;
        },
        querySelector: sel => node.querySelectorAll(sel)[0] || null,
        querySelectorAll: sel => {
          const res = [];
          const wantSel = String(sel || "");
          const matchOne = el => {
            if (wantSel === ".vp_k") return el.classList?.contains("vp_k");
            if (wantSel.includes(".tog")) {
              if (el.classList?.contains("tog") || el.classList?.contains("tr") || el.classList?.contains("tbtn") || el.classList?.contains("oicchip") || el.classList?.contains("dx")) return true;
              if (["BUTTON", "SELECT", "TEXTAREA", "SUMMARY"].includes(el.tagName)) return true;
              if (el.tagName === "INPUT" && el.type !== "hidden") return true;
              if (el.tagName === "A" && el.hasAttribute("href")) return true;
              if (el.getAttribute("role") === "button") return true;
              if (el.tagName === "SPAN" && el.parentElement?.id === "clutter") return true;
            }
            return false;
          };
          const walk = cur => {
            for (const ch of cur.children || []) {
              if (matchOne(ch)) res.push(ch);
              walk(ch);
            }
          };
          walk(node);
          return res;
        },
        scrollIntoView: o => { node._scrolls.push(o); },
        focus: () => { node._focusCount++; ctx.document.activeElement = node; },
        select: () => { node._selectCount++; },
        showPicker: () => { node._pickerCount++; },
        blur: () => {},
        click: () => { node._clicks++; node.onclick?.({ currentTarget: node, clientX: rect.left + 5, clientY: rect.top + 5, stopPropagation() {} }); },
        dispatchEvent: ev => {
          if (ev?.type === "click") { node._clicks++; node.onclick?.(ev); }
          return true;
        },
      };
      if (typeof ctx.Element === "function") Object.setPrototypeOf(node, ctx.Element.prototype);
      return node;
    };

    const menuNode = mkNode60("DIV", { id: "menu", display: "none", rect: { left: 20, top: 20, width: 300, height: 340, right: 320, bottom: 360 } });
    const tipsNode = mkNode60("DIV", { id: "tips" });
    const setupNode = mkNode60("DIV", { id: "setup" });
    const setupH = mkNode60("DIV", { cls: "h", textContent: "Modal Title" });
    const setupDlg = mkNode60("DIV", { cls: "dlg" });
    const setupBody = mkNode60("DIV", { id: "setupBody" });
    setupDlg.append(setupH, setupBody);
    setupNode.append(setupDlg);
    const mainWin = mkNode60("DIV", { id: "main" });
    const mainTb = mkNode60("DIV", { cls: "tb" });
    const mOptBtn = mkNode60("SPAN", { id: "m_opt", cls: "tbtn", title: "Menu" });
    mainWin.append(mainTb, mOptBtn);
    const sngWin = mkNode60("DIV", { id: "sng" });
    const sngTb = mkNode60("DIV", { cls: "tb" });
    const sngMenuBtn = mkNode60("DIV", { id: "s_menu", cls: "tog", textContent: "Menu", title: "Sing options" });
    sngWin.append(sngTb, sngMenuBtn);
    const tvHud = mkNode60("DIV", { id: "tvhud" });
    const tvExitBtn = mkNode60("BUTTON", { id: "tv_exit", textContent: "Exit TV" });
    tvHud.append(tvExitBtn);
    const vpStageLayer = mkNode60("DIV", { id: "vp_stage_layer" });
    const vpStBar = mkNode60("DIV", { cls: "vp_st_bar" });
    const vpStExit = mkNode60("BUTTON", { id: "vp_st_exit", textContent: "Exit" });
    const vpKeyIgnored = mkNode60("BUTTON", { cls: "vp_k", textContent: "C4" });
    vpStBar.append(vpStExit);
    vpStageLayer.append(vpStBar, vpKeyIgnored);
    const sngOv = mkNode60("DIV", { id: "sngov" });
    const sngStExit = mkNode60("BUTTON", { id: "sng_st_exit", textContent: "Exit Sing" });
    sngOv.append(sngStExit);
    const fsHud = mkNode60("DIV", { id: "fs_hud" });
    const fsNextBtn = mkNode60("BUTTON", { id: "fs_next", textContent: "Next" });
    fsHud.append(fsNextBtn);

    const bySel60 = new Map([
      ["#menu", menuNode], ["#tips", tipsNode], ["#setup", setupNode], ["#setup .h", setupH],
      ["#setup .dlg", setupDlg], ["#setupBody", setupBody], ["#main", mainWin], ["#main .tb", mainTb],
      ["#m_opt", mOptBtn], ["#sng", sngWin], ["#sng .tb", sngTb], ["#s_menu", sngMenuBtn],
      ["#tvhud", tvHud], ["#vp_stage_layer", vpStageLayer], ["#vp_stage_layer .vp_st_bar", vpStBar],
      ["#sngov", sngOv], ["#fs_hud", fsHud]
    ]);
    ctx.document.createElement = tag => mkNode60(tag);
    ctx.document.querySelector = sel => bySel60.get(sel) || origQS60(sel);
    ctx.document.querySelectorAll = sel => {
      if (sel === "#menu .mi" || sel === ".mbread") return [];
      return origQSA60(sel);
    };
    ctx.document.getElementById = id => bySel60.get("#" + id) || origGetId60(id);
    ctx.getComputedStyle = el => ({
      display: el?.style?.display === "none" ? "none" : "block",
      visibility: el?.style?.visibility || "visible",
      pointerEvents: el?.style?.pointerEvents || "auto",
      getPropertyValue: () => "",
    });

    const dispatchWinKey60 = (type, init = {}) => {
      let stoppedImm = false;
      const ev = {
        type, target: {}, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, repeat: false,
        ...init,
        preventDefault() {},
        stopPropagation() {},
        stopImmediatePropagation() { stoppedImm = true; },
      };
      const caps = ctx.__bootWinListeners.filter(l => l.ev === type && l.cap);
      const bubs = ctx.__bootWinListeners.filter(l => l.ev === type && !l.cap);
      for (const l of [...caps, ...bubs]) {
        l.fn(ev);
        if (stoppedImm) break;
      }
    };
    const dispatchPointerDown60 = target => {
      const ev = { type: "pointerdown", target, preventDefault() {}, stopPropagation() {} };
      for (const l of ctx.__bootWinListeners.filter(l => l.ev === "pointerdown" && l.cap)) l.fn(ev);
      for (const l of ctx.__bootDocListeners.filter(l => l.ev === "pointerdown")) l.fn(ev);
      for (const l of ctx.__bootWinListeners.filter(l => l.ev === "pointerdown" && !l.cap)) l.fn(ev);
    };

    try {
      // (a) TIP_WINS includes sng -> "I" and tipDraw lists it in closed/open windows
      assert.strictEqual(p60.TIP_WINS.sng, "I", "TIP_WINS must assign 'I' to sng");
      p60.vis.sng = false;
      p60.tipClose();
      dispatchWinKey60("keydown", { key: "Alt" });
      dispatchWinKey60("keyup", { key: "Alt" });
      assert.strictEqual(p60.tips.on, true, "Alt tap must open KeyTips");
      assert.strictEqual(p60.tips.scope, "wins");
      assert.strictEqual(p60.tips.map.get("I")?.id, "sng");
      const barWin = tipsNode.children.find(c => c.classList?.contains("bar"));
      assert(barWin && barWin.textContent.includes("I SNG"), `closed sng must appear in KeyTips bar: ${barWin?.textContent}`);
      dispatchWinKey60("keydown", { key: "i" });
      assert.strictEqual(p60.vis.sng, true, "pressing 'I' opens #sng window");
      assert.strictEqual(p60.tips.win, "sng", "pressing 'I' drills KeyTips into sng controls");
      p60.tipClose();

      // (b) Full keyboard menu traversal, nested breadcrumbs, Back focus restoration, stay:true & single-key activation
      let stayCount60 = 0, leafHits60 = 0;
      const rootItems60 = [
        { hd: "ROOT" },
        { label: "First Leaf", fn: () => { leafHits60++; } },
        {
          sub: "Tools",
          items: [
            { label: "Stay Option", stay: true, fn: () => { stayCount60++; } },
            {
              sub: "Deep Lab",
              items: [{ label: "Execute Probe", fn: () => { leafHits60 += 10; } }],
            },
          ],
        },
        { label: "Last Leaf", fn: () => { leafHits60 += 100; } },
      ];
      p60.showMenu({ currentTarget: mOptBtn, clientX: 25, clientY: 30, stopPropagation() {} }, rootItems60);
      assert.strictEqual(menuNode.style.display, "block");
      assert.strictEqual(p60.menuNow.rows.length, 3);
      assert.strictEqual(p60.menuNow.idx, 0);
      assert.strictEqual(p60.menuNow.rows[0].classList.contains("active"), true);
      assert.strictEqual(p60.menuNow.rows[0].getAttribute("aria-selected"), "true");

      // ArrowRight on leaf is a clean no-op
      dispatchWinKey60("keydown", { key: "ArrowRight" });
      assert.strictEqual(p60.menuNow.path.length, 1);

      // Wrap up -> End -> Home -> Down to Tools -> drill right
      dispatchWinKey60("keydown", { key: "ArrowUp" });
      assert.strictEqual(p60.menuNow.idx, 2, "ArrowUp from 0 wraps to last row");
      dispatchWinKey60("keydown", { key: "Home" });
      assert.strictEqual(p60.menuNow.idx, 0, "Home selects row 0");
      dispatchWinKey60("keydown", { key: "End" });
      assert.strictEqual(p60.menuNow.idx, 2, "End selects last row");
      dispatchWinKey60("keydown", { key: "ArrowUp" });
      assert.strictEqual(p60.menuNow.idx, 1, "selects Tools submenu row");
      assert(p60.menuNow.rows[1]._scrolls.length > 0, "menuSetActive scrolls active row into view");
      dispatchWinKey60("keydown", { key: "ArrowRight" });
      assert.deepStrictEqual(JSON.parse(JSON.stringify(p60.menuNow.path)), ["ROOT", "Tools"]);
      assert.strictEqual(p60.menuNow.idx, 1, "submenu defaults active row past Back button");
      const bread1 = menuNode.children.find(c => c.classList?.contains("mbread"));
      assert(bread1 && bread1.children.some(c => c.classList?.contains("mb_seg") && c.textContent === "ROOT"));

      // Enter on stay:true keeps menu open and preserves idx
      dispatchWinKey60("keydown", { key: "Enter" });
      assert.strictEqual(stayCount60, 1);
      assert.strictEqual(menuNode.style.display, "block");
      assert.strictEqual(p60.menuNow.idx, 1, "stay:true keeps focus on same row");

      // Drill to depth 3 ("Deep Lab"), click root breadcrumb to jump all the way back
      dispatchWinKey60("keydown", { key: "ArrowDown" });
      dispatchWinKey60("keydown", { key: "ArrowRight" });
      assert.deepStrictEqual(JSON.parse(JSON.stringify(p60.menuNow.path)), ["ROOT", "Tools", "Deep Lab"]);
      const bread2 = menuNode.children.find(c => c.classList?.contains("mbread"));
      const rootCrumb = bread2.children.find(c => c.classList?.contains("mb_seg") && c.textContent === "ROOT");
      rootCrumb.click();
      assert.deepStrictEqual(JSON.parse(JSON.stringify(p60.menuNow.path)), ["ROOT"]);
      assert.strictEqual(p60.menuNow.idx, 1, "breadcrumb jump restores focus onto Tools row");

      // Drill back into Tools and test ArrowLeft returning focus to Tools, then Esc closing menu
      dispatchWinKey60("keydown", { key: "ArrowRight" });
      assert.deepStrictEqual(JSON.parse(JSON.stringify(p60.menuNow.path)), ["ROOT", "Tools"]);
      dispatchWinKey60("keydown", { key: "ArrowLeft" });
      assert.deepStrictEqual(JSON.parse(JSON.stringify(p60.menuNow.path)), ["ROOT"]);
      assert.strictEqual(p60.menuNow.idx, 1, "ArrowLeft returns focus to submenu trigger");
      dispatchWinKey60("keydown", { key: "Escape" });
      assert.strictEqual(menuNode.style.display, "none");

      // (c) shutBy immunity: mouse pointerdown on #m_opt blocks immediate mouse re-open, NEVER blocks KeyTip Alt->O or KeyTip button click
      p60.showMenu({ currentTarget: mOptBtn, clientX: 20, clientY: 20, stopPropagation() {} }, rootItems60);
      dispatchPointerDown60(mOptBtn);
      assert.strictEqual(menuNode.style.display, "none");
      assert.strictEqual(p60.menuNow.shutBy, mOptBtn);
      // Mouse click within 600ms IS blocked (normal toggle-off)
      p60.showMenu({ currentTarget: mOptBtn, clientX: 20, clientY: 20, stopPropagation() {} }, rootItems60);
      assert.strictEqual(menuNode.style.display, "none", "mouse toggle-off via shutBy still works");
      // Now re-open and close via pointerdown on #m_opt, then immediately trigger Alt -> O and KeyTip #m_opt click
      p60.showMenu({ currentTarget: mOptBtn, clientX: 20, clientY: 20, stopPropagation() {} }, rootItems60);
      dispatchPointerDown60(mOptBtn);
      fakeNow60 += 50;
      dispatchWinKey60("keydown", { key: "Alt" });
      dispatchWinKey60("keyup", { key: "Alt" });
      dispatchWinKey60("keydown", { key: "o" });
      assert.strictEqual(menuNode.style.display, "block", "Alt -> O must bypass shutBy and open main menu");
      assert.strictEqual(p60.tips.on, true);
      assert.strictEqual(p60.tips.scope, "menu");
      assert(p60.tips.map.size > 0, "menu KeyTip badges drawn when menu opened via Alt->O");
      p60.menuClose();

      // KeyTip click on #m_opt even right after pointerdown shutBy
      mOptBtn.onclick = ev => p60.showMenu(ev, rootItems60);
      p60.showMenu({ currentTarget: mOptBtn, clientX: 20, clientY: 20, stopPropagation() {} }, rootItems60);
      dispatchPointerDown60(mOptBtn);
      fakeNow60 += 20;
      p60.tips.on = true; p60.tips.scope = "wins"; p60.tips.win = "main";
      p60.tipActivateEl(mOptBtn);
      assert.strictEqual(menuNode.style.display, "block", "KeyTip click on #m_opt must never be blocked by shutBy");
      p60.menuClose();

      // (d) Modal KeyTips: inputs, selects, buttons, >36 control 2-char Y/Z chords
      setupNode.classList.add("show");
      const modInp = mkNode60("INPUT", { id: "mod_q", type: "text", placeholder: "Query" });
      const modSel = mkNode60("SELECT", { id: "mod_sel", title: "Voice", options: [{ textContent: "Grand" }], selectedIndex: 0 });
      const modBtn = mkNode60("BUTTON", { id: "cl", textContent: "Close" });
      const extraBtns = Array.from({ length: 39 }, (_, i) => mkNode60("BUTTON", { id: `eb_${i}`, textContent: `Btn ${i}` }));
      setupBody.replaceChildren(modInp, modSel, modBtn, ...extraBtns);
      p60.tips.on = true; p60.tipDraw();
      assert.strictEqual(p60.tips.scope, "modal");
      assert.strictEqual(p60.tips.prefixes.has("Y"), true, ">36 modal controls must allocate Y chord prefix");
      const selEntry = [...p60.tips.map.entries()].find(([, it]) => it.el === modSel);
      const inpEntry = [...p60.tips.map.entries()].find(([, it]) => it.el === modInp);
      assert(selEntry && selEntry[0].length === 1, "prioritized <select> gets 1-char KeyTip");
      assert(inpEntry && inpEntry[0].length === 1, "prioritized <input> gets 1-char KeyTip");
      p60.tipKey(selEntry[0]);
      assert.strictEqual(modSel._focusCount, 1, "<select> KeyTip focuses select");
      assert.strictEqual(modSel._pickerCount, 1, "<select> KeyTip triggers showPicker when present");

      // Verify chord prefix step: press Y, then second char clicks extraBtn
      p60.tips.on = true; p60.tipDraw();
      const yEntry = [...p60.tips.map.entries()].find(([k]) => k.startsWith("Y"));
      assert(yEntry);
      p60.tipKey("Y");
      assert.strictEqual(p60.tips.prefix, "Y");
      p60.tipKey(yEntry[0][1]);
      assert.strictEqual(yEntry[1].el._clicks, 1, "2-char Y+key chord activates overflow button");
      assert.strictEqual(p60.tips.on, false);
      setupNode.classList.remove("show");

      // (e) Stage & TV & Fullscreen scopes + Capture-order Escape protection
      vm.runInContext("idle = true;", ctx);
      p60.tips.on = true; p60.tipDraw();
      assert.strictEqual(p60.tips.scope, "tv");
      assert(p60.tips.map.size >= 1 && [...p60.tips.map.values()].some(v => v.el === tvExitBtn));
      p60.tipClose();
      vm.runInContext("idle = false;", ctx);

      p60.vpSt.stage = true;
      p60.tips.on = true; p60.tipDraw();
      assert.strictEqual(p60.tips.scope, "vpstage");
      assert.strictEqual([...p60.tips.map.values()].some(v => v.el === vpKeyIgnored), false, ".vp_k piano keys must be skipped");
      assert.strictEqual([...p60.tips.map.values()].some(v => v.el === vpStExit), true);
      dispatchWinKey60("keydown", { key: "Escape" });
      assert.strictEqual(p60.tips.on, false, "Escape in Piano Stage closes KeyTips first");
      assert.strictEqual(p60.vpSt.stage, true, "Escape closing KeyTips must NOT exit Piano Stage");
      p60.vpSt.stage = false;

      p60.sng.stage = true;
      p60.tips.on = true; p60.tipDraw();
      assert.strictEqual(p60.tips.scope, "sngstage");
      dispatchWinKey60("keydown", { key: "Escape" });
      assert.strictEqual(p60.tips.on, false, "Escape in Sing Stage closes KeyTips first");
      assert.strictEqual(p60.sng.stage, true, "Escape closing KeyTips must NOT exit Sing Stage");
      p60.sng.stage = false;

      vm.runInContext("fill = true;", ctx);
      p60.tips.on = true; p60.tipDraw();
      assert.strictEqual(p60.tips.scope, "fill");
      assert([...p60.tips.map.values()].some(v => v.el === fsNextBtn));
      p60.tipClose();
      vm.runInContext("fill = false;", ctx);
    } finally {
      p60.menuClose();
      p60.tipClose();
      p60.vis.sng = false;
      p60.sng.stage = false;
      p60.vpSt.stage = false;
      setupNode.classList.remove("show");
      vm.runInContext("idle = false; fill = false;", ctx);
      ctx.document.querySelector = origQS60;
      ctx.document.querySelectorAll = origQSA60;
      ctx.document.getElementById = origGetId60;
      ctx.document.createElement = origCE60;
      ctx.getComputedStyle = origCS60;
      ctx.performance.now = origPerf60;
      ctx.requestAnimationFrame = origRAF60;
      ctx.MouseEvent = origMouseEv60;
    }
  }

  // Pass 61: Whose Line declutter, multi-verse stride arrangement, upgraded Hoedown sheet, canonical midilib:* integration & hotkey isolation
  {
    const p61 = getLex(ctx, [
      "whoselineStrideStep", "whoselineSortMidiItems", "whoselineMidiBeatState",
      "whoselineOpen", "VP_SHEETS", "vpParseSheet", "vpToTimeline",
      "midiBuildSmf", "midiLibSave", "midiLibList", "midiLibLoad", "midiLibDelete",
      "midiPl", "midiStop", "S", "ctl", "openJump", "bonusModalCleanup"
    ]);

    // (a) Pure stride step generator across 4 verse variations x 8 bars x 4 keys
    for (const root of [55, 48, 50, 53]) {
      const seenVars = new Set();
      for (let barIdx = 0; barIdx < 32; barIdx++) {
        for (let beatSub = 0; beatSub < 8; beatSub++) {
          const step = p61.whoselineStrideStep(barIdx, beatSub, root, 4);
          seenVars.add(step.verseVar);
          assert(step.bassEvents.length >= 1 || beatSub % 2 === 1, `expected bass event at bar=${barIdx} sub=${beatSub}`);
          for (const ev of [...step.bassEvents, ...step.chordEvents, ...step.melodyEvents]) {
            assert(Number.isInteger(ev.m) && ev.m >= 21 && ev.m <= 108, `MIDI note out of range: ${ev.m}`);
            assert(ev.delaySec >= 0 && ev.d > 0 && ev.v > 0);
          }
          assert(step.drums.length >= 1);
        }
      }
      assert.strictEqual(seenVars.size, 4, `expected 4 distinct stride verse variations for root ${root}`);
    }
    const bar7Turn = p61.whoselineStrideStep(31, 7, 55, 4);
    assert(bar7Turn.melodyEvents.length >= 1 && bar7Turn.bassEvents.length >= 1, "variation 3 bar 8 pickup must carry turnaround notes");

    // (b) Pure whoselineSortMidiItems & whoselineMidiBeatState
    const rawItems = [
      { id: "ml_other", name: "jazz.mid", title: "Jazz", tag: "", addedAt: 500 },
      { id: "ml_hd_old", name: "jig.mid", title: "Jig", tag: "hoedown", addedAt: 100 },
      { id: "ml_hd_new", name: "hoedown-fast.mid", title: "Fast", tag: "", addedAt: 300 },
    ];
    const sortedItems = p61.whoselineSortMidiItems(rawItems);
    assert.strictEqual(rawItems[0].id, "ml_other", "whoselineSortMidiItems must not mutate input");
    assert.deepStrictEqual(sortedItems.map(x => x.id), ["ml_hd_new", "ml_hd_old", "ml_other"]);

    const bs0 = p61.whoselineMidiBeatState(0, 148, 4);
    assert.deepStrictEqual(JSON.parse(JSON.stringify(bs0)), { barIdx: 0, verseBar: 0, beatSub: 0, singerIdx: 0 });
    const bs9 = p61.whoselineMidiBeatState(9 * (60 / 120 * 4), 120, 4); // 9 bars -> singer 1, bar 1
    assert.strictEqual(bs9.barIdx, 9);
    assert.strictEqual(bs9.verseBar, 1);
    assert.strictEqual(bs9.singerIdx, 1);

    // (c) Upgraded original Day's Line Hoedown sheet in VP_SHEETS
    const hdSheet61 = p61.VP_SHEETS.find(s => s.name.includes("Hoedown"));
    assert(hdSheet61);
    const hdTl61 = p61.vpToTimeline(p61.vpParseSheet(hdSheet61.sheet), hdSheet61.bpm, hdSheet61.name);
    assert(hdTl61.notes.length >= 80, `expected >= 80 notes in upgraded Hoedown sheet, got ${hdTl61.notes.length}`);

    // (d) Collapsible Setup & Music drawers + canonical midilib:* playback/tempo/delete + tab/cleanup stop + j/Space/B isolation
    const kv61 = new Map();
    const origKv61 = ctx.kvDb;
    const origQS61 = ctx.document.querySelector;
    const origQSA61 = ctx.document.querySelectorAll;
    const origCE61 = ctx.document.createElement;
    const origOpenJump61 = ctx.openJump;
    const origPlay61 = p61.ctl.play;
    const origPause61 = p61.ctl.pause;
    const origPerfNow61 = ctx.performance.now;
    const origAC61 = ctx.AudioContext;
    const prevAc61 = vm.runInContext("ac", ctx);
    let acTime61 = 5.0;
    const mkParam61 = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {}, setTargetAtTime() {} });
    const mkAudioNode61 = () => ({
      gain: mkParam61(), frequency: mkParam61(), detune: mkParam61(), Q: mkParam61(),
      threshold: mkParam61(), knee: mkParam61(), ratio: mkParam61(), attack: mkParam61(), release: mkParam61(),
      pan: mkParam61(), type: "", fftSize: 512, smoothingTimeConstant: 0.5, frequencyBinCount: 256,
      buffer: null, connect() { return this; }, start() {}, stop() {},
      getByteFrequencyData() {}, getByteTimeDomainData() {},
    });
    class MockAC61 {
      get currentTime() { return acTime61; }
      get sampleRate() { return 48000; }
      get state() { return "running"; }
      get destination() { return mkAudioNode61(); }
      resume() { return Promise.resolve(); }
      createGain() { return mkAudioNode61(); }
      createOscillator() { return mkAudioNode61(); }
      createBiquadFilter() { return mkAudioNode61(); }
      createDynamicsCompressor() { return mkAudioNode61(); }
      createConvolver() { return mkAudioNode61(); }
      createStereoPanner() { return mkAudioNode61(); }
      createAnalyser() { return mkAudioNode61(); }
      createBuffer(_c, l) { const a = new Float32Array(l); return { getChannelData: () => a }; }
      createBufferSource() { return mkAudioNode61(); }
    }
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
        focus() {}, blur() {},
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
    const pmBtns61 = ["auto", "hero", "real"].map(pm => { const b = mkDom61("BUTTON"); b.dataset.pm = pm; return b; });
    const tabBtns61 = ["hoedown", "hat"].map(t => { const b = mkDom61("BUTTON"); b.dataset.wltab = t; return b; });
    const stompBtns61 = ["I", "IV", "II7", "V7"].map(k => { const b = mkDom61("BUTTON"); b.dataset.stomp = k; return b; });

    let jumpCalls61 = 0, ctlCalls61 = 0;
    ctx.kvDb = async (op, key, val) => {
      if (op === "get") return kv61.get(key) ?? null;
      if (op === "put") { kv61.set(key, val); return true; }
      if (op === "del") { kv61.delete(key); return true; }
      return null;
    };
    ctx.AudioContext = MockAC61;
    ctx.performance.now = () => 999999;
    vm.runInContext("ac = null; midiPl.bus = null;", ctx);
    ctx.openJump = () => { jumpCalls61++; };
    p61.ctl.play = () => { ctlCalls61++; };
    p61.ctl.pause = () => { ctlCalls61++; };
    ctx.document.createElement = tag => mkDom61(tag);
    ctx.document.querySelector = sel => getDom61(sel);
    ctx.document.querySelectorAll = sel => {
      if (sel === "[data-pm]") return pmBtns61;
      if (sel === "#wl_wrap .wl_tabs button") return tabBtns61;
      if (sel === ".wl_stomp_row button[data-stomp]") return stompBtns61;
      if (sel === "#wl_cast .wl_chip") return [];
      return origQSA61(sel);
    };
    const dispatchKey61 = (key, code = "", repeat = false) => {
      let stoppedImm = false;
      const ev = {
        type: "keydown", key, code, repeat, target: {}, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false,
        preventDefault() {}, stopPropagation() {}, stopImmediatePropagation() { stoppedImm = true; },
      };
      for (const l of ctx.__bootDocListeners.filter(x => x.ev === "keydown" && x.cap)) {
        l.fn(ev);
        if (stoppedImm) break;
      }
      if (!stoppedImm) {
        for (const l of ctx.__bootDocListeners.filter(x => x.ev === "keydown" && !x.cap)) {
          l.fn(ev);
          if (stoppedImm) break;
        }
      }
    };

    try {
      const hoedownSmf = p61.midiBuildSmf({
        bpm: 136,
        title: "Custom Hoedown",
        notes: [
          { m: 55, beat: 0, dur: 1, v: 0.8 },
          { m: 67, beat: 1, dur: 1, v: 0.8 },
          { m: 71, beat: 2, dur: 1, v: 0.8 },
          { m: 74, beat: 3, dur: 1, v: 0.8 },
        ],
      });
      const saved61 = await p61.midiLibSave(hoedownSmf, { filename: "custom-hoedown.mid", tag: "hoedown" });
      assert.strictEqual([...kv61.keys()].every(k => k.startsWith("midilib:")), true, "canonical midilib:* store keys only");

      p61.whoselineOpen("hoedown");
      await new Promise(r => setTimeout(r, 15));

      assert.strictEqual(getDom61("#wl_setup_drawer").hidden, true, "Setup drawer must start collapsed");
      assert.strictEqual(getDom61("#wl_music_drawer").hidden, true, "Music drawer must start collapsed");
      assert.strictEqual(getDom61("#wl_setup_tog").getAttribute("aria-expanded"), "false");
      assert.strictEqual(getDom61("#wl_music_tog").getAttribute("aria-expanded"), "false");

      getDom61("#wl_setup_tog").onclick();
      assert.strictEqual(getDom61("#wl_setup_drawer").hidden, false);
      assert.strictEqual(getDom61("#wl_setup_tog").getAttribute("aria-expanded"), "true");

      getDom61("#wl_music_tog").onclick();
      await new Promise(r => setTimeout(r, 15));
      assert.strictEqual(getDom61("#wl_music_drawer").hidden, false);
      const srcSel = getDom61("#wl_music_src");
      assert(srcSel.children.some(o => o.value === "midilib:" + saved61.entry.id), "Hoedown track select must list canonical midilib entry");

      // Select & play imported Hoedown MIDI, verify BPM tempo scaling & canonical store
      srcSel.value = "midilib:" + saved61.entry.id;
      srcSel.onchange({ target: srcSel });
      await new Promise(r => setTimeout(r, 20));
      assert.strictEqual(getDom61("#wl_midi_del").disabled, false, "Delete MIDI enabled when library track selected");
      assert.strictEqual(getDom61("#wl_bpm").value, "136");

      getDom61("#wl_play_hoedown").onclick();
      assert.strictEqual(p61.midiPl.playing, true, "imported MIDI must play via midiStart");
      const bpmIn = getDom61("#wl_bpm");
      bpmIn.value = "170";
      bpmIn.oninput({ target: bpmIn });
      assert(Math.abs(p61.midiPl.tempo - (170 / 136)) < 1e-6, `BPM slider must scale midiPl.tempo cleanly, got ${p61.midiPl.tempo}`);

      // Hotkey isolation: j, Space (hero), and B must not leak to openJump or Spotify play/pause
      dispatchKey61("j", "KeyJ");
      assert.strictEqual(jumpCalls61, 0, "j key in Hoedown must not leak to openJump");
      pmBtns61[1].onclick(); // switch to Hero
      dispatchKey61(" ", "Space");
      assert.strictEqual(ctlCalls61, 0, "Space in Hoedown Hero must not leak to Spotify play/pause");
      dispatchKey61("b", "KeyB");

      // Tab switch stops playback cleanly
      srcSel.value = "midilib:" + saved61.entry.id;
      srcSel.onchange({ target: srcSel });
      await new Promise(r => setTimeout(r, 20));
      getDom61("#wl_play_hoedown").onclick();
      assert.strictEqual(p61.midiPl.playing, true);
      tabBtns61[1].onclick(); // switch to hat
      assert.strictEqual(p61.midiPl.playing, false, "switching off Hoedown tab must stop MIDI playback");

      // Switch back, play, then delete MIDI from shared store
      tabBtns61[0].onclick();
      await new Promise(r => setTimeout(r, 15));
      srcSel.value = "midilib:" + saved61.entry.id;
      srcSel.onchange({ target: srcSel });
      await new Promise(r => setTimeout(r, 20));
      getDom61("#wl_play_hoedown").onclick();
      assert.strictEqual(p61.midiPl.playing, true);
      await getDom61("#wl_midi_del").onclick();
      assert.strictEqual(p61.midiPl.playing, false, "deleting active MIDI must stop playback");
      assert.strictEqual((await p61.midiLibList()).length, 0, "deleting in Hoedown removes from shared midilib store");
      assert.strictEqual([...kv61.keys()].every(k => k.startsWith("midilib:")), true);

      getDom61("#cl").onclick();
      assert.strictEqual(p61.midiPl.playing, false);
      dispatchKey61("j", "KeyJ");
      dispatchKey61(" ", "Space");
      assert.strictEqual(jumpCalls61, 1, "j must work normally after Whose Line closes");
      assert.strictEqual(ctlCalls61, 1, "Space must play normally after Whose Line closes");
    } finally {
      p61.midiStop();
      if (getLex(ctx, ["bonusModalCleanup"]).bonusModalCleanup) getLex(ctx, ["bonusModalCleanup"]).bonusModalCleanup();
      ctx.kvDb = origKv61;
      ctx.document.querySelector = origQS61;
      ctx.document.querySelectorAll = origQSA61;
      ctx.document.createElement = origCE61;
      ctx.openJump = origOpenJump61;
      p61.ctl.play = origPlay61;
      p61.ctl.pause = origPause61;
      ctx.performance.now = origPerfNow61;
      ctx.AudioContext = origAC61;
      ctx.__prevAc61 = prevAc61;
      vm.runInContext("ac = __prevAc61; midiPl.bus = null; delete globalThis.__prevAc61;", ctx);
    }
  }

  // Pass 62: M.U.G.E.N. Character Support (data-only SFF v1/v2 + AIR + DEF + ACT, demo fighters, grounded cast, beat triggers, zip import, Studio cast controls)
  {
    const p62 = getLex(ctx, ["mgb", "MUGEN_DEMO_CHARS", "MUGEN_DEFAULT_CAST"]);
    assert(Array.isArray(p62.MUGEN_DEMO_CHARS) && p62.MUGEN_DEMO_CHARS.length === 2, "two procedural demo fighters shipped");
    assert.strictEqual(ctx.localStorage.getItem("ra_mgcast"), null, "unset ra_mgcast stays null on boot");
    assert.strictEqual(ctx.localStorage.getItem("ra_mgchars"), null, "unset ra_mgchars stays null on boot");

    // Multi-palette mugenBuildSffV2 & demo fighter integrity
    const pA = new Uint8Array(1024); pA[4] = 20; pA[5] = 200; pA[6] = 250; pA[7] = 255;
    const pB = new Uint8Array(1024); pB[4] = 250; pB[5] = 80; pB[6] = 40; pB[7] = 255;
    const multiSff = ctx.mugenBuildSffV2([pA, pB], [{ g: 0, n: 0, w: 4, h: 4, ax: 2, ay: 4, pixels: new Uint8Array(16).fill(1) }]);
    const multiDv = new DataView(multiSff.buffer, multiSff.byteOffset, multiSff.byteLength);
    assert.strictEqual(multiDv.getUint32(48, true), 2, "mugenBuildSffV2 encodes 2 palettes");
    for (const cid of ["synth_striker", "beat_breaker"]) {
      const ch = ctx.mugenDemoChar(cid);
      assert(ch.defText.includes("[Files]") && !/^\s*(cmd|cns|st\d*)\s*=/im.test(ch.defText), `${cid} def strictly data-only`);
      assert(ch.airText.includes("[Begin Action 0]") && ch.airText.includes("[Begin Action 195]") && ch.airText.includes("[Begin Action 180]") && ch.airText.includes("[Begin Action 200]"));
      assert.strictEqual(Buffer.from(ch.sffBytes.subarray(0, 12)).toString("ascii"), "ElecbyteSpr\0");
    }

    // Build synthetic SFF v1 PCX + reversed 768-byte .act palette character helper
    const buildSffV1PcxChar = (pal1Rgb, pal2Rgb) => {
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
      const pc0 = mkPcx(16, 24, 1, pal1Rgb), pc1 = mkPcx(16, 24, 2, null);
      const off0 = 512, off1 = off0 + 32 + pc0.length, total = off1 + 32 + pc1.length;
      const sff = new Uint8Array(total), dv = new DataView(sff.buffer);
      "ElecbyteSpr\0".split("").forEach((c, i) => { sff[i] = c.charCodeAt(0); });
      sff[15] = 1; dv.setUint32(20, 2, true); dv.setUint32(24, off0, true);
      dv.setUint32(off0, off1, true); dv.setUint32(off0 + 4, pc0.length, true); dv.setInt16(off0 + 8, 8, true); dv.setInt16(off0 + 10, 24, true); dv.setUint16(off0 + 12, 0, true); dv.setUint16(off0 + 14, 0, true); sff[off0 + 18] = 0;
      sff.set(pc0, off0 + 32);
      dv.setUint32(off1, 0, true); dv.setUint32(off1 + 4, pc1.length, true); dv.setInt16(off1 + 8, 8, true); dv.setInt16(off1 + 10, 24, true); dv.setUint16(off1 + 12, 0, true); dv.setUint16(off1 + 14, 1, true); sff[off1 + 18] = 1;
      sff.set(pc1, off1 + 32);
      const mkAct = rgb => {
        const a = new Uint8Array(768);
        for (let i = 0; i < 256; i++) { const o = (255 - i) * 3; a[o] = rgb[i * 3]; a[o + 1] = rgb[i * 3 + 1]; a[o + 2] = rgb[i * 3 + 2]; }
        return a;
      };
      return { sff, act1: mkAct(pal1Rgb), act2: mkAct(pal2Rgb) };
    };

    // Standalone DayMugen character engine tests (grounding across modes/viewports, SFF v1 + ACT, beat triggers, script ignore)
    const mugenCode62 = fs.readFileSync(path.join(ROOT, "vendor", "stepgen-mugen.js"), "utf8");
    const putImages62 = [];
    const makeCanvasMock62 = () => {
      const cv = {
        width: 300, height: 150,
        classList: { toggle: () => {} },
        setAttribute: () => {},
        getContext: () => ({
          canvas: cv, imageSmoothingEnabled: false, globalCompositeOperation: "source-over", globalAlpha: 1, filter: "none", fillStyle: "#000",
          save: () => {}, restore: () => {}, scale: () => {}, translate: () => {}, setTransform: () => {}, clearRect: () => {}, fillRect: () => {},
          drawImage: () => {}, fillText: () => {}, beginPath: () => {}, ellipse: () => {}, fill: () => {}, rect: () => {}, clip: () => {},
          putImageData: id => putImages62.push(id),
          createLinearGradient: () => ({ addColorStop: () => {} }),
        }),
      };
      return cv;
    };
    let mNow62 = 2000;
    const mWin62 = {
      Math, Number, String, Boolean, Array, Object, Set, Map, WeakMap, RegExp, Date, JSON, URL, Error, Promise,
      Uint8Array, Int32Array, Float32Array, Float64Array, Uint8ClampedArray, DataView, TextDecoder, TextEncoder, Blob,
      Response: typeof Response !== "undefined" ? Response : undefined,
      isFinite, parseFloat, parseInt, decodeURIComponent, encodeURIComponent, setTimeout, clearTimeout,
      innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1,
      performance: { now: () => mNow62 },
      ImageData: class { constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); } },
      matchMedia: () => ({ matches: false }),
      document: {
        body: { classList: { contains: () => false, toggle: () => {}, add: () => {}, remove: () => {} } },
        documentElement: { classList: { toggle: () => {}, contains: () => false } },
        head: { appendChild: () => {} },
        getElementById: () => null,
        createElement: tag => tag === "canvas" ? makeCanvasMock62() : { textContent: "", style: {} },
      },
    };
    mWin62.window = mWin62; mWin62.self = mWin62;
    vm.createContext(mWin62);
    vm.runInContext(mugenCode62, mWin62, { filename: "stepgen-mugen.js" });
    const dm62 = mWin62.DayMugen;

    const st62 = ctx.mugenDemoStage("neon_rooftop");
    dm62.FILES.set("s/" + st62.defName, new Blob([st62.defText], { type: "text/plain" }));
    dm62.FILES.set("s/" + st62.sffName, new Blob([st62.sffBytes], { type: "application/octet-stream" }));
    dm62.MG.list = [{ id: "s", folder: "s", def: st62.defName, name: st62.name }];
    dm62.MG.listed = true; dm62.MG.pick = "s";
    assert((await dm62.load("s")).ok);

    const dc0 = ctx.mugenDemoChar("synth_striker"), dc1 = ctx.mugenDemoChar("beat_breaker");
    const c0 = await dm62.loadChar(0, { id: "demo:synth_striker", name: dc0.name, def: dc0.defName, files: [{ rel: dc0.defName, blob: new Blob([dc0.defText]) }, { rel: dc0.airName, blob: new Blob([dc0.airText]) }, { rel: dc0.sffName, blob: new Blob([dc0.sffBytes]) }], config: { x: -64, flip: false, scale: 1, mode: "auto" } });
    const c1 = await dm62.loadChar(1, { id: "demo:beat_breaker", name: dc1.name, def: dc1.defName, files: [{ rel: dc1.defName, blob: new Blob([dc1.defText]) }, { rel: dc1.airName, blob: new Blob([dc1.airText]) }, { rel: dc1.sffName, blob: new Blob([dc1.sffBytes]) }], config: { x: 64, flip: true, scale: 1, mode: "auto" } });
    assert(c0 && c0.ok && c1 && c1.ok, "both demo fighters loaded cleanly");

    const cv62 = makeCanvasMock62();
    for (const frameMode of ["center", "fit", "ground"]) {
      dm62.setFrame(frameMode);
      for (const voffVal of [0, 20, -20]) {
        dm62.setVoff(voffVal);
        for (const [w, h] of [[1920, 1080], [1280, 800], [390, 844]]) {
          mWin62.innerWidth = w; mWin62.innerHeight = h; cv62.width = w; cv62.height = h;
          dm62.MG.blit = null;
          assert.strictEqual(dm62.paint(cv62.getContext("2d"), w, h, mNow62 += 50, { bass: 0.1, playing: false }), true);
          const gnd = dm62.ground(w, h), cs = dm62.charState();
          assert.strictEqual(dm62.MG.blit.smooth, 0, "character blits stay crisp (imageSmoothingEnabled=false)");
          assert((dm62.MG.blit.kinds.char || 0) === 2, "both P1 and P2 painted");
          for (const slot of cs) {
            assert(slot && slot.lastRect, "lastRect populated");
            assert(Math.abs(slot.lastRect.footY - gnd.floorY) <= 1.0, `${frameMode}/${voffVal}/${w}x${h} slot ${slot.slot} grounded footY=${slot.lastRect.footY} vs floorY=${gnd.floorY}`);
          }
          assert(cs[0].lastRect.footX < gnd.centerX && cs[1].lastRect.footX > gnd.centerX, "P1 left, P2 right of centerX");
        }
      }
    }
    dm62.setFrame("center"); dm62.setVoff(0); mWin62.innerWidth = 1280; mWin62.innerHeight = 800; cv62.width = 1280; cv62.height = 800;

    // Beat-reactive one-shot trigger & idle return
    dm62.MG.beat = { avg: 0.05, lastAt: 0, count: 0 };
    dm62.paint(cv62.getContext("2d"), 1280, 800, mNow62 += 400, { bass: 0.92, playing: true, bpm: 128 });
    const postBeatCs = dm62.charState();
    assert(postBeatCs[0].actNo !== 0, `beat hit must trigger P1 pose off idle, got ${postBeatCs[0].actNo}`);
    dm62.paint(cv62.getContext("2d"), 1280, 800, mNow62 += 700, { bass: 0.05, playing: true, bpm: 128 });
    assert.strictEqual(dm62.charState()[0].actNo, 0, "one-shot auto trigger returns to idle after action ends");

    // Manual pose triggers & palette switch on SFF v1 PCX + .act + ignored script keys
    assert.strictEqual(dm62.triggerChar(0, "taunt"), true);
    assert.strictEqual(dm62.charState()[0].actNo, 195);
    assert.strictEqual(dm62.triggerChar(1, "win"), true);
    assert.strictEqual(dm62.charState()[1].actNo, 180);

    const pal1Rgb = new Uint8Array(768); pal1Rgb[3] = 10; pal1Rgb[4] = 220; pal1Rgb[5] = 255; pal1Rgb[6] = 25; pal1Rgb[7] = 140; pal1Rgb[8] = 250;
    const pal2Rgb = new Uint8Array(768); pal2Rgb[3] = 255; pal2Rgb[4] = 40; pal2Rgb[5] = 110; pal2Rgb[6] = 255; pal2Rgb[7] = 210; pal2Rgb[8] = 40;
    const v1 = buildSffV1PcxChar(pal1Rgb, pal2Rgb);
    const v1Def = '[Info]\nname="V1Test"\ndisplayname="V1 Test"\n[Files]\nsprite=v1.sff\nanim=v1.air\npal1=p1.act\npal2=p2.act\ncmd=v1.cmd\ncns=v1.cns\nst=common.st\n';
    const v1Air = '[Begin Action 0]\n0,0, 0,0, 6\n0,1, 0,0, 6\n[Begin Action 195]\n0,1, 0,0, 10\n';
    putImages62.length = 0;
    const chV1 = await dm62.loadChar(0, {
      id: "v1test", name: "V1 Test", def: "v1.def",
      files: [{ rel: "v1.def", blob: new Blob([v1Def]) }, { rel: "v1.air", blob: new Blob([v1Air]) }, { rel: "v1.sff", blob: new Blob([v1.sff]) }, { rel: "p1.act", blob: new Blob([v1.act1]) }, { rel: "p2.act", blob: new Blob([v1.act2]) }],
      config: { palIdx: 0 }
    });
    assert(chV1 && chV1.ok && chV1.ver === 1 && chV1.palettes.length === 2, "SFF v1 + 2 external .act palettes loaded");
    assert.deepStrictEqual(Array.from(chV1.ignoredScripts), ["cmd", "cns", "st"], "script keys recorded as ignored only");
    assert(putImages62.length >= 1, "SFF v1 eager decode rendered sprite 0,0");
    const pal0Px = putImages62[0].data.slice(0, 4);
    dm62.setCharSlot(0, { palIdx: 1 });
    putImages62.length = 0;
    dm62.paint(cv62.getContext("2d"), 1280, 800, mNow62 += 50, { bass: 0 });
    assert(putImages62.length >= 1, "palIdx 1 built new cached palette canvas");
    const pal1Px = putImages62.at(-1).data.slice(0, 4);
    assert.strictEqual(pal0Px[0], 10); assert.strictEqual(pal0Px[1], 220); assert.strictEqual(pal0Px[2], 255);
    assert.strictEqual(pal1Px[0], 255); assert.strictEqual(pal1Px[1], 40); assert.strictEqual(pal1Px[2], 110);
    dm62.freeChars(); dm62.free();

    // App-layer mugenCharAddZip + kvDb + mugenStudioOpen cast controls + mugenCharDelete
    const origKv62 = ctx.kvDb, origMgbLib62 = p62.mgb.lib, origQS62 = ctx.$, origDocQS62 = ctx.document.querySelector, origGetId62 = ctx.document.getElementById;
    const kv62 = new Map(), dom62 = new Map();
    const mkDom62 = (id = "", tag = "DIV") => {
      const classes = new Set(), attrs = new Map();
      return {
        tagName: tag, id, value: "", textContent: "", innerHTML: "", title: "", hidden: false, disabled: false,
        dataset: {}, style: {}, children: [],
        classList: { add: c => classes.add(c), remove: c => classes.delete(c), toggle: (c, f) => (f === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : f ? classes.add(c) : classes.delete(c)), contains: c => classes.has(c) },
        setAttribute: (k, v) => attrs.set(k, String(v)), getAttribute: k => attrs.get(k) ?? null,
        append(...xs) { this.children.push(...xs.filter(x => x && typeof x === "object")); },
        click() { this.onclick?.(); },
        getContext: () => makeCanvasMock62().getContext("2d"),
      };
    };
    ctx.kvDb = async (op, k, v) => op === "get" ? (kv62.get(k) ?? null) : op === "put" ? (kv62.set(k, v), true) : op === "del" ? (kv62.delete(k), true) : null;
    ctx.window.DayMugen = dm62; p62.mgb.lib = dm62;
    const lookup62 = sel => {
      if (sel === "#mgs_layers tbody") sel = "#mgs_layers_tbody";
      if (!dom62.has(sel)) {
        const n = mkDom62(sel.replace(/^#/, ""), sel.includes("_pick") || sel.includes("_act") ? "SELECT" : "DIV");
        dom62.set(sel, n);
      }
      return dom62.get(sel);
    };
    ctx.$ = lookup62; ctx.document.querySelector = lookup62; ctx.document.getElementById = id => lookup62("#" + id);
    try {
      const charZip = ctx.wszBuildZip([
        { name: "zipfighter/f.def", data: v1Def },
        { name: "zipfighter/v1.air", data: v1Air },
        { name: "zipfighter/v1.sff", data: v1.sff },
        { name: "zipfighter/p1.act", data: v1.act1 },
        { name: "zipfighter/p2.act", data: v1.act2 },
        { name: "zipfighter/v1.cns", data: "[Statedef -2]\n" },
        { name: "../escape.def", data: "[Info]\n" },
      ]);
      const unzippedChar = await ctx.mugenUnzipArchive(charZip, { allowAct: true });
      assert.strictEqual(unzippedChar.entries.length, 5, "allowAct unzips def/air/sff/act");
      assert.deepStrictEqual(Array.from(unzippedChar.ignoredScripts), ["zipfighter/v1.cns"]);
      assert(unzippedChar.rejected.some(r => r.reason === "path traversal"));

      const addedRes = await ctx.mugenCharAddZip({ name: "ZipHero.zip", size: charZip.length, arrayBuffer: async () => charZip.buffer.slice(charZip.byteOffset, charZip.byteOffset + charZip.byteLength) }, 0);
      assert(addedRes && addedRes.ok && addedRes.name === "ZipHero" && addedRes.ignoredCount === 1);
      assert(kv62.has("mugenchar:ZipHero"), "character stored in kvDb under mugenchar:*");
      assert(p62.mgb.charList.includes("ZipHero"));

      ctx.mugenStudioOpen();
      assert(lookup62("#setupBody").innerHTML.includes('id="mgs_cast"'), "Stage Studio renders Stage Cast controls");
      lookup62("#mgs_c0_flip").onclick();
      assert.strictEqual(p62.mgb.cast[0].flip, true);
      lookup62("#mgs_c0_x").oninput({ target: { value: "-100" } });
      assert.strictEqual(p62.mgb.cast[0].x, -100);
      lookup62("#mgs_c0_scale").oninput({ target: { value: "135" } });
      assert.strictEqual(p62.mgb.cast[0].scale, 1.35);
      lookup62("#mgs_c0_act").onchange({ target: { value: "taunt" } });
      assert.strictEqual(p62.mgb.cast[0].mode, "taunt");
      assert.strictEqual(dm62.charState()[0].actNo, 195);
      await ctx.mugenCharDelete("ZipHero");
      assert(!kv62.has("mugenchar:ZipHero") && !p62.mgb.charList.includes("ZipHero"));
      ctx.closeSetupModal();

      // mugenCharAdd rolling 64-fighter cap deletes evicted mugenchar:* from kvDb and resets cast slot
      p62.mgb.charList = [];
      for (let idx = 1; idx <= 64; idx++) {
        const fn = "Fighter" + String(idx).padStart(2, "0");
        p62.mgb.charList.push(fn);
        kv62.set("mugenchar:" + fn, { def: "f.def", files: [] });
      }
      p62.mgb.cast[1] = { id: "Fighter01", enabled: true, x: 64, flip: true, scale: 1, mode: "auto", pal: 0 };
      const mkFile62 = (nm, data) => Object.assign(new Blob([data]), { name: nm });
      const capRes = await ctx.mugenCharAdd([
        mkFile62("f.def", v1Def),
        mkFile62("v1.air", v1Air),
        mkFile62("v1.sff", v1.sff),
        mkFile62("p1.act", v1.act1),
      ], 0, "Fighter65");
      assert(capRes && capRes.ok && capRes.name === "Fighter65", "65th fighter import succeeds");
      assert.strictEqual(p62.mgb.charList.length, 64, "charList stays capped at 64");
      assert.strictEqual(p62.mgb.charList.includes("Fighter01"), false, "oldest fighter evicted from charList");
      assert.strictEqual(kv62.has("mugenchar:Fighter01"), false, "evicted fighter deleted from kvDb (zero orphan leak)");
      assert.strictEqual(p62.mgb.cast[1].id, p62.MUGEN_DEFAULT_CAST[1].id, "cast slot using evicted fighter resets to default");
      await ctx.mugenCharDelete("Fighter65");

      // mugenUse("") during busy load cancels cleanly and clears busy/on
      p62.mgb.busy = true; p62.mgb.on = true; p62.mgb.demoId = "neon_rooftop";
      await ctx.mugenUse("");
      assert.strictEqual(p62.mgb.busy, false, "mugenUse('') clears busy");
      assert.strictEqual(p62.mgb.on, false, "mugenUse('') clears on even while busy");
    } finally {
      dm62.freeChars(); dm62.free();
      p62.mgb.lib = origMgbLib62; p62.mgb.charList = []; p62.mgb.cast = p62.MUGEN_DEFAULT_CAST.map(s => ({ ...s }));
      ctx.kvDb = origKv62; ctx.$ = origQS62; ctx.document.querySelector = origDocQS62; ctx.document.getElementById = origGetId62;
      ctx.localStorage.removeItem("ra_mgcast"); ctx.localStorage.removeItem("ra_mgchars");
    }
  }

  // Pass 63: Photos & Scrapbook Visuals Overhaul (Layouts, FX, Cadence, Saved Books & Studio)
  {
    const p63 = makeBrowserContext();
    const loader63 = readJs("boot-loader.js");
    const mods63 = ["sing-pitch.js", ...[...loader63.matchAll(/"\/src\/js\/([^"]+)"/g)].map(m => m[1])];
    for (const m of mods63) vm.runInContext(readJs(m), p63, { filename: m });
    const makeDom63 = () => {
      const store = new Map();
      let seq = 0;
      const mkClassList = () => {
        const s = new Set();
        return {
          add: (...a) => a.forEach(c => s.add(c)),
          remove: (...a) => a.forEach(c => s.delete(c)),
          toggle: (c, f) => (f === undefined ? (s.has(c) ? (s.delete(c), false) : (s.add(c), true)) : (f ? (s.add(c), true) : (s.delete(c), false))),
          contains: c => s.has(c),
        };
      };
      const DYNAMIC_PHOTO_IDS = new Set(["#phstage", "#phfx_ov", "#bg_toast", "#fs_hud", "#fs_hud.on .fsh_top"]);
      const mkNode = (tag, initId = "") => {
        let _id = initId;
        const n = {
          tagName: String(tag || "div").toUpperCase(),
          get id() { return _id; },
          set id(v) { _id = String(v || ""); if (_id) store.set("#" + _id, n); },
          className: "",
          _text: "",
          _html: "",
          _src: "",
          complete: true,
          naturalWidth: 64,
          naturalHeight: 64,
          dataset: {},
          style: {
            _props: new Map(),
            setProperty(k, v) { this._props.set(k, String(v)); },
            getPropertyValue(k) { return this._props.get(k) || ""; },
          },
          children: [],
          parentElement: null,
          classList: mkClassList(),
          _attrs: new Map(),
          setAttribute(k, v) { this._attrs.set(k, String(v)); },
          getAttribute(k) {
            if (k === "src") return this._src || null;
            return this._attrs.has(k) ? this._attrs.get(k) : null;
          },
          removeAttribute(k) {
            if (k === "src") this._src = "";
            this._attrs.delete(k);
          },
          append(...kids) {
            for (const k of kids) {
              if (!k || typeof k === "string") continue;
              k.parentElement = this;
              this.children.push(k);
              if (k.id) store.set("#" + k.id, k);
            }
          },
          prepend(...kids) { this.children.unshift(...kids.filter(k => k && typeof k !== "string")); },
          closest: () => null,
          focus: () => {},
          click() { if (typeof this.onclick === "function") this.onclick({}); },
          addEventListener: () => {},
          removeEventListener: () => {},
          getBoundingClientRect: () => ({ width: 800, height: 600, top: 0, left: 0, bottom: 600, right: 800 }),
          querySelector(sel) { return store.get(sel) || null; },
          querySelectorAll(sel) {
            if (sel === "#phbg img.on") return [store.get("#ph0"), store.get("#ph1")].filter(x => x && x.classList.contains("on"));
            return [];
          },
          get src() { return this._src; },
          set src(v) { this._src = String(v || ""); },
          get textContent() { return this._text; },
          set textContent(v) {
            this._text = String(v ?? "");
            if (v === "") this.children = [];
          },
          get innerHTML() { return this._html; },
          set innerHTML(v) {
            this._html = String(v ?? "");
            if (v === "") this.children = [];
            else {
              for (const m of this._html.matchAll(/id="([^"]+)"/g)) {
                const nid = m[1];
                if (!store.has("#" + nid)) store.set("#" + nid, mkNode("div", nid));
              }
            }
          },
        };
        if (initId) store.set("#" + initId, n);
        return n;
      };
      const wall = mkNode("div", "wall");
      const phbg = mkNode("div", "phbg");
      const ph0 = mkNode("img", "ph0");
      const ph1 = mkNode("img", "ph1");
      phbg.append(ph0, ph1);
      wall.append(phbg);
      const setup = mkNode("div", "setup");
      const setupH = mkNode("div", "setupH");
      const setupBody = mkNode("div", "setupBody");
      setup.append(setupH, setupBody);
      store.set("#setup .h", setupH);
      const mdc = mkNode("canvas", "mdc");
      const mdo = mkNode("canvas", "mdo");
      wall.append(mdc, mdo);
      const body = mkNode("body", "body");
      body.append(wall, setup);
      return {
        body,
        get(sel, fallback) {
          if (store.has(sel)) return store.get(sel);
          if (DYNAMIC_PHOTO_IDS.has(sel)) return null;
          return fallback ? fallback(sel) : null;
        },
        createElement(t) { return mkNode(t, "dyn_" + (++seq)); },
        createTextNode(s) { return { nodeType: 3, textContent: String(s) }; },
      };
    };

    // 1. Fresh boot LS hygiene & defaults
    const freshLsKeys = ["ra_phlayout", "ra_phfx", "ra_phtrans", "ra_phevery", "ra_phpulse", "ra_phkb", "ra_phbright", "ra_phshuf", "ra_phbook", "ra_phn"];
    for (const k of freshLsKeys) assert.strictEqual(p63.localStorage.getItem(k), null, "Fresh boot must not write " + k);
    const bootSnap = vm.runInContext("({ layout:ph.layout, fx:ph.fx, trans:ph.trans, every:ph.every, pulse:ph.pulse, kenBurns:ph.kenBurns, bright:ph.bright, shuffle:ph.shuffle, bookId:ph.bookId, layKeys:Object.keys(PHOTO_LAYOUTS), fxKeys:Object.keys(PHOTO_FX), trKeys:Object.keys(PHOTO_TRANSITIONS), evCount:PH_EVERY.length })", p63);
    assert.strictEqual(bootSnap.layout, "single");
    assert.strictEqual(bootSnap.fx, "none");
    assert.strictEqual(bootSnap.trans, "fade");
    assert.strictEqual(bootSnap.every, 30);
    assert.strictEqual(bootSnap.pulse, "subtle");
    assert.strictEqual(bootSnap.kenBurns, true);
    assert.strictEqual(bootSnap.bright, 1);
    assert.strictEqual(bootSnap.shuffle, false);
    assert.strictEqual(bootSnap.bookId, "default");
    assert.deepStrictEqual([...bootSnap.layKeys], ["single", "polaroid", "pinboard", "grid", "filmstrip"]);
    assert.deepStrictEqual([...bootSnap.fxKeys], ["none", "film", "vhs", "crt", "duotone", "vignette"]);
    assert.deepStrictEqual([...bootSnap.trKeys], ["fade", "zoom", "slide", "flash"]);
    assert.strictEqual(bootSnap.evCount, 9);

    // 2. Raster magic-byte & MIME checks
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
    const jpgBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    const gifBytes = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x01, 0x00]);
    const bmpBytes = new Uint8Array([0x42, 0x4d, 0x1e, 0x00, 0x00, 0x00]);
    const webpBytes = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x10, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50]);
    const avifBytes = new Uint8Array([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x61, 0x76, 0x69, 0x66]);
    assert.strictEqual(p63.photoMagicMatches(pngBytes, "image/png"), true);
    assert.strictEqual(p63.photoMagicMatches(jpgBytes, "image/jpeg"), true);
    assert.strictEqual(p63.photoMagicMatches(gifBytes, "image/gif"), true);
    assert.strictEqual(p63.photoMagicMatches(bmpBytes, "image/bmp"), true);
    assert.strictEqual(p63.photoMagicMatches(webpBytes, "image/webp"), true);
    assert.strictEqual(p63.photoMagicMatches(avifBytes, "image/avif"), true);
    assert.strictEqual(p63.photoIsAllowedFile(new Blob([pngBytes], { type: "image/png" })), true);
    assert.strictEqual(p63.photoIsAllowedFile({ size: 24, type: "image/png", name: "a.png" }), true);
    assert.strictEqual(p63.photoIsAllowedFile({ size: 24, type: "image/svg+xml", name: "a.svg" }), false);
    assert.strictEqual(p63.photoIsAllowedFile({ size: 24, type: "image/png", name: "spoof.svg" }), false);

    // 3. DOM + IndexedDB + URL mocks for full behavioral checks
    const dom63 = makeDom63();
    const kv63 = new Map();
    const origKv63 = p63.kvDb;
    const origQS63 = p63.$;
    const origDoc63 = p63.document;
    const origCreateUrl63 = p63.URL.createObjectURL;
    const origRevokeUrl63 = p63.URL.revokeObjectURL;
    let urlSeq63 = 0;
    const revoked63 = [];
    p63.kvDb = async (op, k, v) => {
      if (op === "get") return kv63.get(k);
      if (op === "put") { kv63.set(k, v); return true; }
      if (op === "del") { kv63.delete(k); return true; }
    };
    p63.$ = sel => dom63.get(sel, origQS63);
    p63.document = {
      body: dom63.body,
      fullscreenElement: null,
      hidden: false,
      querySelector: sel => dom63.get(sel, origQS63),
      querySelectorAll: sel => dom63.body.querySelectorAll(sel),
      getElementById: id => dom63.get("#" + id, origQS63),
      createElement: t => dom63.createElement(t),
      createTextNode: s => dom63.createTextNode(s),
    };
    p63.URL.createObjectURL = () => `blob:dayamp-p63/${++urlSeq63}`;
    p63.URL.revokeObjectURL = u => revoked63.push(u);

    try {
      const f1 = new Blob([pngBytes], { type: "image/png" });
      f1.name = "sunset.png";
      const f2 = new Blob([jpgBytes], { type: "image/jpeg" });
      f2.name = "neon.jpg";
      const f3 = new Blob([webpBytes], { type: "image/webp" });
      f3.name = "arcade.webp";
      const f4 = new Blob([gifBytes], { type: "image/gif" });
      f4.name = "vinyl.gif";
      const addRes = await p63.photoAdd([f1, f2, f3, f4]);
      assert.strictEqual(addRes.ok, true);
      assert.strictEqual(addRes.added, 4);
      assert.strictEqual(addRes.rejected, 0);

      await p63.bgUse("photo");
      const phState1 = vm.runInContext("({ on:ph.on, n:ph.n, i:ph.i, len:ph.urls.length })", p63);
      assert.strictEqual(phState1.on, true);
      assert.strictEqual(phState1.n, 4);
      assert.strictEqual(phState1.i, 0);

      // Single layout keeps #phstage empty and preserves Pass 58 stepBackdrop toast
      const stEl = dom63.get("#phstage");
      const bgEl = dom63.get("#phbg");
      assert.strictEqual(stEl.children.length, 0);
      const stepSingle = await p63.stepBackdrop(1);
      assert.strictEqual(stepSingle.ok, true);
      assert.strictEqual(dom63.get("#bg_toast").textContent, "Photo 2/4");
      assert.strictEqual(p63.backdropInfo("wall").title, "Photos (2/4)");

      // Polaroid, Pinboard, Grid, Filmstrip stage rendering
      p63.photoSetLayout("polaroid", true);
      assert.strictEqual(bgEl.dataset.layout, "polaroid");
      assert.strictEqual(stEl.children.length, 4);
      assert.ok(stEl.children[0].className.includes("ph_polaroid"));

      p63.photoSetLayout("pinboard", true);
      assert.strictEqual(bgEl.dataset.layout, "pinboard");
      assert.strictEqual(stEl.children.length, 4);

      p63.photoSetLayout("grid", true);
      assert.strictEqual(bgEl.dataset.layout, "grid");
      assert.strictEqual(stEl.children.length, 4);

      p63.photoSetLayout("filmstrip", true);
      assert.strictEqual(bgEl.dataset.layout, "filmstrip");
      assert.strictEqual(stEl.children.length, 1);
      assert.strictEqual(stEl.children[0].className, "ph_film_track");
      assert.strictEqual(stEl.children[0].children.length, 4);
      assert.strictEqual(p63.backdropInfo("wall").title, "Photos (2/4) - Filmstrip");

      // Caption update uses textContent safely
      await p63.photoSetCaption(1, "Tokyo <b>Neon</b>");
      p63.photoShow(0);
      const firstFigCap = stEl.children[0].children[0].children[1];
      assert.strictEqual(firstFigCap.textContent, "Tokyo <b>Neon</b>");

      // FX, transitions, cadence, beat-reactive pulse & calm damping
      for (const fxId of ["film", "vhs", "crt", "duotone", "vignette", "none"]) {
        p63.photoSetFx(fxId, true);
        assert.strictEqual(bgEl.dataset.fx, fxId);
      }
      for (const trId of ["zoom", "slide", "flash", "fade"]) {
        p63.photoSetTrans(trId, true);
        assert.strictEqual(bgEl.dataset.trans, trId);
      }
      p63.photoSetEvery(3, true);
      assert.strictEqual(bgEl.dataset.fast, "1");
      p63.photoSetEvery("beat", true);
      assert.strictEqual(bgEl.dataset.fast, "1");
      vm.runInContext("bass = 0.95; calm = false; lockedBpm = 128; S.playing = true; ph.beatLastAt = 0; ph.beatAvg = 0.2;", p63);
      const beatFired = p63.photoBeatUpdate(1000);
      assert.strictEqual(beatFired, true);
      p63.photoSetPulse("strong", true);
      const pulseStrong = p63.photoUpdatePulse();
      assert.ok(pulseStrong > 0.1, "Strong beat pulse must be positive");
      vm.runInContext("calm = true;", p63);
      for (let t = 0; t < 25; t++) p63.photoUpdatePulse();
      assert.strictEqual(p63.photoUpdatePulse(), 0);
      vm.runInContext("calm = false;", p63);
      assert.ok(p63.bgItems().some(x => x.label === "Photos & Scrapbook Studio..."));

      // Studio UI & resetBonusCleanup
      p63.photoStudioOpen();
      assert.ok(dom63.get("#setup").classList.contains("show"));
      assert.strictEqual(dom63.get("#setupH").textContent, "Photos & Scrapbook Studio");
      assert.ok(dom63.get("#phs_layouts").children.length === 5);
      assert.ok(dom63.get("#phs_fx").children.length === 6);
      assert.ok(dom63.get("#phs_roll").children.length === 4);
      assert.strictEqual(typeof vm.runInContext("ph.studioRefresh", p63), "function");

      // Auto-advance tick inside Studio updates active .on in-place without destroying roll/chips/scrollTop
      const rollBefore63 = dom63.get("#phs_roll");
      const firstThumbBefore63 = rollBefore63.children[0];
      const firstChipBefore63 = dom63.get("#phs_layouts").children[0];
      const idxBefore63 = vm.runInContext("ph.i", p63);
      rollBefore63.scrollTop = 95;
      p63.photoShow(1, { auto: true });
      const idxAfter63 = vm.runInContext("ph.i", p63);
      assert.notStrictEqual(idxAfter63, idxBefore63);
      assert.strictEqual(dom63.get("#phs_roll").children[0], firstThumbBefore63, "photoShow tick must preserve #phs_roll thumb nodes");
      assert.strictEqual(dom63.get("#phs_layouts").children[0], firstChipBefore63, "photoShow tick must preserve layout chips");
      assert.strictEqual(dom63.get("#phs_roll").scrollTop, 95, "photoShow tick must preserve #phs_roll scrollTop");
      assert.strictEqual(rollBefore63.children[idxAfter63].classList.contains("on"), true);
      assert.strictEqual(rollBefore63.children[idxBefore63].classList.contains("on"), false);

      // Concurrent non-forced photoLoad() coalesces cleanly without opening photoPick
      vm.runInContext("ph.loaded = false; ph.urls = []; ph.n = 0;", p63);
      let pickCalls63 = 0;
      const origPhotoPick63 = p63.photoPick;
      p63.photoPick = () => { pickCalls63++; };
      try {
        const [bgLoadRes, stLoadCnt] = await Promise.all([p63.bgUse("photo"), p63.photoLoad()]);
        void bgLoadRes;
        assert.strictEqual(pickCalls63, 0, "Concurrent non-forced photoLoad must not trigger photoPick");
        assert.strictEqual(stLoadCnt, 4);
      } finally {
        p63.photoPick = origPhotoPick63;
      }

      // Saved scrapbooks CRUD
      const savedBook = await p63.photoBookSave("Summer Roadtrip");
      assert.strictEqual(savedBook.name, "Summer Roadtrip");
      assert.strictEqual(vm.runInContext("ph.bookId", p63), savedBook.id);
      assert.ok(p63.backdropInfo("wall").title.startsWith("Summer Roadtrip"));
      await p63.photoBookRename(savedBook.id, "Neon Nights");
      assert.ok(p63.backdropInfo("wall").title.startsWith("Neon Nights"));
      await p63.photoUseBook("default");
      assert.strictEqual(vm.runInContext("ph.bookId", p63), "default");
      await p63.photoRemoveAt(0);
      assert.strictEqual(vm.runInContext("ph.n", p63), 3);
      await p63.photoBookDelete(savedBook.id);
      assert.strictEqual((await p63.photoBooksList()).length, 0);

      // bgUse("milk") clears ph.on and pulse
      await p63.bgUse("milk");
      assert.strictEqual(vm.runInContext("ph.on", p63), false);
      assert.strictEqual(bgEl.style.getPropertyValue("--ph-pulse"), "0");
      await p63.photoForgetAll();
      assert.strictEqual(vm.runInContext("ph.n", p63), 0);
      assert.ok(revoked63.length >= 4, "Revoked unused blob URLs cleanly");

      // Studio transition from empty roll (.phs_empty, 1 child) -> 1 photo must rebuild .phs_thumb on indexOnly refresh
      p63.photoStudioOpen();
      assert.strictEqual(dom63.get("#phs_roll").children.length, 1);
      assert.strictEqual(dom63.get("#phs_roll").children[0].className, "phs_empty");
      vm.runInContext("ph.urls = ['blob:dayamp-p63/first-one']; ph.meta = [{ name:'first', caption:'First One' }]; ph.n = 1; ph.i = 0;", p63);
      p63.photoShow(0);
      const rebuiltRoll63 = dom63.get("#phs_roll");
      assert.strictEqual(rebuiltRoll63.children.length, 1);
      assert.strictEqual(rebuiltRoll63.children[0].className.includes("phs_thumb"), true, "indexOnly must not treat .phs_empty as a thumbnail");
      assert.strictEqual(rebuiltRoll63.children[0].className.includes("phs_empty"), false);
      assert.strictEqual(rebuiltRoll63.children[0].children[0].className, "phs_thumb_pick");

      p63.resetBonusCleanup(null);
      assert.strictEqual(vm.runInContext("ph.studioRefresh", p63), null);
    } finally {
      p63.kvDb = origKv63;
      p63.$ = origQS63;
      p63.document = origDoc63;
      p63.URL.createObjectURL = origCreateUrl63;
      p63.URL.revokeObjectURL = origRevokeUrl63;
    }
  }

  // Pass 64: Area Code & ZIP Code Easter Eggs Expansion, LEADS, AUDIT_TABLES & Blue Box Hints
  {
    const p64 = getLex(ctx, [
      "CODE_SONGS", "ZIP_SONGS", "AREA", "AM_PTS", "AM_BOX", "AM_ZIPZ", "TRUNKS", "AGAIN", "LEADS",
      "amInset", "amZipLit", "amLayout", "amSong", "amName", "codeSong", "zipCall", "routeTo",
      "blueDiscoveryStats", "blueDiscoveryHint", "auditRows", "cheatRows", "codeDialled",
      "eggFound", "foundGet", "notesGet", "LS", "am", "tok", "codeTurn", "againTurn"
    ]);
    const codeEntries = Object.entries(p64.CODE_SONGS);
    const area3Entries = codeEntries.filter(([k]) => /^\d{3}$/.test(k));
    const zipEntries = Object.entries(p64.ZIP_SONGS);
    assert(area3Entries.length >= 83, `expected >= 83 3-digit CODE_SONGS, got ${area3Entries.length}`);
    assert(codeEntries.length >= 87, `expected >= 87 total CODE_SONGS, got ${codeEntries.length}`);
    assert(zipEntries.length >= 59, `expected >= 59 ZIP_SONGS, got ${zipEntries.length}`);
    assert.strictEqual(Object.hasOwn(p64.CODE_SONGS, "313"), false, "313 keeps 3-call TRUNKS/TRUNK_ALT/AGAIN cycle");
    assert.strictEqual(Object.hasOwn(p64.CODE_SONGS, "316"), false, "316 reserved for trigSteps BLUE:city check");
    assert.strictEqual(Object.hasOwn(p64.CODE_SONGS, "604"), false, "604 keeps early routeTo EGG_DOC branch");
    assert.strictEqual(Object.hasOwn(p64.CODE_SONGS, "218"), false, "218 keeps early routeTo EGG_DOC branch");
    assert.strictEqual(p64.CODE_SONGS["415"].alt, undefined, "415 must not set alt:1 so 2nd call hits AGAIN[BLUE:415]");

    const badDashRe = /[\u2013\u2014]/;
    for (const [k, c] of codeEntries) {
      const msg = c.line || c.quiz;
      assert(typeof msg === "string" && msg.length > 0, `missing line/quiz for CODE_SONGS[${k}]`);
      if (c.line) assert(!badDashRe.test(c.line), `bad line dash for CODE_SONGS[${k}]`);
      if (c.quiz) assert(!badDashRe.test(c.quiz), `bad quiz dash for CODE_SONGS[${k}]`);
      if (c.line2) assert(!badDashRe.test(c.line2), `bad line2 dash for CODE_SONGS[${k}]`);
      if (c.city) assert(!badDashRe.test(c.city), `bad city dash for CODE_SONGS[${k}]`);
      if (c.genre) assert(!badDashRe.test(c.genre), `bad genre dash for CODE_SONGS[${k}]`);
      if (/^\d{3}$/.test(k)) {
        assert(p64.AREA.has(k), `CODE_SONGS[${k}] missing in AREA`);
        assert(p64.AM_PTS.has(k), `CODE_SONGS[${k}] missing in AM_PTS`);
        if (Object.hasOwn(p64.TRUNKS, k)) {
          assert.strictEqual(c.alt, 1, `TRUNKS overlap ${k} must set alt: 1`);
        }
      }
      for (const s of c.songs) {
        const tuple = Array.isArray(s[0]) ? s[0] : s;
        assert(typeof tuple[0] === "string" && tuple[0].length > 0 && tuple[0].length < 90, `bad title in CODE_SONGS[${k}]`);
        assert(typeof tuple[1] === "string" && tuple[1].length > 0 && tuple[1].length < 60, `bad artist in CODE_SONGS[${k}]`);
        if (tuple[2] !== undefined) assert(/^[A-Za-z0-9]{22}$/.test(tuple[2]), `bad Spotify ID in CODE_SONGS[${k}]`);
      }
    }

    for (const [z, v] of zipEntries) {
      assert(/^\d{5}$/.test(z), `invalid zip key ${z}`);
      assert(Array.isArray(v.codes) && v.codes.length >= 1, `missing parent codes for ZIP ${z}`);
      for (const pc of v.codes) {
        assert(p64.AREA.has(pc), `ZIP ${z} parent ${pc} missing in AREA`);
        assert(p64.AM_PTS.has(pc), `ZIP ${z} parent ${pc} missing in AM_PTS`);
      }
      assert(Array.isArray(v.at) && v.at.length === 2 && Number.isFinite(v.at[0]) && Number.isFinite(v.at[1]), `bad coords for ZIP ${z}`);
      assert(v.at[0] >= p64.AM_BOX[0] && v.at[0] <= p64.AM_BOX[1] && v.at[1] >= p64.AM_BOX[2] && v.at[1] <= p64.AM_BOX[3], `OOB coords for ZIP ${z}`);
      assert.strictEqual(p64.amInset(v.at), "", `ZIP ${z} must not sit in inset box`);
      const p0 = p64.AM_PTS.get(v.codes[0]);
      const dist = Math.hypot(v.at[0] - p0[0], v.at[1] - p0[1]);
      assert(dist <= 2.5, `ZIP ${z} too far (${dist}) from primary area ${v.codes[0]}`);
      assert(typeof v.where === "string" && v.where.length > 0 && !badDashRe.test(v.where), `bad where for ZIP ${z}`);
      assert(typeof v.line === "string" && v.line.length > 0 && !badDashRe.test(v.line), `bad line for ZIP ${z}`);
      assert(Array.isArray(v.song) && v.song[0].length < 90 && v.song[1].length < 60, `bad song for ZIP ${z}`);
    }

    // auditRows + cheatRows + LEADS integrity
    const aRows = ctx.auditRows();
    for (const [k, c] of codeEntries) {
      if (c.songs.length > 0) {
        assert(aRows.some(r => r.path.startsWith(`CODE_SONGS.${k}.`)), `auditRows missing CODE_SONGS.${k}`);
      }
    }
    for (const [z] of zipEntries) {
      assert(aRows.some(r => r.path.startsWith(`ZIP_SONGS.${z}.`)), `auditRows missing ZIP_SONGS.${z}`);
    }
    assert(!aRows.some(r => /\.codes|\.at/.test(r.path)), "auditRows leaked codes or at metadata");
    const cRows = ctx.cheatRows();
    const cKeys = new Set();
    for (const row of cRows) {
      assert(!cKeys.has(row.key), `duplicate cheatRows key ${row.key}`);
      cKeys.add(row.key);
    }
    for (const [k] of codeEntries) assert(cKeys.has(`BLUE:${k}`), `cheatRows missing BLUE:${k}`);
    for (const [z] of zipEntries) assert(cKeys.has(`BLUE:${z}`), `cheatRows missing BLUE:${z}`);
    const leadKeysSeen = new Set();
    for (const l of p64.LEADS) {
      assert(!leadKeysSeen.has(l.k), `duplicate LEADS key ${l.k}`);
      leadKeysSeen.add(l.k);
      assert(cKeys.has(l.k), `LEADS key ${l.k} missing in cheatRows`);
    }

    // Offline codeSong / zipCall rich lore + 415 AGAIN alternation + discovery hints & zoomed ZIP pins
    vm.runInContext("tok = null; delete codeTurn['415']; delete codeTurn['718']; delete againTurn['415'];", ctx);
    const off718 = ctx.codeSong("718");
    assert(off718.includes("Outer boroughs, 718.") && off718.includes("C.R.E.A.M."), `expected rich offline lore for 718, got: ${off718}`);
    const off415a = ctx.codeSong("415");
    assert(off415a.includes("San Francisco, 415.") && off415a.includes("Playaz Club"), off415a);
    const off415b = ctx.codeSong("415");
    assert(off415b.includes("San Francisco again. The Bay answers with a list of reasons."), `2nd 415 call should route to AGAIN[BLUE:415], got: ${off415b}`);
    const offZip = ctx.zipCall("10003");
    assert(offZip.includes("315 Bowery, 10003") && offZip.includes("Blitzkrieg Bop"), offZip);

    p64.LS.del("ra_found"); p64.LS.del("ra_codes"); p64.LS.del("ra_notes"); p64.LS.del("ra_amroute");
    const st0 = ctx.blueDiscoveryStats();
    assert.strictEqual(st0.codesFound, 0);
    assert.strictEqual(st0.codesTotal, area3Entries.length);
    assert.strictEqual(st0.zipsFound, 0);
    assert.strictEqual(st0.zipsTotal, zipEntries.length);

    ctx.eggFound("BLUE:212");
    ctx.codeDialled("212");
    ctx.eggFound("BLUE:10003");
    const st1 = ctx.blueDiscoveryStats();
    assert.strictEqual(st1.codesFound, 1);
    assert.strictEqual(st1.zipsFound, 1);

    vm.runInContext("blueHintRot = 0;", ctx);
    const hArea = ctx.blueDiscoveryHint();
    assert.strictEqual(hArea.kind, "area", JSON.stringify(hArea));
    assert(hArea.text.includes("Binder Area Hint: Try KP "), hArea.text);
    const hZip = ctx.blueDiscoveryHint();
    assert.strictEqual(hZip.kind, "zip", JSON.stringify(hZip));
    assert(hZip.text.includes("Binder ZIP Hint: Pulse KP "), hZip.text);
    assert.strictEqual(p64.ZIP_SONGS[hZip.code].codes.some(c => c === "212"), true, "expected hint to prioritize lit parent 212 ZIP");

    // Verify amZipLit + amLayout zoomed ZIP pins + amSong resolution
    const zLit = p64.amZipLit(["212"]);
    assert(zLit.includes("10003"), "10003 should light under lit area 212");
    vm.runInContext("am.z = 8; am.cx = 0.72; am.cy = 0.45;", ctx);
    const items = ctx.amLayout(560, 400);
    assert(items.some(it => it.zip === true && it.id.startsWith("z:")), "expected zoomed ZIP pin at am.z >= AM_ZIPZ");
    assert.strictEqual(ctx.amName("z:10003"), "Manhattan (CBGB & Bowery)");
    assert.deepStrictEqual([...ctx.amSong("z:10003").song], ["Blitzkrieg Bop", "Ramones"]);
    assert.deepStrictEqual([...ctx.amSong("718").song], ["C.R.E.A.M.", "Wu-Tang Clan"]);

    p64.LS.del("ra_found"); p64.LS.del("ra_codes"); p64.LS.del("ra_notes"); p64.LS.del("ra_amroute");
    vm.runInContext("am.z = 1; am.cx = 0.5; am.cy = 0.5;", ctx);
  }

  // Pass 65: Free-Style Sing-Along crash regression, tick/mic resilience, & DayAmp native theme engine
  {
    const p65 = getLex(ctx, ["sng", "vis", "calm", "S", "applyTheme", "THEMES", "SING_DEMOS"]);
    const origCalm = p65.calm;
    const origPerfNow = ctx.performance.now;
    let fakeNow65 = 10000;
    vm.runInContext("calm = false;", ctx);
    ctx.performance.now = () => fakeNow65;
    try {
      assert.strictEqual(ctx.singFreeStart(true), true);
      assert.strictEqual(p65.sng.free, true);
      for (let i = 0; i < 100; i++) {
        fakeNow65 += 40;
        const r = ctx.singFreeFeed(p65.sng, fakeNow65 / 1000, 440, 0.96);
        assert(r && Number.isFinite(r.vibe));
      }
      assert.strictEqual(p65.sng.freeStreak, 100);
      assert.strictEqual(p65.sng.freeVibe, 100);
      assert.strictEqual(p65.sng.freeMile, 95);
      assert(p65.sng.game.confetti.length > 0, "Free-Style frame 46+ must trigger singConfettiBurst without throwing");
      assert.strictEqual(p65.sng.freeCallout.text, "PURE MAGIC!!");
      assert(p65.sng.game.drive >= 50, "Free-Style singing should charge Encore Drive");

      // Encore Drive works in Free-Style without an active track/demo and expires cleanly in singTick
      assert.strictEqual(ctx.singTriggerDrive(), true);
      assert.strictEqual(p65.sng.game.driveOn, true);
      assert.strictEqual(p65.sng.freeCallout.text, "2X ENCORE DRIVE!");
      fakeNow65 += 10500;
      ctx.singTick(fakeNow65);
      assert.strictEqual(p65.sng.game.driveOn, false);
      assert.strictEqual(p65.sng.game.drive, 0);

      // Live singTick with analyser + ac === null across 60 frames never throws and updates #sngstat
      const mockBuf = new Float32Array(2048);
      for (let i = 0; i < 2048; i++) mockBuf[i] = 0.4 * Math.sin(2 * Math.PI * 440 * i / 44100);
      p65.sng.an = { context: { sampleRate: 44100 }, getFloatTimeDomainData: dst => dst.set(mockBuf) };
      p65.sng.buf = new Float32Array(2048);
      p65.sng.cal = null;
      p65.sng.last = 0;
      for (let f = 0; f < 60; f++) {
        fakeNow65 += 30;
        ctx.singTick(fakeNow65);
      }
      assert(ctx.document.querySelector("#sngstat").textContent.includes("JUST SING"), "singTick should update #sngstat in Free-Style");
      p65.sng.an = null;
      p65.sng.buf = null;

      // singMicOff during sng.stage = true (!vis.sng) preserves Demo Jam
      assert.strictEqual(ctx.singDemoStart(0), true);
      ctx.setSingStage(true);
      p65.vis.sng = false;
      ctx.singMicOff();
      assert(p65.sng.demo !== null, "singMicOff while on Sing Stage must not stop active Demo Jam");
      ctx.setSingStage(false);
      ctx.singDemoStop();

      // micFeed while sng.free is active routes to singFreeFeed even if a chart exists
      ctx.singFreeStart(true);
      p65.sng.chart = ctx.singParse(p65.SING_DEMOS[0].txt);
      p65.sng.room = { off: 0, phones: new Map([["ph1", { id: "ph1", slot: 1, lag: [] }]]) };
      ctx.micFeed(p65.sng.room, { id: "ph1", ev: [[fakeNow65, 440, 0.96]] });
      assert.strictEqual(p65.sng.freeNote, "A4");
      assert(p65.sng.freeStreak >= 1);
      p65.sng.room = null;
      ctx.singFreeStop();
      assert.strictEqual(p65.sng.free, false);

      // Theme helper contrast & stage/window palette checks
      assert.deepStrictEqual(Array.from(ctx.singParseRgb("#24f06b")), [36, 240, 107]);
      assert.deepStrictEqual(Array.from(ctx.singParseRgb("rgb(10, 20, 30)")), [10, 20, 30]);
      assert.strictEqual(ctx.singLum([255, 255, 255]), 1);
      ctx.applyTheme("beige");
      const beigeWin = ctx.singTheme(null, false);
      assert.strictEqual(beigeWin.light, true);
      assert(beigeWin.accSafe !== "#fff" && beigeWin.accSafe !== "#ffffff", `beige accSafe must adapt for light LCD: ${beigeWin.accSafe}`);
      const beigeStage = ctx.singTheme(null, true);
      assert.strictEqual(beigeStage.over, true);
      assert.strictEqual(beigeStage.light, false);
      ctx.applyTheme("steel");
    } finally {
      ctx.performance.now = origPerfNow;
      vm.runInContext(`calm = ${JSON.stringify(origCalm)};`, ctx);
      p65.sng.an = null;
      p65.sng.buf = null;
      p65.sng.room = null;
      ctx.singFreeStop();
    }
  }

  // Pass 66: Ultimate Player Piano (Disklavier mode), 9-Voice Multi-Engine, CC64 Damper Pedal & 36-File PD/CC0 Pack
  {
    const p66 = getLex(ctx, [
      "MIDI_PATCHES", "MIDI_VEL_CURVES", "MIDI_ROOMS", "MIDI_TONE_DEFAULTS", "MIDI_MAX_VOICES",
      "MIDI_ORIGINALS", "midiOriginalParsed", "midiBase64ToBytes", "midiShapeVelocity",
      "midiSanitizeTone", "midiGetTone", "midiSetTone", "midiBuildImpulse",
      "midiBuildSmf", "midiParse", "midiPedalAt", "midiStart", "midiPause", "midiStop", "midiSeek",
      "midiPosSec", "midiVoice", "midiNoteOn", "midiNoteOff", "midiReleaseAll", "midiPl",
      "midiLibSave", "midiLibList", "midiLibLoad", "midiLibDelete", "midiLibToggleFav", "midiLibSaveBatch",
      "vpSt", "vpSanitizeViewMode", "vpSetViewMode", "vpSanitizeFavList", "vpToggleFav",
      "vpLoadPdPack", "vpBuildCatalog", "vpFilterCatalog", "vpStartRecital", "vpRecitalStep",
      "vpPlayCatalogItem", "vpClearRecitalTimer", "vpTriggerHammer", "vpSyncAutoPedal",
      "vpDrawRoll", "vpBuildDeck", "virtualPianoOpen", "vpSetStage", "LS", "S", "URL"
    ]);
    const origAC66 = ctx.AudioContext;
    const origKV66 = ctx.kvDb;
    const origFetch66 = ctx.fetch;
    const origPerf66 = ctx.performance.now;
    const origCE66 = ctx.document.createElement;
    const origQSA66 = ctx.document.querySelectorAll;
    const origQS66 = ctx.document.querySelector;
    const origPrevAc66 = getLex(ctx, ["ac"]).ac;
    const origPrevBus66 = p66.midiPl.bus;
    const origPrevTone66 = p66.midiGetTone();
    const origView66 = p66.vpSt.viewMode;
    const origFavs66 = [...p66.vpSt.favs];

    let nowMs66 = 2000;
    let acTime66 = 1.0;
    let bufBuilds66 = 0;
    let convsCreated66 = 0;
    ctx.performance.now = () => nowMs66;

    const mkParam66 = (initVal = 0) => ({
      value: initVal,
      setValueAtTime(v) { this.value = v; },
      linearRampToValueAtTime(v) { this.value = v; },
      exponentialRampToValueAtTime(v) { this.value = v; },
      cancelScheduledValues() {},
      setTargetAtTime(v) { this.value = v; },
    });
    const mkNode66 = () => ({
      gain: mkParam66(1), frequency: mkParam66(440), detune: mkParam66(0), Q: mkParam66(1),
      threshold: mkParam66(-14), knee: mkParam66(10), ratio: mkParam66(4),
      attack: mkParam66(0.01), release: mkParam66(0.1), pan: mkParam66(0),
      type: "", buffer: null, loop: false, fftSize: 512, smoothingTimeConstant: 0.5, frequencyBinCount: 256,
      connect() { return this; }, disconnect() {}, start() {}, stop() {},
      getByteFrequencyData() {}, getByteTimeDomainData() {},
    });
    ctx.AudioContext = class MockAudioContext66 {
      get currentTime() { return acTime66; }
      get sampleRate() { return 48000; }
      get state() { return "running"; }
      get destination() { return mkNode66(); }
      resume() { return Promise.resolve(); }
      createGain() { return mkNode66(); }
      createOscillator() { return mkNode66(); }
      createBiquadFilter() { return mkNode66(); }
      createDynamicsCompressor() { return mkNode66(); }
      createConvolver() { convsCreated66++; return mkNode66(); }
      createStereoPanner() { return mkNode66(); }
      createAnalyser() { return mkNode66(); }
      createBuffer(_ch, len) {
        bufBuilds66++;
        const arr = new Float32Array(len);
        return { _tag: bufBuilds66, getChannelData: () => arr };
      }
      createBufferSource() { return mkNode66(); }
    };
    vm.runInContext("ac = null; midiPl.bus = null; if(midiPl.irCache) midiPl.irCache.clear();", ctx);

    const kvMap66 = new Map();
    ctx.kvDb = async (op, key, val) => {
      if (op === "get") return kvMap66.get(key) ?? null;
      if (op === "put") { kvMap66.set(key, val); return true; }
      if (op === "del") { kvMap66.delete(key); return true; }
      return null;
    };
    let fetchCount66 = 0;
    ctx.fetch = async (...a) => { fetchCount66++; return origFetch66(...a); };

    const mkNodeDom66 = tag => {
      const classes = new Set();
      const attrs = new Map();
      const el = {
        tagName: String(tag || "DIV").toUpperCase(),
        style: new Proxy({}, { get: (t, k) => t[k] || "", set: (t, k, v) => { t[k] = v; return true; } }),
        dataset: {},
        children: [],
        _listeners: [],
        textContent: "",
        innerHTML: "",
        value: "",
        title: "",
        hidden: false,
        classList: {
          add: c => classes.add(c),
          remove: c => classes.delete(c),
          toggle: (c, f) => (f === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : f ? classes.add(c) : classes.delete(c)),
          contains: c => classes.has(c),
        },
        get className() { return [...classes].join(" "); },
        set className(v) { classes.clear(); for (const c of String(v || "").trim().split(/\s+/)) if (c) classes.add(c); },
        setAttribute: (k, v) => attrs.set(k, String(v)),
        getAttribute: k => (attrs.has(k) ? attrs.get(k) : null),
        replaceChildren: () => { el.children = []; },
        append: (...nodes) => { for (const n of nodes) if (n && typeof n === "object") el.children.push(n); },
        appendChild: n => { if (n && typeof n === "object") el.children.push(n); return n; },
        addEventListener: (ev, fn) => el._listeners.push({ ev, fn }),
        removeEventListener: (ev, fn) => { el._listeners = el._listeners.filter(l => !(l.ev === ev && l.fn === fn)); },
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 760, height: 156, right: 760, bottom: 156 }),
        click() { if (typeof el.onclick === "function") el.onclick(); },
      };
      return el;
    };

    try {
      // (a) All 9 piano/keyboard patches + velocity curves + cached room IR + tone persistence
      assert.strictEqual(p66.MIDI_PATCHES.length, 9);
      assert.deepStrictEqual([...p66.MIDI_PATCHES], [
        "Concert Grand", "Intimate Felt Upright", "Honky-Tonk Hoedown",
        "Rhodes Mk I", "Wurlitzer 200A", "Harpsichord", "Celesta", "Clavinet D6", "Synth Bell"
      ]);
      for (let p = 0; p < p66.MIDI_PATCHES.length; p++) {
        p66.midiNoteOn(60, 0.85, p);
        p66.midiNoteOff(60);
        p66.midiVoice(64, 0.78, 0.25, p, false, acTime66);
      }
      p66.midiVoice(36, 0.85, 0.2, 0, true, acTime66);
      p66.midiReleaseAll();
      assert(convsCreated66 >= 1, "midiEnsureBus must build stereo convolver bus");
      assert(p66.midiPl.lidShelf && p66.midiPl.sympGain, "acoustic bus must expose lidShelf and sympGain");

      assert(p66.midiShapeVelocity(0.5, "concert") < 0.5);
      assert.strictEqual(p66.midiShapeVelocity(0.5, "medium"), 0.5);
      assert(p66.midiShapeVelocity(0.5, "soft") > 0.5);

      const buildsAfterBoot = bufBuilds66;
      const tHall = p66.midiSetTone({ room: "hall", lid: 0.9, damperRes: 0.8, stereoWidth: 0.95, velCurve: "soft" });
      assert.strictEqual(tHall.room, "hall");
      assert.strictEqual(tHall.velCurve, "soft");
      assert.strictEqual(bufBuilds66, buildsAfterBoot + 1, "first switch to hall builds cached impulse buffer");
      p66.midiSetTone({ room: "parlor" });
      assert.strictEqual(bufBuilds66, buildsAfterBoot + 1, "returning to cached parlor IR must not rebuild buffer");
      p66.midiSetTone({ room: "hall" });
      assert.strictEqual(bufBuilds66, buildsAfterBoot + 1, "returning to cached hall IR must reuse cached buffer");
      assert.strictEqual(p66.LS.get("ra_vptone")?.room, "hall");

      // (b) CC64 Damper Pedal SMF round-trip, sd extension, midiPedalAt, onPedal callback & voice cleanup
      const pedSmf = p66.midiBuildSmf({
        bpm: 120,
        title: "Pedal Study",
        notes: [
          { m: 60, beat: 0.2, dur: 0.4, v: 0.85, ch: 0 },
          { m: 64, beat: 2.5, dur: 0.5, v: 0.80, ch: 0 },
        ],
        pedals: [
          { beat: 0.1, on: true, val: 1, ch: 0 },
          { beat: 2.0, on: false, val: 0, ch: 0 },
        ],
      });
      const parsedPed = p66.midiParse(pedSmf);
      assert.strictEqual(parsedPed.pedals.length, 2);
      assert(parsedPed.notes[0].d < 0.3 && parsedPed.notes[0].sd > 0.85, "CC64 damper extends n.sd until pedal lifts at 1.0s");
      assert.strictEqual(parsedPed.notes[1].sd, parsedPed.notes[1].d, "note outside pedal keeps dry duration");
      assert.strictEqual(p66.midiPedalAt(parsedPed, 0.5).on, true);
      assert.strictEqual(p66.midiPedalAt(parsedPed, 1.05).on, false);

      const pedalLog = [];
      p66.midiStart(parsedPed, { tempo: 1.0, offset: 0, onPedal: on => pedalLog.push(on) });
      assert(pedalLog.includes(true), "midiStart pump must fire onPedal(true) when CC64 goes down");
      assert(p66.midiPl.playVoices.length <= p66.MIDI_MAX_VOICES);
      p66.midiSeek(1.1);
      assert.strictEqual(p66.midiPl.pedalAuto, false);
      p66.midiPause();
      p66.midiStop();

      // (c) All 36 curated PD/CC0 MIDIs + 3 DayAmp Originals parse cleanly with zero fetch calls
      const packCode66 = fs.readFileSync(path.join(ROOT, "vendor", "pd-piano-pack.js"), "utf8");
      vm.runInContext(packCode66, ctx, { filename: "pd-piano-pack.js" });
      fetchCount66 = 0;
      const pack = await p66.vpLoadPdPack();
      assert(pack && Array.isArray(pack.items) && pack.items.length === 36, `expected 36 PD items, got ${pack?.items?.length}`);
      assert.strictEqual(fetchCount66, 0, "loading bundled PD pack from globalThis must make 0 network fetches");

      let pedalPieces66 = 0;
      let foundR11 = null;
      for (const item of pack.items) {
        assert(item.license === "Public Domain" || item.license === "CC0-1.0", `bad license on ${item.id}: ${item.license}`);
        const bytes = p66.midiBase64ToBytes(item.b64);
        assert(bytes.length >= 14 && bytes[0] === 0x4d && bytes[1] === 0x54 && bytes[2] === 0x68 && bytes[3] === 0x64, `${item.id} invalid MThd`);
        const parsed = p66.midiParse(bytes);
        assert(parsed.notes.length >= 1, `${item.id} must have >=1 note`);
        assert(parsed.dur > 0, `${item.id} dur must be >0`);
        for (const n of parsed.notes) assert(n.m >= 0 && n.m <= 127, `${item.id} note out of range: ${n.m}`);
        if (parsed.pedals.length > 0) pedalPieces66++;
        if (item.id === "R11") foundR11 = item;
      }
      assert.strictEqual(pedalPieces66, 13, `expected 13 PD items with CC64 pedals, got ${pedalPieces66}`);
      assert(foundR11 && /2007/.test(foundR11.performanceNote), "R11 must preserve honest 2007 live performance note");

      assert.strictEqual(p66.MIDI_ORIGINALS.length, 3);
      for (const o of p66.MIDI_ORIGINALS) {
        const res = p66.midiOriginalParsed(o.id);
        assert(res.parsed.notes.length >= 20, `${o.id} original notes`);
        assert(res.parsed.pedals.length >= 2, `${o.id} original pedals`);
        assert(res.parsed.dur > 5, `${o.id} original dur`);
      }

      // (d) Bulk save, library favorites, unified catalog filtering, recital queue & all 3 Disklavier views
      const makeFakeFile66 = (name, bytes) => ({
        name, size: bytes.length,
        async arrayBuffer() { return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength); },
      });
      const smfA = p66.midiBuildSmf({ bpm: 120, title: "Alpha Etude", notes: [{ m: 60, beat: 0, dur: 1, v: 0.8 }] });
      const smfB = p66.midiBuildSmf({ bpm: 130, title: "Beta Mazurka", notes: [{ m: 64, beat: 0, dur: 1, v: 0.8 }] });
      const b1 = await p66.midiLibSaveBatch([
        makeFakeFile66("alpha.mid", smfA),
        makeFakeFile66("beta.midi", smfB),
        makeFakeFile66("readme.txt", new Uint8Array([65, 66, 67])),
      ]);
      assert.strictEqual(b1.saved.length, 2);
      assert.strictEqual(b1.skipped.length, 1);
      const bDup = await p66.midiLibSaveBatch([makeFakeFile66("alpha.mid", smfA)]);
      assert.strictEqual(bDup.saved.length, 0);
      assert.strictEqual(bDup.skipped.length, 1);

      const tFav1 = await p66.midiLibToggleFav(b1.saved[0].entry.id);
      assert.strictEqual(tFav1.fav, true);
      const pdFavOn = await p66.vpToggleFav("pd:R01");
      assert.strictEqual(pdFavOn, true);

      const catAll = p66.vpBuildCatalog(await p66.midiLibList(), pack);
      assert.strictEqual(catAll.length, 41, "36 PD + 3 Originals + 2 user lib items = 41");
      const r11Cat = catAll.find(it => it.uid === "pd:R11");
      assert(r11Cat && r11Cat.sourceKind === "modern_live_performance_2007");
      const ragJoplin = p66.vpFilterCatalog(catAll, { lane: "ragtime", search: "entertainer" });
      assert(ragJoplin.some(it => it.uid === "pd:R11"));
      const favOnly = p66.vpFilterCatalog(catAll, { favOnly: true });
      assert(favOnly.some(it => it.uid === "pd:R01") && favOnly.some(it => it.kind === "lib"));

      const calls66 = { fillRect: 0, fillText: 0, stroke: 0 };
      const mkCanvas66 = () => {
        const cv = {
          width: 760, height: 156, clientWidth: 760, clientHeight: 156,
          getBoundingClientRect: () => ({ left: 0, top: 0, width: 760, height: 156, right: 760, bottom: 156 }),
          getContext: () => ({
            canvas: cv, fillStyle: "#000", strokeStyle: "#000", lineWidth: 1, font: "10px sans-serif", textAlign: "left",
            clearRect() {},
            fillRect() { calls66.fillRect++; },
            strokeRect() {},
            beginPath() {},
            moveTo() {},
            lineTo() {},
            stroke() { calls66.stroke++; },
            arc() {},
            fill() {},
            roundRect() {},
            fillText() { calls66.fillText++; },
            createLinearGradient: () => ({ addColorStop() {} }),
            createRadialGradient: () => ({ addColorStop() {} }),
          }),
        };
        return cv;
      };
      ctx.document.createElement = mkNodeDom66;
      ctx.document.querySelectorAll = sel => {
        if (sel.includes(".vp_k")) return [];
        if (sel.includes("#vp_pd_pills") || sel.includes("#vp_pd_list")) return [];
        return origQSA66(sel);
      };
      const deckHost66 = mkNodeDom66("div");
      const colOf66 = p66.vpBuildDeck(deckHost66, () => {}, () => {}, "88");
      assert.strictEqual(colOf66.size, 88);

      p66.vpSt.open = true;
      p66.vpSt.colOf = colOf66;
      const started = await p66.vpStartRecital({ lane: "originals", shuffle: false });
      assert(started && started.notes.length > 0 && p66.vpSt.recitalOn && p66.vpSt.recitalQueue.length === 3);
      assert.strictEqual(p66.midiPl.playing, true);
      await p66.vpRecitalStep(1, false);
      assert.strictEqual(p66.vpSt.recitalIdx, 1);

      p66.vpTriggerHammer(60, 0.9);
      p66.vpSyncAutoPedal(true);
      const cv66 = mkCanvas66();
      assert.strictEqual(p66.vpSetViewMode("disklavier"), "disklavier");
      p66.vpDrawRoll(cv66, colOf66);
      assert.strictEqual(p66.vpSetViewMode("next"), "hammers");
      p66.vpDrawRoll(cv66, colOf66);
      assert.strictEqual(p66.vpSetViewMode("next"), "roll");
      p66.vpDrawRoll(cv66, colOf66);
      assert(calls66.fillRect > 10 && calls66.stroke > 5 && calls66.fillText >= 2, "all 3 Disklavier views must draw canvas geometry and damper badge");

      await p66.midiLibDelete(b1.saved[0].entry.id);
      await p66.midiLibDelete(b1.saved[1].entry.id);
    } finally {
      p66.vpClearRecitalTimer();
      p66.vpSt.recitalOn = false;
      p66.vpSt.open = false;
      p66.vpSt.stage = false;
      p66.vpSt.hammers.clear();
      p66.vpSyncAutoPedal(false);
      p66.midiStop();
      p66.midiReleaseAll();
      p66.midiSetTone(origPrevTone66, false);
      ctx.localStorage.removeItem("ra_vptone");
      ctx.localStorage.removeItem("ra_vpview");
      ctx.localStorage.removeItem("ra_vpfavs");
      p66.vpSt.viewMode = origView66;
      p66.vpSt.favs = new Set(origFavs66);
      ctx.kvDb = origKV66;
      ctx.fetch = origFetch66;
      ctx.performance.now = origPerf66;
      ctx.AudioContext = origAC66;
      ctx.document.createElement = origCE66;
      ctx.document.querySelectorAll = origQSA66;
      ctx.document.querySelector = origQS66;
      ctx.__prevAc66 = origPrevAc66; ctx.__prevBus66 = origPrevBus66;
      vm.runInContext("ac = __prevAc66; midiPl.bus = __prevBus66; delete globalThis.__prevAc66; delete globalThis.__prevBus66;", ctx);
    }
  }

  // ---- Pass 67: Daypardy! Live Twitch Chat & Channel Points Show Mode ----
  {
    const p67 = getLex(ctx, [
      "TWITCH_SHOW_LIMITS", "TWITCH_ALLOWED_OUTBOUND_IRC", "twitchNormalizeChannel",
      "twitchValidateId", "twitchSanitizeDisplayName", "twitchAllowedWsUrl",
      "twitchAllowedHttpUrl", "twitchParseChatCommand", "twitchParsePickInput",
      "twitchUnescapeIrcTag", "twitchParseIrcLine", "twitchAllowOutboundIrc",
      "twitchValidateEventSubMessage", "twitchPickHintElimination",
      "twitchResolveVotePlurality", "twitchCreateAdmissionGate",
      "twitchCreateIrcClient", "twitchCreateChannelPointsClient",
      "twitchShow", "twitchShowTeardown", "twitchShowIsConsentPending",
      "jeopardyOpen", "partyHost", "partyHostOpen", "partyHostBox",
      "partyStage", "partyStageSet", "partyStageOn", "resetBonusCleanup",
    ]);

    // 1. All 27 parser vectors + channel / display / pick / IRC / outbound gates
    const vectors67 = [
      { input: "!buzz", valid: true, action: "buzz", value: null },
      { input: "!BUZZ", valid: true, action: "buzz", value: null },
      { input: "!buzz now", valid: false },
      { input: "!buzz ", valid: false },
      { input: "!a", valid: true, action: "vote", value: 0 },
      { input: "!B", valid: true, action: "vote", value: 1 },
      { input: "!c", valid: true, action: "vote", value: 2 },
      { input: "!d", valid: true, action: "vote", value: 3 },
      { input: "!e", valid: false },
      { input: "!a because", valid: false },
      { input: "!wager 5", valid: true, action: "wager", value: 5 },
      { input: "!wager 500", valid: true, action: "wager", value: 500 },
      { input: "!WAGER 1000", valid: true, action: "wager", value: 1000 },
      { input: "!wager 0", valid: false },
      { input: "!wager -5", valid: false },
      { input: "!wager 5.0", valid: false },
      { input: "!wager 1e3", valid: false },
      { input: "!wager 0500", valid: false },
      { input: "!wager\t500", valid: false },
      { input: "!wager 500 please", valid: false },
      { input: "!wager ١٠٠", valid: false },
      { input: "!pick A200", valid: false },
      { input: "<img src=x onerror=alert(1)>", valid: false },
      { input: "hello everyone", valid: false },
      { input: "!buzz\nPRIVMSG #other :spam", valid: false },
      { input: "!a\rJOIN #other", valid: false },
      { input: "!wager 99999999999999999999999999999999999999999999999999999999999999999", valid: false },
    ];
    for (const vec of vectors67) {
      const res = p67.twitchParseChatCommand(vec.input);
      if (vec.valid) {
        assert(res && res.action === vec.action && res.value === vec.value, `expected valid vector ${vec.input}, got ${JSON.stringify(res)}`);
      } else {
        assert.strictEqual(res, null, `expected rejected vector ${vec.input}`);
      }
    }

    assert.strictEqual(p67.twitchNormalizeChannel("#NorthernLion"), "northernlion");
    assert.strictEqual(p67.twitchNormalizeChannel("ab"), "");
    assert.strictEqual(p67.twitchNormalizeChannel("https://twitch.tv/foo"), "");
    assert.strictEqual(p67.twitchSanitizeDisplayName("  \u202eHello\x07  World  123456789012345  "), "Hello World 12345678");
    assert.deepStrictEqual(JSON.parse(JSON.stringify(p67.twitchParsePickInput("c400", 6))), { col: 2, colLetter: "C", val: 400 });
    assert.strictEqual(p67.twitchParsePickInput("G400", 6), null);
    assert.strictEqual(p67.twitchParsePickInput("A200 ", 6), null);

    const ircMsg = p67.twitchParseIrcLine("@badge-info=;display-name=Alice\\sOne;id=msg-1;user-id=u-42 :alice!alice@alice.tmi.twitch.tv PRIVMSG #dayamp :!buzz");
    assert(ircMsg && ircMsg.kind === "PRIVMSG" && ircMsg.channel === "dayamp" && ircMsg.userId === "u-42" && ircMsg.displayName === "Alice One" && ircMsg.text === "!buzz");
    assert.strictEqual(p67.twitchParseIrcLine("@id=msg-2 :anon PRIVMSG #dayamp :!buzz"), null);
    assert.strictEqual(p67.twitchAllowOutboundIrc("PONG :tmi.twitch.tv"), true);
    assert.strictEqual(p67.twitchAllowOutboundIrc("PRIVMSG #dayamp :hi"), false);
    assert.strictEqual(p67.twitchAllowOutboundIrc("JOIN #a\r\nPRIVMSG #b :x"), false);

    assert.strictEqual(p67.twitchPickHintElimination(2, new Set([0])), 1);
    assert.strictEqual(p67.twitchResolveVotePlurality([2, 2, 0, 0]).winner, -1);
    assert.strictEqual(p67.twitchResolveVotePlurality([2, 3, 1, 0]).winner, 1);

    // 2. Bounded admission gate: 100 competing buzzes, repeat votes across name change, stale epoch/round, 10k flood
    const gate = p67.twitchCreateAdmissionGate();
    gate.newEpoch("clue:1");
    const dispatched = [];
    for (let i = 0; i < 100; i++) {
      const r = gate.admit({
        v: 1, epoch: gate.epoch, round_id: "clue:1", source: "twitch-irc",
        source_event_id: "ev-" + i, user_id: "u-" + i, display_name: "User" + i, action: "buzz", value: null,
      }, 1000);
      assert.strictEqual(r.ok, true);
    }
    gate.drainSerial(it => dispatched.push(it));
    assert.strictEqual(dispatched.length, 100);
    // Repeat vote by same user_id despite display-name change is rejected
    assert.strictEqual(gate.admit({
      v: 1, epoch: gate.epoch, round_id: "clue:1", source: "twitch-irc",
      source_event_id: "v-1", user_id: "u-99", display_name: "OldName", action: "vote", value: 1,
    }, 2500).ok, true);
    assert.strictEqual(gate.admit({
      v: 1, epoch: gate.epoch, round_id: "clue:1", source: "twitch-irc",
      source_event_id: "v-2", user_id: "u-99", display_name: "NewName", action: "vote", value: 2,
    }, 2600).ok, false);
    // Stale epoch/round rejected before queue
    assert.strictEqual(gate.admit({
      v: 1, epoch: gate.epoch - 1, round_id: "clue:1", source: "twitch-irc",
      source_event_id: "stale-1", user_id: "u-500", display_name: "Stale", action: "buzz", value: null,
    }, 2700).ok, false);
    // 10,000 message flood stays bounded
    for (let i = 0; i < 10000; i++) {
      gate.admit({
        v: 1, epoch: gate.epoch, round_id: "clue:1", source: "twitch-irc",
        source_event_id: "flood-" + i, user_id: "fu-" + (i % 500), display_name: "Flood", action: "vote", value: i % 4,
      }, 5000);
    }
    const snapGate = gate.snapshotCounters();
    assert(snapGate.queued <= 256, "pending queue cap 256");
    assert(snapGate.dedupeSize <= 10000, "dedupe cap 10000");

    // Same-round newRound() must be a no-op (preserving roundBuzzUsers, roundVoteUsers, pendingQueue)
    gate.newEpoch("clue:same");
    assert.strictEqual(gate.admit({
      v: 1, epoch: gate.epoch, round_id: "clue:same", source: "twitch-irc",
      source_event_id: "same-bz-1", user_id: "u-s1", display_name: "Same1", action: "buzz", value: null,
    }, 6000).ok, true);
    assert.strictEqual(gate.admit({
      v: 1, epoch: gate.epoch, round_id: "clue:same", source: "twitch-irc",
      source_event_id: "same-vt-1", user_id: "u-s1", display_name: "Same1", action: "vote", value: 0,
    }, 6001).ok, true);
    assert.strictEqual(gate.admit({
      v: 1, epoch: gate.epoch, round_id: "clue:same", source: "twitch-irc",
      source_event_id: "same-vt-q", user_id: "u-sq", display_name: "SameQ", action: "vote", value: 1,
    }, 6002).ok, true);
    assert.strictEqual(gate.newRound("clue:same"), false, "unchanged roundId must be a no-op");
    assert.strictEqual(gate.snapshotCounters().queued, 3, "same-round call must not wipe pendingQueue");
    const dupeSameVote = gate.admit({
      v: 1, epoch: gate.epoch, round_id: "clue:same", source: "twitch-irc",
      source_event_id: "same-vt-2", user_id: "u-s1", display_name: "Same1", action: "vote", value: 2,
    }, 6003);
    assert.strictEqual(dupeSameVote.ok, false);
    assert.strictEqual(dupeSameVote.reason, "user_already_voted");
    const dupeSameBuzz = gate.admit({
      v: 1, epoch: gate.epoch, round_id: "clue:same", source: "twitch-irc",
      source_event_id: "same-bz-2", user_id: "u-s1", display_name: "Same1", action: "buzz", value: null,
    }, 6004);
    assert.strictEqual(dupeSameBuzz.ok, false);
    assert.strictEqual(dupeSameBuzz.reason, "user_already_buzzed");
    const sameDrained = [];
    assert.strictEqual(gate.drainSerial(it => sameDrained.push(it)), 3);
    assert.strictEqual(gate.newRound("clue:next"), true, "distinct roundId must reset round state");
    assert.strictEqual(gate.admit({
      v: 1, epoch: gate.epoch, round_id: "clue:next", source: "twitch-irc",
      source_event_id: "next-vt-1", user_id: "u-s1", display_name: "Same1", action: "vote", value: 3,
    }, 6005).ok, true);
    gate.newEpoch("clue:next");
    assert.strictEqual(gate.admit({
      v: 1, epoch: gate.epoch, round_id: "clue:next", source: "twitch-irc",
      source_event_id: "epoch-vt-1", user_id: "u-s1", display_name: "Same1", action: "vote", value: 0,
    }, 6006).ok, true, "newEpoch force-clears even matching roundId");

    // 3. Read-only IRC client: PING->PONG, NOTICE auth fail->DEGRADED no retry, disconnect cancels retry & stale gen
    {
      const sockets = [];
      const timers = new Map();
      let tidSeq = 1;
      const cmds = [];
      const states = [];
      const irc = p67.twitchCreateIrcClient({
        wsFactory: url => {
          const s = { url, readyState: 1, sent: [], closed: false, send(m) { this.sent.push(m); }, close() { this.closed = true; this.readyState = 3; } };
          sockets.push(s);
          return s;
        },
        setTimer: (fn, ms) => { const id = tidSeq++; timers.set(id, { fn, ms }); return id; },
        clearTimer: id => { timers.delete(id); },
        random: () => 0.5,
        onCommand: c => cmds.push(c),
        onStateChange: st => states.push(st.status),
      });
      assert.strictEqual(irc.connect("#DayAmpShow"), true);
      const s1 = sockets[0];
      s1.onopen();
      assert(s1.sent.every(line => p67.twitchAllowOutboundIrc(line.trim())), "only allowed IRC commands sent");
      s1.onmessage({ data: "PING :tmi.twitch.tv\r\n" });
      assert(s1.sent.some(line => line.startsWith("PONG :tmi.twitch.tv")));
      s1.onmessage({ data: "@id=m1;user-id=u1;display-name=Player1 :p1!p1@tmi.twitch.tv PRIVMSG #dayampshow :!buzz\r\n" });
      assert.strictEqual(cmds.length, 1);
      // Unexpected close triggers backoff retry; disconnect cancels retry & ignores stale socket
      s1.onclose();
      assert.strictEqual(timers.size, 1);
      irc.disconnect("OFF");
      assert.strictEqual(timers.size, 0);
      s1.onmessage({ data: "@id=m2;user-id=u2;display-name=Stale :p2!p2@tmi.twitch.tv PRIVMSG #dayampshow :!buzz\r\n" });
      assert.strictEqual(cmds.length, 1, "stale disconnected IRC socket must not emit");
      // Auth NOTICE enters DEGRADED with zero retry timers
      irc.connect("dayampshow");
      const s2 = sockets[1];
      s2.onopen();
      s2.onmessage({ data: ":tmi.twitch.tv NOTICE * :Login authentication failed\r\n" });
      assert.strictEqual(irc.getStatus().status, "DEGRADED");
      assert.strictEqual(timers.size, 0);
      irc.disconnect("CLOSED");

      // Open socket disconnect must send QUIT before clearing ws/closing
      irc.connect("dayampshow");
      const s3 = sockets[2];
      s3.onopen();
      irc.disconnect("OFF");
      assert(s3.sent.some(line => line === "QUIT\r\n"), "disconnect on open socket must send IRC QUIT");
      assert.strictEqual(s3.closed, true);
    }

    // 4. Optional Channel Points PKCE, fail-closed auth checks, DCF, & 100-cycle EventSub soak
    {
      const winListeners = new Map();
      const sockets = [];
      const timers = new Map();
      let tid = 1;
      let subPosts = 0;
      let fetchMode = "ok";
      const fakePopup = { closed: false, closeCalled: false, close() { this.closed = true; this.closeCalled = true; } };
      const cpEvents = [];
      let dcfCodeSeen = null;

      const cp = p67.twitchCreateChannelPointsClient({
        isStageOn: () => false,
        wsFactory: url => {
          const s = { url, readyState: 1, sent: [], closed: false, close() { this.closed = true; this.readyState = 3; } };
          sockets.push(s);
          return s;
        },
        openPopup: url => {
          assert(url.includes("code_challenge_method=S256") && !url.includes("client_secret") && url.includes("response_type=code"));
          return fakePopup;
        },
        addWinListener: (ev, fn) => {
          if (!winListeners.has(ev)) winListeners.set(ev, new Set());
          winListeners.get(ev).add(fn);
        },
        removeWinListener: (ev, fn) => { winListeners.get(ev)?.delete(fn); },
        setTimer: (fn, ms) => { const id = tid++; timers.set(id, { fn, ms }); return id; },
        clearTimer: id => timers.delete(id),
        setIntervalFn: () => 0,
        clearIntervalFn: () => {},
        fetchFn: async (url, reqOpts) => {
          const bodyStr = String(reqOpts?.body || "");
          assert(!bodyStr.includes("client_secret"), "client_secret must never be sent");
          if (url.includes("/oauth2/device")) {
            return { ok: true, status: 200, json: async () => ({ device_code: "dc-1", user_code: "ABCD-1234", verification_uri: "https://id.twitch.tv/activate", expires_in: 600, interval: 1 }) };
          }
          if (url.includes("/oauth2/token")) {
            return { ok: true, status: 200, json: async () => ({ access_token: "tok-ephemeral-123" }) };
          }
          if (url.includes("/oauth2/validate")) {
            if (fetchMode === "wrong_user") return { ok: true, status: 200, json: async () => ({ client_id: "cid-1", scopes: ["channel:read:redemptions"], expires_in: 3600, user_id: "other-mod-999" }) };
            if (fetchMode === "bad_scope") return { ok: true, status: 200, json: async () => ({ client_id: "cid-1", scopes: ["chat:read"], expires_in: 3600, user_id: "bc-1" }) };
            if (fetchMode === "expired") return { ok: true, status: 200, json: async () => ({ client_id: "cid-1", scopes: ["channel:read:redemptions"], expires_in: 0, user_id: "bc-1" }) };
            return { ok: true, status: 200, json: async () => ({ client_id: "cid-1", scopes: ["channel:read:redemptions"], expires_in: 3600, user_id: "bc-1" }) };
          }
          if (url.includes("/helix/eventsub/subscriptions")) {
            subPosts++;
            return { ok: true, status: 202, json: async () => ({ data: [{ id: "sub-" + subPosts }] }) };
          }
          return { ok: false, status: 404, json: async () => ({}) };
        },
        onRedemption: r => cpEvents.push(r),
      });

      const rMap = new Map([["rew-pick", { action: "pick" }], ["rew-hint", { action: "hint" }], ["rew-bg", { action: "backdrop", backdropId: "cyber:overdrive" }]]);

      // Wrong state fails closed; wrong origin/source ignored; replay fails
      fakePopup.closed = false;
      const pkceProm1 = cp.startPkceConsent({ clientId: "cid-1", broadcasterUserId: "bc-1", rewardMap: rMap, redirectUri: "http://127.0.0.1:8600/oauth-callback.html" });
      assert.strictEqual(cp.isConsentPending(), true);
      const msgCbs = [...(winListeners.get("message") || [])];
      for (const fn of msgCbs) await fn({ origin: "https://evil.example", source: fakePopup, data: { type: "dayamp-twitch-oauth-cb", code: "c0", state: "wrong" } });
      assert.strictEqual(cp.isConsentPending(), true, "wrong origin message must be ignored");
      for (const fn of msgCbs) await fn({ origin: "http://127.0.0.1:8600", source: {}, data: { type: "dayamp-twitch-oauth-cb", code: "c0", state: "wrong" } });
      assert.strictEqual(cp.isConsentPending(), true, "wrong source popup message must be ignored");
      for (const fn of msgCbs) await fn({ origin: "http://127.0.0.1:8600", source: fakePopup, data: { type: "dayamp-twitch-oauth-cb", code: "c0", state: "bad-state" } });
      const resBadState = await pkceProm1;
      assert.strictEqual(resBadState.ok, false);

      // Fail-closed token validation checks (moderator mismatch, bad scope, expired)
      for (const mode of ["wrong_user", "bad_scope", "expired"]) {
        fetchMode = mode;
        await assert.rejects(() => cp.activateTokenSession("tok-ephemeral-123", "cid-1", "bc-1", rMap), /mismatch|scope|Expired|must match/i);
      }

      // Valid Device Code Flow + EventSub 100-cycle directed reconnect + overlap dedupe + storage isolation
      fetchMode = "ok";
      const dcfProm = cp.startDeviceCodeFlow({
        clientId: "cid-1", broadcasterUserId: "bc-1", rewardMap: rMap, pollMs: 1,
        onCode: info => { dcfCodeSeen = info; },
      });
      await new Promise(r => setTimeout(r, 15));
      for (const [, t] of [...timers]) { timers.clear(); t.fn(); }
      const dcfRes = await dcfProm;
      assert.strictEqual(dcfRes.ok, true);
      assert(dcfCodeSeen && dcfCodeSeen.userCode === "ABCD-1234");
      assert.strictEqual(ctx.localStorage.getItem("ra_tok"), null, "Twitch token must never touch localStorage");

      const es1 = sockets[0];
      await es1.onmessage({ data: JSON.stringify({ metadata: { message_id: "w-1", message_type: "session_welcome" }, payload: { session: { id: "sess-1", keepalive_timeout_seconds: 10 } } }) });
      await new Promise(r => setImmediate(r));
      assert.strictEqual(subPosts, 1);

      // Unknown reward ID & title-only check ignored; valid pick & hint accepted; directed reconnect carries sub
      es1.onmessage({ data: JSON.stringify({
        metadata: { message_id: "n-bad-rew", message_type: "notification", subscription_type: "channel.channel_points_custom_reward_redemption.add", subscription_version: "1" },
        payload: { subscription: { id: "sub-1", type: "channel.channel_points_custom_reward_redemption.add", version: "1" }, event: { id: "red-0", broadcaster_user_id: "bc-1", user_id: "v-1", user_name: "Bob", reward: { id: "unknown-id", title: "Daypardy Clue Pick" }, user_input: "B400" } },
      }) });
      assert.strictEqual(cpEvents.length, 0);

      for (let cyc = 1; cyc <= 100; cyc++) {
        const curSock = sockets[sockets.length - 1];
        curSock.onmessage({ data: JSON.stringify({
          metadata: { message_id: "w-rec-" + cyc, message_type: "session_reconnect" },
          payload: { session: { reconnect_url: "wss://eventsub.wss.twitch.tv/ws?r=" + cyc } },
        }) });
        const nxtSock = sockets[sockets.length - 1];
        assert.notStrictEqual(nxtSock, curSock);
        nxtSock.onmessage({ data: JSON.stringify({
          metadata: { message_id: "w-wel-" + cyc, message_type: "session_welcome" },
          payload: { session: { id: "sess-rec-" + cyc, keepalive_timeout_seconds: 10 } },
        }) });
      }
      assert.strictEqual(subPosts, 1, "directed reconnects must carry subscription without re-POSTing");
      sockets[sockets.length - 1].onmessage({ data: JSON.stringify({
        metadata: { message_id: "n-pick-1", message_type: "notification", subscription_type: "channel.channel_points_custom_reward_redemption.add", subscription_version: "1" },
        payload: { subscription: { id: "sub-1", type: "channel.channel_points_custom_reward_redemption.add", version: "1" }, event: { id: "red-1", broadcaster_user_id: "bc-1", user_id: "v-1", user_name: "Bob", reward: { id: "rew-pick", title: "Pick" }, user_input: "B400" } },
      }) });
      assert.strictEqual(cpEvents.length, 1);
      assert.strictEqual(cpEvents[0].action, "pick");
      cp.disconnect("CLOSED");
      assert.strictEqual(cp.getStatus().hasSession, false);
    }

    // 4b. Regression suite for OAuth/DCF async races, negotiated keepalive, missing subId, and directed-reconnect double-close
    {
      const winL2 = new Map();
      const sockets2 = [];
      const timers2 = new Map();
      let tid2 = 1;
      const events2 = [];
      const fakePop2 = { closed: false, close() { this.closed = true; } };
      let pendingValRes = null;
      let pendingTokRes = null;
      let pendingSubRes = null;
      let subRespMode = "empty";
      const rMap2 = new Map([["rew-pick", { action: "pick" }]]);

      const cp2 = p67.twitchCreateChannelPointsClient({
        isStageOn: () => false,
        wsFactory: url => {
          const s = { url, readyState: 1, closed: false, close() { this.closed = true; this.readyState = 3; } };
          sockets2.push(s);
          return s;
        },
        openPopup: () => fakePop2,
        addWinListener: (ev, fn) => {
          if (!winL2.has(ev)) winL2.set(ev, new Set());
          winL2.get(ev).add(fn);
        },
        removeWinListener: (ev, fn) => { winL2.get(ev)?.delete(fn); },
        setTimer: (fn, ms) => { const id = tid2++; timers2.set(id, { fn, ms }); return id; },
        clearTimer: id => timers2.delete(id),
        setIntervalFn: () => 0,
        clearIntervalFn: () => {},
        random: () => 0.5,
        fetchFn: url => {
          if (url.includes("/oauth2/device")) {
            return Promise.resolve({ ok: true, status: 200, json: async () => ({ device_code: "dc-2", user_code: "WXYZ-9999", verification_uri: "https://id.twitch.tv/activate", expires_in: 600, interval: 1 }) });
          }
          if (url.includes("/oauth2/token")) {
            if (pendingTokRes === "defer") {
              return new Promise(res => { pendingTokRes = res; });
            }
            return Promise.resolve({ ok: true, status: 200, json: async () => ({ access_token: "tok-2" }) });
          }
          if (url.includes("/oauth2/validate")) {
            if (pendingValRes === "defer") {
              return new Promise(res => { pendingValRes = res; });
            }
            return Promise.resolve({ ok: true, status: 200, json: async () => ({ client_id: "cid-1", scopes: ["channel:read:redemptions"], expires_in: 3600, user_id: "bc-1" }) });
          }
          if (url.includes("/helix/eventsub/subscriptions")) {
            if (pendingSubRes === "defer") {
              return new Promise(res => { pendingSubRes = res; });
            }
            if (subRespMode === "empty") {
              return Promise.resolve({ ok: true, status: 202, json: async () => ({ data: [{}] }) });
            }
            return Promise.resolve({ ok: true, status: 202, json: async () => ({ data: [{ id: "sub-real" }] }) });
          }
          return Promise.resolve({ ok: false, status: 404, json: async () => ({}) });
        },
        onRedemption: r => events2.push(r),
      });

      // Finding 2a: disconnect() during in-flight /oauth2/validate must not create a zombie socket/session
      pendingValRes = "defer";
      const zValProm = cp2.activateTokenSession("tok-z", "cid-1", "bc-1", rMap2);
      assert.strictEqual(typeof pendingValRes, "function");
      cp2.disconnect("CLOSED");
      pendingValRes({ ok: true, status: 200, json: async () => ({ client_id: "cid-1", scopes: ["channel:read:redemptions"], expires_in: 3600, user_id: "bc-1" }) });
      assert.strictEqual(await zValProm, false);
      assert.strictEqual(cp2.getStatus().hasSession, false);
      assert.strictEqual(cp2.getStatus().status, "CLOSED");
      assert.strictEqual(sockets2.length, 0);

      // Finding 2a (PKCE token exchange interrupted by disconnect)
      pendingValRes = null;
      pendingTokRes = "defer";
      fakePop2.closed = false;
      let capturedState2 = "";
      const cp2Auth = p67.twitchCreateChannelPointsClient({
        isStageOn: () => false,
        wsFactory: url => { const s = { url, readyState: 1, closed: false, close() { this.closed = true; } }; sockets2.push(s); return s; },
        openPopup: url => { capturedState2 = new URL(url).searchParams.get("state") || ""; return fakePop2; },
        addWinListener: (ev, fn) => { if (!winL2.has(ev)) winL2.set(ev, new Set()); winL2.get(ev).add(fn); },
        removeWinListener: (ev, fn) => { winL2.get(ev)?.delete(fn); },
        setTimer: (fn, ms) => { const id = tid2++; timers2.set(id, { fn, ms }); return id; },
        clearTimer: id => timers2.delete(id),
        setIntervalFn: () => 0,
        clearIntervalFn: () => {},
        fetchFn: url => {
          if (url.includes("/oauth2/token")) return new Promise(res => { pendingTokRes = res; });
          return Promise.resolve({ ok: true, status: 200, json: async () => ({ client_id: "cid-1", scopes: ["channel:read:redemptions"], expires_in: 3600, user_id: "bc-1" }) });
        },
      });
      const pkceZ = cp2Auth.startPkceConsent({ clientId: "cid-1", broadcasterUserId: "bc-1", rewardMap: rMap2, redirectUri: "http://127.0.0.1:8600/oauth-callback.html" });
      for (const fn of [...(winL2.get("message") || [])]) {
        fn({ origin: "http://127.0.0.1:8600", source: fakePop2, data: { type: "dayamp-twitch-oauth-cb", code: "code-z", state: capturedState2 } });
      }
      await new Promise(r => setImmediate(r));
      assert.strictEqual(typeof pendingTokRes, "function");
      cp2Auth.disconnect("CLOSED");
      pendingTokRes({ ok: true, status: 200, json: async () => ({ access_token: "tok-z2" }) });
      const pkceZRes = await pkceZ;
      assert.strictEqual(pkceZRes.ok, false);
      assert.strictEqual(cp2Auth.getStatus().hasSession, false);
      assert.strictEqual(cp2Auth.getStatus().status, "CLOSED");
      assert.strictEqual(sockets2.length, 0);

      // Finding 2b: DCF poll timer cleared on disconnect and stale loop does not wipe a subsequent PKCE flow
      pendingTokRes = null;
      const dcfZ = cp2.startDeviceCodeFlow({ clientId: "cid-1", broadcasterUserId: "bc-1", rewardMap: rMap2, pollMs: 5000 });
      for (let i = 0; i < 10 && timers2.size === 0; i++) await new Promise(r => setImmediate(r));
      assert.strictEqual(timers2.size, 1, "DCF poll timer must be armed");
      cp2.disconnect("OFF");
      assert.strictEqual(timers2.size, 0, "disconnect must immediately clear DCF poll timer");
      fakePop2.closed = false;
      const pkceAfter = cp2.startPkceConsent({ clientId: "cid-1", broadcasterUserId: "bc-1", rewardMap: rMap2, redirectUri: "http://127.0.0.1:8600/oauth-callback.html" });
      assert.strictEqual((await dcfZ).ok, false);
      assert.strictEqual(cp2.getStatus().status, "CONSENT", "stale DCF exit must preserve new PKCE CONSENT status");
      assert.strictEqual(cp2.getStatus().consentPending, true);
      cp2.disconnect("OFF");
      await pkceAfter;

      // Findings 3 & 4: negotiated 60s keepalive, drop notification without subscriptionId, and directed-reconnect double-close
      pendingSubRes = "defer";
      await cp2.activateTokenSession("tok-live", "cid-1", "bc-1", rMap2);
      const s0 = sockets2[sockets2.length - 1];
      s0.onmessage({ data: JSON.stringify({ metadata: { message_id: "w-60", message_type: "session_welcome" }, payload: { session: { id: "sess-60", keepalive_timeout_seconds: 60 } } }) });
      assert([...timers2.values()].some(t => t.ms === 65000), "welcome with 60s keepalive must arm 65000ms timer");
      // Notification while subscriptionId is still empty must be ignored (Finding 4b)
      s0.onmessage({ data: JSON.stringify({
        metadata: { message_id: "n-early", message_type: "notification", subscription_type: "channel.channel_points_custom_reward_redemption.add", subscription_version: "1" },
        payload: { subscription: { id: "forged-sub", type: "channel.channel_points_custom_reward_redemption.add", version: "1" }, event: { id: "red-early", broadcaster_user_id: "bc-1", user_id: "v-1", user_name: "Bob", reward: { id: "rew-pick", title: "Pick" }, user_input: "A200" } },
      }) });
      assert.strictEqual(events2.length, 0, "notification before subscriptionId must be dropped");
      // Helix response missing data[0].id must trigger reconnect instead of LIVE
      pendingSubRes({ ok: true, status: 202, json: async () => ({ data: [{}] }) });
      await new Promise(r => setImmediate(r));
      assert.strictEqual(cp2.getStatus().status, "CONNECTING", "missing subscription id must not enter LIVE");

      // Trigger backoff timer into clean session with real subscription id
      pendingSubRes = null;
      subRespMode = "real";
      const backoffEntry = [...timers2.entries()].find(([, t]) => t.ms < 65000);
      assert(backoffEntry, "missing subscription id must schedule backoff reconnect");
      timers2.delete(backoffEntry[0]);
      backoffEntry[1].fn();
      const s1 = sockets2[sockets2.length - 1];
      assert.notStrictEqual(s1, s0);
      s1.onmessage({ data: JSON.stringify({ metadata: { message_id: "w-real", message_type: "session_welcome" }, payload: { session: { id: "sess-real", keepalive_timeout_seconds: 60 } } }) });
      await new Promise(r => setImmediate(r));
      assert.strictEqual(cp2.getStatus().status, "LIVE");
      assert.strictEqual(cp2.getStatus().subActive, true);

      // Keepalive & notifications must preserve 65000ms keepalive timeout (Finding 3)
      const clearKeepalives = () => { for (const [k, v] of [...timers2]) if (v.ms === 65000 || v.ms === 15000) timers2.delete(k); };
      clearKeepalives();
      s1.onmessage({ data: JSON.stringify({ metadata: { message_id: "ka-1", message_type: "session_keepalive" }, payload: {} }) });
      assert([...timers2.values()].some(t => t.ms === 65000) && ![...timers2.values()].some(t => t.ms === 15000), "session_keepalive must re-arm 65000ms timer");
      clearKeepalives();
      s1.onmessage({ data: JSON.stringify({
        metadata: { message_id: "n-ok", message_type: "notification", subscription_type: "channel.channel_points_custom_reward_redemption.add", subscription_version: "1" },
        payload: { subscription: { id: "sub-real", type: "channel.channel_points_custom_reward_redemption.add", version: "1" }, event: { id: "red-ok", broadcaster_user_id: "bc-1", user_id: "v-1", user_name: "Bob", reward: { id: "rew-pick", title: "Pick" }, user_input: "A200" } },
      }) });
      assert.strictEqual(events2.length, 1);
      assert([...timers2.values()].some(t => t.ms === 65000) && ![...timers2.values()].some(t => t.ms === 15000), "notification must re-arm 65000ms timer");
      clearKeepalives();
      s1.onmessage({ data: JSON.stringify({
        metadata: { message_id: "n-unk", message_type: "notification", subscription_type: "channel.channel_points_custom_reward_redemption.add", subscription_version: "1" },
        payload: { subscription: { id: "sub-real", type: "channel.channel_points_custom_reward_redemption.add", version: "1" }, event: { id: "red-unk", broadcaster_user_id: "bc-1", user_id: "v-1", user_name: "Bob", reward: { id: "unknown-r", title: "Unk" }, user_input: "A200" } },
      }) });
      assert.strictEqual(events2.length, 1);
      assert([...timers2.values()].some(t => t.ms === 65000), "ignored notification must also re-arm 65000ms timer");

      // Finding 4a: activeWs.onclose() followed by pendingWs.onclose() during directed reconnect must schedule reconnect
      s1.onmessage({ data: JSON.stringify({
        metadata: { message_id: "rec-dbl", message_type: "session_reconnect" },
        payload: { session: { reconnect_url: "wss://eventsub.wss.twitch.tv/ws?r=dbl" } },
      }) });
      const s2 = sockets2[sockets2.length - 1];
      assert.notStrictEqual(s2, s1);
      s1.onclose();
      s2.onclose();
      assert.strictEqual(cp2.getStatus().status, "CONNECTING", "double-close during directed reconnect must leave LIVE and reconnect");
      const dblBackoff = [...timers2.entries()].find(([, t]) => t.ms < 20000);
      assert(dblBackoff, "double-close must schedule backoff reconnect");
      timers2.delete(dblBackoff[0]);
      dblBackoff[1].fn();
      assert.strictEqual(sockets2.length, 4, "backoff timer must open recovery socket");
      cp2.disconnect("CLOSED");
    }

    // 5. P0 Capture/Host Split + Full Daypardy Twitch integration inside isolated mock DOM
    {
      const els67 = new Map();
      const origQS67 = ctx.document.querySelector;
      const origQSA67 = ctx.document.querySelectorAll;
      const origCE67 = ctx.document.createElement;
      const origDollar67 = ctx.$;
      const docClasses67 = new Set();
      const origBodyCls67 = ctx.document.body.classList;
      const setupClasses67 = new Set();

      const mkEl67 = (tag = "div") => {
        const cls = new Set();
        const children = [];
        let _id = "";
        let _html = "";
        let _txt = "";
        const el = {
          tagName: String(tag).toUpperCase(),
          style: { display: "", setProperty() {}, removeProperty() {}, getPropertyValue: () => "" },
          dataset: {},
          hidden: false,
          disabled: false,
          value: "",
          get textContent() { return children.length ? children.map(c => c.textContent || "").join("") : _txt; },
          set textContent(v) { _txt = String(v ?? ""); children.length = 0; },
          children,
          parentElement: null,
          className: "",
          classList: {
            add: c => cls.add(c),
            remove: c => cls.delete(c),
            contains: c => cls.has(c),
            toggle: (c, f) => (f === undefined ? (cls.has(c) ? cls.delete(c) : cls.add(c)) : f ? cls.add(c) : cls.delete(c)),
          },
          get id() { return _id; },
          set id(v) { _id = String(v || ""); if (_id) els67.set("#" + _id, el); },
          get innerHTML() { return _html; },
          set innerHTML(s) {
            _html = String(s || "");
            children.length = 0;
            if (_id === "setupBody") {
              for (const k of [...els67.keys()]) {
                if (/^#(jp_|pg_|tw_|cl$)/.test(k)) els67.delete(k);
              }
              for (const m of _html.matchAll(/\bid="([^"]+)"/g)) {
                if (!els67.has("#" + m[1])) {
                  const sub = mkEl67("div");
                  sub.id = m[1];
                  if (m[1] === "pg_box" || m[1] === "jp_stage" || m[1] === "jp_dd_box" || m[1] === "jp_tw_tally" || m[1] === "jp_tw_badge" || m[1] === "jp_egg_fx" || m[1] === "jp_replay") sub.hidden = true;
                  const parentEl = /^pg_(box|qr|pin|url|players)/.test(m[1]) && els67.get("#pg_host_root")
                    ? els67.get("#pg_host_root")
                    : el;
                  parentEl.append(sub);
                }
              }
            }
          },
          append: (...nodes) => {
            for (const n of nodes) {
              if (n && typeof n === "object") {
                if (n.parentElement && n.parentElement !== el && Array.isArray(n.parentElement.children)) {
                  const i = n.parentElement.children.indexOf(n);
                  if (i >= 0) n.parentElement.children.splice(i, 1);
                }
                n.parentElement = el;
                children.push(n);
                const reg = node => {
                  if (!node || typeof node !== "object") return;
                  if (node.id) els67.set("#" + node.id, node);
                  if (Array.isArray(node.children)) node.children.forEach(reg);
                };
                reg(n);
              }
            }
          },
          prepend: (...nodes) => { el.append(...nodes); },
          appendChild: n => { el.append(n); return n; },
          replaceChildren: (...nodes) => { children.length = 0; el.append(...nodes); },
          insertBefore: (n, ref) => { el.append(n); return n; },
          remove: () => {
            const unreg = node => {
              if (!node || typeof node !== "object") return;
              if (node.id) els67.delete("#" + node.id);
              if (Array.isArray(node.children)) node.children.forEach(unreg);
            };
            unreg(el);
            if (el.parentElement && Array.isArray(el.parentElement.children)) {
              const i = el.parentElement.children.indexOf(el);
              if (i >= 0) el.parentElement.children.splice(i, 1);
              el.parentElement = null;
            }
          },
          click: () => { if (typeof el.onclick === "function") el.onclick(); },
          focus() {},
          setAttribute() {},
          getAttribute: () => null,
          querySelector: s => {
            if (typeof s === "string" && s.startsWith("#")) {
              const want = s.slice(1);
              const findId = node => {
                if (!node || typeof node !== "object") return null;
                if (node.id === want) return node;
                if (Array.isArray(node.children)) {
                  for (const c of node.children) { const hit = findId(c); if (hit) return hit; }
                }
                return null;
              };
              const hit = findId(el);
              if (hit) return hit;
            }
            return els67.get(s) || null;
          },
          querySelectorAll: s => {
            if (s === "#jp_scores > div") return els67.get("#jp_scores")?.children || [];
            return [];
          },
        };
        return el;
      };

      const setupEl = mkEl67("div");
      setupEl.id = "setup";
      setupEl.classList = {
        add: c => setupClasses67.add(c),
        remove: c => setupClasses67.delete(c),
        contains: c => setupClasses67.has(c),
        toggle: (c, f) => (f ? setupClasses67.add(c) : setupClasses67.delete(c)),
      };
      const setupHead = mkEl67("div");
      els67.set("#setup .h", setupHead);
      const setupBody = mkEl67("div");
      setupBody.id = "setupBody";
      const menuEl = mkEl67("div");
      menuEl.id = "menu";
      const wallEl = mkEl67("div");
      wallEl.id = "wall";
      const stackEl = mkEl67("div");
      stackEl.id = "stack";
      const vizholeEl = mkEl67("div");
      vizholeEl.id = "vizhole";

      ctx.document.body.classList = {
        add: c => docClasses67.add(c),
        remove: c => docClasses67.delete(c),
        contains: c => docClasses67.has(c),
        toggle: (c, f) => (f ? docClasses67.add(c) : docClasses67.delete(c)),
      };
      ctx.document.querySelector = s => els67.get(s) || null;
      ctx.document.querySelectorAll = s => (s === "#jp_scores > div" ? (els67.get("#jp_scores")?.children || []) : []);
      ctx.document.createElement = tag => mkEl67(tag);
      ctx.$ = s => ctx.document.querySelector(s);

      try {
        p67.jeopardyOpen("classic");
        assert(ctx.document.querySelector("#pg_host_root"), "#pg_host_root must exist in normal modal mode");
        assert(ctx.document.querySelector("#pg_box"), "#pg_box must exist inside #pg_host_root in normal modal mode");

        // Enter Stage Mode: #pg_host_root + #pg_box + #tw_host_panel must be completely detached from DOM
        assert.strictEqual(p67.partyStageSet(true), true);
        assert.strictEqual(ctx.document.querySelector("#pg_host_root"), null, "#pg_host_root must be absent from capture DOM");
        assert.strictEqual(ctx.document.querySelector("#pg_box"), null, "#pg_box must be absent from capture DOM");
        assert.strictEqual(ctx.document.querySelector("#tw_host_panel"), null, "#tw_host_panel must be absent from capture DOM");

        // Exit Stage Mode: #pg_host_root cleanly reattaches
        p67.partyStageSet(false);
        assert(ctx.document.querySelector("#pg_host_root"), "#pg_host_root must reattach after Stage exit");

        // Exercise Daypardy normalized intents: pick -> pre-buzz vote -> 100 buzzes -> hint -> same-clue vote dedupe -> final ignored
        p67.twitchShow.injectIntentForTest({ source: "twitch-eventsub", source_event_id: "m-pick", extra_dedupe_id: "r-pick", user_id: "u1", display_name: "Picker", action: "pick", value: { col: 0, colLetter: "A", val: 200 }, received_ms: 100 });
        assert.strictEqual(ctx.document.querySelector("#jp_stage").hidden, false);
        assert.strictEqual(p67.twitchShow.injectIntentForTest({ source: "twitch-irc", source_event_id: "vt-pre-1", user_id: "vu-pre", display_name: "PreVoter", action: "vote", value: 0, received_ms: 150 }).ok, true);
        for (let i = 0; i < 100; i++) {
          p67.twitchShow.injectIntentForTest({ source: "twitch-irc", source_event_id: "bz-" + i, user_id: "bu-" + i, display_name: "Buzz" + i, action: "buzz", value: null, received_ms: 200 });
        }
        assert.strictEqual([...ctx.document.querySelectorAll("#jp_scores > div")].filter(d => d.textContent.includes("Chat:")).length, 1);
        const postBuzzDupe = p67.twitchShow.injectIntentForTest({ source: "twitch-irc", source_event_id: "vt-pre-2", user_id: "vu-pre", display_name: "PreVoter", action: "vote", value: 1, received_ms: 2000 });
        assert.strictEqual(postBuzzDupe.ok, false, "buzzAs paintGrid must not reset same-clue voter dedupe");
        assert.strictEqual(postBuzzDupe.reason, "user_already_voted");

        p67.twitchShow.injectIntentForTest({ source: "twitch-eventsub", source_event_id: "m-hint", extra_dedupe_id: "r-hint", user_id: "u1", display_name: "Hinter", action: "hint", value: null, received_ms: 2100 });
        const postHintDupe = p67.twitchShow.injectIntentForTest({ source: "twitch-irc", source_event_id: "vt-pre-3", user_id: "vu-pre", display_name: "PreVoter", action: "vote", value: 2, received_ms: 2200 });
        assert.strictEqual(postHintDupe.ok, false, "hint paintGrid must not reset same-clue voter dedupe");
        assert.strictEqual(postHintDupe.reason, "user_already_voted");
        p67.twitchShow.injectIntentForTest({ source: "twitch-irc", source_event_id: "vt-1", user_id: "vu-1", display_name: "Voter1", action: "vote", value: 3, received_ms: 2300 });

        // Final Daypardy must ignore Twitch intents
        ctx.document.querySelector("#jp_final").click();
        assert.strictEqual(ctx.document.querySelector("#jp_stage").dataset.phase, "final");
        p67.twitchShow.injectIntentForTest({ source: "twitch-irc", source_event_id: "fin-bz", user_id: "u-fin", display_name: "Fin", action: "buzz", value: null, received_ms: 400 });
        p67.twitchShow.injectIntentForTest({ source: "twitch-irc", source_event_id: "fin-vt", user_id: "u-fin2", display_name: "Fin2", action: "vote", value: 0, received_ms: 410 });
        assert.strictEqual(ctx.document.querySelector("#jp_tw_tally").hidden, true);

        // Finding 5: partyHostOpen existing-room reuse with partyHostBox callback must resolve box cleanly
        const origFetchTimed67 = ctx.fetchTimed;
        const qrEl67 = ctx.document.querySelector("#pg_qr");
        const origQrCtx67 = qrEl67?.getContext;
        if (qrEl67) qrEl67.getContext = () => ({ fillStyle: "", fillRect() {} });
        ctx.fetchTimed = async () => ({ status: 200, json: async () => ({ ok: true }) });
        try {
          p67.partyHost.room = { code: "ABCD", key: "k1", pin: "4242", game: "jeopardy", guestTunnel: false, base: "http://127.0.0.1:8600/", link: "http://127.0.0.1:8600/#party=ABCD", players: new Map(), scores: {}, es: null };
          const reusedRoom = await p67.partyHostOpen("jeopardy", { round: 1 }, () => {}, p67.partyHostBox);
          assert.strictEqual(reusedRoom, p67.partyHost.room);
          assert.strictEqual(ctx.document.querySelector("#pg_box").hidden, false);
          assert.strictEqual(ctx.document.querySelector("#pg_pin").textContent, "PIN: 4242");
        } finally {
          p67.partyHost.room = null;
          if (qrEl67) qrEl67.getContext = origQrCtx67;
          ctx.fetchTimed = origFetchTimed67;
        }

        ctx.document.querySelector("#cl").click();
        p67.twitchShowTeardown(true);
        assert.strictEqual(p67.twitchShow.isActive(), false);
        assert.strictEqual(setupClasses67.has("show"), false);
      } finally {
        p67.twitchShowTeardown(true);
        p67.resetBonusCleanup(null);
        ctx.document.body.classList = origBodyCls67;
        ctx.document.querySelector = origQS67;
        ctx.document.querySelectorAll = origQSA67;
        ctx.document.createElement = origCE67;
        ctx.$ = origDollar67;
      }
    }
  }

  // ---- Pass 68: Consolidated Post-Ship Craft Polish Pack ----
  {
    const p68 = getLex(ctx, [
      "sng", "S", "SING_DEMOS", "singGameNew", "midiPl", "MIDI_MAX_VOICES", "vpSt", "mgb", "ph", "cyber",
      "tv", "idle", "backdropFeedback", "stepBackdrop", "bindBackdropSwipe",
      "jeopardyOpen", "resetBonusCleanup", "tvSyncHud", "tvPaintLyrics"
    ]);
    const origQS68 = ctx.document.querySelector;
    const origQSA68 = ctx.document.querySelectorAll;
    const origCE68 = ctx.document.createElement;
    const origDollar68 = ctx.$;
    const origAC68 = ctx.AudioContext;
    const origPrevAc68 = getLex(ctx, ["ac"]).ac;
    const origPrevBus68 = p68.midiPl.bus;
    const origPrevNoise68 = getLex(ctx, ["noiseBuf"]).noiseBuf;
    const origLoadPd68 = ctx.vpLoadPdPack;
    const origFlash68 = ctx.flash;
    const origGCS68 = ctx.getComputedStyle;
    const origInnerW68 = ctx.innerWidth;
    const origInnerH68 = ctx.innerHeight;
    const origFsEl68 = ctx.document.fullscreenElement;
    const origTvPick68 = ctx.tvPickBackdrop;
    const origBodyCls68 = ctx.document.body.classList;
    const origKv68 = ctx.kvDb;

    const els68 = new Map();
    const docCls68 = new Set();
    const cssProps68 = new Map();
    const flashes68 = [];
    const mkEl68 = (tag = "div") => {
      const cls = new Set();
      const children = [];
      let _id = "", _html = "", _txt = "";
      const styleObj = new Proxy({
        setProperty: (k, v) => cssProps68.set(k, v),
        removeProperty: k => cssProps68.delete(k),
        getPropertyValue: k => cssProps68.get(k) || "",
      }, { get: (t, k) => (k in t ? t[k] : ""), set: (t, k, v) => { t[k] = v; return true; } });
      const el = {
        tagName: String(tag).toUpperCase(),
        style: styleObj,
        dataset: {},
        hidden: false,
        disabled: false,
        value: "",
        children,
        parentElement: null,
        _rect: { left: 0, top: 0, width: 100, height: 24, right: 100, bottom: 24 },
        _listeners: [],
        get id() { return _id; },
        set id(v) { _id = String(v || ""); if (_id) els68.set("#" + _id, el); },
        get textContent() { return _txt; },
        set textContent(v) { _txt = String(v ?? ""); children.length = 0; },
        get innerHTML() { return _html; },
        set innerHTML(s) {
          _html = String(s || "");
          children.length = 0;
          if (_id === "setupBody") {
            for (const k of [...els68.keys()]) {
              if (/^#(jp_|pg_|tw_|cl$)/.test(k)) els68.delete(k);
            }
            for (const m of _html.matchAll(/\bid="([^"]+)"/g)) {
              if (!els68.has("#" + m[1])) {
                const sub = mkEl68("div");
                sub.id = m[1];
                if (/^(pg_box|jp_stage|jp_dd_box|jp_tw_tally|jp_tw_badge|jp_egg_fx|jp_replay)$/.test(m[1])) sub.hidden = true;
                el.append(sub);
              }
            }
          }
        },
        classList: {
          add: c => cls.add(c),
          remove: c => cls.delete(c),
          contains: c => cls.has(c),
          toggle: (c, f) => (f === undefined ? (cls.has(c) ? cls.delete(c) : cls.add(c)) : f ? cls.add(c) : cls.delete(c)),
        },
        get className() { return [...cls].join(" "); },
        set className(v) { cls.clear(); for (const c of String(v || "").trim().split(/\s+/)) if (c) cls.add(c); },
        append: (...nodes) => {
          for (const n of nodes) {
            if (n && typeof n === "object") {
              n.parentElement = el;
              children.push(n);
              const reg = nd => {
                if (!nd || typeof nd !== "object") return;
                if (nd.id) els68.set("#" + nd.id, nd);
                if (Array.isArray(nd.children)) nd.children.forEach(reg);
              };
              reg(n);
            }
          }
        },
        prepend: (...nodes) => el.append(...nodes),
        appendChild: n => { el.append(n); return n; },
        replaceChildren: (...nodes) => { children.length = 0; el.append(...nodes); },
        remove: () => { if (el.id) els68.delete("#" + el.id); },
        addEventListener: (ev, fn) => el._listeners.push({ ev, fn }),
        removeEventListener: (ev, fn) => { el._listeners = el._listeners.filter(l => !(l.ev === ev && l.fn === fn)); },
        fire: (ev, data) => { for (const l of [...el._listeners]) if (l.ev === ev) l.fn(data); },
        click: () => { if (typeof el.onclick === "function") el.onclick({ stopPropagation() {} }); },
        focus() {},
        setAttribute() {},
        getAttribute: () => null,
        contains: n => children.includes(n),
        closest: () => null,
        getBoundingClientRect: () => el._rect,
        querySelector: s => els68.get(s) || null,
        querySelectorAll: s => (els68.get(s)?.children || []),
      };
      return el;
    };
    const ensureEl68 = sel => {
      if (!els68.has(sel)) {
        const node = mkEl68("div");
        if (sel.startsWith("#") && !sel.includes(" ")) node.id = sel.slice(1);
        else els68.set(sel, node);
      }
      return els68.get(sel);
    };
    const origStageCls68 = p68.sng.stage;
    const origFree68 = p68.sng.free;
    const origChart68 = p68.sng.chart;
    const origDiff68 = p68.sng.diff;
    const origMode68 = p68.sng.mode;
    const origGame68 = p68.sng.game;
    const origTrack68 = p68.S.track;
    const origRecitalQueue68 = p68.vpSt.recitalQueue;
    const origRecitalIdx68 = p68.vpSt.recitalIdx;
    const origPdLane68 = p68.vpSt.pdLane;
    const origPdSearch68 = p68.vpSt.pdSearch;
    const origRecitalUid68 = p68.vpSt.recitalUid;
    try {
      ctx.document.body.classList = {
        add: c => docCls68.add(c),
        remove: c => docCls68.delete(c),
        contains: c => docCls68.has(c),
        toggle: (c, f) => (f === undefined ? (docCls68.has(c) ? docCls68.delete(c) : docCls68.add(c)) : f ? docCls68.add(c) : docCls68.delete(c)),
      };
      ctx.document.querySelector = ensureEl68;
      ctx.$ = ensureEl68;
      ctx.document.createElement = tag => mkEl68(tag);
      ctx.document.querySelectorAll = s => {
        if (s === "#jp_grid .jp_tile") return ensureEl68("#jp_grid").children.filter(c => c.classList?.contains("jp_tile"));
        if (s === "#vp_pd_pills button[data-pdlane]" || s === "#vp_pd_list .vp_pd_row") return [];
        return origQSA68(s);
      };
      ctx.flash = (m, warn) => flashes68.push({ m: String(m), warn: !!warn });
      ctx.kvDb = async () => null;

      // 1. sing.js: Math.round(Math.min(100, Math.max(0, G.drive || 0))) across all 3 display sites
      for (const sid of ["#sngov", "#s_mic", "#s_sngstage", "#s_free", "#s_diff", "#s_mode", "#s_drive", "#sngstat", "#sng_vote_box"]) ensureEl68(sid);
      p68.S.track = { uri: "local:test68", name: "Test68", artists: "Singer" };
      p68.sng.chart = ctx.singParse(p68.SING_DEMOS[0].txt);
      p68.sng.free = false;
      p68.sng.diff = "stage";
      p68.sng.mode = "solo";
      p68.sng.stage = false;
      p68.sng.game = p68.singGameNew();
      p68.sng.game.drive = 51.25;
      p68.sng.game.driveOn = false;
      ctx.singStageBarEnsure();
      ctx.singBar();
      assert.strictEqual(ensureEl68("#sst_drv").textContent, "ENCORE 51%");
      assert.strictEqual(ensureEl68("#s_drive").textContent, "2X 51%");
      const drawn68 = [];
      const mockSingCtx68 = new Proxy({
        canvas: { width: 640, height: 360, clientWidth: 640, clientHeight: 360 },
        createLinearGradient: () => ({ addColorStop() {} }),
        createRadialGradient: () => ({ addColorStop() {} }),
        measureText: s => ({ width: String(s || "").length * 6 }),
        fillText: s => drawn68.push(String(s)),
      }, { get: (t, k) => (k in t ? t[k] : () => {}) });
      ctx.singPaint(mockSingCtx68, 640, 360, 1, 0.5, { over: false });
      assert(drawn68.includes("ENCORE 51%"), `expected rounded ENCORE 51% in singPaint, got ${drawn68.join("|")}`);
      assert(!drawn68.some(t => t.includes("51.25")), "singPaint must never display raw 51.25%");
      p68.sng.game.drive = 99.6;
      ctx.singBar();
      assert.strictEqual(ensureEl68("#sst_drv").textContent, "ENCORE 100%");
      assert.strictEqual(ensureEl68("#s_drive").textContent, "2X 100%");
      p68.sng.game.drive = -5;
      ctx.singBar();
      assert.strictEqual(ensureEl68("#sst_drv").textContent, "ENCORE 0%");
      assert.strictEqual(ensureEl68("#s_drive").textContent, "2X 0%");

      // 2. midi-engine.js: suppress damper noise on decayed / stolen / bulk-released voices
      let acTime68 = 10.0, bufSrcCount68 = 0;
      const mkMidiParam = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {}, setTargetAtTime() {} });
      const mkMidiNode = () => ({
        gain: mkMidiParam(), frequency: mkMidiParam(), detune: mkMidiParam(), Q: mkMidiParam(),
        threshold: mkMidiParam(), knee: mkMidiParam(), ratio: mkMidiParam(), attack: mkMidiParam(), release: mkMidiParam(),
        pan: mkMidiParam(), type: "", buffer: null, loop: false, fftSize: 512, smoothingTimeConstant: 0.5, frequencyBinCount: 256,
        connect() { return this; }, disconnect() {}, start() {}, stop() {},
        getByteFrequencyData() {}, getByteTimeDomainData() {},
      });
      ctx.AudioContext = class MockAc68 {
        get currentTime() { return acTime68; }
        get sampleRate() { return 48000; }
        get state() { return "running"; }
        get destination() { return mkMidiNode(); }
        resume() { return Promise.resolve(); }
        createGain() { return mkMidiNode(); }
        createOscillator() { return mkMidiNode(); }
        createBiquadFilter() { return mkMidiNode(); }
        createDynamicsCompressor() { return mkMidiNode(); }
        createConvolver() { return mkMidiNode(); }
        createStereoPanner() { return mkMidiNode(); }
        createAnalyser() { return mkMidiNode(); }
        createBuffer(_ch, len) { const arr = new Float32Array(len); return { getChannelData: () => arr }; }
        createBufferSource() { bufSrcCount68++; return mkMidiNode(); }
      };
      vm.runInContext("ac = null; midiPl.bus = null; noiseBuf = null; midiEnsureBus(); if(!noiseBuf) noiseBuf = ac.createBuffer(1, 4410, 44100);", ctx);
      ctx.midiNoteOn(60, 0.8, 0);
      bufSrcCount68 = 0;
      ctx.midiNoteOff(60);
      assert.strictEqual(bufSrcCount68, 1, "active manual midiNoteOff must keep 1 damper burst");

      ctx.midiNoteOn(62, 0.8, 0);
      acTime68 += 25.0;
      bufSrcCount68 = 0;
      ctx.midiNoteOff(62);
      assert.strictEqual(bufSrcCount68, 0, "already-decayed midiNoteOff must emit 0 damper bursts");

      p68.midiPl.playing = true;
      bufSrcCount68 = 0;
      for (let i = 0; i < 50; i++) ctx.midiVoice(40 + (i % 48), 0.75, 2.0, 0, false, acTime68);
      assert.strictEqual(bufSrcCount68, 50, "voice stealing past MIDI_MAX_VOICES must emit 0 damper bursts");
      bufSrcCount68 = 0;
      ctx.midiReleasePlaybackVoices(0.06);
      assert.strictEqual(bufSrcCount68, 0, "bulk midiReleasePlaybackVoices must emit 0 damper bursts");
      ctx.midiStop();

      // 3. virtual-piano.js: PD ttlBtn close/epoch guard + vpRecitalStep error recovery
      const pdPack68 = {
        sourceCommit: "test68",
        noticeSummary: "PD",
        rightsNotice: "PD",
        items: [{ uid: "pd:T1", id: "T1", kind: "pd", title: "Test PD", composer: "Anon", year: "1900", license: "Public Domain", badge: "PD", durSec: 2, bpm: 120, lane: "classical", b64: "TVRoZAAAAAYAAAABAIBNVHJrAAAABwD/LwA=" }],
      };
      let resolvePd68 = null;
      ctx.vpLoadPdPack = () => Promise.resolve(pdPack68);
      p68.vpSt.open = true;
      p68.vpSt.stage = false;
      p68.vpSt.pdLane = "all";
      p68.vpSt.pdSearch = "";
      await ctx.vpRenderPdBrowser();
      const firstRow68 = ensureEl68("#vp_pd_list").children[0];
      const ttlBtn68 = firstRow68?.children?.find?.(n => n.className?.includes("vp_pd_info"))?.children?.find?.(n => n.className?.includes("vp_pd_title"));
      assert(ttlBtn68, "vpRenderPdBrowser must create .vp_pd_title button");

      ctx.vpLoadPdPack = () => new Promise(res => { resolvePd68 = res; });
      const sentinelQueue68 = [{ uid: "keep:1", kind: "orig", id: "orig_stride", title: "Keep" }];
      p68.vpSt.recitalQueue = sentinelQueue68;
      ttlBtn68.click();
      p68.vpSt.open = false;
      p68.vpSt.stage = false;
      resolvePd68(pdPack68);
      await new Promise(r => setImmediate(r));
      assert.strictEqual(p68.midiPl.playing, false, "closed Studio before deferred PD load must not start audio");
      assert.strictEqual(p68.vpSt.recitalQueue, sentinelQueue68, "stale PD build must not clobber active queue");

      const badPdPack68 = {
        sourceCommit: "test68-bad",
        noticeSummary: "PD",
        rightsNotice: "PD",
        items: [{ uid: "pd:BAD68", id: "BAD68", kind: "pd", title: "Corrupt PD", composer: "Anon", year: "1900", license: "Public Domain", badge: "PD", durSec: 2, bpm: 120, lane: "classical", b64: "AAAA" }],
      };
      ctx.vpLoadPdPack = () => Promise.resolve(badPdPack68);
      p68.vpSt.open = true;
      p68.vpSt.stage = false;
      await ctx.vpRenderPdBrowser();
      const badRow68 = ensureEl68("#vp_pd_list").children.find(r => r.dataset?.uid === "pd:BAD68");
      const badTtlBtn68 = badRow68?.children?.find?.(n => n.className?.includes("vp_pd_info"))?.children?.find?.(n => n.className?.includes("vp_pd_title"));
      assert(badTtlBtn68, "vpRenderPdBrowser must render corrupt PD entry button");
      flashes68.length = 0;
      badTtlBtn68.click();
      await new Promise(r => setImmediate(r));
      assert.strictEqual(p68.vpSt.recitalOn, false, "corrupt PD ttlBtn click must reset recitalOn=false");
      assert.strictEqual(ensureEl68("#vp_recital").textContent, "Disklavier");
      assert(flashes68.some(f => f.m.includes("MIDI load failed:")), "corrupt PD ttlBtn click must flash MIDI load failed");

      let resolveNoOptPd68 = null;
      ctx.vpLoadPdPack = () => new Promise(res => { resolveNoOptPd68 = res; });
      p68.vpSt.open = true;
      p68.vpSt.stage = false;
      p68.vpSt.recitalQueue = sentinelQueue68;
      const staleNoOptBuild68 = ctx.vpBuildRecitalQueue({ shuffle: true });
      p68.vpSt.open = false;
      resolveNoOptPd68(pdPack68);
      await staleNoOptBuild68;
      assert.strictEqual(p68.vpSt.recitalQueue, sentinelQueue68, "vpBuildRecitalQueue without recitalGen must not clobber queue after close");

      p68.vpSt.open = true;
      p68.vpSt.recitalOn = true;
      p68.vpSt.recitalIdx = 1;
      p68.vpSt.recitalQueue = [
        { uid: "bad:1", kind: "pd", b64: "AAAA", title: "BadOne" },
        { uid: "orig:orig_stride", kind: "orig", id: "orig_stride", title: "DayAmp Stride" },
      ];
      flashes68.length = 0;
      const stepRecovered68 = await ctx.vpRecitalStep(1, true);
      assert(stepRecovered68 && stepRecovered68.notes.length > 0, "vpRecitalStep must skip bad entry and play next valid item");
      assert.strictEqual(p68.vpSt.recitalOn, true);
      assert(flashes68.some(f => f.m.includes("Skipped unreadable MIDI")), "partial skip must flash skip message");
      ctx.midiStop();

      p68.vpSt.recitalOn = true;
      p68.vpSt.recitalIdx = 0;
      p68.vpSt.recitalQueue = [
        { uid: "bad:1", kind: "pd", b64: "AAAA", title: "Bad1" },
        { uid: "bad:2", kind: "pd", b64: "AAAA", title: "Bad2" },
      ];
      flashes68.length = 0;
      const stepAllBad68 = await ctx.vpRecitalStep(1, true);
      assert.strictEqual(stepAllBad68, null);
      assert.strictEqual(p68.vpSt.recitalOn, false, "all-bad queue must reset recitalOn=false");
      assert.strictEqual(ensureEl68("#vp_recital").textContent, "Disklavier");
      assert(flashes68.some(f => f.m.includes("Disklavier stopped:")), "all-bad queue must flash error");

      // 4. visuals.js + spotify-api.js: #vizhole windowed toast suppression + TV obstacle clearance + .catch
      const vizSw68 = ensureEl68("#vizhole");
      ctx.bindBackdropSwipe(vizSw68, "vizhole");
      vm.runInContext('wall = false; fill = false; stage = 0; idle = false; presetNames = ["A", "B", "C"]; pIdx = 0; viz = { loadPreset(){} };', ctx);
      p68.mgb.on = false; p68.ph.on = false; p68.cyber.on = false;
      ctx.document.fullscreenElement = null;
      ensureEl68("#bg_toast").textContent = "PRIOR_TOAST";
      let tPerf68 = 100;
      const origPerf68 = ctx.performance.now;
      ctx.performance.now = () => tPerf68;
      vizSw68.fire("pointerdown", { pointerType: "mouse", button: 0, pointerId: 1, clientX: 240, clientY: 80, target: { closest: () => null } });
      tPerf68 += 100;
      vizSw68.fire("pointerup", { pointerType: "mouse", button: 0, pointerId: 1, clientX: 120, clientY: 82, target: { closest: () => null } });
      assert.strictEqual(getLex(ctx, ["pIdx"]).pIdx, 1, "windowed #vizhole swipe steps MilkDrop preset");
      assert.strictEqual(ensureEl68("#bg_toast").textContent, "PRIOR_TOAST", "windowed #vizhole swipe must not show #bg_toast");

      ctx.document.fullscreenElement = vizSw68;
      vizSw68.fire("pointerdown", { pointerType: "mouse", button: 0, pointerId: 2, clientX: 240, clientY: 80, target: { closest: () => null } });
      tPerf68 += 100;
      vizSw68.fire("pointerup", { pointerType: "mouse", button: 0, pointerId: 2, clientX: 120, clientY: 82, target: { closest: () => null } });
      assert.strictEqual(getLex(ctx, ["pIdx"]).pIdx, 2);
      assert(ensureEl68("#bg_toast").textContent.includes("MilkDrop: C (3/3)"), "fullscreen #vizhole swipe shows #bg_toast");
      ctx.document.fullscreenElement = null;
      ctx.performance.now = origPerf68;

      docCls68.add("idle"); docCls68.add("tv-hud-show");
      ctx.innerWidth = 1280; ctx.innerHeight = 800;
      ensureEl68("#fs_hud.on .fsh_top")._rect = { left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 };
      ensureEl68("#idclkwrap")._rect = { left: 1080, top: 30, width: 150, height: 80, right: 1230, bottom: 110 };
      ensureEl68("#idcard")._rect = { left: 45, top: 30, width: 635, height: 135, right: 680, bottom: 165 };
      ensureEl68("#idlyr")._rect = { left: 200, top: 560, width: 880, height: 110, right: 1080, bottom: 670 };
      ensureEl68("#tvhud")._rect = { left: 240, top: 730, width: 800, height: 56, right: 1040, bottom: 786 };
      ensureEl68("#bg_toast")._rect = { left: 520, top: 68, width: 240, height: 28, right: 760, bottom: 96 };
      const tvToastDesktop = ctx.backdropFeedback("MilkDrop: C", "milk");
      const tvToastTop = parseInt(tvToastDesktop.style.top, 10);
      assert(tvToastTop >= 175 && tvToastTop + 28 <= 720, `TV desktop toast top=${tvToastTop} must clear #idcard and #tvhud`);

      ctx.innerHeight = 260;
      ensureEl68("#tvhud")._rect = { left: 100, top: 196, width: 800, height: 56, right: 900, bottom: 252 };
      const tvToastCompact = ctx.backdropFeedback("MilkDrop: C", "milk");
      assert(parseInt(tvToastCompact.style.top, 10) + 28 <= 186, `Compact TV toast top=${tvToastCompact.style.top} must clamp above #tvhud`);
      docCls68.delete("idle"); docCls68.delete("tv-hud-show");
      ctx.backdropFeedback("MilkDrop: A", "milk");
      assert.strictEqual(ensureEl68("#bg_toast").style.top, "", "non-TV non-FS toast resets inline top");

      ctx.tvPickBackdrop = async () => { throw new Error("boom68"); };
      vm.runInContext('idle = true;', ctx);
      p68.mgb.on = true; p68.mgb.demoId = "neon_rooftop";
      for (const l of ctx.__bootDocListeners.filter(x => x.ev === "keydown")) {
        let stopped68 = false;
        l.fn({ key: "]", ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, target: {}, preventDefault() {}, stopPropagation() {}, stopImmediatePropagation() { stopped68 = true; } });
        if (stopped68) break;
      }
      await new Promise(r => setImmediate(r));
      vm.runInContext('idle = false;', ctx);
      p68.mgb.on = false; p68.mgb.demoId = "";

      // 5. party-games.js: Daily Double hides #jp_ans_row/#jp_choices/#jp_buzz_bar and blocks #jp_go before wager lock
      const setup68 = ensureEl68("#setup");
      const setupCls68 = new Set();
      setup68.classList = { add: c => setupCls68.add(c), remove: c => setupCls68.delete(c), contains: c => setupCls68.has(c), toggle: (c, f) => (f ? setupCls68.add(c) : setupCls68.delete(c)) };
      ensureEl68("#setup .h");
      ensureEl68("#setupBody");
      ensureEl68("#menu");
      ctx.jeopardyOpen("classic");
      let foundDd68 = false;
      for (let i = 0; i < 30; i++) {
        const tiles = ensureEl68("#jp_grid").children.filter(c => c.classList?.contains("jp_tile"));
        if (!tiles[i]) break;
        tiles[i].click();
        if (ensureEl68("#jp_stage").dataset.phase === "dd") { foundDd68 = true; break; }
        ensureEl68("#jp_skip").click();
      }
      assert(foundDd68, "classic board must contain a Daily Double tile");
      assert.strictEqual(ensureEl68("#jp_dd_box").hidden, false);
      assert.strictEqual(ensureEl68("#jp_ans_row").hidden, true);
      assert.strictEqual(ensureEl68("#jp_choices").hidden, true);
      assert.strictEqual(ensureEl68("#jp_buzz_bar").hidden, true);
      ensureEl68("#jp_in").value = "should-not-submit";
      ensureEl68("#jp_go").click();
      assert.strictEqual(ensureEl68("#jp_stage").dataset.phase, "dd", "#jp_go must ignore clicks before wager lock");
      assert.strictEqual(ensureEl68("#jp_dd_box").hidden, false);
      ensureEl68("#jp_wager").value = "400";
      ensureEl68("#jp_wager_go").click();
      assert.strictEqual(ensureEl68("#jp_dd_box").hidden, true);
      assert.strictEqual(ensureEl68("#jp_ans_row").hidden, false);
      assert.strictEqual(ensureEl68("#jp_choices").hidden, false);
      ensureEl68("#jp_final").click();
      assert(!ensureEl68("#jp_msg").textContent.includes("Enter wager"), "Final Daypardy prompt must not ask for non-existent wager");
      ensureEl68("#cl").click();

      // 6. windows-ui.js: notched-phone tvSyncHud --tv-hud-h + resize + TDZ-safe tvPaintLyrics
      cssProps68.clear();
      const origScreen68 = ctx.screen;
      ctx.screen = { width: 390, height: 844 };
      ctx.innerWidth = 390; ctx.innerHeight = 844;
      ensureEl68("#tvhud")._rect = { left: 8, top: 726, width: 374, height: 96, right: 382, bottom: 822 };
      ctx.getComputedStyle = el => (el === ensureEl68("#tvhud") ? { bottom: "34px" } : { fontFamily: "Arial", getPropertyValue: () => "" });
      ctx.tvSyncHud();
      assert.strictEqual(cssProps68.get("--tv-hud-h"), "142px", "notched-phone tvSyncHud must include 34px bottom inset + 12px margin");
      cssProps68.clear();
      vm.runInContext("idle = true;", ctx);
      for (const l of ctx.__bootWinListeners.filter(x => x.ev === "resize")) l.fn();
      assert.strictEqual(cssProps68.get("--tv-hud-h"), "142px", "window resize listener must refresh --tv-hud-h during TV Mode");
      vm.runInContext("idle = false;", ctx);
      if (origScreen68 === undefined) delete ctx.screen; else ctx.screen = origScreen68;

      const noTvCtx68 = makePureContext({
        $: () => ({ hidden: false }),
        idle: false,
        tvLyrOn: false,
        hasMod: () => false,
        isSpoilerMasked: () => false,
        S: {},
      });
      vm.runInContext(ctx.tvPaintLyrics.toString(), noTvCtx68);
      assert.doesNotThrow(() => vm.runInContext("tvPaintLyrics()", noTvCtx68), "tvPaintLyrics must guard typeof tv === 'object'");
    } finally {
      p68.resetBonusCleanup(null);
      vm.runInContext("wall = false; fill = false; stage = 0; idle = false; viz = null; presetNames = []; pIdx = 0;", ctx);
      p68.mgb.on = false; p68.mgb.demoId = ""; p68.ph.on = false; p68.cyber.on = false;
      p68.vpSt.open = false; p68.vpSt.stage = false; p68.vpSt.recitalOn = false;
      ctx.vpClearRecitalTimer();
      p68.vpSt.recitalQueue = origRecitalQueue68;
      p68.vpSt.recitalIdx = origRecitalIdx68;
      p68.vpSt.pdLane = origPdLane68;
      p68.vpSt.pdSearch = origPdSearch68;
      p68.vpSt.recitalUid = origRecitalUid68;
      p68.sng.stage = origStageCls68; p68.sng.free = origFree68; p68.sng.chart = origChart68;
      p68.sng.diff = origDiff68; p68.sng.mode = origMode68; p68.sng.game = origGame68;
      p68.S.track = origTrack68;
      ctx.midiStop();
      ctx.document.body.classList = origBodyCls68;
      ctx.document.querySelector = origQS68;
      ctx.document.querySelectorAll = origQSA68;
      ctx.document.createElement = origCE68;
      ctx.$ = origDollar68;
      ctx.AudioContext = origAC68;
      ctx.vpLoadPdPack = origLoadPd68;
      ctx.flash = origFlash68;
      ctx.getComputedStyle = origGCS68;
      ctx.innerWidth = origInnerW68;
      ctx.innerHeight = origInnerH68;
      ctx.document.fullscreenElement = origFsEl68;
      ctx.tvPickBackdrop = origTvPick68;
      ctx.kvDb = origKv68;
      ctx.__prevAc68 = origPrevAc68; ctx.__prevBus68 = origPrevBus68; ctx.__prevNoise68 = origPrevNoise68;
      vm.runInContext("ac = __prevAc68; midiPl.bus = __prevBus68; noiseBuf = __prevNoise68; delete globalThis.__prevAc68; delete globalThis.__prevBus68; delete globalThis.__prevNoise68;", ctx);
    }
  }

  // Pass 68 kaizen (5S-003 C3): Passes 59-61 harvest regression fixes
  {
    const p68c = getLex(ctx, [
      "vpSt", "midiPl", "midiStart", "midiPause", "midiResume", "midiStop", "midiSetTempo",
      "midiBuildSmf", "midiLibSave", "midiLibSaveBatch", "midiLibList", "midiLibDelete",
      "vpLoadMidiFile", "vpRenderMidiLibrary", "vpSetStage", "vpIsTypingTarget", "whoselineOpen",
      "resetBonusCleanup", "bonusModalCleanup", "mgb", "ph", "cyber"
    ]);
    const kv68c = new Map();
    let failIdxPut68c = false;
    let holdListResolvers68c = null;
    let holdListSkip68c = 0;
    const origKv68c = ctx.kvDb;
    const origQS68c = ctx.document.querySelector;
    const origQSA68c = ctx.document.querySelectorAll;
    const origCE68c = ctx.document.createElement;
    const origDollar68c = ctx.$;
    const origAC68c = ctx.AudioContext;
    const origFlash68c = ctx.flash;
    const origBodyCls68c = ctx.document.body.classList;
    const origScreen68c = ctx.screen;
    const origFsEl68c = ctx.document.fullscreenElement;
    const origPrevAc68c = vm.runInContext("ac", ctx);
    const origPrevBus68c = vm.runInContext("midiPl.bus", ctx);

    const els68c = new Map();
    const mkEl68c = (tag = "DIV") => {
      const cls = new Set();
      const attrs = new Map();
      const el = {
        tagName: String(tag).toUpperCase(),
        id: "", type: "", value: "", textContent: "", innerHTML: "", title: "",
        hidden: false, disabled: false, dataset: {}, parentElement: null,
        width: 640, height: 140, clientWidth: 640, clientHeight: 140,
        style: { display: "", setProperty() {}, removeProperty() {}, getPropertyValue: () => "" },
        children: [],
        classList: {
          add: (...cs) => cs.forEach(c => cls.add(c)),
          remove: (...cs) => cs.forEach(c => cls.delete(c)),
          toggle: (c, f) => (f === undefined ? (cls.has(c) ? cls.delete(c) : cls.add(c)) : f ? cls.add(c) : cls.delete(c)),
          contains: c => cls.has(c),
        },
        setAttribute: (k, v) => attrs.set(k, String(v)),
        getAttribute: k => (attrs.has(k) ? attrs.get(k) : null),
        hasAttribute: k => attrs.has(k),
        append: (...xs) => { for (const x of xs) if (x && typeof x === "object") { x.parentElement = el; el.children.push(x); } },
        appendChild: x => { if (x && typeof x === "object") { x.parentElement = el; el.children.push(x); } return x; },
        replaceChildren: (...xs) => { el.children = []; el.append(...xs); },
        prepend: (...xs) => el.append(...xs),
        remove() {},
        contains: n => el.children.includes(n),
        closest: () => null,
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 300, height: 200, right: 300, bottom: 200 }),
        addEventListener() {},
        removeEventListener() {},
        querySelector: s => ensureEl68c(s),
        querySelectorAll: () => [],
        getContext: () => ({ clearRect() {}, fillRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, arc() {}, fill() {}, createLinearGradient: () => ({ addColorStop() {} }) }),
        focus() {},
        blur() { el._blurred = true; },
        click() { el.onclick?.({ target: el, preventDefault() {}, stopPropagation() {} }); },
      };
      return el;
    };
    const ensureEl68c = sel => {
      if (!els68c.has(sel)) {
        const el = mkEl68c(sel.includes("bpm") ? "INPUT" : sel === "#vp_st_patch" ? "SELECT" : "DIV");
        if (sel.startsWith("#") && !sel.includes(" ")) el.id = sel.slice(1);
        if (sel.includes("bpm")) el.type = "number";
        if (sel === "#vp_st_patch") el.type = "select-one";
        if (sel === "#wl_beats") el.children = Array.from({ length: 8 }, () => mkEl68c("I"));
        if (sel === "#mdc") el.parentElement = mkEl68c("DIV");
        els68c.set(sel, el);
      }
      return els68c.get(sel);
    };
    const mkParam68c = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {}, setTargetAtTime() {} });
    const mkAudioNode68c = () => ({
      gain: mkParam68c(), frequency: mkParam68c(), detune: mkParam68c(), Q: mkParam68c(),
      threshold: mkParam68c(), knee: mkParam68c(), ratio: mkParam68c(), attack: mkParam68c(), release: mkParam68c(),
      pan: mkParam68c(), type: "", buffer: null, loop: false, fftSize: 512, smoothingTimeConstant: 0.5, frequencyBinCount: 256,
      connect() { return this; }, disconnect() {}, start() {}, stop() {},
      getByteFrequencyData() {}, getByteTimeDomainData() {},
    });
    const bodyCls68c = new Set();
    const flashes68c = [];
    const createdInputs68c = [];
    const pmBtns68c = ["auto", "hero", "real"].map(pm => { const b = mkEl68c("BUTTON"); b.dataset.pm = pm; return b; });
    const tabBtns68c = ["hoedown", "hat"].map(t => { const b = mkEl68c("BUTTON"); b.dataset.wltab = t; return b; });

    try {
      ctx.screen = { width: 1280, height: 800 };
      ctx.document.fullscreenElement = null;
      ctx.AudioContext = class MockAc68c {
        get currentTime() { return 12.0; }
        get sampleRate() { return 48000; }
        get state() { return "running"; }
        get destination() { return mkAudioNode68c(); }
        resume() { return Promise.resolve(); }
        createGain() { return mkAudioNode68c(); }
        createOscillator() { return mkAudioNode68c(); }
        createBiquadFilter() { return mkAudioNode68c(); }
        createDynamicsCompressor() { return mkAudioNode68c(); }
        createConvolver() { return mkAudioNode68c(); }
        createStereoPanner() { return mkAudioNode68c(); }
        createAnalyser() { return mkAudioNode68c(); }
        createBuffer(_c, l) { const a = new Float32Array(l); return { getChannelData: () => a }; }
        createBufferSource() { return mkAudioNode68c(); }
      };
      vm.runInContext("ac = null; midiPl.bus = null;", ctx);
      ctx.document.body.classList = {
        add: (...cs) => cs.forEach(c => bodyCls68c.add(c)),
        remove: (...cs) => cs.forEach(c => bodyCls68c.delete(c)),
        contains: c => bodyCls68c.has(c),
        toggle: (c, f) => (f === undefined ? (bodyCls68c.has(c) ? bodyCls68c.delete(c) : bodyCls68c.add(c)) : f ? bodyCls68c.add(c) : bodyCls68c.delete(c)),
      };
      ctx.document.querySelector = ensureEl68c;
      ctx.$ = ensureEl68c;
      ctx.document.createElement = tag => {
        const el = mkEl68c(tag);
        if (String(tag).toUpperCase() === "INPUT") createdInputs68c.push(el);
        return el;
      };
      ctx.document.querySelectorAll = sel => {
        if (sel === "[data-pm]") return pmBtns68c;
        if (sel === "#wl_wrap .wl_tabs button") return tabBtns68c;
        if (sel === ".wl_stomp_row button[data-stomp]" || sel === "#wl_cast .wl_chip") return [];
        if (sel === "#vp_keys .vp_k" || sel === "#vp_st_keys .vp_k") return [];
        return origQSA68c(sel);
      };
      ctx.flash = (m, warn) => flashes68c.push({ m: String(m), warn: !!warn });
      ctx.kvDb = async (op, key, val) => {
        if (op === "get") {
          if (key === "midilib:index" && holdListResolvers68c) {
            if (holdListSkip68c > 0) {
              holdListSkip68c--;
              return kv68c.get(key) ?? null;
            }
            return new Promise(res => holdListResolvers68c.push(() => res(kv68c.get(key) ?? null)));
          }
          return kv68c.get(key) ?? null;
        }
        if (op === "put") {
          if (key === "midilib:index" && failIdxPut68c) return false;
          kv68c.set(key, val);
          return true;
        }
        if (op === "del") {
          kv68c.delete(key);
          return true;
        }
        return null;
      };

      // 1. midi-engine.js: midiStart resets tempo to 1.0 when opts.tempo is omitted, while midiResume preserves paused tempo
      const tl68c = { format: 0, ppq: 480, tracks: 1, title: "TempoReset", bpm: 120, dur: 4, notes: [{ t: 0, d: 0.5, m: 60, v: 0.8, ch: 0 }] };
      p68c.midiStart(tl68c, { tempo: 2.25, offset: 0 });
      assert.strictEqual(p68c.midiPl.tempo, 2.25);
      p68c.midiPause();
      p68c.midiResume();
      assert.strictEqual(p68c.midiPl.tempo, 2.25, "midiResume must keep paused tempo");
      p68c.midiStop();
      p68c.midiStart(tl68c); // omits opts.tempo (as in local-audio.js)
      assert.strictEqual(p68c.midiPl.tempo, 1.0, "midiStart without opts.tempo must reset tempo to 1.0");
      p68c.midiStop();

      // 2. midi-engine.js + virtual-piano.js: byte-for-byte dedupe, tag promotion & surfaced save/delete errors
      const smfA68c = p68c.midiBuildSmf({ bpm: 120, title: "Dup", notes: [{ m: 60, beat: 0, dur: 1, v: 0.8 }] });
      const smfB68c = p68c.midiBuildSmf({ bpm: 120, title: "Dup", notes: [{ m: 62, beat: 0, dur: 1, v: 0.8 }] });
      assert.strictEqual(smfA68c.byteLength, smfB68c.byteLength, "test fixture needs equal byte lengths");
      const r1 = await p68c.midiLibSave(smfA68c, { filename: "dup.mid", name: "dup.mid" });
      const r2 = await p68c.midiLibSave(smfA68c, { filename: "dup.mid", name: "dup.mid" });
      const r3 = await p68c.midiLibSave(smfA68c, { filename: "dup.mid", name: "dup.mid", tag: "hoedown" });
      assert.strictEqual(r1.deduplicated, false);
      assert.strictEqual(r2.deduplicated, true);
      assert.strictEqual(r2.entry.id, r1.entry.id);
      assert.strictEqual(r3.deduplicated, true);
      assert.strictEqual(r3.entry.tag, "hoedown", "re-importing identical MIDI with hoedown tag must promote empty tag");
      assert.strictEqual((await p68c.midiLibList()).length, 1, "identical single saves must not create duplicate entries");
      const rDiff = await p68c.midiLibSave(smfB68c, { filename: "dup.mid", name: "dup.mid" });
      assert.strictEqual(rDiff.deduplicated, false, "same name+size but distinct bytes must not be deduplicated");
      assert.notStrictEqual(rDiff.entry.id, r1.entry.id);
      assert.strictEqual((await p68c.midiLibList()).length, 2);

      // Failed delete in Studio MIDI Library surfaces error in #vp_lib_msg
      await p68c.vpRenderMidiLibrary();
      const firstLibRow68c = ensureEl68c("#vp_lib_list").children[0];
      const delBtn68c = firstLibRow68c?.children?.find?.(c => c.className === "vp_lib_acts")?.children?.find?.(b => b.textContent === "Delete");
      assert(delBtn68c, "vpRenderMidiLibrary must render Delete button");
      failIdxPut68c = true;
      flashes68c.length = 0;
      await delBtn68c.onclick();
      failIdxPut68c = false;
      assert(ensureEl68c("#vp_lib_msg").textContent.includes("Delete failed"), "Studio delete failure must surface in #vp_lib_msg");
      assert(flashes68c.some(f => f.m.includes("MIDI delete failed")), "Studio delete failure must flash error");
      assert.strictEqual((await p68c.midiLibList()).length, 2, "failed Studio delete must keep entries");

      // vpLoadMidiFile when library is full (64 distinct files) still plays and surfaces error instead of swallowing
      const fullIdx68c = Array.from({ length: 64 }, (_, i) => ({ id: `ml_full_${i}`, name: `f${i}.mid`, title: `f${i}`, bpm: 120, notes: 1, dur: 1, bytes: 64, addedAt: i, tag: "", fav: false }));
      kv68c.set("midilib:index", fullIdx68c);
      flashes68c.length = 0;
      ensureEl68c("#vp_lib_msg").textContent = "";
      await p68c.vpLoadMidiFile({ name: "brand-new.mid", size: smfA68c.byteLength, arrayBuffer: async () => smfA68c.buffer.slice(0) });
      assert.strictEqual(p68c.midiPl.playing, true, "vpLoadMidiFile must still play MIDI when library save hits 64-file cap");
      assert(ensureEl68c("#vp_lib_msg").textContent.includes("64 files"), "vpLoadMidiFile must surface save error in #vp_lib_msg");
      assert(flashes68c.some(f => f.m.includes("not saved to library")), "vpLoadMidiFile must surface unsaved state in flash");
      p68c.midiStop();
      kv68c.clear();

      // midiLibSaveBatch: { skipDupes: false } must keep both identical saves; default skipDupes: true must classify res.deduplicated as skipped
      const mkBatchFile68c = (name, u8, omitSize = false) => {
        const f = { name, async arrayBuffer() { return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength); } };
        if (!omitSize) f.size = u8.byteLength;
        return f;
      };
      const batchAllowDup68c = await p68c.midiLibSaveBatch([
        mkBatchFile68c("batchdup.mid", smfA68c),
        mkBatchFile68c("batchdup.mid", smfA68c),
      ], { skipDupes: false });
      assert.strictEqual(batchAllowDup68c.saved.length, 2, "midiLibSaveBatch skipDupes:false must save both identical files");
      assert.strictEqual(batchAllowDup68c.skipped.length, 0);
      assert.strictEqual(batchAllowDup68c.failed.length, 0);
      assert.notStrictEqual(batchAllowDup68c.saved[0].entry.id, batchAllowDup68c.saved[1].entry.id);
      assert.strictEqual(batchAllowDup68c.saved[0].deduplicated, false);
      assert.strictEqual(batchAllowDup68c.saved[1].deduplicated, false);
      assert.strictEqual((await p68c.midiLibList()).length, 2);

      const batchDedupNoSize68c = await p68c.midiLibSaveBatch([
        mkBatchFile68c("batchdup.mid", smfA68c, true),
      ]);
      assert.strictEqual(batchDedupNoSize68c.saved.length, 0, "midiLibSaveBatch skipDupes:true must classify res.deduplicated as skipped");
      assert.strictEqual(batchDedupNoSize68c.skipped.length, 1);
      assert.strictEqual(batchDedupNoSize68c.skipped[0].reason, "Already in library");
      assert.strictEqual(batchDedupNoSize68c.failed.length, 0);
      assert.strictEqual((await p68c.midiLibList()).length, 2);
      kv68c.clear();

      // 3. virtual-piano.js: Stage Escape typing-target guard allows #vp_st_bpm revert/blur before exiting Stage
      p68c.vpSt.open = false;
      p68c.vpSt.origBpm = 120;
      p68c.vpSt.bpm = 120;
      p68c.vpSetStage(true);
      assert.strictEqual(p68c.vpSt.stage, true);
      const stBpmIn68c = ensureEl68c("#vp_st_bpm");
      stBpmIn68c.value = "245";
      stBpmIn68c._blurred = false;
      const fireStageEsc68c = target => {
        let stoppedImm = false;
        const ev = {
          type: "keydown", key: "Escape", target, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false,
          preventDefault() {}, stopPropagation() {}, stopImmediatePropagation() { stoppedImm = true; },
        };
        for (const l of ctx.__bootWinListeners.filter(x => x.ev === "keydown" && x.cap)) {
          l.fn(ev);
          if (stoppedImm) break;
        }
        if (!stoppedImm && typeof target?.onkeydown === "function") target.onkeydown(ev);
      };
      fireStageEsc68c(stBpmIn68c);
      assert.strictEqual(p68c.vpSt.stage, true, "Escape in #vp_st_bpm must NOT exit Piano Stage");
      assert.strictEqual(stBpmIn68c.value, "120", "Escape in #vp_st_bpm must revert BPM field");
      assert.strictEqual(stBpmIn68c._blurred, true, "Escape in #vp_st_bpm must blur input");
      fireStageEsc68c({ tagName: "BODY" });
      assert.strictEqual(p68c.vpSt.stage, false, "second Escape outside typing target must exit Piano Stage");

      p68c.vpSetStage(true);
      const stPatch68c = ensureEl68c("#vp_st_patch");
      assert.strictEqual(p68c.vpIsTypingTarget(stPatch68c), true, "#vp_st_patch SELECT must count as typing target");
      stPatch68c._blurred = false;
      fireStageEsc68c(stPatch68c);
      assert.strictEqual(p68c.vpSt.stage, true, "Escape on focused #vp_st_patch must NOT exit Piano Stage");
      assert.strictEqual(stPatch68c._blurred, true, "Escape on #vp_st_patch must blur select");
      fireStageEsc68c({ tagName: "BODY" });
      assert.strictEqual(p68c.vpSt.stage, false, "Escape after #vp_st_patch blur must exit Piano Stage");

      p68c.vpSetStage(true);
      stPatch68c.value = "1";
      stPatch68c._blurred = false;
      stPatch68c.onchange();
      assert.strictEqual(p68c.vpSt.patch, 1);
      assert.strictEqual(p68c.midiPl.patch, 1);
      assert.strictEqual(stPatch68c._blurred, true, "#vp_st_patch onchange must blur select so next Escape exits Stage");
      fireStageEsc68c({ tagName: "BODY" });
      assert.strictEqual(p68c.vpSt.stage, false);

      // 4. party-games.js: importHoedownMidiFile token preservation + .target clear + honest #wl_midi_del failure + cancel guard
      p68c.whoselineOpen("hoedown");
      await new Promise(r => setTimeout(r, 15));
      pmBtns68c[2].onclick(); // "real" piano mode
      const targetKey68c = mkEl68c("BUTTON");
      targetKey68c.classList.add("vp_k", "target");
      const wlKeysEl68c = ensureEl68c("#wl_keys");
      wlKeysEl68c.querySelectorAll = s => (s === ".vp_k.target" ? (targetKey68c.classList.contains("target") ? [targetKey68c] : []) : []);
      createdInputs68c.length = 0;
      ensureEl68c("#wl_midi_import").onclick();
      const impIn68c = createdInputs68c.at(-1);
      assert(impIn68c, "#wl_midi_import must create file input");
      impIn68c.files = [{ name: "imported-hoedown.mid", size: smfA68c.byteLength, arrayBuffer: async () => smfA68c.buffer.slice(0) }];
      await impIn68c.onchange();
      await new Promise(r => setTimeout(r, 25));
      assert.strictEqual(p68c.midiPl.playing, true, "importHoedownMidiFile must call startHoedown -> midiStart after refreshMidiLibrary");
      assert(ensureEl68c("#wl_music_src").value.startsWith("midilib:"), "importHoedownMidiFile must keep imported midilib selection");
      assert(ensureEl68c("#wl_msg").textContent.includes("Imported & playing"), "importHoedownMidiFile must update #wl_msg");
      assert.strictEqual(targetKey68c.classList.contains("target"), false, "importHoedownMidiFile must clear Real Piano .target keys via syncTargets");

      // Failed delete in Hoedown must report failure without wiping selection or clearing storage
      const activeIdBeforeFail68c = ensureEl68c("#wl_music_src").value;
      failIdxPut68c = true;
      await ensureEl68c("#wl_midi_del").onclick();
      failIdxPut68c = false;
      assert(ensureEl68c("#wl_midi_stat").textContent.includes("Delete failed"), "#wl_midi_del failure must report Delete failed in stat");
      assert(ensureEl68c("#wl_msg").textContent.includes("Delete failed"), "#wl_midi_del failure must report Delete failed in msg");
      assert.strictEqual(ensureEl68c("#wl_music_src").value, activeIdBeforeFail68c, "failed delete must keep active selection");
      assert.strictEqual((await p68c.midiLibList()).length, 1, "failed delete must keep library entry");

      // Successful delete removes entry and stops playback
      await ensureEl68c("#wl_midi_del").onclick();
      assert.strictEqual(p68c.midiPl.playing, false);
      assert.strictEqual(ensureEl68c("#wl_music_src").value, "builtin");
      assert.strictEqual((await p68c.midiLibList()).length, 0);

      // Concurrency cancel guard: closing modal during import refresh (post-save refreshMidiLibrary read) must abort startHoedown
      holdListSkip68c = 1;
      holdListResolvers68c = [];
      createdInputs68c.length = 0;
      ensureEl68c("#wl_midi_import").onclick();
      const impInCancel68c = createdInputs68c.at(-1);
      impInCancel68c.files = [{ name: "cancel-hoedown.mid", size: smfA68c.byteLength, arrayBuffer: async () => smfA68c.buffer.slice(0) }];
      const pendingImp68c = impInCancel68c.onchange();
      await new Promise(r => setTimeout(r, 15));
      assert.strictEqual(holdListResolvers68c.length, 1, "import must pause specifically on refreshMidiLibrary midilib:index read");
      assert.strictEqual((kv68c.get("midilib:index") || []).length, 1, "midiLibSave must commit before refreshMidiLibrary pauses");
      ensureEl68c("#cl").onclick(); // closes modal -> bumps st.midiReqTok
      while (holdListResolvers68c.length) holdListResolvers68c.shift()();
      holdListResolvers68c = null;
      await pendingImp68c;
      await new Promise(r => setTimeout(r, 15));
      assert.strictEqual(p68c.midiPl.playing, false, "closing modal during import refresh must never start MIDI playback");
      assert.strictEqual(ensureEl68c("#wl_msg").textContent.includes("Imported & playing cancel-hoedown"), false);
    } finally {
      holdListSkip68c = 0;
      holdListResolvers68c = null;
      failIdxPut68c = false;
      p68c.midiStop();
      p68c.resetBonusCleanup(null);
      p68c.vpSt.open = false; p68c.vpSt.stage = false; p68c.vpSt.patch = 0; p68c.midiPl.patch = 0;
      ctx.kvDb = origKv68c;
      ctx.document.querySelector = origQS68c;
      ctx.document.querySelectorAll = origQSA68c;
      ctx.document.createElement = origCE68c;
      ctx.$ = origDollar68c;
      ctx.AudioContext = origAC68c;
      ctx.flash = origFlash68c;
      ctx.document.body.classList = origBodyCls68c;
      if (origScreen68c === undefined) delete ctx.screen; else ctx.screen = origScreen68c;
      ctx.document.fullscreenElement = origFsEl68c;
      ctx.__prevAc68c = origPrevAc68c; ctx.__prevBus68c = origPrevBus68c;
      vm.runInContext("ac = __prevAc68c; midiPl.bus = __prevBus68c; delete globalThis.__prevAc68c; delete globalThis.__prevBus68c;", ctx);
    }
  }

  // ---- Pass 70: Expanded 60-Cat Daypardy Bank + Twitch Creator Rule Engine ----
  {
    const p70 = getLex(ctx, [
      "JEOPARDY_CATS", "JEOPARDY_DEEP_CATS", "JEOPARDY_CULTURE_CATS",
      "jeopardyNewState", "jeopardyJudge", "jeopardyStats", "jeopardyPickCategories",
      "twitchParseChatCommand", "twitchParseIrcLine", "twitchParsePollVote", "twitchParseChatPickVote",
      "twitchNormalizeRule", "twitchEvaluateRuleEvent", "twitchLoadSavedRules", "twitchDeriveEventId",
      "twitchValidateId", "TWITCH_RULE_PRESETS", "twitchValidateEventSubMessage", "twitchCreateIrcClient",
      "twitchShow", "twitchShowTeardown", "jeopardyOpen", "resetBonusCleanup", "LS"
    ]);
    const packSrc = fs.readFileSync(path.join(ROOT, "vendor", "daypardy-pack.js"), "utf8");
    vm.runInContext(packSrc, ctx, { filename: "daypardy-pack.js" });
    const packObj = ctx.DAYAMP_DAYPARDY_PACK;
    assert(packObj && Array.isArray(packObj.categories), "DAYAMP_DAYPARDY_PACK must load in JS runtime");
    assert.strictEqual(packObj.categories.length, 72, "expected 72 new pack categories");
    assert.strictEqual(packObj.finals.length, 40, "expected 40 new pack finals");

    const jStats = p70.jeopardyStats();
    assert.strictEqual(jStats.categories, 90, "expected 90 total categories with built-ins");
    assert.strictEqual(jStats.clues, 1350, "expected 1350 total clues with built-ins (15 per cat)");
    assert.strictEqual(jStats.minDepth, 15, "expected minimum 15 clues across every category");
    assert(jStats.finals >= 45, "expected >= 45 total finals");

    // 1. Default classic mode without {fresh:true} MUST preserve JEOPARDY_CATS verbatim
    const defClassic = p70.jeopardyNewState(["P1"], "classic");
    assert.deepStrictEqual(defClassic.cats.map(c => c.name), p70.JEOPARDY_CATS.map(c => c.name));

    // 2. General mode fresh boards use non-repeating ra_jp_seen deck cleanly
    if (p70.LS && p70.LS.del) p70.LS.del("ra_jp_seen");
    const gen1 = p70.jeopardyNewState(["P1"], "general", { fresh: true });
    const gen2 = p70.jeopardyNewState(["P1"], "general", { fresh: true });
    assert.strictEqual(gen1.cats.length, 6);
    assert.strictEqual(gen2.cats.length, 6);
    const setG1 = new Set(gen1.cats.map(c => c.name));
    assert(gen2.cats.every(c => !setG1.has(c.name)), "consecutive general fresh boards must not repeat categories");

    // 3. Pass 67 !pick command compatibility + IRC @bits + USERNOTICE + creator rule engine
    assert.strictEqual(p70.twitchParseChatCommand("!pick A200"), null, "Pass 67 contract: !pick remains invalid for chat buzzer parser");
    const pollV = p70.twitchParsePollVote("!2");
    assert(pollV && pollV.action === "cat_vote" && pollV.value === 1);
    assert.strictEqual(p70.twitchParsePollVote("!5"), null);
    const pickV = p70.twitchParseChatPickVote("!pick C600", 6);
    assert(pickV && pickV.action === "chat_pick_vote" && pickV.value.col === 2 && pickV.value.val === 600);
    assert.strictEqual(p70.twitchParseChatPickVote("!pick G200", 6), null);

    const bitsMsg = p70.twitchParseIrcLine("@bits=250;id=mb1;user-id=u77;display-name=CheerAce :c!c@c PRIVMSG #dayamp :Cheer250 go!");
    assert(bitsMsg && bitsMsg.kind === "PRIVMSG" && bitsMsg.bits === 250);
    const subNotice = p70.twitchParseIrcLine("@id=un1;msg-id=submysterygift;msg-param-mass-gift-count=5;user-id=u88;display-name=Gifter :tmi.twitch.tv USERNOTICE #dayamp");
    assert(subNotice && subNotice.kind === "USERNOTICE" && subNotice.msgId === "submysterygift" && subNotice.count === 5);

    assert.strictEqual(p70.twitchNormalizeRule({ trigger: "chat_cmd", cmd: "!buzz", action: "sfx_callout" }), null, "must reject reserved !buzz cmd");
    const cdMap70 = new Map();
    const rules70 = p70.TWITCH_RULE_PRESETS.donor_spotlight;
    const hit1 = p70.twitchEvaluateRuleEvent({ trigger: "bits", amount: 500 }, rules70, cdMap70, 10000);
    assert.strictEqual(hit1.length, 2, "500 bits matches both 25+ donor_category and 500+ steal_board");
    const hitCd = p70.twitchEvaluateRuleEvent({ trigger: "bits", amount: 500 }, rules70, cdMap70, 12000);
    assert.strictEqual(hitCd.length, 0, "cooldown must block immediate re-trigger");

    // 4. Hype 2X Fever multiplier calculation
    const fvState = p70.jeopardyNewState(["P1"], "classic");
    fvState.feverCluesLeft = 1;
    fvState.active = fvState.board[0][0];
    const fvRes = p70.jeopardyJudge(fvState, "P1", true);
    assert.strictEqual(fvRes.delta, 400, "2X Fever must double standard $200 payout to $400");
    assert.strictEqual(fvRes.fever, true);
    assert.strictEqual(fvState.feverCluesLeft, 0);

    // 5. Integrated DOM verification for donor swap, !1-!4 poll, !pick vote, hype 2X, steal_board, sfx_callout
    const origQS70 = ctx.document.querySelector;
    const origQSA70 = ctx.document.querySelectorAll;
    const origCE70 = ctx.document.createElement;
    const origDollar70 = ctx.$;
    const origBodyCls70 = ctx.document.body.classList;
    const els70 = new Map();
    const docCls70 = new Set();
    const setupCls70 = new Set();
    const mkEl70 = (tag = "div") => {
      const cls = new Set();
      const children = [];
      let _id = "", _txt = "", _val = "";
      const collectTxt = node => (node._ownTxt || "") + (Array.isArray(node.children) ? node.children.map(collectTxt).join(" ") : "");
      const el = {
        tagName: String(tag).toUpperCase(),
        style: { width: "", setProperty() {}, removeProperty() {}, getPropertyValue: () => "" },
        dataset: {},
        hidden: false,
        disabled: false,
        children,
        parentElement: null,
        className: "",
        get value() {
          if (_val) return _val;
          const opt = children.find(c => c && c.tagName === "OPTION");
          return opt ? opt.value : "";
        },
        set value(v) { _val = String(v ?? ""); },
        get textContent() { return children.length ? collectTxt(el) : _txt; },
        set textContent(v) { _txt = String(v ?? ""); el._ownTxt = _txt; children.length = 0; },
        classList: {
          add: c => cls.add(c),
          remove: c => cls.delete(c),
          contains: c => cls.has(c),
          toggle: (c, f) => (f === undefined ? (cls.has(c) ? cls.delete(c) : cls.add(c)) : f ? cls.add(c) : cls.delete(c)),
        },
        get id() { return _id; },
        set id(v) { _id = String(v || ""); if (_id) els70.set("#" + _id, el); },
        set innerHTML(s) {
          children.length = 0;
          if (_id === "setupBody") {
            for (const k of [...els70.keys()]) if (/^#(jp_|pg_|tw_|cl$)/.test(k)) els70.delete(k);
            for (const m of String(s || "").matchAll(/\bid="([^"]+)"/g)) {
              if (!els70.has("#" + m[1])) {
                const sub = mkEl70("div");
                sub.id = m[1];
                if (/^(?:pg_box|jp_stage|jp_dd_box|jp_tw_tally|jp_tw_badge|jp_egg_fx|jp_replay|jp_donor_modal|jp_cat_poll|jp_pick_poll)$/.test(m[1])) sub.hidden = true;
                el.append(sub);
              }
            }
          }
        },
        append: (...nodes) => {
          for (const n of nodes) {
            if (n && typeof n === "object") {
              n.parentElement = el;
              children.push(n);
              const reg = node => { if (node?.id) els70.set("#" + node.id, node); if (Array.isArray(node?.children)) node.children.forEach(reg); };
              reg(n);
            }
          }
        },
        prepend: (...nodes) => el.append(...nodes),
        appendChild: n => { el.append(n); return n; },
        replaceChildren: (...nodes) => { children.length = 0; el.append(...nodes); },
        insertBefore: (n) => { el.append(n); return n; },
        remove: () => {},
        click: () => { if (typeof el.onclick === "function") el.onclick(); },
        focus() {},
        setAttribute() {},
        getAttribute: () => null,
        querySelector: s => els70.get(s) || null,
        querySelectorAll: s => (s === "#jp_grid .jp_cat" ? (els70.get("#jp_grid")?.children || []).filter(c => c.className === "jp_cat") : []),
      };
      el._ownTxt = "";
      return el;
    };
    const sEl70 = mkEl70("div"); sEl70.id = "setup";
    sEl70.classList = { add: c => setupCls70.add(c), remove: c => setupCls70.delete(c), contains: c => setupCls70.has(c), toggle: (c, f) => (f ? setupCls70.add(c) : setupCls70.delete(c)) };
    els70.set("#setup .h", mkEl70("div"));
    const sbEl70 = mkEl70("div"); sbEl70.id = "setupBody";
    ctx.document.body.classList = { add: c => docCls70.add(c), remove: c => docCls70.delete(c), contains: c => docCls70.has(c), toggle: (c, f) => (f ? docCls70.add(c) : docCls70.delete(c)) };
    ctx.document.querySelector = s => els70.get(s) || null;
    ctx.document.querySelectorAll = s => sEl70.querySelectorAll(s);
    ctx.document.createElement = tag => mkEl70(tag);
    ctx.$ = s => ctx.document.querySelector(s);

    try {
      p70.jeopardyOpen("general", { fresh: true });
      assert(ctx.document.querySelector("#jp_bank_badge").textContent.includes("90 cats / 1350 clues"));

      // Trigger Donor Pick via rule_event (bits: 100)
      const bRes = p70.twitchShow.injectIntentForTest({ source: "twitch-irc", source_event_id: "b70-1", kind: "rule_event", trigger: "bits", amount: 100, user_id: "d70-1", display_name: "PatronAce", received_ms: 100 });
      assert.strictEqual(bRes.ok, true);
      assert.strictEqual(ctx.document.querySelector("#jp_donor_modal").hidden, false);
      const col1Before = els70.get("#jp_grid").children[0].textContent;
      const chosenCat = els70.get("#jp_donor_cat").children[0].value;
      ctx.document.querySelector("#jp_donor_apply").click();
      assert.strictEqual(ctx.document.querySelector("#jp_donor_modal").hidden, true);
      const col1After = els70.get("#jp_grid").children[0].textContent;
      assert.notStrictEqual(col1After, col1Before, "Donor Swap must update board category column");
      assert.strictEqual(col1After, chosenCat.toUpperCase());

      // Start Chat !1-!4 Category Poll and vote !2 twice
      assert.strictEqual(p70.twitchShow.triggerDonorAction("cat_vote_start", null, "Host").ok, true);
      assert.strictEqual(ctx.document.querySelector("#jp_cat_poll").hidden, false);
      p70.twitchShow.injectIntentForTest({ source: "twitch-irc", source_event_id: "pv70-1", user_id: "pv-u1", display_name: "V1", action: "cat_vote", value: 1, received_ms: 200 });
      p70.twitchShow.injectIntentForTest({ source: "twitch-irc", source_event_id: "pv70-2", user_id: "pv-u2", display_name: "V2", action: "cat_vote", value: 1, received_ms: 210 });
      assert(ctx.document.querySelector("#jp_cat_poll").textContent.includes("2 votes"));
      ctx.document.querySelector("#jp_poll_apply").click();
      assert.strictEqual(ctx.document.querySelector("#jp_cat_poll").hidden, true);

      // Chat !pick vote tally + open top pick
      const pkRes = p70.twitchShow.injectIntentForTest({ source: "twitch-irc", source_event_id: "pk70-1", user_id: "pk-u1", display_name: "Picker", action: "chat_pick_vote", value: { col: 1, colLetter: "B", val: 400 }, received_ms: 300 });
      assert.strictEqual(pkRes.ok, true);
      assert.strictEqual(ctx.document.querySelector("#jp_pick_poll").hidden, false);
      ctx.document.querySelector("#jp_pick_apply").click();
      assert.strictEqual(ctx.document.querySelector("#jp_stage").hidden, false);
      if (!ctx.document.querySelector("#jp_dd_box").hidden) {
        ctx.document.querySelector("#jp_wager_go").click();
        ctx.document.querySelector("#jp_choices")?.children?.[0]?.click?.();
      }

      // Steal board + Hype 2X Fever + SFX callout
      p70.twitchShow.triggerDonorAction("hype_bonus", 100, "MegaFan");
      assert(ctx.document.querySelector("#jp_hype_lbl").textContent.includes("2X FEVER ACTIVE"));
      p70.twitchShow.triggerDonorAction("steal_board", null, "Robber");
      assert(ctx.document.querySelector("#jp_msg").textContent.includes("STOLE BOARD CONTROL"));
      p70.twitchShow.triggerDonorAction("sfx_callout", "fanfare", "Cheers");
      assert(ctx.document.querySelector("#jp_msg").textContent.includes("SFX Shoutout"));

      ctx.document.querySelector("#cl").click();
      p70.twitchShowTeardown(true);

      // 6. Pass 70 Kaizen (5S-003 C5) harvest regression checks
      // 6a. Empty rule list [] persists across reload; corrupt non-empty list falls back to chill_quiz
      p70.twitchShow.setRules([]);
      assert.strictEqual(p70.twitchLoadSavedRules().length, 0, "deleting all rules ([]) must persist instead of resurrecting chill_quiz");
      p70.LS.set("ra_tw_rules_v1", [{ bad: true }]);
      assert(p70.twitchLoadSavedRules().length > 0, "corrupt non-empty rules list should fall back safely");
      p70.twitchShow.applyPreset("chill_quiz");

      // 6b. twitchNormalizeRule: reject empty channel_points rewardId, donor_spotlight clean, hype_bonus blank/numeric param, prototype-safe applyPreset, 24-rule cap fail-closed
      assert.strictEqual(p70.twitchNormalizeRule({ trigger: "channel_points", rewardId: "", action: "hype_bonus" }), null, "channel_points rule with empty rewardId must be rejected");
      assert.strictEqual(p70.twitchNormalizeRule({ trigger: "channel_points", rewardId: "bad id", action: "hype_bonus" }), null, "invalid rewardId must be rejected");
      assert(p70.TWITCH_RULE_PRESETS.donor_spotlight.every(r => r.trigger !== "channel_points" || !!r.rewardId), "donor_spotlight preset must contain zero broken empty-reward rules");
      const hbBlank = p70.twitchNormalizeRule({ trigger: "chat_cmd", cmd: "!boost", action: "hype_bonus", param: "" });
      const hbNum = p70.twitchNormalizeRule({ trigger: "chat_cmd", cmd: "!boost2", action: "hype_bonus", param: 50 });
      assert.strictEqual(hbBlank?.param, "25", "blank hype_bonus param must default to 25 (not clamp Number('')=0 to 5)");
      assert.strictEqual(hbNum?.param, "50", "numeric hype_bonus param must normalize cleanly");
      assert.strictEqual(p70.twitchShow.applyPreset("toString"), false, "applyPreset must reject prototype keys");
      assert.strictEqual(p70.twitchShow.applyPreset("constructor"), false, "applyPreset must reject constructor key");

      p70.twitchShow.setRules(Array.from({ length: 24 }, (_, i) => ({
        id: "cap_" + i, trigger: "bits", minAmount: 10 + i, action: "sfx_callout", param: "fanfare", cooldownSec: 5,
      })));
      assert.strictEqual(p70.twitchShow.addRule({ id: "cap_overflow", trigger: "bits", minAmount: 50, action: "sfx_callout" }), null, "25th rule must fail closed with null");
      assert.strictEqual(p70.twitchShow.getRules().length, 24);
      p70.twitchShow.applyPreset("chill_quiz");

      // 6c. Long 128-char IRC message IDs stay <= 128 chars, pass twitchValidateId, and stay distinct
      const longBaseA = "a".repeat(120) + "_1234567";
      const longBaseB = "a".repeat(120) + "_7654321";
      assert.strictEqual(longBaseA.length, 128);
      const derA = p70.twitchDeriveEventId(longBaseA, "pv");
      const derB = p70.twitchDeriveEventId(longBaseB, "pv");
      assert(derA.length <= 128 && derB.length <= 128 && p70.twitchValidateId(derA, 128) && p70.twitchValidateId(derB, 128));
      assert.notStrictEqual(derA, derB, "distinct 128-char IDs must produce distinct derived IDs");
      const ircEmitted70 = [];
      let capSock70 = null;
      const ircMockLong = p70.twitchCreateIrcClient({
        wsFactory: () => { capSock70 = { readyState: 1, send() {}, close() {} }; return capSock70; },
        onCommand: cmd => ircEmitted70.push(cmd),
      });
      ircMockLong.connect("dayamp", { allowLoopback: true, url: "ws://127.0.0.1:9999/irc" });
      capSock70.onmessage({ data: `@bits=100;id=${longBaseA};user-id=u70L;display-name=LongId :l!l@l PRIVMSG #dayamp :!hype\r\n` });
      ircMockLong.disconnect("CLOSED");
      assert.strictEqual(ircEmitted70.length, 2, "expected both :cmd and :bits commands from long-ID message");
      assert(ircEmitted70.every(ev => ev.source_event_id.length <= 128 && p70.twitchValidateId(ev.source_event_id, 128)), "derived IRC source_event_ids must stay <= 128 valid chars");

      // 6d. Pre-admit cooldown preservation + Channel Points rule cooldown/numeric hype_bonus parity
      p70.jeopardyOpen("classic");
      p70.twitchShow.setRules([
        { id: "cp_hype", enabled: true, trigger: "channel_points", rewardId: "rew-hype-50", action: "hype_bonus", param: "50", cooldownSec: 30 },
        { id: "cmd_hype", enabled: true, trigger: "chat_cmd", cmd: "!hype", action: "hype_bonus", param: "25", cooldownSec: 30 },
      ]);
      p70.twitchShow.blockUser("bad-u70");
      const blkRes = p70.twitchShow.injectIntentForTest({ source: "twitch-irc", source_event_id: "blk-1", kind: "rule_event", trigger: "chat_cmd", cmd: "!hype", user_id: "bad-u70", display_name: "Blocked", received_ms: 5000 });
      assert.strictEqual(blkRes.ok, false);
      // Pause gate and try good user -> also rejected and must NOT burn cooldown
      p70.twitchShow.setPaused(true);
      const pausedRes = p70.twitchShow.injectIntentForTest({ source: "twitch-irc", source_event_id: "pau-1", kind: "rule_event", trigger: "chat_cmd", cmd: "!hype", user_id: "good-u70", display_name: "Good", received_ms: 5100 });
      assert.strictEqual(pausedRes.ok, false);
      p70.twitchShow.setPaused(false);
      // Duplicate sub-event ID rejected by gate.admit() inside handleIncoming MUST NOT burn ruleCooldowns
      assert.strictEqual(p70.twitchShow.injectIntentForTest({ source: "twitch-irc", source_event_id: "dup70:cmd_hype", user_id: "u-pre", display_name: "Pre", action: "sfx_callout", value: "fanfare", received_ms: 5150 }).ok, true);
      const dupRuleRes = p70.twitchShow.injectIntentForTest({ source: "twitch-irc", source_event_id: "dup70", kind: "rule_event", trigger: "chat_cmd", cmd: "!hype", user_id: "good-u70", display_name: "Good", received_ms: 5160 });
      assert.strictEqual(dupRuleRes.ok, false);
      assert.strictEqual(dupRuleRes.reason, "duplicate_event");
      const okFirst = p70.twitchShow.injectIntentForTest({ source: "twitch-irc", source_event_id: "ok-70", kind: "rule_event", trigger: "chat_cmd", cmd: "!hype", user_id: "good-u70", display_name: "Good", received_ms: 5200 });
      assert.strictEqual(okFirst.ok, true, "prior blocked/paused/duplicate rejections must NOT burn rule cooldown");
      assert(ctx.document.querySelector("#jp_hype_lbl").textContent.includes("25%"));

      // Channel Points rule redemption normalizes hype_bonus param to numeric and enforces cooldownSec
      const rMapBuilt = p70.twitchShow.buildRewardMap();
      const esMsg = p70.twitchValidateEventSubMessage({
        metadata: { message_id: "es-cp-1", message_type: "notification", subscription_type: "channel.channel_points_custom_reward_redemption.add", subscription_version: "1" },
        payload: { subscription: { id: "sub-70", type: "channel.channel_points_custom_reward_redemption.add", version: "1" }, event: { id: "red-cp-1", broadcaster_user_id: "bc-70", user_id: "cp-u1", user_name: "CPDonor", reward: { id: "rew-hype-50", title: "Hype" }, user_input: "" } },
      }, { broadcasterUserId: "bc-70", subscriptionId: "sub-70", rewardMap: rMapBuilt });
      assert(esMsg && esMsg.kind === "notification" && esMsg.value === 50 && typeof esMsg.value === "number" && esMsg.ruleId === "cp_hype", "EventSub rule mapping must normalize numeric value and carry ruleId");
      const cpOk = p70.twitchShow.injectIntentForTest({
        source: "twitch-eventsub", source_event_id: "es-cp-1", extra_dedupe_id: "red-cp-1", rewardId: esMsg.rewardId, ruleId: esMsg.ruleId,
        user_id: esMsg.userId, display_name: esMsg.displayName, action: esMsg.action, value: esMsg.value, received_ms: 6000,
      });
      assert.strictEqual(cpOk.ok, true);
      assert(ctx.document.querySelector("#jp_hype_lbl").textContent.includes("75%"));
      const cpCooldown = p70.twitchShow.injectIntentForTest({
        source: "twitch-eventsub", source_event_id: "es-cp-2", extra_dedupe_id: "red-cp-2", rewardId: esMsg.rewardId, ruleId: esMsg.ruleId,
        user_id: "cp-u2", display_name: "CPDonor2", action: esMsg.action, value: esMsg.value, received_ms: 7000,
      });
      assert.strictEqual(cpCooldown.ok, false);
      assert.strictEqual(cpCooldown.reason, "rule_cooldown", "Channel Points rule must enforce cooldownSec");
      p70.twitchShow.applyPreset("chill_quiz");
      ctx.document.querySelector("#cl").click();

      // 6e. Party games: Day Double preserves feverCluesLeft; 6-player steal_board blocked; cat_vote & chat_pick_vote per-user dedupe; catPoll phase-gated + DD preserved
      const ddFvState = p70.jeopardyNewState(["P1"], "classic");
      ddFvState.feverCluesLeft = 2;
      ddFvState.phase = "dd";
      ddFvState.wager = 500;
      ddFvState.active = { ...ddFvState.board[0][1], dd: true };
      const ddRes = p70.jeopardyJudge(ddFvState, "P1", true, 500);
      assert.strictEqual(ddRes.fever, false);
      assert.strictEqual(ddFvState.feverCluesLeft, 2, "Day Double must NOT consume 2X Fever clues");

      p70.jeopardyOpen("classic");
      for (let pi = 0; pi < 5; pi++) ctx.document.querySelector("#jp_add_p").click();
      const stealBlocked = p70.twitchShow.triggerDonorAction("steal_board", null, "FullRoom");
      assert.strictEqual(stealBlocked.ok, true);
      assert(ctx.document.querySelector("#jp_msg").textContent.includes("Board already full"), "steal_board must refuse phantom Chat controller when 6 players fill seats");
      assert(!ctx.document.querySelector("#jp_scores").textContent.includes("[BOARD] [A] Chat"), "controller must not become phantom Chat");
      assert(ctx.document.querySelector("#jp_scores").textContent.includes("[BOARD] [A] P1"), "P1 must retain [BOARD] control when 6 players fill seats");
      ctx.document.querySelector("#cl").click();

      // Poll dedupe + pickTile phase gate + DD preservation on Donor swap + stale tilePickVotes clear
      p70.jeopardyOpen("classic");
      assert.strictEqual(p70.twitchShow.triggerDonorAction("cat_vote_start", null, "Host").ok, true);
      p70.twitchShow.injectIntentForTest({ source: "twitch-irc", source_event_id: "dv1", user_id: "same-v", display_name: "Spammer", action: "cat_vote", value: 0, received_ms: 100 });
      p70.twitchShow.injectIntentForTest({ source: "twitch-irc", source_event_id: "dv2", user_id: "same-v", display_name: "Spammer", action: "cat_vote", value: 0, received_ms: 110 });
      assert(ctx.document.querySelector("#jp_cat_poll").textContent.includes("1 vote"), "cat_vote must dedupe repeat votes from same user_id");

      p70.twitchShow.injectIntentForTest({ source: "twitch-irc", source_event_id: "dpk1", user_id: "same-pk", display_name: "PickSpam", action: "chat_pick_vote", value: { col: 0, colLetter: "A", val: 200 }, received_ms: 120 });
      p70.twitchShow.injectIntentForTest({ source: "twitch-irc", source_event_id: "dpk2", user_id: "same-pk", display_name: "PickSpam", action: "chat_pick_vote", value: { col: 0, colLetter: "A", val: 200 }, received_ms: 130 });
      assert(ctx.document.querySelector("#jp_pick_poll").textContent.includes("A$200 (1)"), "chat_pick_vote must dedupe repeat votes from same user_id");

      // Donor Pick on Col 1 clears stale tilePickVotes & preserves Daily Double; opening a tile hides/clears catPoll
      const origRand70 = ctx.Math.random;
      try {
        const seq70 = [0.99, 0.99, 0.99, 0.99, 0.99, 0]; // identity col shuffle -> ddCols [0,1], row=1 on Col 0 -> child index 12 is deterministic DD
        ctx.Math.random = () => (seq70.length ? seq70.shift() : 0);
        p70.jeopardyOpen("classic");
      } finally {
        ctx.Math.random = origRand70;
      }
      p70.twitchShow.injectIntentForTest({ source: "twitch-irc", source_event_id: "ddpk1", user_id: "dd-pk-u", display_name: "PickDD", action: "chat_pick_vote", value: { col: 0, colLetter: "A", val: 200 }, received_ms: 135 });
      assert.strictEqual(ctx.document.querySelector("#jp_pick_poll").hidden, false);
      p70.twitchShow.triggerDonorAction("donor_category", null, "SwapperDD");
      ctx.document.querySelector("#jp_donor_apply").click();
      assert.strictEqual(ctx.document.querySelector("#jp_pick_poll").hidden, true, "column swap must clear stale tilePickVotes");
      els70.get("#jp_grid").children[12].click(); // Col 0 Row 1 ($400) after swap MUST still be DD
      assert.strictEqual(ctx.document.querySelector("#jp_dd_box").hidden, false, "column swap must preserve Daily Double flag on replaced column");
      ctx.document.querySelector("#cl").click();

      // Re-open classic to verify opening a regular tile closes & hides active catPoll
      p70.jeopardyOpen("classic");
      assert.strictEqual(p70.twitchShow.triggerDonorAction("cat_vote_start", null, "Host").ok, true);
      assert.strictEqual(ctx.document.querySelector("#jp_cat_poll").hidden, false);
      els70.get("#jp_grid").children[6].click(); // open A$200 tile -> enters clue phase
      assert.strictEqual(ctx.document.querySelector("#jp_stage").hidden, false);
      assert.strictEqual(ctx.document.querySelector("#jp_cat_poll").hidden, true, "entering clue phase must close and hide active catPoll");
      ctx.document.querySelector("#cl").click();

      // 6f. Cold general open (DAYAMP_DAYPARDY_PACK === null) preserves ra_jp_seen and does not clobber Donor swap on async pack load
      const savedPack70 = ctx.DAYAMP_DAYPARDY_PACK;
      const origHeadAppend70 = ctx.document.head.append;
      try {
        ctx.DAYAMP_DAYPARDY_PACK = null;
        p70.LS.set("ra_jp_seen", ["KeepClassicHistory"]);
        assert.deepStrictEqual(JSON.parse(JSON.stringify(p70.jeopardyPickCategories("general", { fresh: true }))), []);
        assert.deepStrictEqual(JSON.parse(JSON.stringify(p70.LS.get("ra_jp_seen"))), ["KeepClassicHistory"], "empty cold general pool must never wipe ra_jp_seen");

        let pendingScript70 = null;
        vm.runInContext("_jpPackLoading = null;", ctx);
        ctx.document.head.append = s => { pendingScript70 = s; };
        p70.jeopardyOpen("general", { fresh: true });
        assert(pendingScript70, "jeopardyEnsurePack must inject script tag when pack unloaded");
        p70.twitchShow.triggerDonorAction("donor_category", null, "EarlyDonor");
        ctx.document.querySelector("#jp_donor_apply").click();
        const swappedCol1 = els70.get("#jp_grid").children[0].textContent;
        ctx.DAYAMP_DAYPARDY_PACK = savedPack70;
        pendingScript70.onload();
        await Promise.resolve();
        assert.strictEqual(els70.get("#jp_grid").children[0].textContent, swappedCol1, "async pack load must NOT overwrite an already-swapped board");
        ctx.document.querySelector("#cl").click();

        // Cold mix open with pack missing must NOT burn 6 ra_jp_seen entries before async pack rehydrate
        p70.LS.set("ra_jp_seen", ["KeepMixHistory"]);
        ctx.DAYAMP_DAYPARDY_PACK = null;
        let pendingMixScript70 = null;
        vm.runInContext("_jpPackLoading = null;", ctx);
        ctx.document.head.append = s => { pendingMixScript70 = s; };
        p70.jeopardyOpen("mix", { fresh: true });
        assert(pendingMixScript70, "jeopardyEnsurePack must inject script tag on cold mix open");
        assert.deepStrictEqual(JSON.parse(JSON.stringify(p70.LS.get("ra_jp_seen"))), ["KeepMixHistory"], "cold mix open must not burn ra_jp_seen before async pack rehydrate");
        ctx.DAYAMP_DAYPARDY_PACK = savedPack70;
        pendingMixScript70.onload();
        await Promise.resolve();
        await Promise.resolve();
        const afterMixSeen = JSON.parse(JSON.stringify(p70.LS.get("ra_jp_seen")));
        assert.strictEqual(afterMixSeen.length, 7, "rehydrate after cold mix open must persist 6 categories once (1 + 6)");
        assert.strictEqual(afterMixSeen[0], "KeepMixHistory");
        ctx.document.querySelector("#cl").click();
      } finally {
        ctx.DAYAMP_DAYPARDY_PACK = savedPack70;
        ctx.document.head.append = origHeadAppend70;
      }

      p70.jeopardyOpen("classic", { fresh: true });
      const catsA71 = Array.from(ctx.document.querySelectorAll("#jp_grid .jp_cat")).map((el) => el.textContent);
      p70.jeopardyOpen("classic", { fresh: true });
      const catsB71 = Array.from(ctx.document.querySelectorAll("#jp_grid .jp_cat")).map((el) => el.textContent);
      assert.strictEqual(catsA71.length, 6, "Pass 71: expected 6 classic categories on first fresh draw");
      assert.strictEqual(catsB71.length, 6, "Pass 71: expected 6 classic categories on second fresh draw");
      const overlap71 = catsA71.filter((t) => catsB71.includes(t));
      assert.strictEqual(overlap71.length, 0, "Pass 71: consecutive fresh classic draws should not repeat categories: " + JSON.stringify(overlap71));

      p70.twitchShowTeardown(true);
    } finally {
      p70.twitchShowTeardown(true);
      p70.resetBonusCleanup(null);
      ctx.document.body.classList = origBodyCls70;
      ctx.document.querySelector = origQS70;
      ctx.document.querySelectorAll = origQSA70;
      ctx.document.createElement = origCE70;
      ctx.$ = origDollar70;
    }

    // Pass 71: Unified skin theme tokens across every theme + light/dark mode classification
    const p71 = getLex(ctx, ["THEMES", "themeComputeDerivedVars", "themeContrastRatio", "themeParseRgb"]);
    assert.strictEqual(typeof p71.themeComputeDerivedVars, "function");
    assert.strictEqual(typeof p71.themeContrastRatio, "function");
    assert.strictEqual(typeof p71.themeParseRgb, "function");
    const lightThemeNames71 = new Set(["beige", "candy", "dmg", "paper", "daycast", "snes"]);
    for (const [tName, tObj] of Object.entries(p71.THEMES)) {
      const comp = p71.themeComputeDerivedVars(tObj, tName);
      assert(comp && (comp.mode === "light" || comp.mode === "dark"), `Pass 71: theme ${tName} must resolve light or dark mode`);
      if (lightThemeNames71.has(tName)) {
        assert.strictEqual(comp.mode, "light", `Pass 71: theme ${tName} should resolve to light mode`);
      }
      for (const reqVar of ["--ui-bg", "--ui-fg", "--ui-acc-lcd", "--ui-msg-bg", "--ui-tile-solid", "--ui-tile-bg", "--ui-hdr-bg", "--ui-hdr-fg", "--ui-btn-bg", "--ui-btn-fg", "--ui-stage-panel", "--ui-stage-shell"]) {
        assert(typeof comp.vars[reqVar] === "string" && comp.vars[reqVar].length > 0, `Pass 71: theme ${tName} missing ${reqVar}`);
      }
      assert(!/transparent|,\s*0\)\s*$/i.test(comp.vars["--ui-tile-solid"]), `Pass 71: theme ${tName} --ui-tile-solid must not be transparent: ${comp.vars["--ui-tile-solid"]}`);
    }
    const toxicComp71 = p71.themeComputeDerivedVars(p71.THEMES.toxic, "toxic");
    assert.strictEqual(toxicComp71.mode, "dark", "Pass 71: toxic theme should stay dark");
    assert(!/^#000(?:000)?$/i.test(toxicComp71.vars["--ui-fg"].trim()), "Pass 71: toxic theme --ui-fg must stay bright and readable");

    // Pass 72: Complex SMF parser hardening, polyphonic DSP voice ceiling, stale/burst cap, WebAudio node disconnect cleanup, vpLowerBound
    const p72 = getLex(ctx, [
      "midiParse", "midiBuildSmf", "midiStart", "midiStop", "midiVoice",
      "midiSetDrums", "midiEngineStats", "midiReleaseAll", "midiEnsureBus",
      "midiPl", "MIDI_MAX_VOICES", "vpLowerBound"
    ]);
    const vlq72 = n => {
      const out = [];
      let v = n >>> 0;
      out.unshift(v & 0x7f);
      while ((v >>= 7) > 0) out.unshift((v & 0x7f) | 0x80);
      return out;
    };
    const mkSmf72 = (tpq, trackChunks) => {
      const hdr = [
        0x4d, 0x54, 0x68, 0x64, 0x00, 0x00, 0x00, 0x06,
        0x00, trackChunks.length > 1 ? 0x01 : 0x00,
        (trackChunks.length >> 8) & 0xff, trackChunks.length & 0xff,
        (tpq >> 8) & 0xff, tpq & 0xff,
      ];
      const parts = [hdr];
      for (const trk of trackChunks) {
        const len = trk.length;
        parts.push([0x4d, 0x54, 0x72, 0x6b, (len >>> 24) & 0xff, (len >>> 16) & 0xff, (len >>> 8) & 0xff, len & 0xff]);
        parts.push(trk);
      }
      const total = parts.reduce((s, a) => s + a.length, 0);
      const u8 = new Uint8Array(total);
      let off = 0;
      for (const p of parts) { u8.set(p, off); off += p.length; }
      return u8;
    };

    // 1. Running Status preserved across interleaved Meta event (0xff)
    const rsParsed72 = p72.midiParse(mkSmf72(100, [[
      0x00, 0x90, 60, 100,
      0x14, 0xff, 0x05, 0x02, 0x68, 0x69,
      0x00, 64, 96,
      0x28, 60, 0,
      0x00, 64, 0,
      0x00, 0xff, 0x2f, 0x00,
    ]]));
    assert.deepStrictEqual([...rsParsed72.notes.map(n => n.m)], [60, 64], "Pass 72: Running Status must survive interleaved Meta events");
    assert(Math.abs(rsParsed72.notes[1].t - 0.1) < 0.02, "Pass 72: post-meta Running Status note timing intact");

    // 2. 0xf2 / 0xf3 / 0xf6 system-common byte skipping stays aligned
    const sysParsed72 = p72.midiParse(mkSmf72(100, [[
      0x00, 0xf2, 0x01, 0x02,
      0x00, 0xf3, 0x05,
      0x00, 0xf6,
      0x14, 0x90, 67, 110,
      0x28, 0x80, 67, 0,
      0x00, 0xff, 0x2f, 0x00,
    ]]));
    assert.deepStrictEqual([...sysParsed72.notes.map(n => n.m)], [67], "Pass 72: 0xf2/0xf3/0xf6 system-common events must not corrupt alignment");

    // 3. FIFO Note-Off ordering for overlapping same-pitch notes
    const fifoParsed72 = p72.midiParse(mkSmf72(100, [[
      0x00, 0x90, 60, 100,
      20, 0x90, 60, 90,
      20, 0x80, 60, 0,
      60, 0x80, 60, 0,
      0x00, 0xff, 0x2f, 0x00,
    ]]));
    assert.strictEqual(fifoParsed72.notes.length, 2);
    assert(Math.abs(fifoParsed72.notes[0].d - 0.2) < 0.02, `Pass 72: FIFO first note should close at 0.2s, got ${fifoParsed72.notes[0].d}`);
    assert(Math.abs(fifoParsed72.notes[1].d - 0.4) < 0.02, `Pass 72: FIFO second note should close at 0.4s, got ${fifoParsed72.notes[1].d}`);

    // 4. Per-channel CC64 pedal isolation & CC7/CC11 volume/expression scaling
    const chParsed72 = p72.midiParse(mkSmf72(100, [[
      0x00, 0xb1, 64, 127,
      0x00, 0xb0, 7, 64, 0x00, 0xb0, 11, 64,
      0x00, 0xb1, 7, 127, 0x00, 0xb1, 11, 127,
      10, 0x90, 62, 100,
      20, 0x80, 62, 0,
      0, 0x91, 65, 100,
      20, 0x81, 65, 0,
      100, 0xb1, 64, 0,
      0x00, 0xff, 0x2f, 0x00,
    ]]));
    const ch0Note72 = chParsed72.notes.find(n => n.ch === 0 && n.m === 62);
    const ch1Note72 = chParsed72.notes.find(n => n.ch === 1 && n.m === 65);
    assert(ch0Note72 && ch1Note72, "Pass 72: expected both ch0 and ch1 notes");
    assert.strictEqual(ch0Note72.sd, ch0Note72.d, "Pass 72: ch1 CC64 must NOT extend ch0 staccato note");
    assert(ch1Note72.sd > 0.45, `Pass 72: ch1 CC64 must extend ch1 note sd, got ${ch1Note72.sd}`);
    assert(ch0Note72.v < ch1Note72.v * 0.65, `Pass 72: CC7/CC11=64/64 (${ch0Note72.v}) must scale quieter than 127/127 (${ch1Note72.v})`);

    // 5. Format 1 dense CC Track 0 (>250k events) caps Track 0 safely while keeping Track 1 intact
    const denseCc72 = [0x00, 0xb0, 1, 64];
    for (let i = 0; i < 252000; i++) denseCc72.push(0x00, 1, (i & 0x7f));
    denseCc72.push(0x00, 0xff, 0x2f, 0x00);
    const capParsed72 = p72.midiParse(mkSmf72(100, [
      denseCc72,
      [0x00, 0x90, 72, 100, 40, 0x80, 72, 0, 0, 0x90, 76, 100, 40, 0x80, 76, 0, 0x00, 0xff, 0x2f, 0x00],
    ]));
    assert.deepStrictEqual([...capParsed72.notes.map(n => n.m)], [72, 76], "Pass 72: dense CC track 0 must not erase track 1 notes");

    // 6. Polyphonic stress (200 notes + 500 trill notes), PeriodicWave/WaveShaper/panSlots, disconnect on onended, drums toggle, burst & stale caps
    const origAc72 = ctx.AudioContext;
    const origSetInt72 = ctx.setInterval;
    const origClrInt72 = ctx.clearInterval;
    let acTime72 = 1.0;
    let periodicWaves72 = 0;
    let waveShapers72 = 0;
    let disconnectCount72 = 0;
    let createdOscs72 = [];
    let createdBufSrc72 = 0;
    let lastPump72 = null;
    try {
      const mkParam72 = (initVal = 0) => ({
        value: initVal,
        setValueAtTime(v) { this.value = v; },
        linearRampToValueAtTime(v) { this.value = v; },
        exponentialRampToValueAtTime(v) { this.value = v; },
        cancelScheduledValues() {},
        setTargetAtTime(v) { this.value = v; },
      });
      const mkNode72 = (kind) => {
        const nd = {
          _kind: kind,
          gain: mkParam72(1), frequency: mkParam72(440), detune: mkParam72(0), Q: mkParam72(1),
          threshold: mkParam72(-14), knee: mkParam72(10), ratio: mkParam72(4),
          attack: mkParam72(0.01), release: mkParam72(0.1), pan: mkParam72(0),
          type: "", buffer: null, curve: null, oversample: "none", loop: false,
          fftSize: 512, smoothingTimeConstant: 0.5, frequencyBinCount: 256,
          onended: null,
          connect() { return this; },
          disconnect() { disconnectCount72++; },
          start() {},
          stop() {},
          setPeriodicWave() {},
          getByteFrequencyData() {},
          getByteTimeDomainData() {},
        };
        if (kind === "osc") createdOscs72.push(nd);
        return nd;
      };
      ctx.AudioContext = class MockAc72 {
        get currentTime() { return acTime72; }
        get sampleRate() { return 48000; }
        get state() { return "running"; }
        get destination() { return mkNode72("dest"); }
        resume() { return Promise.resolve(); }
        createGain() { return mkNode72("gain"); }
        createOscillator() { return mkNode72("osc"); }
        createBiquadFilter() { return mkNode72("flt"); }
        createDynamicsCompressor() { return mkNode72("comp"); }
        createConvolver() { return mkNode72("conv"); }
        createStereoPanner() { return mkNode72("pan"); }
        createAnalyser() { return mkNode72("an"); }
        createPeriodicWave() { periodicWaves72++; return { _pw: true }; }
        createWaveShaper() { waveShapers72++; return mkNode72("shaper"); }
        createBuffer(_ch, len) { const arr = new Float32Array(len); return { getChannelData: () => arr }; }
        createBufferSource() { createdBufSrc72++; return mkNode72("bufsrc"); }
      };
      ctx.setInterval = (fn, ms) => { lastPump72 = fn; return 7201; };
      ctx.clearInterval = () => {};
      vm.runInContext("ac = null; midiPl.bus = null; noiseBuf = null; midiEnsureBus(); if(!noiseBuf) noiseBuf = ac.createBuffer(1, 4410, 44100);", ctx);

      assert.strictEqual(p72.midiPl.panSlots.length, 9, "Pass 72: expected 9 shared stereo pan slots");
      assert(p72.midiPl.masterGain && p72.midiPl.limiter && p72.midiPl.softClip, "Pass 72: expected masterGain, softClip, and limiter");
      assert(waveShapers72 >= 1, "Pass 72: expected WaveShaper soft-clipper created");

      p72.midiPl.playing = true;
      for (let i = 0; i < 200; i++) p72.midiVoice(21 + (i % 88), 0.85, 1.5, i % 9, false, acTime72);
      for (let i = 0; i < 500; i++) p72.midiVoice(60 + (i % 2), 0.75, 0.25, 0, false, acTime72);
      assert(p72.midiPl.playVoices.length <= p72.MIDI_MAX_VOICES, `Pass 72: playVoices (${p72.midiPl.playVoices.length}) must stay <= ${p72.MIDI_MAX_VOICES}`);
      assert(periodicWaves72 >= 1, "Pass 72: expected cached PeriodicWave creation");

      const sampleOsc72 = createdOscs72[0];
      const discBefore72 = disconnectCount72;
      if (sampleOsc72 && typeof sampleOsc72.onended === "function") sampleOsc72.onended();
      assert(disconnectCount72 > discBefore72, "Pass 72: osc.onended must disconnect voice nodes to prevent WebAudio leaks");

      p72.midiStop();
      p72.midiSetDrums(false);
      const oscBeforeDrumOff72 = createdOscs72.length;
      const bufBeforeDrumOff72 = createdBufSrc72;
      p72.midiVoice(36, 0.9, 0.2, 0, true, acTime72);
      assert.strictEqual(createdOscs72.length, oscBeforeDrumOff72, "Pass 72: drumsEnabled=false must block drum oscs");
      assert.strictEqual(createdBufSrc72, bufBeforeDrumOff72, "Pass 72: drumsEnabled=false must block drum noise");
      p72.midiSetDrums(true);

      // Burst cap (40 simultaneous notes -> MAX_PER_TICK=24 => burstCapped=16) + stale catch-up drop
      const burstNotes72 = [];
      for (let i = 0; i < 40; i++) burstNotes72.push({ m: 30 + i, beat: 0.08 + (i * 0.0002), dur: 0.4, v: 0.8, ch: 0 });
      for (let i = 0; i < 10; i++) burstNotes72.push({ m: 48 + i, beat: 0.5, dur: 0.3, v: 0.8, ch: 0 });
      burstNotes72.push({ m: 72, beat: 2.0, dur: 0.3, v: 0.8, ch: 0 });
      const burstParsed72 = p72.midiParse(p72.midiBuildSmf({ bpm: 120, title: "Burst Stall Test", notes: burstNotes72 }));
      p72.midiStart(burstParsed72, { tempo: 1.0, offset: 0 });
      const stAfterBurst72 = p72.midiEngineStats();
      assert.strictEqual(stAfterBurst72.burstCapped, 16, `Pass 72: expected 40-note burst capped to 24 (16 capped), got ${stAfterBurst72.burstCapped}`);

      acTime72 += 0.65; // Simulate tab stall past beat 0.5 (t=0.25s < staleCut=0.47s)
      assert(typeof lastPump72 === "function", "Pass 72: expected pump interval callback");
      lastPump72();
      const stAfterStall72 = p72.midiEngineStats();
      assert(stAfterStall72.droppedStale >= 10, `Pass 72: expected >=10 stale notes dropped after 0.65s stall, got ${stAfterStall72.droppedStale}`);

      p72.midiReleaseAll();
      assert.strictEqual(p72.midiEngineStats().activeVoices, 0, "Pass 72: midiReleaseAll must clear all active voices");
      p72.midiStop();

      assert.strictEqual(p72.vpLowerBound([{ t: 0 }, { t: 1.5 }, { t: 3.0 }], 1.4), 1);
      assert.strictEqual(p72.vpLowerBound([], 1), 0);
    } finally {
      ctx.AudioContext = origAc72;
      ctx.setInterval = origSetInt72;
      ctx.clearInterval = origClrInt72;
      vm.runInContext("ac = null; midiPl.bus = null; noiseBuf = null;", ctx);
    }

    // Pass 73: Daypardy! Daily Double column/tone integrity, 15-clue per-category depth & disjoint draw, #jp_true_dd 1-click lock
    const p73 = getLex(ctx, [
      "jeopardyNewState", "jeopardyAllPoolCats", "jeopardyDrawCategoryClues",
      "jeopardyIsPhreakCat", "jeopardyStats", "jeopardyOpen", "resetBonusCleanup", "LS"
    ]);
    const st73 = p73.jeopardyStats();
    assert.strictEqual(st73.categories, 90);
    assert.strictEqual(st73.clues, 1350);
    assert.strictEqual(st73.minDepth, 15);
    for (const cat of p73.jeopardyAllPoolCats("all")) {
      assert.strictEqual(cat.clues.length, 15, `Pass 73: category ${cat.name} must have 15 clues, got ${cat.clues.length}`);
      for (const tierVal of [200, 400, 600, 800, 1000]) {
        const cnt = cat.clues.filter(cl => cl.val === tierVal).length;
        assert.strictEqual(cnt, 3, `Pass 73: ${cat.name} $${tierVal} must have 3 clues, got ${cnt}`);
      }
    }

    for (const modeName of ["deep", "mix"]) {
      for (let trial = 0; trial < 15; trial++) {
        const b = p73.jeopardyNewState(["P1", "P2"], modeName, { fresh: true, persistSeen: false });
        const dds = b.board.flat().filter(t => t.dd);
        assert.strictEqual(dds.length, 2, `Pass 73: ${modeName} board must have 2 DDs`);
        assert.notStrictEqual(dds[0].col, dds[1].col, `Pass 73: DD columns must be distinct on ${modeName}`);
        for (const t of dds) {
          assert(t.row >= 1 && t.row <= 4, "Pass 73: DD rows must be 1..4 ($400..$1000)");
          assert.strictEqual(t.cat, b.cats[t.col].name, "Pass 73: DD tile cat must match column cat");
          if (p73.jeopardyIsPhreakCat(t.cat)) {
            assert(t.ddTone && t.ddTone.audio, "Pass 73: Phreaking DD must attach Decode-the-Tone audio");
          } else {
            assert.strictEqual(t.ddTone, null, `Pass 73: Non-phreaking category ${t.cat} must NEVER get ddTone`);
          }
        }
      }
    }

    for (const targetName of ["Low-Level & Memory", "Hip-Hop & Sampling"]) {
      const catObj = p73.jeopardyAllPoolCats("all").find(c => c.name === targetName);
      assert(catObj, `Pass 73: missing category ${targetName}`);
      const seenBuf = [];
      const seenSet = new Set();
      const roundClues = [];
      for (let r = 0; r < 3; r++) {
        const draw = p73.jeopardyDrawCategoryClues(catObj, { _seenBuf: seenBuf, _seenSet: seenSet, persistSeen: false });
        assert.strictEqual(draw.length, 5);
        roundClues.push(...draw.map(x => x.clue));
      }
      assert.strictEqual(new Set(roundClues).size, 15, `Pass 73: 3 consecutive draws of ${targetName} must yield all 15 distinct clues`);
      const wrapDraw = p73.jeopardyDrawCategoryClues(catObj, { _seenBuf: seenBuf, _seenSet: seenSet, persistSeen: false });
      assert.strictEqual(wrapDraw.length, 5, "Pass 73: wraparound 4th draw must cleanly reset seen tier pool");
    }

    // Verify #jp_true_dd 1-click True Day Double button in DOM harness
    const origQS73 = ctx.document.querySelector;
    const origQSA73 = ctx.document.querySelectorAll;
    const origCE73 = ctx.document.createElement;
    const origDollar73 = ctx.$;
    const origBodyCls73 = ctx.document.body.classList;
    const els73 = new Map();
    const mkEl73 = (tag = "div") => {
      const cls = new Set();
      const children = [];
      let _id = "", _txt = "", _val = "";
      const collectTxt = node => (node._ownTxt || "") + (Array.isArray(node.children) ? node.children.map(collectTxt).join(" ") : "");
      const el = {
        tagName: String(tag).toUpperCase(),
        style: { width: "", setProperty() {}, removeProperty() {}, getPropertyValue: () => "" },
        dataset: {}, hidden: false, disabled: false, children, parentElement: null, className: "",
        get value() {
          if (_val) return _val;
          const opt = children.find(c => c && c.tagName === "OPTION");
          return opt ? opt.value : "";
        },
        set value(v) { _val = String(v ?? ""); },
        get textContent() { return children.length ? collectTxt(el) : _txt; },
        set textContent(v) { _txt = String(v ?? ""); el._ownTxt = _txt; children.length = 0; },
        classList: {
          add: c => cls.add(c), remove: c => cls.delete(c), contains: c => cls.has(c),
          toggle: (c, f) => (f === undefined ? (cls.has(c) ? cls.delete(c) : cls.add(c)) : f ? cls.add(c) : cls.delete(c)),
        },
        get id() { return _id; },
        set id(v) { _id = String(v || ""); if (_id) els73.set("#" + _id, el); },
        set innerHTML(s) {
          children.length = 0;
          if (_id === "setupBody") {
            for (const k of [...els73.keys()]) if (/^#(jp_|pg_|tw_|cl$)/.test(k)) els73.delete(k);
            for (const m of String(s || "").matchAll(/\bid="([^"]+)"/g)) {
              if (!els73.has("#" + m[1])) {
                const sub = mkEl73("div"); sub.id = m[1];
                if (/^(?:pg_box|jp_stage|jp_dd_box|jp_fin_wager_row|jp_tw_tally|jp_tw_badge|jp_egg_fx|jp_replay|jp_donor_modal|jp_cat_poll|jp_pick_poll)$/.test(m[1])) sub.hidden = true;
                el.append(sub);
              }
            }
          }
        },
        append: (...nodes) => {
          for (const n of nodes) if (n && typeof n === "object") {
            n.parentElement = el; children.push(n);
            const reg = nd => { if (nd?.id) els73.set("#" + nd.id, nd); if (Array.isArray(nd?.children)) nd.children.forEach(reg); };
            reg(n);
          }
        },
        prepend: (...nodes) => el.append(...nodes),
        appendChild: n => { el.append(n); return n; },
        replaceChildren: (...nodes) => { children.length = 0; el.append(...nodes); },
        remove: () => {},
        click: () => { if (typeof el.onclick === "function") el.onclick(); },
        focus() {}, setAttribute() {}, getAttribute: () => null,
        querySelector: s => els73.get(s) || null,
        querySelectorAll: s => (s === "#jp_grid .jp_cat" ? (els73.get("#jp_grid")?.children || []).filter(c => c.className === "jp_cat") : []),
      };
      el._ownTxt = "";
      return el;
    };
    const sEl73 = mkEl73("div"); sEl73.id = "setup";
    els73.set("#setup .h", mkEl73("div"));
    const sbEl73 = mkEl73("div"); sbEl73.id = "setupBody";
    ctx.document.body.classList = { add() {}, remove() {}, contains: () => false, toggle() {} };
    ctx.document.querySelector = s => els73.get(s) || null;
    ctx.document.querySelectorAll = s => sEl73.querySelectorAll(s);
    ctx.document.createElement = tag => mkEl73(tag);
    ctx.$ = s => ctx.document.querySelector(s);
    try {
      p73.jeopardyOpen("general", { fresh: true, persistSeen: false });
      const gridCh73 = els73.get("#jp_grid").children;
      let hitDd73 = false;
      for (let i = 6; i < gridCh73.length; i++) {
        gridCh73[i].click();
        if (!els73.get("#jp_dd_box").hidden) {
          hitDd73 = true;
          break;
        }
        els73.get("#jp_skip").click();
      }
      assert(hitDd73, "Pass 73: expected at least one DD tile in general board");
      assert(els73.get("#jp_true_dd").textContent.includes("$1000"), "Pass 73: #jp_true_dd must advertise $1000 floor wager");
      els73.get("#jp_true_dd").click();
      assert.strictEqual(els73.get("#jp_dd_box").hidden, true, "Pass 73: clicking #jp_true_dd must immediately lock wager and reveal clue");
      assert.strictEqual(els73.get("#jp_wager").value, "1000");
      assert(els73.get("#jp_msg").textContent.includes("TRUE DAY DOUBLE!"), "Pass 73: #jp_msg must celebrate True Day Double");
      assert(els73.get("#jp_clue_txt").textContent.length > 10, "Pass 73: actual clue text must appear after True DD");
      els73.get("#cl").click();
    } finally {
      p73.resetBonusCleanup(null);
      if (p73.LS?.del) p73.LS.del("ra_jp_seen_clues");
      ctx.document.body.classList = origBodyCls73;
      ctx.document.querySelector = origQS73;
      ctx.document.querySelectorAll = origQSA73;
      ctx.document.createElement = origCE73;
      ctx.$ = origDollar73;
    }

    // Pass 74: Menu consolidation + Quiet Menus toggle, Daypardy untouched column swap, Enter/T DD keyboard shortcuts
    const p74 = getLex(ctx, [
      "openMenu", "showMenu", "openSettings", "eggFound", "LS",
      "jeopardyOpen", "resetBonusCleanup", "quickLaunchRows"
    ]);
    assert(p74.quickLaunchRows().some(r => String(r.right || "").includes("1,350")), "Pass 74: Quick-Launch Daypardy badge must show 1,350 Qs");

    const origSM74 = ctx.showMenu;
    const origQS74 = ctx.document.querySelector;
    const origQSA74 = ctx.document.querySelectorAll;
    const origCE74 = ctx.document.createElement;
    const origDollar74 = ctx.$;
    const origBodyCls74 = ctx.document.body.classList;
    const els74 = new Map();
    const docListeners74 = [];
    const origDocAdd74 = ctx.document.addEventListener;
    const origDocRem74 = ctx.document.removeEventListener;
    let menuItems74 = [];
    const mkEl74 = (tag = "div") => {
      const cls = new Set();
      const children = [];
      let _id = "", _txt = "", _val = "";
      const collectTxt = node => (node._ownTxt || "") + (Array.isArray(node.children) ? node.children.map(collectTxt).join(" ") : "");
      const el = {
        tagName: String(tag).toUpperCase(),
        style: { width: "", setProperty() {}, removeProperty() {}, getPropertyValue: () => "" },
        dataset: {}, hidden: false, disabled: false, children, parentElement: null, className: "",
        get value() {
          if (_val) return _val;
          const opt = children.find(c => c && c.tagName === "OPTION");
          return opt ? opt.value : "";
        },
        set value(v) { _val = String(v ?? ""); },
        get textContent() { return children.length ? collectTxt(el) : _txt; },
        set textContent(v) { _txt = String(v ?? ""); el._ownTxt = _txt; children.length = 0; },
        classList: {
          add: c => cls.add(c), remove: c => cls.delete(c), contains: c => cls.has(c),
          toggle: (c, f) => (f === undefined ? (cls.has(c) ? cls.delete(c) : cls.add(c)) : f ? cls.add(c) : cls.delete(c)),
        },
        get id() { return _id; },
        set id(v) { _id = String(v || ""); if (_id) els74.set("#" + _id, el); },
        set innerHTML(s) {
          children.length = 0;
          if (_id === "setupBody") {
            for (const k of [...els74.keys()]) if (/^#(jp_|pg_|tw_|cl$)/.test(k)) els74.delete(k);
            for (const m of String(s || "").matchAll(/\bid="([^"]+)"/g)) {
              if (!els74.has("#" + m[1])) {
                const sub = mkEl74("div"); sub.id = m[1];
                if (/^(?:pg_box|jp_stage|jp_dd_box|jp_fin_wager_row|jp_tw_tally|jp_tw_badge|jp_egg_fx|jp_replay|jp_donor_modal|jp_cat_poll|jp_pick_poll)$/.test(m[1])) sub.hidden = true;
                el.append(sub);
              }
            }
          }
        },
        append: (...nodes) => {
          for (const n of nodes) if (n && typeof n === "object") {
            n.parentElement = el; children.push(n);
            const reg = nd => { if (nd?.id) els74.set("#" + nd.id, nd); if (Array.isArray(nd?.children)) nd.children.forEach(reg); };
            reg(n);
          }
        },
        prepend: (...nodes) => el.append(...nodes),
        appendChild: n => { el.append(n); return n; },
        replaceChildren: (...nodes) => { children.length = 0; el.append(...nodes); },
        remove: () => {},
        click: () => { if (typeof el.onclick === "function") el.onclick(); },
        focus() { el._focused = true; },
        select() { el._selected = true; },
        setAttribute() {}, getAttribute: () => null,
        querySelector: s => els74.get(s) || null,
        querySelectorAll: s => (s === "#jp_grid .jp_cat" ? (els74.get("#jp_grid")?.children || []).filter(c => c.className === "jp_cat") : []),
      };
      el._ownTxt = "";
      return el;
    };
    const sEl74 = mkEl74("div"); sEl74.id = "setup";
    els74.set("#setup .h", mkEl74("div"));
    const sbEl74 = mkEl74("div"); sbEl74.id = "setupBody";
    ctx.document.body.classList = { add() {}, remove() {}, contains: () => false, toggle() {} };
    ctx.document.querySelector = s => els74.get(s) || null;
    ctx.document.querySelectorAll = s => sEl74.querySelectorAll(s);
    ctx.document.createElement = tag => mkEl74(tag);
    ctx.$ = s => ctx.document.querySelector(s);
    ctx.showMenu = (_ev, items) => { menuItems74 = items; };
    ctx.document.addEventListener = (ev, fn, cap) => { if (ev === "keydown") docListeners74.push(fn); return origDocAdd74.call(ctx.document, ev, fn, cap); };
    ctx.document.removeEventListener = (ev, fn, cap) => {
      const idx = docListeners74.indexOf(fn);
      if (idx >= 0) docListeners74.splice(idx, 1);
      return origDocRem74.call(ctx.document, ev, fn, cap);
    };

    try {
      p74.eggFound("SRCH:jeopardy");
      p74.eggFound("SRCH:virtualpiano");
      p74.openMenu({ clientX: 10, clientY: 10, preventDefault() {} });
      const subs74 = menuItems74.filter(it => it && it.sub).map(it => it.sub);
      assert(subs74.includes("Games & Party") && subs74.includes("Piano & Studios") && subs74.includes("Effects & Timer") && subs74.includes("Retro Vault"), "Pass 74: expected consolidated menu pillars: " + JSON.stringify(subs74));
      assert(!subs74.includes("Hidden Boxes & Toys"), "Pass 74: Hidden Boxes & Toys submenu must not duplicate items");
      const rv = menuItems74.find(it => it && it.sub === "Retro Vault");
      assert(!rv.items.some(it => String(it.label || "").includes("Daypardy!") || String(it.label || "").includes("VirtualPiano")), "Pass 74: Retro Vault must not duplicate Games & Party or Piano");

      // Toggle Quiet Menus in openSettings('gen') -> hides Retro Vault, then restore OFF
      const findQuietBtn = root => {
        for (const ch of root.children || []) {
          if (ch.className === "srow" && String(ch.textContent || "").includes("Quiet Menus")) {
            return (ch.children || []).find(n => n.tagName === "BUTTON") || null;
          }
          const subHit = findQuietBtn(ch);
          if (subHit) return subHit;
        }
        return null;
      };
      p74.openSettings("gen");
      const qBtn = findQuietBtn(els74.get("#setupBody"));
      assert(qBtn && qBtn.textContent === "OFF", "Pass 74: Quiet Menus setting should start OFF");
      qBtn.click();
      assert.strictEqual(p74.LS.get("ra_quiet_ui"), 1);
      p74.openMenu({ clientX: 10, clientY: 10, preventDefault() {} });
      assert(!menuItems74.some(it => it && it.sub === "Retro Vault"), "Pass 74: Quiet Menus ON must hide Retro Vault");
      // Turn Quiet Menus back OFF
      p74.openSettings("gen");
      findQuietBtn(els74.get("#setupBody")).click();
      assert.strictEqual(p74.LS.get("ra_quiet_ui"), 0);
      els74.get("#cl").click();

      // Daypardy untouched category click swap + used lock + Enter wager + T shortcut
      p74.jeopardyOpen("general", { fresh: true, persistSeen: false });
      const col0Hdr = els74.get("#jp_grid").children[0];
      const beforeCat74 = col0Hdr.textContent;
      assert.strictEqual(col0Hdr.dataset.swap, "1", "Pass 74: untouched category header must expose data-swap=1");
      col0Hdr.click();
      const swappedHdr74 = els74.get("#jp_grid").children[0];
      assert.notStrictEqual(swappedHdr74.textContent, beforeCat74, "Pass 74: clicking untouched header must swap column to a fresh category");

      // Play a tile in Col 0, verify data-swap removed for touched column & test Enter on #jp_wager + T on DD
      const grid74 = els74.get("#jp_grid").children;
      let checkedLock74 = false;
      for (let r = 1; r <= 5; r++) {
        els74.get("#jp_grid").children[r * 6].click(); // Col 0 rows 0..4
        if (!els74.get("#jp_dd_box").hidden) {
          assert.strictEqual(els74.get("#jp_wager")._focused, true, "Pass 74: #jp_wager must auto-focus on DD open");
          els74.get("#jp_wager").value = "750";
          els74.get("#jp_wager").onkeydown({ key: "Enter", preventDefault() {} });
          assert.strictEqual(els74.get("#jp_dd_box").hidden, true, "Pass 74: Enter in #jp_wager must lock DD wager");
          els74.get("#jp_skip").click();
          checkedLock74 = true;
          break;
        }
        els74.get("#jp_skip").click();
        if (!checkedLock74) assert.strictEqual(els74.get("#jp_grid").children[0].dataset.swap, undefined, "Pass 74: touched column header must disable 1-click swap");
      }
      // If Col 0 had no DD, test Enter / T shortcut on whichever column has DD (children 6..35 are all 30 tiles)
      if (!checkedLock74) {
        for (let i = 6; i < els74.get("#jp_grid").children.length; i++) {
          const tileEl = els74.get("#jp_grid").children[i];
          if (tileEl.disabled) continue;
          tileEl.click();
          if (!els74.get("#jp_dd_box").hidden) {
            const fnKey = docListeners74[docListeners74.length - 1];
            fnKey({ key: "t", target: {}, ctrlKey: false, metaKey: false, altKey: false, preventDefault() {}, stopPropagation() {} });
            assert.strictEqual(els74.get("#jp_dd_box").hidden, true, "Pass 74: T key during DD must trigger True Day Double");
            assert(els74.get("#jp_msg").textContent.includes("TRUE DAY DOUBLE!"));
            checkedLock74 = true;
            break;
          }
          els74.get("#jp_skip").click();
        }
      }
      assert(checkedLock74, "Pass 74: expected to verify DD keyboard flow");
      els74.get("#cl").click();
    } finally {
      p74.resetBonusCleanup(null);
      if (p74.LS?.del) { p74.LS.del("ra_jp_seen_clues"); p74.LS.del("ra_quiet_ui"); }
      ctx.showMenu = origSM74;
      ctx.document.addEventListener = origDocAdd74;
      ctx.document.removeEventListener = origDocRem74;
      ctx.document.body.classList = origBodyCls74;
      ctx.document.querySelector = origQS74;
      ctx.document.querySelectorAll = origQSA74;
      ctx.document.createElement = origCE74;
      ctx.$ = origDollar74;
    }
  }

  // Pass 75: M.U.G.E.N. Fighters Everywhere (standalone drawCharOn/stepChars, reaction bus, Twitch fighter rules)
  {
    const p75 = getLex(ctx, [
      "mgb", "MUGEN_DEFAULT_CAST", "mugenDemoChar", "mugenSetBuddies", "mugenReact",
      "mugenDrawStandaloneChar", "twitchNormalizeFighterParam", "twitchParseFighterAction",
      "twitchNormalizeRule", "LS",
    ]);
    assert.strictEqual(p75.twitchNormalizeFighterParam("clash"), "clash");
    assert.strictEqual(p75.twitchNormalizeFighterParam("  P2:WIN  "), "p2:win");
    assert.strictEqual(p75.twitchNormalizeFighterParam("<script>alert(1)</script>"), "clash");
    const parsedF75 = p75.twitchParseFighterAction("p1:attack");
    assert.deepStrictEqual({ ...parsedF75 }, { param: "p1:attack", kind: "attack", slot: 0, label: "P1 ATTACK" });
    const ruleF75 = p75.twitchNormalizeRule({ trigger: "chat_cmd", cmd: "!fight", action: "fighter", param: "p2:win" });
    assert.strictEqual(ruleF75.action, "fighter");
    assert.strictEqual(ruleF75.param, "p2:win");
    const badRuleF75 = p75.twitchNormalizeRule({ trigger: "chat_cmd", cmd: "!bad", action: "fighter", param: "javascript:bad()" });
    assert.strictEqual(badRuleF75.param, "clash");

    const mugenCode75 = fs.readFileSync(path.join(ROOT, "vendor", "stepgen-mugen.js"), "utf8");
    const drawCalls75 = [];
    const makeCanvas75 = () => {
      const cv = {
        width: 400, height: 180,
        classList: { toggle: () => {} },
        setAttribute: () => {},
        getContext: () => ({
          canvas: cv, imageSmoothingEnabled: false, globalCompositeOperation: "source-over", globalAlpha: 1,
          fillStyle: "#000", strokeStyle: "#fff", lineWidth: 1, font: "", textAlign: "left", textBaseline: "alphabetic",
          save: () => {}, restore: () => {}, scale: () => {}, translate: () => {}, setTransform: () => {},
          clearRect: () => {}, fillRect: () => {}, strokeRect: () => {}, fillText: () => {},
          beginPath: () => {}, ellipse: () => {}, fill: () => {}, stroke: () => {},
          measureText: s => ({ width: String(s || "").length * 7 }),
          roundRect: () => {},
          putImageData: () => {},
          drawImage: (...args) => drawCalls75.push(args),
        }),
      };
      return cv;
    };
    let now75 = 5000;
    const mWin75 = {
      Math, Number, String, Boolean, Array, Object, Set, Map, WeakMap, RegExp, Date, JSON, URL, Error, Promise,
      Uint8Array, Int32Array, Float32Array, Float64Array, Uint8ClampedArray, DataView, TextDecoder, TextEncoder, Blob,
      Response: typeof Response !== "undefined" ? Response : undefined,
      isFinite, parseFloat, parseInt, decodeURIComponent, encodeURIComponent, setTimeout, clearTimeout,
      innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1,
      performance: { now: () => now75 },
      ImageData: class { constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); } },
      matchMedia: () => ({ matches: false }),
      document: {
        body: { classList: { contains: () => false, toggle: () => {}, add: () => {}, remove: () => {} } },
        documentElement: { classList: { toggle: () => {}, contains: () => false } },
        head: { appendChild: () => {} },
        getElementById: () => null,
        createElement: tag => tag === "canvas" ? makeCanvas75() : { textContent: "", style: {} },
      },
    };
    mWin75.window = mWin75; mWin75.self = mWin75;
    vm.createContext(mWin75);
    vm.runInContext(mugenCode75, mWin75, { filename: "stepgen-mugen.js" });
    const dm75 = mWin75.DayMugen;
    const d0 = p75.mugenDemoChar("synth_striker"), d1 = p75.mugenDemoChar("beat_breaker");
    await dm75.loadChar(0, { id: "demo:synth_striker", name: d0.name, def: d0.defName, files: [{ rel: d0.defName, blob: new Blob([d0.defText]) }, { rel: d0.airName, blob: new Blob([d0.airText]) }, { rel: d0.sffName, blob: new Blob([d0.sffBytes]) }], config: { flip: false } });
    await dm75.loadChar(1, { id: "demo:beat_breaker", name: d1.name, def: d1.defName, files: [{ rel: d1.defName, blob: new Blob([d1.defText]) }, { rel: d1.airName, blob: new Blob([d1.airText]) }, { rel: d1.sffName, blob: new Blob([d1.sffBytes]) }], config: { flip: true } });
    assert.strictEqual(dm75.MG.stage, null, "Pass 75: standalone mode requires no loaded MUGEN stage");
    assert.strictEqual(dm75.stepChars(now75 += 34, { bass: 0.25, playing: true, bpm: 120 }), true);
    const outCv75 = makeCanvas75();
    const g75 = outCv75.getContext("2d");
    const rP1 = dm75.drawCharOn(0, g75, 56, 160, 84, { flip: false, now: now75 });
    const rP2 = dm75.drawCharOn(1, g75, 344, 160, 84, { flip: true, now: now75 });
    assert(rP1 && rP1.ok && rP1.w > 0 && rP1.h > 0, "Pass 75: standalone drawCharOn P1 renders cleanly");
    assert(rP2 && rP2.ok && rP2.w > 0 && rP2.h > 0, "Pass 75: standalone drawCharOn P2 renders cleanly");
    assert.strictEqual(drawCalls75.length, 2, "Pass 75: expected 2 standalone sprite blits");

    const origMgbLib75 = p75.mgb.lib;
    try {
      p75.mgb.lib = dm75;
      p75.mugenSetBuddies(true, { quiet: true });
      assert.strictEqual(p75.LS.get("ra_mgbuddies"), true);
      const resClash = p75.mugenReact("clash", { label: "FIGHT!", force: true });
      assert.strictEqual(resClash.ok, true);
      assert.deepStrictEqual([...resClash.slots], [0, 1]);
      assert.strictEqual(p75.mgb.fx[0].label, "FIGHT!");
      assert.strictEqual(p75.mgb.fx[1].label, "FIGHT!");
      const throttled = p75.mugenReact("win", { slot: 0, minGapMs: 5000 });
      assert.strictEqual(throttled.ok, false, "Pass 75: rapid non-forced reaction should honor minGapMs");
      const resPal = p75.mugenReact("pal", { slot: 1, force: true });
      assert.strictEqual(resPal.ok, true);
      assert.strictEqual(p75.mgb.cast[1].pal, 1, "Pass 75: pal action must cycle slot 1 palette");
      assert.strictEqual(p75.mgb.fx[1].label, "PAL SWAP!");
      const stDraw75 = p75.mugenDrawStandaloneChar(0, g75, 56, 160, 84, { callout: true });
      assert(stDraw75 && stDraw75.ok, "Pass 75: mugenDrawStandaloneChar draws sprite + callout cleanly");
    } finally {
      p75.mugenSetBuddies(false, { quiet: true });
      p75.mgb.lib = origMgbLib75;
      p75.mgb.fx = [null, null];
      p75.mgb.reactAt = [-1e9, -1e9];
      p75.mgb.cast = p75.MUGEN_DEFAULT_CAST.map(s => ({ ...s }));
      if (p75.LS?.del) { p75.LS.del("ra_mgbuddies"); p75.LS.del("ra_mgcast"); }
    }
  }

  // Pass 76: Scrapbook Personalization, Living Motion, Direct Clicks, Arrange Mode & TV Album Art
  {
    const p76 = makeBrowserContext();
    const loader76 = readJs("boot-loader.js");
    const mods76 = ["sing-pitch.js", ...[...loader76.matchAll(/"\/src\/js\/([^"]+)"/g)].map(m => m[1])];
    for (const m of mods76) vm.runInContext(readJs(m), p76, { filename: m });

    // 1. Fresh boot LS hygiene for all new ra_ph* and ra_tv_* keys (zero eager writes)
    const freshKeys76 = [
      "ra_phsurface", "ra_phframe", "ra_phlabels", "ra_phmotion", "ra_phaccent", "ra_phtitle", "ra_phtitlepos",
      "ra_tv_art_size", "ra_tv_art_style", "ra_tv_album", "ra_tv_next", "ra_tv_glow",
      "ra_phlayout", "ra_phfx", "ra_phtrans", "ra_phevery", "ra_phpulse", "ra_phkb", "ra_phbright", "ra_phshuf", "ra_phbook", "ra_phn",
      "ra_tv_layout", "ra_tv_lyr",
    ];
    for (const k of freshKeys76) assert.strictEqual(p76.localStorage.getItem(k), null, "Pass 76 fresh boot must not write " + k);
    const boot76 = getLex(p76, ["ph", "tvArtSize", "tvArtStyle", "tvShowAlbum", "tvShowNext", "tvArtGlow"]);
    assert.strictEqual(boot76.ph.surface, "classic");
    assert.strictEqual(boot76.ph.frame, "classic");
    assert.strictEqual(boot76.ph.labels, "smart");
    assert.strictEqual(boot76.ph.motion, "kb");
    assert.strictEqual(boot76.ph.accent, "classic");
    assert.strictEqual(boot76.ph.title, "");
    assert.strictEqual(boot76.ph.titlePos, "off");
    assert.deepStrictEqual([...boot76.ph.notes], []);
    assert.strictEqual(boot76.ph.arrange, false);
    assert.strictEqual(boot76.tvArtSize, "md");
    assert.strictEqual(boot76.tvArtStyle, "vinyl");
    assert.strictEqual(boot76.tvShowAlbum, true);
    assert.strictEqual(boot76.tvShowNext, true);
    assert.strictEqual(boot76.tvArtGlow, true);

    // 2. photoLooksLikeFilename
    for (const fn of ["IMG_4821", "PXL_20250714_183211", "DSC09412", "Screenshot_2026-01-01", "550e8400-e29b-41d4-a716-446655440000", ""]) {
      assert.strictEqual(p76.photoLooksLikeFilename(fn), true, "Expected filename-like: " + fn);
    }
    for (const human of ["Beach Day", "Maya Birthday"]) {
      assert.strictEqual(p76.photoLooksLikeFilename(human), false, "Expected human-friendly name preserved: " + human);
    }

    // 3. Rich DOM + kvDb + URL + event mocks
    const makeDom76 = () => {
      const store = new Map();
      let seq = 0;
      const matchSimple = (el, sel) => {
        if (!el || !sel) return false;
        for (const part of sel.split(",").map(s => s.trim()).filter(Boolean)) {
          if (part.startsWith("#")) {
            if ("#" + el.id === part) return true;
          } else if (part.startsWith(".")) {
            if (el.classList?.contains(part.slice(1))) return true;
          } else if (el.tagName && el.tagName.toLowerCase() === part.toLowerCase()) {
            return true;
          }
        }
        return false;
      };
      const walkAll = (root, pred, out = []) => {
        if (!root || !Array.isArray(root.children)) return out;
        for (const ch of root.children) {
          if (pred(ch)) out.push(ch);
          walkAll(ch, pred, out);
        }
        return out;
      };
      const mkNode = (tag, initId = "") => {
        let _id = initId;
        let _cls = "";
        const cset = new Set();
        const listeners = new Map();
        const syncCls = () => { _cls = [...cset].join(" "); };
        const n = {
          tagName: String(tag || "div").toUpperCase(),
          get id() { return _id; },
          set id(v) { _id = String(v || ""); if (_id) store.set("#" + _id, n); },
          get className() { return _cls; },
          set className(v) {
            _cls = String(v || "");
            cset.clear();
            for (const tok of _cls.split(/\s+/).filter(Boolean)) cset.add(tok);
          },
          _text: "",
          _html: "",
          _src: "",
          complete: true,
          naturalWidth: 64,
          naturalHeight: 64,
          hidden: false,
          disabled: false,
          inert: false,
          value: "",
          type: "",
          placeholder: "",
          maxLength: 0,
          title: "",
          alt: "",
          draggable: false,
          scrollTop: 0,
          offsetWidth: 280,
          offsetHeight: 320,
          dataset: {},
          style: {
            _props: new Map(),
            display: "", left: "", top: "", right: "", bottom: "", width: "", zIndex: "", objectPosition: "", transform: "",
            setProperty(k, v) { this._props.set(k, String(v)); },
            getPropertyValue(k) { return this._props.get(k) || ""; },
            removeProperty(k) { this._props.delete(k); },
          },
          children: [],
          parentElement: null,
          classList: {
            add: (...a) => { a.forEach(c => { if (c) cset.add(c); }); syncCls(); },
            remove: (...a) => { a.forEach(c => cset.delete(c)); syncCls(); },
            toggle: (c, f) => { const next = f === undefined ? !cset.has(c) : !!f; if (next) cset.add(c); else cset.delete(c); syncCls(); return next; },
            contains: c => cset.has(c),
          },
          _attrs: new Map(),
          setAttribute(k, v) { this._attrs.set(k, String(v)); },
          getAttribute(k) {
            if (k === "src") return this._src || null;
            return this._attrs.has(k) ? this._attrs.get(k) : null;
          },
          removeAttribute(k) { if (k === "src") this._src = ""; this._attrs.delete(k); },
          append(...kids) {
            for (const k of kids) {
              if (!k || typeof k === "string" || k.nodeType === 3) {
                if (k && k.nodeType === 3) n._text += String(k.textContent || "");
                continue;
              }
              if (k.parentElement && k.parentElement !== this && Array.isArray(k.parentElement.children)) {
                const i = k.parentElement.children.indexOf(k);
                if (i >= 0) k.parentElement.children.splice(i, 1);
              }
              if (!this.children.includes(k)) this.children.push(k);
              k.parentElement = this;
              if (k.id) store.set("#" + k.id, k);
            }
          },
          appendChild(k) { this.append(k); return k; },
          prepend(...kids) {
            const valid = kids.filter(k => k && typeof k !== "string" && k.nodeType !== 3);
            for (const k of valid) {
              if (k.parentElement && Array.isArray(k.parentElement.children)) {
                const i = k.parentElement.children.indexOf(k);
                if (i >= 0) k.parentElement.children.splice(i, 1);
              }
              k.parentElement = this;
              if (k.id) store.set("#" + k.id, k);
            }
            this.children.unshift(...valid);
          },
          remove() {
            if (this.parentElement && Array.isArray(this.parentElement.children)) {
              const i = this.parentElement.children.indexOf(this);
              if (i >= 0) this.parentElement.children.splice(i, 1);
            }
            this.parentElement = null;
          },
          contains(target) {
            let cur = target;
            while (cur) {
              if (cur === this) return true;
              cur = cur.parentElement;
            }
            return false;
          },
          closest(sel) {
            let cur = this;
            while (cur) {
              if (matchSimple(cur, sel)) return cur;
              cur = cur.parentElement;
            }
            return null;
          },
          focus: () => {},
          select: () => {},
          scrollIntoView: () => {},
          setPointerCapture: () => {},
          addEventListener(ev, fn) {
            if (!listeners.has(ev)) listeners.set(ev, []);
            listeners.get(ev).push(fn);
          },
          removeEventListener(ev, fn) {
            const arr = listeners.get(ev);
            if (!arr) return;
            const i = arr.indexOf(fn);
            if (i >= 0) arr.splice(i, 1);
          },
          dispatchEvent(evObj) {
            const ev = evObj || { type: "click" };
            const t = ev.type;
            if (t === "click" && typeof this.onclick === "function") this.onclick(ev);
            if (t === "dblclick" && typeof this.ondblclick === "function") this.ondblclick(ev);
            if (t === "contextmenu" && typeof this.oncontextmenu === "function") this.oncontextmenu(ev);
            for (const fn of (listeners.get(t) || [])) fn(ev);
            return true;
          },
          click() { this.dispatchEvent({ type: "click", stopPropagation() {} }); },
          getBoundingClientRect() {
            if (this.id === "idbar") return { left: 100, top: 200, width: 200, height: 8, right: 300, bottom: 208 };
            return { width: 1000, height: 600, top: 0, left: 0, bottom: 600, right: 1000 };
          },
          querySelector(sel) {
            if (store.has(sel)) return store.get(sel);
            return walkAll(this, c => matchSimple(c, sel))[0] || null;
          },
          querySelectorAll(sel) {
            if (sel === "#phbg img.on") return [store.get("#ph0"), store.get("#ph1")].filter(x => x && x.classList.contains("on"));
            return walkAll(this, c => matchSimple(c, sel));
          },
          get src() { return this._src; },
          set src(v) { this._src = String(v || ""); },
          get textContent() { return this._text; },
          set textContent(v) {
            this._text = String(v ?? "");
            if (v === "") this.children = [];
          },
          get innerHTML() { return this._html; },
          set innerHTML(v) {
            this._html = String(v ?? "");
            if (v === "") {
              this.children = [];
            } else {
              for (const m of this._html.matchAll(/id="([^"]+)"/g)) {
                const nid = m[1];
                if (!store.has("#" + nid)) {
                  const stub = mkNode("div", nid);
                  this.append(stub);
                }
              }
            }
          },
        };
        if (initId) store.set("#" + initId, n);
        return n;
      };
      const DYNAMIC_IDS = new Set(["#phstage", "#ph_amb", "#ph_notes_layer", "#ph_board_title", "#ph_single_cap", "#phfx_ov", "#bg_toast", "#fs_hud", "#fs_hud.on .fsh_top", "#ph_arr_bar"]);
      const wall = mkNode("div", "wall");
      const phbg = mkNode("div", "phbg");
      phbg.append(mkNode("img", "ph0"), mkNode("img", "ph1"));
      const mdc = mkNode("canvas", "mdc");
      const mdo = mkNode("canvas", "mdo");
      wall.append(phbg, mdc, mdo);
      const vizhole = mkNode("div", "vizhole");
      const setup = mkNode("div", "setup");
      const setupH = mkNode("div", "setupH");
      const setupBody = mkNode("div", "setupBody");
      setup.append(setupH, setupBody);
      store.set("#setup .h", setupH);
      const menu = mkNode("div", "menu");
      const kara = mkNode("div", "kara");
      kara.append(mkNode("div"), mkNode("div"));
      const lyrlist = mkNode("div", "lyrlist");
      const idleEl = mkNode("div", "idle");
      idleEl.dataset.layout = "cinema";
      const idstage = mkNode("div", "idstage");
      const idclkwrap = mkNode("div", "idclkwrap");
      idclkwrap.append(mkNode("div", "idclock"), mkNode("div", "iddate"));
      const idlyr = mkNode("div", "idlyr");
      idlyr.hidden = true;
      idlyr.append(mkNode("div", "idl_prev"), mkNode("div", "idl_cur"), mkNode("div", "idl_next"));
      const idcard = mkNode("div", "idcard");
      const idartwrap = mkNode("div", "idartwrap");
      idartwrap.append(mkNode("div", "idvinyl"), mkNode("img", "idart"));
      const idbar = mkNode("div", "idbar");
      const idbarFill = mkNode("i");
      idbar.append(idbarFill);
      store.set("#idbar i", idbarFill);
      idcard.append(idartwrap, mkNode("div", "idsrc"), mkNode("div", "idalbum"), mkNode("div", "idttl"), mkNode("div", "idsub"), idbar, mkNode("div", "idelap"), mkNode("div", "idrem"), mkNode("canvas", "idspec"), mkNode("div", "idnext"));
      const tvhud = mkNode("div", "tvhud");
      for (const bid of ["tv_prev", "tv_play", "tv_play_ico", "tv_next", "tv_bg", "tv_bgnext", "tv_lay", "tv_art", "tv_lyr", "tv_fs", "tv_exit"]) {
        tvhud.append(mkNode("button", bid));
      }
      idleEl.append(idstage, idclkwrap, idlyr, idcard, mkNode("div", "idhint"), tvhud);
      const body = mkNode("body", "body");
      body.append(wall, vizhole, setup, menu, kara, lyrlist, idleEl);
      return {
        body,
        get(sel, fallback) {
          if (store.has(sel)) return store.get(sel);
          if (DYNAMIC_IDS.has(sel)) return null;
          return fallback ? fallback(sel) : null;
        },
        createElement(t) { return mkNode(t, "dyn76_" + (++seq)); },
        createTextNode(s) { return { nodeType: 3, textContent: String(s) }; },
      };
    };

    const dom76 = makeDom76();
    const kv76 = new Map();
    const origKv76 = p76.kvDb;
    const origQS76 = p76.$;
    const origDoc76 = p76.document;
    const origCreateUrl76 = p76.URL.createObjectURL;
    const origRevokeUrl76 = p76.URL.revokeObjectURL;
    const origPerfNow76 = p76.performance.now;
    let fakeNow76 = 20000;
    let urlSeq76 = 0;
    p76.performance.now = () => fakeNow76;
    p76.kvDb = async (op, k, v) => {
      if (op === "get") return kv76.get(k);
      if (op === "put") { kv76.set(k, v); return true; }
      if (op === "del") { kv76.delete(k); return true; }
    };
    p76.$ = sel => dom76.get(sel, origQS76);
    p76.document = {
      body: dom76.body,
      documentElement: dom76.body,
      fullscreenElement: null,
      hidden: false,
      querySelector: sel => dom76.get(sel, origQS76),
      querySelectorAll: sel => dom76.body.querySelectorAll(sel),
      getElementById: id => dom76.get("#" + id, origQS76),
      createElement: t => dom76.createElement(t),
      createTextNode: s => dom76.createTextNode(s),
    };
    p76.URL.createObjectURL = () => `blob:dayamp-p76/${++urlSeq76}`;
    p76.URL.revokeObjectURL = () => {};

    try {
      const pngBytes76 = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
      const mkPhoto = nm => {
        const b = new Blob([pngBytes76], { type: "image/png" });
        b.name = nm;
        return b;
      };
      const add76 = await p76.photoAdd([
        mkPhoto("IMG_4821.png"),
        mkPhoto("Beach Day.png"),
        mkPhoto("PXL_20250714_183211.png"),
        mkPhoto("Maya Birthday.png"),
        mkPhoto("DSC09412.png"),
        mkPhoto("Sunset Cove.png"),
      ]);
      assert.strictEqual(add76.ok, true);
      assert.strictEqual(add76.added, 6);
      await p76.bgUse("photo");
      p76.photoSetLayout("polaroid", true);
      p76.photoShow(0, { exactIndex: 0 });

      // 4. Smart/captions/all/off labels
      const stageEl76 = dom76.get("#phstage");
      const bgEl76 = dom76.get("#phbg");
      assert.strictEqual(p76.photoSetLabels("smart", true), "smart");
      assert.strictEqual(bgEl76.dataset.labels, "smart");
      assert.strictEqual(stageEl76.children[0].querySelector(".ph_cap"), null, "Smart labels must hide IMG_4821");
      assert.strictEqual(stageEl76.children[1].querySelector(".ph_cap")?.textContent, "Beach Day", "Smart labels keep Beach Day");
      assert.strictEqual(stageEl76.children[2].querySelector(".ph_cap"), null, "Smart labels must hide PXL_*");
      assert.strictEqual(stageEl76.children[3].querySelector(".ph_cap")?.textContent, "Maya Birthday");

      p76.photoSetLabels("all", true);
      assert.strictEqual(stageEl76.children[0].querySelector(".ph_cap")?.textContent, "IMG_4821");
      await p76.photoSetCaption(0, "First Splash");
      p76.photoSetLabels("captions", true);
      assert.strictEqual(stageEl76.children[0].querySelector(".ph_cap")?.textContent, "First Splash");
      assert.strictEqual(stageEl76.children[1].querySelector(".ph_cap"), null, "Captions-only hides non-captioned names");
      p76.photoSetLabels("off", true);
      assert.strictEqual(stageEl76.children[0].querySelector(".ph_cap"), null, "Labels off hides explicit captions too");

      // 5. Surfaces, frames, motions + KB sync, accents, board title, and Family Vibe
      for (const s of ["linen", "cork", "wood", "pastel", "botanical", "midnight", "blur", "classic"]) {
        assert.strictEqual(p76.photoSetSurface(s, true), s);
        assert.strictEqual(bgEl76.dataset.surface, s);
        assert.strictEqual(stageEl76.dataset.surface, s);
      }
      assert.strictEqual(p76.photoSetSurface("bogus", true), "classic");
      p76.photoSetSurface("blur", true);
      assert.strictEqual(dom76.get("#ph_amb").hidden, false, "Blur surface unhides #ph_amb in non-single layouts");
      p76.photoSetSurface("classic", true);
      assert.strictEqual(dom76.get("#ph_amb").hidden, true);

      for (const fr of ["clean", "tape", "gallery", "vintage", "classic"]) {
        assert.strictEqual(p76.photoSetFrame(fr, true), fr);
        assert.strictEqual(bgEl76.dataset.frame, fr);
      }
      assert.strictEqual(p76.photoSetFrame("bogus", true), "classic");

      assert.strictEqual(p76.photoSetMotion("drift", true), "drift");
      assert.strictEqual(getLex(p76, ["ph"]).ph.kenBurns, true);
      assert.strictEqual(getLex(p76, ["LS"]).LS.get("ra_phmotion"), "drift");
      assert.strictEqual(getLex(p76, ["LS"]).LS.get("ra_phkb"), true);
      assert.strictEqual(p76.photoSetMotion("still", true), "still");
      assert.strictEqual(getLex(p76, ["ph"]).ph.kenBurns, false);
      assert.strictEqual(p76.photoSetKenBurns(true, true), true);
      assert.strictEqual(getLex(p76, ["ph"]).ph.motion, "kb");
      assert.strictEqual(p76.photoSetKenBurns(false, true), false);
      assert.strictEqual(getLex(p76, ["ph"]).ph.motion, "still");

      for (const ac of ["gold", "blush", "sage", "sky", "kraft", "classic"]) {
        assert.strictEqual(p76.photoSetAccent(ac, true), ac);
        assert.strictEqual(bgEl76.dataset.accent, ac);
      }
      const ttlSet = p76.photoSetTitle("Summer with the Kids");
      assert.deepStrictEqual({ ...ttlSet }, { title: "Summer with the Kids", titlePos: "tl" });
      assert.strictEqual(dom76.get("#ph_board_title").hidden, false);
      assert.strictEqual(dom76.get("#ph_board_title").textContent, "Summer with the Kids");
      assert.strictEqual(dom76.get("#ph_board_title").dataset.pos, "tl");
      p76.photoSetTitle("<img src=x onerror=1> Title", "tc");
      assert.strictEqual(dom76.get("#ph_board_title").textContent, "<img src=x onerror=1> Title");
      assert.strictEqual(dom76.get("#ph_board_title").children.length, 0);
      p76.photoSetTitle("Summer with the Kids", "tl", true);

      const famVibe = p76.photoApplyVibe("family", true);
      assert(famVibe && famVibe.id === "family");
      const phAfterVibe = getLex(p76, ["ph"]).ph;
      assert.strictEqual(phAfterVibe.layout, "polaroid");
      assert.strictEqual(phAfterVibe.surface, "linen");
      assert.strictEqual(phAfterVibe.frame, "tape");
      assert.strictEqual(phAfterVibe.labels, "captions");
      assert.strictEqual(phAfterVibe.motion, "drift");
      assert.strictEqual(phAfterVibe.kenBurns, true);
      assert.strictEqual(phAfterVibe.accent, "gold");
      assert.strictEqual(p76.photoApplyVibe("nope", true), null);

      // 6. Placement clamping, reset, focus, date, pinning, roll reorder, notes CRUD + XSS, book persistence
      const plClamped = p76.photoSetPlacement(0, { x: -50, y: 200, rot: -90, scale: 5, z: 999 }, { persist: false });
      assert.strictEqual(plClamped.x, 8);
      assert.strictEqual(plClamped.y, 90);
      assert.strictEqual(plClamped.rot, -30);
      assert.strictEqual(plClamped.scale, 1.6);
      assert.strictEqual(plClamped.z, 40);
      assert.strictEqual(stageEl76.children[0].classList.contains("ph_placed"), true);
      const plLow = p76.photoSetPlacement(0, { x: 200, y: 1, rot: 99, scale: 0.1, z: -5 }, { persist: false });
      assert.strictEqual(plLow.x, 92);
      assert.strictEqual(plLow.y, 10);
      assert.strictEqual(plLow.rot, 30);
      assert.strictEqual(plLow.scale, 0.6);
      assert.strictEqual(plLow.z, 1);

      assert.strictEqual(p76.photoSetFocus(0, "top"), "top");
      assert.strictEqual(stageEl76.children[0].children[0].style.objectPosition, "50% 15%");
      await p76.photoSetDate(0, "July 2026");
      assert.strictEqual(stageEl76.children[0].querySelector(".ph_date")?.textContent, "July 2026");

      assert.strictEqual(p76.photoTogglePin(0), true);
      p76.photoShow(0, { exactIndex: 1 });
      p76.photoShow(1); // ph.i is now 2, 4 slots on polaroid would normally render [2,3,4,5]
      const visibleIdxs76 = [...stageEl76.children].map(el => Number(el.dataset.idx));
      assert(visibleIdxs76.includes(0), "Pinned photo #0 must stay on stage across photoShow(1): " + JSON.stringify(visibleIdxs76));

      // Reorder roll indices 1 <-> 2
      const beforeMv1 = getLex(p76, ["ph"]).ph.meta[1].name;
      const beforeMv2 = getLex(p76, ["ph"]).ph.meta[2].name;
      assert.strictEqual(await p76.photoMoveIndex(1, 2), true);
      const afterMvMeta = getLex(p76, ["ph"]).ph.meta;
      assert.strictEqual(afterMvMeta[1].name, beforeMv2);
      assert.strictEqual(afterMvMeta[2].name, beforeMv1);

      // Sticky notes CRUD + XSS safety
      const nt1 = p76.photoNoteAdd("<img src=x onerror=1> Best Day!", "blush");
      assert(nt1 && nt1.color === "blush" && nt1.text === "<img src=x onerror=1> Best Day!");
      const noteEl76 = dom76.get("#ph_notes_layer").children[0];
      assert.strictEqual(noteEl76.textContent, "<img src=x onerror=1> Best Day!");
      assert.strictEqual(noteEl76.children.length, 0, "Sticky note must never inject child DOM nodes");
      const ntUpd = p76.photoNoteUpdate(nt1.id, { text: "Updated Note", color: "sage", x: 150, y: -10, rot: 45 });
      assert.strictEqual(ntUpd.text, "Updated Note");
      assert.strictEqual(ntUpd.color, "sage");
      assert.strictEqual(ntUpd.x, 92);
      assert.strictEqual(ntUpd.y, 10);
      assert.strictEqual(ntUpd.rot, 18);

      // Saved book persistence round-trip for new settings / placements / pins / notes
      p76.photoSetPlacement(0, { x: 32.5, y: 44.5, rot: -6, scale: 1.15, z: 18 }, { immediate: true });
      const saved76 = await p76.photoBookSave("Family Summer");
      await p76.photoUseBook("default");
      p76.photoSetSurface("midnight", true);
      p76.photoSetFrame("classic", true);
      p76.photoNoteRemove(nt1.id);
      await p76.photoUseBook(saved76.id);
      const restored76 = getLex(p76, ["ph"]).ph;
      assert.strictEqual(restored76.surface, "linen");
      assert.strictEqual(restored76.frame, "tape");
      assert.strictEqual(restored76.labels, "captions");
      assert.strictEqual(restored76.motion, "drift");
      assert.strictEqual(restored76.accent, "gold");
      assert.strictEqual(restored76.title, "Summer with the Kids");
      assert.strictEqual(restored76.titlePos, "tl");
      assert.strictEqual(restored76.meta[0].pinned, true);
      assert.strictEqual(restored76.meta[0].focus, "top");
      assert.strictEqual(restored76.meta[0].date, "July 2026");
      assert.strictEqual(restored76.meta[0].x, 32.5);
      assert.strictEqual(restored76.meta[0].y, 44.5);
      assert.strictEqual(restored76.notes.length, 1);
      assert.strictEqual(restored76.notes[0].text, "Updated Note");

      p76.photoResetPlacements();
      assert.strictEqual(getLex(p76, ["ph"]).ph.meta[0].x, null);
      assert.strictEqual(getLex(p76, ["ph"]).ph.meta[0].rot, null);

      // 7. photoArrangeSet(true/false) pauses photoTick & cleans up + Escape + photoOpenCardMenu
      assert.strictEqual(p76.photoArrangeSet(true), true);
      assert.strictEqual(dom76.body.classList.contains("ph-arrange"), true);
      assert.strictEqual(dom76.get("#ph_arr_bar").hidden, false);
      p76.photoSetEvery(3, true);
      const idxPreTick = getLex(p76, ["ph"]).ph.i;
      vm.runInContext("ph.at = 1000;", p76);
      fakeNow76 = 12000;
      p76.photoTick(fakeNow76);
      assert.strictEqual(getLex(p76, ["ph"]).ph.i, idxPreTick, "photoTick must pause while ph.arrange is true");

      // Escape exits ph.arrange cleanly
      let arrEscPrev = false, arrEscStop = false;
      const winKeyCaps76 = p76.__bootWinListeners.filter(l => l.ev === "keydown" && l.cap);
      const arrEv = {
        key: "Escape", ctrlKey: false, metaKey: false, altKey: false, target: { tagName: "BODY" },
        preventDefault: () => { arrEscPrev = true; },
        stopImmediatePropagation: () => { arrEscStop = true; },
      };
      for (const l of winKeyCaps76) { l.fn(arrEv); if (arrEscStop) break; }
      assert.strictEqual(arrEscPrev, true);
      assert.strictEqual(getLex(p76, ["ph"]).ph.arrange, false);
      assert.strictEqual(dom76.body.classList.contains("ph-arrange"), false);
      assert.strictEqual(dom76.get("#ph_arr_bar").hidden, true);

      p76.photoOpenCardMenu({ clientX: 60, clientY: 60, stopPropagation() {} }, 0);
      assert.strictEqual(dom76.get("#menu").style.display, "block");
      assert.strictEqual(getLex(p76, ["menuNow"]).menuNow.path[0], "FIRST SPLASH");
      p76.menuClose();

      // 8. TV Mode album art sizes/styles/toggles, loClean, tvOpenArtMenu & tvOpenCardMenu
      const { S: s76 } = getLex(p76, ["S"]);
      s76.track = { uri: "spotify:track:tv76", id: "tv76", name: "Golden Hour", artists: "Sunsets", album: "Family Album", artBig: "blob:dayamp-p76/art" };
      s76.playing = true;
      s76.dur = 120000;
      s76.pos = 30000;
      s76.ts = fakeNow76;
      vm.runInContext("rows = [{ uri: 'spotify:track:tv76', label: 'Golden Hour' }, { uri: 'spotify:track:tv76next', label: 'Lake Breeze' }];", p76);
      p76.enterTV();
      const idleRoot76 = dom76.get("#idle");
      assert.strictEqual(p76.tvSetArtSize("lg", true), "lg");
      assert.strictEqual(idleRoot76.dataset.artSize, "lg");
      assert.strictEqual(dom76.get("#tv_art").textContent, "Art: Large");
      assert.strictEqual(dom76.get("#tv_art").classList.contains("on"), true);
      assert.strictEqual(p76.tvCycleArtSize(), "xl");
      assert.strictEqual(p76.tvCycleArtSize(), "off");
      assert.strictEqual(p76.tvCycleArtSize(), "md");
      assert.strictEqual(p76.tvSetArtSize("bogus", true), "md");

      assert.strictEqual(p76.tvSetArtStyle("framed", true), "framed");
      assert.strictEqual(idleRoot76.dataset.artStyle, "framed");
      assert.strictEqual(p76.tvSetArtStyle("disc", true), "disc");
      assert.strictEqual(p76.tvSetArtStyle("bogus", true), "vinyl");

      assert.strictEqual(p76.tvSetShowAlbum(false, true), false);
      assert.strictEqual(dom76.get("#idalbum").style.display, "none");
      assert.strictEqual(p76.tvSetShowAlbum(true, true), true);
      assert.strictEqual(dom76.get("#idalbum").textContent, "Family Album");

      assert.strictEqual(p76.tvSetShowNext(false, true), false);
      assert.strictEqual(dom76.get("#idnext").style.display, "none");
      assert.strictEqual(p76.tvSetShowNext(true, true), true);
      assert(dom76.get("#idnext").textContent.includes("Lake Breeze"));

      assert.strictEqual(p76.tvSetArtGlow(false, true), false);
      assert.strictEqual(idleRoot76.dataset.artGlow, "0");
      assert.strictEqual(p76.tvSetArtGlow(true, true), true);
      assert.strictEqual(idleRoot76.dataset.artGlow, "1");

      // loClean validation for ra_tv_art_size & ra_tv_art_style (valid vs invalid/__proto__)
      const loOk76 = p76.loClean({ ra_tv_art_size: "xl", ra_tv_art_style: "disc" });
      assert.strictEqual(loOk76.kept, 2);
      assert.deepStrictEqual({ ...loOk76.v }, { ra_tv_art_size: "xl", ra_tv_art_style: "disc" });
      const loBad76 = p76.loClean(JSON.parse('{"__proto__":{"polluted":1},"ra_tv_art_size":"massive","ra_tv_art_style":"__proto__"}'));
      assert.strictEqual(loBad76.kept, 0);
      assert.strictEqual(({}).polluted, undefined);

      p76.tvOpenArtMenu({ clientX: 40, clientY: 40, stopPropagation() {} });
      assert.strictEqual(dom76.get("#menu").style.display, "block");
      assert.strictEqual(getLex(p76, ["menuNow"]).menuNow.path[0], "TV ALBUM ART");
      p76.menuClose();

      p76.tvOpenCardMenu({ clientX: 40, clientY: 40, stopPropagation() {} });
      assert.strictEqual(dom76.get("#menu").style.display, "block");
      assert.strictEqual(getLex(p76, ["menuNow"]).menuNow.path[0], "NOW PLAYING · TV MODE");
      p76.menuClose();
    } finally {
      try { p76.menuClose?.(); } catch {}
      try { p76.idleSet?.(false); } catch {}
      try { p76.photoArrangeSet?.(false); } catch {}
      try {
        for (const b of (await p76.photoBooksList().catch(() => []))) await p76.photoBookDelete(b.id);
        await p76.photoForgetAll();
      } catch {}
      for (const k of freshKeys76.concat(["ra_bg", "ra_tv12h", "ra_idleMs", "ra_idle", "ra_awake"])) {
        p76.localStorage.removeItem(k);
      }
      p76.kvDb = origKv76;
      p76.$ = origQS76;
      p76.document = origDoc76;
      p76.URL.createObjectURL = origCreateUrl76;
      p76.URL.revokeObjectURL = origRevokeUrl76;
      p76.performance.now = origPerfNow76;
    }
  }

  // Pass 77: Dual-Audience Steps (DDRMAX2 Arcade <-> Etterna Cracked) + Dual-Audience M.U.G.E.N. (Studio Presets, Fight Director, Stage Architect)
  {
    const p77 = makeBrowserContext();
    const loader77 = readJs("boot-loader.js");
    const mods77 = ["sing-pitch.js", ...[...loader77.matchAll(/"\/src\/js\/([^"]+)"/g)].map(m => m[1])];
    for (const m of mods77) vm.runInContext(readJs(m), p77, { filename: m });

    const freshKeys77 = [
      "ra_stpprof", "ra_stpcol", "ra_stphud", "ra_stpcov", "ra_stpcovt", "ra_stpmini", "ra_stphist",
      "ra_mgcrt", "ra_mgcast", "ra_mgchars", "ra_mgsfx", "ra_mgmotif", "ra_mgmotiflist", "ra_mgmotifname"
    ];
    for (const k of freshKeys77) {
      assert.strictEqual(p77.localStorage.getItem(k), null, `fresh boot must not eagerly write ${k}`);
    }

    // Legacy alias boot normalization + prototype-pollution & corrupted LS sanitization
    {
      const p77Leg = makeBrowserContext();
      p77Leg.localStorage.setItem("ra_stpprof", JSON.stringify("arcade"));
      for (const m of mods77) vm.runInContext(readJs(m), p77Leg, { filename: m });
      assert.strictEqual(getLex(p77Leg, ["sp"]).sp.profile, "daydayrev", "legacy arcade ra_stpprof normalizes to daydayrev on boot");
      for (const k of freshKeys77) p77Leg.localStorage.removeItem(k);
    }

    // Corrupted LS sanitization on boot in a clean isolated context
    {
      const p77Bad = makeBrowserContext();
      p77Bad.localStorage.setItem("ra_stpprof", JSON.stringify("__proto__"));
      p77Bad.localStorage.setItem("ra_stpcol", JSON.stringify("constructor"));
      p77Bad.localStorage.setItem("ra_stphud", JSON.stringify("truthy"));
      p77Bad.localStorage.setItem("ra_stpcov", JSON.stringify("bad_num"));
      p77Bad.localStorage.setItem("ra_stpcovt", JSON.stringify("middle"));
      p77Bad.localStorage.setItem("ra_stpmini", JSON.stringify(9999));
      p77Bad.localStorage.setItem("ra_stphist", JSON.stringify(false));
      for (const m of mods77) vm.runInContext(readJs(m), p77Bad, { filename: m });
      const badLex = getLex(p77Bad, ["sp", "mgb"]);
      assert.strictEqual(badLex.sp.profile, "custom", "invalid ra_stpprof falls back to custom");
      assert.strictEqual(badLex.sp.colMode, "theme", "invalid ra_stpcol falls back to theme");
      assert.strictEqual(badLex.sp.cover, 0, "non-numeric ra_stpcov falls back to 0");
      assert.strictEqual(badLex.sp.coverType, "sudden", "invalid ra_stpcovt falls back to sudden");
      assert.strictEqual(badLex.sp.mini, 110, "out-of-range ra_stpmini clamps to 110");
      assert.strictEqual(badLex.sp.hist, false, "false ra_stphist respected");
      for (const k of freshKeys77) p77Bad.localStorage.removeItem(k);
    }

    const lex77 = getLex(p77, ["sp", "p2", "stp", "LS", "STEP_PROFILES", "STEP_COL_MODES", "stepNormalizeProfile", "stepColsMemo", "stage", "mgb", "MUGEN_DEMO_CHARS", "MUGEN_DEFAULT_CAST"]);
    const origQS77 = p77.$;
    const origDocQS77 = p77.document.querySelector;
    const origGetId77 = p77.document.getElementById;
    const origCreate77 = p77.document.createElement;
    const origShowMenu77 = p77.showMenu;
    const origPerfNow77 = p77.performance.now;
    const origKv77 = p77.kvDb;
    const origMgbLib77 = lex77.mgb.lib;
    const stpCv77 = origQS77("#stpcv");
    const origStpGetCtx77 = stpCv77.getContext.bind(stpCv77);

    let dm77 = null;
    try {
      // 1. Steps helpers: Arcade tiers, callouts, grade callouts, histogram, pace, NPS
      assert.deepStrictEqual({ ...p77.stepArcadeTier(1) }, { name: "BEGINNER", feet: 1, col: "#5ef2ff" });
      assert.deepStrictEqual({ ...p77.stepArcadeTier(5) }, { name: "LIGHT", feet: 5, col: "#ffe14d" });
      assert.deepStrictEqual({ ...p77.stepArcadeTier(8) }, { name: "STANDARD", feet: 8, col: "#ff4d6d" });
      assert.deepStrictEqual({ ...p77.stepArcadeTier(12) }, { name: "HEAVY", feet: 11, col: "#43e86f" });
      assert.deepStrictEqual({ ...p77.stepArcadeTier(15) }, { name: "CHALLENGE", feet: 14, col: "#c77dff" });
      assert.deepStrictEqual({ ...p77.stepArcadeTier(20) }, { name: "CHALLENGE", feet: 19, col: "#c77dff" });

      assert.strictEqual(p77.stepArcadeCallout(10), "");
      assert.strictEqual(p77.stepArcadeCallout(25), "KEEP IT UP!");
      assert.strictEqual(p77.stepArcadeCallout(50), "YOU'RE ON FIRE!");
      assert.strictEqual(p77.stepArcadeCallout(100), "UNBELIEVABLE!");
      assert.strictEqual(p77.stepArcadeCallout(200), "DANCE MASTER!");

      assert.strictEqual(p77.stepArcadeGradeCallout("AAA"), "MARVELOUS GROOVE!");
      assert.strictEqual(p77.stepArcadeGradeCallout("AA"), "OUTSTANDING!");
      assert.strictEqual(p77.stepArcadeGradeCallout("A"), "GREAT RHYTHM!");
      assert.strictEqual(p77.stepArcadeGradeCallout("B"), "NICE MOVES!");
      assert.strictEqual(p77.stepArcadeGradeCallout("C"), "KEEP DANCING!");

      const emptyHist = p77.stepBuildHistogram([], 135, 15);
      assert.strictEqual(emptyHist.bins.length, 15);
      assert.strictEqual(emptyHist.max, 0);
      assert.strictEqual(emptyHist.total, 0);
      const sampleHist = p77.stepBuildHistogram([-250, -90, 0, 2, 90, 250, NaN], 135, 15);
      assert.strictEqual(sampleHist.bins.length, 15);
      assert.strictEqual(sampleHist.total, 6);
      assert.strictEqual(sampleHist.bins[0], 1, "early clamped to bin 0");
      assert.strictEqual(sampleHist.bins[14], 1, "late clamped to last bin");
      assert.strictEqual(sampleHist.bins[7], 2, "center hits group in middle bin");
      assert.strictEqual(sampleHist.max, 2);
      assert.strictEqual(p77.stepBuildHistogram([-10, 0, 10], 100, 9).bins.length, 9);

      // stepCols(bg) across all 4 color modes (returns {4,8,12,16,24,32,64,rec,edge})
      lex77.sp.colMode = "theme";
      const cTheme = { ...p77.stepCols("#0e1320") };
      lex77.sp.colMode = "note";
      const cNote = { ...p77.stepCols("#0e1320") };
      lex77.sp.colMode = "vivid";
      const cVivid = { ...p77.stepCols("#0e1320") };
      lex77.sp.colMode = "flat";
      const cFlat = { ...p77.stepCols("#0e1320") };
      for (const pal of [cTheme, cNote, cVivid, cFlat]) {
        for (const k of [4, 8, 12, 16, 24, 32, 64, "rec", "edge"]) assert.strictEqual(typeof pal[k], "string");
      }
      assert.strictEqual(cFlat[4], cFlat[8], "flat mode gives uniform arrow colors");
      assert.notDeepStrictEqual(cVivid, cFlat, "vivid and flat arrow palettes differ");
      assert.notDeepStrictEqual(cNote, cTheme, "classic note palette differs from theme palette");
      assert.strictEqual(cNote[4], "#ff384c");
      assert.strictEqual(cVivid[4], "#ff2a6d");

      // stepPaceInfo + stepNps (stepPct = pts / (2 * n) * 100)
      lex77.sp.n = 10; lex77.sp.pts = 19; lex77.sp.counts = [10, 0, 0, 0, 0, 0];
      const paceAaa = p77.stepPaceInfo(lex77.sp);
      assert.strictEqual(paceAaa.targetLabel, "AAA");
      lex77.sp.pts = 16.4;
      assert.strictEqual(p77.stepPaceInfo(lex77.sp).targetLabel, "AA");
      lex77.sp.pts = 12;
      assert.strictEqual(p77.stepPaceInfo(lex77.sp).targetLabel, "A");
      lex77.sp.hitTimes = [1000, 2000, 2500, 3000];
      assert.strictEqual(p77.stepNps(lex77.sp, 3200), 2, "3 hits in last 1500ms = 2.0 NPS");

      // Profile switching & legacy normalization (Pass 78 DayDayRevolution / DayMania) + stepMarkCustom
      assert.strictEqual(lex77.STEP_PROFILES.daydayrev.label, "DayDayRevolution");
      assert.strictEqual(lex77.STEP_PROFILES.daymania.label, "DayMania");
      assert.strictEqual(lex77.STEP_COL_MODES.note, "Note (DayDay classic)");
      assert.strictEqual(lex77.STEP_COL_MODES.vivid, "Vivid (DayDay Max)");
      assert.strictEqual(lex77.STEP_COL_MODES.flat, "Flat (DayMania)");

      assert.strictEqual(lex77.stepNormalizeProfile("arcade"), "daydayrev");
      assert.strictEqual(lex77.stepNormalizeProfile("ddrmax2"), "daydayrev");
      assert.strictEqual(lex77.stepNormalizeProfile("daydayrev"), "daydayrev");
      assert.strictEqual(lex77.stepNormalizeProfile("etterna"), "daymania");
      assert.strictEqual(lex77.stepNormalizeProfile("daymania"), "daymania");
      assert.strictEqual(lex77.stepNormalizeProfile("__proto__"), "custom");
      assert.strictEqual(lex77.stepNormalizeProfile("constructor"), "custom");

      p77.stepApplyProfile("arcade", true);
      assert.strictEqual(lex77.sp.profile, "daydayrev");
      assert.strictEqual(lex77.LS.get("ra_stpprof"), "daydayrev");
      p77.stepApplyProfile("ddrmax2", true);
      assert.strictEqual(lex77.sp.profile, "daydayrev");
      p77.stepApplyProfile("daydayrev", true);
      assert.strictEqual(lex77.sp.profile, "daydayrev");
      assert.strictEqual(lex77.sp.down, false);
      assert.strictEqual(lex77.sp.c, 400);
      assert.strictEqual(lex77.sp.judge, 4);
      assert.strictEqual(lex77.sp.feet, true);
      assert.strictEqual(lex77.sp.colMode, "note");
      assert.strictEqual(lex77.sp.hud, false);
      assert.strictEqual(lex77.sp.cover, 0);
      assert.strictEqual(lex77.sp.mini, 100);
      assert.strictEqual(lex77.sp.hist, false);

      p77.stepMarkCustom();
      assert.strictEqual(lex77.sp.profile, "custom");
      assert.strictEqual(lex77.LS.get("ra_stpprof"), "custom");

      p77.stepApplyProfile("etterna", true);
      assert.strictEqual(lex77.sp.profile, "daymania");
      assert.strictEqual(lex77.LS.get("ra_stpprof"), "daymania");
      p77.stepApplyProfile("daymania", true);
      assert.strictEqual(lex77.sp.profile, "daymania");
      assert.strictEqual(lex77.sp.c, 750);
      assert.strictEqual(lex77.sp.judge, 6);
      assert(lex77.sp.msdT >= 10, "daymania sets msdT >= 10");
      assert.strictEqual(lex77.sp.feet, false);
      assert.strictEqual(lex77.sp.colMode, "note");
      assert.strictEqual(lex77.sp.hud, true);
      assert.strictEqual(lex77.sp.cover, 15);
      assert.strictEqual(lex77.sp.coverType, "sudden");
      assert.strictEqual(lex77.sp.mini, 85);
      assert.strictEqual(lex77.sp.hist, true);
      assert.strictEqual(lex77.LS.get("ra_stpprof"), "daymania");

      // stepJudge + stepScoreReset + stepTick (including omitted measureText guard on DayDayRevolution!)
      let now77 = 5000;
      p77.performance.now = () => now77;
      const drawnText77 = [];
      let omitMeasure77 = true;
      stpCv77.width = 240; stpCv77.height = 560; stpCv77.clientWidth = 240; stpCv77.clientHeight = 560;
      const mkStepCtx77 = () => ({
        canvas: stpCv77,
        fillStyle: "#000", strokeStyle: "#fff", font: "", textAlign: "left", textBaseline: "top", lineWidth: 1, globalAlpha: 1,
        save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, setTransform() {}, beginPath() {}, moveTo() {}, lineTo() {}, closePath() {},
        arc() {}, roundRect() {}, fill() {}, stroke() {}, rect() {}, clip() {}, clearRect() {},
        fillRect() {}, strokeRect() {},
        fillText(txt) { drawnText77.push(String(txt)); },
        strokeText() {},
        createLinearGradient: () => ({ addColorStop() {} }),
        ...(omitMeasure77 ? {} : { measureText: t => ({ width: String(t).length * 7 }) }),
      });
      stpCv77.getContext = () => mkStepCtx77();

      p77.stepApplyProfile("daydayrev", true);
      p77.showWin("stp", true);
      p77.stepTick(now77);
      drawnText77.length = 0;
      p77.stepPlay(true);
      for (let i = 0; i < 25; i++) {
        p77.stepJudge({ lane: i % 4, t: 0 }, (i % 2 === 0 ? -12 : 14), now77 += 80, lex77.sp);
      }
      assert.strictEqual(lex77.sp.allHits.length, 25);
      assert.strictEqual(lex77.sp.hitTimes.length, 25);
      assert.strictEqual(lex77.sp.mileN, 25, "combo 25 sets DayDayRevolution milestone callout");
      p77.stepTick(now77 + 10);
      assert(drawnText77.some(t => t.includes("KEEP IT UP!")), "daydayrev stepTick draws milestone callout without measureText");
      assert(drawnText77.some(t => t.includes("DAYDAYREV")), "daydayrev stepTick draws DAYDAYREV tier pill without measureText");

      // Switch to DayMania with measureText enabled + Sudden+ vs Hidden+ cover + Results Histogram
      omitMeasure77 = false;
      drawnText77.length = 0;
      p77.stepApplyProfile("daymania", true);
      p77.stepPlay(true);
      for (let i = 0; i < 24; i++) {
        p77.stepJudge({ lane: i % 4, t: 0 }, (i - 12) * 4, now77 += 60, lex77.sp);
      }
      lex77.sp.cover = 20;
      lex77.sp.coverType = "hidden";
      p77.stepTick(now77 + 10);
      assert(drawnText77.some(t => t.includes("NPS")), "DayMania live HUD draws NPS");
      lex77.sp.coverType = "sudden";
      p77.stepScoreReset(true);
      assert(lex77.sp.res && lex77.sp.res.pls && lex77.sp.res.pls[0].hist, "stepScoreReset builds results histogram when n >= 20");
      assert.strictEqual(lex77.sp.res.pls[0].hist.total, 24);
      drawnText77.length = 0;
      p77.stepTick(now77 + 30);
      assert(drawnText77.some(t => t.includes("ms") && t.startsWith("-")), "results card draws timing histogram negative bound label");
      assert(drawnText77.some(t => t.includes("E/L")), "results card draws Early/Late stats");
      p77.stepPlay(false);
      p77.showWin("stp", false);

      // stepSetup menu contains new dual-audience Day* submenus and preserves all legacy toolbar controls
      let capStepMenu77 = null;
      p77.showMenu = (_ev, items) => { capStepMenu77 = items; };
      p77.stepSetup({ currentTarget: origQS77("#s_set") });
      assert(Array.isArray(capStepMenu77), "stepSetup opens menu items");
      const subs77 = capStepMenu77.map(it => it && it.sub).filter(Boolean);
      assert(subs77.includes("Play Profile") && subs77.includes("Arrow colors") && subs77.includes("Playfield & HUD"), "stepSetup exposes Play Profile, Arrow colors, Playfield & HUD");
      assert(subs77.includes("Difficulty") && subs77.includes("Arrow look") && subs77.includes("Players"), "stepSetup preserves existing submenus");
      const profLabels77 = capStepMenu77.find(it => it.sub === "Play Profile").items.map(x => typeof x.label === "function" ? x.label() : x.label);
      assert(profLabels77.includes("DayDayRevolution (classic 1-click fun)") && profLabels77.includes("DayMania (C750 · J6 · MSD · HUD · Cover)"));
      const hudLabels77 = capStepMenu77.find(it => it.sub === "Playfield & HUD").items.map(x => typeof x.label === "function" ? x.label() : x.label);
      assert(hudLabels77.includes("DayMania Live HUD (Wife3 / Pace / NPS / Judges)"));
      const diffLabels77 = capStepMenu77.find(it => it.sub === "Difficulty").items.map(x => typeof x.label === "function" ? x.label() : x.label).filter(Boolean);
      assert(diffLabels77.some(s => s.startsWith("Difficulty by MSD rating:")));
      for (const sid of ["#s_dn", "#s_lv", "#s_up", "#s_src", "#s_sm", "#s_bg", "#s_play", "#s_dir", "#s_spd", "#s_judge", "#s_stage", "#s_keys", "#s_set", "#s_ofs"]) {
        const el = origQS77(sid);
        assert(el && typeof el.onclick === "function", `legacy button ${sid} onclick remains wired`);
      }

      // 2. M.U.G.E.N. Dual-Audience: DayMugen inspection/layer/play/guides/snippet + visuals.js Studio
      assert(Array.isArray(lex77.MUGEN_DEMO_CHARS) && lex77.MUGEN_DEMO_CHARS.length === 2, "two procedural demo fighters shipped");
      const mugenCode77 = fs.readFileSync(path.join(ROOT, "vendor", "stepgen-mugen.js"), "utf8");
      const guideDraws77 = { strokes: 0, rects: 0, texts: [] };
      const makeMugenCv77 = () => {
        const cv = {
          width: 320, height: 180,
          classList: { toggle() {} },
          setAttribute() {},
          getContext: () => ({
            canvas: cv, imageSmoothingEnabled: false, globalCompositeOperation: "source-over", globalAlpha: 1, filter: "none",
            fillStyle: "#000", strokeStyle: "#fff", lineWidth: 1, font: "", textBaseline: "top", textAlign: "left",
            save() {}, restore() {}, scale() {}, translate() {}, setTransform() {}, clearRect() {}, fillRect() {},
            strokeRect() { guideDraws77.rects++; },
            drawImage() {},
            beginPath() {}, moveTo() {}, lineTo() {}, closePath() {},
            stroke() { guideDraws77.strokes++; },
            ellipse() {}, fill() {}, rect() {}, clip() {}, setLineDash() {},
            measureText: t => ({ width: String(t).length * 6 }),
            fillText(t) { guideDraws77.texts.push(String(t)); },
            strokeText() {},
            putImageData() {},
            createLinearGradient: () => ({ addColorStop() {} }),
          }),
        };
        return cv;
      };
      let mNow77 = 10000;
      const mWin77 = {
        Math, Number, String, Boolean, Array, Object, Set, Map, WeakMap, RegExp, Date, JSON, URL, Error, Promise,
        Uint8Array, Int32Array, Float32Array, Float64Array, Uint8ClampedArray, DataView, TextDecoder, TextEncoder, Blob,
        Response: typeof Response !== "undefined" ? Response : undefined,
        isFinite, parseFloat, parseInt, decodeURIComponent, encodeURIComponent, setTimeout, clearTimeout,
        innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1,
        performance: { now: () => mNow77 },
        ImageData: class { constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); } },
        matchMedia: () => ({ matches: false }),
        document: {
          body: { classList: { contains: () => false, toggle() {}, add() {}, remove() {} } },
          documentElement: { classList: { toggle() {}, contains: () => false } },
          head: { appendChild() {} },
          getElementById: () => null,
          createElement: tag => tag === "canvas" ? makeMugenCv77() : { textContent: "", style: {} },
        },
      };
      mWin77.window = mWin77; mWin77.self = mWin77;
      vm.createContext(mWin77);
      vm.runInContext(mugenCode77, mWin77, { filename: "stepgen-mugen.js" });
      dm77 = mWin77.DayMugen;

      // Build synthetic multi-layer SFF v2 stage with positionlink on element 1 + front blend element 2
      const pal77 = new Uint8Array(1024); pal77[4] = 80; pal77[5] = 220; pal77[6] = 255; pal77[7] = 255;
      const sff77 = p77.mugenBuildSffV2([pal77], [{ g: 0, n: 0, w: 32, h: 24, ax: 16, ay: 24, pixels: new Uint8Array(32 * 24).fill(1) }]);
      const def77 = [
        '[Info]',
        'name = "Pass77 Test Stage"',
        '[Camera]',
        'startx = 0',
        'starty = 0',
        'boundleft = -160',
        'boundright = 160',
        'boundhigh = -40',
        'boundlow = 0',
        '[StageInfo]',
        'zoffset = 200',
        'localcoord = 320, 240',
        '[BGdef]',
        'spr = p77.sff',
        '[BG back_sky]',
        'type = normal',
        'layerno = 0',
        'spriteno = 0,0',
        'start = 10, 20',
        'velocity = 1, 0',
        '[BG linked_prop]',
        'type = normal',
        'layerno = 0',
        'spriteno = 0,0',
        'positionlink = 1',
        'start = 5, 3',
        '[BG front_fx]',
        'type = normal',
        'layerno = 1',
        'spriteno = 0,0',
        'start = 0, 0',
        'trans = add',
      ].join("\n");
      dm77.FILES.set("p77s/p77.def", new Blob([def77], { type: "text/plain" }));
      dm77.FILES.set("p77s/p77.sff", new Blob([sff77], { type: "application/octet-stream" }));
      dm77.MG.list = [{ id: "p77s", folder: "p77s", def: "p77.def", name: "Pass77 Test Stage" }];
      dm77.MG.listed = true; dm77.MG.pick = "p77s";
      assert((await dm77.load("p77s")).ok, "synthetic multi-layer stage loaded");

      const dc0_77 = p77.mugenDemoChar("synth_striker"), dc1_77 = p77.mugenDemoChar("beat_breaker");
      await dm77.loadChar(0, { id: "demo:synth_striker", name: dc0_77.name, def: dc0_77.defName, files: [{ rel: dc0_77.defName, blob: new Blob([dc0_77.defText]) }, { rel: dc0_77.airName, blob: new Blob([dc0_77.airText]) }, { rel: dc0_77.sffName, blob: new Blob([dc0_77.sffBytes]) }], config: { x: -64, flip: false, scale: 1, mode: "auto" } });
      await dm77.loadChar(1, { id: "demo:beat_breaker", name: dc1_77.name, def: dc1_77.defName, files: [{ rel: dc1_77.defName, blob: new Blob([dc1_77.defText]) }, { rel: dc1_77.airName, blob: new Blob([dc1_77.airText]) }, { rel: dc1_77.sffName, blob: new Blob([dc1_77.sffBytes]) }], config: { x: 64, flip: true, scale: 1, mode: "auto" } });

      const mCv77 = makeMugenCv77();
      mCv77.width = 1280; mCv77.height = 800;
      const mCtx77 = mCv77.getContext("2d");

      // setLayer hide preserves positionlink transform on element 1
      dm77.paint(mCtx77, 1280, 800, mNow77 += 50, { bass: 0, playing: false });
      assert.strictEqual(dm77.MG.drawn[0], 3, "unhidden draws back layers 0+1 plus front blend layer 2");
      assert.strictEqual(dm77.MG.stage.elems[1].px, dm77.MG.stage.elems[0].px + 5, "positionlink inherits element 0 px");
      assert.strictEqual(dm77.MG.stage.elems[1].py, dm77.MG.stage.elems[0].py + 3, "positionlink inherits element 0 py");
      dm77.setLayer(0, { show: false });
      dm77.paint(mCtx77, 1280, 800, mNow77 += 50, { bass: 0, playing: false });
      assert.strictEqual(dm77.layers()[0].hidden, true);
      assert.strictEqual(dm77.MG.drawn[0], 2, "hiding element 0 draws only linked element 1 + front blend layer 2");
      assert.strictEqual(dm77.MG.stage.elems[1].px, dm77.MG.stage.elems[0].px + 5, "hidden element 0 preserves positionlink transform for element 1");
      dm77.setLayer(0, { show: true });

      // setLayer freeze stops layer 0 velocity while stage tick advances
      dm77.setLayer(0, { freeze: true });
      const pos0BeforeFreeze = dm77.layers()[0].pos[0];
      const tickBeforeStep = dm77.MG.tick;
      dm77.stepFrame(4);
      assert.strictEqual(dm77.MG.tick, tickBeforeStep + 4, "stepFrame advances MG.tick");
      assert.strictEqual(dm77.layers()[0].pos[0], pos0BeforeFreeze, "frozen layer stays stationary across stepFrame");
      dm77.setLayer(0, { freeze: false });

      // soloLayer isolates stage element 1 while characters remain grounded on floorY
      dm77.soloLayer(1);
      dm77.paint(mCtx77, 1280, 800, mNow77 += 40, { bass: 0, playing: false });
      assert.strictEqual(dm77.layers()[1].solo, true);
      assert.strictEqual(dm77.MG.drawn[0], 1, "soloLayer paints only soloed back element");
      const gndSolo77 = dm77.ground(1280, 800), csSolo77 = dm77.charState();
      assert(Math.abs(csSolo77[0].lastRect.footY - gndSolo77.floorY) <= 1.0 && Math.abs(csSolo77[1].lastRect.footY - gndSolo77.floorY) <= 1.0, "fighters remain grounded in solo mode");
      dm77.soloLayer(-1);

      // setGuides + hoverLayer draw guide lines/pills while keeping MG.blit.smooth === 0
      dm77.MG.blit = null;
      guideDraws77.strokes = 0; guideDraws77.rects = 0; guideDraws77.texts.length = 0;
      dm77.setGuides({ on: true, floor: true, rails: true, axis: true, art: true, layer: true });
      dm77.hoverLayer(0);
      dm77.paint(mCtx77, 1280, 800, mNow77 += 40, { bass: 0, playing: false });
      assert.strictEqual(dm77.MG.blit.smooth, 0, "blits stay crisp with guides + hoverLayer active");
      assert(guideDraws77.strokes > 0 && guideDraws77.rects > 0, "guides draw lines and pills");
      assert(guideDraws77.texts.some(t => t.includes("ZOFFSET")) && guideDraws77.texts.some(t => t.includes("#1 BG back_sky")), "guides label floor and hovered layer");

      // setPlay paused/speed + stepFrame + setCamY + defSnippet + resetInspect on load/free
      dm77.setPlay({ paused: true, speed: 2 });
      const pausedTick = dm77.MG.tick;
      dm77.paint(mCtx77, 1280, 800, mNow77 += 500, { bass: 0, playing: false });
      assert.strictEqual(dm77.MG.tick, pausedTick, "paused stage does not advance ticks on paint");
      dm77.stepFrame(3);
      assert.strictEqual(dm77.MG.tick, pausedTick + 3, "stepFrame advances exact ticks while paused");
      dm77.setPlay({ paused: false, speed: 2 });
      dm77.paint(mCtx77, 1280, 800, mNow77 += 100, { bass: 0, playing: false });
      assert(dm77.MG.tick >= pausedTick + 3 + 11, "2x playback advances ~12 ticks in 100ms");

      const baseGndY77 = dm77.setCamY(0) === 0 ? dm77.ground(1280, 800).floorY : 0;
      assert.strictEqual(dm77.setCamY(24), 24);
      assert.strictEqual(dm77.ground(1280, 800).camY, 24);
      assert(dm77.ground(1280, 800).floorY < baseGndY77, "positive camY shifts floorY cleanly");
      assert.strictEqual(dm77.setCamY(999), 120, "setCamY clamps to +120");
      assert.strictEqual(dm77.setCamY(-999), -120, "setCamY clamps to -120");

      const snip77 = dm77.defSnippet();
      assert(snip77.includes("[Camera]") && snip77.includes("[StageInfo]") && snip77.includes("zoffset = 200") && snip77.includes("localcoord = 320, 240"), "defSnippet emits Camera + StageInfo sections");

      // resetInspect via load() and free()
      await dm77.load("p77s");
      assert.strictEqual(dm77.MG.soloIdx, -1);
      assert.strictEqual(dm77.MG.hoverIdx, -1);
      assert.strictEqual(dm77.MG.guides.on, false);
      assert.strictEqual(dm77.MG.paused, false);
      assert.strictEqual(dm77.MG.speed, 1);
      assert.strictEqual(dm77.MG.camY, 0);
      assert.strictEqual(dm77.MG.layerVis.size, 0);
      assert.strictEqual(dm77.MG.layerFreeze.size, 0);

      // visuals.js presets, CRT toggle, and mugenStudioOpen Studio controls (Stage Architect + Fight Director + Presets)
      p77.window.DayMugen = dm77;
      lex77.mgb.lib = dm77;
      lex77.mgb.on = true;
      lex77.mgb.demoId = "neon_rooftop";
      lex77.mgb.name = "demo:neon_rooftop";
      await dm77.loadChar(0, { id: "demo:synth_striker", name: dc0_77.name, def: dc0_77.defName, files: [{ rel: dc0_77.defName, blob: new Blob([dc0_77.defText]) }, { rel: dc0_77.airName, blob: new Blob([dc0_77.airText]) }, { rel: dc0_77.sffName, blob: new Blob([dc0_77.sffBytes]) }], config: { x: -64, flip: false, scale: 1, mode: "auto" } });
      await dm77.loadChar(1, { id: "demo:beat_breaker", name: dc1_77.name, def: dc1_77.defName, files: [{ rel: dc1_77.defName, blob: new Blob([dc1_77.defText]) }, { rel: dc1_77.airName, blob: new Blob([dc1_77.airText]) }, { rel: dc1_77.sffName, blob: new Blob([dc1_77.sffBytes]) }], config: { x: 64, flip: true, scale: 1, mode: "auto" } });

      await p77.mugenApplyScenePreset("crt_cab");
      assert.strictEqual(lex77.mgb.frame, "fit");
      assert.strictEqual(lex77.mgb.crt, true);
      assert.strictEqual(lex77.LS.get("ra_mgcrt"), true);
      assert.strictEqual(p77.document.body.classList.contains("mg-crt"), true);

      await p77.mugenApplyScenePreset("music_video");
      assert.strictEqual(lex77.mgb.frame, "ground");
      assert.strictEqual(lex77.mgb.sway, "high");
      assert.strictEqual(lex77.mgb.crt, false);

      await p77.mugenApplyScenePreset("architect");
      assert.strictEqual(lex77.mgb.sway, "off");
      assert.strictEqual(dm77.MG.guides.on, true);

      await p77.mugenApplyScenePreset("arcade_vs");
      assert.strictEqual(lex77.mgb.frame, "center");
      assert.strictEqual(dm77.MG.guides.on, false);
      assert.strictEqual(lex77.mgb.cast[0].enabled, true);
      assert.strictEqual(lex77.mgb.cast[1].enabled, true);

      // Mock DOM for mugenStudioOpen
      const dom77 = new Map();
      const mkDom77 = (id = "", tag = "DIV") => {
        const classes = new Set(), attrs = new Map(), children = [];
        let _html = "";
        const el = {
          tagName: tag, id, value: "0", textContent: "", title: "", hidden: false, disabled: false,
          dataset: {}, style: {}, children, parentElement: null,
          width: 320, height: 180,
          get innerHTML() { return _html; },
          set innerHTML(v) {
            _html = String(v);
            if (id === "mgs_layers_tbody") {
              children.length = 0;
              const rows = [..._html.matchAll(/<tr data-li="(\d+)"[\s\S]*?<\/tr>/g)];
              for (const rm of rows) {
                const li = rm[1];
                const tr = mkDom77("", "TR");
                tr.dataset = { li };
                for (const lact of ["vis", "frz", "solo"]) {
                  const b = mkDom77("", "BUTTON");
                  b.dataset = { lact, li };
                  b.closest = sel => sel === "button[data-lact]" ? b : sel === "tr[data-li]" ? tr : null;
                  tr.append(b);
                }
                tr.closest = sel => sel === "tr[data-li]" ? tr : null;
                children.push(tr);
              }
            }
          },
          classList: {
            add: c => classes.add(c), remove: c => classes.delete(c),
            toggle: (c, f) => (f === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : f ? classes.add(c) : classes.delete(c)),
            contains: c => classes.has(c),
          },
          setAttribute: (k, v) => attrs.set(k, String(v)),
          getAttribute: k => (k.startsWith("data-") && el.dataset[k.slice(5)] != null ? String(el.dataset[k.slice(5)]) : (attrs.get(k) ?? null)),
          append(...xs) { for (const x of xs) if (x && typeof x === "object") { x.parentElement = el; children.push(x); } },
          querySelectorAll(sel) {
            if (sel === "button[data-preset]") return children.filter(c => c.dataset?.preset);
            if (sel === "button[data-spd]") return children.filter(c => c.dataset?.spd);
            if (sel === "button[data-guide]") return children.filter(c => c.dataset?.guide);
            return [];
          },
          querySelector() { return null; },
          closest: sel => sel.startsWith("button[data-") ? el : null,
          getBoundingClientRect: () => ({ left: 0, top: 0, width: 320, height: 180 }),
          setPointerCapture() {},
          releasePointerCapture() {},
          click() { el.onclick?.({ target: el }); },
          getContext: () => makeMugenCv77().getContext("2d"),
        };
        return el;
      };
      p77.document.createElement = tag => mkDom77("", tag);
      const lookup77 = sel => {
        if (sel === "#mgs_layers tbody") sel = "#mgs_layers_tbody";
        if (!dom77.has(sel)) {
          const id = sel.replace(/^#/, "");
          const n = mkDom77(id, sel.includes("_pick") || sel.includes("_act") ? "SELECT" : "DIV");
          if (sel === "#mgs_presets") {
            for (const pid of ["arcade_vs", "crt_cab", "music_video", "architect"]) {
              const b = mkDom77("", "BUTTON"); b.dataset = { preset: pid }; b.closest = s => s === "button[data-preset]" ? b : null; n.append(b);
            }
          } else if (sel === "#mgs_speeds") {
            for (const spd of ["0.25", "0.5", "1", "2"]) {
              const b = mkDom77("", "BUTTON"); b.dataset = { spd }; b.closest = s => s === "button[data-spd]" ? b : null; n.append(b);
            }
          } else if (sel === "#mgs_guide_opts") {
            for (const gk of ["floor", "rails", "axis", "art", "layer"]) {
              const b = mkDom77("", "BUTTON"); b.dataset = { guide: gk }; b.closest = s => s === "button[data-guide]" ? b : null; n.append(b);
            }
          } else if (sel === "#mgs_prev") {
            n.parentElement = mkDom77("mgs_prev_screen", "DIV");
          }
          dom77.set(sel, n);
        }
        return dom77.get(sel);
      };
      p77.$ = lookup77;
      p77.document.querySelector = lookup77;
      p77.document.getElementById = id => lookup77("#" + id);
      let clipCopied77 = "";
      p77.navigator.clipboard = { writeText: async t => { clipCopied77 = t; } };

      p77.mugenStudioOpen();
      const studioHtml77 = lookup77("#setupBody").innerHTML;
      for (const expectedId of ['id="mgs_presets"', 'id="mgs_director"', 'id="mgs_arch"', 'id="mgs_layers"', 'id="mgs_def"', 'id="mgs_cast"', 'id="mgs_c0_pick"', 'id="mgs_c1_on"', 'id="mgs_frame"']) {
        assert(studioHtml77.includes(expectedId), `Studio renders ${expectedId}`);
      }
      assert(lookup77("#mgs_frame").children.some(b => b.dataset?.frame === "fit"), "Studio builds Fit All button in #mgs_frame");
      assert(lookup77("#mgs_def").textContent.includes("[Camera]") && lookup77("#mgs_def").textContent.includes("[StageInfo]"), "Studio #mgs_def displays snippet");

      // Director + CRT + Stage Architect Studio buttons
      lookup77("#mgs_crt").click();
      assert.strictEqual(lex77.mgb.crt, true);
      const x0BeforeSwap = lex77.mgb.cast[0].x, x1BeforeSwap = lex77.mgb.cast[1].x;
      const flip0BeforeSwap = lex77.mgb.cast[0].flip, flip1BeforeSwap = lex77.mgb.cast[1].flip;
      lookup77("#mgs_dir_swap").click();
      assert.strictEqual(lex77.mgb.cast[0].x, x1BeforeSwap);
      assert.strictEqual(lex77.mgb.cast[1].x, x0BeforeSwap);
      assert.strictEqual(lex77.mgb.cast[0].flip, !flip0BeforeSwap);
      assert.strictEqual(lex77.mgb.cast[1].flip, !flip1BeforeSwap);
      lookup77("#mgs_dir_flash").click();
      assert(lookup77("#mgs_prev").classList.contains("mgs_superflash"), "SUPER FLASH adds mgs_superflash");
      lookup77("#mgs_dir_clash").click();
      assert(dm77.charState()[0].actNo !== 0 || dm77.charState()[1].actNo !== 0, "CLASH triggers fighter reaction");

      lookup77("#mgs_pause").click();
      assert.strictEqual(dm77.MG.paused, true);
      const stTickBefore = dm77.MG.tick;
      lookup77("#mgs_stepf").click();
      assert.strictEqual(dm77.MG.tick, stTickBefore + 1);
      const spdHalfBtn = lookup77("#mgs_speeds").querySelectorAll("button[data-spd]").find(b => b.dataset.spd === "0.5");
      lookup77("#mgs_speeds").onclick({ target: spdHalfBtn });
      assert.strictEqual(dm77.MG.speed, 0.5);
      lookup77("#mgs_camy").oninput({ target: { value: "-20" } });
      assert.strictEqual(lex77.mgb.camY, -20);
      assert.strictEqual(dm77.MG.camY, -20);
      lookup77("#mgs_guides").click();
      assert.strictEqual(dm77.MG.guides.on, true);
      const railsBtn = lookup77("#mgs_guide_opts").querySelectorAll("button[data-guide]").find(b => b.dataset.guide === "rails");
      lookup77("#mgs_guide_opts").onclick({ target: railsBtn });
      assert.strictEqual(dm77.MG.guides.rails, false);

      // #mgs_layers Ctrl buttons (vis / frz / solo) + #mgs_all_layers + #mgs_arch_reset + #mgs_def_copy
      const tb77 = lookup77("#mgs_layers_tbody");
      assert(tb77.children.length === 3, "layers table rendered 3 stage element rows");
      tb77.onclick({ target: tb77.children[0].children[0] }); // vis toggle on row 0
      assert.strictEqual(dm77.layers()[0].hidden, true);
      tb77.onclick({ target: tb77.children[0].children[1] }); // frz toggle on row 0
      assert.strictEqual(dm77.layers()[0].frozen, true);
      tb77.onclick({ target: tb77.children[1].children[2] }); // solo toggle on row 1
      assert.strictEqual(dm77.layers()[1].solo, true);
      lookup77("#mgs_all_layers").click();
      assert.strictEqual(dm77.MG.soloIdx, -1);
      assert.strictEqual(dm77.layers()[0].hidden, false);
      assert.strictEqual(dm77.layers()[0].frozen, false);
      await lookup77("#mgs_def_copy").onclick();
      assert(clipCopied77.includes("zoffset = 200"));
      lookup77("#mgs_arch_reset").click();
      assert.strictEqual(dm77.MG.paused, false);
      assert.strictEqual(dm77.MG.guides.on, false);
      assert.strictEqual(lex77.mgb.camY, 0);

      // #mgs_prev drag pans camX and tap triggers character reaction
      const pvEl = lookup77("#mgs_prev");
      pvEl.onpointerdown({ button: 0, pointerId: 1, clientX: 100 });
      pvEl.onpointermove({ pointerId: 1, clientX: 160 });
      pvEl.onpointerup({ pointerId: 1, clientX: 160 });
      assert(typeof lex77.mgb.camX === "number" && lex77.mgb.camX !== 0, "horizontal drag on #mgs_prev pans camX");
      pvEl.onpointerdown({ button: 0, pointerId: 2, clientX: 40 });
      pvEl.onpointerup({ pointerId: 2, clientX: 40 });
      assert(dm77.charState()[0].actNo !== 0, "left tap on #mgs_prev triggers P1 reaction");

      lookup77("#cl").click();
      p77.closeSetupModal();
    } finally {
      try { dm77?.freeChars?.(); dm77?.free?.(); } catch {}
      try { p77.stepPlay?.(false); p77.showWin?.("stp", false); } catch {}
      try { p77.resetBonusCleanup?.(null); p77.closeSetupModal?.(); p77.mugenSetCrt?.(false, true); } catch {}
      lex77.mgb.lib = origMgbLib77;
      lex77.mgb.on = false; lex77.mgb.demoId = ""; lex77.mgb.name = ""; lex77.mgb.scenePreset = "";
      lex77.mgb.cast = lex77.MUGEN_DEFAULT_CAST.map(s => ({ ...s }));
      p77.$ = origQS77; p77.document.querySelector = origDocQS77; p77.document.getElementById = origGetId77;
      p77.document.createElement = origCreate77;
      p77.showMenu = origShowMenu77; p77.performance.now = origPerfNow77; p77.kvDb = origKv77;
      stpCv77.getContext = origStpGetCtx77;
      for (const k of [
        ...freshKeys77, "ra_stpdown", "ra_stpc", "ra_stpj", "ra_stpmsd", "ra_stpfeet", "ra_stpskin",
        "ra_mgframe", "ra_mgvoff", "ra_mgsway", "ra_mgbright"
      ]) {
        p77.localStorage.removeItem(k);
      }
    }
  }

  // Pass 78: M.U.G.E.N. Real-Asset Engine Fixes, Hitboxes, .snd WAV Bank, Portraits, Swatches, Motifs, Smart Drop & 4-Tab Modern Studio
  {
    const p78 = makeBrowserContext();
    const loader78 = readJs("boot-loader.js");
    const mods78 = ["sing-pitch.js", ...[...loader78.matchAll(/"\/src\/js\/([^"]+)"/g)].map(m => m[1])];
    for (const m of mods78) vm.runInContext(readJs(m), p78, { filename: m });

    const lex78 = getLex(p78, ["mgb", "LS", "MUGEN_DEMO_CHARS", "MUGEN_DEFAULT_CAST"]);
    const mugenCode78 = fs.readFileSync(path.join(ROOT, "vendor", "stepgen-mugen.js"), "utf8");
    const drawn78 = { rects: [], texts: [], images: [], putImages: [] };
    let omitMeasure78 = false;
    const mkCv78 = () => {
      const cv = {
        width: 640, height: 360,
        classList: { toggle() {} },
        setAttribute() {},
        toDataURL: () => "data:image/png;base64,iVBORw0KGgo=",
        getContext: () => ({
          canvas: cv, imageSmoothingEnabled: false, globalCompositeOperation: "source-over", globalAlpha: 1, filter: "none",
          fillStyle: "#000", strokeStyle: "#fff", lineWidth: 1, font: "", textBaseline: "top", textAlign: "left",
          save() {}, restore() {}, scale() {}, translate() {}, setTransform() {}, clearRect() {},
          fillRect(x, y, w, h) { drawn78.rects.push({ kind: "fill", col: this.fillStyle, x, y, w, h }); },
          strokeRect(x, y, w, h) { drawn78.rects.push({ kind: "stroke", col: this.strokeStyle, x, y, w, h }); },
          drawImage(img, ...args) { drawn78.images.push({ img, args }); },
          beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, roundRect() {},
          stroke() {}, ellipse() {}, fill() {}, rect() {}, clip() {}, setLineDash() {},
          fillText(t) { drawn78.texts.push(String(t)); },
          strokeText() {},
          putImageData(id) { drawn78.putImages.push(id); },
          createLinearGradient: () => ({ addColorStop() {} }),
          ...(omitMeasure78 ? {} : { measureText: t => ({ width: String(t).length * 6 }) }),
        }),
      };
      return cv;
    };
    let mNow78 = 12000;
    const mWin78 = {
      Math, Number, String, Boolean, Array, Object, Set, Map, WeakMap, RegExp, Date, JSON, URL, Error, Promise,
      Uint8Array, Int32Array, Float32Array, Float64Array, Uint8ClampedArray, DataView, TextDecoder, TextEncoder, Blob,
      Response: typeof Response !== "undefined" ? Response : undefined,
      isFinite, parseFloat, parseInt, decodeURIComponent, encodeURIComponent, setTimeout, clearTimeout,
      innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1,
      performance: { now: () => mNow78 },
      ImageData: class { constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); } },
      matchMedia: () => ({ matches: false }),
      document: {
        body: { classList: { contains: () => false, toggle() {}, add() {}, remove() {} } },
        documentElement: { classList: { toggle() {}, contains: () => false } },
        head: { appendChild() {} },
        getElementById: () => null,
        querySelector: () => null,
        createElement: tag => tag === "canvas" ? mkCv78() : { textContent: "", style: {} },
      },
    };
    mWin78.window = mWin78; mWin78.self = mWin78;
    vm.createContext(mWin78);
    vm.runInContext(mugenCode78, mWin78, { filename: "stepgen-mugen.js" });
    const dm78 = mWin78.DayMugen;

    const origKv78 = p78.kvDb, origMgbLib78 = lex78.mgb.lib, origQS78 = p78.$, origDocQS78 = p78.document.querySelector,
      origGetId78 = p78.document.getElementById, origCreate78 = p78.document.createElement;
    const mkWav78 = (nSamp = 8) => {
      const u = new Uint8Array(44 + nSamp * 2), dv = new DataView(u.buffer);
      "RIFF".split("").forEach((c, i) => u[i] = c.charCodeAt(0));
      dv.setUint32(4, 36 + nSamp * 2, true);
      "WAVEfmt ".split("").forEach((c, i) => u[8 + i] = c.charCodeAt(0));
      dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
      dv.setUint32(24, 22050, true); dv.setUint32(28, 44100, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
      "data".split("").forEach((c, i) => u[36 + i] = c.charCodeAt(0));
      dv.setUint32(40, nSamp * 2, true);
      return u;
    };
    const mkSnd78 = items => {
      let off = 24;
      const chunks = items.map(it => {
        const start = off, nextOff = start + 16 + it.data.length;
        off = nextOff;
        return { start, nextOff, g: it.g, n: it.n, data: it.data };
      });
      const out = new Uint8Array(off), dv = new DataView(out.buffer);
      "ElecbyteSnd\0".split("").forEach((c, i) => out[i] = c.charCodeAt(0));
      out[15] = 1; dv.setUint32(16, chunks.length, true); dv.setUint32(20, 24, true);
      chunks.forEach((c, i) => {
        dv.setUint32(c.start, i + 1 < chunks.length ? c.nextOff : 0, true);
        dv.setUint32(c.start + 4, c.data.length, true);
        dv.setInt32(c.start + 8, c.g, true);
        dv.setInt32(c.start + 12, c.n, true);
        out.set(c.data, c.start + 16);
      });
      return out;
    };
    const mkPal78 = (r, g, b) => {
      const p = new Uint8Array(1024);
      p[3] = 255; p[4] = r; p[5] = g; p[6] = b; p[7] = 255;
      p[8] = b; p[9] = r; p[10] = g; p[11] = 255;
      return p;
    };
    const mkPcxCharSffV1 = (p1, p2) => {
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
      const ownRgb = new Uint8Array(768); ownRgb[3] = 90; ownRgb[4] = 80; ownRgb[5] = 70;
      const sprites = [
        { g: 0, n: 0, pc: mkPcx(12, 18, 1, p1), shared: 0 },
        { g: 9000, n: 0, pc: mkPcx(16, 16, 1, null), shared: 1 },
        { g: 9000, n: 1, pc: mkPcx(20, 20, 1, ownRgb), shared: 0 },
      ];
      let off = 512;
      const total = 512 + sprites.reduce((a, sp) => a + 32 + sp.pc.length, 0);
      const sff = new Uint8Array(total), dv = new DataView(sff.buffer);
      "ElecbyteSpr\0".split("").forEach((c, i) => sff[i] = c.charCodeAt(0));
      sff[15] = 1; dv.setUint32(20, sprites.length, true); dv.setUint32(24, 512, true);
      sprites.forEach((sp, idx) => {
        const nextOff = idx + 1 < sprites.length ? off + 32 + sp.pc.length : 0;
        dv.setUint32(off, nextOff, true);
        dv.setUint32(off + 4, sp.pc.length, true);
        dv.setInt16(off + 8, 8, true); dv.setInt16(off + 10, sp.g === 0 ? 18 : 0, true);
        dv.setUint16(off + 12, sp.g, true); dv.setUint16(off + 14, sp.n, true);
        sff[off + 18] = sp.shared;
        sff.set(sp.pc, off + 32);
        off += 32 + sp.pc.length;
      });
      const mkAct = rgb => {
        const a = new Uint8Array(768);
        for (let i = 0; i < 256; i++) { const o = (255 - i) * 3; a[o] = rgb[i * 3]; a[o + 1] = rgb[i * 3 + 1]; a[o + 2] = rgb[i * 3 + 2]; }
        return a;
      };
      return { sff, act1: mkAct(p1), act2: mkAct(p2) };
    };

    try {
      // 1. DayMugen: BOM + mgSprCands + 720p localcoord/X-spacing + SFF v2 pal filtering + SFF v1 9000,0 sharedPal vs 9000,1
      const stPal78 = mkPal78(40, 160, 240);
      const stSff78 = p78.mugenBuildSffV2([stPal78], [{ g: 0, n: 0, w: 64, h: 48, ax: 32, ay: 48, pixels: new Uint8Array(64 * 48).fill(1) }]);
      const stDefBom = "\uFEFF[Info]\nname = \"HD Arena\"\n[Camera]\nstartx = 0\nboundleft = -320\nboundright = 320\n[StageInfo]\nzoffset = 600\nlocalcoord = 1280, 720\n[BGdef]\nspr = ./stages/hd.sff\n[BG floor]\ntype = normal\nspriteno = 0,0\nstart = 0, 500\n";
      dm78.FILES.set("hd/hd.def", new Blob([stDefBom], { type: "text/plain" }));
      dm78.FILES.set("hd/hd.sff", new Blob([stSff78], { type: "application/octet-stream" }));
      dm78.MG.list = [{ id: "hd", folder: "hd", def: "hd.def", name: "HD Arena" }];
      dm78.MG.listed = true; dm78.MG.pick = "hd";
      const hdLoad = await dm78.load("hd");
      assert(hdLoad && hdLoad.ok && hdLoad.name === "HD Arena", "BOM stripped in stage def and ./stages/ resolved");

      // SFF v2 char (320x240) with 2 group-1 palettes + portrait 9000,1 using non-group-1 palette + .snd + .air hitboxes
      const pV2_1 = mkPal78(10, 220, 250), pV2_2 = mkPal78(250, 90, 40), pV2_Port = mkPal78(140, 240, 80);
      const mkV2WithPalMeta = () => {
        const hdr = new Uint8Array(512), dv = new DataView(hdr.buffer);
        "ElecbyteSpr\0".split("").forEach((c, i) => hdr[i] = c.charCodeAt(0));
        hdr[15] = 2; hdr[17] = 1;
        const sprSpecs = [
          { g: 0, n: 0, w: 20, h: 40, ax: 10, ay: 40, pal: 0, px: new Uint8Array(800).fill(1) },
          { g: 200, n: 0, w: 20, h: 40, ax: 10, ay: 40, pal: 0, px: new Uint8Array(800).fill(1) },
          { g: 9000, n: 0, w: 24, h: 24, ax: 0, ay: 0, pal: 0, px: new Uint8Array(576).fill(1) },
          { g: 9000, n: 1, w: 32, h: 32, ax: 0, ay: 0, pal: 2, px: new Uint8Array(1024).fill(1) },
        ];
        const palList = [{ g: 1, n: 1, b: pV2_1 }, { g: 1, n: 2, b: pV2_2 }, { g: 9000, n: 1, b: pV2_Port }];
        const sprOff = 512, palOff = sprOff + sprSpecs.length * 28, ldataOff = palOff + palList.length * 16;
        const sprData = [], palData = [];
        let lPos = 0, pPos = 0;
        const tdataOffStart = ldataOff;
        let lTotal = 0;
        for (const s of sprSpecs) lTotal += 4 + s.px.length;
        const palStartInAll = tdataOffStart + lTotal;
        const palChunks = palList.map(p => { const cur = pPos; pPos += 1024; palData.push(p.b); return { g: p.g, n: p.n, cur }; });
        const totalSize = palStartInAll + pPos;
        const out = new Uint8Array(totalSize), odv = new DataView(out.buffer);
        out.set(hdr, 0);
        odv.setUint32(36, sprOff, true); odv.setUint32(40, sprSpecs.length, true);
        odv.setUint32(44, palOff, true); odv.setUint32(48, palList.length, true);
        odv.setUint32(52, ldataOff, true); odv.setUint32(56, lTotal, true);
        odv.setUint32(60, palStartInAll, true); odv.setUint32(64, pPos, true);
        lPos = 0;
        sprSpecs.forEach((s, i) => {
          const no = sprOff + i * 28;
          odv.setUint16(no, s.g, true); odv.setUint16(no + 2, s.n, true);
          odv.setUint16(no + 4, s.w, true); odv.setUint16(no + 6, s.h, true);
          odv.setInt16(no + 8, s.ax, true); odv.setInt16(no + 10, s.ay, true);
          odv.setUint16(no + 12, i, true); out[no + 14] = 0; out[no + 15] = 8;
          odv.setUint32(no + 16, lPos, true); odv.setUint32(no + 20, 4 + s.px.length, true);
          odv.setUint16(no + 24, s.pal, true);
          const dAbs = ldataOff + lPos;
          odv.setUint32(dAbs, s.px.length, true);
          out.set(s.px, dAbs + 4);
          lPos += 4 + s.px.length;
        });
        palChunks.forEach((p, i) => {
          const po = palOff + i * 16;
          odv.setUint16(po, p.g, true); odv.setUint16(po + 2, p.n, true);
          odv.setUint16(po + 4, 256, true); odv.setUint16(po + 6, i, true);
          odv.setUint32(po + 8, p.cur, true); odv.setUint32(po + 12, 1024, true);
          out.set(palList[i].b, palStartInAll + p.cur);
        });
        return out;
      };
      const snd78 = mkSnd78([
        { g: 0, n: 0, data: mkWav78(8) },
        { g: 99, n: 99, data: new Uint8Array([1, 2, 3, 4, 5, 6]) }, // invalid RIFF skipped
        { g: 195, n: 0, data: mkWav78(12) },
      ]);
      const decW = [];
      const decSnd = dm78.decodeSnd(snd78, decW);
      assert.strictEqual(decSnd.count, 2, "decodeSnd decodes 2 valid RIFF entries and skips non-RIFF");
      assert(decW.some(w => w.includes("not RIFF")), "non-RIFF emits warning");
      const overW = [];
      assert.strictEqual(dm78.decodeSnd({ length: 33 * 1024 * 1024 }, overW).count, 0, "decodeSnd enforces <=32MB cap cleanly");

      const cDefV2 = '\uFEFF[Info]\nname="SD Hero"\nlocalcoord=320,240\npal.defaults=2,1\n[Files]\nsprite=./chars/hero.sff\nanim=hero.air\nsound=hero.snd\n';
      const cAirV2 = '[Begin Action 0]\nClsn2Default: 1\nClsn2[0] = -12, -50, 12, 0\n0,0, 0,0, 6\nClsn1: 1\nClsn1[0] = 6, -38, 28, -18\n0,0, 0,0, 6\n0,0, 0,0, 6\n[Begin Action 200]\nClsn2Default: 1\nClsn2[0] = -10, -45, 10, 0\nClsn1: 1\nClsn1[0] = 8, -42, 30, -22\n200,0, 0,0, 8\n';
      const ch0_78 = await dm78.loadChar(0, {
        id: "sd_hero", name: "SD Hero", def: "sd.def",
        files: [
          { rel: "sd.def", blob: new Blob([cDefV2]) },
          { rel: "hero.air", blob: new Blob([cAirV2]) },
          { rel: "hero.sff", blob: new Blob([mkV2WithPalMeta()]) },
          { rel: "hero.snd", blob: new Blob([snd78]) },
        ],
        config: { x: -64, flip: false, scale: 1, mode: "auto", palIdx: 0 }
      });
      assert(ch0_78 && ch0_78.ok, "BOM char loaded with ./chars/ normalized sff path");
      assert.strictEqual(ch0_78.palettes.length, 2, "SFF v2 filters palettes to group 1 only (excluded 9000,1)");
      assert.strictEqual(dm78.charState()[0].sndCount, 2);
      assert.strictEqual(dm78.charState()[0].hasHitboxes, true);
      assert.strictEqual(dm78.charSndForRole(0, "attack").key, "0,0");
      assert.strictEqual(dm78.charSndForRole(0, "taunt").key, "195,0");
      assert(dm78.charSndWav(0, 195, 0) instanceof Uint8Array);
      assert.strictEqual(dm78.charSndList(0).length, 2);

      // Clsn1 one-frame override vs Clsn2Default persistence
      const act0 = ch0_78.actions.get(0);
      assert.strictEqual(act0.frames[0].clsn1.length, 0);
      assert.strictEqual(act0.frames[1].clsn1.length, 1);
      assert.strictEqual(act0.frames[2].clsn1.length, 0, "per-frame Clsn1 clears on next frame");
      assert.strictEqual(act0.frames[2].clsn2.length, 1, "Clsn2Default persists across frames");

      // SFF v2 9000,1 portrait preserves own palette even when body palIdx swaps
      const portSm = dm78.charPortrait(0, { size: "small" });
      drawn78.images.length = 0; drawn78.putImages.length = 0;
      const portLg = dm78.charPortrait(0, { size: "large" });
      assert.strictEqual(portSm.source, "9000,0");
      assert.strictEqual(portLg.source, "9000,1");
      assert(dm78.charPaletteSwatches(0).length === 2 && /^#[0-9a-f]{6}$/i.test(dm78.charPaletteSwatches(0)[0]));
      const srcPortBefore = drawn78.images.at(-1).img;
      dm78.setCharSlot(0, { palIdx: 1 });
      drawn78.putImages.length = 0;
      const portLgP1 = dm78.charPortrait(0, { size: "large", palIdx: 1 });
      assert.strictEqual(portLgP1.source, "9000,1");
      assert.strictEqual(drawn78.images.at(-1).img, srcPortBefore, "SFF v2 9000,1 reuses base non-group-1 palette canvas");
      assert.strictEqual(drawn78.putImages.length, 0, "SFF v2 9000,1 does not rebuild an alt palette");

      // Load 1280x720 SFF v2 fighter P2 + test M.U.G.E.N. 1.0 cross-res scaling (st.W / localcoord[0], like real Elecbyte kfm720 4x)
      const hdHeroSff = p78.mugenBuildSffV2([pV2_1, pV2_2], [{ g: 0, n: 0, w: 80, h: 160, ax: 40, ay: 160, pixels: new Uint8Array(80 * 160).fill(1) }]);
      await dm78.loadChar(1, {
        id: "hd_hero", name: "HD Hero", def: "hd.def",
        files: [
          { rel: "hd.def", blob: new Blob(['[Info]\nname="HD Hero"\nlocalcoord=1280,720\n[Files]\nsprite=h.sff\nanim=h.air\n']) },
          { rel: "h.air", blob: new Blob(['[Begin Action 0]\n0,0, 0,0, 8\n']) },
          { rel: "h.sff", blob: new Blob([hdHeroSff]) },
        ],
        config: { x: 64, flip: true, scale: 1, mode: "auto" }
      });
      assert.strictEqual(dm78.charPortrait(1, { size: "small" }).source, "idle-bust", "portrait falls back to idle-bust when 9000 sprites absent");

      const mCv78 = mkCv78(); mCv78.width = 1280; mCv78.height = 800;
      const mCtx78 = mCv78.getContext("2d");
      dm78.MG.blit = null;
      dm78.setGuides({ on: false, hitboxes: true });
      dm78.triggerChar(0, "attack");
      drawn78.rects.length = 0;
      dm78.paint(mCtx78, 1280, 800, mNow78 += 50, { bass: 0.4, playing: true });
      const csCross = dm78.charState();
      assert.strictEqual(dm78.MG.blit.smooth, 0, "hitboxes + cross-res characters keep MG.blit.smooth === 0");
      assert(csCross[0].clsn1Count === 1 && csCross[0].clsn2Count === 1);
      assert(Math.abs(csCross[0].lastRect.h - csCross[1].lastRect.h) < 1, "320x240 (40px) vs 1280x720 (160px) scale via st.W / localcoord[0] to same CSS height");
      assert(csCross[1].lastRect.footX - csCross[0].lastRect.footX > 500, "1280-wide stage scales ch.x separation via st.W / 320");
      assert(drawn78.rects.some(r => r.col === "#ff3b5c") && drawn78.rects.some(r => r.col === "#38b6ff"), "hitboxes draw Clsn1 red and Clsn2 blue");

      // standalone drawCharOn respects hitboxes guide
      drawn78.rects.length = 0;
      dm78.drawCharOn(0, mCtx78, 300, 500, 140, { now: mNow78 });
      assert(drawn78.rects.some(r => r.col === "#ff3b5c"), "drawCharOn renders hitboxes when MG.guides.hitboxes is on");

      // SFF v1 9000,0 sharedPal vs 9000,1 own palette check
      const p1Rgb = new Uint8Array(768); p1Rgb[3] = 20; p1Rgb[4] = 200; p1Rgb[5] = 250;
      const p2Rgb = new Uint8Array(768); p2Rgb[3] = 250; p2Rgb[4] = 40; p2Rgb[5] = 80;
      const v1Data = mkPcxCharSffV1(p1Rgb, p2Rgb);
      await dm78.loadChar(0, {
        id: "v1port", name: "V1 Port", def: "v1.def",
        files: [
          { rel: "v1.def", blob: new Blob(['[Info]\nname="V1 Port"\n[Files]\nsprite=v1.sff\nanim=v1.air\npal1=p1.act\npal2=p2.act\n']) },
          { rel: "v1.air", blob: new Blob(['[Begin Action 0]\n0,0, 0,0, 8\n']) },
          { rel: "v1.sff", blob: new Blob([v1Data.sff]) },
          { rel: "p1.act", blob: new Blob([v1Data.act1]) },
          { rel: "p2.act", blob: new Blob([v1Data.act2]) },
        ],
        config: { palIdx: 0 }
      });
      drawn78.images.length = 0; drawn78.putImages.length = 0;
      dm78.charPortrait(0, { size: "small", palIdx: 0 });
      const smCv0 = drawn78.images.at(-1).img;
      dm78.charPortrait(0, { size: "small", palIdx: 1 });
      const smCv1 = drawn78.images.at(-1).img;
      assert.notStrictEqual(smCv0, smCv1, "SFF v1 9000,0 builds swapped palette canvas when palIdx changes");
      assert(drawn78.putImages.length >= 1 && drawn78.putImages.at(-1).data[0] === 250 && drawn78.putImages.at(-1).data[1] === 40);
      drawn78.putImages.length = 0;
      dm78.charPortrait(0, { size: "large", palIdx: 0 });
      const lgV1Cv0 = drawn78.images.at(-1).img;
      dm78.charPortrait(0, { size: "large", palIdx: 1 });
      const lgV1Cv1 = drawn78.images.at(-1).img;
      assert.strictEqual(lgV1Cv0, lgV1Cv1, "SFF v1 9000,1 keeps own non-shared palette");
      assert.strictEqual(drawn78.putImages.length, 0);

      // parseMotif + Fight HUD styles (off, cps2, cyber, broadcast, custom) without measureText
      const mDef = '[Info]\nname="Cyber Mot"\nauthor="V"\nlocalcoord=640,480\n[Files]\nsff=FIGHT.SFF\nsnd=FIGHT.SND\n';
      const mSff = p78.mugenBuildSffV2([mkPal78(60, 230, 255)], [{ g: 0, n: 0, w: 32, h: 16, ax: 0, ay: 0, pixels: new Uint8Array(512).fill(1) }]);
      const motifRes = await dm78.parseMotif({
        def: "data/fight.def",
        files: [
          { rel: "data/fight.def", blob: new Blob([mDef]) },
          { rel: "data/fight.sff", blob: new Blob([mSff]) },
          { rel: "data/fight.snd", blob: new Blob([snd78]) },
        ],
      });
      assert(motifRes && motifRes.ok && motifRes.spriteCount === 1 && motifRes.sndCount === 2, "parseMotif reads case-insensitive sff & snd");
      assert(motifRes.accentColors.length >= 1 && motifRes.previewSprites.length === 1);
      dm78.setMotifData(motifRes);
      dm78.setGuides({ on: false, hitboxes: false });
      omitMeasure78 = true;
      for (const style of ["cps2", "cyber", "broadcast", "custom", "off"]) {
        dm78.MG.blit = null;
        dm78.setMotifStyle(style);
        assert.strictEqual(dm78.getMotifState().style, style);
        drawn78.texts.length = 0;
        dm78.paint(mCtx78, 1280, 800, mNow78 += 40, { bass: 0.7, playing: true });
        assert.strictEqual(dm78.MG.blit.smooth, 0, `${style} Fight HUD keeps MG.blit.smooth === 0`);
      }

      // 2. visuals.js: mugenDemoChar 9000,0 + Clsn, mugenCharAdd [SceneDef] skip, motif archive, smart drop routing, 4-tab Studio DOM
      for (const dcid of ["synth_striker", "beat_breaker"]) {
        const dc = p78.mugenDemoChar(dcid);
        assert(dc.airText.includes("Clsn2Default:") && dc.airText.includes("Clsn1:"), `${dcid} air includes hitboxes`);
        const decDc = await dm78.loadChar(0, {
          id: "dc:" + dcid, name: dc.name, def: dc.defName,
          files: [{ rel: dc.defName, blob: new Blob([dc.defText]) }, { rel: dc.airName, blob: new Blob([dc.airText]) }, { rel: dc.sffName, blob: new Blob([dc.sffBytes]) }],
        });
        assert(decDc && decDc.sprites.has("9000,0") && decDc.hasHitboxes, `${dcid} ships 9000,0 portrait & hitboxes`);
      }

      const kv78 = new Map(), dom78 = new Map();
      p78.kvDb = async (op, k, v) => op === "get" ? (kv78.get(k) ?? null) : op === "put" ? (kv78.set(k, v), true) : op === "del" ? (kv78.delete(k), true) : null;
      p78.window.DayMugen = dm78; lex78.mgb.lib = dm78; lex78.mgb.on = true; lex78.mgb.demoId = "neon_rooftop"; lex78.mgb.name = "demo:neon_rooftop";

      const mkDom78 = (id = "", tag = "DIV") => {
        const classes = new Set(), attrs = new Map(), children = [];
        let _html = "";
        const el = {
          tagName: tag, id, value: "", textContent: "", title: "", hidden: false, disabled: false,
          dataset: {}, style: {}, children, parentElement: null, width: 640, height: 360,
          get innerHTML() { return _html; },
          set innerHTML(v) {
            _html = String(v);
            if (id === "mgs_tabs") {
              children.length = 0;
              for (const tm of _html.matchAll(/data-tab="([^"]+)"/g)) {
                const tb = mkDom78("", "BUTTON"); tb.dataset = { tab: tm[1] }; tb.closest = s => s === "button[data-tab]" ? tb : null; children.push(tb);
              }
            }
          },
          classList: { add: c => classes.add(c), remove: c => classes.delete(c), toggle: (c, f) => (f === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : f ? classes.add(c) : classes.delete(c)), contains: c => classes.has(c) },
          setAttribute: (k, v) => { attrs.set(k, String(v)); if (k.startsWith("data-")) el.dataset[k.slice(5)] = String(v); },
          getAttribute: k => attrs.get(k) ?? null,
          removeAttribute: k => attrs.delete(k),
          append(...xs) { for (const x of xs) if (x && typeof x === "object") { x.parentElement = el; children.push(x); } },
          querySelectorAll(sel) {
            if (sel === "button[data-tab]") return children.filter(c => c.dataset?.tab);
            if (sel === ".mgs_panel") return children.filter(c => c.dataset?.panel);
            if (sel === "button[data-preset]") return children.filter(c => c.dataset?.preset);
            if (sel === "button[data-spd]") return children.filter(c => c.dataset?.spd);
            if (sel === "button[data-guide]") return children.filter(c => c.dataset?.guide);
            return [];
          },
          querySelector() { return null; },
          closest: s => s.startsWith("button[data-") ? el : null,
          getBoundingClientRect: () => ({ left: 0, top: 0, width: 640, height: 360 }),
          setPointerCapture() {}, releasePointerCapture() {},
          click() { el.onclick?.({ target: el }); },
          getContext: () => mkCv78().getContext("2d"),
        };
        return el;
      };
      p78.document.createElement = tag => mkDom78("", tag);
      const lookup78 = sel => {
        if (sel === "#mgs_layers tbody") sel = "#mgs_layers_tbody";
        if (!dom78.has(sel)) {
          const id = sel.replace(/^#/, "");
          const n = mkDom78(id, sel.includes("_pick") || sel.includes("_act") ? "SELECT" : "DIV");
          if (sel === "#mgs_tabs") {
            for (const tid of ["stage", "fighters", "camera", "architect"]) {
              const b = mkDom78("", "BUTTON"); b.dataset = { tab: tid }; b.closest = s => s === "button[data-tab]" ? b : null; n.append(b);
            }
          } else if (sel === "#mgs_wrap") {
            for (const pid of ["stage", "fighters", "camera", "architect"]) {
              const p = mkDom78("", "SECTION"); p.dataset = { panel: pid }; p.hidden = pid !== "stage"; n.append(p);
            }
          } else if (sel === "#mgs_presets") {
            for (const pid of ["arcade_vs", "crt_cab", "music_video", "architect"]) {
              const b = mkDom78("", "BUTTON"); b.dataset = { preset: pid }; b.closest = s => s === "button[data-preset]" ? b : null; n.append(b);
            }
          } else if (sel === "#mgs_speeds") {
            for (const sp of ["0.25", "0.5", "1", "2"]) {
              const b = mkDom78("", "BUTTON"); b.dataset = { spd: sp }; b.closest = s => s === "button[data-spd]" ? b : null; n.append(b);
            }
          } else if (sel === "#mgs_guide_opts") {
            for (const gk of ["floor", "rails", "axis", "art", "hitboxes"]) {
              const b = mkDom78("", "BUTTON"); b.dataset = { guide: gk }; b.closest = s => s === "button[data-guide]" ? b : null; n.append(b);
            }
          } else if (sel === "#mgs_prev") n.parentElement = mkDom78("mgs_prev_vp", "DIV");
          dom78.set(sel, n);
        }
        return dom78.get(sel);
      };
      p78.$ = lookup78; p78.document.querySelector = lookup78; p78.document.getElementById = id => lookup78("#" + id);

      // mugenCharAdd skips [SceneDef] intro.def and finds real character .def
      const sceneDefZip = p78.wszBuildZip([
        { name: "kfm/intro.def", data: "[SceneDef]\nspr = intro.sff\n[Scene 0]\n" },
        { name: "kfm/kfm.def", data: '[Info]\nname="Real KFM"\n[Files]\ncmd=kfm.cmd\ncns=kfm.cns\nsprite=kfm.sff\nanim=kfm.air\n' },
        { name: "kfm/kfm.air", data: "[Begin Action 0]\n0,0, 0,0, 8\n" },
        { name: "kfm/kfm.sff", data: v1Data.sff },
      ]);
      const charZipRes = await p78.mugenImportDropFiles([Object.assign(new Blob([sceneDefZip]), { name: "SceneTest.zip", arrayBuffer: async () => sceneDefZip.buffer.slice(sceneDefZip.byteOffset, sceneDefZip.byteOffset + sceneDefZip.byteLength) })], 0);
      assert(charZipRes && charZipRes.ok && kv78.has("mugenchar:" + charZipRes.name), "smart drop routes fighter zip & skips [SceneDef]");
      await p78.mugenCharDelete(charZipRes.name);

      // Smart drop routes motif zip -> mugenMotifAddZip
      const motifZip = p78.wszBuildZip([
        { name: "myhud/fight.def", data: '[Info]\nname="ZipMotif"\n[Files]\nsff=fight.sff\nsnd=fight.snd\n[Lifebar]\n' },
        { name: "myhud/fight.sff", data: mSff },
        { name: "myhud/fight.snd", data: snd78 },
      ]);
      const motDropRes = await p78.mugenImportDropFiles([Object.assign(new Blob([motifZip]), { name: "MyMotif.zip", arrayBuffer: async () => motifZip.buffer.slice(motifZip.byteOffset, motifZip.byteOffset + motifZip.byteLength) })], 0);
      assert(motDropRes && motDropRes.ok && kv78.has("mugenmotif:" + motDropRes.name) && lex78.mgb.motifStyle === "custom");

      // Smart drop routes stage zip -> mugenAddZip
      const stDropZip = p78.wszBuildZip([
        { name: "myst/st.def", data: '[Info]\nname="ZipStage"\n[Camera]\nboundleft=-120\nboundright=120\n[StageInfo]\nzoffset=200\nlocalcoord=320,240\n[BGdef]\nspr=st.sff\n[BG b]\ntype=normal\nspriteno=0,0\n' },
        { name: "myst/st.sff", data: stSff78 },
      ]);
      await p78.mugenImportDropFiles([Object.assign(new Blob([stDropZip]), { name: "ZipStage.zip", arrayBuffer: async () => stDropZip.buffer.slice(stDropZip.byteOffset, stDropZip.byteOffset + stDropZip.byteLength) })], 0);
      assert(kv78.has("mugen:myst") && lex78.mgb.name === "myst", "smart drop routes stage zip into mugen:*");

      // Modernized 4-tab Studio DOM + controls + preserved legacy IDs
      p78.mugenStudioOpen();
      const sHtml78 = lookup78("#setupBody").innerHTML;
      for (const req of ['mgs_mon_bezel', 'id="mgs_stage_pill"', 'id="mgs_tickv"', 'id="mgs_tabs"', 'id="mgs_motifs"', 'id="mgs_vs_bar"', 'id="mgs_drop"', 'id="mgs_c0_port"', 'id="mgs_c0_swatches"', 'id="mgs_sfx"', 'id="mgs_hitboxes"', 'id="mgs_presets"', 'id="mgs_director"', 'id="mgs_arch"', 'id="mgs_layers"', 'id="mgs_def"', 'id="mgs_cast"', 'id="mgs_c0_pick"', 'id="mgs_c1_on"', 'id="mgs_frame"']) {
        assert(sHtml78.includes(req), `modernized Studio includes ${req}`);
      }
      lookup78("#mgs_sfx").click();
      assert.strictEqual(lex78.mgb.sfx, false);
      lookup78("#mgs_hitboxes").click();
      assert.strictEqual(dm78.MG.guides.hitboxes, true);
      await p78.mugenSetMotifStyle("cyber", true);
      assert.strictEqual(lex78.mgb.motifStyle, "cyber");
      await lookup78("#mgs_presets").onclick({ target: lookup78("#mgs_presets").querySelectorAll("button[data-preset]").find(b => b.dataset.preset === "architect") });
      assert.strictEqual(lex78.mgb.studioTab, "architect", "architect preset switches to Architect Lab tab");
      await p78.mugenMotifDelete(motDropRes.name);
      assert(!kv78.has("mugenmotif:" + motDropRes.name));
      lookup78("#cl").click();
      p78.closeSetupModal();
    } finally {
      try { dm78.freeChars(); dm78.free(); } catch {}
      try { p78.resetBonusCleanup?.(null); p78.closeSetupModal?.(); } catch {}
      lex78.mgb.lib = origMgbLib78;
      lex78.mgb.on = false; lex78.mgb.list = []; lex78.mgb.charList = []; lex78.mgb.motifList = [];
      lex78.mgb.motifData = null; lex78.mgb.motifStyle = "off"; lex78.mgb.motifName = ""; lex78.mgb.sfx = true;
      lex78.mgb.cast = lex78.MUGEN_DEFAULT_CAST.map(s => ({ ...s }));
      p78.kvDb = origKv78; p78.$ = origQS78; p78.document.querySelector = origDocQS78;
      p78.document.getElementById = origGetId78; p78.document.createElement = origCreate78;
      for (const k of ["ra_bg", "ra_mgstage", "ra_mglist", "ra_mgcast", "ra_mgchars", "ra_mgcrt", "ra_mgsfx", "ra_mgmotif", "ra_mgmotiflist", "ra_mgmotifname", "ra_mgframe", "ra_mgvoff", "ra_mgsway", "ra_mgbright"]) {
        p78.localStorage.removeItem(k);
      }
    }
  }

  // Pass 79: Authentic M.U.G.E.N. FNT v1/v2, fightfx sparks, 9000,1 VS splash, QR Photo Drop & TV Photo Wand
  {
    const fresh79 = makeBrowserContext();
    const loader79 = readJs("boot-loader.js");
    const mods79 = ["sing-pitch.js", ...[...loader79.matchAll(/"\/src\/js\/([^"]+)"/g)].map(m => m[1])];
    for (const m of mods79) vm.runInContext(readJs(m), fresh79, { filename: m });
    assert.strictEqual(fresh79.localStorage.getItem("ra_mgvs"), null, "Fresh boot performs zero eager ra_mgvs localStorage writes");

    const p79 = makeBrowserContext();
    for (const m of mods79) vm.runInContext(readJs(m), p79, { filename: m });
    const lex79 = getLex(p79, ["mgb", "ph", "phQr", "tv", "LS"]);
    const mWin79 = {
      Math, Number, String, Boolean, Array, Object, Set, Map, WeakMap, RegExp, Date, JSON, URL, Error, Promise,
      Uint8Array, Int32Array, Float32Array, Float64Array, Uint8ClampedArray, DataView, TextDecoder, TextEncoder, Blob,
      isFinite, parseFloat, parseInt, decodeURIComponent, encodeURIComponent, setTimeout, clearTimeout,
      innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1,
      performance: { now: () => 5000 },
      ImageData: class { constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); } },
      matchMedia: () => ({ matches: false }),
      document: {
        body: { classList: { contains: () => false, toggle() {}, add() {}, remove() {} } },
        documentElement: { classList: { toggle() {}, contains: () => false } },
        head: { appendChild() {} },
        getElementById: () => null,
        querySelector: () => null,
        createElement: tag => {
          if (tag !== "canvas") return { textContent: "", style: {} };
          const cv = {
            width: 32, height: 32,
            toDataURL: () => "data:image/png;base64,iVBORw0KGgo=",
            getContext: () => ({
              canvas: cv, imageSmoothingEnabled: false, globalCompositeOperation: "source-over", globalAlpha: 1,
              fillStyle: "#000", strokeStyle: "#fff", lineWidth: 1, font: "", textBaseline: "top", textAlign: "left",
              save() {}, restore() {}, scale() {}, translate() {}, setTransform() {}, clearRect() {},
              fillRect() {}, strokeRect() {}, drawImage() {}, beginPath() {}, moveTo() {}, lineTo() {}, closePath() {},
              stroke() {}, ellipse() {}, fill() {}, rect() {}, clip() {}, setLineDash() {}, fillText() {}, strokeText() {},
              putImageData() {}, createLinearGradient: () => ({ addColorStop() {} }),
              measureText: t => ({ width: String(t).length * 6 }),
            }),
          };
          return cv;
        },
      },
    };
    mWin79.window = mWin79; mWin79.self = mWin79;
    vm.createContext(mWin79);
    vm.runInContext(fs.readFileSync(path.join(ROOT, "vendor", "stepgen-mugen.js"), "utf8"), mWin79, { filename: "stepgen-mugen.js" });
    const dm79 = mWin79.DayMugen;

    // 1. Elecbyte .fnt v1 (Colors=1 quirk, BOM, negative-width glyph skip)
    const mkPcxFont = (w, h) => {
      const len = 128 + w * h + 768, pc = new Uint8Array(len), dv = new DataView(pc.buffer);
      pc[0] = 10; pc[1] = 5; pc[2] = 0; pc[3] = 8;
      dv.setUint16(8, w - 1, true); dv.setUint16(10, h - 1, true);
      pc[65] = 1; dv.setUint16(66, w, true);
      pc.fill(1, 128, 128 + w * h);
      const pOff = len - 768;
      pc[pOff] = 255; pc[pOff + 1] = 0; pc[pOff + 2] = 255; // #FF00FF colorkey
      pc[pOff + 3] = 255; pc[pOff + 4] = 240; pc[pOff + 5] = 80;
      return pc;
    };
    const mkFntV1 = () => {
      const pcx = mkPcxFont(20, 10);
      const txt = "\uFEFF[FNTDef]\nfntversion = 1,00\nname = \"TestV1\"\n[Def]\nSize = 8,10\nSpacing = 1,0\nColors = 1\nOffset = 0,0\nType = bitmap\n[Map]\nA 0 8\nB 10 8\nZ 695 -14\n";
      const txtB = new TextEncoder().encode(txt);
      const pcxOff = 64, txtOff = pcxOff + pcx.length;
      const out = new Uint8Array(txtOff + txtB.length), dv = new DataView(out.buffer);
      "ElecbyteFnt\0".split("").forEach((c, i) => out[i] = c.charCodeAt(0));
      dv.setUint32(16, pcxOff, true); dv.setUint32(20, pcx.length, true);
      dv.setUint32(24, txtOff, true); dv.setUint32(28, txtB.length, true);
      out.set(pcx, pcxOff);
      out.set(txtB, txtOff);
      return out;
    };
    const f1W = [];
    const decF1 = dm79.decodeFntV1(mkFntV1(), f1W);
    assert(decF1.ok && decF1.ver === 1, "decodeFntV1 parses header, PCX and Map");
    assert(decF1.glyphs.has(65) && decF1.glyphs.has(66), "Valid glyphs A and B present");
    assert(!decF1.glyphs.has(90), "Negative-width glyph (Z 695 -14) skipped safely");
    assert(dm79.measureBitmapText(decF1, "AB", 1).width > 0);
    const drawCtx = mWin79.document.createElement("canvas").getContext("2d");
    const drawR1 = dm79.drawBitmapText(drawCtx, decF1, "AB", 10, 10, { scale: 2 });
    assert(drawR1.drawn && drawR1.drawnCount === 2);

    // 2. Elecbyte FNT v2 (palette banks + sprite banks + truetype skip)
    const pal0 = new Uint8Array(1024); pal0[4] = 255; pal0[5] = 255; pal0[6] = 255; pal0[7] = 255;
    const pal1 = new Uint8Array(1024); pal1[4] = 94; pal1[5] = 242; pal1[6] = 255; pal1[7] = 255;
    const fntSffPal = p79.mugenBuildSffV2([pal0, pal1], [{ g: 0, n: 65, w: 8, h: 10, ax: 0, ay: 0, pixels: new Uint8Array(80).fill(1) }]);
    const fntDefPal = "\uFEFF[FNT v2]\nfntversion = 2,00\nname = \"V2Pal\"\n[Def]\nType = bitmap\nBankType = palette\nSize = 8,10\nSpacing = 1,0\nOffset = 0,0\nFile = pal.sff\n[Map]\nA 0 0\n";
    const decF2Pal = await dm79.decodeFntV2(fntDefPal, fntSffPal, []);
    assert(decF2Pal.ok && decF2Pal.bankType === "palette" && decF2Pal.bankCount === 2, "FNT v2 palette bank font decoded");
    assert(dm79.drawBitmapText(drawCtx, decF2Pal, "A", 4, 4, { bank: 1 }).drawn);

    const fntSffSpr = p79.mugenBuildSffV2([pal0], [
      { g: 0, n: 49, w: 10, h: 14, ax: 0, ay: 0, pixels: new Uint8Array(140).fill(1) },
      { g: 1, n: 49, w: 10, h: 14, ax: 0, ay: 0, pixels: new Uint8Array(140).fill(1) },
    ]);
    const fntDefSpr = "[FNT v2]\nfntversion = 2,00\nname = \"V2Spr\"\n[Def]\nType = bitmap\nBankType = sprite\nSize = 10,14\nFile = spr.sff\n[Map]\n1 0 0\n";
    const decF2Spr = await dm79.decodeFntV2(fntDefSpr, fntSffSpr, []);
    assert(decF2Spr.ok && decF2Spr.bankType === "sprite" && decF2Spr.bankCount === 2, "FNT v2 sprite bank font decoded");
    assert(dm79.drawBitmapText(drawCtx, decF2Spr, "1", 8, 8, { bank: 1 }).drawn);

    const decTt = await dm79.decodeFntV2("[FNT v2]\n[Def]\nType = truetype\nFile = foo.ttf\n", null, []);
    assert.strictEqual(decTt.ok, false);
    assert.strictEqual(decTt.type, "truetype");

    // Verify optional real on-disk fonts when DAYAMP_MUGEN_ASSETS_DIR is provided
    const localIkemenFont = process.env.DAYAMP_MUGEN_ASSETS_DIR
      ? path.join(process.env.DAYAMP_MUGEN_ASSETS_DIR, "sources", "Ikemen-GO-Screenpack", "font")
      : "";
    if (localIkemenFont && fs.existsSync(path.join(localIkemenFont, "arcade.def"))) {
      const realArc = await dm79.decodeFntV2(
        fs.readFileSync(path.join(localIkemenFont, "arcade.def"), "latin1"),
        new Uint8Array(fs.readFileSync(path.join(localIkemenFont, "arcade.sff"))),
        []
      );
      assert(realArc.ok && realArc.bankType === "palette" && realArc.glyphCount > 30, "Real Ikemen arcade.def+sff decoded");
      const realNum72 = await dm79.decodeFntV2(
        fs.readFileSync(path.join(localIkemenFont, "num72.def"), "latin1"),
        new Uint8Array(fs.readFileSync(path.join(localIkemenFont, "num72.sff"))),
        []
      );
      assert(realNum72.ok && realNum72.bankType === "sprite" && realNum72.glyphCount >= 10, "Real Ikemen num72.def+sff decoded");
    }

    // 3. FightFX spark pool cap + procedural fallback + VS splash + banner
    const fxSff = p79.mugenBuildSffV2([pal1], [
      { g: 0, n: 0, w: 16, h: 16, ax: 8, ay: 8, pixels: new Uint8Array(256).fill(1) },
      { g: 1, n: 0, w: 20, h: 20, ax: 10, ay: 10, pixels: new Uint8Array(400).fill(1) },
    ]);
    const fxAir = "[Begin Action 0]\n0,0, 0,0, 3\n[Begin Action 1]\n1,0, 0,0, 4\n[Begin Action 40]\n0,0, 0,0, 4\n[Begin Action 120]\n0,0, 0,0, 5\n[Begin Action 8500]\n1,0, 0,0, 6\n";
    const fxRes = await dm79.loadFightFx({ sffBytes: fxSff, airText: fxAir });
    assert(fxRes.ok && fxRes.actionCount === 5, "loadFightFx decoded fightfx.sff + fightfx.air");
    for (let i = 0; i < 32; i++) dm79.spawnSpark(i % 2 ? "heavy" : "hit");
    assert(dm79.sparkState().activeCount >= 1 && dm79.sparkState().activeCount <= 24, "Spark pool caps at <= 24 active sparks");
    dm79.loadFightFx(null);
    dm79.spawnSpark("super", { nx: 0.4, ny: 0.4 });
    dm79.showBanner("5 COMBO!", { kind: "combo" });
    dm79.triggerVsSplash({ force: true, p1Name: "Hero", p2Name: "Rival", stageName: "Roof", now: 5000 });
    assert.strictEqual(dm79.vsSplashState().active, true);
    assert.strictEqual(dm79.MG.blit.smooth, 0, "Pass 79 graphics keep MG.blit.smooth === 0");
    dm79.dismissVsSplash();

    // 4. Host mugenReact + photoQrRenderInto + TV Photo Wand unit checks
    const origMgbLib79 = lex79.mgb.lib;
    try {
      p79.window.DayMugen = dm79; lex79.mgb.lib = dm79; lex79.mgb.on = true;
      p79.mugenReact("attack", { combo: 7, force: true });
      assert.strictEqual(dm79.bannerState().text, "7 HITS!");
      p79.mugenReact("clash", { force: true });
      assert.strictEqual(dm79.bannerState().text, "CLASH!");
      lex79.mgb.on = false;

      const qrBox = makeMockEl();
      p79.photoQrRenderInto(qrBox, true);
      assert(qrBox.children.length > 0 && qrBox.querySelector("#tv_wand_qr_start"), "Idle photoQrRenderInto renders start button");
      lex79.phQr.room = { code: "photocode1", pin: "4242", link: "http://127.0.0.1/#photo=photocode1", guestTunnel: false, phones: new Map([["g1", { id: "g1" }]]), received: 3, lastFrom: "KFM", closed: false };
      const qrBox2 = makeMockEl();
      p79.photoQrRenderInto(qrBox2, true);
      assert(qrBox2.children.length > 0, "Active photoQrRenderInto renders QR view");
      assert.strictEqual(p79.tvSyncHud, p79.tvSyncHud);

      lex79.ph.on = true; lex79.ph.urls = ["blob:1", "blob:2"]; lex79.ph.i = 0; lex79.ph.layout = "polaroid";
      vm.runInContext("idle = true;", p79);
      const wandBtn = p79.$("#tv_wand"), wandPop = p79.$("#tv_wand_pop");
      p79.innerWidth = 390; p79.innerHeight = 844;
      p79.tvWandToggle(true);
      assert.strictEqual(wandBtn.hidden, false);
      assert.strictEqual(wandBtn.textContent, "Wand", "Compact mobile TV HUD labels button 'Wand'");
      assert.strictEqual(wandPop.hidden, false, "tvWandToggle(true) opens Photo Wand popover");
      assert(wandPop.children.length >= 4, "Photo Wand renders nav, vibes, layouts, and QR sections");
      vm.runInContext("idle = false;", p79);
      p79.tvWandRender();
      assert.strictEqual(wandPop.hidden, true, "Leaving TV mode hides Photo Wand");
    } finally {
      try { dm79.freeChars(); dm79.free(); } catch {}
      lex79.phQr.room = null;
      lex79.ph.on = false; lex79.ph.urls = [];
      vm.runInContext("idle = false;", p79);
      lex79.mgb.lib = origMgbLib79; lex79.mgb.on = false;
    }
  }

  // Pass 80: M.U.G.E.N. Stage 2 DayFight! 60Hz combat engine, select.def parser & Arcade Roster host integration
  {
    const loader80 = readJs("boot-loader.js");
    const mods80 = ["sing-pitch.js", ...[...loader80.matchAll(/"\/src\/js\/([^"]+)"/g)].map(m => m[1])];
    const fresh80 = makeBrowserContext();
    for (const m of mods80) vm.runInContext(readJs(m), fresh80, { filename: m });
    for (const k of fresh80.localStorage.keys ? [...fresh80.localStorage.keys()] : []) {
      assert(!k.startsWith("ra_mgfight") && !k.startsWith("ra_mgroster"), `Clean boot must not write ${k} eagerly`);
    }

    const p80 = makeBrowserContext();
    for (const m of mods80) vm.runInContext(readJs(m), p80, { filename: m });
    const lex80 = getLex(p80, ["mgb", "LS", "mugenDemoChar", "mugenSelectAdd", "mugenFightEnter", "mugenFightExit"]);
    const kv80 = new Map();
    p80.kvDb = async (op, key, val) => {
      if (op === "set") { kv80.set(key, val); return true; }
      if (op === "get") return kv80.get(key) ?? null;
      if (op === "del") { kv80.delete(key); return true; }
      if (op === "keys") return [...kv80.keys()];
      return null;
    };

    let mNow80 = 1000;
    let omitExtra80 = false;
    const mkCv80 = (w = 320, h = 240) => {
      const cv = {
        width: w, height: h, style: {},
        getContext() {
          const ctx = {
            imageSmoothingEnabled: true, fillStyle: "#000", strokeStyle: "#000", lineWidth: 1, font: "12px monospace",
            textAlign: "left", textBaseline: "top", globalAlpha: 1, shadowColor: "", shadowBlur: 0,
            save() {}, restore() {}, translate() {}, scale() {}, rotate() {}, beginPath() {}, closePath() {},
            moveTo() {}, lineTo() {}, arc() {}, stroke() {}, fill() {}, clip() {}, rect() {},
            setTransform() {}, resetTransform() {},
            fillRect() {}, strokeRect() {}, clearRect() {}, fillText() {}, strokeText() {},
            drawImage() {}, createImageData: (iw, ih) => ({ width: iw, height: ih, data: new Uint8ClampedArray(iw * ih * 4) }),
            putImageData() {}, createLinearGradient: () => ({ addColorStop() {} }),
          };
          if (!omitExtra80) {
            ctx.measureText = t => ({ width: String(t || "").length * 7 });
            ctx.ellipse = () => {};
          }
          return ctx;
        },
      };
      return cv;
    };
    const mWin80 = {
      Math, Number, String, Boolean, Array, Object, Set, Map, WeakMap, RegExp, Date, JSON, URL, Error, Promise,
      Uint8Array, Int16Array, Int32Array, Float32Array, Float64Array, Uint8ClampedArray, ArrayBuffer, DataView,
      TextDecoder, TextEncoder, Blob,
      Response: typeof Response !== "undefined" ? Response : undefined,
      isFinite, parseFloat, parseInt, decodeURIComponent, encodeURIComponent, setTimeout, clearTimeout,
      innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1, console,
      performance: { now: () => mNow80 },
      createImageBitmap: undefined,
      ImageData: class { constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); } },
      matchMedia: () => ({ matches: false }),
      document: {
        body: { classList: { contains: () => false, toggle() {}, add() {}, remove() {} } },
        documentElement: { classList: { toggle() {}, contains: () => false } },
        head: { appendChild() {} },
        getElementById: () => null,
        querySelector: () => null,
        createElement: tag => tag === "canvas" ? mkCv80() : { textContent: "", style: {} },
      },
    };
    mWin80.window = mWin80; mWin80.self = mWin80;
    vm.createContext(mWin80);
    const stepSrc = fs.readFileSync(path.join(__dirname, "../vendor/stepgen-mugen.js"), "utf8");
    vm.runInContext(stepSrc, mWin80, { filename: "vendor/stepgen-mugen.js" });
    const dm80 = mWin80.DayMugen;
    p80.window.DayMugen = dm80;
    for (const fk of ["ra_mgfight", "ra_mgroster", "ra_mgfightmode", "ra_mgfightcpu"]) {
      assert.strictEqual(fresh80.localStorage.getItem(fk), null, `Fresh boot writes no ${fk}`);
    }

    // 1. parseSelectDef: single-line slots, block slot { ... }, randomselect, [ExtraStages], [Options], Lua warnings
    const selWarn = [];
    const selTxt = [
      "\ufeff; Sample Arcade Select",
      "[Characters]",
      "kfm, stages/mountainside.def, order=1, music=sound/kfm.mp3, includestage=1",
      "ryu, stages/suzaku.def, order=2, includestage=0, exclude=1",
      "randomselect",
      "slot {",
      "  kfg, stages/dojo.def, order=3, hidden=1, unlock=return unlock_kfg()",
      "}",
      "boss, stages/boss.def, arcadepath=lua/arcade.lua",
      "[ExtraStages]",
      "stages/training.def",
      "stages/boss.def ; inline comment",
      "[Options]",
      "arcade.maxmatches = 6,1,1,0",
      "team.maxmatches = 4,1,0,0",
    ].join("\n");
    const parsedSel = dm80.parseSelectDef(selTxt, selWarn);
    assert.strictEqual(parsedSel.ok, true);
    assert.strictEqual(parsedSel.characters.length, 5, "parseSelectDef extracts standard, randomselect, and slot{} entries");
    assert.strictEqual(parsedSel.characters[0].char, "kfm");
    assert.strictEqual(parsedSel.characters[0].order, 1);
    assert.strictEqual(parsedSel.characters[0].music, "sound/kfm.mp3");
    assert.strictEqual(parsedSel.characters[1].includeStage, false);
    assert.strictEqual(parsedSel.characters[1].exclude, true);
    assert.strictEqual(parsedSel.characters[2].isRandom, true);
    assert.strictEqual(parsedSel.characters[3].char, "kfg");
    assert.strictEqual(parsedSel.characters[3].hidden, 1);
    assert.strictEqual(parsedSel.characters[3].slotGroup, 1);
    assert.deepStrictEqual([...parsedSel.extraStages.map(s => s.rel)], ["stages/training.def", "stages/boss.def"]);
    assert.deepStrictEqual([...parsedSel.options.arcadeMaxMatches.slice(0, 4)], [6, 1, 1, 0]);
    assert(parsedSel.ignoredScripts.length >= 2, "Lua unlock= and arcadepath= safely recorded as ignored scripts");

    // 2. Demo fighters expose full Stage 2 combat actions & Clsn1/Clsn2
    const d0 = lex80.mugenDemoChar("synth_striker");
    const d1 = lex80.mugenDemoChar("beat_breaker");
    for (const demo of [d0, d1]) {
      const air = demo.airText;
      for (const act of [0, 11, 20, 21, 41, 130, 210, 400, 600, 1000, 5000, 5050]) {
        assert(air.includes(`[Begin Action ${act}]`), `Demo ${demo.name} includes Action ${act}`);
      }
      assert(air.includes("Clsn1:") && air.includes("Clsn2"), `Demo ${demo.name} declares Clsn1 and Clsn2`);
    }

    try {
      // Load minimal SFF v2 Stage + non-standard clsn1 fighter (201/211/401/601/3000 like sf3_ryu) + P2 fighter
      const palA = new Uint8Array(1024); palA[4] = 240; palA[5] = 80; palA[6] = 60; palA[7] = 255;
      const palB = new Uint8Array(1024); palB[4] = 60; palB[5] = 200; palB[6] = 255; palB[7] = 255;
      const stageSff = p80.mugenBuildSffV2([palA], [{ g: 0, n: 0, w: 32, h: 24, ax: 16, ay: 24, pixels: new Uint8Array(32 * 24).fill(1) }]);
      const fSff = p80.mugenBuildSffV2([palA, palB], [
        { g: 0, n: 0, w: 28, h: 56, ax: 14, ay: 56, pixels: new Uint8Array(28 * 56).fill(1) },
        { g: 9000, n: 0, w: 24, h: 24, ax: 0, ay: 0, pixels: new Uint8Array(24 * 24).fill(1) },
      ]);
      const stDef = '[Info]\nname="Arena80"\n[Camera]\nboundleft=-160\nboundright=160\n[StageInfo]\nzoffset=200\nlocalcoord=320,240\n[BGdef]\nspr=st.sff\n[BG a]\ntype=normal\nspriteno=0,0\n';
      dm80.FILES.set("st80/st.def", new Blob([stDef]));
      dm80.FILES.set("st80/st.sff", new Blob([stageSff]));
      dm80.MG.list = [{ id: "st80", folder: "st80", def: "st.def", name: "Arena80" }];
      dm80.MG.listed = true; dm80.MG.pick = "st80";
      const stLoad = await dm80.load("st80");
      assert(stLoad && stLoad.ok, "Stage Arena80 loads cleanly");

      const customAir = [
        "[Begin Action 0]\nClsn2: 1\n  Clsn2[0] = -14,-56,14,0\n0,0, 0,0, 6\n",
        "[Begin Action 20]\nClsn2: 1\n  Clsn2[0] = -14,-56,14,0\n0,0, 0,0, 6\n",
        "[Begin Action 21]\nClsn2: 1\n  Clsn2[0] = -14,-56,14,0\n0,0, 0,0, 6\n",
        "[Begin Action 41]\nClsn2: 1\n  Clsn2[0] = -12,-50,12,-6\n0,0, 0,0, 8\n",
        "[Begin Action 130]\nClsn2: 1\n  Clsn2[0] = -14,-56,14,0\n0,0, 0,0, 6\n",
        "[Begin Action 201]\nClsn1: 1\n  Clsn1[0] = 0,-48,46,-16\nClsn2: 1\n  Clsn2[0] = -14,-56,14,0\n0,0, 0,0, 12\n",
        "[Begin Action 211]\nClsn1: 1\n  Clsn1[0] = 0,-50,52,-14\nClsn2: 1\n  Clsn2[0] = -14,-56,14,0\n0,0, 0,0, 16\n",
        "[Begin Action 401]\nClsn1: 1\n  Clsn1[0] = 0,-26,48,0\nClsn2: 1\n  Clsn2[0] = -14,-34,14,0\n0,0, 0,0, 14\n",
        "[Begin Action 601]\nClsn1: 1\n  Clsn1[0] = 0,-38,44,-6\nClsn2: 1\n  Clsn2[0] = -12,-50,12,-6\n0,0, 0,0, 12\n",
        "[Begin Action 3000]\nClsn1: 1\n  Clsn1[0] = 0,-54,58,-10\nClsn2: 1\n  Clsn2[0] = -14,-56,14,0\n0,0, 0,0, 22\n",
        "[Begin Action 5000]\nClsn2: 1\n  Clsn2[0] = -14,-56,14,0\n0,0, 0,0, 12\n",
        "[Begin Action 5050]\nClsn2: 1\n  Clsn2[0] = -18,-22,18,0\n0,0, 0,0, 16\n",
      ].join("");

      for (const [slotIdx, name] of [[0, "Ryu80"], [1, "Kfm80"]]) {
        await dm80.loadChar(slotIdx, {
          id: "c80_" + slotIdx, name, def: "c.def",
          files: [
            { rel: "c.def", blob: new Blob([`[Info]\nname="${name}"\n[Files]\nsprite=c.sff\nanim=c.air\n`]) },
            { rel: "c.air", blob: new Blob([customAir]) },
            { rel: "c.sff", blob: new Blob([fSff]) },
          ],
          config: { x: slotIdx === 0 ? -56 : 56, scale: 1, mode: "auto" },
        });
      }
      assert.strictEqual(dm80.charState()[0].hasHitboxes, true, "Non-standard clsn1 actions 201/211/3000 set hasHitboxes=true");

      // Load fightfx sparks so sparks advance & count cleanly
      const fxSff = p80.mugenBuildSffV2([palA], [{ g: 0, n: 0, w: 16, h: 16, ax: 8, ay: 8, pixels: new Uint8Array(256).fill(1) }]);
      const fxRes = await dm80.loadFightFx({
        sffBytes: fxSff,
        airText: "[Begin Action 0]\n0,0, 0,0, 6\n[Begin Action 1]\n0,0, 0,0, 6\n[Begin Action 2]\n0,0, 0,0, 6\n[Begin Action 40]\n0,0, 0,0, 6\n",
      });
      assert(fxRes && fxRes.ok);

      const arenaCv = mkCv80(640, 480);
      const arenaCtx = arenaCv.getContext("2d");
      const simStep = (n, audio) => {
        for (let i = 0; i < n; i++) {
          mNow80 += 16.67;
          dm80.paint(arenaCtx, 640, 480, mNow80, audio || { bass: 0, playing: false, bpm: 0 });
        }
      };

      // 3. Pushbox separation (clsn2 vs clsn2)
      dm80.fightStart({ mode: "training", cpuMode: "stand", rhythmBonus: false });
      dm80.fightSetInput(0, { r: true });
      simStep(55);
      dm80.fightSetInput(0, { r: false });
      let fs = dm80.fightState();
      assert(fs.f[1].x - fs.f[0].x >= 20, `Pushboxes keep fighters separated (${fs.f[0].x} vs ${fs.f[1].x})`);

      // 4. Guard chip + blockstun + guard sound + spark
      dm80.fightSetCpu("guard");
      dm80.drainFightSounds();
      const spBeforeGuard = dm80.sparkState().totalSpawned;
      dm80.fightSetInput(0, { hp: true });
      simStep(3);
      dm80.fightSetInput(0, { hp: false });
      simStep(25);
      const guardEvs = dm80.drainFightSounds();
      fs = dm80.fightState();
      assert(fs.f[1].hp < 1000 && fs.f[1].hp > 960, `Blocked heavy deals chip damage (${fs.f[1].hp})`);
      assert(guardEvs.some(e => e.kind === "guard"), "Guard hit pushes 'guard' sound event");
      assert(dm80.sparkState().totalSpawned > spBeforeGuard, "Guard spawns spark");

      // 5. Off-beat vs Beat-Sync clean hit damage bonus, combo counter, superMeter
      dm80.fightStart({ mode: "versus", cpuMode: "stand", rhythmBonus: false });
      dm80.fightSetInput(0, { r: true });
      simStep(50);
      dm80.fightSetInput(0, { r: false, lp: true });
      simStep(2);
      dm80.fightSetInput(0, { lp: false });
      simStep(20);
      const offBeatDmg = 1000 - dm80.fightState().f[1].hp;
      assert(offBeatDmg > 0, `Off-beat light lands damage (${offBeatDmg})`);

      dm80.fightStart({ mode: "versus", cpuMode: "stand", rhythmBonus: true });
      dm80.fightSetInput(0, { r: true });
      simStep(50);
      dm80.fightSetInput(0, { r: false });
      // Trigger beat sync cleanly on exact downbeat and strike inside 75ms window
      mNow80 += 500;
      dm80.paint(arenaCtx, 640, 480, mNow80, { bass: 0.9, playing: true, bpm: 120 });
      dm80.fightSetInput(0, { lp: true });
      simStep(12, { bass: 0.2, playing: true, bpm: 120 });
      dm80.fightSetInput(0, { lp: false });
      simStep(15, { bass: 0.2, playing: true, bpm: 120 });
      fs = dm80.fightState();
      const onBeatDmg = 1000 - fs.f[1].hp;
      assert(onBeatDmg > offBeatDmg, `Beat-Sync boosts light damage (${onBeatDmg} > ${offBeatDmg})`);
      assert(fs.f[0].lastGrade === "PERFECT BEAT!" || fs.f[0].lastGrade === "ON-BEAT!", `Grade set (${fs.f[0].lastGrade})`);
      assert(fs.f[0].superMeter > 0, "Hit builds Super meter");
      assert(fs.timerSec < 99, "Versus timer counts down");

      // 6. Jump + Air attack + canvas without measureText/ellipse + MG.blit.smooth === 0
      omitExtra80 = true;
      dm80.MG.blit = null;
      dm80.setGuides({ hitboxes: true });
      dm80.fightSetInput(0, { u: true });
      simStep(3);
      assert(dm80.fightState().f[0].y < 0, "Jump lifts fighter above ground");
      dm80.fightSetInput(0, { u: false, lp: true });
      simStep(2);
      assert.strictEqual(dm80.fightState().f[0].atkKind, "airAtk", "Airborne punch triggers airAtk");
      dm80.fightSetInput(0, { lp: false });
      simStep(40);
      assert.strictEqual(dm80.fightState().f[0].y, 0, "Fighter lands back on floor (y === 0)");
      assert.strictEqual(dm80.MG.blit.smooth, 0, "DayFight! keeps MG.blit.smooth === 0");
      omitExtra80 = false;

      // 7. Hyper move (superMeter >= 500) + Versus KO (winner === 0)
      for (let rep = 0; rep < 14 && dm80.fightState().winner < 0; rep++) {
        dm80.fightSetInput(0, { r: true });
        simStep(12);
        const useSp = dm80.fightState().f[0].superMeter >= 500;
        dm80.fightSetInput(0, { r: false, sp: useSp, hp: !useSp });
        simStep(2);
        dm80.fightSetInput(0, { sp: false, hp: false });
        simStep(34);
      }
      const koFs = dm80.fightState();
      assert.strictEqual(koFs.winner, 0, `Versus repeated attacks KO P2 cleanly (P2 HP=${koFs.f[1].hp})`);

      // 8. Training HP regeneration
      dm80.fightStart({ mode: "training", cpuMode: "stand", rhythmBonus: false });
      dm80.fightSetInput(0, { r: true });
      simStep(50);
      dm80.fightSetInput(0, { r: false, hp: true });
      simStep(2);
      dm80.fightSetInput(0, { hp: false });
      simStep(25);
      const dmgHp = dm80.fightState().f[1].hp;
      assert(dmgHp < 1000, "Training P2 takes heavy hit");
      simStep(130);
      assert(dm80.fightState().f[1].hp > dmgHp, `Training HP regens (${dmgHp} -> ${dm80.fightState().f[1].hp})`);
      dm80.fightStop();

      // 9. Host integration: mugenSelectAdd + mugenStudioOpen Roster Matrix + mugenFightEnter / mugenFightExit
      const hostDom = new Map();
      const mkHostEl = (id, tag = "DIV") => {
        const el = {
          id, tagName: tag, innerHTML: "", textContent: "", value: "", hidden: false, disabled: false,
          children: [], style: {}, dataset: {},
          _cls: new Set(),
          classList: {
            add(...a) { a.forEach(c => el._cls.add(c)); },
            remove(...a) { a.forEach(c => el._cls.delete(c)); },
            toggle(c, f) { const on = f === undefined ? !el._cls.has(c) : !!f; if (on) el._cls.add(c); else el._cls.delete(c); return on; },
            contains(c) { return el._cls.has(c); },
          },
          setAttribute(k, v) { if (k.startsWith("data-")) el.dataset[k.slice(5)] = String(v); },
          getAttribute(k) { return k.startsWith("data-") ? (el.dataset[k.slice(5)] ?? null) : null; },
          append(...xs) { xs.forEach(x => { if (x && typeof x === "object") { x.parentElement = el; el.children.push(x); } }); },
          appendChild(x) { this.append(x); return x; },
          prepend(...xs) { this.append(...xs); },
          insertBefore(x) { this.append(x); return x; },
          click() { this.onclick?.({}); },
          focus() {},
          scrollIntoView() {},
          remove() { if (id) hostDom.delete("#" + id); },
          querySelectorAll(s) {
            if (s === "button[data-tab]" && id === "mgs_tabs") return el.children;
            if (s === "section[data-panel]" && id === "mgs_wrap") return el.children;
            return el.children.filter(c => !s || s.includes(c.tagName.toLowerCase()));
          },
          querySelector() { return null; },
          closest() { return null; },
        };
        if (id === "mgcv" || id === "mgs_prev") Object.assign(el, mkCv80(320, 240));
        return el;
      };
      const hLookup = sel => {
        if (!hostDom.has(sel)) {
          const n = mkHostEl(sel.startsWith("#") ? sel.slice(1) : sel);
          if (sel === "#mgs_tabs") {
            for (const tid of ["stage", "fighters", "camera", "architect"]) {
              const b = mkHostEl("", "BUTTON"); b.dataset = { tab: tid }; n.append(b);
            }
          } else if (sel === "#mgs_wrap") {
            for (const pid of ["stage", "fighters", "camera", "architect"]) {
              const p = mkHostEl("", "SECTION"); p.dataset = { panel: pid }; p.hidden = pid !== "stage"; n.append(p);
            }
          } else if (sel === "#mgs_prev") n.parentElement = mkHostEl("mgs_prev_vp", "DIV");
          hostDom.set(sel, n);
        }
        return hostDom.get(sel);
      };
      p80.$ = hLookup; p80.document.querySelector = hLookup; p80.document.getElementById = id => hLookup("#" + id);
      p80.document.createElement = tag => mkHostEl("", String(tag || "div").toUpperCase());

      lex80.mgb.lib = dm80;
      lex80.mgb.on = true;
      lex80.mgb.name = "st80";
      const addSel = await p80.mugenSelectAdd(selTxt, "arcade_test.def");
      assert(addSel && addSel.ok && lex80.mgb.selectRoster.characters.length === 5, "mugenSelectAdd populates selectRoster");
      p80.mugenStudioOpen();
      const sHtml80 = hLookup("#setupBody").innerHTML;
      assert(sHtml80.includes('id="mgs_play_fight"') && sHtml80.includes('id="mgs_roster_card"') && sHtml80.includes('id="mgs_roster"'));
      const entered = await p80.mugenFightEnter({ mode: "training", cpuMode: "stand" });
      assert.strictEqual(entered, true);
      assert.strictEqual(lex80.mgb.fightOn, true);
      assert(p80.document.body.classList.contains("mgfight"), "mugenFightEnter applies body.mgfight");
      const exited = p80.mugenFightExit();
      assert.strictEqual(exited, true);
      assert.strictEqual(lex80.mgb.fightOn, false);
      assert(!p80.document.body.classList.contains("mgfight"), "mugenFightExit removes body.mgfight");
      assert(!hostDom.has("#mgf_hud"), "mugenFightExit removes #mgf_hud");
    } finally {
      try { dm80.fightStop(); dm80.freeChars(); dm80.free(); } catch {}
    }
  }

  // ---- Pass 81: Data-only .cns/.cmd parsers, Stage 2.5 DayFight! physics/motions, Best-of-3 rounds, Arcade ladder, fight.snd announcer, dynamic camera & Training Lab ----
  {
    const loader81 = readJs("boot-loader.js");
    const mods81 = ["sing-pitch.js", ...[...loader81.matchAll(/"\/src\/js\/([^"]+)"/g)].map(m => m[1])];
    const fresh81 = makeBrowserContext();
    for (const m of mods81) vm.runInContext(readJs(m), fresh81, { filename: m });
    for (const k of fresh81.localStorage.keys ? [...fresh81.localStorage.keys()] : []) {
      assert(!k.startsWith("ra_mgfight") && !k.startsWith("ra_mgroster"), `Clean boot must not write ${k} eagerly`);
    }

    const p81 = makeBrowserContext();
    for (const m of mods81) vm.runInContext(readJs(m), p81, { filename: m });
    const lex81 = getLex(p81, ["mgb", "LS", "mugenDemoChar", "mugenStartArcade", "mugenFightNextArcadeStage", "mugenFightEnter", "mugenFightExit"]);
    const kv81 = new Map();
    p81.kvDb = async (op, key, val) => {
      if (op === "set") { kv81.set(key, val); return true; }
      if (op === "get") return kv81.get(key) ?? null;
      if (op === "del") { kv81.delete(key); return true; }
      if (op === "keys") return [...kv81.keys()];
      return null;
    };

    let mNow81 = 2000;
    let omitExtra81 = false;
    let reducedMotion81 = false;
    const mkCv81 = (w = 320, h = 240) => {
      const cv = { width: w, height: h, style: {} };
      cv.getContext = () => {
        const ctx = {
          canvas: cv,
          imageSmoothingEnabled: true, fillStyle: "#000", strokeStyle: "#000", lineWidth: 1, font: "12px monospace",
          textAlign: "left", textBaseline: "top", globalAlpha: 1, shadowColor: "", shadowBlur: 0,
          save() {}, restore() {}, translate() {}, scale() {}, rotate() {}, beginPath() {}, closePath() {},
          moveTo() {}, lineTo() {}, arc() {}, stroke() {}, fill() {}, clip() {}, rect() {},
          setTransform() {}, resetTransform() {},
          fillRect() {}, strokeRect() {}, clearRect() {}, fillText() {}, strokeText() {},
          drawImage() {}, createImageData: (iw, ih) => ({ width: iw, height: ih, data: new Uint8ClampedArray(iw * ih * 4) }),
          putImageData() {}, createLinearGradient: () => ({ addColorStop() {} }),
        };
        if (!omitExtra81) {
          ctx.measureText = t => ({ width: String(t || "").length * 7 });
          ctx.ellipse = () => {};
        }
        return ctx;
      };
      return cv;
    };
    const mWin81 = {
      Math, Number, String, Boolean, Array, Object, Set, Map, WeakMap, RegExp, Date, JSON, URL, Error, Promise,
      Uint8Array, Int16Array, Int32Array, Float32Array, Float64Array, Uint8ClampedArray, ArrayBuffer, DataView,
      TextDecoder, TextEncoder, Blob,
      Response: typeof Response !== "undefined" ? Response : undefined,
      isFinite, parseFloat, parseInt, decodeURIComponent, encodeURIComponent, setTimeout, clearTimeout,
      innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1, console,
      performance: { now: () => mNow81 },
      createImageBitmap: undefined,
      ImageData: class { constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); } },
      matchMedia: () => ({ matches: reducedMotion81 }),
      document: {
        body: { classList: { contains: () => false, toggle() {}, add() {}, remove() {} } },
        documentElement: { classList: { toggle() {}, contains: () => false } },
        head: { appendChild() {} },
        getElementById: () => null,
        querySelector: () => null,
        createElement: tag => tag === "canvas" ? mkCv81() : { textContent: "", style: {} },
      },
    };
    mWin81.window = mWin81; mWin81.self = mWin81;
    vm.createContext(mWin81);
    const stepSrc81 = fs.readFileSync(path.join(__dirname, "../vendor/stepgen-mugen.js"), "utf8");
    vm.runInContext(stepSrc81, mWin81, { filename: "vendor/stepgen-mugen.js" });
    const dm81 = mWin81.DayMugen;
    p81.window.DayMugen = dm81;

    // 1. parseCharCns: BOM, [Data]/[Size]/[Velocity]/[Movement], s8010 sparkno, single-arg jump.neu, extreme clamping, [Statedef] ignored count
    const cnsTxt = [
      "\ufeff; Fighter constants",
      "[Data]",
      "life = 1150",
      "attack = 999",
      "defence = 10",
      "power = 3000",
      "sparkno = s8010",
      "[Size]",
      "xscale = 0.9",
      "yscale = 1.05",
      "ground.back = 24",
      "ground.front = 24",
      "[Velocity]",
      "walk.fwd = 3.25",
      "walk.back = -2.5",
      "run.fwd = 0, 0",
      "jump.neu = 0",
      "jump.fwd = 4.35",
      "[Movement]",
      "yaccel = 0.515",
      "airjump.num = 2",
      "[Statedef 0]",
      "type = S",
      "[Statedef 200]",
      "type = S",
    ].join("\n");
    const cnsRes = dm81.parseCharCns(cnsTxt);
    assert.strictEqual(cnsRes.ok, true);
    assert.strictEqual(cnsRes.data.life, 1150);
    assert.strictEqual(cnsRes.data.attack, 400, "attack clamped to [25,400]");
    assert.strictEqual(cnsRes.data.defence, 25, "defence clamped to [25,400]");
    assert.strictEqual(cnsRes.data.sparkno, 8010, "s-prefixed sparkno parsed");
    assert.strictEqual(cnsRes.velocity.walkFwd, 3.25);
    assert.strictEqual(cnsRes.velocity.jumpNeu[1], -8.6, "single-arg jump.neu preserves default y=-8.6");
    assert.strictEqual(cnsRes.movement.airjumpNum, 2);
    assert.strictEqual(cnsRes.ignoredStateDefs, 2, "[Statedef] blocks counted as ignored only");

    // 2. parseCharCmd: QCF/DP/2QCF/FF/BB, ~D,DF,F,D,DF variant, AI filtering, [Statedef -1] ignored
    const cmdTxt = [
      "\ufeff[Defaults]",
      "command.time = 15",
      "command.buffer.time = 2",
      "[Command]",
      'name = "CPU1"',
      "command = U, D, F",
      "time = 1",
      "[Command]",
      'name = "SA1(Heavy)"',
      "command = ~D, DF, F, D, DF, z",
      "time = 30",
      "[Command]",
      'name = "upper_x"',
      "command = ~F, D, DF, x",
      "[Command]",
      'name = "QCF_x"',
      "command = ~D, DF, F, x",
      "[Command]",
      'name = "FF"',
      "command = F, F",
      "time = 10",
      "[Statedef -1]",
      "[State -1, AI]",
      "type = ChangeState",
    ].join("\n");
    const cmdRes = dm81.parseCharCmd(cmdTxt);
    assert.strictEqual(cmdRes.ok, true);
    assert.strictEqual(cmdRes.aiSkipped, 1);
    assert.strictEqual(cmdRes.commands[0].name, "SA1(Heavy)");
    assert.strictEqual(cmdRes.commands[0].motion, "2qcf");
    assert.strictEqual(cmdRes.commands[0].tier, "hyper");
    assert.strictEqual(cmdRes.commands[1].motion, "dp");
    assert.strictEqual(cmdRes.commands[2].motion, "qcf");
    assert.strictEqual(cmdRes.commands[2].notation, "D DF F + P");
    assert.strictEqual(cmdRes.commands[3].motion, "ff");

    // 3. mugenUnzipArchive allowCnsData & >512KB .txt CNS cap + ignoredScripts dedupe
    const bigCns = "[Data]\nlife = 1200\n[Velocity]\nwalk.fwd = 3.5\n" + "; pad\n".repeat(120000);
    assert(bigCns.length > 600 * 1024, "Test CNS exceeds 512KB");
    const cnsZip = p81.wszBuildZip([
      { name: "ryu/ryu.def", data: '[Info]\nname="Ryu81"\n[Files]\nsprite=ryu.sff\nanim=ryu.air\ncns=CODE/RyuCns.txt\ncmd=CODE/RyuCmd.txt\n' },
      { name: "ryu/ryu.sff", data: new Uint8Array(64) },
      { name: "ryu/ryu.air", data: "[Begin Action 0]\n0,0,0,0,5\n" },
      { name: "ryu/CODE/RyuCns.txt", data: bigCns },
      { name: "ryu/CODE/RyuCmd.txt", data: cmdTxt },
      { name: "ryu/helper.st", data: "[Statedef 1000]\n" },
    ]);
    const uzDefault = await p81.mugenUnzipArchive(cnsZip, { allowAct: true });
    assert(!uzDefault.entries.some(e => /RyuCns\.txt$/i.test(e.rel)), "default unzip excludes CNS");
    const uzCns = await p81.mugenUnzipArchive(cnsZip, { allowAct: true, allowCnsData: true });
    assert(uzCns.entries.some(e => /RyuCns\.txt$/i.test(e.rel)), "allowCnsData extracts >512KB RyuCns.txt");
    assert(uzCns.entries.some(e => /RyuCmd\.txt$/i.test(e.rel)), "allowCnsData extracts RyuCmd.txt");
    assert(!uzCns.entries.some(e => /\.st$/i.test(e.rel)), "allowCnsData never extracts .st files");

    // 4. Motif [Round] sound keys + whitespace normalization + -1 mute
    const fakeWavA = new Uint8Array([0x52, 0x49, 0x46, 0x46, 20, 0, 0, 0, 0x57, 0x41, 0x56, 0x45]);
    const fakeWavB = new Uint8Array([0x52, 0x49, 0x46, 0x46, 24, 0, 0, 0, 0x57, 0x41, 0x56, 0x45]);
    const sndMap81 = new Map([["0,1", fakeWavA], ["1,0", fakeWavB], ["2,0", fakeWavA], ["2,6", fakeWavB]]);
    dm81.setMotifData({ name: "TestAnnouncer", sounds: sndMap81, roundSnds: { round1: "0,1", fight: "-1,0", ko: "2,0", perfect: "2,6" } });
    assert.strictEqual(dm81.motifSndForRole("round1").key, "0,1");
    assert.strictEqual(dm81.motifSndForRole("fight"), null, "Explicit -1,0 fight.snd stays muted");
    assert.strictEqual(dm81.motifSndForRole("perfect").key, "2,6");

    try {
      const palA = new Uint8Array(1024); palA[4] = 240; palA[5] = 80; palA[6] = 60; palA[7] = 255;
      const stageSff = p81.mugenBuildSffV2([palA], [{ g: 0, n: 0, w: 32, h: 24, ax: 16, ay: 24, pixels: new Uint8Array(32 * 24).fill(1) }]);
      const fSff = p81.mugenBuildSffV2([palA], [
        { g: 0, n: 0, w: 28, h: 56, ax: 14, ay: 56, pixels: new Uint8Array(28 * 56).fill(1) },
        { g: 9000, n: 0, w: 24, h: 24, ax: 0, ay: 0, pixels: new Uint8Array(24 * 24).fill(1) },
      ]);
      const stDef81 = '[Info]\nname="Arena81"\n[Camera]\nboundleft=-160\nboundright=160\nboundhigh=-60\nverticalfollow=0.5\nzoomin=1.1\nzoomout=0.92\n[StageInfo]\nzoffset=200\nlocalcoord=320,240\n[BGdef]\nspr=st.sff\n[BG a]\ntype=normal\nspriteno=0,0\n';
      dm81.FILES.set("st81/st.def", new Blob([stDef81]));
      dm81.FILES.set("st81/st.sff", new Blob([stageSff]));
      dm81.MG.list = [{ id: "st81", folder: "st81", def: "st.def", name: "Arena81" }];
      dm81.MG.listed = true; dm81.MG.pick = "st81";
      await dm81.load("st81");

      const demo0 = lex81.mugenDemoChar("synth_striker"), demo1 = lex81.mugenDemoChar("beat_breaker");
      await dm81.loadChar(0, { id: "demo:synth_striker", name: demo0.name, def: demo0.defName, cnsText: demo0.cnsText, cmdText: demo0.cmdText, files: [{ rel: demo0.defName, blob: new Blob([demo0.defText]) }, { rel: demo0.airName, blob: new Blob([demo0.airText]) }, { rel: demo0.sffName, blob: new Blob([demo0.sffBytes]) }], config: { x: -64, flip: false } });
      await dm81.loadChar(1, { id: "demo:beat_breaker", name: demo1.name, def: demo1.defName, cnsText: demo1.cnsText, cmdText: demo1.cmdText, files: [{ rel: demo1.defName, blob: new Blob([demo1.defText]) }, { rel: demo1.airName, blob: new Blob([demo1.airText]) }, { rel: demo1.sffName, blob: new Blob([demo1.sffBytes]) }], config: { x: 64, flip: true } });

      const cs81 = dm81.charState();
      assert.strictEqual(cs81[0].cns.life, 980);
      assert.strictEqual(cs81[0].cns.airjumpNum, 1);
      assert(cs81[0].commands.some(c => c.name === "Synth Palm" && c.motion === "qcf"));

      const cv81 = mkCv81(640, 480);
      const ctx81 = cv81.getContext("2d");
      const step81 = (n, audio) => {
        for (let i = 0; i < n; i++) {
          mNow81 += 16.67;
          dm81.paint(ctx81, 640, 480, mNow81, audio || { bass: 0, playing: false, bpm: 0 });
        }
      };

      // 5. Double jump (airjumpNum = 1), forward dash (6,5,6) + dust, backdash (4,5,4) invulnerability, dynamic camera & Training Lab HUD
      dm81.fightStart({ mode: "training", cpuMode: "stand", rhythmBonus: false, trainingHud: true });
      assert.strictEqual(dm81.fightState().f[0].maxHp, 1000, "maxHp stays 1000 while CNS scales durability");

      // Double jump + verticalfollow camera
      dm81.fightSetInput(0, { u: true });
      step81(3);
      dm81.fightSetInput(0, { u: false });
      step81(6);
      const yBefore2nd = dm81.fightState().f[0].y;
      assert(yBefore2nd < -10, "First jump lifts fighter");
      dm81.fightSetInput(0, { u: true });
      step81(4);
      dm81.fightSetInput(0, { u: false });
      assert(dm81.fightState().camY < 0, "Dynamic camera follows jump (camY < 0)");
      step81(50);
      assert.strictEqual(dm81.fightState().f[0].y, 0);

      // Forward dash (6 -> 5 -> 6)
      const spBeforeDash = dm81.sparkState().totalSpawned;
      dm81.fightSetInput(0, { r: true }); step81(2);
      dm81.fightSetInput(0, { r: false }); step81(2);
      dm81.fightSetInput(0, { r: true }); step81(2);
      assert.strictEqual(dm81.fightState().f[0].state, "dash", "6,5,6 triggers forward dash");
      assert(dm81.sparkState().totalSpawned > spBeforeDash, "Dash spawns dust spark");
      dm81.fightSetInput(0, { r: false });
      step81(16);

      // Backdash invulnerability frames (4 -> 5 -> 4)
      dm81.fightSetInput(0, { l: true }); step81(2);
      dm81.fightSetInput(0, { l: false }); step81(2);
      dm81.fightSetInput(0, { l: true }); step81(2);
      assert.strictEqual(dm81.fightState().f[0].state, "backdash", "4,5,4 triggers backdash");
      dm81.fightSetInput(0, { l: false });
      step81(16);

      // QCF Motion Special (2 -> 3 -> 6 + lp) + Training Lab HUD canvas safety (missing measureText/ellipse & MG.blit.smooth === 0)
      dm81.fightSetInput(0, { r: true });
      step81(30);
      dm81.fightSetInput(0, { r: false, d: true }); step81(2);
      dm81.fightSetInput(0, { d: true, r: true }); step81(2);
      dm81.fightSetInput(0, { d: false, r: true }); step81(2);
      dm81.fightSetInput(0, { r: false, lp: true });
      omitExtra81 = true;
      dm81.MG.blit = null;
      step81(3);
      dm81.fightSetInput(0, { lp: false });
      step81(20);
      const qcfFs = dm81.fightState();
      assert.strictEqual(qcfFs.f[0].lastMoveName, "SYNTH PALM", "QCF motion triggers named .cmd special move");
      assert(qcfFs.f[0].inputTape.length >= 3, "Training inputTape records motion history");
      assert.strictEqual(dm81.MG.blit.smooth, 0, "Training Lab HUD keeps MG.blit.smooth === 0");
      omitExtra81 = false;

      // 6. Best-of-3 Versus/Arcade round progression + superMeter preserved + PERFECT K.O.! + DOUBLE K.O.!
      const queue81 = dm81.fightArcadeQueue([], ["KFM81"], ["demo:synth_striker", "demo:beat_breaker"], "demo:synth_striker");
      assert(queue81.length >= 2, "Arcade queue builds >= 2 opponents");
      dm81.fightStart({ mode: "arcade", cpuMode: "stand", rhythmBonus: false, roundsToWin: 2, arcadeQueue: queue81, arcadeStageIdx: 0 });
      for (let rep = 0; rep < 14 && dm81.fightState().winner < 0; rep++) {
        dm81.fightSetInput(0, { r: true }); step81(12);
        const useSp = dm81.fightState().f[0].superMeter >= 500;
        dm81.fightSetInput(0, { r: false, sp: useSp, hp: !useSp }); step81(2);
        dm81.fightSetInput(0, { sp: false, hp: false }); step81(34);
      }
      const r1Ko = dm81.fightState();
      assert.strictEqual(r1Ko.winner, 0);
      assert.strictEqual(r1Ko.perfectRound, true, "Unhurt KO sets perfectRound=true");
      assert.deepStrictEqual([...r1Ko.wins], [1, 0]);
      step81(110);
      const r2Start = dm81.fightState();
      assert.strictEqual(r2Start.round, 2, "Auto-advances to Round 2 after post-KO countdown");
      assert.strictEqual(r2Start.winner, -1);
      assert(r2Start.f[0].superMeter > 0, "superMeter carries over between rounds");
      for (let rep = 0; rep < 14 && dm81.fightState().winner < 0; rep++) {
        dm81.fightSetInput(0, { r: true }); step81(12);
        const useSp = dm81.fightState().f[0].superMeter >= 500;
        dm81.fightSetInput(0, { r: false, sp: useSp, hp: !useSp }); step81(2);
        dm81.fightSetInput(0, { sp: false, hp: false }); step81(34);
      }
      step81(110);
      const matchEnd = dm81.fightState();
      assert.strictEqual(matchEnd.matchWinner, 0, "2 round wins resolves matchWinner=0");
      assert.strictEqual(matchEnd.arcade.stageClear, true, "Arcade stageClear becomes true on match win");
      assert.strictEqual(matchEnd.arcade.streak, 1);

      // Double KO check
      dm81.fightStart({ mode: "versus", cpuMode: "stand", rhythmBonus: false, roundsToWin: 2 });
      dm81.fightSetInput(0, { r: true }); step81(42);
      dm81.fightSetInput(0, { r: false });
      dm81.MG.brawler.f[0].hp = 10; dm81.MG.brawler.f[1].hp = 10;
      dm81.fightSetInput(0, { lp: true });
      dm81.fightSetCpu("p2");
      dm81.fightSetInput(1, { lp: true });
      step81(5);
      dm81.fightSetInput(0, { lp: false }); dm81.fightSetInput(1, { lp: false });
      step81(15);
      const dko = dm81.fightState();
      assert.strictEqual(dko.doubleKo, true, "Simultaneous KO triggers doubleKo");
      assert.strictEqual(dko.winner, 2);

      // prefers-reduced-motion disables hit-shake
      reducedMotion81 = true;
      dm81.MG.brawler.shakeTicks = 10; dm81.MG.brawler.shakeAmp = 6;
      step81(2);
      assert.strictEqual(dm81.MG.cam.shakeX, 0, "prefers-reduced-motion keeps hit-shake at 0");
      reducedMotion81 = false;

      // Pass 82 Game Feel: 1) Hitstop input buffer + Magic Series cancel (light -> heavy -> special) + combo scaling + popups
      dm81.fightStart({ mode: "training", cpuMode: "stand", rhythmBonus: false, trainingHud: true });
      dm81.fightSetInput(0, { r: true }); step81(46);
      dm81.fightSetInput(0, { r: false, lp: true }); step81(6);
      assert(dm81.fightState().hitstop > 0, "Light hit triggers crisp hitstop");
      // Buffer Heavy inside hitstop, then release lp and let cancel fire
      dm81.fightSetInput(0, { lp: false, hp: true }); step81(12);
      dm81.fightSetInput(0, { hp: false, sp: true }); step81(3);
      dm81.fightSetInput(0, { sp: false }); step81(22);
      const chainFs = dm81.fightState();
      assert(chainFs.f[0].comboCount >= 3, `Magic Series cancel reaches 3+ hits (got ${chainFs.f[0].comboCount})`);
      assert(chainFs.f[0].superMeter >= 150, `Combo + First Attack builds meter (${chainFs.f[0].superMeter})`);
      assert(chainFs.camZoom >= 1.0, `Dynamic camera stays >= 1.0 to avoid stage edge void (${chainFs.camZoom})`);

      // Pass 82: 2) QCF Projectile spawn + Midscreen Clash!
      dm81.fightStart({ mode: "2p", cpuMode: "p2", rhythmBonus: false });
      dm81.fightSetInput(0, { sp: true });
      dm81.fightSetInput(1, { sp: true });
      step81(8);
      assert.strictEqual(dm81.fightState().projectiles, 2, "Both fighters spawn energy projectiles on Special");
      dm81.fightSetInput(0, { sp: false });
      dm81.fightSetInput(1, { sp: false });
      step81(26);
      const clashFs = dm81.fightState();
      assert.strictEqual(clashFs.projectiles, 0, "Opposing projectiles clash and cancel out midscreen");
      assert([...clashFs.popups].some(t => t.includes("CLASH")), `CLASH! popup triggered (${[...clashFs.popups].join(",")})`);

      // Pass 82: 3) Beat Parry (0 chip, +120+ meter) vs Close Throw breaking Guard
      dm81.fightStart({ mode: "2p", cpuMode: "p2", rhythmBonus: false });
      dm81.fightSetInput(0, { r: true }); step81(46);
      dm81.fightSetInput(0, { r: false, hp: true }); step81(2);
      dm81.fightSetInput(1, { grd: true }); step81(4);
      dm81.fightSetInput(0, { hp: false });
      dm81.fightSetInput(1, { grd: false }); step81(12);
      const parryFs = dm81.fightState();
      assert.strictEqual(parryFs.f[1].hp, 1000, "Beat Parry negates heavy attack chip damage completely");
      assert(parryFs.f[1].superMeter >= 120, `Beat Parry rewards meter (${parryFs.f[1].superMeter})`);
      assert([...parryFs.popups].some(t => t.includes("PARRY")), "PARRY! popup displayed");

      // Throw breaks CPU: Guard
      dm81.fightStart({ mode: "training", cpuMode: "guard", rhythmBonus: false });
      dm81.fightSetInput(0, { r: true }); step81(50);
      dm81.fightSetInput(0, { r: false, lp: true, hp: true }); step81(4);
      dm81.fightSetInput(0, { lp: false, hp: false }); step81(16);
      const throwFs = dm81.fightState();
      assert(throwFs.f[1].hp < 950, `Close Throw breaks Guard (${throwFs.f[1].hp})`);
      assert([...throwFs.popups].some(t => t.includes("THROW")), "THROW! popup displayed");

      // Pass 82: 4) Sweep knockdown, Super Flash freeze, KO slow-motion & reactive Sparring AI
      dm81.fightStart({ mode: "training", cpuMode: "stand", rhythmBonus: false });
      dm81.fightSetInput(0, { r: true }); step81(46);
      dm81.fightSetInput(0, { r: false, d: true, hp: true }); step81(6);
      assert.strictEqual(dm81.fightState().f[0].atkKind, "sweep", "Down+HP triggers Sweep");
      dm81.fightSetInput(0, { d: false, hp: false }); step81(10);
      assert.strictEqual(dm81.fightState().f[1].state, "knockdown", "Sweep puts defender into knockdown/juggle");

      dm81.MG.brawler.f[0].superMeter = 700;
      step81(45);
      dm81.fightSetInput(0, { sp: true }); step81(2);
      assert(dm81.fightState().superFlash > 0, "Hyper attack triggers Super Flash dramatic freeze");
      dm81.fightSetInput(0, { sp: false }); step81(15);

      // KO Slow-Mo check
      dm81.fightStart({ mode: "versus", cpuMode: "stand", rhythmBonus: false });
      dm81.fightSetInput(0, { r: true }); step81(48);
      dm81.fightSetInput(0, { r: false });
      dm81.MG.brawler.f[1].hp = 40;
      dm81.fightSetInput(0, { hp: true }); step81(8);
      dm81.fightSetInput(0, { hp: false }); step81(6);
      assert(dm81.fightState().koFreeze > 0, "K.O. triggers slow-motion freeze");

      // Reactive Sparring AI checks (closes gap or zones)
      dm81.fightStart({ mode: "versus", cpuMode: "sparring", rhythmBonus: true });
      const aiStartX = dm81.fightState().f[1].x;
      step81(35);
      const aiAfter = dm81.fightState();
      assert(aiAfter.f[1].x < aiStartX || aiAfter.projectiles > 0 || aiAfter.f[1].state !== "idle", "Sparring AI actively closes distance or zones");
      assert.strictEqual(dm81.MG.blit.smooth, 0, "Pass 82 keeps MG.blit.smooth === 0");

      // Pass 83: DayFight! Guard Crush, Wall Bounce, Super Jump, Taunt & guardCrush foley
      dm81.fightStart({ mode: "training", cpuMode: "guard", rhythmBonus: false });
      dm81.fightSetInput(0, { r: true }); step81(50);
      dm81.fightSetInput(0, { r: false });
      dm81.MG.brawler.f[1].guardGauge = 14;
      dm81.drainFightSounds();
      dm81.fightSetInput(0, { hp: true }); step81(8);
      dm81.fightSetInput(0, { hp: false }); step81(6);
      const gcFs = dm81.fightState();
      const gcSfx = dm81.drainFightSounds();
      assert([...gcFs.popups].some(t => t.includes("GUARD CRUSH")), `Guard Gauge <= 0 triggers GUARD CRUSH! (${[...gcFs.popups].join(",")})`);
      assert.strictEqual(gcFs.f[1].state, "hit", "Guard Crush leaves defender wide open in hitstun");
      assert(gcSfx.some(e => e.kind === "guardCrush"), "Guard Crush emits 'guardCrush' sound event");

      // Wall Bounce near stage edge
      dm81.fightStart({ mode: "training", cpuMode: "stand", rhythmBonus: false });
      const wbR = dm81.fightBounds().right;
      dm81.MG.chars[0].x = wbR - 52; dm81.MG.chars[1].x = wbR - 10;
      dm81.fightSetInput(0, { r: true }); step81(4);
      dm81.fightSetInput(0, { r: false, d: true, hp: true }); step81(8);
      dm81.fightSetInput(0, { d: false, hp: false }); step81(14);
      const wbFs = dm81.fightState();
      assert([...wbFs.popups].some(t => t.includes("WALL BOUNCE")), `Corner slam triggers WALL BOUNCE! (${[...wbFs.popups].join(",")})`);

      // Super Jump (d -> u) & Taunt (tnt)
      dm81.fightStart({ mode: "training", cpuMode: "stand", rhythmBonus: false });
      dm81.fightSetInput(0, { d: true }); step81(3);
      dm81.fightSetInput(0, { d: false, u: true }); step81(3);
      assert.strictEqual(dm81.MG.brawler.f[0].superJump, true, "Down -> Up triggers Super Jump");
      dm81.fightSetInput(0, { u: false }); step81(48);
      const preTntMeter = dm81.fightState().f[0].superMeter;
      dm81.fightSetInput(0, { tnt: true }); step81(3);
      dm81.fightSetInput(0, { tnt: false });
      const tntFs = dm81.fightState();
      assert([...tntFs.popups].some(t => t.includes("TAUNT")), "Taunt displays TAUNT! popup");
      assert(tntFs.f[0].superMeter > preTntMeter, "Taunt awards meter bonus");

      // Pass 83: DayDayRevolution / DayMania burst, comboAt, shakeAt & hitSfx checks
      const stepLex83 = getLex(p81, ["sp", "stepJudge", "mineHit", "stepPlayHitSfx", "stepScoreReset"]);
      stepLex83.stepScoreReset();
      stepLex83.stepJudge({ lane: 1, done: false }, 7, 1000, stepLex83.sp);
      assert.strictEqual(stepLex83.sp.bursts.length, 1, "stepJudge spawns receptor hit burst");
      assert.strictEqual(stepLex83.sp.comboAt, 1000, "stepJudge updates comboAt timestamp for combo pop");
      stepLex83.sp.combo = 22;
      stepLex83.stepJudge({ lane: 2, done: false }, 230, 1100, stepLex83.sp);
      assert.strictEqual(stepLex83.sp.shakeAt, 1100, "Breaking 20+ combo triggers micro-shake timestamp");
      stepLex83.mineHit({ lane: 0, done: false }, 1200, stepLex83.sp);
      assert.strictEqual(stepLex83.sp.shakeAt, 1200, "Mine hit triggers micro-shake timestamp");
      assert(stepLex83.sp.bursts.length >= 3, "Mine hit spawns burst");
      stepLex83.sp.hitSfx = true;
      assert.strictEqual(stepLex83.stepPlayHitSfx("hit"), false, "stepPlayHitSfx fails safely without AudioContext");
      stepLex83.sp.hitSfx = false;

      // Pass 84: Real-character HD 720p normalization, non-standard AIR actions, real projectile sprites, real stage bounds & round intro
      const p84Log = [];
      const dm84 = dm81;
      dm84.fightStop(); dm84.freeChars(); dm84.free();
      dm84.MG.blit = null;
      const pal84 = new Uint8Array(1024); pal84[4] = 80; pal84[5] = 220; pal84[6] = 255; pal84[7] = 255;
      // Mirror Elecbyte kfm720 (1280x720, 4x sprite 188x424, walk.fwd=9.6, jump.neu=-33.6, yaccel=1.76, ground=60/64)
      const kfm720Cns = "[Data]\nlife=1000\nattack=100\ndefence=100\n[Size]\nxscale=1\nyscale=1\nground.back=60\nground.front=64\n[Velocity]\nwalk.fwd=9.6\nwalk.back=-8.8\njump.neu=0,-33.6\njump.fwd=10\njump.back=-10.2\n[Movement]\nyaccel=1.76\nairjump.num=1\n";
      const kfm720Air = "[Begin Action 0]\nClsn2Default: 1\nClsn2[0] = -40, -400, 40, 0\n0,0, 0,0, 8\n[Begin Action 41]\n0,0, 0,0, 8\n[Begin Action 190]\n0,0, 0,0, 8\n[Begin Action 200]\nClsn2Default: 1\nClsn2[0] = -40, -400, 40, 0\nClsn1: 1\nClsn1[0] = 20, -320, 220, -80\n200,0, 0,0, 8\n[Begin Action 5120]\n0,0, 0,0, 8\n";
      const kfm720Sff = p81.mugenBuildSffV2([pal84], [
        { g: 0, n: 0, w: 188, h: 424, ax: 72, ay: 420, pixels: new Uint8Array(188 * 424).fill(1) },
        { g: 200, n: 0, w: 244, h: 424, ax: 56, ay: 420, pixels: new Uint8Array(244 * 424).fill(1) },
      ]);
      // Mirror SF3_Ryu non-standard actions (201/451/601/701/801/1001/1011 proj/1161 hyper proj/5120 wakeup) + Kung_Fu_Girl 700 parry
      const ryuAir = "[Begin Action 0]\nClsn2Default: 1\nClsn2[0] = -33, -101, 32, 0\n0,0, 0,0, 6\n[Begin Action 10]\n0,0, 0,0, 4\n[Begin Action 11]\n0,0, 0,0, 6\n[Begin Action 12]\n0,0, 0,0, 4\n[Begin Action 40]\n0,0, 0,0, 4\n[Begin Action 41]\n0,0, 0,0, 8\n[Begin Action 47]\n0,0, 0,0, 4\n[Begin Action 191]\n0,0, 0,0, 8\n[Begin Action 201]\nClsn2Default: 1\nClsn2[0] = -30, -100, 30, 0\nClsn1: 1\nClsn1[0] = 8, -80, 68, -40\n200,0, 0,0, 8\n[Begin Action 451]\nClsn2Default: 1\nClsn2[0] = -36, -68, 36, 0\nClsn1: 1\nClsn1[0] = 10, -28, 86, 0\n450,0, 0,0, 8\n[Begin Action 601]\nClsn1: 1\nClsn1[0] = 8, -60, 64, -10\n200,0, 0,0, 8\n[Begin Action 700]\nClsn2Default: 1\nClsn2[0] = -28, -96, 28, 0\n0,0, 0,0, 8\n[Begin Action 701]\nClsn2Default: 1\nClsn2[0] = -28, -96, 28, 0\n0,0, 0,0, 8\n[Begin Action 801]\nClsn1: 1\nClsn1[0] = 4, -84, 54, -20\n200,0, 0,0, 8\n[Begin Action 1001]\nClsn2Default: 1\nClsn2[0] = -30, -100, 30, 0\n0,0, 0,0, 8\n[Begin Action 1011]\nClsn1Default: 1\nClsn1[0] = -21, -70, 7, -41\nClsn2Default: 1\nClsn2[0] = -21, -70, 7, -41\n1010,0, 0,0, 2\n1010,1, 0,0, 2\n1010,0, 0,0, 2\n1010,1, 0,0, 2\n[Begin Action 1161]\nClsn1Default: 1\nClsn1[0] = -21, -70, 7, -41\nClsn2Default: 1\nClsn2[0] = -21, -70, 7, -41\n1010,0, 0,0, 2\n1010,1, 0,0, 2\n1010,0, 0,0, 2\n1010,1, 0,0, 2\n[Begin Action 1201]\nClsn1: 1\nClsn1[0] = -10, -84, 58, -16\n200,0, 0,0, 8\n[Begin Action 2230]\nClsn1: 1\nClsn1[0] = 6, -98, 56, -24\n200,0, 0,0, 8\n[Begin Action 5120]\n0,0, 0,0, 8\n";
      const ryuSff = p81.mugenBuildSffV2([pal84], [
        { g: 0, n: 0, w: 78, h: 106, ax: 40, ay: 105, pixels: new Uint8Array(78 * 106).fill(1) },
        { g: 200, n: 0, w: 96, h: 106, ax: 40, ay: 105, pixels: new Uint8Array(96 * 106).fill(1) },
        { g: 450, n: 0, w: 112, h: 72, ax: 48, ay: 70, pixels: new Uint8Array(112 * 72).fill(1) },
        { g: 1010, n: 0, w: 58, h: 48, ax: 35, ay: 78, pixels: new Uint8Array(58 * 48).fill(1) },
        { g: 1010, n: 1, w: 96, h: 42, ax: 77, ay: 75, pixels: new Uint8Array(96 * 42).fill(1) },
      ]);

      const st720Sff = p81.mugenBuildSffV2([pal84], [{ g: 0, n: 0, w: 1280, h: 720, ax: 640, ay: 0, pixels: new Uint8Array(1280 * 720).fill(1) }]);
      const mkStage84 = (id, defTxt, w = 320, h = 240) => {
        dm84.FILES.set(`${id}/${id}.def`, new Blob([defTxt]));
        dm84.FILES.set(`${id}/${id}.sff`, new Blob([w === 1280 ? st720Sff : p81.mugenBuildSffV2([pal84], [{ g: 0, n: 0, w, h, ax: w >> 1, ay: h, pixels: new Uint8Array(w * h).fill(1) }])]));
      };
      mkStage84("tr720", '[Info]\nname="Training Room 720"\n[Camera]\nboundleft=-500\nboundright=500\nverticalfollow=0.85\n[PlayerInfo]\np1startx=-280\np2startx=280\nleftbound=-4000\nrightbound=4000\n[Bound]\nscreenleft=60\nscreenright=60\n[StageInfo]\nzoffset=660\nlocalcoord=1280,720\n[BGdef]\nspr=tr720.sff\n[BG 0]\ntype=normal\nspriteno=0,0\n', 1280, 720);
      mkStage84("zenan", '[Info]\nname="Zenan Bridge"\n[Camera]\nboundleft=-280\nboundright=280\n[PlayerInfo]\nleftbound=-1000\nrightbound=1000\n[Bound]\nscreenleft=15\nscreenright=15\n[StageInfo]\nzoffset=170\nlocalcoord=320,240\n[BGdef]\nspr=zenan.sff\n[BG 0]\ntype=normal\nspriteno=0,0\n');
      mkStage84("magus", '[Info]\nname="Magus Castle"\n[Camera]\nboundleft=-40\nboundright=40\n[Bound]\nscreenleft=15\nscreenright=15\n[StageInfo]\nzoffset=210\nlocalcoord=320,240\n[BGdef]\nspr=magus.sff\n[BG 0]\ntype=normal\nspriteno=0,0\n');
      mkStage84("elev", '[Info]\nname="Black Omen Elevator"\n[Camera]\nboundleft=-5\nboundright=5\n[Bound]\nscreenleft=15\nscreenright=15\n[StageInfo]\nzoffset=180\nlocalcoord=320,240\n[BGdef]\nspr=elev.sff\n[BG 0]\ntype=normal\nspriteno=0,0\n');

      dm84.MG.list = [
        { id: "tr720", folder: "tr720", def: "tr720.def", name: "Training Room 720" },
        { id: "zenan", folder: "zenan", def: "zenan.def", name: "Zenan Bridge" },
        { id: "magus", folder: "magus", def: "magus.def", name: "Magus Castle" },
        { id: "elev", folder: "elev", def: "elev.def", name: "Black Omen Elevator" },
      ];
      dm84.MG.listed = true;
      await dm84.load("tr720");

      await dm84.loadChar(0, { id: "kfm720_test", name: "KFM720", def: "k.def", cnsText: kfm720Cns, files: [{ rel: "k.def", blob: new Blob(['[Info]\nname="KFM720"\nlocalcoord=1280,720\n[Files]\nsprite=k.sff\nanim=k.air\n']) }, { rel: "k.air", blob: new Blob([kfm720Air]) }, { rel: "k.sff", blob: new Blob([kfm720Sff]) }], config: { x: -64, flip: false } });
      await dm84.loadChar(1, { id: "ryu_test", name: "SF3 Ryu", def: "r.def", cnsText: "[Data]\nlife=1150\n[Velocity]\nwalk.fwd=3.25\nwalk.back=-2.5\njump.neu=0,-8.6\n[Movement]\nyaccel=0.515\n", files: [{ rel: "r.def", blob: new Blob(['[Info]\nname="SF3 Ryu"\nlocalcoord=320,240\n[Files]\nsprite=r.sff\nanim=r.air\n']) }, { rel: "r.air", blob: new Blob([ryuAir]) }, { rel: "r.sff", blob: new Blob([ryuSff]) }], config: { x: 64, flip: true } });

      const cv84 = mkCv81(1280, 720);
      const ctx84 = cv84.getContext("2d");
      dm84.MG.t0 = 0; dm84.MG.lastPaintMs = 0; dm84.MG.tickAcc = 0;
      let t84 = 100000;
      const step84 = n => { for (let i = 0; i < n; i++) { t84 += 16.67; dm84.paint(ctx84, 1280, 720, t84, {}); } };
      step84(1);

      const cs84 = dm84.charState();
      assert.strictEqual(cs84[1].sem.light, 201, "Resolves Ryu non-standard light 201");
      assert.strictEqual(cs84[1].sem.sweep, 451, "Resolves Ryu non-standard sweep 451");
      assert.strictEqual(cs84[1].sem.parry, 700, "Resolves dedicated parry 700 first");
      assert.strictEqual(cs84[1].sem.throwAtk, 801, "Resolves Ryu non-standard throw 801");
      assert.strictEqual(cs84[1].sem.projAct, 1011, "Resolves real .air Hadouken projectile sprite 1011");
      assert.strictEqual(cs84[1].sem.hyperProjAct, 1161, "Resolves real .air EX projectile sprite 1161");
      assert.strictEqual(cs84[1].sem.wakeup, 5120, "Resolves wakeup animation 5120");

      dm84.fightStart({ mode: "versus", cpuMode: "stand", rhythmBonus: false, intro: true });
      const b720 = dm84.fightBounds();
      assert(b720.right >= 260 && b720.left <= -260, `training_room_720 scaled bounds (${b720.left}..${b720.right})`);

      // Round intro choreography check (ROUND 1 -> FIGHT!)
      const stIntro0 = dm84.fightState();
      assert.strictEqual(stIntro0.introTicks, 46, "Round intro starts at 46 ticks");
      assert.strictEqual(stIntro0.f[0].state, "intro");
      const evIntro0 = dm84.drainFightSounds();
      assert(evIntro0.some(e => e.announcer === "round1"), "Emits round1 motif cue");
      step84(32); // 46 -> 14: FIGHT!
      const evFight = dm84.drainFightSounds();
      assert(evFight.some(e => e.announcer === "fight"), "Emits fight motif cue at introTicks === 14");
      step84(14); // finishes intro (14 -> 0)
      assert.strictEqual(dm84.fightState().introTicks, 0);

      // Mixed 720p (kfm720 424px) vs 240p (ryu 106px) visual alignment + kfm720 jump lift & yaccel normalization
      const c0Rect = dm84.charState()[0].lastRect, c1Rect = dm84.charState()[1].lastRect;
      assert(Math.abs(c0Rect.h - c1Rect.h) < 1.5, `720p kfm720 (h=${c0Rect.h}) matches 240p Ryu (h=${c1Rect.h})`);
      assert(Math.abs(c0Rect.footY - c1Rect.footY) < 1.5, "Both 720p and 240p fighters share exact floorY");
      dm84.fightSetInput(0, { r: true }); step84(10); dm84.fightSetInput(0, { r: false });
      assert(dm84.fightState().f[0].x > -42 && dm84.fightState().f[0].x < -38, `kfm720 walkFwd=9.6 normalizes to 2.4/tick (got x=${dm84.fightState().f[0].x})`);
      dm84.fightSetInput(0, { u: true }); step84(4); dm84.fightSetInput(0, { u: false });
      assert(dm84.fightState().f[0].y < -24, `kfm720 jumpVy=-33.6 & yaccel=1.76 normalize cleanly (y=${dm84.fightState().f[0].y})`);
      step84(42);
      assert.strictEqual(dm84.fightState().f[0].y, 0);

      // SF3_Ryu fires real .air Hadouken sprite (1011) + logs proj-sprite blit
      dm84.fightStart({ mode: "2p", cpuMode: "p2", rhythmBonus: false });
      dm84.MG.chars[0].x = -80; dm84.MG.chars[1].x = 80;
      p84Log.length = 0;
      dm84.fightSetInput(1, { sp: true }); step84(6);
      dm84.fightSetInput(1, { sp: false }); step84(4);
      assert(dm84.MG.brawler.projectiles.some(p => p.actNo === 1011), "Ryu special spawns projectile with real .air action 1011");
      assert(dm84.MG.blit.kinds["proj-sprite"] > 0, "mgDrawProjectiles renders real .air projectile sprite");
      assert.strictEqual(dm84.MG.blit.smooth, 0, "Real sprite projectile keeps MG.blit.smooth === 0");

      // Beat Parry sets action 700 & Sweep knockdown plays wakeup 5120
      dm84.fightStart({ mode: "2p", cpuMode: "p2", rhythmBonus: false });
      dm84.MG.chars[0].x = -20; dm84.MG.chars[1].x = 20;
      dm84.fightSetInput(1, { grd: true }); dm84.fightSetInput(0, { hp: true }); step84(6);
      dm84.fightSetInput(1, { grd: false }); dm84.fightSetInput(0, { hp: false });
      assert.strictEqual(dm84.charState()[1].actNo, 700, "Beat Parry plays action 700 pose");
      assert([...dm84.fightState().popups].some(t => t.includes("PARRY")));
      step84(28);
      dm84.fightSetInput(0, { d: true, hp: true }); step84(7); dm84.fightSetInput(0, { d: false, hp: false });
      assert.strictEqual(dm84.fightState().f[1].state, "knockdown");
      step84(36);
      assert.strictEqual(dm84.fightState().f[1].state, "wakeup", "Knockdown transitions to wakeup state");
      assert.strictEqual(dm84.charState()[1].actNo, 5120, "Wakeup state plays action 5120");
      step84(14);
      assert.strictEqual(dm84.fightState().f[1].state, "idle");

      // Real stage bounds & screen separation across zenan_bridge, magus_castle, black_omen_elevator
      await dm84.load("zenan");
      const bZen = dm84.fightBounds();
      assert(bZen.right >= 400 && bZen.left <= -400, `Zenan Bridge wide bounds (${bZen.left}..${bZen.right})`);
      dm84.fightStart({ mode: "2p", cpuMode: "p2", rhythmBonus: false });
      dm84.MG.chars[0].x = -100; dm84.MG.chars[1].x = 180;
      dm84.fightSetInput(0, { l: true }); dm84.fightSetInput(1, { r: true }); step84(40);
      dm84.fightSetInput(0, { l: false }); dm84.fightSetInput(1, { r: false });
      const sepZen = Math.abs(dm84.fightState().f[1].x - dm84.fightState().f[0].x);
      assert(sepZen <= bZen.maxSep + 0.5, `Wide stage clamps max separation (${sepZen} <= ${bZen.maxSep})`);
      // Projectile stays alive past 175 when fighters are at +220 on Zenan Bridge
      dm84.MG.chars[0].x = 200; dm84.MG.chars[1].x = 320;
      dm84.fightSetInput(0, { sp: true }); step84(7); dm84.fightSetInput(0, { sp: false }); step84(6);
      assert(dm84.fightState().projectiles >= 1, "Projectiles travel past x=175 on wide stages like Zenan Bridge");

      await dm84.load("magus");
      const bMag = dm84.fightBounds();
      assert(bMag.right <= 190 && bMag.right >= 175, `Magus Castle bounds (${bMag.right})`);
      await dm84.load("elev");
      const bEl = dm84.fightBounds();
      assert(bEl.right <= 155 && bEl.right >= 145, `Black Omen Elevator tight bounds (${bEl.right})`);

      dm84.fightStop();

      // Pass 85: CNS Statedef move parser, Beat Cancel, OTG, Desk Combo Lab Demo Reel, DayBet Exhibition AI-vs-AI & opaque mgSides edge fill
      const dm85 = dm84;
      const hdMoves = dm85.parseCharMoves(
        '[Statedef 1000]\nanim=1000\n[State 1000, Vel]\ntype=VelSet\nx=24\n[State 1000, Hit1]\ntype=HitDef\ndamage=90, 4\nground.velocity=-16, -14\npausetime=15,15\nfall=1\n[State 1000, Hit2]\ntype=HitDef\ndamage=85, 4\nground.velocity=-28, -38\npausetime=15,15\nfall=1\n[Statedef 3000]\nanim=3000\n[State 3000, SP]\ntype=SuperPause\ntime=40\n[State 3000, Hit]\ntype=HitDef\ndamage=155, 12\nground.velocity=-1.2 * 5 * Const(Size.XScale), -12\npausetime=12,12\nfall=1\n',
        1280
      );
      assert(hdMoves.size >= 2, "parseCharMoves extracts CNS Statedefs");
      assert.strictEqual(hdMoves.get(1000).hitCount, 2, "Multi-HitDef count parsed");
      assert(Math.abs(hdMoves.get(1000).gvx - (-4)) < 0.1 && Math.abs(hdMoves.get(1000).gvy - (-9.5)) < 0.1, "720p CNS hit velocities normalize by 320/1280");
      assert(Math.abs(hdMoves.get(1000).moveVx - 6) < 0.1, "VelSet normalized from 24 to 6");
      assert.strictEqual(hdMoves.get(3000).hasSuperPause, true, "SuperPause parsed");
      assert(Math.abs(hdMoves.get(3000).gvx - (-1.5)) < 0.1, "arithmetic Const(Size.XScale) velocity normalized");

      await dm85.loadChar(0, { id: "ryu85", name: "SF3 Ryu", def: "r.def", cnsText: "[Data]\nlife=1150\n[Velocity]\nwalk.fwd=3.25\nwalk.back=-2.5\njump.neu=0,-8.6\n[Movement]\nyaccel=0.515\n[Statedef 1001]\nanim=1001\n[State 1001, H]\ntype=HitDef\ndamage=95, 6\nground.velocity=-6, -5\npausetime=10,10\nfall=1\n[Statedef 3000]\nanim=3000\n[State 3000, S]\ntype=SuperPause\ntime=36\n[State 3000, H]\ntype=HitDef\ndamage=210, 14\nground.velocity=-9, -12\npausetime=14,14\nfall=1\n", files: [{ rel: "r.def", blob: new Blob(['[Info]\nname="SF3 Ryu"\nlocalcoord=320,240\n[Files]\nsprite=r.sff\nanim=r.air\n']) }, { rel: "r.air", blob: new Blob([ryuAir]) }, { rel: "r.sff", blob: new Blob([ryuSff]) }], config: { x: -64, flip: false } });
      await dm85.loadChar(1, { id: "kfm85", name: "KFM720", def: "k.def", cnsText: kfm720Cns, files: [{ rel: "k.def", blob: new Blob(['[Info]\nname="KFM720"\nlocalcoord=1280,720\n[Files]\nsprite=k.sff\nanim=k.air\n']) }, { rel: "k.air", blob: new Blob([kfm720Air]) }, { rel: "k.sff", blob: new Blob([kfm720Sff]) }], config: { x: 64, flip: true } });

      // Test Beat Cancel & OTG pickup
      await dm85.load("tr720");
      dm85.fightStart({ mode: "training", cpuMode: "stand", rhythmBonus: false, trainingHud: true });
      dm85.MG.chars[0].x = -18; dm85.MG.chars[1].x = 18;
      dm85.MG.brawler.f[0].superMeter = 1000;
      dm85.fightSetInput(0, { hp: true }); step84(6); dm85.fightSetInput(0, { hp: false });
      dm85.fightSetInput(0, { r: true, grd: true }); step84(10); dm85.fightSetInput(0, { r: false, grd: false });
      const bcSt = dm85.fightState();
      assert(bcSt.f[0].superMeter <= 820, "Beat Cancel consumes 250 meter");
      assert(bcSt.popups.some(t => t.includes("BEAT CANCEL")) || bcSt.f[0].inputTape.some(e => e.btn === "BC"), "Beat Cancel logs BC & popup");
      step84(20);
      dm85.MG.chars[0].x = -18; dm85.MG.chars[1].x = 18;
      dm85.fightSetInput(0, { d: true, hp: true }); step84(6); dm85.fightSetInput(0, { d: false, hp: false });
      for (let w = 0; w < 45 && !(dm85.fightState().f[1].state === "knockdown" && dm85.MG.chars[1].y >= -1); w++) step84(1);
      dm85.MG.chars[0].x = dm85.MG.chars[1].x - 28;
      dm85.fightSetInput(0, { d: true, hp: true }); step84(8); dm85.fightSetInput(0, { d: false, hp: false });
      assert(dm85.fightState().popups.some(t => t.includes("OTG")), "OTG sweeps grounded knockdown opponent");

      // Test Deterministic Desk Combo Showcase Reel (Trial 2)
      dm85.fightStartComboDemo(2, { loop: false });
      let maxCombo85 = 0;
      for (let s = 0; s < 140; s++) {
        step84(1);
        maxCombo85 = Math.max(maxCombo85, dm85.fightState().f[0].comboCount || 0);
      }
      const demoDone = dm85.fightState();
      assert(maxCombo85 >= 4, `Desk Combo Reel lands >= 4 hit combo (got ${maxCombo85})`);
      assert(demoDone.comboLab.stepIdx >= 4, `Desk Combo Reel progresses trial steps (stepIdx=${demoDone.comboLab.stepIdx})`);
      assert.strictEqual(dm85.MG.blit.smooth, 0, "Desk Combo Reel keeps MG.blit.smooth === 0");

      // Test DayBet Exhibition AI-vs-AI with archetypes (no stalling)
      dm85.fightStart({ mode: "exhibition", cpuMode: "sparring", rhythmBonus: true, intro: false, exhibition: { betOpen: false, archetypes: ["rushdown", "parry"], odds: [1.7, 2.1], streaks: [2, 0] } });
      step84(160);
      const exSt = dm85.fightState();
      assert(exSt.f[0].hp < 1000 || exSt.f[1].hp < 1000, `Exhibition AI-vs-AI engages & deals damage (hp=${exSt.f[0].hp}/${exSt.f[1].hp})`);
      assert.strictEqual(dm85.MG.blit.smooth, 0, "Exhibition keeps MG.blit.smooth === 0");

      // Test opaque background layer priority in mgSides (4:3 widescreen edge fill)
      mkStage84("magussides", '[Info]\nname="Magus Sides"\n[Camera]\nboundleft=-40\nboundright=40\n[StageInfo]\nzoffset=210\nlocalcoord=320,240\n[BGdef]\nspr=magussides.sff\n[BG Sky]\ntype=normal\nspriteno=0,0\nmask=0\n[BG Tree]\ntype=normal\nspriteno=0,0\nstart=-220,0\nmask=1\n');
      dm85.MG.list.push({ id: "magussides", folder: "magussides", def: "magussides.def", name: "Magus Sides" });
      await dm85.load("magussides");
      dm85.paint(ctx84, 1280, 720, t84 += 20, {});
      assert(dm85.MG.stage && dm85.MG.stage.ok && dm85.MG.stage.elems.length >= 2, `magussides stage loaded (ok=${dm85.MG.stage?.ok} elems=${dm85.MG.stage?.elems?.length} warn=${JSON.stringify(dm85.MG.stage?.warnings)})`);
      assert.strictEqual(dm85.MG.stage.elems[0].coverOpaque, true, "Non-masked BG marks coverOpaque=true");
      assert.strictEqual(dm85.MG.stage.elems[1].coverOpaque, false, "Masked BG marks coverOpaque=false");

      dm85.fightStop();

      // Pass 86: PlaySnd CNS extraction, Frame Advantage Bar data, Dummy Lab Record/Play/Reversal, Recipe JSON, Tournament Bracket & Twitch Channel Points
      const sndMoves = dm85.parseCharMoves(
        '[Statedef 1001]\nanim=1001\n[State 1001, S1]\ntype=PlaySnd\nvalue=S200,0\n[State 1001, F1]\ntype=PlaySnd\nvalue=F5,1\n[State 1001, I1]\ntype=PlaySnd\nvalue=S1000,ifElse(Random<500,2,3)\n[State 1001, H]\ntype=HitDef\ndamage=80,5\n',
        320
      );
      const sm1001 = sndMoves.get(1001);
      assert(sm1001 && Array.isArray(sm1001.snds) && sm1001.snds.length >= 3, "PlaySnd entries parsed from Statedef");
      assert.strictEqual(sm1001.snds[0].g, 200);
      assert.strictEqual(sm1001.snds[0].n, 0);
      assert.strictEqual(sm1001.snds[0].isFightFx, false);
      assert.strictEqual(sm1001.snds[1].isFightFx, true);
      assert.strictEqual(sm1001.snds[2].n, 2, "ifElse PlaySnd expression resolves primary value");
      dm85.MG.chars[0].cnsMoves = sndMoves;
      dm85.MG.chars[0].sounds = new Map([["200,0", new Uint8Array([1, 2])], ["5,1", new Uint8Array([3])]]);
      dm85.MG.chars[0].soundKeys = ["200,0", "5,1"];
      const pickedSnd = dm85.charSndForMove(0, 1001, "special", "hit");
      assert(pickedSnd && !pickedSnd.isFightFx && pickedSnd.key === "200,0", "charSndForMove resolves character non-FightFX sound first");

      // Test Frame Advantage Bar computation + Dummy Record/Play/Reversal + Combo Recipe JSON round-trip
      dm85.fightStart({ mode: "training", cpuMode: "stand", rhythmBonus: false, trainingHud: true });
      dm85.MG.chars[0].x = -16; dm85.MG.chars[1].x = 16;
      dm85.fightSetInput(0, { lp: true }); step84(4); dm85.fightSetInput(0, { lp: false }); step84(14);
      const fdSt = dm85.fightState();
      assert(fdSt.frameData && typeof fdSt.frameData.label === "string" && fdSt.frameData.label.length > 0 && Number.isFinite(fdSt.frameData.adv), "Frame Advantage populates after strike");

      dm85.fightDummyRecord(true);
      dm85.fightSetInput(1, { l: true, lp: true }); step84(3);
      dm85.fightSetInput(1, { l: false, lp: false }); step84(2);
      dm85.fightSetInput(1, { hp: true }); step84(3);
      dm85.fightSetInput(1, { hp: false }); step84(2);
      dm85.fightDummyRecord(false);
      assert(dm85.fightState().dummyLab.frameCount >= 3, "Dummy records P2 keyframe transitions");
      dm85.fightDummyPlay(true);
      assert.strictEqual(dm85.fightState().dummyLab.playActive, true, "Dummy starts playback");
      step84(8);
      dm85.fightDummyPlay(false);
      const revMode = dm85.fightDummyReversal("dp");
      assert.strictEqual(revMode, "dp", "Dummy Reversal Trainer accepts reversal mode");

      const exportedRecipe = dm85.fightExportComboRecipe(2);
      const parsedRecipe = JSON.parse(exportedRecipe);
      parsedRecipe.name = "Custom Desk Chain";
      const impOk = dm85.fightImportComboRecipe(JSON.stringify(parsedRecipe));
      assert.strictEqual(impOk.ok, true, "Valid Combo Recipe JSON imports");
      assert.strictEqual(dm85.fightImportComboRecipe("{not-json").ok, false, "Malformed Recipe JSON fails closed");

      // Pass 87: [Quotes] parser, Rival/Victory dialogue pickers, Cutscene trigger/dismiss & auto-victory trigger
      const parsedQ = dm85.parseCharQuotes(
        '[Quotes]\nvictory2 = "Need more training!"\nvictory1 = "Hadouken supremacy!"\nvictory0 = "<script>alert(1)</script>Clean victory!"\n'
      );
      assert.deepStrictEqual(JSON.parse(JSON.stringify(parsedQ)), ["script alert(1) /script Clean victory!", "Hadouken supremacy!", "Need more training!"]);
      await dm85.loadChar(0, {
        id: "ryu87", name: "SF3 Ryu", def: "r.def",
        cnsText: '[Data]\nlife=1100\n[Quotes]\nvictory1="The answer lies in the heart of battle!"\nvictory2="Master your Parries!"\n',
        files: [{ rel: "r.def", blob: new Blob(['[Info]\nname="SF3 Ryu"\nlocalcoord=320,240\n[Arcade]\nintro.storyboard=intro.def\n[Files]\nsprite=r.sff\nanim=r.air\n']) }, { rel: "r.air", blob: new Blob([ryuAir]) }, { rel: "r.sff", blob: new Blob([ryuSff]) }],
        config: { x: -64, flip: false }
      });
      const cs87 = dm85.charState();
      assert(cs87[0].quotesCount === 2 && cs87[0].quotes[0].includes("heart of battle"), "loadChar exposes parsed [Quotes]");
      const rv87 = dm85.pickRivalDialogue(dm85.MG.chars[0], dm85.MG.chars[1], { stageLabel: "Training Room" });
      assert(rv87 && rv87.title.includes("RIVAL") && rv87.line1.includes("Hadouken"), "pickRivalDialogue generates rivalry dialogue");
      assert.strictEqual(dm85.pickVictoryQuote(dm85.MG.chars[0], dm85.MG.chars[1], { salt: 1 }), "Master your Parries!");

      dm85.triggerVsSplash({ force: true, p1Name: "Ryu", p2Name: "KFM" });
      const csTrig = dm85.triggerCutscene({ kind: "rival" });
      assert.strictEqual(csTrig.active, true);
      assert.strictEqual(dm85.vsSplashState().active, false, "triggerCutscene cleanly dismisses vsSplash");
      dm85.draw && assert.strictEqual(dm85.MG.blit.smooth, 0);
      dm85.dismissCutscene();
      assert.strictEqual(dm85.cutsceneState().active, false);

      // Verify matchWinner in versus mode auto-triggers Victory Cutscene after KO countdown
      dm85.fightStart({ mode: "versus", cpuMode: "stand", intro: false, roundsToWin: 1 });
      dm85.MG.chars[0].x = -16; dm85.MG.chars[1].x = 16;
      dm85.MG.brawler.f[1].hp = 10;
      dm85.fightSetInput(0, { hp: true }); step84(4); dm85.fightSetInput(0, { hp: false });
      for (let t = 0; t < 160 && dm85.fightState().matchWinner < 0; t++) step84(1);
      const vSt = dm85.fightState();
      assert.strictEqual(vSt.matchWinner, 0, "Versus P1 wins 1-round KO");
      assert(vSt.cutscene && vSt.cutscene.active && vSt.cutscene.kind === "victory", "Match win auto-triggers Victory Quote cutscene");
      assert(vSt.cutscene.quote.length > 0, "Victory cutscene carries character quote");
      dm85.dismissCutscene();
      dm85.fightStop();
    } finally {
      try { dm81.fightStop(); dm81.freeChars(); dm81.free(); } catch {}
      try { dm84.fightStop(); dm84.freeChars(); dm84.free(); } catch {}
    }
  }

  {
    const p86 = getLex(ctx, [
      "mugenBuildTournamentBracket", "mugenAdvanceTournament",
      "twitchParseCustomRewardsResponse", "twitchValidateEventSubMessage",
      "twitchShow", "twitchShowTeardown", "twitchSanitizeUserInput"
    ]);
    const trn = p86.mugenBuildTournamentBracket(["demo:synth_striker", "demo:beat_breaker", "sf3_ryu", "kung_fu_girl"], { sf3_ryu: { w: 3, l: 1, titles: 1 } });
    assert.strictEqual(trn.rounds.length, 3, "Top-8 bracket has 3 rounds");
    assert.strictEqual(trn.rounds[0].length, 4, "Quarterfinals has 4 matches");
    let advRes = null;
    for (let m = 0; m < 7; m++) advRes = p86.mugenAdvanceTournament(trn, m % 2);
    assert(advRes && advRes.done && advRes.champion && advRes.champion.id, "Top-8 bracket crowns champion after 7 matches");

    const rewList = p86.twitchParseCustomRewardsResponse({
      data: [{ id: "rew-1", title: "1M <script>alert(1)</script> Pts", cost: 1000, prompt: "Zero stakes!", is_enabled: true }]
    });
    assert.strictEqual(rewList.length, 1);
    assert.strictEqual(rewList[0].id, "rew-1");
    assert(!rewList[0].title.includes("<script>"), "Reward title is XSS-sanitized");

    const rewMap = new Map([
      ["r-fg", { action: "fighter", param: "clash" }],
      ["r-fm", { action: "fight_mod", param: "taunt" }],
      ["r-ht", { action: "hat_prompt" }],
    ]);
    for (const [rId, expectedAct] of [["r-fg", "fighter"], ["r-fm", "fight_mod"], ["r-ht", "hat_prompt"]]) {
      const evRes = p86.twitchValidateEventSubMessage({
        metadata: { message_id: "m-" + rId, message_type: "notification", subscription_type: "channel.channel_points_custom_reward_redemption.add", subscription_version: "1" },
        payload: {
          subscription: { id: "sub-86", type: "channel.channel_points_custom_reward_redemption.add", version: "1", condition: { broadcaster_user_id: "bc-86" } },
          event: { id: "red-" + rId, broadcaster_user_id: "bc-86", user_id: "u86", user_name: "VipUser", user_input: "hello\r\n<b>world</b>", reward: { id: rId, title: "Test", cost: 500 } },
        },
      }, { broadcasterUserId: "bc-86", rewardMap: rewMap });
      assert(evRes && evRes.kind === "notification" && evRes.action === expectedAct, `EventSub accepts ${expectedAct}`);
      assert(!String(evRes.user_input || "").includes("<b"), "EventSub user_input strips HTML brackets");
    }

    const received86 = [];
    p86.twitchShow.attachGame({ game: "dayfight", roundId: "p86:test", onIntent: it => received86.push(it) });
    const simOk = p86.twitchShow.simulateRedemption({ displayName: "DeskFan", userInput: "<svg>Lava Floor!", title: "1M Fake Pts", cost: 1000, action: "points_gag", value: 1000000, eventId: "p86-sim-1" });
    assert.strictEqual(simOk.ok, true, "simulateRedemption succeeds on attached game");
    assert.strictEqual(received86.length, 1);
    assert.strictEqual(received86[0].action, "points_gag");
    assert.strictEqual(received86[0].value, 1000000);
    assert(!received86[0].user_input.includes("<svg>"), "simulateRedemption sanitizes userInput");
    p86.twitchShowTeardown(true);
  }

  {
    const p87 = getLex(ctx, [
      "mgb", "mugenAnnouncerInferRole", "mugenAnnouncerImportFiles", "mugenAnnouncerSetPack",
      "mugenAnnouncerClearCustom", "mugenAnnouncerTest", "mugenDayBetPlaceChat", "mugenDayBetTick",
      "twitchParseBetCommand", "twitchCreateAdmissionGate", "twitchShow", "twitchShowTeardown", "LS"
    ]);
    // 1. Announcer role inference + custom local soundbank priority & cleanup
    assert.strictEqual(p87.mugenAnnouncerInferRole("announcer_round_1.wav"), "round1");
    assert.strictEqual(p87.mugenAnnouncerInferRole("huge_upset.ogg"), "upset");
    assert.strictEqual(p87.mugenAnnouncerInferRole("ko_finish.mp3"), "ko");
    assert.strictEqual(p87.mugenAnnouncerInferRole("champion_fanfare.flac"), "champion");

    const origKv87 = ctx.kvDb;
    const kv87 = new Map();
    ctx.kvDb = async (op, k, v) => op === "get" ? (kv87.get(k) ?? null) : op === "put" ? (kv87.set(k, v), true) : op === "del" ? (kv87.delete(k), true) : null;
    try {
      const imp87 = await p87.mugenAnnouncerImportFiles([
        { name: "fight_start.wav", type: "audio/wav", bytes: new Uint8Array(64).fill(7) },
        { name: "../bad.txt", type: "text/plain", bytes: new Uint8Array(64) }
      ], "auto", "arcade87");
      assert.strictEqual(imp87.ok, true);
      assert.strictEqual(imp87.imported, 1);
      assert.strictEqual(imp87.skipped, 1);
      assert.strictEqual(p87.mgb.announcer.pack, "custom:arcade87");
      assert(kv87.has("mugenannouncer:arcade87"), "Custom soundbank persists to kvDb");
      const cap87 = p87.mugenAnnouncerTest("fight");
      assert(typeof cap87 === "string" && cap87.includes("FIGHT"), "Announcer test emits caption");
      await p87.mugenAnnouncerClearCustom();
      assert.strictEqual(p87.mgb.announcer.pack, "motif");
      assert.strictEqual(kv87.size, 0);
    } finally {
      ctx.kvDb = origKv87;
      p87.LS.del("ra_mgann");
    }

    // 2. Strict !bet IRC parser & admission gate dedupe
    assert.deepStrictEqual(JSON.parse(JSON.stringify(p87.twitchParseBetCommand("!bet p1 250"))), { action: "chat_bet", value: { side: 0, amount: 250, allIn: false } });
    assert.deepStrictEqual(JSON.parse(JSON.stringify(p87.twitchParseBetCommand("!bet red allin"))), { action: "chat_bet", value: { side: 1, amount: 0, allIn: true } });
    for (const badBet of ["!bet p1 0", "!bet p1 9", "!bet p1 100001", "!bet p1 9e9", "!bet p3 100", "!bet p1 100 extra", "!bet p1 100 ", "<img src=x>!bet p1 100", "!bet\tp1\t100"]) {
      assert.strictEqual(p87.twitchParseBetCommand(badBet), null, "Must reject invalid !bet: " + badBet);
    }
    const g87 = p87.twitchCreateAdmissionGate();
    g87.newEpoch("df:87");
    assert.strictEqual(g87.admit({ v: 1, epoch: g87.epoch, round_id: "df:87", source: "twitch-irc", source_event_id: "b1", user_id: "u1", display_name: "A", action: "chat_bet", value: { side: 0, amount: 100, allIn: false } }, 1000).ok, true);
    assert.strictEqual(g87.admit({ v: 1, epoch: g87.epoch, round_id: "df:87", source: "twitch-irc", source_event_id: "b2", user_id: "u1", display_name: "A", action: "chat_bet", value: { side: 1, amount: 100, allIn: false } }, 1010).ok, false, "Gate enforces 1 chat_bet per viewer per match");
    g87.newRound("df:88", true);
    assert.strictEqual(g87.admit({ v: 1, epoch: g87.epoch, round_id: "df:88", source: "twitch-irc", source_event_id: "b3", user_id: "u1", display_name: "A", action: "chat_bet", value: { side: 1, amount: 100, allIn: false } }, 1020).ok, true, "newRound clears roundBetUsers");

    // 3. DayBet! chat prediction pool, dynamic odds, settlement & Double-KO push
    const db87 = p87.mgb.daybet;
    const prevMode87 = p87.mgb.fightMode, prevOn87 = p87.mgb.fightOn, prevLib87 = p87.mgb.lib;
    try {
      p87.mgb.fightMode = "exhibition";
      p87.mgb.fightOn = true;
      db87.phase = "betting";
      db87.matchNo = 42;
      db87.settledMatch = 0;
      db87.baseOdds = [1.85, 1.95];
      db87.odds = [1.85, 1.95];
      db87.crowdPot = 200;
      db87.chatPool = { wagers: new Map(), totals: [0, 0], counts: [0, 0], wallets: {}, walletsLoaded: true, lastWinners: [] };

      const c1 = p87.mugenDayBetPlaceChat("cu-1", "Alice", 0, 500, false);
      const c2 = p87.mugenDayBetPlaceChat("cu-2", "Bob", 1, 200, false);
      assert.strictEqual(c1.ok && c2.ok, true);
      assert.deepStrictEqual(db87.chatPool.totals, [500, 200]);
      assert(db87.odds[0] < db87.odds[1], "Heavier P1 pool lowers P1 odds vs underdog P2");
      assert.strictEqual(p87.mugenDayBetPlaceChat("cu-1", "Alice", 1, 100, false).ok, false, "One chat bet per viewer per match");

      db87.phase = "live";
      assert.strictEqual(p87.mugenDayBetPlaceChat("cu-3", "Late", 0, 100, false).ok, false, "Bets blocked after phase moves to live");
      p87.mgb.lib = { fightState: () => ({ matchWinner: 0 }), charState: () => [{ name: "Ryu" }, { name: "KFM" }] };
      p87.mugenDayBetTick(999999);
      assert.strictEqual(db87.phase, "payout");
      assert(db87.chatPool.wallets["cu-1"].bucks > 1000, "Winner wallet grows with profit + crowdPot cut");
      assert.strictEqual(db87.chatPool.wallets["cu-2"].bucks, 800, "Loser wallet deducts wager");

      // Double-KO push test
      db87.matchNo = 43; db87.phase = "betting"; db87.crowdPot = 0;
      db87.chatPool.wagers.clear(); db87.chatPool.totals = [0, 0]; db87.chatPool.counts = [0, 0];
      p87.mugenDayBetPlaceChat("cu-1", "Alice", 0, 300, false);
      const preDko = db87.chatPool.wallets["cu-1"].bucks;
      db87.phase = "live";
      p87.mgb.lib = { fightState: () => ({ matchWinner: 2 }), charState: () => [{ name: "Ryu" }, { name: "KFM" }] };
      p87.mugenDayBetTick(999999);
      assert.strictEqual(db87.chatPool.wallets["cu-1"].bucks, preDko, "Double-KO pushes chat bets unchanged");

      // simulateChatBet end-to-end through twitchShow admission gate
      db87.matchNo = 44; db87.phase = "betting";
      db87.chatPool.wagers.clear(); db87.chatPool.totals = [0, 0]; db87.chatPool.counts = [0, 0];
      p87.twitchShow.attachGame({
        game: "dayfight", roundId: "df:87sim",
        onIntent: it => { if (it.action === "chat_bet" && it.value) p87.mugenDayBetPlaceChat(it.user_id, it.display_name, it.value.side, it.value.amount, it.value.allIn); }
      });
      const simBetRes = p87.twitchShow.simulateChatBet({ displayName: "TwitchWhale", side: 1, amount: 400 });
      assert.strictEqual(simBetRes.ok, true);
      assert.strictEqual(db87.chatPool.totals[1], 400);
      p87.twitchShowTeardown(true);
    } finally {
      p87.mgb.fightMode = prevMode87;
      p87.mgb.fightOn = prevOn87;
      p87.mgb.lib = prevLib87;
      db87.phase = "betting"; db87.settledMatch = 0; db87.crowdPot = 0;
      db87.chatPool = { wagers: new Map(), totals: [0, 0], counts: [0, 0], wallets: {}, walletsLoaded: false, lastWinners: [] };
      p87.LS.del("ra_daybet_chat");
    }
  }

  // Goal 2: DayGroove! Unified Studio, Shortwave Heterodyne Dial & Surgical Shell Fixes
  {
    const dg = getLex(ctx, [
      "dayGrooveOpen", "drumboxOpen", "acidOpen", "synthOpen", "metronomeOpen", "numbersOpen",
      "dgDefaultState", "dgEuclidean", "dgStepTime", "dgBuildMidiEvents", "dgExportSmf",
      "dgSerializeState", "dgParseState", "dgCalcHeterodyne", "metronomeCalcBpm",
      "midiParse", "resetBonusCleanup", "LS", "T", "THEMES", "tvOpenLyrMenu", "pipFrame"
    ]);

    // 1. dgEuclidean edge cases & Bjorklund distribution
    assert.deepStrictEqual(JSON.parse(JSON.stringify(dg.dgEuclidean(0, 16, 0))), new Array(16).fill(0));
    assert.deepStrictEqual(JSON.parse(JSON.stringify(dg.dgEuclidean(16, 16, 0))), new Array(16).fill(1));
    assert.deepStrictEqual(JSON.parse(JSON.stringify(dg.dgEuclidean(25, 16, 0))), new Array(16).fill(1));
    assert.deepStrictEqual(JSON.parse(JSON.stringify(dg.dgEuclidean(4, 16, 0))), [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0]);
    assert.deepStrictEqual(JSON.parse(JSON.stringify(dg.dgEuclidean(3, 8, 0))), [1,0,0,1,0,0,1,0]);
    const e5 = dg.dgEuclidean(5, 16, 0);
    assert.strictEqual(e5.length, 16);
    assert.strictEqual(e5.reduce((a, b) => a + b, 0), 5);
    const e5r2 = dg.dgEuclidean(5, 16, 2);
    const e5rm1 = dg.dgEuclidean(5, 16, -1);
    assert.strictEqual(e5r2.reduce((a, b) => a + b, 0), 5);
    assert.strictEqual(e5r2[2], e5[0]);
    assert.strictEqual(e5rm1.reduce((a, b) => a + b, 0), 5);
    assert.strictEqual(e5rm1[15], e5[0]);

    // 2. dgStepTime BPM/swing clamping, monotonicity & even/odd pair sum invariant
    assert(Math.abs(dg.dgStepTime(0, 120, 0) - 0) < 1e-9);
    assert(Math.abs(dg.dgStepTime(1, 120, 0) - 0.125) < 1e-9);
    assert(Math.abs(dg.dgStepTime(4, 120, 0) - 0.5) < 1e-9);
    assert(Math.abs(dg.dgStepTime(4, 10, 0) - 1.2) < 1e-9, "BPM clamps down to 50");
    assert(Math.abs(dg.dgStepTime(4, 999, 0) - 0.3) < 1e-9, "BPM clamps up to 200");
    for (const sw of [0, 15, 35, 50, 65, 99]) {
      const s0 = dg.dgStepTime(0, 120, sw);
      const s1 = dg.dgStepTime(1, 120, sw);
      const s2 = dg.dgStepTime(2, 120, sw);
      const s3 = dg.dgStepTime(3, 120, sw);
      assert(s0 < s1 && s1 < s2 && s2 < s3, `dgStepTime not monotonic at swing=${sw}`);
      if (sw > 0) assert(s1 > 0.125, `odd step delayed at swing=${sw}`);
      assert(Math.abs((s1 - s0) + (s2 - s1) - 0.25) < 1e-9, `even/odd pair sum invariant failed at swing=${sw}`);
    }

    // 3. dgBuildMidiEvents & dgExportSmf -> midiParse multi-channel round-trip + stripped-build fallback
    const dgSt = dg.dgDefaultState(1); // Acid House 124 BPM
    dgSt.synth.arpMode = "up";
    dgSt.synth.arpLatch = true;
    const dgEv = dg.dgBuildMidiEvents(dgSt, 2);
    assert.strictEqual(dgEv.bpm, 124);
    assert(dgEv.notes.length >= 24);
    assert(dgEv.notes.some(n => n.ch === 0), "Ch.0 303 Acid notes present");
    assert(dgEv.notes.some(n => n.ch === 1), "Ch.1 DaySynth notes present");
    assert(dgEv.notes.some(n => n.ch === 9), "Ch.10 GM drum notes present");
    const dgSmf = dg.dgExportSmf(dgSt, 2);
    assert(dgSmf instanceof Uint8Array && dgSmf[0] === 0x4d && dgSmf[1] === 0x54 && dgSmf[2] === 0x68 && dgSmf[3] === 0x64);
    const dgMidi = dg.midiParse(dgSmf);
    assert.strictEqual(dgMidi.bpm, 124);
    assert(dgMidi.notes.some(n => n.ch === 0) && dgMidi.notes.some(n => n.ch === 9));
    const dynVels = new Set(dgMidi.notes.map(n => Math.round((n.v || 0) * 100)));
    assert(dynVels.size >= 2 && dgMidi.notes.some(n => n.v < 0.95), "Exported SMF must preserve velocity dynamics rather than slamming all notes to 1.0");

    const origBuildSmf = ctx.midiBuildSmf;
    try {
      ctx.midiBuildSmf = undefined;
      const fbSmf = dg.dgExportSmf(dgSt, 1);
      assert(fbSmf instanceof Uint8Array && fbSmf[0] === 0x4d && fbSmf[1] === 0x54);
      const fbParsed = dg.midiParse(fbSmf);
      assert(fbParsed.notes.length >= 10, "Fallback SMF parses cleanly when midiBuildSmf is absent");
    } finally {
      ctx.midiBuildSmf = origBuildSmf;
    }

    // 4. dgSerializeState / dgParseState round-trip
    dgSt.bpm = 138; dgSt.swing = 28; dgSt.activeBank = 2;
    dgSt.drumBanks[2][0][0] = 2; dgSt.drumBanks[2][5][4] = 1;
    dgSt.acid.steps[3] = { note: 7, oct: 1, gate: 1, accent: 1, slide: 1 };
    dgSt.metro.sigIdx = 4; dgSt.metro.subDiv = 3;
    const dgSer = dg.dgSerializeState(dgSt);
    const dgRound = dg.dgParseState(dgSer);
    assert.strictEqual(dgRound.bpm, 138);
    assert.strictEqual(dgRound.swing, 28);
    assert.strictEqual(dgRound.activeBank, 2);
    assert.strictEqual(dgRound.drumBanks[2][0][0], 2);
    assert.strictEqual(dgRound.drumBanks[2][5][4], 1);
    assert.deepStrictEqual(JSON.parse(JSON.stringify(dgRound.acid.steps[3])), { note: 7, oct: 1, gate: 1, accent: 1, slide: 1 });
    assert.strictEqual(dgRound.metro.sigIdx, 4);
    assert.strictEqual(dgRound.metro.subDiv, 3);
    assert.strictEqual(dg.dgParseState("corrupt{"), null);

    // 5. dgCalcHeterodyne lock/drift/static physics + metronomeCalcBpm
    const hetLock = dg.dgCalcHeterodyne(4625, 4625);
    assert.strictEqual(hetLock.locked, true);
    assert.strictEqual(hetLock.beatHz, 0);
    assert(hetLock.signal > 0.99 && hetLock.sMeter === "S9+20dB");
    const hetDrift = dg.dgCalcHeterodyne(4640, 4625);
    assert.strictEqual(hetDrift.locked, false);
    assert(hetDrift.beatHz > 100 && hetDrift.signal > 0.4 && hetDrift.signal < 0.9);
    const hetFar = dg.dgCalcHeterodyne(9500, 4625);
    assert.strictEqual(hetFar.locked, false);
    assert(hetFar.signal < 0.01 && hetFar.staticMix > 0.95 && hetFar.sMeter === "S1");
    assert.strictEqual(dg.metronomeCalcBpm([1000, 1400, 1800, 2200]), 150);

    // 6. dayGrooveOpen / legacy entrypoints & zero eager ra_daygroove localStorage writes
    const lsSetOrig = dg.LS.set;
    const dgLsWrites = [];
    dg.LS.set = (k, v) => { dgLsWrites.push(k); return lsSetOrig(k, v); };
    try {
      dg.dayGrooveOpen("jam");
      dg.drumboxOpen(1);
      dg.acidOpen(0);
      dg.synthOpen(0);
      dg.metronomeOpen();
      dg.numbersOpen(0);
      assert.strictEqual(dgLsWrites.includes("ra_daygroove"), false, "Opening DayGroove! or legacy entrypoints must never eagerly write ra_daygroove");
    } finally {
      dg.LS.set = lsSetOrig;
      dg.resetBonusCleanup(null);
    }

    // 7. Surgical fixes regression: tvOpenLyrMenu nudge signs & pipFrame theme lookup
    const origShowMenu = ctx.showMenu;
    const prevLyrOff = vm.runInContext("lyrOff", ctx);
    let capturedLyrItems = null;
    try {
      vm.runInContext("lyrOff = 0;", ctx);
      ctx.showMenu = (_ev, items) => { capturedLyrItems = items; };
      dg.tvOpenLyrMenu({ clientX: 10, clientY: 10, stopPropagation() {} });
      assert(Array.isArray(capturedLyrItems), "tvOpenLyrMenu passes menu items");
      const earlierIt = capturedLyrItems.find(it => String(it?.label || "").includes("Earlier"));
      const laterIt = capturedLyrItems.find(it => String(it?.label || "").includes("Later"));
      assert(earlierIt && laterIt, "tvOpenLyrMenu has Earlier and Later items");
      earlierIt.fn();
      assert.strictEqual(vm.runInContext("lyrOff", ctx), 500, "Earlier nudge must increase lyrOff by +500ms");
      laterIt.fn();
      assert.strictEqual(vm.runInContext("lyrOff", ctx), 0, "Later nudge must decrease lyrOff by -500ms");
    } finally {
      ctx.showMenu = origShowMenu;
      vm.runInContext(`lyrOff = ${Number(prevLyrOff) || 0};`, ctx);
    }

    const pipProps = {};
    const mkPipEl = () => ({ textContent: "", style: {}, width: 0, height: 0, setAttribute() {}, getContext() { return { filter: "", drawImage() {} }; } });
    const prevPip = vm.runInContext("pip", ctx);
    try {
      ctx.__dgMockPip = {
        innerWidth: 320, innerHeight: 132, devicePixelRatio: 1,
        _g: { filter: "", drawImage() {} }, _t: 0, _k: "",
        document: {
          documentElement: { style: { setProperty(k, v) { pipProps[k] = v; } } },
          getElementById: () => mkPipEl(),
          querySelector: () => mkPipEl(),
        },
      };
      vm.runInContext("pip = __dgMockPip;", ctx);
      dg.pipFrame(99999);
      assert(typeof pipProps["--lcd"] === "string" && pipProps["--lcd"].length > 0, "pipFrame applies --lcd without ReferenceError");
      assert(typeof pipProps["--on"] === "string" && pipProps["--on"].length > 0, "pipFrame applies --on without ReferenceError");
    } finally {
      ctx.__dgMockPip = null;
      vm.runInContext("pip = null;", ctx);
      if (prevPip) { ctx.__dgPrevPip = prevPip; vm.runInContext("pip = __dgPrevPip; __dgPrevPip = null;", ctx); }
    }
  }

  // Goal 1: DayDeck & DayEQ Studio (DSP Rack, Shuffle/Up-Next, Favorites/Recent, Custom EQ, .m3u, Offline Tabs, RowMenu)
  {
    const g1 = getLex(ctx, [
      "loc", "S", "LS", "eqVals", "preamp", "PRESETS",
      "locAdd", "locOff", "locStep", "locBuildShuffleDeck", "locMakeRow", "locUpdateDeckMeta",
      "locSetSpeed", "locSetPitchLock", "locSetLimiter", "locSetBassBoost", "locSetStereoWidth",
      "locSetLoopA", "locSetLoopB", "locClearLoop", "locGetDspState",
      "locQueueAdd", "locQueueMove", "locQueueRemove", "locQueueClear",
      "locToggleFav", "locIsFav", "locFavsGet", "locRemoveFavByKey",
      "locRecordRecent", "locRecentGet", "locSortLibrary", "locClearLibrary",
      "eqSaveCustomPreset", "eqDeleteCustomPreset", "eqCustomGet", "eqResetFlat", "applyEqPreset", "drawEQ",
      "parseM3u", "buildM3u", "plImportM3u", "plRowMenuItems", "plLocalSearch",
      "loadLists", "loadLiked", "loadQueue", "loadRecent", "loadDevices"
    ]);

    // 1. Zero eager localStorage writes on boot for all new Goal 1 keys
    for (const k of ["ra_eqcustom", "ra_dsp", "ra_locshuf", "ra_locrep", "ra_locfavs", "ra_locrecent"]) {
      assert.strictEqual(ctx.localStorage.getItem(k), null, `Goal 1 key ${k} must never be eagerly written on boot`);
    }

    try {
      // 2. DSP rack getters/setters & A-B Loop clamping
      const dsp0 = g1.locGetDspState();
      assert.strictEqual(dsp0.limiter, true);
      assert.strictEqual(dsp0.bassBoost, false);
      assert.strictEqual(dsp0.stereoWidth, 1);
      assert.strictEqual(dsp0.speed, 1);
      assert.strictEqual(dsp0.pitchLock, true);
      assert.strictEqual(g1.locSetSpeed(1.25, false), 1.25);
      assert.strictEqual(g1.locGetDspState().pitchLock, false);
      assert.strictEqual(g1.locSetSpeed(9.5), 2.0);
      assert.strictEqual(g1.locSetSpeed(0.1), 0.5);
      assert.strictEqual(g1.locSetPitchLock(true), true);
      assert.strictEqual(g1.locSetLimiter(false), false);
      assert.strictEqual(g1.locSetBassBoost(true), true);
      assert.strictEqual(g1.locSetStereoWidth(1.4), 1.4);
      assert.strictEqual(g1.locSetStereoWidth(0), 0);

      g1.S.dur = 180000;
      g1.loc.on = true;
      assert.strictEqual(g1.locSetLoopA(12000), 12000);
      assert.strictEqual(g1.locSetLoopB(12100), null, "Loop B within 200ms of A must be rejected");
      assert.strictEqual(g1.locSetLoopB(48000), 48000);
      assert.strictEqual(g1.locGetDspState().loopA, 12000);
      assert.strictEqual(g1.locGetDspState().loopB, 48000);
      assert.strictEqual(g1.locClearLoop(true), true);
      assert.strictEqual(g1.locGetDspState().loopA, null);

      // MIDI track guard on A-B Loop
      g1.loc.midi = true;
      assert.strictEqual(g1.locSetLoopA(5000), null, "A-B Loop must reject local MIDI tracks");
      assert.strictEqual(g1.locSetLoopB(20000), null, "A-B Loop B must reject local MIDI tracks");
      g1.loc.midi = false;

      // 3. Fisher-Yates no-repeat shuffle deck + history + Up-Next queue + Favorites + Recent + Sort
      const deck = g1.locBuildShuffleDeck(12, 5);
      assert.strictEqual(deck.length, 11);
      assert.strictEqual(deck.includes(5), false);
      assert.strictEqual(new Set(deck).size, 11);

      const mkLocalFile = (name, size) => ({
        name, size, type: "audio/mpeg",
        slice: () => ({ arrayBuffer: async () => new ArrayBuffer(0) }),
      });
      const added = g1.locAdd([
        mkLocalFile("01 Alpha - Zebra.mp3", 3200000),
        mkLocalFile("02 Beta - Apple.mp3", 4800000),
        mkLocalFile("03 Gamma - Mango.mp3", 2400000),
      ], false);
      assert.strictEqual(added.n, 3);
      g1.loc.q[0].duration_ms = 200000; g1.loc.q[0].year = "1997"; g1.loc.q[0].genre = "House";
      g1.loc.q[1].duration_ms = 120000; g1.loc.q[1].year = "2024"; g1.loc.q[1].genre = "Synthwave";
      g1.loc.q[2].duration_ms = 160000; g1.loc.q[2].year = "2010"; g1.loc.q[2].genre = "Jazz";

      // Up-Next queue add / move / remove / clear
      assert.strictEqual(g1.locQueueAdd(2, false), true);
      assert.strictEqual(g1.locQueueAdd(1, true), true);
      assert.strictEqual(g1.loc.upNext[0].name, "Apple");
      assert.strictEqual(g1.loc.upNext[1].name, "Mango");
      assert.strictEqual(g1.locQueueMove(0, 1), true);
      assert.strictEqual(g1.loc.upNext[0].name, "Mango");
      assert.strictEqual(g1.locQueueRemove(0), true);
      assert.strictEqual(g1.loc.upNext.length, 1);
      g1.locQueueClear();
      assert.strictEqual(g1.loc.upNext.length, 0);

      // Favorites & Recent history & Sort
      assert.strictEqual(g1.locToggleFav(g1.loc.q[0]), true);
      assert.strictEqual(g1.locIsFav(g1.loc.q[0]), true);
      assert.strictEqual(Object.keys(g1.locFavsGet()).length, 1);
      g1.locRecordRecent(g1.loc.q[0]);
      g1.locRecordRecent(g1.loc.q[1]);
      assert.strictEqual(g1.locRecentGet().length, 2);
      assert.strictEqual(g1.locRecentGet()[0].name, "Apple");
      assert.strictEqual(g1.locSortLibrary("title"), "title");
      assert.strictEqual(g1.loc.q[0].name, "Apple");
      assert.strictEqual(g1.loc.q[2].name, "Zebra");

      // 4. .m3u parse / build round-trip & plImportM3u ordering
      const m3uText = g1.buildM3u([g1.loc.q[2], g1.loc.q[0]]);
      const m3uParsed = g1.parseM3u(m3uText);
      assert.strictEqual(m3uParsed.length, 2);
      assert.strictEqual(m3uParsed[0].name, "Zebra");
      assert.strictEqual(m3uParsed[1].name, "Apple");
      const impRes = g1.plImportM3u(m3uText);
      assert.strictEqual(impRes.matched, 2);
      assert.strictEqual(g1.loc.q[0].name, "Zebra");
      assert.strictEqual(g1.loc.q[1].name, "Apple");

      // 5. Custom EQ presets (save / apply / delete / resetFlat + proto/built-in safety)
      assert.strictEqual(g1.eqSaveCustomPreset("constructor", [0,0,0,0,0,0,0,0,0,0], 0), false);
      assert.strictEqual(g1.eqSaveCustomPreset("Rock", [0,0,0,0,0,0,0,0,0,0], 0), false);
      assert.strictEqual(g1.eqSaveCustomPreset("Studio Warm", [3,2,1,0,-1,-1,0,2,3,2], 2), true);
      assert.strictEqual(g1.applyEqPreset("Studio Warm"), true);
      assert.strictEqual(vm.runInContext("preamp", ctx), 2);
      assert.deepStrictEqual(JSON.parse(JSON.stringify(vm.runInContext("eqVals", ctx))), [3,2,1,0,-1,-1,0,2,3,2]);
      assert.strictEqual(g1.eqResetFlat(), true);
      assert.strictEqual(vm.runInContext("preamp", ctx), 0);
      assert.strictEqual(g1.eqDeleteCustomPreset("Studio Warm"), true);
      assert.strictEqual(g1.applyEqPreset("Studio Warm"), false);

      // 6. drawEQ safety on minimal Canvas mock (only clearRect + fillRect)
      g1.drawEQ();

      // 7. Offline playlist tabs & plRowMenuItems
      g1.loadLists();
      assert(vm.runInContext("rows.some(r => r.kind === 'quick')", ctx), "Offline LISTS keeps Quick Launch Crate accessible with local tracks");
      g1.loadLiked();
      assert.strictEqual(vm.runInContext("rows.length", ctx), 1);
      g1.locQueueAdd(1, true);
      g1.loadQueue();
      assert(vm.runInContext("rows.some(r => r.kind === 'loc_queue')", ctx));
      g1.loadRecent();
      assert.strictEqual(vm.runInContext("rows.length", ctx), 2);
      g1.plLocalSearch("synthwave");
      assert.strictEqual(vm.runInContext("rows.length", ctx), 1);
      assert.strictEqual(vm.runInContext("rows[0].trackObj.name", ctx), "Apple");
      g1.loadDevices();
      assert(vm.runInContext("rows.length >= 8", ctx));

      const lm = g1.plRowMenuItems(g1.locMakeRow(g1.loc.q[0], 0), 0);
      assert(lm.some(x => x.label === "Play Next") && lm.some(x => x.label === "Track Info & Tags…") && !lm.some(x => x.label === "Play all"));
      const qm = g1.plRowMenuItems({ kind: "quick", label: "Crate", act: () => {} }, 0);
      assert(qm.length === 1 && !qm.some(x => x.label === "Play all"));
      const am = g1.plRowMenuItems({ kind: "act", label: "Action", act: () => {} }, 0);
      assert(am.length === 1 && !am.some(x => x.label === "Play all"));
      assert.strictEqual(g1.plRowMenuItems({ kind: "track", uri: "spotify:track:1" }, 0), null, "Spotify track rows fall through to Spotify menu");
    } finally {
      g1.locSetSpeed(1.0, true);
      g1.locSetLimiter(true);
      g1.locSetBassBoost(false);
      g1.locSetStereoWidth(1.0);
      g1.locClearLoop(true);
      g1.locClearLibrary();
      g1.eqResetFlat();
      for (const k of ["ra_eqcustom", "ra_dsp", "ra_locshuf", "ra_locrep", "ra_locfavs", "ra_locrecent", "ra_eq", "ra_pre"]) {
        g1.LS.del(k);
      }
    }
  }

  // Pass 96: Centralized Visuals Hub, Scrapbook Empty Preview + Mobile Upload/Toast, Interest-Driven Welcome & Progressive Guides
  {
    const nodes = Object.create(null);
    const bodyClasses = new Set();
    const mkNode = (tag, id = "") => {
      const classes = new Set();
      const base = makeMockEl();
      const origQS = base.querySelector;
      const el = Object.assign(base, {
        tagName: String(tag || "div").toUpperCase(),
        id,
        dataset: {},
        style: { setProperty(k, v) { this[k] = v; } },
        children: [],
        hidden: false,
        disabled: false,
        textContent: "",
        value: "",
        title: "",
        _innerHTML: "",
        get innerHTML() { return this._innerHTML; },
        set innerHTML(v) {
          this._innerHTML = String(v || "");
          for (const m of this._innerHTML.matchAll(/\bid="([^"]+)"/g)) {
            if (!nodes[m[1]]) nodes[m[1]] = mkNode("div", m[1]);
          }
        },
        classList: {
          add(...a) { for (const c of a) classes.add(c); },
          remove(...a) { for (const c of a) classes.delete(c); },
          toggle(c, f) { const on = f === undefined ? !classes.has(c) : !!f; if (on) classes.add(c); else classes.delete(c); return on; },
          contains(c) { return classes.has(c); }
        },
        set className(s) { classes.clear(); for (const c of String(s || "").split(/\s+/).filter(Boolean)) classes.add(c); },
        get className() { return [...classes].join(" "); },
        append(...kids) { for (const k of kids) if (k && typeof k === "object") { k.parentElement = el; el.children.push(k); } },
        prepend(...kids) { for (const k of kids.reverse()) if (k && typeof k === "object") { k.parentElement = el; el.children.unshift(k); } },
        appendChild(k) { el.append(k); return k; },
        remove() { if (el.id && nodes[el.id] === el) delete nodes[el.id]; },
        addEventListener() {},
        setAttribute() {},
        getBoundingClientRect() { return { left: 0, top: 0, right: 200, bottom: 28, width: 200, height: 28 }; },
        querySelector(sel) { return sel.startsWith("#") ? (nodes[sel.slice(1)] ||= mkNode("div", sel.slice(1))) : origQS.call(this, sel); },
        querySelectorAll() { return []; },
        scrollIntoView() {}
      });
      if (id) nodes[id] = el;
      return el;
    };
    const bodyMock = Object.assign(mkNode("body"), {
      classList: {
        add(...a) { for (const c of a) bodyClasses.add(c); },
        remove(...a) { for (const c of a) bodyClasses.delete(c); },
        toggle(c, f) { const on = f === undefined ? !bodyClasses.has(c) : !!f; if (on) bodyClasses.add(c); else bodyClasses.delete(c); return on; },
        contains(c) { return bodyClasses.has(c); }
      }
    });
    for (const id of [
      "main","pl","eq","viz","art","lyr","stp","sng","tun","atl","wall","vizhole","vizmsg","pname",
      "vs_milk","vs_mugen","vs_photo","vs_cyber","vs_studio","v_prev","v_next","v_fav","v_rnd","v_mode","v_wall","v_full","v_menu",
      "mdc","mdo","ph0","ph1","phamb","phstage","ph_notes_layer","ph_board_title","ph_single_cap","mgcv",
      "setup","setupBody","menu","idle","idclkwrap","idcard","idlyr","tvhud","tv_wand_pop","phonebar","list","q","list_stat","newver","dlgx","c_o","m_opt","marq","time","stpcv","sngc","sngstat"
    ]) {
      mkNode("div", id);
    }
    nodes.setup.hEl = mkNode("div");
    const coreCtx = makeBrowserContext();
    coreCtx.innerWidth = 390;
    coreCtx.innerHeight = 844;
    const origQ96 = coreCtx.$;
    const resolve96 = sel => {
      if (sel === "#setup .h") return nodes.setup.hEl;
      if (sel === "#fs_hud.on .fsh_top" || sel === "#fs_hud.on .fsh_bot") return null;
      if (sel && sel.startsWith("#") && /^[#\w-]+$/.test(sel)) return (nodes[sel.slice(1)] ||= mkNode("div", sel.slice(1)));
      return origQ96(sel);
    };
    coreCtx.$ = resolve96;
    coreCtx.$$ = () => [];
    coreCtx.document.body = bodyMock;
    coreCtx.document.fullscreenElement = null;
    coreCtx.document.createElement = tag => mkNode(tag);
    coreCtx.document.createTextNode = t => ({ nodeType: 3, textContent: String(t) });
    coreCtx.document.querySelector = resolve96;
    coreCtx.document.querySelectorAll = () => [];
    coreCtx.document.getElementById = id => (nodes[id] ||= mkNode("div", id));
    const mods96 = [...readJs("boot-loader.js").matchAll(/"\/src\/js\/([^"]+)"/g)].map(m => m[1]);
    for (const f of ["sing-pitch.js", ...mods96]) {
      vm.runInContext(readJs(f), coreCtx, { filename: f });
    }

    // 1. Visuals Hub state transitions + backdropInfo("vizwindow")
    vm.runInContext("wall = false; fill = false; stage = 0; idle = false;", coreCtx);
    const pLex = getLex(coreCtx, ["ph", "mgb", "cyber", "wall"]);
    assert.strictEqual(coreCtx.vizWindowKind(), "milk");
    pLex.cyber.on = true;
    assert.strictEqual(coreCtx.vizWindowKind(), "cyber");
    assert.strictEqual(coreCtx.backdropActiveKind("vizwindow"), "cyber");
    assert.strictEqual(coreCtx.backdropActiveKind("keyboard"), "milk", "hidden wall keeps keyboard source as milk");
    coreCtx.vizSyncBar();
    assert.strictEqual(nodes.vs_cyber.classList.contains("on"), true);
    assert.strictEqual(nodes.vs_studio.textContent, "TV");
    assert.strictEqual(nodes.v_mode.textContent, "TV");
    pLex.cyber.on = false;

    pLex.mgb.on = true;
    pLex.mgb.name = "demo:neon_rooftop";
    pLex.mgb.demoId = "neon_rooftop";
    coreCtx.vizSyncBar();
    assert.strictEqual(nodes.vs_mugen.classList.contains("on"), true);
    assert.strictEqual(nodes.v_mode.textContent, "FIGHT");
    assert(nodes.pname.textContent.includes("Neon Rooftop"), "MUGEN preset readout on #pname");
    pLex.mgb.on = false;

    pLex.ph.on = true;
    pLex.ph.urls = ["blob:a", "blob:b"];
    pLex.ph.meta = [{ caption: "One" }, { caption: "Two" }];
    pLex.ph.i = 0;
    pLex.ph.n = 2;
    coreCtx.vizSyncBar();
    assert.strictEqual(nodes.vs_photo.classList.contains("on"), true);
    assert.strictEqual(nodes.v_fav.textContent, "EDIT");
    assert.strictEqual(nodes.v_rnd.textContent, "SHUF");
    assert.strictEqual(nodes.v_mode.textContent, "VIBE");
    assert(nodes.pname.textContent.includes("1/2"), "Photo readout on #pname");
    pLex.ph.on = false; pLex.ph.urls = []; pLex.ph.meta = []; pLex.ph.i = -1; pLex.ph.n = 0;

    // 2. Mobile photo upload normalization (image/jpg + empty MIME PNG) & HEIC feedback
    assert.strictEqual(coreCtx.photoIsAllowedFile({ name: "CAM001.JPG", type: "", size: 1024 }), true, "empty mobile MIME allowed for pre-magic check");
    assert.strictEqual(coreCtx.photoIsAllowedFile({ name: "photo.jpg", type: "image/jpg", size: 1024 }), true, "image/jpg MIME normalized");
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
    const prepEmptyPng = await coreCtx.photoPrepareUpload({ name: "", type: "", size: pngBytes.length, arrayBuffer: async () => pngBytes.buffer });
    assert.strictEqual(prepEmptyPng.ok, true);
    assert.strictEqual(prepEmptyPng.mime, "image/png");
    const heicBytes = new Uint8Array([0,0,0,24, 0x66,0x74,0x79,0x70, 0x68,0x65,0x69,0x63, 0,0,0,0]);
    const prepHeic = await coreCtx.photoPrepareUpload({ name: "IMG_01.HEIC", type: "image/heic", size: heicBytes.length, arrayBuffer: async () => heicBytes.buffer });
    assert.strictEqual(prepHeic.ok, false);
    assert.strictEqual(prepHeic.reason, "heic");

    // 3. Empty Scrapbook Studio renders sample overlay + disables #phs_full cleanly
    coreCtx.photoStudioOpen();
    assert.strictEqual(nodes.phs_sample_ov.hidden, false, "empty studio shows sample preview overlay");
    assert.strictEqual(nodes.phs_full.disabled, true, "#phs_full disabled with 0 photos");
    assert.strictEqual(nodes.phs_prev.dataset.sample, "1");

    // 4. Interest-driven onboarding, Quick-Launch personalization, and progressive HOW guides
    assert.deepStrictEqual(Array.from(coreCtx.interestsGet()), [], "no eager interests written on boot");
    coreCtx.showHello();
    assert(nodes.setupBody.innerHTML.includes("id=\"hl_ints\"") && nodes.setupBody.innerHTML.includes("id=\"hl_justplay\""), "redesigned showHello markup");
    coreCtx.interestsApplySelection(["visuals", "party"], ["main", "pl", "viz", "sng"], true);
    assert.deepStrictEqual(Array.from(coreCtx.interestsGet()), ["visuals", "party"]);
    const visObj = getLex(coreCtx, ["vis", "quietUi"]);
    assert.strictEqual(visObj.vis.main, true, "main player stays anchored ON");
    assert.strictEqual(visObj.vis.viz, true);
    assert.strictEqual(visObj.quietUi, true);
    const qCrate = coreCtx.quickLaunchRows();
    assert(qCrate[0].label.includes("Guided Showcase Tour") && qCrate[0].right === "12 ACTS");
    assert(qCrate.some(r => r.label.includes("Photos & Scrapbook Studio")));
    assert(qCrate[qCrate.length - 1].label.includes("Connect Spotify"));
    coreCtx.showHow();
    assert(nodes.setupBody.innerHTML.includes("Go deeper") && nodes.setupBody.innerHTML.includes("For You"), "progressive showHow has For You tab and Go deeper drawers");

    // 5. Mobile TV Mode #bg_toast avoids #idcard & #tv_wand_pop
    bodyMock.classList.add("idle", "phone");
    nodes.idclkwrap.hidden = true; nodes.idlyr.hidden = true; nodes.tvhud.hidden = true;
    nodes.idcard.hidden = false;
    nodes.idcard.getBoundingClientRect = () => ({ left: 20, top: 40, right: 370, bottom: 250, width: 350, height: 210 });
    nodes.tv_wand_pop.hidden = false;
    nodes.tv_wand_pop.getBoundingClientRect = () => ({ left: 20, top: 310, right: 370, bottom: 640, width: 350, height: 330 });
    const toast = coreCtx.backdropFeedback("Photo 1/4", "photo");
    const toastTop = parseInt(toast.style.top, 10);
    assert(Number.isFinite(toastTop), "#bg_toast positioned with explicit numeric top in mobile TV mode");
    const hitsIdcard = toastTop < 254 && (toastTop + 28) > 36;
    const hitsWand = toastTop < 644 && (toastTop + 28) > 306;
    assert(!hitsIdcard && !hitsWand, `toast top=${toastTop} overlapped #idcard or #tv_wand_pop`);

    // --- Pass 97: Channel Surf Auto-Mix, Retro Sticker Stamps & Local PNG Poster Export ---
    bodyMock.classList.remove("idle", "phone");
    nodes.tv_wand_pop.hidden = true;
    const surfLex = getLex(coreCtx, ["vizSurf", "VIZ_SURF_SOURCES", "VIZ_SURF_INTERVALS", "ph", "viz", "mgb", "cyber", "LS", "S"]);
    assert.strictEqual(surfLex.LS.get("ra_vsurf"), null, "no eager ra_vsurf localStorage write on boot");
    assert.strictEqual(surfLex.vizSurf.on, false, "Channel Surf starts OFF");
    assert.strictEqual(surfLex.vizSurf.every, "60s", "default Channel Surf interval is 60s");

    surfLex.ph.urls = [];
    let pool = coreCtx.vizSurfEligibleSources();
    assert.deepStrictEqual(Array.from(pool), ["milk", "mugen"], "photo skipped until photos exist");
    surfLex.ph.urls = ["blob:a"];
    surfLex.ph.meta = [{ caption: "Beach" }];
    surfLex.ph.i = 0; surfLex.ph.n = 1;
    pool = coreCtx.vizSurfEligibleSources();
    assert.deepStrictEqual(Array.from(pool), ["milk", "mugen", "photo"], "photo joins Channel Surf pool when loaded");

    assert.strictEqual(coreCtx.vizSurfSet(true, { every: "30s" }), true);
    assert(nodes.viz.classList.contains("surf-on"), "#viz gains .surf-on class");
    assert(nodes.pname.textContent.startsWith("⟳ "), "#pname prefixed with Channel Surf glyph");
    assert.strictEqual(coreCtx.vizSurfCycleEvery(), "60s");
    assert.strictEqual(coreCtx.vizSurfCycleEvery(), "2m");
    assert.strictEqual(coreCtx.vizSurfSet(true, { every: "song" }), true);
    assert.strictEqual(coreCtx.vizSurfEveryLabel(), "Per Song");

    // Verify openJump() renders evaluated string label (never raw function source)
    const jumpEls = [];
    const origCE97 = coreCtx.document.createElement;
    coreCtx.document.createElement = t => { const el = origCE97(t); jumpEls.push(el); return el; };
    coreCtx.openJump();
    nodes.j_in.value = "surf";
    nodes.j_in.oninput();
    coreCtx.document.createElement = origCE97;
    nodes.j_in.value = "";
    assert(jumpEls.some(el => (el.textContent || "").includes("Channel Surf Auto-Mix: ON (Per Song)")), "openJump evaluates Channel Surf label");
    assert(jumpEls.every(el => !(el.textContent || "").includes("() =>")), "openJump contains no raw function string");
    nodes.setup.classList.remove("show");

    surfLex.vizSurf.lastSongKey = "";
    surfLex.S.track = { uri: "spotify:track:1", name: "One" };
    assert.strictEqual(coreCtx.vizSurfTick(1000), false, "first tick latches initial song");
    surfLex.ph.arrange = true;
    surfLex.S.track = { uri: "spotify:track:2", name: "Two" };
    assert.strictEqual(coreCtx.vizSurfIsPaused(), true, "Arrange Mode pauses Channel Surf");
    assert.strictEqual(coreCtx.vizSurfTick(2000), false, "Arrange Mode suppresses swap");
    surfLex.ph.arrange = false;
    surfLex.mgb.fightOn = true;
    assert.strictEqual(coreCtx.vizSurfIsPaused(), true, "DayFight pauses Channel Surf");
    surfLex.mgb.fightOn = false;
    assert.strictEqual(coreCtx.vizSurfTick(3000), true, "song change triggers Channel Surf step when active");
    coreCtx.vizSurfSet(false, { quiet: true });

    surfLex.ph.urls = []; surfLex.ph.meta = []; surfLex.ph.i = -1; surfLex.ph.n = 0;
    surfLex.ph.title = "Summer Scrapbook";
    const stk1 = coreCtx.photoStickerAdd("cassette", { x: 24, y: 72, rot: -12, scale: 1.25 });
    assert(stk1 && stk1.kind === "cassette", "added cassette sticker");
    assert.strictEqual(surfLex.ph.stickers.length, 1);
    coreCtx.photoStickerUpdate(stk1.id, { rot: 14, scale: 1.1 });
    assert.strictEqual(surfLex.ph.stickers[0].rot, 14);
    const fakeCtx = {
      save(){}, restore(){}, translate(){}, rotate(){}, beginPath(){}, rect(){}, clip(){},
      arc(){}, bezierCurveTo(){}, moveTo(){}, lineTo(){}, stroke(){}, fill(){},
      fillRect(){}, strokeRect(){}, fillText(){}, drawImage(){},
      measureText(t){ return { width: String(t).length * 9 }; },
      createLinearGradient(){ return { addColorStop(){} }; }
    };
    const fakeCanvas = { width: 0, height: 0, getContext(){ return fakeCtx; } };
    const resL = await coreCtx.photoExportPosterCanvas({ canvas: fakeCanvas, format: "landscape" });
    assert.deepStrictEqual([resL.width, resL.height, resL.format], [1600, 900, "landscape"]);
    assert(resL.count >= 1, "landscape poster rendered cards even with 0 uploaded photos");
    const resS = await coreCtx.photoExportPosterCanvas({ canvas: fakeCanvas, format: "story" });
    assert.deepStrictEqual([resS.width, resS.height, resS.format], [1080, 1920, "story"]);
    assert.strictEqual(coreCtx.photoStickerRemove(stk1.id), true);
    assert.strictEqual(surfLex.ph.stickers.length, 0);
    coreCtx.localStorage.removeItem("ra_vsurf");

    // ---- Scrapbook Video/GIF, Live MilkDrop Surface, DayPrep, DayKit & Cassette J-Card ----
    const vConst = getLex(coreCtx, ["PHOTO_VIDEO_MIMES", "PHOTO_SURFACES", "PHOTO_VIBES"]);
    assert(vConst.PHOTO_VIDEO_MIMES.has("video/mp4") && vConst.PHOTO_VIDEO_MIMES.has("video/webm") && vConst.PHOTO_VIDEO_MIMES.has("video/quicktime"));
    assert(vConst.PHOTO_SURFACES.milkdrop && vConst.PHOTO_VIBES.milkdrop);

    // Magic-byte sniffing for MP4, QuickTime MOV, WebM EBML, GIF89a vs HEIC / non-WebM MKV
    const mkIso = brand => new Uint8Array([0,0,0,20, 0x66,0x74,0x79,0x70, ...brand.split("").map(c => c.charCodeAt(0)), 0,0,0,0]);
    assert.strictEqual(coreCtx.photoSniffMime(mkIso("isom")), "video/mp4");
    assert.strictEqual(coreCtx.photoSniffMime(mkIso("qt  ")), "video/quicktime");
    assert.strictEqual(coreCtx.photoSniffMime(mkIso("heic")), "");
    assert.strictEqual(coreCtx.photoSniffMime(mkIso("heif")), "");
    assert.strictEqual(coreCtx.photoSniffMime(mkIso("mif1heic")), "");
    assert.strictEqual(coreCtx.photoSniffMime(mkIso("mif1avif")), "image/avif");

    const webmBytes = new Uint8Array([0x1a,0x45,0xdf,0xa3, 0x9f, 0x42,0x82, 0x84, 0x77,0x65,0x62,0x6d]);
    const mkvBytes = new Uint8Array([0x1a,0x45,0xdf,0xa3, 0x9f, 0x42,0x82, 0x88, 0x6d,0x61,0x74,0x72,0x6f,0x73,0x6b,0x61]);
    assert.strictEqual(coreCtx.photoSniffMime(webmBytes), "video/webm");
    assert.strictEqual(coreCtx.photoSniffMime(mkvBytes), "");

    // Pure-JS GIF89a encoder output sniff
    const frame = new Uint8ClampedArray(8 * 6 * 4);
    for(let i = 0; i < frame.length; i += 4){ frame[i] = 40; frame[i+1] = 220; frame[i+2] = 180; frame[i+3] = 255; }
    const gifBytes = coreCtx.photoEncodeGif89a([frame, frame], 8, 6, 12);
    assert.strictEqual(String.fromCharCode(...gifBytes.slice(0, 6)), "GIF89a");
    assert.strictEqual(gifBytes[gifBytes.length - 1], 0x3B);
    assert.strictEqual(coreCtx.photoSniffMime(gifBytes), "image/gif");

    // Live MilkDrop surface auto-switches single -> polaroid & toggles body.ph-milk
    const milkLex = getLex(coreCtx, ["ph", "mgb", "cyber"]);
    milkLex.mgb.on = false;
    milkLex.cyber.on = false;
    milkLex.ph.on = true;
    coreCtx.photoSetLayout("single", true);
    coreCtx.photoSetSurface("milkdrop", true);
    assert.strictEqual(milkLex.ph.layout, "polaroid", "Live MilkDrop surface auto-switches single -> polaroid");
    assert.strictEqual(coreCtx.photoMilkActive(), true);
    assert.strictEqual(coreCtx.document.body.classList.contains("ph-milk"), true);
    coreCtx.photoSetSurface("linen", true);
    assert.strictEqual(coreCtx.document.body.classList.contains("ph-milk"), false);
    milkLex.ph.on = false;
    coreCtx.photoSyncDomAttrs();

    // DayPrep safe shell sanitization & command builder
    assert.strictEqual(coreCtx.photoPrepBuildCommands("../../bad clip; rm -rf .mov", "mp4").safeIn, "bad_clip_rm_-rf_.mov");
    assert.strictEqual(coreCtx.photoPrepBuildCommands("../../foo/.mov", "mp4").safeIn, "mov");
    const cmdOut = coreCtx.photoPrepBuildCommands("my clip's.mkv", "webm");
    assert(cmdOut.ffmpegCmd.includes("libvpx-vp9") && !cmdOut.ffmpegCmd.includes("\n"), "single-line safe ffmpeg cmd");
    assert(cmdOut.scriptText.startsWith("#!/usr/bin/env bash"), "DayPrep script header present");

    // DayKit / Song Kit CRUD + StepMania/UltraStar linking + export/import + J-Card 1600x1040 export
    const origKv99 = coreCtx.kvDb;
    const memKv99 = new Map();
    coreCtx.kvDb = async (op, k, v) => {
      if (op === "get") return memKv99.has(k) ? memKv99.get(k) : null;
      if (op === "put") { memKv99.set(k, v); return true; }
      if (op === "del") { memKv99.delete(k); return true; }
      return null;
    };
    try {
      const testUri = "spotify:track:unitkit01";
      await coreCtx.kvDb("put", "sim:" + testUri, { title:"Kit Step", ci:0, sync:0, charts:[{ name:"Challenge", meter:10, sec:[1,2] }] });
      await coreCtx.kvDb("put", "sing:" + testUri, { c:{ title:"Kit Vocal", notes:[{ t:1, d:0.5, p:60, w:"la", k:"n" }], lines:[0] }, off:0 });
      await coreCtx.songKitSave(testUri, { bookId:"default", cardIdx:0, note:"Arcade memory 1999", milkPreset:"Geiss - Spiral", autoApply:true }, { name:"Night Drive", artists:"Synth Crew" });
      const ins = await coreCtx.songKitInspect(testUri);
      assert.strictEqual(ins.kit.note, "Arcade memory 1999");
      assert(ins.sim && ins.sing);
      const exportedKit = await coreCtx.songKitExportJson(testUri);
      assert.strictEqual(exportedKit.format, "songkit");
      assert.strictEqual(exportedKit.kits.length, 1);
      await coreCtx.songKitClear(testUri);
      assert.strictEqual((await coreCtx.songKitInspect(testUri)).kit, null);
      await coreCtx.songKitImportJson(JSON.stringify(exportedKit));
      assert.strictEqual((await coreCtx.songKitInspect(testUri)).kit.milkPreset, "Geiss - Spiral");

      // Cassette J-Card 1600x1040 export check
      const jcTexts = [];
      const jcCtx = {
        save(){}, restore(){}, translate(){}, rotate(){}, beginPath(){}, rect(){}, clip(){},
        arc(){}, bezierCurveTo(){}, moveTo(){}, lineTo(){}, stroke(){}, fill(){}, setLineDash(){},
        fillRect(){}, strokeRect(){}, drawImage(){},
        fillText(txt){ jcTexts.push(String(txt)); },
        measureText(t){ return { width:String(t).length * 8 }; },
        createLinearGradient(){ return { addColorStop(){} }; },
        createRadialGradient(){ return { addColorStop(){} }; }
      };
      const jcOut = await coreCtx.photoExportPosterCanvas({ canvas:{ width:0, height:0, getContext(){ return jcCtx; } }, format:"jcard" });
      assert.deepStrictEqual([jcOut.width, jcOut.height, jcOut.format], [1600, 1040, "jcard"]);
      assert(jcTexts.some(t => t.includes("DAYAMP J-CARD")), "J-Card footer present");
      assert(jcTexts.some(t => t.includes("Arcade memory 1999")), "Song Kit Liner Note printed on J-Card");

      // Verify J-Card prints formatted track duration (3:05) when S.track/dur is set
      const jcLex = getLex(coreCtx, ["S"]);
      const prevTrack = jcLex.S.track;
      jcLex.S.track = { uri:testUri, name:"Night Drive", artists:"Synth Crew", dur:185000 };
      jcTexts.length = 0;
      await coreCtx.photoExportPosterCanvas({ canvas:{ width:0, height:0, getContext(){ return jcCtx; } }, format:"jcard" });
      assert(jcTexts.some(t => t === "03:05"), "J-Card prints track duration 03:05");
      jcLex.S.track = prevTrack;

      await coreCtx.songKitClear(testUri);
      await coreCtx.kvDb("del", "sim:" + testUri);
      await coreCtx.kvDb("del", "sing:" + testUri);
    } finally {
      coreCtx.kvDb = origKv99;
    }

    // Sing Upgrade Suite: Purist UltraStar, Lyric Rail, Stage Performers, DayBand Co-op, Quick Chart Builder, Scorecard, Requests, Hype, DayLine DTMF
    {
      const suLex = getLex(coreCtx, ["sng", "S", "sp", "SING_DEMOS", "singStyle", "LS"]);
      // 1. Local keepLyrics syllable parsing + lyric rail text output
      const localC = coreCtx.singParse("#TITLE:LocalTest\n#ARTIST:Tester\n#BPM:120\n#GAP:500\n: 0 4 0 Hello \n: 4 4 2 world\nE", { keepLyrics: true });
      assert.strictEqual(localC.hasLyrics, true);
      assert.strictEqual(localC.notes[0].s, "Hello ");
      assert.strictEqual(localC.notes[1].s, "world");
      const oicC = coreCtx.singParse("#TITLE:OIC\n#BPM:120\n: 0 4 0 Secret \nE");
      assert.strictEqual(oicC.hasLyrics, undefined);
      assert.strictEqual(oicC.notes[0].s, undefined);

      // 2. Quick Chart Builder round-trip (LRC -> UltraStar .txt -> singParse)
      const built = coreCtx.singBuildChartFromLrc("[00:02.00] Shine bright tonight\n[00:05.00] Keep singing loud", { bpm: 120, title: "Quick", artist: "Day" });
      assert(built.notes.length >= 5 && built.hasLyrics === true);
      const txtOut = coreCtx.singFormatUltraStarTxt(built);
      const parsedBack = coreCtx.singParse(txtOut, { keepLyrics: true });
      assert(parsedBack && parsedBack.notes.length === built.notes.length && parsedBack.hasLyrics === true);

      // 3. Stage Default vs Purist UltraStar render & performer gating
      suLex.sng.chart = localC;
      suLex.sng.uri = "local:purist";
      suLex.sng.free = false;
      suLex.S.track = { uri: "local:purist", name: "LocalTest", artists: "Tester", local: true };
      suLex.LS.set("ra_sngstyle", "purist");
      assert.strictEqual(suLex.singStyle(), "purist");
      assert.strictEqual(coreCtx.singDrawPerformers({}, 800, 400, 1, 1000, 1, "cool", {}, 12), 0, "Purist must hide Stage Performers");
      assert.strictEqual(coreCtx.singPaintHypeFx({}, 800, 400, 1, 1000, 14, () => {}, {}), 0, "Purist must hide Crowd Hype FX");
      const puristTexts = [];
      const mockCvCtx = new Proxy({
        canvas: { width: 800, height: 400 },
        createLinearGradient: () => ({ addColorStop() {} }),
        createRadialGradient: () => ({ addColorStop() {} }),
        measureText: s => ({ width: String(s || "").length * 6 }),
        fillText: s => puristTexts.push(String(s)),
      }, { get: (t, k) => (k in t ? t[k] : () => {}) });
      coreCtx.singPaint(mockCvCtx, 800, 400, 1, 0.7, { over: true });
      assert(puristTexts.some(t => t.includes("Hello")), "Purist lyric rail renders local syllables");
      assert(!puristTexts.some(t => t.includes("ENCORE")), "Purist hides Encore Drive badge");
      suLex.LS.del("ra_sngstyle");

      // 3b. StepGen-Expanded Karaoke Styling Engine: 10 curated presets, 6-slot mixer, custom saves & canvas render
      assert(typeof coreCtx.singLookResolve === "function", "singLookResolve must be exposed");
      assert.strictEqual(coreCtx.singLookId(), "cinema", "default Karaoke styling must be cinema");
      for (const presetId of ["cinema", "tokyo", "synthwave", "sakura", "vaporwave", "cyber", "arcade", "jsrf", "ocean", "purist"]) {
        coreCtx.singLookSet(presetId, { quiet: true });
        assert.strictEqual(coreCtx.singLookId(), presetId, `singLookSet(${presetId}) must activate preset`);
        const th = coreCtx.singTheme(null, true);
        assert.strictEqual(th.look.id, presetId, `singTheme must embed resolved look for ${presetId}`);
        coreCtx.singPaint(mockCvCtx, 800, 400, 1, 0.7, { over: true, th });
      }
      coreCtx.singLookSet("cinema", { quiet: true });
      coreCtx.singLookMixSet("lyrics", "tv");
      coreCtx.singLookMixSet("backdrop", "sakura");
      coreCtx.singLookMixSet("callout", "NIGHT OWL!");
      const mixed = coreCtx.singLookResolve();
      assert.strictEqual(mixed.lyrics, "tv", "slot mixer must override lyrics slot");
      assert.strictEqual(mixed.backdrop, "sakura", "slot mixer must override backdrop slot");
      assert.strictEqual(mixed.callout, "NIGHT OWL!", "slot mixer must override custom hype callout word");
      const savedMix = coreCtx.singLookSaveCustom("Midnight Lounge");
      assert(savedMix && savedMix.user === true, "singLookSaveCustom must persist user styling");
      assert.strictEqual(coreCtx.singLookResolve().lyrics, "tv", "saved custom styling must preserve mixed slots");
      coreCtx.singLookDeleteCustom(savedMix.id);
      assert.strictEqual(coreCtx.singLookId(), "cinema", "deleting active user styling must fall back to cinema");
      coreCtx.singLookMixReset();
      suLex.LS.del("ra_sngtheme");
      suLex.LS.del("ra_sngmix");
      suLex.LS.del("ra_snguserthemes");
      suLex.LS.del("ra_sngstyle");

      // 4. DayBand Co-op step hit charges shared Encore Drive & switches cleanly
      coreCtx.setDayBand(true);
      assert.strictEqual(coreCtx.dayBandOn(), true);
      suLex.sng.game.drive = 97;
      coreCtx.dayBandOnStepHit(0, 25);
      assert.strictEqual(suLex.sng.game.driveOn, true, "Perfect/combo hit fills shared DayBand Encore Drive");
      coreCtx.setDayBand(false);
      assert.strictEqual(coreCtx.dayBandOn(), false);

      // 5. Encore Scorecard Poster Canvas 1200x800
      const scCv = coreCtx.singRenderScorecardCanvas({ grade: "S", rank: "ENCORE LEGEND", stars: 5, goldStars: true, stagePoints: 18400, score: 9650, hitPct: 98 });
      assert(scCv && scCv.width === 1200 && scCv.height === 800);

      // 6. Guest requests, Hype, Switchboard queue, DTMF & Twitch !callin
      assert.strictEqual(coreCtx.singOnGuestRequest({ title: "Mr. Brightside", artist: "The Killers", by: "Alex" }), true);
      assert(suLex.sng.requests.some(r => r.title === "Mr. Brightside"));
      const clrCalls = coreCtx.singLineEnqueueCaller({ name: "PhoneCaller1", userId: "tw_1", source: "twitch" });
      assert(clrCalls && suLex.sng.lineQueue.length >= 1);
      await coreCtx.singVoteOpen(["Alice", "Bob"]);
      assert.strictEqual(coreCtx.singOnGuestDtmf({ id: "caller1", digit: "2" }), true);
      assert.strictEqual(suLex.sng.vote.counts[1], 1, "DTMF '2' casts vote for choice 2");
      assert.strictEqual(coreCtx.singOnGuestDtmf({ id: "caller1", digit: "A" }), true);
      assert(suLex.sng.hypeFx.some(h => h.kind === "priority"), "DTMF 'A' triggers Silver Box Priority Hype");
      coreCtx.singVoteClose();

      // 7. Auto-Chart DSP: vocal bandpass + center-channel isolation + octave smoothing + LRC alignment
      const sr = 22050, dur = 3.2, N = Math.floor(sr * dur);
      const pcmL = new Float32Array(N), pcmR = new Float32Array(N);
      for (let i = 0; i < N; i++) {
        const t = i / sr;
        const fVox = t < 1.0 ? 261.63 : t < 2.0 ? 329.63 : 392.00;
        const vox = 0.45 * Math.sin(2 * Math.PI * fVox * t);
        const sideDistract = 0.85 * Math.sin(2 * Math.PI * 440.0 * t); // louder stereo-left distractor
        const subRumble = 0.45 * Math.sin(2 * Math.PI * 55.0 * t);
        pcmL[i] = vox + sideDistract + subRumble;
        pcmR[i] = vox + subRumble;
      }
      const ext = coreCtx.singExtractVocalFrames(pcmL, pcmR, sr);
      assert(ext.voicedCount >= 35, `expected voiced frames >= 35, got ${ext.voicedCount}`);
      const medInWin = (t0, t1) => {
        const vals = ext.frames.filter(f => f.t >= t0 && f.t <= t1 && f.midi > 0).map(f => f.midi).sort((a, b) => a - b);
        return vals.length ? vals[vals.length >> 1] : 0;
      };
      assert(Math.abs(medInWin(0.15, 0.85) - 60) <= 1, `expected C4 (~60), got ${medInWin(0.15, 0.85)}`);
      assert(Math.abs(medInWin(1.15, 1.85) - 64) <= 1, `expected E4 (~64), got ${medInWin(1.15, 1.85)}`);
      assert(Math.abs(medInWin(2.15, 2.85) - 67) <= 1, `expected G4 (~67), got ${medInWin(2.15, 2.85)}`);

      const noisyFrames = [
        { t: 0.0, midi: 60 }, { t: 0.04, midi: 60 }, { t: 0.08, midi: 0 }, { t: 0.12, midi: 60 },
        { t: 0.16, midi: 72 }, { t: 0.20, midi: 60 }, { t: 0.24, midi: 60 },
      ];
      const smFrames = coreCtx.singSmoothMelodyFrames(noisyFrames);
      assert(smFrames[2].midi > 0, "1-frame dropout bridged");
      assert(Math.abs(smFrames[4].midi - 60) <= 1, `12-st spike smoothed back to 60, got ${smFrames[4].midi}`);

      const aligned = coreCtx.singBuildChartFromLrc("[00:00.20] Hello world\n[00:01.20] Sing loud\n[00:02.20] Encore glow", {
        frames: ext.frames, bpm: 120, octaveShift: 12, syncOffsetSec: 0.1
      });
      assert.strictEqual(aligned.source, "audio");
      assert(aligned.notes[0].m >= 71 && aligned.notes[0].m <= 73, `expected +12 octave shift near 72, got ${aligned.notes[0].m}`);
      const rtTxt = coreCtx.singFormatUltraStarTxt(aligned);
      const rtParsed = coreCtx.singParse(rtTxt, { keepLyrics: true });
      assert(rtParsed && rtParsed.notes.length === aligned.notes.length && rtParsed.hasLyrics === true);

      const segOnly = coreCtx.singBuildChartFromLrc("", { frames: ext.frames, bpm: 120 });
      assert.strictEqual(segOnly.source, "audio");
      assert(segOnly.notes.length >= 3, `no-lyrics segmentation expected >= 3 notes, got ${segOnly.notes.length}`);
    }
  }

  // ---- Pass 95: Volume sync/scaling, BPM steppers, Piano Stage UX & M.U.G.E.N. bulk import + DayFight declutter ----
  {
    const loader95 = readJs("boot-loader.js");
    const mods95 = ["sing-pitch.js", ...[...loader95.matchAll(/"\/src\/js\/([^"]+)"/g)].map(m => m[1])];
    const uxCtx = makeBrowserContext();
    uxCtx.screen = { width: 1280, height: 840 };
    uxCtx.innerWidth = 1280; uxCtx.innerHeight = 840;
    uxCtx.document.fullscreenElement = null;
    const winListeners95 = {}, docListeners95 = {};
    const origAddWin95 = uxCtx.addEventListener;
    const origAddDoc95 = uxCtx.document.addEventListener;
    uxCtx.addEventListener = uxCtx.window.addEventListener = (t, fn, cap) => {
      (winListeners95[t] ||= []).push({ fn, cap: !!cap });
      return origAddWin95?.(t, fn, cap);
    };
    uxCtx.document.addEventListener = (t, fn, cap) => {
      (docListeners95[t] ||= []).push({ fn, cap: !!cap });
      return origAddDoc95?.(t, fn, cap);
    };
    for (const m of mods95) vm.runInContext(readJs(m), uxCtx, { filename: m });
    const uxLex = getLex(uxCtx, [
      "S", "masterVolScale", "setMasterVol", "toggleMasterMute", "renderVolPillHtml", "wireVolPill",
      "vpSt", "vpOnKeyDown", "vpOnKeyUp", "vpPracticeSync", "vpSetStage", "virtualPianoOpen", "midiPl",
      "mgb", "mugenProbeZip", "mugenImportDropFiles", "mugenFightEnter", "mugenFightExit", "wszBuildZip"
    ]);
    const kv95 = new Map();
    uxCtx.kvDb = async (op, k, v) => {
      if (op === "set" || op === "put") { kv95.set(k, v); return true; }
      if (op === "get") return kv95.get(k) ?? null;
      if (op === "del") { kv95.delete(k); return true; }
      if (op === "keys") return [...kv95.keys()];
      return null;
    };
    const mk95 = (id = "", tag = "DIV") => ({
      id, tagName: tag, className: "", hidden: false, disabled: false, value: "", textContent: "", innerHTML: "",
      children: [], style: {}, dataset: {}, attributes: {},
      classList: {
        _s: new Set(),
        add(...a) { a.forEach(x => this._s.add(x)); },
        remove(...a) { a.forEach(x => this._s.delete(x)); },
        toggle(x, f) { const on = f !== undefined ? !!f : !this._s.has(x); on ? this._s.add(x) : this._s.delete(x); return on; },
        contains(x) { return this._s.has(x); },
      },
      setAttribute(k, v) { this.attributes[k] = String(v); },
      getAttribute(k) { return this.attributes[k] ?? null; },
      append(...n) { this.children.push(...n); },
      prepend(...n) { this.children.unshift(...n); },
      remove() {},
      addEventListener() {},
      removeEventListener() {},
      querySelector() { return null; },
      querySelectorAll() { return []; },
      closest() { return null; },
      focus() {},
      blur() {},
    });
    const dom95 = new Map();
    const q95 = sel => {
      if (!dom95.has(sel)) {
        const tag = /bpm|vol|scrub/.test(sel) ? "INPUT" : /patch|sel/.test(sel) ? "SELECT" : "DIV";
        const n = mk95(sel.startsWith("#") ? sel.slice(1) : sel, tag);
        if (sel === "#vp_keys" || sel === "#vp_st_keys") {
          for (let m = 36; m <= 96; m++) {
            const k = mk95("", "BUTTON"); k.dataset.m = String(m); n.append(k);
          }
        }
        dom95.set(sel, n);
      }
      return dom95.get(sel);
    };
    uxCtx.$ = q95; uxCtx.document.querySelector = q95; uxCtx.document.getElementById = id => q95("#" + id);
    uxCtx.document.createElement = tag => mk95("", String(tag || "div").toUpperCase());

    // 1. Volume sync & mute restore + HTML pill fallback labels
    const pillHtml = uxLex.renderVolPillHtml("t_vol", { compact: true, label: "Test volume" });
    assert(pillHtml.includes("da_vol_compact") && pillHtml.includes('aria-label="Test volume"'), "renderVolPillHtml accepts compact & label options");
    const masterS = mk95("s1", "INPUT"); masterS.value = "70";
    const masterV = mk95("s1v", "SPAN");
    const masterB = mk95("s1b", "BUTTON");
    uxCtx.document.querySelectorAll = sel => {
      if (sel === '[data-vol-slider="master"]') return [masterS];
      if (sel === '[data-vol-val="master"]') return [masterV];
      if (sel === '[data-vol-mute="master"]') return [masterB];
      if (sel.includes("#vp_keys .vp_k") || sel.includes("#vp_st_keys .vp_k")) return q95("#vp_st_keys").children;
      return [];
    };
    uxLex.setMasterVol(42, { commit: true, flash: false });
    assert.strictEqual(uxLex.S.volume, 42);
    assert(Math.abs(uxLex.masterVolScale() - 0.42) < 1e-6);
    assert.strictEqual(masterS.value, "42");
    assert.strictEqual(masterV.textContent, "42%");
    uxLex.toggleMasterMute();
    assert.strictEqual(uxLex.S.volume, 0);
    assert.strictEqual(masterB.classList.contains("muted"), true);
    uxLex.toggleMasterMute();
    assert.strictEqual(uxLex.S.volume, 42, "unmute must restore previous non-zero volume");

    // 2. VirtualPiano Shift+black key release, Practice folding, cozyUser preservation, Stage popover Escape
    uxCtx.loadScript = async () => {};
    uxLex.virtualPianoOpen();
    uxLex.vpSt.cozyUser = true;
    uxLex.vpSt.full88 = true;
    uxLex.vpSt.cozy = false;
    uxCtx.phone = true;
    uxLex.vpSetStage(true);
    assert.strictEqual(uxLex.vpSt.full88, true, "cozyUser=true keeps manual 88-key choice on mobile Stage");
    assert.strictEqual(uxLex.vpSt.stageSongsOpen, false, "Stage starts with Songs popover closed");
    // Re-attach clean keydown/keyup test
    uxLex.vpOnKeyDown({ code: "KeyQ", key: "Q", shiftKey: true, target: {}, preventDefault() {}, stopPropagation() {} });
    assert(uxLex.vpSt.active.has(54), "Shift+q triggers F#3 (54)");
    uxLex.vpOnKeyUp({ code: "ShiftLeft", key: "Shift", target: {}, preventDefault() {}, stopPropagation() {} });
    uxLex.vpOnKeyUp({ code: "KeyQ", key: "q", shiftKey: false, target: {}, preventDefault() {}, stopPropagation() {} });
    assert.strictEqual(uxLex.vpSt.active.has(54), false, "releasing q after Shift must release F#3 (54), not stick");
    assert.strictEqual(uxLex.midiPl.held.size, 0, "no stuck voices after Shift+q -> Shift up -> q up");

    // Practice folding on 61-key desktop
    uxLex.vpSt.full88 = false;
    uxLex.vpSt.cozy = false;
    uxLex.vpSt.practice = true;
    uxLex.vpSt.timeline = { title: "Low", bpm: 120, dur: 2, notes: [{ t: 0, d: 0.5, m: 24, v: 0.8, ch: 0 }] };
    uxLex.vpSt.pracIdx = 0;
    uxLex.vpPracticeSync();
    assert(uxLex.vpSt.pracNeed.has(36), "Practice folds C1 (24) into C2 (36) on 61-key deck");

    // Stage Escape closes popover first, then exits stage
    const fireDocKey95 = key => {
      let stoppedImm = false;
      const ev = { key, target: {}, preventDefault() {}, stopImmediatePropagation() { stoppedImm = true; }, stopPropagation() {} };
      const hs = [
        ...(winListeners95.keydown || []).filter(h => h.cap),
        ...(docListeners95.keydown || []).filter(h => h.cap),
        ...(docListeners95.keydown || []).filter(h => !h.cap),
        ...(winListeners95.keydown || []).filter(h => !h.cap),
      ];
      for (const h of hs) { h.fn(ev); if (stoppedImm) break; }
    };
    uxLex.vpSt.stageSongsOpen = true;
    fireDocKey95("Escape");
    assert.strictEqual(uxLex.vpSt.stageSongsOpen, false, "first Escape closes Stage popover");
    assert.strictEqual(uxLex.vpSt.stage, true, "first Escape keeps Stage open");
    fireDocKey95("Escape");
    assert.strictEqual(uxLex.vpSt.stage, false, "second Escape exits Stage");
    q95("#cl").onclick?.();

    // 3. M.U.G.E.N. default mode, probe, bulk multi-zip import, and decluttered DayFight HUD
    assert.strictEqual(uxLex.mgb.fightMode, "versus", "default DayFight mode is versus");
    assert.strictEqual(uxLex.mgb.fightCpu, "sparring", "default DayFight CPU is sparring");
    const nonMgZip = uxLex.wszBuildZip([{ name: "main.bmp", data: new Uint8Array([1, 2, 3]) }]);
    assert.strictEqual(await uxLex.mugenProbeZip(Object.assign(new Blob([nonMgZip]), { name: "skin.zip", arrayBuffer: async () => nonMgZip.buffer.slice(nonMgZip.byteOffset, nonMgZip.byteOffset + nonMgZip.byteLength) })), false);

    // Minimal valid SFF v2 header so DayMugen loads offline in VM
    const loaded95 = [];
    uxLex.mgb.lib = {
      async loadChar(slot, c) { loaded95.push({ slot, id: c.id }); return { ok: true, warnings: [], ignoredScripts: [] }; },
      charPortrait() { return { dataUrl: "data:image/png;base64,AA==" }; },
      charState() { return [{ ok: true, name: "P1" }, { ok: true, name: "P2" }]; },
      fightStart() {}, fightStop() {}, fightState() { return { active: true, f: [{ hp: 1000, maxHp: 1000 }, { hp: 1000, maxHp: 1000 }], wins: [0, 0], round: 1, winner: -1, matchWinner: -1 }; },
      setCharSlot() {}, freeChars() {},
    };
    const mkSffV1 = () => {
      const b = new Uint8Array(64);
      const sig = "ElecbyteSpr\0";
      for (let i = 0; i < sig.length; i++) b[i] = sig.charCodeAt(i);
      b[12] = 0; b[13] = 1; b[14] = 0; b[15] = 1;
      return b;
    };
    const mkCharZip = name => uxLex.wszBuildZip([
      { name: `${name}/${name}.def`, data: `[Info]\nname="${name}"\n[Files]\nsprite=${name}.sff\nanim=${name}.air\n` },
      { name: `${name}/${name}.air`, data: "[Begin Action 0]\n0,0, 0,0, 5\n" },
      { name: `${name}/${name}.sff`, data: mkSffV1() },
    ]);
    const bulkFiles = ["AlphaF", "BetaF", "GammaF"].map(n => {
      const z = mkCharZip(n);
      return Object.assign(new Blob([z]), { name: n + ".zip", arrayBuffer: async () => z.buffer.slice(z.byteOffset, z.byteOffset + z.byteLength) });
    });
    const bulkRes = await uxLex.mugenImportDropFiles(bulkFiles, "auto");
    assert(bulkRes && bulkRes.ok && bulkRes.bulk && bulkRes.chars.length === 3, `bulk import expected 3 chars, got ${JSON.stringify(bulkRes)}`);
    assert.strictEqual(uxLex.mgb.cast[0].id, "AlphaF", "1st bulk fighter equips P1");
    assert.strictEqual(uxLex.mgb.cast[1].id, "BetaF", "2nd bulk fighter equips P2");
    assert(uxLex.mgb.charList.includes("GammaF"), "3rd bulk fighter stored in roster without clobbering P1/P2");
  }

  // ---- Pass 96: Couch & Party Upgrade (DayCut!, Couch Daypardy!, Dayless Artist Mode, Universal Favoriting) ----
  {
    const loader96 = readJs("boot-loader.js");
    const mods96 = ["sing-pitch.js", ...[...loader96.matchAll(/"\/src\/js\/([^"]+)"/g)].map(m => m[1])];
    const cpCtx = makeBrowserContext();
    for (const m of mods96) vm.runInContext(readJs(m), cpCtx, { filename: m });
    const mkCpEl = (id = "", tag = "DIV") => {
      const node = {
        id, tagName: String(tag || "DIV").toUpperCase(), className: "", hidden: false, disabled: false, value: "",
        _text: "", _html: "", children: [], style: { setProperty() {} }, dataset: {}, attributes: {},
        classList: {
          _s: new Set(),
          add(...a) { a.forEach(x => this._s.add(x)); },
          remove(...a) { a.forEach(x => this._s.delete(x)); },
          toggle(x, f) { const on = f !== undefined ? !!f : !this._s.has(x); on ? this._s.add(x) : this._s.delete(x); return on; },
          contains(x) { return this._s.has(x); },
        },
        setAttribute(k, v) { this.attributes[k] = String(v); },
        getAttribute(k) { return this.attributes[k] ?? null; },
        removeAttribute(k) { delete this.attributes[k]; },
        append(...n) { this.children.push(...n.filter(x => x && typeof x === "object")); },
        appendChild(n) { if (n && typeof n === "object") this.children.push(n); return n; },
        replaceChildren(...n) { this.children = n.filter(x => x && typeof x === "object"); },
        prepend(...n) { this.children.unshift(...n.filter(x => x && typeof x === "object")); },
        remove() {},
        addEventListener() {},
        removeEventListener() {},
        closest() { return null; },
        focus() {},
        blur() {},
        click() { this.onclick?.({}); },
        querySelector(sel) {
          if (sel === "b" || sel === "span") return mkCpEl("", sel);
          if (sel === ".dc_sv_title" || sel === ".dc_res_title" || sel === ".dc_res_artist") return mkCpEl("", "DIV");
          const walk = root => {
            for (const ch of root.children || []) {
              if (sel.startsWith("#") && ch.id === sel.slice(1)) return ch;
              if (sel.startsWith(".") && String(ch.className || "").split(/\s+/).includes(sel.slice(1))) return ch;
              const hit = walk(ch);
              if (hit) return hit;
            }
            return null;
          };
          return walk(this);
        },
        querySelectorAll() { return []; },
      };
      Object.defineProperty(node, "textContent", {
        get() { return node._text; },
        set(v) { node._text = String(v || ""); node.children = []; },
      });
      Object.defineProperty(node, "innerHTML", {
        get() { return node._html; },
        set(v) { node._html = String(v || ""); if (!node._html) node.children = []; },
      });
      if (node.tagName === "CANVAS") {
        node.width = 0; node.height = 0;
        node.getContext = () => ({
          fillStyle: "", strokeStyle: "", lineWidth: 1, font: "", textAlign: "left",
          createLinearGradient: () => ({ addColorStop() {} }),
          createRadialGradient: () => ({ addColorStop() {} }),
          fillRect() {}, strokeRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, quadraticCurveTo() {},
          closePath() {}, stroke() {}, fill() {}, fillText() {}, save() {}, restore() {}, translate() {}, rotate() {},
          measureText: s => ({ width: String(s || "").length * 10 }),
        });
      }
      return node;
    };
    const dom96 = new Map();
    const q96 = sel => {
      if (sel.startsWith("#")) {
        const setupBody = dom96.get("#setupBody");
        if (setupBody) {
          const hit = setupBody.querySelector(sel);
          if (hit) return hit;
        }
      }
      if (!dom96.has(sel)) {
        const tag = /in|input/.test(sel) ? "INPUT" : "DIV";
        dom96.set(sel, mkCpEl(sel.startsWith("#") ? sel.slice(1) : sel, tag));
      }
      return dom96.get(sel);
    };
    cpCtx.$ = q96;
    cpCtx.document.querySelector = q96;
    cpCtx.document.getElementById = id => q96("#" + id);
    cpCtx.document.querySelectorAll = sel => {
      if (sel === "[data-fav-sync]") {
        const out = [];
        const walk = r => {
          for (const ch of r?.children || []) {
            if (ch.attributes && Object.hasOwn(ch.attributes, "data-fav-sync")) out.push(ch);
            walk(ch);
          }
        };
        walk(dom96.get("#setupBody"));
        return out;
      }
      return [];
    };
    cpCtx.document.createElement = tag => mkCpEl("", tag);

    const cp = getLex(cpCtx, [
      "DAYCUT_STARTER_HEATS", "DAYCUT_TV_HEATS", "DAYCUT_MOVIE_HEATS", "DAYCUT_GAME_HEATS", "DAYCUT_MEDIA_TABS",
      "daycutHasSpotify", "daycutResolveSpotifyTheme", "daycutSpotifyWebUrl", "daycutGridArtUrl",
      "daycutIsVisualMedia", "daycutHeatsForMedia", "daycutCatalogForMedia",
      "daycutNormalizeTrack", "daycutCreateHeat", "daycutActiveTracks",
      "daycutApplyCut", "daycutUndoCut", "daycutForceSave", "daycutCastVote", "daycutResolveVotes",
      "daycutCreateDeathmatch", "daycutResolveDeathmatchPick", "daycutUndoDeathmatchPick",
      "daycutComputeTasteDNA", "daycutRenderArtifactCanvas", "daycutFormatTextSummary",
      "daycutSaveRun", "daycutLoadRun", "daycutOpen",
      "songlessMatch", "songlessCollectOfflineArtists", "songlessOpen",
      "jeopardySetCouchRoster", "jeopardyRenamePlayer", "jeopardyOpen",
      "partyStageOn", "partyStageSyncBar", "partyStageSyncVol", "partyStageMusic", "partyStageOnDocPointerDown",
      "setMasterVol", "isTrackFavorited", "toggleTrackFavorite", "paintHearts",
      "locPlaylistsGet", "locPlaylistsSave", "locPlaylistCreate", "locPlaylistAddTracks",
      "locPlaylistRemoveTrack", "locPlaylistDelete", "locPlaylistTrackKey", "openAddToPlaylistPopover",
      "S", "loc", "locIsFav", "liked", "spoilerShield", "phreak"
    ]);

    // 1. DayCut! core heat + undo + addedSavedKey isolation + force save
    const heat = cp.daycutCreateHeat({
      pack: "chrono",
      mode: "axe",
      players: ["Alex", "Sam"],
      targetCount: 4,
      tracks: cp.DAYCUT_STARTER_HEATS[0].tracks.slice(0, 4),
      label: "Test Heat 84"
    });
    assert.strictEqual(heat.cards.length, 4);
    assert.strictEqual(cp.daycutActiveTracks(heat).length, 4);
    const c1 = cp.daycutApplyCut(heat, 0);
    assert.strictEqual(c1.ok, true);
    assert.strictEqual(heat.turnIdx, 1, "Pass the Axe advances turnIdx");
    assert.strictEqual(heat.cards[0].cutBy, "Alex");
    assert.strictEqual(cp.daycutApplyCut(heat, 1).ok, true);
    const finalCut = cp.daycutApplyCut(heat, 2);
    assert.strictEqual(finalCut.ok, true);
    assert.strictEqual(heat.status, "saved");
    assert.strictEqual(heat.savedTrack.id, heat.cards[3].track.id);
    assert.strictEqual(heat.savedTracks.length, 1);

    const undoFinal = cp.daycutUndoCut(heat);
    assert.strictEqual(undoFinal.ok, true);
    assert.strictEqual(heat.status, "board");
    assert.strictEqual(heat.savedTrack, null);
    assert.strictEqual(heat.savedTracks.length, 0, "undo removes newly saved track key");

    const fs = cp.daycutForceSave(heat, 3, "Host Save");
    assert.strictEqual(fs.ok, true);
    assert.strictEqual(heat.status, "saved");
    assert.strictEqual(cp.daycutActiveTracks(heat).length, 1);
    cp.daycutUndoCut(heat);
    assert.strictEqual(cp.daycutActiveTracks(heat).length, 2, "undo reverses Force Save cleanly");

    // 2. DayCut! Secret Vote + preview + allowRevote + Tie Runoff + voteMode:"save"
    const vHeat = cp.daycutCreateHeat({ mode: "vote", voteMode: "cut", targetCount: 4, tracks: cp.DAYCUT_STARTER_HEATS[0].tracks.slice(0, 4) });
    assert.strictEqual(cp.daycutCastVote(vHeat, "v1", "Pat", 0, false).ok, true);
    assert.strictEqual(cp.daycutCastVote(vHeat, "v1", "Pat", 1, false).ok, false, "allowRevote=false blocks second ballot");
    assert.strictEqual(cp.daycutCastVote(vHeat, "v2", "Jo", 1, true).ok, true);
    const prevTie = cp.daycutResolveVotes(vHeat, { preview: true });
    assert.strictEqual(prevTie.status, "tie");
    assert.strictEqual(Object.keys(vHeat.votes).length, 2, "preview must not clear votes");
    const realTie = cp.daycutResolveVotes(vHeat);
    assert.strictEqual(realTie.status, "tie");
    assert.strictEqual(vHeat.status, "runoff");
    assert.deepStrictEqual(Array.from(vHeat.tieIndices), [0, 1]);
    assert.strictEqual(cp.daycutCastVote(vHeat, "v3", "Sam", 2, true).ok, false, "non-runoff choice rejected");
    assert.strictEqual(cp.daycutCastVote(vHeat, "v3", "Sam", 1, true).ok, true);
    const runoffWin = cp.daycutResolveVotes(vHeat);
    assert.strictEqual(runoffWin.status, "resolved");
    assert.strictEqual(runoffWin.targetIndex, 1);

    // 3. Deathmatch + Taste DNA + Canvas artifacts + non-silent save errors
    const dm = cp.daycutCreateDeathmatch(cp.DAYCUT_STARTER_HEATS[0].tracks.slice(0, 3), "consensus");
    assert.strictEqual(dm.totalMatches, 2);
    const m1 = cp.daycutResolveDeathmatchPick(dm, "a");
    assert.strictEqual(m1.done, false);
    const m2 = cp.daycutResolveDeathmatchPick(dm, "b");
    assert.strictEqual(m2.done, true);
    assert.strictEqual(dm.champion.id, cp.DAYCUT_STARTER_HEATS[0].tracks[2].id);
    assert.strictEqual(cp.daycutUndoDeathmatchPick(dm), true);
    assert.strictEqual(dm.champion, null);

    heat.deathmatch = dm;
    const dna = cp.daycutComputeTasteDNA(heat);
    assert(dna.champion && dna.firstCut && dna.decadesLabel, "Taste DNA populated");
    const cv16 = cp.daycutRenderArtifactCanvas(dna, "16:9", cpCtx.document);
    const cv9 = cp.daycutRenderArtifactCanvas(dna, "9:16", cpCtx.document);
    const cvJc = cp.daycutRenderArtifactCanvas(dna, "jcard", cpCtx.document);
    assert.deepStrictEqual([cv16.width, cv16.height], [1920, 1080]);
    assert.deepStrictEqual([cv9.width, cv9.height], [1080, 1920]);
    assert.deepStrictEqual([cvJc.width, cvJc.height], [1600, 1040]);
    const txtSum = cp.daycutFormatTextSummary(dna, heat);
    assert(txtSum.includes("DAYAMP DAYCUT! RESULTS") && txtSum.includes("Champion:"), "Text summary includes Champion");

    const badLs = { set() { return false; } };
    const saveFail = cp.daycutSaveRun(heat, badLs);
    assert.strictEqual(saveFail.ok, false);
    assert(saveFail.error && saveFail.error.length > 10, "Storage failure must surface explicit error");
    const throwLs = { set() { throw new Error("QuotaExceededError"); } };
    const saveThrow = cp.daycutSaveRun(heat, throwLs);
    assert.strictEqual(saveThrow.ok, false);
    assert(saveThrow.error.includes("QuotaExceededError"));

    // 4. daycutOpen DOM smoke test
    cp.daycutOpen({ fresh: true });
    assert(q96("#setup").classList.contains("show"), "daycutOpen opens modal");
    q96("#dc_wrap");
    q96("#cl").click();
    assert.strictEqual(q96("#setup").classList.contains("show"), false, "Close Arena closes cleanly");

    // 5. Dayless Artist Mode title-only match guard + offline artists
    assert.strictEqual(
      cp.songlessMatch("Daft Punk", { title: "One More Time", artist: "Daft Punk" }, { artistOnly: true }),
      false,
      "By Artist mode must reject artist-only guesses"
    );
    assert.strictEqual(
      cp.songlessMatch("One More Time", { title: "One More Time", artist: "Daft Punk" }, { artistOnly: true }),
      true,
      "By Artist mode accepts actual song title"
    );
    const offArts = cp.songlessCollectOfflineArtists([{ name: "Track A", artists: "Nova Trio, Guest" }], []);
    assert.deepStrictEqual({ ...offArts[0] }, { name: "Nova Trio", count: 1, source: "local" });

    // 6. Couch Daypardy roster & rename helpers
    const jState = { order: ["Player 1", "Player 2"], scores: { "Player 1": 400, "Player 2": 200 }, ctrl: "Player 1" };
    cp.jeopardySetCouchRoster(jState, ["Team Couch"]);
    assert.deepStrictEqual(Array.from(jState.order), ["Team Couch"]);
    cp.jeopardySetCouchRoster(jState, ["Ada", "Grace", "Alan"]);
    cp.jeopardyRenamePlayer(jState, 0, "Ada Lovelace");
    assert.strictEqual(jState.order[0], "Ada Lovelace");

    // 7. Universal Song Favoriting (Local + Spotify + Spoiler Shield + live paintHearts sync)
    cp.loc.q = [{ name: "Neon Expressway", artists: "Chrome Horizon", album: "Night Drive", year: "1984", duration_ms: 190000 }];
    cp.loc.i = 0; cp.loc.on = true;
    const locTr = cp.loc.q[0];
    assert.strictEqual(cp.isTrackFavorited(locTr), false);
    await cp.toggleTrackFavorite(locTr);
    assert.strictEqual(cp.isTrackFavorited(locTr), true);
    const syncBtn = mkCpEl("dc_sync_test", "BUTTON");
    syncBtn.setAttribute("data-fav-sync", "1");
    let syncedVal = false;
    syncBtn._syncFav = () => { syncedVal = cp.isTrackFavorited(locTr); };
    dom96.get("#setupBody").children.push(syncBtn);
    cp.paintHearts();
    assert.strictEqual(syncedVal, true, "paintHearts invokes [data-fav-sync]._syncFav()");
    await cp.toggleTrackFavorite(locTr);
    assert.strictEqual(cp.isTrackFavorited(locTr), false);

    // Spoiler shield refuses favoriting masked S.track
    cp.S.track = { uri: "spotify:track:secret123", name: "Secret Song", artists: "Masked" };
    cp.liked.set("spotify:track:secret123", false);
    cp.spoilerShield.active = true;
    const shieldedRes = await cp.toggleTrackFavorite(undefined);
    assert.strictEqual(shieldedRes, false);
    assert.strictEqual(cp.isTrackFavorited("spotify:track:secret123"), false, "Spoiler shield prevents leaking/toggling active track");
    cp.spoilerShield.active = false;

    // 8. SRCH easter egg triggers
    assert.strictEqual(cp.phreak("daycut"), true);
    q96("#cl").click();
    assert.strictEqual(cp.phreak("couchdaypardy"), true);
    q96("#cl").click();
    assert.strictEqual(cp.phreak("artistguess"), true);
    q96("#cl").click();

    // 9. Local Playlist CRUD, Spoiler-Shielded Add-to-Playlist Escape Teardown, and Redesigned Dayless VM Contract
    const saveErr = cp.locPlaylistsSave([], { set: () => false });
    assert.strictEqual(saveErr.ok, false);
    assert.ok(String(saveErr.error || "").length > 0, "locPlaylistsSave reports storage failure non-silently");

    const otherLoc = { name: "Moonlight Loop", artists: "Solaris", album: "Echoes", year: "1991", duration_ms: 210000 };
    const plCreate = cp.locPlaylistCreate("Friday Hits", [locTr]);
    assert.strictEqual(plCreate.ok, true);
    assert.strictEqual(plCreate.addedCount, 1);
    assert.ok(cp.locPlaylistsGet().some(p => p.id === plCreate.playlist.id && p.name === "Friday Hits"));

    const plAdd = cp.locPlaylistAddTracks(plCreate.playlist.id, [locTr, otherLoc]);
    assert.strictEqual(plAdd.ok, true);
    assert.strictEqual(plAdd.addedCount, 1);
    assert.strictEqual(plAdd.skippedCount, 1);

    const plRem = cp.locPlaylistRemoveTrack(plCreate.playlist.id, cp.locPlaylistTrackKey(locTr));
    assert.strictEqual(plRem.ok, true);
    assert.strictEqual(plRem.removed, 1);

    const plDel = cp.locPlaylistDelete(plCreate.playlist.id);
    assert.strictEqual(plDel.ok, true);
    assert.strictEqual(cp.locPlaylistsGet().some(p => p.id === plCreate.playlist.id), false);

    // Spoiler shield refuses opening Add to Playlist on current masked S.track
    cp.S.track = { uri: "spotify:track:secret123", name: "Secret Song", artists: "Masked" };
    cp.spoilerShield.active = true;
    assert.strictEqual(cp.openAddToPlaylistPopover(undefined), false, "Add-to-Playlist refuses masked track");
    cp.spoilerShield.active = false;

    // Popover mounts to document.body and closes only via Escape without dismissing #setup.show
    const prevBody96 = cpCtx.document.body;
    const prevAdd96 = cpCtx.document.addEventListener;
    const prevRem96 = cpCtx.document.removeEventListener;
    const prevGetId96 = cpCtx.document.getElementById;
    const docBody96 = mkCpEl("body", "BODY");
    docBody96.appendChild = n => {
      if (n && typeof n === "object") {
        n.remove = () => { docBody96.children = docBody96.children.filter(c => c !== n); };
        docBody96.children.push(n);
      }
      return n;
    };
    const docKeyListeners96 = [];
    cpCtx.document.body = docBody96;
    cpCtx.document.addEventListener = (t, fn) => { if (t === "keydown") docKeyListeners96.push(fn); };
    cpCtx.document.removeEventListener = (t, fn) => {
      if (t === "keydown") {
        const idx = docKeyListeners96.indexOf(fn);
        if (idx >= 0) docKeyListeners96.splice(idx, 1);
      }
    };
    cpCtx.document.getElementById = id => docBody96.children.find(c => c.id === id) || prevGetId96(id);
    q96("#setup").classList.add("show");
    const pop96 = cp.openAddToPlaylistPopover(locTr);
    assert.ok(pop96 && pop96.id === "pl_add_pop");
    assert.ok(docBody96.children.some(c => c.id === "pl_add_pop"));
    for (const fn of [...docKeyListeners96]) {
      fn({ key: "Escape", preventDefault() {}, stopImmediatePropagation() {}, stopPropagation() {} });
    }
    assert.strictEqual(docBody96.children.some(c => c.id === "pl_add_pop"), false, "Escape removes #pl_add_pop");
    assert.strictEqual(q96("#setup").classList.contains("show"), true, "Escape on #pl_add_pop leaves #setup.show open");
    assert.strictEqual(docKeyListeners96.length, 0, "closing #pl_add_pop cleans up its Escape listener");
    cpCtx.document.body = prevBody96;
    cpCtx.document.addEventListener = prevAdd96;
    cpCtx.document.removeEventListener = prevRem96;
    cpCtx.document.getElementById = prevGetId96;

    // Dayless Buzz-In redesigned stage template & Cancel Buzz state transition
    cp.songlessOpen("synth");
    const slHtml96 = dom96.get("#setupBody").innerHTML;
    assert.strictEqual(q96("#sl_bars").children.filter(c => String(c.className || "").includes("sl_step")).length, 6, "Dayless renders 6 .sl_step ladder buttons");
    assert.ok(slHtml96.includes('id="sl_vinyl"'), "Dayless renders pure-CSS #sl_vinyl disc");
    assert.ok(slHtml96.includes('id="sl_unbuzz"'), "Dayless renders Cancel Buzz button");
    assert.strictEqual(q96("#sl_unbuzz").hidden, true, "Cancel Buzz starts hidden before buzz");
    q96("#sl_buzz").click();
    assert.strictEqual(q96("#sl_unbuzz").hidden, false, "Buzz reveals Cancel Buzz");
    q96("#sl_unbuzz").click();
    assert.strictEqual(q96("#sl_unbuzz").hidden, true, "Cancel Buzz restores pre-buzz state");
    q96("#cl").click();

    // 10. DayCut! Spotify tok object resolution, URL helpers, Video Games & TV/Movie catalogs, and Year Crawl UI
    const prevTok = vm.runInContext("tok", cpCtx);
    const prevApiFn = cpCtx.api;
    try {
      vm.runInContext("tok = null", cpCtx);
      assert.strictEqual(cp.daycutHasSpotify(), false);
      vm.runInContext("tok = {}", cpCtx);
      assert.strictEqual(cp.daycutHasSpotify(), false);
      vm.runInContext('tok = { access_token: "tok_obj_123" }', cpCtx);
      assert.strictEqual(cp.daycutHasSpotify(), true, "Object tok.access_token counts as signed in");
      vm.runInContext('tok = "legacy_str_tok"', cpCtx);
      assert.strictEqual(cp.daycutHasSpotify(), true);

      vm.runInContext('tok = { access_token: "tok_obj_123" }', cpCtx);
      let apiCalls = 0;
      cpCtx.api = async url => {
        apiCalls++;
        assert.ok(url.includes("/search?type=track"), "queries Spotify track search");
        return {
          tracks: {
            items: [
              { uri: "spotify:track:badkaraoke9999", name: "Main Theme (Karaoke)", artists: [{ name: "Cover Band" }], popularity: 95 },
              { uri: "spotify:track:realtheme12345", name: "Corridors of Time", artists: [{ name: "Yasunori Mitsuda" }], popularity: 72 },
            ],
          },
        };
      };
      const fakeGame = { title: "Chrono Trigger", mediaType: "game", themeTitle: "Corridors of Time", themeArtist: "Yasunori Mitsuda", spotifyQuery: "Corridors of Time Yasunori Mitsuda" };
      const rUri1 = await cp.daycutResolveSpotifyTheme(fakeGame);
      assert.strictEqual(rUri1, "spotify:track:realtheme12345", "Skips karaoke and attaches real URI");
      assert.strictEqual(fakeGame.spotifyUri, "spotify:track:realtheme12345");
      const rUri2 = await cp.daycutResolveSpotifyTheme({ ...fakeGame, spotifyUri: "", uri: "" });
      assert.strictEqual(rUri2, "spotify:track:realtheme12345");
      assert.strictEqual(apiCalls, 1, "Second resolve uses cache without extra API call");

      assert.strictEqual(cp.daycutSpotifyWebUrl(fakeGame), "https://open.spotify.com/track/realtheme12345");
      assert.strictEqual(
        cp.daycutSpotifyWebUrl({ title: "Elden Ring", mediaType: "game", themeTitle: "Elden Ring Main Theme", themeArtist: "Tsukasa Saitoh" }),
        "https://open.spotify.com/search/Elden%20Ring%20Main%20Theme%20Tsukasa%20Saitoh"
      );

      assert.strictEqual(cp.daycutGridArtUrl("https://is1-ssl.mzstatic.com/image/thumb/a/600x600bb.jpg", "grid"), "https://is1-ssl.mzstatic.com/image/thumb/a/300x300bb.jpg");
      assert.strictEqual(cp.daycutGridArtUrl("https://m.media-amazon.com/images/M/MV5BTEST._V1_UX500_.jpg", "grid"), "https://m.media-amazon.com/images/M/MV5BTEST._V1_UX320_.jpg");
      assert.strictEqual(cp.daycutGridArtUrl("https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1245620/library_600x900_2x.jpg", "grid"), "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1245620/library_600x900.jpg");
      assert.strictEqual(cp.daycutGridArtUrl("https://is1-ssl.mzstatic.com/image/thumb/a/600x600bb.jpg", "full"), "https://is1-ssl.mzstatic.com/image/thumb/a/600x600bb.jpg");

      assert.strictEqual(cp.DAYCUT_MEDIA_TABS.length, 4, "4 media tabs: Songs, TV, Movies, Games");
      assert.strictEqual(cp.DAYCUT_TV_HEATS.length, 8);
      assert.strictEqual(cp.DAYCUT_MOVIE_HEATS.length, 8);
      assert.strictEqual(cp.DAYCUT_GAME_HEATS.length, 6);
      for (const [mt, heats] of [["tv", cp.DAYCUT_TV_HEATS], ["movie", cp.DAYCUT_MOVIE_HEATS], ["game", cp.DAYCUT_GAME_HEATS]]) {
        assert.strictEqual(cp.daycutIsVisualMedia(mt), true);
        for (const h of heats) {
          assert.ok(h.tracks.length >= 8, `${mt}:${h.id} has >=8 items`);
          for (const t of h.tracks) {
            assert.strictEqual(t.mediaType, mt);
            assert.ok(String(t.art || "").startsWith("https://"), `${mt}:${t.title} has https art`);
            assert.ok(/^\d{4}$/.test(String(t.year || "")), `${mt}:${t.title} has 4-digit year`);
            assert.ok(t.themeTitle && t.spotifyQuery, `${mt}:${t.title} has theme & spotifyQuery`);
          }
        }
      }

      const gHeat = cp.daycutCreateHeat({ pack: "game", mediaType: "game", targetCount: 4, tracks: cp.DAYCUT_GAME_HEATS[0].tracks.slice(0, 4) });
      assert.strictEqual(gHeat.mediaType, "game");
      const gDna = cp.daycutComputeTasteDNA(gHeat);
      let sawGameHeader = false;
      const gameDoc = {
        ...cpCtx.document,
        createElement(tag) {
          const el = mkCpEl("", tag);
          if (String(tag).toUpperCase() === "CANVAS") {
            el.width = 0; el.height = 0;
            const baseCtx = el.getContext("2d");
            el.getContext = () => ({ ...baseCtx, fillText(txt) { if (String(txt).includes("DAYCUT! GAME CHAMPION")) sawGameHeader = true; } });
          }
          return el;
        }
      };
      const gCv = cp.daycutRenderArtifactCanvas(gDna, "16:9", gameDoc);
      assert.deepStrictEqual([gCv.width, gCv.height], [1920, 1080]);
      assert.strictEqual(sawGameHeader, true, "Artifact canvas renders GAME CHAMPION heading");

      cp.daycutOpen({ fresh: true, mediaType: "game" });
      assert.strictEqual(cp.daycutHeatsForMedia("game").length, 6);
      assert.ok(q96("#dc_spot_link"), "Spotify pill exists in audition bar");
      assert.ok(q96("#dc_reroll_btn"), "New Deal button exists in header");
      assert.ok(q96("#dc_quick_cats").children[0].children.length === 4, "4 tabs rendered in .dc_media_seg");
      const yrCrawlBtn = q96("#dc_quick_cats").children.find(c => String(c.textContent || "").includes("Year Crawl"));
      assert.ok(yrCrawlBtn, "Year Crawl button rendered on visual media tabs");
      yrCrawlBtn.click();
      const subBtns = q96("#dc_sub").children[0]?.children?.map(b => b.textContent) || [];
      assert.ok(subBtns.includes("2010s") && subBtns.includes("2020s"), "Year Crawl renders 2010s and 2020s era chips");
      assert.ok(String(q96("#setup .h").textContent).includes("Game"), "Year Crawl preserves game mediaType");
      const htmlGame = dom96.get("#setupBody").innerHTML;
      assert.ok(htmlGame.includes("dc_aud") && htmlGame.includes("dc_spot_link") && htmlGame.includes("dc_reroll_btn"));

      // Dynamic reroll via #dc_reroll_btn calls /api/media-discover and passes exclude on subsequent deals
      const prevFetch96 = cpCtx.fetch;
      const prevLoc96 = cpCtx.location;
      const discoverUrls96 = [];
      try {
        cpCtx.location = { protocol: "http:", origin: "http://127.0.0.1:8765" };
        cpCtx.fetch = async url => {
          const u = String(url || "");
          if (u.startsWith("/api/media-discover")) {
            discoverUrls96.push(u);
            const batch = discoverUrls96.length === 1
              ? ["Half-Life 2", "Shadow of the Colossus", "Resident Evil 4", "Metroid Prime 2"]
              : ["System Shock 2", "Deus Ex", "Thief II", "Max Payne"];
            return {
              ok: true,
              json: async () => ({
                results: batch.map((title, idx) => ({
                  title,
                  year: "2004",
                  qid: "videoGame",
                  subtitle: "Metacritic 95",
                  art: `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${100 + idx}/library_600x900.jpg`,
                })),
                poolSize: 20,
                unseenRemaining: 12,
              }),
            };
          }
          return { ok: true, json: async () => ({ results: [] }) };
        };
        const gameChips = q96("#dc_quick_cats").children;
        const retroChip = gameChips.find(c => String(c.textContent || "").includes("Retro"));
        if (retroChip) retroChip.click();
        q96("#dc_reroll_btn").click();
        await new Promise(r => setTimeout(r, 30));
        assert.ok(discoverUrls96.length >= 1 && discoverUrls96[0].includes("/api/media-discover?type=game"), "Reroll calls /api/media-discover");
        const gridCards = () => q96("#dc_main").children.find(ch => ch?.id === "dc_grid")?.children || [];
        const titlesAfterFirst = gridCards().map(c => c.querySelector(".dc_ctitle")?.textContent || "");
        assert.ok(titlesAfterFirst.includes("Half-Life 2"), "Grid updates to dynamic discovered titles");
        q96("#dc_reroll_btn").click();
        await new Promise(r => setTimeout(r, 30));
        assert.ok(discoverUrls96.length >= 2, "Second reroll fires new discover request");
        assert.ok(discoverUrls96[1].includes("exclude=") && discoverUrls96[1].includes("Half-Life"), "Second reroll sends exclude list with prior titles");
        const titlesAfterSecond = gridCards().map(c => c.querySelector(".dc_ctitle")?.textContent || "");
        assert.ok(titlesAfterSecond.includes("System Shock 2"), "Second reroll replaces board with next unseen games");
      } finally {
        cpCtx.fetch = prevFetch96;
        cpCtx.location = prevLoc96;
      }
      q96("#cl").click();
    } finally {
      vm.runInContext(prevTok === null ? "tok = null" : `tok = ${JSON.stringify(prevTok)}`, cpCtx);
      cpCtx.api = prevApiFn;
    }

    // 5. DayCut! default Stage Mode + { stage:false } opt-out + unseen deal rotation
    cp.daycutOpen({ fresh: true });
    assert.strictEqual(cp.partyStageOn(), true, "daycutOpen launches straight into Stage Mode by default");
    const heroFirst = String(q96("#dc_hero_title").textContent || "");
    const firstDealTitles = (q96("#dc_main").children.find(ch => ch?.id === "dc_grid")?.children || []).map(c => c.querySelector(".dc_ctitle")?.textContent || "");
    q96("#pg_st_close").onclick();
    assert.strictEqual(cp.partyStageOn(), false, "Closing DayCut! stage exits Stage Mode");

    cp.daycutOpen({ fresh: true, stage: false });
    assert.strictEqual(cp.partyStageOn(), false, "daycutOpen({ stage:false }) respects windowed opt-out");
    const heroSecond = String(q96("#dc_hero_title").textContent || "");
    const secondDealTitles = (q96("#dc_main").children.find(ch => ch?.id === "dc_grid")?.children || []).map(c => c.querySelector(".dc_ctitle")?.textContent || "");
    assert.ok(heroSecond !== heroFirst || firstDealTitles.join("|") !== secondDealTitles.join("|"), "Sequential DayCut! opens rotate heat & deal unseen shuffled tracks");

    // 6. DayCut! Playlists quick-chip (#dc_pl_chip) loads DayAmp Local Playlists + Favorites
    const prevPls96 = cp.locPlaylistsGet();
    try {
      const sampleSongs = Array.from({ length: 8 }, (_, i) => ({
        key: "loc:track_" + i,
        uri: "local:track_" + i,
        name: "Custom Track " + (i + 1),
        artists: "Local DJ " + (i + 1),
        album: "Vault Mix",
        year: "1998",
        previewUrl: "https://audio.example.invalid/custom_" + i + ".m4a",
      }));
      const plCreated = cp.locPlaylistCreate("Vault Mix");
      cp.locPlaylistAddTracks(plCreated.playlist.id, sampleSongs);
      for (const s of sampleSongs.slice(0, 4)) cp.toggleTrackFavorite(s, { silent: true });
      const plChip = q96("#dc_quick_cats").children.find(c => c.id === "dc_pl_chip");
      assert.ok(plChip, "Playlists… quick chip renders on Songs tab");
      plChip.click();
      const plSel = q96("#dc_sub").querySelector("#dc_pl_select");
      assert.ok(plSel, "Playlist selector renders inside Sources drawer");
      assert.ok(plSel.children.some(op => op.value === "locpl:" + plCreated.playlist.id), "Selector includes DayAmp Local Playlists");
      assert.ok(plSel.children.some(op => op.value === "__favs__"), "Selector includes Favorites");
      plSel.value = "locpl:" + plCreated.playlist.id;
      const dealPlBtn = q96("#dc_sub").querySelector("#dc_pl_deal_btn");
      dealPlBtn.click();
      const dealtCustomTitles = (q96("#dc_main").children.find(ch => ch?.id === "dc_grid")?.children || []).map(c => c.querySelector(".dc_ctitle")?.textContent || "");
      assert.ok(dealtCustomTitles.some(t => t.startsWith("Custom Track ")), "Selecting Local Playlist deals its tracks to DayCut! grid");
    } finally {
      cp.locPlaylistsSave(prevPls96);
    }
    q96("#cl").click();

    // 7. Stage Mode top bar includes music transport & Song/Playlist drawer across games (e.g. Daypardy!)
    cp.jeopardyOpen("classic", { stage: true });
    assert.strictEqual(cp.partyStageOn(), true, "Daypardy enters Stage Mode");
    assert.ok(q96("#pg_st_prev") && q96("#pg_st_play") && q96("#pg_st_next") && q96("#pg_st_songs"), "Stage bar mounts music transport and Songs & Playlists button");
    const popEl96 = q96("#pg_st_music_pop");
    assert.ok(popEl96 && popEl96.hidden === true, "Stage music drawer mounts hidden initially");
    q96("#pg_st_songs").click();
    assert.strictEqual(popEl96.hidden, false, "Clicking Songs & Playlists opens in-stage music drawer");
    const mpRows = q96("#pg_st_mp_body").children || [];
    assert.ok(mpRows.length >= 2, "Stage music drawer lists playlists & crates");
    q96("#pg_st_play").click();
    assert.ok(String(q96("#pg_st_play").textContent).includes("❚❚") || q96("#pg_st_play").classList.contains("on"), "Clicking Play in Stage bar starts crate audio");
    const prevSpoilerActive = !!cp.spoilerShield.active;
    try {
      cp.spoilerShield.active = true;
      cp.partyStageSyncBar();
      assert.ok(String(q96("#pg_st_songs").textContent).includes("Track Masked"), "Stage bar masks current track name during Dayless Mystery Round");
    } finally {
      cp.spoilerShield.active = prevSpoilerActive;
    }
    q96("#pg_st_mp_close").onclick();
    assert.strictEqual(popEl96.hidden, true, "Close button dismisses Stage music drawer");
    q96("#pg_st_songs").click();
    assert.strictEqual(popEl96.hidden, false, "Drawer re-opens before outside pointerdown test");
    cp.partyStageOnDocPointerDown({ target: {} });
    assert.strictEqual(popEl96.hidden, true, "Pointerdown outside drawer dismisses #pg_st_music_pop");
    q96("#pg_st_close").onclick();
    assert.strictEqual(cp.partyStageOn(), false, "Closing Stage clears Stage Mode");

    // 8. Master volume sync + DayCut audition / Stage Jukebox mutual exclusion
    const prevAudio96 = cpCtx.Audio;
    const prevVol96 = cp.S.volume;
    try {
      cpCtx.Audio = function MockAudio() {
        return { hidden: false, preload: "", crossOrigin: "", volume: 1, src: "", paused: true, play() { this.paused = false; return Promise.resolve(); }, pause() { this.paused = true; }, removeAttribute() {}, load() {}, remove() {} };
      };
      cp.daycutOpen({ fresh: true });
      q96("#pg_st_play").click();
      assert.strictEqual(cp.partyStageMusic.playing, true, "Stage Play starts Jukebox when opening DayCut");
      cp.setMasterVol(35, { flash: false });
      assert.strictEqual(Math.round(cp.partyStageMusic.el.volume * 100), 35, "setMasterVol syncs Stage Jukebox audio volume");
      const dcAudEl = getLex(cpCtx, ["daycutActiveAudio"]).daycutActiveAudio;
      assert.strictEqual(Math.round(dcAudEl.volume * 100), 35, "setMasterVol syncs DayCut audition audio volume");
      q96("#dc_play_toggle").click();
      assert.strictEqual(cp.partyStageMusic.playing, false, "Starting DayCut audition stops Stage Jukebox audio cleanly");
      q96("#pg_st_close").onclick();
    } finally {
      cp.S.volume = prevVol96;
      cpCtx.Audio = prevAudio96;
    }
  }

  // Day's Line Revamp: authentic Hoedown country voicings, Intro/Vamp/Finale phases, DayCarey desk, FX drawer & role-specific games
  {
    const wl = getLex(ctx, [
      "WL_HOEDOWN_KEYS", "WL_HOEDOWN_LINES", "WL_HOEDOWN_DEFAULT_BPM", "WL_DAYCAREY_QUIPS",
      "WL_NEWS_COHOST_QUIRKS", "WL_NEWS_SPORTS_QUIRKS", "WL_NEWS_WEATHER_QUIRKS",
      "wlDayCareySvg", "whoselineChordNotes", "whoselineHoedownBar",
      "whoselineStrideStep", "whoselineHoedownPhaseStep", "whoselineWeirdCast",
      "whoselineOpen"
    ]);

    assert.strictEqual(wl.WL_HOEDOWN_DEFAULT_BPM, 134, "Hoedown default BPM sits in authentic country pocket (134)");
    assert.strictEqual(wl.WL_HOEDOWN_LINES.length, 4, "4-line AABB Hoedown teleprompter");
    assert(wl.WL_DAYCAREY_QUIPS.length >= 6 && wl.WL_DAYCAREY_QUIPS.some(q => /twitch/i.test(q)), "DayCarey quips include Twitch points-don't-matter joke");
    const dcSvg = wl.wlDayCareySvg();
    assert(dcSvg.includes("DAYCAREY") && dcSvg.includes("<svg"), "DayCarey SVG caricature renders desk nameplate");

    // Chord voicings: upright bass register (36..52) and exact 3-note chordNotes for Real Piano target guide
    const allKinds = ["I", "I7", "IV", "#IVdim7", "II7", "V7", "I/5", "iii/5", "vi", "bVIdim7"];
    for (const k of wl.WL_HOEDOWN_KEYS) {
      for (const kind of allKinds) {
        const ch = wl.whoselineChordNotes(kind, k.root);
        assert.strictEqual(ch.chordNotes.length, 3, `${kind} in ${k.name} must expose 3 core chordNotes for Real Piano guide`);
        assert(ch.bassNotes.every(m => m >= 36 && m <= 52), `${kind} in ${k.name} bass must stay in upright register 36..52, got ${ch.bassNotes}`);
        assert(ch.chordNotes.every(m => m >= 48 && m <= 84), `${kind} in ${k.name} chordNotes must fit deck 48..84, got ${ch.chordNotes}`);
      }
    }

    // Verse boom-chick stays open & singable on offbeats (sub 1, 3, 5 on Bar 0 Verse 0 has no loud melody spam)
    const bar0Sub1 = wl.whoselineStrideStep(0, 1, 55, 4);
    assert.strictEqual(bar0Sub1.melodyEvents.length, 0, "Verse offbeat sub 1 must stay quiet so singers aren't drowned out");
    assert.strictEqual(bar0Sub1.drums[0].kind, "shaker");
    const bar0Sub2 = wl.whoselineStrideStep(0, 2, 55, 4);
    assert(bar0Sub2.chordEvents.length >= 3 && bar0Sub2.drums[0].kind === "brush", "Beat 2 must play crisp country piano chop + brush");

    // Intro (8 steps), Turnaround Vamp (16 steps), and belted Repeat-Last-Line Finale (13 steps -> applause + isEnd)
    for (let s = 0; s < 8; s++) {
      const stIntro = wl.whoselineHoedownPhaseStep("intro", s, 55);
      assert.strictEqual(stIntro.badge, "INTRO");
      assert(stIntro.melodyEvents.length >= 1, `intro step ${s} plays recognizable Hoedown pickup hook`);
    }
    const vamp0 = wl.whoselineHoedownPhaseStep("vamp", 0, 55);
    const vamp12 = wl.whoselineHoedownPhaseStep("vamp", 12, 55);
    assert.strictEqual(vamp0.badge, "VAMP 1/2");
    assert.strictEqual(vamp12.badge, "VAMP 2/2");
    assert(vamp0.melodyEvents.length >= 1 && vamp12.melodyEvents.length >= 1, "2-bar vamp plays turnaround hook");

    const finMid = wl.whoselineHoedownPhaseStep("finale", 4, 55);
    const finEnd = wl.whoselineHoedownPhaseStep("finale", 12, 55);
    assert.strictEqual(finMid.badge, "FINALE!");
    assert.strictEqual(finEnd.applause, true, "Finale ending crash triggers studio applause");
    assert.strictEqual(finEnd.isEnd, true, "Finale step 12 ends cleanly");
    assert(finEnd.chordEvents.length >= 4 && finEnd.bassEvents.length >= 1, "Finale ends on full G major sting chord");

    // Weird Newscasters assigns role-specific quirks
    const nc = wl.whoselineWeirdCast(["A", "B", "C", "D"]);
    assert.strictEqual(nc.length, 4);
    assert.strictEqual(nc[0].role, "Anchor");
    assert.strictEqual(nc[1].role, "Co-Anchor");
    assert(wl.WL_NEWS_COHOST_QUIRKS.includes(nc[1].quirk), "Co-Anchor gets Co-Anchor quirk");
    assert(wl.WL_NEWS_SPORTS_QUIRKS.includes(nc[2].quirk), "Sports gets Sports quirk");
    assert(wl.WL_NEWS_WEATHER_QUIRKS.includes(nc[3].quirk), "Weather gets Weather quirk");
  }

  console.log("OK full module init + simParse/singParse/singScore/oicRows/parseLRC/themes/eggs/steps/qr unit tests");
}

let __allJsUnitDone = false;
process.on("exit", code => {
  if (code === 0 && !__allJsUnitDone) {
    console.error("FATAL: test_js_modules exited before completion (unresolved await)");
    process.exitCode = 1;
  }
});

(async () => {
  await runAudioTagTests();
  await runParserTests();
  console.log("ALL JS UNIT TESTS PASSED");
  __allJsUnitDone = true;
})().catch(e => {
  console.error(e);
  process.exit(1);
});
