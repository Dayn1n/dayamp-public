"""DayAmp local server: serves this folder on http://127.0.0.1:8600/ and opens it.

Spotify sign-in needs a fixed http://127.0.0.1 address (a file:// page cannot log in),
so the port is fixed. Loopback only: it does not listen on the network.

    python serve.py            # serve and open the browser
    python serve.py --no-open  # serve only
    python serve.py --port 8601
    python serve.py --no-open --allow-host mybox.example.ts.net   # behind `tailscale serve`
    python serve.py --presets D:/path/to/butterchurn-presets      # your own MilkDrop library

The server always binds 127.0.0.1. To reach it from other devices put a proxy that
terminates HTTPS in front (tailscale serve) and name the proxy's hostname with
--allow-host; any other Host header is refused.

--presets names a folder of presets already converted to butterchurn JSON, one
sub-folder per category (<category>/<name>.json). They are listed at /api/presets and
read at /presets?c=<category>&n=<name>. Requests are answered from a table built at
start: nothing in a URL is ever joined to a path. Categories starting with "!" are
skipped, and so is every preset named in the folder's link-skip.json ("fails").

The lookup table (/api/lookup): Spotify limits requests per APP, shared by everyone who
uses this server, so the answer to an easter egg's song search is kept here and handed to
the next tab that asks the same thing. Memory only, gone on restart; at most LOOKUP_MAX
entries, each for LOOKUP_TTL. An entry is a key (the song's title and artist, as text)
and up to 10 tracks, each a spotify:track uri, a name and artist names: no account data.
The page still checks every track's name against what it asked for before using one, and
every write needs the X-DayAmp header and JSON, which a page on another site cannot send.

Phone mic rooms (/api/room): a phone becomes a Sing mic. The PC page makes a room and gets a
random code (128 bits) and a key of its own. A phone opens the page with #mic=<code>, works out
the pitch itself and posts only numbers: [[t, hz, conf], ...] with t on this server's clock
(the phone measures its offset with /clock). The PC reads them as server-sent events. No audio,
no text and no playback: no endpoint here can play, pause, skip or read a queue. Memory only,
nothing logged; a wrong code, a wrong key and an expired room all get the same 404.
Caps: MIC_ROOMS rooms, MIC_PHONES phones a room, MIC_BODY bytes a post, MIC_RATE posts a
second a phone, MIC_IDLE seconds without use; a room closes when its PC page leaves.
"""
import argparse
import base64
import collections
import concurrent.futures
import gzip
import hashlib
import hmac
import http.client
import http.server
import ipaddress
import json
import os
import pathlib
import random
import re
import secrets
import socket
import ssl
import threading
import time
import urllib.parse
import urllib.request
import webbrowser

ROOT = pathlib.Path(__file__).resolve().parent
HOST = "127.0.0.1"
DEFAULT_PORT = 8600
# Only these files are ever sent; everything else in the folder is a 404.
STATIC = {
    "/": ("index.html", "text/html; charset=utf-8", "no-store"),
    "/index.html": ("index.html", "text/html; charset=utf-8", "no-store"),
    "/oauth-callback.html": ("oauth-callback.html", "text/html; charset=utf-8", "no-store"),
    "/src/css/base.css": ("src/css/base.css", "text/css; charset=utf-8", "no-store"),
    "/src/css/windows.css": ("src/css/windows.css", "text/css; charset=utf-8", "no-store"),
    "/src/css/overlays.css": ("src/css/overlays.css", "text/css; charset=utf-8", "no-store"),
    "/src/js/sing-pitch.js": ("src/js/sing-pitch.js", "text/javascript; charset=utf-8", "no-store"),
    "/src/js/mic-page.js": ("src/js/mic-page.js", "text/javascript; charset=utf-8", "no-store"),
    "/src/js/party-page.js": ("src/js/party-page.js", "text/javascript; charset=utf-8", "no-store"),
    "/src/js/boot-loader.js": ("src/js/boot-loader.js", "text/javascript; charset=utf-8", "no-store"),
    "/src/js/core-state.js": ("src/js/core-state.js", "text/javascript; charset=utf-8", "no-store"),
    "/src/js/spotify-api.js": ("src/js/spotify-api.js", "text/javascript; charset=utf-8", "no-store"),
    "/src/js/audio-tags.js": ("src/js/audio-tags.js", "text/javascript; charset=utf-8", "no-store"),
    "/src/js/midi-engine.js": ("src/js/midi-engine.js", "text/javascript; charset=utf-8", "no-store"),
    "/src/js/local-audio.js": ("src/js/local-audio.js", "text/javascript; charset=utf-8", "no-store"),
    "/src/js/milk-guard.js": ("src/js/milk-guard.js", "text/javascript; charset=utf-8", "no-store"),
    "/src/js/visuals.js": ("src/js/visuals.js", "text/javascript; charset=utf-8", "no-store"),
    "/src/js/steps.js": ("src/js/steps.js", "text/javascript; charset=utf-8", "no-store"),
    "/src/js/sing.js": ("src/js/sing.js", "text/javascript; charset=utf-8", "no-store"),
    "/src/js/sing-studio.js": ("src/js/sing-studio.js", "text/javascript; charset=utf-8", "no-store"),
    "/src/js/eq-playlist.js": ("src/js/eq-playlist.js", "text/javascript; charset=utf-8", "no-store"),
    "/src/js/phone-boxes.js": ("src/js/phone-boxes.js", "text/javascript; charset=utf-8", "no-store"),
    "/src/js/bbs-cracktro.js": ("src/js/bbs-cracktro.js", "text/javascript; charset=utf-8", "no-store"),
    "/src/js/bonus-eggs.js": ("src/js/bonus-eggs.js", "text/javascript; charset=utf-8", "no-store"),
    "/src/js/arcade-eggs.js": ("src/js/arcade-eggs.js", "text/javascript; charset=utf-8", "no-store"),
    "/src/js/twitch-show.js": ("src/js/twitch-show.js", "text/javascript; charset=utf-8", "no-store"),
    "/src/js/party-games.js": ("src/js/party-games.js", "text/javascript; charset=utf-8", "no-store"),
    "/src/js/virtual-piano.js": ("src/js/virtual-piano.js", "text/javascript; charset=utf-8", "no-store"),
    "/src/js/weird-machines.js": ("src/js/weird-machines.js", "text/javascript; charset=utf-8", "no-store"),
    "/src/js/song-eggs.js": ("src/js/song-eggs.js", "text/javascript; charset=utf-8", "no-store"),
    "/src/js/discovery-lyrics.js": ("src/js/discovery-lyrics.js", "text/javascript; charset=utf-8", "no-store"),
    "/src/js/demo-ride.js": ("src/js/demo-ride.js", "text/javascript; charset=utf-8", "no-store"),
    "/src/js/windows-ui.js": ("src/js/windows-ui.js", "text/javascript; charset=utf-8", "no-store"),
    "/vendor/butterchurn.min.js": ("vendor/butterchurn.min.js", "text/javascript; charset=utf-8", "max-age=86400"),
    "/vendor/butterchurnPresets.min.js": ("vendor/butterchurnPresets.min.js", "text/javascript; charset=utf-8", "max-age=86400"),
    "/vendor/butterchurnPresetsExtra.min.js": ("vendor/butterchurnPresetsExtra.min.js", "text/javascript; charset=utf-8", "max-age=86400"),
    "/vendor/butterchurnPresetsExtra2.min.js": ("vendor/butterchurnPresetsExtra2.min.js", "text/javascript; charset=utf-8", "max-age=86400"),
    "/vendor/butterchurnPresetsMD1.min.js": ("vendor/butterchurnPresetsMD1.min.js", "text/javascript; charset=utf-8", "max-age=86400"),
    "/vendor/stepgen-mugen.js": ("vendor/stepgen-mugen.js", "text/javascript; charset=utf-8", "max-age=86400"),
    "/vendor/pd-piano-pack.js": ("vendor/pd-piano-pack.js", "text/javascript; charset=utf-8", "max-age=86400"),
    "/vendor/daypardy-pack.js": ("vendor/daypardy-pack.js", "text/javascript; charset=utf-8", "max-age=86400"),
}
GUEST_STATIC = {k: STATIC[k] for k in (
    "/", "/index.html",
    "/src/css/base.css", "/src/css/windows.css", "/src/css/overlays.css",
    "/src/js/sing-pitch.js", "/src/js/mic-page.js", "/src/js/party-page.js", "/src/js/boot-loader.js",
)}
ALLOWED_HOSTS = {"127.0.0.1", "localhost"}
VERSION_LOCK = threading.Lock()
VERSION_CACHE = {"sig": None, "hash": ""}


def _static_version():
    """Return a 16-hex SHA-256 digest across all unique STATIC assets, invalidated by (mtime_ns, size)."""
    rels = sorted({rel for rel, _, _ in STATIC.values()})
    sig = []
    for rel in rels:
        try:
            st = (ROOT / rel).stat()
            sig.append((rel, st.st_mtime_ns, st.st_size))
        except OSError:
            sig.append((rel, 0, -1))
    sig_t = tuple(sig)
    with VERSION_LOCK:
        if VERSION_CACHE["sig"] == sig_t and VERSION_CACHE["hash"]:
            return VERSION_CACHE["hash"]
    h = hashlib.sha256()
    for rel in rels:
        h.update(rel.encode("utf-8"))
        h.update(b"\0")
        try:
            h.update((ROOT / rel).read_bytes())
        except OSError:
            pass
        h.update(b"\0")
    digest = h.hexdigest()[:16]
    with VERSION_LOCK:
        VERSION_CACHE["sig"] = sig_t
        VERSION_CACHE["hash"] = digest
    return digest
PRESETS = {}          # category -> {name: Path}
PRESET_INDEX = b""    # the /api/presets body, built once
MAX_PRESET_BYTES = 2_000_000
GENRE_MAP = b""       # the /api/genres body: your own genre map, checked and rebuilt at start
MAX_GENRES = 8000

TRACK_RE = re.compile(r"^spotify:track:[A-Za-z0-9]{10,40}$")

# ---- the shared lookup table ----
LOOKUP_MAX = 3000
LOOKUP_TTL = 7*86400
LOOKUP_MAX_BODY = 8_000
LOOKUP = {}                   # key -> (time, [tracks]), oldest first
LOOKUP_LOCK = threading.Lock()


def _lookup_key(v):
    return " ".join(v.lower().split())[:200] if isinstance(v, str) and v.strip() else None


def _lookup_tracks(v):
    """Checked copies of the posted tracks, or None. Nothing is passed on as it was sent."""
    if not isinstance(v, list) or len(v) > 10:
        return None
    out = []
    for t in v:
        if not isinstance(t, dict) or not isinstance(t.get("uri"), str) or not TRACK_RE.match(t["uri"]):
            return None
        name, arts = t.get("name"), t.get("artists")
        if not isinstance(name, str) or not isinstance(arts, list) or len(arts) > 8 \
                or not all(isinstance(a, str) and len(a) <= 200 for a in arts):
            return None
        out.append({"uri": t["uri"], "name": name[:200], "artists": [a[:200] for a in arts]})
    return out


# ---- read-only media art lookup proxy (TV / Movies / Video Games) ----
MEDIA_SEARCH_MAX = 256
MEDIA_SEARCH_TTL = 86400
MEDIA_SEARCH_RATE_WINDOW = 60.0
MEDIA_SEARCH_RATE_MAX = 24
MEDIA_SEARCH_CACHE = {}       # (kind, q_norm) -> (ts, [items]), oldest first
MEDIA_SEARCH_RATE = {}        # client_ip -> deque of timestamps
MEDIA_SEARCH_LOCK = threading.Lock()
MEDIA_SEARCH_QIDS = {
    "tv": {"tvSeries", "tvMiniSeries"},
    "movie": {"movie", "tvMovie"},
    "game": {"videoGame"},
}
MEDIA_SEARCH_SUB_WORDS = {
    "tv": ("tv series", "tv mini series"),
    "movie": ("feature", "tv movie"),
    "game": ("video game",),
}
MEDIA_AMAZON_IMG_RE = re.compile(r"^https://m\.media-amazon\.com/images/[^\s\"'<>]{8,}$")
MEDIA_BLOCK_RE = re.compile(r"\b(lolita|xxx|erotica?|porn\w*|hentai|nsfw|parody)\b", re.I)

