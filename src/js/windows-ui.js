"use strict";
/* DayAmp window manager (drag/snap/resize/phone layout), menus, Alt Key Tips,
 * .wsz classic skin loader, loadouts, TV mode, Settings, Jump-to-Anything, boot().
 */
/* ================= windows: drag, snap, shake, toggle, double size ================= */
const hasMod = m => typeof window.DAYAMP_MODULES === "undefined" || window.DAYAMP_MODULES.has(m);
const IDS = ["main","eq","pl","viz","tun","art","lyr","sng","atl","stp","amap"], DEF = { main:[0,0], eq:[0,116], pl:[0,232], viz:[275,0], tun:[275,348], art:[550,0], lyr:[550,290], stp:[825,0], sng:[825,0], atl:[1100,0], amap:[275,0] }, COLS = [["main","eq","pl"],["viz","tun"],["art","lyr"],["stp"],["sng"],["atl","amap"]];   /* flush columns: player, visuals, art/words, steps, sing, map */
const pos = Object.assign({}, DEF, plainObj(LS.get("ra_pos2"))), freshStart = !LS.get("ra_vis") && !LS.get("ra_hello"), vis = Object.assign(freshStart ? { eq:true, pl:true, viz:true, tun:true, art:true, lyr:true, atl:false, stp:false, sng:false, amap:false } : { eq:true, pl:true, viz:true, tun:true, art:true, lyr:true, atl:false, stp:false, sng:false, amap:false }, plainObj(LS.get("ra_vis")));
const WH0 = { main:116, eq:116, pl:250, viz:348, tun:134, art:290, lyr:192, sng:216, atl:482, stp:482, amap:400 }, WH = { ...WH0 }, WW0 = id => id === "atl" ? 420 : id === "amap" ? 560 : 275;
const winH = id => ($("#" + id)?.dataset.shade ? 14 : WH[id]);
/* Resizable windows (D): the size each was dragged to, by its corner grip. min / step in window px; stp keeps the lanes' shape. */
const RSZ = { pl:{ min:[275, 116], st:[25, 29] }, lyr:{ min:[275, 116], st:[25, 29] }, sng:{ min:[275, 145], st:[25, 29] }, viz:{ min:[275, 174], st:[25, 25] }, art:{ min:[200, 145], st:[25, 25] }, tun:{ min:[275, 134], st:[25, 25] }, stp:{ min:[0, 290], st:[0, 29], keep:h => stpW(h) },
  atl:{ min:[420, 482], st:[0, 25], keep:h => h - 62 }, amap:{ min:[400, 280], st:[25, 25] } };   /* the atlas keeps its map square: width = map + 16, height = map + 78 */
const wsize = (() => { const v = LS.get("ra_wsize"); const o = {}; if(v && typeof v === "object") for(const id of Object.keys(RSZ)){ const a = v[id]; if(Array.isArray(a) && a.length === 2 && a.every(n => Number.isFinite(n) && n > 0 && n < 4000)) o[id] = a; } return o; })();
function sizeOn(){ try{ return !phone && !skin.on && !classic && !stage; }catch{ return false; } }   /* skin / classic are declared further down: a call during load must not trip on them */
const stpW = h => Math.round((h - 74)*259/408) + 16;   /* the steps window's width for a height: lanes keep 259:408 */
const WW = id => (sizeOn() && wsize[id]) ? wsize[id][0] : WW0(id);
function sizeApply(){ const on = sizeOn();
  for(const id of Object.keys(RSZ)){ const w = $("#" + id); if(!w) continue; const a = on && wsize[id];
    WH[id] = a ? a[1] : WH0[id]; const gr = w.querySelector(".grip"); if(gr) gr.style.display = on ? "" : "none"; if(!w.dataset.shade){ w.style.width = a ? a[0] + "px" : ""; w.style.height = a ? a[1] + "px" : ""; }
    if(id === "tun") try{ drawDial(); }catch{}
    if(id === "amap") try{ amDraw(); }catch{}   /* the dial redraws at its new size; drawDial is declared further down */
    if(id === "atl"){ w.style.setProperty("--asz", ((a ? a[1] : WH0.atl) - 78) + "px"); try{ sizeAtlas(); }catch{} }   /* the map's side; sizeAtlas is declared further down */
    if(id === "stp"){ const h = a ? a[1] : WH0.stp; w.style.setProperty("--sth", (h - 74) + "px"); w.style.setProperty("--stw", Math.round((h - 74)*259/408) + "px"); } } }
for(const id of IDS) if(!Array.isArray(pos[id]) || pos[id].length !== 2 || !pos[id].every(Number.isFinite)) pos[id] = DEF[id].slice();
/* phone layout: narrow and tall with sticky quick-nav bar (#phonebar). */
const PHONE_ORDER = ["main", "pl", "viz", "stp", "lyr", "sng", "art", "tun", "eq", "atl", "amap"]; let phone = false;
function ensurePhoneBar(on){
  let bar = $("#phonebar");
  if(!on || (typeof MIC_PAGE !== "undefined" && MIC_PAGE) || (typeof PARTY_PAGE !== "undefined" && PARTY_PAGE) || (typeof OVERLAY_PAGE !== "undefined" && OVERLAY_PAGE)){
    if(bar) bar.style.display = "none";
    return 0;
  }
  if(!bar){
    bar = document.createElement("nav");
    bar.id = "phonebar";
    bar.setAttribute("aria-label", "Phone quick navigation");
    const acts = [
      ["pb_deck", "Deck", () => { showWin("main", true); showWin("pl", true); $("#main")?.scrollIntoView({ behavior:"smooth", block:"start" }); }],
      ...(hasMod("milkdrop") ? [["pb_viz", "Visuals", () => { showWin("viz", true); $("#viz")?.scrollIntoView?.({ behavior:"smooth", block:"start" }); }]] : []),
      ...(hasMod("milkdrop") ? [["pb_full", "Full", () => { if(typeof setFill === "function") setFill(typeof fill === "boolean" ? !fill : true); }]] : []),
      ...(hasMod("sing") ? [["pb_sing", "Sing", () => { if(typeof setSingStage === "function") setSingStage(true); else { showWin("sng", true); $("#sng")?.scrollIntoView({ behavior:"smooth", block:"start" }); } }, true]] : []),
      ["pb_play", "Play", e => {
        const r = e.currentTarget.getBoundingClientRect();
        const studioSub = [
          ...(typeof virtualPianoOpen === "function" ? [{ label:"Piano & MIDI", fn:virtualPianoOpen }] : []),
          ...(typeof dayGrooveOpen === "function" ? [{ label:"DayGroove! Studio", fn:() => dayGrooveOpen("jam") }] : []),
          ...(typeof mugenStudioOpen === "function" ? [{ label:"Stage Studio", fn:mugenStudioOpen }] : []),
          ...(typeof photoStudioOpen === "function" ? [{ label:"Photos Studio", fn:photoStudioOpen }] : []),
          ...(typeof tapBeatSync === "function" ? [{ label:"Tap Beat (Lock BPM)", fn:tapBeatSync, stay:true }] : []),
          ...((typeof singFreeStart === "function" || typeof singVoteOpen === "function") ? [{ hr:1 },
            ...(typeof singFreeStart === "function" ? [{ label:"Just Sing-Along", fn:() => { if(typeof setSingStage === "function") setSingStage(true); singFreeStart(true); } }] : []),
            ...(typeof singVoteOpen === "function" ? [{ label:"Vote: Best Singer", fn:() => singVoteOpen() }] : [])
          ] : [])
        ];
        const retroSub = [
          ...(!quietUi ? [
            ...(typeof phreakArchive === "function" ? [{ label:"Phreak Archive", fn:() => phreakArchive(0) }] : []),
            ...(typeof blueBox === "function" ? [{ label:"Little Blue Box", fn:blueBox }] : []),
            ...(typeof weirdLabOpen === "function" ? [{ label:"Weird Machines", fn:() => weirdLabOpen(0) }] : [])
          ] : []),
          ...(typeof demoRideStart === "function" ? [...(!quietUi ? [{ hr:1 }] : []), { label:`Demo Tour (${typeof DEMO_RIDE_ACTS !== "undefined" ? DEMO_RIDE_ACTS.length : 12} Acts)`, fn:() => demoRideStart() }] : [])
        ];
        showMenu({ clientX:r.left, clientY:r.bottom + 4, stopPropagation(){} }, [
          { hd:"PLAY TOGETHER" },
          ...(typeof daycutOpen === "function" ? [{ label:"DayCut!", note:"Eliminate", fn:() => daycutOpen({ stage:true }) }] : []),
          ...(typeof whoselineOpen === "function" ? [{ label:"It's Day's Line Anyway!", fn:() => whoselineOpen("hoedown", { stage:true }) }] : []),
          ...(typeof jeopardyOpen === "function" ? [{ label:"Daypardy!", fn:() => jeopardyOpen("classic", { fresh:true, stage:true }) }] : []),
          ...(typeof triviaOpen === "function" ? [{ label:"DayTrivia", fn:() => triviaOpen({ stage:true }) }] : []),
          ...(typeof songlessOpen === "function" ? [{ label:"Dayless", fn:() => songlessOpen(null, { stage:true }) }] : []),
          ...(typeof setSingStage === "function" ? [{ label:"Sing Stage", fn:() => setSingStage(true) }] : []),
          ...(typeof discordPartyOpen === "function" ? [{ label:"Play on Discord", fn:discordPartyOpen }] : []),
          ...((studioSub.length || retroSub.length) ? [{ hr:1 }] : []),
          ...(studioSub.length ? [{ sub:"Instruments & Studios", items:studioSub }] : []),
          ...(retroSub.length ? [{ sub:"Toys & Retro", items:retroSub }] : [])
        ]);
      }, true],
      ["pb_menu", "Menu", e => { const r = e.currentTarget.getBoundingClientRect(); openMenu({ clientX:r.left, clientY:r.bottom + 4, stopPropagation(){} }); }]
    ];
    for(const [id, lbl, fn, acc] of acts){
      const b = document.createElement("button");
      b.type = "button"; b.id = id; b.textContent = lbl; b.onclick = fn;
      if(acc) b.className = "pb_acc";
      bar.append(b);
    }
    document.body.prepend(bar);
  }
  bar.style.display = "";
  return 48;
}
function placePhone(st){
  const vw = document.documentElement.clientWidth; scale = Math.max(.5, vw/277);
  const topPad = ensurePhoneBar(true);
  let y = Math.ceil(topPad / scale);
  for(const id of PHONE_ORDER){ const w = $("#" + id); if(!w) continue; const on = id === "main" || vis[id]; w.style.display = on ? "block" : "none"; if(!on) continue;
    const kw = id === "atl" ? 275/420 : id === "amap" ? 275/560 : 1;
    w.style.left = "0px"; w.style.top = y + "px"; w.style.transformOrigin = "0 0"; w.style.transform = kw < 1 ? "scale(" + kw + ")" : "";
    const ch = w.dataset.shade ? 14 : (w.offsetHeight || WH[id]);
    y += Math.ceil(ch * kw) + 2; }
  st.style.left = Math.max(0, (vw - 275*scale)/2) + "px"; st.style.top = "0px"; st.style.transform = "scale(" + scale + ")"; const wob = $("#wob"); if(wob){ wob.style.left = "0px"; wob.style.top = "0px"; wob.style.width = "275px"; wob.style.height = ""; wob.style.transformOrigin = "137px 58px"; }
  document.body.style.minHeight = Math.ceil(y*scale + 24) + "px";
}
function visibleBounds(){
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for(const id of IDS){
    if(id !== "main" && (!vis[id] || !$("#" + id))) continue;
    const [x, y] = pos[id];
    x0 = Math.min(x0, x); y0 = Math.min(y0, y);
    x1 = Math.max(x1, x + WW(id)); y1 = Math.max(y1, y + winH(id));
  }
  return x0 > x1 ? [0, 0, 275, 116] : [x0, y0, x1, y1];
}
function syncWobBox(x0, y0, x1, y1){
  const wob = $("#wob");
  if(!wob) return;
  wob.style.left = "0px";
  wob.style.top = "0px";
  wob.style.width = Math.max(275, x1, x1 - x0) + "px";
  wob.style.height = Math.max(116, y1, y1 - y0) + "px";
  wob.style.transformOrigin = (x0 + x1) / 2 + "px " + (y0 + y1) / 2 + "px";
}
function place(drag){
  const st = $("#stack"), was = phone; try{ sizeApply(); }catch{} phone = document.documentElement.clientWidth < 640 && document.documentElement.clientHeight > document.documentElement.clientWidth;   /* the layout viewport: innerWidth grows when a phone zooms out to fit wide content */ document.body.classList.toggle("phone", phone);
  if(phone !== was && typeof vizSyncBar === "function") vizSyncBar();
  if(phone){ const old = scale; placePhone(st); if(old !== scale || !was) sizeViz();
    $("#eqt").classList.toggle("on", vis.eq); $("#plt").classList.toggle("on", vis.pl); $("#c_v")?.classList.toggle("on", vis.viz && !!$("#viz")); setVolKnob(); if(typeof sizeAtlas === "function") sizeAtlas(); return; }
  ensurePhoneBar(false);
  if(was){ document.body.style.minHeight = ""; scrollTo(0, 0); for(const id of IDS){ const w = $("#" + id); if(w) w.style.transform = ""; } }
  if(!drag){ const [x0, y0, x1, y1] = visibleBounds(), old = scale;
    syncWobBox(x0, y0, x1, y1);
    scale = scaleMode === "fit" ? Math.max(.5, Math.min(2.5, Math.floor(Math.min(innerWidth/(x1-x0+12), innerHeight/(y1-y0+12))*20)/20)) : scaleMode;
    st.style.left = Math.max(0, (innerWidth - (x1-x0)*scale)/2) - x0*scale + "px"; st.style.top = Math.max(0, (innerHeight - (y1-y0)*scale)/2.5) - y0*scale + "px";
    st.style.transform = `scale(${scale})`;
    if(old !== scale) sizeViz(); }
  for(const id of IDS){ const w = $("#"+id); if(!w) continue; w.style.left = pos[id][0]+"px"; w.style.top = pos[id][1]+"px"; if(id !== "main") w.style.display = vis[id] ? "block" : "none"; }
  $("#eqt").classList.toggle("on", vis.eq); $("#plt").classList.toggle("on", vis.pl); $("#c_v")?.classList.toggle("on", vis.viz && !!$("#viz"));
  $("#c_d").classList.toggle("on", scaleMode !== 1); setVolKnob(); if(typeof sizeAtlas === "function") sizeAtlas();
}
function tidy(){ let x = 0; for(const col of COLS){ const on = col.filter(id => id === "main" || (vis[id] && !!$("#" + id))); if(!on.length) continue; let y = 0; for(const id of on){ pos[id] = [x, y]; y += winH(id); } x += Math.max(...on.map(WW)); } LS.set("ra_pos2", pos); }
const LAYOUT_PRESETS = {
  studio:{ name:"Studio (Default 3-Col)", wins:["eq", "pl", "viz", "tun", "art", "lyr"] },
  classic:{ name:"Classic 3-Window Stack", wins:["eq", "pl"], classic:true },
  battle:{ name:"Battle Station (Steps + Atlas)", wins:["eq", "pl", "viz", "tun", "stp", "atl"] },
  sing:{ name:"Sing Party Stage", wins:["eq", "pl", "viz", "tun", "sng"], wsize:{ sng:[500, 482] } },
  all:{ name:"All Open Windows", wins:["eq", "pl", "viz", "tun", "art", "lyr", "stp", "atl"] }
};
function applyLayout(name){
  const p = Object.hasOwn(LAYOUT_PRESETS, name) ? LAYOUT_PRESETS[name] : LAYOUT_PRESETS.studio;
  if(stage) setStage(false);
  setMine(false);
  if(p.classic){
    $$(".win").forEach(w => { if(w.dataset.shade) shade(w, true); });
    setClassic(true);
    flash("Layout: " + p.name);
    return;
  }
  if(classic){ classic = false; LS.set("ra_classic", false); LS.del("ra_cview"); }
  for(const k of Object.keys(wsize)) delete wsize[k];
  if(p.wsize) for(const k of Object.keys(p.wsize)) wsize[k] = p.wsize[k].slice();
  LS.set("ra_wsize", wsize);
  $$(".win").forEach(w => { if(w.dataset.shade) shade(w, true); });
  const want = new Set(p.wins);
  for(const id of IDS){
    if(id === "main") continue;
    const was = !!vis[id];
    vis[id] = want.has(id) && !!$("#" + id);
    if(!vis[id] && was && id === "sng" && typeof singMicOff === "function") singMicOff();
  }
  LS.set("ra_vis", vis);
  Object.assign(pos, JSON.parse(JSON.stringify(DEF)));
  tidy();
  place(); sizeViz(); stepResized();
  if(vis.lyr && typeof loadLyrics === "function") loadLyrics();
  if(vis.atl && typeof updateHere === "function") updateHere();
  if(vis.sng && typeof singFor === "function") singFor();
  flash("Layout: " + p.name);
}
function resetLayout(){ if(stage) setStage(false); if(fill) setFill(false); if(wall && themeName !== "ghost") setWall(false); scaleMode = "fit"; LS.set("ra_scale5", "fit"); applyLayout("studio"); flash("Default layout"); }
/* A window switched on where another already stands (a new browser's packed layout has album art in the steps column)
   would cover it: then the open windows are put back in their columns. A layout with no overlap is left alone. */
/* Line up: keep the windows where you put them (which column, which order) but snap them into
   clean columns: one left edge and one width per column, stacked with no gap or overlap, columns side by side, and the last
   stretchy window in each column grown so every column ends at the same bottom. Windows that keep a shape (Steps, the
   atlas) keep their size. With a skin or classic view on, sizes cannot change, so only the places are tidied. */
function lineUp(){ if(stage) setStage(false);
  const on = IDS.filter(id => id === "main" || (vis[id] && !!$("#" + id))).sort((a, b) => pos[a][0] - pos[b][0] || pos[a][1] - pos[b][1]), cols = [];
  for(const id of on){ const c = cols.find(c => Math.abs(pos[c[0]][0] - pos[id][0]) < 40); if(c) c.push(id); else cols.push([id]); }
  const sized = sizeOn(), stretchy = id => sized && RSZ[id] && !RSZ[id].keep && !$("#" + id)?.dataset.shade;
  const x0 = Math.min(...on.map(id => pos[id][0])), y0 = Math.min(...on.map(id => pos[id][1]));
  for(const c of cols){ c.sort((a, b) => pos[a][1] - pos[b][1]); const fixed = c.filter(id => !stretchy(id)).map(WW);
    const w = fixed.length ? Math.max(...fixed) : Math.max(...c.map(WW)); c.w = w;
    for(const id of c) if(stretchy(id)) wsize[id] = [Math.max(RSZ[id].min[0], w), WH[id]]; }
  sizeApply(); const tall = c => c.reduce((h, id) => h + winH(id), 0), bottom = Math.max(...cols.map(tall));
  for(const c of cols){ const short = bottom - tall(c), last = [...c].reverse().find(stretchy); if(short > 0 && last) wsize[last] = [wsize[last][0], WH[last] + short]; }
  sizeApply(); let x = x0;
  for(const c of cols){ let y = y0; for(const id of c){ pos[id] = [x, y]; y += winH(id); } x += Math.max(...c.map(WW)); }
  setMine(false); LS.set("ra_pos2", pos); LS.set("ra_wsize", wsize); place(); sizeViz(); stepResized(); flash("Windows lined up"); }
/* resizing: an edge within a few pixels of another window's edge lands on it */
function sizeSnap(id, w, h, keep){ const near = 8/scale, [x, y] = pos[id];
  const others = IDS.filter(o => o !== id && (o === "main" || vis[o]));
  const ys = others.flatMap(o => [pos[o][1], pos[o][1] + winH(o)]), xs = others.flatMap(o => [pos[o][0], pos[o][0] + WW(o)]);
  const by = ys.reduce((b, e) => Math.abs(e - (y + h)) < Math.abs(b - (y + h)) ? e : b, Infinity); if(Math.abs(by - (y + h)) <= near && by - y >= RSZ[id].min[1]) h = by - y;
  if(!keep){ const bx = xs.reduce((b, e) => Math.abs(e - (x + w)) < Math.abs(b - (x + w)) ? e : b, Infinity); if(Math.abs(bx - (x + w)) <= near && bx - x >= RSZ[id].min[0]) w = bx - x; }
  return [w, h]; }
function winClash(id){ const [x, y] = pos[id], w = WW(id), h = winH(id); return IDS.some(o => o !== id && (o === "main" || (vis[o] && !!$("#" + o))) && pos[o][0] < x + w - 4 && x < pos[o][0] + WW(o) - 4 && pos[o][1] < y + h - 4 && y < pos[o][1] + winH(o) - 4); }
function winPlain(){ try{ return !classic && !stage && !layoutMine; }catch{ return false; } }   /* once windows are placed manually, nothing re-stacks them */
let layoutMine = !!LS.get("ra_mine"); const setMine = v => { layoutMine = v; v ? LS.set("ra_mine", true) : LS.del("ra_mine"); };
/* a window opened over others in a layout of your own goes to the first free spot to the right, the rest stay put */
function freeSpot(id){ const on = IDS.filter(o => o !== id && (o === "main" || (vis[o] && !!$("#" + o)))), w = WW(id), h = winH(id);
  const xs = [...new Set([0, ...on.map(o => pos[o][0] + WW(o))])].sort((a, b) => a - b), ys = [...new Set([0, ...on.map(o => pos[o][1] + winH(o))])].sort((a, b) => a - b);
  const hit = (x, y) => on.some(o => pos[o][0] < x + w - 4 && x < pos[o][0] + WW(o) - 4 && pos[o][1] < y + h - 4 && y < pos[o][1] + winH(o) - 4);
  for(const y of ys) for(const x of xs) if(!hit(x, y)) return pos[id] = [x, y];
  pos[id] = [Math.max(...on.map(o => pos[o][0] + WW(o))), 0]; }   /* classic is declared further down: a call during load must not trip on it */
let zTop = 1;
function focusWin(w){ if(!w) return; w.style.zIndex = ++zTop; $$(".win").forEach(x => x.classList.toggle("focus", x === w)); }
function showWin(id, v){ if(id !== "main" && !$("#" + id)) return flash(id.toUpperCase() + " module is not included in this build"); const was = !!vis[id]; vis[id] = v ?? !vis[id]; const w = $("#" + id); if(vis[id] && !was){ if(w?.dataset.shade) shade(w, true); focusWin(w); } if(id === "amap" && vis.amap && typeof amDraw === "function") requestAnimationFrame(() => amDraw()); if(vis[id] !== was){ if(winPlain()) tidy(); else if(vis[id] && layoutMine && winClash(id)) freeSpot(id); } LS.set("ra_vis", vis); place(); if(id === "lyr" && vis.lyr && typeof loadLyrics === "function") loadLyrics(); if(id === "sng" && typeof singFor === "function"){ if(vis.sng){ singFor(); if(!LS.get("ra_snghelp")) singHelp(true); } else singMicOff(); } if(id === "atl" && typeof updateHere === "function"){ if(vis.atl) updateHere(); else setScan(null); } }
$("#eqt").onclick = () => showWin("eq"); $("#plt").onclick = () => showWin("pl");
$$("[data-close]").forEach(b => b.onclick = () => showWin(b.dataset.close, false));
function toggleDouble(){ scaleMode = scaleMode === "fit" ? 1 : scaleMode === 1 ? 2 : "fit"; LS.set("ra_scale5", scaleMode); place(); sizeViz(); flashTitle("SIZE: " + (scaleMode === "fit" ? "FIT TO SCREEN" : scaleMode + "X")); }
$("#c_d").onclick = toggleDouble; $("#m_dbl").onclick = toggleDouble;
function shade(w, skipPlace){ if(!w) return; if(w.dataset.shade){ delete w.dataset.shade; w.style.height = ""; w.style.overflow = ""; } else { w.dataset.shade = 1; w.style.height = "14px"; w.style.overflow = "hidden"; } if(!skipPlace){ if(winPlain()) tidy(); place(); } }
$("#m_shade").onclick = () => shade($("#main"));
$$("[data-drag]").forEach(tb => tb.addEventListener("dblclick", e => { if(!e.target.classList.contains("tbtn")) shade(tb.parentElement); }));
$("#main").addEventListener("wheel", e => { e.preventDefault(); nudgeVol(e.deltaY < 0 ? 3 : -3); }, { passive:false });
$("#c_i").onclick = () => { if(isSpoilerMasked()) return; if(S.track) flash(`${S.track.name} — ${S.track.artists} — ${S.track.album||""} — on ${S.deviceName}`); };
$("#c_a").onclick = nextTheme; if($("#c_v")) $("#c_v").onclick = () => showWin("viz"); if($("#bolt")) $("#bolt").onclick = () => showWin("tun");
let lastShake = 0;
function shaken(){ if(performance.now() - lastShake < 3000) return; lastShake = performance.now(); flash("Shaken, not stirred — shuffling");
  if(!S.shuffle) ctl.shuffle(true); setTimeout(ctl.next, 250); if(viz && vizMode !== "dna") setPreset(rndPick(), 1); }
$$("[data-drag]").forEach(tb => { const id = tb.dataset.drag, w = $("#"+id);
  tb.addEventListener("pointerdown", e => {
    if(e.target.classList.contains("tbtn") || phone) return; tb.setPointerCapture(e.pointerId);
    const sx = e.clientX, sy = e.clientY, [ox, oy] = pos[id];
    const docked = (id === "main" && !e.shiftKey) ? IDS.filter(k => k !== "main" && vis[k]) : [], starts = Object.fromEntries(docked.map(k => [k, pos[k].slice()]));
    let lastX = sx, dir = 0, flips = [];
    const mv = ev => {
      let nx = ox + (ev.clientX-sx)/scale, ny = oy + (ev.clientY-sy)/scale;
      const dx = ev.clientX - lastX; if(Math.abs(dx) > 6){ const d = Math.sign(dx); if(dir && d !== dir){ const n = performance.now(); flips = flips.filter(t => n-t < 1100); flips.push(n); if(fx.shake && id === "main" && flips.length >= 5){ flips = []; shaken(); } } dir = d; lastX = ev.clientX; }
      if(Math.abs(nx) < 12) nx = 0; if(Math.abs(ny) < 12) ny = 0;
      for(const k of IDS){ if(k===id || docked.includes(k) || (k!=="main" && !vis[k])) continue;
        const o = $("#"+k), [kx,ky] = pos[k], kh = winH(k) || o.offsetHeight, h = winH(id) || w.offsetHeight;
        const kw = WW(k) || o.offsetWidth, ww = WW(id) || w.offsetWidth;
        if(Math.abs(nx-kx) < 12) nx = kx; else if(Math.abs(nx-(kx+kw)) < 12) nx = kx+kw; else if(Math.abs(nx+ww-kx) < 12) nx = kx-ww;
        if(Math.abs(ny-ky) < 12) ny = ky; else if(Math.abs(ny-(ky+kh)) < 12) ny = ky+kh; else if(Math.abs((ny+h)-ky) < 12) ny = ky-h; }
      pos[id] = [nx, ny]; for(const k of docked) pos[k] = [starts[k][0] + nx-ox, starts[k][1] + ny-oy]; place(true);
    };
    let done = false;
    const up = ev => { if(done) return; done = true; tb.removeEventListener("pointermove", mv); tb.removeEventListener("pointerup", up); tb.removeEventListener("pointercancel", up); tb.removeEventListener("lostpointercapture", up); if(pos[id][0] !== ox || pos[id][1] !== oy) setMine(true); LS.set("ra_pos2", pos);
      place(true); if(!phone) syncWobBox(...visibleBounds()); const r = $("#" + id).getBoundingClientRect(); if(r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) place(); };   /* the page re-fits only when a window was dropped off screen */
    tb.addEventListener("pointermove", mv); tb.addEventListener("pointerup", up); tb.addEventListener("pointercancel", up); tb.addEventListener("lostpointercapture", up);
  }); });
for(const id of Object.keys(RSZ)){ const w = $("#" + id); if(!w) continue; const g = document.createElement("div"); g.className = "grip"; g.title = "Drag to resize. Double-click: normal size"; w.append(g);
  g.addEventListener("dblclick", e => { e.stopPropagation(); delete wsize[id]; LS.set("ra_wsize", wsize); if(winPlain()) tidy(); place(); sizeViz(); stepResized(); });
  g.addEventListener("pointerdown", e => { if(!sizeOn()) return; e.preventDefault(); e.stopPropagation(); g.setPointerCapture(e.pointerId);
    const r = RSZ[id], sx = e.clientX, sy = e.clientY, w0 = WW(id), h0 = WH[id];
    const mv = ev => { let h = h0 + (ev.clientY - sy)/scale, wd = w0 + (ev.clientX - sx)/scale;
      h = Math.max(r.min[1], Math.min(1600, h0 + Math.round((h - h0)/r.st[1])*r.st[1]));
      wd = r.keep ? r.keep(h) : Math.max(r.min[0], Math.min(1600, w0 + Math.round((wd - w0)/r.st[0])*r.st[0]));
      [wd, h] = sizeSnap(id, wd, h, !!r.keep); if(r.keep) wd = r.keep(h);
      wsize[id] = [Math.round(wd), Math.round(h)]; place(true); if(id === "viz") sizeViz(); };
    let done = false;
    const up = () => { if(done) return; done = true; g.removeEventListener("pointermove", mv); g.removeEventListener("pointerup", up); g.removeEventListener("pointercancel", up); g.removeEventListener("lostpointercapture", up); LS.set("ra_wsize", wsize); if(winPlain() && winClash(id)) tidy();   /* grown over a neighbour: the open windows close up in their columns */ place(); sizeViz(); stepResized(); };
    g.addEventListener("pointermove", mv); g.addEventListener("pointerup", up); g.addEventListener("pointercancel", up); g.addEventListener("lostpointercapture", up); }); }
function stepResized(){ try{ if(typeof stp === "object") stp.k = 0; }catch{} }
$$(".win").forEach(w => w.addEventListener("pointerdown", () => focusWin(w)));
addEventListener("resize", () => { place(); sizeViz(); });

/* ================= menus ================= */
/* Every row carries a key (shown in a small box): press it and the row is clicked, a folder opens. Backspace or Esc goes
   back a folder, then closes. So anything is a short run of single keys from a tap of Alt, like a spreadsheet's ribbon.
   A label, tick or note may be a function (read each time the menu draws); a row with stay:true keeps the menu open. */
