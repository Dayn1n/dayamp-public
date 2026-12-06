"use strict";
/* DayAmp Easter-Egg Registry & Discovery: song/year/day/area triggers,
 * Clapper/Napster/LimeWire handlers, GameFAQs progress tracker, playlist rowMenu.
 */
/* ================= song eggs =================
   Every one answers with a real song. A row is a trigger and a title + artist; the song is found by search (never a fixed
   id, which differs by country), and when nothing matches the egg keeps its text line. A trigger may hold several
   answers with weights: the usual one is common, the odd ones rare, and the same one never comes twice running. */
const eggLast = new Map(), eggKey = s => String(s || "").normalize("NFKD").toLowerCase().replace(/[^a-z0-9]/g, "");
function eggPick(key, outs){ const last = eggLast.get(key), top = outs.reduce((b, o, i) => (o.w || 1) > (outs[b].w || 1) ? i : b, 0), pool = outs.length > 1 && last !== top ? outs.filter((o, i) => i !== last) : outs;   /* the usual answer may come again; an odd one never twice running, or the rare ones stop being rare */ let r = Math.random()*pool.reduce((a, o) => a + (o.w || 1), 0), pick = pool[pool.length - 1];
  for(const o of pool){ r -= o.w || 1; if(r < 0){ pick = o; break; } } eggLast.set(key, outs.indexOf(pick)); return pick; }
async function eggSongs(title, artist, id, skipId){ if(!tok) return []; locOff();   /* an egg plays from Spotify: the file stops first, so no lookup runs while it plays */ const out = [], held = [], seen = t => out.concat(held).some(o => o.uri === t.uri);
  /* market=from_token: Spotify marks what it thinks this account can play. A track it marks unplayable is still tried,
     last: Spotify's own app may play a relinked copy of it. Its reason is kept. */
  const add = t => { if(!t?.uri || seen(t)) return; if(t.is_playable === false){ held.push(t); eggErr ||= "Spotify marks it not playable here" + (t.restrictions?.reason ? " (" + t.restrictions.reason + ")" : ""); } else out.push(t); };
  if(id && !skipId && /^[A-Za-z0-9]{22}$/.test(id)){ try{ const t = await api("/tracks/" + id + "?market=from_token", { pri:"egg" }); if(t?.uri && t.is_playable !== false) return [t]; add(t); }catch(e){ eggErr = String(e?.message || e); } }   /* pinned track first; search fallback only when it is not playable */
  try{ const j = await eggSearch(title, artist), wa = eggKey(artist), wt = eggKey(title).slice(0, 8);
    for(const t of (j?.tracks?.items || []).filter(Boolean)) if(eggKey(t.name).includes(wt) && (t.artists || []).some(a => { const k = eggKey(a.name); return k && (k.includes(wa) || wa.includes(k)); })) add(t); }catch(e){ eggErr = String(e?.message || e); }
  const odd = t => !ODD_VER.test(title) && ODD_VER.test(t.name || "") ? 1 : 0;   /* a remix or a cover is tried after the record itself */
  return [...out.sort((a, b) => odd(a) - odd(b)), ...held.sort((a, b) => odd(a) - odd(b))]; }
const ODD_VER = /\b(remix|re-?mix|cover|karaoke|instrumental|sped ?up|slowed|nightcore|8-?bit|tribute|piano version|lo-?fi)\b/i;
/* An egg's song search: this browser's own caches first (inside api), then the server's shared table (one friend's
   lookup serves everyone, since Spotify's limit is per app), then Spotify itself, whose answer is shared back.
   A file:// page or an older server has no table: that step just misses. */
const lookKey = (title, artist) => "egg " + title + " | " + artist;
async function eggSearch(title, artist){ const url = "/search?type=track&limit=10&market=from_token&q=" + encodeURIComponent('track:"' + title + '" artist:"' + artist + '"');
  const near = apiMem.get(url) || apiDiskGet()[url]; if(near) return api(url, { pri:"egg" });
  const shared = location.protocol !== "file:" && !!tok?.refresh_token;   /* a real sign-in only */
  if(shared){ try{ const r = await fetch("/api/lookup?k=" + encodeURIComponent(lookKey(title, artist)), { cache:"no-store" });
    if(r.ok){ const t = ((await r.json())?.tracks || []).filter(x => x && typeof x.uri === "string" && /^spotify:track:[A-Za-z0-9]{22}$/.test(x.uri) && typeof x.name === "string" && Array.isArray(x.artists)).slice(0, 10);   /* checked again on the way in: the table is shared */
      if(t.length){ const data = { tracks:{ items:t.map(x => ({ uri:x.uri, id:x.uri.slice(14), name:x.name.slice(0, 200), artists:x.artists.filter(n => typeof n === "string").slice(0, 8).map(n => ({ name:n.slice(0, 200) })) })) } };
      apiMem.set(url, { at:Date.now(), data }); return data; } } }catch{} }
  const j = await api(url, { pri:"egg" });
  const tracks = (j?.tracks?.items || []).filter(t => t?.uri && /^spotify:track:/.test(t.uri)).slice(0, 10).map(t => ({ uri:t.uri, name:String(t.name || "").slice(0, 200), artists:(t.artists || []).slice(0, 8).map(a => String(a?.name || "").slice(0, 200)) }));
  if(tracks.length && shared) fetch("/api/lookup", { method:"POST", headers:{ "Content-Type":"application/json", "X-DayAmp":"1" }, body:JSON.stringify({ k:lookKey(title, artist), tracks }) }).catch(() => {});
  return j; }
async function eggSong(title, artist, id){ return (await eggSongs(title, artist, id))[0] || null; }
let eggErr = "";   /* why the last lookup failed (a rate limit, a lost token), shown with the egg's own line */
async function eggPlay(sg, queue, opt){ eggErr = ""; playErr = ""; const asked = !!queue;   /* an egg song starts immediately unless queued; eggBack restores the prior track */
  const was = !queue && !opt && S.playing && S.track?.uri ? { uri:S.track.uri, ctx:S.ctx, pos:curPos() } : null; const rows = Array.isArray(sg[0]) ? sg : [sg]; let song = rows[0], all = [], found = 0;   /* a song may be a list of rows: the next credit is tried when one finds nothing or will not start */
  for(const r of rows){ song = r; all = await eggSongs(r[0], r[1], r[2]); found += all.length;
  for(let i = 0; i < all.length && i < 4; i++){ const t = all[i];   /* the next match when one will not start (another release, a clean version) */
    if(queue){ try{ await api("/me/player/queue?uri=" + encodeURIComponent(t.uri) + "&" + dev(), { method:"POST" }); return t; }catch(e){ playErr = String(e?.message || e); continue; } }
    if(await ctl.playCtx({ uris:[t.uri], ...(opt || {}) }, null, true, t) !== false){ if(was) eggBackArm(t.uri, was); return t; }
    if(i === 0 && song[2] && t.uri.endsWith(song[2])) all = [t, ...(await eggSongs(song[0], song[1], song[2], true)).filter(o => o.uri !== t.uri)]; } }   /* pinned id refused: fall back to search */
  if(found && !queue) for(const r of rows){ if(r[2]) apiForget("/tracks/" + r[2] + "?market=from_token");   /* the shared table keeps its copy: another friend's market may play it */ apiForget("/search?type=track&limit=10&market=from_token&q=" + encodeURIComponent('track:"' + r[0] + '" artist:"' + r[1] + '"')); }   /* found but refused: look again next time */
  song = rows[0]; const why = found ? [playErr, eggErr].filter(Boolean).join("; ") : eggErr; if(why) flash((found ? "Spotify would not play \u201c" : "Could not look up \u201c") + song[0] + "\u201d: " + why.slice(0, 90), true);   /* say why, so a miss is never a mystery */
  return null; }
/* Dial every egg dry-run. The song check above asks Spotify for each song; this one fires each sheet
   row's own trigger through its real path (search words, the three boxes' keys, tuner years, second times, zips, the map)
   and watches what it would play. A dry run: playback calls go to a recorder, nothing is queued, the tones are silent,
   and every ra_ key is put back after, so it unlocks nothing. The lookups are real, one at a time. A trigger that rolls
   dice is fired six times, at fixed rolls, so every branch shows. trigSteps is also the list the egg tests fire, so the
   two cannot drift apart. */
const TC_ROLLS = [.03, .2, .4, .6, .8, .97], TC_T = { speed:65, call:200, gap:20, api:350, quiet:100 };
const TC_ANY = new Set(["BEIGE:wrongnumber", "BEIGE:mf-wrong"]);   /* these rows play another row's song on purpose */
function trigHelpers(o){ const click = el => el && el.click(), key = k => click([...$$("#setupBody .pad button")].find(b => (b.dataset.k || b.dataset.c) === String(k)));
  const wait = async m => { await o.sleep(o.call*(m || 1)); for(let i = 0; i < 8 && /RINGING|DIALLING/.test($("#setupBody .lcd")?.textContent || ""); i++) await o.sleep(o.call/2); if(o.idle) await o.idle(); };   /* a call still ringing gets its time */
  const h = { fix:null, click, key, sleep:o.sleep, wait, mark:() => o.mark && o.mark(),
    close(){ if(o.seen) o.seen(); hangUp(); click($("#cl")); },
    async word(q, m){ phreak(q); await wait(m); h.close(); },
    async beige(num, f, fLast){ h.fix = f ?? null; beigeBox(); for(let i = 0; i < num.length; i++){ if(i === num.length - 1 && fLast != null) h.fix = fLast; key(num[i]); } await wait(); h.fix = null; h.close(); await o.sleep(o.gap); },
    async blue(num, f, keep){ if(!keep) codeRun = []; h.fix = f ?? null; blueBox(); click($("#bb_26")); key("KP"); for(const d of num) key(d); key("ST"); await wait(); h.fix = null; h.close(); await o.sleep(o.gap); },
    async red(coins){ redBox(); for(const c of coins) key(c); await wait(); h.close(); },
    async year(y){ try{ await tune(y); }catch{} await wait(); } };
  return h; }
function trigSteps(){ const out = [], have = new Set(), add = (key, how, run, one) => { if(have.has(key)) return; have.add(key); out.push({ key, how, run, one:!!one }); };
  const fmt = n => n.length === 7 ? n.slice(0, 3) + "-" + n.slice(3) : n.length === 10 ? n.slice(0, 3) + "-" + n.slice(3, 6) + "-" + n.slice(6) : n.length === 11 ? n[0] + "-" + fmt(n.slice(1)) : n;
  /* the search box */
  for(const w of ["2600", "bluebox", "redbox", "silverbox", "greenbox", "evan doorbell"]) add(w === "evan doorbell" ? "SRCH:evandoorbell" : "SRCH:" + w, "search: " + w, h => h.word(w));
  add("SRCH:beigebox", "search: beigebox, on the Beige Box theme", async h => { const was = themeName; themeName = "beige"; try{ await h.word("beigebox"); }finally{ themeName = was; } });
  for(const w of Object.keys(EGG_WORDS)) if(w !== "bekindrewind" && w !== "joshua" && w !== "textfiles" && w !== "cracktro") add(wordKey(w), "search: " + w, h => h.word(w, w === "napster" ? 2 : 1));
  /* the beige box */
  add("BEIGE:clips", "the clips, Beige Box theme", async h => { h.click($("#clips")); await h.wait(.3); h.close(); });
  add("BEIGE:lineman", "clip on, the 8% branch", async h => { h.fix = .01; beigeBox(); h.fix = null; await h.wait(); h.close(); }, true);
  add("BEIGE:wrongnumber", "beige box: 867-5309, the 6% branch", h => h.beige("8675309", .5, .03), true);
  add("BEIGE:rungout", "beige box: a number that rings out", h => h.beige("6345789", .95), true);
  add("BEIGE:repair", "beige box: three dead calls running", async h => { h.fix = .5; beigeBox(); for(let i = 0; i < 3; i++){ for(const d of "1234567") h.key(d); await h.wait(.35); } await h.wait(); h.fix = null; h.close(); }, true);
  add("BEIGE:busy", "beige box: any other seven digits", h => h.beige("1234567"));
  for(const [k, f, how] of [["BEIGE:mf-spell", .5, "777-3456, then a movie spelled (529)"], ["BEIGE:mf-wrong", .05, "777-3456, spelled, the 10% branch"]])
    add(k, "beige box: " + how, async h => { h.fix = .5; beigeBox(); for(const d of "7773456") h.key(d); await h.wait(.8); h.fix = f; for(const d of "529") h.key(d); await h.wait(); h.fix = null; h.close(); }, true);
  add("BEIGE:psychic-right", "beige box: the psychic line, the 15% branch (a made-up queue)", async h => { const was = api; api = async (p, o) => p.startsWith("/me/player/queue") ? { queue:[{ name:"Q", artists:[{ name:"B" }], uri:"spotify:track:" + "q".repeat(22) }] } : was(p, o);
    try{ await h.beige("19007792442", .1); }finally{ api = was; } }, true);
  for(const n of new Set([...Object.keys(SONG_NUMS), ...Object.keys(BEIGE_ANS), ...Object.keys(BOOMER)])) add("BEIGE:" + n, "beige box: " + fmt(n), h => h.beige(n));
  /* the blue box */
  add("BLUE:holstens", "blue box: KP 973 ST, the 1-in-4 branch", h => h.blue("973", .1), true);
  add("BLUE:ccitt5", "blue box: 2400+2600 (CCITT #5 international)", async h => { blueBox(); h.click($("#bb_intl")); await h.wait(.25); h.close(); });
  for(const n of [...Object.keys(CODE_SONGS), ...Object.keys(TRUNKS), ...Object.keys(ZIP_SONGS)]) add("BLUE:" + n, "blue box: KP " + n + " ST", h => h.blue(n));
  for(const d of EGG_DOC) if(d[0] === "BLUE" && /^\d+$/.test(d[1]) && !d[3]) add("BLUE:" + d[1], "blue box: KP " + d[1] + " ST", h => h.blue(d[1]));
  const luda = [...LUDA_CODES.keys()];
  for(const [k, n] of [["BLUE:dial", Object.keys(CODE_SONGS).slice(-1)[0]], ["BLUE:year", "1979"], ["BLUE:songnum", "2813308004"], ["BLUE:boomer", "7672676"], ["BLUE:city", "316"], ["BLUE:nongeo", "800"], ["BLUE:luda", luda[0]]]) add(k, "blue box: KP " + n + " ST", h => h.blue(n));
  add("BLUE:areacodes", "blue box: " + luda.slice(0, CODE_RUN).join(", ") + " in a row", async h => { codeRun = []; for(const n of luda.slice(0, CODE_RUN)) await h.blue(n, null, true); });
  add("BLUE:map", "blue box: a code, then MAP", async h => { await h.blue("510"); blueBox(); h.click($("#bb_map")); await h.sleep(30); showWin("amap", false); h.close(); });
  /* second (and third) times */
  for(const k of Object.keys(AGAIN)){ const [sec, x] = k.split(":"), times = sec === "TUNE" ? 2 : TRUNKS[x] ? 3 : 2, go = h => sec === "TUNE" ? h.year(+x) : h.blue(x);
    add(k + "-again", (sec === "TUNE" ? "tuner: " : "blue box: KP ") + x + (sec === "TUNE" ? "" : " ST") + ", " + (times === 3 ? "a third time" : "a second time"), async h => { for(let i = 1; i < times; i++) await go(h); h.mark(); await go(h); }); }
  /* the red box */
  add("RED:coins", "red box: 25, 10, 5 cents", h => h.red([25, 10, 5])); add("RED:40c", "red box: 25, 10, 5 cents (40)", h => h.red([25, 10, 5])); add("RED:15c", "red box: 10, 5 cents", h => h.red([10, 5]));
  for(const [c, v] of Object.entries(RED_TOTALS)){ const coins = []; let left = +c; for(const x of [25, 10, 5]) while(left >= x){ coins.push(x); left -= x; } add(v[0], "red box: $" + (c/100).toFixed(2) + " in coins", h => h.red(coins)); }
  /* the step game */
  add("STEP:glow", "steps: a full combo", async h => { LS.del("ra_glow"); const was = sp.play; sp.play = true; sp.n = 30; sp.maxCombo = 30; try{ stepScoreReset(true); }finally{ sp.play = was; } await h.wait(.3); });
  /* tuner years */
  for(const r of cheatRows()) if(r.sec === "TUNE" && /^\d{4}$/.test(r.k)) add(r.key, "tuner: " + r.k, h => h.year(+r.k));
  /* days and times (the clock is faked; only while music plays) */
  const day = (key, how, d) => add(key, how, async h => { const was = S.playing; S.playing = true; daySongDue.busy = false; LS.del("ra_eggday"); try{ await daySongTick(d); await h.wait(.3); }finally{ S.playing = was; } });
  for(const k of Object.keys(DAY_SONGS)){ const [m, dd] = k.split("-"); day("TIME:" + k, "the clock on " + m + "/" + dd + ", music on", new Date(2026, m - 1, +dd, 12)); }
  day("TIME:clock", "the clock at 3:34, music on", new Date(2026, 0, 5, 3, 34)); day("TIME:f13", "Friday the 13th, music on", new Date(2026, 10, 13, 12));
  day("TIME:fri", "a Friday, music on", new Date(2026, 10, 20, 12)); day("TIME:arrive", "a Friday, music on", new Date(2026, 10, 20, 12));
  for(const k of Object.keys(EGG_DAYS)){ const [m, dd] = k.split("-"); add("TIME:" + k, "the page opened on " + m + "/" + dd, async h => { eggDayLine(new Date(2026, m - 1, +dd, 12)); await h.sleep(20); }); }
  /* last: the file answers only once the phones have told you about it (or on an unlocked browser) */
  add("SRCH:gamefaqs", "search: gamefaqs", async h => { const q = $("#q"), was = q.value; q.value = "gamefaqs"; try{ await doSearch(); await h.wait(.3); h.close(); }finally{ q.value = was; } });
  return out; }
/* which sheet rows name a song, and which rows a played track belongs to */
function trigOwners(rows){ const kv = new Map(rows.map(r => [r.key, eggKey(r.k + " " + r.v)])), songs = auditRows().map(s => ({ ...s, tk:eggKey(s.title), ak:eggKey(s.artist).slice(0, 6) })).filter(s => s.tk);
  for(const s of songs) s.owners = rows.filter(r => kv.get(r.key).includes(s.tk) && (!s.ak || kv.get(r.key).includes(s.ak))).map(r => r.key);
  const named = new Set(songs.flatMap(s => s.owners));
  const of = (uri, t) => songs.filter(s => s.id && uri.endsWith(s.id) || !!t && eggKey(t.name).includes(s.tk.slice(0, 8)) && (t.artists || []).some(a => { const k = eggKey(a); return !!k && (!s.ak || k.includes(s.ak) || s.ak.includes(k.slice(0, 6))); }));
  for(const r of rows) if(/ - /.test(r.v) && /[A-Z]/.test(r.v)) named.add(r.key);   /* a row that names a song in its own words (a table the song check does not walk) */
  return { named, of, kv, text:new Map(rows.map(r => [r.key, r.k + " " + r.v])) }; }
function trigVerdict(own, roll, J, tracks){ const reach = roll.reached, judge = reach.includes(own) ? reach : reach.length ? reach : [own], went = reach.includes(own) || !reach.length ? "" : reach.join(" ");
  if(!reach.length) return { st:"DIDN'T REACH THIS ROW", went };
  const names = reach.includes(own) ? J.named.has(own) : judge.some(k => J.named.has(k)), any = judge.some(k => TC_ANY.has(k));
  const quiet = judge.some(k => /busy|hangs up|goes dead|no song|line only|refuse/i.test(J.kv.has(k) ? J.text.get(k) : ""));   /* the sheet lists a branch with no song */
  if(!roll.plays.length) return { st:!names || quiet ? "ok" : roll.asks.some(a => !a.n) ? "FALLBACK TEXT" : "NOTHING PLAYED", went };
  let first = null;
  for(const p of roll.plays){ const t = tracks.get(p.uri), owners = J.of(p.uri, t).flatMap(s => s.owners), tk = t ? eggKey(t.name).slice(0, 10) : "";
    const said = !!t && judge.some(k => { const v = J.kv.get(k) || ""; return (t.artists || []).some(a => eggKey(a).length >= 4 && v.includes(eggKey(a).slice(0, 8))) && (v.includes(tk) || J.text.get(k).includes(t.artists[0])); });   /* the row's own words name the song, or its artist */
    if(!names || any || said || owners.some(k => judge.includes(k))) return { st:"ok", went };
    first ||= owners.length ? { st:"OTHER EGG'S SONG", who:owners.find(k => !judge.includes(k)), went } : { st:"NOT THIS ROW'S SONG", went }; }
  return first; }