# ---- Host-only Discord Voice & Spotlight Overlay state (/api/discord/*) ----
DISCORD_LOCK = threading.Condition()
DISCORD_MAX_BODY = 16384
DISCORD_MAX_MEMBERS = 16
DISCORD_AVATAR_RE = re.compile(r"^https://cdn\.discordapp\.com/[A-Za-z0-9_./-]{8,240}$")
DISCORD_STATE = {
    "seq": 0,
    "updatedAt": 0.0,
    "channel": "Discord Voice",
    "game": "",
    "gameTitle": "",
    "topic": "",
    "spotlight": {"up": "", "role": "", "next": "", "picking": "", "buzzed": ""},
    "members": [],
}


def _discord_clean_str(val, limit=80):
    if not isinstance(val, str):
        return ""
    return re.sub(r"[\x00-\x1f\x7f]+", " ", val).strip()[:limit]


def _discord_sanitize_members(raw):
    if not isinstance(raw, list):
        return None
    out = []
    seen = set()
    for idx, item in enumerate(raw[:DISCORD_MAX_MEMBERS]):
        if not isinstance(item, dict):
            continue
        name = _discord_clean_str(item.get("name"), 32)
        if not name:
            continue
        mid = _discord_clean_str(item.get("id") or f"m_{idx}_{name.lower()}", 48) or f"m_{idx}"
        if mid in seen:
            continue
        seen.add(mid)
        av = item.get("avatar") if isinstance(item.get("avatar"), str) else ""
        if av and not DISCORD_AVATAR_RE.match(av):
            av = ""
        out.append({
            "id": mid,
            "name": name,
            "avatar": av,
            "speaking": bool(item.get("speaking")),
            "muted": bool(item.get("muted")),
            "deafened": bool(item.get("deafened")),
            "source": _discord_clean_str(item.get("source") or "local", 16) or "local",
        })
    return out


def _discord_update(patch):
    if not isinstance(patch, dict):
        return None
    with DISCORD_LOCK:
        if "channel" in patch and isinstance(patch["channel"], str):
            DISCORD_STATE["channel"] = _discord_clean_str(patch["channel"], 48) or "Discord Voice"
        if "game" in patch and isinstance(patch["game"], str):
            DISCORD_STATE["game"] = _discord_clean_str(patch["game"], 32)
        if "gameTitle" in patch and isinstance(patch["gameTitle"], str):
            DISCORD_STATE["gameTitle"] = _discord_clean_str(patch["gameTitle"], 64)
        if "topic" in patch and isinstance(patch["topic"], str):
            DISCORD_STATE["topic"] = _discord_clean_str(patch["topic"], 140)
        if "spotlight" in patch and isinstance(patch["spotlight"], dict):
            sp = patch["spotlight"]
            cur = DISCORD_STATE["spotlight"]
            for k in ("up", "role", "next", "picking", "buzzed"):
                if k in sp and isinstance(sp[k], str):
                    cur[k] = _discord_clean_str(sp[k], 48)
        if "members" in patch:
            clean = _discord_sanitize_members(patch["members"])
            if clean is None:
                return None
            DISCORD_STATE["members"] = clean
        DISCORD_STATE["seq"] += 1
        DISCORD_STATE["updatedAt"] = round(time.time() * 1000, 1)
        snap = json.loads(json.dumps(DISCORD_STATE))
        DISCORD_LOCK.notify_all()
        return snap


class _IPv4HTTPSConnection(http.client.HTTPSConnection):
    """Direct HTTPS connection preferring IPv4 to avoid stalled IPv6 routes."""

    def connect(self):
        addrs = socket.getaddrinfo(self.host, self.port, socket.AF_INET, socket.SOCK_STREAM)
        if not addrs:
            return super().connect()
        last_err = None
        for af, st, pr, _, sa in addrs:
            s = socket.socket(af, st, pr)
            s.settimeout(self.timeout)
            try:
                s.connect(sa)
                self.sock = self._context.wrap_socket(s, server_hostname=self.host)
                return
            except OSError as e:
                last_err = e
                s.close()
        if last_err:
            raise last_err
        return super().connect()


def _https_get_json(
    host,
    path,
    user_agent="DayAmpPartyApp/1.0 (https://github.com/dayamp/dayamp)",
    timeout=5.0,
    max_bytes=524288,
):
    """Fetch JSON over HTTPS using IPv4-first TLS when no proxy is configured."""
    headers = {"User-Agent": user_agent, "Accept": "application/json"}
    if not (os.environ.get("https_proxy") or os.environ.get("HTTPS_PROXY")):
        conn = _IPv4HTTPSConnection(
            host, 443, timeout=timeout, context=ssl.create_default_context()
        )
        try:
            conn.request("GET", path, headers=headers)
            resp = conn.getresponse()
            if resp.status != 200:
                raise RuntimeError(f"upstream status {resp.status}")
            raw = resp.read(max_bytes)
            if "gzip" in str(resp.getheader("Content-Encoding") or "").lower():
                raw = gzip.decompress(raw)
            return json.loads(raw.decode("utf-8", "replace"))
        finally:
            conn.close()
    url = f"https://{host}{path}"
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        raw = resp.read(max_bytes)
        if "gzip" in str(resp.headers.get("Content-Encoding") or "").lower():
            raw = gzip.decompress(raw)
        return json.loads(raw.decode("utf-8", "replace"))


def _media_search_fetch_upstream(q_norm):
    """Fetch suggestion JSON from the fixed IMDb suggestion host (no arbitrary URLs)."""
    path = f"/suggestion/x/{urllib.parse.quote(q_norm)}.json"
    return _https_get_json(
        "v3.sg.media-imdb.com",
        path,
        user_agent="Mozilla/5.0 DayAmp/1.0",
        timeout=4.5,
        max_bytes=262144,
    )


MEDIA_POOL_MAX = 128
MEDIA_TITLE_MAX = 1024
MEDIA_DISCOVER_RATE_MAX = 36
MEDIA_POOL_CACHE = {}         # (kind, mode, val_norm) -> (ts, [cands])
MEDIA_TITLE_CACHE = {}        # (kind, title_norm, year_hint) -> (ts, item_or_none)
MEDIA_DISCOVER_RATE = {}      # client_ip -> deque of timestamps
MEDIA_AUX_FEED_CACHE = {}     # feed_key -> (ts, [items])
MEDIA_TRUSTED_ART_RE = re.compile(
    r"^https://(?:m\.media-amazon\.com|static\.tvmaze\.com|"
    r"(?:shared\.fastly|cdn\.cloudflare)\.steamstatic\.com|"
    r"upload\.wikimedia\.org)/[^\s\"'<>]{8,}$"
)
MEDIA_DISCOVER_GENRE_LISTS = {
    "movie": {
        "horror": "List_of_highest-grossing_horror_films",
        "comedy": "List_of_highest-grossing_comedy_films",
        "scifi": "List_of_highest-grossing_science_fiction_films",
        "sci-fi": "List_of_highest-grossing_science_fiction_films",
        "animation": "List_of_highest-grossing_animated_films",
        "animated": "List_of_highest-grossing_animated_films",
        "action": "List_of_highest-grossing_superhero_films",
        "superhero": "List_of_highest-grossing_superhero_films",
        "top": "List_of_highest-grossing_films",
        "blockbusters": "List_of_highest-grossing_films",
    },
    "tv": {
        "drama": "Drama",
        "comedy": "Comedy",
        "crime": "Crime",
        "scifi": "Science-Fiction",
        "sci-fi": "Science-Fiction",
        "horror": "Horror",
        "action": "Action",
        "animation": "Anime",
        "thriller": "Thriller",
        "mystery": "Mystery",
        "fantasy": "Fantasy",
        "top": "",
    },
}
MEDIA_WIKI_NOISE_RE = re.compile(
    r"\((?:magazine|newspaper|website|publisher|journal|book|album)\)$|"
    r"^(?:edge|famitsu|gamespot|ign|gamepro|pc gamer|eurogamer|metacritic|"
    r"game informer|polygon|kotaku|destructoid|nintendo power|"
    r"electronic gaming monthly|computer gaming world|variety|"
    r"the hollywood reporter|box office mojo|imdb|rotten tomatoes)$",
    re.I,
)


def _norm_media_key(s):
    """Canonical key for media title deduplication and exclusion matching."""
    txt = " ".join(re.sub(r"[^a-z0-9]+", " ", str(s or "").lower().replace("'", "")).split())
    for art in ("the ", "a ", "an "):
        if txt.startswith(art) and len(txt) > len(art) + 2:
            txt = txt[len(art):]
            break
    return txt


def _imdb_normalize_art(raw_img):
    """Validate and resize IMDb m.media-amazon.com poster URLs to UX500."""
    raw = str(raw_img or "").strip()
    if not MEDIA_AMAZON_IMG_RE.match(raw):
        return ""
    safe = re.sub(r"\._V1_[^.]*\.(\w+)$", r"._V1_UX500_.\1", raw)
    if safe == raw and raw.endswith("._V1_.jpg"):
        safe = raw[:-5] + "_UX500_.jpg"
    return safe


def _imdb_match_row(kind, row, require_title=None, year_hint=None):
    """Return prioritized normalized item if an IMDb suggestion row fits kind."""
    if not isinstance(row, dict):
        return None
    want_qids = MEDIA_SEARCH_QIDS[kind]
    want_subs = MEDIA_SEARCH_SUB_WORDS[kind]
    qid = str(row.get("qid") or "").strip()
    sub_txt = str(row.get("q") or "").strip()
    if qid not in want_qids and not any(w in sub_txt.lower() for w in want_subs):
        return None
    title = str(row.get("l") or "").strip()[:140]
    if not title or MEDIA_BLOCK_RE.search(title):
        return None
    if require_title:
        req_key = _norm_media_key(require_title)
        got_key = _norm_media_key(title)
        if not req_key or not got_key:
            return None
        if got_key != req_key and not (
            len(req_key) >= 4 and (got_key.startswith(req_key) or req_key.startswith(got_key))
        ):
            return None
    yr_raw = row.get("y")
    year_int = yr_raw if isinstance(yr_raw, int) and 1920 <= yr_raw <= 2035 else None
    if year_hint is not None and year_int is not None and abs(year_int - year_hint) > 2:
        return None
    rank_raw = row.get("rank")
    rank = rank_raw if isinstance(rank_raw, int) and rank_raw > 0 else None
    max_rank = 400000 if kind == "game" else (120000 if require_title else 40000)
    if rank is not None:
        if kind == "movie" and qid == "tvMovie" and rank > 15000:
            return None
        if rank > max_rank:
            return None
    safe_art = _imdb_normalize_art((row.get("i") or {}).get("imageUrl"))
    if not safe_art:
        return None
    stars = str(row.get("s") or "").strip()[:140]
    return (
        0 if qid in want_qids else 1,
        rank if rank is not None else 999999,
        {
            "title": title,
            "year": str(year_int) if year_int is not None else "",
            "qid": (qid or kind)[:32],
            "subtitle": stars or sub_txt[:140],
            "art": safe_art,
        },
    )


def _media_search_query(kind, raw_q, client_ip):
    """Validate, cache, rate-limit, and sanitize TV/Movie/Game poster results."""
    if kind not in MEDIA_SEARCH_QIDS or not isinstance(raw_q, str):
        return None, 400
    q_norm = " ".join(re.sub(r"[^A-Za-z0-9 &:'!?.,+-]", " ", raw_q.lower()).split())[:80]
    if not q_norm:
        return None, 400
    now = time.time()
    ck = (kind, q_norm)
    with MEDIA_SEARCH_LOCK:
        hit = MEDIA_SEARCH_CACHE.get(ck)
        if hit:
            if now - hit[0] <= MEDIA_SEARCH_TTL:
                del MEDIA_SEARCH_CACHE[ck]
                MEDIA_SEARCH_CACHE[ck] = hit
                return hit[1], 200
            del MEDIA_SEARCH_CACHE[ck]
        ip_key = str(client_ip or "127.0.0.1")[:64]
        dq = MEDIA_SEARCH_RATE.setdefault(ip_key, collections.deque())
        while dq and now - dq[0] > MEDIA_SEARCH_RATE_WINDOW:
            dq.popleft()
        if len(dq) >= MEDIA_SEARCH_RATE_MAX:
            return None, 429
        dq.append(now)
    try:
        data = _media_search_fetch_upstream(q_norm)
    except Exception:
        return None, 502
    if not isinstance(data, dict) or not isinstance(data.get("d"), list):
        return None, 502
    cands = []
    seen = set()
    for row in data["d"]:
        picked = _imdb_match_row(kind, row)
        if not picked:
            continue
        k = picked[2]["title"].lower()
        if k in seen:
            continue
        seen.add(k)
        cands.append(picked)
    cands.sort(key=lambda x: (x[0], x[1]))
    out = [item for _, _, item in cands[:10]]
    with MEDIA_SEARCH_LOCK:
        MEDIA_SEARCH_CACHE[ck] = (now, out)
        while len(MEDIA_SEARCH_CACHE) > MEDIA_SEARCH_MAX:
            MEDIA_SEARCH_CACHE.pop(next(iter(MEDIA_SEARCH_CACHE)))
    return out, 200


