"use strict";
/* DayAmp music discovery & words: Chrono Tuner radio dial, Album Art,
 * LRCLIB synced lyrics + Karaoke overlay, and Noise Atlas genre map.
 */
/* ================= Chrono Tuner: a radio dial across time ================= */
const Y0 = 1950, Y1 = new Date().getFullYear();
const T_ERAS = [["ALL", Y0, Y1], ["50s", 1950, 1959], ["60s", 1960, 1969], ["70s", 1970, 1979], ["80s", 1980, 1989], ["90s", 1990, 1999], ["00s", 2000, 2009], ["10s", 2010, 2019], ["20s", 2020, Y1], ["WALK", Y0, Y1]];
let tYear = Math.round(clampNum(LS.get("ra_year"), Y0, Y1, 1997)), tDeep = false, tMore = !!LS.get("ra_tmore"), tGen = false;
const rawEra = LS.get("ra_tera"); let tEra = T_ERAS.some(e => e[0] === rawEra) ? rawEra : "ALL", tBusy = 0;
const eraInfo = () => T_ERAS.find(e => e[0] === tEra) || T_ERAS[0];
const dc = $("#dial").getContext("2d"), dialW = () => $("#dial").clientWidth || 259, yx = y => 10 + (y-Y0)/(Y1-Y0)*(dialW() - 20);   /* the dial is as wide as its window */
function drawDial(){ const cv = dc.canvas, DW = cv.clientWidth || 259, DH = cv.clientHeight || 50; if(cv.width !== DW || cv.height !== DH){ cv.width = DW; cv.height = DH; }
  const v = Math.max(1, Math.min(2.4, DH/50)), tw = v > 1.5 ? 2 : 1;   /* a taller dial scales its scale up, so the middle is not left empty */
  dc.clearRect(0,0,DW,DH); dc.font = Math.round(8*Math.min(v, 1.75)) + "px monospace"; dc.textAlign = "center";
  const ei = eraInfo();
  if(ei[0] !== "ALL" && ei[0] !== "WALK"){ const x0 = yx(ei[1]), x1 = yx(Math.min(Y1, ei[2])); dc.fillStyle = "rgba(229,193,102,.16)"; dc.fillRect(x0, 2, Math.max(4, x1 - x0), DH - 4); }
  for(let y=Y0;y<=Y1;y++){ const x = Math.round(yx(y)), big = y%10===0, mid = y%5===0; dc.fillStyle = big ? T.on : T.dim === T.lcd ? T.on : T.off;
    dc.fillRect(x, Math.round(18*v), big ? tw : 1, Math.round((big ? 14 : mid ? 9 : 5)*v)); if(big){ dc.fillStyle = T.on; dc.fillText("'" + String(y).slice(2), x, Math.round(12*v)); } }
  const ff = foundGet(); dc.fillStyle = T.acc;
  for(const k of Object.keys(ff)) if(/^TUNE:\d{4}$/.test(k)){ const y = +k.slice(5); if(y >= Y0 && y <= Y1) dc.fillRect(Math.round(yx(y)) - 1, Math.round(35*v), 2, 2); }
  dc.fillStyle = T.dim; for(let x=4;x<DW-4;x+=3) dc.fillRect(x, DH - Math.round(12*v) + Math.round((Math.sin(x*.7+tYear)*2+Math.sin(x*.23)*3)*v), 1, Math.round(4*v));
  const nx = Math.round(yx(tYear)); dc.fillStyle = T.acc; dc.fillRect(nx-1, 2, 3, DH-4); dc.fillStyle = "#e02010"; dc.fillRect(nx, 2, 1, DH-4);
  $("#tyear").textContent = Math.round(tYear);
}
const tStat = t => $("#tstat").textContent = t;
/* The needle follows what's playing. A song from a playlist, an album or a search (anything the tuner itself did not
   put on air) glides the dial to its release year and shows the date. It never retunes: nothing new starts playing. */
const relCache = new Map(), MON = ["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"];
let tunerUris = new Set(), tTuning = 0, followTok = 0;
const relText = r => { const [y, m, d] = r.split("-"); return (d ? +d + " " : "") + (m ? MON[+m-1] + " " : "") + y; };
/* A song on a later compilation or remaster carries that release's date. Look for the same title by the same artist and
   take the earliest release Spotify has: one search per song, remembered in this browser. */
