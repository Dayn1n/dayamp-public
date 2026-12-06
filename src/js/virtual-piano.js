"use strict";
/* DayAmp 88/61-Key VirtualPiano Studio & Full-Screen Stage Mode:
 * Official VirtualPiano.net key layout (1-m) + full 88-key A0-C8 (21..108) toggle,
 * sheet parser & built-in pieces, binary .mid playback, numeric BPM + timeline scrubber,
 * falling-note Piano Roll canvas with drag-seek, Practice follow mode,
 * canonical IndexedDB MIDI library (midilib:*), motif eggs, and Stage overlay.
 */
const VP_KEYS = "1!2@34$5%6^78*9(0qQwWeErtTyYuiIoOpPasSdDfgGhHjJklLzZxcCvVbBnm";
const VP_BLACK = new Set([1, 3, 6, 8, 10]);
const VP_NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const VP_KEY_MAP = new Map([...VP_KEYS].map((ch, idx) => [ch, 36 + idx]));
const VP_MIN_MIDI = 21;
const VP_MAX_MIDI = 108;
const VP_BPM_MIN = 20;
const VP_BPM_MAX = 300;

function vpKeyToMidi(ch){ return VP_KEY_MAP.has(ch) ? VP_KEY_MAP.get(ch) : -1; }
function vpMidiToKey(m){ return (m >= 36 && m <= 96) ? VP_KEYS[m - 36] : ""; }
function vpMidiLabel(m){ return VP_NOTE_NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1); }

const VP_CHORD_SHAPES = [
  ["Maj7", [0, 4, 7, 11]],
  ["7", [0, 4, 7, 10]],
  ["m7", [0, 3, 7, 10]],
  ["Maj", [0, 4, 7]],
  ["Min", [0, 3, 7]],
  ["Dim", [0, 3, 6]],
  ["Aug", [0, 4, 8]],
  ["Sus4", [0, 5, 7]],
  ["Sus2", [0, 2, 7]]
];

function vpDetectChord(midiNotes){
  const sorted = [...new Set((midiNotes || []).map(Number).filter(Number.isFinite).map(n => Math.round(n)))].sort((a, b) => a - b);
  if(!sorted.length) return "";
  const pcs = [], pcSet = new Set();
  for(const n of sorted){
    const pc = ((n % 12) + 12) % 12;
    if(!pcSet.has(pc)){ pcSet.add(pc); pcs.push(pc); }
  }
  if(pcs.length < 3) return "";
  for(const root of pcs){
    for(const [tag, shape] of VP_CHORD_SHAPES){
      if(shape.length === pcs.length && shape.every(iv => pcSet.has((root + iv) % 12))){
        return VP_NOTE_NAMES[root] + (tag === "7" || tag === "m7" ? tag : " " + tag);
      }
    }
  }
  return "";
}

function vpParseSheet(text){
  const src = String(text || "").slice(0, 20000);
  const events = [];
  let beat = 0;
  for(let i = 0; i < src.length && events.length < 4000; i++){
    const ch = src[i];
    if(ch === "["){
      const end = src.indexOf("]", i + 1);
      const slice = end > i ? src.slice(i + 1, end) : src.slice(i + 1, i + 12);
      const notes = [];
      for(const c of slice){
        const m = vpKeyToMidi(c);
        if(m >= 0 && !notes.includes(m)) notes.push(m);
      }
      if(notes.length){
        events.push({ notes, beat, dur:0.85, label:"[" + slice.slice(0, 8) + "]" });
        beat += 1.0;
      }
      i = end > i ? end : Math.min(src.length, i + 12);
    } else if(ch === "-" || ch === "|"){
      beat += 0.75;
    } else if(/\s/.test(ch)){
      beat += 0.35;
    } else {
      const m = vpKeyToMidi(ch);
      if(m >= 0){
        events.push({ notes:[m], beat, dur:0.75, label:ch });
        beat += 0.65;
      }
    }
  }
  return { events, totalBeats:beat };
}

function vpToTimeline(sheetObj, bpm = 112, title = "VirtualPiano Sheet"){
  const spb = 60 / Math.max(40, bpm || 112);
  const notes = [];
  let dur = 0;
  for(const ev of (sheetObj?.events || [])){
    const t = ev.beat * spb, d = ev.dur * spb;
    if(t + d > dur) dur = t + d;
    for(const m of ev.notes) notes.push({ t, d, m, v:0.82, ch:0 });
  }
  notes.sort((a, b) => a.t - b.t || a.m - b.m);
  return { format:0, ppq:480, tracks:1, title, bpm, dur, notes, truncated:false };
}

const VP_SHEETS = [
  { name:"Fur Elise (Beethoven)", bpm:120, sheet:"e W e W e q E w 0 - r t u i - e u o p - e W e W e q E w 0 - r t u p i u" },
  { name:"Axel F (1984 Synth)", bpm:118, sheet:"u - o u u I u y - u - p u u O p I o u I Y r u - u" },
  { name:"Canon in D (Arpeggio)", bpm:104, sheet:"[upS] d f d [yoa] s d s [tup] a s a [eyo] p a p [wry] o p o [etp] s d f" },
  { name:"Moonlight Sonata", bpm:76, sheet:"[8tu] e t u e t u e t [8ry] w r y w r [6et] 0 e t 0 e [4qe] 8 q e 8 q" },
  { name:"Clair de Lune", bpm:84, sheet:"[tyo] - p O o - i u y u i - [eyu] - t r t - w e r" },
  { name:"Golden Glow (Last Dragon)", bpm:118, sheet:"[wrya] s d - [etuo] p a - [eyip] a s d f - [tupf] d s a [wrya]" },
  { name:"Day's Line Hoedown (G Major)", bpm:134, sheet:"[5w] [oah] [w] [odf] [5w] [oad] [w] [oas] | [8t] [tgs] [t] [tuf] [5w] [odf] [w] [oad] | [5w] [oad] [w] [oas] [6e] [uSp] [e] [oSp] | [29] [Ips] [9] [Isd] [9] [Isf] [9] [Ips] | [5w] [oad] [w] [ogd] [5w] [oad] [w] [oag] | [8t] [tgs] [t] [tuf] [Tuo] [PSo] [T] [PSd] | [29] [oad] [9] [ohd] [29] [Ips] [9] [Isd] | [5w] [oad] [w] [oh] [29] [Ips] [5w] [oah] | [5w] [wh] d [odf] [w] [oh] [w] [odf] | [8t] [ts] f [tgs] [5w] [oa] d [oad] | [5w] [oa] [oS] [od] [6e] [uSp] [e] [oSf] | [29] [Isd] [9] [Isf] [9] [Isg] [9] [Isf] | [5w] [oah] [w] [ogd] [5w] [oaf] [w] [oag] | [8t] [tgs] [t] [tf] [Tuo] [PSd] [T] [PSf] | [29] [oah] [9] [ojd] [29] [Isd] [9] [Ips] | [5w] [oadh] [29] [Ips] [5w] [odhl]" }
];

/* Interval-based secret melody Easter eggs */
const vpEggHist = [];
function vpCheckMotif(midiNote){
  if(!Number.isFinite(midiNote)) return "";
  if(vpEggHist.length && vpEggHist[vpEggHist.length - 1] === midiNote) return "";
  vpEggHist.push(midiNote);
  if(vpEggHist.length > 16) vpEggHist.shift();
  const diffs = tailLen => {
    if(vpEggHist.length < tailLen + 1) return null;
    const sub = vpEggHist.slice(vpEggHist.length - tailLen - 1);
    return sub.slice(1).map((v, i) => v - sub[i]);
  };
  const d4 = diffs(4);
  if(d4 && d4[0] === 2 && d4[1] === -4 && d4[2] === -12 && d4[3] === 7){
    eggFound("PIANO:encounters");
    flash("CLOSE ENCOUNTERS · DEVILS TOWER 1977", true);
    setTimeout(() => { [62, 66, 69, 74].forEach(n => midiVoice(n, 0.7, 0.9, 3, false)); }, 120);
    return "encounters";
  }
  if(d4 && d4[0] === 2 && d4[1] === 2 && d4[2] === 3 && d4[3] === 2){
    if(typeof glowSet === "function"){ glowSet(true); if(typeof glowBurst === "function") glowBurst(1.0); }
    eggFound("STEP:glow");
    flash("THE GLOW IGNITED FROM THE KEYS!", true);
    return "glow";
  }
  return "";
}