async function trigCheck(){ const me = ++trigCheck.run, rows = cheatRows(), steps = new Map(trigSteps().map(s => [s.key, s])), marks = LS.get("ra_trigcheck") || {};
  $("#setupBody").innerHTML = ""; $("#setup").classList.remove("show"); $("#tcw")?.remove();
  const box = document.createElement("div"); box.id = "tcw";
  box.innerHTML = `<div class="dlg" style="width:min(1180px,97vw)"><div class="h">Dial every egg · ${rows.length} rows · a dry run, nothing plays</div><div class="b">
    <div id="tc_sum" style="font-weight:bold;margin-bottom:6px"></div><div style="max-height:64vh;overflow:auto;border:1px solid #888;background:#fff;color:#111"><table id="tc_t" style="border-collapse:collapse;font:12px Tahoma,Verdana,sans-serif;width:100%;table-layout:fixed"><thead><tr style="position:sticky;top:0;background:#ddd"><th style="width:13%">Trigger</th><th style="width:21%">Sheet says</th><th style="width:29%">Would play</th><th style="width:19%">LCD line</th><th style="width:7%">Status</th><th style="width:3.5em">Wrong?</th><th style="width:9%">Note</th></tr></thead><tbody></tbody></table></div>
    <div style="margin-top:8px"><button id="tc_bad">Show only problems</button> <button id="tc_save">Save as .json</button> <button id="tc_cl">Close</button></div></div></div>`;
  document.body.append(box);
  const tb = $("#tc_t tbody"), n = { done:0, ok:0, bad:0 }, t0 = Date.now(); let note = "";
  const sum = () => { const left = rows.length - n.done, per = n.done ? (Date.now() - t0)/n.done : 0; $("#tc_sum").textContent = n.done + " of " + rows.length + " fired · " + n.ok + " look right · " + n.bad + " to look at" + (left && trigCheck.run === me ? " · dialling…" + (per ? " about " + Math.ceil(left*per/60000) + " min left" : "") : "") + (note ? " · " + note : ""); };
  const cell = (tr, t) => { const td = document.createElement("td"); td.style.cssText = "border-top:1px solid #ccc;padding:3px 5px;vertical-align:top;overflow-wrap:anywhere;white-space:normal";   /* .dlg td:first-child is nowrap */ if(t != null) td.textContent = t; tr.append(td); return td; };
  const res = rows.map(r => { const tr = document.createElement("tr"), s = steps.get(r.key); tr.dataset.key = r.key; cell(tr, s ? s.how : "-"); cell(tr, (r.k + ": " + r.v).slice(0, 220));
    const pl = cell(tr, "…"), lc = cell(tr, ""), st = cell(tr, s ? "…" : "NO TRIGGER"), w = cell(tr), nt = cell(tr);
    const cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = !!marks[r.key]?.wrong; cb.onchange = () => { marks[r.key] = { ...(marks[r.key] || {}), wrong:cb.checked }; LS.set("ra_trigcheck", marks); }; w.append(cb);
    const ni = document.createElement("input"); ni.style.cssText = "width:100%;box-sizing:border-box"; ni.maxLength = 200; ni.value = marks[r.key]?.note || ""; ni.onchange = () => { marks[r.key] = { ...(marks[r.key] || {}), note:ni.value.slice(0, 200) }; LS.set("ra_trigcheck", marks); }; nt.append(ni);
    tb.append(tr); return { r, s, tr, pl, lc, st, rolls:[], status:s ? "" : "NO TRIGGER" }; });
  $("#tc_bad").onclick = () => { const b = $("#tc_bad"), on = !b.dataset.on; b.dataset.on = on ? 1 : ""; b.textContent = on ? "Show all" : "Show only problems"; for(const x of res) x.tr.style.display = on && x.status === "ok" && !marks[x.r.key]?.wrong ? "none" : ""; };
  $("#tc_save").onclick = () => { const data = res.map(x => ({ key:x.r.key, trigger:x.s ? x.s.how : "", sheet:x.r.v, status:x.status, rolls:x.rolls, mark:marks[x.r.key] || null }));
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ made:new Date().toISOString(), rows:data }, null, 1)], { type:"application/json" })); a.download = "dayamp-trigger-check.json"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
  $("#tc_cl").onclick = () => { trigCheck.run++; box.remove(); cheatOpen(); };
  sum(); if(!tok){ $("#tc_sum").textContent = "Connect Spotify first: the check looks each song up the way the egg does."; return; }
  /* the dry run: every way out to the speakers or to Spotify's playback goes to a recorder for as long as this runs */
  const real = { api, eggSongs, phTone, flash, flashTitle, mtvViz, cyberOn, locOff, eggBackArm, rnd:Math.random, st:window.setTimeout, ctl:{ ...ctl } };
  const g = { tYear, redTab, clapUntil, clapLast, fakeTitle, limeLast, themeName, codeRun:codeRun.slice(), eggI, playing:S.playing, turns:[codeTurn, trunkTurn, tuneTurn, againTurn].map(o => ({ ...o })), last:new Map(eggLast) };
  const snap = {}; for(let i = 0; i < localStorage.length; i++){ const k = localStorage.key(i); if(/^ra_/.test(k) && k !== "ra_trigcheck" && k !== "ra_eggc") snap[k] = localStorage.getItem(k); }
  const lsBack = () => { for(const k of Object.keys(localStorage)) if(/^ra_/.test(k) && k !== "ra_trigcheck" && k !== "ra_eggc" && !(k in snap)) localStorage.removeItem(k); for(const [k, v] of Object.entries(snap)) if(localStorage.getItem(k) !== v) localStorage.setItem(k, v); };
  const st = real.st.bind(window), sleep = ms => new Promise(z => st(z, ms)), tracks = new Map(), keep = t => { if(t?.uri && !tracks.has(t.uri)) tracks.set(t.uri, { name:String(t.name || ""), artists:(t.artists || []).map(a => String(a?.name ?? a)) }); };
  const tc = { roll:.5, used:0, phase:0, plays:[], asks:[], lines:[], busy:0 }; let chain = Promise.resolve(), lastAt = 0;
  const one = f => { const p = chain.then(f, f); chain = p.catch(() => {}); return p; }, gate = async () => { const w = lastAt + TC_T.api - Date.now(); if(w > 0) await sleep(w); lastAt = Date.now(); };
  const cool = async () => { const w = Math.max(3000, coolUntil - Date.now() + 800); note = "Spotify asked to slow down, waiting " + Math.ceil(w/1000) + " s"; sum(); await sleep(w); note = ""; sum(); };
  const slow = e => /rate limit|429/i.test(String(e?.message || e || ""));
  const play = (uri, via) => { if(uri) tc.plays.push({ uri, via, phase:tc.phase }); };
  const h = trigHelpers({ sleep, call:TC_T.call, gap:TC_T.gap, mark:() => { tc.phase++; LS.set("ra_found", {}); },
    seen:() => { for(const e of $$("#setupBody .lcd, #setupBody .lore")){ const t = e.textContent.trim(); if(t) tc.lines.push({ t, phase:tc.phase }); } },
    idle:async () => { for(let q = 0, i = 0; i < 600 && q*40 < TC_T.quiet; i++){ await sleep(40); q = tc.busy ? 0 : q + 1; } } });
  document.body.classList.add("tc-run");
  try{
    api = async (p, o = {}) => { const m = String(o.method || "GET").toUpperCase();
      if(m !== "GET" || o.body){ if(/^\/me\/player\/queue\?uri=/.test(p)) play(decodeURIComponent(p.split("uri=")[1].split("&")[0]), "queue"); return {}; }   /* nothing that changes playback leaves the page */
      tc.busy++; try{ let j;
        for(let a = 0; ; a++){ try{ j = await (o.pri === "egg" || apiMem.has(p) ? real.api(p, o) : one(async () => { await gate(); return real.api(p, o); })); break; }catch(e){ if(a >= 3 || !slow(e)) throw e; await cool(); } }
        for(const t of j?.tracks?.items || []) keep(t); if(j?.uri) keep(j); return j; }finally{ tc.busy--; } };
    eggSongs = async (t, a, id, skip) => { tc.busy++; try{ const u = "/search?type=track&limit=10&market=from_token&q=" + encodeURIComponent('track:"' + t + '" artist:"' + a + '"'), hit = (apiMem.has(u) || !!apiDiskGet()[u]) && !id; let r = [];
        for(let k = 0; k < 4; k++){ r = await one(async () => { if(!hit) await gate(); return real.eggSongs(t, a, id, skip); }); if(r.length || !slow(eggErr)) break; await cool(); }
        r.forEach(keep); tc.asks.push({ title:t, artist:a, n:r.length, phase:tc.phase }); return r; }finally{ tc.busy--; } };
    for(const k of Object.keys(ctl)) if(typeof ctl[k] === "function") ctl[k] = async () => true;
    ctl.playCtx = async (body, kind, x, t) => { keep(t); play(body?.offset?.uri || body?.uris?.[0] || body?.context_uri, "play"); return true; };
    phTone = (f, at, len) => (at || 0) + (len || 0); flash = t => { t = String(t || ""); if(t && !/^Secret found/.test(t)) tc.lines.push({ t, phase:tc.phase }); }; flashTitle = flash;
    mtvViz = () => {}; cyberOn = () => {}; locOff = () => {}; eggBackArm = () => {};
    Math.random = () => { tc.used++; return h.fix ?? tc.roll; };
    window.setTimeout = (f, d, ...a) => st(f, Math.max(0, (d || 0)/TC_T.speed), ...a);   /* the rings and pauses of a call, quickly */
    const J = trigOwners(rows);
    for(const x of res){ if(me !== trigCheck.run) break; if(!x.s){ n.done++; n.bad++; sum(); continue; }
      for(let ri = 0; ri < TC_ROLLS.length && me === trigCheck.run; ri++){
        lsBack(); LS.set("ra_found", {}); for(const o of g.turns.map((_, i) => [codeTurn, trunkTurn, tuneTurn, againTurn][i])) for(const k of Object.keys(o)) delete o[k];
        eggLast.clear(); codeRun = []; eggI = 0; hangUp(); clapUntil = 0; fakeTitle = null; limeLast = -1; redTab = g.redTab; S.playing = g.playing; eggBack = null;
        Object.assign(tc, { roll:x.s.one ? .5 : TC_ROLLS[ri], used:0, phase:0, plays:[], asks:[], lines:[] }); h.fix = null; let err = "";
        try{ await x.s.run(h); }catch(e){ err = String(e?.message || e).slice(0, 120); } await h.wait(.2); hangUp();
        const ph = tc.phase, roll = { roll:x.s.one ? null : tc.roll, plays:tc.plays.filter(p => p.phase === ph).map(p => ({ uri:p.uri, via:p.via, ...(tracks.get(p.uri) || {}) })), asks:tc.asks.filter(a => a.phase === ph), reached:Object.keys(foundGet()),
          lines:[...new Set(tc.lines.filter(l => l.phase === ph).map(l => l.t))].slice(0, 6), err };
        roll.v = trigVerdict(x.r.key, roll, J, tracks); x.rolls.push(roll);
        if(x.s.one || (ri === 0 && !tc.used)) break; }
      if(me !== trigCheck.run) break;
      const bad = x.rolls.filter(r => r.v.st !== "ok"), sig = new Set(x.rolls.map(r => r.plays.map(p => p.uri).join() + "|" + r.reached.slice().sort().join()));
      x.status = !bad.length ? "ok" : sig.size > 1 && bad.length < x.rolls.length ? "BRANCH DIFFERS" : bad[0].v.st;
      x.pl.textContent = ""; const sig1 = r => r.plays.map(p => p.uri).join() + "|" + r.v.st + "|" + r.v.went, runs = [];   /* rolls in a row that came out the same take one line */
      for(const r of x.rolls){ const l = runs[runs.length - 1]; if(l && sig1(l[0]) === sig1(r)) l.push(r); else runs.push([r]); }
      for(const run of runs){ const r = run[0], d = document.createElement("div"); d.dataset.rolls = run.length;
        d.append(document.createTextNode(x.rolls.length === 1 ? "once: " : run.length === x.rolls.length ? "all " + run.length + " rolls: " : run.length > 1 ? "rolls " + r.roll + " to " + run[run.length - 1].roll + ": " : "roll " + r.roll + ": "));
        if(!r.plays.length) d.append(document.createTextNode("nothing" + (r.asks.some(a => !a.n) ? " (Spotify found no " + r.asks.filter(a => !a.n).map(a => a.title + " - " + a.artist).join(", ") + ")" : "")));
        r.plays.forEach((p, i) => { if(i) d.append(document.createTextNode(", then ")); const a = document.createElement("a"), [, kind, id] = p.uri.split(":"); a.href = "https://open.spotify.com/" + kind + "/" + id; a.target = "_blank"; a.rel = "noopener noreferrer"; a.textContent = p.name ? p.name + " - " + (p.artists || []).join(", ") : p.uri; d.append(a); });
        if(r.v.st !== "ok") d.append(document.createTextNode(" [" + r.v.st + (r.v.who ? ": that is " + r.v.who : "") + "]")); if(r.v.went) d.append(document.createTextNode(" (went to " + r.v.went + ")")); if(r.err) d.append(document.createTextNode(" error: " + r.err));
        x.pl.append(d); }
      x.lc.textContent = [...new Set(x.rolls.flatMap(r => r.lines))].join(" | ").slice(0, 300);
      x.st.textContent = x.status; x.st.style.color = x.status === "ok" ? "#070" : "#b00"; x.st.style.fontWeight = "bold";
      n.done++; x.status === "ok" ? n.ok++ : n.bad++; sum(); }
    await sleep(1200);   /* late timers of the last call land on the recorder, not on the speakers */
    for(const x of res.filter(x => x.status !== "ok").reverse()) tb.prepend(x.tr);   /* the ones to look at, first */
  }finally{
    api = real.api; eggSongs = real.eggSongs; phTone = real.phTone; flash = real.flash; flashTitle = real.flashTitle; mtvViz = real.mtvViz; cyberOn = real.cyberOn; locOff = real.locOff; eggBackArm = real.eggBackArm;
    Math.random = real.rnd; window.setTimeout = real.st; Object.assign(ctl, real.ctl); hangUp(); eggBack = null;
    lsBack(); ({ tYear, redTab, clapUntil, clapLast, fakeTitle, limeLast, themeName, eggI } = g); codeRun = g.codeRun; S.playing = g.playing; eggLast.clear(); for(const [k, v] of g.last) eggLast.set(k, v);
    [codeTurn, trunkTurn, tuneTurn, againTurn].forEach((o, i) => { for(const k of Object.keys(o)) delete o[k]; Object.assign(o, g.turns[i]); });
    document.body.classList.remove("tc-run"); $("#setupBody").innerHTML = ""; $("#setup").classList.remove("show"); try{ drawDial(); }catch{} sum(); } }
trigCheck.run = 0;
/* After an egg song: if it played to its end, the song that was on comes back where it was. Skipping it, picking
   another song, or a new egg song first all drop the plan: DayAmp never fights you for the music. */
let eggBack = null;
function eggBackArm(uri, was){ if(eggBack) clearInterval(eggBack.iv); const b = eggBack = { uri, was, seen:false, last:0, dur:0, t0:Date.now() };
  b.iv = setInterval(async () => { if(eggBack !== b) return clearInterval(b.iv);
    const drop = () => { clearInterval(b.iv); if(eggBack === b) eggBack = null; };
    if(Date.now() - b.t0 > 30*60e3 || (!b.seen && Date.now() - b.t0 > (b.was.wait || 20000))) return drop();   /* it never started, or something is off (a list waits for its last song) */
    const same = S.track?.uri === b.uri;
    if(same){ b.seen = true; b.dur = S.dur || b.dur; if(S.playing) b.last = curPos(); }
    const ended = b.seen && b.dur > 0 && b.last >= b.dur - 6000;
    if(same && (S.playing || !ended)) return;   /* still on, or paused part way */
    if(!b.seen) return;
    drop(); if(!ended) return;   /* skipped or changed by hand: leave it */
    const w = b.was; if(w.genre){ const g = GBY.get(w.genre); if(g){ showWin("atl", true); setScan(null); tuneGenre(g); } return; }   /* a Noise Atlas station follows the songs (510) */
    if(!w.uri) return ctl.playCtx({ context_uri:w.ctx }, "list", true);   /* a playlist that follows the song */
    const c = w.ctx && /^spotify:(playlist|album|artist|show):/.test(w.ctx) ? { context_uri:w.ctx, offset:{ uri:w.uri } } : { uris:[w.uri] };
    await ctl.playCtx({ ...c, position_ms:Math.max(0, Math.round(w.pos - 1500)) }, "list", true); }, 1000); }
/* A call does not cut straight to music: ringback, a click as someone picks up, the line, then the song. Hanging up
   during the ring (Hook, Unclip, or closing the box) cancels it. ui = { lcd, lore, alive } of the box that is calling. */
let callTok = 0; const hangUp = () => { callTok++; };
const RUNG_OUT = { song:["Hanging on the Telephone", "Blondie"], line:"Left ringing that long, somebody is still hanging on." };
function eggCall(num, out, ui){ const me = ++callTok, live = () => me === callTok && ui.alive(), end = k => ui.end && ui.end(k);   /* end: "dead" (busy or a click) or "ok" */
  const play = (song, line) => setTimeout(async () => { if(!live()) return; const t = await eggPlay(song); if(live() && !t) ui.lore((line ? line + " " : "") + (tok ? "The record is not in this jukebox." : "Nothing is connected at this end. Connect Spotify and call again.")); }, 900);
  if(out.sit){ ui.lcd(num + " · INTERCEPT"); phSit(); ui.lore(out.line || "We're sorry, your call cannot be completed as dialed. Please check the number and dial again."); return end("dead"); }
  if(out.reorder){ ui.lcd(num + " · ALL CIRCUITS BUSY"); phReorder(); ui.lore(out.line || "Fast busy (reorder). Every trunk in the tandem is full."); return end("dead"); }
  if(out.busy){ ui.lcd(num + " · BUSY"); let t = 0; for(let i = 0; i < 3; i++) t = phTone([480, 620], t, .5, .025, "BUSY · 60 IPM") + .5; ui.lore(out.line || ""); return end("dead"); }
  const rings = out.onLine ? 0 : out.noanswer ? 5 : 2 + (Math.random() < .5 ? 1 : 0); let i = 0; ui.lcd(out.onLine ? "CLIPPED ON · SOMEONE IS ON THE LINE" : num + " · RINGING");
  const ring = () => { if(!live()) return; if(i++ < rings){ phRing(out.ring || "us"); return setTimeout(ring, out.ring === "uk" || out.ring === "au" ? 2600 : 2300); }
    if(out.noanswer){ ui.lcd(num + " · NO ANSWER"); end("ok"); eggFound("BEIGE:rungout"); const l = (out.line || "It rang out. Nobody home.") + " " + RUNG_OUT.line; ui.lore(l); return play(RUNG_OUT.song, l); }
    phClick(0, .055); ui.lcd((num ? num + " · " : "") + (out.tag || "CONNECTED")); ui.lore(out.line || ""); end(out.click ? "dead" : "ok");
    if(out.song) play(out.song, out.line); if(out.pl) setTimeout(async () => { if(!live()) return; if(!tok) return ui.lore((out.line || "") + " Nothing is connected at this end. Connect Spotify and call again.");   /* a playlist on the line */
      if(!(await ctl.playCtx({ context_uri:out.pl }, "list", true)) && live()) ui.lore((out.line || "") + " The playlist would not start here."); }, 900);
    if(out.then) out.then(live, ui); };
  ring(); }
/* numbers that are songs (dialled on the beige box) */
const SONG_NUMS = {
  "8144225309":[{ w:9, tag:"PLA VOICEMAIL", pl:"spotify:playlist:3bXDI9pvtYP7cJG1auQihQ", plName:"the PLA playlist", line:"The Phone Losers of America voicemail. Leave a message for the show; the tape plays this while you wait." },   /* shout-out to PLA */
    { w:1, busy:true, line:"Busy. Somebody is already leaving the show a very long message." }],
  "8675309":[{ w:8, song:["867-5309", "Tommy Tutone", "6iX1f3r7oUJnMbGgQ2gx1j"], line:"Somebody wrote this number on a wall in 1981 and it has not stopped ringing since." }, { w:1, busy:true, line:"Busy. Everyone who ever heard the song is calling too." }, { w:1, noanswer:true }],
  "6345789":[{ w:8, song:["634-5789", "Wilson Pickett", "5Ju2ZF0o78C89oFrAhvDIC"], line:"Soulsville, U.S.A. He said to call any time." }, { w:1, noanswer:true }],
  "7365000":[{ w:8, song:["Pennsylvania 6-5000", "Glenn Miller", "0H5dnOYw1mgdk7yhqpoVJh"], line:"PEnnsylvania 6-5000: the Hotel Pennsylvania, New York. The exchange had a name then, and the band shouts the number." }, { w:1, busy:true, line:"The hotel switchboard is busy." }],
  "2345789":[{ w:8, song:["Beechwood 4-5789", "Marvelettes", "1vFNrZld2sLrmxwLIO1r1L"], line:"BEechwood 4-5789. Detroit, 1962. She is handing out her number." }, { w:1, noanswer:true }],
  "7779311":[{ w:8, song:["777-9311", "The Time", "1Uj2yJKcIdNHcQu4DMr6cX"], line:"The number belonged to the band's guitarist. He had to change it." }, { w:1, busy:true, line:"Busy. It was a real number once." }],
  "8535937":[{ w:8, song:["853-5937", "Squeeze", "4fgdmao6qyUZRE1M2HapES"], line:"An answering machine picks up." }, { w:1, noanswer:true }],
  "2813308004":[{ w:8, song:["Back Then", "Mike Jones", "5krOROgmf8adn3SJzeKLZy"], line:"Houston. He put his real number in the songs, and answered." }, { w:1, busy:true, line:"Busy. Who? Mike Jones." }],
  "6789998212":[{ w:8, song:["Kiss Me Thru the Phone", "Soulja Boy", "2q4rjDy9WhaN3o9MvDbO21"], line:"Atlanta, 678. The number went to a recording." }, { w:1, noanswer:true }],
  "5551212":[{ w:8, tag:"INFORMATION", song:["Memphis, Tennessee", "Chuck Berry", "3UYtylPa55RqHS1YDGZoLs"], line:"Long-distance information. A man is trying to get a number in Memphis." }, { w:1, busy:true, line:"Information is busy." }],
  "5552368":[{ w:8, tag:"GHOSTBUSTERS", song:["Ghostbusters", "Ray Parker", "3m0y8qLoznUYi73SUBP8GI"], line:"555-2368. Ghostbusters, whaddya want? The ad said they were ready to believe you." }, { w:1, busy:true, line:"Busy. The whole city saw something strange tonight." }],
  "56709":[{ w:1, song:["Telephone Number", "Junko Ohashi", "49vIvmsneQwxyFTdmCQzmV"], line:"Tokyo, early eighties. She has been dialling it all night." }],
  "611":[{ w:1, tag:"REPAIR SERVICE", song:["Mr. Telephone Man", "New Edition", "4DiNls6kFmF1ZittKsPsTc"], line:"Repair service. Boston, 1984. A kid is sure the fault is on your end." }],
  "0":[{ w:6, tag:"OPERATOR", song:["Smooth Operator", "Sade", "1Hv1VTm8zeOeybub15mA2R"], line:"Operator. She was the network before the machines were, and the tones the blue box plays were made for her switchboard." },
       { w:3, tag:"OPERATOR", song:["Operator", "Jim Croce", "4mQtXW0vrHC3oTkA1mQsb0"], line:"Operator. He wants a number in Los Angeles and cannot read the matchbook." }, { w:1, tag:"OPERATOR", click:true, line:"Operator. A click. She has other calls." }] };
const LINEMAN = { onLine:true, tag:"LINEMAN", song:["Wichita Lineman", "Glen Campbell"], line:"Someone is already on this pair: a lineman up a pole somewhere out in the county, checking the line." },
  REPAIR_BACK = { tag:"REPAIR SERVICE", song:["Mr. Telephone Man", "New Edition", "4DiNls6kFmF1ZittKsPsTc"], line:"Three dead calls in a row, and the phone rings by itself. Repair service. Boston, 1984. A kid is sure the fault is on your end." },
  SYLVIA = { tag:"OPERATOR", song:["Sylvia's Mother", "Dr. Hook"], line:"Forty cents for the next three minutes. Her mother answers, and Sylvia cannot come to the phone." },
  DOLLA = { tag:"OPERATOR", song:["Dolla Out of 15 Cents", "RBL Posse"], line:"Fifteen cents. The operator says that is not enough for a call, but San Francisco says it is enough to start with." };   /* curated West Coast pick */
const RED_TOTALS = { 500:["RED:500c", "$5.00", { tag:"OPERATOR", song:["I'm Gonna Be (500 Miles)", "The Proclaimers"], line:"Five dollars in quarters. That buys a long call, a few hundred miles at least." }],
  400:["RED:400c", "$4.00", { tag:"OPERATOR", song:["400 Degreez", "Juvenile"], line:"Four dollars. The coin box is getting warm." }],
  800:["RED:800c", "$8.00", { tag:"OPERATOR", song:["8 Figures", "Maxo Kream"], line:"Eight dollars in change. The coin box weighs more than the phone." }],
  65:["RED:65c", "$0.65", { tag:"OPERATOR", song:["Black 64", "C-Bo"], line:"Sixty-five cents. Sixty-four, and the box keeps a nickel's worth." }] };   /* 64 cents cannot be paid in nickels: the nearest total */
