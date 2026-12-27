// First Go: story logic. How ideas connect, what is at stake, what changed, and how a script is built.
import { content, dot, bare, LANES, CONCRETE } from './flow.js';
const low = t => t.toLowerCase().replace(/^[^a-z0-9]+/, '').replace(/^((um+|uh+|okay|ok|yeah|well|basically|actually|like|you know|i mean)[, ]+)+/, '');
const NEG = /\b(not|no|nobody|no one|never|nothing|didn'?t|couldn'?t|wasn'?t|don'?t|can'?t|won'?t|failed|lost|zero|scared|stuck|rejected|wrong)\b/i;
const jac = (a, b) => { let k = 0; for (const x of a) if (b.has(x)) k++; return k / (Math.min(a.size, b.size) || 1); };
const STAKE = /\b(wanted to|want to|needed to|had to|dream(ed|t)?|scared|afraid|fear(ed)?|terrified|nervous|los(e|ing)|last (chance|money|month|rupee)|only (had|have)|had only|if (i|we|it|this|he|she|they|you)\b.*\b(would|will|could|can)|risk\w*|everything (i|we) had|pressure|depend\w*|sole|in my pocket|rent|debt|loan)\b/i;
const BEFORE = [[/\b(i|we) (used to|thought|believed|assumed|felt|always|never)\b|\bi was (sure|convinced|certain|afraid|scared|so scared)\b/i, 3], [/\b(only|nobody|never|scared|alone|broke)\b/i, 2], [/\b(i was|i had|we had|we were|i wanted)\b/i, 1]];
const AFTER = /\b(now (i|we)|i('ve)? (finally )?(realis|realiz|underst|learn)\w*|i know now|never again|since (then|that)|that('s| is) (when|why)|today (i|we)|taught me|i stopped|changed (me|my|how))\b/i;
const MOMENT = [[/\b(realis|realiz|underst(oo|an)d)\w*/i, 2], [/\b(decided|suddenly|in that moment|that (night|moment|evening|morning))\b/i, 2], [/\b(told me|said|asked me|looked at me|called)\b/i, 1.4], [/\b(changed|different|instead)\b/i, 1]];