def _wiki_get_json(params):
    """Query the English Wikipedia Action API with a compliant User-Agent."""
    q = dict(params)
    q["format"] = "json"
    qs = urllib.parse.urlencode(q)
    return _https_get_json(
        "en.wikipedia.org",
        f"/w/api.php?{qs}",
        user_agent="DayAmpPartyApp/1.0 (https://github.com/dayamp/dayamp)",
        timeout=5.5,
        max_bytes=786432,
    )


def _wiki_extract_italic_links(wikitext, year_hint="", sub_hint=""):
    """Extract italic [[Title]] links from wikitext while filtering citations/magazines."""
    cleaned = re.sub(r"<ref[^>]*>.*?</ref>", " ", str(wikitext or ""), flags=re.S | re.I)
    cleaned = re.sub(r"<ref[^>]*/\s*>", " ", cleaned, flags=re.I)
    out = []
    seen = set()
    for m in re.finditer(r"''\s*\[\[([^\]|#]+?)(?:\|([^\]]+?))?\]\]\s*''", cleaned):
        page_ref = m.group(1).strip()
        label = (m.group(2) or m.group(1)).strip()
        label = re.sub(r"<[^>]+>", "", label).strip(" \t\r\n.,;:")
        if not label or len(label) < 2 or len(label) > 100 or ":" in page_ref:
            continue
        if MEDIA_WIKI_NOISE_RE.search(page_ref) or MEDIA_WIKI_NOISE_RE.search(label):
            continue
        if MEDIA_BLOCK_RE.search(label):
            continue
        key = _norm_media_key(label)
        if not key or key in seen:
            continue
        seen.add(key)
        out.append({"title": label, "year": year_hint, "subtitle": sub_hint})
    return out


def _wiki_section_titles(page_title, section_keywords, year_hint="", sub_hint="", limit=80):
    """Fetch matching sections of a Wikipedia article and return italic title candidates."""
    try:
        sec_data = _wiki_get_json({
            "action": "parse",
            "page": page_title,
            "prop": "sections",
            "redirects": "1",
        })
    except Exception:
        return []
    sections = ((sec_data or {}).get("parse") or {}).get("sections") or []
    kws = [k.lower() for k in section_keywords]
    indices = []
    for s in sections:
        line = re.sub(r"<[^>]+>", "", str(s.get("line") or "")).lower()
        if any(k in line for k in kws):
            idx = str(s.get("index") or "").strip()
            if idx and idx not in indices:
                indices.append(idx)
    if not indices and sections:
        for s in sections[:2]:
            line = str(s.get("line") or "").lower()
            if any(w in line for w in ("release", "event", "list", "film", "game", "series")):
                idx = str(s.get("index") or "").strip()
                if idx and idx not in indices:
                    indices.append(idx)
    indices = indices[:4]
    if not indices:
        return []

    def _fetch_sec(sec_idx):
        try:
            d = _wiki_get_json({
                "action": "parse",
                "page": page_title,
                "prop": "wikitext",
                "section": sec_idx,
                "redirects": "1",
            })
            return (((d or {}).get("parse") or {}).get("wikitext") or {}).get("*") or ""
        except Exception:
            return ""

    texts = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=min(4, len(indices))) as ex:
        texts = list(ex.map(_fetch_sec, indices))
    out = []
    seen = set()
    for txt in texts:
        for item in _wiki_extract_italic_links(txt, year_hint=year_hint, sub_hint=sub_hint):
            k = _norm_media_key(item["title"])
            if k not in seen:
                seen.add(k)
                out.append(item)
                if len(out) >= limit:
                    return out
    return out


def _tvmaze_popular_shows():
    """Fetch and cache popular TVMaze shows across pages 0..3 with direct poster URLs."""
    now = time.time()
    with MEDIA_SEARCH_LOCK:
        hit = MEDIA_AUX_FEED_CACHE.get("tvmaze")
        if hit and now - hit[0] <= MEDIA_SEARCH_TTL:
            return hit[1]

    def _fetch_page(pg):
        try:
            rows = _https_get_json(
                "api.tvmaze.com",
                f"/shows?page={pg}",
                timeout=6.0,
                max_bytes=1572864,
            )
            return rows if isinstance(rows, list) else []
        except Exception:
            return []

    pages = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as ex:
        pages = list(ex.map(_fetch_page, (0, 1, 2, 3)))
    items = []
    seen = set()
    for rows in pages:
        for s in rows:
            if not isinstance(s, dict):
                continue
            name = str(s.get("name") or "").strip()[:140]
            img_obj = s.get("image") or {}
            img = str(img_obj.get("medium") or img_obj.get("original") or "").strip()
            if not name or not MEDIA_TRUSTED_ART_RE.match(img) or MEDIA_BLOCK_RE.search(name):
                continue
            key = _norm_media_key(name)
            if not key or key in seen:
                continue
            seen.add(key)
            prem = str(s.get("premiered") or "").strip()
            yr = prem[:4] if len(prem) >= 4 and prem[:4].isdigit() else ""
            genres = [str(g).strip() for g in (s.get("genres") or []) if g]
            avg = (s.get("rating") or {}).get("average")
            wt = s.get("weight") or 0
            items.append({
                "title": name,
                "year": yr,
                "qid": "tvSeries",
                "subtitle": ", ".join(genres[:2]) or "TV Series",
                "art": img,
                "genres": [g.lower() for g in genres],
                "score": float(avg or 0) * 10.0 + float(wt or 0),
            })
    if items:
        with MEDIA_SEARCH_LOCK:
            MEDIA_AUX_FEED_CACHE["tvmaze"] = (now, items)
    return items


def _cheapshark_top_games():
    """Fetch and cache top Metacritic PC games with Steam capsule artwork."""
    now = time.time()
    with MEDIA_SEARCH_LOCK:
        hit = MEDIA_AUX_FEED_CACHE.get("cheapshark")
        if hit and now - hit[0] <= MEDIA_SEARCH_TTL:
            return hit[1]

    def _fetch_pg(pg):
        try:
            rows = _https_get_json(
                "www.cheapshark.com",
                f"/api/1.0/deals?storeID=1&sortBy=Metacritic&pageSize=60&pageNumber={pg}",
                timeout=6.0,
                max_bytes=524288,
            )
            return rows if isinstance(rows, list) else []
        except Exception:
            return []

    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as ex:
        pages = list(ex.map(_fetch_pg, (0, 1, 2, 3)))
    items = []
    seen = set()
    for rows in pages:
        for d in rows:
            if not isinstance(d, dict):
                continue
            appid = str(d.get("steamAppID") or "").strip()
            title = str(d.get("title") or "").strip()[:140]
            if not appid.isdigit() or not title or MEDIA_BLOCK_RE.search(title):
                continue
            key = _norm_media_key(title)
            if not key or key in seen:
                continue
            seen.add(key)
            mc = int(d.get("metacriticScore") or 0)
            if mc < 75:
                continue
            if "steamRatingCount" in d and int(d.get("steamRatingCount") or 0) < 100:
                continue
            rel = int(d.get("releaseDate") or 0)
            yr = str(time.gmtime(rel).tm_year) if rel > 31536000 else ""
            items.append({
                "title": title,
                "year": yr,
                "qid": "videoGame",
                "subtitle": f"Metacritic {mc}",
                "art": f"https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/{appid}/library_600x900.jpg",
                "fallbackArt": f"https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/{appid}/header.jpg",
                "score": float(mc),
            })
    if items:
        with MEDIA_SEARCH_LOCK:
            MEDIA_AUX_FEED_CACHE["cheapshark"] = (now, items)
    return items


