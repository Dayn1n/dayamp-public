"use strict";
/* DayAmp Sing Studio: Stage Performers (P1-P4), DayBand Co-op (Sing + StepMania),
 * Quick Chart Builder (LRCLIB / Hum & Tap), Encore Scorecard Poster, Party Requests
 * Queue + Crowd Hype FX, and Two-Tier Retro DayLine Switchboard.
 */
const SING_PERF_KEY = "ra_sngperf_v1";
const SING_PERF_DEFAULTS = [
  { slot:1, kind:"mugen", id:"demo:synth_striker", scale:1, xPct:0.06, flip:false },
  { slot:2, kind:"mugen", id:"demo:beat_breaker", scale:1, xPct:0.94, flip:true },
  { slot:3, kind:"none", id:"", scale:1, xPct:0.18, flip:false },
  { slot:4, kind:"none", id:"", scale:1, xPct:0.82, flip:true }
];
const singPerfPhotoCache = new Map();
let singPerfCastReqAt = 0;

function singStudioEsc(v){
  return String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
}
function singStudioClamp(v, lo, hi, fb){
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : fb;
}
function singSanitizePerformers(raw, opts = {}){
  const src = Array.isArray(raw) ? raw : [];
  const demoIds = new Set(typeof MUGEN_DEMO_CHARS !== "undefined" && Array.isArray(MUGEN_DEMO_CHARS)
    ? MUGEN_DEMO_CHARS.map(c => "demo:" + c.id)
    : ["demo:synth_striker", "demo:beat_breaker"]);
  const charList = Array.isArray(opts.charList) ? opts.charList : (typeof mgb === "object" && Array.isArray(mgb?.charList) ? mgb.charList : []);
  const savedSet = new Set(charList.filter(x => typeof x === "string" && x !== "__proto__" && x !== "constructor" && x !== "prototype"));
  const urls = Array.isArray(opts.photoUrls) ? opts.photoUrls : (typeof ph === "object" && Array.isArray(ph?.urls) ? ph.urls : []);
  return SING_PERF_DEFAULTS.map((def, idx) => {
    const row = src[idx] && typeof src[idx] === "object" && !Array.isArray(src[idx]) ? src[idx] : {};
    const slot = idx + 1;
    const rawKind = typeof row.kind === "string" ? row.kind : def.kind;
    let kind = rawKind === "none" || rawKind === "mugen" || rawKind === "photo" ? rawKind : def.kind;
    let id = typeof row.id === "string" ? row.id.replace(/[\x00-\x1f\x7f]/g, "").slice(0, 128) : def.id;
    if(id === "__proto__" || id === "constructor" || id === "prototype") id = "";
    if(kind === "mugen"){
      if(!demoIds.has(id) && !savedSet.has(id)) id = slot === 2 ? "demo:beat_breaker" : "demo:synth_striker";
    }else if(kind === "photo"){
      const pi = /^\d+$/.test(id) ? Number(id) : urls.indexOf(id);
      if(urls.length && (!Number.isInteger(pi) || pi < 0 || pi >= urls.length)) id = "0";
      else if(Number.isInteger(pi) && pi >= 0) id = String(pi);
      else if(!/^https?:|^blob:|^data:image\//.test(id)) id = "";
    }else{
      id = "";
    }
    return {
      slot,
      kind,
      id,
      scale:singStudioClamp(row.scale, 0.6, 1.5, def.scale),
      xPct:def.xPct,
      flip:typeof row.flip === "boolean" ? row.flip : def.flip
    };
  });
}
function singGetPerformers(){
  const raw = typeof LS === "object" && LS?.get ? LS.get(SING_PERF_KEY) : null;
  return singSanitizePerformers(raw);
}
function singSavePerformers(list){
  const clean = singSanitizePerformers(list);
  if(typeof LS === "object" && LS?.set) LS.set(SING_PERF_KEY, clean);
  return clean;
}
function singPerformerPhotoImg(url){
  if(!url || typeof Image !== "function") return null;
  let img = singPerfPhotoCache.get(url);
  if(!img){
    img = new Image();
    img.decoding = "async";
    img.src = url;
    singPerfPhotoCache.set(url, img);
    if(singPerfPhotoCache.size > 24){
      const first = singPerfPhotoCache.keys().next().value;
      if(first) singPerfPhotoCache.delete(first);
    }
  }
  return img;
}
function singDrawPerformerAvatar(g, x, y, r, slot, perf, T0, label){
  const pal = typeof SING_PALETTES !== "undefined" ? (SING_PALETTES[slot] || SING_PALETTES[1]) : ["#5ef2ff", "#ffd166"];
  const col = pal[0] || T0.accSafe || "#5ef2ff";
  const urls = typeof ph === "object" && Array.isArray(ph?.urls) ? ph.urls : [];
  const pIdx = /^\d+$/.test(perf.id) ? Number(perf.id) : -1;
  const pUrl = pIdx >= 0 && urls[pIdx] ? urls[pIdx] : (/^(https?:|blob:|data:image\/)/.test(perf.id) ? perf.id : "");
  const img = pUrl ? singPerformerPhotoImg(pUrl) : null;
  g.save();
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI*2);
  g.fillStyle = "rgba(10,14,26,.82)";
  g.fill();
  if(img && img.complete && img.naturalWidth > 0){
    g.save();
    g.clip();
    const s = Math.max((r*2)/img.naturalWidth, (r*2)/img.naturalHeight);
    g.drawImage(img, x - img.naturalWidth*s/2, y - img.naturalHeight*s/2, img.naturalWidth*s, img.naturalHeight*s);
    g.restore();
  }else{
    g.fillStyle = col;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = "bold " + Math.max(10, Math.round(r*0.65)) + "px Consolas,monospace";
    g.fillText("P" + slot, x, y);
  }
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI*2);
  g.lineWidth = Math.max(2, r*0.1);
  g.strokeStyle = col;
  g.stroke();
  if(label){
    g.fillStyle = "rgba(8,11,22,.86)";
    g.font = "bold " + Math.max(8, Math.round(r*0.36)) + "px Consolas,monospace";
    const tw = g.measureText ? g.measureText(label).width : label.length*6;
    const pw = tw + 10, phh = Math.max(12, r*0.48);
    g.fillRect(x - pw/2, y + r - phh*0.4, pw, phh);
    g.fillStyle = col;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(label, x, y + r + phh*0.1);
  }
  g.restore();
}
function singDrawPerformers(g, W, H, dpr, now, beatN, mood, th, pad = 12*dpr){
  if(typeof singStyle === "function" && singStyle() === "purist") return 0;
  const T0 = th || (typeof singTheme === "function" ? singTheme(null, true) : { accSafe:"#5ef2ff", fg:"#f2f7ff" });
  const list = singGetPerformers();
  const isCalm = typeof calm === "boolean" && calm;
  const bounce = isCalm ? 0 : Math.abs(Math.sin((beatN || 0)*Math.PI))*4*dpr;
  const narrow = W < 560*dpr;
  const activeSet = new Set(typeof singActiveSlots === "function" ? singActiveSlots() : [1]);
  const slotsToDraw = list.filter(p => p.kind !== "none" && (!narrow || p.slot <= 2 || activeSet.has(p.slot)));
  if(!slotsToDraw.length) return 0;

  let stepped = false;
  let customSynced = false;
  if(typeof mgb === "object" && mgb){
    const hasMugen = slotsToDraw.some(p => p.kind === "mugen");
    if(hasMugen && !mgb.lib && typeof mugenEnsureCast === "function" && now - singPerfCastReqAt > 1500){
      singPerfCastReqAt = now;
      mugenEnsureCast().catch(() => {});
    }
    if(hasMugen && mgb.lib && typeof mgb.lib.stepChars === "function"){
      mgb.lib.stepChars(now, { bass:typeof bass === "number" ? bass : 0, playing:true, bpm:112 });
      stepped = true;
    }
  }
  let drawn = 0;
  const compactBand = !!(sng?.stage && sng?.band);
  const bnc = compactBand ? bounce*0.45 : bounce;
  const edgeX = compactBand ? (W >= 640*dpr ? Math.max(26*dpr, pad*0.46) : Math.max(22*dpr, pad*0.75)) : (pad + 42*dpr);
  const innerX = compactBand ? edgeX + 44*dpr : (pad + 114*dpr);
  const cornerX = slot => slot === 1 ? edgeX : slot === 2 ? W - edgeX : slot === 3 ? innerX : W - innerX;
  const baseH = compactBand ? Math.min(58, Math.max(38, (H/dpr)*0.18)) : (sng?.stage ? 104 : 76);
  for(const p of slotsToDraw){
    const fx = narrow && p.slot > 2 ? cornerX(p.slot % 2 ? 1 : 2) : cornerX(p.slot);
    const fy = H - (compactBand ? 10*dpr : 24*dpr) - (p.slot > 2 ? (compactBand ? 4*dpr : 8*dpr) : 0) - bnc;
    const sc = compactBand ? Math.min(1.05, p.scale) : p.scale;
    const h = Math.round(baseH*sc*dpr);
    if(p.kind === "mugen"){
      const castSlot = p.id === "demo:beat_breaker" ? 1 : p.id === "demo:synth_striker" ? 0 : (p.slot % 2 === 1 ? 0 : 1);
      if(!customSynced && typeof mgb === "object" && Array.isArray(mgb?.cast) && mgb.cast[castSlot] && mgb.cast[castSlot].id !== p.id && typeof LS === "object" && LS?.get?.(SING_PERF_KEY)){
        mgb.cast[castSlot] = Object.assign({}, mgb.cast[castSlot], { id:p.id, enabled:true });
        customSynced = true;
        if(typeof mugenSyncCast === "function") mugenSyncCast().catch(() => {});
      }
      if(stepped && typeof mugenDrawStandaloneChar === "function"){
        const res = mugenDrawStandaloneChar(castSlot, g, fx, fy, h, { flip:p.flip, now, dpr, callout:p.slot === 1 && mood === "cool" });
        if(res && res.ok && !res.blank){ drawn++; continue; }
      }
      singDrawPerformerAvatar(g, fx, fy - h*0.36, Math.max(16*dpr, h*0.28), p.slot, p, T0, "P" + p.slot);
      drawn++;
    }else if(p.kind === "photo"){
      singDrawPerformerAvatar(g, fx, fy - h*0.36, Math.max(18*dpr, h*0.3), p.slot, p, T0, "P" + p.slot);
      drawn++;
    }
  }
  return drawn;
}
function singPerformerOpen(){
  if(typeof document === "undefined" || !$("#setup")) return;
  if(typeof resetBonusCleanup === "function") resetBonusCleanup(null);
  $("#setup .h").textContent = "Sing Stage Performers (P1-P4)";
  const cur = singGetPerformers();
  const demoChars = typeof MUGEN_DEMO_CHARS !== "undefined" ? MUGEN_DEMO_CHARS : [
    { id:"synth_striker", name:"Kairo-95 (Synth Striker)" },
    { id:"beat_breaker", name:"Nova-808 (Beat Breaker)" }
  ];
  const savedChars = typeof mgb === "object" && Array.isArray(mgb?.charList) ? mgb.charList : [];
  const photos = typeof ph === "object" && Array.isArray(ph?.urls) ? ph.urls : [];
  const optsFor = row => {
    const val = row.kind === "none" ? "none:" : row.kind + ":" + row.id;
    const items = [["none:", "None (Hidden)"]];
    for(const dc of demoChars) items.push(["mugen:demo:" + dc.id, "M.U.G.E.N. · " + dc.name]);
    for(const sc of savedChars) items.push(["mugen:" + sc, "M.U.G.E.N. · " + sc]);
    for(let i = 0; i < Math.min(24, photos.length); i++) items.push(["photo:" + i, "Scrapbook Frame #" + (i + 1)]);
    return items.map(([v, lbl]) => `<option value="${singStudioEsc(v)}"${v === val ? " selected" : ""}>${singStudioEsc(lbl)}</option>`).join("");
  };
  $("#setupBody").innerHTML = `<div class="sng_st_wrap">
    <div class="sng_st_card"><div class="sng_st_sub">Pick built-in M.U.G.E.N. sprites, imported characters, or Scrapbook photo avatars for P1-P4 in Stage Default mode. Purist UltraStar hides performers automatically.</div>
      <canvas id="sng_perf_prev" width="380" height="146" style="width:100%;max-width:380px;height:146px;display:block;margin:8px auto;border-radius:6px;background:#0a0f1f"></canvas>
    </div>
    <div class="sng_perf_grid">${cur.map(p => `<div class="sng_st_card">
      <div class="sng_st_row"><b>P${p.slot}</b>
        <select id="sp_sel_${p.slot}">${optsFor(p)}</select>
        <label class="sng_scale_lbl">Scale <input id="sp_sc_${p.slot}" type="range" min="0.6" max="1.5" step="0.1" value="${p.scale}" style="width:78px"></label>
      </div>
    </div>`).join("")}</div>
    <div class="sng_st_row"><button id="sp_save" class="sng_pri">Save Performers</button><button id="sp_reset">Reset Defaults</button>${typeof photoShow === "function" ? '<button id="sp_scrap">Add Scrapbook Photos…</button>' : ""}<button id="cl">Close</button></div>
  </div>`;

  const draft = cur.map(p => ({ ...p }));
  const paintPrev = () => {
    const cv = $("#sng_perf_prev");
    if(!cv || !cv.getContext) return;
    const g = cv.getContext("2d");
    const W = cv.width, H = cv.height;
    g.fillStyle = "#0b1122";
    g.fillRect(0, 0, W, H);
    g.strokeStyle = "rgba(94,242,255,.25)";
    g.strokeRect(1, 1, W - 2, H - 2);
    draft.forEach((p, idx) => {
      const cx = 48 + idx*94, cy = H*0.52;
      if(p.kind === "none"){
        g.fillStyle = "rgba(255,255,255,.25)";
        g.font = "11px Consolas,monospace";
        g.textAlign = "center";
        g.fillText("P" + p.slot + " OFF", cx, cy);
      }else{
        singDrawPerformerAvatar(g, cx, cy, 24*p.scale, p.slot, p, { accSafe:"#5ef2ff" }, "P" + p.slot);
      }
    });
  };
  for(const p of draft){
    const sel = $("#sp_sel_" + p.slot), sc = $("#sp_sc_" + p.slot);
    if(sel) sel.onchange = () => {
      const [k, ...rest] = sel.value.split(":");
      p.kind = k === "mugen" || k === "photo" ? k : "none";
      p.id = rest.join(":");
      paintPrev();
    };
    if(sc) sc.oninput = () => { p.scale = singStudioClamp(sc.value, 0.6, 1.5, 1); paintPrev(); };
  }
  paintPrev();
  $("#sp_save").onclick = () => {
    singSavePerformers(draft);
    if(typeof flash === "function") flash("Stage Performers saved!", true);
    $("#setup").classList.remove("show");
  };
  $("#sp_reset").onclick = () => {
    singSavePerformers(SING_PERF_DEFAULTS);
    if(typeof flash === "function") flash("Stage Performers reset to defaults");
    singPerformerOpen();
  };
  if($("#sp_scrap")) $("#sp_scrap").onclick = () => { $("#setup").classList.remove("show"); photoShow(true); };
  $("#cl").onclick = () => $("#setup").classList.remove("show");
  $("#setup").classList.add("show");
}

