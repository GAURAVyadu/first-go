// First Go: runs the open models on this device. Audio never leaves it.
import * as E from './engine.js';
import * as F from './flow.js';
import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2';

const MODELS = { quick: 'onnx-community/whisper-base.en_timestamped', sharp: 'onnx-community/whisper-small.en_timestamped' };
const MEANING = 'Xenova/all-MiniLM-L6-v2';
env.allowLocalModels = false;
env.backends.onnx.wasm.numThreads = self.crossOriginIsolated ? Math.max(1, Math.min(6, (navigator.hardwareConcurrency || 4) - 2)) : 1;

let asr, asrName, em;
const say = (type, d = {}) => postMessage({ type, ...d });
async function load(name) {
  const files = {}; const progress_callback = p => {
    if (p.status !== 'progress' || !p.total) return; files[p.file + p.name] = [p.loaded, p.total];
    const v = Object.values(files); say('download', { got: v.reduce((s, x) => s + x[0], 0), of: v.reduce((s, x) => s + x[1], 0) });
  };
  const opt = { dtype: 'q8', device: 'wasm', progress_callback };
  if (!asr || asrName !== name) { await asr?.dispose?.(); asr = await pipeline('automatic-speech-recognition', MODELS[name] || MODELS.quick, opt); asrName = name; }
  em ??= await pipeline('feature-extraction', MEANING, opt);
}

async function words(x, L, onStep) {
  const out = []; let s = L.ph.length ? Math.max(0, L.ph[0].a - 0.3) : 0; const end = L.ph.length ? Math.min(L.dur, L.ph[L.ph.length - 1].b + 0.3) : L.dur, from = s;
  while (s < end - 0.3) {
    let e = Math.min(end, s + 27);
    if (e < end) { let g = null; for (let k = 0; k + 1 < L.ph.length; k++) { const a = L.ph[k].b, b = L.ph[k + 1].a, m = (a + b) / 2; if (m > s + 12 && m < e && (!g || b - a > g.d)) g = { m, d: b - a }; } if (g) e = g.m; }
    const r = await asr(x.slice(Math.floor(s * E.SR), Math.floor(e * E.SR)), { return_timestamps: 'word', max_new_tokens: 220 });
    for (const c of r.chunks) out.push({ text: c.text, timestamp: [c.timestamp[0] + s, c.timestamp[1] == null ? null : c.timestamp[1] + s] });
    s = e; onStep((s - from) / (end - from));
  }
  // words "heard" during silence are inventions of the model
  const w = F.toWords(out).filter(w => L.ph.some(p => w.b > p.a - 0.4 && w.a < p.b + 0.7));
  // clear speech with (almost) no words means the model skipped it: listen to that stretch again on its own
  for (const p of L.ph.filter(p => p.b - p.a > 0.8)) {
    const inside = w.filter(q => (q.a + q.b) / 2 > p.a - 0.15 && (q.a + q.b) / 2 < p.b + 0.15);
    if (inside.length > (p.b - p.a) * 0.6) continue;
    const s = Math.max(0, p.a - 0.2), r = await asr(x.slice(Math.floor(s * E.SR), Math.floor((p.b + 0.2) * E.SR)), { return_timestamps: 'word', max_new_tokens: 120 });
    const more = F.toWords(r.chunks.map(c => ({ text: c.text, timestamp: [c.timestamp[0] + s, c.timestamp[1] == null ? null : Math.min(p.b + 0.2, c.timestamp[1] + s)] })));
    if (more.length > inside.length + 1) { for (const q of inside) w.splice(w.indexOf(q), 1); w.push(...more); w.sort((a, b) => a.a - b.a); }
  }
  return w;
}

onmessage = async ({ data: { id, job, x, model, script } }) => {
  try {
    if (job === 'warm') { await load(model); return say('ready', { id }); }
    say('step', { id, name: 'Hearing your voice', v: 0.05 });
    const L = E.listen(x);
    if (!L.ph.length) return say('fail', { id, why: 'quiet' });
    await load(model);
    say('step', { id, name: 'Writing down every word', v: 0.12 });
    const w = await words(x, L, v => say('step', { id, name: 'Writing down every word', v: 0.12 + v * 0.7 }));
    if (w.length < 4) return say('fail', { id, why: 'quiet' });
    const V = E.voice(L, w);
    if (job === 'ref') return say('done', { id, ref: { ...V, line: undefined, rush: undefined, words: w.length, dur: L.dur, beats: L.ph.filter((p, i) => i && p.a - L.ph[i - 1].b >= 0.5).length / Math.max(L.dur / 60, 0.5) } });
    say('step', { id, name: 'Mapping your thoughts', v: 0.86 });
    const us = F.units(w), vec = (await em(F.textsFor(us), { pooling: 'mean', normalize: true })).tolist();
    const R = F.analyse(w, us, vec, L, V);
    R.tune = Array.from({ length: Math.floor(L.f0.length / 8) }, (_, i) => { const f = L.f0[i * 8]; return f ? Math.round(120 * Math.log2(f / L.med)) / 10 : null; });
    if (script) R.read = F.readBack(script, w);
    say('done', { id, R });
  } catch (e) { say('fail', { id, why: 'error', msg: String(e?.message || e) }); }
};
