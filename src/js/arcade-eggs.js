"use strict";
/* DayAmp Retro Arcade & Game Cabinet Eggs: 1978 Neon Breakout Arcade and
 * 1978 Neon Simon Tone Memory (shared modal cleanup via resetBonusCleanup).
 */
/* ================= 1978 Neon Breakout Arcade ================= */
const ARCADE_COLS = 8, ARCADE_ROWS = 4;

function arcadeOpen(){
  resetBonusCleanup(null);
  eggFound("SRCH:arcade");
  let best = Math.round(clampNum(LS.get("ra_arcadebest"), 0, 999999, 0));
  $("#setup .h").textContent = "DAYAMP BREAKOUT 1978";
  $("#setupBody").innerHTML = `<div style="background:#090b12;color:#dce8ff;border:2px solid #2b3550;padding:8px">
    <div id="ar_hud" style="font:bold 11px monospace;color:#8cf5d8;margin-bottom:6px">SCORE 0 · BEST ${best} · LIVES 3 · LV 1</div>
    <canvas id="ar_cv" width="404" height="200" style="width:100%;height:200px;display:block;background:#04060b;border:1px solid #24304d;touch-action:none"></canvas>
    <div class="phbar" style="margin-top:8px">
      <button id="ar_left">&lt; Left</button><button id="ar_right">Right &gt;</button>
      <button id="ar_pause">Pause</button><button id="ar_new">New Game</button><button id="cl">Close</button>
    </div>
    <div style="font-size:11px;margin-top:4px;color:#9cb4dc">Move mouse or press ArrowLeft / ArrowRight (Space pauses). High score persists in ra_arcadebest.</div>
  </div>`;

  const cv = $("#ar_cv"), g = cv.getContext("2d"), W = cv.width, H = cv.height;
  const rowCols = ["#ff5f6d", "#ffb347", "#7cf29c", "#64c8ff"];
  let score = 0, lives = 3, level = 1, paused = false, over = false, stop = false, raf = 0;
  let padX = (W - 68) / 2, padW = 68, moveDir = 0;
  let bx = W / 2, by = H - 34, vx = 2.6, vy = -2.8;
  let bricks = [];

  const blip = (hz, dur = .07) => {
    const mv = typeof masterVolScale === "function" ? masterVolScale() : 0.7;
    if(!ac || mv <= 0.001) return;
    const t = ac.currentTime + .002;
    const o = ac.createOscillator(), gn = ac.createGain();
    o.type = "square"; o.frequency.setValueAtTime(hz, t);
    gn.gain.setValueAtTime(Math.max(0.001, .08 * mv), t); gn.gain.exponentialRampToValueAtTime(.0004, t + dur);
    o.connect(gn); gn.connect(ac.destination); if(synthBus) gn.connect(synthBus);
    o.start(t); o.stop(t + dur + .01);
  };

  const syncHud = () => {
    if(score > best){ best = score; LS.set("ra_arcadebest", best); }
    if($("#ar_hud")) $("#ar_hud").textContent = `SCORE ${score} · BEST ${best} · LIVES ${lives} · LV ${level}`;
    if($("#ar_pause")) $("#ar_pause").textContent = paused ? "Resume" : "Pause";
  };

  const makeBricks = () => {
    bricks = [];
    const bw = (W - 24 - (ARCADE_COLS - 1) * 4) / ARCADE_COLS, bh = 12;
    for(let r = 0; r < ARCADE_ROWS; r++){
      for(let c = 0; c < ARCADE_COLS; c++){
        bricks.push({ x:12 + c * (bw + 4), y:18 + r * (bh + 4), w:bw, h:bh, col:rowCols[r % rowCols.length], pts:(ARCADE_ROWS - r) * 10, alive:true });
      }
    }
  };

  const resetBall = () => {
    const sp = 2.6 + Math.min(2.2, (level - 1) * .35);
    bx = W / 2; by = H - 34; vx = (Math.random() < .5 ? -1 : 1) * sp; vy = -sp;
  };

  const newGame = () => {
    score = 0; lives = 3; level = 1; paused = false; over = false;
    padX = (W - padW) / 2;
    makeBricks(); resetBall(); syncHud(); render();
  };

  const render = () => {
    g.fillStyle = "#04060b"; g.fillRect(0, 0, W, H);
    for(const b of bricks){
      if(!b.alive) continue;
      g.fillStyle = b.col;
      g.fillRect(b.x, b.y, b.w, b.h);
    }
    g.fillStyle = "#9cf7ff";
    g.fillRect(padX, H - 16, padW, 7);
    g.fillStyle = "#fff";
    g.beginPath(); g.arc(bx, by, 4.5, 0, Math.PI * 2); g.fill();
    if(over || paused){
      g.fillStyle = "rgba(4,6,11,.68)"; g.fillRect(0, H / 2 - 22, W, 44);
      g.fillStyle = "#8cf5d8"; g.font = "bold 14px monospace"; g.textAlign = "center";
      g.fillText(over ? "GAME OVER - CLICK NEW GAME" : "PAUSED", W / 2, H / 2 + 5);
    }
  };

  const stepPhysics = () => {
    if(moveDir !== 0) padX = Math.max(4, Math.min(W - padW - 4, padX + moveDir * 5.2));
    if(paused || over) return;
    bx += vx; by += vy;
    if(bx < 5){ bx = 5; vx = Math.abs(vx); blip(440); }
    if(bx > W - 5){ bx = W - 5; vx = -Math.abs(vx); blip(440); }
    if(by < 5){ by = 5; vy = Math.abs(vy); blip(520); }
    if(vy > 0 && by >= H - 20 && by <= H - 8 && bx >= padX - 4 && bx <= padX + padW + 4){
      const hitPos = ((bx - (padX + padW / 2)) / (padW / 2));
      vx = Math.max(-4.8, Math.min(4.8, hitPos * 3.8 + vx * .2));
      vy = -Math.abs(vy); by = H - 21; blip(660);
    }
    for(const b of bricks){
      if(!b.alive) continue;
      if(bx + 4 >= b.x && bx - 4 <= b.x + b.w && by + 4 >= b.y && by - 4 <= b.y + b.h){
        b.alive = false; vy = -vy; score += b.pts; blip(780 + b.pts * 4); syncHud();
        break;
      }
    }
    if(bricks.every(b => !b.alive)){
      level++; makeBricks(); resetBall(); syncHud(); blip(980, .14);
    } else if(by > H + 6){
      lives--; blip(190, .16);
      if(lives <= 0){ over = true; } else resetBall();
      syncHud();
    }
  };

  const cleanup = () => {
    if(stop) return;
    stop = true;
    if(raf && typeof cancelAnimationFrame === "function") cancelAnimationFrame(raf);
    raf = 0;
    document.removeEventListener?.("keydown", onKeyDown);
    document.removeEventListener?.("keyup", onKeyUp);
    if(bonusModalCleanup === cleanup) bonusModalCleanup = null;
  };
  resetBonusCleanup(cleanup);

  const onKeyDown = e => {
    if(stop || !$("#ar_cv") || !$("#setup")?.classList.contains("show")){ cleanup(); return; }
    if(isEditableTarget(e.target)) return;
    if(e.key === "ArrowLeft" || e.key === "a" || e.key === "A") moveDir = -1;
    else if(e.key === "ArrowRight" || e.key === "d" || e.key === "D") moveDir = 1;
    else if(e.key === " "){
      e.preventDefault();
      if(over) newGame(); else { paused = !paused; syncHud(); render(); }
    }
  };
  const onKeyUp = e => {
    if(e.key === "ArrowLeft" || e.key === "a" || e.key === "A" || e.key === "ArrowRight" || e.key === "d" || e.key === "D") moveDir = 0;
  };
  document.addEventListener("keydown", onKeyDown);
  document.addEventListener("keyup", onKeyUp);

  cv.onpointermove = e => {
    const r = cv.getBoundingClientRect();
    if(r.width <= 0) return;
    const x = ((e.clientX - r.left) / r.width) * W;
    padX = Math.max(4, Math.min(W - padW - 4, x - padW / 2));
  };

  $("#ar_left").onclick = () => { padX = Math.max(4, padX - 28); render(); };
  $("#ar_right").onclick = () => { padX = Math.min(W - padW - 4, padX + 28); render(); };
  $("#ar_pause").onclick = () => { if(!over){ paused = !paused; syncHud(); render(); } };
  $("#ar_new").onclick = () => { initAudio(); newGame(); };
  $("#cl").onclick = () => { cleanup(); $("#setupBody").innerHTML = ""; $("#setup").classList.remove("show"); };

  const loop = () => {
    if(stop || !$("#ar_cv") || !$("#setup")?.classList.contains("show")){ cleanup(); return; }
    stepPhysics(); render();
    raf = requestAnimationFrame(loop);
  };

  newGame();
  $("#setup").classList.add("show");
  loop();
  notesBtn();
}