// How an idea hangs on to the one before it. said: the speaker used the word. Otherwise it is only implied.
export function linkOf(p, u) {
  if (u.again != null) return { t: 'same' };
  if (u.side || p.side) return { t: 'side' };
  const s = low(u.text), L = (a, said) => ({ t: a, said });
  if (/^((and|so|now) )?(but|however|instead|yet|still|except|unfortunately|until|although)\b/.test(s)) return L('but', true);
  if (/^(and )?(so|therefore|that'?s (why|when)|that is (why|when)|because|as a result|which (meant|is why))\b/.test(s)) return L('so', true);
  if (u.lane === 2 && p.lane !== 2) return L('but', false);
  if (/^(and )?(then|after that|next|later|and)\b/.test(s) && u.lane === p.lane) return L('then', true);
  if (u.lane === 1 && p.lane === 0) return L('but', false);
  if ((u.lane === 3 && p.lane < 3) || (u.lane === 4 && p.lane !== 4)) return L(p.lane === 1 ? 'but' : 'so', false);
  if (/, (but|so|because) /.test(s)) return L(/, but /.test(s) ? 'but' : 'so', true);
  if (NEG.test(u.text) !== NEG.test(p.text)) return L('but', false);
  return L('then', /^(and )?(then|after that|next|and)\b/.test(s));
}

export function logic(R, vec) {
  const us = R.us, n = us.length, main = us.filter(u => u.again == null && !u.side), t0 = us[0]?.a || 0, span = Math.max(1, (us[n - 1]?.b || 1) - t0);
  const links = us.map((u, k) => k ? linkOf(us[k - 1], u) : null), real = links.filter(l => l && l.t !== 'same' && l.t !== 'side');
  const pull = real.length ? real.reduce((s, l) => s + (l.t === 'then' ? 0 : l.said ? 1 : 0.6), 0) / real.length : 0;
  let run = null, a = 0; for (let k = 1; k <= n; k++) if (k === n || links[k].t !== 'then') { if (k - a >= 3 && (!run || k - a > run[1] - run[0] + 1)) run = [a, k - 1]; a = k; }
  const opinion = us.filter(u => u.lane === 4).length > n * 0.6;
  const stake = main.find(u => STAKE.test(u.text.replace(/\bwant(ed)? to (talk|tell|share|say|speak|discuss)\b/gi, '')) && u.k < n * 0.75)?.k ?? null;
  let before = null, bs = 0; main.forEach(u => { if (u.k > n * 0.6 || u.lane > 1) return; const s = Math.max(0, ...BEFORE.map(([r, w]) => r.test(u.text) ? w : 0)) - u.k * 0.05; if (s > bs) { bs = s; before = u.k; } });
  const late = main.filter(u => u.k >= n * 0.5 && (AFTER.test(u.text) || u.lane === 4)); const after = late.length ? late[late.length - 1].k : null;
  const change = before != null && after != null && before !== after;
  let moment = null, ms = 0.9; main.forEach(u => { if (!u.k) return; const s = MOMENT.reduce((x, [r, w]) => x + (r.test(u.text) ? w : 0), 0) + (u.lane === 2 ? 1.6 : u.lane === 4 ? 0.3 : 0); if (s > ms) { ms = s; moment = u.k; } });
  const cs = us.map(u => content(bare(u.text))), pts = main.filter(u => u.lane === 4), pool = pts.length ? pts : main;
  const core = pool.length ? pool.reduce((x, u) => { const w = us.reduce((s, v) => v === u ? s : s + (vec ? dot(vec[u.k], vec[v.k]) : jac(cs[u.k], cs[v.k])), 0) + (u.k === n - 1 ? 0.2 : 0); return w > x.w ? { w, k: u.k } : x; }, { w: -9, k: pool[pool.length - 1].k }).k : 0;
  const echo = n > 3 && (vec ? dot(vec[0], vec[n - 1]) > 0.33 : jac(cs[0], cs[n - 1]) > 0.25);
  return { links, pull: Math.round(pull * 100) / 100, run, opinion, stake, before, after, change, moment, at: moment == null ? null : (us[moment].a - t0) / span, core, echo };
}
export const storyScore = R => Math.round(Math.min(100, R.has.filter(h => h.length).length * 8 + R.hook * 0.15 + Math.min(1, R.spec / 0.4) * 15 + Math.min(1, R.logic.pull / 0.65) * 15 + (R.logic.stake != null ? 7 : 0) + (R.logic.change ? 8 : 0)));
// Takes saved by the first version get the new story reading from their stored words.
export function upgrade(R) { if (R.logic || !R.us?.length) return R; R.logic = logic(R); R.scores.story = storyScore(R); return R; }

const q = s => '“' + s.replace(/[,.]$/, '') + '”', short = (s, n = 11) => { const w = s.split(' '); return w.length > n ? w.slice(0, n).join(' ') + '…' : s; };
export function storyFixes(R) {
  const f = [], { us, logic: G, tone: T } = R, n = us.length; if (n < 4) return f;
  if (!G.opinion && (G.run || (n >= 6 && G.pull < 0.4))) { const r = G.run || [0, 2]; f.push({ id: 'links', w: 25 + (G.run ? (G.run[1] - G.run[0]) * 1.5 : 0), at: us[r[0]].a, t: 'Swap “and then” for “but” or “so”', why: `${r[1] - r[0] + 1} ideas in a row sit side by side without pushing each other: ${q(short(us[r[0]].text, 7))}, then ${q(short(us[r[0] + 1].text, 7))}. That is a list, so the listener can stop anywhere.`, ev: '', next: 'Between every two lines, say “but” when something goes wrong and “so” when one thing causes the next. If neither fits, cut the line.' }); }
  if (!G.opinion && G.stake == null) f.push({ id: 'stakes', w: 21, at: us[0].a, t: 'Tell me what you could lose', why: 'I never heard what you wanted or what would happen if it failed. Without that, nobody worries about the ending.', ev: '', next: 'Add one line near the start: “I wanted…, and if it failed, I would…”. Put a number on it.' });
  if (!G.opinion && !G.change) f.push({ id: 'change', w: 18, at: us[n - 1].a, t: 'Show who you were before', why: G.after == null ? 'The story never says how you are different now.' : 'You told me what you learned, but not what you believed before it.', ev: '', next: 'Open with the old you and close with the new you: “I used to think… Now I know…”.' });
  if (T && G.moment != null) { const m = T.ideas[G.moment], u = us[G.moment]; if (m && u.n >= 5 && m.pace > T.pace * 1.12) f.push({ id: 'rushed', w: 19, at: u.a, t: 'Slow down at the moment that matters', why: `${q(short(u.text))} is where your story turns, and you said it ${Math.round((m.pace / T.pace - 1) * 100)}% faster than the rest of the talk.`, ev: '', next: 'Stop for a full second before that line. Then say it at half speed, as if you are seeing it again.' }); }
  if (T && T.parts.length >= 3 && T.contrast < 0.7) f.push({ id: 'even', w: 13, at: 0, t: 'Let each part sound different', why: 'Your setup, your struggle and your ending all had the same pitch, volume and speed. The words changed but the feeling did not.', ev: '', next: 'Tell the struggle lower and slower. Lift your voice when things turn.' });
  if (T && T.punch < 1.5 && R.wc > 50) f.push({ id: 'punch', w: 11, at: 0, t: 'Hit one word in every line', why: `Almost no word stood out from the ones around it. When researchers compared keynotes, Steve Jobs hit words hard about four times as often as Mark Zuckerberg.`, ev: '', next: 'Pick the one word that carries each line. Say it a little higher, louder and longer than the rest.' });
  if (T && T.up > 0.4 && n >= 5) f.push({ id: 'up', w: 12, at: 0, t: 'Land your sentences', why: `${Math.round(T.up * 100)}% of your statements ended with your voice going up, so they sound like questions.`, ev: '', next: 'Drop your pitch on the last word, as if you are putting something down on a table.' });
  return f;
}

/* ---------- scripts ---------- */
export const CARDS = [
  { id: 'moment', name: 'The moment', ask: 'What did you suddenly understand?', help: 'Start with the ending. One sentence: the second something changed in your head.', eg: 'People buy the story first, not the product.' },
  { id: 'before', name: 'Before', ask: 'What did you believe before that?', help: 'The opposite of the moment. This is where the story opens.', eg: 'I thought a good product sells itself.' },
  { id: 'want', name: 'Stakes', ask: 'What did you want, and what could you lose?', help: 'Put a number on it. This is what makes people worry for you.', eg: 'I had eight thousand rupees, and if it failed I was going home.' },
  { id: 'trouble', name: 'Trouble', ask: 'What went wrong? Show me one scene.', help: 'One place, one day. Not the whole year.', eg: 'On the first day, not one customer stopped.' },
  { id: 'turn', name: 'The turn', ask: 'What happened just before everything changed?', help: 'Who was there, and what did they say or do?', eg: 'An old man leaned over and said, stop selling juice, tell me why you make it.' },
  { id: 'result', name: 'Result', ask: 'What happened next?', help: 'One line, with a number or a day.', eg: 'By Friday we sold out before lunch.' }
];
export const ORDER = ['before', 'want', 'trouble', 'turn', 'result', 'moment'];
const sents = t => (t.match(/[^.!?]+[.!?]+["”]?|[^.!?]+$/g) || []).map(s => s.trim()).filter(Boolean);
const dotEnd = s => /[.!?]["”]?$/.test(s) ? s : s + '.', capital = s => s ? s[0].toUpperCase() + s.slice(1) : s;
const LOWER = /^(The|A|An|We|My|Our|He|She|It|They|Nobody|People|One|By|On|In|At|Every|There|Then|Not|This|That|After|When|Within|All|Some|Someone|No)\b/;
const join = (pre, s) => pre + ' ' + (LOWER.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
export function cardTip(id, text) {
  const t = text.trim(), w = t ? t.split(/\s+/).length : 0; if (!w) return '';
  if (id === 'moment') return w > 26 ? `${w} words. If it needs that many, you have two stories. Pick one.` : /\b(everything|life|things|success)\b/i.test(t) && w < 9 ? 'A bit general. What exactly did you see differently?' : 'ok';
  if (id === 'before') return w > 35 ? 'Trim this. One belief is enough.' : 'ok';
  if (id === 'want') return !/\d|\b(two|three|four|five|six|seven|eight|nine|ten|hundred|thousand|lakh|crore|all|everything|last|only)\b/i.test(t) ? 'Add a number: money, days, people. Stakes need a size.' : !/\b(if|lose|losing|or else|scared|afraid|risk|only|last)\b/i.test(t) ? 'And if it failed? Say what you would lose.' : 'ok';
  if (id === 'result') return !/\d|\b(two|three|four|five|six|seven|eight|nine|ten|hundred|thousand|lakh|crore|doubled|tripled|sold out|first|monday|tuesday|wednesday|thursday|friday|saturday|sunday|month|week|day)\b/i.test(t) ? 'Give me a number or a day.' : w > 40 ? 'Too much. One result.' : 'ok';
  return !CONCRETE.test(t) ? 'I cannot see it yet. Add a place, a time, or what someone said.' : w > 60 ? `${w} words. Keep only what the ending needs.` : 'ok';
}
export function openers(c) {
  const f = t => t ? dotEnd(capital(sents(t)[0] || '')) : '', o = [];
  if (c.trouble) o.push({ n: 'Worst moment first', s: f(c.trouble) });
  if (c.before) o.push({ n: 'Break the belief', s: f(c.before) + ' I was wrong.' });
  if (c.want) o.push({ n: 'Lead with the stakes', s: f(c.want) });
  return o.filter(x => x.s.length > 4);
}
export function assemble(c, open = 0) {
  const hook = openers(c)[open]?.s || '', used = low(sents(hook)[0] || ''), out = hook ? [hook] : [];
  const PRE = { trouble: ['But', /^(but|then|so|and|one day|on )/i], turn: ['Then', /^(then|but|so|that (night|day|evening|morning)|one day|suddenly|until)/i], result: ['So', /^(so|by |after|within|in |and|that)/i], moment: ['That is when I understood that', /^(that is|that's|i (understood|realis|realiz|learn)|now i|so )/i] };
  for (const id of ORDER) {
    let s = sents(c[id] || '').map(x => dotEnd(capital(x))); if (s.length && low(s[0]) === used) s = s.slice(1); if (!s.length) continue;
    const p = PRE[id]; if (p && out.length && !p[1].test(s[0])) s[0] = join(p[0], s[0]);
    out.push(s.join(' '));
  }
  return out.join('\n\n');
}
// Delivery notes for each line of a script.
export function cues(text) {
  const paras = text.split(/\n+/).map(p => p.trim()).filter(Boolean), L = [];
  paras.forEach((p, pi) => sents(p).forEach((s, si) => { const w = s.split(/\s+/).length, c = [], last = pi === paras.length - 1; if (last && !si && pi) c.push('pause first', 'slow down'); if (!pi && si === sents(p).length - 1 && paras.length > 1) c.push('pause after'); if (/^(but|until|then one|suddenly)\b/i.test(s)) c.push('change your voice'); if (w > 22) c.push(`${w} words, split it`); if (/\band then\b/i.test(s)) c.push('swap “and then” for “so” or “but”'); L.push({ s, c }); }));
  return L;
}
export const keysOf = t => { const w = bare(t).split(/\s+/).map(x => x.replace(/[^\p{L}\p{N}'-]/gu, '')).filter(Boolean), k = content(t); return w.filter(x => /\d/.test(x) || content(x).size).slice(0, 5).join(' ') || [...k].slice(0, 4).join(' '); };
// Did the talk cover the plan? plan: [{name,text}], pv: their meanings, uv: meanings of the spoken ideas.
export function cover(plan, pv, us, uv) {
  const sim = (p, k) => Math.max(dot(pv[p], uv[k]), jac(content(plan[p].text), content(us[k].text)) * 0.9);
  const hit = plan.map((c, p) => { let b = { s: 0, k: null }; us.forEach((u, k) => { const s = sim(p, k); if (s > b.s + (b.k == null ? 0 : 0.04)) b = { s, k }; }); return b.s >= 0.47 ? b.k : null; });
  const extra = us.filter((u, k) => content(u.text).size >= 3 && Math.max(...plan.map((_, p) => sim(p, k))) < 0.33).map(u => u.k);
  const seq = hit.filter(k => k != null); return { plan: plan.map((c, p) => ({ name: c.name, text: c.text, k: hit[p] })), extra, order: seq.every((k, i) => !i || k >= seq[i - 1]) };
}
