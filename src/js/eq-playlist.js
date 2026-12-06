"use strict";
/* DayAmp 10-band Equalizer (Web Audio biquads + live FFT spline graph + custom presets
 * + DayDeck DSP Rack), accessible vertical slider widget, Playlist rows/filtering,
 * offline-first local library/favorites/Up-Next queue/recent/search/device engine,
 * .m3u/.m3u8 import & export, and Spotify library loaders.
 */
/* ================= equalizer (live Web Audio filters on local files; visual-only on Spotify) ================= */
const bands = ["60","170","310","600","1K","3K","6K","12K","14K","16K"];
const PRESETS = { Flat:[0,0,0,0,0,0,0,0,0,0], Rock:[5,3,-3,-5,-2,2,5,6,6,6], Pop:[-1,3,5,5,3,-1,-1,-1,-1,-1], Club:[0,0,4,3,3,3,2,0,0,0], "Full Bass":[6,6,6,3,1,-3,-5,-6,-6,-6], Techno:[5,3,0,-3,-3,0,5,6,6,5],
  Acoustic:[3,2,1,1,2,2,3,4,3,2], Jazz:[3,2,1,2,-1,-1,0,1,2,3], "Late Night":[2,1,0,-1,-2,-1,0,1,2,3], "Bass & Treble":[6,5,2,-2,-3,-2,2,5,6,6] };
const EQ_CUSTOM_MAX = 24;
const rawEq = LS.get("ra_eq");
let eqVals = Array.isArray(rawEq) && rawEq.length === 10 && rawEq.every(n => Number.isFinite(Number(n)))
  ? rawEq.map(n => clampNum(n, -12, 12, 0))
  : PRESETS.Flat.slice();
let preamp = Math.round(clampNum(LS.get("ra_pre"), -12, 12, 0));

const eqNumOk = x => typeof x === "number" && Number.isFinite(x);
const eqBadKey = k => !k || k === "__proto__" || k === "constructor" || k === "prototype" || Object.hasOwn(PRESETS, k);

function eqCustomGet(){
  const raw = plainObj(LS.get("ra_eqcustom")), out = Object.create(null);
  let n = 0;
  for(const k of Object.keys(raw)){
    if(n >= EQ_CUSTOM_MAX) break;
    const clean = String(k).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 32);
    if(eqBadKey(clean)) continue;
    const v = raw[k];
    const arr = Array.isArray(v) ? v : (v && Array.isArray(v.b) ? v.b : null);
    if(!arr || arr.length !== 10 || !arr.every(eqNumOk)) continue;
    const p = v && !Array.isArray(v) && eqNumOk(v.p) ? Math.round(clampNum(v.p, -12, 12, 0)) : 0;
    out[clean] = { b:arr.map(x => Math.round(clampNum(x, -12, 12, 0))), p };
    n++;
  }
  return out;
}
function eqSaveCustomPreset(name, vals = eqVals, pre = preamp){
  const clean = String(name ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 32);
  if(eqBadKey(clean)) return false;
  if(!Array.isArray(vals) || vals.length !== 10 || !vals.every(eqNumOk)) return false;
  const safePre = eqNumOk(pre) ? Math.round(clampNum(pre, -12, 12, 0)) : 0;
  const cust = eqCustomGet();
  const keys = Object.keys(cust);
  if(!Object.hasOwn(cust, clean) && keys.length >= EQ_CUSTOM_MAX) delete cust[keys[0]];
  cust[clean] = { b:vals.map(x => Math.round(clampNum(x, -12, 12, 0))), p:safePre };
  const plain = {};
  for(const k of Object.keys(cust)) plain[k] = cust[k];
  if(!LS.set("ra_eqcustom", plain)){
    if(typeof flash === "function") flash("Browser storage full — custom EQ preset could not be saved");
    return false;
  }
  activePresetName = clean;
  if(typeof flashTitle === "function") flashTitle("SAVED EQ: " + clean.toUpperCase());
  eqSyncBadge();
  return true;
}
function eqDeleteCustomPreset(name){
  if(typeof name !== "string" || !name) return false;
  const cust = eqCustomGet();
  if(!Object.hasOwn(cust, name)) return false;
  delete cust[name];
  const plain = {};
  for(const k of Object.keys(cust)) plain[k] = cust[k];
  LS.set("ra_eqcustom", plain);
  if(activePresetName === name) activePresetName = "";
  if(typeof flashTitle === "function") flashTitle("DELETED EQ: " + name.toUpperCase());
  eqSyncBadge();
  return true;
}

function eqMatchPresetName(){
  for(const n of Object.keys(PRESETS)){
    if(PRESETS[n].every((v, i) => v === eqVals[i])) return n;
  }
  const cust = eqCustomGet();
  for(const n of Object.keys(cust)){
    if(cust[n].p === preamp && cust[n].b.every((v, i) => v === eqVals[i])) return n;
  }
  return "";
}
let activePresetName = eqMatchPresetName();
let presetIdx = Math.max(0, Object.keys(PRESETS).indexOf(activePresetName));

function eqSaveAuto(){ if(!$("#eqauto")?.classList.contains("on") || !S.track?.uri) return; const m = plainObj(LS.get("ra_eqmap")); m[S.track.uri] = { p:preamp, b:eqVals.slice() }; const ks = Object.keys(m); if(ks.length > 150) delete m[ks[0]]; LS.set("ra_eqmap", m); }
function eqAutoLoad(uri){ if(!$("#eqauto")?.classList.contains("on") || !uri) return; const s = plainObj(LS.get("ra_eqmap"))[uri]; if(!s || !Array.isArray(s.b) || s.b.length !== 10 || !s.b.every(n => Number.isFinite(Number(n)))) return; preamp = Math.round(clampNum(s.p, -12, 12, 0)); eqVals = s.b.map(n => clampNum(n, -12, 12, 0)); activePresetName = eqMatchPresetName(); eqPreEl?._draw(); eqEls.forEach(e=>e._draw()); drawEQ(); if(typeof locApplyEq === "function") locApplyEq(); eqSyncBadge(); }

function vslider(left, get, set, label){
  const el = document.createElement("div"); el.className = "vs"; el.style.left = left+"px";
  el.tabIndex = 0;
  el.setAttribute("role", "slider");
  el.setAttribute("aria-label", label || "EQ band");
  el.setAttribute("aria-valuemin", "-12");
  el.setAttribute("aria-valuemax", "12");
  el.innerHTML = '<div class="trk"></div><div class="fill"></div><div class="knob"></div>';
  const knob = el.querySelector(".knob"), fill = el.querySelector(".fill");
  const draw = () => {
    const v = get(), y = (1 - (v+12)/24) * 63;
    knob.style.top = y+"px";
    el.style.setProperty("--f", Math.round((v+12)/24*27));
    el.style.setProperty("--k", 1 - (v+12)/24);
    fill.style.top = Math.min(y,31.5)+"px";
    fill.style.bottom = (63-Math.max(y,31.5))+"px";
    fill.style.background = v >= 0 ? "var(--acc)" : "var(--on)";
    const sgn = v > 0 ? "+" : "";
    el.setAttribute("aria-valuenow", String(v));
    el.setAttribute("aria-valuetext", sgn + v + " dB");
    el.title = (label || "EQ") + ": " + sgn + v + " dB (double-click to reset · wheel or arrows to nudge)";
  };
  const val = e => { const r = el.getBoundingClientRect(); let v = r.height > 0 ? 12 - ((e.clientY-r.top)/r.height)*24 : get(); v = Math.max(-12, Math.min(12, v)); return Math.abs(v) < 1 ? 0 : Math.round(v); };
  const persist = () => { LS.set("ra_eq", eqVals); LS.set("ra_pre", preamp); eqSaveAuto(); };
  const apply = v => {
    const cv = Math.max(-12, Math.min(12, Math.round(v)));
    activePresetName = "";
    set(cv); draw(); drawEQ();
    if(typeof locApplyEq === "function") locApplyEq();
    eqSyncBadge();
  };
  const finish = () => { if(!el._d) return; el._d = false; persist(); };
  el.addEventListener("pointerdown", e => { el.setPointerCapture(e.pointerId); el._d = true; apply(val(e)); });
  el.addEventListener("pointermove", e => { if(el._d) apply(val(e)); });
  el.addEventListener("pointerup", finish);
  el.addEventListener("pointercancel", finish);
  el.addEventListener("lostpointercapture", finish);
  el.addEventListener("dblclick", e => { e.preventDefault(); e.stopPropagation(); apply(0); persist(); });
  el.addEventListener("wheel", e => {
    e.preventDefault(); e.stopPropagation();
    apply(get() + (e.deltaY < 0 ? 1 : -1));
    persist();
  }, { passive:false });
  el.addEventListener("keydown", e => {
    let next = null;
    if(e.key === "ArrowUp" || e.key === "ArrowRight") next = get() + 1;
    else if(e.key === "ArrowDown" || e.key === "ArrowLeft") next = get() - 1;
    else if(e.key === "PageUp") next = get() + 3;
    else if(e.key === "PageDown") next = get() - 3;
    else if(e.key === "Home" || e.key === "End" || e.key === "0") next = 0;
    if(next === null) return;
    e.preventDefault(); e.stopPropagation();
    apply(next); persist();
  });
  $("#eqsliders").appendChild(el); draw(); el._draw = draw; return el;
}
const eqEls = [];
const eqPreEl = vslider(21, ()=>preamp, v=>{ preamp=v; flashTitle("PREAMP: "+(v>0?"+":"")+v+" DB"); }, "Preamp");
{ const l=document.createElement("div"); l.className="eqlab"; l.style.left="17px"; l.textContent="PRE"; $("#eqsliders").appendChild(l); }
bands.forEach((b,i) => { const x = 78 + i*18;
  eqEls.push(vslider(x, ()=>eqVals[i], v=>{ eqVals[i]=v; flashTitle("EQ: "+b+"HZ "+(v>0?"+":"")+v+" DB"); }, b + " Hz EQ band"));
  const l = document.createElement("div"); l.className = "eqlab"; l.style.left = (x-4)+"px"; l.textContent = b; $("#eqsliders").appendChild(l); });

const eqGraphEl = $("#eqgraph");
const eg = eqGraphEl?.getContext ? eqGraphEl.getContext("2d") : null;
function drawEQ(){
  if(!eg) return;
  const W = 113, H = 19, mid = 9;
  eg.clearRect(0, 0, W, H);
  const on = !!$("#eqon")?.classList.contains("on");
  /* subtle +/-6 dB and 0 dB reference grid */
  eg.fillStyle = T.dim;
  eg.fillRect(0, mid, W, 1);
  for(let x = 2; x < W; x += 4){ eg.fillRect(x, 4, 1, 1); eg.fillRect(x, 14, 1, 1); }

  /* live FFT spectrum underlay when audio is playing */
  if(typeof an !== "undefined" && an && typeof fbuf !== "undefined" && fbuf && S.playing && !isSpoilerMasked()){
    try{
      if(typeof an.getByteFrequencyData === "function") an.getByteFrequencyData(fbuf);
      const bars = 28, prevAlpha = eg.globalAlpha;
      eg.fillStyle = T.vis?.[2] || T.on;
      eg.globalAlpha = on ? 0.34 : 0.16;
      for(let b = 0; b < bars; b++){
        const idx = Math.min(fbuf.length - 1, Math.floor(Math.pow(b / bars, 1.35) * (fbuf.length * 0.72)));
        const amp = (fbuf[idx] || 0) / 255;
        const bh = Math.max(0, Math.round(amp * (H - 2)));
        if(bh > 0) eg.fillRect(1 + b * 4, H - bh, 3, bh);
      }
      eg.globalAlpha = Number.isFinite(prevAlpha) ? prevAlpha : 1;
    }catch{}
  }

  /* Catmull-Rom response curve across all 10 bands */
  const pts = eqVals.map((v,i) => [2 + i * 12, mid - v * 0.7]);
  const ys = new Array(W);
  for(let x = 0; x < W; x++){
    const fi = Math.max(0, Math.min(8.999, (x - 2) / 12)), i = Math.floor(fi), f = fi - i;
    const p0 = pts[Math.max(0, i - 1)][1], p1 = pts[i][1], p2 = pts[i + 1][1], p3 = pts[Math.min(9, i + 2)][1];
    const y = 0.5 * ((2 * p1) + (-p0 + p2) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (-p0 + 3 * p1 - 3 * p2 + p3) * f * f * f);
    ys[x] = Math.max(0.5, Math.min(H - 1.5, y));
  }

  if(!on){
    const prevAlpha = eg.globalAlpha;
    eg.globalAlpha = 0.45;
    eg.fillStyle = T.dim;
    for(let x = 0; x < W; x += 2) eg.fillRect(x, Math.round(ys[x]), 1, 1);
    eg.globalAlpha = Number.isFinite(prevAlpha) ? prevAlpha : 1;
    return;
  }

  if(typeof eg.beginPath === "function" && typeof eg.moveTo === "function" && typeof eg.lineTo === "function" && typeof eg.stroke === "function"){
    const prevAlpha = eg.globalAlpha;
    if(typeof eg.fill === "function" && typeof eg.closePath === "function"){
      eg.beginPath();
      eg.moveTo(0, mid);
      for(let x = 0; x < W; x++) eg.lineTo(x, ys[x]);
      eg.lineTo(W - 1, mid);
      eg.closePath();
      eg.fillStyle = T.vis?.[1] || T.on;
      eg.globalAlpha = 0.22;
      eg.fill();
      eg.globalAlpha = Number.isFinite(prevAlpha) ? prevAlpha : 1;
    }
    eg.beginPath();
    eg.moveTo(0, ys[0]);
    for(let x = 1; x < W; x++) eg.lineTo(x, ys[x]);
    eg.strokeStyle = T.vis?.[1] || T.on;
    eg.lineWidth = 1.25;
    eg.stroke();
  } else {
    eg.fillStyle = T.vis?.[1] || T.on;
    for(let x = 0; x < W; x++) eg.fillRect(x, Math.round(ys[x]), 1, 1);
  }
}
if(LS.get("ra_eqon") === false) $("#eqon")?.classList.remove("on");
if(LS.get("ra_eqauto") === true) $("#eqauto")?.classList.add("on");
setInterval(() => {
  if(typeof document !== "undefined" && !document.hidden && typeof vis === "object" && vis.eq && S.playing && typeof an !== "undefined" && an && !isSpoilerMasked()) drawEQ();
}, 90);