const yrCache = new Map(Object.entries(plainObj(LS.get("ra_years2")))), artKey = n => String(n || "").toLowerCase().replace(/&/g, " and ").replace(/^the\s+/, "").replace(/[^a-z0-9]/g, ""),
  reissue = t => t?.album?.album_type === "compilation" || /remaster|re-master|anniversary|deluxe|greatest hits|best of|collection|essential|anthology|\blive\b|re-?recorded|\b(19|20)\d\d (version|mix)\b/i.test(String(t?.name) + " " + String(t?.album?.name)),
  baseName = n => String(n).split(" - ")[0].replace(/\s*[\(\[].*$/, "").toLowerCase().replace(/[^a-z0-9]/g, "");
async function firstRelease(t){
  const key = t.id || t.uri; if(yrCache.has(key)) return yrCache.get(key);
  const nm = String(t.name).split(" - ")[0].replace(/\s*[\(\[].*$/, "").replace(/"/g, "").trim(), ar = String(t.artistName || "").replace(/"/g, ""); if(!nm || !ar) return null;
  const q = "/search?type=track&limit=10&q=" + encodeURIComponent('track:"' + nm + '" artist:"' + ar + '"'), want = baseName(t.name), wa = artKey(t.artistName); let best = null;
  for(const off of [0, 10]){   /* two pages: compilations crowd the original off the first (e.g. "The Beat Goes On" read 1995) */
    const j = await api(q + (off ? "&offset=" + off : "")).catch(() => null), items = j?.tracks?.items || [];
    for(const x of items){ const d = x?.album?.release_date; if(!d || !/^(19|20)\d\d/.test(d) || baseName(x.name) !== want || !(x.artists || []).some(a => artKey(a.name) === wa)) continue; if(!best || d < best) best = d; }
    if(items.length < 10) break; }
  yrCache.set(key, best); if(yrCache.size > 800) yrCache.delete(yrCache.keys().next().value); LS.set("ra_years2", Object.fromEntries(yrCache)); return best;
}
/* The tuner is a radio, so it does not stop after ten songs: when the last one of a batch comes on, another batch from the
   same year is drawn (songs not yet heard this session) and queued behind it. It ends when you play something else. */
const tuner = { order:[], heard:new Set(), filling:false, year:0, deep:false };
/* songs from a year not heard yet this session, reissues out; supports deep crate-digging (popularity <= 58 preferred) and Year × Genre crossover */
const tunerGenre = () => tGen ? (aCur?.n || aHere[0]?.n || "") : "";
async function tunerPick(year, deep, n, genre = tunerGenre(), apiOpts){
  const qStr = genre ? `year:${year} genre:"${genre}"` : "year:" + year;
  const q = "/search?type=track&limit=10&q=" + encodeURIComponent(qStr);
  let fresh = [], deepPool = [];
  const pages = Math.max(3, Math.ceil(n/8) + (deep ? 2 : 0));
  for(let tries = 0; tries < pages && (deep ? deepPool.length : fresh.length) < n; tries++){
    const off = genre ? tries*10 : Math.floor(Math.random()*(deep ? 320 : 120)) + (deep ? 60 : 0);
    let j = null; try{ j = await api(q + "&offset=" + off, apiOpts); }catch{}
    const items = (j?.tracks?.items || []).filter(Boolean);
    if(!items.length && off > 0 && tries === 0) try{ j = await api(q, apiOpts); }catch{}
    for(const x of (j?.tracks?.items || []).filter(Boolean)){
      if(reissue(x) || tuner.heard.has(x.uri) || fresh.some(f => f.uri === x.uri)) continue;
      fresh.push(x);
      if((x.popularity ?? 50) <= 58) deepPool.push(x);
    }
  }
  const src = deep && deepPool.length >= Math.min(4, n) ? deepPool : fresh;
  return src.sort(() => Math.random() - .5).slice(0, n);
}
/* The tuner keeps its own play list and never uses Spotify's queue: that queue is first-in first-out and outlives a year
   change, so an old year's songs sat ahead of the new ones. Adding songs plays
   [this song, the rest of the list, the new ones] from the same spot, and stays paused if it was paused. */
async function tunerAdd(xs){ const cur = S.track?.uri || null, i = cur ? tuner.order.indexOf(cur) : -1, rest = i >= 0 ? tuner.order.slice(i + 1) : [];
  const add = [...new Set(xs.map(x => x.uri))].filter(u => u !== cur && !rest.includes(u)); if(!add.length) return 0;
  const uris = [...(cur ? [cur] : []), ...rest, ...add].slice(0, 300), wasPlaying = S.playing, pos = Math.max(0, Math.round(curPos()));
  const r = await ctl.playCtx(cur ? { uris, offset:{ position:0 }, position_ms:pos } : { uris }, null, true);
  if(r === false) throw new Error(playErr || "Spotify would not take them");
  if(cur && !wasPlaying) await ctl.pause();
  for(const u of add){ tunerUris.add(u); tuner.heard.add(u); } tunerUris.add(cur); tuner.order = uris;
  if(tuner.heard.size > 600) tuner.heard = new Set([...tuner.heard].slice(-300));
  return add.length; }
async function tunerFeed(t){
  if(!t || tuner.filling || !tunerUris.has(t.uri) || tuner.order[tuner.order.length - 1] !== t.uri) return; tuner.filling = true;
  try{ const got = await tunerPick(tuner.year, tuner.deep, 8); if(tunerUris.has(S.track?.uri) && S.track?.uri === t.uri) await tunerAdd(got); }catch{} tuner.filling = false;
}
async function followYear(){
  if(isSpoilerMasked()) return;
  const t = S.track, dial = $("#dial"), me = ++followTok; tunerFeed(t);
  if(t?.local){ tStat("A FILE FROM THIS PC · ITS YEAR ISN'T LOOKED UP"); return; }
  if(!t || !t.albumId || dial._d || tTuning || tunerUris.has(t.uri)) return;
  let rel = t.rel || relCache.get(t.albumId);
  if(!rel){ try{ rel = (await api("/albums/" + encodeURIComponent(t.albumId)))?.release_date; }catch{ return; } if(rel) relCache.set(t.albumId, rel); }
  const copyY = +String(rel || "").slice(0,4); let first = null; try{ first = await firstRelease(t); }catch{}
  if(first && +first.slice(0,4) < copyY) rel = first;
  const y = +String(rel || "").slice(0,4);
  if(!(y > 0) || me !== followTok || S.track?.uri !== t.uri || dial._d || tTuning || isSpoilerMasked()) return;
  const from = tYear, to = Math.max(Y0, Math.min(Y1, y)), t0 = performance.now(), busy = tBusy;
  const step = () => { if(me !== followTok || busy !== tBusy || isSpoilerMasked()) return; const k = document.hidden ? 1 : Math.min(1, (performance.now()-t0)/700), e = 1-Math.pow(1-k,3);
    tYear = Math.round(from + (to-from)*e); drawDial();
    if(k < 1) return requestAnimationFrame(step);
    $("#tyear").textContent = y; tStat("ON AIR · " + relText(rel) + (y < copyY ? " · THIS COPY " + copyY : t.album ? " · " + t.album.toUpperCase() : "")); };
  step();
}
async function tune(y){
  tYear = Math.max(Y0, Math.min(Y1, Math.round(y))); LS.set("ra_year", tYear); drawDial();
  const gn = tunerGenre(), wantN = tMore ? 26 : 10;
  tStat("LOCKING ON TO " + tYear + (gn ? " × " + gn.toUpperCase() : "") + (tDeep ? " · DEEP" : "") + "…");
  const me = ++tBusy; tTuning++; if(tYear === 1981 && !gn) mtvViz();
  const tn = tuneTurn[tYear] = (tuneTurn[tYear] || 0) + 1, again = !gn && tn % 2 === 0 && AGAIN["TUNE:" + tYear];
  { const line = again ? again.line : eggYear(tYear); if(line) setTimeout(() => flash(line, true), 2500); eggFound("TUNE:" + tYear); if(again) eggFound("TUNE:" + tYear + "-again"); }
  try{
    let items = await tunerPick(tYear, tDeep, wantN, gn);
    if(!items.length){
      const q = "/search?type=track&limit=10&q=" + encodeURIComponent(gn ? `year:${tYear} ${gn}` : "year:" + tYear);
      const j = await api(q); const all = (j.tracks?.items || []).filter(Boolean), fresh = all.filter(t => !reissue(t));
      items = (fresh.length ? fresh : all).sort(() => Math.random() - .5);
    }
    if(me !== tBusy) return;
    if(!items.length) throw new Error("Dead air in " + tYear + (gn ? " (" + gn + ")" : ""));
    const yrows = !gn ? (again ? [again.song] : YEAR_SONGS[tYear]) : null, songs = yrows ? await yearSongs(tYear, yrows) : []; if(me !== tBusy) return;
    if(songs[0]){ const k = items.findIndex(t => t.uri === songs[0].uri); if(k >= 0) items.splice(k, 1); items.unshift(songs[0]); }
    view = "tuner"; markView(""); stack = []; curLoad = null; nextUrl = null; moreFn = null; $("#q").value = "";
    const title = `Chrono Tuner — ${tYear}` + (gn ? ` × ${gn}` : "") + (tDeep ? " (deep crate)" : "") + ` · ${items.length} tracks`;
    renderRows(items.map(t => trackRow(t, playRows)), title);
    if(tMore) showWin("pl", true);
    tunerUris = new Set(items.map(t => t.uri)); tuner.order = items.map(t => t.uri); tuner.year = tYear; tuner.deep = tDeep; for(const u of tuner.order) tuner.heard.add(u);
    const rest = items.slice(1).map(t => t.uri); let played = false;
    for(let i = 0; i < songs.length && !played; i++){ if(me !== tBusy) return;   /* the year's song first; if Spotify skips it, the next match, with the year behind it */
      if(i){ items[0] = songs[i]; tunerUris.add(songs[i].uri); tuner.order[0] = songs[i].uri; }
      played = await ctl.playCtx({ uris:[songs[i].uri, ...rest] }, null, true, songs[i]) !== false; }
    if(!songs.length) await ctl.playCtx({ uris: items.map(t => t.uri) });
    else if(!played){ flash("Spotify would not play \u201c" + yrows[0][0] + "\u201d here: " + playErr.slice(0, 80), true); if(me === tBusy) await ctl.playCtx({ uris:rest }); }
    tStat(tYear + (gn ? " × " + gn.toUpperCase() : "") + (tDeep ? " · DEEP" : "") + " · " + items.length + " SIGNALS" + (tEra === "WALK" ? " · WALK" : ""));
  }catch(e){ tStat("NO SIGNAL — " + String(e.message).toUpperCase()); }
  finally{ tTuning--; }
  setTimeout(() => setStatic(0), 500);
}
{ const d = $("#dial"); const yr = e => { const r = d.getBoundingClientRect(); const DW = dialW(), k = r.width/(d.offsetWidth || 1); return Math.max(Y0, Math.min(Y1, Y0 + ((e.clientX-r.left)/k - d.clientLeft - 10)/(DW-20)*(Y1-Y0))); };
  const cancel = () => { if(!d._d) return; d._d = false; setStatic(0); drawDial(); };
  d.addEventListener("pointerdown", e => { initAudio(); d.setPointerCapture(e.pointerId); d._d = true; tBusy++; setStatic(.1); tYear = Math.round(yr(e)); tStat("~ ~ ~ TUNING ~ ~ ~"); drawDial(); });
  d.addEventListener("pointermove", e => { if(!d._d) return; const y = Math.round(yr(e)); if(y !== tYear){ tYear = y; drawDial(); setStatic(.06 + Math.random()*.08); } });
  d.addEventListener("pointerup", () => { if(!d._d) return; d._d = false; tune(tYear); });
  d.addEventListener("pointercancel", cancel);
  d.addEventListener("lostpointercapture", cancel); }
{ let wt = 0; $("#dial").addEventListener("wheel", e => { e.preventDefault(); initAudio(); tBusy++; tYear = Math.max(Y0, Math.min(Y1, tYear + (e.deltaY < 0 ? 1 : -1))); drawDial(); setStatic(.08); tStat("~ ~ ~ TUNING ~ ~ ~");
  clearTimeout(wt); wt = setTimeout(() => tune(tYear), 700); }, { passive:false }); }
/* MORE: toggleable expanded crate mode (shows 25+ songs in Playlist on every tune/scan); when toggled on while listening,
   also appends 12 more songs right away so you can see them in the Playlist window! Right-click always pulls +10 immediately. */
async function tunerMore(){ const y = Math.round(tYear); if(!tok){ tStat("NO SIGNAL — CONNECT SPOTIFY"); return; } if(tuner.filling) return; tuner.filling = true; tStat("PULLING MORE FROM " + y + "…");
  try{ const got = await tunerPick(y, tDeep, 12), n = await tunerAdd(got);
    if(got.length && view === "tuner"){ appendRows(got.map(t => trackRow(t, playRows))); showWin("pl", true); }
    if(!tuner.year){ tuner.year = y; tuner.deep = tDeep; } tStat(n ? "+" + n + " MORE FROM " + y + " ADDED" : "NO MORE SIGNALS FROM " + y); }
  catch(e){ tStat("NO SIGNAL — " + String(e?.message || e).toUpperCase().slice(0, 40)); } finally{ tuner.filling = false; } }
const paintTMore = () => { $("#t_more").classList.toggle("on", tMore); };
paintTMore();
$("#t_more").onclick = () => { tMore = !tMore; LS.set("ra_tmore", tMore); paintTMore();
  tStat(tMore ? "MORE ON · EXPANDED CRATE IN PLAYLIST" : "MORE OFF · 10-TRACK TUNING");
  if(tMore && tok && tuner.year) tunerMore(); };
$("#t_more").oncontextmenu = e => { e.preventDefault(); tunerMore(); };
const paintEra = () => { $("#t_era").textContent = tEra; $("#t_era").classList.toggle("on", tEra !== "ALL"); drawDial(); };
paintEra();
$("#t_era").onclick = () => { const i = T_ERAS.findIndex(e => e[0] === tEra); tEra = T_ERAS[(i + 1) % T_ERAS.length][0]; LS.set("ra_tera", tEra); paintEra();
  tStat(tEra === "WALK" ? "TIME-WALK · +1 YEAR EVERY TRACK" : tEra === "ALL" ? "ERA: ALL YEARS (1950–" + Y1 + ")" : "ERA LOCKED: " + tEra.toUpperCase()); };
$("#t_gen").onclick = function(){ tGen = !tGen; this.classList.toggle("on", tGen);
  if(tGen && !tunerGenre()){ showWin("atl", true); tStat("PICK A GENRE ON NOISE ATLAS FOR ×GEN"); return; }
  tStat(tGen ? "YEAR × " + tunerGenre().toUpperCase() + " LOCKED" : "ALL GENRES");
  if(tok) tune(tYear); };
$("#t_dn").onclick = () => { setStatic(.08); tune(tYear-1); }; $("#t_up").onclick = () => { setStatic(.08); tune(tYear+1); };
function paintHiss(){ const b = $("#t_hiss"); b.classList.toggle("on", hiss !== "off"); b.textContent = hiss === "full" ? "HISS+" : "HISS"; }
$("#t_hiss").onclick = () => { hiss = HISS[(HISS.findIndex(h => h[0] === hiss) + 1) % HISS.length][0]; LS.set("ra_hiss", hiss); paintHiss(); initAudio();
  tStat(hiss === "off" ? "STATIC OFF — SILENT TUNING" : "STATIC " + hiss.toUpperCase()); if(hiss !== "off"){ setStatic(.1); setTimeout(() => setStatic(0), 450); } else if(ac) staticGain.gain.setTargetAtTime(0, ac.currentTime, .03); };
paintHiss();
$("#t_deep").onclick = function(){ tDeep = !tDeep; this.classList.toggle("on", tDeep);
  tStat(tDeep ? "DEEP CRATE ON · RE-TUNING " + tYear + "…" : "DEEP CRATE OFF · HITS & STANDARDS");
  if(tok){ setStatic(.07); tune(tYear); } };
$("#t_scan").onclick = () => { initAudio(); setStatic(.1); const ei = eraInfo(), lo = ei[1], hi = Math.min(Y1, ei[2]);
  tStat("~ ~ ~ SCANNING " + (ei[0] === "ALL" || ei[0] === "WALK" ? "" : ei[0] + " ") + "~ ~ ~");
  const from = tYear, to = lo + Math.floor(Math.random()*(hi - lo + 1)), t0 = performance.now(), me = ++tBusy;
  const step = () => { if(me !== tBusy) return; const k = Math.min(1, (performance.now()-t0)/1200), e = 1-Math.pow(1-k,3);
    tYear = Math.round(from + (to-from)*e + Math.sin(k*22)*(1-k)*5); tYear = Math.max(Y0, Math.min(Y1, tYear)); drawDial(); k < 1 ? requestAnimationFrame(step) : tune(to); }; step(); };

/* ================= album art ================= */
function showCover(){ const c = $("#cover"), u = S.track?.artBig; c.innerHTML = "";
  if(isSpoilerMasked()){
    const box = document.createElement("div"); box.className = "cover_idle sl_cover_shield";
    const disc = document.createElement("div"); disc.className = "cv_disc"; disc.appendChild(document.createElement("i"));
    const tag = document.createElement("div"); tag.className = "cv_tag"; tag.textContent = "MYSTERY TRACK";
    const sub = document.createElement("div"); sub.className = "cv_sub"; sub.textContent = "Dayless spoiler shield active";
    box.append(disc, tag, sub);
    c.appendChild(box);
    c.title = "Album art hidden during Dayless round";
    return;
  }
  if(u){ const i = new Image(); i.alt = ""; i.src = u; c.appendChild(i); }
  else {
    const box = document.createElement("div"); box.className = "cover_idle";
    const disc = document.createElement("div"); disc.className = "cv_disc"; disc.appendChild(document.createElement("i"));
    const tag = document.createElement("div"); tag.className = "cv_tag";
    const sub = document.createElement("div"); sub.className = "cv_sub";
    if(S.track){
      tag.textContent = (S.track.name || "NOW PLAYING").slice(0, 28);
      sub.textContent = S.track.local ? (S.track.artists || "Local audio") : ((S.track.artists || "Now playing") + " · Click for album");
    } else {
      tag.textContent = "DAYAMP";
      sub.textContent = "Drop MP3/FLAC/MID · Click to open files";
    }
    box.append(disc, tag, sub);
    c.appendChild(box);
  }
  if(S.track){
    const fav = typeof isTrackFavorited === "function" ? isTrackFavorited(S.track) : false;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.id = "cover_like";
    btn.className = "cv_like" + (fav ? " on" : "");
    btn.textContent = fav ? "♥" : "♡";
    btn.title = fav ? "Remove from Favorites (L)" : "Save to Favorites (L)";
    btn.setAttribute("aria-label", btn.title);
    btn.setAttribute("aria-pressed", fav ? "true" : "false");
    btn.onclick = e => {
      e?.stopPropagation?.();
      e?.preventDefault?.();
      if(typeof toggleTrackFavorite === "function") toggleTrackFavorite(S.track);
      else if(typeof toggleLike === "function") toggleLike();
    };
    c.appendChild(btn);
  }
  c.title = S.track ? (S.track.albumId ? "Open album: " + (S.track.album || "") : "Track info: " + (S.track.name || "")) : "Drop audio files or click to browse local music"; }
$("#cover").onclick = () => { if(isSpoilerMasked()) return; return S.track ? moreFrom() : typeof locPick === "function" && locPick(false); };

/* ================= lyrics (from LRCLIB, a free community lyrics database — Spotify's API has none) ================= */
const lyrCache = new Map(); let lyr = null, lyrFor = null, lyrIdx = -1, lyrOff = 0, lyrHold = 0, lyrAbort = null, kara = LS.get("ra_kara") !== false;   /* on by default (D) */
const lyrStat = t => $("#lyrstat").textContent = t;
function parseLRC(s){
  const out = []; let offsetMs = 0;
  const clean = String(s ?? "").replace(/^\uFEFF/, "");
  for(const rawLn of clean.split(/\r?\n/)){
    const om = /^\[offset\s*:\s*([+-]?\d+)\s*\]$/i.exec(rawLn.trim());
    if(om){ offsetMs = Math.max(-60000, Math.min(60000, +om[1] || 0)); continue; }
    const tags = [...rawLn.matchAll(/\[(\d+):(\d+(?:[.:]\d+)?)\]/g)]; if(!tags.length) continue;
    const text = rawLn.replace(/\[[^\]]*\]/g, "").trim();
    for(const m of tags) out.push({ raw:(+m[1]*60 + parseFloat(m[2].replace(":", ".")))*1000, text });
  }
  // Standard LRC [offset:+ms] shifts lines earlier by +ms (negative delays them).
  return out.map(x => ({ t:Math.max(0, x.raw - offsetMs), text:x.text })).sort((a,b) => a.t - b.t);
}
async function fetchLyrics(t, durMs, signal){
  const clean = s => s.replace(/\s+[-–(\[][^-–(\[]*\b(remaster(ed)?|live|version|edit|mono|stereo|deluxe|feat\.?|with|bonus|anniversary|mix|single)\b.*$/i, "").trim();
  const artist = t.artists.split(",")[0].trim(), dur = Math.round(durMs/1000);
  const g = async u => { const r = await fetch("https://lrclib.net/api/" + u, { credentials:"omit", referrerPolicy:"no-referrer", signal }); if(r.status === 404) return null; if(!r.ok) throw new Error("lyrics server " + r.status); return r.json(); };
  const has = h => h && (h.syncedLyrics || h.plainLyrics || h.instrumental);
  let hit = await g("get?" + new URLSearchParams({ track_name:t.name, artist_name:artist, album_name:t.album || "", duration:dur }));
  if(!has(hit) || !hit.syncedLyrics){ const list = (await g("search?" + new URLSearchParams({ track_name:clean(t.name), artist_name:artist })) || []).filter(has);
    const off = h => Math.abs((h.duration || 0) - dur), best = list.filter(h => h.syncedLyrics && off(h) <= 4).sort((a,b) => off(a)-off(b))[0];
    hit = best || (has(hit) ? hit : list.sort((a,b) => off(a)-off(b))[0]); }
  if(!has(hit)) return { none:true };
  if(hit.syncedLyrics){ const lines = parseLRC(hit.syncedLyrics); if(lines.length) return { synced:true, lines }; }
  if(hit.plainLyrics) return { synced:false, lines:hit.plainLyrics.split("\n").map(text => ({ text })) };
  return { instrumental:true };
}
async function loadLyrics(){
  if(lyrAbort){ try{ lyrAbort.abort(); }catch{} lyrAbort = null; }
  if(isSpoilerMasked()){ lyr = null; lyrFor = null; return renderLyrics(); }
  const t = S.track; if(!t){ lyr = null; lyrFor = null; return renderLyrics(); }
  if(t.local) return locLyrics(t);   /* a file's name never goes to the lyrics site */
  if(!(vis.lyr || kara || (typeof tvLyricsCanFetch === "function" && tvLyricsCanFetch())) || lyrFor === t.uri) return;          // only fetch when someone's looking
  lyrFor = t.uri; lyr = null; lyrIdx = -1; lyrOff = 0; renderLyrics("SEARCHING…");
  if(!lyrCache.has(t.uri)){
    const ac = typeof AbortController === "function" ? new AbortController() : null;
    lyrAbort = ac;
    const timer = ac ? setTimeout(() => ac.abort(), 10000) : 0;
    let res;
    try{ res = await fetchLyrics(t, S.dur, ac?.signal); }
    catch(e){ if(e?.name === "AbortError" && lyrFor !== t.uri) return; console.warn(e); res = { err:true }; }
    finally{ clearTimeout(timer); if(lyrAbort === ac) lyrAbort = null; }
    if(!res.err){ if(lyrCache.size >= 200) lyrCache.delete(lyrCache.keys().next().value); lyrCache.set(t.uri, res); }
    if(lyrFor !== t.uri || isSpoilerMasked()) return;
    lyr = res;
  } else lyr = lyrCache.get(t.uri);
  renderLyrics();
}
function renderLyrics(msg){
  const el = $("#lyrlist"); el.innerHTML = ""; lyrIdx = -1;
  const say = (a, b) => { const d = document.createElement("div"); d.className = "ll cur"; d.textContent = a; el.appendChild(d); lyrStat(b); paintKara(); };
  if(isSpoilerMasked()) return say("Lyrics hidden while Dayless round is active", "SHIELDED");
  if(msg) return say("…", msg);
  if(!S.track){
    const d = document.createElement("div"); d.className = "ll cur"; d.textContent = "Ready to sing, play, or tour DayAmp"; el.appendChild(d);
    const cta = document.createElement("div"); cta.className = "lyr_cta";
    const b1 = document.createElement("button"); b1.type = "button"; b1.textContent = "Demo Jam"; b1.onclick = () => { if(typeof setSingStage === "function") setSingStage(true); if(typeof singDemoStart === "function") singDemoStart(0); };
    const b2 = document.createElement("button"); b2.type = "button"; b2.textContent = "Just Sing"; b2.onclick = () => { if(typeof setSingStage === "function") setSingStage(true); if(typeof singFreeStart === "function") singFreeStart(true); };
    const b3 = document.createElement("button"); b3.type = "button"; b3.id = "lyr_tour"; b3.textContent = "Demo Tour"; b3.onclick = () => { if(typeof demoRideStart === "function") demoRideStart(); };
    const b4 = document.createElement("button"); b4.type = "button"; b4.id = "lyr_piano"; b4.textContent = "Piano"; b4.onclick = () => { if(typeof virtualPianoOpen === "function") virtualPianoOpen(); };
    cta.append(b1, b2, b3, b4); el.appendChild(cta); lyrStat("READY"); paintKara(); return;
  }
  if(!lyr) return say("Open this window while a song plays", "—");
  if(lyr.err) return say("Couldn't reach the lyrics server", "OFFLINE");
  if(lyr.none) return say(lyr.local ? "No timed .lrc file beside this song (lyrics for files from this PC come only from there)" : "No lyrics found for this one", lyr.local ? "FILE · NO .LRC" : "NOT FOUND");
  if(lyr.instrumental) return say("♪ Instrumental ♪", "INSTRUMENTAL");
  lyr.lines.forEach((l, i) => { const d = document.createElement("div"); d.className = "ll" + (lyr.synced ? " s" : ""); d.textContent = l.text || (lyr.synced ? "♪" : " ");
    if(lyr.synced) d.onclick = () => ctl.seek(Math.max(0, l.t - lyrOff)); el.appendChild(d); });
  el.scrollTop = 0; lyrStat(lyr.local ? "SYNCED · .LRC FILE" : lyr.synced ? "SYNCED · LRCLIB" : "UNSYNCED · LRCLIB"); paintKara();
}
function tickLyrics(p){
  if(isSpoilerMasked() || !lyr?.synced || lyrFor !== S.track?.uri) return;
  const tt = p + lyrOff, L = lyr.lines; let i = lyrIdx;
  if(i >= L.length || (i >= 0 && L[i].t > tt)) i = -1;
  while(i + 1 < L.length && L[i+1].t <= tt) i++;
  if(i === lyrIdx) return; lyrIdx = i;
  const el = $("#lyrlist"), kids = el.children; for(let k=0;k<kids.length;k++) kids[k]?.classList?.toggle("cur", k === i);
  if(i >= 0 && vis.lyr && performance.now() > lyrHold){ const d = kids[i]; if(d) el.scrollTo({ top: d.offsetTop - el.clientHeight/2 + d.offsetHeight/2, behavior:"smooth" }); }
  paintKara();
}
function paintKara(){ const k = $("#kara"); if(!k) return; const masked = isSpoilerMasked();
  const ok = !masked && kara && wall && !(typeof idle === "boolean" && idle) && lyr?.synced && lyrFor === S.track?.uri;
  k.style.display = ok ? "block" : "none";
  if(!ok){ if(k.firstChild) k.firstChild.textContent = ""; if(k.lastChild) k.lastChild.textContent = ""; }
  else { if(k.firstChild) k.firstChild.textContent = lyrIdx < 0 ? "" : (lyr.lines[lyrIdx].text || "♪"); if(k.lastChild) k.lastChild.textContent = lyr.lines[lyrIdx+1]?.text || ""; }
  if(typeof tvPaintLyrics === "function") tvPaintLyrics(); }
/* Karaoke look: size, typeface (ones every computer already has: nothing is downloaded), a dark band behind the words
   for busy presets, and where on the screen they sit. */
const KFONTS = { pixel:["Pixel", "VT323,monospace", 1, 400], clean:["Clean", "Arial,Helvetica,sans-serif", .78, 700], round:["Rounded", "'Trebuchet MS','Segoe UI',Verdana,sans-serif", .78, 700], serif:["Serif", "Georgia,'Times New Roman',serif", .8, 700], type:["Typewriter", "'Courier New',Courier,monospace", .72, 700], impact:["Poster", "Impact,'Arial Narrow Bold',sans-serif", .86, 400] };
const KSIZES = { s:["Small", .7], m:["Medium", 1], l:["Large", 1.4], xl:["Huge", 1.9] }, KPOS = { bottom:"Bottom", mid:"Middle", top:"Top" };
const kopt = Object.assign({ font:"pixel", size:"m", band:false, pos:"bottom" }, plainObj(LS.get("ra_kopt")));
function applyKara(){ if(!KFONTS[kopt.font]) kopt.font = "pixel"; if(!KSIZES[kopt.size]) kopt.size = "m"; if(!KPOS[kopt.pos]) kopt.pos = "bottom";
  const k = $("#kara"), f = KFONTS[kopt.font]; k.style.fontFamily = f[1]; k.style.fontWeight = f[3]; k.style.setProperty("--ks", KSIZES[kopt.size][1]*f[2]);
  k.classList.toggle("kband", !!kopt.band); k.classList.toggle("kmid", kopt.pos === "mid"); k.classList.toggle("ktop", kopt.pos === "top"); }
function kNext(key, table){ const ks = Object.keys(table); kopt[key] = ks[(ks.indexOf(kopt[key]) + 1) % ks.length]; LS.set("ra_kopt", kopt); applyKara();
  flash("Karaoke " + (key === "pos" ? "position" : key) + ": " + (Array.isArray(table[kopt[key]]) ? table[kopt[key]][0] : table[kopt[key]])); if(!kara) setKara(true); }
applyKara();
function setKara(v){ kara = v; LS.set("ra_kara", v); $("#l_kara").classList.toggle("on", v); if(v){ if(!wall) setWall(true); loadLyrics(); flashTitle("KARAOKE ON"); } paintKara(); }
$("#l_kara").onclick = () => setKara(!kara);
/* Karaoke's own menu (D): the same rows from the main menu (Karaoke ▸), the lyrics window's ≡ and the karaoke words themselves */
const karaRows = () => [
    { label:"Karaoke lyrics over the wallpaper  (K)", fn:() => setKara(!kara), on:() => kara, stay:true },
    { label:() => "Size: " + KSIZES[kopt.size][0] + "  (click for next)", fn:() => kNext("size", KSIZES), stay:true },
    { label:() => "Font: " + KFONTS[kopt.font][0] + "  (click for next)", fn:() => kNext("font", KFONTS), stay:true },
    { label:() => "Position: " + KPOS[kopt.pos] + "  (click for next)", fn:() => kNext("pos", KPOS), stay:true },
    { label:"Dark band behind the words", fn:() => { kopt.band = !kopt.band; LS.set("ra_kopt", kopt); applyKara(); }, on:() => !!kopt.band, stay:true }];
const karaTiming = () => [
    { label:"Earlier by 0.5 s  (lyrics running late)", fn:() => nudgeLyr(500), stay:true }, { label:"Later by 0.5 s  (lyrics running early)", fn:() => nudgeLyr(-500), stay:true },
    { label:"Earlier by 0.1 s", fn:() => nudgeLyr(100), stay:true }, { label:"Later by 0.1 s", fn:() => nudgeLyr(-100), stay:true },
    ...(lyrOff ? [{ label:"Back to the lyrics' own timing", fn:() => nudgeLyr(-lyrOff), stay:true }] : [])];
function lyrMenu(ev){ ev.preventDefault?.(); const ms = (lyrOff >= 0 ? "+" : "") + (lyrOff/1000).toFixed(1) + " s";
  const canFav = typeof S === "object" && S?.track && !isSpoilerMasked() && (typeof isTrackFavorited === "function" || typeof toggleLike === "function");
  const curFav = canFav ? (typeof isTrackFavorited === "function" ? isTrackFavorited(S.track) : !!liked.get(S.track.uri)) : false;
  showMenu(ev, [{ hd:"KARAOKE" }, ...karaRows(), { hr:1 }, { hd:"TIMING · NOW " + ms }, ...karaTiming(),
    { hr:1 },
    ...(canFav ? [{ label:curFav ? "♥ Remove from Favorites" : "♡ Save to Favorites", note:"L", on:curFav, fn:() => { if(typeof toggleTrackFavorite === "function") toggleTrackFavorite(S.track); else if(typeof toggleLike === "function") toggleLike(); } }] : []),
    ...(canFav && typeof openAddToPlaylistPopover === "function" ? [{ label:"＋ Add to Playlist…", fn:() => openAddToPlaylistPopover(S.track) }] : []),
    { label:"Look the lyrics up again", fn:() => { if(S.track) lyrCache.delete(S.track.uri); lyrFor = null; loadLyrics(); flash("Looking the lyrics up again"); } },
    { label:"Sing this song: score your pitch…", fn:() => showWin("sng", true) }]); }
$("#l_menu").onclick = lyrMenu; $("#lyrlist").addEventListener("contextmenu", lyrMenu); $("#kara").addEventListener("contextmenu", lyrMenu);   /* right-click, or a long press on a phone */
const nudgeLyr = d => { lyrOff += d; if(typeof tickLyrics === "function") tickLyrics(curPos()); if(typeof tvPaintLyrics === "function") tvPaintLyrics(); flashTitle("LYRICS " + (lyrOff >= 0 ? "+" : "") + (lyrOff/1000).toFixed(1) + "S"); };
$("#l_early").onclick = () => nudgeLyr(500); $("#l_late").onclick = () => nudgeLyr(-500);
["wheel","pointerdown"].forEach(ev => $("#lyrlist").addEventListener(ev, () => lyrHold = performance.now() + 4000, { passive:true }));

/* ================= Noise Atlas — a tribute to Every Noise at Once (everynoise.com) by Glenn McDonald =================
   The idea of a genre scatter-map with these two axes (organic ↔ mechanical, atmospheric ↔ bouncy) and a radio "scan" is his.
   This is NOT his data: the genre positions below are hand-placed approximations. Clicking a genre plays his
   "The Sound of …" playlists (Spotify account "The Sounds of Spotify") when Spotify search can find them. */
const GENRES = `pop:66:66
rock:62:46
hip hop:80:70
jazz:46:22
classical:12:10
country:56:30
techno:88:95
house:80:86
metal:66:62
folk:28:20
reggae:70:46
blues:48:26
punk:84:48
soul:56:42
funk:80:54
ambient:6:70
disco:78:64
r&b:60:60
trance:70:95
edm:78:92
minimal techno:93:97
hard techno:90:99
acid techno:86:96
detroit techno:84:92
tech house:86:90
deep house:72:84
acid house:82:89
chicago house:79:83
progressive house:74:90
electro house:84:93
psytrance:78:98
goa trance:73:96
hardstyle:88:98
gabber:95:99
happy hardcore:93:95
drum and bass:86:91
liquid funk:76:88
jungle:89:87
breakbeat:84:85
big beat:81:83
uk garage:85:82
dubstep:76:93
brostep:82:97
future bass:70:88
electro:87:88
synthwave:62:90
vaporwave:40:86
chillwave:42:78
synthpop:66:82
new wave:68:72
italo disco:76:84
eurodance:84:89
eurobeat:91:90
hi-nrg:87:85
idm:60:92
glitch:57:96
dark ambient:4:78
drone:2:74
ambient techno:30:88
downtempo:36:76
trip hop:40:74
chillout:30:72
lo-fi beats:38:69
new age:8:52
industrial:62:94
ebm:76:95
darkwave:50:82
witch house:34:88
hyperpop:80:94
footwork:93:92
grime:87:84
uk drill:82:86
phonk:74:90
chiptune:82:96
video game music:42:80
nightcore:91:93
moombahton:84:81
tropical house:68:80
amapiano:78:78
gqom:87:88
baile funk:91:80
reggaeton:86:74
dembow:91:76
rap:81:73
trap:76:80
boom bap:78:62
gangster rap:81:68
conscious hip hop:74:60
cloud rap:56:80
drill:80:83
crunk:87:78
southern hip hop:79:71
west coast rap:82:66
bay area hip hop:83:67
east coast hip hop:79:64
emo rap:60:74
jazz rap:70:54
old school hip hop:85:61
dance pop:76:76
electropop:68:79
indie pop:56:56
k-pop:76:73
j-pop:72:66
city pop:66:62
bubblegum pop:78:59
art pop:50:64
dream pop:26:62
bedroom pop:42:60
europop:78:71
latin pop:70:62
mandopop:54:58
cantopop:53:55
power pop:70:50
britpop:63:50
soft rock:46:44
yacht rock:54:47
motown:68:43
neo soul:50:50
new jack swing:81:67
quiet storm:36:52
gospel:50:36
classic rock:61:42
hard rock:68:51
alternative rock:58:53
indie rock:55:50
garage rock:72:44
pop punk:80:55
hardcore punk:91:50
post-punk:66:60
emo:66:53
grunge:53:52
shoegaze:18:58
noise rock:40:63
post-rock:14:54
math rock:71:57
progressive rock:44:55
psychedelic rock:40:48
krautrock:52:67
stoner rock:47:54
surf rock:76:39
rockabilly:83:33
rock and roll:80:36
glam rock:70:47
southern rock:60:38
blues rock:60:35
ska:86:44
ska punk:89:51
gothic rock:48:62
nu metal:74:66
j-rock:71:57
visual kei:73:61
heavy metal:68:58
thrash metal:84:64
death metal:80:70
black metal:60:73
doom metal:24:60
sludge metal:33:61
power metal:78:65
symphonic metal:60:67
metalcore:81:72
deathcore:83:76
grindcore:95:72
progressive metal:62:69
folk metal:69:56
industrial metal:70:83
djent:76:78
baroque:20:8
opera:14:6
choral:8:8
early music:15:3
gregorian chant:4:4
minimalism:16:30
contemporary classical:11:25
soundtrack:14:40
piano:9:16
orchestral:18:14
bebop:66:18
cool jazz:36:20
swing:69:20
big band:64:17
dixieland:73:13
free jazz:56:24
jazz fusion:60:40
smooth jazz:40:40
vocal jazz:34:18
bossa nova:34:24
latin jazz:62:27
gypsy jazz:71:16
acid jazz:63:47
nu jazz:48:52
delta blues:42:15
chicago blues:56:28
indie folk:30:34
freak folk:27:31
singer-songwriter:33:29
americana:44:27
bluegrass:75:13
outlaw country:54:27
country pop:62:45
honky tonk:65:22
alt-country:48:32
celtic:44:13
sea shanties:50:7
old-time:66:9
cajun:70:19
zydeco:77:22
tejano:72:34
mariachi:60:18
ranchera:52:20
norteno:70:27
corrido:62:24
banda:75:25
cumbia:78:40
salsa:82:30
merengue:91:34
bachata:70:37
son cubano:72:21
tango:50:16
flamenco:62:13
fado:26:14
samba:83:27
mpb:46:30
forro:80:25
sertanejo:58:41
tropicalia:50:37
dub:54:58
dancehall:84:66
roots reggae:66:42
rocksteady:73:40
calypso:79:31
soca:90:53
afrobeat:77:38
afrobeats:78:62
highlife:76:33
soukous:83:35
mbalax:87:37
desert blues:50:23
ethio-jazz:54:29
kwaito:76:70
bollywood:64:48
hindustani classical:22:12
carnatic:40:10
qawwali:46:14
bhangra:84:50
ghazal:24:16
gamelan:30:11
enka:30:26
anime:68:64
vocaloid:78:85
arabic pop:64:52
rai:68:48
klezmer:72:15
polka:85:20
schlager:74:52
chanson:32:22
balkan brass:87:22
throat singing:8:14
hawaiian:30:18
lullaby:4:22
children's music:60:33
a cappella:30:9
barbershop:40:7
show tunes:44:25
exotica:32:36
lounge:36:39
easy listening:29:35
environmental:2:47
white noise:1:66
meditation:4:43
sleep:3:55`.split("\n").map((t, i) => { const [n, x, y] = t.split(":"); return { n, x:+x, y:+y, major:i < 20 }; });
const GBY = new Map(GENRES.map(g => [g.n, g])); let HAND = GENRES.length, ownMap = null;
/* The map grows with what you play. A genre Spotify names for an artist that is not on the map yet is added next to its
   nearest relative: the longest genre already here whose words it contains ("deep german techno" lands by "german techno",
   else by "techno"), else beside the artist's other genres. Our own placement, kept in this browser. */
const gWords = n => n.split(/[\s-]+/).filter(Boolean);
function gAnchor(name){
  const w = gWords(name), has = g => { const q = gWords(g.n); return q.length < w.length && q.every(x => w.includes(x)); };
  let best = null; for(const g of GENRES) if(has(g) && (!best || g.n.length > best.n.length)) best = g;
  if(best) return [best];
  const tail = w.at(-1), kin = GENRES.filter(g => !g.learned && gWords(g.n).at(-1) === tail); return kin.length && tail.length > 2 ? kin : null;
}
function gAdd(name, anchors){
  const h = hash(name), a = h % 360 * Math.PI/180, r = 1.4 + (h >>> 9) % 26 / 10, c = v => Math.max(3, Math.min(97, Math.round(v*10)/10));
  const g = { n:name, x:c(anchors.reduce((s, q) => s + q.x, 0)/anchors.length + Math.cos(a)*r), y:c(anchors.reduce((s, q) => s + q.y, 0)/anchors.length + Math.sin(a)*r), major:false, learned:true };
  GENRES.push(g); GBY.set(name, g); return g;
}
function learnGenres(names){
  const ns = [...new Set(names.map(n => String(n).toLowerCase().trim()).filter(n => n && n.length < 60))], miss = ns.filter(n => !GBY.has(n)); if(!miss.length || GENRES.length - HAND >= 4000) return 0;
  let added = 0; const later = [];
  for(const n of miss){ const a = gAnchor(n); a ? (gAdd(n, a), added++) : later.push(n); }
  const sib = ns.map(n => GBY.get(n)).filter(Boolean); if(sib.length) for(const n of later){ gAdd(n, sib); added++; }
  if(added){ LS.set("ra_genres", GENRES.filter(g => g.learned).map(g => [g.n, g.x, g.y])); aDirty = true; }
  return added;
}
for(const e of plainArr(LS.get("ra_genres"))){ if(Array.isArray(e) && typeof e[0] === "string" && e[0].length < 60 && !GBY.has(e[0]) && e[1] >= 0 && e[1] <= 100 && e[2] >= 0 && e[2] <= 100 && GENRES.length - HAND < 4000){ const g = { n:e[0], x:+e[1], y:+e[2], major:false, learned:true }; GENRES.push(g); GBY.set(g.n, g); } }
/* A genre map of your own (serve.py --genres FILE) takes the place of the built-in one. Its values were checked by the
   server and are checked again here; names are only ever drawn as canvas text and the credit only as text. */
async function loadOwnMap(){
  let j; try{ const r = await fetch("api/genres"); if(!r.ok) return; j = await r.json(); }catch{ return; }
  const rows = (Array.isArray(j?.genres) ? j.genres : []).filter(e => Array.isArray(e) && typeof e[0] === "string" && e[0] && e[0].length <= 60 && e[1] >= 0 && e[1] <= 100 && e[2] >= 0 && e[2] <= 100).slice(0, 8000);
  if(rows.length < 20) return;
  const learned = GENRES.filter(g => g.learned), big = [...rows].sort((a, b) => (+b[3] || 0) - (+a[3] || 0)).slice(0, 40).map(e => e[0]), bigSet = new Set(big);
  GENRES.length = 0; GBY.clear();
  for(const e of rows){ if(GBY.has(e[0])) continue; const g = { n:e[0], x:+e[1], y:+e[2], major:bigSet.has(e[0]), sz:+e[3] || 100, c:/^#[0-9a-f]{6}$/i.test(e[4] || "") ? e[4] : null }; GENRES.push(g); GBY.set(g.n, g); }
  HAND = GENRES.length; ownMap = { n:HAND, credit:typeof j.credit === "string" ? j.credit.slice(0, 300) : "" };
  for(const g of learned) if(!GBY.has(g.n)){ GENRES.push(g); GBY.set(g.n, g); }
  aHere = aHere.map(g => GBY.get(g.n)).filter(Boolean); if(aCur) aCur = GBY.get(aCur.n) || null; aHover = null; aDirty = true;
  if(S.track) updateHere(false, false);
}
/* Spotify stopped naming genres for artists, so an artist with none is looked up on MusicBrainz (free, no account):
   the artist's NAME is sent to musicbrainz.org, once per artist, and the answer is kept in this browser. At most one
   request a second, as they ask. Menu: can be turned off. */
let mbOn = LS.get("ra_mb") !== false; const mbCache = new Map(Object.entries(plainObj(LS.get("ra_mbg"))).filter(e => Array.isArray(e[1]) && e[1].length)), mbQ = { at:0, chain:Promise.resolve() };
function mbGet(url){ const run = async () => { const wait = mbQ.at + 1100 - Date.now(); if(wait > 0) await new Promise(r => setTimeout(r, wait)); mbQ.at = Date.now();
    let r; for(let go = 0; go < 3; go++){ r = await fetchTimed("https://musicbrainz.org/ws/2/" + url, { referrerPolicy:"no-referrer", credentials:"omit" }, 10000); if(r.status !== 503) break; await new Promise(w => setTimeout(w, 2500)); mbQ.at = Date.now(); }   /* 503 is MusicBrainz saying "slow down": wait and ask again */
    if(!r.ok) throw new Error("mb " + r.status); return r.json(); };
  const p = mbQ.chain.then(run, run); mbQ.chain = p.catch(() => {}); return p; }
async function mbGenres(id, name){
  if(!mbOn || !name) return []; if(mbCache.has(id)) return mbCache.get(id);
  /* names are compared by their letters and digits only: MusicBrainz writes "Wu‐Tang Clan" with a typographic hyphen and
     Spotify with a plain one, and accents, "&" and "and", apostrophes differ the same way */
  const plain = v => String(v).normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/&/g, "and").replace(/[^\p{L}\p{N}]+/gu, ""), want = plain(name); let out = [];
  const s = await mbGet("artist?fmt=json&limit=5&query=" + encodeURIComponent('artist:"' + String(name).replace(/"/g, "") + '"'));
  const hit = (s?.artists || []).find(a => a && a.score >= 90 && (plain(a.name) === want || (a.aliases || []).some(x => x && plain(x.name) === want)) && /^[0-9a-f-]{36}$/.test(a.id));
  if(hit){ const a = await mbGet("artist/" + hit.id + "?fmt=json&inc=genres");
    out = (a?.genres || []).filter(g => g && typeof g.name === "string" && g.name.length < 60 && g.count >= 1).sort((x, y) => y.count - x.count).slice(0, 6).map(g => g.name.toLowerCase()); }
  mbCache.set(id, out); if(mbCache.size > 1500) mbCache.delete(mbCache.keys().next().value);
  LS.set("ra_mbg", Object.fromEntries([...mbCache].filter(e => e[1].length))); return out;   /* "nothing found" is only believed for this session: it may be our miss, or filled in on MusicBrainz later */
}
const NOISE = { sound:"The Sound of ", pulse:"The Pulse of ", edge:"The Edge of ", intro:"Intro to " };
const A_PACES = [["20s", 20000], ["45s", 45000], ["FULL", 0]];
const noiseCache = Object.assign(Object.create(null), plainObj(LS.get("ra_noise"))), noiseMiss = new Set(), artG = new Map();
const rawAMode = LS.get("ra_amode"), rawAPace = LS.get("ra_apace");
const av = { z:1, cx:50, cy:50 }; let aK = 1, aCur = null, aHover = null, aHere = [], aDirty = true, aLast = 0, aMode = typeof rawAMode === "string" && Object.hasOwn(NOISE, rawAMode) ? rawAMode : "sound", aScan = null, aTimer = 0, aSeen = new Set(), aBusy = 0;
let aTrail = [], aBridge = [], aRadar = null, aPace = A_PACES.some(p => p[0] === rawAPace) ? rawAPace : "20s", aMore = !!LS.get("ra_amore"), aScanTracks = [], aHopping = false;
const acv = $("#atlas"), ax = acv.getContext("2d"), aStat = t => $("#astat").textContent = t;
let AW = 404;   /* the map's side in window px: 404, or bigger when the window is dragged larger */
function sizeAtlas(){ AW = Math.max(404, Math.round((WH.atl || 482) - 78)); aK = Math.max(1, Math.min(3, Math.ceil(scale*(devicePixelRatio || 1)), Math.floor(2400/AW) || 1));
  if(acv.width !== AW*aK){ acv.width = acv.height = AW*aK; } aDirty = true; }
const aS = () => (AW-44)/100*av.z, aXY = g => [AW/2 + (g.x-av.cx)*aS(), AW/2 - (g.y-av.cy)*aS()];
function aClamp(){ av.z = Math.max(1, Math.min(ownMap ? 40 : 9, av.z)); const h = 50/av.z; av.cx = Math.max(h, Math.min(100-h, av.cx)); av.cy = Math.max(h, Math.min(100-h, av.cy)); aDirty = true; }
function drawAtlas(now){
  if(!vis.atl || (!aDirty && now - aLast < 100)) return; aDirty = false; aLast = now;
  ax.setTransform(aK,0,0,aK,0,0); ax.clearRect(0,0,AW,AW); ax.textBaseline = "middle";
  const lcdRgb = typeof themeParseRgb === "function" ? themeParseRgb(T.lcd, [0, 0, 0]) : null;
  const light = lcdRgb && typeof themeRelLum === "function" ? themeRelLum(lcdRgb) > 0.35 : (themeName === "beige" || themeName === "candy" || themeName === "dmg" || themeName === "paper");
  const fs = av.z < 1.5 ? 10 : av.z < 3 ? 12 : 14;
  ax.font = "9px VT323, monospace"; ax.fillStyle = T.off; ax.globalAlpha = .8; ax.textAlign = "center";
  ax.fillText("▲ MECHANICAL · ELECTRIC", AW/2, 7); ax.fillText("▼ ORGANIC · ACOUSTIC", AW/2, AW-6);
  ax.save(); ax.translate(7, AW/2); ax.rotate(-Math.PI/2); ax.fillText("◀ DENSE · ATMOSPHERIC", 0, 0); ax.restore();
  ax.save(); ax.translate(AW-6, AW/2); ax.rotate(Math.PI/2); ax.fillText("SPIKY · BOUNCY ▶", 0, 0); ax.restore(); ax.globalAlpha = 1;
  ax.font = fs + "px VT323, monospace"; const placed = [], forced = new Set([aCur, aHover, ...aHere, ...aBridge, ...(aRadar?.list || [])]);
  /* draw glowing DRIFT/LEAP trail, BRIDGE roadtrip vector, and RADAR sweep circle underneath genre labels */
  if(aTrail.length > 1){
    ax.save(); ax.setLineDash([4, 4]); ax.strokeStyle = "rgba(56,245,255,.55)"; ax.lineWidth = 1.6; ax.beginPath();
    aTrail.forEach((g, i) => { const [x, y] = aXY(g); i ? ax.lineTo(x, y) : ax.moveTo(x, y); }); ax.stroke(); ax.setLineDash([]);
    aTrail.forEach((g, i) => { const [x, y] = aXY(g); ax.fillStyle = "rgba(56,245,255," + (.25 + .65*(i + 1)/aTrail.length) + ")"; ax.beginPath(); ax.arc(x, y, 2.5, 0, 7); ax.fill(); });
    ax.restore();
  }
  if(aBridge.length > 1){
    ax.save(); ax.strokeStyle = "rgba(255,196,60,.85)"; ax.lineWidth = 2.2; ax.setLineDash([7, 4]); ax.beginPath();
    aBridge.forEach((g, i) => { const [x, y] = aXY(g); i ? ax.lineTo(x, y) : ax.moveTo(x, y); }); ax.stroke(); ax.setLineDash([]);
    aBridge.forEach((g, i) => { const [x, y] = aXY(g); ax.fillStyle = "#ffc43c"; ax.beginPath(); ax.arc(x, y, 4, 0, 7); ax.fill(); });
    ax.restore();
  }
  if(aRadar && aRadar.center){
    const [cx, cy] = aXY(aRadar.center), rad = Math.max(24, aRadar.r * aS()), ang = (now/900) % (Math.PI*2);
    ax.save(); ax.fillStyle = "rgba(36,240,107,.08)"; ax.strokeStyle = "rgba(36,240,107,.65)"; ax.lineWidth = 1.5;
    ax.beginPath(); ax.arc(cx, cy, rad, 0, 7); ax.fill(); ax.stroke();
    ax.strokeStyle = "rgba(36,240,107,.5)"; ax.beginPath(); ax.moveTo(cx, cy); ax.lineTo(cx + Math.cos(ang)*rad, cy + Math.sin(ang)*rad); ax.stroke();
    ax.restore();
  }
  const order = [...forced].filter(Boolean).concat(GENRES.filter(g => g.major && !forced.has(g)), GENRES.filter(g => !g.major && !forced.has(g)));
  for(const g of order){
    const [sx, sy] = aXY(g); g._b = null; g._s = [sx, sy]; if(sx < 16 || sx > AW-16 || sy < 14 || sy > AW-14) continue;
    const w = (g._w ??= {})[fs] ??= ax.measureText(g.n).width, bx = Math.max(14, Math.min(AW-w-14, sx-w/2)), b = [bx-1, sy-fs/2, w+2, fs], must = forced.has(g);
    const col = g.c && !light ? g.c : `hsl(${Math.round(g.x*2.3 + g.y*1.3 + 150) % 360},${light ? 75 : 80}%,${light ? 33 : 66}%)`;
    if(!must && placed.some(q => b[0] < q[0]+q[2] && q[0] < b[0]+b[2] && b[1] < q[1]+q[3] && q[1] < b[1]+b[3])){ ax.fillStyle = col; ax.globalAlpha = .55; ax.fillRect(sx-1, sy-1, 2, 2); ax.globalAlpha = 1; continue; }
    placed.push(b); g._b = b; ax.textAlign = "left";
    if(g === aCur){ ax.fillStyle = T.sel; ax.fillRect(b[0]-2, b[1]-1, b[2]+4, b[3]+2); ax.strokeStyle = T.cur; ax.globalAlpha = .35 + .35*Math.sin(now/200); ax.strokeRect(b[0]-3.5, b[1]-2.5, b[2]+7, b[3]+5); ax.globalAlpha = 1; }
    else if(aHere.includes(g)){ ax.strokeStyle = T.acc; ax.strokeRect(b[0]-1.5, b[1]-.5, b[2]+3, b[3]+1); }
    ax.fillStyle = g === aCur ? T.selfg : g === aHover ? T.cur : col; ax.fillText(g.n, bx, sy + 1);
  }
  if(aCur || aScan || aRadar) aDirty = true;
}
const aPt = e => { const r = acv.getBoundingClientRect(); return [(e.clientX-r.left)/r.width*AW, (e.clientY-r.top)/r.height*AW]; };
function aPick(e){ const [x, y] = aPt(e); let best = null, bd = 100;
  for(const g of GENRES){ if(g._b && x >= g._b[0] && x <= g._b[0]+g._b[2] && y >= g._b[1] && y <= g._b[1]+g._b[3]) return g;
    if(g._s){ const d = (g._s[0]-x)**2 + (g._s[1]-y)**2; if(d < bd){ bd = d; best = g; } } }
  return best; }
{ let down = null, moved = false, pinch = null; const pts = new Map();   /* fingers on the map: two of them pinch-zoom and pan on touch screens */
  const aZoomAt = (x, y, z) => { const wx = av.cx + (x-AW/2)/aS(), wy = av.cy - (y-AW/2)/aS(); av.z = z; aClamp(); av.cx = wx - (x-AW/2)/aS(); av.cy = wy + (y-AW/2)/aS(); aClamp(); };
  const two = () => { const [a, b] = [...pts.values()]; return { d: Math.max(8, Math.hypot(a[0]-b[0], a[1]-b[1])), m: aPt({ clientX:(a[0]+b[0])/2, clientY:(a[1]+b[1])/2 }) }; };
  acv.addEventListener("pointerdown", e => { if(e.button) return; try{ acv.setPointerCapture(e.pointerId); }catch{}
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    if(pts.size === 2){ const t = two(); pinch = { d:t.d, z:av.z, wx: av.cx + (t.m[0]-AW/2)/aS(), wy: av.cy - (t.m[1]-AW/2)/aS() }; moved = true; down = null; return; }
    if(pts.size > 2) return; down = [e.clientX, e.clientY, av.cx, av.cy]; moved = false; });
  const lift = e => { pts.delete(e.pointerId); if(pinch && pts.size < 2){ pinch = null; down = null; } };
  acv.addEventListener("pointercancel", lift);
  acv.addEventListener("pointermove", e => {
    if(pts.has(e.pointerId)) pts.set(e.pointerId, [e.clientX, e.clientY]);
    if(pinch && pts.size >= 2){ const t = two(); av.z = pinch.z * t.d/pinch.d; aClamp();   /* the map point that was between the fingers stays between them */
      av.cx = pinch.wx - (t.m[0]-AW/2)/aS(); av.cy = pinch.wy + (t.m[1]-AW/2)/aS(); aClamp(); return; }
    if(pinch) return;
    if(down){ const r = acv.getBoundingClientRect(), k = AW/r.width/aS(), dx = e.clientX-down[0], dy = e.clientY-down[1]; if(Math.abs(dx)+Math.abs(dy) > 4) moved = true;
      if(moved){ av.cx = down[2] - dx*k; av.cy = down[3] + dy*k; aClamp(); } return; }
    const g = aPick(e); if(g !== aHover){ aHover = g; aDirty = true; acv.title = g ? g.n : ""; } });
  acv.addEventListener("pointerup", e => { const was = down, pinched = !!pinch || moved && !was; lift(e); down = null; if(pinched) return; if(was && !moved){ const g = aPick(e); if(g){ if(e.shiftKey && aCur && g !== aCur){ setScan(null); atlasBridge(aCur, g); return; } if(g === aCur && aScan){ setScan(null); aStat("LOCKED ON " + g.n.toUpperCase()); return; } setScan(null); tuneGenre(g); } } });
  acv.addEventListener("pointerleave", () => { if(aHover){ aHover = null; aDirty = true; } });
  acv.addEventListener("wheel", e => { e.preventDefault(); const [x, y] = aPt(e); aZoomAt(x, y, av.z * Math.pow(1.0018, -e.deltaY)); }, { passive:false });
  acv.addEventListener("dblclick", e => { if(!aPick(e)){ av.z = 1; aClamp(); } }); }
async function findNoise(name, mode){
  const key = mode + "|" + name; if(/^spotify:playlist:[A-Za-z0-9]+$/.test(noiseCache[key])) return noiseCache[key]; if(noiseMiss.has(key)) return null;
  const want = (NOISE[mode] + name).toLowerCase(), j = await api("/search?type=playlist&limit=10&q=" + encodeURIComponent(NOISE[mode] + name));
  const hit = (j.playlists?.items || []).filter(Boolean).find(p => p.name?.toLowerCase() === want && (p.owner?.id === "thesoundsofspotify" || /sounds of spotify/i.test(p.owner?.display_name || "")));
  if(hit){ noiseCache[key] = hit.uri; LS.set("ra_noise", noiseCache); return hit.uri; } noiseMiss.add(key); return null;
}
async function genreTracks(name, n){
  const ok = j => (j?.tracks?.items || []).filter(t => t?.uri && t.is_playable !== false);
  let items = ok(await api("/search?type=track&limit=10&q=" + encodeURIComponent(`genre:"${name}"`)).catch(() => null));
  if(n > 10 && items.length >= 8){ const more = ok(await api("/search?type=track&limit=10&offset=10&q=" + encodeURIComponent(`genre:"${name}"`)).catch(() => null)); items.push(...more); }
  if(!items.length) items = ok(await api("/search?type=track&limit=10&q=" + encodeURIComponent(name)).catch(() => null));
  const seen = new Set(); return items.filter(t => !seen.has(t.uri) && seen.add(t.uri)).sort(() => Math.random() - .5).slice(0, n);
}
async function tuneGenre(g, sample){
  aCur = g; aDirty = true; aSeen.add(g.n); aRadar = null; $("#a_radar")?.classList.remove("on");
  if(!aTrail.length || aTrail[aTrail.length - 1] !== g) aTrail = [...aTrail, g].slice(-24);
  aStat(g.n.toUpperCase() + " · LOCATING…"); const me = ++aBusy, at = sample && aPace !== "FULL" ? { position_ms:25000 } : {};
  if(sample) aHopping = true;
  try{
    if(aMore){
      const items = await genreTracks(g.n, sample ? 4 : 20);
      if(me !== aBusy) return; if(!items.length) throw new Error("nothing found");
      await ctl.playCtx({ uris:items.map(t => t.uri), ...at }, "atlas");
      if(sample){
        const tagged = items.map(t => { const r = trackRow(t, playRows); r.right = g.n.toUpperCase(); return r; });
        aScanTracks = [...tagged, ...aScanTracks].slice(0, 80);
        view = "atlas"; markView(""); renderRows(aScanTracks, `Noise Atlas ${aScan ? aScan.toUpperCase() : "Scan"} — ${aScanTracks.length} songs discovered`);
      } else {
        view = "atlas"; markView(""); renderRows(items.map(t => trackRow(t, playRows)), `Noise Atlas — ${g.n} (${items.length} tracks)`);
      }
      showWin("pl", true);
      return aStat(g.n.toUpperCase() + " · " + items.length + " TRACKS IN PLAYLIST");
    }
    const uri = await findNoise(g.n, aMode); if(me !== aBusy) return;
    if(uri){ await ctl.playCtx({ context_uri:uri, ...(sample ? { offset:{ position:Math.floor(Math.random()*12) } } : {}), ...at }, "atlas"); return aStat((NOISE[aMode] + g.n).toUpperCase() + " · PLAYLIST BY GLENN McDONALD"); }
    const items = await genreTracks(g.n, 10);
    if(me !== aBusy) return; if(!items.length) throw new Error("nothing found");
    await ctl.playCtx({ uris:items.map(t => t.uri), ...at }, "atlas"); aStat(g.n.toUpperCase() + " · SEARCH MIX (" + items.length + " TRACKS)");
  }catch(e){ if(me === aBusy) aStat("NO SIGNAL — " + String(e.message).toUpperCase()); }
  finally{ if(sample) setTimeout(() => { if(me === aBusy) aHopping = false; }, 2200); }
}
/* RADAR: blends tracks from the 5 closest neighboring genres around the selected genre into a hybrid radio station */
async function atlasRadar(){
  if(!tok) return aStat("CONNECT SPOTIFY FIRST — MENU (O)");
  const c = aCur || aHere[0] || GENRES[Math.floor(Math.random()*GENRES.length)];
  setScan(null); aBridge = [];
  const near = [...GENRES].sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y)).slice(0, 5);
  const r = Math.max(6, Math.hypot(near[near.length - 1].x - c.x, near[near.length - 1].y - c.y) + 2);
  aCur = c; aRadar = { center:c, list:near, r }; aDirty = true; $("#a_radar").classList.add("on");
  aStat("RADAR BLENDING: " + near.map(g => g.n.toUpperCase()).join(" + ") + "…");
  const me = ++aBusy, mix = [];
  for(const g of near){ if(me !== aBusy) return; const ts = await genreTracks(g.n, aMore ? 5 : 3);
    for(const t of ts) mix.push({ t, g }); }
  if(me !== aBusy) return;
  mix.sort(() => Math.random() - .5);
  if(!mix.length) return aStat("RADAR FOUND NO TRACKS NEAR " + c.n.toUpperCase());
  await ctl.playCtx({ uris:mix.map(x => x.t.uri) }, "atlas");
  view = "atlas"; markView("");
  renderRows(mix.map(({ t, g }) => { const row = trackRow(t, playRows); row.right = g.n.toUpperCase(); return row; }), `Radar Blend — ${c.n} + 4 neighbors (${mix.length} tracks)`);
  showWin("pl", true);
  aStat("RADAR · " + c.n.toUpperCase() + " + 4 NEIGHBORS (" + mix.length + " TRACKS)");
}
/* BRIDGE: builds a smooth musical gradient roadtrip walking from Genre A to Genre B across intermediate genres */
async function atlasBridge(from, to){
  if(!tok) return aStat("CONNECT SPOTIFY FIRST — MENU (O)");
  setScan(null); aRadar = null; $("#a_radar").classList.remove("on");
  const steps = 6, path = [from], used = new Set([from.n, to.n]);
  for(let i = 1; i < steps - 1; i++){
    const f = i/(steps - 1), px = from.x + (to.x - from.x)*f, py = from.y + (to.y - from.y)*f;
    const best = GENRES.filter(g => !used.has(g.n)).reduce((a, b) => !a || Math.hypot(b.x - px, b.y - py) < Math.hypot(a.x - px, a.y - py) ? b : a, null);
    if(best){ used.add(best.n); path.push(best); }
  }
  path.push(to); aBridge = path; aCur = from; aDirty = true;
  aStat("BRIDGE: " + path.map(g => g.n.toUpperCase()).join(" › ") + "…");
  const me = ++aBusy, list = [];
  for(const g of path){ if(me !== aBusy) return; const ts = await genreTracks(g.n, aMore ? 3 : 2);
    for(const t of ts) list.push({ t, g }); }
  if(me !== aBusy) return;
  if(!list.length) return aStat("BRIDGE FOUND NO TRACKS");
  await ctl.playCtx({ uris:list.map(x => x.t.uri) }, "atlas");
  view = "atlas"; markView("");
  renderRows(list.map(({ t, g }) => { const row = trackRow(t, playRows); row.right = g.n.toUpperCase(); return row; }), `Genre Bridge: ${from.n} → ${to.n} (${list.length} tracks)`);
  showWin("pl", true);
  aStat("BRIDGE: " + from.n.toUpperCase() + " → " + to.n.toUpperCase() + " (" + path.length + " STOPS)");
}
function hop(){
  let g; const fresh = GENRES.filter(q => !aSeen.has(q.n)); if(!fresh.length){ aSeen.clear(); return hop(); }
  if(aScan === "leap" || !aCur) g = fresh[Math.floor(Math.random()*fresh.length)];
  else g = fresh.reduce((a, b) => ((a.x-aCur.x)**2 + (a.y-aCur.y)**2 <= (b.x-aCur.x)**2 + (b.y-aCur.y)**2 ? a : b));
  if(av.z > 1){ av.cx = g.x; av.cy = g.y; aClamp(); } tuneGenre(g, true);
}
const paceMs = () => (A_PACES.find(p => p[0] === aPace) || A_PACES[0])[1];
function setScan(m){ aScan = aScan === m ? null : m; clearInterval(aTimer); $("#a_drift").classList.toggle("on", aScan === "drift"); $("#a_leap").classList.toggle("on", aScan === "leap");
  if(aScan){ if(!tok) { aScan = null; $("#a_drift").classList.remove("on"); $("#a_leap").classList.remove("on"); return aStat("CONNECT SPOTIFY FIRST — MENU (O)"); }
    aBridge = []; aRadar = null; $("#a_radar").classList.remove("on");
    if(aMore) aScanTracks = [];
    hop(); const ms = paceMs(); if(ms) aTimer = setInterval(hop, ms); } aDirty = true; }
$("#a_drift").onclick = () => setScan("drift"); $("#a_leap").onclick = () => setScan("leap");
const paintPace = () => { $("#a_pace").textContent = aPace; $("#a_pace").classList.toggle("on", aPace !== "20s"); };
paintPace();
$("#a_pace").onclick = () => { const i = A_PACES.findIndex(p => p[0] === aPace); aPace = A_PACES[(i + 1) % A_PACES.length][0]; LS.set("ra_apace", aPace); paintPace();
  if(aScan){ clearInterval(aTimer); const ms = paceMs(); if(ms) aTimer = setInterval(hop, ms); }
  aStat(aPace === "FULL" ? "PACE: FULL SONG · HOPS WHEN TRACK ENDS" : "SCAN PACE: EVERY " + aPace); };
const paintAMore = () => { $("#a_more").classList.toggle("on", aMore); };
paintAMore();
$("#a_more").onclick = () => { aMore = !aMore; LS.set("ra_amore", aMore); paintAMore();
  aStat(aMore ? "MORE ON · SHOWING DISCOVERED TRACKS IN PLAYLIST" : "MORE OFF · DIRECT PLAYLIST MODE");
  if(aMore && aCur && tok && !aScan) tuneGenre(aCur); };
$("#a_radar").onclick = () => { if(aRadar){ aRadar = null; $("#a_radar").classList.remove("on"); aDirty = true; aStat("RADAR OFF"); } else atlasRadar(); };
const setAMode = m => { aMode = typeof m === "string" && Object.hasOwn(NOISE, m) ? m : "sound"; LS.set("ra_amode", aMode); $("#a_mode").textContent = aMode.toUpperCase(); };
$("#a_mode").onclick = () => { const k = Object.keys(NOISE); setAMode(k[(k.indexOf(aMode)+1) % k.length]); aStat("PLAYING “" + NOISE[aMode].trim().toUpperCase() + " …” PLAYLISTS"); };
$("#a_fit").onclick = () => { av.z = 1; aClamp(); aTrail = []; aBridge = []; aRadar = null; $("#a_radar").classList.remove("on"); aDirty = true; };
/* Where the playing artist lives. announce = the HERE button. follow = a new song came on: the map goes to its genre by
   itself, unless the map put that music on air (then it stays on the genre you picked) or a scan is running. */
/* A second source for when MusicBrainz is busy (it answers 503 for minutes at a time) or has nothing: Wikidata, asked by
   the artist's Spotify id, so no name has to match. Its labels read "pop music", "East Coast hip-hop": brought to the
   map's spelling. Same switch as the MusicBrainz lookups. */
async function wdGenres(id){ if(!/^[A-Za-z0-9]{10,40}$/.test(String(id))) return [];
  const q = 'SELECT ?l WHERE { ?a wdt:P1902 "' + id + '"; wdt:P136 ?g. ?g rdfs:label ?l. FILTER(LANG(?l)="en") } LIMIT 12';
  const r = await fetchTimed("https://query.wikidata.org/sparql?format=json&query=" + encodeURIComponent(q), { referrerPolicy:"no-referrer", credentials:"omit" }, 10000); if(!r.ok) throw new Error("wd " + r.status);
  const out = []; for(const b of (await r.json())?.results?.bindings || []){ const n = String(b?.l?.value || "").toLowerCase().replace(/hip-hop/g, "hip hop").replace(/\s+music$/, "").trim(); if(n && n.length < 60 && !out.includes(n)) out.push(n); }
  return out.slice(0, 8); }
async function updateHere(announce, follow){
  if(isSpoilerMasked()) return;
  const t = S.track, id = t?.artistId; if(t?.local){ aHere = []; aDirty = true; if(announce) aStat("A FILE FROM THIS PC · GENRES AREN'T LOOKED UP"); return; }
  if(!id || !tok){ aHere = []; aDirty = true; if(announce) aStat("NOTHING PLAYING"); return; }
  if(follow && playSrc !== "atlas" && !aScan){ announce = true; if(aCur){ aCur = null; aDirty = true; } }
  let gs = artG.get(id), busy = false; if(!gs){ try{ gs = (await api("/artists/" + id)).genres || []; }catch{ gs = []; }
    if(!gs.length && mbOn){ if(announce && !mbCache.has(id)) aStat("LOOKING UP " + String(t.artistName).toUpperCase() + "…");
      try{ gs = await mbGenres(id, t.artistName); }catch{ gs = []; busy = true; }
      if(!gs.length){ try{ const w = await wdGenres(id); if(w.length){ gs = w; mbCache.set(id, w); LS.set("ra_mbg", Object.fromEntries([...mbCache].filter(e => e[1].length))); } }catch{ busy = true; } }
      if(!gs.length && busy) gs = null; }
    if(gs) artG.set(id, gs); else gs = []; }
  if(S.track?.artistId !== id || isSpoilerMasked()) return; learnGenres(gs); aHere = gs.map(n => GBY.get(n.toLowerCase())).filter(Boolean); aDirty = true;
  if(announce){ aStat(gs.length ? (t.artistName + ": " + gs.join(", ")).toUpperCase() : busy ? "THE GENRE LOOKUP IS BUSY · PRESS HERE TO TRY AGAIN" : "NO GENRES LISTED FOR " + String(t.artistName).toUpperCase());
    if(aHere[0]){ av.z = Math.max(av.z, 2.5); av.cx = aHere[0].x; av.cy = aHere[0].y; aClamp(); } }
}
$("#a_here").onclick = () => updateHere(true);
const noiseLink = g => "https://everynoise.com/engenremap-" + g.n.toLowerCase().replace(/[^a-z0-9]/g, "") + ".html";
function atlasMenu(ev){ const g = aPick(ev); if(!g) return openMenu(ev);
  const play = m => () => { setScan(null); setAMode(m); tuneGenre(g); };
  showMenu(ev, [ { hd:g.n.toUpperCase() }, ...Object.keys(NOISE).map(m => ({ label:"Play “" + NOISE[m] + g.n + "”", fn:play(m), on:m === aMode })),
    { hr:1 },
    { label:"Radar blend (this + 4 closest neighbors)", fn:() => { aCur = g; atlasRadar(); } },
    ...(aCur && aCur !== g ? [{ label:"Bridge from " + aCur.n + " → " + g.n, fn:() => atlasBridge(aCur, g) }] : []),
    { label:"Tune Chrono Tuner: " + Math.round(tYear) + " × " + g.n, fn:() => { aCur = g; tGen = true; $("#t_gen").classList.add("on"); showWin("tun", true); tune(tYear); } },
    { label:"Search Spotify for this genre", fn:() => { showWin("pl", true); $("#q").value = `genre:"${g.n}"`; doSearch(); } },
    { hr:1 }, { label:"Open this genre on Every Noise at Once ↗", fn:() => { const a = document.createElement("a"); a.href = noiseLink(g); a.target = "_blank"; a.rel = "noopener"; a.click(); } },
    { label:"Look up genres on MusicBrainz and Wikidata (sends the artist's name or Spotify id)", fn:() => { mbOn = !mbOn; LS.set("ra_mb", mbOn); flash(mbOn ? "Genre lookups on" : "Genre lookups off"); }, on:mbOn } ]); }
function showCredits(){
  resetBonusCleanup(null);
  $("#setup .h").textContent = "About the Noise Atlas";
  $("#setupBody").innerHTML = `<p style="margin-top:0">The Noise Atlas is a tribute to <a href="https://everynoise.com/" target="_blank" rel="noopener"><b>Every Noise at Once</b></a>, created by <b>Glenn McDonald</b>:
    a map of thousands of music genres, with a scanner for sweeping across them. The map idea, its two axes and the scanner are his.</p>
    <p>The step window's pattern styles (rolls, trills, runningman, jumpstream, handstream, jumptrills, gluts, chordjack) are named and laid out as the help menu of <a href="https://etternaonline.com/" target="_blank" rel="noopener">Etterna</a> defines them.</p>
<p>When you click a genre, DayAmp looks for his <i>The Sound of…</i>, <i>The Pulse of…</i>, <i>The Edge of…</i> and <i>Intro to…</i> playlists (published by the Spotify account “The Sounds of Spotify”) and plays them.
    Those playlists stopped updating in 2024, after he left Spotify.</p>
    ${ownMap ? `<p>This map's ${ownMap.n} genres and their positions come from a map file of your own, loaded by the server${ownMap.credit ? `: <i>${String(ownMap.credit).replace(/[&<>"'`]/g, c => "&#" + c.charCodeAt(0) + ";")}</i>` : "."} ${GENRES.length - HAND} more were added as you played, each set down beside its nearest relative.</p>` : `<p>What is <b>not</b> his: this map's genre positions. ${HAND} are rough hand-placed guesses made for DayAmp, and ${GENRES.length - HAND} more were added as you played, each set down beside its nearest relative. None of it is data from his site. For the real thing, with 6,000+ genres, right-click any genre here and open it on everynoise.com.</p>`}
    <p>Classic skins: thousands are kept at the <a href="https://skins.webamp.org/" target="_blank" rel="noopener"><b>Winamp Skin Museum</b></a> (skins.webamp.org), part of Jordan Eldredge's Webamp project. Download one there and load it from the menu.</p>
    <p>Sing reads <a href="https://usdx.eu/format/" target="_blank" rel="noopener">UltraStar</a> .txt charts. Its wavelet pitch reader is a port of <a href="https://schmittmachine.com/dywapitchtrack/" target="_blank" rel="noopener"><b>dywapitchtrack</b></a> by Antoine Schmitt (MIT licence), and judging each beat once follows <a href="https://github.com/UltraStar-Deluxe/Play" target="_blank" rel="noopener"><b>UltraStar Play</b></a> (MIT), which uses the same reader.</p>
    <p>Also thanks to: Butterchurn and the MilkDrop preset authors; LRCLIB for lyrics.</p><button id="cl">Close</button>`;
  $("#cl").onclick = () => $("#setup").classList.remove("show"); $("#setup").classList.add("show");
}
setAMode(aMode);
{ const f = $("#afind"), match = () => { const q = f.value.trim().toLowerCase(); return q ? GENRES.find(g => g.n.startsWith(q)) || GENRES.find(g => g.n.includes(q)) || null : null; };
  f.addEventListener("input", () => { const g = match(); aHover = g; aDirty = true; if(g){ av.z = Math.max(av.z, 3); av.cx = g.x; av.cy = g.y; aClamp(); aStat("FOUND: " + g.n.toUpperCase() + " — ENTER TO PLAY"); } else if(f.value.trim()) aStat("NO GENRE LIKE THAT ON THIS MAP"); });
  f.addEventListener("keydown", e => { if(e.key === "Enter"){ const g = match(); if(g){ setScan(null); tuneGenre(g); f.value = ""; f.blur(); } } }); }
// if the pixel font can't load (offline), shrink the readouts so nothing clips
document.fonts?.ready.then(() => { if(![...document.fonts].some(f => f.family.replace(/["']/g, "") === "VT323" && f.status === "loaded")) document.body.classList.add("nofont"); for(const g of GENRES) g._w = null; aDirty = true; });

