"use strict";
/* DayAmp 1971 Phone Network & Area-Code Map: MF/coin/AUTOVON synth boxes,
 * North American routing map & road-trip dialer, Evan Doorbell tapes, modal close.
 */
/* ================= hidden: the phone network of 1971 =================
   Not in the menus or the README on purpose. Found through the search box (2600, bluebox, redbox) and a few years on
   the tuner. Tones are the real ones: 2600 Hz for an idle trunk, the operator MF pairs, the payphone coin tones. They
   are quiet, they only ever play here in the page, and no modern network listens for any of them. */
const MF = { 1:[700,900], 2:[700,1100], 3:[900,1100], 4:[700,1300], 5:[900,1300], 6:[1100,1300], 7:[700,1500], 8:[900,1500], 9:[1100,1500], 0:[1300,1500], KP:[1100,1700], KP2:[1300,1700], ST:[1500,1700], C11:[700,1700], C12:[900,1700] };
const LORE = [
  "2600 Hz was the sound a long-distance trunk made when it was idle. Send it down the line and the far end believed you had hung up, while the trunk stayed yours.",
  "Bill Acker — known on the trunks as 'Bill from New York' — quietly mapped the Bell System switching hierarchy in the 1960s and taught a whole generation how the network actually worked.",
  "Ward Christensen and Randy Suess built the first dial-up BBS (CBBS) in Chicago during the blizzard of 1978, and Ward wrote XMODEM so callers could actually trade files.",
  "The operator tones were never secret: the Bell System Technical Journal printed the frequencies in November 1960. Any engineering library had a copy.",
  "Esquire, October 1971: Ron Rosenbaum's \"Secrets of the Little Blue Box\" told everyone. Steve Wozniak read it and built one; he and Steve Jobs sold them door to door in the dorms before there was an Apple.",
  "KP opens the register, the digits follow, ST closes it. Each is two tones at once out of six: 700, 900, 1100, 1300, 1500, 1700 Hz.",
  "A red box played what a payphone told the operator's equipment: 1700 and 2200 Hz together. One beep a nickel, two a dime, five quick ones a quarter.",
  "The classic red box was a pocket tone dialer with its crystal swapped for a 6.5536 MHz one, which turned the star key into a quarter.",
  "A black box did nothing clever: a resistor that kept the line from showing the call had been answered, so the caller was never billed.",
  "It ended when the signals moved off the voice line onto a channel of their own. With nothing listening in-band, a whistle is only a whistle.",
  "2600: The Hacker Quarterly printed its first issue in January 1984 and is named for the tone.",
  "1955, a Woolworth's: a man hears a 49-cent toy on a display, a Davy Crockett Cat and Canary Bird Call Flute, and takes it home to try on the long-distance network. Years before there was a word for any of this.",
  "Ralph Barclay was eighteen in 1960 when he read Bell's own journal article and built a box in a weekend. The judge gave him a suspended sentence and said he could not see making a big case of it.",
  "Harvard, early 1960s: a handful of students mapped the network for months and kept what they learned in a 121-page notebook labelled Fine Arts 13, after the art appreciation class.",
  "From late 1964 to May 1970 the phone company's Project Greenstar quietly monitored some 33 million long-distance calls looking for box users, and taped well over a million of them. It came out years later.",
  "A man caught with one argued it was not a blue box: his was black with red buttons. The court was not persuaded. The name, it ruled, is nominative rather than descriptive.",
  "Wozniak once boxed his way to the Vatican and asked for the pope, in a heavy accent, as Henry Kissinger. He was told the pope was asleep and that someone would go and wake him.",
  "A circle of New York phreaks called themselves Group Bell. Two of them went by Evan Doorbell and Ben Decibel. One of them kept the tapes.",
  "June 1972: Ramparts magazine printed how to build a mute box. The issue was pulled from the newsstands.",
  "YIPL, the Youth International Party Line, started mailing phone tricks to subscribers in 1971. It later took the name TAP.",
  "The network was called the largest machine in the world. Part of the appeal was never the free call: it was that one machine reached every town, and you could hear it think.",
  "Wawina, Minnesota, about seventy people: the last trunk in the lower forty-eight that still listened for 2600. It was disconnected on June 15, 2006.",
  "The beige box was the humblest of them: a telephone and two alligator clips, a lineman's handset built at a kitchen table. No tones, no tricks. It only works if you go and look.",
  "Not everyone wanted free calls. Some just listened: the clicks, the tones, the recordings, a different sound in every town. They called it a phone trip, and Evan Doorbell taped his.",
  "A silver box unlocked the hidden fourth column of touch-tone: 1633 Hz. The military's AUTOVON network put four keys there — A Flash Override, B Flash, C Immediate, D Priority — to bump civilian calls off a busy trunk.",
  "A green box spoke back to the payphone: a 900+1500 Hz wink followed by 700+1100 Hz to collect the coins or 1100+1700 Hz to drop them clinking into the return chute.",
  "Bell's milliwatt test line moved from 1000 Hz to 1004 Hz when digital T1 trunks arrived: 1000 divides 8000 evenly, so a 1000 Hz wave hit the same eight sample points forever and hid quantization noise.",
  "International trunks ran CCITT No. 5: 2400 and 2600 Hz together to clear the line, then KP2 (1300+1700 Hz) to step across oceans into London, Tokyo or Rome.",
  "Those three rising tones before \"We're sorry, your call cannot be completed as dialed\" are SIT — Special Information Tones: 913.8, 1370.6 and 1776.7 Hz. Machines listened to them to tell a vacant number from a busy trunk.",
  "1-800-444-4444 was MCI's automatic number announcement circuit: dial it from any payphone or clipped pair and a crisp voice read back the exact number of the line you were standing on." ];
let loreI = Math.floor(Math.random()*LORE.length); const loreNext = () => LORE[loreI = (loreI + 1) % LORE.length];
/* Progress-aware breadcrumb leads: operators (141/131/411), booth graffiti on dead calls, and egg chains drop one
   unfound lead at a time, recorded locally in the "Fine Arts 13" pocket log (ra_notes) inside the phone boxes. */
const LEADS = [
  { k:"SRCH:bluebox", t:["box"], op:"Whistle 2600 in the search bar — or ask it straight out for bluebox.", wall:"Scratched into the chrome: \"2600 Hz clears the trunk. Search bluebox.\"", s:"Search 2600 or bluebox" },
  { k:"SRCH:redbox", t:["box","red"], op:"If you don't have quarters on you, try asking the search bar for redbox.", wall:"Sharpie above the coin slot: \"1700+2200 Hz = free call. Search redbox.\"", s:"Search redbox (payphone coins)" },
  { k:"SRCH:silverbox", t:["box"], op:"Every touch-tone chip hid a fourth column at 1633 Hz for military AUTOVON — search silverbox.", wall:"Etched beside the keypad: \"A B C D live at 1633 Hz · silverbox\"", s:"Search silverbox (or + A–D on Beige Box)" },
  { k:"SRCH:greenbox", t:["box","red"], op:"Payphones listened for operator coin-control tones too. Ask the search bar for greenbox.", wall:"Coin-box graffiti: \"Red fakes the coin; greenbox drops it back.\"", s:"Search greenbox (coin collect/return)" },
  { k:"SRCH:beigebox", t:["box"], op:"Switch the player to the Beige Box theme and look closely at the bottom-left corner.", wall:"Lineman's note in the booth: \"Beige Box theme — mind the clips in the corner.\"", s:"Beige Box theme → alligator clips" },
  { k:"SRCH:evandoorbell", t:["box"], op:"A New York phreak taped the real 1970s phone network — search evan doorbell.", wall:"Taped inside the phonebook: \"Hear the real clicks — search evan doorbell.\"", s:"Search evan doorbell (real phone tapes)" },
  { k:"BLUE:1004", t:["test","blue"], op:"Bell's central-office milliwatt calibration tone lives at KP 1004 ST on the blue box.", wall:"Lineman's grease pencil: \"0 dBm ref — KP 1004 ST\"", s:"Blue Box: KP 1004 ST (milliwatt test line)" },
  { k:"BLUE:1002", t:["test","blue"], op:"Need a dead-silent 600-ohm line to listen for hum? Pulse KP 1002 ST.", wall:"Scrawled on the frame: \"1002 = quiet termination (no tone)\"", s:"Blue Box: KP 1002 ST (quiet termination)" },
  { k:"BLUE:1008", t:["test","blue"], op:"The 3-tone transmission sweep (404 / 1004 / 2804 Hz) answers on KP 1008 ST.", wall:"Scratched into the aluminum: \"KP 1008 ST — 3-tone sweep\"", s:"Blue Box: KP 1008 ST (3-tone sweep)" },
  { k:"BLUE:105", t:["test","blue"], op:"Before conference bridges, two phreaks met in the middle on the 105 / 106 loop-around pair.", wall:"Booth margin note: \"Loop-around pair: 105 high, 106 low.\"", s:"Blue Box: KP 105 ST or 106 (loop-around)" },
  { k:"BLUE:101", t:["blue","test"], op:"If you're feeling bold, KP 101 ST rings the actual Toll Testboard patch bay.", wall:"Written in red marker: \"Don't ring 101 unless you know what you're doing.\"", s:"Blue Box: KP 101 ST (Toll Testboard)" },
  { k:"BLUE:141", t:["blue"], op:"KP 141 ST reaches the Rate & Route Operator - ask her for any city's routing code.", wall:"Routing card in the booth: \"KP 141 ST = Rate & Route binder\"", s:"Blue Box: KP 141 ST (Rate & Route Operator)" },
  { k:"BLUE:C11", t:["intl","blue"], op:"Over CCITT #5, KP2 + C11 + ST reaches the overseas International Inward Operator (or try C12 for Delay).", wall:"Cable desk tag: \"2400+2600 -> KP2 + C11 / C12 + ST\"", s:"Blue Box: KP2 C11 ST / C12 (CCITT #5 Ops)" },
  { k:"SRCH:blackbox", t:["box"], op:"Want to see how a $2 resistor held DC loop voltage at 36V to dodge answer supervision? Search blackbox.", wall:"Scrawled behind the coin box: \"1.8k resistor + 10uF = blackbox\"", s:"Search blackbox or mutebox (Loop Voltage Sim)" },
  { k:"SRCH:phreak", t:["box"], op:"All 14 authentic Bell tones, live oscilloscope, 1876-2006 timeline, and 12 color boxes live at phreak.", wall:"Taped inside the CO manual: \"Search phreak or bell for the Phreak Archive\"", s:"Search phreak / bell (Bell Phreak Archive & Tone Lab)" },
  { k:"BEIGE:3034997111", t:["beige"], op:"Dial NIST WWV Fort Collins on the Beige Box (303-499-7111) for live atomic UTC time ticks.", wall:"Shortwave logbook: \"Atomic Time on wire: 303-499-7111 (WWV)\"", s:"Beige Box: 303-499-7111 (NIST WWV Atomic Time)" },
  { k:"BEIGE:959", t:["beige","test"], op:"Dial 959 on a lineman's handset and pause - the central office rings your own pair right back.", wall:"Pole box grease note: \"959 = CO ringback check\"", s:"Beige Box: 959 (CO Ringback Test)" },
  { k:"BLUE:121", t:["blue"], op:"KP 121 ST reaches the Inward Operator — she thinks you're another switchboard.", wall:"Old routing slip: \"121 = Inward Operator\"", s:"Blue Box: KP 121 ST (Inward Operator)" },
  { k:"BLUE:181", t:["blue","red"], op:"Toll station and payphone coin trouble routed to KP 181 ST.", wall:"Sticker on the coin relay: \"Trouble? Pulse 181.\"", s:"Blue Box: KP 181 ST (Coin Refund Operator)" },
  { k:"BLUE:11511", t:["blue"], op:"The 1960 BSTJ tables hid the Bell System Conference Operator at KP 11511 ST.", wall:"Faded index card: \"BSTJ 1960 · Conference desk 11511\"", s:"Blue Box: KP 11511 ST (Conference desk)" },
  { k:"BLUE:2111", t:["blue"], op:"Vancouver (604) had an unused test line where phreaks held continent-wide conferences: 2111.", wall:"Carved into the booth shelf: \"604 → 2111, meet at midnight\"", s:"Blue Box: KP 2111 ST (Vancouver conference)" },
  { k:"BLUE:218", t:["blue"], op:"Northern Minnesota (218) kept the last 2600-listening trunk alive all the way until 2006.", wall:"Postcard pinned to the wall: \"Wawina, MN · 218 · 2006\"", s:"Blue Box: KP 218 ST (Wawina, last 2600 trunk)" },
  { k:"BLUE:ccitt5", t:["intl","blue"], op:"Domestic trunks listen for 2600 Hz, but crossing an ocean takes 2400+2600 (CCITT #5) and KP2.", wall:"Routing note: \"2400+2600 + KP2 = overseas gateway\"", s:"Blue Box: 2400+2600 + KP2 (CCITT #5)" },
  { k:"BLUE:44", t:["intl","blue"], op:"Seize CCITT #5 and pulse 44 for London — wait for the British double-ring and Greenwich pips.", wall:"Crossed-out London number: \"011-44 · Greenwich pips\"", s:"Blue Box: KP2 44 ST (UK / Greenwich pips)" },
  { k:"BLUE:81", t:["intl","blue"], op:"Tokyo's international gateway answers on country code 81 with a 16 Hz warble ring.", wall:"Booth scribble: \"81 → Tokyo tandem\"", s:"Blue Box: KP2 81 ST (Japan)" },
  { k:"BLUE:61", t:["intl","blue"], op:"Phreaks chased open 011-61 Sydney loops all night in the seventies.", wall:"Scratched in pen: \"KP2 61 ST — Down Under\"", s:"Blue Box: KP2 61 ST (Australia)" },
  { k:"BLUE:39", t:["intl","blue"], op:"Wozniak boxed his way into country code 39 and asked for the pope.", wall:"Phonebook doodle: \"39 · Vatican · tell 'em Kissinger called\"", s:"Blue Box: KP2 39 ST (Italy)" },
  { k:"BLUE:year", t:["blue","tune"], op:"You can pulse a four-digit year on the blue box — KP 1979 ST swings the Chrono Tuner straight there.", wall:"Scrawled on the dial plate: \"KP + any year + ST\"", s:"Blue Box: KP + 4-digit year + ST" },
  { k:"BLUE:90210", t:["blue"], op:"Five-digit postal zip codes work on the blue box too — try 90210 or Watts's 90059.", wall:"Envelope corner jammed in the booth: \"90210 / 90059\"", s:"Blue Box: 5-digit zip codes (90210, 90059…)" },
  { k:"BLUE:areacodes", t:["blue"], op:"Dial four different area codes from Ludacris's song in a row and see who picks up.", wall:"Booth graffiti: \"404 · 718 · 305 · 313 — keep the streak going\"", s:"Blue Box: 4 Ludacris area codes in a row" },
  { k:"BEIGE:18004444444", t:["beige"], op:"Clip onto a pair and dial MCI's all-fours 800 number — it reads your line's own number back.", wall:"Lineman's tag on the handset: \"ANAC = 1-800-444-4444 (or 958)\"", s:"Beige Box: 1-800-444-4444 (MCI ANAC)" },
  { k:"BEIGE:2027621401", t:["beige"], op:"The U.S. Naval Observatory Master Clock in Washington still ticks live UTC on 202-762-1401.", wall:"Written in neat block letters: \"USNO Atomic Clock: 202-762-1401\"", s:"Beige Box: 202-762-1401 (USNO Master Clock)" },
  { k:"BEIGE:7672676", t:["beige"], op:"Before smartphones, everybody dialed POPCORN (767-2676) just to hear the time at the tone.", wall:"Scratched on the metal: \"Time? Dial POPCORN (767-2676)\"", s:"Beige Box: 767-2676 (POPCORN time)" },
  { k:"BEIGE:7773456", t:["beige"], op:"Need showtimes? Dial 777-FILM (777-3456) and spell the first three letters of a movie.", wall:"Movie stub tucked by the phone: \"777-FILM\"", s:"Beige Box: 777-3456 (Moviefone)" },
  { k:"BEIGE:18008276364", t:["beige"], op:"A 1998 dial-up modem still answers on 1-800-827-6364 if you miss the 28.8k handshake.", wall:"AOL floppy label stuck to the glass: \"1-800-827-6364\"", s:"Beige Box: 1-800-827-6364 (dial-up modem)" },
  { k:"BEIGE:18005558355", t:["beige"], op:"In 1999 you could call 1-800-555-TELL for weather, stocks, or blackjack by voice.", wall:"Torn magazine ad: \"1-800-555-TELL (555-8355)\"", s:"Beige Box: 1-800-555-8355 (Tellme 1999)" },
  { k:"BEIGE:18002255288", t:["beige"], op:"Remember the 90s collect-call wars? Both 1-800-CALL-ATT and 1-800-COLLECT still pick up.", wall:"Sticker on the handset: \"1-800-CALL-ATT\" (crossed out: \"COLLECT\")", s:"Beige Box: 1-800-CALL-ATT / COLLECT" },
  { k:"BEIGE:19007792442", t:["beige","red"], op:"1-900-PSYCHIC costs $3.99 on your Red Box tab, and now and then the cards actually see your queue.", wall:"Matchbook in the coin chute: \"1-900-PSYCHIC · $3.99/min\"", s:"Beige Box: 1-900-779-2442 (Psychic line)" },
  { k:"BEIGE:18002582473", t:["beige","srch"], op:"1-800-CLUB-HSE (or searching columbia house) ships twelve albums from your tuner's year for a penny.", wall:"Mail-in stamp stuck to the glass: \"12 CDs for 1¢ · 1-800-CLUB-HSE\"", s:"1-800-258-2473 or search columbia house" },
  { k:"BEIGE:8675309", t:["beige"], op:"Some numbers from songs still ring on the handset — start with the one written on a wall in 1981.", wall:"Sharpie inside the booth: \"For a good time call 867-5309\"", s:"Beige Box: 867-5309 (and other song numbers)" },
  { k:"BEIGE:2813308004", t:["beige"], op:"A Houston rapper put his real ten-digit cell number right in the chorus — try dialing it.", wall:"Scrawled in silver ink: \"281-330-8004 · Who?\"", s:"Beige Box: 281-330-8004" },
  { k:"BEIGE:5552368", t:["beige"], op:"Strange things in the neighborhood? 555-2368 is still taking calls.", wall:"Yellow sticker: \"Who ya gonna call? 555-2368\"", s:"Beige Box: 555-2368" },
  { k:"BEIGE:5550199", t:["beige"], op:"Only 555-0100 through 555-0199 were actually reserved for Hollywood — try 555-0199.", wall:"Scribbled on a script page: \"555-0199 · fictional block\"", s:"Beige Box: 555-0199" },
  { k:"BEIGE:143", t:["beige"], op:"Old 90s pager codes work on the handset too — try 143, or read 07734 upside down.", wall:"Beeped onto the glass: \"143 · 07734\"", s:"Beige Box: pager codes 143 / 07734" },
  { k:"RED:40c", t:["red"], op:"Drop an exact 40 cents into the Red Box and wait — the operator wants a very particular amount.", wall:"Taped beside the coin slot: \"40¢ for Sylvia · 15¢ for the Bay\"", s:"Red Box: deposit exactly 40¢ (or 15¢)" },
  { k:"RED:500c", t:["red"], op:"Feed the Red Box five full dollars in quarters if you feel like walking a long way.", wall:"Coin-box tally marks: \"$5.00 in quarters = 500 miles\"", s:"Red Box: deposit exactly $5.00" },
  { k:"TUNE:88mph", t:["srch","tune"], op:"Type 88mph into the search bar to fling the Chrono Tuner thirty years across time.", wall:"Chalked on the booth door: \"88mph → thirty years\"", s:"Search 88mph (30-year time jump)" },
  { k:"SRCH:hacktheplanet", t:["srch"], op:"Search hacktheplanet to jack into the 1995 Gibson playlist.", wall:"Phreak sticker: \"HACK THE PLANET · 1995\"", s:"Search hacktheplanet" },
  { k:"SRCH:wargames", t:["srch","box"], op:"Back in 1983, a kid war-dialed Sunnyvale and typed joshua into a military computer.", wall:"Acoustic coupler note: \"LOGON: JOSHUA · search wargames\"", s:"Search wargames or joshua (WOPR terminal)" },
  { k:"SRCH:bbs", t:["srch","box"], op:"A 2400-baud ANSI board is still taking callers — search bbs for textfiles and the tone door game.", wall:"Scrawled on the booth glass: \"2400 BAUD · NO CARRIER · search bbs\"", s:"Search bbs (1992 ANSI BBS & textfiles)" },
  { k:"SRCH:keygen", t:["srch"], op:"Somebody left a 1999 cracktro chiptune keygen in the warez directory — search keygen.", wall:"Floppy label stuck to the wall: \"DayAmp.v2.91.Keygen · search keygen\"", s:"Search keygen (1999 cracktro chiptune)" },
  { k:"SRCH:numbers", t:["srch","box"], op:"Five-digit cipher groups still drift across 4625 kHz shortwave - search numbers or uvb76.", wall:"Scratched beside the antenna lead: \"4625 kHz BUZZER - search numbers\"", s:"Search numbers / uvb76 (shortwave receiver)" },
  { k:"SRCH:808", t:["srch","box"], op:"There is a pocket 16-step TR-808 drumbox wired straight into MilkDrop - search 808.", wall:"Taped inside the rack case: \"808 / 909 - 16-step drumbox\"", s:"Search 808 or drumbox (TR-808 drum machine)" },
  { k:"SRCH:synth", t:["srch","box"], op:"Casio VL-1 pocket synth notes are patched straight into synthBus - search synth or casio.", wall:"Stickers along the patchbay: \"SYNTH / CASIO - poly-synth\"", s:"Search synth or casio (pocket poly-synth)" },
  { k:"SRCH:virtualpiano", t:["srch","box"], op:"Sixty-one keys, binary .mid files, Audio-to-MIDI covers, and a full Stage over MilkDrop - search virtualpiano.", wall:"Pinned above the keybed: \"VIRTUALPIANO / MIDI / AMT - search vp\"", s:"Search virtualpiano / midi (61-key + Stage)" },
  { k:"SRCH:arcade", t:["srch","box"], op:"There is a 1978 neon brick-breaker cabinet hidden behind the amp rack - search arcade or breakout.", wall:"Quarter jammed in the coin return: \"ARCADE / BREAKOUT\"", s:"Search arcade or breakout (1978 cabinet)" },
  { k:"SRCH:acid", t:["srch","box"], op:"Someone wired a resonant TB-303 XY squelch pad across the synth bus - search acid or 303.", wall:"Silver tape across the filter pot: \"303 / ACID - XY pad\"", s:"Search acid or 303 (TB-303 XY pad)" },
  { k:"SRCH:simon", t:["srch","box"], op:"Four neon quadrants test your four-tone memory under the stage light - search simon.", wall:"Chalked above the tone generator: \"SIMON 1978 - keys 1-4\"", s:"Search simon or tones (1978 memory game)" },
  { k:"SRCH:songless", t:["srch","box"], op:"Name the riff in half a second or buzz in from your phone with QR + PIN - search dayless or songless.", wall:"Sharpie beside the PA mixer: \"DAYLESS BUZZ-IN - search dayless\"", s:"Search dayless or songless (buzz-in game)" },
  { k:"SRCH:trivia", t:["srch","box"], op:"Forty music, synth, phreak, and live WebAudio ear-test questions await - search daytrivia or trivia.", wall:"Taped to the jukebox glass: \"DAYTRIVIA SHOWDOWN - search daytrivia\"", s:"Search daytrivia or trivia (40-Q + Ear Test)" },
  { k:"SRCH:jeopardy", t:["srch","box"], op:"Day Doubles, Final Daypardy, phone buzzers, and solver board control live at daypardy.", wall:"Blue stage card: \"WHAT IS DAYPARDY? - 6x5 Party Board\"", s:"Search daypardy or jeopardy (6x5 Day Doubles + Board Control)" },
  { k:"SRCH:theglow", t:["srch"], op:"Play Willie Hutch's The Glow (or type theglow / bruceleroy) to ignite golden dragon-fire ki.", wall:"Gold neon script in Harlem: \"THE GLOW - search theglow or shonuff\"", s:"Play The Glow or search theglow / bruceleroy" },
  { k:"SRCH:weird", t:["srch","box"], op:"Polyglots (.mid+.lrc / GIF89a+.lrc), a self-playing Quine, Brainfuck VM, and safe Bytebeat live at weird.", wall:"Etched on the lab door: \"WEIRD MACHINES LAB - search polyglot, quine, brainfuck, bytebeat\"", s:"Search weird / polyglot / bytebeat (Weird Machines Lab)" },
  { k:"SRCH:snake", t:["srch","box"], op:"Eat the glowing pellets without clipping the wall or yourself - search snake or nibbles.", wall:"Carved on the arcade coin door: \"NEON SNAKE 1979 - search snake\"", s:"Search snake / nibbles (Neon Snake 1979)" },
  { k:"SRCH:metronome", t:["srch","box"], op:"Tap Spacebar six times to clock any record's exact BPM - search metronome or bpm.", wall:"Ticking beside the turntable: \"TAP BPM METRONOME - search metronome\"", s:"Search metronome / bpm (Tap Tempo tool)" },
  { k:"SRCH:whoseline", t:["srch","box"], op:"Improvised Scenes From a Hat, Weird Newscasters, Questions Only, Party Quirks & Live Piano Hoedown - search daysline or whoseline.", wall:"Neon buzzer behind the piano: \"DAY'S LINE / HOEDOWN - search daysline\"", s:"Search daysline or whoseline (Improv + Piano)" },
  { k:"BLUE:718", t:["blue"], op:"Outer-borough NY subway trestles and Shaolin drums still answer on KP 718 ST.", wall:"Scratched on a payphone shelf: \"718 -> Wu-Tang & Biggie\"", s:"Blue Box: KP 718 ST (Outer Boroughs Hip-Hop)" },
  { k:"BLUE:310", t:["blue"], op:"West L.A. and Compton ride down Rosecrans on KP 310 ST (and ZIP 90220 awaits on the map).", wall:"Chrome tag in the booth: \"KP 310 ST / 90220\"", s:"Blue Box: KP 310 ST (West L.A. & Compton)" },
  { k:"BLUE:562", t:["blue"], op:"Long Beach palm trees and LBC skate-punk echo through KP 562 ST.", wall:"Sticker on the coin return: \"562 = LBC\"", s:"Blue Box: KP 562 ST (Long Beach)" },
  { k:"BLUE:707", t:["blue"], op:"North Bay Thizz Nation hyphy trunks answer on KP 707 ST.", wall:"Booth scribble: \"707 -> Vallejo Crest\"", s:"Blue Box: KP 707 ST (Vallejo & North Bay)" },
  { k:"BLUE:757", t:["blue"], op:"Four-count producer intros from Virginia Beach answer on KP 757 ST.", wall:"Chalk mark by the dial: \"KP 757 ST -> Hampton Roads\"", s:"Blue Box: KP 757 ST (Hampton Roads)" },
  { k:"BLUE:416", t:["blue"], op:"Toronto crosses the northern trunk line on KP 416 ST.", wall:"Pinned maple leaf stub: \"416 -> Yonge Street\"", s:"Blue Box: KP 416 ST (Toronto, ON)" },
  { k:"BLUE:876", t:["blue"], op:"Orange Street dub plates spin in Kingston, Jamaica on KP 876 ST.", wall:"Green-gold ink in the booth: \"KP 876 ST -> Kingston\"", s:"Blue Box: KP 876 ST (Kingston, Jamaica)" },
  { k:"BLUE:10003", t:["blue"], op:"CBGB's Bowery brick wall answers to postal ZIP 10003 on the Blue Box.", wall:"Punk flyer corner: \"315 Bowery - ZIP 10003\"", s:"Blue Box: KP 10003 ST (CBGB & Bowery)" },
  { k:"BLUE:30318", t:["blue"], op:"Atlanta's Dungeon Family basement picks up on ZIP 30318.", wall:"Faded tape box: \"30318 = The Dungeon\"", s:"Blue Box: KP 30318 ST (Atlanta - The Dungeon)" },
  { k:"BLUE:55403", t:["blue"], op:"Minneapolis First Avenue lights up purple on ZIP 55403.", wall:"Silver star doodle: \"55403 -> First Ave\"", s:"Blue Box: KP 55403 ST (First Avenue)" },
  { k:"BLUE:18503", t:["blue"], op:"A Scranton paper-company conference room piano answers to ZIP 18503 (or area code 570).", wall:"Yellow sticky note: \"570 / 18503 - Electric City\"", s:"Blue Box: KP 18503 ST (Scranton Electric City)" },
  { k:"BLUE:35661", t:["blue"], op:"Muscle Shoals FAME Studios horn charts answer to ZIP 35661.", wall:"Studio session slip: \"35661 -> Muscle Shoals\"", s:"Blue Box: KP 35661 ST (Muscle Shoals FAME)" }
];
const LEAD_BY = new Map(LEADS.map(l => [l.k, l]));
const notesGet = () => { const a = LS.get("ra_notes"); return Array.isArray(a) ? a.filter(k => typeof k === "string" && LEAD_BY.has(k)) : []; };
function leadHear(k){ if(!LEAD_BY.has(k)) return; const cur = notesGet(); if(!cur.includes(k)) LS.set("ra_notes", [...cur, k].slice(-50)); notesBtn(); }
let leadRot = 0;
function leadPick(tags){
  const f = foundGet(), heard = new Set(notesGet()), tagSet = tags ? new Set(tags) : null;
  const match = l => !tagSet || l.t.some(t => tagSet.has(t));
  let pool = LEADS.filter(l => match(l) && !f[l.k] && !heard.has(l.k));
  if(!pool.length) pool = LEADS.filter(l => match(l) && !f[l.k]);
  if(!pool.length) pool = LEADS.filter(l => !f[l.k] && !heard.has(l.k));
  if(!pool.length) pool = LEADS.filter(l => !f[l.k]);
  if(!pool.length) return null;
  const pick = pool[leadRot++ % pool.length]; leadHear(pick.k); return pick;
}
function leadDead(tags){ if(Math.random() < .45){ const l = leadPick(tags); if(l) return l.wall; } return loreNext(); }
function notesRender(){
  const box = $("#ph_notes"); if(!box) return;
  const list = notesGet(), f = foundGet(), left = list.filter(k => !f[k]).length;
  box.textContent = "";
  const hd = document.createElement("div"); hd.className = "nh";
  hd.textContent = "FINE ARTS 13 · OVERHEARD LEADS (" + (list.length - left) + "/" + list.length + " TRIED)";
  box.append(hd);
  for(const k of list){ const l = LEAD_BY.get(k), done = !!f[k], row = document.createElement("div"), ic = document.createElement("span"), tx = document.createElement("span");
    row.className = "ni" + (done ? " done" : ""); ic.textContent = done ? "✓" : "▸"; tx.textContent = l.s; row.append(ic, tx); box.append(row); }
  const ft = document.createElement("div"); ft.className = "nf";
  ft.textContent = faqOn() ? "Full checklist: type gamefaqs in the search bar." : "Call 411 or 141 for more leads.";
  box.append(ft);
}
function notesBtn(){
  const bar = $("#setupBody .phbar"), cl = $("#cl"); if(!bar || !cl) return;
  const list = notesGet(); let b = $("#ph_nb");
  if(!list.length){ if(b) b.remove(); return; }
  const f = foundGet(), left = list.filter(k => !f[k]).length;
  if(!b){ b = document.createElement("button"); b.id = "ph_nb"; b.title = "Fine Arts 13: leads you have overheard from operators and payphone booths";
    b.onclick = () => { let p = $("#ph_notes"); if(p){ p.remove(); b.classList.remove("on"); return; }
      p = document.createElement("div"); p.id = "ph_notes"; p.className = "phnotes"; bar.after(p); b.classList.add("on"); notesRender(); };
    cl.before(b); }
  b.textContent = "Notes" + (left ? " (" + left + ")" : " ✓");
  if($("#ph_notes")) notesRender();
}
let phMonT = 0;
function phMon(text, ms){ const el = $("#ph_mon"); if(!el || !el.lastChild) return; el.lastChild.textContent = text; el.classList.add("tx"); clearTimeout(phMonT); phMonT = setTimeout(() => el.classList.remove("tx"), Math.max(120, ms || 220)); }
function phTone(freqs, at, len, vol, label){ initAudio();
  if(label) phMon(freqs.map(f => Math.round(f)).join(" + ") + " Hz · " + label, (len || .1)*1000 + 80);
  else if(freqs && freqs.length && $("#ph_mon")) phMon(freqs.map(f => Math.round(f)).join(" + ") + " Hz", (len || .1)*1000 + 60);
  if(!ac) return 0; const t = Math.max(ac.currentTime, at || 0) + .01, g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol || .035, t + .004); g.gain.setValueAtTime(vol || .035, t + len - .004); g.gain.linearRampToValueAtTime(0, t + len);
  g.connect(ac.destination); if(synthBus) g.connect(synthBus); for(const f of freqs){ const o = ac.createOscillator(); o.frequency.value = f; o.connect(g); o.start(t); o.stop(t + len + .02); } return t + len; }
