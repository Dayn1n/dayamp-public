"use strict";
/* DayAmp MilkDrop preset equation validator (pure, zero DOM deps).
 * Exports: milkEqBad(s), milkPresetBad(p) plus converter grammar token sets.
 * Must load before visuals.js so converted presets are checked pre-compile.
 */
/* MILK-GUARD-BEGIN */
/* MilkDrop preset guard (from StepGen). butterchurn compiles a preset's
 * init / frame / pixel / shape / wave equations with new Function in THIS page, so a preset JSON is
 * code. Every *_eqs_str must read as tools/convert_milkdrop_presets.js output: a['var'] slots
 * (never an Object.prototype name), numbers, operators, Math.<fn>, the butterchurn helpers, the
 * converter's for / while / function wrappers and mdparser_* loop counters, a subscript only on
 * megabuf / gmegabuf. No strings, no other names, no member access: anything else is refused before
 * loadPreset. Chosen over a sandboxed iframe (the documented default): the engine, its pixel-reading
 * watchdog, limiter and heavy-preset probe would all have to cross a postMessage boundary every frame
 * (an FPS risk on 240 Hz displays). tests/test_milk_eqs_guard.mjs runs this
 * block under node against hostile presets and the whole local corpus. */
const MILK_EQ_MATH = new Set(["abs", "acos", "asin", "atan", "atan2", "ceil", "cos", "cosh", "exp", "floor", "hypot", "log",
  "log2", "log10", "max", "min", "pow", "random", "round", "sign", "sin", "sinh", "sqrt", "tan", "tanh", "trunc", "PI", "E"]);
const MILK_EQ_MATH_CONST = new Set(["PI", "E"]);
const MILK_EQ_BAD_KEYS = new Set(["constructor", "__proto__", "prototype", "__defineGetter__", "__defineSetter__",
  "__lookupGetter__", "__lookupSetter__", "hasOwnProperty", "isPrototypeOf", "propertyIsEnumerable", "toString",
  "toLocaleString", "valueOf", "call", "apply", "bind", "caller", "callee", "arguments"]);
// 2026-11-02 adversarial review: the guard must be a recognizer for the converter's output, not a list of
// banned tokens. A preset assigns a['megabuf'] a coerced string (({}+1) or (function(){}+1) renders as text),
// char-indexes 'constructor' out of it (indexing is allowed on the megabuf slot) and reaches Function. So the
// slot a['megabuf'] itself must reject a direct assignment, and object / function literals and string coercion
// are refused outright: no { anywhere except directly after a ) that closes the converter's loop wrapper, and
// 'function' only inside (function(){ ... })().
const MILK_EQ_KEYWORDS = new Set(["do", "for", "function", "return", "var", "while"]);
const MILK_EQ_NAMES = new Set(["above", "band", "below", "bitand", "bitor", "bnot", "bor", "div", "equal", "log10",
  "mod", "pow", "randint", "rand", "int", "sigmoid", "sign", "sqr", "sqrt", "do", "for", "function", "return", "var", "while"]);

function _milkStripOuterParens(expr) {
  let t = expr.trim();
  while (t.startsWith("(") && t.endsWith(")")) {
    let d = 0, wraps = true;
    for (let k = 0; k < t.length; k++) {
      if (t[k] === "(") d++;
      else if (t[k] === ")") {
        d--;
        if (d === 0 && k < t.length - 1) { wraps = false; break; }
      }
    }
    if (!wraps || d !== 0) break;
    t = t.slice(1, -1).trim();
  }
  return t;
}

function _milkSplitTop(expr, sep) {
  const parts = [];
  let dp = 0, db = 0, start = 0;
  for (let k = 0; k < expr.length; k++) {
    const c = expr[k];
    if (c === "(") dp++;
    else if (c === ")") { if (--dp < 0) return null; }
    else if (c === "[") db++;
    else if (c === "]") { if (--db < 0) return null; }
    else if (dp === 0 && db === 0 && expr.startsWith(sep, k)) {
      parts.push(expr.slice(start, k));
      k += sep.length - 1;
      start = k + 1;
    }
  }
  if (dp !== 0 || db !== 0) return null;
  parts.push(expr.slice(start));
  return parts;
}