function eqResetFlat(){
  preamp = 0;
  eqVals = PRESETS.Flat.slice();
  presetIdx = 0;
  activePresetName = "Flat";
  eqPreEl?._draw();
  eqEls.forEach(e => e._draw());
  drawEQ();
  LS.set("ra_eq", eqVals);
  LS.set("ra_pre", preamp);
  eqSaveAuto();
  if(typeof locApplyEq === "function") locApplyEq();
  flashTitle("EQ: FLAT (0 DB)");
  eqSyncBadge();
  return true;
}

function applyEqPreset(name){
  if(typeof name !== "string") return false;
  if(Object.hasOwn(PRESETS, name)){
    const names = Object.keys(PRESETS);
    presetIdx = names.indexOf(name);
    activePresetName = name;
    eqVals = PRESETS[name].slice();
    eqEls.forEach(e => e._draw());
    drawEQ();
    LS.set("ra_eq", eqVals);
    eqSaveAuto();
    if(typeof locApplyEq === "function") locApplyEq();
    flashTitle("PRESET: " + name.toUpperCase());
    eqSyncBadge();
    return true;
  }
  const cust = eqCustomGet();
  if(Object.hasOwn(cust, name)){
    activePresetName = name;
    eqVals = cust[name].b.slice();
    preamp = cust[name].p;
    eqPreEl?._draw();
    eqEls.forEach(e => e._draw());
    drawEQ();
    LS.set("ra_eq", eqVals);
    LS.set("ra_pre", preamp);
    eqSaveAuto();
    if(typeof locApplyEq === "function") locApplyEq();
    flashTitle("CUSTOM EQ: " + name.toUpperCase());
    eqSyncBadge();
    return true;
  }
  return false;
}

function eqMenuAnchor(ev, fallbackEl){
  if(ev && Number.isFinite(ev.clientX) && Number.isFinite(ev.clientY) && (ev.clientX || ev.clientY)) return ev;
  const r = fallbackEl?.getBoundingClientRect?.();
  return { clientX: r ? r.left : 24, clientY: r ? r.bottom + 2 : 24, currentTarget: fallbackEl || null, stopPropagation(){} };
}

/* Inject compact DSP FX badge into #eq without modifying index.html */
let eqDspBtn = $("#eqdsp");
if(!eqDspBtn && $("#eq") && typeof document.createElement === "function"){
  eqDspBtn = document.createElement("div");
  eqDspBtn.id = "eqdsp";
  eqDspBtn.className = "abs tog";
  eqDspBtn.textContent = "FX";
  eqDspBtn.setAttribute("role", "button");
  eqDspBtn.setAttribute("aria-label", "DayDeck DSP Rack & EQ Presets");
  $("#eq").appendChild(eqDspBtn);
}

function eqSyncBadge(){
  const d = typeof locGetDspState === "function" ? locGetDspState() : { limiter:true, bassBoost:false, stereoWidth:1, speed:1, pitchLock:true, loopA:null, loopB:null, active:false };
  const fxActive = d.bassBoost || Math.abs(d.stereoWidth - 1) > 0.01 || Math.abs(d.speed - 1) > 0.005 || d.loopA !== null;
  const modeTxt = d.active ? "DSP Active (Local Audio)" : "Visual Only (Spotify SDK — DSP activates on local files)";
  const dspParts = [];
  if(d.limiter) dspParts.push("Limiter");
  if(d.bassBoost) dspParts.push("Bass+6dB");
  if(Math.abs(d.stereoWidth - 1) > 0.01) dspParts.push(d.stereoWidth <= 0.01 ? "Mono" : "Width " + Math.round(d.stereoWidth * 100) + "%");
  if(Math.abs(d.speed - 1) > 0.005) dspParts.push(d.speed.toFixed(2) + "x" + (d.pitchLock ? "" : " Varispeed"));
  if(d.loopA !== null) dspParts.push("A-B Loop");
  const summary = modeTxt + (dspParts.length ? " · " + dspParts.join(" · ") : "");
  if(eqDspBtn){
    eqDspBtn.classList.toggle("on", d.active && (fxActive || d.limiter));
    eqDspBtn.title = "DayDeck DSP Rack — " + summary;
  }
  const preBtn = $("#eqpre");
  if(preBtn){
    preBtn.classList.toggle("on", !!activePresetName && activePresetName !== "Flat");
    preBtn.title = "EQ Presets & DSP Rack (" + (activePresetName || "Custom") + ") — " + modeTxt;
  }
}

function eqDismissModal(cleanupFn){
  const body = $("#setupBody"), setup = $("#setup");
  if(typeof cleanupFn === "function") cleanupFn();
  if(body) body.innerHTML = "";
  if(typeof closeSetupModal === "function") closeSetupModal();
  else setup?.classList?.remove("show");
}

function eqOpenSavePresetModal(){
  if(typeof resetBonusCleanup === "function") resetBonusCleanup(null);
  const setup = $("#setup"), hd = $("#setup .h"), body = $("#setupBody");
  if(!setup || !body) return;
  if(hd) hd.textContent = "DayEQ — Save Custom Preset";
  const curveTxt = "Pre " + (preamp >= 0 ? "+" : "") + preamp + " dB · " + eqVals.map((v, i) => bands[i] + ":" + (v > 0 ? "+" : "") + v).join(" ");
  body.innerHTML = `<div class="eq_modal" id="eq_save_wrap">
    <p class="eq_modal_sub">Save your current 10-band curve and preamp level for instant recall in DayEQ.</p>
    <div class="eq_modal_curve" id="eqp_curve"></div>
    <label class="eq_modal_lbl" for="eqp_name">Preset Name (max 32 chars)</label>
    <input id="eqp_name" type="text" maxlength="32" placeholder="e.g. Late Night Vinyl, Warm Studio…" autocomplete="off">
    <div class="eq_modal_err" id="eqp_err" hidden></div>
    <div class="eq_modal_btns"><button type="button" id="eqp_save" class="eq_pri">Save Preset</button><button type="button" id="cl">Close</button></div>
  </div>`;
  const curveEl = $("#eqp_curve"), inp = $("#eqp_name"), errEl = $("#eqp_err");
  if(curveEl) curveEl.textContent = curveTxt;
  let focusTid = 0;
  const cancelFocus = () => { if(focusTid){ clearTimeout(focusTid); focusTid = 0; } };
  if(typeof resetBonusCleanup === "function") resetBonusCleanup(cancelFocus);
  const close = () => eqDismissModal(cancelFocus);
  const submit = () => {
    const raw = (inp?.value || "").trim();
    if(!raw){ if(errEl){ errEl.textContent = "Enter a preset name first."; errEl.hidden = false; } inp?.focus(); return; }
    if(Object.hasOwn(PRESETS, raw)){ if(errEl){ errEl.textContent = "That matches a built-in preset name — pick a distinct custom name."; errEl.hidden = false; } inp?.focus(); return; }
    if(!eqSaveCustomPreset(raw, eqVals, preamp)){ if(errEl){ errEl.textContent = "Could not save that preset name."; errEl.hidden = false; } return; }
    close();
    flash("Saved custom DayEQ preset: " + raw);
  };
  $("#eqp_save")?.addEventListener("click", submit);
  inp?.addEventListener("keydown", e => { if(e.key === "Enter"){ e.preventDefault(); submit(); } });
  $("#cl")?.addEventListener("click", close);
  setup.classList.add("show");
  focusTid = setTimeout(() => { focusTid = 0; if(setup.classList.contains("show")) inp?.focus(); }, 20);
}

function openEqMenu(ev){
  if(typeof showMenu !== "function") return;
  const anchor = eqMenuAnchor(ev, $("#eqpre") || eqDspBtn);
  const d = typeof locGetDspState === "function" ? locGetDspState() : { limiter:true, bassBoost:false, stereoWidth:1, speed:1, pitchLock:true, loopA:null, loopB:null, active:false };
  const builtIns = Object.keys(PRESETS);
  const customItems = () => {
    const cust = eqCustomGet(), names = Object.keys(cust);
    const items = [
      { label:"Save Current Curve as Preset…", note:"NEW", fn:eqOpenSavePresetModal }
    ];
    if(names.length){
      items.push({ hr:1 });
      for(const n of names){
        items.push({ label:n, on:() => activePresetName === n, note:(cust[n].p ? (cust[n].p > 0 ? "+" : "") + cust[n].p + "dB" : ""), fn:() => applyEqPreset(n) });
      }
      items.push({ hr:1 }, { sub:"Delete Custom Preset", note:String(names.length), items:() => Object.keys(eqCustomGet()).map(n => ({ label:"Delete “" + n + "”", fn:() => { eqDeleteCustomPreset(n); flash("Deleted custom preset: " + n); } })) });
    }
    return items;
  };
  const widthLabel = () => { const p = Math.round((typeof locGetDspState === "function" ? locGetDspState().stereoWidth : 1) * 100); return p === 0 ? "MONO" : p + "%"; };
  const speedLabel = () => { const st = typeof locGetDspState === "function" ? locGetDspState() : d; return st.speed.toFixed(2) + "x" + (st.pitchLock ? "" : " ~"); };
  const loopLabel = () => { const st = typeof locGetDspState === "function" ? locGetDspState() : d; return st.loopA !== null && st.loopB !== null ? fmt(st.loopA) + "-" + fmt(st.loopB) : st.loopA !== null ? "A:" + fmt(st.loopA) : "OFF"; };

  showMenu(anchor, [
    { hd:() => (typeof loc === "object" && loc.on) ? "DAYEQ · DSP ACTIVE (LOCAL)" : "DAYEQ · VISUAL ONLY (SPOTIFY)" },
    { label:"Reset Flat (0 dB)", note:"0 dB", fn:eqResetFlat },
    { label:"10-Band EQ Enabled", on:() => !!$("#eqon")?.classList.contains("on"), stay:true, fn:() => $("#eqon")?.click() },
    { label:"Auto-Load EQ per Track", on:() => !!$("#eqauto")?.classList.contains("on"), stay:true, fn:() => $("#eqauto")?.click() },
    { hr:1 },
    { sub:"Built-in EQ Presets", note:() => Object.hasOwn(PRESETS, activePresetName) ? activePresetName : String(builtIns.length),
      items:() => builtIns.map(n => ({ label:n, on:() => activePresetName === n, fn:() => applyEqPreset(n) })) },
    { sub:"Custom User Presets", note:() => { const c = Object.keys(eqCustomGet()).length; return c ? c + " saved" : "SAVE"; }, items:customItems },
    { hr:1 },
    { hd:() => (typeof loc === "object" && loc.on) ? "DAYDECK DSP RACK (LIVE)" : "DAYDECK DSP RACK (LOCAL FILES)" },
    { label:"Soft Limiter (Anti-Clip)", on:() => typeof locGetDspState === "function" && locGetDspState().limiter, note:"SAFE", stay:true,
      fn:() => { if(typeof locSetLimiter === "function") locSetLimiter(!locGetDspState().limiter); } },
    { label:"Bass Boost (+6 dB @ 85 Hz)", on:() => typeof locGetDspState === "function" && locGetDspState().bassBoost, stay:true,
      fn:() => { if(typeof locSetBassBoost === "function") locSetBassBoost(!locGetDspState().bassBoost); } },
    { sub:"Stereo Width", note:widthLabel, items:() => [
      { label:"0% — Mono Sum", on:() => locGetDspState().stereoWidth <= 0.01, stay:true, fn:() => locSetStereoWidth(0) },
      { label:"50% — Narrow Stage", on:() => Math.abs(locGetDspState().stereoWidth - 0.5) < 0.05, stay:true, fn:() => locSetStereoWidth(0.5) },
      { label:"100% — Normal Stereo", on:() => Math.abs(locGetDspState().stereoWidth - 1.0) < 0.05, stay:true, fn:() => locSetStereoWidth(1.0) },
      { label:"140% — Wide Stereo", on:() => locGetDspState().stereoWidth >= 1.35, stay:true, fn:() => locSetStereoWidth(1.4) }
    ] },
    { sub:"Playback Speed & Pitch", note:speedLabel, items:() => [
      { label:"0.50x — Half Speed", on:() => Math.abs(locGetDspState().speed - 0.5) < 0.01, stay:true, fn:() => locSetSpeed(0.5) },
      { label:"0.75x — Practice", on:() => Math.abs(locGetDspState().speed - 0.75) < 0.01, stay:true, fn:() => locSetSpeed(0.75) },
      { label:"0.85x — Slowed (Pitch Unlock)", on:() => Math.abs(locGetDspState().speed - 0.85) < 0.01 && !locGetDspState().pitchLock, stay:true, fn:() => locSetSpeed(0.85, false) },
      { label:"1.00x — Normal Speed", on:() => Math.abs(locGetDspState().speed - 1.0) < 0.01 && locGetDspState().pitchLock, stay:true, fn:() => locSetSpeed(1.0, true) },
      { label:"1.25x — Brisk (Pitch Lock)", on:() => Math.abs(locGetDspState().speed - 1.25) < 0.01 && locGetDspState().pitchLock, stay:true, fn:() => locSetSpeed(1.25, true) },
      { label:"1.25x — Nightcore (Pitch Unlock)", on:() => Math.abs(locGetDspState().speed - 1.25) < 0.01 && !locGetDspState().pitchLock, stay:true, fn:() => locSetSpeed(1.25, false) },
      { label:"1.50x — Fast", on:() => Math.abs(locGetDspState().speed - 1.5) < 0.01, stay:true, fn:() => locSetSpeed(1.5) },
      { label:"2.00x — Double Speed", on:() => Math.abs(locGetDspState().speed - 2.0) < 0.01, stay:true, fn:() => locSetSpeed(2.0) },
      { hr:1 },
      { label:"Preserve Pitch (Time-Stretch)", on:() => locGetDspState().pitchLock, stay:true, fn:() => locSetPitchLock(!locGetDspState().pitchLock) }
    ] },
    { sub:"A-B Loop (Local)", note:loopLabel, items:() => [
      { label:"Set Loop Point A (Now)", note:() => locGetDspState().loopA !== null ? fmt(locGetDspState().loopA) : "", stay:true,
        fn:() => { if(!loc.on || loc.midi) return flash("A-B Loop works on local audio files (not MIDI)"); locSetLoopA(); } },
      { label:"Set Loop Point B (Now)", note:() => locGetDspState().loopB !== null ? fmt(locGetDspState().loopB) : "", stay:true,
        fn:() => { if(!loc.on || loc.midi) return flash("A-B Loop works on local audio files (not MIDI)"); locSetLoopB(); } },
      { hr:1 },
      { label:"Clear A-B Loop", stay:true, fn:() => locClearLoop() }
    ] }
  ]);
}

