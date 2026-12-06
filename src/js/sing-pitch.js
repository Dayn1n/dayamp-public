"use strict";
/* DayAmp pitch DSP (shared by phone mic and desktop Sing; zero DOM deps).
 * Exports: SING_CFG, SING_LO/HI/THR/FLOOR, hzMidi, singFold, singYin, singDywa*.
 * Invariant: pure frame-level frequency estimation -> { hz, clarity, rms }.
 */
const SING_CFG = { lo:70, hi:1100, thr:.15, floor:.005 };   /* Sing's pitch range and thresholds, shared with the player */
/* Sing: pitch. YIN (de Cheveigne & Kawahara 2002) on one frame -> { hz (null when unvoiced), clarity 0..1, rms }. 70..1100 Hz.
   It stops as soon as the first clear dip is found, so high voices cost less than low ones. */
const SING_LO = SING_CFG.lo, SING_HI = SING_CFG.hi, SING_THR = SING_CFG.thr, SING_FLOOR = SING_CFG.floor;
const hzMidi = hz => 69 + 12*Math.log2(hz/440);
const singFold = (m, target) => m + 12*Math.round((target - m)/12);   /* any octave counts: the sung note moved to the octave nearest the target */
function singYin(x, sr, floor = SING_FLOOR, lo = SING_LO, hi = SING_HI, thr = SING_THR){   /* the phone mic page passes lo, hi and thr itself */
  const N = x.length, tMax = Math.min(Math.floor(sr/lo), N >> 1), tMin = Math.max(2, Math.floor(sr/hi)), W = N - tMax;
  let e = 0; for(let i = 0; i < N; i++) e += x[i]*x[i]; const rms = Math.sqrt(e/N); if(!(rms >= floor)) return { hz:null, clarity:0, rms };
  const d = singYin.d && singYin.d.length > tMax + 1 ? singYin.d : (singYin.d = new Float32Array(tMax + 2));
  let run = 0, best = -1, bestV = Infinity; d[0] = 1;
  for(let tau = 1; tau <= tMax; tau++){ let s = 0; for(let j = 0; j < W; j++){ const v = x[j] - x[j + tau]; s += v*v; }
    run += s; const c = run > 0 ? s*tau/run : 1; d[tau] = c;
    if(tau < tMin) continue;
    if(best < 0 && c < thr){ best = tau; bestV = c; continue; }
    if(best >= 0){ if(c < bestV){ best = tau; bestV = c; continue; } break; } }   /* walked to the bottom of the first clear dip */
  if(best < 0) return { hz:null, clarity:0, rms };
  let tau = best; if(best > 1 && best < tMax){ const a = d[best - 1], b = d[best], c = d[best + 1], den = a - 2*b + c; if(den > 0) tau = best + (a - c)/(2*den); }
  const hz = sr/tau; if(!(hz >= lo && hz <= hi)) return { hz:null, clarity:0, rms };
  return { hz, clarity:Math.max(0, Math.min(1, 1 - bestV)), rms };
}
/* Sing: pitch, the second way. A port of dywapitchtrack (Dynamic Wavelet Algorithm Pitch Tracking), which UltraStar Play
   moved to. Copyright (c) 2010 Antoine Schmitt, MIT licence: "Permission is hereby granted, free of charge, to any person
   obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without
   restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or
   sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following
   conditions: The above copyright notice and this permission notice shall be included in all copies or substantial portions
   of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT
   LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
   AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
   OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE."
   Changes from the C: the sample rate is a parameter (the C assumes 44100), the post-process uses real absolute values (the C's
   abs() truncates doubles to int), and it returns { hz, clarity, rms } like singYin (clarity 1 when the tracker trusts it). */
