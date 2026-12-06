"use strict";
/* DayAmp UltraStar Sing & Phone Mic Host: .txt chart parser/scorer, live
 * pitch/phrase canvas, Oops I Charted importer, QR generator, and SSE host.
 */
/* Sing: UltraStar .txt charts, bring your own. By default only timing and pitch survive (OIC/USDB lists drop
   syllables immediately). Local .txt files loaded by the user pass { keepLyrics:true } so syllables render locally
   on-device without ever leaving the browser. -> { title, artist, bpm, gap, notes:[{ t, d, m, k, s? }], lines, hasLyrics? }.
   k: n normal, g golden (double), f freestyle (not scored), r rap (timing only), R golden rap. m: MIDI note (UltraStar pitch 0 = C4 = 60). */
const SING_MAX_BYTES = 256*1024, SING_MAX_NOTES = 5000;
function singParse(text, opts = {}){
  text = String(text ?? ""); if(text.length > SING_MAX_BYTES) return null;
  const keepLyrics = !!(opts && opts.keepLyrics);
  const num = v => { const x = Number(String(v).trim().replace(",", ".")); return isFinite(x) ? x : NaN; };
  const head = {}, notes = [], lines = [0]; let rel = false, base = 0, last = -Infinity, ended = false;
  const rows = text.split(/\r?\n/);
  for(const raw of rows){ const trimLine = raw.trim(); if(!trimLine) continue;
    const line = keepLyrics && !/^[:*FRG]/.test(trimLine) ? trimLine : keepLyrics ? raw.replace(/^\s+/, "").replace(/\r$/, "") : trimLine;
    if(line[0] === "#"){ if(notes.length) continue; const i = line.indexOf(":"); if(i < 2) continue; const k = line.slice(1, i).trim().toUpperCase(), v = line.slice(i + 1).trim();
      if(k === "TITLE" || k === "ARTIST") head[k] = simName(v); else if(k === "BPM" || k === "GAP") head[k] = num(v); else if(k === "RELATIVE") rel = /^y/i.test(v); continue; }   /* every other tag (#MP3, #VIDEO ...) is ignored */
    if(!(head.BPM > 0 && head.BPM < 2000)) return null;
    const c = line[0];
    if(c === "E"){ ended = true; break; }
    if(c === "-"){ const f = line.slice(1).trim().split(/\s+/).map(Number); if(!isFinite(f[0])) return null; if(rel) base += isFinite(f[1]) ? f[1] : f[0]; if(notes.length && lines[lines.length - 1] !== notes.length) lines.push(notes.length); continue; }
    const kind = { ":":"n", "*":"g", "F":"f", "R":"r", "G":"R" }[c]; if(!kind) return null;
    let b0, len, pitch, syl = "";
    if(keepLyrics){
      const rm = /^[:*FRG]\s+(-?\d+)\s+(\d+)\s+(-?\d+)(?:\s(.*))?$/.exec(line);
      if(!rm) return null;
      b0 = Number(rm[1]); len = Number(rm[2]); pitch = Number(rm[3]);
      if(typeof rm[4] === "string") syl = rm[4].replace(/[\x00-\x1f\x7f]/g, " ").slice(0, 24);
    }else{
      const f = line.slice(1).trim().split(/\s+/);   /* start, length, pitch; whatever follows (the syllable) is never looked at */
      b0 = Number(f[0]); len = Number(f[1]); pitch = Number(f[2]);
    }
    if(!Number.isInteger(b0) || !Number.isInteger(len) || !Number.isInteger(pitch) || len <= 0 || len > 10000) return null;
    const b = b0 + base, m = pitch + 60; if(m < 0 || m > 127 || b < last) return null; last = b;
    if(notes.length >= SING_MAX_NOTES) return null;
    notes.push(keepLyrics && syl ? { b, len, m, k:kind, s:syl } : { b, len, m, k:kind }); }
  if(!notes.length || !(head.BPM > 0)) return null;
  const beat = 60/(head.BPM*4), gap = isFinite(head.GAP) ? head.GAP/1000 : 0;
  const out = { title:head.TITLE || "", artist:head.ARTIST || "", bpm:head.BPM, gap, ended,
    notes:notes.map(x => { const nt = { t:gap + x.b*beat, d:x.len*beat, m:x.m, k:x.k }; if(x.s) nt.s = x.s; return nt; }), lines };
  if(keepLyrics && notes.some(x => x.s)) out.hasLyrics = true;
  return out;
}
/* each beat of a note is judged once, like UltraStar Play: the median of the beat's frames (octave folded), voiced when at least
   a third of its frames are. One wobble or a dropped frame inside a beat no longer costs anything. F sorted by t. */
const singBeatOf = c => 60/((c && c.bpm > 0 ? c.bpm : 120)*4);
/* Forgiving Stage Mode (default) & Shower Star difficulties vs classic Exact (SS Easy/Med/Pro) opt-ins.
   Stage gives 1.8 semitones full credit, smooth tail out to 4.0 st, 240ms late-start grace, 0.72 clarity gate,
   and a gentle vocal-presence floor so casual singers always see progress and climb the star meter. */
const SING_DIFF_ORDER = ["stage", "shower", "easy", "normal", "hard"];
const SING_DIFFS = {
  stage:  { bar:"STAGE",   name:"Stage (fun Rock Band feel)",  full:1.8, soft:2.2, late:.24, tol:2.2, gate:.72, presence:.28, drive:true,  autoDrive:true },
  just:   { bar:"STAGE",   name:"Stage (fun Rock Band feel)",  full:1.8, soft:2.2, late:.24, tol:2.2, gate:.72, presence:.28, drive:true,  autoDrive:true },
  shower: { bar:"SHOWER",  name:"Shower Star (ultra casual)",  full:2.5, soft:2.5, late:.28, tol:2.8, gate:.65, presence:.45, drive:true,  autoDrive:true },
  easy:   { bar:"SS EASY", name:"Classic Easy (2 semitones)",  full:2.0, soft:0,   late:0,   tol:2.0, gate:.85, presence:0,   drive:false, autoDrive:false },
  normal: { bar:"SS MED",  name:"Classic Medium (1 semitone)", full:1.0, soft:0,   late:0,   tol:1.0, gate:.88, presence:0,   drive:false, autoDrive:false },
  hard:   { bar:"SS PRO",  name:"Classic Pro (0.5 semitone)",  full:.5,  soft:0,   late:0,   tol:.5,  gate:.88, presence:0,   drive:false, autoDrive:false }
};
const SING_TOL = { stage:2.2, just:2.2, shower:2.8, easy:2, normal:1, hard:.5 };
const singDiffCfg = d => typeof d === "string" && Object.hasOwn(SING_DIFFS, d) ? SING_DIFFS[d] : SING_DIFFS.normal;
const singTol = d => singDiffCfg(d).tol;
const singGateOf = d => singDiffCfg(d).gate;
function singNoteBeats(x, F, tol, beat, diff){
  const cfg = typeof diff === "string" && Object.hasOwn(SING_DIFFS, diff) ? SING_DIFFS[diff] : null;
  const nb = Math.max(1, Math.round(x.d/beat)), bd = x.d/nb;
  const soft = cfg ? cfg.soft : 0, late = cfg ? cfg.late : 0, full = cfg ? cfg.full : tol, pres = cfg ? cfg.presence : 0;
  let n = 0, hit = 0;
  const judge = (s, e) => {
    const v = []; let all = 0;
    for(let j = singLB(F, s); j < F.length && F[j].t < e; j++){ all++; if(F[j].hz > 0) v.push(singFold(hzMidi(F[j].hz), x.m)); }
    if(!all) return null;
    if(v.length*3 < all) return 0;
    if(x.k === "r" || x.k === "R") return 1;
    v.sort((a, b) => a - b);
    const off = Math.abs(v[v.length >> 1] - x.m);
    const raw = off <= full ? 1 : soft ? Math.max(0, 1 - (off - full)/soft) : 0;
    return pres ? Math.max(pres, raw) : raw;
  };
  for(let k = 0; k < nb; k++){
    const s = x.t + k*bd, c0 = judge(s, s + bd);
    if(c0 == null) continue;
    n++;
    hit += late && c0 < 1 ? Math.max(c0, judge(s + late, s + bd + late) ?? 0) : c0;
  }
  return { n, hit };
}
function singStarsOf(score){
  return {
    stars: score >= 8200 ? 5 : score >= 6600 ? 4 : score >= 4600 ? 3 : score >= 2800 ? 2 : score >= 1200 ? 1 : 0,
    gold: score >= 9300
  };
}
function singBoostPhrase(c, L){
  if(!c || !c.notes || !c.notes.length) return false;
  const ls = singLs(c), a = ls[L] ?? 0, b = L + 1 < ls.length ? ls[L + 1] : c.notes.length;
  for(let i = a; i < b; i++) if(c.notes[i].k === "g" || c.notes[i].k === "R") return true;
  return ls.length >= 3 && L % 3 === 1;
}
function singRankOf(r){
  if(r.goldStars) return "ENCORE LEGEND";
  if(r.stars >= 5) return "HEADLINER";
  if(r.stars === 4) return "ENCORE MAGNET";
  if(r.stars === 3) return "RISING STAR";
  if(r.stars === 2) return "SOUNDCHECK HERO";
  return SING_RANK[r.grade] || "SHOWER WARMUP";
}
/* Sing: score one run. chart from singParse, frames [{ t (chart seconds), hz (null = silent) }]. Out of 10,000 like UltraStar,
   plus DayAmp Stage Points (1x-4x combo + 2x Encore Drive up to 8x), 5-Star/Gold-Star ratings, crowd energy, and Duet/HotMic filtering. */
function singScore(chart, frames, opts = {}){
  const tol = singTol(opts.diff), notes = chart.notes, F = Array.isArray(frames) ? frames : [], bt = singBeatOf(chart);
  const res = notes.map(() => ({ n:0, hit:0 })); let cSum = 0, cN = 0;
  const order = F.slice().sort((a, b) => a.t - b.t);
  for(let i = 0; i < notes.length; i++){
    const x = notes[i]; if(x.k === "f") continue;
    Object.assign(res[i], singNoteBeats(x, order, tol, bt, opts.diff));
    for(let j = singLB(order, x.t); j < order.length && order[j].t < x.t + x.d; j++){
      const fr = order[j]; if(!(fr.hz > 0) || x.k === "r" || x.k === "R") continue;
      const off = singFold(hzMidi(fr.hz), x.m) - x.m; if(Math.abs(off) <= Math.max(2, tol)){ cSum += off*100; cN++; }
    }
  }
  const w = i => notes[i].k === "f" ? 0 : notes[i].d*(notes[i].k === "g" || notes[i].k === "R" ? 2 : 1), ratio = i => res[i].n ? res[i].hit/res[i].n : 0;
  const bounds = [...chart.lines, notes.length], lines = [], lineIdx = [], allowedNotes = new Set();
  const lf = typeof opts.lineFilter === "function" ? opts.lineFilter : null;
  let stagePoints = 0, mult = 1, maxMult = 1, stk = 0;
  for(let L = 0; L < bounds.length - 1; L++){
    if(lf && !lf(L)) continue;
    let lw = 0, lg = 0;
    for(let i = bounds[L]; i < bounds[L + 1]; i++){
      allowedNotes.add(i);
      const wi = w(i); lw += wi; lg += wi*ratio(i);
    }
    if(lw > 0){
      const lr = lg/lw;
      lines.push(lr); lineIdx.push(L);
      if(lr >= .5){ stk++; mult = Math.min(4, 1 + Math.floor(stk/2)); } else { stk = 0; mult = 1; }
      const driveMult = singBoostPhrase(chart, L) && lr >= .45 ? 2 : 1;
      const harm = opts.harmonySet && opts.harmonySet.has(L) ? 1.5 : 1;
      maxMult = Math.max(maxMult, mult*driveMult);
      stagePoints += Math.round(lr*2500*mult*driveMult*harm);
    }
  }
  let W = 0, got = 0, hitN = 0, scored = 0;
  for(let i = 0; i < notes.length; i++){
    if(!allowedNotes.has(i)) continue;
    const wi = w(i); if(!wi) continue; W += wi; got += wi*ratio(i); scored++; if(ratio(i) >= .5) hitN++;
  }
  const noteP = W ? 9000*got/W : 0, lineP = lines.length ? 1000*lines.reduce((a, b) => a + b, 0)/lines.length : 0;
  const rawScore = Math.round(noteP + lineP), score = Math.min(10000, Math.max(0, rawScore));
  const cents = cN ? Math.round(cSum/cN) : 0, lean = !cN ? "none" : cents < -10 ? "flat" : cents > 10 ? "sharp" : "centered";
  let best = 0, worst = 0; lines.forEach((v, k) => { if(v > lines[best]) best = k; if(v < lines[worst]) worst = k; });
  const grade = score >= 9500 ? "S" : score >= 8500 ? "A" : score >= 7000 ? "B" : score >= 5000 ? "C" : score >= 3000 ? "D" : "F";
  const st = singStarsOf(score), crowd = Math.max(20, Math.min(100, Math.round(35 + score*0.0065)));
  const out = { score, grade, hitPct:scored ? Math.round(100*hitN/scored) : 0, cents, lean, lines, best:lineIdx[best] ?? 0, worst:lineIdx[worst] ?? 0, diff:opts.diff || "normal",
    stars:st.stars, goldStars:st.gold, stagePoints, maxMult, crowd };
  out.rank = singRankOf(out);
  return out;
}
/* ---- the pitch line: octave folded, median smoothed, magnetic snap within tolerance, player color palettes ---- */
const SING_GATE = .88, SING_HOLD = .14, SING_MED = 5;
const midiHz = m => 440*Math.pow(2, (m - 69)/12);
const singLB = (F, t) => { let lo = 0, hi = F.length; while(lo < hi){ const m = (lo + hi) >> 1; if(F[m].t < t) lo = m + 1; else hi = m; } return lo; };
function singNoteAt(c, t){ const N = c.notes; let lo = 0, hi = N.length; while(lo < hi){ const m = (lo + hi) >> 1; if(N[m].t <= t) lo = m + 1; else hi = m; }
  for(let i = lo - 1; i >= 0 && i >= lo - 3; i--){ const x = N[i]; if(x.k !== "f" && t < x.t + x.d) return x; } return null; }
function singNear(c, t){ const N = c.notes; let best = null, bd = .6; for(const x of [N[singLB(N, t)], N[singLB(N, t) - 1]]){ if(!x || x.k === "f") continue; const d = Math.min(Math.abs(x.t - t), Math.abs(x.t + x.d - t)); if(d < bd){ bd = d; best = x; } } return best; }
function singFeed(P, t, hz, clar){ const c = sng.chart; if(!c) return null; const tol = singTol(sng.diff), gate = singGateOf(sng.diff), st = P.sm ||= { buf:[], m:null, tm:-9 };
  if(hz > 0 && clar != null && clar < gate) hz = null;
  const n = singNoteAt(c, t), ref = n ? n.m : singNear(c, t)?.m ?? st.m; let m = null, held = false;
  if(hz > 0){ st.buf.push(hzMidi(hz)); if(st.buf.length > SING_MED) st.buf.shift();
    const r = ref ?? st.buf[st.buf.length - 1], v = st.buf.map(x => singFold(x, r)).sort((a, b) => a - b), med = v[v.length >> 1], was = st.m == null ? null : singFold(st.m, r);
    st.m = was == null || Math.abs(med - was) > 1.5 ? med : was + .5*(med - was); st.tm = t; m = st.m; }
  else if(st.m != null && t - st.tm <= SING_HOLD){ m = ref != null ? singFold(st.m, ref) : st.m; held = true; }
  else { st.buf.length = 0; st.m = null; }
  if(singIsPlaying() && t >= c.notes[0].t - 1 && t <= singEnd(c) + .5){
    if(t < P.tLast - .5){ if(P === sng) singReset(); else singPlayerReset(P); }
    P.frames.push({ t, hz:m == null ? null : midiHz(m) }); P.tLast = Math.max(P.tLast, t); if(P.result && P.result.uri === sng.uri) P.result = null;
  }
  let p = { t, m:null };
  if(m != null){
    const off = n ? (n.k === "r" || n.k === "R" ? 0 : Math.abs(m - n.m)) : null;
    p = { t, m:off != null && off <= tol ? n.m : m, off, held };
    if(off != null && off <= tol) singSpark(t, n, P === sng ? "#fff3b0" : (P.col || "#5ef2ff"));
  }
  P.trace.push(p); if(P.trace.length > 600) P.trace.splice(0, P.trace.length - 600); return p;
}
/* ---- party modes, 2X Encore Drive hype, confetti, and 4-player state ---- */
const SING_MODE_ORDER = ["solo", "ffa", "duet", "showdown", "hotmic"];
const SING_MODES = {
  solo:     { bar:"SOLO",    name:"Solo" },
  ffa:      { bar:"FFA 4P",  name:"Free-For-All (up to 4 mics)" },
  duet:     { bar:"DUET",    name:"Co-Op Duet (turns + Harmony x1.5)" },
  showdown: { bar:"SHOWDN",  name:"Showdown (P1 vs P2 tug-of-war)" },
  hotmic:   { bar:"HOT MIC", name:"Hot Mic (pass the mic every 2 phrases)" }
};
const SING_PALETTES = [
  null,
  ["#5ef2ff", "#ffd166", "#ff6b8b", "rgba(94,242,255,.55)", "#5ef2ff"],
  ["#ff7af5", "#c88cff", "#ff6b8b", "rgba(255,122,245,.55)", "#ff7af5"],
  ["#ffd166", "#ffa84c", "#ff6b8b", "rgba(255,209,102,.55)", "#ffd166"],
  ["#5effa8", "#8ef8ff", "#ff6b8b", "rgba(94,255,168,.55)", "#5effa8"]
];
function singPhraseOwner(mode, L, playerCount = 2){
  const idx = Math.max(0, L | 0);
  if(mode === "duet") return idx % 3 === 2 ? "both" : (idx % 3) + 1;
  if(mode === "hotmic"){
    const n = Math.max(2, Math.min(4, playerCount | 0 || 2));
    return (Math.floor(idx / 2) % n) + 1;
  }
  if(mode === "ffa" || mode === "showdown") return "all";
  return 1;
}
const SING_RATE = [[.88, "PERFECT", "#ffd84a"], [.70, "GREAT", "#7dffb0"], [.48, "GOOD", "#8fd0ff"], [.22, "OK", "#d0d0dc"], [0, "KEEP SINGING", "#ff9e7d"]];
const SING_CALLOUTS = { PERFECT:"PERFECT!", GREAT:"ON FIRE!", GOOD:"LOCKED IN!", OK:"ON THE WAVE!", "KEEP SINGING":"WARMING UP!" };
const singRateOf = v => SING_RATE.find(r => v >= r[0]);
const SING_RANK = { S:"Headliner", A:"Lead singer", B:"Backing vocals", C:"Shower star", D:"Warming up", F:"Next time" };
const singGameNew = () => ({ next:0, pops:[], fx:[], confetti:[], streak:0, bestStreak:0, mult:1, maxMult:1, drive:0, driveOn:false, driveUntil:0, driveCount:0, crowd:65, stagePoints:0, harmonies:0, ratings:[], shown:0, shownPts:0, spark:0 });
const singEndsMap = new WeakMap();
function singPh(c){ let p = singEndsMap.get(c); if(!p){ const s = [...new Set((Array.isArray(c.lines) && c.lines.length ? c.lines : [0]).filter(i => Number.isInteger(i) && i >= 0 && i < c.notes.length))].sort((a, b) => a - b); if(s[0] !== 0) s.unshift(0);
    p = { s, e:s.map((a, L) => { const b = L + 1 < s.length ? lsEnd(s, L, c) : c.notes.length; let x = 0; for(let i = a; i < b; i++) x = Math.max(x, c.notes[i].t + c.notes[i].d); return x; }) }; singEndsMap.set(c, p); } return p; }
function lsEnd(s, L, c){ return L + 1 < s.length ? s[L + 1] : c.notes.length; }
const singLineEnds = c => singPh(c).e, singLs = c => singPh(c).s;
function singLineOf(c, t){ const e = singLineEnds(c); for(let L = 0; L < e.length; L++) if(e[L] > t - .25) return L; return e.length - 1; }
function singCountIn(c, t){ const e = singLineEnds(c), L = singLineOf(c, t), nt = c.notes[singLs(c)[L]].t, prev = L ? e[L - 1] : -Infinity; return nt - prev >= 6 && t >= nt - 3 && t < nt ? Math.ceil(nt - t) : 0; }
function singLineHit(c, F, L, tol){ const ls = singLs(c), a = ls[L], b = L + 1 < ls.length ? ls[L + 1] : c.notes.length; let W = 0, got = 0;
  for(let i = a; i < b; i++){ const x = c.notes[i]; if(x.k === "f") continue; const w = x.d*(x.k === "g" || x.k === "R" ? 2 : 1); let n = 0, hit = 0;
    ({ n, hit } = singNoteBeats(x, F, tol, singBeatOf(c), sng.diff));
    W += w; got += n ? w*hit/n : 0; } return W ? got/W : null; }
/* the phrase meter: how the phrase is going so far (beats already sung), null before its first note */
function singLineSoFar(c, F, L, tol, t){ const ls = singLs(c), a = ls[L], b = L + 1 < ls.length ? ls[L + 1] : c.notes.length, bt = singBeatOf(c); let W = 0, got = 0;
  for(let i = a; i < b; i++){ const x = c.notes[i]; if(x.k === "f" || x.t >= t) continue; const nb = Math.max(1, Math.round(x.d/bt)), done = Math.min(nb, Math.floor((t - x.t)/(x.d/nb)));
    if(done < 1) continue; const r = singNoteBeats({ ...x, d:x.d*done/nb }, F, tol, bt, sng.diff); if(r.n){ W += r.n; got += r.hit; } }
  return W ? got/W : null; }
function singConfettiBurst(n = 14){
  if(calm) return;
  const G = sng.game ||= singGameNew(), now = performance.now(), cols = ["#5ef2ff", "#ffd166", "#ff7af5", "#5effa8", "#ffffff"];
  for(let i = 0; i < n; i++){
    G.confetti.push({ x:.15 + Math.random()*.7, y:.45 + Math.random()*.35, vx:(Math.random() - .5)*.35, vy:-.25 - Math.random()*.45, col:cols[i % cols.length], sz:1.8 + Math.random()*2.2, born:now });
  }
  if(G.confetti.length > 72) G.confetti.splice(0, G.confetti.length - 72);
}
function singTriggerDrive(t){
  const G = sng.game ||= singGameNew();
  if(G.driveOn || G.drive < 50) return false;
  const nowT = Number.isFinite(t) ? t : (sng.free ? performance.now()/1000 : singPosSec());
  G.driveOn = true; G.driveUntil = nowT + 10; G.driveCount++;
  G.maxMult = Math.max(G.maxMult, G.mult*2);
  G.crowd = Math.min(100, G.crowd + 18);
  G.pops.push({ text:"2X ENCORE DRIVE!", col:"#5ef2ff", streak:G.streak, mult:Math.min(8, G.mult*2), born:performance.now() });
  if(G.pops.length > 4) G.pops.shift();
  if(sng.free) sng.freeCallout = { text:"2X ENCORE DRIVE!", col:"#5ef2ff", born:performance.now() };
  if(typeof mugenReact === "function") mugenReact("hype", { label:"ENCORE 2X!", force:true });
  singConfettiBurst(20);
  if(!calm && typeof flash === "function") flash("2X ENCORE DRIVE! Double Stage Points for 10 seconds!", true);
  singBar();
  return true;
}
function singRate(t){ const c = sng.chart, G = sng.game ||= singGameNew(), F = sng.frames, e = c && singLineEnds(c), tol = singTol(sng.diff), cfg = singDiffCfg(sng.diff);
  if(!c) return;
  if(G.driveOn){
    const left = Math.max(0, G.driveUntil - t);
    G.drive = Math.round(left*10);
    if(t >= G.driveUntil){ G.driveOn = false; G.drive = 0; }
  }
  if(!F.length && !SING_P2.frames.length) return;
  for(; G.next < e.length; G.next++){ const L = G.next; if(t < e[L] + .15) break;
    if(F.length && F[0].t > c.notes[singLs(c)[L]].t + .2) continue;
    const owner = singPhraseOwner(sng.mode, L, singActiveCount());
    const v1 = F.length ? singLineHit(c, F, L, tol) : null;
    const v2 = SING_P2.frames.length ? singLineHit(c, SING_P2.frames, L, tol) : null;
    const v = owner === 2 && v2 != null ? v2 : owner === "both" && v1 != null && v2 != null ? Math.min(1, (v1 + v2)/2 * 1.15) : v1;
    if(v == null) continue;
    const [, rawText, col] = singRateOf(v);
    const fun = sng.diff === "stage" || sng.diff === "shower" ? (SING_CALLOUTS[rawText] || rawText) : rawText;
    G.streak = v >= .48 ? G.streak + 1 : 0; G.bestStreak = Math.max(G.bestStreak, G.streak);
    G.mult = Math.min(4, 1 + Math.floor(G.streak/2));
    const boost = singBoostPhrase(c, L);
    if(boost && v >= .45 && cfg.drive && !G.driveOn) G.drive = Math.min(100, G.drive + 50);
    else if(v >= .6 && cfg.drive && !G.driveOn) G.drive = Math.min(100, G.drive + 25);
    const multNow = G.mult * (G.driveOn ? 2 : 1) * (owner === "both" && v1 >= .45 && v2 >= .45 ? 1.5 : 1);
    if(owner === "both" && v1 >= .45 && v2 >= .45) G.harmonies++;
    G.maxMult = Math.max(G.maxMult, G.mult*(G.driveOn ? 2 : 1));
    G.stagePoints += Math.round(v*2500*multNow);
    G.crowd = Math.max(20, Math.min(100, G.crowd + (v >= .5 ? 8 : -3)));
    G.ratings.push({ L, v, text:rawText });
    const label = owner === "both" && v1 >= .45 && v2 >= .45 ? "HARMONY x1.5!" : fun;
    G.pops.push({ text:label, col, streak:G.streak, mult:multNow, born:performance.now() });
    if(G.pops.length > 4) G.pops.shift();
    if(v >= .70) singConfettiBurst(v >= .88 ? 14 : 8);
    if(typeof mugenReact === "function"){
      if(v >= .70) mugenReact("attack", { slot:owner === 2 ? 1 : 0, label:rawText });
      else if(v < .35) mugenReact("taunt", { slot:1 });
    }
    if(cfg.autoDrive && G.drive >= 100 && !G.driveOn) singTriggerDrive(t);
  }
}
function singSpark(t, n, col){ const G = sng.game ||= singGameNew(), now = performance.now(); if(calm || now - G.spark < 60) return; G.spark = now;
  for(let i = 0; i < 3; i++) G.fx.push({ t, m:n.m, col:col || "#fff3b0", born:now, a:-Math.PI/2 + (Math.random() - .5)*2.2, s:.6 + Math.random()*.6 }); if(G.fx.length > 48) G.fx.splice(0, G.fx.length - 48); }
