"use strict";
/* DayAmp local audio playback, DSP rack (10-band EQ, bass boost, M/S stereo width,
 * soft limiter, playback speed/pitch, A-B loop), Fisher-Yates shuffle deck + Up-Next
 * queue, local favorites/history, deck telemetry, MediaSession, sleep timer, and hslider.
 */
/* ================= files from this PC =================
   Songs from this PC play in DayAmp directly in the browser, never uploaded. They form
   their own library & Up-Next queue; Spotify's is not touched. While one plays (loc.on)
   every ctl verb runs here instead, poll() rests, and nothing about the file leaves the PC:
   no lyrics site, no Spotify search, no year, genre, like or egg lookup. Lyrics come only
   from a timed .lrc of the same name beside it or embedded tag lyrics (USLT/LYRICS/©lyr).
   Tags are read as data with byte caps; cover art only as JPEG, PNG, WebP or GIF by magic bytes. */
const LOC_EXT = /\.(mp3|m4a|aac|mp4|ogg|oga|opus|flac|wav|webm|weba)$/i, LOC_MAX = 5000, LOC_BIG = 2*1024*1024*1024, LOC_LRC = 512*1024,
  LOC_MIME = { mp3:"audio/mpeg", m4a:"audio/mp4", aac:"audio/aac", mp4:"audio/mp4", ogg:"audio/ogg", oga:"audio/ogg", opus:"audio/ogg; codecs=opus", flac:"audio/flac", wav:"audio/wav", webm:"audio/webm", weba:"audio/webm" };
const loc = {
  on:false, q:[], i:-1, el:null, gain:null, pre:null, eq:null, bassFlt:null,
  widthNodes:null, pan:null, limiter:null, url:"", lrc:new Map(), skipped:0, tok:0,
  dirName:"", midi:false, midiTimer:0, dspTimer:0,
  shufDeck:[], history:[], upNext:[], sortMode:"order", ordSeq:0
};

/* ---- DSP Rack state (loaded lazily from localStorage, never written on boot) ---- */
const rawDspLs = plainObj(LS.get("ra_dsp"));
const locDsp = {
  limiter: typeof rawDspLs.limiter === "boolean" ? rawDspLs.limiter : true,
  bassBoost: typeof rawDspLs.bassBoost === "boolean" ? rawDspLs.bassBoost : false,
  stereoWidth: clampNum(rawDspLs.stereoWidth, 0, 1.5, 1.0),
  speed: clampNum(rawDspLs.speed, 0.5, 2.0, 1.0),
  pitchLock: typeof rawDspLs.pitchLock === "boolean" ? rawDspLs.pitchLock : true,
  loopA: null,
  loopB: null
};
function locSaveDsp(){
  LS.set("ra_dsp", {
    limiter: !!locDsp.limiter,
    bassBoost: !!locDsp.bassBoost,
    stereoWidth: Math.round(locDsp.stereoWidth * 100) / 100,
    speed: Math.round(locDsp.speed * 100) / 100,
    pitchLock: !!locDsp.pitchLock
  });
}

/* Restore persisted offline shuffle/repeat preferences without writing on boot */
if(!tok){
  const rs = LS.get("ra_locshuf"), rr = LS.get("ra_locrep");
  if(typeof rs === "boolean") S.shuffle = rs;
  if(rr === "off" || rr === "context" || rr === "track") S.repeat = rr;
}

const locExt = n => (/\.([a-z0-9]+)$/i.exec(n) || [, ""])[1].toLowerCase(), locPath = f => f.webkitRelativePath || f.name;
const locDir = f => { const p = locPath(f), i = p.lastIndexOf("/"); return i >= 0 ? p.slice(0, i).toLowerCase() : ""; }, locBase = f => f.name.replace(/\.[^.]*$/, "").toLowerCase();
const locStr = (s, n = 200) => String(s ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);

function locTrackKey(t){
  if(!t) return "";
  const title = String(t.name || t.file?.name || "").toLowerCase().trim();
  const artist = String(t.artists || "").toLowerCase().trim();
  const dur = Math.round((t.duration_ms || 0) / 1000);
  return `${title}|${artist}|${dur}`;
}
function locTrackBaseKey(t){
  if(!t) return "";
  const title = String(t.name || t.file?.name || "").toLowerCase().trim();
  const artist = String(t.artists || "").toLowerCase().trim();
  return `${title}|${artist}|0`;
}

function locTrack(f){
  const nm = f.name.replace(/\.[^.]*$/, "").replace(/^\d{1,3}[\s.\-_]+(?=\S)/, ""), m = /^(.+?)\s+-\s+(.+)$/.exec(nm);   /* "01 Artist - Title.mp3" until the tags are read */
  return {
    file:f, uri:"", id:"", name:locStr(m ? m[2] : nm), artists:locStr(m ? m[1] : ""),
    album:"", year:"", genre:"", track:0, lyrics:"", fileSize:f.size || 0,
    sampleRate:0, channels:0, kbps:0, duration_ms:0, tags:false, art:"", _ord:++loc.ordSeq
  };
}

function locBuildShuffleDeck(len, excludeIdx = -1){
  const n = Math.max(0, len | 0);
  const deck = [];
  for(let i = 0; i < n; i++) if(i !== excludeIdx) deck.push(i);
  for(let i = deck.length - 1; i > 0; i--){
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = deck[i]; deck[i] = deck[j]; deck[j] = tmp;
  }
  return deck;
}

function locAdd(files, add){
  let skipped = 0;
  const tracks = [], lrc = add ? loc.lrc : new Map(), probe = loc.el || document.createElement("audio");
  for(const f of [...files].slice(0, LOC_MAX*2)){
    const e = locExt(f.name);
    if(e === "lrc"){ if(f.size <= LOC_LRC) lrc.set(locDir(f) + "/" + locBase(f), f); continue; }
    if(typeof MIDI_EXT !== "undefined" && MIDI_EXT.test(f.name)){
      if(f.size > MIDI_MAX_BYTES || f.size < 14){ skipped++; continue; }
      const tr = locTrack(f); tr.isMidi = true; tracks.push(tr); continue;
    }
    if(!LOC_EXT.test(f.name)) continue;
    if(f.size > LOC_BIG || !probe.canPlayType(f.type || LOC_MIME[e] || "")){ skipped++; continue; }
    tracks.push(locTrack(f));
  }
  const nat = new Intl.Collator(undefined, { numeric:true, sensitivity:"base" });   /* folder, then the name: "2 x" before "10 x" */
  tracks.sort((x, y) => nat.compare(locDir(x.file), locDir(y.file)) || nat.compare(x.file.name, y.file.name));
  if(!add){
    loc.q.forEach(t => t.art && URL.revokeObjectURL(t.art));
    loc.i = -1;
    loc.upNext = [];
    loc.history = [];
    loc.shufDeck = [];
    loc.sortMode = "order";
    loc.ordSeq = 0;
    tracks.forEach(t => { t._ord = ++loc.ordSeq; });
  } else {
    tracks.forEach(t => { t._ord = ++loc.ordSeq; });
  }
  loc.lrc = lrc;
  loc.q = (add ? loc.q.concat(tracks) : tracks).slice(0, LOC_MAX);
  loc.skipped = skipped;
  if(S.shuffle && loc.q.length > 1) loc.shufDeck = locBuildShuffleDeck(loc.q.length, loc.i);
  return { n:tracks.length, skipped };
}

function locArt(t, b){
  const m = b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? "image/jpeg" : locAscii(b, 0, 8) === "\x89PNG\r\n\x1a\n" ? "image/png" : locAscii(b, 0, 4) === "RIFF" && locAscii(b, 8, 4) === "WEBP" ? "image/webp" : /^GIF8[79]a$/.test(locAscii(b, 0, 6)) ? "image/gif" : "";
  if(!m) return false;
  if(t.art) URL.revokeObjectURL(t.art);
  t.art = URL.createObjectURL(new Blob([b.slice()], { type:m }));
  return true;
}

function locTags(t){ return t.tags ||= locRead(t); }   /* one read a file; a second caller waits for the same one */
async function locRead(t){
  const f = t.file;
  try{
    const b = new Uint8Array(await f.slice(0, 2*1024*1024).arrayBuffer()), sig = locAscii(b, 0, 4);
    let g = null;
    if(sig.startsWith("ID3")) g = locID3(b);
    else if(sig === "fLaC") g = locFLAC(b);
    else if(sig === "OggS") g = locOgg(b);
    else if(sig === "RIFF" && locAscii(b, 8, 4) === "WAVE") g = await locRIFF(f);
    else if(locAscii(b, 4, 4) === "ftyp") g = await locMP4(f);
    if((!g || !g.title || !g.year || !g.genre) && f.size > 128){
      const tl = new Uint8Array(await f.slice(f.size - 128).arrayBuffer());
      if(locAscii(tl, 0, 3) === "TAG"){
        const v1 = locV1(tl);
        g = g ? {
          ...v1, ...g,
          title: g.title || v1.title,
          artist: g.artist || v1.artist,
          album: g.album || v1.album,
          year: g.year || v1.year,
          genre: g.genre || v1.genre,
          track: g.track || v1.track
        } : v1;
      }
    }
    if(locExt(f.name) === "mp3" && typeof locMp3Header === "function"){
      const mh = locMp3Header(b);
      if(mh){
        if(!t.sampleRate && mh.sampleRate) t.sampleRate = mh.sampleRate;
        if(!t.channels && mh.channels) t.channels = mh.channels;
        if(!t.kbps && mh.kbps) t.kbps = mh.kbps;
      }
    }
    if(g){
      if(locStr(g.title)) t.name = locStr(g.title);
      if(locStr(g.artist)) t.artists = locStr(g.artist);
      if(locStr(g.album)) t.album = locStr(g.album);
      if(locStr(g.year, 8)) t.year = locStr(g.year, 8);
      if(locStr(g.genre, 80)) t.genre = locStr(g.genre, 80);
      if(Number.isInteger(g.track) && g.track > 0) t.track = g.track;
      if(typeof g.lyrics === "string" && g.lyrics.trim()) t.lyrics = g.lyrics;
      if(Number.isFinite(g.sampleRate) && g.sampleRate > 0) t.sampleRate = g.sampleRate;
      if(Number.isFinite(g.channels) && g.channels > 0) t.channels = g.channels;
      if(Number.isFinite(g.kbps) && g.kbps > 0) t.kbps = g.kbps;
      if(g.pic) locArt(t, g.pic);
    }
  }catch{}
}