function _milkHasTopUnsafeOps(expr, allowCmp) {
  let dp = 0, db = 0;
  for (let k = 0; k < expr.length; k++) {
    const c = expr[k];
    if (c === "(") dp++;
    else if (c === ")") { if (--dp < 0) return true; }
    else if (c === "[") db++;
    else if (c === "]") { if (--db < 0) return true; }
    else if (dp === 0 && db === 0) {
      if (c === "|" || c === "^" || c === "," || c === "?" || c === ":" || c === ";") return true;
      if (!allowCmp) {
        if (c === "<" || c === ">" || c === "=" || c === "&") return true;
        if (c === "!" && expr[k + 1] === "=") return true;
      }
    }
  }
  return dp !== 0 || db !== 0;
}

function _milkCheckBoundCond(condExpr, requiredCtr) {
  const c = _milkStripOuterParens(condExpr);
  if (!c || _milkHasTopUnsafeOps(c, true)) return null;
  const conjuncts = _milkSplitTop(c, "&&");
  if (!conjuncts) return null;
  for (const rawPart of conjuncts) {
    const part = _milkStripOuterParens(rawPart);
    const bm = /^(mdparser_[A-Za-z0-9_]+)\s*<\s*(.+)$/.exec(part);
    if (!bm) continue;
    const ctr = bm[1], rhs = bm[2].trim();
    if (requiredCtr && ctr !== requiredCtr) continue;
    if (!rhs || _milkHasTopUnsafeOps(rhs, false)) continue;
    if (new RegExp(`\\b${ctr}\\b`).test(rhs)) continue;
    return ctr;
  }
  return null;
}

function _milkIsPositiveStep(stepExpr, ctr) {
  const st = stepExpr.trim();
  if (st === `${ctr}++` || st === `++${ctr}`) return true;
  const m1 = new RegExp(`^${ctr}\\s*\\+=\\s*(\\d+(?:\\.\\d+)?|\\.\\d+)$`).exec(st);
  if (m1 && Number(m1[1]) > 0) return true;
  const m2 = new RegExp(`^${ctr}\\s*=\\s*${ctr}\\s*\\+\\s*(\\d+(?:\\.\\d+)?|\\.\\d+)$`).exec(st);
  return !!(m2 && Number(m2[1]) > 0);
}

function _milkBodyHasProgress(bodySlice, ctr) {
  // Reject any reset/decrement/shadowing of ctr inside the loop body
  if (new RegExp(`\\bvar\\s+${ctr}\\b`).test(bodySlice)) return false;
  if (new RegExp(`\\b${ctr}\\s*(?:--|[-*/%]=)`).test(bodySlice)) return false;
  const assignRe = new RegExp(`\\b${ctr}\\s*=(?!=)([^;\\}]*)`, "g");
  let am;
  while ((am = assignRe.exec(bodySlice)) !== null) {
    const rhs = am[1].trim();
    const okM = new RegExp(`^${ctr}\\s*\\+\\s*(\\d+(?:\\.\\d+)?|\\.\\d+)$`).exec(rhs);
    if (!okM || !(Number(okM[1]) > 0)) return false;
  }
  const addEqRe = new RegExp(`\\b${ctr}\\s*\\+=\\s*([^;\\}]*)`, "g");
  let pm;
  while ((pm = addEqRe.exec(bodySlice)) !== null) {
    const rhs = pm[1].trim();
    if (!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(rhs) || !(Number(rhs) > 0)) return false;
  }
  const incRe = new RegExp(
    `(?:\\b${ctr}\\s*\\+\\+|\\+\\+\\s*${ctr}\\b|\\b${ctr}\\s*\\+=\\s*(\\d+(?:\\.\\d+)?|\\.\\d+)\\s*(?:;|\\}|$)|\\b${ctr}\\s*=\\s*${ctr}\\s*\\+\\s*(\\d+(?:\\.\\d+)?|\\.\\d+)\\s*(?:;|\\}|$))`,
    "g"
  );
  let m;
  while ((m = incRe.exec(bodySlice)) !== null) {
    if (m[1] === undefined && m[2] === undefined) return true;
    if (Number(m[1] ?? m[2]) > 0) return true;
  }
  return false;
}

function _milkReadBalanced(s, openIdx, openCh, closeCh) {
  if (s[openIdx] !== openCh) return null;
  let depth = 0, j = openIdx;
  while (j < s.length) {
    const c = s[j];
    if (c === openCh) depth++;
    else if (c === closeCh) {
      depth--;
      if (depth === 0) return { inner: s.slice(openIdx + 1, j), end: j };
    }
    j++;
  }
  return null;
}

