"use strict";
/* DayAmp Bonus Audio, Radio & Groove Studio:
 * - Shortwave Numbers Station Receiver (continuous 3000-12000 kHz dial + heterodyne + 5 stations)
 * - DayGroove! Unified Studio (synchronized 808 Beat, 16-step 303 Acid + XY Pad,
 *   2-octave DaySynth + Chords/Arp, Precision Lookahead Metronome + lockedBpm sync,
 *   Stage Jam Mode over MilkDrop/Backdrops, and .mid / VirtualPiano Disklavier bridge)
 * - Konami Code Global Detector
 * - Full backward compatibility with drumboxOpen, acidOpen, synthOpen, metronomeOpen,
 *   numbersOpen, konamiFeed, metronomeCalcBpm, and legacy constants/DOM hooks.
 */

/* Safe cross-module WebAudio accessors (guards stripped release builds) */
const dgAc = () => (typeof ac !== "undefined" ? ac : null);
const dgSynthBus = () => (typeof synthBus !== "undefined" ? synthBus : null);
const dgNoiseBuf = () => (typeof noiseBuf !== "undefined" ? noiseBuf : null);

/* ================= Shortwave Numbers Station Receiver ================= */
const SW_STATIONS = [
  { id:"uvb76", khz:4625, freq:"4625 kHz USB", tag:"UVB-76 · THE BUZZER", call:"MDZhB",
    notes:[118, 0, 118, 0], mode:"buzz",
    cipher:"MDZhB 38 527 · KHRONOMETR · 19 04 71 88",
    say:["CARRIER: 4625.0 kHz · RUSSIAN MILITARY BUZZER ACTIVE", "VOICE BREAK: MDZhB 38 527 · KHRONOMETR · 19 04 71 88", "24/7 MECHANICAL BUZZ CYCLE (1982-PRESENT)"] },
  { id:"poacher", khz:6485, freq:"6485 kHz AM", tag:"E03 · LINCOLNSHIRE POACHER", call:"39715",
    notes:[392, 523.25, 440, 392, 523.25, 587.33, 659.25, 587.33, 523.25, 440, 392, 329.63], mode:"chime",
    cipher:"GROUP CALL 39715 · 80412 · 66109 · 00452",
    say:["INTERVAL SIGNAL: THE LINCOLNSHIRE POACHER (MI6 CYPRUS)", "GROUP CALL: 39715 · 39715 · 80412 · 66109 · 00452", "ONE-TIME PAD CIPHER GROUP BROADCAST"] },
  { id:"rhapsody", khz:5310, freq:"5310 kHz AM", tag:"G02 · SWEDISH RHAPSODY", call:"26001",
    notes:[523.25, 659.25, 783.99, 659.25, 587.33, 493.88, 523.25, 659.25, 783.99, 880, 783.99, 659.25], mode:"musicbox",
    cipher:"ACHTUNG · 26001 · 55918 · 71044 · ENDE",
    say:["INTERVAL SIGNAL: SWEDISH RHAPSODY NO. 1 (STASI / HVA)", "ANNOUNCE: ACHTUNG · 26001 · 26001 · 55918 · 71044", "STOPPED TRANSMITTING AFTER COLD WAR ARCHIVES OPENED"] },
  { id:"yosemite", khz:7510, freq:"7510 kHz USB", tag:"V07 · YOSEMITE SAM", call:"75100",
    notes:[440, 554.37, 659.25, 0, 587.33, 493.88, 392, 0], mode:"pulse",
    cipher:"VARMINT BURST · 75100 · 44192 · 09381",
    say:["SIGNAL: YOSEMITE SAM DATA BURST (NEW MEXICO DESERT)", "ANOMALY: 0.5s TELEMETRY CHIRP + VOICE CLIP LOOP", "SHORTWAVE MYSTERY LOGGED 2004-2005 ON 3700-7510 kHz"] },
  { id:"cherry", khz:9420, freq:"9420 kHz AM", tag:"E03a · CHERRY RIPE", call:"94218",
    notes:[587.33, 659.25, 739.99, 783.99, 659.25, 587.33, 493.88, 587.33], mode:"chime",
    cipher:"PACIFIC RELAY · 94218 · 31004 · 88271",
    say:["INTERVAL SIGNAL: CHERRY RIPE (AUSTRALIA / GUAM RELAY)", "GROUP CALL: 94218 · 94218 · 31004 · 88271 · 55109", "SISTER STATION TO E03 LINCOLNSHIRE POACHER"] }
];

function dgCalcHeterodyne(freqKhz, stationKhz){
  const f = Number.isFinite(+freqKhz) ? +freqKhz : 4625;
  const s = Number.isFinite(+stationKhz) ? +stationKhz : 4625;
  const deltaKhz = Math.abs(f - s);
  const signal = Math.max(0, Math.min(1, Math.exp(-Math.pow(deltaKhz / 24, 2))));
  const staticMix = Math.max(0.12, Math.min(1, 1 - signal * 0.85));
  const locked = deltaKhz <= 4;
  const beatHz = (deltaKhz <= 0.6 || deltaKhz > 90)
    ? 0
    : Math.max(85, Math.min(2800, Math.round(90 + deltaKhz * 32)));
  const sMeter = signal >= 0.92 ? "S9+20dB"
    : signal >= 0.72 ? "S9+10dB"
    : signal >= 0.45 ? "S7"
    : signal >= 0.2 ? "S4"
    : "S1";
  return { deltaKhz, signal, staticMix, beatHz, locked, sMeter };
}

function dgNearestStation(freqKhz){
  let bestIdx = 0, bestDelta = Infinity;
  for(let i = 0; i < SW_STATIONS.length; i++){
    const d = Math.abs(freqKhz - SW_STATIONS[i].khz);
    if(d < bestDelta){ bestDelta = d; bestIdx = i; }
  }
  return { idx: bestIdx, station: SW_STATIONS[bestIdx], het: dgCalcHeterodyne(freqKhz, SW_STATIONS[bestIdx].khz) };
}

