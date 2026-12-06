"use strict";
/* DayAmp pure binary audio tag readers (zero DOM deps; bounded slices only).
 * Supports ID3v2.2/2.3/2.4 (with unsync safety), ID3v1/1.1, FLAC (+STREAMINFO),
 * Ogg Vorbis/Opus, MP4/M4A (ilst), RIFF/WAV (+fmt), and MPEG frame headers.
 * Must load before local-audio.js.
 */
const LOC_PIC = 1048576;
const LOC_LYRICS_MAX = 131072;

/* Standard ID3v1 + Winamp extended genre table (0..147) */
const ID3V1_GENRES = [
  "Blues","Classic Rock","Country","Dance","Disco","Funk","Grunge","Hip-Hop","Jazz","Metal",
  "New Age","Oldies","Other","Pop","R&B","Rap","Reggae","Rock","Techno","Industrial",
  "Alternative","Ska","Death Metal","Pranks","Soundtrack","Euro-Techno","Ambient","Trip-Hop","Vocal","Jazz+Funk",
  "Fusion","Trance","Classical","Instrumental","Acid","House","Game","Sound Clip","Gospel","Noise",
  "Alt. Rock","Bass","Soul","Punk","Space","Meditative","Instrumental Pop","Instrumental Rock","Ethnic","Gothic",
  "Darkwave","Techno-Industrial","Electronic","Pop-Folk","Eurodance","Dream","Southern Rock","Comedy","Cult","Gangsta Rap",
  "Top 40","Christian Rap","Pop/Funk","Jungle","Native American","Cabaret","New Wave","Psychedelic","Rave","Showtunes",
  "Trailer","Lo-Fi","Tribal","Acid Punk","Acid Jazz","Polka","Retro","Musical","Rock & Roll","Hard Rock",
  "Folk","Folk/Rock","National Folk","Swing","Fast-Fusion","Bebop","Latin","Revival","Celtic","Bluegrass",
  "Avantgarde","Gothic Rock","Progressive Rock","Psychedelic Rock","Symphonic Rock","Slow Rock","Big Band","Chorus","Easy Listening","Acoustic",
  "Humour","Speech","Chanson","Opera","Chamber Music","Sonata","Symphony","Booty Bass","Primus","Porn Groove",
  "Satire","Slow Jam","Club","Tango","Samba","Folklore","Ballad","Power Ballad","Rhythmic Soul","Freestyle",
  "Duet","Punk Rock","Drum Solo","A Cappella","Euro-House","Dance Hall","Goa","Drum & Bass","Club-House","Hardcore",
  "Terror","Indie","BritPop","Negerpunk","Polsk Punk","Beat","Christian Gangsta Rap","Heavy Metal","Black Metal","Crossover",
  "Contemporary Christian","Christian Rock","Merengue","Salsa","Thrash Metal","Anime","JPop","Synthpop"
];

/* ---- pure metadata helpers ---- */
const locAscii = (b, o, n) => { let s = ""; for(let i = o; i < o + n && i < b.length; i++) s += String.fromCharCode(b[i]); return s; };
const locU16 = (b, o) => (b[o] << 8) | b[o+1];
const locU16le = (b, o) => b[o] | (b[o+1] << 8);
const locU24 = (b, o) => (b[o] << 16) | (b[o+1] << 8) | b[o+2];
const locU32 = (b, o) => ((b[o] << 24) >>> 0) + (b[o+1] << 16) + (b[o+2] << 8) + b[o+3];
const locU32le = (b, o) => (b[o] | b[o+1] << 8 | b[o+2] << 16) + ((b[o+3] << 24) >>> 0);
const locSafe = (b, o) => (b[o] & 127) << 21 | (b[o+1] & 127) << 14 | (b[o+2] & 127) << 7 | (b[o+3] & 127);

function audioTagsEstimateBitrate(byteLength, durationSec){
  if(typeof byteLength !== "number" || typeof durationSec !== "number") return 0;
  if(!Number.isFinite(byteLength) || !Number.isFinite(durationSec) || byteLength <= 0 || durationSec < 0.25) return 0;
  const kbps = Math.round((byteLength * 8) / (durationSec * 1000));
  return Number.isFinite(kbps) && kbps > 0 ? Math.max(8, Math.min(9999, kbps)) : 0;
}

