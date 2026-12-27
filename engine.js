// First Go: voice engine. Pure functions over 16 kHz mono Float32 audio. No network, no DOM.
export const SR = 16000;
const HOP = 160;                       // 10 ms frames
export const FPS = SR / HOP;

const pct = (a, p) => { const s = Float32Array.from(a).sort(); return s.length ? s[Math.min(s.length - 1, Math.max(0, Math.round(p * (s.length - 1))))] : 0; };
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
const sd = a => { const m = mean(a); return Math.sqrt(mean(a.map(x => (x - m) ** 2))); };

export function loudness(x) {
  const n = Math.max(0, Math.floor((x.length - 400) / HOP) + 1), db = new Float32Array(n);
  for (let i = 0; i < n; i++) { let e = 0; const o = i * HOP; for (let j = 0; j < 400; j++) e += x[o + j] * x[o + j]; db[i] = 10 * Math.log10(e / 400 + 1e-10); }
  return db;
}

// Speech / silence by an adaptive loudness threshold. Returns [{a,b}] speech phrases in seconds.
export function phrases(db, minGap = 0.2) {
  const lo = pct(db, 0.08), hi = pct(db, 0.92), on = Math.max(lo + 0.32 * (hi - lo), hi - 34, -62);
  if (hi - lo < 8 && hi < -45) return [];
  const raw = []; let s = -1;
  for (let i = 0; i <= db.length; i++) {
    const v = i < db.length && db[i] > on;
    if (v && s < 0) s = i;
    if (!v && s >= 0) { raw.push([s, i]); s = -1; }
  }
  const out = [];
  for (const [a, b] of raw) {
    const p = out[out.length - 1];
    if (p && (a - p.y) / FPS < minGap) p.y = b; else out.push({ x: a, y: b });
  }
  return out.filter(p => p.y - p.x >= 8).map(p => ({ a: p.x / FPS, b: p.y / FPS + 0.015 }));
}

// Pitch (Hz, 0 = unvoiced) and periodicity r by normalised autocorrelation at 8 kHz.
export function pitch(x, db, ph) {
  const y = new Float32Array(x.length >> 1); for (let i = 0; i < y.length; i++) y[i] = (x[2 * i] + x[2 * i + 1]) / 2;
  const f0 = new Float32Array(db.length), r = new Float32Array(db.length), W = 320, L0 = 18, L1 = 123;
  const ac = new Float32Array(L1 + 2);
  for (const p of ph) for (let i = Math.floor(p.a * FPS); i < Math.min(db.length, p.b * FPS); i++) {
    const o = i * 80 - 60; if (o < 0 || o + W + L1 + 2 > y.length) continue;
    let e0 = 1e-9; for (let j = 0; j < W; j++) e0 += y[o + j] ** 2;
    let e1 = 1e-9; for (let j = 0; j < W; j++) e1 += y[o + L0 - 1 + j] ** 2;
    let best = 0, bl = 0;
    for (let L = L0 - 1; L <= L1 + 1; L++) {
      let c = 0; for (let j = 0; j < W; j += 1) c += y[o + j] * y[o + L + j];
      ac[L] = c / Math.sqrt(e0 * e1);
      e1 += y[o + L + W] ** 2 - y[o + L] ** 2; if (e1 < 1e-9) e1 = 1e-9;
    }
    for (let L = L0; L <= L1; L++) if (ac[L] > ac[L - 1] && ac[L] >= ac[L + 1] && ac[L] > best + (bl ? 0.03 : 0)) { best = ac[L]; bl = L; }
    if (best > 0.6) {
      const a = ac[bl - 1], b = ac[bl], c = ac[bl + 1], d = (a - c) / (2 * (a - 2 * b + c) || 1);
      f0[i] = 8000 / (bl + d); r[i] = Math.min(best, 0.9995);
    }
  }
  // drop octave slips: more than 9 semitones from the speaker's median
  const v = f0.filter(f => f > 0), med = pct(v, 0.5);
  for (let i = 0; i < f0.length; i++) if (f0[i] && Math.abs(12 * Math.log2(f0[i] / med)) > 10) { f0[i] = 0; r[i] = 0; }
  return { f0, r, med };
}