function numbersOpen(startIdx = 0){
  resetBonusCleanup(null);
  if(typeof eggFound === "function") eggFound("SRCH:numbers");
  const initIdx = Math.max(0, Math.min(SW_STATIONS.length - 1, startIdx | 0));
  let dialKhz = SW_STATIONS[initIdx].khz;
  let radioVol = 0.72;
  let stop = false, muted = false, step = 0, raf = 0, iv = 0;
  let nsSrc = null, nsGain = null, hetOsc = null, hetGain = null;

  $("#setup .h").textContent = "SW-76 SHORTWAVE NUMBERS RECEIVER";
  $("#setupBody").innerHTML = `<div id="ns_wrap" class="ns_wrap">
    <div class="ns_hdr">
      <div class="ns_freq_big" id="ns_khz">${dialKhz.toFixed(1)} kHz</div>
      <div class="ns_smeter" id="ns_smeter">S9+20dB · LOCKED</div>
    </div>
    <canvas id="ns_cv" width="540" height="108" class="ns_cv"></canvas>
    <div class="ns_dial_row">
      <button id="ns_dn" type="button" title="Tune down 10 kHz">-10</button>
      <input id="ns_dial" type="range" min="3000" max="12000" step="1" value="${dialKhz}" aria-label="Shortwave frequency kHz">
      <button id="ns_up" type="button" title="Tune up 10 kHz">+10</button>
      <button id="ns_scan" type="button" title="Scan to next station">Next Stn</button>
    </div>
    <div class="ns_cipher" id="ns_cipher" aria-live="polite">CIPHER STANDBY</div>
    <div id="ns_log" class="ns_log"></div>
    <div class="phmon" id="ph_mon" style="margin-top:6px"><i></i><span id="ns_freq">TUNING...</span></div>
    <div class="phbar ns_presets">
      <button id="ns_s0" type="button">4625 UVB-76</button>
      <button id="ns_s1" type="button">6485 POACHER</button>
      <button id="ns_s2" type="button">5310 RHAPSODY</button>
      <button id="ns_s3" type="button">7510 YOSEMITE</button>
      <button id="ns_s4" type="button">9420 CHERRY</button>
    </div>
    <div class="phbar ns_actions">
      <button id="ns_mut" type="button">Audio: ON</button>
      ${typeof renderVolPillHtml === "function" ? renderVolPillHtml("ns_vol", { local:true, val:Math.round(radioVol * 100), title:"Shortwave radio volume", ariaLabel:"Shortwave radio volume" }) : ""}
      <button id="ns_otp" type="button">Intercept Lead</button>
      <button id="ns_trk" type="button">Broadcast Track</button>
      <button id="cl" type="button">Power Off</button>
    </div>
  </div>`;

  const cv = $("#ns_cv"), g = cv?.getContext?.("2d"), W = cv ? cv.width : 540, H = cv ? cv.height : 108;
  const log = $("#ns_log");

  const addLog = line => {
    if(!$("#ns_log")) return;
    log.textContent += (log.textContent ? "\n" : "") + line;
    const lines = log.textContent.split("\n");
    if(lines.length > 42) log.textContent = lines.slice(-42).join("\n");
    log.scrollTop = log.scrollHeight;
  };

  const stopRadioAudio = () => {
    try{ nsSrc?.stop(); }catch{}
    try{ nsSrc?.disconnect(); nsGain?.disconnect(); }catch{}
    try{ hetOsc?.stop(); }catch{}
    try{ hetOsc?.disconnect(); hetGain?.disconnect(); }catch{}
    nsSrc = null; nsGain = null; hetOsc = null; hetGain = null;
  };

  const ensureRadioAudio = () => {
    if(typeof initAudio === "function") initAudio();
    const ctx = dgAc(), sb = dgSynthBus(), nb = dgNoiseBuf();
    if(!ctx || muted || stop) return;
    const { het } = dgNearestStation(dialKhz);
    if(!nsSrc && nb){
      try{
        const src = ctx.createBufferSource(); src.buffer = nb; src.loop = true;
        const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 1750; bp.Q.value = 1.0;
        const gn = ctx.createGain(); gn.gain.value = (0.008 + het.staticMix * 0.022) * radioVol;
        src.connect(bp); bp.connect(gn); gn.connect(ctx.destination); if(sb) gn.connect(sb);
        src.start(); nsSrc = src; nsGain = gn;
      }catch{}
    }
    if(!hetOsc){
      try{
        const osc = ctx.createOscillator(), gn = ctx.createGain();
        osc.type = "sine"; osc.frequency.value = het.beatHz || 440;
        gn.gain.value = het.beatHz > 0 ? Math.min(0.018, (1 - het.signal) * 0.018) * radioVol : 0.0001;
        osc.connect(gn); gn.connect(ctx.destination); if(sb) gn.connect(sb);
        osc.start(); hetOsc = osc; hetGain = gn;
      }catch{}
    }
  };

  const updateRadioAudio = () => {
    const ctx = dgAc();
    if(!ctx || muted || stop) return;
    const { het } = dgNearestStation(dialKhz);
    const t = ctx.currentTime;
    if(nsGain){
      try{
        const target = (0.005 + het.staticMix * 0.024) * radioVol;
        if(typeof nsGain.gain.setTargetAtTime === "function") nsGain.gain.setTargetAtTime(target, t, 0.04);
        else nsGain.gain.setValueAtTime(target, t);
      }catch{}
    }
    if(hetOsc && hetGain){
      try{
        const hz = het.beatHz > 0 ? het.beatHz : 220;
        const lvl = het.beatHz > 0 ? Math.max(0.0001, Math.min(0.018, Math.sin(Math.min(1, het.deltaKhz / 45) * Math.PI) * 0.018) * radioVol) : 0.0001;
        if(typeof hetOsc.frequency.setTargetAtTime === "function") hetOsc.frequency.setTargetAtTime(hz, t, 0.03);
        else hetOsc.frequency.setValueAtTime(hz, t);
        if(typeof hetGain.gain.setTargetAtTime === "function") hetGain.gain.setTargetAtTime(lvl, t, 0.04);
        else hetGain.gain.setValueAtTime(lvl, t);
      }catch{}
    }
  };

  const cleanup = () => {
    stop = true;
    if(raf && typeof cancelAnimationFrame === "function") cancelAnimationFrame(raf);
    raf = 0;
    clearInterval(iv); iv = 0;
    stopRadioAudio();
    if(bonusModalCleanup === cleanup) bonusModalCleanup = null;
  };
  resetBonusCleanup(cleanup);

  const swNote = (f, type, dur, vol) => {
    const ctx = dgAc(), sb = dgSynthBus();
    const gVal = vol * radioVol;
    if(!ctx || muted || !f || gVal <= 0.0006) return;
    try{
      const t = ctx.currentTime + 0.005, o = ctx.createOscillator(), gn = ctx.createGain();
      o.type = type; o.frequency.setValueAtTime(f, t);
      gn.gain.setValueAtTime(gVal, t); gn.gain.exponentialRampToValueAtTime(0.0004, t + dur);
      o.connect(gn); gn.connect(ctx.destination); if(sb) gn.connect(sb);
      o.start(t); o.stop(t + dur + 0.02);
    }catch{}
  };

  const genGroup = () => String(Math.floor(10000 + Math.random() * 90000));

  const syncDialUi = (announce = false) => {
    const { idx, station, het } = dgNearestStation(dialKhz);
    if($("#ns_khz")) $("#ns_khz").textContent = dialKhz.toFixed(1) + " kHz";
    if($("#ns_dial")) $("#ns_dial").value = String(Math.round(dialKhz));
    if($("#ns_smeter")){
      $("#ns_smeter").textContent = het.sMeter + (het.locked ? " · LOCKED" : het.signal > 0.25 ? " · DRIFTING" : " · STATIC");
      $("#ns_smeter").classList.toggle("locked", het.locked);
    }
    if($("#ns_freq")){
      $("#ns_freq").textContent = het.signal >= 0.45
        ? station.freq + " · " + station.tag
        : dialKhz.toFixed(1) + " kHz · INTER-STATION STATIC (" + het.sMeter + ")";
    }
    if($("#ns_cipher")){
      $("#ns_cipher").textContent = het.locked
        ? "DECODED: " + station.cipher
        : het.signal >= 0.35
          ? "PARTIAL CARRIER (" + Math.round(het.signal * 100) + "%): " + station.call + " ···"
          : "NO CARRIER LOCK — SWEEP DIAL TOWARD MARKERS";
    }
    for(let i = 0; i < SW_STATIONS.length; i++){
      $("#ns_s" + i)?.classList.toggle("on", het.locked && i === idx);
    }
    updateRadioAudio();
    if(announce && het.locked){
      addLog("TUNED TO " + station.freq + " [" + station.tag + "]");
      addLog(station.say[0]);
      if(!muted) swNote(980, "sine", 0.08, 0.015);
    }
  };

  const tunePreset = idx => {
    const safeIdx = Math.max(0, Math.min(SW_STATIONS.length - 1, idx | 0));
    dialKhz = SW_STATIONS[safeIdx].khz;
    step = 0;
    syncDialUi(true);
  };

  const tick = () => {
    if(stop || !$("#ns_cv")){ cleanup(); return; }
    const { station, het } = dgNearestStation(dialKhz);
    const note = station.notes[step % station.notes.length];
    if(!muted && dgAc()){
      ensureRadioAudio();
      updateRadioAudio();
      if(het.signal > 0.14 && note){
        const detune = (dialKhz - station.khz) * 2.5;
        const f = Math.max(40, note + detune);
        const vol = het.signal * (station.mode === "musicbox" ? 0.022 : 0.017);
        if(station.mode === "buzz") swNote(f, "sawtooth", 0.85, vol);
        else if(station.mode === "chime") swNote(f, "square", 0.23, vol);
        else if(station.mode === "pulse") swNote(f, "sawtooth", 0.14, vol);
        else swNote(f, "triangle", 0.22, vol);
      }
    }
    if(het.locked && step > 0 && step % station.notes.length === 0){
      const msg = station.mode === "buzz"
        ? station.call + " · GROUP " + genGroup() + " " + genGroup()
        : "TX " + genGroup() + " " + genGroup() + " " + genGroup() + " " + genGroup();
      addLog(msg);
      if(typeof phMon === "function") phMon(station.freq + " · SIGNAL " + het.sMeter, 450);
    }
    step++;
  };

  const t0 = performance.now();
  const draw = now => {
    if(stop || !$("#ns_cv")){ cleanup(); return; }
    if(g){
      const t = (now - t0) / 1000;
      const { idx, station, het } = dgNearestStation(dialKhz);
      const isLight = document.body?.dataset?.theme === "daycast";
      g.fillStyle = isLight ? "#eef5f0" : "#030a06";
      g.fillRect(0, 0, W, H);
      g.strokeStyle = isLight ? "rgba(18,110,58,.15)" : "rgba(60,220,120,.14)";
      g.lineWidth = 1;
      for(let x = 24; x < W; x += 36){ g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
      for(let y = 20; y < H; y += 22){ g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
      const xForKhz = khz => 18 + ((khz - 3000) / 9000) * (W - 36);
      /* station beacon pips along dial */
      for(let i = 0; i < SW_STATIONS.length; i++){
        const sx = xForKhz(SW_STATIONS[i].khz);
        const active = het.locked && i === idx;
        g.fillStyle = active ? (isLight ? "#b45309" : "#ffe066") : (isLight ? "#0f7644" : "#2e9f5e");
        g.fillRect(sx - 2, H - 18, 4, active ? 14 : 9);
      }
      /* live shortwave waveform */
      const cx = xForKhz(dialKhz);
      g.strokeStyle = muted ? (isLight ? "#64748b" : "#2a6842") : (isLight ? "#0a6b38" : "#4eff88");
      g.lineWidth = 1.7;
      g.beginPath();
      const baseHz = 2.8 + (idx * 1.4);
      for(let x = 0; x <= W; x += 3){
        const env = Math.exp(-Math.pow((x - cx) / 56, 2));
        const carrier = (Math.sin(x * 0.08 * baseHz - t * 10) * 16 + Math.sin(x * 0.27 + t * 16) * 5) * env * het.signal;
        const noise = (Math.random() - 0.5) * (4 + het.staticMix * 16);
        const yy = H * 0.52 + carrier + noise;
        if(x === 0) g.moveTo(x, yy); else g.lineTo(x, yy);
      }
      g.stroke();
      /* tuning needle */
      g.strokeStyle = isLight ? "#c2410c" : "#ffe066";
      g.lineWidth = 2;
      g.beginPath(); g.moveTo(cx, 16); g.lineTo(cx, H - 4); g.stroke();
      g.fillStyle = isLight ? "#0b4d2a" : "#8cffb4";
      g.font = "bold 11px Consolas,monospace";
      const lbl = `${dialKhz.toFixed(1)} kHz  ${het.signal >= 0.45 ? station.tag : "STATIC"}  [${het.sMeter}]`;
      g.fillText(lbl, 8, 13);
    }
    raf = requestAnimationFrame(draw);
  };

  for(let i = 0; i < SW_STATIONS.length; i++){
    const btn = $("#ns_s" + i);
    if(btn) btn.onclick = () => tunePreset(i);
  }
  const dialEl = $("#ns_dial");
  if(dialEl) dialEl.oninput = () => { dialKhz = +dialEl.value; syncDialUi(false); };
  if($("#ns_dn")) $("#ns_dn").onclick = () => { dialKhz = Math.max(3000, dialKhz - 10); syncDialUi(false); };
  if($("#ns_up")) $("#ns_up").onclick = () => { dialKhz = Math.min(12000, dialKhz + 10); syncDialUi(false); };
  if($("#ns_scan")) $("#ns_scan").onclick = () => {
    const cur = dgNearestStation(dialKhz);
    tunePreset((cur.idx + 1) % SW_STATIONS.length);
  };
  let paintNsVol = null;
  const syncRadioMuteBtn = () => {
    const b = $("#ns_mut");
    if(b){
      b.textContent = muted ? "Audio: OFF" : "Audio: ON";
      b.classList.toggle("on", muted);
    }
  };
  if(typeof wireVolPill === "function"){
    paintNsVol = wireVolPill($("#ns_wrap") || $("#setupBody"), "ns_vol", {
      value: 72,
      onSet: pct => {
        const wasMuted = muted;
        radioVol = Math.max(0, Math.min(1, pct / 100));
        muted = radioVol <= 0.001;
        syncRadioMuteBtn();
        if(muted) stopRadioAudio();
        else { if(wasMuted || !nsSrc) ensureRadioAudio(); updateRadioAudio(); }
      }
    });
  }
  $("#ns_mut").onclick = function(){
    muted = !muted;
    if(!muted && radioVol <= 0.001) radioVol = 0.72;
    syncRadioMuteBtn();
    paintNsVol?.(muted ? 0 : Math.round(radioVol * 100));
    if(muted) stopRadioAudio(); else { ensureRadioAudio(); updateRadioAudio(); }
  };
  $("#ns_otp").onclick = () => {
    const grp = [genGroup(), genGroup(), genGroup()].join(" ");
    const l = typeof leadPick === "function" ? leadPick(["blue", "beige", "box", "red", "srch"]) : null;
    addLog("DECODED OTP [" + grp + "] -> " + (l ? l.op : "ALL NETWORK LEADS LOGGED"));
    if(typeof notesBtn === "function") notesBtn();
  };
  $("#ns_trk").onclick = () => {
    if(typeof tok !== "undefined" && tok && typeof eggPlay === "function"){
      eggPlay([["Gyroscope", "Boards of Canada"], ["Poor Places", "Wilco"], ["The National Anthem", "Radiohead"]]).then(tr => {
        addLog(tr ? "CARRIER MATCH: " + tr.name : "Broadcast track not found in catalogue.");
      });
      return;
    }
    /* Offline-safe synthetic numbers-station interval broadcast */
    if(typeof initAudio === "function") initAudio();
    const { station } = dgNearestStation(dialKhz);
    addLog("OFFLINE SYNTH BROADCAST: " + station.tag + " · " + station.cipher);
    station.notes.slice(0, 6).forEach((hz, i) => {
      if(hz) setTimeout(() => { if(!stop && !muted) swNote(hz, "triangle", 0.22, 0.025); }, i * 165);
    });
  };
  $("#cl").onclick = () => { cleanup(); $("#setupBody").innerHTML = ""; $("#setup").classList.remove("show"); };

  tunePreset(initIdx);
  iv = setInterval(tick, 320);
  draw(t0);
  $("#setup").classList.add("show");
  if(typeof notesBtn === "function") notesBtn();
}

/* ================= Legacy Constants Preserved 100% for Tests ================= */
const SYNTH_KEYS = [
  { note:"C4", key:"a", hz:261.63, blk:false },
  { note:"C#4", key:"w", hz:277.18, blk:true },
  { note:"D4", key:"s", hz:293.66, blk:false },
  { note:"D#4", key:"e", hz:311.13, blk:true },
  { note:"E4", key:"d", hz:329.63, blk:false },
  { note:"F4", key:"f", hz:349.23, blk:false },
  { note:"F#4", key:"t", hz:369.99, blk:true },
  { note:"G4", key:"g", hz:392.00, blk:false },
  { note:"G#4", key:"y", hz:415.30, blk:true },
  { note:"A4", key:"h", hz:440.00, blk:false },
  { note:"A#4", key:"u", hz:466.16, blk:true },
  { note:"B4", key:"j", hz:493.88, blk:false },
  { note:"C5", key:"k", hz:523.25, blk:false }
];
const SYNTH_RIFFS = [
  { name:"Da Funk", ms:170, seq:[0,3,5,7,5,3,0,-1, 0,3,5,10,8,7,5,-1] },
  { name:"Axel Arp", ms:155, seq:[5,5,8,5,10,5,3,2, 5,5,12,10,8,5,0,-1] },
  { name:"VL-1 Demo", ms:180, seq:[0,4,7,12,7,4,0,-1, 2,5,9,11,9,7,5,4] }
];

const ACID_SCALES = [
  { name:"Acid Minor", hz:[55, 65.41, 73.42, 82.41, 87.31, 98.00, 110.00, 130.81] },
  { name:"Pentatonic", hz:[65.41, 77.78, 87.31, 98.00, 116.54, 130.81, 155.56, 174.61] },
  { name:"Phrygian", hz:[55, 58.27, 73.42, 82.41, 87.31, 98.00, 103.83, 130.81] }
];

/* ================= Konami Code Global Detector ================= */
const KONAMI_SEQ = ["arrowup", "arrowup", "arrowdown", "arrowdown", "arrowleft", "arrowright", "arrowleft", "arrowright", "b", "a"];
let konamiPos = 0;
function konamiFeed(key){
  const k = String(key || "").toLowerCase();
  if(k === KONAMI_SEQ[konamiPos]) konamiPos++;
  else if(konamiPos === 2 && k === "arrowup") konamiPos = 2;
  else konamiPos = (k === KONAMI_SEQ[0] ? 1 : 0);
  if(konamiPos < KONAMI_SEQ.length) return false;
  konamiPos = 0;
  if(typeof initAudio === "function") initAudio();
  const ctx = dgAc(), sb = dgSynthBus();
  if(ctx){
    const notes = [659.25, 783.99, 1318.51, 1046.5, 1174.66, 1567.98];
    notes.forEach((f, i) => {
      const t = ctx.currentTime + 0.01 + i * 0.075, o = ctx.createOscillator(), gn = ctx.createGain();
      o.type = "square"; o.frequency.setValueAtTime(f, t);
      gn.gain.setValueAtTime(0.025, t); gn.gain.exponentialRampToValueAtTime(0.0004, t + 0.07);
      o.connect(gn); gn.connect(ctx.destination); if(sb) gn.connect(sb);
      o.start(t); o.stop(t + 0.08);
    });
  }
  if(typeof eggFound === "function") eggFound("SRCH:konami");
  if(typeof faqReveal === "function") faqReveal();
  if(typeof leadPick === "function") leadPick(["blue", "beige", "box", "red", "srch"]);
  if(typeof notesBtn === "function") notesBtn();
  if(typeof flash === "function") flash("30 LIVES GRANTED - KONAMI CODE ACCEPTED (CHECK MENU)", true);
  return true;
}
document.addEventListener("keydown", e => {
  if((typeof isEditableTarget === "function" && isEditableTarget(e.target)) || e.ctrlKey || e.metaKey || e.altKey || $("#setup")?.classList.contains("show")) return;
  konamiFeed(e.key);
});

/* ================= Tap BPM Helper (preserved) ================= */
function metronomeCalcBpm(stamps){
  if(!Array.isArray(stamps) || stamps.length < 2) return 0;
  let total = 0, count = 0;
  for(let i = 1; i < stamps.length; i++){
    const dt = stamps[i] - stamps[i - 1];
    if(dt >= 200 && dt <= 2000){ total += dt; count++; }
  }
  if(!count) return 0;
  return Math.max(40, Math.min(240, Math.round(60000 / (total / count))));
}

/* ================= DayGroove! Studio Data & Pure Testable Helpers ================= */
const DG_VOICE_NAMES = ["BD", "SD", "CH", "CP", "OH", "CB"];
const DG_VOICE_LABELS = ["Kick", "Snare", "Cl.Hat", "Clap", "Op.Hat", "Cowbell"];
const DG_GM_DRUMS = [36, 38, 42, 39, 46, 56];
const DG_NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const DG_ACID_SCALE_SEMITONES = [
  [0, 2, 3, 5, 7, 8, 10],   // Acid Minor (natural minor)
  [0, 3, 5, 7, 10],         // Minor Pentatonic
  [0, 1, 3, 5, 7, 8, 10]    // Phrygian
];

const DG_DRUM_PRESETS = [
  { name:"Electro '84", bpm:127, swing:8, rows:[
    [2,0,0,0, 0,0,1,0, 0,0,2,0, 0,0,0,0],
    [0,0,0,0, 2,0,0,0, 0,0,0,0, 2,0,0,0],
    [1,1,1,0, 1,1,1,1, 1,1,1,0, 1,1,1,1],
    [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,1],
    [0,0,0,1, 0,0,0,0, 0,0,0,1, 0,0,0,0],
    [1,0,0,1, 0,0,1,0, 0,1,0,0, 1,0,0,0] ] },
  { name:"Acid House", bpm:124, swing:14, rows:[
    [2,0,0,0, 2,0,0,0, 2,0,0,0, 2,0,0,0],
    [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
    [0,0,1,0, 0,0,1,0, 0,0,1,0, 0,0,1,1],
    [0,0,0,0, 1,0,0,0, 0,0,1,0, 2,0,0,0],
    [0,0,2,0, 0,0,2,0, 0,0,2,0, 0,0,2,0],
    [0,0,0,0, 0,0,0,1, 0,0,0,0, 0,0,0,1] ] },
  { name:"Miami Bass", bpm:130, swing:6, rows:[
    [2,0,0,1, 0,0,2,0, 1,0,0,0, 2,0,1,0],
    [0,0,0,0, 2,0,0,1, 0,0,0,0, 2,0,0,0],
    [1,1,1,1, 1,1,1,1, 1,1,1,1, 1,1,1,1],
    [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,1,0],
    [0,0,0,0, 0,0,0,0, 0,0,1,0, 0,0,0,1],
    [1,0,1,0, 0,1,0,0, 1,0,1,0, 0,0,1,0] ] },
  { name:"Boom Bap", bpm:92, swing:38, rows:[
    [2,0,0,0, 0,0,0,1, 0,0,2,0, 0,0,0,0],
    [0,0,0,0, 2,0,0,0, 0,0,0,0, 2,0,0,0],
    [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,1],
    [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,1,0,0],
    [0,0,0,0, 0,0,1,0, 0,0,0,0, 0,0,1,0],
    [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0] ] },
  { name:"Detroit Techno", bpm:132, swing:10, rows:[
    [2,0,0,0, 2,0,0,0, 2,0,0,0, 2,0,0,1],
    [0,0,0,0, 1,0,0,0, 0,0,0,1, 1,0,0,0],
    [1,0,1,1, 1,0,1,1, 1,0,1,1, 1,0,1,1],
    [0,0,0,0, 2,0,0,0, 0,0,0,0, 2,0,0,0],
    [0,0,2,0, 0,0,2,0, 0,0,2,0, 0,0,2,0],
    [0,0,0,1, 0,0,0,0, 0,1,0,0, 0,0,1,0] ] },
  { name:"Synthwave", bpm:108, swing:0, rows:[
    [2,0,0,0, 0,0,0,0, 2,0,0,0, 0,0,1,0],
    [0,0,0,0, 2,0,0,0, 0,0,0,0, 2,0,0,0],
    [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,0],
    [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
    [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,1,0],
    [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0] ] }
];
/* Legacy 4-voice constants derived directly from DayGroove! tables (single source of truth) */
const DRUM_NAMES = DG_VOICE_NAMES.slice(0, 4);
const DRUM_PRESETS = DG_DRUM_PRESETS.slice(0, 4).map((p, i) => ({
  name: i === 0 ? "Planet Rock" : p.name,
  bpm: p.bpm,
  rows: p.rows.slice(0, 4).map(r => r.map(v => (v ? 1 : 0)))
}));

const DG_ACID_PRESETS = [
  { name:"Phuture 303", wave:"sawtooth", cutoff:1180, res:12.5, envMod:0.78, decay:0.24, drive:0.42, steps:[
    [9,0,1,1,0],[9,0,1,0,0],[9,1,1,1,1],[0,1,1,0,0],
    [9,0,1,0,0],[7,0,1,0,1],[9,0,1,1,0],[0,0,0,0,0],
    [9,0,1,1,0],[4,1,1,0,1],[2,1,1,1,0],[0,1,1,0,0],
    [9,0,1,0,0],[7,0,1,1,1],[9,0,1,0,0],[4,0,1,0,0] ] },
  { name:"Squelch Line", wave:"sawtooth", cutoff:840, res:15.0, envMod:0.9, decay:0.19, drive:0.55, steps:[
    [0,0,1,1,0],[0,1,1,0,1],[3,0,1,0,0],[0,0,1,0,0],
    [7,0,1,1,0],[0,0,0,0,0],[10,0,1,1,1],[7,0,1,0,0],
    [0,0,1,1,0],[3,0,1,0,1],[5,0,1,1,0],[3,0,1,0,0],
    [7,0,1,0,0],[10,0,1,1,1],[0,1,1,1,0],[7,0,1,0,0] ] },
  { name:"Electro Arp", wave:"square", cutoff:1650, res:8.5, envMod:0.65, decay:0.18, drive:0.25, steps:[
    [9,0,1,1,0],[0,1,1,0,0],[4,1,1,0,0],[9,1,1,1,0],
    [4,1,1,0,0],[0,1,1,0,0],[9,0,1,0,0],[7,0,1,0,0],
    [5,0,1,1,0],[9,0,1,0,0],[0,1,1,0,0],[5,1,1,1,0],
    [4,1,1,0,1],[0,1,1,0,0],[7,0,1,1,0],[4,0,1,0,0] ] },
  { name:"Deep Sub", wave:"square", cutoff:520, res:6.0, envMod:0.45, decay:0.32, drive:0.18, steps:[
    [0,-1,1,1,0],[0,-1,0,0,0],[0,-1,1,0,0],[0,0,1,0,1],
    [0,-1,0,0,0],[3,-1,1,0,0],[5,-1,1,1,0],[0,-1,0,0,0],
    [0,-1,1,1,0],[0,-1,0,0,0],[7,-1,1,0,1],[5,-1,1,0,0],
    [3,-1,1,1,0],[0,-1,0,0,0],[10,-1,1,0,0],[0,-1,0,0,0] ] },
  { name:"Rave Siren", wave:"sawtooth", cutoff:1920, res:14.2, envMod:0.86, decay:0.22, drive:0.62, steps:[
    [9,0,1,1,1],[9,1,1,1,0],[7,1,1,0,1],[4,1,1,1,0],
    [2,1,1,0,0],[0,1,1,1,1],[9,0,1,0,0],[0,1,1,0,0],
    [9,0,1,1,1],[0,1,1,0,0],[4,1,1,1,1],[7,1,1,1,0],
    [9,1,1,1,0],[7,1,1,0,1],[4,1,1,0,0],[2,1,1,0,0] ] }
];

const DG_SYNTH_PATCHES = [
  { id:"square", name:"Retro Square Lead", badge:"SQUARE", wave:"square", detune:0, fmRatio:0, fmAmt:0, atk:0.008, rel:0.26, cut:3600 },
  { id:"saw", name:"Warm Analog Saw", badge:"SAWTOOTH", wave:"sawtooth", detune:6, fmRatio:0, fmAmt:0, atk:0.012, rel:0.32, cut:2900 },
  { id:"supersaw", name:"Dual SuperSaw", badge:"SUPERSAW", wave:"sawtooth", detune:16, fmRatio:0, fmAmt:0, atk:0.016, rel:0.42, cut:4200 },
  { id:"fmbell", name:"FM Glass Bell", badge:"FM BELL", wave:"sine", detune:0, fmRatio:3.0, fmAmt:260, atk:0.004, rel:0.65, cut:5600 },
  { id:"pad", name:"Lush Pad", badge:"LUSH PAD", wave:"triangle", detune:12, fmRatio:0, fmAmt:0, atk:0.11, rel:0.85, cut:2200 }
];

const DG_CHORD_INTERVALS = {
  minor: [0, 3, 7],
  major: [0, 4, 7],
  maj7:  [0, 4, 7, 11],
  min7:  [0, 3, 7, 10]
};

const DG_METRO_SIGS = [
  [4, "4/4"], [3, "3/4"], [6, "6/8"], [2, "2/4"], [5, "5/4"], [7, "7/8"]
];
const DG_METRO_SUBS = [
  { id:1, label:"1/4" },
  { id:2, label:"1/8" },
  { id:3, label:"Triplets" },
  { id:4, label:"1/16" }
];

const DG_STORAGE_KEY = "ra_daygroove";

function dgEuclidean(pulses, steps = 16, rotate = 0){
  const n = Math.max(1, Math.min(32, Math.round(+steps || 16)));
  const k = Math.max(0, Math.min(n, Math.round(+pulses || 0)));
  if(k === 0) return new Array(n).fill(0);
  if(k === n) return new Array(n).fill(1);
  let groups = Array.from({ length: k }, () => [1]);
  let rem = Array.from({ length: n - k }, () => [0]);
  while(rem.length > 1){
    const m = Math.min(groups.length, rem.length);
    const next = [];
    for(let i = 0; i < m; i++) next.push(groups[i].concat(rem[i]));
    rem = groups.length > m ? groups.slice(m) : rem.slice(m);
    groups = next;
  }
  const out = [];
  for(const g of groups) for(const v of g) out.push(v);
  for(const r of rem) for(const v of r) out.push(v);
  const rot = ((Math.round(+rotate || 0) % n) + n) % n;
  if(!rot) return out;
  return out.map((_, i) => out[(i - rot + n) % n]);
}

function dgStepTime(step, bpm = 124, swing = 0){
  const s = Math.max(0, Math.floor(+step || 0));
  const safeBpm = Math.max(50, Math.min(200, Number.isFinite(+bpm) ? +bpm : 124));
  const safeSwing = Math.max(0, Math.min(65, Number.isFinite(+swing) ? +swing : 0));
  const s16 = 60 / safeBpm / 4;
  const swingSec = (s % 2 === 1) ? (safeSwing / 100) * (s16 * 0.5) : 0;
  return s * s16 + swingSec;
}

function dgMakeAcidSteps(rawSteps){
  const defSteps = DG_ACID_PRESETS[0].steps;
  const src = Array.isArray(rawSteps) && rawSteps.length === 16 ? rawSteps : defSteps;
  const out = [];
  for(let i = 0; i < 16; i++){
    const s = (i in src && src[i] !== null && src[i] !== undefined) ? src[i] : defSteps[i];
    if(Array.isArray(s)){
      out.push({ note: ((s[0] | 0) % 12 + 12) % 12, oct: Math.max(-1, Math.min(1, s[1] | 0)), gate: s[2] ? 1 : 0, accent: s[3] ? 1 : 0, slide: s[4] ? 1 : 0 });
    } else if(s && typeof s === "object"){
      out.push({ note: ((s.note | 0) % 12 + 12) % 12, oct: Math.max(-1, Math.min(1, s.oct | 0)), gate: s.gate ? 1 : 0, accent: s.accent ? 1 : 0, slide: s.slide ? 1 : 0 });
    } else {
      const d = defSteps[i];
      out.push({ note: ((d[0] | 0) % 12 + 12) % 12, oct: Math.max(-1, Math.min(1, d[1] | 0)), gate: d[2] ? 1 : 0, accent: d[3] ? 1 : 0, slide: d[4] ? 1 : 0 });
    }
  }
  return out;
}

function dgDefaultState(presetIdx = 0){
  const p = DG_DRUM_PRESETS[Math.max(0, Math.min(DG_DRUM_PRESETS.length - 1, presetIdx | 0))];
  const makeBank = idx => {
    const dp = DG_DRUM_PRESETS[idx % DG_DRUM_PRESETS.length];
    return dp.rows.map(r => r.slice());
  };
  return {
    v: 1,
    bpm: p.bpm,
    swing: p.swing || 0,
    vol: 0.85,
    activeBank: 0,
    drumPreset: Math.max(0, Math.min(DG_DRUM_PRESETS.length - 1, presetIdx | 0)),
    drumsMuted: false,
    drumBanks: [makeBank(presetIdx), makeBank((presetIdx + 1) % DG_DRUM_PRESETS.length), makeBank((presetIdx + 2) % DG_DRUM_PRESETS.length), makeBank((presetIdx + 4) % DG_DRUM_PRESETS.length)],
    drumMute: [false, false, false, false, false, false],
    drumVol: [1, 0.9, 0.78, 0.82, 0.72, 0.68],
    acid: {
      on: true,
      muted: false,
      presetIdx: 0,
      scaleIdx: 0,
      wave: DG_ACID_PRESETS[0].wave,
      cutoff: DG_ACID_PRESETS[0].cutoff,
      res: DG_ACID_PRESETS[0].res,
      envMod: DG_ACID_PRESETS[0].envMod,
      decay: DG_ACID_PRESETS[0].decay,
      drive: DG_ACID_PRESETS[0].drive,
      steps: dgMakeAcidSteps(DG_ACID_PRESETS[0].steps)
    },
    synth: {
      muted: false,
      patchIdx: 0,
      oct: 4,
      cutoff: 3600,
      release: 0.28,
      playMode: "single",
      chordType: "minor",
      arpMode: "off",
      arpDiv: 16,
      arpLatch: false,
      arpNotes: [60, 63, 67, 72]
    },
    metro: {
      on: false,
      sigIdx: 0,
      subDiv: 1
    }
  };
}

function dgSerializeState(state){
  const st = state && typeof state === "object" ? state : dgDefaultState(0);
  const clean = dgParseState(JSON.stringify(st)) || dgDefaultState(0);
  return JSON.stringify(clean);
}

function dgParseState(raw){
  if(raw === null || raw === undefined || raw === "") return null;
  let obj = raw;
  if(typeof raw === "string"){
    try{ obj = JSON.parse(raw); }catch{ return null; }
  }
  if(!obj || typeof obj !== "object" || Array.isArray(obj)) return null;
  const def = dgDefaultState(0);
  const clamp = (v, lo, hi, fb) => {
    if(v === null || v === undefined || v === "" || typeof v === "boolean" || typeof v === "object") return fb;
    const n = +v;
    return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : fb;
  };
  const out = {
    v: 1,
    bpm: Math.round(clamp(obj.bpm, 50, 200, def.bpm)),
    swing: Math.round(clamp(obj.swing, 0, 65, def.swing)),
    vol: Math.round(clamp(obj.vol, 0, 1, def.vol) * 100) / 100,
    activeBank: Math.floor(clamp(obj.activeBank, 0, 3, 0)),
    drumPreset: Math.floor(clamp(obj.drumPreset, 0, DG_DRUM_PRESETS.length - 1, 0)),
    drumsMuted: !!obj.drumsMuted,
    drumBanks: [],
    drumMute: [],
    drumVol: [],
    acid: { ...def.acid },
    synth: { ...def.synth },
    metro: { ...def.metro }
  };
  for(let b = 0; b < 4; b++){
    const srcBank = Array.isArray(obj.drumBanks?.[b]) ? obj.drumBanks[b] : def.drumBanks[b];
    const rows = [];
    for(let r = 0; r < 6; r++){
      const srcRow = Array.isArray(srcBank?.[r]) ? srcBank[r] : def.drumBanks[b][r];
      const row = [];
      for(let c = 0; c < 16; c++){
        const val = srcRow?.[c] | 0;
        row.push(val === 2 ? 2 : val ? 1 : 0);
      }
      rows.push(row);
    }
    out.drumBanks.push(rows);
  }
  for(let r = 0; r < 6; r++){
    out.drumMute.push(!!obj.drumMute?.[r]);
    out.drumVol.push(Math.round(clamp(obj.drumVol?.[r], 0, 1, def.drumVol[r]) * 100) / 100);
  }
  if(obj.acid && typeof obj.acid === "object"){
    out.acid.on = obj.acid.on !== undefined ? !!obj.acid.on : true;
    out.acid.muted = !!obj.acid.muted;
    out.acid.presetIdx = Math.floor(clamp(obj.acid.presetIdx, 0, DG_ACID_PRESETS.length - 1, 0));
    out.acid.scaleIdx = Math.floor(clamp(obj.acid.scaleIdx, 0, ACID_SCALES.length - 1, 0));
    out.acid.wave = obj.acid.wave === "square" ? "square" : "sawtooth";
    out.acid.cutoff = Math.round(clamp(obj.acid.cutoff, 140, 5200, def.acid.cutoff));
    out.acid.res = Math.round(clamp(obj.acid.res, 1, 22, def.acid.res) * 10) / 10;
    out.acid.envMod = Math.round(clamp(obj.acid.envMod, 0, 1, def.acid.envMod) * 100) / 100;
    out.acid.decay = Math.round(clamp(obj.acid.decay, 0.06, 0.8, def.acid.decay) * 100) / 100;
    out.acid.drive = Math.round(clamp(obj.acid.drive, 0, 1, def.acid.drive) * 100) / 100;
    out.acid.steps = dgMakeAcidSteps(obj.acid.steps);
  }
  if(obj.synth && typeof obj.synth === "object"){
    out.synth.muted = !!obj.synth.muted;
    out.synth.patchIdx = Math.floor(clamp(obj.synth.patchIdx, 0, DG_SYNTH_PATCHES.length - 1, 0));
    out.synth.oct = Math.floor(clamp(obj.synth.oct, 2, 5, 4));
    out.synth.cutoff = Math.round(clamp(obj.synth.cutoff, 200, 8000, def.synth.cutoff));
    out.synth.release = Math.round(clamp(obj.synth.release, 0.05, 1.5, def.synth.release) * 100) / 100;
    out.synth.playMode = ["single", "chord", "arp"].includes(obj.synth.playMode) ? obj.synth.playMode : "single";
    out.synth.chordType = Object.hasOwn(DG_CHORD_INTERVALS, obj.synth.chordType) ? obj.synth.chordType : "minor";
    out.synth.arpMode = ["off", "up", "down", "updown", "rand"].includes(obj.synth.arpMode) ? obj.synth.arpMode : "off";
    out.synth.arpDiv = obj.synth.arpDiv === 8 ? 8 : 16;
    out.synth.arpLatch = !!obj.synth.arpLatch;
    out.synth.arpNotes = Array.isArray(obj.synth.arpNotes) && obj.synth.arpNotes.length
      ? obj.synth.arpNotes.slice(0, 8).map(n => Math.max(24, Math.min(96, Math.round(+n || 60))))
      : [60, 63, 67, 72];
  }
  if(obj.metro && typeof obj.metro === "object"){
    out.metro.on = !!obj.metro.on;
    out.metro.sigIdx = Math.floor(clamp(obj.metro.sigIdx, 0, DG_METRO_SIGS.length - 1, 0));
    out.metro.subDiv = [1, 2, 3, 4].includes(obj.metro.subDiv) ? obj.metro.subDiv : 1;
  }
  return out;
}

function dgBuildMidiEvents(state, bars = 2){
  const st = dgParseState(state) || dgDefaultState(0);
  const nBars = Math.max(1, Math.min(8, Math.round(+bars || 2)));
  const totalSteps = nBars * 16;
  const bank = st.drumBanks[st.activeBank] || st.drumBanks[0];
  const notes = [];

  for(let step = 0; step < totalSteps; step++){
    const s = step % 16;
    const beat = dgStepTime(step, st.bpm, st.swing) * (st.bpm / 60);

    /* Ch.10 (index 9) GM Percussion from 808 Beat */
    if(!st.drumsMuted){
      for(let r = 0; r < 6; r++){
        if(st.drumMute[r]) continue;
        const val = bank[r]?.[s] | 0;
        if(!val) continue;
        const baseVel = val === 2 ? 122 : 90;
        const v = Math.max(24, Math.min(127, Math.round(baseVel * (st.drumVol[r] ?? 0.85))));
        notes.push({ m: DG_GM_DRUMS[r], beat, dur: r === 4 ? 0.35 : 0.16, v, ch: 9 });
      }
    }

    /* Ch.0: 303 Acid Bassline */
    if(!st.acid.muted && st.acid.on){
      const as = st.acid.steps[s];
      if(as && as.gate){
        const midiNote = Math.max(24, Math.min(84, 36 + (as.oct * 12) + as.note));
        const dur = as.slide ? 0.29 : 0.18;
        const v = as.accent ? 116 : 84;
        notes.push({ m: midiNote, beat, dur, v, ch: 0 });
      }
    }

    /* Ch.1: DaySynth Arpeggio / Chord accompaniment */
    if(!st.synth.muted){
      const arpActive = st.synth.arpMode && st.synth.arpMode !== "off";
      const pool = st.synth.arpNotes?.length ? st.synth.arpNotes : [60, 63, 67, 72];
      if(arpActive){
        const trig = st.synth.arpDiv === 16 || (s % 2 === 0);
        if(trig){
          const idx = st.synth.arpDiv === 8 ? Math.floor(step / 2) : step;
          let noteM = pool[idx % pool.length];
          if(st.synth.arpMode === "down") noteM = pool[(pool.length - 1) - (idx % pool.length)];
          else if(st.synth.arpMode === "updown" && pool.length > 1){
            const span = (pool.length - 1) * 2;
            const pos = idx % span;
            noteM = pool[pos < pool.length ? pos : span - pos];
          }
          notes.push({ m: Math.max(36, Math.min(96, noteM)), beat, dur: st.synth.arpDiv === 8 ? 0.38 : 0.20, v: 78, ch: 1 });
        }
      } else if(s % 8 === 0){
        /* Gentle chord stab on beats 1 and 3 from active chord voicing */
        const root = 12 * (st.synth.oct + 1) + (st.acid.steps[s]?.note || 0);
        const ivs = DG_CHORD_INTERVALS[st.synth.chordType] || DG_CHORD_INTERVALS.minor;
        for(const iv of ivs){
          notes.push({ m: Math.max(48, Math.min(88, root + iv)), beat, dur: 0.75, v: 64, ch: 1 });
        }
      }
    }
  }

  notes.sort((a, b) => a.beat - b.beat || a.ch - b.ch || a.m - b.m);
  return {
    bpm: st.bpm,
    ppq: 480,
    bars: nBars,
    title: `DayGroove! ${DG_DRUM_PRESETS[st.drumPreset]?.name || "Pattern"} (${st.bpm} BPM)`,
    notes
  };
}

function dgExportSmf(state, bars = 2){
  const ev = dgBuildMidiEvents(state, bars);
  if(typeof midiBuildSmf === "function"){
    const normNotes = ev.notes.map(n => ({ ...n, v: n.v > 1 ? Math.max(0.05, Math.min(1, n.v / 127)) : n.v }));
    return midiBuildSmf({ bpm: ev.bpm, ppq: ev.ppq, title: ev.title, notes: normNotes });
  }
  /* Minimal self-contained Format-0 SMF fallback for stripped builds */
  const ppq = 480, mpqn = Math.round(60000000 / Math.max(40, Math.min(240, ev.bpm)));
  const vlq = n => {
    let v = Math.max(0, n | 0);
    const b = [v & 0x7f];
    while((v >>= 7) > 0) b.push((v & 0x7f) | 0x80);
    return b.reverse();
  };
  const raw = [];
  for(const n of ev.notes){
    const ch = (n.ch | 0) & 0x0f;
    const t0 = Math.max(0, Math.round(n.beat * ppq));
    const t1 = t0 + Math.max(12, Math.round((n.dur || 0.2) * ppq));
    const m = Math.max(0, Math.min(127, n.m | 0));
    const v = Math.max(1, Math.min(127, n.v | 0));
    raw.push({ t: t0, ord: 1, b: [0x90 | ch, m, v] });
    raw.push({ t: t1, ord: 0, b: [0x80 | ch, m, 0] });
  }
  raw.sort((a, b) => a.t - b.t || a.ord - b.ord);
  const trk = [0x00, 0xff, 0x51, 0x03, (mpqn >> 16) & 0xff, (mpqn >> 8) & 0xff, mpqn & 0xff];
  let prev = 0;
  for(const e of raw){ trk.push(...vlq(e.t - prev), ...e.b); prev = e.t; }
  trk.push(0x00, 0xff, 0x2f, 0x00);
  const len = trk.length;
  return new Uint8Array([
    0x4d,0x54,0x68,0x64, 0,0,0,6, 0,0, 0,1, (ppq >> 8) & 0xff, ppq & 0xff,
    0x4d,0x54,0x72,0x6b, (len >>> 24) & 0xff, (len >>> 16) & 0xff, (len >>> 8) & 0xff, len & 0xff,
    ...trk
  ]);
}

/* ================= DayGroove! Unified Studio Engine & UI ================= */
let dgSession = null;

function dgReadLockedBpm(){
  try{ return typeof lockedBpm === "number" && lockedBpm > 0 ? Math.round(lockedBpm) : 0; }catch{ return 0; }
}
function dgWriteLockedBpm(val){
  const v = Math.max(50, Math.min(200, Math.round(+val || 120)));
  try{
    if(typeof lockedBpm === "number"){
      lockedBpm = v;
      if(typeof S === "object" && S?.track?.uri && typeof bpmMap === "object" && bpmMap){
        bpmMap[S.track.uri] = v;
        if(typeof LS === "object" && LS?.set) LS.set("ra_bpmmap", bpmMap);
      }
      return true;
    }
  }catch{}
  return false;
}

function dgSoftClipCurve(amount){
  const k = Math.max(0, amount) * 50;
  const n = 256, curve = new Float32Array(n);
  for(let i = 0; i < n; i++){
    const x = (i * 2) / n - 1;
    curve[i] = k <= 0.1 ? x : ((3 + k) * x * 20 * (Math.PI / 180)) / (Math.PI + k * Math.abs(x));
  }
  return curve;
}

function dgBuild2OctKeys(loEl, hiEl, onDown, onUp){
  const whiteMask = [0, 2, 4, 5, 7, 9, 11];
  const blackPos = { 1: 0.72, 3: 1.78, 6: 3.70, 8: 4.74, 10: 5.78 };
  const loQwerty = ["z","","x","","c","v","","b","","n","","m"];
  const allBtns = [];

  const mountOct = (container, count, semitoneOffset, octOffset, keyLabels) => {
    if(!container) return;
    container.innerHTML = "";
    const nWhite = count === 13 ? 8 : 7;
    const whiteRow = document.createElement("div");
    whiteRow.className = "dg_kbd_whites";
    container.append(whiteRow);
    for(let i = 0; i < count; i++){
      const semi = i % 12;
      const isBlk = !whiteMask.includes(semi);
      const octRel = octOffset + Math.floor(i / 12);
      const noteIdx = semitoneOffset + i;
      let lastPtrAt = -1e9;
      const b = document.createElement("button");
      b.type = "button";
      b.className = isBlk ? "dg_k_blk" : "dg_k_wht";
      b.dataset.idx = String(noteIdx);
      b.dataset.semi = String(semi);
      b.dataset.octRel = String(octRel);
      const kl = keyLabels[i] ? keyLabels[i].toUpperCase() : "";
      b.setAttribute("aria-label", DG_NOTE_NAMES[semi] + (kl ? " key " + kl : ""));
      b.innerHTML = `<span class="dg_kn">${DG_NOTE_NAMES[semi]}</span><span class="dg_kk">${kl}</span>`;
      if(isBlk){
        const leftPct = (blackPos[semi] / nWhite) * 100;
        const wPct = (0.64 / nWhite) * 100;
        b.style.left = leftPct.toFixed(2) + "%";
        b.style.width = wPct.toFixed(2) + "%";
        container.append(b);
      } else {
        whiteRow.append(b);
      }
      b.onpointerdown = e => {
        e.preventDefault();
        lastPtrAt = typeof performance !== "undefined" ? performance.now() : Date.now();
        b.dataset.pdown = "1";
        onDown(noteIdx, e);
      };
      b.onpointerenter = e => {
        if(e.buttons & 1){
          lastPtrAt = typeof performance !== "undefined" ? performance.now() : Date.now();
          b.dataset.pdown = "1";
          onDown(noteIdx, e);
        }
      };
      b.onpointerup = () => { if(b.dataset.pdown){ b.dataset.pdown = ""; onUp(noteIdx); } };
      b.onpointercancel = () => { if(b.dataset.pdown){ b.dataset.pdown = ""; onUp(noteIdx); } };
      b.onpointerleave = () => { if(b.dataset.pdown){ b.dataset.pdown = ""; onUp(noteIdx); } };
      b.onclick = e => {
        /* Support synthetic .click() in tests & keyboard activation without double-triggering pointer clicks */
        const now = typeof performance !== "undefined" ? performance.now() : Date.now();
        if((e && e.detail === 0) || (now - lastPtrAt) > 350) onDown(noteIdx, e, true);
      };
      allBtns[noteIdx] = b;
    }
  };

  mountOct(loEl, 12, 0, -1, loQwerty);
  mountOct(hiEl, 13, 12, 0, SYNTH_KEYS.map(k => k.key));
  return allBtns;
}

/* ================= Extracted DayGroove! Synth Voices & Stage Dock Helpers ================= */
const dgMidiToHz = m => 440 * Math.pow(2, (m - 69) / 12);

function dgTriggerDrumAt(st, connectOut, row, velLevel, time){
  const ctx = dgAc(), nb = dgNoiseBuf();
  if(!ctx || !velLevel) return;
  const vScale = (velLevel === 2 ? 1.28 : 0.88) * (st.drumVol[row] ?? 0.85);
  if(vScale <= 0.01) return;
  const t = Math.max(ctx.currentTime, time);
  try{
    if(row === 0){
      const o = ctx.createOscillator(), gn = ctx.createGain();
      o.type = "sine";
      o.frequency.setValueAtTime(velLevel === 2 ? 168 : 150, t);
      o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
      gn.gain.setValueAtTime(0.28 * vScale, t);
      gn.gain.exponentialRampToValueAtTime(0.0006, t + 0.30);
      o.connect(gn); connectOut(gn);
      o.start(t); o.stop(t + 0.32);
    } else if(row === 1){
      const o = ctx.createOscillator(), og = ctx.createGain();
      o.type = "triangle";
      o.frequency.setValueAtTime(195, t);
      o.frequency.exponentialRampToValueAtTime(98, t + 0.075);
      og.gain.setValueAtTime(0.11 * vScale, t);
      og.gain.exponentialRampToValueAtTime(0.0005, t + 0.10);
      o.connect(og); connectOut(og);
      o.start(t); o.stop(t + 0.11);
      if(nb){
        const s = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), ng = ctx.createGain();
        s.buffer = nb; bp.type = "bandpass"; bp.frequency.value = 2100; bp.Q.value = 0.8;
        ng.gain.setValueAtTime(0.14 * vScale, t);
        ng.gain.exponentialRampToValueAtTime(0.0005, t + 0.14);
        s.connect(bp); bp.connect(ng); connectOut(ng);
        s.start(t, Math.random()); s.stop(t + 0.15);
      }
    } else if(row === 2 && nb){
      const s = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), ng = ctx.createGain();
      s.buffer = nb; hp.type = "highpass"; hp.frequency.value = 7800;
      ng.gain.setValueAtTime(0.08 * vScale, t);
      ng.gain.exponentialRampToValueAtTime(0.0005, t + 0.042);
      s.connect(hp); hp.connect(ng); connectOut(ng);
      s.start(t, Math.random()); s.stop(t + 0.05);
    } else if(row === 3 && nb){
      for(const off of [0, 0.011, 0.022]){
        const s = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), ng = ctx.createGain();
        s.buffer = nb; bp.type = "bandpass"; bp.frequency.value = 1280; bp.Q.value = 1.4;
        ng.gain.setValueAtTime(0.095 * vScale, t + off);
        ng.gain.exponentialRampToValueAtTime(0.0005, t + off + 0.095);
        s.connect(bp); bp.connect(ng); connectOut(ng);
        s.start(t + off, Math.random()); s.stop(t + off + 0.105);
      }
    } else if(row === 4 && nb){
      const s = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), ng = ctx.createGain();
      s.buffer = nb; hp.type = "highpass"; hp.frequency.value = 6600;
      ng.gain.setValueAtTime(0.085 * vScale, t);
      ng.gain.exponentialRampToValueAtTime(0.0005, t + 0.24);
      s.connect(hp); hp.connect(ng); connectOut(ng);
      s.start(t, Math.random()); s.stop(t + 0.26);
    } else if(row === 5){
      const bp = ctx.createBiquadFilter(), gn = ctx.createGain();
      bp.type = "bandpass"; bp.frequency.value = 720; bp.Q.value = 2.6;
      gn.gain.setValueAtTime(0.11 * vScale, t);
      gn.gain.exponentialRampToValueAtTime(0.0005, t + 0.17);
      bp.connect(gn); connectOut(gn);
      for(const f of [540, 800]){
        const o = ctx.createOscillator();
        o.type = "square"; o.frequency.setValueAtTime(f, t);
        o.connect(bp); o.start(t); o.stop(t + 0.18);
      }
    }
  }catch{}
}