/* ---- DayBand Co-op (Sing Stage top 38% + StepMania bottom 62% with shared Encore Drive) ---- */
function dayBandOn(){ return typeof sng === "object" && !!(sng && sng.band && sng.stage); }
function dayBandSummary(){
  const vocPts = typeof sng === "object" && sng?.game ? Math.round(sng.game.stagePoints || 0) : 0;
  const vocSc = typeof sng === "object" && sng?.live ? Math.round(sng.live.score || 0) : 0;
  const stepPts = typeof sp === "object" && sp ? Math.max(0, Math.round((sp.pts || 0)*25)) : 0;
  const sPct = typeof stepPct === "function" && typeof sp === "object" && sp.n ? stepPct(sp) : 100;
  const sGrade = typeof stepGrade === "function" && typeof sp === "object" && sp.n ? stepGrade(sp) : "—";
  const G = typeof sng === "object" ? sng?.game : null;
  return {
    bandPoints:vocPts + vocSc + stepPts,
    vocalScore:vocSc,
    vocalStagePts:vocPts,
    stepPct:sPct,
    stepGrade:sGrade,
    stepCombo:typeof sp === "object" ? (sp.combo || 0) : 0,
    drive:G ? Math.round(G.drive || 0) : 0,
    driveOn:!!(G && G.driveOn)
  };
}
function dayBandOnStepHit(k, combo){
  if(!dayBandOn() || typeof sng !== "object" || !sng) return false;
  const G = sng.game ||= (typeof singGameNew === "function" ? singGameNew() : { drive:0, driveOn:false, driveUntil:0, driveCount:0 });
  const delta = k === 0 ? 4 : k === 1 ? 3 : k === 2 ? 1.8 : 0;
  if(!delta) return false;
  const bonus = combo > 0 && combo % 25 === 0 ? 8 : 0;
  G.drive = Math.min(100, Math.max(0, (G.drive || 0) + delta + bonus));
  const purist = typeof singStyle === "function" && singStyle() === "purist";
  if(!purist && !G.driveOn && G.drive >= 100 && typeof singTriggerDrive === "function"){
    singTriggerDrive();
  }
  if(typeof singStageBarSync === "function") singStageBarSync();
  return true;
}
function setDayBand(v){
  if(typeof sng !== "object" || !sng) return false;
  const on = !!v;
  if(on){
    if(typeof stage !== "undefined" && stage && typeof setStage === "function") setStage(false);
    if(!sng.stage && typeof setSingStage === "function") setSingStage(true);
    sng.band = true;
    if(typeof document !== "undefined"){
      document.body?.classList?.add?.("dayband");
      if($("#stpcv") && $("#wall")) $("#wall").append($("#stpcv"));
    }
    const uri = typeof S === "object" ? S.track?.uri : "";
    if(uri && typeof simLoadFor === "function") try{ simLoadFor(uri); }catch{}
    if(typeof sp === "object" && !sp.play && typeof stepPlay === "function") stepPlay(true);
    if(typeof vis === "object" && vis.stp && typeof showWin === "function") showWin("stp", false);
    if(typeof S === "object" && S.track && !sng.chart && !sng.demo && !sng.free && typeof singFreeStart === "function"){
      singFreeStart(true);
    }else if((typeof S !== "object" || !S.track) && !sng.chart && !sng.demo && !sng.free && typeof singDemoStart === "function"){
      singDemoStart(0);
    }
    if(typeof singStageBarSync === "function") singStageBarSync();
    if(typeof singStageDiscordSync === "function") singStageDiscordSync(true);
    if(typeof flash === "function") flash("DayBand Co-op active! Sing + DayMania share 2X Encore Drive. Esc exits.", true);
    return true;
  }
  sng.band = false;
  if(typeof document !== "undefined"){
    document.body?.classList?.remove?.("dayband");
    const cv = $("#stpcv"), stpWin = $("#stp"), stat = $("#stpstat");
    if(cv && stpWin && stat && (typeof stage === "undefined" || !stage) && cv.parentElement === $("#wall")){
      stpWin.insertBefore(cv, stat);
    }
  }
  if(typeof sp === "object" && sp.play && typeof stepPlay === "function") stepPlay(false);
  if(typeof singStageBarSync === "function") singStageBarSync();
  if(typeof singStageDiscordSync === "function") singStageDiscordSync(true);
  return false;
}