/* a stable id: the size and the first 256 KB and last 64 KB, so a pinned simfile, Sing chart or chart link still finds the song next time */
async function locId(t){
  if(t.id) return;
  const f = t.file; let id;
  try{
    const parts = [String(f.size), await f.slice(0, 262144).arrayBuffer(), await f.slice(Math.max(0, f.size - 65536)).arrayBuffer()];
    const d = new Uint8Array(await crypto.subtle.digest("SHA-256", await new Blob(parts).arrayBuffer()));
    id = btoa(String.fromCharCode(...d)).replace(/\+/g, "-").replace(/\//g, "_").slice(0, 22);
  }catch{
    id = "f" + (hash(f.name + "|" + f.size) >>> 0).toString(36);
  }
  t.id = id; t.uri = "local:" + id;
}

/* ---- Local Favorites (ra_locfavs) & Recently Played (ra_locrecent) ---- */
function locFavsGet(){
  const raw = plainObj(LS.get("ra_locfavs")), out = Object.create(null);
  let count = 0;
  for(const k of Object.keys(raw)){
    if(!k || k === "__proto__" || k === "constructor" || k === "prototype" || count >= 300) continue;
    const v = raw[k];
    if(!v || typeof v !== "object" || Array.isArray(v)) continue;
    out[k] = {
      name: locStr(v.name || "", 180),
      artists: locStr(v.artists || "", 180),
      album: locStr(v.album || "", 160),
      year: locStr(v.year || "", 8),
      genre: locStr(v.genre || "", 60),
      duration_ms: Math.max(0, Math.round(clampNum(v.duration_ms, 0, 86400000, 0))),
      at: Number.isFinite(v.at) ? v.at : 0
    };
    count++;
  }
  return out;
}
function locSaveFavs(map){
  const entries = Object.entries(map).sort((a, b) => (b[1].at || 0) - (a[1].at || 0)).slice(0, 300);
  const out = {};
  for(const [k, v] of entries) out[k] = v;
  if(!LS.set("ra_locfavs", out) && typeof flash === "function") flash("Browser storage full — favorite could not be saved");
}
function locIsFav(t){
  if(!t) return false;
  const favs = locFavsGet();
  const k1 = locTrackKey(t), k0 = locTrackBaseKey(t);
  return !!(k1 && Object.hasOwn(favs, k1)) || !!(k0 && Object.hasOwn(favs, k0));
}
function locToggleFav(t){
  if(!t) return false;
  const favs = locFavsGet();
  const k1 = locTrackKey(t), k0 = locTrackBaseKey(t);
  if(Object.hasOwn(favs, k1) || Object.hasOwn(favs, k0)){
    delete favs[k1];
    delete favs[k0];
    locSaveFavs(favs);
    return false;
  }
  favs[k1] = {
    name: locStr(t.name || t.file?.name || "Track", 180),
    artists: locStr(t.artists || "", 180),
    album: locStr(t.album || "", 160),
    year: locStr(t.year || "", 8),
    genre: locStr(t.genre || "", 60),
    duration_ms: Math.max(0, Math.round(t.duration_ms || 0)),
    at: Date.now()
  };
  locSaveFavs(favs);
  return true;
}
function locRemoveFavByKey(key){
  if(typeof key !== "string" || !key) return false;
  const favs = locFavsGet();
  if(!Object.hasOwn(favs, key)) return false;
  delete favs[key];
  locSaveFavs(favs);
  return true;
}

function locRecentGet(){
  const raw = plainArr(LS.get("ra_locrecent")), out = [];
  for(const x of raw){
    if(!x || typeof x !== "object" || Array.isArray(x) || typeof x.key !== "string" || !x.key) continue;
    out.push({
      key: x.key.slice(0, 260),
      name: locStr(x.name || "", 180),
      artists: locStr(x.artists || "", 180),
      album: locStr(x.album || "", 160),
      year: locStr(x.year || "", 8),
      genre: locStr(x.genre || "", 60),
      duration_ms: Math.max(0, Math.round(clampNum(x.duration_ms, 0, 86400000, 0))),
      at: Number.isFinite(x.at) ? x.at : 0
    });
    if(out.length >= 40) break;
  }
  return out;
}
function locRecordRecent(t){
  if(!t || isSpoilerMasked()) return;
  const key = locTrackKey(t);
  if(!key) return;
  const baseKey = locTrackBaseKey(t);
  const list = locRecentGet().filter(x => x.key !== key && x.key !== baseKey);
  list.unshift({
    key,
    name: locStr(t.name || t.file?.name || "Track", 180),
    artists: locStr(t.artists || "", 180),
    album: locStr(t.album || "", 160),
    year: locStr(t.year || "", 8),
    genre: locStr(t.genre || "", 60),
    duration_ms: Math.max(0, Math.round(t.duration_ms || 0)),
    at: Date.now()
  });
  LS.set("ra_locrecent", list.slice(0, 40));
}

function locFindLoadedByKey(key){
  if(!key) return -1;
  const parts = key.split("|"), base = parts.slice(0, 2).join("|") + "|0";
  for(let i = 0; i < loc.q.length; i++){
    const k = locTrackKey(loc.q[i]);
    if(k === key || locTrackBaseKey(loc.q[i]) === base) return i;
  }
  return -1;
}

function locTotalDurMs(){
  let total = 0;
  for(const t of loc.q) if(t && Number.isFinite(t.duration_ms) && t.duration_ms > 0) total += t.duration_ms;
  return total;
}

/* ---- Deck LCD telemetry (#kbps, #khz, #mono, #stereo) ---- */
function locUpdateDeckMeta(){
  const kbpsEl = $("#kbps"), khzEl = $("#khz"), monoEl = $("#mono"), stereoEl = $("#stereo");
  if(!kbpsEl && !khzEl && !monoEl && !stereoEl) return;
  if(!loc.on){
    if(kbpsEl){ kbpsEl.textContent = "320"; kbpsEl.title = "Bitrate"; }
    if(khzEl){ khzEl.textContent = "44"; khzEl.title = "Sample rate"; }
    monoEl?.classList?.remove("on");
    stereoEl?.classList?.add("on");
    return;
  }
  if(isSpoilerMasked()){
    if(kbpsEl){ kbpsEl.textContent = "---"; kbpsEl.title = "Hidden during Dayless round"; }
    if(khzEl){ khzEl.textContent = "--"; khzEl.title = "Hidden during Dayless round"; }
    monoEl?.classList?.remove("on");
    stereoEl?.classList?.add("on");
    return;
  }
  const t = loc.q[loc.i];
  if(loc.midi){
    const sr = Math.round((ac?.sampleRate || 44100) / 1000);
    if(kbpsEl){ kbpsEl.textContent = "MID"; kbpsEl.title = "Standard MIDI Synth"; }
    if(khzEl){ khzEl.textContent = String(sr); khzEl.title = "Synth output: " + sr + " kHz"; }
    monoEl?.classList?.remove("on");
    stereoEl?.classList?.add("on");
    return;
  }
  const durSec = (t?.duration_ms || S.dur || 0) / 1000;
  const estKbps = (typeof audioTagsEstimateBitrate === "function")
    ? audioTagsEstimateBitrate(t?.fileSize || t?.file?.size || 0, durSec) : 0;
  const kbps = t?.kbps || estKbps;
  const srHz = t?.sampleRate || ac?.sampleRate || 44100;
  const khz = Math.max(8, Math.min(192, Math.round(srHz / 1000)));
  const effCh = locDsp.stereoWidth <= 0.01 ? 1 : (t?.channels || 2);
  if(kbpsEl){
    kbpsEl.textContent = kbps ? String(Math.min(9999, kbps)) : "---";
    kbpsEl.title = kbps ? ("Bitrate: " + kbps + " kbps") : "Bitrate estimating…";
  }
  if(khzEl){
    khzEl.textContent = String(khz);
    khzEl.title = "Sample rate: " + (srHz / 1000).toFixed(1).replace(/\.0$/, "") + " kHz";
  }
  monoEl?.classList?.toggle("on", effCh === 1);
  stereoEl?.classList?.toggle("on", effCh !== 1);
}

/* ---- A-B Loop bracket & DSP setters ---- */
function locPaintLoopBar(){
  const posEl = $("#pos");
  if(!posEl) return;
  let band = $("#pos_ab");
  if(!band && typeof document !== "undefined" && typeof document.createElement === "function"){
    band = document.createElement("div");
    band.id = "pos_ab";
    band.className = "ab_band";
    band.hidden = true;
    posEl.appendChild(band);
  }
  if(!band) return;
  const dur = S.dur || 0;
  if(!loc.on || loc.midi || locDsp.loopA === null || dur <= 0 || isSpoilerMasked()){
    band.hidden = true;
    return;
  }
  const aPct = Math.max(0, Math.min(100, (locDsp.loopA / dur) * 100));
  if(locDsp.loopB !== null && locDsp.loopB > locDsp.loopA){
    const bPct = Math.max(aPct, Math.min(100, (locDsp.loopB / dur) * 100));
    band.classList.remove("ab_a_only");
    band.style.left = aPct.toFixed(2) + "%";
    band.style.width = Math.max(1.5, bPct - aPct).toFixed(2) + "%";
    band.title = "A-B Loop: " + (typeof fmt === "function" ? fmt(locDsp.loopA) + " → " + fmt(locDsp.loopB) : "");
  } else {
    band.classList.add("ab_a_only");
    band.style.left = aPct.toFixed(2) + "%";
    band.style.width = "2px";
    band.title = "Loop A: " + (typeof fmt === "function" ? fmt(locDsp.loopA) : "");
  }
  band.hidden = false;
}

function locCheckLoop(){
  if(!loc.on || loc.midi || !loc.el || locDsp.loopA === null || locDsp.loopB === null) return;
  if(locDsp.loopB <= locDsp.loopA + 200) return;
  const nowMs = loc.el.currentTime * 1000;
  if(nowMs >= locDsp.loopB){
    loc.el.currentTime = Math.max(0, locDsp.loopA / 1000);
    locSync();
  }
}

function locSyncDspTimer(){
  const need = !!(loc.on && !loc.midi && loc.el && !loc.el.paused && (Math.abs(locDsp.speed - 1) > 0.005 || (locDsp.loopA !== null && locDsp.loopB !== null)));
  if(need && !loc.dspTimer){
    loc.dspTimer = setInterval(() => {
      if(!loc.on || loc.midi || !loc.el || loc.el.paused){ clearInterval(loc.dspTimer); loc.dspTimer = 0; return; }
      locCheckLoop();
      if(Math.abs(locDsp.speed - 1) > 0.005) locSync();
    }, 60);
  } else if(!need && loc.dspTimer){
    clearInterval(loc.dspTimer);
    loc.dspTimer = 0;
  }
}

function locApplySpeed(){
  if(!loc.el) return;
  try{ loc.el.playbackRate = locDsp.speed; }catch{}
  try{
    if("preservesPitch" in loc.el) loc.el.preservesPitch = !!locDsp.pitchLock;
    if("mozPreservesPitch" in loc.el) loc.el.mozPreservesPitch = !!locDsp.pitchLock;
    if("webkitPreservesPitch" in loc.el) loc.el.webkitPreservesPitch = !!locDsp.pitchLock;
  }catch{}
  locSyncDspTimer();
}

function locSetSpeed(rate, pitchLock){
  locDsp.speed = Math.round(clampNum(rate, 0.5, 2.0, 1.0) * 100) / 100;
  if(typeof pitchLock === "boolean") locDsp.pitchLock = pitchLock;
  locSaveDsp();
  locApplySpeed();
  if(loc.on && !loc.midi) locSync();
  if(typeof flashTitle === "function") flashTitle("SPEED: " + locDsp.speed.toFixed(2) + "X" + (locDsp.pitchLock ? "" : " (VARISPEED)"));
  if(typeof eqSyncBadge === "function") eqSyncBadge();
  return locDsp.speed;
}

function locSetPitchLock(on){
  locDsp.pitchLock = !!on;
  locSaveDsp();
  locApplySpeed();
  if(typeof flashTitle === "function") flashTitle("PITCH LOCK: " + (locDsp.pitchLock ? "ON" : "OFF"));
  return locDsp.pitchLock;
}

function locSetLimiter(on){
  locDsp.limiter = !!on;
  locSaveDsp();
  locApplyEq();
  if(typeof flashTitle === "function") flashTitle("SOFT LIMITER: " + (locDsp.limiter ? "ON" : "OFF"));
  if(typeof eqSyncBadge === "function") eqSyncBadge();
  return locDsp.limiter;
}

function locSetBassBoost(on){
  locDsp.bassBoost = !!on;
  locSaveDsp();
  locApplyEq();
  if(typeof flashTitle === "function") flashTitle("BASS BOOST: " + (locDsp.bassBoost ? "ON (+6DB)" : "OFF"));
  if(typeof eqSyncBadge === "function") eqSyncBadge();
  return locDsp.bassBoost;
}

function locSetStereoWidth(w){
  locDsp.stereoWidth = Math.round(clampNum(w, 0, 1.5, 1.0) * 100) / 100;
  locSaveDsp();
  locApplyEq();
  locUpdateDeckMeta();
  const pct = Math.round(locDsp.stereoWidth * 100);
  if(typeof flashTitle === "function") flashTitle("STEREO WIDTH: " + (pct === 0 ? "MONO (0%)" : pct + "%"));
  if(typeof eqSyncBadge === "function") eqSyncBadge();
  return locDsp.stereoWidth;
}

function locCurMs(){
  if(loc.on && !loc.midi && loc.el && Number.isFinite(loc.el.currentTime)) return loc.el.currentTime * 1000;
  return typeof curPos === "function" ? curPos() : 0;
}

function locSetLoopA(ms){
  if(loc.midi){ if(typeof flash === "function") flash("A-B Loop works on local audio files (not MIDI)"); return null; }
  const cur = Number.isFinite(ms) ? ms : locCurMs();
  const dur = S.dur || 0;
  locDsp.loopA = Math.max(0, Math.round(dur > 0 ? Math.min(dur - 250, cur) : cur));
  if(locDsp.loopB !== null && locDsp.loopB <= locDsp.loopA + 200) locDsp.loopB = null;
  locPaintLoopBar();
  locSyncDspTimer();
  if(typeof flashTitle === "function" && typeof fmt === "function") flashTitle("LOOP A: " + fmt(locDsp.loopA));
  if(typeof eqSyncBadge === "function") eqSyncBadge();
  return locDsp.loopA;
}

function locSetLoopB(ms){
  if(loc.midi){ if(typeof flash === "function") flash("A-B Loop works on local audio files (not MIDI)"); return null; }
  const cur = Number.isFinite(ms) ? ms : locCurMs();
  const dur = S.dur || 0;
  const val = Math.max(0, Math.round(dur > 0 ? Math.min(dur, cur) : cur));
  if(locDsp.loopA === null) locDsp.loopA = 0;
  if(val <= locDsp.loopA + 200){
    if(typeof flash === "function") flash("Loop B must be after Loop A");
    return null;
  }
  locDsp.loopB = val;
  locPaintLoopBar();
  locSyncDspTimer();
  locCheckLoop();
  if(typeof flashTitle === "function" && typeof fmt === "function") flashTitle("A-B LOOP: " + fmt(locDsp.loopA) + "-" + fmt(locDsp.loopB));
  if(typeof eqSyncBadge === "function") eqSyncBadge();
  return locDsp.loopB;
}

function locClearLoop(quiet){
  const had = locDsp.loopA !== null || locDsp.loopB !== null;
  locDsp.loopA = null;
  locDsp.loopB = null;
  locPaintLoopBar();
  locSyncDspTimer();
  if(had && !quiet && typeof flashTitle === "function") flashTitle("A-B LOOP: OFF");
  if(typeof eqSyncBadge === "function") eqSyncBadge();
  return had;
}

function locGetDspState(){
  return {
    limiter: !!locDsp.limiter,
    bassBoost: !!locDsp.bassBoost,
    stereoWidth: locDsp.stereoWidth,
    speed: locDsp.speed,
    pitchLock: !!locDsp.pitchLock,
    loopA: locDsp.loopA,
    loopB: locDsp.loopB,
    active: !!loc.on
  };
}

/* ---- playing ---- */
function locVol(){ const v = S.volume/100; if(loc.gain) loc.gain.gain.value = v; else if(loc.el) loc.el.volume = v; if(typeof midiSetVolume === "function") midiSetVolume(v); }
function locApplyEq(){
  if(!ac) return;
  const tNow = ac.currentTime;
  const on = $("#eqon")?.classList?.contains("on");
  if(loc.pre) loc.pre.gain.setTargetAtTime(on ? Math.pow(10, (preamp || 0)/20) : 1, tNow, .02);
  if(loc.eq) for(let i = 0; i < loc.eq.length; i++) loc.eq[i].gain.setTargetAtTime(on ? (eqVals[i] || 0) : 0, tNow, .02);
  if(loc.bassFlt) loc.bassFlt.gain.setTargetAtTime(locDsp.bassBoost ? 6 : 0, tNow, .02);
  if(loc.widthNodes){
    const w = locDsp.stereoWidth, same = (1 + w) / 2, cross = (1 - w) / 2;
    loc.widthNodes.ll.gain.setTargetAtTime(same, tNow, .02);
    loc.widthNodes.rr.gain.setTargetAtTime(same, tNow, .02);
    loc.widthNodes.lr.gain.setTargetAtTime(cross, tNow, .02);
    loc.widthNodes.rl.gain.setTargetAtTime(cross, tNow, .02);
  }
  if(loc.pan) loc.pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, (bal - .5)*2)), tNow, .02);
  if(loc.limiter){
    loc.limiter.threshold.setTargetAtTime(locDsp.limiter ? -1.5 : 0, tNow, .02);
    loc.limiter.knee.setTargetAtTime(locDsp.limiter ? 6 : 0, tNow, .02);
    loc.limiter.ratio.setTargetAtTime(locDsp.limiter ? 12 : 1, tNow, .02);
  }
}

