"use strict";
/* DayAmp core state, storage helpers (LS / kvDb / skinDb), player state S, and
 * built-in themes + Chameleon album-art HSL palette derivation.
 */
/* ================= config / state ================= */
const API = "https://api.spotify.com/v1";
const CDN = "https://unpkg.com/";
const SCOPES = "streaming user-read-email user-read-private user-read-playback-state user-modify-playback-state user-read-currently-playing playlist-read-private playlist-read-collaborative playlist-modify-public playlist-modify-private user-library-read user-library-modify user-read-recently-played";
const REDIRECT = location.origin + location.pathname;
const $ = s => document.querySelector(s), $$ = s => document.querySelectorAll(s);
const LS = {
  get(k){ try{ return JSON.parse(localStorage.getItem(k)); }catch{ return null; } },
  set(k,v){ try{ localStorage.setItem(k, JSON.stringify(v)); return true; }catch{ return false; } },
  del(k){ try{ localStorage.removeItem(k); return true; }catch{ return false; } }
};
const RIDE_SNAP_LS_KEYS = [
  "ra_theme", "ra_classic", "ra_wall", "ra_vis", "ra_pos2", "ra_wsize",
  "ra_cview", "ra_bg", "ra_mgstage", "ra_mgsway", "ra_mgbright", "ra_mgframe", "ra_mgvoff", "ra_mgbuddies",
  "ra_phlayout", "ra_phsurface", "ra_phframe", "ra_phlabels", "ra_phmotion", "ra_phkb", "ra_phfx", "ra_phpulse", "ra_phevery", "ra_phaccent",
  "ra_sngstyle", "ra_sngmode", "ra_skin"
];
function demoRideRecoverPersistedSnap(){
  try{
    if(typeof localStorage === "undefined" || !localStorage) return false;
    const raw = localStorage.getItem("ra_ride_snap");
    if(!raw) return false;
    localStorage.removeItem("ra_ride_snap");
    const saved = JSON.parse(raw);
    if(!saved || typeof saved !== "object" || Array.isArray(saved)) return false;
    for(const k of RIDE_SNAP_LS_KEYS){
      if(!Object.prototype.hasOwnProperty.call(saved, k)) continue;
      const v = saved[k];
      if(v === null || v === undefined) localStorage.removeItem(k);
      else if(typeof v === "string") localStorage.setItem(k, v);
    }
    return true;
  }catch{ return false; }
}
demoRideRecoverPersistedSnap();
const clampNum = (v, lo, hi, def) => {
  if(v === null || v === undefined || v === "" || typeof v === "boolean") return def;
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : def;
};
const plainObj = v => (v && typeof v === "object" && !Array.isArray(v)) ? v : {};
const plainArr = v => Array.isArray(v) ? v : [];
const isEditableTarget = el => !!(el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName || "") || el.isContentEditable));
let bonusModalCleanup = null;
function resetBonusCleanup(fn){
  try{
    if(typeof bonusModalCleanup === "function"){
      const prev = bonusModalCleanup;
      bonusModalCleanup = null;
      prev();
    }
  }finally{
    if(typeof partyStageUnmount === "function" && typeof partyStage === "object" && partyStage?.mounted && !partyStage.handoff){
      partyStageUnmount();
    }
    const mgSel = typeof document !== "undefined" ? $("#mgf_select_modal") : null;
    if(mgSel){
      if(typeof mgSel._mgClose === "function") mgSel._mgClose();
      else mgSel.remove?.();
    }
    bonusModalCleanup = fn || null;
  }
}
function closeSetupModal(){
  if(typeof document === "undefined") return;
  const su = $("#setup"), sb = $("#setupBody");
  const prevBody = sb ? sb.firstElementChild : null;
  const onCancel = su && typeof su._onCancel === "function" ? su._onCancel : null;
  if(su) su._onCancel = null;
  resetBonusCleanup(null);
  const c = !onCancel ? $("#cl") : null;
  if(onCancel){
    try{ onCancel(); }catch{}
  } else if(c && c !== $("#dlgx")){
    c.click();
  }
  const replaced = !!(sb && sb.firstElementChild && sb.firstElementChild !== prevBody);
  if(!replaced){
    if(sb) sb.innerHTML = "";
    if(su) su.classList.remove("show");
  }
}
function uiPromptModal(opts){
  if(typeof document === "undefined") return Promise.resolve(null);
  if(typeof menuClose === "function") menuClose();
  resetBonusCleanup(null);
  const su = $("#setup"), hd = $("#setup .h"), sb = $("#setupBody");
  if(!su || !sb) return Promise.resolve(null);
  if(hd) hd.textContent = String(opts?.title || "Input");
  sb.innerHTML = `<div class="eq_modal" id="da_prompt_wrap">
    ${opts?.desc ? '<p class="eq_modal_sub" id="da_pr_desc"></p>' : ""}
    <label class="eq_modal_lbl" for="da_pr_in" id="da_pr_lbl"></label>
    <input id="da_pr_in" type="text" autocomplete="off">
    <div class="eq_modal_err" id="da_pr_err" hidden></div>
    <div class="eq_modal_btns"><button type="button" id="da_pr_ok" class="eq_pri"></button><button type="button" id="cl">Cancel</button></div>
  </div>`;
  const descEl = $("#da_pr_desc"), lbl = $("#da_pr_lbl"), inp = $("#da_pr_in"), errEl = $("#da_pr_err"), okBtn = $("#da_pr_ok"), clBtn = $("#cl");
  if(descEl) descEl.textContent = String(opts.desc);
  if(lbl) lbl.textContent = String(opts?.label || "Value");
  if(okBtn) okBtn.textContent = String(opts?.submitLabel || "Save");
  if(inp){
    inp.value = String(opts?.value ?? "");
    if(opts?.placeholder) inp.placeholder = String(opts.placeholder);
    if(Number.isFinite(opts?.maxLen) && opts.maxLen > 0) inp.maxLength = opts.maxLen;
  }
  return new Promise(resolve => {
    let done = false, focusTid = 0;
    const clearHandlers = () => {
      if(focusTid){ clearTimeout(focusTid); focusTid = 0; }
      if(su._onCancel === onCancel) su._onCancel = null;
      if(bonusModalCleanup === onCleanup) bonusModalCleanup = null;
    };
    const finish = val => {
      if(done) return;
      done = true;
      clearHandlers();
      if(sb.querySelector("#da_prompt_wrap")) sb.innerHTML = "";
      su.classList.remove("show");
      resolve(val);
    };
    const onCancel = () => finish(null);
    const onCleanup = () => {
      if(done) return;
      done = true;
      clearHandlers();
      resolve(null);
    };
    const submit = () => {
      const raw = inp ? inp.value : "";
      const err = typeof opts?.validate === "function" ? opts.validate(raw) : "";
      if(err){
        if(errEl){ errEl.textContent = String(err); errEl.hidden = false; }
        inp?.focus?.();
        return;
      }
      finish(raw);
    };
    su._onCancel = onCancel;
    resetBonusCleanup(onCleanup);
    okBtn?.addEventListener("click", submit);
    clBtn?.addEventListener("click", () => finish(null));
    inp?.addEventListener("keydown", e => {
      if(e.key === "Enter"){ e.preventDefault(); e.stopPropagation(); submit(); }
      else if(e.key === "Escape"){ e.preventDefault(); e.stopPropagation(); finish(null); }
    });
    su.classList.add("show");
    focusTid = setTimeout(() => {
      focusTid = 0;
      if(!done && su.classList.contains("show")){
        inp?.focus?.();
        inp?.select?.();
      }
    }, 25);
  });
}
const spoilerShield = { active:false, reason:"" };
function isSpoilerMasked(){ return !!spoilerShield.active; }
const hash = s => { let h = 2166136261; for(const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const rawTok = plainObj(LS.get("ra_tok"));
let tok = typeof rawTok.access_token === "string" && rawTok.access_token ? rawTok : null;
const rawCid = LS.get("ra_cid");
let clientId = typeof rawCid === "string" ? rawCid : "", player = null, myDevice = null;
const S = { playing:false, pos:0, dur:0, ts:performance.now(), track:null, shuffle:false, repeat:"off",
            volume:Math.round(clampNum(LS.get("ra_vol"), 0, 100, 70)), deviceId:null, deviceName:"" };
const fx = Object.assign({ wobble:false, shake:true, patina:true }, plainObj(LS.get("ra_fx")));
let showRemaining = false, visMode = Math.round(clampNum(LS.get("ra_mini"), 0, 2, 0)), seeking = false;
let scaleMode = LS.get("ra_scale5"); if(scaleMode !== 1 && scaleMode !== 2) scaleMode = "fit";
let scale = 1;

/* Shared IndexedDB kv store ("dayamp", store "kv") for local folder handles,
 * pinned .sm/.ssc charts, Oops I Charted links, and cached .wsz classic skins.
 */
function kvDb(op, key, val){ return new Promise(res => { try{ const o = indexedDB.open("dayamp", 1); o.onupgradeneeded = () => o.result.createObjectStore("kv"); o.onerror = () => res(null);
  o.onsuccess = () => { try{ const st = o.result.transaction("kv", op === "get" ? "readonly" : "readwrite").objectStore("kv"), r = op === "get" ? st.get(key) : op === "put" ? st.put(val, key) : st.delete(key);
    r.onsuccess = () => res(op === "get" ? r.result : true); r.onerror = () => res(null); }catch{ res(null); } }; }catch{ res(null); } }); }
const skinDb = (op, val) => kvDb(op, "skin", val);

/* ================= themes ================= */
const THEMES = {
  steel:{ name:"Steel '97", desk:"radial-gradient(ellipse at 28% 18%,#203954 0%,#101d2e 55%,#070d16 100%)", frame:"#222533", hi:"#4b5169", lo:"#0d0f16", tb1:"#33384d", tb2:"#1c1f2c",
    bhi:"#eef0f6", btn:"#9fa4b8", blo:"#3e4252", ink:"#171924", lcd:"#04070a", on:"#24f06b", dim:"#0d2f1a", glow:"rgba(36,240,107,.45)", acc:"#e5c166", acclo:"#6d5a28",
    lbl:"#b6bdd4", ttl:"#f4f7ff", ttloff:"#9299b4", sel:"#24489a", selfg:"#fff", cur:"#fff", tg1:"#3b4057", tg2:"#262a3b", off:"#949bb3", rad:"1px", vis:["#1cd45a","#e8dd22","#eb4228"] },
  vapor:{ name:"Vapor Mall", desk:"linear-gradient(#1b0b3a,#5b2a86 45%,#ff6ec7 100%)", frame:"#3b1f5e", hi:"#8a5cc7", lo:"#1a0b30", tb1:"#ff71ce", tb2:"#b967ff",
    bhi:"#fff0fb", btn:"#f7b8e8", blo:"#a05c9a", ink:"#3b1f5e", lcd:"#12052a", on:"#01cdfe", dim:"#0a3350", glow:"rgba(1,205,254,.6)", acc:"#fffb96", acclo:"#8a6fb0",
    lbl:"#f4c8ff", ttl:"#fff", ttloff:"#5a2a80", sel:"#b5179e", cur:"#fffb96", tg1:"#6a3fa0", tg2:"#3b1f5e", off:"#a98bd0", vis:["#01cdfe","#b967ff","#ff71ce"] },
  amber:{ name:"Amber Terminal", desk:"#0a0600", frame:"#1a1206", hi:"#4a3410", lo:"#000", tb1:"#2a1c08", tb2:"#120c03", bhi:"#ffcf70", btn:"#b87a14", blo:"#5a3a06", ink:"#1a0e00",
    lcd:"#050300", on:"#ffb000", dim:"#3a2800", glow:"rgba(255,176,0,.6)", acc:"#ffb000", acclo:"#5a3e00", lbl:"#c88a20", ttl:"#ffd070", ttloff:"#7a5a18",
    sel:"#6a4600", selfg:"#fff2c0", cur:"#fff2c0", tg1:"#2e2008", tg2:"#170f04", off:"#7a5a18", vis:["#a06000","#ffb000","#fff0b0"] },
  beige:{ name:"Beige Box", desk:"#008080", frame:"#c0c0c0", hi:"#fff", lo:"#404040", tb1:"#000080", tb2:"#1084d0", bhi:"#fff", btn:"#c0c0c0", blo:"#707070", ink:"#000",
    lcd:"#fff", on:"#000080", dim:"#d0d0e0", glow:"transparent", acc:"#fff", acclo:"#7a9ad0", lbl:"#222", ttl:"#fff", ttloff:"#b0c0e0",
    sel:"#000080", selfg:"#fff", cur:"#c00000", tg1:"#e4e4e4", tg2:"#b4b4b4", off:"#666", vis:["#000080","#1084d0","#c00000"] },
  abyss:{ name:"Abyss", desk:"radial-gradient(circle at 50% 0,#063247 0,#010c14 70%,#000 100%)", frame:"#06222e", hi:"#1b5a6a", lo:"#01090d", tb1:"#0b3a4a", tb2:"#04161e",
    bhi:"#bfffff", btn:"#3aa6a6", blo:"#0f4a50", ink:"#001a22", lcd:"#000a10", on:"#3dffd0", dim:"#063a34", glow:"rgba(61,255,208,.6)", acc:"#ff5ad1", acclo:"#5a2050",
    lbl:"#7fd0d8", ttloff:"#3a7a88", sel:"#0a5a7a", cur:"#ff9ae6", tg1:"#0b3a4a", tg2:"#06222e", off:"#3a7a88", vis:["#0a7a9a","#3dffd0","#ff5ad1"] },
  toxic:{ name:"Hazmat", desk:"repeating-linear-gradient(45deg,#111 0 40px,#1a1a00 40px 80px)", frame:"#151515", hi:"#3a3a3a", lo:"#000", tb1:"#e8ff00", tb2:"#9ab000",
    bhi:"#f4ff9a", btn:"#c8e000", blo:"#5a6a00", ink:"#000", lcd:"#050805", on:"#9dff00", dim:"#1e3a00", glow:"rgba(157,255,0,.6)", acc:"#000", acclo:"#5a6400",
    lbl:"#c8e000", ttl:"#000", ttloff:"#4a5200", sel:"#3a5a00", cur:"#fff", tg1:"#2a2a2a", tg2:"#111", off:"#6a7a20", vis:["#2a8a00","#9dff00","#ffffff"] },
  candy:{ name:"Bubblegum", desk:"linear-gradient(135deg,#aee9ff,#ffd1f3)", frame:"#3aa7d8", hi:"#b8ecff", lo:"#1a6a94", tb1:"#7fd4f7", tb2:"#3aa7d8", bhi:"#fff", btn:"#d8f2ff", blo:"#5a9cc0",
    ink:"#12506e", lcd:"#e8fbff", on:"#0b6a9a", dim:"#b8dcea", glow:"transparent", acc:"#fff", acclo:"#9ad6f0", lbl:"#fff", ttl:"#fff", ttloff:"#d0efff",
    sel:"#ff7ac8", selfg:"#fff", cur:"#e0208a", tg1:"#8fd8f8", tg2:"#4ab0e0", off:"#e0f6ff", rad:"8px", vis:["#3aa7d8","#7a5cff","#ff7ac8"] },
  ghost:{ name:"Ghost (glass over MilkDrop)", desk:"#000", frame:"rgba(18,18,28,.28)", hi:"rgba(255,255,255,.4)", lo:"rgba(0,0,0,.55)", tb1:"rgba(255,255,255,.16)", tb2:"rgba(255,255,255,.04)",
    bhi:"rgba(255,255,255,.95)", btn:"rgba(255,255,255,.6)", blo:"rgba(255,255,255,.25)", ink:"#111", lcd:"rgba(0,0,0,.4)", on:"#fff", dim:"rgba(255,255,255,.15)", glow:"rgba(255,255,255,.6)",
    acc:"#fff", acclo:"rgba(255,255,255,.3)", lbl:"#eee", sel:"rgba(255,255,255,.3)", cur:"#ffe36e", tg1:"rgba(255,255,255,.14)", tg2:"rgba(0,0,0,.25)", off:"rgba(255,255,255,.55)", vis:["#ffffff","#ffffff","#ffe36e"] },
  phosphor:{ name:"Phosphor P31", desk:"radial-gradient(ellipse at 50% 20%,#092211 0%,#030d06 60%,#010502 100%)", frame:"#0d1c11", hi:"#2a5e38", lo:"#020804", tb1:"#163620", tb2:"#08160c",
    bhi:"#a8ffbe", btn:"#3c9e56", blo:"#144021", ink:"#041208", lcd:"#020a04", on:"#39ff6a", dim:"#0b3818", glow:"rgba(57,255,106,.55)", acc:"#9dffb8", acclo:"#1d5c2f",
    lbl:"#7de096", ttl:"#c8ffd6", ttloff:"#3f8051", sel:"#1a5c2c", selfg:"#e8ffee", cur:"#e8ffee", tg1:"#16301d", tg2:"#09170d", off:"#4b8a5c", vis:["#168a38","#39ff6a","#c8ffd6"] },
  minidisc:{ name:"MiniDisc '99", desk:"radial-gradient(ellipse at 25% 15%,#223654 0%,#10192b 58%,#060a14 100%)", frame:"#1d2638", hi:"#5d7094", lo:"#090d16", tb1:"#2d3c59", tb2:"#161e2e",
    bhi:"#e6f2ff", btn:"#8c9db8", blo:"#35435c", ink:"#0d1422", lcd:"#061524", on:"#4de8ff", dim:"#0e3852", glow:"rgba(77,232,255,.55)", acc:"#ff9233", acclo:"#6e4219",
    lbl:"#b6cae6", ttl:"#f0f7ff", ttloff:"#758aa8", sel:"#1e568f", selfg:"#fff", cur:"#ffd08a", tg1:"#2f3e59", tg2:"#1b2436", off:"#8095b3", rad:"2px", vis:["#1d8fe0","#4de8ff","#ff9233"] },
  dmg:{ name:"Pocket DMG '89", desk:"linear-gradient(160deg,#c9c8be 0%,#a9a89d 100%)", frame:"#d4d3c9", hi:"#f6f5ef", lo:"#66665c", tb1:"#8b1e54", tb2:"#5c1136",
    bhi:"#f8f8f2", btn:"#b9b8ae", blo:"#626258", ink:"#1a1a14", lcd:"#9bbc0f", on:"#0f380f", dim:"#8bac0f", glow:"transparent", acc:"#d8e878", acclo:"#5e3a4c",
    lbl:"#2a2a24", ttl:"#fff", ttloff:"#d9a9c0", sel:"#306230", selfg:"#e0f8d0", cur:"#8b1e54", tg1:"#e3e2d8", tg2:"#bdbcb2", off:"#4d4d45", rad:"2px", vis:["#306230","#0f380f","#8b1e54"] },
  outrun:{ name:"Midnight Outrun", desk:"linear-gradient(180deg,#090416 0%,#200a3d 55%,#4a104a 100%)", frame:"#1a0d30", hi:"#7436ab", lo:"#080312", tb1:"#3c1468", tb2:"#1a0733",
    bhi:"#ffe6f5", btn:"#c474d9", blo:"#541e6e", ink:"#18082b", lcd:"#080314", on:"#26f7ff", dim:"#1c1242", glow:"rgba(38,247,255,.55)", acc:"#ff2e97", acclo:"#6e1848",
    lbl:"#e0b8ff", ttl:"#fff", ttloff:"#8c63b5", sel:"#8c1664", selfg:"#fff", cur:"#ffd166", tg1:"#34195e", tg2:"#1c0c36", off:"#9b78c7", rad:"2px", vis:["#26f7ff","#ff2e97","#ffd166"] },
  cassette:{ name:"Cassette '88 (XLII)", desk:"radial-gradient(ellipse at 30% 15%,#382419 0%,#1d120c 60%,#0b0604 100%)", frame:"#211d1a", hi:"#5c5148", lo:"#0c0a08", tb1:"#40352c", tb2:"#1c1612",
    bhi:"#fff1dc", btn:"#b8a790", blo:"#524538", ink:"#1b140f", lcd:"#140d04", on:"#ffbe55", dim:"#40280e", glow:"rgba(255,190,85,.5)", acc:"#ff6e42", acclo:"#69331d",
    lbl:"#d8c8b4", ttl:"#fff4e0", ttloff:"#968775", sel:"#7a3b18", selfg:"#fff", cur:"#ffbe55", tg1:"#362f29", tg2:"#1f1a16", off:"#8f8070", rad:"2px", vis:["#c97b28","#ffbe55","#e6452e"] },
  tr808:{ name:"Roland TR-808", desk:"radial-gradient(circle at 50% 10%,#2b292c 0%,#141416 65%,#08080a 100%)", frame:"#1d1d1f", hi:"#4e4e54", lo:"#070709", tb1:"#cf3828", tb2:"#731d14",
    bhi:"#faf6ec", btn:"#d4ccb8", blo:"#5c564a", ink:"#18181a", lcd:"#120b07", on:"#ff8c2e", dim:"#401e10", glow:"rgba(255,140,46,.5)", acc:"#f4cf3c", acclo:"#6b5219",
    lbl:"#f0eadc", ttl:"#ffffff", ttloff:"#d9a9a2", sel:"#a62c1f", selfg:"#fff", cur:"#f4cf3c", tg1:"#333236", tg2:"#1c1c1e", off:"#9a9588", rad:"2px", vis:["#e63928","#f27c22","#f4cf3c"] },
  nomad:{ name:"Cyber LCD '95", desk:"linear-gradient(150deg,#090d1f 0%,#121a3b 55%,#1f103d 100%)", frame:"#161b2e", hi:"#4e63a6", lo:"#070914", tb1:"#243266", tb2:"#111733",
    bhi:"#dcf8ff", btn:"#7a90cc", blo:"#2e3d6e", ink:"#090d1c", lcd:"#05091c", on:"#38f5ff", dim:"#122452", glow:"rgba(56,245,255,.55)", acc:"#b678ff", acclo:"#492e78",
    lbl:"#b8c9f5", ttl:"#eef9ff", ttloff:"#6c7fae", sel:"#2b4499", selfg:"#fff", cur:"#ff5ad1", tg1:"#232c4d", tg2:"#13182e", off:"#7688b8", rad:"3px", vis:["#38f5ff","#7c6aff","#ff5ad1"] },
  paper:{ name:"Braun / E-Ink", desk:"linear-gradient(160deg,#efeee8 0%,#dedcd3 100%)", frame:"#e6e4dc", hi:"#ffffff", lo:"#7c7a72", tb1:"#2a2a28", tb2:"#181816",
    bhi:"#ffffff", btn:"#d6d4cb", blo:"#7a7870", ink:"#161614", lcd:"#faf9f4", on:"#161614", dim:"#d6d4ca", glow:"transparent", acc:"#d9381e", acclo:"#7d3528",
    lbl:"#262622", ttl:"#faf9f4", ttloff:"#a8a69d", sel:"#d9381e", selfg:"#ffffff", cur:"#d9381e", tg1:"#f0eee6", tg2:"#d8d6cd", off:"#52504a", rad:"2px", vis:["#161614","#706e66","#d9381e"] },
  vfd:{ name:"Hi-Fi VFD '89", desk:"radial-gradient(ellipse at 35% 15%,#18242c 0%,#0b1015 62%,#04070a 100%)", frame:"#1b1e24", hi:"#4b5360", lo:"#090b0e", tb1:"#2b313c", tb2:"#14181e",
    bhi:"#dbe8ef", btn:"#8c97a6", blo:"#3b424d", ink:"#101419", lcd:"#020d10", on:"#45f5e6", dim:"#0b3a40", glow:"rgba(69,245,230,.58)", acc:"#ff5a36", acclo:"#6e2819",
    lbl:"#a8c2cc", ttl:"#eef8fc", ttloff:"#6c828c", sel:"#145666", selfg:"#ffffff", cur:"#ff5a36", tg1:"#2c323d", tg2:"#171a21", off:"#7a909c", rad:"2px", vis:["#18a8a0","#45f5e6","#ff5a36"] },
  daycast:{ name:"Daycast '99", desk:"radial-gradient(circle at 30% 18%,#ffffff 0%,#e2e6ee 58%,#c6cddb 100%)", frame:"#eaedf4", hi:"#ffffff", lo:"#7a8294", tb1:"#ff6a1a", tb2:"#c94700",
    bhi:"#ffffff", btn:"#d0d6e2", blo:"#6f788a", ink:"#141a26", lcd:"#0b1a36", on:"#59d2ff", dim:"#173566", glow:"rgba(89,210,255,.55)", acc:"#ff6a1a", acclo:"#7a4224",
    lbl:"#2b3344", ttl:"#ffffff", ttloff:"#ffd0b5", sel:"#1a4e9e", selfg:"#ffffff", cur:"#ff6a1a", tg1:"#f4f6fa", tg2:"#cfd5e2", off:"#4d5669", rad:"4px", vis:["#1a6ee0","#59d2ff","#ff6a1a"] },
  snes:{ name:"Super 16-Bit '91", desk:"linear-gradient(155deg,#d6d4dc 0%,#b4b0be 60%,#8b8698 100%)", frame:"#c9c7d1", hi:"#f4f3f8", lo:"#5d5a6b", tb1:"#5b49b8", tb2:"#382b80",
    bhi:"#efeefa", btn:"#9c94c8", blo:"#4b4475", ink:"#161422", lcd:"#141126", on:"#b79cff", dim:"#32295c", glow:"rgba(183,156,255,.55)", acc:"#ffd166", acclo:"#6e5d2c",
    lbl:"#282538", ttl:"#ffffff", ttloff:"#c6bee8", sel:"#5b49b8", selfg:"#ffffff", cur:"#ffd166", tg1:"#dbd9e3", tg2:"#aeaab9", off:"#4a465c", rad:"3px", vis:["#6c5ce7","#a29bfe","#ffd166"] },
  noir:{ name:"Terminal Noir", desk:"#05070a", frame:"#0d1016", hi:"#283240", lo:"#020305", tb1:"#161d28", tb2:"#080b10",
    bhi:"#d4f8ff", btn:"#5c748a", blo:"#222d38", ink:"#080b10", lcd:"#020406", on:"#7ef9ff", dim:"#123038", glow:"rgba(126,249,255,.55)", acc:"#e0faff", acclo:"#2b525c",
    lbl:"#8ab8c4", ttl:"#e6fcff", ttloff:"#4e6f7a", sel:"#174a5a", selfg:"#ffffff", cur:"#ffffff", tg1:"#161d28", tg2:"#0b0f16", off:"#516d78", rad:"1px", vis:["#268fa6","#7ef9ff","#ffffff"] },
  pride:{ name:"Rainbow Pride", desk:"radial-gradient(ellipse at 20% 20%,rgba(228,3,3,.26),transparent 45%),radial-gradient(ellipse at 80% 20%,rgba(255,237,0,.22),transparent 45%),radial-gradient(ellipse at 50% 85%,rgba(115,41,130,.36),#0a0814 75%)",
    frame:"#151226", hi:"#56468a", lo:"#07050e", tb1:"#ff8c00", tb2:"#732982",
    bhi:"#fff6d6", btn:"#a89be0", blo:"#392d66", ink:"#120b24", lcd:"#070612", on:"#5ef2ff", dim:"#1c1440", glow:"rgba(255,237,0,.52)", acc:"#ffed00", acclo:"#732982",
    lbl:"#e4dcff", ttl:"#ffffff", ttloff:"#ddd4ff", sel:"#732982", selfg:"#ffffff", cur:"#ffed00", tg1:"#2d2454", tg2:"#171230", off:"#9f92cc", rad:"2px", vis:["#ff3b5c","#ffed00","#38f5ff"] },
  trans:{ name:"Trans Pride", desk:"linear-gradient(135deg,#122940 0%,#3a243d 50%,#122940 100%)",
    frame:"#18223a", hi:"#5bcefa", lo:"#0b101e", tb1:"#5bcefa", tb2:"#f5a9b8",
    bhi:"#ffffff", btn:"#f5a9b8", blo:"#3b6c88", ink:"#0e1629", lcd:"#091022", on:"#5bcefa", dim:"#1b3252", glow:"rgba(91,206,250,.58)", acc:"#f5a9b8", acclo:"#3f789c",
    lbl:"#e8f6ff", ttl:"#0b1428", ttloff:"#293856", sel:"#2a7ca6", selfg:"#ffffff", cur:"#ffffff", tg1:"#27385c", tg2:"#141e36", off:"#a7c8e0", rad:"3px", vis:["#5bcefa","#f5a9b8","#ffffff"] },
  solarized:{ name:"Solarized Dark", desk:"radial-gradient(circle at 30% 20%,#073642 0%,#002b36 65%,#001d24 100%)",
    frame:"#073642", hi:"#2aa198", lo:"#001a20", tb1:"#268bd2", tb2:"#073642",
    bhi:"#fdf6e3", btn:"#839496", blo:"#002b36", ink:"#002b36", lcd:"#001e26", on:"#2aa198", dim:"#0b3a44", glow:"rgba(42,161,152,.5)", acc:"#b58900", acclo:"#586e75",
    lbl:"#93a1a1", ttl:"#fdf6e3", ttloff:"#657b83", sel:"#268bd2", selfg:"#fdf6e3", cur:"#cb4b16", tg1:"#0d4250", tg2:"#002b36", off:"#657b83", rad:"2px", vis:["#268bd2","#2aa198","#b58900"] },
  gruvbox:{ name:"Gruvbox Retro", desk:"radial-gradient(circle at 35% 20%,#3c3836 0%,#282828 60%,#1d2021 100%)",
    frame:"#282828", hi:"#665c54", lo:"#1d2021", tb1:"#d79921", tb2:"#79740e",
    bhi:"#fbf1c7", btn:"#bdae93", blo:"#504945", ink:"#1d2021", lcd:"#1d2021", on:"#b8bb26", dim:"#3c3836", glow:"rgba(184,187,38,.5)", acc:"#fe8019", acclo:"#7c6f64",
    lbl:"#ebdbb2", ttl:"#fbf1c7", ttloff:"#d5c4a1", sel:"#d65d0e", selfg:"#fbf1c7", cur:"#fabd2f", tg1:"#3c3836", tg2:"#282828", off:"#a89984", rad:"2px", vis:["#cc241d","#b8bb26","#fabd2f"] },
  dracula:{ name:"Dracula Velvet", desk:"radial-gradient(circle at 28% 18%,#44475a 0%,#282a36 62%,#16171f 100%)",
    frame:"#282a36", hi:"#6272a4", lo:"#191a21", tb1:"#bd93f9", tb2:"#6272a4",
    bhi:"#f8f8f2", btn:"#bd93f9", blo:"#44475a", ink:"#191a21", lcd:"#181a24", on:"#50fa7b", dim:"#2e324a", glow:"rgba(80,250,123,.5)", acc:"#ff79c6", acclo:"#6272a4",
    lbl:"#f8f8f2", ttl:"#ffffff", ttloff:"#bd93f9", sel:"#ff79c6", selfg:"#191a21", cur:"#f1fa8c", tg1:"#44475a", tg2:"#282a36", off:"#8be9fd", rad:"3px", vis:["#8be9fd","#bd93f9","#ff79c6"] },
  synthsunset:{ name:"Synthwave Sunset", desk:"linear-gradient(180deg,#1a0633 0%,#4b0f5c 46%,#c73866 80%,#ffb347 100%)",
    frame:"#261038", hi:"#ff5e7e", lo:"#0f051a", tb1:"#ff5e7e", tb2:"#8f2d86",
    bhi:"#fff1e0", btn:"#ff9671", blo:"#69225e", ink:"#1a0633", lcd:"#110421", on:"#00f5d4", dim:"#2a114d", glow:"rgba(0,245,212,.55)", acc:"#fee440", acclo:"#7a2d6b",
    lbl:"#ffd6eb", ttl:"#ffffff", ttloff:"#d9a3cc", sel:"#c73866", selfg:"#ffffff", cur:"#fee440", tg1:"#3c1659", tg2:"#210a33", off:"#c48bb8", rad:"2px", vis:["#00f5d4","#ff5e7e","#fee440"] },
  chameleon:{ name:"Chameleon (matches album art)" }
};
const THEME_ALIASES = { dreamcast: "daycast" };
function themeResolve(n){
  if(typeof n !== "string") return "steel";
  if(Object.hasOwn(THEMES, n)) return n;
  if(Object.hasOwn(THEME_ALIASES, n)) return THEME_ALIASES[n];
  return "steel";
}
const rawTheme = LS.get("ra_theme");
let themeName = themeResolve(rawTheme), T = THEMES.steel, visGrad = null;
function themeParseRgb(str, bgRgb){
  if(typeof str !== "string") return null;
  const s = str.trim().toLowerCase();
  if(!s) return null;
  if(s[0] === "#"){
    const h = s.slice(1);
    if(/^[0-9a-f]{3}$/.test(h)) return [parseInt(h[0]+h[0], 16), parseInt(h[1]+h[1], 16), parseInt(h[2]+h[2], 16)];
    if(/^[0-9a-f]{6}$/.test(h)) return [parseInt(h.slice(0,2), 16), parseInt(h.slice(2,4), 16), parseInt(h.slice(4,6), 16)];
    if(/^[0-9a-f]{8}$/.test(h)){
      const fg = [parseInt(h.slice(0,2), 16), parseInt(h.slice(2,4), 16), parseInt(h.slice(4,6), 16)];
      const a = parseInt(h.slice(6,8), 16) / 255;
      const bg = bgRgb || [14, 18, 30];
      return fg.map((v, i) => Math.round(v * a + bg[i] * (1 - a)));
    }
    return null;
  }
  let m = /^rgba?\(\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)(?:\s*,\s*([0-9.]+))?\s*\)$/.exec(s);
  if(m){
    const fg = [0, 1, 2].map(i => Math.max(0, Math.min(255, Math.round(Number(m[i + 1])))));
    const a = m[4] === undefined ? 1 : Math.max(0, Math.min(1, Number(m[4])));
    if(a >= 0.99 || !bgRgb) return fg;
    return fg.map((v, i) => Math.round(v * a + bgRgb[i] * (1 - a)));
  }
  m = /^hsla?\(\s*([0-9.]+)\s*,\s*([0-9.]+)%\s*,\s*([0-9.]+)%(?:\s*,\s*([0-9.]+))?\s*\)$/.exec(s);
  if(m){
    const h = ((Number(m[1]) % 360) + 360) % 360;
    const sat = Math.max(0, Math.min(1, Number(m[2]) / 100));
    const lig = Math.max(0, Math.min(1, Number(m[3]) / 100));
    const c = (1 - Math.abs(2 * lig - 1)) * sat;
    const x = c * (1 - Math.abs((h / 60) % 2 - 1));
    const m0 = lig - c / 2;
    let r = 0, g = 0, b = 0;
    if(h < 60){ r = c; g = x; }
    else if(h < 120){ r = x; g = c; }
    else if(h < 180){ g = c; b = x; }
    else if(h < 240){ g = x; b = c; }
    else if(h < 300){ r = x; b = c; }
    else { r = c; b = x; }
    const fg = [r, g, b].map(v => Math.round((v + m0) * 255));
    const a = m[4] === undefined ? 1 : Math.max(0, Math.min(1, Number(m[4])));
    if(a >= 0.99 || !bgRgb) return fg;
    return fg.map((v, i) => Math.round(v * a + bgRgb[i] * (1 - a)));
  }
  return null;
}
function themeRelLum(rgb){
  if(!rgb) return 0;
  const f = c => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(rgb[0]) + 0.7152 * f(rgb[1]) + 0.0722 * f(rgb[2]);
}
function themeMixRgb(a, b, t){
  const k = Math.max(0, Math.min(1, t));
  return [0, 1, 2].map(i => Math.max(0, Math.min(255, Math.round(a[i] + (b[i] - a[i]) * k))));
}
function themeHexRgb(rgb){
  return "#" + rgb.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
}
function themeRgba(rgb, alpha){
  return `rgba(${Math.round(rgb[0])},${Math.round(rgb[1])},${Math.round(rgb[2])},${Number(alpha.toFixed(3))})`;
}
function themeContrastRatio(a, b){
  const l1 = themeRelLum(a), l2 = themeRelLum(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}
function themePickContrast(bgRgb, candidates, minRatio = 4.5){
  let best = null, bestScore = -1;
  for(const raw of candidates){
    const rgb = Array.isArray(raw) ? raw : themeParseRgb(raw, bgRgb);
    if(!rgb) continue;
    const ratio = themeContrastRatio(bgRgb, rgb);
    if(ratio >= minRatio) return rgb;
    if(ratio > bestScore){ bestScore = ratio; best = rgb; }
  }
  const white = [245, 248, 255], ink = [15, 20, 32];
  const rw = themeContrastRatio(bgRgb, white), ri = themeContrastRatio(bgRgb, ink);
  const fb = rw >= ri ? white : ink;
  if(best && bestScore >= Math.min(minRatio, 3.0)) return best;
  return fb;
}
function themeComputeDerivedVars(t, name = "steel"){
  const base = THEMES.steel;
  const pick = (k, def) => themeParseRgb(t[k], [12, 16, 28]) || themeParseRgb(def, [12, 16, 28]) || [24, 30, 48];
  const isGlass = name === "ghost";
  const frameRgb = pick("frame", base.frame);
  const loRgb = pick("lo", base.lo);
  const hiRgb = pick("hi", base.hi);
  const tb1Rgb = pick("tb1", base.tb1);
  const tb2Rgb = pick("tb2", base.tb2);
  const btnRgb = pick("btn", base.btn);
  const tg1Rgb = pick("tg1", base.tg1);
  const tg2Rgb = pick("tg2", base.tg2);
  const lcdRgb = pick("lcd", base.lcd);
  const onRgb = pick("on", base.on);
  const accRgb = pick("acc", base.acc);
  const selRgb = pick("sel", base.sel);
  const curRgb = pick("cur", base.cur);
  const lblRgb = pick("lbl", base.lbl);
  const ttlRgb = pick("ttl", base.ttl);
  const isLight = !isGlass && (themeRelLum(frameRgb) > 0.44 || (themeRelLum(frameRgb) > 0.30 && themeRelLum(btnRgb) > 0.50));
  const uiBgRgb = isGlass ? [16, 20, 34] : (isLight ? themeMixRgb(frameRgb, [252, 252, 255], 0.16) : themeMixRgb(frameRgb, loRgb, 0.22));
  const uiBg2Rgb = isGlass ? [22, 28, 46] : (isLight ? themeMixRgb(uiBgRgb, [255, 255, 255], 0.36) : themeMixRgb(uiBgRgb, hiRgb, 0.14));
  const uiWellRgb = isGlass ? [6, 10, 20] : themeMixRgb(lcdRgb, loRgb, 0.15);
  const uiFgRgb = themePickContrast(uiBgRgb, isLight ? [t.ink, lblRgb, "#121622"] : [ttlRgb, lblRgb, "#eef4ff"], 5.2);
  const uiFgLcdRgb = themePickContrast(uiWellRgb, [onRgb, curRgb, accRgb, ttlRgb, "#f2f7ff", "#101820"], 5.2);
  const uiAccLcdRgb = themePickContrast(uiWellRgb, [accRgb, onRgb, curRgb, "#ffd166", uiFgLcdRgb, "#ffffff", "#10141e"], 4.6);
  const uiMutedRgb = themeMixRgb(uiFgRgb, uiBgRgb, 0.32);
  const accentRgb = themePickContrast(uiBgRgb, [accRgb, onRgb, tb1Rgb, selRgb, curRgb], 3.3);
  const accent2Rgb = themePickContrast(uiBgRgb, [onRgb, accRgb, tb1Rgb, curRgb], 3.3);
  const actBgRgb = isGlass ? [36, 82, 168] : themePickContrast([255, 255, 255], [selRgb], 1.2) && themeContrastRatio(uiBgRgb, selRgb) >= 1.4 ? selRgb : tb1Rgb;
  const actFgRgb = themePickContrast(actBgRgb, [t.selfg, "#ffffff", "#11141c"], 5.0);
  const actBorderRgb = themePickContrast(uiBgRgb, [accRgb, onRgb, hiRgb], 2.5);
  const btn1Rgb = isGlass ? [34, 42, 66] : (isLight ? themeMixRgb(btnRgb, [255, 255, 255], 0.32) : themeMixRgb(tg1Rgb, hiRgb, 0.18));
  const btn2Rgb = isGlass ? [18, 24, 42] : (isLight ? themeMixRgb(btnRgb, uiBgRgb, 0.25) : themeMixRgb(tg2Rgb, loRgb, 0.28));
  const btnMidRgb = themeMixRgb(btn1Rgb, btn2Rgb, 0.5);
  const btnFgRgb = themePickContrast(btnMidRgb, isLight ? [t.ink, "#121622", lblRgb] : [ttlRgb, lblRgb, "#f2f6ff"], 4.8);
  const borderRgb = isGlass ? [150, 210, 255] : (isLight ? themeMixRgb(loRgb, frameRgb, 0.25) : themeMixRgb(hiRgb, accentRgb, 0.2));
  const hdrMid = themeMixRgb(tb1Rgb, tb2Rgb, 0.5);
  const hdrFg = themePickContrast(hdrMid, [ttlRgb, "#ffffff", "#10141e"], 4.5);
  const okRgb = themePickContrast(uiBgRgb, isLight ? ["#0a6b38", "#0c5a30", "#123828"] : ["#5effa8", "#38e589", "#a3ffd0"], 4.6);
  const badRgb = themePickContrast(uiBgRgb, isLight ? ["#b91c1c", "#991b1b", "#7f1d1d"] : ["#ff7b8a", "#ff5468", "#ffa4af"], 4.6);
  const warnRgb = themePickContrast(uiBgRgb, isLight ? ["#9a4800", "#7c3800", "#b45309"] : ["#ffd166", "#ffe066", "#ffbe55"], 4.5);
  const togMid = themeMixRgb(tg1Rgb, tg2Rgb, 0.5);
  const togOnRgb = themePickContrast(togMid, [onRgb, accRgb, selRgb, curRgb, t.ink, "#ffffff", "#10141e"], 4.6);
  const frameOnRgb = themePickContrast(frameRgb, [onRgb, accRgb, selRgb, curRgb, t.ink, "#ffffff", "#10141e"], 4.6);
  const inputBgRgb = isGlass ? [12, 18, 34] : isLight ? [255, 255, 255] : uiWellRgb;
  const inputFgRgb = isLight ? themePickContrast(inputBgRgb, [t.ink, "#10203a", "#111111"], 7.0) : uiFgLcdRgb;
  const inputPhRgb = themeMixRgb(inputFgRgb, inputBgRgb, 0.38);
  const hdrBg = name === "pride"
    ? "linear-gradient(90deg,#e40303 0%,#ff8c00 20%,#ffed00 40%,#008026 60%,#24408e 80%,#732982 100%)"
    : name === "trans"
      ? "linear-gradient(90deg,#5bcefa 0%,#f5a9b8 25%,#ffffff 50%,#f5a9b8 75%,#5bcefa 100%)"
      : `linear-gradient(90deg,${themeHexRgb(tb1Rgb)},${themeHexRgb(tb2Rgb)})`;
  const hdrFgFinal = name === "pride" ? "#ffffff" : name === "trans" ? "#0b1428" : themeHexRgb(hdrFg);
  // Dedicated board palette synced to each skin
  const tileShellRgb = isGlass ? [8, 12, 24] : (isLight ? themeMixRgb(frameRgb, loRgb, 0.14) : themeMixRgb(lcdRgb, frameRgb, 0.35));
  const catBgRgb = isGlass ? [24, 34, 62] : (isLight ? themeMixRgb(tb1Rgb, selRgb, 0.45) : themeMixRgb(tb1Rgb, selRgb, 0.35));
  const catFgRgb = themePickContrast(catBgRgb, [accRgb, ttlRgb, onRgb, "#ffffff", "#10141e"], 4.6);
  const tileBaseRgb = isGlass ? [18, 28, 52] : themeMixRgb(selRgb, uiWellRgb, isLight ? 0.24 : 0.38);
  const tileBg1 = themeMixRgb(tileBaseRgb, [255, 255, 255], 0.12);
  const tileBg2 = themeMixRgb(tileBaseRgb, [0, 0, 0], 0.22);
  const tileHoverBase = themeMixRgb(tileBaseRgb, accentRgb, 0.26);
  const tileH1 = themeMixRgb(tileHoverBase, [255, 255, 255], 0.14);
  const tileH2 = themeMixRgb(tileHoverBase, [0, 0, 0], 0.14);
  const tileMid = themeMixRgb(tileBg1, tileBg2, 0.5);
  const tileFgRgb = themePickContrast(tileMid, [accRgb, curRgb, onRgb, "#ffd166", "#ffffff", "#111622"], 4.8);
  const tileBorderRgb = themePickContrast(tileShellRgb, [hiRgb, accRgb, onRgb, tb1Rgb], 2.2);
  const tileUsedRgb = themeMixRgb(tileShellRgb, loRgb, 0.38);
  const tileUsedFgRgb = themeMixRgb(uiFgLcdRgb, tileUsedRgb, 0.62);
  const vars = {
    "--ui-bg": isGlass ? "rgba(12,16,28,.80)" : themeHexRgb(uiBgRgb),
    "--ui-bg-2": isGlass ? "rgba(20,26,44,.72)" : themeHexRgb(uiBg2Rgb),
    "--ui-well": isGlass ? "rgba(5,9,18,.68)" : themeHexRgb(uiWellRgb),
    "--ui-fg": themeHexRgb(uiFgRgb),
    "--ui-fg-lcd": themeHexRgb(uiFgLcdRgb),
    "--ui-acc-lcd": themeHexRgb(uiAccLcdRgb),
    "--ui-msg-bg": isGlass ? "rgba(8,14,28,.45)" : isLight ? "rgba(15,25,45,.07)" : "rgba(0,0,0,.22)",
    "--ui-muted": themeHexRgb(uiMutedRgb),
    "--ui-hdr-bg": hdrBg,
    "--ui-hdr-fg": hdrFgFinal,
    "--ui-border": isGlass ? "rgba(180,225,255,.32)" : themeHexRgb(borderRgb),
    "--ui-border-strong": themeHexRgb(actBorderRgb),
    "--ui-btn-bg": isGlass ? "linear-gradient(rgba(46,58,88,.82),rgba(22,30,50,.86))" : `linear-gradient(${themeHexRgb(btn1Rgb)},${themeHexRgb(btn2Rgb)})`,
    "--ui-btn-fg": themeHexRgb(btnFgRgb),
    "--ui-btn-border": themeHexRgb(isLight ? themeMixRgb(loRgb, borderRgb, 0.4) : borderRgb),
    "--ui-act-bg": themeHexRgb(actBgRgb),
    "--ui-act-fg": themeHexRgb(actFgRgb),
    "--ui-act-border": themeHexRgb(actBorderRgb),
    "--ui-accent": themeHexRgb(accentRgb),
    "--ui-accent-2": themeHexRgb(accent2Rgb),
    "--ui-ok": themeHexRgb(okRgb),
    "--ui-bad": themeHexRgb(badRgb),
    "--ui-warn": themeHexRgb(warnRgb),
    "--ui-tog-on": themeHexRgb(togOnRgb),
    "--ui-frame-on": themeHexRgb(frameOnRgb),
    "--ui-input-bg": themeHexRgb(inputBgRgb),
    "--ui-input-fg": themeHexRgb(inputFgRgb),
    "--ui-input-ph": themeHexRgb(inputPhRgb),
    "--ui-stage-bar": isLight ? themeRgba(uiBgRgb, 0.92) : themeRgba(tb2Rgb, 0.86),
    "--ui-stage-shell": themeRgba(tileShellRgb, isGlass ? 0.24 : 0.42),
    "--ui-stage-panel": themeRgba(uiBgRgb, isGlass ? 0.62 : 0.84),
    "--ui-tile-shell": isGlass ? "rgba(8,14,28,.62)" : themeHexRgb(tileShellRgb),
    "--ui-tile-cat-bg": isGlass ? "rgba(28,42,76,.74)" : themeHexRgb(catBgRgb),
    "--ui-tile-cat-fg": themeHexRgb(catFgRgb),
    "--ui-tile-solid": isGlass ? "rgba(18,28,52,.78)" : themeHexRgb(tileBaseRgb),
    "--ui-tile-bg": isGlass
      ? `linear-gradient(180deg,${themeRgba(tileBg1, 0.72)},${themeRgba(tileBg2, 0.78)})`
      : `linear-gradient(180deg,${themeHexRgb(tileBg1)},${themeHexRgb(tileBg2)})`,
    "--ui-tile-hover": isGlass
      ? `linear-gradient(180deg,${themeRgba(tileH1, 0.86)},${themeRgba(tileH2, 0.88)})`
      : `linear-gradient(180deg,${themeHexRgb(tileH1)},${themeHexRgb(tileH2)})`,
    "--ui-tile-fg": themeHexRgb(tileFgRgb),
    "--ui-tile-border": isGlass ? "rgba(180,230,255,.45)" : themeHexRgb(tileBorderRgb),
    "--ui-tile-used-bg": isGlass ? "rgba(8,12,24,.34)" : themeHexRgb(tileUsedRgb),
    "--ui-tile-used-fg": themeHexRgb(tileUsedFgRgb),
    "--ui-scroll-thumb": themeRgba(accent2Rgb, 0.45),
    "--ui-scroll-track": themeRgba(uiWellRgb, 0.55)
  };
  return { mode: isLight ? "light" : "dark", glass: isGlass, vars };
}
function setVars(t){
  T = t; const st = document.documentElement.style;
  for(const k in t) if(k !== "name" && k !== "vis") st.setProperty("--"+k, t[k]);
  const derivedKey = (typeof skin === "object" && skin?.on) ? "skin" : themeName;
  const derived = themeComputeDerivedVars(t, derivedKey);
  if(typeof document !== "undefined" && document.body?.dataset){
    document.body.dataset.themeMode = derived.mode;
    document.body.dataset.themeGlass = derived.glass ? "1" : "0";
  }
  for(const k in derived.vars) st.setProperty(k, derived.vars[k]);
  visGrad = vc.createLinearGradient(0,16,0,0); t.vis.forEach((c,i) => visGrad.addColorStop(i/2, c));
  if(typeof drawEQ === "function") drawEQ();
  if(typeof drawDial === "function") drawDial();
}
function applyTheme(n){
  n = themeResolve(n); skinClear();
  themeName = n; LS.set("ra_theme", n); document.body.dataset.theme = n;
  if(n === "chameleon") chameleon(); else setVars({ ...THEMES.steel, ...THEMES[n] });
  if(n === "ghost") setWall(true);
  if(typeof THEME_PRESETS === "object" && Object.hasOwn(THEME_PRESETS, n) && typeof setPresetByName === "function"){
    setPresetByName(THEME_PRESETS[n], 2.0);
  }
}
function nextTheme(){ const k = Object.keys(THEMES); applyTheme(k[(k.indexOf(themeName)+1) % k.length]); themeHello(); }
const themeHello = () => themeName === "beige" ? flash("Beige Box · mind the clips", true) : flashTitle("THEME: " + THEMES[themeName].name.toUpperCase());
function rgb2hsl(r,g,b){ r/=255; g/=255; b/=255; const mx=Math.max(r,g,b), mn=Math.min(r,g,b), l=(mx+mn)/2; let h=0, s=0;
  if(mx!==mn){ const d=mx-mn; s = l>.5 ? d/(2-mx-mn) : d/(mx+mn); h = mx===r ? (g-b)/d+(g<b?6:0) : mx===g ? (b-r)/d+2 : (r-g)/d+4; h*=60; } return [h,s,l]; }
function derive(h1, h2){
  const H = (h,s,l) => `hsl(${Math.round((h+360)%360)},${s}%,${l}%)`;
  setVars({ ...THEMES.steel, desk:`radial-gradient(circle at 30% 20%,${H(h1,45,32)} 0,${H(h1,50,14)} 60%,${H(h1,55,6)} 100%)`,
    frame:H(h1,30,17), hi:H(h1,30,40), lo:H(h1,35,6), tb1:H(h1,42,30), tb2:H(h1,42,14), tg1:H(h1,28,28), tg2:H(h1,30,16),
    on:H(h2,95,64), dim:H(h2,60,12), glow:H(h2,95,50), acc:H(h2+35,90,70), acclo:H(h2+35,35,30), sel:H(h1,60,32), cur:H(h2+35,100,85),
    lbl:H(h1,25,80), off:H(h1,18,55), ttloff:H(h1,20,60), vis:[H(h2,90,45), H(h2+30,95,62), H(h2+60,100,80)] });
}
function chameleon(){ if(skin.on || isSpoilerMasked()) return;
  const t = S.track, fb = () => { const h = hash(t?.id || "retroamp") % 360; derive(h, (h+150)%360); };
  if(!t?.art) return fb();
  const img = new Image(); img.crossOrigin = "anonymous"; img.onerror = fb;
  img.onload = () => { try{
    if(themeName !== "chameleon" || skin.on || isSpoilerMasked() || S.track?.uri !== t.uri) return;
    const c = document.createElement("canvas"); c.width = c.height = 24; const x = c.getContext("2d"); x.drawImage(img,0,0,24,24);
    const d = x.getImageData(0,0,24,24).data; let sx=0, sy=0, best=-1, h2=0;
    for(let i=0;i<d.length;i+=4){ const [h,s,l] = rgb2hsl(d[i],d[i+1],d[i+2]); const w = s*(1-Math.abs(2*l-1));
      sx += Math.cos(h*Math.PI/180)*w; sy += Math.sin(h*Math.PI/180)*w; if(w > best){ best = w; h2 = h; } }
    const h1 = (Math.atan2(sy,sx)*180/Math.PI+360)%360; derive(h1, Math.abs(h2-h1) < 25 ? h1+150 : h2);
  }catch{ fb(); } };
  img.src = t.art;
}