/* area codes and off-the-dial years that are songs (KP + number + ST on the blue box) */
const CHI_BASEMENT = "Chicago, a basement. A silver box with the knobs turned the wrong way.";
const CODE_SONGS = { 410:{ city:"Baltimore", quiz:"Who Young Leek be?", line2:"Baltimore again. Rod Lee is on the decks and the club never closed.", songs:[["Jiggle It", "Young Leek", "03aQkxdJXhIRemkkKS0JvR"], ["Dance My Pain Away", "Rod Lee", "6MP8D1BNhOBRix0GDRP2SO"]] },
  212:{ alt:1, line:"Manhattan. Nobody says hello, they just start talking.", songs:[["212", "Azealia Banks", "7mDKRYiqejoHzP7dQGxLys"]] }, 305:{ alt:1, line:"Miami. He says the area code twice before the beat drops.", songs:[["I Know You Want Me", "Pitbull", "5RzFJd6W40SDTyZkX6xx45"]] },
  505:{ rnd:1, line:"Albuquerque. A man with a lawyer's voice says you have reached the right number.", songs:[["Baby Blue", "Badfinger", "6S3JlDAGk3uu3NtZbPnuhS"], ["Negro y Azul", "Los Cuates de Sinaloa", "0yzcqtdu85erFxmgeZp0zW"], ["Crystal Blue Persuasion", "Tommy James", "0aD8W0ChzDgEKpB1zsJ8zv"]] },
  808:{ rnd:1, line:"808. The drum machine, not the island. The Bronx, 1982, and the kick drum goes on for days.", songs:[["Planet Rock", "Afrika Bambaataa", "4FupIlegZgvXUuK79qcoKW"], ["Paul Revere", "Beastie Boys"], ["Clear", "Cybotron"]], afterGenre:"electro" },
  510:{ city:"Oakland, CA", line:"Oakland. Every time, the same song in your head on the way in.", songs:[["Oakland", "Too $hort", "6G5u9JjlR02wbPOFHLFsyW"], ["5 Minutes of Funktown", "Ezale", "42F5VGDOOND94GxJ3RiJ0c"]], seq:true, afterGenre:"bay area hip hop" },   /* Too $hort, then Ezale, then a Bay Area station (the Noise Atlas) */
  973:{ finale:{ w:.25, song:["Don't Stop Believin'", "Journey", "77NNZQSqzLNqh2A9JhLRkg"], line:"Holsten's, Bloomfield. A quarter in the table jukebox, onion rings for the table. The bell over the door keeps ringing." }, line:"North Jersey. He is at the bottom of the drive, getting the paper.", songs:[[["Woke Up This Morning", "Alabama 3", "7o3wq1Wz9bYPStQGzlnoTH"], ["Woke Up This Morning", "A3", "6k1m0anH1NODNNF8t4QTJK"]]] },   /* one song, two credits: A3 is looked up when Alabama 3 finds nothing */
  /* West Coast & Pacific */
  206:{ alt:1, city:"Seattle, WA", genre:"Grunge / Hip-Hop", line:"Seattle, 206. Rain on Pike Street, flannel amps turned to eleven.", songs:[["Smells Like Teen Spirit", "Nirvana"], ["Baby Got Back", "Sir Mix-A-Lot"]] },
  213:{ alt:1, city:"Los Angeles, CA", genre:"West Coast Hip-Hop", line:"Downtown L.A., 213. A G-funk whistle rides over a lowrider cruising Crenshaw.", songs:[["Nuthin' But A \"G\" Thang", "Dr. Dre"], ["Regulate", "Warren G"]] },
  310:{ city:"West L.A. & Compton, CA", genre:"West Coast Hip-Hop", line:"West L.A. & Compton, 310. From PCH to Rosecrans, the whole trunk knows every word.", songs:[["Straight Outta Compton", "N.W.A."], ["California Love", "2Pac"]] },
  323:{ city:"Hollywood & South L.A., CA", genre:"Rock / Hip-Hop", line:"Hollywood & South L.A., 323. Sunset Boulevard neon meets Compton corners.", songs:[["Under the Bridge", "Red Hot Chili Peppers"], ["m.A.A.d city", "Kendrick Lamar"]] },
  408:{ city:"San Jose, CA", genre:"Pop / Classic Rock", line:"San Jose, 408. Silicon Valley circuits humming under golden California soul.", songs:[["Do You Know the Way to San Jose", "Dionne Warwick"], ["All Star", "Smash Mouth"]] },
  415:{ city:"San Francisco, CA", genre:"Bay Area Hip-Hop / Rock", line:"San Francisco, 415. Fog over the bay, Fillmore speakers shaking the hill.", songs:[["Playaz Club", "Rappin' 4-Tay"], ["Lights", "Journey"]] },
  503:{ city:"Portland, OR", genre:"Indie / Punk", line:"Portland, 503. Burnside bridge drizzle, acoustic tape reels and punk guitars.", songs:[["Between the Bars", "Elliott Smith"], ["Dig Me Out", "Sleater-Kinney"]] },
  562:{ city:"Long Beach, CA", genre:"Hip-Hop / Ska-Punk", line:"Long Beach, 562. LBC palm trees, subwoofers and backyard ska chords.", songs:[["Gin and Juice", "Snoop Dogg"], ["Santeria", "Sublime"]] },
  619:{ city:"San Diego, CA", genre:"Pop-Punk / Alt-Rock", line:"San Diego, 619. Sombrero's carne asada fries and warped-tour power chords.", songs:[["All The Small Things", "blink-182"], ["Plush", "Stone Temple Pilots"]] },
  707:{ city:"Vallejo & North Bay, CA", genre:"Bay Area Hip-Hop", line:"Vallejo, 707. Thizz Nation basslines echoing out of North Bay car stereos.", songs:[["Thizz Dance", "Mac Dre"], ["Tell Me When to Go", "E-40"]] },
  714:{ city:"Orange County, CA", genre:"Ska-Pop / Punk", line:"Orange County, 714. Anaheim brass sections and 90s skate-punk distortion.", songs:[["Don't Speak", "No Doubt"], ["Self Esteem", "The Offspring"]] },
  805:{ city:"Oxnard & Central Coast, CA", genre:"Hip-Hop / Funk", line:"Oxnard, 805. Crate-dug SP-303 loops and live pocket drums by the coast.", songs:[["Accordion", "Madvillain"], ["Come Down", "Anderson .Paak"]] },
  818:{ city:"San Fernando Valley, CA", genre:"Film / TV & Rock", line:"The Valley, 818. Ventura Boulevard strip malls, studio backlots and radio static.", songs:[["Valley Girl", "Frank Zappa"], ["Free Fallin'", "Tom Petty"]] },
  916:{ city:"Sacramento, CA", genre:"Alt-Rock", line:"Sacramento, 916. Midtown brick basements, dropped-D riffs and horn hooks.", songs:[["My Own Summer (Shove It)", "Deftones"], ["The Distance", "CAKE"]] },
  907:{ city:"Anchorage, AK", genre:"Indie / Folk", line:"Anchorage, 907. Midnight sun across the tundra, fuzz pedal glowing in the snow.", songs:[["Feel It Still", "Portugal. The Man"], ["North to Alaska", "Johnny Horton"]] },
  /* Southwest & Mountain */
  602:{ city:"Phoenix & Tempe, AZ", genre:"Alt-Rock / Emo", line:"Phoenix, 602. Mill Avenue jukeboxes glowing warm after midnight.", songs:[["The Middle", "Jimmy Eat World"], ["Hey Jealousy", "Gin Blossoms"]] },
  702:{ city:"Las Vegas, NV", genre:"Rock / Classic Pop", line:"Las Vegas, 702. Neon marquee on Fremont Street, synth hooks rolling high stakes.", songs:[["Mr. Brightside", "The Killers"], ["Viva Las Vegas", "Elvis Presley"]] },
  720:{ city:"Denver, CO", genre:"Folk-Rock / Indie", line:"Denver, 720. Thin mountain air, Red Rocks acoustics and echoing harmonies.", songs:[["Rocky Mountain High", "John Denver"], ["Ho Hey", "The Lumineers"]] },
  801:{ city:"Salt Lake City, UT", genre:"Post-Hardcore / Pop", line:"Salt Lake City, 801. Wasatch twilight and basement scream-along choruses.", songs:[["The Taste of Ink", "The Used"], ["Everybody Talks", "Neon Trees"]] },
  520:{ city:"Tucson, AZ", genre:"Alt-Country / Rock", line:"Tucson, 520. Desert pedal steel and brass horns humming down Congress Street.", songs:[["Crystal Frontier", "Calexico"], ["Blue Bayou", "Linda Ronstadt"]] },
  806:{ city:"Lubbock, TX", genre:"Classic Rock & Roll", line:"Lubbock, 806. Horn-rimmed glasses and a Stratocaster ringing across West Texas.", songs:[["Peggy Sue", "Buddy Holly"], ["That'll Be the Day", "Buddy Holly"]] },
  915:{ city:"El Paso, TX", genre:"Country / Post-Hardcore", line:"El Paso, 915. Rosa's Cantina jukebox sitting right next to desert post-hardcore.", songs:[["El Paso", "Marty Robbins"], ["One Armed Scissor", "At The Drive-In"]] },
  /* Texas & South Central */
  210:{ city:"San Antonio, TX", genre:"Country / Yacht Rock", line:"San Antonio, 210. River Walk neon lights and twin-fiddle honky-tonk.", songs:[["All My Ex's Live in Texas", "George Strait"], ["Sailing", "Christopher Cross"]] },
  361:{ city:"Corpus Christi, TX", genre:"Tejano / Pop", line:"Corpus Christi, 361. The Gulf breeze carries cumbia keyboards all down the bayfront.", songs:[["Como La Flor", "Selena"], ["Dreaming of You", "Selena"]] },
  214:{ city:"Dallas, TX", genre:"Neo-Soul / Blues Rock", line:"Dallas, 214. Deep Ellum brick walls vibrating with neo-soul and Texas Strat tone.", songs:[["On & On", "Erykah Badu"], ["Pride and Joy", "Stevie Ray Vaughan"]] },
  281:{ city:"Houston, TX", genre:"Southern Hip-Hop", line:"Houston, 281. Swangin' on 84s - tell them who picked up on 281-330-8004.", songs:[["Still Tippin'", "Mike Jones"], ["Int'l Players Anthem (I Choose You)", "UGK"]] },
  512:{ alt:1, city:"Austin, TX", genre:"Outlaw Country / Indie", line:"Austin, 512. Red River club doors propped open, outlaw twang and indie fuzz.", songs:[["On the Road Again", "Willie Nelson"], ["The Underdog", "Spoon"]] },
  713:{ city:"Houston, TX", genre:"Southern Hip-Hop", line:"Houston, 713. Fifth Ward tape decks slowed to half-speed after sundown.", songs:[["Mind Playing Tricks on Me", "Geto Boys"], ["Wanna Be a Baller", "Lil' Troy"]] },
  817:{ city:"Fort Worth, TX", genre:"Jazz / Soul", line:"Fort Worth, 817. Plastic alto sax free-jazz meeting warm West-side soul.", songs:[["Lonely Woman", "Ornette Coleman"], ["Coming Home", "Leon Bridges"]] },
  405:{ city:"Oklahoma City, OK", genre:"Psych-Rock / Indie", line:"Oklahoma City, 405. Flaming Lips confetti cannons lighting up the prairie sky.", songs:[["Do You Realize??", "The Flaming Lips"], ["She Don't Use Jelly", "The Flaming Lips"]] },
  /* Midwest & Great Lakes */
  312:{ alt:1, city:"Chicago, IL", genre:"Hip-Hop / Blues", line:"Chicago Loop, 312. Elevated trains rattling over Michigan Avenue blues and soul samples.", songs:[["Homecoming", "Kanye West"], ["Sweet Home Chicago", "Robert Johnson"]] },
  773:{ city:"Chicago Neighborhoods, IL", genre:"Alt-Rock / Hip-Hop", line:"Chicago, 773. Late-night porch lights across South Side and Wicker Park blocks.", songs:[["1979", "The Smashing Pumpkins"], ["The Light", "Common"]] },
  216:{ city:"Cleveland, OH", genre:"Hip-Hop / Rock", line:"Cleveland, 216. East 99th & St. Clair double-time harmonies rolling off Lake Erie.", songs:[["Tha Crossroads", "Bone Thugs-N-Harmony"], ["Cleveland Rocks", "Ian Hunter"]] },
  330:{ city:"Akron, OH", genre:"New Wave / Garage Rock", line:"Akron, 330. Red energy domes and fuzz-driven rubber-city garage drums.", songs:[["Whip It", "DEVO"], ["Lonely Boy", "The Black Keys"]] },
  513:{ city:"Cincinnati, OH", genre:"Funk / Indie Rock", line:"Cincinnati, 513. Space-bass starships hovering over Over-the-Rhine.", songs:[["I'd Rather Be with You", "Bootsy Collins"], ["Bloodbuzz Ohio", "The National"]] },
  614:{ city:"Columbus, OH", genre:"Alt-Pop / Classic Rock", line:"Columbus, 614. High Street basement gigs and stadium-sized synth drums.", songs:[["Stressed Out", "Twenty One Pilots"], ["Ohio", "Crosby, Stills, Nash & Young"]] },
  314:{ city:"St. Louis, MO", genre:"Hip-Hop / Rock & Roll", line:"St. Louis, 314. Archway lights, duck-walk guitar riffs and summer midwest bounce.", songs:[["Country Grammar (Hot Shit)", "Nelly"], ["Johnny B. Goode", "Chuck Berry"]] },
  816:{ city:"Kansas City, MO", genre:"Jazz / Hip-Hop", line:"Kansas City, 816. 18th & Vine late-night sax chases and rapid-fire Midwest bars.", songs:[["Ornithology", "Charlie Parker"], ["Caribou Lou", "Tech N9ne"]] },
  414:{ city:"Milwaukee, WI", genre:"Folk-Punk / Classic Rock", line:"Milwaukee, 414. Acoustic punk busking outside the lakefront brewery.", songs:[["Blister in the Sun", "Violent Femmes"], ["The Joker", "Steve Miller Band"]] },
  612:{ alt:1, city:"Minneapolis, MN", genre:"Funk / Punk-Rock", line:"Minneapolis, 612. Purple neon over First Avenue, Oberheim brass and loud guitars.", songs:[["Purple Rain", "Prince"], ["Alex Chilton", "The Replacements"]] },
  317:{ city:"Indianapolis, IN", genre:"Jazz / Heartland Rock", line:"Indianapolis, 317. Thumb-plucked Indiana Avenue octaves and sunset highways.", songs:[["Bumpin' on Sunset", "Wes Montgomery"], ["Jack & Diane", "John Mellencamp"]] },
  402:{ city:"Omaha, NE", genre:"Indie / Alt-Rock", line:"Omaha, 402. Saddle Creek cassette tapes and amber-lit midwest clubs.", songs:[["First Day of My Life", "Bright Eyes"], ["Amber", "311"]] },
  734:{ city:"Ann Arbor, MI", genre:"Proto-Punk / Funk", line:"Ann Arbor, 734. Raw proto-punk feedback shaking hands with pocket funk bass.", songs:[["Search and Destroy", "The Stooges"], ["Dean Town", "Vulfpeck"]] },
  /* South & Southeast */
  404:{ alt:1, city:"Atlanta, GA", genre:"Hip-Hop / R&B", line:"Atlanta, 404. Peachtree bass trunks and Dungeon Family horns through the pine trees.", songs:[["ATLiens", "Outkast"], ["Waterfalls", "TLC"]] },
  770:{ city:"Metro Atlanta, GA", genre:"Hip-Hop", line:"North Atlanta, 770. 808 hi-hats racing down I-285.", songs:[["Bad and Boujee", "Migos"], ["Lovers and Friends", "Lil Jon & The East Side Boyz"]] },
  504:{ alt:1, city:"New Orleans, LA", genre:"Hip-Hop / Jazz", line:"New Orleans, 504. Second-line brass horns crossing into Magnolia bounce.", songs:[["Back That Azz Up", "Juvenile"], ["What a Wonderful World", "Louis Armstrong"]] },
  901:{ alt:1, city:"Memphis, TN", genre:"Hip-Hop / Soul", line:"Memphis, 901. Beale Street neon, cowbells, and Stax horn sections on the wire.", songs:[["Stay Fly", "Three 6 Mafia"], ["(Sittin' On) The Dock of the Bay", "Otis Redding"]] },
  615:{ alt:1, city:"Nashville, TN", genre:"Country", line:"Nashville, 615. Ryman footlights and pedal steel humming from Lower Broadway.", songs:[["Jolene", "Dolly Parton"], ["Ring of Fire", "Johnny Cash"]] },
  662:{ alt:1, city:"Mississippi Delta, MS", genre:"Blues", line:"The Delta, 662. Hollow-body slide guitar singing down Highway 61.", songs:[["Cross Road Blues", "Robert Johnson"], ["The Thrill Is Gone", "B.B. King"]] },
  706:{ city:"Athens, GA", genre:"College Rock / New Wave", line:"Athens, 706. 40 Watt Club flyers stapled three-deep on telephone poles.", songs:[["Losing My Religion", "R.E.M."], ["Love Shack", "The B-52's"]] },
  757:{ city:"Hampton Roads, VA", genre:"Hip-Hop", line:"Virginia Beach & Norfolk, 757. Four-count producer intros and futuristic drum breaks.", songs:[["Get Ur Freak On", "Missy Elliott"], ["Grindin'", "Clipse"]] },
  502:{ city:"Louisville, KY", genre:"Post-Rock / Hip-Hop", line:"Louisville, 502. Quiet-loud post-rock tension alongside Derby City 808s.", songs:[["Breadcrumb Trail", "Slint"], ["Whats Poppin", "Jack Harlow"]] },
  704:{ city:"Charlotte, NC", genre:"R&B / Hip-Hop", line:"Charlotte, 704. Queen City harmonies and North Carolina anthems spinning.", songs:[["All My Life", "K-Ci & JoJo"], ["Raise Up", "Petey Pablo"]] },
  910:{ city:"Fayetteville, NC", genre:"Hip-Hop", line:"Fayetteville, 910. Forest Hills Drive porch reflections over warm Rhodes chords.", songs:[["No Role Modelz", "J. Cole"], ["Love Yourz", "J. Cole"]] },
  919:{ city:"Raleigh-Durham-Chapel Hill, NC", genre:"Alt-Rock / Hip-Hop", line:"The Triangle, 919. Cat's Cradle stage monitors and soulful chopped breaks.", songs:[["Brick", "Ben Folds Five"], ["Lovin' It", "Little Brother"]] },
  813:{ city:"Tampa, FL", genre:"Soul / Hip-Hop", line:"Tampa, 813. Gulf coast heat, Wurlitzer chords and razor-sharp swamp brass.", songs:[["What'd I Say", "Ray Charles"], ["DENIAL IS A RIVER", "Doechii"]] },
  352:{ city:"Gainesville, FL", genre:"Heartland Rock", line:"Gainesville, 352. Twelve-string jangle ringing down 441 at dusk.", songs:[["American Girl", "Tom Petty and the Heartbreakers"], ["I Won't Back Down", "Tom Petty"]] },
  225:{ city:"Baton Rouge, LA", genre:"Hip-Hop / Swamp Blues", line:"Baton Rouge, 225. Mississippi levee bounce and Excello harmonica blues.", songs:[["Wipe Me Down", "Boosie Badazz"], ["I'm a King Bee", "Slim Harpo"]] },
  /* Northeast & Mid-Atlantic */
  202:{ alt:1, city:"Washington, D.C.", genre:"Go-Go / Hardcore Punk", line:"D.C., 202. U Street conga pockets and Dischord basement distortion.", songs:[["Bustin' Loose", "Chuck Brown"], ["Waiting Room", "Fugazi"]] },
  215:{ alt:1, city:"Philadelphia, PA", genre:"Hip-Hop / Philly Soul", line:"Philly, 215. Broad Street horns and live pocket drums from South Street.", songs:[["The Seed (2.0)", "The Roots"], ["Ain't No Stoppin' Us Now", "McFadden & Whitehead"]] },
  412:{ city:"Pittsburgh, PA", genre:"Hip-Hop", line:"Pittsburgh, 412. Three bridges lit up gold and black above the Monongahela.", songs:[["Black and Yellow", "Wiz Khalifa"], ["Nikes on My Feet", "Mac Miller"]] },
  617:{ city:"Boston, MA", genre:"Classic Rock / Indie", line:"Boston, 617. Kenmore Square basements, surf-reverb guitars and FM rock organs.", songs:[["More Than a Feeling", "Boston"], ["Where Is My Mind?", "Pixies"]] },
  718:{ city:"Brooklyn, Queens, Bronx & Staten Island, NY", genre:"Hip-Hop", line:"Outer boroughs, 718. Boom-bap drums echoing between the subway trestles.", songs:[["C.R.E.A.M.", "Wu-Tang Clan"], ["Juicy", "The Notorious B.I.G."]] },
  516:{ city:"Long Island, NY", genre:"Hip-Hop / Rock", line:"Strong Island, 516. Hempstead breakbeats and Parkway barroom pianos.", songs:[["Fight the Power", "Public Enemy"], ["Piano Man", "Billy Joel"]] },
  914:{ city:"Yonkers & Westchester, NY", genre:"Hip-Hop / R&B", line:"Westchester & Yonkers, 914. Saw Mill Parkway cruisers blasting Ruff Ryders drums.", songs:[["Ruff Ryders' Anthem", "DMX"], ["Real Love", "Mary J. Blige"]] },
  201:{ city:"Hoboken & North Jersey, NJ", genre:"Classic Pop / Indie", line:"North Jersey, 201. Maxwell's club speakers looking across the Hudson to Manhattan.", songs:[["Fly Me to the Moon", "Frank Sinatra"], ["Autumn Sweater", "Yo La Tengo"]] },
  732:{ city:"Jersey Shore, NJ", genre:"Rock", line:"Jersey Shore, 732. Asbury Park boardwalk arcade chimes and big saxophone solos.", songs:[["Born to Run", "Bruce Springsteen"], ["Livin' on a Prayer", "Bon Jovi"]] },
  401:{ city:"Providence, RI", genre:"New Wave / Indie", line:"Providence, 401. Art-school post-punk basslines humming by Benefit Street.", songs:[["Psycho Killer", "Talking Heads"], ["Feed the Tree", "Belly"]] },
  570:{ city:"Scranton, PA", genre:"Film / TV Landmark", line:"Scranton, 570. The Electric City - a Dunder Mifflin conference room piano starts playing.", songs:[["The Office Theme", "The Scrantones"], ["30,000 Pounds of Bananas", "Harry Chapin"]] },
  716:{ city:"Buffalo, NY", genre:"Funk / Alt-Rock", line:"Buffalo, 716. Elmwood snowstorms, Super Freak synth bass and stadium guitars.", songs:[["Super Freak", "Rick James"], ["Iris", "Goo Goo Dolls"]] },
  /* Canada & Caribbean */
  416:{ city:"Toronto, ON", genre:"Hip-Hop / Prog Rock", line:"The Six, 416. Late-night Yonge Street sub-bass and odd-meter synth prog.", songs:[["Started From the Bottom", "Drake"], ["Tom Sawyer", "Rush"]] },
  514:{ city:"Montreal, QC", genre:"Indie / Folk", line:"Montreal, 514. Mile End loft anthems and acoustic nylon-string poetry.", songs:[["Wake Up", "Arcade Fire"], ["Hallelujah", "Leonard Cohen"]] },
  876:{ city:"Kingston, Jamaica", genre:"Reggae", line:"Kingston, 876. Orange Street dub plates and warm Studio One basslines.", songs:[["Three Little Birds", "Bob Marley & The Wailers"], ["007 (Shanty Town)", "Desmond Dekker"]] },
  787:{ city:"San Juan, Puerto Rico", genre:"Reggaeton", line:"San Juan, 787. Old San Juan cobblestones shaking with dembow kick drums.", songs:[["Gasolina", "Daddy Yankee"], ["Titi Me Pregunto", "Bad Bunny"]] },
  909:{ line:CHI_BASEMENT, songs:[["Revolution 909", "Daft Punk", "5pgZpHqfv4TSomtkfGZGrG"]] }, 303:{ line:CHI_BASEMENT, songs:[["Acid Tracks", "Phuture", "2aLXJJ2zOsBJlGTxiG0yMi"]] },
  1876:{ line:"No trunk reaches Deadwood. Send a wire.", songs:[] }, 2063:{ line:"Bozeman, Montana. Someone is about to make first contact and wants it loud.", songs:[["Magic Carpet Ride", "Steppenwolf", "4c4jJJoaiY21t2TyRZgdWS"]] },
  2112:{ line:"The priests do not take calls. A guitar answers anyway.", songs:[["2112", "Rush", "2DMDV9kUEO2WjUHg5acHBY"]] }, 2525:{ line:"2525. The dial stops a long way short of it.", songs:[["In the Year 2525", "Zager", "5UVsbUV0Kh033cqsZ5sLQi"]] } };
const CODE_RUN = 4;   /* this many different codes from LUDA_CODES on consecutive blue box calls (more than three) */
let codeRun = [], codeTurn = {};
/* The last scene: the record from its last minute (FIN_FROM), the bell over the door, then a hard cut on the same
   frame: picture black, sound off, about ten seconds, and the music that was playing comes back where it was.
   FIN_CUT is from memory and the press (the cut lands in the song's last half minute, mid-chorus): tuned by ear.
   A click, a key, or changing the song ends it at once; nothing here can keep music off. */
const FIN_FROM = 160000, FIN_CUT = 221000, FIN_DARK = 10000;
async function finaleCut(f, live){ const was = { uri:S.track?.uri, ctx:S.ctx, pos:curPos(), on:S.playing };
  const t = await eggPlay(f.song, false, { position_ms:FIN_FROM }); if(!t){ if(live()) $("#bb_lore").textContent = f.line + " " + (tok ? "The record is not in this jukebox." : "Nothing is connected at this end."); return; }
  let rang = false; const name = () => eggKey(S.track?.name || ""), mine = eggKey(t.name).slice(0, 8), t0 = Date.now();
  const tick = setInterval(async () => { const p = curPos();
    if(Date.now() - t0 > 4000 && !name().includes(mine)){ clearInterval(tick); return; }   /* track changed: no cut */
    if(!rang && p >= FIN_CUT - 1400 && name().includes(mine)){ rang = true; phTone([1568, 1976], 0, .5, .03); }
    if(p < FIN_CUT || !name().includes(mine)) return; clearInterval(tick);
    try{ await ctl.pause(); }catch{} const bk = document.createElement("div"); bk.id = "finBlack"; bk.style.cssText = "position:fixed;inset:0;background:#000;z-index:99999;cursor:none"; document.body.append(bk);
    let done = false; const back = async () => { if(done) return; done = true; bk.remove(); removeEventListener("keydown", back, true);
      if(!was.uri) return; const c = was.ctx && /^spotify:(playlist|album|artist|show):/.test(was.ctx) ? { context_uri:was.ctx, offset:{ uri:was.uri } } : { uris:[was.uri] };
      if(await ctl.playCtx({ ...c, position_ms:Math.max(0, was.pos | 0) }, null, true) === false && c.context_uri) await ctl.playCtx({ uris:[was.uri], position_ms:Math.max(0, was.pos | 0) }, null, true);
      if(!was.on) setTimeout(() => ctl.pause(), 900); };
    bk.onclick = back; addEventListener("keydown", back, true); setTimeout(back, FIN_DARK); }, 200); }
/* The second time in a session (this page load): a different song instead of the usual one. Tuner years and codes
   take turns (usual, this one, usual ...); Detroit runs in threes: its techno, its second sound, then this. */
const AGAIN = { "TUNE:1979":{ song:["Rapper's Delight", "The Sugarhill Gang"], line:"1979 again · a block party record that runs a quarter of an hour" },
  "TUNE:1985":{ song:["1985", "Bowling For Soup"], line:"1985 again · a band from Texas sings about somebody stuck in that year" },
  "TUNE:1995":{ song:["Shook Ones, Pt. II", "Mobb Deep"], line:"1995 again · Queensbridge in winter, a sample nobody could place" },
  "BLUE:505":{ song:["505", "Arctic Monkeys"], line:"Albuquerque again, and this time the voice on the line is from Sheffield." },
  "BLUE:313":{ song:["Lose Yourself", "Eminem"], line:"Detroit, the third call. Somebody from 8 Mile Road picks up." },
  "BLUE:415":{ song:["415 Reasons", "Cold World Hustlers"], line:"San Francisco again. The Bay answers with a list of reasons." } };
const tuneTurn = {}, againTurn = {};
function againPlay(key){ const a = AGAIN[key]; eggFound(key + "-again"); if(!tok) return a.line + " Nothing is connected at this end. Connect Spotify and dial again.";
  const me = ++callTok, live = () => me === callTok && $("#bb_lore");
  setTimeout(async () => { if(!live()) return; const t = await eggPlay(a.song); if(!t && live()) $("#bb_lore").textContent = a.line + " The record is not in this jukebox."; }, 1100); return a.line; }
