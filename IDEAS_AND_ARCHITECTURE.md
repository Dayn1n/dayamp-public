# DayAmp: Builder's Guide, Asset Map, Lessons Learned & Ideas

## Why I'm Releasing This (Take It & Go Wild)

DayAmp started as a weekend itch: *"what if I had a classic late-90s Winamp-style player in a single HTML file that worked with Spotify, local files, and MilkDrop?"*

Then it snowballed—hard—into a full living-room music & visuals playground with 27 themes, `.wsz` skin support, a MilkDrop preset sanitizer, M.U.G.E.N. fighting-game stage backdrops, a StepMania/Etterna rhythm game, UltraStar karaoke with phone microphones, a virtual 88-key MIDI piano, phone-phreak tone boxes, living-room party games over Discord, and a modular release builder that can strip all of that back down to a tiny classic player.

I'm focused on newer projects now and don't have the energy to keep maintaining DayAmp full-time, so I'm releasing the whole codebase under **MIT** (with a casual "vibeware" credit request—never required).

If you're trying to bring Winamp back, build a community-contributed visualizer player, wire up real-time WebGL/HLSL/AI-video worlds to audio stems, or just want to rip out one weird piece (like the `.wsz` parser, the MilkDrop shader patch, the `dywapitchtrack` vocal detector, or the zero-dependency phone controller server)—**fork it, scavenge it, rewrite it, and go wild.**

---

## Plain-English Architecture & File Map

DayAmp has **no bundler, no React/Webpack/Vite build step, and zero third-party runtime dependencies**. One Python 3 standard-library server (`serve.py`) serves static files from an explicit allowlist (`STATIC`), and `index.html` loads 3 stylesheets plus 27 plain vanilla JS modules in a fixed order (`src/js/boot-loader.js`).

### Want just the Winamp player + visualizers?
You don't have to carry the party games or Easter eggs if you only want a clean music + visualizer deck. Run the built-in modular pruner:

```bash
# Minimal player + EQ + playlist + themes + .wsz skins + local files
python3 tools/build_release.py --profile bare-bones --out ./dayamp-lite

# Classic Winamp + MilkDrop/MUGEN visualizers + Album Art/Lyrics/Tuner/Atlas
python3 tools/build_release.py --profile classic --out ./dayamp-classic

# See every selectable module and profile
python3 tools/build_release.py --list
```

It strips unused HTML windows, JS files, vendor assets, and `serve.py` routes automatically, and generates `module-shims.js` so the pruned build boots cleanly with zero `ReferenceError`s.

### How the Pieces Tie Together (Spotify / Audio as a Programmable Jukebox)

One of the best tricks in DayAmp is **not treating the Spotify Web API (or local audio) like a normal playlist app**. Once you wrap playback, track lookup, and spoiler masking behind a tiny shared control layer (`ctl.playCtx`, `eggSongs`, `eggPlay`, `eggBackArm`, `isSpoilerMasked`), you can skin the exact same music engine to look and feel like completely different worlds:

