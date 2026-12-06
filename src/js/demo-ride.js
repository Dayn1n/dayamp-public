"use strict";
/* DayAmp "Peel Back the Layers" Interactive Showcase Ride & Procedural .wsz Forge.
 * Generates real uncompressed Winamp 2.x .wsz skins (BMPs + pledit.txt + viscolor.txt
 * + region.txt polygon bezels) in memory and orchestrates an 11-act progressive showcase.
 */

const WSZ_CRC_TBL = (() => {
  const t = new Uint32Array(256);
  for(let i = 0; i < 256; i++){
    let c = i;
    for(let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c >>> 0;
  }
  return t;
})();

function wszCrc32(u8){
  let c = 0xffffffff;
  for(let i = 0; i < u8.length; i++) c = WSZ_CRC_TBL[(c ^ u8[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function wszMakeBmp(w, h, paintFn){
  const W = Math.max(1, w | 0), H = Math.max(1, h | 0);
  const stride = (W * 3 + 3) & ~3;
  const imgSize = stride * H;
  const out = new Uint8Array(54 + imgSize);
  const dv = new DataView(out.buffer);
  out[0] = 0x42; out[1] = 0x4d; // "BM"
  dv.setUint32(2, out.length, true);
  dv.setUint32(10, 54, true);
  dv.setUint32(14, 40, true);
  dv.setInt32(18, W, true);
  dv.setInt32(22, H, true);
  dv.setUint16(26, 1, true);
  dv.setUint16(28, 24, true);
  dv.setUint32(34, imgSize, true);

  const px = (x, y, r, g, b) => {
    const ix = x | 0, iy = y | 0;
    if(ix < 0 || ix >= W || iy < 0 || iy >= H) return;
    const row = H - 1 - iy;
    const off = 54 + row * stride + ix * 3;
    out[off] = b & 255;
    out[off + 1] = g & 255;
    out[off + 2] = r & 255;
  };
  const rect = (x0, y0, rw, rh, rgb) => {
    const [r, g, b] = rgb;
    for(let y = y0; y < y0 + rh; y++) for(let x = x0; x < x0 + rw; x++) px(x, y, r, g, b);
  };
  const box = (x0, y0, rw, rh, hi, lo) => {
    for(let x = x0; x < x0 + rw; x++){ px(x, y0, hi[0], hi[1], hi[2]); px(x, y0 + rh - 1, lo[0], lo[1], lo[2]); }
    for(let y = y0; y < y0 + rh; y++){ px(x0, y, hi[0], hi[1], hi[2]); px(x0 + rw - 1, y, lo[0], lo[1], lo[2]); }
  };
  paintFn({ W, H, px, rect, box });
  return out;
}

function wszBuildZip(entries){
  const enc = new TextEncoder();
  const locals = [], cds = [];
  let offset = 0;
  for(const ent of entries){
    const nameBytes = enc.encode(ent.name);
    const data = ent.data instanceof Uint8Array ? ent.data : enc.encode(String(ent.data || ""));
    const crc = wszCrc32(data);
    const loc = new Uint8Array(30 + nameBytes.length + data.length);
    const ldv = new DataView(loc.buffer);
    ldv.setUint32(0, 0x04034b50, true);
    ldv.setUint16(4, 20, true);
    ldv.setUint16(8, 0, true); // stored
    ldv.setUint32(14, crc, true);
    ldv.setUint32(18, data.length, true);
    ldv.setUint32(22, data.length, true);
    ldv.setUint16(26, nameBytes.length, true);
    loc.set(nameBytes, 30);
    loc.set(data, 30 + nameBytes.length);
    locals.push(loc);

    const cd = new Uint8Array(46 + nameBytes.length);
    const cdv = new DataView(cd.buffer);
    cdv.setUint32(0, 0x02014b50, true);
    cdv.setUint16(4, 20, true);
    cdv.setUint16(6, 20, true);
    cdv.setUint16(10, 0, true);
    cdv.setUint32(16, crc, true);
    cdv.setUint32(20, data.length, true);
    cdv.setUint32(24, data.length, true);
    cdv.setUint16(28, nameBytes.length, true);
    cdv.setUint32(42, offset, true);
    cd.set(nameBytes, 46);
    cds.push(cd);
    offset += loc.length;
  }
  const cdSize = cds.reduce((a, b) => a + b.length, 0);
  const eocd = new Uint8Array(22);
  const edv = new DataView(eocd.buffer);
  edv.setUint32(0, 0x06054b50, true);
  edv.setUint16(8, entries.length, true);
  edv.setUint16(10, entries.length, true);
  edv.setUint32(12, cdSize, true);
  edv.setUint32(16, offset, true);

  const out = new Uint8Array(offset + cdSize + 22);
  let p = 0;
  for(const l of locals){ out.set(l, p); p += l.length; }
  for(const c of cds){ out.set(c, p); p += c.length; }
  out.set(eocd, p);
  return out;
}

const WSZ_PALETTES = {
  chrome:{
    name:"DayAmp-Chrome-98.wsz",
    body:[66, 76, 94], bodyDark:[40, 47, 60], hi:[165, 182, 208], lo:[22, 26, 35],
    lcd:[7, 15, 22], accent:[94, 242, 255], accent2:[94, 255, 168], btn:[124, 137, 158],
    pledit:"[Text]\r\nNormal=#6af2ff\r\nCurrent=#ffffff\r\nNormalBG=#070f16\r\nSelectedBG=#1e466e\r\n",
    vis:[
      "7,15,22", "30,52,70",
      "94,255,168", "94,255,168", "94,242,255", "94,242,255",
      "140,248,255", "180,255,210", "220,255,140", "255,235,90",
      "255,210,70", "255,180,60", "255,150,55", "255,120,60",
      "255,95,85", "255,80,110", "240,70,130", "210,60,150",
      "94,242,255", "110,246,255", "140,250,255", "190,252,255", "240,255,255",
      "255,255,255"
    ]
  },
  hackers:{
    name:"Hackers-Gibson-95.wsz",
    body:[14, 21, 38], bodyDark:[7, 11, 22], hi:[56, 245, 255], lo:[255, 79, 216],
    lcd:[3, 8, 18], accent:[56, 245, 255], accent2:[255, 79, 216], btn:[25, 41, 72],
    pledit:"[Text]\r\nNormal=#38f5ff\r\nCurrent=#ff4fd8\r\nNormalBG=#030812\r\nSelectedBG=#24134a\r\n",
    region:"[Normal]\r\nNumPoints=8\r\nPointList=10,0,265,0,275,10,275,106,265,116,10,116,0,106,0,10\r\n",
    vis:[
      "3,8,18", "28,42,84",
      "255,79,216", "255,105,220", "235,115,255", "185,125,255",
      "120,165,255", "56,245,255", "72,248,235", "94,255,190",
      "110,255,155", "130,255,125", "165,255,105", "205,255,95",
      "255,235,90", "255,190,70", "255,130,85", "255,79,150",
      "56,245,255", "120,250,255", "180,220,255", "230,145,255", "255,79,216",
      "255,79,216"
    ]
  }
};

function skinMakeWsz(preset = "chrome"){
  const P = WSZ_PALETTES[preset === "hackers" ? "hackers" : "chrome"];
  const isHack = preset === "hackers";

  const mainBmp = wszMakeBmp(275, 116, ({ W, H, rect, box, px }) => {
    for(let y = 0; y < H; y++){
      const c = (y & 1) ? P.body : [Math.max(0, P.body[0] - 5), Math.max(0, P.body[1] - 5), Math.max(0, P.body[2] - 5)];
      rect(0, y, W, 1, c);
    }
    box(0, 0, W, H, P.hi, P.lo);
    box(1, 1, W - 2, H - 2, P.hi, P.lo);
    if(isHack){
      for(let x = 14; x < W - 14; x += 24){ px(x, 18, P.accent2[0], P.accent2[1], P.accent2[2]); px(x + 1, 18, P.accent2[0], P.accent2[1], P.accent2[2]); }
      rect(6, 16, 4, H - 24, P.accent);
      rect(W - 10, 16, 4, H - 24, P.accent2);
    }
    // Left clock + spectrum recess + right marquee LCD
    rect(11, 21, 90, 66, P.lcd); box(11, 21, 90, 66, P.lo, P.hi);
    rect(107, 21, 158, 35, P.lcd); box(107, 21, 158, 35, P.lo, P.hi);
    rect(14, 70, 248, 8, P.bodyDark);
  });

  const titlebarBmp = wszMakeBmp(344, 43, ({ rect, box }) => {
    rect(27, 0, 275, 14, P.bodyDark);
    rect(27, 15, 275, 14, P.body);
    rect(34, 4, 78, 5, isHack ? P.accent2 : P.accent);
    rect(164, 4, 88, 5, P.accent);
    rect(34, 19, 78, 5, P.lo);
    rect(164, 19, 88, 5, P.lo);
    box(27, 0, 275, 14, P.hi, P.lo);
    box(27, 15, 275, 14, P.hi, P.lo);
    rect(304, 0, 8, 43, P.bodyDark);
    for(let i = 0; i < 5; i++) rect(306, 4 + i * 7, 4, 4, i === 2 ? P.accent2 : P.accent);
  });

  const cbuttonsBmp = wszMakeBmp(136, 36, ({ rect, box, px }) => {
    const widths = [23, 23, 23, 23, 22];
    let x = 0;
    for(let idx = 0; idx < widths.length; idx++){
      const w = widths[idx];
      for(const pressed of [0, 1]){
        const y0 = pressed * 18;
        rect(x, y0, w, 18, pressed ? P.bodyDark : P.btn);
        box(x, y0, w, 18, pressed ? P.lo : P.hi, pressed ? P.hi : P.lo);
        const ic = isHack ? P.accent : [18, 24, 34];
        const cx = x + (w >> 1), cy = y0 + 8 + pressed;
        if(idx === 0){ // prev
          rect(cx - 5, cy - 3, 2, 7, ic);
          for(let k = 0; k < 4; k++) rect(cx - 2 + k, cy - k, 1, k * 2 + 1, ic);
        } else if(idx === 1){ // play
          for(let k = 0; k < 5; k++) rect(cx - 3 + k, cy - 4 + k, 1, 9 - k * 2, ic);
        } else if(idx === 2){ // pause
          rect(cx - 4, cy - 3, 2, 7, ic);
          rect(cx + 1, cy - 3, 2, 7, ic);
        } else if(idx === 3){ // stop
          rect(cx - 3, cy - 3, 7, 7, ic);
        } else { // next
          for(let k = 0; k < 4; k++) rect(cx - 4 + k, cy - 3 + k, 1, 7 - k * 2, ic);
          rect(cx + 2, cy - 3, 2, 7, ic);
        }
      }
      x += w;
    }
    for(const pressed of [0, 1]){
      const y0 = pressed * 16;
      rect(114, y0, 22, 16, pressed ? P.bodyDark : P.btn);
      box(114, y0, 22, 16, pressed ? P.lo : P.hi, pressed ? P.hi : P.lo);
      const ic = isHack ? P.accent2 : [18, 24, 34];
      for(let k = 0; k < 4; k++) rect(121 + k, y0 + 6 + pressed - k, 7 - k * 2, 1, ic);
      rect(121, y0 + 9 + pressed, 8, 2, ic);
      px(124, y0 + 2, ic[0], ic[1], ic[2]);
    }
  });

  const posbarBmp = wszMakeBmp(307, 10, ({ rect, box }) => {
    rect(0, 0, 248, 10, P.lcd); box(0, 0, 248, 10, P.lo, P.hi);
    rect(248, 0, 29, 10, P.btn); box(248, 0, 29, 10, P.hi, P.lo); rect(256, 3, 13, 4, P.accent);
    rect(278, 0, 29, 10, P.accent2); box(278, 0, 29, 10, P.hi, P.lo);
  });

  const shufrepBmp = wszMakeBmp(75, 85, ({ rect, box }) => {
    rect(0, 0, 28, 15, P.btn); box(0, 0, 28, 15, P.hi, P.lo);
    rect(0, 30, 28, 15, P.bodyDark); box(0, 30, 28, 15, P.lo, P.hi); rect(4, 34, 20, 7, P.accent);
    rect(28, 0, 47, 15, P.btn); box(28, 0, 47, 15, P.hi, P.lo);
    rect(28, 30, 47, 15, P.bodyDark); box(28, 30, 47, 15, P.lo, P.hi); rect(32, 34, 39, 7, P.accent2);
    rect(0, 61, 23, 12, P.btn); box(0, 61, 23, 12, P.hi, P.lo);
    rect(0, 73, 23, 12, P.bodyDark); rect(4, 76, 15, 5, P.accent);
    rect(23, 61, 23, 12, P.btn); box(23, 61, 23, 12, P.hi, P.lo);
    rect(23, 73, 23, 12, P.bodyDark); rect(27, 76, 15, 5, P.accent2);
  });

  const monoBmp = wszMakeBmp(56, 24, ({ rect }) => {
    rect(0, 0, 29, 12, P.lcd); rect(4, 3, 21, 6, P.accent);
    rect(0, 12, 29, 12, P.bodyDark);
    rect(29, 0, 27, 12, P.lcd); rect(33, 3, 19, 6, P.accent2);
    rect(29, 12, 27, 12, P.bodyDark);
  });

  const eqBmp = wszMakeBmp(275, 315, ({ rect, box }) => {
    rect(0, 0, 275, 116, P.body); box(0, 0, 275, 116, P.hi, P.lo);
    rect(0, 134, 275, 14, P.bodyDark); box(0, 134, 275, 14, P.hi, P.lo);
    rect(0, 149, 275, 14, P.body); box(0, 149, 275, 14, P.hi, P.lo);
    rect(10, 119, 26, 12, P.btn); rect(69, 119, 26, 12, P.accent);
    rect(36, 119, 32, 12, P.btn); rect(95, 119, 32, 12, P.accent2);
    rect(224, 164, 44, 12, P.btn); rect(224, 176, 44, 12, P.accent);
    rect(0, 164, 11, 11, P.btn); box(0, 164, 11, 11, P.hi, P.lo);
    rect(0, 176, 11, 11, P.accent2); box(0, 176, 11, 11, P.hi, P.lo);
    for(let i = 0; i < 28; i++){
      const bx = 13 + (i % 14) * 15, by = i > 13 ? 229 : 164;
      rect(bx, by, 14, 63, P.lcd);
      rect(bx + 5, by + 4, 4, 55, P.bodyDark);
      const fillH = Math.max(4, Math.min(54, Math.round(i * 1.9)));
      rect(bx + 3, by + 58 - fillH, 8, fillH, i > 18 ? P.accent2 : P.accent);
    }
    rect(0, 294, 113, 19, P.lcd); box(0, 294, 113, 19, P.lo, P.hi);
    for(let x = 2; x < 110; x += 2) rect(x, 302 + Math.round(Math.sin(x * 0.14) * 5), 2, 2, P.accent);
  });

  const pleditBmp = wszMakeBmp(280, 112, ({ rect, box }) => {
    rect(0, 0, 280, 20, P.bodyDark); box(0, 0, 275, 20, P.hi, P.lo);
    rect(0, 21, 280, 20, P.body); box(0, 21, 275, 20, P.hi, P.lo);
    rect(0, 42, 12, 29, P.body); rect(31, 42, 20, 29, P.body);
    rect(0, 72, 280, 38, P.bodyDark); box(0, 72, 275, 38, P.hi, P.lo);
  });

  const entries = [
    { name:"main.bmp", data:mainBmp },
    { name:"titlebar.bmp", data:titlebarBmp },
    { name:"cbuttons.bmp", data:cbuttonsBmp },
    { name:"posbar.bmp", data:posbarBmp },
    { name:"shufrep.bmp", data:shufrepBmp },
    { name:"monoster.bmp", data:monoBmp },
    { name:"eqmain.bmp", data:eqBmp },
    { name:"pledit.bmp", data:pleditBmp },
    { name:"pledit.txt", data:P.pledit },
    { name:"viscolor.txt", data:P.vis.join("\r\n") + "\r\n" }
  ];
  if(P.region) entries.push({ name:"region.txt", data:P.region });
  return wszBuildZip(entries);
}

const DEMO_RIDE_DURATION_MS = 5600;

const DEMO_RIDE_LS_FALLBACK = [
  "ra_theme", "ra_classic", "ra_wall", "ra_vis", "ra_pos2", "ra_wsize",
  "ra_cview", "ra_bg", "ra_mgstage", "ra_mgsway", "ra_mgbright", "ra_mgframe", "ra_mgvoff",
  "ra_phlayout", "ra_phsurface", "ra_phframe", "ra_phlabels", "ra_phmotion", "ra_phkb", "ra_phfx", "ra_phpulse", "ra_phevery", "ra_phaccent",
  "ra_sngstyle", "ra_sngmode", "ra_skin"
];

function demoRideSnapshotRawLs(){
  const keys = typeof RIDE_SNAP_LS_KEYS !== "undefined" && Array.isArray(RIDE_SNAP_LS_KEYS) ? RIDE_SNAP_LS_KEYS : DEMO_RIDE_LS_FALLBACK;
  const out = {};
  try{
    if(typeof localStorage !== "undefined" && localStorage){
      for(const k of keys) out[k] = localStorage.getItem(k);
    }
  }catch{}
  return out;
}

function demoRidePersistSnap(snap){
  try{
    if(snap?.lsRaw && typeof localStorage !== "undefined" && localStorage){
      localStorage.setItem("ra_ride_snap", JSON.stringify(snap.lsRaw));
    }
  }catch{}
}

function demoRideClearPersistedSnap(){
  try{
    if(typeof localStorage !== "undefined" && localStorage) localStorage.removeItem("ra_ride_snap");
  }catch{}
}

function demoRideRestoreRawLs(lsRaw, onlyKeys){
  if(!lsRaw || typeof localStorage === "undefined" || !localStorage) return;
  const keys = onlyKeys || Object.keys(lsRaw);
  for(const k of keys){
    if(!Object.prototype.hasOwnProperty.call(lsRaw, k)) continue;
    try{
      const v = lsRaw[k];
      if(v === null || v === undefined) localStorage.removeItem(k);
      else if(typeof v === "string") localStorage.setItem(k, v);
    }catch{}
  }
}

const DEMO_RIDE_STATE = {
  active:false,
  paused:false,
  pausedReason:"",
  entering:false,
  act:0,
  timer:0,
  progRaf:0,
  stepStartedAt:0,
  stepDurMs:DEMO_RIDE_DURATION_MS,
  remainingMs:0,
  runTok:0,
  snap:null,
  postStopLs:null,
  keysBound:false,
  skins:{ chrome:null, hackers:null },
  wszCache:{ chrome:null, hackers:null }
};

function demoRideSetSkin(buf, name, slot = "hackers"){
  const key = slot === "chrome" ? "chrome" : "hackers";
  if(!buf){ DEMO_RIDE_STATE.skins[key] = null; return; }
  DEMO_RIDE_STATE.skins[key] = { buf, name:String(name || key + ".wsz") };
}

function demoRideCleanOverlay(){
  try{ if(typeof resetBonusCleanup === "function") resetBonusCleanup(null); }catch{}
  try{
    if(typeof vpSt === "object" && vpSt && vpSt.stage && typeof vpSetStage === "function"){
      vpSt.open = false;
      vpSetStage(false);
    }
  }catch{}
  try{
    if(typeof midiStop === "function") midiStop();
    if(typeof midiReleaseAll === "function") midiReleaseAll();
    if(typeof vpDetachKeys === "function" && typeof vpSt === "object" && vpSt && !vpSt.open && !vpSt.stage) vpDetachKeys();
  }catch{}
  try{
    if(typeof closeSetupModal === "function") closeSetupModal();
    else {
      const s = $("#setup");
      if(s){ s.classList.remove("show"); const b = $("#setupBody"); if(b) b.innerHTML = ""; }
    }
  }catch{}
  try{ if(typeof setSingStage === "function") setSingStage(false); }catch{}
  try{ if(typeof singVoteClose === "function") singVoteClose(); }catch{}
  try{ if(typeof singDemoStop === "function") singDemoStop(); }catch{}
  try{ if(typeof singFreeStop === "function") singFreeStop(); }catch{}
  try{ if(typeof singHelp === "function") singHelp(false); }catch{}
  try{
    if(typeof document !== "undefined" && $("#sng") && typeof showWin === "function" && typeof vis === "object" && vis.sng && !DEMO_RIDE_STATE.snap?.vis?.sng){
      showWin("sng", false);
    }
  }catch{}
  try{ if(typeof cyberOff === "function") cyberOff(); }catch{}
  try{ if(typeof glowSet === "function") glowSet(false); }catch{}
  try{ if(typeof mgb === "object" && mgb && mgb.on && typeof mugenUse === "function") mugenUse(""); }catch{}
}

const DEMO_RIDE_ACTS = [
  {
    id:"classic1998",
    title:"1998 Classic 3-Window Deck",
    narration:"Starts clean in steel mode: Main deck, 10-band EQ, and Playlist stacked the classic way.",
    async enter(){
      demoRideCleanOverlay();
      if(typeof skinClear === "function") skinClear(true);
      if(typeof applyTheme === "function") applyTheme("steel");
      if(typeof setWall === "function" && typeof wall !== "undefined" && wall) setWall(false);
      if(typeof setClassic === "function") setClassic(true);
    }
  },
  {
    id:"wszClassic",
    title:"Hot-Swap a Real .wsz Skin",
    narration:"Loads a real zipped BMP + viscolor.txt .wsz skin straight in browser memory (zero server upload).",
    async enter(isStale){
      demoRideCleanOverlay();
      if(typeof setClassic === "function") setClassic(true);
      const custom = DEMO_RIDE_STATE.skins.chrome;
      const bytes = custom ? custom.buf : (DEMO_RIDE_STATE.wszCache.chrome ||= skinMakeWsz("chrome"));
      const buf = bytes instanceof Uint8Array ? bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) : bytes;
      if(typeof skinApply === "function") await skinApply(buf, custom ? custom.name : "DayAmp-Chrome-98.wsz");
      if(typeof isStale === "function" && isStale()){
        if(typeof skin === "object" && skin && skin.on && typeof skinClear === "function") skinClear(true);
        return;
      }
    }
  },
  {
    id:"layersMilkdrop",
    title:"Peel Back the Layers: Battle Station + MilkDrop",
    narration:"Expands Tuner, Noise Atlas, Step Stream & MilkDrop wallpaper with the built-in Trans Pride Aurora preset.",
    async enter(isStale){
      demoRideCleanOverlay();
      if(typeof setClassic === "function") setClassic(false);
      if(typeof skinClear === "function") skinClear(true);
      if(typeof applyTheme === "function") applyTheme("trans");
      if(typeof applyLayout === "function") applyLayout("battle");
      else {
        for(const id of ["main", "eq", "pl", "viz", "tun", "atl", "stp"]){
          if($("#" + id) && typeof showWin === "function") showWin(id, true);
        }
        if($("#sng") && typeof showWin === "function") showWin("sng", false);
      }
      if(typeof wall !== "undefined" && !wall && typeof setWall === "function") setWall(true);
      if(typeof initViz === "function"){
        try{ await initViz(); }catch{}
        if(typeof isStale === "function" && isStale()) return;
        if(typeof setPresetByName === "function") setPresetByName("DayAmp - Trans Pride Aurora", 0.4);
      }
    }
  },
  {
    id:"mugenStudio",
    title:"M.U.G.E.N. Stage Studio (Procedural SFF v2.010)",
    narration:"Renders procedural SFF v2.010 pixel-art parallax stages locally with live layer table and camera sway controls.",
    async enter(isStale){
      demoRideCleanOverlay();
      if(typeof skinClear === "function") skinClear(true);
      if(typeof setClassic === "function") setClassic(false);
      if(typeof applyTheme === "function") applyTheme("minidisc");
      if(typeof mugenUseDemo === "function"){
        try{ await mugenUseDemo("neon_rooftop"); }catch{}
      }
      if(typeof isStale === "function" && isStale()){
        if(typeof mgb === "object" && mgb && mgb.on && mgb.demoId === "neon_rooftop" && typeof mugenUse === "function"){
          mugenUse("");
          if(!DEMO_RIDE_STATE.active && DEMO_RIDE_STATE.postStopLs){
            demoRideRestoreRawLs(DEMO_RIDE_STATE.postStopLs, ["ra_bg", "ra_mgstage"]);
            DEMO_RIDE_STATE.postStopLs = null;
          }
        }
        return;
      }
      if(typeof mugenStudioOpen === "function") mugenStudioOpen();
    }
  },
  {
    id:"scrapbookStudio",
    title:"Photos & Scrapbook Studio (Polaroid Collage Preview)",
    narration:"Opens Photos & Scrapbook Studio with live Polaroid preview, Quick Vibes, Phone QR Drop, and on-screen drag arranging.",
    async enter(){
      demoRideCleanOverlay();
      if(typeof skinClear === "function") skinClear(true);
      if(typeof setClassic === "function") setClassic(false);
      if(typeof applyTheme === "function") applyTheme("daycast");
      if(typeof photoStudioOpen === "function") photoStudioOpen();
    }
  },
  {
    id:"blueboxHijack",
    title:"Mid-Demo Hijack: 2600 Hz + Little Blue Box",
    narration:"Triggers 2600 Hz trunk seize and pulses MF KP 2111 ST into the 1971 phreak conference bridge.",
    async enter(isStale){
      demoRideCleanOverlay();
      if(typeof skinClear === "function") skinClear(true);
      if(typeof isStale === "function" && isStale()) return;
      if(typeof applyTheme === "function") applyTheme("noir");
      if(typeof phTone === "function") try{ phTone([2600], 0, 0.45); }catch{}
      if(typeof blueBox === "function"){
        blueBox();
        $("#bb_26")?.click();
        for(const k of ["KP", "2", "1", "1", "1", "ST"]){
          document.querySelector(`#setupBody .pad [data-k="${k}"]`)?.click();
        }
      } else if(typeof flash === "function"){
        flash("Phones module omitted in this build", true);
      }
    }
  },
  {
    id:"hackersWsz",
    title:"HACK THE PLANET! (Hackers .wsz + Gibson Overdrive)",
    narration:"Applies an angled region.txt Hackers .wsz bezel over a live 3D wireframe Gibson Overdrive + Acid Burn.",
    async enter(isStale){
      demoRideCleanOverlay();
      if(typeof setClassic === "function") setClassic(false);
      const custom = DEMO_RIDE_STATE.skins.hackers;
      const bytes = custom ? custom.buf : (DEMO_RIDE_STATE.wszCache.hackers ||= skinMakeWsz("hackers"));
      const buf = bytes instanceof Uint8Array ? bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) : bytes;
      if(typeof skinApply === "function") await skinApply(buf, custom ? custom.name : "Hackers-Gibson-95.wsz");
      if(typeof isStale === "function" && isStale()){
        if(typeof skin === "object" && skin && skin.on && typeof skinClear === "function") skinClear(true);
        return;
      }
      for(const id of ["eq", "pl", "tun", "atl", "stp", "sng", "art", "lyr"]){
        if($("#" + id) && typeof showWin === "function") showWin(id, false);
      }
      if(typeof cyberOn === "function") cyberOn();
      if(typeof cyberTrigger === "function") cyberTrigger("overdrive");
    }
  },
  {
    id:"singStage",
    title:"Full-Screen Sing Stage + Stage Performers",
    narration:"Launches full-screen Sing Stage (DayAmp Stage Default) over a live M.U.G.E.N. pier backdrop with 4P scoring, confetti, and Stage Performers.",
    async enter(isStale){
      demoRideCleanOverlay();
      if(typeof skinClear === "function") skinClear(true);
      if(typeof setClassic === "function") setClassic(false);
      if(typeof applyTheme === "function") applyTheme("synthsunset");
      if(typeof LS === "object" && LS?.set) LS.set("ra_sngstyle", "stage");
      if(typeof mugenUseDemo === "function"){
        try{ await mugenUseDemo("sunset_pier"); }catch{}
      }
      if(typeof isStale === "function" && isStale()){
        if(typeof mgb === "object" && mgb && mgb.on && mgb.demoId === "sunset_pier" && typeof mugenUse === "function"){
          mugenUse("");
          if(!DEMO_RIDE_STATE.active && DEMO_RIDE_STATE.postStopLs){
            demoRideRestoreRawLs(DEMO_RIDE_STATE.postStopLs, ["ra_bg", "ra_mgstage"]);
            DEMO_RIDE_STATE.postStopLs = null;
          }
        }
        return;
      }
      if(typeof mugenEnsureCast === "function") try{ await mugenEnsureCast(); }catch{}
      if(typeof singDemoStart === "function") singDemoStart(1, "ffa");
      if(typeof setSingStage === "function") setSingStage(true);
      if(typeof sng !== "undefined" && sng.chart){
        const c = sng.chart;
        const nt = c.notes[4] || c.notes[0];
        if(nt && typeof midiHz === "function" && typeof singFeed === "function" && typeof singScore === "function" && typeof SING_PLAYERS !== "undefined"){
          for(let sl = 1; sl <= 4; sl++){
            const P = SING_PLAYERS[sl];
            if(!P) continue;
            for(let k = 0; k < 10; k++) singFeed(P, c.notes[0].t + k * 0.04, midiHz(c.notes[0].m) * (1 + (sl - 1) * 0.012), 0.96);
            for(let k = 0; k < 10; k++) singFeed(P, nt.t + k * 0.03, midiHz(nt.m) * (1 + (sl - 1) * 0.01), 0.96);
          }
          sng.live = singScore(c, sng.frames, { diff:"stage" });
          for(let sl = 2; sl <= 4; sl++) if(SING_PLAYERS[sl]) SING_PLAYERS[sl].live = singScore(c, SING_PLAYERS[sl].frames, { diff:"stage" });
          sng.game.drive = 100;
          if(typeof singTriggerDrive === "function") singTriggerDrive(nt.t + 0.25);
          if(typeof singConfettiBurst === "function") singConfettiBurst(24);
          sng.game.shown = sng.live.score;
          sng.game.shownPts = sng.live.stagePoints;
          sng.game.pops.push({ text:"WHIPPIN' IT!", col:"#ffd84a", streak:4, mult:8, born:performance.now() });
          if(typeof singBar === "function") singBar();
          if(typeof singStageBarSync === "function") singStageBarSync();
          if(typeof singDraw === "function") singDraw(nt.t + 0.28);
        }
      }
    }
  },
  {
    id:"whoselineHoedown",
    title:"It's Day's Line Anyway! Piano Hoedown",
    narration:"Opens the improv stage with G Major Hoedown chord teleprompter, beat LEDs, cast chips, and a 37-key upright deck.",
    async enter(){
      demoRideCleanOverlay();
      if(typeof skinClear === "function") skinClear(true);
      if(typeof setClassic === "function") setClassic(false);
      if(typeof applyTheme === "function") applyTheme("synthsunset");
      if(typeof whoselineOpen === "function") whoselineOpen("hoedown");
    }
  },
  {
    id:"pianoStage",
    title:"Acoustic Piano Stage over Live Backdrop",
    narration:"Full-screen 61-key acoustic piano stage with falling-note roll, chord OLED, sustain pedal, and live visualizer backdrop.",
    async enter(isStale){
      demoRideCleanOverlay();
      if(typeof skinClear === "function") skinClear(true);
      if(typeof setClassic === "function") setClassic(false);
      if(typeof applyTheme === "function") applyTheme("outrun");
      if(typeof initViz === "function"){
        try{ await initViz(); }catch{}
        if(typeof isStale === "function" && isStale()) return;
        if(typeof setPresetByName === "function") setPresetByName("DayAmp - Trans Pride Aurora", 0.4);
      }
      if(typeof vpSt === "object" && vpSt){
        if(typeof VP_SHEETS !== "undefined" && Array.isArray(VP_SHEETS) && typeof vpParseSheet === "function" && typeof vpToTimeline === "function"){
          const sh = VP_SHEETS.find(s => String(s.name || "").includes("Golden Glow")) || VP_SHEETS[0];
          if(sh) vpSt.timeline = vpToTimeline(vpParseSheet(sh.sheet), sh.bpm, sh.name);
        }
        vpSt.patch = 0;
        if(typeof midiPl === "object" && midiPl) midiPl.patch = 0;
        vpSt.full88 = false;
        const actBpm = vpSt.timeline && Number.isFinite(vpSt.timeline.bpm) ? vpSt.timeline.bpm : 120;
        vpSt.origBpm = typeof vpClampBpm === "function" ? vpClampBpm(actBpm, 120) : actBpm;
        if(typeof vpResetBpm === "function") vpResetBpm();
        else { vpSt.tempo = 1.0; vpSt.bpm = vpSt.origBpm; }
        vpSt.practice = false;
        vpSt.sustain = false;
        vpSt.spaceHeld = false;
        vpSt.open = false;
        if(typeof vpSetStage === "function") vpSetStage(true);
        if(typeof vpPulseKey === "function"){
          vpPulseKey(60, 1200);
          vpPulseKey(64, 1200);
          vpPulseKey(67, 1200);
        }
      }
    }
  },
  {
    id:"weirdCa",
    title:"Weird Machines Lab: Turing-Complete Rule 110 CA",
    narration:"Renders polyglots, quines, zero-eval Bytebeats, ROP synth, and gliders in Rule 110 cellular automata.",
    async enter(){
      demoRideCleanOverlay();
      if(typeof skinClear === "function") skinClear(true);
      if($("#sng") && typeof showWin === "function") showWin("sng", false);
      if(typeof applyTheme === "function") applyTheme("dracula");
      if(typeof weirdLabOpen === "function") weirdLabOpen(5);
    }
  },
  {
    id:"grandFinale",
    title:"Grand Finale: Hackers .wsz + Pride Prism + Tech Deep Cuts",
    narration:"Layers the Hackers .wsz bezel, Rainbow Pride MilkDrop backdrop, cyber lattice, and 6x5 Tech Daypardy!",
    async enter(isStale){
      demoRideCleanOverlay();
      if(typeof applyTheme === "function") applyTheme("pride");
      if(typeof wall !== "undefined" && !wall && typeof setWall === "function") setWall(true);
      if(typeof initViz === "function"){
        try{ await initViz(); }catch{}
        if(typeof isStale === "function" && isStale()) return;
        if(typeof setPresetByName === "function") setPresetByName("DayAmp - Rainbow Pride Prism", 0.4);
      }
      const custom = DEMO_RIDE_STATE.skins.hackers;
      const bytes = custom ? custom.buf : (DEMO_RIDE_STATE.wszCache.hackers ||= skinMakeWsz("hackers"));
      const buf = bytes instanceof Uint8Array ? bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) : bytes;
      if(typeof skinApply === "function") await skinApply(buf, custom ? custom.name : "Hackers-Gibson-95.wsz");
      if(typeof isStale === "function" && isStale()){
        if(typeof skin === "object" && skin && skin.on && typeof skinClear === "function") skinClear(true);
        return;
      }
      if(typeof cyberOn === "function") cyberOn();
      if(typeof jeopardyOpen === "function") jeopardyOpen("deep");
    }
  }
];

function demoRideTakeSnapshot(){
  return {
    lsRaw:demoRideSnapshotRawLs(),
    themeName:typeof themeName === "string" ? themeName : "steel",
    classic:typeof classic !== "undefined" ? !!classic : false,
    wall:typeof wall !== "undefined" ? !!wall : false,
    vis:typeof vis === "object" && vis ? { ...vis } : {},
    pos:typeof pos === "object" && pos ? JSON.parse(JSON.stringify(pos)) : {},
    wsize:typeof wsize === "object" && wsize ? JSON.parse(JSON.stringify(wsize)) : {},
    hadSkin:typeof skin === "object" && skin ? !!skin.on : false,
    skinName:typeof skin === "object" && skin ? String(skin.name || "") : "",
    cview:typeof LS === "object" && LS?.get ? LS.get("ra_cview") : null,
    bg:typeof LS === "object" && LS?.get ? LS.get("ra_bg") : null,
    mgOn:typeof mgb === "object" && mgb ? !!mgb.on : false,
    mgName:typeof mgb === "object" && mgb ? String(mgb.name || "") : "",
    mgStageLs:typeof LS === "object" && LS?.get ? LS.get("ra_mgstage") : null,
    mgSway:typeof mgb === "object" && mgb ? mgb.sway : "normal",
    mgBright:typeof mgb === "object" && mgb ? mgb.bright : 0.9,
    mgCamX:typeof mgb === "object" && mgb ? mgb.camX : null,
    mgFrame:typeof mgb === "object" && mgb ? (mgb.frame || "center") : "center",
    mgVoff:typeof mgb === "object" && mgb && Number.isFinite(mgb.voff) ? mgb.voff : 0,
    phOn:typeof ph === "object" && ph ? !!ph.on : false,
    phState:typeof ph === "object" && ph ? {
      layout:ph.layout, surface:ph.surface, frame:ph.frame, labels:ph.labels,
      motion:ph.motion, kenBurns:ph.kenBurns, fx:ph.fx, pulse:ph.pulse, every:ph.every, accent:ph.accent
    } : null,
    sngStyle:typeof LS === "object" && LS?.get ? LS.get("ra_sngstyle") : null,
    sngMode:typeof LS === "object" && LS?.get ? LS.get("ra_sngmode") : null,
    sngStage:typeof sngStageOn === "function" ? !!sngStageOn() : false,
    sngFree:typeof sng === "object" && sng ? !!sng.free : false,
    hadGlow:typeof glowSt === "function" ? !!glowSt()?.on : false,
    hadCyber:typeof cyber === "object" && cyber ? !!cyber.on : false,
    vpTimeline:typeof vpSt === "object" && vpSt ? vpSt.timeline : null,
    vpPatch:typeof vpSt === "object" && vpSt ? vpSt.patch : 0,
    vpTempo:typeof vpSt === "object" && vpSt ? vpSt.tempo : 1.0,
    vpPractice:typeof vpSt === "object" && vpSt ? !!vpSt.practice : false,
    vpCozy:typeof vpSt === "object" && vpSt ? !!vpSt.cozy : false,
    vpCozyUser:typeof vpSt === "object" && vpSt ? !!vpSt.cozyUser : false,
    vpFull88:typeof vpSt === "object" && vpSt ? !!vpSt.full88 : false,
    vpOrigBpm:typeof vpSt === "object" && vpSt && Number.isFinite(vpSt.origBpm) ? vpSt.origBpm : 120,
    vpBpm:typeof vpSt === "object" && vpSt && Number.isFinite(vpSt.bpm) ? vpSt.bpm : 120,
    vpStage:typeof vpSt === "object" && vpSt ? !!vpSt.stage : false,
    vpOpen:typeof vpSt === "object" && vpSt ? !!vpSt.open : false
  };
}

function demoRideRestoreSnap(snap){
  if(!snap) return;
  const setOrDel = (k, v) => {
    if(typeof LS !== "object" || !LS) return;
    if(v == null) LS.del?.(k);
    else LS.set?.(k, v);
  };
  try{
    setOrDel("ra_sngstyle", snap.sngStyle);
    setOrDel("ra_sngmode", snap.sngMode);
    if(typeof sng === "object" && sng && typeof snap.sngMode === "string") sng.mode = snap.sngMode;
    setOrDel("ra_cview", snap.cview);
    if(typeof vpSt === "object" && vpSt){
      vpSt.timeline = snap.vpTimeline || null;
      vpSt.patch = Number.isFinite(snap.vpPatch) ? snap.vpPatch : 0;
      if(typeof midiPl === "object" && midiPl) midiPl.patch = vpSt.patch;
      vpSt.tempo = Number.isFinite(snap.vpTempo) ? snap.vpTempo : 1.0;
      vpSt.practice = !!snap.vpPractice;
      vpSt.cozy = !!snap.vpCozy;
      vpSt.cozyUser = !!snap.vpCozyUser;
      vpSt.full88 = !!snap.vpFull88;
      vpSt.origBpm = typeof vpClampBpm === "function" ? vpClampBpm(snap.vpOrigBpm, 120) : (Number.isFinite(snap.vpOrigBpm) ? snap.vpOrigBpm : 120);
      if(Number.isFinite(snap.vpBpm)){
        if(typeof vpSetBpm === "function") vpSetBpm(snap.vpBpm);
        else vpSt.bpm = snap.vpBpm;
      }
    }
    if(typeof mgb === "object" && mgb){
      mgb.sway = snap.mgSway || "normal";
      mgb.bright = Number.isFinite(snap.mgBright) ? snap.mgBright : 0.9;
      mgb.camX = snap.mgCamX ?? null;
      mgb.frame = ["center", "fit", "ground"].includes(snap.mgFrame) ? snap.mgFrame : "center";
      mgb.voff = typeof clampNum === "function" ? Math.round(clampNum(snap.mgVoff, -35, 35, 0)) : (Number.isFinite(snap.mgVoff) ? Math.max(-35, Math.min(35, Math.round(snap.mgVoff))) : 0);
      if(typeof mugenApplyPrefs === "function") mugenApplyPrefs();
    }

    if(typeof skinClear === "function") skinClear(true);
    if(typeof applyTheme === "function") applyTheme(snap.themeName || "steel");
    if(typeof classic !== "undefined" && typeof setClassic === "function" && classic !== snap.classic){
      setClassic(snap.classic);
    }
    if(typeof vis === "object" && vis && snap.vis){
      for(const k of Object.keys(vis)) if(!(k in snap.vis)) delete vis[k];
      for(const k of Object.keys(snap.vis)) vis[k] = snap.vis[k];
    }
    if(typeof pos === "object" && pos && snap.pos){
      for(const k of Object.keys(snap.pos)) if(Array.isArray(snap.pos[k])) pos[k] = snap.pos[k].slice();
    }
    if(typeof wsize === "object" && wsize && snap.wsize){
      for(const k of Object.keys(wsize)) if(!(k in snap.wsize)) delete wsize[k];
      for(const k of Object.keys(snap.wsize)) wsize[k] = snap.wsize[k].slice();
    }

    if(typeof wall !== "undefined" && typeof setWall === "function" && wall !== snap.wall) setWall(snap.wall);
    if(snap.mgOn && snap.mgName && typeof bgUse === "function"){
      Promise.resolve(bgUse("mugen", snap.mgName)).catch(() => {});
    } else if(snap.phOn && typeof bgUse === "function"){
      Promise.resolve(bgUse("photo")).catch(() => {});
    } else {
      if(typeof mgb === "object" && mgb && mgb.on && typeof mugenUse === "function") mugenUse("");
    }
    if(typeof ph === "object" && ph && snap.phState){
      Object.assign(ph, snap.phState);
      if(typeof photoSyncDomAttrs === "function") photoSyncDomAttrs();
    }
    if(snap.lsRaw){
      demoRideRestoreRawLs(snap.lsRaw);
    } else {
      setOrDel("ra_cview", snap.cview);
      setOrDel("ra_classic", snap.classic);
      if(typeof vis === "object" && vis) setOrDel("ra_vis", vis);
      if(typeof pos === "object" && pos) setOrDel("ra_pos2", pos);
      if(typeof wsize === "object" && wsize) setOrDel("ra_wsize", wsize);
      setOrDel("ra_bg", snap.bg);
      setOrDel("ra_mgstage", snap.mgStageLs);
    }
    if(snap.hadSkin && typeof skinBoot === "function"){
      if(!snap.lsRaw && snap.skinName) setOrDel("ra_skin", snap.skinName);
      Promise.resolve(skinBoot()).catch(() => {});
    }
    if(typeof place === "function") place();
    if(typeof sizeViz === "function") sizeViz();
    if(typeof glowSet === "function") glowSet(!!snap.hadGlow);
    if(snap.hadCyber && typeof cyberOn === "function") cyberOn();
    if(snap.sngFree && typeof singFreeStart === "function") singFreeStart(!snap.vis?.sng);
    if(snap.sngStage && typeof setSingStage === "function") setSingStage(true);
    if(snap.vpStage && typeof vpSetStage === "function"){
      vpSt.open = !!snap.vpOpen;
      vpSetStage(true);
    } else if(snap.vpOpen && typeof virtualPianoOpen === "function"){
      virtualPianoOpen();
    }
  }catch{}
}

function demoRideProgCancel(){
  if(DEMO_RIDE_STATE.progRaf && typeof cancelAnimationFrame === "function"){
    cancelAnimationFrame(DEMO_RIDE_STATE.progRaf);
  }
  DEMO_RIDE_STATE.progRaf = 0;
}

function demoRideUpdateProgBar(pct){
  const bar = typeof document !== "undefined" ? document.getElementById("rh_prog_bar") : null;
  if(!bar) return;
  const clamped = Math.max(0, Math.min(100, pct));
  bar.style.width = clamped.toFixed(2) + "%";
  bar.classList.toggle("paused", !!DEMO_RIDE_STATE.paused);
}

function demoRideProgTick(){
  if(!DEMO_RIDE_STATE.active || DEMO_RIDE_STATE.paused){
    DEMO_RIDE_STATE.progRaf = 0;
    return;
  }
  const dur = DEMO_RIDE_STATE.stepDurMs || DEMO_RIDE_DURATION_MS;
  const elapsed = Math.max(0, performance.now() - DEMO_RIDE_STATE.stepStartedAt);
  const doneRatio = Math.max(0, Math.min(1, (dur - DEMO_RIDE_STATE.remainingMs + elapsed) / dur));
  demoRideUpdateProgBar(doneRatio * 100);
  if(typeof requestAnimationFrame === "function"){
    DEMO_RIDE_STATE.progRaf = requestAnimationFrame(demoRideProgTick);
  }
}

function demoRideSyncHudReserve(){
  if(typeof document === "undefined" || !document.documentElement?.style) return;
  const hud = document.getElementById("ride_hud") || (typeof $ === "function" ? $("#ride_hud") : null);
  const isPhone = !!(document.body?.classList?.contains("phone") || (typeof phone !== "undefined" && phone));
  if(hud && typeof hud.getBoundingClientRect === "function"){
    const h = Math.ceil(hud.getBoundingClientRect().height || 0);
    if(h > 0) document.documentElement.style.setProperty("--ride-hud-h", (h + (isPhone ? 10 : 14)) + "px");
  }
  const vpBar = typeof document.querySelector === "function" ? document.querySelector("#vp_stage_layer .vp_st_bar") : null;
  if(vpBar && typeof vpBar.getBoundingClientRect === "function"){
    const b = Math.ceil(vpBar.getBoundingClientRect().bottom || 0);
    if(b > 0) document.documentElement.style.setProperty("--vp-bar-h", b + "px");
  }
}

function demoRideOnPageHide(){
  if(DEMO_RIDE_STATE.active) demoRideStop(true);
}

function demoRideIsInHud(hud, t){
  if(!hud || !t) return false;
  if(t === hud) return true;
  const isNode = typeof Node === "function" ? (t instanceof Node) : true;
  if(isNode && typeof hud.contains === "function" && hud.contains(t)) return true;
  return !!(typeof t.closest === "function" && t.closest("#ride_hud"));
}

function demoRideOnKeyDown(e){
  if(!DEMO_RIDE_STATE.active) return;
  if(typeof tips === "object" && tips?.on) return;
  if(typeof isEditableTarget === "function" && isEditableTarget(e.target)) return;
  const hud = typeof document !== "undefined" ? (document.getElementById("ride_hud") || (typeof $ === "function" ? $("#ride_hud") : null)) : null;
  const t = e && e.target;
  const inHud = demoRideIsInHud(hud, t);
  const menu = typeof document !== "undefined" ? (document.getElementById("menu") || (typeof $ === "function" ? $("#menu") : null)) : null;
  if(e.key === "Escape"){
    if(menu && menu.style && menu.style.display === "block"){
      e.preventDefault();
      e.stopImmediatePropagation?.();
      if(typeof menuClose === "function") menuClose(); else menu.style.display = "none";
      return;
    }
    e.preventDefault();
    e.stopImmediatePropagation?.();
    demoRideStop(true);
    return;
  }
  if(menu && menu.style && menu.style.display === "block") return;
  if(e.ctrlKey || e.metaKey || e.altKey) return;
  const onInteractive = !!(t && /^(BUTTON|A|SUMMARY)$/.test(t.tagName || ""));
  const pianoStageOn = typeof vpSt === "object" && !!vpSt?.stage;
  const pausedInteracting = DEMO_RIDE_STATE.paused && DEMO_RIDE_STATE.pausedReason === "Paused (interacting)";
  const nonHudFocused = !!(t && typeof document !== "undefined" && t !== document && t !== document.body && t !== document.documentElement && typeof t.tagName === "string");
  if(e.key === "ArrowRight"){
    if(pausedInteracting && !inHud && nonHudFocused) return;
    e.preventDefault();
    e.stopImmediatePropagation?.();
    if(!e.repeat) demoRideNext();
    return;
  }
  if(e.key === "ArrowLeft"){
    if(pausedInteracting && !inHud && nonHudFocused) return;
    e.preventDefault();
    e.stopImmediatePropagation?.();
    if(!e.repeat) demoRidePrev();
    return;
  }
  if(e.code === "Space" || e.key === " "){
    if(pianoStageOn && !inHud){
      if(!DEMO_RIDE_STATE.paused && !DEMO_RIDE_STATE.entering) demoRidePause("Paused (interacting)");
      return;
    }
    if(onInteractive) return;
    if(pausedInteracting && !inHud && nonHudFocused) return;
    e.preventDefault();
    e.stopImmediatePropagation?.();
    if(!e.repeat) demoRideTogglePause();
    return;
  }
  if(!["Shift", "Control", "Alt", "Meta", "Tab"].includes(e.key) && !DEMO_RIDE_STATE.paused && !DEMO_RIDE_STATE.entering && !inHud){
    demoRidePause("Paused (interacting)");
  }
}

function demoRideOnInteract(e){
  if(!DEMO_RIDE_STATE.active || DEMO_RIDE_STATE.paused || DEMO_RIDE_STATE.entering) return;
  const hud = typeof document !== "undefined" ? (document.getElementById("ride_hud") || (typeof $ === "function" ? $("#ride_hud") : null)) : null;
  if(demoRideIsInHud(hud, e && e.target)) return;
  demoRidePause("Paused (interacting)");
}

function demoRideAttachListeners(){
  if(DEMO_RIDE_STATE.keysBound) return;
  const w = typeof window !== "undefined" ? window : globalThis;
  if(typeof w.addEventListener === "function"){
    w.addEventListener("keydown", demoRideOnKeyDown, true);
    w.addEventListener("pagehide", demoRideOnPageHide);
    w.addEventListener("resize", demoRideSyncHudReserve);
  }
  if(typeof document !== "undefined" && typeof document.addEventListener === "function"){
    document.addEventListener("pointerdown", demoRideOnInteract, true);
    document.addEventListener("input", demoRideOnInteract, true);
  }
  DEMO_RIDE_STATE.keysBound = true;
}

function demoRideDetachListeners(){
  if(!DEMO_RIDE_STATE.keysBound) return;
  const w = typeof window !== "undefined" ? window : globalThis;
  if(typeof w.removeEventListener === "function"){
    w.removeEventListener("keydown", demoRideOnKeyDown, true);
    w.removeEventListener("pagehide", demoRideOnPageHide);
    w.removeEventListener("resize", demoRideSyncHudReserve);
  }
  if(typeof document !== "undefined" && typeof document.removeEventListener === "function"){
    document.removeEventListener("pointerdown", demoRideOnInteract, true);
    document.removeEventListener("input", demoRideOnInteract, true);
  }
  DEMO_RIDE_STATE.keysBound = false;
}

function demoRideRenderHud(){
  if(typeof document === "undefined") return;
  let hud = document.getElementById("ride_hud");
  if(!DEMO_RIDE_STATE.active){
    if(hud){ hud._built = false; hud.remove(); }
    document.body?.classList?.remove("ride-active");
    document.documentElement?.style?.removeProperty?.("--ride-hud-h");
    document.documentElement?.style?.removeProperty?.("--vp-bar-h");
    return;
  }
  document.body?.classList?.add("ride-active");
  if(!hud){
    hud = document.createElement("div");
    hud.id = "ride_hud";
    document.body.appendChild(hud);
  }
  const idx = DEMO_RIDE_STATE.act;
  const act = DEMO_RIDE_ACTS[idx] || DEMO_RIDE_ACTS[0];
  const stateTxt = DEMO_RIDE_STATE.paused ? (DEMO_RIDE_STATE.pausedReason || "Paused") : "Auto";
  if(!hud._built){
    hud._built = true;
    hud.innerHTML = `<div class="rh_prog"><i id="rh_prog_bar"></i></div>
    <div class="rh_top">
      <b id="rh_badge"></b>
      <span id="rh_title"></span>
      <span id="rh_state"></span>
      <div class="rh_pills">${DEMO_RIDE_ACTS.map((a, i) => `<button class="rh_p" data-act="${i}">${i + 1}</button>`).join("")}</div>
    </div>
    <div id="rh_desc"></div>
    <div class="rh_btns">
      <button id="rh_prev">Prev</button>
      <button id="rh_pause"></button>
      <button id="rh_next">Next</button>
      <a id="rh_museum" href="https://skins.webamp.org/?q=hackers" target="_blank" rel="noopener">Museum .wsz</a>
      <button id="rh_load">Load .wsz</button>
      <input id="rh_file" type="file" accept=".wsz,.zip" hidden>
      <button id="rh_exit">Exit &amp; Restore</button>
      <span class="rh_keys">Left/Right Acts | Space Pause | Esc Exit</span>
    </div>`;
    hud.querySelectorAll(".rh_p").forEach((b, i) => {
      b.title = DEMO_RIDE_ACTS[i]?.title || ("Act " + (i + 1));
      b.onclick = () => demoRideGo(+b.dataset.act);
    });
    if($("#rh_prev")) $("#rh_prev").onclick = () => demoRidePrev();
    if($("#rh_pause")) $("#rh_pause").onclick = () => demoRideTogglePause();
    if($("#rh_next")) $("#rh_next").onclick = () => demoRideNext();
    if($("#rh_exit")) $("#rh_exit").onclick = () => demoRideStop(true);
    if($("#rh_load")) $("#rh_load").onclick = () => {
      demoRidePause("Paused (loading .wsz)");
      $("#rh_file")?.click();
    };
    if($("#rh_file")) $("#rh_file").onchange = async e => {
      const f = e.target.files?.[0];
      e.target.value = "";
      if(!f) return;
      try{
        const buf = await f.arrayBuffer();
        demoRideSetSkin(buf, f.name, DEMO_RIDE_STATE.act <= 2 ? "chrome" : "hackers");
        if(typeof skinApply === "function") await skinApply(buf, f.name);
        if(typeof flash === "function") flash("Loaded ride skin: " + f.name, true);
      }catch(err){
        if(typeof flash === "function") flash("Skin error: " + (err?.message || err), true);
      }
    };
  }
  const badgeEl = $("#rh_badge");
  if(badgeEl) badgeEl.textContent = `ACT ${idx + 1}/${DEMO_RIDE_ACTS.length}`;
  if($("#rh_title")) $("#rh_title").textContent = act.title;
  if($("#rh_desc")) $("#rh_desc").textContent = act.narration;
  const stEl = $("#rh_state");
  if(stEl){
    stEl.textContent = stateTxt;
    stEl.classList?.toggle("paused", !!DEMO_RIDE_STATE.paused);
  }
  const pBtn = $("#rh_pause");
  if(pBtn) pBtn.textContent = DEMO_RIDE_STATE.paused ? "Resume" : "Pause";
  if(typeof hud.querySelectorAll === "function"){
    hud.querySelectorAll(".rh_p").forEach((b, i) => b.classList?.toggle("on", i === idx));
  }

  const dur = DEMO_RIDE_STATE.stepDurMs || DEMO_RIDE_DURATION_MS;
  const rem = DEMO_RIDE_STATE.remainingMs > 0 ? DEMO_RIDE_STATE.remainingMs : dur;
  const elapsedNow = (!DEMO_RIDE_STATE.paused && DEMO_RIDE_STATE.stepStartedAt > 0)
    ? Math.max(0, performance.now() - DEMO_RIDE_STATE.stepStartedAt) : 0;
  demoRideUpdateProgBar(((dur - rem + elapsedNow) / dur) * 100);
  demoRideSyncHudReserve();
  if(typeof requestAnimationFrame === "function") requestAnimationFrame(demoRideSyncHudReserve);
}

function demoRideSchedule(delayMs){
  clearTimeout(DEMO_RIDE_STATE.timer);
  DEMO_RIDE_STATE.timer = 0;
  demoRideProgCancel();
  if(!DEMO_RIDE_STATE.active) return;
  const dur = DEMO_RIDE_STATE.stepDurMs || DEMO_RIDE_DURATION_MS;
  const wait = Number.isFinite(delayMs) ? Math.max(200, delayMs) : dur;
  DEMO_RIDE_STATE.remainingMs = wait;
  if(DEMO_RIDE_STATE.paused){
    DEMO_RIDE_STATE.stepStartedAt = 0;
    demoRideUpdateProgBar(((dur - wait) / dur) * 100);
    return;
  }
  DEMO_RIDE_STATE.stepStartedAt = performance.now();
  demoRideUpdateProgBar(((dur - wait) / dur) * 100);
  if(typeof requestAnimationFrame === "function"){
    DEMO_RIDE_STATE.progRaf = requestAnimationFrame(demoRideProgTick);
  }
  DEMO_RIDE_STATE.timer = setTimeout(() => {
    if(!DEMO_RIDE_STATE.active || DEMO_RIDE_STATE.paused) return;
    const nxt = (DEMO_RIDE_STATE.act + 1) % DEMO_RIDE_ACTS.length;
    demoRideGo(nxt);
  }, wait);
}

async function demoRideGo(idx){
  if(!DEMO_RIDE_STATE.active) DEMO_RIDE_STATE.active = true;
  if(!DEMO_RIDE_STATE.snap){
    DEMO_RIDE_STATE.snap = demoRideTakeSnapshot();
    demoRidePersistSnap(DEMO_RIDE_STATE.snap);
  }
  DEMO_RIDE_STATE.postStopLs = null;
  demoRideAttachListeners();
  const n = DEMO_RIDE_ACTS.length;
  const target = ((idx | 0) % n + n) % n;
  const tok = ++DEMO_RIDE_STATE.runTok;
  const isStale = () => tok !== DEMO_RIDE_STATE.runTok || !DEMO_RIDE_STATE.active;
  clearTimeout(DEMO_RIDE_STATE.timer);
  DEMO_RIDE_STATE.timer = 0;
  demoRideProgCancel();
  DEMO_RIDE_STATE.act = target;
  DEMO_RIDE_STATE.stepDurMs = DEMO_RIDE_DURATION_MS;
  DEMO_RIDE_STATE.remainingMs = DEMO_RIDE_DURATION_MS;
  DEMO_RIDE_STATE.stepStartedAt = 0;
  demoRideRenderHud();
  DEMO_RIDE_STATE.entering = true;
  try{
    await DEMO_RIDE_ACTS[target].enter(isStale);
  }catch{}
  finally{
    if(tok === DEMO_RIDE_STATE.runTok) DEMO_RIDE_STATE.entering = false;
  }
  if(isStale()) return;
  demoRideRenderHud();
  demoRideSchedule(DEMO_RIDE_DURATION_MS);
}

function demoRideNext(){
  return demoRideGo(DEMO_RIDE_STATE.act + 1);
}

function demoRidePrev(){
  return demoRideGo(DEMO_RIDE_STATE.act - 1);
}

function demoRidePause(reason = ""){
  if(!DEMO_RIDE_STATE.active || DEMO_RIDE_STATE.paused) return false;
  clearTimeout(DEMO_RIDE_STATE.timer);
  DEMO_RIDE_STATE.timer = 0;
  demoRideProgCancel();
  const dur = DEMO_RIDE_STATE.stepDurMs || DEMO_RIDE_DURATION_MS;
  if(DEMO_RIDE_STATE.stepStartedAt > 0){
    const elapsed = Math.max(0, performance.now() - DEMO_RIDE_STATE.stepStartedAt);
    DEMO_RIDE_STATE.remainingMs = Math.max(250, (DEMO_RIDE_STATE.remainingMs || dur) - elapsed);
  } else {
    DEMO_RIDE_STATE.remainingMs = DEMO_RIDE_STATE.remainingMs || dur;
  }
  DEMO_RIDE_STATE.stepStartedAt = 0;
  DEMO_RIDE_STATE.paused = true;
  DEMO_RIDE_STATE.pausedReason = String(reason || "");
  demoRideRenderHud();
  return true;
}

function demoRideResume(){
  if(!DEMO_RIDE_STATE.active || !DEMO_RIDE_STATE.paused) return false;
  DEMO_RIDE_STATE.paused = false;
  DEMO_RIDE_STATE.pausedReason = "";
  if(!DEMO_RIDE_STATE.entering){
    demoRideSchedule(DEMO_RIDE_STATE.remainingMs || DEMO_RIDE_DURATION_MS);
    demoRideRenderHud();
  } else {
    DEMO_RIDE_STATE.stepStartedAt = 0;
    demoRideRenderHud();
  }
  return true;
}

function demoRideTogglePause(){
  if(!DEMO_RIDE_STATE.active) return false;
  if(DEMO_RIDE_STATE.paused){
    demoRideResume();
    return false;
  }
  demoRidePause("");
  return true;
}

function demoRideStart(opts = {}){
  if(!DEMO_RIDE_STATE.snap){
    DEMO_RIDE_STATE.snap = demoRideTakeSnapshot();
    demoRidePersistSnap(DEMO_RIDE_STATE.snap);
  }
  DEMO_RIDE_STATE.postStopLs = null;
  DEMO_RIDE_STATE.active = true;
  DEMO_RIDE_STATE.paused = opts.autoplay === false;
  DEMO_RIDE_STATE.pausedReason = DEMO_RIDE_STATE.paused ? "Paused" : "";
  clearTimeout(DEMO_RIDE_STATE.timer);
  DEMO_RIDE_STATE.timer = 0;
  demoRideProgCancel();
  demoRideAttachListeners();
  return demoRideGo(opts.act || 0);
}

function demoRideStop(restore = true){
  clearTimeout(DEMO_RIDE_STATE.timer);
  DEMO_RIDE_STATE.timer = 0;
  demoRideProgCancel();
  DEMO_RIDE_STATE.runTok++;
  DEMO_RIDE_STATE.stopTok = DEMO_RIDE_STATE.runTok;
  DEMO_RIDE_STATE.active = false;
  DEMO_RIDE_STATE.paused = false;
  DEMO_RIDE_STATE.pausedReason = "";
  DEMO_RIDE_STATE.entering = false;
  DEMO_RIDE_STATE.stepStartedAt = 0;
  DEMO_RIDE_STATE.remainingMs = 0;
  DEMO_RIDE_STATE.skins.chrome = null;
  DEMO_RIDE_STATE.skins.hackers = null;
  demoRideDetachListeners();
  const snap = DEMO_RIDE_STATE.snap;
  DEMO_RIDE_STATE.snap = null;
  DEMO_RIDE_STATE.postStopLs = (restore && snap?.lsRaw) ? { ra_bg: snap.lsRaw.ra_bg ?? null, ra_mgstage: snap.lsRaw.ra_mgstage ?? null } : null;
  if(restore && snap?.lsRaw) demoRideRestoreRawLs(snap.lsRaw);
  if(typeof document !== "undefined") document.body?.classList?.remove("ride-active");
  demoRideCleanOverlay();
  demoRideRenderHud();
  if(restore && snap) demoRideRestoreSnap(snap);
  demoRideClearPersistedSnap();
}