function codeSong(num){
  const c = Object.hasOwn(CODE_SONGS, num) ? CODE_SONGS[num] : null; if(!c) return ""; if(!c.songs.length) return c.line;
  if(c.pl && Math.random() < c.pl.w){ if(!tok) return (c.city || num) + " is ringing, but nothing is connected at this end. Connect Spotify and dial again.";   /* a whole playlist answers */
    const me = ++callTok, live = () => me === callTok && $("#bb_lore");
    setTimeout(async () => { if(live() && await ctl.playCtx({ context_uri:c.pl.uri }, "list", true) === false) $("#bb_lore").textContent = c.pl.line + " The crate is locked."; }, 1100); return c.pl.line; }
  if(c.finale && tok && Math.random() < c.finale.w){ eggFound("BLUE:holstens"); const me = ++callTok, live = () => me === callTok && $("#bb_lore"); setTimeout(() => { if(live()) finaleCut(c.finale, live); }, 1100); return c.finale.line; } const n = codeTurn[num] = (codeTurn[num] || 0) + 1;
  if(c.seq){ if(!tok) return (c.city || num) + " is ringing, but nothing is connected at this end. Connect Spotify and dial again.";   /* the songs in order as one list, then a station from the Noise Atlas */
    const me = ++callTok, live = () => me === callTok && $("#bb_lore");
    setTimeout(async () => { if(!live()) return; const ts = []; for(const sg of c.songs){ const t = (await eggSongs(sg[0], sg[1], sg[2]))[0]; if(t) ts.push(t); }
      if(!live()) return; if(!ts.length || await ctl.playCtx({ uris:ts.map(t => t.uri) }, null, true, ts[0]) === false){ $("#bb_lore").textContent = c.line + " The record is not in this jukebox."; return; }
      if(c.afterGenre) eggBackArm(ts[ts.length - 1].uri, { genre:c.afterGenre, wait:20*60e3 }); }, 1100); return c.line; }
  if(c.alt && n % 2 === 0) return ""; if(Object.hasOwn(AGAIN, "BLUE:" + num) && n % 2 === 0) return againPlay("BLUE:" + num);   /* every other call goes to the city's own sound instead */
  const song = c.rnd ? eggPick("code" + num, c.songs.map(sg => ({ song:sg }))).song : c.songs[(c.alt ? (n - 1)/2 : n - 1) % c.songs.length | 0];
  const quiz = !!c.quiz && song === c.songs[0], line = quiz ? c.quiz : (song !== c.songs[0] && c.line2) || c.line || (c.city ? "You have " + c.city + " on the line." : num + ". Somebody made a record out of the number.");
  const firstSong = Array.isArray(song?.[0]) ? song[0] : song;
  const songLabel = Array.isArray(firstSong) && firstSong[0] && firstSong[1] ? firstSong[0] + " - " + firstSong[1] : "";
  if(!tok) return line + (songLabel ? " (" + songLabel + " - connect Spotify to play.)" : " Nothing is connected at this end. Connect Spotify and dial again.");
  const me = ++callTok, live = () => me === callTok && $("#bb_lore"), say = t => { if(live()) $("#bb_lore").textContent = t; };   /* Hang up closes the box and cancels */
  if(quiz && Math.random() < .1){ setTimeout(() => say(line + " Wrong answer. The line goes dead."), 2600); return line; }   /* the rare wrong answer */
  setTimeout(async () => { if(!live()) return; const t = await eggPlay(song); if(!t) say(line + " The record is not in this jukebox."); else if(c.after) eggBackArm(t.uri, { ctx:c.after }); }, quiz ? 2600 : 1100); return line; }
/* years that are songs: the tuner plays the title track first, then the year as normal */
const YEAR_SONGS = { 1979:[["1979", "Smashing Pumpkins", "5QLHGv0DfpeXLNFo7SFEy1"]], 1999:[["1999", "Prince"]], 1969:[["Summer of '69", "Bryan Adams", "0GONea6G2XdnHWjNZd6zt3"]], 1963:[["December, 1963", "Four Seasons", "7ePFDzrnLt3Ynqgy2UFWri"]], 1984:[["1984", "David Bowie"]],
  1955:[["Earth Angel", "Marvin Berry", "6SJHzGBHrHhrN5nYg2QQdJ"], ["Earth Angel", "Penguins", "11XR0tRT4g5ov4u8M92wbF"]], 1985:[["The Power of Love", "Huey Lewis", "6BeOb7wvuMugzPi853W3HU"]], 1977:[["Johnny B. Goode", "Chuck Berry"]], 1981:[["Video Killed the Radio Star", "Buggles", "6t1FIJlZWTQfIZhsGjaulM"]],
  1993:[["93 'Til Infinity", "Souls Of Mischief"]], 1994:[["N.Y. State of Mind", "Nas", "0trHOzAhNpGCsGBEu7dOJo"]], 1996:[["California Love", "2Pac"]], 1997:[["Hypnotize", "The Notorious B.I.G."]], 2009:[["2009", "Mac Miller"]] };
async function yearSongs(y, rows = YEAR_SONGS[y]){ const ok = [], held = [];   /* every credit's matches, so a record Spotify will not play here gives way to the next */
  for(const sg of rows || []) for(const t of await eggSongs(sg[0], sg[1])) (t.is_playable === false ? held : ok).push(t);
  return [...ok, ...held].slice(0, 5); }
/* real dates and times: the song is added to the queue with one line on the display, never over what is playing.
   Once a day each, and only while something is playing (the queue needs a player to go to). */
const DAY_SONGS = { "9-21":[["September", "Earth, Wind & Fire"], "the 21st night of September"], "10-31":[["Monster Mash", "Pickett"], "October 31"] };
function daySongDue(d){ const k = (d.getMonth() + 1) + "-" + d.getDate(), m = d.getHours()*60 + d.getMinutes();
  if(m % 720 === 214 || m % 720 === 215) return ["clock", ["25 or 6 to 4", "Chicago"], "25 or 6 to 4"];   /* 3:34 and 3:35, either half of the day */
  if(d.getDay() === 5 && d.getDate() === 13) return ["f13", ["Superstition", "Stevie Wonder"], "Friday the 13th"];
  if(DAY_SONGS[k]) return ["day", ...DAY_SONGS[k]]; if(d.getDay() === 5) return ["fri", ["Friday I'm in Love", "The Cure"], "It's Friday"]; return null; }
async function daySongTick(now){ const d = now || new Date(), due = daySongDue(d); if(!due || !tok || !S.playing || daySongDue.busy) return; const stamp = d.toDateString() + ":" + due[0] + (due[0] === "clock" ? d.getHours() : ""), done = LS.get("ra_eggday") || [];
  if(done.includes(stamp)) return; daySongDue.busy = true; try{ const t = await eggPlay(due[1], true); if(t){ LS.set("ra_eggday", [stamp, ...done].slice(0, 6)); flash(due[2] + " · up next: " + t.name, true); eggFound("TIME:" + (due[0] === "day" ? (d.getMonth() + 1) + "-" + d.getDate() : due[0])); eggFound("TIME:arrive"); } }finally{ daySongDue.busy = false; } }
setInterval(daySongTick, 45000);
/* The blue box routes the music. KP + a year + ST puts the tuner on that year; KP + an area code + ST calls that city and
   plays what it is known for (the first of its genres that is on the map in use). */
const TRUNKS = { 212:["New York", "east coast hip hop", "hip hop"], 313:["Detroit", "detroit techno", "motown", "techno"], 312:["Chicago", "chicago house", "house"], 206:["Seattle", "grunge"],
  615:["Nashville", "country"], 512:["Austin", "outlaw country", "country"], 504:["New Orleans", "new orleans jazz", "bounce", "jazz"], 404:["Atlanta", "atl hip hop", "trap", "southern hip hop"],
  213:["Los Angeles", "g funk", "west coast rap", "hip hop"], 305:["Miami", "miami bass", "hip hop"], 901:["Memphis", "memphis soul", "soul"], 662:["the Delta", "delta blues", "blues"],
  215:["Philadelphia", "philly soul", "soul"], 612:["Minneapolis", "minneapolis sound", "funk"], 202:["Washington", "go-go", "dc hardcore", "hardcore punk"] };
const TRUNK_LINES = { 212:"Manhattan. Nobody says hello, they just start talking.", 313:"Detroit. Three kids from Belleville and a drum machine, with Motown down the road.",
  312:"Chicago. A DJ at the Warehouse is playing records nobody else has.", 206:"Seattle. It is raining and somebody's amp is too loud.", 615:"Nashville. Music Row picks up on the first ring.",
  512:"Austin. A man left Nashville for this town and grew his hair out.", 504:"New Orleans. A brass band goes by under the window; the call is the second line.",
  404:"Atlanta. A studio on the south side, and the hi-hats are rolling.", 213:"Los Angeles. A slow bass line and the windows down.", 305:"Miami. Somebody's trunk is rattling the whole block.",
  901:"Memphis. An old movie theater on McLemore Avenue, with a studio where the seats used to be.", 662:"The Delta. A crossroads, late at night, and one guitar.",
  215:"Philadelphia. Strings, a steady kick, and a studio on 12th Street.", 612:"Minneapolis. It is below zero out and the synths are playing the horn parts.", 202:"Washington. The band never stops between songs; the drums keep it going." };
/* The 43 area codes named in Ludacris's "Area Codes" (2001), in the order they come, with a city or region for each.
   Sources: Vivid Maps for the places; Shazam and Genius for which codes and their order; Songfacts for the count
   of 43. 607 is claimed by one source only and is left out. */
const LUDA_CODES = new Map([["770","Atlanta, GA"], ["404","Atlanta, GA"], ["718","New York City, NY"], ["202","Washington, DC"], ["901","Memphis, TN"], ["305","Miami, FL"], ["312","Chicago, IL"], ["313","Detroit, MI"], ["215","Philadelphia, PA"], ["803","Columbia, SC"], ["757","Hampton Roads, VA"], ["410","Baltimore, MD"], ["504","New Orleans, LA"], ["972","Dallas, TX"], ["713","Houston, TX"], ["314","St. Louis, MO"], ["201","North Jersey, NJ"], ["212","Manhattan, New York City, NY"], ["213","Los Angeles, CA"], ["916","Sacramento, CA"], ["415","San Francisco, CA"], ["704","Charlotte, NC"], ["206","Seattle, WA"], ["808","Honolulu, HI"], ["216","Cleveland, OH"], ["702","Las Vegas, NV"], ["414","Milwaukee, WI"], ["317","Indianapolis, IN"], ["214","Dallas, TX"], ["281","Houston, TX"], ["334","Montgomery, AL"], ["205","Birmingham, AL"], ["318","Shreveport, LA"], ["601","Jackson, MS"], ["203","New Haven, CT"], ["804","Richmond, VA"], ["402","Omaha, NE"], ["301","the Washington suburbs and western Maryland"], ["904","Jacksonville, FL"], ["407","Orlando, FL"], ["850","Tallahassee, FL"], ["708","Cook County, IL"], ["502","Louisville, KY"]]);
const NODS = ["Somebody has a number here too.", "Another city, another name in the book.", "He knows somebody here as well.", "One more city where the phone gets picked up."];
/* Every other area code in service (NANPA, 2026-11-13; 454 geographic) answers with its city, and the Noise Atlas points
   at the nearest local genre in whatever map is loaded: one named after the city, else after the state, province or
   island, else the region's broad sound (always a built-in genre). Broad names win (hip hop or rap, indie, country,
   rock); hardcore, drill, metal and the like only when nothing else is there. City names that mean somewhere else in
   genre names (London, Athens, Portland ...) are not matched, nor are genres tagged with another state. Overlays answer
   as their parent ("267>215"). The genre plays through tuneGenre, like the trunk cities. Rows are
   code|match words|label|state|shown state ("-" = none); labels are the principal city or the name people use. */
const AREA_ST = [["New Jersey", "New Jersey", "east coast hip hop", "new jersey", ""], ["District of Columbia", "District of Columbia", "soul", "district of columbia", ""], ["Connecticut", "Connecticut", "rock", "connecticut", ""], ["Manitoba", "Manitoba", "folk", "manitoba", ""], ["Alabama", "Alabama", "southern rock", "alabama", ""], ["Washington", "Washington", "grunge", "washington state", ""], ["Maine", "Maine", "folk", "maine", ""], ["Idaho", "Idaho", "country", "idaho", ""], ["California", "California", "west coast rap", "california", ""], ["Texas", "Texas", "outlaw country", "texas", ""], ["New York", "New York", "east coast hip hop", "new york state", ""], ["Pennsylvania", "Pennsylvania", "east coast hip hop", "pennsylvania", ""], ["Ohio", "Ohio", "rock", "ohio", ""], ["Illinois", "Illinois", "chicago blues", "illinois", ""], ["Minnesota", "Minnesota", "indie rock", "minnesota", ""], ["Indiana", "Indiana", "rock", "indiana", ""], ["Louisiana", "Louisiana", "zydeco", "louisiana", ""], ["Mississippi", "Mississippi", "delta blues", "mississippi", ""], ["Georgia", "Georgia", "southern hip hop", "", "georgian"], ["Michigan", "Michigan", "motown", "michigan", ""], ["Florida", "Florida", "southern hip hop", "florida", ""], ["Bahamas", "the Bahamas", "calypso", "bahamian", ""], ["Barbados", "Barbados", "soca", "barbadian;bajan", ""], ["British Columbia", "British Columbia", "indie rock", "british columbia", ""], ["North Carolina", "North Carolina", "southern rock", "north carolina", ""], ["Wisconsin", "Wisconsin", "indie rock", "wisconsin", ""], ["Anguilla", "Anguilla", "soca", "anguillan", ""], ["Antigua and Barbuda", "Antigua and Barbuda", "soca", "antiguan", ""], ["Kentucky", "Kentucky", "bluegrass", "kentucky", ""], ["Virginia", "Virginia", "soul", "virginia", "west virginia"], ["British Virgin Islands", "the British Virgin Islands", "calypso", "virgin islands", ""], ["Maryland", "Maryland", "soul", "maryland", ""], ["Delaware", "Delaware", "soul", "delaware", ""], ["Colorado", "Colorado", "indie folk", "colorado", ""], ["West Virginia", "West Virginia", "bluegrass", "west virginia", ""], ["Saskatchewan", "Saskatchewan", "country", "saskatchewan", ""], ["Wyoming", "Wyoming", "country", "wyoming", ""], ["Nebraska", "Nebraska", "country", "nebraska", ""], ["Missouri", "Missouri", "blues", "missouri", ""], ["Kansas", "Kansas", "country", "kansas", "kansas city"], ["Iowa", "Iowa", "country", "iowa", ""], ["US Virgin Islands", "the US Virgin Islands", "calypso", "virgin islands", ""], ["Cayman Islands", "the Cayman Islands", "reggae", "caymanian", ""], ["Rhode Island", "Rhode Island", "indie rock", "rhode island", ""], ["Alberta", "Alberta", "country", "alberta", ""], ["Oklahoma", "Oklahoma", "country", "oklahoma", ""], ["Montana", "Montana", "country", "montana", ""], ["Massachusetts", "Massachusetts", "indie rock", "massachusetts", ""], ["Ontario", "Ontario", "indie rock", "", ""], ["Quebec", "Quebec", "chanson", "quebec;quebecois", ""], ["Tennessee", "Tennessee", "country", "tennessee", ""], ["Utah", "Utah", "folk", "utah", ""], ["Bermuda", "Bermuda", "calypso", "bermudian", ""], ["Grenada", "Grenada", "soca", "grenadian", ""], ["Arkansas", "Arkansas", "blues", "arkansas", ""], ["Oregon", "Oregon", "indie rock", "oregon", ""], ["New Mexico", "New Mexico", "ranchera", "new mexico", ""], ["New Brunswick", "New Brunswick", "celtic", "", ""], ["Arizona", "Arizona", "rock", "arizona", ""], ["New Hampshire", "New Hampshire", "folk", "new hampshire", ""], ["South Dakota", "South Dakota", "country", "south dakota", ""], ["Turks and Caicos Islands", "the Turks and Caicos Islands", "calypso", "turks and caicos", ""], ["Montserrat", "Montserrat", "soca", "montserratian", ""], ["Northern Mariana Islands", "the Northern Mariana Islands", "pop", "northern mariana islands", ""], ["Guam", "Guam", "pop", "guam", ""], ["American Samoa", "American Samoa", "pop", "american samoa", ""], ["North Dakota", "North Dakota", "country", "north dakota", ""], ["Nevada", "Nevada", "lounge", "nevada", ""], ["Newfoundland and Labrador", "Newfoundland and Labrador", "celtic", "newfoundland", ""], ["Sint Maarten", "Sint Maarten", "soca", "sint maarten;st maarten", ""], ["Saint Lucia", "Saint Lucia", "soca", "saint lucian;st lucian", ""], ["Dominica", "Dominica", "soca", "dominica", ""], ["Saint Vincent and the Grenadines", "Saint Vincent and the Grenadines", "soca", "vincentian", ""], ["Puerto Rico", "Puerto Rico", "reggaeton", "puerto rican;puerto rico", ""], ["Vermont", "Vermont", "folk", "vermont", ""], ["South Carolina", "South Carolina", "southern rock", "south carolina", ""], ["Hawaii", "Hawaii", "hawaiian", "hawaii", ""], ["Dominican Republic", "the Dominican Republic", "bachata", "dominican", ""], ["Yukon, Northwest Territories and Nunavut", "Yukon, Northwest Territories and Nunavut", "throat singing", "yukon;inuit;nunavut", ""], ["Trinidad and Tobago", "Trinidad and Tobago", "soca", "trinidadian;trinibagonian", ""], ["Saint Kitts and Nevis", "Saint Kitts and Nevis", "soca", "kittitian", ""], ["Jamaica", "Jamaica", "reggae", "jamaican", ""], ["Nova Scotia and Prince Edward Island", "Nova Scotia and Prince Edward Island", "celtic", "nova scotia;pei", ""], ["Alaska", "Alaska", "folk", "alaska", ""]];
const AREA_AB = "al,Alabama;ak,Alaska;az,Arizona;ar,Arkansas;ca,California;,Colorado;ct,Connecticut;,Delaware;fl,Florida;ga,Georgia;,Hawaii;,Idaho;il,Illinois;,Indiana;ia,Iowa;ks,Kansas;ky,Kentucky;,Louisiana;,Maine;md,Maryland;,Massachusetts;,Michigan;mn,Minnesota;ms,Mississippi;mo,Missouri;mt,Montana;ne,Nebraska;nv,Nevada;nh,New Hampshire;nj,New Jersey;nm,New Mexico;ny,New York;nc,North Carolina;nd,North Dakota;oh,Ohio;,Oklahoma;,Oregon;pa,Pennsylvania;ri,Rhode Island;sc,South Carolina;sd,South Dakota;tn,Tennessee;tx,Texas;ut,Utah;vt,Vermont;va,Virginia;wa,Washington;wv,West Virginia;wi,Wisconsin;wy,Wyoming";
const AREA_RAW = "201||North Jersey|0~202||Washington|1|D.C.~203|new haven|New Haven|2~204|winnipeg|Winnipeg|3~205||Birmingham|4~206|seattle|Seattle|5~207||Portland|6~208|boise|Boise|7~209|stockton|Stockton|8~210|san antonio|San Antonio|9~212|new york city;new york;nyc|New York City|10~213|los angeles|Los Angeles|8~214|dallas|Dallas|9~215|philadelphia;philly|Philadelphia|11~216|cleveland|Cleveland|12~217|champaign urbana|Champaign-Urbana|13~218|duluth|Duluth|14~219||Gary|15~220>740~223>717~224>847~225|baton rouge|Baton Rouge|16~226>519~227>301~228|biloxi|Biloxi|17~229||Albany|18~231|muskegon|Muskegon|19~234>330~235>573~236>604~239|fort myers|Fort Myers|20~240>301~242||the Bahamas|21|-~246||Barbados|22|-~248|detroit|Oakland County|19|Michigan~249>705~250||Victoria|23~251||Mobile|4~252||Greenville|24~253|tacoma|Tacoma|5~254|waco|Waco|9~256|huntsville|Huntsville|4~257>604~260|fort wayne|Fort Wayne|15~262|waukesha|Waukesha|25~263>514~264||Anguilla|26|-~267>215~268|antigua and barbuda|Antigua and Barbuda|27|-~269|kalamazoo|Kalamazoo|19~270|bowling green|Bowling Green|28~272>570~274>920~276||southwest Virginia|29|-~279>916~281>713~283>513~284|british virgin islands|the British Virgin Islands|30|-~289>905~301||the D.C. suburbs|31|Maryland~302||Wilmington|32~303|denver|Denver|33~304||Charleston|34~305|miami|Miami|20~306|saskatoon|Saskatoon|35~307|cheyenne|Cheyenne|36~308|grand island|Grand Island|37~309|peoria|Peoria|13~310|los angeles|West L.A.|8~312|chicago|Chicago|13~313|detroit|Detroit|19~314|st louis;saint louis|St. Louis|38~315|syracuse|Syracuse|10~316|wichita|Wichita|39~317|indianapolis|Indianapolis|15~318|shreveport|Shreveport|16~319|cedar rapids|Cedar Rapids|40~320|st cloud|St. Cloud|14~321||the Space Coast|20~323>213~324>904~325|abilene|Abilene|9~326>937~327>870~329>845~330|akron|Akron|12~331>630~332>212~334|montgomery|Montgomery|4~336|greensboro|Greensboro|24~337||Lafayette|16~339>781~340|charlotte amalie|Charlotte Amalie|41~341>510~343>613~345|cayman islands|the Cayman Islands|42|-~346>713~347>718~350>209~351>978~352|gainesville|Gainesville|20~353>608~354>450~357>559~360||Vancouver|5~361|corpus christi|Corpus Christi|9~363>516~364>270~365>905~367>418~368>403~369>707~380>614~382>519~385>801~386|daytona beach|Daytona Beach|20~401|providence|Providence|43~402|omaha|Omaha|37~403|calgary|Calgary|44~404|atlanta;atl|Atlanta|18~405|oklahoma city|Oklahoma City|45~406|billings|Billings|46~407|orlando|Orlando|20~408|san jose|San Jose|8~409|beaumont|Beaumont|9~410|baltimore|Baltimore|31~412|pittsburgh|Pittsburgh|11~413||Springfield|47~414|milwaukee|Milwaukee|25~415|san francisco;bay area|San Francisco|8~416|toronto|Toronto|48~417||Springfield|38~418|quebec city;quebec|Québec City|49|-~419|toledo|Toledo|12~423|chattanooga|Chattanooga|50~424>310~425|bellevue|Bellevue|5~428>506~430>903~431>204~432|odessa|Odessa|9~434|charlottesville|Charlottesville|29~435|st george|St. George|51~436>440~437>416~438>514~440|cleveland|the Cleveland suburbs|12|Ohio~441||Bermuda|52|-~442>760~443>410~445>215~447>217~448>850~450|laval|Laval|49~457>318~458>541~463>317~464>708~465>718~468>819~469>214~470>404~471>662~472>910~473||Grenada|53|-~474>306~475>203~478|macon|Macon|18~479|fort smith|Fort Smith|54~480>602~483>334~484>610~501|little rock|Little Rock|54~502|louisville|Louisville|28~503||Portland|55~504|new orleans|New Orleans|16~505|albuquerque|Albuquerque|56~506|moncton|Moncton|57~507||Rochester|14~508|worcester|Worcester|47~509|spokane|Spokane|5~510|oakland|Oakland|8~512|austin|Austin|9~513|cincinnati|Cincinnati|12~514|montreal|Montréal|49~515|des moines|Des Moines|40~516|long island|Long Island|10~517|lansing|Lansing|19~518||Albany|10~519||London|48~520|tucson|Tucson|58~530|chico|Chico|8~531>402~534>715~539>918~540|roanoke|Roanoke|29~541|eugene|Eugene|55~548>519~551>201~557>314~559|fresno|Fresno|8~561|palm beach|West Palm Beach|20~562|long beach|Long Beach|8~563|davenport|Davenport|40~564>206~567>419~570|scranton|Scranton|11~571>703~572>405~573||Columbia|38~574|bend|South Bend|15~575|las cruces|Las Cruces|56~579>450~580|lawton|Lawton|45~581>418~582>814~584>204~585||Rochester|10~586|detroit|Macomb County|19|Michigan~587>403~601||Jackson|17~602|phoenix|Phoenix|58~603||Manchester|59~604|vancouver|Vancouver|23~605|sioux falls|Sioux Falls|60~606||eastern Kentucky|28|-~607|binghamton|Binghamton|10~608|madison|Madison|25~609|atlantic city|Atlantic City|0~610|philadelphia;philly|the Philadelphia suburbs|11~612|minneapolis|Minneapolis|14~613|ottawa|Ottawa|48~614||Columbus|12~615|nashville|Nashville|50~616|grand rapids|Grand Rapids|19~617|boston|Boston|47~618|st louis;saint louis|southern Illinois|13|-~619|san diego|San Diego|8~620|hutchinson|Hutchinson|39~621>713~623>602~624>716~626|pasadena|Pasadena|8~628>415~629>615~630|naperville|Naperville|13~631|long island|eastern Long Island|10~636|st charles|St. Charles|38~639>306~640>609~641|mason city|Mason City|40~645>305~646>212~647>416~649|turks and caicos islands|the Turks and Caicos Islands|61|-~650|palo alto|Palo Alto|8~651|st paul;minneapolis|St. Paul|14~656>813~657>714~658>876~659>205~660|sedalia|Sedalia|38~661|bakersfield|Bakersfield|8~662|tupelo|Tupelo|17~664||Montserrat|62|-~667>410~669>408~670|saipan|Saipan|63~671|hagatna;guam|Hagatna|64~672>604~678>770~679>313~680>315~681>304~682>817~683>705~684|american samoa|American Samoa|65|-~686>804~689>407~701|fargo|Fargo|66~702|las vegas;vegas|Las Vegas|67~703||Northern Virginia|29|-~704|charlotte|Charlotte|24~705|barrie|Barrie|48~706||Augusta|18~707|santa rosa|Santa Rosa|8~708|chicago|Chicago's south suburbs|13~709|st john s|St. John's|68~712|sioux city|Sioux City|40~713|houston|Houston|9~714|anaheim|Anaheim|8~715|eau claire|Eau Claire|25~716|buffalo|Buffalo|10~717|harrisburg|Harrisburg|11~718|new york city;new york;nyc|New York City|10~719|colorado springs|Colorado Springs|33~720>303~721|sint maarten|Sint Maarten|69|-~724|pittsburgh|western Pennsylvania|11|-~725>702~726>210~727|clearwater|Clearwater|20~728>561~729>423~730>618~731||Jackson|50~732||New Brunswick|0~734|ann arbor|Ann Arbor|19~737>512~738>213~740||Newark|12~742>905~743>336~747>818~748>970~753>613~754>954~757|norfolk|Norfolk|29~758|saint lucia|Saint Lucia|70|-~760|oceanside|Oceanside|8~762>706~763|twin cities;minneapolis|the Twin Cities suburbs|14~765||Lafayette|15~767||Dominica|71|-~769>601~770|atlanta;atl|the Atlanta suburbs|18|Georgia~771>202~772|port st lucie|Port St. Lucie|20~773|chicago|Chicago|13~774>508~775|reno|Reno|67~778>604~779>815~780>403~781|boston|the Boston suburbs|47~782>902~784|saint vincent and the grenadines|Saint Vincent and the Grenadines|72|-~785|topeka|Topeka|39~786>305~787|san juan;puerto rico|San Juan|73~801|salt lake city|Salt Lake City|51~802|burlington|Burlington|74~803||Columbia|75~804||Richmond|29~805|santa barbara|Santa Barbara|8~806|lubbock|Lubbock|9~807|thunder bay|Thunder Bay|48~808|honolulu|Honolulu|76~809|dominican republic|the Dominican Republic|77|-~810|flint|Flint|19~812|evansville|Evansville|15~813|tampa|Tampa|20~814|erie|Erie|11~815|rockford|Rockford|13~816|kansas city|Kansas City|38~817|fort worth|Fort Worth|9~818|los angeles|the San Fernando Valley|8~819|gatineau;ottawa|Gatineau|49~820>805~821>864~825>403~826>540~828|asheville|Asheville|24~829>809~830|new braunfels|New Braunfels|9~831|salinas|Salinas|8~832>713~835>610~837>530~838>518~839>803~840>909~843||Charleston|75~845|poughkeepsie|Poughkeepsie|10~847|chicago|the North Shore|13|Illinois~848>732~849>809~850|pensacola|Pensacola|20~854>843~856||Camden|0~857>617~858>619~859|lexington|Lexington|28~860|hartford|Hartford|2~861>309~862>973~863|lakeland|Lakeland|20~864||Greenville|75~865|knoxville|Knoxville|50~867|yellowknife|Yellowknife|78|Northwest Territories~868|trinidad and tobago|Trinidad and Tobago|79|-~869|saint kitts and nevis|Saint Kitts and Nevis|80|-~870|jonesboro|Jonesboro|54~872>312~873>819~876||Jamaica|81|-~878>412~879>709~901|memphis|Memphis|50~902|halifax|Halifax|82|Nova Scotia~903|tyler|Tyler|9~904|jacksonville|Jacksonville|20~905||Hamilton|48~906|marquette|Marquette|19~907|anchorage|Anchorage|83~908||Elizabeth|0~909|san bernardino|San Bernardino|8~910|fayetteville|Fayetteville|24~912|savannah|Savannah|18~913|kansas city|Kansas City|39~914|westchester|Westchester|10~915|el paso|El Paso|9~916|sacramento|Sacramento|8~917>212~918|tulsa|Tulsa|45~919|raleigh|Raleigh|24~920|green bay|Green Bay|25~924>507~925|bay|the East Bay|8~928|yuma|Yuma|58~929>718~930>812~931|clarksville|Clarksville|50~934>631~936|conroe|Conroe|9~937|dayton|Dayton|12~938>256~939>787~940|wichita falls|Wichita Falls|9~941|sarasota|Sarasota|20~942>416~943>404~945>214~947>248~948>757~949|irvine|Irvine|8~951|riverside|Riverside|8~952|twin cities;minneapolis|the Twin Cities suburbs|14~954|fort lauderdale|Fort Lauderdale|20~956|laredo|Laredo|9~959>860~970|fort collins|Fort Collins|33~971>503~972>214~973||Newark|0~975>816~978|lowell|Lowell|47~979|college station|College Station|9~980>704~983>303~984>919~985|houma|Houma|16~986>208~989|saginaw|Saginaw|19";
const AREA = new Map(AREA_RAW.split("~").map(r => { if(r.includes(">")){ const [c, p] = r.split(">"); return [c, { p }]; }
  const [c, k = "", city = "", s = "", d = ""] = r.split("|"), S = s === "" ? null : AREA_ST[+s]; return [c, { k, city, s:S, st:d === "-" ? "" : d || (S ? S[1] : "") }]; }));