- **Retro Telephone Network (`phone-boxes.js` + `song-eggs.js`)**: Punching `2600 Hz` + `KP <area-code> ST` on the Blue Box or dialing a famous number on the Beige Box synthesizes real Bell System MF/DTMF tones in WebAudio, looks up the matching city/zip/song via Spotify (cached locally so you don't hammer rate limits), lights up the North American Area-Code Map, and lets you queue a cross-country `DIAL ROUTE` road trip. When an Easter-egg track finishes, `eggBackArm` automatically returns you to whatever song and timestamp you were listening to before.
- **Guessing & Elimination Games (`party-games.js`)**: **Dayless** masks the player's title/artist (`isSpoilerMasked()`) and uses the playback seek/pause API (or 30s iTunes previews / local files) to play `0.5s → 12s` mystery clips while friends buzz in from their phones over `#party=`. **DayCut!** feeds your real Spotify playlists, Liked Songs, local crates, or TV/movie/game themes into a rapid elimination bracket with 1-click auditioning and a persistent Hall of Champions vault.
- **Tactile Radio & Genre Map (`discovery-lyrics.js`)**: The **Chrono Tuner** turns year-filtered Spotify search into a physical shortwave/FM needle complete with WebAudio tuning hiss; the **Noise Atlas** pairs Spotify playback with MusicBrainz/Wikidata genre coordinates so clicking any genre on a 2D map starts playing it immediately.
- **Shared Reactive Bus (`visuals.js`, `steps.js`, `sing.js`)**: A single active-track + audio-energy + BPM state drives MilkDrop presets, M.U.G.E.N. fighting stages, Scrapbook **DayKit** song bundles, StepMania arrow prediction, and UltraStar karaoke all at once—so switching tracks or hitting a theme/Easter egg ripples across every open window automatically.

### Where everything lives

| Area | Files | What it actually does |
|---|---|---|
| **HTTP Server & Phone Rooms** | `serve.py`, `oauth-callback.html` | Loopback-only (`127.0.0.1`) Python 3 stdlib server. Explicit `STATIC` allowlist, optional `--presets DIR` and `--genres FILE`, SSE/POST rooms for `#mic=` and `#party=` phones, and an isolated `--guest-port` + `--require-pin` listener (`GUEST_STATIC`) so guests never reach desktop controls. |
| **Core Shell, Themes & Skins** | `index.html`, `src/css/*.css`, `src/js/boot-loader.js`, `src/js/core-state.js`, `src/js/windows-ui.js`, `src/js/eq-playlist.js` | Draggable/snapping windows, 5 flush workspace layouts, 27 CSS-token themes (dark + Daycast light parity), `.wsz` classic Winamp skin loader (and procedural in-memory `.wsz` generator), 10-band EQ, localStorage state, mobile `#phonebar`, and `J` Jump-to-Anything. |
| **Audio Engines** | `src/js/local-audio.js`, `src/js/spotify-api.js`, `src/js/audio-tags.js`, `src/js/midi-engine.js`, `src/js/virtual-piano.js` | Local MP3/FLAC/OGG/WAV/MID playback wired straight into WebAudio, pure browser Spotify PKCE OAuth (no backend secret), binary ID3/FLAC/Vorbis tag parser, WebAudio SoundFont-free MIDI synthesizer + acoustic piano DSP, Audio-to-MIDI (AMT), and an 88-key falling-note piano studio. |
| **Visuals Hub & Safety** | `src/js/visuals.js`, `src/js/milk-guard.js`, `vendor/butterchurn.min.js`, `vendor/butterchurnPresets*.min.js`, `vendor/stepgen-mugen.js` | Unified `DAYAMP VISUALS` switcher across **MilkDrop** (Butterchurn WebGL2 + 2D reactive fallback), **M.U.G.E.N. Stages** (data-only `.def`/`.air`/`.sff` v1 & v2.010 reader + 2 procedural demo stages), **Photos & Scrapbook Studio** (photos/GIFs/loops over Live MilkDrop + PNG Poster & Cassette J-Card export), **3D Gibson** canvas, Channel Surf auto-mix, and the static MilkDrop preset grammar validator (`milk-guard.js`). |
| **Music Discovery & Lyrics** | `src/js/discovery-lyrics.js` | **Chrono Tuner** (analog year dial), **Noise Atlas** (genre map tribute to Every Noise at Once with MusicBrainz/Wikidata lookups), and synced karaoke lyrics via LRCLIB. |
| **Rhythm & Karaoke** | `src/js/steps.js`, `src/js/sing.js`, `src/js/sing-pitch.js`, `src/js/sing-studio.js`, `src/js/mic-page.js` | 4-panel StepMania/Etterna rhythm game (real-time beat-predicted arrows or user `.sm`/`.ssc` simfiles, Wife3/MSD judging), **DayAmp Sing** (forgiving Stage mode + Purist UltraStar `.txt` mode, `dywapitchtrack` wavelet pitch tracking, `#mic=` phone microphones, Quick Chart Builder, and DayBand Co-op split screen). |
| **Party Games & Overlays** | `src/js/party-games.js`, `src/js/party-page.js`, `src/js/twitch-show.js` | **DayCut!** (Save-One-Track music/TV/movie/game elimination + Hall of Champions Vault), **Dayless** (heardle/buzz-in), **DayTrivia**, **Daypardy!** (multi-board quiz + Couch Mode), **It's Day's Line Anyway!** (improv comedy + live country Piano Hoedown), Discord Voice & Spotlight overlay (`/#overlay=discord`), and optional Twitch IRC/EventSub hooks. |
| **Retro Phreak, Arcade & Weird Machines** | `src/js/phone-boxes.js`, `src/js/song-eggs.js`, `src/js/bbs-cracktro.js`, `src/js/bonus-eggs.js`, `src/js/arcade-eggs.js`, `src/js/weird-machines.js`, `src/js/demo-ride.js` | Blue/Red/Beige/Silver/Green/Black tone boxes, North American area-code road trip map, 1992 ANSI BBS, cracktro keygen, shortwave numbers station, TR-808/TB-303/VL-100 grooveboxes, Breakout/Simon/Snake, Weird Machines Lab (real polyglot files, zero-eval audio quine, Brainfuck VM, ROP synth, Rule 110 CA), and the 12-act Showcase Ride. |
| **CLI Utilities & Tests** | `tools/*.py`, `tools/oops-i-charted.user.js`, `tests/*` | Modular release builder (`build_release.py`), Cream of the Crop preset fetcher (`fetch_cotc_presets.py`), Discord tunnel helper (`discord_party.py`), Asterisk SIP/ARI bridge (`asterisk_bridge.py`), PD MIDI & Daypardy pack builders, public hygiene checker (`check_public_hygiene.py`), and zero-dep Python + Node VM + Firefox/Chromium E2E tests (`tests/run_all.py`). |

---

## Plugging In Your Own Visualizers (Community / Distributed Winamp Angle)

If you're looking at DayAmp because you want a **hackable Winamp shell where people can drop in or share custom visualizers** (MilkDrop shaders, custom GLSL/WGSL worlds, stem-reactive canvases, or future real-time video models), the plumbing is already wired in three places:

1. **Drop-in MilkDrop presets (zero code changes):**
   Put converted Butterchurn `.json` presets into category subfolders and launch `python3 serve.py --presets ./my-presets`. Every preset is checked by `src/js/milk-guard.js` against a strict expression/shader allowlist before Butterchurn touches it, so untrusted community presets can't smuggle arbitrary JS.
2. **Authoring & generating your own MilkDrop presets (`mkCustomMilkPreset` + `DAYAMP_CUSTOM_PRESETS`):**
   Look at `mkCustomMilkPreset(...)` and `DAYAMP_CUSTOM_PRESETS` at the top of `src/js/visuals.js` (lines 9–71). Instead of hand-editing legacy Winamp `.milk` INI files and running a separate transpiler, we built a tiny JS preset factory that outputs Butterchurn's JSON schema directly:
   - **`baseVals`**: Sensible MilkDrop defaults (`decay`, `gammaadj`, `zoom`, `rot`, `echo_alpha`, wave smoothing/thickness) so a new preset starts glowing immediately instead of rendering black.
   - **`frameEqs`**: Short per-frame JS expressions driving rotation, zoom pulse, and color cycling off Butterchurn's audio variables (`a['bass_att']`, `a['mid_att']`, `a['treb_att']`, `a['time']`).
   - **`shapes` & `waves` (up to 4 each)**: Instanced polygons (`num_inst`, `sides`, orbiting via `a['instance']`) and oscilloscope/spectrum waves (`spectrum: 1`) whose radius/angle react to bass and treble.
   - **GLSL `warp` & `comp` shaders**: Short `shader_body { ... }` blocks—`warp` feeds `texture2D(sampler_main, uv2).rgb * 0.96` back into itself for trails/ripples, and `comp` paints the final palette, aurora bands, or radial aura (`exp(-length(uv - 0.5) * 4.2)`).
   - **Automatic safety gate & theme pairing**: We used this exact template (iterating visually in headless Chromium + SwiftShader) to generate **`DayAmp - Rainbow Pride Prism`**, **`DayAmp - Trans Pride Aurora`**, and **`DayAmp - Golden Glow Ki`**, auto-paired presets to themes via `THEME_PRESETS`, and validated every generated preset through `milkPresetBad(p)` (`src/js/milk-guard.js`) before merging it into the live pool. That makes it trivial to prompt an LLM or script to generate new MilkDrop presets as JSON objects, validate them automatically against `milk-guard.js`, and load them live without touching a build pipeline.
3. **Add a brand-new visualizer engine to the Visuals Hub:**
   `DAYAMP VISUALS` (`#vizsrc` in `index.html` + `bgUse()` in `src/js/visuals.js`) already switches cleanly between WebGL2 (`milk`), Canvas 2D sprite layers (`mugen`), mixed media (`photo`), and procedural 3D (`cyber`), and automatically feeds all of them audio energy/FFT data from the active audio source (`local` files, `tab` capture, `mic` room preamp, or synthetic `beat` groove). Adding a 5th tab (e.g., custom Fragment/HLSL/WGSL shader worlds, WebGPU compute particles, or a WebRTC/ComfyUI video stream) only requires registering a source ID and implementing its frame draw + cleanup hook.

---

## Where Every Asset, Library & Dataset Came From

Nothing copyrighted (commercial songs, third-party Winamp `.wsz` skins, M.U.G.E.N. stages, or simfiles) ships in this repo. Here is the exact provenance of every vendored library, dataset, API, and helper script:

| Asset / Feature | Source & Exact Location | License / Notes |
|---|---|---|
| **MilkDrop WebGL2 Engine** | [butterchurn](https://github.com/jberg/butterchurn) v2.6.7 -> `vendor/butterchurn.min.js` + `vendor/butterchurn-2.6.7.LICENSE` | MIT. Includes our documented 1-fix GLSL global-hoisting patch (`vendor/butterchurn-2.6.7.stepgen.patch.md`) that fixes ~21% of converted presets. |
| **Built-in MilkDrop Presets** | `butterchurn-presets@2.4.7` (`Base`, `Extra`, `Extra2`, `MD1`) -> `vendor/butterchurnPresets*.min.js` + `vendor/butterchurn-presets-2.4.7.LICENSE` | MIT. Offline bundles providing 176 Cream of the Crop matches out of the box. |
| **Optional 1,220-Preset Library** | `tools/fetch_cotc_presets.py` cross-references [projectM Cream of the Crop](https://github.com/projectM-visualizer/presets-cream-of-the-crop) categories against [ansorre/tens-of-thousands-milkdrop-presets-for-butterchurn](https://github.com/ansorre/tens-of-thousands-milkdrop-presets-for-butterchurn) | Fetched locally on demand into gitignored `./presets/<Category>/`. |
| **M.U.G.E.N. Stage Reader** | `vendor/stepgen-mugen.js` (original standalone data-only `.def`/`.air`/`.sff` v1 & v2.010 reader by Dayn1n) | MIT. Reads sprites/timings as pure data (`eval`-free). Ships with 2 procedural built-in demo stages; users drop their own stages locally. |
| **Public Domain Piano MIDI Pack** | `tools/build_pd_midi_pack.py` pulling from [tactilegalactic/public-domain-midi](https://github.com/tactilegalactic/public-domain-midi), [Mutopia Project](https://www.mutopiaproject.org/), and OpenScore / PDMX v9 ([Zenodo 15571083](https://zenodo.org/records/15571083)) -> `vendor/pd-piano-pack.js` + `vendor/pd-piano-pack.NOTICE.txt` | Public Domain / CC0. Full per-piece provenance and SHA hashes in `NOTICE.txt`. |
| **Vocal Pitch Detection** | [dywapitchtrack](https://schmittmachine.com/dywapitchtrack/) by Antoine Schmitt, ported to JS in `src/js/sing-pitch.js` | MIT (license header kept in `src/js/sing-pitch.js`). YIN fallback also included. |
| **BBS, Phreak & Shortwave Lore** | Inspired by **[textfiles.com](http://textfiles.com/)** (archived and built by **Jason Scott**), **[Evan Doorbell](https://evan-doorbell.com/)** (*Phone Trips*), **Phil Lapsley** (*[Exploding the Phone](https://explodingthephone.com/)*), the **1960 Bell System Technical Journal (BSTJ)** signaling specs, **The Conet Project**, and **Phone Losers of America (RBCP)** | Original 80-col `.TXT` articles written for DayAmp (`src/js/bbs-cracktro.js`, `src/js/phone-boxes.js`, `src/js/bonus-eggs.js`); no copyrighted zines or audio recordings bundled. |
| **Weird Machines Lab** | Inspired by **LangSec / Weird Machines** (Sergey Bratus, Meredith L. Patterson, Halvar Flake), **Ange Albertini** (file-format polyglots), **viznut** (Bytebeat), **Urban Müller** (Brainfuck), and **Stephen Wolfram & Matthew Cook** (Rule 110) | Clean-room browser implementations (`src/js/weird-machines.js`), zero `eval`. |
| **Daypardy! Trivia Pack** | `tools/build_daypardy_pack.py` -> `vendor/daypardy-pack.js` | Original questions written for DayAmp (MIT). |
| **Area Code & Zip Map Points** | US Census Bureau 2024 Gazetteer (Places & ZCTAs) + Natural Earth populated places, pre-rounded to 0.1° in `src/js/phone-boxes.js` | Public Domain. Zero map tiles or external map API calls. |
| **Synced Lyrics** | [LRCLIB](https://lrclib.net) API (`src/js/discovery-lyrics.js`) | Free public API; only track title/artist are queried when Lyrics is open. |
| **Genre Atlas & Artist Genres** | Tribute to Glenn McDonald's [Every Noise at Once](https://everynoise.com), paired with [MusicBrainz](https://musicbrainz.org/) and [Wikidata](https://www.wikidata.org/) | Lookup is once per artist and can be toggled off in one click. Custom maps supported via `serve.py --genres FILE`. |
| **Classic `.wsz` Skins** | User-supplied locally, or linked to Jordan Eldredge's [Winamp Skin Museum](https://skins.webamp.org/) (plus in-memory procedural `.wsz` skins in `demo-ride.js`) | No original Nullsoft skin art ships with DayAmp. |
| **DayCut! Discovery Previews** | iTunes Search API (30s `.m4a` previews), Steam Store CDN box art, TVMaze, CheapShark, and Wikipedia REST summaries (`src/js/party-games.js` + `serve.py` image/API helpers) | Hotlinked public endpoints; zero media binaries bundled in git. |
| **Community Chart Finders** | Links + optional userscript `tools/oops-i-charted.user.js` for [StepMania Online](https://stepmaniaonline.net/), [Etterna Online](https://etternaonline.com/), [Zenius-I-Vanisher](https://zenius-i-vanisher.com/), and UltraStar DBs | Charts stay strictly on the user's machine; never uploaded. |
| **Retro Fonts** | `VT323` and `Silkscreen` | SIL Open Font License. |

---

## In-Depth Lessons Learned From Building This

If you're building your own retro player, visualizer shell, or browser audio app, here are the traps we hit so you don't have to:

### 1. The Butterchurn GLSL Scoping Bug (~21% of MilkDrop presets fail without this)
When we ran a 300-preset census of converted Butterchurn JSON presets, ~21% failed WebGL2 shader linking with `'rad' : undeclared identifier` (or `ang` / `hue_shader`).
- **Why:** Butterchurn 2.6.7 declared `rad`, `ang`, and `hue_shader` as locals inside `main()`, while preset warp/comp code gets spliced in at *global* scope above `main()`. Any preset with a helper function referencing `rad` blew up.
- **Fix:** Hoist the declarations (`float rad; float ang; vec3 hue_shader;`) to global scope and keep the assignments at the top of `main()`. That single patch flipped **59 out of 82** failing presets from broken to rendering with **0 regressions** (documented in `vendor/butterchurn-2.6.7.stepgen.patch.md`).

### 2. Untrusted Community Presets Are Executable Code
If you want people to share/contribute visualizers, remember that MilkDrop presets contain per-frame JS equation strings and GLSL shaders.
- **What worked:** `src/js/milk-guard.js` parses and validates every external preset against the converter's exact grammar allowlist before running it, rejecting anything outside the safe subset.
- **Safety & UX bonus:** Some classic MilkDrop presets render pure black on modern WebGL2 drivers or strobe violently. We added an output brightness/flash limiter (`Reduce Flashing`) and blank-frame auto-skipping so unattended visualizer runs don't stall on a black screen.

### 3. Browser Audio Reality vs. Theory (Spotify DRM, Bluetooth & Mobile)
- **The wall:** Spotify's Web Playback SDK outputs DRM-protected audio inside an isolated frame—you cannot connect a WebAudio `AnalyserNode` to it directly.
- **What actually works:** Give the visualizer engine a pluggable audio-input layer with graceful fallbacks:
  1. **Local audio files** -> direct WebAudio `MediaElementAudioSourceNode` -> crisp real-time FFT + 10-band EQ.
  2. **Desktop streaming** -> `getDisplayMedia({ audio: true, video: true })` tab-audio capture (drop the video track immediately, keep the audio stream).
  3. **Mobile / Speakers** -> **Room Mic Preamp** (`GainNode` + `DynamicsCompressorNode`, never routed to `ctx.destination` so zero feedback!).
  4. **Silent Bluetooth headphones / No mic** -> per-track **Tap Beat** BPM lock driving a tempo-synced synthetic energy/bass envelope so visuals still groove on-beat.

### 4. Linux / KDE Firefox Detached `<audio>` Hijack
If you create an `new Audio(...)` element in JS without attaching it to the DOM, Linux/KDE Firefox's Plasma Browser Integration can hijack media controls and throw unhandled `AbortError`s when switching tracks quickly.
- **Fix:** Always attach dynamic `<audio>` elements hidden to the document: `a.hidden = true; document.body.appendChild(a);`.

### 5. Paint Frame 0 Synchronously on Open / Tab Switch
Never wait exclusively for `requestAnimationFrame` when opening a canvas modal, switching visualizer tabs, or entering fullscreen Stage Mode. Paint frame 0 synchronously right inside the open/switch handler so transitions never flash black and automated browser screenshots are never blank. Also preserve `imageSmoothingEnabled = false` when blitting pixel-art stages/sprites.

### 6. Mobile WebGL2 VRAM Caps & Context Recovery
Phone GPUs will happily kill a WebGL2 context if you hand Butterchurn a full `3x` Retina viewport. Capping mobile render resolution (`960px` / `dpr <= 1.5`), wiring `webglcontextlost` retry recovery, and keeping a lightweight **2D Reactive Canvas fallback** meant DayAmp stays usable even on headless/SwiftShader/low-VRAM devices.

### 7. Zero-Backend Phone Multiplayer Without Exposing Your Machine
Letting friends scan a QR code on their phone to buzz in, vote, or sing into their phone mic (`#mic=` / `#party=`) is awesome—until you realize you don't want random guests touching your host controls or local lookup routes.
- **Pattern that worked:** `serve.py` strictly binds `127.0.0.1` only. When hosting over a tunnel (`cloudflared` or `tailscale funnel`), `--guest-port 8601 --require-pin` spins up a **second isolated listener** serving ONLY `GUEST_STATIC` (the minimal phone client pages) and room-scoped endpoints gated by a 4-digit PIN. Phones stream only lightweight pitch numbers or votes—zero raw audio ever hits the server.

### 8. Zero-Build Vanilla JS Scales Surprisingly Far—With Two Guardrails
Keeping 27 plain JS modules with no bundler meant instant reload (`F5`) and dead-simple debugging, *as long as* you enforce two mechanical checks:
1. **Combined `vm.Script` lexical check (`tests/run_all.py`)**: Concatenate all loaded desktop scripts in exact boot order and parse them together in Node `vm.Script`. This catches accidental top-level `const`/`let` name collisions across files in `<1s`.
2. **Manifest & Docs Parity check (`tests/run_all.py`)**: Assert every `<script>`/`<link>` in `index.html` and `boot-loader.js` matches `serve.py`'s `STATIC` allowlist with zero orphan files, and keep `tools/build_release.py` shims in sync so stripped builds boot cleanly.

---

## How a Single HTML File Snowballed (The Prompt Evolution)

People sometimes ask *"how on earth did a Winamp skin end up with a 1992 BBS, a country Piano Hoedown, a Brainfuck VM, and M.U.G.E.N. stages?"*

Honestly, it was just months of late-night *"okay, what if we also..."* prompts stacked on top of each other. Here's the real progression (scrubbed of personal bits):

1. **The innocent beginning:**
   > *"Build a classic late-90s Winamp-style player for Spotify in a single HTML file with MilkDrop visuals and a 10-band EQ."*
2. **Discovery itch:**
   > *"Add an analog radio dial ('Chrono Tuner') where dragging the needle to any year plays songs from that year—and give it real radio static you can turn down. Now add a clickable genre map inspired by Every Noise at Once."*
3. **Classic skins & mobile:**
   > *"Let me drop real `.wsz` Winamp skin files onto the page and wear them safely client-side. Also make it work on a phone screen without horizontal scrolling."*
4. **The rhythm-game detour:**
   > *"What if there's a StepMania arrow lane right beside the player that predicts arrows to whatever song is playing—no chart needed—judged like Etterna with Wife3 scoring and MSD estimates? Oh, and let me drop M.U.G.E.N. fighting-game stages behind the arrows."*
5. **The 2600 Hz rabbit hole:**
   > *"Put a secret in the search box for people who whistle 2600 Hz. Add a working Blue Box, Red Box, and Beige Box with real Bell System MF/coin tones, famous phone-number songs, an area-code road-trip map, a WOPR NORAD terminal, a 1992 ANSI BBS with textfiles, a cracktro keygen, and a 'hacktheplanet' 3D Gibson flythrough."*
6. **Karaoke & phone mics:**
   > *"Turn the lyrics window into a full karaoke game that reads UltraStar `.txt` files, tracks vocal pitch in the browser with `dywapitchtrack`, and lets friends scan a QR code so their phone acts as a second wireless microphone."*
7. **Living-room & Discord party night:**
   > *"Wait—my friends are already on Discord voice. Add a 1-click Discord voice avatar overlay, a music/TV/movie elimination bracket ('DayCut!'), a 6×5 Jeopardy board ('Daypardy!'), a 'Heardle' buzz-in game, and a 'Whose Line' improv mode with an auto-playing Laura Hall country Piano Hoedown."*
8. **Pure weird-computer curiosity:**
   > *"Can we build a 'Weird Machines Lab' inside the player that generates real working polyglot files (`.mid+.lrc`, `GIF89a+.sm+.lrc`, `WAV+.lrc`), a zero-eval self-playing audio quine, a single-stepping Brainfuck VM, a ROP gadget synth, and a Rule 110 cellular automaton sequencer?"*
9. **The realization & modularity pass:**
   > *"Okay, this single HTML file is now huge—split it cleanly into zero-build modules, add a full headless Firefox + Chromium test suite, and build `tools/build_release.py` so someone who JUST wants the bare-bones Winamp player can generate it in one command."*

---

## Ideas I Didn't Finish (Steal These!)

If you're picking up the torch or building your own next-gen Winamp/visualizer app, here are the directions I'd explore next:

- **Community / Distributed Visualizer Hub**: Take `milk-guard.js` + `serve.py --presets` and build an open, sandboxed registry where anyone can vibe-code or share WebGL2/WGSL/MilkDrop visualizers, preview them with a deterministic audio test harness, and load them in one click.
- **Stem-Driven Visual Worlds**: Pair client-side or local GPU stem separation (kick / bass / drums / vocals / synth) with a multi-channel shader uniform bus (`uKick`, `u808`, `uVox`, `uHat`) driving layered masks, GLSL/HLSL/WGSL worlds, or future real-time lightweight video diffusion models.
- **DJ Mix Companion & Live OBS Stage**: Auto-identify tracks as a DJ mixes them in, let listeners favorite tracks into a buy list, and expose bitrate-safe transparent OBS Browser Source overlays (building on the existing `/#overlay=discord` SSE route pattern).
- **Native Desktop Shell (Tauri / Electron / System Audio Loopback)**: Wrap `serve.py` (or static assets) with native system-audio loopback (PipeWire / WASAPI / CoreAudio) and global media keys so MilkDrop/shaders react to *any* audio playing on the OS—Spotify, Apple Music, Ableton, Rekordbox, Serato—without needing browser Tab Audio capture.
- **Shared Synced Listening Rooms**: Combine the existing `#party=` room server with a shared playback timestamp + visualizer seed so everyone on a call watches the exact same preset transitions and beats together.
