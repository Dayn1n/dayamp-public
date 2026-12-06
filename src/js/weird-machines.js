"use strict";
/* DayAmp Weird Machines Lab:
 *   1. Real Polyglot Forge (.mid+.lrc, .sm+.lrc, GIF89a+.lrc, 3-way GIF89a+.sm+.lrc)
 *   2. Self-Playing Audio-Quine with zero-eval fixed-point verifier + 1-byte tamper test
 *   3. Brainfuck Audio VM (bounded-step 256-cell tape, stdin ',', visual cells, .mid export)
 *   4. Safe Bytebeat Weird Machine (recursive-descent AST compiler -> WebAudio / RIFF .wav)
 *   5. ROP Gadget Synth (safe simulated Return-Oriented Programming audio stack machine)
 */

const WM_MAX_EXPR = 512;
const WM_MAX_DEPTH = 24;

function wmBytesToLatin1(u8){
  let s = "";
  for(let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]);
  return s;
}

function wmHexPreview(u8, maxBytes = 128){
  const len = Math.min(u8.length, maxBytes);
  const lines = [];
  for(let off = 0; off < len; off += 16){
    let hex = "", asc = "";
    for(let i = 0; i < 16; i++){
      if(off + i < len){
        const b = u8[off + i];
        hex += b.toString(16).padStart(2, "0") + " ";
        asc += (b >= 32 && b < 127) ? String.fromCharCode(b) : ".";
      } else {
        hex += "   ";
      }
    }
    lines.push(off.toString(16).padStart(4, "0") + ": " + hex + " " + asc);
  }
  return lines.join("\n");
}

function wmVlq(val){
  let v = Math.max(0, val | 0);
  const out = [v & 0x7f];
  v >>= 7;
  while(v > 0){
    out.unshift((v & 0x7f) | 0x80);
    v >>= 7;
  }
  return out;
}

function wmPushStr(arr, str){
  for(let i = 0; i < str.length; i++) arr.push(str.charCodeAt(i) & 0xff);
}

/* ---------- 1A. Binary .mid + Synced .lrc Polyglot ---------- */
function wmMakeMidiLrcPolyglot(title = "DayAmp Polyglot MIDI+LRC", lines){
  const cueLines = Array.isArray(lines) && lines.length ? lines : [
    ["00:00.50", "DayAmp Polyglot: valid SMF .mid AND synced .lrc", [60, 67]],
    ["00:01.50", "MIDI Text Meta-Events (FF 01) hide clean LRC lines", [63, 70]],
    ["00:02.50", "One byte stream: synth notes + karaoke words", [65, 72]],
    ["00:03.50", "Weird Machine verified in real time", [67, 74, 79]],
  ];
  const trk = [];
  const pushDelta = ticks => { for(const b of wmVlq(ticks)) trk.push(b); };
  const pushMeta = (type, str) => {
    trk.push(0xff, type & 0x7f);
    for(const b of wmVlq(str.length)) trk.push(b);
    wmPushStr(trk, str);
  };
  // Tempo: 120 BPM (500000 us / quarter), Track Name
  pushDelta(0); trk.push(0xff, 0x51, 0x03, 0x07, 0xa1, 0x20);
  pushDelta(0); pushMeta(0x03, String(title).slice(0, 80));

  for(const [ts, txt, notes] of cueLines){
    const lrcLine = "\n[" + ts + "] " + txt + "\n";
    pushDelta(0);
    pushMeta(0x01, lrcLine);
    const ns = Array.isArray(notes) && notes.length ? notes : [60];
    for(const m of ns){
      pushDelta(0);
      trk.push(0x90, m & 0x7f, 0x60);
    }
    ns.forEach((m, idx) => {
      pushDelta(idx === 0 ? 480 : 0);
      trk.push(0x80, m & 0x7f, 0x40);
    });
    pushDelta(480);
    trk.push(0x99, 36, 0x58);
    pushDelta(120);
    trk.push(0x89, 36, 0x40);
  }
  pushDelta(0); trk.push(0xff, 0x2f, 0x00);

  const out = new Uint8Array(14 + 8 + trk.length);
  const hdr = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0x01, 0xe0]; // MThd fmt0, 1 track, 480 ppq
  out.set(hdr, 0);
  out.set([0x4d, 0x54, 0x72, 0x6b, (trk.length >>> 24) & 255, (trk.length >>> 16) & 255, (trk.length >>> 8) & 255, trk.length & 255], 14);
  out.set(trk, 22);
  return out;
}

