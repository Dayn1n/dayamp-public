"use strict";
/* DayAmp Twitch Show Mode:
 * - Read-only anonymous IRC-over-WebSocket chat adapter (zero outbound PRIVMSG)
 * - Optional broadcaster-only OAuth PKCE (S256) / Device Code Flow + EventSub WS
 * - Bounded admission gate (epoch, round, per-user/global rate, dedupe, blocklist)
 * - Strictly textContent rendering and closure-only session token lifetime
 */

const TWITCH_IRC_URL = "wss://irc-ws.chat.twitch.tv:443/";
const TWITCH_EVENTSUB_URL = "wss://eventsub.wss.twitch.tv/ws";
const TWITCH_OAUTH_AUTHORIZE_URL = "https://id.twitch.tv/oauth2/authorize";
const TWITCH_OAUTH_TOKEN_URL = "https://id.twitch.tv/oauth2/token";
const TWITCH_OAUTH_VALIDATE_URL = "https://id.twitch.tv/oauth2/validate";
const TWITCH_OAUTH_DEVICE_URL = "https://id.twitch.tv/oauth2/device";
const TWITCH_HELIX_SUBS_URL = "https://api.twitch.tv/helix/eventsub/subscriptions";
const TWITCH_HELIX_REWARDS_URL = "https://api.twitch.tv/helix/channel_points/custom_rewards";
const TWITCH_CHANNEL_POINTS_SCOPE = "channel:read:redemptions";

const TWITCH_SHOW_LIMITS = Object.freeze({
  rawFrameBytes: 65536,
  commandAsciiChars: 64,
  displayNameCodePoints: 20,
  perUserCommands: 6,
  perUserWindowMs: 10000,
  globalCommandsPerSec: 100,
  pendingIntents: 256,
  dedupeIds: 10000,
  dedupeMs: 900000,
  roundUsersMax: 4096,
  perUserMapMax: 10000,
  blocklistMax: 500,
  voteCollectMs: 3000,
  eventsubReconnectDeadlineMs: 20000,
  backoffStepsMs: Object.freeze([1000, 2000, 4000, 8000, 16000, 30000]),
});

const TWITCH_ALLOWED_OUTBOUND_IRC = Object.freeze(
  new Set(["CAP", "PASS", "NICK", "JOIN", "PONG", "QUIT"])
);

const TWITCH_BACKDROP_PRESETS = Object.freeze([
  { id: "milk", label: "MilkDrop Visualizer", kind: "milk", arg: "" },
  { id: "preset", label: "Next MilkDrop Preset", kind: "preset", arg: "" },
  { id: "cyber:overdrive", label: "Gibson 3D Overdrive", kind: "cyber", arg: "overdrive" },
  { id: "cyber:payphone", label: "Payphone2Shell (2600 Hz)", kind: "cyber", arg: "payphone" },
  { id: "glow", label: "The Glow Aura", kind: "glow", arg: "" },
]);

const _twTextEncoder = typeof TextEncoder !== "undefined" ? new TextEncoder() : null;

function twitchUtf8ByteLength(s) {
  const str = typeof s === "string" ? s : String(s || "");
  if (_twTextEncoder) return _twTextEncoder.encode(str).length;
  let bytes = 0;
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff) { bytes += 4; i++; }
    else bytes += 3;
  }
  return bytes;
}

function twitchNormalizeChannel(raw) {
  if (typeof raw !== "string") return "";
  let s = raw.trim();
  if (s.startsWith("#")) s = s.slice(1);
  s = s.toLowerCase();
  return /^[a-z0-9_]{4,25}$/.test(s) ? s : "";
}

function twitchValidateId(raw, maxLen = 128) {
  if (typeof raw !== "string" || raw.length < 1 || raw.length > maxLen) return "";
  return /^[!-~]+$/.test(raw) ? raw : "";
}

function twitchDeriveEventId(baseId, suffix, maxLen = 128) {
  const base = twitchValidateId(String(baseId || ""), maxLen) || "ev";
  const cleanSuffix = String(suffix || "")
    .replace(/[^A-Za-z0-9._:/-]+/g, "_")
    .replace(/^:+/, "");
  if (!cleanSuffix) return base;
  const direct = `${base}:${cleanSuffix}`;
  if (direct.length <= maxLen && twitchValidateId(direct, maxLen)) return direct;
  const tagHash = twitchSha256Base64UrlSync(`${base}:${cleanSuffix}`).slice(0, 16);
  const sufCap = Math.min(cleanSuffix.length, Math.max(8, maxLen - 26));
  const sufPart = cleanSuffix.slice(0, sufCap);
  const tailLen = tagHash.length + sufPart.length + 2;
  const headLen = Math.max(0, maxLen - tailLen);
  const headPart = headLen > 0 ? base.slice(0, headLen) + ":" : "";
  return `${headPart}${tagHash}:${sufPart}`.slice(0, maxLen);
}