function audioFormatGenre(raw){
  if(typeof raw === "number"){
    if(!Number.isInteger(raw) || raw < 0 || raw >= ID3V1_GENRES.length) return "";
    return ID3V1_GENRES[raw];
  }
  if(typeof raw !== "string") return "";
  const clean = raw.slice(0, 512).replace(/[\u0000-\u001f\u007f]/g, " ").trim();
  if(!clean) return "";
  if(/^\d{1,3}$/.test(clean)){
    const idx = parseInt(clean, 10);
    return idx >= 0 && idx < ID3V1_GENRES.length ? ID3V1_GENRES[idx] : "";
  }
  const parts = [];
  let rest = clean;
  while(rest.startsWith("(")){
    if(rest.startsWith("((")){
      rest = rest.slice(1);
      break;
    }
    const close = rest.indexOf(")");
    if(close < 1) break;
    const tok = rest.slice(1, close).trim();
    rest = rest.slice(close + 1).trim();
    if(tok === "RX") parts.push("Remix");
    else if(tok === "CR") parts.push("Cover");
    else if(/^\d{1,3}$/.test(tok)){
      const idx = parseInt(tok, 10);
      if(idx >= 0 && idx < ID3V1_GENRES.length) parts.push(ID3V1_GENRES[idx]);
    }
  }
  if(rest) return rest.replace(/\s+/g, " ").slice(0, 80);
  const uniq = [];
  for(const p of parts) if(p && !uniq.includes(p)) uniq.push(p);
  return uniq.join(", ").slice(0, 80);
}

function audioParseYear(raw){
  const m = /\b(19\d\d|20\d\d)\b/.exec(String(raw ?? ""));
  return m ? m[1] : "";
}

function audioParseTrack(raw){
  const m = /^\s*(\d{1,4})/.exec(String(raw ?? ""));
  if(!m) return 0;
  const n = parseInt(m[1], 10);
  return n >= 1 && n <= 999 ? n : 0;
}

function locCleanLyrics(s){
  if(typeof s !== "string") return "";
  const norm = s.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim();
  return norm.slice(0, LOC_LYRICS_MAX);
}

function locText(b, enc, keepNullTail){
  if(!b || !b.length) return "";
  try{
    let codec = "latin1", slice = b;
    if(enc === 3) codec = "utf-8";
    else if(enc === 2) codec = "utf-16be";
    else if(enc === 1){
      if(b.length >= 2 && b[0] === 0xfe && b[1] === 0xff){ codec = "utf-16be"; slice = b.subarray(2); }
      else if(b.length >= 2 && b[0] === 0xff && b[1] === 0xfe){ codec = "utf-16le"; slice = b.subarray(2); }
      else codec = "utf-16";
    }
    const decoded = new TextDecoder(codec).decode(slice);
    return keepNullTail ? decoded.replace(/\u0000+$/g, "") : decoded.replace(/\u0000[\s\S]*$/, "");
  }catch{ return ""; }
}

function locSkipText(b, enc, start){
  let i = start;
  if(enc === 1 || enc === 2){
    while(i + 1 < b.length && (b[i] || b[i + 1])) i += 2;
    return i + 2;
  }
  while(i < b.length && b[i]) i++;
  return i + 1;
}

function locUnsync(b){
  if(!b || !b.length) return b;
  let has = false;
  for(let i = 0; i + 1 < b.length; i++) if(b[i] === 0xff && b[i + 1] === 0x00){ has = true; break; }
  if(!has) return b;
  const out = new Uint8Array(b.length);
  let w = 0;
  for(let i = 0; i < b.length; i++){
    out[w++] = b[i];
    if(b[i] === 0xff && i + 1 < b.length && b[i + 1] === 0x00) i++;
  }
  return out.subarray(0, w);
}