function phClick(at, vol){ initAudio(); if(!ac || !noiseBuf) return at || 0; const t = Math.max(ac.currentTime, at || 0) + .005, s = ac.createBufferSource(); s.buffer = noiseBuf;
  const f = ac.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 1450; f.Q.value = 1.6;
  const g = ac.createGain(); g.gain.setValueAtTime(vol || .045, t); g.gain.exponentialRampToValueAtTime(.0005, t + .012);
  s.connect(f); f.connect(g); g.connect(ac.destination); s.start(t, Math.random()); s.stop(t + .02); return t + .015; }
function phWink(intl){ const sf = intl ? [2400, 2600] : [2600]; let t = phTone(sf, 0, .95, .035, intl ? "CCITT #5 CLEAR FORWARD" : "SF IDLE TRUNK SEIZE");
  phClick(t + .06, .05); phTone([2600], t + .14, .14, .03, "TANDEM WINK · READY FOR KP"); return t + .3; }
function phSit(){ let t = phTone([913.8], 0, .274, .03, "SIT · VACANT / INTERCEPT"); t = phTone([1370.6], t + .004, .274, .03, "SIT · 914 → 1371 → 1777 Hz"); return phTone([1776.7], t + .004, .38, .03, "SIT · INTERCEPT"); }
function phReorder(){ let t = 0; for(let i = 0; i < 4; i++) t = phTone([480, 620], t, .24, .025, "REORDER · FAST BUSY") + .24; return t; }
function phPulse(d){ const n = d === "0" ? 10 : +d; if(!n) return 0; phMon("10 PPS · ROTARY PULSE ×" + n, n*100 + 80); let t = ac ? ac.currentTime : 0; for(let i = 0; i < n; i++){ phClick(t, .055); t += .1; } return t; }
function phRing(style){
  if(style === "uk"){ let t = phTone([400, 450], 0, .4, .022, "UK DOUBLE RING"); return phTone([400, 450], t + .2, .4, .022, "UK DOUBLE RING"); }
  if(style === "au"){ let t = phTone([400, 425], 0, .4, .022, "AU DOUBLE RING"); return phTone([400, 425], t + .2, .4, .022, "AU DOUBLE RING"); }
  if(style === "eu") return phTone([425], 0, 1.0, .022, "EU RINGBACK");
  if(style === "jp") return phTone([400, 416], 0, 1.0, .02, "JP 400 Hz/16 Hz RINGBACK");
  if(style === "fr") return phTone([440], 0, .9, .022, "FR 440 Hz RINGBACK");
  return phTone([440, 480], 0, 1.1, .022, "NORTH AMERICAN RINGBACK");
}
/* The real thing: Evan Doorbell recorded the network from 1970 on and narrates what you hear. His first programme plays
   here from his own YouTube channel, loaded only when asked for (that request goes to YouTube); the rest are on his site. */
const TAPE_HERE = /^(127\.0\.0\.1|localhost)$/.test(location.hostname);
/* folded behind a small "? Learn more" in the boxes (D); the tapes page opens it */
const TAPES = `<details class="tapes" style="border-top:1px solid #888;margin-top:10px;padding-top:6px;font-size:12px"><summary style="cursor:pointer;opacity:.85">? Learn more: the real phone network</summary><div style="margin-top:6px">Hear the real network: <b>Evan Doorbell's Phone Tapes</b>, recorded from 1970 on and narrated by the man who made them.<br>
  <button id="ed_play" style="margin-top:6px">▶ How I Became a Phone Phreak, part 1${TAPE_HERE ? "" : " ↗"}</button> <a href="https://evan-doorbell.com/group-1-playlist/" target="_blank" rel="noopener">all the tapes ↗</a><div id="ed_box"></div>
  <div style="margin-top:8px">The whole story is a book: <a href="https://explodingthephone.com/" target="_blank" rel="noopener"><b>Exploding the Phone</b> by Phil Lapsley ↗</a></div></div></details>`;
/* YouTube refuses to play in a frame unless it is told the address of the page around it. On this PC (127.0.0.1) that says
   nothing, so the tape plays in the box; from any other address it opens in a tab of its own and the address stays here. */
/* Central #dlgx / backdrop close wiring lives in windows-ui.js via closeSetupModal(). */
function tapesWire(){
  $("#ed_play").onclick = () => { if(!TAPE_HERE){ const a = document.createElement("a"); a.href = "https://www.youtube.com/watch?v=I9yYQ2OyVhM"; a.target = "_blank"; a.rel = "noopener noreferrer"; a.click(); return; }
    const f = document.createElement("iframe"); f.src = "https://www.youtube-nocookie.com/embed/I9yYQ2OyVhM?autoplay=1"; f.allow = "autoplay; encrypted-media"; f.referrerPolicy = "strict-origin"; f.title = "Evan Doorbell: How I Became a Phone Phreak, part 1";
    f.style.cssText = "width:100%;aspect-ratio:16/9;border:0;margin-top:8px;background:#000"; $("#ed_box").replaceChildren(f); $("#ed_play").remove(); };
  const cleanup = () => { hangUp(); clearTimeout(beigeBox.t); clearTimeout(redBox.t); if(bonusModalCleanup === cleanup) bonusModalCleanup = null; };
  resetBonusCleanup(cleanup);
  $("#cl").onclick = () => { cleanup(); $("#setupBody").innerHTML = ""; $("#setup").classList.remove("show"); };
}   /* closing stops the tape & pending calls */
function tapes(){ resetBonusCleanup(null); $("#setup .h").textContent = "Evan Doorbell's Phone Tapes"; $("#setupBody").innerHTML = `<div class="lore" style="min-height:0;margin-top:0">${loreNext()}</div>` + TAPES.replace('<details class="tapes"', '<details class="tapes" open') + `<div style="margin-top:10px"><button id="cl">Hang up</button></div>`; tapesWire(); $("#setup").classList.add("show"); }
/* ================= the area-code map =================
   The codes dialled on the blue box (ra_codes) lit on a green map. A code never dialled is not drawn, so nothing is
   spoiled; the window opens from a MAP button the blue box shows after the first one. Click lit codes in order for a road
   trip (a dashed, numbered road); DIAL ROUTE queues each stop's song after the one playing. Wheel or pinch zooms, drag pans;
   zoomed in, the zip eggs found inside a lit code show as small dots, and they can be stops too.
   Points: each code's main city from the US Census Bureau 2024 Gazetteer (places; ZCTAs for the zips) and, outside the US,
   Natural Earth populated places, both public domain, rounded to 0.1 degree (pre-computed offline). Only the codes the blue box answers. The outline is hand drawn. No
   tiles, nothing fetched. */