const menuNow = {
  keys:new Map(), rows:[], idx:-1, back:null, path:[], trail:[],
  anchor:null, shutBy:null, shutAt:0, fromKeyTip:false
};
function menuClose(){
  const m = $("#menu");
  if(m) m.style.display = "none";
  menuNow.keys.clear();
  menuNow.rows = [];
  menuNow.idx = -1;
  menuNow.back = null;
  menuNow.path = [];
  menuNow.trail = [];
  try{ if(tips?.on && tips.scope === "menu") tipClose(); }catch{}
}
function menuSetActive(idx, scroll = true){
  const n = menuNow.rows.length;
  if(!n){ menuNow.idx = -1; return; }
  const next = ((idx % n) + n) % n;
  menuNow.idx = next;
  menuNow.rows.forEach((r, i) => {
    const on = i === next;
    r.classList?.toggle("active", on);
    r.setAttribute?.("aria-selected", on ? "true" : "false");
  });
  if(scroll) menuNow.rows[next]?.scrollIntoView?.({ block:"nearest" });
}
function showMenu(ev, items, back, opts = {}){
  const op = (!menuNow.fromKeyTip && !opts.ignoreShutBy && typeof Element === "function" && ev?.currentTarget instanceof Element) ? ev.currentTarget : null;   /* clicking a menu's own button toggles it closed */
  if(op && !back && menuNow.shutBy === op && performance.now() - menuNow.shutAt < 600){ menuNow.shutBy = null; return; }
  menuNow.shutBy = null;
  ev?.stopPropagation?.();
  const m = $("#menu"); if(!m) return;
  const val = v => typeof v === "function" ? v() : v, used = new Set();
  const ax = Number.isFinite(ev?.clientX) ? ev.clientX : 24, ay = Number.isFinite(ev?.clientY) ? ev.clientY : 24;
  const anchor = { clientX:ax, clientY:ay, stopPropagation(){} };
  const firstHd = Array.isArray(items) ? items.find(it => it && it.hd) : null;
  const rootLabel = firstHd ? (String(val(firstHd.hd) || "MENU").slice(0, 32) || "MENU") : "MENU";
  const path = Array.isArray(opts.path) && opts.path.length ? opts.path.slice() : [rootLabel];
  const trail = Array.isArray(opts.trail) ? opts.trail.slice() : [];
  m.innerHTML = "";
  m.setAttribute?.("role", "menu");
  menuNow.keys.clear();
  menuNow.rows = [];
  menuNow.idx = -1;
  menuNow.back = back || null;
  menuNow.path = path;
  menuNow.trail = trail;
  menuNow.anchor = anchor;
  const row = (cls, text, fn, keyed, opt = {}) => { const d = document.createElement("div"); d.className = cls;
    if(keyed){ const key = [...String(keyed).toUpperCase().replace(/[^A-Z0-9]/g, ""), ..."1234567890ABCDEFGHIJKLMNOPQRSTUVWXYZ"].find(c => !used.has(c)); if(key){ used.add(key); menuNow.keys.set(key, d); const k = document.createElement("b"); k.className = "k"; k.textContent = key; d.appendChild(k); } }
    if(cls.startsWith("mi")){
      if(!opt.noCk){ const ck = document.createElement("span"); ck.className = "ck"; ck.textContent = opt.on ? "✓" : ""; d.appendChild(ck); }
      const ml = document.createElement("span"); ml.className = "ml"; ml.textContent = text; d.appendChild(ml);
      if(opt.note){ const mn = document.createElement("span"); mn.className = "mn"; mn.textContent = opt.note; d.appendChild(mn); }
      if(opt.arrow){ const ar = document.createElement("span"); ar.className = "ar"; ar.textContent = "▸"; d.appendChild(ar); }
      const rowIdx = menuNow.rows.length;
      menuNow.rows.push(d);
      d.dataset.miIdx = String(rowIdx);
      d.setAttribute?.("role", "menuitem");
      d.onpointerenter = () => menuSetActive(rowIdx, false);
      if(opt.isBack) d.dataset.back = "1";
      if(opt.isSub){ d.dataset.sub = "1"; d.setAttribute?.("aria-haspopup", "menu"); }
    } else d.textContent = text;
    if(fn) d.onclick = fn; m.appendChild(d); return d; };
  const x = document.createElement("span"); x.className = "mx"; x.textContent = "×"; x.title = "Close (Esc)"; x.onclick = e => { e?.stopPropagation?.(); menuClose(); }; m.appendChild(x);
  if(path.length > 1){
    const bc = document.createElement("div");
    bc.className = "mbread";
    bc.setAttribute?.("aria-label", "Menu path");
    for(let i = 0; i < path.length; i++){
      if(i > 0){ const sep = document.createElement("span"); sep.className = "mb_sep"; sep.textContent = " > "; bc.appendChild(sep); }
      if(i < path.length - 1){
        const seg = document.createElement("span"); seg.className = "mb_seg"; seg.setAttribute?.("role", "button"); seg.textContent = String(path[i]);
        const targetTrail = trail[i];
        seg.onclick = e => { e?.stopPropagation?.(); targetTrail?.reopen?.(); };
        bc.appendChild(seg);
      } else {
        const cur = document.createElement("span"); cur.className = "mb_cur"; cur.textContent = String(path[i]); bc.appendChild(cur);
      }
    }
    m.appendChild(bc);
  }
  if(back) row("mi nav", "◂ Back", e => { e?.stopPropagation?.(); back(); }, null, { noCk:true, isBack:true });
  for(const it of (items || [])){ if(it.hr){ m.appendChild(document.createElement("hr")); continue; }
    if(it.hd) row("hd", val(it.hd));
    else if(it.sub){
      const subIdx = menuNow.rows.length;
      const reopenParent = () => showMenu(anchor, items, back, { path, trail, focusIdx:subIdx, fromBack:true, ignoreShutBy:true });
      row("mi nav", it.sub, e => { e?.stopPropagation?.(); showMenu(anchor, [{ hd:String(it.sub).toUpperCase() }, ...val(it.items)], reopenParent, { path:[...path, String(it.sub)], trail:[...trail, { label:path[path.length - 1], reopen:reopenParent }], fromSub:true, ignoreShutBy:true }); }, it.sub, { note:val(it.note) || "", arrow:true, isSub:true });
    } else {
      const label = val(it.label), leafIdx = menuNow.rows.length;
      row("mi", label, e => {
        if(it.stay){ e?.stopPropagation?.(); it.fn(); showMenu(anchor, items, back, { path, trail, focusIdx:leafIdx, fromStay:true, ignoreShutBy:true }); }
        else {
          let keepTips = false;
          try{ keepTips = !!(tips?.on && tips.scope === "menu"); }catch{}
          menuClose();
          it.fn();
          try{
            if(keepTips && m.style.display === "block"){
              tips.on = true; tips.scope = "menu"; tips.win = null; tips.prefix = "";
              tipDraw();
            }
          }catch{}
        }
      }, label, { on:!!val(it.on), note:val(it.note) || "" });
    } }
  m.style.display = "block";
  const iw = typeof innerWidth === "number" ? innerWidth : 1280, ih = typeof innerHeight === "number" ? innerHeight : 800;
  const mw = Number.isFinite(m.offsetWidth) ? m.offsetWidth : 280, mh = Number.isFinite(m.offsetHeight) ? m.offsetHeight : 320;
  m.style.left = Math.max(2, Math.min(ax, Math.max(2, iw - mw - 4))) + "px";
  m.style.top = Math.max(2, Math.min(ay, Math.max(2, ih - mh - 4))) + "px";
  if(Number.isInteger(opts.focusIdx) && opts.focusIdx >= 0 && opts.focusIdx < menuNow.rows.length){
    menuSetActive(opts.focusIdx, false);
  } else if(menuNow.rows.length){
    const firstItem = menuNow.rows.findIndex(r => r.dataset?.back !== "1");
    menuSetActive(firstItem >= 0 ? firstItem : 0, false);
  }
  try{ if(tips?.on && tips.scope === "menu") tipDraw(); }catch{}
}
addEventListener("keydown", e => { const m = $("#menu"); if(!m || m.style.display !== "block" || e.ctrlKey || e.metaKey || e.altKey || e.key === "Alt" || isEditableTarget(e.target)) return;
  if(e.key === "Shift") return; e.preventDefault(); e.stopImmediatePropagation();
  const k = e.key.length === 1 ? e.key.toUpperCase() : e.key;
  if(k === "ArrowDown"){ menuSetActive(menuNow.idx < 0 ? 0 : menuNow.idx + 1, true); return; }
  if(k === "ArrowUp"){ menuSetActive(menuNow.idx < 0 ? menuNow.rows.length - 1 : menuNow.idx - 1, true); return; }
  if(k === "Home"){ menuSetActive(0, true); return; }
  if(k === "End"){ menuSetActive(menuNow.rows.length - 1, true); return; }
  if(k === "ArrowRight"){ const cur = menuNow.rows[menuNow.idx]; if(cur?.dataset?.sub === "1") cur.onclick?.({ stopPropagation(){} }); return; }
  if(k === "ArrowLeft"){ if(menuNow.back) menuNow.back(); return; }
  if(k === "Enter" || k === " "){ const cur = menuNow.rows[menuNow.idx >= 0 ? menuNow.idx : 0]; cur?.onclick?.({ stopPropagation(){} }); return; }
  if(k === "Escape" || k === "Backspace"){ if(menuNow.back) menuNow.back(); else menuClose(); return; }
  menuNow.keys.get(k)?.onclick?.({ stopPropagation(){} }); }, true);
/* a long flat menu becomes folders: every heading and the rows under it turn into one folder; rows before the first
   heading or after the last rule stay on the first page */
function menuFolders(items, keep, notes){
  const out = [], tail = []; let cur = null; const last = items.map(i => !!i.hr).lastIndexOf(true);
  items.forEach((it, i) => { if(i > last && last >= 0 && !it.hd) return tail.push(it);
    if(it.hd){ if(keep.includes(it.hd)){ cur = null; out.push(it); } else { cur = { sub:it.name || it.hd[0] + it.hd.slice(1).toLowerCase(), items:[], note:notes?.[it.hd] }; out.push(cur); } return; }
    if(it.hr){ if(!cur && out.length && !out[out.length - 1].hr) out.push(it); return; }
    (cur ? cur.items : out).push(it); });
  while(out.length && out[out.length - 1].hr) out.pop();
  return tail.length ? [...out, { hr:1 }, ...tail] : out;
}
/* Boxes you have found open from the menu without re-typing their codes. Nothing shows before a find. */
function boxRows(){ const f = foundGet(), rows = [];
  if(f["SRCH:bluebox"] || f["BLUE:dial"]) rows.push({ label:"Little Blue Box", note:"MF 2600 Hz", fn:blueBox });
  if(f["SRCH:redbox"]) rows.push({ label:"Red Box", note:"ACTS coins", fn:redBox });
  if(f["SRCH:beigebox"] || f["BEIGE:clips"]) rows.push({ label:"Beige Box", note:"Handset", fn:beigeBox });
  if(f["SRCH:silverbox"]) rows.push({ label:"Silver Box", note:"AUTOVON A–D", fn:silverBox });
  if(f["SRCH:greenbox"]) rows.push({ label:"Green Box", note:"Coin control", fn:greenBox });
  if(f["SRCH:blackbox"]) rows.push({ label:"Black Box", note:"36V Loop Sim", fn:blackBox });
  if(f["SRCH:phreak"]) rows.push({ label:"Bell Phreak Archive & Tone Lab", note:"14 Tones", fn:() => phreakArchive(0) });
  if(f["SRCH:wargames"]) rows.push({ label:"WOPR Terminal (1983)", note:"NORAD", fn:warGames });
  if(f["SRCH:bbs"]) rows.push({ label:"The Phreak's Lounge", note:"2400 BBS", fn:bbsOpen });
  if(f["SRCH:keygen"]) rows.push({ label:"Gibson2Shell Keygen", note:"Chiptune", fn:keygenOpen });
  if(f["SRCH:numbers"]) rows.push({ label:"Numbers Station", note:"Shortwave", fn:numbersOpen });
  if(f["SRCH:808"]) rows.push({ label:"TR-808 Drumbox", note:"16-step", fn:drumboxOpen });
  if(f["SRCH:synth"]) rows.push({ label:"VL-100 Poly-Synth", note:"Keys + Riffs", fn:synthOpen });
  if(f["SRCH:virtualpiano"]) rows.push({ label:"VirtualPiano + MIDI Stage", note:"88-Key + MIDI", fn:virtualPianoOpen });
  if(f["SRCH:arcade"]) rows.push({ label:"Breakout 1978", note:"Arcade", fn:arcadeOpen });
  if(f["SRCH:acid"]) rows.push({ label:"TB-303 Acid XY Pad", note:"Resonant Synth", fn:acidOpen });
  if(f["SRCH:simon"]) rows.push({ label:"Neon Simon 1978", note:"Tone Memory", fn:simonOpen });
  if(f["SRCH:songless"]) rows.push({ label:"Dayless Buzz-In", note:"Real Audio + Synths", fn:() => songlessOpen(null, { stage:true }) });
  if(f["SRCH:trivia"]) rows.push({ label:"DayTrivia Showdown", note:"40 Qs + Ear Test", fn:() => triviaOpen({ stage:true }) });
  if(f["SRCH:jeopardy"]) rows.push({ label:"Daypardy! Party Board", note:"90 Cats · 1,350 Qs", fn:() => jeopardyOpen("classic", { fresh:true, stage:true }) });
  if(f["SRCH:whoseline"]) rows.push({ label:"Day's Line & Piano Hoedown", note:"Improv + Piano", fn:() => whoselineOpen("hoedown", { stage:true }) });
  if(f["SRCH:daycut"] && typeof daycutOpen === "function") rows.push({ label:"DayCut! Save-One-Track", note:"Eliminate & Duel", fn:() => daycutOpen({ stage:true }) });
  if(f["SRCH:snake"]) rows.push({ label:"Neon Snake 1979", note:"Arcade", fn:snakeOpen });
  if(f["SRCH:metronome"]) rows.push({ label:"Tap BPM Metronome", note:"Studio Clock", fn:metronomeOpen });
  if(f["SRCH:weird"]) rows.push({ label:"Weird Machines Lab", note:"Polyglot + BF", fn:() => weirdLabOpen(0) });
  if(f["SRCH:theglow"] || f["STEP:glow"]) rows.push({ label:"The Glow (Toggle Ki)", note:"Golden Ember FX", fn:glowToggle });
  return rows; }
let quietUi = !!LS.get("ra_quiet_ui");
const MAIN_SURFACED_BOXES = new Set([
  "VirtualPiano + MIDI Stage", "Dayless Buzz-In", "DayTrivia Showdown",
  "Daypardy! Party Board", "Day's Line & Piano Hoedown", "DayCut! Save-One-Track", "Neon Snake 1979",
  "Tap BPM Metronome", "Bell Phreak Archive & Tone Lab", "Black Box", "Weird Machines Lab",
  "TR-808 Drumbox", "VL-100 Poly-Synth", "TB-303 Acid XY Pad"
]);
function openMenu(ev){
  const tfx = k => () => { fx[k] = !fx[k]; LS.set("ra_fx", fx); paintWear(); }, w = (label, id, note) => ({ label, note, fn:() => showWin(id), on:() => !!vis[id], stay:true });
  const left = sleepAt ? Math.max(1, Math.round((sleepAt - Date.now())/60000)) : 0;
  const secretBoxes = boxRows().filter(b => !MAIN_SURFACED_BOXES.has(b.label));
  const srcNote = loc.on ? "Local file" : srcMode === "tab" ? "Tab audio" : srcMode === "mic" ? "Mic" : "Stand-in";
  const bgNote = ((typeof cyber === "object" && cyber?.on) ? "3D Gibson" : mgb.on ? mgb.name : ph.on ? "Photos" : "MilkDrop") + (wall ? " · wall" : "");
  const themeGroups = [
    ["Dark & Neon", ["steel","outrun","vapor","noir","toxic","abyss","synthsunset","dracula"]],
    ["Hardware & CRT", ["amber","phosphor","vfd","minidisc","cassette","tr808","nomad","solarized","gruvbox"]],
    ["Light & Retro", ["daycast","beige","paper","dmg","snes","candy"]],
    ["Pride & Adaptive", ["pride","trans","chameleon"]]
  ];
  const listedThemes = new Set(themeGroups.flatMap(([, ks]) => ks));
  const extraThemes = Object.keys(THEMES).filter(k => !listedThemes.has(k));
  if(extraThemes.length) themeGroups[0][1].push(...extraThemes);
  const mkThemeRows = ks => ks.filter(k => THEMES[k]).map(k => ({ label:THEMES[k].name, fn:() => { applyTheme(k); themeHello(); }, on:() => !skin.on && k === themeName, stay:true }));
  const studioItems = [
    ...(typeof virtualPianoOpen === "function" ? [
      { label:"Piano & MIDI Studio", note:"88-Key", fn:virtualPianoOpen },
      { label:"Start Disklavier Recital", fn:() => { virtualPianoOpen(); vpStartRecital?.().catch(() => {}); } }
    ] : []),
    ...(typeof dayGrooveOpen === "function" ? [{ label:"DayGroove! Studio (808+303+Synth)", note:"Live Groovebox", fn:() => dayGrooveOpen("jam") }] : []),
    ...(typeof mugenStudioOpen === "function" ? [{ label:"M.U.G.E.N. Stage Studio", fn:mugenStudioOpen }] : []),
    ...(typeof photoStudioOpen === "function" ? [{ label:"Photos & Scrapbook Studio", fn:photoStudioOpen }] : []),
    ...(typeof photoPrepOpen === "function" ? [{ label:"DayPrep · Convert Scrapbook Media", fn:() => photoPrepOpen() }] : []),
    ...(typeof songKitOpen === "function" ? [{ label:"DayKit · Song Kit (SM / UltraStar / Memories)", fn:() => songKitOpen(typeof S === "object" ? S.track?.uri : "") }] : []),
    ...(typeof metronomeOpen === "function" ? [{ label:"Tap BPM Metronome", fn:metronomeOpen }] : [])
  ];
  const retroVaultItems = [
    ...(typeof phreakArchive === "function" ? [{ label:"Bell Phreak Archive", fn:() => phreakArchive(0) }] : []),
    ...(typeof blackBox === "function" ? [{ label:"Black Box Sim", fn:blackBox }] : []),
    ...(typeof weirdLabOpen === "function" ? [{ label:"Weird Machines Lab", fn:() => weirdLabOpen(0) }] : []),
    ...(typeof snakeOpen === "function" ? [{ label:"Neon Snake 1979", fn:snakeOpen }] : []),
    ...(typeof demoRideStart === "function" ? [{ hr:1 }, { label:"Demo Showcase Tour", note:(typeof DEMO_RIDE_ACTS !== "undefined" ? DEMO_RIDE_ACTS.length : 12) + " Acts", fn:() => demoRideStart() }] : []),
    ...(secretBoxes.length ? [{ hr:1 }, { hd:"UNLOCKED SECRET BOXES" }, ...secretBoxes] : [])
  ];
  const favLoaded = typeof S === "object" && S?.track && !(typeof isSpoilerMasked === "function" && isSpoilerMasked()) && (typeof isTrackFavorited === "function" || typeof toggleLike === "function");
  const curFav = favLoaded ? (typeof isTrackFavorited === "function" ? isTrackFavorited(S.track) : !!liked.get(S.track.uri)) : false;
  const items = [
    { hd:"DAYAMP" },
    ...(idle ? [{ label:"✕ Exit TV Mode (Esc)", fn:() => idleSet(false) }, { hr:1 }] : []),
    ...(typeof partyStageOn === "function" && partyStageOn() ? [{ label:"✕ Exit Game Show Stage (Esc)", fn:() => partyStageSet(false) }, { hr:1 }] : []),
    ...(typeof sngStageOn === "function" && sngStageOn() ? [{ label:"✕ Exit Sing Stage (Esc)", fn:() => setSingStage(false) }, { hr:1 }] : []),
    ...(typeof cyber === "object" && cyber.on ? [{ label:"✕ Logout of Gibson (Hack the Planet)", fn:() => { if(typeof cyberOff === "function"){ cyberOff(); flash("Logged out of the Gibson", true); } } }, { hr:1 }] : []),
    ...(favLoaded ? [{ label:curFav ? "♥ Remove from Favorites" : "♡ Save to Favorites", note:"L", on:curFav, fn:() => { if(typeof toggleTrackFavorite === "function") toggleTrackFavorite(S.track); else if(typeof toggleLike === "function") toggleLike(); } },
      ...(typeof openAddToPlaylistPopover === "function" ? [{ label:"＋ Add to Playlist…", fn:() => openAddToPlaylistPopover(S.track) }] : []),
      { hr:1 }] : []),
    { sub:"Audio & Files", note:srcNote, items:[
      { hd:"VISUALIZER AUDIO" },
      { label:srcMode === "tab" ? "Stop following tab audio" : "Follow tab audio (real sound)…", on:srcMode === "tab", fn:() => setSource(srcMode === "tab" ? "synth" : "tab") },
      { label:srcMode === "mic" ? "Stop following microphone" : "Follow room microphone…", on:srcMode === "mic", fn:() => setSource(srcMode === "mic" ? "synth" : "mic") },
      ...(typeof setMicBoost === "function" ? [{ label:"Room Mic preamp boost", note:() => (typeof micBoost === "number" ? micBoost : 2.2).toFixed(1) + "x", stay:true, fn:() => setMicBoost((typeof micBoost === "number" ? micBoost : 2.2) >= 3.8 ? 1.0 : Math.round(((typeof micBoost === "number" ? micBoost : 2.2) + .6)*10)/10) }] : []),
      ...(typeof tapBeatSync === "function" ? [{ label:"Tap Beat to lock BPM (works on headphones!)", note:() => (typeof lockedBpm === "number" && lockedBpm ? lockedBpm + " BPM" : ""), stay:true, fn:tapBeatSync }] : []),
      { label:"Stand-in beat (synthetic)", on:srcMode === "synth" && !loc.on, fn:() => setSource("synth") },
      { hr:1 }, { hd:"LOCAL FILES (THIS PC)" },
      { label:"Play audio files…", fn:() => locPick(false) },
      { label:"Play a folder…", fn:() => locPick(true) },
      ...(loc.q.length ? [{ label:"Add files to queue…", fn:() => locPick(false, true) }] : []),
      ...(loc.on ? [{ label:"Switch back to Spotify", fn:() => { locOff(); flash("Back to Spotify"); } }] : [])
    ] },
    { sub:"Themes & Skins", note:skin.on ? skin.name : THEMES[themeName]?.name, items:[
      { hd:"THEMES" },
      ...themeGroups.map(([gName, gKeys]) => ({ sub:gName, note:() => !skin.on && gKeys.includes(themeName) ? THEMES[themeName]?.name : "", items:mkThemeRows(gKeys) })),
      { hr:1 }, { hd:"CLASSIC SKINS (.WSZ)" },
      { label:skin.on ? "Unload skin (" + skin.name + ")" : "Load .wsz skin file…", note:"or drop on window", fn:skinPick, on:skin.on },
      { label:"Browse Winamp Skin Museum ↗", fn:() => { const a = document.createElement("a"); a.href = "https://skins.webamp.org/"; a.target = "_blank"; a.rel = "noopener"; a.click(); } },
      { label:"Classic 3-window stack", fn:() => setClassic(!classic), on:classic },
      { hr:1 },
      { sub:"Loadouts", note:() => loAll().length || "", items:loRows }
    ] },
    { sub:"Visuals & TV", note:bgNote, items:[
      ...(hasMod("milkdrop") ? [...bgItems(),
      ...(typeof vizSurf === "object" && typeof vizSurfSet === "function" ? [{ hr:1 }, { label:() => "Channel Surf: " + (vizSurf.on ? "ON (" + (typeof vizSurfEveryLabel === "function" ? vizSurfEveryLabel() : vizSurf.every) + ")" : "OFF"), on:() => !!vizSurf.on, stay:true, fn:() => vizSurfSet(!vizSurf.on, { immediate: !vizSurf.on }) }] : []),
      ...(typeof mugenSetBuddies === "function" ? [{ label:"M.U.G.E.N. Fighters Everywhere", note:() => (typeof mgb === "object" && mgb.buddies) ? "ON" : "OFF", on:() => typeof mgb === "object" && !!mgb.buddies, stay:true, fn:() => mugenSetBuddies(!(typeof mgb === "object" && mgb.buddies)) }] : []),
      { sub:"DayAmp Custom Presets", note:"3 built-in", items:Object.keys(typeof DAYAMP_CUSTOM_PRESETS === "object" ? DAYAMP_CUSTOM_PRESETS : {}).map(nm => ({ label:nm, on:() => presetNames[pIdx] === nm, fn:async () => { showWin("viz", true); await initViz(); setPresetByName(nm, 1.8); } })) },
      { sub:"MilkDrop Engine", items:[
        { label:"Reset slow-preset marks", note:() => pace.fail.size ? pace.fail.size + " marked" : "all fast", stay:true, fn:() => { pace.fail.clear(); LS.del("ra_pace2"); pace.name = null; flash("Every preset gets a fresh try at full speed"); } },
        { label:"Force every display frame", note:() => viz && pace.hz ? Math.round(pace.hz/pace.every) + "/" + Math.round(pace.hz) + " fps" : "", stay:true, fn:() => { vizFull = !vizFull; LS.set("ra_vfull", vizFull); flash(vizFull ? "MilkDrop on every frame" : "MilkDrop at the fastest even rate"); }, on:() => vizFull },
        { label:"Un-ban MilkDrop presets", note:() => pban.size ? String(pban.size) : "none", stay:true, fn:() => { pban.clear(); LS.set("ra_pban", []); flash("Un-banned all MilkDrop presets"); } },
        { label:"Import stars from StepGen…", note:() => pfav.size + " ★", fn:importStars }
      ] },
      { hr:1 }] : []), { hd:"DISPLAY & TV MODE" },
      { label:idle ? "Exit TV Mode" : "Enter TV Mode now", note:"Shift+T", fn:toggleTV },
      { label:() => "TV auto-idle: " + idleLabel(), fn:() => { const opts = [0, 30000, 60000, 180000, 300000], i = opts.indexOf(idleMs); setIdleMs(opts[(i + 1) % opts.length]); }, on:() => idleMs > 0, stay:true },
      { label:"Keep screen awake while open", fn:() => setStayAwake(!stayAwake), on:() => stayAwake, stay:true },
      { label:"Streamer mode (hide URL)", fn:() => { streamer = !streamer; LS.set("ra_stream", streamer); flash(streamer ? "Streamer mode on — the address stays hidden" : "Streamer mode off"); }, on:() => streamer, stay:true }
    ] },
    { sub:"Windows", note:() => IDS.filter(i => !!$("#" + i) && vis[i]).length + " open", items:[
      { hd:"WINDOWS" },
      ...(hasMod("milkdrop") ? [w("Visuals (MilkDrop, M.U.G.E.N., Photos)", "viz", "M")] : []),
      w("Playlist", "pl"),
      w("Equalizer", "eq"),
      ...(hasMod("discovery") ? [w("Album Art", "art"), w("Lyrics", "lyr", "Y")] : []),
      ...(hasMod("steps") ? [w("Step Stream (rhythm game)", "stp")] : []),
      ...(hasMod("sing") ? [w("Sing (pitch game)", "sng")] : []),
      ...(hasMod("discovery") ? [w("Chrono Tuner (years)", "tun"), w("Noise Atlas (genres)", "atl", "G")] : []),
      ...($("#amap") ? [w("Area Map (secrets)", "amap")] : []),
      { hr:1 }, { hd:"LAYOUT" },
      { sub:"Layout Presets", items:Object.keys(LAYOUT_PRESETS).map(k => ({ label:LAYOUT_PRESETS[k].name, fn:() => applyLayout(k) })) },
      { label:"Always-on-top Mini Player", fn:miniPlayer, on:!!pip },
      { label:"Line up windows", fn:lineUp },
      { label:"Reset default layout", note:"Home", fn:resetLayout }
    ] },
    ...((hasMod("discovery") || hasMod("sing")) ? [{ sub:"Lyrics & Sing", note:kara ? "Karaoke on" : "", items:[
      ...(hasMod("discovery") ? [{ hd:"KARAOKE OVER WALLPAPER" }, ...karaRows(), { hr:1 }, { hd:"LYRIC TIMING" }, ...karaTiming()] : []),
      ...(hasMod("sing") ? [{ hr:1 }, { hd:"SING" }, { label:"Sing this song (mic on)", fn:singStart }, { sub:"Sing settings", items:singItems() }] : [])
    ] }] : []),
    ...((hasMod("party") || hasMod("sing")) ? [{ sub:"Games & Party", items:[
      ...(typeof daycutOpen === "function" ? [{ label:"DayCut! (Songs, TV, Movies & Games)", note:"Eliminate", fn:() => daycutOpen({ stage:true }) }] : []),
      ...(typeof whoselineOpen === "function" ? [{ label:"It's Day's Line Anyway! & Hoedown", fn:() => whoselineOpen("hoedown", { stage:true }) }] : []),
      ...(typeof jeopardyOpen === "function" ? [{ label:"Daypardy!", note:"1,350 Qs", fn:() => jeopardyOpen("classic", { fresh:true, stage:true }) }] : []),
      ...(typeof songlessOpen === "function" ? [{ label:"Dayless Buzz-In", fn:() => songlessOpen(null, { stage:true }) }] : []),
      ...(typeof triviaOpen === "function" ? [{ label:"DayTrivia Showdown", fn:() => triviaOpen({ stage:true }) }] : []),
      ...(typeof mugenArcadeSelectOpen === "function" ? [{ label:"DayFight! Arcade & Character Select", note:"M.U.G.E.N.", fn:() => mugenArcadeSelectOpen() }] : []),
      ...(hasMod("sing") ? [{ hr:1 },
        ...(typeof setSingStage === "function" ? [{ label:(typeof sngStageOn === "function" && sngStageOn()) ? "✕ Exit Sing Stage" : "Sing Stage", fn:() => setSingStage(!(typeof sngStageOn === "function" && sngStageOn())) }] : []),
        ...((typeof singFreeStart === "function" || typeof singVoteOpen === "function") ? [{ sub:"Sing Modes & Voting", items:[
          ...(typeof singFreeStart === "function" ? [{ label:"Just Sing-Along", fn:() => { if(typeof setSingStage === "function") setSingStage(true); singFreeStart(true); } }] : []),
          ...(typeof singVoteOpen === "function" ? [{ label:"Vote: Best Singer", fn:() => singVoteOpen() }] : [])
        ] }] : [])
      ] : []),
      { hr:1 },
      { label:"Play on Discord (Invite Guide)", fn:discordPartyOpen }
    ] }] : []),
    ...(studioItems.length ? [{ sub:"Piano & Studios", items:studioItems }] : []),
    { sub:"Effects & Timer", note:left ? left + "m left" : sleepEnd ? "end of track" : "", items:[
      { hd:"EFFECTS" },
      { label:"Windows wobble to bass", fn:tfx("wobble"), on:() => !!fx.wobble, stay:true },
      { label:"Shake player to shuffle", fn:tfx("shake"), on:() => !!fx.shake, stay:true },
      { label:"Button wear patina", fn:tfx("patina"), on:() => !!fx.patina, stay:true },
      { label:"Polish buttons (reset wear)", fn:() => { for(const k in wear) delete wear[k]; LS.set("ra_wear", wear); paintWear(); flash("Buttons polished"); } },
      { hr:1 }, { hd:"SLEEP TIMER" + (left ? " · " + left + " MIN LEFT" : "") },
      { label:"Off", fn:() => setSleep(0), on:!sleepAt && !sleepEnd },
      ...[15, 30, 60].map(m => ({ label:m + " minutes", fn:() => setSleep(m) })),
      { label:"After this track ends", fn:() => setSleep("end"), on:sleepEnd }
    ] },
    ...((!quietUi && retroVaultItems.length) ? [{ sub:"Retro Vault", note:secretBoxes.length ? String(secretBoxes.length) : "", items:retroVaultItems }] : []),
    { hr:1 },
    { label:"Jump to…", note:"J", fn:openJump },
    { label:"Settings…", note:",", fn:() => openSettings() },
    { sub:"Help & Shortcuts", items:[
      { label:"Keyboard shortcuts…", note:"?", fn:showKeys },
      { label:"How do I…?", fn:showHow },
      { label:"Welcome card…", fn:showHello },
      { label:"Noise Atlas & credits…", fn:showCredits },
      ...(faqOn() ? [{ hr:1 }, { label:"Cheats & secrets (gamefaqs.txt)…", fn:cheatOpen }] : [])
    ] },
    { label:"Spotify Setup…", fn:() => showSetup() }
  ];
  showMenu(ev, items);
}
$("#c_o").onclick = openMenu; $("#m_opt").onclick = openMenu;
document.addEventListener("pointerdown", e => {
  if((typeof tips === "object" && tips?.self) || menuNow.fromKeyTip) return;
  const m = $("#menu"); if(!m || e.target?.closest?.("#menu")) return;
  if(m.style.display === "block"){ menuNow.shutBy = e.target?.closest?.("[id]") || null; menuNow.shutAt = performance.now(); menuClose(); } });
document.addEventListener("contextmenu", e => { if(isEditableTarget(e.target)) return; e.preventDefault();
  if(e.target.id === "atlas") return atlasMenu(e);
  if(e.target.id === "stpcv") return stepSetup(e);
  if(e.target.closest?.("#marq,#cover")) return nowMenu(e);
  const row = e.target.closest?.("#list .row"); row ? rowMenu(e, +row.dataset.i) : openMenu(e); });
function nowMenu(ev){ if(isSpoilerMasked()) return openMenu(ev); const t = S.track; if(!t) return openMenu(ev); const isTrack = t.uri?.startsWith("spotify:track:");
  const favOn = typeof isTrackFavorited === "function" ? isTrackFavorited(t) : (t.local ? (typeof locIsFav === "function" && locIsFav(t)) : !!liked.get(t.uri));
  showMenu(ev, [ { hd:(t.artists + " – " + t.name).toUpperCase().slice(0, 60) },
    ...(t.local ? [
      { label:favOn ? "♥ Remove from Local Favorites" : "♡ Save to Local Favorites", on:favOn, fn:() => { if(typeof toggleTrackFavorite === "function") toggleTrackFavorite(t); else if(typeof toggleLike === "function") toggleLike(t.uri); } },
      ...(typeof plShowTrackInfo === "function" ? [{ label:"Track Info & Tags…", fn:() => plShowTrackInfo(t) }] : []),
      ...(typeof songKitOpen === "function" ? [{ label:"DayKit · Song Kit…", fn:() => songKitOpen(t.uri, t) }] : []),
      ...(typeof photoPrepOpen === "function" ? [{ label:"DayPrep · Media Prep…", fn:() => photoPrepOpen() }] : [])
    ] : []),
    ...(isTrack ? [{ label: favOn ? "♥ Remove from Liked Songs" : "♡ Save to Liked Songs", on:favOn, fn:() => { if(typeof toggleTrackFavorite === "function") toggleTrackFavorite(t); else toggleLike(); } }] : []),
    ...(typeof openAddToPlaylistPopover === "function" ? [{ label:"＋ Add to Playlist…", fn:() => openAddToPlaylistPopover(t) }] : []),
    ...(t.albumId ? [{ label:"Go to album" + (t.album ? ": " + t.album.slice(0, 40) : ""), fn:() => { showWin("pl", true); openAlbum(t.albumId); } }] : []),
    ...(t.artistId ? [{ label:"More from " + t.artistName, fn:() => { showWin("pl", true); openArtist(t.artistId, t.artistName); } }] : []),
    { label:"Show lyrics", fn:() => showWin("lyr", true) },
    ...(!t.local ? [{ label:"Find this artist on the Noise Atlas", fn:() => { showWin("atl", true); updateHere(true); } }] : []),
    ...(isTrack ? [{ hr:1 }, { label:"Copy Spotify link", fn:() => copyLink({ kind:"track", id:t.id }) }] : []) ]); }