/* ---- Built-in Demo Vocal Jam Tracks (original synth tunes + parsed UltraStar charts) ---- */
const SING_DEMOS = [
  {
    title:"Neon Warmup Groove",
    subtitle:"108 BPM · Breezy C Major Pentatonic (Starter)",
    bpm:108, root:48, scale:[0,2,4,7,9,12],
    cues:[
      "Catch the neon glow tonight",
      "Hold the golden phrase up high!",
      "Easy groove across the dial",
      "Warm up and let your voice fly",
      "Charge Encore Drive on gold!",
      "Big finale hold to the end!"
    ],
    txt:[
      "#TITLE:Neon Warmup Groove", "#ARTIST:DayAmp House Band", "#BPM:108", "#GAP:0",
      ": 8 4 0 La ", ": 12 4 2 La ", ": 16 4 4 La ", ": 20 8 7 Woo", "- 30",
      "* 32 4 7 Hey ", "* 36 4 9 Look ", "* 40 4 12 Up ", "* 44 8 9 Now", "- 54",
      ": 56 4 4 Slide ", ": 60 4 2 Down ", ": 64 4 0 Easy ", ": 68 8 4 Groove", "- 78",
      ": 80 4 2 Build ", ": 84 4 4 It ", ": 88 4 7 Up ", ": 92 8 7 Shine", "- 102",
      "* 104 4 9 En", "* 108 4 12 core ", "* 112 6 9 Chorus ", "* 118 6 7 Glow", "- 126",
      ": 128 4 4 Bring ", ": 132 4 7 It ", ": 136 8 12 Home ", "* 144 10 12 Yeah", "E"
    ].join("\n")
  },
  {
    title:"Midnight Arcade Anthem",
    subtitle:"120 BPM · A Minor Synthwave Hook",
    bpm:120, root:45, scale:[0,3,5,7,10,12],
    cues:[
      "Quarter in the slot, press start!",
      "Synthwave laser chorus rise",
      "Climbing up the scoreboard ladder",
      "Full 8x Encore Drive overload!",
      "Arcade overdrive shimmer",
      "Ride the glowing highway home"
    ],
    txt:[
      "#TITLE:Midnight Arcade Anthem", "#ARTIST:DayAmp Synth Crew", "#BPM:120", "#GAP:0",
      ": 8 4 9 Coin ", ": 12 4 9 In ", ": 16 4 12 Play ", ": 20 8 14 Now", "- 30",
      "* 32 4 16 Star", "* 36 4 14 Light ", "* 40 4 12 Laser ", "* 44 8 16 High", "- 54",
      ": 56 4 12 Climb ", ": 60 4 14 The ", ": 64 4 16 Beat ", ": 68 8 12 Fast", "- 78",
      "* 80 4 14 En", "* 84 4 16 core ", "* 88 6 19 Surge ", "* 94 6 16 Glow", "- 102",
      ": 104 4 12 Neon ", ": 108 4 14 Neon ", ": 112 4 16 Beat ", ": 116 8 12 Drop", "- 126",
      ": 128 4 14 Grand ", ": 132 4 16 Fi", "* 136 10 21 Nale", "E"
    ].join("\n")
  },
  {
    title:"Duet Call & Response",
    subtitle:"114 BPM · G Major Co-Op & 4P Party",
    bpm:114, root:43, scale:[0,2,4,7,9,12],
    cues:[
      "P1 calls out on the beat",
      "P2 answers right back!",
      "EVERYBODY SING TOGETHER! (Harmony x1.5)",
      "Pass the mic across the room",
      "Trade hooks and build the streak",
      "Grand harmony crowd cheer!"
    ],
    txt:[
      "#TITLE:Duet Call & Response", "#ARTIST:DayAmp Party Hosts", "#BPM:114", "#GAP:0",
      ": 8 4 7 Hey ", ": 12 4 9 You ", ": 16 4 11 Call ", ": 20 8 7 Out", "- 30",
      ": 32 4 11 Right ", ": 36 4 9 Back ", ": 40 4 7 Echo ", ": 44 8 11 Glow", "- 54",
      "* 56 6 14 To", "* 62 6 16 Ge", "* 68 8 14 Ther ", "* 76 6 12 Now", "- 84",
      ": 86 4 7 Groove ", ": 90 4 9 Slow ", ": 94 4 11 Roll ", ": 98 8 7 Smooth", "- 108",
      ": 110 4 9 Keep ", ": 114 4 11 The ", ": 118 4 14 Fire ", ": 122 8 11 Strong", "- 132",
      "* 134 6 14 Raise ", "* 140 6 16 The ", "* 146 10 19 Roof", "E"
    ].join("\n")
  }
];
/* ---- the DAYAMP SING window ---- */
const _rawDiff = LS.get("ra_sngdiff2");
const _initDiff = _rawDiff === "just" ? "stage" : SING_DIFF_ORDER.includes(_rawDiff) ? _rawDiff : "stage";
const _rawMode = LS.get("ra_sngmode");
const _initMode = Object.hasOwn({ solo:1, ffa:1, duet:1, showdown:1, hotmic:1 }, _rawMode) ? _rawMode : "solo";
const sng = { chart:null, uri:null, off:0, diff:_initDiff, mode:_initMode, an:null, src:null, stream:null, buf:null, on:false, frames:[], trace:[],
  last:0, drawn:0, scored:0, live:null, result:null, hz:null, floor:SING_FLOOR, cal:null, tLast:-1, ver:0, col:"#5ef2ff", demo:null,
  stage:false, band:false, wasWall:false, free:false, autoFree:false, freeVibe:0, freeStreak:0, freeCallout:null, freeLastVoiced:0, freeNote:"", freeMile:0, freeBarAt:0,
  vote:null, requests:[], hypeFx:[], lineQueue:[], callersMeta:new Map(), onDeck:"" };
let singSent = false;   /* stays false: Sing never sends anything (a test asserts it) */
const sngStageOn = () => !!sng.stage;
const singStyle = () => { const v = LS.get("ra_sngstyle"); return v === "purist" || v === "lanes" ? "purist" : "stage"; };
const SING_NOTE_NAMES = ["C","C#","D","D#","E","F","F#","G","G#","A","A#","B"];
const singMidiName = m => Number.isFinite(m) ? SING_NOTE_NAMES[((Math.round(m) % 12) + 12) % 12] + (Math.floor(Math.round(m)/12) - 1) : "";
const singEnd = c => (!c || !Array.isArray(c.notes) || !c.notes.length) ? 0 : (c.notes[c.notes.length - 1].t + c.notes[c.notes.length - 1].d);
const singPosSec = () => sng.demo ? (performance.now() - sng.demo.t0)/1000 - sng.off : curPos()/1000 - sng.off;
const singIsPlaying = () => !!(sng.demo || S.playing);
const singHasActiveChart = () => !!(sng.chart && (sng.demo || (S.track && sng.uri === S.track.uri)));
function singPlayerReset(P){ if(!P) return; Object.assign(P, { frames:[], trace:[], live:null, result:null, tLast:-1, scored:0, sm:null }); }
function singReset(){ sng.frames = []; sng.trace = []; sng.live = null; sng.result = null; sng.tLast = -1; sng.scored = 0; sng.bleed = false; sng.bleedSaid = false; sng.ver++; sng.sm = null; sng.game = singGameNew(); singP2Reset(); }
/* Speaker bleed: a singer goes quiet between notes, the music does not. Pitched sound in most of the gaps = the mic hears the song. */
function singGapVoiced(c, frames){ let n = 0, v = 0, i = 0; const N = c.notes;
  for(const f of frames){ while(i < N.length && N[i].t + N[i].d + .12 < f.t) i++; const x = N[i];
    if(x && f.t >= x.t - .12 && f.t <= x.t + x.d + .12) continue; n++; if(f.hz > 0) v++; }
  return { n, share:n ? v/n : 0 }; }
async function singSave(){ if(sng.chart && sng.uri && await kvDb("put", "sing:" + sng.uri, { c:sng.chart, off:sng.off }) === false && typeof flash === "function") flash("Browser storage quota full — chart may not persist", true); }
async function singFor(){ if(!S.track) return; const uri = S.track.uri; if(sng.uri === uri && sng.chart) return;
  if(sng.chart && !sng.result && sng.frames.length > 40) singFinish();   /* the song changed mid-run: keep its result */
  sng.uri = uri; const r = await kvDb("get", "sing:" + uri); if(sng.uri !== uri) return;
  sng.chart = r && r.c && Array.isArray(r.c.notes) && r.c.notes.length ? r.c : null; sng.off = r && Number.isFinite(r.off) ? r.off : 0; if(!sng.free && !(sng.result && sng.result.uri !== uri)) singReset(); singBar(); oicChips(); }
async function singLoad(text){ if(!S.track){ flash("Play the song the chart is for first, then load it"); return false; }
  const c = singParse(text, { keepLyrics:true }); if(!c){ flash("That file isn't an UltraStar chart DayAmp can read"); return false; }
  return singUse(c); }
async function singUse(c){ if(!S.track) return false;   /* a dropped file and a chart from the Oops I Charted list both land here */
  sng.chart = c; sng.uri = S.track.uri; sng.off = 0; singReset(); await singSave(); singBar(); oicChips();
  flash("Chart pinned locally to " + S.track.name + ": " + c.notes.length + " notes" + (c.hasLyrics ? " (lyrics kept on-device only)" : " (timing + pitch only)") + "."); return true; }
/* ================= Oops I Charted: a chart list from the userscript =================
   oops-i-charted.json (made by tools/oops-i-charted.user.js) lists chart pages D liked on five sites. It is read as data
   only: JSON, 2 MB, 2000 rows, short strings, https links on those five hosts, a fixed set of kinds. A USDB chart's text
   goes through singParse at once, so only its timing and pitch are kept; the syllables are never stored. Each row is
   matched to a Spotify track by title and artist (eggKey / artKey, as the eggs do); a sure match is kept in kvDb under
   "oic:<uri>", an unsure one waits in "check these". When a matched song plays, Sing and Steps show a small link in
   their title bar. DayAmp never fetches anything from the chart sites; a link opens in a tab of its own. */
const OIC_HOSTS = { "usdb.animux.de":"USDB", "ultrastar-es.org":"UltraStar ES", "stepmaniaonline.net":"StepMania Online", "zenius-i-vanisher.com":"Zenius-I-Vanisher", "etternaonline.com":"Etterna Online" },
  OIC_KINDS = ["ultrastar", "stepmania", "etterna"], OIC_MAX = 2*1024*1024, OIC_ROWS = 2000, OIC_TXT = 262144, OIC_SHORT = { "Zenius-I-Vanisher":"ZIV", "StepMania Online":"SMO", "Etterna Online":"EO" };
const oic = { cur:null, uri:"", run:0 };
const oicStr = (v, n) => typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, n) : "";
function oicUrl(v){ if(typeof v !== "string" || v.length > 400) return null; let u; try{ u = new URL(v); }catch{ return null; }
  const host = u.hostname.replace(/^www\./, ""); if(u.protocol !== "https:" || u.username || u.password || u.port || !Object.hasOwn(OIC_HOSTS, host)) return null; return { href:u.href, host }; }
function oicRow(r){ if(!r || typeof r !== "object" || Array.isArray(r)) return null; const own = k => Object.prototype.hasOwnProperty.call(r, k) ? r[k] : undefined;   /* only our keys are read; __proto__ and friends are never touched */
  const u = oicUrl(own("url")), kind = own("kind"), title = oicStr(own("title"), 200), artist = oicStr(own("artist"), 200);
  if(!u || typeof kind !== "string" || !OIC_KINDS.includes(kind) || !title) return null;
  const row = { site:OIC_HOSTS[u.host], url:u.href, title, artist, kind }, m = own("meters");
  if(Array.isArray(m)){ const v = m.slice(0, 12).filter(x => typeof x === "number" && Number.isFinite(x) && x >= 0 && x <= 100).map(x => Math.round(x*10)/10); if(v.length) row.meters = v; }
  const txt = own("txt"); if(kind === "ultrastar" && u.host === "usdb.animux.de" && typeof txt === "string" && txt.length <= OIC_TXT){ const c = singParse(txt); if(c) row.us = c; }   /* the text itself goes no further */
  return row; }
function oicRows(text){ if(typeof text !== "string" || text.length > OIC_MAX) return null; let j; try{ j = JSON.parse(text); }catch{ return null; }
  const list = Array.isArray(j) ? j : j && typeof j === "object" && Array.isArray(j.rows) ? j.rows : null; if(!list) return null;
  const rows = [], seen = new Set(); let bad = Math.max(0, list.length - OIC_ROWS);
  for(const r of list.slice(0, OIC_ROWS)){ const row = oicRow(r); if(!row || seen.has(row.url)){ bad++; continue; } seen.add(row.url); rows.push(row); }
  return { rows, bad }; }
/* a row -> { sure:track } | { maybe:[tracks] } | null. The same rule as the eggs: the title by eggKey, the artist by artKey. */
async function oicMatch(row){ const wt = eggKey(row.title), wa = artKey(row.artist), q = s => api("/search?type=track&limit=8&market=from_token&q=" + encodeURIComponent(s.slice(0, 250)), { pri:"bg" });
  let items = []; try{ const j = await q(row.artist ? 'track:"' + row.title + '" artist:"' + row.artist + '"' : row.title); items = (j?.tracks?.items || []).filter(t => t?.uri); }catch{}
  if(!items.length && row.artist) try{ const j = await q(row.title + " " + row.artist); items = (j?.tracks?.items || []).filter(t => t?.uri); }catch{}
  const artOk = t => (t.artists || []).some(a => { const k = artKey(a.name); return k && wa && (k.includes(wa) || wa.includes(k)); }), tk = t => eggKey(findTitle(t)), odd = t => ODD_VER.test(t.name || "") && !ODD_VER.test(row.title) ? 1 : 0;
  const sure = wt ? items.filter(t => tk(t) === wt && artOk(t)).sort((a, b) => odd(a) - odd(b)) : [];
  if(sure.length) return { sure:sure[0] };
  const near = items.filter(t => { const k = tk(t); return k && wt && (k.includes(wt) || wt.includes(k)) || artOk(t); });
  return items.length ? { maybe:(near.length ? near : items).slice(0, 3) } : null; }
async function oicIndex(){ const x = await kvDb("get", "oicx"); return { uris:Array.isArray(x?.uris) ? x.uris : [], urls:Array.isArray(x?.urls) ? x.urls : [] }; }
async function oicKeep(t, row){ const k = "oic:" + t.uri, r = await kvDb("get", k), links = (Array.isArray(r?.links) ? r.links : []).filter(l => l.url !== row.url);
  links.unshift({ site:row.site, url:row.url, kind:row.kind, ...(row.meters ? { meters:row.meters } : {}) });
  await kvDb("put", k, { name:oicStr(t.name, 200), links:links.slice(0, 12), us:row.us || r?.us || null });
  await oicDone(row.url, t.uri); if(S.track?.uri === t.uri) oicTrack(); }
async function oicDone(url, uri){ const x = await oicIndex(); if(uri && !x.uris.includes(uri)) x.uris.push(uri); if(!x.urls.includes(url)) x.urls.push(url); await kvDb("put", "oicx", { uris:x.uris.slice(-5000), urls:x.urls.slice(-10000) }); }
function oicPick(){ const inp = Object.assign(document.createElement("input"), { type:"file", accept:".json,application/json" }); inp.onchange = () => { if(inp.files[0]) oicFile(inp.files[0]); }; inp.click(); }
async function oicFile(f){ if(!f || f.size > OIC_MAX) return flash("That chart list is too big (2 MB at most)"); if(loc.on) return flash("The chart list is matched on Spotify: play a Spotify song first, then import it");
  const res = oicRows(await f.text()); if(!res) return flash("That isn't an Oops I Charted list DayAmp can read");
  if(!tok) return flash("Connect Spotify first: the chart list is matched to Spotify songs"); return oicDialog(res); }
/* the dialog: a running count, then the ones to check, each with up to three songs to pick from, or Skip */
async function oicDialog(res){ resetBonusCleanup(null); const run = ++oic.run, x = await oicIndex(), todo = res.rows.filter(r => !x.urls.includes(r.url)), n = { sure:0, check:0, none:0, had:res.rows.length - todo.length };
  $("#setup .h").textContent = "Oops I Charted: your chart list";
  $("#setupBody").innerHTML = `<div id="oic_sum" style="font-weight:bold"></div><div id="oic_prog" class="muted" style="font-size:11px;margin:2px 0 8px"></div>
    <div id="oic_chk" style="max-height:52vh;overflow:auto"></div>
    <div style="margin-top:10px"><button id="oic_stop">Stop</button><button id="oic_forget">Forget the chart list</button><button id="cl">Close</button></div>
    <div class="muted" style="margin-top:8px;font-size:11px">Only links and song names are kept, plus a USDB chart's timing and pitch. Nothing is fetched from the chart sites.</div>`;
  const prog = () => { $("#oic_sum").textContent = n.sure + " matched · " + n.check + " to check · " + n.none + " not on Spotify" + (n.had ? " · " + n.had + " already in" : "") + (res.bad ? " · " + res.bad + (res.bad === 1 ? " row" : " rows") + " dropped" : ""); };
  const chk = $("#oic_chk"), item = (row, m) => { const d = document.createElement("div"); d.className = "oic_row"; d.style.cssText = "border-top:1px solid #999;padding:4px 0";
    const h = document.createElement("div"), b = document.createElement("b"); b.textContent = row.title; h.append(b, " · " + (row.artist || "no artist given") + " · " + row.site + (row.us ? " · chart" : "")); d.append(h);
    const gone = () => { d.remove(); n.check--; prog(); };
    for(const t of m.maybe){ const p = document.createElement("button"); p.className = "oic_pick"; p.textContent = String(t.name || "").slice(0, 60) + " · " + (t.artists || []).map(a => a.name).join(", ").slice(0, 50); p.style.cssText = "display:block;text-align:left;margin:2px 0";
      p.onclick = async () => { await oicKeep(t, row); n.sure++; gone(); }; d.append(p); }
    const s = document.createElement("button"); s.className = "oic_skip"; s.textContent = "Skip"; s.onclick = async () => { await oicDone(row.url); gone(); }; d.append(s); chk.append(d); };
  $("#oic_stop").onclick = () => { oic.run++; $("#oic_prog").textContent = "Stopped. Import the file again to go on."; };
  let forgetArmTimer = 0;
  const forgetBtn = $("#oic_forget");
  const resetForgetArm = () => {
    clearTimeout(forgetArmTimer);
    forgetArmTimer = 0;
    if(forgetBtn){
      forgetBtn.classList?.remove?.("armed");
      forgetBtn.textContent = "Forget the chart list";
    }
  };
  if(forgetBtn){
    forgetBtn.onblur = resetForgetArm;
    forgetBtn.onclick = () => {
      if(!forgetBtn.classList.contains("armed")){
        forgetBtn.classList.add("armed");
        forgetBtn.textContent = "Confirm Forget? Click again";
        clearTimeout(forgetArmTimer);
        forgetArmTimer = setTimeout(resetForgetArm, 3500);
        return;
      }
      resetForgetArm();
      oic.run++;
      oicForget().then(() => {
        $("#oic_chk")?.replaceChildren();
        n.sure = n.check = 0;
        prog();
        if($("#oic_prog")) $("#oic_prog").textContent = "Forgotten.";
      });
    };
  }
  const cleanup = () => { clearTimeout(forgetArmTimer); forgetArmTimer = 0; oic.run++; if(bonusModalCleanup === cleanup) bonusModalCleanup = null; };
  resetBonusCleanup(cleanup);
  $("#cl").onclick = () => { cleanup(); $("#setupBody").innerHTML = ""; $("#setup").classList.remove("show"); };
  $("#setup").classList.add("show"); prog();
  for(let i = 0; i < todo.length; i++){ if(oic.run !== run) return n; $("#oic_prog").textContent = "Matching " + (i + 1) + " of " + todo.length + "…";
    const row = todo[i], m = await oicMatch(row); if(oic.run !== run) return n;
    if(m?.sure){ await oicKeep(m.sure, row); n.sure++; } else if(m?.maybe){ n.check++; item(row, m); } else { n.none++; await oicDone(row.url); }
    delete row.txt; prog(); }
  if(oic.run === run){ $("#oic_prog").textContent = n.check ? "Done. Pick the right song for each below, or skip it." : "Done."; $("#oic_stop").hidden = true; }
  return n; }
async function oicForget(){ const x = await oicIndex(); for(const u of x.uris) await kvDb("del", "oic:" + u); await kvDb("del", "oicx"); oic.cur = null; oicChips(); }
async function oicTrack(){ const uri = S.track?.uri || ""; oic.uri = uri; const r = uri ? await kvDb("get", "oic:" + uri) : null; if(oic.uri !== uri) return;
  oic.cur = r && Array.isArray(r.links) ? r : null; oicChips(); }
/* the title bar links: Sing "CHART READY · LOAD" (a stored USDB chart, one click) or "CHART ON USDB ↗"; Steps "CHART ON <site> ↗".
   Gone once the window has a chart of its own for the song. */
function oicChips(){ const a = $("#sngoic"), b = $("#stpoic"); if(!a || !b) return; const r = oic.uri && S.track?.uri === oic.uri ? oic.cur : null;
  const link = (el, l) => { const u = l && oicUrl(l.url); if(!u){ el.hidden = true; return; } el.removeAttribute("data-load"); el.href = u.href; el.target = "_blank"; el.rel = "noopener noreferrer";
    el.textContent = "CHART ON " + (Object.hasOwn(OIC_SHORT, l.site) ? OIC_SHORT[l.site] : l.site).toUpperCase() + " ↗"; el.title = "Open the chart's page on " + l.site + " (a new tab)"; el.hidden = false; };
  const singHas = sng.chart && sng.uri === oic.uri, us = r && r.links.find(l => l.kind === "ultrastar");
  if(!r || singHas){ a.hidden = true; } else if(r.us && Array.isArray(r.us.notes) && r.us.notes.length){ a.removeAttribute("href"); a.removeAttribute("target"); a.dataset.load = "1";
    a.textContent = "CHART READY · LOAD"; a.title = "Load the chart from your Oops I Charted list (" + r.us.notes.length + " notes)"; a.hidden = false; } else link(a, us);
  if(!r || simOn()) b.hidden = true; else link(b, r.links.find(l => l.kind !== "ultrastar")); singChip(); }
for(const id of ["#sngoic", "#stpoic"]){ const el = $(id); if(!el) continue; el.addEventListener("pointerdown", e => e.stopPropagation());
  el.addEventListener("click", e => { if(el.dataset.load && oic.cur?.us){ e.preventDefault(); singUse(oic.cur.us); } }); }
/* drop the list anywhere on the page (Sing and Steps keep their own drops for .txt and .sm) */
document.addEventListener("dragover", e => { if(e.target?.closest?.("#sk_wrap,#sk_drop,#prep_wrap,#prep_drop")) return; if([...e.dataTransfer?.items || []].some(i => i.kind === "file" && /json/.test(i.type))) e.preventDefault(); });
document.addEventListener("drop", e => { if(e.target?.closest?.("#sk_wrap,#sk_drop,#prep_wrap,#prep_drop")) return; const f = e.dataTransfer?.files?.[0]; if(f && /\.json$/i.test(f.name)){ e.preventDefault(); e.stopPropagation(); oicFile(f); } }, true);
function singPick(){ const f = $("#s_file"); f.value = ""; f.onchange = async () => { const x = f.files[0]; if(!x) return; if(x.size > SING_MAX_BYTES){ flash("That file is too big for a chart"); return; } singLoad(await x.text()); }; f.click(); }
/* the browser ended the mic: try to get it back (three times, a second apart), keeping the room level it measured */
async function singMicLost(){ const floor = sng.floor; singMicOff(); sng.lost = Date.now(); flash("The mic dropped. Reconnecting…");
  for(let k = 0; k < 3 && sng.lost; k++){ await new Promise(r => setTimeout(r, 1000)); if(!sng.lost) return;
    if(await singMic(undefined, true)){ sng.floor = floor; sng.lost = 0; flash("Mic back on"); return; } }
  sng.lost = 0; flash("The mic is gone. Press MIC (or Sing ≡) to turn it back on"); }