function locEl(){
  if(loc.el) return loc.el;
  initAudio();
  const a = loc.el = document.createElement("audio");
  a.hidden = true;
  a.preload = "auto";
  if(typeof document !== "undefined" && document.body && typeof document.body.appendChild === "function") document.body.appendChild(a);
  for(const ev of ["play", "pause", "seeked", "timeupdate", "loadedmetadata", "durationchange"]){
    a.addEventListener(ev, () => {
      if(ev === "loadedmetadata" || ev === "play") locApplySpeed();
      if(ev === "timeupdate") locCheckLoop();
      if(ev === "play" || ev === "pause") locSyncDspTimer();
      locSync();
    });
  }
  a.addEventListener("ended", () => {
    locSyncDspTimer();
    if(!loc.on) return;
    if(isSpoilerMasked()){ locSync(); return; }
    if(sleepEnd){ sleepEnd = false; locSync(); return; }
    if(!loc.midi && locDsp.loopA !== null && locDsp.loopB !== null && locDsp.loopB > locDsp.loopA + 200){
      a.currentTime = Math.max(0, locDsp.loopA / 1000);
      a.play().catch(() => {});
      locSync();
      return;
    }
    locStep(1, true);
  });
  a.addEventListener("error", () => {
    locSyncDspTimer();
    if(!loc.on || !a.getAttribute("src")) return;
    if(isSpoilerMasked()){ locSync(); const slm = $("#sl_msg"); if(slm) slm.textContent = "Audio playback error - try Next Song or check file format."; return; }
    flash("This browser can't play " + (loc.q[loc.i]?.file.name || "that file"));
    setTimeout(() => { if(loc.on) locStep(1, true); }, 600);
  });
  if(ac){
    const n = ac.createMediaElementSource(a);
    loc.pre = ac.createGain();
    loc.eq = [60, 170, 310, 600, 1000, 3000, 6000, 12000, 14000, 16000].map((f, i) => {
      const flt = ac.createBiquadFilter();
      flt.type = i === 0 ? "lowshelf" : i === 9 ? "highshelf" : "peaking";
      flt.frequency.value = f; flt.Q.value = 1.4;
      return flt;
    });
    loc.bassFlt = ac.createBiquadFilter();
    loc.bassFlt.type = "lowshelf"; loc.bassFlt.frequency.value = 85; loc.bassFlt.gain.value = 0;

    let tail = loc.pre;
    n.connect(loc.pre);
    for(const flt of loc.eq){ tail.connect(flt); tail = flt; }
    tail.connect(loc.bassFlt); tail = loc.bassFlt;

    if(typeof ac.createChannelSplitter === "function" && typeof ac.createChannelMerger === "function"){
      const sp = ac.createChannelSplitter(2), mg = ac.createChannelMerger(2);
      const ll = ac.createGain(), lr = ac.createGain(), rl = ac.createGain(), rr = ac.createGain();
      tail.connect(sp);
      sp.connect(ll, 0); sp.connect(lr, 1);
      sp.connect(rl, 0); sp.connect(rr, 1);
      ll.connect(mg, 0, 0); lr.connect(mg, 0, 0);
      rl.connect(mg, 0, 1); rr.connect(mg, 0, 1);
      loc.widthNodes = { sp, mg, ll, lr, rl, rr };
      tail = mg;
    }

    loc.pan = ac.createStereoPanner ? ac.createStereoPanner() : null;
    if(loc.pan){ tail.connect(loc.pan); tail = loc.pan; }

    if(typeof ac.createDynamicsCompressor === "function"){
      const lim = loc.limiter = ac.createDynamicsCompressor();
      lim.threshold.value = -1.5; lim.knee.value = 6; lim.ratio.value = 12;
      lim.attack.value = 0.003; lim.release.value = 0.12;
      tail.connect(lim); tail = lim;
    }

    loc.gain = ac.createGain();
    tail.connect(loc.gain); loc.gain.connect(ac.destination);
    tail.connect(vizIn);   /* MilkDrop and the arrows hear the EQ/DSP'd local audio itself */
    locApplyEq();
  }
  locApplySpeed();
  locVol();
  return a;
}

