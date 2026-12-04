# DayAmp

A late-90s desktop player for local audio and Spotify—zero build step, one Python 3 stdlib server, vanilla JS—packed with draggable windows, MilkDrop & M.U.G.E.N. visualizers, synced lyrics, a dial that tunes through the years, a genre atlas, a rhythm game, karaoke, synth toys, and living-room party games.

> **Open-Source Handoff (MIT):** I'm moving on to other projects and releasing DayAmp free for anyone who wants to bring Winamp back, build a community visualizer playground, or scavenge individual pieces. Read **[IDEAS_AND_ARCHITECTURE.md](IDEAS_AND_ARCHITECTURE.md)** for a plain-English architecture map, how to plug in your own visualizers, where every asset came from, in-depth lessons learned, the prompt rabbit holes that built it, and unfinished ideas you can steal.

![DayAmp main view](docs/screenshots/main.png)

| Custom Generated MilkDrop (`Rainbow Pride Prism`) | `hacktheplanet` 3D Gibson Overdrive | Sing Stage Over Live Backdrop |
|---|---|---|
| ![](docs/screenshots/custom-milkdrop.png) | ![](docs/screenshots/hacktheplanet.png) | ![](docs/screenshots/karaoke-wallpaper.png) |

| Ghost Theme Over Live Wallpaper | Noise Atlas & Custom `Trans Pride Aurora` Preset |
|---|---|
| ![](docs/screenshots/theme-ghost.png) | ![](docs/screenshots/atlas.png) |

## Quick start

You need Python 3 and, for playback, Spotify Premium.

1. Run `python serve.py` (or double-click `start.bat` on Windows). It opens `http://127.0.0.1:8600/`.
2. In the Setup modal, choose **Play Local Files…** to drop tracks immediately, **Connect Spotify** once below, or **Just look around** / **Showcase Tour** to preview everything right away.
3. Double-click a playlist or track (or tap any crate item when disconnected). Use the **Visuals Hub** (`DAYAMP VISUALS`) to switch between MilkDrop, M.U.G.E.N. Stages, Scrapbook Photos, and 3D.

Right-click anywhere (or tap **Menu** on mobile) for options. Themes, Visuals, Scrapbook, Studios, and local files work without connecting Spotify.

### Connect Spotify (one time)

DayAmp uses your own free Spotify developer app, so there is no shared key and no server of ours in between.

1. Go to <https://developer.spotify.com/dashboard> and create an app.
2. Add this exact Redirect URI: `http://127.0.0.1:8600/`
3. Tick **Web API** and **Web Playback SDK**, save, and copy the **Client ID**.
4. Paste the Client ID into DayAmp's setup dialog and click **Connect Spotify**.

If you change the port, the Redirect URI changes with it. The page has to come from `http://127.0.0.1` or https: Spotify sign-in does not work from a `file://` page.

## What is in it

### The player

