"use strict";
/* DayAmp Retro Interactive Modes: 1983 WOPR NORAD terminal, 1992 2400-baud
 * ANSI Dial-Up BBS ("The Phreak's Lounge"), and 1999 4-channel Cracktro keygen.
 */
/* ================= WOPR / WarGames (1983) companion easter egg =================
   Search 'wargames' or 'joshua': 300-baud acoustic coupler Bell 103 FSK tones, live Sunnyvale war-dialer (feeds unfound
   DayAmp leads into Notes), animated NORAD vector map + warp-speed Tic-Tac-Toe stalemate, and a nice game of chess. */
function warGames(){
  resetBonusCleanup(null);
  $("#setup .h").textContent = "WOPR · NORAD Cheyenne Mountain (1983)";
  let stop = false, raf = 0, timers = [];
  const later = (fn, ms) => { const id = setTimeout(() => { if(!stop && $("#wg_term")) fn(); }, ms); timers.push(id); };
  const stopWork = () => { stop = true; cancelAnimationFrame(raf); raf = 0; timers.forEach(clearTimeout); timers = []; };
  const cleanup = () => { stopWork(); if(bonusModalCleanup === cleanup) bonusModalCleanup = null; };
  resetBonusCleanup(cleanup);
  $("#setupBody").innerHTML = `<div style="background:#050b12;color:#62e6ff;border:2px solid #1d4e66;padding:8px 10px;font:12px/1.45 Consolas,'Courier New',monospace">
    <div id="wg_term" style="min-height:92px;max-height:142px;overflow:auto;white-space:pre-wrap;text-shadow:0 0 6px rgba(80,225,255,.45)"></div>
    <canvas id="wg_cv" width="400" height="156" style="display:none;width:100%;height:156px;margin-top:6px;background:#02070d;border:1px solid #1d4e66"></canvas>
    <div class="phmon" id="ph_mon" style="margin-top:6px"><i></i><span>BELL 103 · 300 BAUD ACOUSTIC COUPLER</span></div>
  </div>
  <div class="phbar" style="margin-top:8px"><button id="wg_dial">War Dial (408-555)</button><button id="wg_gtw">Global Thermonuclear War</button><button id="wg_chess">Chess</button><button id="cl">Disconnect</button></div>`;
  const term = $("#wg_term"), cv = $("#wg_cv"), say = s => { term.textContent += (term.textContent ? "\n" : "") + s; term.scrollTop = term.scrollHeight; };
  /* 300-baud Bell 103 acoustic coupler FSK handshake */
  let t0 = phTone([1270], 0, .18, .022, "BELL 103 · ORIGINATE MARK");
  for(let i = 0; i < 8; i++) t0 = phTone([i % 2 ? 2225 : 2025], t0 + .01, .06, .02, "300 BAUD CARRIER");
  say("CONNECT 300 · SUNNYVALE, CA (408)");
  later(() => say("LOGON: JOSHUA"), 450);
  later(() => say("GREETINGS PROFESSOR FALKEN.\nSHALL WE PLAY A GAME?"), 1050);
  /* 1. Sunnyvale War Dialer: sweeps 408-555-XXXX, finds a carrier + drops a real unfound lead into Notes! */
  $("#wg_dial").onclick = () => { stopWork(); stop = false; cv.style.display = "none"; term.textContent = "IMSAI 8080 WAR DIALER · PREFIX 408-555-XXXX\n-------------------------------------------";
    const base = 3100 + Math.floor(Math.random()*600);
    for(let i = 0; i < 6; i++){
      later(() => { const n = "408-555-" + (base + i); const hit = i === 5;
        phTone(DTMF[String((base + i) % 10)], 0, .06, .025, "WAR DIAL " + n);
        if(!hit) say(n + " ... " + ["VOICE", "NO ANSWER", "BUSY", "VOICE", "FAX"][i % 5]);
        else { phTone([2225], .08, .55, .026, "CARRIER DETECTED · 300 BAUD");
          const l = leadPick(["blue", "beige", "box", "red"]);
          say(n + " ... *** CARRIER DETECTED (300 BAUD) ***");
          say(l ? "BBS CAPTURE: " + l.op + " (saved to Notes)" : "BBS CAPTURE: WOPR BACKDOOR OPEN · ALL LEADS LOGGED.");
          notesBtn(); } }, i*420); } };
  /* 2. Global Thermonuclear War: live NORAD neon vector map + warp-speed Tic-Tac-Toe stalemate */
  $("#wg_gtw").onclick = () => { stopWork(); stop = false; cv.style.display = "block"; term.textContent = "DEFCON 5 · PRIMARY TARGETS SELECTED\nLAUNCHING SIMULATION…";
    const g = cv.getContext("2d"), W = cv.width, H = cv.height, start = performance.now();
    const arcs = [[78,72,308,58],[94,88,332,68],[114,68,292,50],[310,60,92,76],[336,70,74,84],[290,52,118,86]];
    const draw = now => { if(stop || !$("#wg_cv")) return; const u = (now - start)/1000;
      g.fillStyle = "#02070d"; g.fillRect(0, 0, W, H);
      g.strokeStyle = "rgba(60,210,255,.14)"; g.lineWidth = 1;
      for(let x = 20; x < W; x += 25){ g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
      for(let y = 20; y < H; y += 25){ g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
      if(u < 4.2){   /* NORAD missile arcs */
        const def = Math.max(1, 5 - Math.floor(u*1.1));
        g.strokeStyle = "#38d8ff"; g.lineWidth = 1.4;
        /* stylized continents */
        g.beginPath(); g.moveTo(32,54); g.lineTo(132,46); g.lineTo(126,96); g.lineTo(84,112); g.lineTo(44,86); g.closePath(); g.stroke();
        g.beginPath(); g.moveTo(256,42); g.lineTo(366,46); g.lineTo(356,94); g.lineTo(278,90); g.lineTo(246,66); g.closePath(); g.stroke();
        const prog = Math.min(1, u/3.4);
        arcs.forEach(([x0,y0,x1,y1], i) => { const p = Math.max(0, Math.min(1, prog*1.35 - i*.08)); if(p <= 0) return;
          g.strokeStyle = i < 3 ? "#52f0ff" : "#ff4666"; g.lineWidth = 1.8; g.beginPath();
          for(let k = 0; k <= 24; k++){ const s = k/24*p, x = x0 + (x1 - x0)*s, y = y0 + (y1 - y0)*s - Math.sin(s*Math.PI)*(34 + (i % 3)*12); k ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); });
        g.fillStyle = def === 1 ? "#ff3858" : "#62e6ff"; g.font = "bold 12px monospace"; g.fillText("NORAD · DEFCON " + def, 10, 16);
      } else {   /* warp-speed Tic-Tac-Toe 1-player vs 0-player learning loop */
        const tt = u - 4.2, bx = W/2 - 48, by = 22, sz = 32;
        g.strokeStyle = "#62e6ff"; g.lineWidth = 2;
        for(const o of [1, 2]){ g.beginPath(); g.moveTo(bx + o*sz, by); g.lineTo(bx + o*sz, by + sz*3); g.moveTo(bx, by + o*sz); g.lineTo(bx + sz*3, by + o*sz); g.stroke(); }
        const step = Math.floor(tt*10), pat = ["X","O","X","X","O","O","O","X","X"];
        g.font = "bold 20px monospace"; g.textAlign = "center"; g.textBaseline = "middle";
        for(let i = 0; i < Math.min(9, step % 10 + 1); i++){ const ch = pat[(i + Math.floor(step/10)) % 9];
          g.fillStyle = ch === "X" ? "#62e6ff" : "#ff6b88"; g.fillText(ch, bx + (i % 3)*sz + sz/2, by + Math.floor(i/3)*sz + sz/2); }
        g.textAlign = "left"; g.textBaseline = "alphabetic";
        g.fillStyle = "#ffe066"; g.font = "bold 11px monospace"; g.fillText("WINNER: NONE · ITERATION " + Math.min(999, Math.floor(tt*140)), 10, H - 8);
      }
      if(u < 7.6) raf = requestAnimationFrame(draw); };
    raf = requestAnimationFrame(draw);
    later(() => { phTone([880], 0, .14, .022, "DEFCON 1 ALERT"); say("DEFCON 1 · RUNNING 0-PLAYER TIC-TAC-TOE…"); }, 2200);
    later(() => { say("WINNER: NONE.\nA STRANGE GAME. THE ONLY WINNING MOVE IS NOT TO PLAY.\nHOW ABOUT A NICE GAME OF CHESS?");
      if(tok) eggPlay([["Everybody Wants to Rule the World", "Tears For Fears"], ["99 Luftballons", "Nena"]]); }, 5200); };
  /* 3. Chess: One Night in Bangkok + nod to Silver Box AUTOVON */
  $("#wg_chess").onclick = () => { stopWork(); stop = false; cv.style.display = "none"; term.textContent = "FINE. I WILL PLAY WHITE.\n1. e4 e5  2. Nf3 Nc6  3. Bb5 a6";
    say("AUTOVON PRECEDENCE STANDING BY: SEARCH silverbox FOR THE 1633 Hz PAD."); leadHear("SRCH:silverbox"); notesBtn();
    if(tok) eggPlay(["One Night In Bangkok", "Murray Head"]); };
  $("#cl").onclick = () => { cleanup(); $("#setupBody").innerHTML = ""; $("#setup").classList.remove("show"); };
  $("#setup").classList.add("show"); notesBtn();
}
/* ================= 1992 ANSI Dial-Up BBS ("The Phreak's Lounge · 2400 Baud") =================
   Inspired by WezTerm retro CRT schemes & classic textfiles.com phreak zines. Seven original 80-column .TXT articles
   (each wiring real Bell System history to DayAmp's phone boxes & Notes), a Tone Ear-Test Door Game, 4-node Who's
   Online + downloadable DAYAMP.NFO, live CRT scheme switcher, and keyboard hotkeys. */
const BBS_SCHEMES = [
  { name:"HaX0R_GR33N", bg:"#040b06", fg:"#5cff8a", hi:"#c4ffd6", acc:"#ffe066", dim:"#267844", bdr:"#1d6836" },
  { name:"IC_Orange_PPL", bg:"#0d0702", fg:"#ffb244", hi:"#ffe6b0", acc:"#ff6633", dim:"#8a5216", bdr:"#7a4812" },
  { name:"Borland", bg:"#00005c", fg:"#d8e4ff", hi:"#ffffff", acc:"#ffe84a", dim:"#6a88d8", bdr:"#3868d8" },
  { name:"C64", bg:"#241c78", fg:"#8c84ff", hi:"#dcd8ff", acc:"#6ef2e6", dim:"#5c54b8", bdr:"#6e66d8" },
  { name:"ENCOM", bg:"#030b12", fg:"#52e4ff", hi:"#d8f8ff", acc:"#ff5ec8", dim:"#246d88", bdr:"#1d5870" },
  { name:"Rose Pine", bg:"#191724", fg:"#e0def4", hi:"#ffffff", acc:"#f6c177", dim:"#908caa", bdr:"#44415a" }
];
const BBS_QUOTES = [
  "\"2400 city / 9600 highway.\" -- BBS tagline",
  "\"Busy signal at 2 AM meant the board was good.\" -- 1991",
  "\"Drop your carrier... we have you surrounded!\" -- SysOp",
  "\"What's this loose cable doin' #%*#-4@@% NO CARRIER\"",
  "\"Life is too short to learn Z-Modem!\" -- Node 2",
  "\"Support your local SysOp. Call 411 or KP 141 ST.\"",
  "\"This is our world now... the beauty of the baud.\"",
  "\"Jimi Hendrix's modem was a Purple Hayes.\""
];
const BBS_TXT = [
  { file:"BLUEBOX.TXT", title:"Anatomy of a 4A Crossbar Trunk (2600 Hz & BSTJ 1960)", leads:["BLUE:141","BLUE:101"], body:
`============================================================================
  FILE: BLUEBOX.TXT   |   SECTION: PHREAK / BELL SYSTEM   |   REV: 1991.04
============================================================================

Before SS7 moved call control onto a separate packet network, North America's
long-distance trunks spoke in-band — on the exact same copper voice channel
you talked into.

1. SEIZING THE TRUNK (2600 Hz)
   An idle toll trunk carried a steady 2600 Hz single-frequency (SF) tone.
   When a call connected, the tone dropped. Send a clean ~1-second blast of
   2600 Hz down an active toll trunk and the far switch assumed you hung up,
   dropped the remote leg, and answered back with a mechanical relay click
   and a crisp 140 ms "wink-kerchunk" — handing you a fresh toll register.

2. MULTIFREQUENCY (MF) OPERATOR PAIRS
   Bell published every operator frequency in the November 1960 Bell System
   Technical Journal. Each digit is 2-of-6 tones (700, 900, 1100, 1300,
   1500, 1700 Hz), wrapped between KP (Key Pulse: 1100+1700) and ST (Start:
   1500+1700):

      KP + 101 + ST   ->  Toll Testboard (the live CO patch bay techs)
      KP + 121 + ST   ->  Inward Operator (she thinks you're a switchboard)
      KP + 131 + ST   ->  Long-Distance Directory Assistance
      KP + 141 + ST   ->  Rate & Route Operator (3-inch routing binders!)
      KP + 181 + ST   ->  Toll Station / Coin Refund Operator
      KP + 11511 + ST ->  1960 BSTJ Special Conference Operator

3. FIELD NOTES FROM THE MARGINS
   - Vancouver (604) hid an unused test line at 2111 where phreaks from both
     coasts met at midnight.
   - Northern Minnesota (218, Wawina) kept the last 2600-listening trunk in
     the lower 48 alive all the way until June 15, 2006.
   - Dial KP + a 4-digit year + ST in DayAmp's Blue Box and watch the Chrono
     Tuner swing straight to that year.

[EOF -- Read TESTLINE.TXT next, or pulse KP 141 ST on the Little Blue Box]` },
  { file:"TESTLINE.TXT", title:"Central Office Test Lines & ANAC Readback Guide", leads:["BLUE:1004","BLUE:1008","BEIGE:18004444444"], body:
`============================================================================
  FILE: TESTLINE.TXT   |   SECTION: CENTRAL OFFICE TECH   |   REV: 1992.01
============================================================================

Every Bell central office kept a quiet row of four-digit maintenance lines
for linemen and toll testboard crews. Half the thrill of a "phone trip" was
mapping which test lines still answered in each exchange.

  [1004]  BELL 1004 Hz MILLIWATT REFERENCE (0 dBm)
          Originally 1000 Hz on analog carrier. When digital T1 arrived at
          an 8000 Hz sample rate, 1000 divided 8000 evenly — so a pure
          1000 Hz sine landed on the same 8 sample values forever and hid
          codec distortion. Bell shifted the standard to 1004 Hz so the
          wave walked across every quantization step. (Also 555-0011 locally.)

  [1002]  QUIET TERMINATION
          A balanced 600-ohm resistor inside the switch. Dead silent on
          purpose so a tech could listen for 60 Hz power hum or crosstalk.

  [1008]  3-TONE TRANSMISSION SWEEP (404 / 1004 / 2804 Hz)
          Low, reference, and high slope check across long-distance trunks.

  [105 / 106]  LOOP-AROUND TEST PAIR
          High side (105) and low side (106) bridged together in the office.
          Long before conference bridges, two phreaks dialed opposite halves
          of a sleepy rural loop-around and talked all night for free.

  [ANAC — AUTOMATIC NUMBER ANNOUNCEMENT CIRCUIT]
          Clip a lineman's beige box onto an unmarked pair and you need to
          know whose line you're on. In NYC, dial 958. Anywhere in the US,
          MCI's legendary 1-800-444-4444 read your own number straight back.

[EOF -- Try KP 1004 ST, KP 1008 ST, or 1-800-444-4444 on the Beige Box]` },
  { file:"OVERSEAS.TXT", title:"Crossing Oceans on CCITT No. 5 (2400+2600 & KP2)", leads:["BLUE:ccitt5","BLUE:44","BLUE:81"], body:
`============================================================================
  FILE: OVERSEAS.TXT   |   SECTION: INTL GATEWAYS         |   REV: 1991.11
============================================================================

Domestic North American trunks seized on 2600 Hz alone. Submarine cables
and satellite gateways ran CCITT Signaling System No. 5, which used a dual
clear-forward tone — 2400 Hz + 2600 Hz together — and opened the overseas
register with KP2 (1300 + 1700 Hz).

Every country sounded completely different the moment the call started
ringing — you could tell where you landed without hearing a single word:

   [44]  UNITED KINGDOM (London Gateway)
         Classic British double-ringback (400+450 Hz, brrr-brrr... pause),
         plus the BBC Greenwich time pips at the top of the hour.

   [81]  JAPAN (Tokyo International Tandem)
         400 Hz ringback modulated with a distinct 16 Hz warble.

   [61]  AUSTRALIA (Sydney Gateway)
         Australian double-ring (400+425 Hz). Seventies phreaks traded
         open 011-61 loops like baseball cards.

   [39]  ITALY (Rome / Vatican)
         Steady 425 Hz European ringback. Legend has it Wozniak boxed all
         the way to the Vatican, introduced himself as Henry Kissinger,
         and was told the Pope was asleep.

[EOF -- On the Blue Box: click 2400+2600, then KP2 + 44 / 81 / 61 / 39 + ST]` },
  { file:"COINSBOX.TXT", title:"Red Box, Green Box & the 6.5536 MHz Crystal Mod", leads:["SRCH:redbox","SRCH:greenbox","RED:40c"], body:
`============================================================================
  FILE: COINSBOX.TXT   |   SECTION: PAYPHONE HARDWARE     |   REV: 1993.02
============================================================================

Bell's Automated Coin Toll Service (ACTS) let a payphone tell the toll
office how much change you dropped by chirping 1700 + 2200 Hz tones:

   Nickel   (5c)  ->  1 pulse  (66 ms)
   Dime    (10c)  ->  2 pulses (66 ms on / 66 ms off)
   Quarter (25c)  ->  5 rapid pulses (33 ms on / 33 ms off)

THE RADIO SHACK 43-141 CRYSTAL SWAP
   A standard pocket DTMF tone dialer ran on a 3.5795 MHz NTSC colorburst
   crystal. Solder out that crystal and drop in a 6.5536 MHz crystal, and
   the '*' button suddenly shifted right onto 1700 + 2200 Hz — turning a
   $20 Radio Shack gadget into a pocket Red Box.

THE OTHER SIDE OF THE WIRE: GREEN BOX
   Where a Red Box pretended to be the payphone talking to the operator,
   a Green Box pretended to be the operator talking back to the payphone:
     - 900+1500 Hz wink -> 700+1100 Hz  = COIN COLLECT (drop into vault)
     - 900+1500 Hz wink -> 1100+1700 Hz = COIN RETURN  (clink into chute!)
     - 900+1500 Hz wink -> 700+1700 Hz  = RINGBACK     (ring booth bell)

TIP: On DayAmp's Red Box, try depositing exactly 40c or 15c. On the Green
Box, Coin Return wipes unpaid 1-900 bills (or hit it 3x for a jackpot).

[EOF -- Search redbox or greenbox]` },
  { file:"AUTOVON.TXT", title:"The Hidden 1633 Hz Fourth Column (Silver Box)", leads:["SRCH:silverbox","SRCH:wargames"], body:
`============================================================================
  FILE: AUTOVON.TXT   |   SECTION: MILITARY SWITCHING     |   REV: 1990.08
============================================================================

Pop open almost any 1970s or 1980s Touch-Tone phone and look at the DTMF
chip's pinout. The keypad has 3 columns (1209, 1336, 1477 Hz), yet the
silicon always supported a FOURTH column at 1633 Hz:

      [A]  697 + 1633 Hz  ->  FLASH OVERRIDE  (Joint Chiefs / President)
      [B]  770 + 1633 Hz  ->  FLASH           (Urgent command circuit)
      [C]  852 + 1633 Hz  ->  IMMEDIATE       (Tactical priority)
      [D]  941 + 1633 Hz  ->  PRIORITY        (Beats routine traffic)

Civilian phones simply left those four buttons covered under molded plastic.
Military AUTOVON sets painted them red so a Flash Override could drop lower-
priority calls off a saturated trunk in milliseconds — playing a sharp
preemption tone to the unlucky caller getting bumped.

Adding four micro-switches to expose 1633 Hz turned any ordinary handset
into a Silver Box.

TIP: Search silverbox (or toggle "+ A-D" on the Beige Box). On the Silver
Box, punch in a 3-digit area code then press A to preempt that city's line
— or press A alone for a Flash Override nod to Cheyenne Mountain (joshua).

[EOF -- Search silverbox or wargames]` },
  { file:"DIAL90S.TXT", title:"Numbers Everybody Dialed Before the Web (1981-99)", leads:["BEIGE:7773456","BEIGE:2027621401","BEIGE:18005558355"], body:
`============================================================================
  FILE: DIAL90S.TXT   |   SECTION: TELEPHONE AMERICANA    |   REV: 1999.09
============================================================================

Before everybody carried a glass rectangle in their pocket, information
lived at the other end of a seven- or ten-digit number:

  767-2676 (POPCORN)  -> Local time and temperature at the tone.
  202-762-1401        -> U.S. Naval Observatory Master Clock (live UTC).
  777-3456 (777-FILM) -> Moviefone! Spell the first 3 letters of a movie.
  1-800-555-8355      -> Tellme (1999): voice portal for weather & stocks.
  1-800-827-6364      -> 28.8k dial-up carrier. Welcome, you've got mail.
  1-800-CALL-ATT      -> The 90s collect-call wars (vs 1-800-COLLECT).
  1-900-PSYCHIC       -> $3.99/min (watch your Red Box bill!).
  555-0199            -> Only 555-0100 to 555-0199 are actually fictional.
  143 / 07734         -> Classic 90s pager codes (read 07734 upside down).

And yes — you can type almost any of these (or song numbers like 867-5309)
straight into DayAmp's search bar to pop the Beige Box and dial them live.

[EOF -- Try typing 777-FILM or 202-762-1401 in the search box]` },
  { file:"FINEARTS.TXT", title:"Fine Arts 13, Phone Trips & textfiles.com", leads:["SRCH:evandoorbell","SRCH:keygen"], body:
`============================================================================
  FILE: FINEARTS.TXT   |   SECTION: ARCHIVE & HISTORY     |   REV: 1994.06
============================================================================

In the early 1960s, a circle of Harvard students mapped the Bell System's
toll switching hierarchy by ear and kept their findings in a 121-page
notebook disguised under the cover label "Fine Arts 13".

From 1964 to 1970, AT&T's Project Greenstar quietly taped over a million
suspect toll calls. Meanwhile, teenagers like Evan Doorbell recorded
hundreds of hours of real step-by-step switches, tandem clicks, operator
intercepts, and strange regional ringbacks — calling them "phone trips".

When home modems arrived in the 1980s, all of that lore migrated onto
single-line dial-up BBSes as plain 80-column ASCII .TXT files, preserved
today by Jason Scott's monumental archive at textfiles.com.

That is why DayAmp's pocket notebook inside every phone box is called
FINE ARTS 13 — every tip you hear from 141, 411, payphone graffiti, WOPR,
or this BBS gets scribbled there until you dial it.

PS: Somebody left a 1999 cracktro chiptune in the warez dir. Search keygen.

[EOF -- Thank you for calling The Phreak's Lounge BBS]` },
  { file:"JOYBUBL.TXT", title:"Joybubbles, the Blind Phreaks & the 2600 Hz Whistle", leads:["SRCH:bluebox","SRCH:phreak"], body:
`============================================================================
  FILE: JOYBUBL.TXT   |   SECTION: ORAL HISTORY           |   REV: 1994.09
============================================================================

Long before computers or printed blueprints reached the hobby, the earliest
phone phreaks discovered the switching machine with absolute pitch.

1. JOE ENGRESSIA (JOYBUBBLES, 1949-2007)
   Blind from birth and raised with perfect pitch, seven-year-old Joe noticed
   that humming or whistling a clean fourth-octave E (2600 Hz) during a toll
   recording caused the trunk line to drop with a sharp click. Years later at
   the University of South Florida, students paid him to unlock free calls as
   "The Whistler" until AT&T caught on.

2. CAP'N CRUNCH (JOHN DRAPER)
   Blind phreaks Joe Engressia and Denny Teresi introduced engineer John
   Draper in the late 1960s to the free plastic bosun's whistle packed inside
   boxes of Cap'n Crunch cereal - which blew right around 2600 Hz straight out
   of the box.

3. TAP (YIPL) TO 2600 MAGAZINE
   Abbe Hoffman and Al Bell launched YIPL (Youth International Party Line)
   in 1971, renamed TAP (Technological American Party) in 1973. A decade later,
   Emmanuel Goldstein launched 2600: The Hacker Quarterly in January 1984.

[EOF -- Search bluebox or phreak for the Bell System Phreak Archive]` },
  { file:"COLORBOX.TXT", title:"The Rainbow of Boxes (Black, Mute, Beige, Silver, Aqua)", leads:["SRCH:blackbox","SRCH:beigebox"], body:
`============================================================================
  FILE: COLORBOX.TXT  |   SECTION: HARDWARE SCHEMATICS    |   REV: 1992.07
============================================================================

Everybody knows the Blue Box (2600+MF) and Red Box (1700+2200 coin tones),
but phreaks named dozens of circuit hacks by the radio-shack project box:

  BLACK BOX   A 1.8 kOhm resistor (often with a 10 uF capacitor or Zener) across
              the receiver so going off-hook held DC loop voltage near 36V
              instead of dropping below 12V - preventing the calling party's
              billing relay from tripping on short calls.

  MUTE BOX    Published by Ramparts magazine in June 1972 (causing the issue
              to be pulled). Muted reverse-battery answer supervision.

  CLEAR BOX   Acoustically coupled a 1633+941 Hz receiver over Fortress phone
              handsets on older post-pay payphones.

  CHEESE BOX  Bridged two local lines together to build a DIY diverter.

  AQUA BOX    Drained DC line current slightly to spoof FBI Trap-and-Trace gear.

  WHITE BOX   Portable keypad DTMF tone crystal generator (battery powered).

[EOF -- Search blackbox for DayAmp's DC Loop Voltage Simulator!]` },
  { file:"TANDEM.TXT", title:"Bell 5-Tier Switching Hierarchy, ESS & End of In-Band", leads:["BLUE:C11","SRCH:phreak"], body:
`============================================================================
  FILE: TANDEM.TXT    |   SECTION: SWITCHING TOPOLOGY     |   REV: 1993.05
============================================================================

Before optical fiber and out-of-band SS7, a coast-to-coast call stepped up
and down a strict 5-class Bell System switching pyramid:

   Class 1: Regional Center (10 across US/Canada, e.g. White Plains, Wayne)
   Class 2: Sectional Center
   Class 3: Primary Center
   Class 4: Toll Center / Toll Point (4A Crossbar, 2600 Hz + MF)
   Class 5: End Office (Local Step-by-Step / 1ESS / 5ESS -> your twisted pair)

Each Class-4 trunk carried both your voice and the control tones (2600 Hz
supervisory SF domestic, 2400+2600 Hz CCITT #5 + KP2/C11/C12 overseas).

WHY IT ENDED: CCIS (1976) and SS7 moved signaling onto a physically separate
packet network. With out-of-band CCS7, an office switch no longer listened
inside your voice band - until the last lonely 2600-listening trunk in
Wawina, Minnesota (218) was retired on June 15, 2006.

[EOF -- Try 2400+2600 + KP2 + C11 + 33 + ST on the Blue Box!]` }
];
const BBS_TONE_QUIZ = [
  { name:"2600 Hz Idle Trunk Seize", play:() => phWink(false) },
  { name:"1004 Hz Bell Milliwatt Test Line", play:() => phTone([1004], 0, 1.4, .026, "MYSTERY TONE") },
  { name:"Red Box Quarter (1700+2200 Hz x5)", play:() => { let t = ac ? ac.currentTime : 0; for(let i = 0; i < 5; i++) t = phTone([1700, 2200], t, .033, .032, "MYSTERY TONE") + .033; } },
  { name:"SIT Intercept (914 -> 1371 -> 1777 Hz)", play:() => phSit() },
  { name:"UK Double-Ringback (400+450 Hz)", play:() => phRing("uk") },
  { name:"AUTOVON Flash Override (697+1633 Hz)", play:() => { let t = phTone(DTMF.A, 0, .24, .034, "MYSTERY TONE"); phTone([440, 620], t + .08, .3, .025, "MYSTERY TONE"); } },
  { name:"Green Box Coin Return (Wink -> 1100+1700)", play:() => { let t = phTone([900, 1500], 0, .09, .03, "MYSTERY TONE"); phTone([1100, 1700], t + .04, .45, .03, "MYSTERY TONE"); } },
  { name:"300-Baud Bell 103 Modem Carrier", play:() => { let t = 0; for(let i = 0; i < 10; i++) t = phTone([i % 2 ? 2225 : 2025], t + .01, .055, .02, "MYSTERY TONE"); } },
  { name:"CCITT #5 Overseas Seize (2400+2600 Hz)", play:() => phWink(true) },
  { name:"Off-Hook Receiver Howler (ROH 4-Tone)", play:() => phTone([1400, 2060, 2450, 2600], 0, 1.1, .022, "MYSTERY TONE") }
];
let bbsSchemeI = Math.floor(Math.random()*BBS_SCHEMES.length);
function bbsOpen(){
  resetBonusCleanup(null);
  $("#setup .h").textContent = "THE PHREAK'S LOUNGE BBS · 2400/9600 BAUD · NODE 3";
  let view = "main", score = 0, qCur = null;
  const sc = () => BBS_SCHEMES[bbsSchemeI % BBS_SCHEMES.length];
  $("#setupBody").innerHTML = `<div id="bbs_wrap" style="border:2px solid;padding:8px 10px;font:12px/1.38 Consolas,'Courier New',monospace">
    <div id="bbs_top" style="display:flex;justify-content:space-between;font-size:11px;margin-bottom:6px;padding-bottom:4px;border-bottom:1px dashed"></div>
    <pre id="bbs_scr" style="margin:0;height:288px;overflow:auto;white-space:pre-wrap;font:inherit"></pre>
    <div id="bbs_sub" style="display:flex;flex-wrap:wrap;gap:5px;margin-top:8px"></div>
    <div class="phmon" id="ph_mon" style="margin-top:6px"><i></i><span>CONNECT 2400/MNP5 · ANSI-BBS EMULATION</span></div>
  </div>
  <div class="phbar" style="margin-top:8px">
    <button id="bbs_m">[M] Main</button><button id="bbs_t">[T] Textfiles (${BBS_TXT.length})</button><button id="bbs_g">[G] Tone Door Game</button><button id="bbs_w">[W] Who's Online</button><button id="bbs_c">[C] Scheme</button><button id="cl">[Q] Logoff</button>
  </div>`;
  const wrap = $("#bbs_wrap"), top = $("#bbs_top"), scr = $("#bbs_scr"), sub = $("#bbs_sub");
  const paintScheme = () => { const s = sc();
    wrap.style.background = s.bg; wrap.style.color = s.fg; wrap.style.borderColor = s.bdr;
    top.style.color = s.acc; top.style.borderBottomColor = s.dim;
    top.innerHTML = `<span>NODE 3 · 2400 BAUD · ANSI</span><span>SCHEME: ${s.name} · SCORE: ${score}</span>`; };
  const setSub = btns => { sub.textContent = ""; for(const [lbl, fn] of btns){ const b = document.createElement("button"); b.textContent = lbl; b.onclick = fn; sub.append(b); } };
  const mainScreen = () => { view = "main"; paintScheme();
    const q = BBS_QUOTES[Math.floor(Math.random()*BBS_QUOTES.length)];
    scr.textContent =
`╔══════════════════════════════════════════════════════════════════════════╗
║   _____ _  _ ___   ___ _  _ ___ ___   _   _  __ / ___   _    ___  _   _  ║
║  |_   _| || | __| | _ \\ || | _ \\ __| /_\\ | |/ /( / __| | |  / _ \\| | | | ║
║    | | | __ | _|  |  _/ __ |   / _| / _ \\| ' <   \\__ \\ | |_| (_) | |_| | ║
║    |_| |_||_|___| |_| |_||_|_|_\\___/_/ \\_\\_|\\_\\  |___/ |____\\___/ \\___/  ║
║             DAYAMP DIAL-UP BBS  ·  SYSOP: D  ·  EST. 1992               ║
╚══════════════════════════════════════════════════════════════════════════╝

  Welcome back, caller. You are on Node 3 (V.32bis · 9600 bps · 8-N-1).

    [T]  Textfile Library   -- ${BBS_TXT.length} original 80-col phreak & Bell System .TXTs
    [G]  Tone Ear-Test      -- Door game: ID real Bell tones, earn leads
    [W]  Who's Online / NFO -- Active dial-up nodes + download DAYAMP.NFO
    [C]  CRT Color Scheme   -- Cycle retro palettes (${BBS_SCHEMES.map(x => x.name).join(" / ")})
    [Q]  Logoff             -- Drop carrier (+++ATH0)

  External Archive: textfiles.com (100,000+ real historical BBS files)

  ${q}`;
    setSub([["Browse Textfiles", txtList], ["Play Tone Door Game", quizNext], ["Open textfiles.com ↗", () => window.open("http://textfiles.com/phreak/", "_blank", "noopener")]]); };
  const txtList = () => { view = "txtlist"; paintScheme();
    scr.textContent = "╔══════════════════════════════════════════════════════════════════════════╗\n║                     TEXTFILE LIBRARY · /PHREAK/*.TXT                     ║\n╚══════════════════════════════════════════════════════════════════════════╝\n\n" +
      BBS_TXT.map((f, i) => `  [${i === 9 ? 0 : i + 1}]  ${f.file.padEnd(15)} ${f.title}`).join("\n") +
      "\n\n  Pick a file below (or press 1-9, 0) to read. Reading files logs leads into\n  your Fine Arts 13 Notes automatically.\n\n  Want thousands of real 1980s-90s files? Visit textfiles.com/phreak/ ↗";
    setSub([...BBS_TXT.map((f, i) => [`[${i === 9 ? 0 : i + 1}] ${f.file}`, () => txtRead(i)]), ["textfiles.com ↗", () => window.open("http://textfiles.com/phreak/", "_blank", "noopener")]]); };
  const txtRead = i => { const f = BBS_TXT[i]; if(!f) return; view = "txt"; paintScheme();
    scr.textContent = f.body; scr.scrollTop = 0;
    for(const k of f.leads) leadHear(k);
    setSub([["← All Textfiles", txtList], ...(i + 1 < BBS_TXT.length ? [[`Next: ${BBS_TXT[i + 1].file} →`, () => txtRead(i + 1)]] : []), ["Download .TXT", () => {
      const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([f.body], { type:"text/plain" })); a.download = f.file; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }]]); };
  const quizNext = () => { view = "quiz"; paintScheme();
    const idx = Math.floor(Math.random()*BBS_TONE_QUIZ.length); qCur = BBS_TONE_QUIZ[idx];
    const opts = [qCur]; while(opts.length < 4){ const cand = BBS_TONE_QUIZ[Math.floor(Math.random()*BBS_TONE_QUIZ.length)]; if(!opts.includes(cand)) opts.push(cand); }
    opts.sort(() => Math.random() - .5);
    scr.textContent =
`╔══════════════════════════════════════════════════════════════════════════╗
║                DOOR GAME: BELL SYSTEM TONE EAR-TEST                      ║
╚══════════════════════════════════════════════════════════════════════════╝

  Listening on trunk... Identify the signal you just heard!
  Correct answers earn +100 SysOp points and unlock a fresh lead in Notes.

  Score: ${score}`;
    qCur.play();
    setSub([["🔊 Replay Tone", () => qCur.play()], ...opts.map(o => [o.name, () => {
      if(o === qCur){ score += 100; paintScheme(); const l = leadPick(["blue", "beige", "test", "intl", "red", "box"]);
        scr.textContent += "\n\n  *** CORRECT! (+100 PTS) — " + o.name + " ***" + (l ? "\n  SYSOP BONUS LEAD: " + l.op + "\n  (Saved to Fine Arts 13 Notes!)" : "\n  You have already uncovered every lead on this board!");
        setSub([["Next Tone →", quizNext], ["Main Menu", mainScreen]]); }
      else { phReorder(); scr.textContent += "\n\n  [WRONG] That was: " + qCur.name + ". Try another trunk!"; setSub([["Next Tone →", quizNext], ["Main Menu", mainScreen]]); } }])]); };
  const whosOnline = () => { view = "who"; paintScheme();
    const nfo =
`===========================================================================
   DAYAMP.NFO  ::  THE PHREAK'S LOUNGE BBS  ::  NODE 3  ::  9600/V.32bis
===========================================================================
  SysOp .........: D
  Boards ........: Blue / Beige / Red / Silver / Green / Black / WOPR / Archive
  Found .........: ${foundCount()[0]} / ${foundCount()[1]} secrets on this browser
  Notes .........: ${notesGet().length} Fine Arts 13 leads logged
  Greetz ........: Ward Christensen & Randy Suess (CBBS '78), Bill Acker,
                   Cheshire Catalyst, Susan Thunder, Evan Doorbell,
                   Chuck Forsberg (ZMODEM), Jason Scott (textfiles.com),
                   Ryan Geiss (MilkDrop), Jordan Eldredge (Webamp)
===========================================================================`;
    scr.textContent =
`╔══════════════════════════════════════════════════════════════════════════╗
║                       WHO'S ONLINE · 4-NODE HUNT GROUP                   ║
╚══════════════════════════════════════════════════════════════════════════╝

  NODE  HANDLE            BAUD        ACTIVITY
  ----  ----------------  ----------  ------------------------------------
   01   AcidBurn          14400/V32b  Uploading gibson2shell_poc.mp4
   02   BillFromNY         2400/MNP5  Mapping 4A Crossbar routes (KP 141)
   03   YOU (Caller)       9600/V32b  Browsing The Phreak's Lounge BBS
   04   Ward_CBBS78         300/B103  Testing XMODEM checksums in Chicago

${nfo}`;
    setSub([["Download DAYAMP.NFO", () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([nfo], { type:"text/plain" })); a.download = "DAYAMP.NFO"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }], ["Main Menu", mainScreen]]); };
  /* 2400-baud modem greeting burst */
  let t0 = phTone([2100], 0, .28, .018, "2400 BAUD ANSWER TONE");
  for(let i = 0; i < 6; i++) t0 = phTone(i % 2 ? [1200, 2400] : [1650, 1850], t0 + .01, .055, .016, "CONNECT 2400/MNP5");
  $("#bbs_m").onclick = mainScreen; $("#bbs_t").onclick = txtList; $("#bbs_g").onclick = quizNext; $("#bbs_w").onclick = whosOnline;
  $("#bbs_c").onclick = () => { bbsSchemeI = (bbsSchemeI + 1) % BBS_SCHEMES.length; paintScheme(); };
  const onKey = e => {
    if(!$("#bbs_scr") || !$("#setup")?.classList.contains("show")){ removeEventListener("keydown", onKey); return; }
    if(isEditableTarget(e.target) || e.ctrlKey || e.metaKey) return;
    const k = e.key.toLowerCase();
    if(k === "m") mainScreen(); else if(k === "t") txtList(); else if(k === "g") quizNext(); else if(k === "w") whosOnline();
    else if(k === "c" || (e.altKey && k === "r")){ e.preventDefault(); bbsSchemeI = (bbsSchemeI + 1) % BBS_SCHEMES.length; paintScheme(); }
    else if(k === "q") $("#cl").click();
    else if(view === "txtlist" && /^[0-9]$/.test(k)){ const idx = k === "0" ? 9 : +k - 1; if(idx < BBS_TXT.length) txtRead(idx); } };
  const cleanup = () => { removeEventListener("keydown", onKey); if(bonusModalCleanup === cleanup) bonusModalCleanup = null; };
  resetBonusCleanup(cleanup);
  addEventListener("keydown", onKey);
  $("#cl").onclick = () => { cleanup(); phClick(0, .05); $("#setupBody").innerHTML = ""; $("#setup").classList.remove("show"); };
  mainScreen(); $("#setup").classList.add("show"); notesBtn();
}
/* ================= 1999 Cracktro / Keygen (Procedural 4-Channel Web Audio Chiptune) =================
   Search 'keygen' or 'cracktro': animated copper raster bars, starfield, rainbow sine-wave scroller, 100% procedural
   Web Audio 138 BPM chiptune tracker loop (square lead, 16th-note arps, saw bass, noise/kick drums), serial generator,
   and .NFO release info. Zero external audio; stops cleanly on close. */