$("#eqpre").onclick = e => openEqMenu(e);
$("#eqpre").oncontextmenu = e => { e.preventDefault(); openEqMenu(e); };
if(eqDspBtn){
  eqDspBtn.onclick = e => openEqMenu(e);
  eqDspBtn.oncontextmenu = e => { e.preventDefault(); openEqMenu(e); };
}
eqGraphEl?.addEventListener("contextmenu", e => { e.preventDefault(); openEqMenu(e); });
$("#eqon").onclick = function(){ this.classList.toggle("on"); LS.set("ra_eqon", this.classList.contains("on")); drawEQ(); if(typeof locApplyEq === "function") locApplyEq(); eqSyncBadge(); };
$("#eqauto").onclick = function(){ this.classList.toggle("on"); LS.set("ra_eqauto", this.classList.contains("on")); if(this.classList.contains("on")) eqSaveAuto(); flashTitle("EQ AUTO: " + (this.classList.contains("on") ? "ON" : "OFF")); };
eqSyncBadge();

/* ================= pure .m3u / .m3u8 playlist helpers ================= */
function parseM3u(text){
  const lines = String(text ?? "").slice(0, 2 * 1024 * 1024).split(/\r?\n/);
  const entries = [];
  let pending = null;
  for(const raw of lines){
    const line = raw.trim();
    if(!line) continue;
    if(line.startsWith("#")){
      if(/^#EXTINF\s*:/i.test(line)){
        const body = line.slice(line.indexOf(":") + 1);
        const comma = body.indexOf(",");
        const durNum = parseFloat(comma >= 0 ? body.slice(0, comma) : body);
        const info = (comma >= 0 ? body.slice(comma + 1) : "").replace(/[\u0000-\u001f\u007f]/g, " ").trim();
        const m = /^(.+?)\s+-\s+(.+)$/.exec(info);
        pending = {
          duration_ms: Number.isFinite(durNum) && durNum > 0 ? Math.round(durNum * 1000) : 0,
          artists: m ? m[1].trim().slice(0, 180) : "",
          name: (m ? m[2].trim() : info).slice(0, 180)
        };
      }
      continue;
    }
    if(/^(javascript|data|vbscript|blob):/i.test(line) || /[\u0000-\u001f\u007f]/.test(line)){ pending = null; continue; }
    const normPath = line.replace(/\\/g, "/");
    const filename = normPath.split("/").pop() || normPath;
    const base = filename.replace(/\.[^.]*$/, "");
    entries.push({
      path: normPath.slice(0, 512),
      filename: filename.slice(0, 256),
      name: pending?.name || base.slice(0, 180),
      artists: pending?.artists || "",
      duration_ms: pending?.duration_ms || 0
    });
    pending = null;
    if(entries.length >= 5000) break;
  }
  return entries;
}

function buildM3u(tracks){
  const clean = s => String(s ?? "").replace(/[\r\n\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  const out = ["#EXTM3U"];
  for(const t of (Array.isArray(tracks) ? tracks : [])){
    if(!t) continue;
    const durSec = Number.isFinite(t.duration_ms) && t.duration_ms > 0 ? Math.round(t.duration_ms / 1000) : -1;
    const title = clean(t.name || t.file?.name || "Track");
    const artist = clean(t.artists || "");
    const display = artist ? `${artist} - ${title}` : title;
    const filePath = clean(t.file?.webkitRelativePath || t.file?.name || t.path || (title + ".mp3"));
    out.push(`#EXTINF:${durSec},${display}`);
    out.push(filePath);
  }
  return out.join("\n") + "\n";
}

function plExportM3u(){
  if(typeof loc !== "object" || !loc.q.length){ flash("Load local audio files first to export .m3u"); return false; }
  const text = buildM3u(loc.q);
  try{
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type:"audio/x-mpegurl;charset=utf-8" }));
    a.download = "dayamp-playlist.m3u8";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    flash("Exported " + loc.q.length + " local track" + (loc.q.length === 1 ? "" : "s") + " to dayamp-playlist.m3u8");
    return true;
  }catch{
    flash("Couldn't export .m3u playlist in this browser");
    return false;
  }
}

function plImportM3u(text){
  const entries = parseM3u(text);
  if(!entries.length){ flash("That .m3u playlist had no valid track entries"); return { total:0, matched:0, unmatched:0, entries:[] }; }
  if(typeof loc !== "object" || !loc.q.length){
    flash(`Read ${entries.length} .m3u entries — load your music folder first so DayAmp can match those files`);
    return { total:entries.length, matched:0, unmatched:entries.length, entries };
  }
  const byPath = new Map(), byName = new Map(), byMeta = new Map();
  loc.q.forEach(t => {
    const p = (t.file?.webkitRelativePath || t.file?.name || "").replace(/\\/g, "/").toLowerCase();
    const fn = (t.file?.name || "").toLowerCase();
    const mk = ((t.artists || "") + " - " + (t.name || "")).toLowerCase().trim();
    if(p && !byPath.has(p)) byPath.set(p, t);
    if(fn && !byName.has(fn)) byName.set(fn, t);
    if(mk && !byMeta.has(mk)) byMeta.set(mk, t);
  });
  const picked = [], used = new Set();
  for(const e of entries){
    const pKey = e.path.toLowerCase(), fKey = e.filename.toLowerCase();
    const mKey = ((e.artists || "") + " - " + (e.name || "")).toLowerCase().trim();
    const hit = byPath.get(pKey) || byName.get(fKey) || (mKey ? byMeta.get(mKey) : null);
    if(hit && !used.has(hit)){ used.add(hit); picked.push(hit); }
  }
  if(picked.length){
    const curTrack = loc.i >= 0 ? loc.q[loc.i] : null;
    const rest = loc.q.filter(t => !used.has(t));
    loc.q = picked.concat(rest);
    if(curTrack) loc.i = loc.q.indexOf(curTrack);
    loc.history = [];
    if(S.shuffle && loc.q.length > 1 && typeof locBuildShuffleDeck === "function") loc.shufDeck = locBuildShuffleDeck(loc.q.length, loc.i);
    if(typeof locView === "function"){ if(view === "local") locView(); else nav(locView, true); }
  }
  const unmatched = entries.length - picked.length;
  flash(picked.length
    ? `Imported .m3u: ordered ${picked.length} of ${entries.length} tracks` + (unmatched ? ` (${unmatched} not loaded)` : "")
    : `None of the ${entries.length} .m3u entries matched currently loaded files`);
  return { total:entries.length, matched:picked.length, unmatched, entries };
}

function plPickM3u(){
  const inp = Object.assign(document.createElement("input"), { type:"file", accept:".m3u,.m3u8,audio/x-mpegurl,text/plain" });
  inp.onchange = async () => {
    const f = inp.files?.[0]; if(!f) return;
    if(f.size > 2 * 1024 * 1024) return flash("Playlist file is too large (max 2 MB)");
    try{ plImportM3u(await f.text()); }catch{ flash("Couldn't read that .m3u file"); }
  };
  inp.click();
}

/* ================= playlist window ================= */
let view = "lists", stack = [], rows = [], selIdx = -1, nextUrl = null, moreFn = null, curLoad = null, loadingMore = false;
const liked = new Map(); let libOK = true, lastClick = { key:null, t:0 };   // our own double-click: the browser's is lost when the list redraws between the two clicks
function setStat(t){
  setStat._last = t;
  $("#plstat").textContent = isSpoilerMasked() ? "DAYLESS SHIELD ACTIVE - TRACK HIDDEN" : t;
}
function syncPlDevTab(){
  const devTab = $("#plbar [data-view='devices']");
  if(!devTab) return;
  const off = !tok;
  devTab.textContent = off ? "DSP" : "DEVICE";
  devTab.title = off ? "Audio Engine, 10-band EQ & DSP Rack" : "Spotify Playback Devices";
}
function markView(v){ $$("#plbar .tog").forEach(t => t.classList.toggle("on", t.dataset.view === v)); syncPlDevTab(); }
syncPlDevTab();
function nav(fn, push, keepQ){ if(push){ if(curLoad) stack.push(curLoad); } else stack = []; curLoad = fn; if(!keepQ) $("#q").value = ""; nextUrl = null; moreFn = null; fn(); }
const more = (next, fn) => { nextUrl = next || null; moreFn = fn; };
function setView(v){
  if(!LOADERS[v] && v !== "search") v = "lists"; LS.set("ra_view", v);
  if(v === "search"){
    if($("#q").value.trim()){
      if(tok && typeof doSearch === "function") return doSearch();
      return plOfflineSubmitSearch();
    }
    view = v; markView(v); stack = []; curLoad = null; nextUrl = null;
    if(!tok) plLocalSearch("");
    else renderRows([], "Type a search and press Enter");
    $("#q").focus(); return;
  }
  nav(() => { view = v; markView(v); LOADERS[v](); }, false);
}
$$("#plbar .tog").forEach(t => t.onclick = () => setView(t.dataset.view));

/* Inject compact Playlist Tools button (#plops) into #plfoot without touching index.html */
let plOpsBtn = $("#plops");
if(!plOpsBtn && $("#plfoot") && typeof document.createElement === "function"){
  plOpsBtn = document.createElement("div");
  plOpsBtn.id = "plops";
  plOpsBtn.className = "tog";
  plOpsBtn.textContent = "≡";
  plOpsBtn.title = "Playlist & Local Library Tools (Add files, Sort, .m3u, EQ/DSP, Clear)";
  plOpsBtn.setAttribute("role", "button");
  plOpsBtn.setAttribute("aria-label", "Playlist and local library tools");
  plOpsBtn.onclick = e => plOpenToolsMenu(e);
  plOpsBtn.oncontextmenu = e => { e.preventDefault(); plOpenToolsMenu(e); };
  $("#plfoot").appendChild(plOpsBtn);
}

function plOpenToolsMenu(ev){
  if(typeof showMenu !== "function") return;
  const anchor = eqMenuAnchor(ev, plOpsBtn || $("#plfoot"));
  const items = [
    { hd:"DAYDECK PLAYLIST & LIBRARY" },
    { label:"Play files from this PC…", note:"FILES", fn:() => locPick(false) },
    { label:"Play a folder from this PC…", note:"FOLDER", fn:() => locPick(true) },
    { label:"+ Add more files to library…", note:"APPEND", fn:() => locPick(false, true) },
    { hr:1 },
    { sub:"Sort Local Library", note:() => (typeof loc === "object" ? loc.sortMode : "order").toUpperCase(), items:() => [
      { label:"Original Order", on:() => loc.sortMode === "order", fn:() => locSortLibrary("order") },
      { label:"Title (A–Z)", on:() => loc.sortMode === "title", fn:() => locSortLibrary("title") },
      { label:"Artist / Album", on:() => loc.sortMode === "artist", fn:() => locSortLibrary("artist") },
      { label:"Album / Track #", on:() => loc.sortMode === "album", fn:() => locSortLibrary("album") },
      { label:"Year (Newest First)", on:() => loc.sortMode === "year", fn:() => locSortLibrary("year") },
      { label:"Duration (Longest First)", on:() => loc.sortMode === "duration", fn:() => locSortLibrary("duration") }
    ] },
    { label:"Import .m3u / .m3u8 Playlist…", note:"M3U", fn:plPickM3u },
    { label:"Export Local Library as .m3u8", note:() => (loc.q.length ? loc.q.length + " trk" : "EMPTY"), fn:plExportM3u },
    { hr:1 },
    { label:"DayEQ & DSP Rack…", note:"DSP", fn:() => openEqMenu(anchor) }
  ];
  if(typeof loc === "object" && loc.upNext.length){
    items.push({ label:"Clear Up-Next Queue (" + loc.upNext.length + ")", fn:locQueueClear });
  }
  let clearArm = false;
  if(typeof loc === "object" && loc.q.length){
    items.push({ hr:1 }, {
      label:() => clearArm ? ("Confirm Clear All (" + loc.q.length + " tracks) — click again") : ("Clear Local Library (" + loc.q.length + ")"),
      stay:true,
      fn:() => {
        if(!clearArm){ clearArm = true; return; }
        clearArm = false;
        if(typeof menuClose === "function") menuClose();
        locClearLibrary();
      }
    });
  }
  showMenu(anchor, items);
}