/* ---- ID3v2.2 / 2.3 / 2.4 ---- */
function locID3(b){
  if(!b || b.length < 10) return null;
  const v = b[3];
  if(v !== 2 && v !== 3 && v !== 4) return null;
  const rawEnd = Math.min(b.length, 10 + locSafe(b, 6));
  const tagUnsync = !!(b[5] & 0x80);
  const out = {};

  if(v === 2){
    const body = tagUnsync ? locUnsync(b.subarray(10, rawEnd)) : b.subarray(10, rawEnd);
    let o = 0;
    for(let k = 0; k < 400 && o + 6 <= body.length; k++){
      const id = locAscii(body, o, 3);
      if(!/^[A-Z0-9]{3}$/.test(id)) break;
      const sz = locU24(body, o + 3);
      o += 6;
      if(sz <= 0 || o + sz > body.length) break;
      const d = body.subarray(o, o + sz);
      o += sz;
      if(id === "TT2") out.title = locText(d.subarray(1), d[0]);
      else if(id === "TP1") out.artist = locText(d.subarray(1), d[0]);
      else if(id === "TP2" && !out.artist) out.artist = locText(d.subarray(1), d[0]);
      else if(id === "TAL") out.album = locText(d.subarray(1), d[0]);
      else if(id === "TYE" && !out.year){ const yr = audioParseYear(locText(d.subarray(1), d[0])); if(yr) out.year = yr; }
      else if(id === "TCO" && !out.genre){ const gn = audioFormatGenre(locText(d.subarray(1), d[0])); if(gn) out.genre = gn; }
      else if(id === "TRK" && !out.track){ const tr = audioParseTrack(locText(d.subarray(1), d[0])); if(tr) out.track = tr; }
      else if(id === "ULT" && !out.lyrics && sz <= LOC_LYRICS_MAX + 256 && d.length > 5){
        const enc = d[0], i = locSkipText(d, enc, 4);
        if(i < d.length){ const ly = locCleanLyrics(locText(d.subarray(i), enc, true)); if(ly) out.lyrics = ly; }
      }
      else if(id === "PIC" && !out.pic && sz <= LOC_PIC && d.length >= 6){
        const enc = d[0], i = locSkipText(d, enc, 5);
        if(i < d.length) out.pic = d.subarray(i);
      }
    }
    return out;
  }

  let buf = b, o = 10, end = rawEnd;
  if(tagUnsync && v === 3){
    buf = locUnsync(b.subarray(10, rawEnd));
    o = 0; end = buf.length;
  }
  if(b[5] & 0x40){
    if(o + 4 > end) return out;
    const ext = v === 4 ? locSafe(buf, o) : locU32(buf, o) + 4;
    if(ext < 4 || o + ext > end) return out;
    o += ext;
  }
  for(let k = 0; k < 400 && o + 10 <= end; k++){
    const id = locAscii(buf, o, 4);
    if(!/^[A-Z0-9]{4}$/.test(id)) break;
    const sz = v === 4 ? locSafe(buf, o + 4) : locU32(buf, o + 4);
    const f1 = buf[o + 9];
    o += 10;
    if(sz <= 0 || o + sz > end) break;
    let d = buf.subarray(o, o + sz);
    o += sz;
    if(v === 4){
      const frameUnsync = tagUnsync || !!(f1 & 0x02);
      const hasDli = !!(f1 & 0x01);
      if(frameUnsync) d = locUnsync(d);
      if(hasDli){ if(d.length < 4) continue; d = d.subarray(4); }
    }
    if(!d.length) continue;
    if(id === "TIT2") out.title = locText(d.subarray(1), d[0]);
    else if(id === "TPE1") out.artist = locText(d.subarray(1), d[0]);
    else if(id === "TPE2" && !out.artist) out.artist = locText(d.subarray(1), d[0]);
    else if(id === "TALB") out.album = locText(d.subarray(1), d[0]);
    else if((id === "TDRC" || id === "TYER" || id === "TDAT" || id === "TDOR") && !out.year){
      const yr = audioParseYear(locText(d.subarray(1), d[0]));
      if(yr) out.year = yr;
    }
    else if(id === "TCON" && !out.genre){
      const gn = audioFormatGenre(locText(d.subarray(1), d[0]));
      if(gn) out.genre = gn;
    }
    else if(id === "TRCK" && !out.track){
      const tr = audioParseTrack(locText(d.subarray(1), d[0]));
      if(tr) out.track = tr;
    }
    else if(id === "USLT" && !out.lyrics && d.length <= LOC_LYRICS_MAX + 512 && d.length > 5){
      const enc = d[0], i = locSkipText(d, enc, 4);
      if(i < d.length){ const ly = locCleanLyrics(locText(d.subarray(i), enc, true)); if(ly) out.lyrics = ly; }
    }
    else if(id === "APIC" && !out.pic && d.length <= LOC_PIC && d.length >= 4){
      const enc = d[0];
      let i = 1;
      while(i < d.length && d[i]) i++;
      i += 2; /* mime NUL + picture type */
      i = locSkipText(d, enc, i);
      if(i < d.length) out.pic = d.subarray(i);
    }
  }
  return out;
}