const AM_PTS = new Map("201:-74,40.9;202:-77,38.9;203:-72.9,41.3;204:-97.2,49.9;205:-86.8,33.5;206:-122.4,47.6;207:-70.2,43.6;208:-116.2,43.6;209:-121.3,38;210:-98.5,29.5;212:-73.9,40.7;213:-118.4,34;214:-96.8,32.8;215:-75.1,40;216:-81.7,41.5;217:-88.3,40.1;218:-92.1,46.8;219:-87.3,41.6;220:-82.1,39.3;223:-76.9,40.3;224:-88,42.1;225:-91.1,30.4;226:-81.2,43;227:-77.1,39;228:-88.9,30.4;229:-84.2,31.6;231:-86.3,43.2;234:-81.5,41.1;235:-91.5,37;236:-123.1,49.3;239:-81.8,26.6;240:-77.1,39;242:-77.4,25.1;246:-59.6,13.1;248:-83.3,42.6;249:-81,46.5;250:-123.4,48.4;251:-88.1,30.7;252:-77.4,35.6;253:-122.5,47.3;254:-97.2,31.6;256:-86.7,34.7;257:-123.1,49.3;260:-85.1,41.1;262:-88.2,43;263:-73.6,45.5;264:-62.7,17.3;267:-75.1,40;268:-52.7,47.6;269:-85.6,42.3;270:-86.4,37;272:-77,41.2;274:-88.7,44.4;276:-82.6,36.9;279:-121.5,38.6;281:-95.4,29.8;283:-84.5,39.1;284:-64.7,17.8;289:-79.8,43.2;301:-77.1,39;302:-75.5,39.7;303:-104.9,39.8;304:-81.6,38.3;305:-80.2,25.8;306:-106.7,52.2;307:-104.8,41.1;308:-98.4,40.9;309:-89.6,40.8;310:-118.2,33.9;312:-87.7,41.8;313:-83.1,42.4;314:-90.2,38.6;315:-76.1,43;316:-97.3,37.7;317:-86.1,39.8;318:-93.8,32.5;319:-91.7,42;320:-94.2,45.5;321:-80.8,28.4;323:-118.4,34;324:-81.7,30.3;325:-99.7,32.5;326:-84.2,39.8;327:-90.7,35.8;329:-74,41.9;330:-81.5,41.1;331:-88.3,41.8;332:-73.9,40.7;334:-86.3,32.3;336:-79.8,36.1;337:-92,30.2;339:-71,42.5;340:-64.7,17.8;341:-122.2,37.8;343:-75.7,45.4;345:100.3,5.4;346:-95.4,29.8;347:-73.9,40.7;350:-121.3,38;351:-71.3,42.6;352:-82.3,29.7;353:-89.4,43.1;354:-73.6,45.5;357:-119.8,36.8;360:-122.6,45.6;361:-97.2,27.8;363:-73.6,42.5;364:-86.4,37;365:-79.4,43.7;367:-71.2,46.8;368:-114.1,51.1;369:-122.7,38.4;380:-83,40;382:-81.2,43;385:-111.9,40.8;386:-81.1,29.2;401:-71.4,41.8;402:-96.1,41.3;403:-114.1,51.1;404:-84.4,33.8;405:-97.5,35.5;406:-108.6,45.8;407:-81.3,28.4;408:-121.8,37.3;409:-94.1,30.1;410:-76.6,39.3;412:-80,40.4;413:-72.5,42.1;414:-88,43.1;415:-122.4,37.8;416:-79.4,43.7;417:-93.3,37.2;418:-71.2,46.8;419:-83.6,41.7;423:-85.2,35.1;424:-118.2,33.9;425:-122.2,47.6;428:-66.1,45.3;430:-94.8,32.5;431:-97.2,49.9;432:-102.3,31.9;434:-78.5,38;435:-113.6,37.1;436:-81.7,41.4;437:-79.4,43.7;438:-73.6,45.5;440:-81.3,41.7;441:-79.8,43.2;442:-117.4,34.5;443:-76.6,39.3;445:-75.1,40;447:-87.6,40.1;448:-84.3,30.5;450:-73.6,45.5;457:-93.8,32.5;458:-123.1,44.1;463:-86.1,39.8;464:-87.8,41.6;465:-73.9,40.7;468:-71.9,45.4;469:-96.8,32.8;470:-84.4,33.8;471:-90,35;472:-79.5,34.8;473:-61.7,12.1;474:-104.6,50.5;475:-72.9,41.3;478:-83.6,32.9;479:-94.4,35.3;480:-112.1,33.6;483:-86.3,32.3;484:-75.1,40;501:-92.4,34.7;502:-85.7,38.2;503:-122.6,45.5;504:-89.9,30.1;505:-106.6,35.1;506:-64.8,46.1;507:-92.5,44;508:-71.4,42.3;509:-117.4,47.7;510:-122.2,37.8;512:-97.8,30.3;513:-84.5,39.1;514:-73.6,45.5;515:-93.6,41.6;516:-73.6,42.5;517:-84.6,42.7;518:-73.8,42.7;519:-81.2,43;520:-110.9,32.2;530:-121.6,39.2;531:-96.1,41.3;534:-89.4,45.6;539:-95.9,36.1;540:-80,37.3;541:-123.1,44.1;548:-81.2,43;551:-74.1,40.7;557:-90.2,38.6;559:-119.8,36.8;561:-80.1,26.7;562:-118.2,33.8;563:-90.6,41.6;564:-122.7,47.5;567:-83.6,41.7;570:-75.7,41.4;571:-78.2,38.7;572:-97.5,35.5;573:-92.3,38.9;574:-86.3,41.7;575:-106.8,32.3;579:-73.6,45.5;580:-98.4,34.6;581:-71.2,46.8;582:-77.8,40.8;584:-97.2,49.9;585:-77.6,43.2;586:-82.9,42.6;587:-114.1,51.1;601:-90.2,32.3;602:-112.1,33.6;603:-71.4,43;604:-123.1,49.3;605:-96.7,43.5;606:-84.1,36.9;607:-75.9,42.1;608:-89.4,43.1;609:-74.5,39.4;610:-75.1,40;612:-93.3,45;613:-75.7,45.4;614:-83,40;615:-86.8,36.2;616:-85.7,43;617:-71,42.3;618:-90,38.7;619:-117.1,32.8;620:-97.9,38.1;621:-95.2,29.7;623:-112.1,33.6;624:-78.9,42.9;626:-118.1,34.1;628:-122.4,37.8;629:-86.8,36.2;630:-88.2,41.7;631:-73.3,40.8;636:-90.5,38.8;639:-104.6,50.5;640:-74.5,39.4;641:-93.2,43.1;645:-80.2,25.8;646:-73.9,40.7;647:-79.4,43.7;649:-71.1,21.5;650:-122.1,37.4;651:-93.1,44.9;656:-82.5,28;657:-117.8,33.9;658:-76.8,18;659:-86.8,33.5;660:-93.2,38.7;661:-119,35.4;662:-88.7,34.3;664:-4.2,50.4;667:-76.6,39.3;669:-121.8,37.3;670:145.8,15.2;671:144.8,13.5;672:-123.1,49.3;678:-84.4,33.8;679:-83.1,42.4;680:-76.1,43;681:-81.6,38.3;682:-97.1,32.7;683:-78.3,44.3;684:-170.7,-14.3;686:-77.5,37.5;689:-81.3,28.4;701:-96.8,46.9;702:-115.3,36.2;703:-78.2,38.7;704:-80.8,35.2;705:-79.7,44.4;706:-82,33.5;707:-122.7,38.4;708:-87.9,41.8;709:-52.7,47.6;712:-96.4,42.5;713:-95.4,29.8;714:-117.8,33.9;715:-91.5,44.8;716:-78.9,42.9;717:-76.9,40.3;718:-73.9,40.7;719:-104.8,38.9;720:-104.9,39.8;721:-62.7,17.3;724:-79.5,40.3;725:-115.3,36.2;726:-98.5,29.5;727:-82.8,28;728:-80.1,26.7;729:-82.4,36.3;730:-89.1,38.5;731:-88.8,35.7;732:-74.4,40.5;734:-83.7,42.3;737:-97.8,30.3;738:-118.4,34;740:-82.4,40.1;742:-79.4,43.7;743:-79.8,36.1;747:-118.4,34.3;748:-105.1,40.5;753:-75.7,45.4;754:-80.1,26.1;757:-76.2,36.9;758:-61,14;760:-117.3,33.2;762:-84.9,32.5;763:-93.3,45.1;765:-86.9,40.4;767:-61.4,15.3;769:-90.2,32.3;770:-84.5,34;771:-77,38.9;772:-80.4,27.3;773:-87.7,41.8;774:-71.8,42.3;775:-119.8,39.5;778:-123.1,49.3;779:-89.1,42.3;780:-113.5,53.6;781:-71.2,42.4;782:-63.6,44.7;784:-61.2,13.2;785:-95.7,39;786:-80.2,25.8;787:-66.1,18.4;801:-111.9,40.8;802:-73.2,44.5;803:-80.9,34;804:-77.5,37.5;805:-119.2,34.2;806:-101.9,33.6;807:-89.3,48.4;808:-157.9,21.3;809:-69.9,18.5;810:-83.7,43;812:-87.5,38;813:-82.5,28;814:-80.1,42.1;815:-89.1,42.3;816:-94.6,39.1;817:-97.3,32.8;818:-118.4,34;819:-75.7,45.4;820:-119,34.2;821:-82.2,34.2;825:-114.1,51.1;826:-80.7,37.3;828:-82.6,35.6;829:-69.9,18.5;830:-98.1,29.7;831:-121.6,36.7;832:-95.4,29.8;835:-75.1,40;837:-122.4,40.6;838:-73.8,42.7;839:-80.9,34;840:-117.8,34.1;843:-80,32.8;845:-73.9,41.7;847:-87.8,42.1;848:-74.4,40.5;849:-69.9,18.5;850:-87.2,30.4;854:-80,32.8;856:-75.1,39.9;857:-71,42.3;858:-117.1,32.8;859:-84.5,38.1;860:-72.7,41.8;861:-89.6,40.8;862:-74.2,40.7;863:-82,28.1;864:-82.4,34.8;865:-83.9,36;867:-114.4,62.4;868:-64.9,-14.8;869:-62.7,17.3;870:-90.7,35.8;872:-87.7,41.8;873:-71.9,45.4;876:-76.8,18;878:-80,40.4;879:-52.7,47.6;901:-90,35.1;902:-63.6,44.7;903:-95.3,32.3;904:-81.7,30.3;905:-79.8,43.2;906:-87.4,46.6;907:-149.3,61.2;908:-74.2,40.7;909:-117.6,34;910:-79,35.1;912:-81.2,32;913:-94.7,39.1;914:-73.9,40.9;915:-106.4,31.8;916:-121.5,38.6;917:-73.9,40.7;918:-95.9,36.1;919:-78.6,35.8;920:-88,44.5;924:-92.5,44;925:-122,38;928:-114.5,32.5;929:-73.9,40.7;930:-87.5,38;931:-87.3,36.6;934:-72.7,41;936:-95.5,30.3;937:-84.2,39.8;938:-86.7,34.7;939:-66.2,18.4;940:-98.5,33.9;941:-82.5,27.3;942:-79.4,43.7;943:-84.4,33.8;945:-97,32.7;947:-83.4,42.8;948:-76.2,36.9;949:-117.8,33.7;951:-117.4,33.9;952:-93.3,44.8;954:-80.1,26.1;956:-99.5,27.6;959:-72.7,41.8;970:-105.1,40.5;971:-122.6,45.5;972:-96.8,32.8;973:-74.2,40.7;975:-94.6,39.1;978:-71.3,42.6;979:-96.3,30.6;980:-80.8,35.2;983:-104.9,39.8;984:-78.6,35.8;985:-90.7,29.6;986:-116.2,43.6;989:-84,43.4".split(";").map(r => { const [c, xy] = r.split(":"); return [c, xy.split(",").map(Number)]; }));
const AM_US = [[-124.7,48.4],[-123,46.2],[-124.2,43],[-124.4,40.4],[-122.4,37.2],[-120.6,34.6],[-117.1,32.5],[-114.7,32.7],[-111,31.3],[-108.2,31.3],[-106.5,31.8],[-104,29.5],[-103,29],[-101.4,29.8],[-99.5,27.5],[-97.4,25.9],[-97.4,27.8],[-95,29.3],[-93.8,29.7],[-91,29.2],[-89.2,29.1],[-89.6,30.2],[-88,30.4],[-85.3,29.7],[-84,30],[-82.7,27.5],[-81.3,25.2],[-80.1,25.8],[-80.6,28.4],[-81.4,30.7],[-79.2,33.2],[-75.6,35.2],[-76,37],[-75.2,38.4],[-74,39.7],[-74,40.6],[-71.9,41.3],[-70,41.7],[-70.7,42.9],[-70.2,43.7],[-67,44.8],[-67.8,47.1],[-69.2,47.4],[-71.4,45],[-74.9,45],[-76.8,43.6],[-79,43.3],[-79,42.8],[-82.4,41.7],[-83.1,42.1],[-82.4,43],[-82.1,45.3],[-84.6,45.8],[-84.1,46.5],[-88.4,48.3],[-89.6,48],[-95.2,49],[-123.3,49],[-124.7,48.4]];
/* zip eggs: five digits on the blue box. Each song is pinned to the track checked on Spotify (title and artist search if it
   is gone, the line if nothing is found). Places, ids and the venue facts come from the zip-songs research report
   (2026-11-15; sources there); dots are Census 2024 ZCTA internal points (public domain), so a dot is the zip's middle,
   never an address. 303, 909 and 808 keep their own lore:
   Acid Tracks gets a Chicago dot under 312, and the 808 drum-machine egg lights a Bronx dot. */
const ZIP_SONGS = { "90210":{ codes:["310", "424"], at:[-118.41, 34.1], where:"Beverly Hills", song:["90210", "Travis Scott", "51EC3I1nQXpec4gDk0mQyP"], line:"Beverly Hills, 90210. Five digits everybody knows from television." },
  "90059":{ codes:["323", "213"], at:[-118.25, 33.93], where:"Watts, Los Angeles", song:["90059", "Jay Rock", "7g6v9wBRhWq6FZGZrAELZh"], line:"Watts, 90059. He put the zip code on the album." },
  "48208":{ codes:["313"], at:[-83.09, 42.35], where:"Detroit (Hitsville U.S.A.)", song:["Stop! In The Name Of Love", "The Supremes", "52FlwUMMDnTK8TGkCag9Jd"], line:"Detroit, 48208. Hitsville U.S.A. The Supremes in Studio A." },
  "38103":{ codes:["901"], at:[-90.06, 35.15], where:"Memphis (Sun Studio)", song:["I Walk the Line", "Johnny Cash", "7ijNqRvwWCkF2RG5oHoKCA"], line:"Memphis, 38103. Sun Studio on Union Avenue. A Sun record." },
  "98121":{ codes:["206"], at:[-122.35, 47.62], where:"Seattle (Belltown)", song:["Smells Like Teen Spirit", "Nirvana", "4CeeEOM32jQcH3eN9Q2dGj"], line:"Seattle, 98121. Belltown and The Crocodile. Nirvana played that room." },
  "94710":{ codes:["510"], at:[-122.31, 37.86], where:"Berkeley (924 Gilman)", song:["American Idiot", "Green Day", "6HlE0n2QzYKa5A9pEzW7ZU"], line:"Berkeley, 94710. 924 Gilman Street, the all-ages room Green Day came up in." },
  "07003":{ codes:["973", "862"], at:[-74.19, 40.81], where:"Bloomfield (Holsten's)", song:["Don't Stop Believin'", "Journey", "4bHsxqR3GMrXTxEPLuK5ue"], line:"Bloomfield, 07003. Holsten's. One more quarter in the jukebox." },
  "33135":{ codes:["305", "786"], at:[-80.24, 25.77], where:"Miami (Little Havana)", song:["I Know You Want Me (Calle Ocho)", "Pitbull", "4iIjKHcdGe9C7z6iaqYlw7"], line:"Miami, 33135. Calle Ocho runs through Little Havana." },
  "94606":{ codes:["510"], at:[-122.24, 37.79], where:"Oakland (FM Smith Park)", song:["5 Minutes of Funktown", "Ezale", "42F5VGDOOND94GxJ3RiJ0c"], line:"Oakland, 94606. East Oakland. Funktown has a map dot now." },
  "10472":{ codes:["718", "347", "929", "808"], at:[-73.87, 40.83], where:"The Bronx (Bronx River)", song:["Planet Rock", "Afrika Bambaataa", "4FupIlegZgvXUuK79qcoKW"], line:"The Bronx, 10472. Bronx River, 1982. The 808 has a return address." },
  "60661":{ codes:["312"], at:[-87.64, 41.88], where:"Chicago (the Warehouse)", song:["Acid Tracks", "Phuture", "2aLXJJ2zOsBJlGTxiG0yMi"], line:"Chicago, 60661. The Warehouse block. Chicago house, and the acid came out of it." },
  "21230":{ codes:["410", "443"], at:[-76.63, 39.27], where:"Baltimore (the Paradox)", song:["Dance My Pain Away", "Rod Lee", "6MP8D1BNhOBRix0GDRP2SO"], line:"Baltimore, 21230. The Paradox on Russell Street. Baltimore club." },
  "10026":{ codes:["212", "646", "332"], at:[-73.95, 40.8], where:"Central Harlem", song:["212", "Azealia Banks", "7mDKRYiqejoHzP7dQGxLys"], line:"Central Harlem, 10026. The area code was the title." },
  "87106":{ codes:["505"], at:[-106.61, 35.01], where:"Albuquerque (the studio lot)", song:["Baby Blue - Remastered 2010", "Badfinger", "6S3JlDAGk3uu3NtZbPnuhS"], line:"Albuquerque, 87106. The studio lot. Baby Blue played the show out." },
  /* Northeast Landmarks */
  "10003":{ codes:["212", "646", "332"], at:[-73.99, 40.73], where:"Manhattan (CBGB & Bowery)", song:["Blitzkrieg Bop", "Ramones"], line:"315 Bowery, 10003. Sticky beer floors, brick walls, and 1-2-3-4!" },
  "10014":{ codes:["212", "646", "332"], at:[-74.01, 40.73], where:"Greenwich Village (Village Vanguard)", song:["So What", "Miles Davis"], line:"Seventh Avenue South, 10014. Down the cellar stairs to the Village Vanguard." },
  "10013":{ codes:["212", "646", "332"], at:[-74.01, 40.72], where:"Tribeca (Hook & Ladder 8)", song:["Ghostbusters", "Ray Parker Jr."], line:"North Moore Street, 10013. Ecto-1 is double-parked outside Hook & Ladder 8." },
  "10019":{ codes:["212", "646", "332"], at:[-73.99, 40.77], where:"Midtown (Studio 54)", song:["Le Freak", "CHIC"], line:"West 54th Street, 10019. Velvet rope outside the old theater marquee." },
  "11206":{ codes:["718", "347", "929"], at:[-73.94, 40.70], where:"Brooklyn (Marcy & Bed-Stuy)", song:["99 Problems", "JAY-Z"], line:"Brooklyn, 11206. Marcy Projects courtyards and street corners." },
  "11101":{ codes:["718", "347", "929"], at:[-73.94, 40.75], where:"Queensbridge", song:["N.Y. State of Mind", "Nas"], line:"Queensbridge, 11101. Across the 59th Street Bridge into 41st Avenue." },
  "10304":{ codes:["718", "347", "929"], at:[-74.09, 40.61], where:"Staten Island (Shaolin)", song:["Protect Ya Neck", "Wu-Tang Clan"], line:"Staten Island, 10304. Park Hill rooftops and RZA's basement sampler." },
  "07712":{ codes:["732", "848"], at:[-74.01, 40.22], where:"Asbury Park (The Stone Pony)", song:["Born to Run", "Bruce Springsteen"], line:"Asbury Park, 07712. Ocean Avenue salt air outside The Stone Pony." },
  "19107":{ codes:["215", "267", "445"], at:[-75.16, 39.95], where:"Philadelphia (Sigma Sound)", song:["TSOP (The Sound of Philadelphia)", "MFSB"], line:"212 N. 12th Street, 19107. Sigma Sound Studios strings and velvet horns." },
  "02115":{ codes:["617", "857"], at:[-71.09, 42.34], where:"Boston (Fenway & Symphony)", song:["Sweet Caroline", "Neil Diamond"], line:"Boston, 02115. Yawkey Way stadium speakers ready for the eighth inning." },
  "18503":{ codes:["570", "272"], at:[-75.66, 41.41], where:"Scranton (Electric City)", song:["The Office Theme", "The Scrantones"], line:"Scranton, 18503. Electric City welcome sign and a Dunder Mifflin piano." },
  /* California & West Coast Landmarks */
  "90220":{ codes:["310", "424"], at:[-118.23, 33.89], where:"Compton", song:["Straight Outta Compton", "N.W.A."], line:"Compton, 90220. Rosecrans and Wilmington on full blast." },
  "90069":{ codes:["310", "424", "323"], at:[-118.38, 34.09], where:"West Hollywood (Sunset Strip)", song:["Welcome to the Jungle", "Guns N' Roses"], line:"Sunset Boulevard, 90069. Whisky a Go Go and Troubadour neon." },
  "90028":{ codes:["323", "213"], at:[-118.33, 34.10], where:"Hollywood (Capitol Tower)", song:["Good Vibrations", "The Beach Boys"], line:"Vine Street, 90028. The round Capitol Records tower spire blinking in Morse." },
  "90806":{ codes:["562"], at:[-118.19, 33.80], where:"Long Beach (VIP Records)", song:["Gin and Juice", "Snoop Dogg"], line:"Pacific Coast Highway, 90806. The world-famous VIP Records sign." },
  "94117":{ codes:["415", "628"], at:[-122.44, 37.77], where:"San Francisco (Haight-Ashbury)", song:["White Rabbit", "Jefferson Airplane"], line:"Haight & Ashbury, 94117. Psychedelic posters taped in the record shop window." },
  "94590":{ codes:["707"], at:[-122.25, 38.10], where:"Vallejo (The Crest)", song:["Feelin' Myself", "Mac Dre"], line:"Vallejo, 94590. Crestside speakers shaking the whole block." },
  "91505":{ codes:["818", "747"], at:[-118.34, 34.16], where:"Burbank (Studio Row)", song:["Back in Time", "Huey Lewis & The News"], line:"Burbank, 91505. Soundstages, DeLoreans, and Twin Pines parking lots." },
  "92802":{ codes:["714", "657"], at:[-117.92, 33.81], where:"Anaheim", song:["Just a Girl", "No Doubt"], line:"Anaheim, 92802. Beacon Street garage rehearsals in Orange County." },
  "93030":{ codes:["805", "820"], at:[-119.18, 34.20], where:"Oxnard", song:["All Caps", "Madvillain"], line:"Oxnard, 93030. Lootpack record crates stacked beside a SP-1200." },
  "97205":{ codes:["503", "971"], at:[-122.69, 45.52], where:"Portland (Crystal Ballroom)", song:["Between the Bars", "Elliott Smith"], line:"Burnside Street, 97205. Bouncy ballroom floorboards under Pacific rain." },
  "92101":{ codes:["619", "858"], at:[-117.16, 32.72], where:"San Diego (Gaslamp & Casbah)", song:["Dammit", "blink-182"], line:"Downtown San Diego, 92101. Ketner Boulevard distortion after dusk." },
  /* South & Southeast Landmarks */
  "30318":{ codes:["404", "470"], at:[-84.43, 33.79], where:"Atlanta (The Dungeon)", song:["SpottieOttieDopaliscious", "Outkast"], line:"Westside Atlanta, 30318. Red clay basement walls and brass fanfare." },
  "70116":{ codes:["504"], at:[-90.06, 29.96], where:"New Orleans (French Quarter)", song:["When the Saints Go Marching In", "Louis Armstrong"], line:"Frenchmen Street, 70116. Brass second-line marching down Esplanade." },
  "37203":{ codes:["615", "629"], at:[-86.79, 36.15], where:"Nashville (Music Row & Ryman)", song:["9 to 5", "Dolly Parton"], line:"16th Avenue South, 37203. RCA Studio B acoustic baffles and church pews." },
  "38116":{ codes:["901"], at:[-90.02, 35.04], where:"Memphis (Graceland)", song:["Suspicious Minds", "Elvis Presley"], line:"Elvis Presley Boulevard, 38116. Music-note wrought-iron gates in Whitehaven." },
  "38614":{ codes:["662"], at:[-90.57, 34.20], where:"Clarksdale (The Crossroads)", song:["Cross Road Blues", "Robert Johnson"], line:"Highway 61 & 49, 38614. The Delta Crossroads at midnight." },
  "30601":{ codes:["706", "762"], at:[-83.38, 33.96], where:"Athens (40 Watt Club)", song:["Radio Free Europe", "R.E.M."], line:"Washington Street, 30601. 40 Watt Club flyers and Rickenbacker chime." },
  "33139":{ codes:["305", "786"], at:[-80.13, 25.79], where:"Miami Beach (Ocean Drive)", song:["Crockett's Theme", "Jan Hammer"], line:"Ocean Drive, 33139. Pastel Art Deco neon and Ferrari Daytona synthwave." },
  "20009":{ codes:["202", "771"], at:[-77.04, 38.92], where:"Washington D.C. (U Street & 9:30 Club)", song:["Bustin' Loose", "Chuck Brown"], line:"U Street, 20009. Go-go percussion echoing past Black Broadway." },
  "23451":{ codes:["757", "948"], at:[-76.00, 36.85], where:"Virginia Beach (Oceanfront)", song:["Grindin'", "Clipse"], line:"Virginia Beach, 23451. Star Trak drum-machine minimalism on the boardwalk." },
  "35661":{ codes:["256", "938"], at:[-87.67, 34.74], where:"Muscle Shoals (FAME Studios)", song:["Mustang Sally", "Wilson Pickett"], line:"Avalon Avenue, 35661. Swampers rhythm section cutting hit records by the river." },
  /* Texas, Southwest & Mountain Landmarks */
  "78701":{ codes:["512", "737"], at:[-97.74, 30.27], where:"Austin (Sixth Street & Antone's)", song:["Pride and Joy", "Stevie Ray Vaughan"], line:"Austin, 78701. Home of the Blues neon humming over Sixth Street." },
  "77021":{ codes:["713", "281", "832"], at:[-95.36, 29.70], where:"Houston (Third Ward)", song:["June 27", "DJ Screw"], line:"Third Ward, 77021. Screwed Up Records dual-turntable pitch faders dropped low." },
  "89109":{ codes:["702", "725"], at:[-115.17, 36.12], where:"Las Vegas (The Strip)", song:["Viva Las Vegas", "Elvis Presley"], line:"Las Vegas Boulevard, 89109. Ten thousand neon bulbs reflecting off the desert sky." },
  "79901":{ codes:["915"], at:[-106.49, 31.76], where:"El Paso (Rosa's Cantina)", song:["El Paso", "Marty Robbins"], line:"West El Paso, 79901. Out in the West Texas town, Rosa's Cantina still pours." },
  "80465":{ codes:["303", "720"], at:[-105.21, 39.66], where:"Morrison (Red Rocks)", song:["Sunday Bloody Sunday", "U2"], line:"Morrison, 80465. Sandstone amphitheater acoustics at 6,450 feet." },
  "75226":{ codes:["214", "469", "972"], at:[-96.78, 32.78], where:"Dallas (Deep Ellum)", song:["On & On", "Erykah Badu"], line:"Elm Street, 75226. Deep Ellum brick murals and upright-bass grooves." },
  /* Midwest & Great Lakes Landmarks */
  "55403":{ codes:["612"], at:[-93.28, 44.97], where:"Minneapolis (First Avenue)", song:["Purple Rain", "Prince"], line:"7th Street North, 55403. Silver stars painted along First Avenue's wall." },
  "44114":{ codes:["216"], at:[-81.69, 41.50], where:"Cleveland (Rock Hall & Euclid Ave)", song:["Cleveland Rocks", "Ian Hunter"], line:"East 9th Pier, 44114. Moondog Coronation echoes off the lakefront." },
  "60616":{ codes:["312", "872"], at:[-87.62, 41.84], where:"Chicago (2120 S. Michigan - Chess)", song:["Mannish Boy", "Muddy Waters"], line:"2120 S. Michigan Ave, 60616. Chess Records echo chamber down the hallway." },
  "63103":{ codes:["314", "557"], at:[-90.22, 38.63], where:"St. Louis (Delmar & Union Station)", song:["Johnny B. Goode", "Chuck Berry"], line:"St. Louis, 63103. Duck-walk amplifiers warm up near Market Street." },
  "64108":{ codes:["816", "975"], at:[-94.58, 39.09], where:"Kansas City (18th & Vine)", song:["Jumpin' at the Woodside", "Count Basie"], line:"18th & Vine, 64108. Mutual Musicians Foundation jam session running past dawn." },
  "48104":{ codes:["734"], at:[-83.74, 42.28], where:"Ann Arbor (State Street)", song:["I Wanna Be Your Dog", "The Stooges"], line:"Ann Arbor, 48104. Feedback echoing out of State Street basements." },
  "15217":{ codes:["412", "878"], at:[-79.92, 40.43], where:"Pittsburgh (Blue Slide Park)", song:["Party on Fifth Ave.", "Mac Miller"], line:"Squirrel Hill, 15217. Frick Park benches beside the blue playground slide." } };