function locSync(){
  if(!loc.on) return;
  if(loc.midi){
    const t = loc.q[loc.i], d = t?.duration_ms || 0;
    applyState({ playing:!!(typeof midiPl !== "undefined" && midiPl.playing), pos:typeof midiPosSec === "function" ? midiPosSec()*1000 : 0, dur:d || S.dur });
    locUpdateDeckMeta();
    return;
  }
  if(!loc.el) return;
  const a = loc.el, t = loc.q[loc.i], d = isFinite(a.duration) ? a.duration*1000 : 0;
  if(t && d && !t.duration_ms){
    t.duration_ms = Math.round(d);
    if(S.track) S.track.duration_ms = t.duration_ms;
    locRowPaint(loc.i);
    locUpdateDeckMeta();
    locPaintLoopBar();
  }
  applyState({ playing:!a.paused && !a.ended, pos:a.currentTime*1000, dur:d || S.dur });
  locUpdateDeckMeta();
  locPaintLoopBar();
}

const locS = t => ({
  uri:t.uri, id:t.id, name:t.name || t.file.name, artists:t.artists || "Unknown artist",
  album:t.album, year:t.year || "", genre:t.genre || "", track:t.track || 0,
  fileSize:t.fileSize || t.file?.size || 0, sampleRate:t.sampleRate || 0,
  channels:t.channels || 0, kbps:t.kbps || 0, hasLyrics:!!t.lyrics,
  favKey:locTrackKey(t), duration_ms:t.duration_ms, art:t.art, artBig:t.art, local:true
});

async function locPlay(i, opts = {}){
  const t = loc.q[i]; if(!t) return;
  const prevIdx = loc.i;
  const me = ++loc.tok;
  if(!loc.on){
    if(S.playing && tok) try{ await locSpot.pause(); }catch{}   /* Spotify stops once; the two never play together */
    if(srcMode !== "synth") await setSource("synth");
    loc.on = true; srcMode = "file";
    const b = $("#v_menu"); if(b) b.classList.add("on");
  }
  if(prevIdx >= 0 && prevIdx !== i && !opts.fromHistory && loc.q[prevIdx] && loc.history[loc.history.length - 1] !== prevIdx){
    loc.history.push(prevIdx);
    if(loc.history.length > 100) loc.history.shift();
  }
  if(prevIdx !== i) locClearLoop(true);
  clearInterval(loc.midiTimer); loc.midiTimer = 0;
  locSyncDspTimer();
  if(typeof midiStop === "function") midiStop();
  if(t.isMidi){
    loc.midi = true; if(loc.el){ loc.el.pause(); }
    await locId(t); if(me !== loc.tok || !loc.on || loc.q[i] !== t) return;
    try{
      const parsed = midiParse(new Uint8Array(await t.file.arrayBuffer()));
      if(parsed.title && parsed.title !== "MIDI Sequence") t.name = locStr(parsed.title);
      t.artists = t.artists || "Standard MIDI"; t.duration_ms = Math.round((parsed.dur || 0)*1000);
      midiCheckEgg(t.file.name, parsed);
      loc.i = i; S.ctx = null; S.deviceName = "MIDI SYNTH"; S.nextId = null;
      applyState({ track:locS(t), pos:0, dur:t.duration_ms, playing:true });
      locRowPaint(i); locUpdateDeckMeta(); locRecordRecent(t);
      if(typeof eqSyncBadge === "function") eqSyncBadge();
      midiStart(parsed, { onEnd:() => { if(loc.on && loc.midi && !isSpoilerMasked()) locStep(1, true); } });
      locVol(); loc.midiTimer = setInterval(locSync, 250);
    }catch(e){
      if(me === loc.tok){
        if(isSpoilerMasked()){ const slm = $("#sl_msg"); if(slm) slm.textContent = "Unplayable MIDI track - try Next Song."; }
        else { flash("Bad MIDI file: " + (e?.message || t.file.name)); setTimeout(() => { if(loc.on) locStep(1, true); }, 500); }
      }
    }
    return;
  }
  loc.midi = false;
  const a = locEl();
  await Promise.all([locTags(t), locId(t)]);
  if(me !== loc.tok || !loc.on || loc.q[i] !== t) return;
  loc.i = i;
  if(loc.url) URL.revokeObjectURL(loc.url);
  loc.url = URL.createObjectURL(t.file);
  a.src = loc.url;
  locApplySpeed();
  S.ctx = null; S.deviceName = "THIS PC"; S.nextId = null;
  applyState({ track:locS(t), pos:0, dur:t.duration_ms || 0, playing:false });
  locRowPaint(i); locUpdateDeckMeta();
  if(typeof eqSyncBadge === "function") eqSyncBadge();
  const masked = isSpoilerMasked();
  if(!masked){
    locRecordRecent(t);
    if(typeof eqAutoLoad === "function") eqAutoLoad(t.uri);
  }
  try{ await a.play(); }catch(e){
    if(me === loc.tok && e?.name !== "AbortError"){
      const nowMasked = isSpoilerMasked();
      const msg = nowMasked ? "Couldn't start snippet - click the page once, then retry" : "Couldn't start " + t.file.name + (e?.name === "NotAllowedError" ? ": click the page once, then play" : "");
      flash(msg);
      if(nowMasked && $("#sl_msg")) $("#sl_msg").textContent = msg;
    }
  }
  locSync();
  if(!masked) locPrefetch(i);
}

function locPrefetch(i){ for(const t of loc.q.slice(i + 1, i + 3)) locTags(t).then(() => locRowPaint(loc.q.indexOf(t))); }

function locStep(d, auto){
  const n = loc.q.length;
  if(!n || (!loc.el && !loc.midi)) return;
  if(d < 0){
    while(loc.history.length){
      const prev = loc.history.pop();
      if(Number.isInteger(prev) && prev >= 0 && prev < n && prev !== loc.i){
        return locPlay(prev, { fromHistory:true });
      }
    }
    const target = loc.i - 1 < 0 ? (S.repeat === "context" ? n - 1 : 0) : loc.i - 1;
    return locPlay(target, { fromHistory:true });
  }
  if(auto && S.repeat === "track") return locPlay(loc.i, { fromHistory:true });
  while(loc.upNext.length){
    const queued = loc.upNext.shift();
    const qi = loc.q.indexOf(queued);
    if(qi >= 0){
      if(typeof view === "string" && view === "queue" && !tok && typeof loadQueue === "function") setTimeout(loadQueue, 0);
      return locPlay(qi);
    }
  }
  if(S.shuffle && n > 1){
    loc.shufDeck = loc.shufDeck.filter(idx => Number.isInteger(idx) && idx >= 0 && idx < n && idx !== loc.i);
    if(!loc.shufDeck.length){
      if(auto && S.repeat !== "context"){
        loc.midi ? midiPause() : loc.el?.pause();
        locSync();
        return;
      }
      loc.shufDeck = locBuildShuffleDeck(n, loc.i);
    }
    const nextIdx = loc.shufDeck.shift();
    if(nextIdx !== undefined) return locPlay(nextIdx);
  }
  let i = loc.i + d;
  if(i >= n){
    if(S.repeat === "context") i = 0;
    else { loc.midi ? midiPause() : loc.el?.pause(); locSync(); return; }
  }
  return locPlay(Math.max(0, i));
}

/* ---- Local Up-Next Queue & Library Management ---- */
function locQueueAdd(idx, front = false){
  const t = loc.q[idx];
  if(!t) return false;
  if(front) loc.upNext.unshift(t);
  else loc.upNext.push(t);
  if(loc.upNext.length > 500) loc.upNext.length = 500;
  flashTitle((front ? "PLAY NEXT: " : "QUEUED: ") + (t.name || t.file?.name || "TRACK").toUpperCase());
  if(typeof view === "string" && view === "queue" && !tok && typeof loadQueue === "function") loadQueue();
  return true;
}
function locQueueRemove(qi){
  if(qi < 0 || qi >= loc.upNext.length) return false;
  loc.upNext.splice(qi, 1);
  if(typeof view === "string" && view === "queue" && !tok && typeof loadQueue === "function") loadQueue();
  return true;
}
function locQueueMove(qi, delta){
  const ni = qi + delta;
  if(qi < 0 || qi >= loc.upNext.length || ni < 0 || ni >= loc.upNext.length) return false;
  const tmp = loc.upNext[qi]; loc.upNext[qi] = loc.upNext[ni]; loc.upNext[ni] = tmp;
  if(typeof view === "string" && view === "queue" && !tok && typeof loadQueue === "function") loadQueue();
  return true;
}
function locQueueClear(){
  loc.upNext = [];
  flashTitle("UP-NEXT QUEUE CLEARED");
  if(typeof view === "string" && view === "queue" && !tok && typeof loadQueue === "function") loadQueue();
}