function renderRows(list, status){
  rows = list; selIdx = -1; const el = $("#list"); el.innerHTML = "";
  list.forEach((r,i) => {
    const d = document.createElement("div");
    d.className = "row" + (r.dim ? " dim" : "") + (r.singleClick ? " ql" : "");
    d.dataset.i = i;
    if(r.tooltip) d.title = r.tooltip;
    d.innerHTML = `<span class="n"></span><span class="h"></span><span class="t"></span>`;
    d.querySelector(".n").textContent = (r.num ? (i+1)+". " : "") + r.label;
    d.querySelector(".t").textContent = r.right || "";
    const hEl = d.querySelector(".h");
    if(hEl){
      const togFav = e => {
        e?.stopPropagation?.();
        e?.preventDefault?.();
        if(!favIsRowFavoritable(r) || (typeof isSpoilerMasked === "function" && isSpoilerMasked())) return;
        toggleTrackFavorite(r);
      };
      hEl.addEventListener?.("click", togFav);
      hEl.addEventListener?.("keydown", e => {
        if(e.key === "Enter" || e.key === " "){ togFav(e); }
      });
    }
    d.onclick = e => {
      if(e?.target?.closest?.(".h.fav_h")) return;
      if(r.singleClick){ selRow(i); r.act?.(i, e); return; }
      const now = performance.now(), key = r.uri || r.label, dbl = lastClick.key === key && now - lastClick.t < 450;
      lastClick = dbl ? { key:null, t:0 } : { key, t:now };
      selRow(i);
      if(dbl) r.act?.(i, e);
    };
    el.appendChild(d);
  });
  el.scrollTop = 0; highlightCurrent(); paintHearts(); applyFilter(); if(status) setStat(status);
  $("#plmore").style.display = nextUrl ? "" : "none"; $("#plback").style.display = stack.length ? "" : "none";
  fetchHearts();
}
function selRow(i){ selIdx = i; $$("#list .row").forEach((x,j) => x.classList.toggle("sel", j===i)); }
function appendRows(list){ const el = $("#list"), st = el.scrollTop; renderRows(rows.concat(list)); el.scrollTop = st; }
function highlightCurrent(){
  const masked = isSpoilerMasked();
  $$("#list .row").forEach((d,i) => {
    const r = rows[i];
    const isCur = !masked && !!S.track && (r?.kind === "track" || r?.kind === "local") && r.uri === S.track.uri;
    d.classList.toggle("cur", isCur);
  });
}
function applyFilter(){
  const f = view === "search" ? "" : $("#q").value.trim().toLowerCase();
  $$("#list .row").forEach((d,i) => {
    const hay = (rows[i]?.searchText || rows[i]?.label || "").toLowerCase();
    d.style.display = !f || hay.includes(f) ? "" : "none";
  });
}
$("#q").addEventListener("input", () => {
  if(view === "search" && !tok){ plLocalSearch($("#q").value.trim()); return; }
  applyFilter();
});

/* Offline search submit interception (runs before song-eggs.js handler when !tok;
   preserves all search easter eggs like 'keygen' and 'gamefaqs' before falling back to local library search). */
async function plOfflineSubmitSearch(){
  const q = $("#q").value.trim();
  if(!q){ plLocalSearch(""); return; }
  if(q.toLowerCase() === "gamefaqs" && typeof faqOn === "function" && typeof foundGet === "function"){
    $("#q").value = ""; $("#qclr")?.classList.remove("show");
    if(faqOn() || Object.keys(foundGet()).length){ if(typeof faqReveal === "function") faqReveal(); if(typeof eggFound === "function") eggFound("SRCH:gamefaqs"); if(typeof cheatOpen === "function") cheatOpen(); return; }
    flash("Nobody passed you that textfile yet. Dial 411 or 141 — or try searching 2600.", true); return;
  }
  if(typeof cheatTry === "function" && await cheatTry(q)){ $("#q").value = ""; $("#qclr")?.classList.remove("show"); return; }
  if(typeof phreak === "function" && phreak(q)){ $("#q").value = ""; $("#qclr")?.classList.remove("show"); return; }
  plLocalSearch(q);
}
$("#plsearch")?.addEventListener("submit", e => {
  if(tok) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  plOfflineSubmitSearch();
}, true);
$("#qgo")?.addEventListener("click", e => {
  if(tok) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  plOfflineSubmitSearch();
}, true);

function plLocalSearch(query){
  view = "search"; markView("search"); nextUrl = null; moreFn = null;
  const q = String(query ?? "").trim();
  const toks = q.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = [];
  if(typeof loc === "object" && loc.q.length){
    for(let i = 0; i < loc.q.length; i++){
      const row = locMakeRow(loc.q[i], i);
      const hay = row.searchText || row.label.toLowerCase();
      if(!toks.length || toks.every(tk => hay.includes(tk))) matches.push(row);
    }
    renderRows(matches, q
      ? `${matches.length} local match${matches.length === 1 ? "" : "es"} for “${q}”`
      : `Local Search (${loc.q.length} tracks) — type title, artist, album, year, or genre`);
    return;
  }
  const ql = quickLaunchRows().filter(r => !toks.length || toks.every(tk => (r.label + " " + (r.right || "")).toLowerCase().includes(tk)));
  const out = [...ql, { kind:"act", singleClick:true, label:"▸ Play files from this PC to search local library…", right:"FILES", act:() => locPick(false) }];
  renderRows(out, q
    ? `Offline Search: ${ql.length} crate match${ql.length === 1 ? "" : "es"} for “${q}” (load local files to search songs)`
    : "Offline Search — type to filter Crate items or load local audio files");
}

/* ---- likes (Spotify /me/library when connected + offline Local Favorites) ---- */
async function lib(method, uris){
  const qs = "uris=" + encodeURIComponent(uris.join(","));
  if(method === "GET") return api("/me/library/contains?" + qs);
  try{ return await api("/me/library?" + qs, { method }); }catch(e){ if(/Reconnect|Not connected/.test(e.message)) throw e; return api("/me/library", { method, body:{ uris } }); }
}
function favIsRowFavoritable(r){
  return !!(r && (r.kind === "track" || r.kind === "local" || r.kind === "loc_queue" || r.kind === "loc_fav" || (r.kind === "loc_recent" && r.trackObj)));
}
function favNormalizeTarget(trackOrUri){
  const curS = typeof S === "object" && S ? S : null;
  const masked = typeof isSpoilerMasked === "function" && isSpoilerMasked();
  let t = trackOrUri === undefined || trackOrUri === null ? curS?.track : trackOrUri;
  if(!t) return null;
  if(masked){
    if(trackOrUri === undefined || trackOrUri === null) return null;
    if(typeof t === "string" && curS?.track?.uri && t === curS.track.uri) return null;
    if(typeof t === "object" && (t === curS?.track || (curS?.track?.uri && t.uri && t.uri === curS.track.uri))) return null;
  }
  const hasLoc = typeof loc === "object" && loc && Array.isArray(loc.q);
  if(typeof t === "string"){
    if(t.startsWith("spotify:track:")) return { mode:"spotify", uri:t };
    if(t.startsWith("local:") || t.startsWith("local#")){
      let locObj = null;
      if(hasLoc){
        if(t.startsWith("local#")){
          const idx = parseInt(t.slice(6), 10);
          if(Number.isInteger(idx) && idx >= 0 && idx < loc.q.length) locObj = loc.q[idx];
        }
        if(!locObj) locObj = loc.q.find(x => x.uri === t) || (curS?.track?.local && curS.track.uri === t ? loc.q[loc.i] : null);
      }
      if(!locObj && curS?.track?.local && curS.track.uri === t) locObj = curS.track;
      return locObj ? { mode:"local", uri:locObj.uri || t, localObj:locObj } : null;
    }
    return null;
  }
  if(typeof t !== "object") return null;
  if(t.kind === "loc_fav" && t.favKey) return { mode:"loc_fav", favKey:t.favKey };
  const uri = typeof t.uri === "string" ? t.uri : "";
  if(t.kind === "track" && uri.startsWith("spotify:track:")) return { mode:"spotify", uri };
  if(uri.startsWith("spotify:track:") && !t.local && t.kind !== "local" && t.kind !== "loc_queue" && t.kind !== "loc_recent"){
    return { mode:"spotify", uri };
  }
  if(t.kind === "local" || t.kind === "loc_queue" || t.kind === "loc_recent" || t.local || uri.startsWith("local:") || uri.startsWith("local#")){
    let locObj = t.trackObj || null;
    if(!locObj && hasLoc){
      if(Number.isInteger(t.localIdx) && t.localIdx >= 0 && t.localIdx < loc.q.length) locObj = loc.q[t.localIdx];
      else if(Number.isInteger(t.locIdx) && t.locIdx >= 0 && t.locIdx < loc.q.length) locObj = loc.q[t.locIdx];
      else if(uri.startsWith("local#")){
        const idx = parseInt(uri.slice(6), 10);
        if(Number.isInteger(idx) && idx >= 0 && idx < loc.q.length) locObj = loc.q[idx];
      }
      if(!locObj && uri) locObj = loc.q.find(x => x.uri === uri) || null;
      if(!locObj && curS?.track?.local && curS.track === t) locObj = loc.q[loc.i] || null;
    }
    if(!locObj && (t.name || t.title || t.file?.name)){
      locObj = {
        name:String(t.name || t.title || t.file?.name || "Track").trim(),
        artists:String(t.artists || t.artist || "").trim(),
        album:String(t.album || "").trim(),
        year:String(t.year || "").trim(),
        genre:String(t.genre || "").trim(),
        duration_ms:Math.max(0, Math.round(Number(t.duration_ms || t.durMs || 0) || 0)),
        file:t.file
      };
    }
    return locObj ? { mode:"local", uri:locObj.uri || uri, localObj:locObj } : null;
  }
  const title = String(t.name || t.title || "").trim();
  if(!title) return null;
  return {
    mode:"local",
    uri,
    localObj:{
      name:title,
      artists:String(t.artists || t.artist || "").trim(),
      album:String(t.album || t.sourceLabel || "").trim(),
      year:String(t.year || "").trim(),
      genre:String(t.genre || "").trim(),
      duration_ms:Math.max(0, Math.round(Number(t.duration_ms || t.durMs || 0) || 0))
    }
  };
}
function isTrackFavorited(trackOrUri){
  const tgt = favNormalizeTarget(trackOrUri);
  if(!tgt) return false;
  if(tgt.mode === "spotify") return typeof liked !== "undefined" && liked instanceof Map ? !!liked.get(tgt.uri) : false;
  if(tgt.mode === "loc_fav"){
    const favs = typeof locFavsGet === "function" ? locFavsGet() : {};
    return Object.hasOwn(favs, tgt.favKey);
  }
  return typeof locIsFav === "function" ? !!locIsFav(tgt.localObj) : false;
}
async function toggleTrackFavorite(trackOrUri){
  const tgt = favNormalizeTarget(trackOrUri);
  if(!tgt){
    if(typeof isSpoilerMasked === "function" && isSpoilerMasked() && typeof flash === "function") flash("Reveal the track before favoriting");
    return false;
  }
  if(tgt.mode === "spotify"){
    await toggleLike(tgt.uri);
    return isTrackFavorited(tgt.uri);
  }
  if(tgt.mode === "loc_fav"){
    if(typeof locRemoveFavByKey === "function"){
      locRemoveFavByKey(tgt.favKey);
      if(typeof view !== "undefined" && view === "liked" && typeof tok !== "undefined" && !tok && typeof loadLiked === "function") loadLiked();
      paintHearts();
      if(typeof flashTitle === "function") flashTitle("REMOVED FROM LOCAL FAVORITES");
    }
    return false;
  }
  if(typeof locToggleFav !== "function") return false;
  const saved = locToggleFav(tgt.localObj);
  paintHearts();
  if(typeof flashTitle === "function") flashTitle(saved ? "♥ SAVED TO LOCAL FAVORITES" : "REMOVED FROM LOCAL FAVORITES");
  if(typeof view !== "undefined" && view === "liked" && typeof tok !== "undefined" && !tok && typeof loadLiked === "function") loadLiked();
  return saved;
}
function paintHearts(){
  const masked = typeof isSpoilerMasked === "function" && isSpoilerMasked();
  $$("#list .row").forEach((d,i) => {
    const r = rows[i];
    const hEl = d.querySelector?.(".h");
    if(!hEl) return;
    const favable = favIsRowFavoritable(r);
    const on = !masked && favable && isTrackFavorited(r);
    hEl.classList?.toggle?.("fav_h", favable && !masked);
    hEl.classList?.toggle?.("on", on);
    hEl.textContent = (!masked && favable) ? (on ? "♥" : "♡") : "";
    if(!masked && favable){
      hEl.title = on ? "Remove from Favorites" : "Save to Favorites";
      hEl.setAttribute?.("role", "button");
      hEl.setAttribute?.("aria-label", hEl.title);
      hEl.setAttribute?.("aria-pressed", on ? "true" : "false");
      hEl.tabIndex = 0;
    }else{
      hEl.title = "";
      hEl.removeAttribute?.("role");
      hEl.removeAttribute?.("aria-label");
      hEl.removeAttribute?.("aria-pressed");
      hEl.tabIndex = -1;
    }
  });
  let curLiked = false;
  if(!masked && S.track){
    if(S.track.local && typeof loc === "object" && loc.q[loc.i] && typeof locIsFav === "function") curLiked = locIsFav(loc.q[loc.i]);
    else curLiked = isTrackFavorited(S.track);
  }
  $("#like")?.classList?.toggle?.("on", curLiked);
  $("#like")?.setAttribute?.("aria-pressed", curLiked ? "true" : "false");
  const cvLike = $("#cover_like");
  if(cvLike){
    cvLike.hidden = masked || !S.track;
    cvLike.classList?.toggle?.("on", curLiked);
    cvLike.textContent = curLiked ? "♥" : "♡";
    cvLike.title = curLiked ? "Remove from Favorites (L)" : "Save to Favorites (L)";
    cvLike.setAttribute?.("aria-label", cvLike.title);
    cvLike.setAttribute?.("aria-pressed", curLiked ? "true" : "false");
  }
  if(typeof fsHudSync === "function") fsHudSync();
  if(typeof pip !== "undefined" && pip && !pip.closed){
    pip._k = "";
    const plBtn = pip.document?.getElementById?.("pip_like");
    if(plBtn){
      plBtn.hidden = masked || !S.track;
      plBtn.classList?.toggle?.("on", curLiked);
      plBtn.textContent = curLiked ? "♥" : "♡";
      plBtn.setAttribute?.("aria-pressed", curLiked ? "true" : "false");
    }
  }
  $$("[data-fav-sync]").forEach(btn => btn?._syncFav?.());
}
async function fetchHearts(){
  if(!libOK || !tok) return; const mine = rows;
  const need = [...new Set(rows.filter(r => r.kind === "track" && r.uri?.startsWith("spotify:track:") && !liked.has(r.uri)).map(r => r.uri))].slice(0, 100);
  for(let i=0;i<need.length;i+=20){ const chunk = need.slice(i, i+20);
    try{ const res = await lib("GET", chunk); if(!Array.isArray(res)) throw new Error("unexpected reply"); chunk.forEach((u,k) => liked.set(u, !!res[k])); if(rows === mine) paintHearts(); }
    catch(e){ if(!/rate limit/i.test(e.message)) libOK = false; console.warn("like markers paused:", e); return; } }
}
async function toggleLike(uri){
  uri ??= S.track?.uri;
  if(!uri) return;
  if(typeof isSpoilerMasked === "function" && isSpoilerMasked() && S.track && uri === S.track.uri){
    return flash("Reveal the track before favoriting");
  }
  if(uri.startsWith("local:") || uri.startsWith("local#") || (S.track?.local && uri === S.track.uri)){
    let t = null;
    if(typeof loc === "object"){
      if(uri.startsWith("local#")){
        const idx = parseInt(uri.slice(6), 10);
        if(Number.isInteger(idx) && idx >= 0 && idx < loc.q.length) t = loc.q[idx];
      }
      if(!t) t = loc.q.find(x => x.uri === uri) || loc.q[loc.i];
    }
    if(!t || typeof locToggleFav !== "function") return;
    const saved = locToggleFav(t);
    paintHearts();
    flashTitle(saved ? "♥ SAVED TO LOCAL FAVORITES" : "REMOVED FROM LOCAL FAVORITES");
    if(view === "liked" && !tok) loadLiked();
    return;
  }
  if(!uri.startsWith("spotify:")) return flash("Liked Songs is Spotify's: " + LOC_OFF);
  await safe(async () => { const v = !liked.get(uri); await lib(v ? "PUT" : "DELETE", [uri]); liked.set(uri, v); paintHearts(); flashTitle(v ? "♥ SAVED TO LIKED SONGS" : "REMOVED FROM LIKED SONGS"); });
}
async function checkLiked(){ const u = S.track?.uri; paintHearts(); if(!u || liked.has(u) || !tok || !u.startsWith("spotify:track:")) return;
  try{ const r = await lib("GET", [u]); if(Array.isArray(r)){ liked.set(u, !!r[0]); paintHearts(); } }catch{} }