- **Player, equalizer and playlist** windows with flush workspace presets (**Studio**, **Classic**, **Battle Station**, **Sing Party**, **All Open**), dynamic active-column sizing (zero viewport overhang), shade-tuck height reflow, Shift+detach dragging with 12px magnetic snap, single-click **Quick-Launch Crate** when disconnected, frosted-glass `#phonebar` mobile quick-nav, and interactive Vinyl Deck Cover Art + `Demo Jam` / `Just Sing` Lyrics CTAs.
- **Your Spotify library**: playlists, liked songs, queue, recently played, search, device switching, and **Universal Song Favoriting (`♡ / ♥`)** synced live across Playlist rows, Main Menu (`L`), Mini Player, Album Cover, Lyrics, Fullscreen HUD, and Party Reveals.
- **Twenty-seven themes**, including Rainbow Pride, Trans Pride, Solarized Dark, Gruvbox Retro, Dracula Velvet, Synthwave Sunset, Phosphor P31, MiniDisc '99, Pocket DMG '89, Midnight Outrun, Cassette '88, Roland TR-808, Cyber LCD '95, Braun / E-Ink, Hi-Fi VFD '89, Daycast '99, Super 16-Bit '91, Terminal Noir, and Chameleon (matched to album art), with a live theme search box in Settings.
- **MilkDrop Cream of the Crop & custom generated presets**: ships with 4 vendored `butterchurn-presets@2.4.7` offline bundles (`Base`, `Extra`, `Extra2`, `MD1` - 176 Cream of the Crop matches), a JS preset generator (`mkCustomMilkPreset` in `src/js/visuals.js`) that builds validated Butterchurn JSON + GLSL `warp`/`comp` presets directly in code (`DayAmp - Rainbow Pride Prism`, `DayAmp - Trans Pride Aurora`, `DayAmp - Golden Glow Ki`, all checked by `milk-guard.js` and auto-paired to themes), and `tools/fetch_cotc_presets.py` to populate an auto-loaded local `./presets` catalog (`1,220` categorized `.json` presets).
- **10-band Equalizer** with 10 built-in presets plus custom save-preset modal (cycle on click, right-click quick-pick menu) and per-track auto-memory, keyboard arrow navigation across visible playlist rows, DayDeck track info inspector, and `J` Jump-to-Anything.
- **Hidden boxes, party arena & playable audio toys**: phone phreak boxes (Blue/Red/Beige/Silver/Green/Black + Bell System Phreak Archive & Tone Lab), WOPR terminal, 10-file 1992 BBS + Bell Tone Ear-Test, cracktro keygen, Numbers Station shortwave receiver, TR-808 pocket drumbox, VL-100 pocket poly-synth, TB-303 Acid XY pad, **DayGroove! Studio** (808+303+FM synth + Jam stage), Tap BPM Metronome, Neon Breakout / Simon / Snake arcade cabinets, **88-key VirtualPiano Studio** with `.mid` playback + Audio-to-MIDI (AMT) cover generator + full-screen Stage mode, **DayCut! Save-One-Track** (8/10-track elimination, Couch Consensus Cut, Pass the Axe, Secret Phone Vote up to 12 choices + reveal/runoff, Chrono Crawl w/ next-year prefetch, Act 2 1v1 Deathmatch, Taste DNA, and 16:9 / 9:16 / Cassette J-Card exports), **Dayless Buzz-In** (with optional **Artist Hint** & **By Artist** guess mode), **40-Q DayTrivia Showdown**, **Multi-Board Daypardy!** (including living-room **Couch Mode** with inline team/player scoring + shout-it-out reveals, Classic Music & Synths, Tech & Phreaking Deep Cuts with Decode-the-Tone Day Doubles & Post-Mortem Finals, TV/Film/Books/Poker with synthesized score clues, and 18-Category Shuffle Mix), **Weird Machines Lab** (`.mid+.lrc`, `.sm+.lrc`, `GIF89a+.lrc`, 3-way `GIF89a+.sm+.lrc`, and `RIFF/WAVE+.lrc` polyglots, zero-eval Audio-Quine AST verifier, single-stepping Brainfuck VM & ROP Gadget Synth with `RSP ->` trace, Safe Bytebeat synth, and Turing-complete **Rule 110 / 30 / 90 / 184 Cellular Automaton** synth + `.mid` export), and a 12-act **"Peel Back the Layers" Demo Showcase Ride** (`demo` / `ride` / menu).
- **DayAmp Sing ("Stage Default + Purist UltraStar + DayBand Co-op + DayLine Switchboard")**: forgiving Stage difficulty by default (`1.8` st window, `5`-star & Gold-star ratings, `2X ENCORE DRIVE!`, confetti, glassmorphic lanes & beat-pulse rail) alongside an authentic **Purist UltraStar** toggle (`5`-line pitch staff, sharp rectangular bars, sharp playhead, triangle cursor, pure `0-10,000` scoring). Local `.txt` syllables render progressively on-device only (never uploaded) with LRCLIB fallback. Customize P1-P4 **Stage Performers** (`M.U.G.E.N.` characters or Scrapbook photos), launch **DayBand Co-op** (`Sing` top `38%` + `DayMania` bottom `62%` sharing Encore Drive), auto-extract charts directly from local audio or passive Follow Tab Audio + LRCLIB in **Quick Chart Builder**, export `1200x800` **Encore Scorecard** PNG posters straight to Scrapbook & Song Kit, moderate live **Song Requests & Crowd Hype** + `BG`/`PRESET` backdrops (`MilkDrop`, `M.U.G.E.N.`, `Scrapbook + Live MilkDrop`, `Cyber`), and patch guests or callers via the two-tier **DayLine Switchboard** (Tailscale Funnel `#mic=` + Twitch `!callin` + single-use PIN + DTMF/`A-D` Silver Box keypad, or standalone Python stdlib `tools/asterisk_bridge.py` ARI/ExternalMedia bridge with zero audio sent to stream).
- **Discord Voice & Spotlight Overlay (All Party Games + Stage Mode + `/#overlay=discord`)**: democratized Discord-first companion overlay toggled from any party game (`Day's Line`, `Daypardy!`, `DayTrivia`, `Dayless`, `DayCut!`) or Stage Mode (`#pg_st_discord`) that shows circular Discord-style avatars with live pulsing green speaking rings (host local mic VAD, 1-tap `#party=` phone `Voice Ring: LIVE` meter with zero audio uploaded, or click-to-highlight) plus automatic gold/crimson game spotlights (**`ON MIC`**, **`PICKING CLUE`**, **`PICKING CUT`**, **`BUZZED IN`**, **`NEXT`**), a standalone transparent **`/#overlay=discord`** OBS Browser Source / StreamKit SSE route, and Twitch Show quietly tucked under Options/Setup drawers.
- **It's Day's Line Anyway! + Soulful Acoustic Piano Studio**: late-night living-room improv comedy stage (`whoselineOpen`) hosted by **DayCarey** (animated caricature desk & *"points don't matter — just like Twitch channel points"* quips) featuring 1-line How-to-Play guides on every game, **Piano Hoedown** (authentic Laura Hall country boom-chick arrangement w/ 1-bar intro pickup, 4-line AABB visual teleprompter, 2-bar turnaround vamp between singers, belted *"Repeat Last Line!"* Finale tag, live 8-beat LEDs, collapsible Piano & Key drawer, and playable 25-key touch deck on phones), **Scenes From a Hat** (live multi-submission `#party=` phone Audience Suggestions queue + `+1,000 Laughs`), **Weird Newscasters** (Breaking News headline prompter, segment cues, role-specific quirks & per-card secret peek), **Questions Only** (on-stage pair, next-in-line tag-outs & buzzer strikes), **Party Quirks** (secret-by-default guest quirks, per-guest Peek, Doorbell enter & Guessed tracker), shared collapsible **Studio Comedy Soundboard (`FX`)**, inline Cast rename/add/remove, and 3 piano play styles (**`I'm Bad at Piano` Auto-Play**, **`One-Finger Hero`** w/ full-width Smash pad + `I`/`IV`/`V7` Chord Stomps, and **`Real Piano` Chord Guide**); backed by `midi-engine.js` soundboard peaking/shelf EQ, string-stiffness inharmonicity, stereo key panning, register-scaled sustain, genuine Space-hold sustain buffering, warm 1.25s hall reverb, Piano Studio live OLED chord detector (`vpDetectChord`), aligned black/white falling-note lanes + impact glow, `3-Oct Cozy` mobile auto-default, translucent `#vizhole` wallpaper glass window, minimal auto-hiding 5-button mobile MilkDrop HUD pill (`#fs_hud`), and clean wide `#menu` menus.
- **Classic skin files** (`.wsz`): load one of your own and the player wears it, or run the built-in Showcase Ride which synthesizes procedural Chrome and Hackers (octagonal `region.txt`) `.wsz` skins in browser memory with one-click [Winamp Skin Museum](https://skins.webamp.org/) drop-in support.
- **Classic view**: only the player, equalizer and playlist, stacked the classic way.
- **Mini player**, a **TV idle screen**, Screen Wake Lock keep-alive (`Stay Awake`), a **sleep timer**, and a **streamer mode** that never shows the page's address.

### Visuals & Scrapbook

- **Centralized Visuals Hub (`DAYAMP VISUALS`) + Channel Surf Auto-Mix**: switch directly from the Visuals bar between **MilkDrop**, **M.U.G.E.N. Stages**, **Photos & Scrapbook**, and **3D Gibson**, toggle **Channel Surf** (`30s`, `60s`, `2m`, `5m`, or `Per Song` in `≡` / TV Mode, pausing during Arrange Mode, DayFight!, or Studio editing), and step presets, stages, or photos with `◂`/`▸` or horizontal swipe.
- **MilkDrop** in its window, full screen (with tap-to-toggle mobile `#fs_hud` controls: preset nav, fav, play/skip, Tap Beat, Room Mic, Backdrop, Sing, and Menu), or as wallpaper behind the windows. Includes WebGL2 context loss/retry recovery, mobile VRAM caps (`960px` / `dpr <= 1.5`), and an automatic **2D Reactive Mode** fallback if WebGL2 is unavailable.
- **Follow the real sound (Desktop & Mobile workarounds)**: by default visuals move to a stand-in groove (`Tap Beat` locks BPM per track via Audio & Files or Settings for silent Bluetooth headphones). Choose "Follow tab audio" on desktop, or automatically fall back on mobile to **Room Mic Preamp** (`GainNode` + `DynamicsCompressorNode`, zero feedback) or play local audio files directly into WebAudio.
- **Photos & Scrapbook Studio, Live MilkDrop Surface, DayKit & Cassette J-Card Export**: supports photos (`jpg`, `png`, `webp`, animated `gif`, `avif`, `bmp`), muted looping video clips (`mp4`, `webm`, `mov`) with **Pause Motion** & `Reduce Flashing` safety, a **Live MilkDrop** backdrop behind framed Polaroid/Pinboard/Filmstrip layouts, a 4-frame procedural Demo Scrapbook (including an offline animated `GIF89a`), **DayPrep** media converter (`WebP`/`JPEG`/`GIF`/`WebM` + safe `ffmpeg` commands), **DayKit · Song Kit** linking StepMania (`.sm`/`.ssc`), UltraStar (`.txt`), online chart URLs, visuals, and Scrapbook albums per track, and pure Canvas 2D **Export PNG Poster** (`1600×900` / `1080×1920`) plus 3-panel **Cassette J-Card** (`1600×1040`).
- **M.U.G.E.N. Stage Studio & DayFight!** (`mugen` / Menu > Visuals & TV): 2 original procedural SFF v2.010 demo stages (`Neon Rooftop 1995`, `Sunset Arcade Pier`), `.zip`/folder/mobile file import, live camera sway/pan/dim controls, Stage Layer Inspector, and **DayFight! Rhythm-Fighter**.
- **Lyrics**, synced where LRCLIB has them, with a **karaoke** mode that puts the words over the backdrop.

### Finding music

- **Chrono Tuner**: drag the needle to a year and it plays music from that year, and keeps going.
- **Noise Atlas**: a map of genres. Click one to hear it; SCAN hops from genre to genre. It also shows where the current artist sits on the map.

### The step game

- **Step stream** (menu > Windows): four lanes of arrows in time with the music. Watch it, or press PLAY and hit them with D F J K, a controller or a dance pad.
- **No chart needed**: with FOLLOW on, DayAmp listens to the song, finds its tempo and predicts the arrows. Levels 1 to 20; 15 and up are for very strong players.
- **Pattern styles**: the arrows come in the habits rhythm-game players know: stream, rolls and trills, jumpstream, handstream, jacks, chordjack and more.
- **Judged like Etterna**: the same timing windows (judges 4 to 8), Wife3 score, grades, **9 arrow skins** (including diamond, chevron, and CRT phosphor), E/L + SD timing telemetry, MFC/PFC/FC clear badges, and saved personal bests (`ra_stpbest`). Upscroll or downscroll, a constant scroll speed, and a timing offset that sets itself from your hits.
- **Your own simfiles**: pin a `.sm` or `.ssc` file to the song that is playing and its chart is used in place of the predicted arrows. The menu also links to sites where charts for the current song may be found.
- **Two players** side by side, each with their own keys or controller, name, score and difficulty.
- **Pad play**: a switch that never gives more than two arrows at once, for feet.
- **Stage**: the lanes stand alone over the full-window backdrop.

### Around the house

- **Phone layout**: on a narrow screen the windows stack in one column.
- **No held keys**: tap `Alt` and every window shows a letter; press it, then the letter of a button. `?` lists the direct shortcuts.

## Bring your own files

Nothing of anyone else's ships with DayAmp. These are all picked in the browser, kept in that browser only, read as plain data and never uploaded:

| What | Files |
|---|---|
| Classic skins | `.wsz` |
| Simfiles | `.sm`, `.ssc` |
| Sing lyrics | `.txt` (UltraStar) |
| MUGEN stages | `.zip`, stage folder, or `.def`/`.sff`/`.air` files (plus 2 built-in procedural SFF v2.010 demo stages) |
| Photos & clips | jpg, png, webp, gif, avif, bmp, mp4, webm, mov |
| Song Kit | `.json` (per-track DayKit bundles) |

Two more come from the server's command line:

- `python serve.py --presets DIR` adds a folder of MilkDrop presets converted to butterchurn JSON (one sub-folder per category). A preset is code, so each is checked against the converter's grammar before it runs and refused when it does not match.
- `python serve.py --genres FILE` loads a genre map of your own: `{"credit": "...", "genres": [[name, x, y, size, "#rrggbb"], ...]}` with x and y from 0 to 100.

A simfile that carries a `#DAYAMPMSD` tag shows its Etterna difficulty and skillsets.

## Other devices (Tailscale) & Party Guest Hosting

The server only ever binds 127.0.0.1. To use DayAmp from a phone or another PC on your tailnet, put `tailscale serve` in front of it and tell the server which hostname to accept:

```
python serve.py --no-open --allow-host yourbox.your-tailnet.ts.net
tailscale serve --bg --https=8443 http://127.0.0.1:8600
```

For guests joining `#party=<code>` or `#mic=<code>` over a tunnel or Funnel, enable the isolated second-port guest server and 4-digit PIN gate so guests never reach the desktop UI or private lookup routes:

```
python serve.py --no-open --guest-port 8601 --require-pin 2600 --allow-host yourbox.your-tailnet.ts.net
```

Open `https://yourbox.your-tailnet.ts.net:8443/` and register that exact address as a second Redirect URI in your Spotify app. Each browser signs in on its own.

## Modular Release Builder (`tools/build_release.py`)

Pick and choose modules or generate a sleek bare-bones Winamp-style player (player + EQ + playlist + themes + local files only) as a standalone folder or `.zip`/`.tar.gz`:

```
python3 tools/build_release.py --list
python3 tools/build_release.py --profile bare-bones --out ./dayamp-lite --zip ./dayamp-lite.zip
python3 tools/build_release.py --profile bare-bones --enable midi,weird --out ./dayamp-lab
python3 tools/build_release.py --interactive
```

## Privacy

- Your Spotify login stays in this browser's local storage and is sent only to Spotify (PKCE, no client secret).
- The song title and artist go to lrclib.net while the Lyrics window is open (local audio filenames are never sent).
- Spotify no longer names genres for artists, so the atlas looks an artist up on MusicBrainz by name, and on Wikidata by Spotify id when MusicBrainz is busy or lists nothing. Once per artist; one menu switch turns both off.
- The MilkDrop engine (`vendor/butterchurn.min.js`) and 4 preset packs load locally from `vendor/` first (with hash-checked unpkg only as fallback); retro fonts (`VT323`, `Silkscreen`) load from Google Fonts.
- Optional party discovery in **DayCut!** queries public iTunes Search, TVMaze, CheapShark, Wikipedia, and Steam CDN endpoints when you search or roll new heats.
- Nothing else leaves the page; your local files, skins, simfiles, stages, and photos stay strictly in your browser.

## Credits

DayAmp stands on a mountain of other people's work, archives, and rabbit holes.

### Audio, Visuals & Rhythm Formats
- **[MilkDrop](https://www.geisswerks.com/milkdrop/)** by Ryan Geiss, the visualizer all of this descends from, and **[butterchurn](https://github.com/jberg/butterchurn)** by Jordan Berg, the WebGL2 version DayAmp runs, with its presets (MIT). `vendor/butterchurn.min.js` is 2.6.7 with one GLSL scoping fix, described in `vendor/butterchurn-2.6.7.stepgen.patch.md`.
- **[projectM Cream of the Crop](https://github.com/projectM-visualizer/presets-cream-of-the-crop)** curators and **[ansorre](https://github.com/ansorre/tens-of-thousands-milkdrop-presets-for-butterchurn)** for curating and converting classic MilkDrop preset archives to Butterchurn JSON (`tools/fetch_cotc_presets.py`).
- **Winamp** by Nullsoft, whose look and skin format this is a homage to. No original skin art is used.
- **[Webamp](https://webamp.org/)** and the **[Winamp Skin Museum](https://skins.webamp.org/)** by Jordan Eldredge, which keep classic `.wsz` skins alive.
- **[Every Noise at Once](https://everynoise.com)** by Glenn McDonald. The Noise Atlas is a tribute to it, and plays his "The Sound of ..." playlists.
- **[Etterna](https://etternaonline.com/)** and its contributors: the timing windows, Wife3 score, grades, MSD difficulty scale, and pattern names all follow Etterna.
- **[StepMania](https://www.stepmania.com/)**, whose `.sm`/`.ssc` simfile format the step window reads.
- **M.U.G.E.N** by Elecbyte, whose `.def`/`.sff`/`.air` stage format the backdrop reads via our data-only reader (`vendor/stepgen-mugen.js`, MIT) and MilkDrop preset validator (`src/js/milk-guard.js`).
- **[UltraStar](https://usdx.eu/format/)**, whose `.txt` chart format Sing reads, and **[UltraStar Play](https://github.com/UltraStar-Deluxe/Play)** (MIT), whose per-beat judging Sing follows.
- **[dywapitchtrack](https://schmittmachine.com/dywapitchtrack/)** by Antoine Schmitt (MIT): Sing's wavelet pitch reader is a port of it, with its license text in `src/js/sing-pitch.js`.
- **[Mutopia Project](https://www.mutopiaproject.org/)**, **OpenScore / PDMX v9** ([Zenodo](https://zenodo.org/records/15571083)), and **[tactilegalactic/public-domain-midi](https://github.com/tactilegalactic/public-domain-midi)** for the public-domain classical & ragtime MIDI scores in `vendor/pd-piano-pack.js` (full provenance in `vendor/pd-piano-pack.NOTICE.txt`).

### Archives, Phreak History & Weird Machines
- **[textfiles.com](http://textfiles.com/)** by **Jason Scott** — the massive, irreplaceable archive of 1980s and 1990s BBS, hacker, and phreak `.txt` zines that directly inspired DayAmp's 1992 ANSI BBS, `.TXT` library, and Bell System Phreak Archive.
- **[Evan Doorbell](https://evan-doorbell.com/)** (*Phone Trips*) and **Phil Lapsley** (*[Exploding the Phone](https://explodingthephone.com/)*) for preserving the audio, history, and engineering of the analog Bell System network, alongside the **1960 Bell System Technical Journal (BSTJ)** signaling specs and **Phone Losers of America (RBCP)** culture nods.
- **The Conet Project** for documenting shortwave numbers stations (UVB-76, Lincolnshire Poacher, Swedish Rhapsody).
- **The LangSec / Weird Machines community** (Sergey Bratus, Meredith L. Patterson, Halvar Flake), **Ange Albertini** (file-format polyglot research), **Ville-Matias Heikkilä (viznut)** (Bytebeat), **Urban Müller** (Brainfuck), and **Stephen Wolfram & Matthew Cook** (Rule 110 universality), who inspired the Weird Machines Lab.

### Databases, Maps & Fonts
- **[LRCLIB](https://lrclib.net)** for synced lyrics.
- **[MusicBrainz](https://musicbrainz.org/)** and **[Wikidata](https://www.wikidata.org/)** for artist genres.
- **U.S. Census Bureau (2024 Gazetteer)** and **Natural Earth** for public-domain city and ZCTA coordinates powering the zero-tile Area-Code Map.
- **[StepMania Online](https://stepmaniaonline.net/)**, **[Etterna Online](https://etternaonline.com/)**, **[Zenius-I-Vanisher](https://zenius-i-vanisher.com/)**, **[USDB](https://usdb.animux.de/)**, and **[UltraStar ES](https://ultrastar-es.org/)**, which the chart finder and optional userscript link to.
- **VT323** and **Silkscreen** fonts (SIL Open Font License).

DayAmp is not affiliated with or endorsed by Spotify. It uses the Spotify Web API and Web Playback SDK under Spotify's developer terms.

## Layout and checks

- No build step is needed: `index.html` loads `src/css/*.css` and 27 `src/js/*.js` modules directly through `serve.py`'s explicit static allowlist (`STATIC`), keeping `#mic=<code>` phones isolated via `src/js/sing-pitch.js` + `src/js/mic-page.js` and `#party=<code>` guests isolated via `src/js/party-page.js`.
- Run server unit tests, HTTP blackbox tests, modular release builder tests, headless Firefox Marionette E2E browser tests (`test_blackbox_browser.py`), and headless Chromium CDP E2E tests (`test_blackbox_chromium.py`, including desktop/mobile theme, modal, strict autoplay, and stripped-build checks) with Python 3 stdlib only: `python3 -m unittest discover -s tests -v`.
- Run manifest, **docs-parity**, and optional `--freshness-check` checks plus Python/HTTP/Firefox/Chromium E2E tests (`--skip-chromium` supported), combined `vm.Script` lexical checks, and Node unit/adversarial suites together via `python3 tests/run_all.py` (when `node` is installed, or with `--node-ssh`).

## License

MIT, with a vibeware request: if you liked it, a credit is appreciated, never required. See [LICENSE](LICENSE).