/* ---- ID3v1 / 1.1 ---- */
function locV1(b){
  if(!b || b.length < 128) return { title:"", artist:"", album:"" };
  const s = (o, n) => locText(b.subarray(o, o + n), 0).trim();
  const out = { title:s(3, 30), artist:s(33, 30), album:s(63, 30) };
  const yr = audioParseYear(s(93, 4));
  if(yr) out.year = yr;
  if(b[125] === 0 && b[126] > 0 && b[126] <= 99) out.track = b[126];
  const gn = audioFormatGenre(b[127]);
  if(gn) out.genre = gn;
  return out;
}

/* ---- Vorbis Comments (FLAC & Ogg/Opus) ---- */
function locVorbis(d, out){
  if(!d || d.length < 8) return out;
  let o = 4 + locU32le(d, 0);
  if(o + 4 > d.length) return out;
  const n = Math.min(locU32le(d, o), 500);
  o += 4;
  for(let i = 0; i < n && o + 4 <= d.length; i++){
    const l = locU32le(d, o); o += 4;
    if(o + l > d.length) break;
    const s = new TextDecoder().decode(d.subarray(o, o + Math.min(l, 1.5e6)));
    o += l;
    const e = s.indexOf("=");
    if(e < 1) continue;
    const k = s.slice(0, e).toUpperCase(), v = s.slice(e + 1);
    if(k === "TITLE" && !out.title) out.title = v;
    else if(k === "ARTIST" && !out.artist) out.artist = v;
    else if(k === "ALBUM" && !out.album) out.album = v;
    else if((k === "DATE" || k === "YEAR" || k === "ORIGINALDATE") && !out.year){ const yr = audioParseYear(v); if(yr) out.year = yr; }
    else if(k === "GENRE" && !out.genre){ const gn = audioFormatGenre(v); if(gn) out.genre = gn; }
    else if((k === "TRACKNUMBER" || k === "TRACK") && !out.track){ const tr = audioParseTrack(v); if(tr) out.track = tr; }
    else if((k === "LYRICS" || k === "UNSYNCEDLYRICS") && !out.lyrics){ const ly = locCleanLyrics(v); if(ly) out.lyrics = ly; }
    else if(k === "METADATA_BLOCK_PICTURE" && !out.pic && v.length < 1.4e6){
      try{ out.pic = locFlacPic(Uint8Array.from(atob(v), c => c.charCodeAt(0))); }catch{}
    }
  }
  return out;
}

function locFlacPic(d){
  if(!d || d.length < 32) return null;
  let o = 4;
  o += 4 + locU32(d, o);
  if(o + 4 > d.length) return null;
  o += 4 + locU32(d, o) + 16;
  if(o + 4 > d.length) return null;
  const n = locU32(d, o); o += 4;
  return n > 0 && n <= LOC_PIC && o + n <= d.length ? d.subarray(o, o + n) : null;
}

function locFLAC(b){
  const out = {};
  if(!b || b.length < 8) return out;
  let o = 4;
  for(let k = 0; k < 64 && o + 4 <= b.length; k++){
    const hd = b[o], len = locU24(b, o + 1);
    o += 4;
    if(o + len > b.length) break;
    const d = b.subarray(o, o + len);
    o += len;
    const btype = hd & 127;
    if(btype === 0 && d.length >= 18){
      const sr = (d[10] << 12) | (d[11] << 4) | (d[12] >>> 4);
      const ch = ((d[12] >>> 1) & 7) + 1;
      if(sr >= 8000 && sr <= 384000) out.sampleRate = sr;
      if(ch >= 1 && ch <= 8) out.channels = ch;
    }
    else if(btype === 4) locVorbis(d, out);
    else if(btype === 6 && !out.pic) out.pic = locFlacPic(d);
    if(hd & 128) break;
  }
  return out;
}