/* ================= 1978 Neon Simon Tone Memory ================= */
const SIMON_PADS = [
  { id:"g", lbl:"1", col:"#2ee66b", lit:"#a8ffc4", hz:329.63 },
  { id:"r", lbl:"2", col:"#ff4d5a", lit:"#ffb3ba", hz:261.63 },
  { id:"y", lbl:"3", col:"#ffd147", lit:"#fff0a8", hz:392.00 },
  { id:"b", lbl:"4", col:"#3aa8ff", lit:"#b8e0ff", hz:523.25 }
];

function simonOpen(){
  resetBonusCleanup(null);
  eggFound("SRCH:simon");
  let best = Math.round(clampNum(LS.get("ra_simonbest"), 0, 999, 0));
  $("#setup .h").textContent = "DAYAMP NEON SIMON 1978";
  $("#setupBody").innerHTML = `<div style="background:#0a0b10;color:#eef3ff;border:2px solid #2b3248;padding:8px">
    <div id="sm_hud" style="font:bold 11px monospace;color:#8cf5d8;margin-bottom:8px">ROUND 0 · BEST ${best} · PRESS START</div>
    <div id="sm_pads" style="display:grid;grid-template-columns:1fr 1fr;gap:8px"></div>
    <div class="phbar" style="margin-top:8px">
      <button id="sm_start" style="font-weight:bold">Start</button>
      <button id="sm_strict">Strict: OFF</button>
      <button id="cl">Close</button>
    </div>
    <div id="sm_info" style="font-size:11px;margin-top:4px;color:#9cb4dc">Click quadrants or press keys 1-4. High score persists in ra_simonbest.</div>
  </div>`;

  const box = $("#sm_pads"), btns = [], timers = new Set();
  let seq = [], pos = 0, round = 0, busy = false, strict = false, active = false, stop = false;

  const later = (fn, ms) => {
    const id = setTimeout(() => { timers.delete(id); if(!stop) fn(); }, ms);
    timers.add(id);
    return id;
  };

  const resetTimers = () => { for(const id of timers) clearTimeout(id); timers.clear(); };

  const syncHud = msg => {
    if(round > best){ best = round; LS.set("ra_simonbest", best); }
    if($("#sm_hud")) $("#sm_hud").textContent = `ROUND ${round} · BEST ${best} · ${msg}`;
    if($("#sm_strict")){ $("#sm_strict").textContent = strict ? "Strict: ON" : "Strict: OFF"; $("#sm_strict").classList.toggle("on", strict); }
  };

  const paintPad = (i, lit) => {
    const b = btns[i], p = SIMON_PADS[i];
    if(!b || !p) return;
    b.style.background = lit ? p.lit : p.col;
    b.style.boxShadow = lit ? `0 0 18px ${p.lit}` : "none";
  };

  const tone = (hz, dur = .22) => {
    initAudio();
    const mv = typeof masterVolScale === "function" ? masterVolScale() : 0.7;
    if(!ac || mv <= 0.001) return;
    const t = ac.currentTime + .003, osc = ac.createOscillator(), gn = ac.createGain();
    osc.type = "triangle"; osc.frequency.setValueAtTime(hz, t);
    gn.gain.setValueAtTime(.001, t);
    gn.gain.linearRampToValueAtTime(Math.max(0.001, .16 * mv), t + .012);
    gn.gain.exponentialRampToValueAtTime(.0004, t + dur);
    osc.connect(gn); gn.connect(ac.destination); if(synthBus) gn.connect(synthBus);
    osc.start(t); osc.stop(t + dur + .02);
  };

  const flashPad = (i, ms = 250, hzOverride = 0) => {
    const p = SIMON_PADS[i];
    if(!p) return;
    paintPad(i, true);
    tone(hzOverride || p.hz, ms / 1000);
    later(() => paintPad(i, false), ms);
  };

  const playSeq = () => {
    busy = true; pos = 0; syncHud("WATCH");
    seq.forEach((p, idx) => later(() => flashPad(p, 250), idx * 420 + 180));
    later(() => { busy = false; syncHud("YOUR TURN"); }, seq.length * 420 + 240);
  };

  const startRound = () => {
    resetTimers();
    active = true;
    if(!seq.length){ round = 0; syncHud("START"); }
    seq.push(Math.floor(Math.random() * 4));
    round = seq.length;
    playSeq();
  };

  const handlePad = i => {
    if(busy) return;
    if(!active){ flashPad(i, 180); return; }
    flashPad(i, 210);
    if(i === seq[pos]){
      pos++;
      if(pos >= seq.length){
        busy = true;
        if(round > best){ best = round; LS.set("ra_simonbest", best); }
        syncHud("NICE!");
        later(() => startRound(), 560);
      }
      return;
    }
    busy = true;
    tone(130, .35);
    if(strict){
      seq = []; round = 0; syncHud("WRONG - STRICT RESET");
      later(() => startRound(), 850);
    } else {
      syncHud("WRONG - REPLAYING");
      later(() => playSeq(), 750);
    }
  };

  for(let i = 0; i < SIMON_PADS.length; i++){
    const p = SIMON_PADS[i], b = document.createElement("button");
    b.dataset.p = String(i);
    b.setAttribute("aria-label", "Simon pad " + p.lbl);
    b.textContent = p.lbl;
    b.style.cssText = `height:68px;margin:0;font:bold 20px monospace;color:#0b0d14;background:${p.col};border:2px solid #1e2433;border-radius:4px`;
    b.onclick = () => handlePad(i);
    btns.push(b); box.append(b);
  }

  const onKey = e => {
    if(stop || !$("#sm_pads") || !$("#setup")?.classList.contains("show")){ cleanup(); return; }
    if(e.repeat || e.ctrlKey || e.metaKey || e.altKey || isEditableTarget(e.target)) return;
    if(/^[1-4]$/.test(e.key)) handlePad(+e.key - 1);
  };
  document.addEventListener("keydown", onKey);

  const cleanup = () => {
    if(stop) return;
    stop = true; busy = false; active = false;
    resetTimers();
    document.removeEventListener?.("keydown", onKey);
    if(bonusModalCleanup === cleanup) bonusModalCleanup = null;
  };
  resetBonusCleanup(cleanup);

  $("#sm_strict").onclick = () => { strict = !strict; syncHud(active ? (busy ? "WAIT" : "YOUR TURN") : "PRESS START"); };
  $("#sm_start").onclick = () => { seq = []; round = 0; startRound(); };
  $("#cl").onclick = () => { cleanup(); $("#setupBody").innerHTML = ""; $("#setup").classList.remove("show"); };

  syncHud("PRESS START");
  $("#setup").classList.add("show");
  notesBtn();
}