def _discover_pool(kind, mode, val_norm):
    """Build or fetch candidate discovery pool for (kind, mode, val_norm)."""
    now = time.time()
    ck = (kind, mode, val_norm)
    with MEDIA_SEARCH_LOCK:
        hit = MEDIA_POOL_CACHE.get(ck)
        if hit and now - hit[0] <= MEDIA_SEARCH_TTL:
            del MEDIA_POOL_CACHE[ck]
            MEDIA_POOL_CACHE[ck] = hit
            return hit[1]

    pool = []
    if kind == "movie":
        if mode == "year":
            pool = _wiki_section_titles(
                f"{val_norm}_in_film",
                ("highest-grossing", "top-grossing", "awards", "accolades", "notable films"),
                year_hint=val_norm,
                sub_hint=f"{val_norm} Film",
            )
            if len(pool) < 10:
                pool = _wiki_section_titles(
                    f"{val_norm}_in_film", ("events", "films"), year_hint=val_norm, sub_hint=f"{val_norm} Film"
                ) or pool
        elif mode == "decade":
            d0 = int(val_norm[:4])
            yrs = [str(min(2025, d0 + off)) for off in (1, 4, 8)]
            with concurrent.futures.ThreadPoolExecutor(max_workers=3) as ex:
                chunks = list(ex.map(
                    lambda y: _wiki_section_titles(
                        f"{y}_in_film",
                        ("highest-grossing", "top-grossing", "awards"),
                        year_hint=y,
                        sub_hint=f"{val_norm} Film",
                        limit=35,
                    ),
                    yrs,
                ))
            for ch in chunks:
                pool.extend(ch)
        elif mode == "genre":
            page = MEDIA_DISCOVER_GENRE_LISTS["movie"].get(val_norm, "List_of_highest-grossing_films")
            sec_kws = ("highest-grossing films", "highest-grossing") if val_norm in ("top", "blockbusters") else ("highest-grossing", "list", "films", "2020", "2010", "2000", "1990", "franchise")
            pool = _wiki_section_titles(
                page,
                sec_kws,
                sub_hint=val_norm.title() if val_norm != "top" else "Box Office",
                limit=90,
            )
            if len(pool) < 12:
                pool = _wiki_section_titles(page, ("highest", "film", "box office"), sub_hint=val_norm.title(), limit=90)
    elif kind == "tv":
        shows = _tvmaze_popular_shows()
        if mode == "year":
            ty = int(val_norm)
            exact = [s for s in shows if s["year"] and abs(int(s["year"]) - ty) <= 1]
            exact.sort(key=lambda s: (abs(int(s["year"]) - ty), -s.get("score", 0)))
            pool.extend(exact[:42])
            if len(pool) < 28:
                dec = f"{(ty // 10) * 10}s"
                for emmy_pg in (
                    "Primetime_Emmy_Award_for_Outstanding_Drama_Series",
                    "Primetime_Emmy_Award_for_Outstanding_Comedy_Series",
                    "Primetime_Emmy_Award_for_Outstanding_Limited_or_Anthology_Series",
                ):
                    pool.extend(_wiki_section_titles(emmy_pg, (dec,), sub_hint=f"{dec} Emmy Series", limit=35))
        elif mode == "decade":
            d0 = int(val_norm[:4])
            dec_shows = [s for s in shows if s["year"] and d0 <= int(s["year"]) <= d0 + 9]
            dec_shows.sort(key=lambda s: -s.get("score", 0))
            pool.extend(dec_shows[:55])
            if len(pool) < 40:
                for emmy_pg in (
                    "Primetime_Emmy_Award_for_Outstanding_Drama_Series",
                    "Primetime_Emmy_Award_for_Outstanding_Comedy_Series",
                ):
                    pool.extend(_wiki_section_titles(emmy_pg, (val_norm,), sub_hint=f"{val_norm} Emmy Series", limit=40))
        elif mode == "genre":
            g_want = MEDIA_DISCOVER_GENRE_LISTS["tv"].get(val_norm, val_norm).lower()
            matched = [s for s in shows if not g_want or any(g_want in g for g in s.get("genres", []))]
            matched.sort(key=lambda s: -s.get("score", 0))
            pool.extend(matched[:90])
    elif kind == "game":
        if mode == "year":
            pool = _wiki_section_titles(
                f"{val_norm}_in_video_games",
                ("top-rated", "critically acclaimed", "best-selling", "major awards", "game of the year", "notable releases"),
                year_hint=val_norm,
                sub_hint=f"{val_norm} Game",
            )
            if len(pool) < 12:
                cs = _cheapshark_top_games()
                ty = int(val_norm)
                pool.extend([g for g in cs if g["year"] and abs(int(g["year"]) - ty) <= 1])
        elif mode == "decade":
            d0 = int(val_norm[:4])
            yrs = [str(min(2025, d0 + off)) for off in (1, 5, 8)]
            with concurrent.futures.ThreadPoolExecutor(max_workers=3) as ex:
                chunks = list(ex.map(
                    lambda y: _wiki_section_titles(
                        f"{y}_in_video_games",
                        ("top-rated", "critically acclaimed", "best-selling", "major awards"),
                        year_hint=y,
                        sub_hint=f"{val_norm} Game",
                        limit=35,
                    ),
                    yrs,
                ))
            for ch in chunks:
                pool.extend(ch)
        elif mode == "genre":
            if val_norm in ("top", "popular", "pc", "indie"):
                pool = list(_cheapshark_top_games())
            else:
                pool = _wiki_section_titles(
                    "List_of_video_games_considered_the_best",
                    ("action", "role-playing", "adventure", "shooter", "strategy", "horror", "platform", "199", "200", "201"),
                    sub_hint=f"{val_norm.title()} Classic",
                    limit=90,
                )
                if val_norm == "retro":
                    for ry in ("1994", "1998", "1999"):
                        pool.extend(_wiki_section_titles(
                            f"{ry}_in_video_games", ("top-rated", "critically", "best-selling"), year_hint=ry, limit=25
                        ))

    if mode == "topic":
        q_suffix = {"movie": "film", "tv": "television series", "game": "video game"}[kind]
        try:
            imdb_d = _media_search_fetch_upstream(val_norm)
        except Exception:
            imdb_d = {}
        for row in (imdb_d or {}).get("d") or []:
            picked = _imdb_match_row(kind, row)
            if picked:
                pool.append(picked[2])
        if kind == "tv":
            q_toks = [t for t in _norm_media_key(val_norm).split() if len(t) >= 2]
            for s in _tvmaze_popular_shows():
                hay = f"{s['title']} {s['subtitle']} {s['year']}".lower()
                if all(t in hay for t in q_toks):
                    pool.append(s)
        elif kind == "game":
            q_toks = [t for t in _norm_media_key(val_norm).split() if len(t) >= 2]
            for g in _cheapshark_top_games():
                if all(t in g["title"].lower() for t in q_toks):
                    pool.append(g)
        try:
            wk = _wiki_get_json({
                "action": "query",
                "list": "search",
                "srsearch": f"{val_norm} {q_suffix}",
                "srlimit": "16",
            })
            for hit_w in ((wk or {}).get("query") or {}).get("search") or []:
                raw_t = str(hit_w.get("title") or "").strip()
                clean_t = re.sub(r"\s*\([^)]+\)$", "", raw_t).strip()
                if clean_t and not clean_t.lower().startswith(("list of", "category:", "index of")):
                    pool.append({"title": clean_t, "year": "", "subtitle": val_norm.title()})
        except Exception:
            pass

    dedup = []
    seen = set()
    for c in pool:
        k = _norm_media_key(c.get("title"))
        if not k or k in seen:
            continue
        seen.add(k)
        dedup.append(c)
    if dedup:
        with MEDIA_SEARCH_LOCK:
            MEDIA_POOL_CACHE[ck] = (now, dedup)
            while len(MEDIA_POOL_CACHE) > MEDIA_POOL_MAX:
                MEDIA_POOL_CACHE.pop(next(iter(MEDIA_POOL_CACHE)))
    return dedup


def _resolve_title_item(kind, cand):
    """Resolve one candidate dict into a clean art-backed media item or None."""
    art = str(cand.get("art") or "").strip()
    if art and MEDIA_TRUSTED_ART_RE.match(art) and not MEDIA_BLOCK_RE.search(str(cand.get("title") or "")):
        item = {
            "title": str(cand["title"])[:140],
            "year": str(cand.get("year") or "")[:4],
            "qid": str(cand.get("qid") or kind)[:32],
            "subtitle": str(cand.get("subtitle") or "")[:140],
            "art": art,
        }
        if cand.get("fallbackArt") and MEDIA_TRUSTED_ART_RE.match(str(cand["fallbackArt"])):
            item["fallbackArt"] = str(cand["fallbackArt"])
        return item

    title = str(cand.get("title") or "").strip()
    if not title:
        return None
    q_norm = " ".join(re.sub(r"[^A-Za-z0-9 &:'!?.,+-]", " ", title.lower()).split())[:80]
    if not q_norm:
        return None
    yr_str = str(cand.get("year") or "").strip()
    year_hint = int(yr_str) if yr_str.isdigit() and 1920 <= int(yr_str) <= 2035 else None
    tk = (kind, q_norm, year_hint or 0)
    now = time.time()
    with MEDIA_SEARCH_LOCK:
        hit = MEDIA_TITLE_CACHE.get(tk)
        if hit and now - hit[0] <= MEDIA_SEARCH_TTL:
            return hit[1]
    try:
        data = _media_search_fetch_upstream(q_norm)
    except Exception:
        return None
    cands = []
    for row in (data or {}).get("d") or []:
        picked = _imdb_match_row(kind, row, require_title=title, year_hint=year_hint)
        if picked:
            cands.append(picked)
    cands.sort(key=lambda x: (x[0], x[1]))
    res = cands[0][2] if cands else None
    if res and not res.get("year") and yr_str:
        res = dict(res, year=yr_str)
    with MEDIA_SEARCH_LOCK:
        MEDIA_TITLE_CACHE[tk] = (now, res)
        while len(MEDIA_TITLE_CACHE) > MEDIA_TITLE_MAX:
            MEDIA_TITLE_CACHE.pop(next(iter(MEDIA_TITLE_CACHE)))
    return res


def _media_discover_query(kind, mode, raw_val, exclude_raw, seed, count, client_ip):
    """Discover dynamic fresh TV/Movie/Game boards across years, decades, genres, or topics."""
    if kind not in MEDIA_SEARCH_QIDS or mode not in ("year", "decade", "genre", "topic"):
        return None, 400
    val_norm = " ".join(re.sub(r"[^A-Za-z0-9 &:'!?.,+-]", " ", str(raw_val or "").lower()).split())[:80]
    if not val_norm:
        return None, 400
    if mode == "year":
        if not val_norm.isdigit() or not (1950 <= int(val_norm) <= 2030):
            return None, 400
    elif mode == "decade":
        m = re.match(r"^(?:19|20)?(\d0)s?$", val_norm)
        if not m:
            return None, 400
        d2 = int(m.group(1))
        d4 = 1900 + d2 if d2 >= 50 else 2000 + d2
        val_norm = f"{min(2020, max(1950, d4))}s"

    now = time.time()
    with MEDIA_SEARCH_LOCK:
        ip_key = str(client_ip or "127.0.0.1")[:64]
        dq = MEDIA_DISCOVER_RATE.setdefault(ip_key, collections.deque())
        while dq and now - dq[0] > MEDIA_SEARCH_RATE_WINDOW:
            dq.popleft()
        if len(dq) >= MEDIA_DISCOVER_RATE_MAX:
            return None, 429
        dq.append(now)

    excl_keys = set()
    for part in str(exclude_raw or "")[:3000].split("|"):
        k = _norm_media_key(part)
        if k:
            excl_keys.add(k)
            if len(excl_keys) >= 150:
                break

    pool = _discover_pool(kind, mode, val_norm)
    if not pool:
        return {"results": [], "poolSize": 0, "unseenRemaining": 0}, 200

    unseen = [c for c in pool if _norm_media_key(c.get("title")) not in excl_keys]
    seen_fallback = [c for c in pool if _norm_media_key(c.get("title")) in excl_keys]
    seed_salt = sum(ord(ch) for ch in f"{kind}:{mode}:{val_norm}")
    rng = random.Random(seed_salt ^ int(seed or 0))
    rng.shuffle(unseen)
    rng.shuffle(seen_fallback)
    ordered = unseen + seen_fallback

    n_want = max(1, min(16, int(count or 10)))
    resolved = []
    used = set()
    pos = 0
    for batch_lim in (max(n_want * 2, 18), 16):
        if len(resolved) >= n_want or pos >= len(ordered):
            break
        batch = ordered[pos:pos + batch_lim]
        pos += len(batch)
        ready_map = {}
        to_resolve = []
        for idx, cand in enumerate(batch):
            if cand.get("art"):
                ready_map[idx] = _resolve_title_item(kind, cand)
            else:
                to_resolve.append((idx, cand))
        if to_resolve:
            with concurrent.futures.ThreadPoolExecutor(max_workers=min(8, len(to_resolve))) as ex:
                for idx, item in zip((i for i, _ in to_resolve), ex.map(lambda p: _resolve_title_item(kind, p[1]), to_resolve)):
                    ready_map[idx] = item
        for idx in range(len(batch)):
            item = ready_map.get(idx)
            if not item:
                continue
            k = _norm_media_key(item.get("title"))
            if not k or k in used:
                continue
            used.add(k)
            resolved.append(item)
            if len(resolved) >= n_want:
                break

    out = resolved[:n_want]
    return {
        "results": out,
        "poolSize": len(pool),
        "unseenRemaining": max(0, len(unseen) - len([x for x in out if _norm_media_key(x["title"]) not in excl_keys])),
    }, 200


# ---- phone mic rooms ----
MIC_ROOMS = 2
MIC_PHONES = 4
PARTY_GUESTS = 12
PHOTO_GUESTS = 8
PARTY_PHASES = {"lobby", "open", "locked", "reveal"}
PARTY_CHOICES_MAX = 12
PARTY_VOTE_MODES = {"", "cut", "save", "duel"}
PHOTO_MAX_BYTES = 6 * 1024 * 1024
PHOTO_BODY_MAX = 9 * 1024 * 1024
PHOTO_ROOM_MAX_BYTES = 24 * 1024 * 1024
PHOTO_ROOM_MAX_ITEMS = 24
PHOTO_RATE_WINDOW = 60.0
PHOTO_RATE_MAX = 10
PHOTO_MIME_EXT = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/gif": ".gif",
    "image/avif": ".avif",
    "image/bmp": ".bmp",
    "video/mp4": ".mp4",
    "video/webm": ".webm",
    "video/quicktime": ".mov",
}
PIN_MAX_FAILS = 5
PIN_WINDOW = 60
REQUIRE_PIN = False
CALL_INVITE_TTL = 900
CALL_INVITE_MAX = 32
REQ_RATE_WINDOW = 60.0
REQ_RATE_MAX = 3
REQ_ROOM_MAX = 24
HYPE_MIN_GAP = 2.5
HYPE_KINDS = {"applause", "encore", "fire", "airhorn", "star"}
DTMF_RATE_MAX = 6
DTMF_DIGITS = set("0123456789*#ABCD")
MIC_BODY = 8192
MIC_RATE = 40               # posts a second, a phone
MIC_IDLE = 2*3600           # seconds
MIC_GONE = 15               # seconds the PC's event stream may be away before the room closes
MIC_EVENTS = 64             # pitch events in one post
MIC_KEEP = 4000             # events a room keeps for its PC
MIC_STREAMS = 2             # event streams open at once, a room (a PC tab and its reconnect)
MIC_LOCK = threading.Condition()
MIC = {}                    # code -> room dict
MIC_COUNT = collections.Counter()   # the only record kept: how many of each thing happened
PUBLIC_URL = ""             # --public-url: the tailnet address a phone opens
CODE_RE = re.compile(r"^[A-Za-z0-9_-]{20,40}$")
LABEL_RE = re.compile(r"[^A-Za-z0-9 ._@+-]")