function dgTriggerAcidAt(st, connectOut, hz, dur, accent, slideFromHz, time){
  const ctx = dgAc();
  if(!ctx) return;
  const t = Math.max(ctx.currentTime, time);
  try{
    const osc = ctx.createOscillator(), flt = ctx.createBiquadFilter(), gn = ctx.createGain();
    osc.type = st.acid.wave;
    if(slideFromHz && slideFromHz > 20){
      osc.frequency.setValueAtTime(slideFromHz, t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(28, hz), t + 0.065);
    } else {
      osc.frequency.setValueAtTime(Math.max(28, hz), t);
    }
    flt.type = "lowpass";
    flt.Q.value = Math.max(1, Math.min(22, st.acid.res + (accent ? 2.5 : 0)));
    const baseCut = Math.max(120, Math.min(5400, st.acid.cutoff));
    const peakCut = Math.min(8200, baseCut + (1200 + st.acid.envMod * 4200) * (accent ? 1.35 : 0.85));
    const dec = Math.max(0.06, st.acid.decay);
    flt.frequency.setValueAtTime(peakCut, t);
    flt.frequency.exponentialRampToValueAtTime(baseCut, t + Math.min(dur + 0.06, dec));

    gn.gain.setValueAtTime(0.001, t);
    gn.gain.linearRampToValueAtTime(accent ? 0.21 : 0.145, t + 0.008);
    gn.gain.exponentialRampToValueAtTime(0.0006, t + dur);

    osc.connect(flt);
    if(st.acid.drive > 0.05 && typeof ctx.createWaveShaper === "function"){
      const shp = ctx.createWaveShaper();
      shp.curve = dgSoftClipCurve(st.acid.drive);
      flt.connect(shp); shp.connect(gn);
    } else {
      flt.connect(gn);
    }
    connectOut(gn);
    osc.start(t); osc.stop(t + dur + 0.03);
  }catch{}
}

