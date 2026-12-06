"use strict";
/* DayAmp Standard MIDI File (SMF Format 0/1) binary parser, polyphonic WebAudio
 * synthesizer routed into synthBus/vizIn, procedural SMF demos, and MIDI eggs.
 */
const MIDI_EXT = /\.(mid|midi)$/i;
const MIDI_MAX_BYTES = 2 * 1024 * 1024;
const MIDI_MAX_TRACKS = 64;
const MIDI_MAX_NOTES = 40000;
const MIDI_MAX_EVENTS = 600000;
const MIDI_MAX_TRACK_EVENTS = 250000;
const MIDI_BPM_MIN = 20;
const MIDI_BPM_MAX = 300;
const MIDI_TEMPO_MIN = 0.05;
const MIDI_TEMPO_MAX = 15.0;

function midiCleanStr(s, maxLen = 120){
  return String(s ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, maxLen);
}

function midiParse(input){
  const u8 = input instanceof Uint8Array ? input
    : (input && input.buffer instanceof ArrayBuffer) ? new Uint8Array(input.buffer, input.byteOffset || 0, input.byteLength || 0)
    : (input instanceof ArrayBuffer) ? new Uint8Array(input)
    : null;
  if(!u8 || u8.byteLength < 14) throw new Error("Not a valid MIDI file");
  if(u8.byteLength > MIDI_MAX_BYTES) throw new Error("MIDI file is over 2 MB");

  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const tag = p => String.fromCharCode(u8[p], u8[p + 1], u8[p + 2], u8[p + 3]);
  if(tag(0) !== "MThd") throw new Error("Missing MThd MIDI header");
  const hdrLen = dv.getUint32(4, false);
  if(hdrLen < 6 || 8 + hdrLen > u8.length) throw new Error("Truncated MThd header");
  const format = dv.getUint16(8, false);
  const numTracks = dv.getUint16(10, false);
  const div = dv.getUint16(12, false);
  if(format > 2) throw new Error("Unsupported MIDI format " + format);
  if(numTracks < 1 || numTracks > MIDI_MAX_TRACKS) throw new Error("Invalid track count");
  if(div === 0 || (div & 0x8000)) throw new Error("SMPTE timecode MIDI not supported");
  const ppq = div;

  let pos = 8 + hdrLen;
  let title = "";
  let totalEvents = 0;
  let truncated = false;
  let maxTick = 0;
  const tempoEvents = [{ tick:0, us:500000 }];
  const rawNotes = [];
  const rawPedals = [];

  for(let tr = 0; tr < numTracks && pos + 8 <= u8.length; tr++){
    if(tag(pos) !== "MTrk"){
      const skip = dv.getUint32(pos + 4, false);
      pos = Math.min(u8.length, pos + 8 + skip);
      continue;
    }
    const len = dv.getUint32(pos + 4, false);
    pos += 8;
    const trEnd = Math.min(u8.length, pos + len);
    let tick = 0;
    let runningStatus = 0;
    let trackEvents = 0;
    const open = new Map();
    const chVol = new Float32Array(16).fill(-1);
    const chExpr = new Float32Array(16).fill(-1);
    const chProg = new Uint8Array(16);

    const readVLQ = () => {
      let val = 0;
      for(let i = 0; i < 4; i++){
        if(pos >= trEnd) return -1;
        const b = u8[pos++];
        val = (val << 7) | (b & 0x7f);
        if(!(b & 0x80)) return val;
      }
      return -1;
    };

    const closeNote = (ch, note, offTick) => {
      const key = (ch << 8) | note;
      const st = open.get(key);
      if(!st || !st.length) return;
      const item = st.shift();
      if(rawNotes.length < MIDI_MAX_NOTES){
        rawNotes.push({ t0:item.tick, t1:Math.max(item.tick, offTick), m:note, v:item.vel, ccGain:item.ccGain, prog:item.prog, ch });
      } else {
        truncated = true;
      }
    };

    const closeChannel = (ch, offTick) => {
      const prefix = ch << 8;
      for(const [key, st] of open){
        if((key & 0xff00) !== prefix) continue;
        while(st.length){
          const item = st.shift();
          if(rawNotes.length < MIDI_MAX_NOTES){
            rawNotes.push({ t0:item.tick, t1:Math.max(item.tick, offTick), m:key & 0xff, v:item.vel, ccGain:item.ccGain, prog:item.prog, ch });
          } else {
            truncated = true;
          }
        }
      }
    };

    while(pos < trEnd){
      if(++totalEvents > MIDI_MAX_EVENTS || ++trackEvents > MIDI_MAX_TRACK_EVENTS){
        truncated = true;
        break;
      }
      const dt = readVLQ();
      if(dt < 0) break;
      tick += dt;
      if(tick > maxTick) maxTick = tick;
      if(pos >= trEnd) break;

      const b = u8[pos];
      let evStatus = 0;
      if(b & 0x80){
        evStatus = b;
        pos++;
        if(b < 0xf0) runningStatus = b;
        else if(b !== 0xff) runningStatus = 0;
      } else if(runningStatus){
        evStatus = runningStatus;
      } else {
        break;
      }

      if(evStatus === 0xff){
        if(pos >= trEnd) break;
        const metaType = u8[pos++];
        const mLen = readVLQ();
        if(mLen < 0 || pos + mLen > trEnd){ pos = trEnd; break; }
        if(metaType === 0x51 && mLen === 3){
          const us = (u8[pos] << 16) | (u8[pos + 1] << 8) | u8[pos + 2];
          tempoEvents.push({ tick, us:Math.max(20000, Math.min(5000000, us || 500000)) });
        } else if(metaType === 0x03 && !title && mLen > 0){
          let rawTxt = "";
          for(let i = 0; i < Math.min(mLen, 160); i++) rawTxt += String.fromCharCode(u8[pos + i]);
          const clean = midiCleanStr(rawTxt, 120);
          if(clean) title = clean;
        }
        pos += mLen;
        if(metaType === 0x2f) break;
      } else if(evStatus === 0xf0 || evStatus === 0xf7){
        const sLen = readVLQ();
        if(sLen < 0 || pos + sLen > trEnd){ pos = trEnd; break; }
        pos += sLen;
      } else if(evStatus >= 0xf1){
        if(evStatus === 0xf2) pos += 2;
        else if(evStatus === 0xf3) pos += 1;
      } else {
        const hi = evStatus & 0xf0;
        const ch = evStatus & 0x0f;
        const twoByte = hi === 0xc0 || hi === 0xd0;
        if(pos + (twoByte ? 1 : 2) > trEnd){ pos = trEnd; break; }
        const d1 = u8[pos++];
        const d2 = twoByte ? 0 : u8[pos++];
        if(hi === 0xc0){
          chProg[ch] = d1 & 0x7f;
        } else if(hi === 0x90 && (d2 & 0x7f) > 0){
          const note = d1 & 0x7f, vel = d2 & 0x7f;
          const key = (ch << 8) | note;
          let st = open.get(key);
          if(!st){ st = []; open.set(key, st); }
          const hasCc = chVol[ch] >= 0 || chExpr[ch] >= 0;
          const volS = chVol[ch] >= 0 ? Math.min(1.15, chVol[ch] / 0.787) : 1;
          const expS = chExpr[ch] >= 0 ? chExpr[ch] : 1;
          const ccGain = hasCc ? Math.max(0.18, Math.min(1.0, volS * expS)) : 1.0;
          if(st.length < 16) st.push({ tick, vel, ccGain, prog:chProg[ch] });
        } else if(hi === 0x80 || hi === 0x90){
          closeNote(ch, d1 & 0x7f, tick);
        } else if(hi === 0xb0){
          const cc = d1 & 0x7f, val7 = d2 & 0x7f;
          if(cc === 64 && ch !== 9){
            if(rawPedals.length < 32000){
              rawPedals.push({ tick, on:val7 >= 64, val:val7 / 127, ch });
            }
          } else if(cc === 7){
            chVol[ch] = val7 / 127;
          } else if(cc === 11){
            chExpr[ch] = val7 / 127;
          } else if(cc === 120 || cc === 123){
            closeChannel(ch, tick);
          }
        }
      }
    }

    for(const [key, list] of open){
      const ch = key >> 8, note = key & 0xff;
      while(list.length) closeNote(ch, note, Math.max(tick + ppq * 0.5, maxTick));
    }
    pos = trEnd;
    if(rawNotes.length >= MIDI_MAX_NOTES || totalEvents > MIDI_MAX_EVENTS) break;
  }

  /* Piecewise tick -> seconds map across all Set Tempo events */
  tempoEvents.sort((a, b) => a.tick - b.tick);
  const segs = [];
  let curTick = 0, curSec = 0, curUs = 500000;
  for(const ev of tempoEvents){
    if(ev.tick > curTick){
      curSec += ((ev.tick - curTick) / ppq) * (curUs / 1e6);
      curTick = ev.tick;
    }
    curUs = ev.us;
    if(!segs.length || segs[segs.length - 1].tick < ev.tick){
      segs.push({ tick:ev.tick, sec:curSec, us:ev.us });
    } else {
      segs[segs.length - 1].us = ev.us;
    }
  }
  const tickToSec = t => {
    let lo = 0, hi = segs.length - 1, idx = 0;
    while(lo <= hi){
      const mid = (lo + hi) >> 1;
      if(segs[mid].tick <= t){ idx = mid; lo = mid + 1; } else hi = mid - 1;
    }
    const s = segs[idx];
    return s.sec + ((t - s.tick) / ppq) * (s.us / 1e6);
  };

  const pedals = rawPedals.map(p => ({
    t:tickToSec(p.tick),
    on:!!p.on,
    val:p.val,
    ch:p.ch
  })).sort((a, b) => a.t - b.t || (a.on === b.on ? 0 : (a.on ? 1 : -1)));

  /* Per-channel CC64 damper intervals keep sustain isolated per MIDI channel */
  const pedalSegsByCh = new Map();
  if(pedals.length){
    const byCh = new Map();
    for(const p of pedals){
      let list = byCh.get(p.ch);
      if(!list){ list = []; byCh.set(p.ch, list); }
      list.push(p);
    }
    for(const [ch, list] of byCh){
      const chSegs = [];
      let prevOn = false, openStart = 0;
      for(const p of list){
        if(p.on !== prevOn){
          if(p.on) openStart = p.t;
          else chSegs.push({ t0:openStart, t1:Math.max(openStart, p.t) });
          prevOn = p.on;
        }
      }
      if(prevOn) chSegs.push({ t0:openStart, t1:Infinity });
      if(chSegs.length) pedalSegsByCh.set(ch, chSegs);
    }
  }

  let dur = 0;
  let maxDur = 0;
  const notes = rawNotes.map(n => {
    const t = tickToSec(n.t0);
    const tEnd = tickToSec(n.t1);
    const d = Math.max(0.05, tEnd - t);
    if(t + d > dur) dur = t + d;
    if(d > maxDur) maxDur = d;
    return { t, d, sd:d, m:n.m, v:Math.max(0.04, Math.min(1, (n.v / 127) * (n.ccGain ?? 1))), ch:n.ch, prog:n.prog || 0 };
  }).sort((a, b) => a.t - b.t || a.m - b.m);

  if(pedalSegsByCh.size && notes.length){
    const notesByCh = new Map();
    for(const n of notes){
      if(n.ch === 9) continue;
      let list = notesByCh.get(n.ch);
      if(!list){ list = []; notesByCh.set(n.ch, list); }
      list.push({ n, off:n.t + n.d });
    }
    for(const [ch, segsCh] of pedalSegsByCh){
      const list = notesByCh.get(ch);
      if(!list) continue;
      list.sort((a, b) => a.off - b.off);
      let si = 0;
      for(const item of list){
        const off = item.off;
        while(si < segsCh.length && segsCh[si].t1 <= off) si++;
        if(si < segsCh.length && segsCh[si].t0 <= off && off < segsCh[si].t1){
          const endT = Number.isFinite(segsCh[si].t1) ? segsCh[si].t1 : Math.min(off + 4.5, dur + 0.35);
          item.n.sd = Math.max(item.n.d, Math.min(item.n.d + 7.5, endT - item.n.t));
          if(item.n.sd > maxDur) maxDur = item.n.sd;
        }
      }
    }
  }

  return {
    format,
    ppq,
    tracks:numTracks,
    title:title || "MIDI Sequence",
    bpm:Math.round(60000000 / segs[0].us),
    dur,
    maxDur,
    notes,
    pedals,
    truncated
  };
}