$("#like").onclick = () => toggleLike();

/* ---- Track Tag & Telemetry Inspector Modal ---- */
function plShowTrackInfo(t){
  if(!t) return;
  if(typeof resetBonusCleanup === "function") resetBonusCleanup(null);
  const setup = $("#setup"), hd = $("#setup .h"), body = $("#setupBody");
  if(!setup || !body) return;
  if(hd) hd.textContent = "DayDeck — Track Tags & Audio Telemetry";
  const fmtBytes = b => b >= 1048576 ? (b / 1048576).toFixed(2) + " MB" : b >= 1024 ? Math.round(b / 1024) + " KB" : (b ? b + " B" : "—");
  const durSec = (t.duration_ms || 0) / 1000;
  const estKbps = t.kbps || (typeof audioTagsEstimateBitrate === "function" ? audioTagsEstimateBitrate(t.fileSize || t.file?.size || 0, durSec) : 0);
  const srTxt = t.sampleRate ? (t.sampleRate / 1000).toFixed(1).replace(/\.0$/, "") + " kHz" : (ac?.sampleRate ? Math.round(ac.sampleRate / 1000) + " kHz (deck)" : "—");
  const chTxt = t.channels === 1 ? "Mono (1ch)" : t.channels ? `Stereo (${t.channels}ch)` : "Stereo";
  const fields = [
    ["Title", t.name || t.file?.name || "—"],
    ["Artist", t.artists || "—"],
    ["Album", t.album || "—"],
    ["Year", t.year || "—"],
    ["Genre", t.genre || "—"],
    ["Track #", t.track ? String(t.track) : "—"],
    ["Duration", t.duration_ms ? fmt(t.duration_ms) : "—"],
    ["Audio", (estKbps ? estKbps + " kbps" : "—") + " · " + srTxt + " · " + chTxt],
    ["File", (t.file?.name || "—") + " (" + fmtBytes(t.fileSize || t.file?.size || 0) + ")"]
  ];
  body.innerHTML = `<div class="eq_modal" id="pl_info_wrap">
    <div class="pl_info_grid" id="pl_info_grid"></div>
    <div id="pl_info_lyr_box" hidden><div class="eq_modal_lbl">Embedded Lyrics</div><pre class="pl_info_lyr" id="pl_info_lyr"></pre></div>
    <div class="eq_modal_btns"><button type="button" id="pli_play" class="eq_pri">Play Track</button><button type="button" id="pli_fav"></button><button type="button" id="cl">Close</button></div>
  </div>`;
  const grid = $("#pl_info_grid");
  for(const [k, v] of fields){
    const row = document.createElement("div"); row.className = "pl_info_row";
    const dk = document.createElement("span"); dk.className = "pl_info_k"; dk.textContent = k;
    const dv = document.createElement("span"); dv.className = "pl_info_v"; dv.textContent = v;
    row.append(dk, dv); grid?.appendChild(row);
  }
  if(t.lyrics && $("#pl_info_lyr_box") && $("#pl_info_lyr")){
    $("#pl_info_lyr_box").hidden = false;
    $("#pl_info_lyr").textContent = String(t.lyrics).slice(0, 2000);
  }
  const favBtn = $("#pli_fav");
  const syncFav = () => { if(favBtn) favBtn.textContent = (typeof locIsFav === "function" && locIsFav(t)) ? "♥ Favorited" : "♡ Favorite"; };
  syncFav();
  const close = () => eqDismissModal();
  $("#pli_play")?.addEventListener("click", () => { const idx = loc.q.indexOf(t); close(); if(idx >= 0) locPlay(idx); });
  favBtn?.addEventListener("click", () => { if(typeof locToggleFav === "function"){ locToggleFav(t); syncFav(); paintHearts(); if(view === "liked" && !tok) loadLiked(); } });
  $("#cl")?.addEventListener("click", close);
  setup.classList.add("show");
}

/* ---- Local / Quick / Action Row Context Menu Builder (invoked by song-eggs.js:rowMenu) ---- */
function plRowMenuItems(r, i){
  if(!r) return null;
  if(r.kind === "local"){
    const idx = Number.isInteger(r.locIdx) ? r.locIdx : (r.trackObj ? loc.q.indexOf(r.trackObj) : -1);
    const t = r.trackObj || (idx >= 0 ? loc.q[idx] : null);
    const it = [];
    if(idx >= 0){
      it.push(
        { label:"Play", fn:() => locPlay(idx) },
        { label:"Play Next", fn:() => locQueueAdd(idx, true) },
        { label:"Add to Up-Next Queue", fn:() => locQueueAdd(idx, false) }
      );
    } else if(r.act) it.push({ label:"Play", fn:() => r.act(i) });
    if(t && typeof locToggleFav === "function"){
      const fav = isTrackFavorited(t);
      it.push({ label: fav ? "♥ Remove from Local Favorites" : "♡ Save to Local Favorites", on: fav, fn:() => toggleTrackFavorite(t) });
    }
    if(t) it.push({ label:"＋ Add to Playlist…", fn:() => openAddToPlaylistPopover(t) });
    if(r.locPlaylistId && t) it.push({ label:"Remove from This Playlist", fn:() => { const key = locPlaylistTrackKey(t); locPlaylistRemoveTrack(r.locPlaylistId, key); locPlaylistView(r.locPlaylistId); } });
    if(t){
      it.push({ hr:1 }, { label:"Track Info & Tags…", fn:() => plShowTrackInfo(t) });
      if(typeof songKitOpen === "function") it.push({ label:"Song Kit…", fn:() => songKitOpen(t.uri, t) });
    }
    if(view === "local" && idx >= 0 && loc.q.length > 1){
      it.push({ hr:1 });
      if(idx > 0) it.push({ label:"Move Up", fn:() => locMoveTrack(idx, -1) });
      if(idx < loc.q.length - 1) it.push({ label:"Move Down", fn:() => locMoveTrack(idx, 1) });
    }
    if(idx >= 0) it.push({ hr:1 }, { label:"Remove from Library", fn:() => locRemoveTrack(idx) });
    return it;
  }
  if(r.kind === "loc_queue"){
    const qi = r.queueIdx, t = r.trackObj;
    const it = [
      { label:"Play Now", fn:() => { const idx = loc.q.indexOf(t); locQueueRemove(qi); if(idx >= 0) locPlay(idx); } }
    ];
    if(qi > 0) it.push({ label:"Move Up in Queue", fn:() => locQueueMove(qi, -1) });
    if(qi < loc.upNext.length - 1) it.push({ label:"Move Down in Queue", fn:() => locQueueMove(qi, 1) });
    it.push({ label:"Remove from Queue", fn:() => locQueueRemove(qi) });
    if(t){
      if(typeof locToggleFav === "function"){
        const fav = isTrackFavorited(t);
        it.push({ label: fav ? "♥ Remove from Local Favorites" : "♡ Save to Local Favorites", on: fav, fn:() => toggleTrackFavorite(t) });
      }
      it.push({ label:"＋ Add to Playlist…", fn:() => openAddToPlaylistPopover(t) });
      it.push({ hr:1 }, { label:"Track Info & Tags…", fn:() => plShowTrackInfo(t) });
      if(typeof songKitOpen === "function") it.push({ label:"Song Kit…", fn:() => songKitOpen(t.uri, t) });
    }
    it.push({ hr:1 }, { label:"Clear Up-Next Queue", fn:locQueueClear });
    return it;
  }
  if(r.kind === "loc_playlist"){
    const pid = r.id;
    return [
      { label:"Open Playlist", fn:() => nav(() => locPlaylistView(pid), true) },
      { label:"Delete Playlist", fn:() => { locPlaylistDelete(pid); loadLists(); } }
    ];
  }
  if(r.kind === "loc_fav"){
    return [
      { label:"♥ Remove from Local Favorites", fn:() => toggleTrackFavorite(r) },
      ...(r.trackObj ? [{ label:"＋ Add to Playlist…", fn:() => openAddToPlaylistPopover(r.trackObj) }] : [])
    ];
  }
  if(r.kind === "loc_recent"){
    const it = [];
    if(r.trackObj && typeof locToggleFav === "function"){
      const fav = isTrackFavorited(r);
      it.push({ label: fav ? "♥ Remove from Local Favorites" : "♡ Save to Local Favorites", on: fav, fn:() => toggleTrackFavorite(r) });
    }
    if(r.trackObj) it.push({ label:"＋ Add to Playlist…", fn:() => openAddToPlaylistPopover(r.trackObj) });
    it.push({ label:"Load Local Files to Play…", fn:() => locPick(false) });
    return it;
  }
  if(r.kind === "quick" || r.kind === "act"){
    return r.act ? [{ label:"Open", fn:() => r.act(i) }] : [];
  }
  return null;
}