const areaNorm = s => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9 ]+/g, " ").split(" ").filter(Boolean);
const areaHas = (w, p) => { for(let i = 0; i + p.length <= w.length; i++) if(p.every((x, j) => w[i + j] === x)) return i; return -1; };
const A_AB = AREA_AB.split(";").map(x => x.split(",")), A_BAD = new Set("hardcore drill punk metal metalcore deathcore grindcore emo screamo thrash doom sludge noise crust death djent powerviolence".split(" ")), A_BROAD = ["hip hop", "rap", "indie", "country", "rock"];
let areaIdx = null;
function areaIndex(){ if(!areaIdx || areaIdx.n !== GBY.size || areaIdx.o !== ownMap) areaIdx = { n:GBY.size, o:ownMap, l:[...GBY.keys()].map(n => [n, areaNorm(n)]) }; return areaIdx.l; }
function areaForeign(w, st){ for(const [ab, name] of A_AB){ if(name === st || st.includes(name)) continue; if(ab && w.includes(ab) || name.length > 6 && areaHas(w, areaNorm(name)) >= 0) return true; } return false; }
function areaPick(phrases, st, ex){ let best = null, bk = null;
  for(const [n, w] of areaIndex()){ let at = -1, p = null; for(const q of phrases){ const k = areaHas(w, q); if(k >= 0){ at = k; p = q; break; } }
    if(at < 0 || ex.some(x => areaHas(w, x) >= 0) || st && areaForeign(w, st)) continue;
    const rest = w.filter((x, i) => i < at || i >= at + p.length).join(" "), t = A_BROAD.indexOf(rest), key = [w.some(x => A_BAD.has(x)) ? 1 : 0, t < 0 ? 9 : t, at === 0 ? 0 : 1, w.length, n];
    let less = !bk; for(let i = 0; !less && i < key.length; i++){ if(key[i] < bk[i]){ less = true; break; } if(key[i] > bk[i]) break; }
    if(less){ best = n; bk = key; } }
  return best ? [best, bk[0]] : null; }
function areaGenre(a){ const S = a.s || ["", "", "", "", ""], st = S[0], sp = x => x.split(";").filter(Boolean).map(areaNorm); let narrow = null;   /* a narrow subgenre only when the region sound is missing too */
  if(a.k){ const g = areaPick(sp(a.k), st, []); if(g && !g[1]) return [g[0], "city"]; narrow = narrow || g && [g[0], "city"]; }
  const ph = sp(S[3]); if(ph.length){ const g = areaPick(ph, st, sp(S[4])); if(g && !g[1]) return [g[0], "state"]; narrow = narrow || g && [g[0], "state"]; }
  return GBY.has(S[2]) ? [S[2], "region"] : narrow || [null, ""]; }
const NONGEO_LINES = [["800 833 844 855 866 877 888", "Toll-free. A recorded voice thanks you for calling and asks you to stay on the line. The hold music is somebody else's."],
  ["900", "A premium line. Every minute of this lands on somebody's bill, and the voice on the other end knows it."],
  ["500 521 522 523 524 525 526 527 528 529 532 533 538 542 543 544 566 577 588", "A personal number: these follow a person, not a place. Nobody is attached to this one."],
  ["600", "Canadian tariffed services. A line for carriers, not for callers."], ["622 633", "Canadian non-geographic services. The line is open and nobody is on it."],
  ["700", "Interexchange carrier services. Each long-distance company kept its own 700 numbers; this one belongs to a carrier that is not you."],
  ["710", "U.S. government. A priority line kept for emergencies. It wants a card you do not have."]];
const NONGEO = {}; for(const [cs, line] of NONGEO_LINES) for(const c of cs.split(" ")) NONGEO[c] = line;
const AREA_N = AREA.size + Object.keys(NONGEO).length;
const codesDialled = () => { const d = LS.get("ra_codes"); return Array.isArray(d) ? d.filter(c => typeof c === "string" && (AREA.has(c) || NONGEO[c])) : []; };
function codeDialled(c){ if(!AREA.has(c) && !NONGEO[c]) return; const d = codesDialled(); if(!d.includes(c)) LS.set("ra_codes", [...d, c].slice(-600)); amBtn(); if(vis.amap) amDraw(); }
function atlasPoint(g){ showWin("atl", true); setScan(null); aCur = g; aDirty = true; if(av.z > 1){ av.cx = g.x; av.cy = g.y; aClamp(); } aStat(g.n.toUpperCase() + " · ON THE LINE · CLICK IT TO PLAY"); }
function areaCall(num){ if(Object.hasOwn(NONGEO, num)){ eggFound("BLUE:nongeo"); return NONGEO[num]; }
  const a = AREA.get(num); if(!a) return ""; const c = a.p && AREA.get(a.p)?.city ? AREA.get(a.p) : a; eggFound("BLUE:city");
  const line = "You have " + (LUDA_CODES.get(num) || c.city + (c.st && c.st !== c.city ? ", " + c.st : "")) + " on the line.";
  const [n] = areaGenre(c), g = n && GBY.get(n); if(!g) return line; if(!tok){ atlasPoint(g); return line + " Connect Spotify and it plays " + g.n + "."; }
  showWin("atl", true); setScan(null); tuneGenre(g); return line; }   /* plays the local genre, like the trunk cities */
function route(num){ const city = LUDA_CODES.get(num); if(!city){ codeRun = []; return routeTo(num); }   /* any other call breaks the run */
  eggFound("BLUE:luda"); if(!codeRun.includes(num)) codeRun.push(num);   /* a repeat neither counts nor breaks it */
  if(codeRun.length >= CODE_RUN){ codeRun = []; eggFound("BLUE:areacodes"); const me = ++callTok, live = () => me === callTok && $("#bb_lore");
    setTimeout(async () => { if(!live()) return; const t = await eggPlay(["Area Codes", "Ludacris"]); if(!t && live()) $("#bb_lore").textContent += " " + (tok ? "The record is not in this jukebox." : "Nothing is connected at this end. Connect Spotify and dial again."); }, 1100);
    return "That is a lot of area codes. Somebody has friends in all of them."; }
  const said = routeTo(num) || "You have " + city + " on the line.";
  return said === (Object.hasOwn(CODE_SONGS, num) ? CODE_SONGS[num].quiz : undefined) ? said : said + " " + eggPick("luda", NODS.map(l => ({ l }))).l; }   /* the 410 quiz stays a bare question */
/* A city with two sounds (Detroit includes scam rap as well): every other call to it plays the second one. Genres in
   order of preference; the last is a built-in one, so the default map answers too. */
const TRUNK_ALT = { 313:{ g:["scam rap", "detroit trap", "detroit hip hop", "trap"], line:"Detroit again, the other side of town. Somebody is reading numbers over the beat, and you should not write them down." } };
const trunkTurn = {};
function routeTo(num){
  if(Object.hasOwn(ZIP_SONGS, num)) return zipCall(num);
  if(/^(19|20)\d\d$/.test(num) && +num >= Y0 && +num <= Y1){ if(!tok) return "A trunk to " + num + " is open, but nothing is connected at this end. Connect Spotify and dial again."; showWin("tun", true); eggFound("BLUE:year"); tune(+num); return "Routed through to " + num + ". The tuner is on it now."; }
  if(num === "2111"){ eggFound("BLUE:2111"); leadHear("BLUE:105"); return "2111: the phreaks' conference, an unused test line in Vancouver where callers from across the continent met after midnight."; }
  if(num === "121"){ eggFound("BLUE:121"); const tip = leadPick(["intl", "blue"]); return "121: Inward Operator. She can reach any subscriber through the inward board because she thinks you are another switchboard." + (tip ? " " + tip.op : ""); }
  if(num === "C11"){ eggFound("BLUE:C11"); phRing("uk"); return "C11 (700+1700 Hz): International Inward Operator over CCITT No. 5. Cable desk answered; pulse 33, 39, 44, 49, 61, or 81."; }
  if(num === "C12"){ eggFound("BLUE:C12"); phRing("eu"); return "C12 (900+1700 Hz): International Delay Operator over CCITT No. 5 holding circuit for transoceanic cables."; }
  if(num === "604"){ leadHear("BLUE:2111"); return "604 is Vancouver. From there it was 2111."; }
  if(num === "218") return "218 is northern Minnesota. In Wawina the last trunk that listened for 2600 was cut over on June 15, 2006. Until then you could still whistle it up.";
  if(num === "33"){ eggFound("BLUE:33"); phRing("fr"); return "33 is France (Paris Saint-Amand CCITT #5 gateway). Crisp 440 Hz French ringback across the transatlantic cable."; }
  if(num === "49"){ eggFound("BLUE:49"); phRing("eu"); return "49 is Germany (Frankfurt overseas tandem). 425 Hz European ringback stepping down from the 4-wire international switch."; }
  if(num === "46"){ eggFound("BLUE:46"); phRing("eu"); return "46 is Sweden (Stockholm CCITT #5 gateway). Nordic 425 Hz cadence with crisp crossbar supervision."; }
  if(num === "31"){ eggFound("BLUE:31"); phRing("eu"); return "31 is the Netherlands (Amsterdam overseas tandem). 425 Hz European ringback on submarine cable circuits."; }
  if(num === "52"){ eggFound("BLUE:52"); phRing("us"); return "52 is Mexico (Mexico City international tandem). 425/440 Hz ringback over cross-border microwave carrier."; }
  if(num === "39"){ phRing("eu"); return "39 is Italy (425 Hz European ringback). Wozniak got as far as the Vatican via CCITT #5 and asked for the pope. The pope was asleep."; }
  if(num === "44"){ eggFound("BLUE:44"); const me = ++callTok, live = () => me === callTok && $("#bb_lore");
    phRing("uk"); setTimeout(() => { if(!live()) return; let t = 0; for(let i = 0; i < 5; i++) t = phTone([1000], t, .09, .025, "BBC GREENWICH PIPS") + .91; phTone([1000], t, .45, .028, "BBC GREENWICH PIPS"); }, 1250);
    setTimeout(async () => { if(!live()) return; const tr = await eggPlay(["London Calling", "The Clash"]); if(!tr && live()) $("#bb_lore").textContent += " The record is not in this jukebox."; }, 2200);
    return "44 is the United Kingdom (CCITT #5 London gateway). British 400+450 Hz double-ringback, then the Greenwich time pips."; }
  if(num === "81"){ eggFound("BLUE:81"); const me = ++callTok, live = () => me === callTok && $("#bb_lore");
    phRing("jp"); setTimeout(async () => { if(!live()) return; const tr = await eggPlay(["Telephone Number", "Junko Ohashi", "49vIvmsneQwxyFTdmCQzmV"]); if(!tr && live()) $("#bb_lore").textContent += " The record is not in this jukebox."; }, 1300);
    return "81 is Japan (Tokyo international gateway). 400 Hz ringback with a 16 Hz warble, straight into Tokyo."; }
  if(num === "61"){ eggFound("BLUE:61"); const me = ++callTok, live = () => me === callTok && $("#bb_lore");
    phRing("au"); setTimeout(async () => { if(!live()) return; const tr = await eggPlay(["Down Under", "Men At Work"]); if(!tr && live()) $("#bb_lore").textContent += " The record is not in this jukebox."; }, 1400);
    return "61 is Australia (Sydney international tandem). Australian 400+425 Hz double-ring — phreaks chased open 011-61 loops all night in the seventies."; }
  if(num === "1004"){ eggFound("BLUE:1004"); phTone([1004], 0, 2.1, .026, "BELL 1004 Hz MILLIWATT TEST LINE"); return "1004 Hz Milliwatt Test Line (0 dBm reference). Bell shifted it off 1000 Hz when digital T1 trunks arrived so the wave would not lock to the 8 kHz clock."; }
  if(num === "1002"){ eggFound("BLUE:1002"); phMon("600 OHM · QUIET TERMINATION (SILENT)", 2200); return "1002: Quiet Termination. A dead-silent 600-ohm resistor inside the central office so linemen could listen for hum, crosstalk or a dirty trunk."; }
  if(num === "1008"){ eggFound("BLUE:1008"); let t = phTone([404], 0, .65, .024, "SWEEP 404 Hz (LOW)"); t = phTone([1004], t + .12, .65, .024, "SWEEP 1004 Hz (REF)"); phTone([2804], t + .12, .65, .024, "SWEEP 2804 Hz (HIGH)"); return "1008: Bell 3-tone transmission sweep (404, 1004, 2804 Hz) — checking slope and high-frequency rolloff across a long-distance carrier."; }
  if(num === "105" || num === "106"){ eggFound("BLUE:105"); phTone([1004], 0, .5, .022, "LOOP-AROUND TEST PAIR"); return num + ": a central-office loop-around pair (105 high side, 106 low side). Before conference bridges, two phreaks dialed opposite ends of a small-town loop-around and talked for free."; }
  if(num === "101"){ eggFound("BLUE:101"); phClick(0, .05); const l = leadPick(["test"]); return "101: Toll Testboard. You just rang the Bell central-office technicians at the patch bay." + (l ? " Overheard on the bench: " + l.op : " They've got 1002, 1004, 1008 and the 105/106 loop-around patched in."); }
  if(num === "131"){ eggFound("BLUE:131"); const had = faqOn(); faqReveal(); const l = leadPick(["beige", "blue", "box"]); return "131: Long-Distance Directory Assistance. " + (l ? l.op : "You've already rung every number in her binder.") + (!had ? " " + FILE_LINE : ""); }
  if(num === "141"){ eggFound("BLUE:141"); const had = faqOn(); faqReveal(); const l = leadPick(["blue", "test", "intl", "box"]); return "141: Rate & Route Operator. " + (l ? l.op : "Her three-inch routing binder has nothing left to teach you.") + (!had ? " " + FILE_LINE : ""); }
  if(num === "181"){ eggFound("BLUE:181"); const l = leadPick(["red", "box"]); return "181: Toll Station / Coin Refund Operator. Handles payphone trouble and coin-collect signals." + (l ? " " + l.op : " Try redbox or greenbox if you want to hear both sides of a payphone."); }
  if(num === "11511"){ eggFound("BLUE:11511"); leadHear("BLUE:2111"); return "11511: Bell System Conference Operator. In the 1960 BSTJ tables, 115xx codes routed straight to special operator desks across the network."; }
  { const sung = codeSong(num); if(sung) return sung; }
  if(Object.hasOwn(AGAIN, "BLUE:" + num) && !Object.hasOwn(TRUNKS, num) && !Object.hasOwn(CODE_SONGS, num) && (againTurn[num] = (againTurn[num] || 0) + 1) % 2 === 0) return againPlay("BLUE:" + num);   /* a plain city: every other call */
  const pa = AREA.get(num)?.p, tk = Object.hasOwn(TRUNKS, num) ? num : pa && Object.hasOwn(TRUNKS, pa) ? pa : null, t = tk && TRUNKS[tk]; if(!t) return areaCall(num);   /* an overlay answers as its parent city */
  const tn = trunkTurn[tk] = (trunkTurn[tk] || 0) + 1, three = Object.hasOwn(AGAIN, "BLUE:" + tk); if(three && tn % 3 === 0) return againPlay("BLUE:" + tk);   /* in threes when the city has a second-time song */
  const alt = Object.hasOwn(TRUNK_ALT, tk) && (three ? tn % 3 === 2 : tn % 2 === 0) ? TRUNK_ALT[tk] : null;   /* every other call (or second of three): the second sound */
  const g = (alt ? alt.g : t.slice(1)).map(n => GBY.get(n)).find(Boolean); if(!g) return "The call to " + t[0] + " rang, and nobody on this map answered.";
  if(!tok) return t[0] + " is ringing, but nothing is connected at this end. Connect Spotify and dial again.";
  showWin("atl", true); setScan(null); tuneGenre(g); return alt ? alt.line : TRUNK_LINES[tk] || "You have " + t[0] + " on the line.";
}
/* a beige-box song number dialled on the blue box: as dialled, without a leading 1, or its last seven digits after any area code */
function songNum(num){ for(const k of [num, num.length === 11 && num[0] === "1" ? num.slice(1) : "", num.length >= 10 ? num.slice(-7) : ""]) if(k && k !== "0" && SONG_NUMS[k]) return k; return ""; }
/* the same for the old services, all but Moviefone (its menu reads the beige keypad); 1-800 / 1-900 numbers keep their 1 */
const BLUE_NOT = new Set(["7773456"]);
function boomerNum(num){ for(const k of [num, num.length === 10 ? "1" + num : "", num.length >= 10 && !/^1?[89]00/.test(num) ? num.slice(-7) : ""]) if(k && BOOMER[k] && !BLUE_NOT.has(k)) return k; return ""; }
/* ---- hidden lines, in three plain tables: add a row to add one ----
   EGG_YEARS: a year on the tuner -> lines for the title display (one is picked each time).
   EGG_DAYS:  a real calendar day, "month-day" -> a line shown once when the page opens on that day.
   EGG_WORDS: a word in the search box (letters and digits only, lower case) -> what it does; return true to skip the search. */
const EGG_YEARS = {
  1993:["1993 · four kids from Oakland and a bass line that does not stop"], 1994:["1994 · Queensbridge, a cold morning, no chorus"],
  1996:["1996 · a song written to a whole state"], 1997:["1997 · Brooklyn, shiny suits, the club full by eleven"], 2009:["2009 · a Pittsburgh kid names a song after a year"],
  1955:["1955 · a 49-cent bird-call flute from Woolworth's", "November 5, 1955 · a man slips off his toilet hanging a clock and sees the flux capacitor", "November 12, 1955 · 10:04 pm · lightning strikes the clock tower"],
  1957:["1957 · a blind boy whistles one note and the call drops"], 1960:["1960 · Bell prints the operator tones in its own journal"],
  1964:["1964 · the phone company starts listening back"], 1970:["1970 · a Long Island teenager clips a tape recorder to his phone · search evan doorbell"],
  1971:["1971 · Secrets of the Little Blue Box · search 2600"], 1972:["1972 · Ramparts prints the mute box and the issue is pulled"],
  1981:["1981 · a number gets scrawled on a wall · 867-????"],
  1983:["1983 · Cheyenne Mountain · shall we play a game? · search joshua"],
  1984:["1984 · 2600 prints its first issue · search 2600"],
  1985:["October 26, 1985 · 1:35 am · Twin Pines Mall · search 88mph", "1985 · 1.21 gigawatts"],
  1999:["1999 · voice portals answer on 1-800-555-TELL"],
  2006:["2006 · Wawina, Minnesota (218) · the last trunk that heard 2600 goes quiet"],
  2015:["October 21, 2015 · where we're going, we don't need roads"] };
const EGG_DAYS = { "10-21":"October 21 · the future arrived on this day in 2015", "10-26":"October 26 · 1:35 am, Twin Pines Mall, 1985", "11-5":"November 5 · the day the flux capacitor was invented, 1955", "11-12":"November 12 · 10:04 pm, the clock tower, 1955" };
/* search-box eggs for old services (our words). */
let clapUntil = 0, clapLast = 0, fakeTitle = null, limeLast = -1;
document.addEventListener("keydown", e => { if(performance.now() > clapUntil || e.repeat || isEditableTarget(e.target)) return; const now = performance.now();   /* The Clapper: two quick taps of any key */
  if(now - clapLast < 400){ clapLast = 0; e.preventDefault(); e.stopPropagation(); const on = !S.playing; on ? ctl.play() : ctl.pause(); flashTitle(on ? "CLAP ON" : "CLAP OFF", 1500); } else clapLast = now; }, true);
const LIME = ["eminem - lose yourself (REAL)(FINAL)(2).mp3", "tupac - unreleased new track 1999 RARE (feat biggie).mp3", "nirvana - smells like teen spirit (acoustic)(not nirvana).mp3",
  "linkin park ft jay-z - track 07 [free mp3z].mp3", "bob marley - track01 (copy)(copy).mp3", "britney spears - unknown (radio rip) 128kbps.wma", "weird al - funny song 100% real DO NOT DELETE.mp3"];
const NAPSTER_SONG = [["I Disappear", "Metallica"], ["Enter Sandman", "Metallica"]], MTV_SONG = ["Video Killed the Radio Star", "Buggles", "6t1FIJlZWTQfIZhsGjaulM"];
function rewind(){ initAudio(); let t = 0; for(let i = 0; i < 18; i++) t = phTone([1600 - i * 70, 1660 - i * 70], t, .04, .018); if(S.track) ctl.seek(0); flashTitle("BE KIND, REWIND. LATE FEE WAIVED THIS TIME.", 4000); return true; }
function napster(){ const s = S.track, nm = s ? s.artists + " - " + s.name : "untitled"; let i = 0; const steps = [[2, "4.1", 38], [5, "3.2", 49], [9, "5.6", 27], [14, "0.8", 212], [19, "4.4", 31], [23, "2.9", 44]];
  const go = () => { if(i < steps.length){ const [p, k, m] = steps[i++]; flashTitle("NAPSTER · " + nm + ".mp3 [" + "#".repeat(Math.max(1, Math.round(p / 10))).padEnd(10, ".") + "] " + p + "% · " + k + " KB/s, " + m + " min left", 1100); return setTimeout(go, 1000); }
    flash("Metallica has filed a complaint. The download stopped at 23%.", true); if(tok) eggPlay(NAPSTER_SONG).then(t => { if(!t) flash("Metallica has filed a complaint, and the record is not in this jukebox.", true); }); };
  go(); return true; }
function limewire(){ if(!S.track){ flash("LimeWire: nothing to share yet. Play something first.", true); return true; }
  let i = Math.random() * LIME.length | 0; if(i === limeLast) i = (i + 1) % LIME.length; limeLast = i;
  const tr = rows.map((r, k) => [r, k]).filter(([r]) => r.kind === "track" && r.uri && r.uri !== S.track.uri);
  if(tr.length){ const [r, k] = tr[Math.random() * tr.length | 0]; fakeTitle = { uri:r.uri, t:LIME[i] }; r.act(k); } else { fakeTitle = { uri:null, t:LIME[i] }; ctl.next(); } return true; }