function locMoveTrack(idx, delta){
  const ni = idx + delta;
  if(idx < 0 || idx >= loc.q.length || ni < 0 || ni >= loc.q.length) return false;
  const curTrack = loc.i >= 0 ? loc.q[loc.i] : null;
  const tmp = loc.q[idx]; loc.q[idx] = loc.q[ni]; loc.q[ni] = tmp;
  if(curTrack) loc.i = loc.q.indexOf(curTrack);
  loc.shufDeck = S.shuffle && loc.q.length > 1 ? locBuildShuffleDeck(loc.q.length, loc.i) : [];
  if(typeof view === "string" && view === "local") locView();
  return true;
}

function locRemoveTrack(idx){
  if(idx < 0 || idx >= loc.q.length) return false;
  const [removed] = loc.q.splice(idx, 1);
  if(removed){
    if(removed.art) try{ URL.revokeObjectURL(removed.art); }catch{}
    loc.upNext = loc.upNext.filter(x => x !== removed);
  }
  if(loc.i === idx){
    if(loc.on){
      if(loc.q.length) locPlay(Math.min(idx, loc.q.length - 1), { fromHistory:true });
      else locOff();
    } else loc.i = -1;
  } else if(loc.i > idx){
    loc.i--;
  }
  loc.history = [];
  loc.shufDeck = S.shuffle && loc.q.length > 1 ? locBuildShuffleDeck(loc.q.length, loc.i) : [];
  if(typeof view === "string" && view === "local") locView();
  else if(typeof view === "string" && view === "lists" && !tok && typeof loadLists === "function") loadLists();
  return true;
}

function locClearLibrary(){
  if(loc.on) locOff();
  loc.q.forEach(t => t.art && URL.revokeObjectURL(t.art));
  loc.q = []; loc.i = -1; loc.upNext = []; loc.history = []; loc.shufDeck = []; loc.lrc = new Map(); loc.sortMode = "order";
  flash("Local library cleared");
  if(!tok && typeof loadLists === "function") setView("lists");
}

function locSortLibrary(mode = "order"){
  const allowed = ["order", "title", "artist", "album", "year", "duration"];
  const m = allowed.includes(mode) ? mode : "order";
  loc.sortMode = m;
  const curTrack = loc.i >= 0 ? loc.q[loc.i] : null;
  const nat = new Intl.Collator(undefined, { numeric:true, sensitivity:"base" });
  loc.q.sort((a, b) => {
    if(m === "title") return nat.compare(a.name || a.file?.name || "", b.name || b.file?.name || "") || (a._ord - b._ord);
    if(m === "artist") return nat.compare(a.artists || "", b.artists || "") || nat.compare(a.album || "", b.album || "") || (a.track - b.track) || nat.compare(a.name || "", b.name || "");
    if(m === "album") return nat.compare(a.album || "", b.album || "") || (a.track - b.track) || nat.compare(a.name || "", b.name || "");
    if(m === "year") return nat.compare(b.year || "", a.year || "") || nat.compare(a.artists || "", b.artists || "") || nat.compare(a.name || "", b.name || "");
    if(m === "duration") return (b.duration_ms || 0) - (a.duration_ms || 0) || (a._ord - b._ord);
    return (a._ord || 0) - (b._ord || 0);
  });
  if(curTrack) loc.i = loc.q.indexOf(curTrack);
  loc.history = [];
  if(S.shuffle && loc.q.length > 1) loc.shufDeck = locBuildShuffleDeck(loc.q.length, loc.i);
  if(typeof flashTitle === "function") flashTitle("SORTED BY: " + m.toUpperCase());
  if(typeof view === "string" && view === "local") locView();
  return m;
}

/* switching back: anything that plays from Spotify (a list, a search, an egg) stops the file first */
function locOff(){
  if(!loc.on) return;
  loc.tok++; loc.on = false; loc.midi = false;
  clearInterval(loc.midiTimer); loc.midiTimer = 0;
  locClearLoop(true);
  locSyncDspTimer();
  if(typeof midiStop === "function") midiStop();
  if(loc.el){ loc.el.pause(); loc.el.removeAttribute("src"); try{ loc.el.load(); }catch{} }
  if(loc.url){ URL.revokeObjectURL(loc.url); loc.url = ""; }
  srcMode = "synth"; setSource("synth"); S.deviceName = "";
  applyState({ playing:false });
  locUpdateDeckMeta();
  if(typeof eqSyncBadge === "function") eqSyncBadge();
  if(tok) setTimeout(poll, 300);
}

const locCtl = {
  play:async () => { if(loc.midi){ midiResume(); locSync(); return; } if(!loc.el?.getAttribute("src")) return locPlay(Math.max(0, loc.i)); await loc.el.play().catch(() => {}); },
  pause:async () => { if(loc.midi){ midiPause(); locSync(); return; } loc.el?.pause(); },
  stop:async () => { if(loc.midi){ midiStop(); locSync(); return; } if(loc.el){ loc.el.pause(); loc.el.currentTime = 0; } locSync(); },
  next:async () => locStep(1),
  prev:async () => { if(loc.midi){ if(midiPosSec() > 3){ midiSeek(0); locSync(); } else return locStep(-1); return; } if(loc.el && loc.el.currentTime > 3){ loc.el.currentTime = 0; locSync(); } else return locStep(-1); },
  seek:async ms => { if(loc.midi){ midiSeek(ms/1000); locSync(); return; } if(loc.el) loc.el.currentTime = Math.max(0, ms/1000); locSync(); },
  shuffle:async force => {
    S.shuffle = force ?? !S.shuffle;
    LS.set("ra_locshuf", !!S.shuffle);
    loc.shufDeck = S.shuffle && loc.q.length > 1 ? locBuildShuffleDeck(loc.q.length, loc.i) : [];
    renderToggles();
  },
  repeat:async () => {
    const o = ["off", "context", "track"];
    S.repeat = o[(o.indexOf(S.repeat) + 1) % 3];
    LS.set("ra_locrep", S.repeat);
    renderToggles();
  }
};
const locSpot = { ...ctl };
for(const k of Object.keys(locCtl)) ctl[k] = (...a) => (loc.on || (!tok && (k === "shuffle" || k === "repeat"))) ? locCtl[k](...a) : locSpot[k](...a);
ctl.playCtx = (...a) => { locOff(); return locSpot.playCtx(...a); };

/* ---- picking ---- */
function locPick(dir, add){
  if(dir && window.showDirectoryPicker) return locDirPick(add);
  const inp = Object.assign(document.createElement("input"), { type:"file", multiple:true, accept:"audio/*,.mp3,.m4a,.flac,.ogg,.opus,.wav,.webm,.lrc,.mid,.midi" });
  if(dir) inp.webkitdirectory = true;
  inp.onchange = () => { if(inp.files.length) locTake(inp.files, add); };
  inp.click();
}
async function locTake(files, add){
  const was = loc.q.length, r = locAdd(files, add);
  if(!r.n) return flash("No songs this browser can play there" + (r.skipped ? " (" + r.skipped + " it can't play)" : ""));
  flash(r.n + " song" + (r.n === 1 ? "" : "s") + " from this PC" + (r.skipped ? " · " + r.skipped + " this browser can't play" : "") + ". Nothing is uploaded.");
  showWin("pl", true); nav(locView, true);
  if(!add || !loc.on) return locPlay(add ? was : 0);
}
async function locWalk(h, out, path, depth){
  if(depth > 8) return;
  for await(const [n, e] of h.entries()){
    if(out.length >= LOC_MAX*2) return;
    if(e.kind === "directory") await locWalk(e, out, path + n + "/", depth + 1);
    else if(LOC_EXT.test(n) || /\.lrc$/i.test(n) || (typeof MIDI_EXT !== "undefined" && MIDI_EXT.test(n))){
      const f = await e.getFile(); Object.defineProperty(f, "webkitRelativePath", { value:path + n }); out.push(f);
    }
  }
}
async function locFromDir(h, add){ const files = []; try{ await locWalk(h, files, h.name + "/", 0); }catch{ return flash("Couldn't read that folder"); } loc.dirName = h.name; return locTake(files, add); }
async function locDirPick(add){ let h; try{ h = await window.showDirectoryPicker({ id:"dayamp-music", mode:"read" }); }catch{ return; }
  await kvDb("put", "locdir", h); return locFromDir(h, add); }   /* kept so one click plays it again after a reload; the browser asks each time */
async function locAgain(){ const h = await kvDb("get", "locdir"); if(!h?.requestPermission) return flash("That folder isn't remembered any more");
  try{ if(await h.queryPermission({ mode:"read" }) !== "granted" && await h.requestPermission({ mode:"read" }) !== "granted") return flash("The browser didn't allow the folder"); }catch{ return; }
  return locFromDir(h); }
kvDb("get", "locdir").then(h => { if(h && typeof h.name === "string") loc.dirName = h.name; });

function locRows(){
  const a = (label, right, act) => ({ kind:"act", singleClick:true, label, right, act });
  const totMs = locTotalDurMs();
  const countBadge = loc.q.length + (totMs > 0 && typeof fmt === "function" ? " · " + fmt(totMs) : "");
  return [
    a("▸ Play files from this PC…", "FILES", () => locPick(false)),
    a("▸ Play a folder from this PC…", "FOLDER", () => locPick(true)),
    ...(loc.dirName && window.showDirectoryPicker ? [a("▸ Play “" + loc.dirName.slice(0, 40) + "” again", "FOLDER", locAgain)] : []),
    ...(loc.q.length ? [
      a("▸ Songs from this PC", countBadge, () => nav(locView, true)),
      a("▸ + Add more files to library…", "APPEND", () => locPick(false, true)),
      ...(typeof plOpenToolsMenu === "function" ? [a("▸ Library Tools (Sort · .m3u · Clear)…", loc.sortMode.toUpperCase(), (_, ev) => plOpenToolsMenu(ev))] : [])
    ] : [])
  ];
}