// Mel cepstra, used to hear repeats and held sounds that the transcript tidies away.
export function cepstra(x, n) {
  const N = 512, B = 24, C = 12, re = new Float32Array(N), im = new Float32Array(N);
  const mel = f => 2595 * Math.log10(1 + f / 700), inv = m => 700 * (10 ** (m / 2595) - 1);
  const edge = Array.from({ length: B + 2 }, (_, i) => inv(mel(80) + (mel(6500) - mel(80)) * i / (B + 1)) * N / SR);
  const win = Float32Array.from({ length: 400 }, (_, i) => 0.54 - 0.46 * Math.cos(2 * Math.PI * i / 399));
  const cos = Array.from({ length: C }, (_, k) => Float32Array.from({ length: B }, (_, b) => Math.cos(Math.PI * (k + 1) * (b + 0.5) / B)));
  const tw = Array.from({ length: N / 2 }, (_, i) => [Math.cos(2 * Math.PI * i / N), -Math.sin(2 * Math.PI * i / N)]);
  const out = new Float32Array(n * C), E = new Float32Array(B);
  for (let t = 0; t < n; t++) {
    re.fill(0); im.fill(0); const o = t * HOP;
    for (let j = 0; j < 400; j++) re[j] = ((x[o + j] || 0) - 0.95 * (x[o + j - 1] || 0)) * win[j];
    for (let i = 1, j = 0; i < N; i++) { let b = N >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { const q = re[i]; re[i] = re[j]; re[j] = q; } }
    for (let s = 2; s <= N; s <<= 1) for (let i = 0; i < N; i += s) for (let j = 0, h = s >> 1; j < h; j++) {
      const w = tw[j * N / s], a = i + j, b = a + h, q = re[b] * w[0] - im[b] * w[1], z = re[b] * w[1] + im[b] * w[0];
      re[b] = re[a] - q; im[b] = im[a] - z; re[a] += q; im[a] += z;
    }
    for (let b = 0; b < B; b++) {
      let e = 1e-8; const l = edge[b], c = edge[b + 1], h = edge[b + 2];
      for (let k = Math.ceil(l); k <= h; k++) e += (re[k] ** 2 + im[k] ** 2) * (k <= c ? (k - l) / (c - l) : (h - k) / (h - c));
      E[b] = Math.log(e);
    }
    for (let k = 0; k < C; k++) { let s = 0; for (let b = 0; b < B; b++) s += E[b] * cos[k][b]; out[t * C + k] = s; }
  }
  return { m: out, C };
}

// Immediate repeats ("I was, I was"): a stretch of sound that matches the stretch just after it.
export function soundRepeats(cep, db, ph, thr = 0.9) {
  const { m, C } = cep, n = m.length / C, mu = new Float32Array(C), z = Float32Array.from(m);
  const sp = new Uint8Array(n); for (const p of ph) for (let i = Math.floor(p.a * FPS); i < p.b * FPS && i < n; i++) sp[i] = 1;
  let c = 0; for (let t = 0; t < n; t++) if (sp[t]) { c++; for (let k = 0; k < C; k++) mu[k] += m[t * C + k]; }
  for (let t = 0; t < n; t++) { let e = 1e-6; for (let k = 0; k < C; k++) { z[t * C + k] -= mu[k] / (c || 1); e += z[t * C + k] ** 2; } e = Math.sqrt(e); for (let k = 0; k < C; k++) z[t * C + k] /= e; }
  const hits = [];
  for (let L = 16; L <= 110; L++) {
    const U = Math.min(L, 24), s = new Float32Array(n);
    for (let t = 0; t + L < n; t++) { let d = 0; if (sp[t] && sp[t + L]) for (let k = 0; k < C; k++) d += z[t * C + k] * z[(t + L) * C + k]; s[t] = d; }
    let a = 0; for (let t = 0; t < U; t++) a += s[t] || 0;
    for (let t = 0; t + U + L < n; t++) {
      if (a / U > thr) { // must be a changing sound, not one held vowel
        let ch = 0; for (let k = 0; k < C; k++) ch += z[t * C + k] * z[(t + U - 1) * C + k];
        let ch2 = 0; for (let k = 0; k < C; k++) ch2 += z[t * C + k] * z[(t + (U >> 1)) * C + k];
        if (Math.min(ch, ch2) < 0.45) hits.push({ t: t / FPS, L: L / FPS, s: a / U });
      }
      a += s[t + U] - s[t];
    }
  }
  hits.sort((p, q) => q.s - p.s); const out = [];
  for (const h of hits) if (!out.some(o => Math.abs(o.t - h.t) < 0.7)) out.push(h);
  return out.sort((p, q) => p.t - q.t);
}