/* ---- rows ---- */
const names = a => (a || []).map(x => x.name).join(", ");
const trackRow = (t, act, alb) => ({ kind:"track", label:`${names(t.artists)} - ${t.name}`, right:fmt(t.duration_ms), uri:t.uri, id:t.id, num:true, act, dim:t.is_playable === false,
  albumId:(t.album || alb)?.id, artistId:t.artists?.[0]?.id, artistName:t.artists?.[0]?.name });
const listRow = p => ({ kind:"playlist", label:"▸ "+p.name, right:String((p.items||p.tracks)?.total ?? ""), uri:p.uri, id:p.id, act:() => nav(() => loadPlaylist(p), true) });
const albumRow = a => ({ kind:"album", label:"◉ "+a.name+" — "+names(a.artists), right:(a.release_date||"").slice(0,4), uri:a.uri, id:a.id, act:() => openAlbum(a.id) });
const artistRow = a => ({ kind:"artist", label:"◆ "+a.name, right:"ARTIST", uri:a.uri, id:a.id, act:() => openArtist(a.id, a.name) });
const playRows = i => ctl.playCtx({ uris: rows.slice(i, i+100).filter(r => r.kind === "track").map(r => r.uri), offset:{ position:0 } });
/* A song picked in the queue: jump to it inside what is playing (the playlist or album stays on air and carries on
   after it). A song that was queued by hand is not in there, so that falls back to playing from it down the list. */
async function queueJump(t, i){
  const c = S.ctx; if(c && /^spotify:(playlist|album):/.test(c) && await ctl.playCtx({ context_uri:c, offset:{ uri:t.uri } }, "list", true)) return;
  playRows(i);
}

/* ---- loaders ---- */
function quickLaunchRows(){
  const tour = { kind:"quick", singleClick:true, label:"✦ Guided Showcase Tour", right:(typeof DEMO_RIDE_ACTS !== "undefined" ? DEMO_RIDE_ACTS.length : 12) + " ACTS", act:() => { if(typeof demoRideStart === "function") demoRideStart(); } };
  const mid = [
    { kind:"quick", singleClick:true, tags:["visuals","cozy"], label:"▶ MilkDrop Fullscreen", right:"1,220 FX", act:() => { if(typeof setFill === "function") setFill(true); else if(typeof goFull === "function") goFull(); } },
    { kind:"quick", singleClick:true, tags:["cozy","visuals","party"], label:"◈ Photos & Scrapbook Studio", right:"SCRAPBOOK", act:() => { if(typeof photoStudioOpen === "function") photoStudioOpen(); } },
    { kind:"quick", singleClick:true, tags:["creator","rhythm","cozy"], label:"❖ DayKit · Song Kit", right:"SONGKIT", act:() => { if(typeof songKitOpen === "function") songKitOpen(typeof S === "object" ? S.track?.uri : ""); } },
    { kind:"quick", singleClick:true, tags:["party","rhythm"], label:"♪ Sing Stage · Encore Stage", right:"DEMO JAM", act:() => { if(typeof setSingStage === "function") setSingStage(true); if(typeof singDemoStart === "function") singDemoStart(0); } },
    { kind:"quick", singleClick:true, tags:["cozy","party"], label:"♫ Just Sing-Along (Free Mic)", right:"NO CHART", act:() => { if(typeof setSingStage === "function") setSingStage(true); if(typeof singFreeStart === "function") singFreeStart(true); } },
    { kind:"quick", singleClick:true, tags:["party"], label:"★ Day's Line & Hoedown", right:"IMPROV", act:() => { if(typeof whoselineOpen === "function") whoselineOpen("hoedown", { stage:true }); } },
    { kind:"quick", singleClick:true, tags:["party","cozy","discover"], label:"✂ DayCut! Songs, TV, Movies & Games", right:"ELIMINATE", act:() => { if(typeof daycutOpen === "function") daycutOpen({ stage:true }); } },
    { kind:"quick", singleClick:true, tags:["creator","rhythm"], label:"♬ Piano Studio (Acoustic)", right:"88-KEY", act:() => { if(typeof virtualPianoOpen === "function") virtualPianoOpen(); } },
    { kind:"quick", singleClick:true, tags:["creator","rhythm"], label:"♬ DayGroove! Synth & Drum Studio", right:"SYNTH", act:() => { if(typeof dayGrooveOpen === "function") dayGrooveOpen("jam"); } },
    { kind:"quick", singleClick:true, tags:["party"], label:"▦ Daypardy! Party Board", right:"1,350 Qs", act:() => { if(typeof jeopardyOpen === "function") jeopardyOpen("classic", { fresh:true, stage:true }); } },
    { kind:"quick", singleClick:true, tags:["visuals","party","creator"], label:"◈ M.U.G.E.N. Stage Studio", right:"STAGES", act:() => { if(typeof mugenStudioOpen === "function") mugenStudioOpen(); } }
  ];
  const ints = typeof interestsGet === "function" ? interestsGet() : [];
  if(ints.length){
    const want = new Set(ints);
    mid.sort((a, b) => (b.tags || []).filter(t => want.has(t)).length - (a.tags || []).filter(t => want.has(t)).length);
  }
  const setup = { kind:"quick", singleClick:true, label:"● Connect Spotify Account...", right:"SETUP", act:() => { if(typeof showSetup === "function") showSetup(); } };
  return [tour, ...mid.map(({ tags, ...row }) => row), setup];
}
function locPlaylistRows(){
  return locPlaylistsGet().map(p => ({
    kind:"loc_playlist", singleClick:true, id:p.id,
    label:"♫ " + p.name, right:`${p.tracks.length} · LOCAL`,
    act:() => nav(() => locPlaylistView(p.id), true)
  }));
}
function loadLists(){
  syncPlDevTab();
  const lpls = locPlaylistRows();
  if(!tok){
    const lr = locRows(), ql = quickLaunchRows();
    const list = [...lr, ...lpls, ...ql];
    const totMs = typeof locTotalDurMs === "function" ? locTotalDurMs() : 0;
    const status = loc.q.length
      ? `${loc.q.length} local track${loc.q.length === 1 ? "" : "s"}${totMs > 0 ? " · " + fmt(totMs) : ""} · Quick Launch Crate below`
      : (lpls.length ? `${lpls.length} DayAmp playlist${lpls.length === 1 ? "" : "s"} · Quick Launch Crate below` : "Ready - click any crate item or drop audio files");
    renderRows(list, status);
    return;
  }
  setStat("Loading playlists…");
  return safe(async () => { const j = await api("/me/playlists?limit=50"); more(j.next, j => [j.items.filter(Boolean).map(listRow), j.next]);
    renderRows([...locRows(), ...lpls, ...j.items.filter(Boolean).map(listRow)], `${j.total} playlists — double-click to open`); });
}
/* You picked a song in a playlist: once it is playing, the list turns to the queue (what's on, what's next). BACK returns to the playlist. */
const thenQueue = started => started.then(() => setTimeout(() => { if(view !== "tracks" || !S.playing) return;
  const back = curLoad, tab = $("#plbar .tog.on")?.dataset.view || ""; curLoad = () => { markView(tab); back(); };   // BACK puts the tab light back too
  nav(() => { view = "queue"; markView("queue"); loadQueue(); }, true); }, 900));
function loadPlaylist(p){ view = "tracks"; setStat("Loading "+p.name+"…");
  const map = j => (j.items||[]).map(x => x.item || x.track).filter(Boolean).map(t => trackRow(t, () => thenQueue(ctl.playCtx({ context_uri:p.uri, offset:{ uri:t.uri } }))));
  return safe(async () => { let j;
    try{ j = await api(`/playlists/${p.id}/items?limit=50`); }
    catch(e){ if(/Not connected|Rate/.test(e.message)) throw e;   // Spotify only lists tracks for playlists you own or collaborate on
      const go = () => thenQueue(ctl.playCtx({ context_uri:p.uri }));   /* once it plays, the list turns to what's on and what's next: the only track list Spotify gives for these */
      return renderRows([{ label:"▶ Play “"+p.name+"”", act:go }, { label:"   Someone else's playlist: Spotify won't list its songs.", act:go }, { label:"   Play it and the list shows what's on and what's next.", act:go }], p.name + " — someone else's playlist"); }
    more(j.next, j => [map(j), j.next]); renderRows(map(j), `${p.name} — ${j.total} tracks`); }); }

function loadLiked(){
  if(!tok){
    const favs = typeof locFavsGet === "function" ? locFavsGet() : {};
    const entries = Object.entries(favs).sort((a, b) => (b[1].at || 0) - (a[1].at || 0));
    const list = entries.map(([key, meta]) => {
      const idx = typeof locFindLoadedByKey === "function" ? locFindLoadedByKey(key) : -1;
      if(idx >= 0) return { ...locMakeRow(loc.q[idx], idx), favKey:key };
      return {
        kind:"loc_fav", favKey:key, dim:true, num:true,
        label:(meta.artists ? meta.artists + " - " : "") + (meta.name || "Track"),
        right:meta.duration_ms ? fmt(meta.duration_ms) : "OFFLINE",
        searchText:[meta.name, meta.artists, meta.album, meta.year, meta.genre].filter(Boolean).join(" ").toLowerCase(),
        tooltip:"Load this audio file from your PC to play · Right-click to remove",
        act:() => flash("Load this audio file from your PC to play it (Local Favorites remembers it)")
      };
    });
    if(!list.length){
      renderRows([
        { kind:"act", singleClick:true, label:"▸ Play files from this PC…", right:"FILES", act:() => locPick(false) },
        { kind:"act", singleClick:true, label:"♥ Tip: Click the heart (L) while playing a local track to save it here", right:"FAV", act:() => { if(loc.on) toggleLike(); else locPick(false); } }
      ], "Local Favorites — 0 saved");
      return;
    }
    renderRows(list, `Local Favorites — ${list.length} saved · double-click loaded tracks to play`);
    return;
  }
  setStat("Loading liked songs…"); const map = j => j.items.filter(x => x?.track).map(x => { liked.set(x.track.uri, true); return trackRow(x.track, playRows); });
  return safe(async () => { const j = await api("/me/tracks?limit=50"); more(j.next, j => [map(j), j.next]); renderRows(map(j), `Liked songs — ${j.total}`); });
}

function loadQueue(again){
  if(!tok){
    const list = [];
    if(loc.on && loc.q[loc.i]){
      const cur = loc.q[loc.i];
      list.push({
        ...locMakeRow(cur, loc.i),
        num:false,
        label:"♪ " + (cur.artists ? cur.artists + " - " : "") + (cur.name || cur.file?.name),
        right:"NOW"
      });
    }
    loc.upNext.forEach((t, qi) => {
      list.push({
        kind:"loc_queue", queueIdx:qi, locIdx:loc.q.indexOf(t), trackObj:t, uri:t.uri || "", num:true,
        label:(t.artists ? t.artists + " - " : "") + (t.name || t.file?.name || "Track"),
        right:"NEXT" + (t.duration_ms ? " · " + fmt(t.duration_ms) : ""),
        searchText:[t.name, t.artists, t.album, t.year, t.genre].filter(Boolean).join(" ").toLowerCase(),
        tooltip:"Up Next #" + (qi + 1) + " · Double-click to play now · Right-click to reorder/remove",
        act:() => { const idx = loc.q.indexOf(t); locQueueRemove(qi); if(idx >= 0) locPlay(idx); }
      });
    });
    if(loc.q.length){
      const upcoming = S.shuffle && loc.shufDeck.length
        ? loc.shufDeck.slice(0, 15).map(idx => [loc.q[idx], idx]).filter(p => p[0])
        : loc.q.slice(Math.max(0, loc.i + 1), Math.max(0, loc.i + 1) + 15).map((t, k) => [t, Math.max(0, loc.i + 1) + k]);
      for(const [t, idx] of upcoming){
        if(!loc.upNext.includes(t)) list.push(locMakeRow(t, idx));
      }
    }
    if(!list.length){
      renderRows([
        { kind:"act", singleClick:true, label:"▸ Play files from this PC…", right:"FILES", act:() => locPick(false) },
        { kind:"act", singleClick:true, label:"▸ Right-click any local track → Play Next / Add to Queue", right:"QUEUE", act:() => setView("lists") }
      ], "Local Up-Next Queue is empty");
      return;
    }
    const stat = loc.upNext.length
      ? `Up Next — ${loc.upNext.length} queued · right-click to reorder or remove`
      : `Local ${S.shuffle ? "shuffle deck" : "play order"} — right-click tracks to queue Up Next`;
    renderRows(list, stat);
    return;
  }
  setStat("Loading queue…");
  return safe(async () => { const j = await api("/me/player/queue"), now = j?.currently_playing, seen = new Set(now?.uri ? [now.uri] : []), q = [];
    for(const t of (j?.queue || []).filter(x => x && x.uri)){ if(t.uri === now?.uri && q.length) break; if(seen.has(t.uri)) continue; seen.add(t.uri); q.push(t); }   /* Spotify repeats a short list: each song once, up to where it comes round again */
    if(!again) setTimeout(() => { if(view === "queue") loadQueue(true); }, 2500);   /* Spotify takes a moment to catch up after a change */
    const list = q.map(t => trackRow(t, i => queueJump(t, i))); if(now) list.unshift({ ...trackRow(now, () => {}), num:false, label:"♪ " + names(now.artists) + " - " + now.name });
    renderRows(list, q.length ? `Up next — ${q.length} tracks` : "Queue is empty — right-click a track to add it"); });
}