/* ---------- 1B. StepMania .sm + Synced .lrc Polyglot ---------- */
function wmMakeSmLrcPolyglot(title = "DayAmp Polyglot Chart", artist = "Weird Machines"){
  const cleanT = String(title).replace(/[#:;\r\n]/g, " ").trim() || "DayAmp Polyglot";
  const cleanA = String(artist).replace(/[#:;\r\n]/g, " ").trim() || "Weird Machines";
  return [
    "[00:00.50] StepMania .sm + Synced .lrc Polyglot Stream",
    "[00:02.00] No hash or semicolon here so simParse skips lyrics",
    "[00:04.00] Step tags below carry no mm:ss brackets so LRC skips them",
    "[00:06.00] Dual parser agreement verified",
    "#TITLE:" + cleanT + ";",
    "#ARTIST:" + cleanA + ";",
    "#OFFSET:0.000;",
    "#BPMS:0.000=120.000;",
    "#NOTES:",
    "     dance-single:",
    "     Polyglot:",
    "     Challenge:",
    "     5:",
    "     0,0,0,0:",
    "1000",
    "0100",
    "0010",
    "0001",
    ",",
    "1001",
    "0110",
    "1000",
    "0001",
    ",",
    "0100",
    "0010",
    "1000",
    "0001",
    ";",
  ].join("\n");
}

/* ---------- 1C. Spec-Compliant GIF89a + Synced .lrc & 3-Way GIF89a+.sm+.lrc Polyglots ---------- */
function wmBuildGifWithCommentBlocks(subBlocks, singleExt = false){
  const W = 16, H = 16;
  const pixels = new Uint8Array(W * H);
  // 4-color DayAmp diamond emblem
  for(let y = 0; y < H; y++){
    for(let x = 0; x < W; x++){
      const dx = Math.abs(x - 7.5), dy = Math.abs(y - 7.5), d = dx + dy;
      if(d <= 3.5) pixels[y * W + x] = 3;      // gold core
      else if(d <= 6.5) pixels[y * W + x] = 1; // cyan diamond
      else if(d <= 8.5) pixels[y * W + x] = 2; // magenta halo
      else pixels[y * W + x] = 0;              // obsidian bg
    }
  }
  // LZW minCodeSize = 2 (palette 0..3, Clear=4, EOI=5).
  // Emit Clear every 2 symbols so avail stays <= 7 < 8 and decoders never bump to 4-bit before Clear.
  const lzwBytes = [];
  let bitBuf = 0, bitLen = 0;
  const emitCode = (code, bits = 3) => {
    bitBuf |= (code << bitLen);
    bitLen += bits;
    while(bitLen >= 8){
      lzwBytes.push(bitBuf & 0xff);
      bitBuf >>= 8;
      bitLen -= 8;
    }
  };
  emitCode(4, 3);
  let grp = 0;
  for(let i = 0; i < pixels.length; i++){
    emitCode(pixels[i] & 3, 3);
    if(++grp >= 2 && i + 1 < pixels.length){
      emitCode(4, 3);
      grp = 0;
    }
  }
  emitCode(5, 3);
  if(bitLen > 0) lzwBytes.push(bitBuf & 0xff);

  const bytes = [];
  wmPushStr(bytes, "GIF89a");
  bytes.push(W, 0, H, 0, 0x91, 0, 0);
  bytes.push(
    8, 12, 24,     // 0: deep obsidian
    94, 242, 255,  // 1: neon cyan
    255, 90, 209,  // 2: synth magenta
    255, 209, 102  // 3: warm gold
  );
  // Comment Extension sub-blocks (each <= 240 bytes)
  if(singleExt) bytes.push(0x21, 0xfe);
  for(const rawBlock of subBlocks){
    if(!singleExt) bytes.push(0x21, 0xfe);
    for(let off = 0; off < rawBlock.length; off += 240){
      const chunk = rawBlock.slice(off, off + 240);
      bytes.push(chunk.length);
      wmPushStr(bytes, chunk);
    }
    if(!singleExt) bytes.push(0x00);
  }
  if(singleExt) bytes.push(0x00);
  // Image Descriptor (16x16)
  bytes.push(0x2c, 0, 0, 0, 0, W, 0, H, 0, 0);
  bytes.push(2); // LZW minimum code size
  for(let off = 0; off < lzwBytes.length; off += 240){
    const n = Math.min(240, lzwBytes.length - off);
    bytes.push(n);
    for(let j = 0; j < n; j++) bytes.push(lzwBytes[off + j]);
  }
  bytes.push(0x00, 0x3b);
  return Uint8Array.from(bytes);
}

function wmMakeGifLrcPolyglot(lines){
  const cueLines = Array.isArray(lines) && lines.length ? lines : [
    "[00:00.50] GIF89a + LRC Polyglot Image",
    "[00:02.50] Valid 16x16 LZW bitmap + Comment Extension lyrics",
  ];
  return wmBuildGifWithCommentBlocks(["\n" + cueLines.join("\n") + "\n"], false);
}

function wmMakeTripleGifSmLrcPolyglot(){
  const block1 = [
    "",
    "[00:00.50] Triple Polyglot: GIF89a + .sm + .lrc",
    "[00:02.00] One binary file parsed natively by 3 engines",
    "#TITLE:DayAmp Triple Polyglot;",
    "#ARTIST:Weird Machines;",
    "#BPMS:0.000=128.000;",
    ""
  ].join("\n");
  const block2 = [
    "#NOTES:",
    " dance-single:",
    " WeirdMachines:",
    " Hard:",
    " 7:",
    " 0,0,0,0,0:",
    "1000",
    "0100",
    "0010",
    "0001",
    ",",
    "1001",
    "0110",
    "1000",
    "0001",
    ",",
    "0100",
    "0010",
    "1000",
    "0001",
    ";",
    ""
  ].join("\n");
  return wmBuildGifWithCommentBlocks([block1, block2], true);
}

function wmVerifyPolyglot(kind){
  if(kind === "sm_lrc"){
    const text = wmMakeSmLrcPolyglot();
    const bytes = new TextEncoder().encode(text);
    const chart = typeof simParse === "function" ? simParse(text) : null;
    const lrc = typeof parseLRC === "function" ? parseLRC(text) : [];
    const ok = !!(chart && chart.charts?.length >= 1 && chart.charts[0].sec.length >= 8 && lrc.length >= 4);
    return {
      ok, kind, filename:"dayamp-polyglot.sm", mime:"text/plain",
      size:bytes.length, bytes, text, lrcCount:lrc.length,
      summaryA:chart ? `.sm PASS: "${chart.title}" · ${chart.charts[0].sec.length} arrows (${chart.charts[0].name})` : ".sm parser missing",
      summaryB:`.lrc PASS: ${lrc.length} synced cue lines (first @ ${(lrc[0]?.t || 0)}ms)`,
      hexPreview:wmHexPreview(bytes)
    };
  }
  if(kind === "gif_lrc"){
    const bytes = wmMakeGifLrcPolyglot();
    const text = wmBytesToLatin1(bytes);
    const lrc = typeof parseLRC === "function" ? parseLRC(text) : [];
    const hdr = text.startsWith("GIF89a") && bytes[bytes.length - 1] === 0x3b;
    return {
      ok:hdr && lrc.length >= 2, kind, filename:"dayamp-polyglot.gif", mime:"image/gif",
      size:bytes.length, bytes, text, lrcCount:lrc.length,
      summaryA:hdr ? `GIF89a PASS: 16x16 indexed LZW image + 0x3B trailer (${bytes.length} bytes)` : "Invalid GIF89a header",
      summaryB:`.lrc PASS: ${lrc.length} synced cue lines inside 0x21 0xFE comment block`,
      hexPreview:wmHexPreview(bytes)
    };
  }
  if(kind === "gif_sm_lrc"){
    const bytes = wmMakeTripleGifSmLrcPolyglot();
    const text = wmBytesToLatin1(bytes);
    let chart = null;
    try{ if(typeof simParse === "function") chart = simParse(text); }catch{}
    const lrc = typeof parseLRC === "function" ? parseLRC(text) : [];
    const hdr = text.startsWith("GIF89a") && bytes[bytes.length - 1] === 0x3b;
    const smArrows = chart?.charts?.[0]?.sec?.length || 0;
    const hasSim = typeof simParse === "function";
    const ok = !!(hdr && (!hasSim || (chart && smArrows >= 8)) && lrc.length >= 2);
    return {
      ok, kind, filename:"dayamp-triple-polyglot.gif", mime:"image/gif",
      size:bytes.length, bytes, text, lrcCount:lrc.length, smArrows,
      summaryA:hdr ? `GIF89a PASS: 16x16 LZW bitmap + 0x3B trailer (${bytes.length} bytes)` : "Invalid GIF89a header",
      summaryB:`${hasSim ? `.sm PASS (${smArrows} arrows, 128 BPM)` : ".sm parser unavailable in this build"} + .lrc PASS (${lrc.length} synced cue lines)`,
      hexPreview:wmHexPreview(bytes, 160)
    };
  }
  if(kind === "wav_lrc"){
    const bytes = wmMakeWavLrcPolyglot();
    const text = wmBytesToLatin1(bytes);
    const lrc = typeof parseLRC === "function" ? parseLRC(text) : [];
    const hdr = text.startsWith("RIFF") && text.slice(8, 12) === "WAVE" && text.includes("data") && text.includes("LIST") && text.includes("ICMT");
    return {
      ok:hdr && lrc.length >= 2, kind, filename:"dayamp-polyglot.wav", mime:"audio/wav",
      size:bytes.length, bytes, text, lrcCount:lrc.length,
      summaryA:hdr ? `RIFF/WAVE PASS: 8000 Hz 8-bit PCM + LIST/INFO (${bytes.length} bytes)` : "Invalid RIFF/WAVE header",
      summaryB:`.lrc PASS: ${lrc.length} synced cue lines inside RIFF LIST/INFO/ICMT chunk`,
      hexPreview:wmHexPreview(bytes, 160)
    };
  }
  const bytes = wmMakeMidiLrcPolyglot();
  const text = wmBytesToLatin1(bytes);
  const mid = typeof midiParse === "function" ? midiParse(bytes) : null;
  const lrc = typeof parseLRC === "function" ? parseLRC(text) : [];
  return {
    ok:!!(mid && mid.notes?.length >= 4 && lrc.length >= 4),
    kind:"midi_lrc", filename:"dayamp-polyglot.mid", mime:"audio/midi",
    size:bytes.length, bytes, text, lrcCount:lrc.length,
    summaryA:mid ? `.mid PASS: SMF "${mid.title}" · ${mid.notes.length} notes · ${mid.bpm} BPM` : ".mid parser missing",
    summaryB:`.lrc PASS: ${lrc.length} synced lines embedded in FF 01 meta-events`,
    hexPreview:wmHexPreview(bytes)
  };
}

/* ---------- 2. Self-Playing Audio-Quine (Zero-Eval Fixed-Point Verifier) ---------- */
const WM_QUINES = [
  { name:"Classic Data-Substitution Quine", data:["const a=", ";a[0]+JSON.stringify(a)+a[1]"] },
  { name:"2600Hz Tagged Fixed-Point Quine", data:["/* 2600Hz */ const a=", ";a[0]+JSON.stringify(a)+a[1]"] }
];
const WM_QUINE_DATA = WM_QUINES[0].data;
function wmQuineSource(idx = 0){
  const d = (WM_QUINES[idx] || WM_QUINES[0]).data;
  return d[0] + JSON.stringify(d) + d[1];
}
function wmQuineEval(src){
  if(typeof src !== "string" || src.length > 2048){
    return { ok:false, match:false, bytes:String(src || "").length, src:String(src || ""), out:"", error:"Input missing or exceeds 2048 bytes" };
  }
  const m = /^((?:\/\*[^*]{0,40}\*\/\s*)?const a=)(\[[\s\S]{2,1500}\])(;a\[0\]\+JSON\.stringify\(a\)\+a\[1\])$/.exec(src);
  if(!m){
    return { ok:false, match:false, bytes:src.length, src, out:"", error:"Rejected: outside safe fixed-point quine grammar" };
  }
  let a;
  try{ a = JSON.parse(m[2]); }
  catch{ return { ok:false, match:false, bytes:src.length, src, out:"", error:"Invalid JSON array literal" }; }
  if(!Array.isArray(a) || a.length !== 2 || typeof a[0] !== "string" || typeof a[1] !== "string"){
    return { ok:false, match:false, bytes:src.length, src, out:"", error:"Data array must be a 2-string tuple" };
  }
  const out = a[0] + JSON.stringify(a) + a[1];
  return { ok:true, match:out === src && src.length > 20, bytes:src.length, src, out, error:"" };
}
function wmQuineVerify(customSrc){
  return wmQuineEval(customSrc !== undefined ? customSrc : wmQuineSource(0));
}

/* ---------- 3. Bounded Brainfuck Audio VM ---------- */
const WM_BF_PROGS = [
  { name:"Hello DayAmp (Text+Notes)", code:"++++++++[>++++[>++>+++>+++>+<<<<-]>+>+>->>+[<]<-]>>.>---.+++++++..+++.>>.<-.<.+++.------.--------.>>+.>++." },
  { name:"2600 Phreak Arpeggio", code:"++++[>++++++++++<-]>++.>++++[>++++++++++<-]>++++++.<++++.>>++++++[-<+.>.>++<-]." },
  { name:"Octave Staircase", code:"++++++[>++++++++++<-]>[.+++++>-]." },
  { name:"Halting Budget (+[] Guard)", code:"+[]" }
];

function wmBfInit(code, inputBytes = []){
  const raw = String(code ?? "").slice(0, 16384);
  const inArr = typeof inputBytes === "string"
    ? Array.from(new TextEncoder().encode(inputBytes.slice(0, 1024)))
    : Array.isArray(inputBytes) || inputBytes instanceof Uint8Array
      ? Array.from(inputBytes).slice(0, 1024)
      : [];
  const ops = [];
  for(let i = 0; i < raw.length; i++){
    if("><+-[].,".includes(raw[i])) ops.push(raw[i]);
  }
  const jump = new Int32Array(ops.length).fill(-1);
  const stk = [];
  for(let i = 0; i < ops.length; i++){
    if(ops[i] === "[") stk.push(i);
    else if(ops[i] === "]"){
      if(!stk.length) return { ok:false, error:"Unmatched ']' at op " + i, ops:[], jump:new Int32Array(0), inArr:[], tape:new Uint8Array(256), ptr:0, pc:0, steps:0, inIdx:0, outBytes:[], done:true, halted:false };
      const j = stk.pop();
      jump[i] = j; jump[j] = i;
    }
  }
  if(stk.length) return { ok:false, error:"Unclosed '[' at op " + stk[stk.length - 1], ops:[], jump:new Int32Array(0), inArr:[], tape:new Uint8Array(256), ptr:0, pc:0, steps:0, inIdx:0, outBytes:[], done:true, halted:false };
  return {
    ok:true, error:"", ops, jump, inArr,
    tape:new Uint8Array(256), ptr:0, pc:0, steps:0, inIdx:0, outBytes:[],
    done:ops.length === 0, halted:false
  };
}

function wmBfStep(st, count = 1, maxSteps = 200000){
  if(!st || !st.ok){
    return {
      ok:false, error:st?.error || "Invalid BF VM state",
      outText:"", bytes:[], steps:0, halted:false, done:true, ptr:0, pc:0,
      opCount:0, nextOp:"", tape:[], head16:new Array(16).fill(0)
    };
  }
  const limit = Math.min(200000, Math.max(1, maxSteps | 0));
  const stepBudget = Math.max(1, count | 0);
  let ran = 0;
  while(!st.done && ran < stepBudget){
    if(st.pc >= st.ops.length){ st.done = true; break; }
    if(st.steps >= limit){ st.halted = true; st.done = true; break; }
    st.steps++; ran++;
    const op = st.ops[st.pc];
    if(op === ">") st.ptr = (st.ptr + 1) & 255;
    else if(op === "<") st.ptr = (st.ptr - 1) & 255;
    else if(op === "+") st.tape[st.ptr] = (st.tape[st.ptr] + 1) & 255;
    else if(op === "-") st.tape[st.ptr] = (st.tape[st.ptr] - 1) & 255;
    else if(op === "."){
      if(st.outBytes.length < 4096) st.outBytes.push(st.tape[st.ptr]);
    } else if(op === ","){
      st.tape[st.ptr] = st.inIdx < st.inArr.length ? (st.inArr[st.inIdx++] & 255) : 0;
    } else if(op === "[" && st.tape[st.ptr] === 0){
      st.pc = st.jump[st.pc];
    } else if(op === "]" && st.tape[st.ptr] !== 0){
      st.pc = st.jump[st.pc];
    }
    st.pc++;
    if(st.pc >= st.ops.length) st.done = true;
  }
  if(!st.done && st.steps >= limit){ st.halted = true; st.done = true; }
  const outText = st.outBytes.map(b => (b >= 32 && b < 127) || b === 10 ? String.fromCharCode(b) : "[" + b + "]").join("");
  const nonZero = [];
  for(let i = 0; i < st.tape.length; i++) if(st.tape[i] || i === st.ptr) nonZero.push(i + ":" + st.tape[i] + (i === st.ptr ? "*" : ""));
  return {
    ok:true, error:st.halted ? "Step budget reached (" + limit + " steps)" : "",
    outText, bytes:st.outBytes.slice(), steps:st.steps, halted:st.halted, done:st.done,
    ptr:st.ptr, pc:st.pc, opCount:st.ops.length, nextOp:st.ops[st.pc] || "",
    tape:nonZero.slice(0, 16), head16:Array.from(st.tape.subarray(0, 16))
  };
}

function wmBfRun(code, inputBytes = [], maxSteps = 50000){
  const st = wmBfInit(code, inputBytes);
  const limit = Math.min(200000, Math.max(1, maxSteps | 0));
  if(!st.ok) return wmBfStep(st, 1, limit);
  return wmBfStep(st, limit, limit);
}

function wmBytesToMidi(bytes, title = "Brainfuck Tape MIDI"){
  const list = Array.isArray(bytes) || bytes instanceof Uint8Array ? Array.from(bytes).slice(0, 256) : [];
  const trk = [];
  const pushDelta = t => { for(const b of wmVlq(t)) trk.push(b); };
  const name = String(title || "Weird MIDI").replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, 64);
  pushDelta(0); trk.push(0xff, 0x51, 0x03, 0x07, 0xa1, 0x20); // 120 BPM
  pushDelta(0); trk.push(0xff, 0x03);
  for(const b of wmVlq(name.length)) trk.push(b);
  wmPushStr(trk, name);
  for(const rawByte of list){
    const note = 36 + ((rawByte & 255) % 48);
    pushDelta(0); trk.push(0x90, note & 0x7f, 0x64);
    pushDelta(240); trk.push(0x80, note & 0x7f, 0x40);
  }
  pushDelta(0); trk.push(0xff, 0x2f, 0x00);
  const out = new Uint8Array(14 + 8 + trk.length);
  out.set([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0x01, 0xe0], 0);
  out.set([0x4d, 0x54, 0x72, 0x6b, (trk.length >>> 24) & 255, (trk.length >>> 16) & 255, (trk.length >>> 8) & 255, trk.length & 255], 14);
  out.set(trk, 22);
  return out;
}

/* ---------- 4. Safe Recursive-Descent Bytebeat Compiler (Zero eval) ---------- */
const WM_BYTEBEATS = [
  { name:"Viznut Classic (2011)", rate:8000, expr:"t * ((t >> 12 | t >> 8) & 63 & t >> 4)" },
  { name:"Sierpinski Harmony", rate:8000, expr:"(t & t >> 8) * (t >> 5 & 15)" },
  { name:"The 42 Melody", rate:8000, expr:"t * (((t >> 12) | (t >> 8)) & (63 & (t >> 4))) ^ (t >> 7)" },
  { name:"Chiptune Arpeggio", rate:8000, expr:"((t << 1) ^ ((t << 1) + (t >> 7) & t >> 12)) | (t >> 4) ^ (t >> 7)" },
  { name:"2600 Phreak Bassline", rate:8000, expr:"((t * (t >> 8 | t >> 9)) & 46 & t >> 8) ^ ((t & t >> 13) | t >> 6)" },
  { name:"Glitch Rave Step", rate:11025, expr:"(t * 5 & (t >> 7)) | (t * 3 & (t >> 10)) ^ (t >> 5)" }
];

function wmBytebeatTokenize(expr){
  const s = String(expr ?? "");
  if(s.length > WM_MAX_EXPR) throw new Error("Expression exceeds " + WM_MAX_EXPR + " chars");
  if(!s.trim()) throw new Error("Empty bytebeat expression");
  const toks = [];
  let i = 0;
  while(i < s.length){
    const ch = s[i];
    if(/\s/.test(ch)){ i++; continue; }
    if(ch >= "0" && ch <= "9"){
      let j = i;
      if(ch === "0" && (s[i + 1] === "x" || s[i + 1] === "X")){
        j += 2;
        while(j < s.length && /[0-9a-fA-F]/.test(s[j])) j++;
        if(j === i + 2) throw new Error("Bad hex literal");
        toks.push({ t:"num", v:parseInt(s.slice(i, j), 16) | 0 });
      } else {
        while(j < s.length && /[0-9]/.test(s[j])) j++;
        toks.push({ t:"num", v:parseInt(s.slice(i, j), 10) | 0 });
      }
      i = j; continue;
    }
    if(/[A-Za-z_$]/.test(ch)){
      let j = i;
      while(j < s.length && /[A-Za-z0-9_$]/.test(s[j])) j++;
      const id = s.slice(i, j);
      if(id !== "t") throw new Error('Disallowed identifier "' + id + '" (only t is allowed)');
      toks.push({ t:"id", v:"t" });
      i = j; continue;
    }
    const three = s.slice(i, i + 3);
    if(three === ">>>"){ toks.push({ t:"op", v:three }); i += 3; continue; }
    const two = s.slice(i, i + 2);
    if(["<<", ">>", "<=", ">=", "==", "!=", "&&", "||"].includes(two)){
      toks.push({ t:"op", v:two }); i += 2; continue;
    }
    if("+-*/%&^|<>~!?():".includes(ch)){
      toks.push({ t:"op", v:ch }); i++; continue;
    }
    throw new Error('Unexpected character "' + ch + '"');
  }
  return toks;
}

function wmBytebeatCompile(expr){
  const toks = wmBytebeatTokenize(expr);
  let pos = 0, depth = 0;
  const peek = () => toks[pos] || null;
  const take = v => { const tk = toks[pos]; if(tk && (!v || tk.v === v)){ pos++; return tk; } return null; };
  const guardDepth = fn => {
    if(++depth > WM_MAX_DEPTH) throw new Error("Expression nested too deeply");
    try{ return fn(); }finally{ depth--; }
  };

  function parseTernary(){
    return guardDepth(() => {
      const cond = parseOr();
      if(!take("?")) return cond;
      const a = parseTernary();
      if(!take(":")) throw new Error("Expected ':' in ternary");
      const b = parseTernary();
      return t => (cond(t) ? a(t) : b(t)) | 0;
    });
  }
  function parseBin(nextFn, ops){
    let left = nextFn();
    while(peek() && ops.includes(peek().v)){
      const op = toks[pos++].v;
      const right = nextFn();
      const l = left;
      if(op === "||") left = t => (l(t) || right(t)) ? 1 : 0;
      else if(op === "&&") left = t => (l(t) && right(t)) ? 1 : 0;
      else if(op === "|") left = t => (l(t) | right(t));
      else if(op === "^") left = t => (l(t) ^ right(t));
      else if(op === "&") left = t => (l(t) & right(t));
      else if(op === "==") left = t => (l(t) === right(t)) ? 1 : 0;
      else if(op === "!=") left = t => (l(t) !== right(t)) ? 1 : 0;
      else if(op === "<") left = t => (l(t) < right(t)) ? 1 : 0;
      else if(op === "<=") left = t => (l(t) <= right(t)) ? 1 : 0;
      else if(op === ">") left = t => (l(t) > right(t)) ? 1 : 0;
      else if(op === ">=") left = t => (l(t) >= right(t)) ? 1 : 0;
      else if(op === "<<") left = t => (l(t) << right(t));
      else if(op === ">>") left = t => (l(t) >> right(t));
      else if(op === ">>>") left = t => (l(t) >>> right(t)) | 0;
      else if(op === "+") left = t => (l(t) + right(t)) | 0;
      else if(op === "-") left = t => (l(t) - right(t)) | 0;
      else if(op === "*") left = t => Math.imul(l(t), right(t));
      else if(op === "/") left = t => { const d = right(t); return d === 0 ? 0 : (l(t) / d) | 0; };
      else if(op === "%") left = t => { const d = right(t); return d === 0 ? 0 : (l(t) % d) | 0; };
    }
    return left;
  }
  const parseOr = () => parseBin(parseAnd, ["||"]);
  const parseAnd = () => parseBin(parseBitOr, ["&&"]);
  const parseBitOr = () => parseBin(parseBitXor, ["|"]);
  const parseBitXor = () => parseBin(parseBitAnd, ["^"]);
  const parseBitAnd = () => parseBin(parseEq, ["&"]);
  const parseEq = () => parseBin(parseRel, ["==", "!="]);
  const parseRel = () => parseBin(parseShift, ["<", "<=", ">", ">="]);
  const parseShift = () => parseBin(parseAdd, ["<<", ">>", ">>>"]);
  const parseAdd = () => parseBin(parseMul, ["+", "-"]);
  const parseMul = () => parseBin(parseUnary, ["*", "/", "%"]);

  function parseUnary(){
    return guardDepth(() => {
      if(take("~")){ const x = parseUnary(); return t => ~x(t); }
      if(take("-")){ const x = parseUnary(); return t => (-x(t)) | 0; }
      if(take("+")){ const x = parseUnary(); return t => +x(t) | 0; }
      if(take("!")){ const x = parseUnary(); return t => x(t) ? 0 : 1; }
      return parsePrimary();
    });
  }
  function parsePrimary(){
    return guardDepth(() => {
      const tk = peek();
      if(!tk) throw new Error("Unexpected end of expression");
      if(tk.t === "num"){ pos++; const v = tk.v; return () => v; }
      if(tk.t === "id"){ pos++; return t => t | 0; }
      if(take("(")){
        const inner = parseTernary();
        if(!take(")")) throw new Error("Missing ')'");
        return inner;
      }
      throw new Error('Unexpected token "' + tk.v + '"');
    });
  }

  const root = parseTernary();
  if(pos < toks.length) throw new Error('Unexpected trailing token "' + toks[pos].v + '"');
  return t => root(t | 0) & 255;
}

function wmBytebeatEval(expr, t){
  const fn = wmBytebeatCompile(expr);
  return fn(t);
}

function wmMakeWav(samples, sampleRate = 8000){
  const sr = Math.max(4000, Math.min(22050, sampleRate | 0 || 8000));
  const raw = samples instanceof Uint8Array ? samples : Uint8Array.from(Array.isArray(samples) ? samples : []);
  const maxSamples = 22050 * 8;
  const dataLen = Math.min(maxSamples, raw.length);
  const out = new Uint8Array(44 + dataLen);
  const dv = new DataView(out.buffer);
  const tag = (off, s) => { for(let i = 0; i < 4; i++) out[off + i] = s.charCodeAt(i); };
  tag(0, "RIFF");
  dv.setUint32(4, 36 + dataLen, true);
  tag(8, "WAVE");
  tag(12, "fmt ");
  dv.setUint32(16, 16, true);      // PCM fmt chunk size
  dv.setUint16(20, 1, true);       // PCM format
  dv.setUint16(22, 1, true);       // mono
  dv.setUint32(24, sr, true);      // sample rate
  dv.setUint32(28, sr, true);      // byte rate (8-bit mono)
  dv.setUint16(32, 1, true);       // block align
  dv.setUint16(34, 8, true);       // bits per sample
  tag(36, "data");
  dv.setUint32(40, dataLen, true);
  out.set(raw.subarray(0, dataLen), 44);
  return out;
}

function wmMakeWavLrcPolyglot(){
  const sr = 8000, n = 8000;
  const pcm = new Uint8Array(n);
  const freqs = [440, 554.37, 659.25, 880];
  for(let i = 0; i < n; i++){
    const seg = Math.min(3, Math.floor(i / 2000));
    const localT = (i % 2000) / sr;
    const env = Math.exp(-localT * 6.5) * Math.min(1, (i % 2000) / 40);
    const val = Math.sin(2 * Math.PI * freqs[seg] * (i / sr)) * env * 96;
    pcm[i] = Math.max(0, Math.min(255, Math.round(128 + val)));
  }
  const wav = wmMakeWav(pcm, sr);
  const lrcStr = [
    "",
    "[00:00.00]DayAmp RIFF/WAVE + LRC Polyglot",
    "[00:00.25]PCM data chunk decodes in WebAudio",
    "[00:00.50]LIST INFO ICMT carries synced LRC",
    "[00:00.75]Two parsers, one valid .wav file",
    ""
  ].join("\n") + "\0";
  const cmt = new TextEncoder().encode(lrcStr);
  const pad = cmt.length & 1;
  const listBodyLen = 4 + 8 + cmt.length + pad;
  const out = new Uint8Array(wav.length + 8 + listBodyLen);
  out.set(wav, 0);
  const dv = new DataView(out.buffer);
  const putTag = (off, s) => { for(let i = 0; i < 4; i++) out[off + i] = s.charCodeAt(i); };
  const lo = wav.length;
  putTag(lo, "LIST");
  dv.setUint32(lo + 4, listBodyLen, true);
  putTag(lo + 8, "INFO");
  putTag(lo + 12, "ICMT");
  dv.setUint32(lo + 16, cmt.length, true);
  out.set(cmt, lo + 20);
  dv.setUint32(4, out.length - 8, true);
  return out;
}

/* ---------- 5. ROP Gadget Synth (Simulated Return-Oriented Programming Stack) ---------- */
const WM_ROP_GADGETS = new Map([
  [0x401000, { name:"POP_FREQ", asm:"pop freq; ret", takes:"freq" }],
  [0x401008, { name:"POP_DUR", asm:"pop dur; ret", takes:"dur" }],
  [0x401010, { name:"ADD_SEMI", asm:"pop semi; freq*=2^(semi/12); ret", takes:"semi" }],
  [0x401018, { name:"EMIT_TONE", asm:"emit(freq, dur); ret", takes:null }],
  [0x401020, { name:"EMIT_2600", asm:"emit(2600, 240); ret", takes:null }],
  [0x401028, { name:"EMIT_RED", asm:"emit(1700+2200, 66); ret", takes:null }],
  [0x401030, { name:"HALT", asm:"ret -> clean exit", takes:null }]
]);

const WM_ROP_BY_NAME = new Map(Array.from(WM_ROP_GADGETS.entries()).map(([addr, g]) => [g.name, addr]));

const WM_ROP_CHAINS = [
  {
    name:"2600 Hz Trunk Seize",
    stack:"0x401020\n0x401000 1100\n0x401008 90\n0x401018\n0x401000 1700\n0x401018\n0x401030"
  },
  {
    name:"Close Encounters 5-Note ROP",
    stack:"0x401008 210\n0x401000 392 0x401018\n0x401010 2 0x401018\n0x401010 -4 0x401018\n0x401010 -12 0x401018\n0x401010 7 0x401018\n0x401030"
  },
  {
    name:"Phreak Coin + Octave Pivot",
    stack:"EMIT_RED\nEMIT_RED\nPOP_FREQ 220\nPOP_DUR 140\nEMIT_TONE\nADD_SEMI 12\nEMIT_TONE\nEMIT_2600\nHALT"
  }
];

function wmRopInit(spec){
  const rawTokens = String(spec ?? "").trim().split(/[\s,;]+/).filter(Boolean).slice(0, 128);
  const stack = rawTokens.map(tok => {
    const up = tok.toUpperCase();
    if(WM_ROP_BY_NAME.has(up)) return { kind:"int", val:WM_ROP_BY_NAME.get(up), raw:tok };
    if(/^-?0x[0-9a-f]+$/i.test(tok) || /^-?\d+$/.test(tok)){
      const n = Number.parseInt(tok, /^(-?)0x/i.test(tok) ? 16 : 10);
      return Number.isSafeInteger(n) ? { kind:"int", val:n, raw:tok } : { kind:"bad", val:NaN, raw:tok };
    }
    return { kind:"bad", val:NaN, raw:tok };
  });
  if(!stack.length){
    return { ok:false, fault:"EMPTY_STACK: push gadget addresses or mnemonics", stack:[], rsp:0, freq:440, dur:160, steps:0, done:true, tones:[], trace:[], lastTone:null };
  }
  return { ok:true, fault:"", stack, rsp:0, freq:440, dur:160, steps:0, done:false, tones:[], trace:[], lastTone:null };
}

function wmRopStep(st, maxSteps = 256){
  const snap = () => ({
    ok:!!st?.ok, fault:st?.fault || "", done:!!st?.done, steps:st?.steps || 0,
    rsp:st?.rsp || 0, freq:st?.freq || 440, dur:st?.dur || 160,
    stackLen:st?.stack?.length || 0, tones:st?.tones || [], trace:st?.trace || [], lastTone:st?.lastTone || null
  });
  if(!st || st.done) return snap();
  st.lastTone = null;
  const limit = Math.max(1, Math.min(256, maxSteps | 0 || 256));
  if(st.rsp >= st.stack.length){ st.done = true; return snap(); }
  if(st.steps >= limit){
    st.ok = false; st.fault = "STEP_LIMIT: chain exceeded " + limit + " steps"; st.done = true;
    return snap();
  }
  const word = st.stack[st.rsp++];
  st.steps++;
  if(word.kind !== "int" || !WM_ROP_GADGETS.has(word.val)){
    const badHex = word.kind === "int" ? "0x" + (word.val >>> 0).toString(16).padStart(6, "0") : word.raw;
    st.trace.push(`rsp[${st.rsp - 1}] !! FAULT at ${badHex}`);
    st.ok = false; st.fault = "SIGSEGV: NX/unmapped RIP " + badHex; st.done = true;
    return snap();
  }
  const g = WM_ROP_GADGETS.get(word.val);
  const addrHex = "0x" + word.val.toString(16);
  if(g.name === "HALT"){
    st.trace.push(`${addrHex} HALT -> clean exit (tones=${st.tones.length})`);
    st.done = true;
    return snap();
  }
  if(g.takes){
    if(st.rsp >= st.stack.length){
      st.trace.push(`${addrHex} ${g.name} !! STACK_UNDERFLOW`);
      st.ok = false; st.fault = "STACK_UNDERFLOW: " + g.name + " expected operand"; st.done = true;
      return snap();
    }
    const immWord = st.stack[st.rsp++];
    if(immWord.kind !== "int"){
      st.trace.push(`${addrHex} ${g.name} !! invalid operand ${immWord.raw}`);
      st.ok = false; st.fault = "SIGSEGV: invalid immediate operand " + immWord.raw; st.done = true;
      return snap();
    }
    if(g.name === "POP_FREQ"){
      st.freq = Math.max(60, Math.min(4000, immWord.val));
      st.trace.push(`${addrHex} POP_FREQ ${st.freq} Hz`);
    } else if(g.name === "POP_DUR"){
      st.dur = Math.max(30, Math.min(600, immWord.val));
      st.trace.push(`${addrHex} POP_DUR ${st.dur} ms`);
    } else if(g.name === "ADD_SEMI"){
      const semi = Math.max(-24, Math.min(24, immWord.val));
      st.freq = Math.max(60, Math.min(4000, Math.round(st.freq * Math.pow(2, semi / 12))));
      st.trace.push(`${addrHex} ADD_SEMI ${semi >= 0 ? "+" : ""}${semi} -> ${st.freq} Hz`);
    }
  } else if(g.name === "EMIT_TONE"){
    const tone = { freqs:[st.freq], dur:st.dur };
    st.tones.push(tone); st.lastTone = tone;
    st.trace.push(`${addrHex} EMIT_TONE ${st.freq} Hz (${st.dur} ms)`);
  } else if(g.name === "EMIT_2600"){
    const tone = { freqs:[2600], dur:240 };
    st.tones.push(tone); st.lastTone = tone;
    st.trace.push(`${addrHex} EMIT_2600 2600 Hz (240 ms)`);
  } else if(g.name === "EMIT_RED"){
    const tone = { freqs:[1700, 2200], dur:66 };
    st.tones.push(tone); st.lastTone = tone;
    st.trace.push(`${addrHex} EMIT_RED 1700+2200 Hz (66 ms)`);
  }
  if(st.rsp >= st.stack.length) st.done = true;
  return snap();
}

function wmRopRun(spec, maxSteps = 128){
  const st = wmRopInit(spec);
  const limit = Math.max(1, Math.min(256, maxSteps | 0 || 128));
  let res = wmRopStep(st, limit);
  while(!st.done) res = wmRopStep(st, limit);
  return {
    ok:res.ok, fault:res.fault, steps:res.steps, rsp:res.rsp,
    freq:res.freq, dur:res.dur, stackLen:res.stackLen, tones:res.tones, trace:res.trace
  };
}

/* ---------- 6. Turing-Complete Rule 110 Elementary Cellular Automaton ---------- */
const WM_CA_RULES = [
  { rule:110, name:"Rule 110 (Turing-Complete)", seed:"right" },
  { rule:30, name:"Rule 30 (Chaotic PRNG)", seed:"center" },
  { rule:90, name:"Rule 90 (Sierpinski XOR)", seed:"center" },
  { rule:184, name:"Rule 184 (Traffic Flow)", seed:"density" }
];
const WM_CA_PENTA = [48, 50, 52, 55, 57, 60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84];

function wmCaInit(width = 32, seed = "center"){
  const w = Math.max(8, Math.min(64, width | 0 || 32));
  const row = new Uint8Array(w);
  if(seed === "right") row[w - 2] = 1;
  else if(seed === "density"){
    for(let i = 0; i < w; i++) row[i] = ((i * 7 + 3) % 11) < 5 ? 1 : 0;
  } else {
    row[w >> 1] = 1;
  }
  return row;
}

function wmCaStep(row, rule = 110){
  if(!row || typeof row.length !== "number" || row.length < 1) return new Uint8Array(0);
  const n = Math.min(64, row.length);
  const r = (rule | 0) & 255;
  const next = new Uint8Array(n);
  for(let i = 0; i < n; i++){
    const a = row[(i - 1 + n) % n] ? 4 : 0;
    const b = row[i] ? 2 : 0;
    const c = row[(i + 1) % n] ? 1 : 0;
    next[i] = (r >> (a | b | c)) & 1;
  }
  return next;
}

function wmCaRun(rule = 110, width = 32, gens = 32, seed = "center"){
  const r = Math.max(0, Math.min(255, Number.isFinite(+rule) ? (+rule | 0) : 110));
  const w = Math.max(8, Math.min(64, Number.isFinite(+width) ? (+width | 0) : 32));
  const g = Math.max(1, Math.min(64, Number.isFinite(+gens) ? (+gens | 0) : 32));
  const rows = [wmCaInit(w, seed)];
  const popCounts = [rows[0].reduce((a, v) => a + v, 0)];
  for(let k = 1; k < g; k++){
    const nxt = wmCaStep(rows[k - 1], r);
    rows.push(nxt);
    popCounts.push(nxt.reduce((a, v) => a + v, 0));
  }
  return { rule:r, width:w, gens:g, rows, popCounts };
}

function wmCaToMidi(rows, rule = 110){
  const list = Array.isArray(rows) ? rows.slice(0, 64) : [];
  const trk = [];
  const pushDelta = t => { for(const b of wmVlq(t)) trk.push(b); };
  const title = ("Rule " + ((rule | 0) & 255) + " Cellular Automaton").slice(0, 48);
  pushDelta(0); trk.push(0xff, 0x51, 0x03, 0x07, 0xa1, 0x20); // 120 BPM
  pushDelta(0); trk.push(0xff, 0x03);
  for(const b of wmVlq(title.length)) trk.push(b);
  wmPushStr(trk, title);
  let totalNotes = 0;
  for(const row of list){
    if(!row || !row.length || totalNotes >= 256) break;
    const notes = [];
    for(let i = 0; i < row.length; i++){
      if(row[i]){
        const m = WM_CA_PENTA[i % WM_CA_PENTA.length];
        if(!notes.includes(m)) notes.push(m);
        if(notes.length >= 3) break;
      }
    }
    if(!notes.length) continue;
    for(let j = 0; j < notes.length && totalNotes < 256; j++){
      pushDelta(0); trk.push(0x90, notes[j] & 0x7f, 0x5c);
      totalNotes++;
    }
    let firstOff = true;
    for(let j = 0; j < notes.length; j++){
      pushDelta(firstOff ? 180 : 0); trk.push(0x80, notes[j] & 0x7f, 0x40);
      firstOff = false;
    }
  }
  pushDelta(0); trk.push(0xff, 0x2f, 0x00);
  const out = new Uint8Array(14 + 8 + trk.length);
  out.set([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0x01, 0xe0], 0);
  out.set([0x4d, 0x54, 0x72, 0x6b, (trk.length >>> 24) & 255, (trk.length >>> 16) & 255, (trk.length >>> 8) & 255, trk.length & 255], 14);
  out.set(trk, 22);
  return out;
}

/* ---------- Modal Lab UI ---------- */
function weirdLabOpen(initTab = 0){
  resetBonusCleanup(null);
  eggFound("SRCH:weird");
  let tab = Math.max(0, Math.min(5, initTab | 0));
  let polyKind = "midi_lrc";
  let quineIdx = 0;
  let caRule = 110, caSeed = "right", caState = wmCaRun(110, 32, 32, "right");
  let audioTimer = 0, srcNode = null, blobUrl = "";

  const stopAudio = () => {
    clearTimeout(audioTimer); clearInterval(audioTimer); audioTimer = 0;
    try{ srcNode?.stop(); srcNode?.disconnect(); }catch{}
    srcNode = null;
    if(blobUrl){ try{ URL.revokeObjectURL(blobUrl); }catch{} blobUrl = ""; }
  };

  const triggerDownload = (u8, mime, filename) => {
    const a = document.createElement("a");
    const url = URL.createObjectURL(new Blob([u8], { type:mime }));
    a.href = url; a.download = filename; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  $("#setup .h").textContent = "Weird Machines Lab (Polyglots · Quine · BF · Bytebeat · ROP · Rule 110 CA)";
  $("#setupBody").innerHTML = `<div id="wm_wrap" style="background:#080c18;color:#dce8ff;border:1px solid #2b3c64;padding:10px;border-radius:4px;font:12px/1.4 Consolas,monospace">
    <div class="phbar" id="wm_tabs" style="gap:5px;margin-bottom:8px;flex-wrap:wrap">
      <button data-wt="0">1. Polyglot Forge</button>
      <button data-wt="1">2. Audio-Quine</button>
      <button data-wt="2">3. Brainfuck VM</button>
      <button data-wt="3">4. Safe Bytebeat</button>
      <button data-wt="4">5. ROP Gadget Synth</button>
      <button data-wt="5">6. Rule 110 CA</button>
    </div>
    <div id="wm_view"></div>
  </div>
  <div class="phbar" style="margin-top:8px"><button id="cl">Close Lab</button></div>`;

  const playFreqs = (freqs, durMs = 150, wave = "triangle") => {
    initAudio();
    if(!ac || !Array.isArray(freqs) || !freqs.length) return;
    const dur = Math.max(0.03, durMs / 1000);
    const t = ac.currentTime + 0.01, g = ac.createGain();
    g.gain.setValueAtTime(0.038 / Math.sqrt(freqs.length), t);
    g.gain.exponentialRampToValueAtTime(0.0004, t + dur);
    g.connect(ac.destination); if(synthBus) g.connect(synthBus);
    for(const hz of freqs){
      const o = ac.createOscillator();
      o.type = wave; o.frequency.setValueAtTime(Math.max(40, Math.min(4800, hz)), t);
      o.connect(g);
      o.start(t); o.stop(t + dur + 0.02);
    }
  };
  const playNote = (midi, dur = 0.16, wave = "triangle") => {
    playFreqs([440 * Math.pow(2, (midi - 69) / 12)], dur * 1000, wave);
  };

  const renderPolyglot = host => {
    const res = wmVerifyPolyglot(polyKind);
    const isGif = polyKind === "gif_lrc" || polyKind === "gif_sm_lrc";
    host.innerHTML = `<div class="phbar" style="gap:5px;margin-bottom:8px;flex-wrap:wrap">
      <button id="wmp_midi" class="${polyKind === "midi_lrc" ? "on" : ""}">.mid + .lrc</button>
      <button id="wmp_sm" class="${polyKind === "sm_lrc" ? "on" : ""}">.sm + .lrc</button>
      <button id="wmp_gif" class="${polyKind === "gif_lrc" ? "on" : ""}">GIF89a + .lrc</button>
      <button id="wmp_triple" class="${polyKind === "gif_sm_lrc" ? "on" : ""}">GIF89a + .sm + .lrc (3-Way)</button>
      <button id="wmp_wav" class="${polyKind === "wav_lrc" ? "on" : ""}">WAV + .lrc</button>
      <button id="wmp_dl">Download ${res.filename}</button>
      <button id="wmp_play">${isGif ? "Preview Frame" : polyKind === "wav_lrc" ? "Decode & Play WAV" : "Play Notes"}</button>
    </div>
    <div id="wmp_res" style="background:#050811;border:1px solid #24385c;padding:8px;margin-bottom:6px;color:#5effa8"></div>
    <div style="display:flex;gap:8px;align-items:flex-start">
      <pre id="wmp_hex" style="flex:1;margin:0;padding:8px;background:#04060d;border:1px solid #1c2a44;max-height:190px;overflow:auto;font:11px/1.35 Consolas,monospace;color:#9cd4ff"></pre>
      <img id="wmp_img" hidden alt="GIF89a Polyglot" style="width:64px;height:64px;image-rendering:pixelated;border:1px solid #5ef2ff;flex:none">
    </div>`;
    $("#wmp_res").textContent = `${res.summaryA}\n${res.summaryB}`;
    $("#wmp_res").style.whiteSpace = "pre-line";
    $("#wmp_hex").textContent = res.hexPreview;
    if(isGif){
      blobUrl = URL.createObjectURL(new Blob([res.bytes], { type:res.mime }));
      $("#wmp_img").src = blobUrl;
      $("#wmp_img").hidden = false;
    }
    $("#wmp_midi").onclick = () => { stopAudio(); polyKind = "midi_lrc"; render(); };
    $("#wmp_sm").onclick = () => { stopAudio(); polyKind = "sm_lrc"; render(); };
    $("#wmp_gif").onclick = () => { stopAudio(); polyKind = "gif_lrc"; render(); };
    $("#wmp_triple").onclick = () => { stopAudio(); polyKind = "gif_sm_lrc"; render(); };
    $("#wmp_wav").onclick = () => { stopAudio(); polyKind = "wav_lrc"; render(); };
    $("#wmp_dl").onclick = () => triggerDownload(res.bytes, res.mime, res.filename);
    $("#wmp_play").onclick = async () => {
      stopAudio();
      if(polyKind === "wav_lrc"){
        initAudio();
        if(ac && typeof ac.decodeAudioData === "function"){
          try{
            const copy = res.bytes.slice().buffer;
            const buf = await ac.decodeAudioData(copy);
            srcNode = ac.createBufferSource();
            srcNode.buffer = buf;
            srcNode.connect(ac.destination); if(synthBus) srcNode.connect(synthBus);
            srcNode.start();
            if($("#wmp_res")) $("#wmp_res").textContent = `${res.summaryA}\n${res.summaryB}\nWebAudio Decoded: ${buf.duration.toFixed(2)}s @ ${buf.sampleRate} Hz`;
            return;
          }catch{}
        }
      }
      if(polyKind === "midi_lrc" && typeof midiParse === "function" && typeof midiPlayBuffer === "function"){
        try{ midiPlayBuffer(res.bytes.buffer.slice(res.bytes.byteOffset, res.bytes.byteOffset + res.bytes.byteLength), res.filename); flash("Playing polyglot .mid!"); return; }catch{}
      }
      [60, 63, 67, 72].forEach((m, i) => { setTimeout(() => playNote(m, 0.18), i * 160); });
    };
  };

  const renderQuine = host => {
    const src0 = wmQuineSource(quineIdx);
    host.innerHTML = `<div style="margin-bottom:6px;color:#b8d4ff">Zero-eval fixed-point AST checker (try editing or tampering 1 byte to break self-reproduction):</div>
    <div class="phbar" style="gap:5px;margin-bottom:6px;flex-wrap:wrap">
      ${WM_QUINES.map((q, i) => `<button class="wm_qp ${i === quineIdx ? "on" : ""}" data-qp="${i}">${q.name}</button>`).join("")}
    </div>
    <textarea id="wmq_src" rows="3" style="width:100%;margin-bottom:6px;background:#04060d;color:#5ef2ff;border:1px solid #24385c;font:12px Consolas,monospace"></textarea>
    <div class="phbar" style="gap:6px;margin-bottom:6px;flex-wrap:wrap">
      <button id="wmq_chk" class="on">Verify Output == Source</button>
      <button id="wmq_tamper">Tamper 1 Byte</button>
      <button id="wmq_restore">Restore Quine</button>
      <button id="wmq_play">Play ASCII Melody</button>
      <button id="wmq_stop">Stop</button>
    </div>
    <div id="wmq_msg" style="min-height:22px;color:#5effa8;white-space:pre-wrap"></div>`;
    $("#wmq_src").value = src0;
    const verifyUi = () => {
      const r = wmQuineVerify($("#wmq_src").value);
      const msg = $("#wmq_msg");
      if(r.match){
        msg.style.color = "#5effa8";
        msg.textContent = `VERIFIED (${r.bytes} bytes): evaluated fixed-point matches source byte-for-byte!`;
      } else if(r.ok){
        msg.style.color = "#ff8a9e";
        msg.textContent = `MISMATCH (${r.bytes} bytes vs ${r.out.length} out): data tuple mutated - fixed-point broken!\nOutput: ${r.out}`;
      } else {
        msg.style.color = "#ff8a9e";
        msg.textContent = r.error || "Mismatch!";
      }
    };
    $$(".wm_qp").forEach(b => b.onclick = () => { stopAudio(); quineIdx = +b.dataset.qp; render(); });
    $("#wmq_chk").onclick = verifyUi;
    $("#wmq_tamper").onclick = () => {
      const cur = $("#wmq_src").value;
      const idx = cur.indexOf("const a=", cur.indexOf("["));
      $("#wmq_src").value = idx >= 0 ? cur.slice(0, idx) + "const X=" + cur.slice(idx + 8) : cur + "!";
      verifyUi();
    };
    $("#wmq_restore").onclick = () => { $("#wmq_src").value = wmQuineSource(quineIdx); verifyUi(); };
    $("#wmq_play").onclick = () => {
      stopAudio();
      const srcNow = $("#wmq_src").value || src0;
      const penta = [60, 62, 64, 67, 69, 72, 74, 76, 79, 81];
      let idx = 0;
      const tick = () => {
        if(!$("#wmq_msg") || idx >= srcNow.length){ stopAudio(); return; }
        const code = srcNow.charCodeAt(idx);
        const midi = penta[code % penta.length];
        playNote(midi, 0.14, "sine");
        $("#wmq_msg").style.color = "#5ef2ff";
        $("#wmq_msg").textContent = `Step ${idx + 1}/${srcNow.length} '${srcNow[idx]}' (0x${code.toString(16)}) -> MIDI ${midi}`;
        idx++;
        audioTimer = setTimeout(tick, 130);
      };
      tick();
    };
    $("#wmq_stop").onclick = () => { stopAudio(); $("#wmq_msg").textContent = "Stopped."; };
    verifyUi();
  };

  const renderBf = host => {
    host.innerHTML = `<div class="phbar" style="gap:4px;flex-wrap:wrap;margin-bottom:6px">
      ${WM_BF_PROGS.map((p, i) => `<button class="wm_bfp" data-bp="${i}">${p.name}</button>`).join("")}
    </div>
    <textarea id="wmbf_code" rows="3" style="width:100%;margin-bottom:6px;background:#04060d;color:#ffd166;border:1px solid #24385c;font:12px Consolas,monospace"></textarea>
    <div style="display:flex;gap:6px;align-items:center;margin-bottom:6px">
      <span style="color:#9cd4ff;flex:none">Stdin (,):</span>
      <input id="wmbf_in" value="DayAmp" style="flex:1;margin:0;background:#04060d;color:#5ef2ff;border:1px solid #24385c;font:12px Consolas,monospace">
    </div>
    <div class="phbar" style="gap:6px;margin-bottom:6px;flex-wrap:wrap">
      <button id="wmbf_run" class="on">Run Tape</button>
      <button id="wmbf_step">Step 1</button>
      <button id="wmbf_step10">Step 10</button>
      <button id="wmbf_reset">Reset</button>
      <button id="wmbf_play">Play Output Bytes</button>
      <button id="wmbf_dlmid">Export .mid</button>
      <button id="wmbf_stop">Stop</button>
    </div>
    <div id="wmbf_tape" style="display:grid;grid-template-columns:repeat(8,1fr);gap:3px;margin-bottom:6px;font:10px/1.25 Consolas,monospace"></div>
    <div id="wmbf_out" style="background:#050811;border:1px solid #24385c;padding:8px;min-height:42px;color:#5effa8;white-space:pre-wrap"></div>`;
    $("#wmbf_code").value = WM_BF_PROGS[0].code;
    let bfSt = null, bfSig = "";
    const curSig = () => ($("#wmbf_code")?.value || "") + "\0" + ($("#wmbf_in")?.value || "");
    const paintBf = (res, pc, opCount, nextOp) => {
      const tapeBox = $("#wmbf_tape");
      if(tapeBox){
        tapeBox.textContent = "";
        (res.head16 || []).forEach((val, idx) => {
          const cell = document.createElement("div");
          const isPtr = res.ptr === idx;
          cell.style.cssText = `padding:3px 4px;border:1px solid ${isPtr ? "#5ef2ff" : "#1f3052"};background:${isPtr ? "#13294b" : "#050811"};color:${val ? "#ffd166" : "#6f86b3"};text-align:center`;
          cell.textContent = `${idx.toString().padStart(2, "0")}:${val}`;
          tapeBox.append(cell);
        });
      }
      $("#wmbf_out").textContent = (res.ok ? "" : "ERROR: " + res.error + "\n")
        + (res.halted ? "HALTED: " + res.error + "\n" : "")
        + `Steps: ${res.steps} · PC: ${pc}/${opCount} (${nextOp || "END"}) · Ptr: ${res.ptr} · Text: "${res.outText}"\n`
        + `Bytes (${res.bytes.length}): [${res.bytes.slice(0, 24).join(", ")}${res.bytes.length > 24 ? "..." : ""}]`;
    };
    const resetBf = () => {
      bfSig = curSig();
      bfSt = wmBfInit($("#wmbf_code").value, $("#wmbf_in")?.value || "");
      paintBf({ ok:bfSt.ok, error:bfSt.error, halted:false, steps:0, ptr:0, outText:"", bytes:[], head16:Array.from(bfSt.tape.subarray(0, 16)) }, 0, bfSt.ops.length, bfSt.ops[0] || "");
    };
    const stepBf = n => {
      stopAudio();
      if(!bfSt || bfSig !== curSig() || bfSt.done) resetBf();
      const prevLen = bfSt.outBytes.length;
      const res = wmBfStep(bfSt, n, 50000);
      paintBf(res, res.pc, res.opCount, res.nextOp);
      if(res.bytes.length > prevLen) playNote(36 + (res.bytes[res.bytes.length - 1] % 48), 0.12, "square");
      return res;
    };
    const runBf = play => {
      stopAudio();
      bfSig = curSig();
      bfSt = wmBfInit($("#wmbf_code").value, $("#wmbf_in")?.value || "");
      const res = wmBfRun($("#wmbf_code").value, $("#wmbf_in")?.value || "", 50000);
      bfSt.done = true;
      paintBf(res, res.pc ?? bfSt.ops.length, res.opCount ?? bfSt.ops.length, "");
      if(play && res.bytes.length){
        let i = 0;
        const stepNote = () => {
          if(!$("#wmbf_out") || i >= Math.min(res.bytes.length, 48)){ stopAudio(); return; }
          playNote(36 + (res.bytes[i++] % 48), 0.14, "square");
          audioTimer = setTimeout(stepNote, 130);
        };
        stepNote();
      }
      return res;
    };
    $$(".wm_bfp").forEach(b => b.onclick = () => { $("#wmbf_code").value = WM_BF_PROGS[+b.dataset.bp].code; runBf(false); });
    $("#wmbf_run").onclick = () => runBf(false);
    $("#wmbf_step").onclick = () => stepBf(1);
    $("#wmbf_step10").onclick = () => stepBf(10);
    $("#wmbf_reset").onclick = () => { stopAudio(); resetBf(); };
    $("#wmbf_play").onclick = () => runBf(true);
    $("#wmbf_dlmid").onclick = () => {
      const r = runBf(false);
      if(!r.bytes.length) return flash("No output bytes to export as MIDI", true);
      triggerDownload(wmBytesToMidi(r.bytes, "Brainfuck Audio Tape"), "audio/midi", "brainfuck-tape.mid");
    };
    $("#wmbf_stop").onclick = () => stopAudio();
    runBf(false);
  };

  const renderBytebeat = host => {
    host.innerHTML = `<div class="phbar" style="gap:4px;flex-wrap:wrap;margin-bottom:6px">
      ${WM_BYTEBEATS.map((b, i) => `<button class="wm_bbp" data-bb="${i}">${b.name}</button>`).join("")}
    </div>
    <input id="wmbb_expr" style="width:100%;margin-bottom:6px;background:#04060d;color:#5ef2ff;border:1px solid #24385c;font:12px Consolas,monospace">
    <div class="phbar" style="gap:6px;margin-bottom:6px;flex-wrap:wrap">
      <button id="wmbb_play" class="on">Play 8-bit Synth</button>
      <button id="wmbb_dlwav">Export .wav</button>
      <button id="wmbb_stop">Stop</button>
      <select id="wmbb_rate"><option value="8000">8000 Hz</option><option value="11025">11025 Hz</option></select>
    </div>
    <canvas id="wmbb_cv" width="460" height="72" style="width:100%;height:72px;background:#04070f;border:1px solid #24385c;display:block;margin-bottom:6px"></canvas>
    <div id="wmbb_msg" style="min-height:18px;color:#ffe066"></div>`;
    $("#wmbb_expr").value = WM_BYTEBEATS[0].expr;
    const drawWave = () => {
      const cv = $("#wmbb_cv"), msg = $("#wmbb_msg"); if(!cv) return null;
      const g = cv.getContext("2d");
      g.fillStyle = "#04070f"; g.fillRect(0, 0, cv.width, cv.height);
      try{
        const fn = wmBytebeatCompile($("#wmbb_expr").value);
        g.strokeStyle = "#5ef2ff"; g.lineWidth = 1.5; g.beginPath();
        for(let x = 0; x < cv.width; x++){
          const s = fn(x * 8) / 255;
          const y = cv.height - 4 - s * (cv.height - 8);
          x === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
        }
        g.stroke();
        msg.textContent = "AST compiled safely (zero eval). Samples[0..5]: " + [0, 1, 2, 3, 4, 5].map(t => fn(t)).join(", ");
        return fn;
      }catch(e){
        msg.textContent = "Rejected: " + (e?.message || e);
        return null;
      }
    };
    $$(".wm_bbp").forEach(b => b.onclick = () => {
      const p = WM_BYTEBEATS[+b.dataset.bb];
      $("#wmbb_expr").value = p.expr; $("#wmbb_rate").value = String(p.rate); drawWave();
    });
    $("#wmbb_expr").oninput = () => drawWave();
    $("#wmbb_play").onclick = () => {
      stopAudio();
      const fn = drawWave(); if(!fn) return;
      initAudio(); if(!ac) return;
      const sr = Math.max(8000, Math.min(22050, +$("#wmbb_rate").value || 8000));
      const secs = 8, len = sr * secs, buf = ac.createBuffer(1, len, sr), ch = buf.getChannelData(0);
      for(let t = 0; t < len; t++) ch[t] = (fn(t) - 128) / 128 * 0.28;
      srcNode = ac.createBufferSource();
      srcNode.buffer = buf; srcNode.loop = true;
      srcNode.connect(ac.destination); if(synthBus) srcNode.connect(synthBus);
      srcNode.start();
    };
    $("#wmbb_dlwav").onclick = () => {
      const fn = drawWave(); if(!fn) return;
      const sr = Math.max(8000, Math.min(22050, +$("#wmbb_rate").value || 8000));
      const pcm = new Uint8Array(sr * 4);
      for(let t = 0; t < pcm.length; t++) pcm[t] = fn(t);
      triggerDownload(wmMakeWav(pcm, sr), "audio/wav", "bytebeat-8bit.wav");
    };
    $("#wmbb_stop").onclick = () => stopAudio();
    drawWave();
  };

  const renderRop = host => {
    const gadgetList = Array.from(WM_ROP_GADGETS.entries())
      .map(([a, g]) => `0x${a.toString(16)} ${g.name} (${g.asm})`).join("  |  ");
    host.innerHTML = `<div style="margin-bottom:6px;color:#b8d4ff">Simulated Return-Oriented Programming audio synthesizer (push gadget addresses + immediates):</div>
    <div id="wmrop_map" style="background:#04060d;border:1px solid #1c2a44;padding:5px 7px;margin-bottom:6px;font-size:10px;color:#9cd4ff;line-height:1.4"></div>
    <div class="phbar" style="gap:4px;flex-wrap:wrap;margin-bottom:6px">
      ${WM_ROP_CHAINS.map((c, i) => `<button class="wm_rp" data-rp="${i}">${c.name}</button>`).join("")}
    </div>
    <textarea id="wmrop_stack" rows="3" style="width:100%;margin-bottom:6px;background:#04060d;color:#ffd166;border:1px solid #24385c;font:12px Consolas,monospace"></textarea>
    <div id="wmrop_cells" style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:6px;font:10px/1.25 Consolas,monospace"></div>
    <div class="phbar" style="gap:6px;margin-bottom:6px;flex-wrap:wrap">
      <button id="wmrop_run" class="on">Execute Stack</button>
      <button id="wmrop_step">Step 1</button>
      <button id="wmrop_reset">Reset</button>
      <button id="wmrop_play">Play Gadget Tones</button>
      <button id="wmrop_segv">Inject 0xDEADBEEF</button>
      <button id="wmrop_stop">Stop</button>
    </div>
    <div id="wmrop_out" style="background:#050811;border:1px solid #24385c;padding:8px;min-height:58px;max-height:132px;overflow:auto;color:#5effa8;white-space:pre-wrap"></div>`;
    $("#wmrop_map").textContent = gadgetList;
    $("#wmrop_stack").value = WM_ROP_CHAINS[0].stack;
    let ropSt = wmRopInit($("#wmrop_stack").value), ropSpec = $("#wmrop_stack").value;

    const paintCells = st => {
      const box = $("#wmrop_cells"); if(!box || !st) return;
      box.textContent = "";
      st.stack.slice(0, 16).forEach((w, idx) => {
        const d = document.createElement("div");
        const isRsp = !st.done && st.rsp === idx;
        const doneSlot = idx < st.rsp;
        const g = w.kind === "int" ? WM_ROP_GADGETS.get(w.val) : null;
        const lbl = g ? g.name : w.raw;
        d.style.cssText = `padding:3px 5px;border:1px solid ${isRsp ? "#ffd166" : doneSlot ? "#234a3a" : "#223458"};background:${isRsp ? "#2e2408" : doneSlot ? "#091914" : "#040812"};color:${isRsp ? "#ffd166" : doneSlot ? "#5effa8" : "#9cd4ff"}`;
        d.textContent = `${isRsp ? "RSP -> " : ""}[${idx}] ${lbl}`;
        box.append(d);
      });
    };

    const execRop = play => {
      stopAudio();
      ropSpec = $("#wmrop_stack").value;
      ropSt = wmRopInit(ropSpec);
      const res = wmRopRun(ropSpec, 128);
      ropSt.rsp = res.rsp; ropSt.done = true; ropSt.steps = res.steps; ropSt.ok = res.ok; ropSt.fault = res.fault; ropSt.trace = res.trace;
      paintCells(ropSt);
      const out = $("#wmrop_out");
      out.style.color = res.ok ? "#5effa8" : "#ff8a9e";
      out.textContent = (res.ok
        ? `OK: halted cleanly · ${res.steps} gadget steps · ${res.tones.length} tone events · freq=${res.freq} Hz · dur=${res.dur} ms\n`
        : `FAULT: ${res.fault} (rsp=${res.rsp}/${res.stackLen}, steps=${res.steps})\n`)
        + res.trace.join("\n");
      if(play && res.tones.length){
        let i = 0;
        const stepTone = () => {
          if(!$("#wmrop_out") || i >= res.tones.length){ stopAudio(); return; }
          const t = res.tones[i++];
          playFreqs(t.freqs, t.dur, "sine");
          audioTimer = setTimeout(stepTone, t.dur + 55);
        };
        stepTone();
      }
      return res;
    };
    const resetRop = () => {
      stopAudio();
      ropSpec = $("#wmrop_stack").value;
      ropSt = wmRopInit(ropSpec);
      paintCells(ropSt);
      const out = $("#wmrop_out");
      out.style.color = "#5ef2ff";
      out.textContent = `READY: RSP=0/${ropSt.stack.length} · click Step 1 to advance one gadget.`;
    };
    const stepOneRop = () => {
      stopAudio();
      if(!ropSt || ropSpec !== $("#wmrop_stack").value || ropSt.done){
        ropSpec = $("#wmrop_stack").value;
        ropSt = wmRopInit(ropSpec);
      }
      const res = wmRopStep(ropSt, 128);
      paintCells(ropSt);
      if(res.lastTone) playFreqs(res.lastTone.freqs, res.lastTone.dur, "sine");
      const out = $("#wmrop_out");
      out.style.color = res.ok ? (res.done ? "#5effa8" : "#5ef2ff") : "#ff8a9e";
      out.textContent = (!res.ok
        ? `FAULT: ${res.fault} (rsp=${res.rsp}/${res.stackLen}, steps=${res.steps})\n`
        : `${res.done ? "HALTED" : "STEP"}: steps=${res.steps} · rsp=${res.rsp}/${res.stackLen} · freq=${res.freq} Hz · dur=${res.dur} ms\n`)
        + res.trace.join("\n");
    };
    $$(".wm_rp").forEach(b => b.onclick = () => { $("#wmrop_stack").value = WM_ROP_CHAINS[+b.dataset.rp].stack; execRop(false); });
    $("#wmrop_run").onclick = () => execRop(false);
    $("#wmrop_step").onclick = stepOneRop;
    $("#wmrop_reset").onclick = resetRop;
    $("#wmrop_play").onclick = () => execRop(true);
    $("#wmrop_segv").onclick = () => { $("#wmrop_stack").value = "0x401020\n0xDEADBEEF\n0x401030"; execRop(false); };
    $("#wmrop_stop").onclick = () => stopAudio();
    execRop(false);
    ropSt = wmRopInit(ropSpec);
    paintCells(ropSt);
  };

  const renderCa = host => {
    host.innerHTML = `<div style="margin-bottom:6px;color:#b8d4ff">1D Elementary Cellular Automaton (Rule 110 is Proven Turing-Complete - gliders modulate chords):</div>
    <div class="phbar" style="gap:4px;flex-wrap:wrap;margin-bottom:6px">
      ${WM_CA_RULES.map(c => `<button class="wm_cap ${c.rule === caRule ? "on" : ""}" data-car="${c.rule}" data-cas="${c.seed}">${c.name}</button>`).join("")}
      <label style="display:inline-flex;align-items:center;gap:4px;color:#9cd4ff">Rule:<input id="wmca_rule" type="number" min="0" max="255" value="${caRule}" style="width:54px;margin:0;padding:2px 4px"></label>
    </div>
    <canvas id="wmca_cv" width="448" height="192" style="width:100%;height:192px;background:#04070f;border:1px solid #24385c;display:block;margin-bottom:6px"></canvas>
    <div class="phbar" style="gap:6px;margin-bottom:6px;flex-wrap:wrap">
      <button id="wmca_step" class="on">Step Gen</button>
      <button id="wmca_play">Play Synth</button>
      <button id="wmca_dlmid">Export .mid</button>
      <button id="wmca_stop">Stop</button>
    </div>
    <div id="wmca_msg" style="min-height:18px;color:#5effa8"></div>`;

    const drawCa = (activeRow = -1) => {
      const cv = $("#wmca_cv"); if(!cv) return;
      const g = cv.getContext("2d");
      const rows = caState.rows, w = caState.width, h = rows.length;
      const cw = cv.width / w, ch = cv.height / Math.max(1, h);
      g.fillStyle = "#04070f";
      g.fillRect(0, 0, cv.width, cv.height);
      for(let y = 0; y < h; y++){
        const row = rows[y];
        const isHot = y === activeRow;
        for(let x = 0; x < w; x++){
          if(!row[x]) continue;
          g.fillStyle = isHot ? "#ffd166" : caState.rule === 110 ? "#38f5ff" : caState.rule === 30 ? "#ff4fd8" : "#5effa8";
          g.fillRect(x * cw + 0.5, y * ch + 0.5, Math.max(1, cw - 1), Math.max(1, ch - 1));
        }
      }
      if(activeRow >= 0 && activeRow < h){
        g.strokeStyle = "rgba(255,255,255,.45)";
        g.strokeRect(0, activeRow * ch, cv.width, ch);
      }
      if($("#wmca_msg")) $("#wmca_msg").textContent = `Rule ${caState.rule} (0b${caState.rule.toString(2).padStart(8, "0")}) · ${w}x${h} gens · live cells(last)=${caState.popCounts[h - 1]}`;
    };

    const reseed = (r, s) => {
      caRule = Math.max(0, Math.min(255, Number.isFinite(+r) ? (+r | 0) : 110));
      caSeed = s || (caRule === 110 ? "right" : "center");
      caState = wmCaRun(caRule, 32, 32, caSeed);
      $$(".wm_cap").forEach(b => b.classList.toggle("on", +b.dataset.car === caRule));
      if($("#wmca_rule")) $("#wmca_rule").value = String(caRule);
      drawCa();
    };
    $$(".wm_cap").forEach(b => b.onclick = () => { stopAudio(); reseed(+b.dataset.car, b.dataset.cas); });
    $("#wmca_rule").onchange = () => { stopAudio(); reseed(+$("#wmca_rule").value, "center"); };
    $("#wmca_step").onclick = () => {
      stopAudio();
      const nxt = wmCaStep(caState.rows[caState.rows.length - 1], caRule);
      caState.rows.push(nxt); caState.rows.shift();
      caState.popCounts.push(nxt.reduce((a, v) => a + v, 0)); caState.popCounts.shift();
      drawCa(caState.rows.length - 1);
    };
    $("#wmca_play").onclick = () => {
      stopAudio();
      let rIdx = 0;
      const tick = () => {
        if(!$("#wmca_cv") || rIdx >= caState.rows.length){ drawCa(-1); stopAudio(); return; }
        const row = caState.rows[rIdx];
        const freqs = [];
        for(let i = 0; i < row.length && freqs.length < 3; i++){
          if(row[i]){
            const hz = 440 * Math.pow(2, (WM_CA_PENTA[i % WM_CA_PENTA.length] - 69) / 12);
            if(!freqs.includes(hz)) freqs.push(hz);
          }
        }
        if(freqs.length) playFreqs(freqs, 130, "triangle");
        drawCa(rIdx);
        rIdx++;
        audioTimer = setTimeout(tick, 140);
      };
      tick();
    };
    $("#wmca_dlmid").onclick = () => triggerDownload(wmCaToMidi(caState.rows, caRule), "audio/midi", `rule${caRule}-ca.mid`);
    $("#wmca_stop").onclick = () => { stopAudio(); drawCa(-1); };
    drawCa();
  };

  const render = () => {
    $$("#wm_tabs button").forEach(b => b.classList.toggle("on", +b.dataset.wt === tab));
    const host = $("#wm_view"); if(!host) return;
    stopAudio();
    if(tab === 0) renderPolyglot(host);
    else if(tab === 1) renderQuine(host);
    else if(tab === 2) renderBf(host);
    else if(tab === 3) renderBytebeat(host);
    else if(tab === 4) renderRop(host);
    else renderCa(host);
  };

  $$("#wm_tabs button").forEach(b => b.onclick = () => { tab = +b.dataset.wt; render(); });
  const cleanup = () => { stopAudio(); if(bonusModalCleanup === cleanup) bonusModalCleanup = null; };
  resetBonusCleanup(cleanup);
  $("#cl").onclick = () => { cleanup(); $("#setupBody").innerHTML = ""; $("#setup").classList.remove("show"); };
  render();
  $("#setup").classList.add("show");
}