function zipCall(num){ const z = Object.hasOwn(ZIP_SONGS, num) ? ZIP_SONGS[num] : null; if(!z) return "";
  if(!tok){ const first = Array.isArray(z.song?.[0]) ? z.song[0] : z.song; const label = Array.isArray(first) && first[0] && first[1] ? first[0] + " - " + first[1] : ""; return z.line + (label ? " (" + label + " - connect Spotify to play.)" : " Nothing is connected at this end. Connect Spotify and dial again."); }
  const me = ++callTok, live = () => me === callTok && $("#bb_lore"), say = s => { const l = $("#bb_lcd"); if(l && live()) l.textContent = "KP " + num + " ST · " + s; };
  setTimeout(() => say("RINGING"), 0);   /* it rings like the other calls until the record starts (and the egg check waits for it) */
  setTimeout(async () => { if(!live()) return; const t = await eggPlay(z.song); say("CONNECTED"); if(!t && live()) $("#bb_lore").textContent += " The record is not in this jukebox."; }, 1100);
  return z.line; }
const AM_BOX = [-128, -52, 23, 56], AM_K = Math.cos(40*Math.PI/180), AM_ZIPZ = 4;
const am = { z:1, cx:.5, cy:.5, route:[], hover:null, items:[], ptr:new Map(), drag:null, tok:0, said:"" };
{ const r = LS.get("ra_amroute"); if(Array.isArray(r)) am.route = r.filter(x => typeof x === "string" && (AM_PTS.has(x) || /^z:\d{5}$/.test(x) && Object.hasOwn(ZIP_SONGS, x.slice(2)))).slice(0, 40); }
const amLit = () => { const d = new Set(codesDialled()); return [...d].filter(c => AM_PTS.has(c)); };
const amZipLit = lit => { const f = foundGet(), on = new Set(lit); return Object.keys(ZIP_SONGS).filter(n => f["BLUE:" + n] && ZIP_SONGS[n].codes.some(c => on.has(c))); };
function amName(id){ if(id.startsWith("z:")){ const zk = id.slice(2), z = Object.hasOwn(ZIP_SONGS, zk) ? ZIP_SONGS[zk] : null; return z ? z.where : id; }
  const a = AREA.get(id); if(!a) return id; const c = a.p && AREA.get(a.p)?.city ? AREA.get(a.p) : a;
  return (typeof LUDA_CODES !== "undefined" && LUDA_CODES.get(id)) || (c.city ? c.city + (c.st && c.st !== c.city ? ", " + c.st : "") : id); }
/* where a code sits: the main map, or a corner box (Hawaii and the Pacific, Alaska and the north, the Caribbean) */
const amInset = p => p[0] > -50 || p[0] < -129 ? (p[1] > 50 ? "N" : "P") : p[1] > 56 ? "N" : p[1] < 23.5 ? "C" : "";
function amBoxes(W, H){ return { P:{ x:6, y:H - 62, w:118, h:56, t:"HAWAII · PACIFIC" }, N:{ x:6, y:6, w:92, h:46, t:"ALASKA · NORTH" }, C:{ x:W - 160, y:H - 62, w:154, h:56, t:"CARIBBEAN" } }; }
function amBase(W, H){ const [x0, x1, y0, y1] = AM_BOX, s = Math.min((W - 16)/((x1 - x0)*AM_K), (H - 16)/(y1 - y0)), ox = (W - (x1 - x0)*AM_K*s)/2, oy = (H - (y1 - y0)*s)/2;
  return (lon, lat) => [ox + (lon - x0)*AM_K*s, oy + (y1 - lat)*s]; }
const amScr = (b, W, H) => [(b[0] - am.cx*W)*am.z + W/2, (b[1] - am.cy*H)*am.z + H/2];
function amLayout(W, H){ const lit = amLit(), B = amBase(W, H), box = amBoxes(W, H), out = [], free = [], ins = { P:[], N:[], C:[] }, off = am.off = { L:[], R:[], U:[], D:[] };
  for(const c of lit){ const p = AM_PTS.get(c), k = amInset(p); if(k){ ins[k].push([c, p]); continue; } const [x, y] = amScr(B(p[0], p[1]), W, H);
    if(x < -10 || y < -10 || x > W + 10 || y > H + 10){ const dx = x - W/2, dy = y - H/2; off[Math.abs(dx)/W > Math.abs(dy)/H ? (dx < 0 ? "L" : "R") : (dy < 0 ? "U" : "D")].push(c); continue; }   /* off the zoomed view: an edge arrow counts it */
    free.push({ id:c, x, y, tx:x, ty:y, r:3.5 }); }
  const used = Object.keys(ins).filter(k => ins[k].length).map(k => box[k]);   /* the corner boxes that are drawn: nothing sits on them */
  if(am.z >= AM_ZIPZ) for(const n of amZipLit(lit)){ const z = ZIP_SONGS[n], [x, y] = amScr(B(z.at[0], z.at[1]), W, H); if(x < -10 || y < -10 || x > W + 10 || y > H + 10) continue;   /* a zip off the zoomed view is not pinned to its edge */
    free.push({ id:"z:" + n, x, y, tx:x, ty:y, r:2.5, zip:true }); }
  /* crowded codes spread out: each code is a box (its dot and its label), and boxes that overlap push apart, a little at a
     time, while each is pulled gently back to its real spot. One that moved gets a thin line back to where it really is. */
  const same = new Map(); for(const it of free){ const k = Math.round(it.tx) + "," + Math.round(it.ty); same.set(k, (same.get(k) || 0) + 1); it.n = same.get(k) - 1; }
  for(const it of free){ it.w = (it.zip ? 6.2 : 7.4)*(it.zip ? 5 : 3) + 12; if(it.n){ const t = it.n*2.4; it.x += 9*Math.cos(t); it.y += 9*Math.sin(t); } }   /* an overlay on the same city starts beside it */
  const rounds = free.length > 150 ? 24 : 90;
  for(let r = 0; r < rounds; r++){ let moved = false;
    for(let i = 0; i < free.length; i++){ const a = free[i];
      for(let j = i + 1; j < free.length; j++){ const b = free[j], ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x - 6, b.x - 6), oy = Math.min(a.y + 7, b.y + 7) - Math.max(a.y - 7, b.y - 7);
        if(ox <= 0 || oy <= 0) continue; moved = true;
        if(ox*.55 < oy){ const s = (a.x < b.x || a.x === b.x && i < j ? -1 : 1)*Math.min(ox, 14)/2; a.x += s; b.x -= s; } else { const s = (a.y < b.y || a.y === b.y && i < j ? -1 : 1)*Math.min(oy, 14)/2; a.y += s; b.y -= s; } } }
    const pull = r < rounds - 25 ? .04 : 0;   /* the last rounds only push apart, so the pull back never ends on an overlap */
    for(const it of free){ it.x += (it.tx - it.x)*pull; it.y += (it.ty - it.y)*pull; it.x = Math.max(8, Math.min(W - it.w, it.x)); it.y = Math.max(9, Math.min(H - 9, it.y));
      for(const b of used){ const ox = Math.min(it.x + it.w, b.x + b.w + 2) - Math.max(it.x - 6, b.x - 2), oy = Math.min(it.y + 7, b.y + b.h + 2) - Math.max(it.y - 7, b.y - 2);
        if(ox <= 0 || oy <= 0) continue; moved = true; if(ox < oy) it.x += it.x - 6 < b.x ? -ox : ox; else it.y += it.y - 7 < b.y ? -oy : oy; } }
    if(!moved) break; }
  for(const it of free) it.fan = Math.hypot(it.x - it.tx, it.y - it.ty) > 3;
  out.push(...free);
  for(const [k, list] of Object.entries(ins)){ const b = box[k]; list.sort((a, c) => (a[1][0] < -50 ? a[1][0] + 360 : a[1][0]) - (c[1][0] < -50 ? c[1][0] + 360 : c[1][0]));
    const per = Math.max(1, Math.floor((b.w - 8)/34)); list.forEach(([c], n) => out.push({ id:c, x:b.x + 10 + (n % per)*34, y:b.y + 22 + Math.floor(n/per)*13, r:3.5, inset:k })); }
  return out; }
function amDraw(){ const cv = $("#amcv"); if(!cv || !vis.amap) return; const W = cv.clientWidth, H = cv.clientHeight; if(!W || !H) return;
  const k = Math.min(2, devicePixelRatio || 1); if(cv.width !== Math.round(W*k) || cv.height !== Math.round(H*k)){ cv.width = Math.round(W*k); cv.height = Math.round(H*k); }
  const g = cv.getContext("2d"); g.setTransform(k, 0, 0, k, 0, 0); g.fillStyle = "#0b140c"; g.fillRect(0, 0, W, H);
  g.strokeStyle = "rgba(60,255,154,.10)"; g.lineWidth = 1; for(let x = .5; x < W; x += 18){ g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); } for(let y = .5; y < H; y += 18){ g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  const B = amBase(W, H); g.beginPath(); AM_US.forEach(([a, b], i) => { const [x, y] = amScr(B(a, b), W, H); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath();
  const near = am.z > 4; if(near) g.setLineDash([3, 5]); g.fillStyle = near ? "rgba(60,255,154,.03)" : "rgba(60,255,154,.07)"; g.fill(); g.strokeStyle = near ? "rgba(60,255,154,.25)" : "rgba(60,255,154,.55)"; g.lineWidth = 1.5; g.stroke(); g.setLineDash([]);
  const items = am.items = amLayout(W, H), at = new Map(items.map(it => [it.id, it])), box = amBoxes(W, H), insUsed = new Set(items.filter(i => i.inset).map(i => i.inset));
  for(const [kk, b] of Object.entries(box)) if(insUsed.has(kk)){ g.fillStyle = "rgba(11,20,12,.92)"; g.fillRect(b.x, b.y, b.w, b.h); g.strokeStyle = "rgba(60,255,154,.45)"; g.lineWidth = 1; g.strokeRect(b.x + .5, b.y + .5, b.w, b.h); g.fillStyle = "rgba(60,255,154,.55)"; g.font = "9px monospace"; g.textBaseline = "alphabetic"; g.fillText(b.t, b.x + 5, b.y + 11); }
  g.lineWidth = 1; g.strokeStyle = "rgba(60,255,154,.35)"; for(const it of items) if(it.fan){ g.beginPath(); g.moveTo(it.tx, it.ty); g.lineTo(it.x, it.y); g.stroke(); g.fillStyle = "rgba(60,255,154,.5)"; g.fillRect(it.tx - 1, it.ty - 1, 2, 2); }
  const road = am.route.map(id => at.get(id)).filter(Boolean);
  if(road.length > 1){ g.setLineDash([6, 5]); g.strokeStyle = "#ffb43c"; g.lineWidth = 2; g.beginPath(); road.forEach((it, i) => i ? g.lineTo(it.x, it.y) : g.moveTo(it.x, it.y)); g.stroke(); g.setLineDash([]); }
  g.textBaseline = "middle";
  for(const it of items){ const n = am.route.indexOf(it.id), on = n >= 0, hov = am.hover === it.id, lbl = it.zip ? it.id.slice(2) : it.id;
    g.fillStyle = on ? "#ffb43c" : it.zip ? "#7ad7ff" : "#3cff9a"; g.beginPath(); g.arc(it.x, it.y, on ? 5 : hov ? it.r + 1.5 : it.r, 0, 7); g.fill();
    g.font = "bold " + (it.zip ? 10 : 12) + "px monospace"; const tw = g.measureText(lbl).width, left = !it.inset && it.x + 8 + tw > W - 2;
    const lx = left ? it.x - 9 - tw : it.x + (on ? 9 : 6); g.lineWidth = 3; g.lineJoin = "round"; g.strokeStyle = "#0b140c"; g.strokeText(lbl, lx, it.y);   /* a dark edge, so the road never runs through a label */
    g.fillStyle = on ? "#ffd28a" : hov ? "#fff" : it.zip ? "#bfeaff" : "#9dffc8"; g.fillText(lbl, lx, it.y);
    if(on){ g.fillStyle = "#0b140c"; g.font = "bold 8px monospace"; const s = String(n + 1); g.fillText(s, it.x - g.measureText(s).width/2, it.y + .5); } }
  const off = am.off || {}; g.font = "bold 10px monospace"; g.textBaseline = "middle";
  for(const [d, list] of Object.entries(off)){ if(!list.length) continue; const s = String(list.length), tw = g.measureText(s).width;   /* lit codes beyond the zoomed view: one small arrow a side */
    const [x, y] = d === "L" ? [10, H/2] : d === "R" ? [W - 10, H/2] : d === "U" ? [W/2, 10] : [W/2, H - 24], a = { L:Math.PI, R:0, U:-Math.PI/2, D:Math.PI/2 }[d];
    g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = "rgba(60,255,154,.75)"; g.beginPath(); g.moveTo(5, 0); g.lineTo(-3, -5); g.lineTo(-3, 5); g.closePath(); g.fill(); g.restore();
    const lx = d === "L" ? x + 8 : d === "R" ? x - 8 - tw : x - tw/2, ly = d === "U" ? y + 11 : d === "D" ? y - 11 : y;
    g.lineWidth = 3; g.strokeStyle = "#0b140c"; g.strokeText(s, lx, ly); g.fillStyle = "#9dffc8"; g.fillText(s, lx, ly); }
  if(!items.length && !Object.values(off).some(l => l.length)){ g.fillStyle = "rgba(60,255,154,.6)"; g.font = "11px monospace"; g.textAlign = "center"; g.fillText("NO AREA CODES DIALLED YET", W/2, H/2); g.textAlign = "left"; }
  else if(!am.route.length && W > 420){ g.fillStyle = "rgba(60,255,154,.55)"; g.font = "10px monospace"; g.textAlign = "center"; g.fillText("CLICK LIT CODES IN ORDER · DIAL ROUTE PLAYS THEM AS A ROAD TRIP", W/2, H - 8); g.textAlign = "left"; }
  amStat(); }
function amStat(t){ const el = $("#amstat"); if(!el) return; if(t){ am.said = t; clearTimeout(amStat.t); amStat.t = setTimeout(() => { am.said = ""; amStat(); }, 4000); }
  const lit = amLit(), n = lit.length, zN = amZipLit(lit).length;
  const h = am.hover && !am.said ? am.hover.replace(/^z:/, "") + " · " + amName(am.hover).toUpperCase() + (am.hover.startsWith("z:") ? " · ZIP" : "") : "";
  const mapCount = zN ? (am.z >= AM_ZIPZ ? n + " AREA + " + zN + " ZIP ON MAP" : n + " ON THE MAP (" + zN + " ZIP AT 4X ZOOM)") : n + " ON THE MAP";
  el.textContent = am.said || h || mapCount + " · " + (am.route.length ? "ROUTE: " + am.route.map(x => x.replace(/^z:/, "")).join(" › ") : "CLICK LIT CODES IN ORDER"); }
const amSave = () => LS.set("ra_amroute", am.route);
function amHit(x, y){ let best = null, bd = 11; for(const it of am.items){ const d = Math.hypot(it.x - x, it.y - y); if(d < bd){ bd = d; best = it; } } return best; }
function amZoom(f, x, y){ const cv = $("#amcv"), W = cv.clientWidth, H = cv.clientHeight, z = Math.max(1, Math.min(24, am.z*f)); if(z === am.z) return;
  const bx = (x - W/2)/am.z + am.cx*W, by = (y - H/2)/am.z + am.cy*H; am.z = z; am.cx = (bx - (x - W/2)/z)/W; am.cy = (by - (y - H/2)/z)/H; amClamp(); amDraw(); }
function amClamp(){ const m = .5/am.z; am.cx = Math.max(m, Math.min(1 - m, am.cx)); am.cy = Math.max(m, Math.min(1 - m, am.cy)); if(am.z === 1){ am.cx = am.cy = .5; } }
function amZoomTo(code, z){ const cv = $("#amcv"), W = cv.clientWidth, H = cv.clientHeight, p = AM_PTS.get(code); if(!p || amInset(p)) return; const [x, y] = amBase(W, H)(p[0], p[1]); am.z = z; am.cx = x/W; am.cy = y/H; amClamp(); amDraw(); }
/* a stop's song: the code's own song, else the sound the call plays (a trunk city's genre, else the nearest local genre) */
function amSong(id){ if(id.startsWith("z:")){ const zk = id.slice(2), z = Object.hasOwn(ZIP_SONGS, zk) ? ZIP_SONGS[zk] : null; return z ? { song:z.song } : {}; }
  const c = Object.hasOwn(CODE_SONGS, id) ? CODE_SONGS[id] : null; if(c && c.songs.length) return { song:c.songs[0] };
  const pa = AREA.get(id)?.p, tk = Object.hasOwn(TRUNKS, id) ? id : pa && Object.hasOwn(TRUNKS, pa) ? pa : null; if(tk){ const g = TRUNKS[tk].slice(1).map(n => GBY.get(n)).find(Boolean); if(g) return { genre:g }; }
  const a = AREA.get(id); if(!a) return {}; const cc = a.p && AREA.get(a.p)?.city ? AREA.get(a.p) : a, [n] = areaGenre(cc), g = n && GBY.get(n); return g ? { genre:g } : {}; }
/* DIAL ROUTE (enqueue next without interrupting playback):
   every stop is looked up first, then the whole route plays at once as one list, stop after stop. Spotify's own queue is
   never used, so nothing left over in it can cut in. The map's LCD says which stop is on and what comes next. */
async function amResolve(id){ const s = amSong(id);
  if(s.song){ const rows = Array.isArray(s.song[0]) ? s.song : [s.song]; for(const r of rows){ const t = (await eggSongs(r[0], r[1], r[2])).find(t => t.is_playable !== false); if(t) return t; } return null; }
  if(!s.genre) return null;
  try{ const j = await api("/search?type=track&limit=10&q=" + encodeURIComponent(`genre:"${s.genre.n}"`)), items = (j?.tracks?.items || []).filter(t => t?.uri && t.is_playable !== false);
    return items.length ? items[Math.floor(Math.random()*items.length)] : null; }catch{ return null; } }
async function amDial(){ const r = am.route.slice(); if(!r.length) return amStat("CLICK LIT CODES FIRST, THEN DIAL ROUTE"); if(!tok) return amStat("CONNECT SPOTIFY FIRST, THEN DIAL THE ROUTE");
  const me = ++am.tok, got = []; $("#am_dial").classList.add("on");
  for(let i = 0; i < r.length; i++){ if(me !== am.tok) return; amStat("LOOKING UP " + (i + 1) + " OF " + r.length + " · " + r[i].replace(/^z:/, "") + " " + amName(r[i]).toUpperCase()); const t = await amResolve(r[i]); if(t) got.push({ id:r[i], t }); }
  $("#am_dial").classList.remove("on"); if(me !== am.tok) return;
  if(!got.length) return amStat("NO STOP ON THIS ROUTE FOUND A SONG HERE");
  if(await ctl.playCtx({ uris:got.map(g => g.t.uri) }, "list", true, got[0].t) === false) return amStat("SPOTIFY WOULD NOT PLAY THE ROUTE" + (playErr ? ": " + playErr.toUpperCase().slice(0, 40) : ""));
  am.list = got; am.miss = r.length - got.length; amNow(got[0].t.uri); }
/* the LCD on the road: this stop, and the next one */
function amNow(uri = S.track?.uri){ const L = am.list; if(!L || !L.length) return; const i = L.findIndex(g => g.t.uri === uri); if(i < 0) return;
  const nm = g => g.id.replace(/^z:/, "") + " " + amName(g.id).toUpperCase() + " — " + String(g.t.name || "").toUpperCase().slice(0, 28);
  amStat("STOP " + (i + 1) + " OF " + L.length + " · " + nm(L[i]) + (i + 1 < L.length ? "  ›  NEXT " + nm(L[i + 1]) : "  ·  LAST STOP") + (am.miss && i === 0 ? "  (" + am.miss + " STOP" + (am.miss === 1 ? "" : "S") + " HAD NO SONG)" : "")); }
function amBtn(){ if(!$("#bb_lcd") || $("#bb_map") || !amLit().length || !$("#cl")) return; const b = document.createElement("button"); b.id = "bb_map"; b.textContent = "MAP"; b.title = "Every area code dialled so far"; b.onclick = amOpen; $("#cl").before(b); }
function amOpen(){ resetBonusCleanup(null); eggFound("BLUE:map"); $("#setupBody").innerHTML = ""; $("#setup").classList.remove("show"); showWin("amap", true); }
{ const cv = $("#amcv"), xy = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left)*cv.clientWidth/r.width, (e.clientY - r.top)*cv.clientHeight/r.height]; };
  cv.addEventListener("wheel", e => { e.preventDefault(); const [x, y] = xy(e); amZoom(Math.exp(-e.deltaY*.0015), x, y); }, { passive:false });
  cv.addEventListener("pointerdown", e => { try{ cv.setPointerCapture(e.pointerId); }catch{} const p = xy(e); am.ptr.set(e.pointerId, p); am.drag = { x:p[0], y:p[1], cx:am.cx, cy:am.cy, moved:false, d:am.ptr.size === 2 ? Math.hypot(...[...am.ptr.values()].reduce((a, q) => [a[0] - q[0], a[1] - q[1]])) : 0 }; });
  cv.addEventListener("pointermove", e => { const p = xy(e);
    if(!am.ptr.has(e.pointerId)){ const it = amHit(p[0], p[1]), h = it ? it.id : null; if(h !== am.hover){ am.hover = h; cv.style.cursor = h ? "pointer" : "crosshair"; amDraw(); } return; }
    am.ptr.set(e.pointerId, p); const d = am.drag; if(!d) return;
    if(am.ptr.size === 2){ const [a, b] = [...am.ptr.values()], nd = Math.hypot(a[0] - b[0], a[1] - b[1]); if(d.d){ amZoom(nd/d.d, (a[0] + b[0])/2, (a[1] + b[1])/2); d.d = nd; } d.moved = true; return; }
    if(Math.hypot(p[0] - d.x, p[1] - d.y) > 4) d.moved = true; if(d.moved && am.z > 1){ am.cx = d.cx - (p[0] - d.x)/am.z/cv.clientWidth; am.cy = d.cy - (p[1] - d.y)/am.z/cv.clientHeight; amClamp(); amDraw(); } });
  const up = e => { const d = am.drag, p = xy(e); am.ptr.delete(e.pointerId); if(am.ptr.size) return; am.drag = null; if(!d || d.moved) return;
    const it = amHit(p[0], p[1]); if(!it) return; if(am.route.includes(it.id)) return amStat(it.id.replace(/^z:/, "") + " IS STOP " + (am.route.indexOf(it.id) + 1) + " ALREADY");
    am.route.push(it.id); amSave(); amDraw(); };
  cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", e => { am.ptr.delete(e.pointerId); am.drag = null; });
  cv.addEventListener("pointerleave", () => { if(am.hover){ am.hover = null; amDraw(); } });
  $("#am_dial").onclick = amDial; $("#am_undo").onclick = () => { am.route.pop(); amSave(); amDraw(); }; $("#am_clear").onclick = () => { am.route = []; amSave(); amDraw(); };
  $("#am_shuf").onclick = () => { const r = am.route; for(let i = r.length - 1; i > 0; i--){ const j = Math.floor(Math.random()*(i + 1)); [r[i], r[j]] = [r[j], r[i]]; } amSave(); amDraw(); };
  $("#am_fit").onclick = () => { am.z = 1; amClamp(); amDraw(); }; $("#am_box").onclick = () => blueBox();
  const home = $("#amap").parentElement, next = $("#amap").nextSibling;   /* MilkDrop full screen: the map goes in with the menus and comes back after */
  document.addEventListener("fullscreenchange", () => { const fs = document.fullscreenElement, w = $("#amap"); if(fs && !fs.contains(w)) fs.append(w); else if(!fs && w.parentElement !== home) home.insertBefore(w, next); requestAnimationFrame(() => amDraw()); }); }