/* ---- Quick Chart Builder: Pure-JS Vocal DSP + Auto-Audio / Tab-Capture Sync ---- */
function singFft(re, im, inverse){
  const n = re.length;
  if(n <= 1 || (n & (n - 1)) !== 0) return;
  for(let i = 1, j = 0; i < n; i++){
    let bit = n >> 1;
    for(; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if(i < j){
      let t = re[i]; re[i] = re[j]; re[j] = t;
      t = im[i]; im[i] = im[j]; im[j] = t;
    }
  }
  const dir = inverse ? 1 : -1;
  for(let len = 2; len <= n; len <<= 1){
    const ang = dir*2*Math.PI/len, wCos = Math.cos(ang), wSin = Math.sin(ang), half = len >> 1;
    for(let i = 0; i < n; i += len){
      let wr = 1, wi = 0;
      for(let k = 0; k < half; k++){
        const a = i + k, b = a + half;
        const ur = re[a], ui = im[a];
        const vr = re[b]*wr - im[b]*wi, vi = re[b]*wi + im[b]*wr;
        re[a] = ur + vr; im[a] = ui + vi;
        re[b] = ur - vr; im[b] = ui - vi;
        const nw = wr*wCos - wi*wSin;
        wi = wr*wSin + wi*wCos;
        wr = nw;
      }
    }
  }
  if(inverse){
    const inv = 1/n;
    for(let i = 0; i < n; i++){ re[i] *= inv; im[i] *= inv; }
  }
}
function singPrepareDecimatedChannel(buf, totalLen, factor){
  if(factor <= 1){
    const out = new Float32Array(totalLen);
    for(let i = 0; i < totalLen; i++) out[i] = buf[i];
    return out;
  }
  const outLen = Math.floor(totalLen/factor), out = new Float32Array(outLen);
  for(let i = 0; i < outLen; i++) out[i] = 0.5*(buf[i*2] + buf[i*2 + 1]);
  return out;
}
function singSmoothMelodyFrames(frames){
  if(!Array.isArray(frames) || !frames.length) return [];
  const raw = frames.map(f => ({
    t:Number(f?.t) || 0,
    midi:Number.isFinite(+f?.midi) && +f.midi > 0 ? +f.midi : 0,
    clarity:Number(f?.clarity) || 0,
    rms:Number(f?.rms) || 0
  }));
  // 1. Bridge isolated single-frame unvoiced dropouts when neighbors agree within 3 semitones
  for(let i = 1; i < raw.length - 1; i++){
    if(!raw[i].midi && raw[i - 1].midi > 0 && raw[i + 1].midi > 0 && Math.abs(raw[i - 1].midi - raw[i + 1].midi) <= 3){
      raw[i].midi = 0.5*(raw[i - 1].midi + raw[i + 1].midi);
    }
  }
  // 2. 5-frame median smoothing over voiced frames
  const med = raw.map((f, i) => {
    if(!f.midi) return { ...f };
    const win = [];
    for(let k = Math.max(0, i - 2); k <= Math.min(raw.length - 1, i + 2); k++){
      if(raw[k].midi > 0) win.push(raw[k].midi);
    }
    win.sort((a, b) => a - b);
    return { ...f, midi:win.length ? win[win.length >> 1] : f.midi };
  });
  // 3. Octave-continuity folding against running vocal register center
  const voicedAll = med.filter(f => f.midi > 0).map(f => f.midi).sort((a, b) => a - b);
  if(!voicedAll.length) return med;
  let ref = Math.max(48, Math.min(81, voicedAll[voicedAll.length >> 1]));
  for(const f of med){
    if(!f.midi) continue;
    let m = f.midi;
    if(Math.abs(m - ref) >= 9){
      const dn = m - 12, up = m + 12;
      const best = Math.abs(dn - ref) <= Math.abs(up - ref) ? dn : up;
      if(Math.abs(best - ref) <= 5.5) m = best;
    }
    f.midi = m;
    ref = ref*0.72 + m*0.28;
  }
  return med;
}
function singEstimateBpmFromFrames(frames, hopSec = 0.04){
  if(!Array.isArray(frames) || frames.length < 24 || !(hopSec > 0)) return 120;
  const imp = new Float32Array(frames.length);
  let impCount = 0;
  for(let i = 1; i < frames.length; i++){
    const a = frames[i - 1], b = frames[i];
    if((!a.midi && b.midi > 0) || (a.midi > 0 && b.midi > 0 && Math.abs(b.midi - a.midi) >= 0.85) || (b.rms > a.rms*1.55 + 0.008)){
      imp[i] = 1;
      impCount++;
    }
  }
  if(impCount < 3) return 120;
  const lagMin = Math.max(2, Math.round(60/(170*hopSec)));
  const lagMax = Math.min(Math.floor(frames.length/2), Math.round(60/(85*hopSec)));
  if(lagMax <= lagMin) return 120;
  let bestLag = lagMin, bestScore = -1;
  for(let lag = lagMin; lag <= lagMax; lag++){
    let ac0 = 0, ac2 = 0;
    const lim = frames.length - lag;
    for(let i = 0; i < lim; i++) ac0 += imp[i]*imp[i + lag];
    if(lag*2 < frames.length){
      const lim2 = frames.length - lag*2;
      for(let i = 0; i < lim2; i++) ac2 += imp[i]*imp[i + lag*2];
    }
    const sc = ac0 + 0.5*ac2;
    if(sc > bestScore){ bestScore = sc; bestLag = lag; }
  }
  if(bestScore <= 1) return 120;
  return Math.round(singStudioClamp(60/(bestLag*hopSec), 75, 175, 120));
}
function singMakeVocalMask(sr, winLen){
  const mask = new Float32Array(winLen >> 1);
  for(let k = 1; k < mask.length; k++){
    const f = k*sr/winLen;
    if(f < 110 || f > 1250) mask[k] = 0;
    else if(f < 135) mask[k] = (f - 110)/25;
    else if(f > 1050) mask[k] = (1250 - f)/200;
    else mask[k] = 1;
  }
  return mask;
}
function singPrepareExtraction(left, right, sampleRate, opts = {}){
  if(!left || !left.length || !(sampleRate > 0)) return null;
  const maxSec = singStudioClamp(opts.maxSec, 5, 360, 240);
  const rawTotal = Math.min(left.length, Math.floor(maxSec*sampleRate));
  const dec = sampleRate >= 40000 ? 2 : 1;
  const sr = sampleRate/dec;
  const L = singPrepareDecimatedChannel(left, rawTotal, dec);
  const hasStereo = !!(right && right.length >= rawTotal);
  const R = hasStereo ? singPrepareDecimatedChannel(right, rawTotal, dec) : null;
  const winLen = sr >= 16000 ? 1024 : 512;
  const hopSec = singStudioClamp(opts.hopSec, 0.02, 0.08, 0.04);
  const hop = Math.max(128, Math.round(sr*hopSec));
  if(L.length < winLen) return null;
  const winFn = new Float32Array(winLen);
  const edge = Math.max(16, Math.floor(winLen*0.125));
  for(let i = 0; i < winLen; i++){
    if(i < edge) winFn[i] = 0.5*(1 - Math.cos(Math.PI*i/edge));
    else if(i >= winLen - edge) winFn[i] = 0.5*(1 - Math.cos(Math.PI*(winLen - 1 - i)/edge));
    else winFn[i] = 1;
  }
  return {
    sr, L, R, hasStereo, winLen, hop, hopSec, winFn,
    bpMask:singMakeVocalMask(sr, winLen),
    durSec:L.length/sr,
    reL:new Float64Array(winLen), imL:new Float64Array(winLen),
    reR:new Float64Array(winLen), imR:new Float64Array(winLen),
    reOut:new Float64Array(winLen), imOut:new Float64Array(winLen),
    pcmOut:new Float32Array(winLen)
  };
}
function singAnalyzeWindow(ctx, start){
  const { sr, L, R, hasStereo, winLen, winFn, bpMask, reL, imL, reR, imR, reOut, imOut, pcmOut } = ctx;
  const half = winLen >> 1;
  const yinFn = typeof singYin === "function" ? singYin : null;
  if(!yinFn) return { t:start/sr, midi:0, clarity:0, rms:0 };
  for(let i = 0; i < winLen; i++){ reL[i] = L[start + i]*winFn[i]; imL[i] = 0; }
  singFft(reL, imL, false);
  reOut[0] = 0; imOut[0] = 0; reOut[half] = 0; imOut[half] = 0;
  if(hasStereo){
    for(let i = 0; i < winLen; i++){ reR[i] = R[start + i]*winFn[i]; imR[i] = 0; }
    singFft(reR, imR, false);
    for(let k = 1; k < half; k++){
      const bp = bpMask[k];
      if(!bp){ reOut[k] = imOut[k] = reOut[winLen - k] = imOut[winLen - k] = 0; continue; }
      const mr = 0.5*(reL[k] + reR[k]), mi = 0.5*(imL[k] + imR[k]);
      const srRe = 0.5*(reL[k] - reR[k]), srIm = 0.5*(imL[k] - imR[k]);
      const mMag = Math.hypot(mr, mi), sMag = Math.hypot(srRe, srIm);
      const cw = mMag > 1e-9 ? Math.max(0, 1 - 1.15*(sMag/mMag)) : 0;
      const w = cw*cw*bp;
      reOut[k] = mr*w; imOut[k] = mi*w;
      reOut[winLen - k] = reOut[k]; imOut[winLen - k] = -imOut[k];
    }
  }else{
    for(let k = 1; k < half; k++){
      const bp = bpMask[k];
      reOut[k] = reL[k]*bp; imOut[k] = imL[k]*bp;
      reOut[winLen - k] = reOut[k]; imOut[winLen - k] = -imOut[k];
    }
  }
  singFft(reOut, imOut, true);
  for(let i = 0; i < winLen; i++) pcmOut[i] = reOut[i];
  const res = yinFn(pcmOut, sr, 0.006, 110, 1050, 0.18);
  const midi = res.hz && res.clarity >= 0.65 && typeof hzMidi === "function" ? hzMidi(res.hz) : 0;
  return { t:start/sr, midi, clarity:res.clarity || 0, rms:res.rms || 0 };
}
function singFinalizeExtraction(raw, ctx){
  const frames = singSmoothMelodyFrames(raw);
  const bpm = singEstimateBpmFromFrames(frames, ctx.hopSec);
  const voicedCount = frames.reduce((a, f) => a + (f.midi > 0 ? 1 : 0), 0);
  return { frames, bpm, voicedCount, durSec:ctx.durSec };
}
function singExtractVocalFrames(left, right, sampleRate, opts = {}){
  const ctx = singPrepareExtraction(left, right, sampleRate, opts);
  if(!ctx) return { frames:[], bpm:120, voicedCount:0, durSec:0 };
  const raw = [];
  for(let start = 0; start + ctx.winLen <= ctx.L.length; start += ctx.hop){
    raw.push(singAnalyzeWindow(ctx, start));
  }
  return singFinalizeExtraction(raw, ctx);
}
async function singExtractVocalFramesAsync(left, right, sampleRate, opts = {}){
  const ctx = singPrepareExtraction(left, right, sampleRate, opts);
  if(!ctx) return { frames:[], bpm:120, voicedCount:0, durSec:0 };
  const raw = [];
  const totalWins = Math.max(1, Math.floor((ctx.L.length - ctx.winLen)/ctx.hop) + 1);
  let count = 0;
  for(let start = 0; start + ctx.winLen <= ctx.L.length; start += ctx.hop){
    raw.push(singAnalyzeWindow(ctx, start));
    count++;
    if(count % 120 === 0){
      if(typeof opts.onProgress === "function") opts.onProgress(Math.min(0.95, count/totalWins));
      await new Promise(r => setTimeout(r, 0));
    }
  }
  if(typeof opts.onProgress === "function") opts.onProgress(1);
  return singFinalizeExtraction(raw, ctx);
}
async function singAutoChartFromFile(file, opts = {}){
  if(!file) throw new Error("No audio file selected");
  if(Number(file.size) > 30*1024*1024) throw new Error("Audio file exceeds 30 MB limit for in-browser extraction");
  if(typeof initAudio === "function") try{ initAudio(); }catch{}
  const existing = typeof ac === "object" && ac && typeof ac.decodeAudioData === "function" ? ac : null;
  const tmpCtx = existing ? null
    : (typeof AudioContext === "function" ? new AudioContext() : (typeof webkitAudioContext === "function" ? new webkitAudioContext() : null));
  const Ctx = existing || tmpCtx;
  if(!Ctx || typeof Ctx.decodeAudioData !== "function") throw new Error("WebAudio decoder unavailable");
  let ab;
  try{ ab = await Ctx.decodeAudioData(await file.arrayBuffer()); }
  catch{ throw new Error("Could not decode audio file (corrupt or unsupported format)"); }
  finally{ if(tmpCtx && typeof tmpCtx.close === "function") tmpCtx.close().catch(() => {}); }
  const left = ab.getChannelData(0);
  const right = ab.numberOfChannels >= 2 ? ab.getChannelData(1) : null;
  return singExtractVocalFramesAsync(left, right, ab.sampleRate, opts);
}
function singSegmentAudioNotes(frames, beatDur, gapSec, octShift, offSec, lyricWords){
  const notes = [], lines = [0];
  if(!Array.isArray(frames) || !frames.length) return { notes, lines, hasLyrics:false };
  const runs = [];
  let cur = null;
  const flushRun = () => {
    if(!cur) return;
    const dur = cur.end - cur.start;
    if(dur >= 0.09 && cur.midis.length){
      cur.midis.sort((a, b) => a - b);
      runs.push({ t:cur.start, d:dur, m:cur.midis[cur.midis.length >> 1] });
    }
    cur = null;
  };
  for(const f of frames){
    const ft = f.t - offSec;
    if(!(f.midi > 0)){
      if(cur && ft - cur.end > 0.08) flushRun();
      continue;
    }
    if(!cur){
      cur = { start:ft, end:ft + 0.04, midis:[f.midi], ref:f.midi };
    }else if(ft - cur.end <= 0.08 && Math.abs(f.midi - cur.ref) <= 1.4){
      cur.end = ft + 0.04;
      cur.midis.push(f.midi);
      cur.ref = cur.ref*0.7 + f.midi*0.3;
    }else{
      flushRun();
      cur = { start:ft, end:ft + 0.04, midis:[f.midi], ref:f.midi };
    }
  }
  flushRun();
  let wi = 0, relBeat = 0, lineCount = 0, lineStartT = runs[0]?.t || 0;
  for(let i = 0; i < runs.length && notes.length < 4000; i++){
    const r = runs[i], prev = runs[i - 1];
    if(i > 0 && ((prev && r.t - (prev.t + prev.d) >= 0.55) || lineCount >= 10 || (r.t - lineStartT >= 6))){
      lines.push(notes.length);
      lineCount = 0;
      lineStartT = r.t;
    }
    const bStart = Math.max(relBeat, Math.round((r.t - gapSec)/beatDur));
    const len = Math.max(1, Math.min(24, Math.round(r.d/beatDur)));
    const m = Math.max(40, Math.min(88, Math.round(r.m + octShift)));
    const nt = { t:gapSec + bStart*beatDur, d:len*beatDur, m, k:"n", b:bStart, len };
    if(Array.isArray(lyricWords) && wi < lyricWords.length){
      nt.s = lyricWords[wi++] + (wi < lyricWords.length ? " " : "");
    }
    notes.push(nt);
    relBeat = bStart + len;
    lineCount++;
  }
  return { notes, lines, hasLyrics:!!(Array.isArray(lyricWords) && wi > 0) };
}
function singBuildChartFromLrc(text, opts = {}){
  const bpm = singStudioClamp(opts.bpm, 60, 260, 120);
  const title = String(opts.title || (typeof S === "object" ? S.track?.name : "") || "Custom Track").replace(/[\r\n]/g, " ").trim().slice(0, 60) || "Custom Track";
  const artist = String(opts.artist || (typeof S === "object" ? S.track?.artists : "") || "DayAmp").replace(/[\r\n]/g, " ").trim().slice(0, 60) || "DayAmp";
  const durSec = singStudioClamp(opts.durSec, 15, 600, typeof S === "object" && S.dur > 1000 ? S.dur/1000 : 120);
  const octShift = singStudioClamp(Math.round(Number(opts.octaveShift) || 0), -24, 24, 0);
  const offSec = singStudioClamp(Number(opts.syncOffsetSec) || 0, -5, 5, 0);
  const frames = Array.isArray(opts.frames) ? opts.frames.filter(x => x && Number.isFinite(+x.t)) : [];
  const voicedFrames = frames.filter(f => f.midi > 0);
  const taps = Array.isArray(opts.taps) ? opts.taps.filter(x => x && Number.isFinite(+x.t) && +x.t >= 0).sort((a, b) => a.t - b.t) : [];
  const beatDur = 60/(bpm*4);
  const phrases = [];
  const rawLines = String(text || "").split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  let hasTs = false;
  for(const row of rawLines){
    const m = /^\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\](.*)$/.exec(row);
    if(m){
      hasTs = true;
      const frac = m[3] ? Number("0." + m[3]) : 0;
      const t = Number(m[1])*60 + Number(m[2]) + frac;
      const clean = m[4].trim();
      if(clean) phrases.push({ t, text:clean });
    }else if(!hasTs){
      const clean = row.replace(/^\[[^\]]+\]\s*/, "").trim();
      if(clean) phrases.push({ t:NaN, text:clean });
    }
  }
  if(!hasTs && voicedFrames.length >= 2){
    const firstT = Math.max(0, voicedFrames[0].t - offSec);
    const gapSec = Math.max(0, Math.round(firstT/beatDur)*beatDur);
    const plainWords = phrases.length ? phrases.flatMap(p => p.text.split(/\s+/).filter(Boolean)) : null;
    const seg = singSegmentAudioNotes(frames, beatDur, gapSec, octShift, offSec, plainWords);
    if(seg.notes.length){
      return { title, artist, bpm, gap:gapSec, ended:true, notes:seg.notes, lines:seg.lines, hasLyrics:seg.hasLyrics, source:"audio" };
    }
  }
  if(!phrases.length && taps.length){
    for(let i = 0; i < taps.length; i++) phrases.push({ t:taps[i].t, text:"la", m:taps[i].m });
  }
  if(!phrases.length) phrases.push({ t:2, text:"Sing along with me" }, { t:6, text:"Feel the DayAmp beat" });
  const medIn = (t0, t1, fb) => {
    const arr = [];
    for(const f of voicedFrames){
      const ft = f.t - offSec;
      if(ft >= t0 && ft <= t1) arr.push(f.midi);
    }
    if(!arr.length) return fb;
    arr.sort((a, b) => a - b);
    return Math.max(40, Math.min(88, Math.round(arr[arr.length >> 1] + octShift)));
  };
  const contour = [0, 2, 4, 7, 5, 4, 2, 0];
  const notes = [], lines = [0];
  const firstStart = Math.max(0, (Number.isFinite(phrases[0].t) ? phrases[0].t : 2));
  const cursorBeat = Math.max(0, Math.round(firstStart/beatDur));
  const gapSec = Math.round(cursorBeat*beatDur*1000)/1000;
  let relBeat = 0, tapIdx = 0, usedAudio = false;
  for(let pi = 0; pi < phrases.length; pi++){
    const phRow = phrases[pi];
    const startSec = Math.max(0, Number.isFinite(phRow.t) ? phRow.t : (gapSec + pi*((durSec - gapSec)/Math.max(1, phrases.length))));
    const nextSec = pi + 1 < phrases.length && Number.isFinite(phrases[pi + 1].t) ? phrases[pi + 1].t : startSec + 3.2;
    const words = phRow.text.split(/\s+/).filter(Boolean);
    const segCount = Math.max(1, words.length);
    let wStart = startSec, wEnd = Math.max(startSec + 0.5, nextSec - 0.15);
    const phVoiced = [];
    for(const f of voicedFrames){
      const ft = f.t - offSec;
      if(ft >= startSec - 0.15 && ft <= wEnd + 0.05) phVoiced.push({ t:ft, midi:f.midi });
    }
    let phMed = NaN;
    if(phVoiced.length >= 2){
      wStart = Math.max(startSec - 0.08, phVoiced[0].t);
      wEnd = Math.max(wStart + segCount*beatDur*1.2, Math.min(wEnd + 0.05, phVoiced[phVoiced.length - 1].t + 0.12));
      const sortedPh = phVoiced.map(v => v.midi).sort((a, b) => a - b);
      phMed = Math.max(40, Math.min(88, Math.round(sortedPh[sortedPh.length >> 1] + octShift)));
      usedAudio = true;
    }
    const availBeats = Math.max(segCount*2, Math.min(48, Math.round((wEnd - wStart)/beatDur)));
    let bStart = Math.max(relBeat, Math.round((wStart - gapSec)/beatDur));
    if(notes.length && lines[lines.length - 1] !== notes.length) lines.push(notes.length);
    const perWord = Math.max(1, Math.floor(availBeats/segCount));
    for(let wi = 0; wi < words.length; wi++){
      const wTxt = words[wi] + (wi < words.length - 1 ? " " : "");
      const wt0 = gapSec + bStart*beatDur;
      const len = Math.max(1, Math.min(12, perWord - (wi === words.length - 1 ? 0 : 1) || 1));
      const wt1 = wt0 + len*beatDur;
      let midi = Number.isFinite(phMed) ? medIn(wt0 - 0.04, wt1 + 0.04, phMed)
        : Math.max(40, Math.min(88, Math.round((Number.isFinite(phRow.m) ? phRow.m : 60 + contour[(pi + wi) % contour.length]) + octShift)));
      if(!Number.isFinite(phMed) && taps.length){
        while(tapIdx < taps.length && taps[tapIdx].t < wt0 - 0.15) tapIdx++;
        if(tapIdx < taps.length && Number.isFinite(taps[tapIdx].m)){
          midi = Math.max(40, Math.min(88, Math.round(taps[tapIdx].m + octShift)));
        }
      }
      notes.push({ t:wt0, d:len*beatDur, m:midi, k:pi % 4 === 3 && wi === words.length - 1 ? "g" : "n", s:wTxt, b:bStart, len });
      bStart += Math.max(len, perWord);
    }
    relBeat = bStart + 1;
  }
  return { title, artist, bpm, gap:gapSec, ended:true, notes, lines, hasLyrics:true, source:usedAudio ? "audio" : (taps.length ? "tap" : "contour") };
}
function singFormatUltraStarTxt(c){
  if(!c || !Array.isArray(c.notes) || !c.notes.length) return "";
  const bpm = c.bpm > 0 ? Math.round(c.bpm*100)/100 : 120;
  const beatDur = 60/(bpm*4);
  const gapSec = Number.isFinite(c.gap) ? c.gap : 0;
  const out = [
    "#TITLE:" + (c.title || "DayAmp Chart"),
    "#ARTIST:" + (c.artist || "DayAmp"),
    "#BPM:" + bpm,
    "#GAP:" + Math.round(gapSec*1000)
  ];
  const lineSet = new Set(Array.isArray(c.lines) ? c.lines.slice(1) : []);
  let prevEnd = 0;
  for(let i = 0; i < c.notes.length; i++){
    const n = c.notes[i];
    if(lineSet.has(i)){
      const brk = Math.max(prevEnd, Number.isInteger(n.b) ? n.b : Math.round((n.t - gapSec)/beatDur));
      out.push("- " + brk);
    }
    const b0 = Math.max(prevEnd, Number.isInteger(n.b) ? n.b : Math.round((n.t - gapSec)/beatDur));
    const len = Math.max(1, Number.isInteger(n.len) ? n.len : Math.round(n.d/beatDur));
    const pitch = Math.round(n.m) - 60;
    const prefix = { n:":", g:"*", f:"F", r:"R", R:"G" }[n.k] || ":";
    const syl = typeof n.s === "string" ? n.s : "";
    out.push(prefix + " " + b0 + " " + len + " " + pitch + " " + syl);
    prevEnd = b0 + len;
  }
  out.push("E");
  return out.join("\n");
}
function singChartBuilderOpen(){
  if(typeof document === "undefined" || !$("#setup")) return;
  const tr = typeof S === "object" ? S.track : null;
  const SAMPLE_LRC = "[00:02.00] Light up the stage tonight\n[00:05.50] Sing every word out loud\n[00:09.00] Encore Drive ready to glow";
  const hasRealLrc = () => !!(typeof lyr === "object" && lyr && lyr.synced && Array.isArray(lyr.lines) && lyr.lines.length && (!tr?.uri || lyrFor === tr.uri));
  const readSyncedLrc = () => hasRealLrc()
    ? lyr.lines.map(l => {
      const s = Math.max(0, (l.t || 0)/1000), mm = String(Math.floor(s/60)).padStart(2, "0"), ss = (s % 60).toFixed(2).padStart(5, "0");
      return `[${mm}:${ss}] ${l.text || ""}`.trim();
    }).filter(Boolean).join("\n")
    : SAMPLE_LRC;
  const bpmGuess = typeof lockedBpm === "number" && lockedBpm > 40 ? Math.round(lockedBpm) : 120;
  const localFile = typeof loc === "object" && loc?.on && loc.q?.[loc.i]?.file && !loc.q[loc.i].isMidi ? loc.q[loc.i].file : null;
  const state = { frames:[], taps:[], octShift:0, offSec:0, listening:false, lrcEdited:false, tapT0:performance.now(), timer:0, nodes:[] };

  const stopListen = quiet => {
    clearInterval(state.timer); state.timer = 0;
    for(const nd of state.nodes){ try{ nd.disconnect?.(); }catch{} }
    state.nodes.length = 0;
    state.listening = false;
    const tb = $("#scb_tab_listen");
    if(tb){ tb.textContent = "Listen & Auto-Sync (Tab Audio)"; tb.classList.remove("on"); }
    if(!quiet && $("#scb_audio_stat") && state.frames.length){
      const smoothed = singSmoothMelodyFrames(state.frames);
      state.frames = smoothed;
      const vc = smoothed.filter(f => f.midi > 0).length;
      $("#scb_audio_stat").textContent = `Captured ${vc} vocal pitch frames via Tab Audio!`;
      paintPrev();
    }
  };
  const buildCurrent = () => singBuildChartFromLrc($("#scb_lrc")?.value || "", {
    title:$("#scb_title")?.value || tr?.name || "Custom Track",
    artist:$("#scb_art")?.value || tr?.artists || "DayAmp",
    bpm:$("#scb_bpm")?.value || bpmGuess,
    frames:state.frames,
    taps:state.taps,
    octaveShift:state.octShift,
    syncOffsetSec:state.offSec
  });
  const paintPrev = () => {
    const cv = $("#scb_prev");
    if(!cv || !cv.getContext) return;
    const g = cv.getContext("2d"), W = cv.width, H = cv.height;
    const c = buildCurrent();
    g.fillStyle = "#090f20"; g.fillRect(0, 0, W, H);
    const notes = c.notes.slice(0, 36);
    const maxT = Math.max(4, notes.length ? notes[notes.length - 1].t + notes[notes.length - 1].d : 8);
    g.strokeStyle = "rgba(255,255,255,.12)";
    const topPad = 24;
    for(let k = 1; k < 5; k++){ const gy = topPad + (H - topPad - 6)*k/5; g.beginPath(); g.moveTo(8, gy); g.lineTo(W - 8, gy); g.stroke(); }
    for(const n of notes){
      const nx = 8 + (n.t/maxT)*(W - 16), nw = Math.max(5, (n.d/maxT)*(W - 16) - 2);
      const ny = H - 12 - ((n.m - 48)/36)*(H - topPad - 12);
      g.fillStyle = n.k === "g" ? "#ffd166" : c.source === "audio" ? "#5effa8" : "#5ef2ff";
      g.fillRect(nx, Math.max(topPad, Math.min(H - 12, ny)), nw, 7);
    }
    const modeLbl = c.source === "audio" ? "AUDIO SYNC" : c.source === "tap" ? "MANUAL TAP" : "LRCLIB CONTOUR";
    g.fillStyle = c.source === "audio" ? "rgba(94,255,168,.18)" : "rgba(94,242,255,.16)";
    g.fillRect(W - 108, 6, 100, 16);
    g.fillStyle = c.source === "audio" ? "#5effa8" : "#5ef2ff";
    g.font = "bold 9px Consolas,monospace";
    g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(modeLbl, W - 58, 14);
    if($("#scb_stat")) $("#scb_stat").textContent = `${c.notes.length} notes · ${c.lines.length} phrases · ${modeLbl} · Oct ${state.octShift >= 0 ? "+" : ""}${Math.round(state.octShift/12)} · Sync ${state.offSec >= 0 ? "+" : ""}${Math.round(state.offSec*1000)}ms`;
  };
  const clearSampleIfUntouched = () => {
    const lrcEl = $("#scb_lrc");
    if(lrcEl && !state.lrcEdited && !hasRealLrc() && lrcEl.value.trim() === SAMPLE_LRC.trim()) lrcEl.value = "";
  };
  const runAudioFile = async file => {
    const st = $("#scb_audio_stat");
    if(!file) return;
    if(st) st.textContent = "Analyzing vocal band (130–1100 Hz) & center stereo channel…";
    try{
      const res = await singAutoChartFromFile(file, {
        onProgress:p => { if(st) st.textContent = `Extracting vocal melody… ${Math.round(p*100)}%`; }
      });
      state.frames = res.frames;
      if(res.voicedCount) clearSampleIfUntouched();
      if(res.bpm > 60 && $("#scb_bpm")) $("#scb_bpm").value = String(res.bpm);
      if(st) st.textContent = res.voicedCount ? `Extracted ${res.voicedCount} vocal frames (~${res.bpm} BPM) from ${file.name}!` : `No clear vocal melody found in ${file.name} — using LRCLIB contour fallback.`;
      paintPrev();
    }catch(e){
      if(st) st.textContent = "Audio extraction skipped: " + (e?.message || e);
    }
  };
  const startTabListen = async () => {
    if(state.listening){ stopListen(false); return; }
    const st = $("#scb_audio_stat");
    if(typeof srcMode === "string" && srcMode !== "tab" && srcMode !== "file" && srcMode !== "mic" && typeof setSource === "function"){
      if(st) st.textContent = "Requesting Follow Tab Audio permission…";
      try{ await setSource("tab"); }catch{}
    }
    if(typeof ac !== "object" || !ac || typeof vizIn !== "object" || !vizIn || (typeof srcMode === "string" && srcMode === "synth")){
      if(st) st.textContent = "Tab Audio unavailable or cancelled — drop an audio file above or use LRCLIB contour.";
      return;
    }
    try{
      const hp = ac.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 130;
      const lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1100;
      const capAn = ac.createAnalyser(); capAn.fftSize = 2048;
      const buf = new Float32Array(2048);
      vizIn.connect(hp); hp.connect(lp); lp.connect(capAn);
      state.nodes.push(hp, lp, capAn);
      const buckets = new Map();
      state.listening = true;
      const tb = $("#scb_tab_listen");
      if(tb){ tb.textContent = "Stop Auto-Listen (Recording Pitches)"; tb.classList.add("on"); }
      if(st) st.textContent = "Passively capturing melody while song plays…";
      state.timer = setInterval(() => {
        if(!state.listening || typeof singYin !== "function" || typeof S !== "object" || !S.playing) return;
        capAn.getFloatTimeDomainData(buf);
        const r = singYin(buf, ac.sampleRate || 44100, 0.008, 110, 1050, 0.18);
        const tPos = Math.max(0, (typeof curPos === "function" ? curPos() : 0)/1000);
        const bk = Math.round(tPos/0.04);
        const m = r.hz && r.clarity >= 0.65 && typeof hzMidi === "function" ? hzMidi(r.hz) : 0;
        buckets.set(bk, { t:bk*0.04, midi:m, clarity:r.clarity || 0, rms:r.rms || 0 });
        state.frames = [...buckets.values()].sort((a, b) => a.t - b.t);
        if(buckets.size % 8 === 0) paintPrev();
      }, 45);
    }catch(e){
      stopListen(true);
      if(st) st.textContent = "Passive capture unavailable: " + (e?.message || e);
    }
  };
  const onTap = () => {
    const now = performance.now();
    if(!state.taps.length) state.tapT0 = now - 2000;
    const hz = typeof sng === "object" ? sng.hz : null;
    const m = hz > 0 && typeof hzMidi === "function" ? Math.round(hzMidi(hz)) : 60 + ((state.taps.length*2) % 9);
    state.taps.push({ t:(now - state.tapT0)/1000, m });
    if($("#scb_taps")) $("#scb_taps").textContent = "Manual taps: " + state.taps.length + (hz > 0 ? " (mic pitch locked)" : "");
    paintPrev();
  };
  const onKey = e => {
    if(!$("#setup")?.classList?.contains("show") || !$("#scb_lrc")) return;
    if($("#scb_fine")?.open && e.code === "Space" && document.activeElement?.tagName !== "TEXTAREA" && document.activeElement?.tagName !== "INPUT"){
      e.preventDefault();
      onTap();
    }
  };
  document.addEventListener("keydown", onKey);
  if(typeof resetBonusCleanup === "function") resetBonusCleanup(() => { document.removeEventListener("keydown", onKey); stopListen(true); });
  $("#setup .h").textContent = "Quick Chart Builder (Auto-Audio / LRCLIB)";
  $("#setupBody").innerHTML = `<div class="sng_st_wrap" id="sng_cb_wrap">
    <div class="sng_st_card">
      <div class="sng_st_row">
        ${localFile ? `<button id="scb_auto_local" class="sng_pri">Auto-Chart from Track Audio</button>` : ""}
        <button id="scb_pick_audio"${localFile ? "" : ' class="sng_pri"'}>Load Audio File…</button>
        <button id="scb_tab_listen">Listen &amp; Auto-Sync (Tab Audio)</button>
      </div>
      <div id="scb_drop" role="button" tabindex="0">Drop an audio file (<code>.mp3</code> / <code>.wav</code> / <code>.flac</code> / <code>.ogg</code>, max 30 MB) or press Enter to pick</div>
      <input id="scb_audio_in" type="file" hidden accept=".mp3,.wav,.flac,.ogg,.m4a,.aac,audio/*">
      <div class="sng_st_sub" id="scb_audio_stat">${localFile ? "Ready to auto-extract vocal notes from: " + singStudioEsc(localFile.name) : "Load a local audio file for 1-click extraction, or use Follow Tab Audio for Spotify."}</div>
    </div>
    <div class="sng_st_card">
      <div class="sng_st_row">
        <input id="scb_title" placeholder="Title" value="${singStudioEsc(tr?.name || "Custom Track")}">
        <input id="scb_art" placeholder="Artist" value="${singStudioEsc(tr?.artists || "DayAmp")}">
        <input id="scb_bpm" type="number" min="60" max="240" value="${bpmGuess}" style="max-width:86px">
        <button id="scb_lrc_reload" title="Reload synced LRCLIB lines">LRCLIB</button>
      </div>
      <textarea id="scb_lrc" rows="5" placeholder="Paste LRC ([00:12.30] lyrics) or plain lines..." style="width:100%;margin-top:6px;box-sizing:border-box">${singStudioEsc(readSyncedLrc())}</textarea>
      <div class="sng_st_sub" id="scb_stat">Preview ready</div>
      <canvas id="scb_prev" width="420" height="96" style="width:100%;height:96px;display:block;margin-top:6px;border-radius:4px;background:#090f20"></canvas>
      <div class="sng_st_row scb_polish" style="margin-top:6px">
        <button id="scb_oct_dn">-1 Oct</button>
        <button id="scb_oct_up">+1 Oct</button>
        <button id="scb_off_dn">-100ms</button>
        <button id="scb_off_up">+100ms</button>
        <button id="scb_clear_audio">Clear Audio</button>
      </div>
    </div>
    <div class="sng_st_row">
      <button id="scb_use" class="sng_pri">Save &amp; Sing Chart</button>
      <button id="scb_dl">Download .txt</button>
      <button id="cl">Close</button>
    </div>
    <details id="scb_fine" class="sng_st_card"><summary style="cursor:pointer;font-size:11px">Manual Fine-Tune (Optional)</summary>
      <div class="sng_st_row" style="margin-top:6px"><button id="scb_tap">Tap / Hum Beat (Space)</button><span class="sng_st_sub" id="scb_taps">Optional manual fallback when audio has no clean melody.</span></div>
    </details>
  </div>`;

  if($("#scb_auto_local")) $("#scb_auto_local").onclick = () => runAudioFile(localFile);
  $("#scb_pick_audio").onclick = () => $("#scb_audio_in")?.click();
  $("#scb_audio_in").onchange = e => { const f = e.target?.files?.[0]; if(f) runAudioFile(f); };
  $("#scb_drop").ondragover = e => { e.preventDefault(); $("#scb_drop").classList.add("drag"); };
  $("#scb_drop").ondragleave = () => $("#scb_drop").classList.remove("drag");
  $("#scb_drop").ondrop = e => { e.preventDefault(); $("#scb_drop").classList.remove("drag"); const f = e.dataTransfer?.files?.[0]; if(f) runAudioFile(f); };
  $("#scb_drop").onclick = () => $("#scb_audio_in")?.click();
  $("#scb_drop").onkeydown = e => { if(e.key === "Enter" || e.key === " "){ e.preventDefault?.(); $("#scb_audio_in")?.click(); } };
  $("#scb_tab_listen").onclick = startTabListen;
  $("#scb_lrc_reload").onclick = () => { if($("#scb_lrc")) $("#scb_lrc").value = readSyncedLrc(); paintPrev(); };
  $("#scb_oct_dn").onclick = () => { state.octShift = Math.max(-24, state.octShift - 12); paintPrev(); };
  $("#scb_oct_up").onclick = () => { state.octShift = Math.min(24, state.octShift + 12); paintPrev(); };
  $("#scb_off_dn").onclick = () => { state.offSec = Math.round((state.offSec - 0.1)*10)/10; paintPrev(); };
  $("#scb_off_up").onclick = () => { state.offSec = Math.round((state.offSec + 0.1)*10)/10; paintPrev(); };
  $("#scb_clear_audio").onclick = () => { stopListen(true); state.frames = []; state.taps = []; state.octShift = 0; state.offSec = 0; if($("#scb_lrc") && !state.lrcEdited && !$("#scb_lrc").value.trim()) $("#scb_lrc").value = readSyncedLrc(); if($("#scb_audio_stat")) $("#scb_audio_stat").textContent = "Cleared captured audio; using LRCLIB contour."; paintPrev(); };
  $("#scb_lrc").oninput = () => { state.lrcEdited = true; paintPrev(); };
  $("#scb_bpm").oninput = paintPrev;
  $("#scb_tap").onclick = onTap;
  $("#scb_use").onclick = async () => {
    stopListen(true);
    document.removeEventListener("keydown", onKey);
    const c = buildCurrent();
    if(typeof sng !== "object" || !sng) return;
    try{
      if(typeof S === "object" && S.track && typeof singUse === "function"){
        const ok = await singUse(c);
        if(!ok) return;
        if(typeof songKitSave === "function") await songKitSave(S.track.uri, { hasSing:true }, S.track);
      }else{
        sng.chart = c;
        sng.uri = "local:quickchart:" + Date.now();
        sng.off = 0;
        if(typeof singReset === "function") singReset();
        if(typeof singBar === "function") singBar();
      }
      if(typeof closeSetupModal === "function") closeSetupModal(); else { if($("#setupBody")) $("#setupBody").innerHTML = ""; $("#setup").classList.remove("show"); }
      if(typeof setSingStage === "function") setSingStage(true);
    }catch(e){
      if($("#scb_stat")) $("#scb_stat").textContent = "Save failed: " + (e?.message || e);
    }
  };
  $("#scb_dl").onclick = () => {
    const txt = singFormatUltraStarTxt(buildCurrent());
    if(!txt) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([txt], { type:"text/plain;charset=utf-8" }));
    a.download = "dayamp-chart.txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
  $("#cl").onclick = () => { if(typeof closeSetupModal === "function") closeSetupModal(); else { stopListen(true); document.removeEventListener("keydown", onKey); if($("#setupBody")) $("#setupBody").innerHTML = ""; $("#setup").classList.remove("show"); } };
  paintPrev();
  $("#setup").classList.add("show");
}