function dgTriggerSynthNoteAt(st, connectOut, midiNote, dur, time, vel = 0.13){
  const hz = dgMidiToHz(midiNote);
  const ctx = dgAc();
  if(!ctx) return hz;
  const t = Math.max(ctx.currentTime, time);
  const patch = DG_SYNTH_PATCHES[st.synth.patchIdx] || DG_SYNTH_PATCHES[0];
  const rel = Math.max(0.06, st.synth.release);
  const totalDur = Math.max(0.08, dur + rel * 0.65);
  try{
    const flt = ctx.createBiquadFilter(), gn = ctx.createGain();
    flt.type = "lowpass";
    flt.frequency.setValueAtTime(Math.min(8000, Math.max(220, st.synth.cutoff)), t);
    flt.Q.value = patch.id === "supersaw" ? 2.2 : 1.4;
    gn.gain.setValueAtTime(0.001, t);
    gn.gain.linearRampToValueAtTime(vel, t + patch.atk);
    gn.gain.exponentialRampToValueAtTime(0.0005, t + totalDur);
    flt.connect(gn); connectOut(gn);

    if(patch.fmAmt > 0){
      const car = ctx.createOscillator(), mod = ctx.createOscillator(), mg = ctx.createGain();
      car.type = "sine"; mod.type = "sine";
      car.frequency.setValueAtTime(hz, t);
      mod.frequency.setValueAtTime(hz * patch.fmRatio, t);
      mg.gain.setValueAtTime(patch.fmAmt, t);
      mg.gain.exponentialRampToValueAtTime(1, t + Math.min(0.4, totalDur));
      mod.connect(mg); mg.connect(car.frequency); car.connect(flt);
      car.start(t); mod.start(t); car.stop(t + totalDur + 0.03); mod.stop(t + totalDur + 0.03);
    } else if(patch.detune > 0){
      for(const d of [-patch.detune, patch.detune]){
        const o = ctx.createOscillator();
        o.type = patch.wave; o.frequency.setValueAtTime(hz, t);
        if(o.detune) o.detune.setValueAtTime(d, t);
        o.connect(flt); o.start(t); o.stop(t + totalDur + 0.03);
      }
    } else {
      const o = ctx.createOscillator();
      o.type = patch.wave; o.frequency.setValueAtTime(hz, t);
      o.connect(flt); o.start(t); o.stop(t + totalDur + 0.03);
    }
  }catch{}
  return hz;
}

function dgTriggerClickAt(connectOut, accent, isSub, time){
  const ctx = dgAc();
  if(!ctx) return;
  const t = Math.max(ctx.currentTime, time);
  try{
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = "triangle";
    o.frequency.setValueAtTime(isSub ? 660 : (accent ? 1380 : 920), t);
    g.gain.setValueAtTime(isSub ? 0.028 : (accent ? 0.095 : 0.055), t);
    g.gain.exponentialRampToValueAtTime(0.0004, t + (isSub ? 0.035 : 0.055));
    o.connect(g); connectOut(g);
    o.start(t); o.stop(t + 0.065);
  }catch{}
}

function dgMountStageDock(wallEl, st, playing, h){
  const dcOn = typeof discordVoice === "object" && !!discordVoice?.on;
  const dock = document.createElement("div");
  dock.id = "dg_stage_dock";
  dock.innerHTML = `<div class="dg_st_row">
    <b class="dg_st_brand">DAYGROOVE! STAGE</b>
    <button id="dg_st_play" type="button" class="dg_play_btn">${playing ? "■ Stop" : "▶ Groove"}</button>
    <div class="dg_st_grp">
      <button id="dg_st_bdn" type="button" aria-label="Decrease BPM">-</button>
      <span id="dg_st_bpm" class="dg_read">${st.bpm} BPM</span>
      <button id="dg_st_bup" type="button" aria-label="Increase BPM">+</button>
    </div>
    <div class="dg_st_grp dg_st_sec">
      <button type="button" class="dg_st_bank" data-bank="0">A</button>
      <button type="button" class="dg_st_bank" data-bank="1">B</button>
      <button type="button" class="dg_st_bank" data-bank="2">C</button>
      <button type="button" class="dg_st_bank" data-bank="3">D</button>
    </div>
    <div class="dg_st_grp dg_st_sec">
      <button id="dg_st_md" type="button">808</button>
      <button id="dg_st_ma" type="button">303</button>
      <button id="dg_st_ms" type="button">ARP</button>
    </div>
    <canvas id="dg_st_xy" width="136" height="44" class="dg_st_xy dg_st_sec" title="Drag Acid Filter Cutoff × Resonance"></canvas>
    ${typeof renderVolPillHtml === "function" ? renderVolPillHtml("dg_st_vol", { local:true, cls:"da_vol_compact dg_st_sec", val:Math.round((st.vol ?? 0.78) * 100), title:"DayGroove master volume", ariaLabel:"DayGroove master volume" }) : ""}
    <div class="dg_st_grp dg_st_acts">
      <button id="dg_st_expand" type="button" class="dg_st_expand" aria-expanded="false" title="Expand DayGroove Stage controls">⋯</button>
      <button id="dg_st_discord" type="button" class="dv_tog_btn dg_st_discord${dcOn ? " on" : ""}" aria-pressed="${dcOn ? "true" : "false"}" title="Toggle live Discord Voice &amp; Spotlight Overlay">Discord</button>
      <button id="dg_st_studio" type="button" class="dg_st_sec">Studio</button>
      <button id="dg_st_exit" type="button" class="dg_st_exit">Exit</button>
    </div>
  </div>
  <div class="dg_st_leds">${Array.from({ length: 16 }, (_, i) => `<i class="dg_st_led${i % 4 === 0 ? " beat" : ""}"></i>`).join("")}</div>`;
  (wallEl || document.body).append(dock);

  if(typeof wireVolPill === "function" && typeof h.onVol === "function"){
    dock._paintVol = wireVolPill(dock, "dg_st_vol", {
      value: Math.round((st.vol ?? 0.78) * 100),
      onSet: (pct, commit) => h.onVol(pct, commit)
    });
  }
  dock.querySelector("#dg_st_vol")?.classList?.add?.("dg_st_sec");

  dock.querySelector("#dg_st_play").onclick = h.onPlayToggle;
  dock.querySelector("#dg_st_bdn").onclick = () => h.onBpmDelta(-2);
  dock.querySelector("#dg_st_bup").onclick = () => h.onBpmDelta(2);
  dock.querySelectorAll(".dg_st_bank").forEach(b => b.onclick = () => h.onBank(+b.dataset.bank));
  dock.querySelector("#dg_st_md").onclick = h.onMuteDrums;
  dock.querySelector("#dg_st_ma").onclick = h.onMuteAcid;
  dock.querySelector("#dg_st_ms").onclick = h.onMuteArp;
  const expBtn = dock.querySelector("#dg_st_expand");
  if(expBtn){
    expBtn.onclick = () => {
      const on = dock.classList.toggle("expanded");
      expBtn.classList.toggle("on", on);
      expBtn.setAttribute("aria-expanded", on ? "true" : "false");
    };
  }
  const dcBtn = dock.querySelector("#dg_st_discord");
  if(dcBtn && typeof h.onDiscordToggle === "function") dcBtn.onclick = h.onDiscordToggle;
  dock.querySelector("#dg_st_studio").onclick = h.onStudio;
  dock.querySelector("#dg_st_exit").onclick = h.onExit;

  const sxy = dock.querySelector("#dg_st_xy");
  let sDown = false;
  const moveMini = e => {
    const r = sxy.getBoundingClientRect();
    if(r.width <= 0 || r.height <= 0) return;
    h.onXy(
      Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)),
      Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))
    );
  };
  sxy.onpointerdown = e => { sDown = true; try{ sxy.setPointerCapture(e.pointerId); }catch{} moveMini(e); };
  sxy.onpointermove = e => { if(sDown) moveMini(e); };
  sxy.onpointerup = sxy.onpointercancel = () => { sDown = false; };
  return dock;
}

