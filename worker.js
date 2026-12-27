// First Go: runs the open models on this device. Audio never leaves it.
import * as E from './engine.js';
import * as F from './flow.js';
import { cover } from './story.js';
import { transcribe } from './hear.js';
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

onmessage = async ({ data: { id, job, x, model, script, plan } }) => {
  try {
    if (job === 'warm') { await load(model); return say('ready', { id }); }
    say('step', { id, name: 'Hearing your voice', v: 0.05 });
    const L = E.listen(x);
    if (!L.ph.length) return say('fail', { id, why: 'quiet' });
    await load(model);
    say('step', { id, name: 'Writing down every word', v: 0.12 });
    const w = await transcribe(asr, x, L, v => say('step', { id, name: 'Writing down every word', v: 0.12 + v * 0.7 }));
    if (w.length < (job === 'words' ? 1 : 4)) return say('fail', { id, why: 'quiet' });
    if (job === 'words') return say('done', { id, text: F.tidy(w) });
    const V = E.voice(L, w);
    if (job === 'ref') return say('done', { id, ref: { ...V, line: undefined, rush: undefined, words: w.length, dur: L.dur, beats: L.ph.filter((p, i) => i && p.a - L.ph[i - 1].b >= 0.5).length / Math.max(L.dur / 60, 0.5) } });
    say('step', { id, name: 'Mapping your thoughts', v: 0.86 });
    const us = F.units(w), vec = (await em([...F.textsFor(us), ...(plan || []).map(p => p.text)], { pooling: 'mean', normalize: true })).tolist(), n = us.length + F.PROTOS.length;
    // lanes first (they need meaning), then tone per part, then the full reading
    const lanes = F.analyse(w, us, vec.slice(0, n), L, V).us && E.tone(L, w, us, F.LANES), R = F.analyse(w, us, vec.slice(0, n), L, V, lanes);
    if (plan?.length) R.plan = cover(plan, vec.slice(n), us, vec.slice(0, us.length));
    R.tune = Array.from({ length: Math.floor(L.f0.length / 8) }, (_, i) => { const f = L.f0[i * 8]; return f ? Math.round(120 * Math.log2(f / L.med)) / 10 : null; });
    if (script) R.read = F.readBack(script, w);
    say('done', { id, R });
  } catch (e) { say('fail', { id, why: 'error', msg: String(e?.message || e) }); }
};