def _photo_magic_mime(raw):
    """Detect allowed raster image or short clip MIME strictly from binary magic bytes."""
    if not isinstance(raw, (bytes, bytearray)) or len(raw) < 12:
        return None
    if raw[:3] == b"\xff\xd8\xff":
        return "image/jpeg"
    if raw[:8] == b"\x89PNG\r\n\x1a\n":
        return "image/png"
    if raw[:6] in (b"GIF87a", b"GIF89a"):
        return "image/gif"
    if raw[:2] == b"BM" and len(raw) >= 14:
        return "image/bmp"
    if raw[:4] == b"RIFF" and raw[8:12] == b"WEBP":
        return "image/webp"
    if raw[:4] == b"\x1a\x45\xdf\xa3" and b"webm" in raw[4:min(64, len(raw))].lower():
        return "video/webm"
    if raw[4:8] == b"ftyp":
        brands = raw[8:min(64, len(raw))].lower()
        if any(b in brands for b in (b"heic", b"heix", b"hevc", b"hevx", b"heif")):
            return None
        if raw[8:12] in (b"avif", b"avis", b"mif1", b"msf1"):
            return "image/avif"
        if b"qt  " in brands:
            return "video/quicktime"
        if any(b in brands for b in (b"isom", b"iso2", b"iso3", b"iso4", b"iso5", b"iso6", b"mp41", b"mp42", b"avc1", b"mp4v", b"m4v ", b"f4v ", b"dash", b"msnv")):
            return "video/mp4"
    return None


def _photo_safe_name(raw_name, mime):
    base = re.sub(r"[^A-Za-z0-9 ._@-]", "_", str(raw_name or "").replace("\\", "/").split("/")[-1]).strip(". ")
    stem = re.sub(r"\.[A-Za-z0-9]{1,8}$", "", base)[:44] or "phone_photo"
    return stem + PHOTO_MIME_EXT.get(mime, ".bin")


def _mic_sweep(now):
    """Drop idle rooms and rooms whose PC left (caller holds MIC_LOCK)."""
    expired = [c for c, r in MIC.items() if now - r["used"] > MIC_IDLE or
               (r["streams"] == 0 and r["gone"] and now - r["gone"] > MIC_GONE)]
    for code in expired:
        dropped = MIC.pop(code)
        dropped["closed"] = True
        if "photos" in dropped:
            dropped["photos"].clear()
            dropped["photo_bytes"] = 0
        if "requests" in dropped:
            dropped["requests"].clear()
        if "invites" in dropped:
            dropped["invites"].clear()
        MIC_COUNT["expired"] += 1
    # Only wake waiting SSE readers when a room actually closed; sweeping on active
    # 40 Hz phone pitch posts would otherwise trigger a thundering herd wakeup.
    if expired:
        MIC_LOCK.notify_all()


def _mic_room(code, now):
    """The live room for a code, or None. Same answer for a wrong code and an expired one."""
    _mic_sweep(now)
    return MIC.get(code) if isinstance(code, str) and CODE_RE.match(code) else None


def _mic_push(room, kind, data):
    room["seq"] += 1
    room["log"].append((room["seq"], kind, json.dumps(data, separators=(",", ":"))))
    MIC_LOCK.notify_all()


def _mic_events(v):
    """Checked pitch events: a list of [t, hz, conf], numbers only. None if anything is off."""
    if not isinstance(v, list) or not 1 <= len(v) <= MIC_EVENTS:
        return None
    out = []
    for e in v:
        if not isinstance(e, list) or len(e) != 3 or not all(type(x) in (int, float) for x in e):
            return None
        t, hz, conf = (float(x) for x in e)
        if not (0 <= t < 1e13) or not (hz == 0 or 50 <= hz <= 2000) or not (0 <= conf <= 1):
            return None
        out.append([round(t, 1), round(hz, 2), round(conf, 3)])
    return out


def _party_str(v, n=200):
    if not isinstance(v, str):
        return None
    return re.sub(r"[\x00-\x1f\x7f]", " ", v).strip()[:n]


def _guest_hit_ok(ph, now):
    hits = ph["hits"]
    while hits and now - hits[0] > 1:
        hits.popleft()
    if len(hits) >= MIC_RATE:
        MIC_COUNT["slowed"] += 1
        return False
    hits.append(now)
    return True


def load_genres(file):
    """A genre map of your own: {"credit": "...", "genres": [[name, x, y, size, "#rrggbb"], ...]} with x and y from
    0 to 100 (size and colour optional). Nothing from the file is passed on as it stands: every entry is checked and
    the body is written again from the checked values."""
    global GENRE_MAP
    try:
        raw = json.loads(pathlib.Path(file).read_text(encoding="utf-8"))
    except (OSError, ValueError) as e:
        raise SystemExit(f"--genres: cannot read {file}: {e}")
    out, seen = [], set()
    for e in (raw.get("genres") if isinstance(raw, dict) else None) or []:
        if len(out) >= MAX_GENRES:
            break
        if not isinstance(e, list) or len(e) < 3 or not isinstance(e[0], str):
            continue
        n = " ".join(e[0].lower().split())
        try:
            x, y = float(e[1]), float(e[2])
            size = float(e[3]) if len(e) > 3 and e[3] is not None else 100.0
        except (TypeError, ValueError):
            continue
        if not n or len(n) > 60 or n in seen or not (0 <= x <= 100 and 0 <= y <= 100) or not (0 <= size <= 1000):
            continue
        col = e[4] if len(e) > 4 and isinstance(e[4], str) and re.fullmatch(r"#[0-9a-fA-F]{6}", e[4]) else None
        seen.add(n)
        out.append([n, round(x, 2), round(y, 2), round(size), col])
    credit = raw.get("credit") if isinstance(raw, dict) else None
    credit = credit[:300] if isinstance(credit, str) else ""
    GENRE_MAP = json.dumps({"credit": credit, "genres": out}, separators=(",", ":")).encode()
    return len(out)