function dayGrooveOpen(initialTab = "jam", opts = {}){
  resetBonusCleanup(null);
  if(typeof eggFound === "function"){
    if(initialTab === "drums") eggFound("SRCH:808");
    else if(initialTab === "acid") eggFound("SRCH:acid");
    else if(initialTab === "synth") eggFound("SRCH:synth");
    else if(initialTab === "metro") eggFound("SRCH:metronome");
  }

  const validTabs = ["jam", "drums", "acid", "synth", "metro"];
  let activeTab = validTabs.includes(initialTab) ? initialTab : "jam";

  /* Initialize studio state (no eager localStorage writes!) */
  const presetStart = typeof opts.drumPreset === "number" ? opts.drumPreset : 0;
  let st = dgDefaultState(presetStart);
  if(typeof opts.acidScale === "number") st.acid.scaleIdx = Math.max(0, Math.min(ACID_SCALES.length - 1, opts.acidScale | 0));
  if(typeof opts.synthWave === "number") st.synth.patchIdx = Math.max(0, Math.min(DG_SYNTH_PATCHES.length - 1, opts.synthWave | 0));
  /* When launched directly from legacy entrypoints, match their intuitive starting state */
  if(initialTab === "acid"){
    st.drumsMuted = true;
    st.acid.on = false; // legacy acidOpen starts with Seq: OFF so #ac_seq click turns it "Seq: ON"
  } else if(initialTab === "synth"){
    st.drumsMuted = true;
    st.acid.on = false;
  } else if(initialTab === "metro"){
    st.drumsMuted = true;
    st.acid.on = false;
    st.metro.on = false;
    st.bpm = dgReadLockedBpm() || 120;
  }

  let playing = (initialTab === "drums");
  let stop = false;
  let stageOn = false, stageWasWall = false, stageDock = null;
  let accentBrush = false;
  let selectedAcidStep = 0;
  let mobileStepHalf = 0; // 0 = all (2x8), 1 = 1-8, 2 = 9-16
  let schedIv = 0, raf = 0, nextStepTime = 0, schedStep = 0;
  let metroBeatCount = 0;
  let visHead = -1, visMetroBeat = -1;
  const visQueue = [];
  let masterBus = null;

  /* Acid live XY state */
  let acX = 0.5, acY = 0.45, acDown = false, acLatched = false, acVoice = null, acLastHz = 110;
  const acTrail = [];

  /* DaySynth state */
  let syLastHz = 261.63, syPulse = 0, syPhase = 0;
  let syRiffIv = 0, syRiffIdx = -1, syRiffStep = 0, arpCounter = 0;
  const syKeyTimers = new Map();
  const syHeldNotes = new Set();

  /* Metronome tap state */
  let mtTaps = [];
  let paintStudioVol = null;
  let toolsOpen = false, slotsOpen = false, lastDcTopic = "";
  const dgTabLabels = { jam: "Jam Mix", drums: "808 Beat", acid: "303 Acid", synth: "DaySynth", metro: "Metronome" };
  const dgDiscordIsOn = () => typeof discordVoice === "object" && !!discordVoice?.on;
  const dgSyncDiscordVoice = (force = false) => {
    if(typeof discordVoiceUpdate !== "function") return;
    const topic = `${st.bpm} BPM · ${dgTabLabels[activeTab] || "Jam Mix"}`;
    if(!force && topic === lastDcTopic) return;
    lastDcTopic = topic;
    discordVoiceUpdate({
      game: "daygroove",
      gameTitle: "DayGroove! Studio",
      topic,
      cast: [],
      spotlight: { up: "Host", role: "ON SYNTH" }
    });
  };
  const dgToggleDiscordVoice = () => {
    if(typeof discordVoiceSetOpen !== "function") return;
    const next = !dgDiscordIsOn();
    dgSyncDiscordVoice(true);
    discordVoiceSetOpen(next);
  };

  /* Load saved slots read-only (NEVER write on boot/open) */
  const readSlots = () => {
    try{
      const raw = typeof LS === "object" && LS?.get ? LS.get(DG_STORAGE_KEY) : null;
      return raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
    }catch{ return {}; }
  };
  const writeSlots = map => {
    try{
      if(typeof localStorage !== "undefined" && localStorage && typeof localStorage.setItem === "function"){
        localStorage.setItem(DG_STORAGE_KEY, JSON.stringify(map));
        return true;
      }
      if(typeof LS === "object" && LS?.set){ LS.set(DG_STORAGE_KEY, map); return true; }
    }catch{}
    return false;
  };

  const tabTitles = {
    jam: "DAYGROOVE! STUDIO — 808 · 303 · DAYSYNTH",
    drums: "DAYGROOVE! — 808 BEAT SEQUENCER",
    acid: "DAYGROOVE! — 303 ACID BASSLINE & XY PAD",
    synth: "DAYGROOVE! — DAYSYNTH POLY & ARP",
    metro: "DAYGROOVE! — PRECISION TAP METRONOME"
  };

  $("#setup .h").textContent = tabTitles[activeTab] || tabTitles.jam;
  $("#setupBody").innerHTML = `<div id="dg_wrap" class="dg_wrap">
    <div class="dg_top">
      <div class="dg_trans">
        <button id="dg_play" type="button" class="dg_play_btn">${playing ? "■ Stop" : "▶ Groove"}</button>
        <div class="dg_ctrl_pill">
          <button id="dg_bpm_dn" type="button" aria-label="Decrease BPM">-</button>
          <span id="dg_bpm_val" class="dg_read">${st.bpm} BPM</span>
          <button id="dg_bpm_up" type="button" aria-label="Increase BPM">+</button>
        </div>
      </div>
      <div class="dg_bridges">
        <button id="dg_tools_tog" type="button" aria-expanded="false">Tools ▾</button>
        <button id="dg_discord_btn" type="button" class="dv_tog_btn${dgDiscordIsOn() ? " on" : ""}" aria-pressed="${dgDiscordIsOn() ? "true" : "false"}" title="Toggle live Discord Voice &amp; Spotlight Overlay">Discord</button>
        <button id="dg_stage_btn" type="button" class="dg_accent_btn" title="Float compact jam controls over MilkDrop / Backdrops">Stage Jam</button>
      </div>
    </div>
    <div id="dg_tools_drawer" class="dg_tools_drawer" hidden>
      <label class="dg_slider_pill" title="16th-note swing">
        <span>Swing</span>
        <input id="dg_swing" type="range" min="0" max="65" value="${st.swing}">
        <b id="dg_swing_val">${st.swing}%</b>
      </label>
      ${typeof renderVolPillHtml === "function" ? renderVolPillHtml("dg_vol", { local:true, val:Math.round(st.vol * 100), title:"Studio master volume", ariaLabel:"Studio master volume" }) : `<label class="dg_slider_pill" title="Studio master volume"><span>Vol</span><input id="dg_vol" type="range" min="0" max="100" value="${Math.round(st.vol * 100)}"></label>`}
      <button id="dg_to_vp" type="button" title="Load current groove into Piano Studio 88-Key Disklavier">→ Piano Studio</button>
      <button id="dg_export_mid" type="button" title="Download Standard MIDI File (.mid)">Export .mid</button>
      <button id="dg_tools_snaps" type="button">Snapshots ▾</button>
      <button id="cl" type="button" class="pg_modal_foot">Close</button>
    </div>

    <div class="dg_tabs" role="tablist" aria-label="DayGroove Decks">
      <button type="button" class="dg_tab" data-tab="jam" role="tab">Jam Mix</button>
      <button type="button" class="dg_tab" data-tab="drums" role="tab">808 Beat</button>
      <button type="button" class="dg_tab" data-tab="acid" role="tab">303 Acid</button>
      <button type="button" class="dg_tab" data-tab="synth" role="tab">DaySynth</button>
      <button type="button" class="dg_tab" data-tab="metro" role="tab">Metronome</button>
    </div>

    <!-- PANEL 0: JAM OVERVIEW -->
    <section id="dg_p_jam" class="dg_panel" data-panel="jam">
      <div class="dg_jam_hero">
        <div class="dg_jam_kits">
          <span class="dg_lbl">1-CLICK GROOVES</span>
          <div class="dg_row">
            <button type="button" class="dg_kit" data-kit="0">Electro '84</button>
            <button type="button" class="dg_kit" data-kit="1">Acid Rave</button>
            <button type="button" class="dg_kit" data-kit="2">Detroit Night</button>
            <button type="button" class="dg_kit" data-kit="3">Synthwave</button>
          </div>
        </div>
        <div class="dg_jam_banks">
          <span class="dg_lbl">PATTERN BANK</span>
          <div class="dg_row">
            <button type="button" class="dg_bank_btn" data-bank="0">A</button>
            <button type="button" class="dg_bank_btn" data-bank="1">B</button>
            <button type="button" class="dg_bank_btn" data-bank="2">C</button>
            <button type="button" class="dg_bank_btn" data-bank="3">D</button>
          </div>
        </div>
      </div>

      <div class="dg_step_strip" id="dg_jam_leds" aria-hidden="true"></div>

      <div class="dg_jam_grid">
        <div class="dg_card">
          <div class="dg_card_h"><b>DECK MIXER</b><span class="dg_muted">All decks lock to one WebAudio clock</span></div>
          <div class="dg_mix_rows">
            <div class="dg_mix_row">
              <span>808 Beat</span>
              <button id="dg_mix_d" type="button" class="on">LIVE</button>
              <button type="button" class="dg_jump" data-jump="drums">Edit</button>
            </div>
            <div class="dg_mix_row">
              <span>303 Acid</span>
              <button id="dg_mix_a" type="button" class="on">LIVE</button>
              <button type="button" class="dg_jump" data-jump="acid">Edit</button>
            </div>
            <div class="dg_mix_row">
              <span>DaySynth Arp</span>
              <button id="dg_mix_s" type="button" class="on">LIVE</button>
              <button type="button" class="dg_jump" data-jump="synth">Play</button>
            </div>
            <div class="dg_mix_row">
              <span>Metronome</span>
              <button id="dg_mix_m" type="button">OFF</button>
              <button type="button" class="dg_jump" data-jump="metro">Sync</button>
            </div>
          </div>
        </div>

        <div class="dg_card">
          <div class="dg_card_h"><b>ACID FILTER XY</b><span id="dg_jam_xy_read" class="dg_muted">CUT ${st.acid.cutoff}Hz · Q ${st.acid.res}</span></div>
          <canvas id="dg_jam_xy" width="280" height="118" class="dg_xy_mini"></canvas>
        </div>
      </div>

      <div class="dg_card dg_slots_card">
        <div class="dg_card_h">
          <button id="dg_slots_tog" type="button" class="dg_slots_tog" aria-expanded="false">Snapshots ▾</button>
          <span id="dg_slot_msg" class="dg_muted">Saved only when you click Save</span>
        </div>
        <div id="dg_slots_drawer" class="dg_slots_drawer" hidden>
          <div class="dg_slots_row" id="dg_slots_row"></div>
        </div>
      </div>
    </section>

    <!-- PANEL 1: 808 BEAT SEQUENCER -->
    <section id="dg_p_drums" class="dg_panel" data-panel="drums">
      <div class="dg_subbar">
        <div class="dg_row">
          <button id="dm_play" type="button" class="dg_bold">${playing ? "Stop" : "Play"}</button>
          <button id="dm_bpm_dn" type="button">-4</button>
          <span id="dm_bpm" class="dg_read">${st.bpm} BPM</span>
          <button id="dm_bpm_up" type="button">+4</button>
          <button id="dm_acc_mode" type="button" title="Toggle Accent brush (or Shift+Click any step)">Accent: OFF</button>
        </div>
        <div class="dg_row">
          <span class="dg_lbl_inline">Bank</span>
          <button type="button" class="dg_dm_bank" data-bank="0">A</button>
          <button type="button" class="dg_dm_bank" data-bank="1">B</button>
          <button type="button" class="dg_dm_bank" data-bank="2">C</button>
          <button type="button" class="dg_dm_bank" data-bank="3">D</button>
          <button id="dm_copy" type="button" title="Copy current bank to next bank">Copy→</button>
          <button id="dm_rnd" type="button">Rand</button>
          <button id="dm_clr" type="button">Clear</button>
        </div>
      </div>

      <div class="dg_mob_half" id="dg_mob_half">
        <button type="button" data-half="0" class="on">All 2×8</button>
        <button type="button" data-half="1">Steps 1–8</button>
        <button type="button" data-half="2">Steps 9–16</button>
      </div>

      <div class="dg_drum_rack" id="dg_drum_rack">
        <div id="dm_grid" class="dg_dm_grid"></div>
        <div id="dm_grid_ext" class="dg_dm_grid dg_dm_grid_ext"></div>
      </div>

      <div class="dg_row dg_presets_row">
        <button id="dm_p0" type="button">Electro '84</button>
        <button id="dm_p1" type="button">Acid House</button>
        <button id="dm_p2" type="button">Miami Bass</button>
        <button id="dm_p3" type="button">Boom Bap</button>
        <button id="dm_p4" type="button">Detroit Techno</button>
        <button id="dm_p5" type="button">Synthwave</button>
      </div>

      <div class="dg_euc_bar">
        <span class="dg_lbl_inline">Euclidean</span>
        <select id="dm_euc_v" aria-label="Euclidean voice">
          <option value="0">BD Kick</option><option value="1">SD Snare</option>
          <option value="2" selected>CH Cl.Hat</option><option value="3">CP Clap</option>
          <option value="4">OH Op.Hat</option><option value="5">CB Cowbell</option>
        </select>
        <label>Hits <input id="dm_euc_k" type="number" min="0" max="16" value="5" class="dg_num"></label>
        <label>Rot <input id="dm_euc_r" type="number" min="0" max="15" value="0" class="dg_num"></label>
        <button id="dm_euc_go" type="button">Generate</button>
      </div>

      <div id="dm_vstrip" class="dg_vstrip"></div>
    </section>

    <!-- PANEL 2: 303 ACID BASSLINE + XY PAD -->
    <section id="dg_p_acid" class="dg_panel" data-panel="acid">
      <div id="ac_hud" class="dg_hud">ACID MINOR · 110.0 Hz · CUTOFF 1180 Hz · Q 12.5</div>
      <div class="dg_acid_top">
        <canvas id="ac_cv" width="440" height="156" class="dg_ac_cv"></canvas>
        <div class="dg_acid_knobs">
          <div class="dg_row">
            <button id="ac_wave" type="button">Wave: SAW</button>
            <button id="ac_scale" type="button">Scale: Acid Minor</button>
          </div>
          <div class="dg_row">
            <button id="ac_seq" type="button">Seq: OFF</button>
            <button id="ac_latch" type="button">Latch: OFF</button>
            <button id="ac_pulse" type="button">Pulse</button>
            <button id="ac_rnd" type="button">Acid Rand</button>
          </div>
          <label class="dg_knob"><span>Env Mod</span><input id="ac_env" type="range" min="0" max="100" value="${Math.round(st.acid.envMod * 100)}"><b id="ac_env_v">${Math.round(st.acid.envMod * 100)}%</b></label>
          <label class="dg_knob"><span>Decay</span><input id="ac_dec" type="range" min="6" max="75" value="${Math.round(st.acid.decay * 100)}"><b id="ac_dec_v">${Math.round(st.acid.decay * 1000)}ms</b></label>
          <label class="dg_knob"><span>Drive</span><input id="ac_drv" type="range" min="0" max="100" value="${Math.round(st.acid.drive * 100)}"><b id="ac_drv_v">${Math.round(st.acid.drive * 100)}%</b></label>
          <div class="dg_row dg_acid_presets">
            <button type="button" class="ac_pre" data-ap="0">Phuture</button>
            <button type="button" class="ac_pre" data-ap="1">Squelch</button>
            <button type="button" class="ac_pre" data-ap="2">Electro</button>
            <button type="button" class="ac_pre" data-ap="3">Sub</button>
            <button type="button" class="ac_pre" data-ap="4">Siren</button>
          </div>
        </div>
      </div>

      <div id="ac_steps" class="dg_ac_steps"></div>
      <div id="ac_step_ed" class="dg_ac_ed"></div>
    </section>

    <!-- PANEL 3: DAYSYNTH POLY-SYNTH & ARP -->
    <section id="dg_p_synth" class="dg_panel" data-panel="synth">
      <canvas id="sy_cv" width="540" height="68" class="dg_sy_cv"></canvas>
      <div class="dg_subbar">
        <div class="dg_row">
          <button id="sy_wave" type="button">Patch: SQUARE · Retro Lead</button>
          <button id="sy_oct" type="button">Octave: 4</button>
          <button id="sy_mode" type="button">Mode: Single</button>
          <button id="sy_chord" type="button">Chord: Minor</button>
        </div>
        <div class="dg_row">
          <button id="sy_arp" type="button">Arp: OFF</button>
          <button id="sy_arp_div" type="button">Rate: 1/16</button>
          <button id="sy_arp_latch" type="button">Latch: OFF</button>
        </div>
      </div>

      <div class="dg_sy_sliders">
        <label class="dg_knob"><span>Filter</span><input id="sy_cut" type="range" min="250" max="7600" value="${st.synth.cutoff}"><b id="sy_cut_v">${st.synth.cutoff}Hz</b></label>
        <label class="dg_knob"><span>Release</span><input id="sy_rel" type="range" min="6" max="140" value="${Math.round(st.synth.release * 100)}"><b id="sy_rel_v">${Math.round(st.synth.release * 1000)}ms</b></label>
      </div>

      <div class="dg_kbd_wrap" aria-label="2-Octave DaySynth Piano">
        <div id="dg_sy_keys_lo" class="dg_kbd_oct dg_kbd_oct12"></div>
        <div id="sy_keys" class="dg_kbd_oct dg_kbd_oct13"></div>
      </div>

      <div class="dg_row dg_riffs_row">
        <button id="sy_r0" type="button">Da Funk</button>
        <button id="sy_r1" type="button">Axel Arp</button>
        <button id="sy_r2" type="button">VL-1 Demo</button>
        <button id="sy_stop" type="button">Stop Riff</button>
      </div>
      <div id="sy_info" class="dg_muted">Play 2-octave keys (A-K / W,E,T,Y,U or drag glissando), 1-Finger Chords, or Tempo-Synced Arp. Routes live into synthBus.</div>
    </section>

    <!-- PANEL 4: PRECISION LOOKAHEAD METRONOME -->
    <section id="dg_p_metro" class="dg_panel" data-panel="metro">
      <div id="mt_read" class="dg_mt_read">${st.bpm} BPM · 4/4</div>
      <div id="mt_leds" class="dg_mt_leds"></div>
      <div class="dg_mt_cap"><span>50 BPM</span><span class="dg_mt_lbl">TEMPO</span><span>200 BPM</span></div>
      <div class="dg_mt_slider">
        <button id="mt_dn" type="button">-</button>
        <input id="mt_bpm" type="range" min="50" max="200" value="${st.bpm}" aria-label="Metronome BPM">
        <button id="mt_up" type="button">+</button>
      </div>
      <div class="dg_row dg_mt_btns">
        <button id="mt_tap" type="button" class="on">TAP TEMPO (Space)</button>
        <button id="mt_go" type="button">Start Click</button>
        <button id="mt_sig" type="button">Sig: 4/4</button>
        <button id="mt_sub" type="button">Sub: 1/4</button>
      </div>
      <div class="dg_row dg_mt_sync">
        <button id="mt_sync_push" type="button">Sync → DayAmp BPM</button>
        <button id="mt_sync_pull" type="button">Pull DayAmp BPM</button>
        <span id="mt_sync_stat" class="dg_muted">DayAmp lockedBpm: ${dgReadLockedBpm() ? dgReadLockedBpm() + " BPM" : "auto"}</span>
      </div>
    </section>
  </div>`;

  /* ================= Audio Output Routing ================= */
  const ensureMaster = () => {
    if(typeof initAudio === "function") initAudio();
    const ctx = dgAc(), sb = dgSynthBus();
    if(!ctx) return null;
    if(!masterBus){
      try{
        masterBus = ctx.createGain();
        masterBus.gain.value = st.vol;
        masterBus.connect(ctx.destination);
        if(sb) masterBus.connect(sb);
      }catch{ masterBus = null; }
    }
    return masterBus;
  };

  const connectOut = node => {
    const bus = ensureMaster();
    if(bus){
      try{ node.connect(bus); return; }catch{}
    }
    const ctx = dgAc(), sb = dgSynthBus();
    if(!ctx) return;
    try{ node.connect(ctx.destination); if(sb) node.connect(sb); }catch{}
  };

  /* ================= Delegated Synth Voices & Lookahead Clock ================= */
  const midiToHz = dgMidiToHz;
  const triggerDrumAt = (row, velLevel, time) => dgTriggerDrumAt(st, connectOut, row, velLevel, time);
  const triggerAcidAt = (hz, dur, accent, slideFromHz, time) => dgTriggerAcidAt(st, connectOut, hz, dur, accent, slideFromHz, time);
  const triggerSynthNoteAt = (midiNote, dur, time, vel = 0.13) => {
    syLastHz = dgTriggerSynthNoteAt(st, connectOut, midiNote, dur, time, vel);
    syPulse = 1;
  };
  const triggerClickAt = (accent, isSub, time) => dgTriggerClickAt(connectOut, accent, isSub, time);

  const stopAcidVoice = () => {
    if(!acVoice) return;
    try{ acVoice.osc.stop(); }catch{}
    try{ acVoice.osc.disconnect(); acVoice.flt.disconnect(); acVoice.shp?.disconnect(); acVoice.gn.disconnect(); }catch{}
    acVoice = null;
  };

  const acidPadParams = (nx, ny) => {
    const sc = ACID_SCALES[st.acid.scaleIdx] || ACID_SCALES[0];
    const ni = Math.max(0, Math.min(sc.hz.length - 1, Math.floor(nx * sc.hz.length)));
    const cut = Math.round(180 + (1 - ny) * 4400);
    const res = Math.round((2 + nx * 17) * 10) / 10;
    return { sc, hz: sc.hz[ni], cut, res };
  };

  const tuneAcidLive = (nx, ny) => {
    acX = Math.max(0, Math.min(0.999, nx));
    acY = Math.max(0, Math.min(1, ny));
    const cv = $("#ac_cv");
    if(cv){
      acTrail.push({ x: acX * cv.width, y: acY * cv.height, a: 1 });
      if(acTrail.length > 20) acTrail.shift();
    }
    const { hz, cut, res } = acidPadParams(acX, acY);
    st.acid.cutoff = cut;
    if(playing && st.acid.on && !st.acid.muted){
      st.acid.res = res;
      syncAcidHud();
      return;
    }
    syncAcidHud();
    ensureMaster();
    const ctx = dgAc();
    if(!ctx) return;
    const t = ctx.currentTime;
    if(!acVoice){
      try{
        const osc = ctx.createOscillator(), flt = ctx.createBiquadFilter(), gn = ctx.createGain();
        osc.type = st.acid.wave; osc.frequency.setValueAtTime(hz, t);
        flt.type = "lowpass"; flt.Q.value = st.acid.res; flt.frequency.setValueAtTime(cut, t);
        gn.gain.setValueAtTime(0.001, t); gn.gain.linearRampToValueAtTime(0.14, t + 0.02);
        let shp = null;
        osc.connect(flt);
        if(st.acid.drive > 0.05 && typeof ctx.createWaveShaper === "function"){
          shp = ctx.createWaveShaper(); shp.curve = dgSoftClipCurve(st.acid.drive);
          flt.connect(shp); shp.connect(gn);
        } else flt.connect(gn);
        connectOut(gn);
        osc.start(t);
        acVoice = { osc, flt, shp, gn };
      }catch{}
    } else {
      try{
        if(typeof acVoice.osc.frequency.setTargetAtTime === "function") acVoice.osc.frequency.setTargetAtTime(hz, t, 0.015);
        else acVoice.osc.frequency.setValueAtTime(hz, t);
        if(typeof acVoice.flt.frequency.setTargetAtTime === "function") acVoice.flt.frequency.setTargetAtTime(cut, t, 0.015);
        else acVoice.flt.frequency.setValueAtTime(cut, t);
      }catch{}
    }
  };

  /* ================= Sample-Accurate WebAudio Lookahead Clock ================= */
  const clockNow = () => { const ctx = dgAc(); return ctx ? ctx.currentTime : performance.now() / 1000; };

  const scheduleStep = (stepNum, baseTime) => {
    const s = stepNum % 16;
    const s16 = 60 / st.bpm / 4;
    const swungT = baseTime + (dgStepTime(s, st.bpm, st.swing) - dgStepTime(s, st.bpm, 0));

    /* 1. 808 Beat */
    if(!st.drumsMuted){
      const bank = st.drumBanks[st.activeBank] || st.drumBanks[0];
      for(let r = 0; r < 6; r++){
        if(!st.drumMute[r] && bank[r]?.[s]) triggerDrumAt(r, bank[r][s], swungT);
      }
    }

    /* 2. 303 Acid Bassline */
    if(st.acid.on && !st.acid.muted){
      const stepObj = st.acid.steps[s];
      if(stepObj && stepObj.gate){
        const prevObj = st.acid.steps[(s + 15) % 16];
        const midiM = Math.max(24, Math.min(84, 36 + (stepObj.oct * 12) + stepObj.note));
        const hz = midiToHz(midiM);
        const slideFrom = (prevObj && prevObj.gate && prevObj.slide) ? acLastHz : 0;
        const dur = stepObj.slide ? s16 * 1.18 : s16 * 0.78;
        triggerAcidAt(hz, dur, !!stepObj.accent, slideFrom, swungT);
        acLastHz = hz;
      }
    }

    /* 3. DaySynth Tempo-Synced Arpeggiator */
    if(!st.synth.muted && st.synth.arpMode !== "off"){
      const trig = st.synth.arpDiv === 16 || (s % 2 === 0);
      const pool = syHeldNotes.size ? Array.from(syHeldNotes).sort((a, b) => a - b)
        : (st.synth.arpLatch ? st.synth.arpNotes : []);
      if(trig && pool.length){
        let m = pool[arpCounter % pool.length];
        if(st.synth.arpMode === "down") m = pool[(pool.length - 1) - (arpCounter % pool.length)];
        else if(st.synth.arpMode === "updown" && pool.length > 1){
          const span = (pool.length - 1) * 2;
          const p = arpCounter % span;
          m = pool[p < pool.length ? p : span - p];
        } else if(st.synth.arpMode === "rand"){
          m = pool[Math.floor(Math.random() * pool.length)];
        }
        arpCounter++;
        triggerSynthNoteAt(m, st.synth.arpDiv === 8 ? s16 * 1.6 : s16 * 0.85, swungT, 0.11);
      }
    }

    /* 4. Precision Lookahead Metronome (runs on quarter beats + exact subdivisions) */
    let mBeat = -1;
    if(st.metro.on && (stepNum % 4 === 0)){
      const beatsPerBar = DG_METRO_SIGS[st.metro.sigIdx][0];
      mBeat = metroBeatCount % beatsPerBar;
      const beatDur = 60 / st.bpm;
      const subN = st.metro.subDiv;
      triggerClickAt(mBeat === 0, false, baseTime);
      for(let sub = 1; sub < subN; sub++){
        triggerClickAt(false, true, baseTime + (beatDur * sub) / subN);
      }
      metroBeatCount++;
    }

    visQueue.push({ step: s, mBeat, time: swungT });
    if(visQueue.length > 32) visQueue.shift();
  };

  const schedulerTick = () => {
    if(stop || !playing){ clearInterval(schedIv); schedIv = 0; return; }
    if(!stageOn && !$("#dg_wrap")){ cleanup(); return; }
    const now = clockNow();
    const s16 = 60 / st.bpm / 4;
    if(nextStepTime < now - 0.25) nextStepTime = now + 0.01;
    let guard = 0;
    while(nextStepTime < now + 0.10 && guard++ < 8){
      scheduleStep(schedStep++, nextStepTime);
      nextStepTime += s16;
    }
  };

  const setPlaying = want => {
    playing = !!want;
    clearInterval(schedIv); schedIv = 0;
    if(playing){
      ensureMaster();
      schedStep = 0; metroBeatCount = 0; arpCounter = 0;
      visQueue.length = 0;
      nextStepTime = clockNow() + 0.015;
      schedulerTick();
      schedIv = setInterval(schedulerTick, 25);
    } else {
      visHead = -1; visMetroBeat = -1;
      paintPlayhead(-1, -1);
    }
    syncTransportUi();
  };

  /* ================= UI Builders & Synchronizers ================= */
  /* Build Jam 16-LED strip */
  const jamLedsEl = $("#dg_jam_leds"), jamLeds = [];
  if(jamLedsEl){
    for(let i = 0; i < 16; i++){
      const d = document.createElement("span");
      d.className = "dg_led" + (i % 4 === 0 ? " beat" : "");
      jamLeds.push(d); jamLedsEl.append(d);
    }
  }

  /* Build 808 Grids: #dm_grid has EXACTLY 64 <button> elements (4x16) for E2E compatibility! */
  const dmGrid = $("#dm_grid"), dmGridExt = $("#dm_grid_ext");
  const dmCells = Array.from({ length: 6 }, () => []);
  const buildDrumRow = (container, r) => {
    const lbl = document.createElement("span");
    lbl.className = "dg_dm_lbl";
    lbl.textContent = DG_VOICE_NAMES[r];
    lbl.title = DG_VOICE_LABELS[r] + " (Click to audition)";
    lbl.onclick = () => { ensureMaster(); triggerDrumAt(r, 2, clockNow() + 0.004); };
    container.append(lbl);
    for(let c = 0; c < 16; c++){
      const b = document.createElement("button");
      b.type = "button";
      b.className = "dg_step" + (Math.floor(c / 4) % 2 ? " alt" : "") + (c >= 8 ? " hi" : " lo");
      b.dataset.r = String(r); b.dataset.c = String(c);
      b.setAttribute("aria-label", DG_VOICE_NAMES[r] + " step " + (c + 1));
      b.onclick = e => {
        const bank = st.drumBanks[st.activeBank];
        const cur = bank[r][c] | 0;
        let next = 0;
        if(e?.shiftKey){
          next = cur === 2 ? 0 : 2;
        } else if(accentBrush){
          next = cur === 2 ? 0 : 2;
        } else {
          next = cur ? 0 : 1;
        }
        bank[r][c] = next;
        paintDrumCell(r, c, visHead);
        ensureMaster();
        if(next) triggerDrumAt(r, next, clockNow() + 0.004);
      };
      b.oncontextmenu = e => {
        e.preventDefault();
        const bank = st.drumBanks[st.activeBank];
        bank[r][c] = bank[r][c] === 2 ? 1 : 2;
        paintDrumCell(r, c, visHead);
        ensureMaster();
        triggerDrumAt(r, bank[r][c], clockNow() + 0.004);
      };
      dmCells[r].push(b);
      container.append(b);
    }
  };
  for(let r = 0; r < 4; r++) buildDrumRow(dmGrid, r);
  for(let r = 4; r < 6; r++) buildDrumRow(dmGridExt, r);

  /* Per-voice Mute & Level strip */
  const vstrip = $("#dm_vstrip");
  const paintVoiceStrip = () => {
    if(!vstrip) return;
    vstrip.innerHTML = "";
    for(let r = 0; r < 6; r++){
      const cell = document.createElement("div");
      cell.className = "dg_vcell";
      const mb = document.createElement("button");
      mb.type = "button";
      mb.className = "dg_vmute" + (st.drumMute[r] ? " muted" : " on");
      mb.textContent = DG_VOICE_NAMES[r] + (st.drumMute[r] ? " ✕" : "");
      mb.onclick = () => { st.drumMute[r] = !st.drumMute[r]; paintVoiceStrip(); };
      const rng = document.createElement("input");
      rng.type = "range"; rng.min = "0"; rng.max = "100";
      rng.value = String(Math.round((st.drumVol[r] ?? 0.85) * 100));
      rng.setAttribute("aria-label", DG_VOICE_LABELS[r] + " level");
      rng.oninput = () => { st.drumVol[r] = (+rng.value) / 100; };
      cell.append(mb, rng);
      vstrip.append(cell);
    }
  };

  const paintDrumCell = (r, c, head = -1) => {
    const b = dmCells[r]?.[c];
    if(!b) return;
    const val = st.drumBanks[st.activeBank]?.[r]?.[c] | 0;
    b.classList.toggle("on", val > 0);
    b.classList.toggle("acc", val === 2);
    b.classList.toggle("cur", c === head);
    b.dataset.v = String(r);
  };

  const paintAllDrums = (head = visHead) => {
    for(let r = 0; r < 6; r++) for(let c = 0; c < 16; c++) paintDrumCell(r, c, head);
    for(let i = 0; i < DG_DRUM_PRESETS.length; i++) $("#dm_p" + i)?.classList.toggle("on", i === st.drumPreset);
    $$(".dg_dm_bank").forEach(b => b.classList.toggle("on", +b.dataset.bank === st.activeBank));
    $$(".dg_bank_btn").forEach(b => b.classList.toggle("on", +b.dataset.bank === st.activeBank));
    if($("#dm_acc_mode")){
      $("#dm_acc_mode").textContent = accentBrush ? "Accent: ON" : "Accent: OFF";
      $("#dm_acc_mode").classList.toggle("on", accentBrush);
    }
  };

  /* Build Acid 16-Step Strip & Editor */
  const acStepsEl = $("#ac_steps"), acStepBtns = [];
  const paintAcidStep = (i, head = visHead) => {
    const b = acStepBtns[i], s = st.acid.steps[i];
    if(!b || !s) return;
    const octTxt = s.oct > 0 ? "+" : s.oct < 0 ? "-" : "";
    b.classList.toggle("on", !!s.gate);
    b.classList.toggle("sel", i === selectedAcidStep);
    b.classList.toggle("cur", i === head && playing && st.acid.on);
    b.classList.toggle("acc", !!s.accent);
    b.classList.toggle("sld", !!s.slide);
    b.innerHTML = `<span class="dg_as_n">${s.gate ? DG_NOTE_NAMES[s.note] + octTxt : "·"}</span><span class="dg_as_f">${s.accent ? "A" : ""}${s.slide ? "S" : ""}</span>`;
  };

  const paintAcidEditor = () => {
    const ed = $("#ac_step_ed"), s = st.acid.steps[selectedAcidStep];
    if(!ed || !s) return;
    ed.innerHTML = `<div class="dg_ac_ed_row">
      <b class="dg_ac_ed_lbl">STEP ${selectedAcidStep + 1}</b>
      <button id="ac_ed_gate" type="button" class="${s.gate ? "on" : ""}">Gate: ${s.gate ? "ON" : "OFF"}</button>
      <button id="ac_ed_ndn" type="button">Note -</button>
      <span class="dg_read">${DG_NOTE_NAMES[s.note]}${3 + s.oct}</span>
      <button id="ac_ed_nup" type="button">Note +</button>
      <button id="ac_ed_oct" type="button">Oct: ${s.oct > 0 ? "+1" : s.oct < 0 ? "-1" : "0"}</button>
      <button id="ac_ed_acc" type="button" class="${s.accent ? "on" : ""}">Accent</button>
      <button id="ac_ed_sld" type="button" class="${s.slide ? "on" : ""}">Slide</button>
    </div>`;
    const preview = () => {
      paintAcidStep(selectedAcidStep);
      paintAcidEditor();
      if(s.gate){
        ensureMaster();
        triggerAcidAt(midiToHz(36 + s.oct * 12 + s.note), 0.16, !!s.accent, 0, clockNow() + 0.004);
      }
    };
    $("#ac_ed_gate").onclick = () => { s.gate = s.gate ? 0 : 1; preview(); };
    $("#ac_ed_ndn").onclick = () => { s.note = (s.note + 11) % 12; s.gate = 1; preview(); };
    $("#ac_ed_nup").onclick = () => { s.note = (s.note + 1) % 12; s.gate = 1; preview(); };
    $("#ac_ed_oct").onclick = () => { s.oct = s.oct >= 1 ? -1 : s.oct + 1; preview(); };
    $("#ac_ed_acc").onclick = () => { s.accent = s.accent ? 0 : 1; preview(); };
    $("#ac_ed_sld").onclick = () => { s.slide = s.slide ? 0 : 1; preview(); };
  };

  if(acStepsEl){
    for(let i = 0; i < 16; i++){
      const b = document.createElement("button");
      b.type = "button";
      b.className = "dg_ac_step";
      b.setAttribute("aria-label", "Acid step " + (i + 1));
      b.onclick = () => {
        if(selectedAcidStep === i) st.acid.steps[i].gate = st.acid.steps[i].gate ? 0 : 1;
        else selectedAcidStep = i;
        for(let j = 0; j < 16; j++) paintAcidStep(j);
        paintAcidEditor();
      };
      acStepBtns.push(b); acStepsEl.append(b);
    }
  }

  const syncAcidHud = () => {
    const sc = ACID_SCALES[st.acid.scaleIdx] || ACID_SCALES[0];
    const { hz } = acidPadParams(acX, acY);
    if($("#ac_hud")) $("#ac_hud").textContent = `${sc.name.toUpperCase()} · ${hz.toFixed(1)} Hz · CUTOFF ${Math.round(st.acid.cutoff)} Hz · Q ${st.acid.res.toFixed(1)}`;
    if($("#dg_jam_xy_read")) $("#dg_jam_xy_read").textContent = `CUT ${Math.round(st.acid.cutoff)}Hz · Q ${st.acid.res.toFixed(1)}`;
    if($("#ac_scale")) $("#ac_scale").textContent = "Scale: " + sc.name;
    if($("#ac_wave")) $("#ac_wave").textContent = "Wave: " + (st.acid.wave === "square" ? "SQR" : "SAW");
    if($("#ac_seq")){ $("#ac_seq").textContent = st.acid.on ? "Seq: ON" : "Seq: OFF"; $("#ac_seq").classList.toggle("on", st.acid.on); }
    if($("#ac_latch")){ $("#ac_latch").textContent = acLatched ? "Latch: ON" : "Latch: OFF"; $("#ac_latch").classList.toggle("on", acLatched); }
    if($("#ac_env")) $("#ac_env").value = String(Math.round(st.acid.envMod * 100));
    if($("#ac_env_v")) $("#ac_env_v").textContent = Math.round(st.acid.envMod * 100) + "%";
    if($("#ac_dec")) $("#ac_dec").value = String(Math.round(st.acid.decay * 100));
    if($("#ac_dec_v")) $("#ac_dec_v").textContent = Math.round(st.acid.decay * 1000) + "ms";
    if($("#ac_drv")) $("#ac_drv").value = String(Math.round(st.acid.drive * 100));
    if($("#ac_drv_v")) $("#ac_drv_v").textContent = Math.round(st.acid.drive * 100) + "%";
    $$(".ac_pre").forEach(b => b.classList.toggle("on", +b.dataset.ap === st.acid.presetIdx));
  };

  /* Build DaySynth 2-Octave Keyboard */
  const flashSynthKey = idx => {
    const b = syKeyBtns[idx];
    if(!b) return;
    clearTimeout(syKeyTimers.get(idx));
    b.classList.add("on");
    syKeyTimers.set(idx, setTimeout(() => b.classList.remove("on"), 175));
  };

  const playSynthKey = (idx, isClick = false) => {
    const baseMidi = (st.synth.oct - 1 + 1) * 12; // idx 0 = C(oct-1), idx 12 = C(oct)
    const rootMidi = Math.max(24, Math.min(96, baseMidi + idx));
    const notesToPlay = st.synth.playMode === "chord"
      ? (DG_CHORD_INTERVALS[st.synth.chordType] || [0, 3, 7]).map(iv => rootMidi + iv)
      : [rootMidi];
    flashSynthKey(idx);
    if(st.synth.arpMode !== "off"){
      st.synth.arpNotes = (DG_CHORD_INTERVALS[st.synth.chordType] || [0, 3, 7]).map(iv => rootMidi + iv);
      if(!isClick) syHeldNotes.add(rootMidi);
      if(!playing) setPlaying(true);
    }
    ensureMaster();
    const nowT = clockNow() + 0.004;
    for(const m of notesToPlay) triggerSynthNoteAt(m, 0.24, nowT, notesToPlay.length > 1 ? 0.095 : 0.14);
    const patch = DG_SYNTH_PATCHES[st.synth.patchIdx] || DG_SYNTH_PATCHES[0];
    const hz = midiToHz(rootMidi);
    const noteLbl = DG_NOTE_NAMES[rootMidi % 12] + (Math.floor(rootMidi / 12) - 1);
    if($("#sy_info")){
      const extra = st.synth.playMode === "chord" ? ` [${st.synth.chordType.toUpperCase()} CHORD]` : st.synth.arpMode !== "off" ? ` [ARP ${st.synth.arpMode.toUpperCase()}]` : "";
      $("#sy_info").textContent = `${noteLbl} (${hz.toFixed(1)} Hz) · ${patch.name}${extra}`;
    }
  };

  const releaseSynthKey = idx => {
    const rootMidi = Math.max(24, Math.min(96, (st.synth.oct) * 12 + idx));
    syHeldNotes.delete(rootMidi);
  };

  const syKeyBtns = dgBuild2OctKeys($("#dg_sy_keys_lo"), $("#sy_keys"), (idx, e, isClk) => playSynthKey(idx, !!isClk), releaseSynthKey);

  const syncSynthUi = () => {
    const patch = DG_SYNTH_PATCHES[st.synth.patchIdx] || DG_SYNTH_PATCHES[0];
    if($("#sy_wave")) $("#sy_wave").textContent = "Patch: " + patch.badge + " · " + patch.name.split(" ")[0];
    if($("#sy_oct")) $("#sy_oct").textContent = "Octave: " + st.synth.oct;
    if($("#sy_mode")){
      const ml = st.synth.playMode === "chord" ? "1-Finger Chord" : "Single";
      $("#sy_mode").textContent = "Mode: " + ml;
      $("#sy_mode").classList.toggle("on", st.synth.playMode === "chord");
    }
    if($("#sy_chord")) $("#sy_chord").textContent = "Chord: " + st.synth.chordType.toUpperCase();
    if($("#sy_arp")){
      $("#sy_arp").textContent = "Arp: " + st.synth.arpMode.toUpperCase();
      $("#sy_arp").classList.toggle("on", st.synth.arpMode !== "off");
    }
    if($("#sy_arp_div")) $("#sy_arp_div").textContent = "Rate: 1/" + st.synth.arpDiv;
    if($("#sy_arp_latch")){
      $("#sy_arp_latch").textContent = st.synth.arpLatch ? "Latch: ON" : "Latch: OFF";
      $("#sy_arp_latch").classList.toggle("on", st.synth.arpLatch);
    }
    if($("#sy_cut")) $("#sy_cut").value = String(st.synth.cutoff);
    if($("#sy_cut_v")) $("#sy_cut_v").textContent = st.synth.cutoff + "Hz";
    if($("#sy_rel")) $("#sy_rel").value = String(Math.round(st.synth.release * 100));
    if($("#sy_rel_v")) $("#sy_rel_v").textContent = Math.round(st.synth.release * 1000) + "ms";
    for(let i = 0; i < SYNTH_RIFFS.length; i++) $("#sy_r" + i)?.classList.toggle("on", i === syRiffIdx);
  };

  /* Build Metronome LEDs (created once per signature change, NEVER rebuilt every beat!) */
  let mtLedEls = [];
  const rebuildMetroLeds = () => {
    const box = $("#mt_leds");
    if(!box) return;
    const n = DG_METRO_SIGS[st.metro.sigIdx][0];
    box.innerHTML = "";
    mtLedEls = [];
    for(let i = 0; i < n; i++){
      const d = document.createElement("div");
      d.className = "dg_mt_led" + (i === 0 ? " first" : "");
      mtLedEls.push(d); box.append(d);
    }
  };

  const paintMetroLeds = activeIdx => {
    for(let i = 0; i < mtLedEls.length; i++){
      mtLedEls[i].classList.toggle("lit", playing && st.metro.on && i === activeIdx);
    }
  };

  const syncMetroUi = () => {
    const [, lbl] = DG_METRO_SIGS[st.metro.sigIdx];
    const sub = DG_METRO_SUBS.find(x => x.id === st.metro.subDiv) || DG_METRO_SUBS[0];
    if($("#mt_read")) $("#mt_read").textContent = `${st.bpm} BPM · ${lbl}`;
    if($("#mt_bpm")) $("#mt_bpm").value = String(st.bpm);
    if($("#mt_go")){
      const active = playing && st.metro.on;
      $("#mt_go").textContent = active ? "Stop Click" : "Start Click";
      $("#mt_go").classList.toggle("on", active);
    }
    if($("#mt_sig")) $("#mt_sig").textContent = "Sig: " + lbl;
    if($("#mt_sub")) $("#mt_sub").textContent = "Sub: " + sub.label;
    if($("#mt_sync_stat")){
      const lb = dgReadLockedBpm();
      $("#mt_sync_stat").textContent = "DayAmp lockedBpm: " + (lb ? lb + " BPM" : "auto");
    }
  };

  /* Groove Snapshots (3 localStorage slots, NEVER written on boot) */
  const renderSlots = () => {
    const row = $("#dg_slots_row");
    if(!row) return;
    const saved = readSlots();
    row.innerHTML = "";
    for(let i = 1; i <= 3; i++){
      const key = "slot" + i;
      const parsedSlot = Object.hasOwn(saved, key) ? dgParseState(saved[key]) : null;
      const has = !!parsedSlot;
      const div = document.createElement("div");
      div.className = "dg_slot";
      const lbl = document.createElement("span");
      lbl.className = "dg_slot_name";
      lbl.textContent = `Slot ${i}${has ? ` · ${parsedSlot.bpm} BPM` : " (Empty)"}`;
      const btns = document.createElement("div");
      btns.className = "dg_row";
      btns.innerHTML = `<button type="button" class="dg_sl_save" data-s="${key}">Save</button>
        <button type="button" class="dg_sl_load" data-s="${key}" ${has ? "" : "disabled"}>Load</button>
        <button type="button" class="dg_sl_rst" data-s="${key}" ${has ? "" : "disabled"}>Reset</button>`;
      div.append(lbl, btns);
      row.append(div);
    }
    row.querySelectorAll(".dg_sl_save").forEach(b => b.onclick = () => {
      const k = b.dataset.s;
      if(!/^slot[1-3]$/.test(k)) return;
      const prev = readSlots(), map = {};
      for(const sk of ["slot1", "slot2", "slot3"]) if(Object.hasOwn(prev, sk)) map[sk] = prev[sk];
      map[k] = JSON.parse(dgSerializeState(st));
      const ok = writeSlots(map);
      if($("#dg_slot_msg")) $("#dg_slot_msg").textContent = ok
        ? "Saved to " + k.toUpperCase() + " (" + st.bpm + " BPM)"
        : "Save failed (browser storage full or blocked)";
      renderSlots();
    });
    row.querySelectorAll(".dg_sl_load").forEach(b => b.onclick = () => {
      const k = b.dataset.s;
      if(!/^slot[1-3]$/.test(k)) return;
      const map = readSlots();
      const parsed = Object.hasOwn(map, k) ? dgParseState(map[k]) : null;
      if(!parsed) return;
      st = parsed;
      if(masterBus) masterBus.gain.value = st.vol;
      rebuildMetroLeds();
      syncAllUi();
      if($("#dg_slot_msg")) $("#dg_slot_msg").textContent = "Loaded " + k.toUpperCase() + " (" + st.bpm + " BPM)";
    });
    row.querySelectorAll(".dg_sl_rst").forEach(b => b.onclick = () => {
      const k = b.dataset.s;
      if(!/^slot[1-3]$/.test(k)) return;
      const prev = readSlots(), map = {};
      for(const sk of ["slot1", "slot2", "slot3"]) if(sk !== k && Object.hasOwn(prev, sk)) map[sk] = prev[sk];
      const ok = writeSlots(map);
      if($("#dg_slot_msg")) $("#dg_slot_msg").textContent = ok
        ? "Cleared " + k.toUpperCase()
        : "Clear failed (browser storage blocked)";
      renderSlots();
    });
  };

  /* Transport + Mixer + Stage Dock Sync */
  const syncTransportUi = () => {
    if($("#dg_play")){ $("#dg_play").textContent = playing ? "■ Stop" : "▶ Groove"; $("#dg_play").classList.toggle("on", playing); }
    if($("#dm_play")){ $("#dm_play").textContent = playing ? "Stop" : "Play"; $("#dm_play").classList.toggle("on", playing); }
    if($("#dg_bpm_val")) $("#dg_bpm_val").textContent = st.bpm + " BPM";
    if($("#dm_bpm")) $("#dm_bpm").textContent = st.bpm + " BPM";
    if($("#dg_swing")) $("#dg_swing").value = String(st.swing);
    if($("#dg_swing_val")) $("#dg_swing_val").textContent = st.swing + "%";
    const volPct = Math.round(st.vol * 100);
    if(paintStudioVol) paintStudioVol(volPct);
    else if($("#dg_vol")) $("#dg_vol").value = String(volPct);
    stageDock?._paintVol?.(volPct);
    if($("#dg_mix_d")){ $("#dg_mix_d").textContent = st.drumsMuted ? "MUTE" : "LIVE"; $("#dg_mix_d").classList.toggle("on", !st.drumsMuted); }
    if($("#dg_mix_a")){ const on = st.acid.on && !st.acid.muted; $("#dg_mix_a").textContent = on ? "LIVE" : "MUTE"; $("#dg_mix_a").classList.toggle("on", on); }
    if($("#dg_mix_s")){ const on = !st.synth.muted && st.synth.arpMode !== "off"; $("#dg_mix_s").textContent = st.synth.muted ? "MUTE" : (on ? "ARP" : "READY"); $("#dg_mix_s").classList.toggle("on", !st.synth.muted); }
    if($("#dg_mix_m")){ $("#dg_mix_m").textContent = st.metro.on ? "ON" : "OFF"; $("#dg_mix_m").classList.toggle("on", st.metro.on); }
    syncMetroUi();
    syncStageDockUi();
    dgSyncDiscordVoice();
  };

  const setBpm = v => {
    st.bpm = Math.max(50, Math.min(200, Math.round(+v || 124)));
    syncTransportUi();
  };

  const paintPlayhead = (head, mBeat) => {
    for(let i = 0; i < 16; i++) jamLeds[i]?.classList.toggle("on", i === head);
    if(activeTab === "drums"){
      for(let r = 0; r < 6; r++) for(let c = 0; c < 16; c++) dmCells[r][c]?.classList.toggle("cur", c === head);
    } else if(activeTab === "acid"){
      for(let i = 0; i < 16; i++) acStepBtns[i]?.classList.toggle("cur", i === head && playing && st.acid.on);
    }
    if(mBeat >= 0) paintMetroLeds(mBeat);
    else if(!playing || !st.metro.on) paintMetroLeds(-1);
    if(stageDock){
      stageDock.querySelectorAll(".dg_st_led").forEach((el, i) => el.classList.toggle("on", i === head));
    }
  };

  const syncAllUi = () => {
    syncTransportUi();
    paintAllDrums();
    paintVoiceStrip();
    for(let i = 0; i < 16; i++) paintAcidStep(i);
    paintAcidEditor();
    syncAcidHud();
    syncSynthUi();
    renderSlots();
  };

  const setTab = tab => {
    if(!validTabs.includes(tab)) return;
    if(activeTab === "synth" && tab !== "synth") syHeldNotes.clear();
    activeTab = tab;
    if($("#setup .h")) $("#setup .h").textContent = tabTitles[tab] || tabTitles.jam;
    $$(".dg_tab").forEach(b => {
      const on = b.dataset.tab === tab;
      b.classList.toggle("on", on);
      b.setAttribute("aria-selected", on ? "true" : "false");
    });
    $$(".dg_panel").forEach(p => {
      const show = p.dataset.panel === tab;
      p.hidden = !show;
      p.classList.toggle("active", show);
    });
    if(tab === "jam") drawXyCanvas($("#dg_jam_xy"), true);
    else if(tab === "drums") paintAllDrums(visHead);
    else if(tab === "acid"){ for(let i = 0; i < 16; i++) paintAcidStep(i, visHead); syncAcidHud(); drawXyCanvas($("#ac_cv"), false); }
    else if(tab === "synth"){ syncSynthUi(); drawSynthScope($("#sy_cv")); }
    else if(tab === "metro") syncMetroUi();
    dgSyncDiscordVoice();
  };

  /* ================= Cross-DayAmp Flagship Bridges ================= */
  const exportMidiFile = () => {
    const bytes = dgExportSmf(st, 2);
    if(typeof Blob === "function" && typeof URL === "object" && typeof URL.createObjectURL === "function"){
      const blob = new Blob([bytes], { type: "audio/midi" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = "daygroove-pattern.mid";
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => { try{ URL.revokeObjectURL(url); }catch{} }, 1200);
      if(typeof flash === "function") flash("Exported daygroove-pattern.mid (" + bytes.length + " bytes)", true);
    }
    return bytes;
  };

  const sendToPianoStudio = () => {
    const bytes = dgExportSmf(st, 2);
    if(typeof virtualPianoOpen === "function" && typeof midiParse === "function" && typeof vpApplyTimeline === "function"){
      try{
        const parsed = midiParse(bytes);
        cleanup();
        virtualPianoOpen();
        vpApplyTimeline(parsed, { smf: bytes, filename: "daygroove-pattern.mid", statText: `DayGroove! Live Pattern · ${parsed.notes.length} notes · ${st.bpm} BPM` });
        if(typeof vpStartPlayback === "function") vpStartPlayback(0);
        if(typeof flash === "function") flash("Loaded DayGroove! pattern into Piano Studio Disklavier", true);
        return true;
      }catch(e){
        if(typeof flash === "function") flash("Piano Studio handoff failed: " + (e?.message || "err"), true);
      }
    }
    exportMidiFile();
    return false;
  };

  /* ================= Stage Jam Mode over MilkDrop / Backdrops ================= */
  const syncStageDockUi = () => {
    if(!stageDock) return;
    const setBtn = (b, on) => { if(b){ b.classList.toggle("on", !!on); b.setAttribute?.("aria-pressed", on ? "true" : "false"); } };
    const pl = stageDock.querySelector("#dg_st_play");
    if(pl){ pl.textContent = playing ? "■ Stop" : "▶ Groove"; setBtn(pl, playing); }
    const bp = stageDock.querySelector("#dg_st_bpm");
    if(bp) bp.textContent = st.bpm + " BPM";
    stageDock.querySelectorAll(".dg_st_bank").forEach(b => setBtn(b, +b.dataset.bank === st.activeBank));
    setBtn(stageDock.querySelector("#dg_st_md"), !st.drumsMuted);
    setBtn(stageDock.querySelector("#dg_st_ma"), st.acid.on && !st.acid.muted);
    setBtn(stageDock.querySelector("#dg_st_ms"), !st.synth.muted && st.synth.arpMode !== "off");
  };

  const dgSetStage = want => {
    want = !!want;
    if(want === stageOn) return;
    stageOn = want;
    document.body.classList.toggle("dgstage", want);
    if(want){
      if(typeof partyStageOn === "function" && partyStageOn() && typeof partyStageSet === "function") partyStageSet(false);
      if(typeof sngStageOn === "function" && sngStageOn() && typeof setSingStage === "function") setSingStage(false);
      if(typeof vpSt === "object" && vpSt?.stage && typeof vpSetStage === "function") vpSetStage(false);
      if(typeof stage === "number" && stage && typeof setStage === "function") setStage(false);
      if(typeof fill === "boolean" && fill && typeof setFill === "function") setFill(false);
      stageWasWall = typeof wall === "boolean" ? !!wall : false;
      const wallEl = $("#wall");
      if(!stageWasWall && typeof setWall === "function") setWall(true);
      else if(wallEl && !stageWasWall && $("#mdc") && $("#mdo")) wallEl.prepend($("#mdc"), $("#mdo"));
      if(typeof sizeViz === "function") sizeViz();
      if(typeof bgRestore === "function") bgRestore();
      if(typeof initViz === "function" && (typeof viz === "undefined" || !viz) && !(typeof mgb === "object" && mgb?.on) && !(typeof ph === "object" && ph?.on)) initViz();
      $("#setup")?.classList.remove("show");

      const setLocalVol = (pct, fromEl = null) => {
        const p = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
        st.vol = p / 100;
        if(masterBus) masterBus.gain.value = st.vol;
        paintStudioVol?.(p, fromEl);
        stageDock?._paintVol?.(p, fromEl);
      };
      const dock = dgMountStageDock(wallEl, st, playing, {
        onVol: pct => setLocalVol(pct),
        onPlayToggle: () => setPlaying(!playing),
        onBpmDelta: d => setBpm(st.bpm + d),
        onBank: b => { st.activeBank = b; paintAllDrums(); syncStageDockUi(); },
        onMuteDrums: () => { st.drumsMuted = !st.drumsMuted; syncTransportUi(); },
        onMuteAcid: () => {
          if(!st.acid.on){ st.acid.on = true; st.acid.muted = false; } else st.acid.muted = !st.acid.muted;
          syncAcidHud(); syncTransportUi();
        },
        onMuteArp: () => {
          if(st.synth.arpMode === "off"){ st.synth.arpMode = "up"; st.synth.arpLatch = true; st.synth.muted = false; }
          else st.synth.muted = !st.synth.muted;
          syncSynthUi(); syncTransportUi();
        },
        onStudio: () => { dgSetStage(false); $("#setup")?.classList.add("show"); setTab(activeTab); },
        onExit: () => { dgSetStage(false); cleanup(); $("#setupBody").innerHTML = ""; $("#setup")?.classList?.remove?.("show"); },
        onDiscordToggle: dgToggleDiscordVoice,
        onXy: (nx, ny) => {
          st.acid.cutoff = Math.round(180 + (1 - ny) * 4400);
          st.acid.res = Math.round((2 + nx * 17) * 10) / 10;
          acX = nx; acY = ny;
          syncAcidHud();
        }
      });
      stageDock = dock;

      if(!playing){ st.drumsMuted = false; setPlaying(true); }
      syncStageDockUi();
      drawXyCanvas(dock.querySelector("#dg_st_xy"), true);
      if(typeof fsHudSync === "function") fsHudSync();
    } else {
      try{ stageDock?.remove(); }catch{}
      stageDock = null;
      if(!stageWasWall && typeof setWall === "function"){
        setWall(false);
      } else if(!stageWasWall && typeof wall === "boolean" && !wall && $("#vizhole") && $("#mdc") && $("#mdo")){
        $("#vizhole").prepend($("#mdc"), $("#mdo"));
      }
      if(typeof sizeViz === "function") sizeViz();
      if(typeof fsHudSync === "function") fsHudSync();
    }
  };

  /* ================= Riff Engine (preserved for #sy_r0..2) ================= */
  const stopSynthRiff = () => {
    clearInterval(syRiffIv); syRiffIv = 0; syRiffIdx = -1;
    syncSynthUi();
  };

  const startSynthRiff = idx => {
    stopSynthRiff();
    const r = SYNTH_RIFFS[idx];
    if(!r || stop) return;
    syRiffIdx = idx; syRiffStep = 0;
    syncSynthUi();
    const stepFn = () => {
      if(stop || (!stageOn && !$("#sy_cv"))){ cleanup(); return; }
      const n = r.seq[syRiffStep++ % r.seq.length];
      if(n >= 0) playSynthKey(12 + n, true);
    };
    stepFn();
    syRiffIv = setInterval(stepFn, r.ms);
  };

  /* ================= Tap Tempo ================= */
  const doTap = () => {
    const now = performance.now();
    if(mtTaps.length && now - mtTaps[mtTaps.length - 1] > 2500) mtTaps = [];
    mtTaps.push(now);
    if(mtTaps.length > 6) mtTaps.shift();
    ensureMaster();
    triggerClickAt(false, false, clockNow() + 0.004);
    const est = metronomeCalcBpm(mtTaps);
    if(est) setBpm(est);
  };

  /* ================= Canvas Renderers (Guarded for Node VM Mocks) ================= */
  const drawXyCanvas = (cv, mini = false) => {
    const g = cv?.getContext?.("2d");
    if(!g) return;
    const W = cv.width, H = cv.height;
    const isLight = document.body?.dataset?.theme === "daycast";
    g.fillStyle = isLight ? "#edf4ff" : "#050912";
    g.fillRect(0, 0, W, H);
    g.strokeStyle = isLight ? "rgba(11,105,212,.14)" : "rgba(94,242,255,.15)";
    g.lineWidth = 1;
    const cols = mini ? 4 : 8, rows = mini ? 2 : 4;
    for(let i = 1; i < cols; i++){ const x = (i / cols) * W; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
    for(let i = 1; i < rows; i++){ const y = (i / rows) * H; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    if(!mini){
      for(let i = 0; i < acTrail.length; i++){
        const p = acTrail[i]; p.a *= 0.9;
        g.fillStyle = isLight ? `rgba(11,105,212,${Math.max(0.05, p.a * 0.5)})` : `rgba(94,242,255,${Math.max(0.05, p.a * 0.6)})`;
        g.beginPath(); g.arc(p.x, p.y, 4, 0, Math.PI * 2); g.fill();
      }
    }
    const px = acX * W, py = acY * H;
    g.strokeStyle = (acDown || acLatched || (playing && st.acid.on)) ? (isLight ? "#db2777" : "#ff52a8") : (isLight ? "#0b69d4" : "#5ef2ff");
    g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(px, 0); g.lineTo(px, H); g.moveTo(0, py); g.lineTo(W, py); g.stroke();
    g.fillStyle = isLight ? "#d97706" : "#ffe36e";
    g.beginPath(); g.arc(px, py, mini ? 4.5 : 6, 0, Math.PI * 2); g.fill();
    if(mini){
      g.fillStyle = isLight ? "#10203a" : "#cceeff";
      g.font = "bold 9px Consolas,monospace";
      g.fillText(`CUT ${Math.round(st.acid.cutoff)}`, 5, 11);
    }
  };

  const drawSynthScope = cv => {
    const g = cv?.getContext?.("2d");
    if(!g) return;
    const W = cv.width, H = cv.height;
    const isLight = document.body?.dataset?.theme === "daycast";
    g.fillStyle = isLight ? "#edf4ff" : "#070b14";
    g.fillRect(0, 0, W, H);
    g.strokeStyle = isLight ? "rgba(11,105,212,.16)" : "rgba(80,120,170,.22)";
    g.lineWidth = 1;
    g.beginPath(); g.moveTo(0, H / 2); g.lineTo(W, H / 2); g.stroke();
    const patch = DG_SYNTH_PATCHES[st.synth.patchIdx] || DG_SYNTH_PATCHES[0];
    const amp = 5 + syPulse * 21, freq = Math.max(1, syLastHz / 100);
    g.strokeStyle = syPulse > 0.14 ? (isLight ? "#0b69d4" : "#6bf2c6") : (isLight ? "#64748b" : "#4287b8");
    g.lineWidth = 2;
    g.beginPath();
    for(let x = 0; x <= W; x += 4){
      const ph = (x / W) * Math.PI * 2 * freq + syPhase;
      let s = Math.sin(ph);
      if(patch.wave === "square") s = s >= 0 ? 1 : -1;
      else if(patch.wave === "sawtooth") s = ((ph / Math.PI) % 2 + 2) % 2 - 1;
      else if(patch.wave === "triangle") s = (2 / Math.PI) * Math.asin(Math.sin(ph));
      const y = H / 2 - s * amp;
      if(x === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.stroke();
    syPhase += 0.14; syPulse *= 0.91;
  };

  const animLoop = () => {
    if(stop) return;
    if(!stageOn && !$("#dg_wrap")){ cleanup(); return; }
    /* Drain scheduled visual playhead events synced to WebAudio clock */
    const now = clockNow();
    while(visQueue.length && visQueue[0].time <= now + 0.012){
      const item = visQueue.shift();
      visHead = item.step;
      if(item.mBeat >= 0) visMetroBeat = item.mBeat;
      paintPlayhead(visHead, item.mBeat >= 0 ? visMetroBeat : -1);
    }
    if(!stageOn){
      if(activeTab === "acid") drawXyCanvas($("#ac_cv"), false);
      else if(activeTab === "jam") drawXyCanvas($("#dg_jam_xy"), true);
      else if(activeTab === "synth") drawSynthScope($("#sy_cv"));
    } else if(stageDock){
      drawXyCanvas(stageDock.querySelector("#dg_st_xy"), true);
    }
    raf = requestAnimationFrame(animLoop);
  };

  /* ================= Global Keyboard Handler & Cleanup ================= */
  const syKeyMap = new Map(SYNTH_KEYS.map((item, i) => [item.key, 12 + i]));
  const loWhitePairs = [["z", 0], ["x", 2], ["c", 4], ["v", 5], ["b", 7], ["n", 9], ["m", 11]];
  for(const [k, idx] of loWhitePairs) syKeyMap.set(k, idx);

  const clearHeld = () => { syHeldNotes.clear(); };

  const onKeyDown = e => {
    if(stop) return;
    if(stageOn && e.key === "Escape"){
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation?.();
      dgSetStage(false);
      $("#setup")?.classList.add("show");
      return;
    }
    if(!stageOn && (!$("#dg_wrap") || !$("#setup")?.classList.contains("show"))) return;
    if(e.ctrlKey || e.metaKey || e.altKey || (typeof isEditableTarget === "function" && isEditableTarget(e.target))) return;
    if(e.code === "Space"){
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation?.();
      if(!e.repeat){
        if(activeTab === "metro" && !stageOn) doTap();
        else setPlaying(!playing);
      }
      return;
    }
    if(activeTab === "synth" && !stageOn){
      const idx = syKeyMap.get(String(e.key || "").toLowerCase());
      if(idx !== undefined){
        e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation?.();
        if(!e.repeat) playSynthKey(idx);
      }
    }
  };
  const onKeyUp = e => {
    if(stop || activeTab !== "synth") return;
    const idx = syKeyMap.get(String(e.key || "").toLowerCase());
    if(idx !== undefined) releaseSynthKey(idx);
  };
  document.addEventListener("keydown", onKeyDown, true);
  document.addEventListener("keyup", onKeyUp, true);
  window.addEventListener?.("blur", clearHeld);

  const cleanup = () => {
    if(stop) return;
    stop = true;
    playing = false;
    clearInterval(schedIv); schedIv = 0;
    clearInterval(syRiffIv); syRiffIv = 0;
    if(raf && typeof cancelAnimationFrame === "function") cancelAnimationFrame(raf);
    raf = 0;
    for(const t of syKeyTimers.values()) clearTimeout(t);
    syKeyTimers.clear();
    syHeldNotes.clear();
    stopAcidVoice();
    if(stageOn) dgSetStage(false);
    try{ masterBus?.disconnect(); }catch{}
    masterBus = null;
    document.removeEventListener?.("keydown", onKeyDown, true);
    document.removeEventListener?.("keyup", onKeyUp, true);
    window.removeEventListener?.("blur", clearHeld);
    if(dgSession?.cleanup === cleanup) dgSession = null;
    if(bonusModalCleanup === cleanup) bonusModalCleanup = null;
  };
  resetBonusCleanup(cleanup);
  dgSession = { cleanup, getState: () => st, setTab, setStage: dgSetStage, exportSmf: () => dgExportSmf(st) };

  /* ================= Wire Event Listeners ================= */
  $$(".dg_tab").forEach(b => b.onclick = () => setTab(b.dataset.tab));
  $$(".dg_jump").forEach(b => b.onclick = () => setTab(b.dataset.jump));
  $("#dg_play").onclick = () => setPlaying(!playing);
  $("#dg_bpm_dn").onclick = () => setBpm(st.bpm - 1);
  $("#dg_bpm_up").onclick = () => setBpm(st.bpm + 1);
  $("#dg_swing").oninput = e => { st.swing = +e.target.value; syncTransportUi(); };
  const setLocalStudioVol = (pct, fromEl = null) => {
    const p = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
    st.vol = p / 100;
    if(masterBus) masterBus.gain.value = st.vol;
    paintStudioVol?.(p, fromEl);
    stageDock?._paintVol?.(p, fromEl);
  };
  if(typeof wireVolPill === "function"){
    paintStudioVol = wireVolPill($("#dg_wrap") || $("#setupBody"), "dg_vol", {
      value: Math.round(st.vol * 100),
      onSet: pct => setLocalStudioVol(pct)
    });
  } else if($("#dg_vol")){
    $("#dg_vol").oninput = e => setLocalStudioVol(+e.target.value, $("#dg_vol"));
  }
  $("#dg_stage_btn").onclick = () => dgSetStage(true);
  $("#dg_to_vp").onclick = () => sendToPianoStudio();
  $("#dg_export_mid").onclick = () => exportMidiFile();
  if($("#dg_discord_btn")) $("#dg_discord_btn").onclick = dgToggleDiscordVoice;
  const setSlotsOpen = open => {
    slotsOpen = !!open;
    if($("#dg_slots_drawer")) $("#dg_slots_drawer").hidden = !slotsOpen;
    if($("#dg_slots_tog")){
      $("#dg_slots_tog").textContent = slotsOpen ? "Snapshots ▴" : "Snapshots ▾";
      $("#dg_slots_tog").classList?.toggle?.("on", slotsOpen);
      $("#dg_slots_tog").setAttribute?.("aria-expanded", slotsOpen ? "true" : "false");
    }
  };
  if($("#dg_slots_tog")) $("#dg_slots_tog").onclick = () => setSlotsOpen(!slotsOpen);
  if($("#dg_tools_tog")){
    $("#dg_tools_tog").onclick = () => {
      toolsOpen = !toolsOpen;
      if($("#dg_tools_drawer")) $("#dg_tools_drawer").hidden = !toolsOpen;
      $("#dg_tools_tog").textContent = toolsOpen ? "Tools ▴" : "Tools ▾";
      $("#dg_tools_tog").classList?.toggle?.("on", toolsOpen);
      $("#dg_tools_tog").setAttribute?.("aria-expanded", toolsOpen ? "true" : "false");
    };
  }
  if($("#dg_tools_snaps")){
    $("#dg_tools_snaps").onclick = () => {
      if(activeTab !== "jam"){ setTab("jam"); setSlotsOpen(true); }
      else setSlotsOpen(!slotsOpen);
    };
  }
  $("#cl").onclick = () => { cleanup(); $("#setupBody").innerHTML = ""; $("#setup").classList.remove("show"); };

  /* Jam Kits & Mixer */
  const jamKits = [
    { drum: 0, acid: 2, arp: "up", bpm: 127, swing: 8 },
    { drum: 1, acid: 0, arp: "off", bpm: 124, swing: 14 },
    { drum: 4, acid: 1, arp: "updown", bpm: 132, swing: 10 },
    { drum: 5, acid: 3, arp: "up", bpm: 108, swing: 0 }
  ];
  $$(".dg_kit").forEach(b => b.onclick = () => {
    const k = jamKits[+b.dataset.kit] || jamKits[0];
    const dp = DG_DRUM_PRESETS[k.drum], ap = DG_ACID_PRESETS[k.acid];
    st.drumPreset = k.drum;
    st.drumBanks[st.activeBank] = dp.rows.map(r => r.slice());
    st.drumsMuted = false;
    st.bpm = k.bpm; st.swing = k.swing;
    st.acid.on = true; st.acid.muted = false; st.acid.presetIdx = k.acid;
    st.acid.wave = ap.wave; st.acid.cutoff = ap.cutoff; st.acid.res = ap.res;
    st.acid.envMod = ap.envMod; st.acid.decay = ap.decay; st.acid.drive = ap.drive;
    st.acid.steps = dgMakeAcidSteps(ap.steps);
    st.synth.arpMode = k.arp; st.synth.arpLatch = k.arp !== "off"; st.synth.muted = false;
    syncAllUi();
    setPlaying(true);
  });
  $$(".dg_bank_btn, .dg_dm_bank").forEach(b => b.onclick = () => { st.activeBank = +b.dataset.bank; paintAllDrums(); syncStageDockUi(); });
  $("#dg_mix_d").onclick = () => { st.drumsMuted = !st.drumsMuted; syncTransportUi(); };
  $("#dg_mix_a").onclick = () => {
    if(!st.acid.on){ st.acid.on = true; st.acid.muted = false; } else st.acid.muted = !st.acid.muted;
    syncAcidHud(); syncTransportUi();
  };
  $("#dg_mix_s").onclick = () => {
    if(st.synth.arpMode === "off"){ st.synth.arpMode = "up"; st.synth.arpLatch = true; st.synth.muted = false; }
    else st.synth.muted = !st.synth.muted;
    syncSynthUi(); syncTransportUi();
  };
  $("#dg_mix_m").onclick = () => { st.metro.on = !st.metro.on; syncTransportUi(); };

  /* Jam XY Mini Pad */
  const jxy = $("#dg_jam_xy");
  if(jxy){
    let jd = false;
    const mv = e => {
      const r = jxy.getBoundingClientRect();
      if(r.width <= 0 || r.height <= 0) return;
      const nx = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
      const ny = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
      acX = nx; acY = ny;
      st.acid.cutoff = Math.round(180 + (1 - ny) * 4400);
      st.acid.res = Math.round((2 + nx * 17) * 10) / 10;
      syncAcidHud();
    };
    jxy.onpointerdown = e => { jd = true; try{ jxy.setPointerCapture(e.pointerId); }catch{} mv(e); };
    jxy.onpointermove = e => { if(jd) mv(e); };
    jxy.onpointerup = jxy.onpointercancel = () => { jd = false; };
  }

  /* 808 Beat Controls */
  $("#dm_play").onclick = () => setPlaying(!playing);
  $("#dm_bpm_dn").onclick = () => setBpm(st.bpm - 4);
  $("#dm_bpm_up").onclick = () => setBpm(st.bpm + 4);
  $("#dm_acc_mode").onclick = () => { accentBrush = !accentBrush; paintAllDrums(); };
  for(let i = 0; i < DG_DRUM_PRESETS.length; i++){
    const btn = $("#dm_p" + i);
    if(btn) btn.onclick = () => {
      const p = DG_DRUM_PRESETS[i];
      st.drumPreset = i;
      st.drumBanks[st.activeBank] = p.rows.map(r => r.slice());
      st.bpm = p.bpm; st.swing = p.swing || 0;
      st.drumsMuted = false;
      paintAllDrums(); syncTransportUi();
    };
  }
  $("#dm_copy").onclick = () => {
    const next = (st.activeBank + 1) % 4;
    st.drumBanks[next] = st.drumBanks[st.activeBank].map(r => r.slice());
    st.activeBank = next;
    paintAllDrums();
    if(typeof flash === "function") flash("Copied pattern to Bank " + ["A","B","C","D"][next]);
  };
  $("#dm_rnd").onclick = () => {
    const bank = st.drumBanks[st.activeBank];
    for(let r = 0; r < 6; r++){
      const p = r === 2 ? 0.62 : r === 0 ? 0.30 : r === 1 ? 0.22 : 0.16;
      for(let c = 0; c < 16; c++) bank[r][c] = Math.random() < p ? (Math.random() < 0.28 ? 2 : 1) : 0;
    }
    paintAllDrums();
  };
  $("#dm_clr").onclick = () => {
    for(let r = 0; r < 6; r++) st.drumBanks[st.activeBank][r].fill(0);
    paintAllDrums();
  };
  $("#dm_euc_go").onclick = () => {
    const v = Math.max(0, Math.min(5, +$("#dm_euc_v").value | 0));
    const k = Math.max(0, Math.min(16, +$("#dm_euc_k").value | 0));
    const rot = Math.max(0, Math.min(15, +$("#dm_euc_r").value | 0));
    st.drumBanks[st.activeBank][v] = dgEuclidean(k, 16, rot).map((hit, idx) => hit ? (idx % 4 === 0 ? 2 : 1) : 0);
    paintAllDrums();
  };
  $$("#dg_mob_half button").forEach(b => b.onclick = () => {
    mobileStepHalf = +b.dataset.half | 0;
    $$("#dg_mob_half button").forEach(x => x.classList.toggle("on", +x.dataset.half === mobileStepHalf));
    $("#dg_drum_rack")?.setAttribute("data-half", String(mobileStepHalf));
  });

  /* 303 Acid Controls & XY Canvas */
  const acCv = $("#ac_cv");
  if(acCv){
    const padPos = e => {
      const r = acCv.getBoundingClientRect();
      if(r.width <= 0 || r.height <= 0) return [acX, acY];
      return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
    };
    acCv.onpointerdown = e => { acDown = true; try{ acCv.setPointerCapture(e.pointerId); }catch{} const [nx, ny] = padPos(e); tuneAcidLive(nx, ny); };
    acCv.onpointermove = e => { if(!acDown) return; const [nx, ny] = padPos(e); tuneAcidLive(nx, ny); };
    const rel = () => { if(!acDown) return; acDown = false; if(!acLatched) stopAcidVoice(); };
    acCv.onpointerup = rel; acCv.onpointercancel = rel;
  }
  $("#ac_wave").onclick = () => { st.acid.wave = st.acid.wave === "sawtooth" ? "square" : "sawtooth"; syncAcidHud(); };
  $("#ac_scale").onclick = () => {
    st.acid.scaleIdx = (st.acid.scaleIdx + 1) % ACID_SCALES.length;
    syncAcidHud();
    ensureMaster();
    const { hz } = acidPadParams(acX, acY);
    triggerAcidAt(hz, 0.14, false, 0, clockNow() + 0.004);
  };
  $("#ac_pulse").onclick = () => {
    ensureMaster();
    const { hz } = acidPadParams(acX, acY);
    triggerAcidAt(hz, 0.18, true, 0, clockNow() + 0.004);
  };
  $("#ac_latch").onclick = () => {
    acLatched = !acLatched;
    if(acLatched) tuneAcidLive(acX, acY);
    else if(!acDown) stopAcidVoice();
    syncAcidHud();
  };
  $("#ac_seq").onclick = () => {
    st.acid.on = !st.acid.on;
    st.acid.muted = false;
    if(st.acid.on){ stopAcidVoice(); if(!playing) setPlaying(true); }
    syncAcidHud(); syncTransportUi();
  };
  $("#ac_rnd").onclick = () => {
    const scale = DG_ACID_SCALE_SEMITONES[st.acid.scaleIdx] || DG_ACID_SCALE_SEMITONES[0];
    const root = st.acid.scaleIdx === 1 ? 0 : 9; // C or A
    st.acid.steps = Array.from({ length: 16 }, (_, i) => {
      const gate = (i % 4 === 0 || Math.random() < 0.72) ? 1 : 0;
      const deg = scale[Math.floor(Math.random() * scale.length)];
      return {
        note: (root + deg) % 12,
        oct: Math.random() < 0.18 ? 1 : (Math.random() < 0.14 ? -1 : 0),
        gate,
        accent: gate && Math.random() < 0.34 ? 1 : 0,
        slide: gate && Math.random() < 0.24 ? 1 : 0
      };
    });
    for(let i = 0; i < 16; i++) paintAcidStep(i);
    paintAcidEditor();
  };
  $("#ac_env").oninput = e => { st.acid.envMod = (+e.target.value) / 100; syncAcidHud(); };
  $("#ac_dec").oninput = e => { st.acid.decay = (+e.target.value) / 100; syncAcidHud(); };
  $("#ac_drv").oninput = e => { st.acid.drive = (+e.target.value) / 100; syncAcidHud(); };
  $$(".ac_pre").forEach(b => b.onclick = () => {
    const idx = +b.dataset.ap | 0, ap = DG_ACID_PRESETS[idx];
    if(!ap) return;
    st.acid.presetIdx = idx; st.acid.wave = ap.wave; st.acid.cutoff = ap.cutoff;
    st.acid.res = ap.res; st.acid.envMod = ap.envMod; st.acid.decay = ap.decay; st.acid.drive = ap.drive;
    st.acid.steps = dgMakeAcidSteps(ap.steps);
    st.acid.on = true; st.acid.muted = false;
    for(let i = 0; i < 16; i++) paintAcidStep(i);
    paintAcidEditor(); syncAcidHud(); syncTransportUi();
  });

  /* DaySynth Controls */
  $("#sy_wave").onclick = () => {
    st.synth.patchIdx = (st.synth.patchIdx + 1) % DG_SYNTH_PATCHES.length;
    const p = DG_SYNTH_PATCHES[st.synth.patchIdx];
    st.synth.cutoff = p.cut; st.synth.release = p.rel;
    syncSynthUi();
  };
  $("#sy_oct").onclick = () => { syHeldNotes.clear(); st.synth.oct = st.synth.oct >= 5 ? 2 : st.synth.oct + 1; syncSynthUi(); };
  $("#sy_mode").onclick = () => { st.synth.playMode = st.synth.playMode === "chord" ? "single" : "chord"; syncSynthUi(); };
  const chordList = ["minor", "major", "maj7", "min7"];
  $("#sy_chord").onclick = () => {
    const idx = (chordList.indexOf(st.synth.chordType) + 1) % chordList.length;
    st.synth.chordType = chordList[idx];
    syncSynthUi();
  };
  const arpList = ["off", "up", "down", "updown", "rand"];
  $("#sy_arp").onclick = () => {
    const idx = (arpList.indexOf(st.synth.arpMode) + 1) % arpList.length;
    st.synth.arpMode = arpList[idx];
    if(st.synth.arpMode !== "off"){ st.synth.arpLatch = true; if(!playing) setPlaying(true); }
    syncSynthUi(); syncTransportUi();
  };
  $("#sy_arp_div").onclick = () => { st.synth.arpDiv = st.synth.arpDiv === 16 ? 8 : 16; syncSynthUi(); };
  $("#sy_arp_latch").onclick = () => { st.synth.arpLatch = !st.synth.arpLatch; syncSynthUi(); };
  $("#sy_cut").oninput = e => { st.synth.cutoff = +e.target.value; syncSynthUi(); };
  $("#sy_rel").oninput = e => { st.synth.release = (+e.target.value) / 100; syncSynthUi(); };
  for(let i = 0; i < SYNTH_RIFFS.length; i++){
    const rb = $("#sy_r" + i);
    if(rb) rb.onclick = () => startSynthRiff(i);
  }
  $("#sy_stop").onclick = () => stopSynthRiff();

  /* Metronome Controls */
  $("#mt_bpm").oninput = e => setBpm(+e.target.value);
  $("#mt_dn").onclick = () => setBpm(st.bpm - 1);
  $("#mt_up").onclick = () => setBpm(st.bpm + 1);
  $("#mt_tap").onclick = doTap;
  $("#mt_go").onclick = () => {
    if(playing && st.metro.on){
      st.metro.on = false;
      if(st.drumsMuted && !st.acid.on && st.synth.arpMode === "off") setPlaying(false);
      else syncTransportUi();
    } else {
      st.metro.on = true;
      if(!playing) setPlaying(true);
      else syncTransportUi();
    }
  };
  $("#mt_sig").onclick = () => {
    st.metro.sigIdx = (st.metro.sigIdx + 1) % DG_METRO_SIGS.length;
    metroBeatCount = 0;
    rebuildMetroLeds();
    syncMetroUi();
  };
  $("#mt_sub").onclick = () => {
    const curIdx = DG_METRO_SUBS.findIndex(x => x.id === st.metro.subDiv);
    st.metro.subDiv = DG_METRO_SUBS[(curIdx + 1) % DG_METRO_SUBS.length].id;
    syncMetroUi();
  };
  $("#mt_sync_push").onclick = () => {
    const ok = dgWriteLockedBpm(st.bpm);
    syncMetroUi();
    if(typeof flash === "function") flash(ok ? `Synced DayAmp BPM to ${st.bpm} BPM` : `DayGroove BPM: ${st.bpm}`, true);
  };
  $("#mt_sync_pull").onclick = () => {
    const lb = dgReadLockedBpm();
    if(lb){ setBpm(lb); if(typeof flash === "function") flash(`Pulled DayAmp tempo (${lb} BPM)`, true); }
    else if(typeof flash === "function") flash("No locked DayAmp BPM yet — tap tempo or sync first");
  };

  /* Initial Paint & Launch */
  rebuildMetroLeds();
  syncAllUi();
  setTab(activeTab);
  $("#setup").classList.add("show");
  if(playing) setPlaying(true);
  raf = requestAnimationFrame(animLoop);
  if(typeof notesBtn === "function") notesBtn();
}

/* ================= Backward-Compatible Legacy Entrypoints ================= */
function drumboxOpen(startPreset = 0){
  return dayGrooveOpen("drums", { drumPreset: startPreset });
}
function acidOpen(startScale = 0){
  return dayGrooveOpen("acid", { acidScale: startScale });
}
function synthOpen(startWave = 0){
  return dayGrooveOpen("synth", { synthWave: startWave });
}
function metronomeOpen(){
  return dayGrooveOpen("metro");
}