async function singMic(node, again){
  initAudio(); if(!ac){ flash("No audio on this browser"); return false; } if(ac.state === "suspended") await Promise.race([ac.resume().catch(() => {}), new Promise(r => setTimeout(r, 500))]);   /* never hang on a context the browser keeps locked */
  singMicOff(); let src = node;
  if(!src){
    if(!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function"){ flash("Mic needs HTTPS or localhost in this browser"); return false; }
    try{ const st = await navigator.mediaDevices.getUserMedia({ audio:{ echoCancellation:false, noiseSuppression:false, autoGainControl:false } });
      sng.stream = st; src = ac.createMediaStreamSource(st); st.getTracks().forEach(t => t.onended = () => { if(sng.stream === st) singMicLost(); }); }
    catch(e){ flash(e.name === "NotAllowedError" ? "Mic not allowed, so Sing can't hear you" : "No microphone found"); return false; }
  }
  const an = ac.createAnalyser(); an.fftSize = 2048; src.connect(an);   /* the analyser is a dead end: nothing you sing reaches the speakers */
  Object.assign(sng, { an, src, buf:new Float32Array(2048), on:true, cal:node || again ? null : { t0:performance.now(), v:[] }, floor:again ? sng.floor : SING_FLOOR });
  singBar(); if(!node && !again) flash("Mic on. Stay quiet for a second while it hears the room. Only pitch numbers are used; nothing is recorded or sent."); return true; }
function singMicOff(){ if(sng.src) try{ sng.src.disconnect(); }catch{} if(sng.stream) sng.stream.getTracks().forEach(t => t.stop());
  Object.assign(sng, { an:null, src:null, stream:null, on:false, hz:null, cal:null, bleed:false }); if(!vis.sng && !sng.stage) singDemoStop(); else singBar(); }
/* your best per song and difficulty, kept in this browser only (the newest 400) */
function singBest(r){ const all = plainObj(LS.get("ra_sngbest")), k = r.uri + "|" + r.diff, was = +all[k] || 0;
  if(r.score > was){ delete all[k]; all[k] = r.score; const ks = Object.keys(all); for(const o of ks.slice(0, Math.max(0, ks.length - 400))) delete all[o]; LS.set("ra_sngbest", all); }
  return { was, isNew: r.score > was && was > 0 }; }
function singFinish(){
  if(!sng.chart) return;
  const slots = singActiveSlots(), ls = singLs(sng.chart), nLines = ls.length, G = sng.game ||= singGameNew();
  const makeFilter = sl => (sng.mode === "duet" || sng.mode === "hotmic") ? (L => { const ow = singPhraseOwner(sng.mode, L, slots.length); return ow === "all" || ow === "both" || ow === sl; }) : null;
  const harm = new Set();
  if(sng.mode === "duet"){
    const tol = singTol(sng.diff);
    for(let L = 0; L < nLines; L++){
      if(singPhraseOwner("duet", L, 2) !== "both") continue;
      const v1 = sng.frames.length ? singLineHit(sng.chart, sng.frames, L, tol) : 0;
      const v2 = SING_P2.frames.length ? singLineHit(sng.chart, SING_P2.frames, L, tol) : 0;
      if(v1 >= .45 && v2 >= .45) harm.add(L);
    }
  }
  sng.result = Object.assign(singScore(sng.chart, sng.frames, { diff:sng.diff, lineFilter:makeFilter(1), harmonySet:harm }), { uri:sng.uri, at:sng.chart.notes.map(n => n.t) });
  sng.result.best = singBest(sng.result);
  for(let sl = 2; sl <= 4; sl++){
    const P = SING_PLAYERS[sl];
    if(P.frames.length > 20 || micHas(sl)) P.result = Object.assign(singScore(sng.chart, P.frames, { diff:sng.diff, lineFilter:makeFilter(sl), harmonySet:harm }), { uri:sng.uri, slot:sl });
    else P.result = null;
  }
  const scoredPlayers = SING_PLAYERS.slice(1).filter((P, idx) => P.result && P.result.uri === sng.uri && (idx === 0 || P.frames.length > 20 || micHas(idx + 1)));
  if(scoredPlayers.length > 1 && sng.mode === "ffa"){
    const top = scoredPlayers.reduce((a, b) => ((b.result.stagePoints || b.result.score) > (a.result.stagePoints || a.result.score) ? b : a));
    sng.result.winner = SING_PLAYERS.indexOf(top);
  }
  const r = sng.result, r2 = SING_P2.result && SING_P2.result.uri === sng.uri ? SING_P2.result : null;
  const starStr = "*".repeat(r.stars) + (r.goldStars ? " GOLD!" : "");
  flash(scoredPlayers.length > 1
    ? "Sing (" + SING_MODES[sng.mode].bar + "): " + scoredPlayers.map(P => "P" + SING_PLAYERS.indexOf(P) + " " + P.result.grade + " " + P.result.score.toLocaleString()).join(" · ")
    : "Sing: " + starStr + " " + r.grade + " · " + r.stagePoints.toLocaleString() + " stage pts (" + r.score.toLocaleString() + ") · " + r.hitPct + "%", true);
  if(sng.demo){ clearInterval(sng.demo.timer); sng.demo.timer = 0; }
  singBar();
}
function singNudge(d){ sng.off = Math.round((sng.off + d)*100)/100; sng.off = Math.max(-10, Math.min(10, sng.off)); singSave(); singBar(); }
function singDiff(v){
  const cur = sng.diff === "just" ? "stage" : sng.diff, i = SING_DIFF_ORDER.indexOf(cur);
  const picked = v === "just" ? "stage" : v;
  sng.diff = typeof picked === "string" && Object.hasOwn(SING_DIFFS, picked) ? picked : SING_DIFF_ORDER[(i + 1) % SING_DIFF_ORDER.length];
  LS.set("ra_sngdiff2", sng.diff); singBar();
}
function singMode(v){
  const i = SING_MODE_ORDER.indexOf(sng.mode);
  sng.mode = typeof v === "string" && Object.hasOwn(SING_MODES, v) ? v : SING_MODE_ORDER[(i + 1) % SING_MODE_ORDER.length];
  LS.set("ra_sngmode", sng.mode); singBar();
}
function singDemoStop(){
  if(!sng.demo) return;
  clearInterval(sng.demo.timer);
  if(Array.isArray(sng.demo.nodes)) for(const nd of sng.demo.nodes) try{ nd.stop?.(); nd.disconnect?.(); }catch{}
  sng.demo = null;
  if(String(sng.uri || "").startsWith("demo:sing:")){ sng.chart = null; sng.uri = null; singReset(); }
  singBar();
}
function singPlayDemoTone(hz, delaySec, durSec, wave, vol){
  const mv = typeof masterVolScale === "function" ? masterVolScale() : 0.7;
  if(mv <= 0.001 || typeof ac === "undefined" || !ac || ac.state !== "running" || !(hz > 0)) return;
  try{
    const peak = Math.max(0.0005, (vol || 0.024) * mv);
    const t = ac.currentTime + Math.max(0.005, delaySec || 0), d = Math.max(0.03, durSec || 0.12), g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.01);
    g.gain.setValueAtTime(peak, Math.max(t + 0.012, t + d - 0.015));
    g.gain.exponentialRampToValueAtTime(0.0004, t + d);
    g.connect(ac.destination); if(typeof synthBus !== "undefined" && synthBus) g.connect(synthBus);
    const o = ac.createOscillator(); o.type = wave || "triangle"; o.frequency.setValueAtTime(hz, t); o.connect(g);
    o.start(t); o.stop(t + d + 0.02);
    if(sng.demo && Array.isArray(sng.demo.nodes)){
      sng.demo.nodes.push(o);
      if(sng.demo.nodes.length > 48) sng.demo.nodes.splice(0, sng.demo.nodes.length - 48);
    }
  }catch{}
}
function singDemoStart(idx = 0, modeOverride){
  singDemoStop();
  sng.free = false;
  sng.autoFree = false;
  const pickIdx = Math.max(0, Math.min(SING_DEMOS.length - 1, idx | 0)), d = SING_DEMOS[pickIdx];
  const c = singParse(d.txt, { keepLyrics:true }); if(!c) return false;
  if(typeof modeOverride === "string" && Object.hasOwn(SING_MODES, modeOverride)) singMode(modeOverride);
  sng.chart = c; sng.uri = "demo:sing:" + pickIdx; sng.off = 0; singReset();
  const demo = sng.demo = { idx:pickIdx, t0:performance.now(), dur:singEnd(c) + 1.5, guide:true, stepPlayed:new Set(), lastBeat:-1, timer:0, nodes:[] };
  if(typeof initAudio === "function") try{ initAudio(); }catch{}
  if(typeof ac !== "undefined" && ac && ac.state === "suspended") try{ ac.resume().catch(() => {}); }catch{}
  if(typeof showWin === "function" && $("#sng") && typeof vis === "object" && !vis.sng) showWin("sng", true);
  if($("#snghelp") && !$("#snghelp").hidden) singHelp(false);
  const stepSec = 60/(d.bpm*2);
  demo.timer = setInterval(() => {
    if(sng.demo !== demo){ clearInterval(demo.timer); return; }
    const t = (performance.now() - demo.t0)/1000;
    const beatNum = Math.floor(t/stepSec);
    if(beatNum !== demo.lastBeat && t >= 0 && t <= singEnd(c) + .4){
      demo.lastBeat = beatNum;
      const rootMidi = d.root + (Math.floor(beatNum/8) % 4 === 2 ? 5 : Math.floor(beatNum/8) % 4 === 3 ? 7 : 0);
      if(beatNum % 2 === 0) singPlayDemoTone(midiHz(rootMidi - 12), 0.01, stepSec*1.5, "triangle", 0.026);
      if(beatNum % 4 === 0){
        singPlayDemoTone(midiHz(rootMidi + 7), 0.01, stepSec*3.2, "sine", 0.012);
        singPlayDemoTone(midiHz(rootMidi + 12), 0.01, stepSec*3.2, "sine", 0.01);
      }
      if(demo.guide){
        for(let i = 0; i < c.notes.length; i++){
          if(demo.stepPlayed.has(i)) continue;
          const nt = c.notes[i];
          if(t >= nt.t - 0.04 && t <= nt.t + nt.d){
            demo.stepPlayed.add(i);
            singPlayDemoTone(midiHz(nt.m), 0.01, Math.min(1.2, Math.max(0.08, nt.d*.92)), "sine", 0.022);
          }
        }
      }
    }
    if(t > demo.dur + 0.5){ clearInterval(demo.timer); demo.timer = 0; }
  }, 45);
  singBar();
  if(typeof flash === "function") flash("Demo Jam: " + d.title + " (" + SING_MODES[sng.mode].bar + ")!", true);
  return true;
}
/* ---- Chartless Just Sing-Along + Full-Screen Stage + DayAmp LCD/Stage Groove Engine + Friend Voting ---- */
function singFreeFeed(P, tSec, hz, clar){
  if(!P) return null;
  if(!Array.isArray(P.trace)) P.trace = [];
  const gate = singGateOf(sng.diff), st = P.sm ||= { buf:[], m:null, tm:-9 };
  const ts = Number.isFinite(tSec) ? tSec : performance.now()/1000;
  let freq = (typeof hz === "number" && Number.isFinite(hz) && hz >= 20 && hz <= 5000) ? hz : null;
  if(freq && clar != null && Number.isFinite(clar) && clar < gate) freq = null;
  let m = null;
  if(freq){
    const raw = hzMidi(freq);
    if(Number.isFinite(raw)){
      st.buf.push(raw); if(st.buf.length > SING_MED) st.buf.shift();
      const sorted = st.buf.slice().sort((a, b) => a - b), med = sorted[sorted.length >> 1];
      st.m = st.m == null || Math.abs(med - st.m) > 3 ? med : st.m + .45*(med - st.m);
      st.tm = ts; m = st.m;
    }
  }else if(st.m != null && ts - st.tm <= SING_HOLD){ m = st.m; }
  else { st.buf.length = 0; st.m = null; }
  if(P === sng) sng.freeNote = m != null ? singMidiName(m) : "";
  P.trace.push({ t:ts, m, off:0, held:false });
  while(P.trace.length && (P.trace[0].t < ts - 9 || P.trace.length > 600)) P.trace.shift();
  if(m != null){
    const now = performance.now();
    sng.freeLastVoiced = now;
    sng.freeStreak = (sng.freeStreak || 0) + 1;
    const prev = Number.isFinite(sng.freeVibe) ? sng.freeVibe : 0;
    sng.freeVibe = Math.min(100, Math.max(18, prev + (P === sng ? 1.5 : 1.1)));
    const G = sng.game ||= singGameNew();
    G.crowd = Math.min(100, Math.round(45 + sng.freeVibe*.55));
    const cfg = singDiffCfg(sng.diff);
    if(cfg.drive && !G.driveOn && sng.freeVibe >= 50) G.drive = Math.min(100, (G.drive || 0) + 1.25);
    for(const [th, msg, col] of [[25,"LOCKED IN!","#8fd0ff"],[50,"ON FIRE!","#5effa8"],[75,"ENCORE HYPE!!","#ffd166"],[95,"PURE MAGIC!!","#ff7af5"]]){
      if(prev < th && sng.freeVibe >= th && (sng.freeMile || 0) < th){
        sng.freeMile = th;
        sng.freeCallout = { text:msg, col, born:now };
        singConfettiBurst(th >= 75 ? 18 : 10);
      }
    }
    if(sng.freeStreak % 45 === 1 && sng.freeVibe >= 50){
      singConfettiBurst(8);
    }
  }
  return { t:ts, m, vibe:sng.freeVibe, note:sng.freeNote };
}
function singFreeStart(stayWindow){
  singDemoStop();
  singReset();
  sng.free = true;
  sng.freeVibe = Math.max(20, Number.isFinite(sng.freeVibe) && sng.freeVibe > 0 ? sng.freeVibe : 22);
  sng.freeStreak = 0;
  sng.freeMile = 0;
  sng.freeNote = "";
  sng.freeBarAt = 0;
  sng.freeLastVoiced = performance.now();
  sng.freeCallout = { text:"JUST SING-ALONG!", col:null, born:performance.now() };
  if($("#snghelp") && !$("#snghelp").hidden) singHelp(false);
  if(typeof loadLyrics === "function" && S.track && (typeof lyrFor === "undefined" || lyrFor !== S.track.uri)) loadLyrics();
  if(!stayWindow && typeof showWin === "function" && $("#sng") && typeof vis === "object" && !vis.sng) showWin("sng", true);
  singBar();
  singStageBarSync();
  if(typeof flash === "function") flash("Just Sing-Along mode! Sing freely to any track - zero chart needed!", true);
  return true;
}
function singFreeStop(){
  sng.free = false;
  sng.autoFree = false;
  sng.freeNote = "";
  sng.freeStreak = 0;
  sng.freeMile = 0;
  sng.freeVibe = 0;
  sng.freeCallout = null;
  sng.freeBarAt = 0;
  singReset();
  singBar();
  singStageBarSync();
}
function singMugenAtLast(){
  const cat = typeof backdropMugenCatalog === "function" ? backdropMugenCatalog() : [];
  if(!cat.length) return !(mgb && mgb.demoId === "neon_rooftop");
  const idx = cat.findIndex(item => mgb?.demoId ? item.demoId === mgb.demoId : item.key === mgb?.name);
  return idx < 0 || idx + 1 >= cat.length;
}
let singDiscordLastSig = "";
async function singCopyDiscordInvite(roomOverride){
  let room = roomOverride || sng.room;
  if(!room && typeof micRoomOpen === "function"){
    try{ room = await micRoomOpen(); }catch{}
  }
  const r = room && typeof room === "object" ? room : {};
  const invite = typeof partyDiscordInviteText === "function"
    ? partyDiscordInviteText(r, "sing")
    : ["Join my DayAmp Sing Stage & Voting room!", r.link ? ("Link: " + r.link) : (r.code ? "Room code: " + r.code : ""), r.pin ? ("Room PIN: " + r.pin) : ""].filter(Boolean).join("\n");
  const ready = typeof partyIsDiscordReady === "function" ? partyIsDiscordReady(r) : false;
  const okMsg = ready
    ? "Copied Sing Discord invite!"
    : "Copied Sing invite (local link) — run python3 tools/discord_party.py for off-network Discord friends!";
  if(typeof partyCopyText === "function") partyCopyText(invite, okMsg);
  else if(typeof navigator !== "undefined" && navigator.clipboard?.writeText) navigator.clipboard.writeText(invite).then(() => { if(typeof flash === "function") flash(okMsg, true); }).catch(() => {});
  else if(typeof flash === "function") flash(okMsg, true);
  return invite;
}
function singStageDiscordSync(force){
  if(typeof discordVoiceUpdate !== "function") return;
  if(!sng.stage && !(sng.vote && sng.vote.open)) return;
  const gameTitle = sng.band ? "DayBand Co-op" : "Sing Stage";
  let topic = "";
  if(sng.vote && sng.vote.open){
    topic = sng.vote.revealed && sng.vote.winner
      ? ("Crowd Favorite: " + sng.vote.winner)
      : "Vote: Who Sang Best?";
  }else if(sng.demo && SING_DEMOS[sng.demo.idx]){
    topic = SING_DEMOS[sng.demo.idx].title + " · " + SING_DEMOS[sng.demo.idx].subtitle;
  }else if(typeof lyr === "object" && lyr && lyr.synced && typeof lyrFor === "string" && lyrFor === S.track?.uri && typeof lyrIdx === "number" && lyrIdx >= 0 && lyr.lines?.[lyrIdx]?.text){
    topic = String(lyr.lines[lyrIdx].text);
  }else if(S.track?.name){
    topic = S.track.artists ? (S.track.name + " — " + S.track.artists) : S.track.name;
  }else if(sng.free){
    topic = "Just Sing-Along · Free Mic";
  }else{
    topic = "Ready on Stage";
  }
  let up = (typeof discordVoice === "object" && discordVoice?.bridgeMembers?.length)
    ? String(discordVoice.bridgeMembers[0].name || "Host")
    : (typeof discordVoice === "object" && discordVoice?.hostName && discordVoice.hostName !== "You" ? discordVoice.hostName : "Host");
  let cast = null;
  if(sng.room && sng.room.phones && sng.room.phones.size){
    const phones = [...sng.room.phones.values()].sort((a, b) => (a.slot || 9) - (b.slot || 9) || (a.n || 0) - (b.n || 0));
    cast = [];
    for(const p of phones){
      const nm = String(p.label || (p.slot ? "P" + p.slot : "Singer " + p.n)).trim();
      if(nm && !cast.includes(nm)) cast.push(nm);
    }
    const p1 = phones.find(p => p.slot === 1) || phones[0];
    if(p1) up = String(p1.label || (p1.slot ? "P" + p1.slot : "P1")).trim() || "P1";
  }
  if(sng.vote && sng.vote.open){
    cast = Array.isArray(sng.vote.choices) && sng.vote.choices.length ? sng.vote.choices.slice() : cast;
    if(sng.vote.revealed && sng.vote.winner) up = sng.vote.winner;
  }
  let next = "";
  if(sng.onDeck && sng.onDeck.by) next = String(sng.onDeck.by);
  else if(Array.isArray(sng.requests) && sng.requests.length && sng.requests[0]?.by) next = String(sng.requests[0].by);
  else if(Array.isArray(sng.lineQueue) && sng.lineQueue.length && sng.lineQueue[0]?.name) next = String(sng.lineQueue[0].name);
  if(cast && next && !cast.includes(next)) cast.push(next);
  const role = (sng.vote && sng.vote.open)
    ? (sng.vote.revealed ? "CROWD FAVORITE" : "VOTING OPEN")
    : (sng.band ? "VOCALS + STEPS" : "ON MIC");
  const sig = [gameTitle, topic, up, next, role, cast ? cast.join(",") : ""].join("|");
  if(!force && sig === singDiscordLastSig) return;
  singDiscordLastSig = sig;
  const payload = { game:"sing", gameTitle, topic, spotlight:{ up, next, role }, cast:(cast && cast.length) ? cast : [] };
  discordVoiceUpdate(payload);
  singStageDockDiscord();
}
function singStageDockDiscord(){
  if(typeof document === "undefined") return;
  const ov = $("#sngov");
  const setupBody = $("#setupBody");
  const dcOn = typeof discordVoice === "object" && !!(discordVoice && discordVoice.on);
  const allDocks = typeof document.querySelectorAll === "function" ? [...document.querySelectorAll("#dc_voice_bar")] : ($("#dc_voice_bar") ? [$("#dc_voice_bar")] : []);
  if(sng.stage && dcOn && ov){
    let dock = (setupBody && allDocks.find(d => setupBody.contains?.(d) || d.parentNode === setupBody)) || allDocks[0] || null;
    if(!dock) return;
    for(const other of allDocks){ if(other !== dock) other.remove?.(); }
    if(dock.parentNode !== ov){
      const bar = $("#sng_st_bar");
      if(bar && bar.parentNode === ov && typeof ov.insertBefore === "function") ov.insertBefore(dock, bar.nextSibling);
      else ov.append?.(dock);
    }
    dock.hidden = false;
    if(!dock.dataset?.sngDockWired){
      if(dock.dataset) dock.dataset.sngDockWired = "1";
      for(const evName of ["pointerdown", "pointerup", "click", "dblclick"]){
        dock.addEventListener?.(evName, ev => {
          ev.stopPropagation();
          if(evName === "click" && sng.stage){
            Promise.resolve().then(() => { if(sng.stage) singStageDockDiscord(); });
          }
        });
      }
    }
  }else if(ov){
    for(const dock of allDocks){
      if(dock.parentNode === ov){
        if(setupBody && !allDocks.some(d => d !== dock && d.parentNode === setupBody)){
          if(typeof setupBody.prepend === "function") setupBody.prepend(dock);
          else setupBody.append?.(dock);
          if(!dcOn) dock.hidden = true;
        }else{
          dock.remove?.();
        }
      }
    }
  }
}
function singStageTopClearance(dpr, compactBand){
  if(!sng.stage) return 0;
  const bar = $("#sng_st_bar");
  const barBot = bar ? ((bar.offsetTop || 0) + (bar.offsetHeight || 42)) : 46;
  let px = Math.max(compactBand ? 34 : 46, barBot) + 6;
  const ov = $("#sngov");
  const dv = ov?.querySelector ? ov.querySelector("#dc_voice_bar") : null;
  if(dv && !dv.hidden && (dv.offsetHeight || 0) > 0){
    const dvBot = (dv.offsetTop || px) + dv.offsetHeight;
    px = Math.max(px, dvBot + 6);
  }
  return px*dpr;
}
function singStageBarEnsure(){
  const ov = $("#sngov");
  if(!ov) return null;
  let bar = $("#sng_st_bar");
  if(!bar){
    bar = document.createElement("div");
    bar.id = "sng_st_bar";
    for(const evName of ["pointerdown", "pointerup", "click", "dblclick"]){
      bar.addEventListener?.(evName, ev => ev.stopPropagation());
    }
    const mk = (id, lbl, fn, cls) => {
      const b = document.createElement("button");
      b.type = "button"; b.id = id; b.textContent = lbl; if(cls) b.className = cls;
      b.onclick = ev => { ev.stopPropagation(); fn(ev); singStageBarSync(); };
      return b;
    };
    const nextBg = () => {
      const mOn = typeof mgb !== "undefined" && mgb && mgb.on;
      const pOn = typeof ph !== "undefined" && ph && ph.on;
      if(mOn){
        if(!singMugenAtLast()){
          if(typeof stepBackdrop === "function") stepBackdrop(1).then?.(() => singStageBarSync())?.catch?.(() => {});
          else if(typeof mugenUseDemo === "function") mugenUseDemo("sunset_pier");
        } else if(typeof bgUse === "function"){
          Promise.resolve(bgUse("milk")).then(() => singStageBarSync()).catch(() => {});
        }
      }else if(pOn){
        if(typeof photoShow === "function") photoShow(true);
      }else if(typeof stepPreset === "function"){
        stepPreset(1);
      }
    };
    const brand = document.createElement("span");
    brand.className = "sst_brand";
    const led = document.createElement("i");
    led.className = "sst_led";
    const bTxt = document.createElement("span");
    bTxt.textContent = "SING STAGE";
    brand.append(led, bTxt);
    const lcd = document.createElement("span");
    lcd.id = "sst_lcd";
    lcd.className = "sst_lcd";
    lcd.textContent = "READY";
    const exitBtn = mk("sst_exit", "✕ EXIT", () => setSingStage(false), "exit");
    exitBtn.title = "Exit Sing Stage (Esc)";
    exitBtn.setAttribute?.("aria-label", "Exit Sing Stage");
    const bandBtn = mk("sst_band", "BAND", () => { if(typeof setDayBand === "function") setDayBand(!sng.band); else flash("DayBand module loading…"); }, "sst_sec");
    bandBtn.title = "DayBand Co-op: Sing + DayMania Steps together";
    const perfBtn = mk("sst_perf", "CAST", () => { if(typeof singPerformerOpen === "function") singPerformerOpen(); else flash("Stage Performers loading…"); }, "sst_sec");
    perfBtn.title = "Stage Performers (P1-P4 M.U.G.E.N. / Scrapbook avatars)";
    const reqBtn = mk("sst_req", "REQ", () => { if(typeof singRequestsOpen === "function") singRequestsOpen(); else flash("Party Queue loading…"); }, "sst_sec");
    reqBtn.title = "Guest Song Request Queue (host-approved)";
    const lineBtn = mk("sst_line", "LINE", () => { if(typeof singSwitchboardOpen === "function") singSwitchboardOpen(); else flash("DayLine Switchboard loading…"); }, "sst_sec");
    lineBtn.title = "DayLine Switchboard (Discord & Phone Mics, Funnel, !callin)";
    const dcBtn = mk("sst_discord", "Discord", () => {
      const nextOn = !(typeof discordVoice === "object" && discordVoice && discordVoice.on);
      singStageDiscordSync(true);
      if(typeof discordVoiceSetOpen === "function") discordVoiceSetOpen(nextOn);
      else if(typeof flash === "function") flash("Discord Voice Overlay loading…");
      singStageDockDiscord();
    }, "sst_discord dv_tog_btn");
    dcBtn.title = "Toggle live Discord Voice & Stage Spotlight Overlay";
    dcBtn.setAttribute?.("aria-pressed", (typeof discordVoice === "object" && discordVoice && discordVoice.on) ? "true" : "false");
    const moreBtn = mk("sst_more", "⋯", () => {
      const on = bar.classList.toggle("expanded");
      moreBtn.setAttribute?.("aria-expanded", on ? "true" : "false");
    }, "sst_more");
    moreBtn.title = "Expand Sing Stage controls (Demo, DayBand, Cast, Backdrop, Queue, DayLine, Volume)";
    moreBtn.setAttribute?.("aria-label", "More Sing Stage controls");
    moreBtn.setAttribute?.("aria-expanded", "false");
    const lookBtn = mk("sst_look", "Cinema ▾", ev => {
      if(ev?.shiftKey && typeof singLookCycle === "function"){ singLookCycle(1); return; }
      if(typeof singStylePopToggle === "function"){ singStylePopToggle(); return; }
    }, "sst_style sst_mob_sec");
    lookBtn.title = "Karaoke Styling & Slot Mixer (Shift+Click or Shift+T to cycle styles)";
    lookBtn.setAttribute?.("aria-haspopup", "dialog");
    lookBtn.setAttribute?.("aria-expanded", "false");
    bar.append(
      brand,
      lcd,
      mk("sst_mic", "MIC", () => sng.on ? singMicOff() : singMic()),
      mk("sst_vote", "VOTE", () => singVoteOpen()),
      mk("sst_drv", "ENCORE", () => { if(!singTriggerDrive()) flash("Sing glowing hype phrases to charge Encore Drive (50%+)!", true); }),
      lookBtn,
      mk("sst_free", "FREE", () => sng.free ? singFreeStop() : singFreeStart(true), "sst_sec"),
      mk("sst_demo", "DEMO", () => singDemoStart(0), "sst_sec"),
      bandBtn,
      mk("sst_style", "STAGE", () => { LS.set("ra_sngstyle", singStyle() === "stage" ? "purist" : "stage"); flash("Sing presentation: " + (singStyle() === "stage" ? "DayAmp Stage Default" : "Purist UltraStar")); }, "sst_sec"),
      perfBtn,
      mk("sst_bg", "BG: MILKDROP", e => { if(typeof singBackdropMenu === "function") singBackdropMenu(e); else if(typeof mugenMenu === "function") mugenMenu(e); }, "sst_sec"),
      mk("sst_nextbg", "PRESET ▸", nextBg, "sst_sec"),
      reqBtn,
      lineBtn
    );
    if(typeof renderVolPillHtml === "function" && typeof document.createElement === "function"){
      const vw = document.createElement("span");
      vw.style.cssText = "display:inline-flex;flex:none";
      vw.innerHTML = renderVolPillHtml("sst_vol", { cls:"da_vol_compact sst_vol sst_sec", title:"Sing Stage volume", ariaLabel:"Sing Stage volume" });
      if(vw.firstElementChild){
        bar.append(vw.firstElementChild);
        if(typeof wireVolPill === "function") wireVolPill(bar, "sst_vol");
      }
    }
    bar.append(dcBtn, moreBtn, exitBtn);
    ov.append(bar);
  }
  return bar;
}
function singStageBarSync(){
  const bar = $("#sng_st_bar");
  if(!bar) return;
  const mb = $("#sst_mic"), fb = $("#sst_free"), db = $("#sst_demo"), bdb = $("#sst_band"), lb = $("#sst_look"), sb = $("#sst_style"), pfb = $("#sst_perf"), bgb = $("#sst_bg"), nbg = $("#sst_nextbg"), rqb = $("#sst_req"), lnb = $("#sst_line"), vb = $("#sst_vote"), drb = $("#sst_drv"), dcb = $("#sst_discord"), mrb = $("#sst_more"), lcd = $("#sst_lcd");
  const purist = singStyle() === "purist";
  if(mb){ mb.classList.toggle("on", !!sng.on); mb.setAttribute?.("aria-pressed", sng.on ? "true" : "false"); mb.textContent = sng.on ? "MIC ON" : "MIC OFF"; }
  if(fb){ fb.classList.toggle("on", !!sng.free); fb.setAttribute?.("aria-pressed", sng.free ? "true" : "false"); }
  if(db){ db.classList.toggle("on", !!sng.demo); db.setAttribute?.("aria-pressed", sng.demo ? "true" : "false"); }
  if(bdb){ bdb.classList.toggle("on", !!sng.band); bdb.setAttribute?.("aria-pressed", sng.band ? "true" : "false"); }
  if(lb){
    const lk = typeof singLookResolve === "function" ? singLookResolve() : null;
    const popOn = !!($("#sng_style_pop")?.classList?.contains?.("show"));
    lb.textContent = lk ? (lk.short + " ▾") : "Style ▾";
    if(lk && lb.style) lb.style.setProperty("--sst-dot", lk.swatch?.[1] || "#fbbf24");
    lb.classList.toggle("on", popOn);
    lb.setAttribute?.("aria-expanded", popOn ? "true" : "false");
  }
  if(sb){ sb.textContent = purist ? "PURIST" : "STAGE"; sb.classList.toggle("on", purist); sb.setAttribute?.("aria-pressed", purist ? "true" : "false"); }
  if(pfb) pfb.hidden = purist;
  const mOn = typeof mgb !== "undefined" && mgb && mgb.on;
  const pOn = typeof ph !== "undefined" && ph && ph.on;
  if(bgb) bgb.textContent = mOn ? "BG: STAGE" : pOn ? "BG: PHOTO" : "BG: MILKDROP";
  if(nbg) nbg.textContent = mOn ? (singMugenAtLast() ? "MILKDROP ▸" : "NEXT STAGE ▸") : pOn ? "NEXT PHOTO ▸" : "PRESET ▸";
  if(rqb){ const rc = Array.isArray(sng.requests) ? sng.requests.length : 0; rqb.textContent = rc ? "REQ " + rc : "REQ"; rqb.classList.toggle("go", rc > 0); }
  if(lnb){ const lc = (sng.room ? sng.room.phones.size : 0) + (Array.isArray(sng.lineQueue) ? sng.lineQueue.length : 0); lnb.textContent = lc ? "LINE " + lc : "LINE"; lnb.classList.toggle("on", !!(sng.room && sng.room.phones.size)); lnb.classList.toggle("go", Array.isArray(sng.lineQueue) && sng.lineQueue.length > 0); }
  if(vb){ vb.classList.toggle("on", !!(sng.vote && sng.vote.open)); vb.setAttribute?.("aria-pressed", (sng.vote && sng.vote.open) ? "true" : "false"); }
  if(dcb){ const dcOn = typeof discordVoice === "object" && !!(discordVoice && discordVoice.on); dcb.classList.toggle("on", dcOn); dcb.setAttribute?.("aria-pressed", dcOn ? "true" : "false"); }
  if(mrb){ mrb.setAttribute?.("aria-expanded", bar.classList?.contains?.("expanded") ? "true" : "false"); }
  const G = sng.game;
  if(drb && G){
    drb.hidden = purist;
    drb.classList.toggle("on", !!G.driveOn);
    drb.setAttribute?.("aria-pressed", G.driveOn ? "true" : "false");
    drb.classList.toggle("go", !G.driveOn && G.drive >= 50);
    drb.textContent = G.driveOn ? "ENCORE 2X!" : "ENCORE " + Math.round(Math.min(100, Math.max(0, G.drive || 0))) + "%";
  }
  if(lcd){
    if(sng.band && typeof dayBandSummary === "function"){
      const bs = dayBandSummary();
      lcd.textContent = "BAND " + bs.bandPoints.toLocaleString() + " · " + bs.stepGrade;
    }else if(sng.free) lcd.textContent = "VIBE " + Math.round(sng.freeVibe || 0) + "%" + (sng.freeNote ? " · " + sng.freeNote : "");
    else if(sng.live) lcd.textContent = sng.live.score.toLocaleString() + " · " + singDiffCfg(sng.diff).bar;
    else if(sng.demo) lcd.textContent = "DEMO · " + singDiffCfg(sng.diff).bar;
    else lcd.textContent = singDiffCfg(sng.diff).bar + " · " + (SING_MODES[sng.mode]?.bar || "SOLO");
  }
  singStageDiscordSync();
}
function singAttachTwitch(){
  if(typeof twitchShow !== "object" || !twitchShow) return;
  twitchShow.attachGame({
    game:"sing",
    roundId:"sing:stage",
    onIntent:intent => {
      if(!sng.stage) return;
      const who = intent.display_name || "Chat";
      if(intent.action === "callin"){
        if(typeof singLineEnqueueCaller === "function") singLineEnqueueCaller({ name:who, userId:intent.user_id, note:intent.user_input || "", source:intent.source || "twitch" });
        singStageBarSync();
        if(typeof flash === "function") flash(`[DayLine] ${who} rang in for Line 1-4! Open LINE to patch.`, true);
        return;
      }
      if(intent.action === "step_mod" || intent.action === "hype_bonus" || intent.action === "points_gag" || intent.action === "bet_hype"){
        const G = sng.game ||= singGameNew();
        G.drive = Math.min(100, Math.max(0, (G.drive || 0) + 35));
        sng.freeVibe = Math.min(100, Math.max(0, (sng.freeVibe || 0) + 30));
        sng.freeNote = `${who}: ${intent.action === "points_gag" ? "+1M PTS!" : "HYPE!"}`.slice(0, 26);
        singStageBarSync();
        if(typeof glowBurst === "function") glowBurst(1.3);
        if(typeof mugenReact === "function") mugenReact("hype", { slot:"both", label:intent.action === "points_gag" ? "+1M PTS!" : "SING HYPE!", force:true });
        if(typeof flash === "function") flash(`[Channel Points] ${who}: ${intent.action === "points_gag" ? "+1,000,000 Sing Points!" : "Vocal Drive Surge!"}`);
        return;
      }
      if(intent.action === "sfx_callout"){
        if(typeof glowBurst === "function") glowBurst(1.2);
        if(typeof flash === "function") flash(`[Channel Points] ${who} cheered on Sing Stage!`);
        return;
      }
      if(intent.action === "backdrop" && typeof twitchResolveBackdrop === "function"){
        const bd = twitchResolveBackdrop(intent.value);
        if(bd?.kind === "cyber" && typeof cyberOn === "function"){ cyberOn(); if(typeof cyberTrigger === "function") cyberTrigger(bd.arg); }
        else if(bd?.kind === "glow" && typeof glowSet === "function"){ glowSet(true); if(typeof glowBurst === "function") glowBurst(1.25); }
        else if(bd?.kind === "mugen" && bd.arg && typeof mugenUse === "function"){ mugenUse(bd.arg).catch?.(() => {}); }
        singStageBarSync();
        if(bd && typeof flash === "function") flash(`[Channel Points] ${who} -> ${bd.label}!`);
      }
    }
  });
}
function setSingStage(v){
  const want = !!v;
  if(!want && !sng.stage && !document.body.classList.contains("sngstage")){
    return sng.stage;
  }
  if(want && sng.stage){
    document.body.classList.add("sngstage");
    $("#sngov")?.classList.add("on");
    singStageBarEnsure();
    singStageBarSync();
    if(typeof discordVoice === "object" && discordVoice){
      discordVoice.onOrbPick = null;
      discordVoice.onSquadChange = null;
      if(typeof discordCallModeGet === "function" && discordCallModeGet() && !discordVoice.on && typeof discordVoiceSetOpen === "function"){
        discordVoiceSetOpen(true);
      }
    }
    singStageDiscordSync(true);
    singStageDockDiscord();
    singAttachTwitch();
    return sng.stage;
  }
  if(want){
    if(typeof partyStageOn === "function" && partyStageOn() && typeof partyStageSet === "function") partyStageSet(false);
    if(typeof stage === "number" && stage && typeof setStage === "function") setStage(false);
    if(typeof fill === "boolean" && fill && typeof setFill === "function") setFill(false);
    if(typeof vpSt === "object" && vpSt.stage && typeof vpSetStage === "function") vpSetStage(false);
    sng.wasWall = !!(typeof wall === "boolean" && wall);
    sng.stage = true;
    document.body.classList.add("sngstage");
    $("#sngov")?.classList.add("on");
    try{
      if(typeof wall === "boolean" && !wall && $("#mdc") && $("#mdo") && $("#wall")) $("#wall").prepend($("#mdc"), $("#mdo"));
      if(typeof bgRestore === "function") bgRestore();
      if(typeof initViz === "function" && (typeof viz === "undefined" || !viz) && (typeof viz2d === "undefined" || !viz2d) && !(typeof mgb === "object" && mgb.on) && !(typeof ph === "object" && ph.on) && !(typeof cyber === "object" && cyber.on)) initViz();
      if(typeof sizeViz === "function") sizeViz();
    }catch{}
    const autoStartedFree = !singHasActiveChart() && !sng.demo && !sng.free;
    if(autoStartedFree){
      singFreeStart(true);
      sng.autoFree = true;
    }else{
      sng.autoFree = false;
    }
    singStageBarEnsure();
    singStageBarSync();
    if(typeof discordVoice === "object" && discordVoice){
      discordVoice.onOrbPick = null;
      discordVoice.onSquadChange = null;
      if(typeof discordCallModeGet === "function" && discordCallModeGet() && !discordVoice.on && typeof discordVoiceSetOpen === "function"){
        discordVoiceSetOpen(true);
      }
    }
    singStageDiscordSync(true);
    singStageDockDiscord();
    singAttachTwitch();
    if(typeof flash === "function") flash("Sing Stage! Press Esc or EXIT STAGE to leave", true);
  }else{
    if(sng.band && typeof setDayBand === "function") setDayBand(false, true);
    sng.stage = false;
    if(typeof twitchShow === "object" && twitchShow) twitchShow.detachGame("sing");
    document.body.classList.remove("sngstage");
    const sbar = $("#sng_st_bar");
    if(sbar){ sbar.classList?.remove?.("expanded"); $("#sst_more")?.setAttribute?.("aria-expanded", "false"); }
    singStageDockDiscord();
    const vb = $("#sng_vote_box"); if(vb) vb.classList.remove("show");
    if(typeof singStylePopClose === "function") singStylePopClose();
    try{ const mn = $("#menu"); if(mn) mn.style.display = "none"; }catch{}
    if(sng.autoFree){
      singFreeStop();
      sng.autoFree = false;
    }
    if(sng.demo) singDemoStop();
    $("#sngov")?.classList.toggle("on", !!singOvOn());
    try{
      if(typeof wall === "boolean" && !wall && !sng.wasWall && !((typeof fill === "boolean" && fill) || (typeof stage === "number" && stage)) && $("#mdc") && $("#mdo") && $("#vizhole")){
        $("#vizhole").prepend($("#mdc"), $("#mdo"));
      }
      if(typeof sizeViz === "function") sizeViz();
    }catch{}
    if(typeof flash === "function") flash("Left Sing Stage");
  }
  try{ singBar(); }catch{}
  try{ if(typeof fsHudSync === "function") fsHudSync(); }catch{}
  return sng.stage;
}
function singBar(){
  const b = $("#s_mic");
  const cfg = singDiffCfg(sng.diff), mCfg = SING_MODES[sng.mode] || SING_MODES.solo, G = sng.game ||= singGameNew();
  if(b){
    b.classList.toggle("on", sng.on);
    const stg = $("#s_sngstage"); if(stg) stg.classList.toggle("on", !!sng.stage);
    const frb = $("#s_free"); if(frb) frb.classList.toggle("on", !!sng.free);
    const df = $("#s_diff"); if(df) df.textContent = cfg.bar;
    const md = $("#s_mode"); if(md) md.textContent = mCfg.bar;
    const dr = $("#s_drive"); if(dr){
      dr.classList.toggle("on", !!G.driveOn);
      dr.classList.toggle("ready", !G.driveOn && G.drive >= 50 && !!cfg.drive);
      dr.textContent = G.driveOn ? "2X ON!" : cfg.drive ? ("2X " + Math.round(Math.min(100, Math.max(0, G.drive || 0))) + "%") : "NO DRV";
    }
  }
  const r = sng.result, live = sng.live, sync = (sng.off >= 0 ? "+" : "") + sng.off.toFixed(1) + "s";
  singChip(); singStageBarSync();
  const demoTag = sng.demo ? "DEMO · " + SING_DEMOS[sng.demo.idx].title + " · " : "";
  const stEl = $("#sngstat");
  if(stEl) stEl.textContent = (sng.free
    ? "JUST SING · VIBE " + Math.round(sng.freeVibe || 0) + "%" + (sng.freeNote ? " · " + sng.freeNote : "")
    : r
    ? "*".repeat(r.stars) + (r.goldStars ? "+ " : " ") + r.grade + " " + r.stagePoints.toLocaleString() + "pts · " + r.hitPct + "%"
    : !sng.chart ? "no chart · press FULL, FREE, or Demo Jam"
    : demoTag + (live ? "P1 " + live.score.toLocaleString() + " (" + live.stars + "*)" : mCfg.bar + " · " + cfg.bar) + " · SYNC " + sync) + micStat();
}
function singTick(now){
  const tsNow = Number.isFinite(now) ? now : performance.now();
  if(sng.demo && S.track && S.playing && S.track.uri !== sng.uri) singDemoStop();
  if(!sng.demo && !sng.free && S.track && S.track.uri !== sng.uri) singFor();
  if(sng.stage && typeof discordVoice === "object" && discordVoice?.on) singStageDiscordSync();
  const c = sng.free ? null : sng.chart, t = singPosSec(), gate = singGateOf(sng.diff), G = sng.game ||= singGameNew();
  if(sng.an && sng.buf && tsNow - sng.last >= 20){
    sng.last = tsNow;
    try{
      sng.an.getFloatTimeDomainData(sng.buf);
      if(sng.cal){
        let e = 0; for(const v of sng.buf) e += v*v; sng.cal.v.push(Math.sqrt(e/sng.buf.length));
        if(tsNow - sng.cal.t0 > 1500){
          const v = sng.cal.v.sort((a, b) => a - b), med = v[v.length >> 1] || 0;
          sng.floor = Math.max(SING_FLOOR, Math.min(.05, med*2.5));
          sng.cal = null;
          if(typeof flash === "function") flash("Ready. Sing along.");
        }
      }else{
        const sr = (typeof ac === "object" && ac && Number.isFinite(ac.sampleRate) && ac.sampleRate > 0) ? ac.sampleRate : (sng.an?.context?.sampleRate || 48000);
        const r = singDetect(sng.buf, sr, sng.floor, SING_LO, SING_HI, SING_THR, sng.dy ||= singDywaNew());
        sng.hz = r.hz && r.clarity >= gate ? r.hz : null;
        if(c && !micHas(1)) singFeed(sng, t, r.hz, r.clarity);
        else if(sng.free && !micHas(1)) singFreeFeed(sng, tsNow/1000, r.hz, r.clarity);
      }
    }catch(e){ console.warn("sing", e); }
  }
  if(sng.free){
    if(tsNow - (sng.freeLastVoiced || 0) > 4200 && (sng.freeVibe || 0) > 20){
      sng.freeVibe = Math.max(20, sng.freeVibe - .08);
      if(sng.freeMile && sng.freeVibe < sng.freeMile - 15) sng.freeMile = 0;
    }
    if(G.driveOn){
      const left = Math.max(0, G.driveUntil - tsNow/1000);
      G.drive = Math.round(left*10);
      if(tsNow/1000 >= G.driveUntil){ G.driveOn = false; G.drive = 0; singBar(); }
    }
    if(tsNow - (sng.freeBarAt || 0) >= 200){ sng.freeBarAt = tsNow; singBar(); }
  }
  try{ if(c) singRate(t); }catch(e){ console.warn("sing", e); }
  if(c && sng.frames.length && tsNow - sng.scored > 450){ sng.scored = tsNow; sng.live = singScore(c, sng.frames, { diff:sng.diff });
    const gv = singGapVoiced(c, sng.frames); sng.bleed = gv.n >= 40 && gv.share > .6;
    if(sng.bleed && !sng.bleedSaid){ sng.bleedSaid = true; flash("The mic is hearing the music. Use headphones or move the mic closer to you", true); } singBar(); }
  for(let sl = 2; sl <= 4; sl++){
    const P = SING_PLAYERS[sl];
    if(c && P.frames.length && tsNow - P.scored > 450){ P.scored = tsNow; P.live = singScore(c, P.frames, { diff:sng.diff }); singBar(); }
  }
  const anyDone = !!c && (SING_PLAYERS.slice(1).some(P => P.frames.length > 20) || (sng.demo && t > singEnd(c) + .8));
  if(c && !sng.result && anyDone && t > singEnd(c) + .8) singFinish();
  if(tsNow - sng.drawn > 32){ sng.drawn = tsNow; try{ singDraw(t); }catch(e){ console.warn("sing", e); } }
}
const singFam = () => { const l = $("#lyrlist"); return (l && getComputedStyle(l).fontFamily) || "Arial,Helvetica,sans-serif"; };
const singOvPref = () => LS.get("ra_sngov") !== false;
const singView = () => { const v = LS.get("ra_sngview"); return v === "line" || v === "arrow" ? v : "both"; };
const singOvOn = () => !!(sng.stage || (vis.sng && (singHasActiveChart() || sng.free) && singOvPref() && !stage && (document.fullscreenElement || fill || idle && wall)));
const singCardOn = t => { if(sng.free) return false; const c = sng.chart, r = sng.result; return !!(c && r && r.uri === sng.uri && sng.cardOff !== r && !(singIsPlaying() && t < singEnd(c) + .8 && t > c.notes[0].t - 1)); };
function singDraw(t){ const fam = singFam(), dpr = Math.min(2, devicePixelRatio || 1), G = sng.game ||= singGameNew(), goal = sng.live ? sng.live.score : 0;
  G.shown += (goal - G.shown)*.2; if(Math.abs(goal - G.shown) < 2) G.shown = goal;
  const ptsGoal = sng.live ? Math.max(G.stagePoints, sng.live.stagePoints) : G.stagePoints;
  G.shownPts += (ptsGoal - G.shownPts)*.2; if(Math.abs(ptsGoal - G.shownPts) < 5) G.shownPts = ptsGoal;
  const paint = (cv, over) => { if(!cv) return; const W = Math.round(cv.offsetWidth*dpr), H = Math.round(cv.offsetHeight*dpr); if(!W || !H) return; if(cv.width !== W || cv.height !== H){ cv.width = W; cv.height = H; }
    const g = cv.getContext("2d"); if(!g) return; const th = singTheme(cv, over);
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.save(); try{ singPaint(g, W, H, dpr, t, { over, fam, th, fg:th.fg }); }finally{ g.restore(); } };
  const cv = $("#sngc"); if(cv && cv.offsetWidth) paint(cv, false);
  const ov = $("#sngov"), on = singOvOn(); if(ov){ ov.classList.toggle("on", on); if(on){ paint($("#sngovc"), true); singStageBarEnsure(); } }
  const res = $("#sngres"), home = on ? ov : $("#sng"); if(res){ if(res.parentElement !== home) home.append(res);
    const card = singCardOn(t), skip = !sng.free && !card && singSkipOn(t), hasCh = sng.free || singHasActiveChart(), none = !sng.free && !card && !skip && !hasCh;
    res.hidden = sng.free ? true : (!card && !skip && !none);
    for(const b of res.querySelectorAll("button")) b.hidden = b.id === "sr_skip" ? !skip : b.id === "sr_demo" ? !none : b.id === "sr_qchart" ? !(none && !!S.track) : b.id === "sr_find" ? !(none && S.track && !S.track.local) : b.id === "sr_load" ? !(none && !!S.track) : !card;
    if(!card && res.style.bottom) res.style.bottom = "";
    if(!card){ const ow = ov?.clientWidth || 0, px = on && ow ? Math.max(12, Math.round(Math.min(ow*.7, 620)*.033)) + "px" : "";
      if(res.style.fontSize !== px) res.style.fontSize = px; } } }