function locOgg(b){
  if(!b || b.length < 16) return null;
  let meta = null;
  for(const [m, skip] of [["\x03vorbis", 7], ["OpusTags", 8]]){
    const n = b.length - m.length;
    for(let i = 0; i <= n; i++){
      let j = 0;
      while(j < m.length && b[i + j] === m.charCodeAt(j)) j++;
      if(j === m.length){ meta = locVorbis(b.subarray(i + skip), {}); break; }
    }
    if(meta) break;
  }
  if(!meta) return null;
  const scanLim = Math.min(b.length, 4096);
  for(let i = 0; i + 16 < scanLim; i++){
    if(b[i] === 0x01 && locAscii(b, i + 1, 6) === "vorbis"){
      const ch = b[i + 11], sr = locU32le(b, i + 12);
      if(ch >= 1 && ch <= 8) meta.channels = ch;
      if(sr >= 8000 && sr <= 192000) meta.sampleRate = sr;
      break;
    }
    if(b[i] === 0x4f && locAscii(b, i, 8) === "OpusHead" && i + 16 <= scanLim){
      const ch = b[i + 9];
      if(ch >= 1 && ch <= 8) meta.channels = ch;
      meta.sampleRate = 48000;
      break;
    }
  }
  return meta;
}

async function locMP4(f){
  let o = 0, moov = null;
  for(let k = 0; k < 64 && o + 8 <= f.size; k++){
    const hd = new Uint8Array(await f.slice(o, o + 16).arrayBuffer());
    let sz = locU32(hd, 0);
    const ty = locAscii(hd, 4, 4);
    if(sz === 1){ if(hd.length < 16) break; sz = locU32(hd, 8) * 4294967296 + locU32(hd, 12); }
    else if(sz === 0) sz = f.size - o;
    if(sz < 8) break;
    if(ty === "moov"){
      if(sz > 32 * 1024 * 1024) return null;
      moov = new Uint8Array(await f.slice(o, o + sz).arrayBuffer());
      break;
    }
    o += sz;
  }
  if(!moov) return null;
  const out = {};
  const walk = (s, e, depth) => {
    for(let p = s; p + 8 <= e && depth < 8; ){
      const sz = locU32(moov, p), ty = locAscii(moov, p + 4, 4);
      if(sz < 8 || p + sz > e) break;
      if(ty === "udta" || ty === "ilst") walk(p + 8, p + sz, depth + 1);
      else if(ty === "meta") walk(p + 12, p + sz, depth + 1);
      else if(/^(\xa9nam|\xa9ART|aART|\xa9alb|\xa9day|\xa9gen|gnre|trkn|\xa9lyr|covr)$/.test(ty) && sz >= 24 && locAscii(moov, p + 12, 4) === "data"){
        const dsz = locU32(moov, p + 8);
        if(dsz >= 16 && p + 8 + dsz <= p + sz){
          const body = moov.subarray(p + 24, p + 8 + dsz);
          if(ty === "covr"){ if(!out.pic && body.length <= LOC_PIC) out.pic = body; }
          else if(ty === "trkn"){
            if(!out.track && body.length >= 4){
              const tr = locU16(body, 2);
              if(tr >= 1 && tr <= 999) out.track = tr;
            }
          }
          else if(ty === "gnre"){
            if(!out.genre && body.length >= 2){
              const idx = locU16(body, 0) - 1; /* MP4 gnre is 1-based ID3v1 index */
              const gn = audioFormatGenre(idx);
              if(gn) out.genre = gn;
            }
          }
          else {
            const s2 = new TextDecoder().decode(body.subarray(0, Math.min(body.length, LOC_LYRICS_MAX)));
            if(ty === "\xa9nam") out.title = s2;
            else if(ty === "\xa9alb") out.album = s2;
            else if(ty === "\xa9ART" || (ty === "aART" && !out.artist)) out.artist = s2;
            else if(ty === "\xa9day" && !out.year){ const yr = audioParseYear(s2); if(yr) out.year = yr; }
            else if(ty === "\xa9gen" && !out.genre){ const gn = audioFormatGenre(s2); if(gn) out.genre = gn; }
            else if(ty === "\xa9lyr" && !out.lyrics){ const ly = locCleanLyrics(s2); if(ly) out.lyrics = ly; }
          }
        }
      }
      p += sz;
    }
  };
  walk(8, moov.length, 0);
  return out;
}

