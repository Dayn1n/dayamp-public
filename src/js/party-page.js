"use strict";
/* DayAmp phone party guest controller (#party=<code>): PIN-authenticated buzzer,
 * Songless text guesses, and Trivia A/B/C/D choices. Never loads desktop scripts
 * and never accesses host playback or secrets.
 */
const PARTY_PAGE = /^#party=[A-Za-z0-9_-]{20,40}$/.test(location.hash);
const PHOTO_PAGE = /^#photo=[A-Za-z0-9_-]{20,40}$/.test(location.hash);
const OVERLAY_PAGE = /^#overlay=discord(?:[?&].*)?$/i.test(location.hash);
if(PARTY_PAGE){
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => partyPage(location.hash.slice(7)));
  else partyPage(location.hash.slice(7));
} else if(PHOTO_PAGE){
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => photoUploadPage(location.hash.slice(7)));
  else photoUploadPage(location.hash.slice(7));
} else if(OVERLAY_PAGE){
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => discordOverlayPage());
  else discordOverlayPage();
}

function partyPage(code){
  const P = window.partyState = { code, id:null, name:"", closed:false, party:null, buzzed:false, rank:0, delta:0, answered:false, roundKey:"", lastChoice:-1, resync:null };
  document.title = "DayAmp Party";
  document.body.className = "partypage";
  document.body.replaceChildren();

  const css = document.createElement("style");
  css.textContent = `[hidden]{display:none!important}
    body.partypage{margin:0;background:#080b14;color:#e6eeff;font:15px/1.4 "Segoe UI",Tahoma,sans-serif;display:flex;flex-direction:column;align-items:center;min-height:100vh;padding:14px 12px;box-sizing:border-box}
    .pp_card{width:min(420px,100%);background:#101626;border:1px solid #2b385a;border-radius:8px;padding:14px;box-sizing:border-box;box-shadow:0 8px 26px rgba(0,0,0,.5)}
    .pp_h{font:bold 13px monospace;letter-spacing:.18em;color:#5ef2ff;text-align:center;margin-bottom:10px}
    .pp_card input{width:100%;box-sizing:border-box;padding:10px;margin:6px 0 10px;font:16px Consolas,monospace;background:#070a12;color:#fff;border:1px solid #35476e;border-radius:5px}
    .pp_btn{width:100%;padding:12px;font:bold 16px Tahoma,sans-serif;background:#1d4ed8;color:#fff;border:0;border-radius:6px;cursor:pointer;touch-action:manipulation}
    .pp_btn:disabled{opacity:.45;cursor:default}
    .pp_err{color:#ff6b7a;font-size:13px;min-height:18px;margin-top:8px;text-align:center}
    .pp_buzz{width:100%;height:124px;margin:10px 0;font:bold 26px Tahoma,sans-serif;letter-spacing:.08em;color:#fff;background:radial-gradient(circle at 50% 35%,#ff5a6e,#a81224);border:3px solid #ff9aa6;border-radius:14px;cursor:pointer;touch-action:manipulation;box-shadow:0 0 22px rgba(255,70,95,.45)}
    .pp_buzz:disabled{background:#1b2236;border-color:#344162;color:#7e8bb0;box-shadow:none;cursor:default}
    .pp_grid{display:grid;grid-template-columns:1fr;gap:8px;margin:8px 0}
    .pp_grid.pp_grid_dc{grid-template-columns:1fr 1fr;gap:7px}
    .pp_status{padding:7px 10px;border-radius:6px;margin:6px 0;text-align:center;font:bold 12px/1.25 Consolas,monospace;letter-spacing:.08em;background:#13203d;border:1px solid #355084;color:#8ad8ff}
    .pp_status.turn{background:#123d2a;border-color:#44e593;color:#8dffbf}
    .pp_status.duel{background:#3d1a38;border-color:#ff78d6;color:#ffc4ee}
    .pp_status.cut{background:#3c1722;border-color:#ff6b7a;color:#ffb4be}
    .pp_status.save{background:#123828;border-color:#44e593;color:#9effc9}
    .pp_opt{padding:11px 12px;text-align:left;font:bold 14px Tahoma,sans-serif;background:#19233c;color:#eaf2ff;border:1px solid #3a4c78;border-radius:6px;cursor:pointer;touch-action:manipulation;word-break:break-word}
    .pp_opt.pick{background:#1c6b4a;border-color:#5ef2a8}
    .pp_opt.cut{background:#111522;border-color:#3a2330;color:#837a8e;text-decoration:line-through;opacity:.48}
    .pp_opt.duel_opt{padding:14px 12px;text-align:center;font-size:15px}
    .pp_opt:disabled{opacity:.7;cursor:default}
    .pp_opt.cut:disabled{opacity:.45}
    .pp_box{background:#090d18;border:1px solid #243050;border-radius:6px;padding:9px 11px;margin:8px 0;font-size:14px}
    .pp_row{display:flex;gap:6px;align-items:center}
    .pp_row input{margin:0;flex:1}
    .pp_row button{padding:10px 14px;font:bold 14px Tahoma,sans-serif;background:#167a58;color:#fff;border:0;border-radius:5px;cursor:pointer}
    .pp_sub{font-size:12px;color:#9eb4dc;text-align:center;margin:-4px 0 8px}
    button:focus-visible,input:focus-visible{outline:2px solid #5ef2ff;outline-offset:2px}
    .pp_hint{font-size:11px;color:#8ea6d8;text-align:center;margin-top:6px;opacity:.88}
    .pp_voice_bar{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:8px;padding:7px 10px;border-radius:7px;background:rgba(88,101,242,.12);border:1px solid rgba(88,101,242,.42)}
    .pp_voice_meta{font-size:11px;color:#b8c6ff;line-height:1.3}
    .pp_voice_btn{padding:7px 11px;border-radius:6px;border:1px solid #5865f2;background:#1a2142;color:#dbe2ff;font:bold 12px Tahoma,sans-serif;cursor:pointer;white-space:nowrap}
    .pp_voice_btn.live{background:#1d7a46;border-color:#23a55a;color:#fff;box-shadow:0 0 12px rgba(35,165,90,.45)}
    .pp_voice_btn.talking{background:#23a55a;border-color:#8dffbf;color:#052613}
    @media (max-height:500px) and (min-width:540px){
      body.partypage{padding:8px max(12px,env(safe-area-inset-right,0px)) max(10px,env(safe-area-inset-bottom,0px)) max(12px,env(safe-area-inset-left,0px))}
      .pp_card{width:min(680px,100%);padding:10px 12px}
      .pp_h{margin-bottom:6px;font-size:12px}
      .pp_box{padding:6px 9px;margin:5px 0;font-size:13px}
      .pp_buzz{height:76px;font-size:22px;margin:6px 0}
      .pp_grid{grid-template-columns:1fr 1fr;gap:6px;margin:6px 0}
      .pp_opt{padding:8px 10px;font-size:13px}
    }`;
  document.head.append(css);

  const card = document.createElement("div"); card.className = "pp_card";
  const hdr = document.createElement("div"); hdr.className = "pp_h"; hdr.textContent = "DAYAMP · PARTY CONTROLLER";
  const subHdr = document.createElement("div"); subHdr.className = "pp_sub"; subHdr.textContent = "Buzz in fast, pick options, or vote from your phone";
  card.append(hdr, subHdr);

  const joinBox = document.createElement("div"); joinBox.id = "pp_join_box";
  const nameIn = Object.assign(document.createElement("input"), { id:"pp_name", placeholder:"Your name", maxLength:24, autocomplete:"off" });
  const pinIn = Object.assign(document.createElement("input"), { id:"pp_pin", placeholder:"4-digit PIN (check screen)", maxLength:6, inputMode:"numeric", autocomplete:"off" });
  const joinBtn = Object.assign(document.createElement("button"), { id:"pp_join", className:"pp_btn", textContent:"Join Party Room" });
  const errEl = Object.assign(document.createElement("div"), { id:"pp_err", className:"pp_err" });
  joinBox.append(nameIn, pinIn, joinBtn, errEl);

  const ctrlBox = document.createElement("div"); ctrlBox.id = "pp_ctrl"; ctrlBox.hidden = true;
  const whoEl = Object.assign(document.createElement("div"), { id:"pp_who", className:"pp_box" });
  const promptEl = Object.assign(document.createElement("div"), { id:"pp_prompt", className:"pp_box" });
  const statusEl = Object.assign(document.createElement("div"), { id:"pp_status", className:"pp_status" }); statusEl.hidden = true;
  const revEl = Object.assign(document.createElement("div"), { id:"pp_reveal", className:"pp_box" }); revEl.hidden = true;
  const buzzBtn = Object.assign(document.createElement("button"), { id:"pp_buzz", className:"pp_buzz", textContent:"WAIT FOR ROUND..." });
  buzzBtn.disabled = true;
  const guessWrap = document.createElement("div"); guessWrap.id = "pp_guess_wrap"; guessWrap.className = "pp_row";
  const guessIn = Object.assign(document.createElement("input"), { id:"pp_guess", placeholder:"Type song guess...", maxLength:100, autocomplete:"off" });
  const sendBtn = Object.assign(document.createElement("button"), { id:"pp_send", textContent:"Send" });
  guessWrap.append(guessIn, sendBtn);
  const choicesEl = document.createElement("div"); choicesEl.id = "pp_choices"; choicesEl.className = "pp_grid";
  const scoresEl = Object.assign(document.createElement("div"), { id:"pp_scores", className:"pp_box" });
  const voiceBar = document.createElement("div"); voiceBar.className = "pp_voice_bar";
  const voiceMeta = document.createElement("span"); voiceMeta.className = "pp_voice_meta";
  voiceMeta.textContent = "Discord Voice Ring (local mic meter only — no audio sent)";
  const voiceBtn = Object.assign(document.createElement("button"), { id:"pp_voice", type:"button", className:"pp_voice_btn", textContent:"Voice Ring: OFF" });
  voiceBar.append(voiceMeta, voiceBtn);
  const keysHint = Object.assign(document.createElement("div"), { id:"pp_keys_hint", className:"pp_hint", textContent:"Desktop shortcuts: Space = Buzz, 1-4 = Choices A-D" });
  ctrlBox.append(whoEl, promptEl, statusEl, revEl, buzzBtn, guessWrap, choicesEl, scoresEl, voiceBar, keysHint);

  card.append(joinBox, ctrlBox);
  document.body.append(card);

  let pollT = 0, busy = false;
  const post = async (what, body, keep) => {
    try{
      const r = await fetch("/api/room/" + code + "/" + what, {
        method:"POST",
        headers:{ "X-DayAmp":"1", "Content-Type":"application/json" },
        body:JSON.stringify(body || {}),
        keepalive:!!keep
      });
      return { s:r.status, j:await r.json().catch(() => null) };
    }catch{ return { s:0, j:null }; }
  };

  const PG_NAMES = { jeopardy:"DAYPARDY!", whoseline:"DAY'S LINE", songless:"DAYLESS", trivia:"DAYTRIVIA", singvote:"SING VOTE", daycut:"DAYCUT!" };
  const paintParty = () => {
    const pt = P.party || {};
    const gameLabel = pt.game ? (Object.hasOwn(PG_NAMES, pt.game) ? PG_NAMES[pt.game] : String(pt.game).toUpperCase()) : "LOBBY";
    whoEl.textContent = P.closed ? "Room closed by host" : `${P.name || "Player"} · ${gameLabel}${pt.round ? " · R" + pt.round : ""}`;
    promptEl.textContent = P.closed ? "Ask the host for a new QR code." : (pt.prompt || "Connected! Waiting for the host to start the round...");
    revEl.hidden = !pt.reveal;
    if(pt.reveal) revEl.textContent = pt.reveal;

    const isVote = pt.game === "singvote";
    const isWL = pt.game === "whoseline";
    const isDaycut = pt.game === "daycut";
    const rKey = `${pt.game || ""}|${pt.round || 0}|${pt.phase || ""}|${pt.activeTurn || ""}|${pt.voteMode || ""}`;
    if(pt.phase === "open" && rKey !== P.roundKey){
      P.roundKey = rKey; P.buzzed = false; P.rank = 0; P.delta = 0; P.answered = false; P.lastChoice = -1;
      guessIn.value = "";
    } else if(pt.phase !== "open"){
      P.roundKey = rKey;
    }

    const disabledSet = new Set(Array.isArray(pt.disabledChoices) ? pt.disabledChoices : []);
    if(isDaycut && disabledSet.has(P.lastChoice)){
      P.lastChoice = -1;
      if(pt.allowRevote) P.answered = false;
    }
    const hasTurnGate = isDaycut && !!pt.activeTurn;
    const myTurn = !hasTurnGate || pt.activeTurn === P.name;

    statusEl.hidden = (!isDaycut && !isWL) || P.closed;
    if(isWL && !P.closed){
      statusEl.className = "pp_status";
      statusEl.textContent = P.hatSent > 0
        ? `AUDIENCE PHONE · ${P.hatSent} topic${P.hatSent === 1 ? "" : "s"} dropped in the Hat!`
        : "AUDIENCE PHONE · Drop Hat ideas anytime or Buzz In!";
    }else if(isDaycut && !P.closed){
      statusEl.className = "pp_status";
      if(pt.phase === "reveal"){
        statusEl.textContent = "VOTES REVEALED!";
      }else if(hasTurnGate){
        if(myTurn){
          statusEl.textContent = "YOUR TURN TO CUT!";
          statusEl.classList.add("turn");
        }else{
          statusEl.textContent = `WAITING FOR ${String(pt.activeTurn).toUpperCase()}...`;
        }
      }else if(pt.voteMode === "duel"){
        statusEl.textContent = "DEATHMATCH: KEEP ONE";
        statusEl.classList.add("duel");
      }else if(pt.voteMode === "save"){
        statusEl.textContent = "SECRET SAVE VOTE";
        statusEl.classList.add("save");
      }else if(pt.voteMode === "cut"){
        statusEl.textContent = "VOTE TO CUT 1";
        statusEl.classList.add("cut");
      }else{
        statusEl.textContent = pt.phase === "open" ? "PICK A TRACK" : "WAIT FOR HOST...";
      }
    }

    buzzBtn.hidden = isVote || isDaycut;
    const canBuzz = !isVote && !isDaycut && !P.closed && pt.phase === "open" && !P.buzzed && !pt.winner;
    buzzBtn.disabled = !canBuzz;
    if(P.closed) buzzBtn.textContent = "ROOM CLOSED";
    else if(P.buzzed) buzzBtn.textContent = P.rank === 1 ? "FIRST! (#1)" : `BUZZED #${P.rank} (+${Math.round(P.delta)}ms)`;
    else if(pt.phase === "open" && pt.winner) buzzBtn.textContent = `${pt.winner} BUZZED!`;
    else if(pt.phase === "open") buzzBtn.textContent = "BUZZ IN!";
    else buzzBtn.textContent = pt.phase === "reveal" ? "ROUND COMPLETE" : "WAIT FOR HOST...";

    const hasChoices = Array.isArray(pt.choices) && pt.choices.length > 0;
    guessIn.placeholder = isWL ? "Suggest a topic/prompt for the Hat..." : "Type song guess...";
    guessWrap.hidden = P.closed || hasChoices || pt.phase !== "open" || isVote || isDaycut;
    sendBtn.disabled = P.closed || (!isWL && P.answered);

    choicesEl.className = "pp_grid" + (isDaycut ? " pp_grid_dc" : "");
    choicesEl.replaceChildren();
    if(hasChoices){
      const canRevote = !!(isDaycut && pt.allowRevote);
      pt.choices.forEach((lbl, idx) => {
        const isCut = isDaycut && disabledSet.has(idx);
        const isDuel = isDaycut && pt.voteMode === "duel";
        const b = document.createElement("button");
        b.dataset.idx = String(idx);
        b.className = "pp_opt" + (isDuel ? " duel_opt" : "") + (isCut ? " cut" : "") + (!isCut && P.lastChoice === idx ? " pick" : "");
        const prefix = isVote ? "★ " : (isDaycut ? (isDuel ? (["A", "B"][idx] || String(idx + 1)) + ". " : (idx + 1) + ". ") : ((["A", "B", "C", "D"][idx] || String(idx + 1)) + ". "));
        b.textContent = prefix + lbl + (isCut ? " [CUT]" : "");
        b.disabled = P.closed || pt.phase !== "open" || isCut || !myTurn || (!canRevote && P.answered);
        b.onclick = async () => {
          if(busy || P.closed || isCut || !myTurn || (!canRevote && P.answered)) return;
          busy = true;
          const r = await post("answer", { id:P.id, choice:idx });
          busy = false;
          if(r.s === 200){ P.answered = true; P.lastChoice = idx; paintParty(); }
          else if(r.s === 404) closeRoom();
          else sync();
        };
        choicesEl.append(b);
      });
    }

    keysHint.textContent = isDaycut
      ? (pt.voteMode === "duel" ? "Desktop shortcuts: 1/A or 2/B = Vote" : "Desktop shortcuts: 1-9, 0 = Cut / Vote option")
      : isWL
      ? "DayCarey says: Drop ideas for Hoedown or Scenes From a Hat anytime — points don't matter!"
      : "Desktop shortcuts: Space = Buzz, 1-4 = Choices A-D";

    const sc = Object.entries(pt.scores || {}).sort((a, b) => b[1] - a[1]);
    scoresEl.textContent = sc.length ? "Scores: " + sc.slice(0, 6).map(([n, v]) => `${n} ${v}`).join(" · ") : "Scores will appear once points are scored.";
  };

  const closeRoom = () => {
    P.closed = true;
    clearInterval(pollT); pollT = 0;
    paintParty();
  };

  const sync = async () => {
    if(!P.id || P.closed) return;
    try{
      const r = await fetch("/api/room/" + code + "/guest-state?id=" + encodeURIComponent(P.id), { cache:"no-store" });
      if(r.status === 404){ closeRoom(); return; }
      if(!r.ok) return;
      const j = await r.json().catch(() => null);
      if(j && j.party){
        if(j.name) P.name = j.name;
        P.party = j.party;
        paintParty();
      }
    }catch{}
  };
  P.resync = sync;

  joinBtn.onclick = async () => {
    if(busy) return;
    errEl.textContent = "";
    busy = true; joinBtn.disabled = true;
    const r = await post("join", { name:nameIn.value.trim(), pin:pinIn.value.trim() });
    busy = false; joinBtn.disabled = false;
    if(r.s === 200 && r.j && typeof r.j.id === "string"){
      P.id = r.j.id; P.name = r.j.name || nameIn.value.trim() || "Player";
      joinBox.hidden = true; ctrlBox.hidden = false;
      paintParty();
      sync();
      clearInterval(pollT);
      pollT = setInterval(sync, 450);
      return;
    }
    errEl.textContent = r.s === 403 ? "Wrong PIN - check the 4-digit PIN on the screen."
      : r.s === 429 ? (r.j?.error === "room full" ? "Party room is full." : "Too many wrong PIN attempts - wait 60s.")
      : r.s === 404 ? "Room not found or closed."
      : "Could not join right now.";
  };

  buzzBtn.onclick = async () => {
    if(busy || P.buzzed || P.closed || !P.id) return;
    busy = true;
    const r = await post("buzz", { id:P.id });
    busy = false;
    if(r.s === 200 && r.j){
      P.buzzed = true; P.rank = r.j.rank | 0; P.delta = Number(r.j.delta_ms) || 0;
      paintParty();
    } else if(r.s === 404){ closeRoom(); }
    else sync();
  };

  sendBtn.onclick = async () => {
    const isWL = P.party?.game === "whoseline";
    const txt = guessIn.value.trim();
    if(!txt || busy || (!isWL && P.answered) || P.closed || !P.id) return;
    busy = true;
    const r = await post("answer", { id:P.id, text:txt });
    busy = false;
    if(r.s === 200){
      guessIn.value = "";
      if(isWL){
        P.hatSent = (P.hatSent | 0) + 1;
        sendBtn.textContent = "In Hat!";
        setTimeout(() => { if(sendBtn) sendBtn.textContent = "Send"; }, 900);
      } else {
        P.answered = true;
      }
      paintParty();
    }
    else if(r.s === 404) closeRoom();
  };
  guessIn.onkeydown = e => { if(e.key === "Enter"){ e.preventDefault(); sendBtn.click(); } };

  document.addEventListener("keydown", e => {
    if(ctrlBox.hidden || P.closed || !P.id) return;
    if(e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    const tg = e.target?.tagName;
    if(tg === "INPUT" || tg === "TEXTAREA" || tg === "SELECT" || e.target?.isContentEditable) return;
    if(e.code === "Space"){
      if(!buzzBtn.hidden && !buzzBtn.disabled){ e.preventDefault(); buzzBtn.click(); }
      return;
    }
    const km = P.party?.game === "daycut"
      ? { "1":0, "2":1, "3":2, "4":3, "5":4, "6":5, "7":6, "8":7, "9":8, "0":9, a:0, b:1 }
      : { "1":0, "2":1, "3":2, "4":3, a:0, b:1, c:2, d:3 };
    const idx = km[String(e.key || "").toLowerCase()];
    if(idx !== undefined && !choicesEl.hidden){
      const btn = choicesEl.children[idx];
      if(btn && !btn.disabled){ e.preventDefault(); btn.click(); }
    }
  });

  let voiceOn = false, voiceStream = null, voiceCtx = null, voiceTimer = 0, voiceSpeaking = false;
  const stopVoiceRing = (sendOff = true) => {
    voiceOn = false;
    clearInterval(voiceTimer); voiceTimer = 0;
    if(voiceStream){ try{ voiceStream.getTracks().forEach(t => t.stop()); }catch{} voiceStream = null; }
    if(voiceCtx){ try{ voiceCtx.close?.(); }catch{} voiceCtx = null; }
    const wasTalking = voiceSpeaking;
    voiceSpeaking = false;
    voiceBtn.className = "pp_voice_btn";
    voiceBtn.textContent = "Voice Ring: OFF";
    if(sendOff && wasTalking && P.id && !P.closed) post("speak", { id:P.id, speaking:false, muted:false }, true);
  };
  voiceBtn.onclick = async () => {
    if(voiceOn){ stopVoiceRing(true); return; }
    if(!P.id || P.closed) return;
    if(!navigator.mediaDevices?.getUserMedia){
      voiceMeta.textContent = "Mic meter needs HTTPS or localhost.";
      return;
    }
    try{
      const stream = await navigator.mediaDevices.getUserMedia({ audio:true, video:false });
      const Ctx = window.AudioContext || window.webkitAudioContext;
      const ctx = new Ctx();
      const src = ctx.createMediaStreamSource(stream);
      const an = ctx.createAnalyser();
      an.fftSize = 256;
      src.connect(an);
      const buf = new Uint8Array(an.fftSize);
      voiceStream = stream; voiceCtx = ctx; voiceOn = true;
      voiceBtn.className = "pp_voice_btn live";
      voiceBtn.textContent = "Voice Ring: LIVE";
      voiceMeta.textContent = "Green ring lights up on the big screen when you talk!";
      let lastSentAt = 0;
      voiceTimer = setInterval(() => {
        if(!voiceOn || P.closed || !P.id){ stopVoiceRing(false); return; }
        an.getByteTimeDomainData(buf);
        let sum = 0;
        for(let i = 0; i < buf.length; i++){ const d = (buf[i] - 128) / 128; sum += d * d; }
        const talking = Math.sqrt(sum / buf.length) > 0.04;
        const now = Date.now();
        if(talking !== voiceSpeaking || (talking && now - lastSentAt > 1800)){
          voiceSpeaking = talking;
          lastSentAt = now;
          voiceBtn.className = talking ? "pp_voice_btn live talking" : "pp_voice_btn live";
          voiceBtn.textContent = talking ? "TALKING ●" : "Voice Ring: LIVE";
          post("speak", { id:P.id, speaking:talking, muted:false });
        }
      }, 140);
    }catch{
      voiceMeta.textContent = "Mic permission blocked — allow mic for live green ring.";
    }
  };

  addEventListener("pagehide", e => {
    clearInterval(pollT); pollT = 0;
    stopVoiceRing(true);
    if(!e.persisted && P.id && !P.closed) post("leave", { id:P.id }, true);
  });
}

function photoUploadPage(code){
  const P = window.photoDropState = { code, id:null, name:"", closed:false, sent:0, total:0 };
  document.title = "DayAmp · Scrapbook Photo Drop";
  document.body.className = "partypage photopage";
  document.body.replaceChildren();

  const css = document.createElement("style");
  css.textContent = `[hidden]{display:none!important}
    body.photopage{margin:0;background:#080b14;color:#e6eeff;font:15px/1.4 "Segoe UI",Tahoma,sans-serif;display:flex;flex-direction:column;align-items:center;min-height:100vh;padding:14px 12px;box-sizing:border-box}
    .phg_card{width:min(420px,100%);background:#101626;border:1px solid #2b385a;border-radius:10px;padding:15px;box-sizing:border-box;box-shadow:0 8px 26px rgba(0,0,0,.5)}
    .phg_h{font:bold 13px Consolas,monospace;letter-spacing:.14em;color:#5ef2ff;text-align:center;margin-bottom:10px}
    .phg_card input{width:100%;box-sizing:border-box;padding:10px;margin:6px 0 10px;font:16px Consolas,monospace;background:#070a12;color:#fff;border:1px solid #35476e;border-radius:6px}
    .phg_btn{width:100%;padding:12px;font:bold 16px "Segoe UI",Tahoma,sans-serif;background:#1d4ed8;color:#fff;border:0;border-radius:8px;cursor:pointer;touch-action:manipulation}
    .phg_btn:disabled{opacity:.45;cursor:default}
    .phg_pick{background:linear-gradient(135deg,#0ea5e9,#2563eb);margin:6px 0}
    .phg_leave{background:#334155;margin-top:8px;padding:9px;font-size:13px}
    .phg_err{color:#ff6b7a;font-size:13px;min-height:18px;margin-top:8px;text-align:center}
    .phg_box{background:#090d18;border:1px solid #243050;border-radius:7px;padding:9px 11px;margin:8px 0;font-size:13.5px}
    .phg_stat{font:12.5px Consolas,monospace;color:#7affd4;min-height:18px;margin-top:6px;text-align:center}
    .phg_sent{list-style:none;margin:8px 0 0;padding:0;display:flex;flex-direction:column;gap:5px;max-height:180px;overflow:auto}
    .phg_sent li{display:flex;justify-content:space-between;gap:8px;padding:6px 9px;border-radius:6px;background:#0b1222;border:1px solid #24355a;font:12px Consolas,monospace;color:#dbeafe}
    .phg_sub{font-size:12px;color:#9eb4dc;text-align:center;margin:-4px 0 8px}
    button:focus-visible,input:focus-visible{outline:2px solid #5ef2ff;outline-offset:2px}
    .phg_hint{font-size:11.5px;color:#8ea6d8;text-align:center;margin-top:6px}`;
  document.head.append(css);

  const card = document.createElement("div"); card.className = "phg_card";
  const hdr = document.createElement("div"); hdr.className = "phg_h"; hdr.textContent = "DAYAMP · SCRAPBOOK PHOTO DROP";
  const subHdr = document.createElement("div"); subHdr.className = "phg_sub"; subHdr.textContent = "Send photos, GIFs, or short clips straight to the host's screen";
  card.append(hdr, subHdr);

  const joinBox = document.createElement("div"); joinBox.id = "phg_join_box";
  const nameIn = Object.assign(document.createElement("input"), { id:"phg_name", placeholder:"Your name (optional)", maxLength:24, autocomplete:"off" });
  const pinIn = Object.assign(document.createElement("input"), { id:"phg_pin", placeholder:"4-digit PIN (check screen)", maxLength:6, inputMode:"numeric", autocomplete:"off" });
  const joinBtn = Object.assign(document.createElement("button"), { id:"phg_join", className:"phg_btn", textContent:"Connect to Scrapbook" });
  const errEl = Object.assign(document.createElement("div"), { id:"phg_err", className:"phg_err" });
  joinBox.append(nameIn, pinIn, joinBtn, errEl);

  const upBox = document.createElement("div"); upBox.id = "phg_upload_box"; upBox.hidden = true;
  const whoEl = Object.assign(document.createElement("div"), { id:"phg_who", className:"phg_box" });
  const capIn = Object.assign(document.createElement("input"), { id:"phg_cap", placeholder:"Optional caption for your photo/clip...", maxLength:80, autocomplete:"off" });
  const fileIn = Object.assign(document.createElement("input"), { id:"phg_file", type:"file", multiple:true, accept:"image/jpeg,image/png,image/webp,image/gif,image/avif,image/bmp,video/mp4,video/webm,video/quicktime", hidden:true });
  const pickBtn = Object.assign(document.createElement("button"), { id:"phg_pick", className:"phg_btn phg_pick", textContent:"Choose Photos, GIFs or Clips" });
  const statEl = Object.assign(document.createElement("div"), { id:"phg_status", className:"phg_stat", textContent:"Ready for JPEG, PNG, WebP, GIF, AVIF, BMP, MP4, WebM, or MOV (<=5.8 MB)" });
  const sentList = Object.assign(document.createElement("ul"), { id:"phg_sent", className:"phg_sent" });
  const hintEl = Object.assign(document.createElement("div"), { className:"phg_hint", textContent:"Photos, GIFs, and short clips drop straight into the active host Scrapbook (memory-only server)." });
  const leaveBtn = Object.assign(document.createElement("button"), { id:"phg_leave", className:"phg_btn phg_leave", textContent:"Disconnect" });
  upBox.append(whoEl, capIn, fileIn, pickBtn, statEl, sentList, hintEl, leaveBtn);

  card.append(joinBox, upBox);
  document.body.append(card);

  let pollT = 0, busy = false;
  const post = async (what, body, keep) => {
    try{
      const r = await fetch("/api/room/" + code + "/" + what, {
        method:"POST",
        headers:{ "X-DayAmp":"1", "Content-Type":"application/json" },
        body:JSON.stringify(body || {}),
        keepalive:!!keep
      });
      return { s:r.status, j:await r.json().catch(() => null) };
    }catch{ return { s:0, j:null }; }
  };
  const paintWho = () => {
    whoEl.textContent = P.closed ? "Scrapbook drop closed by host" : `${P.name || "Guest"} · Connected · ${P.sent} sent (${P.total} total received)`;
    pickBtn.disabled = P.closed || busy;
    capIn.disabled = P.closed;
    joinBtn.disabled = P.closed || busy;
    leaveBtn.disabled = P.closed;
  };
  const closeRoom = () => {
    P.closed = true;
    clearInterval(pollT); pollT = 0;
    paintWho();
    statEl.textContent = "Room closed by host.";
  };
  const sync = async () => {
    if(!P.id || P.closed) return;
    try{
      const r = await fetch("/api/room/" + code + "/guest-state?id=" + encodeURIComponent(P.id), { cache:"no-store" });
      if(r.status === 404){ closeRoom(); return; }
      if(!r.ok) return;
      const j = await r.json().catch(() => null);
      if(j){
        if(j.name) P.name = j.name;
        if(typeof j.photoCount === "number") P.total = j.photoCount;
        paintWho();
      }
    }catch{}
  };
  const toUploadDataUrl = async file => {
    if(!file || /\.svgz?$/i.test(file.name || "") || /svg/i.test(file.type || "")) return { err:"unsupported" };
    const fType = String(file.type || "").toLowerCase();
    const fName = String(file.name || "");
    const isAnimOrVid = /^image\/gif$/i.test(fType) || /\.gif$/i.test(fName)
      || /^video\/(mp4|webm|quicktime|x-m4v)$/i.test(fType) || /\.(mp4|m4v|webm|mov)$/i.test(fName);
    if(isAnimOrVid){
      if(file.size > 5.8 * 1024 * 1024) return { err:"clip_limit" };
      const dataUrl = await new Promise(res => {
        const rd = new FileReader();
        rd.onload = () => res(typeof rd.result === "string" ? rd.result : null);
        rd.onerror = () => res(null);
        rd.readAsDataURL(file);
      });
      return dataUrl ? { data:dataUrl } : { err:"read" };
    }
    if(file.size <= 4.5 * 1024 * 1024){
      const dataUrl = await new Promise(res => {
        const rd = new FileReader();
        rd.onload = () => res(typeof rd.result === "string" ? rd.result : null);
        rd.onerror = () => res(null);
        rd.readAsDataURL(file);
      });
      return dataUrl ? { data:dataUrl } : { err:"read" };
    }
    try{
      const bmp = await createImageBitmap(file);
      const maxDim = 2048;
      const sc = Math.min(1, maxDim / Math.max(1, bmp.width, bmp.height));
      const cv = Object.assign(document.createElement("canvas"), { width:Math.max(1, Math.round(bmp.width * sc)), height:Math.max(1, Math.round(bmp.height * sc)) });
      cv.getContext("2d").drawImage(bmp, 0, 0, cv.width, cv.height);
      bmp.close?.();
      return { data:cv.toDataURL("image/jpeg", 0.88) };
    }catch{ return { err:"unsupported" }; }
  };
  const sendFiles = async files => {
    const list = [...(files || [])].slice(0, 12);
    if(!list.length || !P.id || P.closed || busy) return;
    busy = true; paintWho();
    const caption = capIn.value.trim();
    for(let i = 0; i < list.length; i++){
      const f = list[i];
      statEl.textContent = `Sending ${i + 1}/${list.length}: ${f.name || "photo"}...`;
      const prep = await toUploadDataUrl(f);
      if(!prep?.data){
        statEl.textContent = prep?.err === "clip_limit"
          ? `Skipped ${f.name || "clip"} (GIFs & clips over 5.8 MB exceed phone drop cap)`
          : `Skipped ${f.name || "file"} (supported images, GIFs & short clips only)`;
        continue;
      }
      const res = await post("photo", { id:P.id, name:f.name || "photo.jpg", caption, data:prep.data });
      if(res.s === 200 && res.j?.ok){
        P.sent++; P.total++;
        const li = document.createElement("li");
        const nSpan = document.createElement("span"); nSpan.textContent = res.j.name || f.name || "photo";
        const sSpan = document.createElement("span"); sSpan.textContent = Math.max(1, Math.round((res.j.size || 0) / 1024)) + " KB ✓";
        li.append(nSpan, sSpan);
        sentList.prepend(li);
        statEl.textContent = `Sent ${res.j.name || "photo"}!`;
      } else if(res.s === 404){ closeRoom(); break; }
      else {
        statEl.textContent = res.j?.error ? `Error: ${res.j.error}` : `Upload failed (HTTP ${res.s})`;
      }
    }
    busy = false; fileIn.value = "";
    paintWho();
  };
  P.sendFiles = sendFiles;

  joinBtn.onclick = async () => {
    if(busy) return;
    errEl.textContent = "";
    busy = true; joinBtn.disabled = true;
    const r = await post("join", { name:nameIn.value.trim(), pin:pinIn.value.trim() });
    busy = false; joinBtn.disabled = false;
    if(r.s === 200 && r.j && typeof r.j.id === "string"){
      P.id = r.j.id; P.name = r.j.name || nameIn.value.trim() || "Guest";
      joinBox.hidden = true; upBox.hidden = false;
      paintWho(); sync();
      clearInterval(pollT);
      pollT = setInterval(sync, 4000);
      return;
    }
    errEl.textContent = r.s === 403 ? "Wrong PIN - check the 4-digit PIN on the screen."
      : r.s === 429 ? (r.j?.error === "room full" ? "Photo drop room is full." : "Too many wrong PIN attempts - wait 60s.")
      : r.s === 404 ? "Room not found or closed."
      : "Could not join right now.";
  };
  pickBtn.onclick = () => { if(!busy && !P.closed) fileIn.click(); };
  fileIn.onchange = () => { if(fileIn.files?.length) sendFiles(fileIn.files); };
  leaveBtn.onclick = async () => {
    if(P.id && !P.closed) await post("leave", { id:P.id });
    closeRoom();
  };
  addEventListener("pagehide", e => {
    clearInterval(pollT); pollT = 0;
    if(!e.persisted && P.id && !P.closed) post("leave", { id:P.id }, true);
  });
}

function discordOverlayPage(){
  document.title = "DayAmp · Discord Voice Overlay";
  document.documentElement.style.background = "transparent";
  document.body.className = "overlaypage";
  document.body.replaceChildren();

  const css = document.createElement("style");
  css.textContent = `html,body.overlaypage{margin:0;padding:0;background:transparent!important;color:#f4f7ff;font:13px/1.3 "Segoe UI",Tahoma,sans-serif;overflow:hidden}
    .ov_wrap{display:flex;flex-direction:column;gap:8px;padding:12px 16px;box-sizing:border-box;max-width:100%}
    .ov_bar{display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:10px 14px;border-radius:14px;background:rgba(14,18,32,.84);border:1px solid rgba(114,137,218,.48);backdrop-filter:blur(12px);box-shadow:0 12px 30px rgba(0,0,0,.45)}
    .ov_brand{display:flex;align-items:center;gap:7px;padding:5px 10px;border-radius:999px;background:rgba(88,101,242,.24);border:1px solid rgba(114,137,218,.55);font:bold 11px/1 Consolas,monospace;letter-spacing:.08em;color:#d6dcff;text-transform:uppercase;white-space:nowrap}
    .ov_dot{width:8px;height:8px;border-radius:50%;background:#6b7699;display:inline-block}
    .ov_dot.live{background:#23a55a;box-shadow:0 0 10px #23a55a}
    .ov_rail{display:flex;align-items:center;gap:10px;flex-wrap:wrap;flex:1;min-width:0}
    .ov_orb{display:inline-flex;align-items:center;gap:8px;padding:4px 10px 4px 5px;border-radius:999px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12);transition:transform .14s ease,border-color .14s ease,box-shadow .14s ease}
    .ov_orb.speaking{border-color:#23a55a;background:rgba(35,165,90,.16);box-shadow:0 0 14px rgba(35,165,90,.35)}
    .ov_orb.up{border-color:#ffd166;background:rgba(255,209,102,.16);box-shadow:0 0 16px rgba(255,209,102,.32);transform:translateY(-1px)}
    .ov_orb.buzzed{border-color:#ff5c77;background:rgba(255,92,119,.2);box-shadow:0 0 16px rgba(255,92,119,.4)}
    .ov_orb.next{border-color:#7289da}
    .ov_av{width:34px;height:34px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font:bold 12px/1 "Segoe UI",Tahoma,sans-serif;color:#fff;position:relative;box-shadow:0 0 0 2px rgba(255,255,255,.18);overflow:hidden;flex:0 0 auto}
    .ov_av img{width:100%;height:100%;object-fit:cover;display:block}
    .ov_orb.speaking .ov_av{box-shadow:0 0 0 3px #23a55a,0 0 14px rgba(35,165,90,.75)}
    .ov_orb.up .ov_av{box-shadow:0 0 0 3px #ffd166,0 0 14px rgba(255,209,102,.55)}
    .ov_orb.speaking.up .ov_av{box-shadow:0 0 0 3px #23a55a,0 0 0 5px #ffd166}
    .ov_orb.buzzed .ov_av{box-shadow:0 0 0 3px #ff5c77,0 0 16px rgba(255,92,119,.75)}
    .ov_meta{display:flex;flex-direction:column;gap:2px;min-width:0}
    .ov_name{font:bold 13px/1.1 "Segoe UI",Tahoma,sans-serif;color:#f5f8ff;white-space:nowrap}
    .ov_role{font:bold 9.5px/1 Consolas,monospace;letter-spacing:.07em;text-transform:uppercase;font-style:normal;color:#ffd166}
    .ov_role.talk{color:#4ee68b}
    .ov_orb.buzzed .ov_role{color:#ff8fa3}
    .ov_orb.next .ov_role{color:#b7c4ff}
    .ov_spot{display:flex;flex-direction:column;align-items:flex-end;gap:2px;margin-left:auto;max-width:340px}
    .ov_game{font:bold 11px/1.15 Consolas,monospace;letter-spacing:.08em;text-transform:uppercase;color:#ffd166}
    .ov_topic{font:600 12px/1.2 "Segoe UI",Tahoma,sans-serif;color:#d6e0fa;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:340px}`;
  document.head.append(css);

  const wrap = document.createElement("div"); wrap.className = "ov_wrap";
  const bar = document.createElement("div"); bar.id = "ov_bar"; bar.className = "ov_bar";
  wrap.append(bar);
  document.body.append(wrap);

  const pal = ["#5865f2", "#db2777", "#d97706", "#15803d", "#dc2626", "#0284c7", "#7c3aed", "#0f766e"];
  const avColor = n => { let h = 0; const s = String(n || "P"); for(let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return pal[h % pal.length]; };
  const avInit = n => { const p = String(n || "P").trim().split(/\s+/).filter(Boolean); return p.length >= 2 ? (p[0][0] + p[1][0]).toUpperCase() : String(n || "P").trim().slice(0, 2).toUpperCase(); };
  const matchRole = (name, sp) => {
    const k = String(name || "").trim().toLowerCase();
    if(!k || !sp) return null;
    if(sp.buzzed && sp.buzzed.trim().toLowerCase() === k) return { cls:"buzzed", label:"BUZZED IN" };
    if(sp.picking && sp.picking.trim().toLowerCase() === k) return { cls:"up", label:sp.role || "PICKING" };
    if(sp.up && sp.up.trim().toLowerCase() === k) return { cls:"up", label:sp.role || "UP NOW" };
    if(sp.next && sp.next.trim().toLowerCase() === k) return { cls:"next", label:"NEXT" };
    return null;
  };

  const render = st => {
    bar.replaceChildren();
    const members = Array.isArray(st?.members) ? st.members : [];
    const sp = st?.spotlight || {};
    const anyTalk = members.some(m => m.speaking);

    const brand = document.createElement("div"); brand.className = "ov_brand";
    const dot = document.createElement("i"); dot.className = "ov_dot" + (anyTalk ? " live" : "");
    const bt = document.createElement("span"); bt.textContent = st?.channel || "Discord Voice";
    brand.append(dot, bt);

    const rail = document.createElement("div"); rail.className = "ov_rail";
    if(!members.length){
      const empty = document.createElement("span");
      empty.style.cssText = "font-size:12px;color:#aebce6";
      empty.textContent = "Waiting for DayAmp Party Game (toggle Discord Overlay in any game)...";
      rail.append(empty);
    } else {
      members.forEach(m => {
        const role = matchRole(m.name, sp);
        const orb = document.createElement("div");
        orb.className = "ov_orb" + (m.speaking ? " speaking" : "") + (role ? " " + role.cls : "");
        const av = document.createElement("span"); av.className = "ov_av";
        if(m.avatar && /^https:\/\/cdn\.discordapp\.com\//.test(m.avatar)){
          const img = document.createElement("img"); img.src = m.avatar; img.alt = m.name; av.append(img);
        } else {
          av.style.background = avColor(m.name);
          av.textContent = avInit(m.name);
        }
        const meta = document.createElement("span"); meta.className = "ov_meta";
        const nm = document.createElement("span"); nm.className = "ov_name"; nm.textContent = m.name;
        meta.append(nm);
        if(role){
          const rl = document.createElement("em"); rl.className = "ov_role"; rl.textContent = role.label; meta.append(rl);
        } else if(m.speaking){
          const rl = document.createElement("em"); rl.className = "ov_role talk"; rl.textContent = "TALKING"; meta.append(rl);
        }
        orb.append(av, meta);
        rail.append(orb);
      });
    }

    const spot = document.createElement("div"); spot.className = "ov_spot";
    const gm = document.createElement("div"); gm.className = "ov_game";
    const focus = sp.buzzed || sp.picking || sp.up;
    gm.textContent = st?.gameTitle || (focus ? `${sp.role || "UP"}: ${focus}` : "DAYAMP PARTY");
    const tp = document.createElement("div"); tp.className = "ov_topic";
    tp.textContent = st?.topic || (sp.next ? `Next up: ${sp.next}` : "");
    spot.append(gm, tp);
    bar.append(brand, rail, spot);
  };

  fetch("/api/discord/state").then(r => r.json()).then(render).catch(() => render({}));
  let es = null, retryT = 0;
  const connect = () => {
    try{ if(es) es.close(); }catch{}
    es = new EventSource("/api/discord/events");
    es.addEventListener("state", ev => {
      try{ render(JSON.parse(ev.data)); }catch{}
    });
    es.onerror = () => {
      try{ es.close(); }catch{}
      clearTimeout(retryT);
      retryT = setTimeout(connect, 2000);
    };
  };
  connect();
  addEventListener("pagehide", () => { clearTimeout(retryT); try{ es?.close(); }catch{} });
}