function midiBuildSmf({ bpm = 120, ppq = 480, title = "DayAmp MIDI", notes = [], pedals = [] }){
  const u32 = v => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
  const u16 = v => [(v >>> 8) & 255, v & 255];
  const vlq = v => {
    const b = [v & 0x7f];
    while((v >>>= 7) > 0) b.unshift((v & 0x7f) | 0x80);
    return b;
  };
  const evs = [];
  const tBytes = [...new TextEncoder().encode(String(title).slice(0, 64))];
  evs.push({ tick:0, bytes:[0xff, 0x03, ...vlq(tBytes.length), ...tBytes] });
  const us = Math.max(20000, Math.min(5000000, Math.round(60000000 / Math.max(20, bpm))));
  evs.push({ tick:0, bytes:[0xff, 0x51, 0x03, (us >> 16) & 255, (us >> 8) & 255, us & 255] });
  for(const p of (Array.isArray(pedals) ? pedals : [])){
    const tick = Math.max(0, Math.round((p.beat || 0) * ppq));
    const ch = (p.ch || 0) & 0x0f;
    const val = p.val !== undefined
      ? Math.max(0, Math.min(127, Math.round(Number(p.val) * 127)))
      : (p.on ? 127 : 0);
    evs.push({ tick, bytes:[0xb0 | ch, 64, val] });
  }
  for(const n of notes){
    const t0 = Math.max(0, Math.round((n.beat || 0) * ppq));
    const t1 = Math.max(t0 + Math.round(ppq * 0.1), Math.round(((n.beat || 0) + (n.dur || 0.5)) * ppq));
    const ch = (n.ch || 0) & 0x0f;
    const m = Math.max(0, Math.min(127, n.m | 0));
    const v = Math.max(1, Math.min(127, Math.round((n.v ?? 0.85) * 127)));
    evs.push({ tick:t0, bytes:[0x90 | ch, m, v] });
    evs.push({ tick:t1, bytes:[0x80 | ch, m, 0] });
  }
  evs.sort((a, b) => a.tick - b.tick);
  const trk = [];
  let last = 0;
  for(const e of evs){
    trk.push(...vlq(Math.max(0, e.tick - last)), ...e.bytes);
    last = e.tick;
  }
  trk.push(0x00, 0xff, 0x2f, 0x00);
  return Uint8Array.from([
    0x4d, 0x54, 0x68, 0x64, ...u32(6), ...u16(0), ...u16(1), ...u16(ppq),
    0x4d, 0x54, 0x72, 0x6b, ...u32(trk.length), ...trk
  ]);
}