function fakeTrack(){ if(!fakeTitle) return; if(!fakeTitle.uri) fakeTitle.uri = S.track?.uri; else if(fakeTitle.uri !== S.track?.uri) fakeTitle = null; }   /* the real title is back on the next track */
function mtvViz(){ const m = mtvViz; m.on = true; m.seen = false; m.until = Date.now() + 3600e3; if(/video killed the radio star/i.test(S.track?.name || "")) mtvTrack(); }   /* armed: the song is usually queued, so MilkDrop waits for it */
function mtvTrack(){ const m = mtvViz; if(!m.on) return; if(Date.now() > m.until && !m.seen){ m.on = false; return; }
  if(/video killed the radio star/i.test(S.track?.name || "")){ if(!m.seen){ m.seen = true; initAudio(); if(!vis.viz){ showWin("viz", true); m.opened = true; } initViz(); } return; }
  if(m.seen){ m.on = false; if(m.opened){ m.opened = false; showWin("viz", false); } } }   /* MilkDrop for that song only */
function mtv(){ mtvViz(); flash("August 1981, just past midnight: the first video on a new channel.", true); if(tok) eggPlay(MTV_SONG).then(t => { if(!t) flash("The first video on a new channel, and the record is not in this jukebox.", true); }); return true; }
function columbia(){ if(LS.get("ra_club")){ flash(CLUB_BILL, true); return true; } const line = clubLine(); redTab += 1; LS.set("ra_club", 1); flash(line, true);
  clubJoin().then(r => flash("12 albums for a penny · " + clubSay(r), true)); return true; }
const EGG_WORDS = {
  "columbiahouse":columbia, "clapper":() => { clapUntil = performance.now() + 120000; clapLast = 0; flash("The Clapper is plugged in for two minutes. Two quick taps of any key.", true); return true; },
  "blockbuster":rewind, "bekindrewind":() => { eggFound("SRCH:blockbuster"); return rewind(); }, "napster":napster, "limewire":limewire, "mtv":mtv,
  hacktheplanet:() => { if(cyber.on){ cyberOff(); flash("Logged out of the Gibson", true); return true; }
    cyberOn(HACKERS_PL, null, { fill:true }); flash("Hack the planet! · Booting Gibson2Shell (CVE-1995-2600)...", true); if(!tok) return true;
    const pick = eggPick("SRCH:hacktheplanet", [{ w:3, rows:HACKERS_OPENERS[0] }, { w:1, rows:HACKERS_OPENERS[1] }]).rows;
    safe(async () => { const t = await eggPlay(pick);
      if(t){ cyber.opener = t.uri; eggBackArm(t.uri, { ctx:HACKERS_PL }); }
      else if(await ctl.playCtx({ context_uri:HACKERS_PL }, "list", true) === false) return flash("Spotify would not start the Hackers playlist" + (playErr ? ": " + playErr.slice(0, 80) : ""), true);
      if(vis.pl) setTimeout(() => nav(() => { view = "queue"; markView("queue"); loadQueue(); }, true), 900); }); return true; },   /* Halcyon / Voodoo People opener, then the Hackers playlist */
  "88mph":() => { const to = tYear - 30 >= Y0 ? tYear - 30 : Math.min(Y1, tYear + 30); flash("88 miles per hour · " + tYear + " to " + to, true); if(tok){ showWin("tun", true); tune(to); } return true; },
  "wargames":() => { warGames(); return true; }, "joshua":() => { eggFound("SRCH:wargames"); warGames(); return true; },
  "bbs":() => { bbsOpen(); return true; }, "textfiles":() => { eggFound("SRCH:bbs"); bbsOpen(); return true; },
  "keygen":() => { keygenOpen(); return true; }, "cracktro":() => { eggFound("SRCH:keygen"); keygenOpen(); return true; },
  "numbers":() => { numbersOpen(); return true; }, "uvb76":() => { eggFound("SRCH:numbers"); numbersOpen(0); return true; },
  "poacher":() => { eggFound("SRCH:numbers"); numbersOpen(1); return true; }, "conet":() => { eggFound("SRCH:numbers"); numbersOpen(2); return true; },
  "808":() => { drumboxOpen(); return true; }, "909":() => { eggFound("SRCH:808"); drumboxOpen(1); return true; },
  "drumbox":() => { eggFound("SRCH:808"); drumboxOpen(); return true; }, "tr808":() => { eggFound("SRCH:808"); drumboxOpen(0); return true; },
  "synth":() => { synthOpen(); return true; }, "casio":() => { synthOpen(0); return true; },
  "virtualpiano":() => { virtualPianoOpen(); return true; }, "vp":() => { eggFound("SRCH:virtualpiano"); virtualPianoOpen(); return true; },
  "midi":() => { eggFound("SRCH:virtualpiano"); virtualPianoOpen(); return true; }, "piano":() => { eggFound("SRCH:virtualpiano"); virtualPianoOpen(); return true; },
  "arcade":() => { arcadeOpen(); return true; }, "breakout":() => { arcadeOpen(); return true; },
  "pong":() => { arcadeOpen(); return true; }, "atari":() => { arcadeOpen(); return true; },
  "acid":() => { acidOpen(); return true; }, "303":() => { acidOpen(); return true; }, "theremin":() => { acidOpen(1); return true; },
  "simon":() => { simonOpen(); return true; }, "memory":() => { simonOpen(); return true; }, "tones":() => { simonOpen(); return true; },
  "songless":() => { songlessOpen(null, { stage:!document.body?.classList?.contains?.("tc-run") }); return true; }, "dayless":() => { eggFound("SRCH:songless"); songlessOpen(null, { stage:!document.body?.classList?.contains?.("tc-run") }); return true; },
  "daylessbuzzin":() => { eggFound("SRCH:songless"); songlessOpen(null, { stage:!document.body?.classList?.contains?.("tc-run") }); return true; },
  "heardle":() => { eggFound("SRCH:songless"); songlessOpen(null, { stage:!document.body?.classList?.contains?.("tc-run") }); return true; },
  "namethattune":() => { eggFound("SRCH:songless"); songlessOpen(null, { stage:!document.body?.classList?.contains?.("tc-run") }); return true; }, "buzzin":() => { eggFound("SRCH:songless"); songlessOpen(null, { stage:!document.body?.classList?.contains?.("tc-run") }); return true; },
  "party":() => { eggFound("SRCH:songless"); songlessOpen(null, { stage:!document.body?.classList?.contains?.("tc-run") }); return true; },
  "trivia":() => { triviaOpen({ stage:!document.body?.classList?.contains?.("tc-run") }); return true; }, "daytrivia":() => { eggFound("SRCH:trivia"); triviaOpen({ stage:!document.body?.classList?.contains?.("tc-run") }); return true; },
  "daytriviashowdown":() => { eggFound("SRCH:trivia"); triviaOpen({ stage:!document.body?.classList?.contains?.("tc-run") }); return true; },
  "quiz":() => { eggFound("SRCH:trivia"); triviaOpen({ stage:!document.body?.classList?.contains?.("tc-run") }); return true; }, "dayquiz":() => { eggFound("SRCH:trivia"); triviaOpen({ stage:!document.body?.classList?.contains?.("tc-run") }); return true; },
  "jeopardy":() => { jeopardyOpen("classic", { fresh:true, stage:!document.body?.classList?.contains?.("tc-run") }); return true; }, "daypardy":() => { eggFound("SRCH:jeopardy"); jeopardyOpen("classic", { fresh:true, stage:!document.body?.classList?.contains?.("tc-run") }); return true; },
  "daypardypartyboard":() => { eggFound("SRCH:jeopardy"); jeopardyOpen("classic", { fresh:true, stage:!document.body?.classList?.contains?.("tc-run") }); return true; },
  "daypardyboard":() => { eggFound("SRCH:jeopardy"); jeopardyOpen("classic", { fresh:true, stage:!document.body?.classList?.contains?.("tc-run") }); return true; },
  "board":() => { eggFound("SRCH:jeopardy"); jeopardyOpen("classic", { fresh:true, stage:!document.body?.classList?.contains?.("tc-run") }); return true; },
  "alex":() => { eggFound("SRCH:jeopardy"); jeopardyOpen("classic", { fresh:true, stage:!document.body?.classList?.contains?.("tc-run") }); return true; },
  "deepcuts":() => { jeopardyOpen("deep", { stage:!document.body?.classList?.contains?.("tc-run") }); return true; }, "hackerjeopardy":() => { eggFound("SRCH:jeopardy"); jeopardyOpen("deep", { stage:!document.body?.classList?.contains?.("tc-run") }); return true; },
  "hackerdaypardy":() => { eggFound("SRCH:jeopardy"); jeopardyOpen("deep", { stage:!document.body?.classList?.contains?.("tc-run") }); return true; },
  "popjeopardy":() => { jeopardyOpen("culture", { stage:!document.body?.classList?.contains?.("tc-run") }); return true; }, "cinemajeopardy":() => { eggFound("SRCH:jeopardy"); jeopardyOpen("culture", { stage:!document.body?.classList?.contains?.("tc-run") }); return true; },
  "popdaypardy":() => { eggFound("SRCH:jeopardy"); jeopardyOpen("culture", { stage:!document.body?.classList?.contains?.("tc-run") }); return true; },
  "cinemadaypardy":() => { eggFound("SRCH:jeopardy"); jeopardyOpen("culture", { stage:!document.body?.classList?.contains?.("tc-run") }); return true; },
  "snake":() => { snakeOpen(); return true; }, "nibbles":() => { eggFound("SRCH:snake"); snakeOpen(); return true; },
  "metronome":() => { metronomeOpen(); return true; }, "bpm":() => { eggFound("SRCH:metronome"); metronomeOpen(); return true; },
  "weird":() => { weirdLabOpen(0); return true; }, "polyglot":() => { eggFound("SRCH:weird"); weirdLabOpen(0); return true; },
  "quine":() => { eggFound("SRCH:weird"); weirdLabOpen(1); return true; }, "brainfuck":() => { eggFound("SRCH:weird"); weirdLabOpen(2); return true; },
  "bytebeat":() => { eggFound("SRCH:weird"); weirdLabOpen(3); return true; }, "weirdlab":() => { eggFound("SRCH:weird"); weirdLabOpen(0); return true; },
  "rule110":() => { eggFound("SRCH:weird"); weirdLabOpen(5); return true; }, "ca":() => { eggFound("SRCH:weird"); weirdLabOpen(5); return true; },
  "theglow":() => { glowToggle(); return true; }, "bruceleroy":() => { eggFound("SRCH:theglow"); glowToggle(); return true; },
  "shonuff":() => { eggFound("SRCH:theglow"); glowToggle(); return true; },
  "blackbox":() => { blackBox(); return true; }, "mutebox":() => { eggFound("SRCH:blackbox"); blackBox(); return true; },
  "phreak":() => { phreakArchive(0); return true; }, "bell":() => { eggFound("SRCH:phreak"); phreakArchive(1); return true; },
  "phreakarchive":() => { eggFound("SRCH:phreak"); phreakArchive(0); return true; }, "tonelab":() => { eggFound("SRCH:phreak"); phreakArchive(1); return true; },
  "switchboard":() => { eggFound("SRCH:phreak"); phreakArchive(3); return true; },
  "mugen":() => { if(typeof mugenStudioOpen === "function"){ eggFound("SRCH:mugen"); mugenStudioOpen(); return true; } return false; },
  "mugenstage":() => { if(typeof mugenStudioOpen === "function"){ eggFound("SRCH:mugen"); mugenStudioOpen(); return true; } return false; },
  "demo":() => { if(typeof demoRideStart === "function"){ demoRideStart(); return true; } return false; },
  "ride":() => { if(typeof demoRideStart === "function"){ eggFound("SRCH:demo"); demoRideStart(); return true; } return false; },
  "showcase":() => { if(typeof demoRideStart === "function"){ eggFound("SRCH:demo"); demoRideStart(); return true; } return false; },
  "whoseline":() => { if(typeof whoselineOpen === "function"){ whoselineOpen("hoedown", { stage:!document.body?.classList?.contains?.("tc-run") }); return true; } return false; },
  "daysline":() => { if(typeof whoselineOpen === "function"){ eggFound("SRCH:whoseline"); whoselineOpen("hoedown", { stage:!document.body?.classList?.contains?.("tc-run") }); return true; } return false; },
  "dayslinehoedown":() => { if(typeof whoselineOpen === "function"){ eggFound("SRCH:whoseline"); whoselineOpen("hoedown", { stage:!document.body?.classList?.contains?.("tc-run") }); return true; } return false; },
  "itsdaysline":() => { if(typeof whoselineOpen === "function"){ eggFound("SRCH:whoseline"); whoselineOpen("hoedown", { stage:!document.body?.classList?.contains?.("tc-run") }); return true; } return false; },
  "itsdayslineanyway":() => { if(typeof whoselineOpen === "function"){ eggFound("SRCH:whoseline"); whoselineOpen("hoedown", { stage:!document.body?.classList?.contains?.("tc-run") }); return true; } return false; },
  "hoedown":() => { if(typeof whoselineOpen === "function"){ eggFound("SRCH:whoseline"); whoselineOpen("hoedown", { stage:!document.body?.classList?.contains?.("tc-run") }); return true; } return false; },
  "improv":() => { if(typeof whoselineOpen === "function"){ eggFound("SRCH:whoseline"); whoselineOpen("hat", { stage:!document.body?.classList?.contains?.("tc-run") }); return true; } return false; },
  "scrapbook":() => { if(typeof photoStudioOpen === "function"){ photoStudioOpen(); return true; } return false; },
  "scrapbookstudio":() => { if(typeof photoStudioOpen === "function"){ photoStudioOpen(); return true; } return false; },
  "photos":() => { if(typeof photoStudioOpen === "function"){ photoStudioOpen(); return true; } return false; },
  "songkit":() => { if(typeof songKitOpen === "function"){ songKitOpen(typeof S === "object" ? S.track?.uri : ""); return true; } return false; },
  "daykit":() => { if(typeof songKitOpen === "function"){ songKitOpen(typeof S === "object" ? S.track?.uri : ""); return true; } return false; },
  "dayprep":() => { if(typeof photoPrepOpen === "function"){ photoPrepOpen(); return true; } return false; },
  "convertmedia":() => { if(typeof photoPrepOpen === "function"){ photoPrepOpen(); return true; } return false; },
  "jcard":() => { if((typeof hasMod !== "function" || hasMod("milkdrop")) && typeof photoDownloadPoster === "function"){ photoDownloadPoster({ format:"jcard" }); return true; } return false; },
  "poster":() => { if((typeof hasMod !== "function" || hasMod("milkdrop")) && typeof photoDownloadPoster === "function"){ photoDownloadPoster(); return true; } return false; },
  "surf":() => { if((typeof hasMod !== "function" || hasMod("milkdrop")) && typeof vizSurfSet === "function"){ vizSurfSet(!(typeof vizSurf === "object" && vizSurf?.on), { immediate:!(typeof vizSurf === "object" && vizSurf?.on) }); return true; } return false; },
  "channelsurf":() => { if((typeof hasMod !== "function" || hasMod("milkdrop")) && typeof vizSurfSet === "function"){ vizSurfSet(!(typeof vizSurf === "object" && vizSurf?.on), { immediate:!(typeof vizSurf === "object" && vizSurf?.on) }); return true; } return false; },
  "daygroove":() => { if(typeof dayGrooveOpen === "function"){ dayGrooveOpen("jam"); return true; } return false; },
  "groovebox":() => { if(typeof dayGrooveOpen === "function"){ dayGrooveOpen("jam"); return true; } return false; },
  "dayfight":() => { if(typeof mugenFightEnter === "function"){ mugenFightEnter(); return true; } return false; },
  "dayband":() => { if(typeof setDayBand === "function"){ setDayBand(true); return true; } return false; },
  "dayline":() => { if(typeof singSwitchboardOpen === "function"){ singSwitchboardOpen(); return true; } return false; },
  "quickchart":() => { if(typeof singChartBuilderOpen === "function"){ singChartBuilderOpen(); return true; } return false; },
  "daycut":() => { if(typeof daycutOpen === "function"){ daycutOpen({ stage:!document.body?.classList?.contains?.("tc-run") }); return true; } return false; },
  "saveone":() => { if(typeof daycutOpen === "function"){ eggFound("SRCH:daycut"); daycutOpen({ stage:!document.body?.classList?.contains?.("tc-run") }); return true; } return false; },
  "saveonetrack":() => { if(typeof daycutOpen === "function"){ eggFound("SRCH:daycut"); daycutOpen({ stage:!document.body?.classList?.contains?.("tc-run") }); return true; } return false; },
  "deathmatch":() => { if(typeof daycutOpen === "function"){ eggFound("SRCH:daycut"); daycutOpen({ stage:!document.body?.classList?.contains?.("tc-run") }); return true; } return false; },
  "eliminate":() => { if(typeof daycutOpen === "function"){ eggFound("SRCH:daycut"); daycutOpen({ stage:!document.body?.classList?.contains?.("tc-run") }); return true; } return false; },
  "couchdaypardy":() => { if(typeof jeopardyOpen === "function"){ eggFound("SRCH:jeopardy"); jeopardyOpen("classic", { fresh:true, couch:true, stage:!document.body?.classList?.contains?.("tc-run") }); return true; } return false; },
  "artistguess":() => { if(typeof songlessOpen === "function"){ eggFound("SRCH:songless"); songlessOpen("artist", { stage:!document.body?.classList?.contains?.("tc-run") }); return true; } return false; } };