/* ================= Interactive Piano Studio + Full-Screen Stage ================= */
const VP_VIEW_MODES = ["disklavier", "hammers", "roll"];
const VP_VIEW_LABELS = { disklavier:"Disklavier", hammers:"Hammers", roll:"Piano Roll" };
const VP_FAV_KEY = "ra_vpfavs";
const VP_FAV_ID_RE = /^(pd|orig):(?!__proto__$|constructor$|prototype$)[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/;

function vpSanitizeViewMode(v){
  return (typeof v === "string" && VP_VIEW_MODES.includes(v)) ? v : "disklavier";
}

function vpSanitizeFavList(raw){
  if(!Array.isArray(raw)) return [];
  const out = [], seen = new Set();
  for(const x of raw){
    if(typeof x !== "string") continue;
    const s = x.trim().slice(0, 48);
    if(!VP_FAV_ID_RE.test(s) || seen.has(s)) continue;
    seen.add(s);
    out.push(s);
    if(out.length >= 128) break;
  }
  return out;
}

const vpSt = {
  open:false, stage:false, timeline:null, lastSmf:null, transpose:0, patch:0, tempo:1.0,
  origBpm:120, bpm:120, sustain:false, spaceHeld:false, practice:false, pracIdx:0, pracNeed:new Set(),
  showLabels:true, cozy:false, cozyUser:false, full88:false, colOf:null,
  active:new Map(), heldCodes:new Map(), activePointers:new Map(), deckPtrCleanup:null,
  autoTok:new Map(), autoSus:new Set(), hammers:new Map(),
  autoPedal:false, pedalAmt:0, litEls:[], midiFilename:"", metaNote:"",
  viewMode:(typeof LS === "object" && LS && LS.get("ra_vpview") !== null) ? vpSanitizeViewMode(LS.get("ra_vpview")) : "disklavier",
  recitalOn:false, recitalShuffle:false, recitalQueue:[], recitalIdx:-1, recitalUid:"",
  recitalTimer:0, recitalGen:0, playSeq:0,
  songsOpen:false, songsTab:"playalong", optsOpen:false,
  songsDrawerOpen:false, mobMoreOpen:false, stageExpanded:false,
  stageSongsOpen:false, stageSongsTab:"playalong", stageOptsOpen:false,
  pdOpen:false, engOpen:false, pdLane:"all", pdSearch:"", pdNoticeOpen:false, pdTok:0,
  libSearch:"", libFavOnly:false,
  favs:new Set((typeof LS === "object" && LS && LS.get(VP_FAV_KEY) !== null) ? vpSanitizeFavList(LS.get(VP_FAV_KEY)) : []),
  keyEls:new Map(), oledLastMs:0, oledTimer:0, _pendingOledMidi:0, _lastDcTopic:"", _lastDcMs:0,
  midiAccess:null, midiInputsBound:[],
  raf:0, studioRaf:0, stageLayer:null, stageCleanup:null, wasWall:false,
  scrubbing:false, rollScrubCleanup:null, libOpen:false, libTok:0, libRenamingId:"", libCount:0
};

let vpPdLoadProm = null;
async function vpLoadPdPack(){
  if(typeof globalThis !== "undefined" && globalThis.DAYAMP_PD_MIDI_PACK && Array.isArray(globalThis.DAYAMP_PD_MIDI_PACK.items)){
    return globalThis.DAYAMP_PD_MIDI_PACK;
  }
  if(typeof window !== "undefined" && window.DAYAMP_PD_MIDI_PACK && Array.isArray(window.DAYAMP_PD_MIDI_PACK.items)){
    return window.DAYAMP_PD_MIDI_PACK;
  }
  if(typeof loadScript === "function"){
    try{
      vpPdLoadProm ||= loadScript("vendor/pd-piano-pack.js");
      await vpPdLoadProm;
      const pk = (typeof globalThis !== "undefined" && globalThis.DAYAMP_PD_MIDI_PACK)
        || (typeof window !== "undefined" && window.DAYAMP_PD_MIDI_PACK)
        || null;
      if(pk && Array.isArray(pk.items)) return pk;
    }catch{
      vpPdLoadProm = null;
    }
  }
  return null;
}

function vpIsFav(uid){
  return vpSt.favs.has(uid);
}

async function vpToggleFav(uid, catalogItem){
  if(typeof uid !== "string" || !uid) return false;
  if(uid.startsWith("lib:") && typeof midiLibToggleFav === "function"){
    const updated = await midiLibToggleFav(uid.slice(4)).catch(() => null);
    return !!(updated && updated.fav);
  }
  if(!VP_FAV_ID_RE.test(uid)) return false;
  if(vpSt.favs.has(uid)) vpSt.favs.delete(uid);
  else if(vpSt.favs.size < 128) vpSt.favs.add(uid);
  if(typeof LS === "object" && LS) LS.set(VP_FAV_KEY, [...vpSt.favs]);
  if(catalogItem) catalogItem.fav = vpSt.favs.has(uid);
  return vpSt.favs.has(uid);
}

function vpBuildCatalog(libItems = [], pdPack = null){
  const pack = pdPack
    || (typeof globalThis !== "undefined" && globalThis.DAYAMP_PD_MIDI_PACK)
    || (typeof window !== "undefined" && window.DAYAMP_PD_MIDI_PACK)
    || null;
  const out = [];
  if(Array.isArray(pack?.items)){
    for(const it of pack.items){
      const uid = "pd:" + it.id;
      out.push({
        uid, kind:"pd", sourceKind:it.kind || "", id:it.id, lane:it.lane || "classical",
        title:it.title || it.id, composer:it.composer || "Unknown",
        year:it.year || null, license:it.license || "Public Domain",
        badge:it.license === "CC0-1.0" ? "CC0" : "PD",
        performanceNote:it.performanceNote || "",
        provider:it.provider || "", contributor:it.contributor || "",
        sourceUrl:it.sourceUrl || "",
        hasPedal:!!it.hasPedal, bpm:it.bpm || 120, durSec:it.durSec || 0,
        noteCount:it.noteCount || 0, minNote:it.minNote || 21, maxNote:it.maxNote || 108,
        recommendedPatch:Number.isInteger(it.recommendedPatch) ? it.recommendedPatch : 0,
        b64:it.b64 || "", fav:vpSt.favs.has(uid)
      });
    }
  }
  if(typeof MIDI_ORIGINALS !== "undefined" && Array.isArray(MIDI_ORIGINALS)){
    for(const o of MIDI_ORIGINALS){
      const uid = "orig:" + o.id;
      out.push({
        uid, kind:"orig", id:o.id, lane:"originals",
        title:o.title, composer:o.composer || "DayAmp Studio",
        year:2026, license:"DayAmp Original", badge:"ORIGINAL",
        performanceNote:"Original DayAmp arrangement",
        hasPedal:true, bpm:o.bpm || 120, durSec:16,
        noteCount:64, minNote:24, maxNote:84,
        recommendedPatch:Number.isInteger(o.recommendedPatch) ? o.recommendedPatch : 0,
        fav:vpSt.favs.has(uid)
      });
    }
  }
  for(const it of (Array.isArray(libItems) ? libItems : [])){
    const uid = "lib:" + it.id;
    out.push({
      uid, kind:"lib", id:it.id, lane:"user",
      title:it.name || it.title || "Local MIDI",
      composer:(it.title && it.title !== it.name) ? it.title : "Local Library",
      year:null, license:"Local", badge:"LOCAL",
      performanceNote:"", hasPedal:false,
      bpm:it.bpm || 120, durSec:it.dur || 0, noteCount:it.notes || 0,
      recommendedPatch:null, fav:!!it.fav
    });
  }
  return out;
}

function vpFilterCatalog(catalog, opts = {}){
  const lane = String(opts.lane || "all");
  const q = String(opts.search || "").trim().toLowerCase();
  const favOnly = !!opts.favOnly;
  const includeUser = opts.includeUser !== false;
  return (catalog || []).filter(item => {
    if(!includeUser && item.kind === "lib") return false;
    if(lane === "favs"){
      if(!item.fav) return false;
    } else if(lane !== "all" && item.lane !== lane){
      return false;
    }
    if(favOnly && !item.fav) return false;
    if(q){
      const hay = `${item.id} ${item.title} ${item.composer} ${item.lane} ${item.license}`.toLowerCase();
      if(!hay.includes(q)) return false;
    }
    return true;
  });
}

function vpShuffleArray(arr){
  const copy = arr.slice();
  for(let i = copy.length - 1; i > 0; i--){
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function vpClearRecitalTimer(){
  if(vpSt.recitalTimer){
    clearTimeout(vpSt.recitalTimer);
    vpSt.recitalTimer = 0;
  }
  vpSt.recitalGen++;
}

function vpFmtTime(sec){
  const n = Number(sec);
  const s = Math.max(0, Math.floor(Number.isFinite(n) ? n : 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return String(m).padStart(2, "0") + ":" + String(r).padStart(2, "0");
}

function vpClampBpm(v, fallback = 120){
  const fb = Number(fallback);
  const safeFb = Math.max(VP_BPM_MIN, Math.min(VP_BPM_MAX, Math.round(Number.isFinite(fb) ? fb : 120)));
  const n = Number(v);
  if(!Number.isFinite(n)) return safeFb;
  return Math.max(VP_BPM_MIN, Math.min(VP_BPM_MAX, Math.round(n)));
}

function vpRenderBpmHtml(numId, rstId, val, includeUnit = true, extraCls = ""){
  const v = vpClampBpm(val, 120);
  const gCls = extraCls ? `vp_bpm_grp ${extraCls}` : "vp_bpm_grp";
  const iCls = extraCls ? ` ${extraCls}` : "";
  return `<span class="${gCls}" title="Playback tempo (BPM)"><button id="${numId}_dn" type="button" class="vp_step_btn${iCls}" aria-label="Decrease BPM">-</button><input id="${numId}" class="vp_bpm_in${iCls}" type="number" min="20" max="300" step="1" value="${v}" aria-label="BPM"><button id="${numId}_up" type="button" class="vp_step_btn${iCls}" aria-label="Increase BPM">+</button>${includeUnit ? '<span class="vp_bpm_unit">BPM</span>' : ''}<button id="${rstId}" type="button" class="vp_bpm_rst" title="Reset to original BPM">Rst</button></span>`;
}

function vpSyncBpmUi(skipInputEl){
  const bpm = vpClampBpm(vpSt.bpm, vpSt.origBpm);
  const orig = vpClampBpm(vpSt.origBpm, 120);
  const bpmStr = String(bpm);
  const origStr = String(orig);
  for(const sel of ["#vp_bpm", "#vp_st_bpm"]){
    const el = $(sel);
    if(el && el !== skipInputEl && el.value !== bpmStr) el.value = bpmStr;
  }
  for(const sel of ["#vp_bpm_reset", "#vp_st_bpm_reset"]){
    const rb = $(sel);
    if(rb){
      rb.disabled = bpm === orig;
      rb.title = `Reset to original ${origStr} BPM`;
    }
  }
}

function vpSetBpm(nextBpm, opts = {}){
  const orig = vpClampBpm(vpSt.origBpm, 120);
  const clamped = vpClampBpm(nextBpm, orig);
  vpSt.origBpm = orig;
  vpSt.bpm = clamped;
  const rate = clamped / orig;
  vpSt.tempo = typeof midiSetTempo === "function" ? midiSetTempo(rate) : Math.max(0.05, Math.min(15.0, rate));
  vpSyncBpmUi(opts.skipInputEl || null);
  return clamped;
}

function vpResetBpm(){
  return vpSetBpm(vpClampBpm(vpSt.origBpm, 120));
}

function vpBindBpmInputs(numEl, resetEl, dnEl, upEl){
  if(numEl){
    numEl.value = String(vpClampBpm(vpSt.bpm, vpSt.origBpm));
    numEl.oninput = () => {
      const raw = String(numEl.value || "").trim();
      if(!raw) return;
      const n = Number(raw);
      if(Number.isFinite(n) && n >= VP_BPM_MIN && n <= VP_BPM_MAX){
        vpSetBpm(n, { skipInputEl: numEl });
      }
    };
    const commit = () => {
      const raw = String(numEl.value || "").trim();
      vpSetBpm(raw === "" ? vpSt.origBpm : raw);
    };
    numEl.onchange = commit;
    numEl.onblur = commit;
    numEl.onkeydown = e => {
      if(e.key === "Enter"){ e.preventDefault(); commit(); numEl.blur?.(); }
      else if(e.key === "Escape"){ e.stopPropagation(); vpSyncBpmUi(); numEl.blur?.(); }
    };
  }
  if(dnEl) dnEl.onclick = () => { vpSetBpm(vpClampBpm(vpSt.bpm, vpSt.origBpm) - 5); dnEl.blur?.(); };
  if(upEl) upEl.onclick = () => { vpSetBpm(vpClampBpm(vpSt.bpm, vpSt.origBpm) + 5); upEl.blur?.(); };
  if(resetEl) resetEl.onclick = () => { vpResetBpm(); resetEl.blur?.(); };
  vpSyncBpmUi();
}

function vpDeckMode(){
  return vpSt.full88 ? "88" : !!vpSt.cozy;
}

function vpBoundsForColOf(colOf){
  if(colOf && typeof colOf.keys === "function"){
    let lo = Infinity, hi = -Infinity;
    for(const m of colOf.keys()){
      if(m < lo) lo = m;
      if(m > hi) hi = m;
    }
    if(Number.isFinite(lo) && Number.isFinite(hi)) return [lo, hi];
  }
  return vpSt.full88 ? [VP_MIN_MIDI, VP_MAX_MIDI] : vpSt.cozy ? [48, 84] : [36, 96];
}

function vpFoldToRange(raw, lo, hi){
  let m = raw | 0;
  while(m < lo) m += 12;
  while(m > hi) m -= 12;
  return Math.max(lo, Math.min(hi, m));
}

function vpSyncRangeUi(){
  const rTxt = vpSt.cozy ? "3-Oct Cozy" : "61-Key Full";
  for(const sel of ["#vp_range", "#vp_st_range"]){
    const btn = $(sel);
    if(btn){
      btn.textContent = rTxt;
      btn.classList?.toggle?.("on", !vpSt.full88 && !!vpSt.cozy);
    }
  }
  for(const sel of ["#vp_88", "#vp_st_88"]){
    const btn = $(sel);
    if(btn){
      btn.classList?.toggle?.("on", !!vpSt.full88);
      btn.setAttribute?.("aria-pressed", vpSt.full88 ? "true" : "false");
    }
  }
}

function vpRebuildActiveDeck(){
  const mode = vpDeckMode();
  if(vpSt.stage && $("#vp_st_keys")){
    vpSt.colOf = vpBuildDeck($("#vp_st_keys"), m => vpNoteDown(m, true), m => vpNoteUp(m, true), mode);
  } else if($("#vp_keys")){
    vpSt.colOf = vpBuildDeck($("#vp_keys"), m => vpNoteDown(m, true), m => vpNoteUp(m, true), mode);
  }
  vpSyncRangeUi();
  vpPracticeSync();
}

function vpSyncSustainedKeys(onlyMidi){
  if(typeof document === "undefined") return;
  const sus = typeof midiPl !== "undefined" && midiPl.sustained ? midiPl.sustained : null;
  const autoSus = vpSt.autoPedal ? vpSt.autoSus : null;
  const applyEl = (el, m) => {
    const isSus = !!((sus && sus.has(m)) || (autoSus && autoSus.has(m)));
    el.classList?.toggle?.("sus", isSus && !vpSt.active.has(m));
  };
  if(Number.isFinite(onlyMidi)){
    const cached = vpSt.keyEls?.get?.(onlyMidi);
    if(cached && cached.isConnected !== false){
      applyEl(cached, onlyMidi);
      return;
    }
    document.querySelectorAll(`#vp_keys .vp_k[data-m="${onlyMidi}"], #vp_st_keys .vp_k[data-m="${onlyMidi}"]`).forEach(el => applyEl(el, Number(el.dataset.m)));
    return;
  }
  if(vpSt.keyEls?.size){
    let usedCache = false;
    for(const [m, el] of vpSt.keyEls){
      if(el && el.isConnected !== false){ applyEl(el, m); usedCache = true; }
    }
    if(usedCache) return;
  }
  document.querySelectorAll("#vp_keys .vp_k[data-m], #vp_st_keys .vp_k[data-m]").forEach(el => {
    applyEl(el, Number(el.dataset.m));
  });
}

function vpTriggerHammer(midiNote, vel = 0.8){
  const m = midiNote | 0;
  if(m < VP_MIN_MIDI || m > VP_MAX_MIDI) return;
  const now = (typeof performance !== "undefined" && typeof performance.now === "function") ? performance.now() : Date.now();
  const v = Math.max(0.18, Math.min(1, Number.isFinite(Number(vel)) ? Number(vel) : 0.8));
  vpSt.hammers.set(m, { vel:v, strikeAt:now, stringAmp:v, phase:(m * 1.37) % 6.283 });
}

function vpSyncAutoPedal(on){
  const next = !!on;
  vpSt.autoPedal = next;
  if(!next) vpSt.autoSus.clear();
  vpSyncSustainedKeys();
  vpUpdateOled(0);
}

function vpSetActiveKey(midiNote, on, cls = "on"){
  if(midiNote < VP_MIN_MIDI || midiNote > VP_MAX_MIDI) return;
  if(on) vpSt.active.set(midiNote, performance.now() + 260);
  else vpSt.active.delete(midiNote);
  const cached = vpSt.keyEls?.get?.(midiNote);
  if(cached && cached.isConnected !== false){
    cached.classList?.toggle?.(cls, on);
  } else if(typeof document !== "undefined"){
    document.querySelectorAll(`.vp_k[data-m="${midiNote}"]`).forEach(el => el.classList.toggle(cls, on));
  }
  vpSyncSustainedKeys(midiNote);
}

function vpDiscordIsOn(){
  return typeof discordVoice === "object" && !!discordVoice?.on;
}
function vpSyncDiscordVoice(topicOverride = "", force = false){
  if(typeof discordVoiceUpdate !== "function") return;
  if(!vpSt.open && !vpSt.stage) return;
  const now = (typeof performance !== "undefined" && typeof performance.now === "function") ? performance.now() : Date.now();
  const topic = String(topicOverride || vpSt.timeline?.title || "Free Play").trim().slice(0, 140);
  if(!force && topic === vpSt._lastDcTopic && now - (vpSt._lastDcMs || 0) < 800) return;
  vpSt._lastDcTopic = topic;
  vpSt._lastDcMs = now;
  discordVoiceUpdate({
    game: "piano",
    gameTitle: "Piano Studio",
    topic,
    cast: [],
    spotlight: { up: "Host", role: "ON KEYS" }
  });
}
function vpToggleDiscordVoice(){
  if(typeof discordVoiceSetOpen !== "function") return;
  const next = !vpDiscordIsOn();
  vpSyncDiscordVoice("", true);
  discordVoiceSetOpen(next);
}

function vpUpdateOled(lastMidi, throttled = false){
  const now = (typeof performance !== "undefined" && typeof performance.now === "function") ? performance.now() : Date.now();
  const busy = (typeof midiPl === "object" && midiPl && midiPl.playing) || (vpSt.active?.size || 0) > 4;
  if(throttled && busy && now - (vpSt.oledLastMs || 0) < 65){
    vpSt._pendingOledMidi = lastMidi;
    if(!vpSt.oledTimer){
      vpSt.oledTimer = setTimeout(() => {
        vpSt.oledTimer = 0;
        vpUpdateOled(vpSt._pendingOledMidi || 0, false);
      }, 70);
    }
    return;
  }
  vpSt.oledLastMs = now;
  if(vpSt.oledTimer){ clearTimeout(vpSt.oledTimer); vpSt.oledTimer = 0; }
  const els = document.querySelectorAll("#vp_oled, #vp_st_oled");
  if(!els.length) return;
  const heldKeys = [...vpSt.active.keys()];
  const susKeys = typeof midiPl !== "undefined" && midiPl.sustained ? [...midiPl.sustained] : [];
  const autoKeys = vpSt.autoPedal ? [...vpSt.autoSus] : [];
  const sounding = [...new Set([...heldKeys, ...susKeys, ...autoKeys])];
  const chord = vpDetectChord(sounding);
  const ref = lastMidi || heldKeys[heldKeys.length - 1] || susKeys[susKeys.length - 1] || 0;
  const hz = ref ? Math.round(440 * Math.pow(2, (ref - 69) / 12)) : 0;
  const noteTxt = ref ? `${vpMidiLabel(ref)} · ${hz}Hz` : "";
  const pedTag = vpSt.autoPedal ? " [CC64]" : ((vpSt.sustain || vpSt.spaceHeld) && (chord || noteTxt) ? " [PED]" : "");
  const text = chord
    ? `${noteTxt ? noteTxt + " | " : ""}Chord: ${chord}${pedTag}`
    : noteTxt
    ? `${noteTxt}${pedTag}`
    : vpSt.autoPedal
    ? "CC64 Damper Pedal DOWN"
    : (vpSt.sustain || vpSt.spaceHeld)
    ? "Sustain Pedal HELD · Ready"
    : vpSt.recitalOn
    ? "Disklavier Recital Active"
    : "Ready · Play or Disklavier";
  els.forEach(el => { el.textContent = text; });
  if(chord && vpDiscordIsOn()){
    const songTitle = vpSt.timeline?.title || "";
    vpSyncDiscordVoice(songTitle ? `${songTitle} · Chord: ${chord}` : `Chord: ${chord}`);
  }
}

function vpPulseKey(midiNote, ms = 220, vel = 0.82){
  if(midiNote < VP_MIN_MIDI || midiNote > VP_MAX_MIDI) return;
  const prev = vpSt.autoTok.get(midiNote);
  if(prev) clearTimeout(prev);
  vpTriggerHammer(midiNote, vel);
  if(vpSt.autoPedal) vpSt.autoSus.add(midiNote);
  vpSetActiveKey(midiNote, true, "on");
  vpUpdateOled(midiNote, true);
  const tid = setTimeout(() => {
    if(vpSt.autoTok.get(midiNote) === tid) vpSt.autoTok.delete(midiNote);
    vpSetActiveKey(midiNote, false, "on");
    vpUpdateOled(0, true);
  }, Math.max(90, ms | 0));
  vpSt.autoTok.set(midiNote, tid);
}

function vpClearDeckPointers(){
  if(typeof vpSt.deckPtrCleanup === "function"){
    const fn = vpSt.deckPtrCleanup;
    vpSt.deckPtrCleanup = null;
    try{ fn(); }catch{}
  }
  vpSt.activePointers?.clear?.();
}

function vpBuildDeck(host, onDown, onUp, modeOrCozy){
  vpClearDeckPointers();
  host.textContent = "";
  vpSt.keyEls?.clear?.();
  const is88 = modeOrCozy === "88" || modeOrCozy === 88;
  const lo = is88 ? VP_MIN_MIDI : (modeOrCozy ? 48 : 36);
  const hi = is88 ? VP_MAX_MIDI : (modeOrCozy ? 84 : 96);
  host.classList?.toggle?.("vp_88", is88);
  const showQwerty = vpSt.showLabels && !(typeof phone !== "undefined" && phone);
  const whites = [];
  for(let m = lo; m <= hi; m++) if(!VP_BLACK.has(m % 12)) whites.push(m);
  const wPct = 100 / whites.length;
  const colOf = new Map();
  let wi = 0;

  const activePtrs = vpSt.activePointers ||= new Map();
  let winBound = false;
  const unbindWinPtrs = () => {
    if(!winBound || typeof window === "undefined" || typeof window.removeEventListener !== "function") return;
    winBound = false;
    window.removeEventListener("pointermove", onWinMove);
    window.removeEventListener("pointerup", onWinEnd);
    window.removeEventListener("pointercancel", onWinEnd);
  };
  const onWinMove = e => {
    if(!activePtrs.size) return;
    const pid = e?.pointerId ?? 1;
    if(!activePtrs.has(pid)) return;
    if(typeof document === "undefined" || typeof document.elementFromPoint !== "function") return;
    const hit = document.elementFromPoint(e.clientX, e.clientY);
    const keyBtn = hit?.closest?.(".vp_k");
    const insideHost = keyBtn && (typeof host.contains !== "function" || host.contains(keyBtn));
    const nextM = insideHost ? Number(keyBtn.dataset?.m) : -1;
    const prevM = activePtrs.get(pid);
    if(nextM !== prevM){
      if(prevM >= 0 && onUp) onUp(prevM, true);
      if(Number.isFinite(nextM) && nextM >= 0){
        activePtrs.set(pid, nextM);
        onDown(nextM, true, 0.88);
      } else {
        activePtrs.set(pid, -1);
      }
    }
  };
  const onWinEnd = e => {
    const pid = e?.pointerId ?? 1;
    if(e?.type === "pointercancel" && !activePtrs.has(pid)){
      for(const [, pm] of activePtrs) if(pm >= 0 && onUp) onUp(pm, true);
      activePtrs.clear();
    } else if(activePtrs.has(pid)){
      const pm = activePtrs.get(pid);
      activePtrs.delete(pid);
      if(pm >= 0 && onUp) onUp(pm, true);
    }
    if(activePtrs.size === 0) unbindWinPtrs();
  };
  const ensureWinPtrs = () => {
    if(winBound || typeof window === "undefined" || typeof window.addEventListener !== "function") return;
    winBound = true;
    window.addEventListener("pointermove", onWinMove);
    window.addEventListener("pointerup", onWinEnd);
    window.addEventListener("pointercancel", onWinEnd);
  };
  vpSt.deckPtrCleanup = () => {
    for(const [, pm] of activePtrs) if(pm >= 0 && onUp) onUp(pm, true);
    activePtrs.clear();
    unbindWinPtrs();
  };

  const bindKey = (b, m) => {
    b.onpointerdown = e => {
      e?.preventDefault?.();
      b.blur?.();
      const pid = e?.pointerId ?? 1;
      const prevM = activePtrs.get(pid);
      if(prevM !== undefined && prevM >= 0 && prevM !== m && onUp) onUp(prevM, true);
      activePtrs.set(pid, m);
      ensureWinPtrs();
      onDown(m, true, 0.88);
    };
    b.onpointerenter = e => {
      if(!activePtrs.size || typeof document?.elementFromPoint === "function") return;
      if(e?.pointerType === "mouse" && !(e.buttons & 1)) return;
      const pid = e?.pointerId ?? 1;
      const prevM = activePtrs.get(pid);
      if(prevM !== undefined && prevM >= 0 && prevM !== m && onUp) onUp(prevM, true);
      activePtrs.set(pid, m);
      onDown(m, true, 0.88);
    };
    b.onpointerup = onWinEnd;
    b.onpointercancel = onWinEnd;
  };

  whites.forEach(m => {
    const xPct = wi * wPct;
    colOf.set(m, { x0:xPct, w:wPct, black:false });
    const b = document.createElement("button");
    b.type = "button";
    b.className = "vp_k vp_w";
    b.dataset.m = String(m);
    b.setAttribute("aria-label", vpMidiLabel(m));
    b.style.left = xPct + "%";
    b.style.width = wPct + "%";
    const qk = vpMidiToKey(m);
    if(m % 12 === 0 || (is88 && m === VP_MIN_MIDI)){
      const oct = document.createElement("i");
      oct.className = "vp_oct";
      oct.textContent = vpMidiLabel(m);
      b.append(oct);
    }
    const lbl = document.createElement("span");
    lbl.textContent = showQwerty ? qk : "";
    b.append(lbl);
    bindKey(b, m);
    vpSt.keyEls?.set?.(m, b);
    host.append(b);
    wi++;
  });

  wi = 0;
  for(let m = lo; m <= hi; m++){
    if(!VP_BLACK.has(m % 12)){ wi++; continue; }
    const xPct = (wi - 0.34) * wPct, bw = wPct * 0.68;
    colOf.set(m, { x0:xPct, w:bw, black:true });
    const b = document.createElement("button");
    b.type = "button";
    b.className = "vp_k vp_b";
    b.dataset.m = String(m);
    b.setAttribute("aria-label", vpMidiLabel(m));
    b.style.left = xPct + "%";
    b.style.width = bw + "%";
    const lbl = document.createElement("span");
    lbl.textContent = showQwerty ? vpMidiToKey(m) : "";
    b.append(lbl);
    bindKey(b, m);
    vpSt.keyEls?.set?.(m, b);
    host.append(b);
  }
  vpSyncSustainedKeys();
  return colOf;
}

function vpDrawActionStrip(g, colOf, W, y0, actH, nowMs){
  if(actH < 24 || !colOf) return;
  const plateTop = y0 + 2;
  const stringBot = y0 + actH - 4;
  const strikeY = y0 + Math.round(actH * 0.34);
  const restY = y0 + actH - 12;

  /* Mahogany soundboard & bronze cast-iron harp plate */
  const bg = g.createLinearGradient(0, y0, 0, y0 + actH);
  bg.addColorStop(0, "rgba(22,12,8,.94)");
  bg.addColorStop(0.55, "rgba(38,20,12,.92)");
  bg.addColorStop(1, "rgba(12,9,10,.96)");
  g.fillStyle = bg;
  g.fillRect(0, y0, W, actH);

  /* Diagonal cast-iron bronze harp struts */
  g.strokeStyle = "rgba(182,138,62,.30)";
  g.lineWidth = Math.max(2, Math.round(W / 240));
  for(const frac of [0.16, 0.38, 0.62, 0.84]){
    const xA = frac * W;
    const xB = Math.max(8, Math.min(W - 8, xA + (frac - 0.5) * 28));
    g.beginPath(); g.moveTo(xA, plateTop); g.lineTo(xB, stringBot); g.stroke();
  }

  /* Brass tuning-pin rail across top */
  g.fillStyle = "rgba(196,154,74,.28)";
  g.fillRect(0, y0, W, 5);

  const pedAmt = vpSt.pedalAmt || 0;
  const pedActive = pedAmt > 0.12;
  const decayMs = pedActive ? 2200 : 760;

  /* Strings + articulated wool-felt hammers aligned per key column */
  for(const [m, c] of colOf){
    const x = c.x0 / 100 * W;
    const w = Math.max(2, c.w / 100 * W);
    const cx = x + w / 2;
    const h = vpSt.hammers.get(m);
    let hLift = 0, vib = 0;
    if(h){
      const age = Math.max(0, nowMs - h.strikeAt);
      if(age < 65) hLift = (age / 65) * (0.65 + 0.35 * h.vel);
      else if(age < 240) hLift = Math.max(0, (1 - (age - 65) / 175) * (0.65 + 0.35 * h.vel));
      vib = h.stringAmp * Math.exp(-age / decayMs);
      if(age > decayMs * 3.5 && !vpSt.active.has(m)) vpSt.hammers.delete(m);
    }
    if(vpSt.active.has(m)){
      hLift = Math.max(hLift, 0.72);
      vib = Math.max(vib, 0.65);
    }

    const isBass = m < 52;
    const sway = vib > 0.02 ? Math.sin(nowMs * 0.08 + m * 0.7) * vib * (isBass ? 2.4 : 1.4) : 0;
    const topX = cx + (isBass ? 8 : 2);

    /* Vibrating piano string */
    g.strokeStyle = vib > 0.08
      ? (isBass ? `rgba(255,198,110,${0.48 + vib * 0.5})` : `rgba(110,246,255,${0.48 + vib * 0.5})`)
      : (isBass ? "rgba(176,120,68,.38)" : "rgba(182,196,220,.30)");
    g.lineWidth = isBass ? 1.6 : 1;
    g.beginPath();
    g.moveTo(topX, plateTop + 4);
    g.lineTo(cx + sway, strikeY);
    g.lineTo(cx, stringBot);
    g.stroke();

    /* Hammer shank + wool felt head */
    const hy = restY - hLift * (restY - strikeY);
    g.strokeStyle = hLift > 0.08 ? "rgba(245,216,158,.9)" : "rgba(148,112,72,.45)";
    g.lineWidth = Math.max(1, Math.min(2, w * 0.16));
    g.beginPath(); g.moveTo(cx, restY + 6); g.lineTo(cx, hy); g.stroke();

    const headW = Math.max(2.5, Math.min(w * 0.72, 9));
    const headH = Math.max(4, Math.min(9, actH * 0.14));
    g.fillStyle = hLift > 0.45 ? "#ffd166" : (c.black ? "#d7cab8" : "#f7efe2");
    g.fillRect(cx - headW / 2, hy - headH / 2, headW, headH);
    if(hLift > 0.55){
      const rg = g.createRadialGradient(cx, strikeY, 1, cx, strikeY, Math.max(8, headW * 1.8));
      rg.addColorStop(0, "rgba(255,235,160,.85)");
      rg.addColorStop(1, "rgba(255,170,60,0)");
      g.fillStyle = rg;
      g.beginPath(); g.arc(cx, strikeY, Math.max(8, headW * 1.8), 0, Math.PI * 2); g.fill();
    }
  }

  /* Lifting felt damper rail across strings when sustain / CC64 pedal is active */
  const dampY = y0 + Math.round(actH * 0.22) - Math.round(pedAmt * Math.min(8, actH * 0.14));
  g.fillStyle = pedActive ? "rgba(232,145,92,.78)" : "rgba(128,36,44,.58)";
  g.fillRect(0, dampY, W, 3);

  /* Damper Pedal status badge */
  const badgeW = 108, badgeH = 15, bx = Math.round((W - badgeW) / 2), by = y0 + actH - badgeH - 3;
  if(actH >= 48 && W >= 240){
    g.fillStyle = pedActive ? "rgba(176,84,26,.88)" : "rgba(8,12,24,.72)";
    g.fillRect(bx, by, badgeW, badgeH);
    g.strokeStyle = pedActive ? "#ffd166" : "rgba(120,145,195,.36)";
    g.lineWidth = 1;
    if(typeof g.strokeRect === "function") g.strokeRect(bx, by, badgeW, badgeH);
    g.fillStyle = pedActive ? "#fff4dc" : "#96adc8";
    g.font = "bold 9px Consolas,monospace";
    g.textAlign = "center";
    if(typeof g.fillText === "function") g.fillText(pedActive ? "DAMPER PEDAL: DOWN" : "DAMPER PEDAL: UP", W / 2, by + 11);
    g.textAlign = "left";
  }
}

function vpDrawRoll(cv, colOf){
  if(!cv) return;
  const rect = cv.getBoundingClientRect();
  const W = Math.max(300, Math.round(cv.clientWidth || rect.width || 720));
  const H = Math.max(90, Math.round(cv.clientHeight || rect.height || 180));
  if(cv.width !== W || cv.height !== H){ cv.width = W; cv.height = H; }
  const g = cv.getContext("2d");
  g.clearRect(0, 0, W, H);
  if(!vpSt.stage){
    g.fillStyle = "rgba(4,7,14,.92)";
    g.fillRect(0, 0, W, H);
  } else {
    const gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, "rgba(0,0,0,.18)");
    gr.addColorStop(1, "rgba(0,0,0,.62)");
    g.fillStyle = gr;
    g.fillRect(0, 0, W, H);
  }

  const nowMs = (typeof performance !== "undefined" && typeof performance.now === "function") ? performance.now() : Date.now();
  const targetPed = (vpSt.sustain || vpSt.spaceHeld || vpSt.autoPedal || (typeof midiPl === "object" && (midiPl.sustain || midiPl.pedalAuto))) ? 1 : 0;
  vpSt.pedalAmt += (targetPed - vpSt.pedalAmt) * 0.28;

  const mode = vpSanitizeViewMode(vpSt.viewMode);
  if(mode === "hammers"){
    vpDrawActionStrip(g, colOf, W, 0, H, nowMs);
    return;
  }

  const hasStrip = mode === "disklavier" && H >= 110;
  const rollH = hasStrip ? Math.round(H * 0.64) : H;

  /* Aligned key-lane guides directly tracking white/black key columns below */
  for(const [, c] of colOf){
    if(c.black) continue;
    const x = c.x0 / 100 * W, w = c.w / 100 * W;
    g.fillStyle = "rgba(255,255,255,.022)";
    g.fillRect(x, 0, w - 1, rollH);
    g.fillStyle = "rgba(255,255,255,.04)";
    g.fillRect(x, 0, 1, rollH);
  }
  for(const [, c] of colOf){
    if(!c.black) continue;
    const x = c.x0 / 100 * W, w = c.w / 100 * W;
    g.fillStyle = "rgba(0,0,0,.32)";
    g.fillRect(x, 0, w, rollH);
  }

  /* Subtle C-octave lane markers across full 88-key range */
  g.strokeStyle = "rgba(90,150,255,.18)";
  g.lineWidth = 1;
  for(let m = 24; m <= 108; m += 12){
    const c = colOf.get(m);
    if(!c) continue;
    const x = Math.round(c.x0 / 100 * W);
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x, rollH); g.stroke();
  }

  /* Hit line near bottom of roll section (glows copper-gold when damper pedal is down) */
  const hitY = rollH - (hasStrip ? 4 : 8);
  g.strokeStyle = vpSt.pedalAmt > 0.15 ? "rgba(255,196,102,.85)" : "rgba(94,242,255,.65)";
  g.lineWidth = vpSt.pedalAmt > 0.15 ? 2 : 1;
  g.beginPath(); g.moveTo(0, hitY); g.lineTo(W, hitY); g.stroke();
  g.lineWidth = 1;

  const tl = vpSt.timeline;
  if(tl && tl.notes && tl.notes.length){
    const [rawLo, rawHi] = vpBoundsForColOf(colOf);
    const isPhone = typeof phone !== "undefined" && phone;
    const pracLo = isPhone ? rawLo : Math.max(rawLo, 36);
    const pracHi = isPhone ? rawHi : Math.min(rawHi, 96);
    const foldMidi = raw => {
      const m = raw | 0;
      if(vpSt.practice) return (colOf && colOf.has(m) && m >= pracLo && m <= pracHi) ? m : vpFoldToRange(m, pracLo, pracHi);
      return (colOf && colOf.has(m)) ? m : vpFoldToRange(m, rawLo, rawHi);
    };
    const nowSec = vpSt.practice && tl.notes[vpSt.pracIdx] ? tl.notes[vpSt.pracIdx].t : midiPosSec();
    const lookAhead = hasStrip ? 2.6 : 3.2;
    const pxPerSec = Math.max(12, (hitY - 6) / lookAhead);
    if(!Number.isFinite(tl.maxDur)){
      let md = 0;
      for(let k = 0; k < tl.notes.length; k++) if(tl.notes[k].d > md) md = tl.notes[k].d;
      tl.maxDur = md;
    }
    const startIdx = vpLowerBound(tl.notes, nowSec - Math.max(0.25, tl.maxDur) - 0.1);
    let hitGlows = 0;

    for(let idx = startIdx; idx < tl.notes.length; idx++){
      const n = tl.notes[idx];
      if(n.t + n.d < nowSec - 0.1) continue;
      if(n.t > nowSec + lookAhead) break;
      const folded = foldMidi(n.m);
      const c = colOf.get(folded);
      if(!c) continue;
      const yBot = hitY - (n.t - nowSec) * pxPerSec;
      const h = Math.max(5, n.d * pxPerSec);
      const yTop = Math.max(0, yBot - h);
      const drawH = Math.max(2, yBot - yTop);
      const x = c.x0 / 100 * W + 1;
      const w = Math.max(3, c.w / 100 * W - 2);
      const isTarget = vpSt.practice && vpSt.pracNeed.has(folded);
      const col = isTarget ? "#ffd166" : n.ch === 9 ? "#ff9233" : c.black ? "#ff5ad1" : "#38f5ff";
      g.fillStyle = col;
      if(typeof g.roundRect === "function"){
        g.beginPath();
        g.roundRect(x, yTop, w, drawH, Math.min(4, w / 2, drawH / 2));
        g.fill();
      } else {
        g.fillRect(x, yTop, w, drawH);
      }
      g.fillStyle = "rgba(255,255,255,.35)";
      g.fillRect(x, yTop, w, Math.min(3, drawH));
      if(vpSt.showLabels && !isPhone && w >= 12 && drawH >= 13 && typeof g.fillText === "function"){
        const qh = vpMidiToKey(folded);
        if(qh){
          g.fillStyle = isTarget ? "#111" : "#07101d";
          g.font = "bold 9px Consolas,monospace";
          g.textAlign = "center";
          g.fillText(qh, x + w / 2, Math.max(yTop + 9, yBot - 3));
          g.textAlign = "left";
        }
      }
      if(!vpSt.practice && n.t <= nowSec && n.t + n.d >= nowSec){
        const cx = x + w / 2;
        if(hitGlows < 16 && typeof g.createRadialGradient === "function"){
          const rg = g.createRadialGradient(cx, hitY, 1, cx, hitY, Math.max(10, w * 1.1));
          rg.addColorStop(0, "rgba(255,255,255,.72)");
          rg.addColorStop(.5, c.black ? "rgba(255,90,209,.35)" : "rgba(56,245,255,.35)");
          rg.addColorStop(1, "rgba(0,0,0,0)");
          g.fillStyle = rg;
        } else {
          g.fillStyle = c.black ? "rgba(255,90,209,.32)" : "rgba(56,245,255,.32)";
        }
        g.beginPath(); g.arc(cx, hitY, Math.max(8, w * 0.95), 0, Math.PI * 2); g.fill();
        hitGlows++;
      }
    }
  }

  if(hasStrip){
    vpDrawActionStrip(g, colOf, W, rollH, H - rollH, nowMs);
  }
  if(vpSt.stage && W >= 640 && typeof mgb === "object" && mgb.buddies && !mgb.on && mgb.lib && typeof mgb.lib.stepChars === "function" && typeof mugenDrawStandaloneChar === "function"){
    const fH = Math.min(108, Math.max(58, Math.round(rollH * 0.56)));
    mgb.lib.stepChars(nowMs, {
      bass:typeof bass === "number" ? bass : 0,
      playing:!!(typeof midiPl === "object" && midiPl.playing),
      bpm:vpSt.bpm || 120
    });
    mugenDrawStandaloneChar(0, g, 52, hitY, fH, { flip:false, now:nowMs, dpr:1 });
    mugenDrawStandaloneChar(1, g, W - 52, hitY, fH, { flip:true, now:nowMs, dpr:1 });
  }
}

function vpLowerBound(notes, targetT){
  if(!Array.isArray(notes) || !notes.length) return 0;
  let lo = 0, hi = notes.length;
  while(lo < hi){
    const mid = (lo + hi) >>> 1;
    if((notes[mid]?.t ?? 0) < targetT) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function vpPracticeSync(){
  document.querySelectorAll(".vp_k.target").forEach(el => el.classList.remove("target"));
  vpSt.pracNeed.clear();
  const tl = vpSt.timeline;
  if(!vpSt.practice || !tl || !tl.notes.length) return;
  if(vpSt.pracIdx >= tl.notes.length) vpSt.pracIdx = 0;
  const [rawLo, rawHi] = vpBoundsForColOf(vpSt.colOf);
  const isPhone = typeof phone !== "undefined" && phone;
  const loBound = isPhone ? rawLo : Math.max(rawLo, 36);
  const hiBound = isPhone ? rawHi : Math.min(rawHi, 96);
  const t0 = tl.notes[vpSt.pracIdx].t;
  for(let i = vpSt.pracIdx; i < tl.notes.length && tl.notes[i].t - t0 <= 0.06; i++){
    if(tl.notes[i].ch === 9) continue;
    const raw = tl.notes[i].m;
    const m = (vpSt.colOf && vpSt.colOf.has(raw) && raw >= loBound && raw <= hiBound) ? raw : vpFoldToRange(raw, loBound, hiBound);
    vpSt.pracNeed.add(m);
  }
  if(!vpSt.pracNeed.size && tl.notes[vpSt.pracIdx]){
    vpSt.pracIdx++;
    return vpPracticeSync();
  }
  vpSt.pracNeed.forEach(m => document.querySelectorAll(`.vp_k[data-m="${m}"]`).forEach(el => el.classList.add("target")));
}

function vpNoteDown(rawMidi, fromUser, vel = 0.88){
  const m = Math.max(VP_MIN_MIDI, Math.min(VP_MAX_MIDI, rawMidi + (fromUser ? vpSt.transpose : 0)));
  const v = Math.max(0.08, Math.min(1, Number.isFinite(Number(vel)) ? Number(vel) : 0.88));
  if(typeof midiNoteOn === "function") midiNoteOn(m, v, vpSt.patch);
  else midiVoice(m, v, 0.55, vpSt.patch, false);
  vpTriggerHammer(m, v);
  vpSetActiveKey(m, true, "on");
  vpUpdateOled(m);
  if(typeof mugenReact === "function" && (fromUser || (typeof mgb === "object" && (mgb.buddies || mgb.on))) && v >= 0.5){
    const chord = fromUser && vpSt.active.size >= 3 && typeof vpDetectChord === "function" ? vpDetectChord([...vpSt.active]) : "";
    if(chord) mugenReact("win", { slot:"both", label:chord, minGapMs:800 });
    else mugenReact("attack", { slot:m < 60 ? 0 : 1, minGapMs:420 });
  }
  if(fromUser){
    vpCheckMotif(m);
    if(vpSt.practice && vpSt.pracNeed.size){
      vpSt.pracNeed.delete(m);
      document.querySelectorAll(`.vp_k[data-m="${m}"]`).forEach(el => el.classList.remove("target"));
      if(!vpSt.pracNeed.size){
        const tl = vpSt.timeline, t0 = tl?.notes[vpSt.pracIdx]?.t || 0;
        while(vpSt.pracIdx < (tl?.notes.length || 0) && tl.notes[vpSt.pracIdx].t - t0 <= 0.06) vpSt.pracIdx++;
        const wrapped = !!(tl?.notes?.length && vpSt.pracIdx >= tl.notes.length);
        vpPracticeSync();
        vpSyncTimelineUi();
        if(wrapped){
          if(typeof flash === "function") flash("Practice piece complete! Restarting from the top");
        }
        const total = tl?.notes?.length || 0;
        const msg = total ? `Practice ${Math.min(vpSt.pracIdx + 1, total)}/${total}` : "Practice";
        if($("#vp_stat")) $("#vp_stat").textContent = msg;
        const oled = $("#vp_st_oled") || $("#vp_oled");
        if(oled) oled.textContent = msg;
      }
    }
  }
}

function vpNoteUp(rawMidi, fromUser){
  const m = Math.max(VP_MIN_MIDI, Math.min(VP_MAX_MIDI, rawMidi + (fromUser ? vpSt.transpose : 0)));
  if(typeof midiNoteOff === "function") midiNoteOff(m);
  vpSetActiveKey(m, false, "on");
  vpUpdateOled(0);
}

function vpPressNote(rawMidi, fromUser){
  vpNoteDown(rawMidi, fromUser);
  setTimeout(() => vpNoteUp(rawMidi, fromUser), 220);
}

function vpCurrentPosSec(){
  const tl = vpSt.timeline;
  if(!tl) return 0;
  if(vpSt.practice && tl.notes?.length){
    const idx = Math.max(0, Math.min(tl.notes.length - 1, vpSt.pracIdx | 0));
    return Math.max(0, Math.min(tl.dur || 0, tl.notes[idx]?.t || 0));
  }
  return typeof midiPosSec === "function" ? midiPosSec() : 0;
}

function vpPracIndexForTime(tl, sec){
  const notes = tl?.notes || [];
  if(!notes.length) return 0;
  const t = Math.max(0, Number(sec) || 0);
  const idx = notes.findIndex(n => n.t >= t - 0.02);
  return idx >= 0 ? idx : Math.max(0, notes.length - 1);
}

function vpSyncTimelineUi(forceSec){
  const tl = vpSt.timeline;
  const dur = Math.max(0, Number(tl?.dur) || 0);
  const pos = Math.max(0, Math.min(dur || Infinity, forceSec !== undefined ? forceSec : vpCurrentPosSec()));
  const curStr = vpFmtTime(pos);
  const durStr = vpFmtTime(dur);
  const pct = dur > 0 ? Math.round((pos / dur) * 1000) : 0;
  for(const [cId, sId, dId] of [["#vp_t_cur", "#vp_scrub", "#vp_t_dur"], ["#vp_st_t_cur", "#vp_st_scrub", "#vp_st_t_dur"]]){
    const cEl = $(cId), sEl = $(sId), dEl = $(dId);
    if(cEl && cEl.textContent !== curStr) cEl.textContent = curStr;
    if(dEl && dEl.textContent !== durStr) dEl.textContent = durStr;
    if(sEl){
      sEl.disabled = dur <= 0;
      if(!vpSt.scrubbing && Number(sEl.value) !== pct) sEl.value = String(pct);
    }
  }
  if(vpSt.engOpen) vpSyncEngineStat();
}

function vpSeekSec(sec){
  const tl = vpSt.timeline;
  if(!tl) return 0;
  const dur = Math.max(0, Number(tl.dur) || 0);
  const target = Math.max(0, Math.min(dur, Number.isFinite(Number(sec)) ? Number(sec) : 0));
  if(typeof midiPl === "object" && midiPl.parsed !== tl) midiPl.parsed = tl;
  if(typeof midiSeek === "function") midiSeek(target);
  for(const [m, tid] of vpSt.autoTok){
    clearTimeout(tid);
    vpSetActiveKey(m, false, "on");
  }
  vpSt.autoTok.clear();
  vpSt.pracIdx = vpPracIndexForTime(tl, target);
  if(vpSt.practice) vpPracticeSync();
  vpSyncTimelineUi(target);
  return target;
}

function vpClearRollScrub(){
  if(typeof vpSt.rollScrubCleanup === "function"){
    const fn = vpSt.rollScrubCleanup;
    vpSt.rollScrubCleanup = null;
    try{ fn(); }catch{}
  }
  vpSt.scrubbing = false;
}

function vpBindRollScrub(cv){
  vpClearRollScrub();
  if(!cv || typeof window === "undefined" || typeof window.addEventListener !== "function") return;
  let activePtr = null, startY = 0, startPos = 0, moved = false, wasPlaying = false;
  const finish = () => {
    if(activePtr === null) return;
    activePtr = null;
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onUp);
    vpSt.scrubbing = false;
    if(moved && wasPlaying && vpSt.timeline && !(typeof midiPl === "object" && midiPl.playing)){
      vpStartPlayback(vpCurrentPosSec());
    }
    vpSyncTimelineUi();
    moved = false;
    wasPlaying = false;
  };
  const onMove = e => {
    if(activePtr === null || (e.pointerId !== undefined && e.pointerId !== activePtr)) return;
    const dy = (e.clientY || 0) - startY;
    if(!moved){
      if(Math.abs(dy) < 4) return;
      moved = true;
      vpSt.scrubbing = true;
      wasPlaying = !!(typeof midiPl === "object" && midiPl.playing);
      if(wasPlaying && typeof midiPause === "function"){
        midiPause();
        vpSyncPlayBtns();
      }
      startPos = vpCurrentPosSec();
    }
    const h = Math.max(90, Math.round(cv.clientHeight || cv.height || 140));
    const pxPerSec = Math.max(10, (h - 14) / 3.2);
    vpSeekSec(startPos + dy / pxPerSec);
  };
  const onUp = e => {
    if(activePtr === null || (e.pointerId !== undefined && e.pointerId !== activePtr)) return;
    finish();
  };
  const onDown = e => {
    if(!vpSt.timeline || (e.pointerType === "mouse" && e.button !== undefined && e.button !== 0)) return;
    if(activePtr !== null) finish();
    e.preventDefault?.();
    activePtr = e.pointerId !== undefined ? e.pointerId : 1;
    startY = e.clientY || 0;
    startPos = vpCurrentPosSec();
    moved = false;
    wasPlaying = false;
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };
  cv.addEventListener("pointerdown", onDown);
  vpSt.rollScrubCleanup = () => {
    cv.removeEventListener("pointerdown", onDown);
    finish();
  };
}

function vpBindScrubSlider(el){
  if(!el) return;
  el.oninput = () => {
    const dur = Math.max(0, Number(vpSt.timeline?.dur) || 0);
    if(dur <= 0) return;
    vpSt.scrubbing = true;
    const ratio = Math.max(0, Math.min(1, Number(el.value) / 1000));
    vpSeekSec(ratio * dur);
  };
  const endScrub = () => { vpSt.scrubbing = false; vpSyncTimelineUi(); };
  el.onchange = endScrub;
  el.onpointerup = endScrub;
  el.onblur = endScrub;
}

function vpSyncRecitalUi(){
  const mode = vpSanitizeViewMode(vpSt.viewMode);
  const viewTxt = "View: " + (VP_VIEW_LABELS[mode] || "Disklavier");
  for(const sel of ["#vp_view", "#vp_st_view"]){
    const btn = $(sel);
    if(btn) btn.textContent = viewTxt;
  }
  for(const sel of ["#vp_recital", "#vp_st_recital"]){
    const btn = $(sel);
    if(btn){
      btn.classList?.toggle?.("on", !!vpSt.recitalOn);
      btn.setAttribute?.("aria-pressed", vpSt.recitalOn ? "true" : "false");
      btn.textContent = vpSt.recitalOn ? "Disklavier: ON" : "Disklavier";
    }
  }
  const shufTxt = "Shuffle: " + (vpSt.recitalShuffle ? "ON" : "OFF");
  for(const sel of ["#vp_st_shuf", "#vp_pd_shuf"]){
    const btn = $(sel);
    if(btn){
      btn.classList?.toggle?.("on", !!vpSt.recitalShuffle);
      btn.setAttribute?.("aria-pressed", vpSt.recitalShuffle ? "true" : "false");
      btn.textContent = shufTxt;
    }
  }
  if($("#vp_pd_tog")){
    $("#vp_pd_tog").classList?.toggle?.("on", !!vpSt.pdOpen);
    $("#vp_pd_tog").setAttribute?.("aria-expanded", vpSt.pdOpen ? "true" : "false");
  }
  if($("#vp_eng_tog")){
    $("#vp_eng_tog").classList?.toggle?.("on", !!vpSt.engOpen);
    $("#vp_eng_tog").setAttribute?.("aria-expanded", vpSt.engOpen ? "true" : "false");
  }
}

function vpSetViewMode(nextMode, persist = true){
  const cur = vpSanitizeViewMode(vpSt.viewMode);
  let target;
  if(nextMode === "next"){
    const idx = VP_VIEW_MODES.indexOf(cur);
    target = VP_VIEW_MODES[(idx + 1) % VP_VIEW_MODES.length];
  } else {
    target = vpSanitizeViewMode(nextMode);
  }
  vpSt.viewMode = target;
  vpSyncRecitalUi();
  if(persist && typeof LS === "object" && LS) LS.set("ra_vpview", target);
  return target;
}

function vpHighlightPdActive(){
  if(typeof document === "undefined") return;
  document.querySelectorAll("#vp_pd_list .vp_pd_row").forEach(row => {
    row.classList?.toggle?.("on", !!(vpSt.recitalUid && row.dataset.uid === vpSt.recitalUid));
  });
}

async function vpBuildRecitalQueue(opts = {}){
  const gen = opts.recitalGen !== undefined ? opts.recitalGen : vpSt.recitalGen;
  const [libItems, pdPack] = await Promise.all([
    opts.includeUser === false ? Promise.resolve([]) : (typeof midiLibList === "function" ? midiLibList().catch(() => []) : Promise.resolve([])),
    vpLoadPdPack()
  ]);
  const catalog = vpBuildCatalog(libItems, pdPack);
  let queue = vpFilterCatalog(catalog, {
    lane:opts.lane !== undefined ? opts.lane : vpSt.pdLane,
    search:opts.search !== undefined ? opts.search : vpSt.pdSearch,
    favOnly:!!opts.favOnly,
    includeUser:opts.includeUser !== false
  });
  if(!queue.length && !opts.strict) queue = catalog.slice();
  if(opts.shuffle !== undefined ? opts.shuffle : vpSt.recitalShuffle){
    queue = vpShuffleArray(queue);
  }
  if(gen === vpSt.recitalGen && (vpSt.open || vpSt.stage)){
    vpSt.recitalQueue = queue;
    const hitIdx = vpSt.recitalUid ? queue.findIndex(it => it.uid === vpSt.recitalUid) : -1;
    vpSt.recitalIdx = hitIdx >= 0 ? hitIdx : 0;
  }
  return queue;
}

function vpHandleRecitalErr(e, msgPrefix = "Disklavier stopped: "){
  vpClearRecitalTimer();
  vpSt.recitalOn = false;
  vpSyncRecitalUi();
  if((vpSt.open || vpSt.stage) && typeof flash === "function") flash(msgPrefix + (e?.message || "MIDI load failed"), true);
}

async function vpPlayCatalogItem(item, opts = {}){
  if(!item) return null;
  if(!vpSt.open && !vpSt.stage) return null;
  const seq = ++vpSt.playSeq;
  vpClearRecitalTimer();
  midiStop();
  vpSyncAutoPedal(false);

  let parsed = null, smfBytes = null;
  if(item.kind === "pd"){
    smfBytes = typeof midiBase64ToBytes === "function" ? midiBase64ToBytes(item.b64) : null;
    parsed = smfBytes ? midiParse(smfBytes) : null;
  } else if(item.kind === "orig"){
    if(typeof midiOriginalParsed === "function"){
      const res = midiOriginalParsed(item.id);
      parsed = res.parsed;
      smfBytes = res.smf;
    }
  } else if(item.kind === "lib"){
    if(typeof midiLibLoad !== "function") return null;
    const loaded = await midiLibLoad(item.id);
    if(seq !== vpSt.playSeq || (!vpSt.open && !vpSt.stage)) return null;
    parsed = loaded.parsed;
    smfBytes = loaded.bytes;
  }
  if(!parsed || !parsed.notes || !parsed.notes.length) throw new Error("Selected MIDI has no playable notes");

  if(opts.autoPatch !== false && Number.isInteger(item.recommendedPatch)){
    const maxP = (typeof MIDI_PATCHES !== "undefined" ? MIDI_PATCHES.length - 1 : 8);
    const nextPatch = Math.max(0, Math.min(maxP, item.recommendedPatch));
    vpSt.patch = nextPatch;
    if(typeof midiPl === "object" && midiPl) midiPl.patch = nextPatch;
    if($("#vp_patch")) $("#vp_patch").value = String(nextPatch);
    if($("#vp_st_patch")) $("#vp_st_patch").value = String(nextPatch);
  }

  const statTag = item.performanceNote
    ? item.performanceNote
    : `${item.composer}${item.year ? " (" + item.year + ")" : ""} · ${item.license}${item.hasPedal || parsed.pedals?.length ? " · CC64 Pedal" : ""}`;
  vpApplyTimeline(parsed, {
    smf:smfBytes,
    filename:item.title,
    uid:item.uid,
    metaNote:statTag,
    statText:`${item.title} · ${statTag}`
  });
  if(vpSt.recitalOn && !vpSt.full88 && !(typeof phone !== "undefined" && phone)){
    if(!vpSt.cozyUser){
      vpSt.full88 = true;
      vpSt.cozy = false;
      vpRebuildActiveDeck();
    }
  }
  vpStartPlayback(0);
  vpHighlightPdActive();
  vpSyncRecitalUi();
  return parsed;
}

async function vpStartRecital(opts = {}){
  const gen = vpSt.recitalGen;
  if(opts.shuffle !== undefined) vpSt.recitalShuffle = !!opts.shuffle;
  const queue = await vpBuildRecitalQueue(opts);
  if(gen !== vpSt.recitalGen || (!vpSt.open && !vpSt.stage)) return null;
  if(!queue.length) return null;

  vpSt.recitalOn = true;
  if(!vpSt.full88 && !(typeof phone !== "undefined" && phone)){
    if(!vpSt.cozyUser){
      vpSt.full88 = true;
      vpSt.cozy = false;
      vpRebuildActiveDeck();
    }
  }
  let idx = 0;
  if(opts.startUid){
    const found = queue.findIndex(it => it.uid === opts.startUid);
    if(found >= 0) idx = found;
  }
  vpSt.recitalIdx = idx;
  vpSyncRecitalUi();
  return vpPlayCatalogItem(queue[idx], opts);
}

async function vpRecitalStep(delta = 1, autoAdvance = false){
  if((!vpSt.open && !vpSt.stage) || (autoAdvance && !vpSt.recitalOn)) return null;
  if(!vpSt.recitalQueue.length){
    return vpStartRecital({ shuffle:vpSt.recitalShuffle });
  }
  const n = vpSt.recitalQueue.length;
  const stepDir = (delta | 0) < 0 ? -1 : 1;
  let idx = ((vpSt.recitalIdx + (delta | 0)) % n + n) % n;
  const maxAttempts = Math.min(n, 8);
  let lastErr = null;
  for(let attempt = 0; attempt < maxAttempts; attempt++){
    if((!vpSt.open && !vpSt.stage) || (autoAdvance && !vpSt.recitalOn)) return null;
    if(!autoAdvance) vpSt.recitalOn = true;
    vpSt.recitalIdx = idx;
    const cand = vpSt.recitalQueue[idx];
    if(!cand) break;
    const expectedSeq = vpSt.playSeq + 1;
    try{
      const played = await vpPlayCatalogItem(cand);
      if(played === null) return null;
      if(attempt > 0 && typeof flash === "function"){
        flash("Skipped unreadable MIDI - playing " + (cand.title || "next piece"), true);
      }
      return played;
    }catch(e){
      lastErr = e;
      if((!vpSt.open && !vpSt.stage) || vpSt.playSeq !== expectedSeq || (autoAdvance && !vpSt.recitalOn)) return null;
      idx = ((idx + stepDir) % n + n) % n;
    }
  }
  vpHandleRecitalErr(lastErr || new Error("no playable MIDI in queue"));
  return null;
}

function vpStartPlayback(offsetSec){
  if(!vpSt.timeline) return;
  vpClearRecitalTimer();
  vpSt.practice = false;
  vpPracticeSync();
  if($("#vp_prac")) $("#vp_prac").classList.remove("on");
  if($("#vp_st_prac")){ $("#vp_st_prac").textContent = "Practice"; $("#vp_st_prac").classList.remove("on"); }
  const dur = vpSt.timeline.dur || 0;
  const curPos = typeof midiPosSec === "function" ? midiPosSec() : 0;
  const off = offsetSec !== undefined
    ? Math.max(0, Math.min(dur || Infinity, offsetSec))
    : (dur > 0 && curPos >= dur ? 0 : curPos);
  const orig = vpClampBpm(vpSt.origBpm, vpSt.timeline.bpm || 120);
  const bpm = vpClampBpm(vpSt.bpm, orig);
  const rate = bpm / orig;
  vpSt.origBpm = orig;
  vpSt.bpm = bpm;
  vpSt.tempo = rate;
  const recitalGenAtStart = vpSt.recitalGen;
  midiStart(vpSt.timeline, {
    tempo:rate,
    offset:off,
    onNote: n => {
      if(n.ch !== 9 && n.m >= VP_MIN_MIDI && n.m <= VP_MAX_MIDI){
        vpPulseKey(n.m, Math.max(110, Math.min(450, n.d * 900)), n.v);
      }
    },
    onPedal: on => vpSyncAutoPedal(on),
    onEnd: () => {
      vpSyncAutoPedal(false);
      vpSyncPlayBtns();
      vpSyncTimelineUi(0);
      if(vpSt.recitalOn && (vpSt.open || vpSt.stage) && vpSt.recitalQueue.length > 0){
        const gen = vpSt.recitalGen;
        if(gen !== recitalGenAtStart) return;
        vpSt.recitalTimer = setTimeout(() => {
          vpSt.recitalTimer = 0;
          if(gen === vpSt.recitalGen && vpSt.recitalOn && (vpSt.open || vpSt.stage)){
            vpRecitalStep(1, true).catch(e => {
              if((!vpSt.open && !vpSt.stage) || !vpSt.recitalOn) return;
              vpHandleRecitalErr(e);
            });
          }
        }, 1100);
      }
    }
  });
  vpSyncPlayBtns();
  vpSyncTimelineUi();
}

function vpApplyTimeline(parsed, opts = {}){
  vpSt.timeline = parsed;
  vpSt.lastSmf = opts.smf !== undefined ? opts.smf : null;
  vpSt.midiFilename = opts.filename || "";
  vpSt.recitalUid = opts.uid || "";
  vpSt.metaNote = opts.metaNote !== undefined ? opts.metaNote : (parsed?.pedals?.length ? "CC64 Damper Pedal" : "");
  vpSt.practice = false;
  vpSt.pracIdx = 0;
  vpPracticeSync();
  const baseBpm = vpClampBpm(parsed?.bpm, 120);
  vpSt.origBpm = baseBpm;
  vpSt.bpm = baseBpm;
  vpSt.tempo = typeof midiSetTempo === "function" ? midiSetTempo(1.0) : 1.0;

  const needs88 = !!(parsed?.notes || []).some(n => n.ch !== 9 && (n.m < 36 || n.m > 96));
  if(needs88 && !vpSt.full88 && !vpSt.cozyUser){
    vpSt.full88 = true;
    vpSt.cozy = false;
    vpRebuildActiveDeck();
  }

  if($("#vp_prac")) $("#vp_prac").classList.remove("on");
  if($("#vp_st_prac")){ $("#vp_st_prac").textContent = "Practice"; $("#vp_st_prac").classList.remove("on"); }
  if($("#vp_sheet_sel")){
    const sIdx = VP_SHEETS.findIndex(s => s.name === (parsed?.title || ""));
    if(sIdx >= 0) $("#vp_sheet_sel").value = String(sIdx);
    else $("#vp_sheet_sel").selectedIndex = -1;
  }
  if($("#vp_st_title")) $("#vp_st_title").textContent = parsed.title || opts.filename || "VirtualPiano Stage";
  if($("#vp_stat")) $("#vp_stat").textContent = opts.statText || `${parsed.title || opts.filename || "MIDI"} · ${parsed.notes.length} notes · ${baseBpm} BPM`;
  vpSyncBpmUi();
  vpSyncTimelineUi(0);
  vpHighlightPdActive();
  vpSyncDiscordVoice(parsed?.title || opts.filename || "Piano Studio", true);
}

async function vpLoadMidiFile(f, opts = {}){
  if(!f) return;
  const fname = String(f.name || "");
  if(typeof MIDI_EXT !== "undefined" && !MIDI_EXT.test(fname)) return flash("Only .mid / .midi files are supported", true);
  if(f.size > MIDI_MAX_BYTES) return flash("MIDI file is too big (2 MB max)", true);
  try{
    const bytes = new Uint8Array(await f.arrayBuffer());
    const parsed = midiParse(bytes);
    if(!parsed.notes || !parsed.notes.length) throw new Error("MIDI file contains no playable notes");
    vpSt.recitalOn = false;
    vpClearRecitalTimer();
    vpApplyTimeline(parsed, { smf:bytes, filename:fname });
    midiCheckEgg(fname, parsed);
    vpStartPlayback(0);
    let libSaveErr = "";
    if(!opts.skipSave && typeof midiLibSave === "function"){
      try{
        await midiLibSave(bytes, { filename:fname, name:fname });
        if($("#vp_lib_msg")) $("#vp_lib_msg").textContent = "";
        if($("#vp_st_lib_msg")) $("#vp_st_lib_msg").textContent = "";
        if($("#vp_lib_list") || $("#vp_lib_tog") || $("#vp_st_lib_list")) await vpRenderMidiLibrary().catch(() => {});
      }catch(saveErr){
        libSaveErr = saveErr?.message || "library storage failed";
        if($("#vp_lib_msg")) $("#vp_lib_msg").textContent = "Library save failed: " + libSaveErr;
        if($("#vp_st_lib_msg")) $("#vp_st_lib_msg").textContent = "Library save failed: " + libSaveErr;
      }
    }
    vpSyncRecitalUi();
    if(vpSt.stage && vpSt.stageSongsOpen){
      vpSt.stageSongsOpen = false;
      vpSyncStagePopovers();
    }
    flash(
      libSaveErr
        ? `Playing MIDI: ${parsed.title || fname} (not saved to library: ${libSaveErr})`
        : "Playing MIDI: " + (parsed.title || fname),
      true
    );
  }catch(e){
    flash("MIDI load failed: " + (e?.message || "corrupt file"), true);
  }
}

async function vpHandleBatchImport(files){
  const list = Array.from(files || []);
  if(!list.length) return;
  if(typeof midiLibSaveBatch !== "function") return;
  const res = await midiLibSaveBatch(list);
  if(!vpSt.stage){
    vpSt.libOpen = true;
    if($("#vp_lib_box")) $("#vp_lib_box").hidden = false;
  }
  await vpRenderMidiLibrary();
  const parts = [`Saved ${res.saved.length}`];
  if(res.skipped.length) parts.push(`skipped ${res.skipped.length}`);
  if(res.failed.length) parts.push(`failed ${res.failed.length}`);
  const summary = parts.join(" · ");
  if($("#vp_lib_msg")) $("#vp_lib_msg").textContent = summary;
  if($("#vp_st_lib_msg")) $("#vp_st_lib_msg").textContent = summary;
  flash("MIDI Library import: " + summary, true);
}

function vpPickMidi(saveOnly = false){
  const inp = Object.assign(document.createElement("input"), {
    type:"file",
    accept:".mid,.midi,audio/midi",
    multiple:!!saveOnly
  });
  inp.onchange = async () => {
    const files = Array.from(inp.files || []);
    inp.value = "";
    if(!files.length) return;
    if(saveOnly){
      if(files.length > 1){
        await vpHandleBatchImport(files);
        return;
      }
      const f = files[0];
      if(typeof midiLibSaveFile === "function"){
        try{
          const res = await midiLibSaveFile(f);
          vpSt.libOpen = true;
          if($("#vp_lib_box")) $("#vp_lib_box").hidden = false;
          await vpRenderMidiLibrary();
          const saveMsg = res.deduplicated
            ? "Already in local library: " + res.entry.name
            : "Saved to local library: " + res.entry.name;
          if($("#vp_lib_msg")) $("#vp_lib_msg").textContent = saveMsg;
          flash((res.deduplicated ? "Already in library: " : "Saved MIDI: ") + res.entry.name, true);
        }catch(e){
          if($("#vp_lib_msg")) $("#vp_lib_msg").textContent = "Save failed: " + (e?.message || "invalid MIDI");
          flash("MIDI save failed: " + (e?.message || "invalid file"), true);
        }
      }
      return;
    }
    await vpLoadMidiFile(files[0]);
  };
  inp.click();
}

function vpPickMidiFolder(){
  const inp = Object.assign(document.createElement("input"), {
    type:"file",
    multiple:true,
    webkitdirectory:true,
    accept:".mid,.midi,audio/midi"
  });
  inp.onchange = async () => {
    const files = Array.from(inp.files || []);
    inp.value = "";
    if(!files.length) return;
    await vpHandleBatchImport(files);
  };
  inp.click();
}

let vpKeysBound = false;
function vpSyncPlayBtns(){
  const playing = !!(typeof midiPl === "object" && midiPl.playing);
  if($("#vp_play")){
    $("#vp_play").textContent = playing ? "Pause" : "Auto-Play";
    $("#vp_play").setAttribute?.("aria-pressed", playing ? "true" : "false");
  }
  if($("#vp_st_play")){
    $("#vp_st_play").textContent = playing ? "Pause" : "Play";
    $("#vp_st_play").classList.toggle("on", playing);
    $("#vp_st_play").setAttribute?.("aria-pressed", playing ? "true" : "false");
  }
  if(playing) vpSyncDiscordVoice(vpSt.timeline?.title || "Piano Studio");
}
function vpSyncSusBtns(){
  const txt = "Sustain: " + (vpSt.spaceHeld ? "HOLD" : vpSt.sustain ? "ON" : "OFF");
  const lit = !!(vpSt.sustain || vpSt.spaceHeld);
  document.querySelectorAll("#vp_sus, #vp_st_sus").forEach(sb => {
    sb.textContent = txt;
    sb.classList.toggle("on", lit);
  });
}
function vpApplySustain(){
  const on = !!(vpSt.sustain || vpSt.spaceHeld);
  if(typeof midiSetSustain === "function") midiSetSustain(on);
  else if(typeof midiPl === "object") midiPl.sustain = on;
  vpSyncSusBtns();
  vpSyncSustainedKeys();
  vpUpdateOled(0);
}
function vpOnBlur(){
  if(vpSt.heldCodes?.size){
    for(const m of vpSt.heldCodes.values()) vpNoteUp(m, true);
    vpSt.heldCodes.clear();
  }
  vpClearDeckPointers();
  if(vpSt.spaceHeld){
    vpSt.spaceHeld = false;
    vpApplySustain();
  }
}
function vpIsTypingTarget(el){
  return typeof isEditableTarget === "function" && isEditableTarget(el) && el?.type !== "range";
}
function vpOnKeyDown(e){
  if(!vpSt.stage && !(vpSt.open && $("#vp_keys"))) return;
  if(vpIsTypingTarget(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
  if(e.code === "Space" || e.key === " "){
    e.preventDefault();
    e.stopImmediatePropagation?.();
    e.stopPropagation?.();
    if(!e.repeat && !vpSt.spaceHeld){
      vpSt.spaceHeld = true;
      vpApplySustain();
    }
    return;
  }
  const m = vpKeyToMidi(e.key);
  if(m >= 0){
    e.preventDefault();
    e.stopImmediatePropagation?.();
    e.stopPropagation?.();
    if(!e.repeat){
      const codeKey = e.code || String(e.key || "");
      const prevM = vpSt.heldCodes?.get?.(codeKey);
      if(Number.isFinite(prevM) && prevM !== m) vpNoteUp(prevM, true);
      if(vpSt.heldCodes?.set) vpSt.heldCodes.set(codeKey, m);
      vpNoteDown(m, true);
    }
  }
}
function vpOnKeyUp(e){
  if(!vpSt.stage && !(vpSt.open && $("#vp_keys"))) return;
  if(vpIsTypingTarget(e.target)) return;
  if(e.code === "Space" || e.key === " "){
    e.preventDefault();
    e.stopImmediatePropagation?.();
    e.stopPropagation?.();
    if(vpSt.spaceHeld){
      vpSt.spaceHeld = false;
      vpApplySustain();
    }
    return;
  }
  const codeKey = e.code || String(e.key || "");
  const trackedM = vpSt.heldCodes?.has?.(codeKey) ? vpSt.heldCodes.get(codeKey) : -1;
  if(vpSt.heldCodes?.delete) vpSt.heldCodes.delete(codeKey);
  const m = vpKeyToMidi(e.key);
  if(trackedM >= 0 || m >= 0){
    e.preventDefault();
    e.stopImmediatePropagation?.();
    e.stopPropagation?.();
    if(trackedM >= 0) vpNoteUp(trackedM, true);
    if(m >= 0 && m !== trackedM) vpNoteUp(m, true);
  }
}
function vpAttachKeys(){
  if(vpKeysBound || typeof document === "undefined") return;
  document.addEventListener("keydown", vpOnKeyDown, true);
  document.addEventListener("keyup", vpOnKeyUp, true);
  if(typeof window !== "undefined" && typeof window.addEventListener === "function") window.addEventListener("blur", vpOnBlur);
  vpKeysBound = true;
}
function vpDetachKeys(){
  if(!vpKeysBound || typeof document === "undefined") return;
  document.removeEventListener("keydown", vpOnKeyDown, true);
  document.removeEventListener("keyup", vpOnKeyUp, true);
  if(typeof window !== "undefined" && typeof window.removeEventListener === "function") window.removeEventListener("blur", vpOnBlur);
  if(vpSt.heldCodes?.size) vpSt.heldCodes.clear();
  vpClearDeckPointers();
  vpKeysBound = false;
}

function vpTransportToggle(){
  if(!vpSt.timeline) vpApplyTimeline(vpToTimeline(vpParseSheet(VP_SHEETS[0].sheet), VP_SHEETS[0].bpm, VP_SHEETS[0].name));
  if(typeof midiPl === "object" && midiPl.playing){ vpClearRecitalTimer(); midiPause(); vpSyncPlayBtns(); }
  else vpStartPlayback();
}

function vpTransportStop(){
  vpClearRecitalTimer();
  vpSt.recitalOn = false;
  if(typeof midiStop === "function") midiStop();
  vpSt.active.clear();
  vpSt.pracIdx = 0;
  if(vpSt.practice) vpPracticeSync();
  vpSyncPlayBtns();
  vpSyncRecitalUi();
  vpSyncTimelineUi(0);
  vpUpdateOled(0);
}

function vpExportCurrentMidi(){
  const tl = vpSt.timeline;
  const smf = vpSt.lastSmf || (tl ? midiBuildSmf({
    bpm:tl.bpm || 120,
    title:tl.title || "DayAmp Piano",
    notes:(tl.notes || []).map(n => ({ m:n.m, beat:n.t * ((tl.bpm || 120) / 60), dur:n.d * ((tl.bpm || 120) / 60), v:n.v, ch:n.ch || 0 }))
  }) : null);
  if(!smf) return flash("Nothing loaded to export", true);
  midiDownloadSmf(smf, vpSt.midiFilename || tl?.title || "dayamp-piano");
}

function vpRefreshSongViews(){
  if(vpSt.stage && vpSt.stageSongsOpen && $("#vp_st_songs_pop")) vpRenderSongsContent($("#vp_st_songs_pop"), true);
  if(vpSt.open && vpSt.songsOpen && $("#vp_songs_box")) vpRenderSongsContent($("#vp_songs_box"), false);
}

function vpPickAudioToMidi(){
  if(typeof midiTranscribeFile !== "function") return flash("Audio-to-MIDI not available", true);
  const inp = Object.assign(document.createElement("input"), { type:"file", accept:"audio/*,.mp3,.wav,.ogg,.flac,.m4a" });
  inp.onchange = async () => {
    const f = inp.files?.[0];
    inp.value = "";
    if(!f) return;
    if($("#vp_stat")) $("#vp_stat").textContent = "Transcribing audio -> MIDI cover locally...";
    flash("Transcribing audio -> MIDI cover locally...");
    try{
      const res = await midiTranscribeFile(f);
      vpSt.recitalOn = false;
      vpClearRecitalTimer();
      vpApplyTimeline(res.parsed, { smf:res.smf, filename:res.filename, statText:`AMT Cover: ${res.parsed.title} · ${res.noteCount} notes (click Save .mid to export)` });
      vpStartPlayback(0);
      vpSyncRecitalUi();
      vpRefreshSongViews();
      flash("AMT MIDI Cover ready (" + res.noteCount + " notes)", true);
    }catch(e){
      flash("Audio-to-MIDI failed: " + (e?.message || "unreadable audio"), true);
    }
  };
  inp.click();
}

async function vpTranscribeLocalTrack(t){
  if(!t?.file || typeof midiTranscribeFile !== "function") return;
  if($("#vp_stat")) $("#vp_stat").textContent = "Transcribing audio -> MIDI cover locally...";
  flash("Transcribing " + (t.name || t.file.name) + " -> Piano notes...");
  try{
    const res = await midiTranscribeFile(t.file);
    vpSt.recitalOn = false;
    vpClearRecitalTimer();
    vpApplyTimeline(res.parsed, { smf:res.smf, filename:res.filename, statText:`AMT Cover: ${res.parsed.title} · ${res.noteCount} notes` });
    vpStartPlayback(0);
    vpSyncRecitalUi();
    vpRefreshSongViews();
    flash("Piano roll ready: " + res.parsed.title + " (" + res.noteCount + " notes)", true);
  }catch(e){
    flash("Audio-to-MIDI failed: " + (e?.message || "unreadable audio"), true);
  }
}

function vpPickStageLocalAudio(){
  const inp = Object.assign(document.createElement("input"), { type:"file", multiple:true, accept:"audio/*,.mp3,.m4a,.flac,.ogg,.opus,.wav,.webm,.lrc,.mid,.midi" });
  inp.onchange = async () => {
    const files = Array.from(inp.files || []);
    inp.value = "";
    if(!files.length) return;
    if(typeof locAdd === "function" && typeof locPlay === "function"){
      const was = typeof loc === "object" && Array.isArray(loc.q) ? loc.q.length : 0;
      const r = locAdd(files, true);
      if(!r?.n) return flash("No playable audio files selected", true);
      if(!loc?.on) await locPlay(was);
      vpRefreshSongViews();
      flash(`Added ${r.n} song${r.n === 1 ? "" : "s"} to Play-Along queue`);
    } else if(typeof locPick === "function"){
      locPick(false, true);
    }
  };
  inp.click();
}

function vpSyncStageBarHeight(){
  const layer = vpSt.stageLayer || $("#vp_stage_layer");
  const bar = layer?.querySelector?.(".vp_st_bar");
  if(layer && bar && typeof bar.offsetHeight === "number" && bar.offsetHeight > 0){
    layer.style?.setProperty?.("--vp-bar-h", bar.offsetHeight + "px");
  }
}

function vpSyncStagePopovers(){
  const sp = $("#vp_st_songs_pop");
  const op = $("#vp_st_opts_pop");
  const sb = $("#vp_st_songs");
  const ob = $("#vp_st_opts");
  if(sp) sp.hidden = !vpSt.stageSongsOpen;
  if(op) op.hidden = !vpSt.stageOptsOpen;
  if(sb){
    sb.classList?.toggle?.("on", !!vpSt.stageSongsOpen);
    sb.setAttribute?.("aria-expanded", vpSt.stageSongsOpen ? "true" : "false");
  }
  if(ob){
    ob.classList?.toggle?.("on", !!vpSt.stageOptsOpen);
    ob.setAttribute?.("aria-expanded", vpSt.stageOptsOpen ? "true" : "false");
  }
  vpSyncStageBarHeight();
}

function vpDockStudioPanels(inlineTab){
  const wrap = $("#vp_wrap"); if(!wrap) return;
  const foot = wrap.querySelector(".vp_foot_bar");
  const defs = [
    ["pd", "#vp_pd_box", !!vpSt.pdOpen],
    ["lib", "#vp_lib_box", !!vpSt.libOpen],
    ["sheet", "#vp_sheet_box", $("#vp_sheet_box") ? !!vpSt.sheetOpen : false]
  ];
  for(const [k, sel, footOpen] of defs){
    const el = $(sel); if(!el) continue;
    if(k !== inlineTab){
      if(el.parentElement !== wrap) wrap.append(el);
      el.hidden = !footOpen;
    }
  }
  if(foot && wrap.children.length){
    /* Keep bottom drawers stacked cleanly below .vp_foot_bar */
    for(const [, sel] of defs){ const el = $(sel); if(el && el.parentElement === wrap) wrap.append(el); }
  }
}

function vpRenderSongsContent(hostEl, isStage){
  if(!hostEl) return;
  const tab = isStage ? (vpSt.stageSongsTab || "playalong") : (vpSt.songsTab || "playalong");
  if(!isStage) vpDockStudioPanels("");
  hostEl.textContent = "";

  const tabsBar = document.createElement("div");
  tabsBar.className = "vp_songs_tabs";
  const addTabBtn = (id, label, onClick, isOn) => {
    const b = document.createElement("button");
    b.type = "button";
    if(isOn) b.className = "on";
    b.textContent = label;
    b.onclick = onClick;
    tabsBar.append(b);
  };
  addTabBtn("playalong", "My Songs & Play-Along", () => {
    if(isStage){ vpSt.stageSongsTab = "playalong"; vpRenderSongsContent(hostEl, true); }
    else { vpSt.songsTab = "playalong"; vpRenderSongsContent(hostEl, false); }
  }, tab === "playalong");
  if(isStage){
    addTabBtn("pd", "Classical & PD", () => { vpSt.stageSongsTab = "pd"; vpRenderSongsContent(hostEl, true); }, tab === "pd");
    addTabBtn("lib", `Saved MIDIs (${vpSt.libCount || 0})`, () => { vpSt.stageSongsTab = "lib"; vpRenderSongsContent(hostEl, true); }, tab === "lib");
    addTabBtn("sheet", "Paste Sheet", () => { vpSt.stageSongsTab = "sheet"; vpRenderSongsContent(hostEl, true); }, tab === "sheet");
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.style.marginLeft = "auto";
    closeBtn.textContent = "Done";
    closeBtn.onclick = () => { vpSt.stageSongsOpen = false; vpSyncStagePopovers(); };
    tabsBar.append(closeBtn);
  } else {
    addTabBtn("pd", "Classical & PD", () => { vpSt.songsTab = "pd"; vpRenderSongsContent(hostEl, false); }, tab === "pd");
    addTabBtn("lib", `Saved MIDIs (${vpSt.libCount || 0})`, () => { vpSt.songsTab = "lib"; vpRenderSongsContent(hostEl, false); }, tab === "lib");
    addTabBtn("sheet", "Paste Sheet", () => { vpSt.songsTab = "sheet"; vpRenderSongsContent(hostEl, false); }, tab === "sheet");
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.style.marginLeft = "auto";
    closeBtn.textContent = "Hide ▴";
    closeBtn.onclick = () => {
      vpSt.songsOpen = false;
      vpDockStudioPanels("");
      hostEl.hidden = true;
      if($("#vp_songs_tog")){
        $("#vp_songs_tog").classList?.remove?.("on");
        $("#vp_songs_tog").setAttribute?.("aria-expanded", "false");
      }
    };
    tabsBar.append(closeBtn);
  }
  hostEl.append(tabsBar);

  if(!isStage && tab === "pd"){
    const box = $("#vp_pd_box");
    if(box){
      box.hidden = false;
      hostEl.append(box);
      vpSyncRecitalUi();
      vpRenderPdBrowser().catch(() => {});
      return;
    }
  }
  if(!isStage && tab === "lib"){
    const box = $("#vp_lib_box");
    if(box){
      box.hidden = false;
      hostEl.append(box);
      vpRenderMidiLibrary().catch(() => {});
      return;
    }
  }
  if(!isStage && tab === "sheet"){
    const box = $("#vp_sheet_box");
    if(box){
      box.hidden = false;
      hostEl.append(box);
      return;
    }
  }

  if(isStage && tab === "pd"){
    const box = document.createElement("div");
    box.className = "vp_songs_card";
    box.innerHTML = `<div class="vp_pd_hd">
      <div id="vp_st_pd_pills" class="vp_pd_pills">
        <button type="button" data-pdlane="all">All</button>
        <button type="button" data-pdlane="classical">Classical</button>
        <button type="button" data-pdlane="ragtime">Ragtime</button>
        <button type="button" data-pdlane="traditional">Traditional</button>
        <button type="button" data-pdlane="originals">Originals</button>
        <button type="button" data-pdlane="favs">Favs</button>
      </div>
      <input id="vp_st_pd_search" class="vp_pd_search" type="search" placeholder="Search composer or piece..." value="${vpSt.pdSearch.replace(/"/g, "&quot;")}" aria-label="Search public-domain repertoire">
      <button id="vp_st_pd_play_all" type="button" class="on">Start Recital</button>
    </div>
    <div id="vp_st_pd_count" class="vp_pd_count">Curated Pre-1929 PD/CC0 &amp; Original DayAmp Repertoire</div>
    <div id="vp_st_pd_list" class="vp_pd_list"></div>`;
    hostEl.append(box);
    box.querySelectorAll("#vp_st_pd_pills button[data-pdlane]").forEach(btn => {
      btn.onclick = () => { vpSt.pdLane = btn.dataset.pdlane || "all"; vpRenderPdBrowser({ stage:true }).catch(() => {}); };
    });
    const sinp = box.querySelector("#vp_st_pd_search");
    if(sinp) sinp.oninput = e => { vpSt.pdSearch = String(e.target?.value || ""); vpRenderPdBrowser({ stage:true }).catch(() => {}); };
    const playAll = box.querySelector("#vp_st_pd_play_all");
    if(playAll) playAll.onclick = () => {
      vpStartRecital({ lane:vpSt.pdLane, search:vpSt.pdSearch }).catch(e => vpHandleRecitalErr(e, "Disklavier error: "));
      vpSt.stageSongsOpen = false; vpSyncStagePopovers();
    };
    vpRenderPdBrowser({ stage:true }).catch(() => {});
    return;
  }

  if(isStage && tab === "lib"){
    const box = document.createElement("div");
    box.className = "vp_songs_card";
    box.innerHTML = `<div class="vp_lib_hd">
      <span id="vp_st_lib_quota">0/64 files · local browser only</span>
      <div class="vp_lib_tools">
        <input id="vp_st_lib_search" class="vp_lib_search" type="search" placeholder="Filter saved MIDIs..." value="${vpSt.libSearch.replace(/"/g, "&quot;")}" aria-label="Filter MIDI library">
        <button id="vp_st_lib_fav_only" type="button"${vpSt.libFavOnly ? ' class="on"' : ""}>Favs</button>
        <button id="vp_st_lib_add" type="button">+ Add .mid</button>
        <button id="vp_st_lib_dir" type="button">+ Folder</button>
      </div>
    </div>
    <div id="vp_st_lib_msg" class="vp_lib_msg" aria-live="polite"></div>
    <div id="vp_st_lib_list" class="vp_lib_list"></div>`;
    hostEl.append(box);
    const lsearch = box.querySelector("#vp_st_lib_search");
    if(lsearch) lsearch.oninput = e => { vpSt.libSearch = String(e.target?.value || ""); vpRenderMidiLibrary({ stage:true }).catch(() => {}); };
    const lfav = box.querySelector("#vp_st_lib_fav_only");
    if(lfav) lfav.onclick = () => { vpSt.libFavOnly = !vpSt.libFavOnly; lfav.classList?.toggle?.("on", vpSt.libFavOnly); vpRenderMidiLibrary({ stage:true }).catch(() => {}); };
    const ladd = box.querySelector("#vp_st_lib_add");
    if(ladd) ladd.onclick = () => vpPickMidi(true);
    const ldir = box.querySelector("#vp_st_lib_dir");
    if(ldir) ldir.onclick = () => vpPickMidiFolder();
    vpRenderMidiLibrary({ stage:true }).catch(() => {});
    return;
  }

  if(isStage && tab === "sheet"){
    const box = document.createElement("div");
    box.className = "vp_songs_card";
    const hdr = document.createElement("div");
    hdr.className = "vp_songs_card_h";
    hdr.textContent = "Paste VirtualPiano Sheet Notation";
    const ta = document.createElement("textarea");
    ta.id = "vp_st_sheet";
    ta.rows = 3;
    ta.placeholder = "Paste VirtualPiano sheet notation (e.g. [qet] y - u)...";
    const curSheet = VP_SHEETS.find(s => s.name === vpSt.timeline?.title);
    ta.value = curSheet ? curSheet.sheet : "";
    const row = document.createElement("div");
    row.className = "vp_along_btns";
    const useBtn = document.createElement("button");
    useBtn.type = "button";
    useBtn.className = "on";
    useBtn.textContent = "Load & Play Sheet";
    useBtn.onclick = () => {
      vpSt.recitalOn = false;
      vpClearRecitalTimer();
      midiStop();
      const parsed = vpToTimeline(vpParseSheet(ta.value), 112, "Custom Sheet");
      vpApplyTimeline(parsed, { statText:`Custom Sheet · ${parsed.notes.length} notes loaded` });
      vpStartPlayback(0);
      vpSyncRecitalUi();
      vpSt.stageSongsOpen = false;
      vpSyncStagePopovers();
    };
    const saveBtn = document.createElement("button");
    saveBtn.type = "button";
    saveBtn.textContent = "Save Current .mid";
    saveBtn.onclick = () => vpExportCurrentMidi();
    row.append(useBtn, saveBtn);
    box.append(hdr, ta, row);
    hostEl.append(box);
    return;
  }

  // Default: My Songs & Play-Along
  const audioCard = document.createElement("div");
  audioCard.className = "vp_songs_card";
  const acHead = document.createElement("div");
  acHead.className = "vp_songs_card_h";
  acHead.innerHTML = "<span>Play Along Live with Your Audio (Spotify or Local Files)</span>";
  audioCard.append(acHead);

  const hasLoc = typeof loc === "object" && loc;
  const activeLocTrack = hasLoc && loc.on && Array.isArray(loc.q) ? loc.q[loc.i] : null;
  const hasSpot = typeof S === "object" && S && !!S.track;

  const nowRow = document.createElement("div");
  nowRow.className = "vp_along_now";
  const nowLbl = document.createElement("span");
  nowLbl.className = "vp_along_trk";
  const nowBtns = document.createElement("div");
  nowBtns.className = "vp_along_btns";

  if(activeLocTrack){
    const artist = activeLocTrack.artists ? " — " + activeLocTrack.artists : "";
    nowLbl.textContent = "Now Playing (Local): " + (activeLocTrack.name || activeLocTrack.file?.name || "Track") + artist;
    const isPlaying = activeLocTrack.isMidi ? !!(typeof midiPl === "object" && midiPl.playing) : !(loc.el?.paused);
    const pp = document.createElement("button");
    pp.type = "button";
    pp.textContent = isPlaying ? "Pause" : "Play";
    pp.onclick = async () => {
      if(typeof ctl !== "undefined"){
        if(isPlaying) await ctl.pause();
        else await ctl.play();
      }
      vpRenderSongsContent(hostEl, isStage);
    };
    const prevB = document.createElement("button");
    prevB.type = "button";
    prevB.textContent = "|<";
    prevB.onclick = async () => { if(typeof ctl !== "undefined") await ctl.prev(); vpRenderSongsContent(hostEl, isStage); };
    const nextB = document.createElement("button");
    nextB.type = "button";
    nextB.textContent = ">|";
    nextB.onclick = async () => { if(typeof ctl !== "undefined") await ctl.next(); vpRenderSongsContent(hostEl, isStage); };
    nowBtns.append(pp, prevB, nextB);
    if(!activeLocTrack.isMidi && activeLocTrack.file && typeof midiTranscribeFile === "function"){
      const trB = document.createElement("button");
      trB.type = "button";
      trB.className = "on";
      trB.textContent = "Audio -> Piano Notes";
      trB.title = "Transcribe this track into falling piano notes locally";
      trB.onclick = () => vpTranscribeLocalTrack(activeLocTrack);
      nowBtns.append(trB);
    }
  } else if(hasSpot){
    nowLbl.textContent = "Now Playing (Spotify): " + S.track + (S.artists ? " — " + S.artists : "");
    const pp = document.createElement("button");
    pp.type = "button";
    pp.textContent = S.playing ? "Pause" : "Play";
    pp.onclick = async () => {
      if(typeof ctl !== "undefined"){
        if(S.playing) await ctl.pause();
        else await ctl.play();
      }
      vpRenderSongsContent(hostEl, isStage);
    };
    const prevB = document.createElement("button");
    prevB.type = "button";
    prevB.textContent = "|<";
    prevB.onclick = () => { if(typeof ctl !== "undefined") ctl.prev(); };
    const nextB = document.createElement("button");
    nextB.type = "button";
    nextB.textContent = ">|";
    nextB.onclick = () => { if(typeof ctl !== "undefined") ctl.next(); };
    nowBtns.append(pp, prevB, nextB);
  } else {
    nowLbl.textContent = "No song playing — pick a song below or load your own audio / MIDI file.";
  }
  nowRow.append(nowLbl, nowBtns);
  audioCard.append(nowRow);

  const actRow = document.createElement("div");
  actRow.className = "vp_along_btns";
  const addAct = (txt, fn, cls) => {
    const b = document.createElement("button");
    b.type = "button";
    if(cls) b.className = cls;
    b.textContent = txt;
    b.onclick = fn;
    actRow.append(b);
  };
  addAct("+ Play Audio File...", () => vpPickStageLocalAudio(), "on");
  addAct("Audio File -> Piano Notes...", () => vpPickAudioToMidi());
  addAct("Load .mid File...", () => vpPickMidi(false));
  addAct("Save Current .mid", () => vpExportCurrentMidi());
  audioCard.append(actRow);

  if(hasLoc && Array.isArray(loc.q) && loc.q.length){
    const ql = document.createElement("div");
    ql.className = "vp_loc_list";
    loc.q.slice(0, 40).forEach((t, idx) => {
      const r = document.createElement("div");
      const active = !!(loc.on && loc.i === idx);
      r.className = "vp_loc_row" + (active ? " on" : "");
      const nb = document.createElement("button");
      nb.type = "button";
      nb.className = "vp_loc_name";
      nb.textContent = (active ? "▶ " : "") + (t.name || t.file?.name || ("Track " + (idx + 1))) + (t.artists ? " — " + t.artists : "");
      nb.title = "Play in DayAmp background while you jam on Piano";
      nb.onclick = async () => {
        if(typeof locPlay === "function") await locPlay(idx);
        vpRenderSongsContent(hostEl, isStage);
      };
      const ra = document.createElement("span");
      ra.className = "vp_loc_acts";
      const playIt = document.createElement("button");
      playIt.type = "button";
      playIt.textContent = active ? "Playing" : "Play Audio";
      playIt.onclick = nb.onclick;
      ra.append(playIt);
      if(!t.isMidi && t.file && typeof midiTranscribeFile === "function"){
        const amtB = document.createElement("button");
        amtB.type = "button";
        amtB.textContent = "-> Piano";
        amtB.title = "Transcribe into falling piano notes";
        amtB.onclick = () => vpTranscribeLocalTrack(t);
        ra.append(amtB);
      }
      r.append(nb, ra);
      ql.append(r);
    });
    audioCard.append(ql);
  }
  hostEl.append(audioCard);

  const quickCard = document.createElement("div");
  quickCard.className = "vp_songs_card";
  const qHead = document.createElement("div");
  qHead.className = "vp_songs_card_h";
  qHead.textContent = "DayAmp Quick Songs & Built-in Sheets";
  const qList = document.createElement("div");
  qList.className = "vp_quick_list";
  VP_SHEETS.forEach(s => {
    const r = document.createElement("div");
    const active = vpSt.timeline?.title === s.name;
    r.className = "vp_quick_row" + (active ? " on" : "");
    const nb = document.createElement("button");
    nb.type = "button";
    nb.className = "vp_quick_name";
    nb.textContent = `${s.name} · ${s.bpm} BPM`;
    nb.onclick = () => {
      vpSt.recitalOn = false;
      vpClearRecitalTimer();
      midiStop();
      vpApplyTimeline(vpToTimeline(vpParseSheet(s.sheet), s.bpm, s.name), { statText:`${s.name} · ${s.bpm} BPM` });
      vpStartPlayback(0);
      vpSyncRecitalUi();
      if(s.name.includes("Golden Glow") && typeof glowSet === "function"){ glowSet(true); eggFound("STEP:glow"); }
      if(isStage){ vpSt.stageSongsOpen = false; vpSyncStagePopovers(); }
      else vpRenderSongsContent(hostEl, false);
    };
    const pb = document.createElement("button");
    pb.type = "button";
    pb.textContent = "Play";
    pb.onclick = nb.onclick;
    r.append(nb, pb);
    qList.append(r);
  });
  // Built-in 2600 Arp demo
  const r26 = document.createElement("div");
  r26.className = "vp_quick_row";
  const nb26 = document.createElement("button");
  nb26.type = "button";
  nb26.className = "vp_quick_name";
  nb26.textContent = "Secret 2600 Arp (Built-in MIDI)";
  nb26.onclick = () => {
    vpSt.recitalOn = false;
    vpClearRecitalTimer();
    const parsed = midiDemoParsed("2600");
    const smf = midiBuildSmf(MIDI_DEMOS.find(d => d.id === "2600") || MIDI_DEMOS[0]);
    vpApplyTimeline(parsed, { smf, filename:"secret-2600-arp.mid" });
    vpStartPlayback(0);
    vpSyncRecitalUi();
    eggFound("MIDI:2600");
    if(isStage){ vpSt.stageSongsOpen = false; vpSyncStagePopovers(); }
  };
  const pb26 = document.createElement("button");
  pb26.type = "button";
  pb26.textContent = "Play";
  pb26.onclick = nb26.onclick;
  r26.append(nb26, pb26);
  qList.append(r26);

  quickCard.append(qHead, qList);
  hostEl.append(quickCard);
}

function vpSwitchToStudio(){
  vpSt.open = true;
  if(vpSt.stageCleanup && bonusModalCleanup === vpSt.stageCleanup) bonusModalCleanup = null;
  vpSt.stageCleanup = null;
  vpSetStage(false);
}

function vpSetStage(v){
  const want = !!v;
  if(want === vpSt.stage) return;
  if(want && !vpSt.open){
    const sc = () => { if(vpSt.stage) vpSetStage(false); };
    vpSt.stageCleanup = sc;
    resetBonusCleanup(sc);
  }
  if(want && typeof partyStageOn === "function" && partyStageOn() && typeof partyStageSet === "function") partyStageSet(false);
  vpSt.stage = want;
  vpSt.stageSongsOpen = false;
  vpSt.stageOptsOpen = false;
  vpSt.stageExpanded = false;
  document.body.classList.toggle("vpstage", want);
  if(want){
    if(vpSt.studioRaf && typeof cancelAnimationFrame === "function") cancelAnimationFrame(vpSt.studioRaf);
    vpSt.studioRaf = 0;
    vpClearRollScrub();
    if($("#setupBody")?.querySelector?.("#vp_wrap")) $("#setupBody").innerHTML = "";
    if(typeof stage === "number" && stage) setStage(false);
    if(typeof fill === "boolean" && fill) setFill(false);
    if(!vpSt.cozyUser) vpSt.cozy = typeof phone !== "undefined" && !!phone;
    vpSt.wasWall = !!wall;
    if(!wall) $("#wall").prepend($("#mdc"), $("#mdo"));
    sizeViz(); bgRestore(); if(!viz && !mgb.on && !ph.on && !cyber.on) initViz();
    $("#setup").classList.remove("show");
    const compactExit = (typeof phone !== "undefined" && phone) || (typeof DEMO_RIDE_STATE === "object" && DEMO_RIDE_STATE?.active);
    const dcOn = vpDiscordIsOn();
    const layer = document.createElement("div");
    layer.id = "vp_stage_layer";
    layer.innerHTML = `<div class="vp_st_bar">
      <button id="vp_st_play" type="button" class="${midiPl.playing ? "on" : ""}" aria-pressed="${midiPl.playing ? "true" : "false"}">${midiPl.playing ? "Pause" : "Play"}</button>
      <button id="vp_st_songs" type="button" class="vp_songs_btn vp_st_sec" aria-expanded="false">Songs ▾</button>
      <button id="vp_st_title_btn" class="vp_st_title_btn" type="button" title="Browse or change song"><b id="vp_st_title"></b></button>
      <span id="vp_st_oled" class="vp_oled" aria-live="polite">Ready · Play or Disklavier</span>
      <button id="vp_st_next" type="button" class="vp_st_sec" title="Next recital piece">&gt;|</button>
      <button id="vp_st_recital" type="button" aria-pressed="${vpSt.recitalOn ? "true" : "false"}">${vpSt.recitalOn ? "Disklavier: ON" : "Disklavier"}</button>
      <select id="vp_st_patch" class="vp_st_sec" aria-label="Piano tone"></select>
      ${vpRenderBpmHtml("vp_st_bpm", "vp_st_bpm_reset", vpClampBpm(vpSt.bpm, vpSt.origBpm), true, "vp_st_sec")}
      ${typeof renderVolPillHtml === "function" ? renderVolPillHtml("vp_st_vol", { compact:true, cls:"vp_st_sec", label:"Piano stage master volume" }) : ""}
      <button id="vp_st_view" type="button" class="vp_st_sec">View: ${VP_VIEW_LABELS[vpSanitizeViewMode(vpSt.viewMode)]}</button>
      <button id="vp_st_bg" type="button" class="vp_st_sec">Backdrop</button>
      <button id="vp_st_opts" type="button" class="vp_st_sec" aria-expanded="false">Options ▾</button>
      <span class="vp_st_acts">
        <button id="vp_st_expand" type="button" class="vp_st_expand" aria-expanded="false" title="Expand Piano Stage controls">⋯</button>
        <button id="vp_st_discord" type="button" class="dv_tog_btn vp_st_discord${dcOn ? " on" : ""}" aria-pressed="${dcOn ? "true" : "false"}" title="Toggle live Discord Voice &amp; Spotlight Overlay">Discord</button>
        <button id="vp_st_studio" type="button">Studio</button>
        <button id="vp_st_exit" type="button" class="vp_st_exit">${compactExit ? "Exit Stage" : "Exit"}</button>
      </span>
      <div id="vp_st_scrub_row" class="vp_scrub_row">
        <span id="vp_st_t_cur" class="vp_time">00:00</span>
        <input id="vp_st_scrub" class="vp_scrub" type="range" min="0" max="1000" value="0" aria-label="Song timeline">
        <span id="vp_st_t_dur" class="vp_time">00:00</span>
      </div>
    </div>
    <div id="vp_st_songs_pop" class="vp_st_pop" hidden></div>
    <div id="vp_st_opts_pop" class="vp_st_pop vp_st_opts_pop" hidden>
      <div class="vp_st_pop_hd"><b>Piano Stage Options</b><button id="vp_st_opts_done" type="button">Done</button></div>
      <div class="vp_opt_sec"><span class="vp_opt_lbl">Practice &amp; Transport</span>
        <div class="vp_opt_row">
          <button id="vp_st_prac" type="button" aria-pressed="${vpSt.practice ? "true" : "false"}">${vpSt.practice ? "Practice: ON" : "Practice"}</button>
          <button id="vp_st_sus" type="button" aria-pressed="false">Sustain: OFF</button>
          <button id="vp_st_prev" type="button" title="Previous recital piece">|&lt; Prev</button>
          <button id="vp_st_stop" type="button">Stop</button>
          <button id="vp_st_shuf" type="button" aria-pressed="${vpSt.recitalShuffle ? "true" : "false"}">Shuffle: ${vpSt.recitalShuffle ? "ON" : "OFF"}</button>
        </div>
      </div>
      <div class="vp_opt_sec"><span class="vp_opt_lbl">Keyboard &amp; Tuning</span>
        <div class="vp_opt_row">
          <button id="vp_st_88" type="button"${vpSt.full88 ? ' class="on"' : ""} aria-pressed="${vpSt.full88 ? "true" : "false"}">88-Key</button>
          <button id="vp_st_range">${vpSt.cozy ? "3-Oct Cozy" : "61-Key Full"}</button>
          <button id="vp_st_lbl" type="button">Keys: ${vpSt.showLabels ? "ON" : "OFF"}</button>
          <button id="vp_st_tr_dn" type="button">Tr-</button><span id="vp_st_tr">${vpSt.transpose}</span><button id="vp_st_tr_up" type="button">Tr+</button>
        </div>
      </div>
      <div class="vp_opt_sec"><span class="vp_opt_lbl">Files &amp; Audio</span>
        <div class="vp_opt_row">
          <button id="vp_st_mid">Load .mid...</button>
          <button id="vp_st_amt" type="button">Audio -&gt; MIDI</button>
          <button id="vp_st_dl" type="button">Save .mid</button>
        </div>
      </div>
    </div>
    <canvas id="vp_st_roll"></canvas>
    <div id="vp_st_keys" class="vp_deck"></div>`;
    $("#wall").append(layer);
    if($("#vp_st_title")) $("#vp_st_title").textContent = vpSt.timeline?.title || "VirtualPiano Stage";
    const stPatch = $("#vp_st_patch");
    if(stPatch){
      MIDI_PATCHES.forEach((p, i) => {
        const o = document.createElement("option"); o.value = String(i); o.textContent = p; stPatch.append(o);
      });
      stPatch.value = String(vpSt.patch);
      stPatch.onchange = () => { vpSt.patch = Number(stPatch.value) | 0; midiPl.patch = vpSt.patch; stPatch.blur?.(); };
      stPatch.onkeydown = e => { if(e.key === "Escape"){ e.stopPropagation(); stPatch.blur?.(); } };
    }
    vpSt.stageLayer = layer;
    vpSt.colOf = vpBuildDeck($("#vp_st_keys"), m => vpNoteDown(m, true), m => vpNoteUp(m, true), vpDeckMode());
    vpSyncRangeUi();
    vpBindBpmInputs($("#vp_st_bpm"), $("#vp_st_bpm_reset"), $("#vp_st_bpm_dn"), $("#vp_st_bpm_up"));
    if(typeof wireVolPill === "function") wireVolPill(layer, "vp_st_vol");
    $("#vp_st_vol")?.classList?.add?.("vp_st_sec");
    if($("#vp_st_expand")){
      $("#vp_st_expand").onclick = () => {
        const b = layer.querySelector(".vp_st_bar");
        if(!b) return;
        vpSt.stageExpanded = b.classList.toggle("expanded");
        $("#vp_st_expand").setAttribute("aria-expanded", vpSt.stageExpanded ? "true" : "false");
        $("#vp_st_expand").classList.toggle("on", vpSt.stageExpanded);
        vpSyncStageBarHeight();
      };
    }
    if($("#vp_st_discord")) $("#vp_st_discord").onclick = vpToggleDiscordVoice;
    vpBindScrubSlider($("#vp_st_scrub"));
    vpBindRollScrub($("#vp_st_roll"));
    vpPracticeSync();
    vpAttachKeys();
    vpSyncSusBtns();
    vpSyncSustainedKeys();
    vpUpdateOled(0);
    vpSyncPlayBtns();
    vpSyncRecitalUi();
    vpSyncTimelineUi();
    vpSyncStagePopovers();
    vpSyncDiscordVoice(vpSt.timeline?.title || "Piano Stage", true);
    if($("#vp_st_prac")) $("#vp_st_prac").classList.toggle("on", !!vpSt.practice);
    const toggleSongsPop = () => {
      vpSt.stageSongsOpen = !vpSt.stageSongsOpen;
      if(vpSt.stageSongsOpen){
        vpSt.stageOptsOpen = false;
        vpRenderSongsContent($("#vp_st_songs_pop"), true);
      }
      vpSyncStagePopovers();
    };
    if($("#vp_st_songs")) $("#vp_st_songs").onclick = toggleSongsPop;
    if($("#vp_st_title_btn")) $("#vp_st_title_btn").onclick = toggleSongsPop;
    if($("#vp_st_opts")) $("#vp_st_opts").onclick = () => {
      vpSt.stageOptsOpen = !vpSt.stageOptsOpen;
      if(vpSt.stageOptsOpen) vpSt.stageSongsOpen = false;
      vpSyncStagePopovers();
    };
    if($("#vp_st_opts_done")) $("#vp_st_opts_done").onclick = () => { vpSt.stageOptsOpen = false; vpSyncStagePopovers(); };
    $("#vp_st_play").onclick = vpTransportToggle;
    if($("#vp_st_stop")) $("#vp_st_stop").onclick = vpTransportStop;
    if($("#vp_st_prev")) $("#vp_st_prev").onclick = () => vpRecitalStep(-1, false).catch(e => vpHandleRecitalErr(e, "Disklavier error: "));
    if($("#vp_st_next")) $("#vp_st_next").onclick = () => vpRecitalStep(1, false).catch(e => vpHandleRecitalErr(e, "Disklavier error: "));
    if($("#vp_st_recital")){
      $("#vp_st_recital").onclick = () => {
        if(vpSt.recitalOn){
          vpSt.recitalOn = false;
          vpClearRecitalTimer();
          vpSyncRecitalUi();
          flash("Disklavier continuous recital OFF");
        } else {
          vpStartRecital().catch(e => vpHandleRecitalErr(e, "Disklavier error: "));
        }
      };
    }
    if($("#vp_st_shuf")){
      $("#vp_st_shuf").onclick = () => {
        vpSt.recitalShuffle = !vpSt.recitalShuffle;
        if(vpSt.recitalOn) vpBuildRecitalQueue({ shuffle:vpSt.recitalShuffle }).catch(() => {});
        vpSyncRecitalUi();
      };
    }
    if($("#vp_st_view")) $("#vp_st_view").onclick = () => vpSetViewMode("next");
    if($("#vp_st_bg")){
      $("#vp_st_bg").onclick = () => {
        if(typeof stepBackdrop === "function"){
          stepBackdrop(1, { source:"stage" }).catch(() => {});
        }
      };
    }
    layer.addEventListener("pointerdown", e => {
      if((vpSt.stageSongsOpen || vpSt.stageOptsOpen) && !e.target?.closest?.("#vp_st_songs_pop, #vp_st_opts_pop, #vp_st_songs, #vp_st_title_btn, #vp_st_opts")){
        vpSt.stageSongsOpen = false;
        vpSt.stageOptsOpen = false;
        vpSyncStagePopovers();
      }
    });
    $("#vp_st_prac").onclick = () => {
      vpSt.practice = !vpSt.practice;
      if(vpSt.practice){
        vpClearRecitalTimer();
        midiPause();
        vpSyncPlayBtns();
        const cur = typeof midiPosSec === "function" ? midiPosSec() : 0;
        const dur = vpSt.timeline?.dur || 0;
        vpSt.pracIdx = (dur > 0 && cur >= dur - 0.05) ? 0 : vpPracIndexForTime(vpSt.timeline, cur);
      }
      vpPracticeSync();
      vpSyncTimelineUi();
      $("#vp_st_prac").textContent = vpSt.practice ? "Practice: ON" : "Practice";
      $("#vp_st_prac").classList.toggle("on", vpSt.practice);
      $("#vp_st_prac").setAttribute?.("aria-pressed", vpSt.practice ? "true" : "false");
      if($("#vp_st_oled")) $("#vp_st_oled").textContent = vpSt.practice ? "Practice · Play highlighted keys" : "Free play";
      if(typeof flash === "function") flash(vpSt.practice ? "Practice ON — press highlighted keys to step forward" : "Practice OFF");
    };
    $("#vp_st_sus").onclick = () => {
      vpSt.sustain = !vpSt.sustain;
      vpApplySustain();
    };
    $("#vp_st_88").onclick = () => {
      vpSt.cozyUser = true;
      vpSt.full88 = !vpSt.full88;
      if(vpSt.full88) vpSt.cozy = false;
      vpRebuildActiveDeck();
    };
    $("#vp_st_range").onclick = () => {
      vpSt.cozyUser = true;
      vpSt.full88 = false;
      vpSt.cozy = !vpSt.cozy;
      vpRebuildActiveDeck();
    };
    if($("#vp_st_lbl")) $("#vp_st_lbl").onclick = () => {
      vpSt.showLabels = !vpSt.showLabels;
      $("#vp_st_lbl").textContent = "Keys: " + (vpSt.showLabels ? "ON" : "OFF");
      vpRebuildActiveDeck();
    };
    if($("#vp_st_tr_dn")) $("#vp_st_tr_dn").onclick = () => { vpSt.transpose = Math.max(-12, vpSt.transpose - 1); if($("#vp_st_tr")) $("#vp_st_tr").textContent = String(vpSt.transpose); };
    if($("#vp_st_tr_up")) $("#vp_st_tr_up").onclick = () => { vpSt.transpose = Math.min(12, vpSt.transpose + 1); if($("#vp_st_tr")) $("#vp_st_tr").textContent = String(vpSt.transpose); };
    $("#vp_st_mid").onclick = () => vpPickMidi(false);
    if($("#vp_st_amt")) $("#vp_st_amt").onclick = () => vpPickAudioToMidi();
    if($("#vp_st_dl")) $("#vp_st_dl").onclick = () => vpExportCurrentMidi();
    $("#vp_st_studio").onclick = vpSwitchToStudio;
    $("#vp_st_exit").onclick = () => vpSetStage(false);

    const drawStage = () => {
      if(!vpSt.stage || !$("#vp_st_roll")){ vpSt.raf = 0; return; }
      vpDrawRoll($("#vp_st_roll"), vpSt.colOf);
      if(!vpSt.scrubbing) vpSyncTimelineUi();
      vpSt.raf = requestAnimationFrame(drawStage);
    };
    if(vpSt.raf && typeof cancelAnimationFrame === "function") cancelAnimationFrame(vpSt.raf);
    vpSt.raf = requestAnimationFrame(drawStage);
    flash("Disklavier Piano Stage · Songs ▾ to play along, QWERTY keys, Space = Sustain, Esc to exit");
  } else {
    if(vpSt.raf && typeof cancelAnimationFrame === "function") cancelAnimationFrame(vpSt.raf);
    vpSt.raf = 0;
    vpClearRollScrub();
    vpClearDeckPointers();
    if(vpSt.heldCodes?.size) vpSt.heldCodes.clear();
    if(vpSt.stageLayer){ vpSt.stageLayer.remove(); vpSt.stageLayer = null; }
    if(!vpSt.wasWall && !wall) $("#vizhole").prepend($("#mdc"), $("#mdo"));
    sizeViz();
    if(vpSt.open){
      vpSt.stageCleanup = null;
      virtualPianoOpen(true);
    } else {
      if(vpSt.stageCleanup && bonusModalCleanup === vpSt.stageCleanup) bonusModalCleanup = null;
      vpSt.stageCleanup = null;
      vpClearRecitalTimer();
      vpSt.recitalOn = false;
      vpSt.playSeq++;
      vpSyncAutoPedal(false);
      if(vpSt.oledTimer){ clearTimeout(vpSt.oledTimer); vpSt.oledTimer = 0; }
      vpSt.hammers.clear();
      for(const tid of vpSt.autoTok.values()) clearTimeout(tid);
      vpSt.autoTok.clear();
      vpSt.active.clear();
      vpSt.sustain = false;
      vpSt.spaceHeld = false;
      vpApplySustain();
      midiStop();
      if(typeof midiReleaseAll === "function") midiReleaseAll();
      vpUnbindWebMidi();
      vpDetachKeys();
    }
  }
}

addEventListener("keydown", e => {
  if(!vpSt.stage || e.key !== "Escape" || (typeof DEMO_RIDE_STATE === "object" && DEMO_RIDE_STATE.active) || $("#menu")?.style?.display === "block" || (typeof tips === "object" && tips?.on)) return;
  const popOpen = !!(vpSt.stageSongsOpen || vpSt.stageOptsOpen);
  if(vpIsTypingTarget(e.target) && !popOpen) return;
  e.preventDefault(); e.stopImmediatePropagation();
  if(popOpen){
    if(vpIsTypingTarget(e.target)) e.target.blur?.();
    vpSt.stageSongsOpen = false;
    vpSt.stageOptsOpen = false;
    vpSyncStagePopovers();
    return;
  }
  vpSetStage(false);
}, true);

async function vpLoadMidiFromLib(id){
  if(typeof midiLibLoad !== "function") return;
  try{
    const loaded = await midiLibLoad(id);
    const label = loaded.entry?.name || loaded.parsed?.title || "Library MIDI";
    vpSt.recitalOn = false;
    vpClearRecitalTimer();
    vpApplyTimeline(loaded.parsed, { smf:loaded.bytes, filename:label, uid:"lib:" + id });
    midiCheckEgg(label, loaded.parsed);
    vpStartPlayback(0);
    vpSyncRecitalUi();
    if(vpSt.stage && vpSt.stageSongsOpen){
      vpSt.stageSongsOpen = false;
      vpSyncStagePopovers();
    }
    flash("Playing MIDI: " + (loaded.parsed.title || label), true);
  }catch(e){
    if($("#vp_lib_msg")) $("#vp_lib_msg").textContent = "Load failed: " + (e?.message || "corrupt MIDI");
    if($("#vp_st_lib_msg")) $("#vp_st_lib_msg").textContent = "Load failed: " + (e?.message || "corrupt MIDI");
    flash("MIDI load failed: " + (e?.message || "corrupt entry"), true);
  }
}

async function vpRenderPdBrowser(opts = {}){
  const stage = !!opts.stage;
  const tok = ++vpSt.pdTok;
  const listEl = stage ? $("#vp_st_pd_list") : $("#vp_pd_list");
  const countEl = stage ? $("#vp_st_pd_count") : $("#vp_pd_count");
  const noticeEl = stage ? null : $("#vp_pd_notice");
  const pillSel = stage ? "#vp_st_pd_pills button[data-pdlane]" : "#vp_pd_pills button[data-pdlane]";
  if(listEl && !listEl.children.length){
    listEl.textContent = "";
    const loading = document.createElement("div");
    loading.className = "vp_lib_empty";
    loading.textContent = "Loading curated public-domain MIDI pack...";
    listEl.append(loading);
  }
  const pack = await vpLoadPdPack();
  if(tok !== vpSt.pdTok) return;
  const all = vpBuildCatalog([], pack);
  const filtered = vpFilterCatalog(all, {
    lane:vpSt.pdLane,
    search:vpSt.pdSearch,
    includeUser:false
  });
  if(countEl){
    countEl.textContent = `${filtered.length}/${all.length} pieces (${pack ? "36 verified PD/CC0 + 3 originals" : "3 originals"})`;
  }
  if(noticeEl){
    noticeEl.textContent = pack
      ? `${pack.noticeSummary} ${pack.rightsNotice} Source commit: ${pack.sourceCommit}. Full attributions in vendor/pd-piano-pack.NOTICE.txt.`
      : "Built-in original DayAmp piano pieces. Curated public-domain pack unavailable in this minimal build.";
  }
  document.querySelectorAll(pillSel).forEach(btn => {
    btn.classList?.toggle?.("on", btn.dataset.pdlane === vpSt.pdLane);
  });
  if(!listEl) return;
  listEl.textContent = "";
  if(!filtered.length){
    const empty = document.createElement("div");
    empty.className = "vp_lib_empty";
    empty.textContent = vpSt.pdLane === "favs"
      ? "No favorite pieces yet. Click the star next to any piece."
      : "No repertoire pieces match that filter.";
    listEl.append(empty);
    return;
  }
  for(const item of filtered){
    const row = document.createElement("div");
    row.className = "vp_pd_row" + (vpSt.recitalUid === item.uid ? " on" : "");
    row.dataset.uid = item.uid;

    const favBtn = document.createElement("button");
    favBtn.type = "button";
    favBtn.className = "vp_fav_btn" + (item.fav ? " on" : "");
    favBtn.textContent = item.fav ? "★" : "☆";
    favBtn.setAttribute("aria-label", item.fav ? "Remove favorite" : "Add favorite");
    favBtn.title = item.fav ? "Unfavorite" : "Favorite";
    favBtn.onclick = async () => {
      await vpToggleFav(item.uid, item);
      await vpRenderPdBrowser(opts);
    };

    const info = document.createElement("div");
    info.className = "vp_pd_info";

    const ttlBtn = document.createElement("button");
    ttlBtn.type = "button";
    ttlBtn.className = "vp_pd_title";
    ttlBtn.textContent = item.title;
    ttlBtn.title = "Play " + item.title;
    ttlBtn.onclick = () => {
      vpClearRecitalTimer();
      const gen = vpSt.recitalGen;
      const seq = ++vpSt.playSeq;
      vpSt.recitalOn = true;
      vpSyncRecitalUi();
      if(stage && vpSt.stageSongsOpen){
        vpSt.stageSongsOpen = false;
        vpSyncStagePopovers();
      }
      let expectedGen = gen, expectedSeq = seq;
      vpBuildRecitalQueue({ lane:vpSt.pdLane, search:vpSt.pdSearch, includeUser:false, recitalGen:gen })
        .then(queue => {
          if(gen !== vpSt.recitalGen || seq !== vpSt.playSeq || (!vpSt.open && !vpSt.stage)) return null;
          vpSt.recitalQueue = queue;
          const i = queue.findIndex(x => x.uid === item.uid);
          vpSt.recitalIdx = i >= 0 ? i : 0;
          expectedGen = vpSt.recitalGen + 1;
          expectedSeq = vpSt.playSeq + 1;
          return vpPlayCatalogItem(item);
        }).catch(e => {
          if(expectedGen !== vpSt.recitalGen || expectedSeq !== vpSt.playSeq || (!vpSt.open && !vpSt.stage)) return;
          vpHandleRecitalErr(e, "MIDI load failed: ");
        });
    };

    const meta = document.createElement("div");
    meta.className = "vp_pd_meta";
    const yearStr = item.year ? ` (${item.year})` : "";
    const pedStr = item.hasPedal ? " · CC64" : "";
    meta.textContent = `${item.id} · ${item.composer}${yearStr} · ${vpFmtTime(item.durSec)} · ${item.bpm} BPM${pedStr}`;

    const badges = document.createElement("span");
    badges.className = "vp_pd_badges";
    const licBadge = document.createElement("span");
    licBadge.className = "vp_badge";
    licBadge.textContent = item.badge;
    badges.append(licBadge);
    if(item.performanceNote){
      const perfBadge = document.createElement("span");
      perfBadge.className = "vp_badge vp_badge_warn";
      perfBadge.textContent = ((item.sourceKind && item.sourceKind.includes("live_performance")) || /2007/i.test(item.performanceNote))
        ? "2007 Live"
        : item.performanceNote;
      perfBadge.title = item.performanceNote;
      badges.append(perfBadge);
    }

    info.append(ttlBtn, meta);

    const playBtn = document.createElement("button");
    playBtn.type = "button";
    playBtn.className = "vp_pd_play";
    playBtn.textContent = "Play";
    playBtn.onclick = ttlBtn.onclick;

    row.append(favBtn, info, badges, playBtn);
    listEl.append(row);
  }
}

function vpSyncEngineStat(){
  const el = $("#vp_eng_stat");
  if(!el || typeof midiEngineStats !== "function") return;
  const s = midiEngineStats();
  const txt = `Voices ${s.activeVoices}/${s.maxVoices} · Peak ${s.peakVoices}${s.droppedStale ? ` · Skip ${s.droppedStale}` : ""}${s.burstCapped ? ` · Cap ${s.burstCapped}` : ""} · ${s.limiterOn ? "Guard ON" : "Clean"}`;
  if(el.textContent !== txt) el.textContent = txt;
}

function vpHandleWebMidiMsg(ev){
  const d = ev?.data;
  if(!d || d.length < 2) return;
  const st = d[0] & 0xf0;
  const ch = d[0] & 0x0f;
  const note = d[1] & 0x7f;
  const val = d.length > 2 ? (d[2] & 0x7f) : 0;
  if(st === 0x90 && val > 0){
    const vel = Math.max(0.08, val / 127);
    if(ch === 9){
      if(typeof midiDrum === "function") midiDrum(note, vel);
    } else {
      vpNoteDown(note, true, vel);
    }
  } else if(st === 0x80 || (st === 0x90 && val === 0)){
    if(ch !== 9) vpNoteUp(note, true);
  } else if(st === 0xb0){
    if(note === 64){
      vpSt.sustain = val >= 64;
      vpApplySustain();
    } else if(note === 120 || note === 123){
      if(typeof midiReleaseAll === "function") midiReleaseAll();
      vpSt.active.clear();
      document.querySelectorAll(".vp_k.on,.vp_k.sus").forEach(el => el.classList.remove("on", "sus"));
      vpUpdateOled(0);
    }
  }
}

function vpBindWebMidiInputs(access){
  if(!access) return;
  for(const inp of vpSt.midiInputsBound || []){
    try{ inp.onmidimessage = null; }catch{}
  }
  vpSt.midiInputsBound = [];
  if(access.inputs && typeof access.inputs.values === "function"){
    for(const inp of access.inputs.values()){
      try{
        inp.onmidimessage = vpHandleWebMidiMsg;
        vpSt.midiInputsBound.push(inp);
      }catch{}
    }
  }
  const btn = $("#vp_midi_in");
  if(btn){
    const n = vpSt.midiInputsBound.length;
    btn.classList.add("on");
    btn.setAttribute("aria-pressed", "true");
    btn.textContent = n ? `MIDI In: ${n} dev` : "MIDI In: Ready (0)";
  }
}

function vpUnbindWebMidi(){
  for(const inp of vpSt.midiInputsBound || []){
    try{ inp.onmidimessage = null; }catch{}
  }
  vpSt.midiInputsBound = [];
  if(vpSt.midiAccess){
    try{ vpSt.midiAccess.onstatechange = null; }catch{}
    vpSt.midiAccess = null;
  }
  const btn = $("#vp_midi_in");
  if(btn){
    btn.classList.remove("on");
    btn.setAttribute("aria-pressed", "false");
    btn.textContent = "MIDI In: OFF";
  }
}

async function vpToggleWebMidi(){
  if(vpSt.midiAccess){
    vpUnbindWebMidi();
    flash("External Web MIDI input disconnected");
    return false;
  }
  if(typeof navigator === "undefined" || typeof navigator.requestMIDIAccess !== "function"){
    const btn = $("#vp_midi_in");
    if(btn) btn.title = "Web MIDI unavailable in this browser";
    flash("Web MIDI unavailable in this browser — use Chromium or QWERTY/touch", true);
    return false;
  }
  try{
    const access = await navigator.requestMIDIAccess({ sysex:false });
    vpSt.midiAccess = access;
    access.onstatechange = () => vpBindWebMidiInputs(access);
    vpBindWebMidiInputs(access);
    flash(`Web MIDI active · ${vpSt.midiInputsBound.length} input(s) bound`);
    return true;
  }catch(e){
    vpUnbindWebMidi();
    flash("Web MIDI permission denied or unavailable", true);
    return false;
  }
}

function vpBindEngineControls(){
  if(typeof midiGetTone !== "function" || typeof midiSetTone !== "function") return;
  const t = midiGetTone();
  const vc = $("#vp_vel_curve"), rm = $("#vp_room"), lid = $("#vp_lid"), dmp = $("#vp_damp"), wid = $("#vp_width");
  const syncNums = cur => {
    if($("#vp_lid_v")) $("#vp_lid_v").textContent = Math.round((cur.lid ?? 0.8) * 100) + "%";
    if($("#vp_damp_v")) $("#vp_damp_v").textContent = Math.round((cur.damperRes ?? 0.65) * 100) + "%";
    if($("#vp_width_v")) $("#vp_width_v").textContent = Math.round((cur.stereoWidth ?? 0.78) * 100) + "%";
  };
  if(vc){ vc.value = t.velCurve; vc.onchange = () => { midiSetTone({ velCurve:vc.value }); }; }
  if(rm){ rm.value = t.room; rm.onchange = () => { midiSetTone({ room:rm.value }); }; }
  if(lid){
    lid.value = String(Math.round((t.lid ?? 0.8) * 100));
    lid.oninput = () => syncNums(midiSetTone({ lid:Number(lid.value) / 100 }));
  }
  if(dmp){
    dmp.value = String(Math.round((t.damperRes ?? 0.65) * 100));
    dmp.oninput = () => syncNums(midiSetTone({ damperRes:Number(dmp.value) / 100 }));
  }
  if(wid){
    wid.value = String(Math.round((t.stereoWidth ?? 0.78) * 100));
    wid.oninput = () => syncNums(midiSetTone({ stereoWidth:Number(wid.value) / 100 }));
  }
  const drBtn = $("#vp_drums");
  if(drBtn && typeof midiSetDrums === "function"){
    const syncDr = on => {
      drBtn.textContent = on ? "Drums: ON" : "Drums: OFF";
      drBtn.classList?.toggle?.("on", !!on);
      drBtn.setAttribute?.("aria-pressed", on ? "true" : "false");
    };
    syncDr(typeof midiPl === "object" ? !!midiPl.drumsEnabled : true);
    drBtn.onclick = () => {
      const next = midiSetDrums(!(typeof midiPl === "object" && midiPl.drumsEnabled));
      syncDr(next);
      vpSyncEngineStat();
    };
  }
  const panBtn = $("#vp_panic");
  if(panBtn){
    panBtn.onclick = () => {
      vpClearRecitalTimer();
      if(typeof midiPl === "object" && midiPl.playing && typeof midiPause === "function") midiPause();
      if(typeof midiReleaseAll === "function") midiReleaseAll();
      for(const tid of vpSt.autoTok.values()) clearTimeout(tid);
      vpSt.autoTok.clear();
      vpSt.active.clear();
      vpSt.hammers.clear();
      vpSt.sustain = false;
      vpSt.spaceHeld = false;
      vpSt.autoPedal = false;
      vpSt.autoSus.clear();
      vpApplySustain();
      vpSyncPlayBtns();
      if(vpSt.keyEls?.size){
        for(const el of vpSt.keyEls.values()) el.classList?.remove?.("on", "sus");
      }
      if(typeof document !== "undefined"){
        document.querySelectorAll(".vp_k.on,.vp_k.sus").forEach(el => el.classList.remove("on", "sus"));
      }
      vpUpdateOled(0);
      vpSyncEngineStat();
      flash("All MIDI voices silenced (Panic)");
    };
  }
  const midInBtn = $("#vp_midi_in");
  if(midInBtn){
    if(vpSt.midiAccess) vpBindWebMidiInputs(vpSt.midiAccess);
    midInBtn.onclick = () => { vpToggleWebMidi(); };
  }
  syncNums(t);
  vpSyncEngineStat();
}

async function vpRenderMidiLibrary(opts = {}){
  const stage = !!opts.stage;
  const tok = ++vpSt.libTok;
  const items = typeof midiLibList === "function" ? await midiLibList() : [];
  if(tok !== vpSt.libTok) return;
  vpSt.libCount = items.length;
  const tog = $("#vp_lib_tog");
  if(tog) tog.textContent = `MIDI Library (${items.length})`;
  const qSel = stage ? "#vp_st_lib_quota" : "#vp_lib_quota";
  const lSel = stage ? "#vp_st_lib_list" : "#vp_lib_list";
  const mSel = stage ? "#vp_st_lib_msg" : "#vp_lib_msg";
  const quota = $(qSel);
  if(quota){
    const totalKb = Math.round(items.reduce((s, it) => s + (it.bytes || 0), 0) / 1024);
    quota.textContent = `${items.length}/64 files · ${totalKb} KB (local browser only)`;
  }
  const listEl = $(lSel);
  if(!listEl){
    if(!stage && vpSt.stage && $("#vp_st_lib_list")) return vpRenderMidiLibrary({ stage:true });
    return;
  }
  listEl.textContent = "";
  if(!items.length){
    const empty = document.createElement("div");
    empty.className = "vp_lib_empty";
    empty.textContent = "No saved .mid files yet. Load any .mid or click + Add .mid to store locally.";
    listEl.append(empty);
    if(!stage && vpSt.stage && $("#vp_st_lib_list")) vpRenderMidiLibrary({ stage:true }).catch(() => {});
    return;
  }
  const q = String(vpSt.libSearch || "").trim().toLowerCase();
  const filtered = items.filter(it => {
    if(vpSt.libFavOnly && !it.fav) return false;
    if(q && !`${it.name} ${it.title}`.toLowerCase().includes(q)) return false;
    return true;
  });
  if(!filtered.length){
    const empty = document.createElement("div");
    empty.className = "vp_lib_empty";
    empty.textContent = "No saved MIDIs match current filter.";
    listEl.append(empty);
    if(!stage && vpSt.stage && $("#vp_st_lib_list")) vpRenderMidiLibrary({ stage:true }).catch(() => {});
    return;
  }
  for(const item of filtered){
    const row = document.createElement("div");
    row.className = "vp_lib_row";
    row.dataset.id = item.id;

    if(vpSt.libRenamingId === item.id){
      const inp = document.createElement("input");
      inp.type = "text";
      inp.maxLength = 80;
      inp.className = "vp_lib_ren_in";
      inp.value = item.name;
      inp.setAttribute("aria-label", "Rename MIDI file");
      const saveBtn = document.createElement("button");
      saveBtn.type = "button";
      saveBtn.textContent = "Save";
      const cancelBtn = document.createElement("button");
      cancelBtn.type = "button";
      cancelBtn.textContent = "Cancel";
      const doSave = async () => {
        try{
          await midiLibRename(item.id, inp.value);
          vpSt.libRenamingId = "";
          if($(mSel)) $(mSel).textContent = "";
          await vpRenderMidiLibrary({ stage });
        }catch(e){
          if($(mSel)) $(mSel).textContent = "Rename failed: " + (e?.message || "invalid name");
        }
      };
      saveBtn.onclick = doSave;
      cancelBtn.onclick = () => { vpSt.libRenamingId = ""; vpRenderMidiLibrary({ stage }); };
      inp.onkeydown = e => {
        if(e.key === "Enter"){ e.preventDefault(); doSave(); }
        else if(e.key === "Escape"){ e.stopPropagation(); vpSt.libRenamingId = ""; vpRenderMidiLibrary({ stage }); }
      };
      row.append(inp, saveBtn, cancelBtn);
      listEl.append(row);
      continue;
    }

    const favBtn = document.createElement("button");
    favBtn.type = "button";
    favBtn.className = "vp_fav_btn" + (item.fav ? " on" : "");
    favBtn.textContent = item.fav ? "★" : "☆";
    favBtn.setAttribute("aria-label", item.fav ? "Remove favorite" : "Add favorite");
    favBtn.onclick = async () => {
      if(typeof midiLibToggleFav === "function") await midiLibToggleFav(item.id).catch(() => null);
      await vpRenderMidiLibrary({ stage });
    };

    const mainBtn = document.createElement("button");
    mainBtn.type = "button";
    mainBtn.className = "vp_lib_name";
    mainBtn.textContent = item.name;
    mainBtn.title = "Play " + item.name;
    mainBtn.onclick = () => vpLoadMidiFromLib(item.id);

    const meta = document.createElement("span");
    meta.className = "vp_lib_meta";
    meta.textContent = `${item.bpm} BPM · ${item.notes}n · ${vpFmtTime(item.dur)}`;

    const acts = document.createElement("span");
    acts.className = "vp_lib_acts";

    const loadBtn = document.createElement("button");
    loadBtn.type = "button";
    loadBtn.textContent = "Load";
    loadBtn.onclick = () => vpLoadMidiFromLib(item.id);

    const renBtn = document.createElement("button");
    renBtn.type = "button";
    renBtn.textContent = "Rename";
    renBtn.onclick = () => { vpSt.libRenamingId = item.id; vpRenderMidiLibrary({ stage }); };

    const expBtn = document.createElement("button");
    expBtn.type = "button";
    expBtn.textContent = "Export";
    expBtn.onclick = () => midiLibExport(item.id).catch(e => {
      if($(mSel)) $(mSel).textContent = "Export failed: " + (e?.message || "error");
    });

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.textContent = "Delete";
    delBtn.onclick = async () => {
      try{
        if(typeof midiLibDelete !== "function") throw new Error("storage unavailable");
        await midiLibDelete(item.id);
        if(vpSt.libRenamingId === item.id) vpSt.libRenamingId = "";
        if($(mSel)) $(mSel).textContent = "";
        await vpRenderMidiLibrary({ stage });
      }catch(e){
        if($(mSel)) $(mSel).textContent = "Delete failed: " + (e?.message || "storage error");
        flash("MIDI delete failed: " + (e?.message || "storage error"), true);
      }
    };

    acts.append(loadBtn, renBtn, expBtn, delBtn);
    row.append(favBtn, mainBtn, meta, acts);
    listEl.append(row);
  }
  if(!stage && vpSt.stage && $("#vp_st_lib_list")) vpRenderMidiLibrary({ stage:true }).catch(() => {});
}

function virtualPianoOpen(fromStage = false){
  if(fromStage){
    if(vpSt.studioRaf && typeof cancelAnimationFrame === "function") cancelAnimationFrame(vpSt.studioRaf);
    vpSt.studioRaf = 0;
    bonusModalCleanup = null;
  } else {
    resetBonusCleanup(null);
  }
  eggFound("SRCH:virtualpiano");
  vpSt.open = true;
  if(!vpSt.cozyUser) vpSt.cozy = typeof phone !== "undefined" && !!phone;
  if(!vpSt.timeline){
    const s0 = VP_SHEETS[0];
    vpSt.timeline = vpToTimeline(vpParseSheet(s0.sheet), s0.bpm, s0.name);
    vpSt.origBpm = vpClampBpm(s0.bpm, 120);
    vpSt.bpm = vpSt.origBpm;
    vpSt.tempo = typeof midiSetTempo === "function" ? midiSetTempo(1.0) : 1.0;
  } else if(!fromStage){
    vpSt.origBpm = vpClampBpm(vpSt.timeline.bpm, vpSt.origBpm || 120);
    vpSt.bpm = vpClampBpm(vpSt.bpm, vpSt.origBpm);
  }
  const rawSheetIdx = VP_SHEETS.findIndex(s => s.name === vpSt.timeline?.title);

  const dcOn = vpDiscordIsOn();
  $("#setup .h").textContent = "DayAmp Disklavier & Piano Studio";
  $("#setupBody").innerHTML = `<div id="vp_wrap" class="vp_wrap${vpSt.mobMoreOpen ? " vp_mob_expanded" : ""}">
    <div class="vp_row_hd vp_row_main">
      <button id="vp_songs_tog" type="button" class="vp_songs_btn${vpSt.songsOpen ? " on" : ""}" aria-expanded="${vpSt.songsOpen ? "true" : "false"}">Songs ▾</button>
      <select id="vp_sheet_sel" class="vp_mob_sec" style="margin:0;width:auto;padding:3px 6px" aria-label="Quick songs"></select>
      <button id="vp_prev" type="button" class="vp_mob_sec" title="Previous recital piece">|&lt;</button>
      <button id="vp_play" type="button" class="on" aria-pressed="${midiPl.playing ? "true" : "false"}">${midiPl.playing ? "Pause" : "Auto-Play"}</button>
      <button id="vp_next" type="button" class="vp_mob_sec" title="Next recital piece">&gt;|</button>
      <button id="vp_recital" type="button"${vpSt.recitalOn ? ' class="on"' : ""} aria-pressed="${vpSt.recitalOn ? "true" : "false"}">${vpSt.recitalOn ? "Disklavier: ON" : "Disklavier"}</button>
      <button id="vp_prac" type="button" class="vp_mob_sec${vpSt.practice ? " on" : ""}" aria-pressed="${vpSt.practice ? "true" : "false"}">Practice</button>
      <span class="vp_hd_right">
        <button id="vp_mob_more" type="button" class="vp_mob_more${vpSt.mobMoreOpen ? " on" : ""}" aria-expanded="${vpSt.mobMoreOpen ? "true" : "false"}" title="Toggle extra Piano Studio controls">⋯</button>
        <button id="vp_discord_btn" type="button" class="dv_tog_btn${dcOn ? " on" : ""}" aria-pressed="${dcOn ? "true" : "false"}" title="Toggle live Discord Voice &amp; Spotlight Overlay">Discord</button>
        <button id="vp_stage" type="button" class="pg_stage_btn" style="font-weight:bold">STAGE</button>
      </span>
    </div>
    <div class="vp_row_hd vp_row_sub" style="font-size:11px;gap:4px">
      <label class="vp_mob_sec">Tone <select id="vp_patch" style="margin:0;width:auto;max-width:112px;padding:2px 4px"></select></label>
      <span id="vp_oled" class="vp_oled" aria-live="polite" style="flex:1 1 76px;min-width:72px">Ready · Play or Disklavier</span>
      ${vpRenderBpmHtml("vp_bpm", "vp_bpm_reset", vpClampBpm(vpSt.bpm, vpSt.origBpm), true, "vp_mob_sec")}
      ${typeof renderVolPillHtml === "function" ? renderVolPillHtml("vp_vol", { compact:true, cls:"vp_mob_sec", label:"Piano Studio master volume" }) : ""}
      <button id="vp_opts_tog" type="button" class="${vpSt.optsOpen ? "on" : ""}" aria-expanded="${vpSt.optsOpen ? "true" : "false"}">Options ▾</button>
      <button id="vp_eng_tog" type="button" class="vp_mob_sec${vpSt.engOpen ? " on" : ""}" aria-expanded="${vpSt.engOpen ? "true" : "false"}">Engine ▾</button>
      <button id="vp_drawer_tog" type="button" class="vp_mob_sec${vpSt.songsDrawerOpen ? " on" : ""}" aria-expanded="${vpSt.songsDrawerOpen ? "true" : "false"}" title="Library &amp; MIDI files">MIDI ▾</button>
    </div>
    <div id="vp_songs_box" class="vp_songs_box"${vpSt.songsOpen ? "" : " hidden"}></div>
    <div id="vp_opts_box" class="vp_opts_box"${vpSt.optsOpen ? "" : " hidden"}>
      <button id="vp_view" type="button">View: ${VP_VIEW_LABELS[vpSanitizeViewMode(vpSt.viewMode)]}</button>
      <button id="vp_sus" type="button" aria-pressed="false">Sustain: OFF</button>
      <button id="vp_88" type="button"${vpSt.full88 ? ' class="on"' : ""} aria-pressed="${vpSt.full88 ? "true" : "false"}">88-Key</button>
      <button id="vp_range" type="button">${vpSt.cozy ? "3-Oct Cozy" : "61-Key Full"}</button>
      <span class="vp_tr_grp"><button id="vp_tr_dn" type="button">Tr-</button><span id="vp_tr">${vpSt.transpose}</span><button id="vp_tr_up" type="button">Tr+</button></span>
      <button id="vp_lbl" type="button" aria-pressed="${vpSt.showLabels ? "true" : "false"}">Keys: ${vpSt.showLabels ? "ON" : "OFF"}</button>
      <button id="vp_dl" type="button">Save .mid</button>
      <button id="vp_sheet_tog" type="button">Edit Sheet ▾</button>
    </div>
    <div id="vp_eng_box" class="vp_eng_box"${vpSt.engOpen ? "" : " hidden"}>
      <label>Velocity <select id="vp_vel_curve"><option value="concert">Concert Dynamic</option><option value="medium">Balanced</option><option value="soft">Soft Touch</option></select></label>
      <label>Room <select id="vp_room"><option value="dry">Dry Studio</option><option value="parlor">Warm Parlor</option><option value="hall">Concert Hall</option></select></label>
      <label>Lid <input id="vp_lid" type="range" min="0" max="100" value="80"><span id="vp_lid_v">80%</span></label>
      <label>Damper Res <input id="vp_damp" type="range" min="0" max="100" value="65"><span id="vp_damp_v">65%</span></label>
      <label>Stereo Width <input id="vp_width" type="range" min="0" max="100" value="78"><span id="vp_width_v">78%</span></label>
      <button id="vp_drums" type="button" aria-pressed="${typeof midiPl === "object" && midiPl.drumsEnabled ? "true" : "false"}"${typeof midiPl === "object" && midiPl.drumsEnabled ? ' class="on"' : ""}>Drums: ${typeof midiPl === "object" && midiPl.drumsEnabled ? "ON" : "OFF"}</button>
      <button id="vp_panic" type="button" title="Silence all active and sustained notes">All Notes Off</button>
      <button id="vp_midi_in" type="button" aria-pressed="false">MIDI In: OFF</button>
      <span id="vp_eng_stat" class="vp_eng_stat">Voices 0/48 · Guard ON</span>
    </div>
    <div id="vp_scrub_row" class="vp_scrub_row" style="margin-bottom:6px">
      <span id="vp_t_cur" class="vp_time">00:00</span>
      <input id="vp_scrub" class="vp_scrub" type="range" min="0" max="1000" value="0" aria-label="Song timeline">
      <span id="vp_t_dur" class="vp_time">00:00</span>
    </div>
    <canvas id="vp_roll" width="760" height="156" class="vp_roll"></canvas>
    <div id="vp_keys" class="vp_deck"></div>
    <div id="vp_songs_drawer" class="vp_songs_drawer"${vpSt.songsDrawerOpen ? "" : " hidden"}>
      <div class="vp_foot_bar">
        <button id="vp_pd_tog" type="button" aria-expanded="${vpSt.pdOpen ? "true" : "false"}">PD Repertoire</button>
        <button id="vp_mid" type="button">Load .mid...</button>
        <button id="vp_lib_tog" type="button">MIDI Library (${vpSt.libCount || 0})</button>
        <button id="vp_amt" type="button">Audio -&gt; MIDI</button>
        <button id="vp_demo2600" type="button">2600.mid</button>
        <span id="vp_stat" class="vp_stat" style="margin-left:auto;font-size:11px">Songs ▾ to play along · Space = Sustain</span>
      </div>
    </div>
    <div id="vp_pd_box" class="vp_pd_box"${vpSt.pdOpen ? "" : " hidden"}>
      <div class="vp_pd_hd">
        <div id="vp_pd_pills" class="vp_pd_pills">
          <button type="button" data-pdlane="all">All</button>
          <button type="button" data-pdlane="classical">Classical</button>
          <button type="button" data-pdlane="ragtime">Ragtime</button>
          <button type="button" data-pdlane="traditional">Traditional</button>
          <button type="button" data-pdlane="originals">Originals</button>
          <button type="button" data-pdlane="favs">Favs</button>
        </div>
        <input id="vp_pd_search" class="vp_pd_search" type="search" placeholder="Search composer or piece..." value="${vpSt.pdSearch.replace(/"/g, "&quot;")}" aria-label="Search public-domain repertoire">
        <button id="vp_pd_shuf" type="button">Shuffle: ${vpSt.recitalShuffle ? "ON" : "OFF"}</button>
        <button id="vp_pd_play_all" type="button" class="on">Start Recital</button>
        <button id="vp_pd_notice_tog" type="button">PD Notice</button>
      </div>
      <div id="vp_pd_count" class="vp_pd_count">Curated Pre-1929 PD/CC0 &amp; Original DayAmp Repertoire</div>
      <div id="vp_pd_notice" class="vp_pd_notice"${vpSt.pdNoticeOpen ? "" : " hidden"}></div>
      <div id="vp_pd_list" class="vp_pd_list"></div>
    </div>
    <div id="vp_lib_box" class="vp_lib_box"${vpSt.libOpen ? "" : " hidden"}>
      <div class="vp_lib_hd">
        <span id="vp_lib_quota">0/64 files · local browser only</span>
        <div class="vp_lib_tools">
          <input id="vp_lib_search" class="vp_lib_search" type="search" placeholder="Filter saved MIDIs..." value="${vpSt.libSearch.replace(/"/g, "&quot;")}" aria-label="Filter MIDI library">
          <button id="vp_lib_fav_only" type="button"${vpSt.libFavOnly ? ' class="on"' : ""}>Favs</button>
          <button id="vp_lib_add" type="button">+ Add .mid</button>
          <button id="vp_lib_dir" type="button">+ Folder</button>
        </div>
      </div>
      <div id="vp_lib_msg" class="vp_lib_msg" aria-live="polite"></div>
      <div id="vp_lib_list" class="vp_lib_list"></div>
    </div>
    <div id="vp_sheet_box" hidden style="margin-top:6px">
      <textarea id="vp_sheet" rows="2" class="vp_sheet" placeholder="Paste VirtualPiano sheet notation (e.g. [qet] y - u)..."></textarea>
      <div style="display:flex;justify-content:flex-end;margin-top:4px"><button id="vp_use_sheet">Load Sheet Text</button></div>
    </div>
  </div>
  <div class="phbar pg_modal_foot" style="margin-top:8px"><button id="cl" type="button">Close Studio</button></div>`;

  const sel = $("#vp_sheet_sel");
  VP_SHEETS.forEach((s, i) => {
    const o = document.createElement("option"); o.value = String(i); o.textContent = s.name; sel.append(o);
  });
  if(rawSheetIdx >= 0){
    sel.value = String(rawSheetIdx);
    $("#vp_sheet").value = VP_SHEETS[rawSheetIdx].sheet;
  } else {
    sel.selectedIndex = -1;
    $("#vp_sheet").value = "";
    if(vpSt.timeline && $("#vp_stat")) $("#vp_stat").textContent = `${vpSt.timeline.title || "Loaded MIDI"} · ${vpSt.timeline.notes.length} notes · ${vpSt.origBpm} BPM`;
  }
  const psel = $("#vp_patch");
  MIDI_PATCHES.forEach((p, i) => {
    const o = document.createElement("option"); o.value = String(i); o.textContent = p; psel.append(o);
  });
  psel.value = String(vpSt.patch);

  vpSt.colOf = vpBuildDeck($("#vp_keys"), m => vpNoteDown(m, true), m => vpNoteUp(m, true), vpDeckMode());
  vpSyncRangeUi();
  vpBindBpmInputs($("#vp_bpm"), $("#vp_bpm_reset"), $("#vp_bpm_dn"), $("#vp_bpm_up"));
  if(typeof wireVolPill === "function") wireVolPill($("#vp_wrap"), "vp_vol");
  vpBindScrubSlider($("#vp_scrub"));
  vpBindRollScrub($("#vp_roll"));
  vpBindEngineControls();
  vpPracticeSync();
  vpAttachKeys();
  vpSyncPlayBtns();
  vpSyncRecitalUi();
  vpSyncSusBtns();
  vpSyncSustainedKeys();
  vpUpdateOled(0);
  vpSyncTimelineUi();
  if(vpSt.songsOpen && $("#vp_songs_box")) vpRenderSongsContent($("#vp_songs_box"), false);
  vpRenderMidiLibrary().catch(() => {});
  if(vpSt.pdOpen) vpRenderPdBrowser().catch(() => {});

  const cleanup = () => {
    if(vpSt.studioRaf && typeof cancelAnimationFrame === "function") cancelAnimationFrame(vpSt.studioRaf);
    vpSt.studioRaf = 0;
    vpClearRollScrub();
    vpClearDeckPointers();
    if(vpSt.heldCodes?.size) vpSt.heldCodes.clear();
    vpSt.libTok++;
    vpSt.pdTok++;
    vpSt.libRenamingId = "";
    for(const tid of vpSt.autoTok.values()) clearTimeout(tid);
    vpSt.autoTok.clear();
    vpSt.active.clear();
    vpSt.spaceHeld = false;
    if(vpSt.stage){
      vpSt.open = false;
      vpSetStage(false);
    } else {
      vpSt.open = false;
      vpClearRecitalTimer();
      vpSt.recitalOn = false;
      vpSt.playSeq++;
      vpSyncAutoPedal(false);
      if(vpSt.oledTimer){ clearTimeout(vpSt.oledTimer); vpSt.oledTimer = 0; }
      vpSt.hammers.clear();
      vpSt.sustain = false;
      vpApplySustain();
      midiStop();
      if(typeof midiReleaseAll === "function") midiReleaseAll();
      vpUnbindWebMidi();
      vpDetachKeys();
    }
    if(bonusModalCleanup === cleanup) bonusModalCleanup = null;
  };
  if(fromStage) bonusModalCleanup = cleanup;
  else resetBonusCleanup(cleanup);

  if($("#vp_songs_tog")){
    $("#vp_songs_tog").onclick = () => {
      vpSt.songsOpen = !vpSt.songsOpen;
      const box = $("#vp_songs_box");
      if(box){
        if(!vpSt.songsOpen) vpDockStudioPanels("");
        box.hidden = !vpSt.songsOpen;
        if(vpSt.songsOpen) vpRenderSongsContent(box, false);
      }
      $("#vp_songs_tog").classList?.toggle?.("on", vpSt.songsOpen);
      $("#vp_songs_tog").setAttribute?.("aria-expanded", vpSt.songsOpen ? "true" : "false");
    };
  }
  if($("#vp_opts_tog")){
    $("#vp_opts_tog").onclick = () => {
      vpSt.optsOpen = !vpSt.optsOpen;
      if($("#vp_opts_box")) $("#vp_opts_box").hidden = !vpSt.optsOpen;
      $("#vp_opts_tog").classList?.toggle?.("on", vpSt.optsOpen);
      $("#vp_opts_tog").setAttribute?.("aria-expanded", vpSt.optsOpen ? "true" : "false");
    };
  }
  if($("#vp_drawer_tog")){
    $("#vp_drawer_tog").onclick = () => {
      vpSt.songsDrawerOpen = !vpSt.songsDrawerOpen;
      if($("#vp_songs_drawer")) $("#vp_songs_drawer").hidden = !vpSt.songsDrawerOpen;
      $("#vp_drawer_tog").classList?.toggle?.("on", vpSt.songsDrawerOpen);
      $("#vp_drawer_tog").setAttribute?.("aria-expanded", vpSt.songsDrawerOpen ? "true" : "false");
    };
  }
  if($("#vp_mob_more")){
    $("#vp_mob_more").onclick = () => {
      vpSt.mobMoreOpen = !vpSt.mobMoreOpen;
      $("#vp_wrap")?.classList?.toggle?.("vp_mob_expanded", vpSt.mobMoreOpen);
      $("#vp_mob_more").classList?.toggle?.("on", vpSt.mobMoreOpen);
      $("#vp_mob_more").setAttribute?.("aria-expanded", vpSt.mobMoreOpen ? "true" : "false");
    };
  }
  if($("#vp_discord_btn")) $("#vp_discord_btn").onclick = vpToggleDiscordVoice;
  vpSyncDiscordVoice(vpSt.timeline?.title || "Piano Studio", true);

  sel.onchange = () => {
    const s = VP_SHEETS[Number(sel.value) | 0] || VP_SHEETS[0];
    $("#vp_sheet").value = s.sheet;
    vpSt.recitalOn = false;
    vpClearRecitalTimer();
    midiStop();
    vpApplyTimeline(vpToTimeline(vpParseSheet(s.sheet), s.bpm, s.name), { statText:`${s.name} · ${s.bpm} BPM` });
    vpSyncPlayBtns();
    vpSyncRecitalUi();
    if(s.name.includes("Golden Glow") && typeof glowSet === "function"){ glowSet(true); eggFound("STEP:glow"); }
  };
  if($("#vp_sheet_tog")){
    $("#vp_sheet_tog").onclick = () => {
      const box = $("#vp_sheet_box");
      if(!box) return;
      if(vpSt.songsOpen && vpSt.songsTab === "sheet"){ vpSt.songsTab = "playalong"; vpRenderSongsContent($("#vp_songs_box"), false); }
      vpDockStudioPanels("");
      vpSt.sheetOpen = !vpSt.sheetOpen;
      box.hidden = !vpSt.sheetOpen;
      $("#vp_sheet_tog").textContent = box.hidden ? "Edit Sheet ▾" : "Hide Sheet ▴";
    };
  }
  $("#vp_use_sheet").onclick = () => {
    const txt = $("#vp_sheet").value;
    vpSt.recitalOn = false;
    vpClearRecitalTimer();
    midiStop();
    const parsed = vpToTimeline(vpParseSheet(txt), 112, "Custom Sheet");
    vpApplyTimeline(parsed, { statText:`Custom Sheet · ${parsed.notes.length} notes loaded` });
    vpSyncPlayBtns();
    vpSyncRecitalUi();
  };
  $("#vp_play").onclick = vpTransportToggle;
  if($("#vp_prev")) $("#vp_prev").onclick = () => vpRecitalStep(-1, false).catch(e => vpHandleRecitalErr(e, "Disklavier error: "));
  if($("#vp_next")) $("#vp_next").onclick = () => vpRecitalStep(1, false).catch(e => vpHandleRecitalErr(e, "Disklavier error: "));
  if($("#vp_recital")){
    $("#vp_recital").onclick = () => {
      if(vpSt.recitalOn){
        vpSt.recitalOn = false;
        vpClearRecitalTimer();
        vpSyncRecitalUi();
        flash("Disklavier continuous recital OFF");
      } else {
        vpStartRecital().catch(e => vpHandleRecitalErr(e, "Disklavier error: "));
      }
    };
  }
  if($("#vp_eng_tog")){
    $("#vp_eng_tog").onclick = () => {
      vpSt.engOpen = !vpSt.engOpen;
      if($("#vp_eng_box")) $("#vp_eng_box").hidden = !vpSt.engOpen;
      if(vpSt.engOpen) vpSyncEngineStat();
      vpSyncRecitalUi();
    };
  }
  if($("#vp_view")) $("#vp_view").onclick = () => vpSetViewMode("next");
  if($("#vp_pd_tog")){
    $("#vp_pd_tog").onclick = () => {
      if(vpSt.songsOpen && vpSt.songsTab === "pd"){ vpSt.songsTab = "playalong"; vpRenderSongsContent($("#vp_songs_box"), false); }
      vpSt.pdOpen = !vpSt.pdOpen;
      vpDockStudioPanels("");
      if($("#vp_pd_box")) $("#vp_pd_box").hidden = !vpSt.pdOpen;
      vpSyncRecitalUi();
      if(vpSt.pdOpen) vpRenderPdBrowser().catch(() => {});
    };
  }
  document.querySelectorAll("#vp_pd_pills button[data-pdlane]").forEach(btn => {
    btn.onclick = () => {
      vpSt.pdLane = btn.dataset.pdlane || "all";
      vpRenderPdBrowser().catch(() => {});
    };
  });
  if($("#vp_pd_search")){
    $("#vp_pd_search").oninput = e => {
      vpSt.pdSearch = String(e.target?.value || "");
      vpRenderPdBrowser().catch(() => {});
    };
  }
  if($("#vp_pd_shuf")){
    $("#vp_pd_shuf").onclick = () => {
      vpSt.recitalShuffle = !vpSt.recitalShuffle;
      if(vpSt.recitalOn) vpBuildRecitalQueue({ shuffle:vpSt.recitalShuffle }).catch(() => {});
      vpSyncRecitalUi();
    };
  }
  if($("#vp_pd_play_all")){
    $("#vp_pd_play_all").onclick = () => vpStartRecital({ lane:vpSt.pdLane, search:vpSt.pdSearch }).catch(e => vpHandleRecitalErr(e, "Disklavier error: "));
  }
  if($("#vp_pd_notice_tog")){
    $("#vp_pd_notice_tog").onclick = () => {
      vpSt.pdNoticeOpen = !vpSt.pdNoticeOpen;
      if($("#vp_pd_notice")) $("#vp_pd_notice").hidden = !vpSt.pdNoticeOpen;
      $("#vp_pd_notice_tog").classList?.toggle?.("on", vpSt.pdNoticeOpen);
    };
  }
  $("#vp_prac").onclick = () => {
    vpSt.practice = !vpSt.practice;
    if(vpSt.practice){
      vpClearRecitalTimer();
      midiPause();
      vpSyncPlayBtns();
      const cur = typeof midiPosSec === "function" ? midiPosSec() : 0;
      const dur = vpSt.timeline?.dur || 0;
      vpSt.pracIdx = (dur > 0 && cur >= dur - 0.05) ? 0 : vpPracIndexForTime(vpSt.timeline, cur);
    }
    vpPracticeSync();
    vpSyncTimelineUi();
    $("#vp_prac").classList.toggle("on", vpSt.practice);
    $("#vp_prac").setAttribute?.("aria-pressed", vpSt.practice ? "true" : "false");
    $("#vp_stat").textContent = vpSt.practice ? "Practice mode: press the gold highlighted key(s) to advance" : "Free play";
    if($("#vp_oled")) $("#vp_oled").textContent = vpSt.practice ? "Practice · Play highlighted keys" : "Free play";
  };
  $("#vp_mid").onclick = () => vpPickMidi(false);
  if($("#vp_lib_tog")){
    $("#vp_lib_tog").onclick = () => {
      if(vpSt.songsOpen && vpSt.songsTab === "lib"){ vpSt.songsTab = "playalong"; vpRenderSongsContent($("#vp_songs_box"), false); }
      vpSt.libOpen = !vpSt.libOpen;
      vpDockStudioPanels("");
      if($("#vp_lib_box")) $("#vp_lib_box").hidden = !vpSt.libOpen;
      if(vpSt.libOpen) vpRenderMidiLibrary().catch(() => {});
    };
  }
  if($("#vp_lib_add")) $("#vp_lib_add").onclick = () => vpPickMidi(true);
  if($("#vp_lib_dir")) $("#vp_lib_dir").onclick = () => vpPickMidiFolder();
  if($("#vp_lib_search")){
    $("#vp_lib_search").oninput = e => {
      vpSt.libSearch = String(e.target?.value || "");
      vpRenderMidiLibrary().catch(() => {});
    };
  }
  if($("#vp_lib_fav_only")){
    $("#vp_lib_fav_only").onclick = () => {
      vpSt.libFavOnly = !vpSt.libFavOnly;
      $("#vp_lib_fav_only").classList?.toggle?.("on", vpSt.libFavOnly);
      vpRenderMidiLibrary().catch(() => {});
    };
  }
  $("#vp_amt").onclick = vpPickAudioToMidi;
  if($("#vp_dl")) $("#vp_dl").onclick = vpExportCurrentMidi;
  $("#vp_demo2600").onclick = () => {
    vpSt.recitalOn = false;
    vpClearRecitalTimer();
    const parsed = midiDemoParsed("2600");
    const smf = midiBuildSmf(MIDI_DEMOS.find(d => d.id === "2600") || MIDI_DEMOS[0]);
    vpApplyTimeline(parsed, { smf, filename:"secret-2600-arp.mid" });
    vpStartPlayback(0);
    vpSyncRecitalUi();
    eggFound("MIDI:2600");
  };
  $("#vp_stage").onclick = () => vpSetStage(true);
  psel.onchange = () => { vpSt.patch = Number(psel.value) | 0; midiPl.patch = vpSt.patch; };
  if($("#vp_tr_dn")) $("#vp_tr_dn").onclick = () => { vpSt.transpose = Math.max(-12, vpSt.transpose - 1); $("#vp_tr").textContent = String(vpSt.transpose); };
  if($("#vp_tr_up")) $("#vp_tr_up").onclick = () => { vpSt.transpose = Math.min(12, vpSt.transpose + 1); $("#vp_tr").textContent = String(vpSt.transpose); };
  $("#vp_sus").onclick = () => {
    vpSt.sustain = !vpSt.sustain;
    vpApplySustain();
  };
  $("#vp_88").onclick = () => {
    vpSt.cozyUser = true;
    vpSt.full88 = !vpSt.full88;
    if(vpSt.full88) vpSt.cozy = false;
    vpRebuildActiveDeck();
  };
  if($("#vp_range")) $("#vp_range").onclick = () => {
    vpSt.cozyUser = true;
    vpSt.full88 = false;
    vpSt.cozy = !vpSt.cozy;
    vpRebuildActiveDeck();
  };
  if($("#vp_lbl")) $("#vp_lbl").onclick = () => {
    vpSt.showLabels = !vpSt.showLabels;
    $("#vp_lbl").textContent = "Keys: " + (vpSt.showLabels ? "ON" : "OFF");
    vpRebuildActiveDeck();
  };
  $("#cl").onclick = () => { vpSt.open = false; cleanup(); $("#setupBody").innerHTML = ""; $("#setup").classList.remove("show"); };

  const loop = () => {
    if(!$("#vp_roll") || vpSt.stage){ vpSt.studioRaf = 0; return; }
    vpDrawRoll($("#vp_roll"), vpSt.colOf);
    if(!vpSt.scrubbing) vpSyncTimelineUi();
    vpSt.studioRaf = requestAnimationFrame(loop);
  };
  vpSt.studioRaf = requestAnimationFrame(loop);
  $("#setup").classList.add("show");
}