function locMakeRow(t, i){
  return {
    kind:"local", locIdx:i, trackObj:t, num:true,
    get label(){ return (t.artists ? t.artists + " - " : "") + (t.name || t.file.name); },
    get right(){
      const dur = t.duration_ms ? fmt(t.duration_ms) : "";
      return t.year && dur ? (t.year + " · " + dur) : (dur || t.year || "");
    },
    get uri(){ return t.uri || "local#" + i; },
    get searchText(){ return [t.name, t.artists, t.album, t.year, t.genre, t.file?.name].filter(Boolean).join(" ").toLowerCase(); },
    get tooltip(){
      const parts = [(t.artists ? t.artists + " - " : "") + (t.name || t.file?.name || "")];
      if(t.album) parts.push("Album: " + t.album);
      if(t.year) parts.push("Year: " + t.year);
      if(t.genre) parts.push("Genre: " + t.genre);
      if(t.track) parts.push("Track #" + t.track);
      if(t.lyrics) parts.push("Embedded lyrics");
      return parts.join(" · ");
    },
    act:() => locPlay(i)
  };
}

function locView(){
  view = "local"; markView("lists");
  const totMs = locTotalDurMs();
  const totTxt = totMs > 0 && typeof fmt === "function" ? " · " + fmt(totMs) : "";
  renderRows(
    loc.q.map((t, i) => locMakeRow(t, i)),
    loc.q.length + " songs from this PC" + totTxt + " · double-click to play · right-click for queue/tags" + (loc.skipped ? " · " + loc.skipped + " skipped" : "")
  );
  (async () => {
    for(const t of loc.q.slice(0, 300)){
      if(view !== "local") return;
      if(!t.tags){ await locTags(t); locRowPaint(loc.q.indexOf(t)); }
    }
  })();
}

function locRowPaint(i){
  if(view !== "local" || i < 0) return;
  const d = $$("#list .row")[i], r = rows[i];
  if(!d || !r) return;
  d.querySelector(".n").textContent = (i + 1) + ". " + r.label;
  d.querySelector(".t").textContent = r.right;
  if(r.tooltip) d.title = r.tooltip;
  highlightCurrent();
  if(typeof paintHearts === "function") paintHearts();
}

/* lyrics for a file: timed .lrc of the same name beside it, or embedded tag lyrics (USLT/LYRICS/©lyr) */
async function locLyrics(t){
  if(!(vis.lyr || kara || (typeof tvLyricsActive === "function" && tvLyricsActive())) || lyrFor === t.uri) return;
  lyrFor = t.uri; lyr = null; lyrIdx = -1; lyrOff = 0;
  const q = loc.q.find(x => x.uri === t.uri) || (loc.i >= 0 && loc.q[loc.i]?.uri === t.uri ? loc.q[loc.i] : null);
  const f = q && loc.lrc.get(locDir(q.file) + "/" + locBase(q.file));
  let res = { none:true, local:true };
  if(f && typeof parseLRC === "function"){
    try{
      const s = (await f.text()).slice(0, LOC_LRC);
      const lines = parseLRC(s).slice(0, 2000).map(l => ({ t:l.t, text:locStr(l.text, 300) }));
      if(lines.length) res = { synced:true, lines, local:true };
    }catch{}
  }
  if(res.none && q){
    if(!q.tags) try{ await locTags(q); }catch{}
    if(q.lyrics){
      const raw = String(q.lyrics).slice(0, LOC_LRC);
      const syncedLines = typeof parseLRC === "function" ? parseLRC(raw).slice(0, 2000).map(l => ({ t:l.t, text:locStr(l.text, 300) })) : [];
      if(syncedLines.length){
        res = { synced:true, lines:syncedLines, local:true, embedded:true };
      } else {
        const plain = raw.split(/\r?\n/).map(s => locStr(s, 300)).filter(Boolean).slice(0, 2000);
        if(plain.length) res = { synced:false, lines:plain.map(text => ({ text })), local:true, embedded:true };
      }
    }
  }
  if(lyrFor !== t.uri) return;
  lyr = res;
  if(typeof renderLyrics === "function") renderLyrics();
}
const LOC_OFF = "A file from this PC: nothing about it is looked up online";

/* ---- OS media keys / lock-screen controls ---- */
function updateMedia(){
  const masked = isSpoilerMasked();
  try{ if("mediaSession" in navigator){ const t = S.track;
    if(masked){
      if(updateMedia.u !== "__songless_masked__"){ updateMedia.u = "__songless_masked__";
        navigator.mediaSession.metadata = typeof MediaMetadata === "function" ? new MediaMetadata({ title:"Mystery Track", artist:"Dayless Buzz-In", album:"DayAmp Spoiler Shield", artwork:[] }) : null; }
    }else if(updateMedia.u !== t?.uri){ updateMedia.u = t?.uri;
      navigator.mediaSession.metadata = t ? new MediaMetadata({ title:t.name, artist:t.artists, album:t.album || "", artwork:t.artBig ? [{ src:t.artBig, sizes:"640x640", type:"image/jpeg" }] : [] }) : null; }
    navigator.mediaSession.playbackState = S.playing ? "playing" : "paused"; } }catch{}
  finally{ const t = S.track, ttl = masked ? "Dayless Mystery Round - DayAmp" : (t ? (S.playing ? "▶ " : "❚❚ ") + t.artists + " – " + t.name + " · DayAmp" : "DayAmp — a classic skin for Spotify"); if(document.title !== ttl) document.title = ttl; }
  if(typeof partyStageSyncBar === "function" && typeof partyStageOn === "function" && partyStageOn()) partyStageSyncBar();
}
if("mediaSession" in navigator) for(const [a,f] of [["play",()=>ctl.play()],["pause",()=>ctl.pause()],["nexttrack",()=>ctl.next()],["previoustrack",()=>ctl.prev()],["seekto",d=>ctl.seek(d.seekTime*1000)]])
  try{ navigator.mediaSession.setActionHandler(a, f); }catch{}

/* ---- sleep timer ---- */
let sleepAt = 0, sleepEnd = false;
function setSleep(m){ sleepEnd = m === "end"; sleepAt = typeof m === "number" && m ? Date.now() + m*60000 : 0;
  flash(sleepEnd ? "Sleep timer: stopping after this track" : sleepAt ? "Sleep timer: " + m + " minutes" : "Sleep timer off"); }
function goodnight(){ sleepAt = 0; sleepEnd = false; ctl.pause().then(() => setTimeout(() => { locVol(); if(player) player.setVolume(S.volume/100).catch(()=>{}); }, 800)); flash("Sleep timer - goodnight"); }
setInterval(() => {
  if(sleepEnd && S.playing && S.dur && S.dur - curPos() < 1300) return goodnight();
  if(!sleepAt) return; const left = sleepAt - Date.now();
  if(left <= 0) goodnight(); else if(left < 10000){ if(loc.on && loc.gain) loc.gain.gain.value = (S.volume/100)*(left/10000); if(S.deviceId === myDevice && player) player.setVolume(S.volume/100*left/10000).catch(()=>{}); }
}, 1000);

/* ---- patina: the buttons you press most wear down ---- */
const wear = plainObj(LS.get("ra_wear"));
function paintWear(){ $$(".tr").forEach(b => { const cnt = clampNum(wear[b.id], 0, 1e6, 0); b.style.setProperty("--wear", Math.min(1, Math.log10(1+cnt)/3).toFixed(3)); }); document.body.classList.toggle("patina", fx.patina); }
$$(".tr").forEach(b => b.addEventListener("click", () => { wear[b.id] = Math.round(clampNum(wear[b.id], 0, 1e6, 0))+1; LS.set("ra_wear", wear); paintWear(); }));