function twitchSanitizeDisplayName(raw) {
  let s = typeof raw === "string" ? raw : String(raw || "");
  try {
    if (typeof s.normalize === "function") s = s.normalize("NFKC");
  } catch {}
  s = s
    .replace(/[\x00-\x1f\x7f\u0080-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!s) return "Viewer";
  const cps = Array.from(s);
  return cps.slice(0, TWITCH_SHOW_LIMITS.displayNameCodePoints).join("") || "Viewer";
}

function twitchSanitizeUserInput(raw, maxLen = 96) {
  let s = typeof raw === "string" ? raw : String(raw || "");
  try {
    if (typeof s.normalize === "function") s = s.normalize("NFKC");
  } catch {}
  s = s
    .replace(/[\x00-\x1f\x7f\u0080-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff<>]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!s) return "";
  return Array.from(s).slice(0, Math.max(1, maxLen | 0)).join("");
}

function twitchParseCustomRewardsResponse(json) {
  if (!json || typeof json !== "object" || !Array.isArray(json.data)) return [];
  const out = [];
  const seen = new Set();
  for (let i = 0; i < json.data.length && out.length < 50; i++) {
    const row = json.data[i];
    if (!row || typeof row !== "object") continue;
    const id = twitchValidateId(row.id, 128);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const title = twitchSanitizeUserInput(row.title || "", 48) || "Custom Reward";
    const prompt = twitchSanitizeUserInput(row.prompt || "", 80);
    const rawCost = Number(row.cost);
    const cost = Number.isFinite(rawCost) ? Math.max(0, Math.min(10000000, Math.round(rawCost))) : 0;
    out.push({
      id,
      title,
      cost,
      prompt,
      isEnabled: row.is_enabled !== false,
      isUserInputRequired: !!row.is_user_input_required,
    });
  }
  return out;
}

function twitchIsLoopbackHost(hostname) {
  const h = String(hostname || "").toLowerCase();
  return h === "127.0.0.1" || h === "localhost" || h === "[::1]" || h === "::1";
}

function twitchAllowedWsUrl(rawUrl, kind, allowLoopback = false) {
  if (typeof rawUrl !== "string" || !rawUrl || rawUrl.length > 1024) return false;
  let u;
  try { u = new URL(rawUrl); } catch { return false; }
  if (u.username || u.password) return false;
  if (allowLoopback === true && (u.protocol === "ws:" || u.protocol === "wss:") && twitchIsLoopbackHost(u.hostname)) {
    return true;
  }
  if (u.protocol !== "wss:") return false;
  const host = u.hostname.toLowerCase();
  if (kind === "irc") {
    return host === "irc-ws.chat.twitch.tv" && (u.port === "" || u.port === "443") && (u.pathname === "/" || u.pathname === "");
  }
  if (kind === "eventsub") {
    return (host === "eventsub.wss.twitch.tv" || /^[a-z0-9-]+\.wss\.twitch\.tv$/.test(host)) && (u.port === "" || u.port === "443");
  }
  return false;
}

function twitchAllowedHttpUrl(rawUrl, kind, allowLoopback = false) {
  if (typeof rawUrl !== "string" || !rawUrl || rawUrl.length > 1024) return false;
  let u;
  try { u = new URL(rawUrl); } catch { return false; }
  if (u.username || u.password) return false;
  if (allowLoopback === true && (u.protocol === "http:" || u.protocol === "https:") && twitchIsLoopbackHost(u.hostname)) {
    return true;
  }
  if (u.protocol !== "https:") return false;
  const host = u.hostname.toLowerCase();
  if (kind === "oauth") return host === "id.twitch.tv" && u.pathname.startsWith("/oauth2/");
  if (kind === "helix") return host === "api.twitch.tv" && u.pathname.startsWith("/helix/");
  return false;
}

function twitchParseChatCommand(raw) {
  if (typeof raw !== "string") return null;
  if (raw.length < 1 || raw.length > TWITCH_SHOW_LIMITS.commandAsciiChars) return null;
  if (!/^[\x20-\x7e]+$/.test(raw)) return null;
  if (/^!buzz$/i.test(raw)) {
    return { action: "buzz", value: null };
  }
  const vmMatch = raw.match(/^!([abcd])$/i);
  if (vmMatch) {
    const map = { a: 0, b: 1, c: 2, d: 3 };
    return { action: "vote", value: map[vmMatch[1].toLowerCase()] };
  }
  const wmMatch = raw.match(/^!wager ([1-9][0-9]*)$/i);
  if (wmMatch) {
    const val = Number(wmMatch[1]);
    if (!Number.isSafeInteger(val) || val < 5 || val > 999999999) return null;
    return { action: "wager", value: val };
  }
  return null;
}

function twitchParseBetCommand(raw) {
  if (typeof raw !== "string") return null;
  if (raw.length < 1 || raw.length > TWITCH_SHOW_LIMITS.commandAsciiChars) return null;
  if (!/^[\x20-\x7e]+$/.test(raw)) return null;
  const m = raw.match(/^!bet (p1|p2|blue|red|cyan|pink|1|2) (all|allin|[1-9][0-9]{0,5})$/i);
  if (!m) return null;
  const sideTok = m[1].toLowerCase();
  const side = (sideTok === "p1" || sideTok === "blue" || sideTok === "cyan" || sideTok === "1") ? 0 : 1;
  const amtTok = m[2].toLowerCase();
  if (amtTok === "all" || amtTok === "allin") {
    return { action: "chat_bet", value: { side, amount: 0, allIn: true } };
  }
  const amount = Number(amtTok);
  if (!Number.isSafeInteger(amount) || amount < 10 || amount > 100000) return null;
  return { action: "chat_bet", value: { side, amount, allIn: false } };
}

function twitchParsePickInput(raw, cols = 6) {
  if (typeof raw !== "string" || raw.length > 12) return null;
  const m = raw.match(/^([A-Za-z])([1-9][0-9]{0,5})$/);
  if (!m) return null;
  const colLetter = m[1].toUpperCase();
  const col = colLetter.charCodeAt(0) - 65;
  if (col < 0 || col >= cols) return null;
  const val = Number(m[2]);
  if (!Number.isSafeInteger(val) || val < 1) return null;
  return { col, colLetter, val };
}

function twitchUnescapeIrcTag(v) {
  if (typeof v !== "string") return "";
  const map = { ":": ";", s: " ", "\\": "\\", r: "\r", n: "\n" };
  return v.slice(0, 1024).replace(/\\([:s\\rn])|\\/g, (_, ch) => (ch && Object.hasOwn(map, ch) ? map[ch] : ""));
}

function twitchParseIrcLine(line) {
  if (typeof line !== "string" || !line) return null;
  if (twitchUtf8ByteLength(line) > TWITCH_SHOW_LIMITS.rawFrameBytes) return null;
  if (/[\r\n\x00]/.test(line)) return null;

  let pos = 0;
  const tags = Object.create(null);
  if (line.charCodeAt(0) === 64) {
    const sp = line.indexOf(" ");
    if (sp < 0) return null;
    const rawTags = line.slice(1, sp).split(";");
    for (const part of rawTags) {
      if (!part) continue;
      const eq = part.indexOf("=");
      const k = eq >= 0 ? part.slice(0, eq) : part;
      if (!k || k === "__proto__" || k === "constructor" || k === "prototype") continue;
      const v = eq >= 0 ? twitchUnescapeIrcTag(part.slice(eq + 1)) : "";
      tags[k] = v;
    }
    pos = sp + 1;
    while (pos < line.length && line.charCodeAt(pos) === 32) pos++;
  }

  let prefixNick = "";
  if (pos < line.length && line.charCodeAt(pos) === 58) {
    const sp = line.indexOf(" ", pos + 1);
    if (sp < 0) return null;
    const prefix = line.slice(pos + 1, sp);
    const bang = prefix.indexOf("!");
    prefixNick = bang > 0 ? prefix.slice(0, bang) : prefix;
    pos = sp + 1;
    while (pos < line.length && line.charCodeAt(pos) === 32) pos++;
  }

  if (pos >= line.length) return null;
  let trailing = "";
  const trailMarker = line.indexOf(" :", pos);
  let headPart = line;
  if (trailMarker >= 0) {
    headPart = line.slice(pos, trailMarker);
    trailing = line.slice(trailMarker + 2);
  } else if (line.charCodeAt(pos) === 58) {
    return null;
  } else {
    headPart = line.slice(pos);
  }

  const tokens = headPart.trim().split(/\s+/).filter(Boolean);
  if (!tokens.length) return null;
  const cmd = tokens[0].toUpperCase();
  const params = tokens.slice(1);

  if (cmd === "PING") {
    const payload = (trailing || params[0] || "tmi.twitch.tv").slice(0, 256);
    if (/[\r\n\x00]/.test(payload)) return null;
    return { kind: "PING", payload };
  }
  if (cmd === "RECONNECT") {
    return { kind: "RECONNECT" };
  }
  if (cmd === "001") {
    return { kind: "WELCOME" };
  }
  if (cmd === "NOTICE") {
    const authFail = /login authentication failed|improperly formatted auth|authentication failed/i.test(trailing);
    return { kind: "NOTICE", authFail };
  }
  if (cmd === "PRIVMSG") {
    const channel = twitchNormalizeChannel(params[0] || "");
    const id = twitchValidateId(tags.id, 128);
    const userId = twitchValidateId(tags["user-id"], 128);
    if (!channel || !id || !userId) return null;
    const displayName = twitchSanitizeDisplayName(tags["display-name"] || prefixNick || "Viewer");
    let bits = 0;
    if (typeof tags.bits === "string" && /^[1-9][0-9]{0,6}$/.test(tags.bits)) {
      const bVal = Number(tags.bits);
      if (Number.isSafeInteger(bVal) && bVal > 0 && bVal <= 10000000) bits = bVal;
    }
    return {
      kind: "PRIVMSG",
      channel,
      id,
      userId,
      displayName,
      bits,
      text: trailing,
    };
  }
  if (cmd === "USERNOTICE") {
    const channel = twitchNormalizeChannel(params[0] || "");
    const msgId = typeof tags["msg-id"] === "string" ? tags["msg-id"].toLowerCase() : "";
    const userId = twitchValidateId(tags["user-id"], 128);
    if (!channel || !userId || !["sub", "resub", "subgift", "submysterygift", "raid"].includes(msgId)) return null;
    const sentTs = twitchValidateId(tags["tmi-sent-ts"] || "", 32) || String(line.length);
    const id = twitchValidateId(tags.id, 128) || twitchValidateId(`un-${msgId}-${userId}-${sentTs}`, 128);
    if (!id) return null;
    const displayName = twitchSanitizeDisplayName(tags["display-name"] || prefixNick || "Viewer");
    const rawCnt = tags["msg-param-mass-gift-count"] || tags["msg-param-viewerCount"] || tags["msg-param-cumulative-months"] || "1";
    const count = /^[1-9][0-9]{0,5}$/.test(String(rawCnt)) ? Math.min(100000, Number(rawCnt)) : 1;
    return {
      kind: "USERNOTICE",
      channel,
      id,
      userId,
      displayName,
      msgId,
      count,
      text: trailing,
    };
  }
  return null;
}

function twitchAllowOutboundIrc(line) {
  if (typeof line !== "string" || line.length < 1 || line.length > 512) return false;
  if (/[\r\n\x00]/.test(line)) return false;
  const m = line.match(/^([A-Z]+)(?: |$)/);
  if (!m) return false;
  return TWITCH_ALLOWED_OUTBOUND_IRC.has(m[1]);
}

function twitchAvailableBackdrops() {
  const out = [...TWITCH_BACKDROP_PRESETS];
  if (typeof MUGEN_DEMO_STAGES !== "undefined" && Array.isArray(MUGEN_DEMO_STAGES)) {
    for (const d of MUGEN_DEMO_STAGES) {
      if (d && typeof d.id === "string" && /^[a-z0-9_-]{1,40}$/i.test(d.id)) {
        out.push({
          id: "demo:" + d.id,
          label: "Stage: " + twitchSanitizeDisplayName(d.name || d.id),
          kind: "mugen",
          arg: "demo:" + d.id,
        });
      }
    }
  }
  return out;
}

function twitchResolveBackdrop(id) {
  if (typeof id !== "string" || !id) return null;
  for (const item of twitchAvailableBackdrops()) {
    if (item.id === id) return { id: item.id, kind: item.kind, arg: item.arg, label: item.label };
  }
  return null;
}

function twitchValidateEventSubMessage(rawObj, ctx = {}) {
  if (!rawObj || typeof rawObj !== "object" || Array.isArray(rawObj)) return null;
  const meta = rawObj.metadata;
  const payload = rawObj.payload;
  if (!meta || typeof meta !== "object" || Array.isArray(meta)) return null;
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;

  const messageId = twitchValidateId(meta.message_id, 128);
  const messageType = typeof meta.message_type === "string" ? meta.message_type : "";
  if (!messageId || !messageType) return null;

  if (messageType === "session_welcome") {
    const sess = payload.session;
    if (!sess || typeof sess !== "object") return null;
    const sessionId = twitchValidateId(sess.id, 128);
    if (!sessionId) return null;
    const rawKa = Number(sess.keepalive_timeout_seconds);
    const keepaliveSeconds = Number.isFinite(rawKa) ? Math.max(5, Math.min(300, Math.round(rawKa))) : 10;
    return { kind: "session_welcome", messageId, sessionId, keepaliveSeconds };
  }

  if (messageType === "session_keepalive") {
    return { kind: "session_keepalive", messageId };
  }

  if (messageType === "session_reconnect") {
    const sess = payload.session;
    const reconnectUrl = sess && typeof sess.reconnect_url === "string" ? sess.reconnect_url : "";
    if (!twitchAllowedWsUrl(reconnectUrl, "eventsub", !!ctx.allowLoopback)) return null;
    return { kind: "session_reconnect", messageId, reconnectUrl };
  }

  if (messageType === "revocation") {
    const status = typeof payload.subscription?.status === "string"
      ? payload.subscription.status.slice(0, 64)
      : "revoked";
    const subscriptionId = twitchValidateId(payload.subscription?.id, 128);
    return { kind: "revocation", messageId, status, subscriptionId };
  }

  if (messageType === "notification") {
    if (
      meta.subscription_type !== "channel.channel_points_custom_reward_redemption.add" ||
      String(meta.subscription_version || "") !== "1"
    ) {
      return null;
    }
    const sub = payload.subscription;
    const ev = payload.event;
    if (!sub || typeof sub !== "object" || !ev || typeof ev !== "object") return null;
    if (
      sub.type !== "channel.channel_points_custom_reward_redemption.add" ||
      String(sub.version || "") !== "1"
    ) {
      return null;
    }
    if (ctx.requireSubscriptionId) {
      const expectedSub = twitchValidateId(ctx.subscriptionId, 128);
      if (!expectedSub || twitchValidateId(sub.id, 128) !== expectedSub) return null;
    } else if (ctx.subscriptionId && twitchValidateId(sub.id, 128) !== ctx.subscriptionId) {
      return null;
    }
    const expectedBroadcaster = twitchValidateId(ctx.broadcasterUserId, 128);
    const evBroadcaster = twitchValidateId(ev.broadcaster_user_id, 128);
    if (!expectedBroadcaster || evBroadcaster !== expectedBroadcaster) return null;
    if (sub.condition && typeof sub.condition === "object" && sub.condition.broadcaster_user_id !== undefined) {
      if (twitchValidateId(sub.condition.broadcaster_user_id, 128) !== expectedBroadcaster) return null;
    }

    const redemptionId = twitchValidateId(ev.id, 128);
    const userId = twitchValidateId(ev.user_id, 128);
    const rewardId = twitchValidateId(ev.reward?.id, 128);
    if (!redemptionId || !userId || !rewardId) return null;

    const rewardMap = ctx.rewardMap instanceof Map ? ctx.rewardMap : null;
    const mapping = rewardMap ? rewardMap.get(rewardId) : null;
    if (!mapping || typeof mapping !== "object") {
      return { kind: "notification_ignored", reason: "unknown_reward", messageId, redemptionId };
    }

    let action = "";
    let value = null;
    if (mapping.action === "pick" || mapping.action === "chat_pick_vote") {
      const parsed = twitchParsePickInput(typeof ev.user_input === "string" ? ev.user_input : "", ctx.cols || 6);
      if (!parsed) {
        return { kind: "notification_ignored", reason: "invalid_pick", messageId, redemptionId };
      }
      action = mapping.action;
      value = parsed;
    } else if (mapping.action === "hint") {
      action = "hint";
      value = null;
    } else if (mapping.action === "backdrop") {
      const resolved = twitchResolveBackdrop(mapping.backdropId || mapping.param);
      if (!resolved) {
        return { kind: "notification_ignored", reason: "invalid_backdrop", messageId, redemptionId };
      }
      action = "backdrop";
      value = resolved.id;
    } else if (mapping.action === "fighter") {
      action = "fighter";
      value = twitchNormalizeFighterParam(mapping.param || "");
    } else if (mapping.action === "fight_mod") {
      action = "fight_mod";
      value = twitchNormalizeFightModParam(mapping.param || ev.user_input || "");
    } else if (mapping.action === "step_mod") {
      action = "step_mod";
      value = twitchNormalizeStepModParam(mapping.param || ev.user_input || "");
    } else if ([
      "donor_category", "cat_vote_start", "hype_bonus", "steal_board", "sfx_callout",
      "points_gag", "hat_prompt", "bet_hype", "song_hint", "callin"
    ].includes(mapping.action)) {
      action = mapping.action;
      if (mapping.action === "hype_bonus" || mapping.action === "bet_hype") {
        const rawP = mapping.param;
        const pct = (rawP === null || rawP === undefined || String(rawP).trim() === "") ? NaN : Number(rawP);
        value = Number.isFinite(pct) ? Math.max(5, Math.min(500, Math.round(pct))) : (mapping.action === "bet_hype" ? 250 : 25);
      } else if (mapping.action === "points_gag") {
        const rawAmt = mapping.param;
        const amt = (rawAmt === null || rawAmt === undefined || String(rawAmt).trim() === "") ? NaN : Number(rawAmt);
        value = Number.isFinite(amt) ? Math.max(100, Math.min(10000000, Math.round(amt))) : 1000000;
      } else {
        value = mapping.param ?? null;
      }
    } else {
      return { kind: "notification_ignored", reason: "unsupported_action", messageId, redemptionId };
    }

    const rawCost = Number(ev.reward?.cost);
    return {
      kind: "notification",
      messageId,
      redemptionId,
      rewardId,
      ruleId: typeof mapping.ruleId === "string" ? mapping.ruleId : "",
      userId,
      displayName: twitchSanitizeDisplayName(ev.user_name || ev.user_login || "Viewer"),
      user_input: twitchSanitizeUserInput(ev.user_input || "", 96),
      reward_title: twitchSanitizeUserInput(ev.reward?.title || "", 48),
      reward_cost: Number.isFinite(rawCost) ? Math.max(0, Math.min(10000000, Math.round(rawCost))) : 0,
      action,
      value,
    };
  }

  return null;
}

function twitchPickHintElimination(correctIdx, eliminatedSet, choiceCount = 4) {
  const elim = eliminatedSet instanceof Set ? eliminatedSet : new Set(Array.isArray(eliminatedSet) ? eliminatedSet : []);
  for (let i = 0; i < choiceCount; i++) {
    if (i === correctIdx || elim.has(i)) continue;
    return i;
  }
  return -1;
}

function twitchResolveVotePlurality(tally, eliminatedSet) {
  const arr = Array.isArray(tally) ? tally : [0, 0, 0, 0];
  const elim = eliminatedSet instanceof Set ? eliminatedSet : new Set(Array.isArray(eliminatedSet) ? eliminatedSet : []);
  let total = 0;
  let maxCount = 0;
  let winner = -1;
  let ties = 0;
  for (let i = 0; i < 4; i++) {
    if (elim.has(i)) continue;
    const c = Math.max(0, Math.floor(Number(arr[i]) || 0));
    total += c;
    if (c > maxCount) {
      maxCount = c;
      winner = i;
      ties = 1;
    } else if (c > 0 && c === maxCount) {
      ties++;
    }
  }
  if (maxCount <= 0 || ties !== 1) {
    return { winner: -1, count: maxCount, total, tied: maxCount > 0 && ties > 1 };
  }
  return { winner, count: maxCount, total, tied: false };
}

/* ================= Creator Action Rules + Polls Engine ================= */
const TWITCH_RULES_STORAGE_KEY = "ra_tw_rules_v1";
const TWITCH_CREATOR_ACTIONS = Object.freeze([
  "donor_category",
  "cat_vote_start",
  "chat_pick_vote",
  "hype_bonus",
  "hint",
  "steal_board",
  "backdrop",
  "sfx_callout",
  "fighter",
  "points_gag",
  "hat_prompt",
  "fight_mod",
  "bet_hype",
  "song_hint",
  "step_mod",
  "callin",
]);
const TWITCH_FIGHT_MOD_PARAMS = new Set([
  "taunt", "meter", "slowmo", "pal", "stage", "combo_reel", "sudden_death", "heal"
]);
function twitchNormalizeFightModParam(raw) {
  const s = typeof raw === "string" ? raw.trim().toLowerCase().replace(/[^a-z0-9_]/g, "") : "";
  return TWITCH_FIGHT_MOD_PARAMS.has(s) ? s : "taunt";
}
const TWITCH_STEP_MOD_PARAMS = new Set(["flash", "burst", "hype", "spin"]);
function twitchNormalizeStepModParam(raw) {
  const s = typeof raw === "string" ? raw.trim().toLowerCase().replace(/[^a-z0-9_]/g, "") : "";
  return TWITCH_STEP_MOD_PARAMS.has(s) ? s : "hype";
}
const TWITCH_FIGHTER_PARAMS = new Set([
  "clash", "attack", "win", "taunt", "pal",
  "p1:attack", "p1:win", "p1:taunt", "p1:pal",
  "p2:attack", "p2:win", "p2:taunt", "p2:pal",
]);

function twitchNormalizeFighterParam(raw) {
  const s = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  return TWITCH_FIGHTER_PARAMS.has(s) ? s : "clash";
}

function twitchParseFighterAction(raw) {
  const param = twitchNormalizeFighterParam(raw);
  if (param === "clash") return { param, kind: "clash", slot: "both", label: "CLASH" };
  if (param === "pal") return { param, kind: "pal", slot: "both", label: "PAL SWAP" };
  if (param.startsWith("p1:") || param.startsWith("p2:")) {
    const slot = param.startsWith("p2:") ? 1 : 0;
    const kind = param.slice(3);
    return { param, kind, slot, label: `P${slot + 1} ${kind.toUpperCase()}` };
  }
  return { param, kind: param, slot: 0, label: param.toUpperCase() };
}
const TWITCH_RULE_TRIGGERS = Object.freeze([
  "bits",
  "sub",
  "gift_sub",
  "raid",
  "chat_cmd",
  "channel_points",
  "manual",
]);

const TWITCH_RULE_PRESETS = Object.freeze({
  chill_quiz: Object.freeze([
    { id: "r_bits_cat", enabled: true, label: "100+ Bits: Donor Picks Category", trigger: "bits", minAmount: 100, cmd: "", rewardId: "", action: "donor_category", param: "", cooldownSec: 20 },
    { id: "r_cmd_hype", enabled: true, label: "!hype: Boost Fever +25%", trigger: "chat_cmd", minAmount: 1, cmd: "!hype", rewardId: "", action: "hype_bonus", param: "25", cooldownSec: 12 },
    { id: "r_man_poll", enabled: true, label: "Start Chat !1-!4 Category Poll", trigger: "manual", minAmount: 1, cmd: "", rewardId: "", action: "cat_vote_start", param: "", cooldownSec: 10 },
    { id: "r_sub_sfx", enabled: true, label: "Sub Shoutout Fanfare", trigger: "sub", minAmount: 1, cmd: "", rewardId: "", action: "sfx_callout", param: "fanfare", cooldownSec: 8 },
  ]),
  chaos_stream: Object.freeze([
    { id: "r_chaos_bits", enabled: true, label: "50+ Bits: Donor Swaps Category", trigger: "bits", minAmount: 50, cmd: "", rewardId: "", action: "donor_category", param: "", cooldownSec: 10 },
    { id: "r_chaos_gift", enabled: true, label: "Gift Sub: Chat Steals Board", trigger: "gift_sub", minAmount: 1, cmd: "", rewardId: "", action: "steal_board", param: "", cooldownSec: 15 },
    { id: "r_chaos_raid", enabled: true, label: "Raid 5+: Gibson 3D Overdrive", trigger: "raid", minAmount: 5, cmd: "", rewardId: "", action: "backdrop", param: "cyber:overdrive", cooldownSec: 20 },
    { id: "r_chaos_hype", enabled: true, label: "!hype: Fever Surge +50%", trigger: "chat_cmd", minAmount: 1, cmd: "!hype", rewardId: "", action: "hype_bonus", param: "50", cooldownSec: 10 },
    { id: "r_chaos_glitch", enabled: true, label: "!glitch: Payphone2Shell 2600Hz", trigger: "chat_cmd", minAmount: 1, cmd: "!glitch", rewardId: "", action: "backdrop", param: "cyber:payphone", cooldownSec: 25 },
    { id: "r_chaos_fight", enabled: true, label: "!fight: M.U.G.E.N. Fighter Clash", trigger: "chat_cmd", minAmount: 1, cmd: "!fight", rewardId: "", action: "fighter", param: "clash", cooldownSec: 10 },
  ]),
  donor_spotlight: Object.freeze([
    { id: "r_don_bits", enabled: true, label: "25+ Bits: Donor Picks Category", trigger: "bits", minAmount: 25, cmd: "", rewardId: "", action: "donor_category", param: "", cooldownSec: 10 },
    { id: "r_don_whale", enabled: true, label: "500+ Bits: Steal Board for Chat", trigger: "bits", minAmount: 500, cmd: "", rewardId: "", action: "steal_board", param: "", cooldownSec: 20 },
    { id: "r_don_sub", enabled: true, label: "New Sub: Donor Picks Category", trigger: "sub", minAmount: 1, cmd: "", rewardId: "", action: "donor_category", param: "", cooldownSec: 15 },
    { id: "r_don_raid", enabled: true, label: "Raid 3+: Hype +50%", trigger: "raid", minAmount: 3, cmd: "", rewardId: "", action: "hype_bonus", param: "50", cooldownSec: 15 },
  ]),
});

function twitchNormalizeRule(raw, idx = 0) {
  if (!raw || typeof raw !== "object") return null;
  const trigger = TWITCH_RULE_TRIGGERS.includes(raw.trigger) ? raw.trigger : "";
  const action = TWITCH_CREATOR_ACTIONS.includes(raw.action) ? raw.action : "";
  if (!trigger || !action) return null;
  const idRaw = typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : `rule_${idx + 1}`;
  const id = twitchValidateId(idRaw.replace(/[^A-Za-z0-9_-]/g, "_"), 64) || `rule_${idx + 1}`;
  let cmd = "";
  if (trigger === "chat_cmd") {
    const rawCmd = String(raw.cmd || "").trim().toLowerCase();
    const withBang = rawCmd.startsWith("!") ? rawCmd : (rawCmd ? "!" + rawCmd : "");
    if (!/^![a-z0-9_-]{1,20}$/.test(withBang)) return null;
    if (/^!(?:buzz|a|b|c|d|wager|pick|1|2|3|4)$/.test(withBang)) return null;
    cmd = withBang;
  }
  const rewardId = trigger === "channel_points" ? twitchValidateId(String(raw.rewardId || "").trim(), 128) : "";
  if (trigger === "channel_points" && !rewardId) return null;
  const minRaw = Number(raw.minAmount);
  const minAmount = Number.isFinite(minRaw) ? Math.max(1, Math.min(1000000, Math.round(minRaw))) : 1;
  const cdRaw = Number(raw.cooldownSec);
  const cooldownSec = Number.isFinite(cdRaw) ? Math.max(0, Math.min(600, Math.round(cdRaw))) : 15;
  const rawParam = typeof raw.param === "number" && Number.isFinite(raw.param)
    ? String(raw.param)
    : (typeof raw.param === "string" ? raw.param : "");
  let param = rawParam.replace(/[^\x20-\x7e]/g, "").trim().slice(0, 64);
  if (action === "backdrop") {
    const resBg = twitchResolveBackdrop(param || "cyber:overdrive");
    param = resBg ? resBg.id : "cyber:overdrive";
  } else if (action === "hype_bonus") {
    const pct = param === "" ? NaN : Number(param);
    param = String(Number.isFinite(pct) ? Math.max(5, Math.min(100, Math.round(pct))) : 25);
  } else if (action === "fighter") {
    param = twitchNormalizeFighterParam(param);
  } else if (action === "fight_mod") {
    param = twitchNormalizeFightModParam(param);
  } else if (action === "step_mod") {
    param = twitchNormalizeStepModParam(param);
  } else if (action === "points_gag") {
    const amt = param === "" ? NaN : Number(param);
    param = String(Number.isFinite(amt) ? Math.max(100, Math.min(10000000, Math.round(amt))) : 1000000);
  } else if (action === "bet_hype") {
    const amt = param === "" ? NaN : Number(param);
    param = String(Number.isFinite(amt) ? Math.max(50, Math.min(5000, Math.round(amt))) : 250);
  }
  const defaultLabel = trigger === "bits"
    ? `${minAmount}+ Bits -> ${action}`
    : trigger === "chat_cmd"
      ? `${cmd} -> ${action}`
      : `${trigger} -> ${action}`;
  const labelRaw = typeof raw.label === "string" ? raw.label.replace(/[^\x20-\x7e]/g, "").trim() : "";
  const label = (labelRaw || defaultLabel).slice(0, 48);
  return {
    id,
    enabled: raw.enabled !== false,
    label,
    trigger,
    minAmount,
    cmd,
    rewardId,
    action,
    param,
    cooldownSec,
  };
}

function twitchNormalizeRuleList(list) {
  const arr = Array.isArray(list) ? list : TWITCH_RULE_PRESETS.chill_quiz;
  const out = [];
  const seen = new Set();
  for (let i = 0; i < arr.length && out.length < 24; i++) {
    const norm = twitchNormalizeRule(arr[i], i);
    if (!norm || seen.has(norm.id)) continue;
    seen.add(norm.id);
    out.push(norm);
  }
  return out;
}

function twitchLoadSavedRules() {
  try {
    if (typeof LS === "object" && LS?.get) {
      const saved = LS.get(TWITCH_RULES_STORAGE_KEY);
      if (Array.isArray(saved)) {
        if (saved.length === 0) return [];
        const normed = twitchNormalizeRuleList(saved);
        if (normed.length) return normed;
      }
    }
  } catch {}
  return twitchNormalizeRuleList(TWITCH_RULE_PRESETS.chill_quiz);
}

function twitchSaveRules(rules) {
  const clean = twitchNormalizeRuleList(rules);
  try {
    if (typeof LS === "object" && LS?.set) LS.set(TWITCH_RULES_STORAGE_KEY, clean);
  } catch {}
  return clean;
}

function twitchParsePollVote(raw) {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  const m = trimmed.match(/^!([1-4])$/);
  if (!m) return null;
  return { action: "cat_vote", value: Number(m[1]) - 1 };
}

function twitchParseChatPickVote(raw, cols = 6) {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  const m = trimmed.match(/^!pick\s+([A-Za-z][1-9][0-9]{0,5})$/i);
  if (!m) return null;
  const parsed = twitchParsePickInput(m[1], cols);
  if (!parsed) return null;
  return { action: "chat_pick_vote", value: parsed };
}

function twitchEvaluateRuleEvent(evt, rules, cooldownMap, nowMs = Date.now(), opts = {}) {
  if (!evt || typeof evt !== "object" || !Array.isArray(rules)) return [];
  const trig = evt.trigger;
  if (!TWITCH_RULE_TRIGGERS.includes(trig)) return [];
  const cdMap = cooldownMap instanceof Map ? cooldownMap : new Map();
  const dryRun = opts && opts.dryRun === true;
  const amt = Math.max(0, Number(evt.amount) || 0);
  const cmd = typeof evt.cmd === "string" ? evt.cmd.trim().toLowerCase() : "";
  const rewId = typeof evt.rewardId === "string" ? evt.rewardId.trim() : "";
  const ruleId = typeof evt.ruleId === "string" ? evt.ruleId.trim() : "";

  const hits = [];
  for (const r of rules) {
    if (!r || !r.enabled || r.trigger !== trig) continue;
    let match = false;
    if (trig === "bits" || trig === "sub" || trig === "gift_sub" || trig === "raid") {
      match = amt >= (r.minAmount || 1);
    } else if (trig === "chat_cmd") {
      match = !!cmd && cmd === r.cmd;
    } else if (trig === "channel_points") {
      match = !!rewId && !!r.rewardId && rewId === r.rewardId;
    } else if (trig === "manual") {
      match = !ruleId || ruleId === r.id;
    }
    if (!match) continue;
    const lastMs = cdMap.get(r.id) || 0;
    if (lastMs && r.cooldownSec > 0 && (nowMs - lastMs) < (r.cooldownSec * 1000)) {
      continue;
    }
    if (!dryRun) cdMap.set(r.id, nowMs);
    let value = r.param || null;
    if (r.action === "hype_bonus") value = Math.max(5, Math.min(100, Math.round(Number(r.param) || 25)));
    hits.push({ rule: r, action: r.action, value });
    if (hits.length >= 2) break;
  }
  return hits;
}

/* Pure-JS SHA-256 fallback used only when crypto.subtle is unavailable (e.g. mocked Node VM context). */
function _twSha256BytesFallback(bytes) {
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const buf = new Uint8Array(paddedLen);
  buf.set(bytes);
  buf[bytes.length] = 0x80;
  const hi = Math.floor(bitLen / 0x100000000);
  const lo = bitLen >>> 0;
  buf[paddedLen - 8] = (hi >>> 24) & 0xff;
  buf[paddedLen - 7] = (hi >>> 16) & 0xff;
  buf[paddedLen - 6] = (hi >>> 8) & 0xff;
  buf[paddedLen - 5] = hi & 0xff;
  buf[paddedLen - 4] = (lo >>> 24) & 0xff;
  buf[paddedLen - 3] = (lo >>> 16) & 0xff;
  buf[paddedLen - 2] = (lo >>> 8) & 0xff;
  buf[paddedLen - 1] = lo & 0xff;

  const w = new Uint32Array(64);
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));
  for (let off = 0; off < paddedLen; off += 64) {
    for (let i = 0; i < 16; i++) {
      const j = off + i * 4;
      w[i] = ((buf[j] << 24) | (buf[j + 1] << 16) | (buf[j + 2] << 8) | buf[j + 3]) >>> 0;
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + temp1) >>> 0;
      d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }
    H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
  }
  const out = new Uint8Array(32);
  for (let i = 0; i < 8; i++) {
    out[i * 4] = (H[i] >>> 24) & 0xff;
    out[i * 4 + 1] = (H[i] >>> 16) & 0xff;
    out[i * 4 + 2] = (H[i] >>> 8) & 0xff;
    out[i * 4 + 3] = H[i] & 0xff;
  }
  return out;
}