$("#marq").onclick = () => { if(!isSpoilerMasked()) moreFrom(); }; $("#marq").style.cursor = "pointer"; $("#marq").title = "Click for more from this artist · right-click for song options";
function showKeys(){
  resetBonusCleanup(null);
  const K = [["Z X C V B","previous · play · pause · stop · next"],["Space","play / pause"],["← →","seek 5 seconds"],["↑ ↓","volume"],["S / R","shuffle / repeat"],["L","favorite / save current track (Menu · Playlist · Party)"],
    ["J","Jump to anything (windows, tracks, studios, Channel Surf, themes, years, genres, boxes)"],[" , ","open Settings dialog"],["Shift+T","enter / exit TV Mode (inside TV: A art · L lyrics · B wand · F fullscreen · Esc exit)"],
    ["F","Game Show Stage Mode (inside Party Games; Esc exits Stage, Up/Down keep volume)"],
    ["Q","show the queue"],["/","jump to search / filter"],["Y","lyrics window"],["K","karaoke over the wallpaper"],["M","Visuals window (MilkDrop, M.U.G.E.N., Photos)"],["G","Noise Atlas genre map"],["[ ]","previous / next active visual (MilkDrop preset, M.U.G.E.N. stage, or Photo)"],["T","next theme"],["Home","default window layout"],
    ["Ctrl+D","size: fit to screen / 1x / 2x"],["Swipe (touch)","horizontal swipe on the Visuals viewport or fullscreen backdrop steps presets, stages, or photos"],["Menu (O) / Right-click","themes & skins, Visuals & TV (Channel Surf), Studios, Mini Player, Sleep Timer, or track actions"],["Click the song title","options for what's playing"],["Mouse wheel","on the main window: volume · on the year dial: change year"],["Double-click a title bar","roll a window up or down"],["Esc","close menus, Arrange Mode, and dialogs"],["Alt","tap it: KeyTips appear on windows, menus, dialogs & stage HUDs — press a key to trigger"],["?","this list"]];
  $("#setup .h").textContent = "DayAmp — keyboard shortcuts";
  $("#setupBody").innerHTML = "<table>" + K.map(([a,b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join("") + `</table><div style="margin-top:10px"><button id="cl">Close</button></div>`;
  $("#cl").onclick = () => { $("#setupBody").innerHTML = ""; $("#setup").classList.remove("show"); }; $("#setup").classList.add("show");
}

/* ================= key tips (tap Alt, like a spreadsheet's ribbon) =================
   Tap Alt alone: windows, active menus/submenus, modal dialogs, or stage HUDs show KeyTips.
   Press a key to drill, click, focus inputs/selects, or open submenus; Esc/Backspace goes back. */
const TIP_WINS = { main:"M", eq:"E", pl:"P", viz:"V", tun:"T", art:"A", lyr:"L", sng:"I", atl:"N", stp:"S" }, TIP_POOL = "1234567890ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const TIP_SEL = '.tog,.tr,.tbtn,#clutter span,button,[role="button"],input:not([type="hidden"]),select,textarea,summary,a[href],.oicchip,.dx';
const tips = { on:false, scope:"wins", win:null, prefix:"", map:new Map(), prefixes:new Set(), altAlone:false, self:false };
const tipSeen = el => {
  if(!el || el.isConnected === false || el.disabled || el.hidden || el.getAttribute?.("aria-disabled") === "true" || el.closest?.("[hidden],[inert]")) return null;
  const cs = typeof getComputedStyle === "function" ? getComputedStyle(el) : null;
  if(cs && (cs.display === "none" || cs.visibility === "hidden" || cs.pointerEvents === "none")) return null;
  const r = el.getBoundingClientRect?.();
  const iw = typeof innerWidth === "number" ? innerWidth : 1280, ih = typeof innerHeight === "number" ? innerHeight : 800;
  if(!r || r.width <= 2 || r.height <= 2 || r.bottom <= 0 || r.right <= 0 || r.top >= ih || r.left >= iw) return null;
  const vx0 = Math.max(0, r.left), vx1 = Math.min(iw, r.right), vy0 = Math.max(0, r.top), vy1 = Math.min(ih, r.bottom);
  if(vx1 - vx0 <= 2 || vy1 - vy0 <= 2) return null;
  if(typeof document !== "undefined" && typeof document.elementFromPoint === "function"){
    const hit = document.elementFromPoint((vx0 + vx1) / 2, (vy0 + vy1) / 2);
    if(hit && hit !== el && !el.contains?.(hit)) return null;
  }
  return r;
};
function tipLabelFor(el){
  if(!el) return "";
  const aria = el.getAttribute?.("aria-label") || "";
  let selTxt = "";
  if(el.tagName === "SELECT" && el.options && Number.isInteger(el.selectedIndex) && el.selectedIndex >= 0){
    selTxt = el.options[el.selectedIndex]?.textContent || "";
  }
  const idRaw = String(el.id || "").replace(/^(vp|wl|jp|sl|tr|tv|pg|st|s|t|a|v|l|m|c)_/i, "");
  return [aria, selTxt, el.tagName === "SELECT" ? "" : el.textContent, el.title, el.placeholder, idRaw]
    .map(s => String(s || "").trim())
    .filter(Boolean)
    .join(" ")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}
function tipQueryControls(root){
  if(!root || typeof root.querySelectorAll !== "function") return [];
  const seen = new Set(), out = [];
  for(const el of root.querySelectorAll(TIP_SEL)){
    if(seen.has(el)) continue;
    seen.add(el);
    if(el.classList?.contains("vp_k") || (el.tagName === "BUTTON" && el.closest?.("#wl_piano"))) continue;
    if(!tipSeen(el)) continue;
    out.push(el);
  }
  return out;
}
function tipAssignKeys(els){
  if(!Array.isArray(els) || !els.length) return [];
  const isPri = el => {
    const t = String(el.tagName || "").toUpperCase();
    return t === "INPUT" || t === "SELECT" || t === "TEXTAREA" || el.id === "cl" || el.classList?.contains("dx") || !!el.closest?.(".tabs,#pg_stage_bar");
  };
  const ordered = els.map((el, i) => ({ el, i, pri:isPri(el) ? 0 : 1 })).sort((a, b) => a.pri - b.pri || a.i - b.i);
  const needChord = els.length > TIP_POOL.length;
  const singlePool = needChord ? "1234567890ABCDEFGHIJKLMNOPQRSTUVWX" : TIP_POOL;
  const used = new Set(), chordPool = [];
  if(needChord) for(const p of ["Y", "Z"]) for(const c of TIP_POOL) chordPool.push(p + c);
  let chordIdx = 0;
  const assigned = new Array(els.length);
  for(const { el, i } of ordered){
    let key = "";
    const lbl = tipLabelFor(el);
    for(const c of lbl){
      if(singlePool.includes(c) && !used.has(c)){ key = c; break; }
    }
    if(!key) key = [...singlePool].find(c => !used.has(c)) || "";
    if(key){ used.add(key); }
    else if(chordIdx < chordPool.length){ key = chordPool[chordIdx++]; }
    if(key) assigned[i] = { el, key };
  }
  return assigned.filter(Boolean);
}
function tipDetectScope(){
  if($("#menu")?.style?.display === "block") return "menu";
  if($("#setup")?.classList?.contains("show")) return "modal";
  if(typeof idle === "boolean" && idle) return "tv";
  if(typeof vpSt === "object" && vpSt?.stage && $("#vp_stage_layer")) return "vpstage";
  if(typeof sngStageOn === "function" && sngStageOn() && $("#sngov")) return "sngstage";
  if(typeof fsHudActive === "function" && fsHudActive()) return "fill";
  return "wins";
}
function tipDraw(){
  const host = $("#tips"); if(!host) return;
  host.textContent = "";
  tips.map.clear();
  tips.prefixes.clear();
  tips.scope = tipDetectScope();
  if(tips.scope !== "wins") tips.win = null;
  let items = [];
  if(tips.scope === "menu"){
    const m = $("#menu");
    if(m && !m._tipScrollBound){
      m._tipScrollBound = true;
      m.addEventListener?.("scroll", () => { if(tips.on && tips.scope === "menu") tipDraw(); }, { passive:true });
    }
    const mr = m?.getBoundingClientRect?.();
    for(const [key, el] of menuNow.keys){
      const r = tipSeen(el);
      if(!r) continue;
      if(mr && mr.height > 8 && (r.bottom <= mr.top + 4 || r.top >= mr.bottom - 4)) continue;
      items.push({ el, key, inMenu:true });
    }
  } else if(tips.scope === "modal"){
    items = tipAssignKeys(tipQueryControls($("#setup .dlg") || $("#setup")));
  } else if(tips.scope === "tv"){
    if(tips.on && typeof tvHudWake === "function") tvHudWake(8000);
    items = tipAssignKeys(tipQueryControls($("#tvhud")));
  } else if(tips.scope === "vpstage"){
    items = tipAssignKeys(tipQueryControls($("#vp_stage_layer .vp_st_bar") || $("#vp_stage_layer")));
  } else if(tips.scope === "sngstage"){
    items = tipAssignKeys(tipQueryControls($("#sngov")));
  } else if(tips.scope === "fill"){
    if(tips.on && typeof fsHudShow === "function") fsHudShow(true);
    items = tipAssignKeys(tipQueryControls($("#fs_hud")));
  } else {
    if(tips.win){
      const wEl = $("#" + tips.win);
      if(!wEl || (tips.win !== "main" && !vis[tips.win])) tips.win = null;
    }
    if(!tips.win){
      items = Object.keys(TIP_WINS).filter(id => !!$("#" + id)).map(id => ({ el:$("#" + id + " .tb") || $("#" + id), key:TIP_WINS[id], id, hidden:id !== "main" && !vis[id] }));
      if(vis.amap && $("#amap")) items.push({ el:$("#amap .tb") || $("#amap"), key:"C", id:"amap", hidden:false });
    } else {
      items = tipAssignKeys(tipQueryControls($("#" + tips.win)));
    }
  }
  for(const it of items){
    tips.map.set(it.key, it);
    if(it.key.length > 1) tips.prefixes.add(it.key[0]);
  }
  if(tips.prefix && !tips.prefixes.has(tips.prefix)) tips.prefix = "";
  const iw = typeof innerWidth === "number" ? innerWidth : 1280, ih = typeof innerHeight === "number" ? innerHeight : 800;
  for(const it of items){
    if(it.hidden) continue;
    if(tips.prefix && !it.key.startsWith(tips.prefix)) continue;
    const r = tipSeen(it.el); if(!r) continue;
    const b = document.createElement("b");
    if(tips.prefix){ b.textContent = it.key.slice(tips.prefix.length); b.className = "pref"; }
    else { b.textContent = it.key; if(it.key.length > 1) b.className = "pref"; }
    const bx = it.inMenu ? Math.max(2, Math.min(r.left + 6, Math.max(2, iw - 28))) : Math.max(2, Math.min(r.left - 3, Math.max(2, iw - 28)));
    const by = it.inMenu ? Math.max(2, Math.min(r.top + Math.max(0, (r.height - 14)/2), Math.max(2, ih - 36)))
      : Math.max(2, Math.min(r.top - ((tips.win || tips.scope !== "wins") && r.height < 20 ? 12 : 5), Math.max(2, ih - 36)));
    b.style.left = bx + "px"; b.style.top = by + "px";
    host.appendChild(b);
  }
  const bar = document.createElement("div"); bar.className = "bar";
  if(tips.prefix){
    bar.textContent = "Prefix " + tips.prefix + " - press second key - Esc: back - Alt: close";
  } else if(tips.scope === "menu"){
    const trailTxt = menuNow.path.length ? menuNow.path.join(" > ") + " - " : "";
    bar.textContent = trailTxt + "Key or Arrows + Enter - Left/Esc: back - Alt: close";
  } else if(tips.scope === "modal"){
    const h = ($("#setup .h")?.textContent || "Dialog").trim();
    const pHint = tips.prefixes.size ? " (" + [...tips.prefixes].join("/") + "+key for extra)" : "";
    bar.textContent = h + " - Press key to click/focus" + pHint + " - Esc/Alt: close";
  } else if(tips.scope === "tv"){
    bar.textContent = "TV HUD - Press key to click - Esc/Alt: close";
  } else if(tips.scope === "vpstage"){
    bar.textContent = "Piano Stage - Press key to click/focus - Esc/Alt: close";
  } else if(tips.scope === "sngstage"){
    bar.textContent = "Sing Stage - Press key to click - Esc/Alt: close";
  } else if(tips.scope === "fill"){
    bar.textContent = "Fullscreen HUD - Press key to click - Esc/Alt: close";
  } else if(tips.win){
    const pHint = tips.prefixes.size ? " (" + [...tips.prefixes].join("/") + "+key for extra)" : "";
    bar.textContent = tips.win.toUpperCase() + " - Press key to click/focus" + pHint + " - Esc: back - Alt: close";
  } else {
    const closed = items.filter(i => i.hidden).map(i => i.key + " " + i.id.toUpperCase()).join(" | ");
    bar.textContent = "Press a window key - O: main menu" + (closed ? " - closed: " + closed : "") + " - Alt or Esc: close";
  }
  host.appendChild(bar); host.classList.add("show");
}
function tipClose(){
  tips.on = false; tips.scope = "wins"; tips.win = null; tips.prefix = "";
  tips.map.clear(); tips.prefixes.clear();
  $("#tips")?.classList?.remove("show");
}
function tipActivateEl(el){
  if(!el) return { focused:false };
  const tag = String(el.tagName || "").toUpperCase();
  const tp = String(el.type || "").toLowerCase();
  if(tag === "SELECT" || tag === "TEXTAREA" || (tag === "INPUT" && !["checkbox", "radio", "button", "submit", "reset", "file"].includes(tp))){
    el.focus?.();
    if(tag === "SELECT") try{ el.showPicker?.(); }catch{}
    else if(["", "text", "search", "number", "url", "email", "tel", "password"].includes(tp)) try{ el.select?.(); }catch{}
    return { focused:true };
  }
  const r = el.getBoundingClientRect?.() || { left:20, top:20, width:10, height:10 };
  const at = { clientX:r.left + r.width/2, clientY:r.top + r.height/2 };
  tips.self = true; menuNow.fromKeyTip = true; menuNow.shutBy = null;
  try{
    if(typeof MouseEvent === "function" && typeof el.dispatchEvent === "function"){
      el.dispatchEvent(new MouseEvent("click", { bubbles:true, cancelable:true, view:typeof window !== "undefined" ? window : undefined, ...at }));
    } else {
      el.click?.();
    }
  } finally {
    tips.self = false; menuNow.fromKeyTip = false;
  }
  return { focused:false };
}
function tipKey(k){
  if(k === "ESCAPE" || k === "BACKSPACE"){
    if(tips.prefix){ tips.prefix = ""; tipDraw(); }
    else if(tips.scope === "wins" && tips.win){ tips.win = null; tipDraw(); }
    else tipClose();
    return;
  }
  if(tips.scope === "wins" && !tips.win && k === "O"){
    const r = $("#main")?.getBoundingClientRect?.() || { left:20, top:20 };
    menuNow.fromKeyTip = true; menuNow.shutBy = null;
    try{ openMenu({ clientX:r.left + 20, clientY:r.top + 20, stopPropagation(){} }); }
    finally{ menuNow.fromKeyTip = false; }
    if($("#menu")?.style?.display === "block"){
      tips.on = true; tips.scope = "menu"; tips.win = null; tips.prefix = "";
      tipDraw();
    } else {
      tipClose();
    }
    return;
  }
  if(!tips.prefix && tips.prefixes.has(k)){ tips.prefix = k; tipDraw(); return; }
  const fullKey = tips.prefix ? tips.prefix + k : k;
  const it = tips.map.get(fullKey);
  if(!it) return;
  if(tips.scope === "wins" && !tips.win){
    if(it.hidden) showWin(it.id, true);
    focusWin($("#" + it.id));
    tips.win = it.id; tips.prefix = "";
    tipDraw();
    if(typeof requestAnimationFrame === "function") requestAnimationFrame(() => { if(tips.on && tips.win === it.id) tipDraw(); });
    return;
  }
  tipActivateEl(it.el);
  if($("#menu")?.style?.display === "block"){
    tips.on = true; tips.scope = "menu"; tips.win = null; tips.prefix = "";
    tipDraw();
  } else {
    tipClose();
  }
}
addEventListener("keydown", e => {
  if(e.key === "Alt"){ tips.altAlone = !e.repeat && !e.ctrlKey && !e.shiftKey && !e.metaKey; e.preventDefault(); return; }   // preventDefault: the browser's own menu stays shut
  tips.altAlone = false; if(!tips.on) return;
  e.preventDefault(); e.stopImmediatePropagation(); if(e.ctrlKey || e.metaKey || e.altKey) return tipClose();
  tipKey(e.key.length === 1 ? e.key.toUpperCase() : e.key.toUpperCase());
}, true);
addEventListener("keyup", e => { if(e.key !== "Alt") return; e.preventDefault(); if(!tips.altAlone) return; tips.altAlone = false;
  if(tips.on){ if(tips.scope === "menu") menuClose(); tipClose(); return; }
  if($("#menu")?.style?.display === "block"){ menuClose(); return; }
  if(stage){
    menuNow.fromKeyTip = true; menuNow.shutBy = null;
    try{ stepSetup({ clientX:innerWidth/2 - 110, clientY:innerHeight/3, stopPropagation(){} }); }
    finally{ menuNow.fromKeyTip = false; }
    if($("#menu")?.style?.display === "block"){ tips.on = true; tips.scope = "menu"; tips.win = null; tips.prefix = ""; tipDraw(); }
    return;
  }
  tips.on = true; tips.win = null; tips.prefix = ""; tipDraw(); }, true);
addEventListener("blur", () => { tips.altAlone = false; if(tips.on) tipClose(); });
addEventListener("resize", () => { if(tips.on) tipDraw(); });
addEventListener("pointerdown", e => {
  if(!tips.on || tips.self) return;
  if(tips.scope === "menu" && e.target?.closest?.("#menu")) return;
  tipClose();
}, true);
if(typeof document !== "undefined") document.addEventListener("fullscreenchange", () => {
  const fs = document.fullscreenElement, t = $("#tips");
  if(t){
    if(fs && !fs.contains(t)) fs.append(t);
    else if(!fs && document.body && t.parentElement !== document.body) document.body.append(t);
  }
  if(tips.on) tipDraw();
});

/* ================= classic skin files (.wsz) =================
   A .wsz is a zip of bitmaps laid out for a 275 x 116 player, which is the geometry this main window already has.
   The file is somebody else's and is treated as hostile:
   - it never leaves this browser (kept in IndexedDB, never sent to the server, never part of the app);
   - the zip is read by a small reader here (no library): size caps on the file, each entry and the total, at most
     400 entries, stored / deflate only, and only the handful of known file names are ever opened;
   - pictures are decoded by the browser's own image decoder and copied through a canvas; text files give up nothing
     but #rrggbb colours; nothing in the file is ever used as markup, style text or script. */
const skin = { on:false, name:"", urls:[], vol:-1, bal:-1, font:null, txt:"", vis:null };
const SKIN_FILES = ["main.bmp", "titlebar.bmp", "cbuttons.bmp", "posbar.bmp", "volume.bmp", "balance.bmp", "shufrep.bmp", "monoster.bmp", "numbers.bmp", "nums_ex.bmp", "text.bmp", "pledit.txt", "viscolor.txt", "region.txt", "eqmain.bmp", "pledit.bmp", "playpaus.bmp"];
const SKIN_MAX = { file:8e6, entry:4e6, total:24e6, entries:400, px:2048 };
async function skinUnzip(buf){
  if(buf.byteLength > SKIN_MAX.file || buf.byteLength < 22) throw new Error("that file is too big or not a skin");
  const dv = new DataView(buf), n = buf.byteLength, u8 = new Uint8Array(buf); let e = -1;
  for(let i = n - 22; i >= Math.max(0, n - 66000); i--) if(dv.getUint32(i, true) === 0x06054b50){ e = i; break; }
  if(e < 0 || e + 22 > n) throw new Error("not a zip file");
  const count = dv.getUint16(e + 10, true); let off = dv.getUint32(e + 16, true);
  if(count === 0xffff || off === 0xffffffff) throw new Error("unsupported zip64 skin");
  if(count > SKIN_MAX.entries) throw new Error("too many files inside");
  const want = new Set(SKIN_FILES), out = {}; let total = 0;
  for(let k = 0; k < count; k++){
    if(off + 46 > n || dv.getUint32(off, true) !== 0x02014b50) throw new Error("damaged zip");
    const flags = dv.getUint16(off + 8, true), method = dv.getUint16(off + 10, true), csize = dv.getUint32(off + 20, true), usize = dv.getUint32(off + 24, true),
      nl = dv.getUint16(off + 28, true), xl = dv.getUint16(off + 30, true), cl = dv.getUint16(off + 32, true), lo = dv.getUint32(off + 42, true);
    if(off + 46 + nl > n) throw new Error("damaged zip");
    let name = ""; for(let i = 0; i < Math.min(nl, 260); i++) name += String.fromCharCode(u8[off + 46 + i]);
    off += 46 + nl + xl + cl; name = name.split(/[\\/]/).pop().toLowerCase();
    if(!want.has(name) || out[name] || (flags & 1) || (method !== 0 && method !== 8) || csize === 0xffffffff || usize === 0xffffffff || csize > SKIN_MAX.entry || usize > SKIN_MAX.entry) continue;
    if(lo + 30 > n || dv.getUint32(lo, true) !== 0x04034b50) continue;
    const start = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true); if(start + csize > n) continue;
    const comp = u8.subarray(start, start + csize); let data;
    if(method === 0) data = comp.slice();
    else { const rd = new Blob([comp]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader(), parts = []; let got = 0;
      try{ for(;;){ const { done, value } = await rd.read(); if(done) break; got += value.length; if(got > SKIN_MAX.entry){ await rd.cancel(); throw 0; } parts.push(value); } }catch{ continue; }
      data = new Uint8Array(got); let q = 0; for(const c of parts){ data.set(c, q); q += c.length; } }
    total += data.length; if(total > SKIN_MAX.total) throw new Error("the skin unpacks too large");
    out[name] = data;
  }
  return out;
}
async function skinBitmap(bytes){ const b = await createImageBitmap(new Blob([bytes], { type:"image/bmp" }));
  if(b.width > SKIN_MAX.px || b.height > SKIN_MAX.px || b.width < 1 || b.height < 1){ b.close(); throw new Error("a picture in the skin is too large"); } return b; }
const skinHex = (r, g, b) => "#" + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
function skinAvg(bm, x, y, w, h){ const c = Object.assign(document.createElement("canvas"), { width:w, height:h }), g = c.getContext("2d", { willReadFrequently:true });
  g.drawImage(bm, x, y, w, h, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data; let r = 0, gr = 0, b = 0; for(let i = 0; i < d.length; i += 4){ r += d[i]; gr += d[i+1]; b += d[i+2]; } const k = d.length/4; return [r/k, gr/k, b/k]; }
function skinTextColours(bm){   // the letter sheet: the commonest colour is its background, the next its ink
  const w = Math.min(bm.width, 155), h = Math.min(bm.height, 18), c = Object.assign(document.createElement("canvas"), { width:w, height:h }), g = c.getContext("2d", { willReadFrequently:true });
  g.drawImage(bm, 0, 0); const d = g.getImageData(0, 0, w, h).data, m = new Map(); for(let i = 0; i < d.length; i += 4){ const k = (d[i] << 16) | (d[i+1] << 8) | d[i+2]; m.set(k, (m.get(k) || 0) + 1); }
  const top = [...m].sort((a, b) => b[1] - a[1]).map(e => e[0]), hx = k => skinHex(k >> 16, (k >> 8) & 255, k & 255); return top.length > 1 ? [hx(top[1]), hx(top[0])] : null; }
async function skinApply(buf, name){
  const files = await skinUnzip(buf); if(!files["main.bmp"]) throw new Error("no main.bmp inside — not a classic skin");
  const bm = {}; for(const f of Object.keys(files)) if(f.endsWith(".bmp")){ try{ bm[f.slice(0, -4)] = await skinBitmap(files[f]); }catch{} }
  if(!bm.main) throw new Error("its main picture would not open");
  const urls = [], cut = async (sheet, x, y, w, h) => { const b = bm[sheet]; if(!b || x + w > b.width || y + h > b.height) return null;
    const c = Object.assign(document.createElement("canvas"), { width:w, height:h }); c.getContext("2d").drawImage(b, x, y, w, h, 0, 0, w, h);
    const blob = await new Promise(r => c.toBlob(r, "image/png")); if(!blob) return null; const u = URL.createObjectURL(blob); urls.push(u); return u; };
  const css = [], R = (sel, u, extra) => { if(u) css.push("body.skinned " + sel + "{background:url(" + u + ") 0 0 no-repeat;" + (extra || "") + "}"); };   // u is always a blob: address made just above
  const B = "border:0;font-size:0;color:transparent;text-shadow:none;";
  R("#main", await cut("main", 0, 0, 275, 116), "border:0;");
  R("#main .tb", await cut("titlebar", 27, 15, 275, 14), "padding:0;"); R("#main.focus .tb", await cut("titlebar", 27, 0, 275, 14));
  R("#clutter", await cut("titlebar", 304, 0, 8, 43));
  const tr = [["b_prev", 0, 23], ["b_play", 23, 23], ["b_pause", 46, 23], ["b_stop", 69, 23], ["b_next", 92, 22]];
  for(const [id, x, w] of tr){ R("#" + id, await cut("cbuttons", x, 0, w, 18), "border:0;width:" + w + "px;"); R("#" + id + ":active,body.skinned #" + id + ".down", await cut("cbuttons", x, 18, w, 18)); }
  R("#b_ej", await cut("cbuttons", 114, 0, 22, 16), "border:0;"); R("#b_ej:active", await cut("cbuttons", 114, 16, 22, 16));
  R("#pos", await cut("posbar", 0, 0, 248, 10), "border:0;"); R("#pos .knob", await cut("posbar", 248, 0, 29, 10), "border:0;"); R("#pos:active .knob", await cut("posbar", 278, 0, 29, 10));
  const strip = async (sheet, x, w) => { const b = bm[sheet]; return b ? cut(sheet, x, 0, Math.min(w, b.width - x), Math.min(b.height, 418)) : null; };
  const volU = await strip("volume", 0, 68), balU = await strip(bm.balance ? "balance" : "volume", bm.balance ? 9 : 15, 38), knob = bm.volume && bm.volume.height >= 433;
  if(volU) css.push("body.skinned #vol{height:13px;border-radius:0;background:url(" + volU + ") 0 calc(var(--volf,0)*-15px) no-repeat} body.skinned #vol::after{display:none}");
  if(balU) css.push("body.skinned #bal{left:177px;height:13px;border-radius:0;background:url(" + balU + ") 0 calc(var(--balf,0)*-15px) no-repeat} body.skinned #bal::after{display:none}");
  if(!knob && volU) css.push("body.skinned #vol .knob,body.skinned #bal .knob{opacity:0}");   /* a skin without a handle picture shows the level by the bar alone */
  if(knob){ R("#vol .knob,body.skinned #bal .knob", await cut("volume", 15, 422, 14, 11), "border:0;top:1px;"); R("#vol:active .knob,body.skinned #bal:active .knob", await cut("volume", 0, 422, 14, 11)); }
  R("#rep", await cut("shufrep", 0, 0, 28, 15), B + "left:210px;width:28px;"); R("#rep.on", await cut("shufrep", 0, 30, 28, 15));
  R("#shuf", await cut("shufrep", 28, 0, 47, 15), B + "width:47px;"); R("#shuf.on", await cut("shufrep", 28, 30, 47, 15));
  R("#eqt", await cut("shufrep", 0, 61, 23, 12), B); R("#eqt.on", await cut("shufrep", 0, 73, 23, 12));
  R("#plt", await cut("shufrep", 23, 61, 23, 12), B); R("#plt.on", await cut("shufrep", 23, 73, 23, 12));
  R("#stereo", await cut("monoster", 0, 12, 29, 12), B + "left:239px;top:41px;width:29px;height:12px;"); R("#stereo.on", await cut("monoster", 0, 0, 29, 12));
  R("#mono", await cut("monoster", 29, 12, 27, 12), B + "left:212px;top:41px;width:27px;height:12px;"); R("#mono.on", await cut("monoster", 29, 0, 27, 12));
  const make = async (w, h, draw) => { const c = Object.assign(document.createElement("canvas"), { width:w, height:h }); draw(c.getContext("2d")); const blob = await new Promise(r => c.toBlob(r, "image/png")); if(!blob) return null; const u = URL.createObjectURL(blob); urls.push(u); return u; };
  const fits = (b, w, h) => b && b.width >= w && b.height >= h;
  const ptx = files["pledit.txt"] ? new TextDecoder("latin1").decode(files["pledit.txt"].subarray(0, 4000)) : "", plq = k => { const m = new RegExp("^\\s*" + k + "\\s*=\\s*#?([0-9a-fA-F]{6})\\s*$", "mi").exec(ptx); return m ? "#" + m[1].toLowerCase() : null; };
  /* the equalizer: same 275 x 116 as ours, so the skin's picture goes straight under our controls */
  if(fits(bm.eqmain, 275, 293)){ const e = bm.eqmain;
    R("#eq", await cut("eqmain", 0, 0, 275, 116), "border:0;"); R("#eq .tb", await cut("eqmain", 0, 149, 275, 14), "padding:0;"); R("#eq.focus .tb", await cut("eqmain", 0, 134, 275, 14));
    R("#eqon", await cut("eqmain", 10, 119, 26, 12), B + "height:12px;"); R("#eqon.on", await cut("eqmain", 69, 119, 26, 12));
    R("#eqauto", await cut("eqmain", 36, 119, 32, 12), B + "height:12px;"); R("#eqauto.on", await cut("eqmain", 95, 119, 32, 12));
    R("#eqpre", await cut("eqmain", 224, 164, 44, 12), B + "height:12px;"); R("#eqpre:active", await cut("eqmain", 224, 176, 44, 12));
    const bars = await make(28*15, 63, g => { for(let i = 0; i < 28; i++) g.drawImage(e, 13 + (i % 14)*15, i > 13 ? 229 : 164, 14, 63, i*15, 0, 14, 63); });
    if(bars) css.push("body.skinned .vs{background:url(" + bars + ") calc(var(--f,14)*-15px) 0 no-repeat} body.skinned .vs .trk,body.skinned .vs .fill{display:none}");
    R(".vs .knob", await cut("eqmain", 0, 164, 11, 11), "border:0;left:1px;width:11px;height:11px;margin-top:0;top:calc(var(--k,.5)*51px + 1px)!important;"); R(".vs:active .knob", await cut("eqmain", 0, 176, 11, 11));
    if(e.height >= 313) R("#eqgraph", await cut("eqmain", 0, 294, 113, 19), "border:0;left:86px;top:17px;");
    css.push("body.skinned .eqlab,body.skinned #eqscale,body.skinned #eq .tb .stripes,body.skinned #eq .tb .ttl{visibility:hidden} body.skinned #eq .tb .tbtn{position:absolute;left:264px;top:3px;width:9px;height:9px;opacity:0}"); }
  /* the playlist: the skin's frame is thicker than ours (20 top, 12 left, 20 right, 38 bottom), so the window grows and its parts move in */
  let plFrame = false;
  if(fits(bm.pledit, 276, 110)){ const e = bm.pledit, top = y => make(275, 20, g => { for(let x = 0; x < 275; x += 25) g.drawImage(e, 127, y, 25, 20, x, 0, 25, 20); g.drawImage(e, 26, y, 100, 20, 87, 0, 100, 20); g.drawImage(e, 0, y, 25, 20, 0, 0, 25, 20); g.drawImage(e, 153, y, 25, 20, 250, 0, 25, 20); });
    const tA = await top(0), tI = await top(21), bot = await make(275, 38, g => { g.drawImage(e, 0, 72, 125, 38, 0, 0, 125, 38); g.drawImage(e, 126, 72, 150, 38, 125, 0, 150, 38); }), lf = await cut("pledit", 0, 42, 12, 29), rt = await cut("pledit", 31, 42, 20, 29);
    if(tA && tI && bot && lf && rt){ plFrame = true; const bgc = plq("NormalBG") || "#000000", fg = plq("Normal") || "#00e800", layers = t => "url(" + t + ") 0 0 no-repeat,url(" + bot + ") 0 100% no-repeat,url(" + lf + ") 0 0 repeat-y,url(" + rt + ") 100% 0 repeat-y," + bgc;
      css.push("body.skinned #pl{border:0;height:290px;background:" + layers(tI) + "} body.skinned #pl.focus{background:" + layers(tA) + "}",
        "body.skinned #pl .tb{background:none;height:20px} body.skinned #pl .tb .stripes,body.skinned #pl .tb .ttl{visibility:hidden} body.skinned #pl .tb .tbtn{position:absolute;left:264px;top:3px;width:9px;height:9px;opacity:0}",
        "body.skinned #plbar{left:14px;right:22px;top:23px} body.skinned #plsearch{left:14px;right:22px;top:39px} body.skinned #list{left:12px;right:20px;top:56px;height:172px;border:0;background:" + bgc + ";color:" + fg + "} body.skinned #plfoot{left:14px;right:22px;top:230px}",
        "body.skinned #pl .tog,body.skinned #q,body.skinned #plstat{background:" + bgc + ";border-color:" + fg + ";color:" + fg + ";text-shadow:none} body.skinned #pl .tog:not(.on){opacity:.6} body.skinned #pl .tog.on{background:" + (plq("SelectedBG") || bgc) + ";color:" + (plq("Current") || fg) + "}"); } }
  /* the play light */
  if(fits(bm.playpaus, 27, 9)){ const d = $("#display"), inD = d.contains($("#playind")), ox = inD ? d.offsetLeft : 0, oy = inD ? d.offsetTop : 0;
    css.push("body.skinned #playind{left:" + (26 - ox) + "px;top:" + (28 - oy) + "px;width:9px;height:9px} body.skinned #playind *{display:none}");
    R("#playind[data-m=play]", await cut("playpaus", 0, 0, 9, 9)); R("#playind[data-m=pause]", await cut("playpaus", 9, 0, 9, 9)); R("#playind[data-m=stop]", await cut("playpaus", 18, 0, 9, 9)); }
  /* the skin's own letters (5 x 6 each) for the song title and the two small readouts */
  let font = null; if(fits(bm.text, 155, 18)){ font = Object.assign(document.createElement("canvas"), { width:155, height:18 }); font.getContext("2d").drawImage(bm.text, 0, 0); }
  const numSheet = bm.numbers ? "numbers" : bm.nums_ex ? "nums_ex" : null, numU = numSheet ? await cut(numSheet, 0, 0, Math.min(99, bm[numSheet].width), 13) : null;
  if(numU) css.push("body.skinned #tval{visibility:hidden} body.skinned #skd{display:block} #skd i{background-image:url(" + numU + ")}");
  // colours for everything that is not a picture: the other windows wear a theme taken from the skin
  const ink = bm.text ? skinTextColours(bm.text) : null, th = {};
  const txt = files["pledit.txt"] ? new TextDecoder("latin1").decode(files["pledit.txt"].subarray(0, 4000)) : "", pl = k => { const m = new RegExp("^\\s*" + k + "\\s*=\\s*#?([0-9a-fA-F]{6})\\s*$", "mi").exec(txt); return m ? "#" + m[1].toLowerCase() : null; };
  const body = skinAvg(bm.main, 2, 20, 3, 90), face = bm.cbuttons ? skinAvg(bm.cbuttons, 3, 3, 16, 10) : [170, 170, 185], mix = (c, k) => skinHex(...c.map(v => k > 0 ? v + (255 - v)*k : v*(1 + k)));
  const lum = c => (.299*c[0] + .587*c[1] + .114*c[2])/255;
  Object.assign(th, { frame:mix(body, 0), hi:mix(body, .35), lo:mix(body, -.55), tb1:mix(body, .12), tb2:mix(body, -.25), tg1:mix(body, .15), tg2:mix(body, -.15), lbl:mix(body, lum(body) > .5 ? -.6 : .6),
    bhi:mix(face, .45), btn:mix(face, 0), blo:mix(face, -.55), ink:lum(face) > .45 ? "#16161c" : "#f2f2f6", off:mix(body, lum(body) > .5 ? -.35 : .35), desk:"linear-gradient(" + mix(body, -.35) + "," + mix(body, -.75) + ")" });
  const on = pl("Normal") || ink?.[0], lcd = pl("NormalBG") || ink?.[1], cur = pl("Current"), sel = pl("SelectedBG");
  if(on) Object.assign(th, { on, glow:"transparent", acc:cur || on, acclo:mix(body, -.3), ttl:cur || on, ttloff:mix(body, .3) }); if(lcd) Object.assign(th, { lcd, dim:lcd }); if(cur) th.cur = cur; if(sel) Object.assign(th, { sel, selfg:cur || "#ffffff" });
  // every value above is a colour we built or a #rrggbb we matched; the style text below is ours, with our own blob addresses
  css.push("body.skinned #main,body.skinned #main *{image-rendering:pixelated} body.skinned #main .tb .stripes,body.skinned #main .tb .ttl,body.skinned #kbpsl,body.skinned #khzl{visibility:hidden}",
    "body.skinned #main .tb .tbtn{position:absolute;top:3px;opacity:0} body.skinned #m_opt{left:6px} body.skinned #m_shade{left:254px} body.skinned #m_dbl{left:264px}",
    "body.skinned #display,body.skinned #marq,body.skinned #main .mini{background:transparent;border-color:transparent} body.skinned #display{border:0}",
    "body.skinned #marq,body.skinned #main .mini{color:" + (ink?.[0] || th.on || "#00e800") + ";text-shadow:none} body.skinned #clutter span{color:transparent;line-height:8.6px}",
    "body.skinned .tr svg{display:none} body.skinned .tr::after{display:none} body.skinned #vis{left:14px;top:23px}");
  // parse viscolor.txt (lines 0=bg, 1=dots, 2..17=spectrum top->bottom, 18..22=scope, 23=peak)
  let visPal = null;
  if(files["viscolor.txt"]){
    const cols = new TextDecoder("latin1").decode(files["viscolor.txt"].subarray(0, 8000)).split(/\r?\n/)
      .map(l => /^\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/.exec(l)).filter(Boolean)
      .map(m => skinHex(+m[1], +m[2], +m[3]));
    if(cols.length >= 18) visPal = { bg:cols[0], dots:cols[1], spec:cols.slice(2, 18), scope:cols[18] || cols[10], peak:cols[23] || cols[2] };
  }
  // parse region.txt ([Normal] polygon mask for non-rectangular Winamp skins, strictly numeric coordinates)
  if(files["region.txt"]){
    const rtx = new TextDecoder("latin1").decode(files["region.txt"].subarray(0, 16000)), sec = /\[Normal\]([\s\S]*?)(?:\r?\n\[|$)/i.exec(rtx);
    const nM = sec && /NumPoints\s*=\s*([0-9,\s]+)/i.exec(sec[1]), pM = sec && /PointList\s*=\s*([0-9,\s]+)/i.exec(sec[1]);
    if(nM && pM){
      const counts = nM[1].split(/[,\s]+/).map(Number).filter(n => n >= 3 && n <= 400);
      const pts = pM[1].split(/[,\s]+/).map(Number).filter(Number.isFinite);
      if(counts.length === 1 && pts.length >= counts[0]*2){
        const poly = [];
        for(let i = 0; i < counts[0]; i++){ const x = Math.max(0, Math.min(275, pts[i*2])), y = Math.max(0, Math.min(116, pts[i*2 + 1])); poly.push(x + "px " + y + "px"); }
        if(poly.length >= 3) css.push("body.skinned #main:not([data-shade]){clip-path:polygon(" + poly.join(",") + ")}");
      }
    }
  }
  for(const b of Object.values(bm)) b.close();
  skinClear(true); skin.urls = urls; skin.on = true; skin.font = font; skin.vis = visPal; skin.txt = ""; document.body.classList.toggle("skfont", !!font); WH.pl = plFrame ? 290 : 250; skin.name = String(name || "skin").replace(/[^\w .()-]/g, "").slice(0, 40); skin.vol = skin.bal = -1;
  $("#skinCss").textContent = css.join("\n"); document.body.classList.add("skinned"); document.body.dataset.theme = "skin"; setVars({ ...THEMES.steel, ...th }); skinTime(frame._tv || "00:00"); place();
}
function skinClear(keepTheme){ if(!skin.on && !skin.urls.length) return; for(const u of skin.urls) URL.revokeObjectURL(u); skin.urls = []; skin.on = false; skin.name = ""; skin.font = null; skin.vis = null; document.body.classList.remove("skfont"); WH.pl = 250;
  $("#skinCss").textContent = ""; document.body.classList.remove("skinned"); if(!keepTheme){ LS.del("ra_skin"); skinDb("del"); } }
/* text.bmp: three rows of 5 x 6 letters in a fixed order. A title mostly made of letters the sheet lacks (other
   alphabets) is left to the ordinary font. */
const SKF = (() => { const m = new Map(), row = (r, t) => [...t].forEach((c, i) => m.set(c, [i*5, r*6])); row(0, 'abcdefghijklmnopqrstuvwxyz"@'); row(1, "0123456789….:()-'!_+\\/[]^&%,=$#"); row(2, "åöä?*"); m.set(" ", [150, 0]); return m; })();
function skinDrawText(g, t, x, y, n){ t = String(t).toLowerCase(); for(let i = 0; i < n && i < t.length; i++){ const q = SKF.get(t[i]) || SKF.get(" "); g.drawImage(skin.font, q[0], q[1], 5, 6, x + i*5, y, 5, 6); } }
function skinMarquee(now){
  const full = String(marqueeText()).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[\u2010-\u2015]/g, "-").replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"'), W = 30, el = $("#marq"); let t = full;
  const odd = [...full.toLowerCase()].some(c => !SKF.has(c) && c.codePointAt(0) > 0x24f);   /* another alphabet: the sheet has no letters for it */ el.classList.toggle("skraw", odd); if(odd) return false;
  if(!titleText && full.length > W){ if(now - lastM > 160){ lastM = now; mpos++; } const loop = full + "  ***  ", i = mpos % loop.length; t = (loop + loop).slice(i, i + W + 1); }
  const key = t + "|" + $("#kbps").textContent + "|" + $("#khz").textContent; if(key === skin.txt) return true; skin.txt = key;
  const c = $("#skt"), g = c.getContext("2d"); g.clearRect(0, 0, c.width, c.height); skinDrawText(g, t, 111, 27, 31); skinDrawText(g, $("#kbps").textContent.padStart(3), 111, 43, 3); skinDrawText(g, $("#khz").textContent.padStart(2), 156, 43, 2);
  return true;
}
function skinTime(tv){ const el = $("#skd"), s = String(tv).replace(/[^0-9]/g, "").padStart(4, "0").slice(-4); for(let i = 0; i < 4; i++) el.children[i].style.backgroundPosition = (-9 * +s[i]) + "px 0"; }
function skinFrame(){ const v = Math.round(S.volume/100*27), b = Math.round(Math.abs(bal - .5)*2*27);
  if(v !== skin.vol){ skin.vol = v; document.documentElement.style.setProperty("--volf", v); } if(b !== skin.bal){ skin.bal = b; document.documentElement.style.setProperty("--balf", b); } }
/* Classic view: the three windows a classic skin has pictures for, stacked the classic way. The other windows are put
   away (and come back, as they were, when the view is left); MilkDrop can still run behind as the wallpaper. */
let classic = !!LS.get("ra_classic");
function setClassic(v){
  classic = v; LS.set("ra_classic", v);
  if(v){ LS.set("ra_cview", { vis:{ ...vis }, pos:JSON.parse(JSON.stringify(pos)) }); for(const id of IDS) if(id !== "main") vis[id] = id === "eq" || id === "pl"; pos.main = [0, 0]; pos.eq = [0, 116]; pos.pl = [0, 232]; }
  else { const o = LS.get("ra_cview"); if(o?.vis) for(const id of IDS) if(typeof o.vis[id] === "boolean") vis[id] = o.vis[id]; if(o?.pos) for(const id of IDS) if(Array.isArray(o.pos[id])) pos[id] = [+o.pos[id][0] || 0, +o.pos[id][1] || 0]; }
  LS.set("ra_vis", vis); LS.set("ra_pos2", pos); place(); sizeViz(); if(vis.lyr) loadLyrics();
  flash(v ? (skin.on ? "Classic view" : "Classic view. Load a classic skin file from the menu for the full look") : "All windows");
}
function skinPick(){
  if(skin.on){ applyTheme(themeName); flash("Classic skin off"); return; }
  const inp = Object.assign(document.createElement("input"), { type:"file", accept:".wsz,.zip" });
  inp.onchange = async () => { const f = inp.files[0]; if(!f) return; if(f.size > SKIN_MAX.file) return flash("That skin file is too big");
    try{ const buf = await f.arrayBuffer(); await skinApply(buf, f.name.replace(/\.(wsz|zip)$/i, "")); LS.set("ra_skin", skin.name); skinDb("put", { name:skin.name, buf }); flash("Skin loaded: " + skin.name); }
    catch(e){ flash("Skin not loaded — " + (e?.message || "it would not open")); } };
  inp.click();
}
/* ================= loadouts (D): named sets of settings, kept in this browser only ================= */
/* One row per setting: [key, what, clean(v) -> the value or undefined, get() -> the live value, use(v)]. Keys starting "ra_"
   are the localStorage keys the page already reads at start; "@" ones live only while the page runs. A new setting is one
   row. Never here: the Spotify token and client id, secrets found, the cheat sheet, scores, charts or simfiles (LO_NEVER). */
const loI = (a, b) => v => Number.isInteger(v) && v >= a && v <= b ? v : undefined, loB = v => typeof v === "boolean" ? v : undefined,
  loIn = o => v => typeof v === "string" && Object.hasOwn(o, v) ? v : undefined,
  loPair = (a, b) => v => Array.isArray(v) && v.length === 2 && v.every(n => Number.isFinite(n) && n >= a && n <= b) ? [v[0], v[1]] : undefined,
  loMap = (ids, f) => v => { if(!v || typeof v !== "object" || Array.isArray(v)) return; const o = {}; for(const id of ids) if(Object.hasOwn(v, id)){ const c = f(v[id]); if(c !== undefined) o[id] = c; } return o; },
  loKeys = v => okKeys(v) ? v.slice() : undefined, loPads = v => okPad(v) ? v.map(l => l.slice()) : undefined,
  loName = d => v => typeof v === "string" && v.length <= 40 ? plName(v, d) : undefined;
const LOADOUT_KEYS = [
  ["ra_pos2", "window places", loMap(IDS, loPair(-20000, 20000)), () => pos, v => { Object.assign(pos, v); setMine(true); }],   /* a loaded layout is yours: nothing re-stacks it */
  ["ra_vis", "windows shown (not Sing: it opens the mic)", loMap(IDS.filter(id => id !== "main" && id !== "sng"), loB), () => vis, v => Object.assign(vis, v)],
  ["ra_wsize", "window sizes", loMap(Object.keys(RSZ), loPair(1, 3999)), () => wsize, v => { for(const id of Object.keys(wsize)) delete wsize[id]; Object.assign(wsize, v); }],
  ["ra_scale5", "size (fit, 1x, 2x)", v => v === "fit" || v === 1 || v === 2 ? v : undefined, () => scaleMode, v => { scaleMode = v; }],
  ["ra_classic", "classic view", loB, () => classic, v => { classic = v; }],
  ["ra_theme", "theme", v => typeof v === "string" && (Object.hasOwn(THEMES, v) || (typeof THEME_ALIASES === "object" && Object.hasOwn(THEME_ALIASES, v))) ? themeResolve(v) : undefined, () => themeName, v => applyTheme(v)],
  ["ra_skin", "classic skin (.wsz) by name", v => typeof v === "string" && v.length <= 80 ? v : undefined, () => skin.on ? skin.name : "", null],   /* loSkin() puts it on */
  ["ra_vmode", "MilkDrop mode (DNA, auto, stars, HOLD)", v => ["dna", "auto", "favs", "hold"].includes(v) ? v : undefined, () => vizMode, v => setVizMode(v)],
  ["ra_vdim", "MilkDrop brightness", v => typeof v === "number" && v >= .15 && v <= 1 ? v : undefined, () => vizDim, v => setVizDim(v, true)],
  ["ra_vfull", "MilkDrop on every frame", loB, () => vizFull, v => { vizFull = v; }],
  ["@preset", "MilkDrop preset", v => typeof v === "string" && v.length <= 200 ? v : undefined, () => presetNames[pIdx] || "", v => loPreset(v)],
  ["ra_stplv", "steps level", loI(1, STP_MAX), () => stp.lv, v => { stp.lv = v; }],
  ["ra_stplv2", "player 2's level (0: same)", loI(0, STP_MAX), () => p2.lv, v => { p2.lv = v; p2.notes.length = 0; p2.gen = null; }],
  ["ra_stpmsd", "steps by rating", v => v === 0 || Number.isInteger(v) && v >= 2 && v <= 36 ? v : undefined, () => sp.msdT, v => { sp.msdT = v; }],
  ["ra_stpc", "steps speed", loI(200, 2000), () => sp.c, v => { sp.c = v; }],
  ["ra_stpdown", "arrows scroll down", loB, () => sp.down, v => { sp.down = v; }],
  ["ra_stpj", "timing window", v => Number.isInteger(v) && Object.hasOwn(JSCALE, v) ? v : undefined, () => sp.judge, v => { sp.judge = v; }],
  ["ra_stpoff", "steps offset (ms)", loI(-300, 300), () => Math.round(sp.off*1000), v => { sp.off = v/1000; }],
  ["ra_stpauto", "steps offset by itself", loB, () => sp.auto, v => { sp.auto = v; }],
  ["ra_stpstyle", "patterns", loIn(STEP_STYLES), () => sp.style, v => { sp.style = v; }],
  ["ra_stpmash", "mash the mix up", loB, () => sp.mash, v => { sp.mash = v; }],
  ["ra_stpmix", "pattern mix", v => Array.isArray(v) && v.length <= 40 ? Object.keys(STEP_STYLES).filter(k => v.includes(k)) : undefined, () => sp.mix, v => { sp.mix = v; }],
  ["ra_stpskin", "arrow look", loIn(STEP_SKINS), () => sp.skin, v => { sp.skin = v; }],
  ["ra_stpkeys", "player 1's keys", loKeys, () => sp.keys, v => { sp.keys = v; }],
  ["ra_stpkeys2", "player 2's keys", loKeys, () => p2.keys, v => { p2.keys = v; }],
  ["ra_stppad", "player 1's controller buttons", loPads, () => sp.pad, v => { sp.pad = v; }],
  ["ra_stppad2", "player 2's controller buttons", loPads, () => p2.pad, v => { p2.pad = v; }],
  ["ra_stpfeet", "player 1 on feet", loB, () => sp.feet, v => { sp.feet = v; }],
  ["ra_stpfeet2", "player 2 on feet", loB, () => p2.feet, v => { p2.feet = v; }],
  ["ra_stplone", "one player's keys", v => v === 0 || v === 1 ? v : undefined, () => sp.lone, v => { sp.lone = v; }],
  ["ra_stpn1", "player 1's name", loName("PLAYER 1"), () => sp.name, v => { sp.name = v; }],
  ["ra_stpn2", "player 2's name", loName("PLAYER 2"), () => p2.name, v => { p2.name = v; }],
  ["ra_stp2", "two players", loB, () => sp.two, v => setTwo(v, true)],   /* after the keys: it moves player 2 off player 1's */
  ["ra_kara", "karaoke on", loB, () => kara, v => { if(v !== kara) setKara(v); }],
  ["ra_kopt", "karaoke size, font, position, band", v => v && typeof v === "object" && Object.hasOwn(KFONTS, v.font) && Object.hasOwn(KSIZES, v.size) && Object.hasOwn(KPOS, v.pos) && typeof (v.band ?? false) === "boolean" ? { font:v.font, size:v.size, pos:v.pos, band:!!v.band } : undefined,
    () => ({ ...kopt, band:!!kopt.band }), v => { Object.assign(kopt, v); applyKara(); }],
  ["ra_tv_layout", "TV mode layout", v => TV_LAYOUTS.some(l => l.id === v) ? v : undefined, () => tvLayout, v => tvSetLayout(v, true)],
  ["ra_tv_lyr", "TV mode lyrics overlay", loB, () => tvLyrOn, v => tvSetLyrics(v, true)],
  ["ra_tv_art_size", "TV album art size", v => TV_ART_SIZES.some(x => x.id === v) ? v : undefined, () => tvArtSize, v => tvSetArtSize(v, true)],
  ["ra_tv_art_style", "TV album art style", v => TV_ART_STYLES.some(x => x.id === v) ? v : undefined, () => tvArtStyle, v => tvSetArtStyle(v, true)],
  ["@nudge", "karaoke timing nudge (ms; the song playing now)", loI(-60000, 60000), () => lyrOff, v => { lyrOff = v; }] ];
const LO_NEVER = /^ra_(tok|cid|state|ver|scopes|dev|found|cheats|faq|dialled|codes|club|eggc|eggday|glow|loadouts)$/, LO_MAX = 24, LO_FILE = 65536;
let loPre = "", loDel = "";
function loPreset(n){ const i = presetNames.indexOf(n); if(viz && i >= 0) setPreset(i, 0); else loPre = n; }   /* MilkDrop not started yet: initViz takes it */
/* the cleaner every loadout goes through, stored, loaded or imported: listed keys only, each value checked */
function loClean(src){ const out = {}; let kept = 0, dropped = 0; if(!src || typeof src !== "object" || Array.isArray(src)) return { v:out, kept, dropped:0 };
  for(const k of Object.keys(src)){ const r = LOADOUT_KEYS.find(r => r[0] === k); const c = r && !LO_NEVER.test(k) ? r[2](src[k]) : undefined; if(c === undefined){ dropped++; continue; } out[k] = c; kept++; }
  return { v:out, kept, dropped }; }
const loNameOk = n => String(n ?? "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, 40);
function loAll(){ const l = LS.get("ra_loadouts"); return Array.isArray(l) ? l.filter(x => x && typeof x.n === "string" && loNameOk(x.n)).slice(0, LO_MAX).map(x => ({ n:loNameOk(x.n), at:Number.isFinite(x.at) ? x.at : 0, v:loClean(x.v).v })) : []; }
const loGet = n => loAll().find(x => x.n === n), loPut = l => LS.set("ra_loadouts", l.slice(0, LO_MAX));
function loSnap(){ const v = {}; for(const [k, , clean, get] of LOADOUT_KEYS){ if(LO_NEVER.test(k)) continue; try{ const c = clean(JSON.parse(JSON.stringify(get()))); if(c !== undefined) v[k] = c; }catch{} } return v; }
async function loSave(name){ name = loNameOk(name); if(!name) return null; const v = loSnap(), l = loAll().filter(x => x.n !== name);
  if(l.length >= LO_MAX){ flash("That is " + LO_MAX + " loadouts already. Delete one first"); return null; }
  if(skin.on){ const s = await skinDb("get"); if(s?.buf) await kvDb("put", "loskin:" + skin.name, s); }   /* the skin file stays in this browser's own storage */
  loPut([{ n:name, at:Date.now(), v }, ...l]); return v; }
async function loSkin(name){ if(!name){ if(skin.on) applyTheme(themeName); return true; }   /* as the menu's skin row does: the theme back, the skin off */
  if(skin.on && skin.name === name) return true; const s = await kvDb("get", "loskin:" + name) || await skinDb("get");
  if(!s?.buf || s.name !== name){ flash("The skin " + name + " is not in this browser any more. Load its .wsz again"); return false; }
  try{ await skinApply(s.buf, name); LS.set("ra_skin", name); skinDb("put", s); return true; }catch{ return false; } }
async function loLoad(name){ const x = loGet(name); if(!x) return false; const v = x.v;
  if(stage) setStage(false);
  for(const [k, , , get, use] of LOADOUT_KEYS){ if(!Object.hasOwn(v, k) || !use) continue; try{ use(v[k]); if(k[0] !== "@") LS.set(k, JSON.parse(JSON.stringify(get()))); }catch(e){ console.warn("loadout", k, e); } }
  if(Object.hasOwn(v, "ra_skin")) await loSkin(v.ra_skin);
  if(hasMod("steps") && typeof stepScoreReset === "function"){ stp.styMemo = null; stp.fig = null; stp.run = 0; stepScoreReset(); stepUi(); if($("#s_lv")) $("#s_lv").textContent = lvLabel(); }
  place(); sizeViz(); if(vis.lyr && typeof loadLyrics === "function") loadLyrics(); flash("Loadout: " + name); return true; }
function loRename(a, b){ b = loNameOk(b); const l = loAll(); if(!b || !l.some(x => x.n === a)) return false; if(b !== a && l.some(x => x.n === b)){ flash("A loadout is already called " + b); return false; }
  kvDb("get", "loskin:" + a).then(s => s && kvDb("put", "loskin:" + b, s));
  loPut(l.map(x => x.n === a ? { ...x, n:b } : x)); return true; }
function loDelete(n){ const l = loAll(); if(!l.some(x => x.n === n)) return false; loPut(l.filter(x => x.n !== n)); return true; }
/* a small .json file: the name and the listed settings, nothing else (no skin file, no token) */
function loText(n){ const x = loGet(n); return x ? JSON.stringify({ dayamp:"loadout", version:1, name:x.n, settings:loClean(x.v).v }, null, 1) : ""; }
function loExport(n){ const t = loText(n); if(!t) return; const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([t], { type:"application/json" }));
  a.download = "dayamp-loadout-" + (n.replace(/[^\w-]+/g, "-").slice(0, 30) || "1") + ".json"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
function loTake(txt){ let o; try{ o = JSON.parse(String(txt)); }catch{ return null; } if(!o || typeof o !== "object" || Array.isArray(o)) return null;
  const c = loClean(o.settings && typeof o.settings === "object" ? o.settings : o), l = loAll(); if(!c.kept) return { ...c, n:"" };
  let n = loNameOk(typeof o.name === "string" ? o.name : "") || "Imported", i = 2; const base = n; while(l.some(x => x.n === n)) n = base.slice(0, 34) + " (" + i++ + ")";
  if(l.length >= LO_MAX) return { ...c, n:"", full:true }; loPut([{ n, at:Date.now(), v:c.v }, ...l]); return { ...c, n }; }
function loImport(){ const inp = Object.assign(document.createElement("input"), { type:"file", accept:".json,application/json" });
  inp.onchange = async () => { const f = inp.files[0]; if(!f) return; if(f.size > LO_FILE) return flash("That file is too big for a loadout");
    const r = loTake(await f.text()); flash(!r ? "That file is not a loadout" : r.full ? "That is " + LO_MAX + " loadouts already. Delete one first" : !r.kept ? "Nothing in that file is a DayAmp setting" : "Loadout added: " + r.n + " (" + r.kept + " settings" + (r.dropped ? ", " + r.dropped + " left out" : "") + ")"); };
  inp.click(); }
async function loAsk(title, label, defVal, submitLabel){
  const v = await uiPromptModal({
    title,
    label,
    value: defVal,
    maxLen: 40,
    submitLabel: submitLabel || "Save",
    validate: raw => loNameOk(raw) ? "" : "Enter a loadout name."
  });
  return v == null ? null : loNameOk(v);
}
function loRows(){ const when = t => t > 1e12 ? new Date(t).toLocaleDateString() : "";
  return [{ label:"Save current as…", fn:async () => { const n = await loAsk("Save Loadout", "Name for this loadout (a name in use is replaced)", "Loadout " + (loAll().length + 1), "Save Loadout"); if(n && await loSave(n)) flash("Loadout saved: " + n); } },
    { label:"Open a loadout file (.json)…", fn:loImport },
    ...(loAll().length ? [{ hr:1 }] : []),
    ...loAll().map(x => ({ sub:x.n, note:when(x.at), items:() => [
      { label:() => loGet(x.n) ? "Load" : "(deleted)", fn:() => loLoad(x.n) },
      { label:"Rename…", fn:async () => { const b = await loAsk("Rename Loadout", "New name for " + x.n, x.n, "Rename"); if(b && loRename(x.n, b)) flash("Loadout renamed: " + b); } },
      { label:() => !loGet(x.n) ? "Deleted" : loDel === x.n ? "Delete " + x.n + "? Click again" : "Delete", stay:true, fn:() => { if(!loGet(x.n)) return; if(loDel !== x.n){ loDel = x.n; return; } loDel = ""; loDelete(x.n); flash("Loadout deleted: " + x.n); } },
      { label:"Save as a .json file", fn:() => loExport(x.n) } ] })) ]; }
async function skinBoot(){ if(!LS.get("ra_skin")) return; const v = await skinDb("get"); if(v?.buf){ try{ await skinApply(v.buf, v.name); }catch{ LS.del("ra_skin"); } } }

/* ================= streamer mode, stars import ================= */
let streamer = !!LS.get("ra_stream");
/* Stars from the stepgen player: its favourites export ({favs:[...]}), a bare list, or a saved setup file that holds
   "stepgen.milk". Only names are read ("Category/name"); with the library loaded, only ones that exist in it. */
function importStars(){
  const inp = Object.assign(document.createElement("input"), { type:"file", accept:".json,application/json" });
  inp.onchange = async () => { const f = inp.files[0]; if(!f) return; if(f.size > 5e6) return flash("That file is too big");
    let j; try{ j = JSON.parse(await f.text()); }catch{ return flash("That is not a JSON file"); } starsFrom(j); };
  inp.click();
}
function starsFrom(j){ {
    const out = [], take = a => { if(Array.isArray(a)) for(const x of a) if(typeof x === "string" && x.length < 200 && x.indexOf("/") > 0) out.push(x); };
    const walk = (o, d) => { if(d > 5 || !o || typeof o !== "object" || Array.isArray(o)) return;
      for(const k of Object.keys(o)){ const v = o[k]; if(k === "favs") take(v); else if(k === "stepgen.milk" && typeof v === "string"){ try{ walk(JSON.parse(v), d + 1); }catch{} } else if(v && typeof v === "object") walk(v, d + 1); } };
    Array.isArray(j) ? take(j) : walk(j, 0);
    let added = 0, known = 0;
    for(const id of out.slice(0, 5000)){ const i = id.indexOf("/"), name = id.slice(0, i) + " / " + id.slice(i + 1); if(libSrc.size && !libSrc.has(name)) continue; known++; if(!pfav.has(name)){ pfav.add(name); pban.delete(name); added++; } }
    LS.set("ra_pfav", [...pfav]); LS.set("ra_pban", [...pban]); if(viz) setPreset(pIdx, 0);
    flash(out.length ? added + " stars imported (" + out.length + " in the file" + (libSrc.size ? ", " + known + " in this library" : "") + ")" : "No favourites found in that file"); return added; }
}

/* ================= Deluxe TV mode (live backgrounds, broadcast HUD, synced lyrics, 3 layouts, wake lock) ================= */
const IDLE_OPTS = [[0,"Off"],[30000,"30s"],[60000,"1 min"],[180000,"3 min"],[300000,"5 min"]];
const TV_LAYOUTS = [
  { id:"cinema", label:"Cinema Lyrics", short:"Cinema" },
  { id:"mtv", label:"MTV Lower-Third", short:"MTV" },
  { id:"minimal", label:"Minimal Corner", short:"Minimal" }
];
const TV_ART_SIZES = [
  { id:"md", label:"Standard", short:"Std" },
  { id:"lg", label:"Large", short:"Large" },
  { id:"xl", label:"Showcase (XL)", short:"XL" },
  { id:"off", label:"Hidden", short:"Off" }
];
const TV_ART_STYLES = [
  { id:"vinyl", label:"Vinyl Sleeve", short:"Vinyl" },
  { id:"cover", label:"Clean Cover", short:"Clean" },
  { id:"framed", label:"Gallery Frame", short:"Framed" },
  { id:"disc", label:"Spinning Disc", short:"Disc" }
];
let idleMs = (() => { const v = LS.get("ra_idleMs"); if(typeof v === "number" && Number.isFinite(v)) return Math.round(clampNum(v, 0, 3600000, 0)); return LS.get("ra_idle") ? 60000 : 0; })();
const rawTvLayout = LS.get("ra_tv_layout"), rawTvLyr = LS.get("ra_tv_lyr");
const rawTvArtSize = LS.get("ra_tv_art_size"), rawTvArtStyle = LS.get("ra_tv_art_style");
const rawTvAlbum = LS.get("ra_tv_album"), rawTvNext = LS.get("ra_tv_next"), rawTvGlow = LS.get("ra_tv_glow");
let tvLayout = typeof rawTvLayout === "string" && TV_LAYOUTS.some(l => l.id === rawTvLayout) ? rawTvLayout : "cinema";
let tvLyrOn = typeof rawTvLyr === "boolean" ? rawTvLyr : true;
let tvArtSize = typeof rawTvArtSize === "string" && TV_ART_SIZES.some(x => x.id === rawTvArtSize) ? rawTvArtSize : "md";
let tvArtStyle = typeof rawTvArtStyle === "string" && TV_ART_STYLES.some(x => x.id === rawTvArtStyle) ? rawTvArtStyle : "vinyl";
let tvShowAlbum = typeof rawTvAlbum === "boolean" ? rawTvAlbum : true;
let tvShowNext = typeof rawTvNext === "boolean" ? rawTvNext : true;
let tvArtGlow = typeof rawTvGlow === "boolean" ? rawTvGlow : true;
let tv12h = LS.get("ra_tv12h") !== false, idleAt = performance.now(), idle = false, idleWall = false, tvGrace = 0;
var tv = {
  hudShow:false, hudHover:false, hudTimer:0, fsOwned:false, wandOpen:false,
  sessionGen:0, bgGen:0, allowNetLyr:false,
  snap:null, restoreSnap:null, restorePending:null,
  lastPtrX:-1, lastPtrY:-1, lastSpecAt:0, lastProgAt:0, lastPlay:null, lyrKey:"", hudBound:false
};
const idleLabel = () => (IDLE_OPTS.find(o => o[0] === idleMs) || [0, Math.round(idleMs/1000) + "s"])[1];
function setIdleMs(ms){ idleMs = ms; LS.set("ra_idleMs", ms); LS.set("ra_idle", ms > 0); idleAt = performance.now(); if(!ms && idle) idleSet(false); flash("TV auto-idle: " + idleLabel()); }
let stayAwake = LS.get("ra_awake") !== false, wakeSent = null, wakeFly = null;
async function wakeSync(){
  const want = (stayAwake || idle) && !(typeof document !== "undefined" && document.hidden);
  if(!want){
    if(wakeSent){ try{ await wakeSent.release(); }catch{} wakeSent = null; }
    return;
  }
  const wl = typeof navigator === "object" ? navigator?.wakeLock : null;
  if(!wl || (wakeSent && !wakeSent.released) || wakeFly) return wakeFly;
  wakeFly = (async () => {
    try{
      const s = await wl.request("screen");
      const stillWant = (stayAwake || idle) && !(typeof document !== "undefined" && document.hidden);
      if(!stillWant){
        try{ await s?.release?.(); }catch{}
        return;
      }
      wakeSent = s;
      wakeSent?.addEventListener?.("release", () => { if(wakeSent === s || wakeSent?.released) wakeSent = null; });
    }catch{}
    finally{ wakeFly = null; }
  })();
  return wakeFly;
}
function setStayAwake(v){ stayAwake = !!v; LS.set("ra_awake", stayAwake); wakeSync(); flash("Keep screen awake: " + (stayAwake ? "on" : "off")); }
if(typeof document !== "undefined"){
  document.addEventListener("visibilitychange", () => { if(!document.hidden) wakeSync(); else if(wakeSent){ try{ wakeSent.release(); }catch{} wakeSent = null; } });
  for(const ev of ["pointerdown", "keydown"]) document.addEventListener(ev, () => { if((stayAwake || idle) && !document.hidden && !(wakeSent && !wakeSent.released)) wakeSync(); }, { passive:true });
}
function tvSnapCapture(){
  return {
    backdropChanged:false, startedCyber:false, startedGlow:false,
    wasWall:!!(typeof wall === "boolean" && wall),
    wasCyber:!!(typeof cyber === "object" && cyber?.on),
    cyberAlbum:typeof cyber === "object" ? (cyber?.album || null) : null,
    cyberOpener:typeof cyber === "object" ? (cyber?.opener || null) : null,
    wasGlow:typeof glowSt === "function" ? !!glowSt()?.on : false,
    wasMgbOn:!!(typeof mgb === "object" && mgb?.on),
    wasMgbDemoId:typeof mgb === "object" && mgb ? String(mgb.demoId || "") : "",
    wasMgbName:typeof mgb === "object" && mgb ? String(mgb.name || "") : "",
    wasPhOn:!!(typeof ph === "object" && ph?.on),
    rawBg:(() => { try{ return typeof localStorage !== "undefined" ? localStorage.getItem("ra_bg") : null; }catch{ return null; } })(),
    rawMgStage:(() => { try{ return typeof localStorage !== "undefined" ? localStorage.getItem("ra_mgstage") : null; }catch{ return null; } })()
  };
}
function tvRestoreRawLs(snap){
  if(!snap || typeof localStorage === "undefined" || !localStorage) return;
  try{
    if(snap.rawBg == null) localStorage.removeItem("ra_bg"); else localStorage.setItem("ra_bg", snap.rawBg);
    if(snap.rawMgStage == null) localStorage.removeItem("ra_mgstage"); else localStorage.setItem("ra_mgstage", snap.rawMgStage);
  }catch{}
}
function tvRestoreBackdrop(snap, gen){
  if(!snap) return;
  const finishRaw = () => { if(gen === tv.bgGen && !tv.snap?.backdropChanged) tvRestoreRawLs(snap); };
  let p = null;
  const resetPh = () => {
    if(typeof ph === "object" && ph?.on){ ph.on = false; document.body?.classList?.remove("phbg", "ph-milk"); if(typeof photoSyncVideos === "function") photoSyncVideos(); }
  };
  if(snap.wasPhOn){
    if(!(typeof ph === "object" && ph?.on) && typeof bgUse === "function") p = Promise.resolve(bgUse("photo")).catch(() => {});
    else if(!snap.wasMgbOn && typeof mgb === "object" && mgb?.on && typeof mugenUse === "function") p = Promise.resolve(mugenUse("")).catch(() => {});
  }else if(snap.wasMgbOn && snap.wasMgbDemoId){
    resetPh();
    if(!(typeof mgb === "object" && mgb?.on && mgb.demoId === snap.wasMgbDemoId)){
      if(typeof mugenUseDemo === "function") p = Promise.resolve(mugenUseDemo(snap.wasMgbDemoId)).catch(() => {});
      else if(typeof bgUse === "function") p = Promise.resolve(bgUse("mugen", "demo:" + snap.wasMgbDemoId)).catch(() => {});
    }
  }else if(snap.wasMgbOn && snap.wasMgbName){
    resetPh();
    if((!(typeof mgb === "object" && mgb?.on) || mgb.demoId || mgb.name !== snap.wasMgbName) && typeof bgUse === "function"){
      p = Promise.resolve(bgUse("mugen", snap.wasMgbName)).catch(() => {});
    }
  }else{
    if(typeof mgb === "object" && mgb?.on && typeof mugenUse === "function") p = Promise.resolve(mugenUse("")).catch(() => {});
    else if(typeof ph === "object" && ph?.on){
      if(typeof bgUse === "function") p = Promise.resolve(bgUse("milk")).catch(() => { resetPh(); });
      else resetPh();
    }
  }
  tvRestoreRawLs(snap);
  if(p){
    tv.restoreSnap = snap;
    const clearPending = () => {
      finishRaw();
      if(tv.restorePending === tracked){ tv.restorePending = null; tv.restoreSnap = null; }
    };
    const tracked = p.then(clearPending, clearPending);
    tv.restorePending = tracked;
  }
  if(snap.wasCyber && typeof cyber === "object" && !cyber.on && typeof cyberOn === "function") cyberOn(snap.cyberAlbum, snap.cyberOpener);
  else if(!snap.wasCyber && typeof cyber === "object" && cyber?.on && typeof cyberOff === "function") cyberOff();
  if(typeof glowSet === "function" && typeof glowSt === "function"){
    const gs = glowSt();
    if(snap.wasGlow && !gs?.on) glowSet(true);
    else if(!snap.wasGlow && snap.startedGlow && gs?.on) glowSet(false);
  }
}
function tvOnFullscreenChange(){
  if(typeof document !== "undefined" && !document.fullscreenElement) tv.fsOwned = false;
  tvSyncHud();
}
if(typeof addEventListener === "function") addEventListener("pagehide", () => {
  if(wakeSent){ try{ wakeSent.release(); }catch{} wakeSent = null; }
  if((idle || tv.restorePending) && tv.snap?.backdropChanged) tvRestoreRawLs(tv.snap);
  else if(tv.restorePending && tv.restoreSnap) tvRestoreRawLs(tv.restoreSnap);
});
function tvLyricsActive(){ return !!(idle && tvLyrOn && !isSpoilerMasked() && hasMod("discovery")); }
function tvLyricsCanFetch(){ return !!(tvLyricsActive() && (tv.allowNetLyr || (typeof LS === "object" && LS?.get?.("ra_tv_lyr") === true))); }
function tvIsPhone(){
  return !!(typeof document !== "undefined" && (document.body?.classList?.contains("phone") || (typeof innerWidth === "number" && innerWidth > 0 && innerWidth <= 600)));
}
function tvLayoutObj(id = tvLayout){
  return TV_LAYOUTS.find(l => l.id === id) || TV_LAYOUTS[0];
}
function tvApplyArtAttrs(){
  const root = $("#idle");
  if(!root?.dataset) return;
  root.dataset.artSize = tvArtSize;
  root.dataset.artStyle = tvArtStyle;
  root.dataset.artGlow = tvArtGlow ? "1" : "0";
}
function tvSetLayout(id, quiet){
  const next = TV_LAYOUTS.some(l => l.id === id) ? id : "cinema";
  tvLayout = next;
  LS.set("ra_tv_layout", next);
  const root = $("#idle");
  if(root?.dataset) root.dataset.layout = next;
  tvApplyArtAttrs();
  tvSyncHud();
  tvPaintLyrics();
  if(!quiet && typeof flash === "function") flash("TV Layout: " + tvLayoutObj(next).label);
}
function tvCycleLayout(){
  const idx = Math.max(0, TV_LAYOUTS.findIndex(l => l.id === tvLayout));
  tvSetLayout(TV_LAYOUTS[(idx + 1) % TV_LAYOUTS.length].id);
}
function tvSetArtSize(id, quiet){
  const next = TV_ART_SIZES.some(x => x.id === id) ? id : "md";
  tvArtSize = next;
  LS.set("ra_tv_art_size", next);
  tvApplyArtAttrs();
  tvSyncHud();
  if(!quiet && typeof flash === "function"){
    const obj = TV_ART_SIZES.find(x => x.id === next) || TV_ART_SIZES[0];
    flash("TV Album Art: " + obj.label);
  }
  return next;
}
function tvCycleArtSize(){
  const idx = Math.max(0, TV_ART_SIZES.findIndex(x => x.id === tvArtSize));
  return tvSetArtSize(TV_ART_SIZES[(idx + 1) % TV_ART_SIZES.length].id);
}
function tvSetArtStyle(id, quiet){
  const next = TV_ART_STYLES.some(x => x.id === id) ? id : "vinyl";
  tvArtStyle = next;
  LS.set("ra_tv_art_style", next);
  tvApplyArtAttrs();
  tvSyncHud();
  if(!quiet && typeof flash === "function"){
    const obj = TV_ART_STYLES.find(x => x.id === next) || TV_ART_STYLES[0];
    flash("Album Art Style: " + obj.label);
  }
  return next;
}
function tvSetShowAlbum(v, quiet){
  tvShowAlbum = !!v;
  LS.set("ra_tv_album", tvShowAlbum);
  idlePaint();
  if(!quiet && typeof flash === "function") flash("TV Album Name: " + (tvShowAlbum ? "ON" : "OFF"));
  return tvShowAlbum;
}
function tvSetShowNext(v, quiet){
  tvShowNext = !!v;
  LS.set("ra_tv_next", tvShowNext);
  idlePaint();
  if(!quiet && typeof flash === "function") flash("TV Up Next Pill: " + (tvShowNext ? "ON" : "OFF"));
  return tvShowNext;
}
function tvSetArtGlow(v, quiet){
  tvArtGlow = !!v;
  LS.set("ra_tv_glow", tvArtGlow);
  tvApplyArtAttrs();
  if(!quiet && typeof flash === "function") flash("Album Cover Glow: " + (tvArtGlow ? "ON" : "OFF"));
  return tvArtGlow;
}
function tvMenuWasShutOn(el){
  const sb = menuNow?.shutBy;
  if(!el || !sb || performance.now() - (menuNow?.shutAt || 0) >= 600) return false;
  if(sb === el || el.contains?.(sb)){ menuNow.shutBy = null; return true; }
  return false;
}
function tvOpenArtMenu(ev){
  if(typeof showMenu !== "function") return;
  const e = ev || { clientX:20, clientY:Math.max(20, (typeof innerHeight === "number" ? innerHeight : 600) - 80), stopPropagation(){} };
  showMenu(e, [
    { hd:"TV ALBUM ART" },
    ...TV_ART_SIZES.map(x => ({ label:"Size: " + x.label, on:() => tvArtSize === x.id, stay:true, fn:() => tvSetArtSize(x.id) })),
    { hr:1 },
    ...TV_ART_STYLES.map(x => ({ label:"Style: " + x.label, on:() => tvArtStyle === x.id, stay:true, fn:() => tvSetArtStyle(x.id) })),
    { hr:1 },
    { label:"Show Album Name", on:() => !!tvShowAlbum, stay:true, fn:() => tvSetShowAlbum(!tvShowAlbum) },
    { label:"Show Up Next Pill", on:() => !!tvShowNext, stay:true, fn:() => tvSetShowNext(!tvShowNext) },
    { label:"Album Cover Glow", on:() => !!tvArtGlow, stay:true, fn:() => tvSetArtGlow(!tvArtGlow) }
  ]);
}
function tvOpenCardMenu(ev){
  if(typeof showMenu !== "function") return;
  const e = ev || { clientX:20, clientY:20, stopPropagation(){} };
  showMenu(e, [
    { hd:"NOW PLAYING · TV MODE" },
    { label:() => S.playing ? "Pause" : "Play", stay:true, fn:() => { S.playing ? ctl.pause() : ctl.play(); tvSyncHud(); } },
    { label:"Previous Track", stay:true, fn:() => ctl.prev() },
    { label:"Next Track", stay:true, fn:() => ctl.next() },
    { hr:1 },
    { sub:"TV Layout", items:() => TV_LAYOUTS.map(l => ({ label:l.label, on:() => tvLayout === l.id, stay:true, fn:() => tvSetLayout(l.id) })) },
    { sub:"Album Art", items:() => [
      ...TV_ART_SIZES.map(x => ({ label:"Size: " + x.label, on:() => tvArtSize === x.id, stay:true, fn:() => tvSetArtSize(x.id) })),
      { hr:1 },
      ...TV_ART_STYLES.map(x => ({ label:"Style: " + x.label, on:() => tvArtStyle === x.id, stay:true, fn:() => tvSetArtStyle(x.id) })),
      { hr:1 },
      { label:"Show Album Name", on:() => !!tvShowAlbum, stay:true, fn:() => tvSetShowAlbum(!tvShowAlbum) },
      { label:"Show Up Next Pill", on:() => !!tvShowNext, stay:true, fn:() => tvSetShowNext(!tvShowNext) },
      { label:"Album Cover Glow", on:() => !!tvArtGlow, stay:true, fn:() => tvSetArtGlow(!tvArtGlow) }
    ] },
    ...(hasMod("milkdrop") ? [{ label:"Choose Live Backdrop…", fn:() => tvOpenBgMenu(e) }] : []),
    ...(hasMod("discovery") ? [{ label:() => "Lyrics: " + (tvLyrOn ? "ON" : "OFF"), stay:true, fn:() => tvSetLyrics(!tvLyrOn) }] : []),
    ...(typeof discordVoiceSetOpen === "function" ? [{ label:() => (typeof discordVoice === "object" && discordVoice.on) ? "Discord Listening Overlay: ON" : "Discord Listening Overlay", on:() => typeof discordVoice === "object" && !!discordVoice.on, stay:true, fn:() => {
      const nextOn = !(typeof discordVoice === "object" && discordVoice.on);
      if(nextOn && typeof discordVoiceUpdate === "function"){
        const trTxt = (S.track && !(typeof isSpoilerMasked === "function" && isSpoilerMasked())) ? (S.track.name + (S.track.artists ? " - " + S.track.artists : "")) : "";
        const topicTxt = [trTxt, tvBgLabel()].filter(Boolean).join(" · ") || "TV Listening Party";
        discordVoiceUpdate({ game:"tv", gameTitle:"TV Listening Party", topic:topicTxt, cast:[], spotlight:{ up:"Host", role:"ON AUX" } });
      }
      discordVoiceSetOpen(nextOn);
      if(typeof flash === "function") flash(nextOn ? "Discord Listening Overlay active" : "Discord Listening Overlay hidden");
      tvHudWake();
    } }] : []),
    { hr:1 },
    { label:"Exit TV Mode", fn:() => idleSet(false) }
  ]);
}
function tvOpenLyrMenu(ev){
  if(typeof showMenu !== "function") return;
  const e = ev || { clientX:20, clientY:20, stopPropagation(){} };
  showMenu(e, [
    { hd:"TV LYRICS" },
    { label:"Hide Lyrics Overlay", fn:() => tvSetLyrics(false) },
    { label:"Nudge Lyrics Earlier (0.5s)", stay:true, fn:() => { if(typeof lyrOff === "number"){ lyrOff += 500; if(typeof tickLyrics === "function" && typeof curPos === "function") tickLyrics(curPos()); tvPaintLyrics(); flash("Lyrics nudge: " + (lyrOff / 1000).toFixed(1) + "s"); } } },
    { label:"Nudge Lyrics Later (0.5s)", stay:true, fn:() => { if(typeof lyrOff === "number"){ lyrOff -= 500; if(typeof tickLyrics === "function" && typeof curPos === "function") tickLyrics(curPos()); tvPaintLyrics(); flash("Lyrics nudge: " + (lyrOff / 1000).toFixed(1) + "s"); } } },
    { hr:1 },
    ...TV_LAYOUTS.map(l => ({ label:"Layout: " + l.label, on:() => tvLayout === l.id, stay:true, fn:() => tvSetLayout(l.id) }))
  ]);
}
function tvSetLyrics(v, quiet){
  if(!hasMod("discovery")) return;
  tvLyrOn = !!v;
  if(tvLyrOn) tv.allowNetLyr = true;
  LS.set("ra_tv_lyr", tvLyrOn);
  if(idle && tvLyricsCanFetch() && typeof loadLyrics === "function") loadLyrics();
  tvPaintLyrics();
  tvSyncHud();
  if(!quiet && typeof flash === "function") flash("TV Lyrics: " + (tvLyrOn ? "ON" : "OFF"));
}
function tvSourceBadge(){
  if(isSpoilerMasked()) return "SHIELD ON";
  if(typeof loc === "object" && loc?.on) return loc.midi ? "MIDI SYNTH" : "LOCAL FILE";
  if(typeof srcMode === "string"){
    if(srcMode === "tab") return "TAB AUDIO";
    if(srcMode === "mic") return "ROOM MIC";
  }
  return S.track ? "SPOTIFY" : "STANDBY";
}
function tvBgLabel(){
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
async function tvPickBackdrop(kind, id){
  if(!idle || !hasMod("milkdrop")) return;
  const myGen = ++tv.bgGen, mySess = tv.sessionGen;
  if(!tv.snap) tv.snap = tvSnapCapture();
  const snapRef = tv.snap;
  snapRef.backdropChanged = true;
  const clearCyber = () => {
    if(typeof cyber === "object" && cyber?.on && typeof cyberOff === "function"){
      snapRef.startedCyber = false;
      cyberOff();
    }
  };
  const stale = async () => {
    if(idle && myGen === tv.bgGen && mySess === tv.sessionGen) return false;
    if(mySess !== tv.sessionGen && (!idle || (tv.snap && !tv.snap.backdropChanged))){
      if(idle && tv.snap){
        Object.assign(tv.snap, {
          wasWall:snapRef.wasWall, wasCyber:snapRef.wasCyber, cyberAlbum:snapRef.cyberAlbum,
          cyberOpener:snapRef.cyberOpener, wasGlow:snapRef.wasGlow, wasMgbOn:snapRef.wasMgbOn,
          wasMgbDemoId:snapRef.wasMgbDemoId, wasMgbName:snapRef.wasMgbName, wasPhOn:snapRef.wasPhOn,
          rawBg:snapRef.rawBg, rawMgStage:snapRef.rawMgStage, backdropChanged:false
        });
      }
      try{ tvRestoreBackdrop(snapRef, tv.bgGen); if(tv.restorePending) await tv.restorePending; }catch{}
    }
    return true;
  };
  try{
    if(kind === "milk"){
      clearCyber();
      if(typeof bgUse === "function") await bgUse("milk");
      if(await stale()) return;
    } else if(kind === "preset"){
      clearCyber();
      if((typeof mgb === "object" && mgb?.on) || (typeof ph === "object" && ph?.on)){
        if(typeof bgUse === "function") await bgUse("milk");
        if(await stale()) return;
      }
      if(typeof initViz === "function" && (typeof viz === "undefined" || !viz) && (typeof viz2d === "undefined" || !viz2d)){
        await initViz();
        if(await stale()) return;
      }
      if(typeof stepPreset === "function") stepPreset(1);
    } else if(kind === "mugen"){
      clearCyber();
      if(typeof id === "string" && id.startsWith("demo:")){
        if(typeof mugenUseDemo === "function") await mugenUseDemo(id.slice(5));
      } else if(typeof bgUse === "function"){
        await bgUse("mugen", id);
      }
      if(await stale()) return;
    } else if(kind === "photo"){
      clearCyber();
      if(id && typeof photoUseBook === "function") await photoUseBook(id);
      else if(typeof bgUse === "function") await bgUse("photo");
      if(await stale()) return;
    } else if(kind === "cyber"){
      if(typeof cyber === "object" && !cyber.on && !snapRef.wasCyber) snapRef.startedCyber = true;
      if(typeof cyberOn === "function") cyberOn();
      if(id && typeof cyberTrigger === "function") cyberTrigger(id);
    } else if(kind === "glow"){
      if(typeof glowSet === "function" && typeof glowSt === "function"){
        const wasOn = !!glowSt()?.on;
        glowSet(!wasOn);
        if(!wasOn && !snapRef.wasGlow) snapRef.startedGlow = true;
        if(!wasOn && typeof glowBurst === "function") glowBurst(1.25);
      }
    }
  }catch(e){
    if(idle && myGen === tv.bgGen && mySess === tv.sessionGen){
      if(typeof flash === "function") flash("Couldn't switch TV backdrop");
      console.warn?.(e);
    }else if(mySess !== tv.sessionGen){
      try{ await stale(); }catch{}
    }
  }
  if(!idle || myGen !== tv.bgGen || mySess !== tv.sessionGen) return;
  tvSyncHud();
  tvHudWake();
}
function tvCycleBackdrop(){
  if(!idle || !hasMod("milkdrop")) return;
  if(typeof cyber === "object" && cyber?.on) return tvPickBackdrop("milk");
  const demos = typeof MUGEN_DEMO_STAGES !== "undefined" && Array.isArray(MUGEN_DEMO_STAGES) ? MUGEN_DEMO_STAGES : [];
  const saved = typeof mgb === "object" && Array.isArray(mgb.list) ? mgb.list : [];
  const hasPh = typeof ph === "object" && ph && ph.n > 0;
  if(typeof mgb === "object" && mgb?.on){
    if(mgb.demoId){
      const idx = demos.findIndex(d => d.id === mgb.demoId);
      if(idx >= 0 && idx + 1 < demos.length) return tvPickBackdrop("mugen", "demo:" + demos[idx + 1].id);
      if(saved.length) return tvPickBackdrop("mugen", saved[0]);
    } else {
      const si = saved.indexOf(mgb.name);
      if(si >= 0 && si + 1 < saved.length) return tvPickBackdrop("mugen", saved[si + 1]);
    }
    if(hasPh) return tvPickBackdrop("photo");
    return tvPickBackdrop("cyber", "overdrive");
  }
  if(typeof ph === "object" && ph?.on) return tvPickBackdrop("cyber", "overdrive");
  if(demos.length) return tvPickBackdrop("mugen", "demo:" + demos[0].id);
  if(saved.length) return tvPickBackdrop("mugen", saved[0]);
  if(hasPh) return tvPickBackdrop("photo");
  return tvPickBackdrop("cyber", "overdrive");
}
function tvOpenBgMenu(ev){
  if(!hasMod("milkdrop") || typeof showMenu !== "function") return;
  const demos = typeof MUGEN_DEMO_STAGES !== "undefined" && Array.isArray(MUGEN_DEMO_STAGES) ? MUGEN_DEMO_STAGES : [];
  const saved = typeof mgb === "object" && Array.isArray(mgb.list) ? mgb.list : [];
  const phCount = typeof ph === "object" && ph ? (ph.n || 0) : 0;
  const phBooks = typeof ph === "object" && Array.isArray(ph?.books) ? ph.books : [];
  const canArrange = typeof ph === "object" && !!ph?.on && Array.isArray(ph?.urls) && ph.urls.length > 0 && typeof photoArrangeSet === "function";
  const e = ev || { clientX:20, clientY:Math.max(20, (typeof innerHeight === "number" ? innerHeight : 600) - 80), stopPropagation(){} };
  showMenu(e, [
    { hd:"TV LIVE BACKDROP" },
    { label:"MilkDrop Visualizer", on:() => !(typeof cyber === "object" && cyber?.on) && !(typeof mgb === "object" && mgb?.on) && !(typeof ph === "object" && ph?.on), fn:() => tvPickBackdrop("milk") },
    { label:"Next MilkDrop Preset", stay:true, fn:() => tvPickBackdrop("preset") },
    ...demos.map(d => ({ label:"Demo Stage: " + d.name, on:() => !(typeof cyber === "object" && cyber?.on) && typeof mgb === "object" && !!mgb.on && mgb.demoId === d.id, fn:() => tvPickBackdrop("mugen", "demo:" + d.id) })),
    ...saved.map(n => ({ label:"Stage: " + n, on:() => !(typeof cyber === "object" && cyber?.on) && typeof mgb === "object" && !!mgb.on && mgb.name === n, fn:() => tvPickBackdrop("mugen", n) })),
    ...(phCount ? [{ label:"Photos (" + phCount + ")", on:() => !(typeof cyber === "object" && cyber?.on) && typeof ph === "object" && !!ph.on && (!ph.bookId || ph.bookId === "default" || !phBooks.some(b => b.id === ph.bookId)), fn:() => tvPickBackdrop("photo") }] : []),
    ...phBooks.map(bk => ({ label:"Scrapbook: " + bk.name, on:() => !(typeof cyber === "object" && cyber?.on) && typeof ph === "object" && !!ph.on && ph.bookId === bk.id, fn:() => tvPickBackdrop("photo", bk.id) })),
    { hr:1 },
    { label:"Gibson 3D Overdrive", on:() => typeof cyber === "object" && !!cyber.on, fn:() => tvPickBackdrop("cyber", "overdrive") },
    { label:"The Glow Aura", stay:true, on:() => typeof glowSt === "function" && !!glowSt()?.on, fn:() => tvPickBackdrop("glow") },
    ...(typeof mugenStudioOpen === "function" ? [{ hr:1 }, { label:"M.U.G.E.N. Stage Studio (exits TV)...", fn:() => { idleSet(false); mugenStudioOpen(); } }] : []),
    ...(typeof vizSurf === "object" && typeof vizSurfSet === "function" ? [
      { hr:1 }, { hd:"CHANNEL SURF (AUTO-MIX)" },
      { label:() => "Channel Surf: " + (vizSurf.on ? "ON (" + (typeof vizSurfEveryLabel === "function" ? vizSurfEveryLabel() : vizSurf.every) + ")" : "OFF"), on:() => !!vizSurf.on, stay:true, fn:() => vizSurfSet(!vizSurf.on, { immediate: !vizSurf.on }) },
      { label:() => "Interval: " + (typeof vizSurfEveryLabel === "function" ? vizSurfEveryLabel() : vizSurf.every) + " (tap to cycle)", stay:true, fn:() => typeof vizSurfCycleEvery === "function" && vizSurfCycleEvery() },
      { label:"Step to next source now", fn:() => typeof vizSurfStep === "function" && vizSurfStep(1) },
      ...(typeof VIZ_SURF_SOURCES !== "undefined" && Array.isArray(VIZ_SURF_SOURCES) && typeof vizSurfToggleSource === "function"
        ? VIZ_SURF_SOURCES.map(([id, lbl]) => ({ label:"Include: " + lbl + (id === "photo" && !(typeof ph === "object" && ph?.urls?.length) ? " (needs photos)" : ""), on:() => vizSurf.sources.includes(id), stay:true, fn:() => vizSurfToggleSource(id) }))
        : [])
    ] : []),
    ...(typeof ph === "object" && ph?.on ? [{ hr:1 }, { label:"Photo Wand (Vibes, Layout & QR)...", on:!!tv.wandOpen, fn:() => tvWandToggle(true) }] : []),
    ...(typeof photoStudioOpen === "function" ? [{ hr:1 }, { label:"Photos & Scrapbook Studio (exits TV)...", fn:() => { idleSet(false); photoStudioOpen(); } }] : []),
    ...(canArrange ? [{ label:"Arrange Scrapbook (exits TV)...", fn:() => { idleSet(false); if(typeof photoArrangeSet === "function") photoArrangeSet(true); } }] : []),
    ...(typeof photoPick === "function" ? [{ label:"Add photos (exits TV)...", fn:() => { idleSet(false); photoPick(); } }] : [])
  ]);
}
function tvToggleFs(){
  const docFs = typeof document !== "undefined" ? document.fullscreenElement : null;
  if(docFs){
    tv.fsOwned = false;
    try{ document.exitFullscreen?.()?.catch?.(() => {}); }catch{}
    tvSyncHud();
    return;
  }
  if(typeof streamer === "boolean" && streamer){
    if(typeof flash === "function") flash("Streamer mode is on - press F11 for full screen without showing the address");
    return;
  }
  const target = typeof document !== "undefined" ? (document.documentElement || document.body) : null;
  if(!target || typeof target.requestFullscreen !== "function"){
    if(typeof flash === "function") flash("Fullscreen unavailable in this browser");
    return;
  }
  try{
    const mySess = tv.sessionGen;
    Promise.resolve(target.requestFullscreen()).then(() => {
      if(!idle || mySess !== tv.sessionGen){
        tv.fsOwned = false;
        try{ document.exitFullscreen?.()?.catch?.(() => {}); }catch{}
        return;
      }
      tv.fsOwned = true;
      tvSyncHud();
    }).catch(() => {
      if(typeof flash === "function") flash("Browser blocked fullscreen - TV Mode already fills the window");
    });
  }catch{
    if(typeof flash === "function") flash("Browser blocked fullscreen - TV Mode already fills the window");
  }
}
function tvHudHide(){
  clearTimeout(tv.hudTimer);
  tv.hudTimer = 0;
  tv.hudHover = false;
  tv.hudShow = false;
  const hud = $("#tvhud"); if(hud) hud.inert = true;
  if(typeof document !== "undefined" && document.body) document.body.classList.remove("tv-hud-show");
}
function tvHudWake(ms = 3600){
  if(!idle) return;
  const wasShown = tv.hudShow;
  tv.hudShow = true;
  const hud = $("#tvhud"); if(hud) hud.inert = false;
  if(typeof document !== "undefined" && document.body) document.body.classList.add("tv-hud-show");
  $("#idhint")?.classList?.remove("show");
  if(!wasShown) tvSyncHud();
  clearTimeout(tv.hudTimer);
  tv.hudTimer = setTimeout(() => {
    if(!idle) return;
    if(tv.hudHover || tv.wandOpen || $("#menu")?.style?.display === "block" || $("#setup")?.classList?.contains("show")){
      tvHudWake(2000);
      return;
    }
    tvHudHide();
  }, ms);
}
function tvWandRender(){
  const pop = $("#tv_wand_pop"), btn = $("#tv_wand");
  const canWand = !!(typeof idle === "boolean" && idle && hasMod("milkdrop") && typeof ph === "object" && ph && ph.on);
  if(btn){
    const compact = tvIsPhone() || (typeof innerHeight === "number" && innerHeight > 0 && innerHeight <= 500);
    btn.hidden = !canWand;
    btn.textContent = compact ? "Wand" : "Photo Wand";
    btn.classList?.toggle?.("on", !!(canWand && tv.wandOpen));
    btn.setAttribute?.("aria-expanded", String(!!(canWand && tv.wandOpen)));
  }
  if(!canWand || !tv.wandOpen){
    if(!canWand) tv.wandOpen = false;
    if(pop) pop.hidden = true;
    return false;
  }
  if(!pop) return false;
  pop.hidden = false;
  const total = Array.isArray(ph.urls) ? ph.urls.length : 0;
  const curIdx = total ? Math.max(0, ph.i | 0) : 0;
  const curVibe = typeof PHOTO_VIBES === "object" && PHOTO_VIBES
    ? Object.values(PHOTO_VIBES).find(v => v.layout === ph.layout && v.surface === ph.surface && v.frame === ph.frame && v.fx === ph.fx)
    : null;
  const activeVibeId = curVibe ? curVibe.id : "";
  const roomObj = typeof photoQrState === "function" ? photoQrState()?.room : null;

  pop.replaceChildren?.();
  if(!pop.children?.length && typeof pop.innerHTML === "string") pop.innerHTML = "";
  const mkBtn = (id, text, cls, onClick, pressed) => {
    const b = document.createElement("button");
    b.type = "button";
    if(id) b.id = id;
    if(cls) b.className = cls;
    b.textContent = text;
    if(pressed !== undefined) b.setAttribute?.("aria-pressed", String(!!pressed));
    b.onclick = ev => { ev?.stopPropagation?.(); onClick?.(ev); tvHudWake(6000); };
    return b;
  };

  const hd = document.createElement("div");
  hd.className = "tvw_hd";
  const titleWrap = document.createElement("div");
  titleWrap.className = "tvw_title";
  const ttl = document.createElement("b");
  ttl.textContent = "Scrapbook Photo Wand";
  const sub = document.createElement("span");
  sub.className = "tvw_meta";
  sub.textContent = total ? `Photo ${curIdx + 1}/${total}` : "No photos loaded";
  titleWrap.append(ttl, sub);
  hd.append(titleWrap, mkBtn("tv_wand_close", "×", "tvw_close", () => tvWandToggle(false)));
  pop.append(hd);

  const navRow = document.createElement("div");
  navRow.className = "tvw_row tvw_acts";
  if(typeof photoShow === "function"){
    const prevBtn = mkBtn("tv_wand_prev", "Prev", "", () => photoShow(-1));
    const nextBtn = mkBtn("tv_wand_next", "Next", "", () => photoShow(1));
    prevBtn.disabled = total < 2;
    nextBtn.disabled = total < 2;
    navRow.append(prevBtn, nextBtn);
  }
  if(typeof photoSetShuffle === "function"){
    navRow.append(mkBtn("tv_wand_shuf", ph.shuffle ? "Shuffle: ON" : "Shuffle: OFF", ph.shuffle ? "on" : "", () => photoSetShuffle(!ph.shuffle), ph.shuffle));
  }
  if(ph.layout === "polaroid" || ph.layout === "pinboard"){
    if(typeof photoArrangeSet === "function"){
      navRow.append(mkBtn("tv_wand_arr", "Arrange", "", () => { tvWandToggle(false); idleSet(false); photoArrangeSet(true); }));
    }
  }
  if(typeof photoStudioOpen === "function"){
    navRow.append(mkBtn("tv_wand_studio", "Studio...", "", () => { tvWandToggle(false); idleSet(false); photoStudioOpen(); }));
  }
  if(typeof vizSurf === "object" && typeof vizSurfSet === "function"){
    navRow.append(mkBtn("tv_wand_surf", "⟳ Surf" + (vizSurf.on ? " ON" : ""), vizSurf.on ? "on" : "", () => { vizSurfSet(!vizSurf.on, { immediate: !vizSurf.on }); tvWandRender(); }, !!vizSurf.on));
  }
  if(typeof photoSetMotionPaused === "function"){
    navRow.append(mkBtn("tv_wand_pause", ph.motionPaused ? "Resume Motion" : "Pause Motion", ph.motionPaused ? "on" : "", () => photoSetMotionPaused(!ph.motionPaused), ph.motionPaused));
  }
  if(typeof photoDownloadPoster === "function"){
    navRow.append(mkBtn("tv_wand_export", "Export PNG", "", () => { photoDownloadPoster(); }));
    navRow.append(mkBtn("tv_wand_jcard", "Export J-Card", "", () => { photoDownloadPoster({ format:"jcard" }); }));
  }
  if(typeof songKitOpen === "function"){
    navRow.append(mkBtn("tv_wand_kit", "Song Kit...", "", () => { tvWandToggle(false); idleSet(false); songKitOpen(typeof S === "object" ? S.track?.uri : ""); }));
  }
  pop.append(navRow);

  if(typeof photoMilkActive === "function" && photoMilkActive()){
    const mLbl = document.createElement("div"); mLbl.className = "tvw_lbl";
    mLbl.textContent = "Live MilkDrop Preset · " + (typeof photoMilkPresetLabel === "function" ? photoMilkPresetLabel() : "Active");
    const mRow = document.createElement("div"); mRow.className = "tvw_row tvw_acts";
    if(typeof stepPreset === "function"){
      mRow.append(mkBtn("tv_wand_mprev", "Prev FX", "", () => { stepPreset(-1); tvWandRender(); }));
      mRow.append(mkBtn("tv_wand_mnext", "Next FX", "", () => { stepPreset(1); tvWandRender(); }));
    }
    if(typeof setPreset === "function" && typeof rndPick === "function"){
      mRow.append(mkBtn("tv_wand_mrnd", "Random FX", "", () => { setPreset(rndPick()); tvWandRender(); }));
    }
    pop.append(mLbl, mRow);
  }

  if(typeof PHOTO_VIBES === "object" && PHOTO_VIBES && typeof photoApplyVibe === "function"){
    const vLbl = document.createElement("div"); vLbl.className = "tvw_lbl"; vLbl.textContent = "Quick Vibes";
    const vRow = document.createElement("div"); vRow.className = "tvw_chips";
    for(const v of Object.values(PHOTO_VIBES)){
      vRow.append(mkBtn("", v.label, activeVibeId === v.id ? "on" : "", () => photoApplyVibe(v.id)));
    }
    pop.append(vLbl, vRow);
  }

  if(typeof PHOTO_LAYOUTS === "object" && PHOTO_LAYOUTS && typeof photoSetLayout === "function"){
    const lLbl = document.createElement("div"); lLbl.className = "tvw_lbl"; lLbl.textContent = "Layout";
    const lRow = document.createElement("div"); lRow.className = "tvw_chips";
    for(const [id, info] of Object.entries(PHOTO_LAYOUTS)){
      lRow.append(mkBtn("", info.label, ph.layout === id ? "on" : "", () => photoSetLayout(id)));
    }
    pop.append(lLbl, lRow);
  }

  if(typeof photoQrRenderInto === "function"){
    const qLbl = document.createElement("div");
    qLbl.className = "tvw_lbl";
    qLbl.textContent = roomObj ? `Phone QR Drop · PIN ${roomObj.pin || "----"} (${roomObj.received || 0} dropped)` : "Phone QR Upload";
    const qBox = document.createElement("div");
    qBox.id = "tv_wand_qr";
    pop.append(qLbl, qBox);
    photoQrRenderInto(qBox, true);
  }
  return true;
}
function tvWandToggle(force){
  const canWand = !!(typeof idle === "boolean" && idle && hasMod("milkdrop") && typeof ph === "object" && ph && ph.on);
  tv.wandOpen = !canWand ? false : (typeof force === "boolean" ? force : !tv.wandOpen);
  tvWandRender();
  if(typeof backdropPositionToast === "function") backdropPositionToast($("#bg_toast"));
  if(tv.wandOpen) tvHudWake(8000);
  return tv.wandOpen;
}
function tvSyncHud(){
  const playIco = $("#tv_play_ico"), playBtn = $("#tv_play");
  if(playIco) playIco.setAttribute?.("d", S.playing ? "M3 0h3v10H3zM8 0h3v10H8z" : "M3 0l8 5-8 5z");
  if(playBtn) playBtn.setAttribute?.("aria-label", S.playing ? "Pause" : "Play");
  const isPhone = tvIsPhone();
  const compact = isPhone || (typeof innerHeight === "number" && innerHeight > 0 && innerHeight <= 500);
  const surfOn = typeof vizSurf === "object" && !!vizSurf?.on;
  const bgLbl = tvBgLabel();
  const bgB = $("#tv_bg"), nextBgB = $("#tv_bgnext");
  const hasVisMod = hasMod("milkdrop");
  if(bgB){
    bgB.hidden = !hasVisMod;
    const maxBg = compact ? 12 : 18;
    const bgTxt = (surfOn ? "⟳ " : "") + bgLbl;
    bgB.textContent = "BG: " + (bgTxt.length > maxBg ? bgTxt.slice(0, maxBg - 1) + "..." : bgTxt);
    bgB.classList?.toggle?.("on", surfOn);
  }
  if(nextBgB) nextBgB.hidden = !hasVisMod;
  tvWandRender();
  const layB = $("#tv_lay");
  if(layB){
    const obj = tvLayoutObj();
    layB.textContent = compact ? obj.short : ("Layout: " + obj.short);
  }
  const artB = $("#tv_art");
  if(artB){
    const sizeObj = TV_ART_SIZES.find(x => x.id === tvArtSize) || TV_ART_SIZES[0];
    artB.textContent = compact ? "Art" : ("Art: " + sizeObj.short);
    artB.classList?.toggle?.("on", tvArtSize !== "md" || tvArtStyle !== "vinyl");
  }
  const lyrB = $("#tv_lyr");
  if(lyrB){
    const canLyr = hasMod("discovery");
    const lyrLoaded = typeof lyr === "object" && lyr && typeof lyrFor === "string" && lyrFor === S.track?.uri;
    const lyrWaiting = !!(idle && tvLyrOn && !tvLyricsCanFetch() && !lyrLoaded);
    lyrB.hidden = !canLyr;
    lyrB.classList.toggle("on", !!tvLyrOn && !lyrWaiting);
    lyrB.setAttribute?.("aria-pressed", String(!!tvLyrOn && !lyrWaiting));
    lyrB.textContent = lyrWaiting ? (compact ? "Get Lyrics" : "Lyrics: Enable") : (compact ? (tvLyrOn ? "Lyrics" : "Lyrics Off") : ("Lyrics: " + (tvLyrOn ? "ON" : "OFF")));
  }
  const fsB = $("#tv_fs");
  if(fsB){
    const onFs = !!(typeof document !== "undefined" && document.fullscreenElement);
    fsB.classList.toggle("on", onFs);
    fsB.setAttribute?.("aria-pressed", String(onFs));
    fsB.textContent = compact ? "FS" : (onFs ? "Exit FS" : "Fullscreen");
  }
  const exB = $("#tv_exit");
  if(exB) exB.textContent = compact ? "Exit" : "Exit TV [Esc]";
  if(idle && typeof discordVoice === "object" && discordVoice.on && discordVoice.game === "tv" && typeof discordVoiceUpdate === "function"){
    const trTxt = (S.track && !(typeof isSpoilerMasked === "function" && isSpoilerMasked())) ? (S.track.name + (S.track.artists ? " - " + S.track.artists : "")) : "";
    const topicTxt = [trTxt, bgLbl].filter(Boolean).join(" · ") || "TV Listening Party";
    if(discordVoice.topic !== topicTxt) discordVoiceUpdate({ topic:topicTxt });
  }
  const hud = $("#tvhud"), root = $("#idle");
  const rect = hud?.getBoundingClientRect?.();
  if(root?.style && rect?.height){
    const vh = typeof innerHeight === "number" && innerHeight > 0 ? innerHeight : 0;
    let hudBotPx = 0;
    if(typeof getComputedStyle === "function"){
      try{ hudBotPx = parseFloat(getComputedStyle(hud)?.bottom) || 0; }catch{}
    }
    const fromRect = (vh > 0 && typeof rect.top === "number" && Number.isFinite(rect.top) && rect.top > 0 && rect.top < vh) ? (vh - rect.top) : 0;
    const hudClear = Math.ceil(Math.max(rect.height + Math.max(14, hudBotPx), fromRect) + 12);
    root.style.setProperty("--tv-hud-h", hudClear + "px");
  }
}
function tvBindHud(){
  const hud = $("#tvhud");
  if(!hud) return;
  const volSlot = hud.querySelector?.(".tvh_vol");
  if(volSlot && !volSlot.querySelector?.("#tv_vol") && typeof renderVolPillHtml === "function"){
    volSlot.innerHTML = renderVolPillHtml("tv_vol", { cls:"da_vol_compact", title:"TV Mode volume", ariaLabel:"TV Mode volume" });
    if(typeof wireVolPill === "function") wireVolPill(hud, "tv_vol", { onChange: () => tvHudWake(4000) });
  }
  const wire = (sel, fn) => { const b = $(sel); if(b) b.onclick = ev => { ev?.stopPropagation?.(); fn(ev); }; };
  wire("#tv_prev", () => { ctl.prev(); tvHudWake(); });
  wire("#tv_play", () => { S.playing ? ctl.pause() : ctl.play(); tvSyncHud(); tvHudWake(); });
  wire("#tv_next", () => { ctl.next(); tvHudWake(); });
  wire("#tv_bg", ev => { tvHudWake(5000); tvOpenBgMenu(ev); });
  wire("#tv_bgnext", () => { tvCycleBackdrop(); tvHudWake(); });
  wire("#tv_lay", () => { tvCycleLayout(); tvHudWake(); });
  wire("#tv_art", ev => { tvHudWake(5000); tvOpenArtMenu(ev); });
  wire("#tv_wand", () => { tvWandToggle(); });
  wire("#tv_lyr", () => { const want = !tvLyricsCanFetch() && tvLyrOn && !(typeof lyr === "object" && lyr && lyrFor === S.track?.uri) ? true : !tvLyrOn; tvSetLyrics(want); tvHudWake(); });
  wire("#tv_fs", () => { tvToggleFs(); tvHudWake(); });
  wire("#tv_exit", () => idleSet(false));
  const idleEl = $("#idle");
  if(idleEl && !idleEl._wandBound){
    idleEl._wandBound = true;
    idleEl.addEventListener?.("click", ev => {
      if(tv.wandOpen && !ev.target?.closest?.("#tv_wand_pop, #tvhud")) tvWandToggle(false);
    });
  }
  if(!hud._tvBound){
    hud._tvBound = true;
    hud.addEventListener?.("pointerenter", () => { tv.hudHover = true; clearTimeout(tv.hudTimer); });
    hud.addEventListener?.("pointerleave", () => { tv.hudHover = false; if(idle && tv.hudShow) tvHudWake(2200); });
    hud.addEventListener?.("dblclick", ev => ev?.stopPropagation?.());
  }
  if(!hud._tvWidgetsBound){
    hud._tvWidgetsBound = true;
    const artWrap = $("#idartwrap"), card = $("#idcard"), bar = $("#idbar"), clkWrap = $("#idclkwrap"), lyrBox = $("#idlyr");
    if(artWrap){
      artWrap.addEventListener?.("click", ev => {
        ev?.stopPropagation?.();
        if(tvMenuWasShutOn(artWrap)) return;
        tvHudWake(5000);
        tvOpenArtMenu(ev);
      });
      artWrap.addEventListener?.("dblclick", ev => {
        ev?.stopPropagation?.();
        if(typeof menuClose === "function") menuClose();
        tvSetArtSize(tvArtSize === "xl" ? "md" : "xl");
        tvHudWake();
      });
      artWrap.addEventListener?.("contextmenu", ev => {
        ev?.preventDefault?.();
        ev?.stopPropagation?.();
        tvHudWake(5000);
        tvOpenArtMenu(ev);
      });
    }
    if(bar){
      bar.addEventListener?.("click", ev => {
        ev?.stopPropagation?.();
        if(S.dur > 0 && !isSpoilerMasked() && typeof ctl?.seek === "function"){
          const r = bar.getBoundingClientRect?.();
          if(r && r.width > 0){
            const frac = Math.max(0, Math.min(1, ((ev?.clientX ?? r.left) - r.left) / r.width));
            ctl.seek(Math.round(frac * S.dur));
            tvPaintProg(false);
            tvHudWake();
          }
        }
      });
    }
    if(card){
      card.addEventListener?.("click", ev => {
        if(ev?.target?.closest?.("#idartwrap, #idbar")) return;
        ev?.stopPropagation?.();
        if(tvMenuWasShutOn(card)) return;
        tvHudWake(5000);
        tvOpenCardMenu(ev);
      });
      card.addEventListener?.("contextmenu", ev => {
        ev?.preventDefault?.();
        ev?.stopPropagation?.();
        tvHudWake(5000);
        tvOpenCardMenu(ev);
      });
    }
    if(clkWrap){
      clkWrap.addEventListener?.("click", ev => {
        ev?.stopPropagation?.();
        tv12h = !tv12h;
        LS.set("ra_tv12h", tv12h);
        idlePaint();
        if(typeof flash === "function") flash("TV Clock: " + (tv12h ? "12-hour" : "24-hour"));
        tvHudWake();
      });
    }
    if(lyrBox){
      const onLyr = ev => {
        ev?.stopPropagation?.();
        if(ev?.type === "contextmenu") ev?.preventDefault?.();
        if(ev?.type === "click" && tvMenuWasShutOn(lyrBox)) return;
        tvHudWake(5000);
        tvOpenLyrMenu(ev);
      };
      lyrBox.addEventListener?.("click", onLyr);
      lyrBox.addEventListener?.("contextmenu", onLyr);
    }
  }
  tv.hudBound = true;
}
function enterTV(){
  if($("#menu")?.style) $("#menu").style.display = "none";
  if($("#setup")?.classList?.contains("show")) closeSetupModal();
  tvGrace = performance.now() + 400;
  tv.lastPtrX = -1; tv.lastPtrY = -1;
  idleSet(true, { showHud:true });
}
function toggleTV(){ if(idle) idleSet(false); else enterTV(); }
function tvNextLabel(){
  if(loc.on && loc.q.length > 1){ const n = loc.q[(loc.i + 1) % loc.q.length]; return n ? "UP NEXT - " + (n.artists ? n.artists + " - " : "") + (n.name || n.file.name) : ""; }
  const cur = S.track?.uri;
  if(cur && rows.length){ const i = rows.findIndex(r => r.uri === cur); if(i >= 0 && rows[i + 1]?.label) return "UP NEXT - " + rows[i + 1].label.replace(/^\s*[♪▸]\s*/, ""); }
  return "";
}
function tvPaintLyrics(){
  if(typeof tv !== "object" || !tv) return;
  const box = $("#idlyr"), pEl = $("#idl_prev"), cEl = $("#idl_cur"), nEl = $("#idl_next");
  if(!box) return;
  const curLyr = typeof lyr !== "undefined" ? lyr : null;
  const curLyrFor = typeof lyrFor !== "undefined" ? lyrFor : null;
  const idx = typeof lyrIdx === "number" ? lyrIdx : -1;
  const valid = !!(idle && tvLyrOn && !isSpoilerMasked() && hasMod("discovery") && S.track && curLyr && curLyrFor === S.track.uri && !curLyr.none && !curLyr.err && !curLyr.instrumental && Array.isArray(curLyr.lines) && curLyr.lines.length);
  if(!valid){
    if(tv.lyrKey !== ""){
      tv.lyrKey = "";
      if(pEl) pEl.textContent = "";
      if(cEl) cEl.textContent = "";
      if(nEl) nEl.textContent = "";
    }
    box.hidden = true;
    return;
  }
  let prevTxt = "", curTxt = "", nextTxt = "", mode = "synced";
  if(curLyr.synced){
    prevTxt = idx > 0 ? (curLyr.lines[idx - 1]?.text || "") : "";
    curTxt = idx >= 0 ? (curLyr.lines[idx]?.text || "♪") : "♪";
    nextTxt = curLyr.lines[idx + 1]?.text || "";
  } else {
    const nonEmpty = curLyr.lines.map(l => String(l?.text || "").trim()).filter(Boolean);
    if(!nonEmpty.length){
      tv.lyrKey = "";
      if(pEl) pEl.textContent = "";
      if(cEl) cEl.textContent = "";
      if(nEl) nEl.textContent = "";
      box.hidden = true;
      return;
    }
    prevTxt = "UNSYNCED LYRICS";
    curTxt = nonEmpty[0] || "";
    nextTxt = nonEmpty[1] || "";
    mode = "plain";
  }
  const key = mode + "|" + prevTxt + "|" + curTxt + "|" + nextTxt;
  if(key !== tv.lyrKey){
    tv.lyrKey = key;
    if(box.dataset) box.dataset.mode = mode;
    if(pEl) pEl.textContent = prevTxt;
    if(cEl) cEl.textContent = curTxt;
    if(nEl) nEl.textContent = nextTxt;
  }
  box.hidden = false;
}
function tvPaintSpec(now){
  const cv = $("#idspec");
  if(!cv || typeof cv.getContext !== "function") return;
  if(now - tv.lastSpecAt < 33) return;
  tv.lastSpecAt = now;
  const g = cv.getContext("2d");
  if(!g) return;
  const W = cv.width || 152, H = cv.height || 24;
  g.clearRect(0, 0, W, H);
  const bArr = typeof bars !== "undefined" && Array.isArray(bars) ? bars : null;
  const pArr = typeof peaks !== "undefined" && Array.isArray(peaks) ? peaks : null;
  const hasAn = typeof an !== "undefined" && !!an;
  const vm = typeof visMode === "number" ? visMode : 0;
  const active = !isSpoilerMasked() && !!S.playing;
  const useLive = !!(active && bArr && hasAn && vm !== 2 && bArr.some(v => v > 0.15));
  const visCols = Array.isArray(T?.vis) ? T.vis : ["#1cd45a", "#e8dd22", "#eb4228"];
  let grad = T?.on || "#24f06b";
  if(typeof g.createLinearGradient === "function"){
    grad = g.createLinearGradient(0, H, 0, 0);
    visCols.forEach((c, i) => grad.addColorStop(i / Math.max(1, visCols.length - 1), c));
  }
  const bVal = typeof bass === "number" ? bass : 0;
  for(let i = 0; i < 19; i++){
    let frac = 0.08;
    if(active){
      if(useLive){
        frac = Math.max(0.08, Math.min(1, (bArr[i] || 0) / 16));
      } else {
        const phase = now * 0.0055 + i * 0.52;
        frac = Math.max(0.12, Math.min(0.95, 0.24 + 0.34 * Math.abs(Math.sin(phase)) + 0.24 * Math.abs(Math.cos(phase * 0.63 + i * 0.2)) + bVal * 0.25));
      }
    }
    const bh = Math.max(2, Math.round(frac * (H - 3)));
    const x = 1 + i * 8;
    g.fillStyle = active ? grad : (T?.dim || "rgba(255,255,255,0.2)");
    g.fillRect(x, H - bh, 6, bh);
    if(useLive && pArr && pArr[i] > 0.5){
      const py = Math.max(0, H - 1 - Math.round(Math.min(1, pArr[i] / 16) * (H - 2)));
      g.fillStyle = T?.cur || "#ffffff";
      g.fillRect(x, py, 6, 1);
    }
  }
}
function tvPaintProg(masked){
  const pos = (!masked && S.dur) ? Math.max(0, Math.min(S.dur, curPos())) : 0;
  const barI = $("#idbar i");
  if(barI) barI.style.width = (!masked && S.dur ? Math.min(100, pos / S.dur * 100) : 0) + "%";
  const elap = $("#idelap"), rem = $("#idrem");
  if(elap) elap.textContent = masked ? "--:--" : (S.dur ? fmt(pos) : (S.track ? "00:00" : "--:--"));
  if(rem) rem.textContent = masked ? "--:--" : (S.dur ? "-" + fmt(Math.max(0, S.dur - pos)) : "--:--");
}
function tvFrame(now){
  if(!idle) return;
  tvPaintSpec(now);
  if(now - tv.lastProgAt >= 250){
    tv.lastProgAt = now;
    tvPaintProg(isSpoilerMasked());
    if(tvLyricsActive() && typeof lyr === "object" && lyr?.synced && typeof tickLyrics === "function") tickLyrics(curPos());
    tvPaintLyrics();
    if(tv.lastPlay !== !!S.playing){ tv.lastPlay = !!S.playing; tvSyncHud(); }
  }
}
function idlePaint(){ if(!idle) return; const t = S.track, a = $("#idart"), aw = $("#idartwrap"), d = new Date(), masked = isSpoilerMasked();
  const root = $("#idle"); if(root?.dataset) root.dataset.layout = tvLayout;
  tvApplyArtAttrs();
  if($("#idsrc")) $("#idsrc").textContent = tvSourceBadge();
  const alb = $("#idalbum");
  if(alb){
    const albTxt = (!masked && tvShowAlbum && t?.album) ? String(t.album) : "";
    alb.textContent = albTxt;
    alb.style.display = albTxt ? "" : "none";
  }
  $("#idttl").textContent = masked ? "Mystery Track" : (t?.name || "DayAmp");
  $("#idsub").textContent = masked ? "Dayless Buzz-In - Spoiler Shield" : (t ? (t.artists || "Unknown artist") : "Ready to play");
  const nxt = (!masked && tvShowNext) ? tvNextLabel() : ""; $("#idnext").textContent = nxt; $("#idnext").style.display = nxt ? "" : "none";
  if(!masked && t?.artBig){
    if(a.src !== t.artBig) a.src = t.artBig;
    a.style.display = "";
    aw?.classList?.remove("no-art");
  } else {
    a.removeAttribute?.("src");
    a.style.display = "none";
    aw?.classList?.add("no-art");
  }
  aw?.classList?.toggle("playing", !!S.playing && !masked);
  tvPaintProg(masked);
  const h = d.getHours(), m = String(d.getMinutes()).padStart(2, "0");
  $("#idclock").textContent = tv12h ? ((h % 12) || 12) + ":" + m + (h < 12 ? " AM" : " PM") : String(h).padStart(2, "0") + ":" + m;
  $("#iddate").textContent = d.toLocaleDateString(undefined, { weekday:"short", month:"short", day:"numeric" });
  const isPhone = tvIsPhone(), driftX = Math.round(Math.sin(d.getMinutes()/60*Math.PI*2)*(isPhone ? 6 : 10)), driftY = Math.round(Math.cos(d.getMinutes()/60*Math.PI*2)*(isPhone ? 4 : 6));
  const stageEl = $("#idstage") || $("#idle");
  stageEl.style.transform = `translate(${driftX}px,${driftY}px)`;
  tvPaintLyrics();
  tvSyncHud();
  tvPaintSpec(performance.now()); }
function idleSet(v, opts){
  const want = !!v;
  if(want && idle){
    if(opts?.showHud) tvHudWake(3500);
    return;
  }
  if(!want && !idle) return;
  if(want){
    if(typeof ph === "object" && ph?.arrange && typeof photoArrangeSet === "function") photoArrangeSet(false);
    if(typeof ph === "object" && ph && !ph.books?.length && typeof photoBooksList === "function") photoBooksList().catch(() => {});
    if(typeof partyStageOn === "function" && partyStageOn() && typeof partyStageSet === "function") partyStageSet(false);
    if(typeof sngStageOn === "function" && sngStageOn() && typeof setSingStage === "function") setSingStage(false);
    if(typeof vpSt === "object" && vpSt?.stage && typeof vpSetStage === "function") vpSetStage(false);
    if(typeof stage === "number" && stage && typeof setStage === "function") setStage(false);
    if(typeof fill === "boolean" && fill && typeof setFill === "function") setFill(false);
    const fsEl = typeof document !== "undefined" ? document.fullscreenElement : null;
    if(fsEl && !fsEl.contains?.($("#idle"))){
      try{ document.exitFullscreen?.()?.catch?.(() => {}); }catch{}
    }
    const rSnap = tv.restorePending ? tv.restoreSnap : null;
    const midRestore = !!(rSnap && typeof localStorage !== "undefined" && localStorage.getItem("ra_bg") === rSnap.rawBg && localStorage.getItem("ra_mgstage") === rSnap.rawMgStage && ((typeof mgb === "object" && mgb?.busy) || !!(typeof mgb === "object" && mgb?.on) !== !!rSnap.wasMgbOn || !!(typeof ph === "object" && ph?.on) !== !!rSnap.wasPhOn));
    tv.sessionGen++;
    tv.bgGen++;
    tv.fsOwned = false;
    tv.allowNetLyr = !opts?.auto || (typeof LS === "object" && LS?.get?.("ra_tv_lyr") === true);
    tv.snap = midRestore ? { ...rSnap, backdropChanged:false, startedCyber:false, startedGlow:false } : tvSnapCapture();
    idle = true;
    document.body.classList.add("idle");
    const toastEl = $("#bg_toast");
    if(toastEl){ toastEl.classList?.remove?.("on"); toastEl.style.top = ""; }
    if(!wall){
      if(hasMod("milkdrop") && typeof initViz === "function" && (typeof viz === "undefined" || !viz) && (typeof viz2d === "undefined" || !viz2d) && !(typeof mgb === "object" && mgb?.on) && !(typeof ph === "object" && ph?.on) && !(typeof cyber === "object" && cyber?.on)) initViz();
      idleWall = true;
      if(typeof setWall === "function") setWall(true);
    }
    if(typeof fsHudHide === "function") fsHudHide();
    tvBindHud();
    if(tvLyricsCanFetch() && typeof loadLyrics === "function") loadLyrics();
    if(tvLyricsActive() && typeof lyr === "object" && lyr?.synced && typeof tickLyrics === "function") tickLyrics(curPos());
    if(typeof paintKara === "function") paintKara();
    wakeSync();
    idlePaint();
    if(opts?.showHud){
      tvHudWake(3500);
    } else {
      tvHudHide();
      const h = $("#idhint");
      if(h){
        h.textContent = tvIsPhone() ? "TAP SCREEN FOR TV CONTROLS" : "PRESS ESC OR SHIFT+T TO EXIT TV MODE - MOVE MOUSE FOR CONTROLS";
        h.classList.add("show"); clearTimeout(idleSet.t); idleSet.t = setTimeout(() => h.classList.remove("show"), 3800);
      }
    }
  } else {
    tv.sessionGen++;
    tv.bgGen++;
    tv.allowNetLyr = false;
    idle = false;
    idleAt = performance.now();
    clearTimeout(idleSet.t);
    $("#idhint")?.classList?.remove("show");
    tv.hudHover = false;
    tv.wandOpen = false;
    tvWandRender();
    tvHudHide();
    if(typeof menuClose === "function") menuClose();
    document.body.classList.remove("idle");
    document.body.classList.remove("tv-hud-show");
    if($("#idstage")) $("#idstage").style.transform = "";
    $("#idle").style.transform = "";
    if(tv.fsOwned && typeof document !== "undefined" && document.fullscreenElement){
      tv.fsOwned = false;
      try{ document.exitFullscreen?.()?.catch?.(() => {}); }catch{}
    }
    const snap = tv.snap;
    tv.snap = null;
    if(snap?.backdropChanged){
      try{ tvRestoreBackdrop(snap, tv.bgGen); }catch{}
    }
    if(idleWall){ idleWall = false; if(themeName !== "ghost" && !kara) setWall(false); }
    if(typeof paintKara === "function") paintKara();
    wakeSync();
  }
}
const idleWake = e => {
  if(e.type === "pointermove"){
    const mx = Math.abs(e.movementX || 0) + Math.abs(e.movementY || 0);
    const hasCoord = typeof e.clientX === "number" && typeof e.clientY === "number";
    const dc = !hasCoord ? 0 : (tv.lastPtrX >= 0 ? Math.abs(e.clientX - tv.lastPtrX) + Math.abs(e.clientY - tv.lastPtrY) : 0);
    if(hasCoord){ tv.lastPtrX = e.clientX; tv.lastPtrY = e.clientY; }
    if(mx < 4 && dc < 4) return;
  }
  idleAt = performance.now();
  if(idle){
    if(performance.now() < tvGrace && e.type === "pointermove") return;
    if(e.type !== "keydown") tvHudWake();
  }
};
function tvOnKeyDown(e){
  if(!idle || isEditableTarget(e.target) || $("#menu")?.style?.display === "block" || $("#setup")?.classList?.contains("show") || tips.on || (typeof DEMO_RIDE_STATE === "object" && DEMO_RIDE_STATE.active) || (typeof isAddToPlaylistPopoverOpen === "function" && isAddToPlaylistPopoverOpen())) return;
  const k = typeof e.key === "string" ? e.key.toLowerCase() : "";
  if((e.key === "Escape" || e.key === "Backspace") && !e.ctrlKey && !e.metaKey && !e.altKey){
    e.preventDefault(); e.stopImmediatePropagation?.();
    if(tv.wandOpen){ tvWandToggle(false); return; }
    idleSet(false); return;
  }
  if(e.shiftKey && k === "t" && !e.ctrlKey && !e.metaKey && !e.altKey){
    e.preventDefault(); e.stopImmediatePropagation?.(); idleSet(false); return;
  }
  if(!e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey){
    if(k === "b" && typeof ph === "object" && ph?.on){
      e.preventDefault(); e.stopImmediatePropagation?.(); tvWandToggle(); tvHudWake(); return;
    }
    if(k === "a"){
      e.preventDefault(); e.stopImmediatePropagation?.(); tvCycleArtSize(); tvHudWake(); return;
    }
    if(k === "l"){
      e.preventDefault(); e.stopImmediatePropagation?.();
      if(!hasMod("discovery")) return;
      const lyrLoaded = typeof lyr === "object" && lyr && typeof lyrFor === "string" && lyrFor === S.track?.uri;
      const want = tvLyrOn && !tvLyricsCanFetch() && !lyrLoaded ? true : !tvLyrOn;
      tvSetLyrics(want); tvHudWake(); return;
    }
    if(k === "f"){
      e.preventDefault(); e.stopImmediatePropagation?.(); tvToggleFs(); tvHudWake(); return;
    }
    if(k === " " || k === "arrowleft" || k === "arrowright" || k === "arrowup" || k === "arrowdown" || k === "[" || k === "]" || k === "z" || k === "x" || k === "c" || k === "v" || k === "b"){
      tvHudWake(2200);
    }
  }
}
for(const ev of ["pointermove", "pointerdown", "keydown", "wheel", "touchstart"]) addEventListener(ev, idleWake, { passive:true, capture:true });
addEventListener("keydown", tvOnKeyDown, true);
if(typeof addEventListener === "function") addEventListener("resize", () => { if(idle) tvSyncHud(); });
function tvAutoIdleAllowed(){
  const blockedFs = typeof document !== "undefined" && document.fullscreenElement && !document.fullscreenElement.contains?.($("#idle"));
  return !!(idleMs > 0 && !idle && S.playing && performance.now() - idleAt > idleMs && !blockedFs && !$("#setup").classList.contains("show") && !tips.on && $("#menu").style.display !== "block" && !stage && !fill && !isSpoilerMasked() && !(typeof sngStageOn === "function" && sngStageOn()) && !(typeof vpSt === "object" && vpSt?.stage) && !(typeof partyStageOn === "function" && partyStageOn()) && !(typeof DEMO_RIDE_STATE === "object" && DEMO_RIDE_STATE.active));
}
setInterval(() => {
  if(tvAutoIdleAllowed()) idleSet(true, { auto:true });
  idlePaint();
}, 1000);

/* ================= unified Settings modal (shortcut: ,) ================= */
function openSettings(tab = "gen"){
  resetBonusCleanup(null);
  $("#setup .h").textContent = "DayAmp Settings";
  const tabs = [["gen","General"],["vis","Visuals & TV"],["aud","Audio & Lyrics"],["lay","Layout & Account"]];
  const render = () => {
    const body = $("#setupBody"); body.textContent = "";
    const tb = document.createElement("div"); tb.className = "tabs";
    for(const [id, lbl] of tabs){ const b = document.createElement("button"); b.textContent = lbl; if(id === tab) b.className = "on"; b.onclick = () => { tab = id; render(); }; tb.append(b); }
    body.append(tb);
    const wrap = document.createElement("div");
    const row = (title, sub, ctrl) => { const r = document.createElement("div"); r.className = "srow"; const l = document.createElement("div"); l.textContent = title;
      if(sub){ const sm = document.createElement("small"); sm.textContent = sub; l.append(sm); } r.append(l, ctrl); wrap.append(r); };
    const tog = (on, fn, lblOn = "ON", lblOff = "OFF") => { const b = document.createElement("button"); b.style.margin = "0"; b.textContent = on ? lblOn : lblOff; if(on) b.className = "on"; b.onclick = () => { fn(); render(); }; return b; };
    const btn = (lbl, fn, cls) => { const b = document.createElement("button"); b.style.margin = "0"; b.textContent = lbl; if(cls) b.className = cls; b.onclick = fn; return b; };
    if(tab === "gen"){
      const thHead = document.createElement("div"); thHead.className = "th_head";
      const thActive = document.createElement("span"); thActive.className = "th_active";
      const thFilter = document.createElement("input"); thFilter.id = "th_q"; thFilter.placeholder = `Filter ${Object.keys(THEMES).length} themes (e.g. trans, pride, outrun)…`;
      thFilter.style.cssText = "flex:1 1 180px;margin:0";
      thHead.append(thFilter, thActive);
      const thg = document.createElement("div"); thg.className = "more th_grid";
      const drawThemes = () => {
        const q = thFilter.value.trim().toLowerCase();
        thActive.textContent = skin.on ? ("Skin: " + skin.name) : ("Active: " + (THEMES[themeName]?.name || themeName));
        thg.textContent = "";
        for(const k of Object.keys(THEMES)){
          const info = THEMES[k];
          if(q && !info.name.toLowerCase().includes(q) && !k.includes(q)) continue;
          const b = document.createElement("button");
          b.className = "th_btn";
          b.dataset.th = k;
          if(!skin.on && k === themeName) b.classList.add("on");
          const sw = document.createElement("span");
          sw.className = "th_swatch" + (k === "chameleon" ? " cham" : "");
          if(k !== "chameleon"){
            const c1 = info.frame || THEMES.steel.frame;
            const c2 = info.on || THEMES.steel.on;
            const c3 = (!info.acc || info.acc === "#000" || info.acc === "#000000") ? (info.tb1 || c2) : info.acc;
            [c1, c2, c3].forEach(col => { const d = document.createElement("i"); d.style.background = col; sw.append(d); });
          }
          const nm = document.createElement("span"); nm.className = "th_nm"; nm.textContent = info.name;
          b.append(sw, nm);
          b.onclick = () => { applyTheme(k); themeHello(); drawThemes(); };
          thg.append(b);
        }
      };
      thFilter.oninput = drawThemes;
      drawThemes();
      wrap.append(thHead, thg);
      row("Classic 3-window stack", "Lock to classic Winamp Main + EQ + Playlist", tog(classic, () => setClassic(!classic)));
      row("Quiet Menus (hide Retro Vault)", "Hide retro museum toys from the main menu (still in Jump 'J')", tog(quietUi, () => { quietUi = !quietUi; LS.set("ra_quiet_ui", quietUi ? 1 : 0); }));
      row("Streamer mode", "Hide the page address when entering fullscreen", tog(streamer, () => { streamer = !streamer; LS.set("ra_stream", streamer); }));
      if(hasMod("discovery")) row("Artist genre lookups", "Use MusicBrainz / Wikidata for Noise Atlas HERE", tog(mbOn, () => { mbOn = !mbOn; LS.set("ra_mb", mbOn); }));
      row("Windows wobble to bass", "Subtle bounce on strong low end", tog(!!fx.wobble, () => { fx.wobble = !fx.wobble; LS.set("ra_fx", fx); }));
      row("Button wear patina", "Classic aged wear on frequently clicked buttons", tog(!!fx.patina, () => { fx.patina = !fx.patina; LS.set("ra_fx", fx); paintWear(); }));
    } else if(tab === "vis"){
      row("TV Mode (fullscreen ambient)", "Live backgrounds, Now Playing HUD & synced lyrics (Shift+T)", btn(idle ? "Exit TV Mode" : "Launch TV Mode", toggleTV, "on"));
      const lb = document.createElement("div"); lb.style.cssText = "display:flex;gap:3px;flex-wrap:wrap";
      for(const l of TV_LAYOUTS){ const b = btn(l.short, () => { tvSetLayout(l.id, true); render(); }, tvLayout === l.id ? "on" : ""); b.style.padding = "3px 7px"; lb.append(b); }
      row("TV Mode layout preset", "Cinema Lyrics, MTV Lower-Third, or Minimal Corner", lb);
      const ab = document.createElement("div"); ab.style.cssText = "display:flex;gap:3px;flex-wrap:wrap";
      for(const x of TV_ART_SIZES){ const b = btn(x.short, () => { tvSetArtSize(x.id, true); render(); }, tvArtSize === x.id ? "on" : ""); b.style.padding = "3px 7px"; ab.append(b); }
      row("TV album art size", "Standard, Large, Showcase (XL), or Hidden (A inside TV)", ab);
      const sb2 = document.createElement("div"); sb2.style.cssText = "display:flex;gap:3px;flex-wrap:wrap";
      for(const x of TV_ART_STYLES){ const b = btn(x.short, () => { tvSetArtStyle(x.id, true); render(); }, tvArtStyle === x.id ? "on" : ""); b.style.padding = "3px 7px"; sb2.append(b); }
      row("TV album art style", "Vinyl Sleeve, Clean Cover, Gallery Frame, or Spinning Disc", sb2);
      if(hasMod("discovery")) row("TV synced lyrics overlay", "Show active + prev/next lyrics in TV Mode (L)", tog(tvLyrOn, () => tvSetLyrics(!tvLyrOn, true)));
      const ib = document.createElement("div"); ib.style.cssText = "display:flex;gap:3px;flex-wrap:wrap";
      for(const [ms, lbl] of IDLE_OPTS){ const b = btn(lbl, () => { setIdleMs(ms); render(); }, idleMs === ms ? "on" : ""); b.style.padding = "3px 7px"; ib.append(b); }
      row("TV auto-idle timeout", "Automatically enter TV Mode while playing", ib);
      row("TV clock format", "12-hour AM/PM or 24-hour clock", tog(tv12h, () => { tv12h = !tv12h; LS.set("ra_tv12h", tv12h); idlePaint(); }, "12-HOUR", "24-HOUR"));
      row("Keep screen awake", "Hold Screen Wake Lock while DayAmp is open", tog(stayAwake, () => { setStayAwake(!stayAwake); render(); }));
      if(hasMod("milkdrop")){
        const rng = document.createElement("input"); rng.type = "range"; rng.min = "20"; rng.max = "100"; rng.step = "5"; rng.value = String(Math.round(vizDim*100)); rng.style.cssText = "width:110px;margin:0";
        const rWrap = document.createElement("div"); rWrap.className = "srow";
        const rLbl = document.createElement("div"); rLbl.innerHTML = `MilkDrop brightness (<span id="st_vdim_val">${Math.round(vizDim*100)}%</span>)<small>Dim MilkDrop without dimming player windows</small>`;
        rng.oninput = () => { const v = +rng.value; setVizDim(v/100); if($("#st_vdim_val")) $("#st_vdim_val").textContent = Math.round(v) + "%"; };
        rWrap.append(rLbl, rng); wrap.append(rWrap);
        row("Reduce flashing (calm)", "Smooth sudden luminance jumps in MilkDrop", tog(calm, () => setCalm(!calm)));
        row("Force every display frame", "Bypass adaptive frame-pacing on MilkDrop", tog(vizFull, () => { vizFull = !vizFull; LS.set("ra_vfull", vizFull); }));
        row("Preset library maintenance", pban.size + " banned · " + pfav.size + " ★ starred", btn("Un-ban all (" + pban.size + ")", () => { pban.clear(); LS.set("ra_pban", []); flash("Un-banned all MilkDrop presets"); render(); }));
      }
    } else if(tab === "aud"){
      const sb = document.createElement("div"); sb.style.cssText = "display:flex;gap:4px";
      for(const [m, l] of [["synth","Synth"],["tab","Tab Audio"],["mic","Mic"]]){ const b = btn(l, async () => { await setSource(m); render(); }, srcMode === m ? "on" : ""); b.style.padding = "3px 8px"; sb.append(b); }
      row("Visualizer audio source", "Real audio requires Tab share or Mic", sb);
      if(typeof tapBeatSync === "function"){
        const tb2 = document.createElement("div"); tb2.style.cssText = "display:flex;gap:4px";
        tb2.append(
          btn((typeof lockedBpm === "number" && lockedBpm ? "Tap (" + lockedBpm + " BPM)" : "Tap Beat"), () => { tapBeatSync(); render(); }, (typeof lockedBpm === "number" && lockedBpm) ? "on" : ""),
          btn("Clear", () => { if(typeof clearTapBeat === "function") clearTapBeat(); render(); })
        );
        row("Tap-tempo beat lock", "Works over Bluetooth headphones or mobile", tb2);
      }
      if(typeof setMicBoost === "function"){
        const mr = document.createElement("input"); mr.type = "range"; mr.min = "1.0"; mr.max = "4.0"; mr.step = "0.2";
        const initBoost = typeof micBoost === "number" ? micBoost : 2.2;
        mr.value = String(initBoost); mr.style.cssText = "width:110px;margin:0";
        const mWrap = document.createElement("div"); mWrap.className = "srow";
        const mLbl = document.createElement("div"); mLbl.innerHTML = `Room Mic preamp (<span id="st_mic_val">${initBoost.toFixed(1)}x</span>)<small>Boosts phone/laptop mic sensitivity for visuals</small>`;
        mr.oninput = () => { const v = +mr.value; setMicBoost(v); if($("#st_mic_val")) $("#st_mic_val").textContent = v.toFixed(1) + "x"; };
        mWrap.append(mLbl, mr); wrap.append(mWrap);
      }
      if(hasMod("discovery")){
        row("Karaoke over wallpaper", "Big synced lyrics over MilkDrop (K)", tog(kara, () => setKara(!kara)));
        row("Chrono Tuner expanded crate", "Show 25+ tracks in Playlist on tune / SCAN", tog(tMore, () => { $("#t_more")?.click(); }));
        row("Noise Atlas discovery feed", "Stream scanned genre songs into Playlist", tog(aMore, () => { $("#a_more")?.click(); }));
        row("Chrono Tuner static hiss", "Current: " + hiss.toUpperCase(), btn("Cycle (" + hiss.toUpperCase() + ")", () => { $("#t_hiss")?.click(); render(); }));
      }
    } else {
      row("Always-on-top Mini Player", "Document Picture-in-Picture floating widget", tog(!!pip, async () => { await miniPlayer(); }, "OPEN", "LAUNCH"));
      row("Tidy / snap windows", "Line up open windows neatly", btn("Line up", lineUp));
      row("Reset default layout", "Restore Steel '97 default window positions (Home)", btn("Reset layout", resetLayout));
      row("Spotify connection", tok ? "Connected" : "Not connected", btn("Account & Setup…", () => showSetup()));
      const prof = window.DAYAMP_PROFILE ? `${window.DAYAMP_PROFILE.profile} (${window.DAYAMP_PROFILE.modules.length} modules active)` : "full (all 10 modules active)";
      row("Loaded features", prof, btn("Shortcuts…", showKeys));
    }
    body.append(wrap);
    const ft = document.createElement("div"); ft.style.marginTop = "12px";
    const cl = document.createElement("button"); cl.id = "cl"; cl.textContent = "Close"; cl.onclick = () => { $("#setupBody").innerHTML = ""; $("#setup").classList.remove("show"); };
    ft.append(cl); body.append(ft);
  };
  render(); $("#setup").classList.add("show");
}

/* ================= Discord Game Night Invite & Tunnel Guide ================= */
function discordPartyOpen(){
  resetBonusCleanup(null);
  $("#setup .h").textContent = "Play With Friends on Discord";
  const body = $("#setupBody");
  body.textContent = "";
  const activeRoom = (typeof partyHost === "object" && partyHost.room) || (typeof sng === "object" && sng.room) || null;
  const guestTunnelLive = !!(activeRoom && (typeof partyIsDiscordReady === "function" ? partyIsDiscordReady(activeRoom) : activeRoom.guestTunnel));
  const wrap = document.createElement("div");
  wrap.style.cssText = "display:flex;flex-direction:column;gap:8px;font:12px/1.45 'Segoe UI',Tahoma,sans-serif;max-width:520px";

  const status = document.createElement("div");
  status.id = "dp_status";
  status.style.cssText = "padding:7px 10px;border-radius:4px;font:bold 11px Consolas,monospace;border:1px solid "
    + (guestTunnelLive ? "var(--ui-act-border,#39b56a);background:var(--ui-well,rgba(12,68,36,.35));color:var(--ui-fg-lcd,#8effbe)" : "var(--ui-border-strong,#c8942e);background:var(--ui-bg-2,rgba(68,48,10,.35));color:var(--ui-fg,#ffd87a)");
  status.textContent = guestTunnelLive
    ? "Guest-only HTTPS tunnel ACTIVE (" + activeRoom.base + ") - friends receive a PIN-locked controller link without host access!"
    : "Host window stays local (" + location.origin + "). If you launched with 'python3 tools/discord_party.py', clicking 'Host Room' in any game uses your --public-url guest link automatically; otherwise run:";
  wrap.append(status);

  const cmdRow = document.createElement("div");
  cmdRow.style.cssText = "display:flex;gap:6px;align-items:center;background:var(--ui-well,#0a1020);border:1px solid var(--ui-border,#354b80);padding:6px 8px;border-radius:4px";
  const cmdCode = document.createElement("code");
  cmdCode.id = "dp_cmd";
  cmdCode.style.cssText = "flex:1;font:bold 11px Consolas,monospace;color:var(--ui-fg-lcd,#7affd4);word-break:break-all";
  cmdCode.textContent = "python3 tools/discord_party.py";
  const cpBtn = document.createElement("button");
  cpBtn.id = "dp_copy_cmd";
  cpBtn.textContent = "Copy Command";
  cpBtn.onclick = () => {
    if(typeof partyCopyText === "function") partyCopyText(cmdCode.textContent, "Copied Discord launcher command!");
    else if(navigator.clipboard?.writeText) navigator.clipboard.writeText(cmdCode.textContent).then(() => flash("Copied Discord launcher command!")).catch(() => {});
  };
  cmdRow.append(cmdCode, cpBtn);
  wrap.append(cmdRow);

  const steps = document.createElement("ol");
  steps.style.cssText = "margin:0;padding-left:18px;display:flex;flex-direction:column;gap:4px";
  for(const txt of [
    "Run `python3 tools/discord_party.py` (tunnels ONLY --guest-port via Cloudflared/Tailscale and enforces --require-pin).",
    "Join a Discord Voice Channel and Screen Share your DayAmp browser window with Tab/App Audio enabled.",
    "Toggle the Blurple 'Discord' overlay button in any party game or Stage Mode to highlight who's talking, who's up, who's picking, and who's next (or add /#overlay=discord as a transparent OBS Browser Source).",
    "Click 'Discord / Phone Room' -> 'Copy Discord Invite' so friends can buzz in, drop Hat topics, and tap 'Voice Ring: LIVE' on their phone or browser."
  ]){
    const li = document.createElement("li");
    li.textContent = txt;
    steps.append(li);
  }
  wrap.append(steps);

  const quick = document.createElement("div");
  quick.className = "phbar";
  quick.style.cssText = "gap:6px;flex-wrap:wrap;margin-top:4px";
  const launch = (lbl, fn) => {
    if(typeof fn !== "function") return;
    const b = document.createElement("button");
    b.textContent = lbl;
    b.onclick = () => fn();
    quick.append(b);
  };
  launch("DayCut! Save-One-Track", typeof daycutOpen === "function" ? () => daycutOpen({ stage:true }) : null);
  launch("Day's Line Hoedown", typeof whoselineOpen === "function" ? () => whoselineOpen("hoedown", { stage:true }) : null);
  launch("Daypardy! Board", typeof jeopardyOpen === "function" ? () => jeopardyOpen("classic", { fresh:true, stage:true }) : null);
  launch("DayTrivia Showdown", typeof triviaOpen === "function" ? () => triviaOpen({ stage:true }) : null);
  launch("Dayless Buzz-In", typeof songlessOpen === "function" ? () => songlessOpen(null, { stage:true }) : null);
  launch("Sing Stage", typeof setSingStage === "function" ? () => { $("#setup").classList.remove("show"); setSingStage(true); } : null);
  wrap.append(quick);

  const ft = document.createElement("div");
  ft.className = "phbar";
  const cl = document.createElement("button");
  cl.id = "cl"; cl.textContent = "Close";
  cl.onclick = () => { body.textContent = ""; $("#setup").classList.remove("show"); };
  ft.append(cl);

  body.append(wrap, ft);
  $("#setup").classList.add("show");
}

/* ================= Winamp 'J' — Jump to Anything (zero browser shortcut conflicts!) ================= */
function openJump(){
  resetBonusCleanup(null);
  $("#setup .h").textContent = "Jump to Anything  (J)";
  $("#setupBody").innerHTML = `<input id="j_in" placeholder="window, theme, year (e.g. 1994), genre, TV mode, settings…" autocomplete="off">
    <div class="jlist" id="j_list"></div>
    <div style="margin-top:8px;display:flex;justify-content:space-between;align-items:center;font-size:11px;opacity:.75"><span>↑↓ select · Enter run · Esc close</span><button id="cl">Close</button></div>`;
  const inp = $("#j_in"), listEl = $("#j_list"); let sel = 0, cur = [];
  const base = [
    { lbl:idle ? "Exit TV Mode" : "Enter TV Mode", tag:"ACTION", fn:toggleTV },
    { lbl:"Open Settings", tag:"ACTION", fn:() => openSettings() },
    ...(hasMod("milkdrop") ? [{ lbl:"Toggle MilkDrop Wallpaper", tag:"ACTION", fn:() => setWall(!wall) }] : []),
    { lbl:"Always-on-top Mini Player", tag:"ACTION", fn:miniPlayer },
    { lbl:"Play Local Audio Files…", tag:"FILE", fn:() => locPick(false) },
    ...(typeof virtualPianoOpen === "function" ? [
      { lbl:"Piano & MIDI Studio", tag:"STUDIO", fn:virtualPianoOpen },
      { lbl:"Start Disklavier Piano Recital", tag:"STUDIO", fn:() => { virtualPianoOpen(); vpStartRecital?.().catch(() => {}); } }
    ] : []),
    ...(typeof setSingStage === "function" ? [{ lbl:"Sing Stage", tag:"SING", fn:() => setSingStage(true) }] : []),
    ...(typeof singFreeStart === "function" ? [{ lbl:"Just Sing-Along", tag:"SING", fn:() => { if(typeof setSingStage === "function") setSingStage(true); singFreeStart(true); } }] : []),
    ...(typeof singVoteOpen === "function" ? [{ lbl:"Vote: Best Singer", tag:"SING", fn:() => singVoteOpen() }] : []),
    ...(typeof tapBeatSync === "function" ? [{ lbl:"Tap Beat (Lock BPM)", tag:"AUDIO", fn:tapBeatSync }] : []),
    ...(typeof jeopardyOpen === "function" ? [{ lbl:"Daypardy! Party Board", tag:"GAME", fn:() => jeopardyOpen("classic", { fresh:true, stage:true }) }] : []),
    ...(typeof daycutOpen === "function" ? [{ lbl:"DayCut! (Songs, TV, Movies & Games)", tag:"GAME", fn:() => daycutOpen({ stage:true }) }] : []),
    ...(typeof songlessOpen === "function" ? [{ lbl:"Dayless Buzz-In", tag:"GAME", fn:() => songlessOpen(null, { stage:true }) }] : []),
    ...(typeof triviaOpen === "function" ? [{ lbl:"DayTrivia Showdown", tag:"GAME", fn:() => triviaOpen({ stage:true }) }] : []),
    ...(typeof whoselineOpen === "function" ? [{ lbl:"It's Day's Line Anyway! & Piano Hoedown", tag:"GAME", fn:() => whoselineOpen("hoedown", { stage:true }) }] : []),
    { lbl:"Play on Discord (Invite Guide)", tag:"PARTY", fn:discordPartyOpen },
    ...(typeof snakeOpen === "function" ? [{ lbl:"Neon Snake 1979", tag:"GAME", fn:snakeOpen }] : []),
    ...(typeof metronomeOpen === "function" ? [{ lbl:"Tap BPM Metronome", tag:"STUDIO", fn:metronomeOpen }] : []),
    ...(typeof phreakArchive === "function" ? [{ lbl:"Bell Phreak Archive", tag:"LAB", fn:() => phreakArchive(0) }] : []),
    ...(typeof blackBox === "function" ? [{ lbl:"Black Box Sim", tag:"BOX", fn:blackBox }] : []),
    ...(typeof weirdLabOpen === "function" ? [{ lbl:"Weird Machines Lab", tag:"LAB", fn:() => weirdLabOpen(0) }] : []),
    ...(typeof mugenStudioOpen === "function" ? [{ lbl:"M.U.G.E.N. Stage Studio", tag:"STUDIO", fn:mugenStudioOpen }] : []),
    ...(typeof photoStudioOpen === "function" ? [{ lbl:"Photos & Scrapbook Studio", tag:"STUDIO", fn:photoStudioOpen }] : []),
    ...(typeof photoPrepOpen === "function" ? [{ lbl:"DayPrep · Scrapbook Media Converter", tag:"TOOL", fn:() => photoPrepOpen() }] : []),
    ...(typeof songKitOpen === "function" ? [{ lbl:"DayKit · Song Kit (SM / UltraStar / Memories)", tag:"KIT", fn:() => songKitOpen(typeof S === "object" ? S.track?.uri : "") }] : []),
    ...(typeof demoRideStart === "function" ? [{ lbl:"Demo Showcase Tour", tag:"DEMO", fn:() => demoRideStart() }] : []),
    ...(hasMod("milkdrop") && typeof vizSurfSet === "function" ? [{ lbl:"Channel Surf Auto-Mix: " + (typeof vizSurf === "object" && vizSurf?.on ? "ON (" + (typeof vizSurfEveryLabel === "function" ? vizSurfEveryLabel() : vizSurf.every) + ")" : "OFF"), tag:"SURF", fn:() => vizSurfSet(!(typeof vizSurf === "object" && vizSurf?.on), { immediate: !(typeof vizSurf === "object" && vizSurf?.on) }) }] : []),
    ...(hasMod("milkdrop") && typeof photoDownloadPoster === "function" ? [
      { lbl:"Export Scrapbook PNG Poster", tag:"PNG", fn:() => photoDownloadPoster() },
      { lbl:"Export Cassette J-Card PNG (1600×1040)", tag:"JCARD", fn:() => photoDownloadPoster({ format:"jcard" }) }
    ] : []),
    { lbl:"Load .wsz Classic Skin…", tag:"SKIN", fn:skinPick },
    ...Object.keys(LAYOUT_PRESETS).map(k => ({ lbl:"Layout: " + LAYOUT_PRESETS[k].name, tag:"LAYOUT", fn:() => applyLayout(k) })),
    ...[["Visuals (MilkDrop, M.U.G.E.N., Photos)","viz"],["Playlist","pl"],["Equalizer","eq"],["Chrono Tuner","tun"],["Noise Atlas","atl"],["Album Art","art"],["Lyrics","lyr"],["Area Map","amap"],["Step Stream","stp"],["Sing","sng"]].filter(([, id]) => !!$("#" + id)).map(([n,id]) => ({ lbl:n, tag:vis[id] ? "WINDOW (OPEN)" : "WINDOW", fn:() => showWin(id, true) })),
    ...(typeof dayGrooveOpen === "function" ? [{ lbl:"DayGroove! Synth & Drum Studio", tag:"STUDIO", fn:() => dayGrooveOpen("jam") }] : []),
    ...Object.keys(THEMES).map(k => ({ lbl:"Theme: " + THEMES[k].name, tag:"THEME", fn:() => { applyTheme(k); themeHello(); } })),
    ...boxRows().filter(b => !MAIN_SURFACED_BOXES.has(b.label) && b.label !== "Bell Phreak Archive & Tone Lab").map(b => ({ lbl:b.label, tag:"BOX", fn:b.fn }))
  ];
  const localRowsIdx = typeof loc === "object" && Array.isArray(loc.q) ? loc.q.slice(0, 200).map((t, idx) => ({
    lbl:"▶ " + (t.artists ? t.artists + " - " : "") + (t.name || t.file?.name || "Track"),
    tag:"TRACK",
    fn:() => { showWin("pl", true); locPlay(idx); }
  })) : [];
  const plTrackIdx = typeof rows !== "undefined" && Array.isArray(rows) ? rows.filter(r => r && r.kind === "track").slice(0, 100).map(r => ({
    lbl:"▶ " + String(r.label || "").replace(/^\s*♪\s*/, ""),
    tag:"TRACK",
    fn:() => { showWin("pl", true); r.act?.(rows.indexOf(r)); }
  })) : [];
  const close = () => { $("#setupBody").innerHTML = ""; $("#setup").classList.remove("show"); };
  const run = it => { if(!it) return; close(); it.fn(); };
  const paint = () => {
    const q = inp.value.trim().toLowerCase();
    const trackMatches = q ? [...localRowsIdx, ...plTrackIdx].filter(x => x.lbl.toLowerCase().includes(q)).slice(0, 8) : [];
    cur = q ? [...trackMatches, ...base.filter(x => (x.lbl + " " + x.tag).toLowerCase().includes(q))] : base.slice(0, 14);
    if(hasMod("discovery") && typeof Y0 === "number" && /^(19|20)\d\d$/.test(q) && +q >= Y0 && +q <= Y1) cur.unshift({ lbl:"Chrono Tuner → " + q, tag:"YEAR", fn:() => { showWin("tun", true); tune(+q); } });
    if(hasMod("discovery") && typeof GENRES !== "undefined" && Array.isArray(GENRES) && q.length >= 2){
      const gs = GENRES.filter(g => g.n.toLowerCase().includes(q)).slice(0, 6);
      for(const g of gs) cur.push({ lbl:"Noise Atlas → " + g.n, tag:"GENRE", fn:() => { showWin("atl", true); setScan(null); tuneGenre(g); } });
    }
    cur = cur.slice(0, 18); sel = Math.max(0, Math.min(sel, cur.length - 1));
    listEl.textContent = "";
    cur.forEach((it, i) => { const d = document.createElement("div"); d.className = "jitem" + (i === sel ? " sel" : "");
      const a = document.createElement("span"); a.textContent = it.lbl; const b = document.createElement("span"); b.className = "jt"; b.textContent = it.tag;
      d.append(a, b);
      d.onpointerenter = () => { if(sel === i) return; listEl.children[sel]?.classList.remove("sel"); sel = i; d.classList.add("sel"); };
      d.onclick = () => run(it); listEl.append(d); });
    if(!cur.length){ const d = document.createElement("div"); d.className = "jitem"; d.style.opacity = ".65"; d.textContent = "No match — try a track, window, theme, year, or genre"; listEl.append(d); }
  };
  inp.oninput = () => { sel = 0; paint(); };
  inp.onkeydown = e => {
    if(e.key === "ArrowDown"){ e.preventDefault(); sel = Math.min(cur.length - 1, sel + 1); paint(); listEl.children[sel]?.scrollIntoView({ block:"nearest" }); }
    else if(e.key === "ArrowUp"){ e.preventDefault(); sel = Math.max(0, sel - 1); paint(); listEl.children[sel]?.scrollIntoView({ block:"nearest" }); }
    else if(e.key === "Enter"){ e.preventDefault(); run(cur[sel]); }
  };
  $("#cl").onclick = close;
  $("#setup").classList.add("show"); paint(); setTimeout(() => inp.focus(), 20);
}

/* ================= mini player (a small always-on-top window; Chrome / Edge) ================= */
let pip = null;
const PIP_CSS = `*{box-sizing:border-box} html,body{margin:0;height:100%;overflow:hidden;background:var(--lcd,#000);color:var(--on,#0e0);font-family:VT323,ui-monospace,Consolas,monospace;user-select:none}
  canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
  #o{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:space-between;padding:6px 8px;background:linear-gradient(rgba(0,0,0,.62),rgba(0,0,0,.12) 45%,rgba(0,0,0,.7))}
  #t{font-size:22px;line-height:20px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-shadow:0 0 5px var(--glow,#0f0),0 1px 3px #000}
  #s{font-size:15px;line-height:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;opacity:.85;text-shadow:0 1px 3px #000}
  #b{display:flex;gap:6px;align-items:center} #c{flex:1;text-align:right;font-size:20px;text-shadow:0 1px 3px #000}
  #g{height:4px;background:rgba(255,255,255,.2);margin:4px 0} #g i{display:block;height:100%;width:0;background:var(--on,#0e0)}
  button{width:34px;height:24px;padding:0;border-radius:0;display:flex;align-items:center;justify-content:center;cursor:pointer;background:linear-gradient(var(--bhi,#eee),var(--btn,#aaa));border:1px solid;border-color:var(--bhi,#eee) var(--blo,#444) var(--blo,#444) var(--bhi,#eee)}
  button:active{background:linear-gradient(var(--btn,#aaa),var(--bhi,#eee))} svg{width:14px;height:11px;fill:var(--ink,#111)}
  #pip_like{width:26px;font:bold 14px/1 Tahoma,sans-serif;color:var(--ink,#111)} #pip_like.on{color:#d92045} #pip_like[hidden]{display:none}`;
const PIP_HTML = `<canvas id="v"></canvas><div id="o"><div><div id="t"></div><div id="s"></div></div><div><div id="g"><i></i></div><div id="b">
  <button id="p" aria-label="Previous"><svg viewBox="0 0 13 10"><rect x="0" y="1" width="2" height="8"/><path d="M2 5 7 1v8zM7 5l5-4v8z"/></svg></button>
  <button id="pp" aria-label="Play or pause"><svg viewBox="0 0 13 10"><path id="ppi" d="M3 0l8 5-8 5z"/></svg></button>
  <button id="n" aria-label="Next"><svg viewBox="0 0 13 10"><path d="M1 1l5 4-5 4zM6 1l5 4-5 4z"/><rect x="11" y="1" width="2" height="8"/></svg></button><button id="pip_like" aria-label="Favorite track" title="Save to Favorites (L)">♡</button><div id="c"></div></div></div></div>`;
async function miniPlayer(){
  if(pip){ pip.close(); return; }
  if(!("documentPictureInPicture" in window)) return flash("The mini player needs Chrome or Edge");
  let w; try{ w = await documentPictureInPicture.requestWindow({ width:320, height:132 }); }catch{ return flash("The mini player was blocked — try it from the menu again"); }
  const d = w.document; d.title = "DayAmp"; for(const l of $$("link[rel=stylesheet]")) d.head.appendChild(l.cloneNode());
  d.head.appendChild(Object.assign(d.createElement("style"), { textContent:PIP_CSS })); d.body.innerHTML = PIP_HTML;   // fixed markup; every changing text goes in by textContent
  d.getElementById("p").onclick = () => ctl.prev(); d.getElementById("n").onclick = () => ctl.next(); d.getElementById("pp").onclick = () => S.playing ? ctl.pause() : ctl.play();
  const plBtn = d.getElementById("pip_like");
  if(plBtn) plBtn.onclick = () => { if(typeof toggleTrackFavorite === "function") toggleTrackFavorite(S.track); else if(typeof toggleLike === "function") toggleLike(); };
  w.addEventListener("wheel", e => nudgeVol(e.deltaY < 0 ? 4 : -4), { passive:true });
  w.addEventListener("pagehide", () => { pip = null; });
  pip = w; pip._g = d.getElementById("v").getContext("2d"); pip._t = 0; pip._k = ""; initAudio(); initViz(); pipFrame(performance.now());
}
function pipFrame(now){
  if(!pip || now - pip._t < 33) return; pip._t = now; const d = pip.document, cv = d.getElementById("v"), t = S.track;
  const cw = Math.max(1, Math.round(pip.innerWidth * (pip.devicePixelRatio || 1))), ch = Math.max(1, Math.round(pip.innerHeight * (pip.devicePixelRatio || 1)));
  if(cv.width !== cw || cv.height !== ch){ cv.width = cw; cv.height = ch; }
  if(viz){ try{ pip._g.filter = "brightness(" + vizDim + ")"; pip._g.drawImage(calm ? $("#mdo") : $("#mdc"), 0, 0, cw, ch); }catch{} }
  const masked = isSpoilerMasked();
  const curFav = !masked && !!t && (typeof isTrackFavorited === "function" ? isTrackFavorited(t) : false);
  const key = themeName + "|" + (masked ? "__masked__" : (t?.uri || "")) + "|" + S.playing + "|" + (masked ? 0 : Math.floor(curPos()/1000)) + "|" + T.on + "|" + masked + "|" + curFav;
  if(key === pip._k) return; pip._k = key;
  const pipTh = (typeof T === "object" && T) || (typeof THEMES === "object" && THEMES && THEMES[themeName]) || {};
  for(const k of Object.keys(pipTh)) if(k !== "name" && typeof pipTh[k] === "string") d.documentElement.style.setProperty("--" + k, pipTh[k]);
  d.getElementById("t").textContent = masked ? "Mystery Track" : (t?.name || "DayAmp"); d.getElementById("s").textContent = masked ? "Dayless Spoiler Shield" : (t ? t.artists : (tok ? "Nothing playing" : "Not connected"));
  d.getElementById("c").textContent = !masked && S.dur ? fmt(curPos()) : ""; d.querySelector("#g i").style.width = (!masked && S.dur ? Math.min(100, curPos()/S.dur*100) : 0) + "%";
  d.getElementById("ppi").setAttribute("d", S.playing ? "M3 0h3v10H3zM8 0h3v10H8z" : "M3 0l8 5-8 5z");
  const plBtn = d.getElementById("pip_like");
  if(plBtn){
    plBtn.hidden = masked || !t;
    plBtn.classList?.toggle?.("on", curFav);
    plBtn.textContent = curFav ? "♥" : "♡";
    plBtn.title = curFav ? "Remove from Favorites (L)" : "Save to Favorites (L)";
    plBtn.setAttribute?.("aria-pressed", curFav ? "true" : "false");
  }
}

/* ================= setup dialog ================= */
function showSetup(err){
  resetBonusCleanup(null);
  $("#setup .h").textContent = "DayAmp Setup — connect Spotify";
  const secure = window.isSecureContext && location.protocol !== "file:";
  $("#setupBody").innerHTML = `<div id="su_wrap">
    <div class="err" id="serr"></div>
    ${!secure ? `<div class="err">This page must be served from http://127.0.0.1 (or https), not opened as a file.</div>` : ""}
    <div class="su_card su_fast">
      <div class="su_sec_h">Start listening right away</div>
      <div class="su_sub">Play local audio, explore visuals, or take the 12-act tour — no account needed.</div>
      <div class="su_acts"><button type="button" id="s_loc" class="su_pri">Play Local Files…</button><button type="button" id="cl">Just look around</button>${typeof demoRideStart === "function" ? '<button type="button" id="s_tour">Showcase Tour</button>' : ""}</div>
    </div>
    <div class="su_card su_spot">
      <div class="su_sec_h">Connect Spotify (optional, one-time)</div>
      <div class="su_sub">DayAmp talks to Spotify with your own free developer app:</div>
      <ol><li>Go to <a href="https://developer.spotify.com/dashboard" target="_blank" rel="noopener">developer.spotify.com/dashboard</a> → <b>Create app</b>.</li>
        <li>Add this exact <b>Redirect URI</b>:<br><span class="su_uri_row"><code id="ru"></code><button type="button" id="ru_cpy">Copy URI</button></span></li>
        <li>Tick <b>Web API</b> and <b>Web Playback SDK</b>, save, and copy the <b>Client ID</b>.</li></ol>
      <label class="su_lbl" for="cid"><b>Client ID</b></label><input id="cid" placeholder="paste your Client ID" spellcheck="false">
      <div class="su_acts"><button type="button" id="go" class="su_pri">Connect Spotify</button>${tok ? '<button type="button" id="lo">Log out</button>' : ""}</div>
    </div>
    <div class="su_foot">
      <div class="muted su_note">Needs Spotify Premium. Your Spotify login stays in this browser and is only ever sent to Spotify. Other requests: song title and artist go to lrclib.net when the Lyrics window is open; the fonts load from Google and the MilkDrop engine from unpkg (hash-checked). Themes, Visuals, Scrapbook, and local audio files work without connecting.</div>
      <div class="su_util"><button type="button" id="oicb" class="su_link">Import chart list (Oops I Charted)…</button></div>
    </div>
  </div>`;
  const ru = $("#ru");
  ru.textContent = streamer ? "•••• hidden (streamer mode) ••••" : REDIRECT;
  const cpyB = $("#ru_cpy");
  if(cpyB) cpyB.onclick = () => {
    navigator.clipboard?.writeText(REDIRECT).then(() => {
      cpyB.textContent = "Copied";
      setTimeout(() => { if(cpyB.isConnected) cpyB.textContent = "Copy URI"; }, 1600);
    }, () => { cpyB.textContent = "Couldn't copy"; });
  };
  $("#cid").value = clientId; $("#serr").textContent = err || ""; $("#serr").style.display = err ? "" : "none";
  $("#go").onclick = () => {
    const v = $("#cid").value.trim();
    if(!/^[0-9a-f]{32}$/i.test(v)){
      $("#serr").textContent = "Paste a 32-character Spotify Client ID (letters a–f and digits 0–9).";
      $("#serr").style.display = "";
      $("#cid").focus();
      return;
    }
    clientId = v; LS.set("ra_cid", v); login();
  };
  if($("#setup")) $("#setup")._onCancel = () => { $("#setup").classList.remove("show"); };
  if($("#s_loc")) $("#s_loc").onclick = () => { if($("#setup")) $("#setup")._onCancel = null; $("#setup").classList.remove("show"); if(typeof locPick === "function") locPick(false); };
  if($("#lo")) $("#lo").onclick = logout; if($("#oicb")){ if(typeof oicPick === "function") $("#oicb").onclick = oicPick; else $("#oicb").closest("div")?.remove(); }
  if($("#s_tour")) $("#s_tour").onclick = () => { if($("#setup")) $("#setup")._onCancel = null; $("#setup").classList.remove("show"); if(typeof demoRideStart === "function") demoRideStart(); };
  $("#cl").onclick = () => { if($("#setup")) $("#setup")._onCancel = null; $("#setup").classList.remove("show"); if(!tok && !LS.get("ra_hello")) showHello(); };
  $("#setup").classList.add("show");
}

/* ================= a newer version on the server ================= */
/* A tab stays open for days and the page changes under it. The page is fetched again now and then and its hash compared
   with the one seen at load; when it differs a small note offers a reload. It never reloads by itself (a song or a
   run may be on). Nothing is sent anywhere but this page's own address. */
const ver = { h:"", at:0 };
async function verCheck(){ if(loc.on || document.hidden || $("#newver").classList.contains("show") || Date.now() - ver.at < 120000) return; ver.at = Date.now();
  try{
    let h = "";
    const apiR = await fetchTimed("/api/version", { cache:"no-store", credentials:"omit" }, 6000);
    if(apiR.ok){ const j = await apiR.json().catch(() => null); if(j && typeof j.version === "string") h = j.version; }
    if(!h && crypto?.subtle){
      const r = await fetchTimed(location.pathname, { cache:"no-store", credentials:"omit" }, 6000); if(!r.ok) return;
      h = [...new Uint8Array(await crypto.subtle.digest("SHA-256", await r.arrayBuffer()))].slice(0, 8).map(b => b.toString(16).padStart(2, "0")).join("");
    }
    if(!h) return;
    if(!ver.h) ver.h = h; else if(h !== ver.h) $("#newver").classList.add("show");
  }catch{} }
$("#newver").onclick = () => location.reload();
setTimeout(verCheck, 3000); setInterval(verCheck, 600000); document.addEventListener("visibilitychange", () => { if(!document.hidden) verCheck(); });

/* ================= interests, onboarding & progressive guides ================= */
const INTEREST_PROFILES = [
  { id:"cozy", label:"Cozy Listener", desc:"Music, lyrics, scrapbook photos & clean themes", wins:["main","pl","art","lyr"], guideCat:"visuals", quick:"Clean player stack, lyrics & personal photo albums" },
  { id:"visuals", label:"Visuals & Scrapbook", desc:"MilkDrop FX, Photos & Scrapbook, M.U.G.E.N. & 3D stage", wins:["main","pl","viz","art"], guideCat:"visuals", quick:"Opens the Visuals Hub to switch MilkDrop, Stages & Photos" },
  { id:"discover", label:"Music Explorer", desc:"Noise Atlas genre map, Year Tuner & deep trivia", wins:["main","pl","art","tun","atl","lyr"], guideCat:"deep", quick:"Opens Chrono Tuner + Noise Atlas genre map" },
  { id:"party", label:"Sing & Couch Party", desc:"Karaoke stage, Daypardy!, Day's Line & couch buzzers", wins:["main","pl","lyr","sng"], guideCat:"party", quick:"Surfaces Sing Stage, TV Mode & party game shows" },
  { id:"rhythm", label:"Rhythm & Timing", desc:"Step Stream arrows, pad play, .sm/.ssc & Tap Beat", wins:["main","pl","viz","stp"], guideCat:"rhythm", quick:"Opens Step Stream arrow game + chart tools" },
  { id:"creator", label:"Deep Creator & Audio", desc:"88-key Piano, DayGroove! 808+303, EQ & weird labs", wins:["main","pl","eq","viz","lyr"], guideCat:"creator", quick:"Keeps EQ & Visuals ready + opens studio workflows" }
];
const INTEREST_VALID = new Set(INTEREST_PROFILES.map(p => p.id));
function interestsGet(){
  const raw = LS.get("ra_interests");
  if(!Array.isArray(raw)) return [];
  const out = [], seen = new Set();
  for(const item of raw){
    const id = typeof item === "string" ? item.trim() : "";
    if(id && INTEREST_VALID.has(id) && !seen.has(id)){ seen.add(id); out.push(id); }
  }
  return out;
}
function interestsSave(ids){
  const list = Array.isArray(ids) ? ids : [];
  const out = [], seen = new Set();
  for(const item of list){
    const id = typeof item === "string" ? item.trim() : "";
    if(id && INTEREST_VALID.has(id) && !seen.has(id)){ seen.add(id); out.push(id); }
  }
  if(out.length) LS.set("ra_interests", out);
  else LS.del("ra_interests");
  return out;
}
function interestsRecommendedWins(interestIds){
  const active = Array.isArray(interestIds) ? interestIds : [];
  const set = new Set(["main", "pl"]);
  for(const p of INTEREST_PROFILES){
    if(active.includes(p.id)) for(const w of p.wins) if($("#" + w)) set.add(w);
  }
  if(!active.length){
    for(const w of ["viz", "art"]) if($("#" + w)) set.add(w);
  }
  return set;
}
function interestsApplySelection(interestIds, winIds, quietChoice){
  const cleanInts = interestsSave(interestIds);
  const chosen = new Set(["main", ...(Array.isArray(winIds) ? winIds : [...interestsRecommendedWins(cleanInts)])]);
  if(typeof vis === "object" && vis){
    for(const id of IDS){
      if(!$("#" + id)) continue;
      if(id === "main") vis[id] = true;
      else vis[id] = chosen.has(id);
    }
    LS.set("ra_vis", vis);
  }
  if(typeof quietChoice === "boolean"){
    quietUi = quietChoice;
    LS.set("ra_quiet_ui", quietUi ? 1 : 0);
  }
  if(typeof renderToggles === "function") renderToggles();
  if(typeof tidy === "function") tidy();
  if(typeof place === "function") place();
  if(typeof sizeViz === "function") sizeViz();
  if(typeof loadLists === "function" && !tok) loadLists();
  return cleanInts;
}

const HOW_CATS = [
  ["foryou", "For You"],
  ["all", "All"],
  ["basics", "Basics"],
  ["visuals", "Visuals & Scrapbook"],
  ["party", "Sing & Party"],
  ["rhythm", "Steps / Rhythm"],
  ["creator", "Studios & Audio"],
  ["deep", "Discovery & Deep"]
];
const HOW = [
  { id:"play_music", cat:"basics", tags:["cozy","discover","party","rhythm","creator"],
    q:"Play music right away (Spotify, local files, or quick-launch crate)",
    quick:"Double-click a playlist or track in the Playlist window, click any item in the Quick-Launch Crate when signed out, or drag audio files straight onto DayAmp.",
    deep:"Local files decoded via Web Audio feed MilkDrop, the spectrum bar, and Step Stream directly without requiring Spotify. On phones, tap Menu or Visuals along the top quick bar.",
    acts:[["Open Playlist", () => showWin("pl", true)]] },
  { id:"visuals_hub", cat:"visuals", tags:["visuals","cozy","party"],
    q:"Switch between MilkDrop, M.U.G.E.N. Stages, Scrapbook Photos & 3D (or Channel Surf)",
    quick:"Use the <b>MILK · STAGE · PHOTO · 3D · STUDIO</b> switcher bar inside <b>DAYAMP VISUALS</b> to flip sources in one tap, or turn on <b>Channel Surf</b> in <code>≡</code> / TV Mode to auto-mix every 30s, 60s, 2m, 5m, or Per Song.",
    deep:"The active source updates the LCD ticker (with <code>⟳</code> when Channel Surf is on), ◂/▸ prev/next controls, contextual bar buttons (★/RND/DNA for MilkDrop, EDIT/SHUF/VIBE for Photos, FIGHT for M.U.G.E.N.), and pauses auto-mix politely during Arrange Mode, DayFight!, or Studio editing.",
    acts:[["Open Visuals Hub", () => showWin("viz", true), () => !!$("#viz")], ["Toggle Channel Surf", () => vizSurfSet(!vizSurf.on, { immediate:!vizSurf.on }), () => typeof vizSurfSet === "function"], ["Visuals & TV (TV Mode)", () => enterTV(), () => hasMod("milkdrop")]] },
  { id:"scrapbook", cat:"visuals", tags:["visuals","cozy","party"],
    q:"Frame photos, animated GIFs, clips & Live MilkDrop in Scrapbook Studio or export J-Cards",
    quick:"Open <b>Photos &amp; Scrapbook Studio</b> for muted looping video clips (MP4/WebM/MOV), animated GIFs, <b>Live MilkDrop</b> behind Polaroids, <b>DayPrep</b> conversion, and 1-click <b>Export PNG Poster</b> or 3-panel <b>Cassette J-Card</b>.",
    deep:"Supports Polaroid Collage, Scrapbook Pinboard, Grid, Filmstrip, Live MilkDrop & static surfaces, pastel sticky notes, 6 vector retro sticker stamps, and pure offline Canvas 2D PNG Poster & 1600×1040 J-Card exports — zero uploads, SVG & HEIC blocked.",
    acts:[["Open Scrapbook Studio", () => photoStudioOpen(), () => typeof photoStudioOpen === "function"], ["Export PNG Poster", () => photoDownloadPoster(), () => typeof photoDownloadPoster === "function"], ["Export J-Card", () => photoDownloadPoster({ format:"jcard" }), () => typeof photoDownloadPoster === "function"], ["Convert Media", () => photoPrepOpen(), () => typeof photoPrepOpen === "function"]] },
  { id:"song_kit", cat:"creator", tags:["creator","rhythm","cozy"],
    q:"Link StepMania charts, UltraStar lyrics, online links & Scrapbook memories to a song",
    quick:"Open <b>DayKit · Song Kit</b> (from Scrapbook Studio, Menu, Jump <code>J</code>, or track right-click) to bind <code>.sm/.ssc</code> charts, UltraStar <code>.txt</code> files, chart links, visuals presets, and Scrapbook albums per track.",
    deep:"Automatically switches visuals/memories when linked tracks play (when Auto-Apply is enabled), exports/imports portable Song Kit JSON bundles, and prints linked SM/SING/MEM badges + Liner Notes onto Cassette J-Cards.",
    acts:[["Open Song Kit", () => songKitOpen(typeof S === "object" ? S.track?.uri : ""), () => typeof songKitOpen === "function"]] },
  { id:"mugen_stages", cat:"visuals", tags:["visuals","party","creator"],
    q:"Use animated M.U.G.E.N. stages or play DayFight!",
    quick:"Tap <b>STAGE</b> in the Visuals window or open <b>M.U.G.E.N. Stage Studio</b> for built-in animated SFF v2.010 stages, camera sway, CRT scanlines, or your own .zip/.def+.sff stages.",
    deep:"Stages run in real time at 30fps behind your player windows (or 60fps during <b>DayFight! Rhythm-Fighter</b>, launchable from the Visuals bar's <b>FIGHT</b> toggle or M.U.G.E.N. Studio).",
    acts:[["Open Stage Studio", () => mugenStudioOpen(), () => typeof mugenStudioOpen === "function"], ["Play DayFight!", () => mugenFightEnter({ vs:true }), () => typeof mugenFightEnter === "function"]] },
  { id:"themes_skins", cat:"visuals", tags:["cozy","visuals","creator"],
    q:"Change themes, wallpapers, or classic .wsz skins",
    quick:"Right-click (or tap Menu on phone) and open <b>Themes &amp; Skins</b> to browse all themes, drop classic Winamp <code>.wsz</code> files, or toggle <b>WALL</b> in the Visuals window.",
    deep:"Settings → General includes a live theme filter box and 3-color swatches. Chameleon automatically samples colours from album artwork, while <b>Desktop/Ghost</b> and <b>Daycast '99</b> adapt contrast across overlays.",
    acts:[["Open Settings (Themes)", () => openSettings("gen")]] },
  { id:"sing_party", cat:"party", tags:["party","cozy"],
    q:"Sing Karaoke, launch DayBand Co-op, build quick charts, or open DayLine Switchboard",
    quick:"Open <b>Sing</b> (or full-screen <b>Sing Stage</b>) in <b>DayAmp Stage Default</b> or <b>Purist UltraStar</b> mode, launch <b>DayBand Co-op</b> (Sing + DayMania Steps together), auto-extract pitch charts directly from track audio + LRCLIB in <b>Quick Chart Builder</b>, or host up to 4 phones/callers.",
    deep:"Local UltraStar <code>.txt</code> syllables render privately on-device. Customize P1-P4 <b>Stage Performers</b> (M.U.G.E.N. sprites or Scrapbook photos), export <code>1200×800</code> <b>Encore Scorecard</b> PNGs to Scrapbook, moderate guest Song Requests &amp; Crowd Hype, or patch Twitch <code>!callin</code> &amp; Asterisk lines in <b>DayLine Switchboard</b>.",
    acts:[["Open Lyrics", () => showWin("lyr", true), () => !!$("#lyr")], ["Open Daypardy!", () => jeopardyOpen("classic", { fresh:true, stage:true }), () => typeof jeopardyOpen === "function"], ["Sing Stage", () => { if(typeof setSingStage === "function") setSingStage(true); }, () => hasMod("sing")], ["DayBand Co-op", () => { if(typeof setDayBand === "function") setDayBand(true); }, () => typeof setDayBand === "function"]] },
  { id:"discord_party", cat:"party", tags:["party"],
    q:"Play couch games or listen along with friends (Discord / Phone Guests)",
    quick:"Open <b>Menu → Games &amp; Party → Play on Discord (Invite Guide)</b> to share Activity launch links or host QR rooms for friends.",
    deep:"When running with <code>serve.py --guest-port 8601</code>, phones join an isolated guest server guarded by a 4-digit room PIN so host controls stay separated.",
    acts:[["Invite Guide", () => discordPartyOpen(), () => typeof discordPartyOpen === "function"]] },
  { id:"daycut_couch", cat:"party", tags:["party","cozy"],
    q:"Play DayCut!, Couch Daypardy!, Dayless Artist Mode, or favorite tracks anywhere (♡ / ♥)",
    quick:"Launch <b>DayCut!</b> to audition 8–10 tracks and cut down to 1 winner (Couch Consensus, Pass the Axe, or Secret Phone Vote + Deathmatch). Toggle <b>Couch Mode</b> inside <b>Daypardy!</b> for clean living-room shout-it-out reveals, enable <b>Artist Hint</b> / <b>By Artist</b> inside <b>Dayless</b>, and click <code>♡</code> on any row, card, Mini Player, Fullscreen HUD, or Menu (<code>L</code>) to save Favorites.",
    deep:"All Couch &amp; Party games sync seamlessly with QR phone controllers (<code>#party=</code>) and let you export Championship <code>16:9</code> / <code>9:16</code> Posters and <code>1600×1040</code> Cassette J-Cards.",
    acts:[
      ["Open DayCut!", () => daycutOpen({ stage:true }), () => typeof daycutOpen === "function"],
      ["Couch Daypardy!", () => jeopardyOpen("classic", { fresh:true, couch:true, stage:true }), () => typeof jeopardyOpen === "function"],
      ["Dayless Artist Mode", () => songlessOpen("artist", { stage:true }), () => typeof songlessOpen === "function"]
    ] },
  { id:"days_line_improv", cat:"party", tags:["party","cozy"],
    q:"Act out living-room improv comedy in It's Day's Line Anyway! (hosted by DayCarey)",
    quick:"Launch <b>It's Day's Line Anyway!</b> for 5 couch-ready improv games — <b>Piano Hoedown</b> (authentic country boom-chick + 4-line AABB teleprompter + Repeat-Last-Line Finale), <b>Scenes From a Hat</b>, <b>Weird Newscasters</b>, <b>Questions Only</b>, and <b>Party Quirks</b>.",
    deep:"Includes DayCarey's buzzer &amp; Twitch-style meaningless points, a collapsible <b>FX</b> Soundboard on every game, inline Cast rename/add/remove under <b>Setup</b>, secret per-card Quirk peeking, and QR phone rooms (<code>#party=</code>) so friends can drop Hat topics live.",
    acts:[
      ["Open Day's Line!", () => whoselineOpen("hoedown", { stage:true }), () => typeof whoselineOpen === "function"],
      ["Scenes From a Hat", () => whoselineOpen("hat", { stage:true }), () => typeof whoselineOpen === "function"]
    ] },
  { id:"real_audio", cat:"rhythm", tags:["rhythm","visuals","creator"],
    q:"Make visuals and Steps react to real song audio",
    quick:"Out of the box DayAmp grooves to a built-in beat. Press <b>Follow real sound</b>, choose <b>This tab</b> and tick <b>Share tab audio</b> (or use <b>Room Mic</b> / <b>Tap Beat</b> on mobile).",
    deep:"Browsers require tab-audio permission per page load. Bluetooth headphones on mobile can lock exact tempo per track with <b>Tap Beat</b> inside Visuals Options or Audio &amp; Files.",
    acts:[["Follow Tab Audio", () => setSource("tab")], ["Tap Beat (Lock BPM)", () => tapBeatSync(), () => typeof tapBeatSync === "function"]] },
  { id:"steps_play", cat:"rhythm", tags:["rhythm"],
    q:"Play DayMania / Step Stream arrows, pads, or load .sm / .ssc charts",
    quick:"Open <b>DayMania Steps</b> (watches live DEMO by default), press <b>FOLLOW</b> so charts track the song, then <b>PLAY</b> with <b>D F J K</b> (or tap/pad). Drop or load <b>.sm/.ssc</b> via <b>SM</b>.",
    deep:"Uses Etterna Wife3 scoring, judges 4-8, early/late telemetry, DayDayRevolution and DayMania presets, reverse upscroll, 2-player split, pad mode (max 2 simultaneous arrows), and 9 arrow skins under <b>SETUP</b>.",
    acts:[["Open Step Stream", () => showWin("stp", true), () => !!$("#stp")]] },
  { id:"studios_audio", cat:"creator", tags:["creator","rhythm"],
    q:"Open 88-key Piano Studio, DayGroove! 808+303 synth, or Equalizer",
    quick:"Open <b>Menu → Piano &amp; Studios</b> for the acoustic 88-key Piano (MIDI playback, Sheet player &amp; Audio-to-MIDI covers) and <b>DayGroove!</b> (808 drum machine + 303 acid + poly synth), or open <b>EQ</b>.",
    deep:"VirtualPiano includes Space-bar sustain buffering, velocity curves, key labeling, falling-note Stage view over MilkDrop/M.U.G.E.N., and live chord recognition (`vpDetectChord`).",
    acts:[["Piano Studio", () => virtualPianoOpen(), () => typeof virtualPianoOpen === "function"], ["DayGroove! Studio", () => dayGrooveOpen("jam"), () => typeof dayGrooveOpen === "function"], ["Open Equalizer", () => showWin("eq", true), () => !!$("#eq")]] },
  { id:"discovery_deep", cat:"deep", tags:["discover","cozy"],
    q:"Explore music by decade or genre (Chrono Tuner & Noise Atlas)",
    quick:"Spin the <b>Chrono Tuner</b> dial to any year to hear songs from that era, or click any genre on the <b>Noise Atlas</b> (<b>SCAN</b> wanders automatically).",
    deep:"Artist genre lookups use MusicBrainz and Wikidata when enabled in Settings. Pressing <code>J</code> opens Jump-to-Anything to search every window, year, genre, theme, and studio.",
    acts:[["Year Tuner", () => showWin("tun", true), () => !!$("#tun")], ["Genre Map", () => showWin("atl", true), () => !!$("#atl")], ["Jump to… (J)", () => openJump()]] },
  { id:"layout_keys", cat:"deep", tags:["creator","discover","cozy"],
    q:"Tidy windows, use keyboard shortcuts / Alt KeyTips, or inspect deep tools",
    quick:"Drag title bars to move windows, press <b>Home</b> (or Menu → Windows → Reset default layout) to reset, tap <b>Alt</b> for no-hold KeyTips, or press <b>?</b> for all shortcuts.",
    deep:"Press <b>/</b> in Playlist to search your library — hidden words like <code>scrapbook</code>, <code>daygroove</code>, <code>weird</code>, <code>phreak</code>, or <code>demo</code> launch extra studios directly. You can also reopen this guide's Welcome customizer anytime below.",
    acts:[["Reset Layout", () => resetLayout()], ["Keyboard Shortcuts (?)", () => showKeys()], ["12-Act Tour", () => demoRideStart(), () => typeof demoRideStart === "function"]] }
];
function showHow(initCat){
  resetBonusCleanup(null);
  const ints = interestsGet();
  let activeCat = HOW_CATS.some(([id]) => id === initCat) ? initCat : (ints.length ? "foryou" : "all");
  $("#setup .h").textContent = "How do I…";
  const renderHow = () => {
    const intSet = new Set(ints);
    const list = HOW.filter(item => {
      if(activeCat === "all") return true;
      if(activeCat === "foryou"){
        return !intSet.size || (item.tags || []).some(t => intSet.has(t));
      }
      return item.cat === activeCat;
    });
    const tabsHtml = HOW_CATS.filter(([id]) => id !== "foryou" || ints.length).map(([id, lbl]) =>
      `<button type="button" data-hcat="${id}" class="${activeCat === id ? "on" : ""}">${lbl}</button>`
    ).join("");
    const itemsHtml = list.map((item, idx) => {
      const btns = (item.acts || []).map((a, origIdx) => [a, origIdx]).filter(([a]) => typeof a[2] !== "function" || a[2]());
      return `<details${idx ? "" : " open"} data-hid="${item.id}"><summary>${item.q}</summary><p>${item.quick}</p>${item.deep ? `<details class="how_deep"><summary>Go deeper</summary><p>${item.deep}</p></details>` : ""}${btns.map(([a, origIdx]) => `<button type="button" data-h="${item.id}:${origIdx}">${a[0]}</button>`).join("")}</details>`;
    }).join("");
    $("#setupBody").innerHTML = `<div class="how_tabs">${tabsHtml}</div><div class="how">${itemsHtml || "<div style='padding:10px'>No entries in this category for the current module profile.</div>"}</div><button id="cl">Close</button><button id="how_setup" type="button">Personalize Welcome &amp; Layout…</button>`;
    $$("#setupBody .how_tabs button").forEach(b => b.onclick = () => { activeCat = b.dataset.hcat; renderHow(); });
    $$("#setupBody .how details:not(.how_deep)").forEach(d => d.ontoggle = () => {
      if(d.open) $$("#setupBody .how details:not(.how_deep)").forEach(o => { if(o !== d) o.open = false; });
    });
    $$("#setupBody .how button[data-h]").forEach(b => b.onclick = () => {
      const [id, j] = b.dataset.h.split(":");
      const item = HOW.find(x => x.id === id);
      const act = item?.acts?.[+j];
      $("#setup").classList.remove("show");
      if(act && typeof act[1] === "function") act[1]();
    });
    if($("#how_setup")) $("#how_setup").onclick = () => showHello();
    $("#cl").onclick = () => $("#setup").classList.remove("show");
  };
  renderHow();
  $("#setup").classList.add("show");
}

/* ================= the welcome card (interest pipeline + layout customizer) ================= */
const HELLO_WINS = [
  ["pl", "Playlist", "playlists, search & crate"],
  ["viz", "Visuals Hub", "MilkDrop, M.U.G.E.N. & Photos"],
  ["eq", "Equalizer", "10-band tone & presets"],
  ["art", "Album Art", "vinyl cover & track tools"],
  ["lyr", "Lyrics", "synced words & Karaoke"],
  ["stp", "Step Stream", "hit arrows with music"],
  ["sng", "Sing", "pitch scoring & party stage"],
  ["tun", "Year Tuner", "spin through decades"],
  ["atl", "Genre Map", "explore styles & scenes"]
];
function showHello(){
  resetBonusCleanup(null);
  LS.set("ra_hello", 1);
  $("#setup .h").textContent = "Welcome to DayAmp";
  const helloWins = HELLO_WINS.filter(([id]) => !!$("#" + id));
  const selectedInts = new Set(interestsGet());
  const selectedWins = selectedInts.size
    ? interestsRecommendedWins([...selectedInts])
    : new Set(IDS.filter(id => $("#" + id) && vis[id]));
  selectedWins.add("main");
  let quietChoice = !!quietUi;
  const intsHtml = INTEREST_PROFILES.map(p => `<button type="button" class="hl_icard${selectedInts.has(p.id) ? " on" : ""}" data-int="${p.id}"><b>${p.label}</b><small>${p.desc}</small></button>`).join("");
  const winsHtml = helloWins.map(([id, name, what]) => `<button type="button" data-w="${id}" class="${selectedWins.has(id) ? "on" : ""}"><b>${name}</b><br><span style="font-size:11px">${what}</span></button>`).join("");
  $("#setupBody").innerHTML = `<div id="hello_wrap">
    <div class="hl_hero"><p>Start simple, then go as deep as you like. Pick what sounds fun below — or start playing immediately.</p><button type="button" id="hl_justplay">Just Play Music</button></div>
    <div class="hl_sec_h"><span>1. What brings you in? (pick any)</span></div>
    <div class="hl_ints" id="hl_ints">${intsHtml}</div>
    <div class="hl_sec_h"><span>2. Your open windows</span><span class="hl_pinned">MAIN · Player [Always on]</span></div>
    ${helloWins.length ? `<div class="more" id="hl_wins">${winsHtml}</div>` : ""}
    <label class="hl_quiet"><input type="checkbox" id="hl_quiet"${quietChoice ? " checked" : ""}> Keep menus cozy (hide retro museum &amp; deep archive items until searched)</label>
    <div class="hl_acts"><button id="cl" class="hl_go" type="button">Apply &amp; Start</button><button id="hw" type="button">How do I…?</button>${typeof demoRideStart === "function" ? '<button id="hl_tour" type="button">Guided Tour</button>' : ""}</div>
  </div>`;
  const paint = () => {
    $$("#hl_ints .hl_icard").forEach(b => b.classList.toggle("on", selectedInts.has(b.dataset.int)));
    $$("#hl_wins button[data-w]").forEach(b => b.classList.toggle("on", selectedWins.has(b.dataset.w)));
  };
  $$("#hl_ints .hl_icard").forEach(b => b.onclick = () => {
    const id = b.dataset.int;
    if(selectedInts.has(id)) selectedInts.delete(id);
    else selectedInts.add(id);
    const rec = interestsRecommendedWins([...selectedInts]);
    selectedWins.clear();
    for(const w of rec) selectedWins.add(w);
    interestsSave([...selectedInts]);
    if(typeof loadLists === "function" && !tok) loadLists();
    paint();
  });
  $$("#hl_wins button[data-w]").forEach(b => b.onclick = () => {
    const wid = b.dataset.w;
    if(selectedWins.has(wid)) selectedWins.delete(wid);
    else selectedWins.add(wid);
    paint();
  });
  if($("#hl_quiet")) $("#hl_quiet").onchange = e => { quietChoice = !!e.target.checked; };
  const clearCancel = () => { if($("#setup")) $("#setup")._onCancel = null; };
  if($("#hl_justplay")) $("#hl_justplay").onclick = () => {
    clearCancel();
    interestsApplySelection(["cozy"], ["main", "pl", "art", "lyr"], true);
    $("#setup").classList.remove("show");
  };
  const applyAndClose = () => {
    clearCancel();
    interestsApplySelection([...selectedInts], [...selectedWins], quietChoice);
    $("#setup").classList.remove("show");
  };
  if($("#hl_tour")) $("#hl_tour").onclick = () => {
    clearCancel();
    if(selectedInts.size) interestsSave([...selectedInts]);
    $("#setup").classList.remove("show");
    if(typeof demoRideStart === "function") demoRideStart();
  };
  $("#hw").onclick = () => {
    clearCancel();
    if(selectedInts.size) interestsSave([...selectedInts]);
    const firstInt = INTEREST_PROFILES.find(p => selectedInts.has(p.id));
    showHow(selectedInts.size ? "foryou" : (firstInt?.guideCat || "all"));
  };
  if($("#setup")) $("#setup")._onCancel = () => { $("#setup").classList.remove("show"); };
  $("#cl").onclick = applyAndClose;
  paint();
  $("#setup").classList.add("show");
}

/* ================= desktop drag-and-drop (BYO files: .wsz, .sm/.ssc, .m3u, audio/.lrc, photos) ================= */
document.addEventListener("dragover", e => { if([...(e.dataTransfer?.items || [])].some(i => i.kind === "file")) e.preventDefault(); });
document.addEventListener("drop", async e => {
  if(e.defaultPrevented) return;
  const fs = typeof mugenReadDropItems === "function" ? await mugenReadDropItems(e.dataTransfer) : [...(e.dataTransfer?.files || [])];
  if(!fs.length) return;
  const first = fs[0];
  if(/\.(wsz|zip)$/i.test(first.name) && fs.length === 1){
    e.preventDefault();
    if(/\.zip$/i.test(first.name) && typeof mugenProbeZip === "function" && typeof mugenImportDropFiles === "function"){
      const isMugen = await mugenProbeZip(first);
      if(isMugen) return mugenImportDropFiles([first], "auto");
    }
    if(first.size > SKIN_MAX.file) return flash("That skin file is too big");
    try{ const buf = await first.arrayBuffer(); await skinApply(buf, first.name.replace(/\.(wsz|zip)$/i, "")); LS.set("ra_skin", skin.name); skinDb("put", { name:skin.name, buf }); flash("Skin loaded: " + skin.name); }
    catch(err){ flash("Skin not loaded — " + (err?.message || "it would not open")); }
    return;
  }
  if(/\.(m3u8?)$/i.test(first.name) && fs.length === 1 && typeof plImportM3u === "function"){
    e.preventDefault();
    try{ return plImportM3u(await first.text()); }catch{ return flash("Couldn't read that .m3u file"); }
  }
  const hasZip = fs.some(f => /\.zip$/i.test(f.name || ""));
  if(hasZip && typeof mugenProbeZip === "function" && typeof mugenImportDropFiles === "function"){
    let anyMugen = false;
    for(const z of fs.filter(f => /\.zip$/i.test(f.name || ""))){
      if(await mugenProbeZip(z)){ anyMugen = true; break; }
    }
    if(anyMugen){ e.preventDefault(); return mugenImportDropFiles(fs, "auto"); }
  }
  const hasMugenDef = fs.some(f => /select\.def$/i.test(f.name || "")) || (fs.some(f => /\.def$/i.test(f.name || "")) && fs.some(f => /\.(?:sff|fnt)$/i.test(f.name || "")));
  if(hasMugenDef && typeof mugenImportDropFiles === "function"){ e.preventDefault(); return mugenImportDropFiles(fs, "auto"); }
  if(/\.(sm|ssc)$/i.test(first.name)){ e.preventDefault(); return simAttach(first); }
  if(fs.some(f => typeof MIDI_EXT !== "undefined" && MIDI_EXT.test(f.name))){
    e.preventDefault();
    if(typeof vpSt === "object" && (vpSt.open || vpSt.stage)) return vpLoadMidiFile(fs.find(f => MIDI_EXT.test(f.name)));
    return locTake(fs, !!e.shiftKey);
  }
  if(fs.some(f => LOC_EXT.test(f.name) || /\.lrc$/i.test(f.name))){ e.preventDefault(); return locTake(fs, !!e.shiftKey); }
  const imgFiles = fs.filter(f => /\.(jpe?g|png|webp|gif|avif|bmp)$/i.test(f.name));
  if(imgFiles.length){ e.preventDefault(); return photoAdd(imgFiles); }
});

/* ================= boot ================= */
if($("#dlgx")) $("#dlgx").onclick = closeSetupModal;
if($("#setup")){
  let setupDownInside = false, lastGuardFlash = 0, nudgeTid = 0;
  const markDown = e => { setupDownInside = e.target !== $("#setup"); };
  $("#setup").addEventListener("pointerdown", markDown);
  $("#setup").addEventListener("mousedown", markDown);
  $("#setup").addEventListener("click", e => {
    const startedIn = setupDownInside;
    setupDownInside = false;
    if(startedIn || e.target !== $("#setup")) return;
    const isGuarded = !!$("#setupBody")?.querySelector?.('[data-no-backdrop-close="1"],[data-pg-capture="1"],#sl_wrap,#dc_wrap,#jp_wrap,#tr_wrap,#wl_wrap,#vp_wrap,#dg_wrap,#phs_wrap,#mgs_wrap,#sk_wrap');
    if(isGuarded){
      const dlg = $("#setup .dlg"), dx = $("#dlgx"), cl = $("#cl");
      if(dlg){
        dlg.classList.remove("dlg_nudge");
        void dlg.offsetWidth;
        dlg.classList.add("dlg_nudge");
        clearTimeout(nudgeTid);
        nudgeTid = setTimeout(() => { dlg.classList.remove("dlg_nudge"); dx?.classList?.remove("dlg_x_hint"); cl?.classList?.remove("dlg_x_hint"); }, 360);
      }
      dx?.classList?.add("dlg_x_hint");
      cl?.classList?.add("dlg_x_hint");
      if(Date.now() - lastGuardFlash > 2500){
        lastGuardFlash = Date.now();
        if(typeof flash === "function") flash("Active game — click × or Close Arena to exit");
      }
      return;
    }
    if($("#cl") || typeof $("#setup")._onCancel === "function") closeSetupModal();
  });
  $("#setup").addEventListener("keydown", e => {
    if(e.key !== "Tab" || !$("#setup").classList.contains("show")) return;
    const dlg = $("#setup .dlg");
    if(!dlg) return;
    const focusables = [...dlg.querySelectorAll("button:not([disabled]),[href],input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex='-1'])")]
      .filter(el => el.offsetParent !== null && !el.closest("[hidden]"));
    if(!focusables.length) return;
    const first = focusables[0], last = focusables[focusables.length - 1];
    if(e.shiftKey && (document.activeElement === first || !dlg.contains(document.activeElement))){ e.preventDefault(); last.focus(); }
    else if(!e.shiftKey && (document.activeElement === last || !dlg.contains(document.activeElement))){ e.preventDefault(); first.focus(); }
  });
}
if(typeof MutationObserver === "function" && $("#setup")){
  let prevSetupFocus = null, wasSetupOpen = $("#setup").classList.contains("show");
  new MutationObserver(() => {
    const nowOpen = $("#setup").classList.contains("show");
    if(nowOpen && !wasSetupOpen){
      prevSetupFocus = document.activeElement instanceof Element ? document.activeElement : null;
      setTimeout(() => {
        const su = $("#setup"), dlg = $("#setup .dlg");
        if(!su || !su.classList.contains("show") || !dlg) return;
        if(dlg.contains(document.activeElement) && document.activeElement !== dlg) return;
        const first = [...dlg.querySelectorAll("input:not([disabled]):not([type=hidden]),select:not([disabled]),button:not([disabled]),[href],textarea:not([disabled])")]
          .find(el => el.id !== "dlgx" && el.offsetParent !== null && !el.closest("[hidden]") && !el.closest("#pg_stage_bar")) || $("#dlgx");
        first?.focus?.();
      }, 25);
    } else if(!nowOpen && wasSetupOpen){
      $("#setup")._onCancel = null;
      if(prevSetupFocus && prevSetupFocus.isConnected) prevSetupFocus.focus?.();
    }
    wasSetupOpen = nowOpen;
  }).observe($("#setup"), { attributes:true, attributeFilter:["class"] });
}
(async function boot(){
  if(freshStart) tidy(); applyTheme(themeName); place(); renderToggles(); paintWear(); setVizMode(vizMode); if(typeof vizSyncBar === "function") vizSyncBar(); if(typeof loadLists === "function") loadLists(); else renderRows([], "Not connected"); if(typeof showCover === "function") showCover(); if(typeof renderLyrics === "function") renderLyrics(); skinBoot(); wakeSync(); if(typeof loadOwnMap === "function") loadOwnMap();
  (window.requestIdleCallback || (f => setTimeout(f, 1500)))(() => { if(hasMod("milkdrop") && (vis.viz || wall)) vizAssets().catch(() => {}); }, { timeout:4000 });
  if(kara) setKara(true);
  requestAnimationFrame(frame);
  try{ await handleRedirect(); }catch(e){ showSetup(e.message); return; }
  const bootParams = (typeof URLSearchParams === "function" && typeof location === "object" && location.search) ? new URLSearchParams(location.search) : null;
  const bootGame = String(bootParams?.get("game") || "").trim().toLowerCase();
  if(bootGame === "daycut" && typeof daycutOpen === "function"){
    if(tok && clientId){
      try{ await ensureToken(); loadSDK(); await poll(); schedulePoll(); setView(LS.get("ra_view") || "lists"); }catch{ tok = null; }
    }
    const bootTab = String(bootParams?.get("tab") || "").trim().toLowerCase();
    daycutOpen(["song", "tv", "movie", "game"].includes(bootTab) ? { mediaType:bootTab, stage:true } : { stage:true });
    return;
  }
  if(!tok || !clientId){ showSetup(); return; }
  try{ await ensureToken(); }catch{ LS.del("ra_tok"); tok = null; showSetup("Session expired — please reconnect."); return; }
  loadSDK(); await poll(); schedulePoll(); setView(LS.get("ra_view") || "lists");
  if(LS.get("ra_scopes") !== SCOPES) showSetup("Likes, Playlists, and Recently Played need a one-time reconnect — click Connect Spotify.");
  else if(!LS.get("ra_hello") && freshStart) showHello();
})();
