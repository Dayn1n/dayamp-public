"use strict";
/* DayAmp phone mic page (#mic=<code>): computes pitch locally via sing-pitch.js
 * and posts calibrated [serverTimeMs, hz, clarity] frames to /api/room/<code>/pitch.
 * Never loads or initializes the desktop player runtime.
 */
/* Sing phone mic (D): this page opened on a phone as index.html#mic=<room code> is a mic and nothing else. The phone works
   out the pitch itself with Sing's own detector (in sing-pitch.js) and posts only numbers to the room,
   every 50 ms: [[time on the server's clock, hz, clarity], ...]. No sound and no words leave the phone. It cannot play,
   pause or skip anything, and it never sees lyrics or the queue. The player script stops at its first line here. */
const MIC_HASH = /^#mic=([A-Za-z0-9_-]{20,40})(?:&pin=([0-9]{4,6}))?$/.exec(location.hash);
const MIC_PAGE = !!MIC_HASH;
if(MIC_PAGE){ const _c = MIC_HASH[1], _p = MIC_HASH[2] || ""; if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => micPage(_c, _p)); else micPage(_c, _p); }
function micPage(code, hashPin){
  const MP_COLORS = { 0:"#3cff7a", 1:"#5ef2ff", 2:"#ff7af5", 3:"#ffd166", 4:"#5effa8" };
  const MP_NOTES = ["C","C#","D","D#","E","F","F#","G","G#","A","A#","B"];
  const MP_DTMF = { "1":[697,1209],"2":[697,1336],"3":[697,1477],"A":[697,1633],"4":[770,1209],"5":[770,1336],"6":[770,1477],"B":[770,1633],
    "7":[852,1209],"8":[852,1336],"9":[852,1477],"C":[852,1633],"*":[941,1209],"0":[941,1336],"#":[941,1477],"D":[941,1633] };
  const mpNoteName = hz => { if(!(hz > 0)) return ""; const m = Math.round(69 + 12*Math.log2(hz/440)); return MP_NOTES[((m % 12) + 12) % 12] + (Math.floor(m/12) - 1); };
  const M = window.micState = { code, id:null, slot:0, pin:hashPin || "", on:false, off:0, rtt:Infinity, q:[], trace:[], an:null, ac:null, stream:null, fake:null, sr:48000,
    buf:new Float32Array(2048), floor:SING_CFG.floor, cal:null, closed:false, sent:0, busy:false, lock:null, lastNote:"", voteRound:0, voted:-1, pollVote:null, hypeAt:0 };
  const now = () => performance.now() + (window.MIC_SKEW || 0);   /* MIC_SKEW: a test moves this phone's clock */
  document.title = "DayAmp mic"; document.body.className = "micpage"; document.body.replaceChildren();
  const css = document.createElement("style");
  css.textContent = `[hidden]{display:none!important}
    body.micpage{margin:0;padding-bottom:24px;background:#0b0b10;color:#d8d8e0;font:16px/1.35 Tahoma,Verdana,sans-serif;display:flex;flex-direction:column;align-items:center;min-height:100vh;box-sizing:border-box}
    .mp_h{margin:18px 0 4px;font:bold 15px Tahoma,sans-serif;letter-spacing:.2em;color:#8a8a9a} .mp_slot{font:bold 64px/1 Tahoma,sans-serif;margin:10px 0 4px;color:#5ef2ff}
    .mp_slot.wait{font-size:18px;color:#b0b0c0;margin:28px 0 22px} .mp_btn{width:170px;height:170px;border-radius:50%;border:4px solid #555;background:#1b1b24;color:#eee;
    font:bold 30px Tahoma,sans-serif;margin:14px 0;touch-action:manipulation;transition:box-shadow .2s,border-color .2s} .mp_btn.on{border-color:#ff3b3b;background:#3a0f12;box-shadow:0 0 28px rgba(255,59,59,.4)}
    .mp_pin{display:flex;gap:6px;margin:4px 0 8px} .mp_pin[hidden]{display:none}
    .mp_pin input{width:124px;padding:7px 9px;background:#05060a;color:#fff;border:1px solid #444;border-radius:4px;font:15px monospace;text-align:center}
    .mp_pin button{padding:7px 12px;background:#1d4ed8;color:#fff;border:0;border-radius:4px;font:bold 13px Tahoma,sans-serif;cursor:pointer}
    .mp_rec{height:24px;font-size:14px;color:#ff6b6b} .mp_rec i{display:inline-block;width:12px;height:12px;border-radius:50%;background:#ff2b2b;margin-right:6px;vertical-align:-1px;animation:mpr 1.2s infinite}
    @keyframes mpr{50%{opacity:.3}} @media (prefers-reduced-motion:reduce){.mp_rec i{animation:none}}
    .mp_cv{width:92vw;max-width:420px;height:150px;background:#000;border:1px solid #333;margin:8px 0} .mp_st{font-size:13px;color:#9a9aaa;margin:4px 12px;text-align:center}
    .mp_vote,.mp_card{width:92vw;max-width:420px;background:#12172a;border:1px solid #314373;border-radius:10px;padding:10px 12px;margin:7px 0;box-sizing:border-box}
    .mp_vote{border:2px solid #ffd166}
    .mp_vp{font:bold 14px Tahoma,sans-serif;color:#ffd166;margin-bottom:8px;text-align:center}
    .mp_vgrid{display:grid;grid-template-columns:1fr 1fr;gap:7px}
    .mp_vbtn,.mp_pill,.mp_dtmf_btn{padding:10px 8px;border:1px solid #49609e;border-radius:7px;background:#1c2544;color:#f3f7ff;font:bold 13px Tahoma,sans-serif;cursor:pointer;touch-action:manipulation}
    .mp_vbtn.pick{background:#17694a;border-color:#5effa8;color:#fff}
    .mp_vbtn:disabled,.mp_pill:disabled{opacity:.65;cursor:default}
    .mp_vrev{padding:8px;text-align:center;font:bold 15px Tahoma,sans-serif;color:#5ef2ff;background:#090d1a;border-radius:6px}
    .mp_hype{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;width:92vw;max-width:420px;margin:6px 0}
    .mp_pill{padding:8px 4px;font-size:12px;background:#16203d;border-color:#455d99}
    .mp_pill:active,.mp_dtmf_btn:active{transform:translateY(1px);border-color:#5ef2ff}
    .mp_card summary{cursor:pointer;font:bold 13px Tahoma,sans-serif;color:#8cc8ff;list-style:none}
    .mp_card summary::-webkit-details-marker{display:none}
    .mp_form{display:flex;flex-direction:column;gap:6px;margin-top:8px}
    .mp_form input{width:100%;box-sizing:border-box;padding:8px 9px;background:#080c18;color:#fff;border:1px solid #3f5285;border-radius:6px;font:14px Tahoma,sans-serif}
    .mp_form_row{display:flex;align-items:center;justify-content:space-between;gap:8px}
    .mp_msg{font-size:12px;color:#7affb0;min-height:14px} .mp_msg.err{color:#ff8598}
    .mp_dtmf_grid{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:8px}
    .mp_dtmf_grid.silver{grid-template-columns:repeat(4,1fr)}
    .mp_dtmf_btn{padding:11px 6px;font:bold 16px Consolas,monospace;background:#151d36}
    .mp_dtmf_btn.sil{color:#ffd166;border-color:#7d6229}
    .mp_sub{font-size:12px;color:#9eb4dc;margin:0 12px 6px;text-align:center}
    .mp_dtmf_btn:disabled{opacity:.45;cursor:default}
    button:focus-visible,input:focus-visible,summary:focus-visible{outline:2px solid #5ef2ff;outline-offset:2px}
    .mp_note{font-size:12px;color:#777;margin:12px 18px;text-align:center;max-width:420px}
    @media (max-height:500px) and (min-width:540px){
      body.micpage{padding:0 max(12px,env(safe-area-inset-right,0px)) max(8px,env(safe-area-inset-bottom,0px)) max(12px,env(safe-area-inset-left,0px))}
      .mp_h{margin:8px 0 2px;font-size:13px}
      .mp_slot{font-size:36px;margin:4px 0}
      .mp_slot.wait{font-size:15px;margin:10px 0}
      .mp_btn{width:104px;height:104px;font-size:22px;margin:6px 0}
      .mp_cv{height:92px;margin:4px 0}
      .mp_note{margin:6px 14px}
    }`;
  document.head.append(css);
  const el = (tag, cls, text) => { const e = document.createElement(tag); e.className = cls; if(text) e.textContent = text; document.body.append(e); return e; };
  el("div", "mp_h", "DAYAMP · SING MIC"); el("div", "mp_sub", "Sing into your phone, cheer the stage, or request songs"); const slot = el("div", "mp_slot wait", "Joining…");
  const pinWrap = el("div", "mp_pin"); pinWrap.hidden = true;
  const pinIn = Object.assign(document.createElement("input"), { id:"mp_pin_in", placeholder:"4-6 digit PIN", maxLength:6, inputMode:"numeric", autocomplete:"off" });
  const pinBtn = Object.assign(document.createElement("button"), { id:"mp_pin_go", textContent:"Unlock" });
  pinWrap.append(pinIn, pinBtn);
  const btn = el("button", "mp_btn", "MIC"), rec = el("div", "mp_rec");
  const cv = el("canvas", "mp_cv"), st = el("div", "mp_st", "");
  const hypeRow = el("div", "mp_hype"); hypeRow.id = "mp_hype";
  const voteBox = el("div", "mp_vote"); voteBox.id = "mp_vote"; voteBox.hidden = true;
  const reqDet = el("details", "mp_card"); reqDet.id = "mp_req_card";
  const dtmfDet = el("details", "mp_card"); dtmfDet.id = "mp_dtmf_card";
  el("div", "mp_note", "This page only sends pitch numbers, hype, song requests, and keypad DTMF. No voice audio or playback controls leave the phone.");
  const say = s => { st.textContent = s; };
  const post = async (what, body, keep) => { try{ const r = await fetch("/api/room/" + code + "/" + what, { method:"POST", headers:{ "X-DayAmp":"1", "Content-Type":"application/json" }, body:JSON.stringify(body), keepalive:!!keep });
    return { s:r.status, j:await r.json().catch(() => null) }; }catch{ return { s:0, j:null }; } };
  const playDtmfLocal = digit => {
    const pair = MP_DTMF[digit];
    if(!pair || !M.ac || M.ac.state !== "running") return;
    try{
      const t = M.ac.currentTime, g = M.ac.createGain();
      g.gain.setValueAtTime(0.03, t); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.11);
      g.connect(M.ac.destination);
      for(const f of pair){ const o = M.ac.createOscillator(); o.frequency.setValueAtTime(f, t); o.connect(g); o.start(t); o.stop(t + 0.12); }
    }catch{}
  };
  [["applause","👏 Cheer"],["fire","🔥 Fire"],["encore","⚡ Encore"],["star","★ Star"]].forEach(([kind, lbl]) => {
    const b = document.createElement("button"); b.type = "button"; b.className = "mp_pill"; b.textContent = lbl; b.dataset.hype = kind;
    b.onclick = async () => {
      if(!M.id || M.closed) return;
      const tNow = performance.now(); if(tNow - M.hypeAt < 2500) return;
      M.hypeAt = tNow;
      for(const x of hypeRow.querySelectorAll("button")) x.disabled = true;
      setTimeout(() => { for(const x of hypeRow.querySelectorAll("button")) x.disabled = M.closed || !M.id; }, 2550);
      const r = await post("hype", { id:M.id, kind });
      if(r.s === 200) say("Sent " + lbl + " to the stage!");
      else if(r.s === 404) gone("Disconnected or room closed.");
    };
    hypeRow.append(b);
  });
  {
    const sum = document.createElement("summary"); sum.textContent = "♫ Request a Song (Host Approved) ▾";
    const fm = document.createElement("div"); fm.className = "mp_form";
    const ti = Object.assign(document.createElement("input"), { id:"mp_req_title", placeholder:"Song title", maxLength:80, autocomplete:"off" });
    const ar = Object.assign(document.createElement("input"), { id:"mp_req_artist", placeholder:"Artist (optional)", maxLength:60, autocomplete:"off" });
    const row = document.createElement("div"); row.className = "mp_form_row";
    const msg = document.createElement("span"); msg.className = "mp_msg"; msg.id = "mp_req_msg";
    const send = Object.assign(document.createElement("button"), { type:"button", id:"mp_req_send", className:"mp_pill", textContent:"Send Request" });
    send.onclick = async () => {
      if(!M.id || M.closed) return;
      const title = ti.value.trim(), artist = ar.value.trim();
      if(!title){ msg.textContent = "Enter a song title"; msg.className = "mp_msg err"; return; }
      send.disabled = true;
      const r = await post("request", { id:M.id, title, artist });
      send.disabled = M.closed || !M.id;
      if(r.s === 200){ ti.value = ""; ar.value = ""; msg.textContent = "Sent to host for approval"; msg.className = "mp_msg"; }
      else if(r.s === 404) gone("Disconnected or room closed.");
      else { msg.textContent = r.j?.error || "Wait a moment before requesting again"; msg.className = "mp_msg err"; }
    };
    row.append(msg, send); fm.append(ti, ar, row); reqDet.append(sum, fm);
  }
  {
    const sum = document.createElement("summary"); sum.textContent = "☎ DTMF Keypad (1–4 Vote · * # Hype · Silver A–D) ▾";
    const grid = document.createElement("div"); grid.className = "mp_dtmf_grid";
    const msg = document.createElement("div"); msg.className = "mp_msg"; msg.id = "mp_dtmf_msg";
    let silver = false;
    const drawPad = () => {
      grid.replaceChildren();
      grid.classList.toggle("silver", silver);
      const rows = silver
        ? ["1","2","3","A","4","5","6","B","7","8","9","C","*","0","#","D"]
        : ["1","2","3","4","5","6","7","8","9","*","0","#"];
      for(const d of rows){
        const b = document.createElement("button"); b.type = "button";
        b.className = "mp_dtmf_btn" + (/^[A-D]$/.test(d) ? " sil" : "");
        b.textContent = d; b.dataset.dtmf = d;
        b.onclick = async () => {
          if(!M.id || M.closed) return;
          playDtmfLocal(d);
          const r = await post("dtmf", { id:M.id, digit:d });
          if(r.s === 200) msg.textContent = "Pulsed DTMF " + d;
          else if(r.s === 404) gone("Disconnected or room closed.");
        };
        grid.append(b);
      }
    };
    const silBtn = Object.assign(document.createElement("button"), { type:"button", className:"mp_pill", textContent:"Silver Box A–D: Off" });
    silBtn.style.marginTop = "6px";
    silBtn.onclick = () => { silver = !silver; silBtn.textContent = "Silver Box A–D: " + (silver ? "On" : "Off"); drawPad(); };
    drawPad();
    dtmfDet.append(sum, grid, silBtn, msg);
  }
  const renderVote = pt => {
    if(!pt || pt.game !== "singvote" || M.closed){ voteBox.hidden = true; return; }
    voteBox.hidden = false;
    const rd = pt.round | 0;
    if(pt.phase === "open" && rd !== M.voteRound){ M.voteRound = rd; M.voted = -1; }
    voteBox.replaceChildren();
    const hp = document.createElement("div"); hp.className = "mp_vp"; hp.textContent = pt.prompt || "Who sang it best?";
    voteBox.append(hp);
    if(pt.phase === "reveal" && pt.reveal){
      const rev = document.createElement("div"); rev.className = "mp_vrev"; rev.textContent = pt.reveal;
      voteBox.append(rev);
      return;
    }
    const choices = Array.isArray(pt.choices) ? pt.choices : [];
    const grid = document.createElement("div"); grid.className = "mp_vgrid";
    choices.forEach((lbl, idx) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "mp_vbtn" + (M.voted === idx ? " pick" : "");
      b.textContent = M.voted === idx ? ("✓ " + lbl) : lbl;
      b.disabled = pt.phase !== "open" || M.voted >= 0;
      b.onclick = async () => {
        if(!M.id || M.closed || M.voted >= 0) return;
        const r = await post("answer", { id:M.id, choice:idx });
        if(r.s === 200){ M.voted = idx; renderVote(pt); }
        else if(r.s === 404) gone();
      };
      grid.append(b);
    });
    voteBox.append(grid);
  };
  const pollVote = async () => {
    if(!M.id || M.closed) return;
    try{
      const r = await fetch("/api/room/" + code + "/guest-state?id=" + encodeURIComponent(M.id), { cache:"no-store" });
      if(r.status === 404) return gone("Disconnected or room closed.");
      if(!r.ok) return;
      const j = await r.json().catch(() => null);
      if(j && Number.isInteger(j.slot) && j.slot !== M.slot){ M.slot = j.slot; ui(); }
      if(j && j.party) renderVote(j.party);
    }catch{}
  };
  M.pollVote = pollVote;
  const ui = () => { const col = MP_COLORS[M.slot] || "#3cff7a"; slot.className = "mp_slot" + (M.slot && !M.rejoining ? "" : " wait");
    slot.style.color = M.slot && !M.rejoining && !M.closed ? col : "";
    slot.textContent = M.closed ? "Room closed" : M.rejoining ? "Reconnecting…" : !M.id ? "Joining…" : M.slot ? "P" + M.slot : "Joined. The PC picks P1-P4";
    const ctrlOff = M.closed || !M.id;
    btn.textContent = M.on ? "STOP" : "MIC"; btn.classList.toggle("on", M.on); btn.disabled = ctrlOff;
    btn.style.boxShadow = M.on ? "0 0 28px " + col + "66" : "";
    pinBtn.disabled = M.closed;
    pinIn.disabled = M.closed;
    for(const x of hypeRow.querySelectorAll("button")) x.disabled = ctrlOff;
    for(const x of reqDet.querySelectorAll("button,input")) x.disabled = ctrlOff;
    for(const x of dtmfDet.querySelectorAll("button")) x.disabled = ctrlOff;
    rec.replaceChildren(); if(M.on){ rec.append(document.createElement("i"), document.createTextNode(M.cal ? "MIC ON · stay quiet a second" : "MIC ON · singing to PC")); } };
  const gone = msg => {
    M.closed = true;
    clearInterval(tTick); clearInterval(tFlush); clearInterval(tClock); clearInterval(tVote);
    tTick = tFlush = tClock = tVote = 0;
    voteBox.hidden = true;
    stop(); say(msg || "The PC closed this room. Scan its code again to join."); ui();
  };
  let tTick = 0, tFlush = 0, tClock = 0, tVote = 0;
  const clock = async () => { let best = Infinity;   /* the offset to the server's clock from the quickest of five pings */
    for(let i = 0; i < 5 && !M.closed; i++){ const t0 = now(); let j = null;
      try{ const r = await fetch("/api/room/" + code + "/clock", { cache:"no-store" }); if(r.status === 404) return gone(); j = await r.json(); }catch{ return; }
      const t1 = now(); if(j && Number.isFinite(j.now) && t1 - t0 < best){ best = t1 - t0; M.off = j.now - (t0 + t1)/2; M.rtt = best; } }
    if(M.id && !M.closed) say("Linked to the PC · ping " + Math.round(M.rtt) + " ms"); };
  async function start(){ if(M.closed || !M.id) return;
    try{ if(window.MIC_FAKE) M.fake = window.MIC_FAKE;   /* a test's fake singer: fills the same buffer the mic would */
      else { if(!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return say("This browser can't use the mic on this address. Open the https link from the PC's code");
        const s = await navigator.mediaDevices.getUserMedia({ audio:{ echoCancellation:false, noiseSuppression:false, autoGainControl:false } }); M.stream = s;
        s.getTracks().forEach(t => t.onended = () => { if(M.stream === s && document.visibilityState === "visible"){ say("Reconnecting the mic…"); stop(); start(); } });   /* the phone ended the mic while we are looking */
        M.ac = new AudioContext(); if(M.ac.state === "suspended") await Promise.race([M.ac.resume().catch(() => {}), new Promise(r => setTimeout(r, 500))]);   /* never hang on a context the phone keeps locked */
        M.an = M.ac.createAnalyser(); M.an.fftSize = 2048; M.ac.createMediaStreamSource(s).connect(M.an); M.sr = M.ac.sampleRate; } }   /* the analyser is a dead end: nothing plays */
    catch(e){ return say(e && e.name === "NotAllowedError" ? "Mic not allowed. Allow it for this page and press MIC again" : "No mic found on this phone"); }
    M.on = true; M.cal = { t0:now(), v:[] }; M.floor = SING_CFG.floor; try{ M.lock = navigator.wakeLock ? await navigator.wakeLock.request("screen") : null; }catch{} ui(); }
  function stop(){ M.on = false; if(M.stream) M.stream.getTracks().forEach(t => t.stop()); M.stream = null; try{ if(M.ac) M.ac.close(); }catch{} M.ac = M.an = M.fake = null;
    try{ if(M.lock) M.lock.release(); }catch{} M.lock = null; M.q.length = 0; M.cal = null; ui(); }
  btn.onclick = () => M.on ? stop() : start(); M.resync = clock;   /* a test moves the clock, then measures again */
  function tick(){ if(!M.on) return; const t = now(); if(M.an) M.an.getFloatTimeDomainData(M.buf); else if(M.fake) M.fake(M.buf, M.sr, t); else return;
    if(M.cal){ let e = 0; for(const v of M.buf) e += v*v; M.cal.v.push(Math.sqrt(e/M.buf.length));   /* hear the room first, as Sing does */
      if(t - M.cal.t0 > 1500){ const v = M.cal.v.sort((a, b) => a - b); M.floor = Math.max(SING_CFG.floor, Math.min(.05, (v[v.length >> 1] || 0)*2.5)); M.cal = null; ui(); } return; }
    const r = (typeof singDetect === "function" ? singDetect : singYin)(M.buf, M.sr, M.floor, SING_CFG.lo, SING_CFG.hi, SING_CFG.thr, M.dy ||= (typeof singDywaNew === "function" ? singDywaNew() : null));
    M.lastNote = r.hz ? mpNoteName(r.hz) : "";
    M.q.push([Math.round((t + M.off)*10)/10, r.hz ? Math.round(r.hz*100)/100 : 0, Math.round(r.clarity*1000)/1000]); if(M.q.length > 200) M.q.splice(0, M.q.length - 200);
    M.trace.push({ t, m:r.hz ? 69 + 12*Math.log2(r.hz/440) : null }); while(M.trace.length && M.trace[0].t < t - 4000) M.trace.shift(); }
  async function flush(){ if(!M.on || !M.id || M.busy || !M.q.length) return; M.busy = true; const ev = M.q.splice(0, 64), r = await post("pitch", { id:M.id, ev }); M.busy = false;
    if(r.s === 200 && r.j){ M.sent += ev.length; if(r.j.slot !== M.slot){ M.slot = r.j.slot | 0; ui(); } } else if(r.s === 404) rejoin(); }
  /* the server forgot this phone (it went to sleep, the browser froze the tab): ask whether the room is still there, and join it
     again if it is. Only a room that is really gone ends it. Retries every 2 s while the network is out. */
  async function rejoin(){ if(M.closed || M.rejoining) return; M.rejoining = true; const was = M.on; say("Reconnecting to the PC…"); ui();
    try{ for(let k = 0; k < 90 && !M.closed; k++){
        let s = 0; try{ s = (await fetch("/api/room/" + code + "/clock", { cache:"no-store" })).status; }catch{}
        if(s === 404) return gone();
        if(s === 200){ const r = await post("join", M.pin ? { pin:M.pin } : {}); if(r.s === 200 && r.j && typeof r.j.id === "string"){ M.id = r.j.id; M.slot = r.j.slot | 0; M.rejoins = (M.rejoins || 0) + 1; await clock(); if(was && !M.on) start(); ui(); return; }
          if(r.s === 404 || r.s === 403) return gone(); if(r.s === 429){ say("This room is full (four phones)."); return; } }
        await new Promise(r => setTimeout(r, 2000)); } }
    finally{ M.rejoining = false; ui(); } }
  function draw(){ if(!M.closed) requestAnimationFrame(draw); const k = Math.min(3, devicePixelRatio || 1), W = cv.width = Math.round(cv.offsetWidth*k), H = cv.height = Math.round(cv.offsetHeight*k), g = cv.getContext("2d"), t = now();
    const y = m => H - (Math.max(42, Math.min(90, m)) - 42)/48*H, col = MP_COLORS[M.slot] || "#3cff7a";   /* C2 to C6 lines, evenly spaced */
    g.fillStyle = "#000"; g.fillRect(0, 0, W, H); g.strokeStyle = "#252530"; g.lineWidth = k; for(let m = 48; m <= 84; m += 12){ g.beginPath(); g.moveTo(0, y(m)); g.lineTo(W, y(m)); g.stroke(); }
    g.strokeStyle = col; g.lineWidth = 2.8*k; g.lineJoin = g.lineCap = "round"; g.beginPath(); let pen = false, last = 0;
    for(const p of M.trace){ if(p.m == null || p.t - last > 80){ pen = false; } last = p.t; if(p.m == null) continue; const x = W - (t - p.t)/4000*W; pen ? g.lineTo(x, y(p.m)) : g.moveTo(x, y(p.m)); pen = true; }
    g.stroke();
    if(M.on && M.lastNote){ g.fillStyle = col; g.font = "bold " + (16*k) + "px Tahoma,sans-serif"; g.textAlign = "right"; g.fillText(M.lastNote, W - 10*k, 22*k); }
    if(!M.on){ g.fillStyle = "#777"; g.font = (13*k) + "px Tahoma,sans-serif"; g.textAlign = "center"; g.fillText("Press MIC, then sing", W/2, H/2); } }
  tTick = setInterval(tick, 20); tFlush = setInterval(flush, 50); tClock = setInterval(() => { if(M.id && !M.closed) clock(); }, 15000); tVote = setInterval(pollVote, 1800); requestAnimationFrame(draw);
  addEventListener("pagehide", e => { if(!e.persisted && M.id && !M.closed) post("leave", { id:M.id }, true); });   /* kept in the back-forward cache: not leaving */
  addEventListener("pageshow", e => { if(e.persisted && M.id && !M.closed) clock(); });
  document.addEventListener("visibilitychange", async () => { if(document.visibilityState !== "visible" || M.closed) return;
    if(M.id) clock();   /* a 404 there means the room ended; a forgotten phone shows up as a 404 on the next pitch post */
    if(!M.on) return; try{ if(navigator.wakeLock && !(M.lock && !M.lock.released)) M.lock = await navigator.wakeLock.request("screen"); }catch{}
    const dead = M.stream && M.stream.getTracks().some(t => t.readyState === "ended");
    if(M.ac && M.ac.state === "suspended") await Promise.race([M.ac.resume().catch(() => {}), new Promise(r => setTimeout(r, 500))]);
    if(dead || (M.ac && M.ac.state !== "running")){ say("Reconnecting the mic…"); stop(); await start();
      say(M.on && (!M.ac || M.ac.state === "running") ? "Mic back on" : "The phone paused the mic. Press MIC to carry on"); } });
  const tryJoin = async pinVal => {
    const r = await post("join", pinVal ? (hashPin && pinVal === hashPin ? { callPin:pinVal } : { pin:pinVal }) : {});
    if(r.s === 200 && r.j && typeof r.j.id === "string"){ M.id = r.j.id; M.slot = r.j.slot | 0; M.pin = pinVal || ""; pinWrap.hidden = true; ui(); clock(); pollVote(); return; }
    if(r.s === 403){ pinWrap.hidden = false; slot.textContent = "PIN required"; say(pinVal ? "Wrong PIN - check the PIN on the screen." : "Enter the PIN on the PC screen."); pinIn.focus(); return; }
    if(r.s === 429){
      if(r.j?.error === "room full"){ say("This room is full (four phones)."); slot.textContent = "Room full"; }
      else { pinWrap.hidden = false; say("Too many wrong PIN attempts - wait 60s."); }
      return;
    }
    gone();
  };
  pinBtn.onclick = () => { if(!M.closed) tryJoin(pinIn.value.trim()); };
  pinIn.onkeydown = e => { if(e.key === "Enter"){ e.preventDefault(); pinBtn.click(); } };
  ui(); say("Joining the PC's room…");
  (async () => { await clock(); if(!M.closed) await tryJoin(M.pin); })();
}