function loadRecent(){
  if(!tok){
    const hist = typeof locRecentGet === "function" ? locRecentGet() : [];
    const list = hist.map(item => {
      const idx = typeof locFindLoadedByKey === "function" ? locFindLoadedByKey(item.key) : -1;
      if(idx >= 0) return locMakeRow(loc.q[idx], idx);
      return {
        kind:"loc_recent", dim:true, num:true, trackObj:item,
        label:(item.artists ? item.artists + " - " : "") + (item.name || "Track"),
        right:item.duration_ms ? fmt(item.duration_ms) : "OFFLINE",
        searchText:[item.name, item.artists, item.album, item.year, item.genre].filter(Boolean).join(" ").toLowerCase(),
        tooltip:"Played locally — load this file from your PC to replay",
        act:() => flash("Load this audio file from your PC to replay it")
      };
    });
    if(!list.length){
      renderRows([
        { kind:"act", singleClick:true, label:"▸ Play files from this PC…", right:"FILES", act:() => locPick(false) }
      ], "Local Recently Played — empty");
      return;
    }
    renderRows(list, `Local Recently Played — ${list.length} track${list.length === 1 ? "" : "s"}`);
    return;
  }
  setStat("Loading history…");
  return safe(async () => { const j = await api("/me/player/recently-played?limit=50"), seen = new Set();
    renderRows(j.items.filter(x => x?.track && !seen.has(x.track.uri) && seen.add(x.track.uri)).map(x => trackRow(x.track, playRows)), "Recently played"); });
}

function loadDevices(){
  if(!tok){
    const d = typeof locGetDspState === "function" ? locGetDspState() : { limiter:true, bassBoost:false, stereoWidth:1, speed:1, pitchLock:true, loopA:null, loopB:null, active:false };
    const sr = ac?.sampleRate ? Math.round(ac.sampleRate / 1000) + " kHz" : "WEB AUDIO";
    const eqOn = !!$("#eqon")?.classList.contains("on");
    const wPct = Math.round(d.stereoWidth * 100);
    const loopTxt = d.loopA !== null && d.loopB !== null ? fmt(d.loopA) + " → " + fmt(d.loopB) : d.loopA !== null ? "A: " + fmt(d.loopA) : "OFF";
    const a = (label, right, act) => ({ kind:"act", singleClick:true, label, right, act });
    const widthCycle = [1.0, 1.4, 0, 0.5];
    renderRows([
      a((d.active ? "♪ " : "◈ ") + "DayDeck Local Audio Engine", sr, (_, ev) => openEqMenu(ev)),
      a("≡ 10-Band DayEQ: " + (eqOn ? (activePresetName || "Custom") : "Bypassed") + " (Pre " + (preamp >= 0 ? "+" : "") + preamp + " dB)", eqOn ? "ON" : "OFF", () => { $("#eqon")?.click(); loadDevices(); }),
      a("◈ Soft Limiter (Anti-Clip): " + (d.limiter ? "ON" : "OFF"), d.limiter ? "SAFE" : "OFF", () => { locSetLimiter(!d.limiter); loadDevices(); }),
      a("◈ Bass Boost (+6 dB @ 85 Hz): " + (d.bassBoost ? "ON" : "OFF"), d.bassBoost ? "+6 dB" : "OFF", () => { locSetBassBoost(!d.bassBoost); loadDevices(); }),
      a("◈ Stereo Width: " + (wPct === 0 ? "Mono (0%)" : wPct + "%"), "CYCLE", () => { const cur = widthCycle.findIndex(v => Math.abs(v - d.stereoWidth) < 0.08); locSetStereoWidth(widthCycle[(cur + 1) % widthCycle.length]); loadDevices(); }),
      a("◈ Playback Speed: " + d.speed.toFixed(2) + "x · Pitch Lock: " + (d.pitchLock ? "ON" : "OFF"), "DSP", (_, ev) => openEqMenu(ev)),
      a("◈ A-B Loop: " + loopTxt, d.loopA !== null ? "CLEAR" : "SET A", () => {
        if(d.loopA !== null) locClearLoop();
        else if(loc.on && !loc.midi) locSetLoopA();
        else flash("Play a local audio file (not MIDI) first to set A-B Loop");
        loadDevices();
      }),
      a("▸ Open Full DayEQ & DSP Menu…", "MENU", (_, ev) => openEqMenu(ev)),
      a("▸ Play files from this PC…", "FILES", () => locPick(false)),
      a("▸ Import .m3u / .m3u8 Playlist…", "M3U", plPickM3u),
      a("● Connect Spotify Account…", "SETUP", () => { if(typeof showSetup === "function") showSetup(); })
    ], "Local Audio Engine & DSP Rack · click any row to adjust");
    return;
  }
  setStat("Looking for devices…");
  return safe(async () => { const j = await api("/me/player/devices");
    renderRows(j.devices.map(d => ({ label:(d.is_active ? "♪ " : "  ") + d.name + (d.id===myDevice ? " (this browser)" : ""), right:d.type,
      act: () => safe(async()=>{ await api("/me/player",{method:"PUT",body:{device_ids:[d.id], play:S.playing}}); S.deviceId=d.id; LS.set("ra_dev", d.id === myDevice ? "browser" : d.name); setTimeout(()=>{poll();loadDevices();},700); }) })),
      j.devices.length ? "Double-click a device to play there" : "No devices — open Spotify on any device"); });
}
const LOADERS = { lists:loadLists, liked:loadLiked, queue:loadQueue, recent:loadRecent, devices:loadDevices };

/* ================= Universal Add to Playlist (Spotify + DayAmp Local Playlists) ================= */
const DAYAMP_LOCAL_PL_KEY = "ra_local_playlists";
let spotMeIdCache = "";

function locPlaylistTrackKey(raw){
  if(!raw || typeof raw !== "object") return String(raw || "");
  if(typeof raw.key === "string" && raw.key) return raw.key;
  if(typeof raw.uri === "string" && raw.uri && !raw.uri.startsWith("local#")) return raw.uri;
  const t = String(raw.name || raw.title || raw.file?.name || "").trim().toLowerCase();
  const a = String(raw.artists || raw.artist || "").trim().toLowerCase();
  return t ? ("loc:" + t + "|" + a) : "";
}

function locPlaylistNormalizeTrack(raw){
  const r = raw && typeof raw === "object" ? raw : { name:String(raw || "Track") };
  const name = String(r.name || r.title || r.file?.name || "Untitled Track").trim().slice(0, 120);
  const artists = String(r.artists || r.artist || "").trim().slice(0, 120);
  const album = String(r.album || "").trim().slice(0, 120);
  const year = String(r.year || "").slice(0, 4);
  const uri = typeof r.uri === "string" ? r.uri : "";
  const duration_ms = Math.max(0, Math.round(Number(r.duration_ms || r.durMs || 0) || 0));
  const localIdx = Number.isInteger(r.localIdx) ? r.localIdx : (Number.isInteger(r.locIdx) ? r.locIdx : null);
  const key = locPlaylistTrackKey({ key:r.key, uri, name, artists }) || ("loc:" + name.toLowerCase());
  return { key, uri, name, artists, album, year, duration_ms, localIdx };
}

function locPlaylistsGet(lsObj = (typeof LS === "object" ? LS : null)){
  if(!lsObj || typeof lsObj.get !== "function") return [];
  const raw = lsObj.get(DAYAMP_LOCAL_PL_KEY);
  if(!Array.isArray(raw)) return [];
  const out = [];
  for(const p of raw){
    if(!p || typeof p !== "object" || typeof p.id !== "string" || !p.id) continue;
    const cleanName = String(p.name || "Untitled Playlist").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 48);
    if(!cleanName) continue;
    const tracks = Array.isArray(p.tracks) ? p.tracks.map(locPlaylistNormalizeTrack) : [];
    out.push({ id:p.id, name:cleanName, tracks, createdAt:Number(p.createdAt) || 0, updatedAt:Number(p.updatedAt) || 0 });
  }
  return out;
}

function locPlaylistsSave(list, lsObj = (typeof LS === "object" ? LS : null)){
  if(!lsObj || typeof lsObj.set !== "function"){
    return { ok:false, error:"Session storage unavailable — playlist changes not saved." };
  }
  try{
    const ok = lsObj.set(DAYAMP_LOCAL_PL_KEY, Array.isArray(list) ? list : []);
    if(ok === false) return { ok:false, error:"Could not save DayAmp playlists (storage full or blocked)." };
    return { ok:true };
  }catch(e){
    return { ok:false, error:"Failed to save playlists: " + String(e?.message || e || "Storage error") };
  }
}