def load_presets(folder):
    """Build the preset table from <folder>/<category>/<name>.json."""
    global PRESET_INDEX
    PRESETS.clear()
    root = pathlib.Path(folder)
    if not root.is_dir():
        raise SystemExit(f"--presets: not a folder: {folder}")
    skip = set()
    try:
        fails = json.loads((root / "link-skip.json").read_text(encoding="utf-8")).get("fails", [])
        skip = {str(f) for f in fails}
    except (OSError, ValueError, AttributeError):
        pass
    root_real = root.resolve()
    for cat in sorted(p for p in root.iterdir() if p.is_dir() and not p.name.startswith("!")):
        try:
            if not cat.resolve(strict=True).is_relative_to(root_real):
                continue
        except OSError:
            continue
        names = {}
        for f in cat.glob("*.json"):
            if f"{cat.name}/{f.stem}" in skip:
                continue
            try:
                f_real = f.resolve(strict=True)
            except OSError:
                continue
            if not f_real.is_file() or not f_real.is_relative_to(root_real):
                continue
            names[f.stem] = f
        if names:
            PRESETS[cat.name] = names
    PRESET_INDEX = json.dumps({"v": 1, "cats": {c: sorted(n) for c, n in PRESETS.items()}},
                              ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    return sum(len(n) for n in PRESETS.values())


_GZIP_CACHE = {}
_GZIP_LOCK = threading.Lock()
_GZIP_CACHE_MAX = 96


def _is_compressible(ctype):
    c = (ctype or "").split(";", 1)[0].strip().lower()
    return c.startswith("text/") or c in ("application/javascript", "application/json", "image/svg+xml")


def _wants_gzip(accept_encoding):
    for tok in (accept_encoding or "").lower().split(","):
        parts = [p.strip() for p in tok.split(";") if p.strip()]
        if not parts or parts[0] != "gzip":
            continue
        q_zero = any(p in ("q=0", "q=0.0", "q=0.00", "q=0.000") for p in parts[1:])
        if not q_zero:
            return True
    return False


def _gzip_cached(body, cache_key=None):
    if cache_key is None:
        return gzip.compress(body, compresslevel=5)
    with _GZIP_LOCK:
        hit = _GZIP_CACHE.get(cache_key)
    if hit is not None:
        return hit
    comp = gzip.compress(body, compresslevel=5)
    with _GZIP_LOCK:
        if len(_GZIP_CACHE) >= _GZIP_CACHE_MAX:
            _GZIP_CACHE.clear()
        _GZIP_CACHE[cache_key] = comp
    return comp


def _normalize_host(raw):
    """Extract normalized lowercase hostname from a Host header or --allow-host flag."""
    if not isinstance(raw, str) or any(ord(c) < 0x20 or ord(c) == 0x7f for c in raw):
        return ""
    s = raw.strip(" \t")
    if not s or any(c.isspace() or c in "@/?#\\" for c in s):
        return ""
    if ":" in s and not s.startswith("[") and s.count(":") > 1:
        # Unbracketed IPv6 literal passed via --allow-host (e.g. ::1)
        try:
            ipaddress.IPv6Address(s)
        except ValueError:
            return ""
        s = f"[{s}]"
    if s.startswith("["):
        end = s.find("]")
        if end <= 1:
            return ""
        try:
            ipaddress.IPv6Address(s[1:end])
        except ValueError:
            return ""
        rest = s[end + 1:]
        if rest:
            if not rest.startswith(":") or not re.fullmatch(r"[0-9]{1,5}", rest[1:]):
                return ""
            if not (1 <= int(rest[1:]) <= 65535):
                return ""
    elif ":" in s:
        host_part, port_part = s.rsplit(":", 1)
        if not host_part or not re.fullmatch(r"[0-9]{1,5}", port_part):
            return ""
        if not (1 <= int(port_part) <= 65535):
            return ""
    try:
        parsed = urllib.parse.urlsplit("//" + s)
        if parsed.path or parsed.query or parsed.fragment or parsed.username is not None or parsed.password is not None:
            return ""
        port = parsed.port
        if port is not None and not (1 <= port <= 65535):
            return ""
        return (parsed.hostname or "").lower()
    except ValueError:
        return ""


class Handler(http.server.BaseHTTPRequestHandler):
    server_version = "DayAmp"
    sys_version = ""
    GUEST_ONLY = False
    REQUEST_TIMEOUT = 15

    def setup(self):
        self.request.settimeout(self.REQUEST_TIMEOUT)
        super().setup()

    def _allowed_host(self):
        # Defend against DNS-rebinding and Host-header ambiguity attacks.
        hosts = self.headers.get_all("Host") or []
        if len(hosts) != 1:
            return False
        return _normalize_host(hosts[0]) in ALLOWED_HOSTS

    def _send(self, body, ctype, cache, cache_key=None):
        can_comp = _is_compressible(ctype)
        use_gzip = can_comp and len(body) >= 1024 and _wants_gzip(self.headers.get("Accept-Encoding"))
        payload = _gzip_cached(body, cache_key=cache_key) if use_gzip else body
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        if use_gzip:
            self.send_header("Content-Encoding", "gzip")
        if can_comp:
            self.send_header("Vary", "Accept-Encoding")
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Cache-Control", cache)
        self.send_header("X-Content-Type-Options", "nosniff")
        if ctype.startswith("text/html"):
            self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "no-referrer")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(payload)

    def _json(self, obj, code=200):
        self._raw_json(json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode("utf-8"), code)

    def _raw_json(self, body, code=200):
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def _same_site_write(self):
        """CSRF barrier: require custom header + JSON Content-Type + allowlisted Origin when present."""
        if self.headers.get("X-DayAmp") != "1":
            return False
        if (self.headers.get("Content-Type") or "").split(";")[0].strip().lower() != "application/json":
            return False
        origin = self.headers.get("Origin")
        if origin:
            try:
                ohost = (urllib.parse.urlsplit(origin).hostname or "").lower()
            except ValueError:
                return False
            if ohost not in ALLOWED_HOSTS:
                return False
        return True

    def _read_json_body(self, cap):
        """Read and validate a bounded JSON object body. Returns (dict, err_code, err_msg)."""
        tes = self.headers.get_all("Transfer-Encoding") or []
        if len(tes) > 1 or any(te.strip().lower() not in ("", "identity") for te in tes):
            return None, 400, "bad body"
        cls = self.headers.get_all("Content-Length") or []
        if len(cls) > 1:
            return None, 400, "bad body"
        raw_len = cls[0] if cls else None
        if raw_len is None or not raw_len.strip():
            n = 0
        else:
            try:
                n = int(raw_len.strip())
            except ValueError:
                return None, 400, "bad body"
        if n < 0:
            return None, 400, "bad body"
        if n > cap:
            return None, 413, "too big"
        raw = self.rfile.read(n) if n else b""
        if len(raw) != n:
            return None, 400, "bad body"
        try:
            obj = json.loads(raw.decode("utf-8")) if n else {}
        except (ValueError, UnicodeDecodeError):
            return None, 400, "bad body"
        if not isinstance(obj, dict):
            return None, 400, "bad body"
        return obj, 0, ""

    def do_POST(self):
        if not self._allowed_host():
            self.send_error(403, "loopback only")
            return
        parts = [p for p in urllib.parse.urlsplit(self.path).path.split("/") if p]
        if self.GUEST_ONLY:
            if parts[:2] == ["api", "room"] and len(parts) == 4:
                return self._mic_post(parts[2:])
            return self.send_error(404)
        if parts == ["api", "lookup"]:                  # a tab shares an answer Spotify gave it
            if not self._same_site_write():
                return self._json({"error": "refused"}, 403)
            body, code, msg = self._read_json_body(LOOKUP_MAX_BODY)
            if code:
                return self._json({"error": msg}, code)
            key = _lookup_key(body.get("k"))
            tracks = _lookup_tracks(body.get("tracks"))
            if key is None or tracks is None:
                return self._json({"error": "bad body"}, 400)
            with LOOKUP_LOCK:
                LOOKUP.pop(key, None)
                LOOKUP[key] = (time.time(), tracks)
                while len(LOOKUP) > LOOKUP_MAX:
                    LOOKUP.pop(next(iter(LOOKUP)))
            return self._json({"ok": True})
        if parts[:2] == ["api", "room"]:
            return self._mic_post(parts[2:])
        if parts == ["api", "discord", "state"]:
            if not self._same_site_write():
                return self._json({"error": "refused"}, 403)
            body, code, msg = self._read_json_body(DISCORD_MAX_BODY)
            if code:
                return self._json({"error": msg}, code)
            snap = _discord_update(body)
            if snap is None:
                return self._json({"error": "bad body"}, 400)
            return self._json({"ok": True, "state": snap})
        return self.send_error(404)

    # ---- phone mic rooms ----
    def _nope(self):
        return self._json({"error": "no such room"}, 404)

    def _mic_post(self, rest):
        if not self._same_site_write():
            with MIC_LOCK:
                MIC_COUNT["refused"] += 1
            return self._json({"error": "refused"}, 403)
        now = time.time()
        if rest == []:                                    # the PC page makes a room
            if self.GUEST_ONLY:
                return self._nope()
            body, err_code, err_msg = self._read_json_body(MIC_BODY)
            if err_code:
                return self._json({"error": err_msg}, err_code)
            raw_mode = body.get("mode")
            mode = raw_mode if raw_mode in ("mic", "party", "photo") else "mic"
            want_pin = bool(body.get("pin")) or REQUIRE_PIN or mode in ("party", "photo")
            pin = f"{secrets.randbelow(10000):04d}" if want_pin else ""
            with MIC_LOCK:
                _mic_sweep(now)
                if len(MIC) >= MIC_ROOMS:
                    return self._json({"error": "too many rooms"}, 429)
                code, key = secrets.token_urlsafe(16), secrets.token_urlsafe(16)
                MIC[code] = {
                    "key": key, "mode": mode, "pin": pin, "pin_fails": collections.deque(),
                    "phones": {}, "used": now, "made": now, "seq": 0,
                    "log": collections.deque(maxlen=MIC_KEEP), "streams": 0, "gone": now, "closed": False,
                    "party": {"game": "", "round": 0, "phase": "lobby", "prompt": "", "choices": [],
                              "buzzes": [], "answers": {}, "scores": {}, "reveal": "",
                              "disabledChoices": [], "voteMode": "", "activeTurn": "", "allowRevote": False},
                    "photos": {}, "photo_bytes": 0, "photo_total": 0,
                    "requests": [], "invites": {},
                }
                MIC_COUNT["rooms"] += 1
            return self._json({"code": code, "key": key, "pin": pin, "mode": mode, "url": PUBLIC_URL, "now": now*1000})
        if len(rest) != 2:
            return self._nope()
        code, what = rest
        if self.GUEST_ONLY and what not in ("join", "pitch", "leave", "buzz", "answer", "speak", "photo", "request", "hype", "dtmf"):
            return self._nope()
        with MIC_LOCK:
            room = _mic_room(code, now)
            room_mode = room["mode"] if room is not None else None
            room_has_phones = bool(room["phones"]) if room is not None else False
        if room is None:
            return self._nope()
        if what == "photo":
            if room_mode != "photo":
                self.close_connection = True
                return self._json({"error": "wrong room mode"}, 400)
            if not room_has_phones:
                self.close_connection = True
                return self._nope()
        body_cap = PHOTO_BODY_MAX if what == "photo" else MIC_BODY
        body, err_code, err_msg = self._read_json_body(body_cap)
        if err_code:
            return self._json({"error": err_msg}, err_code)
        with MIC_LOCK:
            if room["closed"]:
                return self._nope()
            if what == "join":                            # a phone joins with the code (and PIN or single-use callPin when set)
                invites = room["invites"]
                for exp_k in [k for k, inv in invites.items() if now - inv["at"] > CALL_INVITE_TTL]:
                    del invites[exp_k]
                given_call = body.get("callPin") if isinstance(body.get("callPin"), str) else ""
                given_pin = body.get("pin") if isinstance(body.get("pin"), str) else ""
                cand = (given_call or given_pin).strip()
                matched_key = None
                if cand:
                    for inv_pin in list(invites.keys()):
                        if hmac.compare_digest(cand, inv_pin) and matched_key is None:
                            matched_key = inv_pin
                matched_inv = invites.pop(matched_key, None) if matched_key is not None else None
                if matched_inv is None and (room["pin"] or given_call.strip()):
                    fails = room["pin_fails"]
                    while fails and now - fails[0] > PIN_WINDOW:
                        fails.popleft()
                    if len(fails) >= PIN_MAX_FAILS:
                        return self._json({"error": "too many attempts"}, 429)
                    if not room["pin"] or not hmac.compare_digest(given_pin.strip(), room["pin"]):
                        fails.append(now)
                        return self._json({"error": "bad pin"}, 403)
                cap = PARTY_GUESTS if room["mode"] == "party" else (PHOTO_GUESTS if room["mode"] == "photo" else MIC_PHONES)
                if len(room["phones"]) >= cap:
                    return self._json({"error": "room full"}, 429)
                pid = secrets.token_urlsafe(12)
                raw_name = body.get("name") if isinstance(body.get("name"), str) else ""
                inv_label = matched_inv["label"] if matched_inv else ""
                label = LABEL_RE.sub("", inv_label or raw_name or self.headers.get("Tailscale-User-Login") or "").strip()[:24]   # a label only, never auth
                if room["mode"] in ("party", "photo") and not label:
                    label = f"{'Guest' if room['mode'] == 'photo' else 'Player'} {len(room['phones']) + 1}"
                pref_slot = matched_inv["slot"] if matched_inv and matched_inv.get("slot") in (1, 2, 3, 4) else 0
                if pref_slot and all(p["slot"] != pref_slot for p in room["phones"].values()):
                    slot = pref_slot
                else:
                    slot = next((s for s in (1, 2, 3, 4) if all(p["slot"] != s for p in room["phones"].values())), 0)
                via = body.get("via") if body.get("via") in ("web", "asterisk") else "web"
                room["phones"][pid] = {
                    "slot": slot, "label": label, "via": via,
                    "hits": collections.deque(), "photo_hits": collections.deque(),
                    "req_hits": collections.deque(), "dtmf_hits": collections.deque(),
                    "hype_at": 0.0, "n": len(room["phones"]) + 1,
                }
                room["used"] = now
                MIC_COUNT["joins"] += 1
                _mic_push(room, "join", {"id": pid, "slot": slot, "label": label, "via": via, "n": room["phones"][pid]["n"]})
                return self._json({"id": pid, "slot": slot, "name": label, "via": via, "mode": room["mode"], "now": now*1000})
            if what == "pitch":                           # a phone's pitch numbers
                ph = room["phones"].get(body.get("id")) if isinstance(body.get("id"), str) else None
                if ph is None:
                    return self._nope()
                if not _guest_hit_ok(ph, now):
                    return self._json({"error": "slow down"}, 429)
                ev = _mic_events(body.get("ev"))
                if ev is None:
                    return self._json({"error": "bad body"}, 400)
                room["used"] = now
                MIC_COUNT["posts"] += 1
                _mic_push(room, "pitch", {"id": body["id"], "ev": ev, "at": round(now*1000, 1)})
                return self._json({"slot": ph["slot"]})
            if what == "buzz":
                pid = body.get("id") if isinstance(body.get("id"), str) else ""
                ph = room["phones"].get(pid)
                if ph is None:
                    return self._nope()
                if not _guest_hit_ok(ph, now):
                    return self._json({"error": "slow down"}, 429)
                p = room["party"]
                if p["phase"] != "open":
                    return self._json({"error": "buzzer closed"}, 409)
                room["used"] = now
                buzzes = p["buzzes"]
                idx = next((i for i, b in enumerate(buzzes) if b["id"] == pid), -1)
                if idx >= 0:
                    entry = buzzes[idx]
                    return self._json({"ok": True, "rank": idx + 1, "delta_ms": round(entry["at"] - buzzes[0]["at"], 1)})
                name = ph["label"] or f"Player {ph['n']}"
                entry = {"id": pid, "name": name, "at": round(now*1000, 1)}
                buzzes.append(entry)
                rank = len(buzzes)
                delta_ms = round(entry["at"] - buzzes[0]["at"], 1)
                _mic_push(room, "buzz", {"id": pid, "name": name, "rank": rank, "delta_ms": delta_ms, "round": p["round"]})
                return self._json({"ok": True, "rank": rank, "delta_ms": delta_ms})
            if what == "answer":
                pid = body.get("id") if isinstance(body.get("id"), str) else ""
                ph = room["phones"].get(pid)
                if ph is None:
                    return self._nope()
                if not _guest_hit_ok(ph, now):
                    return self._json({"error": "slow down"}, 429)
                p = room["party"]
                if p["phase"] != "open":
                    return self._json({"error": "round closed"}, 409)
                choice = body.get("choice")
                has_choice = type(choice) is int and 0 <= choice < PARTY_CHOICES_MAX
                text = _party_str(body.get("text"), 100)
                has_text = isinstance(text, str) and len(text) > 0
                if not (has_choice or has_text):
                    return self._json({"error": "bad body"}, 400)
                if has_choice and choice in p.get("disabledChoices", []):
                    return self._json({"error": "choice eliminated"}, 409)
                room["used"] = now
                name = ph["label"] or f"Player {ph['n']}"
                ans_rec = {"choice": choice if has_choice else None, "text": text if has_text else "", "at": round(now*1000, 1)}
                p["answers"][pid] = ans_rec
                _mic_push(room, "answer", {"id": pid, "name": name, "choice": ans_rec["choice"], "text": ans_rec["text"], "round": p["round"], "at": ans_rec["at"]})
                return self._json({"ok": True})
            if what == "photo":
                if room["mode"] != "photo":
                    return self._json({"error": "wrong room mode"}, 400)
                pid = body.get("id") if isinstance(body.get("id"), str) else ""
                ph = room["phones"].get(pid)
                if ph is None:
                    return self._nope()
                phits = ph["photo_hits"]
                while phits and now - phits[0] > PHOTO_RATE_WINDOW:
                    phits.popleft()
                if len(phits) >= PHOTO_RATE_MAX:
                    return self._json({"error": "slow down"}, 429)
                raw_data = body.get("data")
                if not isinstance(raw_data, str) or not raw_data.strip() or len(raw_data) > PHOTO_BODY_MAX:
                    return self._json({"error": "bad photo"}, 400)
                sdata = raw_data.strip()
                if sdata.lower().startswith("data:"):
                    if not re.match(r"^data:(?:image/(?:jpeg|jpg|png|webp|gif|avif|bmp)|video/(?:mp4|webm|quicktime|x-m4v));base64,", sdata, re.I):
                        return self._json({"error": "unsupported media"}, 400)
                    sdata = sdata.split(",", 1)[1]
                try:
                    raw_bytes = base64.b64decode(sdata, validate=True)
                except ValueError:
                    return self._json({"error": "bad base64"}, 400)
                if not raw_bytes:
                    return self._json({"error": "empty photo"}, 400)
                if len(raw_bytes) > PHOTO_MAX_BYTES:
                    return self._json({"error": "photo too large"}, 413)
                mime = _photo_magic_mime(raw_bytes)
                if mime is None:
                    return self._json({"error": "unsupported image"}, 400)
                if len(room["photos"]) >= PHOTO_ROOM_MAX_ITEMS or room["photo_bytes"] + len(raw_bytes) > PHOTO_ROOM_MAX_BYTES:
                    return self._json({"error": "photo queue full"}, 429)
                phits.append(now)
                safe_name = _photo_safe_name(body.get("name"), mime)
                caption = _party_str(body.get("caption"), 80) or ""
                sender = ph["label"] or f"Guest {ph['n']}"
                photo_id = secrets.token_urlsafe(12)
                room["photos"][photo_id] = {
                    "bytes": raw_bytes, "mime": mime, "name": safe_name,
                    "caption": caption, "from": sender, "at": now,
                }
                room["photo_bytes"] += len(raw_bytes)
                room["photo_total"] += 1
                room["used"] = now
                _mic_push(room, "photo", {
                    "id": photo_id, "name": safe_name, "mime": mime,
                    "size": len(raw_bytes), "caption": caption, "from": sender, "at": round(now*1000, 1),
                })
                return self._json({"ok": True, "photo_id": photo_id, "mime": mime, "size": len(raw_bytes), "name": safe_name})
            if what == "request":
                pid = body.get("id") if isinstance(body.get("id"), str) else ""
                ph = room["phones"].get(pid)
                if ph is None:
                    return self._nope()
                rh = ph["req_hits"]
                while rh and now - rh[0] > REQ_RATE_WINDOW:
                    rh.popleft()
                if len(rh) >= REQ_RATE_MAX:
                    return self._json({"error": "slow down"}, 429)
                title = _party_str(body.get("title"), 80) or ""
                if not title:
                    return self._json({"error": "bad body"}, 400)
                if len(room["requests"]) >= REQ_ROOM_MAX:
                    return self._json({"error": "request queue full"}, 429)
                artist = _party_str(body.get("artist"), 60) or ""
                note = _party_str(body.get("note"), 80) or ""
                rh.append(now)
                sender = ph["label"] or f"Guest {ph['n']}"
                req_id = secrets.token_urlsafe(9)
                rec = {"reqId": req_id, "id": pid, "from": sender, "title": title, "artist": artist, "note": note, "at": round(now*1000, 1)}
                room["requests"].append(rec)
                room["used"] = now
                _mic_push(room, "request", rec)
                return self._json({"ok": True, "reqId": req_id})
            if what == "hype":
                pid = body.get("id") if isinstance(body.get("id"), str) else ""
                ph = room["phones"].get(pid)
                if ph is None:
                    return self._nope()
                kind = body.get("kind") if isinstance(body.get("kind"), str) else ""
                if kind not in HYPE_KINDS:
                    return self._json({"error": "bad body"}, 400)
                if now - ph["hype_at"] < HYPE_MIN_GAP:
                    return self._json({"error": "slow down"}, 429)
                ph["hype_at"] = now
                room["used"] = now
                sender = ph["label"] or f"Guest {ph['n']}"
                _mic_push(room, "hype", {"id": pid, "from": sender, "kind": kind, "at": round(now*1000, 1)})
                return self._json({"ok": True})
            if what == "dtmf":
                pid = body.get("id") if isinstance(body.get("id"), str) else ""
                ph = room["phones"].get(pid)
                if ph is None:
                    return self._nope()
                dh = ph["dtmf_hits"]
                while dh and now - dh[0] > 1.0:
                    dh.popleft()
                if len(dh) >= DTMF_RATE_MAX:
                    return self._json({"error": "slow down"}, 429)
                raw_d = body.get("digit") if isinstance(body.get("digit"), str) else ""
                digit = raw_d.strip().upper()
                if len(digit) != 1 or digit not in DTMF_DIGITS:
                    return self._json({"error": "bad body"}, 400)
                dh.append(now)
                room["used"] = now
                sender = ph["label"] or f"Guest {ph['n']}"
                _mic_push(room, "dtmf", {"id": pid, "slot": ph["slot"], "from": sender, "digit": digit, "at": round(now*1000, 1)})
                return self._json({"ok": True})
            if what == "speak":                           # lightweight voice-ring ping (no audio leaves device)
                pid = body.get("id") if isinstance(body.get("id"), str) else ""
                ph = room["phones"].get(pid)
                if ph is None:
                    return self._nope()
                speaking = bool(body.get("speaking"))
                muted = bool(body.get("muted")) if "muted" in body else bool(ph.get("muted"))
                ph["speaking"] = speaking
                ph["muted"] = muted
                room["used"] = now
                sender = ph["label"] or f"Guest {ph['n']}"
                _mic_push(room, "speak", {"id": pid, "name": sender, "speaking": speaking, "muted": muted, "at": round(now*1000, 1)})
                return self._json({"ok": True})
            if what == "leave":                           # a phone leaves
                if room["phones"].pop(body.get("id") if isinstance(body.get("id"), str) else "", None) is None:
                    return self._nope()
                _mic_push(room, "leave", {"id": body["id"]})
                return self._json({"ok": True})
            host_key = body.get("k") if isinstance(body.get("k"), str) else ""
            if not host_key or not hmac.compare_digest(host_key, room["key"]):   # the rest is the PC's alone
                return self._nope()
            if what == "slot":                            # the PC says who is P1..P4 (or 0=Off)
                ph = room["phones"].get(body.get("id")) if isinstance(body.get("id"), str) else None
                if ph is None or body.get("slot") not in (0, 1, 2, 3, 4):
                    return self._json({"error": "bad body"}, 400)
                ph["slot"] = body["slot"]
                _mic_push(room, "slot", {"id": body["id"], "slot": ph["slot"]})
                return self._json({"ok": True})
            if what == "state":
                p = room["party"]
                updates = {}
                game_changed = False
                if "game" in body:
                    g = _party_str(body.get("game"), 32)
                    if g is None:
                        return self._json({"error": "bad body"}, 400)
                    game_changed = (g != p["game"])
                    updates["game"] = g
                if "round" in body:
                    rnd = body.get("round")
                    if type(rnd) is not int or not (0 <= rnd <= 999):
                        return self._json({"error": "bad body"}, 400)
                    updates["round"] = rnd
                if "phase" in body:
                    if body.get("phase") not in PARTY_PHASES:
                        return self._json({"error": "bad body"}, 400)
                    updates["phase"] = body["phase"]
                if "prompt" in body:
                    pr = _party_str(body.get("prompt"), 200)
                    if pr is None:
                        return self._json({"error": "bad body"}, 400)
                    updates["prompt"] = pr
                if "reveal" in body:
                    rv = _party_str(body.get("reveal"), 200)
                    if rv is None:
                        return self._json({"error": "bad body"}, 400)
                    updates["reveal"] = rv
                if "choices" in body:
                    ch = body.get("choices")
                    if not isinstance(ch, list) or len(ch) > PARTY_CHOICES_MAX:
                        return self._json({"error": "bad body"}, 400)
                    clean_ch = []
                    for item in ch:
                        s = _party_str(item, 100)
                        if s is None:
                            return self._json({"error": "bad body"}, 400)
                        clean_ch.append(s)
                    updates["choices"] = clean_ch
                if "disabledChoices" in body:
                    dc = body.get("disabledChoices")
                    if not isinstance(dc, list) or len(dc) > PARTY_CHOICES_MAX:
                        return self._json({"error": "bad body"}, 400)
                    clean_dc = []
                    for idx_item in dc:
                        if type(idx_item) is not int or not (0 <= idx_item < PARTY_CHOICES_MAX):
                            return self._json({"error": "bad body"}, 400)
                        if idx_item not in clean_dc:
                            clean_dc.append(idx_item)
                    updates["disabledChoices"] = sorted(clean_dc)
                if "voteMode" in body:
                    vm = body.get("voteMode")
                    if not isinstance(vm, str) or vm not in PARTY_VOTE_MODES:
                        return self._json({"error": "bad body"}, 400)
                    updates["voteMode"] = vm
                if "activeTurn" in body:
                    at = _party_str(body.get("activeTurn"), 24)
                    if at is None:
                        return self._json({"error": "bad body"}, 400)
                    updates["activeTurn"] = at
                if "allowRevote" in body:
                    ar = body.get("allowRevote")
                    if type(ar) is not bool:
                        return self._json({"error": "bad body"}, 400)
                    updates["allowRevote"] = ar
                if "scores" in body:
                    sc = body.get("scores")
                    if not isinstance(sc, dict) or len(sc) > 24:
                        return self._json({"error": "bad body"}, 400)
                    clean_sc = {}
                    for ks, vs in sc.items():
                        nk = _party_str(ks, 24)
                        if not nk or type(vs) is not int or not (-99999 <= vs <= 999999):
                            return self._json({"error": "bad body"}, 400)
                        clean_sc[nk] = vs
                    updates["scores"] = clean_sc
                if game_changed:
                    if "disabledChoices" not in updates:
                        p["disabledChoices"] = []
                    if "voteMode" not in updates:
                        p["voteMode"] = ""
                    if "activeTurn" not in updates:
                        p["activeTurn"] = ""
                    if "allowRevote" not in updates:
                        p["allowRevote"] = False
                p.update(updates)
                if body.get("reset"):
                    p["buzzes"] = []
                    p["answers"] = {}
                room["used"] = now
                _mic_push(room, "state", {"game": p["game"], "round": p["round"], "phase": p["phase"]})
                return self._json({"ok": True})
            if what == "invite":
                invites = room["invites"]
                for exp_k in [k for k, inv in invites.items() if now - inv["at"] > CALL_INVITE_TTL]:
                    del invites[exp_k]
                if len(invites) >= CALL_INVITE_MAX:
                    return self._json({"error": "too many invites"}, 429)
                raw_label = body.get("label") if isinstance(body.get("label"), str) else ""
                label = LABEL_RE.sub("", raw_label).strip()[:24]
                slot = body.get("slot", 0)
                if type(slot) is not int or slot not in (0, 1, 2, 3, 4):
                    return self._json({"error": "bad body"}, 400)
                pin = ""
                for _ in range(16):
                    cand = f"{secrets.randbelow(1000000):06d}"
                    if cand not in invites and cand != room["pin"]:
                        pin = cand
                        break
                if not pin:
                    return self._json({"error": "try again"}, 503)
                invites[pin] = {"label": label, "slot": slot, "at": now}
                room["used"] = now
                return self._json({"pin": pin, "slot": slot, "label": label, "url": PUBLIC_URL})
            if what == "kick":
                pid = body.get("id") if isinstance(body.get("id"), str) else ""
                if room["phones"].pop(pid, None) is None:
                    return self._nope()
                room["used"] = now
                _mic_push(room, "leave", {"id": pid, "kicked": True})
                return self._json({"ok": True})
            if what == "request-clear":
                rid = body.get("reqId") if isinstance(body.get("reqId"), str) else ""
                if rid:
                    room["requests"] = [r for r in room["requests"] if r["reqId"] != rid]
                else:
                    room["requests"].clear()
                return self._json({"ok": True})
            if what == "close":                           # the PC closes the room
                MIC.pop(code, None)
                room["closed"] = True
                room["photos"].clear()
                room["photo_bytes"] = 0
                room["requests"].clear()
                room["invites"].clear()
                MIC_LOCK.notify_all()
                return self._json({"ok": True})
        return self._nope()

    def _mic_get(self, rest, query):
        now = time.time()
        if len(rest) != 2 or self.command != "GET":
            return self._nope()
        code, what = rest
        if self.GUEST_ONLY and what not in ("clock", "guest-state"):
            return self._nope()
        guest_snap = None
        photo_rec = None
        with MIC_LOCK:
            room = _mic_room(code, now)
            if room is None:
                return self._nope()
            if what == "clock":                           # for the phone's and the PC's clock offset
                pass
            elif what == "guest-state":
                pid = (query.get("id") or [""])[0]
                ph = room["phones"].get(pid)
                if ph is None:
                    return self._nope()
                p = room["party"]
                guest_snap = {
                    "name": ph["label"] or f"{'Guest' if room['mode'] == 'photo' else 'Player'} {ph['n']}",
                    "slot": ph["slot"],
                    "mode": room["mode"],
                    "photoCount": room.get("photo_total", 0),
                    "reqCount": len(room.get("requests", [])),
                    "party": {
                        "game": p["game"], "round": p["round"], "phase": p["phase"],
                        "prompt": p["prompt"], "choices": list(p["choices"]),
                        "scores": dict(p["scores"]), "reveal": p["reveal"],
                        "disabledChoices": list(p.get("disabledChoices", [])),
                        "voteMode": p.get("voteMode", ""),
                        "activeTurn": p.get("activeTurn", ""),
                        "allowRevote": bool(p.get("allowRevote", False)),
                        "winner": p["buzzes"][0]["name"] if p["buzzes"] else "",
                        "buzzed": any(b["id"] == pid for b in p["buzzes"]),
                        "answered": pid in p["answers"],
                    },
                }
            elif what == "photo":
                if not hmac.compare_digest((query.get("k") or [""])[0], room["key"]):
                    return self._nope()
                photo_id = (query.get("pid") or [""])[0]
                photo_rec = room["photos"].pop(photo_id, None)
                if photo_rec is None:
                    return self._nope()
                room["photo_bytes"] = max(0, room["photo_bytes"] - len(photo_rec["bytes"]))
                room["used"] = now
            elif what != "events" or not hmac.compare_digest((query.get("k") or [""])[0], room["key"]):
                return self._nope()
            elif room["streams"] >= MIC_STREAMS:
                return self._json({"error": "too many streams"}, 429)
            else:
                # Reserve stream slot atomically before sending HTTP headers (avoids TOCTOU race).
                room["streams"] += 1
                room["gone"] = 0
                room["used"] = now
                seq = room["seq"]
                here = [json.dumps({"id": p, "slot": ph["slot"], "label": ph["label"], "via": ph.get("via", "web"), "n": ph["n"]}) for p, ph in room["phones"].items()]
        if what == "clock":
            return self._json({"now": time.time()*1000})
        if what == "guest-state":
            return self._json(guest_snap)
        if what == "photo":
            body = photo_rec["bytes"]
            self.send_response(200)
            self.send_header("Content-Type", photo_rec["mime"])
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Content-Security-Policy", "default-src 'none'")
            self.end_headers()
            self.wfile.write(body)
            return
        try:
            self.request.settimeout(None)
            self.send_response(200)                       # server-sent events, to the PC only
            self.send_header("Content-Type", "text/event-stream")
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("X-Accel-Buffering", "no")
            self.end_headers()
            for d in here:                                # who is here already
                self._sse(0, "join", d)
            last_beat = time.time()
            while True:
                with MIC_LOCK:
                    while not room["closed"] and room["seq"] == seq and time.time() - last_beat < 10:
                        MIC_LOCK.wait(1)
                    if room["closed"]:
                        break
                    new = [e for e in room["log"] if e[0] > seq]
                    seq = room["seq"]
                    room["used"] = time.time()
                for s, kind, data in new:
                    self._sse(s, kind, data)
                if not new:
                    self.wfile.write(b": still here\n\n")
                last_beat = time.time()
                self.wfile.flush()
            self._sse(0, "closed", "{}")
        except (OSError, ValueError):
            pass
        finally:
            with MIC_LOCK:
                room["streams"] = max(0, room["streams"] - 1)
                if room["streams"] == 0:
                    room["gone"] = time.time()

    def _sse(self, seq, kind, data):
        head = f"id: {seq}\n" if seq > 0 else ""
        self.wfile.write(f"{head}event: {kind}\ndata: {data}\n\n".encode("utf-8"))
        self.wfile.flush()

    def do_GET(self):
        if not self._allowed_host():
            self.send_error(403, "loopback only")
            return
        url = urllib.parse.urlsplit(self.path)
        path = url.path
        if path.startswith("/api/room/"):
            return self._mic_get([p for p in path.split("/") if p][2:], urllib.parse.parse_qs(url.query))
        if self.GUEST_ONLY:
            if path in GUEST_STATIC:
                rel, ctype, cache = GUEST_STATIC[path]
                try:
                    fp = ROOT / rel
                    st = fp.stat()
                    body = fp.read_bytes()
                except OSError:
                    return self.send_error(404)
                return self._send(body, ctype, cache, cache_key=(rel, st.st_mtime_ns, st.st_size))
            return self.send_error(404)
        if path == "/api/lookup":
            key = _lookup_key((urllib.parse.parse_qs(url.query).get("k") or [""])[0])
            with LOOKUP_LOCK:
                hit = LOOKUP.get(key) if key else None
                if hit and time.time() - hit[0] > LOOKUP_TTL:
                    LOOKUP.pop(key, None)
                    hit = None
            return self._json({"tracks": hit[1]}) if hit else self._json({"error": "miss"}, 404)
        if path == "/api/media-search":
            qs = urllib.parse.parse_qs(url.query)
            kind = (qs.get("type") or [""])[0].strip().lower()
            raw_q = (qs.get("q") or [""])[0]
            ip = self.client_address[0] if self.client_address else "127.0.0.1"
            items, code = _media_search_query(kind, raw_q, ip)
            if code != 200:
                return self._json({"error": "bad query" if code == 400 else "rate limit" if code == 429 else "upstream"}, code)
            return self._json({"results": items})
        if path == "/api/media-discover":
            qs = urllib.parse.parse_qs(url.query)
            kind = (qs.get("type") or [""])[0].strip().lower()
            mode = (qs.get("mode") or [""])[0].strip().lower()
            raw_val = (qs.get("value") or [""])[0]
            excl = (qs.get("exclude") or [""])[0]
            try:
                seed_i = int((qs.get("seed") or ["0"])[0])
            except ValueError:
                seed_i = 0
            try:
                cnt_i = int((qs.get("count") or ["10"])[0])
            except ValueError:
                cnt_i = 10
            ip = self.client_address[0] if self.client_address else "127.0.0.1"
            payload, code = _media_discover_query(kind, mode, raw_val, excl, seed_i, cnt_i, ip)
            if code != 200:
                return self._json({"error": "bad query" if code == 400 else "rate limit" if code == 429 else "upstream"}, code)
            return self._json(payload)
        if path == "/api/discord/state":
            with DISCORD_LOCK:
                snap = json.loads(json.dumps(DISCORD_STATE))
            return self._json(snap)
        if path == "/api/discord/events":
            try:
                self.request.settimeout(None)
                self.send_response(200)
                self.send_header("Content-Type", "text/event-stream")
                self.send_header("Cache-Control", "no-store")
                self.send_header("X-Content-Type-Options", "nosniff")
                self.send_header("X-Accel-Buffering", "no")
                self.end_headers()
                with DISCORD_LOCK:
                    seq = DISCORD_STATE["seq"]
                    init_data = json.dumps(DISCORD_STATE)
                self._sse(seq, "state", init_data)
                last_beat = time.time()
                while True:
                    with DISCORD_LOCK:
                        while DISCORD_STATE["seq"] == seq and time.time() - last_beat < 12:
                            DISCORD_LOCK.wait(1)
                        changed = DISCORD_STATE["seq"] != seq
                        if changed:
                            seq = DISCORD_STATE["seq"]
                            payload = json.dumps(DISCORD_STATE)
                    if changed:
                        self._sse(seq, "state", payload)
                    else:
                        self.wfile.write(b": keepalive\n\n")
                        self.wfile.flush()
                    last_beat = time.time()
            except (OSError, ValueError):
                pass
            return
        if path == "/api/version":
            return self._json({"version": _static_version()})
        if path in STATIC:
            rel, ctype, cache = STATIC[path]
            try:
                fp = ROOT / rel
                st = fp.stat()
                body = fp.read_bytes()
            except OSError:
                self.send_error(404)
                return
            self._send(body, ctype, cache, cache_key=(rel, st.st_mtime_ns, st.st_size))
        elif path == "/api/genres" and GENRE_MAP:
            self._send(GENRE_MAP, "application/json; charset=utf-8", "max-age=300", cache_key=("genres", len(GENRE_MAP)))
        elif path == "/api/presets" and PRESETS:
            self._send(PRESET_INDEX, "application/json; charset=utf-8", "max-age=300", cache_key=("presets", len(PRESET_INDEX)))
        elif path == "/presets" and PRESETS:
            q = urllib.parse.parse_qs(url.query)
            f = PRESETS.get((q.get("c") or [""])[0], {}).get((q.get("n") or [""])[0])
            try:
                if f is None or f.stat().st_size > MAX_PRESET_BYTES:
                    raise OSError
                body = f.read_bytes()
            except OSError:
                self.send_error(404)
                return
            self._send(body, "application/json; charset=utf-8", "max-age=86400")
        else:
            self.send_error(404)

    do_HEAD = do_GET

    def log_message(self, fmt, *args):
        pass