function _twBytesToBase64Url(u8) {
  let bin = "";
  for (let i = 0; i < u8.length; i++) bin += String.fromCharCode(u8[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function twitchRandomUrlSafe(byteCount = 32) {
  const arr = new Uint8Array(byteCount);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < arr.length; i++) arr[i] = Math.floor(Math.random() * 256);
  }
  return _twBytesToBase64Url(arr);
}

function twitchSha256Base64UrlSync(asciiStr) {
  const str = String(asciiStr || "");
  const bytes = _twTextEncoder ? _twTextEncoder.encode(str) : Uint8Array.from(str, c => c.charCodeAt(0) & 0xff);
  return _twBytesToBase64Url(_twSha256BytesFallback(bytes));
}

async function twitchSha256Base64Url(asciiStr) {
  const bytes = new TextEncoder().encode(String(asciiStr || ""));
  if (typeof crypto !== "undefined" && crypto.subtle && typeof crypto.subtle.digest === "function") {
    const d = await crypto.subtle.digest("SHA-256", bytes);
    return _twBytesToBase64Url(new Uint8Array(d));
  }
  return _twBytesToBase64Url(_twSha256BytesFallback(bytes));
}

/* ================= Bounded Serial Admission Gate ================= */
function twitchCreateAdmissionGate(opts = {}) {
  const limits = Object.assign({}, TWITCH_SHOW_LIMITS, opts.limits || {});
  const state = {
    epoch: 1,
    roundId: "init",
    paused: false,
    rateDegraded: false,
    blocklist: new Set(),
    perUser: new Map(),
    globalHits: [],
    globalHead: 0,
    dedupe: new Map(),
    roundBuzzUsers: new Set(),
    roundVoteUsers: new Set(),
    roundBetUsers: new Set(),
    pendingQueue: [],
    counters: {
      rawSeen: 0,
      admitted: 0,
      rejectedPhase: 0,
      rejectedBlocked: 0,
      rejectedRate: 0,
      rejectedDedupe: 0,
      rejectedQueue: 0,
      droppedDegraded: 0,
      serialDispatched: 0,
    },
  };

  const pruneDedupe = nowMs => {
    while (state.dedupe.size > 0) {
      const firstKey = state.dedupe.keys().next().value;
      const exp = state.dedupe.get(firstKey);
      if (state.dedupe.size > limits.dedupeIds || (typeof exp === "number" && exp <= nowMs)) {
        state.dedupe.delete(firstKey);
      } else {
        break;
      }
    }
  };

  const recordDedupe = (id, nowMs) => {
    if (!id) return;
    if (state.dedupe.has(id)) state.dedupe.delete(id);
    state.dedupe.set(id, nowMs + limits.dedupeMs);
    pruneDedupe(nowMs);
  };

  const checkUserRate = (userId, nowMs) => {
    let arr = state.perUser.get(userId);
    if (!arr) {
      if (state.perUser.size >= limits.perUserMapMax) {
        const oldestKey = state.perUser.keys().next().value;
        state.perUser.delete(oldestKey);
      }
      arr = [];
      state.perUser.set(userId, arr);
    }
    const cutoff = nowMs - limits.perUserWindowMs;
    while (arr.length && arr[0] <= cutoff) arr.shift();
    if (arr.length >= limits.perUserCommands) return false;
    arr.push(nowMs);
    return true;
  };

  const checkGlobalRate = nowMs => {
    const cutoff = nowMs - 1000;
    while (state.globalHead < state.globalHits.length && state.globalHits[state.globalHead] <= cutoff) {
      state.globalHead++;
    }
    if (state.globalHead > 128) {
      state.globalHits = state.globalHits.slice(state.globalHead);
      state.globalHead = 0;
    }
    const active = state.globalHits.length - state.globalHead;
    if (active >= limits.globalCommandsPerSec) {
      state.rateDegraded = true;
      return false;
    }
    state.rateDegraded = false;
    state.globalHits.push(nowMs);
    return true;
  };

  const reject = (bucket, reason) => {
    state.counters[bucket]++;
    return { ok: false, reason };
  };

  const admit = (rawEnv, nowMs = Date.now()) => {
    state.counters.rawSeen++;
    if (!rawEnv || typeof rawEnv !== "object" || rawEnv.v !== 1) return reject("rejectedPhase", "bad_envelope");
    const uid = twitchValidateId(rawEnv.user_id, 128);
    const evId = twitchValidateId(rawEnv.source_event_id, 128);
    if (!uid || !evId) return reject("rejectedPhase", "bad_identity");

    if (state.paused) return reject("rejectedPhase", "paused");
    if (state.blocklist.has(uid)) return reject("rejectedBlocked", "blocked");
    if (rawEnv.epoch !== state.epoch || rawEnv.round_id !== state.roundId) {
      return reject("rejectedPhase", "stale_epoch_or_round");
    }

    if (!checkUserRate(uid, nowMs)) return reject("rejectedRate", "user_rate");
    if (!checkGlobalRate(nowMs)) {
      state.counters.droppedDegraded++;
      return reject("rejectedRate", "global_rate");
    }

    pruneDedupe(nowMs);
    const extraId = rawEnv.extra_dedupe_id ? twitchValidateId(rawEnv.extra_dedupe_id, 128) : "";
    if (state.dedupe.has(evId) || (extraId && state.dedupe.has(extraId))) {
      return reject("rejectedDedupe", "duplicate_event");
    }

    if (rawEnv.action === "buzz") {
      if (state.roundBuzzUsers.has(uid)) return reject("rejectedDedupe", "user_already_buzzed");
    } else if (rawEnv.action === "vote") {
      if (state.roundVoteUsers.has(uid)) return reject("rejectedDedupe", "user_already_voted");
    } else if (rawEnv.action === "chat_bet") {
      if (state.roundBetUsers.has(uid)) return reject("rejectedDedupe", "user_already_bet");
    }

    if (state.pendingQueue.length >= limits.pendingIntents) {
      return reject("rejectedQueue", "queue_full");
    }

    recordDedupe(evId, nowMs);
    if (extraId) recordDedupe(extraId, nowMs);

    if (rawEnv.action === "buzz") {
      if (state.roundBuzzUsers.size >= limits.roundUsersMax) return reject("rejectedQueue", "round_user_cap");
      state.roundBuzzUsers.add(uid);
    } else if (rawEnv.action === "vote") {
      if (state.roundVoteUsers.size >= limits.roundUsersMax) return reject("rejectedQueue", "round_user_cap");
      state.roundVoteUsers.add(uid);
    } else if (rawEnv.action === "chat_bet") {
      if (state.roundBetUsers.size >= limits.roundUsersMax) return reject("rejectedQueue", "round_user_cap");
      state.roundBetUsers.add(uid);
    }

    const clean = {
      v: 1,
      epoch: rawEnv.epoch,
      round_id: rawEnv.round_id,
      source: String(rawEnv.source || "twitch-irc"),
      source_event_id: evId,
      user_id: uid,
      display_name: twitchSanitizeDisplayName(rawEnv.display_name || "Viewer"),
      user_input: twitchSanitizeUserInput(rawEnv.user_input || "", 96),
      reward_title: twitchSanitizeUserInput(rawEnv.reward_title || "", 48),
      reward_cost: Number.isFinite(Number(rawEnv.reward_cost)) ? Math.max(0, Math.min(10000000, Math.round(Number(rawEnv.reward_cost)))) : 0,
      action: rawEnv.action,
      value: rawEnv.value === undefined ? null : rawEnv.value,
      received_ms: Number.isFinite(rawEnv.received_ms) ? rawEnv.received_ms : nowMs,
    };
    state.pendingQueue.push(clean);
    state.counters.admitted++;
    return { ok: true, size: state.pendingQueue.length };
  };

  const drainSerial = handler => {
    if (typeof handler !== "function") return 0;
    let processed = 0;
    while (state.pendingQueue.length) {
      if (state.paused) break;
      const item = state.pendingQueue.shift();
      if (!item || item.epoch !== state.epoch || item.round_id !== state.roundId) {
        state.counters.rejectedPhase++;
        continue;
      }
      state.counters.serialDispatched++;
      processed++;
      handler(item);
    }
    return processed;
  };

  const newRound = (roundId, force = false) => {
    const nextId = String(roundId || "round");
    if (!force && nextId === state.roundId) return false;
    state.roundId = nextId;
    state.roundBuzzUsers.clear();
    state.roundVoteUsers.clear();
    state.roundBetUsers.clear();
    state.pendingQueue.length = 0;
    return true;
  };

  const newEpoch = (roundId = "board:0") => {
    state.epoch++;
    newRound(roundId, true);
    return state.epoch;
  };

  const setPaused = v => {
    state.paused = !!v;
    if (state.paused) state.pendingQueue.length = 0;
  };

  const blockUser = userId => {
    const uid = twitchValidateId(userId, 128);
    if (!uid) return false;
    if (state.blocklist.size >= limits.blocklistMax) {
      const oldest = state.blocklist.values().next().value;
      state.blocklist.delete(oldest);
    }
    state.blocklist.add(uid);
    return true;
  };

  const unblockUser = userId => state.blocklist.delete(String(userId || ""));
  const clearBlocklist = () => state.blocklist.clear();

  const resetAll = (clearBlocked = false) => {
    state.paused = false;
    state.rateDegraded = false;
    state.perUser.clear();
    state.globalHits = [];
    state.globalHead = 0;
    state.dedupe.clear();
    if (clearBlocked) state.blocklist.clear();
    newEpoch("board:0");
  };

  const snapshotCounters = () => ({
    ...state.counters,
    epoch: state.epoch,
    roundId: state.roundId,
    paused: state.paused,
    rateDegraded: state.rateDegraded,
    queued: state.pendingQueue.length,
    dedupeSize: state.dedupe.size,
    blockedCount: state.blocklist.size,
  });

  return {
    admit,
    drainSerial,
    newRound,
    newEpoch,
    setPaused,
    blockUser,
    unblockUser,
    clearBlocklist,
    resetAll,
    snapshotCounters,
    get epoch() { return state.epoch; },
    get roundId() { return state.roundId; },
    get paused() { return state.paused; },
    get rateDegraded() { return state.rateDegraded; },
    get blocklist() { return state.blocklist; },
  };
}

/* ================= Read-Only Anonymous IRC Client ================= */
function twitchCreateIrcClient(opts = {}) {
  const wsFactory = opts.wsFactory || (url => {
    if (typeof WebSocket !== "function") throw new Error("WebSocket unavailable");
    return new WebSocket(url, "irc");
  });
  const setTimer = opts.setTimer || ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = opts.clearTimer || (id => clearTimeout(id));
  const randFn = opts.random || Math.random;
  const nowFn = opts.now || Date.now;
  const onCommand = opts.onCommand || (() => {});
  const onStateChange = opts.onStateChange || (() => {});

  let status = "OFF";
  let channel = "";
  let ws = null;
  let gen = 0;
  let attempt = 0;
  let retryTimer = 0;
  let allowLoopback = false;
  let wsUrl = TWITCH_IRC_URL;
  let outboundBlocked = 0;
  let pongSent = 0;
  let lastError = "";

  const setStatus = (next, err = "") => {
    status = next;
    lastError = err ? String(err).slice(0, 120) : "";
    onStateChange({ status, channel, error: lastError, outboundBlocked, pongSent });
  };

  const cancelRetry = () => {
    if (retryTimer) {
      clearTimer(retryTimer);
      retryTimer = 0;
    }
  };

  const closeSocket = (sendQuit = false) => {
    const curWs = ws;
    if (!curWs) return;
    if (sendQuit && curWs.readyState === 1) {
      sendRaw("QUIT");
    }
    ws = null;
    try { curWs.close(1000, "closed"); } catch {}
  };

  const sendRaw = line => {
    if (!twitchAllowOutboundIrc(line)) {
      outboundBlocked++;
      return false;
    }
    if (!ws || ws.readyState !== 1) return false;
    try {
      ws.send(line + "\r\n");
      return true;
    } catch {
      return false;
    }
  };

  const randomJustinfan = () => "justinfan" + (10000 + Math.floor(randFn() * 899999));

  const scheduleReconnect = myGen => {
    if (myGen !== gen || !channel) return;
    cancelRetry();
    const steps = TWITCH_SHOW_LIMITS.backoffStepsMs;
    const cap = steps[Math.min(attempt, steps.length - 1)];
    attempt++;
    const delayMs = Math.max(100, Math.round(randFn() * cap));
    setStatus("BACKOFF", lastError || "Reconnecting to chat...");
    retryTimer = setTimer(() => {
      retryTimer = 0;
      if (myGen !== gen || !channel) return;
      openSocket(myGen);
    }, delayMs);
  };

  const openSocket = myGen => {
    if (myGen !== gen || !channel) return;
    if (!twitchAllowedWsUrl(wsUrl, "irc", allowLoopback)) {
      setStatus("DEGRADED", "Blocked unexpected chat WebSocket URL");
      return;
    }
    closeSocket(false);
    setStatus("CONNECTING");
    let sock;
    try {
      sock = wsFactory(wsUrl);
    } catch {
      scheduleReconnect(myGen);
      return;
    }
    ws = sock;

    sock.onopen = () => {
      if (myGen !== gen || ws !== sock) {
        try { sock.close(); } catch {}
        return;
      }
      sendRaw("CAP REQ :twitch.tv/tags twitch.tv/commands");
      sendRaw("PASS SCHMOOPIIE");
      sendRaw("NICK " + randomJustinfan());
      sendRaw("JOIN #" + channel);
    };

    sock.onmessage = ev => {
      if (myGen !== gen || ws !== sock) return;
      const raw = typeof ev?.data === "string" ? ev.data : "";
      if (!raw || twitchUtf8ByteLength(raw) > TWITCH_SHOW_LIMITS.rawFrameBytes) return;
      const lines = raw.split("\r\n");
      for (const line of lines) {
        if (!line) continue;
        const parsed = twitchParseIrcLine(line);
        if (!parsed) continue;
        if (parsed.kind === "WELCOME") {
          attempt = 0;
          if (status !== "LIVE") setStatus("LIVE");
          continue;
        }
        if (parsed.kind === "PING") {
          if (sendRaw("PONG :" + parsed.payload)) pongSent++;
          continue;
        }
        if (parsed.kind === "RECONNECT") {
          scheduleReconnect(myGen);
          closeSocket(false);
          return;
        }
        if (parsed.kind === "NOTICE" && parsed.authFail) {
          cancelRetry();
          gen++;
          closeSocket(false);
          setStatus("DEGRADED", "Anonymous chat login rejected - manual couch play stays active");
          return;
        }
        if (parsed.kind === "PRIVMSG") {
          if (parsed.channel !== channel) continue;
          if (status !== "LIVE") {
            attempt = 0;
            setStatus("LIVE");
          }
          const cmd = twitchParseChatCommand(parsed.text) || twitchParseBetCommand(parsed.text);
          if (cmd) {
            onCommand({
              source: "twitch-irc",
              source_event_id: parsed.id,
              user_id: parsed.userId,
              display_name: parsed.displayName,
              action: cmd.action,
              value: cmd.value,
              received_ms: nowFn(),
            });
          } else {
            const pv = twitchParsePollVote(parsed.text);
            if (pv) {
              onCommand({
                source: "twitch-irc",
                source_event_id: twitchDeriveEventId(parsed.id, "pv"),
                user_id: parsed.userId,
                display_name: parsed.displayName,
                action: pv.action,
                value: pv.value,
                received_ms: nowFn(),
              });
            } else {
              const pkv = twitchParseChatPickVote(parsed.text);
              if (pkv) {
                onCommand({
                  source: "twitch-irc",
                  source_event_id: twitchDeriveEventId(parsed.id, "pk"),
                  user_id: parsed.userId,
                  display_name: parsed.displayName,
                  action: pkv.action,
                  value: pkv.value,
                  received_ms: nowFn(),
                });
              } else {
                const tok = String(parsed.text || "").trim().split(/\s+/)[0].toLowerCase();
                if (/^![a-z0-9_-]{1,20}$/.test(tok)) {
                  onCommand({
                    source: "twitch-irc",
                    source_event_id: twitchDeriveEventId(parsed.id, "cmd"),
                    user_id: parsed.userId,
                    display_name: parsed.displayName,
                    kind: "rule_event",
                    trigger: "chat_cmd",
                    cmd: tok,
                    received_ms: nowFn(),
                  });
                }
              }
            }
          }
          if (parsed.bits > 0) {
            onCommand({
              source: "twitch-irc",
              source_event_id: twitchDeriveEventId(parsed.id, "bits"),
              user_id: parsed.userId,
              display_name: parsed.displayName,
              kind: "rule_event",
              trigger: "bits",
              amount: parsed.bits,
              received_ms: nowFn(),
            });
          }
        }
        if (parsed.kind === "USERNOTICE") {
          if (parsed.channel !== channel) continue;
          if (status !== "LIVE") {
            attempt = 0;
            setStatus("LIVE");
          }
          const trig = (parsed.msgId === "subgift" || parsed.msgId === "submysterygift")
            ? "gift_sub"
            : (parsed.msgId === "raid" ? "raid" : "sub");
          onCommand({
            source: "twitch-irc",
            source_event_id: parsed.id,
            user_id: parsed.userId,
            display_name: parsed.displayName,
            kind: "rule_event",
            trigger: trig,
            amount: parsed.count,
            received_ms: nowFn(),
          });
        }
      }
    };

    sock.onerror = () => {
      if (myGen !== gen || ws !== sock) return;
      lastError = "Chat socket error";
    };

    sock.onclose = () => {
      if (myGen !== gen || ws !== sock) return;
      ws = null;
      if (status === "DEGRADED" || status === "OFF" || status === "CLOSED") return;
      scheduleReconnect(myGen);
    };
  };

  const connect = (rawChannel, connOpts = {}) => {
    const norm = twitchNormalizeChannel(rawChannel);
    if (!norm) return false;
    gen++;
    cancelRetry();
    closeSocket(false);
    channel = norm;
    attempt = 0;
    allowLoopback = connOpts.allowLoopback === true;
    wsUrl = typeof connOpts.url === "string" && connOpts.url ? connOpts.url : TWITCH_IRC_URL;
    if (!twitchAllowedWsUrl(wsUrl, "irc", allowLoopback)) {
      channel = "";
      setStatus("DEGRADED", "Blocked unexpected chat endpoint");
      return false;
    }
    openSocket(gen);
    return true;
  };

  const disconnect = (targetStatus = "OFF") => {
    gen++;
    cancelRetry();
    closeSocket(true);
    channel = "";
    attempt = 0;
    allowLoopback = false;
    wsUrl = TWITCH_IRC_URL;
    setStatus(targetStatus === "CLOSED" ? "CLOSED" : "OFF");
  };

  return {
    connect,
    disconnect,
    sendRaw,
    getStatus: () => ({ status, channel, error: lastError, outboundBlocked, pongSent }),
  };
}

/* ================= Optional OAuth PKCE / DCF + EventSub Client ================= */
function twitchCreateChannelPointsClient(opts = {}) {
  const wsFactory = opts.wsFactory || (url => {
    if (typeof WebSocket !== "function") throw new Error("WebSocket unavailable");
    return new WebSocket(url);
  });
  const fetchFn = opts.fetchFn || ((url, opt = {}) => {
    if (opt?.signal && typeof fetch === "function") return fetch(url, opt);
    if (typeof fetchTimed === "function") return fetchTimed(url, opt);
    if (typeof fetch === "function") return fetch(url, opt);
    return Promise.reject(new Error("fetch unavailable"));
  });
  const openPopupFn = opts.openPopup || ((url, name, feat) => (typeof window !== "undefined" && typeof window.open === "function" ? window.open(url, name, feat) : null));
  const addWinListener = opts.addWinListener || ((ev, fn) => (typeof addEventListener === "function" ? addEventListener(ev, fn) : null));
  const removeWinListener = opts.removeWinListener || ((ev, fn) => (typeof removeEventListener === "function" ? removeEventListener(ev, fn) : null));
  const setTimer = opts.setTimer || ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = opts.clearTimer || (id => clearTimeout(id));
  const setInt = opts.setIntervalFn || ((fn, ms) => setInterval(fn, ms));
  const clearInt = opts.clearIntervalFn || (id => clearInterval(id));
  const randFn = opts.random || Math.random;
  const nowFn = opts.now || Date.now;
  const isStageOnFn = opts.isStageOn || (() => (typeof partyStageOn === "function" ? partyStageOn() : false));
  const onRedemption = opts.onRedemption || (() => {});
  const onStateChange = opts.onStateChange || (() => {});

  /* Strictly closure-only auth & socket state; never written to storage, DOM, logs, or URLs. */
  let authGen = 0;
  let accessToken = null;
  let tokenClientId = "";
  let tokenBroadcasterId = "";
  let tokenExpiresAt = 0;
  let pendingOAuth = null;
  let msgListener = null;
  let popupWatchTimer = 0;
  let dcfAbort = null;
  let dcfActive = false;
  let dcfPollTimer = 0;
  let dcfPollResolve = null;

  let status = "OFF";
  let lastError = "";
  let rewardMap = new Map();
  let rewards = [];
  let allowLoopback = false;
  let endpoints = {
    authorizeUrl: TWITCH_OAUTH_AUTHORIZE_URL,
    tokenUrl: TWITCH_OAUTH_TOKEN_URL,
    validateUrl: TWITCH_OAUTH_VALIDATE_URL,
    deviceUrl: TWITCH_OAUTH_DEVICE_URL,
    helixUrl: TWITCH_HELIX_SUBS_URL,
    rewardsUrl: TWITCH_HELIX_REWARDS_URL,
    eventsubUrl: TWITCH_EVENTSUB_URL,
  };

  let wsGen = 0;
  let activeWs = null;
  let pendingWs = null;
  let sessionId = "";
  let subscriptionId = "";
  let keepaliveSeconds = 10;
  let attempt = 0;
  let keepaliveTimer = 0;
  let reconnectDeadlineTimer = 0;
  let backoffTimer = 0;
  let expiryTimer = 0;

  const setStatus = (next, err = "") => {
    status = next;
    lastError = err ? String(err).slice(0, 140) : "";
    onStateChange({
      status,
      error: lastError,
      consentPending: !!(pendingOAuth || dcfActive),
      subActive: !!subscriptionId,
      hasSession: !!accessToken,
      rewardsCount: rewards.length,
    });
  };

  const clearDcfPollTimer = () => {
    if (dcfPollTimer) { clearTimer(dcfPollTimer); dcfPollTimer = 0; }
    if (dcfPollResolve) {
      const res = dcfPollResolve;
      dcfPollResolve = null;
      res();
    }
  };

  const clearPendingOAuth = (closePop = true, cancelReason = "") => {
    const p = pendingOAuth;
    pendingOAuth = null;
    if (popupWatchTimer) {
      clearInt(popupWatchTimer);
      popupWatchTimer = 0;
    }
    if (msgListener) {
      removeWinListener("message", msgListener);
      msgListener = null;
    }
    if (closePop && p?.popup) {
      try { p.popup.close(); } catch {}
    }
    if (cancelReason && typeof p?.cancel === "function") {
      p.cancel(cancelReason);
    }
  };

  const clearTimers = () => {
    if (keepaliveTimer) { clearTimer(keepaliveTimer); keepaliveTimer = 0; }
    if (reconnectDeadlineTimer) { clearTimer(reconnectDeadlineTimer); reconnectDeadlineTimer = 0; }
    if (backoffTimer) { clearTimer(backoffTimer); backoffTimer = 0; }
    if (expiryTimer) { clearTimer(expiryTimer); expiryTimer = 0; }
    clearDcfPollTimer();
  };

  const closeSockets = () => {
    const a = activeWs; activeWs = null;
    const p = pendingWs; pendingWs = null;
    try { a?.close(1000, "closed"); } catch {}
    try { p?.close(1000, "closed"); } catch {}
  };

  const wipeAuth = () => {
    authGen++;
    accessToken = null;
    tokenClientId = "";
    tokenBroadcasterId = "";
    tokenExpiresAt = 0;
    subscriptionId = "";
    sessionId = "";
    keepaliveSeconds = 10;
    rewards = [];
    dcfActive = false;
    if (dcfAbort) {
      try { dcfAbort.abort(); } catch {}
      dcfAbort = null;
    }
    clearDcfPollTimer();
    clearPendingOAuth(true, "canceled");
  };

  const armKeepalive = (seconds = 10, myGen = wsGen) => {
    if (keepaliveTimer) { clearTimer(keepaliveTimer); keepaliveTimer = 0; }
    const waitMs = (Math.max(5, Math.min(300, seconds)) + 5) * 1000;
    keepaliveTimer = setTimer(() => {
      keepaliveTimer = 0;
      if (myGen !== wsGen) return;
      scheduleFreshReconnect(myGen, "EventSub keepalive timeout");
    }, waitMs);
  };

  const scheduleFreshReconnect = (myGen, reason = "Reconnecting EventSub...") => {
    if (myGen !== wsGen || !accessToken) return;
    if (keepaliveTimer) { clearTimer(keepaliveTimer); keepaliveTimer = 0; }
    if (reconnectDeadlineTimer) { clearTimer(reconnectDeadlineTimer); reconnectDeadlineTimer = 0; }
    closeSockets();
    subscriptionId = "";
    sessionId = "";
    const steps = TWITCH_SHOW_LIMITS.backoffStepsMs;
    const cap = steps[Math.min(attempt, steps.length - 1)];
    attempt++;
    const delayMs = Math.max(100, Math.round(randFn() * cap));
    setStatus("CONNECTING", reason);
    backoffTimer = setTimer(() => {
      backoffTimer = 0;
      if (myGen !== wsGen || !accessToken) return;
      dialEventSub(endpoints.eventsubUrl, false, myGen);
    }, delayMs);
  };

  const validateToken = async (tokStr, expectedClientId, expectedBroadcasterId, validateUrl = endpoints.validateUrl, loopbackFlag = allowLoopback) => {
    if (!tokStr || typeof tokStr !== "string") throw new Error("Empty access token");
    if (!twitchAllowedHttpUrl(validateUrl, "oauth", loopbackFlag)) {
      throw new Error("Blocked unexpected validate endpoint");
    }
    const r = await fetchFn(validateUrl, {
      method: "GET",
      headers: { Authorization: "OAuth " + tokStr },
      credentials: "omit",
      referrerPolicy: "no-referrer",
      cache: "no-store",
    });
    const j = await r.json().catch(() => null);
    if (!r.ok || !j || typeof j !== "object") throw new Error("Token validation failed");
    if (j.client_id !== expectedClientId) throw new Error("Token client_id mismatch");
    const scopes = Array.isArray(j.scopes) ? j.scopes : [];
    if (!scopes.includes(TWITCH_CHANNEL_POINTS_SCOPE)) {
      throw new Error("Missing required channel:read:redemptions scope");
    }
    const expSec = Number(j.expires_in);
    if (!Number.isFinite(expSec) || expSec <= 0) throw new Error("Expired or invalid token TTL");
    const uid = twitchValidateId(j.user_id, 128);
    if (!uid || uid !== expectedBroadcasterId) {
      throw new Error("Token user_id must match broadcaster user_id");
    }
    return { expiresIn: expSec };
  };

  const createSubscription = async (myGen, sid) => {
    if (myGen !== wsGen || !accessToken || !sid) return;
    if (!twitchAllowedHttpUrl(endpoints.helixUrl, "helix", allowLoopback)) {
      disconnect("AUTH_ERROR", "Blocked unexpected Helix URL");
      return;
    }
    try {
      const r = await fetchFn(endpoints.helixUrl, {
        method: "POST",
        headers: {
          Authorization: "Bearer " + accessToken,
          "Client-Id": tokenClientId,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          type: "channel.channel_points_custom_reward_redemption.add",
          version: "1",
          condition: { broadcaster_user_id: tokenBroadcasterId },
          transport: { method: "websocket", session_id: sid },
        }),
        credentials: "omit",
        referrerPolicy: "no-referrer",
        cache: "no-store",
      });
      if (myGen !== wsGen) return;
      const j = await r.json().catch(() => null);
      if (myGen !== wsGen) return;
      if (r.status === 401 || r.status === 403) {
        disconnect("AUTH_ERROR", "Channel Points subscription unauthorized");
        return;
      }
      if (!r.ok) {
        scheduleFreshReconnect(myGen, "EventSub subscribe HTTP " + r.status);
        return;
      }
      const subRow = Array.isArray(j?.data) ? j.data[0] : j?.data;
      const subId = twitchValidateId(subRow?.id, 128);
      if (!subId) {
        scheduleFreshReconnect(myGen, "EventSub subscribe missing subscription id");
        return;
      }
      subscriptionId = subId;
      attempt = 0;
      setStatus("LIVE");
      fetchCustomRewards().catch(() => {});
    } catch {
      if (myGen === wsGen) scheduleFreshReconnect(myGen, "EventSub subscribe network failure");
    }
  };

  const fetchCustomRewards = async () => {
    if (!accessToken || !tokenClientId || !tokenBroadcasterId) return { ok: false, error: "not_connected", rewards: [] };
    const rUrl = endpoints.rewardsUrl || TWITCH_HELIX_REWARDS_URL;
    if (!twitchAllowedHttpUrl(rUrl, "helix", allowLoopback)) {
      return { ok: false, error: "blocked_url", rewards: [] };
    }
    const myGen = wsGen;
    try {
      const qSep = rUrl.includes("?") ? "&" : "?";
      const fullUrl = `${rUrl}${qSep}broadcaster_id=${encodeURIComponent(tokenBroadcasterId)}`;
      const r = await fetchFn(fullUrl, {
        method: "GET",
        headers: {
          Authorization: "Bearer " + accessToken,
          "Client-Id": tokenClientId,
        },
        credentials: "omit",
        referrerPolicy: "no-referrer",
        cache: "no-store",
      });
      if (myGen !== wsGen) return { ok: false, error: "stale", rewards: [] };
      const j = await r.json().catch(() => null);
      if (myGen !== wsGen) return { ok: false, error: "stale", rewards: [] };
      if (!r.ok) return { ok: false, error: "http_" + r.status, rewards: [] };
      rewards = twitchParseCustomRewardsResponse(j);
      setStatus(status, lastError);
      return { ok: true, rewards: rewards.map(x => ({ ...x })) };
    } catch {
      return { ok: false, error: "fetch_failed", rewards: [] };
    }
  };

  const dialEventSub = (url, isDirectedReconnect, myGen) => {
    if (myGen !== wsGen || !accessToken) return;
    if (!twitchAllowedWsUrl(url, "eventsub", allowLoopback)) {
      disconnect("AUTH_ERROR", "Blocked unexpected EventSub WebSocket URL");
      return;
    }
    let sock;
    try {
      sock = wsFactory(url);
    } catch {
      if (isDirectedReconnect) {
        scheduleFreshReconnect(myGen, "Directed reconnect failed");
      } else {
        scheduleFreshReconnect(myGen, "EventSub connect failed");
      }
      return;
    }

    if (isDirectedReconnect) {
      if (pendingWs && pendingWs !== sock) {
        try { pendingWs.close(1000, "superseded"); } catch {}
      }
      pendingWs = sock;
      if (reconnectDeadlineTimer) clearTimer(reconnectDeadlineTimer);
      reconnectDeadlineTimer = setTimer(() => {
        reconnectDeadlineTimer = 0;
        if (myGen !== wsGen || pendingWs !== sock) return;
        try { sock.close(1000, "deadline"); } catch {}
        pendingWs = null;
        scheduleFreshReconnect(myGen, "Directed reconnect timeout");
      }, TWITCH_SHOW_LIMITS.eventsubReconnectDeadlineMs);
    } else {
      closeSockets();
      activeWs = sock;
    }

    sock.onmessage = ev => {
      if (myGen !== wsGen || (sock !== activeWs && sock !== pendingWs)) return;
      const raw = typeof ev?.data === "string" ? ev.data : "";
      if (!raw || twitchUtf8ByteLength(raw) > TWITCH_SHOW_LIMITS.rawFrameBytes) return;
      let obj;
      try { obj = JSON.parse(raw); } catch { return; }

      const parsed = twitchValidateEventSubMessage(obj, {
        broadcasterUserId: tokenBroadcasterId,
        subscriptionId,
        requireSubscriptionId: true,
        rewardMap,
        allowLoopback,
      });
      if (!parsed) return;

      if (parsed.kind === "session_welcome") {
        if (sock === pendingWs) {
          if (reconnectDeadlineTimer) { clearTimer(reconnectDeadlineTimer); reconnectDeadlineTimer = 0; }
          const old = activeWs;
          activeWs = sock;
          pendingWs = null;
          if (old && old !== sock) {
            try { old.close(1000, "reconnected"); } catch {}
          }
          sessionId = parsed.sessionId;
          keepaliveSeconds = parsed.keepaliveSeconds;
          armKeepalive(keepaliveSeconds, myGen);
          if (!subscriptionId) createSubscription(myGen, sessionId);
          else setStatus("LIVE");
          return;
        }
        sessionId = parsed.sessionId;
        keepaliveSeconds = parsed.keepaliveSeconds;
        armKeepalive(keepaliveSeconds, myGen);
        if (isDirectedReconnect && subscriptionId) {
          setStatus("LIVE");
        } else {
          createSubscription(myGen, sessionId);
        }
        return;
      }

      if (parsed.kind === "session_keepalive") {
        if (sock !== activeWs) return;
        armKeepalive(keepaliveSeconds, myGen);
        return;
      }

      if (parsed.kind === "session_reconnect") {
        if (sock !== activeWs) return;
        dialEventSub(parsed.reconnectUrl, true, myGen);
        return;
      }

      if (parsed.kind === "revocation") {
        if (subscriptionId && parsed.subscriptionId && parsed.subscriptionId !== subscriptionId) return;
        disconnect("OFF", "Channel Points subscription revoked (" + parsed.status + ")");
        return;
      }

      if (parsed.kind === "notification_ignored") {
        if (sock === activeWs) armKeepalive(keepaliveSeconds, myGen);
        return;
      }

      if (parsed.kind === "notification") {
        if (sock !== activeWs || !subscriptionId) return;
        armKeepalive(keepaliveSeconds, myGen);
        onRedemption({
          source: "twitch-eventsub",
          source_event_id: parsed.messageId,
          extra_dedupe_id: parsed.redemptionId,
          rewardId: parsed.rewardId,
          ruleId: parsed.ruleId || "",
          user_id: parsed.userId,
          display_name: parsed.displayName,
          user_input: parsed.user_input || "",
          reward_title: parsed.reward_title || "",
          reward_cost: parsed.reward_cost || 0,
          action: parsed.action,
          value: parsed.value,
          received_ms: nowFn(),
        });
      }
    };

    sock.onerror = () => {
      if (myGen !== wsGen) return;
      lastError = "EventSub socket error";
    };

    sock.onclose = () => {
      if (myGen !== wsGen) return;
      if (sock === pendingWs) {
        pendingWs = null;
        if (reconnectDeadlineTimer) { clearTimer(reconnectDeadlineTimer); reconnectDeadlineTimer = 0; }
        if (!activeWs && accessToken && status !== "OFF" && status !== "AUTH_ERROR" && status !== "CLOSED") {
          scheduleFreshReconnect(myGen, "Directed reconnect closed");
        }
        return;
      }
      if (sock !== activeWs) return;
      activeWs = null;
      if (pendingWs) return;
      if (!accessToken || status === "OFF" || status === "AUTH_ERROR" || status === "CLOSED") return;
      scheduleFreshReconnect(myGen, "EventSub disconnected");
    };
  };

  const buildEndpoints = cfg => ({
    allowLoopback: cfg?.allowLoopback === true,
    endpoints: Object.assign({
      authorizeUrl: TWITCH_OAUTH_AUTHORIZE_URL,
      tokenUrl: TWITCH_OAUTH_TOKEN_URL,
      validateUrl: TWITCH_OAUTH_VALIDATE_URL,
      deviceUrl: TWITCH_OAUTH_DEVICE_URL,
      helixUrl: TWITCH_HELIX_SUBS_URL,
      rewardsUrl: TWITCH_HELIX_REWARDS_URL,
      eventsubUrl: TWITCH_EVENTSUB_URL,
    }, cfg?.endpoints || {}),
  });

  const activateTokenSession = async (tokStr, cid, bid, rMap, ep, loopbackFlag, expectedAuthGen = null) => {
    const localEndpoints = Object.assign({
      authorizeUrl: TWITCH_OAUTH_AUTHORIZE_URL,
      tokenUrl: TWITCH_OAUTH_TOKEN_URL,
      validateUrl: TWITCH_OAUTH_VALIDATE_URL,
      deviceUrl: TWITCH_OAUTH_DEVICE_URL,
      helixUrl: TWITCH_HELIX_SUBS_URL,
      rewardsUrl: TWITCH_HELIX_REWARDS_URL,
      eventsubUrl: TWITCH_EVENTSUB_URL,
    }, ep || {});
    const localAllowLoopback = loopbackFlag === true;
    const myAuthGen = expectedAuthGen !== null ? expectedAuthGen : ++authGen;
    const val = await validateToken(tokStr, cid, bid, localEndpoints.validateUrl, localAllowLoopback);
    if (myAuthGen !== authGen) return false;

    endpoints = localEndpoints;
    allowLoopback = localAllowLoopback;
    const myGen = ++wsGen;
    clearTimers();
    closeSockets();
    keepaliveSeconds = 10;
    accessToken = tokStr;
    tokenClientId = cid;
    tokenBroadcasterId = bid;
    rewardMap = rMap instanceof Map ? new Map(rMap) : new Map();
    tokenExpiresAt = nowFn() + val.expiresIn * 1000;
    subscriptionId = "";
    sessionId = "";
    attempt = 0;

    const msLeft = Math.max(1000, Math.min(86400 * 1000, (val.expiresIn - 15) * 1000));
    expiryTimer = setTimer(() => {
      expiryTimer = 0;
      if (myGen !== wsGen) return;
      disconnect("OFF", "Channel Points session expired - reconnect to resume");
    }, msLeft);

    setStatus("CONNECTING");
    dialEventSub(endpoints.eventsubUrl, false, myGen);
    return true;
  };

  const startPkceConsent = cfg => {
    if (isStageOnFn()) {
      setStatus("AUTH_ERROR", "Exit Stage Mode before authorizing Channel Points");
      return Promise.resolve({ ok: false, error: "stage_active" });
    }
    const cid = twitchValidateId(cfg?.clientId, 128);
    const bid = twitchValidateId(cfg?.broadcasterUserId, 128);
    if (!cid || !bid) {
      setStatus("AUTH_ERROR", "Valid Client ID and Broadcaster User ID are required");
      return Promise.resolve({ ok: false, error: "invalid_config" });
    }
    const { allowLoopback: localAllowLoopback, endpoints: localEndpoints } = buildEndpoints(cfg);
    if (!twitchAllowedHttpUrl(localEndpoints.authorizeUrl, "oauth", localAllowLoopback) ||
        !twitchAllowedHttpUrl(localEndpoints.tokenUrl, "oauth", localAllowLoopback)) {
      setStatus("AUTH_ERROR", "Blocked unexpected OAuth URL");
      return Promise.resolve({ ok: false, error: "blocked_url" });
    }

    const origin = typeof location === "object" && location?.origin ? location.origin : "http://127.0.0.1:8600";
    const redirectUri = typeof cfg?.redirectUri === "string" && cfg.redirectUri ? cfg.redirectUri : (origin + "/oauth-callback.html");
    let expectedOrigin;
    try {
      expectedOrigin = new URL(redirectUri).origin;
    } catch {
      setStatus("AUTH_ERROR", "Invalid OAuth redirect URI");
      return Promise.resolve({ ok: false, error: "invalid_config" });
    }

    const myAuthGen = ++authGen;
    dcfActive = false;
    if (dcfAbort) {
      try { dcfAbort.abort(); } catch {}
      dcfAbort = null;
    }
    clearDcfPollTimer();
    clearPendingOAuth(true, "superseded");

    const state = twitchRandomUrlSafe(24);
    const verifier = twitchRandomUrlSafe(48);
    const challenge = twitchSha256Base64UrlSync(verifier);

    const authUrl = localEndpoints.authorizeUrl + "?" + new URLSearchParams({
      client_id: cid,
      redirect_uri: redirectUri,
      response_type: "code",
      scope: TWITCH_CHANNEL_POINTS_SCOPE,
      code_challenge: challenge,
      code_challenge_method: "S256",
      state,
    }).toString();

    const popup = openPopupFn(authUrl, "dayamp_twitch_oauth", "popup=yes,width=520,height=720");
    if (!popup) {
      setStatus("AUTH_ERROR", "Popup blocked - allow popup or use Device Code Flow");
      return Promise.resolve({ ok: false, error: "popup_blocked" });
    }

    return new Promise(resolve => {
      let settled = false;
      const finish = res => {
        if (settled) return;
        settled = true;
        resolve(res);
      };

      pendingOAuth = {
        authGen: myAuthGen,
        state,
        verifier,
        clientId: cid,
        broadcasterUserId: bid,
        rewardMap: cfg?.rewardMap instanceof Map ? cfg.rewardMap : new Map(),
        redirectUri,
        expectedOrigin,
        popup,
        endpoints: { ...localEndpoints },
        allowLoopback: localAllowLoopback,
        cancel: reason => finish({ ok: false, error: reason || "canceled" }),
      };
      setStatus("CONSENT");

      popupWatchTimer = setInt(() => {
        if (!pendingOAuth || pendingOAuth.authGen !== myAuthGen) return;
        if (pendingOAuth.popup && pendingOAuth.popup.closed) {
          clearPendingOAuth(false);
          setStatus("OFF", "Authorization window closed");
          finish({ ok: false, error: "popup_closed" });
        }
      }, 400);

      msgListener = async ev => {
        const cur = pendingOAuth;
        if (!cur || cur.authGen !== authGen) return;
        if (!ev || ev.origin !== cur.expectedOrigin) return;
        if (ev.source !== cur.popup) return;
        const d = ev.data;
        if (!d || typeof d !== "object" || d.type !== "dayamp-twitch-oauth-cb") return;

        /* Consume single-use OAuth state immediately before any async work or validation. */
        clearPendingOAuth(true);
        if (cur.authGen !== authGen) {
          finish({ ok: false, error: "canceled" });
          return;
        }

        if (d.error) {
          setStatus("AUTH_ERROR", "OAuth canceled (" + String(d.error).slice(0, 40) + ")");
          finish({ ok: false, error: "oauth_error" });
          return;
        }
        if (typeof d.state !== "string" || d.state !== cur.state || typeof d.code !== "string" || !d.code) {
          setStatus("AUTH_ERROR", "OAuth state mismatch - rejected");
          finish({ ok: false, error: "state_mismatch" });
          return;
        }

        try {
          setStatus("CONNECTING");
          const tr = await fetchFn(cur.endpoints.tokenUrl, {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({
              client_id: cur.clientId,
              code: d.code,
              code_verifier: cur.verifier,
              grant_type: "authorization_code",
              redirect_uri: cur.redirectUri,
            }).toString(),
            credentials: "omit",
            referrerPolicy: "no-referrer",
            cache: "no-store",
          });
          if (cur.authGen !== authGen) {
            finish({ ok: false, error: "canceled" });
            return;
          }
          const tj = await tr.json().catch(() => null);
          if (cur.authGen !== authGen) {
            finish({ ok: false, error: "canceled" });
            return;
          }
          if (!tr.ok || !tj || typeof tj.access_token !== "string" || !tj.access_token) {
            throw new Error("PKCE token exchange rejected");
          }
          const activated = await activateTokenSession(
            tj.access_token,
            cur.clientId,
            cur.broadcasterUserId,
            cur.rewardMap,
            cur.endpoints,
            cur.allowLoopback,
            cur.authGen
          );
          if (!activated || cur.authGen !== authGen) {
            finish({ ok: false, error: "canceled" });
            return;
          }
          finish({ ok: true });
        } catch (err) {
          if (cur.authGen !== authGen) {
            finish({ ok: false, error: "canceled" });
            return;
          }
          wipeAuth();
          setStatus("AUTH_ERROR", err?.message || "Channel Points auth failed");
          finish({ ok: false, error: err?.message || "auth_failed" });
        }
      };

      addWinListener("message", msgListener);
    });
  };

  const startDeviceCodeFlow = async cfg => {
    if (isStageOnFn()) {
      setStatus("AUTH_ERROR", "Exit Stage Mode before authorizing Channel Points");
      return { ok: false, error: "stage_active" };
    }
    const cid = twitchValidateId(cfg?.clientId, 128);
    const bid = twitchValidateId(cfg?.broadcasterUserId, 128);
    if (!cid || !bid) {
      setStatus("AUTH_ERROR", "Valid Client ID and Broadcaster User ID are required");
      return { ok: false, error: "invalid_config" };
    }
    const { allowLoopback: localAllowLoopback, endpoints: localEndpoints } = buildEndpoints(cfg);
    if (!twitchAllowedHttpUrl(localEndpoints.deviceUrl, "oauth", localAllowLoopback) ||
        !twitchAllowedHttpUrl(localEndpoints.tokenUrl, "oauth", localAllowLoopback)) {
      setStatus("AUTH_ERROR", "Blocked unexpected Device Code endpoint");
      return { ok: false, error: "blocked_url" };
    }

    wsGen++;
    clearTimers();
    closeSockets();
    wipeAuth();
    const myAuthGen = authGen;
    endpoints = localEndpoints;
    allowLoopback = localAllowLoopback;
    dcfActive = true;
    dcfAbort = typeof AbortController === "function" ? new AbortController() : null;
    const myAbort = dcfAbort;
    setStatus("CONSENT");
    try {
      const r = await fetchFn(localEndpoints.deviceUrl, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: cid,
          scopes: TWITCH_CHANNEL_POINTS_SCOPE,
        }).toString(),
        credentials: "omit",
        referrerPolicy: "no-referrer",
        cache: "no-store",
        signal: myAbort?.signal,
      });
      if (myAuthGen !== authGen || !dcfActive || myAbort?.signal?.aborted) {
        return { ok: false, error: "canceled" };
      }
      const j = await r.json().catch(() => null);
      if (myAuthGen !== authGen || !dcfActive || myAbort?.signal?.aborted) {
        return { ok: false, error: "canceled" };
      }
      if (!r.ok || !j || !j.device_code || !j.user_code || !j.verification_uri) {
        throw new Error("Device Code start failed");
      }
      if (typeof cfg?.onCode === "function") {
        cfg.onCode({
          userCode: String(j.user_code).slice(0, 32),
          verificationUri: String(j.verification_uri).slice(0, 256),
          expiresIn: Number(j.expires_in) || 600,
        });
      }

      const intervalMs = Math.max(200, Math.min(15000, (Number(j.interval) || 5) * 1000));
      const deadline = nowFn() + Math.max(1000, Math.min(1800000, (Number(j.expires_in) || 600) * 1000));
      while (myAuthGen === authGen && dcfActive && !myAbort?.signal?.aborted && nowFn() < deadline) {
        await new Promise(res => {
          dcfPollResolve = res;
          dcfPollTimer = setTimer(() => {
            dcfPollTimer = 0;
            if (dcfPollResolve === res) dcfPollResolve = null;
            res();
          }, cfg?.pollMs || intervalMs);
        });
        if (myAuthGen !== authGen || !dcfActive || myAbort?.signal?.aborted) {
          return { ok: false, error: "canceled" };
        }
        const tr = await fetchFn(localEndpoints.tokenUrl, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            client_id: cid,
            grant_type: "urn:ietf:params:oauth:grant-type:device_code",
            device_code: String(j.device_code),
            scopes: TWITCH_CHANNEL_POINTS_SCOPE,
          }).toString(),
          credentials: "omit",
          referrerPolicy: "no-referrer",
          cache: "no-store",
          signal: myAbort?.signal,
        });
        if (myAuthGen !== authGen || !dcfActive || myAbort?.signal?.aborted) {
          return { ok: false, error: "canceled" };
        }
        const tj = await tr.json().catch(() => null);
        if (myAuthGen !== authGen || !dcfActive || myAbort?.signal?.aborted) {
          return { ok: false, error: "canceled" };
        }
        if (tr.ok && tj && typeof tj.access_token === "string" && tj.access_token) {
          dcfActive = false;
          const activated = await activateTokenSession(
            tj.access_token,
            cid,
            bid,
            cfg?.rewardMap instanceof Map ? cfg.rewardMap : new Map(),
            localEndpoints,
            localAllowLoopback,
            myAuthGen
          );
          if (!activated || myAuthGen !== authGen) {
            return { ok: false, error: "canceled" };
          }
          return { ok: true };
        }
        const errMsg = String(tj?.message || tj?.error || "");
        if (/authorization_pending|slow_down/i.test(errMsg)) continue;
        if (tr.status === 400 && !errMsg) continue;
        throw new Error(errMsg || "Device Code rejected");
      }
      if (myAuthGen !== authGen || !dcfActive || myAbort?.signal?.aborted) {
        return { ok: false, error: "canceled" };
      }
      throw new Error("Device Code timed out or canceled");
    } catch (err) {
      if (myAuthGen !== authGen) {
        return { ok: false, error: "canceled" };
      }
      const wasCanceled = myAbort?.signal?.aborted;
      wipeAuth();
      setStatus(wasCanceled ? "OFF" : "AUTH_ERROR", wasCanceled ? "" : (err?.message || "Device Code auth failed"));
      return { ok: false, error: err?.message || "dcf_failed" };
    }
  };

  const disconnect = (targetStatus = "OFF", err = "") => {
    wsGen++;
    clearTimers();
    closeSockets();
    wipeAuth();
    allowLoopback = false;
    rewardMap = new Map();
    const safeStatus = targetStatus === "AUTH_ERROR" || targetStatus === "CLOSED" ? targetStatus : "OFF";
    setStatus(safeStatus, err);
  };

  const setRewardMap = nextMap => {
    rewardMap = nextMap instanceof Map ? new Map(nextMap) : new Map();
  };

  const isConsentPending = () => !!(pendingOAuth || dcfActive);

  return {
    startPkceConsent,
    startDeviceCodeFlow,
    activateTokenSession,
    fetchCustomRewards,
    setRewardMap,
    disconnect,
    isConsentPending,
    getStatus: () => ({
      status,
      error: lastError,
      consentPending: isConsentPending(),
      subActive: !!subscriptionId,
      hasSession: !!accessToken,
      sessionIdSet: !!sessionId,
      rewards: rewards.map(r => ({ ...r })),
    }),
  };
}