function midiBase64ToBytes(b64){
  const s = String(b64 || "").trim();
  if(!s) return new Uint8Array(0);
  if(typeof atob === "function"){
    const bin = atob(s);
    const u8 = new Uint8Array(bin.length);
    for(let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return u8;
  }
  if(typeof Buffer !== "undefined") return new Uint8Array(Buffer.from(s, "base64"));
  throw new Error("Base64 decoder unavailable");
}

const MIDI_DEMOS = [
  { id:"glow", name:"golden-glow.mid", title:"The Glow (80s Synth Anthem)", bpm:118,
    notes:[
      { m:45, beat:0, dur:1.5 },{ m:52, beat:0, dur:1.5 },{ m:69, beat:0, dur:.7 },{ m:71, beat:.75, dur:.7 },{ m:73, beat:1.5, dur:1 },
      { m:47, beat:2.5, dur:1.5 },{ m:54, beat:2.5, dur:1.5 },{ m:76, beat:2.5, dur:.8 },{ m:78, beat:3.5, dur:1.2 },
      { m:49, beat:5, dur:1.5 },{ m:56, beat:5, dur:1.5 },{ m:81, beat:5, dur:1.4 },{ m:76, beat:6.5, dur:.7 },{ m:73, beat:7.25, dur:1.2 },
      { m:36, beat:0, dur:.2, ch:9 },{ m:38, beat:1, dur:.2, ch:9 },{ m:36, beat:2, dur:.2, ch:9 },{ m:38, beat:3, dur:.2, ch:9 },
      { m:36, beat:4, dur:.2, ch:9 },{ m:38, beat:5, dur:.2, ch:9 },{ m:36, beat:6, dur:.2, ch:9 },{ m:38, beat:7, dur:.2, ch:9 }
    ] },
  { id:"2600", name:"secret-2600-arp.mid", title:"2600 Hz Trunk Seize Arp", bpm:132,
    notes:[
      { m:60, beat:0, dur:.45 },{ m:67, beat:.5, dur:.45 },{ m:72, beat:1, dur:.45 },{ m:75, beat:1.5, dur:.45 },
      { m:72, beat:2, dur:.45 },{ m:67, beat:2.5, dur:.45 },{ m:63, beat:3, dur:.45 },{ m:67, beat:3.5, dur:.45 },
      { m:56, beat:4, dur:.45 },{ m:63, beat:4.5, dur:.45 },{ m:68, beat:5, dur:.45 },{ m:72, beat:5.5, dur:.45 },
      { m:55, beat:6, dur:.9 },{ m:62, beat:6, dur:.9 },{ m:79, beat:7, dur:.9 }
    ] }
];

const MIDI_ORIGINALS = [
  {
    id:"orig_stride",
    title:"Midnight Parlor Stride (DayAmp Original)",
    composer:"DayAmp Studio (Original)",
    lane:"originals",
    bpm:136,
    recommendedPatch:2,
    build(){
      const bars = [
        { bass:36, ch:[52,55,60], mel:[[72,0,.7,0.88],[76,.75,.65,0.84],[79,1.5,.8,0.90],[77,2.5,.45,0.78],[76,3,.7,0.84]] },
        { bass:33, ch:[52,55,58], mel:[[74,0,.7,0.86],[76,.75,.65,0.82],[72,1.5,.9,0.85],[69,2.75,.7,0.74]] },
        { bass:38, ch:[53,57,60], mel:[[77,0,.7,0.90],[74,.75,.65,0.82],[72,1.5,.85,0.86],[74,2.5,.45,0.80],[76,3,.75,0.88]] },
        { bass:43, ch:[53,59,62], mel:[[79,0,.7,0.92],[77,.75,.65,0.84],[74,1.5,.85,0.82],[71,2.75,.85,0.78]] },
        { bass:36, ch:[52,55,60], mel:[[84,0,.6,0.94],[83,.75,.6,0.88],[81,1.5,.6,0.86],[79,2.25,.6,0.84],[76,3,.8,0.88]] },
        { bass:41, ch:[53,57,60], mel:[[77,0,.7,0.90],[81,.75,.65,0.92],[80,1.5,.85,0.88],[79,2.5,.9,0.85]] },
        { bass:38, ch:[54,57,60], mel:[[74,0,.65,0.84],[78,.75,.65,0.86],[81,1.5,.9,0.90],[79,2.75,.75,0.82]] },
        { bass:43, ch:[53,59,62], mel:[[79,0,1.1,0.92],[76,1.25,.65,0.82],[74,2.0,.75,0.78],[72,3.0,.9,0.88]] }
      ];
      const notes = [], pedals = [];
      bars.forEach((b, bi) => {
        const t0 = bi * 4;
        notes.push({ m:b.bass, beat:t0, dur:0.75, v:0.86, ch:0 });
        notes.push({ m:b.bass + 12, beat:t0 + 2, dur:0.75, v:0.76, ch:0 });
        for(const cm of b.ch){
          notes.push({ m:cm, beat:t0 + 1, dur:0.45, v:0.62, ch:0 });
          notes.push({ m:cm, beat:t0 + 3, dur:0.45, v:0.60, ch:0 });
        }
        for(const [m, off, d, v] of b.mel) notes.push({ m, beat:t0 + off, dur:d, v, ch:0 });
        pedals.push({ beat:t0 + 0.05, on:true, val:1, ch:0 });
        pedals.push({ beat:t0 + 1.85, on:false, val:0, ch:0 });
        pedals.push({ beat:t0 + 2.05, on:true, val:1, ch:0 });
        pedals.push({ beat:t0 + 3.85, on:false, val:0, ch:0 });
      });
      notes.push({ m:24, beat:32, dur:2.4, v:0.9, ch:0 }, { m:36, beat:32, dur:2.4, v:0.86, ch:0 }, { m:60, beat:32, dur:2.4, v:0.82, ch:0 }, { m:64, beat:32, dur:2.4, v:0.82, ch:0 }, { m:67, beat:32, dur:2.4, v:0.84, ch:0 }, { m:72, beat:32, dur:2.4, v:0.92, ch:0 });
      pedals.push({ beat:32.02, on:true, val:1, ch:0 }, { beat:34.3, on:false, val:0, ch:0 });
      return { bpm:this.bpm, title:this.title, notes, pedals };
    }
  },
  {
    id:"orig_nocturne",
    title:"Velvet Rain Nocturne (DayAmp Original)",
    composer:"DayAmp Studio (Original)",
    lane:"originals",
    bpm:74,
    recommendedPatch:0,
    build(){
      const chords = [
        { lh:[40,47,52,55,59,55], mel:[[71,0,1.4,0.68],[72,1.5,.45,0.64],[71,2,1.6,0.72],[67,3.5,.5,0.58]] },
        { lh:[36,43,48,52,55,52], mel:[[76,0,1.8,0.78],[74,2,.9,0.70],[72,3,.9,0.64]] },
        { lh:[33,40,45,48,52,48], mel:[[72,0,1.4,0.74],[71,1.5,.45,0.68],[69,2,1.6,0.70],[67,3.5,.5,0.60]] },
        { lh:[35,42,47,51,54,51], mel:[[66,0,2.2,0.72],[71,2.25,.8,0.68],[69,3.1,.85,0.64]] },
        { lh:[40,47,52,55,59,55], mel:[[79,0,1.5,0.84],[78,1.5,.45,0.78],[76,2,1.4,0.76],[74,3.5,.5,0.66]] },
        { lh:[38,45,50,54,57,54], mel:[[74,0,1.6,0.76],[76,1.75,.5,0.70],[72,2.3,1.5,0.72]] },
        { lh:[35,42,47,51,57,54], mel:[[71,0,1.2,0.72],[69,1.25,.75,0.66],[67,2,1.0,0.64],[66,3,1.0,0.60]] },
        { lh:[28,40,47,52,55,59], mel:[[64,0,3.2,0.72],[76,1.5,1.8,0.62]] }
      ];
      const notes = [], pedals = [];
      chords.forEach((c, ci) => {
        const t0 = ci * 4;
        c.lh.forEach((m, li) => notes.push({ m, beat:t0 + li * (4 / 6), dur:0.85, v:0.44 + (li === 0 ? 0.14 : 0), ch:0 }));
        for(const [m, off, d, v] of c.mel) notes.push({ m, beat:t0 + off, dur:d, v, ch:0 });
        pedals.push({ beat:t0 + 0.05, on:true, val:1, ch:0 });
        pedals.push({ beat:t0 + 3.88, on:false, val:0, ch:0 });
      });
      return { bpm:this.bpm, title:this.title, notes, pedals };
    }
  },
  {
    id:"orig_amber_rag",
    title:"Amber Ragtime Bounce (DayAmp Original)",
    composer:"DayAmp Studio (Original)",
    lane:"originals",
    bpm:112,
    recommendedPatch:0,
    build(){
      const seq = [
        { b1:36, c1:[52,55,60], b2:43, c2:[55,60,64], rh:[[64,0,.45,0.82],[67,.5,.45,0.84],[69,1,.75,0.88],[67,1.75,.45,0.80],[64,2.25,.45,0.78],[67,2.75,.45,0.82],[72,3.25,.7,0.90]] },
        { b1:33, c1:[52,55,57], b2:40, c2:[55,58,64], rh:[[74,0,.45,0.86],[72,.5,.45,0.84],[69,1,.75,0.82],[67,1.75,.45,0.76],[64,2.25,.7,0.80],[67,3,.75,0.84]] },
        { b1:38, c1:[53,57,60], b2:45, c2:[54,57,60], rh:[[69,0,.45,0.84],[72,.5,.45,0.86],[74,1,.75,0.90],[76,1.75,.45,0.88],[74,2.25,.45,0.84],[72,2.75,.45,0.82],[69,3.25,.7,0.80]] },
        { b1:43, c1:[53,59,62], b2:31, c2:[55,59,62], rh:[[67,0,.7,0.84],[71,.75,.65,0.86],[74,1.5,.75,0.88],[79,2.25,.7,0.92],[74,3,.8,0.82]] },
        { b1:36, c1:[52,55,60], b2:40, c2:[55,60,64], rh:[[76,0,.45,0.90],[79,.5,.45,0.92],[84,1,.8,0.94],[83,2,.45,0.86],[81,2.5,.45,0.84],[79,3,.8,0.88]] },
        { b1:41, c1:[53,57,60], b2:42, c2:[54,57,60], rh:[[77,0,.7,0.88],[76,.75,.65,0.84],[74,1.5,.7,0.82],[72,2.25,.7,0.80],[69,3,.8,0.78]] },
        { b1:43, c1:[55,60,64], b2:31, c2:[53,59,62], rh:[[67,0,.45,0.82],[72,.5,.45,0.84],[76,1,.75,0.88],[74,2,.45,0.82],[71,2.5,.45,0.80],[67,3,.75,0.78]] },
        { b1:36, c1:[52,55,60], b2:24, c2:[48,55,60], rh:[[72,0,1.6,0.92],[84,2,1.6,0.94]] }
      ];
      const notes = [], pedals = [];
      seq.forEach((s, bi) => {
        const t0 = bi * 4;
        notes.push({ m:s.b1, beat:t0, dur:0.45, v:0.84, ch:0 });
        for(const cm of s.c1) notes.push({ m:cm, beat:t0 + 1, dur:0.42, v:0.64, ch:0 });
        notes.push({ m:s.b2, beat:t0 + 2, dur:0.45, v:0.80, ch:0 });
        for(const cm of s.c2) notes.push({ m:cm, beat:t0 + 3, dur:0.42, v:0.64, ch:0 });
        for(const [m, off, d, v] of s.rh) notes.push({ m, beat:t0 + off, dur:d, v, ch:0 });
        pedals.push({ beat:t0 + 0.04, on:true, val:1, ch:0 }, { beat:t0 + 1.85, on:false, val:0, ch:0 });
      });
      return { bpm:this.bpm, title:this.title, notes, pedals };
    }
  }
];

function midiOriginalParsed(id){
  const spec = MIDI_ORIGINALS.find(d => d.id === id) || MIDI_ORIGINALS[0];
  const smf = midiBuildSmf(spec.build());
  return { parsed:midiParse(smf), smf, spec };
}

function midiDemoParsed(id){
  const spec = MIDI_DEMOS.find(d => d.id === id) || MIDI_DEMOS[0];
  return midiParse(midiBuildSmf(spec));
}

/* ================= Acoustic Multi-String Piano & WebAudio MIDI Synth ================= */
const MIDI_PATCHES = [
  "Concert Grand",
  "Intimate Felt Upright",
  "Honky-Tonk Hoedown",
  "Rhodes Mk I",
  "Wurlitzer 200A",
  "Harpsichord",
  "Celesta",
  "Clavinet D6",
  "Synth Bell"
];
const MIDI_VEL_CURVES = ["concert", "medium", "soft"];
const MIDI_ROOMS = {
  dry:{ label:"Dry Studio", sec:0.25, wet:0.04, dry:0.96, damp:0.45 },
  parlor:{ label:"Warm Parlor", sec:1.15, wet:0.18, dry:0.86, damp:0.68 },
  hall:{ label:"Concert Hall", sec:2.25, wet:0.28, dry:0.78, damp:0.78 }
};
const MIDI_TONE_DEFAULTS = Object.freeze({
  velCurve:"concert",
  stereoWidth:0.78,
  lid:0.80,
  damperRes:0.65,
  room:"parlor"
});
const MIDI_MAX_VOICES = 48;
const MIDI_PATCH_HARMONICS = [
  [0, 1.0, 0.56, 0.28, 0.16, 0.09, 0.055, 0.032, 0.018],
  [0, 1.0, 0.34, 0.12, 0.045, 0.018],
  [0, 1.0, 0.72, 0.42, 0.28, 0.16, 0.09, 0.05],
  [0, 1.0, 0.24, 0.08, 0.16, 0.03, 0.02],
  [0, 1.0, 0.46, 0.26, 0.14, 0.09, 0.04],
  [0, 0.85, 0.92, 0.62, 0.48, 0.34, 0.24, 0.16, 0.11, 0.07],
  [0, 1.0, 0.30, 0.05, 0.15, 0.02],
  [0, 0.80, 0.78, 0.58, 0.44, 0.30, 0.20, 0.12],
  [0, 1.0, 0.14, 0.52, 0.10, 0.22, 0.06]
];
let midiClipCurve = null;
function midiGetSoftClipCurve(){
  if(midiClipCurve) return midiClipCurve;
  const n = 1025, norm = Math.tanh(1.15);
  const c = new Float32Array(n);
  for(let i = 0; i < n; i++){
    const x = (i * 2) / (n - 1) - 1;
    c[i] = Math.tanh(x * 1.15) / norm;
  }
  midiClipCurve = c;
  return c;
}

function midiClampToneNum(v, lo, hi, def){
  if(v === null || v === undefined || v === "" || typeof v === "boolean") return def;
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : def;
}

function midiSanitizeTone(raw){
  const src = (raw && typeof raw === "object" && !Array.isArray(raw)) ? raw : {};
  const vc = typeof src.velCurve === "string" && MIDI_VEL_CURVES.includes(src.velCurve) ? src.velCurve : MIDI_TONE_DEFAULTS.velCurve;
  const rm = typeof src.room === "string" && Object.hasOwn(MIDI_ROOMS, src.room) ? src.room : MIDI_TONE_DEFAULTS.room;
  return {
    velCurve:vc,
    stereoWidth:Math.round(midiClampToneNum(src.stereoWidth, 0, 1, MIDI_TONE_DEFAULTS.stereoWidth) * 100) / 100,
    lid:Math.round(midiClampToneNum(src.lid, 0, 1, MIDI_TONE_DEFAULTS.lid) * 100) / 100,
    damperRes:Math.round(midiClampToneNum(src.damperRes, 0, 1, MIDI_TONE_DEFAULTS.damperRes) * 100) / 100,
    room:rm
  };
}

const midiInitTone = (typeof LS === "object" && LS && LS.get("ra_vptone") !== null)
  ? midiSanitizeTone(LS.get("ra_vptone"))
  : { ...MIDI_TONE_DEFAULTS };

const midiPl = {
  parsed:null, playing:false, offset:0, startAc:0, tempo:1, patch:0, sustain:false,
  pedalAuto:false, pedalIdx:0, pedalDownCh:new Set(),
  vol:0.7, timer:0, nextIdx:0,
  bus:null, busAc:null, out:null, warmEq:null, lidShelf:null, dry:null, wet:null, conv:null,
  masterGain:null, softClip:null, limiter:null, panSlots:[], hammerBus:null,
  sympBus:null, sympGain:null, irCache:new Map(), waveCache:new Map(),
  tone:midiInitTone, drumsEnabled:true,
  held:new Map(), down:new Set(), sustained:new Set(), playVoices:[], drumVoices:[],
  stats:{ peakVoices:0, droppedStale:0, burstCapped:0 },
  onNote:null, onEnd:null, onPedal:null
};

function midiShapeVelocity(vel, curve = midiPl.tone?.velCurve){
  const v = Math.max(0.04, Math.min(1, Number.isFinite(Number(vel)) ? Number(vel) : 0.8));
  if(curve === "concert") return Math.max(0.04, Math.min(1, Math.pow(v, 1.25)));
  if(curve === "soft") return Math.max(0.04, Math.min(1, Math.pow(v, 0.72)));
  return v;
}

function midiGetTone(){
  return { ...(midiPl.tone || MIDI_TONE_DEFAULTS) };
}

function midiGetPatchWave(patch){
  if(!ac || typeof ac.createPeriodicWave !== "function") return null;
  const p = Math.max(0, Math.min(MIDI_PATCHES.length - 1, patch | 0));
  let pw = midiPl.waveCache.get(p);
  if(pw) return pw;
  const harm = MIDI_PATCH_HARMONICS[p] || MIDI_PATCH_HARMONICS[0];
  try{
    const real = new Float32Array(harm.length);
    const imag = Float32Array.from(harm);
    pw = ac.createPeriodicWave(real, imag, { disableNormalization:false });
    if(pw) midiPl.waveCache.set(p, pw);
    return pw;
  }catch{
    return null;
  }
}

function midiSetDrums(on){
  midiPl.drumsEnabled = !!on;
  return midiPl.drumsEnabled;
}

function midiEngineStats(){
  const now = ac ? ac.currentTime : 0;
  const activePlay = (midiPl.playVoices || []).filter(v => v && v.endAc > now).length;
  const activeHeld = midiPl.held ? midiPl.held.size : 0;
  return {
    activeVoices:activePlay + activeHeld,
    maxVoices:MIDI_MAX_VOICES,
    peakVoices:midiPl.stats?.peakVoices || 0,
    droppedStale:midiPl.stats?.droppedStale || 0,
    burstCapped:midiPl.stats?.burstCapped || 0,
    drumsEnabled:!!midiPl.drumsEnabled,
    limiterOn:!!(midiPl.limiter || midiPl.softClip)
  };
}

function midiBuildImpulse(seconds = 1.15, damp = 0.68){
  if(!ac || typeof ac.createBuffer !== "function") return null;
  const sr = ac.sampleRate || 48000, len = Math.max(1024, Math.floor(sr * Math.max(0.15, Math.min(3.2, seconds))));
  const buf = ac.createBuffer(2, len, sr);
  const early = [Math.round(sr * 0.016), Math.round(sr * 0.029), Math.round(sr * 0.046), Math.round(sr * 0.068)];
  const dCoeff = Math.max(0.3, Math.min(0.88, Number(damp) || 0.68));
  for(let ch = 0; ch < 2; ch++){
    const d = buf.getChannelData(ch);
    let lp = 0;
    let seed = (0x9e3779b9 ^ (ch * 0x85ebca6b) ^ len) >>> 0;
    for(let i = 0; i < len; i++){
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const wn = (seed / 2147483648) - 1;
      lp = lp * dCoeff + wn * (1 - dCoeff);
      const env = Math.pow(1 - i / len, 2.45);
      d[i] = lp * env * 0.42;
    }
    early.forEach((tap, idx) => {
      const j = tap + ch * 19;
      if(j < len) d[j] += (idx % 2 ? -1 : 1) * 0.20 / (idx + 1);
    });
  }
  return buf;
}

function midiApplyToneToBus(){
  const t = midiPl.tone || MIDI_TONE_DEFAULTS;
  const roomSpec = Object.hasOwn(MIDI_ROOMS, t.room) ? MIDI_ROOMS[t.room] : MIDI_ROOMS.parlor;
  const now = ac ? ac.currentTime : 0;
  if(midiPl.lidShelf?.gain){
    const db = (t.lid - 0.5) * 9.0;
    if(typeof midiPl.lidShelf.gain.setTargetAtTime === "function" && ac){
      midiPl.lidShelf.gain.setTargetAtTime(db, now, 0.02);
    } else {
      midiPl.lidShelf.gain.value = db;
    }
  }
  if(midiPl.dry?.gain && midiPl.wet?.gain){
    if(typeof midiPl.dry.gain.setTargetAtTime === "function" && ac){
      midiPl.dry.gain.setTargetAtTime(roomSpec.dry, now, 0.025);
      midiPl.wet.gain.setTargetAtTime(roomSpec.wet, now, 0.025);
    } else {
      midiPl.dry.gain.value = roomSpec.dry;
      midiPl.wet.gain.value = roomSpec.wet;
    }
  }
  if(midiPl.conv && ac && typeof ac.createBuffer === "function"){
    const key = `${t.room}:${ac.sampleRate || 48000}`;
    let buf = midiPl.irCache.get(key);
    if(!buf){
      buf = midiBuildImpulse(roomSpec.sec, roomSpec.damp);
      if(buf) midiPl.irCache.set(key, buf);
    }
    if(buf && midiPl.conv.buffer !== buf) midiPl.conv.buffer = buf;
  }
  if(midiPl.sympGain?.gain){
    const pedUp = !!(midiPl.sustain || midiPl.pedalAuto);
    const sg = t.damperRes * (pedUp ? 0.16 : 0.025);
    if(typeof midiPl.sympGain.gain.setTargetAtTime === "function" && ac){
      midiPl.sympGain.gain.setTargetAtTime(sg, now, 0.03);
    } else {
      midiPl.sympGain.gain.value = sg;
    }
  }
  const slots = midiPl.panSlots || [];
  if(slots.length){
    const wScale = (t.stereoWidth ?? 0.78) / MIDI_TONE_DEFAULTS.stereoWidth;
    for(let i = 0; i < slots.length; i++){
      const base = slots.length > 1 ? ((i / (slots.length - 1)) - 0.5) * 0.9 : 0;
      const pv = Math.max(-0.85, Math.min(0.85, base * wScale));
      const panParam = slots[i]?.pan;
      if(panParam){
        if(typeof panParam.setTargetAtTime === "function" && ac) panParam.setTargetAtTime(pv, now, 0.02);
        else panParam.value = pv;
      }
    }
  }
}

function midiSetTone(patch, persist = true){
  const cur = midiPl.tone || MIDI_TONE_DEFAULTS;
  const p = (patch && typeof patch === "object" && !Array.isArray(patch)) ? patch : {};
  const next = midiSanitizeTone({ ...cur, ...p });
  midiPl.tone = next;
  midiApplyToneToBus();
  if(persist && typeof LS === "object" && LS) LS.set("ra_vptone", next);
  return { ...next };
}

function midiEnsureBus(){
  initAudio();
  if(!ac) return null;
  if(!midiPl.bus || midiPl.busAc !== ac){
    if(midiPl.busAc && midiPl.busAc !== ac){
      midiPl.irCache?.clear();
      midiPl.waveCache?.clear();
    } else {
      midiPl.waveCache?.clear();
    }
    midiPl.busAc = ac;
    midiPl.panSlots = [];
    midiPl.hammerBus = null;
    midiPl.drumVoices = [];
    midiPl.bus = ac.createGain();
    midiPl.bus.gain.value = 0.58;

    if(typeof ac.createStereoPanner === "function"){
      for(let i = 0; i < 9; i++){
        const sp = ac.createStereoPanner();
        sp.pan.value = Math.max(-0.85, Math.min(0.85, ((i / 8) - 0.5) * 0.9));
        sp.connect(midiPl.bus);
        midiPl.panSlots.push(sp);
      }
    }
    if(typeof ac.createBiquadFilter === "function"){
      const hb = ac.createBiquadFilter();
      hb.type = "bandpass"; hb.frequency.value = 2200; hb.Q.value = 1.1;
      hb.connect(midiPl.bus);
      midiPl.hammerBus = hb;
    }

    let out = midiPl.bus;
    if(typeof ac.createBiquadFilter === "function"){
      const warm = ac.createBiquadFilter(), lidShelf = ac.createBiquadFilter();
      warm.type = "peaking"; warm.frequency.value = 240; warm.Q.value = 0.9; warm.gain.value = 2.0;
      lidShelf.type = "highshelf"; lidShelf.frequency.value = 3600;
      lidShelf.gain.value = ((midiPl.tone?.lid ?? 0.8) - 0.5) * 9.0;
      out.connect(warm); warm.connect(lidShelf);
      midiPl.warmEq = warm;
      midiPl.lidShelf = lidShelf;
      out = lidShelf;
    }
    if(typeof ac.createDynamicsCompressor === "function"){
      const comp = ac.createDynamicsCompressor();
      comp.threshold.value = -18; comp.knee.value = 14; comp.ratio.value = 3.5;
      comp.attack.value = 0.004; comp.release.value = 0.14;
      out.connect(comp);
      out = comp;
    }
    midiPl.out = out;

    /* Sympathetic string resonance bus driven by acoustic patches when damper pedal is down */
    const sympBus = ac.createGain(), sympGain = ac.createGain();
    sympBus.gain.value = 0.65;
    sympGain.gain.value = (midiPl.tone?.damperRes ?? 0.65) * 0.025;
    if(typeof ac.createBiquadFilter === "function"){
      const sympFlt = ac.createBiquadFilter();
      sympFlt.type = "bandpass"; sympFlt.frequency.value = 680; sympFlt.Q.value = 0.55;
      sympBus.connect(sympFlt); sympFlt.connect(sympGain);
    } else {
      sympBus.connect(sympGain);
    }
    sympGain.connect(out);
    midiPl.sympBus = sympBus;
    midiPl.sympGain = sympGain;

    const mixSum = ac.createGain();
    mixSum.gain.value = 1.0;
    let tail = mixSum;
    midiPl.softClip = null;
    midiPl.limiter = null;
    if(typeof ac.createWaveShaper === "function"){
      try{
        const shaper = ac.createWaveShaper();
        shaper.curve = midiGetSoftClipCurve();
        shaper.oversample = "none";
        tail.connect(shaper);
        tail = shaper;
        midiPl.softClip = shaper;
      }catch{}
    }
    if(typeof ac.createDynamicsCompressor === "function"){
      try{
        const lim = ac.createDynamicsCompressor();
        lim.threshold.value = -2.5; lim.knee.value = 3; lim.ratio.value = 20;
        lim.attack.value = 0.001; lim.release.value = 0.08;
        tail.connect(lim);
        tail = lim;
        midiPl.limiter = lim;
      }catch{}
    }
    const masterGain = ac.createGain();
    const initVol = Math.max(0, Math.min(1, typeof S === "object" && Number.isFinite(Number(S.volume)) ? S.volume / 100 : (midiPl.vol ?? 0.7)));
    midiPl.vol = initVol;
    masterGain.gain.value = initVol;
    tail.connect(masterGain);
    masterGain.connect(ac.destination);
    if(vizIn) masterGain.connect(vizIn);
    midiPl.masterGain = masterGain;

    if(typeof ac.createConvolver === "function"){
      try{
        const dry = ac.createGain(), wet = ac.createGain(), conv = ac.createConvolver();
        const t = midiPl.tone || MIDI_TONE_DEFAULTS;
        const rSpec = Object.hasOwn(MIDI_ROOMS, t.room) ? MIDI_ROOMS[t.room] : MIDI_ROOMS.parlor;
        dry.gain.value = rSpec.dry; wet.gain.value = rSpec.wet;
        const key = `${t.room}:${ac.sampleRate || 48000}`;
        let buf = midiPl.irCache.get(key);
        if(!buf){ buf = midiBuildImpulse(rSpec.sec, rSpec.damp); if(buf) midiPl.irCache.set(key, buf); }
        conv.buffer = buf;
        out.connect(dry); out.connect(conv); conv.connect(wet);
        dry.connect(mixSum); wet.connect(mixSum);
        midiPl.dry = dry; midiPl.wet = wet; midiPl.conv = conv;
        midiApplyToneToBus();
        return midiPl.bus;
      }catch{}
    }
    out.connect(mixSum);
    midiApplyToneToBus();
  }
  return midiPl.bus;
}

function midiSetVolume(v01){
  midiPl.vol = Math.max(0, Math.min(1, Number(v01) || 0));
  const tgt = midiPl.masterGain || midiPl.bus;
  const val = midiPl.masterGain ? midiPl.vol : midiPl.vol * 0.58;
  if(tgt && ac){
    if(typeof tgt.gain.setTargetAtTime === "function") tgt.gain.setTargetAtTime(val, ac.currentTime, 0.02);
    else tgt.gain.value = val;
  }
}

function midiDamperNoise(down, when){
  if(!ac || !midiPl.bus || typeof noiseBuf === "undefined" || !noiseBuf) return;
  try{
    const t = Math.max(ac.currentTime, when || ac.currentTime);
    const s = ac.createBufferSource(); s.buffer = noiseBuf;
    const f = ac.createBiquadFilter(), g = ac.createGain();
    f.type = "lowpass"; f.frequency.value = down ? 440 : 280;
    const amp = (down ? 0.032 : 0.022) * (midiPl.tone?.damperRes ?? 0.65);
    g.gain.setValueAtTime(Math.max(0.0005, amp), t);
    g.gain.exponentialRampToValueAtTime(0.0002, t + 0.045);
    s.connect(f); f.connect(g); g.connect(midiPl.bus);
    s.start(t, 0.05); s.stop(t + 0.055);
  }catch{}
}

function midiDrum(note, vel, when){
  if(!midiPl.drumsEnabled) return;
  const bus = midiEnsureBus();
  if(!bus || !ac) return;
  const t = Math.max(ac.currentTime, when || ac.currentTime);
  const g = Math.max(0.05, Math.min(1, vel || 0.8));
  const pool = midiPl.drumVoices || (midiPl.drumVoices = []);
  for(let i = pool.length - 1; i >= 0; i--) if(pool[i].endAc <= t) pool.splice(i, 1);
  while(pool.length >= 10){
    const old = pool.shift();
    if(old?.stop) try{ old.stop(); }catch{}
  }
  const n = note | 0;
  let stopFn = null;
  let endAc = t + 0.16;
  if(n === 35 || n === 36){
    const o = ac.createOscillator(), gn = ac.createGain();
    o.type = "sine"; o.frequency.setValueAtTime(145, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.13);
    gn.gain.setValueAtTime(0.48 * g, t); gn.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
    o.connect(gn); gn.connect(bus);
    endAc = t + 0.21;
    o.onended = () => { try{ o.disconnect(); gn.disconnect(); }catch{} };
    o.start(t); o.stop(endAc);
    stopFn = () => { try{ o.stop(ac.currentTime + 0.015); }catch{} };
  } else if(n === 41 || n === 43 || n === 45 || n === 47 || n === 48 || n === 50){
    const baseHz = 95 + (n - 40) * 14;
    const o = ac.createOscillator(), gn = ac.createGain();
    o.type = "triangle"; o.frequency.setValueAtTime(baseHz * 1.45, t); o.frequency.exponentialRampToValueAtTime(baseHz, t + 0.15);
    gn.gain.setValueAtTime(0.32 * g, t); gn.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
    o.connect(gn); gn.connect(bus);
    endAc = t + 0.21;
    o.onended = () => { try{ o.disconnect(); gn.disconnect(); }catch{} };
    o.start(t); o.stop(endAc);
    stopFn = () => { try{ o.stop(ac.currentTime + 0.015); }catch{} };
  } else if((n >= 37 && n <= 40) && noiseBuf){
    const s = ac.createBufferSource(); s.buffer = noiseBuf;
    const f = ac.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = n === 39 ? 1650 : 2100; f.Q.value = 0.85;
    const gn = ac.createGain(); gn.gain.setValueAtTime(0.30 * g, t); gn.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    s.connect(f); f.connect(gn); gn.connect(bus);
    endAc = t + 0.15;
    s.onended = () => { try{ s.disconnect(); f.disconnect(); gn.disconnect(); }catch{} };
    s.start(t, (n % 11) * 0.03); s.stop(endAc);
    stopFn = () => { try{ s.stop(ac.currentTime + 0.015); }catch{} };
  } else if(noiseBuf){
    const isOpen = n === 46, isCym = n === 49 || n === 51 || n === 52 || n === 55 || n === 57 || n === 59;
    const isHat = n === 42 || n === 44;
    const decay = isCym ? 0.24 : isOpen ? 0.16 : isHat ? 0.045 : 0.06;
    const s = ac.createBufferSource(); s.buffer = noiseBuf;
    const f = ac.createBiquadFilter(); f.type = "highpass"; f.frequency.value = isCym ? 5200 : 6800;
    const gn = ac.createGain(); gn.gain.setValueAtTime((isCym ? 0.20 : 0.16) * g, t); gn.gain.exponentialRampToValueAtTime(0.001, t + decay);
    s.connect(f); f.connect(gn); gn.connect(bus);
    endAc = t + decay + 0.02;
    s.onended = () => { try{ s.disconnect(); f.disconnect(); gn.disconnect(); }catch{} };
    s.start(t, (n % 13) * 0.02); s.stop(endAc);
    stopFn = () => { try{ s.stop(ac.currentTime + 0.015); }catch{} };
  }
  if(stopFn) pool.push({ endAc, stop:stopFn });
}

function midiSpawnNote(midiNote, vel = 0.8, patch = midiPl.patch, when = 0, autoDur = 0.45){
  const bus = midiEnsureBus();
  if(!bus || !ac) return null;
  const t = Math.max(ac.currentTime, when || ac.currentTime);
  const hz = 440 * Math.pow(2, (midiNote - 69) / 12);
  if(!Number.isFinite(hz) || hz < 20 || hz > 12000) return null;

  const tone = midiPl.tone || MIDI_TONE_DEFAULTS;
  const v = midiShapeVelocity(vel, tone.velCurve);
  const lid = tone.lid ?? 0.8;
  const dampRes = tone.damperRes ?? 0.65;
  const p = Math.max(0, Math.min(MIDI_PATCHES.length - 1, patch | 0));
  const reg = Math.max(0.45, Math.min(1.9, Math.pow(2, (60 - midiNote) / 28)));
  const pedUp = !!(midiPl.sustain || midiPl.pedalAuto);
  const activeCount = (midiPl.playVoices?.length || 0) + (midiPl.held?.size || 0);
  const highDensity = activeCount >= 16;
  const polyScale = 1 / Math.sqrt(Math.max(1, activeCount * 0.42));

  let maxHold;
  if(autoDur > 0){
    const tail = (p === 5 || p === 7) ? 0.10 : (pedUp ? 0.90 : 0.20);
    const cap = (p === 5 || p === 7) ? 2.4 : 6.0;
    maxHold = Math.max(0.09, Math.min(cap, (autoDur + tail) * (0.65 + 0.35 * reg)));
  } else {
    maxHold = (p === 5 || p === 7) ? Math.min(3.2, 1.9 * reg) : Math.min(9.0, 4.4 * reg);
  }

  const nyq = Math.max(4000, ((ac.sampleRate || 48000) * 0.42));
  const gn = ac.createGain();
  const flt = ac.createBiquadFilter();
  flt.type = "lowpass";
  const lidScale = 0.7 + lid * 0.55;
  const brightHzRaw = p === 0 ? hz * (4.4 + v * 4.4) * lidScale
    : p === 1 ? Math.min(4600, hz * (2.3 + v * 2.1) * lidScale)
    : p === 2 ? hz * 6.8
    : p === 3 ? hz * (2.6 + v * 3.8)
    : p === 4 ? hz * (3.0 + v * 4.6)
    : p === 5 ? hz * 8.5 * lidScale
    : p === 6 ? hz * 7.2
    : p === 7 ? hz * (4.8 + v * 4.5)
    : 9500;
  const brightHz = Math.max(140, Math.min(nyq, brightHzRaw));
  const warmHzRaw = p === 1 ? Math.min(1750, Math.max(320, hz * 1.5))
    : p === 2 ? Math.min(4400, hz * 3.2)
    : p === 3 ? Math.min(2800, hz * 2.0)
    : p === 4 ? Math.min(3200, hz * 2.4)
    : p === 5 ? Math.min(5400, hz * 3.8)
    : p === 7 ? Math.min(3600, hz * 2.8)
    : Math.min(3100, Math.max(480, hz * 2.2));
  const warmHz = Math.max(100, Math.min(brightHz, Math.min(nyq, warmHzRaw)));
  if(p === 7) flt.Q.value = 3.0;
  flt.frequency.setValueAtTime(brightHz, t);
  flt.frequency.exponentialRampToValueAtTime(warmHz, t + (p === 5 || p === 7 ? 0.16 : 0.25 * Math.min(1.4, reg)));

  const peakMap = [0.32, 0.31, 0.27, 0.31, 0.30, 0.26, 0.32, 0.28, 0.33];
  const peak = Math.max(0.015, Math.min(0.34, (peakMap[p] || 0.30) * v * polyScale));
  const tAtk = t + (p === 5 || p === 7 ? 0.003 : 0.006);
  const tMid = Math.max(tAtk + 0.012, t + Math.min((autoDur > 0 ? 0.55 : 0.42) * reg, maxHold * 0.48));
  const tEnd = Math.max(tMid + 0.02, t + maxHold);
  gn.gain.setValueAtTime(0.0001, t);
  gn.gain.linearRampToValueAtTime(peak, tAtk);
  if(autoDur > 0){
    gn.gain.exponentialRampToValueAtTime(Math.max(0.0006, peak * (p === 5 || p === 7 ? 0.18 : 0.30)), tMid);
    gn.gain.exponentialRampToValueAtTime(0.0004, tEnd);
  } else {
    gn.gain.exponentialRampToValueAtTime(Math.max(0.015, peak * (p === 5 ? 0.24 : 0.44)), tMid);
    gn.gain.exponentialRampToValueAtTime(0.0004, tEnd);
  }

  const pw = midiGetPatchWave(p);
  const oscs = [];
  let cleaned = false;
  const cleanupNodes = () => {
    if(cleaned) return;
    cleaned = true;
    oscs.forEach(o => { try{ o.disconnect(); }catch{} });
    try{ flt.disconnect(); }catch{}
    try{ gn.disconnect(); }catch{}
  };
  const addOsc = (fallbackType, freq, detCents, subDur, useWave = true) => {
    const o = ac.createOscillator();
    if(useWave && pw && typeof o.setPeriodicWave === "function") o.setPeriodicWave(pw);
    else o.type = fallbackType;
    o.frequency.setValueAtTime(freq, t);
    if(detCents && o.detune) o.detune.setValueAtTime(detCents, t);
    o.connect(flt);
    o.start(t);
    o.stop(Math.max(tAtk + 0.02, t + (subDur || maxHold) + 0.03));
    if(oscs.length === 0) o.onended = cleanupNodes;
    oscs.push(o);
  };

  if(highDensity){
    addOsc("triangle", hz, 0, maxHold, true);
  } else if(p === 0){
    addOsc("triangle", hz, -1.4, maxHold, true);
    addOsc("triangle", hz, 1.4, maxHold, true);
  } else if(p === 1){
    addOsc("triangle", hz, -2.4, maxHold, true);
    addOsc("triangle", hz, 2.4, maxHold, true);
  } else if(p === 2){
    addOsc("triangle", hz, -13, maxHold, true);
    addOsc("sawtooth", hz, 14, maxHold, true);
  } else if(p === 3){
    addOsc("sine", hz, 0, maxHold, true);
    addOsc("triangle", Math.min(nyq, hz * 4), 2, Math.min(0.18, maxHold), false);
  } else if(p === 4){
    addOsc("triangle", hz, 0, maxHold, true);
    addOsc("sawtooth", Math.min(nyq, hz * 2), -3, Math.min(0.45 * reg, maxHold), false);
  } else if(p === 5){
    addOsc("sawtooth", hz, -1.5, maxHold, true);
    addOsc("sawtooth", Math.min(nyq, hz * 2), 2.0, Math.min(0.75 * maxHold, maxHold), false);
  } else if(p === 6){
    addOsc("sine", hz, 0, maxHold, true);
    addOsc("sine", Math.min(nyq, hz * 2.002), 0, Math.min(0.65, maxHold), false);
  } else if(p === 7){
    addOsc("sawtooth", hz, 0, maxHold, true);
    addOsc("square", hz, 1.5, maxHold, false);
  } else {
    addOsc("square", hz, 0, maxHold, true);
    addOsc("sine", Math.min(nyq, hz * 3), 0, maxHold, false);
  }

  /* Mechanical hammer/quill transient burst routed through shared filter bus */
  if((p <= 2 || p === 5 || p === 6) && typeof noiseBuf !== "undefined" && noiseBuf){
    try{
      const hs = ac.createBufferSource(); hs.buffer = noiseBuf;
      const hg = ac.createGain();
      const transAmp = Math.min(0.12, (p === 1 ? 0.05 : p === 2 ? 0.11 : p === 5 ? 0.095 : 0.08) * v * polyScale);
      const transDur = p === 5 ? 0.011 : 0.016;
      hg.gain.setValueAtTime(Math.max(0.0006, transAmp), t);
      hg.gain.exponentialRampToValueAtTime(0.0005, t + transDur);
      hs.connect(hg); hg.connect(midiPl.hammerBus || bus);
      hs.onended = () => { try{ hs.disconnect(); hg.disconnect(); }catch{} };
      hs.start(t, (midiNote % 17) * 0.012); hs.stop(t + transDur + 0.008);
    }catch{}
  }

  const slots = midiPl.panSlots || [];
  const targetBus = slots.length
    ? slots[Math.max(0, Math.min(slots.length - 1, Math.floor(((midiNote - 21) / 88) * slots.length)))]
    : bus;
  flt.connect(gn);
  gn.connect(targetBus);
  if(p <= 2 && dampRes > 0.05 && midiPl.sympBus && !highDensity){
    try{ gn.connect(midiPl.sympBus); }catch{}
  }

  let stopped = false;
  const endAc = tEnd + 0.04;
  return {
    m:midiNote | 0,
    v,
    startAc:t,
    endAc,
    rel(relSec = 0.18, silent = false){
      if(stopped || !ac) return;
      stopped = true;
      const now = ac.currentTime, d = Math.max(0.02, relSec);
      const emitDamper = !silent && now >= t && now < endAc;
      try{
        gn.gain.cancelScheduledValues(now);
        gn.gain.setTargetAtTime(0.0001, now, d / 3);
        oscs.forEach(o => { try{ o.stop(now + d + 0.025); }catch{} });
        if(emitDamper && (p <= 2 || p === 5) && typeof noiseBuf !== "undefined" && noiseBuf){
          const ds = ac.createBufferSource(); ds.buffer = noiseBuf;
          const df = ac.createBiquadFilter(), dg = ac.createGain();
          df.type = p === 5 ? "bandpass" : "lowpass";
          df.frequency.value = p === 5 ? 1800 : 350;
          dg.gain.setValueAtTime(p === 5 ? 0.025 : 0.02, now); dg.gain.exponentialRampToValueAtTime(0.0002, now + 0.015);
          ds.connect(df); df.connect(dg); dg.connect(bus);
          ds.onended = () => { try{ ds.disconnect(); df.disconnect(); dg.disconnect(); }catch{} };
          ds.start(now, (midiNote % 13) * 0.015); ds.stop(now + 0.02);
        }
      }catch{}
    }
  };
}

function midiRegisterPlayVoice(v){
  if(!v) return;
  const now = ac ? ac.currentTime : 0;
  const pool = midiPl.playVoices;
  for(let i = pool.length - 1; i >= 0; i--){
    if(!pool[i] || pool[i].endAc <= now) pool.splice(i, 1);
  }
  const maxSamePitch = pool.length >= 16 ? 1 : 2;
  let sameCount = 0;
  for(let i = 0; i < pool.length; i++) if(pool[i].m === v.m) sameCount++;
  while(sameCount >= maxSamePitch){
    const idx = pool.findIndex(ov => ov.m === v.m);
    if(idx < 0) break;
    const old = pool.splice(idx, 1)[0];
    sameCount--;
    if(old) old.rel(0.022, true);
  }
  while(pool.length >= MIDI_MAX_VOICES){
    let worstIdx = 0, worstScore = Infinity;
    for(let i = 0; i < pool.length; i++){
      const ov = pool[i];
      const rem = Math.max(0.05, ov.endAc - now);
      const extWeight = (ov.m <= 45 || ov.m >= 76) ? 1.45 : 1.0;
      const sc = rem * (0.35 + (ov.v || 0.7)) * extWeight;
      if(sc < worstScore){ worstScore = sc; worstIdx = i; }
    }
    const old = pool.splice(worstIdx, 1)[0];
    if(old) old.rel(0.025, true);
  }
  pool.push(v);
  if(midiPl.stats && pool.length > midiPl.stats.peakVoices) midiPl.stats.peakVoices = pool.length;
}

function midiReleasePlaybackVoices(relSec = 0.06){
  const pool = midiPl.playVoices;
  while(pool.length){
    const v = pool.shift();
    if(v) v.rel(relSec, true);
  }
  const dPool = midiPl.drumVoices;
  while(dPool && dPool.length){
    const d = dPool.shift();
    if(d?.stop) try{ d.stop(); }catch{}
  }
}

function midiVoice(midiNote, vel = 0.8, dur = 0.45, patch = midiPl.patch, isDrum = false, when = 0){
  const bus = midiEnsureBus();
  if(!bus || !ac) return;
  const t = Math.max(ac.currentTime, when || ac.currentTime);
  if(isDrum) return midiDrum(midiNote, vel, t);
  const v = midiSpawnNote(midiNote, vel, patch, t, Math.max(0.08, dur || 0.45));
  if(v && midiPl.playing) midiRegisterPlayVoice(v);
}

function midiNoteOn(midiNote, vel = 0.85, patch = midiPl.patch){
  initAudio();
  if(ac && ac.state === "suspended" && typeof ac.resume === "function") ac.resume().catch(() => {});
  const m = midiNote | 0;
  midiPl.down.add(m);
  midiPl.sustained.delete(m);
  const old = midiPl.held.get(m);
  if(old){ old.rel(0.04, true); midiPl.held.delete(m); }
  const v = midiSpawnNote(m, vel, patch, 0, 0);
  if(v) midiPl.held.set(m, v);
}

function midiNoteOff(midiNote){
  const m = midiNote | 0;
  midiPl.down.delete(m);
  if(midiPl.sustain){
    midiPl.sustained.add(m);
    return;
  }
  const h = midiPl.held.get(m);
  if(!h) return;
  midiPl.held.delete(m);
  h.rel(0.18);
}

function midiSetSustain(on){
  midiPl.sustain = !!on;
  if(!midiPl.sustain){
    for(const m of midiPl.sustained){
      if(!midiPl.down.has(m)){
        const h = midiPl.held.get(m);
        if(h){ h.rel(0.18); midiPl.held.delete(m); }
      }
    }
    midiPl.sustained.clear();
  }
  midiApplyToneToBus();
}

function midiReleaseAll(){
  midiPl.down.clear();
  midiPl.sustained.clear();
  for(const [m, h] of midiPl.held){ h.rel(0.12, true); midiPl.held.delete(m); }
  midiReleasePlaybackVoices(0.06);
}

function midiPedalAt(parsed, sec){
  const peds = parsed?.pedals || [];
  if(!peds.length) return { on:false, val:0 };
  const target = Math.max(0, Number(sec) || 0);
  const downCh = new Set();
  let lastVal = 0;
  for(const p of peds){
    if(p.t > target) break;
    if(p.on) downCh.add(p.ch);
    else downCh.delete(p.ch);
    lastVal = p.val;
  }
  const on = downCh.size > 0;
  return { on, val:on ? Math.max(0.5, lastVal) : 0 };
}

function midiPosSec(){
  if(!midiPl.parsed) return 0;
  if(!midiPl.playing || !ac) return midiPl.offset;
  return Math.max(0, midiPl.offset + (ac.currentTime - midiPl.startAc) * midiPl.tempo);
}

function midiStop(){
  clearInterval(midiPl.timer); midiPl.timer = 0;
  midiPl.playing = false;
  midiPl.offset = 0;
  midiPl.nextIdx = 0;
  midiPl.pedalIdx = 0;
  midiPl.pedalDownCh.clear();
  const wasPedal = midiPl.pedalAuto;
  midiPl.pedalAuto = false;
  midiReleasePlaybackVoices(0.06);
  midiApplyToneToBus();
  if(wasPedal && typeof midiPl.onPedal === "function") midiPl.onPedal(false, 0, 0);
}

function midiPause(){
  if(!midiPl.playing) return;
  midiPl.offset = midiPosSec();
  midiPl.playing = false;
  clearInterval(midiPl.timer); midiPl.timer = 0;
  midiPl.pedalDownCh.clear();
  const wasPedal = midiPl.pedalAuto;
  midiPl.pedalAuto = false;
  midiReleasePlaybackVoices(0.06);
  midiApplyToneToBus();
  if(wasPedal && typeof midiPl.onPedal === "function") midiPl.onPedal(false, 0, 0);
}

function midiSeek(sec){
  if(!midiPl.parsed) return;
  midiPl.offset = Math.max(0, Math.min(midiPl.parsed.dur || 0, sec || 0));
  const notes = midiPl.parsed.notes;
  let i = 0;
  while(i < notes.length && notes[i].t < midiPl.offset - 0.02) i++;
  midiPl.nextIdx = i;

  midiPl.pedalDownCh.clear();
  const peds = midiPl.parsed.pedals || [];
  let pi = 0;
  while(pi < peds.length && peds[pi].t <= midiPl.offset){
    if(peds[pi].on) midiPl.pedalDownCh.add(peds[pi].ch);
    else midiPl.pedalDownCh.delete(peds[pi].ch);
    pi++;
  }
  midiPl.pedalIdx = pi;
  const nextAuto = midiPl.playing && midiPl.pedalDownCh.size > 0;
  midiPl.pedalAuto = nextAuto;
  midiReleasePlaybackVoices(0.05);
  midiApplyToneToBus();
  if(typeof midiPl.onPedal === "function") midiPl.onPedal(nextAuto, nextAuto ? 1 : 0, 0);
  if(ac) midiPl.startAc = ac.currentTime;
}

function midiSetTempo(rate){
  const r = Number(rate);
  const clamped = Math.max(MIDI_TEMPO_MIN, Math.min(MIDI_TEMPO_MAX, Number.isFinite(r) ? r : 1.0));
  if(midiPl.playing && ac){
    midiPl.offset = midiPosSec();
    midiPl.startAc = ac.currentTime;
  }
  midiPl.tempo = clamped;
  return clamped;
}

function midiStart(parsed, opts = {}){
  midiStop();
  midiEnsureBus();
  if(ac && ac.state === "suspended" && typeof ac.resume === "function") ac.resume().catch(() => {});
  midiPl.parsed = parsed;
  midiPl.onNote = opts.onNote || null;
  midiPl.onEnd = opts.onEnd || null;
  midiPl.onPedal = opts.onPedal || null;
  midiPl.stats = { peakVoices:0, droppedStale:0, burstCapped:0 };
  midiPl.tempo = (typeof opts.tempo === "number" && Number.isFinite(opts.tempo))
    ? Math.max(MIDI_TEMPO_MIN, Math.min(MIDI_TEMPO_MAX, opts.tempo))
    : 1.0;
  midiPl.offset = Math.max(0, opts.offset || 0);
  midiPl.playing = true;
  midiSeek(midiPl.offset);
  if(ac) midiPl.startAc = ac.currentTime;
  const MAX_PER_TICK = 24;
  const pump = () => {
    if(!midiPl.playing || !midiPl.parsed) return;
    const pos = midiPosSec(), ahead = pos + 0.10 * midiPl.tempo;
    const staleCut = pos - 0.18 * midiPl.tempo;
    const peds = midiPl.parsed.pedals || [];
    while(midiPl.pedalIdx < peds.length && peds[midiPl.pedalIdx].t <= ahead){
      const pd = peds[midiPl.pedalIdx++];
      const dt = Math.max(0, (pd.t - pos) / midiPl.tempo);
      if(pd.on) midiPl.pedalDownCh.add(pd.ch);
      else midiPl.pedalDownCh.delete(pd.ch);
      const nextOn = midiPl.pedalDownCh.size > 0;
      if(nextOn !== midiPl.pedalAuto){
        midiPl.pedalAuto = nextOn;
        midiApplyToneToBus();
        if(midiPl.patch <= 2 && (midiPl.tone?.damperRes || 0) > 0.1){
          midiDamperNoise(nextOn, ac ? ac.currentTime + dt : 0);
        }
        if(midiPl.onPedal) midiPl.onPedal(nextOn, pd.val, dt);
      }
    }
    const notes = midiPl.parsed.notes;
    const dedup = new Map();
    while(midiPl.nextIdx < notes.length && notes[midiPl.nextIdx].t <= ahead){
      const n = notes[midiPl.nextIdx++];
      if(n.t < staleCut){
        midiPl.stats.droppedStale++;
        continue;
      }
      const key = `${n.ch === 9 ? "d" : "m"}:${n.m}:${Math.round(n.t * 100)}`;
      const prev = dedup.get(key);
      if(!prev){
        dedup.set(key, n);
      } else {
        const useV = Math.max(prev.v || 0, n.v || 0);
        const useSd = Math.max(prev.sd || prev.d || 0, n.sd || n.d || 0);
        dedup.set(key, (n.sd || n.d || 0) >= (prev.sd || prev.d || 0) ? { ...n, v:useV, sd:useSd } : { ...prev, v:useV, sd:useSd });
      }
    }
    let batch = dedup.size ? [...dedup.values()] : [];
    if(batch.length > MAX_PER_TICK){
      midiPl.stats.burstCapped += batch.length - MAX_PER_TICK;
      batch.sort((a, b) => {
        const wa = (a.v || 0.7) + (a.m <= 45 || a.m >= 76 ? 0.35 : 0) - (a.ch === 9 ? 0.15 : 0);
        const wb = (b.v || 0.7) + (b.m <= 45 || b.m >= 76 ? 0.35 : 0) - (b.ch === 9 ? 0.15 : 0);
        return wb - wa;
      });
      batch = batch.slice(0, MAX_PER_TICK).sort((a, b) => a.t - b.t || a.m - b.m);
    }
    for(const n of batch){
      const dt = Math.max(0, (n.t - pos) / midiPl.tempo);
      const durSound = (n.sd || n.d) / midiPl.tempo;
      midiVoice(n.m, n.v, durSound, midiPl.patch, n.ch === 9, ac ? ac.currentTime + dt : 0);
      if(midiPl.onNote) midiPl.onNote(n, dt);
    }
    if(midiPl.nextIdx >= notes.length && pos >= (midiPl.parsed.dur || 0) + 0.35){
      const cb = midiPl.onEnd;
      midiStop();
      cb?.();
    }
  };
  midiPl.timer = setInterval(pump, 25);
  pump();
}

function midiResume(){
  if(!midiPl.parsed || midiPl.playing) return;
  midiStart(midiPl.parsed, {
    offset:midiPl.offset,
    onNote:midiPl.onNote,
    onEnd:midiPl.onEnd,
    onPedal:midiPl.onPedal,
    tempo:midiPl.tempo
  });
}

function midiCheckEgg(filename, parsed){
  const label = String(filename || "") + " " + String(parsed?.title || "");
  if(/\bthe\s*glow\b/i.test(label) && typeof glowSet === "function"){
    glowSet(true);
    if(typeof glowBurst === "function") glowBurst(1.0);
    if(typeof eggFound === "function") eggFound("STEP:glow");
    if(typeof flash === "function") flash("MIDI GLOW IGNITED: " + (parsed?.title || filename), true);
  }
  if(/hack|gibson|halcyon|voodoo/i.test(label) && typeof cyberOn === "function"){
    cyberOn();
    if(typeof eggFound === "function") eggFound("SRCH:hacktheplanet");
    if(typeof flash === "function") flash("MIDI INJECTION: GIBSON BUS ARMED", true);
  }
  if(/2600|phreak/i.test(label) && typeof phTone === "function"){
    phTone([2600], 0, 0.7, 0.03, "MIDI 2600 TRUNK");
    if(typeof eggFound === "function") eggFound("MIDI:2600");
  }
}

/* ================= In-Browser Audio-to-MIDI (AMT) Cover Generator ================= */
function midiTranscribePcm(samples, sampleRate, opts = {}){
  if(!samples || !samples.length || !(sampleRate > 0)) throw new Error("Empty audio buffer");
  const maxSec = clampNum(opts.maxSec, 5, 180, 90);
  const hopMs = clampNum(opts.hopMs, 20, 100, 40);
  const minDur = clampNum(opts.minDur, 0.04, 0.5, 0.08);
  const winLen = 2048;
  const totalSamples = Math.min(samples.length, Math.floor(maxSec * sampleRate));
  const hop = Math.max(256, Math.round(sampleRate * hopMs / 1000));
  const detect = typeof singYin === "function" ? singYin : null;
  if(!detect) throw new Error("Pitch detector unavailable");

  const frames = [];
  const win = new Float32Array(winLen);
  for(let start = 0; start + winLen <= totalSamples; start += hop){
    win.set(samples.subarray(start, start + winLen));
    const res = detect(win, sampleRate, 0.012, 65, 1100, 0.16);
    const m = res.hz && res.clarity >= 0.70
      ? Math.max(36, Math.min(96, Math.round(69 + 12 * Math.log2(res.hz / 440))))
      : 0;
    frames.push({ t:start / sampleRate, m, rms:res.rms || 0 });
  }

  /* 3-frame median pitch smoothing suppresses isolated octave/transient glitches */
  const smooth = frames.map((f, i) => {
    if(i === 0 || i === frames.length - 1 || !f.m) return f.m;
    const a = frames[i - 1].m, b = f.m, c = frames[i + 1].m;
    if(a > 0 && c > 0){
      const arr = [a, b, c].sort((x, y) => x - y);
      return arr[1];
    }
    return b;
  });

  const frameSec = hop / sampleRate;
  const notes = [];
  let curNote = 0, runStart = 0, rmsSum = 0, runFrames = 0;
  const flush = endSec => {
    if(!curNote || !runFrames) return;
    const durSec = endSec - runStart;
    if(durSec >= minDur && notes.length < 4000){
      const avgRms = rmsSum / runFrames;
      const v = Math.max(0.35, Math.min(0.95, avgRms * 3.8 + 0.35));
      notes.push({ m:curNote, beat:runStart * 2, dur:durSec * 2, v, ch:0 });
    }
  };

  for(let i = 0; i < frames.length; i++){
    const m = smooth[i], t = frames[i].t;
    if(m === curNote){
      rmsSum += frames[i].rms; runFrames++;
    } else {
      flush(t);
      curNote = m; runStart = t; rmsSum = frames[i].rms; runFrames = m ? 1 : 0;
    }
  }
  if(frames.length) flush(frames[frames.length - 1].t + frameSec);

  const title = midiCleanStr(opts.title || "Audio MIDI Cover", 60);
  const smf = midiBuildSmf({ bpm:120, ppq:480, title, notes });
  const parsed = midiParse(smf);
  return { smf, parsed, noteCount:notes.length };
}

function midiDownloadSmf(u8, filename = "dayamp-cover.mid"){
  if(!u8 || !u8.length) return;
  const base = String(filename || "dayamp-cover")
    .replace(/\.(mid|midi)$/i, "")
    .replace(/[^\w.-]+/g, "-")
    .replace(/^[.-]+|[.-]+$/g, "") || "dayamp-cover";
  const safe = base.slice(0, 80) + ".mid";
  const url = URL.createObjectURL(new Blob([u8], { type:"audio/midi" }));
  const a = Object.assign(document.createElement("a"), { href:url, download:safe });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

async function midiTranscribeFile(file){
  if(!file) throw new Error("No file selected");
  if(file.size > 30 * 1024 * 1024) throw new Error("Audio file is over 30 MB limit for AMT");
  initAudio();
  if(!ac || typeof ac.decodeAudioData !== "function") throw new Error("WebAudio decoder unavailable");
  const ab = await ac.decodeAudioData(await file.arrayBuffer());
  const len = ab.length, chs = ab.numberOfChannels || 1;
  const mono = new Float32Array(len);
  for(let c = 0; c < chs; c++){
    const chData = ab.getChannelData(c);
    for(let i = 0; i < len; i++) mono[i] += chData[i] / chs;
  }
  const baseName = file.name.replace(/\.[^.]+$/, "");
  const res = midiTranscribePcm(mono, ab.sampleRate, { title:baseName + " (AMT)" });
  return { ...res, filename:baseName + "-amt.mid" };
}

/* ================= Canonical Client-Side IndexedDB MIDI Library ================= */
const MIDI_LIB_INDEX_KEY = "midilib:index";
const MIDI_LIB_ITEM_PREFIX = "midilib:item:";
const MIDI_LIB_MAX_ITEMS = 64;
const MIDI_LIB_MAX_TOTAL_BYTES = 24 * 1024 * 1024;
const MIDI_LIB_NAME_MAX = 80;
const MIDI_LIB_ID_RE = /^[a-z0-9_-]{4,48}$/;
let midiLibQueue = Promise.resolve();

function midiLibWithLock(fn){
  const run = midiLibQueue.then(fn, fn);
  midiLibQueue = run.catch(() => {});
  return run;
}

function midiLibCleanName(name, fallback = "Untitled.mid"){
  const base = String(name ?? "").split(/[\\/]/).pop();
  const clean = midiCleanStr(base, MIDI_LIB_NAME_MAX);
  return clean || fallback;
}

function midiLibNormalizeBytes(input){
  if(input instanceof Uint8Array) return new Uint8Array(input);
  if(input instanceof ArrayBuffer) return new Uint8Array(input.slice(0));
  if(input && ArrayBuffer.isView(input) && input.buffer instanceof ArrayBuffer){
    return new Uint8Array(input.buffer.slice(input.byteOffset || 0, (input.byteOffset || 0) + (input.byteLength || 0)));
  }
  return null;
}

function midiLibSanitizeIndex(raw){
  if(!Array.isArray(raw)) return [];
  const out = [], seen = new Set();
  for(const it of raw){
    if(!it || typeof it !== "object" || Array.isArray(it)) continue;
    const id = typeof it.id === "string" ? it.id : "";
    if(!MIDI_LIB_ID_RE.test(id) || seen.has(id)) continue;
    const bytes = Number(it.bytes);
    if(!Number.isFinite(bytes) || bytes < 14 || bytes > MIDI_MAX_BYTES) continue;
    seen.add(id);
    out.push({
      id,
      name:midiLibCleanName(it.name, "Untitled.mid"),
      title:midiCleanStr(it.title || it.name || "MIDI Sequence", 80),
      bpm:Math.max(20, Math.min(300, Math.round(Number(it.bpm) || 120))),
      notes:Math.max(0, Math.min(MIDI_MAX_NOTES, Number(it.notes) | 0)),
      dur:Number.isFinite(Number(it.dur)) && Number(it.dur) >= 0 ? Number(it.dur) : 0,
      bytes:Math.round(bytes),
      addedAt:Number.isFinite(Number(it.addedAt)) ? Number(it.addedAt) : 0,
      tag:midiCleanStr(it.tag || "", 24),
      fav:!!it.fav
    });
    if(out.length >= MIDI_LIB_MAX_ITEMS) break;
  }
  return out;
}

let midiLibSeq = 0;
function midiLibNewId(seen){
  for(let i = 0; i < 65; i++){
    midiLibSeq = (midiLibSeq + 1) & 0xfffff;
    const rnd = (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function")
      ? Array.from(crypto.getRandomValues(new Uint8Array(6)), b => b.toString(36).padStart(2, "0")).join("").slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
    const id = ("ml_" + Date.now().toString(36) + midiLibSeq.toString(36) + "_" + rnd).replace(/[^a-z0-9_-]/g, "").slice(0, 32);
    if(MIDI_LIB_ID_RE.test(id) && (!seen || !seen.has(id))) return id;
  }
  throw new Error("Could not allocate MIDI library ID");
}

async function midiLibList(){
  if(typeof kvDb !== "function") return [];
  const raw = await kvDb("get", MIDI_LIB_INDEX_KEY);
  return midiLibSanitizeIndex(raw);
}

function midiBytesEqual(a, b){
  if(!a || !b || a.byteLength !== b.byteLength) return false;
  for(let i = 0; i < a.byteLength; i++) if(a[i] !== b[i]) return false;
  return true;
}

async function midiLibSave(inputBytes, opts = {}){
  if(typeof kvDb !== "function") throw new Error("Local MIDI storage unavailable");
  const hasFn = opts.filename !== undefined && opts.filename !== null;
  const hasNm = opts.name !== undefined && opts.name !== null;
  if(hasFn || (hasNm && opts.requireExt !== false)){
    const checkExt = hasFn ? String(opts.filename) : String(opts.name);
    if(!MIDI_EXT.test(checkExt)) throw new Error("Only .mid / .midi files are supported");
  }
  const bytes = midiLibNormalizeBytes(inputBytes);
  if(!bytes || bytes.byteLength < 14) throw new Error("Not a valid MIDI file");
  if(bytes.byteLength > MIDI_MAX_BYTES) throw new Error("MIDI file is over 2 MB limit");

  const parsed = midiParse(bytes);
  if(!parsed.notes || parsed.notes.length < 1) throw new Error("MIDI file contains no playable notes");

  const rawName = hasNm ? opts.name : (hasFn ? opts.filename : (parsed.title || "Untitled") + ".mid");
  const cleanName = midiLibCleanName(rawName, "Untitled.mid");
  const cleanTitle = midiCleanStr(parsed.title || cleanName.replace(/\.[^.]+$/, ""), 80);
  const cleanTag = midiCleanStr(opts.tag || "", 24);

  return midiLibWithLock(async () => {
    const idx = await midiLibList();
    if(opts.allowDuplicate !== true){
      for(const it of idx){
        if(it.name === cleanName && it.bytes === bytes.byteLength){
          const existingRaw = await kvDb("get", MIDI_LIB_ITEM_PREFIX + it.id).catch(() => null);
          const existingBytes = midiLibNormalizeBytes(existingRaw);
          if(midiBytesEqual(existingBytes, bytes)){
            if(cleanTag && !it.tag){
              const updated = { ...it, tag:cleanTag };
              const nextIdx = idx.map(x => x.id === it.id ? updated : x);
              const tagOk = await kvDb("put", MIDI_LIB_INDEX_KEY, nextIdx).catch(() => false);
              if(tagOk) return { entry:updated, parsed, bytes, deduplicated:true };
            }
            return { entry:it, parsed, bytes, deduplicated:true };
          }
        }
      }
    }
    if(idx.length >= MIDI_LIB_MAX_ITEMS) throw new Error(`MIDI library is full (${MIDI_LIB_MAX_ITEMS} files max)`);
    const usedBytes = idx.reduce((sum, it) => sum + (it.bytes || 0), 0);
    if(usedBytes + bytes.byteLength > MIDI_LIB_MAX_TOTAL_BYTES) throw new Error("MIDI library storage quota exceeded (24 MB max)");

    const seen = new Set(idx.map(it => it.id));
    const id = midiLibNewId(seen);
    const entry = {
      id,
      name:cleanName,
      title:cleanTitle || cleanName,
      bpm:Math.max(20, Math.min(300, Math.round(Number(parsed.bpm) || 120))),
      notes:parsed.notes.length,
      dur:parsed.dur || 0,
      bytes:bytes.byteLength,
      addedAt:Date.now(),
      tag:cleanTag,
      fav:!!opts.fav
    };

    const blobOk = await kvDb("put", MIDI_LIB_ITEM_PREFIX + id, bytes);
    if(!blobOk) throw new Error("Failed writing MIDI bytes to local storage");
    const nextIdx = [entry, ...idx];
    const idxOk = await kvDb("put", MIDI_LIB_INDEX_KEY, nextIdx);
    if(!idxOk){
      await kvDb("del", MIDI_LIB_ITEM_PREFIX + id).catch(() => {});
      throw new Error("Failed updating local MIDI library index");
    }
    return { entry, parsed, bytes, deduplicated:false };
  });
}

async function midiLibSaveFile(file, opts = {}){
  const fname = String(file?.name || "");
  const fsize = Number(file?.size || 0);
  if(!file || typeof file.arrayBuffer !== "function") throw new Error("No file selected");
  if(!MIDI_EXT.test(fname)) throw new Error("Only .mid / .midi files are supported");
  if(fsize > MIDI_MAX_BYTES) throw new Error("MIDI file is over 2 MB limit");
  const bytes = new Uint8Array(await file.arrayBuffer());
  return midiLibSave(bytes, { ...opts, filename:fname, name:opts.name !== undefined ? opts.name : fname });
}

async function midiLibLoad(id){
  if(typeof kvDb !== "function") throw new Error("Local MIDI storage unavailable");
  const sid = String(id || "");
  if(!MIDI_LIB_ID_RE.test(sid)) throw new Error("Invalid MIDI library ID");
  const raw = await kvDb("get", MIDI_LIB_ITEM_PREFIX + sid);
  const bytes = midiLibNormalizeBytes(raw);
  if(!bytes || bytes.byteLength < 14) throw new Error("Stored MIDI entry is missing or corrupt");
  const parsed = midiParse(bytes);
  const idx = await midiLibList();
  const entry = idx.find(it => it.id === sid) || null;
  return { entry, parsed, bytes };
}

async function midiLibRename(id, newName){
  if(typeof kvDb !== "function") throw new Error("Local MIDI storage unavailable");
  const sid = String(id || "");
  if(!MIDI_LIB_ID_RE.test(sid)) throw new Error("Invalid MIDI library ID");
  const clean = midiLibCleanName(newName, "");
  if(!clean) throw new Error("MIDI name cannot be empty");
  return midiLibWithLock(async () => {
    const idx = await midiLibList();
    const pos = idx.findIndex(it => it.id === sid);
    if(pos < 0) throw new Error("MIDI library item not found");
    const updated = { ...idx[pos], name:clean };
    const nextIdx = idx.slice();
    nextIdx[pos] = updated;
    const ok = await kvDb("put", MIDI_LIB_INDEX_KEY, nextIdx);
    if(!ok) throw new Error("Failed saving MIDI rename");
    return updated;
  });
}

async function midiLibDelete(id){
  if(typeof kvDb !== "function") throw new Error("Local MIDI storage unavailable");
  const sid = String(id || "");
  if(!MIDI_LIB_ID_RE.test(sid)) throw new Error("Invalid MIDI library ID");
  return midiLibWithLock(async () => {
    const idx = await midiLibList();
    const nextIdx = idx.filter(it => it.id !== sid);
    const ok = await kvDb("put", MIDI_LIB_INDEX_KEY, nextIdx);
    if(!ok) throw new Error("Failed updating MIDI library index");
    await kvDb("del", MIDI_LIB_ITEM_PREFIX + sid);
    return true;
  });
}

async function midiLibToggleFav(id){
  if(typeof kvDb !== "function") throw new Error("Local MIDI storage unavailable");
  const sid = String(id || "");
  if(!MIDI_LIB_ID_RE.test(sid)) throw new Error("Invalid MIDI library ID");
  return midiLibWithLock(async () => {
    const idx = await midiLibList();
    const pos = idx.findIndex(it => it.id === sid);
    if(pos < 0) throw new Error("MIDI library item not found");
    const updated = { ...idx[pos], fav:!idx[pos].fav };
    const nextIdx = idx.slice();
    nextIdx[pos] = updated;
    const ok = await kvDb("put", MIDI_LIB_INDEX_KEY, nextIdx);
    if(!ok) throw new Error("Failed updating MIDI favorite");
    return updated;
  });
}

async function midiLibSaveBatch(files, opts = {}){
  const list = Array.from(files || []);
  const saved = [], failed = [], skipped = [];
  const skipDupes = opts.skipDupes !== false;
  const known = new Set();
  if(skipDupes){
    const cur = await midiLibList().catch(() => []);
    for(const it of cur) known.add(`${it.name}:${it.bytes}`);
  }
  for(const f of list){
    const rawName = String(f?.name || f?.webkitRelativePath || "");
    const baseName = midiLibCleanName(rawName, "Untitled.mid");
    if(!MIDI_EXT.test(baseName)){
      skipped.push({ name:baseName, reason:"Not .mid/.midi" });
      continue;
    }
    const sz = Number(f?.size || 0);
    if(skipDupes && sz >= 14 && known.has(`${baseName}:${sz}`)){
      skipped.push({ name:baseName, reason:"Already in library" });
      continue;
    }
    try{
      const res = await midiLibSaveFile(f, {
        filename:baseName,
        name:baseName,
        tag:opts.tag || "",
        fav:!!opts.fav,
        allowDuplicate:!skipDupes
      });
      if(skipDupes && res.deduplicated){
        skipped.push({ name:res.entry.name, reason:"Already in library" });
        known.add(`${res.entry.name}:${res.entry.bytes}`);
      }else{
        saved.push(res);
        if(skipDupes) known.add(`${res.entry.name}:${res.entry.bytes}`);
      }
    }catch(e){
      failed.push({ name:baseName, error:e?.message || "Invalid MIDI" });
    }
  }
  return { saved, failed, skipped };
}

async function midiLibExport(id){
  const loaded = await midiLibLoad(id);
  const fname = loaded.entry?.name || loaded.parsed?.title || "dayamp-midi.mid";
  midiDownloadSmf(loaded.bytes, fname);
  return loaded;
}
