"use strict";
/* DayAmp Spotify integration: PKCE OAuth, deduplicated/rate-limited api(),
 * Web Playback SDK lifecycle, adaptive polling, ctl transport, global hotkeys.
 */
/* ================= auth (PKCE) ================= */
function randStr(n){ const c="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~"; return Array.from(crypto.getRandomValues(new Uint8Array(n)),x=>c[x%c.length]).join(""); }
async function challenge(v){ const d=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v)); return btoa(String.fromCharCode(...new Uint8Array(d))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,""); }
async function login(){
  const v = randStr(64), st = randStr(16); LS.set("ra_ver", v); LS.set("ra_state", st);
  location.href = "https://accounts.spotify.com/authorize?" + new URLSearchParams({ client_id:clientId, response_type:"code", redirect_uri:REDIRECT, scope:SCOPES,
    code_challenge_method:"S256", code_challenge:await challenge(v), state:st });
}
async function fetchTimed(url, opt = {}, ms = 15000){
  if(typeof AbortController !== "function") return fetch(url, opt);
  const ctrl = new AbortController(), tid = setTimeout(() => ctrl.abort(), ms);
  try{ return await fetch(url, { ...opt, signal:ctrl.signal }); }
  finally{ clearTimeout(tid); }
}
async function tokenReq(params){
  const r = await fetchTimed("https://accounts.spotify.com/api/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams(params)});
  const txt = await r.text(); let j = {}; try{ j = txt ? JSON.parse(txt) : {}; }catch{}
  if(!r.ok || !j?.access_token) throw new Error(j?.error_description || j?.error || (r.status + " token error"));
  const exp = clampNum(j.expires_in, 120, 86400, 3600);
  tok = { access_token:j.access_token, refresh_token:j.refresh_token || tok?.refresh_token, expires_at:Date.now() + (exp - 60)*1000 }; LS.set("ra_tok", tok);
}
async function handleRedirect(){
  const u = new URL(location.href), code = u.searchParams.get("code"), err = u.searchParams.get("error");
  if(!code && !err) return; history.replaceState(null, "", REDIRECT);
  const st = LS.get("ra_state"), ver = LS.get("ra_ver"); LS.del("ra_state"); LS.del("ra_ver");
  if(err) throw new Error("Spotify said: " + String(err).slice(0, 80));
  if(!st || !ver || u.searchParams.get("state") !== st) throw new Error("Login state mismatch — try again.");
  await tokenReq({ client_id:clientId, grant_type:"authorization_code", code, redirect_uri:REDIRECT, code_verifier:ver });
  LS.set("ra_scopes", SCOPES);
}
let refreshing = null;
async function refresh(){ if(!tok?.refresh_token) throw new Error("Not logged in");
  refreshing ??= tokenReq({ client_id:clientId, grant_type:"refresh_token", refresh_token:tok.refresh_token }).finally(()=>refreshing=null); return refreshing; }
async function ensureToken(){ if(!tok) throw new Error("Not connected to Spotify — open the menu (O)"); if(Date.now() > tok.expires_at) await refresh(); }
function logout(){ for(const k of ["ra_tok","ra_state","ra_ver","ra_scopes"]) LS.del(k); tok=null; try{player?.disconnect()}catch{} location.reload(); }

/* ================= API helper ================= */
let coolUntil = 0;
/* Spotify's limit is per APP over a rolling 30 s, shared by D and every friend, so requests are spent with care:
   identical GETs in flight share one request; catalog GETs (search, tracks, albums, artists) are kept for 30 min in
   memory; egg lookups are kept on disk for 14 days; background polls step aside when this tab has been busy; an egg
   holds through a short rate limit instead of failing. A click always goes. apiStats() shows what went out. */
const apiFly = new Map(), apiMem = new Map(), apiLog = [], API_MEM_MS = 30*60e3, API_BUSY = 25, sleep = ms => new Promise(r => setTimeout(r, ms));
const apiCatalog = p => /^\/(search|tracks|albums|artists)[/?]/.test(p), apiEggUrl = p => /^\/(tracks\/[A-Za-z0-9]{22}\?market=from_token$|search\?type=track&limit=10&market=from_token&q=track%3A)/.test(p);
const apiRecent = () => { const t = Date.now() - 30000; return apiLog.filter(e => e.t > t).length; };
let apiDisk = null; const apiDiskGet = () => apiDisk ||= plainObj(LS.get("ra_eggc")), apiDiskSave = () => { clearTimeout(apiDiskSave.t); apiDiskSave.t = setTimeout(() => {
  const d = apiDiskGet(), now = Date.now(); for(const k of Object.keys(d)) if(!d[k] || typeof d[k] !== "object" || !Number.isFinite(d[k].at) || now - d[k].at > 14*864e5) delete d[k];
  const ks = Object.keys(d); if(ks.length > 300) ks.sort((a, b) => d[a].at - d[b].at).slice(0, ks.length - 300).forEach(k => delete d[k]); LS.set("ra_eggc", d); }, 1000); };
const apiSlim = j => j?.tracks ? { tracks:{ items:(j.tracks.items || []).filter(Boolean).map(apiSlimT) } } : apiSlimT(j), apiSlimT = t => t && { uri:t.uri, id:t.id, name:t.name, is_playable:t.is_playable, artists:(t.artists || []).map(a => ({ name:a.name, id:a.id })) };
function apiForget(path){ apiMem.delete(path); const d = apiDiskGet(); if(d[path]){ delete d[path]; apiDiskSave(); } }
function apiStats(){ const t = Date.now() - 600e3, by = {}; for(const e of apiLog) if(e.t > t){ const k = e.kind + (e.st === 429 ? " (429)" : ""); by[k] = (by[k] || 0) + 1; }
  return { last30s:apiRecent(), last10min:Object.values(by).reduce((a, b) => a + b, 0), byKind:by, cachedEggs:Object.keys(apiDiskGet()).length, coolingFor:Math.max(0, Math.ceil((coolUntil - Date.now())/1000)) }; }
async function api(path, opt={}){ const { method="GET", pri="user" } = opt, get = method === "GET" && !opt.body;
  if(get && apiCatalog(path)){ const m = apiMem.get(path); if(m && Date.now() - m.at < API_MEM_MS) return m.data;
    if(apiEggUrl(path)){ const d = apiDiskGet()[path]; if(d && Date.now() - d.at < 14*864e5) return d.data; } }
  if(get && apiFly.has(path)) return apiFly.get(path);   /* the same GET already on its way: share it */
  const go = apiSend(path, opt); if(!get) return go;
  apiFly.set(path, go); try{ const data = await go;
    if(apiCatalog(path)){ apiMem.set(path, { at:Date.now(), data }); if(apiMem.size > 200) apiMem.delete(apiMem.keys().next().value);
      if(apiEggUrl(path) && data){ apiDiskGet()[path] = { at:Date.now(), data:apiSlim(data) }; apiDiskSave(); } }
    return data; } finally { apiFly.delete(path); } }
async function apiSend(path, {method="GET", body, retried=false, pri="user"}={}){
  if(pri !== "user"){   /* background and eggs give way; what D clicks never waits here */
    if(Date.now() < coolUntil){ const w = coolUntil - Date.now(); if(pri !== "egg" || w > 15000) throw new Error("Spotify rate limit — wait " + Math.ceil(w/1000) + "s");
      flash("All circuits are busy · holding " + Math.ceil(w/1000) + " s"); await sleep(w + 300); }
    for(let n = 0; apiRecent() >= API_BUSY; n++){ if(pri === "bg" || n > 16) throw new Error("busy: background request skipped"); await sleep(500); } }
  if(Date.now() < coolUntil) throw new Error("Spotify rate limit — wait " + Math.ceil((coolUntil - Date.now())/1000) + "s");
  await ensureToken();
  let url = null;
  if(typeof path === "string" && !path.startsWith("//")){
    const raw = path.startsWith(API + "/") ? path : path.startsWith("/") ? API + path : "";
    try{ const u = raw ? new URL(raw) : null; if(u && u.origin === "https://api.spotify.com" && u.pathname.startsWith("/v1/")) url = u.href; }catch{}
  }
  if(!url) throw new Error("Blocked a request to an unexpected address");
  const r = await fetchTimed(url, { method,
    headers:{ Authorization:"Bearer "+tok.access_token, ...(body?{"Content-Type":"application/json"}:{}) }, body: body ? JSON.stringify(body) : undefined });
  apiLog.push({ t:Date.now(), kind:method + " " + (path.match(/^\/(me\/player\/?[a-z]*|me\/[a-z]+|[a-z]+)/)?.[1] || "?"), st:r.status }); if(apiLog.length > 2000) apiLog.splice(0, 500);
  if(r.status === 401 && !retried){ await refresh(); return apiSend(path,{method,body,retried:true,pri}); }
  if(r.status === 204 || r.status === 202) return null;
  const txt = await r.text(); let data = null; try{ data = txt ? JSON.parse(txt) : null; }catch{}
  if(!r.ok){ if(r.status === 403 && /scope/i.test(data?.error?.message || "")) throw new Error("Reconnect Spotify to unlock this (menu → Spotify setup)");
    if(r.status === 429){ const ra = Math.max(2, Math.min(3600, +r.headers.get("Retry-After") || 5)); coolUntil = Date.now() + ra*1000;
      if(pri === "egg" && ra <= 15 && !retried) return apiSend(path, { method, body, retried:true, pri });   /* an egg holds through a short limit (the wait is at the top) */
      throw new Error("Spotify rate limit — pausing " + ra + "s"); }
    throw new Error(r.status + " " + (data?.error?.message || r.statusText)); }
  return data;
}
const dev = () => (S.deviceId || myDevice) ? "device_id=" + (S.deviceId || myDevice) : "";
/* A message stays up long enough to scroll all the way across (the display shows 25 letters, one step every 160 ms).
   keep = nothing else may take the display until it has: the hidden lines were being cut off by the next ordinary message. */
let marqueeHold = 0;
function flash(msg, keep){ setStat(msg); if(isSpoilerMasked()){ const slm = $("#sl_msg"); if(slm && /^(Spotify rate limit|Reconnect|No |4\d\d|5\d\d|Playback|Browser)/i.test(String(msg))) slm.textContent = String(msg); return; } const now = performance.now(); if(now < marqueeHold && !keep) return;
  marqueeOverride = "*** " + String(msg).toUpperCase() + " ***"; marqueeUntil = now + Math.max(5000, (marqueeOverride.length + 4)*160 + 1200); mpos = 0; if(keep){ marqueeHold = marqueeUntil; titleText = null; } }
async function safe(fn){ try{ await fn(); }catch(e){ console.warn(e); flash(e.message); } }

/* ================= Web Playback SDK ================= */
function loadSDK(){
  window.onSpotifyWebPlaybackSDKReady = () => {
    player = new Spotify.Player({ name:"DayAmp", volume:S.volume/100, getOAuthToken: cb => ensureToken().then(()=>cb(tok.access_token)).catch(()=>{}) });
    player.addListener("ready", ({device_id}) => { myDevice = device_id; flash("DayAmp device ready"); safe(async () => {
      const p = await api("/me/player"); if(p?.is_playing) return;
      const pref = LS.get("ra_dev"); let target = device_id;   // go back to the device you last chose, if it's around
      if(pref && pref !== "browser"){ const j = await api("/me/player/devices"); target = j.devices.find(d => d.name === pref)?.id || device_id; }
      await api("/me/player",{method:"PUT",body:{device_ids:[target],play:false}}); setTimeout(poll,800); }); });
    player.addListener("not_ready", () => flash("Browser device went offline"));
    player.addListener("initialization_error", ({message}) => flash("Browser playback unsupported: "+message));
    player.addListener("authentication_error", ({message}) => flash("Auth error: "+message));
    player.addListener("account_error", () => flash("Spotify Premium is required for playback"));
    player.addListener("playback_error", ({message}) => flash("Playback error: "+message));
    player.addListener("player_state_changed", s => { if(!s) return; const t = s.track_window.current_track;
      applyState({ playing:!s.paused, pos:s.position, dur:s.duration, shuffle:s.shuffle, repeat:["off","context","track"][s.repeat_mode] || "off",
        deviceId:myDevice, deviceName:"DayAmp (this browser)", ctx:s.context?.uri || null, nextId:(n => n ? n.id || idOf(n.uri) : null)(s.track_window.next_tracks?.[0]),
        track: mkTrack(t) }); });
    player.connect();
  };
  const sc = document.createElement("script"); sc.src = "https://sdk.scdn.co/spotify-player.js"; document.head.appendChild(sc);
  document.addEventListener("pointerdown", () => { try{ player?.activateElement(); }catch{} }, {once:true});
}

/* ================= state & polling ================= */
const idOf = u => u ? String(u).split(":").pop() : null;
const httpsUrl = u => typeof u === "string" && /^https:\/\//i.test(u) ? u : undefined;
function mkTrack(t){
  if(!t || typeof t !== "object") return null;
  const im = (t.album?.images || t.images || []).filter(i => httpsUrl(i?.url)).slice().sort((a,b) => (b.height||0)-(a.height||0)),
    ar = (Array.isArray(t.artists) ? t.artists : (t.show ? [t.show] : [])).filter(a => a && typeof a === "object");
  return { name:t.name, artists:ar.map(a=>a.name).filter(Boolean).join(", "), album:t.album?.name, uri:t.uri, id:t.id || idOf(t.uri), art:httpsUrl(im.at(-1)?.url), artBig:httpsUrl(im[0]?.url),
    albumId:t.album?.id || idOf(t.album?.uri), artistId:ar[0]?.id || idOf(ar[0]?.uri), artistName:ar[0]?.name, rel:t.album?.release_date || null };
}
function applyState(p){
  const prev = S.track?.uri; Object.assign(S, p); S.ts = performance.now();
  if(S.track?.uri !== prev){ mpos = 0; highlightCurrent(); onTrackChange(); }
  renderToggles(); updateMedia();
}
function onTrackChange(){
  if(isSpoilerMasked()){
    if(typeof showCover === "function") showCover();
    if(typeof loadLyrics === "function") loadLyrics();
    if(typeof paintHearts === "function") paintHearts();
    return;
  }
  if(cyber.on && cyber.album && S.track){ if(S.ctx === cyber.album || (cyber.opener && S.track.uri === cyber.opener)) cyber.seen = true; else if(cyber.seen) cyberOff(); }   /* stays on through the opener (Halcyon / Voodoo People) and the Hackers playlist */
  if(typeof aScan !== "undefined" && aScan && aPace === "FULL" && playSrc === "atlas" && !aHopping && S.track) setTimeout(() => { if(aScan && aPace === "FULL" && !aHopping) hop(); }, 250);
  if(typeof tEra !== "undefined" && tEra === "WALK" && !tTuning && tuner.year && tunerUris.has(S.track?.uri) && tuner.order[0] !== S.track.uri){ const ny = tYear + 1 <= Y1 ? tYear + 1 : Y0; setTimeout(() => { if(tEra === "WALK" && !tTuning) tune(ny); }, 300); }
  if(typeof fakeTrack === "function") fakeTrack();
  if(typeof mtvTrack === "function") mtvTrack();
  if(typeof glowTrack === "function") glowTrack();
  if(typeof oicTrack === "function") oicTrack();
  try{ if(typeof amNow === "function") amNow(); }catch{}
  if(typeof singChip === "function") singChip();
  if(typeof songKitOnTrackChange === "function") songKitOnTrackChange();
  if(themeName === "chameleon" && !skin.on) chameleon();   /* a loaded .wsz skin was chosen by the user: song changes leave it alone */
  dnaApply();
  if(typeof showCover === "function") showCover();
  if(typeof loadLyrics === "function") loadLyrics();
  checkLiked();
  if(typeof followYear === "function") followYear();
  if(viz) warmNext();
  if(vis.atl && typeof updateHere === "function") updateHere(false, true);
  if(view === "queue" && curLoad) setTimeout(() => { if(view === "queue") curLoad(); }, 900);
}
async function poll(bg){
  if(!tok || loc.on) return;
  try{
    const p = await api("/me/player", bg ? { pri:"bg" } : {});
    if(!p){ if(S.deviceId !== myDevice) applyState({playing:false}); return; }
    const it = p.item;
    if(p.device?.id !== myDevice || !player){
      applyState({ playing:p.is_playing, pos:p.progress_ms||0, dur:it?.duration_ms||0, shuffle:p.shuffle_state, repeat:p.repeat_state, deviceId:p.device?.id, deviceName:p.device?.name||"", ctx:p.context?.uri || null,
        track: mkTrack(it) });
      if(p.device?.volume_percent != null && !volDragging){ S.volume = Math.round(clampNum(p.device.volume_percent, 0, 100, S.volume)); setVolKnob(); }
    } else { S.deviceId = myDevice; S.deviceName = "DayAmp (this browser)"; }
  }catch(e){ if(!/^busy:/.test(e.message)) console.warn(e);
    if(/invalid_grant|revoked/i.test(e.message) && tok){ LS.del("ra_tok"); tok = null; showSetup("Your Spotify session ended — please reconnect."); } }
}
let lastPoll = 0, pollTimer = 0;
/* Between changes the player's state is predictable (curPos counts on its own), so polls are timed, not constant:
   at the moment the song should end, and otherwise every 10 s while another device plays, 30 s while it is paused
   or while this browser is the player (its SDK reports its own changes), 60 s in a hidden tab. Doubled while busy. */
function pollGap(){ const mine = !!(player && S.deviceId && S.deviceId === myDevice); let g = mine ? 30000 : S.playing ? 10000 : 30000;
  if(document.hidden) g = Math.max(g, 60000);
  if(!mine && S.playing && S.dur){ const left = S.dur - curPos() + 1200; if(left > 1500) g = Math.min(g, left); }
  return apiRecent() >= API_BUSY*.6 ? g*2 : g; }
function schedulePoll(){ clearTimeout(pollTimer); pollTimer = setTimeout(async()=>{ lastPoll = Date.now(); await poll(true); schedulePoll(); }, pollGap()); }
document.addEventListener("visibilitychange", () => { if(!document.hidden && tok){ lastPoll = Date.now(); poll(); } });
const curPos = () => Math.min(S.dur, S.pos + (S.playing ? performance.now()-S.ts : 0));

/* ================= transport ================= */
let playTok = 0, playSrc = "list";   // playSrc: who started what's on air ("atlas" = the genre map itself)
const ctl = {
  play:  () => safe(async()=>{ if(S.deviceId===myDevice && player) await player.resume(); else await api("/me/player/play?"+dev(),{method:"PUT"}); S.playing=true; S.ts=performance.now(); }),
  pause: () => safe(async()=>{ if(S.deviceId===myDevice && player) await player.pause(); else await api("/me/player/pause?"+dev(),{method:"PUT"}); S.pos=curPos(); S.playing=false; }),
  stop:  () => safe(async()=>{ await ctl.pause(); await api("/me/player/seek?position_ms=0&"+dev(),{method:"PUT"}); S.pos=0; S.ts=performance.now(); }),
  /* Next asks Spotify to skip. On some playlists (other people's, mostly) the skip is refused or silently does nothing while
     the queue still lists what comes next; then the first song of the queue is started by name, in the same playlist when
     Spotify allows it. That is what one would do by hand in the QUEUE tab. */
  next:  () => safe(async()=>{ const was = S.track?.uri, src = playSrc; let refused = false;
    try{ await api("/me/player/next?"+dev(),{method:"POST"}); }catch(e){ if(/Not connected/.test(e.message)) throw e; refused = true; }
    setTimeout(poll, 500);
    setTimeout(async()=>{ try{ await poll(); if(!was || S.track?.uri !== was) return;
        const j = await api("/me/player/queue"), t = (j?.queue || []).find(x => x && x.uri && x.uri !== was); if(!t) return;
        const c = S.ctx; if(!(c && /^spotify:(playlist|album):/.test(c) && await ctl.playCtx({ context_uri:c, offset:{ uri:t.uri } }, src, true))) await ctl.playCtx({ uris:[t.uri] }, src, true);
        setTimeout(poll, 500); }catch{} }, refused ? 300 : 1500); }),
  prev:  () => safe(()=>api("/me/player/previous?"+dev(),{method:"POST"}).then(()=>setTimeout(poll,500))),
  seek:  ms => safe(async()=>{ await api("/me/player/seek?position_ms="+Math.round(ms)+"&"+dev(),{method:"PUT"}); S.pos=ms; S.ts=performance.now(); }),
  shuffle: (force) => safe(async()=>{ const v = force ?? !S.shuffle; await api("/me/player/shuffle?state="+v+"&"+dev(),{method:"PUT"}); S.shuffle=v; renderToggles(); }),
  repeat:  () => safe(async()=>{ const o=["off","context","track"], v=o[(o.indexOf(S.repeat)+1)%3]; await api("/me/player/repeat?state="+v+"&"+dev(),{method:"PUT"}); S.repeat=v; renderToggles(); }),
  /* Start something. The chosen device can have gone away (a phone asleep, a closed app): Spotify then answers 404, or
     accepts and plays nothing. Either way fall back to this browser once, and say so if nothing started at all. */
  playCtx: (body, src, quiet, exact) => (quiet ? fn => fn().catch(e => { playErr = String(e?.message || e); return false; }) : safe)(async()=>{ playSrc = src || "list"; const d = S.deviceId || myDevice; if(!d) throw new Error("No device — open Spotify somewhere or wait for the DayAmp device");
    const before = S.track?.uri, want = body.uris ? body.uris[0] : body.offset?.uri, me = ++playTok;
    const send = dev => api("/me/player/play?device_id="+dev,{method:"PUT",body});
    const same = () => exact && eggKey(S.track?.name).slice(0, 12) === eggKey(exact.name).slice(0, 12);   /* another release of the same song is fine */
    const started = () => S.playing && (!want || S.track?.uri === want || (S.track?.uri !== before && (!exact || same())));
    const wrong = () => exact && S.track?.uri && S.track.uri !== before && S.track.uri !== want && !same();   /* Spotify skipped it and started something else */
    const miss = () => { playErr = "Spotify skipped it and played \u201c" + (S.track?.name || "something else") + "\u201d instead"; return false; };
    const wait = async ms => { await new Promise(r => setTimeout(r, ms)); await poll(); };
    let used = d;
    try{ await send(d); }
    catch(e){ if(!/^(404|502|503) /.test(e.message) || !myDevice || d === myDevice) throw e; used = myDevice; await send(myDevice); flash("That device is gone — playing in this browser"); }
    await wait(700); if(me !== playTok || started()) return true; if(wrong()) return miss();
    await wait(2000); if(me !== playTok || started()) return true; if(wrong()) return miss();
    if(used !== myDevice && myDevice){ await send(myDevice); flash("No answer from " + (S.deviceName || "that device") + " — playing in this browser"); await wait(900); if(me !== playTok || started()) return true; }
    if(quiet){ playErr = "Spotify took the request but nothing started on " + (S.deviceName || "the device"); return false; } flash("Spotify did not start it — try again, or pick a device (DEVICE)"); })
};
let playErr = "";   /* the last quiet play's failure, for an egg to show */
$("#b_play").onclick = ctl.play; $("#b_pause").onclick = () => S.playing ? ctl.pause() : ctl.play();
$("#b_stop").onclick = ctl.stop; $("#b_next").onclick = ctl.next; $("#b_prev").onclick = ctl.prev;
$("#shuf").onclick = () => ctl.shuffle(); $("#rep").onclick = ctl.repeat;
$("#b_ej").onclick = () => { showWin("pl",true); setView("lists"); };
function renderToggles(){ $("#shuf").classList.toggle("on", !!S.shuffle); const r = $("#rep"); r.classList.toggle("on", S.repeat !== "off"); r.textContent = S.repeat === "track" ? "REP1" : "REP"; }
function nudgeVol(d){ S.volume = Math.max(0, Math.min(100, S.volume + d)); setVolKnob(); flashTitle("VOLUME: "+S.volume+"%"); clearTimeout(volTimer); volTimer = setTimeout(sendVol, 200); }
document.addEventListener("keydown", e => {
  if(e.defaultPrevented) return;
  if(e.key === "Escape"){
    const mOpen = $("#menu")?.style?.display === "block", sOpen = $("#setup")?.classList?.contains("show");
    if(mOpen){ e.preventDefault(); e.stopPropagation(); if(typeof menuClose === "function") menuClose(); else $("#menu").style.display = "none"; return; }
    if(sOpen){
      e.preventDefault(); e.stopPropagation();
      const closeTog = (boxSel, btnSel) => { const b = $(boxSel); if(b && !b.hidden){ $(btnSel)?.click(); return true; } return false; };
      if(closeTog("#vp_opts_box", "#vp_opts_tog") || closeTog("#vp_songs_box", "#vp_songs_tog") || closeTog("#vp_eng_box", "#vp_eng_tog")) return;
      closeSetupModal(); return;
    }
    if($("#snghelp") && !$("#snghelp").hidden && typeof singHelp === "function"){ e.preventDefault(); e.stopPropagation(); singHelp(false); return; }
    e.target.blur?.(); if(vis.amap) showWin("amap", false); return;
  }   /* one Esc, one thing: menu, dialog (with cleanup), sing help, then map */
  if(isEditableTarget(e.target)) return;
  const k = e.key.toLowerCase(), map = { z:"b_prev", x:"b_play", c:"b_pause", v:"b_stop", b:"b_next" };
  if(e.ctrlKey || e.metaKey){ if(k === "d"){ e.preventDefault(); toggleDouble(); } return; }
  /* While any menu, modal dialog, Arcade Select, or stage mode is active, suppress global player/navigation hotkeys except ArrowUp/ArrowDown volume nudges. */
  const mOpen = $("#menu")?.style?.display === "block";
  const inModal = $("#setup")?.classList?.contains("show") || $("#mgf_select_modal")?.classList?.contains?.("show");
  const inStageLock = typeof document !== "undefined" && (document.body?.classList?.contains("dgstage") || document.body?.classList?.contains("mgfight"));
  if((mOpen || inModal || inStageLock) && k !== "arrowup" && k !== "arrowdown") return;
  if(typeof partyStage === "object" && partyStage?.mounted && $("#setup")?.classList?.contains("show") && (!partyStage.wrapId || $("#" + partyStage.wrapId)) && k !== "arrowup" && k !== "arrowdown") return;
  if(typeof vpSt === "object" && vpSt && (vpSt.stage || (vpSt.open && $("#setup")?.classList?.contains("show") && $("#vp_keys"))) && k !== "arrowup" && k !== "arrowdown") return;
  if(e.shiftKey && k === "t"){ e.preventDefault(); if(typeof toggleTV === "function") toggleTV(); else enterTV(); return; }
  if(map[k]){ const b=$("#"+map[k]); b.classList.add("down"); setTimeout(()=>b.classList.remove("down"),120); b.click(); }
  else if(k === " "){ e.preventDefault(); S.playing ? ctl.pause() : ctl.play(); }
  else if(k === "arrowleft" || k === "arrowright"){ e.preventDefault(); if(S.dur) ctl.seek(Math.max(0, Math.min(S.dur-1000, curPos() + (k === "arrowleft" ? -5000 : 5000)))); }
  else if((k === "arrowup" || k === "arrowdown") && e.target.id !== "list" && e.target.id !== "lyrlist"){ e.preventDefault(); nudgeVol(k === "arrowup" ? 5 : -5); }
  else if(k === "s") ctl.shuffle(); else if(k === "r") ctl.repeat();
  else if(typeof idle === "boolean" && idle){ if(k === "]") (typeof stepBackdrop === "function" ? stepBackdrop(1, { source:"keyboard" }).catch(() => {}) : typeof stepPreset === "function" && stepPreset(1)); else if(k === "[") (typeof stepBackdrop === "function" ? stepBackdrop(-1, { source:"keyboard" }).catch(() => {}) : typeof stepPreset === "function" && stepPreset(-1)); return; }
  else if(k === "l") toggleLike();
  else if(k === "y") showWin("lyr"); else if(k === "k") setKara(!kara);
  else if(k === "j"){ e.preventDefault(); openJump(); }
  else if(k === ","){ e.preventDefault(); openSettings(); }
  else if(k === "q"){ showWin("pl", true); setView("queue"); }
  else if(k === "/"){ e.preventDefault(); showWin("pl", true); $("#q").focus(); }
  else if(k === "?") showKeys();
  else if(k === "g") showWin("atl"); else if(k === "home") resetLayout(); else if(k === "t") nextTheme(); else if(k === "m") showWin("viz");
  else if(k === "]") (typeof stepBackdrop === "function" ? stepBackdrop(1, { source:"keyboard" }).catch(() => {}) : stepPreset(1)); else if(k === "[") (typeof stepBackdrop === "function" ? stepBackdrop(-1, { source:"keyboard" }).catch(() => {}) : stepPreset(-1));
});