function singDywaRaw(x, sr){ let n = 1; while(n*2 <= x.length) n *= 2; const sam = Float64Array.from(x.subarray ? x.subarray(0, n) : x.slice(0, n));
  const dist = new Int32Array(n), mins = new Int32Array(n), maxs = new Int32Array(n), maxF = 3000, levels = 6, ratio = .75;
  let dc = 0, mx = -Infinity, mn = Infinity; for(let i = 0; i < n; i++){ const s = sam[i]; dc += s; if(s > mx) mx = s; if(s < mn) mn = s; } dc /= n;
  const thr = Math.max(mx - dc, dc - mn)*ratio; let cur = n, level = 0, mode = -1;
  while(true){ const delta = Math.floor(sr/(2**level*maxF)); if(cur < 2) return 0;
    let pdv = -1000, nMin = 0, nMax = 0, lastMin = -1e6, lastMax = -1e6, fMax = 0, fMin = 0;
    for(let i = 1; i < cur; i++){ const si = sam[i] - dc, si1 = sam[i - 1] - dc;
      if(si1 <= 0 && si > 0){ fMax = 1; fMin = 0; } if(si1 >= 0 && si < 0){ fMin = 1; fMax = 0; }
      const dv = si - si1;
      if(pdv > -1000){ if(fMin && pdv < 0 && dv >= 0 && Math.abs(si1) >= thr && i - 1 > lastMin + delta){ mins[nMin++] = i - 1; lastMin = i - 1; fMin = 0; }
        if(fMax && pdv > 0 && dv <= 0 && Math.abs(si1) >= thr && i - 1 > lastMax + delta){ maxs[nMax++] = i - 1; lastMax = i - 1; fMax = 0; } }
      pdv = dv; }
    if(!nMin && !nMax) return 0;
    dist.fill(0); for(let i = 0; i < nMin; i++) for(let j = 1; j < 3; j++) if(i + j < nMin) dist[Math.abs(mins[i] - mins[i + j])]++;
    for(let i = 0; i < nMax; i++) for(let j = 1; j < 3; j++) if(i + j < nMax) dist[Math.abs(maxs[i] - maxs[i + j])]++;
    let bestD = -1, bestV = -1; for(let i = 0; i < cur; i++){ let s = 0; for(let j = -delta; j <= delta; j++) if(i + j >= 0 && i + j < cur) s += dist[i + j]; if(s === bestV){ if(i === 2*bestD) bestD = i; } else if(s > bestV){ bestV = s; bestD = i; } }
    let avg = 0, nd = 0; for(let j = -delta; j <= delta; j++){ const k = bestD + j; if(k >= 0 && k < n && dist[k] > 0){ nd += dist[k]; avg += k*dist[k]; } } avg /= nd;
    if(mode > -1 && Math.abs(avg*2 - mode) <= 2*delta) return sr/(2**(level - 1)*mode);
    mode = avg; if(++level >= levels || cur < 2) return 0;
    for(let i = 0; i < cur >> 1; i++) sam[i] = (sam[2*i] + sam[2*i + 1])/2; cur >>= 1; } }
function singDywaPost(T, p){ if(!(p > 0)) p = -1; let est = -1; const err = .2, maxC = 5;
  if(p !== -1){ if(T.prev === -1){ est = p; T.prev = p; T.conf = 1; }
    else if(Math.abs(T.prev - p)/p < err){ T.prev = p; est = p; T.conf = Math.min(maxC, T.conf + 1); }
    else if(T.conf >= maxC - 2 && Math.abs(T.prev - 2*p)/(2*p) < err){ est = 2*p; T.prev = est; }
    else if(T.conf >= maxC - 2 && Math.abs(T.prev - .5*p)/(.5*p) < err){ est = .5*p; T.prev = est; }
    else if(T.conf >= 1){ est = T.prev; T.conf = Math.max(0, T.conf - 1); }
    else { est = p; T.prev = p; T.conf = 1; } }
  else if(T.prev !== -1){ if(T.conf >= 1){ est = T.prev; T.conf = Math.max(0, T.conf - 1); } else { T.prev = -1; est = -1; T.conf = 0; } }
  return T.conf >= 1 && est > 0 ? est : 0; }
function singDywaNew(){ return { prev:-1, conf:-1 }; }   /* hoisted: the phone page calls it */
function singDetName(){ try{ return JSON.parse(localStorage.getItem("ra_sngdet")) === "yin" ? "yin" : "dywa"; }catch{ return "dywa"; } }   /* hoisted, no LS: the phone page calls it */
function singDetect(x, sr, floor, lo, hi, thr, T){ return singDetName() === "yin" ? singYin(x, sr, floor, lo, hi, thr) : singDywa(x, sr, floor, lo, hi, T); }
function singDywa(x, sr, floor = SING_FLOOR, lo = SING_LO, hi = SING_HI, T){ let e = 0; for(let i = 0; i < x.length; i++) e += x[i]*x[i]; const rms = Math.sqrt(e/x.length);
  T ||= (singDywa.T ||= singDywaNew()); if(!(rms >= floor)){ singDywaPost(T, 0); return { hz:null, clarity:0, rms }; }
  const hz = singDywaPost(T, singDywaRaw(x, sr)); return hz >= lo && hz <= hi ? { hz, clarity:1, rms } : { hz:null, clarity:0, rms }; }