function blueDiscoveryStats(){
  const f = foundGet(), areaKeys = Object.keys(CODE_SONGS).filter(k => /^\d{3}$/.test(k)), zipKeys = Object.keys(ZIP_SONGS);
  return {
    codesFound: areaKeys.filter(k => !!f["BLUE:" + k]).length,
    codesTotal: areaKeys.length,
    zipsFound: zipKeys.filter(k => !!f["BLUE:" + k]).length,
    zipsTotal: zipKeys.length
  };
}
let blueHintRot = 0;
function blueDiscoveryHint(){
  const f = foundGet(), dialSet = new Set(codesDialled());
  const areaMissing = Object.keys(CODE_SONGS).filter(k => /^\d{3}$/.test(k) && !f["BLUE:" + k]);
  const zipMissing = Object.keys(ZIP_SONGS).filter(k => !f["BLUE:" + k]);
  const zipReady = zipMissing.filter(k => ZIP_SONGS[k].codes.some(c => dialSet.has(c)));
  if(!areaMissing.length && !zipMissing.length){
    return { kind:"done", key:"", text:"Rate & Route Binder complete: every area code song (" + Object.keys(CODE_SONGS).filter(k => /^\d{3}$/.test(k)).length + ") and landmark ZIP (" + Object.keys(ZIP_SONGS).length + ") has been dialled on this browser." };
  }
  const wantZip = !areaMissing.length || (zipMissing.length && (blueHintRot % 2 === 1 || zipReady.length > 0 && blueHintRot % 3 === 1));
  const pool = wantZip ? (zipReady.length ? zipReady : zipMissing) : areaMissing;
  const code = pool[blueHintRot++ % pool.length];
  if(LEAD_BY.has("BLUE:" + code)) leadHear("BLUE:" + code);
  if(ZIP_SONGS[code]){
    const z = ZIP_SONGS[code], parent = z.codes[0], onMap = dialSet.has(parent);
    return {
      kind:"zip",
      key:"BLUE:" + code,
      code,
      text:"Binder ZIP Hint: Pulse KP " + code + " ST for " + z.where + " (" + (z.song[0] || "") + "). " + (onMap ? "Parent area " + parent + " is already lit - zoom 4x on MAP to see its cyan dot." : "Dial parent area " + parent + " too, then zoom 4x on MAP to pin it.")
    };
  }
  const c = CODE_SONGS[code], a = AREA.get(code), label = c.city || (a && a.city) || code, genre = c.genre ? " [" + c.genre + "]" : "";
  return {
    kind:"area",
    key:"BLUE:" + code,
    code,
    text:"Binder Area Hint: Try KP " + code + " ST for " + label + genre + " - dial it then press MAP to plot a road trip."
  };
}
function blueBox(){
  resetBonusCleanup(null);
  $("#setup .h").textContent = "Little Blue Box · Bell System MF & CCITT #5"; let trunk = false, intl = false, num = "", open = false, kpMode = "KP", tail = "";
  $("#setupBody").innerHTML = `<div class="lcd" id="bb_lcd">ON HOOK · 4A CROSSBAR</div>
    <div class="phmon" id="ph_mon"><i></i><span>IDLE · SEIZE WITH 2600 Hz (OR 2400+2600 INTL)</span></div>
    <div class="phmon" id="bb_tally" style="margin-top:3px"><i></i><span></span></div>
    <div class="pad">${[1,2,3,4,5,6,7,8,9,"KP",0,"ST"].map(k => `<button data-k="${k}">${k}</button>`).join("")}</div>
    <div class="phbar"><button id="bb_26" style="font-weight:bold">2600</button><button id="bb_intl" title="CCITT No. 5 international trunk seize (2400 + 2600 Hz)">2400+2600</button><button id="bb_kp2" data-k="KP2" title="International register open (1300 + 1700 Hz)">KP2</button><button id="bb_c11" data-k="C11" title="Code 11 International Inward Operator (700 + 1700 Hz)">C11</button><button id="bb_c12" data-k="C12" title="Code 12 International Delay Operator (900 + 1700 Hz)">C12</button><button id="bb_hint" title="Overhear a Rate & Route binder lead for an unfound area code or 5-digit ZIP">Hint</button><button id="cl">Hang up</button></div>
    <div class="lore" id="bb_lore">Whistle 2600 Hz first (wait for the wink-kerchunk), then KP, a number, and ST. For overseas gateways try 2400+2600, KP2, then 33, 39, 44, 49, 61, 81, C11 or C12 + ST.</div>` + TAPES;
  const lcd = t => $("#bb_lcd").textContent = t, lore = t => $("#bb_lore").textContent = t + tail;
  const refreshTally = () => { const el = $("#bb_tally span"); if(!el) return; const st = blueDiscoveryStats(); el.textContent = "EGGS: " + st.codesFound + "/" + st.codesTotal + " AREA - " + st.zipsFound + "/" + st.zipsTotal + " ZIP (HINT FOR LEAD)"; };
  refreshTally();
  const seize = isIntl => { phWink(isIntl); trunk = true; intl = isIntl; num = ""; open = false; tail = "";
    lcd(isIntl ? "CCITT #5 TRUNK SEIZED · WINK" : "4A TRUNK SEIZED · WINK-KERCHUNK");
    const il = isIntl ? leadPick(["intl"]) : null;
    lore(isIntl ? "2400 + 2600 Hz cleared the international gateway. Pulse KP2 (or KP), a two-digit country code or C11/C12, then ST." + (il ? " " + il.op : "") : LORE[0]); };
  $("#bb_26").onclick = () => seize(false);
  $("#bb_intl").onclick = () => { eggFound("BLUE:ccitt5"); seize(true); };
  $("#bb_hint").onclick = () => { const h = blueDiscoveryHint(); phClick(0, .04); phMon("RATE & ROUTE BINDER - DISCOVERY LEAD", 1600); $("#bb_lore").textContent = h.text; refreshTally(); notesBtn(); };
  const press = k => { phTone(MF[k], 0, k === "KP" || k === "KP2" || k === "C11" || k === "C12" ? .1 : .068, .035, "MF " + k);
    if(!trunk) return lcd("NO TRUNK · WHISTLE FIRST");
    if(k === "KP" || k === "KP2"){ open = true; kpMode = k; num = ""; return lcd((intl ? "CCITT #5 · " : "") + k + " "); } if(!open) return lcd("KP FIRST");
    if(k !== "ST"){ if(num.length < 14) num += k; return lcd((intl ? "CCITT #5 · " : "") + kpMode + " " + num); }
    const tag = (intl ? "CCITT #5 · " : "") + kpMode + " " + num + " ST";
    open = false; trunk = false; lcd(num ? tag + " · ROUTING..." : (intl ? "CCITT #5 · " : "") + kpMode + " ST · NOTHING TO ROUTE");
    tail = num && dialTally(num) ? " " + OP_CUT : ""; if(num){ eggFound("BLUE:dial"); eggFound("BLUE:" + num); codeDialled(num); }   /* a listed code counts once it is dialled; anything else is ignored */
    refreshTally();
    const bn = num && boomerNum(num); if(bn){ eggFound("BLUE:boomer"); eggFound("BEIGE:" + bn); const out = BOOMER[bn].call();   /* an old service, long distance */
      eggCall(kpMode + " " + dial11(bn), { ...out, line:"Long distance, straight through the trunk. " + (out.line || "") }, { lcd, lore, alive:() => !!$("#bb_lcd") }); return; }
    const sn = num && songNum(num); if(sn){ eggFound("BLUE:songnum"); eggFound("BEIGE:" + sn); const out = eggPick(sn, SONG_NUMS[sn]);   /* a song number, long distance */
      eggCall(kpMode + " " + dial11(sn), { ...out, line:"Long distance, straight through the trunk. " + (out.line || "") }, { lcd, lore, alive:() => !!$("#bb_lcd") }); return; }
    const did = route(num); if(did){ lcd(tag + " · CONNECTED"); if(!/^(31|33|39|44|46|49|52|61|81|C11|C12|1004|1002|1008|105|106|101)$/.test(num)) phRing("us"); return lore(did); }
    if(num){ phSit(); lcd(tag + " · INTERCEPT"); return lore("SIT (913.8 / 1370.6 / 1776.7 Hz) - vacant routing code on this tandem. " + leadDead(["blue", "test", "intl", "box"])); }
    lore("An empty register. Dial something between KP and ST."); };
  $$("#setupBody .pad button").forEach(b => b.onclick = () => press(b.dataset.k));
  $("#bb_kp2").onclick = () => press("KP2");
  $("#bb_c11").onclick = () => press("C11");
  $("#bb_c12").onclick = () => press("C12");
  tapesWire(); $("#setup").classList.add("show"); amBtn(); notesBtn();
}
/* The Beige Box theme is named like the plainest box of all: a lineman's handset. Only that theme shows the two clips in
   the corner of the player, and they open this. Dial tone, real touch-tone pairs (plus optional 10 PPS rotary pulse and
   the 1633 Hz 4th column), and 411 gives the rest away. */
const DTMF = { 1:[697,1209], 2:[697,1336], 3:[697,1477], A:[697,1633], 4:[770,1209], 5:[770,1336], 6:[770,1477], B:[770,1633], 7:[852,1209], 8:[852,1336], 9:[852,1477], C:[852,1633], "*":[941,1209], 0:[941,1336], "#":[941,1477], D:[941,1633] };
const BEIGE_ANS = { "411":["INFORMATION", "Information. The blue one answers to bluebox, the red one to redbox, the silver one to silverbox, the green one to greenbox, and a man named Evan Doorbell kept the tapes. Ask the search box."],
    "2600":["WRONG BOX", "That one is a whistle, not a number. Ask the search box for 2600."], "958":["958 · READBACK", "958: New York ANAC. A recorded voice reads back your pair's own number — 212-555-0142 — so a lineman knows which customer line he clipped onto."],
    "5550011":["1004 Hz MILLIWATT", "Central-office milliwatt test line (1004 Hz reference tone). Linemen clipped on and measured 0 dBm across the pair."],
    "959":["959 · RINGBACK CHECK", "Central-office subscriber ringback test (959 / 9958): briefly rings your own pair back so a lineman on a pole confirms bell continuity."],
    "0":["OPERATOR", "Operator. She was the network before the machines were, and the tones the blue box plays were made for her switchboard."] };
/* Old phone services on the beige box. Numbers are the vanity ones people remembered (from memory, not checked
   against a directory); every line is our own words. A row is one call: eggCall rings it, then its "then" runs. */
let redTab = 0;   /* cents the 1-900 line has put on the bill; the red box shows it */
const PADK = c => "22233344455566677778889999"["ABCDEFGHIJKLMNOPQRSTUVWXYZ".indexOf(c)] || "";
const MOVIES = [["Jaws", ["Jaws", "John Williams"]], ["Star Wars", ["Star Wars Main Title", "John Williams"]], ["Ghostbusters", ["Ghostbusters", "Ray Parker Jr."]],
  ["Top Gun", ["Danger Zone", "Kenny Loggins"]], ["Titanic", ["My Heart Will Go On", "Celine Dion"]], ["Rocky", ["Gonna Fly Now", "Bill Conti"]],
  ["Back to the Future", ["The Power of Love", "Huey Lewis & The News"]], ["Mission: Impossible", ["Mission: Impossible Theme", "Lalo Schifrin"]]];
const JOKES = ["A party line walks into a bar. Everybody else picks up.", "Why did the operator leave the switchboard? Too many connections, not enough commitment.",
  "What did the receiver say to the cradle? Hang in there.", "How does a rotary phone end an argument? Slowly, one number at a time."];
const PSYCHIC = ["Someone you have not thought about in years is thinking about you. Or about lunch. The cards are not sure.",
  "A change is coming. It may be small. Wear comfortable shoes for it.", "You will hear a song soon that means something to you. Keep the volume where it is."];
const DIALUP_SONG = ["Iris", "Goo Goo Dolls"];   /* 1998: our pick */
const dial11 = n => n.length === 9 && /^1[89]00/.test(n) ? n[0] + "-" + n.slice(1, 4) + "-" + n.slice(4) : n.length === 11 ? n[0] + "-" + n.slice(1, 4) + "-" + n.slice(4, 7) + "-" + n.slice(7) : n.length === 7 ? n.slice(0, 3) + "-" + n.slice(3) : n;
/* the record club: 12 songs from the tuner's year, one per album, for a penny; it remembers you joined (ra_club) */
async function clubJoin(){ const y = tYear, off = Math.random() * 30 | 0, items = [];
  const limited = e => /rate limit/i.test(String(e?.message || e));   /* a 429: stop quietly, keep what is queued */
  for(const o of [off, off + 10]){ try{ const j = await api("/search?type=track&limit=10&q=" + encodeURIComponent("year:" + y) + "&offset=" + o, { pri:"egg" }); items.push(...(j?.tracks?.items || []).filter(Boolean)); }catch(e){ if(limited(e)) return { n:0, stamps:true }; } }
  const seen = new Set(), pick = items.filter(t => { const k = t.album?.id || t.album?.name || t.uri; if(!t.uri || seen.has(k)) return false; seen.add(k); return true; }).slice(0, 12);
  let n = 0; for(const t of pick){ if(n) await new Promise(r => setTimeout(r, 300));   /* spaced out: one request budget for D and his friends */
    try{ await api("/me/player/queue?uri=" + encodeURIComponent(t.uri) + "&" + dev(), { method:"POST", pri:"egg" }); n++; }catch(e){ if(limited(e)) return { n, stamps:true }; } } return { n }; }
const CLUB_BILL = "Columbia House, member services. Our records show you agreed to buy 6 more at regular club prices. The next one ships unless you mail the card back.";
const clubLine = () => "Columbia House. 12 albums for a penny, all from " + tYear + ".";
function clubSay(r){ const n = r.n; if(r.stamps) return (n ? n + " made it into your queue, then " : "") + "the club ran out of stamps. A penny is on your bill."; return n ? n + " songs are in your queue, one from each album. A penny is on your bill." : tok ? "The warehouse came up empty this time. The penny is still on your bill." : "Nothing is connected at this end to ship them to. Connect Spotify and call again."; }
/* pager codes */
const PAGER_LOVE = [{ w:3, song:["I Just Called to Say I Love You", "Stevie Wonder"], line:"A page: 143. One letter, four letters, three letters." },
  { w:1, song:["I Will Always Love You", "Whitney Houston"], line:"A page: 143. Somebody counted the letters for you." },
  { w:1, song:["Can't Help Falling in Love", "Elvis Presley"], line:"A page: 143, sent from a pay phone at midnight." },
  { w:1, song:["Endless Love", "Lionel Richie"], line:"A page: 143, then the same page again, just to be sure." },
  { w:3, song:["Blue Darling", "Kapena"], line:"A page: 143, sent from somewhere with a beach and a ukulele in it." },   /* weighted pick */
  { w:3, song:["La-La (Means I Love You)", "The Delfonics"], line:"A page: 143, from Philadelphia, 1968. Two syllables do the rest." },   /* weighted pick */
  { w:1, song:["How Sweet It Is (To Be Loved by You)", "Marvin Gaye"], line:"A page: 143. Somebody is feeling lucky." },
  { w:1, song:["Let's Get It On", "Marvin Gaye"], line:"A page: 143, and a second one that just says 2NITE." }];
