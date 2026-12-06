// ==UserScript==
// @name         Oops I Charted
// @namespace    dayamp
// @version      1.0
// @description  A "+" beside charts on five chart sites; Export writes oops-i-charted.json for DayAmp. Links and names only; nothing is sent anywhere.
// @match        https://usdb.animux.de/*
// @match        https://ultrastar-es.org/*
// @match        https://stepmaniaonline.net/*
// @match        https://zenius-i-vanisher.com/*
// @match        https://etternaonline.com/*
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_download
// @noframes
// @run-at       document-idle
// ==/UserScript==

/* Oops I Charted, for DayAmp (tools/oops-i-charted.user.js).
   On the five chart sites above it puts a small "+" beside each chart, and an "Oops I Charted" pill in the corner with a
   count and Export. A row is { site, url (the chart's page), title, artist, kind, meters? }. On USDB, when your logged-in
   page shows a chart's text, the pill can also keep that text ("+ with chart text"); DayAmp keeps only its timing and
   pitch. The list stays in Tampermonkey's own storage until you export it.
   It reads the page you are on and nothing else: no requests of any kind, no page code is run, and page text only ever
   goes into textContent. The selectors below are the fragile part: each site has a list reader and a fallback that reads
   the page heading. */
(() => {
  "use strict";
  const MAX_ROWS = 2000, MAX_TXT = 262144, KEY = "oic_rows";
  const host = location.hostname.replace(/^www\./, "");
  const clean = (s, n) => String(s == null ? "" : s).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
  const abs = h => { try{ const u = new URL(h, location.href); return u.protocol === "https:" ? u.href : ""; }catch(e){ return ""; } };
  const load = () => { const v = GM_getValue(KEY, []); return Array.isArray(v) ? v : []; };
  const save = rows => GM_setValue(KEY, rows.slice(-MAX_ROWS));
  const has = url => load().some(r => r.url === url);
  function add(row){ if(!row || !row.url || !row.title) return false; const rows = load().filter(r => r.url !== row.url); rows.push(row); save(rows); pill(); return true; }
  /* "Artist - Title" as one string (USDB, StepMania Online): split at the first " - " */
  const split = s => { s = clean(s, 400); const i = s.indexOf(" - "); return i > 0 ? [s.slice(0, i), s.slice(i + 3)] : ["", s]; };
  const nums = els => [...els].map(e => Number(clean(e.textContent, 6))).filter(n => Number.isFinite(n) && n >= 0 && n <= 100).slice(0, 12);

  /* One reader per site. list() -> [{ at: element to put the "+" after, row }]; page() -> the row for the page itself. */
  const SITES = {
    "usdb.animux.de": { site:"USDB", kind:"ultrastar",
      /* checked on saved HTML: the front page links read "Artist - Title" (a[href*="link=detail"]); the detail page has
         <title>USDB - Artist - Title</title>. The logged-in list (?link=list) and the chart text page (?link=gettxt) need an
         account, so those two are guesses: a row of tds with the artist and title, and a textarea holding the .txt. */
      list(){ const best = new Map();   /* one "+" a chart: the front page links each chart twice (a short title, then "Artist - Title") */
        for(const a of document.querySelectorAll('a[href*="link=detail"][href*="id="]')){ const id = /[?&]id=(\d+)/.exec(a.getAttribute("href") || ""); if(!id) continue;
          let [artist, title] = split(a.textContent); if(!artist && a.title) title = clean(a.title, 200);
          const tr = a.closest("tr"), tds = tr ? [...tr.querySelectorAll("td")] : [];   /* the logged-in list: artist and title cells (a guess) */
          if(!artist && tds.length >= 2 && !tds[0].contains(a)){ artist = clean(tds[0].textContent, 200); title = clean(tds[1].textContent, 200) || title; }
          if(!title || /^\d+$/.test(title)) continue;
          const url = "https://usdb.animux.de/?link=detail&id=" + id[1], was = best.get(url);
          if(!was || (!was.row.artist && artist)) best.set(url, { at:a, row:{ url, title, artist } }); }
        return [...best.values()]; },
      page(){ const id = /[?&]id=(\d+)/.exec(location.search); if(!id || !/link=(detail|gettxt)/.test(location.search)) return null;
        const [artist, title] = split(document.title.replace(/^\s*USDB\s*-\s*/i, ""));
        return { url:"https://usdb.animux.de/?link=detail&id=" + id[1], title, artist }; },
      text(){ for(const t of document.querySelectorAll("textarea, pre")){ const v = String(t.value != null && t.tagName === "TEXTAREA" ? t.value : t.textContent);
          if(/^\s*#(TITLE|ARTIST|BPM)\s*:/im.test(v) && /^\s*[:*FRG-]\s*-?\d/m.test(v)) return v; } return ""; } },
    "ultrastar-es.org": { site:"UltraStar ES", kind:"ultrastar",
      /* a guess: the site turned away a plain fetch (403), so no saved HTML. Song links are taken as a[href*="/canciones/"]
         with "Artist - Title" text, and the page heading is the fallback. */
      list(){ return [...document.querySelectorAll('a[href*="/canciones/"], a[href*="/songs/"]')].filter(a => / - /.test(a.textContent))
        .map(a => { const [artist, title] = split(a.textContent); return { at:a, row:{ url:abs(a.getAttribute("href")), title, artist } }; }); },
      page(){ const h = document.querySelector("h1, h2"); if(!h || !/\/(canciones|songs)\/./.test(location.pathname)) return null; const [artist, title] = split(h.textContent); return { url:location.href.split("#")[0], title, artist }; } },
    "stepmaniaonline.net": { site:"StepMania Online", kind:"stepmania",
      /* checked on saved HTML: a pack page lists songs as a[href^="/song/"] with the artist in the next span.text-gray-400;
         a song page has <title>Title - Artist</title> (title first on this site). */
      list(){ return [...document.querySelectorAll('a[href^="/song/"]')].map(a => { const td = a.closest("td"), ar = td && td.querySelector("span.text-gray-400");
        return { at:a, row:{ url:abs(a.getAttribute("href")), title:clean(a.textContent, 200), artist:clean(ar && ar.textContent, 200) } }; }); },
      page(){ if(!/^\/song\/\d+/.test(location.pathname)) return null; const h = document.querySelector("h5.card-title") || { textContent:document.title };
        const s = clean(h.textContent, 400), i = s.lastIndexOf(" - "); return { url:location.href.split(/[?#]/)[0], title:i > 0 ? s.slice(0, i) : s, artist:i > 0 ? s.slice(i + 3) : "" }; } },
    "zenius-i-vanisher.com": { site:"Zenius-I-Vanisher", kind:"stepmania",
      /* checked on saved HTML: a category page lists a[href*="viewsimfile.php?simfileid="] in a row whose cells hold the
         meters (a[href*="getstepchart"] span). Those rows carry no artist, so DayAmp asks you to check them. The simfile
         page has the title in its h1. */
      list(){ return [...document.querySelectorAll('a[href*="viewsimfile.php?simfileid="]')].map(a => { const tr = a.closest("tr");
        return { at:a, row:{ url:abs(a.getAttribute("href")), title:clean(a.textContent, 200), artist:"", meters:tr ? nums(tr.querySelectorAll('a[href*="getstepchart"] span')) : [] } }; }); },
      page(){ if(!/viewsimfile\.php/.test(location.pathname)) return null; const h = document.querySelector("h1"); return h ? { url:location.href.split("#")[0], title:clean(h.textContent.split(" / ")[0], 200), artist:"" } : null; } },
    "etternaonline.com": { site:"Etterna Online", kind:"etterna",
      /* checked on saved HTML: a pack page has .song-card with h6.song-title a[href^="/songs/"] and .song-artist; a song page
         has h2.song-name and h5.song-artist. The site builds its pages in the browser, so the list is read again when it changes. */
      list(){ return [...document.querySelectorAll('h6.song-title a[href^="/songs/"]')].map(a => { const card = a.closest(".song-card") || a.parentElement, ar = card && card.querySelector(".song-artist");
        return { at:a, row:{ url:abs(a.getAttribute("href")), title:clean(a.textContent, 200), artist:clean(ar && ar.textContent, 200) } }; }); },
      page(){ if(!/^\/songs\/\d+/.test(location.pathname)) return null; const t = document.querySelector("h2.song-name"), a = document.querySelector("h5.song-artist");
        return t ? { url:location.href.split(/[?#]/)[0], title:clean(t.textContent, 200), artist:clean(a && a.textContent, 200) } : null; } }
  };
  const S = SITES[host]; if(!S) return;
  const full = r => r && r.url && r.title ? Object.assign({ site:S.site, url:r.url, title:clean(r.title, 200), artist:clean(r.artist, 200), kind:S.kind }, r.meters && r.meters.length ? { meters:r.meters } : {}) : null;

  const css = "font:bold 11px/16px Tahoma,Verdana,sans-serif;border:1px solid #39f;background:#0b1630;color:#9cf;cursor:pointer;border-radius:3px";
  const marks = [];   /* each "+" re-reads the list when it changes */
  function plus(at, row){ if(at.dataset.oic) return; at.dataset.oic = "1"; const b = document.createElement("button"); b.type = "button";
    const mark = () => { const in_ = has(row.url); b.textContent = in_ ? "✓" : "+"; b.title = in_ ? "In your Oops I Charted list" : "Add to Oops I Charted"; }; marks.push(mark);
    b.style.cssText = css + ";margin-left:5px;padding:0 5px;vertical-align:middle"; mark();
    b.addEventListener("click", e => { e.preventDefault(); e.stopPropagation(); if(!has(row.url)) add(row); mark(); });
    at.after(b); }

  let box, cnt;
  function pill(){ if(!box){ box = document.createElement("div"); box.style.cssText = "position:fixed;right:10px;bottom:10px;z-index:2147483647;display:flex;gap:4px;align-items:center;padding:4px 6px;background:#0b1630ee;border:1px solid #39f;border-radius:12px;" + "font:bold 11px Tahoma,Verdana,sans-serif;color:#9cf";
      cnt = document.createElement("span"); box.append(cnt);
      const btn = (t, tip, fn) => { const b = document.createElement("button"); b.type = "button"; b.textContent = t; b.title = tip; b.style.cssText = css + ";padding:0 6px"; b.addEventListener("click", fn); box.append(b); return b; };
      const pg = full(S.page()); if(pg) btn(has(pg.url) ? "✓ this page" : "+ this page", "Add this chart", function(){ add(pg); this.textContent = "✓ this page"; });
      if(S.text && pg){ const txt = S.text(); if(txt && txt.length <= MAX_TXT) btn("+ with chart text", "Keep this chart's text too (DayAmp keeps only its timing and pitch)", function(){ add(Object.assign({}, pg, { txt })); this.textContent = "✓ with chart text"; }); }
      btn("+ all here", "Add every chart listed on this page", () => { let n = 0; for(const x of S.list()){ const r = full(x.row); if(r && !has(r.url) && add(r)) n++; } scan(true); cnt.title = n + " added"; });
      btn("Export", "Save oops-i-charted.json for DayAmp", exportRows);
      btn("Clear", "Empty the list", () => { if(confirm("Empty the Oops I Charted list (" + load().length + " charts)?")){ save([]); pill(); scan(true); } });
      document.body.append(box); }
    cnt.textContent = "Oops I Charted · " + load().length; }
  function exportRows(){ const rows = load(), json = JSON.stringify({ oic:1, made:new Date().toISOString(), rows }, null, 1);
    const url = URL.createObjectURL(new Blob([json], { type:"application/json" }));
    try{ GM_download({ url, name:"oops-i-charted.json", saveAs:true, onload:() => URL.revokeObjectURL(url), onerror:() => fallback() }); }catch(e){ fallback(); }
    function fallback(){ const a = document.createElement("a"); a.href = url; a.download = "oops-i-charted.json"; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000); } }
  function scan(again){ for(const x of S.list()){ const r = full(x.row); if(r) plus(x.at, r); } if(again) marks.forEach(f => f()); }
  pill(); scan();
  /* pages that build themselves in the browser (Etterna Online) or page on scroll: read the list again, at most twice a second */
  let t = 0; new MutationObserver(() => { if(t) return; t = setTimeout(() => { t = 0; scan(); }, 500); }).observe(document.body, { childList:true, subtree:true });
})();