/* ================= sliders (accessible + wheel + dblclick reset) ================= */
function hslider(el, { get, onInput, onChange, onCancel, knobW=14, label="", step=0.05, bigStep=0.15, resetVal=null, formatVal=null }){
  const knob = el.querySelector(".knob");
  el.tabIndex = 0;
  el.setAttribute("role", "slider");
  if(label) el.setAttribute("aria-label", label);
  el.setAttribute("aria-valuemin", "0");
  el.setAttribute("aria-valuemax", "100");
  const syncAria = v => {
    const pct = Math.round(Math.max(0, Math.min(1, v)) * 100);
    el.setAttribute("aria-valuenow", String(pct));
    if(typeof formatVal === "function") el.setAttribute("aria-valuetext", formatVal(v));
  };
  const set = v => {
    const cv = Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
    knob.style.left = (knobW===14 ? cv*el.clientWidth : cv*(el.clientWidth-knobW)) + "px";
    syncAria(cv);
  };
  const valFrom = e => { const r = el.getBoundingClientRect(); return r.width > 0 ? Math.max(0, Math.min(1, (e.clientX-r.left)/r.width)) : get(); };
  const cancel = () => { if(!el._drag) return; el._drag = false; onCancel ? onCancel(get()) : onChange?.(get()); };
  const apply = v => { const cv = Math.max(0, Math.min(1, v)); set(cv); onInput?.(cv); onChange?.(cv); };
  el.addEventListener("pointerdown", e => { el.setPointerCapture(e.pointerId); el._drag=true; const v=valFrom(e); set(v); onInput?.(v); });
  el.addEventListener("pointermove", e => { if(!el._drag) return; const v=valFrom(e); set(v); onInput?.(v); });
  el.addEventListener("pointerup", e => { if(!el._drag) return; el._drag=false; onChange?.(valFrom(e)); });
  el.addEventListener("pointercancel", cancel);
  el.addEventListener("lostpointercapture", cancel);
  el.addEventListener("wheel", e => {
    e.preventDefault(); e.stopPropagation();
    const dir = e.deltaY < 0 ? 1 : -1;
    apply(get() + dir * step);
  }, { passive:false });
  el.addEventListener("keydown", e => {
    let next = null;
    if(e.key === "ArrowRight" || e.key === "ArrowUp") next = get() + step;
    else if(e.key === "ArrowLeft" || e.key === "ArrowDown") next = get() - step;
    else if(e.key === "PageUp") next = get() + bigStep;
    else if(e.key === "PageDown") next = get() - bigStep;
    else if(e.key === "Home") next = resetVal !== null ? resetVal : 0;
    else if(e.key === "End") next = resetVal !== null ? resetVal : 1;
    else if(e.key === "0" && resetVal !== null) next = resetVal;
    if(next === null) return;
    e.preventDefault(); e.stopPropagation();
    apply(next);
  });
  if(resetVal !== null){
    el.addEventListener("dblclick", e => { e.preventDefault(); e.stopPropagation(); apply(resetVal); });
  }
  set(get()); return set;
}
let volDragging = false, volTimer = null;
let _volLastNonZero = S.volume > 0 ? S.volume : 70;
const setVolKnobRaw = hslider($("#vol"), {
  label:"Volume", step:0.05, bigStep:0.15, formatVal:v => Math.round(v*100) + "%",
  get:()=>S.volume/100,
  onInput: v => {
    volDragging = true;
    S.volume = Math.round(v*100);
    if(S.volume > 0) _volLastNonZero = S.volume;
    syncAllVolUi();
    flashTitle("VOLUME: "+S.volume+"%");
    clearTimeout(volTimer); volTimer=setTimeout(sendVol,150);
  },
  onChange: () => { volDragging = false; sendVol(); },
  onCancel: () => { volDragging = false; sendVol(); }
});
function masterVolScale(){
  const raw = typeof S === "object" && S ? Number(S.volume) : 70;
  return Math.max(0, Math.min(1, Number.isFinite(raw) ? raw / 100 : 0.7));
}
function volSpeakerSvg(pct){
  const p = Number(pct) || 0;
  if(p <= 0){
    return '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M2 6h3l4-3v10L5 10H2z" fill="currentColor"/><path d="M11.5 5.5l3 5m0-5l-3 5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
  }
  const wave2 = p > 50 ? '<path d="M13 3.8a6.2 6.2 0 0 1 0 8.4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>' : "";
  return `<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M2 6h3l4-3v10L5 10H2z" fill="currentColor"/><path d="M11 5.6a3.4 3.4 0 0 1 0 4.8" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>${wave2}</svg>`;
}
function renderVolPillHtml(idPrefix, opts = {}){
  const defPct = Math.round(masterVolScale() * 100);
  const pct = Math.max(0, Math.min(100, Math.round(Number.isFinite(Number(opts.val)) ? Number(opts.val) : defPct)));
  const scope = opts.local ? "local" : "master";
  const cls = "da_vol_pill" + (opts.compact ? " da_vol_compact" : "") + (opts.cls ? " " + opts.cls : "");
  const title = String(opts.title || opts.label || "Volume").replace(/"/g, "&quot;");
  const aria = String(opts.ariaLabel || opts.label || "Volume").replace(/"/g, "&quot;");
  return `<span class="${cls}" data-vol-pill="${scope}" title="${title}"><button type="button" id="${idPrefix}_mute" class="da_vol_mute${pct <= 0 ? " muted" : ""}" data-vol-mute="${scope}" aria-label="Mute or unmute" aria-pressed="${pct <= 0 ? "true" : "false"}">${volSpeakerSvg(pct)}</button><input id="${idPrefix}" class="da_vol_rng" type="range" min="0" max="100" step="1" value="${pct}" data-vol-slider="${scope}" aria-label="${aria}"><span id="${idPrefix}_val" class="da_vol_val" data-vol-val="${scope}">${pct}%</span></span>`;
}
function syncAllVolUi(skipEl = null){
  if(typeof document === "undefined") return;
  const pct = Math.max(0, Math.min(100, Math.round(masterVolScale() * 100)));
  const pctStr = String(pct);
  const txt = pct + "%";
  const svg = volSpeakerSvg(pct);
  document.querySelectorAll?.('[data-vol-slider="master"]')?.forEach?.(el => {
    if(el !== skipEl && el.value !== pctStr) el.value = pctStr;
  });
  document.querySelectorAll?.('[data-vol-val="master"]')?.forEach?.(el => {
    if(el.textContent !== txt) el.textContent = txt;
  });
  document.querySelectorAll?.('[data-vol-mute="master"]')?.forEach?.(btn => {
    btn.classList?.toggle?.("muted", pct <= 0);
    btn.setAttribute?.("aria-pressed", pct <= 0 ? "true" : "false");
    if(btn.dataset?.volPct !== pctStr){
      if(btn.dataset) btn.dataset.volPct = pctStr;
      btn.innerHTML = svg;
    }
  });
}
function setMasterVol(pct, opts = {}){
  const raw = Number(pct);
  if(!Number.isFinite(raw)) return S.volume;
  const v = Math.max(0, Math.min(100, Math.round(raw)));
  if(v > 0) _volLastNonZero = v;
  S.volume = v;
  setVolKnobRaw(v / 100);
  locVol();
  if(typeof partyStageSyncVol === "function") partyStageSyncVol();
  syncAllVolUi(opts.skipEl || null);
  if(opts.flash !== false && typeof flashTitle === "function") flashTitle("VOLUME: " + v + "%");
  clearTimeout(volTimer);
  if(opts.commit) sendVol();
  else volTimer = setTimeout(sendVol, 120);
  return v;
}
function toggleMasterMute(){
  if(S.volume > 0){
    _volLastNonZero = S.volume;
    return setMasterVol(0, { commit:true });
  }
  return setMasterVol(_volLastNonZero || 70, { commit:true });
}
function wireVolPill(root, idPrefix, opts = {}){
  const q = sel => (root && typeof root.querySelector === "function" ? root.querySelector(sel) : null) || (typeof $ === "function" ? $(sel) : null);
  const rng = q("#" + idPrefix);
  const muteBtn = q("#" + idPrefix + "_mute");
  const valEl = q("#" + idPrefix + "_val");
  const pill = rng?.closest?.(".da_vol_pill") || muteBtn?.closest?.(".da_vol_pill") || null;
  const stopEv = ev => { ev?.stopPropagation?.(); };
  if(pill && typeof pill.addEventListener === "function"){
    pill.addEventListener("pointerdown", stopEv);
    pill.addEventListener("click", stopEv);
    pill.addEventListener("dblclick", stopEv);
  }
  const paintLocal = (pct, skipEl = null) => {
    const p = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
    if(rng && rng !== skipEl) rng.value = String(p);
    if(valEl) valEl.textContent = p + "%";
    if(muteBtn){
      muteBtn.classList?.toggle?.("muted", p <= 0);
      muteBtn.setAttribute?.("aria-pressed", p <= 0 ? "true" : "false");
      muteBtn.innerHTML = volSpeakerSvg(p);
    }
  };
  let localLastNonZero = rng && Number(rng.value) > 0 ? Math.round(Number(rng.value)) : 80;
  if(opts.onSet){
    if(rng){
      rng.oninput = () => {
        const p = Math.max(0, Math.min(100, Math.round(Number(rng.value) || 0)));
        if(p > 0) localLastNonZero = p;
        paintLocal(p, rng);
        opts.onSet(p, false);
      };
      rng.onchange = () => {
        const p = Math.max(0, Math.min(100, Math.round(Number(rng.value) || 0)));
        if(p > 0) localLastNonZero = p;
        paintLocal(p, rng);
        opts.onSet(p, true);
        rng.blur?.();
      };
      rng.onpointerup = () => { rng.blur?.(); };
      rng.onkeydown = e => { if(e?.key === "Escape"){ e.stopPropagation?.(); rng.blur?.(); } };
    }
    if(muteBtn){
      muteBtn.onclick = ev => {
        ev?.stopPropagation?.();
        const cur = rng ? Math.round(Number(rng.value) || 0) : 0;
        const next = cur > 0 ? 0 : (localLastNonZero || 80);
        if(cur > 0) localLastNonZero = cur;
        paintLocal(next);
        opts.onSet(next, true);
        muteBtn.blur?.();
      };
    }
    return paintLocal;
  }
  syncAllVolUi();
  if(rng){
    rng.oninput = () => {
      const v = setMasterVol(Number(rng.value), { skipEl:rng, commit:false });
      opts.onChange?.(v);
    };
    rng.onchange = () => {
      const v = setMasterVol(Number(rng.value), { skipEl:rng, commit:true });
      rng.blur?.();
      opts.onChange?.(v);
    };
    rng.onpointerup = () => { rng.blur?.(); };
    rng.onkeydown = e => { if(e?.key === "Escape"){ e.stopPropagation?.(); rng.blur?.(); } };
  }
  if(muteBtn){
    muteBtn.onclick = ev => {
      ev?.stopPropagation?.();
      const v = toggleMasterMute();
      muteBtn.blur?.();
      opts.onChange?.(v);
    };
  }
  return () => syncAllVolUi();
}
function setVolKnob(){ setVolKnobRaw(S.volume/100); syncAllVolUi(); }
function sendVol(){ LS.set("ra_vol", S.volume); locVol(); if(loc.on) return;
  if(S.deviceId === myDevice && player) player.setVolume(S.volume/100).catch(()=>{});
  else if(S.deviceId) api("/me/player/volume?volume_percent="+S.volume+"&"+dev(),{method:"PUT"}).catch(e=>flash(e.message)); }
let bal = 0.5;
hslider($("#bal"), {
  label:"Stereo balance (double-click to center)", step:0.1, bigStep:0.25, resetVal:0.5,
  formatVal:v => { const p = Math.round((v - .5)*200); return p === 0 ? "Center" : Math.abs(p) + "% " + (p < 0 ? "Left" : "Right"); },
  get:()=>bal,
  onInput:v=>{ bal = Math.abs(v-.5)<.045 ? .5 : v; const p=Math.round((bal-.5)*200); flashTitle("BALANCE: " + (p===0 ? "CENTER" : Math.abs(p)+"% "+(p<0?"LEFT":"RIGHT"))); locApplyEq(); }
});
let seekPreview = 0;
const setPosKnob = hslider($("#pos"), {
  knobW:29, label:"Seek position", step:0.02, bigStep:0.1,
  formatVal:v => S.dur && typeof fmt === "function" ? fmt(v*S.dur) + " / " + fmt(S.dur) : Math.round(v*100) + "%",
  get:()=> S.dur ? Math.max(0, Math.min(1, curPos()/S.dur)) : 0,
  onInput: v => { seeking = true; seekPreview = v*S.dur; flashTitle("SEEK TO: "+fmt(seekPreview)+"/"+fmt(S.dur)); },
  onChange: v => { seeking = false; if(S.dur) ctl.seek(v*S.dur); },
  onCancel: () => { seeking = false; }
});

/* ================= audio engine (feeds the visuals; never audible except tuner static) ================= */
let ac = null, vizIn, an, fbuf, tbuf, synthBus, noiseBuf, staticGain, liveSrc = null, livePre = null, liveComp = null, liveStream = null, srcMode = "synth", synthTimer = null;
let tapTimes = [], lockedBpm = 0, micBoost = clampNum(LS.get("ra_micboost"), 1, 4, 2.2);
const bpmMap = plainObj(LS.get("ra_bpmmap"));
function setMicBoost(v){
  micBoost = clampNum(v, 1, 4, 2.2);
  LS.set("ra_micboost", micBoost);
  if(livePre && ac) try{ livePre.gain.setTargetAtTime(micBoost, ac.currentTime, .02); }catch{}
  if(typeof flash === "function") flash("Room Mic preamp: " + micBoost.toFixed(1) + "x");
}
function tapBeatSync(){
  initAudio();
  const now = performance.now();
  if(tapTimes.length && now - tapTimes[tapTimes.length - 1] > 2400) tapTimes.length = 0;
  tapTimes.push(now);
  if(tapTimes.length > 6) tapTimes.shift();
  if(tapTimes.length >= 2){
    const diffs = [];
    for(let i = 1; i < tapTimes.length; i++) diffs.push(tapTimes[i] - tapTimes[i - 1]);
    diffs.sort((a, b) => a - b);
    const med = diffs[diffs.length >> 1] || 500;
    lockedBpm = Math.round(clampNum(60000/med, 55, 200, 120));
    if(ac) nextBeat = ac.currentTime;
    beatN = 0;
    if(S.track?.uri){
      bpmMap[S.track.uri] = lockedBpm;
      const ks = Object.keys(bpmMap);
      if(ks.length > 200) for(const o of ks.slice(0, ks.length - 200)) delete bpmMap[o];
      LS.set("ra_bpmmap", bpmMap);
    }
    if(typeof flash === "function") flash("Beat locked: " + lockedBpm + " BPM" + (S.track ? " (saved for this song)" : ""), true);
  }else{
    if(ac) nextBeat = ac.currentTime;
    beatN = 0;
    if(typeof flash === "function") flash("Tap 2-4x on the beat to lock visuals to BPM");
  }
  if(typeof fsHudSync === "function") fsHudSync();
  return lockedBpm;
}
function clearTapBeat(){
  lockedBpm = 0; tapTimes.length = 0;
  if(S.track?.uri && Object.hasOwn(bpmMap, S.track.uri)){ delete bpmMap[S.track.uri]; LS.set("ra_bpmmap", bpmMap); }
  if(typeof flash === "function") flash("Beat lock cleared (auto groove)");
  if(typeof fsHudSync === "function") fsHudSync();
}
function initAudio(){
  if(ac){ if(ac.state === "suspended") ac.resume(); return; }
  try{ ac = new (window.AudioContext || window.webkitAudioContext)(); }catch{ return; }
  vizIn = ac.createGain(); an = ac.createAnalyser(); an.fftSize = 512; an.smoothingTimeConstant = .55;
  const mute = ac.createGain(); mute.gain.value = 0; vizIn.connect(an); an.connect(mute); mute.connect(ac.destination);
  synthBus = ac.createGain(); synthBus.connect(vizIn);
  fbuf = new Uint8Array(an.frequencyBinCount); tbuf = new Uint8Array(an.fftSize);
  noiseBuf = ac.createBuffer(1, ac.sampleRate*2, ac.sampleRate); const d = noiseBuf.getChannelData(0); for(let i=0;i<d.length;i++) d[i] = Math.random()*2-1;
  const ns = ac.createBufferSource(); ns.buffer = noiseBuf; ns.loop = true; const bp = ac.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 2400; bp.Q.value = .6;
  staticGain = ac.createGain(); staticGain.gain.value = 0; ns.connect(bp); bp.connect(staticGain); staticGain.connect(ac.destination); ns.start();
  if(!synthTimer) synthTimer = setInterval(synthTick, 100);
  initViz();
}
["pointerdown","keydown"].forEach(ev => document.addEventListener(ev, initAudio));
/* the tuner's radio static: SOFT by default (it used to be about three times louder), FULL, or off */
const HISS = [["off", 0], ["soft", .3], ["full", 1]]; let hiss = HISS.some(h => h[0] === LS.get("ra_hiss")) ? LS.get("ra_hiss") : "soft";
const setStatic = v => { if(ac) staticGain.gain.setTargetAtTime(v * HISS.find(h => h[0] === hiss)[1], ac.currentTime, .06); };
function tone(type,f,t,dur,g,f2){ const o=ac.createOscillator(), v=ac.createGain(); o.type=type; o.frequency.setValueAtTime(f,t); if(f2) o.frequency.exponentialRampToValueAtTime(f2,t+dur);
  v.gain.setValueAtTime(g,t); v.gain.exponentialRampToValueAtTime(.001,t+dur); o.connect(v); v.connect(synthBus); o.start(t); o.stop(t+dur+.02); }
function hit(t,dur,g,hp){ const s=ac.createBufferSource(); s.buffer=noiseBuf; const f=ac.createBiquadFilter(); f.type="highpass"; f.frequency.value=hp; const v=ac.createGain();
  v.gain.setValueAtTime(g,t); v.gain.exponentialRampToValueAtTime(.001,t+dur); s.connect(f); f.connect(v); v.connect(synthBus); s.start(t,Math.random()); s.stop(t+dur+.02); }
let nextBeat = 0, beatN = 0;
function synthTick(){
  const curUri = S.track?.uri || "";
  if(synthTick.uri !== curUri){ synthTick.uri = curUri; lockedBpm = 0; }
  if(!ac || srcMode !== "synth" || !S.playing){ nextBeat = 0; return; }
  // Spotify doesn't expose audio or tempo, so each song gets its own stand-in groove (or user tap-tempo BPM lock)
  const seed = hash(S.track?.id || "x"), savedBpm = curUri ? clampNum(bpmMap[curUri], 55, 200, 0) : 0;
  const bpm = lockedBpm || savedBpm || (86 + seed%54), step = 60/bpm/2, root = 55*Math.pow(2, ((seed>>>4)%12)/12), penta = [0,3,5,7,10];
  if(nextBeat < ac.currentTime) nextBeat = ac.currentTime + .05;
  while(nextBeat < ac.currentTime + .3){
    const t = nextBeat, n = beatN++;
    if(n%2 === 0) tone("sine",150,t,.22,.9,42);
    if(n%4 === 2) hit(t,.14,.5,1500);
    hit(t,.04, n%2 ? .3 : .12, 7000);
    const deg = penta[(seed >>> ((n%8)*3)) % 5]; tone("sawtooth", root*Math.pow(2,deg/12), t, step*.9, .28);
    if(n%16 === 0) [0,7,15].forEach(s => tone("triangle", root*4*Math.pow(2,(s+penta[(seed>>>(n/16%4*2))%5])/12), t, step*15, .1));
    nextBeat += step;
  }
}
async function setSource(m){
  initAudio(); if(!ac) return; if(loc.on){ if(m !== "synth") flash("Playing a file from this PC: MilkDrop and the arrows already hear the file itself"); return; }
  if(livePre){ try{ livePre.disconnect(); }catch{} livePre = null; }
  if(liveComp){ try{ liveComp.disconnect(); }catch{} liveComp = null; }
  if(liveSrc){ try{ liveSrc.disconnect(); }catch{} liveStream?.getTracks?.().forEach(t => t.stop()); liveSrc = null; liveStream = null; }
  srcMode = "synth";
  if(m === "tab" && (!navigator.mediaDevices || typeof navigator.mediaDevices.getDisplayMedia !== "function")){
    if(typeof flash === "function") flash("Mobile browsers block tab-audio capture - switching to Room Mic Preamp (or use Tap Beat on headphones!)", true);
    return setSource("mic");
  }
  if(m !== "synth") try{
    const a = { echoCancellation:false, noiseSuppression:false, autoGainControl:false };
    const st = m === "tab" ? await navigator.mediaDevices.getDisplayMedia({ video:true, audio:a, preferCurrentTab:true }) : await navigator.mediaDevices.getUserMedia({ audio:a });
    if(!st.getAudioTracks().length){ st.getTracks().forEach(t => t.stop()); throw new Error("No audio came through - pick this tab and tick “Also share tab audio”"); }
    liveStream = st; liveSrc = ac.createMediaStreamSource(st);
    if(m === "mic"){
      livePre = ac.createGain(); livePre.gain.value = micBoost;
      if(typeof ac.createDynamicsCompressor === "function"){
        liveComp = ac.createDynamicsCompressor();
        liveComp.threshold.value = -28; liveComp.knee.value = 18; liveComp.ratio.value = 6; liveComp.attack.value = .005; liveComp.release.value = .12;
        liveSrc.connect(livePre); livePre.connect(liveComp); liveComp.connect(vizIn);
      }else{
        liveSrc.connect(livePre); livePre.connect(vizIn);
      }
      flash("Visuals now follow Room Mic (" + micBoost.toFixed(1) + "x preamp)");
    }else{
      liveSrc.connect(vizIn);
      flash("Visuals now react to the real audio");
    }
    srcMode = m;
    st.getTracks().forEach(t => t.onended = () => { if(liveStream === st) setSource("synth"); });
  }catch(e){
    if(m === "tab" && (e?.name === "NotSupportedError" || e?.name === "TypeError")){
      if(typeof flash === "function") flash("Tab audio capture unsupported here - switching to Room Mic Preamp!", true);
      return setSource("mic");
    }
    flash(e.name === "NotAllowedError" ? "Audio capture cancelled" : e.message);
  }
  const b = $("#v_menu"); if(b) b.classList.toggle("on", srcMode !== "synth" || (typeof vizDim === "number" && vizDim < 1) || (typeof calm === "boolean" && calm));
  if(typeof fsHudSync === "function") fsHudSync();
}
