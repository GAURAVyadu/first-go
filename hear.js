// First Go: speech to timed words, with guards for the ways a small model goes wrong.
import { SR } from './engine.js';
import { toWords } from './flow.js';
const nrm = t => t.toLowerCase().replace(/[^a-z0-9' ]/g, '').trim();
// the same run of 1 to 8 words, four or more times in a row, is the model looping
const looping = ch => { const w = ch.map(c => nrm(c.text)).filter(Boolean); for (let n = 1; n <= 8; n++) for (let i = 0; i + n * 4 <= w.length; i++) { let ok = true; for (let j = n; ok && j < n * 4; j++) ok = w[i + j] === w[i + j - n]; if (ok) return true; } return false; };
export async function transcribe(asr, x, L, onStep = () => { }) {
  const ph = L.ph, take = async (s, e, max = 220) => { const r = await asr(x.slice(Math.floor(s * SR), Math.floor(e * SR)), { return_timestamps: 'word', max_new_tokens: max }); return r.chunks.map(c => ({ text: c.text, timestamp: [c.timestamp[0] + s, c.timestamp[1] == null ? null : Math.min(e + 0.2, c.timestamp[1] + s)] })); };
  const gapIn = (a, b) => { let g = null; for (let k = 0; k + 1 < ph.length; k++) { const p = ph[k].b, q = ph[k + 1].a, m = (p + q) / 2; if (m > a && m < b && (!g || q - p > g.d)) g = { m, d: q - p }; } return g; };
  const safe = async (s, e, depth = 0) => {
    const c = await take(s, e, Math.min(220, Math.ceil((e - s) * 8) + 12)); if (!looping(c)) return c;
    const g = e - s > 2.5 && depth < 4 ? gapIn(s + (e - s) * 0.2, s + (e - s) * 0.8) : null;
    return g ? [...await safe(s, g.m, depth + 1), ...await safe(g.m, e, depth + 1)] : [];
  };
  const out = [], from = ph.length ? Math.max(0, ph[0].a - 0.3) : 0, end = ph.length ? Math.min(L.dur, ph[ph.length - 1].b + 0.3) : L.dur; let s = from;
  while (s < end - 0.3) { let e = Math.min(end, s + 27); if (e < end) { const g = gapIn(s + 12, e); if (g) e = g.m; } out.push(...await safe(s, e)); s = e; onStep((s - from) / (end - from)); }
  // words "heard" during silence are inventions of the model
  const w = toWords(out).filter(w => ph.some(p => w.b > p.a - 0.4 && w.a < p.b + 0.7));
  // clear speech with (almost) no words means the model skipped it: listen to that stretch again on its own
  for (const p of ph.filter(p => p.b - p.a > 0.8)) {
    const inside = w.filter(q => (q.a + q.b) / 2 > p.a - 0.15 && (q.a + q.b) / 2 < p.b + 0.15); if (inside.length > (p.b - p.a) * 0.6) continue;
    const c = await take(Math.max(0, p.a - 0.2), p.b + 0.2, 120), more = looping(c) ? [] : toWords(c);
    if (more.length > inside.length + 1) { for (const q of inside) w.splice(w.indexOf(q), 1); w.push(...more); w.sort((a, b) => a.a - b.a); }
  }
  return align(w, ph);
}

export const syl = t => { const w = t.toLowerCase().replace(/[^a-z0-9]/g, ''); if (/\d/.test(w)) return Math.max(2, w.length * 1.6); return Math.max(1, (w.replace(/(?:[^laeiouy]es|[^td]ed|[^l]e)$/, m => m[0]).match(/[aeiouy]+/g) || []).length); };
// The model's word times run late and drift. The audio knows exactly where each phrase starts and stops,
// so share the words out among the phrases, then lay them inside those edges.
export function align(words, ph) {
  const n = words.length, P = ph.length; if (!n || !P) return words;
  const ex = [0]; words.forEach(w => ex.push(ex[ex.length - 1] + 0.05 + 0.2 * syl(w.t))); const talk = ph.reduce((s, p) => s + p.b - p.a, 0), rate = talk / ex[n];
  const end = w => /[.?!]["')]*$/.test(w.t) ? 0.35 : /[,…]$/.test(w.t) ? 0.15 : 0; let lag = 0.15, cut = null;
  for (let round = 0; round < 2; round++) {
    let prev = new Float64Array(n + 1).fill(1e9); prev[0] = 0; const from = [];
    for (let p = 0; p < P; p++) {
      const { a, b } = ph[p], cur = new Float64Array(n + 1).fill(1e9), bk = new Int32Array(n + 1);
      for (let j = 0; j <= n; j++) {
        if (j < n && words[j].b - lag < a - 2.5) { continue; }
        cur[j] = prev[j] + 0.5 + (b - a) * 0.9; bk[j] = j; if (!j || words[j - 1].a - lag > b + 2.5) continue;
        for (let i = j - 1; i >= 0 && j - i < 140; i--) {
          if (words[i].a - lag < a - 2.5) break; if (prev[i] > 1e8) continue;
          const c = prev[i] + Math.min(1.5, Math.abs(words[i].a - lag - a)) + 0.7 * Math.min(1.5, Math.abs(words[j - 1].b - lag - b)) + 0.9 * Math.abs(Math.log((ex[j] - ex[i]) * rate / (b - a))) - end(words[j - 1]);
          if (c < cur[j]) { cur[j] = c; bk[j] = i; }
        }
      }
      from.push(bk); prev = cur;
    }
    if (prev[n] > 1e8) return words; cut = []; let j = n; for (let p = P - 1; p >= 0; p--) { const i = from[p][j]; cut[p] = [i, j]; j = i; }
    if (j) return words; const d = cut.map(([i, j], p) => i < j ? words[i].a - ph[p].a : null).filter(x => x != null).sort((x, y) => x - y); lag = Math.max(-0.2, Math.min(0.6, d[d.length >> 1] ?? 0));
  }
  cut.forEach(([i, j], p) => {
    if (i >= j) return; const { a, b } = ph[p], s = words[i].a, e = Math.max(words[j - 1].b, s + 0.1), T = ex[j] - ex[i], g = []; let last = a;
    for (let k = i; k < j; k++) { const m = (Math.min(e, words[k].b) - s) / (e - s), y = (ex[k + 1] - ex[i]) / T; g.push(k === j - 1 ? b : a + (b - a) * (0.35 * m + 0.65 * y)); }
    for (let k = i; k < j; k++) { words[k].a = last; words[k].b = last = Math.max(last + 0.04, g[k - i]); words[k].ph = p; }
  });
  return words;
}