// Held sounds ("ummm", "aaa"): at least 0.28 s of voiced sound whose pitch and shape barely move.
export function heldSounds(cep, f0, db) {
  const { m, C } = cep, out = []; let s = -1;
  const flat = t => { if (!f0[t] || !f0[t - 3]) return false; if (Math.abs(12 * Math.log2(f0[t] / f0[t - 3])) > 0.45) return false; let d = 0; for (let k = 0; k < C; k++) d += (m[t * C + k] - m[(t - 3) * C + k]) ** 2; return Math.sqrt(d) < 6.5; };
  for (let t = 3; t < f0.length; t++) { const v = flat(t); if (v && s < 0) s = t; if ((!v || t === f0.length - 1) && s >= 0) { if (t - s >= 26) out.push({ a: s / FPS - 0.03, b: t / FPS }); s = -1; } }
  return out;
}

export function listen(x) {
  const db = loudness(x), ph = phrases(db), { f0, r, med } = pitch(x, db, ph), cep = cepstra(x, db.length);
  return { dur: x.length / SR, db, ph, f0, r, med, held: heldSounds(cep, f0, db), rep: soundRepeats(cep, db, ph) };
}

// Voice metrics, once words are known.
export function voice(L, words) {
  const { db, ph, f0, r, med, dur } = L, st = [], hnr = [];
  for (let i = 0; i < f0.length; i++) if (f0[i]) { st.push(12 * Math.log2(f0[i] / med)); hnr.push(10 * Math.log10(r[i] / (1 - r[i]))); }
  const lev = [], ends = [];
  for (const p of ph) {
    const a = Math.floor(p.a * FPS), b = Math.min(db.length, Math.floor(p.b * FPS)); if (b - a < 40) continue;
    const top = pct(db.subarray(a, b), 0.8); lev.push(top);
    ends.push(pct(db.subarray(Math.max(a, b - 40), b), 0.8) - top);
  }
  const talk = ph.reduce((s, p) => s + p.b - p.a, 0), span = ph.length ? ph[ph.length - 1].b - ph[0].a : dur;
  const line = [];                                   // pace every 2 s over an 8 s window
  for (let t = 4; t <= Math.max(4, span - 2); t += 2) { const w = words.filter(w => w.a >= t - 4 && w.a < t + 4).length; line.push({ t, v: w * 60 / 8 }); }
  const rush = [];
  for (const p of ph) { const w = words.filter(w => (w.a + w.b) / 2 >= p.a && (w.a + w.b) / 2 <= p.b).length, d = p.b - p.a; if (w >= 6 && w / d * 60 > 230) rush.push({ a: p.a, b: p.b, wpm: Math.round(w / d * 60) }); }
  return {
    wpm: words.length / Math.max(span, 1) * 60, talkRatio: talk / Math.max(span, 1), hz: med,
    melody: sd(st), level: sd(lev), ends: mean(ends), smooth: pct(hnr, 0.5), line, rush
  };
}