function locPlaylistCreate(name, initialTracks = [], lsObj = (typeof LS === "object" ? LS : null)){
  const cleanName = String(name || "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 48);
  if(!cleanName) return { ok:false, error:"Enter a playlist name first." };
  const existing = locPlaylistsGet(lsObj);
  const pl = {
    id:"lpl_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6),
    name:cleanName,
    tracks:[],
    createdAt:Date.now(),
    updatedAt:Date.now()
  };
  const seen = new Set();
  for(const raw of (Array.isArray(initialTracks) ? initialTracks : [initialTracks]).filter(Boolean)){
    const nt = locPlaylistNormalizeTrack(raw);
    if(seen.has(nt.key)) continue;
    seen.add(nt.key);
    pl.tracks.push(nt);
  }
  existing.unshift(pl);
  const saved = locPlaylistsSave(existing, lsObj);
  if(!saved.ok) return { ok:false, error:saved.error };
  return { ok:true, playlist:pl, addedCount:pl.tracks.length };
}

function locPlaylistAddTracks(playlistId, rawTracks, lsObj = (typeof LS === "object" ? LS : null)){
  const list = locPlaylistsGet(lsObj);
  const pl = list.find(p => p.id === playlistId);
  if(!pl) return { ok:false, error:"Playlist not found." };
  const items = (Array.isArray(rawTracks) ? rawTracks : [rawTracks]).filter(Boolean);
  const seen = new Set(pl.tracks.map(t => t.key));
  let addedCount = 0, skippedCount = 0;
  for(const raw of items){
    const nt = locPlaylistNormalizeTrack(raw);
    if(seen.has(nt.key)){ skippedCount++; continue; }
    seen.add(nt.key);
    pl.tracks.push(nt);
    addedCount++;
  }
  pl.updatedAt = Date.now();
  const saved = locPlaylistsSave(list, lsObj);
  if(!saved.ok) return { ok:false, error:saved.error };
  return { ok:true, playlist:pl, addedCount, skippedCount };
}

function locPlaylistRemoveTrack(playlistId, trackKey, lsObj = (typeof LS === "object" ? LS : null)){
  const list = locPlaylistsGet(lsObj);
  const pl = list.find(p => p.id === playlistId);
  if(!pl) return { ok:false, error:"Playlist not found." };
  const before = pl.tracks.length;
  pl.tracks = pl.tracks.filter(t => t.key !== trackKey);
  pl.updatedAt = Date.now();
  const saved = locPlaylistsSave(list, lsObj);
  if(!saved.ok) return { ok:false, error:saved.error };
  return { ok:true, removed:before - pl.tracks.length, playlist:pl };
}

function locPlaylistDelete(playlistId, lsObj = (typeof LS === "object" ? LS : null)){
  const list = locPlaylistsGet(lsObj);
  const next = list.filter(p => p.id !== playlistId);
  if(next.length === list.length) return { ok:false, error:"Playlist not found." };
  const saved = locPlaylistsSave(next, lsObj);
  if(!saved.ok) return { ok:false, error:saved.error };
  return { ok:true };
}

function locPlaylistView(playlistId){
  view = "tracks";
  const pl = locPlaylistsGet().find(p => p.id === playlistId);
  if(!pl){
    if(typeof loadLists === "function") loadLists();
    return;
  }
  const hasLoc = typeof loc === "object" && Array.isArray(loc.q);
  const list = pl.tracks.map(t => {
    const idx = hasLoc
      ? (Number.isInteger(t.localIdx) && t.localIdx >= 0 && t.localIdx < loc.q.length && locPlaylistTrackKey(loc.q[t.localIdx]) === t.key
        ? t.localIdx
        : loc.q.findIndex(x => locPlaylistTrackKey(x) === t.key))
      : -1;
    if(idx >= 0){
      return { ...locMakeRow(loc.q[idx], idx), locPlaylistId:pl.id };
    }
    if(t.uri && t.uri.startsWith("spotify:track:") && typeof tok === "string" && tok){
      return {
        kind:"track", locPlaylistId:pl.id, num:true, uri:t.uri,
        label:(t.artists ? t.artists + " - " : "") + t.name,
        right:t.duration_ms ? fmt(t.duration_ms) : "",
        act:() => { if(typeof ctl === "object" && ctl.playCtx) ctl.playCtx({ uris:[t.uri] }, "list", true); }
      };
    }
    return {
      kind:"loc_recent", locPlaylistId:pl.id, dim:true, num:true, trackObj:t,
      label:(t.artists ? t.artists + " - " : "") + t.name,
      right:t.duration_ms ? fmt(t.duration_ms) : (t.year || "OFFLINE"),
      act:() => { if(typeof flash === "function") flash("Load this file from your PC or connect Spotify to play"); }
    };
  });
  list.push({
    kind:"act", singleClick:true, label:"✕ Delete Local Playlist (" + pl.name + ")", right:"DELETE",
    act:() => { locPlaylistDelete(pl.id); if(typeof setView === "function") setView("lists"); else loadLists(); }
  });
  renderRows(list, `${pl.name} · ${pl.tracks.length} track${pl.tracks.length === 1 ? "" : "s"} · DayAmp Local Playlist`);
}

async function spotPlaylistFetchWritable(){
  if(typeof tok !== "string" || !tok || typeof api !== "function") return [];
  if(!spotMeIdCache){
    const me = await api("/me");
    if(me?.id) spotMeIdCache = String(me.id);
  }
  const j = await api("/me/playlists?limit=50");
  const items = Array.isArray(j?.items) ? j.items.filter(Boolean) : [];
  return items.filter(p => p.collaborative || !spotMeIdCache || p.owner?.id === spotMeIdCache);
}

async function spotPlaylistAddUris(playlistId, uris){
  const clean = [...new Set((uris || []).filter(u => typeof u === "string" && u.startsWith("spotify:track:")))];
  if(!clean.length) return { added:0 };
  for(let i = 0; i < clean.length; i += 100){
    const chunk = clean.slice(i, i + 100);
    const body = { uris:chunk };
    try{
      await api(`/playlists/${encodeURIComponent(playlistId)}/items`, { method:"POST", body });
    }catch(e){
      if(/^(404|405)\b/.test(String(e?.message || ""))){
        await api(`/playlists/${encodeURIComponent(playlistId)}/tracks`, { method:"POST", body });
      }else throw e;
    }
  }
  return { added:clean.length };
}

async function spotPlaylistCreate(name, uris = [], isPublic = false){
  const cleanName = String(name || "").trim().slice(0, 100);
  if(!cleanName) throw new Error("Enter a playlist name first.");
  let created = null;
  try{
    created = await api("/me/playlists", { method:"POST", body:{ name:cleanName, public:!!isPublic } });
  }catch(e){
    if(/^(404|405)\b/.test(String(e?.message || ""))){
      if(!spotMeIdCache){ const me = await api("/me"); spotMeIdCache = String(me?.id || ""); }
      if(!spotMeIdCache) throw e;
      created = await api(`/users/${encodeURIComponent(spotMeIdCache)}/playlists`, { method:"POST", body:{ name:cleanName, public:!!isPublic } });
    }else throw e;
  }
  if(!created?.id) throw new Error("Spotify did not return the new playlist id.");
  const res = await spotPlaylistAddUris(created.id, uris);
  return { id:created.id, name:created.name || cleanName, added:res.added };
}

let addPlPopEl = null;
function isAddToPlaylistPopoverOpen(){ return !!addPlPopEl; }

function openAddToPlaylistPopover(trackOrTracks, opts = {}){
  if(typeof document === "undefined") return false;
  const curS = typeof S === "object" && S ? S : null;
  const masked = typeof isSpoilerMasked === "function" && isSpoilerMasked();
  const rawList = trackOrTracks === undefined || trackOrTracks === null
    ? (curS?.track ? [curS.track] : [])
    : (Array.isArray(trackOrTracks) ? trackOrTracks.filter(Boolean) : [trackOrTracks]);
  if(!rawList.length){
    if(typeof flash === "function") flash("Play or pick a track first");
    return false;
  }
  if(masked && rawList.some(t => t === curS?.track || (curS?.track?.uri && t?.uri === curS.track.uri))){
    if(typeof flash === "function") flash("Reveal the track before adding to a playlist");
    return false;
  }
  const normTracks = rawList.map(locPlaylistNormalizeTrack);
  const spotUris = [...new Set(normTracks.map(t => t.uri).filter(u => typeof u === "string" && u.startsWith("spotify:track:")))];
  const hasSpot = typeof tok === "string" && !!tok && spotUris.length > 0;
  let tab = hasSpot && opts?.prefer !== "local" ? "spotify" : "local";

  if(addPlPopEl){ addPlPopEl._close?.(); }

  const pop = document.createElement("div");
  pop.id = "pl_add_pop";
  pop.className = "pl_add_pop";
  pop.setAttribute?.("role", "dialog");
  pop.setAttribute?.("aria-modal", "true");
  pop.setAttribute?.("aria-label", "Add to Playlist");
  const titleTxt = normTracks.length > 1
    ? `${normTracks.length} Tracks (${opts?.title || "Mixtape"})`
    : `${normTracks[0].name}${normTracks[0].artists ? " — " + normTracks[0].artists : ""}`;
  pop.innerHTML = `<div class="plap_card">
    <div class="plap_hd">
      <div class="plap_titles"><b class="plap_h">Add to Playlist</b><span id="plap_sub" class="plap_sub"></span></div>
      <button type="button" id="plap_close" class="plap_x" aria-label="Close">×</button>
    </div>
    ${hasSpot ? `<div class="plap_tabs"><button type="button" id="plap_tab_spot" class="${tab === "spotify" ? "on" : ""}">Spotify Playlists</button><button type="button" id="plap_tab_loc" class="${tab === "local" ? "on" : ""}">DayAmp Local</button></div>` : ""}
    <div class="plap_new">
      <input id="plap_new_in" type="text" placeholder="New playlist name..." maxlength="48" autocomplete="off">
      <button type="button" id="plap_new_btn" class="on">Create &amp; Add</button>
    </div>
    <div id="plap_err" class="plap_err" hidden></div>
    <div id="plap_msg" class="plap_msg" hidden></div>
    <div id="plap_list" class="plap_list"></div>
    <div class="plap_foot"><button type="button" id="plap_done">Done</button></div>
  </div>`;
  const subEl = pop.querySelector("#plap_sub");
  if(subEl) subEl.textContent = titleTxt;
  const errEl = pop.querySelector("#plap_err"), msgEl = pop.querySelector("#plap_msg"), listEl = pop.querySelector("#plap_list");
  const newIn = pop.querySelector("#plap_new_in"), newBtn = pop.querySelector("#plap_new_btn");
  const addedIds = new Set();

  const setErr = (txt = "", showReconnect = false) => {
    if(!errEl) return;
    errEl.hidden = !txt;
    errEl.textContent = txt;
    if(txt && showReconnect && typeof login === "function"){
      const rb = document.createElement("button"); rb.type = "button"; rb.className = "plap_reconn"; rb.textContent = "Reconnect Spotify";
      rb.onclick = () => login();
      errEl.append(" ", rb);
    }
  };
  const setMsg = (txt = "") => {
    if(!msgEl) return;
    msgEl.hidden = !txt;
    msgEl.textContent = txt;
  };
  const refreshPlWindow = () => {
    if(typeof view !== "undefined" && view === "lists" && typeof loadLists === "function") loadLists();
  };

  let spotLists = null, spotLoading = false;
  const renderList = async () => {
    if(!listEl) return;
    listEl.textContent = "";
    setErr("");
    if(tab === "spotify"){
      if(!spotLists && !spotLoading){
        spotLoading = true;
        const ld = document.createElement("div"); ld.className = "plap_empty"; ld.textContent = "Loading your Spotify playlists...";
        listEl.appendChild(ld);
        try{
          spotLists = await spotPlaylistFetchWritable();
        }catch(e){
          spotLoading = false;
          const m = String(e?.message || e || "Could not load playlists");
          listEl.textContent = "";
          setErr(m, /reconnect|scope|403/i.test(m));
          return;
        }
        spotLoading = false;
        listEl.textContent = "";
      }
      if(!spotLists || !spotLists.length){
        const emp = document.createElement("div"); emp.className = "plap_empty"; emp.textContent = "No editable Spotify playlists found — create one above!";
        listEl.appendChild(emp);
        return;
      }
      for(const p of spotLists){
        const row = document.createElement("div"); row.className = "plap_row";
        const nm = document.createElement("span"); nm.className = "plap_rname";
        nm.textContent = `${p.name} (${(p.items || p.tracks)?.total ?? 0})`;
        const btn = document.createElement("button"); btn.type = "button";
        const doneAdd = addedIds.has("sp:" + p.id);
        btn.className = doneAdd ? "on" : "";
        btn.textContent = doneAdd ? "✓ Added" : "＋ Add";
        btn.disabled = doneAdd;
        btn.onclick = async () => {
          setErr(""); btn.disabled = true; btn.textContent = "...";
          try{
            await spotPlaylistAddUris(p.id, spotUris);
            addedIds.add("sp:" + p.id);
            btn.classList.add("on"); btn.textContent = "✓ Added";
            setMsg(`Added ${spotUris.length} track${spotUris.length === 1 ? "" : "s"} to "${p.name}"`);
          }catch(e){
            btn.disabled = false; btn.textContent = "＋ Add";
            const m = String(e?.message || e || "Failed");
            setErr(m, /reconnect|scope|403/i.test(m));
          }
        };
        row.append(nm, btn);
        listEl.appendChild(row);
      }
      return;
    }

    const lpls = locPlaylistsGet();
    if(!lpls.length){
      const emp = document.createElement("div"); emp.className = "plap_empty"; emp.textContent = "No DayAmp Local playlists yet — type a name above to create one!";
      listEl.appendChild(emp);
      return;
    }
    for(const p of lpls){
      const row = document.createElement("div"); row.className = "plap_row";
      const nm = document.createElement("span"); nm.className = "plap_rname";
      nm.textContent = `♫ ${p.name} (${p.tracks.length})`;
      const btn = document.createElement("button"); btn.type = "button";
      const doneAdd = addedIds.has("loc:" + p.id);
      btn.className = doneAdd ? "on" : "";
      btn.textContent = doneAdd ? "✓ Added" : "＋ Add";
      btn.disabled = doneAdd;
      btn.onclick = () => {
        setErr("");
        const r = locPlaylistAddTracks(p.id, normTracks);
        if(!r.ok){ setErr(r.error); return; }
        addedIds.add("loc:" + p.id);
        setMsg(r.addedCount ? `Added ${r.addedCount} track${r.addedCount === 1 ? "" : "s"} to "${p.name}"` : `Already inside "${p.name}"`);
        refreshPlWindow();
        renderList();
      };
      row.append(nm, btn);
      listEl.appendChild(row);
    }
  };

  if(newBtn){
    newBtn.onclick = async () => {
      const name = (newIn?.value || "").trim();
      setErr(""); setMsg("");
      if(!name){ setErr("Enter a playlist name first."); newIn?.focus?.(); return; }
      if(tab === "spotify"){
        newBtn.disabled = true; newBtn.textContent = "Creating...";
        try{
          const cr = await spotPlaylistCreate(name, spotUris, false);
          if(newIn) newIn.value = "";
          if(Array.isArray(spotLists)) spotLists.unshift({ id:cr.id, name:cr.name, tracks:{ total:cr.added } });
          addedIds.add("sp:" + cr.id);
          setMsg(`Created "${cr.name}" and added ${cr.added} track${cr.added === 1 ? "" : "s"}!`);
          refreshPlWindow();
          renderList();
        }catch(e){
          const m = String(e?.message || e || "Could not create Spotify playlist");
          setErr(m, /reconnect|scope|403/i.test(m));
        }finally{
          newBtn.disabled = false; newBtn.textContent = "Create & Add";
        }
        return;
      }
      const cr = locPlaylistCreate(name, normTracks);
      if(!cr.ok){ setErr(cr.error); return; }
      if(newIn) newIn.value = "";
      addedIds.add("loc:" + cr.playlist.id);
      setMsg(`Created "${cr.playlist.name}" (${cr.addedCount} track${cr.addedCount === 1 ? "" : "s"})!`);
      refreshPlWindow();
      renderList();
    };
  }
  if(newIn) newIn.onkeydown = e => { if(e.key === "Enter"){ e.preventDefault(); newBtn?.click(); } };

  const spotTab = pop.querySelector("#plap_tab_spot"), locTab = pop.querySelector("#plap_tab_loc");
  if(spotTab && locTab){
    spotTab.onclick = () => { tab = "spotify"; spotTab.classList.add("on"); locTab.classList.remove("on"); renderList(); };
    locTab.onclick = () => { tab = "local"; locTab.classList.add("on"); spotTab.classList.remove("on"); renderList(); };
  }

  const onPopKey = e => {
    if(e.key === "Escape"){
      e.preventDefault(); e.stopImmediatePropagation?.(); e.stopPropagation();
      closePop();
    }
  };
  const closePop = () => {
    if(addPlPopEl === pop) addPlPopEl = null;
    document.removeEventListener("keydown", onPopKey, true);
    pop.remove?.();
  };
  addPlPopEl = pop;
  pop._close = closePop;
  pop.onclick = e => { if(e.target === pop) closePop(); };
  if(pop.querySelector("#plap_close")) pop.querySelector("#plap_close").onclick = closePop;
  if(pop.querySelector("#plap_done")) pop.querySelector("#plap_done").onclick = closePop;
  document.addEventListener("keydown", onPopKey, true);
  (document.body || document.documentElement).appendChild(pop);
  setTimeout(() => newIn?.focus?.(), 20);
  renderList();
  return pop;
}