function boomerSong(ui, live, song, line){ setTimeout(async () => { if(!live()) return; const t = await eggPlay(song); if(live() && !t) ui.lore(line + " " + (tok ? "The record is not in this jukebox." : "Nothing is connected at this end. Connect Spotify and call again.")); }, 900); }
const BOOMER = {
  "7773456":{ name:"Moviefone (777-FILM)", what:"press three letters of a movie; it plays the theme (10%: the wrong one)", hint:"a number that knew every showtime",
    call:() => ({ tag:"MOVIEFONE", line:"Hello, and welcome to the movie line. Using your touch-tone keypad, press the first three letters of the movie you want to see.",
      then:(live, ui) => { let keys = ""; beigeBox.menu = { tok:callTok, f:k => { if(!/\d/.test(k)) return; keys += k; if(keys.length < 3) return; beigeBox.menu = null;
        let i = MOVIES.findIndex(m => [...m[0].toUpperCase().replace(/[^A-Z]/g, "").slice(0, 3)].map(PADK).join("") === keys); const spelled = i >= 0; if(!spelled) i = Math.random() * MOVIES.length | 0;
        let line, song = MOVIES[i][1];
        if(Math.random() < .1){ const o = (i + 1 + (Math.random() * (MOVIES.length - 1) | 0)) % MOVIES.length; song = MOVIES[o][1]; eggFound("BEIGE:mf-wrong"); line = "You meant " + MOVIES[i][0] + ". It plays " + MOVIES[o][0] + " anyway."; }
        else { if(spelled) eggFound("BEIGE:mf-spell"); line = (spelled ? "You picked " : "It could not make that out, so it guesses: ") + MOVIES[i][0] + ". Its theme is on the way."; }
        ui.lcd("777-3456 · " + MOVIES[i][0].toUpperCase()); ui.lore(line); boomerSong(ui, live, song, line); } }; } }) },
  "7672676":{ name:"Time and temperature (POPCORN)", what:"reads this computer's clock at the tone; no song", hint:"a number that only knew what time it was",
    call:() => ({ tag:"TIME", then:(live, ui) => { const d = new Date(), m = String(d.getMinutes()).padStart(2, "0");
      ui.lore("At the tone, the time will be " + ((d.getHours() % 12) || 12) + ":" + m + (d.getHours() < 12 ? " a.m." : " p.m.") + " The thermometer on this line stopped reporting a long time ago.");
      phTone([1000], 1.2, .6, .025); } }) },
  "9765653":{ name:"Dial-a-Joke (976-JOKE)", what:"one of " + JOKES.length + " short clean jokes", hint:"a number that only wanted a laugh",
    call:() => { let i = Math.random() * JOKES.length | 0; if(i === BOOMER["9765653"].last) i = (i + 1) % JOKES.length; BOOMER["9765653"].last = i; return { tag:"DIAL-A-JOKE", line:JOKES[i] }; } },
  "7729377":{ name:"Dial-a-Prayer (PRAYERS)", what:"a calm line; 20% busy", hint:"a number for a quiet minute",
    call:() => Math.random() < .8 ? { tag:"DIAL-A-PRAYER", line:"A calm voice: take a slow breath. Whatever you are carrying, you can set it down for a minute. This line will be here tomorrow." }
      : { busy:true, line:"Dial-a-Prayer is busy. Somebody needed it more just now." } },
  "19007792442":{ name:"1-900 psychic line (1-900-PSYCHIC)", what:"$3.99 the first minute on the red box bill, a vague prediction (15%: names the next song in your queue)", hint:"a 1-900 number that sees the future, for a fee",
    call:() => ({ tag:"PSYCHIC LINE", line:"The first minute is $3.99, and it has started.", then:async (live, ui) => { redTab += 399; let p = PSYCHIC[Math.random() * PSYCHIC.length | 0];
      if(Math.random() < .15 && tok){ const j = await api("/me/player/queue", { pri:"egg" }).catch(() => null), t = (j?.queue || []).find(x => x && x.name);
        if(t){ p = "The spirits are clear tonight: the next song is " + t.name + " by " + (t.artists || []).map(a => a.name).join(", ") + "."; eggFound("BEIGE:psychic-right"); } }
      if(live()) ui.lore("The first minute is $3.99, and it has started. " + p + " That is $" + (redTab / 100).toFixed(2) + " on your bill.");
      setTimeout(() => { if(live()){ ui.lcd("THE CARDS DON'T LIE"); ui.lore("The first minute is $3.99, and it has started. " + p + " THE CARDS DON'T LIE."); } }, 3200); } }) },   /* delayed sign-off */
  "18002655328":{ name:"Collect call (1-800-COLLECT)", what:"the operator asks your name; the other end refuses the charges", hint:"a call somebody else pays for, or does not",
    call:() => ({ tag:"COLLECT CALL", line:"Collect call. At the tone, please say your name.", then:(live, ui) => { phTone([1000], .4, .3, .02);
      setTimeout(() => { if(!live()) return; ui.lcd("1-800-265-5328 · CHARGES REFUSED"); ui.lore("The other end heard your name and refused the charges. Click."); phTone([2100], 0, .025, .03); }, 3500); } }) },
  "18008276364":{ name:"Dial-up (1-800-827-6364)", what:"a modem handshake, mail, then Iris - Goo Goo Dolls (1998)", hint:"a number a computer used to call",
    call:() => ({ tag:"CARRIER", line:"A modem answers.", then:(live, ui) => { let t = phTone([2100], .2, 1.4, .02) + .1;   /* our own handshake: answer tone, two-tone chatter, then training hiss */
      for(let i = 0; i < 12; i++) t = phTone(i % 2 ? [1180, 1850] : [980, 1650], t, .09, .018) + .02;
      for(let i = 0; i < 24; i++) t = phTone([600 + (i * 677) % 2400, 900 + (i * 389) % 2100], t, .06, .015);
      setTimeout(() => { if(!live()) return; const line = "Connected at 28.8. Welcome. You've got mail: three messages, all of them chain letters."; ui.lcd("1-800-827-6364 · ONLINE"); ui.lore(line); boomerSong(ui, live, DIALUP_SONG, line); }, (t + .5) * 1000); } }) },
  "18002582473":{ name:"Columbia House (1-800-CLUB-HSE)", what:"12 songs from the tuner's year, one per album, a penny on the red box bill; later calls read the bill", hint:"a record club: a dozen for a penny",
    call:() => LS.get("ra_club") ? { tag:"MEMBER SERVICES", line:CLUB_BILL } : { tag:"COLUMBIA HOUSE", line:clubLine(), then:async (live, ui) => { const line = clubLine(); redTab += 1; LS.set("ra_club", 1); const r = await clubJoin(); if(live()) ui.lore(line + " " + clubSay(r)); } } },
  "143":{ name:"Pager: 143", what:"a love song (" + PAGER_LOVE.map(o => o.song[0]).join(" / ") + ")", hint:"a three-digit page that means three words",
    call:() => { const o = eggPick("143", PAGER_LOVE); return { tag:"PAGE", line:o.line, song:o.song }; } },
  "07734":{ name:"Pager: 07734", what:"reads hELLO, turned upside down; no song", hint:"a page you read upside down",
    call:() => ({ tag:"hELLO", line:"07734 on a pager, read upside down like a calculator: hELLO." }) },
  "911":{ nosheet:true, call:() => ({ tag:"911", line:"This is not a real phone. For a real emergency, hang up and call 911 from a real one." }) },
  "180077423":{ name:"1-800-SPICE", what:"1-800-Spice - Spice 1", hint:"a toll-free number that spells a rapper",
    call:() => ({ tag:"1-800-SPICE", line:"Toll-free, and the man on the other end is not selling seasoning.", song:["1-800-Spice", "Spice 1"] }) },
  "190077423":{ name:"1-900-SPICE", what:"1-900-S.P.I.C.E. - Spice 1; $1.99 on the red box bill (never a real charge)", hint:"the same rapper, on a line that charges",
    call:() => ({ tag:"1-900-SPICE", line:"The first minute is $1.99, and Hayward is on the line.", song:["1-900-S.P.I.C.E.", "Spice 1"], then:() => { redTab += 199; } }) },
  "007":{ name:"007", what:"the James Bond Theme (John Barry first, then Monty Norman)", hint:"a three-digit number with a licence",
    call:() => ({ tag:"007", line:"A cool voice gives his surname, then his whole name, and hangs up.", song:[["James Bond Theme", "John Barry"], ["James Bond Theme", "Monty Norman"], ["James Bond Theme", "London Music Works"]] }) },
  "18005433225":{ name:"Medical alert (1-800-LIFECAL)", what:"the dispatch desk answers; line only", hint:"a number for somebody who fell and cannot get up",
    call:() => ({ tag:"MEDICAL ALERT", line:"Medical alert, dispatch desk. We heard your button. Stay where you are: help is on the way, and nobody here is laughing." }) },
  "18004444444":{ name:"MCI ANAC (1-800-444-4444)", what:"reads back the line's own simulated phone number, like MCI's legendary caller-ID readback", hint:"MCI's famous all-fours readback number",
    call:() => ({ tag:"MCI ANAC", line:"MCI Automatic Number Announcement Circuit. You are calling from... 2-1-2, 5-5-5, 0-1-4-2. Thank you for using MCI.", then:() => {
      let t = 0; for(const d of "2125550142") t = phTone(DTMF[d], t + .04, .065, .018, "ANAC READBACK · " + d) + .03; } }) },
  "18002255288":{ name:"AT&T Collect (1-800-CALL-ATT)", what:"the 90s collect-call rival; asks your name, charges refused", hint:"just dial down the center for collect calls",
    call:() => ({ tag:"1-800-CALL-ATT", line:"Thank you for using AT&T! Dial down the center — say your name after the tone.", then:(live, ui) => { phTone([1000], .35, .28, .02, "AT&T PROMPT TONE");
      setTimeout(() => { if(!live()) return; ui.lcd("1-800-CALL-ATT · REFUSED"); ui.lore("AT&T tried to connect your collect call, and the other end hung up before you finished saying 'MomPickMeUpAtTheMall'."); phClick(0, .05); }, 3400); } }) },
  "2027621401":{ name:"USNO Master Clock (202-762-1401)", what:"ticks every second and announces live UTC time from the U.S. Naval Observatory", hint:"the atomic clock in Washington, D.C.",
    call:() => ({ tag:"USNO MASTER CLOCK", then:(live, ui) => { const d = new Date(), utc = d.toISOString().slice(11, 19) + " UTC";
      ui.lore("U.S. Naval Observatory Master Clock. At the tone, Coordinated Universal Time is " + utc + ".");
      let t = 0; for(let i = 0; i < 4; i++) t = phTone([1000], t, .04, .022, "USNO 1 Hz TICK") + .96; phTone([1000], t, .55, .028, "USNO MINUTE MARK"); } }) },
  "18005558355":{ name:"Tellme (1-800-555-TELL)", what:"the 1999 voice portal throwback (news, weather, blackjack)", hint:"a 1999 voice portal on 555",
    call:() => ({ tag:"TELLME · 1999", line:"Tellme! Say 'weather', 'sports', 'stocks', or 'blackjack'. (Voice recognition heard 'traffic in Omaha' anyway.)", then:() => {
      let t = phTone([523.25], .1, .09, .02, "TELLME CHIME"); t = phTone([659.25], t + .02, .09, .02, "TELLME CHIME"); phTone([783.99], t + .02, .16, .02, "TELLME CHIME"); } }) },
  "5550199":{ name:"555-0199 (Fictional block)", what:"SIT intercept tone; explains Hollywood's reserved 555-0100 to 555-0199 range", hint:"a number reserved for movies and television",
    call:() => ({ sit:true, line:"555-0100 through 555-0199 are the only 555 numbers actually reserved for fiction. Real people own 555-2368, but this one belongs to the screenwriters." }) },
  "3034997111":{ name:"NIST WWV Fort Collins (303-499-7111)", what:"atomic UTC time ticks (1000 Hz) from NIST in Fort Collins, Colorado", hint:"National Institute of Standards atomic clock over the telephone",
    call:() => ({ tag:"NIST WWV ATOMIC CLOCK", then:(live, ui) => { const d = new Date(), utc = d.toISOString().slice(11, 19) + " UTC";
      ui.lore("National Institute of Standards and Technology, Time. At the tone, Coordinated Universal Time is " + utc + " (Fort Collins 1000 Hz pulse).");
      let t = 0; for(let i = 0; i < 4; i++) t = phTone([1000], t, .005, .025, "WWV 1 Hz TICK") + .995; phTone([1000], t, .8, .026, "WWV MINUTE TONE"); } }) },
  "8083354363":{ name:"NIST WWVH Hawaii (808-335-4363)", what:"atomic UTC time ticks (1200 Hz) from Kekaha, Kauai, Hawaii", hint:"sister Pacific atomic clock in Hawaii",
    call:() => ({ tag:"NIST WWVH HAWAII", then:(live, ui) => { const d = new Date(), utc = d.toISOString().slice(11, 19) + " UTC";
      ui.lore("NIST Radio Station WWVH, Kekaha, Kauai. At the tone, Coordinated Universal Time is " + utc + " (1200 Hz island tick).");
      let t = 0; for(let i = 0; i < 4; i++) t = phTone([1200], t, .005, .024, "WWVH 1 Hz TICK") + .995; phTone([1200], t, .8, .025, "WWVH MINUTE TONE"); } }) },
  "18005551212":{ name:"AT&T 800 Directory Assistance", what:"historic toll-free 800 operator tandem (famous free 2600 Hz hop point)", hint:"national toll-free directory assistance",
    call:() => ({ tag:"800 DIRECTORY", line:"AT&T National Toll-Free Directory Assistance. Seventy-five cents saved, and in 1972 a free trunk all the way to White Plains if you held 2600 Hz." }) },
  "18003253535":{ name:"Sheraton 800 Tandem (1-800-325-3535)", what:"legendary 1970s toll-free hotel line used to practice bouncing 2600 Hz switches", hint:"the hotel 800 number every phreak used as a practice tandem",
    call:() => ({ tag:"800-325-3535 TANDEM", line:"Sheraton Worldwide Reservations. In the seventies every kid with a blue box practiced whistling 2600 Hz right on this free 800 tandem." }) },
  "7005554141":{ name:"700-555-4141 Carrier ID", what:"PIC verification desk announcing which long-distance carrier carries this trunk", hint:"dial to learn whether your line rides AT&T, MCI, or Sprint",
    call:() => ({ tag:"CARRIER ID · 700", line:"Thank you for using AT&T Communications! Your presubscribed interexchange carrier on this line is CIC 0288." }) } };
/* Type on the box pads (D): digits (top row or numpad), * and #; on the blue box K = KP, S or Enter = ST, W = the 2600
   whistle. Only while a box is open; the key does nothing else then (S is not shuffle, K is not karaoke). */