function drawStar(g, cx, cy, r, fillCol, strokeCol){
  g.save();
  g.beginPath();
  for(let i = 0; i < 10; i++){
    const a = -Math.PI/2 + i*Math.PI/5, rr = i % 2 === 0 ? r : r*.44;
    const x = cx + Math.cos(a)*rr, y = cy + Math.sin(a)*rr;
    i ? g.lineTo(x, y) : g.moveTo(x, y);
  }
  g.closePath();
  if(strokeCol){ g.lineWidth = Math.max(1.4, r*.24); g.lineJoin = "round"; g.strokeStyle = strokeCol; g.stroke(); }
  g.fillStyle = fillCol; g.fill();
  g.restore();
}
const SING_LCD_FONT = "VT323,monospace", SING_PIXEL_FONT = "Silkscreen,monospace";
function singParseRgb(col){
  const s = String(col || "").trim();
  let m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(s);
  if(m){
    const h = m[1].length === 3 ? [...m[1]].map(c => c + c).join("") : m[1];
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  m = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i.exec(s);
  if(m) return [Math.max(0, Math.min(255, Math.round(+m[1]))), Math.max(0, Math.min(255, Math.round(+m[2]))), Math.max(0, Math.min(255, Math.round(+m[3])))];
  return null;
}
function singLum(rgb){
  if(!rgb) return 0;
  return (0.299*rgb[0] + 0.587*rgb[1] + 0.114*rgb[2])/255;
}
function singRgba(col, a, fallback){
  const rgb = singParseRgb(col);
  return rgb ? `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})` : (fallback || col || `rgba(36,240,107,${a})`);
}
function singTheme(cv, over){
  const baseT = typeof T === "object" && T ? T : (typeof THEMES === "object" && THEMES.steel ? THEMES.steel : { frame:"#222533", hi:"#4b5169", lo:"#0d0f16", tb1:"#33384d", tb2:"#1c1f2c", lcd:"#04070a", on:"#24f06b", dim:"#0d2f1a", acc:"#e5c166", sel:"#24489a", cur:"#fff", ttl:"#f4f7ff", lbl:"#b6bdd4", vis:["#1cd45a","#e8dd22","#eb4228"] });
  let cs = null;
  try{
    const el = cv || (typeof document !== "undefined" ? document.documentElement : null);
    if(el && typeof getComputedStyle === "function") cs = getComputedStyle(el);
  }catch{}
  const tok = (k, fb) => {
    const v = cs?.getPropertyValue?.("--" + k)?.trim?.();
    return v || baseT[k] || fb;
  };
  const sv = typeof skin === "object" && skin?.on && skin.vis ? skin.vis : null;
  const frame = tok("frame", "#222533"), hi = tok("hi", "#4b5169"), lo = tok("lo", "#0d0f16");
  const tb1 = tok("tb1", "#33384d"), tb2 = tok("tb2", "#1c1f2c");
  const lcd = sv?.bg || tok("lcd", "#04070a");
  const on = tok("on", "#24f06b");
  const dim = sv?.dots || tok("dim", "#0d2f1a");
  const acc = tok("acc", "#e5c166"), sel = tok("sel", "#24489a"), cur = tok("cur", "#fff"), ttl = tok("ttl", "#f4f7ff");
  const lcdRgb = singParseRgb(lcd), lcdLum = lcdRgb ? singLum(lcdRgb) : 0.04;
  const light = !over && lcdLum > 0.48;
  const onRgb = singParseRgb(on), onLum = onRgb ? singLum(onRgb) : 0.65;
  const accRgb = singParseRgb(acc), accLum = accRgb ? singLum(accRgb) : 0.72;
  const curRgb = singParseRgb(cur), curLum = curRgb ? singLum(curRgb) : 0.85;
  const selRgb = singParseRgb(sel), tb1Rgb = singParseRgb(tb1), tb2Rgb = singParseRgb(tb2);
  let fg = on;
  if(over){
    fg = onRgb && onLum >= 0.36 ? on : "#f2f7ff";
  }else if(light && (!onRgb || onLum > 0.58)){
    fg = "#121826";
  }else if(!light && (!onRgb || onLum < 0.3)){
    fg = "#dff7eb";
  }
  let accSafe = acc;
  if(over){
    accSafe = (accRgb && accLum >= 0.36) ? acc : (curRgb && curLum >= 0.36 ? cur : "#ffd166");
  }else if(light){
    if(!accRgb || Math.abs(accLum - lcdLum) < 0.25){
      accSafe = (curRgb && Math.abs(curLum - lcdLum) >= 0.25) ? cur : (selRgb && Math.abs(singLum(selRgb) - lcdLum) >= 0.25 ? sel : (tb1Rgb ? tb1 : fg));
    }
  }else if(!accRgb || Math.abs(accLum - lcdLum) < 0.22){
    accSafe = curRgb && curLum >= 0.38 ? cur : "#ffd166";
  }
  const darkTb2 = tb2Rgb && singLum(tb2Rgb) <= 0.32 ? tb2 : "#080b18";
  const plate = over ? singRgba(darkTb2, 0.84, "rgba(8,11,24,.84)") : (light ? "rgba(18,24,42,.08)" : singRgba(frame, 0.88, "rgba(18,22,34,.88)"));
  const scrim = over ? singRgba(darkTb2, 0.60, "rgba(8,11,24,.60)") : "rgba(0,0,0,0)";
  const plateStroke = over ? singRgba(accSafe, 0.68, "#e5c166") : singRgba(accSafe, light ? 0.60 : 0.70, accSafe);
  const dot = singRgba(dim, light ? 0.26 : 0.48, singRgba(on, 0.16));
  const grid = singRgba(fg, over ? 0.12 : (light ? 0.15 : 0.13), "rgba(255,255,255,.12)");
  const fgSub = singRgba(fg, over ? 0.85 : (light ? 0.78 : 0.76), fg);
  const trackBg = over ? "rgba(6,9,20,.78)" : (light ? "rgba(0,0,0,.16)" : "rgba(0,0,0,.58)");
  const tubeFill = over ? "rgba(255,255,255,.22)" : (light ? singRgba(sel, 0.18, "rgba(0,0,128,.16)") : singRgba(fg, 0.14, "rgba(255,255,255,.15)"));
  const tubeStroke = over ? "rgba(255,255,255,.90)" : (light ? singRgba(fg, 0.85, "#111") : singRgba(fg, 0.82, "#dff7eb"));
  const hdrBg = over ? singRgba(tb1Rgb && singLum(tb1Rgb) <= 0.55 ? tb1 : "#1e2740", 0.92, "rgba(30,39,64,.92)") : singRgba(tb1, 0.92, "#2a3148");
  const ttlSafe = tb1Rgb && singLum(tb1Rgb) > 0.56 ? "#111622" : (singParseRgb(ttl) ? ttl : "#f4f7ff");
  const shadow = light ? "rgba(255,255,255,.6)" : "#080b14";
  const visCols = Array.isArray(sv?.spec) && sv.spec.length >= 3 ? [sv.spec[sv.spec.length - 1], sv.spec[sv.spec.length >> 1], sv.spec[0]]
    : Array.isArray(baseT.vis) && baseT.vis.length >= 3 ? baseT.vis : [fg, accSafe, "#eb4228"];
  const baseOut = { over, light, frame, hi, lo, tb1, tb2, lcd, on, dim, acc, accSafe, sel, cur, fg, fgSub, plate, scrim, plateStroke, dot, grid, trackBg, tubeFill, tubeStroke, hdrBg, ttlSafe, shadow, visCols };
  return typeof singLookApplyToTheme === "function" ? singLookApplyToTheme(baseOut, over) : baseOut;
}
function singDrawSegmentedBar(g, x, y, w, h, pct, dpr, th, fillCol){
  const p = Math.max(0, Math.min(1, Number.isFinite(pct) ? pct : 0));
  const hud = th?.look?.hud || "arcade";
  const smooth = th?.over && (hud === "glass" || hud === "broadcast" || hud === "minimal");
  g.save();
  if(smooth){
    const r = Math.min(h / 2, 999);
    g.beginPath();
    if(g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h);
    g.fillStyle = "rgba(8,12,24,.62)";
    g.fill();
    g.strokeStyle = th.plateStroke || "rgba(255,255,255,.16)";
    g.lineWidth = Math.max(1, dpr);
    g.stroke();
    const fw = Math.max(p > 0.01 ? h : 0, w * p);
    if(fw > 0){
      const gr = g.createLinearGradient(x, y, x + w, y);
      gr.addColorStop(0, th.ribbon || fillCol || th.fg);
      gr.addColorStop(1, fillCol || th.accSafe || th.fg);
      g.beginPath();
      if(g.roundRect) g.roundRect(x, y, Math.min(w, fw), h, r); else g.rect(x, y, Math.min(w, fw), h);
      g.fillStyle = gr;
      g.fill();
    }
    g.restore();
    return;
  }
  const segs = Math.max(8, Math.min(22, Math.floor(w / Math.max(5*dpr, 6*dpr))));
  const gap = Math.max(1.2*dpr, Math.min(2.2*dpr, w * 0.014));
  const bw = Math.max(1*dpr, (w - 4*dpr - gap*(segs - 1))/segs), bh = Math.max(2*dpr, h - 4*dpr);
  const lit = Math.round(p * segs);
  g.fillStyle = th.trackBg;
  g.fillRect(x, y, w, h);
  g.strokeStyle = hud === "terminal" ? (th.plateStroke || th.accSafe) : th.lo; g.lineWidth = Math.max(1, dpr); g.strokeRect(x, y, w, h);
  for(let i = 0; i < segs; i++){
    const sx = x + 2*dpr + i*(bw + gap), active = i < lit;
    g.fillStyle = active ? (fillCol || (i >= segs - 2 ? th.visCols[2] : i >= Math.floor(segs*0.6) ? th.visCols[1] : th.visCols[0])) : singRgba(th.fg, 0.14, "rgba(255,255,255,.12)");
    g.fillRect(sx, y + 2*dpr, bw, bh);
  }
  g.restore();
}
function drawComicRank(g, x, y, text, col, B, dpr, fam, th){
  const T0 = th || singTheme(null, sng.stage);
  const look = T0.look || null;
  const hud = (T0.over && look?.hud) ? look.hud : "arcade";
  const px = Math.max(8, Math.round(B * (hud === "arcade" ? 0.68 : 0.72)));
  const fStack = (T0.over && look?.fontStack && hud !== "arcade") ? look.fontStack : (SING_PIXEL_FONT + "," + (fam || "monospace"));
  g.save();
  g.font = "700 " + Math.round(px * dpr) + "px " + fStack;
  const ledR = Math.max(2.6*dpr, px*0.26*dpr), padX = (hud === "glass" || hud === "broadcast" ? 10 : 7)*dpr, gap = ledR*2 + 6*dpr;
  const dispTxt = hud === "terminal" ? "[ " + text + " ]" : text;
  const tw = g.measureText ? g.measureText(dispTxt).width : dispTxt.length * px * dpr * 0.56;
  const pw = Math.round(tw + padX*2 + (hud === "minimal" || hud === "terminal" ? 0 : gap));
  const ph = Math.round(Math.max(18*dpr, B*1.48*dpr));
  if(hud === "minimal"){
    g.fillStyle = col || T0.fg;
    g.textAlign = "left"; g.textBaseline = "middle";
    if(T0.over){ g.lineJoin = "round"; g.lineWidth = 3*dpr; g.strokeStyle = T0.shadow; g.strokeText(dispTxt, x, y + ph/2); }
    g.fillText(dispTxt, x, y + ph/2);
    g.restore();
    return { w:tw, h:ph };
  }
  if(hud === "glass" || hud === "broadcast"){
    const rad = hud === "glass" ? ph / 2 : Math.min(8 * dpr, ph / 2);
    g.beginPath();
    if(g.roundRect) g.roundRect(x, y, pw, ph, rad); else g.rect(x, y, pw, ph);
    g.fillStyle = T0.plate;
    g.fill();
    g.lineWidth = Math.max(1, dpr);
    g.strokeStyle = hud === "broadcast" ? (col || T0.accSafe) : (T0.plateStroke || "rgba(255,255,255,.18)");
    g.stroke();
    if(hud === "broadcast"){
      g.fillStyle = col || T0.accSafe;
      g.fillRect(x, y + 3*dpr, 3*dpr, ph - 6*dpr);
    }
    g.fillStyle = col || T0.accSafe;
    g.beginPath(); g.arc(x + padX + ledR, y + ph/2, ledR, 0, Math.PI*2); g.fill();
    g.fillStyle = T0.fg || "#fff";
    g.textAlign = "left"; g.textBaseline = "middle";
    g.fillText(dispTxt, x + padX + gap, y + ph/2 + 0.5*dpr);
    g.restore();
    return { w:pw, h:ph };
  }
  if(hud === "terminal"){
    g.fillStyle = T0.plate;
    g.fillRect(x, y, pw, ph);
    g.lineWidth = Math.max(1, dpr);
    g.strokeStyle = col || T0.accSafe;
    g.strokeRect(x, y, pw, ph);
    g.fillStyle = col || T0.fg;
    g.textAlign = "left"; g.textBaseline = "middle";
    g.fillText(dispTxt, x + padX, y + ph/2 + 0.5*dpr);
    g.restore();
    return { w:pw, h:ph };
  }
  g.fillStyle = T0.plate;
  g.fillRect(x, y, pw, ph);
  g.lineWidth = Math.max(1, dpr);
  g.strokeStyle = T0.hi;
  g.beginPath(); g.moveTo(x, y + ph); g.lineTo(x, y); g.lineTo(x + pw, y); g.stroke();
  g.strokeStyle = T0.lo;
  g.beginPath(); g.moveTo(x + pw, y); g.lineTo(x + pw, y + ph); g.lineTo(x, y + ph); g.stroke();
  g.fillStyle = col || T0.accSafe;
  g.fillRect(x, y, 2.5*dpr, ph);
  g.beginPath(); g.arc(x + padX + ledR, y + ph/2, ledR, 0, Math.PI*2); g.fill();
  g.fillStyle = col || T0.fg;
  g.textAlign = "left"; g.textBaseline = "middle";
  g.fillText(text, x + padX + gap, y + ph/2 + 0.5*dpr);
  g.restore();
  return { w:pw, h:ph };
}
function singBeatStrip(g, W, H, dpr, beatNum, accent, th){
  const T0 = th || singTheme(null, sng.stage);
  const hud = T0?.look?.hud || "arcade";
  const n = 8, active = Math.floor(beatNum) % n;
  const pw = Math.min(12*dpr, Math.max(6*dpr, W * 0.015)), ph = Math.max(4*dpr, pw * 0.5), gap = pw * 0.45;
  const totalW = n*pw + (n - 1)*gap, x0 = W/2 - totalW/2, y = H - Math.max(12*dpr, H*0.032) - ph/2;
  g.save();
  for(let i = 0; i < n; i++){
    const on = i === active, sx = x0 + i*(pw + gap);
    if(T0.over && (hud === "glass" || hud === "minimal")){
      const r = (on ? 4.2 : 2.6) * dpr;
      g.beginPath();
      g.arc(sx + pw/2, y + ph/2, r, 0, Math.PI*2);
      g.fillStyle = on ? (accent || T0.accSafe) : singRgba(T0.fg, 0.24, "rgba(255,255,255,.22)");
      g.fill();
    }else if(T0.over && hud === "broadcast"){
      const bh = on ? ph * 2.1 : ph * (0.85 + 0.35 * Math.abs(Math.sin(i * 1.1 + beatNum)));
      g.fillStyle = on ? (accent || T0.accSafe) : singRgba(T0.fg, 0.28, "rgba(255,255,255,.22)");
      g.beginPath();
      if(g.roundRect) g.roundRect(sx, y + ph - bh, pw, bh, 2*dpr); else g.rect(sx, y + ph - bh, pw, bh);
      g.fill();
    }else{
      g.fillStyle = on ? (accent || T0.accSafe) : singRgba(T0.fg, 0.22, "rgba(255,255,255,.2)");
      g.fillRect(sx, y, pw, ph);
      g.lineWidth = Math.max(1, dpr);
      g.strokeStyle = on ? (T0.light ? T0.fg : "#fff") : T0.lo;
      g.strokeRect(sx, y, pw, ph);
    }
  }
  g.restore();
}
function singPhraseLyrics(c, L){
  if(!c || !c.hasLyrics || !Array.isArray(c.notes)) return null;
  const ls = singLs(c);
  if(L < 0 || L >= ls.length) return null;
  const a0 = ls[L], a1 = L + 1 < ls.length ? ls[L + 1] : c.notes.length;
  const segs = [];
  for(let i = a0; i < a1; i++){
    const n = c.notes[i];
    if(typeof n.s !== "string") continue;
    const tok = n.s.replace(/~/g, "");
    if(!tok) continue;
    segs.push({ text:tok, t0:n.t, t1:n.t + n.d });
  }
  return segs.length ? { segs, full:segs.map(s => s.text).join("").trim() } : null;
}
function singPaintLyricRail(g, W, dpr, c, L, t, y1, y2, roomW, B, over, font, say, T0){
  if(over && typeof singPaintLyricStyled === "function"){
    return singPaintLyricStyled(g, W, dpr, c, L, t, y1, y2, roomW, B, over, T0);
  }
  const pxCur = over ? B*1.08 : 11;
  const pxNxt = over ? B*0.74 : 9.2;
  const measure = (txt, px, bold) => { font(px, bold); return g.measureText ? g.measureText(txt).width : txt.length*px*dpr*0.56; };
  if(c && c.hasLyrics){
    const cur = singPhraseLyrics(c, L);
    if(cur){
      let px = pxCur; while(px > 8 && measure(cur.full, px, true) > roomW) px--;
      font(px, true);
      const widths = cur.segs.map(s => measure(s.text, px, true));
      const totalW = widths.reduce((a, b) => a + b, 0);
      let cx = W/2 - totalW/2;
      const oldAlign = g.textAlign; g.textAlign = "left";
      for(let i = 0; i < cur.segs.length; i++){
        const seg = cur.segs[i], w = widths[i];
        const active = t >= seg.t0 && t <= seg.t1, past = t > seg.t1;
        const col = active ? T0.fg : past ? T0.accSafe : T0.fgSub;
        say(seg.text, cx, y1, px, col, true, active ? 1 : past ? .96 : .68);
        cx += w;
      }
      g.textAlign = oldAlign || "center";
      const nxt = singPhraseLyrics(c, L + 1);
      if(nxt && nxt.full){
        let pn = pxNxt; while(pn > 7.5 && measure(nxt.full, pn, false) > roomW) pn--;
        say(nxt.full, W/2, y2, pn, T0.fgSub, false, .72);
      }
      return true;
    }
  }
  const hasSync = typeof lyr === "object" && lyr && lyr.synced && typeof lyrFor === "string" && lyrFor === S.track?.uri && Array.isArray(lyr.lines) && lyr.lines.length;
  if(!hasSync) return false;
  const idx = typeof lyrIdx === "number" ? lyrIdx : -1;
  const curTxt = idx >= 0 ? (lyr.lines[idx]?.text || "") : (lyr.lines[0]?.text || "");
  const nxtTxt = idx >= 0 ? (lyr.lines[idx + 1]?.text || "") : (lyr.lines[1]?.text || "");
  if(curTxt){
    let px = pxCur; while(px > 8 && measure(curTxt, px, true) > roomW) px--;
    say(curTxt, W/2, y1, px, idx >= 0 ? T0.fg : T0.accSafe, true, idx >= 0 ? 1 : .86);
  }
  if(nxtTxt){
    let pn = pxNxt; while(pn > 7.5 && measure(nxtTxt, pn, false) > roomW) pn--;
    say(nxtTxt, W/2, y2, pn, T0.fgSub, false, .74);
  }
  return !!(curTxt || nxtTxt);
}
function singPaintFree(g, W, H, dpr, now, B, fg, rr, font, say, th){
  const T0 = th || singTheme(null, !!sng.stage);
  const over = T0.over || sng.stage;
  const purist = singStyle() === "purist", compactBand = !!(over && sng.band);
  const pad = compactBand && !purist && W >= 640*dpr ? Math.max(58*dpr, W*0.055) : Math.max(8*dpr, W*0.03);
  const barTop = sng.stage ? Math.min(compactBand ? H*0.32 : H*0.28, singStageTopClearance(dpr, compactBand)) : 6*dpr;
  const hudB = compactBand ? Math.min(B, 14) : over ? Math.min(B, Math.max(12, W/dpr*0.048)) : 10;
  const hudH = Math.max(20*dpr, hudB*1.5*dpr);
  const lyrY1 = barTop + hudH + (compactBand ? 6*dpr : over ? B*0.95*dpr : 11*dpr);
  const lyrY2 = lyrY1 + (compactBand ? 14*dpr : over ? B*0.98*dpr : 12*dpr);
  const top = Math.max(lyrY2 + (compactBand ? 18*dpr : over ? B*0.85*dpr : 10*dpr), H*(compactBand ? 0.36 : over ? 0.38 : 0.42));
  const bot = H*(over ? 0.84 : 0.90), LH = Math.max(24*dpr, bot - top), XW = Math.max(40*dpr, W - 2*pad);
  const vibe = Number.isFinite(sng.freeVibe) ? sng.freeVibe : 22;
  const tSec = now/1000, tWin = 6.0, x = ts => pad + (ts - (tSec - tWin))/tWin*XW;
  /* Compute dynamic vertical pitch range around sung notes (C3-C5 default) */
  let lo = 48, hi = 72;
  const activeSlots = singActiveSlots();
  let sumM = 0, cntM = 0;
  for(const sl of activeSlots) for(const p of SING_PLAYERS[sl].trace) if(p.m != null && p.t >= tSec - tWin){ sumM += p.m; cntM++; }
  if(cntM){ const avg = sumM/cntM; lo = Math.min(lo, Math.floor(avg - 10)); hi = Math.max(hi, Math.ceil(avg + 10)); }
  const rng = Math.max(14, hi - lo + 2), y = m => bot - (m - lo)/rng*LH;
  const laneStyle = T0.look?.lane || "glass";
  const laneRad = (T0.look?.radius ?? 14) * dpr;
  const bpmNow0 = typeof lockedBpm === "number" && lockedBpm ? lockedBpm : 112;
  const beatN0 = tSec * bpmNow0 / 60;
  /* Stage Backdrop FX behind lanes (honors calm & purist) */
  if(over && !purist && typeof singPaintBackdrop === "function"){
    singPaintBackdrop(g, W, H, dpr, now, beatN0, T0, !!calm, compactBand);
  }
  /* DayAmp LCD dot-matrix background in window, or styled lane over stage */
  if(!over){
    g.fillStyle = T0.dot;
    const step = Math.max(4*dpr, 5*dpr);
    for(let gx0 = pad; gx0 < W - pad; gx0 += step) for(let gy0 = barTop; gy0 < bot; gy0 += step) g.fillRect(gx0, gy0, dpr, dpr);
  }else{
    const sy0 = top - 16*dpr, sy1 = bot + 16*dpr, sg = g.createLinearGradient(0, sy0, 0, sy1);
    sg.addColorStop(0, "rgba(0,0,0,0)"); sg.addColorStop(.14, T0.scrim);
    sg.addColorStop(.86, T0.scrim); sg.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = sg; g.fillRect(0, sy0, W, sy1 - sy0);
    if(!purist && laneStyle !== "wave"){
      rr(pad - 6*dpr, top - 6*dpr, XW + 12*dpr, LH + 12*dpr, laneRad);
      g.fillStyle = T0.laneBg || "rgba(10,14,26,.42)"; g.fill();
      if(laneStyle === "cel"){
        g.lineWidth = 2.6*dpr; g.strokeStyle = "#080a08"; g.stroke();
        rr(pad - 3*dpr, top - 3*dpr, XW + 6*dpr, LH + 6*dpr, Math.max(0, laneRad - 2*dpr));
        g.lineWidth = 1.6*dpr; g.strokeStyle = T0.accSafe; g.stroke();
      }else if(laneStyle === "neon"){
        g.save();
        if(!calm){ g.shadowColor = T0.accSafe; g.shadowBlur = 14*dpr; }
        g.lineWidth = 1.8*dpr; g.strokeStyle = singRgba(T0.accSafe, 0.65); g.stroke();
        g.restore();
      }else{
        g.lineWidth = 1.3*dpr; g.strokeStyle = T0.plateStroke || singRgba(T0.accSafe, 0.35); g.stroke();
      }
    }
  }
  /* Flowing horizontal pitch guide lines */
  g.strokeStyle = laneStyle === "wave" ? singRgba(T0.accSafe, 0.14) : T0.grid; g.lineWidth = dpr;
  if(laneStyle === "wave"){
    const midY = (top + bot) / 2;
    g.beginPath(); g.moveTo(pad, midY); g.lineTo(pad + XW, midY); g.stroke();
  }else{
    for(let m = Math.ceil(lo/4)*4; m <= hi; m += 4){ g.beginPath(); g.moveTo(pad, y(m)); g.lineTo(pad + XW, y(m)); g.stroke(); }
  }
  /* Synced LRCLIB karaoke wipe lyrics OR styled Free Mic banner cleanly below top HUD */
  const paintedSync = over && typeof singPaintLyricStyled === "function" && singPaintLyricStyled(g, W, dpr, null, 0, tSec, lyrY1, lyrY2, XW*.92, B, over, T0);
  if(!paintedSync){
    const hasSync = typeof lyr === "object" && lyr && lyr.synced && typeof lyrFor === "string" && lyrFor === S.track?.uri && Array.isArray(lyr.lines) && lyr.lines.length;
    const lIdx = typeof lyrIdx === "number" ? lyrIdx : -1;
    const trTitle = S.track ? (S.track.artists ? S.track.name + " - " + S.track.artists : S.track.name) : "";
    const mainLine = hasSync ? (lIdx >= 0 ? (lyr.lines[lIdx]?.text || "♪") : (trTitle || "♪ Intro ♪")) : trTitle || "JUST SING-ALONG · FREE MIC";
    const nextLine = hasSync ? (lIdx >= 0 ? (lyr.lines[lIdx + 1]?.text || "") : (lyr.lines[0]?.text || "")) : (!sng.on && !micLive() ? "Tap MIC to see your voice ribbon" : "No wrong notes - build Good Vibes");
    const mWidth = (s, px) => { font(px, true); return g.measureText ? g.measureText(s).width : s.length*px*dpr*0.56; };
    g.textAlign = "center";
    let pxL = compactBand ? B*0.92 : over ? B*1.16 : 11.5; while(pxL > 8.5 && mWidth(mainLine, pxL) > XW*.94) pxL--;
    if(over && typeof singPaintWipeText === "function"){
      const fs = T0.look?.fontStack || o_fam_cache;
      const lm = T0.look?.lyrics || "sweep";
      singPaintWipeText(g, mainLine, W/2, lyrY1, pxL, dpr, fs, true, "center", T0.fgSub, T0.fg, T0.accSafe, 1, lm, over, T0.shadow);
      let pxN = compactBand ? B*0.64 : over ? B*0.74 : 9.5; while(pxN > 8 && mWidth(nextLine, pxN) > XW*.94) pxN--;
      if(nextLine) singPaintWipeText(g, nextLine, W/2, lyrY2, pxN, dpr, fs, false, "center", T0.fgSub, T0.accSafe, T0.accSafe, 1, "plain", over, T0.shadow);
    }else{
      say(mainLine, W/2, lyrY1, pxL, T0.fg, true);
      let pxN = compactBand ? B*0.66 : over ? B*0.78 : 9.5; while(pxN > 8 && mWidth(nextLine, pxN) > XW*.94) pxN--;
      if(nextLine) say(nextLine, W/2, lyrY2, pxN, T0.accSafe, true, .92);
    }
  }
  /* Multi-singer flowing Bezier pitch ribbons (P1-P4) */
  for(const sl of activeSlots){
    const P = SING_PLAYERS[sl], pal = SING_PALETTES[sl] || SING_PALETTES[1];
    const ribCol = sl === 1 ? (T0.ribbon || T0.fg) : pal[0];
    const pts = P.trace.filter(p => p.m != null && p.t >= tSec - tWin);
    if(pts.length >= 2){
      const drawCurve = () => {
        g.beginPath(); let started = false;
        for(let i = 0; i < pts.length; i++){
          const p = pts[i], prev = pts[i - 1];
          if(!started || (prev && p.t - prev.t > .2)){ g.moveTo(x(p.t), y(p.m)); started = true; }
          else { const mx = (x(prev.t) + x(p.t))/2, my = (y(prev.m) + y(p.m))/2; g.quadraticCurveTo(x(prev.t), y(prev.m), mx, my); }
        }
        const lastP = pts[pts.length - 1]; if(started) g.lineTo(x(lastP.t), y(lastP.m));
      };
      g.lineCap = "round"; g.lineJoin = "round";
      if(over && (laneStyle === "wave" || laneStyle === "neon") && !calm){
        g.save(); drawCurve(); g.lineWidth = 11*dpr; g.strokeStyle = singRgba(ribCol, 0.22); g.stroke(); g.restore();
      }
      drawCurve(); g.lineWidth = (over ? (laneStyle === "cel" ? 9 : 7.5) : 4.5)*dpr; g.strokeStyle = T0.shadow; g.stroke();
      drawCurve(); g.lineWidth = (over ? (laneStyle === "wave" ? 5.2 : 4.2) : 2.4)*dpr; g.strokeStyle = ribCol; g.stroke();
    }
    const last = P.trace[P.trace.length - 1];
    if(last && last.m != null && tSec - last.t < .4){
      const ox = x(last.t), oy = y(last.m), rr0 = (over ? 8.5 : 5)*dpr;
      g.beginPath(); g.arc(ox, oy, rr0, 0, Math.PI*2); g.fillStyle = sl === 1 ? T0.accSafe : pal[1]; g.fill();
      g.lineWidth = 2*dpr; g.strokeStyle = T0.shadow; g.stroke();
    }
  }
  /* Top-left DayAmp beveled status plaque + Top-right LCD note / Band HUD + segmented Vibe meter */
  const mood = vibe >= 80 ? "cool" : "good";
  const badgeTxt = compactBand && typeof dayBandSummary === "function" ? "DAYBAND " + dayBandSummary().bandPoints.toLocaleString()
    : vibe >= 92 ? "PURE MAGIC" : vibe >= 70 ? "FEELIN IT" : vibe >= 45 ? "GROOVIN" : "WARMIN UP";
  const badgeCol = vibe >= 92 ? T0.visCols[2] : vibe >= 70 ? T0.accSafe : T0.fg;
  drawComicRank(g, pad, barTop, badgeTxt, badgeCol, hudB, dpr, o_fam_cache, T0);
  const gw = Math.min(over ? 200*dpr : 108*dpr, W*0.34), gx = W - pad - gw;
  const gh = Math.max(8*dpr, Math.min(13*dpr, hudB*0.72*dpr)), gy = barTop + (sng.freeNote ? Math.max(12*dpr, hudB*0.85*dpr) : 2*dpr);
  if(sng.freeNote){
    g.save();
    g.font = "bold " + Math.round((over ? hudB*1.05 : 11)*dpr) + "px " + SING_LCD_FONT;
    g.textAlign = "right"; g.textBaseline = "top";
    if(over){ g.lineJoin = "round"; g.lineWidth = 3*dpr; g.strokeStyle = T0.shadow; g.strokeText("NOTE " + sng.freeNote, W - pad, barTop); }
    g.fillStyle = T0.fg; g.fillText("NOTE " + sng.freeNote, W - pad, barTop);
    g.restore();
  }
  singDrawSegmentedBar(g, gx, gy, gw, gh, vibe/100, dpr, T0, badgeCol);
  /* Free-Style milestone / vote winner callout toast inside upper lane */
  const co = sng.freeCallout;
  if(co && now - co.born < 2400){
    const age = (now - co.born)/2400, al = age < .72 ? 1 : (1 - age)/.28, cPx = over ? hudB*0.95 : 10;
    g.save(); g.globalAlpha = al; g.textAlign = "center";
    say(co.text, W/2, top + Math.max(14*dpr, cPx*dpr), cPx, co.col || T0.accSafe, true, al);
    g.restore();
  }
  /* Floating Crowd Hype & Stage Performers (hidden in Purist mode or compact DayBand strip < 250px) */
  if(!purist){
    if(typeof singPaintHypeFx === "function") singPaintHypeFx(g, W, H, dpr, now, B, say, T0);
    if((sng.stage || W > 420*dpr) && (!compactBand || H >= 250*dpr)){
      const bpmNow = typeof lockedBpm === "number" && lockedBpm ? lockedBpm : 112;
      const beatN = tSec*bpmNow/60;
      if(typeof singDrawPerformers === "function") singDrawPerformers(g, W, H, dpr, now, beatN, mood, T0, pad);
      singBeatStrip(g, W, H, dpr, beatN, badgeCol, T0);
    }
  }
  /* Confetti (disabled in Purist mode) */
  const G = sng.game ||= singGameNew();
  G.confetti = G.confetti.filter(p => now - p.born < 950);
  if(!purist){
    for(const p of G.confetti){ const age = (now - p.born)/950, px = (p.x + p.vx*age)*W, py = (p.y + p.vy*age + .35*age*age)*H; g.globalAlpha = 1 - age; g.fillStyle = p.col; g.fillRect(px, py, p.sz*dpr, p.sz*dpr); }
  }
  g.globalAlpha = 1;
}
let o_fam_cache = "";
function singPaint(g, W, H, dpr, t, o){
  const c = sng.chart, over = !!(o.over || sng.stage), T0 = o.th || singTheme(null, over), fg = o.fg || T0.fg;
  const now = performance.now(), G = sng.game ||= singGameNew(), tol = singTol(sng.diff), cfg = singDiffCfg(sng.diff);
  const purist = singStyle() === "purist", stageMode = !purist, compactBand = !!(over && sng.band);
  const activeFam = (over && T0.look?.fontStack) ? T0.look.fontStack : o.fam;
  o_fam_cache = activeFam;
  const B = compactBand ? Math.max(11, Math.min(20, H/dpr*.08)) : over ? Math.max(13, Math.min(30, H/dpr*.068)) : 11;
  const hudB = compactBand ? Math.min(B, 14) : over ? Math.min(B, Math.max(12, W/dpr*0.048)) : 10.5;
  const font = (px, b) => { g.font = (b ? "700 " : "") + Math.round(px*dpr) + "px " + activeFam; };
  const say = (s, x, y, px, col, b, al) => { font(px, b); g.globalAlpha = al ?? 1; if(over){ g.lineJoin = "round"; g.lineWidth = 3.8*dpr; g.strokeStyle = T0.shadow; g.strokeText(s, x, y); } g.fillStyle = col; g.fillText(s, x, y); g.globalAlpha = 1; };
  const sayLcd = (s, x, y, px, col, al) => {
    const hud = T0.look?.hud || "arcade";
    const useModern = over && (hud === "glass" || hud === "broadcast" || hud === "minimal");
    g.font = "700 " + Math.round((useModern ? px * 0.86 : px)*dpr) + "px " + (useModern ? activeFam : SING_LCD_FONT);
    g.globalAlpha = al ?? 1;
    if(over){ g.lineJoin = "round"; g.lineWidth = 3.4*dpr; g.strokeStyle = T0.shadow; g.strokeText(s, x, y); }
    g.fillStyle = col; g.fillText(s, x, y); g.globalAlpha = 1;
  };
  const fit = (s, x, y, px, room, col, al) => { let p = px; font(p); while(p > 9 && g.measureText && g.measureText(s).width > room) font(--p); say(s, x, y, p, col, false, al); };
  const rr = (x, y, w, h, r) => { g.beginPath(); if(r > 0 && g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); };
  g.textAlign = "center"; g.textBaseline = "middle";
  if(sng.free) return singPaintFree(g, W, H, dpr, now, B, fg, rr, font, say, T0);
  if(!S.track && !sng.demo){
    if(!over){ g.fillStyle = T0.dot; const step = 5*dpr; for(let gx = 8*dpr; gx < W - 8*dpr; gx += step) for(let gy = 8*dpr; gy < H - 8*dpr; gy += step) g.fillRect(gx, gy, dpr, dpr); }
    fit("Ready to sing! Press FULL, FREE, or Demo Jam", W/2, H*.28, 12.5, W - 16*dpr, T0.fg);
    fit("Just Sing-Along works over ANY song with zero chart!", W/2, H*.28 + 18*dpr, 10.5, W - 16*dpr, T0.accSafe, .92);
    fit("Connect up to 4 phones via Sing menu + vote who sang best!", W/2, H*.28 + 34*dpr, 10, W - 16*dpr, T0.fgSub, .85);
    return;
  }
  if(!c){ const tr = S.track, y0 = H*.26, room = W - 16*dpr;
    if(!over){ g.fillStyle = T0.dot; const step = 5*dpr; for(let gx = 8*dpr; gx < W - 8*dpr; gx += step) for(let gy = 8*dpr; gy < H - 8*dpr; gy += step) g.fillRect(gx, gy, dpr, dpr); }
    fit("No UltraStar chart - try Just Sing-Along (FREE)!", W/2, y0, 12, room, T0.fg);
    const how = tr.local ? ["Press FREE to sing along with zero chart,", "or load an UltraStar .txt / launch Demo Jam!"] : ["Press FREE for feelgood synced karaoke,", "or load a .txt chart / launch Demo Jam!"];
    how.forEach((s, i) => fit(s, W/2, y0 + (17 + i*13)*dpr, 10.5, room, T0.accSafe, .92));
    fit("Only timing and pitch are kept. Lyrics in .txt files stay private.", W/2, y0 + 47*dpr, 9.5, room, T0.fgSub, .75); return; }
  if(singCardOn(t)) return singCard(g, W, H, dpr, c, sng.result, over, say, B, fg, rr, font, T0, sayLcd);
  const ends = singLineEnds(c), ls = singLs(c), L = singLineOf(c, t), a0 = ls[L], a1 = L + 1 < ls.length ? ls[L + 1] : c.notes.length;
  const ts = c.notes[a0].t, ta = ts - .6, tb = ends[L] + .4, pad = compactBand && stageMode && W >= 640*dpr ? Math.max(58*dpr, W*0.055) : over ? Math.max(12*dpr, W*.03) : 10*dpr, XW = Math.max(40*dpr, W - 2*pad), x = tt => pad + (tt - ta)/(tb - ta)*XW;
  const stageOff = sng.stage ? Math.min(compactBand ? H*0.32 : H*0.28, singStageTopClearance(dpr, compactBand)) : 0;
  const hasSyncLrc = typeof lyr === "object" && lyr && lyr.synced && typeof lyrFor === "string" && lyrFor === S.track?.uri && Array.isArray(lyr.lines) && lyr.lines.length;
  const hasAnyLyr = !!(c.hasLyrics || hasSyncLrc);
  const hudBottom = stageOff + (compactBand ? 24*dpr : over ? (stageMode ? hudB*2.7*dpr + 26*dpr : 34*dpr) : 26*dpr);
  const lyrY1 = hudBottom + (compactBand ? 4*dpr : 10*dpr);
  const lyrY2 = lyrY1 + (compactBand ? 13*dpr : over ? B*1.16*dpr : 12*dpr);
  const topMin = hasAnyLyr ? (lyrY2 + (compactBand ? 10*dpr : over ? B*0.95*dpr : 9*dpr)) : (hudBottom + (compactBand ? 8*dpr : 14*dpr));
  const top = Math.max(topMin, H*(compactBand ? .34 : over ? .38 : .32)), bot = H*(compactBand ? .85 : over ? .84 : .90), LH = Math.max(24*dpr, bot - top);
  let lo = Infinity, hi = -Infinity; for(let i = a0; i < a1; i++){ const n = c.notes[i]; if(n.k === "f") continue; lo = Math.min(lo, n.m); hi = Math.max(hi, n.m); } if(lo > hi){ lo = 57; hi = 69; }
  const mid = (lo + hi)/2, rng = Math.max(10, hi - lo + 4), y = m => bot - (m - (mid - rng/2))/rng*LH, nh = Math.max(4*dpr, Math.min(LH/rng*.9, (compactBand ? 14 : over ? 22 : 12)*dpr));
  const laneStyle = purist ? "staff" : (T0.look?.lane || "glass");
  const laneRad = (T0.look?.radius ?? 14) * dpr;
  if(over && stageMode && typeof singPaintBackdrop === "function"){
    singPaintBackdrop(g, W, H, dpr, now, Math.max(0, t)*(c.bpm || 112)/60, T0, !!calm, compactBand);
  }
  if(over){
    if(stageMode){
      const sy0 = top - nh*1.4, sy1 = bot + nh*1.4, sg = g.createLinearGradient(0, sy0, 0, sy1);
      sg.addColorStop(0, "rgba(0,0,0,0)"); sg.addColorStop(.14, T0.scrim);
      sg.addColorStop(.86, T0.scrim); sg.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = sg; g.fillRect(0, sy0, W, sy1 - sy0);
      const beatPulse = calm ? 0.35 : .4 + .45*Math.max(0, Math.cos((Math.max(0, t)*(c.bpm || 112)/60)*Math.PI*2));
      if(laneStyle !== "wave"){
        rr(pad - 6*dpr, top - nh*0.95, XW + 12*dpr, LH + nh*1.9, laneRad);
        g.fillStyle = T0.laneBg || "rgba(10,14,26,.36)"; g.fill();
        if(laneStyle === "cel"){
          g.lineWidth = 2.6*dpr; g.strokeStyle = "#080a08"; g.stroke();
          rr(pad - 3*dpr, top - nh*0.95 + 3*dpr, XW + 6*dpr, LH + nh*1.9 - 6*dpr, Math.max(0, laneRad - 2*dpr));
          g.lineWidth = 1.6*dpr; g.strokeStyle = G.driveOn ? T0.fg : T0.accSafe; g.stroke();
        }else if(laneStyle === "neon"){
          g.save();
          if(!calm){ g.shadowColor = G.driveOn ? T0.fg : T0.accSafe; g.shadowBlur = 14*dpr; }
          g.lineWidth = (G.driveOn ? 2.4 : 1.7)*dpr;
          g.strokeStyle = singRgba(G.driveOn ? T0.fg : T0.accSafe, 0.45 + beatPulse*0.3); g.stroke();
          g.restore();
        }else{
          g.lineWidth = (G.driveOn ? 2.2 : 1.3)*dpr;
          g.strokeStyle = singRgba(G.driveOn ? T0.fg : T0.accSafe, 0.25 + beatPulse*0.25); g.stroke();
        }
      }
      g.strokeStyle = laneStyle === "wave" ? singRgba(T0.accSafe, 0.14) : T0.grid; g.lineWidth = dpr;
      const guideN = laneStyle === "staff" ? 5 : laneStyle === "wave" ? 1 : 3;
      for(let k = (laneStyle === "staff" ? 0 : 1); k < (laneStyle === "staff" ? 5 : guideN + 1); k++){
        const ly = laneStyle === "wave" ? (top + bot)/2 : top + LH*k/4;
        g.beginPath(); g.moveTo(pad, ly); g.lineTo(pad + XW, ly); g.stroke();
      }
    }else{
      const b0 = top - nh*1.5, b1 = Math.min(H, bot + nh*1.2), gr = g.createLinearGradient(0, 0, 0, H), f = v => Math.max(0, Math.min(1, v/H));
      gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(f(b0 - H*.12), "rgba(0,0,0,0)"); gr.addColorStop(f(b0), T0.scrim); gr.addColorStop(f(b1 - H*.02), T0.scrim); gr.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
      /* Purist UltraStar: classic 5-line musical pitch staff */
      g.strokeStyle = T0.grid; g.lineWidth = Math.max(1, dpr);
      for(let k = 0; k < 5; k++){ const ly = top + LH*k/4; g.beginPath(); g.moveTo(pad, ly); g.lineTo(pad + XW, ly); g.stroke(); }
    }
  }else{
    g.fillStyle = T0.dot;
    const step = 5*dpr;
    for(let gx = pad; gx < W - pad; gx += step) for(let gy = top; gy < bot; gy += step) g.fillRect(gx, gy, dpr, dpr);
    if(purist){
      g.strokeStyle = T0.grid; g.lineWidth = dpr;
      for(let k = 0; k < 5; k++){ const ly = top + LH*k/4; g.beginPath(); g.moveTo(pad, ly); g.lineTo(pad + XW, ly); g.stroke(); }
    }
  }
  /* Encore Drive glowing aurora stage backdrop behind the active lanes (Stage Default only) */
  if(stageMode && G.driveOn && !calm){
    const pulse = .16 + .08*Math.sin(now*.008), au = g.createLinearGradient(0, top, W, bot);
    au.addColorStop(0, singRgba(T0.fg, pulse)); au.addColorStop(.5, singRgba(T0.accSafe, pulse)); au.addColorStop(1, singRgba(T0.visCols[2], pulse));
    g.fillStyle = au; g.fillRect(pad - 4*dpr, top - 6*dpr, XW + 8*dpr, LH + 12*dpr);
  }
  const boostNow = stageMode && singBoostPhrase(c, L);
  const activeSlots = singActiveSlots(), owner = singPhraseOwner(sng.mode, L, activeSlots.length);
  const drop = sng.lost ? "The mic dropped. Reconnecting…" : sng.room && sng.room.re ? "Phone mic: reconnecting…" : "";
  const hint = drop ? drop : sng.demo && SING_DEMOS[sng.demo.idx]?.cues[L] ? SING_DEMOS[sng.demo.idx].cues[L] : over ? (sng.bleed ? "The mic hears the music: headphones help" : !sng.on && !micLive() && singIsPlaying() ? "Mic off: tap MIC above to sing along" : "") : !sng.on && micLive() ? "Phone mics active: P1-P4" : !sng.on && !sng.frames.length && !sng.demo ? "Press MIC to sing along" : sng.bleed ? "Headphones help avoid bleed" : sng.cal ? "Listening to room noise..." : "";
  const intro = t < c.notes[0].t - 3;
  /* Progressive syllable / synced lyric rail (runs locally; syllables never uploaded) */
  singPaintLyricRail(g, W, dpr, c, L, t, lyrY1, lyrY2, XW*.92, B, over, font, say, T0);
  if(L + 1 < ls.length && !hint && !intro && !compactBand){ const b0 = ls[L + 1], b1 = L + 2 < ls.length ? ls[L + 2] : c.notes.length, ps = c.notes[b0].t, pd = Math.max(.5, ends[L + 1] - ps), pt = stageOff + 6*dpr, ph = Math.min(26*dpr, H*.075);
    let plo = Infinity, phi = -Infinity; for(let i = b0; i < b1; i++){ const n = c.notes[i]; if(n.k !== "f"){ plo = Math.min(plo, n.m); phi = Math.max(phi, n.m); } } const prng = Math.max(8, phi - plo + 2);
    g.globalAlpha = over ? .62 : .34; g.fillStyle = T0.fg; if(over){ g.strokeStyle = T0.shadow; g.lineWidth = 1.4*dpr; } for(let i = b0; i < b1; i++){ const n = c.notes[i]; if(n.k === "f") continue; const px = pad + XW*.32 + (n.t - ps)/pd*XW*.36, pw = Math.max(2*dpr, n.d/pd*XW*.36 - dpr), py = pt + ph - (n.m - plo + 1)/prng*ph;
      rr(px, py, pw, Math.max(2*dpr, ph/prng*.8), stageMode ? dpr : 0); if(over) g.stroke(); g.fill(); } g.globalAlpha = 1; }
  /* Stage spline guides connecting sequential notes when DayAmp Stage Default is active */
  if(stageMode){
    const seq = []; for(let i = a0; i < a1; i++) if(c.notes[i].k !== "f") seq.push(c.notes[i]);
    if(seq.length >= 2){
      g.save(); g.lineCap = "round"; g.lineJoin = "round";
      g.beginPath();
      for(let i = 0; i < seq.length - 1; i++){
        const a = seq[i], b = seq[i + 1], x1 = x(a.t + a.d), y1 = y(a.m), x2 = x(b.t), y2 = y(b.m);
        if(x2 - x1 > -4 && x2 - x1 < XW*.4){ g.moveTo(x1, y1); g.bezierCurveTo((x1 + x2)/2, y1, (x1 + x2)/2, y2, x2, y2); }
      }
      g.lineWidth = (over ? 6 : 3.2)*dpr; g.strokeStyle = T0.shadow; g.stroke();
      g.lineWidth = (over ? 3 : 1.6)*dpr; g.strokeStyle = boostNow ? singRgba(T0.accSafe, 0.85) : singRgba(T0.fg, 0.55); g.stroke();
      g.restore();
    }
  }
  /* Note tubes for the current phrase (styled per active Karaoke Lane slot) */
  const F = sng.frames;
  for(let i = a0; i < a1; i++){ const n = c.notes[i], x0 = x(n.t), w = Math.max(2*dpr, n.d/(tb - ta)*XW - dpr);
    if(n.k === "f"){ g.globalAlpha = .3; g.fillStyle = fg; g.fillRect(x0, y(mid) - dpr, w, 2*dpr); g.globalAlpha = 1; continue; }
    const yy = y(n.m) - nh/2, gold = n.k === "g" || n.k === "R" || boostNow, rap = n.k === "r" || n.k === "R";
    const rad = (!stageMode || laneStyle === "pixel" || laneStyle === "staff") ? 0 : laneStyle === "cel" ? Math.min(nh*0.35, 5*dpr) : Math.min(nh/2, 10*dpr);
    if(stageMode && (over || boostNow)){
      rr(x0, yy, w, nh, rad); g.lineWidth = (laneStyle === "cel" ? 6.2 : boostNow ? 5.6 : 4.6)*dpr; g.strokeStyle = laneStyle === "cel" ? "#050705" : boostNow ? singRgba(T0.accSafe, 0.45) : T0.shadow; g.stroke();
      if((gold || laneStyle === "neon") && !calm){ rr(x0 - 1*dpr, yy - 1*dpr, w + 2*dpr, nh + 2*dpr, rad); g.lineWidth = 3*dpr; g.strokeStyle = singRgba(gold ? (T0.gold || T0.accSafe) : T0.accSafe, 0.36); g.stroke(); }
    }
    rr(x0, yy, w, nh, rad); g.fillStyle = laneStyle === "neon" ? "rgba(6,10,24,.64)" : laneStyle === "cel" ? "rgba(28,32,24,.82)" : T0.tubeFill; g.fill();
    g.save(); g.clip();
    if(stageMode && nh >= 5*dpr && (laneStyle === "glass" || laneStyle === "pixel")){ g.fillStyle = laneStyle === "pixel" ? "rgba(255,255,255,.28)" : "rgba(255,255,255,.20)"; g.fillRect(x0, yy, w, Math.max(1*dpr, nh*(laneStyle === "pixel" ? .22 : .3))); }
    g.fillStyle = gold ? (T0.gold || T0.accSafe) : (T0.ribbon || T0.visCols[1]);
    for(let j = singLB(F, n.t); j < F.length && F[j].t < n.t + n.d; j++){ const f = F[j]; if(f.hz > 0 && (rap || Math.abs(singFold(hzMidi(f.hz), n.m) - n.m) <= tol)){ const fx = x(f.t), f2 = F[j + 1] && F[j + 1].t - f.t < .06 ? F[j + 1].t : f.t + .025; g.fillRect(fx, yy, Math.max(0, x(Math.min(n.t + n.d, f2, t)) - fx + .5), nh); } }
    g.restore(); rr(x0, yy, w, nh, rad); g.lineWidth = Math.max(1, dpr*(laneStyle === "cel" ? 2.2 : laneStyle === "neon" ? 2.0 : gold ? (over ? 2.2 : 1.5) : 1.1)); g.strokeStyle = (stageMode && G.driveOn) ? T0.fg : gold ? (T0.gold || T0.accSafe) : laneStyle === "neon" ? T0.accSafe : T0.tubeStroke; g.globalAlpha = gold || over ? 1 : .82;
    if(rap) g.setLineDash([3*dpr, 2*dpr]); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; }
  /* Playhead + pulsing target ring on active note (Stage Default only) */
  if(t >= ta && t <= tb){
    const pw = (over ? 2 : 1)*dpr;
    if(over){ g.fillStyle = "rgba(0,0,0,.55)"; g.fillRect(x(t) - pw/2 - dpr, top - 4*dpr, pw + 2*dpr, LH + 6*dpr); }
    g.globalAlpha = over ? .95 : .65; g.fillStyle = (stageMode && G.driveOn) ? T0.fg : T0.accSafe; g.fillRect(x(t) - pw/2, top - 4*dpr, pw, LH + 6*dpr); g.globalAlpha = 1;
    const nt = stageMode ? singNoteAt(c, t) : null;
    if(nt){
      const tx = x(t), ty = y(nt.m), pr = (6 + 2.5*Math.sin(now*.016))*dpr;
      g.save(); g.beginPath(); g.arc(tx, ty, pr, 0, Math.PI*2);
      g.lineWidth = 3*dpr; g.strokeStyle = T0.shadow; g.stroke();
      g.lineWidth = 1.8*dpr; g.strokeStyle = G.driveOn ? T0.fg : T0.accSafe; g.stroke();
      g.restore();
    }
  }
  /* Multi-player pitch ribbons & arrows/orbs (P1..P4) */
  g.save(); g.beginPath(); g.rect(0, top - nh, W, LH + 2*nh); g.clip();
  const line = (P, cols) => { let q = null; const seg = [], lw = (over ? 4.5 : 2)*dpr; g.lineCap = "round"; g.lineJoin = "round";
    for(const p of P.trace){ if(p.t < ts - .05 || p.t > t + .02){ q = null; continue; } if(p.m == null){ q = null; continue; }
      if(q && p.t - q.t <= .13) seg.push([x(q.t), y(q.m), x(p.t), y(p.m), p.off == null ? cols[3] : p.off <= tol ? cols[0] : p.off <= tol*2 ? cols[1] : cols[2]]);
      q = p; }
    g.lineWidth = lw + (over ? 4.5 : 2)*dpr; g.strokeStyle = T0.shadow; g.beginPath(); for(const s of seg){ g.moveTo(s[0], s[1]); g.lineTo(s[2], s[3]); } g.stroke();
    g.lineWidth = lw; for(const s of seg){ g.strokeStyle = s[4]; g.beginPath(); g.moveTo(s[0], s[1]); g.lineTo(s[2], s[3]); g.stroke(); } };
  const view = singView(), arrow = (P, cols) => { const p = P.trace[P.trace.length - 1]; if(!p || p.m == null || t - p.t > .15 || t < ta || t > tb) return;
      const ax = x(t), ay = y(p.m), fillCol = p.off == null ? cols[3] : p.off <= tol ? cols[0] : p.off <= tol*2 ? cols[1] : cols[2];
      if(stageMode){ const rad = Math.max(6*dpr, nh*.52); g.beginPath(); g.arc(ax, ay, rad, 0, Math.PI*2); g.lineWidth = 3*dpr; g.strokeStyle = T0.shadow; g.stroke(); g.fillStyle = fillCol; g.fill(); }
      else { const s = Math.max(6*dpr, nh*.75); g.beginPath(); g.moveTo(ax + s*.35, ay); g.lineTo(ax - s, ay - s*.6); g.lineTo(ax - s, ay + s*.6); g.closePath();
        g.lineJoin = "round"; g.lineWidth = 3*dpr; g.strokeStyle = T0.shadow; g.stroke(); g.fillStyle = fillCol; g.fill(); } };
  for(const sl of activeSlots){
    const P = SING_PLAYERS[sl], pal = sl === 1 ? [T0.fg, T0.accSafe, T0.visCols[2], singRgba(T0.fg, 0.55)] : SING_PALETTES[sl];
    if(view !== "arrow" && (stageMode || view === "line" || view === "both")) line(P, pal);
    if(view !== "line") arrow(P, pal);
  }
  g.restore();
  /* Phrase segmented LCD progress bar (Stage Default only; Purist shows clean numeric HUD) */
  if(stageMode){ const my = Math.min(H - 10*dpr, bot + nh*.75), mh = Math.max(5*dpr, 6*dpr), v = singLineSoFar(c, F, L, tol, t);
    if(v != null) singDrawSegmentedBar(g, pad, my, XW, mh, v, dpr, T0, singRateOf(v)[2]); }
  /* Confetti & hit sparkles (Stage Default only) */
  G.fx = G.fx.filter(p => now - p.born < 450);
  if(stageMode){
    for(const p of G.fx){ const age = (now - p.born)/450, d = p.s*age*16*dpr; g.globalAlpha = 1 - age; g.fillStyle = p.col || T0.accSafe; g.beginPath(); g.arc(x(p.t) + Math.cos(p.a)*d, y(p.m) + Math.sin(p.a)*d, Math.max(.4, 1.8 - age)*dpr, 0, 7); g.fill(); }
  }
  G.confetti = G.confetti.filter(p => now - p.born < 950);
  if(stageMode){
    for(const p of G.confetti){ const age = (now - p.born)/950, px = (p.x + p.vx*age)*W, py = (p.y + p.vy*age + .35*age*age)*H; g.globalAlpha = 1 - age; g.fillStyle = p.col; g.fillRect(px, py, p.sz*dpr, p.sz*dpr); }
  }
  g.globalAlpha = 1;
  /* Count-in / intro pill */
  const ci = singCountIn(c, t); if(ci) sayLcd(String(ci), W/2, top + LH*.45, B*3.4, T0.accSafe, .9);
  else if(intro){ const s = Math.ceil(c.notes[0].t - t), m = s >= 60 ? Math.floor(s/60) + ":" + String(s % 60).padStart(2, "0") : s + " s";
    const s2 = "singing starts in " + m, px = B*.95, yy = top + LH*.45; font(px, true); const tw = g.measureText ? g.measureText(s2).width : s2.length*px*dpr*.55, mm = 8*dpr;
    g.fillStyle = T0.plate; g.fillRect(W/2 - tw/2 - mm, yy - px*dpr*.75, tw + 2*mm, px*dpr*1.5);
    g.strokeStyle = T0.plateStroke; g.lineWidth = Math.max(1, dpr); g.strokeRect(W/2 - tw/2 - mm, yy - px*dpr*.75, tw + 2*mm, px*dpr*1.5);
    say(s2, W/2, yy, px, T0.fg, true); }
  /* Top-left HUD: DayBand combined plaque OR Stage Rank/Stars/Encore vs Purist party turn */
  const liveScore = sng.live ? sng.live.score : 0, stObj = singStarsOf(liveScore), soFar = singLineSoFar(c, F, L, tol, t);
  const driveRankWord = (T0.look && T0.look.callout) ? T0.look.callout : "COOL!!";
  const rankNow = G.driveOn ? [driveRankWord,T0.fg,"cool"] : soFar == null ? ["READY!",T0.accSafe,"good"] : soFar >= .7 ? ["COOL!!",T0.accSafe,"cool"] : soFar >= .42 ? ["GOOD!",T0.visCols[0],"good"] : soFar >= .18 ? ["BAD",T0.visCols[1],"bad"] : ["AWFUL",T0.visCols[2],"awful"];
  if(stageMode && over && !compactBand){
    drawComicRank(g, pad, stageOff + 10*dpr, rankNow[0], rankNow[1], hudB, dpr, o.fam, T0);
  }
  g.textAlign = "left";
  const topY = compactBand ? stageOff + 10*dpr : (stageMode && over) ? stageOff + hudB*2.55*dpr : stageOff + H*.08;
  if(stageMode){
    if(compactBand && typeof dayBandSummary === "function"){
      const bs = dayBandSummary();
      say("BAND " + bs.bandPoints.toLocaleString() + (bs.stepGrade !== "—" ? " · " + bs.stepGrade : ""), pad, topY, hudB*0.95, T0.fg, true);
    }else{
      const starR = Math.max(4.5, hudB*.42)*dpr, starGap = starR*2.35;
      for(let i = 0; i < 5; i++){
        const on = i < stObj.stars;
        drawStar(g, pad + starR + i*starGap, topY, starR, on ? (stObj.gold ? T0.fg : T0.accSafe) : singRgba(T0.fg, 0.2), T0.shadow);
      }
      const postStarX = pad + 5*starGap + 6*dpr;
      if(sng.mode === "duet" || sng.mode === "hotmic"){
        const turnTxt = owner === "both" ? "DUET TOGETHER x1.5!" : sng.mode === "hotmic" ? "PASS MIC -> P" + owner + "!" : "P" + owner + " TURN";
        const turnCol = owner === "both" ? T0.accSafe : (SING_PALETTES[owner]?.[0] || T0.fg);
        say(turnTxt, postStarX, topY, hudB*.78, turnCol, true);
      }else if(sng.mode === "showdown"){
        const p1p = sng.live ? sng.live.stagePoints : 0, p2p = SING_P2.live ? SING_P2.live.stagePoints : 0, sum = Math.max(1, p1p + p2p), share = p1p/sum;
        const bw = Math.min(90*dpr, W*.24), bx = postStarX, by = topY - 4*dpr;
        g.fillStyle = "#ff7af5"; g.fillRect(bx, by, bw, 5*dpr);
        g.fillStyle = T0.fg; g.fillRect(bx, by, bw*share, 5*dpr);
        g.strokeStyle = T0.lo; g.lineWidth = dpr; g.strokeRect(bx, by, bw, 5*dpr);
      }else if(cfg.drive){
        say(G.driveOn ? "2X ENCORE DRIVE!" : "ENCORE " + Math.round(Math.min(100, Math.max(0, G.drive || 0))) + "%", postStarX, topY, hudB*.72, G.driveOn ? T0.fg : G.drive >= 50 ? T0.accSafe : T0.fgSub, G.driveOn, G.drive >= 50 || G.driveOn ? 1 : .7);
      }
    }
  }else if(sng.mode === "duet" || sng.mode === "hotmic"){
    const turnTxt = owner === "both" ? "DUET TOGETHER" : "P" + owner + " TURN";
    say(turnTxt, pad, topY, hudB*.82, owner === "both" ? T0.accSafe : (SING_PALETTES[owner]?.[0] || T0.fg), true);
  }else if(sng.demo){
    say("PURIST ULTRASTAR", pad, topY, hudB*.75, T0.fgSub, true);
  }
  /* Phrase rating popup (Stage Default only) */
  const pop = G.pops[G.pops.length - 1];
  if(stageMode && pop){ const age = (now - pop.born)/1300;
    if(age < 1){ const sc = calm ? 1 : 1 + .25*Math.max(0, 1 - age*5); g.textAlign = "left";
      const label = pop.text + (pop.streak >= 2 ? " x" + pop.streak : "");
      const py = top - Math.max(nh*1.55, B*1.35*dpr);
      if(over && !compactBand){ font(hudB*1.1*sc, true); const pw = g.measureText ? g.measureText(label).width : 70*dpr, ph = hudB*1.1*sc*dpr, m = 7*dpr;
        g.globalAlpha = age < .7 ? 1 : (1 - age)/.3; g.fillStyle = T0.plate; g.fillRect(pad - m, py - ph*.62, pw + 2*m, ph*1.24); g.strokeStyle = T0.plateStroke; g.lineWidth = dpr; g.strokeRect(pad - m, py - ph*.62, pw + 2*m, ph*1.24); g.globalAlpha = 1; }
      say(label, pad, py, hudB*1.1*sc, pop.col, true, age < .7 ? 1 : (1 - age)/.3);
      g.textAlign = "center"; } }
  /* Top-right: Stage points & multiplier vs Purist pure 0-10,000 score */
  const multVal = G.mult*(G.driveOn ? 2 : 1);
  const scTxt = Math.round(purist ? liveScore : G.shown).toLocaleString();
  const multTxt = stageMode ? ((G.driveOn ? "ENCORE " : "") + multVal + "x" + (G.shownPts > 0 ? " · " + Math.round(G.shownPts).toLocaleString() : "")) : "";
  const others = activeSlots.filter(sl => sl > 1).map(sl => ({ sl, sc:SING_PLAYERS[sl].live ? SING_PLAYERS[sl].live.score : 0 }));
  g.textAlign = "right";
  const rightY = compactBand ? stageOff + 10*dpr : stageOff + H*.08;
  sayLcd(scTxt, W - pad, rightY, compactBand ? hudB*1.2 : hudB*1.45, T0.fg);
  if(multTxt) say(multTxt, W - pad, rightY + hudB*1.12*dpr, hudB*.72, G.driveOn ? T0.fg : multVal >= 2 ? T0.accSafe : T0.fgSub, true);
  others.forEach((o2, idx) => say("P" + o2.sl + " " + o2.sc.toLocaleString(), W - pad, rightY + hudB*(2.05 + idx*.9)*dpr, hudB*.68, SING_PALETTES[o2.sl][0], true));
  g.textAlign = "center";
  if(hint && (drop || !(stageMode && pop && now - pop.born < 1300)) && !hasAnyLyr) say(hint, W/2, top - B*.85*dpr, over ? B*.78 : 9.5, sng.bleed || drop ? T0.visCols[2] : sng.demo ? T0.accSafe : T0.fgSub, !!sng.demo, drop || sng.demo ? .95 : .82);
  /* Stage Performers, floating Crowd Hype reactions & beat strip (Stage Default only) */
  if(stageMode){
    if(typeof singPaintHypeFx === "function") singPaintHypeFx(g, W, H, dpr, now, B, say, T0);
    if((over || W > 420*dpr) && (!compactBand || H >= 250*dpr)){
      const bpmNow = c.bpm || 112, beatN = Math.max(0, t)*bpmNow/60;
      if(typeof singDrawPerformers === "function") singDrawPerformers(g, W, H, dpr, now, beatN, rankNow[2], T0, pad);
      singBeatStrip(g, W, H, dpr, beatN, rankNow[1], T0);
    }
  }
}
/* the results card: Grade, 5-Star / Gold-Star badge, Stage Points, and multiplayer winners */
function singCard(g, W, H, dpr, c, r, over, say, B, fg, rr, font, th, sayLcd){ const T0 = th || singTheme(null, over), G = sng.game ||= singGameNew(), mm = s => Math.floor(s/60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
  const bestV = r.lines.length ? Math.max(...r.lines) : 0, bestT = (c.notes[c.lines[r.best]] || c.notes[0]).t + sng.off, gold = r.goldStars ? T0.fg : T0.accSafe;
  const bt = !r.best || !r.best.was ? "" : r.best.isNew ? "NEW BEST" : "BEST " + r.best.was.toLocaleString();
  const starBar = "★".repeat(r.stars) + "☆".repeat(5 - r.stars) + (r.goldStars ? " GOLD!" : "");
  const dName = singDiffCfg(r.diff).bar;
  const p2Res = SING_P2.result && SING_P2.result.uri === sng.uri ? SING_P2.result : null;
  const p3Res = SING_P3.result && SING_P3.result.uri === sng.uri ? SING_P3.result : null;
  const p4Res = SING_P4.result && SING_P4.result.uri === sng.uri ? SING_P4.result : null;
  const bandPts = sng.band && typeof dayBandSummary === "function" ? dayBandSummary() : null;
  const rows = [
    r.stagePoints.toLocaleString() + " stage pts · " + r.score.toLocaleString() + " (" + dName + ")",
    starBar + " · " + r.hitPct + "% notes" + (G.harmonies ? " · " + G.harmonies + " harmonies" : ""),
    r.lines.length > 1 ? "best @ " + mm(bestT) + " (" + singRateOf(bestV)[1].toLowerCase() + ")" + (G.driveCount ? " · " + G.driveCount + "x Encore Drive" : "") : "",
    bandPts ? "DayBand: " + bandPts.bandPoints.toLocaleString() + " pts · Step " + bandPts.stepGrade : "",
    p2Res ? "P2 " + p2Res.grade + " " + p2Res.score.toLocaleString() + (p3Res ? " · P3 " + p3Res.score.toLocaleString() : "") + (p4Res ? " · P4 " + p4Res.score.toLocaleString() : "") : ""
  ].filter(Boolean);
  if(over){ const w = Math.min(W*.7, 620*dpr), h = H*.74, x0 = (W - w)/2, y0 = H*.06, hdrH = Math.max(18*dpr, B*0.95*dpr);
    { const rs = document.querySelector("#sngov #sngres"); if(rs){ const px = Math.max(12, Math.round(w/dpr*.033)) + "px", btm = Math.round((H - y0 - h)/dpr + h/dpr*.06) + "px";
      if(rs.style.fontSize !== px) rs.style.fontSize = px; if(rs.style.bottom !== btm) rs.style.bottom = btm; } }
    g.fillStyle = T0.plate; g.fillRect(x0, y0, w, h);
    g.fillStyle = T0.hdrBg; g.fillRect(x0, y0, w, hdrH);
    g.lineWidth = Math.max(1, dpr); g.strokeStyle = T0.hi;
    g.beginPath(); g.moveTo(x0, y0 + h); g.lineTo(x0, y0); g.lineTo(x0 + w, y0); g.stroke();
    g.strokeStyle = T0.lo;
    g.beginPath(); g.moveTo(x0 + w, y0); g.lineTo(x0 + w, y0 + h); g.lineTo(x0, y0 + h); g.stroke();
    g.strokeStyle = T0.plateStroke; g.strokeRect(x0 + dpr, y0 + dpr, w - 2*dpr, h - 2*dpr);
    g.textAlign = "left"; g.font = "bold " + Math.round(Math.max(8, B*0.42)*dpr) + "px " + SING_PIXEL_FONT + ",monospace"; g.fillStyle = T0.ttlSafe; g.fillText("SING RESULTS", x0 + 10*dpr, y0 + hdrH/2);
    g.textAlign = "center";
    const bodyY = y0 + hdrH, bodyH = h - hdrH;
    (sayLcd || say)(r.grade, x0 + w*.18, bodyY + bodyH*.40, B*3.6, gold, true); say(r.rank || SING_RANK[r.grade] || "", x0 + w*.18, bodyY + bodyH*.72, B*.82, T0.fg, true);
    if(bt) say(bt, x0 + w*.18, bodyY + bodyH*.16, B*.62, r.best.isNew ? gold : T0.fgSub, true);
    g.textAlign = "left"; const room = w*.6; rows.forEach((s, i) => { let px = i ? B*.82 : B*1.05; font(px, !i); while(px > 9 && g.measureText(s).width > room) font(--px, !i);
      say(s, x0 + w*.36, bodyY + bodyH*.20 + i*B*1.32*dpr, px, T0.fg, !i); }); g.textAlign = "center"; return; }
  g.textAlign = "center"; (sayLcd || say)(r.grade, W*.17, H*.42, 38, gold, true); say(r.rank || SING_RANK[r.grade] || "", W*.17, H*.74, 9.5, T0.fg, true);
  if(bt) say(bt, W*.17, H*.13, 8.5, r.best.isNew ? gold : T0.fgSub, true, r.best.isNew ? 1 : .7);
  g.textAlign = "left"; rows.forEach((s, i) => say(s, W*.33, H*.18 + i*14*dpr, i ? 10.5 : 11.5, T0.fg, !i)); g.textAlign = "center";
}
async function singStart(){ if(!S.track){ return singDemoStart(0); }
  showWin("sng", true); sng.free = false; if(!(sng.chart && sng.uri === S.track.uri)){ await singFor(); if(!(sng.chart && sng.uri === S.track.uri) && oic.cur?.us && oic.uri === S.track.uri) await singUse(oic.cur.us); }
  if(!(sng.chart && sng.uri === S.track.uri)){ return singFreeStart(true); }
  if(!sng.on && !micLive()) await singMic();
  const c = sng.chart, first = c.notes[0].t + sng.off, at = curPos()/1000; if(at > first - 1 || first - at > 12) ctl.seek(Math.max(0, first - 4)*1000);
  singReset(); if(!S.playing) ctl.play(); singChip(); if(!$("#snghelp").hidden) singHelp(false); }
function singAgain(){ if(sng.demo){ return singDemoStart(sng.demo.idx); } const c = sng.chart; if(!c) return; singReset(); ctl.seek(Math.max(0, c.notes[0].t + sng.off - 4)*1000); if(!S.playing) ctl.play(); }
let singKnown = { uri:"", has:false };
async function singChip(){ const el = $("#m_sing"); if(!el) return; const uri = S.track?.uri || "";
  if(singKnown.uri !== uri){ singKnown = { uri, has:false }; let r = null; try{ r = uri ? await kvDb("get", "sing:" + uri) : null; }catch{} if(singKnown.uri !== uri) return; singKnown.has = !!(r && r.c && r.c.notes?.length); }
  const has = !!uri && (singKnown.has || !!(sng.chart && sng.uri === uri) || !!(oic.cur?.us && oic.uri === uri));
  el.hidden = !has || !!(vis.sng && sng.on && sng.uri === uri && sng.chart); }
if($("#m_sing")){ $("#m_sing").addEventListener("pointerdown", e => e.stopPropagation()); $("#m_sing").addEventListener("click", e => { e.preventDefault(); singStart(); }); }
const singNext = () => { singDemoStop(); singReset(); if(typeof ctl !== "undefined") ctl.next(); }, singCardClose = () => { sng.cardOff = sng.result; const r = $("#sngres"); if(r) r.hidden = true; };
if($("#sr_again")) $("#sr_again").onclick = singAgain;
if($("#sr_next")) $("#sr_next").onclick = singNext;
if($("#sr_poster")) $("#sr_poster").onclick = () => { if(typeof singDownloadScorecard === "function") singDownloadScorecard(); };
if($("#sr_pin")) $("#sr_pin").onclick = () => { if(typeof singPinScorecardToScrapbook === "function") singPinScorecardToScrapbook(); };
if($("#sr_close")) $("#sr_close").onclick = singCardClose;
if($("#sr_demo")) $("#sr_demo").onclick = () => singDemoStart(0);
if($("#sr_qchart")) $("#sr_qchart").onclick = () => { if(typeof singChartBuilderOpen === "function") singChartBuilderOpen(); };
const singSkipOn = t => { const c = sng.chart; return !!(c && vis.sng && singIsPlaying() && singHasActiveChart() && t < c.notes[0].t - 8 && !sng.frames.some(f => f.hz)); };
function singSkip(){ const c = sng.chart; if(!c) return; if(sng.demo){ sng.demo.t0 = performance.now() - Math.max(0, c.notes[0].t - 4)*1000; return; } ctl.seek(Math.max(0, c.notes[0].t + sng.off - 4)*1000); }
if($("#sr_skip")) $("#sr_skip").onclick = singSkip;
if($("#sr_load")) $("#sr_load").onclick = () => singPick();
if($("#sr_find")) $("#sr_find").onclick = () => { const f = singFind()[0]; if(f && S.track && !S.track.local) f.fn(); };
addEventListener("keydown", e => {
  if($("#menu")?.style?.display === "block" || (typeof tips === "object" && tips?.on)) return;
  if(!e.ctrlKey && !e.metaKey && !e.altKey && !isEditableTarget(e.target) && e.key === "Escape" && !(typeof DEMO_RIDE_STATE === "object" && DEMO_RIDE_STATE.active) && (sng.stage || document.body.classList.contains("sngstage")) && !$("#setup")?.classList.contains("show") && $("#menu")?.style.display !== "block"){
    if($("#sng_style_pop")?.classList?.contains?.("show") && typeof singStylePopClose === "function"){
      e.preventDefault(); e.stopImmediatePropagation(); singStylePopClose(); return;
    }
    e.preventDefault(); e.stopImmediatePropagation(); setSingStage(false); return;
  }
  if(!e.ctrlKey && !e.metaKey && !e.altKey && e.shiftKey && !isEditableTarget(e.target) && (e.key === "t" || e.key === "T") && (sng.stage || document.body.classList.contains("sngstage")) && !$("#setup")?.classList.contains("show") && typeof singLookCycle === "function"){
    e.preventDefault(); e.stopImmediatePropagation(); singLookCycle(1); return;
  }
  if(!e.ctrlKey && !e.metaKey && !e.altKey && !isEditableTarget(e.target) && (e.key === "o" || e.key === "O") && (vis.sng || sng.stage) && (singHasActiveChart() || sng.free)){
    if(singTriggerDrive()){ e.preventDefault(); return; }
  }
  const r = $("#sngres"); if(!r || r.hidden || e.ctrlKey || e.metaKey || e.altKey || isEditableTarget(e.target) || $("#setup")?.classList?.contains?.("show") || $("#mgf_select_modal")?.classList?.contains?.("show") || document.body?.classList?.contains?.("dgstage") || (typeof vpSt === "object" && vpSt?.stage) || (typeof mgb === "object" && mgb?.fightOn) || (typeof partyStage === "object" && partyStage?.on)) return;
  if($("#sr_skip") && !$("#sr_skip").hidden){ if(e.key !== "Enter") return; e.preventDefault(); e.stopImmediatePropagation(); return singSkip(); }
  const f = e.key === "Enter" ? singAgain : e.key === "n" || e.key === "N" ? singNext : e.key === "Escape" ? singCardClose : null; if(!f) return;
  e.preventDefault(); e.stopImmediatePropagation(); f();
}, true);
document.addEventListener("fullscreenchange", () => { const fs = document.fullscreenElement, w = $("#sngov"); if(!w) return; if(fs && !fs.contains(w)) fs.append(w); else if(!fs && w.parentElement !== $("#wall")) $("#wall").append(w); });
/* ---- Sing phones as mics (P1..P4 over SSE) ---- */
const SING_P2 = { frames:[], trace:[], live:null, result:null, tLast:-1, scored:0, col:"#ff7af5" };
const SING_P3 = { frames:[], trace:[], live:null, result:null, tLast:-1, scored:0, col:"#ffd166" };
const SING_P4 = { frames:[], trace:[], live:null, result:null, tLast:-1, scored:0, col:"#5effa8" };
const SING_PLAYERS = [null, sng, SING_P2, SING_P3, SING_P4];
function singP2Reset(){ singPlayerReset(SING_P2); singPlayerReset(SING_P3); singPlayerReset(SING_P4); }
function singActiveSlots(){
  const out = [1];
  for(let sl = 2; sl <= 4; sl++) if(micHas(sl) || SING_PLAYERS[sl].frames.length || SING_PLAYERS[sl].trace.length) out.push(sl);
  return out;
}
const singActiveCount = () => singActiveSlots().length;
const micHas = slot => !!sng.room && [...sng.room.phones.values()].some(p => p.slot === slot);
const micLive = () => !!sng.room && sng.room.phones.size > 0;
function singPush(P, t, hz){ singFeed(P, t, hz, null); }
async function micPost(path, body, keep){ try{ const opts = { method:"POST", headers:{ "X-DayAmp":"1", "Content-Type":"application/json" }, body:JSON.stringify(body || {}), keepalive:!!keep };
    const r = await (keep ? fetch(path, opts) : fetchTimed(path, opts, 8000));
    return { s:r.status, j:await r.json().catch(() => null) }; }catch{ return { s:0, j:null }; } }
async function micClock(room){ let best = Infinity;
  for(let i = 0; i < 5; i++){ const t0 = performance.now(); let j = null;
    try{ const r = await fetchTimed("/api/room/" + room.code + "/clock", { cache:"no-store" }, 8000); if(r.status === 404) return false; j = await r.json(); }catch{ return true; }
    const t1 = performance.now(); if(j && Number.isFinite(j.now) && t1 - t0 < best){ best = t1 - t0; room.off = j.now - (t0 + t1)/2; room.rtt = best; } }
  return true; }
async function micRoomOpen(){ if(sng.room) return sng.room; const r = await micPost("/api/room", {});
  if(r.s !== 200 || !r.j || typeof r.j.code !== "string" || typeof r.j.key !== "string"){
    flash(r.s === 429 ? "Two phone mic rooms are open already. Close one first" : r.s === 404 || r.s === 405 || r.s === 501 || r.s === 0 ? "This DayAmp server has no phone mic yet (an older serve.py)" : "Could not open a phone mic room"); return null; }
  const pubUrl = typeof r.j.url === "string" && /^https:\/\/[A-Za-z0-9.:-]+\/$/.test(r.j.url) ? r.j.url : "";
  const tail = location.protocol === "https:" && !/^(127\.|localhost$|\[)/.test(location.hostname);
  const base = pubUrl || (tail ? location.origin + "/" : "");
  const room = { code:r.j.code, key:r.j.key, pin:typeof r.j.pin === "string" ? r.j.pin : "", game:"sing", guestTunnel:!!pubUrl, base, link:base ? base + "#mic=" + r.j.code : "", phones:new Map(), off:0, rtt:Infinity, es:null, t:0, ui:0 };
  sng.room = room; await micClock(room); micListen(room);
  room.t = setInterval(() => micClock(room).then(ok => { if(!ok) micRoomGone(room, "The phone mic room ended"); }), 20000); room.ui = setInterval(() => { if($("#mq_list")) micUi(); }, 1000);
  singBar(); return room; }
function micListen(room){ const J = e => { try{ return JSON.parse(e.data); }catch{ return null; } }, es = room.es = new EventSource("/api/room/" + room.code + "/events?k=" + encodeURIComponent(room.key));
  const okSlot = v => v === 1 || v === 2 || v === 3 || v === 4 ? v : 0;
  es.onopen = () => { if(room.re){ room.re = 0; micUi(); singBar(); flash("Phone mic back"); } };
  es.addEventListener("join", e => { const d = J(e); if(!d || typeof d.id !== "string" || room.phones.has(d.id)) return;
    room.phones.set(d.id, { slot:okSlot(d.slot), label:String(d.label || "").slice(0, 40), via:String(d.via || "web"), n:d.n | 0, lag:[], lastDtmf:"" });
    micUi(); singStageBarSync(); if(typeof singSwitchboardRefresh === "function") singSwitchboardRefresh();
    flash((d.via === "asterisk" ? "Phone caller joined via Asterisk" : "A guest joined the Sing room") + (d.slot ? " on Line " + d.slot + " (P" + d.slot + ")" : ""), true); });
  es.addEventListener("leave", e => { const d = J(e); if(d && room.phones.delete(d.id)){ micUi(); singStageBarSync(); if(typeof singSwitchboardRefresh === "function") singSwitchboardRefresh(); if(d.kicked) flash("Caller hung up / kicked from Switchboard"); } });
  es.addEventListener("slot", e => { const d = J(e), p = d && room.phones.get(d.id); if(p){ p.slot = okSlot(d.slot); micUi(); singStageBarSync(); if(typeof singSwitchboardRefresh === "function") singSwitchboardRefresh(); } });
  es.addEventListener("pitch", e => micFeed(room, J(e)));
  es.addEventListener("answer", e => singVoteOnAnswer(J(e)));
  es.addEventListener("request", e => { const d = J(e); if(d && typeof singOnGuestRequest === "function") singOnGuestRequest(d); });
  es.addEventListener("hype", e => { const d = J(e); if(d && typeof singOnGuestHype === "function") singOnGuestHype(d); });
  es.addEventListener("dtmf", e => { const d = J(e); if(d && typeof singOnGuestDtmf === "function") singOnGuestDtmf(d); });
  es.addEventListener("closed", () => micRoomGone(room, "The phone mic room ended")); es.onerror = () => { if(es.readyState === 2) micReconnect(room); };
}
async function micReconnect(room){ if(sng.room !== room || room.re) return; room.re = Date.now(); micUi(); singBar(); flash("Phone mic: reconnecting…");
  try{ room.es.close(); }catch{}
  while(sng.room === room && room.re && Date.now() - room.re < 60000){ await new Promise(r => setTimeout(r, 2000)); if(sng.room !== room || !room.re) return;
    const ok = await micClock(room); if(!ok) return micRoomGone(room, "The phone mic room ended");
    if(!room.es || room.es.readyState === 2){ micListen(room); for(let k = 0; k < 20 && room.es.readyState === 0; k++) await new Promise(r => setTimeout(r, 100)); }
    if(room.es.readyState === 1){ room.re = 0; micUi(); singBar(); flash("Phone mic back"); return; } }
  if(sng.room === room && room.re) micRoomGone(room, "Lost the phone mic room. Open it again from Sing ≡"); }
function micRoomGone(room, why){ if(sng.room !== room) return; try{ room.es.close(); }catch{} clearInterval(room.t); clearInterval(room.ui); sng.room = null; room.re = 0; micUi(); singBar(); if(why) flash(why); }
async function micRoomClose(){ const room = sng.room; if(!room) return; micRoomGone(room); await micPost("/api/room/" + room.code + "/close", { k:room.key }, true); flash("Phone mic room closed"); }
addEventListener("pagehide", e => { const room = sng.room; if(!e.persisted && room) micPost("/api/room/" + room.code + "/close", { k:room.key }, true); });
function micFeed(room, d){ const p = d && room.phones.get(d.id); if(!p || !Array.isArray(d.ev)) return; const now = performance.now(), P = SING_PLAYERS[p.slot] || null;
  for(const e of d.ev){ if(!Array.isArray(e) || e.length !== 3) continue; const tl = +e[0] - room.off, hz = +e[1] > 0 ? +e[1] : null; if(!Number.isFinite(tl)) continue;
    p.lag.push(now - tl); if(p.lag.length > 60) p.lag.shift();
    if(!P) continue; if(P === sng) sng.hz = hz;
    if(sng.free) singFreeFeed(P, now/1000, hz, e[2]);
    else singPush(P, (sng.demo ? now - sng.demo.t0 : S.pos + (tl - S.ts))/1000 - sng.off, hz); } }
const micMed = v => { const s = v.slice(-30).sort((a, b) => a - b); return s.length ? Math.round(s[s.length >> 1]) : null; };
const micLag = () => { if(!sng.room) return null; const v = []; for(const p of sng.room.phones.values()) if(p.slot && p.lag.length >= 5) v.push(micMed(p.lag)); return v.length ? Math.max(...v) : null; };
const micStat = () => { if(sng.room && sng.room.re) return " · phone reconnecting…"; if(!micLive()) return ""; const lag = micLag();
  const others = [2, 3, 4].filter(sl => micHas(sl)).map(sl => "P" + sl + " " + (SING_PLAYERS[sl].live ? SING_PLAYERS[sl].live.score.toLocaleString() : "0"));
  return (others.length ? " · " + others.join(" · ") : "") + " · phone " + (lag == null ? "linked" : (lag >= 0 ? "+" : "") + lag + " ms"); };
async function micSlot(id, s){ const room = sng.room; if(!room) return;
  for(const [k, p] of room.phones) if(s && k !== id && p.slot === s) await micPost("/api/room/" + room.code + "/slot", { k:room.key, id:k, slot:0 });
  await micPost("/api/room/" + room.code + "/slot", { k:room.key, id, slot:s }); }
function micUi(){ const L = $("#mq_list"); singBar(); if(!L) return; L.replaceChildren(); const room = sng.room, line = t => { const d = document.createElement("div"); d.textContent = t; L.append(d); return d; };
  line(!room ? "The room is closed." : room.phones.size ? "Phones here (assign P1-P4 for FFA, Duet, or Hot Mic):" : "Waiting for phones (up to 4)...");
  if(room) for(const [id, p] of room.phones){ const row = line("Phone " + p.n + (p.label ? " · " + p.label : "") + (p.lag.length >= 5 ? " · +" + micMed(p.lag) + " ms" : "") + "  "); row.style.margin = "4px 0";
    for(const s of [1, 2, 3, 4, 0]){ const b = document.createElement("button"); b.textContent = s ? "P" + s : "Off"; Object.assign(b.style, { padding:"2px 0", width:"34px", marginLeft:"3px", fontWeight:p.slot === s ? "bold" : "normal", borderStyle:p.slot === s ? "inset" : "" });
      b.onclick = () => micSlot(id, s); row.append(b); } } }
async function micPanel(){ const room = sng.room || await micRoomOpen(); if(!room) return;
  resetBonusCleanup(null);
  $("#setup .h").textContent = "Sing · phone mic";
  $("#setupBody").innerHTML = `<div style="display:flex;gap:14px;align-items:flex-start;flex-wrap:wrap"><canvas id="mq_qr" width="240" height="240" style="background:#fff;width:240px;height:240px"></canvas>
    <div style="max-width:340px"><p style="margin:0 0 8px">On the phone or browser: open the link, allow mic (or vote), press MIC and sing. Up to 4 guests can join P1-P4!</p>
    <div id="mq_pin" style="margin:0 0 6px;font:bold 15px Consolas,monospace;color:#ffd166" hidden></div>
    <p id="mq_link" style="margin:0 0 8px;font:11px Consolas,monospace;word-break:break-all"></p><div id="mq_list"></div></div></div>
    <div style="margin-top:10px;display:flex;flex-wrap:wrap;gap:6px"><button id="mq_copy_discord">Copy Discord Invite</button><button id="mq_close">Close the room</button><button id="cl">Close</button></div>`;
  const pinEl = $("#mq_pin");
  if(pinEl && room.pin){ pinEl.textContent = "PIN: " + room.pin; pinEl.hidden = false; }
  $("#mq_link").textContent = room.link || "This DayAmp has no tailnet address to give a phone. Open DayAmp through its https tailnet address, or run: python3 tools/discord_party.py. Room code: " + room.code;
  if(room.link) qrDraw($("#mq_qr"), room.link); else $("#mq_qr").style.display = "none";
  const mqCopy = $("#mq_copy_discord");
  if(mqCopy){
    mqCopy.onclick = () => {
      const invite = typeof partyDiscordInviteText === "function"
        ? partyDiscordInviteText(room, "sing")
        : ["Join my DayAmp Sing Stage & Voting room!", room.link ? ("Link: " + room.link) : ("Room code: " + room.code), room.pin ? ("Room PIN: " + room.pin) : ""].filter(Boolean).join("\n");
      const okMsg = (typeof partyIsDiscordReady === "function" ? partyIsDiscordReady(room) : false)
        ? "Copied Sing Discord invite!"
        : "Copied Sing link (local only) - run python3 tools/discord_party.py for off-network Discord friends!";
      if(typeof partyCopyText === "function") partyCopyText(invite, okMsg);
      else if(navigator.clipboard?.writeText) navigator.clipboard.writeText(invite).then(() => flash(okMsg, true)).catch(() => {});
    };
  }
  const closeMicModal = () => { if(typeof closeSetupModal === "function") closeSetupModal(); else { if($("#setupBody")) $("#setupBody").innerHTML = ""; $("#setup").classList.remove("show"); } };
  $("#mq_close").onclick = async () => { await micRoomClose(); closeMicModal(); };
  $("#cl").onclick = closeMicModal; $("#setup").classList.add("show"); micUi(); }
/* QR codes, drawn here (no QR web service): byte mode, error correction M, versions 1 to 10, the mask by the standard's
   penalty rules. After Project Nayuki's QR Code generator (MIT), cut down to what a link needs. -> { size, mods, ver, mask } */
const QR_ECC = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26], QR_BLK = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
function qrMake(text, force){
  const bytes = [...new TextEncoder().encode(String(text))], raw = v => { let r = (16*v + 128)*v + 64; if(v >= 2){ const n = Math.floor(v/7) + 2; r -= (25*n - 10)*n - 55; if(v >= 7) r -= 36; } return r; };
  const cap = v => Math.floor(raw(v)/8) - QR_ECC[v]*QR_BLK[v]; let ver = 1; while(ver <= 10 && 4 + (ver < 10 ? 8 : 16) + bytes.length*8 > cap(ver)*8) ver++; if(ver > 10) return null;
  const bits = [], put = (v, n) => { for(let i = n - 1; i >= 0; i--) bits.push((v >>> i) & 1); }, dcw = cap(ver);
  put(4, 4); put(bytes.length, ver < 10 ? 8 : 16); for(const b of bytes) put(b, 8); put(0, Math.min(4, dcw*8 - bits.length)); put(0, (8 - bits.length % 8) % 8);
  for(let p = 0xEC; bits.length < dcw*8; p ^= 0xEC ^ 0x11) put(p, 8);
  const data = []; for(let i = 0; i < bits.length; i += 8){ let b = 0; for(let j = 0; j < 8; j++) b = b << 1 | bits[i + j]; data.push(b); }
  const mul = (x, y) => { let z = 0; for(let i = 7; i >= 0; i--){ z = (z << 1) ^ ((z >>> 7)*0x11D); z ^= ((y >>> i) & 1)*x; } return z; };
  const ne = QR_ECC[ver], div = new Array(ne).fill(0); div[ne - 1] = 1; let root = 1;
  for(let i = 0; i < ne; i++){ for(let j = 0; j < ne; j++){ div[j] = mul(div[j], root); if(j + 1 < ne) div[j] ^= div[j + 1]; } root = mul(root, 2); }
  const rem = d => { const r = new Array(ne).fill(0); for(const b of d){ const f = b ^ r.shift(); r.push(0); div.forEach((c, i) => { r[i] ^= mul(c, f); }); } return r; };
  const nb = QR_BLK[ver], rawcw = Math.floor(raw(ver)/8), nShort = nb - rawcw % nb, shortLen = Math.floor(rawcw/nb), blocks = [];
  for(let i = 0, k = 0; i < nb; i++){ const d = data.slice(k, k + shortLen - ne + (i < nShort ? 0 : 1)); k += d.length; const e = rem(d); if(i < nShort) d.push(0); blocks.push(d.concat(e)); }
  const cw = []; for(let i = 0; i < blocks[0].length; i++) blocks.forEach((b, j) => { if(i !== shortLen - ne || j >= nShort) cw.push(b[i]); });
  const N = ver*4 + 17, m = [...Array(N)].map(() => new Array(N).fill(false)), fn = [...Array(N)].map(() => new Array(N).fill(false)), set = (x, y, d) => { m[y][x] = d; fn[y][x] = true; };
  for(let i = 0; i < N; i++){ set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for(const [cx, cy] of [[3, 3], [N - 4, 3], [3, N - 4]]) for(let dy = -4; dy <= 4; dy++) for(let dx = -4; dx <= 4; dx++){ const x = cx + dx, y = cy + dy, d = Math.max(Math.abs(dx), Math.abs(dy)); if(x >= 0 && x < N && y >= 0 && y < N) set(x, y, d !== 2 && d !== 4); }
  if(ver > 1){ const n = Math.floor(ver/7) + 2, step = Math.floor((ver*8 + n*3 + 5)/(n*4 - 4))*2, pos = [6]; for(let p = N - 7; pos.length < n; p -= step) pos.splice(1, 0, p);
    pos.forEach((a, i) => pos.forEach((b, j) => { if(i === 0 && j === 0 || i === 0 && j === n - 1 || i === n - 1 && j === 0) return; for(let dy = -2; dy <= 2; dy++) for(let dx = -2; dx <= 2; dx++) set(a + dx, b + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1); })); }
  const fmt = mask => { const d = mask; let r = d; for(let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9)*0x537); const b = ((d << 10) | r) ^ 0x5412, bit = i => ((b >>> i) & 1) === 1;
    for(let i = 0; i <= 5; i++) set(8, i, bit(i)); set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8)); for(let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for(let i = 0; i < 8; i++) set(N - 1 - i, 8, bit(i)); for(let i = 8; i < 15; i++) set(8, N - 15 + i, bit(i)); set(8, N - 8, true); };
  fmt(0);
  if(ver >= 7){ let r = ver; for(let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11)*0x1F25); const b = ver << 12 | r; for(let i = 0; i < 18; i++){ const d = ((b >>> i) & 1) === 1, a = N - 11 + i % 3, c = Math.floor(i/3); set(a, c, d); set(c, a, d); } }
  let bi = 0; for(let right = N - 1; right >= 1; right -= 2){ if(right === 6) right = 5;
    for(let v = 0; v < N; v++) for(let j = 0; j < 2; j++){ const x = right - j, y = ((right + 1) & 2) === 0 ? N - 1 - v : v; if(!fn[y][x] && bi < cw.length*8){ m[y][x] = ((cw[bi >>> 3] >>> (7 - (bi & 7))) & 1) === 1; bi++; } } }
  const MASK = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, x => x % 3 === 0, (x, y) => (x + y) % 3 === 0, (x, y) => (Math.floor(x/3) + Math.floor(y/2)) % 2 === 0,
    (x, y) => x*y % 2 + x*y % 3 === 0, (x, y) => (x*y % 2 + x*y % 3) % 2 === 0, (x, y) => ((x + y) % 2 + x*y % 3) % 2 === 0];
  const flip = k => { for(let y = 0; y < N; y++) for(let x = 0; x < N; x++) if(!fn[y][x] && MASK[k](x, y)) m[y][x] = !m[y][x]; };
  const penalty = () => { let p = 0, dark = 0;
    const lines = get => { for(let a = 0; a < N; a++){ let c = null, len = 0, s = "";
      for(let b = 0; b < N; b++){ const v = get(a, b); s += v ? 1 : 0; if(v === c) len++; else { if(len >= 5) p += len - 2; c = v; len = 1; } } if(len >= 5) p += len - 2;
      s = "0000" + s + "0000"; for(const pat of ["10111010000", "00001011101"]) for(let k = s.indexOf(pat); k >= 0; k = s.indexOf(pat, k + 1)) p += 40; } };
    lines((a, b) => m[a][b]); lines((a, b) => m[b][a]);
    for(let y = 0; y < N - 1; y++) for(let x = 0; x < N - 1; x++){ const c = m[y][x]; if(c === m[y][x + 1] && c === m[y + 1][x] && c === m[y + 1][x + 1]) p += 3; }
    for(const row of m) for(const v of row) if(v) dark++; return p + Math.max(0, Math.ceil(Math.abs(dark*20 - N*N*10)/(N*N)) - 1)*10; };
  let best = force ?? 0, bestP = Infinity; if(force == null) for(let k = 0; k < 8; k++){ flip(k); fmt(k); const p = penalty(); if(p < bestP){ bestP = p; best = k; } flip(k); }
  flip(best); fmt(best); return { size:N, mods:m, ver, mask:best }; }