let _twToastTimer = 0;
function twitchClearRedemptionToast() {
  if (_twToastTimer) { clearTimeout(_twToastTimer); _twToastTimer = 0; }
  if (typeof document !== "undefined") {
    try { document.getElementById("tw_cp_toast")?.remove?.(); } catch {}
  }
}
function twitchShowRedemptionToast(intent) {
  if (!intent || typeof document === "undefined") return false;
  try {
    let el = document.getElementById("tw_cp_toast");
    if (!el && document.body && typeof document.createElement === "function") {
      el = document.createElement("div");
      el.id = "tw_cp_toast";
      el.setAttribute("role", "status");
      el.setAttribute("aria-live", "polite");
      document.body.appendChild(el);
    }
    if (!el) return false;
    const who = twitchSanitizeDisplayName(intent.display_name || "Viewer");
    const rawTitle = twitchSanitizeUserInput(intent.reward_title || intent.action || "Channel Points", 48);
    const costTxt = intent.reward_cost > 0 ? ` (${intent.reward_cost.toLocaleString()} pts)` : "";
    const msgTxt = intent.user_input ? ` — "${twitchSanitizeUserInput(intent.user_input, 72)}"` : "";
    el.textContent = `[CHANNEL POINTS] ${who} redeemed ${rawTitle}${costTxt}${msgTxt}`;
    el.hidden = false;
    el.classList?.add?.("show");
    if (_twToastTimer) clearTimeout(_twToastTimer);
    _twToastTimer = setTimeout(() => {
      _twToastTimer = 0;
      const cur = typeof document !== "undefined" ? document.getElementById("tw_cp_toast") : null;
      if (cur) { cur.classList?.remove?.("show"); cur.hidden = true; }
    }, 3400);
    return true;
  } catch { return false; }
}