/** why one equation string is refused, or null */
function milkEqBad(s) {
  if (s == null || s === "") return null;
  if (typeof s !== "string") return "an equation that is not text";
  if (s.length > 262144) return "an equation over 256 KB";
  const re = /\s+|(\d+\.?\d*(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?)|a\['([A-Za-z_]\w*)'\]|(mdparser_[A-Za-z0-9_]+)|(Math(?=\.))|([A-Za-z_$][\w$]*)|(==|!=|<=|>=|&&|\|\||\+\+|--|[-+*\/%]=|[-+*\/%=<>!&|^~?:,;()\[\]{}.])/y;
  const stack = [];
  const loopCounters = [];
  const doStarts = [];
  let prev = "", prevKey = "", prevName = "", lastWasFuncParams = false, lastWasDoBody = false, isDoWhileCond = false, lastDoBodySlice = "", pendingLoopCtr = "";
  const closeOf = (open) => stack[stack.length - 1] === open;
  const nextNonWs = (idx) => {
    let k = idx;
    while (k < s.length && /\s/.test(s[k])) k++;
    return k;
  };
  let i = 0;
  while (i < s.length) {
    re.lastIndex = i;
    const m = re.exec(s);
    if (!m) return `unexpected "${s.slice(i, i + 12)}"`;
    i = re.lastIndex;
    if (m[1] === undefined && m[2] === undefined && m[3] === undefined && m[4] === undefined && m[5] === undefined && m[6] === undefined) {
      continue; // pure whitespace
    }
    if (lastWasDoBody && !(m[5] === "while")) return "a do block not followed by while";
    if (prev === "kw" && prevName === "var" && m[3] === undefined) return "var may only declare a converter counter";
    if (prev === "kw" && prevName === "do" && m[6] !== "{") return "a do without a { block";
    if (prev === "." && m[5] === undefined) return "member access";

    if (m[1] !== undefined) { prev = "num"; prevKey = ""; prevName = ""; continue; }
    if (m[2] !== undefined) {
      if (MILK_EQ_BAD_KEYS.has(m[2])) return `a['${m[2]}']`;
      if (m[2] === "megabuf" || m[2] === "gmegabuf") {
        if (s[nextNonWs(i)] !== "[") return `a direct use of a['${m[2]}']`;
      }
      prev = "slot"; prevKey = m[2]; prevName = ""; continue;
    }
    if (m[3] !== undefined) {
      if (prev === "kw" && prevName !== "var" && prevName !== "return") return `a bare "${m[3]}"`;
      if (prev === "mdparser" || prev === "builtin" || prev === "mathfn" || prev === "mathconst") return `a bare "${m[3]}"`;
      prev = "mdparser"; prevKey = ""; prevName = m[3]; continue;
    }
    if (m[4] !== undefined) {
      if (s[i] !== ".") return "Math used as a value";
      prev = "Math"; prevKey = ""; prevName = "Math"; continue;
    }
    if (m[5] !== undefined) {
      const id = m[5];
      if (prev === ".") {
        if (prevName !== "Math" || !MILK_EQ_MATH.has(id)) return `member ".${id}"`;
        if (MILK_EQ_MATH_CONST.has(id)) { prev = "mathconst"; prevKey = ""; prevName = ""; continue; }
        if (s[nextNonWs(i)] !== "(") return `Math.${id} used as a value`;
        prev = "mathfn"; prevKey = ""; prevName = ""; continue;
      }
      if (id === "Math") return "Math used as a value";
      if (MILK_EQ_KEYWORDS.has(id)) {
        if (id === "for" || id === "while") {
          if (prev !== "" && prev !== ";" && prev !== "{" && prev !== "}" && prev !== ")" && prev !== ":")
            return `a bare "${id}"`;
          const hdrStart = nextNonWs(i);
          const hdr = _milkReadBalanced(s, hdrStart, "(", ")");
          if (!hdr) return `a malformed ${id} header`;
          if (id === "for") {
            const clauses = _milkSplitTop(hdr.inner, ";");
            if (!clauses || clauses.length !== 3) return "a for without a converter counter and step budget";
            const initM = /^(?:var\s+)?(mdparser_[A-Za-z0-9_]+)\s*=\s*\d+(?:\.\d+)?$/.exec(clauses[0].trim());
            if (!initM) return "a for without a converter counter init";
            const ctr = initM[1];
            if (_milkCheckBoundCond(clauses[1], ctr) !== ctr) return "a for without a strict converter counter bound";
            if (!_milkIsPositiveStep(clauses[2], ctr)) return "a for without a positive converter counter step";
            pendingLoopCtr = ctr;
          } else {
            const ctr = _milkCheckBoundCond(hdr.inner, null);
            if (!ctr) return "a while without a strict converter counter bound";
            if (lastWasDoBody) {
              if (!_milkBodyHasProgress(lastDoBodySlice, ctr)) return "a do..while body without counter progress";
              lastDoBodySlice = "";
              lastWasDoBody = false;
              isDoWhileCond = true;
            } else {
              const bodyStart = nextNonWs(hdr.end + 1);
              const bodyBlk = _milkReadBalanced(s, bodyStart, "{", "}");
              if (!bodyBlk || !_milkBodyHasProgress(bodyBlk.inner, ctr)) return "a while body without counter progress";
              pendingLoopCtr = ctr;
            }
          }
        } else if (id === "function") {
          if (prev !== "(") return `a bare "${id}"`;
        }
        prev = "kw"; prevKey = ""; prevName = id; continue;
      }
      if (!MILK_EQ_NAMES.has(id)) return `name "${id}"`;
      if (s[nextNonWs(i)] !== "(") return `builtin "${id}" used as a value`;
      prev = "builtin"; prevKey = ""; prevName = id; continue;
    }
    if (m[6] !== undefined) {
      const op = m[6];
      if (op === "{") {
        if (closeOf("loop(")) {
          stack.pop(); stack.push("loopbody"); loopCounters.push(pendingLoopCtr); pendingLoopCtr = "";
          prev = "{"; prevKey = ""; prevName = ""; lastWasFuncParams = false; continue;
        }
        if (lastWasFuncParams) { stack.push("funcbody"); prev = "{"; prevKey = ""; prevName = ""; lastWasFuncParams = false; continue; }
        if (prev === "kw" && prevName === "do") {
          stack.push("dobody"); doStarts.push(i);
          prev = "{"; prevKey = ""; prevName = ""; lastWasFuncParams = false; continue;
        }
        return "a { outside the converter's loop wrapper";
      }
      if (op === "(") {
        if (prev === "]") return "calling a subscripted value";
        if (prev === "slot") return "calling a slot value";
        if (prev === "num" || prev === "mdparser" || prev === "mathconst" || prev === ")" || prev === "close")
          return "unexpected call";
        if (prev === "kw" && prevName === "function") {
          if (s[nextNonWs(i)] !== ")") return "a function with parameters";
          stack.push("funcparams");
        }
        else if (prev === "kw" && prevName === "for") stack.push("loop(");
        else if (prev === "kw" && prevName === "while" && !isDoWhileCond) stack.push("loop(");
        else stack.push("(");
        prev = "("; prevKey = ""; prevName = ""; lastWasFuncParams = false; lastWasDoBody = false; isDoWhileCond = false; continue;
      }
      if (op === ")") {
        if (!stack.length) return "unbalanced )";
        const top = stack[stack.length - 1];
        if (top === "loop(") { prev = ")"; prevKey = ""; prevName = ""; lastWasFuncParams = false; continue; }   // loop header stays for the {
        stack.pop();
        if (top === "funcparams") { prev = ")"; prevKey = ""; prevName = ""; lastWasFuncParams = true; continue; }
        if (prev === "}") {   // the IIFE close: (function(){...})()
          if (s[i] === "(" && s[i + 1] === ")") { i += 2; prev = "close"; prevKey = ""; prevName = ""; lastWasFuncParams = false; continue; }
          return "a function not closed as (function(){...})()";
        }
        prev = ")"; prevKey = ""; prevName = ""; lastWasFuncParams = false; continue;
      }
      if (op === "[") {
        if (!(prev === "slot" && (prevKey === "megabuf" || prevKey === "gmegabuf"))) return "a subscript off megabuf";
        stack.push("["); prev = "["; prevKey = ""; prevName = ""; continue;
      }
      if (op === "]") { if (stack.pop() !== "[") return "unbalanced ]"; prev = "]"; prevKey = ""; prevName = ""; continue; }
      if (op === "}") {
        const top = stack.pop();
        if (top === "dobody") {
          const st = doStarts.pop();
          lastDoBodySlice = s.slice(st, i - 1);
          prev = "}"; prevKey = ""; prevName = ""; lastWasDoBody = true; lastWasFuncParams = false; continue;
        }
        if (top === "loopbody") { loopCounters.pop(); prev = "}"; prevKey = ""; prevName = ""; lastWasFuncParams = false; continue; }
        if (top !== "funcbody") return "a } outside the converter's loop wrapper";
        prev = "}"; prevKey = ""; prevName = ""; lastWasFuncParams = false; continue;
      }
      if (op === "." && prev !== "Math") return "member access";
      if (op === ".") { prev = "."; continue; }
      if ((op === "=" || op === "+=" || op === "-=" || op === "*=" || op === "/=" || op === "%=" || op === "++" || op === "--")
          && prev === "slot" && (prevKey === "megabuf" || prevKey === "gmegabuf"))
        return `an assignment to a['${prevKey}']`;
      if (prev === "mdparser") {
        if (op === "--" || op === "-=" || op === "*=" || op === "/=" || op === "%=")
          return `invalid mutation of converter counter "${prevName}"`;
        if (op === "+=" && !closeOf("loop(") && loopCounters.includes(prevName)) {
          const tail = s.slice(i);
          const addM = /^\s*(\d+(?:\.\d+)?|\.\d+)\s*(?:;|\}|\)|$)/.exec(tail);
          if (!addM || !(Number(addM[1]) > 0))
            return `invalid increment of active converter counter "${prevName}"`;
        }
        if (op === "=" && !closeOf("loop(") && loopCounters.includes(prevName)) {
          // Only allow monotonic `ctr = ctr + <positive>` inside its active loop body
          const tail = s.slice(i);
          const monoM = new RegExp(`^\\s*${prevName}\\s*\\+\\s*(\\d+(?:\\.\\d+)?|\\.\\d+)\\s*(?:;|\\}|$)`).exec(tail);
          if (!monoM || !(Number(monoM[1]) > 0))
            return `resetting active converter counter "${prevName}"`;
        }
      }
      if (prev === "mathconst" && (op === "=" || op === "+=" || op === "-=" || op === "*=" || op === "/=" || op === "%=" || op === "++" || op === "--"))
        return "an assignment to Math constant";
      if (prev === "Math") return "Math used as a value";
      if (prev === "kw" && (prevName === "for" || prevName === "while")) {
        if (op !== "(") return `a malformed ${prevName} header`;
      }
      prev = op; prevKey = ""; prevName = "";
      continue;
    }
  }
  if (stack.length > 0) return "unbalanced brackets/braces";
  if (lastWasDoBody) return "a do block not followed by while";
  if (prev === "Math" || prev === ".") return "Math used as a value";
  if (prev === "kw" && prevName === "var") return "incomplete var declaration";
  return null;
}
/** why a whole preset is refused (its own and its shapes' / waves' equations), or null */
function milkPresetBad(p) {
  if (!p || typeof p !== "object" || Array.isArray(p)) return "not a preset object";
  const groups = [p, ...(Array.isArray(p.shapes) ? p.shapes : []), ...(Array.isArray(p.waves) ? p.waves : [])];
  for (const g of groups) {
    if (!g || typeof g !== "object") continue;
    if (g.baseVals !== undefined) {
      if (!g.baseVals || typeof g.baseVals !== "object" || Array.isArray(g.baseVals)) return "invalid baseVals";
      for (const bk of Object.getOwnPropertyNames(g.baseVals)) {
        if (MILK_EQ_BAD_KEYS.has(bk) || bk === "megabuf" || bk === "gmegabuf") return `baseVals['${bk}']`;
        const bv = g.baseVals[bk];
        if (typeof bv !== "number" || !Number.isFinite(bv)) return `non-numeric baseVals['${bk}']`;
      }
    }
    for (const k of Object.keys(g)) {
      if (!/_eqs_str$/.test(k)) continue;
      const why = milkEqBad(g[k]);
      if (why) return `${k}: ${why}`;
    }
  }
  return null;
}
/* MILK-GUARD-END */