addEventListener("keydown", e => { if(!$("#setup").classList.contains("show") || e.ctrlKey || e.metaKey || e.altKey || isEditableTarget(e.target)) return;
  const pad = $("#setupBody .pad"); if(!pad) return; const blue = !!$("#bb_lcd"), k = e.key.length === 1 ? e.key.toUpperCase() : e.key;
  const want = /^[0-9*#]$/.test(k) ? k : !blue && /^[ABCD]$/.test(k) ? k : blue && k === "K" ? "KP" : blue && (k === "S" || k === "Enter") ? "ST" : null;
  const b = want ? pad.querySelector(`button[data-k="${want}"]`) : blue && k === "W" ? $("#bb_26") : null; if(!b) return;
  e.preventDefault(); e.stopImmediatePropagation(); if(e.repeat) return; b.click(); b.classList.add("down"); setTimeout(() => b.classList.remove("down"), 110); }, true);
const AUTOVON = { A:["FLASH OVERRIDE", "Precedence A (697 + 1633 Hz): FLASH OVERRIDE. Preempts every lower-priority call on the tandem. Reserved for the President and Joint Chiefs."],
  B:["FLASH", "Precedence B (770 + 1633 Hz): FLASH. Military urgent circuit preemption across the Cold War AUTOVON trunks."],
  C:["IMMEDIATE", "Precedence C (852 + 1633 Hz): IMMEDIATE. Cuts ahead of Priority and Routine traffic on military switches."],
  D:["PRIORITY", "Precedence D (941 + 1633 Hz): PRIORITY. The fourth DTMF column was wired into every tone chip; ordinary phones just hid the four buttons under plastic."] };
function beigeBox(autoNum){
  resetBonusCleanup(null);
  $("#setup .h").textContent = "Beige Box · Lineman's Handset"; let num = "", dead = 0, tail = "", pulse = false, av = false;
  $("#setupBody").innerHTML = `<div class="lcd" id="gb_lcd">CLIPPED ON · DIAL TONE</div>
    <div class="phmon" id="ph_mon"><i></i><span>350 + 440 Hz · PRECISE DIAL TONE</span></div>
    <div class="pad" id="gb_pad">${[1,2,3,4,5,6,7,8,9,"*",0,"#"].map(k => `<button data-k="${k}">${k}</button>`).join("")}</div>
    <div class="phbar"><button id="gb_hook">Hook</button><button id="gb_mode" title="Switch between DTMF touch-tone and 10 PPS rotary pulse dialling">TONE</button><button id="gb_av" title="Reveal the hidden 1633 Hz fourth column (AUTOVON A-D)">+ A–D</button><button id="cl">Unclip</button></div>
    <div class="lore" id="gb_lore">A beige box is the plainest box there is: an ordinary telephone with two alligator clips where the wall plug used to be. Flip TONE/PULSE for rotary clicking, or dial 411 for Information.</div>` + TAPES;
  const lcd = t => $("#gb_lcd").textContent = t, lore = t => $("#gb_lore").textContent = t + tail, tone = () => { phClick(0, .05); phTone([350, 440], .03, 1.4, .025, "DIAL TONE"); };
  const end = k => { dead = k === "dead" ? dead + 1 : 0; if(dead < 3) return; dead = 0; eggFound("BEIGE:repair"); const me = callTok;   /* three busy or clicked calls running: repair service rings back */
    setTimeout(() => { if(me === callTok && $("#gb_lcd") && !num) eggCall("611", REPAIR_BACK, ui); }, 2500); }, ui = { lcd, lore, alive:() => !!$("#gb_lcd"), end };
  const ANS = BEIGE_ANS;
  const press = k => {
    if(AUTOVON[k]){ eggFound("SRCH:silverbox"); phTone(DTMF[k], 0, .18, .032, "AUTOVON " + AUTOVON[k][0]); lcd("AUTOVON · " + AUTOVON[k][0]); lore(AUTOVON[k][1]); return; }
    if(pulse && /^\d$/.test(k)) phPulse(k); else phTone(DTMF[k], 0, .11, .035, "DTMF " + k);
    if(beigeBox.menu && beigeBox.menu.tok === callTok) return beigeBox.menu.f(k); beigeBox.menu = null; if(num.length >= 11) return; num += k; lcd(num);
    const dial = () => { if(!$("#gb_lcd")) return; const a = ANS[num]; if(!SONG_NUMS[num] && !a && !BOOMER[num] && (num.length < 7 || /^1[89]/.test(num) && num.length < 11)) return;   /* 1-800 and 1-900 wait for eleven digits */ const tells = num === "0" || num === "411", cut = dialTally(num); tail = cut && !tells ? " " + OP_CUT : ""; if(tells) faqReveal(); eggFound("BEIGE:" + num);   /* operator and information know about the file */
      if(BOOMER[num]){ const out = BOOMER[num].call(); eggCall(dial11(num), tells ? { ...out, line:(out.line || "") + " " + FILE_LINE } : out, ui); num = ""; return; }
      if(SONG_NUMS[num]){ let out = eggPick(num, SONG_NUMS[num]); const keys = Object.keys(SONG_NUMS).filter(k => k !== num && k !== "0");
        if(out.song && num !== "0" && Math.random() < .06){ const o = SONG_NUMS[keys[Math.random()*keys.length | 0]][0]; out = { song:o.song, tag:"WRONG NUMBER", line:"Wrong number. Whoever answered has good taste." }; eggFound("BEIGE:wrongnumber"); }
        if(tells){ const l = leadPick(["blue", "beige", "box"]); out = { ...out, line:(out.line ? out.line + " " : "") + (l ? l.op + " " : "") + FILE_LINE }; } eggCall(num, out, ui); num = ""; return; }
      if(a){ lcd(num + " · " + a[0]); const tip = num === "411" ? leadPick(["beige", "red", "srch", "box"]) : null;
        lore(a[1] + (tip ? " Also: " + tip.op : "") + (tells ? " " + FILE_LINE : "")); if(num === "5550011") phTone([1004], 0, 2.0, .025, "BELL 1004 Hz MILLIWATT"); else if(num === "959"){ const me = callTok; setTimeout(() => { if(me === callTok && $("#gb_lcd")){ phClick(0, .05); phRing("us"); $("#gb_lcd").textContent = "959 · RINGBACK CHECK"; } }, 1100); } else phRing("us"); end("ok"); }
      else if(num.length >= 7){ if(Math.random() < .35){ lcd(num + " · INTERCEPT"); phSit(); } else { lcd(num + " · BUSY"); let t = 0; for(let i = 0; i < 3; i++) t = phTone([480, 620], t, .5, .025, "BUSY · 60 IPM") + .5; } lore(leadDead(["beige", "red", "srch", "box"])); eggFound("BEIGE:busy"); end("dead"); } else return; num = ""; };
    clearTimeout(beigeBox.t); if(num.length >= 5 && (SONG_NUMS[num] || BOOMER[num] || num === "5550011") && ![...Object.keys(SONG_NUMS), ...Object.keys(BOOMER), "5550011"].some(n => n !== num && n.startsWith(num))) return dial();   /* a whole song number rings at once, five digits or more */
    beigeBox.t = setTimeout(dial, 1400); };
  const wirePad = () => $$("#gb_pad button").forEach(b => b.onclick = () => press(b.dataset.k));
  wirePad();
  $("#gb_hook").onclick = () => { hangUp(); num = ""; lcd("DIAL TONE"); tone(); }; hangUp();
  $("#gb_mode").onclick = function(){ pulse = !pulse; this.textContent = pulse ? "PULSE" : "TONE"; this.classList.toggle("on", pulse); phMon(pulse ? "10 PPS ROTARY PULSE MODE (WESTERN ELECTRIC 500)" : "DTMF TOUCH-TONE MODE", 1500); };
  $("#gb_av").onclick = function(){ av = !av; this.classList.toggle("on", av); const p = $("#gb_pad"); p.classList.toggle("pad4", av);
    const keys = av ? [1,2,3,"A",4,5,6,"B",7,8,9,"C","*",0,"#","D"] : [1,2,3,4,5,6,7,8,9,"*",0,"#"];
    p.innerHTML = keys.map(k => `<button data-k="${k}"${AUTOVON[k] ? ' class="av"' : ""}>${k}</button>`).join(""); wirePad();
    if(av){ eggFound("SRCH:silverbox"); phMon("1633 Hz COLUMN ACTIVE · AUTOVON A-D", 1800); lore("Fourth DTMF column active (1633 Hz military AUTOVON). Search silverbox for the dedicated console."); } };
  tapesWire(); $("#setup").classList.add("show"); notesBtn();
  if(autoNum && /^\d{3,11}$/.test(autoNum)){ const me = callTok; tone(); [...autoNum].forEach((d, i) => setTimeout(() => { if(me === callTok && $("#gb_lcd")) press(d); }, 240 + i*95)); }
  else if(Math.random() < .08){ eggFound("BEIGE:lineman"); eggCall("", LINEMAN, ui); } else tone();   /* now and then the pair is already in use */
}
$("#clips").onclick = e => { e.stopPropagation(); beigeBox(); eggFound("BEIGE:clips"); }; $("#clips").onpointerdown = e => e.stopPropagation();
function redBox(){
  resetBonusCleanup(null);
  $("#setup .h").textContent = "Red Box · Bell ACTS & Payphone Coin Signaler"; let cents = 0, xtal = false, std = "us";
  const STD = {
    us:{ name:"US ACTS (1700+2200)", label:"1700 + 2200 Hz · ACTS COIN SIGNALING", f:[1700, 2200], coin:(c) => c === 5 ? [1, .066] : c === 10 ? [2, .066] : [5, .033] },
    ca:{ name:"CA NT (2200 Hz)", label:"2200 Hz · NORTHERN TELECOM CENTURION", f:[2200], coin:(c) => c === 5 ? [1, .06] : c === 10 ? [2, .06] : [5, .035] },
    uk:{ name:"UK BT (1000 Hz)", label:"1000 Hz · BRITISH TELECOM PAYPHONE", f:[1000], coin:(c) => c === 5 ? [1, .20] : c === 10 ? [2, .12] : [4, .08] }
  };
  $("#setupBody").innerHTML = `<div class="lcd" id="rb_lcd">PLEASE DEPOSIT 25¢${redTab ? " · ON THE BILL $" + (redTab / 100).toFixed(2) : ""}</div>
    <div class="phmon" id="ph_mon"><i></i><span>${STD[std].label}</span></div>
    <div class="pad" id="rb_pad"><button data-c="5">5¢</button><button data-c="10">10¢</button><button data-c="25">25¢</button></div>
    <div class="phbar"><button id="rb_std" title="Switch regional coin frequency standard">${STD[std].name}</button><button id="rb_mod" title="Swap the 3.5795 MHz crystal in a Radio Shack 43-141 pocket dialer for 6.5536 MHz">6.5536 MHz Mod</button><button id="rb_col" title="Green Box operator coin collect (900+1500 wink, 700+1100)">Collect</button><button id="rb_ret" title="Green Box operator coin return (900+1500 wink, 1100+1700)">Return</button><button id="cl">Hang up</button></div>
    <div class="lore" id="rb_lore">${LORE[6]}</div>` + TAPES;
  const drop = c => { const st = STD[std], [n, on] = st.coin(c); initAudio(); let t = ac ? ac.currentTime : 0;
    for(let i = 0; i < n; i++) t = phTone(st.f, t, on, .035, (xtal ? "6.5536 MHz * · " : st.name.split(" ")[0] + " ") + c + "¢ (" + n + "x" + Math.round(on*1000) + "ms)") + on; cents += c; hangUp(); clearTimeout(redBox.t); eggFound("RED:coins");
    redBox.t = setTimeout(() => { const hit = { 40:["RED:40c", "$0.40", SYLVIA], 15:["RED:15c", "$0.15", DOLLA], ...RED_TOTALS }[cents]; if(hit && $("#rb_lcd")) eggFound(hit[0]), eggCall(hit[1], hit[2], { lcd:t => $("#rb_lcd").textContent = t, lore:t => $("#rb_lore").textContent = t, alive:() => !!$("#rb_lcd") }); }, 1500);   /* exactly forty cents, or fifteen */
    $("#rb_lcd").textContent = "$" + (cents/100).toFixed(2) + " DEPOSITED" + (cents >= 25 ? " · THANK YOU" : "");
    if(cents >= 25 && cents - c < 25){ const l = leadPick(["red"]); $("#rb_lore").textContent = LORE[7] + (l ? " " + l.wall : ""); }
    else if(cents >= 100 && cents - c < 100) $("#rb_lore").textContent = LORE[9]; };
  $$("#rb_pad button").forEach(b => b.onclick = () => drop(+b.dataset.c));
  $("#rb_std").onclick = function(){ const ks = Object.keys(STD); std = ks[(ks.indexOf(std) + 1) % ks.length]; this.textContent = STD[std].name; phMon(STD[std].label, 1800);
    $("#rb_lore").textContent = std === "us" ? LORE[6] : std === "ca" ? "Northern Telecom Centurion payphones in Canada pulsed single-frequency 2200 Hz bursts instead of Bell US 1700+2200 Hz pairs." : "Classic UK British Telecom payphones signaled 1000 Hz coin verification pips back to the exchange."; };
  $("#rb_mod").onclick = function(){ xtal = !xtal; this.classList.toggle("on", xtal);
    $("#rb_pad").innerHTML = xtal ? `<button data-c="5">5¢ (1)</button><button data-c="10">10¢ (2)</button><button data-c="25" style="font-weight:bold">* (25¢)</button>` : `<button data-c="5">5¢</button><button data-c="10">10¢</button><button data-c="25">25¢</button>`;
    $$("#rb_pad button").forEach(b => b.onclick = () => drop(+b.dataset.c));
    $("#rb_lore").textContent = xtal ? "Radio Shack 43-141 pocket tone dialer with its 3.5795 MHz NTSC crystal swapped for 6.5536 MHz: pressing * now chirps a clean 1700+2200 Hz quarter." : LORE[6];
    phMon(xtal ? "RADIO SHACK 43-141 · 6.5536 MHz CRYSTAL" : "1700 + 2200 Hz · ACTS COIN SIGNALING", 1800); };
  $("#rb_col").onclick = () => { eggFound("SRCH:greenbox"); let t = phTone([900, 1500], 0, .09, .03, "GREEN BOX WINK"); phTone([700, 1100], t + .04, .55, .03, "COIN COLLECT"); phClick(t + .62, .06); cents = 0; $("#rb_lcd").textContent = "COINS COLLECTED · $0.00"; $("#rb_lore").textContent = "Green Box Coin Collect (900+1500 Hz wink, then 700+1100 Hz). The payphone solenoid drops the coins into the vault."; };
  $("#rb_ret").onclick = () => { eggFound("SRCH:greenbox"); let t = phTone([900, 1500], 0, .09, .03, "GREEN BOX WINK"); phTone([1100, 1700], t + .04, .55, .03, "COIN RETURN"); phClick(t + .62, .06); phClick(t + .7, .05); const back = cents; cents = 0; $("#rb_lcd").textContent = back ? "RETURNED $" + (back/100).toFixed(2) + " · CLINK" : "COIN CHUTE EMPTY"; $("#rb_lore").textContent = "Green Box Coin Return (900+1500 Hz wink, then 1100+1700 Hz). Coins spill back into the chrome chute."; };
  tapesWire(); $("#setup").classList.add("show"); notesBtn();
}
const AUTOVON_SONGS = {
  A:{ tag:"FLASH OVERRIDE · PREEMPT", song:[["99 Luftballons", "Nena"], ["Everybody Wants to Rule the World", "Tears For Fears"]], line:"Precedence A (697+1633 Hz): FLASH OVERRIDE. Civilian traffic dropped off the tandem — Cheyenne Mountain has the line. (Try searching joshua.)" },
  B:{ tag:"FLASH · STRATEGIC COMMAND", song:["Danger Zone", "Kenny Loggins"], line:"Precedence B (770+1633 Hz): FLASH. Military urgent circuit preemption — scrambling Strategic Air Command." },
  C:{ tag:"IMMEDIATE · TACTICAL", song:["For Whom The Bell Tolls", "Metallica"], line:"Precedence C (852+1633 Hz): IMMEDIATE. Cutting ahead of Priority and Routine traffic on the Bell switch." },
  D:{ tag:"PRIORITY · CHEYENNE MTN", song:["War", "Edwin Starr"], line:"Precedence D (941+1633 Hz): PRIORITY. The hidden fourth DTMF column was wired into every tone chip; ordinary phones just hid it under plastic." }
};
function silverBox(){
  resetBonusCleanup(null);
  $("#setup .h").textContent = "Silver Box · AUTOVON 4-Column DTMF";
  $("#setupBody").innerHTML = `<div class="lcd" id="sb_lcd">AUTOVON · ROUTINE PRECEDENCE</div>
    <div class="phmon" id="ph_mon"><i></i><span>1633 Hz FOURTH COLUMN · MILITARY PRECEDENCE</span></div>
    <div class="pad pad4">${[1,2,3,"A",4,5,6,"B",7,8,9,"C","*",0,"#","D"].map(k => `<button data-k="${k}"${AUTOVON[k] ? ' class="av"' : ""}>${k}</button>`).join("")}</div>
    <div class="phbar"><button id="sb_clr">Clear</button><button id="cl">Hang up</button></div>
    <div class="lore" id="sb_lore">Every standard touch-tone chip hid a fourth column at 1633 Hz — A (Flash Override), B (Flash), C (Immediate), D (Priority). Press A–D to preempt the trunk with military priority, or punch in a 3-digit area code then A to hijack a city's line.</div>` + TAPES;
  let buf = "";
  const lcd = t => $("#sb_lcd").textContent = t, lore = t => $("#sb_lore").textContent = t, ui = { lcd, lore, alive:() => !!$("#sb_lcd") };
  $$("#setupBody .pad button").forEach(b => b.onclick = () => { const k = b.dataset.k;
    if(AUTOVON[k]){
      let t = phTone(DTMF[k], 0, .22, .035, "AUTOVON " + AUTOVON[k][0]);
      if(k === "A") phTone([440, 620], t + .08, .35, .025, "PREEMPT TONE");
      if(k === "A" && /^\d{3}$/.test(buf)){
        const code = buf; buf = ""; eggFound("BLUE:" + code); codeDialled(code);
        const did = route(code); lcd("PREEMPTED · " + code);
        lore("FLASH OVERRIDE (697+1633 Hz): civilian calls on " + code + " dropped. " + (did || "Military priority circuit open.")); return;
      }
      const av = AUTOVON_SONGS[k]; buf = ""; if(k === "A") leadHear("SRCH:wargames");
      lcd("AUTOVON · " + av.tag); lore(av.line);
      if(tok){ const me = ++callTok; setTimeout(async () => { if(me !== callTok || !ui.alive()) return; await eggPlay(av.song); }, 700); }
      return;
    }
    phTone(DTMF[k], 0, .11, .035, "DTMF " + k); buf = (buf + k).slice(-11); lcd("AUTOVON · " + buf); });
  $("#sb_clr").onclick = () => { buf = ""; lcd("AUTOVON · ROUTINE PRECEDENCE"); };
  tapesWire(); $("#setup").classList.add("show"); notesBtn();
}
const GREEN_SIT_LINES = [
  "We're sorry, your call cannot be completed as dialed. Please check the number and dial again.",
  "All circuits are busy now. Will you please try your call again later?",
  "The number you have reached has been disconnected or is no longer in service.",
  "If you'd like to make a call, please hang up and try again. If you need help, hang up and then dial your operator."
];
const GREEN_RING_SONGS = [["Call Me", "Blondie"], ["Payphone", "Maroon 5"]];
function greenBox(){
  resetBonusCleanup(null);
  $("#setup .h").textContent = "Green Box · Operator Coin Control"; let hopper = 175, rets = 0, sitI = 0;
  $("#setupBody").innerHTML = `<div class="lcd" id="gr_lcd">PAYPHONE HOPPER · $${(hopper/100).toFixed(2)}${redTab ? " · BILL $" + (redTab/100).toFixed(2) : ""}</div>
    <div class="phmon" id="ph_mon"><i></i><span>900 + 1500 Hz WINK · MF COIN SUPERVISORY</span></div>
    <div class="phbar"><button id="gr_col">Coin Collect</button><button id="gr_ret">Coin Return</button><button id="gr_ring">Ringback</button><button id="gr_sit">SIT Intercept</button><button id="cl">Hang up</button></div>
    <div class="lore" id="gr_lore">Where a Red Box impersonated the payphone talking to the operator, a Green Box impersonated the operator talking back: Coin Return clears your unpaid 1-900 bill (or hit it 3× to jackpot the chute), Coin Collect drops the hopper, and Ringback rings the booth bell on the street.</div>` + TAPES;
  const lcd = t => $("#gr_lcd").textContent = t, lore = t => $("#gr_lore").textContent = t, alive = () => !!$("#gr_lcd");
  $("#gr_col").onclick = () => { rets = 0; let t = phTone([900, 1500], 0, .09, .03, "WINK"); phTone([700, 1100], t + .04, .65, .03, "COIN COLLECT"); phClick(t + .72, .06);
    const got = hopper; hopper = 0; lcd(got ? "COLLECTED $" + (got/100).toFixed(2) + " · VAULT LOCKED" : "HOPPER EMPTY · $0.00");
    lore(got ? "900+1500 Hz wink → 700+1100 Hz: $" + (got/100).toFixed(2) + " dropped into the locked coin vault. Take the money and run." : "900+1500 Hz wink → 700+1100 Hz: solenoid clacks on an empty hopper.");
    if(got >= 100 && tok){ const me = ++callTok; setTimeout(() => { if(me === callTok && alive()) eggPlay(["Take The Money And Run", "Steve Miller Band"]); }, 900); } };
  $("#gr_ret").onclick = () => { rets++; let t = phTone([900, 1500], 0, .09, .03, "WINK"); phTone([1100, 1700], t + .04, .65, .03, "COIN RETURN");
    for(let i = 0; i < (rets >= 3 || redTab ? 7 : 2); i++) phClick(t + .70 + i*.075, .055);
    if(redTab > 0 || rets >= 3){
      const cleared = redTab; redTab = 0; hopper = 0; rets = 0;
      lcd("JACKPOT · CHUTE OVERFLOW" + (cleared ? " · BILL WIPED" : ""));
      lore(cleared ? "900+1500 → 1100+1700 Hz: your $" + (cleared/100).toFixed(2) + " 1-900/club tab just vanished and quarters are pouring out of the chrome chute." : "900+1500 → 1100+1700 Hz: payphone jackpot — a cascade of quarters spills out of the coin return.");
      if(tok){ const me = ++callTok; setTimeout(() => { if(me === callTok && alive()) eggPlay([["Money", "Pink Floyd"], ["C.R.E.A.M.", "Wu-Tang Clan"]]); }, 950); }
      return;
    }
    const back = hopper; hopper = 0; lcd(back ? "RETURNED $" + (back/100).toFixed(2) + " · CLINK" : "COIN CHUTE EMPTY · HIT AGAIN");
    lore("900+1500 Hz wink → 1100+1700 Hz: coin relay released" + (back ? " $" + (back/100).toFixed(2) + " into the return chute." : " — pulse it again to rattle the hopper.")); };
  $("#gr_ring").onclick = () => { rets = 0; let t = phTone([900, 1500], 0, .09, .03, "WINK"); phTone([700, 1700], t + .04, .55, .03, "OPERATOR RINGBACK");
    lcd("PAYPHONE BELL · RINGING ON STREET…"); lore("900+1500 Hz wink → 700+1700 Hz: you just rang the payphone bell from the toll switchboard. Someone walking past the booth stops and picks up…");
    const me = ++callTok;
    setTimeout(() => { if(me !== callTok || !alive()) return; phRing("us"); }, 800);
    setTimeout(() => { if(me !== callTok || !alive()) return; phClick(0, .06); lcd("BOOTH ANSWERED · \"HELLO?\"");
      lore("\"Hello? Who's calling a payphone?!\" — a stranger on the corner picked up the booth you just rang.");
      if(tok) eggPlay(GREEN_RING_SONGS[Math.random() < .65 ? 0 : 1]); }, 2300); };
  $("#gr_sit").onclick = () => { rets = 0; phSit(); const msg = GREEN_SIT_LINES[sitI++ % GREEN_SIT_LINES.length]; const tip = leadPick(["blue", "beige"]);
    lcd("SIT · 914 → 1371 → 1777 Hz"); lore(msg + (tip ? " (" + tip.wall + ")" : "")); };
  tapesWire(); $("#setup").classList.add("show"); notesBtn();
}

/* ================= Black Box & Bell System Phreak Archive ================= */
const PHREAK_TONES = [
  { id:"sf2600", cat:"Trunk", name:"2600 Hz Single-Frequency", freqDesc:"2600 Hz SF", note:"Seizes idle Bell long-distance toll trunks in-band and triggers tandem wink-kerchunk.", play:() => phWink(false) },
  { id:"ccitt5", cat:"Trunk", name:"CCITT No. 5 Clear Forward", freqDesc:"2400 + 2600 Hz", note:"Submarine cable and satellite international trunk supervisory clear-forward signal.", play:() => phWink(true) },
  { id:"ccitt4", cat:"Trunk", name:"CCITT No. 4 European Pulse", freqDesc:"2040 / 2400 Hz", note:"Continental European international trunk binary signaling (2040 Hz X, 2400 Hz Y).", play:() => { let t = phTone([2040], 0, .14, .028, "CCITT #4 X (2040 Hz)"); t = phTone([2400], t + .04, .14, .028, "CCITT #4 Y (2400 Hz)"); return phTone([2040, 2400], t + .04, .22, .026, "CCITT #4 PREAMBLE"); } },
  { id:"mf141", cat:"MF", name:"MF Operator KP 141 ST", freqDesc:"700-1700 Hz 2-of-6", note:"Bell Rate & Route Operator (141) in multi-frequency 2-of-6 pairs framed by KP and ST.", play:() => { let t = phTone(MF.KP, 0, .11, .032, "MF KP (1100+1700)"); for(const d of ["1","4","1"]) t = phTone(MF[d], t + .04, .075, .032, "MF " + d); return phTone(MF.ST, t + .04, .12, .032, "MF ST (1500+1700)"); } },
  { id:"red25", cat:"Coins", name:"US ACTS Red Box Quarter", freqDesc:"1700 + 2200 Hz x5", note:"Five rapid 33ms pulses telling Bell Automated Coin Toll Service a quarter dropped.", play:() => { let t = 0; for(let i = 0; i < 5; i++) t = phTone([1700, 2200], t, .033, .034, "US ACTS QUARTER") + .033; return t; } },
  { id:"redca", cat:"Coins", name:"CA Northern Telecom Coin", freqDesc:"2200 Hz x5", note:"Canadian Centurion payphones signaled single-frequency 2200 Hz bursts for coins.", play:() => { let t = 0; for(let i = 0; i < 5; i++) t = phTone([2200], t, .035, .034, "CA NT 2200 Hz QUARTER") + .035; return t; } },
  { id:"milliwatt", cat:"CO Test", name:"Bell 1004 Hz Milliwatt", freqDesc:"1004 Hz @ 0 dBm", note:"Shifted from 1000 Hz on digital T1 trunks so samples walk across all PCM quantization steps.", play:() => phTone([1004], 0, 1.5, .028, "BELL 1004 Hz MILLIWATT") },
  { id:"sweep1008", cat:"CO Test", name:"1008 Three-Tone Sweep", freqDesc:"404 / 1004 / 2804 Hz", note:"Measures carrier low/reference/high slope loss across long-distance trunks.", play:() => { let t = phTone([404], 0, .48, .026, "1008 LOW 404 Hz"); t = phTone([1004], t + .08, .48, .026, "1008 REF 1004 Hz"); return phTone([2804], t + .08, .52, .026, "1008 HIGH 2804 Hz"); } },
  { id:"dial_precise", cat:"Subscriber", name:"Precise Dial Tone", freqDesc:"350 + 440 Hz", note:"1ESS and modern central office precise dial tone introduced in the late 1960s.", play:() => phTone([350, 440], 0, 1.2, .026, "PRECISE DIAL TONE") },
  { id:"dial_rotary", cat:"Subscriber", name:"Pre-1960s Rotary Buzz", freqDesc:"600 x 120 Hz", note:"Classic electromechanical 600 Hz oscillator amplitude-modulated at 120 Hz.", play:() => phTone([600, 120, 480], 0, 1.2, .022, "ROTARY 600x120 Hz DIAL BUZZ") },
  { id:"sit_vc", cat:"Intercept", name:"SIT Vacant Code (VC)", freqDesc:"913.8 -> 1370.6 -> 1776.7 Hz", note:"North American Bellcore Special Information Tone before 'cannot be completed as dialed'.", play:() => phSit() },
  { id:"sit_ro", cat:"Intercept", name:"SIT Reorder (RO)", freqDesc:"985.2 -> 1370.6 -> 1776.7 Hz", note:"Long initial low segment indicating every long-distance trunk circuit is full.", play:() => { let t = phTone([985.2], 0, .38, .028, "SIT RO · 985 Hz"); t = phTone([1370.6], t + .004, .274, .028, "SIT RO · 1371 Hz"); return phTone([1776.7], t + .004, .38, .028, "SIT RO · 1777 Hz"); } },
  { id:"howler", cat:"Intercept", name:"Off-Hook Howler (ROH)", freqDesc:"1400+2060+2450+2600 Hz", note:"High-level multi-tone shriek blasting into a handset left off-hook too long.", play:() => { let t = phTone([1400, 2060, 2450, 2600], 0, .35, .022, "ROH HOWLER STAGE 1"); return phTone([1400, 2060, 2450, 2600], t + .12, .65, .028, "ROH HOWLER STAGE 2"); } },
  { id:"autovon_a", cat:"Military", name:"AUTOVON Flash Override", freqDesc:"697 + 1633 Hz", note:"Secret 4th DTMF column key 'A' bumping civilian calls off Cold War military trunks.", play:() => { let t = phTone(DTMF.A, 0, .25, .032, "AUTOVON FLASH OVERRIDE"); return phTone([440, 620], t + .08, .35, .024, "PREEMPT ALERT"); } }
];

const PHREAK_TIMELINE = [
  { year:"1876", title:"Bell Patent & Switchboards", fact:"Early central exchanges patch copper subscriber pairs manually at -48V DC loop current.", actionLabel:"Hear Dial Buzz", run:() => PHREAK_TONES[9].play() },
  { year:"1955", title:"49-Cent Bird-Call Flute", fact:"Woolworth's sells a Davy Crockett bird whistle hitting 2600 Hz, seizing toll lines a decade before 'phreaking' had a name.", actionLabel:"Hear 2600 Hz", run:() => phWink(false) },
  { year:"1957", title:"Joybubbles (Age Seven)", fact:"Blind from birth with perfect pitch, Joe Engressia whistles a fourth-octave E (2600 Hz) to reset a recorded announcement.", actionLabel:"Open Blue Box", run:() => blueBox() },
  { year:"1960", title:"BSTJ Publishes MF Tones", fact:"Bell System Technical Journal (Nov 1960) prints the exact 2-of-6 operator frequencies in public engineering libraries.", actionLabel:"Hear KP 141 ST", run:() => PHREAK_TONES[3].play() },
  { year:"1962", title:"Fine Arts 13 & AUTOVON", fact:"Harvard students keep switch maps in an art notebook while military AUTOVON phones expose a 1633 Hz fourth DTMF column.", actionLabel:"Open Silver Box", run:() => silverBox() },
  { year:"1964", title:"AT&T Project Greenstar", fact:"Between 1964 and 1970, AT&T secretly scans 33 million toll calls and tapes over a million suspected blue-box calls.", actionLabel:"Hear Tapes Info", run:() => tapes() },
  { year:"1969", title:"Blind Phreaks & Cap'n Crunch", fact:"Joe Engressia and Denny Teresi introduce engineer John Draper to the Cap'n Crunch bosun whistle hitting ~2600 Hz.", actionLabel:"Hear 2600 Seize", run:() => phWink(false) },
  { year:"1970", title:"Evan Doorbell's Phone Trips", fact:"Teenager Evan Doorbell begins recording hundreds of hours of real step-by-step clicks, regional rings, and test lines.", actionLabel:"Listen / Tapes", run:() => tapes() },
  { year:"1971", title:"Esquire & YIPL Newsletter", fact:"Ron Rosenbaum's 'Secrets of the Little Blue Box' inspires Wozniak & Jobs while Abbie Hoffman launches YIPL (later TAP).", actionLabel:"Tune 1971", run:() => { if(typeof showWin === "function") showWin("tun", true); if(typeof tune === "function") tune(1971); } },
  { year:"1972", title:"Ramparts & The Mute Box", fact:"June 1972: Ramparts magazine prints the Mute Box answer-supervision schematic and the entire issue is pulled off newsstands.", actionLabel:"Open Black Box", run:() => blackBox() },
  { year:"1976", title:"CCIS Out-of-Band Migration", fact:"Bell introduces Common Channel Interoffice Signaling, moving call control off the copper voice channel toward SS7.", actionLabel:"Hear 1004 Ref", run:() => PHREAK_TONES[6].play() },
  { year:"1978", title:"CBBS Dial-Up BBS", fact:"Ward Christensen and Randy Suess launch the first computerized bulletin board system in Chicago during a blizzard.", actionLabel:"Dial 1992 BBS", run:() => { if(typeof bbsOpen === "function") bbsOpen(); } },
  { year:"1983", title:"WarGames & 300-Baud War Dialing", fact:"Matthew Broderick's David Lightman sweeps Sunnyvale prefixes looking for modems and unlocks NORAD's WOPR.", actionLabel:"Boot WOPR", run:() => { if(typeof warGames === "function") warGames(); } },
  { year:"1984", title:"2600 Magazine Issue #1", fact:"Emmanuel Goldstein publishes the first issue of 2600: The Hacker Quarterly in January 1984, named after the SF tone.", actionLabel:"Tune 1984", run:() => { if(typeof showWin === "function") showWin("tun", true); if(typeof tune === "function") tune(1984); } },
  { year:"2006", title:"Wawina, MN Goes Quiet", fact:"On June 15, 2006, the last North American trunk still listening for in-band 2600 Hz in Wawina, MN (218) is disconnected.", actionLabel:"Blue Box 218", run:() => blueBox() }
];

const PHREAK_HIERARCHY = [
  { cls:"Class 1", role:"Regional Center", desc:"Top-level switching hubs (10 US + 2 Canada) with high-capacity interregional trunk groups." },
  { cls:"Class 2", role:"Sectional Center", desc:"Aggregates interstate traffic across multiple states or metro corridors." },
  { cls:"Class 3", role:"Primary Center", desc:"Connects major Area Codes and tandem trunks down toward regional exchanges." },
  { cls:"Class 4", role:"Toll Center (4A Crossbar)", desc:"Heart of 2600 Hz + MF in-band signaling where phreaks routed KP + NXX + ST trunks." },
  { cls:"Class 5", role:"End Office (Subscriber)", desc:"Local central office feeding -48V DC copper pairs straight to home handsets and payphones." }
];

const PHREAK_BOX_GUIDE = [
  { color:"Blue Box", mech:"2600 Hz SF + 2-of-6 MF", note:"Clears idle toll trunk and injects operator routing digits (KP + code + ST)." },
  { color:"Beige Box", mech:"Lineman's test handset", note:"Alligator clips straight onto copper tip & ring pair for DTMF / 10 PPS rotary checks." },
  { color:"Red Box", mech:"1700+2200 Hz coin bursts", note:"Fakes Bell ACTS coin deposits (nickel 1x, dime 2x, quarter 5x @ 33ms) via 6.5536 MHz mod." },
  { color:"Black Box", mech:"1.8kOhm + capacitor clamp", note:"Holds subscriber loop near 36V DC so answer supervision never trips caller billing." },
  { color:"Silver Box", mech:"1633 Hz 4th DTMF column", note:"Exposes hidden military AUTOVON A-D precedence keys (Flash Override -> Priority)." },
  { color:"Green Box", mech:"900+1500 wink + 700/1100", note:"Impersonates operator coin-control relays (Collect, Return chute, Operator Ringback)." },
  { color:"Mute Box", mech:"Ramparts 1972 bypass", note:"Suppresses reverse-battery answer supervision path on incoming long-distance calls." },
  { color:"Clear Box", mech:"Acoustic payphone couple", note:"Played over post-pay Fortress handsets where coin tones passed acoustically." },
  { color:"Aqua Box", mech:"DC loop current drain", note:"Altered line current signature in an effort to confuse legacy FBI trace bridges." },
  { color:"Cheese Box", mech:"Bridged two-line diverter", note:"Linked two local telephone pairs into a DIY unbilled call-forwarding bridge." },
  { color:"Magenta Box", mech:"Remote trunk conference", note:"Chained central-office three-way ports to bridge multi-city trunk calls." },
  { color:"White Box", mech:"Portable battery DTMF pad", note:"Handheld crystal-controlled tone dialer used at rotary booths for computer BBS menus." }
];

function blackBox(){
  resetBonusCleanup(null);
  eggFound("SRCH:blackbox");
  $("#setup .h").textContent = "Black Box & Mute Box · DC Loop Voltage Simulator";
  let mode = "idle", volts = 48, billed = 0, sec = 0, iv = 0, raf = 0, phase = 0;
  $("#setupBody").innerHTML = `<div id="blk_wrap">
    <div class="lcd" id="blk_lcd">ON HOOK · -48V DC OPEN LOOP · $0.00</div>
    <div class="phmon" id="ph_mon"><i></i><span>TIP & RING · -48V IDLE / -9V BILLED / -36V CLAMPED</span></div>
    <canvas id="blk_cv" width="416" height="104" style="width:100%;height:104px;display:block;margin:8px 0;background:#040806;border:1px solid #2b4a36"></canvas>
    <div class="phbar">
      <button id="blk_idle" class="on">On-Hook (-48V)</button>
      <button id="blk_ans">Answer (-9V Billed)</button>
      <button id="blk_box">Black Box (-36V Clamp)</button>
      <button id="blk_mute">Mute Box (1972)</button>
      <button id="blk_ring">20 Hz Ring Test</button>
      <button id="cl">Unhook</button>
    </div>
    <div class="lore" id="blk_lore">A Black Box placed a 1.8 kOhm resistor and capacitor across the line: off-hook voice still passed AC speech currents, while DC loop voltage stayed above ~36V so the central-office answer-supervision relay never tripped billing for the caller. Modern switches use out-of-band SS7/SIP supervision.</div>
  </div>`;
  const cv = $("#blk_cv"), g = cv.getContext("2d");
  const modes = {
    idle:{ btn:"blk_idle", v:48, mon:"-48V DC OPEN LOOP · IDLE BATTERY", lore:"Handset resting in cradle: central office supplies nominal -48V DC across tip and ring, zero loop current." },
    ans:{ btn:"blk_ans", v:9, mon:"-9V DC OFF-HOOK · ANSWER SUPERVISION TRIPPED", lore:"Normal off-hook connection: loop current > 20 mA pulls voltage down to ~9V DC, closing the CO billing relay." },
    black:{ btn:"blk_box", v:36, mon:"-36V DC CLAMP · BILLING RELAY BYPASSED", lore:"Black Box engaged (1.8 kOhm + 10 uF bypass): AC speech crosses the capacitor while DC stays at ~36V so answer supervision fails." },
    mute:{ btn:"blk_mute", v:34, mon:"1972 RAMPARTS MUTE BOX · SUPERVISION SILENCED", lore:"Published in June 1972 Ramparts (issue seized): muted reverse-battery answer supervision pulses before SS7 ended in-line tricks." }
  };
  const setMode = m => {
    mode = m; volts = modes[m].v;
    ["blk_idle","blk_ans","blk_box","blk_mute"].forEach(id => $("#" + id)?.classList.toggle("on", id === modes[m].btn));
    phClick(0, .05);
    phMon(modes[m].mon, 2000);
    $("#blk_lore").textContent = modes[m].lore;
    $("#blk_lcd").textContent = `${m.toUpperCase()} · -${volts}V DC · $${(billed / 100).toFixed(2)} (${sec}s)`;
  };
  iv = setInterval(() => {
    if(!$("#blk_lcd")){ cleanup(); return; }
    sec++;
    if(mode === "ans" && sec % 3 === 0) billed += 25;
    $("#blk_lcd").textContent = `${mode.toUpperCase()} · -${volts}V DC · $${(billed / 100).toFixed(2)} (${sec}s)`;
  }, 1000);
  const draw = () => {
    if(!$("#blk_cv")) return;
    phase += 0.14;
    const W = cv.width, H = cv.height;
    g.fillStyle = "#040806"; g.fillRect(0, 0, W, H);
    g.strokeStyle = "rgba(70,220,130,.14)"; g.lineWidth = 1;
    for(let x = 0; x < W; x += 26){ g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
    for(const vRef of [48, 36, 20, 9]){
      const y = H - 10 - (vRef / 55) * (H - 22);
      g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke();
      g.fillStyle = "rgba(130,245,170,.45)"; g.font = "9px Consolas,monospace";
      g.fillText("-" + vRef + "V", 4, y - 2);
    }
    const baseY = H - 10 - (volts / 55) * (H - 22);
    const col = mode === "ans" ? "#ff6884" : mode === "black" || mode === "mute" ? "#ffd166" : "#5ef2ff";
    g.strokeStyle = col; g.lineWidth = 2; g.beginPath();
    for(let x = 0; x < W; x++){
      const rip = mode === "idle" ? Math.sin(x * .08 + phase) * .5 : Math.sin(x * .12 + phase) * 5 + Math.cos(x * .05 - phase * .7) * 2.5;
      const y = Math.max(8, Math.min(H - 6, baseY + rip));
      x === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
    }
    g.stroke();
    g.fillStyle = col; g.font = "bold 11px Consolas,monospace";
    g.fillText(`LOOP: -${volts}V DC  |  RELAY: ${mode === "ans" ? "TRIPPED (BILLING)" : "UN-TRIPPED"}`, 74, 15);
    raf = requestAnimationFrame(draw);
  };
  raf = requestAnimationFrame(draw);
  $("#blk_idle").onclick = () => setMode("idle");
  $("#blk_ans").onclick = () => setMode("ans");
  $("#blk_box").onclick = () => setMode("black");
  $("#blk_mute").onclick = () => setMode("mute");
  $("#blk_ring").onclick = () => {
    phTone([86, 440, 480], 0, .55, .024, "20 Hz RING GENERATOR PULSE");
    $("#blk_lore").textContent = "Central Office 90V RMS 20 Hz ring voltage burst superimposed on -48V DC to drive a twin-gong Western Electric ringer.";
  };
  const cleanup = () => { clearInterval(iv); iv = 0; if(raf && typeof cancelAnimationFrame === "function") cancelAnimationFrame(raf); raf = 0; hangUp(); if(bonusModalCleanup === cleanup) bonusModalCleanup = null; };
  resetBonusCleanup(cleanup);
  $("#cl").onclick = () => { cleanup(); $("#setupBody").innerHTML = ""; $("#setup").classList.remove("show"); };
  $("#setup").classList.add("show"); notesBtn();
}

function phreakArchive(initTab = 0){
  resetBonusCleanup(null);
  eggFound("SRCH:phreak");
  let tab = Math.max(0, Math.min(3, initTab | 0));
  let activeTone = PHREAK_TONES[0], synthWave = 0, raf = 0;
  let tapAn = null, tapGain = null;

  $("#setup .h").textContent = "Bell System Phreak Archive & Live Tone Lab";
  $("#setupBody").innerHTML = `<div id="pa_wrap" style="background:#050b09;color:#b8ffd6;border:1px solid #26593d;padding:10px;border-radius:4px;font:12px/1.4 Consolas,monospace">
    <div class="phbar" id="pa_tabs" style="gap:5px;margin-bottom:8px">
      <button data-pt="0">1. Box Bench</button>
      <button data-pt="1">2. Telecom Tone Lab</button>
      <button data-pt="2">3. History (1876-2006)</button>
      <button data-pt="3">4. Hierarchy & Rainbow</button>
    </div>
    <div id="pa_view"></div>
  </div>
  <div class="phbar" style="margin-top:8px"><button id="cl">Close Archive</button></div>`;

  const ensureScopeTap = () => {
    initAudio();
    if(!ac || tapAn) return;
    try{
      tapAn = ac.createAnalyser(); tapAn.fftSize = 1024;
      tapGain = ac.createGain(); tapGain.gain.value = 0;
      if(synthBus){
        synthBus.connect(tapAn);
        tapAn.connect(tapGain);
        tapGain.connect(ac.destination);
      }
    }catch{}
  };

  const renderBench = host => {
    const [fc, ft] = typeof foundCount === "function" ? foundCount() : [0, 0];
    const [dl, al] = [typeof codesDialled === "function" ? codesDialled().length : 0, typeof AREA_N === "number" ? AREA_N : 0];
    host.innerHTML = `<div style="margin-bottom:8px;color:#8ef8ff">Hardware boxes, test lines, and classic terminals discovered in DayAmp (${fc}/${ft} secrets · ${dl}/${al} NANPA codes dialled):</div>
      <div class="phbar" id="pa_boxes" style="gap:6px;flex-wrap:wrap">
        <button id="pa_b_blue">Little Blue Box (2600 + MF)</button>
        <button id="pa_b_beige">Beige Box (Lineman + WWV)</button>
        <button id="pa_b_red">Red Box (ACTS + CA/UK)</button>
        <button id="pa_b_silver">Silver Box (AUTOVON A-D)</button>
        <button id="pa_b_green">Green Box (Coin Control)</button>
        <button id="pa_b_black">Black Box (36V Loop Sim)</button>
        <button id="pa_b_map">NANPA Area Map</button>
        <button id="pa_b_bbs">1992 ANSI BBS (10 Files)</button>
        <button id="pa_b_wopr">WOPR 1983 Terminal</button>
        <button id="pa_b_num">Shortwave Numbers</button>
        <button id="pa_b_ed">Evan Doorbell Tapes</button>
      </div>
      <div class="lore" style="margin-top:8px;min-height:0">${loreNext()}</div>`;
    $("#pa_b_blue").onclick = blueBox;
    $("#pa_b_beige").onclick = () => beigeBox();
    $("#pa_b_red").onclick = redBox;
    $("#pa_b_silver").onclick = silverBox;
    $("#pa_b_green").onclick = greenBox;
    $("#pa_b_black").onclick = blackBox;
    $("#pa_b_map").onclick = amOpen;
    $("#pa_b_bbs").onclick = () => typeof bbsOpen === "function" ? bbsOpen() : flash("BBS module not loaded");
    $("#pa_b_wopr").onclick = () => typeof warGames === "function" ? warGames() : flash("WOPR module not loaded");
    $("#pa_b_num").onclick = () => typeof numbersOpen === "function" ? numbersOpen(0) : flash("Numbers module not loaded");
    $("#pa_b_ed").onclick = tapes;
  };

  const renderToneLab = host => {
    host.innerHTML = `<canvas id="pa_scope" width="460" height="86" style="width:100%;height:86px;display:block;margin-bottom:8px;background:#020705;border:1px solid #26593d"></canvas>
      <div id="pa_tinfo" style="background:#030806;border:1px solid #1c442d;padding:6px 8px;margin-bottom:8px;color:#ffd166"></div>
      <div id="pa_tgrid" style="display:grid;grid-template-columns:repeat(2,1fr);gap:5px;max-height:220px;overflow:auto"></div>
      <div class="phmon" id="ph_mon" style="margin-top:8px"><i></i><span>TONE SYNTHESIZER READY</span></div>`;
    const grid = $("#pa_tgrid"), info = $("#pa_tinfo");
    const sayTone = t => { info.textContent = `[${t.cat}] ${t.name} (${t.freqDesc}) - ${t.note}`; };
    sayTone(activeTone);
    for(const t of PHREAK_TONES){
      const b = document.createElement("button");
      b.style.cssText = "text-align:left;padding:5px 7px;margin:0;font:11px Consolas,monospace";
      b.textContent = `[${t.cat}] ${t.name}`;
      b.onclick = () => {
        activeTone = t; synthWave = performance.now();
        ensureScopeTap();
        try{ t.play(); }catch{}
        sayTone(t);
      };
      grid.append(b);
    }
    const cv = $("#pa_scope"), g = cv.getContext("2d");
    const timeBuf = new Float32Array(256);
    const drawScope = now => {
      if(!$("#pa_scope") || tab !== 1){ raf = 0; return; }
      const W = cv.width, H = cv.height;
      g.fillStyle = "#020705"; g.fillRect(0, 0, W, H);
      g.strokeStyle = "rgba(70,220,130,.12)"; g.lineWidth = 1;
      g.beginPath(); g.moveTo(0, H / 2); g.lineTo(W, H / 2); g.stroke();
      let peak = 0;
      if(tapAn){
        tapAn.getFloatTimeDomainData(timeBuf);
        for(let i = 0; i < timeBuf.length; i++) peak = Math.max(peak, Math.abs(timeBuf[i]));
      }
      g.strokeStyle = "#48ff94"; g.lineWidth = 1.8; g.beginPath();
      for(let x = 0; x < W; x++){
        let amp;
        if(peak > 0.002){
          amp = timeBuf[Math.floor((x / W) * (timeBuf.length - 1))] * 2.4;
        } else {
          const dt = (now - synthWave) * 0.004;
          amp = 0.42 * Math.sin(x * 0.09 + dt) * Math.cos(x * 0.031 - dt * 0.4);
        }
        const y = Math.max(5, Math.min(H - 5, H / 2 - amp * (H * 0.42)));
        x === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
      }
      g.stroke();
      g.fillStyle = "#5ef2ff"; g.font = "bold 10px Consolas,monospace";
      g.fillText(`${activeTone.name} (${activeTone.freqDesc})`, 8, 13);
      raf = requestAnimationFrame(drawScope);
    };
    raf = requestAnimationFrame(drawScope);
  };

  const renderTimeline = host => {
    host.innerHTML = `<div id="pa_tl" style="max-height:290px;overflow:auto;display:flex;flex-direction:column;gap:6px"></div>`;
    const list = $("#pa_tl");
    for(const m of PHREAK_TIMELINE){
      const card = document.createElement("div");
      card.style.cssText = "display:flex;justify-content:space-between;align-items:center;gap:10px;background:#030806;border:1px solid #1c442d;padding:6px 8px";
      const txt = document.createElement("div");
      const hd = document.createElement("b"); hd.style.color = "#5ef2ff"; hd.textContent = `${m.year} - ${m.title}`;
      const desc = document.createElement("div"); desc.style.cssText = "color:#b8ffd6;font-size:11px;margin-top:2px"; desc.textContent = m.fact;
      txt.append(hd, desc);
      const btn = document.createElement("button"); btn.textContent = m.actionLabel; btn.style.cssText = "flex:none;margin:0;padding:4px 8px;font-size:11px";
      btn.onclick = () => m.run();
      card.append(txt, btn);
      list.append(card);
    }
  };

  const renderHierarchy = host => {
    host.innerHTML = `<div style="max-height:296px;overflow:auto">
      <div style="color:#ffd166;font-weight:bold;margin-bottom:4px">BELL SYSTEM 5-TIER SWITCHING HIERARCHY (DDD ERA)</div>
      <div id="pa_tiers" style="display:flex;flex-direction:column;gap:4px;margin-bottom:10px"></div>
      <div style="color:#5ef2ff;font-weight:bold;margin-bottom:4px">RAINBOW OF PHREAK BOXES (HISTORICAL EDUCATIONAL REFERENCE)</div>
      <div id="pa_guide" style="display:grid;grid-template-columns:repeat(2,1fr);gap:4px"></div>
    </div>`;
    const tiers = $("#pa_tiers"), guide = $("#pa_guide");
    for(const t of PHREAK_HIERARCHY){
      const r = document.createElement("div");
      r.style.cssText = "background:#030806;border-left:3px solid #48ff94;padding:4px 8px;font-size:11px";
      r.textContent = `${t.cls} (${t.role}): ${t.desc}`;
      tiers.append(r);
    }
    for(const b of PHREAK_BOX_GUIDE){
      const c = document.createElement("div");
      c.style.cssText = "background:#030806;border:1px solid #1c442d;padding:5px 7px;font-size:11px";
      const h = document.createElement("b"); h.style.color = "#ffd166"; h.textContent = `${b.color} (${b.mech})`;
      const p = document.createElement("div"); p.style.marginTop = "2px"; p.textContent = b.note;
      c.append(h, p);
      guide.append(c);
    }
  };

  const render = () => {
    if(raf && typeof cancelAnimationFrame === "function") cancelAnimationFrame(raf); raf = 0;
    $$("#pa_tabs button").forEach(b => b.classList.toggle("on", +b.dataset.pt === tab));
    const host = $("#pa_view"); if(!host) return;
    if(tab === 0) renderBench(host);
    else if(tab === 1) renderToneLab(host);
    else if(tab === 2) renderTimeline(host);
    else renderHierarchy(host);
  };

  const cleanup = () => {
    if(raf && typeof cancelAnimationFrame === "function") cancelAnimationFrame(raf); raf = 0; hangUp();
    if(tapGain && ac){ try{ synthBus?.disconnect(tapAn); tapAn?.disconnect(tapGain); tapGain.disconnect(ac.destination); }catch{} tapAn = null; tapGain = null; }
    if(bonusModalCleanup === cleanup) bonusModalCleanup = null;
  };
  resetBonusCleanup(cleanup);
  $$("#pa_tabs button").forEach(b => b.onclick = () => { tab = +b.dataset.pt; render(); });
  $("#cl").onclick = () => { cleanup(); $("#setupBody").innerHTML = ""; $("#setup").classList.remove("show"); };
  render();
  $("#setup").classList.add("show"); notesBtn();
}