class GuestHandler(Handler):
    """Restricted HTTP plane serving only guest phone UI and party/mic guest routes."""
    GUEST_ONLY = True


def main():
    ap = argparse.ArgumentParser(description="Serve DayAmp on 127.0.0.1")
    ap.add_argument("--port", type=int, default=DEFAULT_PORT)
    ap.add_argument("--guest-port", type=int, default=0,
                    help="optional second loopback port serving ONLY guest phone pages and guest APIs")
    ap.add_argument("--require-pin", action="store_true",
                    help="require a 4-digit PIN for every newly created phone mic or party room")
    ap.add_argument("--no-open", action="store_true")
    ap.add_argument("--allow-host", action="append", default=[], metavar="NAME",
                    help="extra Host header to accept (the hostname of an HTTPS proxy in front)")
    ap.add_argument("--presets", metavar="DIR",
                    help="folder of butterchurn JSON presets, one sub-folder per category")
    ap.add_argument("--no-presets", action="store_true",
                    help="skip auto-loading ./presets if present")
    ap.add_argument("--public-url", metavar="URL", default="",
                    help="the https address phones open for the Sing phone mic (e.g. https://box.tailnet.ts.net:8443/)")
    ap.add_argument("--genres", metavar="FILE",
                    help="a genre map of your own for the Noise Atlas (JSON: name, x, y, size, colour)")
    a = ap.parse_args()
    global REQUIRE_PIN
    REQUIRE_PIN = bool(a.require_pin)
    ALLOWED_HOSTS.update(h for h in (_normalize_host(x) for x in a.allow_host) if h)
    global PUBLIC_URL
    pu = urllib.parse.urlsplit(a.public_url.strip())
    if a.public_url.strip():
        if pu.scheme != "https" or not pu.hostname or (pu.hostname.lower() not in ALLOWED_HOSTS):
            raise SystemExit("--public-url: an https address whose host is also given with --allow-host")
        PUBLIC_URL = f"https://{pu.netloc}/"
    else:
        PUBLIC_URL = ""   # no guess: a host without its port would send phones to the wrong place; the page uses its own tailnet address
    if a.genres:
        print(f"Genre map: {load_genres(a.genres)} genres")
    if a.presets:
        print(f"MilkDrop library: {load_presets(a.presets)} presets in {len(PRESETS)} categories")
    elif not a.no_presets:
        default_presets = ROOT / "presets"
        if default_presets.is_dir() and any(
            cat.is_dir() and not cat.name.startswith("!") and any(cat.glob("*.json"))
            for cat in default_presets.iterdir()
        ):
            print(f"MilkDrop library (auto ./presets): {load_presets(default_presets)} presets in {len(PRESETS)} categories")
    url = f"http://{HOST}:{a.port}/"
    guest_srv = None
    if a.guest_port:
        if a.guest_port == a.port:
            raise SystemExit("--guest-port must differ from --port")
        guest_srv = http.server.ThreadingHTTPServer((HOST, a.guest_port), GuestHandler)
        threading.Thread(target=guest_srv.serve_forever, daemon=True).start()
        print(f"Guest-only plane is at http://{HOST}:{a.guest_port}/")
    with http.server.ThreadingHTTPServer((HOST, a.port), Handler) as srv:
        print(f"DayAmp is at {url}  (Ctrl+C to stop)")
        if not a.no_open:
            webbrowser.open(url)
        try:
            srv.serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            if guest_srv is not None:
                guest_srv.shutdown()
                guest_srv.server_close()


if __name__ == "__main__":
    main()