/* ================= Shared Session Orchestrator + Host UI ================= */
var twitchShow = (() => {
  const gate = twitchCreateAdmissionGate();
  let attached = null;
  let lastChatViewer = null;
  let uiListeners = new Set();
  let rules = twitchLoadSavedRules();
  const ruleCooldowns = new Map();
  let manualSeq = 0;
  let hostCfg = {
    channel: "",
    clientId: "",
    broadcasterUserId: "",
    rewardPickId: "",
    rewardHintId: "",
    rewardBackdropId: "",
    rewardBackdropPreset: "cyber:overdrive",
    allowChatWagers: true,
    panelOpen: false,
  };

  const emitUi = () => {
    const snap = getStatus();
    for (const fn of uiListeners) {
      try { fn(snap); } catch {}
    }
  };

  const dispatchIntent = intent => {
    if (!attached || typeof attached.onIntent !== "function") return;
    lastChatViewer = { user_id: intent.user_id, display_name: intent.display_name, action: intent.action };
    if (intent.source === "twitch-eventsub" || intent.source === "cp-sim") {
      twitchShowRedemptionToast(intent);
    }
    attached.onIntent(intent);
    if (intent.action === "fighter" && attached.game !== "jeopardy" && attached.game !== "dayfight" && typeof mugenReact === "function") {
      const parsed = twitchParseFighterAction(intent.value);
      mugenReact(parsed.kind, { slot: parsed.slot, label: intent.display_name, ensure: true, force: true });
    }
    emitUi();
  };

  const handleIncoming = rawEnv => {
    if (!attached) return { ok: false, reason: "no_game" };
    const nowMs = Number.isFinite(rawEnv.received_ms) ? rawEnv.received_ms : Date.now();
    if (rawEnv.kind === "rule_event") {
      if (gate.paused) return { ok: false, reason: "paused" };
      const uid = twitchValidateId(rawEnv.user_id, 128);
      if (!uid) return { ok: false, reason: "bad_identity" };
      if (gate.blocklist.has(uid)) return { ok: false, reason: "blocked" };
      const hits = twitchEvaluateRuleEvent(rawEnv, rules, ruleCooldowns, nowMs, { dryRun: true });
      if (!hits.length) return { ok: false, reason: "no_matching_rule" };
      let lastRes = { ok: false, reason: "no_matching_rule" };
      for (const hit of hits) {
        const subRes = handleIncoming({
          source: rawEnv.source || "twitch-irc",
          source_event_id: twitchDeriveEventId(rawEnv.source_event_id || "ev", hit.rule.id),
          user_id: uid,
          display_name: rawEnv.display_name,
          action: hit.action,
          value: hit.value,
          received_ms: nowMs,
        });
        if (subRes.ok) {
          ruleCooldowns.set(hit.rule.id, nowMs);
          lastRes = subRes;
        } else if (!lastRes.ok) {
          lastRes = subRes;
        }
      }
      return lastRes;
    }
    let cpRule = null;
    if (rawEnv.source === "twitch-eventsub" && rawEnv.ruleId) {
      if (gate.paused) return { ok: false, reason: "paused" };
      cpRule = rules.find(r => r.id === rawEnv.ruleId) || null;
      if (!cpRule || !cpRule.enabled) return { ok: false, reason: "rule_disabled" };
      const lastMs = ruleCooldowns.get(cpRule.id) || 0;
      if (lastMs && cpRule.cooldownSec > 0 && (nowMs - lastMs) < (cpRule.cooldownSec * 1000)) {
        return { ok: false, reason: "rule_cooldown" };
      }
    }
    let normValue = rawEnv.value;
    if (rawEnv.action === "hype_bonus" || rawEnv.action === "bet_hype") {
      const pct = (normValue === null || normValue === undefined || String(normValue).trim() === "") ? NaN : Number(normValue);
      normValue = Number.isFinite(pct) ? Math.max(5, Math.min(5000, Math.round(pct))) : (rawEnv.action === "bet_hype" ? 250 : 25);
    } else if (rawEnv.action === "points_gag") {
      const amt = (normValue === null || normValue === undefined || String(normValue).trim() === "") ? NaN : Number(normValue);
      normValue = Number.isFinite(amt) ? Math.max(100, Math.min(10000000, Math.round(amt))) : 1000000;
    } else if (rawEnv.action === "fight_mod") {
      normValue = twitchNormalizeFightModParam(normValue || rawEnv.user_input || "");
    } else if (rawEnv.action === "step_mod") {
      normValue = twitchNormalizeStepModParam(normValue || rawEnv.user_input || "");
    }
    const env = {
      v: 1,
      epoch: gate.epoch,
      round_id: gate.roundId,
      source: rawEnv.source,
      source_event_id: rawEnv.source_event_id,
      extra_dedupe_id: rawEnv.extra_dedupe_id || "",
      user_id: rawEnv.user_id,
      display_name: rawEnv.display_name,
      user_input: twitchSanitizeUserInput(rawEnv.user_input || "", 96),
      reward_title: twitchSanitizeUserInput(rawEnv.reward_title || "", 48),
      reward_cost: Number.isFinite(Number(rawEnv.reward_cost)) ? Math.max(0, Math.min(10000000, Math.round(Number(rawEnv.reward_cost)))) : 0,
      action: rawEnv.action,
      value: normValue,
      received_ms: nowMs,
    };
    const res = gate.admit(env, nowMs);
    if (res.ok) {
      if (cpRule) ruleCooldowns.set(cpRule.id, nowMs);
      gate.drainSerial(dispatchIntent);
    }
    emitUi();
    return res;
  };

  const irc = twitchCreateIrcClient({
    onCommand: handleIncoming,
    onStateChange: () => emitUi(),
  });

  const cp = twitchCreateChannelPointsClient({
    onRedemption: handleIncoming,
    onStateChange: () => emitUi(),
  });

  const buildRewardMap = (cfg = hostCfg) => {
    const map = new Map();
    const pid = twitchValidateId(cfg.rewardPickId, 128);
    const hid = twitchValidateId(cfg.rewardHintId, 128);
    const bid = twitchValidateId(cfg.rewardBackdropId, 128);
    if (pid) map.set(pid, { action: "pick" });
    if (hid) map.set(hid, { action: "hint" });
    if (bid) map.set(bid, { action: "backdrop", backdropId: cfg.rewardBackdropPreset || "cyber:overdrive" });
    for (const r of rules) {
      if (!r.enabled || r.trigger !== "channel_points" || !r.rewardId) continue;
      map.set(r.rewardId, {
        ruleId: r.id,
        action: r.action,
        param: r.param || null,
        backdropId: r.action === "backdrop" ? (r.param || "cyber:overdrive") : undefined,
      });
    }
    return map;
  };

  const autoEnableStreamer = () => {
    try {
      if (typeof streamer === "boolean" && !streamer) {
        streamer = true;
        if (typeof LS === "object" && LS?.set) LS.set("ra_stream", true);
      }
    } catch {}
  };

  const attachGame = opts => {
    attached = opts && typeof opts === "object" ? opts : null;
    lastChatViewer = null;
    gate.newEpoch(opts?.roundId || "board:0");
    emitUi();
  };

  const detachGame = gameName => {
    if (!attached || (gameName && attached.game !== gameName)) return;
    attached = null;
    lastChatViewer = null;
    gate.newEpoch("idle");
    emitUi();
  };

  const setRound = (roundId, force = false) => {
    if (gate.newRound(roundId, force)) emitUi();
  };

  const newEpoch = roundId => {
    const ep = gate.newEpoch(roundId || "board:0");
    lastChatViewer = null;
    emitUi();
    return ep;
  };

  const connectChat = (rawChan, connOpts = {}) => {
    const norm = twitchNormalizeChannel(rawChan);
    if (!norm) return false;
    hostCfg.channel = norm;
    autoEnableStreamer();
    const ok = irc.connect(norm, connOpts);
    emitUi();
    return ok;
  };

  const disconnectChat = () => {
    irc.disconnect("OFF");
    emitUi();
  };

  const startChannelPointsPkce = (cfg = {}) => {
    const merged = Object.assign({}, hostCfg, cfg);
    hostCfg.clientId = twitchValidateId(merged.clientId, 128);
    hostCfg.broadcasterUserId = twitchValidateId(merged.broadcasterUserId, 128);
    hostCfg.rewardPickId = String(merged.rewardPickId || "").trim();
    hostCfg.rewardHintId = String(merged.rewardHintId || "").trim();
    hostCfg.rewardBackdropId = String(merged.rewardBackdropId || "").trim();
    hostCfg.rewardBackdropPreset = String(merged.rewardBackdropPreset || "cyber:overdrive");
    autoEnableStreamer();
    const rMap = buildRewardMap(merged);
    return cp.startPkceConsent({
      clientId: hostCfg.clientId,
      broadcasterUserId: hostCfg.broadcasterUserId,
      rewardMap: rMap,
      redirectUri: merged.redirectUri,
      endpoints: merged.endpoints,
      allowLoopback: merged.allowLoopback === true,
    });
  };

  const startChannelPointsDcf = async (cfg = {}) => {
    const merged = Object.assign({}, hostCfg, cfg);
    hostCfg.clientId = twitchValidateId(merged.clientId, 128);
    hostCfg.broadcasterUserId = twitchValidateId(merged.broadcasterUserId, 128);
    hostCfg.rewardPickId = String(merged.rewardPickId || "").trim();
    hostCfg.rewardHintId = String(merged.rewardHintId || "").trim();
    hostCfg.rewardBackdropId = String(merged.rewardBackdropId || "").trim();
    hostCfg.rewardBackdropPreset = String(merged.rewardBackdropPreset || "cyber:overdrive");
    autoEnableStreamer();
    const rMap = buildRewardMap(merged);
    return cp.startDeviceCodeFlow({
      clientId: hostCfg.clientId,
      broadcasterUserId: hostCfg.broadcasterUserId,
      rewardMap: rMap,
      endpoints: merged.endpoints,
      allowLoopback: merged.allowLoopback === true,
      pollMs: merged.pollMs,
      onCode: merged.onCode,
    });
  };

  const disconnectChannelPoints = () => {
    cp.disconnect("OFF");
    emitUi();
  };

  const setPaused = v => {
    gate.setPaused(v);
    emitUi();
  };

  const blockUser = uid => {
    const ok = gate.blockUser(uid);
    emitUi();
    return ok;
  };

  const unblockUser = uid => {
    const ok = gate.unblockUser(uid);
    emitUi();
    return ok;
  };

  const clearBlocklist = () => {
    gate.clearBlocklist();
    emitUi();
  };

  const setAllowChatWagers = v => {
    hostCfg.allowChatWagers = !!v;
    emitUi();
  };

  const syncRulesSideEffects = () => {
    cp.setRewardMap(buildRewardMap(hostCfg));
    emitUi();
  };

  const setRules = nextList => {
    rules = twitchSaveRules(nextList);
    syncRulesSideEffects();
    return rules.map(r => ({ ...r }));
  };

  const addRule = rawRule => {
    const norm = twitchNormalizeRule(rawRule, rules.length);
    if (!norm) return null;
    if (!rules.some(r => r.id === norm.id) && rules.length >= 24) return null;
    rules = twitchSaveRules([...rules.filter(r => r.id !== norm.id), norm]);
    syncRulesSideEffects();
    return { ...norm };
  };

  const removeRule = ruleId => {
    const before = rules.length;
    rules = twitchSaveRules(rules.filter(r => r.id !== ruleId));
    syncRulesSideEffects();
    return rules.length !== before;
  };

  const toggleRule = ruleId => {
    rules = twitchSaveRules(rules.map(r => (r.id === ruleId ? { ...r, enabled: !r.enabled } : r)));
    syncRulesSideEffects();
    return rules.map(r => ({ ...r }));
  };

  const applyPreset = presetKey => {
    if (typeof presetKey !== "string" || !Object.hasOwn(TWITCH_RULE_PRESETS, presetKey)) return false;
    const preset = TWITCH_RULE_PRESETS[presetKey];
    if (!preset) return false;
    rules = twitchSaveRules(preset);
    ruleCooldowns.clear();
    syncRulesSideEffects();
    return true;
  };

  const triggerDonorAction = (action, value = null, displayName = "Host") => {
    if (!attached || !TWITCH_CREATOR_ACTIONS.includes(action)) return { ok: false, reason: "invalid_action" };
    const cleanName = twitchSanitizeDisplayName(displayName || "Host");
    const normVal = action === "hype_bonus"
      ? Math.max(5, Math.min(100, Math.round(Number(value) || 25)))
      : action === "bet_hype"
        ? Math.max(50, Math.min(5000, Math.round(Number(value) || 250)))
        : action === "points_gag"
          ? Math.max(100, Math.min(10000000, Math.round(Number(value) || 1000000)))
          : action === "backdrop"
            ? (twitchResolveBackdrop(value)?.id || "cyber:overdrive")
            : action === "fighter"
              ? twitchNormalizeFighterParam(value)
              : action === "fight_mod"
                ? twitchNormalizeFightModParam(value)
                : action === "step_mod"
                  ? twitchNormalizeStepModParam(value)
                  : value;
    manualSeq++;
    dispatchIntent({
      v: 1,
      epoch: gate.epoch,
      round_id: gate.roundId,
      source: "creator-manual",
      source_event_id: `manual-${manualSeq}`,
      user_id: "host-manual",
      display_name: cleanName,
      user_input: "",
      reward_title: "",
      reward_cost: 0,
      action,
      value: normVal,
      received_ms: Date.now(),
    });
    return { ok: true };
  };

  const simulateRedemption = (opts = {}) => {
    if (!attached) return { ok: false, reason: "no_game" };
    const o = opts && typeof opts === "object" ? opts : {};
    const act = String(o.action || "points_gag");
    if (!TWITCH_CREATOR_ACTIONS.includes(act) && act !== "pick") return { ok: false, reason: "invalid_action" };
    manualSeq++;
    const userId = twitchValidateId(String(o.userId || ("sim-" + manualSeq)), 128) || ("sim-" + manualSeq);
    const displayName = twitchSanitizeDisplayName(o.displayName || "ChatVIP");
    const userInput = twitchSanitizeUserInput(o.userInput || o.user_input || "", 96);
    const title = twitchSanitizeUserInput(o.title || act.replace(/_/g, " ").toUpperCase(), 48);
    const rawCost = Number(o.cost);
    const cost = Number.isFinite(rawCost) ? Math.max(0, Math.min(10000000, Math.round(rawCost))) : 500;
    const evId = (typeof o.eventId === "string" && twitchValidateId(o.eventId, 128)) || `sim-${manualSeq}-${Date.now()}`;
    let val = o.value ?? null;
    if (act === "pick" && !val && userInput) {
      val = twitchParsePickInput(userInput, 6);
      if (!val) return { ok: false, reason: "bad_pick" };
    }
    return handleIncoming({
      source: "cp-sim",
      source_event_id: evId,
      user_id: userId,
      display_name: displayName,
      user_input: userInput,
      reward_title: title,
      reward_cost: cost,
      action: act,
      value: val,
      received_ms: Date.now(),
    });
  };

  const simulateChatBet = (opts = {}) => {
    if (!attached) return { ok: false, reason: "no_game" };
    const o = opts && typeof opts === "object" ? opts : {};
    const side = (o.side === 1 || String(o.side).toLowerCase() === "p2") ? 1 : 0;
    const allIn = !!o.allIn;
    const rawAmt = Number(o.amount);
    const amount = allIn ? 0 : (Number.isFinite(rawAmt) ? Math.max(10, Math.min(100000, Math.round(rawAmt))) : 250);
    const displayName = twitchSanitizeDisplayName(o.displayName || (side === 0 ? "ChatP1Fan" : "ChatP2Fan"));
    const defId = "chat-" + (displayName.toLowerCase().replace(/[^a-z0-9_-]/g, "") || String(++manualSeq));
    const userId = twitchValidateId(String(o.userId || defId), 128) || ("chat-" + (++manualSeq));
    manualSeq++;
    const evId = (typeof o.eventId === "string" && twitchValidateId(o.eventId, 128)) || `cbet-${manualSeq}-${Date.now()}`;
    return handleIncoming({
      source: "chat-sim",
      source_event_id: evId,
      user_id: userId,
      display_name: displayName,
      user_input: "",
      reward_title: "",
      reward_cost: 0,
      action: "chat_bet",
      value: { side, amount, allIn },
      received_ms: Number.isFinite(o.received_ms) ? o.received_ms : Date.now(),
    });
  };

  const fireManualRule = (ruleId, donorName = "TestDonor") => {
    const rule = rules.find(r => r.id === ruleId);
    if (!rule) return { ok: false, reason: "missing_rule" };
    const val = rule.action === "hype_bonus"
      ? Math.max(5, Math.min(100, Math.round(Number(rule.param) || 25)))
      : (rule.param || null);
    return triggerDonorAction(rule.action, val, donorName || "TestDonor");
  };

  const teardown = (clearBlocked = false) => {
    irc.disconnect("CLOSED");
    cp.disconnect("CLOSED");
    gate.resetAll(clearBlocked);
    ruleCooldowns.clear();
    attached = null;
    lastChatViewer = null;
    hostCfg.panelOpen = false;
    twitchClearRedemptionToast();
    emitUi();
  };

  const isActive = () => {
    const is = irc.getStatus().status;
    const cs = cp.getStatus().status;
    return is !== "OFF" && is !== "CLOSED" || (cs !== "OFF" && cs !== "CLOSED");
  };

  const getStatus = () => ({
    chat: irc.getStatus(),
    points: cp.getStatus(),
    gate: gate.snapshotCounters(),
    active: isActive(),
    consentPending: cp.isConsentPending(),
    lastViewer: lastChatViewer ? { ...lastChatViewer } : null,
    rulesCount: rules.filter(r => r.enabled).length,
    config: { ...hostCfg },
  });

  const onUi = fn => {
    if (typeof fn !== "function") return () => {};
    uiListeners.add(fn);
    return () => uiListeners.delete(fn);
  };

  return {
    attachGame,
    detachGame,
    setRound,
    newEpoch,
    connectChat,
    disconnectChat,
    startChannelPointsPkce,
    startChannelPointsDcf,
    disconnectChannelPoints,
    fetchRewards: () => cp.fetchCustomRewards(),
    setPaused,
    blockUser,
    unblockUser,
    clearBlocklist,
    setAllowChatWagers,
    getRules: () => rules.map(r => ({ ...r })),
    setRules,
    addRule,
    removeRule,
    toggleRule,
    applyPreset,
    triggerDonorAction,
    simulateRedemption,
    simulateChatBet,
    fireManualRule,
    teardown,
    isActive,
    isConsentPending: () => cp.isConsentPending(),
    getStatus,
    getBlocklist: () => Array.from(gate.blocklist),
    getGate: () => gate,
    getConfig: () => hostCfg,
    buildRewardMap,
    onUi,
    injectIntentForTest: handleIncoming,
  };
})();