/* ================= 1979 Neon Snake Arcade ================= */
function snakeOpen(){
  resetBonusCleanup(null);
  eggFound("SRCH:snake");
  let best = Math.round(clampNum(LS.get("ra_snakebest"), 0, 99999, 0));
  const COLS = 20, ROWS = 16, CELL = 16, W = COLS * CELL, H = ROWS * CELL;
  $("#setup .h").textContent = "DAYAMP NEON SNAKE 1979";
  $("#setupBody").innerHTML = `<div style="background:#080b12;color:#dceeff;border:2px solid #2b3248;padding:8px">
    <div id="snk_hud" style="font:bold 11px monospace;color:#5effa8;margin-bottom:6px">SCORE 0 · BEST ${best} · ARROWS OR WASD</div>
    <canvas id="snk_cv" width="${W}" height="${H}" style="width:100%;max-width:${W}px;height:auto;display:block;margin:0 auto 6px;border:1px solid #355070;background:#04060c"></canvas>
    <div class="phbar" style="gap:4px;flex-wrap:wrap">
      <button id="snk_l" aria-label="Turn left">◄</button>
      <button id="snk_u" aria-label="Turn up">▲</button>
      <button id="snk_d" aria-label="Turn down">▼</button>
      <button id="snk_r" aria-label="Turn right">►</button>
      <button id="snk_pause">Pause</button>
      <button id="snk_new" class="on">New Game</button>
      <button id="cl">Close</button>
    </div>
  </div>`;

  const cv = $("#snk_cv"), g = cv.getContext("2d");
  let snake = [], dir = [1, 0], nextDir = [1, 0], food = [14, 8];
  let score = 0, over = false, paused = false, tickIv = 0, stepMs = 135, stop = false;

  const beep = (hz, len = 0.08, wave = "square") => {
    const mv = typeof masterVolScale === "function" ? masterVolScale() : 0.7;
    if(!ac || mv <= 0.001) return;
    const t = ac.currentTime + 0.005, o = ac.createOscillator(), gn = ac.createGain();
    o.type = wave; o.frequency.value = hz;
    gn.gain.setValueAtTime(Math.max(0.001, 0.032 * mv), t); gn.gain.exponentialRampToValueAtTime(0.0004, t + len);
    o.connect(gn); gn.connect(ac.destination); if(synthBus) gn.connect(synthBus);
    o.start(t); o.stop(t + len + 0.015);
  };

  const spawnFood = () => {
    const busy = new Set(snake.map(([x, y]) => x + ":" + y));
    for(let k = 0; k < 400; k++){
      const fx = Math.floor(Math.random() * COLS), fy = Math.floor(Math.random() * ROWS);
      if(!busy.has(fx + ":" + fy)){ food = [fx, fy]; return; }
    }
  };

  const syncHud = () => {
    const h = $("#snk_hud");
    if(h) h.textContent = `SCORE ${score} · BEST ${best} · ${over ? "GAME OVER" : paused ? "PAUSED" : "LIVE"}`;
    const p = $("#snk_pause");
    if(p) p.textContent = paused ? "Resume" : "Pause";
  };

  const render = () => {
    g.fillStyle = "#04060c"; g.fillRect(0, 0, W, H);
    g.strokeStyle = "rgba(94,242,255,.07)"; g.lineWidth = 1;
    for(let x = CELL; x < W; x += CELL){ g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
    for(let y = CELL; y < H; y += CELL){ g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    g.fillStyle = "#ff4d7e";
    g.fillRect(food[0] * CELL + 2, food[1] * CELL + 2, CELL - 4, CELL - 4);
    snake.forEach(([x, y], idx) => {
      g.fillStyle = idx === 0 ? "#ffe36e" : "#5ef2ff";
      g.fillRect(x * CELL + 1, y * CELL + 1, CELL - 2, CELL - 2);
    });
  };

  const setTurn = (dx, dy) => {
    if(dx === -dir[0] && dy === -dir[1]) return;
    nextDir = [dx, dy];
  };

  const restartTimer = () => {
    clearInterval(tickIv);
    tickIv = setInterval(() => {
      if(stop || !$("#snk_cv") || !$("#setup")?.classList.contains("show")){ cleanup(); return; }
      if(paused || over) return;
      dir = nextDir;
      const hx = snake[0][0] + dir[0], hy = snake[0][1] + dir[1];
      if(hx < 0 || hx >= COLS || hy < 0 || hy >= ROWS || snake.some(([x, y]) => x === hx && y === hy)){
        over = true; beep(150, 0.25, "sawtooth"); syncHud(); render(); return;
      }
      snake.unshift([hx, hy]);
      if(hx === food[0] && hy === food[1]){
        score += 10;
        if(score > best){ best = score; LS.set("ra_snakebest", best); }
        beep(587 + Math.min(440, score * 4), 0.08, "triangle");
        spawnFood();
        const wantMs = Math.max(70, 135 - Math.floor(score / 40) * 8);
        if(wantMs !== stepMs){ stepMs = wantMs; restartTimer(); }
      } else {
        snake.pop();
      }
      syncHud(); render();
    }, stepMs);
  };

  const newGame = () => {
    snake = [[8, 8], [7, 8], [6, 8], [5, 8]];
    dir = [1, 0]; nextDir = [1, 0]; score = 0; over = false; paused = false; stepMs = 135;
    spawnFood(); syncHud(); render(); restartTimer();
  };

  const onKey = e => {
    if(stop || !$("#snk_cv") || !$("#setup")?.classList.contains("show")){ cleanup(); return; }
    if(isEditableTarget(e.target)) return;
    if(e.key === "ArrowLeft" || e.key === "a" || e.key === "A"){ e.preventDefault(); setTurn(-1, 0); }
    else if(e.key === "ArrowRight" || e.key === "d" || e.key === "D"){ e.preventDefault(); setTurn(1, 0); }
    else if(e.key === "ArrowUp" || e.key === "w" || e.key === "W"){ e.preventDefault(); setTurn(0, -1); }
    else if(e.key === "ArrowDown" || e.key === "s" || e.key === "S"){ e.preventDefault(); setTurn(0, 1); }
    else if(e.key === "r" || e.key === "R"){ e.preventDefault(); initAudio(); newGame(); }
  };
  document.addEventListener("keydown", onKey, true);

  const cleanup = () => {
    if(stop) return;
    stop = true;
    clearInterval(tickIv); tickIv = 0;
    document.removeEventListener?.("keydown", onKey, true);
    if(bonusModalCleanup === cleanup) bonusModalCleanup = null;
  };
  resetBonusCleanup(cleanup);

  $("#snk_l").onclick = () => setTurn(-1, 0);
  $("#snk_u").onclick = () => setTurn(0, -1);
  $("#snk_d").onclick = () => setTurn(0, 1);
  $("#snk_r").onclick = () => setTurn(1, 0);
  $("#snk_pause").onclick = () => { if(!over){ paused = !paused; syncHud(); } };
  $("#snk_new").onclick = () => { initAudio(); newGame(); };
  $("#cl").onclick = () => { cleanup(); $("#setupBody").innerHTML = ""; $("#setup").classList.remove("show"); };

  newGame();
  $("#setup").classList.add("show");
  notesBtn();
}
