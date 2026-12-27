// First Go: thought-flow engine. Turns timed words + sentence meanings into a map of the talk.
import { logic, storyScore, storyFixes } from './story.js';
export const LANES = ['Setup', 'Struggle', 'Turn', 'Result', 'Point'];

// What each part of a story tends to sound like. Compared by meaning, not by keyword.
export const PROTOS = [
  ['Setup', 'I was working as a student living in a small town.'], ['Setup', 'It started a few years ago when I began a new job.'], ['Setup', 'We opened a small shop near the college.'], ['Setup', 'I had very little money at that time.'],
  ['Struggle', 'Nothing was working and I was scared of failing.'], ['Struggle', 'Nobody came and we lost all our money.'], ['Struggle', 'I was stuck, everyone rejected me.'], ['Struggle', 'It was the hardest problem and I wanted to quit.'],
  ['Turn', 'Then someone told me something that changed everything.'], ['Turn', 'That night I decided to try a different way.'], ['Turn', 'Suddenly I noticed what I was doing wrong, so I changed it.'], ['Turn', 'Then one day I met a person who gave me advice.'],
  ['Result', 'After that we sold out and sales doubled.'], ['Result', 'In the end we won and it finally worked.'], ['Result', 'Within a month we had many customers.'],
  ['Point', 'That is when I understood what really matters.'], ['Point', 'The lesson is that people care about how you make them feel.'], ['Point', 'What I learned is that you should never give up.'], ['Point', 'People buy the feeling, not the thing.']
];
const CUES = {
  Setup: /\b(when i was|years? (ago|old)|back in|in (19|20)\d\d|i started|we started|i used to|i was (a|in|at|working|living|studying|\d+)|it was a|grew up|there was a)\b/i,
  Struggle: /\b(but|problem|scared|afraid|fail(ed|ure|ing)?|nobody|no one|not (a|one|even)|lost|stuck|reject\w*|broke|cried|fear|worst|hard(est)?|couldn'?t|didn'?t work|zero|struggl\w*|down the drain)\b/i,
  Turn: /\b(then (an?|one|my|i|he|she|they|someone)|suddenly|one day|that (night|day|moment|evening|morning)|so i (changed|decided|tried|asked|called|went|stopped|started)|decided|realised i|noticed|told me|instead)\b/i,
  Result: /\b(sold out|by (monday|tuesday|wednesday|thursday|friday|saturday|sunday|next|the end)|finally|in the end|after that|within|doubled|tripled|grew|worked|won|got the|became|today we|now (we|i))\b/i,
  Point: /\b(i (understood|realis|realiz|learn)\w*|lesson|the point|that'?s why|that is (when|why)|which means|remember|so if you|you (should|need to|have to|must)|people (buy|want|don'?t|remember|follow)|matters|(tells?|shows?|teach|teaches|gives?) you|the truth is|what i'?m saying)\b/i
};
export const CONCRETE = /\d|\b((first|last|that|one) (day|night|week|month|year)|sat|stood|walked|poured|held|leaned|two|three|four|five|six|seven|eight|nine|ten|hundred|thousand|lakh|crore|monday|tuesday|wednesday|thursday|friday|saturday|sunday|morning|night|evening|january|february|march|april|june|july|august|september|october|november|december|said|told|asked|shouted|whispered|mother|father|brother|sister|grandmother|friend|rain|smell|hands?|street|kitchen|train|phone|door)\b/i;
const STOP = new Set("a an the and or but so because if then than that this these those is am are was were be been being i you he she it we they me him her us them my your his its our their to of in on at for from with by as about into over after before out up down off not no do does did done have has had having will would can could should may might just very really also too there here what which who whom when where why how all any some more most much many lot one thing things get got go going went come came say said like know mean basically actually okay ok yeah yes well um uh hmm er erm".split(' '));
const norm = w => w.toLowerCase().replace(/[’]/g, "'").replace(/[^a-z0-9']/g, '');
const stem = w => w.replace(/'s$/, '').replace(/(ing|ers|er|ed|es|s)$/, m => w.length - m.length > 2 ? '' : m).replace(/(.)\1$/, '$1');
export const content = t => new Set(t.split(/\s+/).map(norm).filter(w => w.length > 2 && !STOP.has(w)).map(stem));
const jac = (a, b) => { let k = 0; for (const x of a) if (b.has(x)) k++; return k / (Math.min(a.size, b.size) || 1); };
export const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
const round = (x, d = 0) => Math.round(x * 10 ** d) / 10 ** d, clamp = (x, a = 0, b = 100) => Math.max(a, Math.min(b, x));

// Whisper chunks -> clean words
export function toWords(chunks) {
  const out = [];
  for (const c of chunks) {
    let t = c.text; if (!t || !t.trim()) continue; let [a, b] = c.timestamp; if (b == null || b < a) b = a + 0.2;
    const p = out[out.length - 1];
    if (p && (!/^\s/.test(t) || /^[\s.…,?!-]+$/.test(t))) { p.t += t.trim(); if (/[a-z0-9]/i.test(t)) p.b = Math.max(p.b, b); continue; }
    out.push({ t: t.trim(), a, b });
  }
  // "that is when I. Realised" is one sentence with a hole in it, not two
  out.forEach((w, i) => { const n = out[i + 1]; if (n && /[a-z]\.$/i.test(w.t) && !/\.\.\.$/.test(w.t) && OPEN.test(norm(w.t))) { w.t = w.t.slice(0, -1); if (!/^(I\b|I')/.test(n.t)) n.t = n.t[0].toLowerCase() + n.t.slice(1); } });
  // a decoder that loops on one word is a glitch, not speech
  return out.filter((w, i) => !(i > 5 && [1, 2, 3, 4, 5].every(k => norm(out[i - k].t) === norm(w.t))));
}
// a full stop after "I" or "the" is the transcript guessing: that sentence never finished
const OPEN = /^(i|a|an|the|my|our|your|to|of|and|but|so|because|with|for|from|had|was|were|we|he|she|they|if|then|when)$/;
const ENDS = w => /[.?!]["')]*$/.test(w.t) && !/(\.\.\.|…)$/.test(w.t) && !OPEN.test(norm(w.t));

export function units(words) {
  const out = []; let cur = [];
  const flush = () => { if (cur.length) out.push(cur); cur = []; };
  words.forEach((w, i) => {
    cur.push(i); const n = words[i + 1], gap = n ? n.a - w.b : 9;
    if (ENDS(w)) flush();
    else if (n && cur.length >= 5 && /^and$/i.test(norm(n.t)) && /^then$/i.test(norm(words[i + 2]?.t || '')) && (gap > 0.2 || /,$/.test(w.t))) flush();
    else if (n && cur.length >= 8 && /,$/.test(w.t) && /^but$/i.test(norm(n.t))) flush();
    else if (cur.length >= 14 && n && /^(and|but|so|because|then)$/i.test(norm(n.t)) && (gap > 0.25 || /,$/.test(w.t) || cur.length > 24)) flush();
  });
  flush();
  const m = [];
  for (const u of out) { const p = m[m.length - 1]; if (p && u.filter(i => !STOP.has(norm(words[i].t))).length < 2 && u.length < 4) p.push(...u); else m.push(u); }
  return m.map((ix, k) => ({ k, i0: ix[0], i1: ix[ix.length - 1], a: words[ix[0]].a, b: words[ix[ix.length - 1]].b, n: ix.length, text: ix.map(i => words[i].t).join(' ') }));
}
// Texts the meaning model must read: every idea, then the story-part examples.
export const textsFor = us => [...us.map(u => bare(u.text)), ...PROTOS.map(p => p[1])];
export const bare = t => t.replace(/\b(um+|uh+|hmm+|erm?|basically|actually|literally|you know|i mean|kind of|sort of|like)\b,?\s*/gi, '').replace(/^(and|so|but|okay|yeah|then)[, ]+/i, '').trim() || t;

function fillers(words) {
  const hit = [], W = words.map(w => norm(w.t)), add = (i, n, k) => { for (let j = 0; j < n; j++) words[i + j].cut = 'filler'; hit.push({ i, n, k, a: words[i].a }); };
  for (let i = 0; i < W.length; i++) {
    if (words[i].cut) continue; const w = W[i], n = W[i + 1], p = W[i - 1], comma = /,$/.test(words[i].t), pc = i && /[,.]$/.test(words[i - 1].t);
    if (/^(um+|uh+|uhm|hmm+|mm+|erm?|ah+|aa+)$/.test(w)) add(i, 1, 'um');
    else if (w === 'you' && n === 'know' && !/^(what|how|why|who|that|the|if|when|where|this|my|him|her|them)$/.test(W[i + 2] || '')) add(i, 2, 'you know');
    else if (w === 'i' && n === 'mean' && !/^(it|that|this|what)$/.test(W[i + 2] || '')) add(i, 2, 'I mean');
    else if ((w === 'kind' || w === 'sort') && n === 'of' && !/^(a|the|this|that|what|some|any|every|different|same|one)$/.test(p || '')) add(i, 2, w + ' of');
    else if (/^(basically|actually|literally|honestly|obviously|simply)$/.test(w)) add(i, 1, w);
    else if (w === 'like' && (comma || pc) && !/^(would|i|you|we|they|to|don't|didn't|feel|feels|felt|look|looks|looked|sound|sounds)$/.test(p || '')) add(i, 1, 'like');
    else if (w === 'like' && /^(so|just|was|were|is|and|but|really)$/.test(p || '') && !/^(a|an|the|this|that|my|you|me)$/.test(n || '')) add(i, 1, 'like');
    else if ((w === 'so' || w === 'okay' || w === 'yeah' || w === 'right') && comma && (i === 0 || pc)) add(i, 1, w);
    else if (w === 'the' && n === 'thing' && W[i + 2] === 'is') add(i, 3, 'the thing is');
  }
  return hit;
}
function restarts(words) {
  const W = words.map(w => norm(w.t)), out = [], ok = /^(very|really|so|that|had|no|yes|many|long|far|again|more|bye|ha|knock|day|one|on|step)$/;
  for (let i = 0; i < W.length; i++) for (let n = 5; n >= 1; n--) {
    if (i + 2 * n > W.length || words[i].cut === 'restart') continue; let same = true;
    for (let j = 0; j < n; j++) if (!W[i + j] || W[i + j] !== W[i + n + j]) { same = false; break; }
    if (!same || (n === 1 && ok.test(W[i])) || (n > 1 && ENDS(words[i + n - 1]) && n > 3)) continue;
    for (let j = 0; j < n; j++) words[i + j].cut = 'restart';
    out.push({ i, n, a: words[i].a, b: words[i + 2 * n - 1].b, text: words.slice(i, i + n).map(w => w.t.replace(/[,.]$/, '')).join(' ') }); i += n - 1; break;
  }
  return out;
}
// Silences from the audio, matched to the word they follow.
function pauses(words, ph) {
  const out = [];
  for (let k = 0; k + 1 < ph.length; k++) {
    const a = ph[k].b, b = ph[k + 1].a, d = b - a; if (d < 0.35) continue; const m = a + Math.min(0.4, d / 2);
    let i = -1; for (let j = 0; j < words.length; j++) if (words[j].a < m) i = j; else break;
    // word times wobble by a beat, so prefer the full stop right beside the silence
    if (i >= 0 && words[i].ph == null && !ENDS(words[i])) { if (i > 0 && ENDS(words[i - 1]) && a - words[i].a < 0.3) i--; else if (words[i + 1] && ENDS(words[i + 1]) && words[i + 1].a - a < 0.75) i++; }
    if (i < 0 || i === words.length - 1) continue; const w = words[i], end = ENDS(w), comma = /,$/.test(w.t);
    // stopping after "So in college…" is a storyteller setting the scene, not someone losing the thread
    let st = i; while (st > 0 && !ENDS(words[st - 1])) st--; const opening = i - st < 3 && d < 2.2;
    const kind = end ? (d > 2.6 ? 'lost' : 'beat') : opening ? 'breath' : comma ? (d >= 1.3 ? 'stuck' : 'breath') : d >= 0.9 ? 'stuck' : 'breath';
    out.push({ i, a, b, d, kind });
  }
  return out;
}

export function analyse(words, us, vecs, L, V, T) {
  const n = us.length, ue = vecs.slice(0, n), pe = vecs.slice(n), dur = us.length ? us[n - 1].b - us[0].a : 1;
  words.forEach(w => delete w.cut);
  const rs = restarts(words), fl = fillers(words), ps = pauses(words, L.ph), cs = us.map(u => content(bare(u.text)));
  // stumbles the transcript tidied away but the audio still holds
  const heard = L.rep.filter(r => !rs.some(q => Math.abs(q.a - r.t) < 1.2)).map(r => ({ a: r.t, b: r.t + 2 * r.L, soft: true, text: '' }));

  // loops: an idea that lands a second time
  // a word that runs through the whole talk is its topic, and coming back to the topic is not a repeat
  const df = {}; cs.forEach(c => c.forEach(w => df[w] = (df[w] || 0) + 1)); const topic = w => df[w] >= Math.max(4, n * 0.25);
  const loops = [];
  for (let j = 1; j < n; j++) {
    let best = null;
    for (let i = 0; i < j; i++) {
      if (cs[i].size < 2 || cs[j].size < 2) continue; const s = dot(ue[i], ue[j]), o = jac(cs[i], cs[j]), own = [...cs[i]].filter(w => cs[j].has(w) && !topic(w)).length, fresh = [...cs[j]].filter(w => !cs[i].has(w) && !topic(w)).length, turn = /^(but|however|instead)\b/i.test(us[j].text);
      if ((s >= 0.74 || (!turn && ((s >= 0.64 && own) || (s >= 0.6 && fresh <= 1) || (s >= 0.48 && o >= 0.4 && own > 1)))) && (!best || s > best.s)) best = { i, j, s, o };
    }
    if (best) { if (best.i === 0 && j === n - 1 && n > 5) best.callback = true; loops.push(best); us[j].again = best.callback ? null : best.i; }
  }
  const root = k => { while (us[k].again != null) k = us[k].again; return k; };
  us.forEach(u => { if (u.again != null) u.again = root(u.k); });

  // which part of the story each idea belongs to: meaning + cue words, smoothed so one odd line cannot flip it
  const score = us.map((u, k) => LANES.map((l, li) => {
    let s = Math.max(...PROTOS.map((p, q) => p[0] === l ? dot(ue[k], pe[q]) : -1)); if (CUES[l].test(u.text)) s += 0.22;
    const x = n > 1 ? k / (n - 1) : 0; return s + 0.16 * (1 - Math.abs(x - li / 4)) + (k === 0 && li === 0 ? 0.05 : 0) + (k === n - 1 && li === 4 ? 0.1 : 0);
  }));
  const back = []; let v = score[0]?.slice() || [];
  for (let k = 1; k < n; k++) { const nv = [], bk = []; for (let l = 0; l < 5; l++) { let b = -9, bi = 0; for (let m = 0; m < 5; m++) { const c = v[m] - (m === l ? 0 : l > m ? 0.04 : 0.12); if (c > b) { b = c; bi = m; } } nv.push(b + score[k][l]); bk.push(bi); } v = nv; back.push(bk); }
  if (n) { let l = v.indexOf(Math.max(...v)); us[n - 1].lane = l; for (let k = n - 2; k >= 0; k--) us[k].lane = l = back[k][l]; }
  us.forEach(u => { if (u.again != null) u.lane = us[u.again].lane; });

  // side tracks: an idea that fits neither what came before nor what follows
  const near = (k, a, b) => { let m = -1; for (let i = Math.max(0, a); i <= Math.min(n - 1, b); i++) if (i !== k) m = Math.max(m, dot(ue[k], ue[i]) + 0.25 * jac(cs[k], cs[i])); return m; };
  us.forEach((u, k) => { u.fit = n > 3 ? Math.max(near(k, k - 3, k - 1), near(k, k + 1, k + 3)) : 1; });
  const all = new Float32Array(ue[0]?.length || 0); ue.forEach(v => v.forEach((x, i) => all[i] += x));
  us.forEach((u, k) => { const o = all.map((x, i) => x - ue[k][i]); u.whole = n > 3 ? dot(o, ue[k]) / Math.sqrt(dot(o, o)) : 1; });
  const med = [...us.map(u => u.fit)].sort((a, b) => a - b)[n >> 1] || 0;
  us.forEach((u, k) => { u.side = n > 5 && k > 0 && k < n - 1 && !/^(and |so |but )?(you|it|that|this|those|these|they|he|she|which|because)\b/i.test(u.text) && u.again == null && !us.some(x => x.again === k) && cs[k].size >= 3 && u.fit < Math.min(0.24, med * 0.62) && u.whole < 0.24 && !/Turn|Result|Point/.test(LANES.filter(l => CUES[l].test(u.text)).join()) && Math.max(...LANES.map((_, l) => score[k][l] - (CUES[LANES[l]].test(u.text) ? 0.22 : 0))) < 0.56; });

  const stuck = ps.filter(p => p.kind === 'stuck' || p.kind === 'lost'), beats = ps.filter(p => p.kind === 'beat' && p.d >= 0.5);
  stuck.forEach(p => { p.before = words.slice(Math.max(0, p.i - 4), p.i + 1).map(w => w.t).join(' ').replace(/[.,…]+$/, ''); p.after = words.slice(p.i + 1, p.i + 5).map(w => w.t).join(' '); });
  const real = loops.filter(l => !l.callback), side = us.filter(u => u.side), wc = words.length, min = Math.max(dur / 60, 0.5);
  us.forEach(u => { for (let i = u.i0; i <= u.i1; i++) if (!words[i].cut && (u.again != null || u.side)) words[i].cut = u.side ? 'side' : 'loop'; });
  const kept = words.filter(w => !w.cut).length;

  // story checks
  const first = us[0]?.text || '', F = first.toLowerCase(), has = LANES.map((_, l) => us.filter(u => u.lane === l && !u.side && u.again == null && (score[u.k][l] > 0.42)));
  const throat = /^(so,? )?(okay|ok|hi|hello|hey|yeah|basically|actually|um|uh|today)\b|\b(i want to talk|i('m| am) going to (talk|tell)|let me tell|talk about)\b/i.test(first);
  let hook = 40; if (throat) hook -= 35; else if (/^so\b/i.test(first)) hook -= 8; if (us[0]?.n <= 14) hook += 20; if (/\d|\b(one|two|three|four|five|six|seven|eight|nine|ten|zero|hundred|thousand|lakh|crore|first|only)\b/i.test(F)) hook += 15; if (CUES.Struggle.test(first)) hook += 25; if (/\?/.test(first)) hook += 12; if (/\b(i|my|we)\b/i.test(first)) hook += 5;
  hook = clamp(hook);
  const concrete = us.filter(u => CONCRETE.test(u.text) || /\s[A-Z][a-z]{2,}/.test(u.text.replace(/[.?!] [A-Z]/g, ' ')));
  const spec = n ? concrete.length / n : 0;

  const per = x => x / min;
  // penalties are per minute, and fade out so a rough take still shows progress on the next one
  const cost = { loops: per(real.length) * 9, stuck: per(stuck.reduce((s, p) => s + Math.min(2, p.d / 1.2), 0)) * 7, restarts: per(rs.length + heard.length * 0.5) * 4, side: per(side.length) * 8, fillers: Math.max(0, fl.length / Math.max(wc, 1) * 100 - 1) * 4 };
  const flow = 100 * Math.exp(-Object.values(cost).reduce((a, b) => a + b, 0) / 90);
  const band = (x, a, b, w) => x < a ? clamp(1 - (a - x) / w, 0, 1) : x > b ? clamp(1 - (x - b) / w, 0, 1) : 1;
  const vs = { pace: band(V.wpm, 130, 170, 60), melody: band(V.melody, 2.6, 6, 1.8), level: band(V.level, 1.6, 6, 1.6), ends: band(V.ends, -5, 3, 6), smooth: band(V.smooth, 6.5, 40, 5), beats: band(per(beats.length), 3, 14, 3) };
  const voice = Object.values(vs).reduce((a, b) => a + b, 0) / 6 * 100;

  const R = { dur: L.dur, wc, kept, us, words, loops, stuck, beats, rs, heard, fl, side: side.map(u => u.k), has: has.map(h => h.map(u => u.k)), hook, throat, spec, concrete: concrete.map(u => u.k), ph: L.ph, V, vs, scores: { flow: round(flow), story: 0, voice: round(voice) } };
  if (T) R.tone = T;
  R.logic = logic(R, ue); R.scores.story = storyScore(R); R.fixes = [...storyFixes(R), ...fixes(R)].sort((a, b) => b.w - a.w); return R;
}

const q = s => '“' + s.replace(/[,.]$/, '') + '”', short = (s, n = 12) => { const w = s.split(' '); return w.length > n ? w.slice(0, n).join(' ') + '…' : s; };
const times = n => n === 1 ? 'once' : n === 2 ? 'twice' : n + ' times';
function fixes(R) {
  const f = [], min = Math.max(R.dur / 60, 0.5), { us, V } = R, real = R.loops.filter(l => !l.callback);
  if (real.length) {
    const c = {}; us.forEach(u => { if (u.again != null) (c[u.again] ??= [u.again]).push(u.k); });
    const g = Object.values(c).sort((a, b) => b.length - a.length)[0], a = us[g[0]], b = us[g[1]];
    f.push({ id: 'loops', w: 26 + real.length / min * 12, at: b.a, t: 'Say it once, then stop', why: `You already landed it the first time: ${q(short(a.text))}. Then you came back to it ${times(g.length - 1)}.`, ev: b.text, next: 'After your key line, close your mouth and count to two in your head. Let the silence tell you it landed. If you feel the urge to explain again, move to what happened next.' });
  }
  if (R.stuck.length) {
    const s = [...R.stuck].sort((a, b) => b.d - a.d)[0], tot = R.stuck.reduce((x, p) => x + p.d, 0);
    f.push({ id: 'stuck', w: 14 + tot / min * 7, at: s.a - 1.5, t: 'Know the end of the sentence before you start it', why: `You stopped mid-sentence ${times(R.stuck.length)}. The longest gap was ${s.d.toFixed(1)} seconds, right after ${q(s.before)}.`, ev: s.before + ' … ' + s.after, next: 'Pause at full stops, not in the middle. Before each sentence, take one breath and pick its last word. Then speak towards that word.' });
  }
  if (R.side.length) f.push({ id: 'side', w: 16 + R.side.length / min * 10, at: us[R.side[0]].a, t: 'Leave the side road out', why: `${q(short(us[R.side[0]].text))} does not connect to the lines around it, so the listener has to find the road again.`, ev: us[R.side[0]].text, next: 'Before you add a detail, ask: does the ending need this? If not, drop it.' });
  const bad = R.rs.length + (R.heard.length >> 1);
  if (bad >= 2) f.push({ id: 'restarts', w: 8 + bad / min * 5, at: (R.rs[0] || R.heard[0]).a, t: 'Finish the sentence you started', why: `You restarted ${bad} times${R.rs[0] ? `, for example ${q(R.rs[0].text + ', ' + R.rs[0].text)}` : ''}. Your mouth is starting before the thought is ready.`, ev: '', next: 'Start each sentence half a second later than feels natural. If it comes out wrong, keep going to the full stop anyway.' });
  const fr = R.fl.length / Math.max(R.wc, 1) * 100;
  if (fr > 2.5) { const m = {}; R.fl.forEach(x => m[x.k] = (m[x.k] || 0) + 1); const top = Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 2); f.push({ id: 'fillers', w: 6 + fr * 3, at: R.fl[0].a, t: 'Swap the filler for silence', why: `${R.fl.length} fillers in ${R.wc} words. Your usual one is ${top.map(x => q(x[0]) + ' (' + x[1] + ')').join(' and ')}.`, ev: '', next: 'When you feel one coming, breathe in through your nose. You cannot say “like” while breathing in.' }); }
  if (us.length >= 4) {
    if (R.throat) f.push({ id: 'hook', w: 24, at: us[0].a, t: 'Start inside the story', why: `You opened with ${q(short(us[0].text))}. That announces a story instead of starting one.`, ev: us[0].text, next: R.has[1].length ? `Try opening with this line of yours instead: ${q(short(us[R.has[1][0]].text, 16))}` : 'Open with the worst moment, in one short line. Explain who and where after that.' });
    const opinion = us.filter(u => u.lane === 4).length > us.length * 0.6;
    if (opinion && R.spec < 0.4) f.push({ id: 'proof', w: 23, at: us[0].a, t: 'Prove it with one moment', why: 'This was all opinion. People nod at opinions, but they remember what happened to someone.', ev: '', next: 'Say your point once. Then say “Let me tell you when I saw this…” and tell one real moment.' });
    else if (!R.has[2].length) f.push({ id: 'turn', w: 21, at: 0, t: 'Give the story a turn', why: 'I could not find the moment things changed. Without it, this is a list of events.', ev: '', next: 'Add one line that starts with “Then one day…” or “That night I decided…”.' });
    if (!R.has[4].length) f.push({ id: 'point', w: 19, at: us[us.length - 1].a, t: 'Tell them why it matters', why: 'The story ends without a takeaway, so the listener has to guess the point.', ev: us[us.length - 1].text, next: 'End with one line that starts “That is when I understood…”. Say it, then stop recording.' });
    if (R.spec < 0.25) f.push({ id: 'concrete', w: 15, at: 0, t: 'Make me see it', why: `${R.concrete.length ? 'Only ' + R.concrete.length : 'None'} of your ${us.length} ideas had a name, number, time or spoken line in them.`, ev: '', next: 'Pick one moment and give it a place, a number and something a person actually said.' });
  }
  if (V.wpm > 180) f.push({ id: 'fast', w: 7 + (V.wpm - 180) / 3, at: V.rush[0]?.a || 0, t: 'Slow the important line down', why: `You averaged ${Math.round(V.wpm)} words a minute. Most easy-to-follow talkers sit around 130 to 170.`, ev: '', next: 'Say your main line at half speed. Keep the rest as it is.' });
  if (V.wpm < 105 && R.wc > 30) f.push({ id: 'slow', w: 9, at: 0, t: 'Pick up the pace', why: `You averaged ${Math.round(V.wpm)} words a minute, which can feel heavy.`, ev: '', next: 'Speed up through the setup and save the slow delivery for the turn.' });
  if (V.melody < 2.1) f.push({ id: 'flat', w: 13, at: 0, t: 'Let your voice move', why: `Your pitch stayed within a narrow band (${V.melody.toFixed(1)} semitones). It sounds flat even when the words are good.`, ev: '', next: 'Lift your pitch on the surprising word and drop it at the full stop.' });
  if (V.ends < -8) f.push({ id: 'ends', w: 11, at: 0, t: 'Hold the last word', why: `Your voice falls ${Math.abs(V.ends).toFixed(0)} dB at the end of lines, so the most important word gets lost.`, ev: '', next: 'Aim each sentence at someone across the room until the last word is out.' });
  if (V.smooth < 4.5) f.push({ id: 'rough', w: 12, at: 0, t: 'Take the edge off your voice', why: 'Your voice sounded rough or pressed in this take. A noisy room can also cause this.', ev: '', next: 'Sip water, hum for ten seconds, then speak a little lower and softer, as if to one person beside you.' });
  return f.sort((a, b) => b.w - a.w);
}

// Reading drill: which script words came back as something else?
export function readBack(script, words) {
  const A = script.split(/\s+/), a = A.map(norm), b = words.map(w => norm(w.t)), n = a.length, m = b.length, D = Array.from({ length: n + 1 }, (_, i) => { const r = new Uint16Array(m + 1); r[0] = i; return r; });
  for (let j = 0; j <= m; j++) D[0][j] = j;
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) D[i][j] = Math.min(D[i - 1][j] + 1, D[i][j - 1] + 1, D[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  const out = A.map(t => ({ t, ok: false, heard: '' })); let i = n, j = m;
  while (i > 0) { if (j > 0 && D[i][j] === D[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)) { out[i - 1].ok = a[i - 1] === b[j - 1]; out[i - 1].heard = words[j - 1].t; out[i - 1].at = words[j - 1].a; i--; j--; } else if (j > 0 && D[i][j] === D[i][j - 1] + 1) j--; else i--; }
  return out;
}

// Spoken notes, tidied: fillers and restarts out, sentences kept.
export function tidy(words) {
  words.forEach(w => delete w.cut); restarts(words); fillers(words); let o = '', cap = true;
  words.forEach(w => { if (w.cut) { o = o.replace(/, $/, ' '); return; } let t = w.t.replace(/(\.\.\.|…)$/, ''); if (!t) return; if (cap) t = t[0].toUpperCase() + t.slice(1); o += t + ' '; cap = /[.?!]$/.test(t); });
  return o.trim();
}