const EGG_WORD_ALIASES = new Set(["bekindrewind", "joshua", "textfiles", "cracktro", "uvb76", "poacher", "conet", "909", "drumbox", "tr808", "piano", "casio", "vp", "midi", "breakout", "pong", "atari", "303", "theremin", "memory", "tones", "dayless", "daylessbuzzin", "heardle", "namethattune", "buzzin", "party", "daytrivia", "daytriviashowdown", "quiz", "dayquiz", "daypardy", "daypardypartyboard", "daypardyboard", "board", "alex", "deepcuts", "hackerjeopardy", "hackerdaypardy", "popjeopardy", "cinemajeopardy", "popdaypardy", "cinemadaypardy", "nibbles", "bpm", "polyglot", "quine", "brainfuck", "bytebeat", "weirdlab", "rule110", "ca", "bruceleroy", "shonuff", "mutebox", "bell", "phreakarchive", "tonelab", "switchboard", "mugenstage", "ride", "showcase", "daysline", "dayslinehoedown", "itsdaysline", "itsdayslineanyway", "hoedown", "improv", "scrapbookstudio", "photos", "channelsurf", "groovebox", "songkit", "convertmedia", "daycut", "saveone", "saveonetrack", "deathmatch", "eliminate", "couchdaypardy", "artistguess"]);
const DAY_BRAND_ALIASES = new Set(["daylessbuzzin", "daytriviashowdown", "daypardy", "daypardypartyboard", "daypardyboard", "daysline", "dayslinehoedown", "itsdaysline", "itsdayslineanyway", "daygroove", "dayfight", "daykit", "dayprep", "dayband", "dayline", "quickchart", "daycut", "couchdaypardy"]);
let eggI = 0; const eggYear = y => { const a = EGG_YEARS[y]; return a ? a[eggI++ % a.length] : ""; };
function eggDayLine(d){ const k = (d.getMonth() + 1) + "-" + d.getDate(), line = EGG_DAYS[k]; if(line){ flash(line, true); eggFound("TIME:" + k); } }
setTimeout(() => eggDayLine(new Date()), 6000);
function searchDial(q){
  const s = q.trim(); if(!/^\+?[\d()\s.-]*\d[\dA-Za-z()\s.-]*$/.test(s)) return "";
  const phoneShape = /^(\+?1[\s.-]?)?\(?\d{3}\)?[\s.-][A-Za-z0-9]{3,4}([\s.-][A-Za-z0-9]{4})?$/.test(s) || /^1[\s.-][89]00[\s.-][A-Za-z0-9-]{4,8}$/i.test(s);
  const raw = s.toUpperCase().replace(/[^A-Z0-9]/g, ""), hasLet = /[A-Z]/.test(raw);
  if(hasLet && !phoneShape) return "";
  const d = [...raw].map(c => /\d/.test(c) ? c : PADK(c)).join("");
  if(d.length < 7 || d.length > 11) return "";
  const hit = SONG_NUMS[d] || BOOMER[d] || BEIGE_ANS[d] || (d.length === 10 && BOOMER["1" + d] ? "1" + d : "");
  if(hit) return typeof hit === "string" ? hit : d;
  return phoneShape && !hasLet ? d : "";
}
function phreak(q){ const k0 = q.toLowerCase().replace(/[\s-]+/g, ""), kPunct = q.toLowerCase().replace(/[\s\-!?'.,\u2019]+/g, ""); const k = Object.hasOwn(EGG_WORDS, k0) ? k0 : (DAY_BRAND_ALIASES.has(kPunct) && Object.hasOwn(EGG_WORDS, kPunct) ? kPunct : k0); if(Object.hasOwn(EGG_WORDS, k)){ eggFound(wordKey(k)); return !!EGG_WORDS[k](); }
  if(k === "2600"){ eggFound("SRCH:2600"); phTone([2600], 0, 1.1); flash("2600 Hz · the trunk is yours · search bluebox", true); return false; }   /* the search still runs */
  if(k === "bluebox"){ eggFound("SRCH:bluebox"); blueBox(); return true; } if(k === "redbox"){ eggFound("SRCH:redbox"); redBox(); return true; } if(k === "silverbox"){ eggFound("SRCH:silverbox"); silverBox(); return true; } if(k === "greenbox"){ eggFound("SRCH:greenbox"); greenBox(); return true; } if(k === "beigebox" && themeName === "beige"){ eggFound("SRCH:beigebox"); beigeBox(); return true; } if(k === "evandoorbell" || k === "phonetrips" || k === "explodingthephone"){ eggFound("SRCH:evandoorbell"); tapes(); return true; }
  const dn = searchDial(q); if(dn){ beigeBox(dn); return true; } return false; }
/* ================= cheats & secrets =================
   A GameFAQs-style text file, written fresh each time it is opened from the egg tables above, so every new row in
   SONG_NUMS, CODE_SONGS, TRUNKS, YEAR_SONGS, EGG_YEARS, EGG_DAYS, DAY_SONGS, EGG_WORDS or BEIGE_ANS shows up by itself.
   An egg that lives in code instead of a table gets one line in EGG_DOC (rule for every new egg: a table row or an
   EGG_DOC row, plus an eggFound(key) call where it fires). An unlock phrase (the page holds just its SHA-256) shows it all;
   anyone else sees what this browser has found, once the phones have told them about it. Nothing here is sent anywhere. */
const CHEAT_HASH = "3a0e14026c6b1d6b4cae899e451e9ebcbd9646c44a956440f2227b2212447be6"; /* SHA-256 of "2600" */
const EGG_DOC = [
  ["SRCH", "2600", "A 2600 Hz whistle; the search still runs. Points you at bluebox.", "", "a frequency, typed in as a number"],
  ["BLUE", "map", "After the first area code is dialled, a MAP button on the blue box: every code dialled so far, lit; click them in order for a road trip and DIAL ROUTE queues their songs. Zoom in for the zips.", "BLUE:map", "the box remembers where you have called"],
  ["BLUE", "boomer", "The old services from the beige box answer here too, long distance (all but Moviefone): KP, the number, ST.", "", "the old numbers reach long distance as well"],
  ["BLUE", "songnum", "Any song number from the beige box rings through here too: KP, the number, ST. A leading 1 or an area code is fine.", "", "the numbers from the songs work long distance"],
  ["SRCH", "hacktheplanet", "Opens with Halcyon and On and On - Orbital or Voodoo People - The Prodigy, then rolls into the Hackers (1995) playlist; launches full screen through the Gibson with a 0day dancing anime chibi and Gibson2Shell advisories. Same word again or X logs out.", "", "what they shouted in 1995, all one word"],
  ["SRCH", "bluebox", "Opens the Little Blue Box.", "", "a box, named for its colour"], ["SRCH", "redbox", "Opens the Red Box.", "", "another box, another colour"],
  ["SRCH", "silverbox", "Opens the Silver Box (AUTOVON 1633 Hz A-D): preempts with military priority songs (A: 99 Luftballons, B: Danger Zone, C: For Whom The Bell Tolls, D: War), or punch an area code + A to hijack that city's trunk.", "", "a metallic box with four extra keys"],
  ["SRCH", "greenbox", "Opens the Green Box (operator coin control): Coin Return wipes your unpaid 1-900 bill or hits a 3x payphone jackpot (Money), Coin Collect takes the hopper (Take The Money And Run), Ringback rings a street booth (Call Me).", "", "the colour of money, spoken back to a payphone"],
  ["SRCH", "wargames / joshua", "Opens the 1983 WOPR NORAD terminal: 300-baud acoustic coupler, Sunnyvale war-dialer (finds live phone leads), Global Thermonuclear War vector map & Tic-Tac-Toe stalemate, and Chess.", "SRCH:wargames", "shall we play a game?"],
  ["SRCH", "bbs / textfiles", "Dials into The Phreak's Lounge (1992 ANSI BBS): 10 original 80-col phreak textfiles, Bell Tone Ear-Test door game, 4-node Who's Online + DAYAMP.NFO, and live retro CRT color schemes.", "SRCH:bbs", "a 2400-baud dial-up board full of .txt files"],
  ["SRCH", "keygen / cracktro", "Opens the 1999 Team Gibson2Shell cracktro keygen: animated copper raster bars, rainbow sine scroller, procedural 4-channel Web Audio chiptune loop, serial generator, and .NFO.", "SRCH:keygen", "a 1999 chiptune serial generator"],
  ["SRCH", "numbers / uvb76 / poacher", "Tunes a shortwave numbers station receiver (4625 kHz UVB-76 Buzzer, 6485 kHz Lincolnshire Poacher, 5310 kHz Swedish Rhapsody) with Web Audio static, cipher log, and lead intercepts.", "SRCH:numbers", "a shortwave radio voice reading five-digit groups"],
  ["SRCH", "808 / 909 / drumbox", "Opens a playable 4-track 16-step TR-808 pocket drum machine (Planet Rock, Acid House, Miami Bass, Boom Bap) wired live into MilkDrop and Step Stream.", "SRCH:808", "a classic 1980 drum machine, by model number"],
  ["SRCH", "synth / casio", "Opens a playable VL-100 pocket poly-synth keyboard with 4 analog waveforms, octave selector, and 3 demo riffs wired live into synthBus.", "SRCH:synth", "a miniature programmable synthesizer"],
  ["SRCH", "virtualpiano / piano / midi", "Opens the 88-key VirtualPiano Studio with official QWERTY layout, sheet player, binary .mid playback, Audio-to-MIDI cover generator, Practice mode, and full-screen Stage over MilkDrop.", "SRCH:virtualpiano", "eighty-eight keys and falling MIDI notes over the stage"],
  ["SRCH", "arcade / breakout", "Launches a 1978 neon brick-breaker arcade cabinet with WebAudio chimes and persistent high score (ra_arcadebest).", "SRCH:arcade", "break the wall one neon brick at a time"],
  ["SRCH", "acid / 303 / theremin", "Opens a playable TB-303 resonant XY squelch pad and 16-step acid bassline sequencer wired into synthBus.", "SRCH:acid", "a silver bassline filter box from 1981"],
  ["SRCH", "simon / tones", "Launches a 1978 neon four-tone memory challenge (mouse or keys 1-4) with strict mode and persistent high score (ra_simonbest).", "SRCH:simon", "repeat the four glowing tones before the pattern breaks"],
  ["SRCH", "dayless / songless / heardle / buzzin", "Launches the Dayless Buzz-In Arena (real Spotify/local audio + 20 synth riffs, 4P couch buzzers, and QR + PIN phone buzzer room).", "SRCH:songless", "guess the song from 0.5s up to 12s, solo or with phones"],
  ["SRCH", "daytrivia / trivia / quiz", "Opens the 40-Question DayTrivia Showdown (including live WebAudio Ear Test rounds and QR + PIN phone multiplayer).", "SRCH:trivia", "forty music, synth, and phreak questions with live ear tests"],
  ["SRCH", "daypardy / jeopardy / popjeopardy / deepcuts", "Opens the full 6x5 Daypardy! Party Board across Classic Music, Tech & Phreaking Deep Cuts (Decode-the-Tone Day Doubles + Post-Mortem Finals), TV/Film/Books, or 18-Category Mix.", "SRCH:jeopardy", "what is a multi-board quiz where the solver picks next?"],
  ["SRCH", "daysline / whoseline / hoedown / improv", "Launches It's Day's Line Anyway! hosted by DayCarey: authentic country Piano Hoedown (1-bar intro pickup, 4-line AABB teleprompter, 2-bar turnaround vamp, Repeat-Last-Line Finale, 37-key deck & 3 play styles), Scenes From a Hat + #party= Phone Hat Suggestions, Weird Newscasters (headline prompter & secret peek), Questions Only (on-stage tag-outs), Party Quirks (secret peek & doorbell flow), and shared Studio Soundboard FX.", "SRCH:whoseline", "everything is made up and the points do not matter"],
  ["SRCH", "daycut / saveone / deathmatch", "Launches DayCut! Save-One-Track elimination arena (Couch Consensus Cut, Pass the Axe, Secret Phone Vote + tie runoff, Act 2 1v1 Deathmatch, Taste DNA, 16:9/9:16 Posters & Cassette J-Cards).", "SRCH:daycut", "audition eight or ten tracks and cut down to one champion"],
  ["SRCH", "snake / nibbles", "Launches Neon Snake 1979 with Arrow/WASD + touch D-pad controls, synthBus chimes, and persistent high score (ra_snakebest).", "SRCH:snake", "classic 1979 neon snake cabinet"],
  ["SRCH", "metronome / bpm", "Opens the Tap BPM Metronome (Spacebar or Tap button tempo averaging, 4/4 / 3/4 / 6/8 / 2/4 time signatures, accented synthBus click).", "SRCH:metronome", "tap spacebar to lock a song's tempo"],
  ["SRCH", "theglow / bruceleroy / shonuff", "Ignites The Glow bass-reactive golden ki ember canvas and 80s golden brass fanfare on demand (also activates automatically whenever The Glow plays).", "SRCH:theglow", "who is the master of Harlem?"],
  ["SRCH", "blackbox / mutebox", "Opens the Black Box & 1972 Ramparts Mute Box DC Loop Voltage Simulator (48V idle, 9V billed, 36V clamped) with live waveform scope.", "SRCH:blackbox", "a resistor and capacitor across the handset pair"],
  ["SRCH", "phreak / bell / tonelab", "Opens the Bell System Phreak Archive & Tone Lab: all 6 boxes, 14 live Bell signals with oscilloscope, 1876-2006 timeline, and 5-tier switching pyramid.", "SRCH:phreak", "every Bell System tone, timeline milestone, and box in one lab"],
  ["SRCH", "weird / polyglot / quine / brainfuck / bytebeat", "Opens the Weird Machines Lab: real .mid+.lrc / .sm+.lrc / GIF89a+.lrc / WAV+.lrc polyglots, self-playing JS audio-quine, bounded Brainfuck VM, safe Bytebeat synth, ROP stepper, and Rule 110 CA.", "SRCH:weird", "a file that speaks two parsers at once, or a program that prints itself"],
  ["SRCH", "mugen / mugenstage", "Opens the M.U.G.E.N. Stage Studio with original procedural SFF v2.010 demo stages, .zip/folder importer, live camera sway/pan controls, and stage layer inspector.", "SRCH:mugen", "a retro 2D fighting-game stage engine behind the windows"],
  ["SRCH", "scrapbook / photos", "Opens Photos & Scrapbook Studio with live sample preview, animated GIF & short looping video clips, Polaroid/Pinboard/Filmstrip vibes, Live MilkDrop backdrop, retro sticker stamps, local PNG Poster & Cassette J-Card export, DayPrep converter, Phone QR Drop, and on-screen drag arrange mode.", "", "frame photos, GIFs & clips over Live MilkDrop or retro boards"],
  ["SRCH", "daykit / songkit", "Opens DayKit · Song Kit to link StepMania (.sm/.ssc), UltraStar (.txt), online chart links, Scrapbook memories, Liner Notes, and visuals presets per track.", "", "link charts, lyrics, visuals & scrapbook memories to any song"],
  ["SRCH", "dayprep / convertmedia", "Opens DayPrep · Scrapbook Media Converter to resize or convert incompatible photos & clips into Scrapbook-ready WebP/JPEG/GIF/WebM or generate safe ffmpeg commands.", "", "convert incompatible or oversized media for Scrapbook"],
  ["SRCH", "jcard", "Exports a 3-panel Cassette J-Card PNG (1600x1040) with tracklist, StepMania/UltraStar/Memory badges, Liner Notes, and Scrapbook cover.", "", "print or save a fold-out cassette J-card insert"],
  ["SRCH", "surf / channelsurf", "Toggles Visuals Hub Channel Surf Auto-Mix across MilkDrop, M.U.G.E.N. Stages, Scrapbook Photos, and 3D Gibson on a 30s/60s/2m/5m or per-song schedule.", "", "automatically channel-surf your visual sources"],
  ["SRCH", "poster", "Exports the current Scrapbook view into a crisp local Canvas 2D PNG Poster (1600x900 landscape or 1080x1920 story) right in your browser.", "", "save your scrapbook collage as a local PNG poster"],
  ["SRCH", "daygroove / groovebox", "Opens DayGroove! Studio with playable 808 drums, TB-303 acid bassline, poly synth, and stage visuals.", "", "a live groovebox studio built inside DayAmp"],
  ["SRCH", "dayfight", "Launches DayFight! Rhythm-Fighter on the active or demo M.U.G.E.N. stage.", "", "a beat-reactive retro fighting mini-game"],
  ["SRCH", "dayband", "Launches DayBand Co-op split stage combining Sing Stage (top 38%) and DayMania arrows (bottom 62%) with shared 2X Encore Drive.", "", "co-op Sing and DayMania together on one stage"],
  ["SRCH", "dayline", "Opens the Retro DayLine Switchboard for Tailscale Funnel, Twitch !callin approvals, DTMF voting/hype, and Asterisk trunk monitoring.", "", "open the retro DayLine Switchboard"],
  ["SRCH", "quickchart", "Opens Quick Chart Builder to auto-extract a local UltraStar .txt chart from track audio or passive Follow Tab Audio + LRCLIB synced lyrics.", "", "auto-build an UltraStar karaoke chart from audio"],
  ["SRCH", "demo / ride / showcase", "Launches the 12-act Peel Back the Layers showcase ride: classic 1998 stack, Chrome .wsz skin, MilkDrop Trans Pride Aurora, M.U.G.E.N. Stage Studio, Photos & Scrapbook Studio, mid-demo 2600 Hz Blue Box hijack, Hackers .wsz + Overdrive, 4P Stage Sing, Piano Hoedown, Piano Stage, Rule 110 CA, and Grand Finale.", "SRCH:demo", "a progressive 12-act guided showcase tour"],
  ["STEP", "virtualpiano:2600", "Playing the 2600.mid phreak carrier demo inside VirtualPiano Studio.", "MIDI:2600", "play the 2600.mid demo inside VirtualPiano"],
  ["STEP", "virtualpiano:encounters", "Playing the 5-note Close Encounters Devils Tower motif (G, A, F, F octave down, C) on VirtualPiano keys.", "PIANO:encounters", "five iconic sci-fi notes on VirtualPiano"],
  ["SRCH", "konami code", "Press Up Up Down Down Left Right Left Right B A anywhere outside a text field for a 1-Up chime, 30 lives, and an unfound lead.", "SRCH:konami", "ten classic controller inputs for thirty lives"],
  ["SRCH", "beigebox", "Opens the Beige Box, on the Beige Box theme only.", "", "the plainest box, on the plainest theme"],
  ["SRCH", "evan doorbell / phone trips / exploding the phone", "Evan Doorbell's tapes and the book.", "SRCH:evandoorbell", "the man who taped the phone network, or his tapes"],
  ["SRCH", "gamefaqs", "This file. Revealed by 0, 411, 131, 141, dialling 5 numbers, or once you have found at least one secret.", "", "the name of this file"],
  ["BEIGE", "Beige Box theme", "Two alligator clips bottom-left of the player open the handset. Title flash: MIND THE CLIPS.", "BEIGE:clips", "one theme hides something in a corner of the player"],
  ["BEIGE", "clip on", "8% of the time a lineman is already on the pair: Wichita Lineman - Glen Campbell.", "BEIGE:lineman", "now and then the line is already in use when you clip on"],
  ["BEIGE", "any song number", "6% of the time: wrong number, another number's song plays instead.", "BEIGE:wrongnumber", "dial enough famous numbers and one goes astray"],
  ["BEIGE", "a call that rings out", "Hanging on the Telephone - Blondie.", "BEIGE:rungout", "let a call ring until it gives up"],
  ["BEIGE", "three dead calls running", "Busy or a click three times in a row: 611 rings you back by itself.", "BEIGE:repair", "a run of bad luck on the line"],
  ["SRCH", "columbia house", "12 songs from the tuner's year, one per album, a penny on the red box bill (or call 1-800-258-2473). Again: the bill.", "SRCH:columbiahouse", "a record club, a dozen for a penny"],
["SRCH", "clapper", "Two minutes of clap on / clap off: two quick taps of any key pause or play.", "SRCH:clapper", "a lamp switch you clap at"],
["SRCH", "blockbuster / be kind rewind", "A rewind sound, the song back to 0:00, the late fee waived.", "SRCH:blockbuster", "the sticker on a rented tape"],
["SRCH", "napster", "A 56k download bar of the song, a complaint, then a Metallica song.", "SRCH:napster", "the first big file-sharing app"],
["SRCH", "limewire", "Another song from the list under a junk filename until the next track.", "SRCH:limewire", "a file-sharing app with a green logo"],
["SRCH", "mtv", "Video Killed the Radio Star - Buggles with MilkDrop on for that song. Also the tuner on 1981.", "SRCH:mtv", "a channel that played music"],
["BLUE", "505, a second time", "505 - Arctic Monkeys instead (every other call).", "BLUE:505-again", "the same code, once more"],
["BLUE", "313, a third time", "Calls run techno, the second sound, then Lose Yourself - Eminem.", "BLUE:313-again", "keep calling the same city"],
["BLUE", "415, a second time", "415 Reasons - Cold World Hustlers (every other call).", "BLUE:415-again", "the Bay, called twice"],
["TUNE", "1979, a second time", "Rapper's Delight - The Sugarhill Gang instead (every other tune).", "TUNE:1979-again", "the same year, tuned once more"],
["TUNE", "1985, a second time", "1985 - Bowling For Soup instead of Huey Lewis (every other tune).", "TUNE:1985-again", "the same year, tuned once more"],
["TUNE", "1995, a second time", "Shook Ones, Pt. II - Mobb Deep (every other tune).", "TUNE:1995-again", "a mid-90s year, tuned twice"],
["RED", "exactly $5.00", "I'm Gonna Be (500 Miles) - The Proclaimers.", "RED:500c", "a long way, paid in quarters"],
["RED", "exactly $4.00", "400 Degreez - Juvenile.", "RED:400c", "a hot total"],
["RED", "exactly $8.00", "8 Figures - Maxo Kream.", "RED:800c", "a figure in the coin box"],
["RED", "exactly 65 cents", "Black 64 - C-Bo (64 cannot be paid in nickels).", "RED:65c", "a car's model year, nearly"],
["STEP", "first full combo", "The Glow - Willie Hutch next (once per browser). Whenever it plays, the screen glows gold.", "STEP:glow", "a whole song without a break"],
["BEIGE", "Moviefone, spelled", "Three letters that spell a movie on the list: its theme.", "BEIGE:mf-spell", "spell it on the keypad"],
["BEIGE", "Moviefone, 10%", "It names the movie you spelled and plays another one's theme.", "BEIGE:mf-wrong", "the movie line gets it wrong on purpose"],
["BEIGE", "psychic line, 15%", "It reads your Spotify queue and names the next song.", "BEIGE:psychic-right", "now and then the psychic is right"],
["BEIGE", "any other 7+ digits", "Busy signal and a lore line.", "BEIGE:busy", "any seven digits at all"],
  ["BLUE", "how to dial", "Press 2600 first (seize the trunk), then KP, the number, ST.", "BLUE:dial", "get a call through on this box"],
  ["BLUE", "KP year ST", "Puts the Chrono Tuner on that year.", "BLUE:year", "a call can reach a year as well as a place"],
  ["BLUE", "604", "Vancouver: points at 2111.", "", "an area code across the border"], ["BLUE", "2111", "The phreaks' conference line.", "", "a number the phreaks met on"], ["BLUE", "121", "Inward operator.", "", "an operator's own number"],
  ["BLUE", "101", "Toll Testboard: the central-office transmission technicians.", "", "a three-digit Bell operator code for the tech desk"],
  ["BLUE", "131", "Long-Distance Directory Assistance operator.", "", "an operator code for information"],
  ["BLUE", "141", "Rate and Route Operator: the routing-binder desk phreaks loved calling.", "", "an operator code that knew every route"],
  ["BLUE", "181", "Toll Station / Coin Refund Operator.", "", "an operator code for payphones"],
  ["BLUE", "11511", "Bell System Conference Operator.", "", "a five-digit 1960 BSTJ operator code"],
  ["BLUE", "1004", "Bell 1004 Hz Milliwatt Test Line (0 dBm calibration tone).", "", "a four-digit calibration frequency"],
  ["BLUE", "1002", "Quiet Termination: a dead-silent 600-ohm balanced central-office line.", "", "a test line with nothing on it"],
  ["BLUE", "1008", "Bell 3-tone transmission sweep (404 / 1004 / 2804 Hz).", "", "a test line that sweeps three frequencies"],
  ["BLUE", "105", "Central-office loop-around test pair (105 / 106).", "", "a pair of test numbers that met in the middle"],
  ["BLUE", "ccitt5", "CCITT No. 5 international gateway seize (2400 + 2600 Hz).", "BLUE:ccitt5", "two frequencies to cross an ocean"],
  ["BLUE", "C11", "CCITT No. 5 Code 11 International Inward Operator (700+1700 Hz).", "BLUE:C11", "an international operator code on CCITT #5"],
  ["BLUE", "C12", "CCITT No. 5 Code 12 International Delay Operator (900+1700 Hz).", "BLUE:C12", "a transoceanic delay operator code on CCITT #5"],
  ["BLUE", "33", "France: 440 Hz French ringback cadence over the Paris CCITT #5 gateway.", "", "a two-digit country code across the English Channel"],
  ["BLUE", "49", "Germany: Frankfurt overseas tandem with 425 Hz European ringback.", "", "a two-digit central European country code"],
  ["BLUE", "46", "Sweden: Stockholm CCITT #5 gateway (425 Hz Nordic ringback).", "", "a two-digit Scandinavian country code"],
  ["BLUE", "31", "Netherlands: Amsterdam international gateway.", "", "a two-digit Low Countries trunk code"],
  ["BLUE", "52", "Mexico: Mexico City cross-border international tandem.", "", "a two-digit southern neighbor country code"],
  ["BLUE", "44", "United Kingdom: British double-ringback, Greenwich time pips, London Calling - The Clash.", "", "a two-digit country code across the Atlantic"],
  ["BLUE", "81", "Japan: Japanese ringback, Telephone Number - Junko Ohashi.", "", "a two-digit country code across the Pacific"],
  ["BLUE", "61", "Australia: Australian double-ringback, Down Under - Men At Work.", "", "a two-digit country code in the southern hemisphere"],
  ["BLUE", "218", "Wawina, Minnesota: the last 2600 trunk, 2006.", "", "an area code where the old trunks held out longest"],
  ["BLUE", "973 (1 in 4)", "Holsten's: Journey from its last minute, the door bell, then a cut to black and silence for 10 s; your music comes back where it was. A click ends it early.", "BLUE:holstens", "one area code sometimes ends the night at a diner"],
  ["BLUE", "any code from the song", "Its own line plus a nod. One with no song still connects with its city and counts toward Area Codes; any other call breaks the run, a repeat does not.", "BLUE:luda", "some area codes belong to one song"], ["BLUE", "39", "Italy: Wozniak and the Vatican.", "", "a country code, two digits"],
  ["RED", "5, 10, 25 cents", "Coin tones and a running total.", "RED:coins", "put money in"], ["RED", "exactly 40 cents", "Sylvia's Mother - Dr. Hook.", "RED:40c", "the operator wants a very particular amount"],
  ["RED", "exactly 15 cents", "Dolla Out of 15 Cents - RBL Posse.", "RED:15c", "less than a call costs, and a Bay Area start"],
  ["TIME", "3:34 or 3:35, am or pm", "Queues 25 or 6 to 4 - Chicago.", "TIME:clock", "a time of day that is a song title"], ["TIME", "Friday the 13th", "Queues Superstition - Stevie Wonder.", "TIME:f13", "an unlucky day"],
  ["TIME", "any Friday", "Queues Friday I'm in Love - The Cure.", "TIME:fri", "the end of the working week"],
  ["TIME", "how they arrive", "Added after the song that is playing, once a day each, only while something plays.", "TIME:arrive", "keep music playing on the right day"],
  ["TUNE", "88mph (search)", "Jumps the tuner 30 years back (or forward).", "TUNE:88mph", "a speed, typed into the search box"] ];
const CHEAT_SECS = [["SRCH", "Search box codes"], ["BEIGE", "Beige Box (the handset)"], ["BLUE", "Little Blue Box"], ["RED", "Red Box"], ["TUNE", "Chrono Tuner years"], ["TIME", "Days and times"], ["STEP", "Steps"]];
/* Every sheet row has one key, TAG:trigger (BEIGE:8675309, BLUE:410, TUNE:1985), or an EGG_DOC row's 4th field. A key
   counts as found the first time its egg fires (eggFound, in the egg's own code path); keys the sheet does not list are
   ignored. Kept in this browser only (ra_found), never sent anywhere. */
function cheatRows(){ const rows = [], add = (sec, key, k, v, hint) => rows.push({ sec, key, k, v, hint });
  const song = sg => Array.isArray(sg[0]) ? sg.map(song).join(", or if not found ") : sg[0] + " - " + sg[1], pct = (o, all) => Math.round((o.w || 1)/all.reduce((a, x) => a + (x.w || 1), 0)*100) + "%";
  const what = o => o.song ? song(o.song) : o.pl ? "plays " + (o.plName || "a playlist") : o.busy ? "busy signal" : o.noanswer ? "rings out (then Blondie)" : o.click ? "she hangs up" : "the line only";
  const digits = n => (["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"][n.length] || n.length) + "-digit", mask = n => n.length === 7 ? "???-????" : n.length === 10 ? "???-???-????" : "?".repeat(n.length);
  const MONTHS = ["", "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"], md = k => { const [m, d] = k.split("-"); return MONTHS[+m] + " " + d; };
  for(const d of EGG_DOC) add(d[0], d[3] || d[0] + ":" + d[1], d[1], d[2], d[4] || "somewhere in the player");
  for(const w of Object.keys(EGG_WORDS)) if(!EGG_DOC.some(d => d[1].startsWith(w) || d[3] === "SRCH:" + w) && !EGG_WORD_ALIASES.has(w)) add("SRCH", "SRCH:" + w, w, "(no description yet)", "a word for the search box");
  for(const [n, b] of Object.entries(BOOMER)) if(!b.nosheet) add("BEIGE", "BEIGE:" + n, dial11(n), b.name + ": " + b.what, b.hint);
  for(const [n, a] of Object.entries(BEIGE_ANS)) if(!SONG_NUMS[n]) add("BEIGE", "BEIGE:" + n, n, a[0] + ". " + a[1], "a " + digits(n) + " number on the handset");
  for(const [n, outs] of Object.entries(SONG_NUMS)) add("BEIGE", "BEIGE:" + n, n.length === 7 ? n.slice(0, 3) + "-" + n.slice(3) : n.length === 10 ? n.slice(0, 3) + "-" + n.slice(3, 6) + "-" + n.slice(6) : n, outs.map(o => what(o) + (outs.length > 1 ? " (" + pct(o, outs) + ")" : "")).join("; "),
    n.length >= 5 ? "a number from a song, " + mask(n) : n === "0" ? "the shortest call there is" : "a " + digits(n) + " service number");
  for(const [n, c] of Object.entries(CODE_SONGS)) add("BLUE", "BLUE:" + n, n, (c.quiz ? "A quiz first, then " : "") + (c.pl ? "Usually a playlist (" + Math.round((c.pl.w ?? .5)*100) + "% of calls), otherwise " : "") + (c.songs.length ? c.songs.map(song).join(c.rnd ? " or " : ", then ") : "the line only") + (c.alt ? "; every other call goes to the city's own sound" : "") + (c.rnd && !c.pl ? " (random)" : "") + (c.afterGenre ? ", then the " + c.afterGenre + " station from the Noise Atlas" : "") + (c.quiz ? "; rarely the line goes dead" : ""),
    n.length === 3 ? "an area code that answers with a song" : "a number past the end of the dial");
  for(const [n, z] of Object.entries(ZIP_SONGS)) add("BLUE", "BLUE:" + n, n, z.where + ": " + song(z.song) + ". On the area-code map it shows, zoomed in, once its area code is lit too", "five digits for the mail, not the phone");
  for(const [n, t] of Object.entries(TRUNKS)) if(!CODE_SONGS[n]) add("BLUE", "BLUE:" + n, n, t[0] + ": plays " + t.slice(1).join(" / ") + " from the Noise Atlas" + (TRUNK_ALT[n] ? "; every other call " + TRUNK_ALT[n].g.join(" / ") : ""), "an area code where a sound was born");
  add("BLUE", "BLUE:city", "every other area code", "All " + AREA.size + " in service (US, Canada, the Caribbean): the city or region answers, overlays as their parent, and the Noise Atlas plays the nearest local genre in the map you have (city, then state or island, then the region's broad sound). Codes dialled on this browser: " + codesDialled().length + " / " + AREA_N + ".", "every area code answers somewhere");
  add("BLUE", "BLUE:nongeo", "800 / 900 / 500 / 600 / 700 / 710", "The " + Object.keys(NONGEO).length + " codes that belong to no place: toll-free, premium, personal numbers, Canadian services, carriers, the government. A line each, no song.", "numbers that belong to no place");
  if(typeof LUDA_CODES !== "undefined" && LUDA_CODES) add("BLUE", "BLUE:areacodes", "Area Codes", "Dial " + (typeof CODE_RUN !== "undefined" ? CODE_RUN : 4) + " different codes from Ludacris's song in a row: " + [...LUDA_CODES.keys()].join(" "), "a run of area codes that belong together");
  const ys = new Set([...Object.keys(EGG_YEARS), ...Object.keys(YEAR_SONGS)]);
  for(const y of [...ys].sort()) add("TUNE", "TUNE:" + y, y, [YEAR_SONGS[y] ? "plays " + YEAR_SONGS[y].map(song).join(" (or ") + (YEAR_SONGS[y].length > 1 ? ")" : "") + " first" : "", EGG_YEARS[y] ? "title lines: " + EGG_YEARS[y].join(" | ") : ""].filter(Boolean).join("; "), "a year in the " + y.slice(0, 3) + "0s");
  for(const [k, v] of Object.entries(DAY_SONGS)) add("TIME", "TIME:" + k, md(k), "Queues " + song(v[0]), "a day in " + MONTHS[+k.split("-")[0]]);
  for(const [k, v] of Object.entries(EGG_DAYS)) add("TIME", "TIME:" + k, md(k), "A line in the title: " + v, "a day in " + MONTHS[+k.split("-")[0]]);
  return rows; }
/* The file stays hidden until it is revealed (ra_faq): the operator (0) or information (411) mentions it, or, for a player
   who keeps dialling, the operator cuts in once on the call after DIAL_REVEAL different numbers (both boxes, ra_dialled).
   Finds are recorded silently from the first one; they are announced only once the file is known. */
const FILE_LINE = "There is a file going around about this line. Search gamefaqs.", OP_CUT = "The operator cuts in: there is a file going around about this line. Search gamefaqs.", DIAL_REVEAL = 5;
const faqOn = () => !!(LS.get("ra_cheats") || LS.get("ra_faq")), faqReveal = () => LS.set("ra_faq", true);
function dialTally(num){ if(!num) return false; let d = LS.get("ra_dialled"); d = Array.isArray(d) ? d.filter(x => typeof x === "string" && /^\d{1,14}$/.test(x)) : [];
  const due = !faqOn() && new Set(d).size >= DIAL_REVEAL; if(!d.includes(num)) LS.set("ra_dialled", [...d, num].slice(-60)); if(due) faqReveal(); return due; }
const foundGet = () => { const f = LS.get("ra_found"); if(!f || typeof f !== "object" || Array.isArray(f)) return {}; const o = {}; for(const [k, v] of Object.entries(f)) if(typeof v === "number" && /^[A-Z]+:/.test(k) && k.length < 40) o[k] = v; return o; };
function foundCount(){ const keys = new Set(cheatRows().map(r => r.key)), f = foundGet(); return [Object.keys(f).filter(k => keys.has(k)).length, keys.size]; }
const foundQ = []; let foundT = 0;   /* the "found" line waits for the egg's own line to finish scrolling */
function foundSay(t, long){ foundQ.push([t, long]); if(!foundT) foundT = setTimeout(foundNext, 3000); }
function foundNext(){ foundT = 0; if(!foundQ.length) return; if(performance.now() < marqueeHold){ foundT = setTimeout(foundNext, Math.max(400, marqueeHold - performance.now() + 200)); return; }
  const [t, long] = foundQ.shift(); if(long) flash(t, true); else flashTitle(t, 2600); if(foundQ.length) foundT = setTimeout(foundNext, long ? 600 : 2800); }
function eggFound(id){ try{ const keys = new Set(cheatRows().map(r => r.key)); if(!keys.has(id)) return false; const f = foundGet(); if(f[id]) return false;
    f[id] = Date.now(); LS.set("ra_found", f); notesBtn(); if(faqOn()) foundSay("Secret found · " + Object.keys(f).filter(k => keys.has(k)).length + " / " + keys.size); return true; }catch{ return false; } }
const wordKey = w => { const d = EGG_DOC.find(d => d[1].startsWith(w)); return d ? d[3] || d[0] + ":" + d[1] : "SRCH:" + w; };
/* Two views of one file: the creator view (after the unlock phrase) lists everything; a player's shows what this browser has found, and a
   hint in our own words for the rest. Save as .txt saves the view on screen. */
function cheatSheet(){ const W = 79, out = [], bar = "=".repeat(W), rule = "-".repeat(W), mine = !!LS.get("ra_cheats");
  const wrap = (t, ind) => { const words = String(t).split(/\s+/), lines = []; let cur = ""; for(const w of words){ if((cur + " " + w).trim().length > W - ind){ lines.push(cur); cur = w; } else cur = (cur + " " + w).trim(); } if(cur) lines.push(cur); return lines.map((l, i) => (i ? " ".repeat(ind) : "") + l); };
  const row = (k, v) => { const head = ("  " + k).padEnd(26); if(head.length > 26){ out.push(head); out.push(...wrap(v, 28).map((l, i) => (i ? "" : " ".repeat(28)) + l)); } else out.push(...wrap(v, 28).map((l, i) => (i ? "" : head + "  ") + l)); };
  const rows = cheatRows(), f = foundGet(), got = r => !!f[r.key], sec = {}; for(const [k] of CHEAT_SECS) sec[k] = []; for(const r of rows) (sec[r.sec] ||= []).push(r);
  const n = rows.length, nf = rows.filter(got).length, all = nf === n;
  out.push(bar, "", "      ____              _                   ", "     |  _ \\  __ _ _   _/ \\   _ __ ___  _ __ ", "     | | | |/ _` | | | |/ _ \\ | '_ ` _ \\| '_ \\", "     | |_| | (_| | |_| / ___ \\| | | | | | |_) |", "     |____/ \\__,_|\\__, /_/   \\_\\_| |_| |_| .__/", "                  |___/                  |_|    ", "",
    "                  CHEATS & SECRETS  ::  FAQ / Walkthrough", "");
  if(mine) out.push("  Version:  this build, " + n + " secrets listed (written " + new Date().toISOString().slice(0, 10) + ")", "  Found:    " + nf + " / " + n + " on this browser", "  Author:   DayAmp (unlocked view)", "  System:   any browser you have unlocked", "", bar, "", "TABLE OF CONTENTS", "");
  else out.push("                       SECRETS FOUND " + nf + " / " + n, "", "  Version:  this build (written " + new Date().toISOString().slice(0, 10) + ")", "  Author:   somebody who got here before you", "  System:   this browser, and nowhere else", "", bar, "", "TABLE OF CONTENTS", "");
  CHEAT_SECS.forEach(([k, t], i) => { const xy = mine ? "" : " " + sec[k].filter(got).length + " / " + sec[k].length; out.push(("  " + (i + 1) + ". " + t + " ").padEnd(W - k.length - 3 - xy.length, ".") + xy + " [" + k + "]"); });
  out.push("", "  Tip: Ctrl+F the [TAG] to jump to a section.", "");
  if(!mine && !all) out.push("  ??? is a secret you have not found yet. The line beside it is a nudge, not", "  an answer. This file fills itself in as you go.", "");
  CHEAT_SECS.forEach(([k, t], i) => { out.push(bar, (" " + (i + 1) + ". " + t.toUpperCase()).padEnd(W - k.length - 2) + "[" + k + "]", bar, ""); for(const r of sec[k]) if(mine || got(r)) row(r.k, r.v); else row("???", r.hint); out.push(""); });
  if(all) out.push(bar, (" " + (CHEAT_SECS.length + 1) + ". 100% COMPLETE").padEnd(W - 6) + "[DONE]", bar, "", ...wrap("You found every one of them. No walkthrough did that for you: you poked at a music player until it talked back. Every number, every year, every coin.", 2).map(l => "  " + l.trim()), "",
    ...wrap("Thanks for playing. If you got here by reading over someone's shoulder, go back and do it the honest way. If not: you are the reason the clips were left on the desk.", 2).map(l => "  " + l.trim()), "", "                              - the management", "");
  out.push(rule, "  Odds are each answer's share. The same rare answer never comes twice in a", "  row, so the usual one turns up a little more often than listed.", "  Songs are found by search: if Spotify has no match, the egg keeps its line.", rule, "", "  Copyright (c) DayAmp. This FAQ may not be posted on any site", mine ? "  but your own browser." : "  but this browser.", "", bar);
  return out.join("\n"); }
function cheatOpen(){ if(typeof resetBonusCleanup === "function") resetBonusCleanup(null); $("#setup .h").textContent = "gamefaqs.txt"; const txt = cheatSheet(), mine = !!LS.get("ra_cheats");
  $("#setupBody").innerHTML = `<pre id="cf_txt" style="font:12px/1.25 Consolas,'Courier New',monospace;white-space:pre;max-height:66vh;overflow:auto;margin:0;padding:8px;background:#fff;color:#111;border:1px solid #888"></pre>
    <div style="margin-top:8px"><button id="cf_save">Save as .txt</button> <button id="cf_reset">Start over</button> ${mine ? `<button id="cf_lock">Lock this browser</button> <button id="cf_audit">Check every egg's song</button> <button id="cf_dial">Dial every egg</button> ` : ""}<button id="cl">Close</button></div>`;
  $("#cf_txt").textContent = txt;
  $("#cf_save").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([txt.replace(/\n/g, "\r\n")], { type:"text/plain" })); a.download = "dayamp-gamefaqs.txt"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
  $("#cf_reset").onclick = () => { const b = $("#cf_reset"); if(!b.dataset.sure){ b.dataset.sure = 1; b.textContent = "Forget every secret found here? Click again"; return; } LS.del("ra_found"); cheatOpen(); flash("Secrets forgotten on this browser", true); };   /* a second click is the confirm */
  if(mine) $("#cf_lock").onclick = () => { LS.del("ra_cheats"); $("#cl").click(); flash("Cheats locked on this browser", true); };
  if(mine) $("#cf_audit").onclick = eggAudit;
  if(mine) $("#cf_dial").onclick = trigCheck;
  const shut = () => { $("#setupBody").innerHTML = ""; $("#setup").classList.remove("show"); }; $("#cl").onclick = shut; $("#setup").classList.add("show"); }
/* Egg check (link verification DB): every song an egg asks for, looked up exactly as
   the egg would (your account, your market), with what it finds, a link to it, and a box to mark it wrong plus a note.
   The marks stay on this browser and save as a .json. Unlocked cheat sheets only. */
const AUDIT_TABLES = ["SONG_NUMS", "CODE_SONGS", "YEAR_SONGS", "AGAIN", "ZIP_SONGS", "DAY_SONGS", "PAGER_LOVE", "MOVIES", "NODS", "COTC", "LUDA_CODES", "HACKERS_PL", "TRUNK_ALT", "DIALUP_SONG", "NAPSTER_SONG", "MTV_SONG", "LINEMAN", "REDIRECT", "PSYCHIC", "CLUB_BILL", "CHI_BASEMENT", "RED_TOTALS", "EGG_WORDS"];
function auditRows(){ const out = [], seen = new Set(), id = v => typeof v === "string" && /^[A-Za-z0-9]{22}$/.test(v);
  const walk = (v, path, d) => { if(d > 9 || !v || typeof v !== "object" || seen.has(v)) return; seen.add(v);
    if(Array.isArray(v)){ if((v.length === 2 || v.length === 3) && typeof v[0] === "string" && typeof v[1] === "string" && (v.length === 2 || id(v[2])) && v[0].length < 90 && v[1].length < 60 && !/^spotify:/.test(v[0]) && !(/^\d+$/.test(v[0]) && /^\d+$/.test(v[1])) && /song|songs|\]$/i.test(path)){ out.push({ path, title:v[0], artist:v[1], id:v[2] || "" }); return; }
      v.forEach((x, i) => walk(x, path + "[" + i + "]", d + 1)); return; }
    for(const k of Object.keys(v)) if(typeof v[k] !== "function") walk(v[k], path + "." + k, d + 1); };
  for(const n of AUDIT_TABLES){ let v; try{ v = (0, eval)(n); }catch{ continue; } walk(v, n, 0); }
  return out; }