function qrDraw(cv, text){ const q = qrMake(text); if(!q){ cv.style.display = "none"; return; } const g = cv.getContext("2d"), n = q.size + 8, px = Math.floor(cv.width/n), o = Math.floor((cv.width - px*n)/2);
  g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height); g.fillStyle = "#000";
  for(let y = 0; y < q.size; y++) for(let x = 0; x < q.size; x++) if(q.mods[y][x]) g.fillRect(o + (x + 4)*px, o + (y + 4)*px, px, px); }
function singFind(){
  const t = S.track; if(!t) return [{ label:"Play a song first (or launch Demo Jam)", fn:() => {} }]; if(t.local) return [{ label:"Off for files from this PC: their names don't leave the PC", fn:() => {} }];
  const title = findTitle(t), artist = String(t.artists || "").split(",")[0].trim().slice(0, 80), both = (title + " " + artist).trim();
  return [ { label:"“" + title.slice(0, 34) + "” - UltraStar Database (USDB) ↗ - copied too", fn:() => simGo("https://usdb.animux.de/?link=list&title=" + encodeURIComponent(title) + "&interpret=" + encodeURIComponent(artist), both) },
    { label:"UltraStar ES search ↗", fn:() => simGo("https://ultrastar-es.org/en/canciones?busqueda=" + encodeURIComponent(both)) },
    { hr:1 }, { label:"USDB needs a free account to search and download", fn:() => {} },
    { label:"Then: save the chart's .txt and load it with “Load an UltraStar .txt chart…”", fn:() => {} } ];
}
/* ---- Friend Voting ("Vote on Who Sang the Best") across Stage + Connected Phones (#mic= / #party=) ---- */
const SING_DEFAULT_FRIENDS = ["Alex", "Sam", "Jordan"];
function singVoteChoicesDefault(){
  const list = [];
  if(sng.room){
    const phones = [...sng.room.phones.values()].sort((a, b) => (a.slot || 9) - (b.slot || 9) || a.n - b.n);
    for(const p of phones){
      const tag = p.slot ? ("P" + p.slot + (p.label ? " · " + p.label : "")) : (p.label || ("Phone " + p.n));
      if(!list.includes(tag)) list.push(tag);
    }
  }
  const slots = singActiveSlots();
  for(const sl of slots) if(sl > 1 && list.length < 4 && !list.some(s => s.startsWith("P" + sl))) list.push("P" + sl);
  if(!list.length) list.push("You");
  for(const f of SING_DEFAULT_FRIENDS){
    if(list.length >= 4) break;
    if(!list.includes(f)) list.push(f);
  }
  return list.slice(0, 4);
}
async function singVoteSyncRemote(phase, revealTxt, resetFlag){
  const v = sng.vote;
  if(!v) return;
  const payload = {
    k: sng.room?.key,
    game: "singvote",
    phase,
    round: v.round,
    prompt: v.prompt,
    choices: v.choices,
    reveal: revealTxt || "",
    reset: !!resetFlag
  };
  if(sng.room) await micPost("/api/room/" + sng.room.code + "/state", payload);
  if(typeof partyHost === "object" && partyHost?.room && typeof partyHostPost === "function"){
    await partyHostPost(partyHost.room.code, "state", { ...payload, k: partyHost.room.key }, false);
  }
}
async function singVoteOpen(customChoices){
  const raw = Array.isArray(customChoices) && customChoices.length >= 2 ? customChoices : singVoteChoicesDefault();
  const choices = raw.map(x => String(x || "").trim().slice(0, 32)).filter(Boolean).slice(0, 4);
  for(const f of SING_DEFAULT_FRIENDS){ if(choices.length >= 2) break; if(!choices.includes(f)) choices.push(f); }
  if(!sng.room && typeof fetchTimed === "function"){
    try{ await micRoomOpen(); }catch{}
  }
  sng.vote = {
    open: true,
    round: (sng.vote?.round || 0) + 1,
    prompt: "Who sang it best? Vote now!",
    choices,
    voters: new Map(),
    counts: choices.map(() => 0),
    revealed: false,
    winner: ""
  };
  await singVoteSyncRemote("open", "", true);
  singVoteUi();
  singStageBarSync();
  singStageDiscordSync(true);
  if(typeof flash === "function") flash("Voting open on Stage & connected phones!", true);
  return sng.vote;
}
function singVoteOnAnswer(d){
  const v = sng.vote;
  if(!v || !v.open || !d || d.choice == null) return false;
  const ci = Number(d.choice);
  if(!Number.isInteger(ci) || ci < 0 || ci >= v.choices.length) return false;
  const vid = String(d.id || ("local:" + ci + ":" + v.voters.size));
  v.voters.set(vid, ci);
  v.counts = v.choices.map(() => 0);
  for(const pick of v.voters.values()) if(pick >= 0 && pick < v.counts.length) v.counts[pick]++;
  singVoteUi();
  return true;
}
async function singVoteReveal(){
  const v = sng.vote;
  if(!v) return "";
  const total = v.counts.reduce((a, b) => a + b, 0);
  const mx = total ? Math.max(...v.counts) : 0;
  const winners = v.choices.filter((_, i) => v.counts[i] === mx);
  v.revealed = true;
  v.winner = total ? winners.join(" & ") : "Everyone (Crowd Tie!)";
  const msg = total ? ("Crowd Favorite: " + v.winner + " (" + mx + (mx === 1 ? " vote" : " votes") + ")!") : ("Crowd Favorite: " + v.winner);
  await singVoteSyncRemote("reveal", msg, false);
  singConfettiBurst(26);
  sng.freeCallout = { text:"CROWD FAVORITE: " + v.winner + "!", col:"#ffd166", born:performance.now() };
  if(typeof ac !== "undefined" && ac && ac.state === "running"){
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => singPlayDemoTone(f, i*.08, .22, "triangle", .025));
  }
  singVoteUi();
  singStageDiscordSync(true);
  if(typeof flash === "function") flash(msg, true);
  return msg;
}
function singVoteClose(){
  if(sng.vote) sng.vote.open = false;
  const box = $("#sng_vote_box"); if(box) box.classList.remove("show");
  const h = $("#setup .h");
  if(h && h.textContent.includes("Vote: Who Sang Best") && $("#setup")?.classList.contains("show")){
    if(typeof closeSetupModal === "function") closeSetupModal(); else { $("#setupBody").innerHTML = ""; $("#setup").classList.remove("show"); }
  }
  singStageBarSync();
  singStageDiscordSync(true);
}
function singVoteBuild(hostEl){
  const v = sng.vote;
  if(!v || !hostEl) return;
  hostEl.replaceChildren();
  const total = Math.max(1, v.counts.reduce((a, b) => a + b, 0));
  const hd = document.createElement("div"); hd.className = "sv_hd";
  const ttl = document.createElement("span"); ttl.textContent = v.revealed ? ("Winner: " + v.winner) : "Vote: Who Sang Best?";
  const sum = document.createElement("span"); sum.textContent = v.voters.size + (v.voters.size === 1 ? " vote" : " votes");
  hd.append(ttl, sum); hostEl.append(hd);
  const body = document.createElement("div"); body.className = "sv_body";
  v.choices.forEach((lbl, idx) => {
    const cnt = v.counts[idx] || 0, pct = v.voters.size ? Math.round(cnt/total*100) : 0;
    const row = document.createElement("div"); row.className = "sv_row";
    const top = document.createElement("div"); top.className = "sv_lbl";
    const nm = document.createElement("span"); nm.textContent = lbl + (v.revealed && cnt === Math.max(...v.counts) && cnt > 0 ? " ★" : "");
    const ct = document.createElement("span"); ct.textContent = cnt + " (" + pct + "%)";
    top.append(nm, ct);
    const trk = document.createElement("div"); trk.className = "sv_trk";
    const fill = document.createElement("div"); fill.className = "sv_fill"; fill.style.width = pct + "%";
    trk.append(fill);
    row.append(top, trk);
    if(!v.revealed){
      row.style.cursor = "pointer";
      row.title = "Tap to add a local vote for " + lbl;
      row.onclick = () => singVoteOnAnswer({ id:"local:" + performance.now() + ":" + idx, choice:idx });
    }
    body.append(row);
  });
  const btns = document.createElement("div"); btns.className = "sv_btns";
  const mk = (txt, fn, cls) => { const b = document.createElement("button"); b.type = "button"; b.textContent = txt; if(cls) b.className = cls; b.onclick = fn; return b; };
  if(!v.revealed) btns.append(mk("Crown Winner!", () => singVoteReveal(), "sv_win"));
  else btns.append(mk("New Vote", () => singVoteOpen()));
  btns.append(mk("Phone QR", () => micPanel()), mk("Close", () => singVoteClose()));
  const dcRow = document.createElement("div"); dcRow.className = "sv_dc_row";
  const dcInv = mk("Copy Discord Invite", () => singCopyDiscordInvite(), "sv_discord");
  dcInv.id = "sv_copy_discord";
  dcInv.title = "Copy a Discord-ready invite with Sing Stage room & voting link";
  dcRow.append(dcInv);
  body.append(btns, dcRow);
  hostEl.append(body);
}
function singVoteUi(){
  const v = sng.vote;
  if(!v || !v.open) return;
  if(sng.stage && $("#sngov")){
    let box = $("#sng_vote_box");
    if(!box){ box = document.createElement("div"); box.id = "sng_vote_box"; $("#sngov").append(box); }
    singVoteBuild(box);
    box.classList.add("show");
  }else if($("#setup")){
    resetBonusCleanup(null);
    $("#setup .h").textContent = "Sing · Vote: Who Sang Best?";
    const body = $("#setupBody"); body.replaceChildren();
    const wrap = document.createElement("div"); wrap.id = "sv_modal";
    body.append(wrap);
    singVoteBuild(wrap);
    $("#setup").classList.add("show");
  }
}
function singMenu(ev){ ev.preventDefault?.(); showMenu(ev, singItems()); }
function singHelp(v){ const el = $("#snghelp"); if(!el) return; el.hidden = !(v ?? el.hidden); el.classList?.toggle?.("show", !el.hidden); $("#s_help")?.classList.toggle("on", !el.hidden); if(el.hidden) LS.set("ra_snghelp", 1); else $("#sh_ok")?.focus?.(); }
if($("#s_help")) $("#s_help").onclick = () => singHelp();
if($("#sh_ok")) $("#sh_ok").onclick = () => singHelp(false);
function singItems(){ const sync = (sng.off >= 0 ? "+" : "") + sng.off.toFixed(1) + " s", purist = singStyle() === "purist";
  return [
    { label:sng.stage ? "Exit Full-Screen Sing Stage" : "Full-Screen Sing Stage (over backdrop)", on:sng.stage, fn:() => setSingStage(!sng.stage) },
    { label:sng.band ? "Exit DayBand Co-op (Sing + DayMania)" : "DayBand Co-op Stage (Sing + DayMania)", on:!!sng.band, fn:() => { if(typeof setDayBand === "function") setDayBand(!sng.band); else flash("DayBand module loading…"); } },
    { label:sng.free ? "Stop Just Sing-Along (free mode)" : "Just Sing-Along (no chart, feelgood mode)", on:sng.free, fn:() => sng.free ? singFreeStop() : singFreeStart() },
    { label:S.track ? "Sing this song (mic on, from the count-in)" : "Launch Demo Jam (instant synth karaoke)", fn:singStart },
    { sub:"Built-in Demo Jams (no setup needed)", items:[
      ...SING_DEMOS.map((d, i) => ({ label:d.title + " (" + d.subtitle + ")", on:!!(sng.demo && sng.demo.idx === i), fn:() => singDemoStart(i) })),
      ...(sng.demo ? [{ hr:1 }, { label:"Vocal guide melody in Demo", on:sng.demo.guide, fn:() => { sng.demo.guide = !sng.demo.guide; } }, { label:"Stop Demo Jam", fn:singDemoStop }] : [])
    ] },
    ...(typeof SING_LOOK_ORDER !== "undefined" && typeof singLookDef === "function" ? [{
      sub:"Karaoke Styling (" + singLookDef(singLookId()).name + ")",
      items:[
        ...SING_LOOK_ORDER.map(k => ({ label:SING_LOOK_THEMES[k].name + " — " + SING_LOOK_THEMES[k].tagline, on:() => singLookId() === k, stay:true, fn:() => singLookSet(k) })),
        { hr:1 },
        { label:"Open Karaoke Style & Slot Mixer…", fn:() => { if(!sng.stage) setSingStage(true); if(typeof singStylePopToggle === "function") singStylePopToggle(true); } },
        { label:"Shuffle Random Styling", stay:true, fn:() => { if(typeof singLookShuffle === "function") singLookShuffle(); } }
      ]
    }] : []),
    { label:"Presentation: " + (purist ? "Purist UltraStar (classic staff & 10k)" : "DayAmp Stage Default (styled karaoke & cast)"), stay:true, fn:() => { LS.set("ra_sngstyle", purist ? "stage" : "purist"); singStageBarSync(); } },
    { label:"Stage Performers (P1-P4 M.U.G.E.N. / Scrapbook)…", fn:() => { if(typeof singPerformerOpen === "function") singPerformerOpen(); else flash("Stage Performers loading…"); } },
    { label:"Quick Chart Builder (Auto-Audio / LRCLIB)…", fn:() => { if(typeof singChartBuilderOpen === "function") singChartBuilderOpen(); else flash("Chart Builder loading…"); } },
    { label:"Vote: Who sang best? (phones + stage)", on:!!(sng.vote && sng.vote.open), fn:() => singVoteOpen() },
    ...(sng.result ? [{ label:"Encore Scorecard PNG (export / pin to Scrapbook)…", fn:() => { if(typeof singDownloadScorecard === "function") singDownloadScorecard(); } }] : []),
    { label:"How to play", fn:() => { showWin("sng", true); singHelp(true); } },
    { label:"Sing over the visuals (full screen, wallpaper, idle screen)", on:singOvPref(), fn:() => LS.set("ra_sngov", !singOvPref()) },
    { hr:1 }, { hd:"PARTY MODE (UP TO 4 MICS)" },
    ...SING_MODE_ORDER.map(m => ({ label:SING_MODES[m].name, on:sng.mode === m, fn:() => singMode(m) })),
    { hr:1 }, { hd:"DIFFICULTY · STAGE DEFAULT" },
    ...SING_DIFF_ORDER.map(d => ({ label:SING_DIFFS[d].name, on:(sng.diff === "just" ? "stage" : sng.diff) === d, fn:() => singDiff(d) })),
    { hr:1 },
    { sub:"Pitch display & detector", note:() => singView() + " · " + singDetName(), items:[
      ...[["both", "Line and arrow"], ["line", "Line only"], ["arrow", "Arrow only (where you are now)"]].map(([k, l]) => ({ label:l, on:() => singView() === k, stay:true, fn:() => LS.set("ra_sngview", k) })),
      { hr:1 },
      ...[["dywa", "Pitch reader: wavelet (steadier, default)"], ["yin", "Pitch reader: YIN (the first one)"]].map(([k, l]) => ({ label:l, on:() => singDetName() === k, stay:true, fn:() => { LS.set("ra_sngdet", k); sng.dy = null; } }))
    ] },
    { hr:1 }, { hd:"CHART" }, { label:"Load an UltraStar .txt chart for this song…", fn:singPick }, { sub:"Find a chart for this song", items:singFind() },
    ...(sng.chart && !sng.demo ? [{ label:"Forget this song's chart", fn:async () => { await kvDb("del", "sing:" + sng.uri); sng.chart = null; singReset(); singBar(); oicChips(); flash("Chart forgotten"); } }] : []),
    { hr:1 }, { hd:"PHONE MIC, REQUESTS & DAYLINE" },
    { label:sng.room ? "Phone mic: QR code & connected guests…" : "Phone mic… (connect up to 4 phones)", fn:micPanel },
    { label:"Guest Song Requests (" + (Array.isArray(sng.requests) ? sng.requests.length : 0) + ")…", fn:() => { if(typeof singRequestsOpen === "function") singRequestsOpen(); else flash("Party Queue loading…"); } },
    { label:"DayLine Switchboard (Funnel / Twitch / Asterisk)…", fn:() => { if(typeof singSwitchboardOpen === "function") singSwitchboardOpen(); else flash("DayLine Switchboard loading…"); } },
    ...(sng.room ? [{ label:"Close the phone mic room", fn:micRoomClose }] : []),
    { sub:"Timing & sync", note:() => (sng.off >= 0 ? "+" : "") + sng.off.toFixed(1) + " s", items:[
      { label:"Notes earlier by 0.5 s", stay:true, fn:() => singNudge(.5) }, { label:"Notes later by 0.5 s", stay:true, fn:() => singNudge(-.5) },
      { label:"Notes earlier by 0.1 s", stay:true, fn:() => singNudge(.1) }, { label:"Notes later by 0.1 s", stay:true, fn:() => singNudge(-.1) },
      ...(sng.off ? [{ label:"Back to the chart's own timing", stay:true, fn:() => singNudge(-sng.off) }] : [])
    ] },
    { hr:1 }, { label:"Local .txt lyrics render on-device only and are never uploaded.", fn:() => {} }
  ];
}
if($("#s_mic")) $("#s_mic").onclick = () => sng.on ? singMicOff() : singMic();
if($("#s_sngstage")) $("#s_sngstage").onclick = () => setSingStage(!sng.stage);
if($("#s_free")) $("#s_free").onclick = () => sng.free ? singFreeStop() : singFreeStart(true);
if($("#s_diff")) $("#s_diff").onclick = () => singDiff();
if($("#s_mode")) $("#s_mode").onclick = () => singMode();
if($("#s_drive")) $("#s_drive").onclick = () => { if(!singTriggerDrive()) flash("Sing glowing hype phrases to charge Encore Drive to 50%+!", true); };
if($("#s_early")) $("#s_early").onclick = () => singNudge(.1);
if($("#s_late")) $("#s_late").onclick = () => singNudge(-.1);
if($("#s_menu")) $("#s_menu").onclick = singMenu;
if($("#sngc")) $("#sngc").addEventListener("contextmenu", singMenu);
if($("#sng")){
  $("#sng").addEventListener("dragover", e => { if([...e.dataTransfer.items || []].some(i => i.kind === "file")) e.preventDefault(); });
  $("#sng").addEventListener("drop", async e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if(!f) return; if(f.size > SING_MAX_BYTES || !/\.txt$/i.test(f.name)){ flash("Drop an UltraStar .txt chart"); return; } singLoad(await f.text()); });
}