async function locRIFF(f){
  const out = {};
  let o = 12; /* WAV: fmt chunk, LIST/INFO chunk, or an ID3 tag in an "id3 " chunk */
  for(let k = 0; k < 64 && o + 8 <= f.size; k++){
    const hd = new Uint8Array(await f.slice(o, o + 8).arrayBuffer()), id = locAscii(hd, 0, 4), sz = locU32le(hd, 4);
    if(id === "fmt " && sz >= 16 && sz <= 1024){
      const b = new Uint8Array(await f.slice(o + 8, o + 8 + Math.min(sz, 32)).arrayBuffer());
      if(b.length >= 16){
        const ch = locU16le(b, 2), sr = locU32le(b, 4), br = locU32le(b, 8);
        if(ch >= 1 && ch <= 8) out.channels = ch;
        if(sr >= 8000 && sr <= 384000) out.sampleRate = sr;
        if(br > 0) out.kbps = Math.max(8, Math.min(9999, Math.round((br * 8) / 1000)));
      }
    }
    else if(/^(id3 |ID3 |LIST)$/.test(id) && sz <= 4 * 1024 * 1024){
      const b = new Uint8Array(await f.slice(o + 8, o + 8 + sz).arrayBuffer());
      if(id === "LIST" && locAscii(b, 0, 4) === "INFO"){
        for(let p = 4, n = 0; p + 8 <= b.length && n < 64; n++){
          const cid = locAscii(b, p, 4), cs = locU32le(b, p + 4);
          const v = locText(b.subarray(p + 8, Math.min(b.length, p + 8 + cs)), 3).trim();
          if(cid === "INAM" && v) out.title ||= v;
          else if(cid === "IART" && v) out.artist ||= v;
          else if(cid === "IPRD" && v) out.album ||= v;
          else if(cid === "ICRD" && !out.year){ const yr = audioParseYear(v); if(yr) out.year = yr; }
          else if(cid === "IGNR" && !out.genre){ const gn = audioFormatGenre(v); if(gn) out.genre = gn; }
          else if((cid === "ITRK" || cid === "IPRT") && !out.track){ const tr = audioParseTrack(v); if(tr) out.track = tr; }
          p += 8 + cs + (cs & 1);
        }
      }
      else if(id !== "LIST" && locAscii(b, 0, 3) === "ID3"){
        const g = locID3(b);
        if(g) Object.assign(out, g);
      }
    }
    o += 8 + sz + (sz & 1);
  }
  return out;
}

/* ---- Lightweight MPEG Layer III frame header probe (bitrate, sampleRate, channels) ---- */
const MP3_BR_V1 = [0,32,40,48,56,64,80,96,112,128,160,192,224,256,320,0];
const MP3_BR_V2 = [0,8,16,24,32,40,48,56,64,80,96,112,128,144,160,0];
const MP3_SR = { 3:[44100,48000,32000], 2:[22050,24000,16000], 0:[11025,12000,8000] };

function locMp3Header(b){
  if(!b || b.length < 4) return null;
  let start = 0;
  if(b.length >= 10 && b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33){
    start = 10 + locSafe(b, 6);
  }
  const lim = Math.min(b.length - 4, start + 65536);
  for(let i = start; i <= lim; i++){
    if(b[i] !== 0xff || (b[i + 1] & 0xe0) !== 0xe0) continue;
    const ver = (b[i + 1] >>> 3) & 3;
    const layer = (b[i + 1] >>> 1) & 3;
    const brIdx = (b[i + 2] >>> 4) & 15;
    const srIdx = (b[i + 2] >>> 2) & 3;
    const pad = (b[i + 2] >>> 1) & 1;
    const mode = (b[i + 3] >>> 6) & 3;
    if(ver === 1 || layer !== 1 || brIdx === 0 || brIdx === 15 || srIdx === 3) continue;
    const kbps = ver === 3 ? MP3_BR_V1[brIdx] : MP3_BR_V2[brIdx];
    const sr = MP3_SR[ver]?.[srIdx] || 0;
    if(!kbps || !sr) continue;
    const frameLen = Math.floor(((ver === 3 ? 144000 : 72000) * kbps) / sr) + pad;
    if(frameLen >= 24 && i + frameLen + 2 <= b.length){
      if(b[i + frameLen] !== 0xff || (b[i + frameLen + 1] & 0xe0) !== 0xe0) continue;
    }
    return { kbps, sampleRate:sr, channels:mode === 3 ? 1 : 2 };
  }
  return null;
}