function keygenOpen(){
  resetBonusCleanup(null);
  $("#setup .h").textContent = "DAYAMP 2.91 KEYGEN · TEAM GIBSON2SHELL";
  let stop = false, muted = false, raf = 0, iv = 0, step = 0, showNfo = false;
  $("#setupBody").innerHTML = `<canvas id="kg_cv" width="404" height="122" style="width:100%;height:122px;display:block;background:#05040e;border:2px solid;border-color:#222 #eee #eee #222"></canvas>
    <div style="margin-top:8px;display:grid;grid-template-columns:66px 1fr;gap:5px 8px;align-items:center;font:12px Tahoma,sans-serif">
      <b>Handle:</b><input id="kg_name" value="AcidBurn" maxlength="28" style="margin:0;width:100%;box-sizing:border-box">
      <b>Serial:</b><div class="lcd" id="kg_key" style="font-size:16px;padding:3px 7px;min-height:20px;user-select:text"></div>
    </div>
    <div class="phbar" style="margin-top:8px"><button id="kg_gen" style="font-weight:bold">Generate</button><button id="kg_cpy">Copy</button><button id="kg_mut">Music: ON</button><button id="kg_nfo">.NFO</button>${typeof renderVolPillHtml === "function" ? renderVolPillHtml("kg_vol", { cls:"da_vol_compact", title:"Keygen volume", ariaLabel:"Keygen volume" }) : ""}<button id="cl">Close</button></div>
    <pre id="kg_nfobox" style="display:none;background:#070914;color:#8cf4ff;border:1px solid #354668;padding:6px 8px;margin:6px 0 0;font:11px/1.35 Consolas,monospace;max-height:110px;overflow:auto"></pre>
    <div class="lore" id="kg_lore" style="min-height:26px;margin:6px 0 0">1999 cracktro chiptune running live in Web Audio. Enter a handle and hit Generate.</div>`;
  const cv = $("#kg_cv"), g = cv.getContext("2d"), W = cv.width, H = cv.height;
  const stars = Array.from({ length:55 }, (_, i) => ({ x:(i*73) % W, y:(i*41) % H, v:.5 + (i % 4)*.55 }));
  const scrollTxt = "   *** TEAM GIBSON2SHELL PROUDLY PRESENTS: DAYAMP v2.91 UNIVERSAL KEYGEN ***   CHIPTUNE SYNTH: 100% PROCEDURAL WEB AUDIO   ***   GREETZ TO PURPLE MOTION, RYAN GEISS, JORDAN ELDREDGE, WARD CHRISTENSEN, BILL ACKER, CHESHIRE CATALYST, SUSAN THUNDER, EVAN DOORBELL & JASON SCOTT   ***   TRY SEARCHING BBS OR WARGAMES   ***   ";
  /* deterministic serial key generator + sneaky lead drop */
  const genKey = (withLead) => {
    const nm = ($("#kg_name").value || "ZERO COOL").trim().toUpperCase();
    let h = 2166136261; for(const ch of nm) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
    const hex = n => ((h ^ n) >>> 0).toString(16).toUpperCase().padStart(4, "0").slice(-4);
    const codes = ["2600", "1004", "1008", "KPST", "1410", "4481", "6553", "0DAY"];
    const key = "G2SH-" + hex(0x1995) + "-" + codes[h % codes.length] + "-" + hex(0x2600) + "-" + hex(nm.length*97);
    $("#kg_key").textContent = key;
    if(withLead){ phTone([880], 0, .05, .025); phTone([1320], .055, .07, .025);
      const l = leadPick(["blue", "beige", "box", "red", "srch"]);
      $("#kg_lore").textContent = "Serial generated for " + nm + (l ? " · Hidden in .NFO: " + l.op : " · Registered to the Gibson."); } };
  genKey(false);
  /* 4-channel 138 BPM chiptune tracker loop (A minor -> F -> C -> G) */
  const mtof = m => 440*Math.pow(2, (m - 69)/12);
  const LEAD = [69,0,72,76, 79,0,76,72, 65,0,69,72, 76,0,72,69, 72,0,76,79, 84,0,79,76, 74,0,71,74, 79,76,74,71];
  const BASS = [45,45,57,45, 45,45,57,45, 41,41,53,41, 41,41,53,41, 48,48,60,48, 48,48,60,48, 43,43,55,43, 43,43,55,47];
  const CHORDS = [[57,60,64],[53,57,60],[60,64,67],[55,59,62]];
  const chipNote = (freq, type, dur, vol) => {
    const mv = typeof masterVolScale === "function" ? masterVolScale() : 0.7;
    if(!ac || muted || mv <= 0.001) return;
    const t = ac.currentTime + .005, o = ac.createOscillator(), gn = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    gn.gain.setValueAtTime(Math.max(0.0005, vol * mv), t); gn.gain.exponentialRampToValueAtTime(.0003, t + dur);
    o.connect(gn); gn.connect(ac.destination); if(synthBus) gn.connect(synthBus); o.start(t); o.stop(t + dur + .01); };
  const chipKick = () => {
    const mv = typeof masterVolScale === "function" ? masterVolScale() : 0.7;
    if(!ac || muted || mv <= 0.001) return;
    const t = ac.currentTime + .005, o = ac.createOscillator(), gn = ac.createGain();
    o.type = "sine"; o.frequency.setValueAtTime(145, t); o.frequency.exponentialRampToValueAtTime(42, t + .09);
    gn.gain.setValueAtTime(Math.max(0.0008, .065 * mv), t); gn.gain.exponentialRampToValueAtTime(.0003, t + .1);
    o.connect(gn); gn.connect(ac.destination); if(synthBus) gn.connect(synthBus); o.start(t); o.stop(t + .11); };
  const tick = () => { if(stop || !$("#kg_cv")) return; initAudio();
    const s = step++ % 32, bar = Math.floor(s/8), ch = CHORDS[bar];
    if(LEAD[s]) chipNote(mtof(LEAD[s]), "square", .17, .022);
    chipNote(mtof(ch[s % 3] + 12), "triangle", .085, .016);
    chipNote(mtof(BASS[s]), "sawtooth", .10, .02);
    if(s % 4 === 0) chipKick();
    else if(s % 2 === 1 && !muted) phClick(0, .016); };
  iv = setInterval(tick, 108); tick();
  /* animated copper bars + starfield + rainbow sine scroller */
  const t0 = performance.now();
  const draw = now => { if(stop || !$("#kg_cv")) return; const t = (now - t0)/1000;
    g.fillStyle = "#05040e"; g.fillRect(0, 0, W, H);
    /* starfield */
    for(const st of stars){ st.x = (st.x - st.v + W) % W; g.fillStyle = "rgba(190,220,255," + (.35 + st.v*.25) + ")"; g.fillRect(st.x, st.y, st.v > 1.3 ? 2 : 1, 1); }
    /* bouncing copper raster bars */
    for(let b = 0; b < 5; b++){ const by = H*.46 + Math.sin(t*2.6 + b*.65)*32, hue = (b*55 + t*70) % 360;
      const gr = g.createLinearGradient(0, by - 9, 0, by + 9);
      gr.addColorStop(0, "hsla(" + hue + ",95%,25%,0)"); gr.addColorStop(.5, "hsla(" + hue + ",100%,65%,.75)"); gr.addColorStop(1, "hsla(" + hue + ",95%,25%,0)");
      g.fillStyle = gr; g.fillRect(0, by - 9, W, 18); }
    /* pulsing chrome title */
    const beat = 1 + (step % 4 === 0 ? .04 : 0);
    g.save(); g.translate(W/2, 42); g.scale(beat, beat);
    g.font = "bold 24px Consolas,monospace"; g.textAlign = "center";
    g.fillStyle = "#000"; g.fillText("DAYAMP 2.91", 2, 2);
    const tg = g.createLinearGradient(0, -18, 0, 8); tg.addColorStop(0, "#ffffff"); tg.addColorStop(.5, "#5ceeff"); tg.addColorStop(1, "#ff4fd8");
    g.fillStyle = tg; g.fillText("DAYAMP 2.91", 0, 0);
    g.font = "bold 10px Consolas,monospace"; g.fillStyle = "#ffe066"; g.fillText("TEAM GIBSON2SHELL · 1999 CRACKTRO", 0, 15); g.restore();
    /* rainbow sine-wave text scroller */
    g.font = "bold 14px Consolas,monospace";
    const pxOff = (t*88) % (scrollTxt.length*9);
    for(let i = 0; i < 48; i++){ const ci = (Math.floor(pxOff/9) + i) % scrollTxt.length, ch = scrollTxt[ci];
      const cx = i*9 - (pxOff % 9), cy = H - 18 + Math.sin(t*5.5 + i*.28)*7;
      g.fillStyle = "hsl(" + ((i*12 + t*140) % 360) + ",100%,68%)"; g.fillText(ch, cx, cy); }
    raf = requestAnimationFrame(draw); };
  raf = requestAnimationFrame(draw);
  $("#kg_gen").onclick = () => genKey(true);
  $("#kg_cpy").onclick = () => navigator.clipboard?.writeText($("#kg_key").textContent).then(() => $("#kg_lore").textContent = "Serial copied to clipboard! (Valid until Y2K.)", () => {});
  $("#kg_mut").onclick = function(){ muted = !muted; this.textContent = muted ? "Music: OFF" : "Music: ON"; this.classList.toggle("on", muted); };
  if(typeof wireVolPill === "function") wireVolPill($("#setupBody"), "kg_vol");
  $("#kg_nfo").onclick = function(){ showNfo = !showNfo; this.classList.toggle("on", showNfo); const nb = $("#kg_nfobox"); nb.style.display = showNfo ? "block" : "none";
    nb.textContent =
`  RELEASE ....: DayAmp.v2.91.Win9x.Keygen-GIBSON2SHELL
  DATE .......: 1999-07-14    DISKS: 01 x 1.44MB
  PROTECTION .: 2600 Hz MF + Bell 103 Carrier Check
  GREETZ .....: Purple Motion & Skaven, Ryan Geiss (MilkDrop),
                Jordan Eldredge (Webamp), Ward Christensen (CBBS/XMODEM),
                Bill Acker, Cheshire Catalyst, Susan Thunder, Evan Doorbell,
                Jason Scott (textfiles.com) & WOPR (search joshua)`; };
  const cleanup = () => { stop = true; cancelAnimationFrame(raf); clearInterval(iv); if(bonusModalCleanup === cleanup) bonusModalCleanup = null; };
  resetBonusCleanup(cleanup);
  $("#cl").onclick = () => { cleanup(); $("#setupBody").innerHTML = ""; $("#setup").classList.remove("show"); };
  $("#setup").classList.add("show"); notesBtn();
}
