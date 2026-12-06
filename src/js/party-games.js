"use strict";
/* DayAmp Party Arena: shared QR + PIN Phone Room Host Bridge, Songless / Heardle
 * Buzz-In (20 procedural WebAudio synth riffs + Local File mode + 4P couch & phone buzzers),
 * and 40-Question Trivia Showdown (including live WebAudio Ear Test rounds).
 */

/* ================= Shared QR + PIN Party Room Host Bridge ================= */
const partyHost = { room:null, onEv:null, tick:0, closing:false };
let twHandoffKeep = false;
function partyHostEl(sel){
  if(typeof $ === "function"){
    const el = $(sel);
    if(el) return el;
  }
  return partyStage.detachedHostRoot?.querySelector?.(sel) || null;
}
function partyHostBox(){ return partyHostEl("#pg_box"); }
function partyTwitchPanelEl(){ return partyHostEl("#tw_host_panel"); }

async function partyHostPost(code, what, body, keep){
  try{
    const opts = {
      method:"POST",
      headers:{ "X-DayAmp":"1", "Content-Type":"application/json" },
      body:JSON.stringify(body || {}),
      keepalive:!!keep
    };
    const r = await (keep ? fetch("/api/room/" + code + "/" + what, opts) : fetchTimed("/api/room/" + code + "/" + what, opts, 8000));
    return { s:r.status, j:await r.json().catch(() => null) };
  }catch{ return { s:0, j:null }; }
}

function partyIsPublicLink(url){
  const m = typeof url === "string" && url.match(/^https:\/\/([^/:?#]+)(?::\d+)?(?:\/|$)/i);
  if(!m) return false;
  const host = m[1].toLowerCase();
  if(!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) return false;
  if(host === "[::1]" || host === "::1" || host === "0.0.0.0" || host.startsWith("127.") || host.startsWith("10.") || host.startsWith("192.168.")) return false;
  const m172 = host.match(/^172\.(\d+)\./);
  if(m172 && Number(m172[1]) >= 16 && Number(m172[1]) <= 31) return false;
  return true;
}

function partyIsDiscordReady(room){
  return !!(room && room.guestTunnel && partyIsPublicLink(room.link));
}

function partyDiscordInviteText(room, gameLabel){
  const r = room && typeof room === "object" ? room : {};
  const names = {
    whoseline:"It's Day's Line Anyway! & Hoedown",
    jeopardy:"Daypardy! Party Board",
    trivia:"DayTrivia Showdown",
    songless:"Dayless Buzz-In",
    daycut:"DayCut! Save-One-Track",
    sing:"Sing Stage & Voting"
  };
  const raw = String(gameLabel || r.game || "party");
  const title = names[raw] || raw;
  const lines = [`Join my DayAmp Discord Game Night (${title})!`];
  if(r.link) lines.push(`Controller link: ${r.link}`);
  else lines.push(`Room code: ${r.code || "----"}`);
  if(r.pin) lines.push(`Room PIN: ${r.pin}`);
  lines.push("Controls: Watch the Discord stream, Space = Buzz, 1-4 = Choices A-D");
  return lines.join("\n");
}

function partyCopyText(text, okMsg){
  const s = String(text || "");
  if(!s) return;
  try{
    if(navigator.clipboard && typeof navigator.clipboard.writeText === "function"){
      navigator.clipboard.writeText(s).then(() => { if(typeof flash === "function") flash(okMsg, true); }).catch(() => {});
      return;
    }
  }catch{}
  try{
    const ta = document.createElement("textarea");
    ta.value = s;
    ta.style.cssText = "position:fixed;left:-9999px;top:-9999px";
    document.body.append(ta);
    ta.select?.();
    document.execCommand?.("copy");
    ta.remove?.();
  }catch{}
  if(typeof flash === "function") flash(okMsg, true);
}

function partyHostRender(box){
  if(!box) return;
  const r = partyHost.room;
  box.hidden = !r;
  if(!r) return;
  const pinEl = box.querySelector("#pg_pin"), urlEl = box.querySelector("#pg_url"), playersEl = box.querySelector("#pg_players"), cv = box.querySelector("#pg_qr");
  if(pinEl) pinEl.textContent = "PIN: " + (r.pin || "----");
  if(urlEl) urlEl.textContent = r.link;
  if(cv && typeof qrDraw === "function"){
    cv.style.display = "block";
    qrDraw(cv, r.link);
  }
  if(playersEl){
    const list = [...r.players.values()];
    playersEl.textContent = list.length
      ? "Guests (" + list.length + "): " + list.map(p => p.name + " (" + (r.scores[p.name] || 0) + ")").join(" · ")
      : "Scan QR or copy Discord invite + PIN above for friends to buzz in.";
  }
  const infoCol = playersEl?.parentElement || box;
  let bar = box.querySelector("#pg_discord_bar");
  let tip = box.querySelector("#pg_discord_tip");
  if(!bar){
    bar = document.createElement("div");
    bar.id = "pg_discord_bar";
    bar.className = "pg_discord_bar";
    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.id = "pg_copy_discord";
    copyBtn.textContent = "Copy Discord Invite";
    copyBtn.onclick = () => {
      const cur = partyHost.room;
      if(!cur) return;
      const ready = partyIsDiscordReady(cur);
      if(!ready && tip) tip.hidden = false;
      partyCopyText(
        partyDiscordInviteText(cur, cur.game),
        ready
          ? "Copied Discord invite! Paste it into your Discord channel."
          : "Copied local link (LAN only) - run python3 tools/discord_party.py so external Discord friends can join!"
      );
    };
    const helpBtn = document.createElement("button");
    helpBtn.type = "button";
    helpBtn.id = "pg_discord_help";
    helpBtn.textContent = "Discord Setup";
    tip = document.createElement("div");
    tip.id = "pg_discord_tip";
    tip.className = "pg_discord_tip";
    tip.hidden = true;
    helpBtn.onclick = () => {
      if(!tip) return;
      tip.hidden = !tip.hidden;
      helpBtn.classList.toggle("on", !tip.hidden);
    };
    bar.append(copyBtn, helpBtn);
    infoCol.append(bar, tip);
  }
  if(tip){
    const ready = partyIsDiscordReady(r);
    tip.textContent = (ready
      ? "Public guest-only HTTPS tunnel active (" + r.base + ") - safe & ready for Discord friends!\n"
      : "Local / host origin only (" + r.base + ") - friends outside your LAN cannot reach this URL (and never expose the host port directly).\nRun on host PC: python3 tools/discord_party.py\n")
      + "1. Share the DayAmp window (with Tab/App Audio) in your Discord Voice Channel.\n"
      + "2. Click 'Copy Discord Invite' and paste the guest URL + PIN in Discord chat.\n"
      + "3. Friends click the link in their browser (Space = Buzz, 1-4 = Choices A-D).";
  }
}

async function partyHostPush(patch){
  const r = partyHost.room;
  if(!r) return null;
  const payload = Object.assign({ k:r.key }, patch || {});
  if(r.scores && !Object.hasOwn(payload, "scores")) payload.scores = { ...r.scores };
  return partyHostPost(r.code, "state", payload, false);
}

function partyStagePutHostBoxBack(){
  const bx = partyStage.stageHostBox;
  const hr = partyStage.detachedHostRoot;
  if(bx){
    partyStage.stageHostBox = null;
    if(hr && typeof hr.prepend === "function") hr.prepend(bx);
    else bx.remove?.();
  }
}

function partyHostClose(){
  const r = partyHost.room;
  if(!r || partyHost.closing) return;
  partyHost.closing = true;
  partyStagePutHostBoxBack();
  partyHost.room = null;
  partyHost.onEv = null;
  clearInterval(partyHost.tick); partyHost.tick = 0;
  try{ r.es?.close(); }catch{}
  partyHostPost(r.code, "close", { k:r.key }, true);
  partyHost.closing = false;
}

async function partyHostOpen(gameName, initState, onEv, box){
  partyHost.onEv = onEv || null;
  const resolveBox = () => (typeof box === "function" ? box() : (partyHostBox() || box));
  const showInStage = () => {
    const bx = resolveBox();
    partyHostRender(bx);
    if(bx && typeof partyStage === "object" && partyStage.on && partyStage.detachedHostRoot && typeof $ === "function"){
      const sb = $("#setupBody");
      if(sb && (!sb.contains || !sb.contains(bx))){
        const foot = sb.querySelector?.(".pg_modal_foot");
        if(foot && typeof sb.insertBefore === "function") sb.insertBefore(bx, foot);
        else sb.append?.(bx);
        partyStage.stageHostBox = bx;
      }
    }
  };
  if(partyHost.room){
    partyHost.room.game = gameName;
    if(initState) await partyHostPush({ game:gameName, ...initState });
    showInStage();
    return partyHost.room;
  }
  let res = null;
  try{
    const resp = await fetchTimed("/api/room", {
      method:"POST",
      headers:{ "X-DayAmp":"1", "Content-Type":"application/json" },
      body:JSON.stringify({ mode:"party" })
    }, 8000);
    res = { s:resp.status, j:await resp.json().catch(() => null) };
  }catch{ res = { s:0, j:null }; }
  if(!res || res.s !== 200 || !res.j || typeof res.j.code !== "string"){
    flash(res?.s === 429 ? "Two rooms already open (close Sing phone mic first)" : "Could not open party phone room", true);
    return null;
  }
  const j = res.j;
  const pubUrl = typeof j.url === "string" && /^https:\/\/[A-Za-z0-9.:-]+\/$/.test(j.url) ? j.url : "";
  const base = pubUrl || (location.origin + "/");
  const room = { code:j.code, key:j.key, pin:j.pin || "", game:gameName, guestTunnel:!!pubUrl, base, link:base + "#party=" + j.code, players:new Map(), scores:{}, es:null };
  partyHost.room = room;
  const parse = e => { try{ return JSON.parse(e.data); }catch{ return null; } };
  const es = room.es = new EventSource("/api/room/" + room.code + "/events?k=" + encodeURIComponent(room.key));
  const dispatch = (kind, data) => {
    if(kind === "join" && data && data.id){
      const nm = String(data.label || ("Player " + (data.n || 1))).slice(0, 24);
      room.players.set(data.id, { id:data.id, name:nm, speaking:false, muted:false });
      if(!Object.hasOwn(room.scores, nm)) room.scores[nm] = 0;
      partyHostRender(resolveBox());
    } else if(kind === "speak" && data && data.id){
      const p = room.players.get(data.id);
      if(p){ p.speaking = !!data.speaking; p.muted = !!data.muted; }
    } else if(kind === "leave" && data && data.id){
      room.players.delete(data.id);
      partyHostRender(resolveBox());
    } else if(kind === "closed"){
      partyHostClose();
      return;
    }
    if(typeof discordVoiceOnRoom === "function") discordVoiceOnRoom(kind, data, room);
    if(typeof partyHost.onEv === "function") partyHost.onEv(kind, data, room);
    partyHostRender(resolveBox());
  };
  for(const evName of ["join", "leave", "buzz", "answer", "speak", "closed"]){
    es.addEventListener(evName, e => dispatch(evName, parse(e)));
  }
  if(initState) await partyHostPush({ game:gameName, ...initState });
  showInStage();
  return room;
}

addEventListener("pagehide", e => {
  if(!e.persisted && partyHost.room) partyHostClose();
});

/* ================= Democratized Discord Voice & Spotlight Overlay (Across All Party Games) ================= */
const DISCORD_AVATAR_PALETTE = ["#5865f2", "#db2777", "#d97706", "#15803d", "#dc2626", "#0284c7", "#7c3aed", "#0f766e"];
const DISCORD_DEFAULT_SQUAD = ["Host", "Alex", "Sam", "Jordan"];
const DISCORD_SQUAD_KEY = "ra_dc_squad_v1";
const DISCORD_CALL_MODE_KEY = "ra_dc_call_mode_v1";
const discordVoice = {
  on:false,
  popOpen:false,
  channel:"Discord Voice",
  game:"",
  gameTitle:"",
  topic:"",
  spotlight:{ up:"", role:"", next:"", picking:"", buzzed:"" },
  castNames:[],
  manualSpeak:new Set(),
  roomPlayers:new Map(),
  bridgeMembers:[],
  hostName:"You",
  hostSpeaking:false,
  hostMicOn:false,
  micStream:null,
  micAnalyser:null,
  micTimer:0,
  demoTimer:0,
  demoIdx:0,
  syncTimer:0,
  bridgeEs:null,
  lastPicked:"",
  onOrbPick:null,
  onSquadChange:null
};

function discordSquadLoad(){
  try{
    const raw = typeof LS === "object" && LS?.get ? LS.get(DISCORD_SQUAD_KEY) : null;
    if(Array.isArray(raw)){
      const seen = new Set(), out = [];
      for(const x of raw){
        const nm = String(x || "").replace(/[\x00-\x1f\x7f]/g, "").trim().slice(0, 20);
        if(!nm) continue;
        const k = nm.toLowerCase();
        if(seen.has(k)) continue;
        seen.add(k);
        out.push(nm);
        if(out.length >= 8) break;
      }
      if(out.length) return out;
    }
  }catch{}
  return [...DISCORD_DEFAULT_SQUAD];
}

function discordSquadSave(list){
  const seen = new Set(), clean = [];
  for(const x of (Array.isArray(list) ? list : [])){
    const nm = String(x || "").replace(/[\x00-\x1f\x7f]/g, "").trim().slice(0, 20);
    if(!nm) continue;
    const k = nm.toLowerCase();
    if(seen.has(k)) continue;
    seen.add(k);
    clean.push(nm);
    if(clean.length >= 8) break;
  }
  const finalList = clean.length ? clean : [...DISCORD_DEFAULT_SQUAD];
  try{ if(typeof LS === "object" && LS?.set) LS.set(DISCORD_SQUAD_KEY, finalList); }catch{}
  if(typeof discordVoice.onSquadChange === "function"){
    try{ discordVoice.onSquadChange(finalList.slice()); }catch{}
  }
  discordVoiceRender();
  discordVoiceSchedulePush();
  return finalList;
}

function discordCallModeGet(){
  try{ return !!(typeof LS === "object" && LS?.get && LS.get(DISCORD_CALL_MODE_KEY)); }catch{ return false; }
}

function discordCallModeSet(on){
  const val = !!on;
  try{ if(typeof LS === "object" && LS?.set) LS.set(DISCORD_CALL_MODE_KEY, val ? 1 : 0); }catch{}
  if(val){
    if(!discordVoice.on) discordVoiceSetOpen(true);
    if(typeof discordVoice.onSquadChange === "function"){
      try{ discordVoice.onSquadChange(discordSquadLoad()); }catch{}
    }
    if(typeof flash === "function") flash("Discord Call Mode ON — games auto-load your squad & Couch Mode!");
  } else {
    if(typeof flash === "function") flash("Discord Call Mode OFF");
  }
  discordVoiceRender();
  return val;
}

function discordVoicePickRandom(){
  const members = discordVoiceMergedMembers();
  if(!members.length) return "";
  const pool = members.length > 1
    ? members.filter(m => m.name.toLowerCase() !== String(discordVoice.lastPicked || "").toLowerCase())
    : members;
  const pick = (pool.length ? pool : members)[Math.floor(Math.random() * (pool.length || members.length))];
  if(!pick) return "";
  discordVoice.lastPicked = pick.name;
  discordVoice.spotlight.picking = "";
  discordVoice.spotlight.buzzed = "";
  discordVoice.spotlight.up = pick.name;
  if(!discordVoice.spotlight.role) discordVoice.spotlight.role = "UP NOW";
  discordVoice.manualSpeak.clear();
  discordVoice.manualSpeak.add(pick.name.toLowerCase());
  if(typeof discordVoice.onOrbPick === "function"){
    try{ discordVoice.onOrbPick(pick.name, { random:true }); }catch{}
  }
  discordVoiceRender();
  discordVoiceSchedulePush();
  if(typeof flash === "function") flash(`🎲 ${pick.name} is UP!`);
  return pick.name;
}

function discordAvatarColor(name){
  const s = String(name || "?");
  let h = 0;
  for(let i = 0; i < s.length; i++) h = ((h * 31) + s.charCodeAt(i)) >>> 0;
  return DISCORD_AVATAR_PALETTE[h % DISCORD_AVATAR_PALETTE.length];
}

function discordAvatarInitials(name){
  const parts = String(name || "?").trim().split(/\s+/).filter(Boolean);
  if(!parts.length) return "?";
  if(parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function discordVoiceMergedMembers(){
  const byName = new Map();
  const add = m => {
    const nm = String(m?.name || "").trim().slice(0, 24);
    if(!nm) return;
    const key = nm.toLowerCase();
    const prev = byName.get(key);
    const merged = {
      id:m.id || prev?.id || ("dv_" + key),
      name:nm,
      avatar:m.avatar || prev?.avatar || "",
      speaking:!!(m.speaking || prev?.speaking || discordVoice.manualSpeak.has(key)),
      muted:!!(m.muted && !m.speaking),
      deafened:!!m.deafened,
      source:m.source || prev?.source || "cast"
    };
    if(key === discordVoice.hostName.toLowerCase() && discordVoice.hostSpeaking) merged.speaking = true;
    byName.set(key, merged);
  };
  for(const bm of discordVoice.bridgeMembers) add({ ...bm, source:"discord" });
  for(const rp of discordVoice.roomPlayers.values()) add({ id:rp.id, name:rp.name, speaking:!!rp.speaking, muted:!!rp.muted, source:"room" });
  for(const cn of discordVoice.castNames) add({ name:cn, source:"cast" });
  if(!byName.size) for(const dn of discordSquadLoad()) add({ name:dn, speaking:dn.toLowerCase() === discordVoice.hostName.toLowerCase() && discordVoice.hostSpeaking, source:"squad" });
  return [...byName.values()].slice(0, 12);
}

function discordVoiceMatchRole(memberName, sp){
  const n = String(memberName || "").trim().toLowerCase();
  if(!n || !sp) return null;
  const eq = v => {
    const s = String(v || "").trim().toLowerCase();
    if(!s) return false;
    if(s === n) return true;
    return s.split(/\s+vs\s+|,\s*/i).some(part => part.trim() === n);
  };
  if(eq(sp.buzzed)) return { cls:"buzzed", label:"BUZZED" };
  if(eq(sp.picking)) return { cls:"up", label:sp.role || "PICKING" };
  if(eq(sp.up)) return { cls:"up", label:sp.role || "UP NOW" };
  if(eq(sp.next)) return { cls:"next", label:"NEXT" };
  return null;
}

function discordVoiceSchedulePush(){
  if(typeof fetch !== "function" || !discordVoice.on) return;
  clearTimeout(discordVoice.syncTimer);
  discordVoice.syncTimer = setTimeout(() => {
    discordVoice.syncTimer = 0;
    const payload = {
      channel:discordVoice.channel,
      game:discordVoice.game,
      gameTitle:discordVoice.gameTitle,
      topic:discordVoice.topic,
      spotlight:{ ...discordVoice.spotlight },
      members:discordVoiceMergedMembers()
    };
    fetch("/api/discord/state", {
      method:"POST",
      headers:{ "X-DayAmp":"1", "Content-Type":"application/json" },
      body:JSON.stringify(payload)
    }).catch(() => {});
  }, 60);
}

function discordVoiceStopHostMic(){
  clearInterval(discordVoice.micTimer); discordVoice.micTimer = 0;
  discordVoice.hostMicOn = false;
  discordVoice.hostSpeaking = false;
  if(discordVoice.micStream){
    try{ discordVoice.micStream.getTracks().forEach(t => t.stop()); }catch{}
    discordVoice.micStream = null;
  }
  discordVoice.micAnalyser = null;
}

async function discordVoiceToggleHostMic(){
  if(discordVoice.hostMicOn){
    discordVoiceStopHostMic();
    discordVoiceRender();
    discordVoiceSchedulePush();
    return;
  }
  if(!navigator?.mediaDevices?.getUserMedia){
    if(typeof flash === "function") flash("Browser mic access unavailable here — tap any avatar to toggle speaking rings!", true);
    return;
  }
  try{
    initAudio();
    const stream = await navigator.mediaDevices.getUserMedia({ audio:{ echoCancellation:true, noiseSuppression:true } });
    if(!ac){ stream.getTracks().forEach(t => t.stop()); return; }
    const src = ac.createMediaStreamSource(stream);
    const an = ac.createAnalyser();
    an.fftSize = 256;
    src.connect(an);
    const buf = new Uint8Array(an.fftSize);
    discordVoice.micStream = stream;
    discordVoice.micAnalyser = an;
    discordVoice.hostMicOn = true;
    let hold = 0;
    discordVoice.micTimer = setInterval(() => {
      if(!discordVoice.hostMicOn || !discordVoice.micAnalyser) return;
      discordVoice.micAnalyser.getByteTimeDomainData(buf);
      let sum = 0;
      for(let i = 0; i < buf.length; i++){ const d = (buf[i] - 128) / 128; sum += d * d; }
      const rms = Math.sqrt(sum / buf.length);
      if(rms > 0.032) hold = 4;
      else if(hold > 0) hold--;
      const nextSpeak = hold > 0;
      if(nextSpeak !== discordVoice.hostSpeaking){
        discordVoice.hostSpeaking = nextSpeak;
        discordVoiceRender();
        discordVoiceSchedulePush();
      }
    }, 90);
    discordVoiceRender();
  }catch{
    if(typeof flash === "function") flash("Mic permission declined — tap any avatar to highlight speakers manually!", true);
  }
}

function discordVoiceToggleDemo(){
  if(discordVoice.demoTimer){
    clearInterval(discordVoice.demoTimer); discordVoice.demoTimer = 0;
    discordVoice.manualSpeak.clear();
    discordVoiceRender();
    discordVoiceSchedulePush();
    return;
  }
  const tick = () => {
    const members = discordVoiceMergedMembers();
    if(!members.length) return;
    discordVoice.manualSpeak.clear();
    const pick = members[discordVoice.demoIdx % members.length];
    if(pick) discordVoice.manualSpeak.add(pick.name.toLowerCase());
    discordVoice.demoIdx++;
    discordVoiceRender();
    discordVoiceSchedulePush();
  };
  tick();
  discordVoice.demoTimer = setInterval(tick, 1400);
}

function discordVoiceSetOpen(on){
  discordVoice.on = !!on;
  if(!discordVoice.on){
    discordVoice.popOpen = false;
    discordVoiceStopHostMic();
    if(discordVoice.demoTimer){ clearInterval(discordVoice.demoTimer); discordVoice.demoTimer = 0; }
    discordVoice.manualSpeak.clear();
  }
  discordVoiceRender();
  if(discordVoice.on) discordVoiceSchedulePush();
}

function discordVoiceUpdate(patch = {}){
  if(patch.game !== undefined) discordVoice.game = String(patch.game || "");
  if(patch.gameTitle !== undefined) discordVoice.gameTitle = String(patch.gameTitle || "");
  if(patch.topic !== undefined) discordVoice.topic = String(patch.topic || "").slice(0, 140);
  if(Array.isArray(patch.cast)) discordVoice.castNames = patch.cast.filter(Boolean).map(x => String(x).slice(0, 24));
  if(patch.spotlight && typeof patch.spotlight === "object"){
    discordVoice.spotlight = {
      up:String(patch.spotlight.up || ""),
      role:String(patch.spotlight.role || ""),
      next:String(patch.spotlight.next || ""),
      picking:String(patch.spotlight.picking || ""),
      buzzed:String(patch.spotlight.buzzed || "")
    };
  }
  if(discordVoice.on){
    discordVoiceRender();
    discordVoiceSchedulePush();
  }
}

function discordVoiceOnRoom(kind, data, room){
  if(!room) return;
  discordVoice.roomPlayers = new Map(room.players);
  if(kind === "join" && !discordVoice.on && room.players.size > 0){
    discordVoice.on = true;
  }
  if(kind === "buzz" && data?.name){
    discordVoice.spotlight.buzzed = String(data.name).slice(0, 24);
  }
  if(discordVoice.on){
    discordVoiceRender();
    discordVoiceSchedulePush();
  }
}

function discordVoicePickHost(){
  if(typeof document === "undefined" || typeof $ !== "function") return { host:null, after:null };
  const setupEl = $("#setup");
  const setupOpen = !!(setupEl && setupEl.classList?.contains?.("show"));
  const bodyCls = document.body?.classList;
  if(!setupOpen){
    if(bodyCls?.contains?.("sngstage") && $("#sngov")){
      return { host:$("#sngov"), after:$("#sng_st_bar") };
    }
    const vpLayer = $("#vp_stage_layer");
    if(vpLayer){
      return { host:vpLayer, after:vpLayer.querySelector?.(".vp_st_bar") || null };
    }
    if(bodyCls?.contains?.("idle") && $("#idle")){
      return { host:$("#idle"), after:null };
    }
    const dgDock = $("#dg_stage_dock");
    if(dgDock || bodyCls?.contains?.("fill")){
      return { host:$("#wall") || document.body, after:null };
    }
  }
  return { host:$("#setupBody"), after:$("#pg_stage_bar") };
}

function discordVoiceEnsureDock(){
  if(typeof document === "undefined") return null;
  const { host, after } = discordVoicePickHost();
  if(!host) return null;
  const allDocks = typeof document.querySelectorAll === "function" ? [...document.querySelectorAll("#dc_voice_bar")] : ($("#dc_voice_bar") ? [$("#dc_voice_bar")] : []);
  let dock = allDocks[0] || null;
  for(const extra of allDocks.slice(1)) extra.remove?.();
  if(!dock){
    dock = document.createElement("div");
    dock.id = "dc_voice_bar";
    dock.className = "dc_voice_bar";
    dock.hidden = !discordVoice.on;
  }
  const inHost = typeof host.contains === "function" ? host.contains(dock) : (Array.isArray(host.children) && host.children.includes(dock));
  if(!inHost){
    if(after && after.parentNode === host && typeof host.insertBefore === "function"){
      host.insertBefore(dock, after.nextSibling);
    } else if(typeof host.prepend === "function"){
      host.prepend(dock);
    } else {
      host.append?.(dock);
    }
  }
  return dock;
}

function discordVoiceRender(){
  if(typeof document === "undefined") return;
  const stBtn = $("#pg_st_discord");
  if(stBtn){
    stBtn.classList?.toggle?.("on", discordVoice.on);
    stBtn.setAttribute?.("aria-pressed", discordVoice.on ? "true" : "false");
  }
  document.querySelectorAll(".dv_tog_btn").forEach(b => {
    b.classList?.toggle?.("on", discordVoice.on);
    b.setAttribute?.("aria-pressed", discordVoice.on ? "true" : "false");
  });
  const wlWrap = $("#wl_wrap");
  if(wlWrap?.dataset) wlWrap.dataset.discordOn = discordVoice.on ? "1" : "0";
  const dock = discordVoiceEnsureDock();
  if(!dock) return;
  dock.hidden = !discordVoice.on;
  if(!discordVoice.on) return;

  const members = discordVoiceMergedMembers();
  const sp = discordVoice.spotlight;
  const talkers = members.filter(m => m.speaking).map(m => m.name);
  const focusWho = sp.buzzed || sp.picking || sp.up;
  const focusRole = sp.buzzed ? "BUZZED IN" : (sp.role || (sp.picking ? "PICKING" : "UP NOW"));
  const focusKey = String(focusWho || "").trim().toLowerCase();
  const nextKey = String(sp.next || "").trim().toLowerCase();
  const matchesTarget = (mKey, targetKey) => !!targetKey && (mKey === targetKey || targetKey.split(/\s+vs\s+|,\s*/i).some(part => part.trim() === mKey));
  let focusShownOnOrb = false;
  let nextShownOnOrb = false;

  dock.replaceChildren();
  const row = document.createElement("div");
  row.className = "dv_row";

  const badge = document.createElement("div");
  badge.className = "dv_brand";
  const bDot = document.createElement("i");
  bDot.className = "dv_dot" + (talkers.length ? " live" : "");
  const bTxt = document.createElement("b");
  bTxt.textContent = discordVoice.channel || "Discord Voice";
  badge.append(bDot, bTxt);

  const rail = document.createElement("div");
  rail.className = "dv_rail";
  members.forEach(m => {
    const role = discordVoiceMatchRole(m.name, sp);
    const mKey = m.name.trim().toLowerCase();
    if(role){
      if((role.cls === "buzzed" || role.cls === "up") && matchesTarget(mKey, focusKey)) focusShownOnOrb = true;
      if(role.cls === "next" && matchesTarget(mKey, nextKey)) nextShownOnOrb = true;
    }
    const orb = document.createElement("button");
    orb.type = "button";
    orb.className = "dv_orb" + (m.speaking ? " speaking" : "") + (role ? " " + role.cls : "") + (m.muted ? " muted" : "");
    orb.title = `${m.name}${m.speaking ? " (Talking)" : ""}${role ? " · " + role.label : ""} — click to toggle speaking highlight`;
    const av = document.createElement("span");
    av.className = "dv_av";
    if(m.avatar){
      const img = document.createElement("img");
      img.src = m.avatar;
      img.alt = m.name;
      av.append(img);
    } else {
      av.style.background = discordAvatarColor(m.name);
      av.textContent = discordAvatarInitials(m.name);
    }
    const meta = document.createElement("span");
    meta.className = "dv_meta";
    const nm = document.createElement("span");
    nm.className = "dv_name";
    nm.textContent = m.name;
    meta.append(nm);
    if(role){
      const rp = document.createElement("em");
      rp.className = "dv_role";
      rp.textContent = role.label;
      meta.append(rp);
    } else if(m.speaking){
      const rp = document.createElement("em");
      rp.className = "dv_role talk";
      rp.textContent = "TALKING";
      meta.append(rp);
    }
    orb.append(av, meta);
    orb.onclick = () => {
      const k = m.name.toLowerCase();
      if(discordVoice.manualSpeak.has(k)) discordVoice.manualSpeak.delete(k);
      else discordVoice.manualSpeak.add(k);
      if(typeof discordVoice.onOrbPick === "function"){
        try{ discordVoice.onOrbPick(m.name, { random:false }); }catch{}
      } else if(discordVoice.game === "sing"){
        discordVoice.spotlight.up = m.name;
      }
      discordVoiceRender();
      discordVoiceSchedulePush();
    };
    rail.append(orb);
  });

  const right = document.createElement("div");
  right.className = "dv_right";
  let spotText = "";
  if(focusWho){
    if(!focusShownOnOrb){
      spotText = `${focusRole}: ${focusWho}${sp.next ? " · NEXT: " + sp.next : ""}`;
    } else if(sp.next && nextKey !== focusKey && !nextShownOnOrb){
      spotText = `NEXT: ${sp.next}`;
    }
  } else if(sp.role){
    spotText = sp.role;
  }
  if(spotText){
    const spEl = document.createElement("span");
    spEl.className = "dv_spot_pill";
    spEl.textContent = spotText;
    right.append(spEl);
  }
  const pickBtn = document.createElement("button");
  pickBtn.type = "button";
  pickBtn.id = "dv_pick_btn";
  pickBtn.className = "dv_ctrl_btn dv_pick_btn";
  pickBtn.textContent = "🎲";
  pickBtn.title = "Pick a random friend from the call to go next!";
  pickBtn.setAttribute("aria-label", "Pick random friend");
  pickBtn.onclick = () => discordVoicePickRandom();
  right.append(pickBtn);

  const ctrlBtn = document.createElement("button");
  ctrlBtn.type = "button";
  ctrlBtn.id = "dv_ctrl_tog";
  ctrlBtn.className = "dv_ctrl_btn" + (discordVoice.popOpen ? " on" : "");
  ctrlBtn.textContent = discordVoice.popOpen ? "✕" : "⋯";
  ctrlBtn.title = "Discord Call Squad & Controls";
  ctrlBtn.setAttribute("aria-label", "Discord overlay controls");
  ctrlBtn.onclick = () => { discordVoice.popOpen = !discordVoice.popOpen; discordVoiceRender(); };
  right.append(ctrlBtn);

  row.append(badge, rail, right);
  dock.append(row);

  if(discordVoice.popOpen){
    const pop = document.createElement("div");
    pop.id = "dc_voice_pop";
    pop.className = "dv_pop";

    const callOn = discordCallModeGet();
    const callBtn = document.createElement("button");
    callBtn.type = "button";
    callBtn.id = "dv_call_mode_btn";
    callBtn.className = callOn ? "on" : "";
    callBtn.textContent = callOn ? "Call Mode: ON" : "Call Mode: OFF";
    callBtn.title = "Auto-load your Discord squad + Couch Mode across games (zero phone setup)";
    callBtn.onclick = () => discordCallModeSet(!discordCallModeGet());

    const micBtn = document.createElement("button");
    micBtn.type = "button";
    micBtn.id = "dv_mic_btn";
    micBtn.className = discordVoice.hostMicOn ? "on" : "";
    micBtn.textContent = discordVoice.hostMicOn ? "Host Mic Ring: LIVE" : "Host Mic Ring";
    micBtn.onclick = () => discordVoiceToggleHostMic();

    const chIn = document.createElement("input");
    chIn.id = "dv_chan_in";
    chIn.className = "dv_chan_in";
    chIn.value = discordVoice.channel;
    chIn.placeholder = "Voice channel name...";
    chIn.maxLength = 40;
    chIn.onchange = () => {
      discordVoice.channel = chIn.value.trim().slice(0, 40) || "Discord Voice";
      discordVoiceRender();
      discordVoiceSchedulePush();
    };

    const hideBtn = document.createElement("button");
    hideBtn.type = "button";
    hideBtn.textContent = "Hide";
    hideBtn.onclick = () => discordVoiceSetOpen(false);

    pop.append(callBtn, micBtn, chIn, hideBtn);

    /* Live editable Discord Call Squad row */
    const squadRow = document.createElement("div");
    squadRow.className = "dv_squad_row";
    const sqLbl = document.createElement("span");
    sqLbl.className = "dv_sq_lbl";
    sqLbl.textContent = "Call Squad:";
    squadRow.append(sqLbl);
    const curSquad = discordSquadLoad();
    curSquad.forEach(nm => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "dv_sq_chip";
      chip.textContent = `${nm} ×`;
      chip.title = `Remove ${nm} from Discord Call Squad`;
      chip.onclick = () => {
        if(curSquad.length <= 1){
          if(typeof flash === "function") flash("Keep at least 1 person in the squad!");
          return;
        }
        discordSquadSave(curSquad.filter(x => x !== nm));
      };
      squadRow.append(chip);
    });
    const addIn = document.createElement("input");
    addIn.id = "dv_squad_in";
    addIn.className = "dv_chan_in dv_sq_in";
    addIn.placeholder = "+ Add friend…";
    addIn.maxLength = 20;
    const doAdd = () => {
      const v = addIn.value.trim();
      if(!v) return;
      addIn.value = "";
      discordSquadSave([...discordSquadLoad(), v]);
    };
    addIn.onkeydown = ev => { if(ev.key === "Enter"){ ev.preventDefault(); doAdd(); } };
    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.id = "dv_squad_add";
    addBtn.textContent = "+ Add";
    addBtn.onclick = doAdd;
    const rstBtn = document.createElement("button");
    rstBtn.type = "button";
    rstBtn.textContent = "Reset";
    rstBtn.title = "Reset to Host, Alex, Sam, Jordan";
    rstBtn.onclick = () => discordSquadSave([...DISCORD_DEFAULT_SQUAD]);
    squadRow.append(addIn, addBtn, rstBtn);
    pop.append(squadRow);

    /* Quiet collapsible Stream / Phone extras */
    const adv = document.createElement("details");
    adv.className = "dv_adv";
    const sum = document.createElement("summary");
    sum.textContent = "Stream / OBS & Phone Extras";
    const advRow = document.createElement("div");
    advRow.className = "dv_adv_row";

    const demoBtn = document.createElement("button");
    demoBtn.type = "button";
    demoBtn.id = "dv_demo_btn";
    demoBtn.className = discordVoice.demoTimer ? "on" : "";
    demoBtn.textContent = discordVoice.demoTimer ? "Stop Test Rings" : "Test Speaking Rings";
    demoBtn.onclick = () => discordVoiceToggleDemo();

    const obsBtn = document.createElement("button");
    obsBtn.type = "button";
    obsBtn.id = "dv_obs_btn";
    obsBtn.textContent = "Copy OBS Overlay URL";
    obsBtn.onclick = async () => {
      const u = `${location.origin}/#overlay=discord`;
      try{ await navigator.clipboard?.writeText(u); }catch{}
      if(typeof flash === "function") flash("Copied transparent OBS/Discord Overlay URL: " + u, true);
    };

    const invBtn = document.createElement("button");
    invBtn.type = "button";
    invBtn.id = "dv_inv_btn";
    invBtn.textContent = partyHost.room ? "Copy Discord Invite" : "Discord Invite Guide";
    invBtn.onclick = async () => {
      if(partyHost.room){
        const txt = partyDiscordInviteText(partyHost.room, discordVoice.game);
        try{ await navigator.clipboard?.writeText(txt); }catch{}
        if(typeof flash === "function") flash("Copied Discord Room Invite + PIN! Friends can tap 'Voice Ring' on #party=!", true);
      } else if(typeof discordPartyOpen === "function"){
        discordPartyOpen();
      }
    };

    advRow.append(demoBtn, obsBtn, invBtn);
    adv.append(sum, advRow);
    pop.append(adv);
    dock.append(pop);
  }
}

/* ================= Shared Party Synth Helper (feeds synthBus) ================= */
function partyTone(midi, delaySec, durSec, wave = "sawtooth", vol = 0.045){
  const mv = typeof masterVolScale === "function" ? masterVolScale() : 0.7;
  if(mv <= 0.001) return null;
  initAudio();
  if(!ac || !Number.isFinite(midi)) return null;
  const hz = 440 * Math.pow(2, (midi - 69) / 12);
  const t = ac.currentTime + Math.max(0.005, delaySec || 0);
  const d = Math.max(0.05, durSec || 0.2);
  const o = ac.createOscillator(), flt = ac.createBiquadFilter(), g = ac.createGain();
  o.type = wave;
  o.frequency.setValueAtTime(hz, t);
  flt.type = "lowpass";
  flt.frequency.setValueAtTime(Math.min(7200, Math.max(900, hz * 5)), t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol * mv, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0004, t + d);
  o.connect(flt); flt.connect(g); g.connect(ac.destination);
  if(synthBus) g.connect(synthBus);
  o.start(t); o.stop(t + d + 0.03);
  return o;
}

/* ================= Shared Game Show Stage Mode Controller ================= */
const PARTY_STAGE_GAMES = {
  jeopardy:"DAYPARDY! STAGE",
  trivia:"DAYTRIVIA STAGE",
  songless:"DAYLESS STAGE",
  whoseline:"DAY'S LINE STAGE",
  daycut:"DAYCUT! STAGE"
};
const PARTY_STAGE_SCRIMS = [
  { id:"clear", label:"Clear", bg:0.16, panel:0.64 },
  { id:"balanced", label:"Balanced", bg:0.40, panel:0.78 },
  { id:"deep", label:"Deep", bg:0.66, panel:0.90 }
];
const _rawPgScrim = typeof LS === "object" && LS?.get ? LS.get("ra_pg_scrim") : "";
const partyStage = {
  on:false,
  game:"",
  wrapId:"",
  toggleBtnId:"",
  closeFn:null,
  allowFKey:null,
  keyHint:null,
  scrim:PARTY_STAGE_SCRIMS.some(s => s.id === _rawPgScrim) ? _rawPgScrim : "balanced",
  snap:null,
  backdropChanged:false,
  startedCyber:false,
  startedGlow:false,
  fsOwned:false,
  handoff:false,
  bgGen:0,
  restorePending:null,
  restoreSnap:null,
  keysBound:false,
  ptrBound:false,
  fsBound:false,
  pageHideBound:false,
  twSubBound:false,
  detachedHostRoot:null,
  stageHostBox:null,
  dealPlaylistFn:null,
  mounted:false
};

function partyStageDetachHostRoot(){
  if(typeof $ !== "function") return;
  partyStagePutHostBoxBack();
  const hr = $("#pg_host_root");
  if(hr){
    hr.remove?.();
    partyStage.detachedHostRoot = hr;
  }
}

function partyStageReattachHostRoot(){
  partyStagePutHostBoxBack();
  const hr = partyStage.detachedHostRoot;
  if(!hr || typeof $ !== "function") return;
  partyStage.detachedHostRoot = null;
  const sb = $("#setupBody");
  if(!sb) return;
  const foot = sb.querySelector?.(".pg_modal_foot");
  if(foot && typeof sb.insertBefore === "function") sb.insertBefore(hr, foot);
  else sb.append?.(hr);
}

function partyGameHandoff(fn){
  if(typeof fn !== "function") return undefined;
  const prev = twHandoffKeep;
  twHandoffKeep = true;
  try{
    return partyStageHandoff(fn);
  }finally{
    twHandoffKeep = prev;
  }
}

function partyStageOn(){ return !!partyStage.on; }

function partyStageIsPhone(){
  return !!(typeof document !== "undefined" && (document.body?.classList?.contains("phone") || (typeof innerWidth === "number" && innerWidth > 0 && innerWidth <= 600)));
}

function partyStageSnapCapture(){
  return {
    wasWall:!!(typeof wall === "boolean" && wall),
    wasCyber:!!(typeof cyber === "object" && cyber?.on),
    wasGlow:!!(typeof glowSt === "function" && glowSt()?.on),
    wasMgbOn:!!(typeof mgb === "object" && mgb?.on),
    wasMgbName:typeof mgb === "object" && mgb ? String(mgb.name || "") : "",
    wasMgbDemoId:typeof mgb === "object" && mgb ? String(mgb.demoId || "") : "",
    wasPhOn:!!(typeof ph === "object" && ph?.on),
    rawBg:typeof localStorage !== "undefined" ? localStorage.getItem("ra_bg") : null,
    rawMgStage:typeof localStorage !== "undefined" ? localStorage.getItem("ra_mgstage") : null
  };
}

function partyStageRestoreRawLs(snap){
  if(!snap || typeof localStorage === "undefined" || !localStorage) return;
  if(snap.rawBg == null) localStorage.removeItem("ra_bg");
  else localStorage.setItem("ra_bg", snap.rawBg);
  if(snap.rawMgStage == null) localStorage.removeItem("ra_mgstage");
  else localStorage.setItem("ra_mgstage", snap.rawMgStage);
}

function partyStageRestoreBackdrop(snap, gen){
  if(!snap) return;
  const finishRaw = () => {
    if(gen === partyStage.bgGen && !partyStage.backdropChanged) partyStageRestoreRawLs(snap);
  };
  let p = null;
  if(snap.wasPhOn){
    if(!(typeof ph === "object" && ph?.on) && typeof bgUse === "function"){
      p = Promise.resolve(bgUse("photo")).catch(() => {});
    }else if(!snap.wasMgbOn && typeof mgb === "object" && mgb?.on && typeof mugenUse === "function"){
      p = Promise.resolve(mugenUse("")).catch(() => {});
    }
  }else if(snap.wasMgbOn && snap.wasMgbDemoId){
    if(typeof ph === "object" && ph?.on){
      ph.on = false;
      document.body?.classList?.remove("phbg", "ph-milk");
      if(typeof photoSyncVideos === "function") photoSyncVideos();
    }
    if(!(typeof mgb === "object" && mgb?.on && mgb.demoId === snap.wasMgbDemoId)){
      if(typeof mugenUseDemo === "function") p = Promise.resolve(mugenUseDemo(snap.wasMgbDemoId)).catch(() => {});
      else if(typeof bgUse === "function") p = Promise.resolve(bgUse("mugen", "demo:" + snap.wasMgbDemoId)).catch(() => {});
    }
  }else if(snap.wasMgbOn && snap.wasMgbName){
    if(typeof ph === "object" && ph?.on){
      ph.on = false;
      document.body?.classList?.remove("phbg", "ph-milk");
      if(typeof photoSyncVideos === "function") photoSyncVideos();
    }
    if((!(typeof mgb === "object" && mgb?.on) || mgb.demoId || mgb.name !== snap.wasMgbName) && typeof bgUse === "function"){
      p = Promise.resolve(bgUse("mugen", snap.wasMgbName)).catch(() => {});
    }
  }else{
    if(typeof mgb === "object" && mgb?.on && typeof mugenUse === "function"){
      p = Promise.resolve(mugenUse("")).catch(() => {});
    }
    if(typeof ph === "object" && ph?.on){
      ph.on = false;
      document.body?.classList?.remove("phbg", "ph-milk");
      if(typeof photoSyncVideos === "function") photoSyncVideos();
    }
  }
  partyStageRestoreRawLs(snap);
  if(p){
    partyStage.restoreSnap = snap;
    const clearPending = () => {
      finishRaw();
      if(partyStage.restorePending === tracked){
        partyStage.restorePending = null;
        partyStage.restoreSnap = null;
      }
    };
    const tracked = p.then(clearPending, clearPending);
    partyStage.restorePending = tracked;
  }
  if(snap.wasWall && !snap.wasMgbOn && !snap.wasPhOn && !snap.wasCyber && typeof sizeViz === "function") sizeViz();
  if(snap.wasCyber && typeof cyber === "object" && !cyber.on && typeof cyberOn === "function") cyberOn();
  if(!snap.wasCyber && typeof cyber === "object" && cyber.on && typeof cyberOff === "function") cyberOff();
  if(snap.wasGlow && typeof glowSet === "function" && typeof glowSt === "function" && !glowSt().on) glowSet(true);
  if(!snap.wasGlow && typeof glowSet === "function" && typeof glowSt === "function"){
    const gs = glowSt();
    if(gs?.on && !gs.manual && !gs.fromSong) glowSet(false);
  }
}

function partyStageHandoff(fn){
  if(typeof fn !== "function") return undefined;
  if(!partyStage.mounted || !partyStage.on) return fn();
  partyStage.handoff = true;
  let ok = false;
  try{
    const res = fn();
    ok = true;
    return res;
  }finally{
    if(!ok || !partyStage.mounted){
      partyStage.handoff = false;
      partyStageUnmount();
    }else{
      partyStage.handoff = false;
    }
  }
}

function partyStageScrimObj(){
  return PARTY_STAGE_SCRIMS.find(s => s.id === partyStage.scrim) || PARTY_STAGE_SCRIMS[1];
}

function partyStageApplyScrim(){
  if(typeof document === "undefined" || !document.documentElement?.style) return;
  const st = document.documentElement.style;
  if(!partyStage.on){
    st.removeProperty?.("--pg-scrim");
    st.removeProperty?.("--pg-panel-a");
    return;
  }
  const sc = partyStageScrimObj();
  st.setProperty?.("--pg-scrim", String(sc.bg));
  st.setProperty?.("--pg-panel-a", String(sc.panel));
}

function partyStageCycleScrim(){
  const idx = Math.max(0, PARTY_STAGE_SCRIMS.findIndex(s => s.id === partyStage.scrim));
  const nxt = PARTY_STAGE_SCRIMS[(idx + 1) % PARTY_STAGE_SCRIMS.length];
  partyStage.scrim = nxt.id;
  if(typeof LS === "object" && LS?.set) LS.set("ra_pg_scrim", nxt.id);
  partyStageApplyScrim();
  partyStageSyncBar();
}

function partyStageBgLabel(){
  if(typeof cyber === "object" && cyber?.on) return "Gibson 3D";
  if(typeof mgb === "object" && mgb?.on){
    if(mgb.demoId && typeof MUGEN_DEMO_STAGES !== "undefined" && Array.isArray(MUGEN_DEMO_STAGES)){
      const found = MUGEN_DEMO_STAGES.find(d => d.id === mgb.demoId);
      if(found?.name) return found.name;
    }
    return mgb.name || "MUGEN Stage";
  }
  if(typeof ph === "object" && ph?.on) return "Photos";
  return "MilkDrop";
}

function partyStageMarkBgChanged(){
  if(!partyStage.snap && typeof document !== "undefined") partyStage.snap = partyStageSnapCapture();
  partyStage.backdropChanged = true;
}

function partyStageClearCyber(){
  if(typeof cyber === "object" && cyber?.on && typeof cyberOff === "function"){
    partyStage.startedCyber = false;
    cyberOff();
  }
}

function partyStageBailIfStale(myGen, snapBefore){
  if(myGen === partyStage.bgGen && partyStage.mounted && partyStage.on && snapBefore === partyStage.snap) return false;
  if(snapBefore && (!partyStage.mounted || !partyStage.on || (snapBefore !== partyStage.snap && !partyStage.backdropChanged))){
    partyStageRestoreBackdrop(snapBefore, partyStage.bgGen);
  }
  return true;
}

async function partyStagePickBackdrop(kind, id){
  if(!partyStage.mounted) return;
  const myGen = ++partyStage.bgGen;
  partyStageMarkBgChanged();
  const snapBefore = partyStage.snap;
  if(kind === "milk"){
    partyStageClearCyber();
    if(typeof bgUse === "function") await bgUse("milk");
    if(partyStageBailIfStale(myGen, snapBefore)) return;
    partyStageSyncBar();
    return;
  }
  if(kind === "preset"){
    partyStageClearCyber();
    if((typeof mgb === "object" && mgb?.on) || (typeof ph === "object" && ph?.on)){
      if(typeof bgUse === "function") await bgUse("milk");
      if(partyStageBailIfStale(myGen, snapBefore)) return;
    }
    if(typeof initViz === "function" && (typeof viz === "undefined" || !viz) && (typeof viz2d === "undefined" || !viz2d)){
      await initViz();
      if(partyStageBailIfStale(myGen, snapBefore)) return;
    }
    if(typeof stepPreset === "function") stepPreset(1);
    partyStageSyncBar();
    return;
  }
  if(kind === "mugen"){
    partyStageClearCyber();
    if(typeof id === "string" && id.startsWith("demo:")){
      if(typeof mugenUseDemo === "function") await mugenUseDemo(id.slice(5));
    } else if(typeof bgUse === "function"){
      await bgUse("mugen", id);
    }
    if(partyStageBailIfStale(myGen, snapBefore)) return;
    partyStageSyncBar();
    return;
  }
  if(kind === "photo"){
    partyStageClearCyber();
    if(typeof bgUse === "function") await bgUse("photo");
    if(partyStageBailIfStale(myGen, snapBefore)) return;
    partyStageSyncBar();
    return;
  }
  if(kind === "cyber"){
    if(typeof cyber === "object" && !cyber.on && !partyStage.snap?.wasCyber) partyStage.startedCyber = true;
    if(typeof cyberOn === "function") cyberOn();
    if(id && typeof cyberTrigger === "function") cyberTrigger(id);
    partyStageSyncBar();
    return;
  }
  if(kind === "glow"){
    const wasOn = typeof glowSt === "function" && !!glowSt()?.on;
    if(!wasOn && !partyStage.snap?.wasGlow) partyStage.startedGlow = true;
    else if(wasOn) partyStage.startedGlow = false;
    if(typeof glowSet === "function") glowSet(!wasOn);
    if(!wasOn && typeof glowBurst === "function") glowBurst(1.25);
    partyStageSyncBar();
  }
}

function partyStageCycleBackdrop(){
  if(typeof cyber === "object" && cyber?.on) return partyStagePickBackdrop("milk");
  const demos = typeof MUGEN_DEMO_STAGES !== "undefined" && Array.isArray(MUGEN_DEMO_STAGES) ? MUGEN_DEMO_STAGES : [];
  if(typeof mgb === "object" && mgb?.on){
    const idx = demos.findIndex(d => d.id === mgb.demoId);
    if(idx >= 0 && idx + 1 < demos.length) return partyStagePickBackdrop("mugen", "demo:" + demos[idx + 1].id);
    if(demos.length && idx === demos.length - 1) return partyStagePickBackdrop("cyber", "overdrive");
    return partyStagePickBackdrop("milk");
  }
  if(demos.length) return partyStagePickBackdrop("mugen", "demo:" + demos[0].id);
  return partyStagePickBackdrop("cyber", "overdrive");
}

function partyStageOpenBgMenu(ev){
  if(typeof showMenu !== "function") return;
  const demos = typeof MUGEN_DEMO_STAGES !== "undefined" && Array.isArray(MUGEN_DEMO_STAGES) ? MUGEN_DEMO_STAGES : [];
  const savedStages = typeof mgb === "object" && Array.isArray(mgb.list) ? mgb.list : [];
  const phCount = typeof ph === "object" && ph ? (ph.n || 0) : 0;
  showMenu(ev, [
    { hd:"STAGE BACKDROP" },
    { label:"MilkDrop Visualizer", on:() => !(typeof cyber === "object" && cyber?.on) && !(typeof mgb === "object" && mgb?.on) && !(typeof ph === "object" && ph?.on), fn:() => partyStagePickBackdrop("milk") },
    { label:"Next MilkDrop Preset", stay:true, fn:() => partyStagePickBackdrop("preset") },
    ...demos.map(d => ({ label:"Demo Stage: " + d.name, on:() => !(typeof cyber === "object" && cyber?.on) && typeof mgb === "object" && !!mgb.on && mgb.demoId === d.id, fn:() => partyStagePickBackdrop("mugen", "demo:" + d.id) })),
    ...savedStages.map(n => ({ label:"Stage: " + n, on:() => !(typeof cyber === "object" && cyber?.on) && typeof mgb === "object" && !!mgb.on && mgb.name === n, fn:() => partyStagePickBackdrop("mugen", n) })),
    ...(phCount ? [{ label:"Photos (" + phCount + ")", on:() => !(typeof cyber === "object" && cyber?.on) && typeof ph === "object" && !!ph.on, fn:() => partyStagePickBackdrop("photo") }] : []),
    { hr:1 },
    { hd:"GAME SHOW & EGG BACKDROPS" },
    { label:"Gibson 3D Overdrive", on:() => typeof cyber === "object" && !!cyber.on, fn:() => partyStagePickBackdrop("cyber", "overdrive") },
    { label:"Payphone2Shell (2600 Hz)", fn:() => partyStagePickBackdrop("cyber", "payphone") },
    { label:"The Glow Aura", stay:true, on:() => typeof glowSt === "function" && !!glowSt()?.on, fn:() => partyStagePickBackdrop("glow") }
  ]);
}

function partyStageToggleFs(){
  const docFs = typeof document !== "undefined" ? document.fullscreenElement : null;
  if(docFs){
    partyStage.fsOwned = false;
    try{ document.exitFullscreen?.()?.catch?.(() => {}); }catch{}
    partyStageSyncBar();
    return;
  }
  if(typeof streamer === "boolean" && streamer){
    if(typeof flash === "function") flash("Streamer mode is on - press F11 for full screen without showing the address");
    return;
  }
  const target = typeof document !== "undefined" ? (document.documentElement || document.body) : null;
  if(!target || typeof target.requestFullscreen !== "function"){
    if(typeof flash === "function") flash("Stage Mode already fills the window");
    return;
  }
  try{
    Promise.resolve(target.requestFullscreen()).then(() => {
      if(!partyStage.mounted || !partyStage.on){
        partyStage.fsOwned = false;
        try{ document.exitFullscreen?.()?.catch?.(() => {}); }catch{}
        return;
      }
      partyStage.fsOwned = true;
      partyStageSyncBar();
    }).catch(() => {
      if(typeof flash === "function") flash("Browser blocked fullscreen - Stage Mode already fills the window");
    });
  }catch{
    if(typeof flash === "function") flash("Browser blocked fullscreen - Stage Mode already fills the window");
  }
}

const partyStageMusic = {
  el:null,
  queue:[],
  idx:-1,
  playing:false,
  playGen:0,
  title:"",
  sourceLabel:"",
  spotPls:[],
  spotPlsLoaded:false,
  tab:"playlists",
  searchQuery:"",
  searchResults:[],
  searchBusy:false,
  searchTimer:0
};

function partyStageVol(){
  return clampNum(typeof masterVolScale === "function" ? masterVolScale() : 0.7, 0, 1, 0.7);
}

function partyStageSyncVol(){
  const mv = partyStageVol();
  if(partyStageMusic.el){ try{ partyStageMusic.el.volume = mv; }catch{} }
  if(daycutActiveAudio){ try{ daycutActiveAudio.volume = mv; }catch{} }
}

function partyStageEnsureAudioEl(){
  if(partyStageMusic.el) return partyStageMusic.el;
  if(typeof Audio !== "function") return null;
  const a = new Audio();
  a.hidden = true;
  a.preload = "auto";
  a.crossOrigin = "anonymous";
  a.volume = partyStageVol();
  try{ if(typeof document !== "undefined" && document.body?.appendChild) document.body.appendChild(a); }catch{}
  a.onended = () => {
    if(partyStageMusic.queue.length > 1 && partyStageMusic.playing){
      partyStageMusicPlayIdx((partyStageMusic.idx + 1) % partyStageMusic.queue.length);
      return;
    }
    partyStageMusic.playing = false;
    partyStageSyncBar();
    partyStageRenderMusicPop();
  };
  partyStageMusic.el = a;
  return a;
}

function partyStageStopJukebox(){
  partyStageMusic.playGen++;
  partyStageMusic.playing = false;
  if(partyStageMusic.el){
    try{ partyStageMusic.el.pause(); }catch{}
  }
}

async function partyStageMusicPlayTrack(tr, idxOverride = null){
  if(!tr) return;
  if(idxOverride != null) partyStageMusic.idx = idxOverride;
  const myGen = ++partyStageMusic.playGen;
  if(daycutActiveAudio){ try{ daycutActiveAudio.pause(); }catch{} }
  if(typeof loc === "object" && loc.on){
    try{ if(loc.midi && typeof midiPause === "function") midiPause(); else loc.el?.pause?.(); }catch{}
  }
  const hasSpot = typeof tok !== "undefined" && !!tok && typeof ctl === "object" && typeof ctl?.playCtx === "function";
  if(Number.isInteger(tr.localIdx) && tr.localIdx >= 0 && typeof locPlay === "function"){
    partyStageStopJukebox();
    partyStageMusic.queue = [];
    await locPlay(tr.localIdx).catch(() => {});
    partyStageSyncBar();
    partyStageRenderMusicPop();
    return;
  }
  if(hasSpot && tr.uri && String(tr.uri).startsWith("spotify:track:")){
    partyStageStopJukebox();
    partyStageMusic.queue = [];
    try{
      await ctl.playCtx({ uris:[tr.uri], offset:{ position:0 } }, "track", true);
    }catch{}
    partyStageSyncBar();
    partyStageRenderMusicPop();
    return;
  }
  const norm = typeof daycutNormalizeTrack === "function" ? daycutNormalizeTrack(tr, 0) : tr;
  partyStageMusic.title = norm.artist ? `${norm.artist} — ${norm.title}` : (norm.title || "Crate Track");
  partyStageMusic.playing = true;
  const el = partyStageEnsureAudioEl();
  if(el) el.volume = partyStageVol();
  partyStageSyncBar();
  partyStageRenderMusicPop();
  if(!norm.previewUrl && typeof daycutHydrateHeatPreviews === "function"){
    await daycutHydrateHeatPreviews([norm]).catch(() => {});
  }
  if(myGen !== partyStageMusic.playGen || !partyStageMusic.playing) return;
  if(el && norm.previewUrl && partyStageMusic.playing){
    try{
      el.volume = partyStageVol();
      el.src = norm.previewUrl;
      await el.play().catch(() => {});
    }catch{}
  }
  partyStageSyncBar();
  partyStageRenderMusicPop();
}

function partyStageMusicPlayIdx(i){
  const q = partyStageMusic.queue;
  if(!q.length) return;
  const idx = ((i % q.length) + q.length) % q.length;
  partyStageMusic.idx = idx;
  partyStageMusicPlayTrack(q[idx], idx);
}

function partyStageLoadQueueAndPlay(list, label, startIdx = 0){
  const clean = (Array.isArray(list) ? list : []).filter(Boolean);
  if(!clean.length) return;
  partyStageMusic.queue = clean;
  partyStageMusic.sourceLabel = label || "Stage Playlist";
  partyStageMusicPlayIdx(startIdx);
}

function partyStageMusicSnapshot(){
  const masked = typeof isSpoilerMasked === "function" && isSpoilerMasked();
  const isLoc = typeof loc === "object" && !!loc.on && Array.isArray(loc.q) && loc.q.length > 0;
  const locPlaying = isLoc && (loc.midi ? (typeof midiPl !== "undefined" && !!midiPl.playing) : !!(loc.el && !loc.el.paused && !loc.el.ended));
  const hasSpot = typeof tok !== "undefined" && !!tok && typeof S === "object" && !!(S.track || S.ctx);
  const spotPlaying = hasSpot && !!S.playing;
  if(locPlaying){
    const t = loc.q[loc.i];
    const lbl = t ? (typeof locS === "function" ? locS(t) : String(t.name || t.title || "Local Track")) : "Local Queue";
    return { kind:"local", playing:true, masked, label:masked ? "Track Masked" : lbl };
  }
  if(spotPlaying){
    const t = S.track;
    const lbl = t ? (t.artists ? `${t.artists} — ${t.name}` : (t.name || "Spotify")) : "Spotify";
    return { kind:"spotify", playing:true, masked, label:masked ? "Track Masked" : lbl };
  }
  if(partyStageMusic.playing){
    const lbl = partyStageMusic.title || partyStageMusic.sourceLabel || "Stage Mix";
    return { kind:"jukebox", playing:true, masked, label:masked ? "Track Masked" : lbl };
  }
  if(partyStageMusic.queue.length){
    const lbl = partyStageMusic.title || partyStageMusic.sourceLabel || "Stage Mix";
    return { kind:"jukebox", playing:false, masked, label:masked ? "Track Masked" : lbl };
  }
  if(isLoc){
    const t = loc.q[loc.i];
    const lbl = t ? (typeof locS === "function" ? locS(t) : String(t.name || t.title || "Local Track")) : "Local Queue";
    return { kind:"local", playing:false, masked, label:masked ? "Track Masked" : lbl };
  }
  if(hasSpot){
    const t = S.track;
    const lbl = t ? (t.artists ? `${t.artists} — ${t.name}` : (t.name || "Spotify")) : "Spotify";
    return { kind:"spotify", playing:false, masked, label:masked ? "Track Masked" : lbl };
  }
  return { kind:"idle", playing:false, masked, label:"Songs & Playlists" };
}

function partyStageMusicAction(act){
  const snap = partyStageMusicSnapshot();
  if(act === "toggle"){
    if(snap.kind === "local" && typeof locCtl === "object"){
      const curT = loc.q[loc.i >= 0 ? loc.i : 0];
      if(snap.playing) Promise.resolve(locCtl.pause?.()).catch(() => {});
      else if(curT?.file || curT?.midi || loc.el?.getAttribute?.("src")) Promise.resolve(locCtl.play?.()).catch(() => {});
      else if(typeof DAYCUT_STARTER_HEATS !== "undefined" && DAYCUT_STARTER_HEATS.length){
        partyStageLoadQueueAndPlay(DAYCUT_STARTER_HEATS[0].tracks, DAYCUT_STARTER_HEATS[0].label, 0);
      }
    }else if(snap.kind === "spotify" && typeof ctl === "object"){
      Promise.resolve(snap.playing ? ctl.pause?.() : ctl.play?.()).catch(() => {});
    }else if(snap.kind === "jukebox"){
      if(partyStageMusic.playing){
        partyStageStopJukebox();
      }else if(partyStageMusic.el && partyStageMusic.el.src){
        partyStageMusic.playing = true;
        partyStageMusic.el.play?.().catch(() => {});
      }else if(partyStageMusic.queue.length){
        partyStageMusicPlayIdx(Math.max(0, partyStageMusic.idx));
      }
    }else{
      const firstLoc = typeof loc === "object" && Array.isArray(loc.q) ? loc.q[loc.i >= 0 ? loc.i : 0] : null;
      if((firstLoc?.file || firstLoc?.midi) && typeof locPlay === "function"){
        locPlay(loc.i >= 0 ? loc.i : 0).catch(() => {});
      }else if(typeof tok !== "undefined" && tok && typeof ctl === "object" && typeof ctl.play === "function"){
        Promise.resolve(ctl.play()).catch(() => {});
      }else if(typeof DAYCUT_STARTER_HEATS !== "undefined" && DAYCUT_STARTER_HEATS.length){
        const crate = DAYCUT_STARTER_HEATS[0];
        const dealt = typeof daycutShuffleWithSeed === "function" ? daycutShuffleWithSeed(crate.tracks, Date.now()) : crate.tracks;
        partyStageLoadQueueAndPlay(dealt, crate.label, 0);
      }
    }
  }else if(act === "prev" || act === "next"){
    const dir = act === "prev" ? -1 : 1;
    const curT = typeof loc === "object" && Array.isArray(loc.q) ? loc.q[loc.i >= 0 ? loc.i : 0] : null;
    if(snap.kind === "local" && (curT?.file || curT?.midi) && typeof locStep === "function"){
      Promise.resolve(locStep(dir)).catch(() => {});
    }else if(snap.kind === "spotify" && typeof ctl === "object"){
      Promise.resolve(dir < 0 ? ctl.prev?.() : ctl.next?.()).catch(() => {});
    }else if(partyStageMusic.queue.length){
      partyStageMusicPlayIdx((partyStageMusic.idx < 0 ? 0 : partyStageMusic.idx) + dir);
    }else if(typeof DAYCUT_STARTER_HEATS !== "undefined" && DAYCUT_STARTER_HEATS.length){
      const crate = DAYCUT_STARTER_HEATS[0];
      partyStageLoadQueueAndPlay(crate.tracks, crate.label, 0);
    }
  }
  partyStageSyncBar();
  partyStageRenderMusicPop();
}

function partyStageEnsureSpotPlaylists(){
  if(partyStageMusic.spotPlsLoaded || typeof tok === "undefined" || !tok || typeof api !== "function") return;
  partyStageMusic.spotPlsLoaded = true;
  api("/me/playlists?limit=25").then(res => {
    partyStageMusic.spotPls = Array.isArray(res?.items) ? res.items : [];
    partyStageRenderMusicPop();
  }).catch(() => {});
}

async function partyStagePlayPlaylistSource(kind, id, label){
  const hasSpot = typeof tok !== "undefined" && !!tok && typeof api === "function" && typeof ctl === "object";
  if(kind === "locpl" && typeof locPlaylistsGet === "function"){
    const pl = locPlaylistsGet().find(p => p && p.id === id);
    const list = Array.isArray(pl?.tracks) ? pl.tracks : [];
    if(hasSpot && list.some(t => t?.uri && String(t.uri).startsWith("spotify:track:"))){
      const uris = list.map(t => t.uri).filter(u => u && String(u).startsWith("spotify:track:")).slice(0, 50);
      partyStageStopJukebox();
      try{ await ctl.playCtx({ uris, offset:{ position:0 } }, "list", true); }catch{}
    }else{
      const q = typeof loc === "object" && Array.isArray(loc.q) ? loc.q : [];
      const mapped = list.map(t => {
        const k = typeof locPlaylistTrackKey === "function" ? locPlaylistTrackKey(t) : String(t.key || t.uri || "");
        const qIdx = k ? q.findIndex(lt => (typeof locPlaylistTrackKey === "function" ? locPlaylistTrackKey(lt) : lt?.uri) === k) : -1;
        return qIdx >= 0 ? { ...t, localIdx:qIdx } : t;
      });
      if(mapped.length) partyStageLoadQueueAndPlay(mapped, pl?.name || label, 0);
    }
  }else if(kind === "favs" && typeof locFavsGet === "function"){
    const list = Object.values(locFavsGet() || {});
    if(list.length){
      const spotUris = list.map(t => t.uri).filter(u => u && String(u).startsWith("spotify:track:")).slice(0, 50);
      if(hasSpot && spotUris.length === list.length){
        partyStageStopJukebox();
        try{ await ctl.playCtx({ uris:spotUris, offset:{ position:0 } }, "list", true); }catch{}
      }else{
        partyStageLoadQueueAndPlay(list, "Favorites", 0);
      }
    }
  }else if(kind === "local" && typeof loc === "object" && Array.isArray(loc.q) && loc.q.length && typeof locPlay === "function"){
    partyStageStopJukebox();
    await locPlay(0).catch(() => {});
  }else if(kind === "spot_liked" && hasSpot){
    const lk = await api("/me/tracks?limit=40").catch(() => null);
    const uris = (lk?.items || []).map(x => x?.track?.uri).filter(Boolean);
    if(uris.length){
      partyStageStopJukebox();
      await ctl.playCtx({ uris, offset:{ position:0 } }, "list", true).catch(() => {});
    }
  }else if(kind === "spot_pl" && hasSpot && id){
    partyStageStopJukebox();
    await ctl.playCtx({ context_uri:"spotify:playlist:" + id }, "list", true).catch(() => {});
  }else if(kind === "crate" && typeof DAYCUT_STARTER_HEATS !== "undefined"){
    const crate = DAYCUT_STARTER_HEATS.find(h => h.id === id) || DAYCUT_STARTER_HEATS[0];
    if(crate?.tracks?.length){
      const shuffled = typeof daycutShuffleWithSeed === "function" ? daycutShuffleWithSeed(crate.tracks, Date.now()) : crate.tracks;
      partyStageLoadQueueAndPlay(shuffled, crate.label, 0);
    }
  }
  partyStageSyncBar();
  partyStageRenderMusicPop();
}

function partyStageRenderMusicPop(){
  const host = typeof $ === "function" ? $("#setupBody") : null;
  let pop = (host && typeof host.contains === "function" ? host.querySelector?.("#pg_st_music_pop") : null) || (typeof $ === "function" ? $("#pg_st_music_pop") : null);
  if(pop && !pop.dataset?.pgStagePopBuilt) pop = null;
  if(!pop || pop.hidden) return;
  const popEl = sel => (typeof $ === "function" ? $(sel) : null) || (typeof pop.querySelector === "function" ? pop.querySelector(sel) : null);
  const snap = partyStageMusicSnapshot();
  const nowEl = popEl("#pg_st_mp_now");
  if(nowEl) nowEl.textContent = snap.playing ? `Now Playing: ${snap.label}` : `Stage Audio: ${snap.label}`;
  const togB = popEl("#pg_st_mp_toggle");
  if(togB) togB.textContent = snap.playing ? "❚❚ Pause" : "▶ Play";
  [["playlists", "#pg_st_mp_t_playlists"], ["tracks", "#pg_st_mp_t_tracks"], ["search", "#pg_st_mp_t_search"]].forEach(([tabId, sel]) => {
    const b = popEl(sel);
    if(b) b.classList?.toggle?.("on", partyStageMusic.tab === tabId);
  });
  const body = popEl("#pg_st_mp_body");
  if(!body) return;
  body.textContent = "";

  const isDaycut = partyStage.game === "daycut" && typeof partyStage.dealPlaylistFn === "function";
  const addRow = (title, sub, acts) => {
    const row = document.createElement("div"); row.className = "pg_st_mp_row";
    const info = document.createElement("div"); info.className = "pg_st_mp_meta";
    const tEl = document.createElement("div"); tEl.className = "pg_st_mp_t"; tEl.textContent = title;
    const sEl = document.createElement("div"); sEl.className = "pg_st_mp_s"; sEl.textContent = sub;
    info.append(tEl, sEl);
    const btnGrp = document.createElement("div"); btnGrp.className = "pg_st_mp_btns";
    acts.forEach(a => {
      const btn = document.createElement("button"); btn.type = "button";
      btn.textContent = a.label;
      if(a.primary) btn.className = "on";
      btn.onclick = a.fn;
      btnGrp.appendChild(btn);
    });
    row.append(info, btnGrp);
    body.appendChild(row);
  };

  if(partyStageMusic.tab === "search"){
    const q = partyStageMusic.searchQuery.trim().toLowerCase();
    if(!q){
      const hint = document.createElement("div"); hint.className = "pg_st_mp_empty";
      hint.textContent = "Type a song, artist, or playlist above to search Local Files, Spotify & Crates.";
      body.appendChild(hint);
      return;
    }
    if(partyStageMusic.searchBusy && !partyStageMusic.searchResults.length){
      const msg = document.createElement("div"); msg.className = "pg_st_mp_empty"; msg.textContent = "Searching…";
      body.appendChild(msg);
      return;
    }
    const res = partyStageMusic.searchResults;
    if(!res.length){
      const empty = document.createElement("div"); empty.className = "pg_st_mp_empty"; empty.textContent = "No matching tracks found.";
      body.appendChild(empty);
      return;
    }
    res.slice(0, 24).forEach(tr => {
      addRow(tr.title || "Track", `${tr.artist || ""}${tr.sourceLabel ? " · " + tr.sourceLabel : ""}`, [
        { label:"▶ Play", primary:true, fn:() => partyStageMusicPlayTrack(tr) }
      ]);
    });
    return;
  }

  if(partyStageMusic.tab === "tracks"){
    if(typeof loc === "object" && Array.isArray(loc.q) && loc.q.length && snap.kind !== "jukebox"){
      loc.q.slice(0, 80).forEach((t, i) => {
        const nm = t.name || t.title || ("Track " + (i + 1));
        const ar = t.artists || t.artist || "Local Audio";
        addRow(nm, ar + (loc.on && loc.i === i ? " · Current" : ""), [
          { label:loc.on && loc.i === i && snap.playing ? "Playing" : "▶ Play", primary:loc.on && loc.i === i, fn:() => { partyStageStopJukebox(); if(typeof locPlay === "function") locPlay(i).catch(() => {}); } }
        ]);
      });
      return;
    }
    const qList = partyStageMusic.queue.length
      ? partyStageMusic.queue
      : (typeof DAYCUT_STARTER_HEATS !== "undefined" && DAYCUT_STARTER_HEATS[0]?.tracks ? DAYCUT_STARTER_HEATS[0].tracks : []);
    qList.slice(0, 50).forEach((t, i) => {
      const active = snap.kind === "jukebox" && partyStageMusic.idx === i;
      addRow(t.title || t.name || ("Track " + (i + 1)), t.artist || t.artists || "", [
        { label:active && snap.playing ? "Playing" : "▶ Play", primary:active, fn:() => { if(!partyStageMusic.queue.length) partyStageMusic.queue = qList; partyStageMusicPlayIdx(i); } }
      ]);
    });
    return;
  }

  // "playlists" tab
  const locPls = typeof locPlaylistsGet === "function" ? locPlaylistsGet() : [];
  locPls.forEach(p => {
    if(!p || !p.id) return;
    const cnt = Array.isArray(p.tracks) ? p.tracks.length : 0;
    const acts = [{ label:"▶ Play", primary:true, fn:() => partyStagePlayPlaylistSource("locpl", p.id, p.name) }];
    if(isDaycut) acts.push({ label:"✂ Deal", fn:() => { partyStageToggleMusicPop(false); partyStage.dealPlaylistFn("locpl:" + p.id); } });
    addRow(`♪ ${p.name || "Local Playlist"}`, `Local Playlist · ${cnt} tracks`, acts);
  });
  const favCount = typeof locFavsGet === "function" ? Object.keys(locFavsGet() || {}).length : 0;
  if(favCount > 0){
    const acts = [{ label:"▶ Play", primary:true, fn:() => partyStagePlayPlaylistSource("favs", "__favs__", "Favorites") }];
    if(isDaycut) acts.push({ label:"✂ Deal", fn:() => { partyStageToggleMusicPop(false); partyStage.dealPlaylistFn("__favs__"); } });
    addRow("★ Favorites", `${favCount} starred tracks`, acts);
  }
  if(typeof loc === "object" && Array.isArray(loc.q) && loc.q.length){
    const acts = [{ label:"▶ Play", primary:true, fn:() => partyStagePlayPlaylistSource("local", "__local__", "Local Queue") }];
    if(isDaycut) acts.push({ label:"✂ Deal", fn:() => { partyStageToggleMusicPop(false); partyStage.dealPlaylistFn("__local__"); } });
    addRow("♫ Local Queue", `${loc.q.length} loaded audio files`, acts);
  }
  if(typeof tok !== "undefined" && tok){
    partyStageEnsureSpotPlaylists();
    const lActs = [{ label:"▶ Play", primary:true, fn:() => partyStagePlayPlaylistSource("spot_liked", "__liked__", "Spotify Liked Songs") }];
    if(isDaycut) lActs.push({ label:"✂ Deal", fn:() => { partyStageToggleMusicPop(false); partyStage.dealPlaylistFn("__liked__"); } });
    addRow("♥ Spotify Liked Songs", "Your saved Spotify library", lActs);
    partyStageMusic.spotPls.forEach(p => {
      if(!p?.id) return;
      const acts = [{ label:"▶ Play", fn:() => partyStagePlayPlaylistSource("spot_pl", p.id, p.name) }];
      if(isDaycut) acts.push({ label:"✂ Deal", fn:() => { partyStageToggleMusicPop(false); partyStage.dealPlaylistFn(p.id); } });
      addRow(p.name || "Spotify Playlist", `${p.tracks?.total || 0} tracks · Spotify`, acts);
    });
  }
  if(typeof DAYCUT_STARTER_HEATS !== "undefined"){
    DAYCUT_STARTER_HEATS.slice(0, 6).forEach(h => {
      const acts = [{ label:"▶ Play", fn:() => partyStagePlayPlaylistSource("crate", h.id, h.label) }];
      if(isDaycut) acts.push({ label:"✂ Deal", fn:() => { partyStageToggleMusicPop(false); partyStage.dealPlaylistFn("__crate__:" + h.id); } });
      addRow(`📀 ${h.label}`, `${h.tracks.length} curated hits · Built-in Crate`, acts);
    });
  }
  if(typeof locPick === "function"){
    addRow("Open Audio Files…", "Load local MP3 / FLAC / OGG / MID files", [
      { label:"Browse Files…", fn:() => locPick(false) }
    ]);
  }
}

async function partyStageRunMusicSearch(qStr){
  partyStageMusic.searchQuery = String(qStr || "");
  const q = partyStageMusic.searchQuery.trim().toLowerCase();
  if(!q){
    partyStageMusic.searchResults = [];
    partyStageMusic.searchBusy = false;
    partyStageRenderMusicPop();
    return;
  }
  const hits = [], seen = new Set();
  const pushHit = item => {
    const k = String(item.uri || (item.title + "|" + item.artist)).toLowerCase();
    if(seen.has(k)) return;
    seen.add(k);
    hits.push(item);
  };
  if(typeof loc === "object" && Array.isArray(loc.q)){
    loc.q.forEach((t, i) => {
      const nm = t.name || t.title || "";
      const ar = t.artists || t.artist || "";
      if(`${nm} ${ar}`.toLowerCase().includes(q)){
        pushHit({ title:nm, artist:ar, localIdx:i, sourceLabel:"Local Queue" });
      }
    });
  }
  if(typeof DAYCUT_STARTER_HEATS !== "undefined"){
    DAYCUT_STARTER_HEATS.forEach(h => h.tracks.forEach(t => {
      if(`${t.title} ${t.artist} ${t.album || ""}`.toLowerCase().includes(q)){
        pushHit({ ...t, sourceLabel:h.label });
      }
    }));
  }
  partyStageMusic.searchResults = hits;
  partyStageMusic.searchBusy = true;
  partyStageRenderMusicPop();
  const myQuery = partyStageMusic.searchQuery;
  try{
    if(typeof tok !== "undefined" && tok && typeof api === "function"){
      const sr = await api("/search?type=track&limit=10&q=" + encodeURIComponent(myQuery)).catch(() => null);
      if(partyStageMusic.searchQuery !== myQuery) return;
      (sr?.tracks?.items || []).forEach(it => {
        if(it?.uri) pushHit({ uri:it.uri, title:it.name, artist:(it.artists || []).map(a => a.name).join(", "), sourceLabel:"Spotify" });
      });
    }else if(typeof daycutSearchItunes === "function"){
      const itHits = await daycutSearchItunes(myQuery, { limit:10, sourceLabel:"Catalog" }).catch(() => []);
      if(partyStageMusic.searchQuery !== myQuery) return;
      itHits.forEach(pushHit);
    }
  }finally{
    if(partyStageMusic.searchQuery === myQuery){
      partyStageMusic.searchBusy = false;
      partyStageRenderMusicPop();
    }
  }
}

function partyStageEnsureMusicPop(){
  if(typeof $ !== "function" || typeof document === "undefined") return null;
  const host = $("#setupBody");
  if(!host) return null;
  let pop = $("#pg_st_music_pop");
  if(pop && (!pop.dataset?.pgStagePopBuilt || (typeof host.contains === "function" ? !host.contains(pop) : (Array.isArray(host.children) && !host.children.includes(pop))))){
    pop = null;
  }
  if(!pop){
    pop = document.createElement("div");
    pop.id = "pg_st_music_pop";
    pop.className = "pg_st_music_pop";
    pop.dataset.pgStagePopBuilt = "1";
    pop.hidden = true;
    pop.setAttribute?.("role", "dialog");
    pop.setAttribute?.("aria-label", "Stage Music & Playlists");
    const mkBtn = (id, txt, fn, cls = "") => {
      const b = document.createElement("button");
      b.type = "button"; b.id = id; b.textContent = txt;
      if(cls) b.className = cls;
      b.onclick = fn;
      return b;
    };
    const hd = document.createElement("div"); hd.className = "pg_st_mp_hd";
    const now = document.createElement("span"); now.id = "pg_st_mp_now"; now.className = "pg_st_mp_now"; now.textContent = "Stage Audio";
    const ctrl = document.createElement("span"); ctrl.className = "pg_st_mp_ctrl";
    ctrl.append(
      mkBtn("pg_st_mp_prev", "⏮", () => partyStageMusicAction("prev")),
      mkBtn("pg_st_mp_toggle", "▶ Play", () => partyStageMusicAction("toggle")),
      mkBtn("pg_st_mp_next", "⏭", () => partyStageMusicAction("next")),
      mkBtn("pg_st_mp_close", "✕", () => partyStageToggleMusicPop(false))
    );
    hd.append(now, ctrl);

    const tools = document.createElement("div"); tools.className = "pg_st_mp_tools";
    const tabs = document.createElement("div"); tabs.className = "pg_st_mp_tabs";
    tabs.append(
      mkBtn("pg_st_mp_t_playlists", "Playlists & Crates", () => { partyStageMusic.tab = "playlists"; partyStageRenderMusicPop(); }, "on"),
      mkBtn("pg_st_mp_t_tracks", "Queue", () => { partyStageMusic.tab = "tracks"; partyStageRenderMusicPop(); }),
      mkBtn("pg_st_mp_t_search", "Search", () => { partyStageMusic.tab = "search"; partyStageRenderMusicPop(); })
    );
    const inp = document.createElement("input");
    inp.type = "search"; inp.id = "pg_st_mp_search"; inp.className = "pg_st_mp_search";
    inp.placeholder = "Search song or artist…"; inp.autocomplete = "off";
    inp.oninput = () => {
      if(partyStageMusic.tab !== "search" && inp.value.trim()) partyStageMusic.tab = "search";
      clearTimeout(partyStageMusic.searchTimer);
      partyStageMusic.searchTimer = setTimeout(() => partyStageRunMusicSearch(inp.value), 180);
    };
    inp.onkeydown = e => {
      if(e.key === "Escape"){ e.stopPropagation(); partyStageToggleMusicPop(false); }
    };
    tools.append(tabs, inp);

    const body = document.createElement("div"); body.id = "pg_st_mp_body"; body.className = "pg_st_mp_body";
    pop.append(hd, tools, body);
    const bar = $("#pg_stage_bar");
    if(bar && bar.nextSibling && typeof host.insertBefore === "function") host.insertBefore(pop, bar.nextSibling);
    else host.append?.(pop);
  }
  return pop;
}

function partyStageToggleMusicPop(force){
  const pop = partyStageEnsureMusicPop();
  if(!pop) return;
  const open = typeof force === "boolean" ? force : !!pop.hidden;
  pop.hidden = !open;
  if(typeof $ === "function") $("#pg_st_songs")?.classList?.toggle?.("on", open);
  if(open){
    partyStageEnsureSpotPlaylists();
    partyStageRenderMusicPop();
  }
}

function partyStageBarEnsure(){
  if(typeof document === "undefined") return null;
  const host = typeof $ === "function" ? $("#setupBody") : null;
  if(!host) return null;
  let bar = typeof $ === "function" ? $("#pg_stage_bar") : null;
  if(bar && (!bar.dataset?.pgStageBuilt || (typeof host.contains === "function" ? !host.contains(bar) : (Array.isArray(host.children) && !host.children.includes(bar))))){
    bar = null;
  }
  if(!bar){
    bar = document.createElement("div");
    bar.id = "pg_stage_bar";
    bar.dataset.pgHostOnly = "1";
    bar.dataset.pgStageBuilt = "1";
    const brand = document.createElement("div");
    brand.className = "pg_st_brand";
    const dot = document.createElement("i");
    dot.className = "pg_st_dot";
    const ttl = document.createElement("b");
    ttl.id = "pg_st_title";
    brand.append(dot, ttl);

    const acts = document.createElement("div");
    acts.className = "pg_st_acts";
    const mk = (id, txt, fn, cls) => {
      const b = document.createElement("button");
      b.type = "button";
      b.id = id;
      b.textContent = txt;
      if(cls) b.className = cls;
      b.onclick = ev => { ev?.stopPropagation?.(); fn(ev); };
      return b;
    };
    const isPhone = partyStageIsPhone();
    const musicGrp = document.createElement("span");
    musicGrp.id = "pg_st_music";
    musicGrp.className = "pg_st_music";
    const mPrev = mk("pg_st_prev", "⏮", () => partyStageMusicAction("prev"), "pg_st_mbtn");
    const mPlay = mk("pg_st_play", "▶", () => partyStageMusicAction("toggle"), "pg_st_mbtn");
    const mNext = mk("pg_st_next", "⏭", () => partyStageMusicAction("next"), "pg_st_mbtn");
    const mSongs = mk("pg_st_songs", isPhone ? "♪ Songs" : "♪ Songs & Playlists ▾", () => partyStageToggleMusicPop(), "pg_st_songs");
    mPrev.title = "Previous track";
    mPlay.title = "Play / Pause track";
    mNext.title = "Next track";
    mSongs.title = "Change song or playlist without exiting Stage Mode";
    musicGrp.append(mPrev, mPlay, mNext, mSongs);

    const twGrp = document.createElement("span");
    twGrp.id = "pg_st_tw_grp";
    twGrp.className = "pg_st_tw_grp";
    twGrp.hidden = true;
    const twStat = document.createElement("span");
    twStat.id = "pg_st_tw_stat";
    twStat.className = "pg_st_tw_stat";
    twStat.textContent = "TWITCH: OFF";
    twGrp.append(
      twStat,
      mk("pg_st_tw_pause", isPhone ? "Pause" : "Pause Chat", () => {
        if(typeof twitchShow === "object" && twitchShow) twitchShow.setPaused(!twitchShow.getStatus().gate.paused);
      }),
      mk("pg_st_tw_setup", isPhone ? "Twitch" : "Twitch Setup", () => {
        partyStageSet(false);
        if(typeof twitchShow === "object" && twitchShow){
          twitchShow.getConfig().panelOpen = true;
          const p = $("#tw_host_panel");
          if(p) p.hidden = false;
          $("#tw_channel")?.focus?.();
        }
      }),
      mk("pg_st_tw_disc", isPhone ? "Disc TW" : "Disconnect TW", () => {
        if(typeof twitchShow === "object" && twitchShow){
          twitchShow.disconnectChat();
          twitchShow.disconnectChannelPoints();
        }
      }, "pg_st_close")
    );
    const expBtn = mk("pg_st_expand", "⋯", () => {
      const b = $("#pg_stage_bar");
      if(!b) return;
      const on = b.classList.toggle("expanded");
      expBtn.setAttribute("aria-expanded", on ? "true" : "false");
    }, "pg_st_expand");
    expBtn.title = "Expand Stage controls (Music, Backdrop, Theme, Exit)";
    expBtn.setAttribute("aria-expanded", "false");
    const dcBtn = mk("pg_st_discord", "Discord", () => discordVoiceSetOpen(!discordVoice.on), "pg_st_discord" + (discordVoice.on ? " on" : ""));
    dcBtn.title = "Toggle live Discord Voice & Spotlight Overlay";
    dcBtn.setAttribute("aria-pressed", discordVoice.on ? "true" : "false");
    const nextBgBtn = mk("pg_st_nextbg", "›", () => partyStageCycleBackdrop(), "pg_st_sec");
    nextBgBtn.title = "Cycle next backdrop";
    const fsBtn = mk("pg_st_fs", isPhone ? "FS" : "⛶", () => partyStageToggleFs(), "pg_st_sec");
    fsBtn.title = "Toggle Fullscreen";
    const exitBtn = mk("pg_st_exit", "Exit", () => partyStageSet(false), "pg_st_exit pg_st_sec");
    exitBtn.title = "Exit Stage Mode [Esc]";
    const closeBtn = mk("pg_st_close", "✕", () => { if(typeof partyStage.closeFn === "function") partyStage.closeFn(); }, "pg_st_close");
    closeBtn.title = "Close Game";
    acts.append(
      twGrp,
      mk("pg_st_bg", "BG: MilkDrop", ev => partyStageOpenBgMenu(ev), "pg_st_sec"),
      nextBgBtn,
      mk("pg_st_theme", "Theme", () => { if(typeof nextTheme === "function") nextTheme(); }, "pg_st_sec"),
      mk("pg_st_scrim", isPhone ? "Balanced" : "Scrim: Balanced", () => partyStageCycleScrim(), "pg_st_sec"),
      fsBtn,
      exitBtn,
      expBtn,
      dcBtn,
      closeBtn
    );
    bar.append(brand, musicGrp);
    if(typeof renderVolPillHtml === "function"){
      const vw = document.createElement("span");
      vw.innerHTML = renderVolPillHtml("pg_st_vol", { cls:"da_vol_compact pg_st_vol", title:"Master volume", ariaLabel:"Master volume" });
      if(vw.firstElementChild) bar.append(vw.firstElementChild);
    }
    bar.append(acts);
    host.prepend?.(bar);
    if(typeof wireVolPill === "function") wireVolPill(bar, "pg_st_vol");
    partyStageEnsureMusicPop();
  }
  return bar;
}

function partyStageSyncBar(){
  if(typeof $ !== "function") return;
  const barEl = sel => $(sel);
  const isPhone = partyStageIsPhone();
  const ttl = barEl("#pg_st_title");
  if(ttl) ttl.textContent = PARTY_STAGE_GAMES[partyStage.game] || "GAME SHOW STAGE";
  const mSnap = partyStageMusicSnapshot();
  const plBtn = barEl("#pg_st_play");
  if(plBtn){
    plBtn.textContent = mSnap.playing ? "❚❚" : "▶";
    plBtn.classList?.toggle?.("on", !!mSnap.playing);
  }
  const sngBtn = barEl("#pg_st_songs");
  if(sngBtn){
    const rawLbl = mSnap.masked
      ? "♪ Track Masked"
      : (mSnap.kind !== "idle" && mSnap.label ? ("♪ " + mSnap.label) : "♪ Songs");
    const maxLen = isPhone ? 13 : 18;
    const clipped = rawLbl.length > maxLen ? rawLbl.slice(0, maxLen - 1) + "…" : rawLbl;
    sngBtn.textContent = isPhone ? clipped : clipped + " ▾";
    sngBtn.title = mSnap.masked ? "Current track hidden during Mystery Round" : (mSnap.label || "Change song or playlist");
  }
  const dcBtn = barEl("#pg_st_discord");
  if(dcBtn){
    dcBtn.classList?.toggle?.("on", !!discordVoice.on);
    dcBtn.setAttribute?.("aria-pressed", discordVoice.on ? "true" : "false");
  }
  const twGrp = barEl("#pg_st_tw_grp");
  if(twGrp){
    const hasTw = typeof twitchShow === "object" && twitchShow && (twitchShow.isActive() || twitchShow.isConsentPending());
    twGrp.hidden = !hasTw;
    if(hasTw){
      const snap = twitchShow.getStatus();
      const twStat = barEl("#pg_st_tw_stat");
      if(twStat){
        const cSt = snap.chat.status;
        const pSt = snap.points.status;
        let lbl = snap.gate.paused ? "CHAT: PAUSED" : ("CHAT: " + cSt);
        if(pSt !== "OFF" && pSt !== "CLOSED") lbl += " | CP: " + pSt;
        twStat.textContent = lbl;
      }
      const pBtn = barEl("#pg_st_tw_pause");
      if(pBtn){
        pBtn.textContent = snap.gate.paused ? (isPhone ? "Resume" : "Resume Chat") : (isPhone ? "Pause" : "Pause Chat");
        pBtn.classList.toggle("on", !!snap.gate.paused);
      }
    }
  }
  const bgBtn = barEl("#pg_st_bg");
  if(bgBtn){
    const rawBg = partyStageBgLabel();
    bgBtn.textContent = "BG: " + (isPhone && rawBg.length > 14 ? rawBg.slice(0, 13) + "..." : rawBg);
  }
  const scBtn = barEl("#pg_st_scrim");
  const scLabel = partyStageScrimObj().label;
  if(scBtn) scBtn.textContent = isPhone ? scLabel : ("Scrim: " + scLabel);
  const fsBtn = barEl("#pg_st_fs");
  const isFs = typeof document !== "undefined" && !!document.fullscreenElement;
  if(fsBtn){
    fsBtn.textContent = isPhone ? (isFs ? "No FS" : "FS") : (isFs ? "⤡" : "⛶");
    fsBtn.title = isFs ? "Exit Fullscreen" : "Fullscreen";
    fsBtn.classList.toggle("on", isFs);
  }
  const exBtn = barEl("#pg_st_exit");
  if(exBtn) exBtn.textContent = "Exit";
  const togBtn = partyStage.toggleBtnId ? $("#" + partyStage.toggleBtnId) : null;
  if(togBtn){
    const hint = typeof partyStage.keyHint === "function" ? partyStage.keyHint() : "F";
    togBtn.classList.toggle("on", partyStage.on);
    togBtn.textContent = partyStage.on
      ? (isPhone ? "Exit Stage" : `Exit Stage [${hint}]`)
      : (isPhone ? "Stage Mode" : `Stage Mode [${hint}]`);
  }
}

function partyStageOnKeyDown(e){
  if(!partyStage.mounted || typeof $ !== "function" || !$("#setup")?.classList?.contains("show")) return;
  if(partyStage.wrapId && !$("#" + partyStage.wrapId)){
    partyStageUnmount();
    return;
  }
  if($("#menu")?.style?.display === "block") return;
  if(typeof isAddToPlaylistPopoverOpen === "function" && isAddToPlaylistPopoverOpen()) return;
  if(typeof tips === "object" && tips?.on) return;
  if(typeof DEMO_RIDE_STATE === "object" && DEMO_RIDE_STATE.active) return;
  if(e.key === "Escape" && partyStage.on){
    e.preventDefault();
    e.stopImmediatePropagation?.();
    const mp = $("#pg_st_music_pop");
    if(mp && !mp.hidden){
      partyStageToggleMusicPop(false);
      return;
    }
    partyStageSet(false);
    return;
  }
  if(!e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat && !isEditableTarget(e.target) && (e.key === "f" || e.key === "F")){
    if(typeof partyStage.allowFKey === "function" && !partyStage.allowFKey(e)) return;
    e.preventDefault();
    e.stopImmediatePropagation?.();
    partyStageSet(!partyStage.on);
  }
}

function partyStageOnDocPointerDown(e){
  if(!partyStage.mounted || !partyStage.on || typeof $ !== "function") return;
  const pop = $("#pg_st_music_pop");
  if(!pop || pop.hidden) return;
  const t = e?.target;
  if(!t || pop.contains?.(t)) return;
  const songsBtn = $("#pg_st_songs");
  if(songsBtn && (t === songsBtn || songsBtn.contains?.(t))) return;
  partyStageToggleMusicPop(false);
}

function partyStageOnFsChange(){
  if(typeof document !== "undefined" && !document.fullscreenElement) partyStage.fsOwned = false;
  partyStageSyncBar();
}

function partyStageOnPageHide(e){
  if(partyStage.backdropChanged && partyStage.snap) partyStageRestoreRawLs(partyStage.snap);
  if(e?.persisted) partyStageUnmount();
}

function partyStageSet(v){
  const want = !!v;
  if(want && !partyStage.mounted) return false;
  const body = typeof document !== "undefined" ? document.body : null;
  if(want === partyStage.on && (!body || body.classList.contains("pgstage") === want) && (want || !partyStage.backdropChanged)){
    partyStageSyncBar();
    return partyStage.on;
  }
  if(want){
    if(typeof twitchShowIsConsentPending === "function" && twitchShowIsConsentPending()){
      if(typeof flash === "function") flash("Finish or cancel Twitch sign-in before entering Stage Mode", true);
      return false;
    }
    partyStageDetachHostRoot();
    if(typeof stage === "number" && stage && typeof setStage === "function") setStage(false);
    if(typeof fill === "boolean" && fill && typeof setFill === "function") setFill(false);
    if(typeof sngStageOn === "function" && sngStageOn() && typeof setSingStage === "function") setSingStage(false);
    if(typeof vpSt === "object" && vpSt?.stage && typeof vpSetStage === "function") vpSetStage(false);
    if(typeof idle === "boolean" && idle && typeof idleSet === "function") idleSet(false);
    if(!partyStage.snap) partyStage.snap = partyStageSnapCapture();
    const fsEl = typeof document !== "undefined" ? document.fullscreenElement : null;
    const inStackFs = !!(fsEl && (fsEl === (typeof $ === "function" ? $("#vizhole") : null) || (typeof $ === "function" && $("#stack")?.contains?.(fsEl))));
    if(inStackFs){
      partyStage.fsOwned = false;
      try{ document.exitFullscreen?.()?.catch?.(() => {}); }catch{}
      if(typeof $ === "function" && body){
        for(const id of ["menu", "setup"]){
          const el = $("#" + id);
          if(el && el.parentElement !== body) body.append(el);
        }
      }
    }
    partyStage.on = true;
    if(body?.classList){
      body.classList.add("pgstage");
      if(partyStage.game) body.classList.add("pgstage-" + partyStage.game);
    }
    partyStageApplyScrim();
    try{
      if(typeof wall === "boolean" && !wall && $("#mdc") && $("#mdo") && $("#wall")) $("#wall").prepend($("#mdc"), $("#mdo"));
      if(!(typeof mgb === "object" && mgb?.on) && !(typeof ph === "object" && ph?.on) && !(typeof cyber === "object" && cyber?.on)){
        const savedBg = typeof LS === "object" && LS?.get ? LS.get("ra_bg") : "";
        const willRestore = (savedBg === "photo" && typeof ph === "object" && !ph?.on && ph?.n)
          || (savedBg !== "photo" && typeof mgb === "object" && mgb?.name && !mgb.on && (mgb.name.startsWith("demo:") || (Array.isArray(mgb.list) && mgb.list.includes(mgb.name))));
        if(willRestore) partyStageMarkBgChanged();
        if(typeof bgRestore === "function") bgRestore();
        if(typeof initViz === "function" && (typeof viz === "undefined" || !viz) && (typeof viz2d === "undefined" || !viz2d) && !(typeof mgb === "object" && mgb?.on) && !(typeof ph === "object" && ph?.on) && !(typeof cyber === "object" && cyber?.on)) Promise.resolve(initViz()).catch(() => {});
      }
      if(typeof sizeViz === "function") sizeViz();
    }catch{}
    if(typeof fsHudHide === "function") fsHudHide();
    partyStageBarEnsure();
    partyStageSyncBar();
    return true;
  }
  partyStage.on = false;
  if(typeof $ === "function") partyStageToggleMusicPop(false);
  if(body?.classList){
    body.classList.remove("pgstage");
    for(const g of Object.keys(PARTY_STAGE_GAMES)) body.classList.remove("pgstage-" + g);
  }
  partyStageApplyScrim();
  try{ const mn = typeof $ === "function" ? $("#menu") : null; if(mn) mn.style.display = "none"; }catch{}
  if(partyStage.fsOwned && typeof document !== "undefined" && document.fullscreenElement){
    partyStage.fsOwned = false;
    try{ document.exitFullscreen?.()?.catch?.(() => {}); }catch{}
  }
  if(partyStage.backdropChanged && partyStage.snap){
    partyStage.backdropChanged = false;
    partyStage.startedCyber = false;
    partyStage.startedGlow = false;
    partyStage.bgGen++;
    try{ partyStageRestoreBackdrop(partyStage.snap, partyStage.bgGen); }catch{}
  } else {
    if(partyStage.startedCyber && !partyStage.snap?.wasCyber){
      partyStage.startedCyber = false;
      try{ if(typeof cyberOff === "function") cyberOff(); }catch{}
    }
    if(partyStage.startedGlow && !partyStage.snap?.wasGlow){
      partyStage.startedGlow = false;
      try{
        if(typeof glowSet === "function" && typeof glowSt === "function"){
          const gs = glowSt();
          if(!gs.manual && !gs.fromSong) glowSet(false);
        }
      }catch{}
    }
  }
  try{
    if(typeof wall === "boolean" && !wall && !partyStage.snap?.wasWall && !((typeof fill === "boolean" && fill) || (typeof stage === "number" && stage) || (typeof sngStageOn === "function" && sngStageOn()) || (typeof vpSt === "object" && vpSt?.stage)) && $("#mdc") && $("#mdo") && $("#vizhole")){
      $("#vizhole").prepend($("#mdc"), $("#mdo"));
    }
    if(typeof sizeViz === "function") sizeViz();
  }catch{}
  if(typeof fsHudSync === "function") fsHudSync();
  if(partyStage.mounted) partyStageReattachHostRoot();
  partyStageSyncBar();
  return false;
}

function partyStageMount(opts = {}){
  const isHandoff = !!partyStage.handoff;
  partyStage.handoff = false;
  if(partyStage.mounted && !isHandoff) partyStageUnmount();
  partyStage.game = String(opts.game || "");
  partyStage.wrapId = String(opts.wrapId || "");
  partyStage.toggleBtnId = String(opts.toggleBtnId || "");
  partyStage.closeFn = typeof opts.closeFn === "function" ? opts.closeFn : null;
  partyStage.allowFKey = typeof opts.allowFKey === "function" ? opts.allowFKey : null;
  partyStage.keyHint = typeof opts.keyHint === "function" ? opts.keyHint : null;
  if(!isHandoff){
    partyStage.detachedHostRoot = null;
    const rSnap = partyStage.restorePending ? partyStage.restoreSnap : null;
    const lsMatchesRSnap = !!(rSnap && typeof localStorage !== "undefined" && localStorage.getItem("ra_bg") === rSnap.rawBg && localStorage.getItem("ra_mgstage") === rSnap.rawMgStage);
    const liveMgb = !!(typeof mgb === "object" && mgb?.on);
    const livePh = !!(typeof ph === "object" && ph?.on);
    const midRestore = !!(lsMatchesRSnap && ((typeof mgb === "object" && mgb?.busy) || liveMgb !== !!rSnap.wasMgbOn || livePh !== !!rSnap.wasPhOn));
    partyStage.backdropChanged = false;
    partyStage.startedCyber = false;
    partyStage.startedGlow = false;
    partyStage.bgGen++;
    partyStage.snap = midRestore ? { ...rSnap } : (typeof document !== "undefined" ? partyStageSnapCapture() : null);
  }
  partyStage.mounted = true;
  if(!partyStage.twSubBound && typeof twitchShow === "object" && twitchShow?.onUi){
    partyStage.twSubBound = true;
    twitchShow.onUi(() => { if(partyStage.mounted) partyStageSyncBar(); });
  }
  if(isHandoff && partyStage.on){
    partyStage.detachedHostRoot = null;
    partyStageDetachHostRoot();
  }
  if(isHandoff && partyStage.on && typeof document !== "undefined" && document.body?.classList){
    for(const g of Object.keys(PARTY_STAGE_GAMES)) document.body.classList.remove("pgstage-" + g);
    document.body.classList.add("pgstage");
    if(partyStage.game) document.body.classList.add("pgstage-" + partyStage.game);
  }
  partyStageBarEnsure();
  const togBtn = partyStage.toggleBtnId && typeof $ === "function" ? $("#" + partyStage.toggleBtnId) : null;
  if(togBtn) togBtn.onclick = () => partyStageSet(!partyStage.on);
  if(typeof document !== "undefined"){
    if(!partyStage.keysBound){
      document.addEventListener("keydown", partyStageOnKeyDown, true);
      partyStage.keysBound = true;
    }
    if(!partyStage.ptrBound){
      document.addEventListener("pointerdown", partyStageOnDocPointerDown, true);
      partyStage.ptrBound = true;
    }
    if(!partyStage.fsBound){
      document.addEventListener("fullscreenchange", partyStageOnFsChange);
      partyStage.fsBound = true;
    }
  }
  if(typeof addEventListener === "function" && !partyStage.pageHideBound){
    addEventListener("pagehide", partyStageOnPageHide);
    partyStage.pageHideBound = true;
  }
  partyStageSyncBar();
  if(opts.autoStage) partyStageSet(true);
}

function partyStageUnmount(){
  if(partyStage.handoff){
    partyStage.mounted = false;
    partyStage.detachedHostRoot = null;
    partyStage.stageHostBox = null;
    partyStage.game = "";
    partyStage.wrapId = "";
    partyStage.toggleBtnId = "";
    partyStage.closeFn = null;
    partyStage.allowFKey = null;
    partyStage.keyHint = null;
    return;
  }
  partyStage.bgGen++;
  partyStageSet(false);
  partyStage.detachedHostRoot = null;
  clearTimeout(partyStageMusic.searchTimer); partyStageMusic.searchTimer = 0;
  partyStageStopJukebox();
  if(partyStageMusic.el){
    partyStageMusic.el.onended = null;
    try{ partyStageMusic.el.removeAttribute("src"); partyStageMusic.el.load(); partyStageMusic.el.remove?.(); }catch{}
    partyStageMusic.el = null;
  }
  partyStageMusic.queue = [];
  partyStageMusic.idx = -1;
  partyStageMusic.title = "";
  partyStageMusic.sourceLabel = "";
  if(typeof $ === "function"){
    const pop = $("#pg_st_music_pop");
    if(pop) pop.remove?.();
    const bar = $("#pg_stage_bar");
    if(bar) bar.remove?.();
  }
  if(typeof document !== "undefined"){
    if(partyStage.keysBound){
      document.removeEventListener("keydown", partyStageOnKeyDown, true);
      partyStage.keysBound = false;
    }
    if(partyStage.ptrBound){
      document.removeEventListener("pointerdown", partyStageOnDocPointerDown, true);
      partyStage.ptrBound = false;
    }
    if(partyStage.fsBound){
      document.removeEventListener("fullscreenchange", partyStageOnFsChange);
      partyStage.fsBound = false;
    }
  }
  if(typeof removeEventListener === "function" && partyStage.pageHideBound){
    removeEventListener("pagehide", partyStageOnPageHide);
    partyStage.pageHideBound = false;
  }
  partyStage.mounted = false;
  partyStage.snap = null;
  partyStage.backdropChanged = false;
  partyStage.startedCyber = false;
  partyStage.startedGlow = false;
  partyStage.game = "";
  partyStage.wrapId = "";
  partyStage.toggleBtnId = "";
  partyStage.closeFn = null;
  partyStage.allowFKey = null;
  partyStage.keyHint = null;
}

/* ================= Game 1: Songless / Heardle Buzz-In ================= */
const SONGLESS_LADDER = [0.5, 1, 2, 4, 7, 12];
const SONGLESS_RIFFS = [
  { title:"Blue Monday", artist:"New Order", aliases:["blue monday"], bpm:130, wave:"sawtooth",
    notes:[[50,0,.45],[50,.5,.45],[53,1,.45],[57,1.5,.45],[55,2,.45],[53,2.5,.45],[50,3,.8],[50,4,.45],[53,4.5,.45],[57,5,.45],[55,5.5,.45],[53,6,.8]] },
  { title:"Take On Me", artist:"a-ha", aliases:["aha","take on me"], bpm:168, wave:"square",
    notes:[[78,0,.4],[78,.5,.4],[74,1,.4],[71,1.5,.4],[71,2.5,.4],[76,3.5,.4],[76,4.5,.4],[76,5,.4],[80,5.5,.4],[80,6,.4],[81,6.5,.4],[83,7,.4],[81,7.5,.8]] },
  { title:"Sweet Dreams", artist:"Eurythmics", aliases:["sweet dreams are made of this"], bpm:126, wave:"sawtooth",
    notes:[[48,0,.4],[48,.5,.4],[60,1,.4],[63,1.5,.4],[44,2,.4],[44,2.5,.4],[56,3,.4],[63,3.5,.4],[43,4,.4],[55,4.5,.4],[62,5,.4],[63,5.5,.4],[48,6,.4],[60,6.5,.4]] },
  { title:"Axel F", artist:"Harold Faltermeyer", aliases:["beverly hills cop","axel f"], bpm:118, wave:"square",
    notes:[[65,0,.7],[68,1,.5],[65,1.75,.3],[65,2.25,.25],[70,2.5,.45],[65,3,.45],[63,3.5,.45],[65,4,.7],[72,5,.5],[65,5.75,.3],[65,6.25,.25],[73,6.5,.45],[72,7,.45],[68,7.5,.45]] },
  { title:"Seven Nation Army", artist:"The White Stripes", aliases:["white stripes","7 nation army"], bpm:124, wave:"sawtooth",
    notes:[[52,0,1.2],[52,1.5,.4],[55,2,.5],[52,2.75,.5],[50,3.5,.5],[48,4,1.6],[47,6,1.6]] },
  { title:"Sandstorm", artist:"Darude", aliases:["darude sandstorm"], bpm:136, wave:"sawtooth",
    notes:[[71,0,.22],[71,.25,.22],[71,.5,.22],[71,.75,.22],[71,1,.65],[71,1.75,.22],[71,2,.22],[71,2.25,.22],[71,2.5,.22],[71,2.75,.22],[71,3,.22],[71,3.25,.65],[76,4,.22],[76,.25+4,.22],[76,4.5,.22],[76,4.75,.65],[74,5.5,.22],[74,5.75,.22],[74,6,.65]] },
  { title:"Around the World", artist:"Daft Punk", aliases:["around the world"], bpm:121, wave:"square",
    notes:[[69,0,.4],[67,1,.4],[64,1.5,.4],[60,2,.4],[57,2.5,.4],[64,3,.4],[67,3.5,.4],[69,4,.4],[72,4.5,.4],[71,5,.4],[69,5.5,.4],[67,6,.4],[64,6.5,.6]] },
  { title:"Jump", artist:"Van Halen", aliases:["van halen jump"], bpm:130, wave:"sawtooth",
    notes:[[67,0,.45],[72,0,.45],[76,0,.45],[69,1,.45],[72,1,.45],[77,1,.45],[67,2.5,.45],[71,2.5,.45],[74,2.5,.45],[67,3.5,.8],[72,3.5,.8],[76,3.5,.8],[69,5,.45],[72,5,.45],[77,5,.45],[67,6.5,.8],[71,6.5,.8]] },
  { title:"Smoke on the Water", artist:"Deep Purple", aliases:["smoke on the water"], bpm:114, wave:"sawtooth",
    notes:[[55,0,.7],[58,1,.7],[60,2,1.1],[55,3.5,.7],[58,4.5,.7],[61,5.5,.45],[60,6,1.2],[55,7.5,.7],[58,8.5,.7],[60,9.5,1.1]] },
  { title:"Billie Jean", artist:"Michael Jackson", aliases:["billie jean"], bpm:117, wave:"triangle",
    notes:[[54,0,.4],[49,0,.4],[54,.5,.4],[56,1,.4],[57,1.5,.4],[56,2,.4],[54,2.5,.4],[52,3,.4],[54,3.5,.4],[49,4,.4],[54,4.5,.4],[56,5,.4],[57,5.5,.4],[56,6,.4]] },
  { title:"Crazy Train", artist:"Ozzy Osbourne", aliases:["crazy train"], bpm:138, wave:"square",
    notes:[[54,0,.4],[54,.5,.4],[61,1,.4],[54,1.5,.4],[62,2,.4],[54,2.5,.4],[61,3,.4],[54,3.5,.4],[59,4,.4],[57,4.5,.4],[56,5,.4],[57,5.5,.4],[59,6,.4],[57,6.5,.4],[56,7,.4],[52,7.5,.4]] },
  { title:"The Final Countdown", artist:"Europe", aliases:["final countdown"], bpm:118, wave:"sawtooth",
    notes:[[73,0,.22],[71,.25,.22],[73,.5,.8],[66,1.5,1.1],[74,3,.22],[73,3.25,.22],[74,3.5,.45],[73,4,.45],[71,4.5,1.1],[74,6,.22],[73,6.25,.22],[74,6.5,.8]] },
  { title:"Stranger Things", artist:"Kyle Dixon", aliases:["stranger things theme"], bpm:168, wave:"sawtooth",
    notes:[[48,0,.42],[52,.5,.42],[55,1,.42],[59,1.5,.42],[60,2,.42],[59,2.5,.42],[55,3,.42],[52,3.5,.42],[48,4,.42],[52,4.5,.42],[55,5,.42],[59,5.5,.42],[60,6,.42],[59,6.5,.42],[55,7,.42],[52,7.5,.42]] },
  { title:"Funkytown", artist:"Lipps Inc.", aliases:["funky town"], bpm:122, wave:"square",
    notes:[[72,0,.4],[72,.5,.4],[70,1,.4],[72,1.5,.4],[67,2.5,.4],[67,3.5,.4],[72,4,.4],[77,4.5,.4],[76,5,.4],[72,5.5,.8]] },
  { title:"Better Off Alone", artist:"Alice Deejay", aliases:["better off alone"], bpm:140, wave:"sawtooth",
    notes:[[75,0,.4],[75,.75,.4],[70,1.5,.4],[75,2.25,.4],[75,3,.4],[73,3.75,.4],[71,4.5,.4],[83,5.25,.4],[83,6,.4],[78,6.75,.4]] },
  { title:"Da Funk", artist:"Daft Punk", aliases:["da funk"], bpm:111, wave:"sawtooth",
    notes:[[55,0,.7],[58,1,.4],[55,1.5,.4],[60,2,.7],[61,3,.4],[60,3.5,.4],[58,4,.7],[55,5,.4],[53,5.5,.4],[55,6,1.1]] },
  { title:"Giorgio by Moroder", artist:"Daft Punk", aliases:["giorgio"], bpm:113, wave:"sawtooth",
    notes:[[57,0,.4],[60,.5,.4],[64,1,.4],[67,1.5,.4],[69,2,.4],[64,2.5,.4],[60,3,.4],[57,3.5,.4],[55,4,.4],[59,4.5,.4],[62,5,.4],[67,5.5,.4],[69,6,.8]] },
  { title:"Blade Runner Blues", artist:"Vangelis", aliases:["blade runner"], bpm:92, wave:"sine",
    notes:[[60,0,1.6],[67,1.75,1.4],[65,3.5,.6],[63,4.25,1.5],[62,6,.8],[60,7,1.6]] },
  { title:"Korobeiniki", artist:"Tetris", aliases:["tetris theme","tetris"], bpm:140, wave:"square",
    notes:[[76,0,.8],[71,1,.4],[72,1.5,.4],[74,2,.8],[72,3,.4],[71,3.5,.4],[69,4,.8],[69,5,.4],[72,5.5,.4],[76,6,.8],[74,7,.4],[72,7.5,.4],[71,8,1.1]] },
  { title:"Halcyon and On and On", artist:"Orbital", aliases:["halcyon"], bpm:128, wave:"sine",
    notes:[[64,0,.7],[67,.75,.7],[71,1.5,.7],[74,2.25,.7],[76,3,.7],[74,3.75,.7],[71,4.5,.7],[67,5.25,.7],[64,6,1.2]] }
];

const SONGLESS_POOLS = [
  { id:"playlist", label:"Spotify Playlists", short:"Playlists", requiresSpotify:true },
  { id:"tuner", label:"ChronoTuner Era", short:"ChronoTuner", requiresSpotify:true },
  { id:"atlas", label:"Genre Atlas", short:"Genre Atlas", requiresSpotify:true },
  { id:"artist", label:"By Artist", short:"Artist", requiresSpotify:false },
  { id:"local", label:"Local Files", short:"Local Files", requiresLocal:true },
  { id:"synth", label:"Retro Synths", short:"20 Synths", alwaysAvailable:true }
];

const SONGLESS_HOTKEY_BLOCK = new Set(["z","x","v","b","j","y","k","s","r","arrowleft","arrowright"]);
let songlessRestoreGen = 0;

function songlessEras(){
  const lo = typeof Y0 === "number" ? Y0 : 1950;
  const hi = typeof Y1 === "number" ? Y1 : new Date().getFullYear();
  return [
    { id:"ALL", label:"All Years (" + lo + "-" + hi + ")", lo, hi },
    { id:"50s", label:"1950s", lo:1950, hi:1959 },
    { id:"60s", label:"1960s", lo:1960, hi:1969 },
    { id:"70s", label:"1970s", lo:1970, hi:1979 },
    { id:"80s", label:"1980s", lo:1980, hi:1989 },
    { id:"90s", label:"1990s", lo:1990, hi:1999 },
    { id:"00s", label:"2000s", lo:2000, hi:2009 },
    { id:"10s", label:"2010s", lo:2010, hi:2019 },
    { id:"20s", label:"2020s", lo:2020, hi:Math.max(2020, hi) },
    { id:"YEAR", label:"Exact Year...", lo, hi }
  ];
}

function songlessDefaultMode(opts = {}){
  const o = opts && typeof opts === "object" ? opts : {};
  const hasSpotify = !!o.hasSpotify;
  const hasLocal = !!o.hasLocal;
  const saved = typeof o.savedMode === "string" ? o.savedMode : "";
  const req = typeof o.requestedMode === "string" ? o.requestedMode : "";
  const avail = m => {
    if(m === "playlist" || m === "tuner" || m === "atlas") return hasSpotify;
    if(m === "artist") return true;
    if(m === "local") return hasLocal;
    if(m === "synth") return true;
    return false;
  };
  if(req && avail(req)) return req;
  if(hasSpotify){
    if(saved && saved !== "synth" && avail(saved)) return saved;
    return "playlist";
  }
  if(hasLocal) return "local";
  return "synth";
}

function songlessCollectOfflineArtists(localList, riffs = SONGLESS_RIFFS){
  const locCounts = new Map();
  if(Array.isArray(localList)){
    for(const t of localList){
      const raw = String(t?.artists || t?.artist || "").split(",")[0].trim();
      if(!raw) continue;
      const k = raw.toLowerCase();
      const prev = locCounts.get(k);
      if(prev) prev.count++;
      else locCounts.set(k, { name:raw, count:1, source:"local" });
    }
  }
  if(locCounts.size){
    return [...locCounts.values()].sort((a, b) => (b.count - a.count) || a.name.localeCompare(b.name));
  }
  const riffCounts = new Map();
  if(Array.isArray(riffs)){
    for(const r of riffs){
      const raw = String(r?.artist || "").split(",")[0].trim();
      if(!raw) continue;
      const k = raw.toLowerCase();
      const prev = riffCounts.get(k);
      if(prev) prev.count++;
      else riffCounts.set(k, { name:raw, count:1, source:"synth" });
    }
  }
  return [...riffCounts.values()].sort((a, b) => (b.count - a.count) || a.name.localeCompare(b.name));
}

function songlessSafeArtUrl(u){
  if(typeof u !== "string") return "";
  const s = u.trim();
  if(!s || s.length > 2048 || /[\u0000-\u001f\s]/.test(s)) return "";
  if(/^https:\/\//i.test(s) || /^blob:/i.test(s)) return s;
  return "";
}

function songlessNormalizeSpotifyTrack(raw, sourceLabel){
  if(!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  if(raw.is_playable === false) return null;
  const uri = typeof raw.uri === "string" ? raw.uri.trim() : "";
  if(!/^spotify:track:[A-Za-z0-9]{10,40}$/.test(uri)) return null;
  const title = String(raw.name || raw.title || "").trim();
  if(!title) return null;
  const artist = Array.isArray(raw.artists)
    ? raw.artists.map(a => typeof a === "string" ? a : (a && typeof a === "object" ? a.name : "")).filter(Boolean).join(", ")
    : String(raw.artist || raw.artists || "").trim();
  const albumObj = raw.album && typeof raw.album === "object" ? raw.album : null;
  const album = String(albumObj ? (albumObj.name || "") : (raw.album || "")).trim();
  const rel = String(albumObj?.release_date || raw.rel || "").trim();
  const year = /^\d{4}/.test(rel) ? rel.slice(0, 4) : "";
  const imgs = Array.isArray(albumObj?.images) ? albumObj.images : [];
  let art = "";
  for(const cand of [raw.artBig, raw.art, imgs[0]?.url, imgs[imgs.length - 1]?.url]){
    art = songlessSafeArtUrl(cand);
    if(art) break;
  }
  const id = typeof raw.id === "string" && raw.id ? raw.id : uri.split(":").pop();
  const artistId = Array.isArray(raw.artists) && raw.artists[0] && typeof raw.artists[0] === "object" ? String(raw.artists[0].id || "") : "";
  return {
    kind:"spotify",
    uri,
    id,
    artistId,
    title,
    artist,
    album,
    year,
    art,
    aliases:[],
    sourceLabel:String(sourceLabel || "Spotify")
  };
}

function songlessNormalizeLocalTrack(t, idx){
  if(!t || typeof t !== "object") return null;
  const fileName = String(t.file?.name || "");
  const title = String(t.name || fileName || ("Track " + (idx + 1))).trim();
  if(!title) return null;
  const artist = String(t.artists || "").trim();
  const aliases = [];
  const stem = fileName.replace(/\.[^.]*$/, "").replace(/^\d{1,3}[\s.\-_]+(?=\S)/, "").trim();
  if(stem){
    const dash = /^(.+?)\s+-\s+(.+)$/.exec(stem);
    const stemTitle = (dash ? dash[2] : stem).trim();
    if(stemTitle && songlessNormalize(stemTitle) !== songlessNormalize(title) && songlessNormalize(stemTitle).length >= 2){
      aliases.push(stemTitle);
    }
  }
  return {
    kind:"local",
    localIdx:idx,
    uri:typeof t.uri === "string" && t.uri ? t.uri : ("local#" + idx),
    id:typeof t.id === "string" ? t.id : "",
    title,
    artist,
    album:String(t.album || "").trim(),
    year:"",
    art:songlessSafeArtUrl(t.art),
    aliases,
    sourceLabel:"Local Files"
  };
}

function songlessSetShield(on, opt = {}){
  const active = !!on;
  if(typeof spoilerShield === "object" && spoilerShield){
    spoilerShield.active = active;
    spoilerShield.reason = active ? "songless" : "";
  }
  if(typeof document !== "undefined" && document.body?.classList){
    document.body.classList.toggle("sl-masked", active);
  }
  const listEl = typeof $ === "function" ? $("#list") : null;
  if(listEl?.classList){
    listEl.classList.toggle("sl-pl-hide", active);
  }
  if(typeof skin === "object" && skin) skin.txt = "";
  if(typeof highlightCurrent === "function") highlightCurrent();
  if(typeof paintHearts === "function") paintHearts();
  if(typeof showCover === "function") showCover();
  if(typeof updateMedia === "function") updateMedia();
  if(typeof renderMarquee === "function" && typeof performance === "object") renderMarquee(performance.now());
  if(typeof fsHudSync === "function") fsHudSync();
  if(typeof idlePaint === "function") idlePaint();
  const plstat = typeof $ === "function" ? $("#plstat") : null;
  if(active){
    if(plstat) plstat.textContent = "DAYLESS SHIELD ACTIVE - TRACK HIDDEN";
    if(typeof renderLyrics === "function") renderLyrics();
    if(typeof paintKara === "function") paintKara();
  }else{
    if(plstat){
      const prevStat = typeof opt.restoreStat === "string"
        ? opt.restoreStat
        : (typeof setStat === "function" && typeof setStat._last === "string" ? setStat._last : "-");
      plstat.textContent = prevStat;
    }
    if(typeof loadLyrics === "function" && typeof S === "object" && S.track) loadLyrics();
    else if(typeof renderLyrics === "function") renderLyrics();
    if(typeof paintKara === "function") paintKara();
    if(typeof checkLiked === "function") checkLiked();
    if(typeof followYear === "function") followYear();
    if(typeof updateHere === "function") updateHere(false, true);
    if(typeof oicTrack === "function") oicTrack();
    if(typeof singChip === "function") singChip();
    if(typeof themeName === "string" && themeName === "chameleon" && !(typeof skin === "object" && skin?.on) && typeof chameleon === "function") chameleon();
  }
}

function songlessNormalize(s){
  let t = String(s || "").toLowerCase();
  try{ t = t.normalize("NFKD").replace(/[\u0300-\u036f]/g, ""); }catch{}
  t = t.replace(/['\u2018\u2019]/g, "");
  t = t.replace(/&/g, " and ");
  t = t.replace(/\([^)]*\)/g, " ").replace(/\[[^\]]*\]/g, " ");
  t = t.replace(/\s+[-\u2013\u2014]\s+(?:\d{4}\s+)?(?:remaster(?:ed)?|radio\s+edit|single\s+version|album\s+version|live|mono|stereo|deluxe|bonus|acoustic|demo|original|soundtrack|from\s|instrumental|extended|club\s+mix|edit\b|mix\b|remix\b|version\b).*$/i, " ");
  t = t.replace(/\b(feat\.?|ft\.?|remaster(?:ed)?|version|mix)\b.*$/i, " ");
  try{ t = t.replace(/[^\p{L}\p{N}\s]/gu, " "); }catch{ t = t.replace(/[^a-z0-9\s]/g, " "); }
  t = t.replace(/\s+/g, " ").trim();
  return t.replace(/^(?:the|a|an)\s+/, "");
}

function songlessLevenshtein(a, b){
  const m = a.length, n = b.length;
  if(!m) return n;
  if(!n) return m;
  const dp = Array.from({ length:m + 1 }, (_, i) => i);
  for(let j = 1; j <= n; j++){
    let prev = dp[0];
    dp[0] = j;
    for(let i = 1; i <= m; i++){
      const tmp = dp[i];
      dp[i] = a[i - 1] === b[j - 1] ? prev : 1 + Math.min(prev, dp[i], dp[i - 1]);
      prev = tmp;
    }
  }
  return dp[m];
}

function songlessMatch(guess, track, opts = {}){
  const g = songlessNormalize(guess);
  if(g.length < 2 || !track) return false;
  const title = songlessNormalize(track.title || track.name || "");
  const artist = songlessNormalize(track.artist || track.artists || "");
  const primaryArtist = songlessNormalize(String(track.artist || track.artists || "").split(",")[0]);
  const aliases = Array.isArray(track.aliases) ? track.aliases.map(songlessNormalize).filter(Boolean) : [];
  if(opts && opts.artistOnly){
    if(!title && !aliases.length) return false;
    if(title && g === title) return true;
    if(aliases.some(a => a === g)) return true;
    if((artist && g === artist) || (primaryArtist && g === primaryArtist)) return false;
    let gClean = g;
    for(const a of [artist, primaryArtist]){
      if(!a) continue;
      if(gClean.startsWith(a + " ")) gClean = gClean.slice(a.length + 1).trim();
      else if(gClean.endsWith(" " + a)) gClean = gClean.slice(0, gClean.length - a.length - 1).trim();
    }
    if(gClean.length < 2) return false;
    if((artist && gClean === artist) || (primaryArtist && gClean === primaryArtist)) return false;
    const cands = [title, ...aliases].filter(Boolean);
    for(const c of cands){
      if(gClean === c) return true;
      if(gClean.length >= 4 && c.includes(gClean) && gClean.length / c.length >= 0.55) return true;
      if(c.length >= 4 && gClean.includes(c)) return true;
      const maxLen = Math.max(gClean.length, c.length);
      if(maxLen >= 4 && (maxLen - songlessLevenshtein(gClean, c)) / maxLen >= 0.78) return true;
    }
    return false;
  }
  const cands = [title, ...aliases];
  if(artist && title) cands.push(songlessNormalize(artist + " " + title), songlessNormalize(title + " " + artist));
  if(primaryArtist && primaryArtist !== artist && title) cands.push(songlessNormalize(primaryArtist + " " + title), songlessNormalize(title + " " + primaryArtist));
  for(const c of cands){
    if(!c) continue;
    if(g === c) return true;
    if(g.length >= 4 && c.includes(g) && g.length / c.length >= 0.55) return true;
    if(c.length >= 4 && g.includes(c)) return true;
    const maxLen = Math.max(g.length, c.length);
    if(maxLen >= 4 && (maxLen - songlessLevenshtein(g, c)) / maxLen >= 0.78) return true;
  }
  return false;
}

function partyApplyTwitchBackdrop(value){
  const bd = typeof twitchResolveBackdrop === "function" ? twitchResolveBackdrop(value) : null;
  if(!bd) return null;
  if(partyStageOn()){
    partyStagePickBackdrop(bd.kind, bd.arg)?.catch?.(() => {});
  } else if(bd.kind === "cyber" && typeof cyberOn === "function"){
    cyberOn();
    if(typeof cyberTrigger === "function") cyberTrigger(bd.arg);
  } else if(bd.kind === "glow" && typeof glowSet === "function"){
    glowSet(true);
    if(typeof glowBurst === "function") glowBurst(1.25);
  } else if(bd.kind === "mugen" && bd.arg && typeof mugenUse === "function"){
    mugenUse(bd.arg).catch?.(() => {});
  }
  return bd;
}

function songlessOpen(initMode, opts = {}){
  if(initMode && typeof initMode === "object"){ opts = initMode; initMode = ""; }
  resetBonusCleanup(null);
  eggFound("SRCH:songless");
  const hasSpotify = () => typeof tok !== "undefined" && !!tok;
  const hasLocal = () => typeof loc === "object" && Array.isArray(loc.q) && loc.q.length > 0;
  const priorSnap = {
    wasPlaying:typeof S === "object" ? !!S.playing : false,
    wasLocal:typeof loc === "object" ? !!loc.on : false,
    localIdx:typeof loc === "object" && loc.on ? loc.i : -1,
    localPos:typeof loc === "object" && loc.on ? (loc.midi && typeof midiPosSec === "function" ? midiPosSec() : (loc.el?.currentTime || 0)) : 0,
    localMidi:typeof loc === "object" ? !!(loc.on && loc.midi) : false,
    track:typeof S === "object" && S.track ? { ...S.track } : null,
    uri:typeof S === "object" ? (S.track?.uri || "") : "",
    ctx:typeof S === "object" ? (S.ctx || null) : null,
    pos:typeof curPos === "function" ? Math.round(curPos()) : 0,
    dur:typeof S === "object" ? (S.dur || 0) : 0,
    deviceId:typeof S === "object" ? (S.deviceId || null) : null,
    plStat:typeof setStat === "function" && typeof setStat._last === "string" ? setStat._last : ($("#plstat")?.textContent || "-"),
    tookPlayback:false
  };
  songlessRestoreGen++;

  const st = plainObj(LS.get("ra_songlessbest"));
  let best = Math.round(clampNum(st.best, 0, 999999, 0));
  const savedSrc = LS.get("ra_songless_src");
  const reqArtist = typeof opts?.artist === "string" ? opts.artist.trim() : "";
  let mode = songlessDefaultMode({
    hasSpotify:hasSpotify(),
    hasLocal:hasLocal(),
    savedMode:typeof savedSrc === "string" ? savedSrc : "",
    requestedMode:typeof initMode === "string" ? initMode : (reqArtist ? "artist" : "")
  });

  const loY = typeof Y0 === "number" ? Y0 : 1950;
  const hiY = typeof Y1 === "number" ? Y1 : new Date().getFullYear();
  let slEra = "ALL", slYear = Math.round(clampNum(typeof tYear === "number" ? tYear : 1997, loY, hiY, 1997)), slDeep = false;
  let slPlaylistId = "__liked__", slPlaylistLabel = "Liked Songs", playlistsLoaded = false, userPlaylists = [];
  let slGenre = (typeof aCur === "object" && aCur?.n) ? aCur.n : "__random__", slActiveGenre = "";
  let artistHintOn = typeof LS === "object" && LS?.get ? !!LS.get("ra_sl_artist_hint") : false;
  let slArtistName = reqArtist, slArtistId = typeof opts?.artistId === "string" ? opts.artistId.trim() : "";
  let slArtistQuery = slArtistName, slArtistResults = [], slArtistSearching = false;
  let streak = 0, score = 0, round = 0, stepIdx = 0, done = false, roundWon = false, fullOwned = false, lockedBy = "", hostOn = false, closed = false, swappedSpotify = false;
  let synthPool = SONGLESS_RIFFS.map((_, i) => i).sort(() => Math.random() - .5), synthPos = 0;
  let cur = null, reqGen = 0, playGen = 0, activePlayGen = 0, snipDev = null;
  let slOscs = [], locPauseTimer = 0, spotPauseTimer = 0, spotWaitTimer = 0, slProgTimer = 0, slIsPlaying = false;
  const slCache = new Map(), slCacheMeta = new Map(), playedKeys = new Set();
  const isPhone = !!document.body?.classList?.contains("phone") || (typeof innerWidth === "number" && innerWidth <= 600);

  $("#setup .h").textContent = "Dayless Buzz-In Arena";
  const body = $("#setupBody");
  const openSrcInit = mode === "artist" && !slArtistName;
  body.innerHTML = `<div id="sl_wrap" data-pg-capture="1" data-sl-done="0">
    <div class="sl_top">
      <div class="sl_top_l">
        <div id="sl_hud"></div>
        <span id="sl_shield_badge" class="sl_shield on">SHIELD ON</span>
      </div>
      <div class="sl_top_r">
        <button type="button" id="sl_src_tog" class="sl_pill_tog${openSrcInit ? " on" : ""}" aria-expanded="${openSrcInit ? "true" : "false"}">Source ▾</button>
        <button type="button" id="sl_artist_hint" class="sl_pill_tog${artistHintOn ? " on" : ""}" title="Show Artist Info hint during rounds without spoiling the song title">${artistHintOn ? "Artist Hint: ON" : "Artist Hint"}</button>
        <button type="button" id="sl_discord_btn" class="dv_tog_btn${discordVoice.on ? " on" : ""}" aria-pressed="${discordVoice.on ? "true" : "false"}" title="Toggle live Discord Voice &amp; Spotlight Overlay">Discord</button>
        <button type="button" id="sl_opts_tog" class="sl_pill_tog" aria-expanded="false">Room &amp; Stage ▾</button>
      </div>
    </div>
    <div id="sl_source_drawer" class="sl_drawer sl_source_tray"${openSrcInit ? "" : " hidden"}>
      <div id="sl_pools" role="group" aria-label="Dayless source pools">
        <button type="button" id="sl_p_playlist" data-pool="playlist">Spotify Playlists</button>
        <button type="button" id="sl_p_tuner" data-pool="tuner">ChronoTuner Era</button>
        <button type="button" id="sl_p_atlas" data-pool="atlas">Genre Atlas</button>
        <button type="button" id="sl_p_artist" data-pool="artist">By Artist</button>
        <button type="button" id="sl_p_local" data-pool="local">Local Files</button>
        <button type="button" id="sl_p_synth" data-pool="synth">Retro Synths</button>
      </div>
      <div id="sl_sub"></div>
    </div>
    <div id="sl_util_drawer" class="sl_drawer sl_util_row" hidden>
      <div class="sl_util_btns">
        <button type="button" id="sl_host">Discord / Phone Room</button>
        <button type="button" id="sl_stage_btn" class="pg_stage_btn">${isPhone ? "Stage Mode" : "Stage Mode [F]"}</button>
        <button type="button" id="sl_twitch" class="pg_tw_quiet">Twitch Show</button>
      </div>
      <div id="sl_board"></div>
    </div>
    <div id="sl_stage_card" class="sl_stage_card">
      <div id="sl_vinyl" class="sl_vinyl" aria-hidden="true"><div class="sl_vinyl_hub"><span id="sl_vinyl_glyph">?</span></div></div>
      <div class="sl_stage_info">
        <div id="sl_stage_kicker" class="sl_stage_kicker">MYSTERY TRACK · +900 PTS</div>
        <div id="sl_artist_badge" class="sl_artist_badge" hidden></div>
        <div class="sl_prog_wrap"><div id="sl_prog_fill" class="sl_prog_fill"></div></div>
        <div class="sl_stage_acts"><button type="button" id="sl_unbuzz" hidden>Cancel Buzz (Resume)</button></div>
      </div>
    </div>
    <div id="sl_bars"></div>
    <div class="phbar sl_ctrl">
      <button type="button" id="sl_play" class="on">Play Snippet</button>
      <button type="button" id="sl_buzz" class="sl_buzz_cta">${isPhone ? "Buzz In" : "Buzz (Space)"}</button>
    </div>
    <div class="sl_sec_row">
      <button type="button" id="sl_skip">Skip (+More)</button>
      <button type="button" id="sl_giveup">Give Up</button>
    </div>
    <div class="sl_guess_row">
      <input id="sl_in" placeholder="Guess song title..." autocomplete="off">
      <button type="button" id="sl_submit">Guess</button>
    </div>
    <div id="sl_msg"></div>
    <div id="sl_reveal" hidden></div>
    <div class="sl_next_row"><button type="button" id="sl_next">Next Song →</button></div>
  </div>
  <div id="pg_host_root" data-pg-host-only="1">
    <div id="pg_box" class="pg_box" hidden>
      <canvas id="pg_qr" class="pg_qr" width="128" height="128"></canvas>
      <div class="pg_meta">
        <div id="pg_pin" class="pg_pin"></div>
        <div id="pg_url" class="pg_url"></div>
        <div id="pg_players" class="pg_players"></div>
      </div>
    </div>
  </div>
  <div class="phbar pg_modal_foot" style="margin-top:8px"><button type="button" id="cl">Close Arena</button></div>`;

  const pauseSpotifyRaw = devId => {
    const d = devId || snipDev || (typeof S === "object" ? S.deviceId : null) || (typeof myDevice !== "undefined" ? myDevice : null);
    if(typeof S === "object"){
      S.playing = false;
      S.pos = typeof curPos === "function" ? curPos() : 0;
      S.ts = performance.now();
    }
    if(typeof player !== "undefined" && player && typeof myDevice !== "undefined" && myDevice && d === myDevice){
      try{ player.pause().catch(() => {}); }catch{}
    }else if(hasSpotify() && typeof api === "function"){
      const qs = d ? ("device_id=" + encodeURIComponent(d)) : (typeof dev === "function" ? dev() : "");
      try{ api("/me/player/pause?" + qs, { method:"PUT" }).catch(() => {}); }catch{}
    }
    if(typeof updateMedia === "function") updateMedia();
  };

  const pauseSnippetAudio = () => {
    if(typeof loc === "object" && loc.on){
      const locPlaying = loc.midi ? (typeof midiPl !== "undefined" && !!midiPl.playing) : !!(loc.el && !loc.el.paused && !loc.el.ended);
      if(locPlaying) priorSnap.tookPlayback = true;
      try{ if(loc.midi && typeof midiPause === "function") midiPause(); else loc.el?.pause(); }catch{}
      if(typeof locSync === "function") locSync();
      return;
    }
    if(typeof S === "object" && S.playing){
      priorSnap.tookPlayback = true;
      pauseSpotifyRaw(snipDev);
    }
  };

  const stopProgAnim = (resetWidth = false) => {
    clearInterval(slProgTimer); slProgTimer = 0;
    slIsPlaying = false;
    const fill = $("#sl_prog_fill");
    if(fill && resetWidth) fill.style.width = "0%";
    paintStage();
  };

  const startProgAnim = secs => {
    clearInterval(slProgTimer); slProgTimer = 0;
    slIsPlaying = true;
    const totalMs = Math.max(400, Math.round((secs || 2) * 1000));
    const t0 = typeof performance === "object" ? performance.now() : Date.now();
    const fill = $("#sl_prog_fill");
    if(fill) fill.style.width = "0%";
    paintStage();
    slProgTimer = setInterval(() => {
      if(closed || done){ stopProgAnim(false); return; }
      const elapsed = (typeof performance === "object" ? performance.now() : Date.now()) - t0;
      const pct = Math.min(100, (elapsed / totalMs) * 100);
      if(fill) fill.style.width = pct.toFixed(1) + "%";
      if(elapsed >= totalMs){
        clearInterval(slProgTimer); slProgTimer = 0;
        slIsPlaying = false;
        paintStage();
      }
    }, 45);
  };

  const paintStage = () => {
    const vin = $("#sl_vinyl"), glyph = $("#sl_vinyl_glyph"), kick = $("#sl_stage_kicker"), unb = $("#sl_unbuzz");
    const pts = Math.max(100, (SONGLESS_LADDER.length - stepIdx) * 150);
    const sec = SONGLESS_LADDER[stepIdx] || 0.5;
    if(vin){
      vin.classList?.toggle?.("spinning", slIsPlaying && !done && !lockedBy);
      vin.classList?.toggle?.("buzzed", !!lockedBy && !done);
      vin.classList?.toggle?.("won", !!done && !!roundWon);
      vin.classList?.toggle?.("miss", !!done && !roundWon);
    }
    if(glyph) glyph.textContent = done ? (roundWon ? "★" : "♪") : (lockedBy ? "!" : (slIsPlaying ? "▶" : "?"));
    if(kick){
      kick.textContent = !cur ? "LOADING MYSTERY TRACK..."
        : done ? (roundWon ? `★ SOLVED! +${pts} PTS` : "ROUND ENDED · ANSWER BELOW")
          : lockedBy ? `🔔 ${lockedBy} BUZZED IN · LOCKED FOR GUESS`
            : slIsPlaying ? `▶ PLAYING ${sec}s SNIPPET · +${pts} PTS ON THE LINE`
              : `MYSTERY TRACK READY · ${sec}s WINDOW · +${pts} PTS`;
    }
    if(unb) unb.hidden = !(!done && !!lockedBy);
  };

  const clearAudio = (stopSnippet = true) => {
    for(const osc of slOscs){
      try{ osc.stop(0); }catch{}
      try{ osc.disconnect(); }catch{}
    }
    slOscs = [];
    clearTimeout(locPauseTimer); locPauseTimer = 0;
    clearTimeout(spotPauseTimer); spotPauseTimer = 0;
    clearInterval(spotWaitTimer); spotWaitTimer = 0;
    stopProgAnim(false);
    if(stopSnippet) pauseSnippetAudio();
  };

  const setShieldBadge = masked => {
    const b = $("#sl_shield_badge");
    if(!b) return;
    b.classList.toggle("on", !!masked);
    b.classList.toggle("off", !masked);
    b.textContent = masked ? "SHIELD ON" : "REVEALED";
  };

  const paintPools = () => {
    const spotOk = hasSpotify(), locOk = hasLocal();
    for(const p of SONGLESS_POOLS){
      const btn = $("#sl_p_" + p.id);
      if(!btn) continue;
      btn.classList.toggle("on", mode === p.id);
      const locked = (p.requiresSpotify && !spotOk) || (p.requiresLocal && !locOk);
      btn.classList.toggle("dim", !!locked);
      btn.setAttribute("aria-disabled", locked ? "true" : "false");
      btn.title = p.requiresSpotify && !spotOk
        ? "Connect Spotify in Menu -> Spotify Setup to play from " + p.label
        : p.requiresLocal && !locOk
          ? "Load local audio files (or click to browse) for Local Files mode"
          : p.label;
    }
  };

  const paintBars = () => {
    const el = $("#sl_bars"); if(!el) return;
    el.textContent = "";
    SONGLESS_LADDER.forEach((sec, i) => {
      const b = document.createElement("div");
      const pts = Math.max(100, (SONGLESS_LADDER.length - i) * 150);
      const activeDoneWin = done && roundWon && i === stepIdx;
      const activeDoneMiss = done && !roundWon && i === stepIdx;
      const activeOpen = !done && i === stepIdx;
      b.className = "sl_step" + (activeDoneWin ? " win" : activeDoneMiss ? " miss" : i < stepIdx ? " used" : activeOpen ? " cur" : " locked");
      const sSpan = document.createElement("span"); sSpan.textContent = sec + "s";
      const pSmall = document.createElement("small"); pSmall.textContent = "+" + pts;
      b.append(sSpan, pSmall);
      el.append(b);
    });
  };

  const paintArtistHint = () => {
    const hb = $("#sl_artist_hint"), badge = $("#sl_artist_badge");
    if(hb){
      hb.classList.toggle("on", !!artistHintOn);
      hb.setAttribute?.("aria-pressed", artistHintOn ? "true" : "false");
      hb.textContent = artistHintOn ? "Artist Hint: ON" : "Artist Hint";
    }
    if(!badge) return;
    const show = !!(cur && !done && (artistHintOn || mode === "artist") && cur.artist);
    badge.hidden = !show;
    if(!show){
      badge.textContent = "";
      return;
    }
    const bits = [`Artist: ${cur.artist}`];
    if(cur.year) bits.push(`Year: ${cur.year}`);
    badge.textContent = bits.join(" · ");
  };

  const updateHud = () => {
    const hud = $("#sl_hud"); if(!hud) return;
    const poolObj = SONGLESS_POOLS.find(p => p.id === mode);
    const wrap = $("#sl_wrap");
    if(wrap?.dataset) wrap.dataset.slDone = done ? "1" : "0";
    hud.textContent = `Round ${round + 1} · ${score} pts${streak > 1 ? ` · ${streak}🔥` : ""}${best > 0 ? ` · Best ${best}` : ""}`;
    const srcTog = $("#sl_src_tog");
    if(srcTog){
      const baseLbl = poolObj ? poolObj.short : mode;
      const artBit = mode === "artist" && slArtistName ? ": " + slArtistName : "";
      srcTog.textContent = `${baseLbl}${artBit} ▾`;
    }
    paintBars();
    paintPools();
    paintArtistHint();
    paintStage();
    const canAct = !!cur && !done;
    if($("#sl_play")){ $("#sl_play").disabled = !canAct; $("#sl_play").classList.toggle("on", canAct); }
    if($("#sl_skip")){
      $("#sl_skip").disabled = !canAct;
      $("#sl_skip").textContent = stepIdx < SONGLESS_LADDER.length - 1 ? `Skip → ${SONGLESS_LADDER[stepIdx + 1]}s` : "Skip (Reveal)";
    }
    if($("#sl_buzz")) $("#sl_buzz").disabled = !canAct || !!lockedBy;
    if($("#sl_giveup")) $("#sl_giveup").disabled = !canAct;
    if($("#sl_next")) $("#sl_next").classList.toggle("on", !!done);
    const brd = $("#sl_board");
    if(brd && partyHost.room){
      const entries = Object.entries(partyHost.room.scores).sort((a, b) => b[1] - a[1]);
      brd.textContent = entries.length ? "Leaderboard: " + entries.map(([n, v]) => `${n} ${v}`).join(" - ") : (isPhone ? "Tap Buzz In or invite friends via QR" : "Couch 4P keys: A=P1 L=P2 C=P3 M=P4");
    }else if(brd){
      brd.textContent = isPhone ? "Tap Buzz In above or Host Room for phone play" : "Couch 4P keys (outside text box): A=P1 - L=P2 - C=P3 - M=P4 - Space=Solo Buzz";
    }
    discordVoiceUpdate({
      game:"songless",
      gameTitle:"Dayless Buzz-In",
      topic:done && cur ? `${cur.title} — ${cur.artist}` : `Round ${round + 1} · ${SONGLESS_LADDER[stepIdx] || 1}s Snippet`,
      spotlight:{
        up:lockedBy || "",
        buzzed:lockedBy || "",
        role:lockedBy ? "BUZZED IN" : (done ? "REVEALED" : "LISTENING")
      }
    });
  };

  const renderReveal = (won, who = "") => {
    const rev = $("#sl_reveal");
    if(!rev) return;
    if(!done || !cur){
      rev.hidden = true;
      rev.textContent = "";
      return;
    }
    const revealedTrack = cur;
    rev.hidden = false;
    rev.textContent = "";
    const artUrl = songlessSafeArtUrl(revealedTrack.art);
    if(artUrl){
      const img = document.createElement("img");
      img.className = "sl_rev_art";
      img.alt = "";
      img.src = artUrl;
      rev.append(img);
    }else{
      const disc = document.createElement("div");
      disc.className = "sl_rev_disc";
      disc.textContent = revealedTrack.kind === "synth" ? "8-BIT" : "DISC";
      rev.append(disc);
    }
    const meta = document.createElement("div");
    meta.className = "sl_rev_meta";
    const badge = document.createElement("div");
    badge.className = "sl_rev_badge " + (won ? "sl_win" : "sl_miss");
    badge.textContent = won ? ("NAILED IT" + (who ? " (" + who + ")" : "")) : "ANSWER REVEALED";
    const ttl = document.createElement("div");
    ttl.className = "sl_rev_title";
    ttl.textContent = revealedTrack.title || "Unknown Track";
    const chips = document.createElement("div");
    chips.className = "sl_rev_chips";
    const addChip = txt => {
      if(!txt) return;
      const c = document.createElement("span");
      c.className = "sl_rev_chip";
      c.textContent = txt;
      chips.append(c);
    };
    addChip(revealedTrack.artist ? "Artist: " + revealedTrack.artist : "Unknown Artist");
    if(revealedTrack.album) addChip("Album: " + revealedTrack.album);
    if(revealedTrack.year) addChip("Year: " + revealedTrack.year);
    if(revealedTrack.sourceLabel) addChip(revealedTrack.sourceLabel);
    meta.append(badge, ttl, chips);

    const acts = document.createElement("div");
    acts.className = "sl_rev_acts";
    const fullBtn = document.createElement("button");
    fullBtn.type = "button";
    fullBtn.id = "sl_full";
    fullBtn.textContent = "Hear Full Song";
    fullBtn.onclick = () => playFullReveal();
    acts.append(fullBtn);

    if(typeof toggleTrackFavorite === "function"){
      const favBtn = document.createElement("button");
      favBtn.type = "button";
      favBtn.id = "sl_rev_fav";
      favBtn.setAttribute("data-fav-sync", "1");
      const syncRevFav = () => {
        const on = typeof isTrackFavorited === "function" ? isTrackFavorited(revealedTrack) : false;
        favBtn.classList.toggle("on", on);
        favBtn.textContent = on ? "♥ Favorited" : "♡ Favorite";
        favBtn.setAttribute("aria-pressed", on ? "true" : "false");
      };
      favBtn._syncFav = syncRevFav;
      syncRevFav();
      favBtn.onclick = () => { toggleTrackFavorite(revealedTrack); syncRevFav(); };
      acts.append(favBtn);
    }

    if(typeof openAddToPlaylistPopover === "function"){
      const addPlBtn = document.createElement("button");
      addPlBtn.type = "button";
      addPlBtn.id = "sl_rev_addpl";
      addPlBtn.textContent = "＋ Playlist";
      addPlBtn.onclick = () => openAddToPlaylistPopover(revealedTrack);
      acts.append(addPlBtn);
    }

    const pArt = String(revealedTrack.artist || "").split(",")[0].trim();
    if(pArt){
      const artBtn = document.createElement("button");
      artBtn.type = "button";
      artBtn.id = "sl_play_artist";
      artBtn.textContent = "Play Artist Mode (" + pArt + ")";
      artBtn.onclick = () => {
        slArtistName = pArt;
        slArtistId = revealedTrack.artistId || "";
        slArtistQuery = pArt;
        switchMode("artist");
      };
      acts.append(artBtn);
    }
    rev.append(meta, acts);
  };

  const playFullReveal = async () => {
    if(!cur || closed) return;
    const myPlay = ++playGen;
    clearAudio(false);
    if(cur.kind === "local" && typeof cur.localIdx === "number" && typeof locPlay === "function"){
      fullOwned = true;
      priorSnap.tookPlayback = false;
      swappedSpotify = false;
      try{
        if(loc.on && loc.i === cur.localIdx && !loc.midi && loc.el?.getAttribute("src")){
          await loc.el.play().catch(() => {});
          if(typeof locSync === "function") locSync();
        }else{
          await locPlay(cur.localIdx);
        }
      }catch{}
      return;
    }
    if(cur.kind === "spotify" && hasSpotify()){
      fullOwned = true;
      priorSnap.tookPlayback = false;
      swappedSpotify = true;
      if(typeof loc === "object" && loc.on && typeof locOff === "function") locOff();
      if(typeof ctl !== "undefined" && typeof ctl.playCtx === "function"){
        await ctl.playCtx({ uris:[cur.uri] }, "list", true);
      }
      return;
    }
    fullOwned = false;
    if(cur.kind === "synth" && Array.isArray(cur.notes)){
      const secPerBeat = 60 / (cur.bpm || 120);
      for(const [m, bt, dur] of cur.notes){
        if(myPlay !== playGen || closed) break;
        const when = bt * secPerBeat;
        if(when >= 16) continue;
        const osc = partyTone(m, when, dur * secPerBeat, cur.wave || "sawtooth", 0.045);
        if(osc) slOscs.push(osc);
      }
    }
  };

  const syncPhone = async (revealText = "") => {
    if(!partyHost.room) return;
    const artistBit = (!done && cur && (artistHintOn || mode === "artist") && cur.artist)
      ? ` · Artist: ${cur.artist}${cur.year ? " (" + cur.year + ")" : ""}`
      : "";
    const prompt = `Round ${round + 1} - Snippet ${SONGLESS_LADDER[stepIdx]}s${lockedBy ? " - Locked by " + lockedBy : ""}${artistBit}`.slice(0, 200);
    await partyHostPush({
      game:"songless",
      round:round + 1,
      phase:done ? "reveal" : "open",
      prompt,
      choices:[],
      reveal:done ? revealText : "",
      reset:stepIdx === 0 && !done && !revealText
    });
  };

  const renderSubBar = async () => {
    const sub = $("#sl_sub");
    if(!sub || closed) return;
    sub.textContent = "";
    if(mode === "playlist"){
      const sel = document.createElement("select");
      sel.id = "sl_pl_sel";
      const likedOpt = document.createElement("option");
      likedOpt.value = "__liked__";
      likedOpt.textContent = "Liked Songs";
      sel.append(likedOpt);
      for(const p of userPlaylists){
        const o = document.createElement("option");
        o.value = p.id;
        o.textContent = p.name + (p.total ? " (" + p.total + ")" : "");
        sel.append(o);
      }
      sel.value = (slPlaylistId === "__liked__" || userPlaylists.some(p => p.id === slPlaylistId)) ? slPlaylistId : "__liked__";
      sel.onchange = () => {
        slPlaylistId = sel.value;
        slPlaylistLabel = sel.selectedOptions?.[0]?.textContent || "Playlist";
        pickSong();
      };
      const relBtn = document.createElement("button");
      relBtn.type = "button";
      relBtn.id = "sl_pool_reload";
      relBtn.textContent = "Reshuffle";
      relBtn.onclick = () => {
        const key = "playlist:" + slPlaylistId;
        const meta = slCacheMeta.get(key) || {};
        slCacheMeta.set(key, { ...meta, reshuffled:true });
        slCache.delete(key);
        pickSong();
      };
      sub.append(sel, relBtn);
      if(!playlistsLoaded && hasSpotify() && typeof api === "function"){
        playlistsLoaded = true;
        try{
          const j = await api("/me/playlists?limit=50");
          if(closed) return;
          userPlaylists = (j?.items || []).filter(p => p && typeof p.id === "string" && p.name).map(p => ({
            id:p.id, name:String(p.name), total:(p.items || p.tracks)?.total || 0
          }));
          if(mode === "playlist") renderSubBar();
        }catch{
          playlistsLoaded = false;
        }
      }
      return;
    }
    if(mode === "tuner"){
      const eras = songlessEras();
      const sel = document.createElement("select");
      sel.id = "sl_era_sel";
      for(const er of eras){
        const o = document.createElement("option");
        o.value = er.id;
        o.textContent = er.label;
        sel.append(o);
      }
      sel.value = slEra;
      const yIn = document.createElement("input");
      yIn.id = "sl_year_in";
      yIn.type = "number";
      yIn.min = String(loY);
      yIn.max = String(hiY);
      yIn.value = String(slYear);
      yIn.hidden = slEra !== "YEAR";
      sel.onchange = () => {
        slEra = sel.value;
        yIn.hidden = slEra !== "YEAR";
        pickSong();
      };
      yIn.onchange = () => {
        slYear = Math.round(clampNum(yIn.value, loY, hiY, slYear));
        yIn.value = String(slYear);
        if(slEra === "YEAR") pickSong();
      };
      const deepBtn = document.createElement("button");
      deepBtn.type = "button";
      deepBtn.id = "sl_deep";
      deepBtn.textContent = "Deep Cuts";
      deepBtn.classList.toggle("on", slDeep);
      deepBtn.onclick = () => { slDeep = !slDeep; deepBtn.classList.toggle("on", slDeep); pickSong(); };
      const relBtn = document.createElement("button");
      relBtn.type = "button";
      relBtn.id = "sl_pool_reload";
      relBtn.textContent = "New Crate";
      relBtn.onclick = () => { slCache.delete("tuner:" + slEra + ":" + (slEra === "YEAR" ? slYear : "") + ":" + (slDeep ? 1 : 0)); pickSong(); };
      sub.append(sel, yIn, deepBtn, relBtn);
      return;
    }
    if(mode === "atlas"){
      const sel = document.createElement("select");
      sel.id = "sl_genre_sel";
      const rndOpt = document.createElement("option");
      rndOpt.value = "__random__";
      rndOpt.textContent = "Random Genre";
      sel.append(rndOpt);
      const genreList = typeof GENRES !== "undefined" && Array.isArray(GENRES) ? GENRES : [];
      const majors = genreList.filter(g => g.major).map(g => g.n);
      const rest = genreList.filter(g => !g.major).map(g => g.n).sort((a, b) => a.localeCompare(b));
      const allGenres = [...new Set([...(typeof aCur === "object" && aCur?.n ? [aCur.n] : []), ...majors, ...rest])];
      for(const gn of allGenres){
        const o = document.createElement("option");
        o.value = gn;
        o.textContent = gn;
        sel.append(o);
      }
      if(slGenre !== "__random__" && !allGenres.includes(slGenre)) slGenre = "__random__";
      sel.value = slGenre;
      sel.onchange = () => { slGenre = sel.value; pickSong(); };
      const rndBtn = document.createElement("button");
      rndBtn.type = "button";
      rndBtn.id = "sl_genre_rnd";
      rndBtn.textContent = "Randomize";
      rndBtn.onclick = () => {
        slGenre = "__random__";
        sel.value = "__random__";
        slCache.delete("atlas:__random__");
        pickSong();
      };
      const relBtn = document.createElement("button");
      relBtn.type = "button";
      relBtn.id = "sl_pool_reload";
      relBtn.textContent = "New Crate";
      relBtn.onclick = () => { slCache.delete("atlas:" + slGenre); pickSong(); };
      sub.append(sel, rndBtn, relBtn);
      return;
    }
    if(mode === "artist"){
      if(hasSpotify()){
        const refT = priorSnap.track && !priorSnap.track.local ? priorSnap.track : null;
        const curArt = refT ? String(refT.artistName || String(refT.artists || "").split(",")[0] || "").trim() : "";
        if(!slArtistName && curArt){
          slArtistName = curArt;
          slArtistId = refT.artistId || "";
        }
        const qIn = document.createElement("input");
        qIn.id = "sl_artist_q";
        qIn.placeholder = "Search artist on Spotify...";
        qIn.autocomplete = "off";
        qIn.value = slArtistQuery || slArtistName || "";
        const findBtn = document.createElement("button");
        findBtn.type = "button";
        findBtn.id = "sl_artist_search_btn";
        findBtn.textContent = slArtistSearching ? "..." : "Find";
        findBtn.disabled = slArtistSearching;

        const sel = document.createElement("select");
        sel.id = "sl_artist_sel";
        const optsList = slArtistResults.length ? slArtistResults : (slArtistName ? [{ id:slArtistId, name:slArtistName }] : []);
        if(!optsList.length){
          const o = document.createElement("option");
          o.value = "";
          o.textContent = "Search an artist above...";
          sel.append(o);
        } else {
          for(const a of optsList){
            const o = document.createElement("option");
            o.value = a.id || a.name;
            o.textContent = a.name;
            sel.append(o);
          }
          const matched = optsList.find(a => (slArtistId && a.id === slArtistId) || a.name.toLowerCase() === slArtistName.toLowerCase());
          if(matched) sel.value = matched.id || matched.name;
        }
        sel.onchange = () => {
          const picked = optsList.find(a => (a.id || a.name) === sel.value);
          if(!picked) return;
          slArtistName = picked.name;
          slArtistId = picked.id || "";
          slArtistQuery = picked.name;
          pickSong();
        };

        const runSearch = async () => {
          const q = qIn.value.trim();
          if(!q || closed || typeof api !== "function") return;
          slArtistQuery = q;
          slArtistSearching = true;
          findBtn.disabled = true;
          findBtn.textContent = "...";
          try{
            const j = await api("/search?type=artist&limit=8&q=" + encodeURIComponent(q));
            if(closed) return;
            const items = (j?.artists?.items || []).filter(a => a && a.name).map(a => ({ id:String(a.id || ""), name:String(a.name) }));
            slArtistResults = items;
            if(items.length){
              slArtistName = items[0].name;
              slArtistId = items[0].id;
            }
            slArtistSearching = false;
            if(mode === "artist") renderSubBar();
            if(items.length) pickSong();
            else if($("#sl_msg")) $("#sl_msg").textContent = `No Spotify artists found for "${q}".`;
          }catch(e){
            slArtistSearching = false;
            if(mode === "artist") renderSubBar();
            if($("#sl_msg")) $("#sl_msg").textContent = String(e?.message || "Artist search failed");
          }
        };
        findBtn.onclick = runSearch;
        qIn.onkeydown = e => { if(e.key === "Enter"){ e.preventDefault(); runSearch(); } };

        sub.append(qIn, findBtn, sel);
        if(curArt){
          const curBtn = document.createElement("button");
          curBtn.type = "button";
          curBtn.id = "sl_artist_cur";
          curBtn.textContent = "Current: " + curArt;
          curBtn.onclick = () => {
            slArtistName = curArt;
            slArtistId = refT.artistId || "";
            slArtistQuery = curArt;
            if(!slArtistResults.some(a => a.name.toLowerCase() === curArt.toLowerCase())){
              slArtistResults = [{ id:slArtistId, name:curArt }, ...slArtistResults.slice(0, 7)];
            }
            renderSubBar();
            pickSong();
          };
          sub.append(curBtn);
        }
        const relBtn = document.createElement("button");
        relBtn.type = "button";
        relBtn.id = "sl_pool_reload";
        relBtn.textContent = "New Crate";
        relBtn.onclick = () => { slCache.delete("artist:" + (slArtistId || slArtistName.toLowerCase())); pickSong(); };
        sub.append(relBtn);
        return;
      }
      const offArtists = songlessCollectOfflineArtists(hasLocal() ? loc.q : [], SONGLESS_RIFFS);
      const sel = document.createElement("select");
      sel.id = "sl_artist_sel";
      for(const a of offArtists){
        const o = document.createElement("option");
        o.value = a.name;
        o.textContent = `${a.name} (${a.count} ${a.source === "local" ? "local" : "synth"})`;
        sel.append(o);
      }
      const curMatch = offArtists.find(a => a.name.toLowerCase() === slArtistName.toLowerCase()) || offArtists[0];
      if(curMatch){
        slArtistName = curMatch.name;
        sel.value = curMatch.name;
      }
      sel.onchange = () => {
        slArtistName = sel.value;
        pickSong();
      };
      const tag = document.createElement("span");
      tag.id = "sl_artist_src_note";
      tag.textContent = (curMatch?.source === "local") ? "Local Artist Pool" : "Offline Synth Pool";
      sub.append(sel, tag);
      return;
    }
    if(mode === "local"){
      const lbl = document.createElement("span");
      lbl.id = "sl_loc_info";
      lbl.textContent = hasLocal() ? (loc.q.length + " local file(s) ready") : "No local files loaded yet";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.id = "sl_load_loc";
      btn.textContent = hasLocal() ? "Change Files..." : "Load Files...";
      btn.onclick = () => {
        const inp = Object.assign(document.createElement("input"), {
          type:"file",
          multiple:true,
          accept:"audio/*,.mp3,.m4a,.flac,.ogg,.opus,.wav,.webm,.lrc,.mid,.midi"
        });
        inp.onchange = () => {
          const picked = Array.from(inp.files || []);
          inp.value = "";
          if(!picked.length || typeof locAdd !== "function") return;
          const r = locAdd(picked, false);
          if(!r.n){
            if($("#sl_msg")) $("#sl_msg").textContent = "No playable audio files found in that selection.";
            return;
          }
          mode = "local";
          LS.set("ra_songless_src", "local");
          renderSubBar();
          pickSong();
        };
        inp.click();
      };
      sub.append(lbl, btn);
      return;
    }
    const info = document.createElement("span");
    info.textContent = "20 curated synth & chiptune classics (zero-login / offline mode)";
    sub.append(info);
  };

  const fetchSpotifyPool = async (poolMode, myReq) => {
    if(!hasSpotify() || typeof api !== "function"){
      throw new Error("Connect Spotify in Menu -> Spotify Setup to play this pool.");
    }
    if(poolMode === "playlist"){
      const cacheKey = "playlist:" + slPlaylistId;
      let list = slCache.get(cacheKey);
      if(!list || !list.length){
        const meta = slCacheMeta.get(cacheKey);
        const total = meta?.total || 0;
        const offset = (meta?.reshuffled && total > 50) ? Math.floor(Math.random() * Math.min(total - 50, 400)) : 0;
        const qs = offset > 0 ? `?limit=50&offset=${offset}` : "?limit=50";
        if(slPlaylistId === "__liked__"){
          const j = await api("/me/tracks" + qs);
          if(myReq !== reqGen || closed) return [];
          list = (j?.items || []).map(x => songlessNormalizeSpotifyTrack(x?.track || x, "Liked Songs")).filter(Boolean);
          slCacheMeta.set(cacheKey, { total:Number(j?.total) || list.length, reshuffled:false });
        }else{
          const pid = encodeURIComponent(slPlaylistId);
          let j;
          try{
            j = await api(`/playlists/${pid}/items${qs}`);
          }catch(e){
            if(/^404\b/.test(String(e?.message || ""))){
              j = await api(`/playlists/${pid}/tracks${qs}`);
            }else if(/^403\b/.test(String(e?.message || ""))){
              throw new Error("Spotify won't list tracks on someone else's playlist. Pick Liked Songs, an owned playlist, ChronoTuner, or Genre Atlas.");
            }else{
              throw e;
            }
          }
          if(myReq !== reqGen || closed) return [];
          list = (j?.items || []).map(x => songlessNormalizeSpotifyTrack(x?.item || x?.track || x, "Playlist: " + slPlaylistLabel)).filter(Boolean);
          slCacheMeta.set(cacheKey, { total:Number(j?.total || j?.tracks?.total) || list.length, reshuffled:false });
        }
        if(list.length) slCache.set(cacheKey, list);
      }
      return list;
    }
    if(poolMode === "tuner"){
      const cacheKey = "tuner:" + slEra + ":" + (slEra === "YEAR" ? slYear : "") + ":" + (slDeep ? 1 : 0);
      const cached = slCache.get(cacheKey);
      if(cached && cached.length) return cached;
      const eras = songlessEras();
      const ei = eras.find(e => e.id === slEra) || eras[0];
      const targetYear = slEra === "YEAR"
        ? slYear
        : (ei.lo + Math.floor(Math.random() * Math.max(1, ei.hi - ei.lo + 1)));
      const label = "ChronoTuner " + targetYear + (slDeep ? " Deep" : "");
      let raw = [];
      if(typeof tunerPick === "function"){
        raw = await tunerPick(targetYear, slDeep, 14, "");
      }
      if((!raw || !raw.length) && !closed && myReq === reqGen){
        const q = "/search?type=track&limit=10&q=" + encodeURIComponent("year:" + targetYear);
        const j = await api(q).catch(() => null);
        raw = j?.tracks?.items || [];
      }
      if(myReq !== reqGen || closed) return [];
      const list = raw.map(t => songlessNormalizeSpotifyTrack(t, label)).filter(Boolean);
      if(list.length) slCache.set(cacheKey, list);
      return list;
    }
    if(poolMode === "atlas"){
      const cacheKey = "atlas:" + slGenre;
      const cached = slCache.get(cacheKey);
      if(cached && cached.length) return cached;
      const genreList = typeof GENRES !== "undefined" && Array.isArray(GENRES) ? GENRES : [];
      const majors = genreList.filter(g => g.major).map(g => g.n);
      const poolNames = majors.length ? majors : genreList.map(g => g.n);
      const chosen = slGenre === "__random__"
        ? (poolNames[Math.floor(Math.random() * poolNames.length)] || "pop")
        : slGenre;
      slActiveGenre = chosen;
      let raw = [];
      if(typeof genreTracks === "function"){
        raw = await genreTracks(chosen, 14);
      }
      if((!raw || !raw.length) && !closed && myReq === reqGen){
        const q = "/search?type=track&limit=10&q=" + encodeURIComponent(`genre:"${chosen}"`);
        const j = await api(q).catch(() => null);
        raw = j?.tracks?.items || [];
      }
      if(myReq !== reqGen || closed) return [];
      const list = raw.map(t => songlessNormalizeSpotifyTrack(t, "Genre Atlas: " + chosen)).filter(Boolean);
      if(list.length) slCache.set(cacheKey, list);
      return list;
    }
    if(poolMode === "artist"){
      if(!slArtistName && !slArtistId) throw new Error("Search and select an artist above first.");
      const key = "artist:" + (slArtistId || slArtistName.toLowerCase());
      const cached = slCache.get(key);
      if(cached && cached.length) return cached;
      const normA = s => String(s || "").toLowerCase().replace(/&/g, " and ").replace(/^the\s+/, "").replace(/[^a-z0-9]/g, "");
      const wantKey = normA(slArtistName);
      const rawAll = [];
      if(slArtistId){
        const topJ = await api("/artists/" + encodeURIComponent(slArtistId) + "/top-tracks?market=from_token")
          .catch(() => api("/artists/" + encodeURIComponent(slArtistId) + "/top-tracks").catch(() => null));
        if(Array.isArray(topJ?.tracks)) rawAll.push(...topJ.tracks);
      }
      if(slArtistName){
        const q = "/search?type=track&limit=25&q=" + encodeURIComponent(`artist:"${slArtistName.replace(/"/g, "")}"`);
        const sJ = await api(q).catch(() => null);
        if(Array.isArray(sJ?.tracks?.items)) rawAll.push(...sJ.tracks.items);
      }
      if(myReq !== reqGen || closed) return [];
      const seenTitles = new Set();
      const filtered = [];
      for(const t of rawAll){
        if(!t || !t.name || t.is_playable === false) continue;
        const arts = Array.isArray(t.artists) ? t.artists : [];
        const matchesArtist = (slArtistId && arts.some(a => a && a.id === slArtistId))
          || (wantKey && arts.some(a => a && normA(a.name) === wantKey));
        if(!matchesArtist) continue;
        const normT = songlessNormalize(t.name);
        if(!normT || normT.length < 2 || seenTitles.has(normT)) continue;
        seenTitles.add(normT);
        filtered.push(t);
      }
      const nonRe = filtered.filter(t => typeof reissue === "function" ? !reissue(t) : true);
      const picked = nonRe.length >= 3 ? nonRe : filtered;
      const list = picked.map(t => songlessNormalizeSpotifyTrack(t, "Artist: " + (slArtistName || "Featured"))).filter(Boolean);
      if(list.length) slCache.set(key, list);
      return list;
    }
    return [];
  };

  const pickSong = async () => {
    if(closed) return;
    const myReq = ++reqGen;
    playGen++;
    fullOwned = false;
    clearAudio(true);
    stopProgAnim(true);
    snipDev = null;
    stepIdx = 0; done = false; roundWon = false; lockedBy = ""; cur = null;
    if(typeof twitchShow === "object" && twitchShow) twitchShow.setRound("sl:" + round, true);
    songlessSetShield(true);
    setShieldBadge(true);
    renderReveal(false);
    if($("#sl_in")) $("#sl_in").value = "";
    updateHud();

    if(mode === "synth"){
      if(synthPos >= synthPool.length){ synthPool = SONGLESS_RIFFS.map((_, i) => i).sort(() => Math.random() - .5); synthPos = 0; }
      cur = { kind:"synth", sourceLabel:"Retro Synth", ...SONGLESS_RIFFS[synthPool[synthPos++]] };
      if($("#sl_msg")) $("#sl_msg").textContent = "Synth round ready - press Play Snippet, then buzz or type your guess!";
      updateHud();
      syncPhone("");
      return;
    }

    if(mode === "artist" && !hasSpotify()){
      const targetKey = String(slArtistName || "").split(",")[0].trim().toLowerCase();
      let candidates = [];
      if(hasLocal()){
        candidates = loc.q.map((t, idx) => songlessNormalizeLocalTrack(t, idx))
          .filter(c => c && songlessNormalize(c.title).length >= 2 && (!targetKey || String(c.artist || "").toLowerCase().split(",").some(x => x.trim() === targetKey)));
      }
      if(!candidates.length){
        const synthMatches = SONGLESS_RIFFS.filter(r => !targetKey || String(r.artist || "").split(",")[0].trim().toLowerCase() === targetKey);
        const src = synthMatches.length ? synthMatches : SONGLESS_RIFFS;
        candidates = src.map((r, i) => ({ kind:"synth", uri:"synth:" + r.title + ":" + i, sourceLabel:"Artist Mode · Offline", ...r }));
      }
      let unseen = candidates.filter(c => !playedKeys.has(c.uri));
      if(!unseen.length){
        for(const c of candidates) playedKeys.delete(c.uri);
        unseen = candidates;
      }
      cur = unseen[Math.floor(Math.random() * unseen.length)] || candidates[0];
      if(cur) playedKeys.add(cur.uri);
      if($("#sl_msg")) $("#sl_msg").textContent = `Artist Mode (${cur?.artist || slArtistName}) - guess the song title!`;
      updateHud();
      syncPhone("");
      return;
    }

    if(mode === "local"){
      if(!hasLocal()){
        if($("#sl_msg")) $("#sl_msg").textContent = "Load local audio files above, or pick Retro Synths to play right now.";
        updateHud();
        return;
      }
      const candidates = loc.q.map((t, idx) => songlessNormalizeLocalTrack(t, idx))
        .filter(c => c && songlessNormalize(c.title).length >= 2);
      if(!candidates.length){
        if($("#sl_msg")) $("#sl_msg").textContent = "No guessable titles found in loaded local files.";
        updateHud();
        return;
      }
      let unseen = candidates.filter(c => !playedKeys.has(c.uri));
      if(!unseen.length){
        for(const c of candidates) playedKeys.delete(c.uri);
        unseen = candidates;
      }
      cur = unseen[Math.floor(Math.random() * unseen.length)] || candidates[0];
      if(cur) playedKeys.add(cur.uri);
      if($("#sl_msg")) $("#sl_msg").textContent = "Local track shielded - press Play Snippet, then buzz or type your guess!";
      updateHud();
      syncPhone("");
      return;
    }

    if($("#sl_msg")) $("#sl_msg").textContent = "Pulling shielded mystery track from " + (SONGLESS_POOLS.find(p => p.id === mode)?.label || mode) + "...";
    try{
      const rawCandidates = await fetchSpotifyPool(mode, myReq);
      if(myReq !== reqGen || closed) return;
      let candidates = rawCandidates.filter(c => songlessNormalize(c.title).length >= 2);
      if(!candidates.length){
        if($("#sl_msg")) $("#sl_msg").textContent = "No playable tracks returned for this source - click Reshuffle/New Crate or switch pools.";
        updateHud();
        return;
      }
      let unseen = candidates.filter(c => !playedKeys.has(c.uri));
      if(!unseen.length && (mode === "tuner" || mode === "atlas")){
        const cKey = mode === "tuner" ? ("tuner:" + slEra + ":" + (slEra === "YEAR" ? slYear : "") + ":" + (slDeep ? 1 : 0)) : ("atlas:" + slGenre);
        slCache.delete(cKey);
        const freshRaw = await fetchSpotifyPool(mode, myReq);
        if(myReq !== reqGen || closed) return;
        const freshCands = freshRaw.filter(c => songlessNormalize(c.title).length >= 2);
        if(freshCands.length){
          candidates = freshCands;
          unseen = candidates.filter(c => !playedKeys.has(c.uri));
        }
      }
      if(!unseen.length){
        for(const c of candidates) playedKeys.delete(c.uri);
        unseen = candidates;
      }
      cur = unseen[Math.floor(Math.random() * unseen.length)] || candidates[0];
      if(cur) playedKeys.add(cur.uri);
      if($("#sl_msg")) $("#sl_msg").textContent = "Mystery track ready (" + cur.sourceLabel + ") - press Play Snippet, then buzz or type your guess!";
      updateHud();
      syncPhone("");
    }catch(e){
      if(myReq !== reqGen || closed) return;
      if($("#sl_msg")) $("#sl_msg").textContent = String(e?.message || "Could not load Spotify pool - try Liked Songs, ChronoTuner, or Retro Synths.");
      updateHud();
    }
  };

  const armSpotifyPause = (myPlay, secs) => {
    const startCountdown = () => {
      if(myPlay !== playGen || closed || done) return;
      spotPauseTimer = setTimeout(() => {
        if(myPlay === playGen && !closed && !done) pauseSnippetAudio();
      }, secs * 1000);
    };
    const isAdvancing = typeof S === "object" && S.playing && S.pos > 0;
    if(isAdvancing){ startCountdown(); return; }
    const waitedStart = typeof performance === "object" ? performance.now() : Date.now();
    spotWaitTimer = setInterval(() => {
      if(myPlay !== playGen || closed || done){
        clearInterval(spotWaitTimer); spotWaitTimer = 0;
        return;
      }
      const elapsed = (typeof performance === "object" ? performance.now() : Date.now()) - waitedStart;
      const nowAdvancing = typeof S === "object" && S.playing && S.pos > 0;
      if(nowAdvancing || elapsed >= 900){
        clearInterval(spotWaitTimer); spotWaitTimer = 0;
        startCountdown();
      }
    }, 60);
  };

  const playSnippet = async () => {
    if(!cur || done || closed) return;
    const myPlay = ++playGen;
    activePlayGen = myPlay;
    const myCur = cur;
    clearAudio(false);
    partyStageStopJukebox(); partyStageSyncBar();
    const secs = SONGLESS_LADDER[stepIdx] || 2;

    if(myCur.kind === "local" && typeof myCur.localIdx === "number" && typeof loc === "object" && loc.q[myCur.localIdx]){
      priorSnap.tookPlayback = true;
      if(typeof S === "object" && S.playing && !loc.on && hasSpotify() && typeof locSpot === "object"){
        try{ await locSpot.pause(); }catch{}
        if(closed) return;
        if(myPlay !== playGen || cur !== myCur || done){
          if((done || lockedBy || cur !== myCur) && activePlayGen === myPlay){
            try{ if(loc.midi && typeof midiPause === "function") midiPause(); else loc.el?.pause(); }catch{}
            if(typeof locSync === "function") locSync();
          }
          return;
        }
      }
      try{
        if(loc.on && loc.i === myCur.localIdx && !loc.midi && loc.el?.getAttribute("src")){
          loc.el.currentTime = 0;
          await loc.el.play().catch(() => {});
          if(typeof locSync === "function") locSync();
        }else if(typeof locPlay === "function"){
          await locPlay(myCur.localIdx);
        }
        if(closed) return;
        if(myPlay !== playGen || cur !== myCur || done){
          if((done || lockedBy || cur !== myCur) && activePlayGen === myPlay){
            try{ if(loc.midi && typeof midiPause === "function") midiPause(); else loc.el?.pause(); }catch{}
            if(typeof locSync === "function") locSync();
          }
          return;
        }
        const liveT = loc.q[myCur.localIdx];
        if(liveT){
          myCur.title = String(liveT.name || myCur.title);
          myCur.artist = String(liveT.artists || myCur.artist);
          myCur.album = String(liveT.album || myCur.album);
          myCur.art = songlessSafeArtUrl(liveT.art) || myCur.art;
        }
        locPauseTimer = setTimeout(() => {
          if(myPlay === playGen && !closed && !done) pauseSnippetAudio();
        }, secs * 1000);
        startProgAnim(secs);
      }catch{}
      return;
    }

    if(myCur.kind === "spotify"){
      if(!hasSpotify()){
        if($("#sl_msg")) $("#sl_msg").textContent = "Spotify disconnected - switch to Local Files or Retro Synths.";
        return;
      }
      priorSnap.tookPlayback = true;
      if(typeof loc === "object" && loc.on && typeof locOff === "function") locOff();
      const myDev = typeof myDevice !== "undefined" ? myDevice : null;
      const targetDev = myDev || (typeof S === "object" ? S.deviceId : null);
      if(!targetDev){
        if($("#sl_msg")) $("#sl_msg").textContent = "No Spotify playback device active - start Spotify on a device or wait for DayAmp browser player.";
        return;
      }
      swappedSpotify = true;
      let usedDev = targetDev;
      try{
        if(typeof S === "object" && S.track?.uri === myCur.uri && typeof player !== "undefined" && player && S.deviceId === myDevice){
          try{ await player.seek(0); await player.resume(); usedDev = myDevice; }
          catch{ await api("/me/player/play?device_id=" + encodeURIComponent(targetDev), { method:"PUT", body:{ uris:[myCur.uri], position_ms:0 } }); usedDev = targetDev; }
        }else{
          const sendPlay = dId => api("/me/player/play?device_id=" + encodeURIComponent(dId), { method:"PUT", body:{ uris:[myCur.uri], position_ms:0 } });
          try{
            await sendPlay(targetDev);
          }catch(e){
            if(/^(404|502|503)\b/.test(String(e?.message || "")) && myDev && targetDev !== myDev){
              usedDev = myDev;
              await sendPlay(myDev);
            }else if(/^(404|502|503)\b/.test(String(e?.message || "")) && typeof S === "object" && S.deviceId && S.deviceId !== targetDev){
              usedDev = S.deviceId;
              await sendPlay(S.deviceId);
            }else{
              throw e;
            }
          }
        }
        snipDev = usedDev;
        if(closed){
          if(!priorSnap.wasPlaying && !fullOwned) pauseSpotifyRaw(usedDev);
          return;
        }
        if(myPlay !== playGen || cur !== myCur || done){
          if((done || lockedBy || cur !== myCur) && activePlayGen === myPlay) pauseSpotifyRaw(usedDev);
          return;
        }
        if(typeof applyState === "function"){
          applyState({
            track:{
              name:myCur.title,
              artists:myCur.artist,
              album:myCur.album,
              uri:myCur.uri,
              id:myCur.id,
              art:myCur.art,
              artBig:myCur.art,
              rel:myCur.year
            },
            playing:true,
            pos:0,
            dur:(typeof S === "object" && S.dur) || 180000
          });
        }
        if(usedDev !== myDev && $("#sl_msg")){
          $("#sl_msg").textContent = "Playing mystery snippet on external Spotify device (switch output to DayAmp Browser to hide title on other screens).";
        }
        armSpotifyPause(myPlay, secs);
        startProgAnim(secs);
      }catch(e){
        if(myPlay === playGen && !closed && $("#sl_msg")){
          $("#sl_msg").textContent = "Playback failed: " + String(e?.message || "check active Spotify device");
        }
      }
      return;
    }

    if(typeof S === "object" && S.playing){
      priorSnap.tookPlayback = true;
      pauseSnippetAudio();
    }
    const secPerBeat = 60 / (myCur.bpm || 120);
    for(const [m, bt, dur] of (myCur.notes || [])){
      const when = bt * secPerBeat;
      if(when >= secs) continue;
      const clampedDur = Math.min(dur * secPerBeat, Math.max(0.06, secs - when));
      const osc = partyTone(m, when, clampedDur, myCur.wave || "sawtooth", 0.045);
      if(osc) slOscs.push(osc);
    }
    startProgAnim(secs);
  };

  const revealRound = (won, who = "") => {
    done = true;
    roundWon = !!won;
    playGen++;
    clearAudio(true);
    if(typeof flashTitle === "function") flashTitle(null, 1);
    songlessSetShield(false);
    setShieldBadge(false);
    if(typeof mugenReact === "function") mugenReact(won ? "win" : "taunt", { slot:won ? 0 : 1, label:won ? "SOLVED!" : "REVEAL" });
    renderReveal(won, who);
    updateHud();
  };

  const scoreWin = who => {
    if(!cur || done || closed) return;
    const pts = Math.max(100, (SONGLESS_LADDER.length - stepIdx) * 150);
    score += pts; streak++;
    if(score > best){ best = score; LS.set("ra_songlessbest", { best }); }
    if(who && partyHost.room && who !== "Solo" && !/^P[1-4]$/.test(who)){
      partyHost.room.scores[who] = (partyHost.room.scores[who] || 0) + pts;
    }
    const ans = cur.title + (cur.artist ? " - " + cur.artist : "");
    revealRound(true, who || "Solo");
    if($("#sl_msg")) $("#sl_msg").textContent = `${who || "Correct"}! +${pts} pts -> ${ans}`;
    partyTone(72, 0, .1, "triangle", .05); partyTone(79, .1, .18, "triangle", .05);
    syncPhone(`${who || "Winner"} nailed it! ${ans}`);
  };

  const failRound = () => {
    if(!cur || done || closed) return;
    streak = 0;
    const ans = cur.title + (cur.artist ? " - " + cur.artist : "");
    revealRound(false, "");
    if($("#sl_msg")) $("#sl_msg").textContent = "Time up! Answer: " + ans;
    partyTone(50, 0, .25, "sawtooth", .04);
    syncPhone("Answer: " + ans);
  };

  const switchMode = nextMode => {
    if(closed) return;
    if(nextMode === "playlist" || nextMode === "tuner" || nextMode === "atlas"){
      if(!hasSpotify()){
        if($("#sl_msg")) $("#sl_msg").textContent = "Connect Spotify first (Menu -> Spotify Setup) to use " + (SONGLESS_POOLS.find(p => p.id === nextMode)?.label || nextMode) + ".";
        return;
      }
    }
    mode = nextMode;
    if(nextMode !== "local" || hasLocal()) LS.set("ra_songless_src", mode);
    renderSubBar();
    pickSong();
  };

  const onKey = e => {
    if(!$("#sl_hud") || closed) return;
    if(typeof isAddToPlaylistPopoverOpen === "function" && isAddToPlaylistPopoverOpen()) return;
    if(e.key === "Escape") return;
    if(isEditableTarget(e.target)) return;
    const k = e.key.toLowerCase();
    const buzzMap = { " ":"Solo", a:"P1", l:"P2", c:"P3", m:"P4" };
    if(!e.ctrlKey && !e.metaKey && !e.altKey && Object.hasOwn(buzzMap, k)){
      e.preventDefault();
      e.stopImmediatePropagation();
      if(!done && cur && !lockedBy && !e.repeat){
        lockedBy = buzzMap[k];
        playGen++;
        clearAudio(true);
        if($("#sl_msg")) $("#sl_msg").textContent = `${lockedBy} BUZZED FIRST! Type your answer below!`;
        updateHud();
        $("#sl_in")?.focus();
        syncPhone("");
      }
      return;
    }
    if(!e.ctrlKey && !e.metaKey && !e.altKey && SONGLESS_HOTKEY_BLOCK.has(k)){
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  };
  const restorePriorPlayback = (opts = {}) => {
    if(!priorSnap.tookPlayback) return;
    const rGen = ++songlessRestoreGen;
    const liveUri = typeof S === "object" ? S.track?.uri : null;
    const applyUnmaskedTrack = playingFlag => {
      if(typeof applyState === "function"){
        applyState({
          playing:!!playingFlag,
          pos:priorSnap.pos,
          dur:priorSnap.dur,
          track:priorSnap.track,
          ctx:priorSnap.ctx
        });
      }
    };
    if(!priorSnap.wasPlaying){
      if(typeof loc === "object" && loc.on && !priorSnap.wasLocal){
        if(typeof locOff === "function") locOff();
        applyUnmaskedTrack(false);
        return;
      }
      if(priorSnap.wasLocal && priorSnap.localIdx >= 0 && typeof loc === "object" && loc.q[priorSnap.localIdx]){
        if(loc.on && loc.i === priorSnap.localIdx && !priorSnap.localMidi && loc.el?.getAttribute("src")){
          try{ loc.el.pause(); loc.el.currentTime = priorSnap.localPos; }catch{}
          if(typeof locSync === "function") locSync();
        }else if(typeof locPlay === "function"){
          applyUnmaskedTrack(false);
          (async () => {
            try{
              await locPlay(priorSnap.localIdx);
              if(rGen !== songlessRestoreGen) return;
              if(typeof locCtl === "object"){
                await locCtl.pause();
                await locCtl.seek(priorSnap.localPos * 1000);
              }
            }catch{}
          })();
        }
        return;
      }
      if(typeof S === "object" && S.playing){
        if(typeof player !== "undefined" && player && S.deviceId === myDevice) try{ player.pause().catch(() => {}); }catch{}
        else if(hasSpotify() && typeof api === "function") try{ api("/me/player/pause?" + (typeof dev === "function" ? dev() : ""), { method:"PUT" }).catch(() => {}); }catch{}
      }
      if(swappedSpotify && priorSnap.uri && liveUri !== priorSnap.uri){
        /* Keep S.track synced with the live device rather than displaying stale prior track metadata; poll refreshes Connect state. */
        if(typeof poll === "function" && hasSpotify() && !opts.skipRemote) setTimeout(poll, 300);
      }else{
        applyUnmaskedTrack(false);
      }
      return;
    }

    if(priorSnap.wasLocal && priorSnap.localIdx >= 0 && typeof loc === "object" && loc.q[priorSnap.localIdx]){
      if(loc.on && loc.i === priorSnap.localIdx && !priorSnap.localMidi && loc.el?.getAttribute("src")){
        try{ loc.el.currentTime = priorSnap.localPos; loc.el.play().catch(() => {}); }catch{}
        if(typeof locSync === "function") locSync();
      }else if(typeof locPlay === "function"){
        (async () => {
          try{
            await locPlay(priorSnap.localIdx);
            if(rGen !== songlessRestoreGen) return;
            if(priorSnap.localPos > 0 && typeof locCtl === "object") await locCtl.seek(priorSnap.localPos * 1000);
          }catch{}
        })();
      }
      return;
    }

    if(priorSnap.uri && hasSpotify()){
      if(opts.skipRemote) return;
      if(typeof loc === "object" && loc.on && typeof locOff === "function") locOff();
      const sdkStillHasPrior = liveUri === priorSnap.uri && typeof player !== "undefined" && player && S.deviceId === myDevice;
      applyUnmaskedTrack(true);
      if(sdkStillHasPrior){
        try{ player.seek(Math.max(0, priorSnap.pos)).then(() => player.resume()).catch(() => {}); }catch{}
        return;
      }
      if(typeof ctl !== "undefined" && typeof ctl.playCtx === "function"){
        /* Spotify /me/player/play supports offset+position_ms for playlist/album contexts; artist/collection contexts fall back to track URI. */
        const reqBody = priorSnap.ctx && /^spotify:(playlist|album):/.test(priorSnap.ctx)
          ? { context_uri:priorSnap.ctx, offset:{ uri:priorSnap.uri }, position_ms:Math.max(0, priorSnap.pos) }
          : { uris:[priorSnap.uri], position_ms:Math.max(0, priorSnap.pos) };
        ctl.playCtx(reqBody, "list", true);
      }
    }
  };

  const twPanel = typeof twitchMountHostPanel === "function" ? twitchMountHostPanel($("#pg_host_root"), "songless", {
    onRefresh: snap => {
      const tb = $("#sl_twitch");
      if(tb) tb.classList.toggle("on", !!snap?.active);
    }
  }) : null;
  if(typeof twitchShow === "object" && twitchShow){
    twitchShow.attachGame({
      game:"songless",
      roundId:"sl:" + round,
      onIntent:intent => {
        if(closed) return;
        const who = intent.display_name || "Chat";
        if(intent.action === "buzz"){
          if(done || !cur || lockedBy) return;
          lockedBy = `Chat (${who})`;
          playGen++;
          clearAudio(true);
          if(typeof mugenReact === "function") mugenReact("attack", { slot:0, label:"TWITCH BUZZ!" });
          if($("#sl_msg")) $("#sl_msg").textContent = `${lockedBy} BUZZED FROM TWITCH! Type or read their guess in chat!`;
          syncPhone("");
          return;
        }
        if(intent.action === "song_hint" || intent.action === "hint"){
          if(done || !cur) return;
          if(stepIdx < SONGLESS_LADDER.length - 1){ stepIdx++; updateHud(); syncPhone(""); }
          const tRaw = String(cur.title || "").trim();
          const aRaw = String(cur.artist || "").trim();
          const tHint = tRaw ? `${tRaw[0].toUpperCase()}${"*".repeat(Math.max(1, Math.min(8, tRaw.length - 1)))} (${tRaw.length} chars)` : "Unknown";
          const aHint = aRaw ? `, Artist: ${aRaw[0].toUpperCase()}***` : "";
          partyTone(74, 0, .09, "triangle", .05);
          if($("#sl_msg")) $("#sl_msg").textContent = `[Channel Points] ${who} unlocked Hint (${SONGLESS_LADDER[stepIdx]}s): Starts with ${tHint}${aHint}!`;
          return;
        }
        if(intent.action === "points_gag" || intent.action === "hype_bonus" || intent.action === "bet_hype"){
          const amt = intent.action === "points_gag" ? (Number(intent.value) || 1000000) : 25000;
          [60, 64, 67, 72, 76].forEach((m, i) => partyTone(m, i * .05, .12, "triangle", .045));
          if(typeof mugenReact === "function") mugenReact("hype", { slot:"both", label:"+1M PTS!" });
          if($("#sl_msg")) $("#sl_msg").textContent = `[Channel Points] ${who} showered +${amt.toLocaleString()} MEANINGLESS POINTS!`;
          return;
        }
        if(intent.action === "sfx_callout"){
          [60, 64, 67, 72].forEach((m, i) => partyTone(m, i * .06, .11, "triangle", .045));
          if($("#sl_msg")) $("#sl_msg").textContent = `[Channel Points] ${who} triggered Fanfare SFX!`;
          return;
        }
        if(intent.action === "backdrop"){
          const bd = partyApplyTwitchBackdrop(intent.value);
          if(bd && $("#sl_msg")) $("#sl_msg").textContent = `[Channel Points] ${who} triggered ${bd.label}!`;
        }
      }
    });
  }

  const closeArena = () => { cleanup(); $("#setupBody").innerHTML = ""; $("#setup").classList.remove("show"); };
  const cleanup = (opts = {}) => {
    if(closed) return;
    closed = true;
    twPanel?.unsub?.();
    if(typeof twitchShow === "object" && twitchShow){
      twitchShow.detachGame("songless");
      if(!partyStage.handoff && !twHandoffKeep && typeof twitchShowTeardown === "function") twitchShowTeardown();
    }
    partyStageUnmount();
    reqGen++;
    playGen++;
    clearAudio(!fullOwned);
    document.removeEventListener("keydown", onKey, true);
    if(typeof removeEventListener === "function") removeEventListener("pagehide", onPageHide);
    if(hostOn){ hostOn = false; partyHostClose(); }
    if(bonusModalCleanup === cleanup) bonusModalCleanup = null;
    try{
      if(!fullOwned) restorePriorPlayback(opts);
    }finally{
      songlessSetShield(false);
    }
  };
  const onPageHide = e => {
    cleanup({ skipRemote:true });
    if(e?.persisted){
      if($("#setupBody")) $("#setupBody").innerHTML = "";
      $("#setup")?.classList?.remove("show");
    }
  };
  if(typeof addEventListener === "function") addEventListener("pagehide", onPageHide);
  resetBonusCleanup(cleanup);
  partyStageMount({
    game:"songless",
    wrapId:"sl_wrap",
    toggleBtnId:"sl_stage_btn",
    closeFn:closeArena,
    autoStage:!!(opts && typeof opts === "object" && opts.stage)
  });
  document.addEventListener("keydown", onKey, true);

  for(const p of SONGLESS_POOLS){
    const btn = $("#sl_p_" + p.id);
    if(btn) btn.onclick = () => switchMode(p.id);
  }
  const syncSlDrawers = (which = "") => {
    const sd = $("#sl_source_drawer"), ud = $("#sl_util_drawer");
    const st = $("#sl_src_tog"), ot = $("#sl_opts_tog");
    if(which === "src" && sd){
      const nextOpen = sd.hidden;
      sd.hidden = !nextOpen;
      if(ud && nextOpen) ud.hidden = true;
    }else if(which === "opts" && ud){
      const nextOpen = ud.hidden;
      ud.hidden = !nextOpen;
      if(sd && nextOpen) sd.hidden = true;
    }
    if(st && sd){ st.classList.toggle("on", !sd.hidden); st.setAttribute?.("aria-expanded", !sd.hidden ? "true" : "false"); }
    if(ot && ud){ ot.classList.toggle("on", !ud.hidden); ot.setAttribute?.("aria-expanded", !ud.hidden ? "true" : "false"); }
  };
  if($("#sl_src_tog")) $("#sl_src_tog").onclick = () => syncSlDrawers("src");
  if($("#sl_opts_tog")) $("#sl_opts_tog").onclick = () => syncSlDrawers("opts");
  if($("#sl_artist_hint")){
    $("#sl_artist_hint").onclick = () => {
      artistHintOn = !artistHintOn;
      if(typeof LS === "object" && LS?.set) LS.set("ra_sl_artist_hint", artistHintOn ? 1 : 0);
      paintArtistHint();
      syncPhone("");
    };
  }
  $("#sl_play").onclick = playSnippet;
  $("#sl_skip").onclick = () => {
    if(closed || done || !cur) return;
    if(stepIdx < SONGLESS_LADDER.length - 1){ stepIdx++; updateHud(); playSnippet(); syncPhone(""); }
    else failRound();
  };
  $("#sl_giveup").onclick = () => { if(!closed && !done && cur) failRound(); };
  $("#sl_buzz").onclick = () => {
    if(closed || done || !cur || lockedBy) return;
    lockedBy = "Solo";
    playGen++;
    clearAudio(true);
    if(typeof mugenReact === "function") mugenReact("attack", { slot:0, label:"BUZZ!" });
    if($("#sl_msg")) $("#sl_msg").textContent = "BUZZED IN! Type your guess!";
    updateHud();
    $("#sl_in")?.focus();
  };
  if($("#sl_unbuzz")){
    $("#sl_unbuzz").onclick = () => {
      if(closed || done || !lockedBy) return;
      lockedBy = "";
      if($("#sl_msg")) $("#sl_msg").textContent = "Buzz cleared — press Play Snippet or keep listening!";
      updateHud();
      syncPhone("");
    };
  }
  $("#sl_submit").onclick = () => {
    if(closed || done || !cur) return;
    const v = $("#sl_in")?.value || "";
    if(!v.trim()){ $("#sl_in")?.focus?.(); if($("#sl_msg")) $("#sl_msg").textContent = "Type a song title first!"; return; }
    if(songlessMatch(v, cur, { artistOnly: mode === "artist" })) return scoreWin(lockedBy || "Solo");
    lockedBy = "";
    if(stepIdx < SONGLESS_LADDER.length - 1){
      stepIdx++;
      if($("#sl_msg")) $("#sl_msg").textContent = "Not quite - unlocked & revealed more (" + SONGLESS_LADDER[stepIdx] + "s)!";
      updateHud(); syncPhone("");
    }else failRound();
  };
  $("#sl_in").onkeydown = e => {
    if(e.key === "Enter"){
      e.preventDefault();
      if(done) $("#sl_next")?.click();
      else $("#sl_submit")?.click();
    }
  };
  $("#sl_next").onclick = () => { if(closed) return; round++; pickSong(); };
  if($("#sl_discord_btn")) $("#sl_discord_btn").onclick = () => discordVoiceSetOpen(!discordVoice.on);
  $("#sl_twitch").onclick = () => {
    if(partyStageOn()) partyStageSet(false);
    const p = partyTwitchPanelEl();
    if(!p) return;
    p.hidden = !p.hidden;
    if(typeof twitchShow === "object" && twitchShow) twitchShow.getConfig().panelOpen = !p.hidden;
    if(!p.hidden) $("#tw_channel")?.focus?.();
  };
  $("#sl_host").onclick = async () => {
    const bx = partyHostBox();
    if(hostOn){ hostOn = false; partyHostClose(); if(bx) bx.hidden = true; $("#sl_host").textContent = "Discord / Phone Room"; updateHud(); return; }
    const artistBit = (!done && cur && (artistHintOn || mode === "artist") && cur.artist)
      ? ` · Artist: ${cur.artist}${cur.year ? " (" + cur.year + ")" : ""}`
      : "";
    const room = await partyHostOpen("songless", {
      round:round + 1, phase:done ? "reveal" : "open",
      prompt:`Round ${round + 1} - Snippet ${SONGLESS_LADDER[stepIdx]}s${artistBit}`.slice(0, 200), choices:[], reveal:"", reset:true
    }, (kind, data) => {
      if(kind === "buzz" && data && !done && cur && !lockedBy && data.rank === 1){
        lockedBy = String(data.name || "Phone");
        playGen++;
        clearAudio(true);
        if($("#sl_msg")) $("#sl_msg").textContent = `${lockedBy} BUZZED FROM PHONE! Waiting for guess...`;
        syncPhone("");
      }else if(kind === "answer" && data && !done && cur && data.text){
        if(songlessMatch(data.text, cur, { artistOnly: mode === "artist" })) scoreWin(data.name || "Phone");
        else if($("#sl_msg")) $("#sl_msg").textContent = `${data.name} guessed "${data.text}" - nope!`;
      }
    }, partyHostBox);
    if(room){
      hostOn = true;
      $("#sl_host").textContent = "Close Party Room";
      updateHud();
      if(partyStageOn()) flash("Phone room active (PIN/QR hidden in Stage Mode - press Esc to view)", true);
    }
  };
  $("#cl").onclick = closeArena;
  renderSubBar();
  pickSong();
  $("#setup").classList.add("show");
}

/* ================= Game 2: 40-Question Trivia Showdown ================= */
const TRIVIA_BANK = [
  /* 90s / 00s Music (8) */
  { cat:"90s/00s Music", q:"Which Manchester band released the 1983 12-inch electro anthem 'Blue Monday'?", choices:["Depeche Mode","New Order","Pet Shop Boys","The Human League"], ans:1 },
  { cat:"90s/00s Music", q:"Which 1995 film soundtrack featured Orbital's 'Halcyon and On and On' and The Prodigy's 'Voodoo People'?", choices:["The Matrix","Hackers","Trainspotting","Pi"], ans:1 },
  { cat:"90s/00s Music", q:"Which Daft Punk album was recorded in a Paris apartment bedroom using an E-mu SP-1200 and Akai S01?", choices:["Discovery","Human After All","Homework","Random Access Memories"], ans:2 },
  { cat:"90s/00s Music", q:"Which 1985 Motown funk-synth track glows bright gold at the climax of 'The Last Dragon'?", choices:["Word Up!","The Glow - Willie Hutch","Super Freak","Let's Groove"], ans:1 },
  { cat:"90s/00s Music", q:"Which Finnish DJ released the trance instrumental 'Sandstorm' in 1999?", choices:["Tiesto","Darude","ATB","Paul van Dyk"], ans:1 },
  { cat:"90s/00s Music", q:"On what MTV date and year did The Buggles' 'Video Killed the Radio Star' first air?", choices:["August 1, 1981","July 4, 1982","January 1, 1983","November 9, 1980"], ans:0 },
  { cat:"90s/00s Music", q:"Which Memphis hip-hop duo pioneered horrorcore and Academy Award-winning Crunk?", choices:["UGK","Three 6 Mafia","8Ball & MJG","Clipse"], ans:1 },
  { cat:"90s/00s Music", q:"Who composed the synthesizer score to Ridley Scott's 1982 film 'Blade Runner'?", choices:["Jean-Michel Jarre","Giorgio Moroder","Vangelis","Tangerine Dream"], ans:2 },
  /* Synths & Studio Gear (8) */
  { cat:"Synths & Gear", q:"What iconic 1981 silver bassline synthesizer pairs a single oscillator with an 18 dB/oct squelching resonant filter?", choices:["Roland TB-303","Korg M1","Yamaha DX7","Sequential Prophet-5"], ans:0 },
  { cat:"Synths & Gear", q:"How was the Roland TR-808 able to make its signature booming sub-bass kick and metallic cowbell in 1980?", choices:["CD-ROM samples","Discrete analog circuit synthesis","FM operator radio","Magnetic tape loops"], ans:1 },
  { cat:"Synths & Gear", q:"In what year did the Standard MIDI 1.0 specification ship from Dave Smith and Ikutaro Kakehashi?", choices:["1978","1983","1988","1991"], ans:1 },
  { cat:"Synths & Gear", q:"What baud rate does classic 5-pin DIN MIDI use on hardware synths?", choices:["9,600 bps","31,250 bps","115,200 bps","2,400 bps"], ans:1 },
  { cat:"Synths & Gear", q:"Which 1988 Akai sampler-sequencer combined 16 velocity-sensitive rubber pads with 12-bit 40 kHz sampling?", choices:["MPC-60","ASR-10","SP-1200","S950"], ans:0 },
  { cat:"Synths & Gear", q:"In General MIDI (GM1), which MIDI channel (1-indexed) is permanently reserved for percussion drums?", choices:["Channel 1","Channel 9","Channel 10","Channel 16"], ans:2 },
  { cat:"Synths & Gear", q:"What tiny Casio VL-Tone rhythm preset was famously played unchanged on Trio's 1982 hit 'Da Da Da'?", choices:["Waltz","Rock 1","Beguine","March"], ans:1 },
  { cat:"Synths & Gear", q:"What 1997 Justin Frankel MP3 player inspired Winamp's classic 275x116 pixel docked stack?", choices:["Sonique","Winamp 1.x / 2.x","Musicmatch","AudioGalaxy"], ans:1 },
  /* Phone Phreaking & Telecom (8) */
  { cat:"Phone Phreaks", q:"Which single audio frequency signaled an idle North American Bell long-distance SF trunk?", choices:["1000 Hz","2600 Hz","1633 Hz","440 Hz"], ans:1 },
  { cat:"Phone Phreaks", q:"Late-1960s phreak John Draper earned the handle 'Cap'n Crunch' using what 2600 Hz toy introduced to him by blind phreaks?", choices:["A toy cereal bosun's whistle","A piano tuning fork","A shortwave telegraph key","An Apple II cassette tape"], ans:0 },
  { cat:"Phone Phreaks", q:"Which hidden fourth DTMF column frequency unlocked military AUTOVON Flash Override (A) preemption?", choices:["1209 Hz","1477 Hz","1633 Hz","2200 Hz"], ans:2 },
  { cat:"Phone Phreaks", q:"What crystal frequency did phreaks solder into a Radio Shack pocket tone dialer to turn it into a 1700+2200 Hz Red Box?", choices:["3.5795 MHz","6.5536 MHz","14.318 MHz","1.8432 MHz"], ans:1 },
  { cat:"Phone Phreaks", q:"In Bell's 1960 multi-frequency (MF) trunk signaling, which two key-pulse tones opened and closed a digit register?", choices:["KP (1100+1700 Hz) & ST (1500+1700 Hz)","RING & TIP","HOOK & FLASH","ANI & ONI"], ans:0 },
  { cat:"Phone Phreaks", q:"Why did Bell upgrade its digital central-office calibration test line from 1000 Hz to 1004 Hz?", choices:["1000 Hz rattled handset diaphragms","1000 Hz divides 8000 Hz PCM evenly and hid quantization noise","To match European CCITT rings","Lawsuit by Western Electric"], ans:1 },
  { cat:"Phone Phreaks", q:"What shortwave station in Russia has been transmitting mechanical buzzes on 4625 kHz since 1982?", choices:["Lincolnshire Poacher","UVB-76 (The Buzzer)","Swedish Rhapsody","Atencio"], ans:1 },
  { cat:"Phone Phreaks", q:"Which small Minnesota town kept North America's last 2600 Hz listening trunk alive until June 2006?", choices:["Duluth (218)","Wawina (218)","Bemidji (218)","Fargo (701)"], ans:1 },
  /* Rhythm Games & Demoscene (8) */
  { cat:"Rhythm & Demos", q:"What does a White / Cyan 'MFC' badge represent in 4-panel Step Stream rhythm charts?", choices:["Most Fast Clear","Marvelous Full Combo (100% highest window)","Manual Foot Chart","MIDI File Clear"], ans:1 },
  { cat:"Rhythm & Demos", q:"What open-source visualizer engine originally created by Ryan Geiss renders MilkDrop presets via WebGL?", choices:["Butterchurn","G-Force","ProjectM-DX","AVS"], ans:0 },
  { cat:"Rhythm & Demos", q:"What file extension stores classic 1998-2003 Winamp skin ZIP bundles containing main.bmp and pledit.txt?", choices:[".wal",".wsz",".thm",".wmp"], ans:1 },
  { cat:"Rhythm & Demos", q:"Which two classic 4-panel step chart file formats contain #BPMS, #OFFSET, and #NOTES headers?", choices:[".osu & .bms",".sm & .ssc",".dwi & .sf2",".ksh & .txt"], ans:1 },
  { cat:"Rhythm & Demos", q:"How do classic 2D fighting game stages store palette-indexed sprites beside their .def definition file?", choices:[".wad",".sff",".pak",".bsp"], ans:1 },
  { cat:"Rhythm & Demos", q:"In a 1999 PC cracktro or keygen, what classic visual effect draws horizontally moving colored scanline bands?", choices:["Phong voxel map","Copper raster bars","Raytraced caustics","Shadow volumes"], ans:1 },
  { cat:"Rhythm & Demos", q:"In a standard Step Stream judgment ladder, which timing window is tightest?", choices:["Great","Good","Marvelous","Perfect"], ans:2 },
  { cat:"Rhythm & Demos", q:"What classic 1986 Konami NES code unlocked thirty lives or secret tests via Up Up Down Down Left Right Left Right B A?", choices:["Sega 32X boot","The Konami Code","Mode 7 BIOS","Famicom Disk System"], ans:1 },
  /* Live WebAudio Ear Test (8) */
  { cat:"Ear Test (Audio)", q:"Listen to this two-note interval. Which musical interval is playing?", choices:["Minor 3rd (3 semitones)","Perfect 5th (7 semitones)","Tritone (6 semitones)","Octave (12 semitones)"], ans:1,
    audio:{ kind:"interval", notes:[60, 67] } },
  { cat:"Ear Test (Audio)", q:"Listen closely to this triad played together and broken apart. Is it Major or Minor?", choices:["Major triad","Minor triad","Diminished triad","Suspended 4th"], ans:1,
    audio:{ kind:"chord", notes:[60, 63, 67] } },
  { cat:"Ear Test (Audio)", q:"Which bright triad quality is sounding here?", choices:["Minor triad","Diminished triad","Major triad","Power chord (fifth)"], ans:2,
    audio:{ kind:"chord", notes:[60, 64, 67] } },
  { cat:"Ear Test (Audio)", q:"Listen to these two notes spanning wide apart. What interval is this?", choices:["Major 2nd","Minor 3rd","Perfect 4th","Octave"], ans:3,
    audio:{ kind:"interval", notes:[57, 69] } },
  { cat:"Ear Test (Audio)", q:"Listen to this unstable sci-fi 'Devil's Interval'. Which interval is sounding?", choices:["Major 3rd","Tritone (Augmented 4th)","Perfect 5th","Octave"], ans:1,
    audio:{ kind:"interval", notes:[60, 66] } },
  { cat:"Ear Test (Audio)", q:"Listen to this pure hollow, smooth synthesizer wave with zero upper harmonics. Which waveform is it?", choices:["Pure Sine wave","Buzzy Sawtooth wave","Harsh Noise burst","Bitcrushed Pulse"], ans:0,
    audio:{ kind:"wave", wave:"sine", midi:64 } },
  { cat:"Ear Test (Audio)", q:"Listen to this Bell system telephone frequency. Which iconic frequency are you hearing?", choices:["120 Hz mains hum","1004 Hz test milliwatt","2600 Hz trunk seize tone","8000 Hz dog whistle"], ans:2,
    audio:{ kind:"hz", hz:2600 } },
  { cat:"Ear Test (Audio)", q:"Count this steady click pulse. Roughly what tempo (BPM) is playing?", choices:["60 BPM (slow ballad)","90 BPM (boom bap)","140 BPM (fast dub/trance)","210 BPM (speedcore)"], ans:2,
    audio:{ kind:"bpm", bpm:140 } }
];

function triviaScore(ok, elapsedMs, streak){
  if(!ok) return 0;
  const speed = Math.max(0, Math.min(100, Math.round((15000 - Math.max(0, elapsedMs || 0)) / 150)));
  const bonus = Math.min(4, Math.max(0, streak | 0)) * 25;
  return 100 + speed + bonus;
}

function partyDualTone(freqs, delaySec, durSec, wave = "sine", vol = 0.028){
  initAudio();
  if(!ac || !Array.isArray(freqs) || !freqs.length) return;
  const t = ac.currentTime + Math.max(0.005, delaySec || 0);
  const d = Math.max(0.025, durSec || 0.1);
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.005);
  g.gain.setValueAtTime(vol, Math.max(t + 0.006, t + d - 0.006));
  g.gain.exponentialRampToValueAtTime(0.0004, t + d);
  g.connect(ac.destination);
  if(synthBus) g.connect(synthBus);
  for(const hz of freqs){
    const o = ac.createOscillator();
    o.type = wave; o.frequency.setValueAtTime(hz, t);
    o.connect(g);
    o.start(t); o.stop(t + d + 0.015);
  }
}

const PARTY_DTMF = {
  "1":[697,1209],"2":[697,1336],"3":[697,1477],"4":[770,1209],"5":[770,1336],"6":[770,1477],
  "7":[852,1209],"8":[852,1336],"9":[852,1477],"*":[941,1209],"0":[941,1336],"#":[941,1477]
};

function triviaPlayAudio(spec){
  if(!spec) return;
  if(spec.kind === "interval"){
    partyTone(spec.notes[0], 0.02, 0.45, "triangle", 0.05);
    partyTone(spec.notes[1], 0.52, 0.55, "triangle", 0.05);
  } else if(spec.kind === "chord"){
    for(const n of spec.notes) partyTone(n, 0.02, 0.65, "triangle", 0.032);
    spec.notes.forEach((n, i) => partyTone(n, 0.72 + i * 0.16, 0.35, "triangle", 0.045));
  } else if(spec.kind === "wave"){
    partyTone(spec.midi, 0.02, 0.9, spec.wave || "sine", 0.055);
  } else if(spec.kind === "hz"){
    partyDualTone([spec.hz], 0.02, 0.75, "sine", 0.04);
  } else if(spec.kind === "bpm"){
    const step = 60 / (spec.bpm || 120);
    for(let i = 0; i < 6; i++) partyTone(i % 4 === 0 ? 84 : 76, 0.02 + i * step, 0.07, "square", 0.04);
  } else if(spec.kind === "sit"){
    partyDualTone([913.8], 0.02, 0.274, "sine", 0.032);
    partyDualTone([1370.6], 0.30, 0.274, "sine", 0.032);
    partyDualTone([1776.7], 0.58, 0.380, "sine", 0.032);
  } else if(spec.kind === "redbox"){
    let t = 0.02;
    for(const coin of (spec.coins || ["Q"])){
      const count = coin === "N" ? 1 : coin === "D" ? 2 : 5;
      const onSec = coin === "Q" ? 0.033 : 0.066;
      for(let i = 0; i < count; i++){
        partyDualTone([1700, 2200], t, onSec, "sine", 0.032);
        t += onSec * 2;
      }
      t += 0.24;
    }
  } else if(spec.kind === "dtmf"){
    let t = 0.02;
    for(const ch of String(spec.digits || "2600")){
      const pair = PARTY_DTMF[ch];
      if(pair) partyDualTone(pair, t, 0.14, "sine", 0.03);
      t += 0.21;
    }
  } else if(spec.kind === "mf"){
    // Rate & Route Operator: KP (1100+1700), 1 (700+900), 4 (700+1300), 1 (700+900), ST (1500+1700)
    const seq = spec.freqs || [[1100,1700],[700,900],[700,1300],[700,900],[1500,1700]];
    seq.forEach((pair, i) => partyDualTone(pair, 0.02 + i * 0.16, i === 0 || i === seq.length - 1 ? 0.12 : 0.08, "sine", 0.03));
  } else if(spec.kind === "seq"){
    for(const item of (spec.seq || [])){
      partyTone(item[0], 0.02 + (item[1] || 0), item[2] || 0.28, spec.wave || "triangle", spec.vol || 0.042);
    }
  }
}

function triviaOpen(opts = {}){
  resetBonusCleanup(null);
  eggFound("SRCH:trivia");
  const st = plainObj(LS.get("ra_triviabest"));
  let best = Math.round(clampNum(st.best, 0, 999999, 0));
  let order = TRIVIA_BANK.map((_, i) => i).sort(() => Math.random() - .5), qPos = 0;
  let score = 0, streak = 0, round = 0, answered = false, qStart = performance.now(), hostOn = false;
  const isPhone = !!document.body?.classList?.contains("phone") || (typeof innerWidth === "number" && innerWidth <= 600);

  $("#setup .h").textContent = "DayTrivia Showdown";
  $("#setupBody").innerHTML = `<div id="tr_wrap" data-pg-capture="1">
    <div class="tr_top">
      <div id="tr_hud"></div>
      <div class="tr_top_acts">
        <button type="button" id="tr_discord_btn" class="dv_tog_btn${discordVoice.on ? " on" : ""}" aria-pressed="${discordVoice.on ? "true" : "false"}" title="Toggle live Discord Voice &amp; Spotlight Overlay">Discord</button>
        <button type="button" id="tr_more_tog" class="tr_ghost_btn" aria-expanded="false">Room &amp; Modes v</button>
        <button type="button" id="tr_stage_btn" class="pg_stage_btn">${isPhone ? "Stage Mode" : "Stage Mode [F]"}</button>
      </div>
    </div>
    <div id="tr_more_drawer" class="tr_drawer" hidden>
      <button type="button" id="tr_jeop">Daypardy! Board</button>
      <button type="button" id="tr_host">Discord / Phone Room</button>
      <button type="button" id="tr_twitch" class="pg_tw_quiet">Twitch Show</button>
    </div>
    <div class="tr_q_card">
      <div class="tr_cat_row">
        <span id="tr_cat"></span>
        <button type="button" id="tr_replay" hidden>Replay Audio Cue</button>
      </div>
      <div id="tr_q"></div>
    </div>
    <div id="tr_opts"></div>
    <div id="tr_tw_badge" class="tw_badge" hidden></div>
    <div id="tr_tw_tally" class="tw_tally" hidden></div>
    <div class="tr_foot">
      <div id="tr_msg"></div>
      <div class="phbar tr_acts">
        <button type="button" id="tr_next" class="tr_primary_btn on">Next Question</button>
      </div>
    </div>
  </div>
  <div id="pg_host_root" data-pg-host-only="1">
    <div id="pg_box" class="pg_box" hidden>
      <canvas id="pg_qr" class="pg_qr" width="128" height="128"></canvas>
      <div class="pg_meta">
        <div id="pg_pin" class="pg_pin"></div>
        <div id="pg_url" class="pg_url"></div>
        <div id="pg_players" class="pg_players"></div>
      </div>
    </div>
  </div>
  <div class="phbar pg_modal_foot" style="margin-top:8px"><button type="button" id="cl">Close DayTrivia</button></div>`;

  let trTally = [0, 0, 0, 0], trBuzzName = "", trEliminated = new Set(), trDouble = false;
  const paintTrTwitch = () => {
    const badge = $("#tr_tw_badge"), tallyEl = $("#tr_tw_tally");
    const twOn = typeof twitchShow === "object" && twitchShow && twitchShow.isActive();
    const total = trTally.reduce((a, b) => a + b, 0);
    if(badge){
      badge.hidden = !trBuzzName;
      badge.textContent = trBuzzName ? `Twitch Chat Buzz: ${trBuzzName}` : "";
    }
    if(tallyEl){
      tallyEl.hidden = answered || (!twOn && total === 0);
      if(!tallyEl.hidden){
        tallyEl.replaceChildren();
        const hd = document.createElement("div");
        hd.className = "tw_tally_hd";
        const lbl = document.createElement("span");
        lbl.textContent = `Chat Vote Tally (!a-!d) - ${total} vote${total === 1 ? "" : "s"}`;
        const lockBtn = document.createElement("button");
        lockBtn.type = "button";
        lockBtn.id = "tr_tw_lock_vote";
        lockBtn.textContent = "Lock Chat Pick";
        const pl = typeof twitchResolveVotePlurality === "function" ? twitchResolveVotePlurality(trTally) : { winner:-1 };
        lockBtn.disabled = pl.winner < 0 || answered;
        lockBtn.onclick = () => { if(pl.winner >= 0) pickAns(pl.winner); };
        hd.append(lbl, lockBtn);
        const grid = document.createElement("div");
        grid.className = "tw_tally_bars";
        ["A", "B", "C", "D"].forEach((ch, idx) => {
          const row = document.createElement("div");
          row.className = "tw_tally_row";
          const pct = total ? Math.round((trTally[idx] * 100) / total) : 0;
          const kSpan = document.createElement("span"); kSpan.textContent = `${ch}: ${trTally[idx]}`;
          const bar = document.createElement("div"); bar.className = "tw_tally_track";
          const fillEl = document.createElement("i"); fillEl.style.width = pct + "%";
          bar.append(fillEl);
          const pSpan = document.createElement("span"); pSpan.textContent = pct + "%";
          row.append(kSpan, bar, pSpan);
          grid.append(row);
        });
        tallyEl.append(hd, grid);
      }
    }
  };

  const syncPhone = async (qObj, rev = "") => {
    if(!partyHost.room) return;
    await partyHostPush({
      game:"trivia",
      round:round + 1,
      phase:answered ? "reveal" : "open",
      prompt:`[${qObj.cat}] ${qObj.q}`,
      choices:qObj.choices,
      reveal:rev,
      reset:!answered && !rev
    });
  };

  const renderQ = () => {
    if(qPos >= order.length){ order = TRIVIA_BANK.map((_, i) => i).sort(() => Math.random() - .5); qPos = 0; }
    const q = TRIVIA_BANK[order[qPos]];
    answered = false; qStart = performance.now();
    trTally = [0, 0, 0, 0]; trBuzzName = ""; trEliminated.clear(); trDouble = false;
    if(typeof twitchShow === "object" && twitchShow) twitchShow.setRound("tr:" + round, true);
    $("#tr_hud").textContent = `Q${round + 1} (${TRIVIA_BANK.length}-Q Bank) · SCORE ${score} · STREAK ${streak} · BEST ${best}`;
    $("#tr_cat").textContent = q.cat;
    $("#tr_q").textContent = q.q;
    $("#tr_msg").textContent = "Pick A-D or press keys 1-4.";
    const rep = $("#tr_replay");
    rep.hidden = !q.audio;
    rep.onclick = () => triviaPlayAudio(q.audio);
    if(q.audio) triviaPlayAudio(q.audio);

    const optBox = $("#tr_opts"); optBox.textContent = "";
    q.choices.forEach((lbl, idx) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "tr_opt";
      const kSpan = document.createElement("span");
      kSpan.className = "tr_key";
      kSpan.textContent = ["A", "B", "C", "D"][idx];
      const lSpan = document.createElement("span");
      lSpan.className = "tr_lbl";
      lSpan.textContent = lbl;
      b.append(kSpan, lSpan);
      b.onclick = () => pickAns(idx);
      optBox.append(b);
    });
    paintTrTwitch();
    syncPhone(q, "");
    discordVoiceUpdate({
      game:"trivia",
      gameTitle:"DayTrivia Showdown",
      topic:`[${q.cat}] ${q.q}`,
      spotlight:{ up:"", buzzed:trBuzzName || "", role:"PICK A-D" }
    });
  };

  const pickAns = idx => {
    if(answered || trEliminated.has(idx)) return;
    answered = true;
    const q = TRIVIA_BANK[order[qPos]];
    const ok = idx === q.ans;
    const rawPts = triviaScore(ok, performance.now() - qStart, streak);
    const pts = (ok && trDouble) ? rawPts * 2 : rawPts;
    if(ok){ score += pts; streak++; if(score > best){ best = score; LS.set("ra_triviabest", { best }); } partyTone(76, 0, .1, "triangle", .05); partyTone(83, .09, .16, "triangle", .05); }
    else { streak = 0; partyTone(48, 0, .24, "sawtooth", .04); }
    const btns = [...$$("#tr_opts .tr_opt")];
    btns.forEach((b, i) => {
      if(i === q.ans) b.classList.add("on");
      else if(i === idx && !ok) b.classList.add("bad");
      b.disabled = true;
    });
    $("#tr_hud").textContent = `Q${round + 1} (${TRIVIA_BANK.length}-Q Bank) · SCORE ${score} · STREAK ${streak} · BEST ${best}`;
    $("#tr_msg").textContent = (ok ? `Correct! +${pts}${trDouble ? " (2X CP!)" : ""} pts - ` : "Wrong! Answer: ") + ["A", "B", "C", "D"][q.ans] + ". " + q.choices[q.ans];
    paintTrTwitch();
    syncPhone(q, "Answer: " + q.choices[q.ans]);
  };

  const onKey = e => {
    if(!$("#tr_opts")) return;
    if(e.key >= "1" && e.key <= "4" && !isEditableTarget(e.target)){
      e.preventDefault(); e.stopPropagation();
      pickAns(Number(e.key) - 1);
    }
  };
  const twPanel = typeof twitchMountHostPanel === "function" ? twitchMountHostPanel($("#pg_host_root"), "trivia", {
    onRefresh: snap => {
      const tb = $("#tr_twitch");
      if(tb) tb.classList.toggle("on", !!snap?.active);
      paintTrTwitch();
    }
  }) : null;
  if(typeof twitchShow === "object" && twitchShow){
    twitchShow.attachGame({
      game:"trivia",
      roundId:"tr:" + round,
      onIntent:intent => {
        if(!$("#tr_opts") || answered) return;
        const who = intent.display_name || "Chat";
        if(intent.action === "buzz" && !trBuzzName){
          trBuzzName = who;
          partyTone(74, 0, .09, "triangle", .05);
          paintTrTwitch();
          return;
        }
        if(intent.action === "vote" && intent.value >= 0 && intent.value < 4){
          if(trEliminated.has(intent.value)) return;
          trTally[intent.value]++;
          paintTrTwitch();
          return;
        }
        if(intent.action === "hint" || intent.action === "song_hint"){
          const q = TRIVIA_BANK[order[qPos]];
          if(!q || typeof twitchPickHintElimination !== "function") return;
          const idx = twitchPickHintElimination(q.ans, trEliminated, q.choices.length);
          if(idx < 0) return;
          trEliminated.add(idx);
          trTally[idx] = 0;
          const btn = $$("#tr_opts .tr_opt")[idx];
          if(btn){ btn.disabled = true; btn.dataset.elim = "1"; }
          const letter = ["A", "B", "C", "D"][idx] || String(idx + 1);
          partyTone(69, 0, .08, "triangle", .045);
          if($("#tr_msg")) $("#tr_msg").textContent = `[Channel Points] ${who} eliminated option ${letter}!`;
          paintTrTwitch();
          return;
        }
        if(intent.action === "points_gag" || intent.action === "hype_bonus" || intent.action === "bet_hype"){
          trDouble = true;
          const amt = intent.action === "points_gag" ? (Number(intent.value) || 1000000) : 500;
          [60, 64, 67, 72, 79].forEach((m, i) => partyTone(m, i * .05, .12, "triangle", .045));
          if(typeof mugenReact === "function") mugenReact("hype", { slot:"both", label:"2X +1M!" });
          if($("#tr_msg")) $("#tr_msg").textContent = `[Channel Points] ${who} activated 2X BONUS + ${amt.toLocaleString()} Meaningless Points!`;
          return;
        }
        if(intent.action === "sfx_callout"){
          [60, 64, 67, 72].forEach((m, i) => partyTone(m, i * .06, .11, "triangle", .045));
          if($("#tr_msg")) $("#tr_msg").textContent = `[Channel Points] ${who} blasted Fanfare SFX!`;
          return;
        }
        if(intent.action === "backdrop"){
          const bd = partyApplyTwitchBackdrop(intent.value);
          if(bd && $("#tr_msg")) $("#tr_msg").textContent = `[Channel Points] ${who} triggered ${bd.label}!`;
        }
      }
    });
  }
  const closeArena = () => { cleanup(); $("#setupBody").innerHTML = ""; $("#setup").classList.remove("show"); };
  const cleanup = () => {
    twPanel?.unsub?.();
    if(typeof twitchShow === "object" && twitchShow){
      twitchShow.detachGame("trivia");
      if(!partyStage.handoff && !twHandoffKeep && typeof twitchShowTeardown === "function") twitchShowTeardown();
    }
    partyStageUnmount();
    document.removeEventListener("keydown", onKey, true);
    if(hostOn){ hostOn = false; partyHostClose(); }
    if(bonusModalCleanup === cleanup) bonusModalCleanup = null;
  };
  resetBonusCleanup(cleanup);
  partyStageMount({
    game:"trivia",
    wrapId:"tr_wrap",
    toggleBtnId:"tr_stage_btn",
    closeFn:closeArena,
    autoStage:!!(opts && typeof opts === "object" && opts.stage)
  });
  document.addEventListener("keydown", onKey, true);

  let trMoreOpen = false;
  if($("#tr_more_tog")){
    $("#tr_more_tog").onclick = () => {
      trMoreOpen = !trMoreOpen;
      const dr = $("#tr_more_drawer"), tg = $("#tr_more_tog");
      if(dr) dr.hidden = !trMoreOpen;
      if(tg){
        tg.classList?.toggle?.("on", trMoreOpen);
        tg.setAttribute?.("aria-expanded", trMoreOpen ? "true" : "false");
        tg.textContent = trMoreOpen ? "Room & Modes ^" : "Room & Modes v";
      }
    };
  }
  if($("#tr_discord_btn")) $("#tr_discord_btn").onclick = () => discordVoiceSetOpen(!discordVoice.on);
  $("#tr_next").onclick = () => { round++; qPos++; renderQ(); };
  $("#tr_jeop").onclick = () => partyGameHandoff(() => jeopardyOpen("classic", { stage:partyStageOn() }));
  $("#tr_twitch").onclick = () => {
    if(partyStageOn()) partyStageSet(false);
    const p = partyTwitchPanelEl();
    if(!p) return;
    p.hidden = !p.hidden;
    if(typeof twitchShow === "object" && twitchShow) twitchShow.getConfig().panelOpen = !p.hidden;
    if(!p.hidden) $("#tw_channel")?.focus?.();
  };
  $("#tr_host").onclick = async () => {
    const bx = partyHostBox();
    if(hostOn){ hostOn = false; partyHostClose(); if(bx) bx.hidden = true; $("#tr_host").textContent = "Discord / Phone Room"; return; }
    const q = TRIVIA_BANK[order[qPos]];
    const room = await partyHostOpen("trivia", {
      round:round + 1, phase:answered ? "reveal" : "open",
      prompt:`[${q.cat}] ${q.q}`, choices:q.choices, reveal:"", reset:true
    }, (kind, data, rm) => {
      if(kind === "answer" && data && typeof data.choice === "number"){
        const curQ = TRIVIA_BANK[order[qPos]];
        const ok = data.choice === curQ.ans;
        const pts = triviaScore(ok, performance.now() - qStart, 1);
        const nm = String(data.name || "Phone");
        if(ok) rm.scores[nm] = (rm.scores[nm] || 0) + pts;
        $("#tr_msg").textContent = `${nm} locked in ${["A", "B", "C", "D"][data.choice]}${ok ? " (+" + pts + "!)" : ""}`;
      }
    }, partyHostBox);
    if(room){
      hostOn = true;
      $("#tr_host").textContent = "Close Party Room";
      if(partyStageOn()) flash("Phone room active (PIN/QR hidden in Stage Mode - press Esc to view)", true);
    }
  };
  $("#cl").onclick = closeArena;
  renderQ();
  $("#setup").classList.add("show");
}

/* ================= Game 3: Full-Fledged JEOPARDY! Party Board ================= */
const JEOPARDY_CATS = [
  {
    name:"90s/00s Music",
    clues:[
      { val:200, clue:"Released as a 1983 12-inch single, this Manchester synth anthem opens with a binary-coded sleeve design.", choices:["Blue Monday","Relax","West End Girls","Tainted Love"], ans:0, accept:["new order"] },
      { val:400, clue:"This 1995 film soundtrack blasts Orbital's 'Halcyon and On and On' over New York terminal screens.", choices:["The Net","Hackers","Johnny Mnemonic","Sneakers"], ans:1, accept:["hackers 1995"] },
      { val:600, clue:"Daft Punk recorded this 1997 debut LP in a Paris bedroom with an E-mu SP-1200.", choices:["Discovery","Homework","Human After All","Alive 1997"], ans:1 },
      { val:800, clue:"This 1985 Motown-synth anthem by Willie Hutch wraps Berry Gordy's 'The Last Dragon' climax in gold.", choices:["Super Freak","The Glow","Electric Avenue","Rhythm Nation"], ans:1, accept:["willie hutch"] },
      { val:1000, clue:"This composer crafted the soaring CS-80 synthesizer score for Ridley Scott's 1982 'Blade Runner'.", choices:["Giorgio Moroder","Wendy Carlos","Vangelis","Brian Eno"], ans:2 }
    ]
  },
  {
    name:"Synths & Gear",
    clues:[
      { val:200, clue:"In General MIDI Level 1, this 1-indexed channel is strictly reserved for drum kits and percussion.", choices:["Channel 1","Channel 9","Channel 10","Channel 16"], ans:2, accept:["10","ch 10","channel ten"] },
      { val:400, clue:"Silver desktop box from 1981 whose 18 dB/oct resonant filter literally invented Acid House.", choices:["Roland TB-303","Korg MS-20","Yamaha DX7","Moog Prodigy"], ans:0, accept:["tb303","303"] },
      { val:600, clue:"All classic 5-pin DIN MIDI hardware cables run serially at this exact bit rate.", choices:["9,600 bps","31,250 bps","64,000 bps","115,200 bps"], ans:1, accept:["31250","31250 bps"] },
      { val:800, clue:"This 1988 Akai workstation paired 16 velocity rubber pads with 12-bit 40 kHz sampling.", choices:["MPC-60","Ensoniq Mirage","Fairlight CMI","SP-404"], ans:0, accept:["mpc60","akai mpc 60"] },
      { val:1000, clue:"This Trio 1982 hit 'Da Da Da' used an unchanged 'Rock 1' preset rhythm on this pocket keyboard.", choices:["Casio VL-1 (VL-Tone)","Suzuki Omnichord","Yamaha PSS-470","Stylophone"], ans:0, accept:["casio vl1","vl1","vl-tone"] }
    ]
  },
  {
    name:"Phone Phreaks",
    clues:[
      { val:200, clue:"Playing this single frequency seized an idle Bell System long-distance SF trunk.", choices:["1000 Hz","2600 Hz","1633 Hz","440 Hz"], ans:1, accept:["2600","2600hz"] },
      { val:400, clue:"John Draper earned the handle 'Cap'n Crunch' after finding this 2600 Hz instrument in a cereal box.", choices:["A plastic bosun whistle","A toy harmonica","A metal kazoo","A clicker frog"], ans:0, accept:["bosun whistle","whistle"] },
      { val:600, clue:"Phreaks swapped a 6.5536 MHz crystal into Radio Shack dialers to forge these 1700+2200 Hz coin tones.", choices:["Blue Box","Red Box","Silver Box","Green Box"], ans:1, accept:["redbox"] },
      { val:800, clue:"Military AUTOVON phones hid a fourth DTMF column at this frequency for Flash Override precedence.", choices:["1477 Hz","1633 Hz","2200 Hz","913.8 Hz"], ans:1, accept:["1633","1633hz"] },
      { val:1000, clue:"On June 15, 2006, North America's final 2600-listening trunk was disconnected in this Minnesota town.", choices:["Wawina (218)","Duluth (218)","International Falls","Moorhead"], ans:0, accept:["wawina","wawina minnesota"] }
    ]
  },
  {
    name:"Rhythm & Demos",
    clues:[
      { val:200, clue:"Justin Frankel launched this 1997 classic MP3 player whose 275x116 dock inspired DayAmp.", choices:["Sonique","Winamp","Foobar2000","Audion"], ans:1 },
      { val:400, clue:"Ryan Geiss's MilkDrop presets run inside modern browsers thanks to this WebGL rewrite.", choices:["Butterchurn","AVS-JS","GeissGL","ShaderToy"], ans:0 },
      { val:600, clue:"Classic 1998-2003 Winamp skin ZIP bundles store main.bmp and viscolor.txt under this extension.", choices:[".wal",".wsz",".thm",".skn"], ans:1, accept:["wsz"] },
      { val:800, clue:"On 4-panel Step Stream charts, hitting 100% Marvelous on 20+ arrows earns this cyan badge.", choices:["MFC","PFC","SDG","AAA"], ans:0, accept:["marvelous full combo"] },
      { val:1000, clue:"90s DOS demos and keygens animated horizontal color gradients across scanlines using this CRT trick.", choices:["Copper raster bars","Z-buffer shadows","MIP mapping","Mode 13h dithering"], ans:0, accept:["raster bars","copper bars"] }
    ]
  },
  {
    name:"Live Ear Test",
    clues:[
      { val:200, clue:"AUDIO CUE: Listen to this hollow, pure wave shape containing zero upper harmonics.", choices:["Sine wave","Sawtooth wave","Square wave","White noise"], ans:0,
        audio:{ kind:"wave", wave:"sine", midi:64 } },
      { val:400, clue:"AUDIO CUE: Identify this rock-solid seven-semitone power chord interval.", choices:["Minor 3rd","Perfect 5th","Octave","Major 6th"], ans:1,
        audio:{ kind:"interval", notes:[60, 67] } },
      { val:600, clue:"AUDIO CUE: Is this broken-and-struck triad Major or Minor?", choices:["Major triad","Minor triad","Augmented triad","Diminished"], ans:1,
        audio:{ kind:"chord", notes:[60, 63, 67] } },
      { val:800, clue:"AUDIO CUE: Name this ominous six-semitone interval nicknamed 'diabolus in musica'.", choices:["Perfect 4th","Tritone","Minor 6th","Octave"], ans:1,
        audio:{ kind:"interval", notes:[60, 66] } },
      { val:1000, clue:"AUDIO CUE: Identify the exact telecom tone frequency sounding right now.", choices:["1004 Hz Milliwatt","1633 Hz AUTOVON","2600 Hz Trunk Seize","440 Hz Concert A"], ans:2,
        audio:{ kind:"hz", hz:2600 } }
    ]
  },
  {
    name:"Weird Machines",
    clues:[
      { val:200, clue:"What computer-science term describes a program that prints its own exact source code without reading itself?", choices:["Polyglot","Quine","Gadget","Bootloader"], ans:1 },
      { val:400, clue:"What file craft makes one byte sequence valid simultaneously as both a .mid file and an .lrc file?", choices:["Steganography","A polyglot file","XOR packing","Dead-strip padding"], ans:1, accept:["polyglot"] },
      { val:600, clue:"This minimalist 8-command tape machine manipulates pointers with > < + - [ ] . ,", choices:["Brainfuck","FALSE","Whitespace","Befunge"], ans:0 },
      { val:800, clue:"Short C/JS integer formulas like t*(t>>8|t>>9)&46 turn pure arithmetic bitshifts into music called:", choices:["Bytebeat","Karplus-Strong","Granular FM","Wavefolder"], ans:0 },
      { val:1000, clue:"Noncing a Git commit message header until its SHA-1 begins with 2600 produces a:", choices:["Replay token","Vanity commit hash","Merkle proof","Sidechain tag"], ans:1, accept:["vanity hash","vanity commit"] }
    ]
  }
];

const JEOPARDY_FINAL = {
  cat:"NETWORK HISTORY",
  clue:"Every U.S. digital T1 calibration milliwatt line switched from 1000 Hz to this frequency to avoid hitting the same 8 PCM samples.",
  choices:["914 Hz","1004 Hz","1633 Hz","2600 Hz"],
  ans:1,
  accept:["1004","1004hz","1004 hz"]
};

const JEOPARDY_DEEP_CATS = [
  {
    name:"Phreaking & Telecom",
    clues:[
      { val:200, clue:"AUDIO CLUE: John Draper (Cap'n Crunch) used a cereal-box whistle at this frequency to seize an idle Bell trunk.", choices:["1004 Hz","1633 Hz","2600 Hz","440 Hz"], ans:2, accept:["2600","2600 hz"],
        audio:{ kind:"hz", hz:2600 } },
      { val:400, clue:"AUDIO CLUE: This rising three-tone North American Bellcore/AT&T SIT (913.8 -> 1370.6 -> 1776.7 Hz) precedes 'We're sorry, your call cannot be completed...'", choices:["SIT (Intercept Trio)","AUTOVON Override","Dial Tone","ANI Ringback"], ans:0, accept:["sit","special information tone","intercept"],
        audio:{ kind:"sit" } },
      { val:600, clue:"AUDIO CLUE: Five rapid 33ms dual-tone bursts at 1700+2200 Hz from a Red Box tell a payphone you dropped what coin?", choices:["A Nickel ($0.05)","A Dime ($0.10)","A Quarter ($0.25)","A Dollar Token"], ans:2, accept:["quarter","25 cents","0.25"],
        audio:{ kind:"redbox", coins:["Q"] } },
      { val:800, clue:"AUDIO CLUE: Unlike consumer DTMF touch-tones, Bell long-distance trunks framed MF routing digits between which two special tones?", choices:["RING and TIP","KP and ST","HOOK and FLASH","BUSY and WINK"], ans:1, accept:["kp and st","kp st"],
        audio:{ kind:"mf" } },
      { val:1000, clue:"Blind from birth, Joe Engressia - better known by this cheerful handle - famously whistled 2600 Hz trunks at age seven.", choices:["Joybubbles","Emmanuel Goldstein","Cheshire Catalyst","Susan Thunder"], ans:0 }
    ]
  },
  {
    name:"Low-Level & Memory",
    clues:[
      { val:200, clue:"In x86 assembly, filling memory with this single-byte 'do nothing' opcode (0x90) creates a landing pad called a NOP sled.", choices:["INT3 (0xCC)","NOP (0x90)","RET (0xC3)","HLT (0xF4)"], ans:1, accept:["nop","0x90"] },
      { val:400, clue:"Byte order where the least-significant byte is stored at the lowest memory address (used by x86 and ARM by default).", choices:["Big Endian","Little Endian","Middle Endian","Network Byte Order"], ans:1 },
      { val:600, clue:"Placing a secret random word right before a function's saved return address to catch buffer overflows before ret executes.", choices:["Shadow Paging","Stack Canary","Heap Cookie","Write Barrier"], ans:1, accept:["canary"] },
      { val:800, clue:"Chaining short existing code snippets ending in ret to bypass non-executable (NX/DEP) stacks is known as:", choices:["ROP (Return-Oriented Programming)","JIT Spraying","ASLR Hopping","Spectre Gadgeting"], ans:0, accept:["rop","return oriented programming"] },
      { val:1000, clue:"Aleph One's landmark 1996 Phrack 49 essay teaching classic stack buffer overflows was titled 'Smashing the Stack for...'", choices:["Roots and Shells","Fun and Profit","Cash and Prizes","Glory and Honor"], ans:1, accept:["fun and profit","smashing the stack for fun and profit"] }
    ]
  },
  {
    name:"Crypto & OpSec",
    clues:[
      { val:200, clue:"Splitting a secret into N shares so any M shares reconstruct it - while M-1 shares reveal zero bits - is whose Secret Sharing scheme?", choices:["Adi Shamir","Whitfield Diffie","Ralph Merkle","Taher Elgamal"], ans:0, accept:["shamir","shamir's secret sharing"] },
      { val:400, clue:"To bypass 1990s US ITAR munitions export laws, Phil Zimmermann published PGP's source code in this First-Amendment-protected format.", choices:["A Braille music score","A printed book","An AM radio broadcast","A LaserDisc commentary"], ans:1, accept:["printed book","book"] },
      { val:600, clue:"Eavesdropping on a screen or keyboard from across a room by capturing stray RF emissions is called TEMPEST or what phreaking?", choices:["Black Box phreaking","Van Eck phreaking","Rainbow table cracking","Sideband spoofing"], ans:1, accept:["van eck","tempest"] },
      { val:800, clue:"Silk Road creator Ross Ulbricht's early OpSec slip linked him to an early Stack Overflow question posted under what minty handle?", choices:["altoid","mentos","tic-tac","spearmint"], ans:0 },
      { val:1000, clue:"Modern TLS 1.3 and WireGuard pair this fast ARX stream cipher with Poly1305 as an alternative to AES-GCM.", choices:["Salsa8","RC4","ChaCha20","Camellia"], ans:2, accept:["chacha20","chacha20 poly1305"] }
    ]
  },
  {
    name:"Unix, Nix & Linux",
    clues:[
      { val:200, clue:"Unlike SIGTERM (15), which lets a process clean up politely, this uncatchable signal kills a Linux process immediately.", choices:["SIGHUP (1)","SIGINT (2)","SIGKILL (9)","SIGSTOP (19)"], ans:2, accept:["sigkill","9"] },
      { val:400, clue:"Linux's virtual filesystem mounted at this root path exposes live kernel stats, CPU info, and per-PID memory maps as files.", choices:["/dev","/proc","/etc","/var"], ans:1, accept:["proc"] },
      { val:600, clue:"Running the classic 13-character Bash spell :(){ :|:& };: exhausts your process table by unleashing a what?", choices:["Zombie pipe","Fork bomb","Kernel panic","Recursive symlink"], ans:1 },
      { val:800, clue:"Bell Labs' successor to Unix pushed 'everything is a file' over the 9P network protocol and was named after a 1959 sci-fi film.", choices:["Plan 9","Solaris","Multics","Inferno"], ans:0, accept:["plan 9 from outer space"] },
      { val:1000, clue:"Ken Thompson's classic 1984 Turing Award lecture on self-reproducing compiler backdoors is titled 'Reflections on...'", choices:["Trusting Trust","Bootstrapping","Binary Truth","Living Code"], ans:0, accept:["trusting trust","reflections on trusting trust"] }
    ]
  },
  {
    name:"Math, ML & Flexes",
    clues:[
      { val:200, clue:"A self-referential program that prints out its own exact source code without reading itself from disk is called a what?", choices:["Polyglot","Quine","Fixed point","Chebyshev"], ans:1 },
      { val:400, clue:"In this 3-door game-show puzzle, switching doors after the host opens a goat door raises your win probability from 1/3 to 2/3.", choices:["Prisoner's Dilemma","Monty Hall problem","Newcomb's Paradox","Secretary Problem"], ans:1, accept:["monty hall"] },
      { val:600, clue:"In machine learning, when a model memorizes training noise so closely that accuracy drops on unseen test data, it is:", choices:["Underfitting","Overfitting","Gradient vanishing","Quantizing"], ans:1 },
      { val:800, clue:"Because pairs grow quadratically, just 23 people give >50% odds two share a date - the same math behind hash collisions:", choices:["Markov Chain","Birthday Paradox","Poisson Limit","Benford's Law"], ans:1, accept:["birthday paradox"] },
      { val:1000, clue:"Advantage poker players and quant traders size fractional bankroll bets to maximize long-run log growth via this formula:", choices:["Black-Scholes","Kelly Criterion","Nash Equilibrium","Bayes Theorem"], ans:1, accept:["kelly criterion","kelly"] }
    ]
  },
  {
    name:"Hardware & RF",
    clues:[
      { val:200, clue:"A grounded conductive mesh enclosure that blocks external electromagnetic fields and shields RF gear is a:", choices:["Faraday cage","Helmholtz coil","Toroid choke","Balun box"], ans:0, accept:["faraday"] },
      { val:400, clue:"Hacking a router's serial debug console usually begins by locating three tiny PCB pads labeled GND, RX, and TX for:", choices:["JTAG","I2C","UART","SPI"], ans:2 },
      { val:600, clue:"Capturing raw baseband I/Q samples through a $25 USB dongle so software does the demodulation creates a what?", choices:["Hardware Superhet","SDR (Software-Defined Radio)","Crystal Receiver","Phase-Locked Loop"], ans:1, accept:["sdr","software defined radio"] },
      { val:800, clue:"Switching a Wi-Fi adapter into this mode lets it capture raw 802.11 management frames and deauthentication packets.", choices:["Ad-hoc mode","Bridge mode","Monitor mode","Repeater mode"], ans:2 },
      { val:1000, clue:"Tools like Flipper Zero and Proxmark3 clone 125 kHz EM4100 badges as well as MIFARE Classic smart cards at what HF frequency?", choices:["433.92 MHz","13.56 MHz","915 MHz","2.45 GHz"], ans:1, accept:["13.56","13.56 mhz"] }
    ]
  }
];

const JEOPARDY_CULTURE_CATS = [
  {
    name:"Prestige TV & Noir",
    clues:[
      { val:200, clue:"At Lumon Industries in this hit sci-fi thriller, 'innies' earn Music Dance Experiences and Waffle Parties with zero outside memory.", choices:["Severance","Westworld","Silo","Devs"], ans:0 },
      { val:400, clue:"Baltimore stick-up legend Omar Little summarizes HBO's gritty urban masterpiece in four immortal words: 'It's all in the...'", choices:["numbers","corners","game","details"], ans:2, accept:["game","the wire"] },
      { val:600, clue:"In Season 1 of True Detective, Rust Cohle and Marty Hart hunt an occult trail leading to 'Carcosa' and the:", choices:["Crimson King","Yellow King","Paper Man","Iron Duke"], ans:1 },
      { val:800, clue:"Ian McShane's Al Swearengen runs the Gem Saloon in David Milch's Shakespearean Black Hills gold-rush western.", choices:["Deadwood","Hell on Wheels","Justified","Boardwalk Empire"], ans:0 },
      { val:1000, clue:"Colin Farrell plays a classic tuxedo-wearing Los Angeles private eye harboring an extraterrestrial mid-season secret in this noir series.", choices:["Sugar","Poker Face","Ripley","Tokyo Vice"], ans:0 }
    ]
  },
  {
    name:"Cyberpunk Cinema",
    clues:[
      { val:200, clue:"Matthew Broderick accidental-war-dials NORAD's WOPR supercomputer using backdoor password 'Joshua' in this 1983 thriller.", choices:["Tron","WarGames","Sneakers","Swordfish"], ans:1 },
      { val:400, clue:"Zero Cool, Acid Burn, Cereal Killer, and Lord Nikon battle 'The Plague' to rally around this 1995 battle cry.", choices:["Crash and Burn","Hack the Planet!","Follow the White Rabbit","End of Line"], ans:1, accept:["hack the planet"] },
      { val:600, clue:"In Sneakers (1992), anagrams turn the black-box decoder company 'SETEC ASTRONOMY' into what three-word truth?", choices:["See No Secrets","Too Many Secrets","My Voice Passport","Crypto Takes All"], ans:1 },
      { val:800, clue:"Rick Deckard uses pupil dilation and empathy questions during this test to spot replicants in Blade Runner.", choices:["Turing Check","Voight-Kampff test","Kessler Exam","Lovelace Screen"], ans:1, accept:["voight kampff","voight-kampff"] },
      { val:1000, clue:"Major Motoko Kusanagi leads Public Security Section 9 hunting the 'Puppet Master' AI in this landmark 1995 anime film.", choices:["Akira","Ghost in the Shell","Serial Experiments Lain","Paprika"], ans:1 }
    ]
  },
  {
    name:"Crime & Systems Books",
    clues:[
      { val:200, clue:"Nobel laureate Daniel Kahneman contrasts fast intuitive System 1 thinking with slow deliberative System 2 in:", choices:["Thinking, Fast and Slow","Predictably Irrational","Noise","Freakonomics"], ans:0 },
      { val:400, clue:"Nassim Nicholas Taleb coined a word for things that actually grow stronger from volatility, shocks, and disorder:", choices:["Black Swan","Antifragile","Skin in the Game","Fooled by Randomness"], ans:1 },
      { val:600, clue:"Nick Bilton's gripping true-crime chronicle of Ross Ulbricht and the Silk Road darknet market manhunt is titled:", choices:["American Kingpin","Sandworm","Countdown to Zero Day","Future Crimes"], ans:0 },
      { val:800, clue:"Andy Greenberg traces real blockchain forensics teams busting Mt. Gox, AlphaBay, and BTC-e in this non-fiction book.", choices:["Tracers in the Dark","Kingpin","Digital Gold","Ghost in the Wires"], ans:0 },
      { val:1000, clue:"Kevin Mitnick's autobiography detailing decades of social engineering, phreaking, and FBI evasion is called 'Ghost in the...'", choices:["Machine","Wires","Shell","Switch"], ans:1, accept:["ghost in the wires","wires"] }
    ]
  },
  {
    name:"Classic Sci-Fi",
    clues:[
      { val:200, clue:"In Frank Herbert's Dune, control of desert planet Arrakis means monopoly over this consciousness-expanding navigator commodity.", choices:["Ambrosia","The Spice (Melange)","Nectar-7","Soma"], ans:1, accept:["spice","melange","spice melange"] },
      { val:400, clue:"William Gibson's 1984 Neuromancer follows burnt-out console cowboy Case and razor-fingered 'street samurai' Molly hunting what AI?", choices:["AM","Wintermute","Skynet","HAL"], ans:1 },
      { val:600, clue:"In Neal Stephenson's Snow Crash, pizza delivery hacker Hiro Protagonist slashes through a virtual world he named the:", choices:["Oasis","Matrix","Metaverse","Wired"], ans:2 },
      { val:800, clue:"Blade Runner (1982) was loosely adapted from which uniquely titled Philip K. Dick novel?", choices:["The Man in the High Castle","Do Androids Dream of Electric Sheep?","Ubik","A Scanner Darkly"], ans:1, accept:["electric sheep"] },
      { val:1000, clue:"Mathematician Hari Seldon uses statistical sociology called this to foresee and shorten a galactic dark age in Asimov's Foundation.", choices:["Cliodynamics","Psychohistory","Chronometrics","Sociomatics"], ans:1 }
    ]
  },
  {
    name:"Poker & Heist Film",
    clues:[
      { val:200, clue:"In Rounders (1998), John Malkovich's Teddy KGB reveals his strength whenever he twists and eats what snack?", choices:["Sunflower seeds","An Oreo cookie","A toothpick","Saltine crackers"], ans:1, accept:["oreo","oreo cookie"] },
      { val:400, clue:"Based on Ben Mezrich's 'Bringing Down the House', Kevin Spacey leads card-counting MIT students to strip Las Vegas in:", choices:["Casino","21","Ocean's Eleven","The Cooler"], ans:1 },
      { val:600, clue:"Adam Sandler's jittery Manhattan jeweler Howard Ratner bets everything on Kevin Garnett and a black opal in this 2019 Safdie thriller.", choices:["Good Time","Uncut Gems","Mississippi Grind","Owning Mahowny"], ans:1 },
      { val:800, clue:"Paul Newman and Robert Redford execute the classic fake horse-wire 'big con' on crime boss Doyle Lonnegan in this 1973 Oscar winner.", choices:["The Hustler","The Sting","Ocean's 11","The Thomas Crown Affair"], ans:1 },
      { val:1000, clue:"Aaron Sorkin's directorial debut adapts the true story of an Olympic skier running ultra-high-stakes Hollywood poker games.", choices:["Molly's Game","Rounders","High Roller","Shade"], ans:0, accept:["mollys game"] }
    ]
  },
  {
    name:"Scores & Quotes",
    clues:[
      { val:200, clue:"AUDIO SCORE: Listen to these four descending spooky synth bass notes opening an iconic 80s-set Netflix supernatural hit.", choices:["Dark","Stranger Things","Mr. Robot","Severance"], ans:1,
        audio:{ kind:"seq", wave:"sawtooth", seq:[[48,0,.22],[52,.22,.22],[55,.44,.22],[59,.66,.22],[60,.88,.22],[59,1.1,.22],[55,1.32,.22],[52,1.54,.22]] } },
      { val:400, clue:"AUDIO SCORE: Slow, dreamy synth-brass fifths float through this 1982 neo-noir sci-fi soundtrack scored by Vangelis.", choices:["Twin Peaks","Blade Runner","Akira","Westworld"], ans:1,
        audio:{ kind:"seq", wave:"sine", seq:[[60,0,.95],[67,.98,.95],[65,1.98,.42],[63,2.45,.95]] } },
      { val:600, clue:"AUDIO SCORE: Recognizable minor-key classical piano chords + hip-hop groove greet the Roy family boardroom in this HBO drama.", choices:["Succession","The Sopranos","Deadwood","Industry"], ans:0,
        audio:{ kind:"seq", wave:"triangle", seq:[[60,0,.35],[63,.35,.35],[67,.7,.35],[68,1.05,.35],[67,1.4,.55],[55,2.0,.7]] } },
      { val:800, clue:"AUDIO SCORE: Repeating saloon player-piano ragtime arpeggios hint that every cowboy town loop is programmed.", choices:["Deadwood","Westworld","Fallout","Yellowstone"], ans:1,
        audio:{ kind:"seq", wave:"square", seq:[[62,0,.18],[69,.18,.18],[66,.36,.18],[69,.54,.18],[62,.72,.18],[67,.9,.18],[64,1.08,.18],[67,1.26,.18]] } },
      { val:1000, clue:"QUOTE CLUE: Which series begins with an unreliable hacker narrating directly to you as an imaginary friend: 'Hello, friend'?", choices:["Silicon Valley","Mr. Robot","Devs","Person of Interest"], ans:1 }
    ]
  }
];

const JEOPARDY_DD_TONES = [
  { val:1000, clue:"DECODE THE TONE (10s!): Listen to these 1700+2200 Hz Red Box bursts (Nickel=1, Dime=2 slow, Quarter=5 fast). Coin total?", choices:["$0.15 (Dime + Nickel)","$0.35 (Quarter + Dime)","$0.50 (Two Quarters)","$0.30 (Three Dimes)"], ans:1, accept:["0.35","35","35 cents"],
    audio:{ kind:"redbox", coins:["Q","D"] } },
  { val:1000, clue:"DECODE THE TONE (10s!): Count the rapid 1700+2200 Hz Red Box bursts in each coin drop. Total payphone deposit?", choices:["$0.25 (Quarter)","$0.50 (Two Quarters)","$0.20 (Two Dimes)","$0.35 (Quarter + Dime)"], ans:1, accept:["0.50","50","50 cents"],
    audio:{ kind:"redbox", coins:["Q","Q"] } },
  { val:1000, clue:"DECODE THE TONE (10s!): Decode this two-coin Red Box burst (Nickel=1, Dime=2 slow, Quarter=5 fast). Total?", choices:["$0.15 (Dime + Nickel)","$0.25 (Quarter)","$0.35 (Quarter + Dime)","$0.10 (One Dime)"], ans:0, accept:["0.15","15","15 cents"],
    audio:{ kind:"redbox", coins:["D","N"] } },
  { val:1000, clue:"DECODE THE TONE (10s!): Identify this 4-digit Touch-Tone (DTMF) sequence by ear.", choices:["1337","2600","8675","4242"], ans:1, accept:["2600"],
    audio:{ kind:"dtmf", digits:"2600" } }
];

const JEOPARDY_POSTMORTEMS = [
  { cat:"POST-MORTEM", clue:"2014's Heartbleed (CVE-2014-0160) exposed 64 KB chunks of OpenSSL server RAM because the Heartbeat handler lacked a:", choices:["Missing bounds check on payload length","Weak 512-bit RSA modulus","Hardcoded backdoor seed","SQL parameterization"], ans:0, accept:["bounds check","length check"] },
  { cat:"POST-MORTEM", clue:"Early WEP Wi-Fi fell to minutes of passive sniffing primarily because RC4 stream keys suffered from:", choices:["Short 24-bit IV reuse","Export 40-bit AES","Weak PBKDF2 salt","SHA-1 collision"], ans:0, accept:["iv reuse","24-bit iv","initialization vector"] },
  { cat:"POST-MORTEM", clue:"Robert Tappan Morris's 1988 worm brought down ~10% of the early Internet partly by overflowing gets() inside this Unix daemon:", choices:["fingerd","named","telnetd","cron"], ans:0, accept:["finger","fingerd"] }
];

const JEOPARDY_CULTURE_FINAL = {
  cat:"SCI-FI MONOLOGUES",
  clue:"Improvised by Rutger Hauer on a rainy rooftop in 1982: 'All those moments will be lost in time, like...'",
  choices:["stars in void","tears in rain","shadows in fog","sparks in wind"],
  ans:1,
  accept:["tears in rain","blade runner"]
};

function jeopardyStripPrefix(s){
  const raw = String(s || "").trim()
    .replace(/^(?:what|who|where|which)\s+(?:is|are|was|were)\s+/i, "")
    .replace(/^(?:what's|whats|who's|whos)\s+/i, "")
    .replace(/\?+$/, "");
  return songlessNormalize(raw);
}

function jeopardyCheckAnswer(guess, clueObj){
  if(!clueObj) return false;
  const norm = jeopardyStripPrefix(guess);
  if(norm.length < 2) return false;
  const targets = [clueObj.choices?.[clueObj.ans], ...(clueObj.accept || [])].filter(Boolean);
  return targets.some(t => songlessMatch(norm, { title:t, artist:"", aliases:[] }));
}

let _jpPackLoading = null;
function jeopardyPackData(){
  const p = typeof DAYAMP_DAYPARDY_PACK === "object" && DAYAMP_DAYPARDY_PACK ? DAYAMP_DAYPARDY_PACK : null;
  return p && Array.isArray(p.categories) ? p : null;
}

function jeopardyAllPoolCats(pool = "all"){
  const base = pool === "classic"
    ? JEOPARDY_CATS
    : pool === "deep"
      ? JEOPARDY_DEEP_CATS
      : pool === "culture"
        ? JEOPARDY_CULTURE_CATS
        : pool === "general"
          ? []
          : [...JEOPARDY_CATS, ...JEOPARDY_DEEP_CATS, ...JEOPARDY_CULTURE_CATS];
  const pack = jeopardyPackData();
  const extrasMap = pack && pack.categoryExtras && typeof pack.categoryExtras === "object" ? pack.categoryExtras : null;
  const builtin = extrasMap
    ? base.map(c => {
        const ex = c && Array.isArray(extrasMap[c.name]) ? extrasMap[c.name] : null;
        return (ex && ex.length) ? { ...c, clues:[...c.clues, ...ex] } : c;
      })
    : base.slice();
  if(!pack) return builtin;
  const extra = (pool === "all" || pool === "mix")
    ? pack.categories
    : pack.categories.filter(c => c && c.pool === pool);
  return [...builtin, ...extra];
}

function jeopardyAllFinals(pool = "all"){
  const builtin = pool === "classic"
    ? [JEOPARDY_FINAL]
    : pool === "culture"
      ? [JEOPARDY_CULTURE_FINAL]
      : pool === "deep"
        ? [...JEOPARDY_POSTMORTEMS]
        : [JEOPARDY_FINAL, ...JEOPARDY_POSTMORTEMS, JEOPARDY_CULTURE_FINAL];
  const pack = jeopardyPackData();
  if(!pack || !Array.isArray(pack.finals) || !pack.finals.length) return builtin;
  const extra = (pool === "all" || pool === "mix")
    ? pack.finals
    : pack.finals.filter(f => f && f.pool === pool);
  if(pool === "general") return extra.length ? extra.slice() : builtin;
  return [...builtin, ...extra];
}

function jeopardyIsPhreakCat(name){
  return /^(?:phreaking & telecom|phone phreaks)$/i.test(String(name || "").trim());
}

function jeopardyClueKey(catName, item){
  return `${String(catName || "").trim().toLowerCase()}|${Number(item?.val) || 0}|${String(item?.clue || "").trim().slice(0, 48).toLowerCase()}`;
}

function jeopardyDrawCategoryClues(cat, opts = {}){
  const allClues = Array.isArray(cat?.clues) ? cat.clues : [];
  const tiers = [200, 400, 600, 800, 1000];
  let seen = Array.isArray(opts._seenBuf)
    ? opts._seenBuf
    : Array.isArray(opts.seenClues)
      ? opts.seenClues.slice()
      : null;
  if(!seen){
    const saved = (typeof LS === "object" && LS?.get) ? LS.get("ra_jp_seen_clues") : null;
    seen = Array.isArray(saved) ? saved.slice() : [];
  }
  const seenSet = opts._seenSet instanceof Set ? opts._seenSet : new Set(seen);
  const catName = String(cat?.name || "");
  const catPrefix = catName.trim().toLowerCase() + "|";
  const drawn = [];
  for(let idx = 0; idx < tiers.length; idx++){
    const v = tiers[idx];
    const pool = allClues.filter(cl => cl && cl.val === v);
    const candList = pool.length ? pool : (allClues[idx] ? [allClues[idx]] : []);
    if(!candList.length) continue;
    let pick;
    if(candList.length === 1){
      pick = candList[0];
    } else {
      let unseen = candList.filter(cl => !seenSet.has(jeopardyClueKey(catName, cl)));
      if(!unseen.length){
        const tierPrefix = `${catPrefix}${v}|`;
        for(let i = seen.length - 1; i >= 0; i--){
          if(typeof seen[i] === "string" && seen[i].startsWith(tierPrefix)){
            seenSet.delete(seen[i]);
            seen.splice(i, 1);
          }
        }
        unseen = candList;
      }
      pick = unseen[Math.floor(Math.random() * unseen.length)] || candList[0];
      const key = jeopardyClueKey(catName, pick);
      if(!seenSet.has(key)){
        seenSet.add(key);
        seen.push(key);
      }
    }
    drawn.push(pick);
  }
  if(seen.length > 1500){
    const drop = seen.length - 1500;
    for(let i = 0; i < drop; i++) seenSet.delete(seen[i]);
    seen.splice(0, drop);
  }
  if(!opts._deferSave && opts.persistSeen !== false && typeof LS === "object" && LS?.set){
    LS.set("ra_jp_seen_clues", seen);
  }
  return drawn;
}

function jeopardyStats(){
  const cats = jeopardyAllPoolCats("all");
  const fins = jeopardyAllFinals("all");
  const clues = cats.reduce((sum, c) => sum + (Array.isArray(c?.clues) ? c.clues.length : 0), 0);
  const minDepth = cats.length ? Math.min(...cats.map(c => Array.isArray(c?.clues) ? c.clues.length : 0)) : 0;
  return { categories:cats.length, clues, minDepth, finals:fins.length, packLoaded:!!jeopardyPackData() };
}

function jeopardyEnsurePack(){
  if(jeopardyPackData()) return Promise.resolve(true);
  if(_jpPackLoading) return _jpPackLoading;
  if(typeof document === "undefined" || !document.head) return Promise.resolve(false);
  _jpPackLoading = new Promise(resolve => {
    try{
      const s = document.createElement("script");
      s.src = "/vendor/daypardy-pack.js";
      s.async = true;
      s.onload = () => { _jpPackLoading = null; resolve(!!jeopardyPackData()); };
      s.onerror = () => { _jpPackLoading = null; resolve(false); };
      document.head.append(s);
    }catch{
      _jpPackLoading = null;
      resolve(false);
    }
  });
  return _jpPackLoading;
}

function jeopardyShuffle(arr){
  const copy = arr.slice();
  for(let i = copy.length - 1; i > 0; i--){
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i]; copy[i] = copy[j]; copy[j] = tmp;
  }
  return copy;
}

function jeopardyPickCategories(pool = "classic", opts = {}){
  const avail = jeopardyAllPoolCats(pool);
  if(!avail.length) return [];
  if(!opts.fresh && !opts.seenList && (pool === "classic" || pool === "deep" || pool === "culture")){
    return avail.slice(0, 6);
  }
  let seen = Array.isArray(opts.seenList) ? opts.seenList.slice() : null;
  if(!seen && typeof LS === "object" && LS?.get){
    const saved = LS.get("ra_jp_seen");
    if(Array.isArray(saved)) seen = saved.slice();
  }
  const seenSet = new Set(seen || []);
  const unseen = jeopardyShuffle(avail.filter(c => !seenSet.has(c.name)));
  let picked = unseen.slice(0, 6);
  if(picked.length < 6){
    const pickedNames = new Set(picked.map(c => c.name));
    const rest = jeopardyShuffle(avail.filter(c => !pickedNames.has(c.name)));
    picked = [...picked, ...rest.slice(0, 6 - picked.length)];
    const availNames = new Set(avail.map(c => c.name));
    const otherPools = (seen || []).filter(nm => !availNames.has(nm));
    seen = [...otherPools, ...picked.map(c => c.name)];
  }else{
    seen = [...(seen || []), ...picked.map(c => c.name)];
  }
  if(opts.persistSeen !== false && typeof LS === "object" && LS?.set){
    LS.set("ra_jp_seen", seen);
  }
  return picked;
}

function jeopardyNewState(players = ["P1"], mode = "classic", opts = {}){
  const list = (Array.isArray(players) && players.length ? players : ["P1"]).map(p => String(p).slice(0, 20));
  const scores = {};
  for(const p of list) scores[p] = 0;
  let cats = JEOPARDY_CATS;
  let finalClue = JEOPARDY_FINAL;
  if(mode === "deep"){
    cats = jeopardyPickCategories("deep", opts);
    const fins = jeopardyAllFinals("deep");
    finalClue = fins[Math.floor(Math.random() * fins.length)] || JEOPARDY_POSTMORTEMS[0];
  } else if(mode === "culture"){
    cats = jeopardyPickCategories("culture", opts);
    const fins = jeopardyAllFinals("culture");
    finalClue = opts.fresh ? (fins[Math.floor(Math.random() * fins.length)] || JEOPARDY_CULTURE_FINAL) : JEOPARDY_CULTURE_FINAL;
  } else if(mode === "general"){
    cats = jeopardyPickCategories("general", { ...opts, fresh:true });
    if(cats.length < 6){
      const extra = jeopardyPickCategories("mix", { ...opts, fresh:true, persistSeen:false });
      const used = new Set(cats.map(c => c.name));
      for(const ec of extra){ if(cats.length < 6 && !used.has(ec.name)){ cats.push(ec); used.add(ec.name); } }
    }
    const fins = jeopardyAllFinals("general");
    finalClue = fins[Math.floor(Math.random() * fins.length)] || JEOPARDY_CULTURE_FINAL;
  } else if(mode === "mix"){
    cats = jeopardyPickCategories("mix", { ...opts, fresh:true });
    const fins = jeopardyAllFinals("all");
    finalClue = fins[Math.floor(Math.random() * fins.length)] || JEOPARDY_POSTMORTEMS[0];
  } else {
    mode = "classic";
    cats = jeopardyPickCategories("classic", opts);
    const fins = jeopardyAllFinals("classic");
    finalClue = opts.fresh ? (fins[Math.floor(Math.random() * fins.length)] || JEOPARDY_FINAL) : JEOPARDY_FINAL;
  }
  const ddCols = jeopardyShuffle([0, 1, 2, 3, 4, 5]).slice(0, 2);
  const dds = new Set(ddCols.map(cIdx => `${cIdx}:${1 + Math.floor(Math.random() * 4)}`));
  const ddTonePool = jeopardyShuffle(JEOPARDY_DD_TONES);
  const savedClues = (Array.isArray(opts.seenClues) ? opts.seenClues : (typeof LS === "object" && LS?.get && Array.isArray(LS.get("ra_jp_seen_clues")) ? LS.get("ra_jp_seen_clues") : [])).slice();
  const seenSet = new Set(savedClues);
  let ddPick = 0;
  const board = cats.map((cat, c) => {
    const drawn = jeopardyDrawCategoryClues(cat, { ...opts, _seenBuf:savedClues, _seenSet:seenSet, _deferSave:true });
    const allowTone = jeopardyIsPhreakCat(cat.name);
    return drawn.map((item, r) => {
      const isDd = dds.has(c + ":" + r);
      const ddTone = (isDd && allowTone) ? ddTonePool[ddPick++ % ddTonePool.length] : null;
      return { cat:cat.name, col:c, row:r, used:false, dd:isDd, ddTone, ...item };
    });
  });
  if(opts.persistSeen !== false && typeof LS === "object" && LS?.set){
    LS.set("ra_jp_seen_clues", savedClues);
  }
  return { order:list, scores, controller:list[0], mode, cats, finalClue, board, phase:"board", active:null, buzzed:"", lockedOut:new Set(), remaining:30, wager:0, hype:0, feverCluesLeft:0 };
}

function jeopardyJudge(state, player, correct, wagerOverride){
  if(!state || !state.active) return { ok:false, delta:0, controller:state?.controller || "", rebound:false, fever:false };
  const tile = state.active;
  const isFever = !!(state.feverCluesLeft > 0 && state.phase !== "dd");
  let amt = (state.phase === "dd" && typeof wagerOverride === "number")
    ? Math.max(5, Math.min(Math.max(1000, state.scores[player] || 0), Math.round(wagerOverride)))
    : tile.val;
  if(correct){
    if(isFever){
      amt *= 2;
      state.feverCluesLeft = Math.max(0, state.feverCluesLeft - 1);
    }
    state.scores[player] = (state.scores[player] || 0) + amt;
    state.controller = player;
    tile.used = true;
    state.remaining = Math.max(0, state.remaining - 1);
    state.active = null; state.buzzed = ""; state.lockedOut.clear();
    state.phase = state.remaining > 0 ? "board" : "final";
    return { ok:true, delta:amt, controller:player, rebound:false, fever:isFever };
  }
  state.scores[player] = (state.scores[player] || 0) - amt;
  state.lockedOut.add(player);
  const exhaust = state.phase === "dd" || state.lockedOut.size >= state.order.length;
  if(exhaust){
    if(isFever) state.feverCluesLeft = Math.max(0, state.feverCluesLeft - 1);
    tile.used = true;
    state.remaining = Math.max(0, state.remaining - 1);
    state.active = null; state.buzzed = ""; state.lockedOut.clear();
    state.phase = state.remaining > 0 ? "board" : "final";
    return { ok:false, delta:-amt, controller:state.controller, rebound:false, fever:false };
  }
  state.buzzed = "";
  return { ok:false, delta:-amt, controller:state.controller, rebound:true, fever:false };
}

const JEOPARDY_EGG_FX = {
  payphone_intercept:{ id:"payphone_intercept", badge:"PAYPHONE2SHELL", eggKey:"SRCH:hacktheplanet", cyber:"payphone", glow:false, audio:"wink", line:"2600 Hz trunk seized over the Gibson payphone line!" },
  gibson_overdrive:{ id:"gibson_overdrive", badge:"GIBSON OVERDRIVE", eggKey:"SRCH:hacktheplanet", cyber:"overdrive", glow:false, audio:"rise", line:"Mess with the best - Day Double enters the Gibson!" },
  wopr_final:{ id:"wopr_final", badge:"WOPR NORAD", eggKey:"SRCH:wargames", cyber:null, glow:false, audio:"modem", line:"GREETINGS PROFESSOR FALKEN. SHALL WE PLAY FINAL DAYPARDY?" },
  the_glow:{ id:"the_glow", badge:"THE GLOW IGNITED", eggKey:"STEP:glow", cyber:null, glow:true, audio:"glow", line:"WHO'S THE MASTER?! Golden Aura surges across DayAmp!" },
  sad_trombone:{ id:"sad_trombone", badge:"WAH-WAH-WAAAAH", eggKey:"", cyber:null, glow:false, audio:"sad", line:"Big Final wager miss - studio trombone chimes in!" },
  redbox_quarter:{ id:"redbox_quarter", badge:"RED BOX $0.25", eggKey:"SRCH:redbox", cyber:null, glow:false, audio:"redbox", line:"1700+2200 Hz quarter coin tone burst rung through!" },
  trunk_2600:{ id:"trunk_2600", badge:"2600 HZ TRUNK", eggKey:"SRCH:2600", cyber:"payphone", glow:false, audio:"wink", line:"Cap'n Crunch 2600 Hz tandem wink unlocked the board!" },
  acid_303:{ id:"acid_303", badge:"TB-303 ACID", eggKey:"SRCH:acid", cyber:null, glow:false, audio:"acid", line:"Resonant 303 squelch bassline unlocked!" },
  gibson_0day:{ id:"gibson_0day", badge:"GIBSON2SHELL 0DAY", eggKey:"SRCH:hacktheplanet", cyber:"twoshell", glow:false, audio:"rise", line:"CVE-1995-2600 advisory popped for that deep cut!" },
  cracktro_fanfare:{ id:"cracktro_fanfare", badge:"1999 KEYGEN CHIP", eggKey:"SRCH:keygen", cyber:null, glow:false, audio:"cracktro", line:"Copper raster bars & chiptune arpeggio celebrating!" },
  drum_808:{ id:"drum_808", badge:"TR-808 BEAT", eggKey:"SRCH:808", cyber:null, glow:false, audio:"808", line:"1980 discrete 808 kick & cowbell groove dropped!" },
  studio_rimshot:{ id:"studio_rimshot", badge:"STUDIO RIMSHOT", eggKey:"SRCH:whoseline", cyber:null, glow:false, audio:"rimshot", line:"Ba-dum-tsss! Point scored like the points don't matter!" },
  sit_intercept:{ id:"sit_intercept", badge:"SIT INTERCEPT", eggKey:"BLUE:000", cyber:null, glow:false, audio:"sit", line:"914 -> 1371 -> 1777 Hz: call cannot be completed as dialed!" },
  cookie_monster:{ id:"cookie_monster", badge:"COOKIE MONSTER", eggKey:"SRCH:hacktheplanet", cyber:"cookie", glow:false, audio:"buzzer", line:"Type 'cookie' you idiot! Gibson RAM warning triggered!" },
  napster_23:{ id:"napster_23", badge:"NAPSTER 23%", eggKey:"SRCH:napster", cyber:null, glow:false, audio:"scratch", line:"Metallica blocked that clue download at 23%!" },
  rewind_vhs:{ id:"rewind_vhs", badge:"BE KIND, REWIND", eggKey:"SRCH:blockbuster", cyber:null, glow:false, audio:"rewind", line:"Blockbuster late fee waived - rewind and keep playing!" }
};

function jeopardyPickEgg(eventKind, ctx = {}){
  const c = ctx && typeof ctx === "object" ? ctx : {};
  const hay = `${c.cat || ""} ${c.clue || ""} ${c.answer || ""}`.toLowerCase();
  if(eventKind === "dd"){
    return c.ddTone ? JEOPARDY_EGG_FX.payphone_intercept : JEOPARDY_EGG_FX.gibson_overdrive;
  }
  if(eventKind === "final_start") return JEOPARDY_EGG_FX.wopr_final;
  if(eventKind === "final_win") return JEOPARDY_EGG_FX.the_glow;
  if(eventKind === "final_miss") return JEOPARDY_EGG_FX.sad_trombone;
  if(eventKind === "correct"){
    if(c.dd || (c.streak || 0) >= 3) return JEOPARDY_EGG_FX.the_glow;
    if(/\b(?:red box|1700|quarter|nickel|dime)\b/.test(hay)) return JEOPARDY_EGG_FX.redbox_quarter;
    if(/\b(?:phreak|telecom|2600|blue box|autovon|trunk|sit)\b/.test(hay)) return JEOPARDY_EGG_FX.trunk_2600;
    if(/\b(?:synth|303|acid|midi|wave|interval|triad|ear test)\b/.test(hay)) return JEOPARDY_EGG_FX.acid_303;
    if(/\b(?:low-level|memory|crypto|opsec|unix|linux|weird|hardware|rf|hacker)\b/.test(hay)) return JEOPARDY_EGG_FX.gibson_0day;
    if(/\b(?:rhythm|demo|winamp|milkdrop|step|cracktro|keygen)\b/.test(hay)) return JEOPARDY_EGG_FX.cracktro_fanfare;
    if(/\b(?:music|808|hip-hop|mtv|daft)\b/.test(hay)) return JEOPARDY_EGG_FX.drum_808;
    if(/\b(?:tv|film|book|poker|score|quote|sci-fi)\b/.test(hay)) return JEOPARDY_EGG_FX.studio_rimshot;
    return (c.val || 0) >= 800 ? JEOPARDY_EGG_FX.the_glow : JEOPARDY_EGG_FX.drum_808;
  }
  if(eventKind === "wrong" || eventKind === "skip"){
    if(c.dd && eventKind === "wrong") return JEOPARDY_EGG_FX.sad_trombone;
    if(/\b(?:phreak|telecom|2600|blue box|red box|autovon|trunk|sit|hardware|rf)\b/.test(hay)) return JEOPARDY_EGG_FX.sit_intercept;
    if(/\b(?:low-level|memory|crypto|opsec|unix|linux|weird|hacker)\b/.test(hay)) return JEOPARDY_EGG_FX.cookie_monster;
    if(/\b(?:music|rhythm|synth|ear test|808|midi)\b/.test(hay)){
      return eventKind === "wrong" ? JEOPARDY_EGG_FX.napster_23 : JEOPARDY_EGG_FX.rewind_vhs;
    }
    return JEOPARDY_EGG_FX.rewind_vhs;
  }
  return null;
}

function jeopardySetCouchRoster(state, names){
  if(!state || typeof state !== "object") return [];
  const raw = Array.isArray(names) ? names : [];
  const clean = [];
  const seen = new Set();
  for(const item of raw){
    const nm = String(item || "").trim().slice(0, 16);
    if(!nm || seen.has(nm.toLowerCase())) continue;
    seen.add(nm.toLowerCase());
    clean.push(nm);
    if(clean.length >= 4) break;
  }
  if(!clean.length) clean.push("P1");
  const prevScores = state.scores && typeof state.scores === "object" ? state.scores : {};
  const nextScores = {};
  for(const nm of clean) nextScores[nm] = Number.isFinite(prevScores[nm]) ? prevScores[nm] : 0;
  state.order = clean;
  state.scores = nextScores;
  if(!clean.includes(state.controller)) state.controller = clean[0];
  if(state.buzzed && !clean.includes(state.buzzed)) state.buzzed = "";
  if(state.lockedOut instanceof Set){
    for(const p of [...state.lockedOut]) if(!clean.includes(p)) state.lockedOut.delete(p);
  }
  return clean;
}

function jeopardyRenamePlayer(state, idx, rawName){
  if(!state || !Array.isArray(state.order) || idx < 0 || idx >= state.order.length) return false;
  const old = state.order[idx];
  const next = String(rawName || "").trim().slice(0, 16);
  if(!next) return false;
  if(next === old) return true;
  if(state.order.some((x, j) => j !== idx && x.toLowerCase() === next.toLowerCase())) return false;
  const val = Number.isFinite(state.scores?.[old]) ? state.scores[old] : 0;
  if(state.scores && typeof state.scores === "object"){
    delete state.scores[old];
    state.scores[next] = val;
  }
  state.order[idx] = next;
  if(state.controller === old) state.controller = next;
  if(state.buzzed === old) state.buzzed = next;
  if(state.lockedOut instanceof Set && state.lockedOut.has(old)){
    state.lockedOut.delete(old);
    state.lockedOut.add(next);
  }
  return true;
}

function jeopardyOpen(initMode = "classic", opts = {}){
  resetBonusCleanup(null);
  eggFound("SRCH:jeopardy");
  const stSaved = plainObj(LS.get("ra_jeopardybest"));
  let best = Math.round(clampNum(stSaved.best, 0, 999999, 0));
  const hadPackAtOpen = !!jeopardyPackData();
  const coldWillRehydrate = !hadPackAtOpen && !opts?.seenList && (initMode === "general" || initMode === "mix" || !!opts?.fresh);
  const callModeOn = discordCallModeGet();
  let couchOn = (opts && typeof opts.couch === "boolean")
    ? opts.couch
    : (callModeOn || (typeof LS === "object" && LS?.get ? !!LS.get("ra_jp_couch") : false));
  let couchTeam = !!(opts && opts.teamCouch);
  let couchShowChoices = false;
  let couchRevealed = false;
  const couchFinalResults = new Map();
  const initPlayers = couchTeam
    ? ["Team Couch"]
    : (Array.isArray(opts?.players) && opts.players.length ? opts.players : (callModeOn ? discordSquadLoad() : ["P1"]));
  const state = jeopardyNewState(initPlayers, initMode, coldWillRehydrate ? { ...(opts || {}), persistSeen: false } : opts);
  const couchKeys = ["A", "L", "C", "M"];
  let hostOn = false, roundNo = 0, ddIv = 0, jpOptsOpen = false, jpModesOpen = false;
  let eggsOn = !!LS.get("ra_jp_eggs"), streak = 0, eggFxTimer = 0, jpStartedCyber = false, jpStartedGlow = false;
  const cyberWasOn = typeof cyber === "object" && !!cyber.on;
  const glowWasOn = typeof glowSt === "function" && !!glowSt().on;

  let jpView = (typeof LS === "object" && LS?.get && LS.get("ra_jp_view") === "classic") ? "classic" : "themed";
  const jpModeLabels = {
    classic:"Classic Music",
    deep:"Tech & Phreaking",
    culture:"TV, Film & Books",
    general:"General & World",
    mix:"Mix All Cats"
  };
  const jpCurModeLbl = jpModeLabels[state.mode] || "Classic Music";
  const isPhone = !!document.body?.classList?.contains("phone") || (typeof innerWidth === "number" && innerWidth <= 600);
  $("#setup .h").textContent = "DAYPARDY! Party Board (6x5 + Day Doubles + Final)";
  $("#setupBody").innerHTML = `<div id="jp_wrap" data-pg-capture="1" data-jp-view="${jpView}" data-jp-couch="${couchOn ? "1" : "0"}" data-jp-phase="board" data-jp-modes="0">
    <div class="jp_topbar">
      <div id="jp_scores"></div>
      <div id="jp_look_bar" class="phbar jp_look_bar">
        <span id="jp_streak_badge" class="jp_streak_badge" hidden></span>
        <button type="button" id="jp_modes_tog" class="sl_pill_tog jp_modes_tog" aria-expanded="false" title="Switch board categories or deal a fresh board">${jpCurModeLbl} ▾</button>
        <button type="button" id="jp_discord_btn" class="dv_tog_btn${discordVoice.on ? " on" : ""}" aria-pressed="${discordVoice.on ? "true" : "false"}" title="Toggle live Discord Voice &amp; Spotlight Overlay">Discord</button>
        <button type="button" id="jp_couch_btn" class="sl_pill_tog${couchOn ? " on" : ""}" title="Couch Mode: clean TV/living-room board with shout-it-out scoring and no streamer clutter">${couchOn ? "Couch: ON" : "Couch Mode"}</button>
        <button type="button" id="jp_opts_tog" class="sl_pill_tog" aria-expanded="false">Options ▾</button>
        <button type="button" id="jp_stage_btn" class="pg_stage_btn">${isPhone ? "Stage Mode" : "Stage Mode [F]"}</button>
      </div>
    </div>
    <div id="jp_opts_drawer" class="jp_opts_drawer" hidden>
      <button type="button" id="jp_host">Discord / Phone Room</button>
      <button type="button" id="jp_eggs" class="${eggsOn ? "on" : ""}" title="Optional: fire authentic DayAmp Easter Eggs (The Glow, Gibson 3D, 2600 Hz, 303, 808, Rewind) during Daypardy!">${eggsOn ? "Egg FX: ON" : "Egg FX: Off"}</button>
      <button type="button" id="jp_quick">Quick Trivia</button>
      <button type="button" id="jp_reset">Reset Board</button>
      <button type="button" id="jp_view_btn" title="Toggle active DayAmp Skin vs Classic TV Studio blue &amp; gold board">${jpView === "classic" ? "View: Classic" : "View: Theme"}</button>
      <button type="button" id="jp_skin_next" title="Cycle active DayAmp theme skin live">Skin &gt;</button>
      <button type="button" id="jp_fighters_btn" title="Show live M.U.G.E.N. P1 vs P2 fighters reacting to clues, Daily Doubles &amp; buzz-ins">Fighters</button>
      <button type="button" id="jp_twitch" class="pg_tw_quiet" title="Optional Twitch chat / Channel Points integration">Twitch Show</button>
      <span id="jp_bank_badge" class="jp_bank_badge">Bank: ${jeopardyStats().categories} cats</span>
    </div>
    <div id="jp_modes_bar" class="phbar jp_modes" hidden>
      <button type="button" id="jp_m_classic" class="${state.mode === "classic" ? "on" : ""}">Classic Music</button>
      <button type="button" id="jp_m_deep" class="${state.mode === "deep" ? "on" : ""}">Tech &amp; Phreaking</button>
      <button type="button" id="jp_m_culture" class="${state.mode === "culture" ? "on" : ""}">TV, Film &amp; Books</button>
      <button type="button" id="jp_m_general" class="${state.mode === "general" ? "on" : ""}">General &amp; World</button>
      <button type="button" id="jp_m_mix" class="${state.mode === "mix" ? "on" : ""}">Mix All Cats</button>
      <button type="button" id="jp_fresh">Fresh Board</button>
    </div>
    <div id="jp_couch_roster" class="jp_couch_roster" hidden></div>
    <div id="jp_donor_modal" hidden></div>
    <div id="jp_cat_poll" hidden></div>
    <div id="jp_pick_poll" hidden></div>
    <div id="jp_fighter_bar" hidden><canvas id="jp_fcv" width="640" height="60"></canvas><div id="jp_fstatus"></div></div>
    <div id="jp_grid"></div>
    <div id="jp_stage" hidden>
      <div class="jp_stage_hd">
        <b id="jp_clue_hd"></b>
        <span id="jp_dd_timer"></span>
        <button type="button" id="jp_replay" hidden>Replay Audio Cue</button>
      </div>
      <div id="jp_dd_box" hidden>
        <div class="jp_dd_note">DAY DOUBLE! Only the board controller answers.</div>
        <div class="jp_dd_wager">
          <input id="jp_wager" type="number" min="5" value="1000">
          <button type="button" id="jp_wager_go" class="on">Lock Wager</button>
          <button type="button" id="jp_true_dd" class="jp_true_dd">True Day Double!</button>
        </div>
        <div id="jp_dd_chips" class="jp_wager_chips">
          <button type="button" data-ddw="min">$5</button>
          <button type="button" data-ddw="half">Half</button>
          <button type="button" data-ddw="tile">Tile</button>
          <button type="button" data-ddw="max">Max</button>
        </div>
      </div>
      <div id="jp_fin_wager_row" class="jp_fin_wager_row" hidden>
        <label for="jp_fin_wager">Final Wager $</label>
        <input id="jp_fin_wager" type="number" min="0" value="500">
        <div id="jp_fin_chips" class="jp_wager_chips">
          <button type="button" data-finw="0">$0</button>
          <button type="button" data-finw="half">Half</button>
          <button type="button" data-finw="max">All-In</button>
        </div>
      </div>
      <div id="jp_clue_txt"></div>
      <div id="jp_couch_ctrl" class="jp_couch_ctrl" hidden>
        <button type="button" id="jp_choices_tog">Show A/B/C/D Choices</button>
        <button type="button" id="jp_couch_reveal" class="on">${isPhone ? "Reveal Answer" : "Reveal Answer [Space]"}</button>
        <button type="button" id="jp_couch_skip">Back to Board</button>
      </div>
      <div id="jp_couch_ans_box" class="jp_couch_ans_box" hidden></div>
      <div id="jp_couch_judge" class="jp_couch_judge" hidden></div>
      <div id="jp_tw_badge" class="tw_badge" hidden></div>
      <div id="jp_buzz_bar"></div>
      <div id="jp_choices"></div>
      <div id="jp_tw_tally" class="tw_tally" hidden></div>
      <div id="jp_ans_row">
        <input id="jp_in" placeholder="What is... (press Enter or keys 1-4)" autocomplete="off">
        <button type="button" id="jp_go" class="on">Answer</button>
        <button type="button" id="jp_skip">Reveal / Skip</button>
      </div>
    </div>
    <div id="jp_egg_fx" hidden></div>
    <div id="jp_msg"></div>
    <div id="jp_engage_bar" hidden>
      <div id="jp_hype_bar">
        <span id="jp_hype_lbl">Hype: 0%</span>
        <div id="jp_hype_track"><i id="jp_hype_fill"></i></div>
      </div>
      <div class="jp_engage_acts">
        <button type="button" id="jp_donor_open">Donor Pick Cat</button>
        <button type="button" id="jp_poll_open">Chat !1-!4 Poll</button>
        <button type="button" id="jp_hype_btn">+25% Hype</button>
      </div>
    </div>
    <div class="phbar jp_acts">
      <button type="button" id="jp_add_p">+ Add Player</button>
      <button type="button" id="jp_final">Final Daypardy</button>
    </div>
  </div>
  <div id="pg_host_root" data-pg-host-only="1">
    <div id="pg_box" class="pg_box" hidden>
      <canvas id="pg_qr" class="pg_qr pg_qr_md" width="120" height="120"></canvas>
      <div class="pg_meta">
        <div id="pg_pin" class="pg_pin"></div>
        <div id="pg_url" class="pg_url"></div>
        <div id="pg_players" class="pg_players"></div>
      </div>
    </div>
  </div>
  <div class="phbar pg_modal_foot" style="margin-top:8px"><button type="button" id="cl">Close Daypardy!</button></div>`;

  const setJpMsg = (txt, tone = "info") => {
    const el = $("#jp_msg");
    if(!el) return;
    el.textContent = txt || "";
    if(el.dataset) el.dataset.tone = txt ? tone : "";
  };
  const setJpView = v => {
    jpView = v === "classic" ? "classic" : "themed";
    if(typeof LS === "object" && LS?.set) LS.set("ra_jp_view", jpView);
    const w = $("#jp_wrap");
    if(w?.dataset) w.dataset.jpView = jpView;
    const vb = $("#jp_view_btn");
    if(vb){
      vb.textContent = jpView === "classic" ? "View: Classic" : "View: Theme";
      vb.classList?.toggle?.("on", jpView === "classic");
    }
  };
  let jpFightersOn = !!(typeof mgb === "object" && (mgb.buddies || mgb.on)), jpFighterRaf = 0, jpFighterLast = 0, jpFighterTxt = "";
  const drawJpFighters = now => {
    if(jpClosed || !jpFightersOn) return;
    const cv = $("#jp_fcv");
    if(!cv){
      if(typeof requestAnimationFrame === "function") jpFighterRaf = requestAnimationFrame(drawJpFighters);
      return;
    }
    if(now - jpFighterLast >= 33){
      jpFighterLast = now;
      const W = Math.max(320, Math.round(cv.clientWidth || cv.width || 640));
      const H = Math.max(48, Math.round(cv.clientHeight || cv.height || 60));
      if(cv.width !== W || cv.height !== H){ cv.width = W; cv.height = H; }
      const g = cv.getContext?.("2d");
      if(g){
        g.clearRect(0, 0, W, H);
        const bgGr = g.createLinearGradient(0, 0, 0, H);
        bgGr.addColorStop(0, "rgba(6,12,32,.35)");
        bgGr.addColorStop(1, "rgba(10,20,52,.85)");
        g.fillStyle = bgGr;
        g.fillRect(0, 0, W, H);
        g.strokeStyle = "rgba(94,242,255,.35)";
        g.lineWidth = 1;
        g.beginPath(); g.moveTo(12, H - 5); g.lineTo(W - 12, H - 5); g.stroke();
        const cs = typeof mgb === "object" && mgb?.lib?.charState?.();
        const p1Name = (cs?.[0]?.name || "Kairo-95").split(" (")[0];
        const p2Name = (cs?.[1]?.name || "Nova-808").split(" (")[0];
        g.fillStyle = "#5ef2ff";
        g.font = "bold 11px Consolas,monospace";
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText(`${p1Name}  VS  ${p2Name}`, W / 2, jpFighterTxt ? Math.round(H * 0.34) : Math.round(H * 0.5));
        if(typeof mgb === "object" && mgb?.lib?.stepChars && typeof mugenDrawStandaloneChar === "function"){
          mgb.lib.stepChars(now, { bass:typeof bass === "number" ? bass : 0, playing:!!(typeof S === "object" && S.playing), bpm:typeof lockedBpm === "number" ? lockedBpm : 0 });
          const fx1 = Math.min(84, Math.round(W * 0.14)), fx2 = W - fx1, fH = Math.max(36, Math.round(H - 12));
          mugenDrawStandaloneChar(0, g, fx1, H - 5, fH, { flip:false, now, dpr:1 });
          mugenDrawStandaloneChar(1, g, fx2, H - 5, fH, { flip:true, now, dpr:1 });
        }
      }
    }
    if(typeof requestAnimationFrame === "function") jpFighterRaf = requestAnimationFrame(drawJpFighters);
  };
  const syncJpFightersUi = statusTxt => {
    if(typeof statusTxt === "string") jpFighterTxt = statusTxt;
    const bar = $("#jp_fighter_bar"), btn = $("#jp_fighters_btn"), stEl = $("#jp_fstatus");
    if(bar) bar.hidden = !jpFightersOn;
    if(btn) btn.classList?.toggle?.("on", jpFightersOn);
    if(stEl) stEl.textContent = jpFighterTxt || "";
    if(typeof cancelAnimationFrame === "function") cancelAnimationFrame(jpFighterRaf);
    jpFighterRaf = 0;
    if(jpFightersOn && !jpClosed){
      if(typeof mugenEnsureCast === "function") mugenEnsureCast().catch(() => {});
      jpFighterLast = 0;
      if(typeof requestAnimationFrame === "function") jpFighterRaf = requestAnimationFrame(drawJpFighters);
    }
  };

  const stopJeopardyEggBackdrops = () => {
    clearTimeout(eggFxTimer); eggFxTimer = 0;
    const fxEl = $("#jp_egg_fx");
    if(fxEl){ fxEl.hidden = true; fxEl.textContent = ""; }
    if(partyStage.handoff){
      if(jpStartedCyber && !cyberWasOn && typeof cyber === "object" && cyber?.on && !partyStage.snap?.wasCyber){
        partyStage.startedCyber = true;
      }
      if(jpStartedGlow && !glowWasOn && typeof glowSt === "function" && glowSt()?.on && !partyStage.snap?.wasGlow){
        partyStage.startedGlow = true;
      }
      jpStartedCyber = false;
      jpStartedGlow = false;
      return;
    }
    try{
      if(jpStartedCyber && !cyberWasOn && typeof cyberOff === "function") cyberOff();
    }catch{}
    try{
      if(jpStartedGlow && !glowWasOn && typeof glowSet === "function" && typeof glowSt === "function"){
        const gs = glowSt();
        if(!gs.manual && !gs.fromSong) glowSet(false);
      }
    }catch{}
    jpStartedCyber = false;
    jpStartedGlow = false;
  };

  const playJeopardyEggAudio = kind => {
    try{
      if(kind === "wink"){
        if(typeof phWink === "function") phWink(false);
        else partyTone(2600, 0, .25, "sine", .03);
      } else if(kind === "redbox"){
        for(let i = 0; i < 5; i++) partyDualTone([1700, 2200], i * .065, .033, "sine", .028);
      } else if(kind === "sit"){
        if(typeof phSit === "function") phSit();
        else { partyTone(69, 0, .22, "sine", .03); partyTone(76, .23, .22, "sine", .03); partyTone(81, .46, .3, "sine", .03); }
      } else if(kind === "acid"){
        [45, 48, 57, 45, 52].forEach((m, i) => partyTone(m, i * .09, .08, "sawtooth", .035));
      } else if(kind === "808"){
        partyTone(38, 0, .14, "sine", .06); partyTone(68, .12, .08, "square", .025); partyTone(38, .24, .14, "sine", .06);
      } else if(kind === "cracktro"){
        [60, 64, 67, 72, 76, 79].forEach((m, i) => partyTone(m, i * .055, .1, "square", .028));
      } else if(kind === "rewind"){
        for(let i = 0; i < 6; i++) partyTone(76 - i * 3, i * .04, .035, "triangle", .03);
      } else if(kind === "scratch"){
        partyTone(72, 0, .08, "sawtooth", .03); partyTone(50, .09, .14, "sawtooth", .035);
      } else if(kind === "rimshot"){
        if(typeof wlPlaySfx === "function") wlPlaySfx("rimshot");
      } else if(kind === "sad"){
        if(typeof wlPlaySfx === "function") wlPlaySfx("sad");
      } else if(kind === "buzzer"){
        if(typeof wlPlaySfx === "function") wlPlaySfx("buzzer");
      } else if(kind === "modem"){
        [72, 84, 79, 88, 76].forEach((m, i) => partyTone(m, i * .06, .05, "square", .025));
      } else if(kind === "glow"){
        [62, 66, 69, 74, 78].forEach((m, i) => partyTone(m, i * .07, .45, "sawtooth", .03));
      } else if(kind === "rise"){
        [57, 64, 69, 76].forEach((m, i) => partyTone(m, i * .07, .14, "sawtooth", .028));
      }
    }catch{}
  };

  const fireJeopardyEgg = (eventKind, ctx = {}) => {
    if(!eggsOn) return null;
    const fx = jeopardyPickEgg(eventKind, ctx);
    if(!fx) return null;
    try{
      if(fx.cyber && typeof cyberOn === "function"){
        if(typeof cyber === "object" && !cyber.on) jpStartedCyber = true;
        cyberOn();
        if(typeof cyberTrigger === "function") cyberTrigger(fx.cyber);
      }
    }catch{}
    try{
      if(fx.glow && typeof glowSet === "function"){
        if(typeof glowSt === "function" && !glowSt().on) jpStartedGlow = true;
        glowSet(true);
        if(typeof glowBurst === "function") glowBurst(1.25);
      }
    }catch{}
    playJeopardyEggAudio(fx.audio);
    try{
      if(typeof flashTitle === "function") flashTitle(`${fx.badge} - ${fx.line}`, 3400);
    }catch{}
    const fxEl = $("#jp_egg_fx");
    if(fxEl){
      fxEl.textContent = `[EGG: ${fx.badge}] ${fx.line}`;
      fxEl.hidden = false;
      clearTimeout(eggFxTimer);
      eggFxTimer = setTimeout(() => {
        if($("#jp_egg_fx")) $("#jp_egg_fx").hidden = true;
      }, 5500);
    }
    return fx;
  };

  const syncPhone = async (promptText, choicesArr = [], revealText = "", isOpen = false) => {
    if(!partyHost.room) return;
    await partyHostPush({
      game:"jeopardy",
      round:++roundNo,
      phase:isOpen ? "open" : "reveal",
      prompt:promptText,
      choices:choicesArr,
      scores:{ ...state.scores },
      reveal:revealText,
      reset:isOpen
    });
  };

  let chatViewerLabel = "", voteTally = [0, 0, 0, 0], eliminatedChoices = new Set(), hintUsed = false, voteTimer = 0, voteSecsLeft = 0, voteGen = 0, boardSeq = 0, jpClosed = false;
  let donorCtx = null, catPoll = null, tilePickVotes = new Map();
  const tilePickVoters = new Set(), openBoardSeq = boardSeq;
  const isTwitchOn = () => typeof twitchShow === "object" && twitchShow && twitchShow.isActive();

  const syncBankBadge = () => {
    const st = jeopardyStats();
    const badge = $("#jp_bank_badge");
    if(badge) badge.textContent = `Bank: ${st.categories} cats / ${st.clues} clues${st.packLoaded ? "" : " (loading...)"}`;
    const mixBtn = $("#jp_m_mix");
    if(mixBtn) mixBtn.textContent = `Mix All ${st.categories} Cats`;
  };

  const paintEngageUi = () => {
    const eb = $("#jp_engage_bar");
    if(eb){
      const showEngage = !couchOn && (isTwitchOn() || (state.hype || 0) > 0 || (state.feverCluesLeft || 0) > 0 || jpOptsOpen);
      eb.hidden = !showEngage;
    }
    const lbl = $("#jp_hype_lbl"), fill = $("#jp_hype_fill");
    if(lbl && fill){
      if(state.feverCluesLeft > 0){
        lbl.textContent = `2X FEVER ACTIVE (${state.feverCluesLeft} clue${state.feverCluesLeft === 1 ? "" : "s"} left)!`;
        fill.style.width = "100%";
        fill.className = "fever";
      } else {
        const pct = Math.max(0, Math.min(100, Math.round(state.hype || 0)));
        lbl.textContent = `Hype: ${pct}%`;
        fill.style.width = pct + "%";
        fill.className = "";
      }
    }
    paintDonorModal();
    paintCatPoll();
    paintPickPoll();
  };

  const unusedBankCandidates = (pool = "all") => {
    const onBoard = new Set(state.cats.map(c => c.name));
    const list = jeopardyAllPoolCats(pool).filter(c => c && !onBoard.has(c.name));
    return list.length ? list : jeopardyAllPoolCats(pool);
  };

  const applyCategoryReplacement = (colIdx, newCatObj, reasonText) => {
    if(state.phase !== "board" || state.active || !newCatObj || colIdx < 0 || colIdx >= 6) return false;
    const prevCol = state.board[colIdx] || [];
    state.cats[colIdx] = newCatObj;
    const drawn = jeopardyDrawCategoryClues(newCatObj, { fresh:true });
    const allowTone = jeopardyIsPhreakCat(newCatObj.name);
    const tonePool = allowTone ? jeopardyShuffle(JEOPARDY_DD_TONES) : null;
    state.board[colIdx] = drawn.map((item, r) => {
      const prevTile = prevCol[r];
      const keepDd = !!(prevTile && prevTile.dd && !prevTile.used);
      const ddTone = (keepDd && tonePool) ? tonePool[r % tonePool.length] : null;
      return {
        cat:newCatObj.name, col:colIdx, row:r, used:false,
        dd:keepDd, ddTone,
        ...item,
      };
    });
    state.remaining = state.board.flat().filter(t => !t.used).length;
    boardSeq++;
    donorCtx = null;
    tilePickVotes.clear();
    tilePickVoters.clear();
    if($("#jp_msg")) $("#jp_msg").textContent = reasonText || `Column ${colIdx + 1} swapped to "${newCatObj.name}"!`;
    paintGrid();
    paintEngageUi();
    return true;
  };

  const openDonorModal = (donorName = "ViewerDonor") => {
    donorCtx = {
      donor: String(donorName || "ViewerDonor").slice(0, 24),
      pool: "all",
      col: Math.min(5, Math.max(0, state.board.findIndex(col => col.some(t => !t.used)))),
    };
    if(donorCtx.col < 0) donorCtx.col = 0;
    partyTone(60, 0, .08, "triangle", .04); partyTone(67, .08, .12, "triangle", .04);
    paintDonorModal();
  };

  const paintDonorModal = () => {
    const box = $("#jp_donor_modal");
    if(!box) return;
    if(!donorCtx || state.phase !== "board"){
      box.hidden = true;
      box.replaceChildren();
      return;
    }
    box.hidden = false;
    box.replaceChildren();
    const hd = document.createElement("div");
    hd.className = "jp_engage_hd";
    const title = document.createElement("b");
    title.textContent = `DONOR PICK: ${donorCtx.donor} selects a category!`;
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.textContent = "Cancel";
    closeBtn.onclick = () => { donorCtx = null; paintDonorModal(); };
    hd.append(title, closeBtn);

    const row = document.createElement("div");
    row.className = "jp_donor_row";
    const colSel = document.createElement("select");
    colSel.id = "jp_donor_col";
    state.cats.forEach((c, idx) => {
      const o = document.createElement("option");
      o.value = String(idx);
      o.textContent = `Col ${idx + 1}: ${c.name}`;
      colSel.append(o);
    });
    colSel.value = String(donorCtx.col);
    colSel.onchange = () => { donorCtx.col = Number(colSel.value) || 0; };

    const poolSel = document.createElement("select");
    poolSel.id = "jp_donor_pool";
    [["all", "All Pools"], ["classic", "Classic Music"], ["deep", "Tech & Phreak"], ["culture", "Culture/Film"], ["general", "General/World"]].forEach(([v, t]) => {
      const o = document.createElement("option");
      o.value = v; o.textContent = t;
      poolSel.append(o);
    });
    poolSel.value = donorCtx.pool;
    poolSel.onchange = () => { donorCtx.pool = poolSel.value; paintDonorModal(); };

    const catSel = document.createElement("select");
    catSel.id = "jp_donor_cat";
    const cands = unusedBankCandidates(donorCtx.pool);
    cands.forEach(c => {
      const o = document.createElement("option");
      o.value = c.name;
      o.textContent = c.name;
      catSel.append(o);
    });

    const applyBtn = document.createElement("button");
    applyBtn.type = "button";
    applyBtn.id = "jp_donor_apply";
    applyBtn.className = "on";
    applyBtn.textContent = "Swap Column";
    applyBtn.onclick = () => {
      const chosen = cands.find(c => c.name === catSel.value) || cands[0];
      if(!chosen) return;
      applyCategoryReplacement(Number(colSel.value) || 0, chosen, `${donorCtx.donor} swapped Column ${(Number(colSel.value) || 0) + 1} to "${chosen.name}"!`);
    };

    row.append(colSel, poolSel, catSel, applyBtn);
    box.append(hd, row);
  };

  const startCategoryPoll = (starter = "Host") => {
    if(state.phase !== "board" || state.active) return false;
    const cands = jeopardyShuffle(unusedBankCandidates("all")).slice(0, 4);
    if(!cands.length) return false;
    const clearedCol = state.board.findIndex(col => Array.isArray(col) && col.every(t => t.used));
    catPoll = {
      open: true,
      starter: String(starter || "Host").slice(0, 24),
      options: cands,
      votes: [0, 0, 0, 0],
      voters: new Set(),
      targetCol: clearedCol >= 0 ? clearedCol : 0,
    };
    partyTone(64, 0, .07, "triangle", .04); partyTone(71, .07, .12, "triangle", .04);
    if($("#jp_msg")) $("#jp_msg").textContent = `Chat Poll open! Type !1 - !${cands.length} to vote next category.`;
    paintCatPoll();
    return true;
  };

  const paintCatPoll = () => {
    const box = $("#jp_cat_poll");
    if(!box) return;
    if(!catPoll || !catPoll.open || state.phase !== "board" || state.active){
      box.hidden = true;
      box.replaceChildren();
      return;
    }
    box.hidden = false;
    box.replaceChildren();
    const total = catPoll.votes.reduce((a, b) => a + b, 0);
    const hd = document.createElement("div");
    hd.className = "tw_tally_hd";
    const lbl = document.createElement("span");
    lbl.textContent = `Chat Category Poll (!1-!4) - ${total} vote${total === 1 ? "" : "s"}`;
    const acts = document.createElement("div");
    acts.className = "jp_poll_acts";
    const applyBtn = document.createElement("button");
    applyBtn.type = "button";
    applyBtn.id = "jp_poll_apply";
    applyBtn.className = "on";
    applyBtn.textContent = "Apply Winner";
    applyBtn.onclick = () => {
      if(state.phase !== "board" || state.active || !catPoll) return;
      let bestIdx = 0;
      catPoll.votes.forEach((v, i) => { if(v > catPoll.votes[bestIdx]) bestIdx = i; });
      const winCat = catPoll.options[bestIdx] || catPoll.options[0];
      const targetCol = Number.isInteger(catPoll.targetCol) && catPoll.targetCol >= 0 && catPoll.targetCol < 6 ? catPoll.targetCol : 0;
      catPoll = null;
      applyCategoryReplacement(targetCol, winCat, `Chat Poll Winner: "${winCat.name}" loaded into Column ${targetCol + 1}!`);
    };
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.id = "jp_poll_close";
    closeBtn.textContent = "Close Poll";
    closeBtn.onclick = () => { catPoll = null; paintCatPoll(); };
    acts.append(applyBtn, closeBtn);
    hd.append(lbl, acts);

    const bars = document.createElement("div");
    bars.className = "tw_tally_bars";
    catPoll.options.forEach((c, idx) => {
      const v = catPoll.votes[idx] || 0;
      const pct = total ? Math.round((v * 100) / total) : 0;
      const row = document.createElement("div");
      row.className = "tw_tally_row jp_poll_row";
      const k = document.createElement("span");
      k.textContent = `!${idx + 1} (${v})`;
      const track = document.createElement("div");
      track.className = "tw_tally_track";
      const fillEl = document.createElement("i");
      fillEl.style.width = pct + "%";
      track.append(fillEl);
      const n = document.createElement("span");
      n.className = "jp_poll_name";
      n.textContent = c.name;
      row.append(k, track, n);
      bars.append(row);
    });
    box.append(hd, bars);
  };

  const paintPickPoll = () => {
    const box = $("#jp_pick_poll");
    if(!box) return;
    if(state.phase !== "board" || tilePickVotes.size === 0){
      box.hidden = true;
      box.replaceChildren();
      return;
    }
    box.hidden = false;
    box.replaceChildren();
    const sorted = Array.from(tilePickVotes.values()).sort((a, b) => b.count - a.count);
    const hd = document.createElement("div");
    hd.className = "tw_tally_hd";
    const lbl = document.createElement("span");
    lbl.textContent = `Chat !pick Votes: ${sorted.slice(0, 4).map(x => `${x.label} (${x.count})`).join(" | ")}`;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.id = "jp_pick_apply";
    btn.className = "on";
    btn.textContent = `Open ${sorted[0].label}`;
    btn.onclick = () => {
      const top = sorted[0];
      tilePickVotes.clear();
      tilePickVoters.clear();
      paintPickPoll();
      pickTile(top.col, top.row);
    };
    hd.append(lbl, btn);
    box.append(hd);
  };

  const addHype = (amount = 25, fromViewer = "Chat") => {
    if(state.feverCluesLeft > 0){
      state.feverCluesLeft = Math.min(4, state.feverCluesLeft + 1);
      paintEngageUi();
      if($("#jp_msg")) $("#jp_msg").textContent = `${fromViewer} extended 2X FEVER (${state.feverCluesLeft} clues)!`;
      return;
    }
    state.hype = Math.min(100, (state.hype || 0) + Math.max(5, Math.min(100, Number(amount) || 25)));
    if(state.hype >= 100){
      state.hype = 0;
      state.feverCluesLeft = 2;
      [60, 64, 67, 72, 79].forEach((m, i) => partyTone(m, i * .06, .12, "triangle", .05));
      if($("#jp_msg")) $("#jp_msg").textContent = `2X FEVER TRIGGERED by ${fromViewer}! Next 2 clues pay DOUBLE!`;
    } else {
      partyTone(69, 0, .07, "triangle", .035);
      if($("#jp_msg")) $("#jp_msg").textContent = `${fromViewer} pumped Hype to ${state.hype}%! (100% = 2X Fever)`;
    }
    paintEngageUi();
  };

  const clearChatVoteState = () => {
    clearInterval(voteTimer);
    voteTimer = 0;
    voteGen++;
    voteSecsLeft = 0;
    voteTally = [0, 0, 0, 0];
  };

  const syncChatRound = () => {
    if(typeof twitchShow !== "object" || !twitchShow) return;
    const rid = state.phase === "board"
      ? `board:${boardSeq}`
      : state.phase === "final"
        ? `final:${boardSeq}`
        : `${state.phase}:${boardSeq}:${state.active?.col ?? 0}:${state.active?.row ?? 0}:${state.wager ? "w" : "0"}`;
    twitchShow.setRound(rid);
  };

  const ensureChatSeat = () => {
    if(state.order.includes("Chat")) return true;
    if(state.order.length >= 6) return false;
    state.order.push("Chat");
    state.scores["Chat"] = 0;
    paintScores();
    return true;
  };

  const paintScores = () => {
    const sb = $("#jp_streak_badge");
    if(sb){
      sb.hidden = streak < 2;
      sb.textContent = streak >= 2 ? `${streak}x STREAK` : "";
    }
    const sc = $("#jp_scores"); if(!sc) return;
    sc.textContent = "";
    state.order.forEach((p, idx) => {
      const card = document.createElement("div");
      const isCtrl = p === state.controller;
      const isBuz = p === state.buzzed;
      card.className = "jp_podium" + (p === "Chat" ? " chat_seat" : "") + (isCtrl ? " ctrl" : "") + (isBuz ? " buzzed" : "");
      const keyTag = idx < 4 ? `[${couchKeys[idx]}] ` : "";
      const val = state.scores[p] || 0;
      const hdSpan = document.createElement("span");
      hdSpan.className = "jp_pod_hd";
      hdSpan.textContent = `${isCtrl ? "[BOARD] " : ""}${keyTag}${p}:`;
      const valSpan = document.createElement("span");
      valSpan.className = "jp_pod_val" + (val < 0 ? " neg" : "");
      valSpan.textContent = val < 0 ? "-$" + Math.abs(val) : "$" + val;
      card.append(hdSpan, valSpan);
      sc.append(card);
    });
  };

  const activeClueObj = () => {
    if(state.phase === "final") return state.finalClue;
    if(state.phase === "dd" && state.active?.ddTone) return state.active.ddTone;
    return state.active;
  };

  const paintChatTally = () => {
    const badge = $("#jp_tw_badge"), tallyEl = $("#jp_tw_tally");
    const cur = activeClueObj();
    const isCluePhase = state.phase === "clue" || (state.phase === "dd" && state.wager > 0);
    if(badge){
      const showBadge = !couchOn && !!(isCluePhase && chatViewerLabel);
      badge.hidden = !showBadge;
      badge.textContent = showBadge
        ? (state.phase === "dd" ? `Chat Controller: ${chatViewerLabel}` : `Chat Buzz: ${chatViewerLabel}`)
        : "";
    }
    if(!tallyEl) return;
    const total = voteTally.reduce((a, b) => a + b, 0);
    const hasChoices = !!(isCluePhase && cur?.choices?.length === 4);
    const showTally = !couchOn && hasChoices && (isTwitchOn() || total > 0 || voteSecsLeft > 0);
    tallyEl.hidden = !showTally;
    if(!showTally) return;

    tallyEl.replaceChildren();
    const hd = document.createElement("div");
    hd.className = "tw_tally_hd";
    const lbl = document.createElement("span");
    const timerTxt = voteSecsLeft > 0 ? ` - locking in ${voteSecsLeft}s` : "";
    lbl.textContent = `Twitch Votes (!a-!d) - ${total} vote${total === 1 ? "" : "s"}${timerTxt}`;
    hd.append(lbl);
    if(state.buzzed === "Chat"){
      const lockBtn = document.createElement("button");
      lockBtn.type = "button";
      lockBtn.id = "jp_tw_lock_vote";
      lockBtn.textContent = "Lock Chat Vote";
      lockBtn.onclick = () => resolveChatVote(true);
      hd.append(lockBtn);
    }
    const grid = document.createElement("div");
    grid.className = "tw_tally_bars";
    ["A", "B", "C", "D"].forEach((ch, idx) => {
      const elim = eliminatedChoices.has(idx);
      const row = document.createElement("div");
      row.className = "tw_tally_row" + (elim ? " elim" : "");
      const pct = !elim && total ? Math.round((voteTally[idx] * 100) / total) : 0;
      const kSpan = document.createElement("span");
      kSpan.textContent = elim ? `${ch}: --` : `${ch}: ${voteTally[idx]}`;
      const bar = document.createElement("div");
      bar.className = "tw_tally_track";
      const fillEl = document.createElement("i");
      fillEl.style.width = pct + "%";
      bar.append(fillEl);
      const pSpan = document.createElement("span");
      pSpan.textContent = elim ? "OUT" : `${pct}%`;
      row.append(kSpan, bar, pSpan);
      grid.append(row);
    });
    tallyEl.append(hd, grid);
  };

  const paintCouchRoster = () => {
    const box = $("#jp_couch_roster");
    if(!box) return;
    const show = couchOn && state.phase === "board";
    box.hidden = !show;
    box.replaceChildren();
    if(!show) return;
    const grp = document.createElement("div");
    grp.className = "jp_cr_presets";
    const mkPreset = (id, lbl, active, fn) => {
      const b = document.createElement("button");
      b.type = "button";
      b.id = id;
      b.textContent = lbl;
      b.classList.toggle("on", !!active);
      b.onclick = fn;
      grp.append(b);
    };
    mkPreset("jp_cr_team", "Team Couch", couchTeam, () => {
      couchTeam = true;
      jeopardySetCouchRoster(state, ["Team Couch"]);
      paintScores();
      paintCouchRoster();
    });
    for(const n of [2, 3, 4]){
      mkPreset("jp_cr_" + n, n + "P", !couchTeam && state.order.length === n, () => {
        couchTeam = false;
        const nextNames = Array.from({ length:n }, (_, idx) => {
          const cur = state.order[idx];
          return cur && cur !== "Team Couch" ? cur : ("P" + (idx + 1));
        });
        jeopardySetCouchRoster(state, nextNames);
        paintScores();
        paintCouchRoster();
      });
    }
    const chips = document.createElement("div");
    chips.className = "jp_cr_names";
    state.order.forEach((p, idx) => {
      const chip = document.createElement("label");
      chip.className = "jp_cr_chip";
      const kBadge = document.createElement("span");
      kBadge.className = "jp_cr_key";
      kBadge.textContent = idx < 4 ? couchKeys[idx] : String(idx + 1);
      const inp = document.createElement("input");
      inp.type = "text";
      inp.className = "jp_cr_name";
      inp.maxLength = 16;
      inp.value = p;
      inp.setAttribute("aria-label", "Couch player " + (idx + 1) + " name");
      const commit = () => {
        if(!jeopardyRenamePlayer(state, idx, inp.value)) inp.value = state.order[idx] || p;
        else paintScores();
      };
      inp.onchange = commit;
      inp.onkeydown = e => { if(e.key === "Enter"){ e.preventDefault(); commit(); inp.blur(); } };
      chip.append(kBadge, inp);
      chips.append(chip);
    });
    box.append(grp, chips);
  };

  const syncCouchUi = () => {
    const wrap = $("#jp_wrap");
    if(wrap?.dataset){
      wrap.dataset.jpCouch = couchOn ? "1" : "0";
      wrap.dataset.jpPhase = state.phase || "board";
      wrap.dataset.jpModes = jpModesOpen ? "1" : "0";
    }
    const cb = $("#jp_couch_btn"), ot = $("#jp_opts_tog"), od = $("#jp_opts_drawer");
    const mt = $("#jp_modes_tog"), mb = $("#jp_modes_bar");
    if(cb){
      cb.classList.toggle("on", couchOn);
      cb.textContent = couchOn ? "Couch: ON" : "Couch Mode";
      cb.setAttribute?.("aria-pressed", couchOn ? "true" : "false");
    }
    if(mt){
      mt.classList.toggle("on", jpModesOpen);
      mt.setAttribute?.("aria-expanded", jpModesOpen ? "true" : "false");
      mt.textContent = `${jpCurModeLbl} ${jpModesOpen ? "▴" : "▾"}`;
    }
    if(mb) mb.hidden = !jpModesOpen;
    if(ot){
      ot.hidden = false;
      ot.classList.toggle("on", jpOptsOpen);
      ot.setAttribute?.("aria-expanded", jpOptsOpen ? "true" : "false");
      ot.textContent = jpOptsOpen ? "Options ▴" : "Options ▾";
    }
    if(od) od.hidden = !jpOptsOpen;
    if($("#jp_engage_bar")){
      const showEngage = !couchOn && (isTwitchOn() || (state.hype || 0) > 0 || (state.feverCluesLeft || 0) > 0 || jpOptsOpen);
      $("#jp_engage_bar").hidden = !showEngage;
    }
    if($("#jp_twitch")) $("#jp_twitch").hidden = couchOn;
    if($("#jp_add_p")) $("#jp_add_p").hidden = couchOn;
    if(couchOn){
      donorCtx = null;
      catPoll = null;
      tilePickVotes.clear();
      tilePickVoters.clear();
    }
    paintCouchRoster();
  };

  const paintCouchClue = (cur, isDD, isFinal) => {
    const ctrlEl = $("#jp_couch_ctrl"), ansBox = $("#jp_couch_ans_box"), judgeEl = $("#jp_couch_judge");
    const chEl = $("#jp_choices"), ansRow = $("#jp_ans_row"), fwRow = $("#jp_fin_wager_row");
    const activeCouch = couchOn && (state.phase === "clue" || (isDD && state.wager > 0) || isFinal);
    if(!ctrlEl || !ansBox || !judgeEl) return;
    if(!activeCouch){
      ctrlEl.hidden = true;
      ansBox.hidden = true;
      judgeEl.hidden = true;
      judgeEl.replaceChildren();
      return;
    }
    ctrlEl.hidden = false;
    const togBtn = $("#jp_choices_tog"), revBtn = $("#jp_couch_reveal");
    if(togBtn){
      togBtn.textContent = couchShowChoices ? "Hide A/B/C/D (Classic TV)" : "Show A/B/C/D Choices";
      togBtn.classList.toggle("on", couchShowChoices);
    }
    if(revBtn){
      revBtn.disabled = !!couchRevealed;
      revBtn.textContent = couchRevealed ? "Answer Revealed" : (isPhone ? "Reveal Answer" : "Reveal Answer [Space]");
      revBtn.classList.toggle("on", !couchRevealed);
    }
    if(chEl) chEl.hidden = !couchShowChoices;
    if(ansRow) ansRow.hidden = !couchShowChoices;
    if(fwRow && isFinal) fwRow.hidden = !couchShowChoices;

    const ansText = cur?.choices?.[cur.ans] || "";
    ansBox.hidden = !couchRevealed;
    if(couchRevealed) ansBox.textContent = `Answer: ${ansText}`;
    else ansBox.textContent = "";

    const showJudge = !!(couchRevealed || isFinal || (!isDD && state.order.length > 1 && state.buzzed));
    if($("#jp_couch_skip")) $("#jp_couch_skip").hidden = showJudge;
    judgeEl.hidden = !showJudge;
    judgeEl.replaceChildren();
    if(!showJudge) return;
    if(isFinal){
      const finList = document.createElement("div");
      finList.className = "jp_cf_list";
      state.order.forEach(p => {
        const sc = state.scores[p] || 0;
        const maxF = Math.max(1000, sc);
        if(!couchFinalResults.has(p)){
          couchFinalResults.set(p, { wager:Math.min(maxF, Math.max(0, Math.round(maxF / 2))), ok:null });
        }
        const entry = couchFinalResults.get(p);
        const row = document.createElement("div");
        row.className = "jp_cf_row";
        const nm = document.createElement("b");
        nm.textContent = `${p} (${sc < 0 ? "-$" + Math.abs(sc) : "$" + sc})`;
        const wIn = document.createElement("input");
        wIn.type = "number";
        wIn.className = "jp_cf_wager";
        wIn.min = "0";
        wIn.max = String(maxF);
        wIn.value = String(entry.wager);
        wIn.setAttribute("aria-label", p + " Final Wager");
        wIn.oninput = () => {
          entry.wager = Math.max(0, Math.min(maxF, Math.round(Number(wIn.value) || 0)));
        };
        const halfBtn = document.createElement("button");
        halfBtn.type = "button";
        halfBtn.textContent = "Half";
        halfBtn.onclick = () => { entry.wager = Math.round(maxF / 2); wIn.value = String(entry.wager); };
        const allBtn = document.createElement("button");
        allBtn.type = "button";
        allBtn.textContent = "All-In";
        allBtn.onclick = () => { entry.wager = maxF; wIn.value = String(entry.wager); };
        const okBtn = document.createElement("button");
        okBtn.type = "button";
        okBtn.className = "jp_cj_ok" + (entry.ok === true ? " on" : "");
        okBtn.textContent = "✓";
        okBtn.onclick = () => { entry.ok = entry.ok === true ? null : true; paintCouchClue(cur, isDD, isFinal); };
        const badBtn = document.createElement("button");
        badBtn.type = "button";
        badBtn.className = "jp_cj_bad" + (entry.ok === false ? " on" : "");
        badBtn.textContent = "✗";
        badBtn.onclick = () => { entry.ok = entry.ok === false ? null : false; paintCouchClue(cur, isDD, isFinal); };
        row.append(nm, wIn, halfBtn, allBtn, okBtn, badBtn);
        finList.append(row);
      });
      const finishBtn = document.createElement("button");
      finishBtn.type = "button";
      finishBtn.id = "jp_cf_finish";
      finishBtn.className = "on jp_cf_finish";
      finishBtn.textContent = "Finish Final Daypardy & Crown Champion";
      finishBtn.onclick = () => {
        let anyOk = false;
        for(const p of state.order){
          const rec = couchFinalResults.get(p);
          if(!rec || rec.ok === null) continue;
          const maxF = Math.max(1000, state.scores[p] || 0);
          const w = Math.max(0, Math.min(maxF, Math.round(Number(rec.wager) || 0)));
          state.scores[p] = (state.scores[p] || 0) + (rec.ok ? w : -w);
          if(rec.ok) anyOk = true;
        }
        const top = Object.entries(state.scores).sort((a, b) => b[1] - a[1])[0] || ["P1", 0];
        if(top[1] > best){ best = top[1]; LS.set("ra_jeopardybest", { best }); }
        if(typeof mugenReact === "function") mugenReact(anyOk ? "hype" : "taunt", { slot:"both", label:anyOk ? "CHAMPION!" : "FINAL" });
        if(jpFightersOn) syncJpFightersUi(`CHAMPION: ${top[0]}`);
        setJpMsg(`FINAL DAYPARDY (${ansText})! Champion: ${top[0]} ($${top[1]})`, anyOk ? "ok" : "info");
        fireJeopardyEgg(anyOk ? "final_win" : "final_miss", { cat:state.finalClue?.cat, clue:state.finalClue?.clue, answer:ansText, streak });
        couchFinalResults.clear();
        couchRevealed = false;
        state.phase = "board";
        boardSeq++;
        paintGrid();
      };
      judgeEl.append(finList, finishBtn);
      return;
    }
    const val = isDD ? state.wager : (state.active.val * (state.feverCluesLeft > 0 ? 2 : 1));
    const judgeTargets = isDD ? [state.controller] : state.order;
    const isTeam = !isDD && couchTeam && judgeTargets.length === 1;
    const rowWrap = document.createElement("div");
    rowWrap.className = "jp_cj_row";
    for(const p of judgeTargets){
      if(!isDD && state.lockedOut.has(p)){
        const outChip = document.createElement("span");
        outChip.className = "jp_cj_out";
        outChip.textContent = `${p} (out)`;
        rowWrap.append(outChip);
        continue;
      }
      const grp = document.createElement("div");
      grp.className = "jp_cj_grp";
      if(!isTeam){
        const lbl = document.createElement("span");
        lbl.className = "jp_cj_name";
        lbl.textContent = p;
        grp.append(lbl);
      }
      const okB = document.createElement("button");
      okB.type = "button";
      okB.className = "jp_cj_ok";
      okB.textContent = isTeam ? `✓ Team Got It (+$${val})` : `✓ +$${val}`;
      okB.onclick = () => { state.buzzed = p; submitAnswer(true, ansText); };
      const badB = document.createElement("button");
      badB.type = "button";
      badB.className = "jp_cj_bad";
      badB.textContent = isTeam ? `✗ Missed (-$${val})` : `✗ -$${val}`;
      badB.onclick = () => { state.buzzed = p; submitAnswer(false, ansText); };
      grp.append(okB, badB);
      rowWrap.append(grp);
    }
    const skipB = document.createElement("button");
    skipB.type = "button";
    skipB.id = "jp_cj_nobody";
    skipB.className = "jp_cj_nobody";
    skipB.textContent = "Nobody / Back to Board";
    skipB.onclick = () => $("#jp_skip")?.click();
    judgeEl.append(rowWrap, skipB);
  };

  const paintGrid = () => {
    const g = $("#jp_grid"), stg = $("#jp_stage");
    if(!g || !stg) return;
    paintScores();
    paintEngageUi();
    syncCouchUi();
    if(state.phase === "board"){
      clearInterval(ddIv); ddIv = 0;
      clearChatVoteState();
      eliminatedChoices.clear();
      hintUsed = false;
      couchRevealed = false;
      chatViewerLabel = "";
      if($("#jp_dd_timer")) $("#jp_dd_timer").textContent = "";
      if(stg.dataset) delete stg.dataset.phase;
      g.hidden = false; stg.hidden = true;
      paintCouchClue(null, false, false);
      g.textContent = "";
      state.cats.forEach((c, cIdx) => {
        const hd = document.createElement("div");
        hd.className = "jp_cat";
        hd.textContent = c.name.toUpperCase();
        const colUntouched = Array.isArray(state.board[cIdx]) && state.board[cIdx].every(t => !t.used);
        if(colUntouched){
          hd.dataset.swap = "1";
          hd.title = "Click to swap this untouched category for a fresh one";
          hd.onclick = () => {
            if(state.phase !== "board" || state.active) return;
            const poolPref = state.mode === "mix" ? "all" : state.mode;
            let cands = unusedBankCandidates(poolPref);
            if(!cands.length) cands = unusedBankCandidates("all");
            if(!cands.length) return;
            const picked = cands[Math.floor(Math.random() * cands.length)] || cands[0];
            partyTone(64, 0, .06, "triangle", .035); partyTone(71, .06, .09, "triangle", .035);
            if(typeof mugenReact === "function") mugenReact("taunt", { slot:0, label:"SWAP!" });
            if(jpFightersOn) syncJpFightersUi(`Swapped Col ${cIdx + 1}`);
            applyCategoryReplacement(cIdx, picked, `Swapped Column ${cIdx + 1} to "${picked.name}"!`);
          };
        }
        g.append(hd);
      });
      for(let r = 0; r < 5; r++){
        for(let c = 0; c < 6; c++){
          const tile = state.board[c][r];
          const b = document.createElement("button");
          b.type = "button";
          b.className = tile.used ? "jp_tile used" : "jp_tile";
          b.textContent = tile.used ? "-" : "$" + tile.val;
          if(tile.used) b.disabled = true;
          b.onclick = () => pickTile(c, r);
          g.append(b);
        }
      }
      if($("#jp_fin_wager_row")) $("#jp_fin_wager_row").hidden = true;
      if(!$("#jp_msg").textContent) setJpMsg(`${state.controller} has the board! Pick any clue tile.`, "info");
      paintChatTally();
      syncChatRound();
      syncPhone(`${state.controller} has the board (${state.remaining} clues left)`, [], "", false);
      discordVoiceUpdate({
        game:"jeopardy",
        gameTitle:"Daypardy!",
        topic:`${state.controller} picks next (${state.remaining} clues left)`,
        cast:state.order,
        spotlight:{ up:state.controller, picking:state.controller, role:"PICKING CLUE" }
      });
      return;
    }

    if(stg.dataset) stg.dataset.phase = state.phase;
    g.hidden = true; stg.hidden = false;
    const isDD = state.phase === "dd";
    const isFinal = state.phase === "final";
    const cur = activeClueObj();
    $("#jp_clue_hd").textContent = isFinal ? `FINAL DAYPARDY! - ${cur.cat}` : `${state.active.cat} - $${state.active.val}${isDD ? (state.active.ddTone ? " (DECODE THE TONE DD!)" : " (DAY DOUBLE)") : ""}`;
    const ddBox = $("#jp_dd_box"), fwRow = $("#jp_fin_wager_row"), fwIn = $("#jp_fin_wager"), cTxt = $("#jp_clue_txt"), chEl = $("#jp_choices"), bzEl = $("#jp_buzz_bar"), rep = $("#jp_replay"), ansRow = $("#jp_ans_row");
    if(isDD && !state.wager){
      ddBox.hidden = false;
      if(fwRow) fwRow.hidden = true;
      if(ansRow) ansRow.hidden = true;
      if(chEl) chEl.hidden = true;
      if(bzEl) bzEl.hidden = true;
      const maxW = Math.max(1000, state.scores[state.controller] || 0);
      $("#jp_wager").max = String(maxW);
      $("#jp_wager").value = String(Math.min(maxW, Math.max(200, state.active.val)));
      const tddBtn = $("#jp_true_dd");
      if(tddBtn){
        tddBtn.textContent = `True Day Double! ($${maxW})`;
        tddBtn.title = `Lock all-in $${maxW} Daily Double wager immediately`;
      }
      cTxt.textContent = `${state.controller}, lock your Day Double wager ($5 - $${maxW})!`;
      if(typeof $("#jp_wager")?.focus === "function"){
        $("#jp_wager").focus();
        if(typeof $("#jp_wager").select === "function") $("#jp_wager").select();
      }
      chEl.textContent = ""; bzEl.textContent = ""; rep.hidden = true;
      paintCouchClue(cur, true, false);
      paintChatTally();
      syncChatRound();
      discordVoiceUpdate({
        game:"jeopardy",
        gameTitle:"Daypardy!",
        topic:`DAY DOUBLE! ${state.active.cat} ($${state.active.val})`,
        cast:state.order,
        spotlight:{ up:state.controller, picking:state.controller, role:"DAY DOUBLE" }
      });
      return;
    }
    ddBox.hidden = true;
    if(fwRow){
      fwRow.hidden = !isFinal;
      if(isFinal && fwIn){
        const whoF = state.buzzed || state.controller;
        const maxF = Math.max(1000, state.scores[whoF] || 0);
        const curF = Math.min(maxF, Math.max(0, Math.round(clampNum($("#jp_wager")?.value, 0, maxF, 500))));
        fwIn.max = String(maxF);
        fwIn.value = String(curF);
        if($("#jp_wager")) $("#jp_wager").value = String(curF);
      }
    }
    if(ansRow) ansRow.hidden = false;
    if(chEl) chEl.hidden = false;
    if(bzEl) bzEl.hidden = !!(couchOn && state.order.length <= 1);
    cTxt.textContent = cur.clue;
    rep.hidden = !cur.audio;
    rep.onclick = () => triviaPlayAudio(cur.audio);
    if(cur.audio) triviaPlayAudio(cur.audio);

    bzEl.textContent = "";
    if(couchOn && state.order.length <= 1){
      /* Solo/Team Couch mode keeps clue stage distraction-free without redundant banner text. */
    } else if(state.buzzed){
      const bLbl = document.createElement("span");
      bLbl.style.cssText = "color:#5effa8;font-weight:bold";
      const buzzExtra = state.buzzed === "Chat" && chatViewerLabel ? ` - ${chatViewerLabel}` : "";
      bLbl.textContent = `LOCKED IN: ${state.buzzed}${buzzExtra} - answer below!`;
      bzEl.append(bLbl);
    } else {
      state.order.forEach((p, idx) => {
        if(state.lockedOut.has(p)) return;
        const b = document.createElement("button");
        b.textContent = `Buzz: ${p}${idx < 4 ? " [" + couchKeys[idx] + "]" : ""}`;
        b.onclick = () => buzzAs(p);
        bzEl.append(b);
      });
    }

    chEl.textContent = "";
    const canAnswer = !!state.buzzed || state.order.length === 1;
    cur.choices.forEach((lbl, idx) => {
      const b = document.createElement("button");
      b.style.cssText = "text-align:left;padding:7px 9px;margin:0";
      b.textContent = ["A", "B", "C", "D"][idx] + ". " + lbl;
      const isElim = eliminatedChoices.has(idx);
      if(isElim) b.dataset.elim = "1";
      b.disabled = !canAnswer || isElim;
      b.onclick = () => submitAnswer(idx === cur.ans, lbl);
      chEl.append(b);
    });
    paintCouchClue(cur, isDD, isFinal);
    paintChatTally();
    syncChatRound();
    discordVoiceUpdate({
      game:"jeopardy",
      gameTitle:"Daypardy!",
      topic:isFinal ? `FINAL DAYPARDY! · ${cur.cat}` : `${state.active.cat} · $${state.active.val}`,
      cast:state.order,
      spotlight:{
        up:state.buzzed || (isDD || isFinal ? state.controller : ""),
        buzzed:state.buzzed || "",
        picking:state.buzzed ? "" : state.controller,
        role:state.buzzed ? "BUZZED IN" : (isFinal ? "FINAL WAGER" : isDD ? "DAY DOUBLE" : "CLUE LIVE")
      }
    });
  };

  const buzzAs = p => {
    if(state.phase === "board" || state.buzzed || state.lockedOut.has(p)) return;
    state.buzzed = p;
    partyTone(74, 0, .09, "triangle", .05);
    if(typeof mugenReact === "function") mugenReact("attack", { slot:(p === "P2" || p === "Chat") ? 1 : 0, label:p + " BUZZ!" });
    if(jpFightersOn) syncJpFightersUi(`${p} buzzed!`);
    const label = p === "Chat" && chatViewerLabel ? `Chat - ${chatViewerLabel}` : p;
    setJpMsg(`${label} BUZZED! Answer using A-D or "What is..."!`, "info");
    paintGrid();
    if(p !== "Chat") $("#jp_in")?.focus();
  };

  const finishTileMessage = (res, ansText, player, tileMeta) => {
    clearInterval(ddIv); ddIv = 0;
    clearChatVoteState();
    const bestNow = Math.max(...Object.values(state.scores));
    if(bestNow > best){ best = bestNow; LS.set("ra_jeopardybest", { best }); }
    const pSlot = (player === "P2" || player === "Chat") ? 1 : 0;
    if(res.ok){
      streak++;
      partyTone(72, 0, .09, "triangle", .05); partyTone(79, .09, .18, "triangle", .05);
      if(typeof mugenReact === "function") mugenReact("win", { slot:pSlot, label:"+$" + Math.abs(res.delta) });
      if(jpFightersOn) syncJpFightersUi(`${player} +$${res.delta}`);
      setJpMsg(`${res.fever ? "[2X FEVER!] " : ""}CORRECT! ${player} +$${res.delta} -> "${ansText}". ${res.controller} takes the board!`, res.fever ? "fever" : "ok");
      fireJeopardyEgg("correct", { ...(tileMeta || {}), answer:ansText, streak });
    } else if(res.rebound){
      streak = 0;
      partyTone(48, 0, .2, "sawtooth", .04);
      if(typeof mugenReact === "function") mugenReact("taunt", { slot:pSlot ? 0 : 1, label:"REBOUND!" });
      if(jpFightersOn) syncJpFightersUi("REBOUND OPEN!");
      setJpMsg(`WRONG! ${player} -$${Math.abs(res.delta)}! Rebound open for remaining players!`, "bad");
      fireJeopardyEgg("wrong", { ...(tileMeta || {}), answer:ansText, streak:0 });
    } else {
      streak = 0;
      partyTone(48, 0, .24, "sawtooth", .04);
      if(typeof mugenReact === "function") mugenReact("taunt", { slot:pSlot ? 0 : 1, label:"MISS!" });
      if(jpFightersOn) syncJpFightersUi(`NO SOLVE ($${res.delta})`);
      setJpMsg(`NO SOLVE ($${res.delta}). Correct answer: ${ansText}. ${state.controller} keeps the board.`, "bad");
      fireJeopardyEgg("wrong", { ...(tileMeta || {}), answer:ansText, streak:0 });
    }
    paintGrid();
  };

  const submitAnswer = (ok, typedLabel) => {
    if(state.phase === "final"){
      clearChatVoteState();
      const who = state.buzzed || state.controller;
      const w = Math.max(0, Math.round(clampNum($("#jp_wager")?.value, 0, Math.max(1000, state.scores[who] || 0), 500)));
      state.scores[who] = (state.scores[who] || 0) + (ok ? w : -w);
      const top = Object.entries(state.scores).sort((a, b) => b[1] - a[1])[0];
      if(top && top[1] > best){ best = top[1]; LS.set("ra_jeopardybest", { best }); }
      const finAns = state.finalClue.choices[state.finalClue.ans];
      if(typeof mugenReact === "function") mugenReact(ok ? "hype" : "taunt", { slot:"both", label:ok ? "CHAMPION!" : "FINAL MISS" });
      if(jpFightersOn) syncJpFightersUi(ok ? `CHAMPION: ${top[0]}` : "FINAL MISS");
      setJpMsg(`FINAL DAYPARDY ${ok ? "CORRECT" : "MISS"} (${finAns})! Champion: ${top[0]} ($${top[1]})`, ok ? "ok" : "bad");
      fireJeopardyEgg(ok ? "final_win" : "final_miss", { cat:state.finalClue?.cat, clue:state.finalClue?.clue, answer:finAns, streak });
      state.phase = "board";
      boardSeq++;
      paintGrid();
      return;
    }
    const who = state.buzzed || state.controller;
    const tile = state.active;
    if(!tile) return;
    const cur = activeClueObj();
    const meta = { cat:tile.cat, clue:cur.clue || tile.clue, val:tile.val, dd:!!tile.dd, ddTone:!!tile.ddTone };
    const ansText = cur.choices[cur.ans];
    const res = jeopardyJudge(state, who, ok, state.phase === "dd" ? state.wager : undefined);
    if(state.phase === "board" || state.phase === "final") boardSeq++;
    finishTileMessage(res, ansText, who, meta);
  };

  const resolveChatVote = (manual = false) => {
    clearInterval(voteTimer);
    voteTimer = 0;
    voteSecsLeft = 0;
    if(jpClosed || state.buzzed !== "Chat" || !(state.phase === "clue" || (state.phase === "dd" && state.wager > 0))){
      paintChatTally();
      return;
    }
    const cur = activeClueObj();
    if(!cur?.choices || cur.choices.length !== 4) return;
    const pl = typeof twitchResolveVotePlurality === "function"
      ? twitchResolveVotePlurality(voteTally, eliminatedChoices)
      : { winner:-1, total:0, tied:false };
    if(pl.winner >= 0){
      submitAnswer(pl.winner === cur.ans, cur.choices[pl.winner]);
      return;
    }
    $("#jp_msg").textContent = pl.tied
      ? `Chat vote tied (${pl.total} votes) - host in control!`
      : "No eligible Chat votes - host in control (pick A-D, type answer, or Skip).";
    paintChatTally();
  };

  const startChatVoteWindow = () => {
    const cur = activeClueObj();
    if(!cur?.choices || cur.choices.length !== 4) return;
    if(!(state.phase === "clue" || (state.phase === "dd" && state.wager > 0))) return;
    clearInterval(voteTimer);
    const myVoteGen = ++voteGen;
    voteSecsLeft = Math.max(1, Math.round((typeof TWITCH_SHOW_LIMITS === "object" ? TWITCH_SHOW_LIMITS.voteCollectMs : 3000) / 1000));
    paintChatTally();
    voteTimer = setInterval(() => {
      if(jpClosed || myVoteGen !== voteGen || state.buzzed !== "Chat"){
        clearInterval(voteTimer); voteTimer = 0; return;
      }
      voteSecsLeft = Math.max(0, voteSecsLeft - 1);
      if(voteSecsLeft <= 0){
        resolveChatVote(false);
      } else {
        paintChatTally();
      }
    }, 1000);
  };

  const lockWager = (rawAmount, fromViewer = "", isTrueDd = false) => {
    if(state.phase !== "dd" || state.wager) return;
    const maxW = Math.max(1000, state.scores[state.controller] || 0);
    state.wager = Math.round(clampNum(rawAmount, 5, maxW, 200));
    state.buzzed = state.controller;
    const cur = activeClueObj();
    const who = fromViewer ? `${state.controller} (${fromViewer})` : state.controller;
    if(typeof mugenReact === "function") mugenReact("clash", { label:isTrueDd ? "TRUE DD!" : "DAY DOUBLE!" });
    if(jpFightersOn) syncJpFightersUi(isTrueDd ? `TRUE DAY DOUBLE $${state.wager}!` : `DAY DOUBLE $${state.wager}!`);
    setJpMsg(isTrueDd ? `TRUE DAY DOUBLE! ${who} risks it all for $${state.wager}!` : `${who} wagers $${state.wager}!`, "dd");
    if(cur?.audio){
      syncPhone(`[DAY DOUBLE $${state.wager}] ${cur.clue}`, cur.choices, "", true);
      let secs = 10;
      clearInterval(ddIv);
      if($("#jp_dd_timer")) $("#jp_dd_timer").textContent = "10s LEFT";
      ddIv = setInterval(() => {
        if(!$("#jp_dd_timer") || state.phase !== "dd"){ clearInterval(ddIv); ddIv = 0; return; }
        secs = Math.max(0, secs - 1);
        $("#jp_dd_timer").textContent = secs > 0 ? secs + "s LEFT" : "TIME!";
        if(secs === 0){ clearInterval(ddIv); ddIv = 0; }
      }, 1000);
    }
    paintGrid();
    if(state.controller === "Chat" && cur?.choices?.length === 4){
      startChatVoteWindow();
    }
  };

  const applyHintElimination = (fromViewer = "") => {
    const cur = activeClueObj();
    if(!cur?.choices || hintUsed || typeof twitchPickHintElimination !== "function") return false;
    const idx = twitchPickHintElimination(cur.ans, eliminatedChoices, cur.choices.length);
    if(idx < 0) return false;
    hintUsed = true;
    eliminatedChoices.add(idx);
    voteTally[idx] = 0;
    const letter = ["A", "B", "C", "D"][idx] || String(idx + 1);
    $("#jp_msg").textContent = `${fromViewer ? "[Channel Points] " + fromViewer + ": " : ""}Hint eliminated choice ${letter}!`;
    paintGrid();
    return true;
  };

  const pickTile = (c, r) => {
    const tile = state.board[c]?.[r];
    if(!tile || tile.used) return;
    if(state.order.length === 1 && isTwitchOn()) ensureChatSeat();
    donorCtx = null;
    catPoll = null;
    tilePickVotes.clear();
    tilePickVoters.clear();
    paintDonorModal();
    paintCatPoll();
    paintPickPoll();
    clearChatVoteState();
    eliminatedChoices.clear();
    hintUsed = false;
    couchRevealed = false;
    chatViewerLabel = "";
    boardSeq++;
    state.active = tile;
    state.lockedOut.clear();
    state.buzzed = tile.dd ? state.controller : (state.order.length === 1 ? state.controller : "");
    state.wager = 0;
    state.phase = tile.dd ? "dd" : "clue";
    if(tile.dd){
      partyTone(60, 0, .1, "sawtooth", .05); partyTone(72, .08, .12, "sawtooth", .05); partyTone(84, .18, .22, "triangle", .05);
      $("#jp_msg").textContent = `DAY DOUBLE! ${state.controller} controls the wager!`;
      fireJeopardyEgg("dd", { cat:tile.cat, clue:tile.clue, val:tile.val, dd:true, ddTone:!!tile.ddTone, streak });
    } else {
      $("#jp_msg").textContent = `${tile.cat} for $${tile.val} - ${couchOn ? "Shout it out or Buzz in!" : "Buzz in!"}`;
      syncPhone(`[${tile.cat} $${tile.val}] ${tile.clue}`, tile.choices, "", true);
    }
    paintGrid();
  };

  const onKey = e => {
    if(!$("#jp_grid") || state.phase === "board" || isEditableTarget(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
    if(state.phase === "dd" && !state.wager && (e.key === "t" || e.key === "T")){
      e.preventDefault(); e.stopPropagation();
      $("#jp_true_dd")?.click();
      return;
    }
    if(e.code === "Space"){
      if(couchOn && (state.phase === "clue" || (state.phase === "dd" && state.wager > 0) || state.phase === "final") && !couchRevealed){
        e.preventDefault(); e.stopPropagation();
        couchRevealed = true;
        paintGrid();
        return;
      }
      if(!state.buzzed){ e.preventDefault(); e.stopPropagation(); buzzAs(state.controller); return; }
    }
    if(e.key === "1" || e.key === "2" || e.key === "3" || e.key === "4"){
      const cIdx = Number(e.key) - 1;
      const canAns = (state.phase === "clue" || state.phase === "final" || (state.phase === "dd" && state.wager > 0)) && (!!state.buzzed || state.order.length === 1);
      const cur = activeClueObj();
      if(canAns && cur?.choices && cur.choices[cIdx] !== undefined && !eliminatedChoices.has(cIdx)){
        const chBtn = $("#jp_choices")?.children?.[cIdx];
        if(!chBtn?.disabled){
          e.preventDefault(); e.stopPropagation();
          submitAnswer(cIdx === cur.ans, cur.choices[cIdx]);
          return;
        }
      }
    }
    const idx = couchKeys.indexOf(e.key.toUpperCase());
    if(idx >= 0 && state.order[idx] && !state.lockedOut.has(state.order[idx])){
      e.preventDefault(); e.stopPropagation();
      buzzAs(state.order[idx]);
    }
  };
  const twPanel = typeof twitchMountHostPanel === "function" ? twitchMountHostPanel($("#pg_host_root"), "jeopardy", {
    onRefresh: snap => {
      const tb = $("#jp_twitch");
      if(tb) tb.classList.toggle("on", !!snap?.active);
      if(snap?.active && !jpClosed && !state.order.includes("Chat") && state.order.length < 6){
        ensureChatSeat();
      }
      if(!jpClosed && $("#jp_grid")){ paintEngageUi(); paintChatTally(); }
    }
  }) : null;
  if(isTwitchOn()) ensureChatSeat();
  if(typeof twitchShow === "object" && twitchShow){
    twitchShow.attachGame({
      game:"jeopardy",
      roundId:`board:${boardSeq}`,
      onIntent:intent => {
        if(jpClosed || !$("#jp_grid")) return;
        if(state.phase === "final") return;
        if(intent.action === "buzz"){
          if(state.phase !== "clue" || state.buzzed || state.lockedOut.has("Chat")) return;
          if(!ensureChatSeat()) return;
          chatViewerLabel = intent.display_name;
          buzzAs("Chat");
          startChatVoteWindow();
          return;
        }
        if(intent.action === "vote"){
          if(!(state.phase === "clue" || (state.phase === "dd" && state.wager > 0))) return;
          const cur = activeClueObj();
          if(!cur?.choices || cur.choices.length !== 4) return;
          if(typeof intent.value !== "number" || intent.value < 0 || intent.value > 3) return;
          if(eliminatedChoices.has(intent.value)) return;
          voteTally[intent.value]++;
          paintChatTally();
          return;
        }
        if(intent.action === "wager"){
          if(state.phase !== "dd" || state.controller !== "Chat" || state.wager) return;
          if(!twitchShow.getConfig().allowChatWagers) return;
          const maxW = Math.max(1000, state.scores["Chat"] || 0);
          if(!Number.isInteger(intent.value) || intent.value < 5 || intent.value > maxW) return;
          chatViewerLabel = intent.display_name;
          if($("#jp_wager")) $("#jp_wager").value = String(intent.value);
          lockWager(intent.value, intent.display_name);
          return;
        }
        if(intent.action === "pick"){
          if(state.phase !== "board" || !intent.value) return;
          const col = intent.value.col, val = intent.value.val;
          const row = state.board[col]?.findIndex(t => t.val === val && !t.used);
          if(row === undefined || row < 0) return;
          ensureChatSeat();
          pickTile(col, row);
          if($("#jp_msg")) setJpMsg(`[Channel Points] ${intent.display_name} picked ${intent.value.colLetter}$${val}!`, "info");
          return;
        }
        if(intent.action === "hint" || intent.action === "song_hint"){
          if(!(state.phase === "clue" || (state.phase === "dd" && state.wager > 0)) || hintUsed) return;
          applyHintElimination(intent.display_name);
          return;
        }
        if(intent.action === "backdrop"){
          const bd = typeof twitchResolveBackdrop === "function" ? twitchResolveBackdrop(intent.value) : null;
          if(!bd) return;
          if(partyStageOn()){
            partyStagePickBackdrop(bd.kind, bd.arg)?.catch?.(() => {});
          } else if(bd.kind === "cyber" && typeof cyberOn === "function"){
            if(typeof cyber === "object" && !cyber.on) jpStartedCyber = true;
            cyberOn();
            if(typeof cyberTrigger === "function") cyberTrigger(bd.arg);
          } else if(bd.kind === "glow" && typeof glowSet === "function"){
            if(typeof glowSt === "function" && !glowSt().on) jpStartedGlow = true;
            glowSet(true);
            if(typeof glowBurst === "function") glowBurst(1.25);
          }
          if($("#jp_msg")) setJpMsg(`[Channel Points] ${intent.display_name} triggered ${bd.label}!`, "info");
          return;
        }
        if(intent.action === "fighter"){
          const parsed = typeof twitchParseFighterAction === "function"
            ? twitchParseFighterAction(intent.value)
            : { kind:"clash", slot:"both", label:"CLASH" };
          if(typeof mugenReact === "function"){
            mugenReact(parsed.kind, { slot:parsed.slot, label:intent.display_name, ensure:true, force:true });
          }
          if(jpFightersOn) syncJpFightersUi(`${intent.display_name}: ${parsed.label}`);
          setJpMsg(`[Twitch] ${intent.display_name} triggered M.U.G.E.N. Fighter ${parsed.label}!`, "fever");
          return;
        }
        if(intent.action === "cat_vote"){
          if(state.phase !== "board" || !catPoll || !catPoll.open) return;
          if(typeof intent.value !== "number" || intent.value < 0 || intent.value >= catPoll.options.length) return;
          const vk = String(intent.user_id || intent.display_name || "");
          if(vk){
            if(catPoll.voters.has(vk) || catPoll.voters.size >= 4096) return;
            catPoll.voters.add(vk);
          }
          catPoll.votes[intent.value]++;
          paintCatPoll();
          return;
        }
        if(intent.action === "cat_vote_start"){
          if(state.phase !== "board") return;
          startCategoryPoll(intent.display_name);
          return;
        }
        if(intent.action === "donor_category"){
          if(state.phase !== "board") return;
          openDonorModal(intent.display_name);
          return;
        }
        if(intent.action === "chat_pick_vote"){
          if(state.phase !== "board" || !intent.value) return;
          const col = intent.value.col, val = intent.value.val;
          const row = state.board[col]?.findIndex(t => t.val === val && !t.used);
          if(row === undefined || row < 0) return;
          const vk = String(intent.user_id || intent.display_name || "");
          if(vk){
            if(tilePickVoters.has(vk) || tilePickVoters.size >= 4096) return;
            tilePickVoters.add(vk);
          }
          const key = col + ":" + row;
          const prev = tilePickVotes.get(key) || { col, row, label: `${intent.value.colLetter}$${val}`, count: 0 };
          prev.count++;
          tilePickVotes.set(key, prev);
          paintPickPoll();
          return;
        }
        if(intent.action === "hype_bonus" || intent.action === "bet_hype"){
          addHype(intent.action === "bet_hype" ? 25 : (intent.value || 25), intent.display_name || "Chat");
          return;
        }
        if(intent.action === "points_gag"){
          const who = intent.display_name || "Chat";
          const amt = Math.max(100, Number(intent.value) || 1000000);
          [60, 64, 67, 72, 76, 79, 84].forEach((m, i) => partyTone(m, i * .045, .11, "triangle", .045));
          if(typeof glowBurst === "function") glowBurst(1.35);
          if(typeof mugenReact === "function") mugenReact("win", { slot:"both", label:"+1M PTS!" });
          if(jpFightersOn) syncJpFightersUi(`${who} +1M!`)
          setJpMsg(`[CHANNEL POINTS] ${who} showered +${amt.toLocaleString()} MEANINGLESS POINTS!`, "fever");
          return;
        }
        if(intent.action === "hat_prompt"){
          const txt = String(intent.user_input || "Surprise Daypardy twist!").slice(0, 80);
          partyTone(72, 0, .09, "triangle", .045);
          setJpMsg(`[Channel Points] ${intent.display_name || "Chat"}: "${txt}"`, "info");
          return;
        }
        if(intent.action === "steal_board"){
          if(state.phase === "board" || state.phase === "clue"){
            if(!ensureChatSeat()){
              if($("#jp_msg")) $("#jp_msg").textContent = "Board already full (6 players) - Chat seat unavailable.";
              return;
            }
            state.controller = "Chat";
            partyTone(62, 0, .07, "square", .04); partyTone(69, .07, .12, "square", .04);
            paintScores();
            if($("#jp_msg")) $("#jp_msg").textContent = `${intent.display_name || "Chat"} STOLE BOARD CONTROL for Chat!`;
          }
          return;
        }
        if(intent.action === "sfx_callout"){
          [60, 64, 67, 72].forEach((m, i) => partyTone(m, i * .06, .11, "triangle", .04));
          if($("#jp_msg")) $("#jp_msg").textContent = `[SFX Shoutout] ${intent.display_name || "Viewer"} hyped the show!`;
        }
      }
    });
  }
  const closeArena = () => { cleanup(); $("#setupBody").innerHTML = ""; $("#setup").classList.remove("show"); };
  const cleanup = () => {
    if(jpClosed) return;
    jpClosed = true;
    jpFightersOn = false;
    if(typeof cancelAnimationFrame === "function") cancelAnimationFrame(jpFighterRaf);
    jpFighterRaf = 0;
    donorCtx = null;
    catPoll = null;
    tilePickVotes.clear();
    tilePickVoters.clear();
    clearInterval(ddIv); ddIv = 0;
    clearChatVoteState();
    twPanel?.unsub?.();
    if(typeof twitchShow === "object" && twitchShow){
      twitchShow.detachGame("jeopardy");
      if(!partyStage.handoff && !twHandoffKeep && typeof twitchShowTeardown === "function") twitchShowTeardown();
    }
    partyStageUnmount();
    stopJeopardyEggBackdrops();
    document.removeEventListener("keydown", onKey, true);
    if(hostOn){ hostOn = false; partyHostClose(); }
    if(bonusModalCleanup === cleanup) bonusModalCleanup = null;
  };
  resetBonusCleanup(cleanup);
  partyStageMount({
    game:"jeopardy",
    wrapId:"jp_wrap",
    toggleBtnId:"jp_stage_btn",
    closeFn:closeArena,
    autoStage:!!(opts && typeof opts === "object" && opts.stage)
  });
  document.addEventListener("keydown", onKey, true);

  $("#jp_wager_go").onclick = () => {
    lockWager($("#jp_wager").value, "");
  };
  if($("#jp_true_dd")){
    $("#jp_true_dd").onclick = () => {
      if(state.phase !== "dd" || state.wager) return;
      const maxW = Math.max(1000, state.scores[state.controller] || 0);
      if($("#jp_wager")) $("#jp_wager").value = String(maxW);
      [60, 67, 72].forEach((m, i) => partyTone(m, i * 0.055, 0.14, "triangle", 0.045));
      lockWager(maxW, "", true);
    };
  }
  if($("#jp_wager")){
    $("#jp_wager").onkeydown = e => { if(e.key === "Enter"){ e.preventDefault(); $("#jp_wager_go")?.click(); } };
  }
  if($("#jp_fin_wager")){
    $("#jp_fin_wager").onkeydown = e => { if(e.key === "Enter"){ e.preventDefault(); $("#jp_in")?.focus?.(); } };
  }
  $("#jp_go").onclick = () => {
    if(state.phase === "dd" && !state.wager) return;
    const cur = activeClueObj();
    if(!cur) return;
    const guess = $("#jp_in")?.value || "";
    $("#jp_in").value = "";
    submitAnswer(jeopardyCheckAnswer(guess, cur), guess);
  };
  $("#jp_in").onkeydown = e => { if(e.key === "Enter"){ e.preventDefault(); $("#jp_go").click(); } };
  $("#jp_skip").onclick = () => {
    clearInterval(ddIv); ddIv = 0;
    clearChatVoteState();
    const cur = activeClueObj();
    if(!cur) return;
    const tile = state.active;
    const meta = tile ? { cat:tile.cat, clue:cur.clue || tile.clue, val:tile.val, dd:!!tile.dd, ddTone:!!tile.ddTone } : { cat:cur.cat, clue:cur.clue, val:cur.val };
    if(state.active){ state.active.used = true; state.remaining = Math.max(0, state.remaining - 1); }
    state.active = null; state.buzzed = ""; state.lockedOut.clear(); state.phase = "board";
    boardSeq++;
    streak = 0;
    $("#jp_msg").textContent = `Answer: ${cur.choices[cur.ans]}. ${state.controller} keeps the board.`;
    fireJeopardyEgg("skip", meta);
    paintGrid();
  };
  $("#jp_add_p").onclick = () => {
    if(state.order.length >= 6) return flash("Up to 6 local/party players reached");
    const name = "P" + (state.order.length + 1);
    state.order.push(name); state.scores[name] = 0;
    paintScores();
    $("#jp_msg").textContent = `${name} joined [${couchKeys[state.order.length - 1] || "Phone"}]!`;
  };
  $("#jp_final").onclick = () => {
    clearInterval(ddIv); ddIv = 0;
    clearChatVoteState();
    donorCtx = null;
    catPoll = null;
    tilePickVotes.clear();
    tilePickVoters.clear();
    couchRevealed = false;
    couchFinalResults.clear();
    boardSeq++;
    state.phase = "final"; state.active = null; state.buzzed = state.controller;
    /* Final Daypardy Think Music synth motif */
    [67, 72, 67, 60, 67, 72, 67].forEach((m, i) => partyTone(m, i * 0.28, 0.24, "triangle", 0.04));
    $("#jp_msg").textContent = couchOn ? "FINAL DAYPARDY! Set wagers, reveal answer & judge!" : "FINAL DAYPARDY! Pick A-D or type your answer below.";
    fireJeopardyEgg("final_start", { cat:state.finalClue?.cat, clue:state.finalClue?.clue, streak });
    paintGrid();
  };
  if($("#jp_couch_btn")){
    $("#jp_couch_btn").onclick = () => {
      couchOn = !couchOn;
      if(typeof LS === "object" && LS?.set) LS.set("ra_jp_couch", couchOn ? 1 : 0);
      if(!couchOn) couchShowChoices = true;
      else couchShowChoices = false;
      setJpMsg(couchOn ? "Couch Daypardy! ON - shout answers out and score directly!" : "Standard Party/Stream Daypardy! ON.", "info");
      paintGrid();
    };
  }
  if($("#jp_choices_tog")){
    $("#jp_choices_tog").onclick = () => {
      couchShowChoices = !couchShowChoices;
      paintGrid();
    };
  }
  if($("#jp_couch_reveal")){
    $("#jp_couch_reveal").onclick = () => {
      if(couchRevealed) return;
      couchRevealed = true;
      partyTone(69, 0, .09, "triangle", .04);
      paintGrid();
    };
  }
  if($("#jp_couch_skip")){
    $("#jp_couch_skip").onclick = () => $("#jp_skip")?.click();
  }
  if($("#jp_modes_tog")){
    $("#jp_modes_tog").onclick = () => {
      jpModesOpen = !jpModesOpen;
      if(jpModesOpen) jpOptsOpen = false;
      syncCouchUi();
    };
  }
  if($("#jp_opts_tog")){
    $("#jp_opts_tog").onclick = () => {
      jpOptsOpen = !jpOptsOpen;
      if(jpOptsOpen) jpModesOpen = false;
      syncCouchUi();
    };
  }
  $("#jp_eggs").onclick = () => {
    eggsOn = !eggsOn;
    LS.set("ra_jp_eggs", eggsOn ? 1 : 0);
    const eb = $("#jp_eggs");
    if(eb){
      eb.classList.toggle("on", eggsOn);
      eb.textContent = eggsOn ? "Egg FX: ON" : "Egg FX: Off";
    }
    if(!eggsOn) stopJeopardyEggBackdrops();
    $("#jp_msg").textContent = eggsOn
      ? "Daypardy Easter Eggs ON - clues, Day Doubles & streaks now trigger DayAmp eggs!"
      : "Daypardy Easter Eggs OFF.";
  };
  if($("#jp_view_btn")){
    $("#jp_view_btn").classList?.toggle?.("on", jpView === "classic");
    $("#jp_view_btn").onclick = () => {
      setJpView(jpView === "classic" ? "themed" : "classic");
      setJpMsg(jpView === "classic" ? "Classic TV Studio view active!" : "DayAmp Skin Theme view active!", "info");
    };
  }
  if($("#jp_skin_next")){
    $("#jp_skin_next").onclick = () => {
      if(jpView === "classic") setJpView("themed");
      if(typeof nextTheme === "function") nextTheme();
      const tLbl = (typeof THEMES === "object" && typeof themeName === "string" && THEMES[themeName]?.name) || themeName || "theme";
      setJpMsg(`Skin switched to ${tLbl}!`, "info");
    };
  }
  if($("#jp_fighters_btn")){
    $("#jp_fighters_btn").onclick = () => {
      jpFightersOn = !jpFightersOn;
      syncJpFightersUi(jpFightersOn ? "P1 vs P2 LIVE" : "");
    };
  }
  $("#jp_dd_chips")?.querySelectorAll?.("button[data-ddw]")?.forEach?.(btn => {
    btn.onclick = () => {
      const maxW = Math.max(1000, state.scores[state.controller] || 0);
      const kind = btn.dataset.ddw;
      const amt = kind === "min" ? 5 : kind === "half" ? Math.max(5, Math.round(maxW / 2)) : kind === "tile" ? Math.min(maxW, state.active?.val || 400) : maxW;
      if($("#jp_wager")) $("#jp_wager").value = String(amt);
    };
  });
  if($("#jp_fin_wager")){
    $("#jp_fin_wager").oninput = () => {
      if($("#jp_wager")) $("#jp_wager").value = $("#jp_fin_wager").value;
    };
  }
  $("#jp_fin_chips")?.querySelectorAll?.("button[data-finw]")?.forEach?.(btn => {
    btn.onclick = () => {
      const whoF = state.buzzed || state.controller;
      const maxW = Math.max(1000, state.scores[whoF] || 0);
      const kind = btn.dataset.finw;
      const amt = kind === "0" ? 0 : kind === "half" ? Math.round(maxW / 2) : maxW;
      if($("#jp_fin_wager")) $("#jp_fin_wager").value = String(amt);
      if($("#jp_wager")) $("#jp_wager").value = String(amt);
    };
  });
  $("#jp_m_classic").onclick = () => partyGameHandoff(() => jeopardyOpen("classic", { fresh:true, stage:partyStageOn(), couch:couchOn, teamCouch:couchTeam, players:state.order }));
  $("#jp_m_deep").onclick = () => partyGameHandoff(() => jeopardyOpen("deep", { fresh:true, stage:partyStageOn(), couch:couchOn, teamCouch:couchTeam, players:state.order }));
  $("#jp_m_culture").onclick = () => partyGameHandoff(() => jeopardyOpen("culture", { fresh:true, stage:partyStageOn(), couch:couchOn, teamCouch:couchTeam, players:state.order }));
  $("#jp_m_general").onclick = () => partyGameHandoff(() => jeopardyOpen("general", { fresh:true, stage:partyStageOn(), couch:couchOn, teamCouch:couchTeam, players:state.order }));
  $("#jp_m_mix").onclick = () => partyGameHandoff(() => jeopardyOpen("mix", { fresh:true, stage:partyStageOn(), couch:couchOn, teamCouch:couchTeam, players:state.order }));
  $("#jp_quick").onclick = () => partyGameHandoff(() => triviaOpen({ stage:partyStageOn() }));
  $("#jp_fresh").onclick = () => partyGameHandoff(() => jeopardyOpen(state.mode, { fresh:true, stage:partyStageOn(), couch:couchOn, teamCouch:couchTeam, players:state.order }));
  $("#jp_reset").onclick = () => partyGameHandoff(() => jeopardyOpen(state.mode, { stage:partyStageOn(), couch:couchOn, teamCouch:couchTeam, players:state.order }));
  $("#jp_donor_open").onclick = () => {
    if(state.phase !== "board") return;
    openDonorModal($("#tw_donor_name")?.value?.trim() || "Donor");
  };
  $("#jp_poll_open").onclick = () => {
    if(state.phase !== "board") return;
    startCategoryPoll("Host");
  };
  $("#jp_hype_btn").onclick = () => addHype(25, "Host");
  syncBankBadge();
  jeopardyEnsurePack().then(ok => {
    if(jpClosed || !$("#jp_grid")) return;
    syncBankBadge();
    if(ok && !hadPackAtOpen && !opts?.seenList && boardSeq === openBoardSeq && !donorCtx && !(catPoll && catPoll.open) && (state.mode === "general" || state.mode === "mix" || opts?.fresh) && state.remaining === 30 && state.phase === "board" && state.board.every(col => col.every(t => !t.used))){
      const fresh = jeopardyNewState(state.order, state.mode, { fresh:true });
      state.cats = fresh.cats;
      state.board = fresh.board;
      state.finalClue = fresh.finalClue;
      tilePickVotes.clear();
      tilePickVoters.clear();
      boardSeq++;
      paintGrid();
    }
  });
  if($("#jp_discord_btn")) $("#jp_discord_btn").onclick = () => discordVoiceSetOpen(!discordVoice.on);
  discordVoice.onOrbPick = name => {
    if(jpClosed) return;
    const nm = String(name || "").trim();
    if(!nm) return;
    if(!state.order.includes(nm) && discordCallModeGet() && state.order.length < 6){
      jeopardySetPlayers(state, [...state.order, nm]);
    }
    if(state.order.includes(nm)){
      state.controller = nm;
      paintScores();
      paintCouchRoster();
      paintGrid();
    }
  };
  discordVoice.onSquadChange = sq => {
    if(jpClosed || !discordCallModeGet() || !Array.isArray(sq) || !sq.length) return;
    jeopardySetPlayers(state, sq.slice(0, 6));
    paintScores();
    paintCouchRoster();
    paintGrid();
  };
  if(callModeOn && !discordVoice.on) discordVoiceSetOpen(true);
  $("#jp_twitch").onclick = () => {
    if(partyStageOn()) partyStageSet(false);
    const p = partyTwitchPanelEl();
    if(!p) return;
    p.hidden = !p.hidden;
    if(typeof twitchShow === "object" && twitchShow) twitchShow.getConfig().panelOpen = !p.hidden;
    if(!p.hidden) $("#tw_channel")?.focus?.();
  };
  $("#jp_host").onclick = async () => {
    const bx = partyHostBox();
    if(hostOn){ hostOn = false; partyHostClose(); if(bx) bx.hidden = true; $("#jp_host").textContent = "Discord / Phone Room"; return; }
    const room = await partyHostOpen("jeopardy", {
      round:1, phase:"lobby", prompt:`Daypardy! Board - ${state.controller} controls board`, choices:[], scores:{ ...state.scores }, reveal:"", reset:true
    }, (kind, data) => {
      if(!data) return;
      if(kind === "join"){
        const nm = String(data.label || "Phone").slice(0, 20);
        if(!state.order.includes(nm) && state.order.length < 6){ state.order.push(nm); state.scores[nm] = 0; paintScores(); }
      } else if(kind === "buzz" && data.name && state.phase === "clue"){
        const nm = String(data.name).slice(0, 20);
        if(!state.lockedOut.has(nm) && !state.buzzed) buzzAs(nm);
      } else if(kind === "answer" && (state.phase === "clue" || (state.phase === "dd" && state.wager > 0)) && state.active){
        const nm = String(data.name || state.buzzed || "Phone").slice(0, 20);
        if(state.buzzed && state.buzzed !== nm) return;
        const cur = activeClueObj();
        const ok = typeof data.choice === "number" ? data.choice === cur.ans : jeopardyCheckAnswer(data.text, cur);
        state.buzzed = nm;
        submitAnswer(ok, cur.choices[cur.ans]);
      }
    }, partyHostBox);
    if(room){
      hostOn = true;
      $("#jp_host").textContent = "Close Party Room";
      if(partyStageOn()) flash("Phone room active (PIN/QR hidden in Stage Mode - press Esc to view)", true);
    }
  };
  $("#cl").onclick = closeArena;
  paintGrid();
  syncJpFightersUi();
  $("#setup").classList.add("show");
}

/* ================= Game 4: It's Day's Line Anyway! — Living-Room Improv + Live Piano Hoedown ================= */
const WL_DEFAULT_CAST = ["You", "Alex", "Sam", "Jordan"];
const WL_VP_KEYS = "1!2@34$5%6^78*9(0qQwWeErtTyYuiIoOpPasSdDfgGhHjJklLzZxcCvVbBnm";
const WL_VP_MAP = new Map([...WL_VP_KEYS].map((ch, idx) => [ch, 36 + idx]));
const WL_BLACK_PCS = new Set([1, 3, 6, 8, 10]);
const WL_NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const WL_HOEDOWN_KEYS = [
  { name:"G", root:55 },
  { name:"C", root:48 },
  { name:"D", root:50 },
  { name:"F", root:53 },
  { name:"A", root:57 }
];
const WL_HOEDOWN_DEFAULT_BPM = 134;
const WL_HOEDOWN_LINES = [
  { num:1, rhyme:"A", label:"Line 1 (A)", guide:"Set up your story on beat 1!" },
  { num:2, rhyme:"A", label:"Line 2 (A)", guide:"Rhyme with Line 1 on the climb!" },
  { num:3, rhyme:"B", label:"Line 3 (B)", guide:"Bring in the twist as the bass walks up!" },
  { num:4, rhyme:"B", label:"Line 4 (B)", guide:"Land the big punchline & rhyme Line 3!" }
];
const WL_HOEDOWN_BARS = [
  { kind:"I",   kind2:"I",       lineIdx:0, rhyme:"A", cue:"Line 1 (A): Sing your opening setup right on beat 1!" },
  { kind:"IV",  kind2:"I",       lineIdx:0, rhyme:"A", cue:"Line 1 (A): Finish Line 1 over the IV -> I bounce!" },
  { kind:"I",   kind2:"II7",     lineIdx:1, rhyme:"A", cue:"Line 2 (A): Build into the bright II7 country climb!" },
  { kind:"V7",  kind2:"V7",      lineIdx:1, rhyme:"A", cue:"Line 2 (A): Nail your first rhyme on V7 (catch a breath on 4)!" },
  { kind:"I",   kind2:"I7",      lineIdx:2, rhyme:"B", cue:"Line 3 (B): Kick off the twist over the bluesy I7!" },
  { kind:"IV",  kind2:"#IVdim7", lineIdx:2, rhyme:"B", cue:"Line 3 (B): Ride the classic IV -> #IVdim7 chromatic walk-up!" },
  { kind:"I/5", kind2:"V7",      lineIdx:3, rhyme:"B", cue:"Line 4 (B): Big setup over I/5 -> V7..." },
  { kind:"I",   kind2:"V7",      lineIdx:3, rhyme:"B", cue:"Line 4 (B): Punchline lands on beat 1! (Pass the mic!)" }
];
/* Subtle vocal-guide pitches (semitones above root) for Hero mode & light downbeat contour */
const WL_HOEDOWN_LICKS = [
  [16, 16, 14, 12, 16, 16, 14, 12],
  [17, 16, 14, 12, 14, 16, 14, 12],
  [16, 16, 14, 12, 16, 18, 16, 14],
  [19, 17, 16, 14, 14, 12, 11, 14],
  [16, 16, 14, 12, 16, 16, 19, 22],
  [21, 21, 19, 17, 21, 19, 18, 21],
  [19, 16, 14, 12, 14, 16, 14, 11],
  [12, 16, 19, 16, 19, 16, 14, 19]
];
const WL_GAME_META = {
  hoedown:   { name:"Piano Hoedown",    short:"Hoedown",    howto:"Take turns improvising a 4-line country verse on today's topic, then pass the mic!" },
  hat:       { name:"Scenes From a Hat",short:"Hat Scenes", howto:"Act out a quick gag for the prompt on screen — press BUZZ [B] when the joke lands, then pull the next one!" },
  news:      { name:"Weird Newscasters",short:"Newscasters",howto:"Anchor reads straight news while Co-Anchor, Sports & Weather secretly peek and act out their bizarre quirks!" },
  questions: { name:"Questions Only",   short:"Questions",  howto:"Two players act out the scene using ONLY questions — make a statement or freeze and get BUZZED to the back of the line!" },
  quirks:    { name:"Party Quirks",     short:"Party Quirks",howto:"Party Host looks away! Ring the Doorbell to bring in each guest one by one — Host guesses all 3 secret quirks!" }
};
const WL_HOEDOWN_TOPICS = [
  "Going to the Dentist",
  "Awkward First Dates",
  "Assembling Flat-Pack Furniture Without the Manual",
  "Going Through Airport Security",
  "Thanksgiving Dinner With the Whole Family",
  "Parallel Parking While Everybody Watches",
  "Self-Checkout Machines Yelling at You",
  "Calling Tech Support at 2 AM",
  "First Day Back at the Gym",
  "Waking Up Five Minutes Before Work",
  "Your Wi-Fi Dying Right Before the Drop",
  "Checking WebMD at 2 in the Morning",
  "Bad Haircuts You Pretend to Love",
  "Getting Pulled Over for Speeding",
  "Karaoke Nights Gone Terribly Wrong",
  "Forgetting Everyone's Name at a Party",
  "Microwave Burritos (Frozen Center, Lava Edges)",
  "Group Projects Where One Person Does Everything",
  "Ordering Coffee With Too Many Adjectives",
  "Driving Behind Someone Going 15 Under the Limit",
  "Accidentally Liking a 4-Year-Old Photo",
  "Auto-Correct Ruining a Serious Apology",
  "Checking Your Bank Account After Friday Night",
  "Pretending You Know What Fine Wine Tastes Like",
  "Cats Knocking Expensive Things Off Tables",
  "Singing in the Shower Like It's a Stadium Tour",
  "Opening the Fridge for the Fifth Time Hoping New Snacks Appeared",
  "Losing a Fierce Argument With a Self-Checkout Machine",
  "Pretending Your Wi-Fi Froze to Dodge an Awkward Question",
  "Trying to Fold a Fitted Sheet Without Losing Your Mind"
];
const WL_HAT_PROMPTS = [
  "Things you can say about your dog, but NOT your boss",
  "Bad times to start a slow clap",
  "Things you never want to hear your surgeon whisper",
  "World's worst things to hear from an airline pilot over the intercom",
  "Things you can say about a pizza, but NOT a first date",
  "Bad times to realize your phone has been on speakerphone",
  "Weird things for a GPS voice to suddenly confess mid-drive",
  "Unlikely superpowers nobody ever asked for",
  "Bad ways to start a wedding toast",
  "Rejected Olympic sports that never made the cut",
  "What the self-checkout kiosk is really thinking about you",
  "Terrible things to whisper right as the rollercoaster drops",
  "Bad songs to play during a suspenseful bank heist",
  "Things you should NEVER put on a dating app profile",
  "Rejected fast-food slogans that were a little too honest",
  "What your browser tabs would say if they could talk",
  "Unlikely lines to hear in a serious spy movie",
  "Rejected excuses for showing up two hours late",
  "Strange things to hear over a baby monitor",
  "Bad times to suddenly break into a musical number",
  "Things that sound impressive until you actually explain them",
  "Unhelpful advice printed inside a fortune cookie",
  "Weirdest reasons to get banned from an all-you-can-eat buffet",
  "If historical figures hosted a late-night livestream",
  "Inappropriate times to go in for a high-five",
  "Pickup lines that ONLY work on synth nerds",
  "World's worst two-word motivational speeches",
  "What your microwave thinks at 2:47 AM",
  "Bad times to yell 'PLOT TWIST!!' at the top of your lungs",
  "What your smart fridge and toaster are plotting after midnight",
  "Excuses your roommate gives while standing next to a mysterious mess",
  "What a neighborhood raccoon tells the vet about its treasure hoard"
];
const WL_NEWS_HEADLINES = [
  "Local ducks have officially taken over City Hall and are demanding better bread.",
  "Scientists confirm that 94% of household socks vanish into a portal behind the dryer.",
  "A neighborhood raccoon has been elected mayor on a platform of 'leaving trash cans unlocked.'",
  "Breaking news: the city's newest roundabout has trapped seventeen confused drivers since Tuesday.",
  "Local coffee shop launches a $19 latte that is just hot water and aggressive eye contact.",
  "Area dog refuses to come inside unless addressed by his full honorary title.",
  "Traffic alert: a parade of slow-walking geese has shut down the main highway indefinitely.",
  "City council debates banning anyone from saying 'it's not the heat, it's the humidity.'",
  "Breaking: two suspiciously polite squirrels were caught attempting to open a checking account.",
  "Tonight's top story: a local karaoke champion claims he was 'totally flat on purpose.'"
];
const WL_NEWS_COHOST_QUIRKS = [
  "Is hopelessly in love with the Anchor and keeps trying to propose on air",
  "Is auditioning for an intense 1990s action movie trailer in every sentence",
  "Gradually turns into an overly dramatic opera singer",
  "Is deeply convinced the camera crew are tiny aliens in disguise",
  "Slowly transforms into a 1920s fast-talking noir gangster",
  "Must deliver a soap-opera gasp before every single noun",
  "Acts like every breaking news story happened personally to them five minutes ago",
  "Is a Victorian ghost mildly offended by modern television",
  "Secretly believes a tiny office goldfish runs the entire newsroom",
  "Is an exhausted 5 AM club DJ begging the audience to drink water"
];
const WL_NEWS_SPORTS_QUIRKS = [
  "Believes they are actually commentating a brutal ancient Roman gladiator match",
  "Fast-talking livestock auctioneer trying to sell the sports scores before time runs out",
  "Overly competitive sports parent screaming wildly at completely mundane plays",
  "Has never watched a single sport in their life and is boldly making up the rules",
  "Treats every highlight like a slow-motion nature documentary about majestic deer",
  "Medieval town crier terrified of modern glowing jumbotrons",
  "Excited game-show host convinced every touchdown wins the Anchor a brand-new car",
  "Thinks every team mascot is their bitter personal rival from high school"
];
const WL_NEWS_WEATHER_QUIRKS = [
  "Is an action-movie explorer dodging giant boulders and booby traps on the weather map",
  "Hostile late-night infomercial pitchman aggressively trying to sell the forecast",
  "Has never seen rain or sunshine before and is utterly terrified of both",
  "Shy conspiracy theorist who whispers nervously every time the word 'cloud' comes up",
  "Hardboiled noir detective narrating a rainy Tuesday in gritty monochrome",
  "Believes they are literally shrinking by the second as the map gets bigger",
  "Supervillain taking full personal credit for tomorrow's thunderstorms",
  "Thinks every warm front on the map is actually announcing free taco samples"
];
const WL_NEWS_QUIRKS = [...WL_NEWS_COHOST_QUIRKS, ...WL_NEWS_SPORTS_QUIRKS, ...WL_NEWS_WEATHER_QUIRKS];
const WL_QUESTIONS_SCENES = [
  "Two rival mob bosses negotiating a turf war in a dark alley",
  "A frantic duo trying to defuse a ticking time bomb with 30 seconds left",
  "Returning an obviously chewed-up toaster to a very strict store clerk",
  "Parent catching their teenager sneaking back through the window at 3 AM",
  "Checking in at a chaotic, clearly haunted hotel front desk",
  "Getting pulled over for suspiciously slow parallel parking",
  "First date at a fancy restaurant where every waiter is in disguise",
  "Two rival wizards arguing over the last slice of garlic bread",
  "Airport customs when your suitcase is packed with 40 harmonicas",
  "A tense museum art heist where nobody remembers who brought the map",
  "Aliens landing on Earth and interrogating a wildly unbothered human",
  "Customer service desk for a teleportation machine that lost your shoes",
  "At the DMV trying to renew an expired karaoke license",
  "Submarine crew arguing over who left the screen door open",
  "Opening the fridge at midnight while your smart speaker judges you",
  "Neighborhood HOA meeting over a 20-foot neon visualizer on the lawn"
];
const WL_PARTY_QUIRKS = [
  "A ghost desperately trying to convince everyone at the party they are still alive",
  "An overly intense sports commentator narrating every mundane move the Host makes",
  "A glitching video game NPC who restarts their greeting whenever someone walks near",
  "Thinks every piece of furniture in the room is booby-trapped or mildly electrified",
  "A dramatic movie-trailer narrator turning small talk into summer blockbuster twists",
  "Slowly freezes into a wax museum statue unless someone compliments them",
  "Believes they are an undercover spy passing top-secret codes in normal snacks",
  "Treats every beverage like a rare healing potion from a fantasy RPG",
  "Rewinds the last 3 seconds of conversation like a jammed VHS tape",
  "A broken neon sign that buzzes, flickers, and short-circuits mid-sentence",
  "An impatient referee handing out imaginary yellow cards for polite behavior",
  "Acts like the floor is molten lava everywhere except on imaginary stepping stones",
  "A time traveler from 1998 desperately hunting for an Ethernet cable for their LAN party",
  "A dramatic indoor weather radar predicting sudden living-room thunderstorms",
  "A chaotic housecat trapped in a human body knocking cups off every table",
  "Keeps mistaking the party Host for a vending machine stocked with snacks",
  "Compliments everyone's completely invisible hat with deep, tearful sincerity",
  "Speed-runs shaking hands with everybody in the room every ten seconds"
];
const WL_WILD_REASONS = [
  "1,000 points because the points don't matter!",
  "2,500 points for fearless commitment to the bit!",
  "5,000 points — instant standing ovation from the studio band!",
  "750 imaginary points redeemable nowhere!",
  "10,000 points for elite rhyme-scheme bravery!",
  "1,200 points just for keeping a straight face!",
  "3,000 points — the host hit the buzzer twice anyway!",
  "999 points because round numbers are overrated!",
  "4,200 points for world-class imaginary prop acting!",
  "1,500 points — bonus applause for sticking the landing!",
  "2,200 points — the soundboard operator lost it on that one!"
];

function whoselineChordNotes(kind, rootMidi = 55){
  const r = Number.isFinite(rootMidi) ? rootMidi : 55;
  const rName = n => WL_NOTE_NAMES[((n % 12) + 12) % 12];
  /* Warm upright-piano bass register (C2..E3 = 36..52) */
  const bassNote = m => { let x = m; while(x < 36) x += 12; while(x > 52) x -= 12; return x; };
  /* Tight, voice-led right-hand country chop pocket (F3..D5, centered near r + 12) */
  const center = Math.max(60, Math.min(72, r + 12));
  const voice = offs => offs.map(off => {
    let n = r + off;
    while(n < center - 6) n += 12;
    while(n > center + 6) n -= 12;
    return Math.max(48, Math.min(84, n));
  }).sort((a, b) => a - b);

  if(kind === "I7"){
    return {
      chordName:rName(r) + "7",
      bassNotes:[bassNote(r), bassNote(r + 4)], /* Root -> 3rd walking up to IV! */
      chordNotes:voice([0, 4, 10]),
      colorNote:voice([7])[0]
    };
  }
  if(kind === "IV"){
    return {
      chordName:rName(r + 5),
      bassNotes:[bassNote(r + 5), bassNote(r)], /* IV root -> IV 5th */
      chordNotes:voice([5, 9, 0]),
      colorNote:null
    };
  }
  if(kind === "#IVdim7"){
    return {
      chordName:rName(r + 6) + "dim7",
      bassNotes:[bassNote(r + 6), bassNote(r + 6)], /* Chromatic climb IV -> #IV -> V! */
      chordNotes:voice([6, 9, 0]),
      colorNote:voice([3])[0]
    };
  }
  if(kind === "II7"){
    return {
      chordName:rName(r + 2) + "7",
      bassNotes:[bassNote(r + 2), bassNote(r + 9)], /* II root -> II 5th */
      chordNotes:voice([2, 6, 0]),
      colorNote:voice([9])[0]
    };
  }
  if(kind === "V7"){
    return {
      chordName:rName(r + 7) + "7",
      bassNotes:[bassNote(r + 7), bassNote(r + 2)], /* V root -> V 5th (alternating country bass) */
      chordNotes:voice([7, 11, 5]),
      colorNote:voice([2])[0]
    };
  }
  if(kind === "I/5"){
    return {
      chordName:rName(r) + "/" + rName(r + 7),
      bassNotes:[bassNote(r + 7), bassNote(r)], /* Pedal 5th resolving #IVdim7 -> I/5 -> V7 */
      chordNotes:voice([7, 0, 4]),
      colorNote:null
    };
  }
  if(kind === "iii/5"){
    return {
      chordName:rName(r + 4) + "m/" + rName(r + 11),
      bassNotes:[bassNote(r - 1), bassNote(r + 4)], /* Descending G -> F# -> E -> Eb walkdown */
      chordNotes:voice([11, 4, 7]),
      colorNote:null
    };
  }
  if(kind === "vi"){
    return {
      chordName:rName(r + 9) + "m",
      bassNotes:[bassNote(r + 9), bassNote(r + 4)],
      chordNotes:voice([9, 0, 4]),
      colorNote:null
    };
  }
  if(kind === "bVIdim7"){
    return {
      chordName:rName(r + 8) + "dim7",
      bassNotes:[bassNote(r + 8), bassNote(r + 8)],
      chordNotes:voice([8, 11, 2]),
      colorNote:voice([5])[0]
    };
  }
  return {
    chordName:rName(r),
    bassNotes:[bassNote(r), bassNote(r + 7)], /* Root -> 5th boom-chick! */
    chordNotes:voice([7, 0, 4]),
    colorNote:null
  };
}

function whoselineHoedownBar(barIdx, rootMidi = 55, singerCount = 4){
  const idx = Math.max(0, Number(barIdx) | 0);
  const r = Number.isFinite(rootMidi) ? rootMidi : 55;
  const verseBar = idx % 8;
  const spec = WL_HOEDOWN_BARS[verseBar];
  const info = whoselineChordNotes(spec.kind, r);
  const kind2 = spec.kind2 || spec.kind;
  const info2 = kind2 === spec.kind ? info : whoselineChordNotes(kind2, r);
  const lick = WL_HOEDOWN_LICKS[verseBar] || WL_HOEDOWN_LICKS[0];
  const sc = Math.max(1, Number(singerCount) | 0);
  return {
    bar:idx,
    verseBar,
    lineIdx:spec.lineIdx,
    rhyme:spec.rhyme,
    kind:spec.kind,
    kind2,
    chordName:info.chordName,
    chordName2:info2.chordName,
    chordDisplay:spec.kind === kind2 ? info.chordName : info.chordName + " -> " + info2.chordName,
    bassNotes:info.bassNotes,
    chordNotes:info.chordNotes,
    colorNote:info.colorNote,
    bassNotes2:info2.bassNotes,
    chordNotes2:info2.chordNotes,
    colorNote2:info2.colorNote,
    melodyNotes:lick.map(off => r + off),
    melodyNote:r + lick[0],
    lineCue:spec.cue,
    singerIdx:Math.floor(idx / 8) % sc
  };
}

/* Authentic Laura Hall / Linda Taylor country boom-chick verse accompaniment:
   Beats 1 & 3 = alternating upright root/5th bass (walking chromatics on I7 / #IVdim7 / V7);
   Beats 2 & 4 = crisp, tight country piano chop + brushed snare "chick";
   Offbeats stay open & singable with tasteful phrase-end fills instead of 8th-note spam! */
function whoselineStrideStep(barIdx, beatSub, rootMidi = 55, singerCount = 4){
  const bar = whoselineHoedownBar(barIdx, rootMidi, singerCount);
  const sub = ((beatSub | 0) % 8 + 8) % 8;
  const verseVar = Math.floor(Math.max(0, Number(barIdx) | 0) / 8) % 4;
  const clampM = m => Math.max(21, Math.min(108, m | 0));
  const secondHalf = sub >= 4 && bar.kind2 && bar.kind2 !== bar.kind;
  const half = secondHalf
    ? { kind:bar.kind2, chordName:bar.chordName2, bassNotes:bar.bassNotes2, chordNotes:bar.chordNotes2, colorNote:bar.colorNote2 }
    : { kind:bar.kind, chordName:bar.chordName, bassNotes:bar.bassNotes, chordNotes:bar.chordNotes, colorNote:bar.colorNote };

  const bassEvents = [];
  const chordEvents = [];
  const melodyEvents = [];

  if(sub === 0){
    /* Beat 1 BOOM: warm root bass + octave punch on energetic verses */
    const b0 = clampM(half.bassNotes[0]);
    bassEvents.push({ m:b0, v:0.84, d:0.24, delaySec:0, light:true });
    if(verseVar >= 2 && b0 + 12 <= 60){
      bassEvents.push({ m:clampM(b0 + 12), v:0.42, d:0.18, delaySec:0, light:false });
    }
    /* Gentle vocal-pocket guide tone on downbeat (subtle so singers shine) */
    const guide = clampM(bar.melodyNotes[0]);
    melodyEvents.push({ m:guide, v:0.46, d:0.16, delaySec:0, light:true });
  } else if(sub === 2 || sub === 6){
    /* Beats 2 & 4 CHICK: crisp, tight country piano chop + inner low-mid thumb warmth */
    const thumb = clampM(Math.max(45, half.chordNotes[0] - 12));
    bassEvents.push({ m:thumb, v:0.34, d:0.10, delaySec:0, light:false });
    const chopNotes = half.colorNote ? [...half.chordNotes, half.colorNote] : half.chordNotes;
    chopNotes.forEach((cn, idx) => {
      chordEvents.push({
        m:clampM(cn),
        v:Math.max(0.42, (sub === 2 ? 0.68 : 0.64) - idx * 0.035),
        d:0.12,
        delaySec:idx * 0.004,
        light:idx < 3
      });
    });
    /* Verse 2 adds playful honky-tonk upper-octave sparkle on beat 4 */
    if(verseVar === 2 && sub === 6){
      melodyEvents.push({ m:clampM(half.chordNotes[half.chordNotes.length - 1] + 12), v:0.42, d:0.10, delaySec:0.006, light:true });
    }
  } else if(sub === 4){
    /* Beat 3 BOOM: alternating 5th bass (or new chord root on split bars like IV->I, IV->#IVdim7) */
    const b4 = clampM(bar.kind !== bar.kind2 ? half.bassNotes[0] : half.bassNotes[1]);
    bassEvents.push({ m:b4, v:0.80, d:0.22, delaySec:0, light:true });
    if(verseVar === 3 && b4 + 12 <= 60){
      bassEvents.push({ m:clampM(b4 + 12), v:0.38, d:0.16, delaySec:0, light:false });
    }
    const guide3 = clampM(bar.melodyNotes[4]);
    melodyEvents.push({ m:guide3, v:0.44, d:0.15, delaySec:0, light:true });
  } else if(sub === 7){
    /* Tasteful country walking-bass pickups & phrase-end turnaround fills ONLY at phrase ends */
    const rBass = whoselineChordNotes("I", rootMidi).bassNotes[0];
    if(bar.verseBar === 3){
      /* Bar 4 -> Bar 5: D -> E -> F# -> G country walk-up */
      bassEvents.push({ m:clampM(rBass - 1), v:0.60, d:0.12, delaySec:0, light:true });
      melodyEvents.push({ m:clampM(rootMidi + 11), v:0.52, d:0.11, delaySec:0, light:true });
    } else if(bar.verseBar === 4){
      /* Bar 5 -> Bar 6: B -> C lead-in */
      bassEvents.push({ m:clampM(whoselineChordNotes("IV", rootMidi).bassNotes[0] - 1), v:0.58, d:0.12, delaySec:0, light:true });
    } else if(bar.verseBar === 5){
      /* Bar 6 -> Bar 7: C# -> D chromatic push */
      bassEvents.push({ m:clampM(whoselineChordNotes("#IVdim7", rootMidi).bassNotes[0]), v:0.62, d:0.12, delaySec:0, light:true });
      melodyEvents.push({ m:clampM(rootMidi + 18), v:0.54, d:0.11, delaySec:0, light:true });
    } else if(bar.verseBar === 7){
      /* Bar 8 turnaround pickup into next singer or vamp */
      bassEvents.push({ m:clampM(rBass - 1), v:0.64, d:0.12, delaySec:0, light:true });
      melodyEvents.push({ m:clampM(rootMidi + (verseVar === 3 ? 24 : 19)), v:0.68, d:0.14, delaySec:0, light:true });
    } else if(verseVar === 1 && bar.verseBar === 1){
      bassEvents.push({ m:clampM(rBass - 1), v:0.52, d:0.11, delaySec:0, light:false });
      melodyEvents.push({ m:clampM(rootMidi + 14), v:0.48, d:0.11, delaySec:0, light:true });
    }
  } else if(sub === 5 && bar.verseBar === 7){
    /* Classic country turnaround bounce on bar 8 beat 3-and */
    melodyEvents.push({ m:clampM(rootMidi + 16), v:0.56, d:0.12, delaySec:0, light:true });
  } else if(sub === 3 && verseVar === 1 && (bar.verseBar === 1 || bar.verseBar === 5)){
    /* Playful country off-beat anticipation on Verse 2 */
    chordEvents.push({ m:clampM(half.chordNotes[1]), v:0.38, d:0.09, delaySec:0, light:false });
  }

  const drums = (sub === 0 || sub === 4)
    ? [{ kind:"kick", delaySec:0 }]
    : (sub === 2 || sub === 6)
    ? [{ kind:"brush", delaySec:0 }]
    : [{ kind:"shaker", delaySec:0 }];

  return { bar, half, verseVar, bassEvents, chordEvents, melodyEvents, drums };
}

/* Pure generator for recognizable Hoedown Intro (8 steps = 1 pickup bar),
   2-bar Turnaround Vamp between singers (16 steps, iconic D-D-E-D-B-B-A-G hook + walkdown),
   and belted 2-bar "Repeat the Last Line!" Finale Tag (16 steps + big ending sting). */
function whoselineHoedownPhaseStep(phase, stepInPhase, rootMidi = 55){
  const r = Number.isFinite(rootMidi) ? rootMidi : 55;
  const s = Math.max(0, Number(stepInPhase) | 0);
  const clampM = m => Math.max(21, Math.min(108, m | 0));
  const sub = s % 8;
  const bassEvents = [];
  const chordEvents = [];
  const melodyEvents = [];
  let kind = "I", cue = "", badge = "", applause = false, isEnd = false;

  if(phase === "intro"){
    /* 1-bar iconic Hoedown pickup: D5-D5-E5-D5-B4-A4-G4-D4 over I -> V7 */
    kind = s < 4 ? "I" : "V7";
    const info = whoselineChordNotes(kind, r);
    const hook = [19, 19, 21, 19, 16, 14, 12, 19];
    const mNote = clampM(r + hook[s % 8]);
    melodyEvents.push({ m:mNote, v:s === 0 || s === 4 ? 0.84 : 0.74, d:0.15, delaySec:0, light:true });
    if(sub === 0 || sub === 4){
      bassEvents.push({ m:clampM(info.bassNotes[0]), v:0.82, d:0.22, delaySec:0, light:true });
    } else if(sub === 2 || sub === 6){
      info.chordNotes.forEach((cn, i) => chordEvents.push({ m:clampM(cn), v:0.64 - i * 0.04, d:0.12, delaySec:i * 0.004, light:true }));
    }
    badge = "INTRO";
    cue = s < 4 ? "INTRO PICKUP — Catch the beat (1, 2)..." : "GET READY — 3, 4, SING LINE 1!";
    const drums = (sub === 0 || sub === 4) ? [{ kind:"kick", delaySec:0 }] : (sub === 2 || sub === 6) ? [{ kind:"brush", delaySec:0 }] : [{ kind:"shaker", delaySec:0 }];
    return { phase, step:s, beatSub:sub, chordName:info.chordName, chordNotes:info.chordNotes, badge, cue, bassEvents, chordEvents, melodyEvents, drums, applause, isEnd };
  }

  if(phase === "vamp"){
    /* 2-bar upbeat country turnaround between singers with classic Hoedown walkdown:
       Bar 1: G -> Bm/F# (D-D-E-D-B-B-A-G), Bar 2: Em -> D7 (G-B-D-E-D pickup!) */
    const kinds = ["I", "iii/5", "vi", "V7"];
    kind = kinds[Math.floor(s / 4) % 4];
    const info = whoselineChordNotes(kind, r);
    const hook = [19, 19, 21, 19, 16, 16, 14, 12, 12, 16, 19, 21, 19, 16, 14, 19];
    melodyEvents.push({ m:clampM(r + hook[s % 16]), v:sub % 2 === 0 ? 0.78 : 0.66, d:0.15, delaySec:0, light:true });
    if(sub === 0 || sub === 4){
      bassEvents.push({ m:clampM(info.bassNotes[0]), v:0.82, d:0.22, delaySec:0, light:true });
    } else if(sub === 2 || sub === 6){
      info.chordNotes.forEach((cn, i) => chordEvents.push({ m:clampM(cn), v:0.64 - i * 0.04, d:0.12, delaySec:i * 0.004, light:true }));
    }
    badge = s < 8 ? "VAMP 1/2" : "VAMP 2/2";
    cue = s < 8 ? "NICE ONE! Pass the mic — next singer step up!" : "NEXT SINGER GET READY — 3, 4, GO!";
    const drums = (sub === 0 || sub === 4) ? [{ kind:"kick", delaySec:0 }] : (sub === 2 || sub === 6) ? [{ kind:"brush", delaySec:0 }] : [{ kind:"shaker", delaySec:0 }];
    return { phase, step:s, beatSub:sub, chordName:info.chordName, chordNotes:info.chordNotes, badge, cue, bassEvents, chordEvents, melodyEvents, drums, applause, isEnd };
  }

  /* "finale": Classic belted "Repeat the Last Line!" 2-bar Hoedown Tag!
     Bar 1 (0..7): IV -> #IVdim7  ("EVERYBODY REPEAT THE LAST LINE!")
     Bar 2 (8..15): I/5 -> V7 -> BIG G MAJOR ENDING STING on step 12 + applause! */
  kind = s < 4 ? "IV" : s < 8 ? "#IVdim7" : s < 10 ? "I/5" : s < 12 ? "V7" : "I";
  const info = whoselineChordNotes(kind, r);
  badge = "FINALE!";
  cue = s < 8
    ? "EVERYBODY SING THE LAST LINE ONE MORE TIME!!"
    : s < 12
    ? "BELT THE BIG FINISH — HOLD IT..."
    : "AND THAT'S THE HOEDOWN!! (TAKE A BOW!)";

  if(s < 12){
    if(s === 0 || s === 4 || s === 8 || s === 10){
      bassEvents.push({ m:clampM(info.bassNotes[0]), v:0.88, d:0.24, delaySec:0, light:true });
      info.chordNotes.forEach((cn, i) => chordEvents.push({ m:clampM(cn), v:0.74 - i * 0.04, d:0.18, delaySec:i * 0.005, light:true }));
    } else if(s === 2 || s === 6 || s === 9 || s === 11){
      info.chordNotes.forEach((cn, i) => chordEvents.push({ m:clampM(cn), v:0.70 - i * 0.04, d:0.14, delaySec:i * 0.005, light:true }));
    }
    const finMel = [21, 21, 19, 17, 21, 19, 18, 21, 19, 16, 14, 19];
    if(finMel[s] !== undefined){
      melodyEvents.push({ m:clampM(r + finMel[s]), v:0.84, d:0.17, delaySec:0, light:true });
    }
  } else if(s === 12){
    /* THE BIG HOEDOWN FINAL CRASH! */
    const b0 = clampM(info.bassNotes[0]);
    bassEvents.push({ m:b0, v:0.94, d:0.95, delaySec:0, light:true });
    [r + 12, r + 16, r + 19, r + 24].forEach((cn, i) => {
      chordEvents.push({ m:clampM(cn), v:0.90 - i * 0.03, d:0.95, delaySec:i * 0.008, light:true });
    });
    applause = true;
    isEnd = true;
  }
  const drums = s === 12
    ? [{ kind:"kick", delaySec:0 }, { kind:"applause", delaySec:0.06 }]
    : (sub === 0 || sub === 4) ? [{ kind:"kick", delaySec:0 }]
    : (sub === 2 || sub === 6) ? [{ kind:"brush", delaySec:0 }]
    : [{ kind:"shaker", delaySec:0 }];
  return { phase:"finale", step:s, beatSub:sub, chordName:info.chordName, chordNotes:info.chordNotes, badge, cue, bassEvents, chordEvents, melodyEvents, drums, applause, isEnd };
}

function whoselineSortMidiItems(items){
  const list = Array.isArray(items) ? items.filter(it => it && typeof it === "object") : [];
  const isHoedown = it => it.tag === "hoedown" || /hoedown/i.test(String(it.name || "") + " " + String(it.title || ""));
  return list.slice().sort((a, b) => {
    const ah = isHoedown(a) ? 0 : 1;
    const bh = isHoedown(b) ? 0 : 1;
    if(ah !== bh) return ah - bh;
    const ad = Number(a.addedAt) || 0;
    const bd = Number(b.addedAt) || 0;
    if(ad !== bd) return bd - ad;
    return String(a.name || "").localeCompare(String(b.name || ""));
  });
}

function whoselineMidiBeatState(posSec, bpm, singerCount = 4){
  const safePos = Math.max(0, Number(posSec) || 0);
  const safeBpm = Math.max(40, Math.min(300, Number(bpm) || WL_HOEDOWN_DEFAULT_BPM));
  const stepSec = 60 / safeBpm / 2;
  const totalSteps = Math.max(0, Math.floor(safePos / stepSec));
  const barIdx = Math.floor(totalSteps / 8);
  const verseBar = barIdx % 8;
  const beatSub = totalSteps % 8;
  const sc = Math.max(1, Number(singerCount) | 0);
  const singerIdx = Math.floor(barIdx / 8) % sc;
  return { barIdx, verseBar, beatSub, singerIdx };
}

function whoselinePickPrompt(pool, seenSet){
  if(!Array.isArray(pool) || !pool.length) return "";
  const seen = seenSet instanceof Set ? seenSet : new Set();
  if(seen.size >= pool.length) seen.clear();
  const avail = pool.filter(p => !seen.has(p));
  const pick = avail[Math.floor(Math.random() * avail.length)] || pool[0];
  seen.add(pick);
  return pick;
}

function whoselineWeirdCast(players){
  const cast = Array.isArray(players) && players.length ? players : WL_DEFAULT_CAST;
  const pickOne = arr => arr[Math.floor(Math.random() * arr.length)] || "";
  const roles = [
    { role:"Anchor",    quirk:"Plays it completely straight while trying not to crack up" },
    { role:"Co-Anchor", quirk:pickOne(WL_NEWS_COHOST_QUIRKS) },
    { role:"Sports",    quirk:pickOne(WL_NEWS_SPORTS_QUIRKS) },
    { role:"Weather",   quirk:pickOne(WL_NEWS_WEATHER_QUIRKS) }
  ];
  return roles.map((item, i) => ({
    role:item.role,
    player:cast[i % cast.length],
    quirk:item.quirk
  }));
}

function whoselineAwardPoints(scores, player, delta){
  if(!scores || typeof scores !== "object" || !player) return 0;
  const cur = Number.isFinite(Number(scores[player])) ? Number(scores[player]) : 0;
  const d = Number.isFinite(Number(delta)) ? Math.round(delta) : 0;
  scores[player] = cur + d;
  return scores[player];
}

function whoselineAddSuggestion(hat, text, author){
  if(!Array.isArray(hat)) return false;
  const clean = String(text ?? "").replace(/[\x00-\x1f\x7f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 100);
  if(!clean) return false;
  const who = String(author ?? "Audience").replace(/[\x00-\x1f\x7f]/g, " ").trim().slice(0, 24) || "Audience";
  hat.unshift({ text:clean, author:who, phone:who !== "Host" && who !== "Stage" });
  if(hat.length > 60) hat.length = 60;
  return true;
}

function wlNote(midiNote, vel = 0.85, dur = 0.35, patch = 0, whenSec = 0){
  const m = Math.max(21, Math.min(108, midiNote | 0));
  const d = Math.max(0.05, Number(dur) || 0.35);
  const off = Number(whenSec) > 0 ? Number(whenSec) : 0;
  if(typeof midiVoice === "function"){
    const when = off > 0 && ac ? ac.currentTime + off : 0;
    midiVoice(m, vel, d, patch | 0, false, when);
  } else {
    partyTone(m, off, d, patch === 2 ? "sawtooth" : patch === 3 ? "square" : "triangle", Math.max(0.02, vel * 0.055));
  }
}

function wlDrum(kind, whenSec = 0){
  const mv = typeof masterVolScale === "function" ? masterVolScale() : 0.7;
  if(mv <= 0.001) return;
  initAudio();
  if(!ac) return;
  const t = ac.currentTime + Math.max(0.005, Number(whenSec) || 0);
  if(kind === "kick"){
    /* Warm acoustic upright-thump kick (not boomy EDM) */
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = "sine"; o.frequency.setValueAtTime(118, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.09);
    g.gain.setValueAtTime(0.11 * mv, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    o.connect(g); g.connect(ac.destination); if(synthBus) g.connect(synthBus);
    o.start(t); o.stop(t + 0.14);
  } else if(kind === "brush"){
    /* Crisp country snare-brush / acoustic guitar "chick" on beats 2 & 4 */
    if(typeof noiseBuf !== "undefined" && noiseBuf){
      const s = ac.createBufferSource(); s.buffer = noiseBuf;
      const f = ac.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 3400; f.Q.value = 1.4;
      const g = ac.createGain();
      g.gain.setValueAtTime(0.052 * mv, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.068);
      s.connect(f); f.connect(g); g.connect(ac.destination); if(synthBus) g.connect(synthBus);
      s.start(t, Math.random() * 0.4); s.stop(t + 0.08);
    }
  } else if(kind === "shaker" || kind === "hat"){
    /* Subtle brushed air on offbeats so rhythm breathes cleanly */
    if(typeof noiseBuf !== "undefined" && noiseBuf){
      const s = ac.createBufferSource(); s.buffer = noiseBuf;
      const f = ac.createBiquadFilter(); f.type = "highpass"; f.frequency.value = 6800;
      const g = ac.createGain();
      g.gain.setValueAtTime((kind === "shaker" ? 0.014 : 0.024) * mv, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.028);
      s.connect(f); f.connect(g); g.connect(ac.destination); if(synthBus) g.connect(synthBus);
      s.start(t, Math.random() * 0.4); s.stop(t + 0.04);
    }
  } else if(typeof noiseBuf !== "undefined" && noiseBuf){
    const s = ac.createBufferSource(); s.buffer = noiseBuf;
    const f = ac.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = kind === "applause" ? 1350 : 2300; f.Q.value = kind === "applause" ? 0.55 : 1.1;
    const g = ac.createGain();
    const d = kind === "applause" ? 0.78 : 0.09;
    g.gain.setValueAtTime((kind === "applause" ? 0.002 : 0.08) * mv, t);
    if(kind === "applause"){ g.gain.linearRampToValueAtTime(0.11 * mv, t + 0.18); g.gain.exponentialRampToValueAtTime(0.001, t + d); }
    else { g.gain.exponentialRampToValueAtTime(0.001, t + d); }
    s.connect(f); f.connect(g); g.connect(ac.destination); if(synthBus) g.connect(synthBus);
    s.start(t, Math.random() * 0.4); s.stop(t + d + 0.04);
  } else {
    partyTone(kind === "clap" ? 72 : 42, Number(whenSec) || 0, 0.07, "square", 0.03);
  }
}

function wlPlaySfx(kind){
  const mv = typeof masterVolScale === "function" ? masterVolScale() : 0.7;
  if(mv > 0.001) initAudio();
  const reactWl = (k, s, lbl) => { if(typeof mugenReact === "function") mugenReact(k, { slot:s, label:lbl }); };
  if(kind === "buzzer"){
    reactWl("taunt", 1, "BZZZT!");
    if(mv > 0.001 && ac){
      const t = ac.currentTime + 0.005;
      for(const f of [108, 114, 162]){
        const o = ac.createOscillator(), fl = ac.createBiquadFilter(), g = ac.createGain();
        o.type = "sawtooth"; o.frequency.setValueAtTime(f, t);
        fl.type = "lowpass"; fl.frequency.value = 1400;
        g.gain.setValueAtTime(0.085 * mv, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.52);
        o.connect(fl); fl.connect(g); g.connect(ac.destination); if(synthBus) g.connect(synthBus);
        o.start(t); o.stop(t + 0.55);
      }
    }
    return "BUZZ!!";
  }
  if(kind === "rimshot"){
    reactWl("hype", "both", "BA-DUM-TSS!");
    if(mv > 0.001){
      wlDrum("kick");
      setTimeout(() => wlDrum("clap"), 75);
      setTimeout(() => { wlDrum("clap"); partyTone(84, 0, 0.25, "triangle", 0.045); }, 175);
    }
    return "Ba-dum-tsss!";
  }
  if(kind === "sad"){
    reactWl("taunt", 1, "BZZZT!");
    if(mv > 0.001) [[58, 0, .28], [57, .3, .28], [56, .6, .28], [55, .9, .65]].forEach(([m, d, len]) => partyTone(m, d, len, "sawtooth", 0.055));
    return "Wah-wah-wah-waaaah...";
  }
  if(kind === "sting"){
    reactWl("clash", "both", "DRAMA!");
    if(mv > 0.001) [[60, 0, .14], [64, .11, .14], [67, .22, .14], [72, .34, .45]].forEach(([m, d, len]) => partyTone(m, d, len, "triangle", 0.065));
    return "Hoedown Sting!";
  }
  if(kind === "applause"){
    reactWl("hype", "both", "APPLAUSE!");
    if(mv > 0.001){
      wlDrum("applause");
      setTimeout(() => wlDrum("applause"), 190);
    }
    return "STUDIO APPLAUSE!";
  }
  if(kind === "doorbell"){
    if(mv > 0.001){
      partyTone(76, 0, .26, "sine", 0.07);
      partyTone(72, .22, .45, "sine", 0.07);
    }
    return "Ding-Dong! Party guest!";
  }
  if(kind === "scratch"){
    if(mv > 0.001 && ac){
      const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + 0.005;
      o.type = "sawtooth"; o.frequency.setValueAtTime(640, t); o.frequency.exponentialRampToValueAtTime(140, t + 0.14); o.frequency.exponentialRampToValueAtTime(420, t + 0.24);
      g.gain.setValueAtTime(0.08 * mv, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.27);
      o.connect(g); g.connect(ac.destination); if(synthBus) g.connect(synthBus);
      o.start(t); o.stop(t + 0.3);
    }
    return "Record scratch!";
  }
  if(kind === "drama"){
    reactWl("clash", "both", "DRAMA!");
    if(mv > 0.001) [[63, 0, .14], [63, .17, .14], [63, .34, .14], [60, .52, .65]].forEach(([m, d, len]) => partyTone(m, d, len, "sawtooth", 0.06));
    return "Dun-dun-duuun!";
  }
  return "";
}

const WL_DAYCAREY_QUIPS = [
  "Welcome to It's Day's Line Anyway! Where everything's made up & the points don't matter — grab the mic on the couch or in Discord!",
  "That's right, the points don't matter — they're just like a 'Skip Intro' button during a Hoedown!",
  "Points don't matter — just like agreeing in Discord voice chat on what game to play next!",
  "1,000 points! That's right, the points don't matter — just like Twitch channel points!",
  "The points are just like reading the Terms of Service — completely meaningless, yet here we are!",
  "Grab the mic and act it out loud — nobody's judging, and DayCarey's buzzer is ready!",
  "The points are just like a free trial reminder you swear you'll cancel on time — they don't matter!",
  "Take it away on the piano — let's do a HOEDOWN! (Nobody tell the cast...)"
];

function wlDayCareySvg(){
  return `<svg class="wl_dc_svg" viewBox="0 0 88 88" width="60" height="60" aria-hidden="true">
    <defs>
      <linearGradient id="wlDcBg" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#3b2266"/><stop offset="100%" stop-color="#15102a"/>
      </linearGradient>
      <linearGradient id="wlDcDesk" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#8b4d25"/><stop offset="100%" stop-color="#4e2710"/>
      </linearGradient>
    </defs>
    <rect x="2" y="2" width="84" height="84" rx="14" fill="url(#wlDcBg)" stroke="#ffd166" stroke-width="2.2"/>
    <!-- Classic late-90s broad suit shoulders & tie -->
    <path d="M16 74 C18 57, 29 53, 44 53 C59 53, 70 57, 72 74 Z" fill="#232c47"/>
    <polygon points="36,53 44,67 52,53" fill="#f8fafc"/>
    <polygon points="41,54 47,54 46,66 44,69 42,66" fill="#ff3e5e"/>
    <!-- Ears & Head -->
    <circle cx="26" cy="37" r="4.8" fill="#f3c19d"/>
    <circle cx="62" cy="37" r="4.8" fill="#f3c19d"/>
    <ellipse cx="44" cy="36" rx="18" ry="19.5" fill="#f7caaa"/>
    <!-- Classic 90s buzzcut hair -->
    <path d="M26.5 31 C27 18, 35 14, 44 14 C53 14, 61 18, 61.5 31 C58 23, 52 20, 44 20 C36 20, 30 23, 26.5 31 Z" fill="#5e432b"/>
    <path d="M29 22 C35 16.5, 53 16.5, 59 22" fill="none" stroke="#7d5c3e" stroke-width="2.2" stroke-linecap="round"/>
    <!-- Iconic thick black horn-rimmed glasses -->
    <rect x="27.5" y="28.5" width="14.5" height="11" rx="2.6" fill="#ffffff" stroke="#111318" stroke-width="2.9"/>
    <rect x="46" y="28.5" width="14.5" height="11" rx="2.6" fill="#ffffff" stroke="#111318" stroke-width="2.9"/>
    <line x1="42" y1="33.5" x2="46" y2="33.5" stroke="#111318" stroke-width="2.8"/>
    <line x1="25.5" y1="32.5" x2="28" y2="32.5" stroke="#111318" stroke-width="2.2"/>
    <line x1="60" y1="32.5" x2="62.5" y2="32.5" stroke="#111318" stroke-width="2.2"/>
    <!-- Expressive eyes & cheeky smile -->
    <circle cx="35.2" cy="34" r="2.2" fill="#151926"/>
    <circle cx="53.2" cy="34" r="2.2" fill="#151926"/>
    <circle cx="36" cy="33.2" r="0.8" fill="#fff"/>
    <circle cx="54" cy="33.2" r="0.8" fill="#fff"/>
    <path d="M42.5 38 Q44 41.5 46 39.5" fill="none" stroke="#c98d68" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M35.5 44.5 Q44 51.5 52.5 44.5" fill="#fff" stroke="#472219" stroke-width="1.8" stroke-linecap="round"/>
    <!-- Iconic Host Desk + Red Buzzer + DAYCAREY nameplate -->
    <rect x="7" y="67" width="74" height="16" rx="3" fill="url(#wlDcDesk)" stroke="#d99b52" stroke-width="1.4"/>
    <ellipse cx="67" cy="67" rx="6.5" ry="3.2" fill="#ff334b" stroke="#ffd1d6" stroke-width="1.1" class="wl_dc_buz"/>
    <rect x="19" y="71.5" width="40" height="8.5" rx="2" fill="#121728" stroke="#ffd166" stroke-width="1"/>
    <text x="39" y="78" text-anchor="middle" font-family="Consolas,monospace" font-size="6.4" font-weight="bold" fill="#ffd166">DAYCAREY</text>
  </svg>`;
}

function whoselineOpen(initialTab = "hoedown", opts = {}){
  resetBonusCleanup(null);
  if(typeof eggFound === "function") eggFound("SRCH:whoseline");

  const cast = discordCallModeGet() ? discordSquadLoad() : [...WL_DEFAULT_CAST];
  const scores = {};
  cast.forEach(n => { scores[n] = 1000; });
  const seenTopics = new Set();
  const seenHat = new Set();
  const seenScenes = new Set();
  const seenHeadlines = new Set();
  const hatQueue = [];

  let closed = false;
  const st = {
    tab:["hoedown", "hat", "news", "questions", "quirks"].includes(initialTab) ? initialTab : "hoedown",
    selPlayer:cast[0],
    playing:false,
    pianoMode:"auto", /* auto | hero | real */
    bpm:WL_HOEDOWN_DEFAULT_BPM,
    keyIdx:0,
    patch:2, /* Honky-Tonk Hoedown upright default */
    barIdx:0,
    stepIdx:0,
    lastBeat:-1,
    phase:"verse", /* intro | verse | vamp | finale */
    phaseStep:0,
    nextTickMs:0,
    timer:0,
    hatTimer:0,
    hatSecs:0,
    hatSource:"",
    heroStep:0,
    qStrikes:0,
    qPair:[0, 1],
    qScene:whoselinePickPrompt(WL_QUESTIONS_SCENES, seenScenes),
    newsHeadline:whoselinePickPrompt(WL_NEWS_HEADLINES, seenHeadlines),
    newsCast:whoselineWeirdCast(cast),
    newsHidden:false,
    newsPeeks:new Set(),
    newsSeg:0,
    quirksHost:cast[0],
    quirksList:[],
    quirksHidden:true,
    quirksPeeks:new Set(),
    topic:whoselinePickPrompt(WL_HOEDOWN_TOPICS, seenTopics),
    hatPrompt:whoselinePickPrompt(WL_HAT_PROMPTS, seenHat),
    hostOn:false,
    litTimers:new Set(),
    setupOpen:false,
    sfxOpen:false,
    musicOpen:false,
    hatQueueOpen:false,
    musicSource:"builtin",
    midiLoaded:null,
    midiLoop:true,
    midiPlaying:false,
    midiHudTimer:0,
    midiReqTok:0,
    midiItems:[],
    midiStatus:"",
    quipIdx:0,
    msg:WL_DAYCAREY_QUIPS[0]
  };

  const rollPartyQuirks = () => {
    const pool = [...WL_PARTY_QUIRKS].sort(() => Math.random() - .5);
    if(!cast.includes(st.quirksHost)) st.quirksHost = cast[0] || "You";
    const guests = cast.filter(n => n !== st.quirksHost);
    const use = guests.length ? guests : cast.slice(1);
    st.quirksPeeks = new Set();
    st.quirksList = use.slice(0, 3).map((p, i) => ({
      player:p,
      quirk:pool[i % pool.length],
      entered:false,
      guessed:false
    }));
  };
  rollPartyQuirks();

  const isPhone = !!document.body?.classList?.contains("phone") || (typeof innerWidth === "number" && innerWidth <= 600);
  const canFullStage = typeof vpSetStage === "function" && typeof vpToTimeline === "function" && typeof vpParseSheet === "function" && typeof VP_SHEETS !== "undefined";
  $("#setup .h").textContent = "IT'S DAY'S LINE ANYWAY! — Living-Room Improv + Piano Hoedown";
  $("#setupBody").innerHTML = `<div id="wl_wrap" data-pg-capture="1" data-discord-on="${discordVoice.on ? "1" : "0"}">
    <div class="wl_desk">
      <button type="button" id="wl_dc_btn" class="wl_dc_btn" title="Tap DayCarey for a 'Points Don't Matter' quip!">${wlDayCareySvg()}</button>
      <div class="wl_desk_copy">
        <div class="wl_desk_eyebrow"><b>DAYCAREY</b><span class="wl_desk_tag">HOST DESK · TAP FOR QUIP</span></div>
        <div id="wl_msg" class="wl_msg"></div>
      </div>
    </div>
    <div class="wl_top">
      <div id="wl_cast" class="wl_cast"></div>
      <div class="phbar wl_util_bar">
        <button type="button" id="wl_buzz" class="wl_buzz">BUZZER [B]</button>
        <button type="button" id="wl_discord_btn" class="dv_tog_btn${discordVoice.on ? " on" : ""}" aria-pressed="${discordVoice.on ? "true" : "false"}" title="Toggle live Discord Voice &amp; Spotlight Overlay">Discord</button>
        <button type="button" id="wl_sfx_tog" class="wl_drawer_tog" aria-expanded="false">FX v</button>
        <button type="button" id="wl_setup_tog" class="wl_drawer_tog" aria-expanded="false">Setup v</button>
        <button type="button" id="wl_stage_btn" class="pg_stage_btn" title="Toggle Game Show Stage (Shift+F during Piano Hoedown)">${isPhone ? "Stage Mode" : "Stage Mode [F]"}</button>
      </div>
    </div>
    <div id="wl_sfx_drawer" class="wl_drawer" hidden>
      <div class="wl_drawer_hd">STUDIO COMEDY SOUNDBOARD — Tap anytime during a scene!</div>
      <div class="wl_sfx">
        <button type="button" data-sfx="buzzer" class="wl_buzz">Host Buzzer</button>
        <button type="button" data-sfx="rimshot">Rimshot</button>
        <button type="button" data-sfx="applause">Applause</button>
        <button type="button" data-sfx="doorbell">Doorbell</button>
        <button type="button" data-sfx="sad">Sad Trombone</button>
        <button type="button" data-sfx="sting">Hoedown Sting</button>
        <button type="button" data-sfx="scratch">Record Scratch</button>
        <button type="button" data-sfx="drama">Dun-Dun-Dun!</button>
      </div>
    </div>
    <div id="wl_setup_drawer" class="wl_drawer" hidden>
      <div class="wl_drawer_row">
        <span id="wl_sel_lbl" class="wl_sel_lbl"></span>
        <button type="button" id="wl_pts_1k">+1,000 Pts</button>
        <button type="button" id="wl_pts_wild">Wild Pts!</button>
        <button type="button" id="wl_host">Discord / Phone Room</button>
        <button type="button" id="wl_twitch" class="pg_tw_quiet">Twitch Show</button>
      </div>
      <div class="wl_drawer_row wl_cast_edit_row">
        <input id="wl_cast_in" placeholder="Add or rename selected player..." maxlength="20" autocomplete="off">
        <button type="button" id="wl_rename_p">Rename Selected</button>
        <button type="button" id="wl_add_p">+ Cast</button>
        <button type="button" id="wl_rem_p">Remove Selected</button>
      </div>
    </div>
    <div class="wl_tabs" role="tablist" aria-label="Day's Line improv games">
      <button type="button" role="tab" data-wltab="hoedown">Piano Hoedown</button>
      <button type="button" role="tab" data-wltab="hat">Scenes From a Hat</button>
      <button type="button" role="tab" data-wltab="news">Weird Newscasters</button>
      <button type="button" role="tab" data-wltab="questions">Questions Only</button>
      <button type="button" role="tab" data-wltab="quirks">Party Quirks</button>
    </div>
    <div id="wl_stage" class="wl_stage"></div>
  </div>
  <div id="pg_host_root" data-pg-host-only="1">
    <div id="pg_box" class="pg_box" hidden>
      <canvas id="pg_qr" class="pg_qr pg_qr_sm" width="110" height="110"></canvas>
      <div class="pg_meta">
        <div id="pg_pin" class="pg_pin"></div>
        <div id="pg_url" class="pg_url"></div>
        <div id="pg_players" class="pg_players">Audience phones can drop Hat topics &amp; Buzz In live!</div>
      </div>
    </div>
  </div>
  <div class="phbar pg_modal_foot" style="margin-top:8px"><button type="button" id="cl">Close Day's Line</button></div>`;

  const msgEl = $("#wl_msg"), stageEl = $("#wl_stage"), castEl = $("#wl_cast");
  const pulseDesk = () => {
    const btn = $("#wl_dc_btn");
    if(!btn || !btn.classList) return;
    btn.classList.remove("pop");
    void btn.offsetWidth;
    btn.classList.add("pop");
  };
  const setMsg = s => { st.msg = s; if(msgEl) msgEl.textContent = s; };

  const curKey = () => WL_HOEDOWN_KEYS[st.keyIdx] || WL_HOEDOWN_KEYS[0];
  const curBar = () => whoselineHoedownBar(st.barIdx, curKey().root, cast.length);
  const nextSingerName = () => {
    if(cast.length <= 1) return cast[0] || "You";
    const curIdx = curBar().singerIdx;
    return cast[(curIdx + 1) % cast.length] || cast[0];
  };

  const setSetupOpen = on => {
    st.setupOpen = !!on;
    const dr = $("#wl_setup_drawer"), tg = $("#wl_setup_tog");
    if(dr) dr.hidden = !st.setupOpen;
    if(tg){
      tg.classList?.toggle?.("on", st.setupOpen);
      tg.setAttribute?.("aria-expanded", st.setupOpen ? "true" : "false");
      tg.textContent = st.setupOpen ? "Setup ^" : "Setup v";
    }
  };

  const setSfxOpen = on => {
    st.sfxOpen = !!on;
    const dr = $("#wl_sfx_drawer"), tg = $("#wl_sfx_tog");
    if(dr) dr.hidden = !st.sfxOpen;
    if(tg){
      tg.classList?.toggle?.("on", st.sfxOpen);
      tg.setAttribute?.("aria-expanded", st.sfxOpen ? "true" : "false");
      tg.textContent = st.sfxOpen ? "FX ^" : "FX v";
    }
  };

  const syncMusicPill = () => {
    const pill = $("#wl_music_pill");
    if(!pill) return;
    if(st.musicSource !== "builtin" && st.midiLoaded){
      pill.textContent = `MIDI: ${st.midiLoaded.name} (${st.bpm} BPM)`;
      pill.title = st.midiLoaded.name;
    }else{
      pill.textContent = `${curKey().name} Maj Country (${st.bpm} BPM)`;
      pill.title = "Authentic Laura Hall country boom-chick Hoedown";
    }
  };

  const syncMidiSelect = () => {
    const sel = $("#wl_music_src"), delBtn = $("#wl_midi_del"), statEl = $("#wl_midi_stat");
    if(sel){
      sel.replaceChildren();
      const baseOpt = document.createElement("option");
      baseOpt.value = "builtin";
      baseOpt.textContent = "Authentic Country Hoedown (Built-in)";
      sel.append(baseOpt);
      const sorted = whoselineSortMidiItems(st.midiItems);
      const validIds = new Set();
      for(const it of sorted){
        validIds.add("midilib:" + it.id);
        const opt = document.createElement("option");
        opt.value = "midilib:" + it.id;
        const prefix = it.tag === "hoedown" ? "[Hoedown] " : "";
        opt.textContent = `${prefix}${it.name} (${it.bpm} BPM)`;
        sel.append(opt);
      }
      if(st.musicSource !== "builtin" && !validIds.has(st.musicSource)){
        if(st.midiLoaded && st.musicSource === "midilib:" + st.midiLoaded.id){
          const opt = document.createElement("option");
          opt.value = st.musicSource;
          opt.textContent = `${st.midiLoaded.name} (${st.bpm} BPM)`;
          sel.append(opt);
        }else{
          st.musicSource = "builtin";
          st.midiLoaded = null;
        }
      }
      sel.value = st.musicSource;
    }
    if(delBtn) delBtn.disabled = st.musicSource === "builtin";
    if(statEl){
      if(st.midiStatus){
        statEl.textContent = st.midiStatus;
      }else if(st.musicSource !== "builtin" && st.midiLoaded){
        statEl.textContent = `Active MIDI: ${st.midiLoaded.name} (${st.midiLoaded.parsed?.notes?.length || 0} notes, shared Library)`;
      }else{
        statEl.textContent = `Built-in Country Hoedown (Intro + 4-Verse Comping + Turnaround + Finale) · ${st.midiItems.length} in MIDI Library`;
      }
    }
    syncMusicPill();
  };

  const setMusicOpen = on => {
    st.musicOpen = !!on;
    const dr = $("#wl_music_drawer"), tg = $("#wl_music_tog");
    if(dr) dr.hidden = !st.musicOpen;
    if(tg){
      tg.classList?.toggle?.("on", st.musicOpen);
      tg.setAttribute?.("aria-expanded", st.musicOpen ? "true" : "false");
      tg.textContent = st.musicOpen ? "Hide Piano ^" : "Piano & Key v";
    }
  };

  const syncPhones = async (promptText, phase = "open") => {
    if(!partyHost.room) return;
    await partyHostPush({
      game:"whoseline",
      round:st.barIdx + 1,
      phase,
      prompt:String(promptText || "").slice(0, 190),
      choices:[],
      scores:{ ...scores },
      reveal:""
    });
  };

  const renderCast = () => {
    if(!cast.includes(st.selPlayer)) st.selPlayer = cast[0] || "You";
    if(castEl){
      castEl.replaceChildren();
      const activeSinger = st.tab === "hoedown"
        ? (st.phase === "vamp" ? nextSingerName() : (cast[curBar().singerIdx] || cast[0]))
        : st.tab === "quirks" ? st.quirksHost : "";
      cast.forEach(name => {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.dataset.cast = name;
        chip.className = "wl_chip" + (st.selPlayer === name ? " on" : "") + (activeSinger === name ? " singing" : "");
        const nm = document.createElement("span"); nm.textContent = name;
        const sc = document.createElement("b"); sc.textContent = " " + Number(scores[name] || 0).toLocaleString();
        chip.append(nm, sc);
        chip.onclick = () => {
          st.selPlayer = name;
          renderCast();
          const ci = $("#wl_cast_in");
          if(ci && st.setupOpen) ci.placeholder = `Rename "${name}" or type new cast member...`;
        };
        castEl.append(chip);
      });
    }
    const selLbl = $("#wl_sel_lbl");
    if(selLbl) selLbl.textContent = `Selected: ${st.selPlayer} (${Number(scores[st.selPlayer] || 0).toLocaleString()} pts)`;
    const remBtn = $("#wl_rem_p");
    if(remBtn) remBtn.disabled = cast.length <= 2;
  };

  const clearLit = () => {
    for(const t of st.litTimers) clearTimeout(t);
    st.litTimers.clear();
    document.querySelectorAll("#wl_keys .vp_k.on").forEach(el => el.classList.remove("on"));
  };

  const lightKey = (m, ms = 220) => {
    const el = document.querySelector(`#wl_keys .vp_k[data-m="${m}"]`);
    if(!el) return;
    el.classList.add("on");
    const tid = setTimeout(() => { st.litTimers.delete(tid); el.classList.remove("on"); }, ms);
    st.litTimers.add(tid);
  };

  const curHalf = (bar, beatSub = 0) => {
    const second = (beatSub | 0) >= 4 && bar.kind2 && bar.kind2 !== bar.kind;
    return second
      ? { kind:bar.kind2, chordName:bar.chordName2, bassNotes:bar.bassNotes2, chordNotes:bar.chordNotes2 }
      : { kind:bar.kind, chordName:bar.chordName, bassNotes:bar.bassNotes, chordNotes:bar.chordNotes };
  };

  const syncTargets = () => {
    const deck = $("#wl_keys");
    if(!deck) return;
    deck.querySelectorAll(".vp_k.target").forEach(el => el.classList.remove("target"));
    const bar = curBar();
    const activeBeat = (st.playing || st.pianoMode === "hero") ? st.lastBeat : -1;
    const half = curHalf(bar, activeBeat >= 0 ? activeBeat : 0);
    if(st.pianoMode === "real" && st.musicSource === "builtin"){
      half.chordNotes.forEach(m => {
        const el = deck.querySelector(`.vp_k[data-m="${m}"]`);
        if(el) el.classList.add("target");
      });
    }
    const hintEl = $("#wl_chord_hint");
    if(hintEl){
      if(st.musicSource !== "builtin" && st.midiLoaded){
        hintEl.textContent = `MIDI Track: ${st.midiLoaded.name} (${st.bpm} BPM · jam over keys anytime!)`;
      }else{
        const keyLetters = half.chordNotes.map(m => WL_VP_KEYS[m - 36] || "?").join(" ");
        hintEl.textContent = st.pianoMode === "auto"
          ? `Auto-Band playing ${half.chordName} country boom-chick (tap keys anytime to jam!)`
          : st.pianoMode === "hero"
          ? `Hit [Space] or ANY piano key -> plays crisp ${half.chordName} Hoedown riff!`
          : `Chord Guide -> Play ${half.chordName} keys [${keyLetters}] or tap GOLD keys`;
      }
    }
    for(const k of ["I", "IV", "II7", "V7"]){
      const sb = document.querySelector(`.wl_stomp_row button[data-stomp="${k}"]`);
      if(sb) sb.textContent = `${whoselineChordNotes(k, curKey().root).chordName} (${k})`;
    }
  };

  const hitPianoNote = (midiNote, fromUser) => {
    if(st.tab === "hoedown" && st.pianoMode === "hero" && fromUser){
      st.phase = "verse";
      if(st.heroStep > 0 && st.heroStep % 8 === 0) st.barIdx++;
      const bar = curBar();
      const beatSub = st.heroStep % 8;
      const half = curHalf(bar, beatSub);
      const mel = bar.melodyNotes[beatSub % bar.melodyNotes.length];
      if(beatSub === 0 || beatSub === 4){
        const bass = beatSub === 0 ? half.bassNotes[0] : (bar.kind !== bar.kind2 ? half.bassNotes[0] : half.bassNotes[1]);
        wlNote(bass, 0.80, 0.24, st.patch);
        lightKey(bass, 210);
      } else if(beatSub === 2 || beatSub === 6){
        half.chordNotes.forEach(cn => { wlNote(cn, 0.70, 0.16, st.patch); lightKey(cn, 210); });
      }
      wlNote(mel, 0.86, 0.26, st.patch);
      lightKey(mel, 240);
      st.lastBeat = beatSub;
      st.heroStep++;
      updateHoedownHud(); syncTargets();
      return;
    }
    wlNote(midiNote, 0.85, 0.42, st.patch);
    lightKey(midiNote, 240);
  };

  const buildDeck37 = host => {
    if(!host) return;
    host.textContent = "";
    const cozyTouch = (typeof phone !== "undefined" && phone) || (typeof innerWidth === "number" && innerWidth > 0 && innerWidth <= 600);
    const loMidi = cozyTouch ? 60 : 48, hiMidi = 84;
    const whites = [];
    for(let m = loMidi; m <= hiMidi; m++) if(!WL_BLACK_PCS.has(m % 12)) whites.push(m);
    const wPct = 100 / whites.length;
    let wi = 0, gliss = false;
    host.onpointerup = () => { gliss = false; };
    host.onpointercancel = () => { gliss = false; };
    host.onpointerleave = () => { gliss = false; };
    const bindTouch = (b, m) => {
      b.onpointerdown = e => { e.preventDefault(); gliss = true; hitPianoNote(m, true); };
      b.onpointerenter = () => { if(gliss) hitPianoNote(m, true); };
    };
    whites.forEach(m => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "vp_k vp_w"; b.dataset.m = String(m);
      b.style.left = (wi * wPct) + "%"; b.style.width = wPct + "%";
      const lbl = document.createElement("span");
      const pcName = WL_NOTE_NAMES[((m % 12) + 12) % 12];
      b.setAttribute("aria-label", pcName + (Math.floor(m / 12) - 1));
      lbl.textContent = cozyTouch
        ? (m % 12 === 0 ? pcName + (Math.floor(m / 12) - 1) : pcName)
        : (m % 12 === 0 ? (pcName + (Math.floor(m / 12) - 1)) : (WL_VP_KEYS[m - 36] || ""));
      b.append(lbl);
      bindTouch(b, m);
      host.append(b);
      wi++;
    });
    wi = 0;
    for(let m = loMidi; m <= hiMidi; m++){
      if(!WL_BLACK_PCS.has(m % 12)){ wi++; continue; }
      const b = document.createElement("button");
      b.type = "button"; b.className = "vp_k vp_b"; b.dataset.m = String(m);
      b.style.left = ((wi - 0.34) * wPct) + "%"; b.style.width = (wPct * 0.68) + "%";
      const pcName = WL_NOTE_NAMES[((m % 12) + 12) % 12];
      b.setAttribute("aria-label", pcName + (Math.floor(m / 12) - 1));
      const lbl = document.createElement("span");
      lbl.textContent = cozyTouch ? "" : (WL_VP_KEYS[m - 36] || "");
      b.append(lbl);
      bindTouch(b, m);
      host.append(b);
    }
    syncTargets();
  };

  const updateHoedownHud = phaseSnap => {
    const bar = curBar();
    const activeBeat = (st.playing || st.pianoMode === "hero") ? st.lastBeat : -1;
    const half = curHalf(bar, activeBeat >= 0 ? activeBeat : 0);
    const singer = cast[bar.singerIdx] || cast[0];
    const upNext = nextSingerName();
    const isSpecial = !!phaseSnap && phaseSnap.phase !== "verse";
    const barEl = $("#wl_bar_badge"), chEl = $("#wl_chord_badge"), singEl = $("#wl_singer_badge"), nextEl = $("#wl_next_badge"), cueEl = $("#wl_line_cue"), beatsEl = $("#wl_beats");
    if(barEl) barEl.textContent = isSpecial ? phaseSnap.badge : `Bar ${bar.verseBar + 1}/8`;
    if(chEl){
      if(st.musicSource !== "builtin" && st.midiLoaded){
        chEl.textContent = st.midiPlaying ? `MIDI ${st.bpm}` : "MIDI";
      }else{
        chEl.textContent = isSpecial ? phaseSnap.chordName : (activeBeat >= 0 ? half.chordName : (bar.chordDisplay || bar.chordName));
      }
    }
    if(singEl){
      singEl.textContent = phaseSnap?.phase === "finale"
        ? "EVERYBODY SING!!"
        : phaseSnap?.phase === "vamp"
        ? `PASS MIC -> ${upNext}`
        : `ON MIC: ${singer}`;
    }
    if(nextEl) nextEl.textContent = phaseSnap?.phase === "finale" ? "BELT THE LAST LINE!" : `NEXT: ${upNext}`;
    if(cueEl){
      cueEl.textContent = isSpecial
        ? phaseSnap.cue
        : (st.playing || st.pianoMode === "hero")
        ? bar.lineCue
        : "Ready — 1-bar pickup, then 4 lines (AABB)";
      cueEl.classList?.toggle?.("quiet", !isSpecial && (st.playing || st.pianoMode === "hero"));
      cueEl.classList?.toggle?.("alert", isSpecial);
    }
    if(beatsEl){
      [...beatsEl.children].forEach((pip, i) => {
        pip.className = (i === activeBeat ? "on" : "") + (i % 2 === 0 ? " down" : "");
      });
    }
    /* Highlight the active line in the 4-line AABB living-room teleprompter */
    const linesWrap = $("#wl_lines");
    if(linesWrap && linesWrap.children){
      const curLine = isSpecial ? (phaseSnap.phase === "finale" ? 3 : -1) : ((st.playing || st.pianoMode === "hero") ? bar.lineIdx : -1);
      const isSecondBar = !isSpecial && (bar.verseBar % 2 === 1);
      [...linesWrap.children].forEach((row, idx) => {
        row.classList?.toggle?.("on", idx === curLine);
        row.classList?.toggle?.("done", curLine >= 0 && idx < curLine);
        row.classList?.toggle?.("fin", phaseSnap?.phase === "finale" && idx === 3);
        row.classList?.toggle?.("bar2", idx === curLine && isSecondBar);
      });
    }
    if(castEl){
      const highlightName = phaseSnap?.phase === "vamp" ? upNext : singer;
      const chips = castEl.querySelectorAll(".wl_chip");
      chips.forEach(chip => {
        chip.classList.toggle("singing", st.tab === "hoedown" && chip.dataset.cast === highlightName);
      });
    }
    if(st.tab === "hoedown"){
      discordVoiceUpdate({
        game:"whoseline",
        gameTitle:"Day's Line · Hoedown",
        topic:st.topic,
        cast,
        spotlight:{
          up:phaseSnap?.phase === "vamp" ? upNext : singer,
          next:phaseSnap?.phase === "finale" ? "" : upNext,
          role:phaseSnap?.phase === "finale" ? "EVERYBODY SING!" : (phaseSnap?.phase === "vamp" ? "PASS MIC" : "ON MIC")
        }
      });
    }
    syncMusicPill();
  };

  const playStepAudio = (step, isAuto) => {
    for(const d of step.drums) wlDrum(d.kind, d.delaySec);
    for(const ev of step.bassEvents){
      wlNote(ev.m, ev.v, ev.d, st.patch, ev.delaySec);
      if(isAuto && ev.light) lightKey(ev.m, 165);
    }
    if(isAuto){
      for(const ev of step.chordEvents){
        wlNote(ev.m, ev.v, ev.d, st.patch, ev.delaySec);
        if(ev.light) lightKey(ev.m, 160);
      }
      for(const ev of step.melodyEvents){
        wlNote(ev.m, ev.v, ev.d, st.patch, ev.delaySec);
        if(ev.light) lightKey(ev.m, 155);
      }
    }
  };

  const scheduleNextTick = beatSub => {
    const baseMs = Math.max(95, 60000 / st.bpm / 2);
    /* Crisp country two-step bounce (1.04 / 0.96) with drift compensation */
    const stepMs = (beatSub % 2 === 0) ? baseMs * 1.04 : baseMs * 0.96;
    const now = typeof performance === "object" && typeof performance.now === "function" ? performance.now() : Date.now();
    if(!st.nextTickMs || Math.abs(now - st.nextTickMs) > stepMs * 2) st.nextTickMs = now;
    st.nextTickMs += stepMs;
    const waitMs = Math.max(30, Math.round(st.nextTickMs - now));
    st.timer = setTimeout(hoedownTick, waitMs);
  };

  const hoedownTick = () => {
    if(!st.playing || st.midiPlaying || st.tab !== "hoedown" || closed){ stopHoedown(); return; }

    if(st.phase === "intro"){
      const snap = whoselineHoedownPhaseStep("intro", st.phaseStep, curKey().root);
      st.lastBeat = snap.beatSub;
      playStepAudio(snap, st.pianoMode === "auto");
      updateHoedownHud(snap);
      st.phaseStep++;
      if(st.phaseStep >= 8){
        st.phase = "verse";
        st.phaseStep = 0;
        st.stepIdx = 0;
      }
      scheduleNextTick(snap.beatSub);
      return;
    }

    if(st.phase === "vamp"){
      const snap = whoselineHoedownPhaseStep("vamp", st.phaseStep, curKey().root);
      st.lastBeat = snap.beatSub;
      playStepAudio(snap, st.pianoMode === "auto");
      updateHoedownHud(snap);
      st.phaseStep++;
      if(st.phaseStep >= 16){
        st.phase = "verse";
        st.phaseStep = 0;
        st.barIdx++;
        st.stepIdx = 0;
        syncTargets();
        const singer = cast[curBar().singerIdx] || cast[0];
        syncPhones(`HOEDOWN · ${singer} sings: ${st.topic}`);
      }
      scheduleNextTick(snap.beatSub);
      return;
    }

    if(st.phase === "finale"){
      const snap = whoselineHoedownPhaseStep("finale", st.phaseStep, curKey().root);
      st.lastBeat = snap.beatSub;
      playStepAudio(snap, true);
      updateHoedownHud(snap);
      if(snap.applause) wlPlaySfx("applause");
      st.phaseStep++;
      if(snap.isEnd || st.phaseStep >= 13){
        st.timer = setTimeout(() => {
          if(closed) return;
          stopHoedown();
          setMsg("AND THAT'S THE HOEDOWN!! 1,000 worthless points to everyone!");
          pulseDesk();
        }, 920);
        return;
      }
      scheduleNextTick(snap.beatSub);
      return;
    }

    /* Normal 8-bar verse groove */
    if(st.stepIdx > 0 && st.stepIdx % 8 === 0){
      if(curBar().verseBar === 7){
        /* Finished Bar 8/8 -> launch 2-bar Turnaround Vamp to pass the mic cleanly! */
        st.phase = "vamp";
        st.phaseStep = 0;
        hoedownTick();
        return;
      }
      st.barIdx++;
      syncTargets();
    }
    const bar = curBar();
    const beatSub = st.stepIdx % 8;
    st.lastBeat = beatSub;
    if(beatSub === 4 && bar.kind !== bar.kind2) syncTargets();
    const step = whoselineStrideStep(st.barIdx, beatSub, curKey().root, cast.length);
    playStepAudio(step, st.pianoMode === "auto");
    updateHoedownHud();
    st.stepIdx++;
    scheduleNextTick(beatSub);
  };

  const stopHoedown = () => {
    clearTimeout(st.timer); st.timer = 0;
    clearInterval(st.midiHudTimer); st.midiHudTimer = 0;
    const wasMidi = !!st.midiPlaying;
    st.midiPlaying = false;
    if(wasMidi){
      if(typeof midiStop === "function") midiStop();
      if(typeof midiReleaseAll === "function") midiReleaseAll();
    }
    if(st.playing && !wasMidi && st.phase === "verse" && st.stepIdx > 0 && st.stepIdx % 8 === 0) st.barIdx++;
    st.playing = false;
    st.phase = "verse";
    st.phaseStep = 0;
    st.stepIdx = 0;
    st.lastBeat = -1;
    st.nextTickMs = 0;
    clearLit();
    updateHoedownHud();
    const pb = $("#wl_play_hoedown");
    if(pb){ pb.textContent = "Start Piano Hoedown"; pb.classList.remove("on"); }
  };

  const startMidiHoedown = () => {
    if(closed || st.tab !== "hoedown" || !st.midiLoaded?.parsed || typeof midiStart !== "function") return;
    stopHoedown();
    initAudio();
    const loaded = st.midiLoaded;
    const origBpm = Math.max(20, Math.min(300, Number(loaded.origBpm) || 120));
    const rate = Math.max(0.05, Math.min(15.0, st.bpm / origBpm));
    if(typeof midiPl === "object") midiPl.patch = st.patch;
    st.playing = true;
    st.midiPlaying = true;
    st.phase = "verse";
    const pb = $("#wl_play_hoedown");
    if(pb){ pb.textContent = "Stop Hoedown"; pb.classList.add("on"); }
    syncPhones(`HOEDOWN TOPIC: ${st.topic} (${cast[curBar().singerIdx]})`);

    let stepCounter = 0;
    const startBar = st.barIdx;
    const syncMidiBeat = () => {
      if(closed || !st.playing || !st.midiPlaying || st.tab !== "hoedown") return;
      const pos = typeof midiPosSec === "function" ? midiPosSec() : 0;
      const bs = whoselineMidiBeatState(pos, loaded.origBpm || st.bpm, cast.length);
      st.barIdx = startBar + bs.barIdx;
      st.lastBeat = bs.beatSub;
      updateHoedownHud();
    };
    st.midiHudTimer = setInterval(syncMidiBeat, 65);

    midiStart(loaded.parsed, {
      tempo:rate,
      offset:0,
      onNote:n => {
        if(closed || !st.playing || !st.midiPlaying) return;
        if(n && n.ch !== 9){
          let m = n.m | 0;
          while(m < 48) m += 12;
          while(m > 84) m -= 12;
          lightKey(m, Math.max(110, Math.min(360, (n.d || 0.2) * 900)));
        }
        if((stepCounter++ % 2) === 0){
          const pos = typeof midiPosSec === "function" ? midiPosSec() : 0;
          if(pos <= 0){
            st.lastBeat = (st.lastBeat + 1) % 8;
            updateHoedownHud();
          }
        }
      },
      onEnd:() => {
        if(closed || !st.playing || !st.midiPlaying || st.tab !== "hoedown") return;
        if(st.midiLoop){
          startMidiHoedown();
        }else{
          stopHoedown();
        }
      }
    });
    syncMidiBeat();
  };

  const startHoedown = () => {
    if(closed || st.tab !== "hoedown") return;
    if(st.musicSource !== "builtin" && st.midiLoaded?.parsed && typeof midiStart === "function"){
      startMidiHoedown();
      return;
    }
    stopHoedown();
    initAudio();
    st.playing = true;
    st.midiPlaying = false;
    st.phase = st.barIdx === 0 ? "intro" : "verse";
    st.phaseStep = 0;
    st.nextTickMs = 0;
    const pb = $("#wl_play_hoedown");
    if(pb){ pb.textContent = "Stop Hoedown"; pb.classList.add("on"); }
    setMsg(`Take it away on the piano — ${cast[curBar().singerIdx]} is up first for "${st.topic}"!`);
    syncPhones(`HOEDOWN TOPIC: ${st.topic} (${cast[curBar().singerIdx]})`);
    hoedownTick();
  };

  const refreshMidiLibrary = async (selectId, expectedTok) => {
    if(typeof midiLibList !== "function") return;
    const tok = expectedTok !== undefined ? expectedTok : ++st.midiReqTok;
    const items = await midiLibList().catch(() => []);
    if(closed || tok !== st.midiReqTok) return;
    st.midiItems = Array.isArray(items) ? items : [];
    if(selectId) st.musicSource = "midilib:" + selectId;
    syncMidiSelect();
  };

  const selectMidiById = async (id, autoPlay = false) => {
    if(!id || id === "builtin"){
      const wasPlaying = st.playing;
      stopHoedown();
      st.musicSource = "builtin";
      st.midiLoaded = null;
      st.midiStatus = "";
      syncMidiSelect();
      syncTargets();
      updateHoedownHud();
      if(autoPlay || wasPlaying) startHoedown();
      return;
    }
    if(typeof midiLibLoad !== "function") return;
    const tok = ++st.midiReqTok;
    try{
      const loaded = await midiLibLoad(id);
      if(closed || tok !== st.midiReqTok) return;
      if(!loaded?.parsed?.notes?.length) throw new Error("MIDI file contains no playable notes");
      const wasPlaying = st.playing;
      stopHoedown();
      const origBpm = Math.max(20, Math.min(300, Math.round(Number(loaded.parsed.bpm || loaded.entry?.bpm) || 120)));
      const cleanName = loaded.entry?.name || loaded.parsed.title || "Hoedown.mid";
      st.musicSource = "midilib:" + id;
      st.midiLoaded = {
        id,
        name:cleanName,
        title:loaded.parsed.title || cleanName,
        origBpm,
        parsed:loaded.parsed,
        bytes:loaded.bytes
      };
      st.bpm = Math.round(clampNum(origBpm, 80, 200, WL_HOEDOWN_DEFAULT_BPM));
      st.pianoMode = "auto";
      st.midiStatus = `Loaded ${cleanName} (${loaded.parsed.notes.length} notes, ${origBpm} BPM)`;
      if($("#wl_bpm")) $("#wl_bpm").value = String(st.bpm);
      document.querySelectorAll("[data-pm]").forEach(x => x.classList.toggle("on", x.dataset.pm === st.pianoMode));
      if($("#wl_hero_pad")) $("#wl_hero_pad").hidden = true;
      syncMidiSelect();
      syncTargets();
      updateHoedownHud();
      setMsg(`Hoedown track: ${cleanName}`);
      if(autoPlay || wasPlaying) startHoedown();
    }catch(e){
      if(closed || tok !== st.midiReqTok) return;
      st.midiStatus = "MIDI load failed: " + (e?.message || "corrupt file");
      syncMidiSelect();
      setMsg(st.midiStatus);
    }
  };

  const importHoedownMidiFile = async file => {
    if(!file) return;
    if(typeof midiLibSaveFile !== "function"){
      st.midiStatus = "Local MIDI library helper unavailable";
      syncMidiSelect();
      return;
    }
    const tok = ++st.midiReqTok;
    try{
      const res = await midiLibSaveFile(file, { tag:"hoedown" });
      if(closed || tok !== st.midiReqTok) return;
      stopHoedown();
      const origBpm = Math.max(20, Math.min(300, Math.round(Number(res.parsed?.bpm || res.entry?.bpm) || 120)));
      st.musicSource = "midilib:" + res.entry.id;
      st.midiLoaded = {
        id:res.entry.id,
        name:res.entry.name,
        title:res.entry.title || res.entry.name,
        origBpm,
        parsed:res.parsed,
        bytes:res.bytes
      };
      st.bpm = Math.round(clampNum(origBpm, 80, 200, WL_HOEDOWN_DEFAULT_BPM));
      st.pianoMode = "auto";
      st.midiStatus = `Imported ${res.entry.name} (${res.parsed.notes.length} notes) into shared MIDI Library`;
      if($("#wl_bpm")) $("#wl_bpm").value = String(st.bpm);
      document.querySelectorAll("[data-pm]").forEach(x => x.classList.toggle("on", x.dataset.pm === st.pianoMode));
      if($("#wl_hero_pad")) $("#wl_hero_pad").hidden = true;
      await refreshMidiLibrary(res.entry.id, tok);
      if(closed || tok !== st.midiReqTok) return;
      syncTargets();
      updateHoedownHud();
      setMsg(`Imported & playing ${res.entry.name}!`);
      startHoedown();
    }catch(e){
      if(closed || tok !== st.midiReqTok) return;
      st.midiStatus = "MIDI import failed: " + (e?.message || "invalid MIDI file");
      syncMidiSelect();
      setMsg(st.midiStatus);
    }
  };

  const runFinale = () => {
    if(closed || st.tab !== "hoedown") return;
    stopHoedown();
    initAudio();
    st.playing = true;
    st.midiPlaying = false;
    st.phase = "finale";
    st.phaseStep = 0;
    st.nextTickMs = 0;
    const pb = $("#wl_play_hoedown");
    if(pb){ pb.textContent = "Stop Hoedown"; pb.classList.add("on"); }
    setMsg("EVERYBODY BELT THE LAST LINE ONE MORE TIME!!");
    pulseDesk();
    hoedownTick();
  };

  const stopHatTimer = () => {
    clearInterval(st.hatTimer); st.hatTimer = 0;
    st.hatSecs = 0;
  };

  const renderTab = () => {
    document.querySelectorAll("#wl_wrap .wl_tabs button").forEach(b => {
      const on = b.dataset.wltab === st.tab;
      b.classList.toggle("on", on);
      b.setAttribute?.("aria-selected", on ? "true" : "false");
    });
    stageEl.replaceChildren();
    if(st.tab !== "hoedown" && (st.playing || st.midiPlaying)) stopHoedown();
    if(st.tab !== "hat") stopHatTimer();
    renderCast();
    partyStageSyncBar();
    const meta = WL_GAME_META[st.tab] || WL_GAME_META.hoedown;
    const howtoHtml = `<div class="wl_howto">${meta.howto}</div>`;

    if(st.tab === "hoedown"){
      if(st.pianoMode !== "auto") st.musicOpen = true;
      stageEl.innerHTML = `${howtoHtml}
        <div class="wl_topic_card wl_hero_card">
          <div class="wl_topic_hd">TODAY'S HOEDOWN TOPIC</div>
          <div id="wl_topic_txt" class="wl_topic_txt"></div>
          <div class="wl_topic_acts">
            <button type="button" id="wl_new_topic">New Topic</button>
            <button type="button" id="wl_hat_topic" ${hatQueue.length ? "" : "disabled"}>From Phone Hat (${hatQueue.length})</button>
            <button type="button" id="wl_custom_tog">Type Custom Topic</button>
          </div>
          <div id="wl_custom_row" class="wl_row" hidden>
            <input id="wl_topic_in" placeholder="Type a custom Hoedown topic..." maxlength="90" autocomplete="off">
            <button type="button" id="wl_topic_go">Set Topic</button>
          </div>
        </div>
        <div class="wl_tele">
          <div class="wl_tele_top">
            <b id="wl_singer_badge" class="wl_singer_badge"></b>
            <span id="wl_next_badge" class="wl_next_badge"></span>
            <span id="wl_chord_badge" class="wl_chord_badge"></span>
            <b id="wl_bar_badge" style="color:var(--ui-accent,#ffd166)"></b>
            <span id="wl_music_pill" class="wl_music_pill"></span>
            <span id="wl_beats" class="wl_beats" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span>
          </div>
          <div id="wl_lines" class="wl_lines">
            ${WL_HOEDOWN_LINES.map(ln => `<div class="wl_line_item"><b>${ln.label}</b><span>${ln.guide}</span></div>`).join("")}
          </div>
          <div id="wl_line_cue" class="wl_line_cue"></div>
        </div>
        <div class="wl_flow_bar">
          <button type="button" id="wl_play_hoedown" class="wl_primary_btn">${st.playing ? "Stop Hoedown" : "Start Piano Hoedown"}</button>
          <button type="button" id="wl_next_singer">Next Singer</button>
          <button type="button" id="wl_finale" class="wl_finale_btn">Repeat Last Line! (Finale)</button>
          <button type="button" id="wl_music_tog" class="wl_drawer_tog" aria-expanded="${st.musicOpen ? "true" : "false"}">${st.musicOpen ? "Hide Piano ^" : "Piano & Key v"}</button>
        </div>
        <div id="wl_music_drawer" class="wl_drawer"${st.musicOpen ? "" : " hidden"}>
          <div class="wl_midi_box">
            <div class="wl_midi_row">
              <label class="wl_midi_lbl" for="wl_music_src">Track</label>
              <select id="wl_music_src" aria-label="Hoedown music track"></select>
              <button type="button" id="wl_midi_import">Import .mid...</button>
              <button type="button" id="wl_midi_loop" class="${st.midiLoop ? "on" : ""}">Loop: ${st.midiLoop ? "ON" : "OFF"}</button>
              <button type="button" id="wl_midi_del" disabled>Delete MIDI</button>
              ${canFullStage ? `<button type="button" id="wl_fullpiano" style="margin-left:auto;background:#532070;border-color:#ff7af5;color:#fff">Full Piano Stage</button>` : ""}
            </div>
            <div id="wl_midi_stat" class="wl_midi_stat" aria-live="polite"></div>
          </div>
          <div class="wl_ctrl_bar">
            <label style="font-size:11px">Key <select id="wl_key" style="width:auto;margin:0;padding:2px 5px"></select></label>
            <label style="font-size:11px">Tone <select id="wl_patch" style="width:auto;margin:0;padding:2px 5px"></select></label>
            <span class="wl_bpm_grp" title="Hoedown tempo (80-200 BPM)"><button type="button" id="wl_bpm_dn" class="wl_step_btn" aria-label="Decrease BPM">-</button><input id="wl_bpm" class="wl_bpm_in" type="number" min="80" max="200" step="1" value="${st.bpm}" aria-label="Hoedown BPM"><button type="button" id="wl_bpm_up" class="wl_step_btn" aria-label="Increase BPM">+</button><span class="wl_bpm_unit">BPM</span></span>
            ${typeof renderVolPillHtml === "function" ? renderVolPillHtml("wl_vol", { cls:"da_vol_compact", title:"Hoedown volume", ariaLabel:"Hoedown volume" }) : ""}
          </div>
          <div class="wl_piano_modes">
            <button type="button" data-pm="auto">I'm Bad at Piano (Auto-Play)</button>
            <button type="button" data-pm="hero">One-Finger Hero (Any Key!)</button>
            <button type="button" data-pm="real">Real Piano (Chord Guide)</button>
          </div>
          <div id="wl_hero_pad" class="wl_hero_pad" ${st.pianoMode === "hero" ? "" : "hidden"}>
            <button type="button" id="wl_smash" class="wl_smash_btn on">SMASH NEXT HOEDOWN NOTE! [SPACE]</button>
            <div class="wl_stomp_row">
              <button type="button" data-stomp="I">G (I)</button>
              <button type="button" data-stomp="IV">C (IV)</button>
              <button type="button" data-stomp="II7">A7 (II7)</button>
              <button type="button" data-stomp="V7">D7 (V7)</button>
            </div>
          </div>
          <div id="wl_chord_hint" style="font:bold 11px Consolas,monospace;color:var(--ui-accent-2,#7affd4)"></div>
          <div id="wl_keys" class="vp_deck"></div>
        </div>`;

      setMusicOpen(st.musicOpen);
      $("#wl_topic_txt").textContent = st.topic;
      updateHoedownHud();
      const kSel = $("#wl_key"), tSel = $("#wl_patch");
      WL_HOEDOWN_KEYS.forEach((k, idx) => {
        const o = document.createElement("option"); o.value = String(idx); o.textContent = k.name + " Maj"; kSel.append(o);
      });
      kSel.value = String(st.keyIdx);
      kSel.onchange = () => { st.keyIdx = Number(kSel.value) | 0; updateHoedownHud(); syncTargets(); };
      const patches = typeof MIDI_PATCHES !== "undefined" ? MIDI_PATCHES : ["Warm Upright", "Stage Grand", "Honky-Tonk Hoedown", "Rhodes Mk I", "Synth Bell"];
      patches.forEach((nm, idx) => {
        const o = document.createElement("option"); o.value = String(idx); o.textContent = nm; tSel.append(o);
      });
      tSel.value = String(st.patch);
      tSel.onchange = () => {
        st.patch = Number(tSel.value) | 0;
        if(st.midiPlaying && typeof midiPl === "object") midiPl.patch = st.patch;
      };

      const setWlBpm = nextVal => {
        st.bpm = Math.round(clampNum(nextVal, 80, 200, WL_HOEDOWN_DEFAULT_BPM));
        if($("#wl_bpm")) $("#wl_bpm").value = String(st.bpm);
        syncMusicPill();
        if(st.midiPlaying && st.midiLoaded && typeof midiSetTempo === "function"){
          const origBpm = Math.max(20, Math.min(300, Number(st.midiLoaded.origBpm) || 120));
          midiSetTempo(st.bpm / origBpm);
        }
      };
      if($("#wl_bpm")){
        $("#wl_bpm").oninput = e => {
          const raw = String(e?.target?.value ?? "").trim();
          const n = Number(raw);
          if(raw && Number.isFinite(n) && n >= 80 && n <= 200) setWlBpm(n);
        };
        $("#wl_bpm").onchange = e => setWlBpm(e?.target?.value ?? st.bpm);
      }
      if($("#wl_bpm_dn")) $("#wl_bpm_dn").onclick = () => { setWlBpm(st.bpm - 5); $("#wl_bpm_dn").blur?.(); };
      if($("#wl_bpm_up")) $("#wl_bpm_up").onclick = () => { setWlBpm(st.bpm + 5); $("#wl_bpm_up").blur?.(); };
      if(typeof wireVolPill === "function") wireVolPill($("#wl_wrap") || $("#setupBody"), "wl_vol");

      $("#wl_music_tog").onclick = () => {
        setMusicOpen(!st.musicOpen);
        if(st.musicOpen) refreshMidiLibrary().catch(() => {});
      };
      $("#wl_music_src").onchange = e => {
        const val = String(e.target.value || "builtin");
        if(val === "builtin"){
          selectMidiById("builtin", st.playing);
        }else if(val.startsWith("midilib:")){
          selectMidiById(val.slice(8), st.playing);
        }
      };
      $("#wl_midi_import").onclick = () => {
        const inp = Object.assign(document.createElement("input"), { type:"file", accept:".mid,.midi,audio/midi" });
        inp.onchange = () => {
          const f = inp.files && inp.files[0];
          inp.value = "";
          if(f) importHoedownMidiFile(f);
        };
        inp.click();
      };
      $("#wl_midi_loop").onclick = () => {
        st.midiLoop = !st.midiLoop;
        const lb = $("#wl_midi_loop");
        if(lb){
          lb.textContent = "Loop: " + (st.midiLoop ? "ON" : "OFF");
          lb.classList.toggle("on", st.midiLoop);
        }
      };
      $("#wl_midi_del").onclick = async () => {
        if(st.musicSource === "builtin" || !st.musicSource.startsWith("midilib:")) return;
        const delId = st.musicSource.slice(8);
        const delName = st.midiLoaded?.name || "MIDI";
        if(typeof midiLibDelete !== "function"){
          st.midiStatus = "Local MIDI library helper unavailable";
          syncMidiSelect();
          setMsg(st.midiStatus);
          return;
        }
        const tok = ++st.midiReqTok;
        let deleted = false, delErr = null;
        try{
          deleted = !!(await midiLibDelete(delId));
        }catch(e){
          delErr = e;
        }
        if(closed || tok !== st.midiReqTok) return;
        if(!deleted){
          st.midiStatus = "Delete failed: " + (delErr?.message || "storage error");
          await refreshMidiLibrary(delId, tok);
          if(closed || tok !== st.midiReqTok) return;
          syncTargets();
          updateHoedownHud();
          setMsg(st.midiStatus);
          return;
        }
        stopHoedown();
        st.musicSource = "builtin";
        st.midiLoaded = null;
        st.midiStatus = `Removed ${delName} from shared MIDI Library`;
        await refreshMidiLibrary(null, tok);
        if(closed || tok !== st.midiReqTok) return;
        syncTargets();
        updateHoedownHud();
        setMsg(st.midiStatus);
      };

      document.querySelectorAll("[data-pm]").forEach(b => {
        b.classList.toggle("on", b.dataset.pm === st.pianoMode);
        b.onclick = () => {
          if(st.heroStep > 0 && st.heroStep % 8 === 0) st.barIdx++;
          st.pianoMode = b.dataset.pm;
          st.heroStep = 0;
          st.lastBeat = -1;
          st.phase = "verse";
          if(st.pianoMode !== "auto"){
            if(st.musicSource !== "builtin"){
              stopHoedown();
              st.musicSource = "builtin";
              st.midiLoaded = null;
              st.midiStatus = "Switched to Built-in Hoedown for interactive keys";
              syncMidiSelect();
            }
            setMusicOpen(true);
          }
          document.querySelectorAll("[data-pm]").forEach(x => x.classList.toggle("on", x.dataset.pm === st.pianoMode));
          if($("#wl_hero_pad")) $("#wl_hero_pad").hidden = st.pianoMode !== "hero";
          syncTargets();
          updateHoedownHud();
          setMsg(st.pianoMode === "auto"
            ? "Auto-Band ON — hit Start, catch the 1-bar intro & sing your Hoedown verse!"
            : st.pianoMode === "hero"
            ? "One-Finger Hero ON — smash the big pad, Spacebar, or ANY piano key!"
            : "Real Piano Guide ON — follow the glowing GOLD chord keys!");
        };
      });
      $("#wl_play_hoedown").onclick = () => st.playing ? stopHoedown() : startHoedown();
      $("#wl_smash").onclick = () => hitPianoNote(curKey().root + 12, true);
      document.querySelectorAll(".wl_stomp_row button[data-stomp]").forEach(sb => {
        sb.onclick = () => {
          const info = whoselineChordNotes(sb.dataset.stomp, curKey().root);
          wlDrum("kick");
          [info.bassNotes[0], ...info.chordNotes].forEach(n => { wlNote(n, 0.84, 0.36, st.patch); lightKey(n, 260); });
          setMsg(`Stomped ${info.chordName} chord!`);
        };
      });
      $("#wl_next_singer").onclick = () => {
        st.phase = "verse";
        st.phaseStep = 0;
        st.barIdx = (Math.floor(st.barIdx / 8) + 1) * 8;
        st.stepIdx = 0;
        st.heroStep = 0;
        st.lastBeat = -1;
        updateHoedownHud();
        syncTargets();
        const singer = cast[curBar().singerIdx];
        setMsg(`Step up, ${singer}! (${st.topic})`);
        syncPhones(`HOEDOWN · ${singer} sings: ${st.topic}`);
      };
      $("#wl_finale").onclick = runFinale;
      $("#wl_new_topic").onclick = () => {
        st.topic = whoselinePickPrompt(WL_HOEDOWN_TOPICS, seenTopics);
        $("#wl_topic_txt").textContent = st.topic;
        syncPhones(`NEW HOEDOWN TOPIC: ${st.topic}`);
        setMsg(`New Hoedown Topic: "${st.topic}" — everybody groan!`);
      };
      $("#wl_hat_topic").onclick = () => {
        if(!hatQueue.length) return;
        const it = hatQueue.shift();
        st.topic = it.text;
        $("#wl_topic_txt").textContent = st.topic;
        const hb = $("#wl_hat_topic");
        if(hb){ hb.textContent = `From Phone Hat (${hatQueue.length})`; hb.disabled = !hatQueue.length; }
        syncPhones(`HOEDOWN · ${cast[curBar().singerIdx]} sings: ${st.topic}`);
        setMsg(`Pulled audience topic by ${it.author}!`);
      };
      if($("#wl_custom_tog")){
        $("#wl_custom_tog").onclick = () => {
          const row = $("#wl_custom_row");
          if(!row) return;
          row.hidden = !row.hidden;
          $("#wl_custom_tog").classList.toggle("on", !row.hidden);
          if(!row.hidden) $("#wl_topic_in")?.focus();
        };
      }
      $("#wl_topic_go").onclick = () => {
        const val = ($("#wl_topic_in")?.value || "").replace(/[\x00-\x1f\x7f]/g, " ").trim().slice(0, 90);
        if(!val) return;
        st.topic = val;
        $("#wl_topic_in").value = "";
        $("#wl_topic_txt").textContent = st.topic;
        if($("#wl_custom_row")) $("#wl_custom_row").hidden = true;
        $("#wl_custom_tog")?.classList.remove("on");
        syncPhones(`CUSTOM HOEDOWN: ${st.topic}`);
      };
      $("#wl_topic_in").onkeydown = e => { if(e.key === "Enter"){ e.preventDefault(); $("#wl_topic_go").click(); } };
      if($("#wl_fullpiano")){
        $("#wl_fullpiano").onclick = () => {
          const maxPatch = typeof MIDI_PATCHES !== "undefined" ? MIDI_PATCHES.length - 1 : 4;
          const handoffPatch = Math.max(0, Math.min(maxPatch, st.patch | 0));
          const handoffBpm = st.bpm;
          if(st.musicSource !== "builtin" && st.midiLoaded?.parsed){
            if(typeof vpApplyTimeline === "function"){
              vpApplyTimeline(st.midiLoaded.parsed, { smf:st.midiLoaded.bytes, filename:st.midiLoaded.name });
              if(typeof vpSetBpm === "function") vpSetBpm(handoffBpm);
            }else{
              vpSt.timeline = st.midiLoaded.parsed;
              vpSt.lastSmf = st.midiLoaded.bytes || null;
              vpSt.midiFilename = st.midiLoaded.name || "";
            }
          }else{
            const hs = VP_SHEETS.find(x => x.name.includes("Hoedown")) || VP_SHEETS[0];
            const tl = vpToTimeline(vpParseSheet(hs.sheet), handoffBpm, hs.name);
            if(typeof vpApplyTimeline === "function"){
              vpApplyTimeline(tl, { filename:"daysline-hoedown.mid" });
            }else{
              vpSt.timeline = tl;
            }
          }
          vpSt.patch = handoffPatch;
          if(typeof midiPl === "object") midiPl.patch = handoffPatch;
          cleanup();
          $("#setupBody").innerHTML = "";
          $("#setup").classList.remove("show");
          vpSetStage(true);
        };
      }
      buildDeck37($("#wl_keys"));
      syncMidiSelect();
      refreshMidiLibrary().catch(() => {});
      return;
    }

    if(st.tab === "hat"){
      const setHatQueueOpen = on => {
        st.hatQueueOpen = !!on;
        const dr = $("#wl_hat_drawer"), tg = $("#wl_hat_q_tog");
        if(dr) dr.hidden = !st.hatQueueOpen;
        if(tg){
          tg.classList?.toggle?.("on", st.hatQueueOpen);
          tg.setAttribute?.("aria-expanded", st.hatQueueOpen ? "true" : "false");
        }
      };
      stageEl.innerHTML = `${howtoHtml}
        <div class="wl_topic_card wl_hero_card">
          <div id="wl_hat_src" class="wl_topic_hd">${st.hatSource || "SCENES FROM A HAT"}</div>
          <div class="wl_prompt" id="wl_hat_txt"></div>
        </div>
        <div class="wl_flow_bar">
          <button type="button" id="wl_hat_pull" class="wl_primary_btn">Pull From Hat</button>
          <button type="button" id="wl_hat_next" class="wl_buzz">BUZZ! &amp; Next</button>
          <button type="button" id="wl_hat_laugh">+1,000 Laughs</button>
          <button type="button" id="wl_hat_60">60s Rapid-Fire <span id="wl_hat_t"></span></button>
          <button type="button" id="wl_hat_q_tog" class="wl_drawer_tog" aria-expanded="${st.hatQueueOpen ? "true" : "false"}">Hat Queue (<span id="wl_hat_cnt">${hatQueue.length}</span>)</button>
        </div>
        <div id="wl_hat_drawer" class="wl_drawer"${st.hatQueueOpen ? "" : " hidden"}>
          <div class="wl_row">
            <input id="wl_hat_in" placeholder="Drop your own Scene prompt into the Hat..." maxlength="100" autocomplete="off">
            <button type="button" id="wl_hat_add">Drop in Hat</button>
          </div>
          <div id="wl_hat_q" class="wl_hat_q"></div>
        </div>`;
      $("#wl_hat_txt").textContent = st.hatPrompt;
      setHatQueueOpen(st.hatQueueOpen);
      const paintHatQueue = () => {
        const qEl = $("#wl_hat_q"), cEl = $("#wl_hat_cnt");
        if(cEl) cEl.textContent = String(hatQueue.length);
        if(!qEl) return;
        qEl.replaceChildren();
        if(!hatQueue.length){
          const empty = document.createElement("div");
          empty.style.cssText = "opacity:.72;font-size:11px;padding:4px";
          empty.textContent = "No queued audience suggestions yet — open Setup -> Host Room so friends can stuff the Hat from their phones, or type one above!";
          qEl.append(empty);
          return;
        }
        hatQueue.forEach((it, idx) => {
          const row = document.createElement("div"); row.className = "wl_hat_item";
          const txt = document.createElement("span");
          txt.textContent = (it.phone ? "[Phone: " : "[") + it.author + "] " + it.text;
          const useBtn = document.createElement("button");
          useBtn.type = "button"; useBtn.textContent = "Pull Now";
          useBtn.onclick = () => {
            hatQueue.splice(idx, 1);
            st.hatPrompt = it.text;
            st.hatSource = `PULLED FROM ${String(it.author || "AUDIENCE").toUpperCase()}`;
            $("#wl_hat_txt").textContent = st.hatPrompt;
            if($("#wl_hat_src")) $("#wl_hat_src").textContent = st.hatSource;
            paintHatQueue();
            syncPhones("HAT: " + st.hatPrompt);
          };
          row.append(txt, useBtn);
          qEl.append(row);
        });
      };
      paintHatQueue();
      const pullNext = withBuzz => {
        if(withBuzz){ wlPlaySfx("buzzer"); pulseDesk(); }
        if(hatQueue.length){
          const it = hatQueue.shift();
          st.hatPrompt = it.text;
          st.hatSource = `PULLED FROM ${String(it.author || "AUDIENCE").toUpperCase()}`;
          setMsg(`Pulled audience suggestion from ${it.author}!`);
        } else {
          st.hatPrompt = whoselinePickPrompt(WL_HAT_PROMPTS, seenHat);
          st.hatSource = "SCENES FROM A HAT";
          setMsg("Fresh Scene From a Hat — step up and act it out!");
        }
        $("#wl_hat_txt").textContent = st.hatPrompt;
        if($("#wl_hat_src")) $("#wl_hat_src").textContent = st.hatSource;
        paintHatQueue();
        syncPhones("SCENES FROM A HAT: " + st.hatPrompt);
      };
      $("#wl_hat_q_tog").onclick = () => setHatQueueOpen(!st.hatQueueOpen);
      $("#wl_hat_pull").onclick = () => pullNext(false);
      $("#wl_hat_next").onclick = () => pullNext(true);
      $("#wl_hat_laugh").onclick = () => {
        whoselineAwardPoints(scores, st.selPlayer, 1000);
        renderCast();
        wlPlaySfx("rimshot");
        pulseDesk();
        setMsg(`1,000 meaningless points to ${st.selPlayer} — DayCarey loved that bit!`);
      };
      $("#wl_hat_add").onclick = () => {
        const inp = $("#wl_hat_in");
        if(whoselineAddSuggestion(hatQueue, inp?.value || "", "Stage")){
          inp.value = "";
          setHatQueueOpen(true);
          paintHatQueue();
          setMsg("Prompt dropped into the Hat!");
        }
      };
      $("#wl_hat_in").onkeydown = e => { if(e.key === "Enter"){ e.preventDefault(); $("#wl_hat_add").click(); } };
      $("#wl_hat_60").onclick = () => {
        if(st.hatTimer){ stopHatTimer(); $("#wl_hat_t").textContent = ""; return; }
        st.hatSecs = 60;
        $("#wl_hat_t").textContent = "(60s)";
        st.hatTimer = setInterval(() => {
          st.hatSecs--;
          if($("#wl_hat_t")) $("#wl_hat_t").textContent = st.hatSecs > 0 ? `(${st.hatSecs}s)` : "";
          if(st.hatSecs <= 0){ stopHatTimer(); wlPlaySfx("buzzer"); pulseDesk(); setMsg("TIME'S UP! +1,000 worthless points for surviving 60s Rapid-Fire!"); }
        }, 1000);
      };
      renderTab._paintHatQueue = () => {
        if(hatQueue.length) setHatQueueOpen(true);
        paintHatQueue();
      };
      syncPhones("SCENES FROM A HAT: " + st.hatPrompt);
      discordVoiceUpdate({
        game:"whoseline",
        gameTitle:"Day's Line · Scenes From a Hat",
        topic:st.hatPrompt,
        cast,
        spotlight:{ up:st.selPlayer, role:"ACTING" }
      });
      return;
    }

    if(st.tab === "news"){
      const segLabels = ["1. Headline", "2. Co-Anchor", "3. Sports", "4. Weather"];
      stageEl.innerHTML = `${howtoHtml}
        <div class="wl_topic_card">
          <div class="wl_topic_hd">BREAKING NEWS TELEPROMPTER (ANCHOR READS THIS STRAIGHT!)</div>
          <div id="wl_news_hl" class="wl_prompt"></div>
          <div class="wl_seg_bar">
            ${segLabels.map((lbl, i) => `<button type="button" data-nseg="${i}" class="${st.newsSeg === i ? "on" : ""}">${lbl}</button>`).join("")}
            <button type="button" id="wl_news_new_hl">New Headline</button>
          </div>
        </div>
        <div class="wl_flow_bar" style="justify-content:space-between">
          <b style="color:var(--ui-accent,#ffd166)">NEWSROOM CAST &amp; SECRET QUIRKS</b>
          <div style="display:flex;gap:5px;flex-wrap:wrap">
            <button type="button" id="wl_news_roll" class="wl_primary_btn">Re-Roll Quirks</button>
            <button type="button" id="wl_news_hide">${st.newsHidden ? "Reveal All Quirks" : "Hide All (Secret Mode)"}</button>
            <button type="button" id="wl_news_sting">News Jingle</button>
          </div>
        </div>
        <div id="wl_news_grid" class="wl_list"></div>`;
      const anchorName = st.newsCast[0]?.player || cast[0];
      $("#wl_news_hl").textContent = `"Good evening, I'm ${anchorName}. ${st.newsHeadline}"`;
      const gEl = $("#wl_news_grid");
      st.newsCast.forEach((item, idx) => {
        const isAnchor = idx === 0;
        const isHidden = !isAnchor && st.newsHidden && !st.newsPeeks.has(idx);
        const card = document.createElement("div");
        card.className = "wl_card" + (st.newsSeg === idx ? " active" : "");
        const hdRow = document.createElement("div"); hdRow.className = "wl_card_hd";
        const hd = document.createElement("b"); hd.textContent = `${item.role} — ${item.player}`;
        hdRow.append(hd);
        if(!isAnchor && st.newsHidden){
          const peek = document.createElement("button");
          peek.type = "button"; peek.className = "wl_mini_btn";
          peek.textContent = st.newsPeeks.has(idx) ? "Hide" : "Peek Quirk";
          peek.onclick = () => {
            if(st.newsPeeks.has(idx)) st.newsPeeks.delete(idx);
            else st.newsPeeks.add(idx);
            renderTab();
          };
          hdRow.append(peek);
        }
        const body = document.createElement("div");
        body.textContent = isHidden ? "[SECRET QUIRK HIDDEN — TAP 'PEEK QUIRK' WHEN IT'S YOUR TURN]" : item.quirk;
        card.append(hdRow, body);
        gEl.append(card);
      });
      document.querySelectorAll("[data-nseg]").forEach(b => {
        b.onclick = () => {
          st.newsSeg = Number(b.dataset.nseg) | 0;
          const active = st.newsCast[st.newsSeg];
          setMsg(active ? `On camera now: ${active.role} (${active.player})!` : "Live from the DayAmp Newsroom!");
          renderTab();
        };
      });
      $("#wl_news_new_hl").onclick = () => {
        st.newsHeadline = whoselinePickPrompt(WL_NEWS_HEADLINES, seenHeadlines);
        $("#wl_news_hl").textContent = `"Good evening, I'm ${anchorName}. ${st.newsHeadline}"`;
        wlPlaySfx("drama");
      };
      $("#wl_news_roll").onclick = () => {
        st.newsCast = whoselineWeirdCast(cast);
        st.newsHeadline = whoselinePickPrompt(WL_NEWS_HEADLINES, seenHeadlines);
        st.newsPeeks = new Set();
        st.newsSeg = 0;
        renderTab();
        wlPlaySfx("sting");
        setMsg("Fresh Weird Newscasters cast rolled — Anchor, take it from the top!");
      };
      $("#wl_news_hide").onclick = () => { st.newsHidden = !st.newsHidden; st.newsPeeks = new Set(); renderTab(); };
      $("#wl_news_sting").onclick = () => { wlPlaySfx("drama"); setMsg("THIS JUST IN... DayCarey declares the newsroom points completely meaningless!"); };
      syncPhones(`WEIRD NEWSCASTERS · Anchor: ${anchorName}`);
      const activeNews = st.newsCast[st.newsSeg] || st.newsCast[0];
      const nextNews = st.newsCast[(st.newsSeg + 1) % Math.max(1, st.newsCast.length)];
      discordVoiceUpdate({
        game:"whoseline",
        gameTitle:"Day's Line · Weird Newscasters",
        topic:st.newsHeadline,
        cast,
        spotlight:{
          up:activeNews?.player || anchorName,
          next:nextNews && nextNews !== activeNews ? nextNews.player : "",
          role:(activeNews?.role || "ANCHOR").toUpperCase()
        }
      });
      return;
    }

    if(st.tab === "questions"){
      const pA = cast[st.qPair[0] % cast.length] || cast[0];
      const pB = cast[st.qPair[1] % cast.length] || cast[1] || cast[0];
      const nextIdx = (Math.max(st.qPair[0], st.qPair[1]) + 1) % cast.length;
      const pNext = cast.length > 2 ? cast[nextIdx] : pA;
      stageEl.innerHTML = `${howtoHtml}
        <div class="wl_topic_card wl_hero_card">
          <div class="wl_topic_hd">QUESTIONS ONLY · TAP A PLAYER WHO SLIPS UP TO BUZZ &amp; TAG OUT</div>
          <div class="wl_prompt" id="wl_q_scene"></div>
          <div class="wl_q_match">
            <button type="button" id="wl_q_swap_a" class="wl_q_pill on" title="Click to BUZZ &amp; tag out ${pA}">ON STAGE: <b>${pA}</b>${cast.length > 2 ? " ✕" : ""}</button>
            <span class="wl_q_vs">VS</span>
            <button type="button" id="wl_q_swap_b" class="wl_q_pill on" title="Click to BUZZ &amp; tag out ${pB}">ON STAGE: <b>${pB}</b>${cast.length > 2 ? " ✕" : ""}</button>
            ${cast.length > 2 ? `<span class="wl_q_pill">UP NEXT: <b>${pNext}</b></span>` : ""}
          </div>
        </div>
        <div class="wl_flow_bar">
          <button type="button" id="wl_q_new" class="wl_primary_btn">New Scene</button>
          <button type="button" id="wl_q_foul" class="wl_buzz">NOT A QUESTION! (BUZZ · Strikes: <span id="wl_q_str">${st.qStrikes}</span>)</button>
        </div>`;
      $("#wl_q_scene").textContent = "Setting: " + st.qScene;
      const tagOut = slot => {
        wlPlaySfx("buzzer");
        pulseDesk();
        const other = st.qPair[slot === 0 ? 1 : 0] % cast.length;
        let cand = (st.qPair[slot] + 1) % cast.length;
        if(cand === other && cast.length > 2) cand = (cand + 1) % cast.length;
        const outName = cast[st.qPair[slot] % cast.length];
        st.qPair[slot] = cand;
        st.qStrikes++;
        setMsg(`BZZZT! ${outName} goes to the back of the line — ${cast[cand]} steps in!`);
        renderTab();
      };
      $("#wl_q_new").onclick = () => {
        st.qScene = whoselinePickPrompt(WL_QUESTIONS_SCENES, seenScenes);
        st.qStrikes = 0;
        st.qPair = [0, cast.length > 1 ? 1 : 0];
        renderTab();
        syncPhones("QUESTIONS ONLY: " + st.qScene);
        setMsg("New Questions Only scene! Remember: statements = instant buzzer!");
      };
      $("#wl_q_foul").onclick = () => {
        st.qStrikes++;
        if($("#wl_q_str")) $("#wl_q_str").textContent = String(st.qStrikes);
        wlPlaySfx("buzzer");
        pulseDesk();
        setMsg("FOUL! That was a statement — BACK OF THE LINE! (Tap Tag Out to swap in the next player!)");
      };
      if($("#wl_q_swap_a")) $("#wl_q_swap_a").onclick = () => tagOut(0);
      if($("#wl_q_swap_b")) $("#wl_q_swap_b").onclick = () => tagOut(1);
      syncPhones("QUESTIONS ONLY: " + st.qScene);
      discordVoiceUpdate({
        game:"whoseline",
        gameTitle:"Day's Line · Questions Only",
        topic:st.qScene,
        cast,
        spotlight:{ up:pA, next:pNext !== pA ? pNext : pB, role:`VS ${pB}` }
      });
      return;
    }

    /* Party Quirks (Secret-Quirk Host / Guest Doorbell Flow) */
    const solvedCount = st.quirksList.filter(g => g.guessed).length;
    stageEl.innerHTML = `${howtoHtml}
      <div class="wl_flow_bar" style="justify-content:space-between">
        <b class="wl_sec_title">Host (Guesser): <span id="wl_pq_host"></span> · ${solvedCount}/${st.quirksList.length} Guessed</b>
        <div style="display:flex;gap:5px;flex-wrap:wrap">
          <button type="button" id="wl_pq_roll" class="wl_primary_btn">New Quirks</button>
          <button type="button" id="wl_pq_rot">Rotate Host</button>
          <button type="button" id="wl_pq_hide">${st.quirksHidden ? "Reveal All" : "Hide All"}</button>
        </div>
      </div>
      <div id="wl_pq_list" class="wl_list"></div>`;
    $("#wl_pq_host").textContent = st.quirksHost;
    const pqEl = $("#wl_pq_list");
    st.quirksList.forEach((g, idx) => {
      const card = document.createElement("div");
      card.className = "wl_card" + (g.guessed ? " solved" : g.entered ? " active" : "");
      const hdRow = document.createElement("div"); hdRow.className = "wl_card_hd";
      const hd = document.createElement("b");
      hd.textContent = `Guest #${idx + 1}: ${g.player}`;
      const pill = document.createElement("span");
      pill.className = "wl_state_pill" + (g.guessed ? " solved" : g.entered ? " active" : "");
      pill.textContent = g.guessed ? "Guessed ✓" : g.entered ? "At Party" : "Waiting";
      hdRow.append(hd, pill);

      const acts = document.createElement("div"); acts.className = "wl_card_acts";
      if(st.quirksHidden && !g.guessed){
        const pk = document.createElement("button");
        pk.type = "button"; pk.className = "wl_mini_btn";
        pk.textContent = st.quirksPeeks.has(idx) ? "Hide Quirk" : "Peek Quirk";
        pk.onclick = () => {
          if(st.quirksPeeks.has(idx)) st.quirksPeeks.delete(idx);
          else st.quirksPeeks.add(idx);
          renderTab();
        };
        acts.append(pk);
      }
      if(!g.entered && !g.guessed){
        const ent = document.createElement("button");
        ent.type = "button"; ent.className = "wl_mini_btn on";
        ent.textContent = "Ring In";
        ent.onclick = () => {
          g.entered = true;
          wlPlaySfx("doorbell");
          setMsg(`Ding-Dong! Guest #${idx + 1} (${g.player}) just arrived at ${st.quirksHost}'s party!`);
          renderTab();
        };
        acts.append(ent);
      } else {
        const okBtn = document.createElement("button");
        okBtn.type = "button"; okBtn.className = "wl_mini_btn" + (g.guessed ? " on" : "");
        okBtn.textContent = g.guessed ? "Guessed ✓" : "Mark Guessed";
        okBtn.onclick = () => {
          g.guessed = !g.guessed;
          if(g.guessed){
            g.entered = true;
            whoselineAwardPoints(scores, st.quirksHost, 1000);
            renderCast();
            wlPlaySfx("applause");
            pulseDesk();
            const allDone = st.quirksList.every(x => x.guessed);
            setMsg(allDone
              ? `ALL 3 QUIRKS GUESSED!! ${st.quirksHost} wins 1,000 completely pointless points!`
              : `${st.quirksHost} nailed ${g.player}'s quirk! (+1,000 pts)`);
          }
          renderTab();
        };
        acts.append(okBtn);
      }

      const bd = document.createElement("div");
      const showQuirk = !st.quirksHidden || g.guessed || st.quirksPeeks.has(idx);
      bd.className = showQuirk ? "wl_card_body" : "wl_card_body masked";
      bd.textContent = showQuirk ? g.quirk : "Secret quirk hidden — Host look away, Guest tap Peek Quirk.";
      card.append(hdRow, bd, acts);
      pqEl.append(card);
    });
    $("#wl_pq_roll").onclick = () => { st.quirksHidden = true; rollPartyQuirks(); renderTab(); wlPlaySfx("doorbell"); setMsg(`New Party Quirks dealt! ${st.quirksHost} looks away while guests peek!`); };
    $("#wl_pq_rot").onclick = () => {
      const curIdx = Math.max(0, cast.indexOf(st.quirksHost));
      st.quirksHost = cast[(curIdx + 1) % cast.length] || cast[0];
      st.quirksHidden = true;
      rollPartyQuirks();
      renderTab();
      setMsg(`${st.quirksHost} is now the Party Host (Guesser)!`);
    };
    $("#wl_pq_hide").onclick = () => { st.quirksHidden = !st.quirksHidden; st.quirksPeeks = new Set(); renderTab(); };
    syncPhones(`PARTY QUIRKS · Host: ${st.quirksHost} (Guests ring in!)`);
    const activeGuest = st.quirksList.find(g => g.entered && !g.guessed) || st.quirksList.find(g => !g.guessed);
    discordVoiceUpdate({
      game:"whoseline",
      gameTitle:"Day's Line · Party Quirks",
      topic:`Host (Guesser): ${st.quirksHost}`,
      cast,
      spotlight:{
        up:activeGuest ? activeGuest.player : st.quirksHost,
        picking:st.quirksHost,
        role:activeGuest?.entered ? "AT PARTY" : "GUESSING"
      }
    });
  };

  /* Bind shared controls */
  const tabIntros = {
    hoedown:"It's time for a HOEDOWN! Hit Start, catch the 1-bar pickup, and sing 4 rhyming lines!",
    hat:"Scenes From a Hat! Act out a quick gag for the room — press BUZZ when the punchline lands!",
    news:"Live from the DayAmp Newsroom! Anchor, keep a straight face while your team goes off the rails!",
    questions:"Questions Only! Every single line MUST be a question — statements get the DayCarey buzzer!",
    quirks:"Party Quirks! Host, cover your eyes — guests, peek your secret quirk and ring the doorbell!"
  };
  document.querySelectorAll("#wl_wrap .wl_tabs button").forEach(b => {
    b.onclick = () => {
      st.tab = b.dataset.wltab;
      if(tabIntros[st.tab]){ setMsg(tabIntros[st.tab]); pulseDesk(); }
      renderTab();
    };
  });
  document.querySelectorAll("#wl_sfx_drawer [data-sfx]").forEach(b => {
    b.onclick = () => {
      const out = wlPlaySfx(b.dataset.sfx);
      setMsg(out || "Sound FX!");
      pulseDesk();
    };
  });
  if($("#wl_dc_btn")){
    $("#wl_dc_btn").onclick = () => {
      st.quipIdx = (st.quipIdx + 1) % WL_DAYCAREY_QUIPS.length;
      wlPlaySfx("rimshot");
      pulseDesk();
      setMsg(WL_DAYCAREY_QUIPS[st.quipIdx]);
    };
  }
  $("#wl_setup_tog").onclick = () => setSetupOpen(!st.setupOpen);
  $("#wl_sfx_tog").onclick = () => setSfxOpen(!st.sfxOpen);

  $("#wl_add_p").onclick = () => {
    if(cast.length >= 6) return flash("Up to 6 improvisers in the cast!");
    const typed = ($("#wl_cast_in")?.value || "").replace(/[\x00-\x1f\x7f]/g, " ").trim().slice(0, 20);
    const nm = (typed && !cast.includes(typed)) ? typed : ("Guest " + (cast.length + 1));
    cast.push(nm); scores[nm] = 1000; st.selPlayer = nm;
    if($("#wl_cast_in")) $("#wl_cast_in").value = "";
    renderCast(); rollPartyQuirks();
    if(st.tab === "quirks" || st.tab === "questions") renderTab();
    setMsg(nm + " joined the cast!");
  };
  if($("#wl_rename_p")){
    $("#wl_rename_p").onclick = () => {
      const next = ($("#wl_cast_in")?.value || "").replace(/[\x00-\x1f\x7f]/g, " ").trim().slice(0, 20);
      if(!next || cast.includes(next)) return;
      const old = st.selPlayer;
      const idx = cast.indexOf(old);
      if(idx < 0) return;
      cast[idx] = next;
      scores[next] = scores[old] ?? 1000;
      delete scores[old];
      st.selPlayer = next;
      if(st.quirksHost === old) st.quirksHost = next;
      st.quirksList.forEach(g => { if(g.player === old) g.player = next; });
      st.newsCast.forEach(c => { if(c.player === old) c.player = next; });
      if($("#wl_cast_in")) $("#wl_cast_in").value = "";
      renderCast();
      renderTab();
      setMsg(`Renamed ${old} -> ${next}!`);
    };
  }
  if($("#wl_rem_p")){
    $("#wl_rem_p").onclick = () => {
      if(cast.length <= 2) return flash("Keep at least 2 improvisers in the cast!");
      const old = st.selPlayer;
      const idx = cast.indexOf(old);
      if(idx < 0) return;
      cast.splice(idx, 1);
      delete scores[old];
      st.selPlayer = cast[0];
      if(st.quirksHost === old) st.quirksHost = cast[0];
      rollPartyQuirks();
      st.newsCast = whoselineWeirdCast(cast);
      renderCast();
      renderTab();
      setMsg(`${old} stepped off stage!`);
    };
  }
  if($("#wl_cast_in")){
    $("#wl_cast_in").onkeydown = e => { if(e.key === "Enter"){ e.preventDefault(); $("#wl_add_p").click(); } };
  }
  $("#wl_pts_1k").onclick = () => {
    const sc = whoselineAwardPoints(scores, st.selPlayer, 1000);
    renderCast();
    pulseDesk();
    setMsg(`1,000 points to ${st.selPlayer}! (Total: ${sc.toLocaleString()} completely worthless points)`);
  };
  $("#wl_pts_wild").onclick = () => {
    const pts = [250, 750, 999, 1200, 1500, 2500, 4200, 5000, 10000][Math.floor(Math.random() * 9)];
    whoselineAwardPoints(scores, st.selPlayer, pts);
    renderCast();
    wlPlaySfx("rimshot");
    pulseDesk();
    setMsg(`${st.selPlayer}: +${WL_WILD_REASONS[Math.floor(Math.random() * WL_WILD_REASONS.length)]}`);
  };
  $("#wl_buzz").onclick = () => { wlPlaySfx("buzzer"); pulseDesk(); setMsg("BZZZZT!! End scene! — DayCarey"); };

  const twPanel = typeof twitchMountHostPanel === "function" ? twitchMountHostPanel($("#pg_host_root"), "whoseline", {
    onRefresh: snap => {
      const tb = $("#wl_twitch");
      if(tb) tb.classList.toggle("on", !!snap?.active);
    }
  }) : null;
  if(typeof twitchShow === "object" && twitchShow){
    twitchShow.attachGame({
      game:"whoseline",
      roundId:"wl:0",
      onIntent:intent => {
        if(closed) return;
        const who = intent.display_name || "Chat";
        if(intent.action === "buzz"){
          setMsg(`${who} BUZZED FROM TWITCH!`);
          partyTone(78, 0, 0.14, "triangle", 0.05);
          pulseDesk();
          return;
        }
        if(intent.action === "hat_prompt"){
          const rawTxt = String(intent.user_input || "").trim() || "Defending your honor in a drive-thru!";
          if(whoselineAddSuggestion(hatQueue, rawTxt, "Twitch:" + who)){
            wlPlaySfx("doorbell");
            setMsg(`[Channel Points] ${who} dropped into Hat: "${hatQueue[0].text}"`);
            if(st.tab === "hoedown" && $("#wl_hat_topic")){
              $("#wl_hat_topic").textContent = `From Phone Hat (${hatQueue.length})`;
              $("#wl_hat_topic").disabled = false;
            } else if(st.tab === "hat" && typeof renderTab._paintHatQueue === "function"){
              renderTab._paintHatQueue();
            }
          }
          return;
        }
        if(intent.action === "points_gag" || intent.action === "hype_bonus" || intent.action === "bet_hype"){
          const amt = intent.action === "points_gag" ? (Number(intent.value) || 1000000) : 10000;
          const target = cast.includes(st.selPlayer) ? st.selPlayer : (cast[0] || "You");
          scores[target] = (Number(scores[target]) || 0) + amt;
          renderCast();
          wlPlaySfx("rimshot");
          pulseDesk();
          setMsg(`[Twitch Channel Points] ${who} gave ${target} +${amt.toLocaleString()} points that don't matter!`);
          return;
        }
        if(intent.action === "sfx_callout"){
          const txt = wlPlaySfx("applause");
          setMsg(`[Channel Points] ${who}: ${txt || "STUDIO APPLAUSE!"}`);
          return;
        }
        if(intent.action === "backdrop"){
          const bd = partyApplyTwitchBackdrop(intent.value);
          if(bd) setMsg(`[Channel Points] ${who} triggered ${bd.label}!`);
          return;
        }
        if(intent.action === "fighter"){
          setMsg(`[Channel Points] ${who} summoned Fighter ${String(intent.value || "CLASH").toUpperCase()}!`);
        }
      }
    });
  }

  if($("#wl_discord_btn")) $("#wl_discord_btn").onclick = () => discordVoiceSetOpen(!discordVoice.on);
  discordVoice.onOrbPick = name => {
    if(closed) return;
    const hit = cast.find(c => c.toLowerCase() === String(name || "").toLowerCase());
    if(hit){
      st.selPlayer = hit;
      renderCast();
    }
  };
  discordVoice.onSquadChange = sq => {
    if(closed || !discordCallModeGet() || !Array.isArray(sq) || !sq.length) return;
    cast.length = 0;
    sq.slice(0, 6).forEach(n => { cast.push(n); if(scores[n] == null) scores[n] = 1000; });
    st.selPlayer = cast[0];
    renderCast();
  };
  if(discordCallModeGet() && !discordVoice.on) discordVoiceSetOpen(true);
  $("#wl_twitch").onclick = () => {
    if(partyStageOn()) partyStageSet(false);
    const p = partyTwitchPanelEl();
    if(!p) return;
    p.hidden = !p.hidden;
    if(typeof twitchShow === "object" && twitchShow) twitchShow.getConfig().panelOpen = !p.hidden;
    if(!p.hidden) $("#tw_channel")?.focus?.();
  };
  $("#wl_host").onclick = async () => {
    const bx = partyHostBox();
    if(st.hostOn){
      st.hostOn = false;
      partyHostClose();
      if(bx) bx.hidden = true;
      $("#wl_host").textContent = "Discord / Phone Room";
      return;
    }
    const room = await partyHostOpen("whoseline", {
      round:1, phase:"open", prompt:"Drop Hat topics from your phone or Buzz In!", choices:[], scores:{ ...scores }, reveal:"", reset:true
    }, (kind, data) => {
      if(!data || closed) return;
      if(kind === "join" && data.label){
        const nm = String(data.label).slice(0, 20);
        if(!cast.includes(nm)){ cast.push(nm); scores[nm] = 1000; renderCast(); }
      } else if(kind === "answer" && data.text){
        if(whoselineAddSuggestion(hatQueue, data.text, data.name || "Phone")){
          flash(`Phone Hat suggestion from ${data.name || "Audience"}!`, true);
          setMsg(`Phone suggestion added to Hat (${hatQueue.length}): "${hatQueue[0].text}"`);
          if(st.tab === "hoedown" && $("#wl_hat_topic")){
            $("#wl_hat_topic").textContent = `From Phone Hat (${hatQueue.length})`;
            $("#wl_hat_topic").disabled = false;
          } else if(st.tab === "hat" && typeof renderTab._paintHatQueue === "function"){
            renderTab._paintHatQueue();
          }
        }
      } else if(kind === "buzz" && data.name){
        setMsg(`${data.name} BUZZED IN from phone! (#${data.rank || 1})`);
        partyTone(78, 0, 0.14, "triangle", 0.05);
        pulseDesk();
      }
    }, partyHostBox);
    if(room){
      st.hostOn = true;
      $("#wl_host").textContent = "Close Party Room";
      setSetupOpen(true);
      if(partyStageOn()) flash("Phone room active (PIN/QR hidden in Stage Mode - press Esc to view)", true);
    }
  };

  const onKey = e => {
    if(!$("#wl_wrap") || closed || isEditableTarget(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
    if((e.key === "b" || e.key === "B") && !e.repeat){
      e.preventDefault(); e.stopImmediatePropagation?.(); e.stopPropagation();
      wlPlaySfx("buzzer"); pulseDesk(); setMsg("BZZZZT!! End scene! — DayCarey");
      return;
    }
    if(st.tab === "hoedown" && e.code === "Space" && st.pianoMode === "hero" && !e.repeat){
      e.preventDefault(); e.stopImmediatePropagation?.(); e.stopPropagation();
      hitPianoNote(curKey().root + 12, true);
      return;
    }
    if(st.tab === "hoedown"){
      const m = WL_VP_MAP.get(e.key);
      if(m !== undefined && !e.repeat){
        e.preventDefault(); e.stopImmediatePropagation?.(); e.stopPropagation();
        hitPianoNote(Math.max(48, Math.min(84, m)), true);
      }
    }
  };
  const closeArena = () => { cleanup(); $("#setupBody").innerHTML = ""; $("#setup").classList.remove("show"); };
  const cleanup = () => {
    if(closed) return;
    closed = true;
    st.midiReqTok++;
    twPanel?.unsub?.();
    if(typeof twitchShow === "object" && twitchShow){
      twitchShow.detachGame("whoseline");
      if(!partyStage.handoff && !twHandoffKeep && typeof twitchShowTeardown === "function") twitchShowTeardown();
    }
    partyStageUnmount();
    stopHoedown();
    stopHatTimer();
    clearLit();
    document.removeEventListener("keydown", onKey, true);
    if(st.hostOn){ st.hostOn = false; partyHostClose(); }
    if(bonusModalCleanup === cleanup) bonusModalCleanup = null;
  };
  resetBonusCleanup(cleanup);
  partyStageMount({
    game:"whoseline",
    wrapId:"wl_wrap",
    toggleBtnId:"wl_stage_btn",
    closeFn:closeArena,
    allowFKey:e => e.shiftKey || st.tab !== "hoedown",
    keyHint:() => st.tab === "hoedown" ? "Shift+F" : "F",
    autoStage:!!(opts && typeof opts === "object" && opts.stage)
  });
  document.addEventListener("keydown", onKey, true);

  $("#cl").onclick = closeArena;
  setSetupOpen(false);
  setSfxOpen(false);
  renderCast();
  renderTab();
  setMsg(st.msg);
  $("#setup").classList.add("show");
}

/* ================= DayCut! — Save-One-Track Elimination & Deathmatch ================= */
const DAYCUT_MODES = [
  { id:"consensus", label:"Couch Consensus Cut", short:"Consensus" },
  { id:"axe", label:"Pass the Axe", short:"Pass the Axe" },
  { id:"vote", label:"Secret Phone Vote", short:"Phone Vote" }
];
const DAYCUT_MEDIA_TABS = [
  { id:"song", label:"Songs" },
  { id:"tv", label:"TV Shows" },
  { id:"movie", label:"Movies" },
  { id:"game", label:"Games" }
];
const DAYCUT_PACKS = [
  { id:"starter", label:"Popular Hits", short:"Hits" },
  { id:"tv", label:"TV Shows", short:"TV" },
  { id:"movie", label:"Movies", short:"Movies" },
  { id:"game", label:"Video Games", short:"Games" },
  { id:"champions", label:"Hall of Champions (#1s)", short:"Champions" },
  { id:"runners", label:"Second Chance (Runners-Up)", short:"Runners-Up" },
  { id:"chrono", label:"Chrono Year", short:"Chrono" },
  { id:"artist", label:"By Artist", short:"Artist" },
  { id:"atlas", label:"Noise Atlas", short:"Atlas" },
  { id:"gauntlet", label:"Playlists & Local", short:"Playlists" }
];
const DAYCUT_RUN_KEY = "ra_daycut_run_v1";
const DAYCUT_VAULT_KEY = "ra_daycut_vault_v1";

const DAYCUT_FALLBACK_NOTES = [[60,0,.45],[64,.5,.45],[67,1,.45],[72,1.5,.6],[69,2.2,.45],[67,2.7,.45],[64,3.2,.45],[60,3.8,.9]];
const DAYCUT_STARTER_HEATS = [
  {
    id:"hits90s",
    label:"90s Anthems",
    short:"90s",
    era:"1990s",
    tracks:[
      {"id": "dc_hits90s_1", "itunesId": 1440783625, "title": "Smells Like Teen Spirit", "artist": "Nirvana", "album": "Nevermind", "year": "1991", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/95/fd/b9/95fdb9b2-6d2b-92a6-97f2-51c1a6d77f1a/00602527874609.rgb.jpg/600x600bb.jpg", "bpm": 117, "palette": ["#facc15", "#261918"]},
      {"id": "dc_hits90s_2", "itunesId": 1517447333, "title": "Wonderwall", "artist": "Oasis", "album": "(What's the Story) Morning Glory?", "year": "1995", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music113/v4/04/92/e0/0492e08b-cbcc-9969-9ad6-8f5a0888068c/5051961007107.jpg/600x600bb.jpg", "bpm": 87, "palette": ["#38bdf8", "#101d3b"]},
      {"id": "dc_hits90s_3", "itunesId": 309066884, "title": "No Scrubs", "artist": "TLC", "album": "FanMail", "year": "1999", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/2d/19/0c/2d190ce6-a157-6364-b5b4-e9b00265d313/mzi.ucefobwj.jpg/600x600bb.jpg", "bpm": 93, "palette": ["#ff3879", "#191038"]},
      {"id": "dc_hits90s_4", "itunesId": 1588493576, "title": "California Love (feat. Dr. Dre & Roger Troutman) [Remix]", "artist": "2Pac", "album": "All Eyez On Me", "year": "1996", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/55/e5/7c/55e57cf2-8325-a088-7d54-3aeedad1143f/21UM1IM16263.rgb.jpg/600x600bb.jpg", "bpm": 92, "palette": ["#a855f7", "#1c0e3a"]},
      {"id": "dc_hits90s_5", "itunesId": 1582664367, "title": "Wannabe", "artist": "Spice Girls", "album": "Spice (25th Anniversary / Deluxe Edition)", "year": "1996", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/01/05/18/0105189c-9608-fb39-975c-a4dbc066da7e/21UMGIM57237.rgb.jpg/600x600bb.jpg", "bpm": 110, "palette": ["#38e589", "#0f2930"]},
      {"id": "dc_hits90s_6", "itunesId": 1440855436, "title": "Black Hole Sun", "artist": "Soundgarden", "album": "Superunknown (Deluxe Edition)", "year": "1994", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/69/60/2e/69602e04-f483-70a7-51b6-5dc6b58273ce/00602537879830.rgb.jpg/600x600bb.jpg", "bpm": 106, "palette": ["#facc15", "#261918"]},
      {"id": "dc_hits90s_7", "itunesId": 268284600, "title": "...Baby One More Time", "artist": "Britney Spears", "album": "...Baby One More Time", "year": "1998", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/a3/78/83/a3788355-9932-b0b0-8314-f0717a13b8a6/888880333476.jpg/600x600bb.jpg", "bpm": 93, "palette": ["#f43f5e", "#24102b"]},
      {"id": "dc_hits90s_8", "itunesId": 204669680, "title": "Juicy", "artist": "The Notorious B.I.G.", "album": "Ready To Die the Remaster", "year": "1994", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/f8/6a/3d/f86a3db0-d518-cd49-c0c9-25e767ae0a6d/075679456861.jpg/600x600bb.jpg", "bpm": 96, "palette": ["#00e0ff", "#0e2240"]},
      {"id": "dc_hits90s_9", "itunesId": 1440945283, "title": "Losing My Religion", "artist": "R.E.M.", "album": "Out of Time (2016 Remaster)", "year": "1991", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/05/ae/86/05ae8650-7bce-2377-8959-78ea033a99d9/00888072013711.rgb.jpg/600x600bb.jpg", "bpm": 125, "palette": ["#f43f5e", "#24102b"]},
      {"id": "dc_hits90s_10", "itunesId": 1054461710, "title": "Killing Me Softly with His Song", "artist": "Fugees", "album": "The Score", "year": "1996", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/0e/d1/5b/0ed15b14-271c-35d5-5909-49f18fbfb32b/886445600605.jpg/600x600bb.jpg", "bpm": 92, "palette": ["#38e589", "#0f2930"]}
    ]
  },
  {
    id:"hits80s",
    label:"80s Legends",
    short:"80s",
    era:"1980s",
    tracks:[
      {"id": "dc_hits80s_1", "itunesId": 269573364, "title": "Billie Jean", "artist": "Michael Jackson", "album": "Thriller", "year": "1982", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/32/4f/fd/324ffda2-9e51-8f6a-0c2d-c6fd2b41ac55/074643811224.jpg/600x600bb.jpg", "bpm": 117, "palette": ["#f43f5e", "#24102b"]},
      {"id": "dc_hits80s_2", "itunesId": 380907765, "title": "Take On Me", "artist": "a-ha", "album": "Hunting High and Low (Deluxe Edition)", "year": "1985", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music/c6/e1/c8/mzi.ixgzfcmc.jpg/600x600bb.jpg", "bpm": 169, "palette": ["#f43f5e", "#24102b"]},
      {"id": "dc_hits80s_3", "itunesId": 1229320478, "title": "Purple Rain", "artist": "Prince & The Revolution", "album": "Purple Rain (Deluxe Expanded Edition) [2015 Paisley Park Remaster]", "year": "1984", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/c1/b6/79/c1b679f5-d59d-1b3e-62ab-514de20f06c6/093624912002.jpg/600x600bb.jpg", "bpm": 113, "palette": ["#00e0ff", "#0e2240"]},
      {"id": "dc_hits80s_4", "itunesId": 1377826892, "title": "Sweet Child O' Mine", "artist": "Guns N' Roses", "album": "Appetite for Destruction", "year": "1987", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/56/47/b7/5647b700-6b9d-9e72-ec9f-51140b6d4492/00602567673781.rgb.jpg/600x600bb.jpg", "bpm": 125, "palette": ["#38e589", "#0f2930"]},
      {"id": "dc_hits80s_5", "itunesId": 1422955211, "title": "Livin' On a Prayer", "artist": "Bon Jovi", "album": "Slippery When Wet", "year": "1986", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music112/v4/40/16/3e/40163e24-6985-b785-d4ea-cbae07d74812/06UMGIM05422.rgb.jpg/600x600bb.jpg", "bpm": 123, "palette": ["#facc15", "#261918"]},
      {"id": "dc_hits80s_6", "itunesId": 1640102584, "title": "Don't Stop Believin'", "artist": "Journey", "album": "Escape (2022 Remaster)", "year": "1981", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music122/v4/47/d6/fe/47d6fe2f-b14c-d8a7-597c-8a40e094364e/886449932795.jpg/600x600bb.jpg", "bpm": 119, "palette": ["#00e0ff", "#0e2240"]},
      {"id": "dc_hits80s_7", "itunesId": 1440674160, "title": "Every Breath You Take", "artist": "The Police", "album": "Synchronicity (Remastered 2003)", "year": "1983", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/a4/67/ba/a467ba62-87df-9d10-98d2-c517f68ac870/16UMGIM60882.rgb.jpg/600x600bb.jpg", "bpm": 117, "palette": ["#a855f7", "#1c0e3a"]},
      {"id": "dc_hits80s_8", "itunesId": 400603693, "title": "Girls Just Want to Have Fun", "artist": "Cyndi Lauper", "album": "She's So Unusual", "year": "1983", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/8a/8c/13/8a8c13e0-06af-1710-7b7d-ebec65fb8361/074643893022.jpg/600x600bb.jpg", "bpm": 120, "palette": ["#facc15", "#261918"]},
      {"id": "dc_hits80s_9", "itunesId": 1440813515, "title": "Everybody Wants to Rule the World", "artist": "Tears for Fears", "album": "Songs from the Big Chair", "year": "1985", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/74/41/43/744143ae-afad-8380-106e-1c1bc48922e4/14UMGIM34762.rgb.jpg/600x600bb.jpg", "bpm": 112, "palette": ["#00e0ff", "#0e2240"]},
      {"id": "dc_hits80s_10", "itunesId": 840431935, "title": "I Wanna Dance with Somebody (Who Loves Me)", "artist": "Whitney Houston", "album": "Whitney", "year": "1987", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/86/b5/25/86b525b1-bff1-4bf6-6112-531251b3d672/dj.hthdmusj.jpg/600x600bb.jpg", "bpm": 119, "palette": ["#facc15", "#261918"]}
    ]
  },
  {
    id:"hits00s",
    label:"2000s Bangers",
    short:"2000s",
    era:"2000s",
    tracks:[
      {"id": "dc_hits00s_1", "itunesId": 1774799818, "title": "Hey Ya!", "artist": "Outkast", "album": "Speakerboxxx/The Love Below", "year": "2003", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/71/ae/6a/71ae6a46-99a6-e9d8-d7f3-41c0f2df45c4/196872579123.jpg/600x600bb.jpg", "bpm": 159, "palette": ["#ff3879", "#191038"]},
      {"id": "dc_hits00s_2", "itunesId": 1526194192, "title": "Mr. Brightside", "artist": "The Killers", "album": "Hot Fuss", "year": "2004", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music116/v4/07/1a/5a/071a5aee-6e42-060c-35b9-6a6e45b9ea59/06UMGIM10441.rgb.jpg/600x600bb.jpg", "bpm": 148, "palette": ["#00e0ff", "#0e2240"]},
      {"id": "dc_hits00s_3", "itunesId": 201274644, "title": "Crazy in Love (feat. JAŸ-Z)", "artist": "Beyoncé", "album": "Dangerously in Love", "year": "2003", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music/03/c5/d4/mzi.ldvrmhxt.jpg/600x600bb.jpg", "bpm": 99, "palette": ["#38bdf8", "#101d3b"]},
      {"id": "dc_hits00s_4", "itunesId": 1440903439, "title": "Lose Yourself", "artist": "Eminem", "album": "8 Mile (Music from and Inspired By the Motion Picture)", "year": "2002", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/08/23/fc/0823fcd9-cb44-695b-32bf-b3bf51d9f800/00606949351229.rgb.jpg/600x600bb.jpg", "bpm": 171, "palette": ["#facc15", "#261918"]},
      {"id": "dc_hits00s_5", "itunesId": 386153478, "title": "Yeah! (feat. Lil Jon & Ludacris)", "artist": "USHER", "album": "Confessions (Expanded Edition)", "year": "2004", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/02/c6/e1/02c6e1cd-8d57-97b4-6ef1-77d2be004509/mzi.sjrqsmrq.jpg/600x600bb.jpg", "bpm": 105, "palette": ["#00e0ff", "#0e2240"]},
      {"id": "dc_hits00s_6", "itunesId": 251948354, "title": "Toxic", "artist": "Britney Spears", "album": "In the Zone", "year": "2003", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/38/8b/7a/388b7a8f-10ff-a4e0-7624-65e29ac6a793/828765374828.jpg/600x600bb.jpg", "bpm": 143, "palette": ["#ff9f1c", "#291438"]},
      {"id": "dc_hits00s_7", "itunesId": 1440907550, "title": "In da Club", "artist": "50 Cent", "album": "Get Rich or Die Tryin' (Bonus Track Version)", "year": "2003", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music112/v4/6e/56/af/6e56af83-bdff-56c2-7c6a-b30cd0d356ce/06UMGIM08757.rgb.jpg/600x600bb.jpg", "bpm": 90, "palette": ["#facc15", "#261918"]},
      {"id": "dc_hits00s_8", "itunesId": 1533513537, "title": "Seven Nation Army", "artist": "The White Stripes", "album": "Elephant", "year": "2003", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music114/v4/07/25/09/0725098a-09f4-f240-e551-94384a590371/886448799009.jpg/600x600bb.jpg", "bpm": 124, "palette": ["#f43f5e", "#24102b"]},
      {"id": "dc_hits00s_9", "itunesId": 296393515, "title": "Paper Planes", "artist": "M.I.A.", "album": "Kala", "year": "2007", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/30/80/79/308079e3-9b60-5bd1-336a-bd7dd824471e/634904228163.png/600x600bb.jpg", "bpm": 172, "palette": ["#38bdf8", "#101d3b"]},
      {"id": "dc_hits00s_10", "itunesId": 1440818653, "title": "Just Dance (feat. Colby O'Donis)", "artist": "Lady Gaga", "album": "The Fame", "year": "2008", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/a6/68/28/a66828c0-3fe3-5419-374d-ad98739f3166/08UMGIM13954.rgb.jpg/600x600bb.jpg", "bpm": 119, "palette": ["#ff9f1c", "#291438"]}
    ]
  },
  {
    id:"hits10s",
    label:"2010s Hits",
    short:"2010s",
    era:"2010s",
    tracks:[
      {"id": "dc_hits10s_1", "itunesId": 617154366, "title": "Get Lucky", "artist": "Daft Punk, Pharrell Williams & Nile Rodgers", "album": "Random Access Memories", "year": "2013", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/e8/43/5f/e8435ffa-b6b9-b171-40ab-4ff3959ab661/886443919266.jpg/600x600bb.jpg", "bpm": 116, "palette": ["#f43f5e", "#24102b"]},
      {"id": "dc_hits10s_2", "itunesId": 943946671, "title": "Uptown Funk (feat. Bruno Mars)", "artist": "Mark Ronson", "album": "Uptown Special", "year": "2014", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/7e/30/c5/7e30c572-aa47-5f7b-c6fd-42d50cd2c56d/886444959797.jpg/600x600bb.jpg", "bpm": 115, "palette": ["#f43f5e", "#24102b"]},
      {"id": "dc_hits10s_3", "itunesId": 1440882165, "title": "HUMBLE.", "artist": "Kendrick Lamar", "album": "DAMN.", "year": "2017", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music112/v4/ab/16/ef/ab16efe9-e7f1-66ec-021c-5592a23f0f9e/17UMGIM88793.rgb.jpg/600x600bb.jpg", "bpm": 150, "palette": ["#38e589", "#0f2930"]},
      {"id": "dc_hits10s_4", "itunesId": 1544491233, "title": "Rolling in the Deep", "artist": "Adele", "album": "21", "year": "2010", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/eb/ca/25/ebca2596-cd1e-b295-91a3-771c868d0a79/191404113868.png/600x600bb.jpg", "bpm": 105, "palette": ["#ff3879", "#191038"]},
      {"id": "dc_hits10s_5", "itunesId": 435761212, "title": "Pumped Up Kicks", "artist": "Foster the People", "album": "Torches", "year": "2010", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/ba/07/5b/ba075b3c-f0c4-b519-59f3-7ae74d43246b/dj.lajxsvkg.jpg/600x600bb.jpg", "bpm": 128, "palette": ["#fbbf24", "#1b142c"]},
      {"id": "dc_hits10s_6", "itunesId": 1450695739, "title": "bad guy", "artist": "Billie Eilish", "album": "WHEN WE ALL FALL ASLEEP, WHERE DO WE GO?", "year": "2019", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/1a/37/d1/1a37d1b1-8508-54f2-f541-bf4e437dda76/19UMGIM05028.rgb.jpg/600x600bb.jpg", "bpm": 135, "palette": ["#38e589", "#0f2930"]},
      {"id": "dc_hits10s_7", "itunesId": 1674217008, "title": "Midnight City", "artist": "M83", "album": "Hurry up, We're Dreaming", "year": "2011", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/73/c6/ed/73c6edb3-924c-27f0-28f8-1470906d6780/cover.jpg/600x600bb.jpg", "bpm": 105, "palette": ["#f43f5e", "#24102b"]},
      {"id": "dc_hits10s_8", "itunesId": 1421658123, "title": "SICKO MODE", "artist": "Travis Scott", "album": "ASTROWORLD", "year": "2018", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/e7/49/8f/e7498f65-df8f-bead-d6e3-2a8d4d642a79/886447235317.jpg/600x600bb.jpg", "bpm": 155, "palette": ["#38bdf8", "#101d3b"]},
      {"id": "dc_hits10s_9", "itunesId": 1443160699, "title": "Runaway (feat. Pusha T)", "artist": "Kanye West & Pusha T", "album": "My Beautiful Dark Twisted Fantasy", "year": "2010", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music124/v4/d1/74/da/d174dacf-5782-dfe2-19f7-ce037dcd0237/00602527584935.rgb.jpg/600x600bb.jpg", "bpm": 85, "palette": ["#facc15", "#261918"]},
      {"id": "dc_hits10s_10", "itunesId": 1440874008, "title": "Call Me Maybe", "artist": "Carly Rae Jepsen", "album": "Kiss (Deluxe Version)", "year": "2012", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/14/54/19/145419b2-96f6-fc9e-3110-fbdc78022df6/12UMGIM48177.rgb.jpg/600x600bb.jpg", "bpm": 120, "palette": ["#ff9f1c", "#291438"]}
    ]
  },
  {
    id:"hits20s",
    label:"2020s Pop & Viral",
    short:"2020s",
    era:"2020s",
    tracks:[
      {"id": "dc_hits20s_1", "itunesId": 1499378607, "title": "Blinding Lights", "artist": "The Weeknd", "album": "After Hours", "year": "2020", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/6f/bc/e6/6fbce6c4-c38c-72d8-4fd0-66cfff32f679/20UMGIM12176.rgb.jpg/600x600bb.jpg", "bpm": 171, "palette": ["#00e0ff", "#0e2240"]},
      {"id": "dc_hits20s_2", "itunesId": 1538003843, "title": "Levitating", "artist": "Dua Lipa", "album": "Future Nostalgia", "year": "2020", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music116/v4/6c/11/d6/6c11d681-aa3a-d59e-4c2e-f77e181026ab/190295092665.jpg/600x600bb.jpg", "bpm": 103, "palette": ["#f43f5e", "#24102b"]},
      {"id": "dc_hits20s_3", "itunesId": 1615585008, "title": "As It Was", "artist": "Harry Styles", "album": "Harry's House", "year": "2022", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/2a/19/fb/2a19fb85-2f70-9e44-f2a9-82abe679b88e/886449990061.jpg/600x600bb.jpg", "bpm": 174, "palette": ["#a855f7", "#1c0e3a"]},
      {"id": "dc_hits20s_4", "itunesId": 1752214923, "title": "Espresso", "artist": "Sabrina Carpenter", "album": "Short n' Sweet", "year": "2024", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/a1/1c/ca/a11ccab6-7d4c-e041-d028-998bcebeb709/24UMGIM61704.rgb.jpg/600x600bb.jpg", "bpm": 104, "palette": ["#ff3879", "#191038"]},
      {"id": "dc_hits20s_5", "itunesId": 1781353929, "title": "Not Like Us", "artist": "Kendrick Lamar", "album": "Not Like Us - Single", "year": "2024", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/31/3a/3f/313a3fbc-bb8f-80c7-b5a2-e226869a38cd/24UMGIM51924.rgb.jpg/600x600bb.jpg", "bpm": 101, "palette": ["#ff9f1c", "#291438"]},
      {"id": "dc_hits20s_6", "itunesId": 1657869393, "title": "Kill Bill", "artist": "SZA", "album": "SOS", "year": "2022", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music122/v4/bd/3b/a9/bd3ba9fb-9609-144f-bcfe-ead67b5f6ab3/196589564931.jpg/600x600bb.jpg", "bpm": 89, "palette": ["#00e0ff", "#0e2240"]},
      {"id": "dc_hits20s_7", "itunesId": 1698723327, "title": "Pink Pony Club", "artist": "Chappell Roan", "album": "The Rise and Fall of a Midwest Princess", "year": "2023", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/fb/65/cb/fb65cb0f-4260-d740-d6f5-bb80c9c27c1b/23UMGIM84225.rgb.jpg/600x600bb.jpg", "bpm": 107, "palette": ["#facc15", "#261918"]},
      {"id": "dc_hits20s_8", "itunesId": 1739659142, "title": "BIRDS OF A FEATHER", "artist": "Billie Eilish", "album": "HIT ME HARD AND SOFT", "year": "2024", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/92/9f/69/929f69f1-9977-3a44-d674-11f70c852d1b/24UMGIM36186.rgb.jpg/600x600bb.jpg", "bpm": 105, "palette": ["#ff9f1c", "#291438"]},
      {"id": "dc_hits20s_9", "itunesId": 1560735856, "title": "good 4 u", "artist": "Olivia Rodrigo", "album": "SOUR", "year": "2021", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/02/ed/8c/02ed8cab-c089-2fdd-7ce6-ab334a9a4e19/21UMGIM26093.rgb.jpg/600x600bb.jpg", "bpm": 167, "palette": ["#38bdf8", "#101d3b"]},
      {"id": "dc_hits20s_10", "itunesId": 1674691586, "title": "Flowers", "artist": "Miley Cyrus", "album": "Endless Summer Vacation", "year": "2023", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/8c/67/ff/8c67ff91-31c3-3fef-1884-ce3ec89f3af4/196589946874.jpg/600x600bb.jpg", "bpm": 118, "palette": ["#38bdf8", "#101d3b"]}
    ]
  },
  {
    id:"hits70s",
    label:"70s Classics",
    short:"70s",
    era:"1970s",
    tracks:[
      {"id": "dc_hits70s_1", "itunesId": 6781024437, "title": "Bohemian Rhapsody", "artist": "Queen", "album": "A Night At The Opera (Deluxe Edition)", "year": "1975", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/8b/0a/ea/8b0aea60-6f4a-195b-5958-cdf459c2333b/602527644271.jpg/600x600bb.jpg", "bpm": 144, "palette": ["#facc15", "#261918"]},
      {"id": "dc_hits70s_2", "itunesId": 594061856, "title": "Dreams", "artist": "Fleetwood Mac", "album": "Rumours", "year": "1977", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music124/v4/4d/13/ba/4d13bac3-d3d5-7581-2c74-034219eadf2b/081227970949.jpg/600x600bb.jpg", "bpm": 120, "palette": ["#ff9f1c", "#291438"]},
      {"id": "dc_hits70s_3", "itunesId": 635770202, "title": "Hotel California", "artist": "Eagles", "album": "Hotel California", "year": "1976", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/88/16/2c/88162c3d-46db-8321-61f3-3a47404cfe76/075596050920.jpg/600x600bb.jpg", "bpm": 147, "palette": ["#38e589", "#0f2930"]},
      {"id": "dc_hits70s_4", "itunesId": 1442259185, "title": "Stayin' Alive", "artist": "Bee Gees", "album": "Saturday Night Fever (The Original Movie Soundtrack) [Deluxe Edition]", "year": "1977", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music113/v4/45/db/1d/45db1dac-fe00-3681-b216-266deea6e4cc/17UM1IM26789.rgb.jpg/600x600bb.jpg", "bpm": 104, "palette": ["#ff3879", "#191038"]},
      {"id": "dc_hits70s_5", "itunesId": 1440808985, "title": "Superstition", "artist": "Stevie Wonder", "album": "Talking Book", "year": "1972", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music114/v4/62/61/61/626161c0-f4d7-e6ff-8586-768340ef278f/00602537002382.rgb.jpg/600x600bb.jpg", "bpm": 101, "palette": ["#a855f7", "#1c0e3a"]},
      {"id": "dc_hits70s_6", "itunesId": 785232521, "title": "Paranoid", "artist": "Black Sabbath", "album": "Paranoid", "year": "1970", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/be/27/91/be279120-2285-16c6-c7ba-9d6643d4a948/075992732727.jpg/600x600bb.jpg", "bpm": 163, "palette": ["#ff9f1c", "#291438"]},
      {"id": "dc_hits70s_7", "itunesId": 1456623340, "title": "September", "artist": "Earth, Wind & Fire", "album": "The Best Of Earth, Wind & Fire Vol. 1", "year": "1978", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/5c/8e/19/5c8e191d-b458-fc29-54ef-bd9367835044/886447618547.jpg/600x600bb.jpg", "bpm": 126, "palette": ["#38e589", "#0f2930"]},
      {"id": "dc_hits70s_8", "itunesId": 1538081594, "title": "What's Going On", "artist": "Marvin Gaye", "album": "What's Going On", "year": "1971", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music112/v4/76/36/2d/76362d74-cb7a-8ef9-104e-cde1d858e9a9/20UMGIM95279.rgb.jpg/600x600bb.jpg", "bpm": 101, "palette": ["#a855f7", "#1c0e3a"]},
      {"id": "dc_hits70s_9", "itunesId": 1440820267, "title": "Dancing Queen", "artist": "ABBA", "album": "Arrival (Bonus Track Version)", "year": "1976", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/69/4d/b4/694db440-1fdd-0112-16a0-ae501501cb32/14UMGIM07610.rgb.jpg/600x600bb.jpg", "bpm": 101, "palette": ["#ff9f1c", "#291438"]},
      {"id": "dc_hits70s_10", "itunesId": 580708280, "title": "Immigrant Song", "artist": "Led Zeppelin", "album": "Led Zeppelin III (Remastered)", "year": "1970", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/62/fd/14/62fd14aa-d202-a86a-d948-0a5550b35fc3/dj.rkzuiqye.jpg/600x600bb.jpg", "bpm": 113, "palette": ["#f43f5e", "#24102b"]}
    ]
  },
  {
    id:"hiphop",
    label:"Hip-Hop & Rap",
    short:"Hip-Hop",
    era:"Hip-Hop",
    tracks:[
      {"id": "dc_hiphop_1", "itunesId": 856131732, "title": "N.Y. State of Mind", "artist": "Nas", "album": "Illmatic", "year": "1994", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/b9/eb/cc/b9ebccbc-5ba4-2cdb-5332-b065739abd9a/886444567619.jpg/600x600bb.jpg", "bpm": 84, "palette": ["#facc15", "#261918"]},
      {"id": "dc_hiphop_2", "itunesId": 1746566980, "title": "C.R.E.A.M. (feat. Method Man, Raekwon, Inspectah Deck & Buddha Monk)", "artist": "Wu-Tang Clan", "album": "Enter the Wu-Tang (36 Chambers)", "year": "1993", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/8c/20/1f/8c201f03-7617-2d8b-3d8d-e0ba2d55041b/196872123784.jpg/600x600bb.jpg", "bpm": 90, "palette": ["#facc15", "#261918"]},
      {"id": "dc_hiphop_3", "itunesId": 1444156738, "title": "Still D.R.E. (feat. Snoop Dogg)", "artist": "Dr. Dre", "album": "2001", "year": "1999", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music118/v4/27/6b/4c/276b4c69-99cb-6209-2fd8-3edd17ccfd06/00602517641228.rgb.jpg/600x600bb.jpg", "bpm": 93, "palette": ["#facc15", "#261918"]},
      {"id": "dc_hiphop_4", "itunesId": 1440871886, "title": "Alright", "artist": "Kendrick Lamar", "album": "To Pimp a Butterfly", "year": "2015", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music112/v4/b5/a6/91/b5a69171-5232-3d5b-9c15-8963802f83dd/15UMGIM15814.rgb.jpg/600x600bb.jpg", "bpm": 110, "palette": ["#00e0ff", "#0e2240"]},
      {"id": "dc_hiphop_5", "itunesId": 1442846328, "title": "Stronger", "artist": "Kanye West", "album": "Graduation", "year": "2007", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music128/v4/39/25/2d/39252d65-2d50-b991-0962-f7a98a761271/00602517483507.rgb.jpg/600x600bb.jpg", "bpm": 104, "palette": ["#facc15", "#261918"]},
      {"id": "dc_hiphop_6", "itunesId": 200588178, "title": "Shook Ones, Pt. II", "artist": "Mobb Deep", "album": "The Infamous", "year": "1995", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music/16/db/34/mzi.gwfwomxd.jpg/600x600bb.jpg", "bpm": 94, "palette": ["#f59e0b", "#141022"]},
      {"id": "dc_hiphop_7", "itunesId": 1440632660, "title": "99 Problems", "artist": "JAŸ-Z", "album": "The Black Album", "year": "2003", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music118/v4/37/52/4a/37524afd-9ebf-2ff7-086c-845bd199aaa6/00602498611197.rgb.jpg/600x600bb.jpg", "bpm": 96, "palette": ["#ff9f1c", "#291438"]},
      {"id": "dc_hiphop_8", "itunesId": 1536684150, "title": "Ms. Jackson", "artist": "Outkast", "album": "Stankonia", "year": "2000", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music114/v4/d6/21/fb/d621fbde-c099-6794-7102-2692f10c4dbb/886448814283.jpg/600x600bb.jpg", "bpm": 95, "palette": ["#ff3879", "#191038"]},
      {"id": "dc_hiphop_9", "itunesId": 1406109863, "title": "God's Plan", "artist": "Drake", "album": "Scorpion", "year": "2018", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/bb/6d/8f/bb6d8f67-6d04-10b5-dd62-eb5809ac54fc/00602567879152.rgb.jpg/600x600bb.jpg", "bpm": 77, "palette": ["#a855f7", "#1c0e3a"]},
      {"id": "dc_hiphop_10", "itunesId": 1440836236, "title": "Nuthin' but a \"G\" Thang (feat. Snoop Dogg)", "artist": "Dr. Dre", "album": "Straight Outta Compton (Music from the Motion Picture)", "year": "1992", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/b4/a3/19/b4a31958-0323-07de-dedc-38d321ee0f88/15UMGIM66228.rgb.jpg/600x600bb.jpg", "bpm": 95, "palette": ["#a855f7", "#1c0e3a"]}
    ]
  },
  {
    id:"rnb",
    label:"R&B & Soul",
    short:"R&B",
    era:"R&B",
    tracks:[
      {"id": "dc_rnb_1", "itunesId": 1440766128, "title": "Thinkin Bout You", "artist": "Frank Ocean", "album": "channel ORANGE", "year": "2012", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/04/f8/63/04f863fc-2852-604f-c910-a97ac069506b/12UMGIM40339.rgb.jpg/600x600bb.jpg", "bpm": 130, "palette": ["#a855f7", "#1c0e3a"]},
      {"id": "dc_rnb_2", "itunesId": 1276760748, "title": "Doo Wop (That Thing)", "artist": "Lauryn Hill", "album": "The Miseducation of Lauryn Hill", "year": "1998", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/09/6b/55/096b55c4-ee8f-23bd-df8f-0ca0821f3028/886446727189.jpg/600x600bb.jpg", "bpm": 100, "palette": ["#ff9f1c", "#291438"]},
      {"id": "dc_rnb_3", "itunesId": 157465470, "title": "Pony", "artist": "Ginuwine", "album": "Ginuwine... The Bachelor", "year": "1996", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/c2/13/f7/c213f7fe-d7dc-91f5-27ba-075c152120a3/074646768525.jpg/600x600bb.jpg", "bpm": 71, "palette": ["#a855f7", "#1c0e3a"]},
      {"id": "dc_rnb_4", "itunesId": 266809802, "title": "Say My Name", "artist": "Destiny's Child", "album": "The Writing's On the Wall", "year": "1999", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/c9/29/74/c92974ce-2bdd-4b86-a261-01adc901bb65/mzi.cmambura.jpg/600x600bb.jpg", "bpm": 138, "palette": ["#ff3879", "#191038"]},
      {"id": "dc_rnb_5", "itunesId": 270246724, "title": "Waterfalls", "artist": "TLC", "album": "CrazySexyCool", "year": "1994", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/14/a8/69/14a86912-841d-3cb8-cf55-0439b15c6cab/dj.mjduepez.jpg/600x600bb.jpg", "bpm": 86, "palette": ["#ff9f1c", "#291438"]},
      {"id": "dc_rnb_6", "itunesId": 386153729, "title": "My Boo", "artist": "Alicia Keys & USHER", "album": "Confessions (Expanded Edition)", "year": "2004", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/02/c6/e1/02c6e1cd-8d57-97b4-6ef1-77d2be004509/mzi.sjrqsmrq.jpg/600x600bb.jpg", "bpm": 86, "palette": ["#38bdf8", "#101d3b"]},
      {"id": "dc_rnb_7", "itunesId": 976362823, "title": "Let's Stay Together", "artist": "Al Green", "album": "Let's Stay Together", "year": "1972", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music112/v4/d8/ec/4f/d8ec4f92-0691-9151-1738-9fbe2e19a270/886445144888.jpg/600x600bb.jpg", "bpm": 102, "palette": ["#38bdf8", "#101d3b"]},
      {"id": "dc_rnb_8", "itunesId": 255343130, "title": "If I Ain't Got You", "artist": "Alicia Keys", "album": "The Diary of Alicia Keys", "year": "2003", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/c2/07/c6/c207c6ee-e3f1-cad2-1259-69a3ebd08b5c/828765571227.jpg/600x600bb.jpg", "bpm": 119, "palette": ["#38e589", "#0f2930"]},
      {"id": "dc_rnb_9", "itunesId": 561709114, "title": "Adorn", "artist": "Miguel", "album": "Kaleidoscope Dream", "year": "2012", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/a1/56/ac/a156acb2-068e-a616-3e56-86ca656c14ce/886443632943.jpg/600x600bb.jpg", "bpm": 89, "palette": ["#00e0ff", "#0e2240"]},
      {"id": "dc_rnb_10", "itunesId": 1658650499, "title": "Snooze", "artist": "SZA", "album": "SOS", "year": "2022", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music122/v4/62/93/13/6293132e-20ff-67ab-3d1f-96bb6797a6ba/196589564955.jpg/600x600bb.jpg", "bpm": 143, "palette": ["#a855f7", "#1c0e3a"]}
    ]
  },
  {
    id:"rock",
    label:"Rock & Alt",
    short:"Rock",
    era:"Rock",
    tracks:[
      {"id": "dc_rock_1", "itunesId": 362133505, "title": "Everlong", "artist": "Foo Fighters", "album": "The Colour And The Shape", "year": "1997", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/68/f5/86/68f586ca-a375-9965-a864-9e227e77ef5b/884977570328.jpg/600x600bb.jpg", "bpm": 158, "palette": ["#ff9f1c", "#291438"]},
      {"id": "dc_rock_2", "itunesId": 590431785, "title": "In the End", "artist": "LINKIN PARK", "album": "Hybrid Theory (Deluxe Edition)", "year": "2000", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/53/a7/7f/53a77fab-c54c-a57b-8130-248fc12d0c80/093624948995.jpg/600x600bb.jpg", "bpm": 105, "palette": ["#ff9f1c", "#291438"]},
      {"id": "dc_rock_3", "itunesId": 1572051818, "title": "Enter Sandman", "artist": "Metallica", "album": "Metallica (Deluxe Box Set)", "year": "1991", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/2e/94/95/2e9495d7-dfe3-ddc8-87ef-6ef797a60218/850007452056.png/600x600bb.jpg", "bpm": 123, "palette": ["#a855f7", "#1c0e3a"]},
      {"id": "dc_rock_4", "itunesId": 574050602, "title": "Back In Black", "artist": "AC/DC", "album": "Back In Black", "year": "1980", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/1e/14/58/1e145814-281a-58e0-3ab1-145f5d1af421/886443673441.jpg/600x600bb.jpg", "bpm": 94, "palette": ["#facc15", "#261918"]},
      {"id": "dc_rock_5", "itunesId": 947688104, "title": "Californication", "artist": "Red Hot Chili Peppers", "album": "Californication", "year": "1999", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music114/v4/07/87/66/078766a8-41b3-3e62-53ef-c30cf8f03e50/093624932130.jpg/600x600bb.jpg", "bpm": 96, "palette": ["#f43f5e", "#24102b"]},
      {"id": "dc_rock_6", "itunesId": 209388682, "title": "Welcome to the Black Parade", "artist": "My Chemical Romance", "album": "The Black Parade", "year": "2006", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/7e/ac/69/7eac6998-7fa4-f1ab-9601-e8b791c736fa/mzi.fbpszunc.jpg/600x600bb.jpg", "bpm": 97, "palette": ["#f43f5e", "#24102b"]},
      {"id": "dc_rock_7", "itunesId": 273714640, "title": "Chop Suey!", "artist": "System Of A Down", "album": "Toxicity", "year": "2001", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/82/51/52/825152b4-9423-b23b-c036-cc67ead732d4/888888046775.jpg/600x600bb.jpg", "bpm": 127, "palette": ["#ff9f1c", "#291438"]},
      {"id": "dc_rock_8", "itunesId": 663097965, "title": "Do I Wanna Know?", "artist": "Arctic Monkeys", "album": "AM", "year": "2013", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/69/9c/b5/699cb5d6-115c-ff73-9d26-e57ea4350d72/887828031795.png/600x600bb.jpg", "bpm": 85, "palette": ["#38e589", "#0f2930"]},
      {"id": "dc_rock_9", "itunesId": 1097861770, "title": "Paranoid Android", "artist": "Radiohead", "album": "OK Computer", "year": "1997", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music116/v4/07/60/ba/0760ba0f-148c-b18f-d0ff-169ee96f3af5/634904078164.png/600x600bb.jpg", "bpm": 163, "palette": ["#ff3879", "#191038"]},
      {"id": "dc_rock_10", "itunesId": 1160082180, "title": "Basket Case", "artist": "Green Day", "album": "Dookie", "year": "1994", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/88/83/e7/8883e74b-1b7c-0725-09de-21e4e00d54b5/093624915713.jpg/600x600bb.jpg", "bpm": 171, "palette": ["#f43f5e", "#24102b"]}
    ]
  },
  {
    id:"pop",
    label:"Pop Icons",
    short:"Pop",
    era:"Pop",
    tracks:[
      {"id": "dc_pop_1", "itunesId": 1442949238, "title": "Dancing On My Own", "artist": "Robyn", "album": "Body Talk, Pt. 1", "year": "2010", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/19/67/e0/1967e01e-a8c3-a4af-72f2-037e180b5684/00602527436630.rgb.jpg/600x600bb.jpg", "bpm": 117, "palette": ["#facc15", "#261918"]},
      {"id": "dc_pop_2", "itunesId": 697195462, "title": "One More Time", "artist": "Daft Punk", "album": "Discovery", "year": "2000", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/fd/4a/77/fd4a77db-0ebc-d043-41a2-f32fa1bb0fb4/dj.qrikkdwj.jpg/600x600bb.jpg", "bpm": 123, "palette": ["#00e0ff", "#0e2240"]},
      {"id": "dc_pop_3", "itunesId": 1476095084, "title": "Bad Romance", "artist": "Lady Gaga", "album": "The Fame Monster (Deluxe Edition)", "year": "2009", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music124/v4/1f/25/c4/1f25c4bf-7f7a-ff26-8769-20ab6052dadf/09UMGIM40719.rgb.jpg/600x600bb.jpg", "bpm": 119, "palette": ["#38bdf8", "#101d3b"]},
      {"id": "dc_pop_4", "itunesId": 83445997, "title": "Like a Prayer", "artist": "Madonna", "album": "Like a Prayer", "year": "1989", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music114/v4/20/3c/f5/203cf53d-689e-528f-29d7-ba33758254aa/mzi.rotbotfl.jpg/600x600bb.jpg", "bpm": 111, "palette": ["#38e589", "#0f2930"]},
      {"id": "dc_pop_5", "itunesId": 1468058171, "title": "Cruel Summer", "artist": "Taylor Swift", "album": "Lover", "year": "2019", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/49/3d/ab/493dab54-f920-9043-6181-80993b8116c9/19UMGIM53909.rgb.jpg/600x600bb.jpg", "bpm": 170, "palette": ["#ff3879", "#191038"]},
      {"id": "dc_pop_6", "itunesId": 716192601, "title": "Teenage Dream", "artist": "Katy Perry", "album": "Teenage Dream", "year": "2010", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music116/v4/c8/d3/42/c8d342af-26d9-3ec2-c511-e1eaf860e299/13UABIM57787.rgb.jpg/600x600bb.jpg", "bpm": 120, "palette": ["#facc15", "#261918"]},
      {"id": "dc_pop_7", "itunesId": 1441154437, "title": "Umbrella (feat. JAŸ-Z)", "artist": "Rihanna", "album": "Good Girl Gone Bad: Reloaded", "year": "2007", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/2b/c0/81/2bc081c8-25f0-ba43-d451-587a54613778/16UMGIM59202.rgb.jpg/600x600bb.jpg", "bpm": 174, "palette": ["#38bdf8", "#101d3b"]},
      {"id": "dc_pop_8", "itunesId": 275765380, "title": "Since U Been Gone", "artist": "Kelly Clarkson", "album": "Breakaway", "year": "2004", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/e3/7e/c5/e37ec5d7-725b-695c-333c-ee0deb5adcc6/dj.mveioodu.jpg/600x600bb.jpg", "bpm": 131, "palette": ["#a855f7", "#1c0e3a"]},
      {"id": "dc_pop_9", "itunesId": 295784137, "title": "Single Ladies (Put a Ring on It)", "artist": "Beyoncé", "album": "I AM...SASHA FIERCE (Deluxe Version)", "year": "2008", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/52/f9/76/52f976b0-016e-a3bf-1897-f69fb5d002d7/mzi.csyboqno.jpg/600x600bb.jpg", "bpm": 97, "palette": ["#38bdf8", "#101d3b"]},
      {"id": "dc_pop_10", "itunesId": 83371738, "title": "Vogue", "artist": "Madonna", "album": "I'm Breathless (Music from and Inspired By the Film Dick Tracy)", "year": "1990", "art": "https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/9a/c1/fd/9ac1fdc9-bc47-2ed9-f84a-a272caf5a6cf/mzi.rybubacs.jpg/600x600bb.jpg", "bpm": 116, "palette": ["#00e0ff", "#0e2240"]}
    ]
  }
];

const DAYCUT_TV_CATALOG = {"breaking_bad":{"id":"tv_breaking_bad","mediaType":"tv","itunesId":553068781,"title":"Breaking Bad","artist":"AMC · Crime Drama (2008)","themeTitle":"Breaking Bad - Main Title Theme (Extended)","themeArtist":"Dave Porter","spotifyQuery":"Breaking Bad - Main Title Theme (Extended) Dave Porter","album":"Breaking Bad (Original Score from the Television Series)","year":"2008","art":"https://m.media-amazon.com/images/M/MV5BMzU5ZGYzNmQtMTdhYy00OGRiLTg0NmQtYjVjNzliZTg1ZGE4XkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/9c/61/71/9c61717f-7a4f-bf2b-bb35-1d3242c6171a/mzaf_18044662754790952154.plus.aac.p.m4a","bpm":120,"palette":["#f59e0b","#18102b"]},"sopranos":{"id":"tv_sopranos","mediaType":"tv","itunesId":1774641929,"title":"The Sopranos","artist":"HBO · Crime Drama (1999)","themeTitle":"Woke up This Morning","themeArtist":"Alabama 3","spotifyQuery":"Woke up This Morning Alabama 3","album":"Exile on Coldharbour Lane","year":"1999","art":"https://m.media-amazon.com/images/M/MV5BZjYwNWQwOTMtMzYwOS00NTcxLWFhNTYtNGQ4YjdmYTcyNDFkXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/b6/79/30/b67930a2-1f51-b868-c323-d6f302fbfb44/mzaf_15782060638357607311.plus.aac.p.m4a","bpm":98,"palette":["#fb923c","#261215"]},"got":{"id":"tv_got","mediaType":"tv","itunesId":6796410851,"title":"Game of Thrones","artist":"HBO · Fantasy Drama (2011)","themeTitle":"Main Title (from Game of Thrones)","themeArtist":"Ramin Djawadi","spotifyQuery":"Main Title (from Game of Thrones) Ramin Djawadi","album":"House of the Dragon: Season 3 (Soundtrack from the HBO® Series)","year":"2011","art":"https://m.media-amazon.com/images/M/MV5BNGYxOGJkMjItZjVkZC00OGEzLWExNjktOTZmNGZhZmRlMTk2XkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/2b/1d/e5/2b1de5cf-3773-8034-1ae2-19ed67393a30/mzaf_3296248967584874336.plus.aac.p.m4a","bpm":85,"palette":["#f59e0b","#18102b"]},"stranger_things":{"id":"tv_stranger_things","mediaType":"tv","itunesId":1675560578,"title":"Stranger Things","artist":"Netflix · Sci-Fi (2016)","themeTitle":"Running Up That Hill (A Deal With God)","themeArtist":"Kate Bush","spotifyQuery":"Running Up That Hill (A Deal With God) Kate Bush","album":"Hounds of Love (2018 Remaster)","year":"2016","art":"https://m.media-amazon.com/images/M/MV5BMjEzMDAxOTUyMV5BMl5BanBnXkFtZTgwNzAxMzYzOTE@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/21/c0/a8/21c0a8a9-dadf-55e5-aeba-50dcc704a736/mzaf_5583157979505295580.plus.aac.p.m4a","bpm":108,"palette":["#eab308","#211912"]},"friends":{"id":"tv_friends","mediaType":"tv","itunesId":373221221,"title":"Friends","artist":"NBC · Sitcom (1994)","themeTitle":"I'll Be There for You (Theme from Friends)","themeArtist":"The Rembrandts","spotifyQuery":"I'll Be There for You (Theme from Friends) The Rembrandts","album":"The Rembrandts: L.P.","year":"1994","art":"https://m.media-amazon.com/images/M/MV5BOTU2YmM5ZjctOGVlMC00YTczLTljM2MtYjhlNGI5YWMyZjFkXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/d1/e4/9e/d1e49e0b-ff45-ed0e-fa77-5b6e9a5a7ecd/mzaf_10467587259594931193.plus.aac.p.m4a","bpm":136,"palette":["#ec4899","#240f24"]},"the_office":{"id":"tv_the_office","mediaType":"tv","itunesId":1834950017,"title":"The Office","artist":"NBC · Mockumentary (2005)","themeTitle":"Song From the Ninth Floor (Main Theme from The Paper)","themeArtist":"The Scrantones","spotifyQuery":"Song From the Ninth Floor (Main Theme from The Paper) The Scrantones","album":"Song From the Ninth Floor (Main Theme from The Paper) - Single","year":"2005","art":"https://m.media-amazon.com/images/M/MV5BZjQwYzBlYzUtZjhhOS00ZDQ0LWE0NzAtYTk4MjgzZTNkZWEzXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/57/7e/6e/577e6e8c-b643-35df-8f37-4668363f20b0/mzaf_7236577897404993186.plus.aac.p.m4a","bpm":124,"palette":["#a855f7","#1a0f33"]},"seinfeld":{"id":"tv_seinfeld","mediaType":"tv","itunesId":1572502517,"title":"Seinfeld","artist":"NBC · Sitcom (1989)","themeTitle":"Seinfeld Theme","themeArtist":"Jonathan Wolff","spotifyQuery":"Seinfeld Theme Jonathan Wolff","album":"Seinfeld (Original Television Soundtrack)","year":"1989","art":"https://m.media-amazon.com/images/M/MV5BMmRjNjZjN2ItN2FkYi00ZDg0LWExN2EtMTU2ODUwNWU1M2NhXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/d6/82/7a/d6827a40-b710-f4de-55ec-a8695a698957/mzaf_17585323688196130332.plus.aac.p.m4a","bpm":112,"palette":["#fb923c","#261215"]},"succession":{"id":"tv_succession","mediaType":"tv","itunesId":1500926127,"title":"Succession","artist":"HBO · Drama (2018)","themeTitle":"Succession (Main Title Theme)","themeArtist":"Nicholas Britell","spotifyQuery":"Succession (Main Title Theme) Nicholas Britell","album":"Succession: Season 1 (HBO Original Series Soundtrack)","year":"2018","art":"https://m.media-amazon.com/images/M/MV5BYTY4YTVkY2QtMjRmOS00YzliLWIxOWQtMTdkOTVkN2UzODNmXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/1a/56/0d/1a560db6-2ec9-e160-3bc5-bbb3bb9940ea/mzaf_10340756199296060404.plus.aac.p.m4a","bpm":96,"palette":["#ec4899","#240f24"]},"simpsons":{"id":"tv_simpsons","mediaType":"tv","itunesId":6833198379,"title":"The Simpsons","artist":"FOX · Animated Sitcom (1989)","themeTitle":"The Simpsons: Main Theme (Arr. Ducros for Cello and Piano)","themeArtist":"Danny Elfman, Gautier Capuçon & Jérôme Ducros","spotifyQuery":"The Simpsons: Main Theme (Arr. Ducros for Cello and Piano) Danny Elfman, Gautier Capuçon & Jérôme Ducros","album":"Danny Elfman: Cello Concerto & Film Music","year":"1989","art":"https://m.media-amazon.com/images/M/MV5BNTU2OWE0YWYtMjRlMS00NTUwLWJmZWUtODFhNzJiMGJlMzI3XkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/0f/76/e2/0f76e2fc-d811-7724-03e4-f928648465e1/mzaf_7435766398235415370.plus.aac.p.m4a","bpm":162,"palette":["#ef4444","#1b0d1e"]},"twin_peaks":{"id":"tv_twin_peaks","mediaType":"tv","itunesId":374382372,"title":"Twin Peaks","artist":"ABC · Mystery Drama (1990)","themeTitle":"Twin Peaks Theme","themeArtist":"Angelo Badalamenti","spotifyQuery":"Twin Peaks Theme Angelo Badalamenti","album":"Twin Peaks (Soundtrack From)","year":"1990","art":"https://m.media-amazon.com/images/M/MV5BMTExNzk2NjcxNTNeQTJeQWpwZ15BbWU4MDcxOTczOTIx._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/85/e3/3d/85e33d82-6a63-0117-5907-931677ba10e3/mzaf_17387001389429707570.plus.aac.p.m4a","bpm":82,"palette":["#10b981","#0b2421"]},"cheers":{"id":"tv_cheers","mediaType":"tv","itunesId":7197543,"title":"Cheers","artist":"NBC · Sitcom (1982)","themeTitle":"Where Everybody Knows Your Name (Cheers Theme)","themeArtist":"Gary Portnoy","spotifyQuery":"Where Everybody Knows Your Name (Cheers Theme) Gary Portnoy","album":"Keeper","year":"1982","art":"https://m.media-amazon.com/images/M/MV5BNGFjY2QwM2QtZGI3Yi00MzM3LTliOGUtZDJhNzVhMGNmN2ZjXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview125/v4/fb/2e/65/fb2e6526-0bd7-d34a-4ff0-9f752c5fa63c/mzaf_9074660708503435870.plus.aac.p.m4a","bpm":110,"palette":["#fb923c","#261215"]},"knight_rider":{"id":"tv_knight_rider","mediaType":"tv","itunesId":1528121767,"title":"Knight Rider","artist":"NBC · Action (1982)","themeTitle":"Main Title (from the Television Series \"Knight Rider\")","themeArtist":"Stu Phillips","spotifyQuery":"Main Title (from the Television Series \"Knight Rider\") Stu Phillips","album":"Knight Rider (Original Television Soundtrack)","year":"1982","art":"https://m.media-amazon.com/images/M/MV5BZjlmZmMwN2MtOWU5OC00ZTE3LThiNjctNTFmYmQyNzM2NzY3XkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/f9/1d/98/f91d98d5-1077-3848-8018-1bc39a27e3b5/mzaf_14486425087492367701.plus.aac.p.m4a","bpm":118,"palette":["#eab308","#211912"]},"miami_vice":{"id":"tv_miami_vice","mediaType":"tv","itunesId":1604292364,"title":"Miami Vice","artist":"NBC · Crime Drama (1984)","themeTitle":"Miami Vice Theme","themeArtist":"Jan Hammer","spotifyQuery":"Miami Vice Theme Jan Hammer","album":"Escape From Television","year":"1984","art":"https://m.media-amazon.com/images/M/MV5BY2FmZWMxNWMtNTVkZC00ZTcwLTgyMjAtZjJlNjZlYzM0MDA5XkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/ea/81/cf/ea81cf16-457c-19d5-4fed-9012aa522a4d/mzaf_47423083848699845.plus.aac.p.m4a","bpm":112,"palette":["#10b981","#0b2421"]},"golden_girls":{"id":"tv_golden_girls","mediaType":"tv","itunesId":1455947637,"title":"The Golden Girls","artist":"NBC · Sitcom (1985)","themeTitle":"The Golden Girls Theme","themeArtist":"Greatest TV Theme Songs","spotifyQuery":"The Golden Girls Theme Greatest TV Theme Songs","album":"The Golden Girls Theme - Single","year":"1985","art":"https://m.media-amazon.com/images/M/MV5BOGM0ODkzNWUtYjIxNC00ZTdlLTg1MGEtNmExNjQ0YmYxZGFkXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/39/92/30/39923082-49a6-cadd-15d1-f502861e1962/mzaf_13866730636201238348.plus.aac.p.m4a","bpm":104,"palette":["#eab308","#211912"]},"full_house":{"id":"tv_full_house","mediaType":"tv","itunesId":1455252355,"title":"Full House","artist":"ABC · Family Sitcom (1987)","themeTitle":"Everywhere You Look (The Fuller House Theme)","themeArtist":"Carly Rae Jepsen","spotifyQuery":"Everywhere You Look (The Fuller House Theme) Carly Rae Jepsen","album":"Everywhere You Look (The Fuller House Theme) - Single","year":"1987","art":"https://m.media-amazon.com/images/M/MV5BZGQ3OTY3OGQtYzZlZS00YWZjLTgwYzMtZjg4YmY0Y2U1ZDg4XkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/8b/4a/72/8b4a726f-45e7-3014-2bce-6fc6df1ea962/mzaf_13212613931314357680.plus.aac.p.m4a","bpm":120,"palette":["#eab308","#211912"]},"ducktales":{"id":"tv_ducktales","mediaType":"tv","itunesId":1789349943,"title":"DuckTales","artist":"Syndicated · Animation (1987)","themeTitle":"DuckTales ( TV-Theme)","themeArtist":"Kontrollverlust & Mark Clifford Mueller","spotifyQuery":"DuckTales ( TV-Theme) Kontrollverlust & Mark Clifford Mueller","album":"DuckTales (Music from the Original TV Series) - EP","year":"1987","art":"https://m.media-amazon.com/images/M/MV5BZmRjNWJiYzUtNzY2Yi00YzgwLWFhYTQtYWU2NzkyM2M5YTEyXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/d4/5a/73/d45a7398-7ac7-0fe3-56a3-48904b62fa37/mzaf_17724508691070177916.plus.aac.p.m4a","bpm":142,"palette":["#10b981","#0b2421"]},"tmnt_87":{"id":"tv_tmnt_87","mediaType":"tv","itunesId":1044277995,"title":"Teenage Mutant Ninja Turtles","artist":"Syndicated · Action Toon (1987)","themeTitle":"Teenage Mutant Ninja Turtles Cartoon Opening Theme (1987)","themeArtist":"Teenage Mutant Ninja Turtles","spotifyQuery":"Teenage Mutant Ninja Turtles Cartoon Opening Theme (1987) Teenage Mutant Ninja Turtles","album":"Let's Kick Shell! - EP","year":"1987","art":"https://m.media-amazon.com/images/M/MV5BZDNiZDk0M2ItNWM4Zi00YjQ0LWJjOGItMDFlMmQ2NTcwZTcxXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/d3/ee/8f/d3ee8f3c-b804-0ce4-660a-a192d92a869d/mzaf_16726094752305918425.plus.aac.p.m4a","bpm":146,"palette":["#eab308","#211912"]},"saved_bell":{"id":"tv_saved_bell","mediaType":"tv","itunesId":1812524941,"title":"Saved by the Bell","artist":"NBC · Teen Sitcom (1989)","themeTitle":"Saved By the Bell","themeArtist":"TV Theme Players","spotifyQuery":"Saved By the Bell TV Theme Players","album":"90s TV Themes","year":"1989","art":"https://m.media-amazon.com/images/M/MV5BNzEzMzM2ODc1Ml5BMl5BanBnXkFtZTcwMTg2MjAzMQ@@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/9e/a5/35/9ea535e9-b7ba-ed03-6324-c9b34b459426/mzaf_15380372715590130851.plus.aac.p.m4a","bpm":138,"palette":["#38bdf8","#0c1e3a"]},"fresh_prince":{"id":"tv_fresh_prince","mediaType":"tv","itunesId":309484327,"title":"The Fresh Prince of Bel-Air","artist":"NBC · Sitcom (1990)","themeTitle":"The Fresh Prince of Bel Air (Theme from NBC's The Fresh Prince Of Bel Air)","themeArtist":"DJ Jazzy Jeff & The Fresh Prince","spotifyQuery":"The Fresh Prince of Bel Air (Theme from NBC's The Fresh Prince Of Bel Air) DJ Jazzy Jeff & The Fresh Prince","album":"DJ Jazzy Jeff & The Fresh Prince: Greatest Hits","year":"1990","art":"https://m.media-amazon.com/images/M/MV5BYzhlMDVmNTgtZjkwOS00NGYwLTllMWEtYjY2OWNkMDliMTAyXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/d3/49/b9/d349b96e-a4cb-595c-d5a7-c0d04b38c57c/mzaf_17406086252815633623.plus.aac.p.m4a","bpm":104,"palette":["#a855f7","#1a0f33"]},"x_files":{"id":"tv_x_files","mediaType":"tv","itunesId":1443509406,"title":"The X-Files","artist":"FOX · Sci-Fi Mystery (1993)","themeTitle":"X-Files (UNKLE Variation On a Theme)","themeArtist":"Mark Snow","spotifyQuery":"X-Files (UNKLE Variation On a Theme) Mark Snow","album":"The X-Files: I Want to Believe (Original Motion Picture Soundtrack)","year":"1993","art":"https://m.media-amazon.com/images/M/MV5BNzg3ODVhZWEtYmI0MC00NDQ0LWEyNGYtM2M0MTRhZTZmMjU3XkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/8d/30/86/8d3086ba-8c3e-5010-08d1-cdf5576cc8c5/mzaf_6727849778220340917.plus.aac.p.m4a","bpm":105,"palette":["#a855f7","#1a0f33"]},"evangelion":{"id":"tv_evangelion","mediaType":"tv","itunesId":1500836562,"title":"Neon Genesis Evangelion","artist":"TV Tokyo · Mecha Anime (1995)","themeTitle":"A Cruel Angel's Thesis (Director's Edit Version)","themeArtist":"Yoko Takahashi","spotifyQuery":"A Cruel Angel's Thesis (Director's Edit Version) Yoko Takahashi","album":"Neon Genesis Evangelion (Original Series Soundtrack)","year":"1995","art":"https://m.media-amazon.com/images/M/MV5BZjZjZGI3ZDQtODNmZC00NjE0LTlmYTUtOTljMWI2YjNmMTQ0XkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/bc/73/1b/bc731b20-2b4a-aa0a-08e3-cdead8d612bf/mzaf_2050640833676529854.plus.aac.p.m4a","bpm":128,"palette":["#38bdf8","#0c1e3a"]},"buffy":{"id":"tv_buffy","mediaType":"tv","itunesId":784767822,"title":"Buffy the Vampire Slayer","artist":"The WB · Fantasy (1997)","themeTitle":"Buffy the Vampire Slayer","themeArtist":"TV Tunesters","spotifyQuery":"Buffy the Vampire Slayer TV Tunesters","album":"TV's Greatest Themes: 90's (Deluxe Edition)","year":"1997","art":"https://m.media-amazon.com/images/M/MV5BMDk4MGVkNDAtZjQwZi00MDc3LWE4MmEtY2YyODQ2NDQyMjgxXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/7e/42/40/7e4240c9-ddb7-86dd-8e1f-cb6ad59c8968/mzaf_314095937721039297.plus.aac.p.m4a","bpm":156,"palette":["#ef4444","#1b0d1e"]},"pokemon":{"id":"tv_pokemon","mediaType":"tv","itunesId":1317448793,"title":"Pokemon","artist":"Animation · Adventure (1997)","themeTitle":"Pokémon Theme-New Studio Recording","themeArtist":"Jason Paige","spotifyQuery":"Pokémon Theme-New Studio Recording Jason Paige","album":"Pokémon Theme-New Studio Recording - Single","year":"1997","art":"https://m.media-amazon.com/images/M/MV5BMzE0ZDU1MzQtNTNlYS00YjNlLWE2ODktZmFmNDYzMTBlZTBmXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/71/42/13/714213ec-a4ac-9172-3a0d-d1ad5733d58a/mzaf_5797999801456200509.plus.aac.p.m4a","bpm":148,"palette":["#a855f7","#1a0f33"]},"cowboy_bebop":{"id":"tv_cowboy_bebop","mediaType":"tv","itunesId":1521453384,"title":"Cowboy Bebop","artist":"Adult Swim · Sci-Fi Anime (1998)","themeTitle":"Tank!","themeArtist":"SEATBELTS","spotifyQuery":"Tank! SEATBELTS","album":"COWBOY BEBOP (Original Motion Picture Soundtrack)","year":"1998","art":"https://m.media-amazon.com/images/M/MV5BMTU3ZTdiOGQtYmYwYy00OGM5LThmNjMtZGJmNTVlZjk1ZmEyXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/5c/c4/94/5cc494a0-7e75-79cf-e48b-b100cbdd174e/mzaf_15399371244227236105.plus.aac.p.m4a","bpm":156,"palette":["#ef4444","#1b0d1e"]},"spongebob":{"id":"tv_spongebob","mediaType":"tv","itunesId":323049096,"title":"SpongeBob SquarePants","artist":"Nickelodeon · Animation (1999)","themeTitle":"SpongeBob SquarePants Theme Song","themeArtist":"SpongeBob SquarePants","spotifyQuery":"SpongeBob SquarePants Theme Song SpongeBob SquarePants","album":"Spongebob's Greatest Hits (From the Nickelodeon Show \"Spongebob\")","year":"1999","art":"https://m.media-amazon.com/images/M/MV5BMTY2NGUzMWItYjE3Zi00YWFiLTlmYzYtMjYwZjM3YWMxMDRiXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/68/a7/b3/68a7b350-2426-ee0d-9175-c6bff16a3f8f/mzaf_14369287344328710199.plus.aac.p.m4a","bpm":136,"palette":["#38bdf8","#0c1e3a"]},"curb":{"id":"tv_curb","mediaType":"tv","itunesId":1083718101,"title":"Curb Your Enthusiasm","artist":"HBO · Comedy (2000)","themeTitle":"Frolic (Theme from \"Curb Your Enthusiasm\" TV Show)","themeArtist":"Luciano Michelini","spotifyQuery":"Frolic (Theme from \"Curb Your Enthusiasm\" TV Show) Luciano Michelini","album":"Frolic (Theme from \"Curb Your Enthusiasm\" TV Show) - Single","year":"2000","art":"https://m.media-amazon.com/images/M/MV5BZmFiZDY2ZDItZDliOC00Y2JhLTliMWYtODkzMTA0YmIwZDA3XkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/20/b4/33/20b43308-990d-c2c9-e99b-9cfb6cc8a629/mzaf_2892974892415265225.plus.aac.p.m4a","bpm":118,"palette":["#10b981","#0b2421"]},"scrubs":{"id":"tv_scrubs","mediaType":"tv","itunesId":1444166874,"title":"Scrubs","artist":"NBC · Medical Comedy (2001)","themeTitle":"Superman","themeArtist":"Lazlo Bane","spotifyQuery":"Superman Lazlo Bane","album":"Scrubs (Original Television Soundtrack)","year":"2001","art":"https://m.media-amazon.com/images/M/MV5BMWQ3ZmEwYmUtYWRhMS00OTllLTlkMzgtM2Q3MWFjOTI4MDE5XkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview125/v4/0e/7a/81/0e7a8140-c4be-4349-f090-ca5275307c62/mzaf_14106798017072802250.plus.aac.p.m4a","bpm":122,"palette":["#10b981","#0b2421"]},"the_wire":{"id":"tv_the_wire","mediaType":"tv","itunesId":1695183593,"title":"The Wire","artist":"HBO · Crime Drama (2002)","themeTitle":"Way Down In The Hole (2023 Remaster)","themeArtist":"Tom Waits","spotifyQuery":"Way Down In The Hole (2023 Remaster) Tom Waits","album":"Frank’s Wild Years (2023 Remaster)","year":"2002","art":"https://m.media-amazon.com/images/M/MV5BYjIxZTMwZmUtOTUzYS00YmU2LWJhNDAtNzA2NDg0NDA0MjVkXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/08/9f/fb/089ffbef-3c85-5237-c582-4f326e33d1c1/mzaf_831304915794067250.plus.aac.p.m4a","bpm":94,"palette":["#10b981","#0b2421"]},"naruto":{"id":"tv_naruto","mediaType":"tv","itunesId":1089186523,"title":"Naruto","artist":"TV Tokyo · Anime (2002)","themeTitle":"Blue Bird","themeArtist":"Ikimonogakari","spotifyQuery":"Blue Bird Ikimonogakari","album":"Chou Ikimonobakari Tennen Kinen Members Best Selection","year":"2002","art":"https://m.media-amazon.com/images/M/MV5BZTNjOWI0ZTAtOGY1OS00ZGU0LWEyOWYtMjhkYjdlYmVjMDk2XkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/9a/a5/c3/9aa5c3d6-b763-a852-e3f2-60f5270f196e/mzaf_13214537326205111491.plus.aac.p.m4a","bpm":150,"palette":["#ef4444","#1b0d1e"]},"lost":{"id":"tv_lost","mediaType":"tv","itunesId":1415197764,"title":"Lost","artist":"ABC · Sci-Fi Mystery (2004)","themeTitle":"Make Your Own Kind of Music","themeArtist":"Cass Elliot","spotifyQuery":"Make Your Own Kind of Music Cass Elliot","album":"Mama's Big Ones","year":"2004","art":"https://m.media-amazon.com/images/M/MV5BZmZhY2ViYzYtMTQ0NS00NDcyLWIxZTYtMGUyODE0NDA0NmNkXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/8d/df/6e/8ddf6ee3-ac37-ebc4-2c16-bbf0f366490a/mzaf_5244476634022146881.plus.aac.p.m4a","bpm":114,"palette":["#10b981","#0b2421"]},"always_sunny":{"id":"tv_always_sunny","mediaType":"tv","itunesId":6768778081,"title":"It's Always Sunny in Philadelphia","artist":"FXX · Sitcom (2005)","themeTitle":"Temptation Sensation (Main Title)","themeArtist":"Heinz Kiessling","spotifyQuery":"Temptation Sensation (Main Title) Heinz Kiessling","album":"It's Always Sunny In Philadelphia (Music From The Original FX Series)","year":"2005","art":"https://m.media-amazon.com/images/M/MV5BZjkxZWUzNGEtNWFjZi00MDJmLWI2ODctMDRiZTdhY2RiNmZkXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/09/4b/24/094b2409-0338-9757-c5a4-858fa49ceb76/mzaf_1221986239709746034.plus.aac.p.m4a","bpm":128,"palette":["#eab308","#211912"]},"himym":{"id":"tv_himym","mediaType":"tv","itunesId":1506688697,"title":"How I Met Your Mother","artist":"CBS · Sitcom (2005)","themeTitle":"Hey Beautiful (From \"How I Met Your Mother\"/Theme)","themeArtist":"The Solids","spotifyQuery":"Hey Beautiful (From \"How I Met Your Mother\"/Theme) The Solids","album":"How I Met Your Music (Original Songs from the Hit Series \"How I Met Your Mother\")","year":"2005","art":"https://m.media-amazon.com/images/M/MV5BNjg1MDQ5MjQ2N15BMl5BanBnXkFtZTYwNjI5NjA3._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/4b/1c/c4/4b1cc426-276b-10b7-850a-1821acd609f0/mzaf_5309022754103130642.plus.aac.p.m4a","bpm":132,"palette":["#ec4899","#240f24"]},"avatar_tla":{"id":"tv_avatar_tla","mediaType":"tv","itunesId":666000050,"title":"Avatar: The Last Airbender","artist":"Nickelodeon · Fantasy (2005)","themeTitle":"Being Patient / Beifong's Sacrifice","themeArtist":"Jeremy Zuckerman","spotifyQuery":"Being Patient / Beifong's Sacrifice Jeremy Zuckerman","album":"The Legend of Korra (Original Music from Book One)","year":"2005","art":"https://m.media-amazon.com/images/M/MV5BMDMwMThjYWYtY2Q2OS00OGM2LTlkODQtNDJlZTZmMjAyYmFhXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/c4/e8/55/c4e8554c-91dc-c902-8dca-6f91bd8e6350/mzaf_2183524173582043924.plus.aac.p.m4a","bpm":90,"palette":["#10b981","#0b2421"]},"mad_men":{"id":"tv_mad_men","mediaType":"tv","itunesId":1833094991,"title":"Mad Men","artist":"AMC · Period Drama (2007)","themeTitle":"A Beautiful Mine","themeArtist":"RJD2","spotifyQuery":"A Beautiful Mine RJD2","album":"Mad Men: On the Rocks (Music from the Television Series)","year":"2007","art":"https://m.media-amazon.com/images/M/MV5BYTNjNjc5OWQtYjMxNC00MzEwLWIxM2UtNjU3NzhkNjZmNGI3XkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/c1/12/88/c1128834-8f96-5694-6adb-9d281c24b6b2/mzaf_323824969569783606.plus.aac.p.m4a","bpm":94,"palette":["#fb923c","#261215"]},"parks_rec":{"id":"tv_parks_rec","mediaType":"tv","itunesId":1750594975,"title":"Parks and Recreation","artist":"NBC · Sitcom (2009)","themeTitle":"5,000 Candles In the Wind (Bye Bye Li'l Sebastian)","themeArtist":"Mouse Rat","spotifyQuery":"5,000 Candles In the Wind (Bye Bye Li'l Sebastian) Mouse Rat","album":"5,000 Candles In the Wind (Bye Bye Li'l Sebastian) - Single","year":"2009","art":"https://m.media-amazon.com/images/M/MV5BNDlhMzAwNTAtNTk2NS00MTdkLWE3ZWYtMDU0MTFiYmU2ZTc0XkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/12/be/fe/12befee7-c1bb-6178-a28d-cddb2bd1e70d/mzaf_13465003965460669168.plus.aac.p.m4a","bpm":126,"palette":["#38bdf8","#0c1e3a"]},"community":{"id":"tv_community","mediaType":"tv","itunesId":391832415,"title":"Community","artist":"NBC · Sitcom (2009)","themeTitle":"At Least It Was Here (\"Community\" Main Title)","themeArtist":"The 88","spotifyQuery":"At Least It Was Here (\"Community\" Main Title) The 88","album":"Community (Music from the Original Television Series)","year":"2009","art":"https://m.media-amazon.com/images/M/MV5BOGIwYzNmYTktZWExZC00MzAyLTk4NTItODgwZmIyNWZhNDEyXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/2b/74/52/2b74524c-060f-2c6d-1697-29f555c8d7f9/mzaf_16220857339704879357.plus.aac.p.m4a","bpm":138,"palette":["#ef4444","#1b0d1e"]},"adventure_time":{"id":"tv_adventure_time","mediaType":"tv","itunesId":1516720543,"title":"Adventure Time","artist":"Cartoon Network · Animation (2010)","themeTitle":"Island Song (Come Along with Me)","themeArtist":"Adventure Time","spotifyQuery":"Island Song (Come Along with Me) Adventure Time","album":"Adventure Time: Come Along with Me (Original Soundtrack)","year":"2010","art":"https://m.media-amazon.com/images/M/MV5BMjkxMzIwNmQtMzM5Ni00YWJiLTg4YjQtNjBiN2IxMjZhMGQ2XkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/0c/bb/2f/0cbb2fbe-2484-10bf-c995-9ea436e1aba1/mzaf_6612739029317642717.plus.aac.p.m4a","bpm":112,"palette":["#ec4899","#240f24"]},"gravity_falls":{"id":"tv_gravity_falls","mediaType":"tv","itunesId":1445287659,"title":"Gravity Falls","artist":"Disney · Mystery Toon (2012)","themeTitle":"Gravity Falls Main Title Theme (from \"Gravity Falls\")","themeArtist":"Brad Breeck","spotifyQuery":"Gravity Falls Main Title Theme (from \"Gravity Falls\") Brad Breeck","album":"Gravity Falls Main Title Theme (from \"Gravity Falls\") - Single","year":"2012","art":"https://m.media-amazon.com/images/M/MV5BMTEzNDc3MDQ2NzNeQTJeQWpwZ15BbWU4MDYzMzUwMDIx._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/58/d2/14/58d21412-04e8-540e-5988-581f85d3caeb/mzaf_4332602561320700638.plus.aac.p.m4a","bpm":134,"palette":["#fb923c","#261215"]},"b99":{"id":"tv_b99","mediaType":"tv","itunesId":283567164,"title":"Brooklyn Nine-Nine","artist":"NBC/FOX · Sitcom (2013)","themeTitle":"I Want It That Way","themeArtist":"Backstreet Boys","spotifyQuery":"I Want It That Way Backstreet Boys","album":"Millennium","year":"2013","art":"https://m.media-amazon.com/images/M/MV5BNzBiODQxZTUtNjc0MC00Yzc1LThmYTMtN2YwYTU3NjgxMmI4XkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/12/cd/f8/12cdf81c-f174-cd45-9a56-9b2388df9e63/mzaf_2642298639219088626.plus.aac.p.m4a","bpm":99,"palette":["#a855f7","#1a0f33"]},"aot":{"id":"tv_aot","mediaType":"tv","itunesId":1606345338,"title":"Attack on Titan","artist":"Anime · Dark Fantasy (2013)","themeTitle":"The Rumbling","themeArtist":"SiM","spotifyQuery":"The Rumbling SiM","album":"The Rumbling - Single","year":"2013","art":"https://m.media-amazon.com/images/M/MV5BZjliODY5MzQtMmViZC00MTZmLWFhMWMtMjMwM2I3OGY1MTRiXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/42/81/ee/4281ee26-10b9-b596-0b33-eede676753eb/mzaf_11152246900383586621.plus.aac.p.m4a","bpm":142,"palette":["#a855f7","#1a0f33"]},"peaky_blinders":{"id":"tv_peaky_blinders","mediaType":"tv","itunesId":1878167294,"title":"Peaky Blinders","artist":"BBC · Crime Drama (2013)","themeTitle":"Red Right Hand (Immortal)","themeArtist":"Nick Cave","spotifyQuery":"Red Right Hand (Immortal) Nick Cave","album":"Peaky Blinders - The Immortal Man (Soundtrack from the Netflix Film)","year":"2013","art":"https://m.media-amazon.com/images/M/MV5BOGM0NGY3ZmItOGE2ZC00OWIxLTk0N2EtZWY4Yzg3ZDlhNGI3XkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/17/f7/6c/17f76cb2-edcf-1f9a-36e1-91d22aed1cf4/mzaf_650125541615225564.plus.aac.p.m4a","bpm":114,"palette":["#eab308","#211912"]},"bojack":{"id":"tv_bojack","mediaType":"tv","itunesId":1274656057,"title":"BoJack Horseman","artist":"Netflix · Comedy Drama (2014)","themeTitle":"Back In the 90's","themeArtist":"GROUPLOVE","spotifyQuery":"Back In the 90's GROUPLOVE","album":"BoJack Horseman (Music from the Netflix Original Series)","year":"2014","art":"https://m.media-amazon.com/images/M/MV5BZmMwMDlkNTEtMmQzZS00ODQ0LWJlZmItOTgwYWMwZGM4MzFiXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/86/ab/b7/86abb7f7-7dcb-46cd-a4bd-5db393c937e9/mzaf_16305256145519627192.plus.aac.p.m4a","bpm":104,"palette":["#ef4444","#1b0d1e"]},"true_detective":{"id":"tv_true_detective","mediaType":"tv","itunesId":804851816,"title":"True Detective","artist":"HBO · Crime Anthology (2014)","themeTitle":"Far From Any Road (Main Title Theme from \"True Detective\")","themeArtist":"The Handsome Family","spotifyQuery":"Far From Any Road (Main Title Theme from \"True Detective\") The Handsome Family","album":"Far From Any Road (Main Title Theme from \"True Detective\") - Single","year":"2014","art":"https://m.media-amazon.com/images/M/MV5BYjgwYzA1NWMtNDYyZi00ZGQyLWI5NTktMDYwZjE2OTIwZWEwXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/80/9d/ff/809dff65-b43b-10b5-ea0e-e43609eb3e1b/mzaf_2683615860320656501.plus.aac.p.m4a","bpm":96,"palette":["#a855f7","#1a0f33"]},"bcs":{"id":"tv_bcs","mediaType":"tv","itunesId":1816013505,"title":"Better Call Saul","artist":"AMC · Crime Drama (2015)","themeTitle":"Better Call Saul Main Title Theme (Extended)","themeArtist":"Little Barrie","spotifyQuery":"Better Call Saul Main Title Theme (Extended) Little Barrie","album":"Better Call Saul: Season 1 (Original Television Soundtrack)","year":"2015","art":"https://m.media-amazon.com/images/M/MV5BMTAxOTQ0MjUzMzJeQTJeQWpwZ15BbWU4MDY0NTAxNzMx._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/3e/a6/61/3ea661b8-94ef-6f20-3512-ef2051d42b82/mzaf_6778708606576780725.plus.aac.p.m4a","bpm":112,"palette":["#eab308","#211912"]},"narcos":{"id":"tv_narcos","mediaType":"tv","itunesId":1441988708,"title":"Narcos","artist":"Netflix · Crime Drama (2015)","themeTitle":"Tuyo (Narcos Theme)","themeArtist":"Rodrigo Amarante","spotifyQuery":"Tuyo (Narcos Theme) Rodrigo Amarante","album":"Tuyo (Narcos Theme) [Extended Version] [A Netflix Original Series Soundtrack] - Single","year":"2015","art":"https://m.media-amazon.com/images/M/MV5BNzQwOTcwMzIwN15BMl5BanBnXkFtZTgwMjYxMTA0NjE@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/7a/8c/a5/7a8ca5c1-7a64-e96e-bed9-c4fa079a9141/mzaf_13979939506381741705.plus.aac.p.m4a","bpm":92,"palette":["#f59e0b","#18102b"]},"atlanta":{"id":"tv_atlanta","mediaType":"tv","itunesId":1771719335,"title":"Atlanta","artist":"FX · Surreal Comedy (2016)","themeTitle":"Me and Your Mama","themeArtist":"Childish Gambino","spotifyQuery":"Me and Your Mama Childish Gambino","album":"\"Awaken, My Love!\"","year":"2016","art":"https://m.media-amazon.com/images/M/MV5BMDAzMDdkZmEtN2QxMi00NGQ2LTg3MTEtYTBlMmNmYmJjOTc1XkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/57/c7/c3/57c7c31f-ab47-0135-ddcf-174f8428bcd2/mzaf_11827603781619567780.plus.aac.p.m4a","bpm":96,"palette":["#a855f7","#1a0f33"]},"mandalorian":{"id":"tv_mandalorian","mediaType":"tv","itunesId":1486687344,"title":"The Mandalorian","artist":"Disney+ · Sci-Fi (2019)","themeTitle":"The Mandalorian","themeArtist":"Ludwig Göransson","spotifyQuery":"The Mandalorian Ludwig Göransson","album":"The Mandalorian: Chapter 1 (Original Score)","year":"2019","art":"https://m.media-amazon.com/images/M/MV5BNjgxZGM0OWUtZGY1MS00MWRmLTk2N2ItYjQyZTI1OThlZDliXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/7f/7f/06/7f7f0624-697c-a5a6-28ba-0315c7565139/mzaf_6538370982614567471.plus.aac.p.m4a","bpm":98,"palette":["#eab308","#211912"]},"ted_lasso":{"id":"tv_ted_lasso","mediaType":"tv","itunesId":1534329463,"title":"Ted Lasso","artist":"Apple TV+ · Comedy (2020)","themeTitle":"Ted Lasso Theme","themeArtist":"Marcus Mumford & Tom Howe","spotifyQuery":"Ted Lasso Theme Marcus Mumford & Tom Howe","album":"Ted Lasso: Season 1 (Apple TV+ Original Series Soundtrack)","year":"2020","art":"https://m.media-amazon.com/images/M/MV5BM2ZlYTU0YWUtMzY4OC00N2JkLTk1ZGQtN2UxNWJhMTBkMzM4XkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/25/ac/68/25ac684d-574f-3768-a767-7705bb197b45/mzaf_6143769278631126582.plus.aac.p.m4a","bpm":122,"palette":["#ec4899","#240f24"]},"white_lotus":{"id":"tv_white_lotus","mediaType":"tv","itunesId":1655948361,"title":"The White Lotus","artist":"HBO · Satire Drama (2021)","themeTitle":"Renaissance (Main Title Theme)","themeArtist":"Cristobal Tapia De Veer","spotifyQuery":"Renaissance (Main Title Theme) Cristobal Tapia De Veer","album":"The White Lotus: Season 2 (Soundtrack from the HBO® Original Series)","year":"2021","art":"https://m.media-amazon.com/images/M/MV5BZmM1MGM0MDQtZTAzNy00ZGJkLWI4MDUtNjBmMzdhYjhlM2QwXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/92/40/b2/9240b266-4e53-cacb-e6a6-179865f8b14a/mzaf_9825819818819959932.plus.aac.p.m4a","bpm":116,"palette":["#ef4444","#1b0d1e"]},"arcane":{"id":"tv_arcane","mediaType":"tv","itunesId":6763663569,"title":"Arcane","artist":"Netflix · Sci-Fi Animation (2021)","themeTitle":"Enemy (Opening Title Version)","themeArtist":"Imagine Dragons, JID, Arcane & League of Legends Music","spotifyQuery":"Enemy (Opening Title Version) Imagine Dragons, JID, Arcane & League of Legends Music","album":"Arcane League of Legends: Season 2 Original Soundtrack (Extended Edition)","year":"2021","art":"https://m.media-amazon.com/images/M/MV5BYjA2NzhlMDItNWRmZC00MzRjLWE3ZjAtZjBlZDAwOWY2ODdjXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/46/8f/4c/468f4c46-daac-2211-aa13-e6220b857ad4/mzaf_1799798644621965576.plus.aac.p.m4a","bpm":77,"palette":["#fb923c","#261215"]},"squid_game":{"id":"tv_squid_game","mediaType":"tv","itunesId":1585115804,"title":"Squid Game","artist":"Netflix · Survival Thriller (2021)","themeTitle":"Way Back then","themeArtist":"Jung Jae Il","spotifyQuery":"Way Back then Jung Jae Il","album":"Squid Game (Original Soundtrack from the Netflix Series)","year":"2021","art":"https://m.media-amazon.com/images/M/MV5BMDcxYjg1OTctYmUxZi00ZjhjLWIwNTMtNmI2M2Y4OTU1YWU2XkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/d7/20/ad/d720ad12-4218-a259-63f9-da61e54ad95d/mzaf_849333195698017388.plus.aac.p.m4a","bpm":128,"palette":["#f59e0b","#18102b"]},"severance":{"id":"tv_severance","mediaType":"tv","itunesId":1608400738,"title":"Severance","artist":"Apple TV+ · Sci-Fi Thriller (2022)","themeTitle":"Main Titles","themeArtist":"Theodore Shapiro","spotifyQuery":"Main Titles Theodore Shapiro","album":"Severance: Season 1 (Apple TV+ Original Series Soundtrack)","year":"2022","art":"https://m.media-amazon.com/images/M/MV5BZDI5YzJhODQtMzQyNy00YWNmLWIxMjUtNDBjNjA5YWRjMzExXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/44/73/a2/4473a216-6608-7374-3f47-de685c2b9900/mzaf_15260397258405429994.plus.aac.p.m4a","bpm":104,"palette":["#f59e0b","#18102b"]},"the_bear":{"id":"tv_the_bear","mediaType":"tv","itunesId":178557378,"title":"The Bear","artist":"FX · Kitchen Drama (2022)","themeTitle":"New Noise","themeArtist":"Refused","spotifyQuery":"New Noise Refused","album":"Crank (Original Motion Picture Soundtrack)","year":"2022","art":"https://m.media-amazon.com/images/M/MV5BMjk2NWI5OTctODcwYy00NGRmLWFmN2YtOTZiNzFiYjVlODBkXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/e4/12/9c/e4129cf4-8009-3569-c704-dbf3b544dfde/mzaf_11884064620124614936.plus.aac.p.m4a","bpm":142,"palette":["#a855f7","#1a0f33"]},"edgerunners":{"id":"tv_edgerunners","mediaType":"tv","itunesId":1540793097,"title":"Cyberpunk: Edgerunners","artist":"Netflix · Cyberpunk Anime (2022)","themeTitle":"I Really Want to Stay at Your House","themeArtist":"Rosa Walton & Hallie Coggins","spotifyQuery":"I Really Want to Stay at Your House Rosa Walton & Hallie Coggins","album":"Cyberpunk 2077: Radio, Vol. 2 (Original Soundtrack)","year":"2022","art":"https://m.media-amazon.com/images/M/MV5BNjUwY2RlMjctYTA4My00NzNjLTlmYzQtMTg0NzM0ZDU5ZGY0XkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/41/34/56/4134564c-7b29-3107-55d8-9efe67b3d305/mzaf_6935030530292179362.plus.aac.p.m4a","bpm":125,"palette":["#ec4899","#240f24"]},"andor":{"id":"tv_andor","mediaType":"tv","itunesId":1650454951,"title":"Andor","artist":"Disney+ · Sci-Fi Drama (2022)","themeTitle":"Andor (Main Title Theme) - Episode 4","themeArtist":"Nicholas Britell","spotifyQuery":"Andor (Main Title Theme) - Episode 4 Nicholas Britell","album":"Andor: Vol. 1 (Episodes 1-4) [Original Score]","year":"2022","art":"https://m.media-amazon.com/images/M/MV5BNGI2MTJjMjUtMTJhOC00YTY2LTg1NjUtMTdmMjg4YTk2YjM5XkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/ff/cf/8c/ffcf8c0b-d031-85cd-6c25-2f22c6999977/mzaf_13509738479694663153.plus.aac.p.m4a","bpm":112,"palette":["#38bdf8","#0c1e3a"]},"last_of_us":{"id":"tv_last_of_us","mediaType":"tv","itunesId":655118443,"title":"The Last of Us","artist":"HBO · Post-Apocalyptic (2023)","themeTitle":"The Last of Us","themeArtist":"Gustavo Santaolalla","spotifyQuery":"The Last of Us Gustavo Santaolalla","album":"The Last of Us (Video Game Soundtrack)","year":"2023","art":"https://m.media-amazon.com/images/M/MV5BYWI3ODJlMzktY2U5NC00ZjdlLWE1MGItNWQxZDk3NWNjN2RhXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/18/bb/7a/18bb7a0a-10bd-13d7-8d71-78a1c407a5f5/mzaf_7015665378801919271.plus.aac.p.m4a","bpm":92,"palette":["#10b981","#0b2421"]},"fallout":{"id":"tv_fallout","mediaType":"tv","itunesId":1429200158,"title":"Fallout","artist":"Prime · Sci-Fi (2024)","themeTitle":"I Don't Want To Set the World On Fire","themeArtist":"The Ink Spots","spotifyQuery":"I Don't Want To Set the World On Fire The Ink Spots","album":"How To Make an American Quilt (Original Motion Picture Soundtrack)","year":"2024","art":"https://m.media-amazon.com/images/M/MV5BYzE1MTZmY2ItMTgxNi00OGU5LTk4NTItMmY2ODFhYzhjZjRkXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/ed/88/2a/ed882acc-c275-4151-1a88-9fad04cb96af/mzaf_7876524581067111876.plus.aac.p.m4a","bpm":82,"palette":["#a855f7","#1a0f33"]}};
const DAYCUT_MOVIE_CATALOG = {"godfather":{"id":"movie_godfather","mediaType":"movie","itunesId":1440844677,"title":"The Godfather","artist":"Crime Drama · Coppola (1972)","themeTitle":"Love Theme from \"The Godfather\"","themeArtist":"Nino Rota & Carlo Savina","spotifyQuery":"Love Theme from \"The Godfather\" Nino Rota & Carlo Savina","album":"The Godfather (Soundtrack from the Motion Picture)","year":"1972","art":"https://m.media-amazon.com/images/M/MV5BNGEwYjgwOGQtYjg5ZS00Njc1LTk2ZGEtM2QwZWQ2NjdhZTE5XkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/e2/24/ae/e224ae62-6b7c-b659-8d8d-5e3c19eea17e/mzaf_4624736163810955756.plus.aac.p.m4a","bpm":84,"palette":["#ef4444","#1b0d1e"]},"jaws":{"id":"movie_jaws","mediaType":"movie","itunesId":1842229145,"title":"Jaws","artist":"Thriller · Steven Spielberg (1975)","themeTitle":"Main Title (Theme From Jaws)","themeArtist":"John Williams","spotifyQuery":"Main Title (Theme From Jaws) John Williams","album":"Jaws (Music From The Original Motion Picture Soundtrack - 2025 Mix)","year":"1975","art":"https://m.media-amazon.com/images/M/MV5BYjViNDQzNmUtYzkxZi00NTk5LTljMmItYjJlZmZkODIxNjU1XkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/82/25/37/822537d1-c0b2-a7e2-ba19-1e7f0fdbe353/mzaf_6120124686821600101.plus.aac.p.m4a","bpm":96,"palette":["#a855f7","#1a0f33"]},"rocky":{"id":"movie_rocky","mediaType":"movie","itunesId":1440832696,"title":"Rocky","artist":"Sports Drama · Stallone (1976)","themeTitle":"Gonna Fly Now (Theme From \"Rocky\")","themeArtist":"Bill Conti","spotifyQuery":"Gonna Fly Now (Theme From \"Rocky\") Bill Conti","album":"Rocky (Original Motion Picture Score)","year":"1976","art":"https://m.media-amazon.com/images/M/MV5BZDEyY2M2MGMtYjg5OC00ZWFjLWFkZDQtNmQzZTdiYmYzZTBkXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/ea/02/6d/ea026df4-5a5d-f6a0-c526-2a9958c4c22a/mzaf_6885755452086543650.plus.aac.p.m4a","bpm":109,"palette":["#10b981","#0b2421"]},"star_wars":{"id":"movie_star_wars","mediaType":"movie","itunesId":1444014238,"title":"Star Wars","artist":"Sci-Fi Epic · George Lucas (1977)","themeTitle":"Main Title","themeArtist":"John Williams","spotifyQuery":"Main Title John Williams","album":"The Cowboys (Original Motion Picture Soundtrack)","year":"1977","art":"https://m.media-amazon.com/images/M/MV5BOGUwMDk0Y2MtNjBlNi00NmRiLTk2MWYtMGMyMDlhYmI4ZDBjXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview115/v4/2c/f5/53/2cf553ec-5471-edeb-f2d1-232b27ed38f1/mzaf_4961426659823308180.plus.aac.p.m4a","bpm":108,"palette":["#ef4444","#1b0d1e"]},"raiders":{"id":"movie_raiders","mediaType":"movie","itunesId":1400941657,"title":"Raiders of the Lost Ark","artist":"Adventure · Spielberg (1981)","themeTitle":"Raiders March","themeArtist":"John Williams","spotifyQuery":"Raiders March John Williams","album":"Indiana Jones and the Kingdom of the Crystal Skull (Original Motion Picture Soundtrack)","year":"1981","art":"https://m.media-amazon.com/images/M/MV5BOGNhMjg2ZjgtYzk4Ni00MTViLTg1MmUtYzM2MDZiYjZlMmU3XkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/3c/d5/1d/3cd51d95-0ee5-f5fe-ced2-12d8a854361b/mzaf_2431570209513524121.plus.aac.p.m4a","bpm":126,"palette":["#38bdf8","#0c1e3a"]},"blade_runner":{"id":"movie_blade_runner","mediaType":"movie","itunesId":73327205,"title":"Blade Runner","artist":"Neo-Noir Sci-Fi · Ridley Scott (1982)","themeTitle":"Blade Runner (Main Titles)","themeArtist":"Vangelis","spotifyQuery":"Blade Runner (Main Titles) Vangelis","album":"Blade Runner (Original Score from the Motion Picture)","year":"1982","art":"https://m.media-amazon.com/images/M/MV5BOWQ4YTBmNTQtMDYxMC00NGFjLTkwOGQtNzdhNmY1Nzc1MzUxXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/d7/87/0b/d7870b02-65de-af58-df2e-8d54fcd5330d/mzaf_12483161989392342141.plus.aac.p.m4a","bpm":84,"palette":["#f59e0b","#18102b"]},"footloose":{"id":"movie_footloose","mediaType":"movie","itunesId":1164757333,"title":"Footloose","artist":"Dance Drama · Herbert Ross (1984)","themeTitle":"Footloose","themeArtist":"Kenny Loggins","spotifyQuery":"Footloose Kenny Loggins","album":"Footloose (Original Motion Picture Soundtrack)","year":"1984","art":"https://m.media-amazon.com/images/M/MV5BMmRjMzdkZDUtMDRkYi00ZjVkLWJlMjItMmY1MjgwOTQzMzYwXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/22/18/68/2218688a-ff36-7277-56de-c6b221d691c8/mzaf_12250270063124855744.plus.aac.p.m4a","bpm":174,"palette":["#f59e0b","#18102b"]},"ghostbusters":{"id":"movie_ghostbusters","mediaType":"movie","itunesId":1484413134,"title":"Ghostbusters","artist":"Comedy Sci-Fi · Reitman (1984)","themeTitle":"Ghostbusters","themeArtist":"Ray Parker Jr.","spotifyQuery":"Ghostbusters Ray Parker Jr.","album":"Ghostbusters (Original Motion Picture Soundtrack)","year":"1984","art":"https://m.media-amazon.com/images/M/MV5BYWE0YzYxNDUtMjk2ZC00NTEyLWE1MjktNzFkMjdjOWEwNTcyXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/63/8b/e3/638be3a1-2f5e-5cff-9b58-085e3b793cbd/mzaf_10733010531783613784.plus.aac.p.m4a","bpm":116,"palette":["#a855f7","#1a0f33"]},"bttf":{"id":"movie_bttf","mediaType":"movie","itunesId":1796020466,"title":"Back to the Future","artist":"Sci-Fi Comedy · Zemeckis (1985)","themeTitle":"The Power of Love","themeArtist":"Tamika Lawrence, Huey Lewis, Corey Cott, Billy Harrigan Tighe, McKenzie Kurtz & The Heart Of Rock And Roll Original Broadway Cast","spotifyQuery":"The Power of Love Tamika Lawrence, Huey Lewis, Corey Cott, Billy Harrigan Tighe, McKenzie Kurtz & The Heart Of Rock And Roll Original Broadway Cast","album":"The Heart of Rock and Roll (Original Broadway Cast Recording)","year":"1985","art":"https://m.media-amazon.com/images/M/MV5BZmM3ZjE0NzctNjBiOC00MDZmLTgzMTUtNGVlOWFlOTNiZDJiXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/78/6b/ef/786bef9a-0c95-9d30-227c-1ebd24b7a9ca/mzaf_15781874725014156304.plus.aac.p.m4a","bpm":118,"palette":["#fb923c","#261215"]},"breakfast_club":{"id":"movie_breakfast_club","mediaType":"movie","itunesId":714564936,"title":"The Breakfast Club","artist":"Coming-of-Age · John Hughes (1985)","themeTitle":"Don't You (Forget About Me)","themeArtist":"Simple Minds","spotifyQuery":"Don't You (Forget About Me) Simple Minds","album":"Themes, Vol. 2: August 82 - April 85","year":"1985","art":"https://m.media-amazon.com/images/M/MV5BZTZiMGU1MWMtNjk0Yi00ZjNjLTljMDEtMDhkNGE2OWY3YzZiXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview115/v4/a4/30/e8/a430e882-81bb-e94a-1f3d-3d3d60e6a2c7/mzaf_693077352112926483.plus.aac.p.m4a","bpm":111,"palette":["#38bdf8","#0c1e3a"]},"top_gun":{"id":"movie_top_gun","mediaType":"movie","itunesId":387193955,"title":"Top Gun","artist":"Action Drama · Tony Scott (1986)","themeTitle":"Danger Zone","themeArtist":"Kenny Loggins","spotifyQuery":"Danger Zone Kenny Loggins","album":"Top Gun (Original Motion Picture Soundtrack) [Special Expanded Edition]","year":"1986","art":"https://m.media-amazon.com/images/M/MV5BZmVjNzQ3MjYtYTZiNC00Y2YzLWExZTEtMTM2ZDllNDI0MzgyXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/8d/c8/19/8dc81935-5620-0b29-3f4c-acc3f6479796/mzaf_14998514993249023640.plus.aac.p.m4a","bpm":156,"palette":["#ec4899","#240f24"]},"dirty_dancing":{"id":"movie_dirty_dancing","mediaType":"movie","itunesId":254938549,"title":"Dirty Dancing","artist":"Romance · Emile Ardolino (1987)","themeTitle":"(I've Had) The Time of My Life","themeArtist":"Bill Medley & Jennifer Warnes","spotifyQuery":"(I've Had) The Time of My Life Bill Medley & Jennifer Warnes","album":"Dirty Dancing (Original Motion Picture Soundtrack)","year":"1987","art":"https://m.media-amazon.com/images/M/MV5BZmIwZjA1NzUtNTA0OS00OWMyLWE5MzctM2RjOWYxZjQyZDdmXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/41/f3/49/41f34968-bfb6-7253-58f6-e2d56b0e0979/mzaf_6987448208011331365.plus.aac.p.m4a","bpm":109,"palette":["#38bdf8","#0c1e3a"]},"goodfellas":{"id":"movie_goodfellas","mediaType":"movie","itunesId":1367506333,"title":"Goodfellas","artist":"Crime · Martin Scorsese (1990)","themeTitle":"Layla (40th Anniversary Version)","themeArtist":"Derek & The Dominos","spotifyQuery":"Layla (40th Anniversary Version) Derek & The Dominos","album":"Eric Clapton: Life In 12 Bars (Original Motion Picture Soundtrack)","year":"1990","art":"https://m.media-amazon.com/images/M/MV5BN2E5NzI2ZGMtY2VjNi00YTRjLWI1MDUtZGY5OWU1MWJjZjRjXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/98/25/af/9825afb1-80ff-06e1-5e5a-0072441d3934/mzaf_2495065405757987333.plus.aac.p.m4a","bpm":116,"palette":["#fb923c","#261215"]},"aladdin":{"id":"movie_aladdin","mediaType":"movie","itunesId":1445883291,"title":"Aladdin","artist":"Animation · Disney (1992)","themeTitle":"A Whole New World (Soundtrack Version)","themeArtist":"Lea Salonga & Brad Kane","spotifyQuery":"A Whole New World (Soundtrack Version) Lea Salonga & Brad Kane","album":"Aladdin (Original Motion Picture Soundtrack) [Special Edition]","year":"1992","art":"https://m.media-amazon.com/images/M/MV5BMmQwYWZjZGItYzc0OC00ZDllLTg3NjItOWIyOWYwMDljMjAyXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/7e/96/7c/7e967cd9-5173-9b3e-ae63-ae447ed54bf9/mzaf_3070032430026156155.plus.aac.p.m4a","bpm":98,"palette":["#a855f7","#1a0f33"]},"jurassic_park":{"id":"movie_jurassic_park","mediaType":"movie","itunesId":1440860872,"title":"Jurassic Park","artist":"Sci-Fi · Steven Spielberg (1993)","themeTitle":"Theme from Jurassic Park","themeArtist":"John Williams","spotifyQuery":"Theme from Jurassic Park John Williams","album":"Jurassic Park (20th Anniversary)","year":"1993","art":"https://m.media-amazon.com/images/M/MV5BMjM2MDgxMDg0Nl5BMl5BanBnXkFtZTgwNTM2OTM5NDE@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/45/0c/30/450c30bc-c7c9-6ceb-352a-a78c4304eebf/mzaf_6333901715385654004.plus.aac.p.m4a","bpm":88,"palette":["#fb923c","#261215"]},"pulp_fiction":{"id":"movie_pulp_fiction","mediaType":"movie","itunesId":1469583198,"title":"Pulp Fiction","artist":"Crime · Quentin Tarantino (1994)","themeTitle":"Misirlou","themeArtist":"Dick Dale & His Del-Tones","spotifyQuery":"Misirlou Dick Dale & His Del-Tones","album":"Pulp Fiction (Original Motion Picture Soundtrack)","year":"1994","art":"https://m.media-amazon.com/images/M/MV5BYTViYTE3ZGQtNDBlMC00ZTAyLTkyODMtZGRiZDg0MjA2YThkXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/53/f6/88/53f688b6-03c2-1b4a-f566-af2023b92034/mzaf_11370757700834240300.plus.aac.p.m4a","bpm":136,"palette":["#ec4899","#240f24"]},"forrest_gump":{"id":"movie_forrest_gump","mediaType":"movie","itunesId":418557001,"title":"Forrest Gump","artist":"Drama · Robert Zemeckis (1994)","themeTitle":"Forrest Gump Suite","themeArtist":"Alan Silvestri","spotifyQuery":"Forrest Gump Suite Alan Silvestri","album":"Forrest Gump (The Soundtrack)","year":"1994","art":"https://m.media-amazon.com/images/M/MV5BNDYwNzVjMTItZmU5YS00YjQ5LTljYjgtMjY2NDVmYWMyNWFmXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/cf/03/5f/cf035f70-4ea7-05d3-dc19-e9fd61fe3712/mzaf_13825196697094444997.plus.aac.p.m4a","bpm":92,"palette":["#10b981","#0b2421"]},"lion_king":{"id":"movie_lion_king","mediaType":"movie","itunesId":1442813319,"title":"The Lion King","artist":"Animation · Disney (1994)","themeTitle":"Circle of Life","themeArtist":"Elton John","spotifyQuery":"Circle of Life Elton John","album":"The Lion King (Motion Picture Soundtrack) [Walt Disney Records: The Legacy Collection]","year":"1994","art":"https://m.media-amazon.com/images/M/MV5BZGRiZDZhZjItM2M3ZC00Y2IyLTk3Y2MtMWY5YjliNDFkZTJlXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/f2/34/dc/f234dc60-9940-c49a-0d95-88e80c41f131/mzaf_15300188754417833089.plus.aac.p.m4a","bpm":102,"palette":["#10b981","#0b2421"]},"toy_story":{"id":"movie_toy_story","mediaType":"movie","itunesId":1452874302,"title":"Toy Story","artist":"Animation · Pixar (1995)","themeTitle":"You've Got a Friend In Me (Duet Version)","themeArtist":"Randy Newman & Lyle Lovett","spotifyQuery":"You've Got a Friend In Me (Duet Version) Randy Newman & Lyle Lovett","album":"Toy Story (An Original Walt Disney Records Soundtrack)","year":"1995","art":"https://m.media-amazon.com/images/M/MV5BZTA3OWVjOWItNjE1NS00NzZiLWE1MjgtZDZhMWI1ZTlkNzYwXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/f0/62/81/f0628189-2b55-954f-83af-16d0a39feb59/mzaf_7808699934261939567.plus.aac.p.m4a","bpm":116,"palette":["#a855f7","#1a0f33"]},"trainspotting":{"id":"movie_trainspotting","mediaType":"movie","itunesId":1440837860,"title":"Trainspotting","artist":"Drama · Danny Boyle (1996)","themeTitle":"Born Slippy (Nuxx / Remastered)","themeArtist":"Underworld","spotifyQuery":"Born Slippy (Nuxx / Remastered) Underworld","album":"A Collection 2","year":"1996","art":"https://m.media-amazon.com/images/M/MV5BYmVkNGJkMzQtYWQwOS00OTZmLThjODQtZjNjNzllYzRiNTE0XkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/8e/3a/b4/8e3ab406-6a7e-7a8e-14ac-6963bc791a87/mzaf_10489330840753265489.plus.aac.p.m4a","bpm":140,"palette":["#f59e0b","#18102b"]},"titanic":{"id":"movie_titanic","mediaType":"movie","itunesId":479204873,"title":"Titanic","artist":"Romance Epic · Cameron (1997)","themeTitle":"My Heart Will Go On (Love Theme from \"Titanic\")","themeArtist":"Céline Dion","spotifyQuery":"My Heart Will Go On (Love Theme from \"Titanic\") Céline Dion","album":"My Love - Essential Collection","year":"1997","art":"https://m.media-amazon.com/images/M/MV5BYzYyN2FiZmUtYWYzMy00MzViLWJkZTMtOGY1ZjgzNWMwN2YxXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/ad/10/9c/ad109c62-aa02-8345-bfcc-b50f98345475/mzaf_3279697888712975539.plus.aac.p.m4a","bpm":99,"palette":["#fb923c","#261215"]},"the_matrix":{"id":"movie_the_matrix","mediaType":"movie","itunesId":191451241,"title":"The Matrix","artist":"Sci-Fi Action · Wachowskis (1999)","themeTitle":"Wake Up","themeArtist":"Rage Against the Machine","spotifyQuery":"Wake Up Rage Against the Machine","album":"Rage Against the Machine","year":"1999","art":"https://m.media-amazon.com/images/M/MV5BN2NmN2VhMTQtMDNiOS00NDlhLTliMjgtODE2ZTY0ODQyNDRhXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/9e/50/76/9e5076de-5709-6892-a1c2-1dc19082383b/mzaf_2855657156965894308.plus.aac.p.m4a","bpm":124,"palette":["#f59e0b","#18102b"]},"fight_club":{"id":"movie_fight_club","mediaType":"movie","itunesId":1027465608,"title":"Fight Club","artist":"Thriller · David Fincher (1999)","themeTitle":"Where Is My Mind? (2007 Remaster)","themeArtist":"Pixies","spotifyQuery":"Where Is My Mind? (2007 Remaster) Pixies","album":"Surfer Rosa (2007 Remaster)","year":"1999","art":"https://m.media-amazon.com/images/M/MV5BOTgyOGQ1NDItNGU3Ny00MjU3LTg2YWEtNmEyYjBiMjI1Y2M5XkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/fe/03/d0/fe03d057-de23-fd05-cff8-f0ae5eb1cb99/mzaf_18018835550092786771.plus.aac.p.m4a","bpm":82,"palette":["#fb923c","#261215"]},"gladiator":{"id":"movie_gladiator","mediaType":"movie","itunesId":1440563274,"title":"Gladiator","artist":"Historical Epic · Ridley Scott (2000)","themeTitle":"Now We Are Free","themeArtist":"Lisa Gerrard, Gavin Greenaway, The Lyndhurst Orchestra, Bruce Fowler, Yvonne S. Moriarty, Walt Fowler, Ladd McIntosh, Elizabeth Finch, Jack Smalley & Hans Zimmer","spotifyQuery":"Now We Are Free Lisa Gerrard, Gavin Greenaway, The Lyndhurst Orchestra, Bruce Fowler, Yvonne S. Moriarty, Walt Fowler, Ladd McIntosh, Elizabeth Finch, Jack Smalley & Hans Zimmer","album":"Gladiator (Soundtrack from the Motion Picture)","year":"2000","art":"https://m.media-amazon.com/images/M/MV5BYWQ4YmNjYjEtOWE1Zi00Y2U4LWI4NTAtMTU0MjkxNWQ1ZmJiXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/08/1c/62/081c6242-de2e-80ef-d1d6-51c21620fbf1/mzaf_8911425336835289037.plus.aac.p.m4a","bpm":88,"palette":["#eab308","#211912"]},"lotr":{"id":"movie_lotr","mediaType":"movie","itunesId":323714096,"title":"The Lord of the Rings","artist":"Fantasy Epic · Peter Jackson (2001)","themeTitle":"Concerning Hobbits","themeArtist":"Howard Shore","spotifyQuery":"Concerning Hobbits Howard Shore","album":"The Lord of the Rings: The Fellowship of the Ring (Original Motion Picture Soundtrack)","year":"2001","art":"https://m.media-amazon.com/images/M/MV5BNzIxMDQ2YTctNDY4MC00ZTRhLTk4ODQtMTVlOWY4NTdiYmMwXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/cd/1e/2c/cd1e2c74-a074-aa60-ec24-8abee7dcec43/mzaf_12399500222028997548.plus.aac.p.m4a","bpm":90,"palette":["#eab308","#211912"]},"harry_potter":{"id":"movie_harry_potter","mediaType":"movie","itunesId":89285956,"title":"Harry Potter","artist":"Fantasy · Chris Columbus (2001)","themeTitle":"Hedwig's Theme","themeArtist":"John Williams","spotifyQuery":"Hedwig's Theme John Williams","album":"Harry Potter and the Sorcerer's Stone (Original Motion Picture Soundtrack)","year":"2001","art":"https://m.media-amazon.com/images/M/MV5BNTU1MzgyMDMtMzBlZS00YzczLThmYWEtMjU3YmFlOWEyMjE1XkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/81/ee/ae/81eeae0a-da63-1fc7-42c1-21b498b85de8/mzaf_13621452881875123588.plus.aac.p.m4a","bpm":96,"palette":["#10b981","#0b2421"]},"shrek":{"id":"movie_shrek","mediaType":"movie","itunesId":1440517537,"title":"Shrek","artist":"Animation · DreamWorks (2001)","themeTitle":"All Star","themeArtist":"Smash Mouth","spotifyQuery":"All Star Smash Mouth","album":"Shrek (Original Motion Picture Soundtrack)","year":"2001","art":"https://m.media-amazon.com/images/M/MV5BN2FkMTRkNTUtYTI0NC00ZjI4LWI5MzUtMDFmOGY0NmU2OGY1XkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/8b/2c/42/8b2c42eb-a194-0327-eeb4-caaaa14ee61b/mzaf_13415710220894021381.plus.aac.p.m4a","bpm":104,"palette":["#a855f7","#1a0f33"]},"spirited_away":{"id":"movie_spirited_away","mediaType":"movie","itunesId":883501723,"title":"Spirited Away","artist":"Anime · Studio Ghibli (2001)","themeTitle":"One Summer's Day","themeArtist":"Joe Hisaishi","spotifyQuery":"One Summer's Day Joe Hisaishi","album":"Spirited Away (Original Soundtrack)","year":"2001","art":"https://m.media-amazon.com/images/M/MV5BNTEyNmEwOWUtYzkyOC00ZTQ4LTllZmUtMjk0Y2YwOGUzYjRiXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/a2/bf/a2/a2bfa255-786b-551c-2433-f40d5b7cbb6e/mzaf_6741552970465711655.plus.aac.p.m4a","bpm":86,"palette":["#fb923c","#261215"]},"spider_man":{"id":"movie_spider_man","mediaType":"movie","itunesId":216661494,"title":"Spider-Man","artist":"Superhero · Sam Raimi (2002)","themeTitle":"Hero (Motion Picture Version)","themeArtist":"Chad Kroeger featuring Josey Scott","spotifyQuery":"Hero (Motion Picture Version) Chad Kroeger featuring Josey Scott","album":"Hero - Single (feat. Josey Scott)","year":"2002","art":"https://m.media-amazon.com/images/M/MV5BZWM0OWVmNTEtNWVkOS00MzgyLTkyMzgtMmE2ZTZiNjY4MmFiXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/60/ac/bf/60acbf3c-8339-ad5a-a69b-b567e1b17b7e/mzaf_5177101364704773318.plus.aac.p.m4a","bpm":102,"palette":["#38bdf8","#0c1e3a"]},"pirates":{"id":"movie_pirates","mediaType":"movie","itunesId":1440650203,"title":"Pirates of the Caribbean","artist":"Adventure · Verbinski (2003)","themeTitle":"He's a Pirate","themeArtist":"Klaus Badelt","spotifyQuery":"He's a Pirate Klaus Badelt","album":"Pirates of the Caribbean: The Curse of the Black Pearl (Original Soundtrack)","year":"2003","art":"https://m.media-amazon.com/images/M/MV5BNDhlMzEyNzItMTA5Mi00YWRhLThlNTktYTQyMTA0MDIyNDEyXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/0d/21/07/0d2107c4-573b-6649-229e-e715501010cc/mzaf_8361386078907471110.plus.aac.p.m4a","bpm":132,"palette":["#a855f7","#1a0f33"]},"lost_in_trans":{"id":"movie_lost_in_trans","mediaType":"movie","itunesId":164362694,"title":"Lost in Translation","artist":"Drama · Sofia Coppola (2003)","themeTitle":"Just Like Honey","themeArtist":"The Jesus and Mary Chain","spotifyQuery":"Just Like Honey The Jesus and Mary Chain","album":"Lost In Translation (Original Motion Picture Soundtrack)","year":"2003","art":"https://m.media-amazon.com/images/M/MV5BMTUxMzk0NDg1MV5BMl5BanBnXkFtZTgwNDg0NjkxMDI@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/89/2d/eb/892deb19-2c21-713c-587a-cfe4cb274aec/mzaf_7221212972122186571.plus.aac.p.m4a","bpm":116,"palette":["#38bdf8","#0c1e3a"]},"incredibles":{"id":"movie_incredibles","mediaType":"movie","itunesId":1440782084,"title":"The Incredibles","artist":"Animation · Pixar (2004)","themeTitle":"The Glory Days","themeArtist":"Michael Giacchino","spotifyQuery":"The Glory Days Michael Giacchino","album":"The Incredibles (Music from the Motion Picture)","year":"2004","art":"https://m.media-amazon.com/images/M/MV5BMTY5OTU0OTc2NV5BMl5BanBnXkFtZTcwMzU4MDcyMQ@@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/51/7a/f2/517af2ec-d08d-cdc0-c1c5-f29f92341e53/mzaf_15093715402071626527.plus.aac.p.m4a","bpm":128,"palette":["#eab308","#211912"]},"dark_knight":{"id":"movie_dark_knight","mediaType":"movie","itunesId":284530521,"title":"The Dark Knight","artist":"Superhero · Christopher Nolan (2008)","themeTitle":"Why So Serious?","themeArtist":"James Newton Howard & Hans Zimmer","spotifyQuery":"Why So Serious? James Newton Howard & Hans Zimmer","album":"The Dark Knight (Original Motion Picture Soundtrack)","year":"2008","art":"https://m.media-amazon.com/images/M/MV5BMTMxNTMwODM0NF5BMl5BanBnXkFtZTcwODAyMTk2Mw@@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/97/98/5d/97985da8-5a50-bf01-ad64-3387d26ef2f7/mzaf_1097861028012296191.plus.aac.p.m4a","bpm":110,"palette":["#f59e0b","#18102b"]},"up":{"id":"movie_up","mediaType":"movie","itunesId":1440617708,"title":"Up","artist":"Animation · Pixar (2009)","themeTitle":"Married Life","themeArtist":"Michael Giacchino","spotifyQuery":"Married Life Michael Giacchino","album":"Up (Soundtrack from the Motion Picture)","year":"2009","art":"https://m.media-amazon.com/images/M/MV5BNmI1ZTc5MWMtMDYyOS00ZDc2LTkzOTAtNjQ4NWIxNjYyNDgzXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/70/d5/7a/70d57aab-e4fa-1dc0-a58f-9357e38c567b/mzaf_14650083088179348809.plus.aac.p.m4a","bpm":112,"palette":["#a855f7","#1a0f33"]},"inception":{"id":"movie_inception","mediaType":"movie","itunesId":380350246,"title":"Inception","artist":"Sci-Fi · Christopher Nolan (2010)","themeTitle":"Time","themeArtist":"Hans Zimmer","spotifyQuery":"Time Hans Zimmer","album":"Inception (Music from the Motion Picture)","year":"2010","art":"https://m.media-amazon.com/images/M/MV5BMjAxMzY3NjcxNF5BMl5BanBnXkFtZTcwNTI5OTM0Mw@@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/e0/1d/a4/e01da4a2-a75f-7ebf-9971-3d49e17efc57/mzaf_10500078769097048384.plus.aac.p.m4a","bpm":90,"palette":["#ec4899","#240f24"]},"tron_legacy":{"id":"movie_tron_legacy","mediaType":"movie","itunesId":1440617959,"title":"TRON: Legacy","artist":"Sci-Fi · Joseph Kosinski (2010)","themeTitle":"Derezzed","themeArtist":"Daft Punk","spotifyQuery":"Derezzed Daft Punk","album":"TRON: Legacy (Original Motion Picture Soundtrack)","year":"2010","art":"https://m.media-amazon.com/images/M/MV5BMTk4NTk4MTk1OF5BMl5BanBnXkFtZTcwNTE2MDIwNA@@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/b0/31/b2/b031b227-88da-3dee-05fe-520b96f30285/mzaf_8299314304356888270.plus.aac.p.m4a","bpm":118,"palette":["#10b981","#0b2421"]},"drive":{"id":"movie_drive","mediaType":"movie","itunesId":455448132,"title":"Drive","artist":"Neo-Noir · Winding Refn (2011)","themeTitle":"Nightcall","themeArtist":"Kavinsky & Lovefoxxx","spotifyQuery":"Nightcall Kavinsky & Lovefoxxx","album":"Drive (Original Motion Picture Soundtrack)","year":"2011","art":"https://m.media-amazon.com/images/M/MV5BYTFmNTFlOTAtNzEyNi00MWU2LTg3MGEtYjA2NWY3MDliNjlkXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/9f/bd/4d/9fbd4dd2-c57d-e9b8-b03c-69a690a2022c/mzaf_11604280124340540603.plus.aac.p.m4a","bpm":91,"palette":["#38bdf8","#0c1e3a"]},"frozen":{"id":"movie_frozen","mediaType":"movie","itunesId":1440626764,"title":"Frozen","artist":"Animation · Disney (2013)","themeTitle":"Let It Go","themeArtist":"Idina Menzel","spotifyQuery":"Let It Go Idina Menzel","album":"Frozen (Original Motion Picture Soundtrack) [Deluxe Edition]","year":"2013","art":"https://m.media-amazon.com/images/M/MV5BMTQ1MjQwMTE5OF5BMl5BanBnXkFtZTgwNjk3MTcyMDE@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/6c/4e/be/6c4ebef9-901d-e32f-c770-cf26ee589179/mzaf_7585957285423980495.plus.aac.p.m4a","bpm":137,"palette":["#f59e0b","#18102b"]},"interstellar":{"id":"movie_interstellar","mediaType":"movie","itunesId":1533984393,"title":"Interstellar","artist":"Sci-Fi · Christopher Nolan (2014)","themeTitle":"Cornfield Chase","themeArtist":"Hans Zimmer","spotifyQuery":"Cornfield Chase Hans Zimmer","album":"Interstellar (Original Motion Picture Soundtrack) [Expanded Edition]","year":"2014","art":"https://m.media-amazon.com/images/M/MV5BYzdjMDAxZGItMjI2My00ODA1LTlkNzItOWFjMDU5ZDJlYWY3XkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/3a/ee/23/3aee2300-f6f7-a006-e20f-28092e814cbe/mzaf_1624587954644600228.plus.aac.p.m4a","bpm":92,"palette":["#ef4444","#1b0d1e"]},"gotg":{"id":"movie_gotg","mediaType":"movie","itunesId":1440657130,"title":"Guardians of the Galaxy","artist":"Sci-Fi · James Gunn (2014)","themeTitle":"Hooked On a Feeling","themeArtist":"Blue Swede","spotifyQuery":"Hooked On a Feeling Blue Swede","album":"Guardians of the Galaxy: Awesome Mix, Vol. 1 (Original Motion Picture Soundtrack)","year":"2014","art":"https://m.media-amazon.com/images/M/MV5BM2ZmNjQ2MzAtNDlhNi00MmQyLWJhZDMtNmJiMjFlOWY4MzcxXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/a4/a3/48/a4a34864-f67f-ce9a-caef-1188d207dec3/mzaf_10645261236349469866.plus.aac.p.m4a","bpm":118,"palette":["#38bdf8","#0c1e3a"]},"fury_road":{"id":"movie_fury_road","mediaType":"movie","itunesId":1454323824,"title":"Mad Max: Fury Road","artist":"Action · George Miller (2015)","themeTitle":"Brothers In Arms","themeArtist":"Junkie XL","spotifyQuery":"Brothers In Arms Junkie XL","album":"Mad Max: Fury Road (Original Motion Picture Soundtrack)","year":"2015","art":"https://m.media-amazon.com/images/M/MV5BZDRkODJhOTgtOTc1OC00NTgzLTk4NjItNDgxZDY4YjlmNDY2XkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/aa/50/5a/aa505a01-e630-ab78-7f66-419bc277d6c2/mzaf_2101805371133245618.plus.aac.p.m4a","bpm":138,"palette":["#f59e0b","#18102b"]},"la_la_land":{"id":"movie_la_la_land","mediaType":"movie","itunesId":1440864392,"title":"La La Land","artist":"Musical · Damien Chazelle (2016)","themeTitle":"City of Stars (Humming)","themeArtist":"Justin Hurwitz","spotifyQuery":"City of Stars (Humming) Justin Hurwitz","album":"La La Land (Original Motion Picture Soundtrack)","year":"2016","art":"https://m.media-amazon.com/images/M/MV5BMDllYjliOTUtMDJjZC00ODIzLWJmNGMtOWI2NzQxMjA2NzdlXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/0e/d1/42/0ed142e2-f602-46ab-1bfa-068caa82b498/mzaf_9278031224406406038.plus.aac.p.m4a","bpm":98,"palette":["#a855f7","#1a0f33"]},"coco":{"id":"movie_coco","mediaType":"movie","itunesId":1440671244,"title":"Coco","artist":"Animation · Pixar (2017)","themeTitle":"Remember Me (Ernesto de la Cruz)","themeArtist":"Benjamin Bratt","spotifyQuery":"Remember Me (Ernesto de la Cruz) Benjamin Bratt","album":"Coco (Original Motion Picture Soundtrack)","year":"2017","art":"https://m.media-amazon.com/images/M/MV5BMDIyM2E2NTAtMzlhNy00ZGUxLWI1NjgtZDY5MzhiMDc5NGU3XkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/19/26/ea/1926ea5d-74cf-352d-23a8-3b649344dbe0/mzaf_9029717232753099778.plus.aac.p.m4a","bpm":94,"palette":["#f59e0b","#18102b"]},"spider_verse":{"id":"movie_spider_verse","mediaType":"movie","itunesId":1445949267,"title":"Spider-Man: Into the Spider-Verse","artist":"Animation · Sony (2018)","themeTitle":"Sunflower (Spider-Man: Into the Spider-Verse)","themeArtist":"Post Malone & Swae Lee","spotifyQuery":"Sunflower (Spider-Man: Into the Spider-Verse) Post Malone & Swae Lee","album":"Spider-Man: Into the Spider-Verse (Soundtrack From & Inspired by the Motion Picture)","year":"2018","art":"https://m.media-amazon.com/images/M/MV5BMjMwNDkxMTgzOF5BMl5BanBnXkFtZTgwNTkwNTQ3NjM@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/98/f0/d6/98f0d67e-f8bf-762d-cac7-1c6b3b6b35dd/mzaf_4543283896248560946.plus.aac.p.m4a","bpm":90,"palette":["#10b981","#0b2421"]},"tenet":{"id":"movie_tenet","mediaType":"movie","itunesId":1528775150,"title":"Tenet","artist":"Sci-Fi · Christopher Nolan (2020)","themeTitle":"The Plan (From the Motion Picture \"TENET\")","themeArtist":"Travis Scott","spotifyQuery":"The Plan (From the Motion Picture \"TENET\") Travis Scott","album":"The Plan (From the Motion Picture \"TENET\") - Single","year":"2020","art":"https://m.media-amazon.com/images/M/MV5BNTIzNDIxMzktMzlkMi00MmUyLWFmMjQtZDgwMjBmOGJmNTI3XkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/af/d8/b2/afd8b2cf-cead-0b85-3959-c53e6841794d/mzaf_16265816416562552909.plus.aac.p.m4a","bpm":116,"palette":["#10b981","#0b2421"]},"dune":{"id":"movie_dune","mediaType":"movie","itunesId":1580377539,"title":"Dune","artist":"Sci-Fi Epic · Denis Villeneuve (2021)","themeTitle":"Paul's Dream","themeArtist":"Hans Zimmer","spotifyQuery":"Paul's Dream Hans Zimmer","album":"The Dune Sketchbook (Music from the Soundtrack)","year":"2021","art":"https://m.media-amazon.com/images/M/MV5BNWIyNmU5MGYtZDZmNi00ZjAwLWJlYjgtZTc0ZGIxMDE4ZGYwXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/9f/5e/3d/9f5e3da8-e698-31b3-c4e4-5964df457951/mzaf_11074540054311181787.plus.aac.p.m4a","bpm":88,"palette":["#f59e0b","#18102b"]},"encanto":{"id":"movie_encanto","mediaType":"movie","itunesId":1594677760,"title":"Encanto","artist":"Animation · Disney (2021)","themeTitle":"We Don't Talk About Bruno","themeArtist":"Carolina Gaitán - La Gaita, Mauro Castillo, Adassa, Rhenzy Feliz, Diane Guerrero, Stephanie Beatriz & Encanto - Cast","spotifyQuery":"We Don't Talk About Bruno Carolina Gaitán - La Gaita, Mauro Castillo, Adassa, Rhenzy Feliz, Diane Guerrero, Stephanie Beatriz & Encanto - Cast","album":"Encanto (Original Motion Picture Soundtrack)","year":"2021","art":"https://m.media-amazon.com/images/M/MV5BNGEyNzk2M2MtNjBhZS00MzYwLWI0Y2YtYjc5ZWE2MjM0YWE5XkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/55/0a/76/550a76f2-cf9c-3e07-8b9c-5c210e73af44/mzaf_13858819433882654714.plus.aac.p.m4a","bpm":118,"palette":["#38bdf8","#0c1e3a"]},"maverick":{"id":"movie_maverick","mediaType":"movie","itunesId":1621411264,"title":"Top Gun: Maverick","artist":"Action · Joseph Kosinski (2022)","themeTitle":"Hold My Hand (Music From The Motion Picture \"Top Gun: Maverick\")","themeArtist":"Lady Gaga","spotifyQuery":"Hold My Hand (Music From The Motion Picture \"Top Gun: Maverick\") Lady Gaga","album":"Hold My Hand (Music From The Motion Picture \"Top Gun: Maverick\") - Single","year":"2022","art":"https://m.media-amazon.com/images/M/MV5BMDBkZDNjMWEtOTdmMi00NmExLTg5MmMtNTFlYTJlNWY5YTdmXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/41/bc/3f/41bc3f0d-2570-7efc-d8c2-893b860dbfff/mzaf_15746704449626026617.plus.aac.p.m4a","bpm":98,"palette":["#ec4899","#240f24"]},"everything_everywhere":{"id":"movie_everything_everywhere","mediaType":"movie","itunesId":6789151674,"title":"Everything Everywhere All at Once","artist":"Sci-Fi · Daniels (2022)","themeTitle":"This Is A Life (feat. Mitski & David Byrne)","themeArtist":"Son Lux","spotifyQuery":"This Is A Life (feat. Mitski & David Byrne) Son Lux","album":"Everything Everywhere All at Once (Original Motion Picture Soundtrack)","year":"2022","art":"https://m.media-amazon.com/images/M/MV5BOWNmMzAzZmQtNDQ1NC00Nzk5LTkyMmUtNGI2N2NkOWM4MzEyXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/a0/ab/64/a0ab64a3-cbcf-6fc6-2753-5b21988556f3/mzaf_4932443893741229850.plus.aac.p.m4a","bpm":112,"palette":["#f59e0b","#18102b"]},"the_batman":{"id":"movie_the_batman","mediaType":"movie","itunesId":1712728120,"title":"The Batman","artist":"Noir Superhero · Matt Reeves (2022)","themeTitle":"Something In The Way","themeArtist":"Nirvana","spotifyQuery":"Something In The Way Nirvana","album":"Yellowjackets Season 2 (Music From The Original Series)","year":"2022","art":"https://m.media-amazon.com/images/M/MV5BMmU5NGJlMzAtMGNmOC00YjJjLTgyMzUtNjAyYmE4Njg5YWMyXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/ec/bb/a4/ecbba438-47bc-3938-3ac4-04bfc42888a1/mzaf_8707279265299780803.plus.aac.p.m4a","bpm":104,"palette":["#10b981","#0b2421"]},"oppenheimer":{"id":"movie_oppenheimer","mediaType":"movie","itunesId":1697599275,"title":"Oppenheimer","artist":"Biopic · Christopher Nolan (2023)","themeTitle":"Can You Hear the Music","themeArtist":"Ludwig Göransson","spotifyQuery":"Can You Hear the Music Ludwig Göransson","album":"Oppenheimer (Original Motion Picture Soundtrack)","year":"2023","art":"https://m.media-amazon.com/images/M/MV5BN2JkMDc5MGQtZjg3YS00NmFiLWIyZmQtZTJmNTM5MjVmYTQ4XkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/0d/b0/b8/0db0b839-4fbc-2bb6-e280-3c9dc1302cf2/mzaf_12466660795519790459.plus.aac.p.m4a","bpm":124,"palette":["#fb923c","#261215"]},"barbie":{"id":"movie_barbie","mediaType":"movie","itunesId":1689238922,"title":"Barbie","artist":"Comedy · Greta Gerwig (2023)","themeTitle":"Dance The Night","themeArtist":"Dua Lipa","spotifyQuery":"Dance The Night Dua Lipa","album":"Barbie The Album","year":"2023","art":"https://m.media-amazon.com/images/M/MV5BYjI3NDU0ZGYtYjA2YS00Y2RlLTgwZDAtYTE2YTM5ZjE1M2JlXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/9d/9f/56/9d9f566f-abf6-5f10-bcdb-09e14dcace42/mzaf_10277018989080903908.plus.aac.p.m4a","bpm":110,"palette":["#a855f7","#1a0f33"]},"across_verse":{"id":"movie_across_verse","mediaType":"movie","itunesId":1690685617,"title":"Spider-Man: Across the Spider-Verse","artist":"Animation · Sony (2023)","themeTitle":"Calling (feat. A Boogie wit da Hoodie)","themeArtist":"Metro Boomin, Swae Lee & NAV","spotifyQuery":"Calling (feat. A Boogie wit da Hoodie) Metro Boomin, Swae Lee & NAV","album":"METRO BOOMIN PRESENTS SPIDER-MAN: ACROSS THE SPIDER-VERSE (SOUNDTRACK FROM AND INSPIRED BY THE MOTION PICTURE)","year":"2023","art":"https://m.media-amazon.com/images/M/MV5BNThiZjA3MjItZGY5Ni00ZmJhLWEwN2EtOTBlYTA4Y2E0M2ZmXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/4d/f0/8e/4df08eb8-2cc7-38fa-838c-fb77ab7e1ed3/mzaf_7343032356924795119.plus.aac.p.m4a","bpm":120,"palette":["#ec4899","#240f24"]},"dune_2":{"id":"movie_dune_2","mediaType":"movie","itunesId":1732116471,"title":"Dune: Part Two","artist":"Sci-Fi Epic · Denis Villeneuve (2024)","themeTitle":"A Time of Quiet Between the Storms","themeArtist":"Hans Zimmer","spotifyQuery":"A Time of Quiet Between the Storms Hans Zimmer","album":"Dune: Part Two (Original Motion Picture Soundtrack)","year":"2024","art":"https://m.media-amazon.com/images/M/MV5BNTc0YmQxMjEtODI5MC00NjFiLTlkMWUtOGQ5NjFmYWUyZGJhXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/90/b4/99/90b4992b-12da-fdb9-5c8a-9c22fc525046/mzaf_5854898050001671738.plus.aac.p.m4a","bpm":86,"palette":["#ec4899","#240f24"]}};
const DAYCUT_GAME_CATALOG = {"tetris":{"id":"game_tetris","mediaType":"game","itunesId":1510517289,"title":"Tetris","artist":"Arcade · Puzzle Classic (1984)","themeTitle":"Korobeiniki (Tetris Theme)","themeArtist":"Alexandrov Ensemble","spotifyQuery":"Korobeiniki (Tetris Theme) Alexandrov Ensemble","album":"Korobeiniki (Tetris Theme) - Single","year":"1984","art":"https://m.media-amazon.com/images/M/MV5BYzFmZWIxYmUtZTEwOS00MGFmLWJmMzMtMjY2NzI3YzE0NmI5XkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview115/v4/58/0f/2c/580f2cce-3bbf-0cf1-7ff9-d84492c565a5/mzaf_17473011936950465210.plus.aac.p.m4a","bpm":140,"palette":["#ef4444","#1b0d1e"]},"mario_bros":{"id":"game_mario_bros","mediaType":"game","itunesId":1454283639,"title":"Super Mario Bros.","artist":"NES · Platformer (1985)","themeTitle":"Super Mario Bros. Main Theme","themeArtist":"Koji Kondo","spotifyQuery":"Super Mario Bros. Main Theme Koji Kondo","album":"Top 10 Nes Soundtracks","year":"1985","art":"https://upload.wikimedia.org/wikipedia/en/0/03/Super_Mario_Bros._box.png","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/78/52/2a/78522a1a-eea9-bb23-ade4-f8da8097edfc/mzaf_10718284588122723481.plus.aac.p.m4a","bpm":120,"palette":["#ef4444","#1b0d1e"]},"sonic_91":{"id":"game_sonic_91","mediaType":"game","itunesId":1506501080,"title":"Sonic the Hedgehog","artist":"Genesis · Platformer (1991)","themeTitle":"Green Hill Zone // Sonic the Hedgehog","themeArtist":"Simon Loveridge","spotifyQuery":"Green Hill Zone // Sonic the Hedgehog Simon Loveridge","album":"Video Game Metal, Vol. 1","year":"1991","art":"https://upload.wikimedia.org/wikipedia/en/b/ba/Sonic_the_Hedgehog_1_Genesis_box_art.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview123/v4/62/59/91/625991f3-4967-5494-ac8e-234dcccb9d11/mzaf_14868210082824563032.plus.aac.p.m4a","bpm":138,"palette":["#fb923c","#261215"]},"sf2":{"id":"game_sf2","mediaType":"game","itunesId":1032865462,"title":"Street Fighter II","artist":"Arcade · Fighting (1991)","themeTitle":"Guile's Theme (Street Fighter II)","themeArtist":"Daniel Tidwell","spotifyQuery":"Guile's Theme (Street Fighter II) Daniel Tidwell","album":"Guile's Theme (Street Fighter II) - Single","year":"1991","art":"https://m.media-amazon.com/images/M/MV5BNDRhYjA2NmQtNDQzNC00MjMzLWI1MmQtYjIwOGRiODJhYmMyXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview125/v4/e6/00/23/e60023df-7702-446f-3562-be798c7b9ce9/mzaf_18014433261919684855.plus.aac.p.m4a","bpm":150,"palette":["#f59e0b","#18102b"]},"doom_93":{"id":"game_doom_93","mediaType":"game","itunesId":6762835997,"title":"DOOM","artist":"PC · First-Person Shooter (1993)","themeTitle":"At Doom's Gate","themeArtist":"Bobby Prince","spotifyQuery":"At Doom's Gate Bobby Prince","album":"DOOM (1993) [Original Game Soundtrack]","year":"1993","art":"https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/2280/library_600x900.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/96/70/94/9670948f-dede-3769-177c-533c8859036c/mzaf_6668670301430403705.plus.aac.p.m4a","bpm":158,"palette":["#ef4444","#1b0d1e"]},"super_metroid":{"id":"game_super_metroid","mediaType":"game","itunesId":1890175164,"title":"Super Metroid","artist":"SNES · Metroidvania (1994)","themeTitle":"Brinstar (Super Metroid)","themeArtist":"Nerd Odyssey","spotifyQuery":"Brinstar (Super Metroid) Nerd Odyssey","album":"Press Start: Nostalgic Video Game Lofi, Vol. 2","year":"1994","art":"https://m.media-amazon.com/images/M/MV5BNGE3OTI1ZGYtMDBhMS00ZDY0LWE4Y2ItMjBmMTU2NDM1ODdkXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/7c/f0/34/7cf03429-7c1b-c621-b002-364f95839359/mzaf_18368198939724433043.plus.aac.p.m4a","bpm":126,"palette":["#eab308","#211912"]},"chrono_trigger":{"id":"game_chrono_trigger","mediaType":"game","itunesId":324081937,"title":"Chrono Trigger","artist":"SNES · JRPG Classic (1995)","themeTitle":"Corridors of Time","themeArtist":"Yasunori Mitsuda","spotifyQuery":"Corridors of Time Yasunori Mitsuda","album":"Chrono Trigger (Original Soundtrack) [DS Version]","year":"1995","art":"https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/613830/library_600x900.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/5e/ba/3e/5eba3e61-7cbe-57e8-8055-e5b86c2358db/mzaf_3471919286441114681.plus.aac.p.m4a","bpm":104,"palette":["#a855f7","#1a0f33"]},"ff7":{"id":"game_ff7","mediaType":"game","itunesId":61018643,"title":"Final Fantasy VII","artist":"PS1 · JRPG Classic (1997)","themeTitle":"One-Winged Angel","themeArtist":"Nobuo Uematsu","spotifyQuery":"One-Winged Angel Nobuo Uematsu","album":"FINAL FANTASY VII (Original Soundtrack)","year":"1997","art":"https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/39140/library_600x900.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/d5/82/65/d5826518-c08f-ac1c-a047-4b71af0f20e5/mzaf_2155416402330121882.plus.aac.p.m4a","bpm":132,"palette":["#38bdf8","#0c1e3a"]},"ocarina":{"id":"game_ocarina","mediaType":"game","itunesId":6813350668,"title":"The Legend of Zelda: Ocarina of Time","artist":"N64 · Action-Adventure (1998)","themeTitle":"Gerudo Valley (The Legend of Zelda: Ocarina of Time)","themeArtist":"FamilyJules","spotifyQuery":"Gerudo Valley (The Legend of Zelda: Ocarina of Time) FamilyJules","album":"The Greatest Video Game Music of All Time","year":"1998","art":"https://m.media-amazon.com/images/M/MV5BNGVjMjgxZWEtYTUyNi00MTE3LWFjYWMtMjM3ZGQzMDQ3NGI3XkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/bf/ea/ad/bfeaad8e-26e1-d55d-4aea-9df8b0fdb475/mzaf_4730692130726705306.plus.aac.p.m4a","bpm":122,"palette":["#fb923c","#261215"]},"mgs_98":{"id":"game_mgs_98","mediaType":"game","itunesId":1030633512,"title":"Metal Gear Solid","artist":"PS1 · Stealth Action (1998)","themeTitle":"The Best Is Yet To Come","themeArtist":"Aoife Ni Fhearraigh","spotifyQuery":"The Best Is Yet To Come Aoife Ni Fhearraigh","album":"Metal Gear Solid Vocal Tracks","year":"1998","art":"https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/2131630/library_600x900.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/a3/c3/36/a3c3360d-c2c5-8ba4-be30-5c75a7f93f78/mzaf_777302317364367532.plus.aac.p.m4a","bpm":92,"palette":["#a855f7","#1a0f33"]},"halo_ce":{"id":"game_halo_ce","mediaType":"game","itunesId":1682511805,"title":"Halo: Combat Evolved","artist":"Xbox · Sci-Fi FPS (2001)","themeTitle":"Halo Theme Mjolnir Mix","themeArtist":"Martin O'Donnell & Michael Salvatori","spotifyQuery":"Halo Theme Mjolnir Mix Martin O'Donnell & Michael Salvatori","album":"Halo 2, Vol. 1 (Original Soundtrack)","year":"2001","art":"https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/976730/library_600x900.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/10/de/96/10de9690-6342-0d8d-c451-9e9e98e90884/mzaf_270105940492179183.plus.aac.p.m4a","bpm":112,"palette":["#ec4899","#240f24"]},"kingdom_hearts":{"id":"game_kingdom_hearts","mediaType":"game","itunesId":1670071086,"title":"Kingdom Hearts","artist":"PS2 · Action RPG (2002)","themeTitle":"SIMPLE AND CLEAN (- KINGDOM Orchestra Instrumental Version -)","themeArtist":"Hikaru Utada","spotifyQuery":"SIMPLE AND CLEAN (- KINGDOM Orchestra Instrumental Version -) Hikaru Utada","album":"KINGDOM HEARTS (HD 1.5 ReMIX) [Original Soundtrack]","year":"2002","art":"https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/2552430/library_600x900.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/86/1f/e8/861fe808-4794-45ed-ce73-af90211db879/mzaf_10284575745723258850.plus.aac.p.m4a","bpm":108,"palette":["#38bdf8","#0c1e3a"]},"gta_sa":{"id":"game_gta_sa","mediaType":"game","itunesId":95827906,"title":"Grand Theft Auto: San Andreas","artist":"PS2/PC · Open World (2004)","themeTitle":"Welcome to the Jungle","themeArtist":"Guns N' Roses","spotifyQuery":"Welcome to the Jungle Guns N' Roses","album":"Lean On Me (Original Motion Picture Soundtrack)","year":"2004","art":"https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1547000/library_600x900.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/64/91/4f/64914fc0-f53f-0672-e9b3-6604f3f1a082/mzaf_18210451020825582293.plus.aac.p.m4a","bpm":124,"palette":["#38bdf8","#0c1e3a"]},"wow":{"id":"game_wow","mediaType":"game","itunesId":1810417134,"title":"World of Warcraft","artist":"PC · MMORPG (2004)","themeTitle":"Legends of Azeroth (Main Title)","themeArtist":"Jason Hayes & Various Artists","spotifyQuery":"Legends of Azeroth (Main Title) Jason Hayes & Various Artists","album":"World of Warcraft Original Soundtrack","year":"2004","art":"https://m.media-amazon.com/images/M/MV5BOTViZDllZTAtMjZmNC00MzA3LWFkODktNzgxYmY1NWQzM2Q3XkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/ff/bc/a1/ffbca115-f07b-c1dd-fa34-2d522b870524/mzaf_555006609487410449.plus.aac.p.m4a","bpm":92,"palette":["#a855f7","#1a0f33"]},"shadow_colossus":{"id":"game_shadow_colossus","mediaType":"game","itunesId":1849709001,"title":"Shadow of the Colossus","artist":"PS2 · Action-Adventure (2005)","themeTitle":"The Wind That Binds Memories","themeArtist":"Justin Otani","spotifyQuery":"The Wind That Binds Memories Justin Otani","album":"Voices of Starlight - EP","year":"2005","art":"https://m.media-amazon.com/images/M/MV5BMWE4ZjJjYWMtYjYxZC00ZjQ3LTlmMGUtOWQxZWJjYzc4M2Q2XkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/bb/26/24/bb2624e9-c1ae-4032-9780-9e4f330c547c/mzaf_4644143279083357986.plus.aac.p.m4a","bpm":118,"palette":["#ec4899","#240f24"]},"god_of_war":{"id":"game_god_of_war","mediaType":"game","itunesId":1797624607,"title":"God of War","artist":"PS2 · Hack & Slash (2005)","themeTitle":"The Vengeful Spartan","themeArtist":"Gerard Marino","spotifyQuery":"The Vengeful Spartan Gerard Marino","album":"God of War (2005) (Original Soundtrack from the Video Game)","year":"2005","art":"https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1593500/library_600x900.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/c9/d8/49/c9d8496b-46be-f2b1-7bf3-4bf9f5f4087c/mzaf_2767626557837394432.plus.aac.p.m4a","bpm":116,"palette":["#a855f7","#1a0f33"]},"portal":{"id":"game_portal","mediaType":"game","itunesId":270749989,"title":"Portal","artist":"PC · First-Person Puzzle (2007)","themeTitle":"Still Alive","themeArtist":"GLaDOS & Jonathan Coulton","spotifyQuery":"Still Alive GLaDOS & Jonathan Coulton","album":"The Orange Box (Original Soundtrack)","year":"2007","art":"https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/400/library_600x900.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/f1/1f/62/f11f6274-a8a4-cbae-24a6-6ac656973033/mzaf_16715459062748520529.plus.aac.p.m4a","bpm":124,"palette":["#10b981","#0b2421"]},"bioshock":{"id":"game_bioshock","mediaType":"game","itunesId":322025962,"title":"BioShock","artist":"Xbox 360/PC · Immersive Sim (2007)","themeTitle":"Beyond the Sea","themeArtist":"Bobby Darin","spotifyQuery":"Beyond the Sea Bobby Darin","album":"Goodfellas (Music from the Motion Picture)","year":"2007","art":"https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/7670/library_600x900.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/16/aa/ad/16aaad95-e13a-32de-57ba-2c4f55998acb/mzaf_13725155964173273247.plus.aac.p.m4a","bpm":104,"palette":["#38bdf8","#0c1e3a"]},"mass_effect":{"id":"game_mass_effect","mediaType":"game","itunesId":1477894368,"title":"Mass Effect","artist":"Xbox 360/PC · Sci-Fi RPG (2007)","themeTitle":"M4, Pt. II","themeArtist":"Faunts & EA Games Soundtrack","spotifyQuery":"M4, Pt. II Faunts & EA Games Soundtrack","album":"Mass Effect (EA Games Soundtrack)","year":"2007","art":"https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1328670/library_600x900.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/0a/bb/7c/0abb7cc2-da0b-69f1-6f30-0c19c4739599/mzaf_8337238714207960640.plus.aac.p.m4a","bpm":118,"palette":["#ec4899","#240f24"]},"mario_galaxy":{"id":"game_mario_galaxy","mediaType":"game","itunesId":1526983846,"title":"Super Mario Galaxy","artist":"Wii · 3D Platformer (2007)","themeTitle":"Gusty Garden Galaxy // Super Mario Galaxy","themeArtist":"Simon Loveridge","spotifyQuery":"Gusty Garden Galaxy // Super Mario Galaxy Simon Loveridge","album":"Video Game Metal, Vol. 2","year":"2007","art":"https://m.media-amazon.com/images/M/MV5BNjA0Yjc4YzYtM2I3Mi00ZDkzLWE3ZjAtNWQ3YmJmMzZjZDI2XkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview114/v4/37/f6/51/37f651ea-e108-70f4-6253-652f1cee9f35/mzaf_7793035868737967661.plus.aac.p.m4a","bpm":136,"palette":["#ef4444","#1b0d1e"]},"minecraft":{"id":"game_minecraft","mediaType":"game","itunesId":1867885632,"title":"Minecraft","artist":"PC/Multi · Sandbox (2011)","themeTitle":"Sweden","themeArtist":"C418","spotifyQuery":"Sweden C418","album":"Minecraft - Volume Alpha","year":"2011","art":"https://m.media-amazon.com/images/M/MV5BMjM4MzE0MGItY2U4OS00MTU5LTgwNWUtYzMxZjMzMTQ5Yjg1XkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/af/31/01/af310107-0572-ec8a-0e8b-d99035407230/mzaf_13152283240780583171.plus.aac.p.m4a","bpm":80,"palette":["#ec4899","#240f24"]},"skyrim":{"id":"game_skyrim","mediaType":"game","itunesId":1849547040,"title":"The Elder Scrolls V: Skyrim","artist":"PC/Console · Action RPG (2011)","themeTitle":"Dragonborn","themeArtist":"Jeremy Soule","spotifyQuery":"Dragonborn Jeremy Soule","album":"The Elder Scrolls V: Skyrim (Original Game Soundtrack)","year":"2011","art":"https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/489830/library_600x900.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/e1/f6/74/e1f6743e-3def-9555-70c6-669174974dc8/mzaf_15684803984770121721.plus.aac.p.m4a","bpm":110,"palette":["#38bdf8","#0c1e3a"]},"portal2":{"id":"game_portal2","mediaType":"game","itunesId":925118655,"title":"Portal 2","artist":"PC/Console · Puzzle (2011)","themeTitle":"Want You Gone (Live 2014)","themeArtist":"Jonathan Coulton","spotifyQuery":"Want You Gone (Live 2014) Jonathan Coulton","album":"JoCo Live","year":"2011","art":"https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/620/library_600x900.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview115/v4/79/24/91/792491bc-d525-8334-c5fd-ca5004d7b135/mzaf_7999767833551200295.plus.aac.p.m4a","bpm":128,"palette":["#fb923c","#261215"]},"witcher3":{"id":"game_witcher3","mediaType":"game","itunesId":1333502475,"title":"The Witcher 3: Wild Hunt","artist":"PC/Console · Action RPG (2015)","themeTitle":"Silver For Monsters...","themeArtist":"Percival & Marcin Przybylowicz","spotifyQuery":"Silver For Monsters... Percival & Marcin Przybylowicz","album":"The Witcher 3: Wild Hunt (Original Game Soundtrack)","year":"2015","art":"https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/292030/library_600x900.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/b0/e6/23/b0e623da-1870-503f-615b-1603a231ec57/mzaf_13058031835252118655.plus.aac.p.m4a","bpm":132,"palette":["#a855f7","#1a0f33"]},"undertale":{"id":"game_undertale","mediaType":"game","itunesId":6813343186,"title":"Undertale","artist":"Indie · Narrative RPG (2015)","themeTitle":"Megalovania","themeArtist":"Toby Fox","spotifyQuery":"Megalovania Toby Fox","album":"Undertale Soundtrack","year":"2015","art":"https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/391540/library_600x900.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/ff/9d/27/ff9d270c-81b2-df99-80f5-5b87048ae88f/mzaf_16037815512034579723.plus.aac.p.m4a","bpm":148,"palette":["#fb923c","#261215"]},"doom_16":{"id":"game_doom_16","mediaType":"game","itunesId":1885803774,"title":"DOOM (2016)","artist":"PC/Console · FPS (2016)","themeTitle":"Bfg Division","themeArtist":"Mick Gordon","spotifyQuery":"Bfg Division Mick Gordon","album":"DOOM (Original Game Soundtrack)","year":"2016","art":"https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/379720/library_600x900.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/ec/a5/b4/eca5b4b0-5ee3-6005-ea4e-dd7ef9c9868e/mzaf_8633408385242155073.plus.aac.p.m4a","bpm":150,"palette":["#ec4899","#240f24"]},"persona5":{"id":"game_persona5","mediaType":"game","itunesId":1226946007,"title":"Persona 5","artist":"PS4 · JRPG (2016)","themeTitle":"Last Surprise","themeArtist":"Lyn","spotifyQuery":"Last Surprise Lyn","album":"Persona 5 (Original Soundtrack)","year":"2016","art":"https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1687950/library_600x900.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/f6/89/fc/f689fcbd-0651-e9bb-b457-73ec77cce828/mzaf_2489711117724211905.plus.aac.p.m4a","bpm":118,"palette":["#ef4444","#1b0d1e"]},"stardew":{"id":"game_stardew","mediaType":"game","itunesId":1158129392,"title":"Stardew Valley","artist":"Indie · Farming RPG (2016)","themeTitle":"Stardew Valley Overture","themeArtist":"ConcernedApe","spotifyQuery":"Stardew Valley Overture ConcernedApe","album":"Stardew Valley (Original Game Soundtrack)","year":"2016","art":"https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/413150/library_600x900.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/71/4d/3b/714d3bc0-d9a4-de54-2140-5e5e7dd73161/mzaf_4511795640020057180.plus.aac.p.m4a","bpm":112,"palette":["#a855f7","#1a0f33"]},"hollow_knight":{"id":"game_hollow_knight","mediaType":"game","itunesId":1263341723,"title":"Hollow Knight","artist":"Indie · Metroidvania (2017)","themeTitle":"Greenpath","themeArtist":"Christopher Larkin","spotifyQuery":"Greenpath Christopher Larkin","album":"Hollow Knight (Original Soundtrack)","year":"2017","art":"https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/367520/library_600x900.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/bd/80/94/bd8094ec-c1a9-d2e2-cf8f-2f837668a5e7/mzaf_14110735906055863003.plus.aac.p.m4a","bpm":116,"palette":["#fb923c","#261215"]},"botw":{"id":"game_botw","mediaType":"game","itunesId":1350007980,"title":"The Legend of Zelda: Breath of the Wild","artist":"Switch · Open World (2017)","themeTitle":"Legend of Zelda: Breath of the Wild Main Theme","themeArtist":"String Player Gamer","spotifyQuery":"Legend of Zelda: Breath of the Wild Main Theme String Player Gamer","album":"Rebirth","year":"2017","art":"https://m.media-amazon.com/images/M/MV5BY2QwOGJlZDQtMDhhNi00M2YwLWFiNzctZGI3NDc4ZGY0OGZjXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview115/v4/e1/2c/6a/e12c6ac0-8cd3-b4de-3c3e-53f5217fd17e/mzaf_5982156323086290506.plus.aac.p.m4a","bpm":106,"palette":["#ef4444","#1b0d1e"]},"cuphead":{"id":"game_cuphead","mediaType":"game","itunesId":1305353575,"title":"Cuphead","artist":"Indie · Run & Gun (2017)","themeTitle":"Don't Deal with the Devil (Instrumental)","themeArtist":"Kristofer Maddigan","spotifyQuery":"Don't Deal with the Devil (Instrumental) Kristofer Maddigan","album":"Cuphead (Original Soundtrack)","year":"2017","art":"https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/268910/library_600x900.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/1e/4f/6d/1e4f6d98-bcb9-038b-5657-b505f6babf1d/mzaf_1524007277835918845.plus.aac.p.m4a","bpm":160,"palette":["#fb923c","#261215"]},"nier":{"id":"game_nier","mediaType":"game","itunesId":1212177091,"title":"NieR:Automata","artist":"PS4/PC · Action RPG (2017)","themeTitle":"Weight of the World English Version - J’Nique Nicole","themeArtist":"Keiichi Okabe","spotifyQuery":"Weight of the World English Version - J’Nique Nicole Keiichi Okabe","album":"NieR:Automata Original Soundtrack","year":"2017","art":"https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/524220/library_600x900.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/bc/21/05/bc210534-f3fd-ddc1-09c6-bebda8041b6d/mzaf_643931555221032567.plus.aac.p.m4a","bpm":110,"palette":["#38bdf8","#0c1e3a"]},"rdr2":{"id":"game_rdr2","mediaType":"game","itunesId":1466175402,"title":"Red Dead Redemption 2","artist":"Console/PC · Open World (2018)","themeTitle":"Unshaken","themeArtist":"D'Angelo","spotifyQuery":"Unshaken D'Angelo","album":"The Music of Red Dead Redemption 2 (Original Soundtrack)","year":"2018","art":"https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1174180/library_600x900.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/5e/82/8e/5e828e16-3652-18d9-7b37-949a229e33a9/mzaf_2381864692990687527.plus.aac.p.m4a","bpm":88,"palette":["#38bdf8","#0c1e3a"]},"celeste":{"id":"game_celeste","mediaType":"game","itunesId":1544899660,"title":"Celeste","artist":"Indie · Precision Platformer (2018)","themeTitle":"First Steps","themeArtist":"Lena Raine","spotifyQuery":"First Steps Lena Raine","album":"Celeste (Original Soundtrack)","year":"2018","art":"https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/504230/library_600x900.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/e3/4c/8e/e34c8e4e-3d50-8923-9cf7-826dd6efe1ae/mzaf_10745017085748173850.plus.aac.p.m4a","bpm":122,"palette":["#ef4444","#1b0d1e"]},"hades":{"id":"game_hades","mediaType":"game","itunesId":1531339863,"title":"Hades","artist":"Indie · Action Roguelike (2020)","themeTitle":"Good Riddance (Eurydice Solo)","themeArtist":"Darren Korb","spotifyQuery":"Good Riddance (Eurydice Solo) Darren Korb","album":"Hades: Original Soundtrack","year":"2020","art":"https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1145360/library_600x900.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/28/41/37/28413779-66b5-9203-1ecd-34a3e9b1879c/mzaf_11642292265593864404.plus.aac.p.m4a","bpm":126,"palette":["#ef4444","#1b0d1e"]},"animal_crossing":{"id":"game_animal_crossing","mediaType":"game","itunesId":1521797492,"title":"Animal Crossing: New Horizons","artist":"Switch · Cozy Sim (2020)","themeTitle":"Welcome Horizons","themeArtist":"Arcade Player","spotifyQuery":"Welcome Horizons Arcade Player","album":"The Themes of Animal Crossing, New Horizons - EP","year":"2020","art":"https://m.media-amazon.com/images/M/MV5BYTkzMTIxMjktNzBkOC00NDM3LWFhN2MtYmJkMGUzZTEyMjZiXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/12/d4/fc/12d4fc91-daca-21c0-e2f6-c9f0d6a1e5a9/mzaf_4968223718094605441.plus.aac.p.m4a","bpm":118,"palette":["#10b981","#0b2421"]},"ff7_remake":{"id":"game_ff7_remake","mediaType":"game","itunesId":1513524119,"title":"Final Fantasy VII Remake","artist":"PS4/PC · Action RPG (2020)","themeTitle":"Hollow (FFVII REMAKE)","themeArtist":"Yosh","spotifyQuery":"Hollow (FFVII REMAKE) Yosh","album":"FINAL FANTASY VII REMAKE (Original Soundtrack)","year":"2020","art":"https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1462040/library_600x900.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview115/v4/65/cb/91/65cb9144-cca2-b622-12a9-cceb1819828a/mzaf_5733221116668652602.plus.aac.p.m4a","bpm":112,"palette":["#eab308","#211912"]},"ghost_tsushima":{"id":"game_ghost_tsushima","mediaType":"game","itunesId":1521542378,"title":"Ghost of Tsushima","artist":"PS4/PC · Open World (2020)","themeTitle":"The Way of the Ghost","themeArtist":"Ilan Eshkeri","spotifyQuery":"The Way of the Ghost Ilan Eshkeri","album":"Ghost of Tsushima (Music from the Video Game)","year":"2020","art":"https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/2215430/library_600x900.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/cf/39/96/cf39968c-cea5-bf76-3490-975361a9b871/mzaf_15180118052060743294.plus.aac.p.m4a","bpm":96,"palette":["#38bdf8","#0c1e3a"]},"cyberpunk":{"id":"game_cyberpunk","mediaType":"game","itunesId":1474077432,"title":"Cyberpunk 2077","artist":"PC/Console · Action RPG (2020)","themeTitle":"Never Fade Away","themeArtist":"SAMURAI","spotifyQuery":"Never Fade Away SAMURAI","album":"Never Fade Away - Single","year":"2020","art":"https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1091500/library_600x900.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/ae/74/a5/ae74a5c7-6b21-c1ac-1659-21a2c8b36040/mzaf_15372929931569302481.plus.aac.p.m4a","bpm":136,"palette":["#a855f7","#1a0f33"]},"elden_ring":{"id":"game_elden_ring","mediaType":"game","itunesId":1690834526,"title":"Elden Ring","artist":"PC/Console · Action RPG (2022)","themeTitle":"Elden Ring: Main Theme (feat. Otamazoo & Tsukasa Saitoh)","themeArtist":"Elis Tranemyr","spotifyQuery":"Elden Ring: Main Theme (feat. Otamazoo & Tsukasa Saitoh) Elis Tranemyr","album":"Video Game Classics #1 (feat. Otamazoo) - EP","year":"2022","art":"https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1245620/library_600x900.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview126/v4/1c/8e/98/1c8e987d-b194-16be-f766-6af388751d93/mzaf_9663922064782815568.plus.aac.p.m4a","bpm":108,"palette":["#38bdf8","#0c1e3a"]},"gow_ragnarok":{"id":"game_gow_ragnarok","mediaType":"game","itunesId":1651184022,"title":"God of War Ragnarok","artist":"PS5/PC · Action-Adventure (2022)","themeTitle":"God of War Ragnarök (feat. Eivør)","themeArtist":"Bear McCreary","spotifyQuery":"God of War Ragnarök (feat. Eivør) Bear McCreary","album":"God of War Ragnarök (Original Soundtrack)","year":"2022","art":"https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/2322010/library_600x900.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/c5/4a/7d/c54a7dd1-1ad6-ea11-1e02-d6bd49c2b659/mzaf_3555127547389136110.plus.aac.p.m4a","bpm":96,"palette":["#f59e0b","#18102b"]},"bg3":{"id":"game_bg3","mediaType":"game","itunesId":1705384083,"title":"Baldur's Gate 3","artist":"PC/Console · CRPG (2023)","themeTitle":"Down by the River","themeArtist":"Borislav Slavov","spotifyQuery":"Down by the River Borislav Slavov","album":"Baldur's Gate 3 (Original Game Soundtrack)","year":"2023","art":"https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1086940/library_600x900.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/dc/86/32/dc8632da-ea23-9267-5842-34095ddd7e9e/mzaf_1801736116672986428.plus.aac.p.m4a","bpm":106,"palette":["#fb923c","#261215"]},"re4_remake":{"id":"game_re4_remake","mediaType":"game","itunesId":1707997377,"title":"Resident Evil 4","artist":"Console/PC · Survival Horror (2023)","themeTitle":"Save Theme (Remake Version)","themeArtist":"大本望美 & Shusaku Uchiyama","spotifyQuery":"Save Theme (Remake Version) 大本望美 & Shusaku Uchiyama","album":"RESIDENT EVIL 4 (Original Soundtrack)","year":"2023","art":"https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/2050650/library_600x900.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/81/2f/86/812f868e-bfdc-fb93-bf3b-acfffaf9bac7/mzaf_18441499087033295573.plus.aac.p.m4a","bpm":88,"palette":["#f59e0b","#18102b"]},"astro_bot":{"id":"game_astro_bot","mediaType":"game","itunesId":1770364316,"title":"Astro Bot","artist":"PS5 · 3D Platformer (2024)","themeTitle":"Astro","themeArtist":"Kenneth C M Young","spotifyQuery":"Astro Kenneth C M Young","album":"ASTRO BOT (Original Soundtrack)","year":"2024","art":"https://m.media-amazon.com/images/M/MV5BOTUxZGNhNDMtZDFkZi00MDM3LTliYTctN2MxYWM2ODJmMTAxXkEyXkFqcGc@._V1_UX500_.jpg","previewUrl":"https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/5f/87/3d/5f873db7-2c52-e4a7-8437-5a62f32e463e/mzaf_16867333393300856592.plus.aac.p.m4a","bpm":130,"palette":["#fb923c","#261215"]}};
function daycutBuildMediaHeats(catalog, defs){
  return defs.map(([id, label, short, keys]) => ({
    id, label, short,
    tracks:keys.map(k => catalog[k]).filter(Boolean)
  }));
}
const DAYCUT_TV_HEATS = daycutBuildMediaHeats(DAYCUT_TV_CATALOG, [
  ["tv_iconic", "Iconic TV", "Iconic", ["breaking_bad", "sopranos", "got", "stranger_things", "friends", "the_office", "seinfeld", "succession", "simpsons", "twin_peaks", "the_wire", "mad_men", "lost", "bcs", "x_files", "fresh_prince"]],
  ["tv_80s", "80s TV Classics", "80s", ["cheers", "knight_rider", "miami_vice", "golden_girls", "full_house", "ducktales", "tmnt_87", "saved_bell", "seinfeld", "simpsons", "twin_peaks", "fresh_prince", "x_files", "friends"]],
  ["tv_90s", "90s TV Icons", "90s", ["twin_peaks", "fresh_prince", "x_files", "friends", "evangelion", "buffy", "pokemon", "cowboy_bebop", "sopranos", "spongebob", "seinfeld", "simpsons", "curb", "the_wire"]],
  ["tv_00s", "2000s Prestige & Comedy", "00s", ["curb", "scrubs", "the_wire", "naruto", "lost", "the_office", "always_sunny", "avatar_tla", "mad_men", "breaking_bad", "himym", "parks_rec", "community", "sopranos"]],
  ["tv_10s", "2010s Peak TV", "10s", ["got", "b99", "aot", "peaky_blinders", "bojack", "true_detective", "bcs", "stranger_things", "succession", "mandalorian", "narcos", "atlanta", "adventure_time", "gravity_falls"]],
  ["tv_20s", "2020s Streaming Hits", "20s", ["ted_lasso", "white_lotus", "arcane", "squid_game", "severance", "the_bear", "edgerunners", "andor", "last_of_us", "fallout", "mandalorian", "bcs", "succession", "atlanta"]],
  ["tv_sitcoms", "Sitcoms", "Sitcoms", ["fresh_prince", "parks_rec", "b99", "community", "always_sunny", "curb", "cheers", "scrubs", "himym", "full_house", "friends", "the_office", "seinfeld", "ted_lasso", "golden_girls"]],
  ["tv_anime", "Anime & Cartoons", "Anime", ["cowboy_bebop", "evangelion", "aot", "naruto", "avatar_tla", "pokemon", "spongebob", "adventure_time", "gravity_falls", "arcane", "edgerunners", "ducktales", "tmnt_87", "simpsons"]]
]);
const DAYCUT_MOVIE_HEATS = daycutBuildMediaHeats(DAYCUT_MOVIE_CATALOG, [
  ["mv_blockbusters", "Blockbusters", "Classics", ["star_wars", "jurassic_park", "dark_knight", "interstellar", "bttf", "pulp_fiction", "titanic", "lotr", "the_matrix", "ghostbusters", "inception", "jaws", "gladiator", "gotg", "top_gun", "dune"]],
  ["mv_70s_80s", "70s–80s Cinema", "70s–80s", ["godfather", "jaws", "rocky", "star_wars", "raiders", "blade_runner", "ghostbusters", "bttf", "breakfast_club", "top_gun", "footloose", "dirty_dancing", "lion_king", "goodfellas"]],
  ["mv_90s", "90s Cinema", "90s", ["goodfellas", "aladdin", "jurassic_park", "pulp_fiction", "forrest_gump", "lion_king", "toy_story", "titanic", "the_matrix", "fight_club", "trainspotting", "gladiator", "bttf", "ghostbusters"]],
  ["mv_00s", "2000s Cinema", "00s", ["gladiator", "lotr", "harry_potter", "shrek", "spirited_away", "spider_man", "pirates", "lost_in_trans", "incredibles", "dark_knight", "up", "the_matrix", "fight_club", "inception"]],
  ["mv_10s", "2010s Cinema", "10s", ["inception", "tron_legacy", "drive", "frozen", "interstellar", "gotg", "fury_road", "la_la_land", "coco", "spider_verse", "tenet", "dune", "up", "dark_knight"]],
  ["mv_20s", "2020s Cinema", "20s", ["tenet", "dune", "encanto", "maverick", "everything_everywhere", "the_batman", "oppenheimer", "barbie", "across_verse", "dune_2", "spider_verse", "la_la_land", "interstellar", "top_gun"]],
  ["mv_animated", "Animated Classics", "Animated", ["lion_king", "toy_story", "frozen", "spider_verse", "spirited_away", "aladdin", "incredibles", "up", "coco", "encanto", "shrek", "across_verse", "everything_everywhere", "barbie"]],
  ["mv_scifi_ost", "Sci-Fi & 80s OST", "Sci-Fi", ["top_gun", "raiders", "gotg", "jaws", "dune", "breakfast_club", "footloose", "dirty_dancing", "tron_legacy", "blade_runner", "star_wars", "bttf", "the_matrix", "interstellar", "dune_2"]]
]);
const DAYCUT_GAME_HEATS = daycutBuildMediaHeats(DAYCUT_GAME_CATALOG, [
  ["gm_retro", "80s–90s Retro", "Retro", ["tetris", "mario_bros", "sonic_91", "sf2", "doom_93", "super_metroid", "chrono_trigger", "ff7", "ocarina", "mgs_98", "halo_ce", "kingdom_hearts", "gta_sa", "shadow_colossus"]],
  ["gm_00s", "2000s Legends", "2000s", ["halo_ce", "kingdom_hearts", "gta_sa", "wow", "shadow_colossus", "god_of_war", "portal", "bioshock", "mass_effect", "mario_galaxy", "mgs_98", "ocarina", "ff7", "minecraft"]],
  ["gm_10s", "2010s Classics", "2010s", ["minecraft", "skyrim", "witcher3", "undertale", "doom_16", "persona5", "hollow_knight", "botw", "nier", "rdr2", "portal2", "stardew", "cuphead", "celeste"]],
  ["gm_20s", "2020s Hits", "2020s", ["hades", "animal_crossing", "ff7_remake", "ghost_tsushima", "cyberpunk", "elden_ring", "gow_ragnarok", "bg3", "re4_remake", "astro_bot", "botw", "rdr2", "nier", "persona5"]],
  ["gm_rpg", "RPG & Adventure", "RPG", ["chrono_trigger", "ff7", "ocarina", "kingdom_hearts", "mass_effect", "skyrim", "witcher3", "persona5", "elden_ring", "bg3", "ff7_remake", "nier", "cyberpunk", "wow"]],
  ["gm_nint_indie", "Nintendo & Indie", "Indie/Nint", ["mario_bros", "ocarina", "mario_galaxy", "minecraft", "undertale", "stardew", "hollow_knight", "botw", "celeste", "hades", "cuphead", "animal_crossing", "tetris", "chrono_trigger"]]
]);

let daycutActiveAudio = null;
const daycutPreviewCache = new Map();
const daycutSpotifyResolveCache = new Map();
const daycutLoadedArtSet = new Set();
const DAYCUT_JUNK_RE = /\b(karaoke|tribute|lullaby|made famous|in the style of|cover band|8-?bit|kidz bop|soundalike|workout mix|glee cast|a cappella|acappella|ringtone)\b/i;
const DAYCUT_SEEN_KEY = "ra_daycut_seen_v1";
const daycutGlobalSeen = new Map();
const daycutLastHeatIdx = { song:-1, tv:-1, movie:-1, game:-1 };
let daycutGlobalSeed = (typeof Date !== "undefined" ? (Date.now() % 97) : 1) + 1;

function daycutGenSig(g){
  return `${g?.kind || "song"}:${g?.mode || "chip"}:${g?.chipId || ""}:${g?.value || ""}:${g?.year || ""}:${g?.query || ""}:${g?.deep ? 1 : 0}`;
}

function daycutReadGlobalSeen(sig){
  if(!sig) return new Set();
  if(!daycutGlobalSeen.size && typeof LS === "object" && typeof LS?.get === "function"){
    try{
      const saved = LS.get(DAYCUT_SEEN_KEY);
      if(saved && typeof saved === "object"){
        for(const [k, arr] of Object.entries(saved)){
          if(Array.isArray(arr) && arr.length) daycutGlobalSeen.set(k, arr.slice(-72));
        }
      }
    }catch(e){
      if(typeof console === "object" && console?.warn) console.warn("daycutReadGlobalSeen:", e);
    }
  }
  return new Set(daycutGlobalSeen.get(sig) || []);
}

function daycutRecordGlobalSeen(sig, tracks){
  if(!sig || !Array.isArray(tracks) || !tracks.length) return;
  const cur = new Set(daycutReadGlobalSeen(sig));
  for(const tr of tracks){
    const k = tr?.key || tr?.id;
    if(k) cur.add(String(k));
  }
  const pruned = [...cur].slice(-72);
  daycutGlobalSeen.delete(sig);
  daycutGlobalSeen.set(sig, pruned);
  while(daycutGlobalSeen.size > 40){
    const oldest = daycutGlobalSeen.keys().next().value;
    if(oldest) daycutGlobalSeen.delete(oldest);
    else break;
  }
  if(typeof LS === "object" && typeof LS?.set === "function"){
    const payload = {};
    for(const [k, arr] of daycutGlobalSeen.entries()) payload[k] = arr;
    LS.set(DAYCUT_SEEN_KEY, payload);
  }
}

function daycutShuffleWithSeed(arr, seed = 1){
  const out = [...(Array.isArray(arr) ? arr : [])];
  let s = ((Number(seed) || 1) * 2654435761 + 1013904223) >>> 0;
  for(let i = out.length - 1; i > 0; i--){
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const j = s % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const DAYCUT_GENRE_PEER_IDS = {
  hiphop:new Set(["dc_hits90s_4","dc_hits90s_8","dc_hits00s_4","dc_hits00s_7","dc_hits00s_9","dc_hits00s_1","dc_hits10s_3","dc_hits10s_8","dc_hits10s_9","dc_hits20s_5"]),
  rnb:new Set(["dc_hits90s_3","dc_hits90s_10","dc_hits00s_3","dc_hits00s_5","dc_hits70s_4","dc_hits70s_5","dc_hits70s_7","dc_hits70s_8","dc_hits20s_6"]),
  rock:new Set(["dc_hits90s_1","dc_hits90s_2","dc_hits90s_6","dc_hits90s_9","dc_hits80s_4","dc_hits80s_5","dc_hits80s_6","dc_hits80s_7","dc_hits80s_9","dc_hits00s_2","dc_hits00s_8","dc_hits10s_5","dc_hits70s_1","dc_hits70s_2","dc_hits70s_3","dc_hits70s_6","dc_hits70s_10"]),
  pop:new Set(["dc_hits90s_5","dc_hits90s_7","dc_hits80s_1","dc_hits80s_2","dc_hits80s_3","dc_hits80s_8","dc_hits80s_10","dc_hits00s_6","dc_hits00s_10","dc_hits10s_1","dc_hits10s_2","dc_hits10s_4","dc_hits10s_6","dc_hits10s_10","dc_hits20s_1","dc_hits20s_2","dc_hits20s_3","dc_hits20s_4","dc_hits20s_7","dc_hits20s_8","dc_hits20s_9","dc_hits20s_10","dc_hits70s_9"])
};

function daycutPeerTracksForHeat(mt, heat){
  if(!heat) return [];
  if(mt !== "song"){
    return daycutCatalogForMedia(mt);
  }
  const all = [];
  for(const h of DAYCUT_STARTER_HEATS){
    if(h.id === heat.id) continue;
    all.push(...(h.tracks || []));
  }
  const mDec = String(heat.era || "").match(/^(\d{3})0s$/);
  if(mDec){
    const pre = mDec[1];
    return all.filter(t => String(t?.year || "").startsWith(pre));
  }
  const peerIds = DAYCUT_GENRE_PEER_IDS[heat.id];
  return peerIds ? all.filter(t => peerIds.has(t?.id)) : [];
}

function daycutDealCuratedTracks(mt, heat, targetCount = 8, optsDeal = {}){
  const want = clampNum(targetCount, 2, 12, 8);
  const seed = Number(optsDeal.seed) || (daycutGlobalSeed++);
  const sig = optsDeal.sig || daycutGenSig({ kind:mt, mode:"chip", chipId:heat?.id || "", pack:optsDeal.pack || mt, label:heat?.label || "" });
  const excl = daycutReadGlobalSeen(sig);
  if(optsDeal.localSeenKeys instanceof Set){
    for(const k of optsDeal.localSeenKeys) excl.add(String(k));
  }
  const normList = list => (Array.isArray(list) ? list : []).map((t, i) => daycutNormalizeTrack(t, i)).filter(t => t && t.title);
  const primary = normList(heat?.tracks || []);
  const peers = normList(daycutPeerTracksForHeat(mt, heat));
  const used = new Set();
  const unseenPrimary = [], seenPrimary = [], unseenPeer = [], seenPeer = [];
  for(const t of primary){
    if(used.has(t.key)) continue;
    used.add(t.key);
    if(excl.has(t.key)) seenPrimary.push(t);
    else unseenPrimary.push(t);
  }
  for(const t of peers){
    if(used.has(t.key)) continue;
    used.add(t.key);
    if(excl.has(t.key)) seenPeer.push(t);
    else unseenPeer.push(t);
  }
  const freshBucket = [
    ...daycutShuffleWithSeed(unseenPrimary, seed + 1),
    ...daycutShuffleWithSeed(unseenPeer, seed + 3)
  ];
  const seenBucket = [
    ...daycutShuffleWithSeed(seenPrimary, seed + 5),
    ...daycutShuffleWithSeed(seenPeer, seed + 9)
  ];
  const combined = [...freshBucket, ...seenBucket];
  if(!combined.length) return [];
  const head = daycutShuffleWithSeed(combined.slice(0, want), seed + 13);
  return [...head, ...combined.slice(want)];
}

function daycutPaletteFromSeed(seed){
  const pal = [
    ["#ff3879","#191038"],["#00e0ff","#0e2240"],["#ff9f1c","#291438"],["#38e589","#0f2930"],
    ["#a855f7","#1c0e3a"],["#f43f5e","#24102b"],["#38bdf8","#101d3b"],["#facc15","#261918"]
  ];
  const s = String(seed || "");
  let h = 0;
  for(let i = 0; i < s.length; i++) h = ((h * 31) + s.charCodeAt(i)) >>> 0;
  return pal[h % pal.length];
}

function daycutArt600(u){
  const safe = typeof songlessSafeArtUrl === "function" ? songlessSafeArtUrl(u || "") : "";
  return safe ? safe.replace(/\/\d+x\d+bb\.(jpg|png)$/i, "/600x600bb.jpg") : "";
}

function daycutIsCleanItunesItem(item, wantTitle = ""){
  if(!item || item.wrapperType !== "track" || item.kind !== "song") return false;
  if(!item.artworkUrl100 || !item.previewUrl) return false;
  const hay = `${item.trackName || ""} ${item.artistName || ""} ${item.collectionName || ""}`;
  if(DAYCUT_JUNK_RE.test(hay)) return false;
  const lowT = String(item.trackName || "").toLowerCase();
  const qLow = String(wantTitle || "").toLowerCase();
  if(/\b(live|acoustic|instrumental|sped up|slowed|remix)\b/.test(lowT) && !qLow.includes("remix") && !qLow.includes("live") && !qLow.includes("acoustic")) return false;
  return true;
}

function daycutIsVisualMedia(mt){
  return mt === "tv" || mt === "movie" || mt === "game";
}

function daycutHeatsForMedia(mt){
  return mt === "tv" ? DAYCUT_TV_HEATS : mt === "movie" ? DAYCUT_MOVIE_HEATS : mt === "game" ? DAYCUT_GAME_HEATS : DAYCUT_STARTER_HEATS;
}

function daycutCatalogForMedia(mt){
  if(mt === "tv" && typeof DAYCUT_TV_CATALOG === "object") return Object.values(DAYCUT_TV_CATALOG);
  if(mt === "movie" && typeof DAYCUT_MOVIE_CATALOG === "object") return Object.values(DAYCUT_MOVIE_CATALOG);
  if(mt === "game" && typeof DAYCUT_GAME_CATALOG === "object") return Object.values(DAYCUT_GAME_CATALOG);
  const seen = new Set();
  const out = [];
  for(const h of daycutHeatsForMedia(mt)){
    for(const t of (h.tracks || [])){
      const k = String(t.id || t.title || "");
      if(!seen.has(k)){ seen.add(k); out.push(t); }
    }
  }
  return out;
}

function daycutTrackLabel(tr){
  if(!tr) return "";
  if(tr.themeTitle){
    const kT = String(tr.title || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
    const kTh = String(tr.themeTitle || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
    const isGeneric = kTh === kT + "theme" || kTh === kT + "maintheme" || kTh === kT;
    if(!isGeneric) return `${tr.title} (♪ ${tr.themeTitle})`;
  }
  return tr.artist && !String(tr.artist).startsWith(tr.title) ? `${tr.title} — ${tr.artist}` : tr.title;
}

function daycutThemeSongObj(tr){
  if(!tr || typeof tr !== "object") return tr;
  if(!daycutIsVisualMedia(tr.mediaType)) return tr;
  return {
    ...tr,
    title:tr.themeTitle || tr.title,
    artist:tr.themeArtist || tr.artist,
    album:tr.album || tr.title,
    uri:tr.spotifyUri || tr.uri || "",
    sourceLabel:tr.title
  };
}

function daycutNormalizeTrack(raw, idx = 0){
  const r = raw && typeof raw === "object" ? raw : {};
  const uri = typeof r.uri === "string" ? r.uri : "";
  const spotifyUri = typeof r.spotifyUri === "string" && r.spotifyUri.startsWith("spotify:track:")
    ? r.spotifyUri
    : (uri.startsWith("spotify:track:") ? uri : "");
  const itunesId = Number(r.itunesId) > 0 ? Math.round(Number(r.itunesId)) : (Number(r.trackId) > 0 ? Math.round(Number(r.trackId)) : 0);
  const previewUrl = typeof songlessSafeArtUrl === "function" ? songlessSafeArtUrl(r.previewUrl || "") : "";
  const isSpot = uri.startsWith("spotify:track:") && r.kind !== "local" && !r.local;
  const isLoc = r.kind === "local" || r.local || uri.startsWith("local:") || uri.startsWith("local#") || Number.isInteger(r.localIdx);
  const mediaType = daycutIsVisualMedia(r.mediaType) ? r.mediaType : "song";
  const title = String(r.title || r.name || r.trackName || ("Track " + (idx + 1))).trim();
  const artist = String(r.artist || r.artists || r.artistName || "DayAmp Artist").trim();
  const themeTitle = String(r.themeTitle || "").trim();
  const themeArtist = String(r.themeArtist || "").trim();
  const spotifyQuery = String(r.spotifyQuery || "").trim();
  const album = String(r.album || r.collectionName || r.sourceLabel || "").trim();
  const year = String(r.year || (r.releaseDate ? String(r.releaseDate).slice(0, 4) : "") || "").slice(0, 4);
  const kind = isSpot ? "spotify" : isLoc ? "local" : ((itunesId || previewUrl) ? "catalog" : "synth");
  const key = uri || (itunesId ? (mediaType + ":" + itunesId + ":" + title.toLowerCase()) : "") || r.key || r.id || (kind + ":" + mediaType + ":" + title.toLowerCase() + "|" + artist.toLowerCase());
  const durMs = Math.max(4000, Math.round(Number(r.durMs || r.duration_ms || (previewUrl || itunesId ? 30000 : 180000)) || 180000));
  return {
    id:String(r.id || key || ("dc_" + idx)),
    key:String(key),
    kind,
    mediaType,
    uri,
    spotifyUri,
    spotifyQuery,
    themeTitle,
    themeArtist,
    itunesId,
    previewUrl,
    localIdx:Number.isInteger(r.localIdx) ? r.localIdx : null,
    title,
    artist,
    album,
    vaultRank:String(r.vaultRank || "").slice(0, 24),
    year,
    art:typeof songlessSafeArtUrl === "function" ? songlessSafeArtUrl(r.art || daycutArt600(r.artworkUrl100 || "") || "") : (typeof r.art === "string" ? r.art : ""),
    fallbackArt:typeof songlessSafeArtUrl === "function" ? songlessSafeArtUrl(r.fallbackArt || "") : (typeof r.fallbackArt === "string" ? r.fallbackArt : ""),
    needsTheme:!!(r.needsTheme || r._needsTheme),
    durMs,
    bpm:Math.round(clampNum(r.bpm, 60, 210, 118)),
    wave:typeof r.wave === "string" ? r.wave : "sawtooth",
    notes:Array.isArray(r.notes) && r.notes.length ? r.notes : DAYCUT_FALLBACK_NOTES,
    palette:Array.isArray(r.palette) && r.palette.length >= 2 ? r.palette.slice(0, 2) : daycutPaletteFromSeed(title + artist),
    sourceLabel:String(r.sourceLabel || "").trim()
  };
}

function daycutFromItunesItem(item, sourceLabel = "", idx = 0){
  const id = Number(item?.trackId) > 0 ? Math.round(Number(item.trackId)) : 0;
  const art = daycutArt600(item?.artworkUrl100 || "");
  const previewUrl = typeof songlessSafeArtUrl === "function" ? songlessSafeArtUrl(item?.previewUrl || "") : "";
  if(id && (previewUrl || art)) daycutPreviewCache.set(String(id), { previewUrl, art });
  return daycutNormalizeTrack({
    id:id ? ("itunes_" + id) : ("cat_" + idx),
    itunesId:id,
    title:String(item?.trackName || "").trim(),
    artist:String(item?.artistName || "").trim(),
    album:String(item?.collectionName || "").trim(),
    year:String(item?.releaseDate || "").slice(0, 4),
    art,
    previewUrl,
    durMs:30000,
    sourceLabel
  }, idx);
}

async function daycutHydrateHeatPreviews(tracks = []){
  if(!Array.isArray(tracks) || !tracks.length) return;
  const needIds = [];
  for(const t of tracks){
    if(!t || t.kind === "local" || !t.itunesId) continue;
    const cached = daycutPreviewCache.get(String(t.itunesId));
    if(cached){
      if(!t.previewUrl && cached.previewUrl) t.previewUrl = cached.previewUrl;
      if(!t.art && cached.art) t.art = cached.art;
      continue;
    }
    if(!t.previewUrl) needIds.push(t.itunesId);
  }
  if(!needIds.length || typeof fetch !== "function") return;
  const uniq = [...new Set(needIds.map(x => String(x)))];
  for(let off = 0; off < uniq.length; off += 25){
    const chunk = uniq.slice(off, off + 25);
    const ac = typeof AbortController === "function" ? new AbortController() : null;
    const tid = setTimeout(() => { try{ ac?.abort?.(); }catch{} }, 7000);
    try{
      const resp = await fetch("https://itunes.apple.com/lookup?country=US&id=" + encodeURIComponent(chunk.join(",")), {
        credentials:"omit",
        referrerPolicy:"no-referrer",
        ...(ac ? { signal:ac.signal } : {})
      });
      if(resp && resp.ok){
        const data = await resp.json().catch(() => null);
        for(const item of (data?.results || [])){
          const id = String(item?.trackId || "");
          if(!id) continue;
          const prev = typeof songlessSafeArtUrl === "function" ? songlessSafeArtUrl(item.previewUrl || "") : "";
          const art = daycutArt600(item.artworkUrl100 || "");
          daycutPreviewCache.set(id, { previewUrl:prev, art });
          for(const tr of tracks){
            if(String(tr?.itunesId || "") === id){
              if(!tr.previewUrl && prev) tr.previewUrl = prev;
              if(!tr.art && art) tr.art = art;
            }
          }
        }
      }
    }catch{}
    finally{ clearTimeout(tid); }
  }
}

async function daycutSearchItunes(term, optsSearch = {}){
  if(typeof fetch !== "function" || !String(term || "").trim()) return [];
  const lim = Math.min(50, Math.max(8, Number(optsSearch.limit) || 25));
  const off = Math.max(0, Math.min(180, Number(optsSearch.offset) || 0));
  const ac = typeof AbortController === "function" ? new AbortController() : null;
  const tid = setTimeout(() => { try{ ac?.abort?.(); }catch{} }, 7000);
  try{
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(String(term).trim())}&entity=song&country=US&limit=${lim}${off ? "&offset=" + off : ""}`;
    const resp = await fetch(url, { credentials:"omit", referrerPolicy:"no-referrer", ...(ac ? { signal:ac.signal } : {}) });
    if(!resp || !resp.ok) return [];
    const data = await resp.json().catch(() => null);
    const seen = new Set();
    const out = [];
    for(const item of (data?.results || [])){
      if(!daycutIsCleanItunesItem(item, optsSearch.queryTitle || "")) continue;
      if(typeof optsSearch.filterFn === "function" && !optsSearch.filterFn(item)) continue;
      const tr = daycutFromItunesItem(item, optsSearch.sourceLabel || "", out.length);
      const dedupKey = tr.title.toLowerCase().replace(/\s*[\(\[].*$/, "").trim() + "|" + tr.artist.toLowerCase().split(/[,&]/)[0].trim();
      if(seen.has(dedupKey)) continue;
      seen.add(dedupKey);
      out.push(tr);
    }
    return out;
  }catch{
    return [];
  }finally{
    clearTimeout(tid);
  }
}

function daycutHasSpotify(){
  return typeof tok !== "undefined" && !!(typeof tok === "string" ? tok : tok?.access_token);
}

function daycutSpotifyWebUrl(track){
  if(!track || typeof track !== "object") return "https://open.spotify.com/";
  const uri = (typeof track.uri === "string" && track.uri.startsWith("spotify:track:"))
    ? track.uri
    : (typeof track.spotifyUri === "string" && track.spotifyUri.startsWith("spotify:track:") ? track.spotifyUri : "");
  if(uri){
    const id = uri.split(":").pop();
    if(id) return "https://open.spotify.com/track/" + encodeURIComponent(id);
  }
  const q = String(track.spotifyQuery || [track.themeTitle || track.title, track.themeArtist || (track.mediaType === "song" ? track.artist : "")].filter(Boolean).join(" ")).trim();
  return q ? ("https://open.spotify.com/search/" + encodeURIComponent(q)) : "https://open.spotify.com/";
}

function daycutGridArtUrl(url, size = "grid"){
  const safe = typeof songlessSafeArtUrl === "function" ? songlessSafeArtUrl(url || "") : (typeof url === "string" ? url : "");
  if(!safe || size === "full") return safe;
  if(/mzstatic\.com/i.test(safe)) return safe.replace(/\/\d+x\d+bb\.(jpg|png)$/i, "/300x300bb.jpg");
  if(/media-amazon\.com/i.test(safe)) return safe.replace(/\._V1_UX\d+_\.(\w+)$/i, "._V1_UX320_.$1");
  if(/steamstatic\.com/i.test(safe)) return safe.replace(/library_600x900_2x\.jpg/i, "library_600x900.jpg");
  return safe;
}

async function daycutResolveSpotifyTheme(track){
  if(!track || typeof track !== "object") return "";
  if(typeof track.uri === "string" && track.uri.startsWith("spotify:track:")) return track.uri;
  if(typeof track.spotifyUri === "string" && track.spotifyUri.startsWith("spotify:track:")) return track.spotifyUri;
  if(!(daycutHasSpotify() && typeof api === "function")) return "";
  const q = String(track.spotifyQuery || [track.themeTitle || track.title, track.themeArtist || (track.mediaType === "song" ? track.artist : "")].filter(Boolean).join(" ")).trim();
  if(!q) return "";
  const ck = q.toLowerCase();
  if(daycutSpotifyResolveCache.has(ck)){
    const u = daycutSpotifyResolveCache.get(ck) || "";
    if(u){ track.spotifyUri = u; if(!track.uri) track.uri = u; }
    return u;
  }
  try{
    const sr = await api("/search?type=track&limit=6&q=" + encodeURIComponent(q));
    const items = Array.isArray(sr?.tracks?.items) ? sr.tracks.items : [];
    const clean = items.filter(it => it?.uri && !DAYCUT_JUNK_RE.test(`${it.name || ""} ${(it.artists || []).map(a => a.name).join(" ")}`));
    const best = clean.sort((a, b) => (Number(b.popularity) || 0) - (Number(a.popularity) || 0))[0] || items[0];
    const uri = typeof best?.uri === "string" && best.uri.startsWith("spotify:track:") ? best.uri : "";
    daycutSpotifyResolveCache.set(ck, uri);
    if(uri){ track.spotifyUri = uri; if(!track.uri) track.uri = uri; }
    return uri;
  }catch{
    return "";
  }
}

async function daycutFetchMediaSearch(mediaType, query){
  const q = String(query || "").trim();
  if(!q || typeof fetch !== "function") return [];
  if(typeof location === "object" && location.protocol && !/^https?:$/i.test(location.protocol)) return [];
  const ac = typeof AbortController === "function" ? new AbortController() : null;
  const tid = setTimeout(() => { try{ ac?.abort?.(); }catch{} }, 5500);
  try{
    const resp = await fetch(`/api/media-search?type=${encodeURIComponent(mediaType)}&q=${encodeURIComponent(q)}`, {
      credentials:"same-origin",
      referrerPolicy:"no-referrer",
      ...(ac ? { signal:ac.signal } : {})
    });
    if(!resp || !resp.ok) return [];
    const data = await resp.json().catch(() => null);
    return Array.isArray(data?.results) ? data.results : [];
  }catch{
    return [];
  }finally{
    clearTimeout(tid);
  }
}

async function daycutSearchWikipediaArt(query, suffix = ""){
  if(typeof fetch !== "function" || !String(query || "").trim()) return [];
  const ac = typeof AbortController === "function" ? new AbortController() : null;
  const tid = setTimeout(() => { try{ ac?.abort?.(); }catch{} }, 5500);
  try{
    const qFull = `${String(query).trim()}${suffix ? " " + suffix : ""}`;
    const url = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(qFull)}&gsrlimit=6&prop=pageimages&piprop=thumbnail&pithumbsize=420&format=json&origin=*`;
    const resp = await fetch(url, { credentials:"omit", referrerPolicy:"no-referrer", ...(ac ? { signal:ac.signal } : {}) });
    if(!resp || !resp.ok) return [];
    const data = await resp.json().catch(() => null);
    const pages = Object.values(data?.query?.pages || {}).sort((a, b) => (a.index || 99) - (b.index || 99));
    return pages.map(p => ({
      title:String(p?.title || "").replace(/\s*\([^)]+\)\s*$/, "").trim(),
      year:"",
      subtitle:suffix ? suffix.replace(/^\w/, c => c.toUpperCase()) : "",
      art:typeof songlessSafeArtUrl === "function" ? songlessSafeArtUrl(p?.thumbnail?.source || "") : ""
    })).filter(x => x.title && x.art && !/^(List of |Category:|Template:|Wikipedia:|Outline of |Timeline of |Index of )/i.test(x.title) && !/\b(accolades|discography|filmography|soundtrack)\b/i.test(x.title));
  }catch{
    return [];
  }finally{
    clearTimeout(tid);
  }
}

async function daycutHydrateMediaCandidate(cand, mediaType, sourceLabel, idx){
  const labelKind = mediaType === "tv" ? "TV Series" : mediaType === "movie" ? "Feature Film" : "Video Game";
  const primarySuffix = mediaType === "movie" ? "soundtrack" : "theme";
  const hits = await daycutSearchItunes(`${cand.title} ${primarySuffix}`, { limit:8, queryTitle:cand.title });
  const best = hits[0] || (await daycutSearchItunes(cand.title, { limit:6, queryTitle:cand.title }))[0] || null;
  const yr = String(cand.year || best?.year || "").slice(0, 4);
  const sub = String(cand.subtitle || "").trim();
  const baseSub = sub || labelKind;
  return daycutNormalizeTrack({
    id:`${mediaType}_live_${cand.title.toLowerCase().replace(/[^a-z0-9]+/g, "_")}_${idx}`,
    mediaType,
    itunesId:best?.itunesId || 0,
    previewUrl:best?.previewUrl || "",
    title:cand.title,
    artist:yr && !baseSub.includes(yr) ? `${baseSub} (${yr})` : baseSub,
    themeTitle:best?.title || (mediaType === "movie" ? `${cand.title} Main Theme` : `${cand.title} Theme`),
    themeArtist:best?.artist || labelKind,
    spotifyQuery:best ? `${best.title} ${best.artist}` : `${cand.title} ${primarySuffix}`,
    album:best?.album || `${cand.title} Soundtrack`,
    year:yr,
    art:cand.art || best?.art || "",
    fallbackArt:cand.fallbackArt || best?.art || "",
    sourceLabel
  }, idx);
}

async function daycutSearchTvShows(term){
  const q = String(term || "").trim();
  if(!q) return [];
  const qLow = q.toLowerCase();
  const localHits = daycutCatalogForMedia("tv").filter(t => `${t.title} ${t.artist} ${t.themeTitle} ${t.themeArtist} ${t.year}`.toLowerCase().includes(qLow));
  const out = [...localHits];
  const seen = new Set(out.map(t => t.title.toLowerCase()));
  const [proxyRows, mazeRows] = await Promise.all([
    daycutFetchMediaSearch("tv", q),
    (async () => {
      if(typeof fetch !== "function") return [];
      const ac = typeof AbortController === "function" ? new AbortController() : null;
      const tid = setTimeout(() => { try{ ac?.abort?.(); }catch{} }, 6500);
      try{
        const resp = await fetch("https://api.tvmaze.com/search/shows?q=" + encodeURIComponent(q), { credentials:"omit", referrerPolicy:"no-referrer", ...(ac ? { signal:ac.signal } : {}) });
        const rows = resp && resp.ok ? await resp.json().catch(() => []) : [];
        return (Array.isArray(rows) ? rows : []).map(r => r?.show).filter(sh => sh?.name && (sh.image?.medium || sh.image?.original)).slice(0, 8).map(sh => ({
          title:sh.name,
          year:String(sh.premiered || "").slice(0, 4),
          subtitle:[sh.network?.name || sh.webChannel?.name, ...(sh.genres || []).slice(0, 1)].filter(Boolean).join(" · ") || "TV Series",
          art:typeof songlessSafeArtUrl === "function" ? songlessSafeArtUrl(sh.image.medium || sh.image.original || "") : ""
        }));
      }catch{ return []; }
      finally{ clearTimeout(tid); }
    })()
  ]);
  const cands = [];
  const cSeen = new Set(seen);
  for(const c of [...proxyRows, ...mazeRows]){
    const k = String(c?.title || "").toLowerCase();
    if(!k || !c.art || cSeen.has(k)) continue;
    cSeen.add(k);
    cands.push(c);
    if(cands.length >= 8) break;
  }
  const resolved = await Promise.all(cands.map((c, i) => daycutHydrateMediaCandidate(c, "tv", q, out.length + i)));
  for(const tr of resolved){
    if(tr && !seen.has(tr.title.toLowerCase())){ seen.add(tr.title.toLowerCase()); out.push(tr); }
  }
  return out;
}

async function daycutSearchMovieThemes(term){
  const q = String(term || "").trim();
  if(!q) return [];
  const qLow = q.toLowerCase();
  const localHits = daycutCatalogForMedia("movie").filter(t => `${t.title} ${t.artist} ${t.themeTitle} ${t.themeArtist} ${t.year}`.toLowerCase().includes(qLow));
  const out = [...localHits];
  const seen = new Set(out.map(t => t.title.toLowerCase()));
  let cands = (await daycutFetchMediaSearch("movie", q)).filter(c => c?.title && c?.art);
  if(out.length + cands.length === 0){
    const wikiRows = await daycutSearchWikipediaArt(q, "film");
    cands = [...cands, ...wikiRows];
  }
  const picks = [];
  for(const c of cands){
    const k = String(c?.title || "").toLowerCase();
    if(!k || !c.art || seen.has(k)) continue;
    seen.add(k);
    picks.push(c);
    if(picks.length >= 8) break;
  }
  const hydrated = await Promise.all(picks.map((c, i) => daycutHydrateMediaCandidate(c, "movie", q, out.length + i)));
  for(const tr of hydrated){
    if(tr) out.push(tr);
  }
  return out;
}

function daycutBackfillSearchPool(found, mediaType){
  const out = Array.isArray(found) ? [...found] : [];
  if(out.length >= 4) return out;
  const seen = new Set(out.map(t => String(t?.title || "").toLowerCase()));
  const pool = daycutCatalogForMedia(mediaType);
  const hints = out.map(t => `${t.artist || ""} ${t.themeArtist || ""} ${t.year || ""}`.toLowerCase()).join(" ");
  const ranked = pool
    .filter(t => t && !seen.has(String(t.title || "").toLowerCase()))
    .map(t => {
      let sc = 0;
      const hay = `${t.artist || ""} ${t.themeArtist || ""} ${t.year || ""}`.toLowerCase().split(/\W+/);
      for(const w of hay){ if(w.length >= 4 && hints.includes(w)) sc += 2; }
      return { t, sc };
    })
    .sort((a, b) => b.sc - a.sc)
    .map(x => x.t);
  return [...out, ...ranked];
}

async function daycutSearchVideoGames(term){
  const q = String(term || "").trim();
  if(!q) return [];
  const qLow = q.toLowerCase();
  const localHits = daycutCatalogForMedia("game").filter(t => `${t.title} ${t.artist} ${t.themeTitle} ${t.themeArtist} ${t.year}`.toLowerCase().includes(qLow));
  const out = [...localHits];
  const seen = new Set(out.map(t => t.title.toLowerCase()));
  const [proxyRows, steamRows] = await Promise.all([
    daycutFetchMediaSearch("game", q),
    (async () => {
      if(typeof fetch !== "function") return [];
      const ac = typeof AbortController === "function" ? new AbortController() : null;
      const tid = setTimeout(() => { try{ ac?.abort?.(); }catch{} }, 5500);
      try{
        const resp = await fetch(`https://www.cheapshark.com/api/1.0/games?title=${encodeURIComponent(q)}&limit=8`, { credentials:"omit", referrerPolicy:"no-referrer", ...(ac ? { signal:ac.signal } : {}) });
        const rows = resp && resp.ok ? await resp.json().catch(() => []) : [];
        return (Array.isArray(rows) ? rows : []).filter(r => r?.external && r?.steamAppID).map(r => ({
          title:String(r.external).trim(),
          year:"",
          subtitle:"PC / Steam",
          art:`https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${encodeURIComponent(r.steamAppID)}/library_600x900.jpg`,
          fallbackArt:`https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${encodeURIComponent(r.steamAppID)}/header.jpg`
        }));
      }catch{ return []; }
      finally{ clearTimeout(tid); }
    })()
  ]);
  const cands = [];
  for(const c of [...proxyRows, ...steamRows]){
    const k = String(c?.title || "").toLowerCase();
    if(!k || !c.art || seen.has(k)) continue;
    seen.add(k);
    cands.push(c);
    if(cands.length >= 8) break;
  }
  if(out.length + cands.length === 0){
    const wikiRows = await daycutSearchWikipediaArt(q, "video game");
    for(const c of wikiRows){
      const k = String(c?.title || "").toLowerCase();
      if(!k || !c.art || seen.has(k)) continue;
      seen.add(k);
      cands.push(c);
      if(out.length + cands.length >= 8) break;
    }
  }
  const hydrated = await Promise.all(cands.map((c, i) => daycutHydrateMediaCandidate(c, "game", q, out.length + i)));
  for(const tr of hydrated){
    if(tr) out.push(tr);
  }
  return out;
}

const DAYCUT_CHIP_DISCOVER_MAP = {
  hits90s:   { kind:"song", queries:["90s billboard hits","1995 hits","90s pop r&b","90s hip hop classics"], minY:1990, maxY:1999, spotifyQ:"year:1990-1999", label:"90s Anthems" },
  hits80s:   { kind:"song", queries:["80s synth pop","1984 hits","80s new wave","80s billboard"], minY:1980, maxY:1989, spotifyQ:"year:1980-1989", label:"80s Icons" },
  hits00s:   { kind:"song", queries:["2000s billboard hits","2004 top hits","2000s pop r&b","2000s hip hop"], minY:2000, maxY:2009, spotifyQ:"year:2000-2009", label:"2000s Classics" },
  hits10s:   { kind:"song", queries:["2010s pop hits","2014 billboard","2010s hip hop r&b","2016 chart hits"], minY:2010, maxY:2019, spotifyQ:"year:2010-2019", label:"2010s Era" },
  hits20s:   { kind:"song", queries:["2020s billboard hits","2023 top hits","2024 pop hits","2022 streaming hits"], minY:2020, maxY:2026, spotifyQ:"year:2020-2026", label:"2020s Now" },
  hits70s:   { kind:"song", queries:["70s soul disco","1976 hits","70s classic rock","70s funk hits"], minY:1970, maxY:1979, spotifyQ:"year:1970-1979", label:"70s Soul & Rock" },
  hiphop:    { kind:"song", queries:["hip hop classics","90s rap anthems","modern hip hop hits","east west coast rap"], spotifyQ:"genre:hip-hop", label:"Hip-Hop Heat" },
  rnb:       { kind:"song", queries:["90s r&b classics","2000s r&b hits","neo soul jams","classic r&b"], spotifyQ:"genre:r-n-b", label:"R&B / Neo-Soul" },
  rock:      { kind:"song", queries:["classic rock hits","90s alternative rock","indie rock anthems","hard rock classics"], spotifyQ:"genre:rock", label:"Rock & Alt" },
  pop:       { kind:"song", queries:["pop anthems","synth pop hits","2010s pop hits","dance pop classics"], spotifyQ:"genre:pop", label:"Pop Anthems" },
  tv_iconic: { kind:"tv", mode:"genre", value:"top", label:"Iconic TV" },
  tv_80s:    { kind:"tv", mode:"decade", value:"1980s", label:"80s TV Classics" },
  tv_90s:    { kind:"tv", mode:"decade", value:"1990s", label:"90s TV Icons" },
  tv_00s:    { kind:"tv", mode:"decade", value:"2000s", label:"2000s Prestige & Comedy" },
  tv_10s:    { kind:"tv", mode:"decade", value:"2010s", label:"2010s Peak TV" },
  tv_20s:    { kind:"tv", mode:"decade", value:"2020s", label:"2020s Streaming Hits" },
  tv_sitcoms:{ kind:"tv", mode:"genre", value:"comedy", label:"Sitcoms" },
  tv_anime:  { kind:"tv", mode:"genre", value:"animation", label:"Anime & Cartoons" },
  mv_blockbusters:{ kind:"movie", mode:"genre", value:"top", label:"Blockbusters" },
  mv_70s_80s:{ kind:"movie", mode:"decade", value:"1980s", label:"70s–80s Cinema" },
  mv_90s:    { kind:"movie", mode:"decade", value:"1990s", label:"90s Cinema" },
  mv_00s:    { kind:"movie", mode:"decade", value:"2000s", label:"2000s Cinema" },
  mv_10s:    { kind:"movie", mode:"decade", value:"2010s", label:"2010s Cinema" },
  mv_20s:    { kind:"movie", mode:"decade", value:"2020s", label:"2020s Cinema" },
  mv_animated:{ kind:"movie", mode:"genre", value:"animation", label:"Animated Classics" },
  mv_scifi_ost:{ kind:"movie", mode:"genre", value:"scifi", label:"Sci-Fi & 80s OST" },
  gm_retro:  { kind:"game", mode:"genre", value:"retro", label:"80s–90s Retro" },
  gm_00s:    { kind:"game", mode:"decade", value:"2000s", label:"2000s Legends" },
  gm_10s:    { kind:"game", mode:"decade", value:"2010s", label:"2010s Classics" },
  gm_20s:    { kind:"game", mode:"decade", value:"2020s", label:"2020s Hits" },
  gm_rpg:    { kind:"game", mode:"topic", value:"role-playing video game", label:"RPG & Adventure" },
  gm_nint_indie:{ kind:"game", mode:"topic", value:"indie nintendo platformer video game", label:"Nintendo & Indie" }
};

const DAYCUT_EXTRA_GENRE_CHIPS = {
  movie: [
    { id:"mv_horror", short:"Horror", label:"Horror Classics", mode:"genre", value:"horror" },
    { id:"mv_comedy", short:"Comedy", label:"Comedy Hits", mode:"genre", value:"comedy" }
  ],
  game: [
    { id:"gm_top", short:"Top Rated", label:"Top Rated PC", mode:"genre", value:"top" }
  ],
  tv: [
    { id:"tv_scifi", short:"Sci-Fi", label:"Sci-Fi Series", mode:"genre", value:"scifi" }
  ]
};

function daycutCanonKey(s){
  return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
}

function daycutLookupCuratedTheme(title, mediaType){
  const k = daycutCanonKey(title);
  if(!k) return null;
  return daycutCatalogForMedia(mediaType).find(t => daycutCanonKey(t?.title) === k) || null;
}

async function daycutDiscoverMedia(mediaType, mode, value, optsDisc = {}){
  if(typeof fetch !== "function" || !mediaType || !mode || !String(value || "").trim()){
    return { tracks:[], poolSize:0, unseenRemaining:0 };
  }
  if(typeof location === "object" && location.protocol && !/^https?:$/i.test(location.protocol)){
    return { tracks:[], poolSize:0, unseenRemaining:0 };
  }
  const ac = typeof AbortController === "function" ? new AbortController() : null;
  const tid = setTimeout(() => { try{ ac?.abort?.(); }catch{} }, 9500);
  try{
    const cnt = Math.max(2, Math.min(16, Number(optsDisc.count) || 10));
    const seed = Math.max(0, Number(optsDisc.seed) || 0);
    const excl = Array.isArray(optsDisc.excludeTitles) ? optsDisc.excludeTitles.filter(Boolean).slice(0, 120).join("|") : "";
    const qs = `/api/media-discover?type=${encodeURIComponent(mediaType)}&mode=${encodeURIComponent(mode)}&value=${encodeURIComponent(String(value).trim())}&seed=${seed}&count=${cnt}`
      + (excl ? `&exclude=${encodeURIComponent(excl)}` : "");
    const resp = await fetch(qs, {
      credentials:"same-origin",
      referrerPolicy:"no-referrer",
      ...(ac ? { signal:ac.signal } : {})
    });
    if(!resp || !resp.ok) return { tracks:[], poolSize:0, unseenRemaining:0 };
    const data = await resp.json().catch(() => null);
    const rows = Array.isArray(data?.results) ? data.results : [];
    const labelKind = mediaType === "tv" ? "TV Series" : mediaType === "movie" ? "Feature Film" : "Video Game";
    const tracks = rows.map((row, idx) => {
      const cur = daycutLookupCuratedTheme(row.title, mediaType);
      const yr = String(row.year || cur?.year || "").slice(0, 4);
      const sub = String(row.subtitle || cur?.artist || labelKind).trim();
      const suffix = mediaType === "movie" ? "soundtrack" : "theme";
      return daycutNormalizeTrack({
        id:`${mediaType}_dyn_${daycutCanonKey(row.title) || idx}_${yr || "x"}_${seed}`,
        mediaType,
        itunesId:cur?.itunesId || 0,
        previewUrl:cur?.previewUrl || "",
        title:row.title,
        artist:yr && !sub.includes(yr) ? `${sub} (${yr})` : sub,
        themeTitle:cur?.themeTitle || "",
        themeArtist:cur?.themeArtist || (cur ? "" : labelKind),
        spotifyQuery:cur?.spotifyQuery || `${row.title} ${suffix}`,
        album:cur?.album || `${row.title} Soundtrack`,
        year:yr,
        art:row.art || cur?.art || "",
        fallbackArt:row.fallbackArt || cur?.art || "",
        sourceLabel:optsDisc.sourceLabel || String(value),
        needsTheme:!cur
      }, idx);
    });
    return {
      tracks,
      poolSize:Number(data?.poolSize) || tracks.length,
      unseenRemaining:Number(data?.unseenRemaining) || 0
    };
  }catch{
    return { tracks:[], poolSize:0, unseenRemaining:0 };
  }finally{
    clearTimeout(tid);
  }
}

const daycutDynamicThemeCache = new Map();

async function daycutHydrateDynamicThemes(tracks, shouldAbort, onTrackUpdated){
  const pending = (Array.isArray(tracks) ? tracks : []).filter(t => t && daycutIsVisualMedia(t.mediaType) && !t.previewUrl && !t.spotifyUri);
  for(let i = 0; i < pending.length; i += 2){
    if(typeof shouldAbort === "function" && shouldAbort()) return;
    const chunk = pending.slice(i, i + 2);
    await Promise.all(chunk.map(async t => {
      try{
        const ck = `${t.mediaType}:${daycutCanonKey(t.title)}`;
        let best = daycutDynamicThemeCache.get(ck);
        if(best === undefined){
          const suffix = t.mediaType === "movie" ? "soundtrack" : "theme";
          const hits = await daycutSearchItunes(`${t.title} ${suffix}`, { limit:5, queryTitle:t.title });
          best = hits[0] || (await daycutSearchItunes(t.title, { limit:4, queryTitle:t.title }))[0] || null;
          if(best) daycutDynamicThemeCache.set(ck, best);
        }
        if(best){
          if(best.itunesId) t.itunesId = best.itunesId;
          if(best.previewUrl) t.previewUrl = best.previewUrl;
          if(best.title) t.themeTitle = best.title;
          if(best.artist) t.themeArtist = best.artist;
          t.spotifyQuery = `${best.title} ${best.artist}`.trim();
        }else if(!t.themeTitle){
          t.themeTitle = t.mediaType === "movie" ? `${t.title} Main Theme` : `${t.title} Theme`;
        }
        t.needsTheme = false;
        if(typeof onTrackUpdated === "function" && !(typeof shouldAbort === "function" && shouldAbort())){
          onTrackUpdated(t);
        }
      }catch{}
    }));
  }
}

async function daycutFetchDynamicSongs(spec = {}){
  const excl = spec.excludeKeys instanceof Set ? spec.excludeKeys : new Set(Array.isArray(spec.excludeKeys) ? spec.excludeKeys : []);
  const seed = Math.max(0, Number(spec.dealSeed) || 0);
  const want = Math.max(8, Math.min(16, Number(spec.targetCount) || 10));
  const lbl = spec.sourceLabel || "Dynamic Mix";
  const pickUnseen = list => {
    const fresh = [], seen = [], used = new Set();
    for(const tr of list){
      if(!tr || !tr.title) continue;
      const k = tr.key || `${daycutCanonKey(tr.title)}|${daycutCanonKey(tr.artist)}`;
      if(used.has(k)) continue;
      used.add(k);
      if(excl.has(k)) seen.push(tr);
      else fresh.push(tr);
    }
    return [...fresh, ...seen];
  };

  if(spec.hasSpotify && typeof api === "function"){
    try{
      const qStr = spec.year ? `year:${spec.year}` : (spec.spotifyQ || "");
      let raw = [];
      if(qStr){
        const off = (seed * 25) % 150;
        const sr = await api(`/search?type=track&limit=40&offset=${off}&q=${encodeURIComponent(qStr)}`).catch(() => null);
        raw = (sr?.tracks?.items || []).filter(t => t && (typeof reissue !== "function" || !reissue(t)));
        if(raw.length < want && off > 0){
          const sr0 = await api(`/search?type=track&limit=40&q=${encodeURIComponent(qStr)}`).catch(() => null);
          raw.push(...((sr0?.tracks?.items || []).filter(t => t && (typeof reissue !== "function" || !reissue(t)))));
        }
      }
      if(raw.length < want && spec.year && typeof tunerPick === "function"){
        const tp = await tunerPick(spec.year, !!spec.deep, 20).catch(() => []);
        if(Array.isArray(tp)) raw.push(...tp);
      }
      const norm = raw
        .map(t => (typeof songlessNormalizeSpotifyTrack === "function" ? songlessNormalizeSpotifyTrack({ ...t, sourceLabel:lbl }, lbl) : t))
        .filter(Boolean)
        .map((t, i) => daycutNormalizeTrack({ ...t, sourceLabel:lbl, year:String(t.year || spec.year || "") }, i));
      const picked = pickUnseen(norm);
      if(picked.length >= 4) return { tracks:picked, source:"spotify" };
    }catch{}
  }

  const queries = Array.isArray(spec.queryList) && spec.queryList.length
    ? spec.queryList
    : [spec.year ? `${spec.year} hits` : "billboard hits"];
  const qPrimary = queries[seed % queries.length];
  const off = (Math.floor(seed / queries.length) * 18) % 60;
  let live = await daycutSearchItunes(qPrimary, { limit:45, offset:off, sourceLabel:lbl });
  if(live.length < want && queries.length > 1){
    const qAlt = queries[(seed + 1) % queries.length];
    const more = await daycutSearchItunes(qAlt, { limit:35, offset:0, sourceLabel:lbl });
    live = [...live, ...more];
  }
  if(spec.year){
    const ty = Number(spec.year);
    const exactY = live.filter(t => Math.abs((parseInt(t.year, 10) || 0) - ty) <= 1);
    const decY = live.filter(t => Math.floor((parseInt(t.year, 10) || 0) / 10) * 10 === Math.floor(ty / 10) * 10);
    if(exactY.length >= 6) live = exactY;
    else if(decY.length >= 6) live = [...exactY, ...decY];
  }else if(spec.minY && spec.maxY){
    const inEra = live.filter(t => {
      const yr = parseInt(t.year, 10) || 0;
      return yr >= spec.minY && yr <= spec.maxY;
    });
    if(inEra.length >= 6) live = inEra;
  }
  const picked = pickUnseen(live);
  return { tracks:picked, source:"itunes" };
}

function daycutCreateHeat(opts = {}){
  const o = opts && typeof opts === "object" ? opts : {};
  const targetCount = clampNum(o.targetCount, 2, 12, 8);
  const pack = DAYCUT_PACKS.some(p => p.id === o.pack) ? o.pack : "starter";
  const inferredRaw = Array.isArray(o.tracks) && o.tracks[0]?.mediaType;
  const mediaType = daycutIsVisualMedia(o.mediaType)
    ? o.mediaType
    : (daycutIsVisualMedia(inferredRaw) ? inferredRaw : (daycutIsVisualMedia(pack) ? pack : "song"));
  const rawList = Array.isArray(o.tracks) && o.tracks.length ? o.tracks : daycutHeatsForMedia(mediaType)[0].tracks;
  const deduped = [];
  const seen = new Set();
  for(const raw of rawList){
    const tr = daycutNormalizeTrack(raw, deduped.length);
    if(seen.has(tr.key)) continue;
    seen.add(tr.key);
    deduped.push(tr);
    if(deduped.length >= targetCount) break;
  }
  const mode = DAYCUT_MODES.some(m => m.id === o.mode) ? o.mode : "consensus";
  const voteMode = o.voteMode === "save" ? "save" : "cut";
  const players = Array.isArray(o.players) && o.players.length
    ? o.players.map((x, i) => String(x || ("Player " + (i + 1))).trim().slice(0, 20) || ("Player " + (i + 1))).slice(0, 6)
    : discordSquadLoad().slice(0, 6);
  const savedTracks = Array.isArray(o.savedTracks) ? o.savedTracks.map((t, i) => daycutNormalizeTrack(t, i)) : [];
  return {
    version:1,
    id:typeof o.id === "string" && o.id ? o.id : ("dc_" + Date.now().toString(36)),
    pack,
    mediaType,
    label:String(o.label || "DayCut! Heat").slice(0, 80),
    mode,
    voteMode,
    fastMode:!!o.fastMode,
    chorusJump:!!o.chorusJump,
    targetCount,
    era:String(o.era || "ALL"),
    year:Math.round(clampNum(o.year, 1950, 2030, 1986)),
    deep:!!o.deep,
    players,
    turnIdx:0,
    cards:deduped.map((track, index) => ({
      index,
      track,
      eliminated:false,
      cutOrder:0,
      cutBy:""
    })),
    history:[],
    votes:{},
    revealedVotes:false,
    allowRevote:o.allowRevote !== false,
    tieIndices:[],
    status:deduped.length <= 1 ? "saved" : "board",
    savedTrack:deduped.length === 1 ? deduped[0] : null,
    savedTracks:deduped.length === 1 ? [deduped[0], ...savedTracks] : savedTracks,
    deathmatch:null,
    champion:null,
    updatedAt:Date.now()
  };
}

function daycutActiveTracks(state){
  return state && Array.isArray(state.cards) ? state.cards.filter(c => !c.eliminated) : [];
}

function daycutVoteCounts(state){
  const out = {};
  if(!state || !Array.isArray(state.cards)) return out;
  for(const c of state.cards){
    out[c.index] = { index:c.index, count:0, pct:0, voters:[] };
  }
  const eligible = state.status === "runoff" && Array.isArray(state.tieIndices) && state.tieIndices.length
    ? new Set(state.tieIndices)
    : new Set(daycutActiveTracks(state).map(c => c.index));
  let total = 0;
  for(const v of Object.values(state.votes || {})){
    if(!v || typeof v.choice !== "number" || !eligible.has(v.choice)) continue;
    const entry = out[v.choice];
    if(!entry) continue;
    entry.count++;
    entry.voters.push(String(v.name || "Guest"));
    total++;
  }
  if(total > 0){
    for(const entry of Object.values(out)){
      entry.pct = Math.round((entry.count * 100) / total);
    }
  }
  return out;
}

function daycutApplyCut(state, cardIndex, actorName = ""){
  if(!state || !Array.isArray(state.cards)) return { ok:false, reason:"invalid_state" };
  const active = daycutActiveTracks(state);
  if(active.length <= 1) return { ok:false, reason:"already_saved" };
  const card = state.cards[cardIndex];
  if(!card || card.eliminated) return { ok:false, reason:"invalid_card" };
  if(state.status === "runoff" && Array.isArray(state.tieIndices) && state.tieIndices.length && !state.tieIndices.includes(cardIndex)){
    return { ok:false, reason:"not_in_runoff" };
  }
  const prevTurnIdx = state.turnIdx || 0;
  const prevStatus = state.status || "board";
  const prevTieIndices = Array.isArray(state.tieIndices) ? [...state.tieIndices] : [];
  const defaultActor = state.mode === "axe" && Array.isArray(state.players) && state.players.length
    ? state.players[prevTurnIdx % state.players.length]
    : (state.mode === "vote" ? "Phone Vote" : "Couch");
  const who = String(actorName || defaultActor || "Couch").slice(0, 24);
  const histEntry = { cardIndex, prevTurnIdx, prevStatus, prevTieIndices, addedSavedKey:"" };
  card.eliminated = true;
  card.cutOrder = state.history.length + 1;
  card.cutBy = who;
  state.votes = {};
  state.revealedVotes = false;
  state.tieIndices = [];
  if(Array.isArray(state.players) && state.players.length){
    state.turnIdx = (prevTurnIdx + 1) % state.players.length;
  }
  const rem = daycutActiveTracks(state);
  if(rem.length === 1){
    state.status = "saved";
    state.savedTrack = rem[0].track;
    if(!state.savedTracks.some(t => t.key === rem[0].track.key)){
      state.savedTracks.push(rem[0].track);
      histEntry.addedSavedKey = rem[0].track.key;
    }
  }else{
    state.status = "board";
    state.savedTrack = null;
  }
  state.history.push(histEntry);
  state.updatedAt = Date.now();
  return { ok:true, remaining:rem.length, savedTrack:state.savedTrack, cutCard:card };
}

function daycutUndoCut(state){
  if(!state || !Array.isArray(state.history) || !state.history.length) return { ok:false, reason:"empty_history" };
  const snap = state.history.pop();
  if(snap.forceSave && Array.isArray(snap.autoCutIndices)){
    for(const idx of snap.autoCutIndices){
      const c = state.cards[idx];
      if(c){ c.eliminated = false; c.cutOrder = 0; c.cutBy = ""; }
    }
  }else{
    const c = state.cards[snap.cardIndex];
    if(c){ c.eliminated = false; c.cutOrder = 0; c.cutBy = ""; }
  }
  if(snap.addedSavedKey){
    const pos = state.savedTracks.findIndex(t => t.key === snap.addedSavedKey);
    if(pos >= 0) state.savedTracks.splice(pos, 1);
  }
  state.turnIdx = snap.prevTurnIdx || 0;
  state.status = snap.prevStatus || "board";
  state.tieIndices = Array.isArray(snap.prevTieIndices) ? [...snap.prevTieIndices] : [];
  state.savedTrack = null;
  state.votes = {};
  state.revealedVotes = false;
  state.updatedAt = Date.now();
  return { ok:true, remaining:daycutActiveTracks(state).length };
}

function daycutForceSave(state, cardIndex, actorName = ""){
  if(!state || !Array.isArray(state.cards)) return { ok:false, reason:"invalid_state" };
  const card = state.cards[cardIndex];
  if(!card || card.eliminated) return { ok:false, reason:"invalid_card" };
  const others = daycutActiveTracks(state).filter(c => c.index !== cardIndex);
  const autoCutIndices = others.map(c => c.index);
  const prevTurnIdx = state.turnIdx || 0;
  const prevStatus = state.status || "board";
  const who = String(actorName || ("Saved over by " + card.track.title)).slice(0, 32);
  let order = state.history.length + 1;
  for(const c of others){
    c.eliminated = true;
    c.cutOrder = order++;
    c.cutBy = who;
  }
  let addedSavedKey = "";
  if(!state.savedTracks.some(t => t.key === card.track.key)){
    state.savedTracks.push(card.track);
    addedSavedKey = card.track.key;
  }
  state.history.push({ forceSave:true, savedIndex:cardIndex, autoCutIndices, prevTurnIdx, prevStatus, prevTieIndices:[], addedSavedKey });
  state.status = "saved";
  state.savedTrack = card.track;
  state.votes = {};
  state.revealedVotes = false;
  state.tieIndices = [];
  state.updatedAt = Date.now();
  return { ok:true, savedTrack:card.track, autoCutCount:autoCutIndices.length };
}

function daycutCastVote(state, voterId, voterName, choiceIdx, allowRevote = true){
  if(!state || !Array.isArray(state.cards)) return { ok:false, reason:"invalid_state" };
  const id = String(voterId || "").trim();
  if(!id) return { ok:false, reason:"missing_voter" };
  const card = state.cards[choiceIdx];
  if(!card || card.eliminated) return { ok:false, reason:"eliminated_choice" };
  if(state.status === "runoff" && Array.isArray(state.tieIndices) && state.tieIndices.length && !state.tieIndices.includes(choiceIdx)){
    return { ok:false, reason:"not_in_runoff" };
  }
  if(!allowRevote && Object.hasOwn(state.votes, id)){
    return { ok:false, reason:"already_voted" };
  }
  state.votes[id] = { id, name:String(voterName || "Guest").slice(0, 24), choice:choiceIdx };
  state.updatedAt = Date.now();
  return { ok:true, counts:daycutVoteCounts(state) };
}

function daycutResolveVotes(state, opts = {}){
  if(!state || !Array.isArray(state.cards)) return { status:"invalid" };
  const preview = !!(opts && typeof opts === "object" && opts.preview);
  const counts = daycutVoteCounts(state);
  const eligible = state.status === "runoff" && Array.isArray(state.tieIndices) && state.tieIndices.length
    ? state.tieIndices.filter(i => state.cards[i] && !state.cards[i].eliminated)
    : daycutActiveTracks(state).map(c => c.index);
  if(eligible.length <= 1) return { status:"resolved_already", counts };
  let totalVotes = 0;
  for(const idx of eligible) totalVotes += counts[idx]?.count || 0;
  if(totalVotes === 0) return { status:"no_votes", counts, totalVotes:0 };

  const targetIndices = (() => {
    if(state.voteMode === "save"){
      let minC = Infinity;
      for(const idx of eligible) minC = Math.min(minC, counts[idx]?.count || 0);
      return eligible.filter(idx => (counts[idx]?.count || 0) === minC);
    }
    let maxC = -1;
    for(const idx of eligible) maxC = Math.max(maxC, counts[idx]?.count || 0);
    return eligible.filter(idx => (counts[idx]?.count || 0) === maxC);
  })();

  if(targetIndices.length === 1){
    return { status:"resolved", action:"cut", targetIndex:targetIndices[0], counts, totalVotes };
  }
  const prevSame = state.status === "runoff" && state.tieIndices.length === targetIndices.length && targetIndices.every(i => state.tieIndices.includes(i));
  if(!preview){
    state.status = "runoff";
    state.tieIndices = targetIndices;
    state.votes = {};
    state.revealedVotes = false;
  }
  return { status:"tie", tieIndices:targetIndices, counts, totalVotes, repeatTie:prevSame };
}

function daycutCreateDeathmatch(contenders = [], mode = "consensus"){
  const norm = [];
  const seen = new Set();
  for(const t of contenders){
    const nt = daycutNormalizeTrack(t, norm.length);
    if(!seen.has(nt.key)){ seen.add(nt.key); norm.push(nt); }
  }
  if(norm.length < 2) return null;
  return {
    a:norm[0],
    b:norm[1],
    queue:norm.slice(2),
    round:1,
    totalMatches:norm.length - 1,
    eliminated:[],
    votes:{},
    history:[],
    mode:DAYCUT_MODES.some(m => m.id === mode) ? mode : "consensus",
    champion:null
  };
}

function daycutResolveDeathmatchPick(dm, side, actorName = ""){
  if(!dm || dm.champion || !dm.a || !dm.b) return { done:!!dm?.champion, winner:dm?.champion || null };
  const pickA = side === "a" || side === 0 || side === "A";
  const winner = pickA ? dm.a : dm.b;
  const loser = pickA ? dm.b : dm.a;
  dm.history.push({ a:dm.a, b:dm.b, queue:[...dm.queue], round:dm.round, champion:dm.champion, actor:String(actorName || "Couch") });
  dm.eliminated.push(loser);
  dm.votes = {};
  if(dm.queue.length > 0){
    dm.a = winner;
    dm.b = dm.queue.shift();
    dm.round++;
    return { done:false, winner, loser, nextA:dm.a, nextB:dm.b };
  }
  dm.champion = winner;
  return { done:true, winner, loser };
}

function daycutUndoDeathmatchPick(dm){
  if(!dm || !Array.isArray(dm.history) || !dm.history.length) return false;
  const prev = dm.history.pop();
  dm.a = prev.a;
  dm.b = prev.b;
  dm.queue = prev.queue;
  dm.round = prev.round;
  dm.champion = null;
  dm.eliminated.pop();
  dm.votes = {};
  return true;
}

function daycutComputeTasteDNA(state){
  const st = state && typeof state === "object" ? state : {};
  const cards = Array.isArray(st.cards) ? st.cards : [];
  const active = cards.filter(c => !c.eliminated);
  const champ = st.champion || st.deathmatch?.champion || st.savedTrack || (active.length ? active[0].track : null) || (st.savedTracks?.[st.savedTracks.length - 1] || null);
  const cutCards = cards.filter(c => c.eliminated && c.cutOrder > 0).sort((a, b) => a.cutOrder - b.cutOrder);
  const firstCut = cutCards.length ? cutCards[0].track : null;
  const runnerUp = st.deathmatch?.eliminated?.length
    ? st.deathmatch.eliminated[st.deathmatch.eliminated.length - 1]
    : (cutCards.length ? cutCards[cutCards.length - 1].track : null);

  const actorCounts = new Map();
  for(const c of cutCards){
    const who = String(c.cutBy || "").trim();
    if(who) actorCounts.set(who, (actorCounts.get(who) || 0) + 1);
  }
  let topAxe = "";
  let topAxeCount = 0;
  for(const [k, n] of actorCounts){
    if(n > topAxeCount){ topAxe = k; topAxeCount = n; }
  }
  const poolTracks = [...(Array.isArray(st.savedTracks) ? st.savedTracks : []), ...cards.map(c => c.track)].filter(Boolean);
  const years = poolTracks.map(t => parseInt(t.year, 10)).filter(y => y >= 1900 && y <= 2099);
  const minYear = years.length ? Math.min(...years) : null;
  const maxYear = years.length ? Math.max(...years) : null;
  const avgYear = years.length ? Math.round(years.reduce((s, y) => s + y, 0) / years.length) : null;
  const decades = avgYear ? Math.floor(avgYear / 10) * 10 + "s" : (st.era && st.era !== "ALL" ? st.era : "Mixed Eras");
  const bpms = poolTracks.map(t => Number(t.bpm)).filter(b => Number.isFinite(b) && b > 0);
  const avgBpm = bpms.length ? Math.round(bpms.reduce((s, b) => s + b, 0) / bpms.length) : null;
  return {
    label:st.label || "DayCut! Session",
    modeLabel:(DAYCUT_MODES.find(m => m.id === st.mode) || DAYCUT_MODES[0]).label,
    champion:champ,
    runnerUp:runnerUp && (!champ || runnerUp.key !== champ.key) ? runnerUp : null,
    firstCut:firstCut && (!champ || firstCut.key !== champ.key) ? firstCut : null,
    savedTracks:Array.isArray(st.savedTracks) && st.savedTracks.length ? st.savedTracks : (champ ? [champ] : []),
    cutCount:cutCards.length,
    topAxe:topAxe ? `${topAxe} (${topAxeCount} cuts)` : "",
    minYear,
    maxYear,
    avgYear,
    decadesLabel:decades,
    avgBpm
  };
}

function daycutRenderArtifactCanvas(dna, variant = "16:9", docRef = (typeof document !== "undefined" ? document : null), artImg = null){
  if(!dna || !docRef || typeof docRef.createElement !== "function") return null;
  const dims = variant === "9:16" ? { w:1080, h:1920 } : variant === "jcard" ? { w:1600, h:1040 } : { w:1920, h:1080 };
  const cv = docRef.createElement("canvas");
  cv.width = dims.w; cv.height = dims.h;
  const g = cv.getContext?.("2d");
  if(!g) return cv;
  const W = dims.w, H = dims.h;
  const champ = dna.champion || { title:"DayCut! Winner", artist:"DayAmp Party", album:"Couch Edition", year:"2026", palette:["#ff2a85","#140e32"] };
  const pal = Array.isArray(champ.palette) && champ.palette.length >= 2 ? champ.palette : ["#ff2a85","#140e32"];
  const rr = (x, y, w, h, r) => {
    if(typeof g.roundRect === "function"){ g.beginPath(); g.roundRect(x, y, w, h, r); return; }
    g.beginPath();
    g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
    g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
    g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath();
  };
  const liveArt = artImg || docRef.querySelector?.("#dc_res_box .dc_res_art img") || null;
  const drawCover = (x, y, w, h, r) => {
    rr(x, y, w, h, r);
    const ag = g.createLinearGradient(x, y, x + w, y + h);
    ag.addColorStop(0, pal[0] || "#ff2a85");
    ag.addColorStop(1, pal[1] || "#1a1446");
    g.fillStyle = ag; g.fill();
    if(liveArt && liveArt.complete && liveArt.naturalWidth > 0 && typeof g.clip === "function" && typeof g.drawImage === "function"){
      g.save();
      rr(x, y, w, h, r);
      g.clip();
      const nw = liveArt.naturalWidth || w;
      const nh = liveArt.naturalHeight || h;
      const scale = Math.max(w / nw, h / nh);
      const dw = nw * scale, dh = nh * scale;
      const dx = x + (w - dw) / 2;
      const dy = y + (h - dh) * (nh > nw ? 0.18 : 0.5);
      try{ g.drawImage(liveArt, dx, dy, dw, dh); }catch{}
      g.restore();
    }
    rr(x, y, w, h, r);
    g.strokeStyle = "rgba(251,191,36,0.52)"; g.lineWidth = 4; g.stroke();
  };
  const clipText = (txt, maxW) => {
    let s = String(txt || "");
    if(!g.measureText) return s;
    while(s.length > 3 && g.measureText(s).width > maxW) s = s.slice(0, -2) + "…";
    return s;
  };

  const safeHex = (c, fallback = "#5ef2ff") => {
    const s = String(c || "").trim();
    if(/^#[0-9a-f]{6}$/i.test(s)) return s;
    const m3 = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(s);
    if(m3) return `#${m3[1]}${m3[1]}${m3[2]}${m3[2]}${m3[3]}${m3[3]}`;
    return fallback;
  };
  const pal0 = safeHex(pal[0], "#ff2a85");
  const pal1 = safeHex(pal[1], "#141c3e");

  const bg = g.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#0b1024");
  bg.addColorStop(0.55, pal1);
  bg.addColorStop(1, "#070a18");
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);

  const glow = g.createRadialGradient(W * 0.25, H * 0.28, 30, W * 0.25, H * 0.28, Math.max(W, H) * 0.65);
  glow.addColorStop(0, pal0 + "44");
  glow.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = glow;
  g.fillRect(0, 0, W, H);

  if(variant === "jcard"){
    // Retro 3-panel Cassette J-Card: Flap (left) | Spine (mid) | Front Cover (right)
    const fW = 360, sW = 140, pad = 42;
    g.strokeStyle = "rgba(255,255,255,0.22)";
    g.lineWidth = 3;
    g.strokeRect(pad, pad, W - pad * 2, H - pad * 2);
    g.beginPath();
    g.moveTo(pad + fW, pad); g.lineTo(pad + fW, H - pad);
    g.moveTo(pad + fW + sW, pad); g.lineTo(pad + fW + sW, H - pad);
    g.stroke();

    // Inner tracklist flap
    g.fillStyle = "#5ef2ff";
    g.font = "bold 24px monospace";
    g.fillText("DAYCUT! J-CARD MIX", pad + 26, pad + 56);
    g.fillStyle = "#cfd8ff";
    g.font = "18px monospace";
    g.fillText(clipText(dna.label || "Couch Session", fW - 52), pad + 26, pad + 88);
    const list = (dna.savedTracks || []).slice(0, 9);
    list.forEach((tr, i) => {
      const y = pad + 145 + i * 74;
      g.fillStyle = i === list.length - 1 ? "#ffd76b" : "#ffffff";
      g.font = "bold 20px sans-serif";
      g.fillText(clipText(`${i + 1}. ${tr.title}`, fW - 52), pad + 26, y);
      g.fillStyle = "#9eb2e6";
      g.font = "16px monospace";
      g.fillText(clipText(tr.artist + (tr.year ? " (" + tr.year + ")" : ""), fW - 52), pad + 26, y + 26);
    });

    // Spine
    g.save();
    g.translate(pad + fW + sW / 2, H / 2);
    g.rotate(-Math.PI / 2);
    g.fillStyle = "#ffd76b";
    g.font = "bold 34px monospace";
    g.textAlign = "center";
    g.fillText(clipText(`DAYAMP • DAYCUT! • ${champ.title}`, H - 140), 0, 12);
    g.restore();
    g.textAlign = "left";

    // Front cover panel
    const cX = pad + fW + sW + 56, cW = W - cX - pad - 36;
    drawCover(cX, pad + 56, cW, 470, 22);
    g.fillStyle = "rgba(7,10,20,0.72)";
    rr(cX, pad + 56, cW, 470, 22);
    g.fill();
    g.fillStyle = "#ffd76b";
    g.font = "bold 28px monospace";
    g.fillText("SURVIVOR CHAMPION", cX + 34, pad + 114);
    g.fillStyle = "#ffffff";
    g.font = "bold 62px sans-serif";
    g.fillText(clipText(champ.title, cW - 68), cX + 34, pad + 210);
    g.fillStyle = "rgba(255,255,255,0.88)";
    g.font = "34px sans-serif";
    g.fillText(clipText(champ.artist, cW - 68), cX + 34, pad + 268);
    g.fillStyle = "#ffd76b";
    g.font = "22px monospace";
    const subArt = champ.themeTitle ? `♪ ${champ.themeTitle} — ${champ.themeArtist}` : ([champ.album, champ.year].filter(Boolean).join(" • ") || dna.decadesLabel);
    g.fillText(clipText(subArt, cW - 68), cX + 34, pad + 322);

    const footY = pad + 585;
    g.fillStyle = "#dbe4ff";
    g.font = "bold 24px monospace";
    g.fillText("TASTE DNA", cX, footY);
    g.fillStyle = "#9eb2e6";
    g.font = "22px sans-serif";
    g.fillText(clipText(`Era Focus: ${dna.decadesLabel}${dna.avgBpm ? " • Avg " + dna.avgBpm + " BPM" : ""}`, cW), cX, footY + 46);
    if(dna.runnerUp) g.fillText(clipText(`Heartbreaker #2: ${dna.runnerUp.title} — ${dna.runnerUp.artist}`, cW), cX, footY + 90);
    if(dna.firstCut) g.fillText(clipText(`First Cut: ${dna.firstCut.title} — ${dna.firstCut.artist}`, cW), cX, footY + 134);
    if(dna.topAxe) g.fillText(clipText(`Most Decisive: ${dna.topAxe}`, cW), cX, footY + 178);
    return cv;
  }

  // Poster layouts ("16:9" or "9:16")
  const port = variant === "9:16";
  const pad = port ? 68 : 84;
  rr(pad / 2, pad / 2, W - pad, H - pad, 28);
  g.strokeStyle = "rgba(94,242,255,0.35)";
  g.lineWidth = 4;
  g.stroke();

  g.fillStyle = "#5ef2ff";
  g.font = `bold ${port ? 32 : 28}px monospace`;
  const postTitle = champ.mediaType === "tv" ? "DAYAMP PARTY • DAYCUT! TV CHAMPION" : champ.mediaType === "movie" ? "DAYAMP PARTY • DAYCUT! MOVIE CHAMPION" : champ.mediaType === "game" ? "DAYAMP PARTY • DAYCUT! GAME CHAMPION" : "DAYAMP PARTY • DAYCUT! CHAMPION POSTER";
  g.fillText(postTitle, pad, pad + 44);

  const isPoster = daycutIsVisualMedia(champ.mediaType);
  const artW = isPoster ? (port ? 380 : 340) : (port ? 520 : 440);
  const artH = isPoster ? (port ? 530 : 480) : artW;
  const artX = port ? (W - artW) / 2 : pad;
  const artY = pad + (port ? 90 : 88);
  drawCover(artX, artY, artW, artH, 26);
  if(!(liveArt && liveArt.complete && liveArt.naturalWidth > 0)){
    g.fillStyle = "rgba(255,255,255,0.92)";
    g.font = `bold ${port ? 96 : 82}px monospace`;
    g.textAlign = "center";
    g.fillText("★ #1", artX + artW / 2, artY + artH / 2 + 24);
    g.textAlign = "left";
  }

  const infoX = port ? pad : artX + artW + 64;
  const infoW = port ? W - pad * 2 : W - infoX - pad;
  let curY = port ? artY + artH + 76 : artY + 62;
  g.fillStyle = "#ffd76b";
  g.font = `bold ${port ? 30 : 26}px monospace`;
  g.fillText(clipText(`${dna.label} • ${dna.modeLabel}`.toUpperCase(), infoW), infoX, curY);
  curY += port ? 74 : 78;
  g.fillStyle = "#ffffff";
  g.font = `bold ${port ? 68 : 66}px sans-serif`;
  g.fillText(clipText(champ.title, infoW), infoX, curY);
  curY += port ? 52 : 54;
  g.fillStyle = "#cbd5ff";
  g.font = `${port ? 42 : 40}px sans-serif`;
  g.fillText(clipText(champ.themeTitle ? `♪ ${champ.themeTitle}` : champ.artist, infoW), infoX, curY);
  curY += port ? 48 : 48;
  g.fillStyle = "#8da5e0";
  g.font = `${port ? 28 : 26}px monospace`;
  g.fillText(clipText(champ.themeTitle ? `${champ.themeArtist}${champ.year ? " (" + champ.year + ")" : ""}` : ([champ.album, champ.year].filter(Boolean).join(" • ") || dna.decadesLabel), infoW), infoX, curY);

  const cardsY = port ? curY + 72 : Math.max(curY + 64, artY + artH + 64);
  const stats = [
    ["ERA FOCUS", dna.decadesLabel + (dna.avgBpm ? ` • ${dna.avgBpm} BPM` : "")],
    ["HEARTBREAKER #2", dna.runnerUp ? daycutTrackLabel(dna.runnerUp) : "Undefeated Run"],
    ["FIRST CUT", dna.firstCut ? daycutTrackLabel(dna.firstCut) : "None yet"],
    ["CROWD VERDICT", dna.topAxe || `${dna.cutCount} ${isPoster ? "entries" : "tracks"} cut to find #1`]
  ];
  const boxW = port ? W - pad * 2 : (W - pad * 2 - 24) / 2;
  const boxH = port ? 116 : 122;
  stats.forEach((stItem, i) => {
    const col = port ? 0 : i % 2;
    const row = port ? i : Math.floor(i / 2);
    const bx = pad + col * (boxW + 24);
    const by = cardsY + row * (boxH + 20);
    rr(bx, by, boxW, boxH, 16);
    g.fillStyle = "rgba(15,24,52,0.78)"; g.fill();
    g.strokeStyle = "rgba(94,242,255,0.28)"; g.lineWidth = 2; g.stroke();
    g.fillStyle = "#5ef2ff";
    g.font = "bold 20px monospace";
    g.fillText(stItem[0], bx + 24, by + 40);
    g.fillStyle = "#f8fafc";
    g.font = "bold 26px sans-serif";
    g.fillText(clipText(stItem[1], boxW - 48), bx + 24, by + 84);
  });
  return cv;
}

function daycutFormatTextSummary(dna, state){
  const d = dna || daycutComputeTasteDNA(state);
  const lines = [
    "=== DAYAMP DAYCUT! RESULTS ===",
    `Session: ${d.label} (${d.modeLabel})`
  ];
  if(d.champion) lines.push(`Champion: ${d.champion.title} — ${d.champion.artist}${d.champion.year ? " (" + d.champion.year + ")" : ""}`);
  if(d.runnerUp) lines.push(`Heartbreaker Runner-Up: ${d.runnerUp.title} — ${d.runnerUp.artist}`);
  if(d.firstCut) lines.push(`First Cut: ${d.firstCut.title} — ${d.firstCut.artist}`);
  lines.push(`Taste DNA: ${d.decadesLabel}${d.avgBpm ? " · Avg " + d.avgBpm + " BPM" : ""}${d.topAxe ? " · " + d.topAxe : ""}`);
  const saved = Array.isArray(d.savedTracks) ? d.savedTracks : [];
  if(saved.length){
    lines.push("", "Saved Mixtape:");
    saved.forEach((t, i) => lines.push(`  ${i + 1}. ${t.title} — ${t.artist}${t.year ? " (" + t.year + ")" : ""}`));
  }
  const cuts = Array.isArray(state?.cards) ? state.cards.filter(c => c.eliminated).sort((a, b) => a.cutOrder - b.cutOrder) : [];
  if(cuts.length){
    lines.push("", "Cut Log:");
    cuts.forEach(c => lines.push(`  #${c.cutOrder}: ${c.track.title} — ${c.track.artist}${c.cutBy ? " [by " + c.cutBy + "]" : ""}`));
  }
  return lines.join("\n");
}

function daycutCompactTrackForSave(t){
  const nt = daycutNormalizeTrack(t);
  return { id:nt.id, key:nt.key, kind:nt.kind, mediaType:nt.mediaType, uri:nt.uri, spotifyUri:nt.spotifyUri, spotifyQuery:nt.spotifyQuery, themeTitle:nt.themeTitle, themeArtist:nt.themeArtist, itunesId:nt.itunesId, previewUrl:nt.previewUrl, localIdx:nt.localIdx, title:nt.title, artist:nt.artist, album:nt.album, year:nt.year, art:nt.art, durMs:nt.durMs, bpm:nt.bpm, palette:nt.palette, sourceLabel:nt.sourceLabel, vaultRank:nt.vaultRank || "" };
}

function daycutSaveRun(state, lsObj = (typeof LS === "object" ? LS : null)){
  if(!state || !lsObj || typeof lsObj.set !== "function"){
    return { ok:false, error:"Session storage unavailable — run kept in memory only." };
  }
  try{
    const payload = {
      version:1,
      id:state.id,
      pack:state.pack,
      mediaType:state.mediaType || "song",
      label:state.label,
      mode:state.mode,
      voteMode:state.voteMode,
      fastMode:!!state.fastMode,
      chorusJump:!!state.chorusJump,
      targetCount:state.targetCount,
      era:state.era,
      year:state.year,
      deep:!!state.deep,
      players:Array.isArray(state.players) ? [...state.players] : [],
      turnIdx:state.turnIdx || 0,
      cards:(state.cards || []).map(c => ({ index:c.index, eliminated:!!c.eliminated, cutOrder:c.cutOrder || 0, cutBy:c.cutBy || "", track:daycutCompactTrackForSave(c.track) })),
      history:Array.isArray(state.history) ? state.history.slice(-24) : [],
      tieIndices:Array.isArray(state.tieIndices) ? [...state.tieIndices] : [],
      status:state.status || "board",
      savedTrack:state.savedTrack ? daycutCompactTrackForSave(state.savedTrack) : null,
      savedTracks:(state.savedTracks || []).map(daycutCompactTrackForSave),
      champion:state.champion ? daycutCompactTrackForSave(state.champion) : null,
      updatedAt:Date.now()
    };
    const ok = lsObj.set(DAYCUT_RUN_KEY, payload);
    if(ok === false) return { ok:false, error:"Could not persist DayCut! run to browser storage (quota exceeded or blocked)." };
    return { ok:true };
  }catch(e){
    return { ok:false, error:"Failed to save DayCut! run: " + String(e?.message || e || "Storage error") };
  }
}

function daycutLoadRun(lsObj = (typeof LS === "object" ? LS : null)){
  if(!lsObj || typeof lsObj.get !== "function") return null;
  try{
    const raw = lsObj.get(DAYCUT_RUN_KEY);
    if(!raw || typeof raw !== "object" || raw.version !== 1 || !Array.isArray(raw.cards) || raw.cards.length < 2) return null;
    if(raw.updatedAt && Date.now() - Number(raw.updatedAt) > 24 * 3600 * 1000) return null;
    return raw;
  }catch{ return null; }
}

function daycutVaultLoad(lsObj = (typeof LS === "object" ? LS : null)){
  const empty = { version:1, champions:[], runners:[] };
  if(!lsObj || typeof lsObj.get !== "function") return empty;
  try{
    const raw = lsObj.get(DAYCUT_VAULT_KEY);
    if(!raw || typeof raw !== "object") return empty;
    const champions = Array.isArray(raw.champions) ? raw.champions.filter(t => t && typeof t === "object" && t.title).slice(0, 64) : [];
    const runners = Array.isArray(raw.runners) ? raw.runners.filter(t => t && typeof t === "object" && t.title).slice(0, 96) : [];
    return { version:1, champions, runners };
  }catch{ return empty; }
}

function daycutVaultRecord(state, lsObj = (typeof LS === "object" ? LS : null), runnerTopX = 3){
  if(!state || !lsObj || typeof lsObj.set !== "function") return daycutVaultLoad(lsObj);
  const vault = daycutVaultLoad(lsObj);
  const champ = state.champion || state.savedTrack;
  const champKeys = new Set(vault.champions.map(t => String(t.key || "")).filter(Boolean));
  if(champ && champ.title){
    const ct = daycutCompactTrackForSave(champ);
    if(ct && ct.key){
      vault.champions = [ct, ...vault.champions.filter(t => t.key !== ct.key)].slice(0, 64);
      champKeys.add(ct.key);
      vault.runners = vault.runners.filter(t => t.key !== ct.key);
    }
  }
  const topN = Math.max(1, Math.min(5, Number(runnerTopX) || 3));
  const cuts = Array.isArray(state.cards)
    ? state.cards.filter(c => c && c.eliminated && c.track && c.track.title).sort((a, b) => (b.cutOrder || 0) - (a.cutOrder || 0))
    : [];
  const freshRunners = [];
  const nextRunners = [...vault.runners];
  cuts.slice(0, topN).forEach((c, idx) => {
    const rt = daycutCompactTrackForSave(c.track);
    if(!rt || !rt.key || champKeys.has(rt.key)) return;
    rt.vaultRank = `#${idx + 2} Runner-Up`;
    const prevIdx = nextRunners.findIndex(x => x.key === rt.key);
    if(prevIdx >= 0) nextRunners.splice(prevIdx, 1);
    freshRunners.push(rt);
  });
  vault.runners = [...freshRunners, ...nextRunners].slice(0, 96);
  try{ lsObj.set(DAYCUT_VAULT_KEY, vault); }catch{}
  return vault;
}

function daycutVaultDeal(kind = "champions", count = 8, lsObj = (typeof LS === "object" ? LS : null)){
  const vault = daycutVaultLoad(lsObj);
  const pool = kind === "runners" ? vault.runners : vault.champions;
  const n = Math.max(2, Math.min(10, Number(count) || 8));
  const shuffled = [...pool].sort(() => Math.random() - .5);
  return { tracks:shuffled.slice(0, n), total:pool.length, vault };
}

function daycutOpen(opts = {}){
  if(typeof bonusModalCleanup === "function"){
    try{ bonusModalCleanup(); }catch{}
  }
  const hasSpotify = () => daycutHasSpotify();
  const hasLocal = () => typeof loc === "object" && Array.isArray(loc.q) && loc.q.length > 0;
  const isPhone = !!document.body?.classList?.contains("phone") || (typeof innerWidth === "number" && innerWidth <= 600);
  const fastPref = typeof LS === "object" && LS?.get ? !!LS.get("ra_daycut_fast") : false;
  const chorusPref = typeof LS === "object" && LS?.get ? !!LS.get("ra_daycut_chorus") : false;
  const loY = typeof Y0 === "number" ? Y0 : 1950;
  const hiY = typeof Y1 === "number" ? Y1 : new Date().getFullYear();

  const initPack = opts?.pack || (daycutIsVisualMedia(opts?.mediaType) ? opts.mediaType : "starter");
  const initMedia = opts?.mediaType || (daycutIsVisualMedia(initPack) ? initPack : "song");
  const initHeats = daycutHeatsForMedia(initMedia);
  const hasExplicitTracks = Array.isArray(opts?.tracks) && opts.tracks.length > 0;
  const prevHIdx = daycutLastHeatIdx[initMedia];
  let initHeatIdx = 0;
  if(typeof opts?.heatIdx === "number" && opts.heatIdx >= 0){
    initHeatIdx = opts.heatIdx % initHeats.length;
  }else if(typeof opts?.heatId === "string" && opts.heatId){
    const foundHIdx = initHeats.findIndex(h => h.id === opts.heatId);
    if(foundHIdx >= 0) initHeatIdx = foundHIdx;
  }else if(!opts?.pack && !opts?.query && !hasExplicitTracks){
    const randStart = typeof Date !== "undefined" ? (Math.abs(Date.now() + daycutGlobalSeed) % initHeats.length) : 0;
    initHeatIdx = prevHIdx >= 0 ? (prevHIdx + 1) % initHeats.length : randStart;
  }
  if(!opts?.pack && !opts?.query && !hasExplicitTracks) daycutLastHeatIdx[initMedia] = initHeatIdx;
  const initHeatObj = initHeats[initHeatIdx % initHeats.length] || initHeats[0];
  const initSeed = ++daycutGlobalSeed;
  const initGen = { kind:initMedia, mode:"chip", chipId:initHeatObj.id, label:initHeatObj.label, pack:initPack, seed:initSeed };
  const initTarget = isPhone ? 8 : 8;
  const initTracks = hasExplicitTracks
    ? opts.tracks
    : daycutDealCuratedTracks(initMedia, initHeatObj, initTarget, { seed:initSeed, sig:daycutGenSig(initGen), pack:initPack });
  const state = daycutCreateHeat({
    pack:initPack,
    mediaType:initMedia,
    mode:opts?.mode || "consensus",
    targetCount:initTarget,
    fastMode:fastPref,
    chorusJump:chorusPref,
    year:opts?.year || (typeof tYear === "number" ? tYear : 1995),
    players:Array.isArray(opts?.players) ? opts.players : undefined,
    tracks:initTracks,
    label:opts?.label || initHeatObj.label
  });
  let starterIdx = initHeatIdx;
  let dealEpoch = 1;
  let dynamicThemeGen = 0;
  let activeGen = initGen;
  const seenKeysByGen = new Map();
  if(!hasExplicitTracks && !opts?.query && opts?.pack !== "chrono" && opts?.pack !== "artist"){
    const initSig = daycutGenSig(initGen);
    seenKeysByGen.set(initSig, { keys:new Set(state.cards.map(c => c.track?.key).filter(Boolean)), titles:state.cards.map(c => c.track?.title).filter(Boolean) });
    daycutRecordGlobalSeen(initSig, state.cards.map(c => c.track));
  }
  let tvQuery = "", movieQuery = "", gameQuery = "";
  let artistQuery = typeof opts?.artist === "string" ? opts.artist.trim() : "";
  let artistId = typeof opts?.artistId === "string" ? opts.artistId.trim() : "";
  let artistResults = [];
  let atlasGenre = (typeof aCur === "object" && aCur?.n) ? aCur.n : "__random__";
  let playlistId = "__liked__", playlistLabel = "Liked Songs", userPlaylists = [], playlistsLoaded = false;
  let playingIdx = -1, playingDmSide = "", isPaused = true, playPosMs = 0, playDurMs = 0;
  let playTimer = 0, autoTimer = 0, prewarmTimer = 0, autoActive = false, playGen = 0, reqGen = 0;
  let dcOscs = [], hostOn = false, closed = false, twHandoffKeep = false, swappedSpotify = false, playedViaSpotify = false;
  let warnMsg = "", editingPlayerIdx = -1, loadingPack = false, activeVoterIdx = 0, voteLive = false, voteOptsOpen = false, catsOpen = false;
  const dcVoterId = idx => "local:" + idx;
  const dcVoteObj = () => (state.status === "deathmatch" && state.deathmatch ? (state.deathmatch.votes || {}) : (state.votes || {}));
  const dcNextUnvotedIdx = (fromIdx = 0) => {
    const n = Array.isArray(state.players) ? state.players.length : 0;
    if(!n) return 0;
    const vMap = dcVoteObj();
    for(let off = 1; off <= n; off++){
      const cand = (fromIdx + off) % n;
      if(!Object.hasOwn(vMap, dcVoterId(cand))) return cand;
    }
    return fromIdx % n;
  };
  const chronoCache = new Map();
  const pendingResume = !opts?.fresh ? daycutLoadRun() : null;
  if(daycutActiveAudio){
    try{ daycutActiveAudio.pause(); daycutActiveAudio.onended = null; daycutActiveAudio.onloadedmetadata = null; daycutActiveAudio.remove?.(); }catch{}
    daycutActiveAudio = null;
  }
  const dcAudio = typeof Audio === "function" ? new Audio() : null;
  if(dcAudio){
    daycutActiveAudio = dcAudio;
    dcAudio.hidden = true;
    dcAudio.preload = "auto";
    dcAudio.crossOrigin = "anonymous";
    dcAudio.volume = partyStageVol();
    try{ if(typeof document !== "undefined" && document.body?.appendChild) document.body.appendChild(dcAudio); }catch{}
    dcAudio.onended = () => {
      if(closed) return;
      isPaused = true;
      clearInterval(playTimer); playTimer = 0;
      paintAudition(); renderMain();
    };
  }
  const priorSnap = {
    wasPlaying:false,
    tookPlayback:false,
    local:typeof loc === "object" && !!loc.on,
    locIdx:typeof loc === "object" ? loc.i : -1,
    locTime:typeof loc === "object" && loc.el ? (loc.el.currentTime || 0) : 0,
    uri:typeof S === "object" ? (S.track?.uri || "") : "",
    ctx:typeof S === "object" ? (S.ctx || "") : "",
    pos:typeof curPos === "function" ? curPos() : 0
  };
  if(priorSnap.local && typeof loc === "object"){
    priorSnap.wasPlaying = loc.midi ? (typeof midiPl !== "undefined" && !!midiPl.playing) : !!(loc.el && !loc.el.paused && !loc.el.ended);
  }else if(typeof S === "object" && S.playing){
    priorSnap.wasPlaying = true;
  }

  $("#setup .h").textContent = "DayCut! — Save One Track";
  const body = $("#setupBody");
  body.innerHTML = `<div id="dc_wrap" data-pg-capture="1" data-dc-status="board" data-dc-cats="0">
    <div id="dc_resume_bar" class="dc_resume_bar" hidden></div>
    <div class="dc_header">
      <div class="dc_hdr_l">
        <button type="button" id="dc_cat_tog" class="dc_cat_tog" aria-expanded="false" title="Browse songs, TV shows, movies, games &amp; decades">
          <h2 id="dc_hero_title" class="dc_hero_title">DayCut!</h2>
          <span class="dc_cat_chev" aria-hidden="true">▾</span>
        </button>
        <span id="dc_rem_pill" class="dc_rem_pill">8 LEFT · SAVE 1</span>
      </div>
      <div class="dc_hdr_r">
        <button type="button" id="dc_vote_tog" class="dc_vote_tog${state.mode === "vote" ? " on" : ""}" aria-pressed="${state.mode === "vote" ? "true" : "false"}" title="Vote on the next cut right on screen or with Discord/Phone friends">Vote Cut</button>
        <button type="button" id="dc_reroll_btn" class="dc_reroll_btn" title="Deal a fresh board of new picks">New Deal</button>
        <button type="button" id="dc_undo_btn" title="Undo last cut">↺</button>
        <button type="button" id="dc_deck_tog" class="dc_pill_tog" aria-expanded="false" hidden>Sources ▾</button>
        <button type="button" id="dc_opts_tog" class="dc_pill_tog" aria-expanded="false" title="Modes, Discord Room, Grid Size &amp; Extras">⋯</button>
        <button type="button" id="dc_discord_btn" class="dv_tog_btn${discordVoice.on ? " on" : ""}" aria-pressed="${discordVoice.on ? "true" : "false"}" title="Toggle live Discord Voice &amp; Spotlight Overlay">Discord</button>
        <button type="button" id="dc_stage_btn" class="pg_stage_btn">${isPhone ? "Stage" : "Stage [F]"}</button>
      </div>
    </div>
    <div id="dc_quick_cats" class="dc_quick_cats" role="group" aria-label="Popular categories"></div>
    <div id="dc_deck_drawer" class="dc_drawer" hidden>
      <div id="dc_packs" class="dc_pills" role="group" aria-label="Music packs"></div>
      <div id="dc_sub" class="dc_sub"></div>
    </div>
    <div id="dc_opts_drawer" class="dc_drawer" hidden>
      <div class="dc_opts_row">
        <div id="dc_modes" class="dc_pills" role="group" aria-label="Play modes"></div>
        <div class="dc_opts_extras">
          <button type="button" id="dc_host">Discord / Phones</button>
          <button type="button" id="dc_sources_inline">All Sources</button>
          <button type="button" id="dc_sample_inline">Sample All</button>
          <button type="button" id="dc_size_btn" title="Switch 8 (4x2) or 10 (5x2) covers">8 | 10</button>
          <button type="button" id="dc_fast_btn" class="${state.fastMode ? "on" : ""}" title="Fast Mode: instant deal & quick sampling">Fast</button>
          <button type="button" id="dc_twitch" class="pg_tw_quiet">Twitch</button>
        </div>
      </div>
    </div>
    <div id="dc_mode_bar" class="dc_mode_bar" hidden></div>
    <div id="dc_aud" class="dc_aud">
      <button type="button" id="dc_prev_btn" title="Previous active track">⏮</button>
      <button type="button" id="dc_play_toggle" title="Space: Play or Pause current preview">▶ Play</button>
      <button type="button" id="dc_next_btn" title="Next active track">⏭</button>
      <div class="dc_aud_info">
        <div id="dc_aud_title" class="dc_aud_title">Click any album cover to preview — cut down to #1!</div>
        <div class="dc_prog_wrap"><div id="dc_prog_bar" class="dc_prog_bar"></div></div>
      </div>
      <button type="button" id="dc_chorus_btn" class="${state.chorusJump ? "on" : ""}" title="Jump straight to the hook on play">Chorus</button>
      <button type="button" id="dc_tour_btn" title="Auto-sample every active track for 6s each">Sample All</button>
      <a id="dc_spot_link" class="dc_spot_link" target="_blank" rel="noopener noreferrer" hidden>Spotify ↗</a>
    </div>
    <div id="dc_warn" class="dc_warn" hidden></div>
    <div id="dc_main" class="dc_main"></div>
  </div>
  <div id="pg_host_root" data-pg-host-only="1">
    <div id="pg_box" class="pg_box" hidden>
      <canvas id="pg_qr" class="pg_qr" width="128" height="128"></canvas>
      <div class="pg_meta">
        <div id="pg_pin" class="pg_pin"></div>
        <div id="pg_url" class="pg_url"></div>
        <div id="pg_players" class="pg_players"></div>
      </div>
    </div>
  </div>
  <div class="phbar pg_modal_foot" style="margin-top:8px"><button type="button" id="cl">Close Arena</button></div>`;

  const setWarn = msg => {
    warnMsg = msg || "";
    const w = $("#dc_warn");
    if(!w) return;
    w.hidden = !warnMsg;
    w.textContent = warnMsg;
  };

  const stopAudio = (pauseRemote = true) => {
    clearInterval(playTimer); playTimer = 0;
    clearTimeout(autoTimer); autoTimer = 0;
    autoActive = false;
    playedViaSpotify = false;
    for(const o of dcOscs){ try{ o.stop(0); }catch{} try{ o.disconnect(); }catch{} }
    dcOscs = [];
    if(dcAudio){
      try{ if(!dcAudio.paused) playPosMs = Math.round((dcAudio.currentTime || 0) * 1000); dcAudio.pause(); }catch{}
    }
    isPaused = true;
    if(pauseRemote){
      if(typeof loc === "object" && loc.on){
        try{ if(loc.midi && typeof midiPause === "function") midiPause(); else loc.el?.pause(); }catch{}
        if(typeof locSync === "function") locSync();
      }else if(hasSpotify() && swappedSpotify && typeof api === "function"){
        if(typeof S === "object") S.playing = false;
        const d = (typeof S === "object" && S.deviceId) || (typeof myDevice !== "undefined" && myDevice) || "";
        if(typeof player !== "undefined" && player && typeof myDevice !== "undefined" && d && d === myDevice){
          try{ player.pause().catch(() => {}); }catch{}
        }else if(d){
          try{ api("/me/player/pause?device_id=" + encodeURIComponent(d), { method:"PUT" }).catch(() => {}); }catch{}
        }
        if(typeof updateMedia === "function") updateMedia();
      }
    }
    paintAudition();
  };

  const getAuditionTrack = () => {
    if(state.status === "deathmatch" && state.deathmatch){
      if(playingDmSide === "b") return state.deathmatch.b;
      if(playingDmSide === "a") return state.deathmatch.a;
    }
    if(playingIdx >= 0 && state.cards[playingIdx]) return state.cards[playingIdx].track;
    if(state.status === "results" && (state.champion || state.savedTrack)) return state.champion || state.savedTrack;
    return null;
  };

  const dcMountArtImg = (artBox, track, size = "grid", priority = false) => {
    const [c1, c2] = track.palette || ["#ff2a85","#141038"];
    artBox.style.background = `linear-gradient(135deg, ${c1}, ${c2})`;
    const monoText = String(track.title || "?")
      .replace(/^the\s+/i, "")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map(w => w[0])
      .join("")
      .toUpperCase() || "★";
    const addMono = () => {
      if(artBox.querySelector(".dc_art_mono")) return;
      const m = document.createElement("span");
      m.className = "dc_art_mono";
      m.textContent = monoText;
      artBox.appendChild(m);
    };
    const src = daycutGridArtUrl(track.art || "", size);
    if(!src){
      artBox.classList.add("dc_art_ready");
      addMono();
      return null;
    }
    const alreadyLoaded = daycutLoadedArtSet.has(src);
    let loader = null;
    if(!alreadyLoaded){
      loader = document.createElement("div");
      loader.className = "dc_art_loader";
      const mt = track.mediaType || "song";
      const spinCls = mt === "game" ? "dc_spin_game" : (mt === "tv" || mt === "movie") ? "dc_spin_reel" : "dc_spin_vinyl";
      const spinTxt = mt === "game" ? "Booting cart…" : (mt === "tv" || mt === "movie") ? "Threading reel…" : "Spinning vinyl…";
      loader.innerHTML = `<div class="dc_art_shimmer"></div><div class="${spinCls}"><span></span></div><div class="dc_loader_lbl">${spinTxt}</div>`;
      artBox.appendChild(loader);
    }
    const img = document.createElement("img");
    img.crossOrigin = "anonymous";
    img.referrerPolicy = "no-referrer";
    img.decoding = "async";
    img.loading = "eager";
    if(priority && "fetchPriority" in img) img.fetchPriority = "high";
    img.alt = track.title || "";
    const markReady = (loadedSrc, instant = false) => {
      if(loadedSrc) daycutLoadedArtSet.add(loadedSrc);
      img.classList.add("loaded");
      artBox.classList.add("dc_art_ready");
      if(loader){
        if(instant) loader.remove();
        else setTimeout(() => { try{ loader.remove(); }catch{} }, 260);
      }
    };
    img.onload = () => markReady(img.src || src, false);
    let triedFallback = false;
    img.onerror = () => {
      if(!triedFallback && track.fallbackArt && track.fallbackArt !== img.src){
        triedFallback = true;
        img.src = track.fallbackArt;
        return;
      }
      img.hidden = true;
      artBox.classList.add("dc_art_ready");
      if(loader) loader.remove();
      addMono();
    };
    artBox.appendChild(img);
    img.src = src;
    if(alreadyLoaded || (img.complete && img.naturalWidth > 0)){
      markReady(src, true);
    }
    return img;
  };

  const schedulePrewarm = () => {
    clearTimeout(prewarmTimer);
    if(closed || typeof Image !== "function") return;
    prewarmTimer = setTimeout(() => {
      if(closed) return;
      const heats = daycutHeatsForMedia(state.mediaType);
      const nextHeat = heats[(starterIdx + 1) % heats.length];
      for(const t of (nextHeat?.tracks || []).slice(0, 10)){
        const u = daycutGridArtUrl(t.art || "", "grid");
        if(!u || daycutLoadedArtSet.has(u)) continue;
        const pre = new Image();
        pre.crossOrigin = "anonymous";
        pre.referrerPolicy = "no-referrer";
        pre.onload = () => daycutLoadedArtSet.add(u);
        pre.src = u;
      }
    }, 1200);
  };

  const paintAudition = () => {
    const tr = getAuditionTrack();
    const pb = $("#dc_play_toggle"), ti = $("#dc_aud_title"), bar = $("#dc_prog_bar");
    const tb = $("#dc_tour_btn"), ub = $("#dc_undo_btn"), sl = $("#dc_spot_link");
    const cb = $("#dc_chorus_btn"), fb = $("#dc_fast_btn"), sb = $("#dc_size_btn");
    if(dcAudio) dcAudio.volume = partyStageVol();
    const activePlay = !isPaused && !!tr;
    if(pb){
      pb.textContent = activePlay ? "❚❚ Pause" : "▶ Play";
      pb.classList?.toggle?.("on", activePlay);
    }
    if(ti){
      const isVis = daycutIsVisualMedia(state.mediaType);
      if(tr && tr.themeTitle){
        ti.textContent = `${isPaused ? "Paused" : "Playing"} theme: “${tr.themeTitle}” — ${tr.themeArtist} (${tr.title}${playedViaSpotify ? " · Spotify" : ""})`;
      }else if(tr){
        ti.textContent = `${isPaused ? "Paused" : "Playing"}: ${tr.title} — ${tr.artist}${tr.year ? " (" + tr.year + ")" : ""}${playedViaSpotify ? " · Spotify" : ""}`;
      }else{
        ti.textContent = loadingPack
          ? (isPhone ? "Dealing fresh picks…" : "Loading artwork & linked themes...")
          : isPhone
            ? (state.mediaType === "game"
                ? "Tap a game to play its OST!"
                : isVis
                  ? "Tap a poster to play its theme!"
                  : "Tap a cover to preview — cut to #1!")
            : (state.mediaType === "game"
                ? "Click any game box to play its OST theme — cut down to #1!"
                : isVis
                  ? "Click any poster to play its linked theme song — cut down to #1!"
                  : "Click any album cover to preview — cut down to #1!");
      }
    }
    if(bar){
      const pct = playDurMs > 0 ? Math.min(100, Math.max(0, (playPosMs / playDurMs) * 100)) : 0;
      bar.style.width = pct.toFixed(1) + "%";
    }
    if(tb) tb.classList.toggle("on", autoActive);
    if(cb) cb.classList.toggle("on", !!state.chorusJump);
    if(fb) fb.classList.toggle("on", !!state.fastMode);
    if(sb){
      const unit = state.mediaType === "game" ? "Boxes" : (state.mediaType === "tv" || state.mediaType === "movie") ? "Posters" : "Covers";
      sb.textContent = `${state.targetCount === 10 ? 10 : 8} ${unit}`;
    }
    if(sl){
      if(tr){
        sl.href = daycutSpotifyWebUrl(tr);
        sl.title = tr.themeTitle ? `Open “${tr.themeTitle}” on Spotify` : `Open “${tr.title}” on Spotify`;
        sl.hidden = false;
      }else{
        sl.hidden = true;
      }
    }
    if(ub){
      const canUndo = state.status === "deathmatch"
        ? !!(state.deathmatch?.history?.length)
        : state.history.length > 0;
      ub.disabled = !canUndo;
    }
    const rb = $("#dc_reroll_btn");
    if(rb){
      rb.disabled = !!loadingPack;
      rb.textContent = loadingPack ? "Dealing…" : "New Deal";
    }
    const audEl = $("#dc_aud");
    if(audEl?.classList?.toggle){
      audEl.classList.toggle("dc_loading", !!loadingPack);
      audEl.classList.toggle("is_playing", activePlay);
    }
  };

  const startPreviewAudio = async (track, myGen, startMs) => {
    if(!track.previewUrl && !track.itunesId && track.needsTheme && daycutIsVisualMedia(track.mediaType)){
      await daycutHydrateDynamicThemes([track], () => closed || myGen !== playGen || isPaused, updateCardThemeTag);
      if(closed || myGen !== playGen || isPaused) return false;
      paintAudition();
    }
    if(!track.previewUrl && track.itunesId) await daycutHydrateHeatPreviews([track]);
    if(closed || myGen !== playGen || isPaused) return false;
    if(track.previewUrl && dcAudio){
      try{
        const seekNow = () => {
          if(closed || myGen !== playGen) return;
          const dur = Number.isFinite(dcAudio.duration) && dcAudio.duration > 1 ? dcAudio.duration : 30;
          playDurMs = Math.round(dur * 1000);
          const seekSec = state.chorusJump && startMs === 0 ? Math.min(dur * 0.45, 9) : Math.min(dur * 0.9, startMs / 1000);
          if(seekSec > 0.25){ try{ dcAudio.currentTime = seekSec; playPosMs = Math.round(seekSec * 1000); }catch{} }
        };
        if(dcAudio.src === track.previewUrl && dcAudio.readyState >= 1){
          dcAudio.onloadedmetadata = null;
          seekNow();
        }else{
          dcAudio.onloadedmetadata = seekNow;
          dcAudio.src = track.previewUrl;
        }
        dcAudio.volume = partyStageVol();
        await dcAudio.play();
        return true;
      }catch{}
    }
    return false;
  };

  const playTrack = async (track, optsPlay = {}) => {
    if(!track || closed) return;
    if(typeof player !== "undefined" && player && typeof player.activateElement === "function"){
      try{ player.activateElement(); }catch{}
    }
    const myGen = ++playGen;
    stopAudio(false);
    partyStageStopJukebox(); partyStageSyncBar();
    isPaused = false;
    if(typeof optsPlay.cardIdx === "number"){ playingIdx = optsPlay.cardIdx; playingDmSide = ""; }
    if(optsPlay.dmSide){ playingDmSide = optsPlay.dmSide; playingIdx = -1; }
    const isPrev = track.kind === "catalog" || (track.kind !== "local" && (track.previewUrl || track.itunesId || track.needsTheme));
    const baseDur = track.kind === "synth" ? 16000 : (isPrev ? 30000 : (track.durMs || 180000));
    const startMs = optsPlay.resumePos ? playPosMs : (state.chorusJump && !isPrev ? Math.round(baseDur * 0.35) : 0);
    playPosMs = startMs;
    playDurMs = baseDur;
    paintAudition();
    renderMain();

    if(track.kind === "local" && typeof track.localIdx === "number" && hasLocal() && loc.q[track.localIdx]){
      priorSnap.tookPlayback = true;
      try{
        if(typeof S === "object" && S.playing && !loc.on && hasSpotify() && typeof locSpot === "object"){
          await locSpot.pause().catch(() => {});
        }
        if(typeof locPlay === "function") await locPlay(track.localIdx);
        if(myGen !== playGen || closed) return;
        if(startMs > 0 && loc.el && !loc.midi){
          try{ loc.el.currentTime = Math.min((loc.el.duration || 60) * 0.8, startMs / 1000); }catch{}
        }
      }catch{}
    }else if(hasSpotify() && (track.kind === "spotify" || track.spotifyUri || track.spotifyQuery || daycutIsVisualMedia(track.mediaType) || track.kind === "catalog")){
      let sUri = (track.uri && track.uri.startsWith("spotify:track:")) ? track.uri : (track.spotifyUri || "");
      if(!sUri){
        sUri = await daycutResolveSpotifyTheme(track);
        if(closed || myGen !== playGen || isPaused) return;
        paintAudition();
      }
      let targetDev = (typeof S === "object" && S.deviceId) || (typeof myDevice !== "undefined" && myDevice) || "";
      if(!targetDev && sUri && typeof api === "function"){
        const devs = await api("/me/player/devices").catch(() => null);
        if(closed || myGen !== playGen || isPaused) return;
        const listD = Array.isArray(devs?.devices) ? devs.devices : [];
        const pickedD = listD.find(d => d?.is_active) || listD[0];
        if(pickedD?.id){
          targetDev = pickedD.id;
          if(typeof S === "object" && !S.deviceId) S.deviceId = targetDev;
        }
      }
      let spotOk = false;
      if(sUri && targetDev && typeof api === "function"){
        priorSnap.tookPlayback = true;
        swappedSpotify = true;
        if(typeof loc === "object" && loc.on && typeof locOff === "function") locOff();
        const trySpotPlay = devId => api("/me/player/play?device_id=" + encodeURIComponent(devId), {
          method:"PUT",
          body:{ uris:[sUri], position_ms:Math.max(0, startMs) }
        });
        try{
          await trySpotPlay(targetDev);
          spotOk = true;
        }catch(e){
          const fallbackDev = (typeof myDevice !== "undefined" && myDevice && myDevice !== targetDev) ? myDevice : "";
          const msg = String(e?.message || e || "");
          if(fallbackDev && /\b(404|502|503)\b/.test(msg)){
            try{
              await trySpotPlay(fallbackDev);
              if(typeof S === "object") S.deviceId = fallbackDev;
              spotOk = true;
            }catch(e2){
              if(!(track.previewUrl || track.itunesId)) setWarn("Spotify playback note: " + String(e2?.message || "check active device"));
            }
          }else if(!(track.previewUrl || track.itunesId)){
            setWarn("Spotify playback note: " + String(e?.message || "check active device"));
          }
        }
        if(spotOk){
          playedViaSpotify = true;
          playDurMs = track.durMs > 40000 ? track.durMs : 180000;
          paintAudition();
          if(typeof poll === "function"){
            setTimeout(() => { try{ Promise.resolve(poll()).catch(() => {}); }catch{} }, 500);
          }
        }
      }
      if(!spotOk){
        const playedPreview = (track.previewUrl || track.itunesId || track.needsTheme)
          ? await startPreviewAudio(track, myGen, optsPlay.resumePos ? playPosMs : 0)
          : false;
        if(closed || myGen !== playGen || isPaused) return;
        if(!playedPreview && !sUri && !targetDev) setWarn("No active Spotify device — switch to preview or connect player.");
      }
    }else{
      const playedPreview = (track.previewUrl || track.itunesId || track.needsTheme)
        ? await startPreviewAudio(track, myGen, optsPlay.resumePos ? playPosMs : 0)
        : false;
      if(closed || myGen !== playGen || isPaused) return;
      if(!playedPreview){
        const notes = Array.isArray(track.notes) ? track.notes : DAYCUT_FALLBACK_NOTES;
        const beatSec = 60 / (track.bpm || 118);
        const startFromNote = state.chorusJump && notes.length > 3 ? Math.floor(notes.length / 2) : 0;
        for(let i = 0; i < notes.length; i++){
          const n = notes[(startFromNote + i) % notes.length];
          const tSec = i * 0.34 * (120 / (track.bpm || 118));
          const o = partyTone(n[0], tSec, Math.max(0.18, (n[2] || 0.45) * beatSec), track.wave || "sawtooth", 0.042);
          if(o) dcOscs.push(o);
        }
      }
    }

    const tickStart = performance.now();
    const baseMs = playPosMs;
    playTimer = setInterval(() => {
      if(closed || myGen !== playGen || isPaused){ clearInterval(playTimer); playTimer = 0; return; }
      if(dcAudio && dcAudio.src && !dcAudio.paused){
        playPosMs = Math.round((dcAudio.currentTime || 0) * 1000);
        if(Number.isFinite(dcAudio.duration) && dcAudio.duration > 1) playDurMs = Math.round(dcAudio.duration * 1000);
      }else{
        playPosMs = Math.min(playDurMs, baseMs + (performance.now() - tickStart));
        if(track.kind === "synth" && playPosMs >= playDurMs) playPosMs = 0;
      }
      const bar = $("#dc_prog_bar");
      if(bar && playDurMs > 0) bar.style.width = Math.min(100, (playPosMs / playDurMs) * 100).toFixed(1) + "%";
    }, 180);
  };

  const syncPhone = () => {
    if(!hostOn || !partyHost.room) return;
    if(state.status === "deathmatch" && state.deathmatch && !state.deathmatch.champion){
      const dm = state.deathmatch;
      const turnPlayer = state.mode === "axe" && state.players.length ? state.players[state.turnIdx % state.players.length] : "";
      partyHostPush({
        game:"daycut",
        phase:"open",
        round:dm.round,
        voteMode:"duel",
        activeTurn:turnPlayer,
        allowRevote:true,
        disabledChoices:[],
        prompt:`DEATHMATCH ROUND ${dm.round} OF ${dm.totalMatches} — PICK THE WINNER!`,
        choices:[
          `A: ${dm.a.title} — ${dm.a.artist}`,
          `B: ${dm.b.title} — ${dm.b.artist}`
        ],
        lockedBy:"",
        reveal:"",
        scores:partyHost.room.scores
      });
      return;
    }
    if(state.status === "results"){
      const ch = state.champion || state.savedTrack;
      partyHostPush({
        game:"daycut",
        phase:"reveal",
        round:1,
        voteMode:"",
        activeTurn:"",
        allowRevote:false,
        disabledChoices:[],
        prompt:ch ? `CHAMPION: ${ch.title} — ${ch.artist}` : "DAYCUT! COMPLETE",
        choices:[],
        lockedBy:"",
        reveal:ch ? ch.title : "",
        scores:partyHost.room.scores
      });
      return;
    }
    const disabledChoices = state.cards.filter(c => c.eliminated || (state.status === "runoff" && Array.isArray(state.tieIndices) && state.tieIndices.length && !state.tieIndices.includes(c.index))).map(c => c.index);
    const turnPlayer = state.mode === "axe" && state.players.length ? state.players[state.turnIdx % state.players.length] : "";
    const choices = state.cards.map(c => `${c.track.title} — ${c.track.artist}`);
    const prompt = state.status === "runoff"
      ? `TIE RUNOFF! Vote among tied tracks (${state.voteMode === "save" ? "SAVE" : "CUT"})`
      : state.mode === "axe"
        ? `${turnPlayer}'s turn to Swing the Axe`
        : state.mode === "vote"
          ? `Secret Vote (${state.voteMode === "save" ? "Vote to SAVE your favorite" : "Vote to CUT your least favorite"})`
          : `Couch Consensus Cut — ${daycutActiveTracks(state).length} tracks left`;
    partyHostPush({
      game:"daycut",
      phase:state.revealedVotes ? "locked" : "open",
      round:state.history.length + 1,
      voteMode:state.voteMode === "save" ? "save" : "cut",
      activeTurn:turnPlayer,
      allowRevote:state.allowRevote !== false,
      disabledChoices,
      prompt,
      choices,
      lockedBy:"",
      reveal:"",
      scores:partyHost.room.scores
    });
  };

  const persistRun = () => {
    const res = daycutSaveRun(state);
    if(!res.ok) setWarn(res.error || "Unable to save DayCut! run.");
    else if(warnMsg.startsWith("Could not persist") || warnMsg.startsWith("Failed to save") || warnMsg.startsWith("Session storage")) setWarn("");
  };

  const prefetchSpotifyHearts = async tracks => {
    if(!hasSpotify() || typeof lib !== "function") return;
    const uris = tracks.filter(t => t.kind === "spotify" && t.uri).map(t => t.uri).slice(0, 20);
    if(!uris.length) return;
    try{
      const hits = await lib("GET", uris);
      if(Array.isArray(hits) && typeof liked !== "undefined" && liked instanceof Map){
        uris.forEach((u, i) => liked.set(u, !!hits[i]));
        if(typeof paintHearts === "function") paintHearts();
      }
    }catch{}
  };

  let renderedDealEpoch = 0;
  const lastPoolBySig = new Map();

  const genSig = g => daycutGenSig(g);

  const recordSeen = (sig, tracks) => {
    if(!sig || !Array.isArray(tracks) || !tracks.length) return;
    let rec = seenKeysByGen.get(sig);
    if(!rec){ rec = { keys:new Set(), titles:[] }; seenKeysByGen.set(sig, rec); }
    const tSet = new Set(rec.titles);
    for(const tr of tracks){
      if(tr?.key) rec.keys.add(tr.key);
      if(tr?.title && !tSet.has(tr.title)){ tSet.add(tr.title); rec.titles.push(tr.title); }
    }
    if(rec.keys.size > 160) rec.keys = new Set([...rec.keys].slice(-120));
    if(rec.titles.length > 160) rec.titles = rec.titles.slice(-120);
    daycutRecordGlobalSeen(sig, tracks);
  };

  const shuffleForDeal = (arr, seed) => daycutShuffleWithSeed(arr, seed);

  const dealPoolUnseen = (list, sig, want, seed = ++daycutGlobalSeed) => {
    const gSeen = daycutReadGlobalSeen(sig);
    const lSeen = seenKeysByGen.get(sig)?.keys;
    const excl = new Set([...gSeen, ...(lSeen || [])]);
    const norm = (Array.isArray(list) ? list : []).map((t, i) => daycutNormalizeTrack(t, i)).filter(t => t && t.title);
    const fresh = [], seen = [], used = new Set();
    for(const tr of norm){
      if(used.has(tr.key)) continue;
      used.add(tr.key);
      if(excl.has(tr.key)) seen.push(tr);
      else fresh.push(tr);
    }
    const merged = [...shuffleForDeal(fresh, seed + 1), ...shuffleForDeal(seen, seed + 3)];
    if(!merged.length) return [];
    const head = shuffleForDeal(merged.slice(0, want), seed + 7);
    return [...head, ...merged.slice(want)];
  };

  const updateCardThemeTag = tr => {
    if(closed || !tr) return;
    const grid = $("#dc_grid");
    if(!grid) return;
    const card = Array.from(grid.children || []).find(el => el?.dataset?.trackId === tr.id);
    if(!card) return;
    const meta = card.querySelector(".dc_cmeta");
    if(!meta) return;
    const txt = tr.themeTitle ? `♪ ${tr.themeTitle}${tr.themeArtist ? " — " + tr.themeArtist : ""}` : "";
    if(!txt) return;
    let th = meta.querySelector(".dc_theme_tag");
    if(!th){
      th = document.createElement("div");
      th.className = "dc_theme_tag";
      const cutEl = meta.querySelector(".dc_cut_tag");
      if(cutEl && typeof meta.insertBefore === "function") meta.insertBefore(th, cutEl);
      else meta.appendChild(th);
    }
    th.textContent = txt;
    th.title = txt;
  };

  const loadHeatTracks = (tracks, label, meta = {}) => {
    stopAudio(true);
    playingIdx = -1; playingDmSide = "";
    const firstMt = Array.isArray(tracks) && tracks[0]?.mediaType;
    const inferredMedia = meta.mediaType
      || (daycutIsVisualMedia(firstMt) ? firstMt : (daycutIsVisualMedia(meta.pack) ? meta.pack : "song"));
    if(meta.gen) activeGen = { ...meta.gen };
    const next = daycutCreateHeat({
      pack:meta.pack || state.pack,
      mediaType:inferredMedia,
      mode:state.mode,
      voteMode:state.voteMode,
      targetCount:state.targetCount,
      fastMode:state.fastMode,
      chorusJump:state.chorusJump,
      era:meta.era || state.era,
      year:meta.year || state.year,
      deep:typeof meta.deep === "boolean" ? meta.deep : state.deep,
      players:state.players,
      savedTracks:meta.keepSaved ? state.savedTracks : [],
      tracks,
      label
    });
    Object.assign(state, next);
    if(state.pack === "chrono" && meta.year) state.year = meta.year;
    if(meta.era) state.era = meta.era;
    dealEpoch++;
    recordSeen(genSig(activeGen), state.cards.map(c => c.track));
    prefetchSpotifyHearts(state.cards.map(c => c.track));
    daycutHydrateHeatPreviews(state.cards.map(c => c.track));
    if(daycutIsVisualMedia(inferredMedia) && state.cards.some(c => c.track?.needsTheme)){
      const myThemeEpoch = ++dynamicThemeGen;
      daycutHydrateDynamicThemes(
        state.cards.filter(c => c.track?.needsTheme).slice(0, 2).map(c => c.track),
        () => closed || myThemeEpoch !== dynamicThemeGen,
        updateCardThemeTag
      );
    }
    persistRun();
    if(typeof twitchShow === "object" && twitchShow) twitchShow.setRound("dc:" + state.id, true);
    renderAll();
    schedulePrewarm();
    if(state.fastMode && state.cards[0]) playTrack(state.cards[0].track, { cardIdx:0 });
  };

  const dealFreshBoard = async (nextGen = null, optsDeal = {}) => {
    if(closed) return;
    const base = nextGen ? { ...nextGen } : { ...activeGen };
    const seed = optsDeal.reroll ? Math.max((Number(base.seed) || 0) + 1, ++daycutGlobalSeed) : (Number(base.seed) || ++daycutGlobalSeed);
    const gen = { ...base, seed };
    activeGen = gen;
    const sig = genSig(gen);
    const rec = seenKeysByGen.get(sig);
    const exclKeys = new Set([...(daycutReadGlobalSeen(sig)), ...(optsDeal.reroll && rec ? rec.keys : [])]);
    const exclTitles = optsDeal.reroll && rec ? [...rec.titles] : [];
    const want = Math.max(8, state.targetCount);
    const mt = daycutIsVisualMedia(gen.kind) ? gen.kind : "song";
    const mtName = mt === "tv" ? "TV" : mt === "movie" ? "Movies" : "Games";

    const filterUnseenThenFill = list => {
      const n = (Array.isArray(list) ? list : []).map((t, i) => daycutNormalizeTrack(t, i));
      const fresh = [], seen = [], used = new Set();
      for(const tr of n){
        if(!tr.title || used.has(tr.key)) continue;
        used.add(tr.key);
        if(exclKeys.has(tr.key)) seen.push(tr);
        else fresh.push(tr);
      }
      const picked = fresh.length >= want ? fresh : [...fresh, ...shuffleForDeal(seen, seed + 1)];
      if(!picked.length) return [];
      const head = shuffleForDeal(picked.slice(0, want), seed + 7);
      return [...head, ...picked.slice(want)];
    };

    if(daycutIsVisualMedia(mt)){
      let dMode = gen.mode, dVal = gen.value || gen.query || "", lbl = gen.label || mtName;
      if(gen.mode === "chip"){
        const spec = DAYCUT_CHIP_DISCOVER_MAP[gen.chipId];
        if(spec){ dMode = spec.mode; dVal = spec.value; lbl = spec.label; }
      }else if(gen.mode === "year"){
        dMode = "year"; dVal = String(gen.year || state.year);
        lbl = `${mtName} of ${dVal}`;
      }
      const packName = gen.pack || (gen.mode === "year" ? "chrono" : mt);
      state.pack = packName;
      state.mediaType = mt;
      if(gen.mode === "year") state.year = Number(dVal) || state.year;
      loadingPack = true; renderAll();
      const myReq = ++reqGen;
      const disc = await daycutDiscoverMedia(mt, dMode, dVal, {
        seed,
        count:want,
        excludeTitles:exclTitles,
        sourceLabel:lbl
      });
      if(closed || myReq !== reqGen) return;
      loadingPack = false;

      let pool = disc.tracks || [];
      if(dMode === "topic" && pool.length < want){
        const alt = mt === "tv"
          ? await daycutSearchTvShows(dVal)
          : (mt === "movie" ? await daycutSearchMovieThemes(dVal) : await daycutSearchVideoGames(dVal));
        if(closed || myReq !== reqGen) return;
        const usedT = new Set(pool.map(x => daycutCanonKey(x.title)));
        for(const t of alt){
          if(!usedT.has(daycutCanonKey(t.title))){ usedT.add(daycutCanonKey(t.title)); pool.push(t); }
        }
      }
      if(pool.length < Math.min(4, want)){
        const curPool = daycutCatalogForMedia(mt);
        const chipHeat = gen.mode === "chip" ? daycutHeatsForMedia(mt).find(x => x.id === gen.chipId) : null;
        const yNum = gen.mode === "year" ? (Number(dVal) || state.year) : 0;
        const ranked = yNum
          ? [...curPool].sort((a, b) => Math.abs((parseInt(a.year, 10) || 0) - yNum) - Math.abs((parseInt(b.year, 10) || 0) - yNum))
          : (chipHeat ? daycutDealCuratedTracks(mt, chipHeat, want, { seed, sig, localSeenKeys:rec?.keys }) : shuffleForDeal(curPool, seed));
        pool = dMode === "topic" ? daycutBackfillSearchPool(pool, mt) : filterUnseenThenFill(pool.length ? [...pool, ...ranked] : ranked);
      }
      loadHeatTracks(pool, lbl, { pack:packName, mediaType:mt, year:gen.year, keepSaved:!!optsDeal.keepSaved, gen });
      return;
    }

    // Songs dynamic modes: chip, year, artist, atlas, gauntlet
    state.mediaType = "song";
    const packName = gen.pack || (gen.mode === "year" ? "chrono" : (gen.mode === "chip" ? "starter" : gen.mode));
    state.pack = packName;
    if(gen.mode === "year" && gen.year) state.year = Number(gen.year) || state.year;

    const cachedPool = lastPoolBySig.get(sig);
    if(optsDeal.reroll && Array.isArray(cachedPool) && cachedPool.length){
      const dealtCached = dealPoolUnseen(cachedPool, sig, want, seed);
      if(dealtCached.length >= 2){
        loadHeatTracks(dealtCached, gen.label || state.label, { pack:packName, mediaType:"song", year:gen.year, gen });
        return;
      }
    }

    if(gen.mode === "gauntlet" && !optsDeal.forceFetch){
      if(playlistId && (playlistId.startsWith("locpl:") || playlistId === "__favs__" || playlistId.startsWith("__crate__:") || playlistId === "__local__")){
        await fetchGauntletHeat(playlistId);
        return;
      }
      if(hasLocal() && loc.q.length >= 2 && (!hasSpotify() || playlistId === "__local__")){
        const locList = loc.q.map((t, i) => songlessNormalizeLocalTrack(t, i));
        lastPoolBySig.set(sig, locList);
        loadHeatTracks(dealPoolUnseen(locList, sig, want, seed), "Local Queue Gauntlet", { pack:"gauntlet", mediaType:"song", gen });
        return;
      }
    }

    loadingPack = true; renderAll();
    const myReq = ++reqGen;
    const spec = gen.mode === "chip" ? (DAYCUT_CHIP_DISCOVER_MAP[gen.chipId] || {}) : {};
    const qList = gen.mode === "year"
      ? [`${gen.year} billboard hits`, `${gen.year} top hits`, `${gen.year} pop rock hip hop`]
      : gen.mode === "artist"
        ? [gen.artist || artistQuery || "Kendrick Lamar"]
        : gen.mode === "atlas"
          ? [`${gen.value || atlasGenre || "Hip-Hop"} hits`, `best ${gen.value || atlasGenre || "Hip-Hop"}`]
          : (spec.queries || [`${gen.label || "hits"}`]);
    const dyn = await daycutFetchDynamicSongs({
      year:gen.mode === "year" ? gen.year : 0,
      minY:spec.minY || 0,
      maxY:spec.maxY || 0,
      spotifyQ:gen.mode === "artist" ? `artist:"${gen.artist || artistQuery}"` : (gen.mode === "atlas" ? `genre:"${gen.value || atlasGenre}"` : (spec.spotifyQ || "")),
      queryList:qList,
      targetCount:want,
      excludeKeys:exclKeys,
      dealSeed:seed,
      deep:!!(gen.deep || state.deep),
      hasSpotify:hasSpotify(),
      sourceLabel:gen.label || state.label
    });
    if(closed || myReq !== reqGen) return;
    loadingPack = false;

    let finalList = dyn.tracks || [];
    if(finalList.length > want) lastPoolBySig.set(sig, finalList);
    if(finalList.length < 4){
      const chipHeat = gen.mode === "chip" ? DAYCUT_STARTER_HEATS.find(h => h.id === gen.chipId) : null;
      if(chipHeat){
        finalList = filterUnseenThenFill([...finalList, ...daycutDealCuratedTracks("song", chipHeat, want, { seed, sig, localSeenKeys:rec?.keys })]);
      }else{
        const localAlt = hasLocal() ? loc.q.map((t, i) => songlessNormalizeLocalTrack(t, i)) : [];
        const fallback = [...localAlt, ...DAYCUT_STARTER_HEATS.flatMap(h => h.tracks)];
        finalList = filterUnseenThenFill([...finalList, ...shuffleForDeal(fallback, seed)]);
      }
    }else{
      finalList = filterUnseenThenFill(finalList);
    }
    const lbl = gen.mode === "year" ? `Best of ${gen.year}` : (gen.label || spec.label || "Dynamic Mix");
    loadHeatTracks(finalList, lbl, { pack:packName, mediaType:"song", year:gen.year, keepSaved:!!optsDeal.keepSaved, gen });
  };

  const fetchChronoHeat = async (targetYear, keepSaved = false, mediaOverride = null) => {
    const mt = daycutIsVisualMedia(mediaOverride)
      ? mediaOverride
      : (mediaOverride === "song" ? "song" : (daycutIsVisualMedia(state.mediaType) ? state.mediaType : "song"));
    const minY = mt === "song" || mt === "movie" ? Math.max(loY, 1970) : Math.max(loY, 1980);
    const y = Math.round(clampNum(targetYear, minY, hiY, state.year));
    state.year = y;
    state.mediaType = mt;
    state.pack = "chrono";
    const mtName = mt === "tv" ? "TV" : mt === "movie" ? "Movies" : "Games";
    if(daycutIsVisualMedia(mt)){
      const g = { kind:mt, mode:"year", year:y, pack:"chrono", label:`${mtName} of ${y}`, seed:0 };
      const sameSig = genSig(g) === genSig(activeGen);
      await dealFreshBoard(sameSig ? activeGen : g, { reroll:sameSig, keepSaved });
      return;
    }
    const g = { kind:"song", mode:"year", year:y, deep:!!state.deep, pack:"chrono", label:`Best of ${y}`, seed:0 };
    const sameSig = genSig(g) === genSig(activeGen);
    await dealFreshBoard(sameSig ? activeGen : g, { reroll:sameSig, keepSaved });
  };

  const fetchArtistHeat = async (qName, qId = "") => {
    const query = String(qName || "").trim();
    if(hasSpotify() && typeof api === "function" && (qId || query)){
      loadingPack = true; renderSubBar(); paintAudition();
      const myReq = ++reqGen;
      try{
        let id = qId, name = query;
        if(!id && query){
          const sr = await api("/search?type=artist&limit=5&q=" + encodeURIComponent(query));
          if(closed || myReq !== reqGen) return;
          const items = sr?.artists?.items || [];
          artistResults = items.map(a => ({ id:a.id, name:a.name }));
          if(items[0]){ id = items[0].id; name = items[0].name; }
        }
        let tracks = [];
        if(id){
          const top = await api(`/artists/${encodeURIComponent(id)}/top-tracks?market=from_token`).catch(() => null);
          if(Array.isArray(top?.tracks)) tracks.push(...top.tracks);
        }
        if(tracks.length < state.targetCount && name){
          const more = await api("/search?type=track&limit=15&q=" + encodeURIComponent(`artist:"${name}"`)).catch(() => null);
          if(Array.isArray(more?.tracks?.items)) tracks.push(...more.tracks.items);
        }
        if(closed || myReq !== reqGen) return;
        loadingPack = false;
        if(tracks.length >= 2){
          artistQuery = name; artistId = id;
          const norm = tracks.map(t => songlessNormalizeSpotifyTrack(t, "Artist: " + name)).filter(Boolean);
          const g = { kind:"song", mode:"artist", artist:name, artistId:id, pack:"artist", label:name, seed:0 };
          lastPoolBySig.set(genSig(g), norm);
          loadHeatTracks(norm, name, { pack:"artist", gen:g });
          return;
        }
      }catch(e){
        loadingPack = false;
        setWarn("Artist search note: " + String(e?.message || e));
      }
    }
    const offList = hasLocal() ? loc.q.map((t, i) => songlessNormalizeLocalTrack(t, i)) : DAYCUT_STARTER_HEATS.flatMap(h => h.tracks);
    const key = query.toLowerCase();
    const filtered = key ? offList.filter(t => String(t.artist || "").toLowerCase().includes(key)) : [];
    let picked = filtered;
    if(key && picked.length < state.targetCount){
      loadingPack = true; renderSubBar(); paintAudition();
      const myReq = ++reqGen;
      const liveArt = await daycutSearchItunes(query, {
        limit:35,
        sourceLabel:query,
        filterFn:item => String(item.artistName || "").toLowerCase().includes(key.split(/[,&]/)[0].trim())
      });
      if(closed || myReq !== reqGen) return;
      picked = [...filtered, ...liveArt];
    }
    loadingPack = false;
    if(picked.length >= 2){
      artistQuery = query;
      const g = { kind:"song", mode:"artist", artist:query, pack:"artist", label:query || "Featured Artists", seed:0 };
      lastPoolBySig.set(genSig(g), picked);
      loadHeatTracks(picked, g.label, { pack:"artist", gen:g });
      return;
    }
    const gMix = { kind:"song", mode:"artist", artist:query, pack:"artist", label:query ? `${query} (Mix)` : "Featured Artists", seed:0 };
    loadHeatTracks(offList, gMix.label, { pack:"artist", gen:gMix });
  };

  const fetchAtlasHeat = async genreName => {
    const gName = genreName === "__random__" && Array.isArray(GENRES) && GENRES.length
      ? GENRES[Math.floor(Math.random() * GENRES.length)].n
      : (genreName || "Hip-Hop");
    atlasGenre = gName;
    const g = { kind:"song", mode:"atlas", value:gName, pack:"atlas", label:gName, seed:0 };
    if(hasSpotify() && typeof genreTracks === "function"){
      loadingPack = true; renderSubBar(); paintAudition();
      const myReq = ++reqGen;
      try{
        const raw = await genreTracks(gName, Math.max(16, state.targetCount * 2));
        if(closed || myReq !== reqGen) return;
        loadingPack = false;
        if(Array.isArray(raw) && raw.length >= 2){
          const norm = raw.map(t => songlessNormalizeSpotifyTrack(t, "Atlas: " + gName)).filter(Boolean);
          lastPoolBySig.set(genSig(g), norm);
          loadHeatTracks(norm, gName, { pack:"atlas", gen:g });
          return;
        }
      }catch(e){ loadingPack = false; setWarn("Atlas note: " + String(e?.message || e)); }
    }
    loadingPack = true; renderSubBar(); paintAudition();
    const myReq = ++reqGen;
    const liveGenre = await daycutSearchItunes(`${gName} hits`, { limit:35, sourceLabel:gName });
    if(closed || myReq !== reqGen) return;
    loadingPack = false;
    const list = liveGenre.length >= 4 ? liveGenre : DAYCUT_STARTER_HEATS[6].tracks;
    lastPoolBySig.set(genSig(g), list);
    loadHeatTracks(list, gName, { pack:"atlas", gen:g });
  };

  const normalizePlaylistEntries = (entries, srcLabel) => {
    const q = typeof loc === "object" && Array.isArray(loc.q) ? loc.q : [];
    const byKey = new Map();
    q.forEach((lt, idx) => {
      const k = typeof locPlaylistTrackKey === "function" ? locPlaylistTrackKey(lt) : String(lt?.uri || lt?.key || lt?.name || idx);
      if(k) byKey.set(k, { lt, idx });
    });
    return (Array.isArray(entries) ? entries : []).map((t, i) => {
      if(!t || typeof t !== "object") return null;
      const uri = String(t.uri || "");
      if(uri.startsWith("spotify:track:")){
        return daycutNormalizeTrack({ ...t, kind:"spotify", sourceLabel:srcLabel }, i);
      }
      const k = typeof locPlaylistTrackKey === "function" ? locPlaylistTrackKey(t) : String(t.key || uri || t.name || "");
      const m = k ? byKey.get(k) : null;
      if(m && typeof songlessNormalizeLocalTrack === "function"){
        return daycutNormalizeTrack({ ...songlessNormalizeLocalTrack(m.lt, m.idx), sourceLabel:srcLabel }, i);
      }
      return daycutNormalizeTrack({ ...t, title:t.title || t.name || "", artist:t.artist || t.artists || "", sourceLabel:srcLabel }, i);
    }).filter(Boolean);
  };

  const ensureSpotifyPlaylists = async () => {
    if(!hasSpotify() || typeof api !== "function" || playlistsLoaded) return;
    playlistsLoaded = true;
    try{
      const pls = await api("/me/playlists?limit=30").catch(() => null);
      userPlaylists = Array.isArray(pls?.items) ? pls.items : [];
      if(!closed && state.pack === "gauntlet") renderSubBar();
    }catch(e){
      if(typeof console === "object" && console?.warn) console.warn("daycut ensureSpotifyPlaylists:", e);
    }
  };

  const defaultPlaylistSelection = () => {
    if(hasSpotify()) return "__liked__";
    const locPls = typeof locPlaylistsGet === "function" ? locPlaylistsGet() : [];
    const multi = locPls.find(p => Array.isArray(p?.tracks) && p.tracks.length >= 2);
    if(multi) return "locpl:" + multi.id;
    const favs = typeof locFavsGet === "function" ? Object.values(locFavsGet() || {}) : [];
    if(favs.length >= 2) return "__favs__";
    if(hasLocal() && loc.q.length >= 2) return "__local__";
    return "__crate__:" + (DAYCUT_STARTER_HEATS[2]?.id || "hits00s");
  };

  const fetchGauntletHeat = async plId => {
    let targetId = plId || playlistId;
    if(!targetId || (targetId === "__liked__" && !hasSpotify())){
      targetId = defaultPlaylistSelection();
    }
    playlistId = targetId;
    const want = Math.max(8, state.targetCount);
    const dealPool = (list, label, val) => {
      const seed = ++daycutGlobalSeed;
      const g = { kind:"song", mode:"gauntlet", value:val, pack:"gauntlet", label, seed };
      lastPoolBySig.set(genSig(g), list);
      const dealt = dealPoolUnseen(list, genSig(g), want, seed);
      loadHeatTracks(dealt, label, { pack:"gauntlet", mediaType:"song", gen:g });
    };

    if(targetId.startsWith("locpl:")){
      const rawId = targetId.slice(6);
      const pls = typeof locPlaylistsGet === "function" ? locPlaylistsGet() : [];
      const pl = pls.find(p => p && p.id === rawId);
      if(pl){
        playlistLabel = pl.name || "Local Playlist";
        let list = normalizePlaylistEntries(pl.tracks, playlistLabel);
        if(list.length < 2){
          setWarn(`"${playlistLabel}" needs at least 2 tracks — topped up with Crate Mix.`);
          list = [...list, ...daycutDealCuratedTracks("song", DAYCUT_STARTER_HEATS[0], want)];
        }
        dealPool(list, playlistLabel, targetId);
        return;
      }
    }

    if(targetId === "__favs__"){
      const favObj = typeof locFavsGet === "function" ? (locFavsGet() || {}) : {};
      let list = normalizePlaylistEntries(Object.values(favObj), "Favorites");
      playlistLabel = "Favorites";
      if(list.length < 2){
        setWarn("Star at least 2 favorite songs to deal Favorites-only — topped up with Crate Mix.");
        list = [...list, ...daycutDealCuratedTracks("song", DAYCUT_STARTER_HEATS[0], want)];
      }
      dealPool(list, playlistLabel, "__favs__");
      return;
    }

    if(targetId.startsWith("__crate__:")){
      const cid = targetId.slice(10);
      const crate = DAYCUT_STARTER_HEATS.find(h => h.id === cid) || DAYCUT_STARTER_HEATS[2] || DAYCUT_STARTER_HEATS[0];
      playlistLabel = crate.label;
      const list = daycutDealCuratedTracks("song", crate, want, { seed:++daycutGlobalSeed, sig:daycutGenSig({ kind:"song", mode:"gauntlet", value:targetId }), pack:"gauntlet" });
      dealPool(list, crate.label, targetId);
      return;
    }

    if(hasSpotify() && typeof api === "function" && targetId !== "__local__"){
      loadingPack = true; renderSubBar(); paintAudition();
      const myReq = ++reqGen;
      try{
        if(!playlistsLoaded){
          const pls = await api("/me/playlists?limit=30").catch(() => null);
          userPlaylists = Array.isArray(pls?.items) ? pls.items : [];
          playlistsLoaded = true;
        }
        let items = [];
        if(playlistId === "__liked__"){
          const lk = await api("/me/tracks?limit=50");
          items = (lk?.items || []).map(x => songlessNormalizeSpotifyTrack(x?.track || x, "Liked Songs"));
          playlistLabel = "Liked Songs";
        }else{
          const plObj = userPlaylists.find(p => p.id === playlistId);
          playlistLabel = plObj?.name || "Playlist";
          const trs = await api(`/playlists/${encodeURIComponent(playlistId)}/tracks?limit=50`);
          items = (trs?.items || []).map(x => songlessNormalizeSpotifyTrack(x?.track || x?.item || x, playlistLabel));
        }
        if(closed || myReq !== reqGen) return;
        loadingPack = false;
        const clean = items.filter(Boolean);
        if(clean.length >= 2){
          dealPool(clean, playlistLabel, playlistId);
          return;
        }
      }catch(e){ loadingPack = false; setWarn("Playlist note: " + String(e?.message || e)); }
    }
    loadingPack = false;
    if(hasLocal()){
      const locList = loc.q.map((t, i) => songlessNormalizeLocalTrack(t, i));
      dealPool(locList, "Local Queue", "__local__");
      return;
    }
    const crate = DAYCUT_STARTER_HEATS[2] || DAYCUT_STARTER_HEATS[0];
    dealPool(crate.tracks, crate.label + " Crate", "offline");
  };

  const fetchMediaTopicHeat = async (mt, qName) => {
    const query = String(qName || "").trim();
    if(mt === "tv") tvQuery = query;
    else if(mt === "movie") movieQuery = query;
    else gameQuery = query;
    if(!query){
      const heats = daycutHeatsForMedia(mt);
      const h = heats[starterIdx % heats.length];
      loadHeatTracks(h.tracks, h.label, { pack:mt, mediaType:mt, gen:{ kind:mt, mode:"chip", chipId:h.id, label:h.label, pack:mt, seed:0 } });
      return;
    }
    const prefix = mt === "tv" ? "TV" : mt === "movie" ? "Movies" : "Games";
    const g = { kind:mt, mode:"topic", value:query, query, pack:mt, label:`${prefix}: ${query}`, seed:0 };
    const sameSig = genSig(g) === genSig(activeGen);
    await dealFreshBoard(sameSig ? activeGen : g, { reroll:sameSig });
  };
  const fetchTvHeat = qName => fetchMediaTopicHeat("tv", qName);
  const fetchMovieHeat = qName => fetchMediaTopicHeat("movie", qName);
  const fetchGameHeat = qName => fetchMediaTopicHeat("game", qName);

  const dcMakeFavBtn = (track, cls = "dc_fav_btn") => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = cls;
    b.setAttribute("data-fav-sync", "1");
    const sync = () => {
      const songTarget = daycutThemeSongObj(track);
      const on = typeof isTrackFavorited === "function" && isTrackFavorited(songTarget);
      b.classList.toggle("on", !!on);
      b.textContent = on ? "♥" : "♡";
      b.title = on ? "Remove from Favorites" : "Save Theme to Favorites";
      b.setAttribute("aria-label", `${b.title}: ${songTarget.title}`);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    };
    b._syncFav = sync;
    sync();
    b.onclick = async e => {
      e.stopPropagation();
      if(hasSpotify()) await daycutResolveSpotifyTheme(track);
      const tgt = daycutThemeSongObj(track);
      if(typeof toggleTrackFavorite === "function") toggleTrackFavorite(tgt);
      else sync();
    };
    return b;
  };
  const dcMakeAddPlBtn = track => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "dc_pl_btn";
    b.textContent = "＋";
    b.title = daycutIsVisualMedia(track.mediaType) ? "Add Theme to Playlist" : "Add to Playlist";
    b.setAttribute("aria-label", `Add ${track.themeTitle || track.title} to playlist`);
    b.onclick = async e => {
      e.stopPropagation();
      if(hasSpotify()) await daycutResolveSpotifyTheme(track);
      if(typeof openAddToPlaylistPopover === "function") openAddToPlaylistPopover(daycutThemeSongObj(track));
    };
    return b;
  };

  const handleCut = (cardIdx, actorName = "") => {
    const res = daycutApplyCut(state, cardIdx, actorName);
    if(!res.ok) return;
    activeVoterIdx = 0;
    if(playingIdx === cardIdx) stopAudio(true);
    partyTone(48, 0, .09, "triangle", .05);
    partyTone(41, .06, .12, "triangle", .04);
    if(state.savedTrack){
      daycutVaultRecord(state);
      [60, 64, 67, 72].forEach((m, i) => partyTone(m, i * .06, .14, "triangle", .05));
    }
    persistRun();
    if(typeof twitchShow === "object" && twitchShow) twitchShow.setRound("dc:" + state.id + ":" + state.history.length, true);
    renderAll();
  };

  const dealVaultHeat = kind => {
    const isRunners = kind === "runners";
    const { tracks, total } = daycutVaultDeal(kind, state.targetCount);
    if(tracks.length < 2){
      setWarn(isRunners
        ? `Second Chance needs at least 2 runners-up banked (${total} so far). Finish 1 heat to collect its #2–#4 runners-up!`
        : `Hall of Champions needs at least 2 #1 winners banked (${total} so far). Finish 2 heats to pit your #1s head-to-head!`);
      return false;
    }
    stopAudio(true);
    const nextMedia = tracks.every(t => daycutIsVisualMedia(t.mediaType)) ? tracks[0].mediaType : "song";
    const lbl = isRunners ? `Second Chance · Top Runners-Up (${tracks.length})` : `Hall of Champions · Best of the Best (${tracks.length})`;
    const next = daycutCreateHeat({
      pack:kind,
      mediaType:nextMedia,
      mode:state.mode,
      voteMode:state.voteMode,
      fastMode:state.fastMode,
      chorusJump:state.chorusJump,
      targetCount:Math.min(state.targetCount, tracks.length),
      players:state.players,
      tracks,
      label:lbl,
      savedTracks:state.savedTracks
    });
    Object.assign(state, next);
    activeGen = { kind:nextMedia, mode:"vault", pack:kind, label:lbl, seed:++daycutGlobalSeed };
    playingIdx = -1; activeVoterIdx = 0; dealEpoch++;
    setWarn("");
    if($("#dc_deck_drawer")) $("#dc_deck_drawer").hidden = true;
    persistRun();
    renderAll();
    return true;
  };

  const startDeathmatch = contenders => {
    const dm = daycutCreateDeathmatch(contenders, state.mode);
    if(!dm){ setWarn("Need at least 2 tracks for a Deathmatch."); return; }
    stopAudio(true);
    playingIdx = -1; playingDmSide = "";
    state.deathmatch = dm;
    state.status = "deathmatch";
    state.votes = {};
    state.revealedVotes = false;
    persistRun();
    [55, 60, 64, 67].forEach((m, i) => partyTone(m, i * .05, .12, "sawtooth", .045));
    renderAll();
  };

  const startTour = () => {
    if(autoActive){ stopAudio(true); return; }
    const active = daycutActiveTracks(state);
    if(!active.length) return;
    autoActive = true;
    let pos = 0;
    const step = () => {
      if(closed || !autoActive) return;
      const curList = daycutActiveTracks(state);
      if(!curList.length){ autoActive = false; paintAudition(); return; }
      const item = curList[pos % curList.length];
      pos++;
      playTrack(item.track, { cardIdx:item.index });
      autoTimer = setTimeout(step, state.fastMode ? 4500 : 6500);
    };
    step();
  };

  const renderResumeBar = () => {
    const rb = $("#dc_resume_bar"); if(!rb) return;
    if(!pendingResume || pendingResume.dismissed || pendingResume.id === state.id){
      rb.hidden = true; rb.textContent = ""; return;
    }
    const remCount = Array.isArray(pendingResume.cards) ? pendingResume.cards.filter(c => !c.eliminated).length : 0;
    rb.hidden = false;
    rb.innerHTML = `<span>Resume saved DayCut! run (<b></b> · ${remCount} left)?</span>
      <span class="dc_res_acts">
        <button type="button" id="dc_res_go" class="on">Resume Run</button>
        <button type="button" id="dc_res_no">Dismiss</button>
      </span>`;
    rb.querySelector("b").textContent = String(pendingResume.label || "Last Heat");
    $("#dc_res_go").onclick = () => {
      Object.assign(state, pendingResume);
      state.votes = {};
      state.revealedVotes = false;
      pendingResume.dismissed = true;
      renderAll();
    };
    $("#dc_res_no").onclick = () => {
      pendingResume.dismissed = true;
      renderResumeBar();
    };
  };

  const dealHeatSync = (mt, pk, h, idx, metaExtra = {}) => {
    starterIdx = idx;
    daycutLastHeatIdx[mt] = idx;
    const seed = ++daycutGlobalSeed;
    const gen = { kind:mt, mode:"chip", chipId:h.id, label:h.label, pack:pk, seed };
    const sig = genSig(gen);
    const dealt = daycutDealCuratedTracks(mt, h, state.targetCount, {
      seed, sig, pack:pk, localSeenKeys:seenKeysByGen.get(sig)?.keys
    });
    loadHeatTracks(dealt, h.label, { pack:pk, mediaType:mt, gen, ...metaExtra });
  };

  const switchMediaTab = mt => {
    const dd = $("#dc_deck_drawer"), dt = $("#dc_deck_tog");
    if(dd) dd.hidden = true;
    if(dt){ dt.classList.remove("on"); dt.setAttribute?.("aria-expanded", "false"); }
    const heats = daycutHeatsForMedia(mt);
    const prev = daycutLastHeatIdx[mt];
    const nextIdx = prev >= 0 ? (prev + 1) % heats.length : 0;
    const pk = daycutIsVisualMedia(mt) ? mt : "starter";
    dealHeatSync(mt, pk, heats[nextIdx], nextIdx);
  };

  const activateHeatChip = (mt, pk, h, idx) => {
    const dd = $("#dc_deck_drawer"), dt = $("#dc_deck_tog");
    if(dd) dd.hidden = true;
    if(dt){ dt.classList.remove("on"); dt.setAttribute?.("aria-expanded", "false"); }
    if(state.pack === pk && state.label === h.label){
      dealFreshBoard(activeGen, { reroll:true });
      return;
    }
    dealHeatSync(mt, pk, h, idx);
  };

  const renderQuickCats = () => {
    const qc = $("#dc_quick_cats"); if(!qc) return;
    if(state.status === "results" || state.status === "deathmatch"){
      qc.hidden = true; qc.textContent = ""; return;
    }
    qc.hidden = false;
    qc.textContent = "";

    const seg = document.createElement("div");
    seg.className = "dc_media_seg";
    seg.setAttribute("role", "group");
    seg.setAttribute("aria-label", "Category type");
    const activeMt = daycutIsVisualMedia(state.mediaType) ? state.mediaType : "song";
    DAYCUT_MEDIA_TABS.forEach(tab => {
      const tb = document.createElement("button");
      tb.type = "button";
      tb.textContent = tab.label;
      tb.dataset.dcMedia = tab.id;
      tb.classList.toggle("on", activeMt === tab.id);
      tb.onclick = () => switchMediaTab(tab.id);
      seg.appendChild(tb);
    });
    qc.appendChild(seg);

    const heats = daycutHeatsForMedia(activeMt);
    const activePack = daycutIsVisualMedia(activeMt) ? activeMt : "starter";
    heats.forEach((h, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = h.short || h.label;
      b.title = h.label;
      b.classList.toggle("on", state.pack === activePack && state.label === h.label);
      b.onclick = () => activateHeatChip(activeMt, activePack, h, i);
      qc.appendChild(b);
    });
    for(const ex of (DAYCUT_EXTRA_GENRE_CHIPS[activeMt] || [])){
      const eb = document.createElement("button");
      eb.type = "button";
      eb.textContent = ex.short;
      eb.title = ex.label;
      eb.classList.toggle("on", state.label === ex.label);
      eb.onclick = () => {
        const dd = $("#dc_deck_drawer"), dt = $("#dc_deck_tog");
        if(dd) dd.hidden = true;
        if(dt){ dt.classList.remove("on"); dt.setAttribute?.("aria-expanded", "false"); }
        const g = { kind:activeMt, mode:ex.mode, value:ex.value, pack:activePack, label:ex.label, seed:0 };
        const same = genSig(g) === genSig(activeGen);
        dealFreshBoard(same ? activeGen : g, { reroll:same });
      };
      qc.appendChild(eb);
    }

    const openDrawerPack = pk => {
      state.pack = pk;
      const dd = $("#dc_deck_drawer"), od = $("#dc_opts_drawer");
      if(dd){ dd.hidden = false; if(dd.dataset) dd.dataset.compact = "1"; }
      if(od) od.hidden = true;
      $("#dc_deck_tog")?.classList?.add?.("on");
      $("#dc_opts_tog")?.classList?.remove?.("on");
      renderTopPills(); renderSubBar();
      const inp = dd?.querySelector?.("input.dc_in");
      if(inp) setTimeout(() => inp.focus(), 10);
    };
    if(activeMt === "tv"){
      const sTv = document.createElement("button");
      sTv.type = "button"; sTv.className = "dc_util_chip"; sTv.textContent = "Search…"; sTv.title = "Search any TV show…";
      sTv.onclick = () => openDrawerPack("tv");
      qc.appendChild(sTv);
    }else if(activeMt === "movie"){
      const sMv = document.createElement("button");
      sMv.type = "button"; sMv.className = "dc_util_chip"; sMv.textContent = "Search…"; sMv.title = "Search any movie & poster…";
      sMv.onclick = () => openDrawerPack("movie");
      qc.appendChild(sMv);
    }else if(activeMt === "game"){
      const sGm = document.createElement("button");
      sGm.type = "button"; sGm.className = "dc_util_chip"; sGm.textContent = "Search…"; sGm.title = "Search any video game…";
      sGm.onclick = () => openDrawerPack("game");
      qc.appendChild(sGm);
    }else{
      const plShortcut = document.createElement("button");
      plShortcut.id = "dc_pl_chip";
      plShortcut.type = "button"; plShortcut.className = "dc_util_chip"; plShortcut.textContent = "Playlists…";
      plShortcut.classList.toggle("on", state.pack === "gauntlet");
      plShortcut.onclick = () => { ensureSpotifyPlaylists(); openDrawerPack("gauntlet"); };
      qc.appendChild(plShortcut);

      const artShortcut = document.createElement("button");
      artShortcut.type = "button"; artShortcut.className = "dc_util_chip"; artShortcut.textContent = "By Artist…";
      artShortcut.classList.toggle("on", state.pack === "artist");
      artShortcut.onclick = () => openDrawerPack("artist");
      qc.appendChild(artShortcut);
    }
    const yrShortcut = document.createElement("button");
    yrShortcut.type = "button"; yrShortcut.className = "dc_util_chip"; yrShortcut.textContent = "Year Crawl…";
    yrShortcut.classList.toggle("on", state.pack === "chrono");
    yrShortcut.onclick = () => openDrawerPack("chrono");
    qc.appendChild(yrShortcut);
  };

  const renderTopPills = () => {
    const pkEl = $("#dc_packs"), mdEl = $("#dc_modes");
    if(pkEl){
      pkEl.textContent = "";
      const vSnap = daycutVaultLoad();
      for(const p of DAYCUT_PACKS){
        const b = document.createElement("button");
        b.type = "button";
        const baseLbl = isPhone ? p.short : p.label;
        b.textContent = p.id === "champions"
          ? `${baseLbl} (${vSnap.champions.length})`
          : p.id === "runners"
            ? `${baseLbl} (${vSnap.runners.length})`
            : baseLbl;
        b.classList.toggle("on", state.pack === p.id);
        b.onclick = () => {
          if(p.id === "champions" || p.id === "runners"){ dealVaultHeat(p.id); return; }
          state.pack = p.id;
          if(p.id === "tv") switchMediaTab("tv");
          else if(p.id === "movie") switchMediaTab("movie");
          else if(p.id === "game") switchMediaTab("game");
          else if(p.id === "chrono") fetchChronoHeat(state.year, false, state.mediaType || "song");
          else if(p.id === "artist"){
            state.mediaType = "song";
            const fallbackA = artistQuery || songlessCollectOfflineArtists(hasLocal() ? loc.q : [], DAYCUT_STARTER_HEATS[0].tracks)[0]?.name || "Kendrick Lamar";
            fetchArtistHeat(fallbackA, artistId);
          }else if(p.id === "atlas"){ state.mediaType = "song"; fetchAtlasHeat(atlasGenre); }
          else if(p.id === "gauntlet"){ state.mediaType = "song"; fetchGauntletHeat(playlistId); }
          else{
            state.mediaType = "song";
            const h = DAYCUT_STARTER_HEATS[starterIdx % DAYCUT_STARTER_HEATS.length];
            dealHeatSync("song", "starter", h, starterIdx % DAYCUT_STARTER_HEATS.length);
          }
          renderAll();
        };
        pkEl.appendChild(b);
      }
    }
    if(mdEl){
      mdEl.textContent = "";
      for(const m of DAYCUT_MODES){
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = isPhone ? m.short : m.label;
        b.classList.toggle("on", state.mode === m.id);
        b.onclick = () => {
          state.mode = m.id;
          state.votes = {};
          state.revealedVotes = false;
          voteLive = false;
          activeVoterIdx = 0;
          if(m.id === "vote" && !hostOn && $("#dc_host")) $("#dc_host").click();
          persistRun();
          renderAll();
        };
        mdEl.appendChild(b);
      }
    }
  };

  const renderSubBar = () => {
    const sub = $("#dc_sub"); if(!sub) return;
    sub.textContent = "";
    if(daycutIsVisualMedia(state.pack)){
      const mt = state.pack;
      const wrap = document.createElement("div"); wrap.className = "dc_sub_row";
      const inp = document.createElement("input"); inp.type = "text"; inp.className = "dc_in";
      inp.placeholder = mt === "tv" ? "Search any TV show…" : mt === "movie" ? "Search any movie & poster…" : "Search any video game…";
      inp.value = mt === "tv" ? tvQuery : mt === "movie" ? movieQuery : gameQuery;
      const go = document.createElement("button"); go.type = "button"; go.className = "on";
      go.textContent = mt === "tv" ? "Load Shows" : mt === "movie" ? "Load Movies" : "Load Games";
      go.onclick = () => {
        const qv = inp.value.trim();
        if(mt === "tv") fetchTvHeat(qv);
        else if(mt === "movie") fetchMovieHeat(qv);
        else fetchGameHeat(qv);
      };
      inp.onkeydown = e => { if(e.key === "Enter"){ e.preventDefault(); go.click(); } };
      wrap.append(inp, go);
      daycutHeatsForMedia(mt).forEach((h, i) => {
        const b = document.createElement("button"); b.type = "button"; b.textContent = h.label;
        b.classList.toggle("on", state.label === h.label);
        b.onclick = () => activateHeatChip(mt, mt, h, i);
        wrap.appendChild(b);
      });
      sub.appendChild(wrap);
      return;
    }
    if(state.pack === "chrono"){
      const curMt = daycutIsVisualMedia(state.mediaType) ? state.mediaType : "song";
      const minEraY = curMt === "tv" || curMt === "game" ? 1980 : 1970;
      const eras = songlessEras().filter(e => e.id !== "YEAR" && (e.id === "ALL" || e.hi >= minEraY));
      const wrap = document.createElement("div"); wrap.className = "dc_sub_row";
      for(const e of eras){
        const b = document.createElement("button");
        b.type = "button"; b.textContent = e.id === "ALL" ? "Mix" : e.label;
        b.classList.toggle("on", state.era === e.id);
        b.onclick = () => {
          state.era = e.id;
          const loClamped = Math.max(minEraY, e.lo);
          const y = e.id === "ALL" ? state.year : loClamped + Math.floor(Math.random() * (e.hi - loClamped + 1));
          fetchChronoHeat(y, false, curMt);
        };
        wrap.appendChild(b);
      }
      const prevY = document.createElement("button"); prevY.type = "button"; prevY.textContent = "◄ " + Math.max(minEraY, state.year - 1);
      prevY.onclick = () => fetchChronoHeat(Math.max(minEraY, state.year - 1), false, curMt);
      const yIn = document.createElement("input"); yIn.type = "number"; yIn.min = minEraY; yIn.max = hiY; yIn.value = String(state.year);
      yIn.className = "dc_year_in"; yIn.ariaLabel = "Chrono year";
      yIn.onchange = () => fetchChronoHeat(parseInt(yIn.value, 10) || state.year, false, curMt);
      const nextY = document.createElement("button"); nextY.type = "button"; nextY.textContent = Math.min(hiY, state.year + 1) + " ►";
      nextY.onclick = () => fetchChronoHeat(Math.min(hiY, state.year + 1), false, curMt);
      const randBtn = document.createElement("button"); randBtn.type = "button"; randBtn.textContent = "🎲 Surprise";
      randBtn.onclick = () => {
        const yr = minEraY + Math.floor(Math.random() * (hiY - minEraY + 1));
        fetchChronoHeat(yr, false, curMt);
      };
      wrap.append(prevY, yIn, nextY, randBtn);
      if(curMt === "song"){
        const deepBtn = document.createElement("button"); deepBtn.type = "button"; deepBtn.textContent = state.deep ? "Deep: ON" : "Deep Cuts";
        deepBtn.classList.toggle("on", state.deep);
        deepBtn.onclick = () => { state.deep = !state.deep; fetchChronoHeat(state.year, false, "song"); };
        wrap.appendChild(deepBtn);
      }
      sub.appendChild(wrap);
      return;
    }
    if(state.pack === "artist"){
      const wrap = document.createElement("div"); wrap.className = "dc_sub_row";
      const inp = document.createElement("input"); inp.type = "text"; inp.placeholder = "Any artist (e.g. Frank Ocean)..."; inp.value = artistQuery; inp.className = "dc_in";
      const go = document.createElement("button"); go.type = "button"; go.textContent = "Load Artist"; go.className = "on";
      go.onclick = () => { artistId = ""; fetchArtistHeat(inp.value.trim()); };
      inp.onkeydown = e => { if(e.key === "Enter"){ e.preventDefault(); go.click(); } };
      wrap.append(inp, go);
      const curArtist = typeof S === "object" && S.track ? String(S.track.artists || S.track.artist || "").split(",")[0].trim() : "";
      if(curArtist){
        const chip = document.createElement("button"); chip.type = "button"; chip.textContent = "Use Playing: " + curArtist;
        chip.onclick = () => { artistQuery = curArtist; artistId = ""; fetchArtistHeat(curArtist); };
        wrap.appendChild(chip);
      }
      if(hasSpotify() && artistResults.length){
        artistResults.slice(0, 3).forEach(a => {
          const b = document.createElement("button"); b.type = "button"; b.textContent = a.name;
          b.classList.toggle("on", a.name === artistQuery);
          b.onclick = () => fetchArtistHeat(a.name, a.id);
          wrap.appendChild(b);
        });
      }else{
        ["Kendrick Lamar", "Taylor Swift", "Daft Punk", "Michael Jackson", "Frank Ocean", "Radiohead"].forEach(an => {
          const b = document.createElement("button"); b.type = "button"; b.textContent = an;
          b.classList.toggle("on", an.toLowerCase() === artistQuery.toLowerCase());
          b.onclick = () => { artistQuery = an; fetchArtistHeat(an); };
          wrap.appendChild(b);
        });
      }
      sub.appendChild(wrap);
      return;
    }
    if(state.pack === "atlas"){
      const wrap = document.createElement("div"); wrap.className = "dc_sub_row";
      const sel = document.createElement("select"); sel.className = "dc_sel";
      const optR = document.createElement("option"); optR.value = "__random__"; optR.textContent = "Surprise Genre"; sel.appendChild(optR);
      if(Array.isArray(GENRES)){
        GENRES.slice(0, 80).forEach(g => {
          const op = document.createElement("option"); op.value = g.n; op.textContent = g.n;
          if(g.n === atlasGenre) op.selected = true;
          sel.appendChild(op);
        });
      }
      const go = document.createElement("button"); go.type = "button"; go.textContent = "Load Genre Heat"; go.className = "on";
      go.onclick = () => fetchAtlasHeat(sel.value);
      wrap.append(sel, go);
      sub.appendChild(wrap);
      return;
    }
    if(state.pack === "gauntlet"){
      ensureSpotifyPlaylists();
      const wrap = document.createElement("div"); wrap.className = "dc_sub_row";
      const sel = document.createElement("select"); sel.className = "dc_sel"; sel.id = "dc_pl_select";
      const addOpt = (val, text) => {
        const op = document.createElement("option");
        op.value = val; op.textContent = text;
        if(val === playlistId) op.selected = true;
        sel.appendChild(op);
      };
      const locPls = typeof locPlaylistsGet === "function" ? locPlaylistsGet() : [];
      locPls.forEach(p => {
        if(!p || !p.id) return;
        addOpt("locpl:" + p.id, `♪ ${p.name || "Local Playlist"} (${Array.isArray(p.tracks) ? p.tracks.length : 0})`);
      });
      const favCount = typeof locFavsGet === "function" ? Object.keys(locFavsGet() || {}).length : 0;
      if(favCount > 0) addOpt("__favs__", `★ Favorites (${favCount})`);
      if(hasLocal()) addOpt("__local__", `♫ Local Queue (${loc.q.length})`);
      if(hasSpotify()){
        addOpt("__liked__", "♥ Spotify Liked Songs");
        userPlaylists.forEach(p => {
          if(p?.id) addOpt(p.id, `Spotify: ${p.name || "Playlist"}`);
        });
      }
      DAYCUT_STARTER_HEATS.slice(0, 6).forEach(h => {
        addOpt("__crate__:" + h.id, `📀 Crate: ${h.label}`);
      });
      sel.onchange = () => fetchGauntletHeat(sel.value);
      const go = document.createElement("button"); go.type = "button"; go.id = "dc_pl_deal_btn"; go.textContent = "Deal Playlist"; go.className = "on";
      go.onclick = () => fetchGauntletHeat(sel.value);
      wrap.append(sel, go);
      if(typeof locPick === "function"){
        const locBtn = document.createElement("button"); locBtn.type = "button";
        locBtn.textContent = "Browse Files…";
        locBtn.onclick = () => locPick(false);
        wrap.appendChild(locBtn);
      }
      sub.appendChild(wrap);
      return;
    }
    // starter
    const wrap = document.createElement("div"); wrap.className = "dc_sub_row";
    DAYCUT_STARTER_HEATS.forEach((h, i) => {
      const b = document.createElement("button"); b.type = "button"; b.textContent = h.label;
      b.classList.toggle("on", state.label === h.label);
      b.onclick = () => dealHeatSync("song", "starter", h, i);
      wrap.appendChild(b);
    });
    const locBtn = document.createElement("button"); locBtn.type = "button";
    locBtn.textContent = hasLocal() ? `Use Local Files (${loc.q.length})` : "Browse Local Files…";
    locBtn.onclick = () => {
      if(hasLocal()) fetchGauntletHeat("__local__");
      else if(typeof locPick === "function") locPick(false);
    };
    wrap.appendChild(locBtn);
    sub.appendChild(wrap);
  };

  const renderModeBar = () => {
    const mb = $("#dc_mode_bar"); if(!mb) return;
    if(state.mode === "consensus" || state.status === "results"){ mb.hidden = true; mb.textContent = ""; return; }
    mb.hidden = false;
    mb.textContent = "";
    if(state.mode === "axe"){
      const turnPlayer = state.players[state.turnIdx % state.players.length] || "Player 1";
      const lbl = document.createElement("span"); lbl.className = "dc_turn_lbl";
      lbl.innerHTML = `Axe Holder: <b></b>`; lbl.querySelector("b").textContent = turnPlayer;
      mb.appendChild(lbl);
      const roster = document.createElement("div"); roster.className = "dc_roster";
      state.players.forEach((p, idx) => {
        if(editingPlayerIdx === idx){
          const inp = document.createElement("input"); inp.type = "text"; inp.value = p; inp.maxLength = 20; inp.className = "dc_edit_name";
          const commit = () => {
            const v = inp.value.trim().slice(0, 20);
            if(v) state.players[idx] = v;
            editingPlayerIdx = -1;
            persistRun(); renderModeBar(); syncPhone();
          };
          inp.onblur = commit;
          inp.onkeydown = e => { if(e.key === "Enter") commit(); else if(e.key === "Escape"){ editingPlayerIdx = -1; renderModeBar(); } };
          roster.appendChild(inp);
          setTimeout(() => inp.focus(), 10);
        }else{
          const chip = document.createElement("button"); chip.type = "button"; chip.className = "dc_pchip";
          chip.classList.toggle("on", idx === (state.turnIdx % state.players.length));
          chip.textContent = p; chip.title = "Click to rename player";
          chip.onclick = () => { editingPlayerIdx = idx; renderModeBar(); };
          roster.appendChild(chip);
        }
      });
      const addP = document.createElement("button"); addP.type = "button"; addP.textContent = "+Player";
      addP.disabled = state.players.length >= 6;
      addP.onclick = () => { state.players.push("Player " + (state.players.length + 1)); persistRun(); renderModeBar(); syncPhone(); };
      const remP = document.createElement("button"); remP.type = "button"; remP.textContent = "-Player";
      remP.disabled = state.players.length <= 2;
      remP.onclick = () => { state.players.pop(); state.turnIdx %= state.players.length; persistRun(); renderModeBar(); syncPhone(); };
      mb.append(roster, addP, remP);
      return;
    }
    // vote mode (1 sleek voting strip + collapsible vote settings drawer)
    const isDm = state.status === "deathmatch" && !!state.deathmatch;
    const vMap = dcVoteObj();
    const counts = isDm ? {} : daycutVoteCounts(state);
    const total = isDm
      ? Object.keys(vMap).length
      : Object.values(counts).reduce((s, c) => s + c.count, 0);
    const showLive = voteLive || state.revealedVotes;

    const mainStrip = document.createElement("div");
    mainStrip.className = "dc_vote_strip";

    const vRoster = document.createElement("div");
    vRoster.className = "dc_roster";
    if(!Array.isArray(state.players) || !state.players.length) state.players = ["Player 1", "Player 2"];
    activeVoterIdx = activeVoterIdx % state.players.length;
    state.players.forEach((p, idx) => {
      if(editingPlayerIdx === idx){
        const inp = document.createElement("input"); inp.type = "text"; inp.value = p; inp.maxLength = 20; inp.className = "dc_edit_name";
        const commit = () => {
          const v = inp.value.trim().slice(0, 20);
          if(v){
            state.players[idx] = v;
            const vid = dcVoterId(idx);
            if(Object.hasOwn(vMap, vid)) vMap[vid].name = v;
          }
          editingPlayerIdx = -1;
          persistRun(); renderAll();
        };
        inp.onblur = commit;
        inp.onkeydown = e => { if(e.key === "Enter") commit(); else if(e.key === "Escape"){ editingPlayerIdx = -1; renderModeBar(); } };
        vRoster.appendChild(inp);
        setTimeout(() => inp.focus(), 10);
      } else {
        const voted = Object.hasOwn(vMap, dcVoterId(idx));
        const chip = document.createElement("button"); chip.type = "button";
        chip.className = "dc_pchip" + (idx === activeVoterIdx ? " on" : "") + (voted ? " voted" : "");
        chip.textContent = (voted ? "✓ " : "") + p;
        chip.title = "Vote as " + p + " (double-click to rename)";
        chip.onclick = () => { activeVoterIdx = idx; renderModeBar(); renderMain(); };
        chip.ondblclick = () => { editingPlayerIdx = idx; renderModeBar(); };
        vRoster.appendChild(chip);
      }
    });
    const addV = document.createElement("button"); addV.type = "button"; addV.id = "dc_add_voter"; addV.className = "dc_icon_chip";
    addV.textContent = "+";
    addV.title = "Add voter";
    addV.disabled = state.players.length >= 6;
    addV.onclick = () => {
      state.players.push("Player " + (state.players.length + 1));
      activeVoterIdx = state.players.length - 1;
      persistRun(); renderAll();
    };
    vRoster.appendChild(addV);

    const remoteVoters = Object.values(vMap).filter(v => !String(v.id || "").startsWith("local:"));
    remoteVoters.slice(0, 4).forEach(rv => {
      const b = document.createElement("span"); b.className = "dc_pchip voted remote";
      b.textContent = "✓ " + rv.name;
      vRoster.appendChild(b);
    });

    const rightGrp = document.createElement("div");
    rightGrp.className = "dc_vote_right";

    const ballot = document.createElement("span"); ballot.className = "dc_ballot";
    ballot.textContent = isDm
      ? `${total} vote${total === 1 ? "" : "s"}`
      : state.status === "runoff"
        ? `TIE RUNOFF (${state.tieIndices.map(i => "#" + (i + 1)).join(" vs ")}) · ${total} votes`
        : `Ballots: ${total} cast`;
    rightGrp.appendChild(ballot);

    if(!isDm){
      const previewRes = showLive && total > 0 ? daycutResolveVotes(state, { preview:true }) : null;
      const revBtn = document.createElement("button"); revBtn.type = "button"; revBtn.id = "dc_vote_apply"; revBtn.className = "on dc_vote_cta";
      if(showLive){
        if(previewRes?.status === "tie"){
          revBtn.textContent = "Start Tie Runoff";
        } else if(previewRes?.status === "resolved" && voteLive){
          const tTitle = String(state.cards[previewRes.targetIndex]?.track?.title || ("#" + (previewRes.targetIndex + 1)));
          const shortT = tTitle.length > 20 ? tTitle.slice(0, 19) + "…" : tTitle;
          revBtn.textContent = `Cut Top Vote: ${shortT}`;
        } else {
          revBtn.textContent = "Apply Top Result";
        }
      } else {
        revBtn.textContent = `Reveal Votes (${total})`;
      }
      revBtn.disabled = total === 0 && !state.revealedVotes;
      revBtn.onclick = () => {
        if(!showLive){
          state.revealedVotes = true;
          const r = daycutResolveVotes(state, { preview:true });
          if(r.status === "tie"){
            setWarn(`Tie between ${r.tieIndices.map(i => state.cards[i].track.title).join(" & ")} — click "Start Tie Runoff" to settle it!`);
          }
          renderAll();
          return;
        }
        const r = daycutResolveVotes(state);
        if(r.status === "resolved"){
          const winCount = r.counts?.[r.targetIndex]?.count || 0;
          const cutLbl = winCount ? `${winCount} Vote${winCount === 1 ? "" : "s"}` : "Phone Vote";
          handleCut(r.targetIndex, cutLbl);
        } else if(r.status === "tie"){
          activeVoterIdx = 0;
          setWarn(`Runoff open (${r.tieIndices.map(i => "#" + (i + 1) + " " + state.cards[i].track.title).join(" vs ")}) — vote between the tied picks!`);
          renderAll();
        }
      };
      rightGrp.appendChild(revBtn);
    }

    const optTog = document.createElement("button"); optTog.type = "button"; optTog.id = "dc_vote_opts_tog";
    optTog.className = "dc_icon_chip" + (voteOptsOpen ? " on" : "");
    optTog.textContent = voteOptsOpen ? "✕" : "⋯";
    optTog.title = "Vote settings (Cut/Save, Secret/Live, Reset, Phone Room)";
    optTog.setAttribute("aria-expanded", voteOptsOpen ? "true" : "false");
    optTog.onclick = () => { voteOptsOpen = !voteOptsOpen; renderModeBar(); };
    rightGrp.appendChild(optTog);

    mainStrip.append(vRoster, rightGrp);
    mb.appendChild(mainStrip);

    if(voteOptsOpen){
      const sub = document.createElement("div");
      sub.className = "dc_vote_sub";
      if(!isDm){
        const bCut = document.createElement("button"); bCut.type = "button"; bCut.textContent = "Vote to Cut";
        bCut.classList.toggle("on", state.voteMode === "cut");
        bCut.onclick = () => { state.voteMode = "cut"; state.votes = {}; state.revealedVotes = false; activeVoterIdx = 0; renderAll(); };
        const bSave = document.createElement("button"); bSave.type = "button"; bSave.textContent = "Vote to Save";
        bSave.classList.toggle("on", state.voteMode === "save");
        bSave.onclick = () => { state.voteMode = "save"; state.votes = {}; state.revealedVotes = false; activeVoterIdx = 0; renderAll(); };
        const bLive = document.createElement("button"); bLive.type = "button"; bLive.id = "dc_live_tally_btn";
        bLive.textContent = voteLive ? "Tally: Live" : "Tally: Secret";
        bLive.classList.toggle("on", voteLive);
        bLive.onclick = () => { voteLive = !voteLive; renderAll(); };
        sub.append(bCut, bSave, bLive);
      }
      const clrBtn = document.createElement("button"); clrBtn.type = "button"; clrBtn.id = "dc_vote_clear";
      clrBtn.textContent = "Reset Votes";
      clrBtn.disabled = total === 0;
      clrBtn.onclick = () => {
        if(isDm && state.deathmatch) state.deathmatch.votes = {};
        else { state.votes = {}; state.revealedVotes = false; }
        activeVoterIdx = 0;
        renderAll();
      };
      const remV = document.createElement("button"); remV.type = "button"; remV.textContent = "Remove Last Voter";
      remV.disabled = state.players.length <= 2;
      remV.onclick = () => {
        const dropId = dcVoterId(state.players.length - 1);
        delete vMap[dropId];
        state.players.pop();
        activeVoterIdx = Math.min(activeVoterIdx, state.players.length - 1);
        persistRun(); renderAll();
      };
      const simBtn = document.createElement("button"); simBtn.type = "button";
      simBtn.textContent = hostOn ? "Close Phone Room" : "Invite Discord / Phones";
      simBtn.onclick = () => $("#dc_host")?.click();
      sub.append(clrBtn, remV, simBtn);
      mb.appendChild(sub);
    }
  };

  const renderBoard = main => {
    const rem = daycutActiveTracks(state);
    const counts = daycutVoteCounts(state);
    const grid = document.createElement("div");
    grid.id = "dc_grid";
    const animateDeal = renderedDealEpoch !== dealEpoch && !state.fastMode;
    renderedDealEpoch = dealEpoch;
    const isPoster = daycutIsVisualMedia(state.mediaType);
    grid.className = "dc_grid cols_" + (state.targetCount === 10 ? "5" : "4") + (isPoster ? " dc_poster_mode" : "") + (animateDeal ? " dc_deal_anim" : "");

    for(const c of state.cards){
      const card = document.createElement("div");
      card.className = "dc_card";
      card.dataset.cardIdx = String(c.index);
      card.dataset.trackId = String(c.track.id || "");
      if(animateDeal) card.style.setProperty("--dc-i", String(c.index));
      const isPlay = playingIdx === c.index && !isPaused;
      const isRunoff = state.status === "runoff" && state.tieIndices.includes(c.index);
      card.classList.toggle("elim", !!c.eliminated);
      card.classList.toggle("playing", isPlay);
      card.classList.toggle("selected", playingIdx === c.index);
      card.classList.toggle("runoff", isRunoff);
      card.classList.toggle("winner", state.status === "saved" && !c.eliminated);
      if(!c.eliminated && rem.length > 1){
        card.oncontextmenu = e => { e.preventDefault(); handleCut(c.index); };
      }

      const artBox = document.createElement("div"); artBox.className = "dc_art";
      dcMountArtImg(artBox, c.track, "grid", c.index < 4);
      if(c.track.vaultRank){
        const rk = document.createElement("span"); rk.className = "dc_vault_badge"; rk.textContent = c.track.vaultRank;
        artBox.appendChild(rk);
      } else if(c.track.year){
        const yrBadge = document.createElement("span"); yrBadge.className = "dc_yr_badge"; yrBadge.textContent = c.track.year;
        artBox.appendChild(yrBadge);
      }
      const idxBadge = document.createElement("span"); idxBadge.className = "dc_idx"; idxBadge.textContent = "#" + (c.index + 1);
      artBox.appendChild(idxBadge);

      const topActs = document.createElement("div"); topActs.className = "dc_art_top_acts";
      topActs.appendChild(dcMakeFavBtn(c.track));
      if(typeof openAddToPlaylistPopover === "function") topActs.appendChild(dcMakeAddPlBtn(c.track));
      artBox.appendChild(topActs);

      if(c.eliminated){
        const stamp = document.createElement("div"); stamp.className = "dc_elim_stamp";
        stamp.textContent = c.cutBy && c.cutBy !== "Couch" ? `CUT · ${c.cutBy}` : `CUT #${c.cutOrder}`;
        artBox.appendChild(stamp);
      }else{
        const pBadge = document.createElement("span");
        pBadge.className = "dc_art_play" + (isPlay ? " on" : "");
        pBadge.setAttribute("aria-hidden", "true");
        pBadge.textContent = isPlay ? "❚❚" : "▶";
        artBox.appendChild(pBadge);
        artBox.onclick = () => {
          if(playingIdx === c.index && !isPaused){ stopAudio(true); renderMain(); }
          else playTrack(c.track, { cardIdx:c.index });
        };
      }

      const meta = document.createElement("div"); meta.className = "dc_cmeta";
      const tt = document.createElement("div"); tt.className = "dc_ctitle"; tt.textContent = c.track.title;
      const ar = document.createElement("div"); ar.className = "dc_cartist";
      ar.textContent = c.track.year
        ? (String(c.track.artist || "").replace(/\s*(?:\(\d{4}\)|·\s*\d{4})\s*$/, "").trim() || c.track.artist)
        : c.track.artist;
      meta.append(tt, ar);
      if(c.track.themeTitle){
        const th = document.createElement("div"); th.className = "dc_theme_tag";
        th.textContent = `♪ ${c.track.themeTitle}${c.track.themeArtist ? " — " + c.track.themeArtist : ""}`;
        th.title = th.textContent;
        meta.appendChild(th);
      }

      if(c.eliminated){
        const elimTag = document.createElement("div"); elimTag.className = "dc_cut_tag";
        elimTag.textContent = `Cut #${c.cutOrder}${c.cutBy ? " · " + c.cutBy : ""}`;
        meta.appendChild(elimTag);
      }else if(state.mode === "vote"){
        const vc = counts[c.index] || { count:0, pct:0, voters:[] };
        if((voteLive || state.revealedVotes) && vc.count > 0){
          const vBox = document.createElement("div"); vBox.className = "dc_vrow dc_vrow_rev";
          const vTop = document.createElement("div"); vTop.className = "dc_vtop";
          vTop.textContent = `${vc.count} vote${vc.count === 1 ? "" : "s"} (${vc.pct}%)`;
          const pctWrap = document.createElement("div"); pctWrap.className = "dc_vpct_wrap";
          const pctBar = document.createElement("div"); pctBar.className = "dc_vpct_bar";
          pctBar.style.width = Math.min(100, Math.max(0, vc.pct)) + "%";
          pctWrap.appendChild(pctBar);
          const pills = document.createElement("div"); pills.className = "dc_vpills";
          const pillColors = ["#5865f2","#db2777","#d97706","#15803d","#0284c7","#7c3aed"];
          vc.voters.slice(0, 6).forEach((vn, vi) => {
            const p = document.createElement("span"); p.className = "dc_vpill";
            p.style.setProperty("--dc-vc", pillColors[vi % pillColors.length]);
            p.textContent = vn;
            pills.appendChild(p);
          });
          if(vc.voters.length > 6){
            const more = document.createElement("span"); more.className = "dc_vpill";
            more.textContent = `+${vc.voters.length - 6}`;
            pills.appendChild(more);
          }
          vBox.append(vTop, pctWrap, pills);
          meta.appendChild(vBox);
        }else if(vc.count > 0){
          const vRow = document.createElement("div"); vRow.className = "dc_vrow";
          vRow.textContent = `${vc.count} sealed ballot${vc.count === 1 ? "" : "s"}`;
          meta.appendChild(vRow);
        }
      }

      const acts = document.createElement("div"); acts.className = "dc_cacts";
      if(!c.eliminated && rem.length > 1){
        const runoffLocked = !!(state.status === "runoff" && state.tieIndices.length && !state.tieIndices.includes(c.index));
        if(state.mode === "vote"){
          const vIdx = state.players.length ? (activeVoterIdx % state.players.length) : 0;
          const vId = dcVoterId(vIdx);
          const vName = state.players[vIdx] || "You";
          const myVote = state.votes?.[vId];
          const pickedThis = !!(myVote && myVote.choice === c.index);
          const vb = document.createElement("button"); vb.type = "button";
          vb.className = "dc_btn_vote" + (pickedThis ? " on" : "");
          vb.textContent = pickedThis ? "✓ Voted" : (state.voteMode === "save" ? "Vote Save" : "Vote Cut");
          vb.title = pickedThis ? `Click to remove ${vName}'s vote` : `Cast ${vName}'s ballot for ${c.track.title}`;
          vb.disabled = runoffLocked;
          vb.onclick = () => {
            if(pickedThis){
              delete state.votes[vId];
              persistRun(); renderAll();
              return;
            }
            const res = daycutCastVote(state, vId, vName, c.index, true);
            if(res.ok){
              partyTone(72, 0, .06, "triangle", .035);
              activeVoterIdx = dcNextUnvotedIdx(vIdx);
              persistRun(); renderAll();
            }
          };
          acts.appendChild(vb);
        }
        const cb = document.createElement("button"); cb.type = "button";
        cb.className = "dc_btn_cut" + (state.mode === "vote" ? " dc_cut_quiet" : "");
        cb.textContent = state.mode === "vote" ? "✕" : "✕ Cut";
        cb.title = "Cut this pick immediately";
        cb.disabled = runoffLocked;
        cb.onclick = () => handleCut(c.index);
        acts.appendChild(cb);
        if(rem.length <= 4){
          const sb = document.createElement("button"); sb.type = "button"; sb.className = "dc_btn_save"; sb.textContent = "★ Save";
          sb.title = "Save this track immediately and cut the rest";
          sb.onclick = () => {
            const res = daycutForceSave(state, c.index);
            if(res.ok){ daycutVaultRecord(state); [60, 64, 67, 72].forEach((m, i) => partyTone(m, i * .06, .14, "triangle", .05)); persistRun(); renderAll(); }
          };
          acts.appendChild(sb);
        }
      }
      card.append(artBox, meta, acts);
      grid.appendChild(card);
    }
    main.appendChild(grid);

    if(rem.length === 2){
      const f2 = document.createElement("div"); f2.id = "dc_final2_bar"; f2.className = "dc_banner";
      f2.innerHTML = `<span><b>Final 2 Standing!</b> Cut 1 more to crown this heat — or settle it in 1v1 Deathmatch:</span>
        <button type="button" id="dc_go_dm" class="on">1v1 Deathmatch!</button>`;
      main.appendChild(f2);
      $("#dc_go_dm").onclick = () => startDeathmatch(rem.map(c => c.track));
    }else if(state.status === "saved" && state.savedTrack){
      const curMedia = daycutIsVisualMedia(state.mediaType) ? state.mediaType : "song";
      const heats = daycutHeatsForMedia(curMedia);
      const nextHeatIdx = (starterIdx + 1) % heats.length;
      const nextHeat = heats[nextHeatIdx];
      const nextPack = daycutIsVisualMedia(curMedia) ? curMedia : "starter";
      const sv = document.createElement("div"); sv.id = "dc_saved_bar"; sv.className = "dc_banner ok";
      const vSnap = daycutVaultLoad();
      sv.innerHTML = `<span>★ <b>Saved:</b> <em class="dc_sv_title"></em> (${state.savedTracks.length} saved this session)</span>
        <span class="dc_sv_acts">
          ${state.pack === "chrono" ? `<button type="button" id="dc_next_yr">Next Year (${Math.min(hiY, state.year + 1)}) &amp; Save More</button>` : `<button type="button" id="dc_next_heat">Next Heat: ${nextHeat.short} →</button>`}
          ${vSnap.champions.length >= 2 ? `<button type="button" id="dc_play_hof" title="Pit your saved #1 winners against each other">Hall of Champions (${vSnap.champions.length})</button>` : ""}
          ${vSnap.runners.length >= 2 ? `<button type="button" id="dc_play_runners" title="Redemption bracket of Top-3 runners-up that didn't get #1">Second Chance (${vSnap.runners.length})</button>` : ""}
          ${state.savedTracks.length >= 2 ? `<button type="button" id="dc_dm_bracket" class="on">Start 1v1 Deathmatch (${state.savedTracks.length})</button>` : `<button type="button" id="dc_dm_runner">Deathmatch vs Last Cut</button>`}
          <button type="button" id="dc_to_results" class="on">Finish &amp; Export</button>
        </span>`;
      sv.querySelector(".dc_sv_title").textContent = state.savedTrack.themeTitle
        ? `${state.savedTrack.title} (♪ ${state.savedTrack.themeTitle})`
        : `${state.savedTrack.title} — ${state.savedTrack.artist}`;
      main.appendChild(sv);
      if($("#dc_next_yr")) $("#dc_next_yr").onclick = () => fetchChronoHeat(Math.min(hiY, state.year + 1), true, curMedia);
      if($("#dc_next_heat")) $("#dc_next_heat").onclick = () => dealHeatSync(curMedia, nextPack, nextHeat, nextHeatIdx, { keepSaved:true });
      if($("#dc_play_hof")) $("#dc_play_hof").onclick = () => dealVaultHeat("champions");
      if($("#dc_play_runners")) $("#dc_play_runners").onclick = () => dealVaultHeat("runners");
      if($("#dc_dm_bracket")) $("#dc_dm_bracket").onclick = () => startDeathmatch(state.savedTracks);
      if($("#dc_dm_runner")) $("#dc_dm_runner").onclick = () => {
        const cuts = state.cards.filter(c => c.eliminated).sort((a, b) => b.cutOrder - a.cutOrder);
        startDeathmatch([state.savedTrack, cuts[0]?.track || state.cards[0].track]);
      };
      $("#dc_to_results").onclick = () => {
        state.champion = state.savedTrack;
        state.status = "results";
        persistRun(); renderAll();
      };
    }
  };

  const renderDeathmatch = main => {
    const dm = state.deathmatch;
    if(!dm){ state.status = "board"; renderAll(); return; }
    const isPoster = daycutIsVisualMedia(dm.a?.mediaType) || daycutIsVisualMedia(dm.b?.mediaType) || daycutIsVisualMedia(state.mediaType);
    const box = document.createElement("div"); box.id = "dc_dm_box"; box.className = "dc_dm_box" + (isPoster ? " dc_poster_mode" : "");
    const hdr = document.createElement("div"); hdr.className = "dc_dm_hdr";
    const vCountA = Object.values(dm.votes || {}).filter(v => v.choice === 0).length;
    const vCountB = Object.values(dm.votes || {}).filter(v => v.choice === 1).length;
    hdr.textContent = `ACT 2: 1v1 DEATHMATCH · MATCH ${dm.round} OF ${dm.totalMatches}` + ((vCountA + vCountB) ? ` · Phone/Chat Votes: A=${vCountA} / B=${vCountB}` : "");
    box.appendChild(hdr);

    const vsRow = document.createElement("div"); vsRow.className = "dc_dm_vs";
    const mkSide = (side, tr, vCount) => {
      const el = document.createElement("div"); el.className = "dc_dm_card" + (playingDmSide === side ? " playing" : "");
      const art = document.createElement("div"); art.className = "dc_dm_art";
      dcMountArtImg(art, tr, "full", true);
      const lbl = document.createElement("div"); lbl.className = "dc_dm_side_lbl"; lbl.textContent = side.toUpperCase();
      art.appendChild(lbl);
      art.onclick = () => playTrack(tr, { dmSide:side });

      const tt = document.createElement("div"); tt.className = "dc_ctitle"; tt.textContent = tr.title;
      const ar = document.createElement("div"); ar.className = "dc_cartist";
      ar.textContent = `${tr.artist}${tr.year && !String(tr.artist || "").includes(tr.year) ? " (" + tr.year + ")" : ""}${vCount ? " · " + vCount + " votes" : ""}`;
      el.append(art, tt, ar);
      if(tr.themeTitle){
        const th = document.createElement("div"); th.className = "dc_theme_tag";
        th.textContent = `♪ ${tr.themeTitle}${tr.themeArtist ? " — " + tr.themeArtist : ""}`;
        el.appendChild(th);
      }
      const acts = document.createElement("div"); acts.className = "dc_dm_acts";
      const playB = document.createElement("button"); playB.type = "button";
      playB.textContent = playingDmSide === side && !isPaused ? "❚❚ Pause" : `▶ Play ${side.toUpperCase()}`;
      playB.onclick = () => { if(playingDmSide === side && !isPaused){ stopAudio(true); renderMain(); } else playTrack(tr, { dmSide:side }); };
      if(state.mode === "vote"){
        const sideIdx = side === "a" ? 0 : 1;
        const vIdx = state.players.length ? (activeVoterIdx % state.players.length) : 0;
        const vId = dcVoterId(vIdx);
        const vName = state.players[vIdx] || "You";
        const picked = dm.votes?.[vId]?.choice === sideIdx;
        const dmVoteB = document.createElement("button"); dmVoteB.type = "button";
        dmVoteB.className = "dc_btn_vote" + (picked ? " on" : "");
        dmVoteB.textContent = picked ? `✓ Voted ${side.toUpperCase()}` : `Vote ${side.toUpperCase()}`;
        dmVoteB.onclick = () => {
          dm.votes = dm.votes || {};
          if(picked) delete dm.votes[vId];
          else {
            dm.votes[vId] = { id:vId, name:vName, choice:sideIdx };
            partyTone(72, 0, .06, "triangle", .035);
            activeVoterIdx = dcNextUnvotedIdx(vIdx);
          }
          renderAll();
        };
        acts.appendChild(dmVoteB);
      }
      const pickB = document.createElement("button"); pickB.type = "button"; pickB.className = "on dc_dm_pick";
      pickB.textContent = `Save ${side.toUpperCase()}!`;
      pickB.onclick = () => {
        const res = daycutResolveDeathmatchPick(dm, side);
        stopAudio(true);
        if(res.done){
          state.champion = res.winner;
          state.status = "results";
          daycutVaultRecord(state);
          [60, 64, 67, 72, 76].forEach((m, i) => partyTone(m, i * .06, .16, "triangle", .055));
        }else{
          partyTone(67, 0, .1, "triangle", .05);
        }
        persistRun();
        renderAll();
      };
      acts.append(playB, pickB, dcMakeFavBtn(tr));
      if(typeof openAddToPlaylistPopover === "function") acts.append(dcMakeAddPlBtn(tr));
      el.append(acts);
      return el;
    };
    const mid = document.createElement("div"); mid.className = "dc_vs_badge"; mid.textContent = "VS";
    vsRow.append(mkSide("a", dm.a, vCountA), mid, mkSide("b", dm.b, vCountB));
    box.appendChild(vsRow);
    main.appendChild(box);
  };

  const renderResults = main => {
    const dna = daycutComputeTasteDNA(state);
    const ch = dna.champion || DAYCUT_STARTER_HEATS[0].tracks[0];
    const isPoster = daycutIsVisualMedia(ch.mediaType) || daycutIsVisualMedia(state.mediaType);
    const box = document.createElement("div"); box.id = "dc_res_box"; box.className = "dc_res_box" + (isPoster ? " dc_poster_mode" : "");
    const resTop = document.createElement("div"); resTop.className = "dc_res_topbar";
    const resBadge = document.createElement("span"); resBadge.className = "dc_res_kicker";
    resBadge.textContent = ch.mediaType === "tv" ? "DAYCUT! TV CHAMPION" : ch.mediaType === "movie" ? "DAYCUT! MOVIE CHAMPION" : ch.mediaType === "game" ? "DAYCUT! GAME CHAMPION" : "DAYCUT! CHAMPION";
    const swBtn = document.createElement("button"); swBtn.type = "button"; swBtn.id = "dc_res_switch"; swBtn.className = "dc_res_switch"; swBtn.textContent = "← Back to Board";
    swBtn.onclick = () => {
      const w = $("#dc_wrap"); if(w?.dataset) w.dataset.dcStatus = "setup";
      if($("#dc_deck_drawer")) $("#dc_deck_drawer").hidden = false;
      if($("#dc_opts_drawer")) $("#dc_opts_drawer").hidden = true;
      $("#dc_deck_tog")?.classList?.add?.("on");
      $("#dc_opts_tog")?.classList?.remove?.("on");
    };
    resTop.append(resBadge, swBtn);
    box.appendChild(resTop);
    const hero = document.createElement("div"); hero.className = "dc_res_hero";
    const art = document.createElement("div"); art.className = "dc_res_art";
    const champImgEl = dcMountArtImg(art, ch, "full", true);
    const info = document.createElement("div"); info.className = "dc_res_info";
    info.innerHTML = `<div class="dc_res_title"></div>
      <div class="dc_res_artist"></div>`;
    info.querySelector(".dc_res_title").textContent = ch.title;
    info.querySelector(".dc_res_artist").textContent = daycutIsVisualMedia(ch.mediaType)
      ? `${ch.artist}${ch.year && !String(ch.artist || "").includes(ch.year) ? " (" + ch.year + ")" : ""}`
      : `${ch.artist}${ch.album ? " · " + ch.album : ""}${ch.year && !String(ch.artist || "").includes(ch.year) ? " (" + ch.year + ")" : ""}`;
    if(ch.themeTitle){
      const th = document.createElement("div"); th.className = "dc_theme_tag";
      th.textContent = `♪ ${ch.themeTitle}${ch.themeArtist ? " — " + ch.themeArtist : ""}`;
      info.appendChild(th);
    }
    const hActs = document.createElement("div"); hActs.className = "dc_res_hacts";
    const plB = document.createElement("button"); plB.type = "button"; plB.className = "on";
    plB.textContent = ch.themeTitle ? "▶ Play Theme" : "▶ Play Champion";
    plB.onclick = () => playTrack(ch, { dmSide:"" });
    const spA = document.createElement("a"); spA.className = "dc_spot_link";
    spA.href = daycutSpotifyWebUrl(ch); spA.target = "_blank"; spA.rel = "noopener noreferrer";
    spA.textContent = "Spotify ↗";
    hActs.append(plB, dcMakeFavBtn(ch), spA);
    if(typeof openAddToPlaylistPopover === "function") hActs.append(dcMakeAddPlBtn(ch));
    info.appendChild(hActs);
    hero.append(art, info);
    box.appendChild(hero);

    const chips = document.createElement("div"); chips.className = "dc_dna_grid";
    [
      isPoster
        ? ["Era & Year", ch.year ? `${dna.decadesLabel} · ${ch.year}` : dna.decadesLabel]
        : ["Era DNA", dna.decadesLabel + (dna.avgBpm ? " · " + dna.avgBpm + " BPM" : "")],
      ["Runner-Up", dna.runnerUp ? daycutTrackLabel(dna.runnerUp) : "Undefeated"],
      ["First Cut", dna.firstCut ? daycutTrackLabel(dna.firstCut) : "—"],
      ["Crowd Profile", dna.topAxe || `${dna.cutCount} ${isPoster ? "entries" : "tracks"} cut`]
    ].forEach(([k, v]) => {
      const chip = document.createElement("div"); chip.className = "dc_dna_chip";
      chip.innerHTML = `<span></span><b></b>`;
      chip.querySelector("span").textContent = k;
      chip.querySelector("b").textContent = v;
      chips.appendChild(chip);
    });
    box.appendChild(chips);

    const dlCanvas = async variant => {
      const cv = daycutRenderArtifactCanvas(dna, variant, document, champImgEl);
      if(!cv) return;
      const blob = typeof singScorecardToBlob === "function"
        ? await singScorecardToBlob(cv)
        : await new Promise(res => cv.toBlob(res, "image/png"));
      if(!blob){ setWarn("Could not export PNG"); return; }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `dayamp-daycut-${variant.replace(":", "x")}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      if(typeof flash === "function") flash(`Downloaded ${cv.width}x${cv.height} DayCut! PNG`);
    };

    const rw = document.createElement("div"); rw.className = "dc_rewards";
    const mkBtn = (label, cls, fn) => { const b = document.createElement("button"); b.type = "button"; if(cls) b.className = cls; b.textContent = label; b.onclick = fn; return b; };
    const rwPri = document.createElement("div"); rwPri.className = "dc_rw_primary";
    rwPri.append(
      mkBtn("Play Mixtape in MilkDrop", "on", async () => {
        const list = (dna.savedTracks?.length ? dna.savedTracks : [ch]);
        if(hasSpotify()) await Promise.all(list.map(t => daycutResolveSpotifyTheme(t)));
        const songList = list.map(daycutThemeSongObj);
        const spotUris = songList.filter(t => t.uri && t.uri.startsWith("spotify:track:")).map(t => t.uri);
        if(hasSpotify() && spotUris.length && typeof ctl === "object" && typeof ctl.playCtx === "function"){
          const chSong = daycutThemeSongObj(ch);
          const leadUri = chSong?.uri && spotUris.includes(chSong.uri) ? chSong.uri : spotUris[0];
          const ordered = [leadUri, ...spotUris.filter(u => u !== leadUri)].slice(0, 50);
          priorSnap.wasPlaying = false;
          try{ await ctl.playCtx({ uris:ordered, offset:{ position:0 } }, "list", true); }
          catch{ await playTrack(ch, { dmSide:"" }); }
        }else{
          priorSnap.wasPlaying = false;
          await playTrack(ch, { dmSide:"" });
        }
        closed = true;
        clearInterval(playTimer);
        if(partyStage.dealPlaylistFn) partyStage.dealPlaylistFn = null;
        if(dcAudio){ try{ dcAudio.onended = null; dcAudio.onloadedmetadata = null; dcAudio.remove?.(); }catch{} }
        partyStageUnmount();
        document.removeEventListener("keydown", onKey, true);
        if(hostOn){ hostOn = false; partyHostClose(); }
        if(bonusModalCleanup === cleanup) bonusModalCleanup = null;
        $("#setupBody").innerHTML = "";
        $("#setup").classList.remove("show");
        if(typeof setFill === "function") setFill(true);
      }),
      ...(typeof openAddToPlaylistPopover === "function" ? [mkBtn(isPoster ? "＋ Save Theme to Playlist" : "＋ Save Mixtape to Playlist", "dc_btn_save", async () => {
        const rawList = dna.savedTracks?.length ? dna.savedTracks : [ch];
        if(hasSpotify()) await Promise.all(rawList.map(t => daycutResolveSpotifyTheme(t)));
        openAddToPlaylistPopover(rawList.map(daycutThemeSongObj), { title:isPoster ? `${ch.title} Theme` : "DayCut! Mixtape" });
      })] : []),
      mkBtn("🎲 New Deal", "dc_reroll_btn", () => dealFreshBoard(activeGen, { reroll:true })),
      mkBtn("Play Next Heat →", "", () => {
        const curMedia = daycutIsVisualMedia(state.mediaType) ? state.mediaType : "song";
        const heats = daycutHeatsForMedia(curMedia);
        const nextIdx = (starterIdx + 1) % heats.length;
        const np = daycutIsVisualMedia(curMedia) ? curMedia : "starter";
        dealHeatSync(curMedia, np, heats[nextIdx], nextIdx);
      })
    );
    const rwMore = document.createElement("details"); rwMore.className = "dc_rw_more";
    const rwSum = document.createElement("summary"); rwSum.textContent = "Export Posters & Play Across DayAmp ▾";
    const rwGrid = document.createElement("div"); rwGrid.className = "dc_rw_more_grid";
    rwGrid.append(
      mkBtn("Poster 16:9 PNG", "", () => dlCanvas("16:9")),
      mkBtn("Story 9:16 PNG", "", () => dlCanvas("9:16")),
      mkBtn("Cassette J-Card PNG", "", () => dlCanvas("jcard")),
      mkBtn("Export .txt", "", () => {
        const txt = daycutFormatTextSummary(dna, state);
        const blob = new Blob([txt], { type:"text/plain;charset=utf-8" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob); a.download = "dayamp-daycut-results.txt"; a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        if(typeof flash === "function") flash("Downloaded DayCut! summary .txt");
      }),
      mkBtn("Pin Poster to Scrapbook", "", async () => {
        if(typeof photoAdd !== "function"){ setWarn("Scrapbook Studio unavailable in this view."); return; }
        const cv = daycutRenderArtifactCanvas(dna, "16:9", document, champImgEl);
        const blob = typeof singScorecardToBlob === "function" ? await singScorecardToBlob(cv) : await new Promise(res => cv.toBlob(res, "image/png"));
        if(!blob){ setWarn("Could not encode poster PNG."); return; }
        const file = typeof File === "function" ? new File([blob], "dayamp-daycut-poster.png", { type:"image/png" }) : Object.assign(blob, { name:"dayamp-daycut-poster.png" });
        const out = await photoAdd([file]);
        if(out?.added && typeof flash === "function") flash("Pinned DayCut! Poster to Scrapbook!", true);
        else setWarn("Could not pin poster to Scrapbook.");
      }),
      mkBtn("Sing Champion", "", () => {
        if(typeof singStart === "function"){
          playTrack(ch, { dmSide:"" });
          closeArena();
          singStart();
        }
      }),
      mkBtn("Dayless: " + (ch.themeArtist || ch.artist), "", () => partyGameHandoff(() => songlessOpen("artist", { stage:partyStageOn(), artist:ch.themeArtist || ch.artist }))),
      mkBtn("DayMania Steps", "", () => { closeArena(); if(typeof showWin === "function") showWin("stp", true); })
    );
    rwMore.append(rwSum, rwGrid);
    rw.append(rwPri, rwMore);
    box.appendChild(rw);
    main.appendChild(box);
  };

  const renderMain = () => {
    const main = $("#dc_main"); if(!main) return;
    main.textContent = "";
    if(state.status === "deathmatch" && state.deathmatch) renderDeathmatch(main);
    else if(state.status === "results") renderResults(main);
    else renderBoard(main);
  };

  const renderAll = () => {
    const wrap = $("#dc_wrap");
    if(wrap?.dataset) wrap.dataset.dcStatus = state.status;
    const rem = daycutActiveTracks(state);
    const heroT = $("#dc_hero_title"), remP = $("#dc_rem_pill");
    if(heroT){
      heroT.textContent = state.status === "deathmatch"
        ? "Act 2: 1v1 Deathmatch"
        : state.status === "results"
          ? "DayCut! Champion"
          : (state.label || "DayCut!");
    }
    if(remP){
      remP.textContent = state.status === "results"
        ? "CHAMPION"
        : state.status === "deathmatch"
          ? `MATCH ${state.deathmatch?.round || 1}/${state.deathmatch?.totalMatches || 1}`
          : rem.length <= 1
            ? "1 SAVED"
            : rem.length === 2
              ? "FINAL 2!"
              : `${rem.length} LEFT · SAVE 1`;
    }
    const hd = $("#setup .h");
    if(hd){
      hd.textContent = state.mediaType === "tv" ? "DayCut! — Save One TV Show" : state.mediaType === "movie" ? "DayCut! — Save One Movie" : state.mediaType === "game" ? "DayCut! — Save One Game" : "DayCut! — Save One Track";
    }
    const deckTog = $("#dc_deck_tog"), optsTog = $("#dc_opts_tog"), undoBtn = $("#dc_undo_btn"), voteTog = $("#dc_vote_tog");
    if(deckTog) deckTog.textContent = "Sources ▾";
    if(voteTog){
      const isV = state.mode === "vote";
      voteTog.classList.toggle("on", isV);
      voteTog.setAttribute?.("aria-pressed", isV ? "true" : "false");
      voteTog.textContent = isV ? "Voting: ON" : "Vote Cut";
    }
    if(optsTog){
      optsTog.textContent = "⋯";
    }
    if(undoBtn){
      undoBtn.disabled = state.status === "deathmatch"
        ? !(state.deathmatch?.history?.length)
        : !state.history.length;
    }
    renderResumeBar();
    renderQuickCats();
    renderTopPills();
    renderSubBar();
    renderModeBar();
    paintAudition();
    renderMain();
    syncPhone();
    if(typeof paintHearts === "function") paintHearts();
    const dcTurn = state.mode === "axe" && Array.isArray(state.players) && state.players.length
      ? state.players[state.turnIdx % state.players.length]
      : "";
    const dcNext = state.mode === "axe" && Array.isArray(state.players) && state.players.length > 1
      ? state.players[(state.turnIdx + 1) % state.players.length]
      : "";
    const dcVoteCount = Object.keys(dcVoteObj()).length;
    const dcNextVoter = state.mode === "vote" && Array.isArray(state.players) && state.players.length
      ? (state.players.find((_, i) => !Object.hasOwn(dcVoteObj(), dcVoterId(i))) || "")
      : "";
    discordVoiceUpdate({
      game:"daycut",
      gameTitle:"DayCut!",
      topic:state.mode === "vote"
        ? `${state.label || "Save One"} · ${dcVoteCount} Vote${dcVoteCount === 1 ? "" : "s"} · ${rem.length} Left`
        : `${state.label || "Save One"} · ${rem.length} Left`,
      cast:(state.mode === "axe" || state.mode === "vote") ? state.players : [],
      spotlight:{
        up:dcTurn || dcNextVoter,
        picking:dcTurn || dcNextVoter,
        next:dcNext,
        role:state.status === "results"
          ? "CHAMPION!"
          : dcTurn
            ? "PICKING CUT"
            : state.mode === "vote"
              ? (dcNextVoter ? "VOTE NEXT CUT" : "READY TO CUT")
              : "GROUP VOTE"
      }
    });
  };

  const syncDcDrawers = (which = "") => {
    const dd = $("#dc_deck_drawer"), od = $("#dc_opts_drawer");
    const dt = $("#dc_deck_tog"), ot = $("#dc_opts_tog");
    if(which === "deck" && dd){
      const next = dd.hidden; dd.hidden = !next;
      if(next && dd.dataset) delete dd.dataset.compact;
      if(od && next) od.hidden = true;
    }else if(which === "opts" && od){
      const next = od.hidden; od.hidden = !next;
      if(dd && next) dd.hidden = true;
    }
    if(dt && dd){ dt.classList.toggle("on", !dd.hidden); dt.setAttribute?.("aria-expanded", !dd.hidden ? "true" : "false"); }
    if(ot && od){ ot.classList.toggle("on", !od.hidden); ot.setAttribute?.("aria-expanded", !od.hidden ? "true" : "false"); }
  };
  const setCatsOpen = on => {
    catsOpen = !!on;
    const w = $("#dc_wrap"), tg = $("#dc_cat_tog");
    if(w?.dataset) w.dataset.dcCats = catsOpen ? "1" : "0";
    if(tg){
      tg.classList.toggle("on", catsOpen);
      tg.setAttribute?.("aria-expanded", catsOpen ? "true" : "false");
    }
  };
  if($("#dc_cat_tog")) $("#dc_cat_tog").onclick = () => setCatsOpen(!catsOpen);
  if($("#dc_sources_inline")) $("#dc_sources_inline").onclick = () => syncDcDrawers("deck");
  if($("#dc_sample_inline")) $("#dc_sample_inline").onclick = () => $("#dc_tour")?.click();
  if($("#dc_deck_tog")) $("#dc_deck_tog").onclick = () => syncDcDrawers("deck");
  if($("#dc_opts_tog")) $("#dc_opts_tog").onclick = () => syncDcDrawers("opts");
  if($("#dc_vote_tog")) $("#dc_vote_tog").onclick = () => {
    const turningOn = state.mode !== "vote";
    state.mode = turningOn ? "vote" : "consensus";
    state.votes = {};
    state.revealedVotes = false;
    voteLive = turningOn;
    activeVoterIdx = 0;
    persistRun();
    renderAll();
  };

  if($("#dc_reroll_btn")) $("#dc_reroll_btn").onclick = () => dealFreshBoard(activeGen, { reroll:true });

  $("#dc_size_btn").onclick = () => {
    state.targetCount = state.targetCount === 10 ? 8 : 10;
    if(activeGen.mode === "chip"){
      const mt = daycutIsVisualMedia(activeGen.kind) ? activeGen.kind : "song";
      const heats = daycutHeatsForMedia(mt);
      const idx = heats.findIndex(x => x.id === activeGen.chipId);
      const useIdx = idx >= 0 ? idx : (starterIdx % heats.length);
      dealHeatSync(mt, daycutIsVisualMedia(mt) ? mt : "starter", heats[useIdx], useIdx);
      return;
    }
    dealFreshBoard(activeGen, { reroll:false });
  };
  $("#dc_fast_btn").onclick = () => {
    state.fastMode = !state.fastMode;
    if(typeof LS === "object" && LS?.set && LS.set("ra_daycut_fast", state.fastMode) === false) setWarn("Could not save Fast Mode preference.");
    persistRun(); paintAudition();
  };
  $("#dc_chorus_btn").onclick = () => {
    state.chorusJump = !state.chorusJump;
    if(typeof LS === "object" && LS?.set && LS.set("ra_daycut_chorus", state.chorusJump) === false) setWarn("Could not save Chorus Jump preference.");
    persistRun(); paintAudition();
  };
  const stepAudition = dir => {
    const active = daycutActiveTracks(state);
    const pool = active.length ? active : state.cards.map((c, idx) => ({ index:idx, track:c.track }));
    if(!pool.length) return;
    const curPosIdx = pool.findIndex(x => x.index === playingIdx);
    const nextEntry = curPosIdx >= 0
      ? pool[(curPosIdx + dir + pool.length) % pool.length]
      : (dir < 0 ? pool[pool.length - 1] : pool[0]);
    if(nextEntry?.track) playTrack(nextEntry.track, { cardIdx:nextEntry.index });
  };
  if($("#dc_prev_btn")) $("#dc_prev_btn").onclick = () => stepAudition(-1);
  if($("#dc_next_btn")) $("#dc_next_btn").onclick = () => stepAudition(1);
  $("#dc_play_toggle").onclick = () => {
    if(!isPaused){ stopAudio(true); renderMain(); return; }
    const tr = getAuditionTrack() || (daycutActiveTracks(state)[0]?.track || state.cards[0]?.track);
    if(tr) playTrack(tr, { cardIdx:playingIdx >= 0 ? playingIdx : (daycutActiveTracks(state)[0]?.index ?? 0), resumePos:playPosMs > 0 });
  };
  $("#dc_tour_btn").onclick = startTour;
  $("#dc_undo_btn").onclick = () => {
    if(state.status === "deathmatch" && state.deathmatch){
      if(daycutUndoDeathmatchPick(state.deathmatch)){ persistRun(); renderAll(); }
      return;
    }
    if(daycutUndoCut(state).ok){ persistRun(); renderAll(); }
  };

  const onPartyEv = (kind, data) => {
    if(closed) return;
    if(kind === "answer" && data && data.id && typeof data.choice === "number"){
      if(state.status === "deathmatch" && state.deathmatch){
        if(data.choice === 0 || data.choice === 1){
          state.deathmatch.votes[data.id] = { id:data.id, name:String(data.name || "Guest"), choice:data.choice };
          renderMain();
        }
        return;
      }
      const res = daycutCastVote(state, data.id, data.name || "Guest", data.choice, state.allowRevote !== false);
      if(res.ok){
        if(state.mode === "axe" && state.players.length){
          const turnName = state.players[state.turnIdx % state.players.length];
          if(String(data.name || "").trim().toLowerCase() === turnName.toLowerCase()){
            handleCut(data.choice, turnName);
            return;
          }
        }
        renderModeBar();
        renderMain();
      }
    }
  };

  let hostBusy = false;
  $("#dc_host").onclick = async () => {
    if(hostBusy) return;
    hostBusy = true;
    try{
      if(hostOn){
        hostOn = false;
        partyHostClose();
        $("#dc_host").classList.remove("on");
        $("#dc_host").textContent = "Host Phones";
        renderModeBar();
        return;
      }
      const room = await partyHostOpen("daycut", { game:"daycut" }, onPartyEv, partyHostBox);
      if(!room) return;
      hostOn = true;
      $("#dc_host").classList.add("on");
      $("#dc_host").textContent = room.pin ? `Room PIN ${room.pin}` : `Room ${room.code.slice(0, 6)}`;
      syncPhone();
      renderModeBar();
    }finally{
      hostBusy = false;
    }
  };

  const twPanel = typeof twitchMountHostPanel === "function" ? twitchMountHostPanel($("#pg_host_root"), "daycut", {
    onRefresh: snap => { $("#dc_twitch")?.classList?.toggle?.("on", !!snap?.active); }
  }) : null;
  if(typeof twitchShow === "object" && twitchShow){
    twitchShow.attachGame({
      game:"daycut",
      roundId:"dc:" + state.id,
      onIntent:intent => {
        if(closed) return;
        const who = intent.display_name || "Chat";
        if(intent.action === "vote" || intent.action === "cat_vote"){
          const idx = Number(intent.value);
          if(state.status === "deathmatch" && state.deathmatch && (idx === 0 || idx === 1)){
            state.deathmatch.votes["tw:" + who] = { id:"tw:" + who, name:who, choice:idx };
            renderMain();
            return;
          }
          if(Number.isInteger(idx) && state.cards[idx] && !state.cards[idx].eliminated){
            daycutCastVote(state, "tw:" + who, who, idx, true);
            renderModeBar(); renderMain();
          }
        }
      }
    });
  }
  if($("#dc_discord_btn")) $("#dc_discord_btn").onclick = () => discordVoiceSetOpen(!discordVoice.on);
  discordVoice.onOrbPick = name => {
    if(closed) return;
    const idx = state.players.findIndex(p => p.toLowerCase() === String(name || "").toLowerCase());
    if(idx >= 0){
      activeVoterIdx = idx;
      if(state.mode === "axe") state.turnIdx = idx;
      renderModeBar(); renderMain();
    }
  };
  discordVoice.onSquadChange = sq => {
    if(closed || !Array.isArray(sq) || !sq.length) return;
    state.players = sq.slice(0, 6);
    if(activeVoterIdx >= state.players.length) activeVoterIdx = 0;
    if(state.turnIdx >= state.players.length) state.turnIdx = 0;
    renderModeBar(); renderMain();
  };
  if(discordCallModeGet() && !discordVoice.on) discordVoiceSetOpen(true);
  $("#dc_twitch").onclick = () => {
    if(!twPanel){ setWarn("Twitch Show integration not available here."); return; }
    twPanel.toggle();
  };

  const onKey = e => {
    if(closed || !$("#setup")?.classList?.contains("show")) return;
    if(typeof isAddToPlaylistPopoverOpen === "function" && isAddToPlaylistPopoverOpen()) return;
    const tag = String(e.target?.tagName || "").toUpperCase();
    if(tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if(e.code === "Space"){
      e.preventDefault(); e.stopImmediatePropagation?.(); e.stopPropagation();
      $("#dc_play_toggle")?.click();
    }else if((e.key === "a" || e.key === "A" || e.key === "1") && state.status === "deathmatch" && state.deathmatch){
      e.preventDefault();
      playTrack(state.deathmatch.a, { dmSide:"a" });
    }else if((e.key === "b" || e.key === "B" || e.key === "2") && state.status === "deathmatch" && state.deathmatch){
      e.preventDefault();
      playTrack(state.deathmatch.b, { dmSide:"b" });
    }
  };

  const restorePriorPlayback = () => {
    if(!priorSnap.tookPlayback || !priorSnap.wasPlaying) return;
    if(priorSnap.local && typeof loc === "object" && priorSnap.locIdx >= 0 && typeof locPlay === "function"){
      locPlay(priorSnap.locIdx).catch(() => {});
    }
  };

  const closeArena = () => { cleanup(); $("#setupBody").innerHTML = ""; $("#setup").classList.remove("show"); };
  const cleanup = () => {
    if(closed) return;
    closed = true;
    clearTimeout(prewarmTimer); prewarmTimer = 0;
    reqGen++; playGen++;
    twPanel?.unsub?.();
    if(typeof twitchShow === "object" && twitchShow){
      twitchShow.detachGame("daycut");
      if(!partyStage.handoff && !twHandoffKeep && typeof twitchShowTeardown === "function") twitchShowTeardown();
    }
    if(partyStage.dealPlaylistFn) partyStage.dealPlaylistFn = null;
    partyStageUnmount();
    stopAudio(true);
    if(dcAudio){
      if(daycutActiveAudio === dcAudio) daycutActiveAudio = null;
      dcAudio.onended = null;
      dcAudio.onloadedmetadata = null;
      try{ dcAudio.removeAttribute("src"); dcAudio.load(); dcAudio.remove?.(); }catch{}
    }
    restorePriorPlayback();
    document.removeEventListener("keydown", onKey, true);
    if(hostOn){ hostOn = false; partyHostClose(); }
    if(bonusModalCleanup === cleanup) bonusModalCleanup = null;
  };
  resetBonusCleanup(cleanup);
  partyStageMount({
    game:"daycut",
    wrapId:"dc_wrap",
    toggleBtnId:"dc_stage_btn",
    closeFn:closeArena,
    autoStage:!(opts && typeof opts === "object" && opts.stage === false) && !(typeof document !== "undefined" && document.body?.classList?.contains?.("tc-run"))
  });
  partyStage.dealPlaylistFn = plSpec => {
    const idStr = typeof plSpec === "string" ? plSpec : String(plSpec?.id || "");
    if(!idStr || closed) return;
    state.mediaType = "song";
    state.pack = "gauntlet";
    fetchGauntletHeat(idStr);
  };
  document.addEventListener("keydown", onKey, true);
  $("#cl").onclick = closeArena;
  renderAll();
  if(opts?.pack === "chrono") fetchChronoHeat(state.year, false, opts?.mediaType || state.mediaType);
  else if(opts?.pack === "artist" && artistQuery) fetchArtistHeat(artistQuery, artistId);
  else if(opts?.pack === "tv" && opts?.query) fetchTvHeat(opts.query);
  else if(opts?.pack === "movie" && opts?.query) fetchMovieHeat(opts.query);
  else if(opts?.pack === "game" && opts?.query) fetchGameHeat(opts.query);
  else daycutHydrateHeatPreviews(state.cards.map(c => c.track));
  $("#setup").classList.add("show");
}
