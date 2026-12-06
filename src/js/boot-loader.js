"use strict";
/* DayAmp entry loader: gates startup between phone mic mode (#mic=<code>) and the
 * desktop player without throwing an uncaught error or downloading player modules
 * on phones. Classic <script async=false> preserves exact load & global lexical order.
 */
(() => {
  if ((typeof MIC_PAGE !== "undefined" && MIC_PAGE) || (typeof PARTY_PAGE !== "undefined" && PARTY_PAGE) || (typeof PHOTO_PAGE !== "undefined" && PHOTO_PAGE) || (typeof OVERLAY_PAGE !== "undefined" && OVERLAY_PAGE)) return;
  const modules = [
    "/src/js/core-state.js",
    "/src/js/spotify-api.js",
    "/src/js/audio-tags.js",
    "/src/js/midi-engine.js",
    "/src/js/local-audio.js",
    "/src/js/milk-guard.js",
    "/src/js/visuals.js",
    "/src/js/steps.js",
    "/src/js/sing.js",
    "/src/js/sing-studio.js",
    "/src/js/eq-playlist.js",
    "/src/js/phone-boxes.js",
    "/src/js/bbs-cracktro.js",
    "/src/js/bonus-eggs.js",
    "/src/js/arcade-eggs.js",
    "/src/js/twitch-show.js",
    "/src/js/party-games.js",
    "/src/js/virtual-piano.js",
    "/src/js/weird-machines.js",
    "/src/js/song-eggs.js",
    "/src/js/discovery-lyrics.js",
    "/src/js/demo-ride.js",
    "/src/js/windows-ui.js",
  ];
  for (const src of modules) {
    const s = document.createElement("script");
    s.src = src;
    s.async = false;
    s.onerror = () => console.error("DayAmp: failed to load module", src);
    document.body.appendChild(s);
  }
})();