function twitchShowTeardown(clearBlocked = false) {
  twitchShow.teardown(clearBlocked);
}

function twitchShowIsConsentPending() {
  return twitchShow.isConsentPending();
}

function twitchMountHostPanel(hostRoot, gameName, opts = {}) {
  if (!hostRoot || typeof document === "undefined") return null;
  let panel = hostRoot.querySelector("#tw_host_panel");
  const cfg = twitchShow.getConfig();
  if (!panel) {
    panel = document.createElement("div");
    panel.id = "tw_host_panel";
    panel.hidden = !cfg.panelOpen;

    const hd = document.createElement("div");
    hd.className = "tw_hp_hd";
    const ttl = document.createElement("b");
    ttl.textContent = "TWITCH STREAM SHOW CONTROLS (HOST-ONLY - NEVER CAPTURED)";
    const statPill = document.createElement("span");
    statPill.id = "tw_hp_stat";
    statPill.className = "tw_hp_pill";
    hd.append(ttl, statPill);

    const chatRow = document.createElement("div");
    chatRow.className = "tw_hp_row";
    const chanIn = document.createElement("input");
    chanIn.id = "tw_channel";
    chanIn.placeholder = "Twitch channel login (e.g. northernlion)";
    chanIn.autocomplete = "off";
    chanIn.value = cfg.channel || "";

    const btnConn = document.createElement("button");
    btnConn.type = "button";
    btnConn.id = "tw_chat_btn";
    btnConn.textContent = "Connect Chat";

    const btnPause = document.createElement("button");
    btnPause.type = "button";
    btnPause.id = "tw_pause_btn";
    btnPause.textContent = "Pause Chat";

    const btnWager = document.createElement("button");
    btnWager.type = "button";
    btnWager.id = "tw_wager_btn";
    btnWager.textContent = "Chat DD Wagers: ON";

    const btnDisc = document.createElement("button");
    btnDisc.type = "button";
    btnDisc.id = "tw_disc_all";
    btnDisc.textContent = "Disconnect Twitch";
    chatRow.append(chanIn, btnConn, btnPause, btnWager, btnDisc);

    const modRow = document.createElement("div");
    modRow.className = "tw_hp_row tw_hp_mod";
    const blockLastBtn = document.createElement("button");
    blockLastBtn.type = "button";
    blockLastBtn.id = "tw_block_last";
    blockLastBtn.textContent = "Block Last Viewer";
    const blockIn = document.createElement("input");
    blockIn.id = "tw_block_id";
    blockIn.placeholder = "Block user-id...";
    blockIn.autocomplete = "off";
    const blockAddBtn = document.createElement("button");
    blockAddBtn.type = "button";
    blockAddBtn.id = "tw_block_add";
    blockAddBtn.textContent = "Block ID";
    const blockClrBtn = document.createElement("button");
    blockClrBtn.type = "button";
    blockClrBtn.id = "tw_block_clr";
    blockClrBtn.textContent = "Clear Blocks (0)";
    modRow.append(blockLastBtn, blockIn, blockAddBtn, blockClrBtn);

    const cpDet = document.createElement("details");
    cpDet.id = "tw_cp_details";
    const cpSum = document.createElement("summary");
    cpSum.textContent = "Optional Broadcaster Channel Points (Read-Only PKCE / Device Code)";
    const cpGrid = document.createElement("div");
    cpGrid.className = "tw_cp_grid";

    const mkField = (id, ph, val) => {
      const inp = document.createElement("input");
      inp.id = id;
      inp.placeholder = ph;
      inp.autocomplete = "off";
      inp.value = val || "";
      return inp;
    };
    const cidIn = mkField("tw_cid", "Twitch Client ID", cfg.clientId);
    const bidIn = mkField("tw_bid", "Broadcaster User ID", cfg.broadcasterUserId);
    const rPickIn = mkField("tw_rew_pick", "Reward ID: Clue Pick (A200)", cfg.rewardPickId);
    const rHintIn = mkField("tw_rew_hint", "Reward ID: Eliminate 1 Choice", cfg.rewardHintId);
    const rBgIn = mkField("tw_rew_bg", "Reward ID: Stage Backdrop", cfg.rewardBackdropId);

    const bgSel = document.createElement("select");
    bgSel.id = "tw_rew_bg_preset";
    for (const item of twitchAvailableBackdrops()) {
      const opt = document.createElement("option");
      opt.value = item.id;
      opt.textContent = item.label;
      bgSel.append(opt);
    }
    bgSel.value = cfg.rewardBackdropPreset || "cyber:overdrive";

    const cpActs = document.createElement("div");
    cpActs.className = "tw_hp_row";
    const btnPkce = document.createElement("button");
    btnPkce.type = "button";
    btnPkce.id = "tw_cp_pkce";
    btnPkce.textContent = "Connect Channel Points (PKCE)";
    const btnDcf = document.createElement("button");
    btnDcf.type = "button";
    btnDcf.id = "tw_cp_dcf";
    btnDcf.textContent = "Use Device Code";
    const btnCpDisc = document.createElement("button");
    btnCpDisc.type = "button";
    btnCpDisc.id = "tw_cp_disc";
    btnCpDisc.textContent = "Disconnect Points";
    const btnRewRefresh = document.createElement("button");
    btnRewRefresh.type = "button";
    btnRewRefresh.id = "tw_rew_refresh";
    btnRewRefresh.textContent = "Load Rewards";
    cpActs.append(btnPkce, btnDcf, btnCpDisc, btnRewRefresh);

    const rewRow = document.createElement("div");
    rewRow.className = "tw_hp_row";
    const rewSel = document.createElement("select");
    rewSel.id = "tw_rew_select";
    const rewDef = document.createElement("option");
    rewDef.value = "";
    rewDef.textContent = "Discovered Rewards (connect PKCE/DCF to auto-load)";
    rewSel.append(rewDef);
    const rewMapBtn = document.createElement("button");
    rewMapBtn.type = "button";
    rewMapBtn.id = "tw_rew_map_btn";
    rewMapBtn.textContent = "Use Selected Reward →";
    rewRow.append(rewSel, rewMapBtn);

    const dcfBox = document.createElement("div");
    dcfBox.id = "tw_dcf_box";
    dcfBox.hidden = true;

    cpGrid.append(cidIn, bidIn, rewRow, rPickIn, rHintIn, rBgIn, bgSel, cpActs, dcfBox);
    cpDet.append(cpSum, cpGrid);

    const donorBar = document.createElement("div");
    donorBar.id = "tw_donor_bar";
    donorBar.className = "tw_hp_row tw_donor_bar";
    const donorNameIn = document.createElement("input");
    donorNameIn.id = "tw_donor_name";
    donorNameIn.placeholder = "Donor / Viewer name...";
    donorNameIn.autocomplete = "off";
    const mkDonorBtn = (id, label, action, val = null) => {
      const b = document.createElement("button");
      b.type = "button";
      b.id = id;
      b.textContent = label;
      b.onclick = () => {
        const res = twitchShow.triggerDonorAction(action, val, donorNameIn.value.trim() || "Host");
        if (!res.ok && typeof flash === "function") flash("Open a game first for Twitch Show actions", true);
      };
      return b;
    };
    const btnDonorCat = mkDonorBtn("tw_btn_donor_cat", "Donor Pick Cat", "donor_category");
    const btnCatPoll = mkDonorBtn("tw_btn_cat_poll", "Start !1-!4 Poll", "cat_vote_start");
    const btnHype = mkDonorBtn("tw_btn_hype", "Hype +25%", "hype_bonus", 25);
    const btnSteal = mkDonorBtn("tw_btn_steal", "Steal Board", "steal_board");
    const btnSfx = mkDonorBtn("tw_btn_sfx", "Fanfare SFX", "sfx_callout", "fanfare");
    const btnFighter = mkDonorBtn("tw_btn_fighter", "Fighter Clash", "fighter", "clash");
    donorBar.append(donorNameIn, btnDonorCat, btnCatPoll, btnHype, btnSteal, btnSfx, btnFighter);

    const simBar = document.createElement("div");
    simBar.id = "tw_cp_sim";
    simBar.className = "tw_hp_row tw_cp_sim";
    const simIn = document.createElement("input");
    simIn.id = "tw_cp_sim_input";
    simIn.placeholder = "Custom viewer text (Hat topic / shoutout)...";
    simIn.autocomplete = "off";
    const mkSimBtn = (id, label, action, val, title, cost) => {
      const b = document.createElement("button");
      b.type = "button";
      b.id = id;
      b.textContent = label;
      b.onclick = () => {
        const who = donorNameIn.value.trim() || "ChatVIP";
        const res = twitchShow.simulateRedemption({
          displayName: who,
          userInput: simIn.value.trim() || "Floor is lava during a karate duel!",
          title,
          cost,
          action,
          value: val,
        });
        if (!res.ok && typeof flash === "function") flash("Simulator blocked (" + (res.reason || "error") + ")", true);
      };
      return b;
    };
    simBar.append(
      simIn,
      mkSimBtn("tw_sim_pts", "1M Fake Pts", "points_gag", 1000000, "1,000,000 Meaningless Points!", 1000),
      mkSimBtn("tw_sim_taunt", "Force Taunt", "fight_mod", "taunt", "Force Fighter Taunt", 500),
      mkSimBtn("tw_sim_meter", "+500 Meter", "fight_mod", "meter", "Charge Super Meter", 750),
      mkSimBtn("tw_sim_slow", "Slow-Mo", "fight_mod", "slowmo", "Matrix Slow-Mo", 800),
      mkSimBtn("tw_sim_bet", "DayBet Hype", "bet_hype", 250, "DayBet! Crowd Pot +$250", 600),
      mkSimBtn("tw_sim_hat", "Hat Prompt", "hat_prompt", null, "Add Hat Topic", 300),
      mkSimBtn("tw_sim_hint", "50/50 Hint", "song_hint", null, "Eliminate Choice / Reveal Hint", 450),
      mkSimBtn("tw_sim_step", "Step Burst", "step_mod", "burst", "Rhythm Beat Burst", 400)
    );
    for (const [bId, lbl, side] of [["tw_sim_bet_p1", "!bet P1 250", 0], ["tw_sim_bet_p2", "!bet P2 250", 1]]) {
      const bb = document.createElement("button");
      bb.type = "button";
      bb.id = bId;
      bb.textContent = lbl;
      bb.onclick = () => {
        const who = donorNameIn.value.trim() || (side === 0 ? "ChatP1Fan" : "ChatP2Fan");
        const res = twitchShow.simulateChatBet({ displayName: who, side, amount: 250 });
        if (!res.ok && typeof flash === "function") flash("Chat bet blocked (" + (res.reason || "error") + ")", true);
      };
      simBar.append(bb);
    }

    const rulesDet = document.createElement("details");
    rulesDet.id = "tw_rules_details";
    const rulesSum = document.createElement("summary");
    rulesSum.textContent = "Creator Action Rules (Bits, Subs, Raids, !Commands, Channel Points)";
    const rulesCnt = document.createElement("span");
    rulesCnt.id = "tw_rules_cnt";
    rulesCnt.className = "tw_hp_pill";
    rulesSum.append(" ", rulesCnt);

    const presetRow = document.createElement("div");
    presetRow.className = "tw_hp_row tw_rules_presets";
    const mkPresetBtn = (id, lbl, key) => {
      const b = document.createElement("button");
      b.type = "button";
      b.id = id;
      b.textContent = lbl;
      b.onclick = () => twitchShow.applyPreset(key);
      return b;
    };
    presetRow.append(
      mkPresetBtn("tw_preset_chill", "Chill Quiz", "chill_quiz"),
      mkPresetBtn("tw_preset_chaos", "Chaos Stream", "chaos_stream"),
      mkPresetBtn("tw_preset_donor", "Donor Spotlight", "donor_spotlight")
    );

    const rulesList = document.createElement("div");
    rulesList.id = "tw_rules_list";

    const addRuleRow = document.createElement("div");
    addRuleRow.className = "tw_hp_row tw_rule_add";
    const trigSel = document.createElement("select");
    trigSel.id = "tw_new_trig";
    [
      ["bits", "Bits >="],
      ["sub", "Sub / Resub >="],
      ["gift_sub", "Gift Sub >="],
      ["raid", "Raid Viewers >="],
      ["chat_cmd", "Chat !cmd"],
      ["channel_points", "Channel Points ID"],
      ["manual", "Manual Button"],
    ].forEach(([v, t]) => {
      const o = document.createElement("option");
      o.value = v;
      o.textContent = t;
      trigSel.append(o);
    });
    const matchIn = document.createElement("input");
    matchIn.id = "tw_new_match";
    matchIn.placeholder = "100 / !hype / rew-id";
    matchIn.value = "100";
    matchIn.autocomplete = "off";
    const actSel = document.createElement("select");
    actSel.id = "tw_new_act";
    [
      ["donor_category", "Donor Pick Category"],
      ["cat_vote_start", "Chat !1-!4 Category Poll"],
      ["hype_bonus", "Hype Meter +25% / 2X"],
      ["steal_board", "Chat Steals Board"],
      ["sfx_callout", "Fanfare SFX Callout"],
      ["backdrop", "Trigger Stage Backdrop"],
      ["fighter", "M.U.G.E.N. Fighter Action"],
      ["hint", "Eliminate Wrong Choice"],
      ["points_gag", "Meaningless 1M Points Gag"],
      ["hat_prompt", "Who's Line Hat Prompt (Text)"],
      ["fight_mod", "DayFight Modifier (taunt/meter/slowmo/pal)"],
      ["bet_hype", "DayBet Crowd Pot +$250"],
      ["song_hint", "Songless / Trivia 50-50 Hint"],
      ["step_mod", "DayDay / Sing Beat Burst"],
      ["callin", "DayLine Caller Queue (!callin)"],
    ].forEach(([v, t]) => {
      const o = document.createElement("option");
      o.value = v;
      o.textContent = t;
      actSel.append(o);
    });
    const paramIn = document.createElement("input");
    paramIn.id = "tw_new_param";
    paramIn.placeholder = "param (e.g. 25 / cyber:overdrive)";
    paramIn.autocomplete = "off";
    const cdIn = document.createElement("input");
    cdIn.id = "tw_new_cd";
    cdIn.type = "number";
    cdIn.min = "0";
    cdIn.max = "600";
    cdIn.value = "15";
    cdIn.title = "Cooldown seconds";
    const addRuleBtn = document.createElement("button");
    addRuleBtn.type = "button";
    addRuleBtn.id = "tw_rule_add";
    addRuleBtn.textContent = "+ Add Rule";
    addRuleBtn.onclick = () => {
      const trig = trigSel.value;
      const mVal = matchIn.value.trim();
      const created = twitchShow.addRule({
        id: "r_custom_" + Date.now().toString(36) + "_" + Math.floor(Math.random() * 999),
        trigger: trig,
        minAmount: trig === "bits" || trig === "sub" || trig === "gift_sub" || trig === "raid" ? Number(mVal) || 1 : 1,
        cmd: trig === "chat_cmd" ? mVal : "",
        rewardId: trig === "channel_points" ? mVal : "",
        action: actSel.value,
        param: paramIn.value.trim(),
        cooldownSec: Number(cdIn.value) || 0,
      });
      if (!created && typeof flash === "function") {
        flash("Invalid rule trigger/command/rewardId or 24-rule cap reached", true);
      } else {
        rulesDet.open = true;
      }
    };
    addRuleRow.append(trigSel, matchIn, actSel, paramIn, cdIn, addRuleBtn);
    rulesDet.append(rulesSum, presetRow, rulesList, addRuleRow);

    const diag = document.createElement("div");
    diag.id = "tw_hp_diag";
    diag.className = "tw_hp_diag";

    const mkSec = (cls, heading, ...kids) => {
      const sec = document.createElement("div");
      sec.className = "tw_sec " + cls;
      const sh = document.createElement("div");
      sh.className = "tw_sec_lbl";
      sh.textContent = heading;
      sec.append(sh, ...kids);
      return sec;
    };
    const chatSec = mkSec("tw_sec_chat", "Live Chat Connection", chatRow);
    const modSec = mkSec("tw_sec_mod", "Viewer Moderation", modRow);
    const donorSec = mkSec("tw_sec_triggers", "Quick Show Triggers", donorBar);
    const simSec = mkSec("tw_sec_sim", "Simulate Channel Point Redemption (Offline Ready)", simBar);

    const syncRulePlaceholders = () => {
      const tr = trigSel.value;
      const ac = actSel.value;
      if (tr === "bits") matchIn.placeholder = "Min bits (e.g. 100)";
      else if (tr === "sub" || tr === "gift_sub") matchIn.placeholder = "Min subs (e.g. 1)";
      else if (tr === "raid") matchIn.placeholder = "Min viewers (e.g. 10)";
      else if (tr === "chat_cmd") matchIn.placeholder = "Command (e.g. !party)";
      else if (tr === "channel_points") matchIn.placeholder = "Channel Points reward ID";
      else matchIn.placeholder = "Label / filter (optional)";
      if (ac === "hype_bonus") paramIn.placeholder = "Hype % (e.g. 25)";
      else if (ac === "points_gag") paramIn.placeholder = "Meaningless points (e.g. 1000000)";
      else if (ac === "fight_mod") paramIn.placeholder = "taunt / meter / slowmo / pal / stage";
      else if (ac === "bet_hype") paramIn.placeholder = "Bonus DayBucks (e.g. 250)";
      else if (ac === "step_mod") paramIn.placeholder = "burst / flash / hype / spin";
      else if (ac === "backdrop") paramIn.placeholder = "cyber:overdrive or glow:on";
      else if (ac === "sfx_callout") paramIn.placeholder = "Sound tag (e.g. fanfare)";
      else if (ac === "fighter") paramIn.placeholder = "clash / win / taunt / p1:attack / pal";
      else paramIn.placeholder = "Param (optional)";
    };
    trigSel.onchange = syncRulePlaceholders;
    actSel.onchange = syncRulePlaceholders;
    syncRulePlaceholders();

    panel.append(hd, chatSec, simSec, donorSec, modSec, rulesDet, cpDet, diag);
    hostRoot.append(panel);

    const syncCfgFromInputs = () => {
      cfg.clientId = cidIn.value.trim();
      cfg.broadcasterUserId = bidIn.value.trim();
      cfg.rewardPickId = rPickIn.value.trim();
      cfg.rewardHintId = rHintIn.value.trim();
      cfg.rewardBackdropId = rBgIn.value.trim();
      cfg.rewardBackdropPreset = bgSel.value || "cyber:overdrive";
    };

    btnConn.onclick = () => {
      const snap = twitchShow.getStatus();
      if (snap.chat.status === "LIVE" || snap.chat.status === "CONNECTING" || snap.chat.status === "BACKOFF") {
        twitchShow.disconnectChat();
        return;
      }
      const norm = twitchNormalizeChannel(chanIn.value);
      if (!norm) {
        if (typeof flash === "function") flash("Enter a valid Twitch login (4-25 letters/numbers/_)", true);
        return;
      }
      chanIn.value = norm;
      twitchShow.connectChat(norm);
    };

    btnPause.onclick = () => twitchShow.setPaused(!twitchShow.getStatus().gate.paused);
    btnWager.onclick = () => twitchShow.setAllowChatWagers(!twitchShow.getConfig().allowChatWagers);
    btnDisc.onclick = () => {
      twitchShow.disconnectChat();
      twitchShow.disconnectChannelPoints();
      dcfBox.hidden = true;
      dcfBox.textContent = "";
    };

    blockLastBtn.onclick = () => {
      const lv = twitchShow.getStatus().lastViewer;
      if (!lv?.user_id) {
        if (typeof flash === "function") flash("No recent viewer intent to block", true);
        return;
      }
      twitchShow.blockUser(lv.user_id);
      if (typeof flash === "function") flash(`Blocked viewer ${lv.display_name} locally for this session`, true);
    };
    blockAddBtn.onclick = () => {
      const uid = blockIn.value.trim();
      if (!twitchShow.blockUser(uid)) {
        if (typeof flash === "function") flash("Enter a valid Twitch user-id", true);
        return;
      }
      blockIn.value = "";
    };
    blockClrBtn.onclick = () => twitchShow.clearBlocklist();

    btnPkce.onclick = () => {
      syncCfgFromInputs();
      dcfBox.hidden = true;
      dcfBox.textContent = "";
      twitchShow.startChannelPointsPkce(cfg);
    };
    btnDcf.onclick = () => {
      syncCfgFromInputs();
      twitchShow.startChannelPointsDcf({
        ...cfg,
        onCode: info => {
          dcfBox.hidden = false;
          dcfBox.textContent = `Open ${info.verificationUri} on your host browser and enter code: ${info.userCode}`;
        },
      });
    };
    btnCpDisc.onclick = () => {
      twitchShow.disconnectChannelPoints();
      dcfBox.hidden = true;
      dcfBox.textContent = "";
    };
    btnRewRefresh.onclick = async () => {
      const res = await twitchShow.fetchRewards();
      if (!res?.ok && typeof flash === "function") flash("Connect Channel Points first to load Twitch rewards", true);
    };
    rewMapBtn.onclick = () => {
      const rid = rewSel.value;
      if (!rid) { if (typeof flash === "function") flash("Select a discovered reward first", true); return; }
      trigSel.value = "channel_points";
      matchIn.value = rid;
      rulesDet.open = true;
      syncRulePlaceholders();
    };
  }

  const refresh = () => {
    const snap = twitchShow.getStatus();
    const c = twitchShow.getConfig();
    const statPill = panel.querySelector("#tw_hp_stat");
    const chatBtn = panel.querySelector("#tw_chat_btn");
    const pauseBtn = panel.querySelector("#tw_pause_btn");
    const wagerBtn = panel.querySelector("#tw_wager_btn");
    const clrBtn = panel.querySelector("#tw_block_clr");
    const cpDiscBtn = panel.querySelector("#tw_cp_disc");
    const rewSelEl = panel.querySelector("#tw_rew_select");
    const diag = panel.querySelector("#tw_hp_diag");

    if (rewSelEl && Array.isArray(snap.points?.rewards)) {
      const prevVal = rewSelEl.value;
      const key = snap.points.rewards.map(r => r.id + ":" + r.cost).join("|");
      if (rewSelEl.getAttribute("data-rkey") !== key) {
        rewSelEl.setAttribute("data-rkey", key);
        rewSelEl.replaceChildren();
        const defOpt = document.createElement("option");
        defOpt.value = "";
        defOpt.textContent = snap.points.rewards.length
          ? `Discovered ${snap.points.rewards.length} Channel Point Rewards — pick one`
          : "Discovered Rewards (connect PKCE/DCF to auto-load)";
        rewSelEl.append(defOpt);
        for (const r of snap.points.rewards) {
          const opt = document.createElement("option");
          opt.value = r.id;
          opt.textContent = `${r.title} (${r.cost} pts)`;
          rewSelEl.append(opt);
        }
        if (prevVal) rewSelEl.value = prevVal;
      }
    }

    const chatLive = snap.chat.status === "LIVE" || snap.chat.status === "CONNECTING" || snap.chat.status === "BACKOFF";
    if (statPill) {
      statPill.textContent = `CHAT: ${snap.chat.status}` + (snap.points.status !== "OFF" && snap.points.status !== "CLOSED" ? ` | POINTS: ${snap.points.status}` : "");
      statPill.className = "tw_hp_pill " + (snap.chat.status === "LIVE" ? "live" : snap.chat.status === "DEGRADED" ? "warn" : "");
    }
    if (chatBtn) {
      chatBtn.textContent = chatLive ? "Disconnect Chat" : "Connect Chat";
      chatBtn.classList.toggle("on", snap.chat.status === "LIVE");
    }
    if (pauseBtn) {
      pauseBtn.textContent = snap.gate.paused ? "Resume Chat" : "Pause Chat";
      pauseBtn.classList.toggle("on", snap.gate.paused);
    }
    if (wagerBtn) {
      wagerBtn.textContent = c.allowChatWagers ? "Chat DD Wagers: ON" : "Chat DD Wagers: OFF";
      wagerBtn.classList.toggle("on", !!c.allowChatWagers);
    }
    if (clrBtn) clrBtn.textContent = `Clear Blocks (${snap.gate.blockedCount})`;
    if (cpDiscBtn) cpDiscBtn.disabled = snap.points.status === "OFF" || snap.points.status === "CLOSED";
    const rulesCntEl = panel.querySelector("#tw_rules_cnt");
    if (rulesCntEl) rulesCntEl.textContent = `${snap.rulesCount || 0} active`;
    const rulesListEl = panel.querySelector("#tw_rules_list");
    if (rulesListEl) {
      rulesListEl.replaceChildren();
      const donorInput = panel.querySelector("#tw_donor_name");
      for (const r of twitchShow.getRules()) {
        const row = document.createElement("div");
        row.className = "tw_rule_row" + (r.enabled ? "" : " off");
        const togBtn = document.createElement("button");
        togBtn.type = "button";
        togBtn.className = r.enabled ? "on" : "";
        togBtn.textContent = r.enabled ? "ON" : "OFF";
        togBtn.onclick = () => twitchShow.toggleRule(r.id);

        const lbl = document.createElement("span");
        lbl.className = "tw_rule_lbl";
        const cond = r.trigger === "chat_cmd"
          ? r.cmd
          : r.trigger === "channel_points"
            ? `CP:${r.rewardId || "*"}`
            : r.trigger === "manual"
              ? "manual"
              : `${r.trigger}>=${r.minAmount}`;
        lbl.textContent = `${r.label} (${cond} -> ${r.action}${r.cooldownSec ? `, ${r.cooldownSec}s` : ""})`;

        const testBtn = document.createElement("button");
        testBtn.type = "button";
        testBtn.textContent = "Test";
        testBtn.onclick = () => {
          const res = twitchShow.fireManualRule(r.id, donorInput?.value?.trim() || "TestDonor");
          if (!res.ok && typeof flash === "function") flash("Open Daypardy! first to test rules", true);
        };

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.textContent = "Del";
        delBtn.onclick = () => twitchShow.removeRule(r.id);

        row.append(togBtn, lbl, testBtn, delBtn);
        rulesListEl.append(row);
      }
    }
    if (diag) {
      const parts = [
        snap.chat.channel ? `Channel #${snap.chat.channel}` : "Offline ready (zero config)",
        `Admitted ${snap.gate.admitted}`,
        `Deduped ${snap.gate.rejectedDedupe}`,
        `RateDrop ${snap.gate.rejectedRate}`,
      ];
      if (snap.gate.rateDegraded) parts.push("DEGRADED(100/s cap)");
      if (snap.chat.error) parts.push(snap.chat.error);
      if (snap.points.error) parts.push(snap.points.error);
      diag.textContent = parts.join(" | ");
    }
    if (typeof opts.onRefresh === "function") opts.onRefresh(snap);
  };

  const unsub = twitchShow.onUi(refresh);
  refresh();
  return { panel, refresh, unsub };
}

if (typeof addEventListener === "function") {
  addEventListener("pagehide", () => {
    try { twitchShowTeardown(false); } catch {}
  });
}