/* ---- Encore Scorecard PNG Export + Pin to Scrapbook & Song Kit ---- */
function singRenderScorecardCanvas(res, opts = {}){
  if(typeof document === "undefined") return null;
  const r = res || (typeof sng === "object" ? sng?.result : null);
  if(!r) return null;
  const cv = opts.canvas || document.createElement("canvas");
  cv.width = 1200;
  cv.height = 800;
  const g = cv.getContext?.("2d");
  if(!g) return null;
  const W = cv.width, H = cv.height;
  const grad = g.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, "#0b132b");
  grad.addColorStop(0.55, "#1b2148");
  grad.addColorStop(1, "#0f1e36");
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  g.strokeStyle = "#5ef2ff";
  g.lineWidth = 4;
  g.strokeRect(24, 24, W - 48, H - 48);
  g.fillStyle = "#5ef2ff";
  g.font = "bold 24px Consolas,monospace";
  g.textAlign = "left";
  g.fillText("DAYAMP ENCORE SCORECARD", 56, 74);
  const tr = typeof S === "object" ? S.track : null;
  const title = tr?.name || r.title || (typeof sng === "object" && sng?.chart?.title) || "Demo Performance";
  const artist = tr?.artists || (typeof sng === "object" && sng?.chart?.artist) || "DayAmp Stage";
  g.fillStyle = "#ffffff";
  g.font = "bold 46px Arial,sans-serif";
  g.fillText(String(title).slice(0, 42), 56, 138);
  g.fillStyle = "#b4c8ec";
  g.font = "28px Arial,sans-serif";
  g.fillText(String(artist).slice(0, 48), 56, 180);
  g.fillStyle = r.goldStars ? "#ffffff" : "#ffd166";
  g.font = "bold 190px Consolas,monospace";
  g.textAlign = "center";
  g.fillText(String(r.grade || "A"), 230, 420);
  g.font = "bold 30px Consolas,monospace";
  g.fillText(String(r.rank || "ENCORE"), 230, 488);
  const starTxt = "★".repeat(r.stars || 0) + "☆".repeat(Math.max(0, 5 - (r.stars || 0))) + (r.goldStars ? " GOLD" : "");
  g.fillStyle = "#ffd166";
  g.font = "bold 34px Arial,sans-serif";
  g.fillText(starTxt, 230, 545);
  g.textAlign = "left";
  const rows = [
    "Stage Points: " + (r.stagePoints || 0).toLocaleString(),
    "Classic Score: " + (r.score || 0).toLocaleString() + " / 10,000",
    "Notes Hit: " + (r.hitPct || 0) + "%",
    "Encore Drives: " + ((typeof sng === "object" && sng?.game?.driveCount) || 0) + "x"
  ];
  if(dayBandOn()){
    const bs = dayBandSummary();
    rows.push("DayBand Total: " + bs.bandPoints.toLocaleString() + " (Step " + bs.stepGrade + ")");
  }
  rows.forEach((line, idx) => {
    g.fillStyle = idx === 0 ? "#5ef2ff" : "#eaf2ff";
    g.font = (idx === 0 ? "bold " : "") + "32px Consolas,monospace";
    g.fillText(line, 440, 290 + idx*68);
  });
  g.fillStyle = "rgba(94,242,255,.72)";
  g.font = "18px Consolas,monospace";
  g.fillText(new Date().toLocaleString() + " · DayAmp Sing Stage", 56, H - 56);
  return cv;
}
function singScorecardToBlob(cv){
  return new Promise((resolve, reject) => {
    if(cv && typeof cv.toBlob === "function"){
      cv.toBlob(b => b ? resolve(b) : reject(new Error("Canvas PNG encoding failed")), "image/png");
    }else if(cv && typeof cv.toDataURL === "function"){
      const parts = cv.toDataURL("image/png").split(",");
      const bin = atob(parts[1] || "");
      const u8 = new Uint8Array(bin.length);
      for(let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      resolve(new Blob([u8], { type:"image/png" }));
    }else reject(new Error("Canvas unavailable"));
  });
}
async function singDownloadScorecard(res){
  const cv = singRenderScorecardCanvas(res);
  if(!cv){ if(typeof flash === "function") flash("Sing Scorecard failed: no result available", true); return null; }
  const blob = await singScorecardToBlob(cv);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "dayamp-encore-scorecard.png";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  if(typeof flash === "function") flash("Downloaded 1200x800 Encore Scorecard PNG!");
  return { width:cv.width, height:cv.height };
}
async function singPinScorecardToScrapbook(res){
  const cv = singRenderScorecardCanvas(res);
  if(!cv){ if(typeof flash === "function") flash("Sing Scorecard unavailable", true); return false; }
  if(typeof photoAdd !== "function"){ if(typeof flash === "function") flash("Scrapbook Studio module not loaded", true); return false; }
  try{
    const blob = await singScorecardToBlob(cv);
    const file = typeof File === "function"
      ? new File([blob], "dayamp-encore-scorecard.png", { type:"image/png" })
      : Object.assign(blob, { name:"dayamp-encore-scorecard.png" });
    const added = await photoAdd([file]);
    if(!added || !added.added){
      if(typeof flash === "function") flash("Could not pin scorecard to Scrapbook", true);
      return false;
    }
    const tr = typeof S === "object" ? S.track : null;
    if(tr?.uri && typeof songKitSave === "function"){
      await songKitSave(tr.uri, { bookId:typeof ph === "object" ? (ph.bookId || "default") : "default" }, tr);
    }
    if(typeof flash === "function") flash("Pinned Encore Scorecard to Scrapbook & Song Kit!", true);
    return true;
  }catch(e){
    if(typeof flash === "function") flash("Pin to Scrapbook failed: " + (e?.message || e), true);
    return false;
  }
}

/* ---- Karaoke Party Requests, Floating Crowd Hype FX & Backdrop Switcher ---- */
function singOnGuestRequest(d){
  if(typeof sng !== "object" || !sng || !d) return false;
  const title = String(d.title || "").replace(/[\x00-\x1f\x7f]/g, " ").trim().slice(0, 120);
  const artist = String(d.artist || "").replace(/[\x00-\x1f\x7f]/g, " ").trim().slice(0, 80);
  const by = String(d.by || d.label || "Guest").replace(/[\x00-\x1f\x7f]/g, " ").trim().slice(0, 40) || "Guest";
  if(!title) return false;
  const list = sng.requests ||= [];
  list.push({ id:String(d.reqId || d.id || ("rq_" + Date.now() + "_" + list.length)), title, artist, by, ts:Number(d.ts) || Date.now() });
  if(list.length > 24) list.splice(0, list.length - 24);
  if(typeof singStageBarSync === "function") singStageBarSync();
  if($("#sng_req_list")) singRequestsRender();
  if(typeof flash === "function") flash(`Song request from ${by}: ${title}${artist ? " - " + artist : ""}`, true);
  return true;
}
function singRequestsRender(){
  const host = $("#sng_req_list");
  if(!host || typeof sng !== "object" || !sng) return;
  const list = Array.isArray(sng.requests) ? sng.requests : [];
  host.replaceChildren();
  if(!list.length){
    const emp = document.createElement("div");
    emp.className = "sng_st_sub";
    emp.textContent = "No guest song requests waiting. Share #mic= link for phone requests.";
    host.append(emp);
    return;
  }
  for(const req of list){
    const row = document.createElement("div");
    row.className = "sng_st_card sng_st_row";
    const info = document.createElement("div");
    info.style.flex = "1";
    info.innerHTML = `<b>${singStudioEsc(req.title)}</b>${req.artist ? " — " + singStudioEsc(req.artist) : ""}<div class="sng_st_sub">Requested by ${singStudioEsc(req.by)}</div>`;
    const deck = document.createElement("button");
    deck.textContent = "On Deck";
    deck.onclick = () => { sng.onDeck = req; if(typeof flash === "function") flash(`On Deck: ${req.title}`); if(typeof singStageDiscordSync === "function") singStageDiscordSync(true); singRequestsRender(); };
    const srch = document.createElement("button");
    srch.className = "sng_pri";
    srch.textContent = "Find";
    srch.onclick = () => {
      const q = (req.title + " " + req.artist).trim();
      const inp = $("#q");
      if(inp){ inp.value = q; inp.dispatchEvent(new Event("input", { bubbles:true })); }
      if(typeof showWin === "function") showWin("pl", true);
      $("#setup").classList.remove("show");
    };
    const rem = document.createElement("button");
    rem.textContent = "Remove";
    rem.onclick = () => {
      sng.requests = sng.requests.filter(x => x.id !== req.id);
      if(typeof singStageBarSync === "function") singStageBarSync();
      singRequestsRender();
    };
    row.append(info, deck, srch, rem);
    host.append(row);
  }
}
function singRequestsOpen(){
  if(typeof document === "undefined" || !$("#setup")) return;
  if(typeof resetBonusCleanup === "function") resetBonusCleanup(null);
  $("#setup .h").textContent = "Karaoke Song Request Queue";
  $("#setupBody").innerHTML = `<div class="sng_st_wrap">
    <div id="sng_req_deck" class="sng_st_sub">${sng?.onDeck ? "On Deck: " + singStudioEsc(sng.onDeck.title) : "Host-moderated queue: guests submit songs on their phone, you approve and play."}</div>
    <div id="sng_req_list"></div>
    <div class="sng_st_row"><button id="srq_clear">Clear Queue</button><button id="cl">Close</button></div>
  </div>`;
  $("#srq_clear").onclick = async () => {
    if(typeof sng === "object" && sng) sng.requests = [];
    if(typeof sng === "object" && sng?.room && typeof micPost === "function"){
      await micPost("/api/room/" + sng.room.code + "/request-clear", { k:sng.room.key });
    }
    if(typeof singStageBarSync === "function") singStageBarSync();
    singRequestsRender();
  };
  $("#cl").onclick = () => { if(typeof closeSetupModal === "function") closeSetupModal(); else { if($("#setupBody")) $("#setupBody").innerHTML = ""; $("#setup").classList.remove("show"); } };
  singRequestsRender();
  $("#setup").classList.add("show");
}
const SING_HYPE_MAP = {
  cheer:{ text:"CHEER!", col:"#5ef2ff" },
  encore:{ text:"ENCORE!", col:"#ffd166" },
  fire:{ text:"FIRE!", col:"#ff7af5" },
  applause:{ text:"APPLAUSE!", col:"#5effa8" },
  priority:{ text:"SILVER BOX PRIORITY!", col:"#ffd166" }
};
function singOnGuestHype(d){
  if(typeof sng !== "object" || !sng || !d) return false;
  const k = String(d.kind || "cheer").toLowerCase();
  const meta = SING_HYPE_MAP[k] || SING_HYPE_MAP.cheer;
  const fx = sng.hypeFx ||= [];
  const xSeed = (fx.length*0.23 + 0.22) % 0.64 + 0.18;
  fx.push({ text:meta.text, by:String(d.by || "").slice(0, 24), kind:k, col:meta.col, x:xSeed, born:performance.now() });
  if(fx.length > 20) fx.splice(0, fx.length - 20);
  const G = sng.game ||= (typeof singGameNew === "function" ? singGameNew() : { drive:0 });
  G.drive = Math.min(100, Math.max(0, (G.drive || 0) + (k === "priority" ? 10 : 4)));
  if(sng.free) sng.freeVibe = Math.min(100, Math.max(0, (sng.freeVibe || 0) + 3));
  if(typeof glowBurst === "function") glowBurst(k === "priority" ? 1.1 : 0.7);
  if(typeof singStageBarSync === "function") singStageBarSync();
  return true;
}
function singPaintHypeFx(g, W, H, dpr, now, B, say, T0){
  if(typeof singStyle === "function" && singStyle() === "purist") return 0;
  const fx = typeof sng === "object" && Array.isArray(sng?.hypeFx) ? sng.hypeFx : [];
  if(!fx.length) return 0;
  const keep = [];
  for(const item of fx){
    const age = (now - item.born)/2400;
    if(age < 0 || age >= 1) continue;
    keep.push(item);
    const al = age < 0.7 ? 1 : (1 - age)/0.3;
    const py = H*0.72 - age*H*0.28;
    const lbl = item.by ? `${item.text} · ${item.by}` : item.text;
    say(lbl, item.x*W, py, Math.max(10, (B || 16)*0.72), item.col || T0.accSafe, true, al);
  }
  sng.hypeFx = keep;
  return keep.length;
}
function singBackdropMenu(ev){
  if(typeof showMenu !== "function") return;
  showMenu(ev, [
    { hd:"STAGE BACKDROP" },
    { label:"MilkDrop Visualizer", on:typeof mgb === "object" && !mgb?.on && (!ph || !ph.on), fn:() => { if(typeof bgUse === "function") bgUse("milk"); if(typeof singStageBarSync === "function") singStageBarSync(); } },
    { label:"Scrapbook Photos (+ Live MilkDrop in Frames)", on:typeof ph === "object" && !!ph?.on, fn:() => { if(typeof photoShow === "function") photoShow(true); if(typeof photoMilkToggle === "function") try{ photoMilkToggle(true); }catch{} if(typeof singStageBarSync === "function") singStageBarSync(); } },
    { label:"M.U.G.E.N. Stage: Neon Rooftop 1995", on:typeof mgb === "object" && mgb?.on && mgb.demoId === "neon_rooftop", fn:async () => { if(typeof mugenUseDemo === "function") await mugenUseDemo("neon_rooftop"); if(typeof singStageBarSync === "function") singStageBarSync(); } },
    { label:"M.U.G.E.N. Stage: Sunset Arcade Pier", on:typeof mgb === "object" && mgb?.on && mgb.demoId === "sunset_pier", fn:async () => { if(typeof mugenUseDemo === "function") await mugenUseDemo("sunset_pier"); if(typeof singStageBarSync === "function") singStageBarSync(); } },
    { label:"Cyber Overdrive Grid", on:typeof cyber === "object" && !!cyber?.on, fn:() => { if(typeof cyberOn === "function") cyberOn(); if(typeof singStageBarSync === "function") singStageBarSync(); } }
  ]);
}

/* ---- Two-Tier Retro DayLine Switchboard ---- */
function singLineCueTone(kind){
  if(typeof ac === "undefined" || !ac || ac.state !== "running") return;
  const playPair = (freqs, startOff, dur, vol) => {
    try{
      const t = ac.currentTime + startOff, g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0004, t + dur);
      g.connect(ac.destination);
      for(const f of freqs){
        const o = ac.createOscillator();
        o.type = "sine";
        o.frequency.setValueAtTime(f, t);
        o.connect(g);
        o.start(t);
        o.stop(t + dur + 0.02);
      }
    }catch{}
  };
  if(kind === "2600") playPair([2600], 0.01, 0.16, 0.025);
  else if(kind === "ring"){ playPair([440, 480], 0.01, 0.22, 0.018); playPair([440, 480], 0.30, 0.22, 0.018); }
  else playPair([697, 1209], 0.01, 0.10, 0.016);
}
function singLineEnqueueCaller(info){
  if(typeof sng !== "object" || !sng || !info) return null;
  const q = sng.lineQueue ||= [];
  const name = String(info.name || "Caller").replace(/[\x00-\x1f\x7f]/g, " ").trim().slice(0, 40) || "Caller";
  const userId = String(info.userId || name).slice(0, 64);
  const existing = q.find(x => x.userId === userId && !x.patched);
  if(existing){ existing.ts = Date.now(); return existing; }
  const entry = {
    id:"cl_" + Date.now() + "_" + q.length,
    name,
    userId,
    note:String(info.note || "").replace(/[\x00-\x1f\x7f]/g, " ").trim().slice(0, 80),
    source:String(info.source || "twitch").slice(0, 24),
    ts:Date.now(),
    patchedSlot:0,
    pin:"",
    link:""
  };
  q.push(entry);
  if(q.length > 24) q.splice(0, q.length - 24);
  singLineCueTone("ring");
  if(typeof singStageBarSync === "function") singStageBarSync();
  singSwitchboardRefresh();
  return entry;
}
async function singLineGenerateInvite(slot = 2, label = ""){
  const room = (typeof sng === "object" && sng?.room) || (typeof micRoomOpen === "function" ? await micRoomOpen() : null);
  if(!room || typeof micPost !== "function") return null;
  const sNum = [1, 2, 3, 4].includes(Number(slot)) ? Number(slot) : 2;
  const r = await micPost("/api/room/" + room.code + "/invite", { k:room.key, slot:sNum, label:String(label || "").slice(0, 40) });
  if(r.s !== 200 || !r.j || !r.j.pin){
    if(typeof flash === "function") flash("Could not mint DayLine single-use PIN link", true);
    return null;
  }
  const base = room.base || (typeof location === "object" && location.origin && !/^null$/.test(location.origin) ? location.origin + "/" : "");
  const link = base ? `${base}#mic=${room.code}&pin=${r.j.pin}` : `#mic=${room.code}&pin=${r.j.pin}`;
  return { pin:r.j.pin, slot:r.j.slot, link, expiresAt:r.j.expiresAt };
}
async function singLinePatch(callerId, slot){
  if(typeof sng !== "object" || !sng) return null;
  const entry = (sng.lineQueue ||= []).find(x => x.id === callerId);
  const inv = await singLineGenerateInvite(slot, entry ? entry.name : "");
  if(!inv) return null;
  if(entry){
    entry.patchedSlot = inv.slot;
    entry.pin = inv.pin;
    entry.link = inv.link;
  }
  singLineCueTone("2600");
  if(typeof partyCopyText === "function") partyCopyText(inv.link, `Patched Line ${inv.slot} (${inv.pin}) — copied single-use link!`);
  else if(typeof flash === "function") flash(`Line ${inv.slot} PIN ${inv.pin}: ${inv.link}`, true);
  singSwitchboardRefresh();
  return inv;
}
async function singLineKick(id){
  if(typeof sng !== "object" || !sng?.room || typeof micPost !== "function") return false;
  const r = await micPost("/api/room/" + sng.room.code + "/kick", { k:sng.room.key, id });
  if(r.s === 200){
    sng.room.phones.delete(id);
    singLineCueTone("2600");
    if(typeof singStageBarSync === "function") singStageBarSync();
    singSwitchboardRefresh();
    return true;
  }
  return false;
}
function singOnGuestDtmf(d){
  if(typeof sng !== "object" || !sng || !d) return false;
  const digit = String(d.digit || "").trim().toUpperCase();
  if(!/^[0-9*#ABCD]$/.test(digit)) return false;
  const phone = sng.room?.phones?.get?.(d.id);
  if(phone) phone.lastDtmf = digit;
  if(/^[1-4]$/.test(digit) && sng.vote && sng.vote.open && typeof singVoteOnAnswer === "function"){
    singVoteOnAnswer({ id:d.id || ("dtmf:" + digit), choice:Number(digit) - 1 });
  }else if(digit === "*" || digit === "#"){
    singOnGuestHype({ kind:digit === "*" ? "cheer" : "encore", by:phone?.label || d.by || ("Line " + (phone?.slot || "")) });
  }else if(/^[A-D]$/.test(digit)){
    singOnGuestHype({ kind:"priority", by:phone?.label || d.by || ("Silver Box " + digit) });
    singLineCueTone("2600");
  }
  singSwitchboardRefresh();
  return true;
}
function singSwitchboardRefresh(){
  const root = $("#sng_sb_wrap");
  if(!root || typeof sng !== "object" || !sng) return;
  const room = sng.room;
  const queueBox = $("#sng_sb_queue"), linesBox = $("#sng_sb_lines"), infoEl = $("#sng_sb_info"), astEl = $("#sng_sb_ast"), advEl = $("#sb_adv");
  if(infoEl){
    infoEl.innerHTML = room
      ? `Room <b>${singStudioEsc(room.code)}</b> · ${room.guestTunnel ? "<b class='sng_ok'>Public Link Ready</b>" : "Local Wi-Fi / Funnel"} · Share the Discord invite or QR code so friends can sing &amp; vote from their phones.`
      : "Open a Phone Room to invite Discord friends as live singers (Lines 1–4) or vote from their phones.";
  }
  if(astEl){
    astEl.textContent = `python3 tools/asterisk_bridge.py --dayamp http://127.0.0.1:8600 --room ${room ? room.code : "<CODE>"} --pin <PIN> --slot 2`;
  }
  if(queueBox){
    const q = Array.isArray(sng.lineQueue) ? sng.lineQueue : [];
    if(q.length && advEl) advEl.open = true;
    queueBox.replaceChildren();
    if(!q.length){
      queueBox.innerHTML = `<div class="sng_st_sub">No pending Twitch <code>!callin</code> callers in queue.</div>`;
    }else{
      for(const c of q){
        const row = document.createElement("div");
        row.className = "sng_st_card sng_st_row";
        row.innerHTML = `<div style="flex:1 1 180px;min-width:0"><b>${singStudioEsc(c.name)}</b> <span class="sng_badge">${singStudioEsc(c.source)}</span>${c.patchedSlot ? ` <span class="sng_badge">LINE ${c.patchedSlot} · PIN ${singStudioEsc(c.pin)}</span>` : ""}${c.note ? `<div class="sng_st_sub">${singStudioEsc(c.note)}</div>` : ""}</div>`;
        const btns = document.createElement("div");
        btns.className = "sng_st_row";
        for(const sl of [1, 2, 3, 4]){
          const pb = document.createElement("button");
          pb.textContent = "Line " + sl;
          pb.onclick = () => singLinePatch(c.id, sl);
          btns.append(pb);
        }
        const dis = document.createElement("button");
        dis.textContent = "✕";
        dis.onclick = () => { sng.lineQueue = sng.lineQueue.filter(x => x.id !== c.id); singSwitchboardRefresh(); };
        btns.append(dis);
        row.append(btns);
        queueBox.append(row);
      }
    }
  }
  if(linesBox){
    linesBox.replaceChildren();
    const phones = room ? [...room.phones.entries()] : [];
    for(const sl of [1, 2, 3, 4]){
      const match = phones.find(([, p]) => p.slot === sl);
      const card = document.createElement("div");
      card.className = "sng_st_card";
      if(match){
        const [pid, p] = match;
        card.innerHTML = `<div class="sng_st_row"><b>LINE ${sl}</b> <span class="sng_badge">${singStudioEsc(p.via || "web").toUpperCase()}</span> <span>${singStudioEsc(p.label || ("Caller " + p.n))}</span>${p.lastDtmf ? `<span class="sng_badge">DTMF ${singStudioEsc(p.lastDtmf)}</span>` : ""}</div>`;
        const ctrls = document.createElement("div");
        ctrls.className = "sng_st_row";
        ctrls.style.marginTop = "6px";
        const holdBtn = document.createElement("button");
        holdBtn.textContent = "Hold (Off)";
        holdBtn.onclick = () => { if(typeof micSlot === "function") micSlot(pid, 0); };
        const kickBtn = document.createElement("button");
        kickBtn.textContent = "Hangup / Kick";
        kickBtn.onclick = () => singLineKick(pid);
        ctrls.append(holdBtn, kickBtn);
        card.append(ctrls);
      }else{
        card.innerHTML = `<div class="sng_st_row"><b>LINE ${sl}</b> <span class="sng_st_sub">Open · Ready for Singer</span></div>`;
        const invBtn = document.createElement("button");
        invBtn.style.marginTop = "6px";
        invBtn.textContent = "Mint Single-Use PIN Link";
        invBtn.onclick = async () => {
          const inv = await singLineGenerateInvite(sl, "Line " + sl);
          if(inv && typeof partyCopyText === "function") partyCopyText(inv.link, `Line ${sl} single-use PIN ${inv.pin} copied!`);
          singSwitchboardRefresh();
        };
        card.append(invBtn);
      }
      linesBox.append(card);
    }
  }
}
async function singSwitchboardOpen(){
  if(typeof document === "undefined" || !$("#setup")) return;
  if(typeof resetBonusCleanup === "function") resetBonusCleanup(null);
  $("#setup .h").textContent = "DayLine Switchboard · Discord & Phone Mics";
  $("#setupBody").innerHTML = `<div class="sng_st_wrap" id="sng_sb_wrap">
    <div class="sng_st_card" id="sng_sb_info">Checking phone room…</div>
    <div class="sng_st_row sb_pri_row">
      <button id="sb_open" class="sng_pri">Open Phone Room</button>
      <button id="sb_copy_discord" class="sb_discord">Copy Discord Invite</button>
      <button id="sb_qr">Phone QR</button>
    </div>
    <div class="sng_st_sub"><b>Live Singer Lines 1–4</b></div>
    <div id="sng_sb_lines" class="sng_perf_grid"></div>
    <details id="sb_adv" class="sb_adv">
      <summary>Advanced: Streamer Call-Ins (!callin), Tailscale Funnel &amp; Asterisk</summary>
      <div class="sb_adv_body">
        <div class="sng_st_row">
          <button id="sb_sim">Simulate Caller</button>
          <button id="sb_copy_cmd">Copy Tailscale Funnel Cmd</button>
          <button id="sb_copy_ast">Copy Asterisk CLI</button>
        </div>
        <div class="sng_st_sub"><b>Caller Queue (!callin)</b> · DTMF keys: <code>1-4</code> vote · <code>*</code>/<code>#</code> crowd hype · <code>A-D</code> Silver Box priority</div>
        <div id="sng_sb_queue"></div>
        <div class="sng_st_card"><div class="sng_st_sub">Public Guest Bridge: <code>tailscale funnel 8601</code> + <code>python3 serve.py --guest-port 8601</code> · Zero caller audio reaches stream output (Twitch TOS-safe).</div>
        <div class="sng_st_sub" style="margin-top:6px">Asterisk ARI / ExternalMedia Bridge:</div><code id="sng_sb_ast" style="font-size:11px;word-break:break-all"></code></div>
      </div>
    </details>
    <div class="sng_st_row"><button id="cl">Close</button></div>
  </div>`;
  $("#sb_open").onclick = async () => { if(typeof micRoomOpen === "function") await micRoomOpen(); singSwitchboardRefresh(); };
  $("#sb_copy_discord").onclick = async () => {
    if(typeof singCopyDiscordInvite === "function"){
      await singCopyDiscordInvite(sng?.room);
      singSwitchboardRefresh();
    }else if(typeof partyDiscordInviteText === "function" && typeof partyCopyText === "function"){
      partyCopyText(partyDiscordInviteText(sng?.room || {}, "sing"), "Copied Sing Discord invite!");
    }
  };
  $("#sb_qr").onclick = () => { if(typeof micPanel === "function") micPanel(); };
  $("#sb_sim").onclick = () => {
    singLineEnqueueCaller({ name:"Caller-" + ((sng?.lineQueue?.length || 0) + 1), note:"Test call-in ring", source:"local" });
  };
  $("#sb_copy_cmd").onclick = () => {
    const cmd = "python3 serve.py --guest-port 8601 & tailscale funnel --bg 8601";
    if(typeof partyCopyText === "function") partyCopyText(cmd, "Copied Tailscale Funnel command!");
    else if(typeof flash === "function") flash(cmd);
  };
  $("#sb_copy_ast").onclick = () => {
    const txt = $("#sng_sb_ast")?.textContent || "";
    if(txt && typeof partyCopyText === "function") partyCopyText(txt, "Copied Asterisk bridge command!");
  };
  $("#cl").onclick = () => { if(typeof closeSetupModal === "function") closeSetupModal(); else { if($("#setupBody")) $("#setupBody").innerHTML = ""; $("#setup").classList.remove("show"); } };
  singSwitchboardRefresh();
  $("#setup").classList.add("show");
}

/* ================= StepGen-Expanded Karaoke Styling Engine & Slot Mixer ================= */
const SING_THEME_KEY = "ra_sngtheme";
const SING_MIX_KEY = "ra_sngmix";
const SING_USER_THEMES_KEY = "ra_snguserthemes";

const SING_LOOK_FONT_STACKS = {
  modern:  'system-ui,-apple-system,"Segoe UI",Roboto,sans-serif',
  display: '"Trebuchet MS","Segoe UI",system-ui,sans-serif',
  karaoke: '"Segoe UI",Verdana,Tahoma,sans-serif',
  mono:    'Consolas,"Courier New",monospace',
  pixel:   'Silkscreen,VT323,Consolas,monospace'
};

const SING_LOOK_PALETTES = {
  cinema:    { scrim:"rgba(8,10,20,.64)",  plate:"rgba(14,18,32,.84)", fg:"#f8fafc", fgSub:"rgba(226,232,240,.66)", acc:"#fbbf24", acc2:"#34d399", ribbon:"#34d399", gold:"#fde047", border:"rgba(255,255,255,.16)", glow:"rgba(251,191,36,.36)",  laneBg:"rgba(8,12,24,.46)" },
  tokyo:     { scrim:"rgba(16,6,26,.68)",  plate:"rgba(26,10,40,.88)", fg:"#fff7ed", fgSub:"rgba(253,213,230,.68)", acc:"#f472b6", acc2:"#fbbf24", ribbon:"#f472b6", gold:"#fde047", border:"rgba(244,114,182,.36)", glow:"rgba(244,114,182,.42)", laneBg:"rgba(20,7,32,.52)" },
  synthwave: { scrim:"rgba(10,6,24,.68)",  plate:"rgba(18,10,40,.88)", fg:"#38f5ff", fgSub:"rgba(220,200,255,.68)", acc:"#ff4fd8", acc2:"#ffd166", ribbon:"#38f5ff", gold:"#ffd166", border:"rgba(255,79,216,.44)",  glow:"rgba(56,245,255,.46)",  laneBg:"rgba(12,6,28,.54)" },
  sakura:    { scrim:"rgba(20,14,36,.64)", plate:"rgba(34,24,56,.86)", fg:"#fff1f6", fgSub:"rgba(218,192,222,.70)", acc:"#ff9fc8", acc2:"#ffc85a", ribbon:"#ff9fc8", gold:"#ffc85a", border:"rgba(255,159,200,.34)", glow:"rgba(255,159,200,.38)", laneBg:"rgba(24,16,44,.48)" },
  vaporwave: { scrim:"rgba(18,10,34,.66)", plate:"rgba(30,16,52,.86)", fg:"#fbeaff", fgSub:"rgba(202,174,230,.70)", acc:"#ff71ce", acc2:"#01cdfe", ribbon:"#01cdfe", gold:"#fffb96", border:"rgba(1,205,254,.36)",   glow:"rgba(255,113,206,.40)", laneBg:"rgba(22,12,42,.50)" },
  cyber:     { scrim:"rgba(2,5,14,.74)",   plate:"rgba(6,14,30,.90)",  fg:"#e2fff8", fgSub:"rgba(134,216,232,.68)", acc:"#38f5ff", acc2:"#ff4fd8", ribbon:"#38f5ff", gold:"#ffe054", border:"rgba(56,245,255,.45)",  glow:"rgba(56,245,255,.42)",  laneBg:"rgba(2,8,18,.62)" },
  arcade:    { scrim:"rgba(6,8,20,.72)",   plate:"rgba(14,18,38,.90)", fg:"#24f06b", fgSub:"rgba(180,235,196,.72)", acc:"#ffd400", acc2:"#ff5a5a", ribbon:"#24f06b", gold:"#ffd400", border:"rgba(255,212,0,.44)",   glow:"rgba(36,240,107,.42)",  laneBg:"rgba(6,10,22,.60)" },
  jsrf:      { scrim:"rgba(11,13,10,.70)", plate:"rgba(24,27,20,.90)", fg:"#f4f7e8", fgSub:"rgba(186,198,168,.72)", acc:"#b4f000", acc2:"#ff6a00", ribbon:"#b4f000", gold:"#ffcf25", border:"rgba(180,240,0,.52)",   glow:"rgba(180,240,0,.38)",   laneBg:"rgba(14,17,12,.58)" },
  ocean:     { scrim:"rgba(4,16,28,.64)",  plate:"rgba(8,26,44,.84)",  fg:"#e6fbff", fgSub:"rgba(156,214,228,.68)", acc:"#5eead4", acc2:"#7dd3fc", ribbon:"#5eead4", gold:"#fde68a", border:"rgba(94,234,212,.30)",  glow:"rgba(94,234,212,.34)",  laneBg:"rgba(4,18,32,.42)" },
  purist:    { scrim:"rgba(6,9,18,.62)",   plate:"rgba(12,16,28,.86)", fg:"#e8f2ff", fgSub:"rgba(182,196,220,.68)", acc:"#ffd166", acc2:"#38f2a6", ribbon:"#38f2a6", gold:"#ffd166", border:"rgba(255,255,255,.18)", glow:"rgba(255,209,102,.25)", laneBg:"rgba(6,10,20,.42)" }
};

const SING_LOOK_THEMES = {
  cinema:    { id:"cinema",    name:"Cinema Sing",    short:"Cinema",   tagline:"Frosted concert wipe",     swatch:["#0e1220","#fbbf24","#34d399"], radius:16, callout:"ENCORE!",     parts:{ palette:"cinema",    lyrics:"sweep",   lane:"glass", backdrop:"spotlight", hud:"glass",     font:"modern" } },
  tokyo:     { id:"tokyo",     name:"Tokyo Karaoke",  short:"Tokyo",    tagline:"Lounge dual-row wipe",     swatch:["#1a0a28","#f472b6","#fbbf24"], radius:14, callout:"BRAVO!",      parts:{ palette:"tokyo",     lyrics:"tv",      lane:"glass", backdrop:"spotlight", hud:"broadcast", font:"karaoke" } },
  synthwave: { id:"synthwave", name:"Outrun Neon",    short:"Outrun",   tagline:"Sunset laser horizon",     swatch:["#120a28","#38f5ff","#ff4fd8"], radius:10, callout:"OVERDRIVE!",  parts:{ palette:"synthwave", lyrics:"neon",    lane:"neon",  backdrop:"synthwave", hud:"glass",     font:"display" } },
  sakura:    { id:"sakura",    name:"Sakura Dusk",    short:"Sakura",   tagline:"Twilight drifting petals", swatch:["#221838","#ff9fc8","#ffc85a"], radius:14, callout:"FULL BLOOM",  parts:{ palette:"sakura",    lyrics:"sweep",   lane:"glass", backdrop:"sakura",    hud:"glass",     font:"modern" } },
  vaporwave: { id:"vaporwave", name:"Aesthetic",      short:"Vapor",    tagline:"Chrome wireframe prism",   swatch:["#1e1034","#ff71ce","#01cdfe"], radius:6,  callout:"A E S T H E T I C", parts:{ palette:"vaporwave", lyrics:"neon",    lane:"neon",  backdrop:"vaporwave", hud:"broadcast", font:"display" } },
  cyber:     { id:"cyber",     name:"Gibson Cyber",   short:"Cyber",    tagline:"Sharp phosphor terminal",  swatch:["#060e1e","#38f5ff","#ff4fd8"], radius:2,  callout:"SIGNAL LOCK", parts:{ palette:"cyber",     lyrics:"sweep",   lane:"neon",  backdrop:"cyber",     hud:"terminal",  font:"mono" } },
  arcade:    { id:"arcade",    name:"8-Bit Arcade",   short:"Arcade",   tagline:"Retro blocks & skyline",   swatch:["#0e1226","#24f06b","#ffd400"], radius:0,  callout:"1UP COMBO!",  parts:{ palette:"arcade",    lyrics:"cinema",  lane:"pixel", backdrop:"arcade",    hud:"arcade",    font:"pixel" } },
  jsrf:      { id:"jsrf",      name:"Street Cel",     short:"Street",   tagline:"Cel-punk ink & lime",      swatch:["#181b14","#b4f000","#ff6a00"], radius:10, callout:"FUNKY!",      parts:{ palette:"jsrf",      lyrics:"cinema",  lane:"cel",   backdrop:"spotlight", hud:"broadcast", font:"display" } },
  ocean:     { id:"ocean",     name:"Deep Calm",      short:"Ocean",    tagline:"Soft caustics & wave",     swatch:["#081a2c","#5eead4","#7dd3fc"], radius:18, callout:"PURE WAVE",   parts:{ palette:"ocean",     lyrics:"cinema",  lane:"wave",  backdrop:"ocean",     hud:"minimal",   font:"modern" } },
  purist:    { id:"purist",    name:"Studio Purist",  short:"Purist",   tagline:"Classic 5-line staff",     swatch:["#0c101c","#e8f2ff","#ffd166"], radius:0,  callout:"",            parts:{ palette:"purist",    lyrics:"minimal", lane:"staff", backdrop:"none",      hud:"minimal",   font:"modern" } }
};
const SING_LOOK_ORDER = Object.keys(SING_LOOK_THEMES);

const SING_LOOK_SLOTS = [
  { id:"palette",  label:"Palette",    opts:[["cinema","Cinema Concert"],["tokyo","Tokyo Lounge"],["synthwave","Outrun Neon"],["sakura","Sakura Dusk"],["vaporwave","Aesthetic Chrome"],["cyber","Gibson Cyber"],["arcade","8-Bit Arcade"],["jsrf","Street Cel-Punk"],["ocean","Deep Calm"],["purist","Studio Purist"],["dayamp","Match DayAmp Theme"]] },
  { id:"lyrics",   label:"Lyrics",     opts:[["sweep","Karaoke Wipe"],["cinema","Cinema Focus"],["tv","Karaoke TV Dual"],["neon","Neon Marquee"],["minimal","Clean Subtitles"]] },
  { id:"lane",     label:"Pitch Lane", opts:[["glass","Frosted Capsules"],["neon","Neon Laser Tubes"],["pixel","8-Bit Blocks"],["cel","Cel-Shaded Ink"],["staff","5-Line Staff"],["wave","Vocal Wave Ribbon"]] },
  { id:"backdrop", label:"Stage FX",   opts:[["spotlight","Concert Spotlights"],["synthwave","Outrun Horizon Grid"],["sakura","Drifting Sakura Petals"],["vaporwave","Chrome Wireframe"],["cyber","Phosphor CRT Grid"],["arcade","Arcade EQ Skyline"],["ocean","Ocean Caustics"],["none","None (Pure Backdrop)"]] },
  { id:"hud",      label:"HUD Style",  opts:[["glass","Frosted Glass"],["broadcast","Karaoke Broadcast"],["terminal","Cyber Terminal"],["arcade","Retro Arcade"],["minimal","Minimal Clean"]] },
  { id:"font",     label:"Typography", opts:[["modern","Modern Sans"],["display","Concert Display"],["karaoke","Karaoke Bold"],["mono","Terminal Mono"],["pixel","8-Bit Pixel"]] }
];

function singLookUserList(){
  const raw = typeof LS === "object" && LS?.get ? LS.get(SING_USER_THEMES_KEY) : null;
  if(!Array.isArray(raw)) return [];
  return raw.filter(t => t && typeof t.id === "string" && typeof t.name === "string" && t.parts && typeof t.parts === "object").slice(0, 16);
}
function singLookAllMap(){
  const map = Object.assign({}, SING_LOOK_THEMES);
  for(const u of singLookUserList()) map[u.id] = u;
  return map;
}
function singLookMixGet(){
  const raw = typeof LS === "object" && LS?.get ? LS.get(SING_MIX_KEY) : null;
  return raw && typeof raw === "object" && !Array.isArray(raw) ? Object.assign({}, raw) : {};
}
function singLookId(){
  if(typeof singStyle === "function" && singStyle() === "purist") return "purist";
  const saved = typeof LS === "object" && LS?.get ? LS.get(SING_THEME_KEY) : null;
  const all = singLookAllMap();
  if(typeof saved === "string" && Object.hasOwn(all, saved) && saved !== "purist") return saved;
  return "cinema";
}
function singLookDef(id){
  const all = singLookAllMap();
  return all[id] || SING_LOOK_THEMES.cinema;
}
function singLookResolve(baseT0){
  const id = singLookId();
  const def = singLookDef(id);
  const mix = id === "purist" ? {} : singLookMixGet();
  const parts = {};
  for(const sl of SING_LOOK_SLOTS){
    const mv = mix[sl.id];
    parts[sl.id] = (typeof mv === "string" && mv) ? mv : (def.parts?.[sl.id] || SING_LOOK_THEMES.cinema.parts[sl.id]);
  }
  const palKey = parts.palette;
  const pal = (palKey !== "dayamp" && SING_LOOK_PALETTES[palKey]) ? SING_LOOK_PALETTES[palKey] : null;
  const radius = palKey === "cyber" ? 2 : (parts.lane === "pixel" || parts.lane === "staff") ? 0 : (def.radius ?? 14);
  const callout = typeof mix.callout === "string" && mix.callout.trim() ? mix.callout.trim().slice(0, 24) : (def.callout ?? "ENCORE!");
  const fontStack = SING_LOOK_FONT_STACKS[parts.font] || SING_LOOK_FONT_STACKS.modern;
  const swatch = pal ? [pal.plate, pal.acc, pal.acc2] : (def.swatch || ["#0e1220","#fbbf24","#34d399"]);
  return {
    id,
    name: def.name || id,
    short: def.short || (def.name || id).slice(0, 10),
    tagline: def.tagline || "",
    isUser: !!def.user,
    hasMix: Object.keys(mix).length > 0,
    parts,
    pal,
    palKey,
    lyrics: parts.lyrics,
    lane: parts.lane,
    backdrop: parts.backdrop,
    hud: parts.hud,
    font: parts.font,
    fontStack,
    radius,
    callout,
    swatch,
    baseT0: baseT0 || null
  };
}
function singLookApplyToTheme(T0, over){
  const look = singLookResolve(T0);
  const out = Object.assign({}, T0, { look });
  if(over && look.pal){
    const p = look.pal;
    out.fg = p.fg;
    out.fgSub = p.fgSub;
    out.acc = p.acc;
    out.accSafe = p.acc;
    out.plate = p.plate;
    out.scrim = p.scrim;
    out.plateStroke = p.border;
    out.tubeStroke = p.border;
    out.laneBg = p.laneBg;
    out.ribbon = p.ribbon;
    out.gold = p.gold;
    out.glow = p.glow;
    out.visCols = [p.ribbon, p.acc, p.acc2];
  }else{
    out.laneBg = over ? "rgba(10,14,26,.42)" : "rgba(0,0,0,.04)";
    out.ribbon = out.fg;
    out.gold = out.accSafe;
    out.glow = singRgba(out.accSafe, 0.35);
  }
  return out;
}
function singLookSet(id, opts = {}){
  const all = singLookAllMap();
  const target = Object.hasOwn(all, id) ? id : "cinema";
  if(typeof LS === "object" && LS?.set){
    LS.set(SING_THEME_KEY, target);
    LS.set("ra_sngstyle", target === "purist" ? "purist" : "stage");
    if(!opts.keepMix) LS.set(SING_MIX_KEY, {});
  }
  if(typeof singStageBarSync === "function") singStageBarSync();
  if(typeof singStylePopRender === "function" && $("#sng_style_pop")?.classList?.contains?.("show")) singStylePopRender();
  if(!opts.quiet && typeof flash === "function") flash("Karaoke Styling: " + singLookDef(target).name);
  if(typeof singDraw === "function") try{ singDraw(typeof singClock === "function" ? singClock() : 0); }catch{}
  return target;
}
function singLookMixSet(slot, val){
  const mix = singLookMixGet();
  if(slot === "callout"){
    const clean = String(val || "").replace(/[\x00-\x1f\x7f]/g, "").trim().slice(0, 24);
    if(clean) mix.callout = clean; else delete mix.callout;
  }else{
    if(!val) delete mix[slot];
    else mix[slot] = String(val).slice(0, 24);
  }
  if(typeof LS === "object" && LS?.set){
    if(singLookId() === "purist"){
      LS.set(SING_THEME_KEY, "cinema");
      LS.set("ra_sngstyle", "stage");
    }
    LS.set(SING_MIX_KEY, mix);
  }
  if(typeof singStageBarSync === "function") singStageBarSync();
  if(typeof singStylePopRender === "function" && $("#sng_style_pop")?.classList?.contains?.("show")) singStylePopRender();
  if(typeof singDraw === "function") try{ singDraw(typeof singClock === "function" ? singClock() : 0); }catch{}
  return mix;
}
function singLookMixReset(){
  if(typeof LS === "object" && LS?.set) LS.set(SING_MIX_KEY, {});
  if(typeof singStageBarSync === "function") singStageBarSync();
  if(typeof singStylePopRender === "function" && $("#sng_style_pop")?.classList?.contains?.("show")) singStylePopRender();
  if(typeof flash === "function") flash("Reset Karaoke slot overrides");
  if(typeof singDraw === "function") try{ singDraw(typeof singClock === "function" ? singClock() : 0); }catch{}
}
function singLookSaveCustom(name){
  const clean = String(name || "").replace(/[\x00-\x1f\x7f]/g, "").trim().slice(0, 24);
  if(!clean) return null;
  const cur = singLookResolve();
  const slug = "u_" + clean.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 18) + "_" + (Date.now() % 10000);
  const entry = {
    id: slug,
    name: clean,
    short: clean.slice(0, 10),
    tagline: "Custom mix",
    swatch: cur.swatch.slice(0, 3),
    radius: cur.radius,
    callout: cur.callout,
    parts: Object.assign({}, cur.parts),
    user: true
  };
  const list = singLookUserList().filter(x => x.name.toLowerCase() !== clean.toLowerCase()).slice(0, 11);
  list.push(entry);
  if(typeof LS === "object" && LS?.set){
    LS.set(SING_USER_THEMES_KEY, list);
    LS.set(SING_THEME_KEY, slug);
    LS.set(SING_MIX_KEY, {});
    LS.set("ra_sngstyle", "stage");
  }
  if(typeof singStageBarSync === "function") singStageBarSync();
  if(typeof singStylePopRender === "function") singStylePopRender();
  if(typeof flash === "function") flash("Saved Karaoke Styling: " + clean);
  return entry;
}
function singLookDeleteCustom(id){
  const list = singLookUserList().filter(x => x.id !== id);
  if(typeof LS === "object" && LS?.set) LS.set(SING_USER_THEMES_KEY, list);
  if(singLookId() === id) singLookSet("cinema", { quiet:true });
  else if(typeof singStylePopRender === "function") singStylePopRender();
}
function singLookCycle(dir = 1){
  const keys = [...SING_LOOK_ORDER, ...singLookUserList().map(u => u.id)];
  const cur = singLookId();
  const idx = keys.indexOf(cur);
  const next = keys[(idx + (dir >= 0 ? 1 : keys.length - 1)) % keys.length] || "cinema";
  return singLookSet(next);
}
function singLookShuffle(){
  const pick = arr => arr[Math.floor(Math.random() * arr.length)][0];
  const mix = {};
  for(const sl of SING_LOOK_SLOTS){
    const opts = sl.id === "palette" ? sl.opts.filter(o => o[0] !== "purist" && o[0] !== "dayamp") : sl.opts;
    mix[sl.id] = pick(opts);
  }
  if(typeof LS === "object" && LS?.set){
    LS.set(SING_THEME_KEY, "cinema");
    LS.set("ra_sngstyle", "stage");
    LS.set(SING_MIX_KEY, mix);
  }
  if(typeof singStageBarSync === "function") singStageBarSync();
  if(typeof singStylePopRender === "function" && $("#sng_style_pop")?.classList?.contains?.("show")) singStylePopRender();
  if(typeof flash === "function") flash("Shuffled Karaoke Styling!");
  if(typeof singDraw === "function") try{ singDraw(typeof singClock === "function" ? singClock() : 0); }catch{}
  return mix;
}

/* ---------- Canvas Stage Backdrops (Calm-aware, zero clutter over lyrics/lanes) ---------- */
function singPaintBackdrop(g, W, H, dpr, now, beatN, T0, calmOn, compactBand){
  const look = T0?.look;
  if(!look || look.backdrop === "none" || look.id === "purist") return;
  const kind = look.backdrop;
  const t = calmOn ? 0 : now * 0.001;
  const acc = T0.accSafe || "#fbbf24";
  const acc2 = (T0.visCols && T0.visCols[2]) || T0.fg || "#34d399";
  const pulse = calmOn ? 0.25 : 0.35 + 0.35 * Math.max(0, Math.cos((beatN || 0) * Math.PI * 2));
  g.save();
  if(kind === "spotlight"){
    /* Twin overhead concert spotlight cones + gentle stage bokeh */
    const cones = [[W * 0.22, acc, 0.10], [W * 0.78, acc2, 0.09]];
    for(const [cx, col, alpha] of cones){
      const sway = calmOn ? 0 : Math.sin(t * 0.45 + cx) * W * 0.04;
      const gr = g.createLinearGradient(cx, 0, cx + sway, H * 0.85);
      gr.addColorStop(0, singRgba(col, alpha + pulse * 0.04));
      gr.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(cx - W * 0.04, 0);
      g.lineTo(cx + W * 0.04, 0);
      g.lineTo(cx + sway + W * 0.26, H * 0.92);
      g.lineTo(cx + sway - W * 0.26, H * 0.92);
      g.closePath();
      g.fill();
    }
    const nOrbs = compactBand ? 6 : 10;
    for(let i = 0; i < nOrbs; i++){
      const side = i % 2 === 0 ? 0.06 + (i * 0.031) % 0.22 : 0.72 + (i * 0.037) % 0.22;
      const bx = W * side + (calmOn ? 0 : Math.sin(t * 0.35 + i * 1.9) * 14 * dpr);
      const by = H * (0.18 + ((i * 0.17 + (calmOn ? 0 : t * 0.014)) % 0.72));
      const br = (10 + (i % 4) * 7) * dpr;
      g.fillStyle = singRgba(i % 2 ? acc : acc2, 0.065);
      g.beginPath();
      g.arc(bx, by, br, 0, Math.PI * 2);
      g.fill();
    }
  }else if(kind === "synthwave" || kind === "vaporwave"){
    /* Outrun / Vaporwave horizon sun + rolling perspective grid (freezes cleanly in calm) */
    const horY = H * (compactBand ? 0.74 : 0.66);
    const sunR = Math.min(W, H) * (compactBand ? 0.14 : 0.18);
    const sunX = W * 0.5, sunY = horY - sunR * 0.18;
    const sg = g.createLinearGradient(sunX, sunY - sunR, sunX, sunY + sunR);
    if(kind === "vaporwave"){
      sg.addColorStop(0, "rgba(255,251,150,.50)");
      sg.addColorStop(0.52, "rgba(255,113,206,.40)");
      sg.addColorStop(1, "rgba(1,205,254,.16)");
    }else{
      sg.addColorStop(0, "rgba(255,220,90,.54)");
      sg.addColorStop(0.52, "rgba(255,79,216,.38)");
      sg.addColorStop(1, "rgba(120,24,180,.12)");
    }
    g.save();
    g.beginPath();
    g.arc(sunX, sunY, sunR, Math.PI, Math.PI * 2);
    g.lineTo(sunX + sunR, horY);
    g.lineTo(sunX - sunR, horY);
    g.closePath();
    g.fillStyle = sg;
    g.fill();
    /* Classic sliced outrun horizontal scan bands across lower sun */
    g.fillStyle = "rgba(10,6,24,.72)";
    for(let s = 1; s <= 4; s++){
      const sy = sunY - sunR * 0.12 + s * (sunR * 0.13);
      if(sy < horY - 2 * dpr) g.fillRect(sunX - sunR, sy, sunR * 2, (1.5 + s * 1.1) * dpr);
    }
    g.restore();
    /* Horizon glow bar */
    g.strokeStyle = singRgba(acc, 0.56);
    g.lineWidth = 1.8 * dpr;
    g.beginPath();
    g.moveTo(0, horY);
    g.lineTo(W, horY);
    g.stroke();
    /* Perspective grid floor below horizon */
    const floorH = H - horY;
    const cols = 12;
    g.strokeStyle = singRgba(kind === "vaporwave" ? "#01cdfe" : acc, 0.30);
    g.lineWidth = Math.max(1, dpr);
    for(let i = -cols; i <= cols; i++){
      g.beginPath();
      g.moveTo(W * 0.5 + i * (W * 0.045), horY);
      g.lineTo(W * 0.5 + i * (W * 0.16), H);
      g.stroke();
    }
    const rows = 7;
    const phase = calmOn ? 0 : (t * 0.55) % 1;
    for(let r = 0; r < rows; r++){
      const p = (r + phase) / rows;
      const ry = horY + p * p * floorH;
      g.globalAlpha = 0.16 + p * 0.34;
      g.beginPath();
      g.moveTo(0, ry);
      g.lineTo(W, ry);
      g.stroke();
    }
    g.globalAlpha = 1;
    if(kind === "vaporwave" && !compactBand){
      /* Twin floating chrome wireframe diamonds in left/right margins */
      const rot = calmOn ? 0.3 : t * 0.55;
      for(const sx of [W * 0.07, W * 0.93]){
        const sy = H * 0.26, sr = 18 * dpr, rx = Math.max(4 * dpr, Math.abs(Math.cos(rot)) * sr);
        g.strokeStyle = "rgba(1,205,254,.48)";
        g.lineWidth = 1.5 * dpr;
        g.beginPath();
        g.moveTo(sx, sy - sr); g.lineTo(sx + rx, sy); g.lineTo(sx, sy + sr); g.lineTo(sx - rx, sy); g.closePath();
        g.stroke();
        g.beginPath();
        g.moveTo(sx - rx, sy); g.lineTo(sx + rx, sy);
        g.stroke();
      }
    }
  }else if(kind === "sakura"){
    /* Twilight plum atmosphere + warm lantern glow + slow drifting blossom petals */
    const lg = g.createRadialGradient(W * 0.14, H * 0.16, 4 * dpr, W * 0.14, H * 0.16, W * 0.38);
    lg.addColorStop(0, "rgba(255,200,90,.20)");
    lg.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = lg;
    g.fillRect(0, 0, W, H);
    const petals = compactBand ? 10 : 20;
    for(let i = 0; i < petals; i++){
      const px = ((i * 0.137 + (calmOn ? 0 : t * (0.018 + (i % 3) * 0.005))) % 1.08 - 0.04) * W;
      const py = ((i * 0.213 + (calmOn ? 0 : t * (0.024 + (i % 4) * 0.006))) % 1.08 - 0.04) * H;
      const ang = (i * 0.9) + (calmOn ? 0 : t * 0.7);
      const sz = (6.5 + (i % 3) * 3.0) * dpr;
      g.save();
      g.translate(px, py);
      g.rotate(ang);
      g.fillStyle = i % 3 === 0 ? "rgba(255,236,244,.56)" : "rgba(255,159,200,.52)";
      g.beginPath();
      g.moveTo(0, -sz);
      g.quadraticCurveTo(sz * 0.85, -sz * 0.2, 0, sz);
      g.quadraticCurveTo(-sz * 0.85, -sz * 0.2, 0, -sz);
      g.fill();
      g.restore();
    }
  }else if(kind === "cyber"){
    /* Crisp Gibson phosphor grid + subtle corner telemetry hairlines */
    const step = Math.max(36 * dpr, W / 24);
    g.strokeStyle = "rgba(56,245,255,.07)";
    g.lineWidth = Math.max(1, dpr);
    for(let gx = step; gx < W; gx += step){
      g.beginPath(); g.moveTo(gx, 0); g.lineTo(gx, H); g.stroke();
    }
    for(let gy = step; gy < H; gy += step){
      g.beginPath(); g.moveTo(0, gy); g.lineTo(W, gy); g.stroke();
    }
    /* Crisp corner registration brackets */
    const m = 14 * dpr, bl = 18 * dpr;
    g.strokeStyle = "rgba(56,245,255,.38)";
    g.lineWidth = 1.6 * dpr;
    for(const [cx, cy, dx, dy] of [[m, m, 1, 1], [W - m, m, -1, 1], [m, H - m, 1, -1], [W - m, H - m, -1, -1]]){
      g.beginPath();
      g.moveTo(cx + dx * bl, cy); g.lineTo(cx, cy); g.lineTo(cx, cy + dy * bl);
      g.stroke();
    }
  }else if(kind === "arcade"){
    /* Subtle starfield + bottom silhouette equalizer skyline */
    const stars = compactBand ? 14 : 26;
    for(let i = 0; i < stars; i++){
      const sx = ((i * 0.193 + 0.05) % 0.96) * W;
      const sy = ((i * 0.271 + 0.08) % 0.56) * H;
      const tw = calmOn ? 0.3 : 0.18 + 0.25 * Math.abs(Math.sin(t * 1.4 + i));
      g.fillStyle = i % 3 === 0 ? singRgba(acc, tw) : `rgba(255,255,255,${tw})`;
      g.fillRect(sx, sy, 2 * dpr, 2 * dpr);
    }
    const bars = 24, bw = W / bars;
    for(let i = 0; i < bars; i++){
      const hFrac = 0.03 + 0.055 * Math.abs(Math.sin(i * 0.72 + (calmOn ? 0 : t * 2.2))) * (0.7 + pulse * 0.5);
      const bh = H * hFrac;
      g.fillStyle = singRgba(i % 2 ? acc : T0.fg, 0.12);
      g.fillRect(i * bw + 2 * dpr, H - bh, Math.max(2 * dpr, bw - 4 * dpr), bh);
    }
  }else if(kind === "ocean"){
    /* Calm underwater caustic light shafts + slow rising side bubbles */
    for(let i = 0; i < 4; i++){
      const rx = W * (0.14 + i * 0.24) + (calmOn ? 0 : Math.sin(t * 0.3 + i) * 18 * dpr);
      const rg = g.createLinearGradient(rx, 0, rx + W * 0.08, H * 0.88);
      rg.addColorStop(0, "rgba(125,211,252,.09)");
      rg.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = rg;
      g.beginPath();
      g.moveTo(rx - W * 0.03, 0); g.lineTo(rx + W * 0.04, 0);
      g.lineTo(rx + W * 0.14, H * 0.9); g.lineTo(rx - W * 0.02, H * 0.9);
      g.closePath();
      g.fill();
    }
    const bubbles = compactBand ? 6 : 12;
    for(let i = 0; i < bubbles; i++){
      const side = i % 2 === 0 ? 0.04 + (i * 0.025) % 0.14 : 0.82 + (i * 0.027) % 0.14;
      const bx = W * side + (calmOn ? 0 : Math.sin(t * 0.6 + i * 1.3) * 8 * dpr);
      const by = H * (1 - ((i * 0.19 + (calmOn ? 0 : t * 0.035)) % 1.04));
      const br = (3 + (i % 4) * 2.2) * dpr;
      g.strokeStyle = "rgba(94,234,212,.26)";
      g.lineWidth = Math.max(1, dpr);
      g.beginPath();
      g.arc(bx, by, br, 0, Math.PI * 2);
      g.stroke();
    }
  }
  g.restore();
}

/* ---------- Smooth Karaoke Wipe & Multi-Style Lyric Renderer ---------- */
function singPaintWipeText(g, txt, x, y, px, dpr, fontStack, bold, align, dimCol, fillCol, glowCol, frac, mode, over, shadowCol){
  if(!txt) return;
  const fStr = (bold ? "700 " : "500 ") + Math.round(px * dpr) + "px " + fontStack;
  g.save();
  g.font = fStr;
  g.textAlign = align || "center";
  g.textBaseline = "middle";
  const tw = g.measureText ? g.measureText(txt).width : txt.length * px * dpr * 0.55;
  const left = align === "left" ? x : align === "right" ? x - tw : x - tw / 2;
  const p = Math.max(0, Math.min(1, Number.isFinite(frac) ? frac : 1));
  if(mode === "minimal" && over){
    const padX = 14 * dpr, padY = Math.max(6 * dpr, px * dpr * 0.36);
    const rx = left - padX, ry = y - px * dpr * 0.56 - padY * 0.35;
    const rw = tw + padX * 2, rh = px * dpr * 1.12 + padY * 0.7;
    g.beginPath();
    if(g.roundRect) g.roundRect(rx, ry, rw, rh, 999); else g.rect(rx, ry, rw, rh);
    g.fillStyle = "rgba(8,11,22,.68)";
    g.fill();
    g.strokeStyle = "rgba(255,255,255,.16)";
    g.lineWidth = Math.max(1, dpr);
    g.stroke();
  }
  if(over){
    g.lineJoin = "round";
    g.lineWidth = (mode === "neon" ? 5.2 : 3.8) * dpr;
    g.strokeStyle = mode === "neon" ? singRgba(glowCol || fillCol, 0.42) : (shadowCol || "#060812");
    g.strokeText(txt, x, y);
  }
  /* Base (upcoming) text pass */
  g.fillStyle = dimCol;
  g.fillText(txt, x, y);
  /* Smooth horizontal clip-rect karaoke wipe fill pass */
  if(p > 0.004 && typeof g.clip === "function"){
    g.save();
    g.beginPath();
    g.rect(left - 6 * dpr, y - px * dpr * 1.1, (tw + 12 * dpr) * p, px * dpr * 2.2);
    g.clip();
    if(mode === "neon" || mode === "cinema" || mode === "sweep"){
      g.shadowColor = glowCol || fillCol;
      g.shadowBlur = (mode === "neon" ? 14 : 8) * dpr;
    }
    g.fillStyle = fillCol;
    g.fillText(txt, x, y);
    g.restore();
  }else if(p > 0.5){
    g.fillStyle = fillCol;
    g.fillText(txt, x, y);
  }
  g.restore();
}

function singPaintLyricStyled(g, W, dpr, c, L, t, y1, y2, roomW, B, over, T0){
  const look = T0?.look || singLookResolve(T0);
  const mode = look.lyrics || "sweep";
  const fontStack = look.fontStack || SING_LOOK_FONT_STACKS.modern;
  const pxCur = over ? B * (mode === "cinema" ? 1.24 : mode === "minimal" ? 0.96 : 1.14) : 11;
  const pxNxt = over ? B * (mode === "cinema" ? 0.78 : 0.74) : 9.2;
  const measure = (txt, px, bold) => {
    g.font = (bold ? "700 " : "500 ") + Math.round(px * dpr) + "px " + fontStack;
    return g.measureText ? g.measureText(txt).width : txt.length * px * dpr * 0.56;
  };
  const dimCol = T0.fgSub || "rgba(226,232,240,.62)";
  const fillCol = mode === "neon" ? (T0.accSafe || "#ff4fd8") : (T0.fg || "#f8fafc");
  const wipeAcc = T0.accSafe || "#fbbf24";
  const isTv = mode === "tv" && over && W >= 520 * dpr;
  const xCur = isTv ? (L % 2 === 0 ? W * 0.10 : W * 0.90) : W / 2;
  const aCur = isTv ? (L % 2 === 0 ? "left" : "right") : "center";
  const xNxt = isTv ? (L % 2 === 0 ? W * 0.90 : W * 0.10) : W / 2;
  const aNxt = isTv ? (L % 2 === 0 ? "right" : "left") : "center";
  const maxW = isTv ? roomW * 0.84 : roomW;

  /* Lead-in countdown dots for upcoming phrase (TV & Sweep karaoke feel!) */
  const paintLeadDots = (leadSec, anchorX, anchorY, align) => {
    if(!(leadSec > 0.1 && leadSec <= 3.1) || !over || mode === "minimal") return;
    const lit = Math.ceil(leadSec);
    const dotR = Math.max(3 * dpr, B * 0.16 * dpr);
    const gap = dotR * 3.1;
    const baseX = align === "left" ? anchorX - gap * 3.2 : align === "right" ? anchorX + gap * 1.1 : W / 2 - gap;
    const dy = align === "center" ? anchorY - B * 0.95 * dpr : anchorY;
    g.save();
    for(let i = 0; i < 3; i++){
      const on = i < lit;
      g.beginPath();
      g.arc(baseX + i * gap, dy, dotR, 0, Math.PI * 2);
      g.fillStyle = on ? wipeAcc : "rgba(255,255,255,.22)";
      g.fill();
    }
    g.restore();
  };

  /* 1. UltraStar .txt syllable-timed lyrics with real-time per-syllable wipe! */
  if(c && c.hasLyrics && typeof singPhraseLyrics === "function"){
    const cur = singPhraseLyrics(c, L);
    if(cur){
      let px = pxCur; while(px > 8 && measure(cur.full, px, true) > maxW) px--;
      const widths = cur.segs.map(s => measure(s.text, px, true));
      const totalW = widths.reduce((a, b) => a + b, 0);
      let filledW = 0;
      for(let i = 0; i < cur.segs.length; i++){
        const seg = cur.segs[i], w = widths[i];
        if(t >= seg.t1) filledW += w;
        else if(t > seg.t0 && seg.t1 > seg.t0) filledW += w * Math.max(0, Math.min(1, (t - seg.t0) / (seg.t1 - seg.t0)));
      }
      const frac = totalW > 0 ? filledW / totalW : 0;
      const firstT = cur.segs[0]?.t0 ?? t;
      if(firstT > t) paintLeadDots(firstT - t, xCur, y1, aCur);
      singPaintWipeText(g, cur.full, xCur, y1, px, dpr, fontStack, true, aCur, dimCol, mode === "sweep" || mode === "tv" ? wipeAcc : fillCol, wipeAcc, frac, mode, over, T0.shadow);
      const nxt = singPhraseLyrics(c, L + 1);
      if(nxt && nxt.full){
        let pn = pxNxt; while(pn > 7.5 && measure(nxt.full, pn, false) > maxW) pn--;
        singPaintWipeText(g, nxt.full, xNxt, y2, pn, dpr, fontStack, false, aNxt, dimCol, dimCol, wipeAcc, 0, "plain", over, T0.shadow);
      }
      return true;
    }
  }

  /* 2. LRCLIB synced lyrics with smooth line-duration karaoke sweep! */
  const hasSync = typeof lyr === "object" && lyr && lyr.synced && typeof lyrFor === "string" && lyrFor === S.track?.uri && Array.isArray(lyr.lines) && lyr.lines.length;
  if(!hasSync) return false;
  const idx = typeof lyrIdx === "number" ? lyrIdx : -1;
  const lineCur = idx >= 0 ? lyr.lines[idx] : lyr.lines[0];
  const lineNxt = idx >= 0 ? lyr.lines[idx + 1] : lyr.lines[1];
  const curTxt = lineCur?.text || "";
  const nxtTxt = lineNxt?.text || "";
  let frac = 0;
  if(idx >= 0 && lineCur){
    const t0 = Number(lineCur.t) || 0;
    const t1 = lineNxt && Number(lineNxt.t) > t0 ? Number(lineNxt.t) : t0 + 3.6;
    const nowPos = (typeof S === "object" && S && Number.isFinite(S.pos)) ? S.pos : t;
    frac = Math.max(0, Math.min(1, (nowPos - t0) / Math.max(0.4, t1 - t0)));
  }else if(lineCur && Number(lineCur.t) > 0){
    const nowPos = (typeof S === "object" && S && Number.isFinite(S.pos)) ? S.pos : 0;
    paintLeadDots(Number(lineCur.t) - nowPos, xCur, y1, aCur);
  }
  if(curTxt){
    let px = pxCur; while(px > 8 && measure(curTxt, px, true) > maxW) px--;
    singPaintWipeText(g, curTxt, xCur, y1, px, dpr, fontStack, true, aCur, dimCol, idx >= 0 ? (mode === "sweep" || mode === "tv" ? wipeAcc : fillCol) : wipeAcc, wipeAcc, idx >= 0 ? frac : 0, mode, over, T0.shadow);
  }
  if(nxtTxt){
    let pn = pxNxt; while(pn > 7.5 && measure(nxtTxt, pn, false) > maxW) pn--;
    singPaintWipeText(g, nxtTxt, xNxt, y2, pn, dpr, fontStack, false, aNxt, dimCol, dimCol, wipeAcc, 0, "plain", over, T0.shadow);
  }
  return !!(curTxt || nxtTxt);
}

/* ---------- Floating Karaoke Style Picker & Slot Mixer (#sng_style_pop) ---------- */
let singStylePopTab = "presets";

function singStylePopClose(){
  const pop = $("#sng_style_pop");
  if(pop) pop.classList.remove("show");
  const btn = $("#sst_look");
  if(btn) btn.setAttribute?.("aria-expanded", "false");
}

function singStylePopEnsure(){
  if(typeof document === "undefined") return null;
  const ov = $("#sngov");
  if(!ov) return null;
  let pop = $("#sng_style_pop");
  if(!pop){
    pop = document.createElement("div");
    pop.id = "sng_style_pop";
    pop.setAttribute("role", "dialog");
    pop.setAttribute("aria-label", "Karaoke Styling & Slot Mixer");
    for(const evName of ["pointerdown", "pointerup", "click", "dblclick"]){
      pop.addEventListener?.(evName, ev => ev.stopPropagation());
    }
    ov.append(pop);
  }
  return pop;
}

function singStylePopRender(){
  const pop = singStylePopEnsure();
  if(!pop) return;
  const cur = singLookResolve();
  const mix = singLookMixGet();
  const userList = singLookUserList();
  const allPresets = [...SING_LOOK_ORDER.map(k => SING_LOOK_THEMES[k]), ...userList];

  let bodyHtml = "";
  if(singStylePopTab === "presets"){
    const cards = allPresets.map(th => {
      const active = th.id === cur.id && !cur.hasMix;
      const sw = (th.swatch || ["#0e1220","#fbbf24","#34d399"]).map(c => `<i style="background:${singStudioEsc(c)}"></i>`).join("");
      const delBtn = th.user ? `<button type="button" class="ssp_del" data-del-style="${singStudioEsc(th.id)}" title="Delete custom styling">×</button>` : "";
      return `<div class="ssp_card${active ? " on" : ""}" data-pick-style="${singStudioEsc(th.id)}" role="button" tabindex="0">
        <div class="ssp_card_top"><span class="ssp_sw">${sw}</span><b class="ssp_name">${singStudioEsc(th.name)}</b>${delBtn}</div>
        <div class="ssp_tag">${singStudioEsc(th.tagline || "Custom mix")}</div>
      </div>`;
    }).join("");
    bodyHtml = `<div class="ssp_grid">${cards}</div>`;
  }else{
    const baseDef = singLookDef(cur.id);
    const rows = SING_LOOK_SLOTS.map(sl => {
      const curVal = mix[sl.id] || "";
      const baseVal = baseDef.parts?.[sl.id] || "";
      const baseLbl = (sl.opts.find(o => o[0] === baseVal) || [baseVal, baseVal])[1];
      const optsHtml = `<option value="">Theme default (${singStudioEsc(baseLbl)})</option>` +
        sl.opts.map(([v, l]) => `<option value="${singStudioEsc(v)}"${curVal === v ? " selected" : ""}>${singStudioEsc(l)}</option>`).join("");
      return `<label class="ssp_slot${curVal ? " over" : ""}"><span>${singStudioEsc(sl.label)}</span><select data-mix-slot="${singStudioEsc(sl.id)}">${optsHtml}</select></label>`;
    }).join("");
    bodyHtml = `<div class="ssp_mixer">
      ${rows}
      <label class="ssp_slot${mix.callout ? " over" : ""}"><span>Hype Word</span><input id="ssp_callout" type="text" maxlength="24" value="${singStudioEsc(mix.callout || "")}" placeholder="${singStudioEsc(baseDef.callout || "ENCORE!")}"></label>
      <div class="ssp_mix_acts">
        <input id="ssp_save_name" type="text" maxlength="24" placeholder="Name custom mix…">
        <button type="button" id="ssp_save_btn" class="on">Save Mix</button>
        <button type="button" id="ssp_reset_btn"${cur.hasMix ? "" : " disabled"}>Reset</button>
      </div>
    </div>`;
  }

  pop.innerHTML = `<div class="ssp_hd">
    <div class="ssp_ttl"><span class="ssp_dot" style="background:${singStudioEsc(cur.swatch[1])}"></span><b>Karaoke Styling</b><small>${singStudioEsc(cur.name)}${cur.hasMix ? " · Mixed" : ""}</small></div>
    <div class="ssp_hd_acts">
      <button type="button" id="ssp_shuffle" title="Shuffle all 6 slots for a surprise karaoke look">🎲 Mix</button>
      <button type="button" id="ssp_close" aria-label="Close styling picker">✕</button>
    </div>
  </div>
  <div class="ssp_tabs" role="tablist">
    <button type="button" role="tab" data-ssp-tab="presets" class="${singStylePopTab === "presets" ? "on" : ""}" aria-selected="${singStylePopTab === "presets"}">Presets (${allPresets.length})</button>
    <button type="button" role="tab" data-ssp-tab="mix" class="${singStylePopTab === "mix" ? "on" : ""}" aria-selected="${singStylePopTab === "mix"}">Mix Slots${cur.hasMix ? " ●" : ""}</button>
  </div>
  <div class="ssp_body">${bodyHtml}</div>`;

  pop.querySelectorAll("[data-ssp-tab]").forEach(b => {
    b.onclick = () => { singStylePopTab = b.dataset.sspTab || "presets"; singStylePopRender(); };
  });
  const shuf = pop.querySelector("#ssp_shuffle");
  if(shuf) shuf.onclick = () => { singLookShuffle(); singStylePopRender(); };
  const cls = pop.querySelector("#ssp_close");
  if(cls) cls.onclick = () => singStylePopClose();

  pop.querySelectorAll("[data-pick-style]").forEach(card => {
    const go = () => { singLookSet(card.dataset.pickStyle); singStylePopRender(); };
    card.onclick = ev => { if(ev.target?.closest?.("[data-del-style]")) return; go(); };
    card.onkeydown = ev => { if(ev.key === "Enter" || ev.key === " "){ ev.preventDefault(); go(); } };
  });
  pop.querySelectorAll("[data-del-style]").forEach(btn => {
    btn.onclick = ev => { ev.stopPropagation(); singLookDeleteCustom(btn.dataset.delStyle); singStylePopRender(); };
  });
  pop.querySelectorAll("[data-mix-slot]").forEach(sel => {
    sel.onchange = () => { singLookMixSet(sel.dataset.mixSlot, sel.value); };
  });
  const callIn = pop.querySelector("#ssp_callout");
  if(callIn) callIn.onchange = () => { singLookMixSet("callout", callIn.value); };
  const saveBtn = pop.querySelector("#ssp_save_btn");
  if(saveBtn){
    saveBtn.onclick = () => {
      const nm = pop.querySelector("#ssp_save_name")?.value?.trim() || (cur.name + " Mix");
      singLookSaveCustom(nm);
      singStylePopTab = "presets";
      singStylePopRender();
    };
  }
  const rstBtn = pop.querySelector("#ssp_reset_btn");
  if(rstBtn) rstBtn.onclick = () => { singLookMixReset(); singStylePopRender(); };
}

function singStylePopToggle(force){
  const pop = singStylePopEnsure();
  if(!pop) return;
  const open = typeof force === "boolean" ? force : !pop.classList.contains("show");
  if(open){
    singStylePopRender();
    pop.classList.add("show");
  }else{
    pop.classList.remove("show");
  }
  const btn = $("#sst_look");
  if(btn) btn.setAttribute?.("aria-expanded", open ? "true" : "false");
}