// Tone: pitch, loudness and speed for every word, every idea and every part of the story.
const FN = /^(i|a|an|the|and|but|so|or|to|of|in|on|at|for|from|with|by|as|is|am|are|was|were|be|been|it|its|he|she|we|they|you|my|your|his|her|our|their|me|him|us|them|that|this|then|than|had|has|have|do|did|if|there|what|when|who|just|very)$/i;
export function tone(L, words, us, lanes) {
  const { db, f0, med, ph } = L, st = i => 12 * Math.log2(f0[i] / med), clip = (t, n) => Math.max(0, Math.min(n, Math.round(t * FPS)));
  const sp = []; for (const p of ph) for (let i = clip(p.a, db.length); i < clip(p.b, db.length); i++) sp.push(db[i]);
  const ref = pct(sp, 0.6), rd = x => Math.round(x * 10) / 10;
  const frames = (a, b) => { const P = [], D = []; for (let i = clip(a, f0.length); i < clip(b, f0.length); i++) { if (f0[i]) P.push(st(i)); if (db[i] > ref - 25) D.push(db[i]); } return [P, D]; };
  const W = words.map(w => { const [P, D] = frames(w.a, Math.max(w.b, w.a + 0.12)); return { p: P.length > 2 ? pct(P, 0.5) : null, k: P.length > 2 ? pct(P, 0.9) : null, l: D.length ? pct(D, 0.85) - ref : -12 }; });
  // voices drift down through a line, so judge each word against that drift, not the raw pitch
  const at = words.map(w => { const p = ph.filter(p => p.a <= w.a + 0.15).pop(); return Math.min(4, Math.max(0, w.a - (p?.a ?? w.a))); });
  for (const key of ['k', 'l']) { const ok = W.map((w, i) => [at[i], w[key]]).filter(([, y]) => y != null && y > -11), mx = mean(ok.map(o => o[0])), my = mean(ok.map(o => o[1])), sl = ok.reduce((s, [x, y]) => s + (x - mx) * (y - my), 0) / (ok.reduce((s, [x]) => s + (x - mx) ** 2, 0) || 1); W.forEach((w, i) => { if (w[key] != null) w[key] -= Math.min(0, sl) * (at[i] - mx) + (at[i] < 0.12 ? 0.8 : 0); }); }
  const kp = W.map(w => w.k).filter(x => x != null), kl = W.map(w => w.l), mp = mean(kp), sp1 = Math.max(0.9, sd(kp)), ml = mean(kl), sl = Math.max(1.6, sd(kl));
  const z = W.map((w, i) => (w.k == null ? 0 : (w.k - mp) / sp1) + (w.l - ml) / sl + Math.min(0.6, Math.max(0, (words[i].b - words[i].a) - 0.45)));
  let last = null; words.forEach((w, i) => { w.p = W[i].p == null ? last ?? 0 : rd(W[i].p); last = w.p; w.l = rd(W[i].l); w.z = Math.round(z[i] * 10) / 10; const t = w.t.replace(/[^a-z0-9']/gi, ''); if (/\w/.test(t) && !FN.test(t) && z[i] > 2.1 && [-2, -1, 1, 2].every(d => !(z[i + d] > z[i]))) w.s = 1; });
  const talk = (a, b) => ph.reduce((s, p) => s + Math.max(0, Math.min(b, p.b) - Math.max(a, p.a)), 0);
  const ideas = us.map((u, k) => {
    const a = words[u.i0].a, e = ph.find(p => p.a <= u.b && p.b >= u.b - 0.3)?.b ?? u.b, b = Math.max(u.a + 0.3, Math.min(e, us[k + 1]?.a ?? e)), [P, D] = frames(a, b), t = Math.max(0.4, talk(a, b));
    const E = []; for (let i = clip(b, f0.length) - 1; i > clip(Math.max(a, b - 0.9), f0.length) && E.length < 36; i--) if (f0[i]) E.unshift(st(i));
    const c = E.length >> 1, d = E.length > 11 ? mean(E.slice(-Math.min(8, c))) - mean(E.slice(0, c)) : 0, prev = ph.filter(p => p.b <= a + 0.15).pop();
    return { pace: Math.round(u.n / t * 60), hi: rd(mean(P)), mv: rd(sd(P)), lo: rd(D.length ? mean(D) - ref : 0), end: d > 1.6 ? 'up' : d < -0.8 ? 'down' : 'level', pre: k && prev ? rd(Math.max(0, a - prev.b)) : 0 };
  });
  const parts = lanes.map((n, l) => { const g = us.map((u, k) => [u, ideas[k]]).filter(([u]) => u.lane === l && !u.side), N = g.reduce((s, [u]) => s + u.n, 0), av = f => g.reduce((s, [u, t]) => s + f(t) * u.n, 0) / N; return N >= 4 ? { l, n: N, pace: Math.round(av(t => t.pace)), hi: rd(av(t => t.hi)), lo: rd(av(t => t.lo)), mv: rd(av(t => t.mv)) } : null; }).filter(Boolean);
  const range = f => parts.length > 1 ? Math.max(...parts.map(f)) - Math.min(...parts.map(f)) : 0, min = Math.max(talk(0, L.dur) / 60, 0.2), stm = us.map((u, k) => [u, ideas[k]]).filter(([u]) => !/\?$/.test(u.text));
  return { ideas, parts, contrast: rd((range(p => p.hi) / 2.5 + range(p => p.lo) / 4 + range(p => p.pace) / 45) / 3 * 10) / 10, punch: rd(words.filter(w => w.s).length / min), up: stm.length ? stm.filter(([, t]) => t.end === 'up').length / stm.length : 0, breath: rd(mean(ph.map(p => p.b - p.a))), pace: Math.round(words.length / min) };
}