const auditWhere = p => { let m; if((m = /^SONG_NUMS\.(\w+)/.exec(p))) return "Phone " + m[1]; if((m = /^CODE_SONGS\.(\w+)/.exec(p))) return "Blue box " + m[1]; if((m = /^ZIP_SONGS\.(\w+)/.exec(p))) return "Zip " + m[1];
  if((m = /^YEAR_SONGS\.(\d+)/.exec(p))) return "Tuner " + m[1]; if((m = /^AGAIN\.([^.\[]+)/.exec(p))) return m[1] + " (2nd time)"; return p.replace(/\[\d+\]/g, "").replace(/\.song$/, ""); };
async function eggAudit(){ if(typeof resetBonusCleanup === "function") resetBonusCleanup(null); const rows = auditRows(), marks = LS.get("ra_eggaudit") || {}, me = ++eggAudit.run;
  $("#setup .h").textContent = "Egg check · " + rows.length + " songs";
  $("#setupBody").innerHTML = `<div id="ea_sum" style="font-weight:bold;margin-bottom:6px"></div><div style="max-height:62vh;overflow:auto;border:1px solid #888;background:#fff;color:#111"><table id="ea_t" style="border-collapse:collapse;font:12px Tahoma,Verdana,sans-serif;width:100%"><thead><tr style="position:sticky;top:0;background:#ddd"><th>Where</th><th>Asks for</th><th>Spotify gives</th><th>Status</th><th>Wrong?</th><th>Note</th></tr></thead><tbody></tbody></table></div>
    <div style="margin-top:8px"><button id="ea_bad">Show only problems</button> <button id="ea_save">Save as .json</button> <button id="cl">Close</button></div>`;
  const tb = $("#ea_t tbody"), n = { ok:0, bad:0, done:0 }, sum = () => $("#ea_sum").textContent = n.done + " of " + rows.length + " checked · " + n.ok + " look right · " + n.bad + " to look at" + (n.done < rows.length ? " · checking…" : "");
  const cell = (tr, t, href) => { const td = document.createElement("td"); td.style.cssText = "border-top:1px solid #ccc;padding:3px 5px;vertical-align:top"; if(href){ const a = document.createElement("a"); a.href = href; a.target = "_blank"; a.rel = "noopener noreferrer"; a.textContent = t; td.append(a); } else td.textContent = t; tr.append(td); return td; };
  const res = rows.map(r => { const tr = document.createElement("tr"), k = r.path; cell(tr, auditWhere(r.path)); cell(tr, r.title + " — " + r.artist + (r.id ? " (exact)" : ""));
    const got = cell(tr, "…"), st = cell(tr, "…"), w = cell(tr, ""), nt = cell(tr, "");
    const cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = !!marks[k]?.wrong; cb.onchange = () => { marks[k] = { ...(marks[k] || {}), wrong:cb.checked }; LS.set("ra_eggaudit", marks); }; w.append(cb);
    const ni = document.createElement("input"); ni.style.width = "14em"; ni.maxLength = 200; ni.value = marks[k]?.note || ""; ni.onchange = () => { marks[k] = { ...(marks[k] || {}), note:ni.value.slice(0, 200) }; LS.set("ra_eggaudit", marks); }; nt.append(ni);
    tb.append(tr); return { r, tr, got, st, out:null }; });
  $("#ea_bad").onclick = () => { const b = $("#ea_bad"), on = !b.dataset.on; b.dataset.on = on ? 1 : ""; b.textContent = on ? "Show all" : "Show only problems"; for(const x of res) x.tr.style.display = on && x.ok && !marks[x.r.path]?.wrong ? "none" : ""; };
  $("#ea_save").onclick = () => { const data = res.map(x => ({ where:auditWhere(x.r.path), path:x.r.path, asks:[x.r.title, x.r.artist, x.r.id], gives:x.out, ok:!!x.ok, err:x.err || "", mark:marks[x.r.path] || null }));
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ made:new Date().toISOString(), rows:data }, null, 1)], { type:"application/json" })); a.download = "dayamp-egg-check.json"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
  $("#cl").onclick = () => { eggAudit.run++; $("#setupBody").innerHTML = ""; $("#setup").classList.remove("show"); };
  $("#setup").classList.add("show"); sum();
  if(!tok){ $("#ea_sum").textContent = "Connect Spotify first: the check looks each song up the way the egg does."; return; }
  let i = 0; const work = async () => { while(i < res.length && me === eggAudit.run){ const x = res[i++], { r } = x; let t = null, err = "";
      for(let a = 0; a < 4 && me === eggAudit.run; a++){ err = ""; eggErr = ""; try{ t = (await eggSongs(r.title, r.artist, r.id))[0] || null; }catch(e){ err = String(e?.message || e); }
        const why = err || eggErr; if(t || !/rate limit|429/i.test(why)) break;   /* Spotify said slow down: wait it out and ask again, so a busy minute never reads as a lost song */
        const w = Math.max(3000, (typeof coolUntil === "number" ? coolUntil - Date.now() : 0) + 800); $("#ea_sum").textContent = n.done + " of " + rows.length + " checked · Spotify asked to slow down, waiting " + Math.ceil(w/1000) + " s…"; await new Promise(z => setTimeout(z, w)); }
      if(me !== eggAudit.run) return; x.err = t ? "" : (err || eggErr || "");
      const tk = eggKey(r.title).slice(0, 8), ak = eggKey(r.artist).slice(0, 6), gt = t ? eggKey(t.name) : "", ga = t ? (t.artists || []).map(a => eggKey(a.name)).join(" ") : "";
      x.ok = !!t && t.is_playable !== false && (!!r.id && t.uri.endsWith(r.id) || gt.includes(tk)) && (!!r.id && t.uri.endsWith(r.id) || !ak || ga.includes(ak) || (t.artists || []).some(a => ak.includes(eggKey(a.name).slice(0, 6))));   /* a pinned track is right by definition */
      x.out = t ? { name:t.name, artists:(t.artists || []).map(a => a.name), uri:t.uri, playable:t.is_playable !== false } : null;
      x.got.textContent = ""; if(t){ const a = document.createElement("a"); a.href = "https://open.spotify.com/track/" + t.uri.split(":").pop(); a.target = "_blank"; a.rel = "noopener noreferrer"; a.textContent = t.name + " — " + (t.artists || []).map(a => a.name).join(", "); x.got.append(a); } else x.got.textContent = "nothing found" + (x.err ? " (" + x.err.slice(0, 60) + ")" : "");
      x.st.textContent = !t ? "MISSING" : t.is_playable === false ? "NOT PLAYABLE HERE" : x.ok ? "ok" : "DIFFERENT SONG?"; x.st.style.color = x.ok ? "#070" : "#b00"; x.st.style.fontWeight = "bold";
      n.done++; x.ok ? n.ok++ : n.bad++; sum(); await new Promise(z => setTimeout(z, 350)); } };   /* one at a time, gently: the check must not be what trips Spotify's limit */
  await work(); }
eggAudit.run = 0;
async function cheatTry(q){ if(q.length < 12 || q.length > 80 || !crypto?.subtle) return false; const k = q.toLowerCase().replace(/[\s-]+/g, "");
  const h = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(k)))].map(b => b.toString(16).padStart(2, "0")).join("");
  if(h !== CHEAT_HASH) return false; LS.set("ra_cheats", true); cheatOpen(); return true; }
async function doSearch(){ const q = $("#q").value.trim(); if(!q) return;
  if(q.toLowerCase() === "gamefaqs"){ $("#q").value = "";
    if(faqOn() || Object.keys(foundGet()).length){ faqReveal(); eggFound("SRCH:gamefaqs"); cheatOpen(); return; }
    flash("Nobody passed you that textfile yet. Dial 411 or 141 — or try searching 2600.", true); return; }   /* found first, so the file counts itself */
  if(await cheatTry(q)){ $("#q").value = ""; return; }
  if(phreak(q)){ $("#q").value = ""; return; } LS.set("ra_view", "lists");
  nav(() => { view = "search"; markView("search"); setStat("Searching…");
    return safe(async () => { const j = await api("/search?type=track,album,artist&limit=10&q=" + encodeURIComponent(q)), ok = x => (x?.items || []).filter(Boolean);
      const tr = j => ok(j.tracks).map(t => trackRow(t, playRows)); more(j.tracks?.next, j => [tr(j), j.tracks?.next]);
      renderRows([...ok(j.artists).slice(0,3).map(artistRow), ...ok(j.albums).slice(0,4).map(albumRow), ...tr(j)], `Results for “${q}”`); }); }, false, true); }
function openAlbum(id){ nav(() => { view = "album"; setStat("Loading album…");
  return safe(async () => { const a = await api("/albums/" + id), map = j => (j.items||[]).filter(Boolean).map(t => trackRow(t, () => ctl.playCtx({ context_uri:a.uri, offset:{ uri:t.uri } }), a));
    more(a.tracks?.next, j => [map(j), j.next]); renderRows(map(a.tracks || {}), `${a.name} — ${names(a.artists)} (${(a.release_date||"").slice(0,4)})`); }); }, true); }
/* An artist's page: their songs first (a search by the artist's name, kept to tracks that really carry this artist),
   then albums and singles. The song search is a nicety: if it fails the albums still show. */
function openArtist(id, name){ nav(() => { view = "artist"; setStat("Loading " + name + "…");
  return safe(async () => { const [j, f] = await Promise.all([ api(`/artists/${id}/albums?include_groups=album,single&limit=10`),
      api("/search?type=track&limit=10&q=" + encodeURIComponent('artist:"' + String(name).replace(/"/g, "") + '"')).catch(() => null) ]);
    const songs = (f?.tracks?.items || []).filter(t => t && (t.artists || []).some(a => a.id === id)).map(t => trackRow(t, playRows));
    more(j.next, j => [j.items.filter(Boolean).map(albumRow), j.next]); renderRows([...songs, ...j.items.filter(Boolean).map(albumRow)], `${name} — songs, albums & singles`); }); }, true); }
/* the click is on one side of the screen and the answer appears on the other: say so in the title and light the list up once */
const moreFrom = () => { const t = S.track; if(!t) return; if(t.local) return flash(LOC_OFF); showWin("pl", true); const w = $("#pl"); w.classList.remove("ping"); void w.offsetWidth; w.classList.add("ping"); setTimeout(() => w.classList.remove("ping"), 1500);
  flash("More from " + (t.artistName || t.album || "this album") + " — in the playlist window"); if(t.artistId) openArtist(t.artistId, t.artistName); else if(t.albumId) openAlbum(t.albumId); };
$("#plsearch").onsubmit = e => { e.preventDefault(); doSearch(); }; $("#qgo").onclick = doSearch;
const syncQClr = () => $("#qclr").classList.toggle("show", !!$("#q").value);
$("#q").addEventListener("input", syncQClr);
$("#qclr").onclick = () => { $("#q").value = ""; syncQClr(); $("#q").dispatchEvent(new Event("input")); $("#q").focus(); };
$("#plback").onclick = () => { if(stack.length){ curLoad = stack.pop(); nextUrl = null; moreFn = null; $("#q").value = ""; curLoad(); } };
async function loadMore(){ if(!nextUrl || !moreFn || loadingMore) return; loadingMore = true; const me = curLoad, fn = moreFn;
  try{ const j = await api(nextUrl); if(me === curLoad){ const [r, n] = fn(j); nextUrl = n || null; appendRows(r); } }catch(e){ flash(e.message); if(!/rate limit/i.test(e.message)) nextUrl = null; } loadingMore = false; }
$("#plmore").onclick = loadMore;
$("#list").addEventListener("scroll", () => { const el = $("#list"); if(nextUrl && el.scrollTop + el.clientHeight > el.scrollHeight - 40) loadMore(); });
$("#list").tabIndex = 0; $("#list").addEventListener("keydown", e => {
  if(e.key === "ArrowDown" || e.key === "ArrowUp"){
    const listEls = $$("#list .row"), visIdx = [];
    listEls.forEach((d, i) => { if(d.style.display !== "none") visIdx.push(i); });
    if(!visIdx.length) return;
    e.preventDefault();
    const pos = visIdx.indexOf(selIdx);
    const next = pos < 0 ? (e.key === "ArrowDown" ? visIdx[0] : visIdx[visIdx.length - 1])
      : visIdx[(pos + (e.key === "ArrowDown" ? 1 : -1) + visIdx.length) % visIdx.length];
    selRow(next); listEls[next]?.scrollIntoView?.({ block:"nearest" }); return;
  }
  if(e.key === "Enter" && selIdx >= 0) rows[selIdx]?.act?.(selIdx);
});

/* ---- right-click a row ---- */
const addQueue = r => safe(async () => { await api("/me/player/queue?uri=" + encodeURIComponent(r.uri) + "&" + dev(), { method:"POST" }); flashTitle("QUEUED"); setStat("Queued: " + r.label); });
const copyLink = r => navigator.clipboard.writeText(`https://open.spotify.com/${r.kind}/${r.id}`).then(() => flashTitle("LINK COPIED"), () => flash("Couldn't copy — clipboard blocked"));
function rowMenu(ev, i){ const r = rows[i]; if(!r) return; selRow(i);
  if(typeof plRowMenuItems === "function"){ const custom = plRowMenuItems(r, i); if(custom){ if(custom.length) showMenu(ev, custom); return; } }
  const it = [];
  if(r.act) it.push({ label: r.kind === "track" ? "Play" : r.kind ? "Open" : "Select", fn:() => r.act(i) });
  if(r.kind === "playlist" || r.kind === "album") it.push({ label:"Play all", fn:() => ctl.playCtx({ context_uri:r.uri }) });
  if(r.kind === "track"){
    const favOn = typeof isTrackFavorited === "function" ? isTrackFavorited(r) : !!liked.get(r.uri);
    it.push({ label:"Add to queue", fn:() => addQueue(r) }, { label: favOn ? "♥ Remove from Liked Songs" : "♡ Save to Liked Songs", on:favOn, fn:() => { if(typeof toggleTrackFavorite === "function") toggleTrackFavorite(r); else toggleLike(r.uri); } });
    if(typeof openAddToPlaylistPopover === "function") it.push({ label:"＋ Add to Playlist…", fn:() => openAddToPlaylistPopover({ uri:r.uri, name:r.label.split(" - ").slice(1).join(" - ") || r.label, artists:r.artistName || r.label.split(" - ")[0] }) });
    if(typeof songKitOpen === "function") it.push({ label:"Song Kit…", fn:() => songKitOpen(r.uri, r) });
    if(r.albumId) it.push({ label:"Go to album", fn:() => openAlbum(r.albumId) });
    if(r.artistId) it.push({ label:"Go to artist: " + r.artistName, fn:() => openArtist(r.artistId, r.artistName) }); }
  if(r.kind && r.id) it.push({ hr:1 }, { label:"Copy Spotify link", fn:() => copyLink(r) });
  if(it.length) showMenu(ev, it); }

