import { PROMPTS, DRILLS, PASSAGES, LANE_HELP } from './data.js';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)], main = $('#main');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const LANES = ['Setup', 'Struggle', 'Turn', 'Result', 'Point'], mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`, pl = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const toast = (t, ms = 4200) => { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), ms); };

/* ---------- storage: this device only ---------- */
const store = { get: (k, d) => { try { return JSON.parse(localStorage['fg_' + k]) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage['fg_' + k] = JSON.stringify(v); } catch { } } };
let dbp; const db = () => dbp ??= new Promise((ok, no) => { const r = indexedDB.open('firstgo', 1); r.onupgradeneeded = () => { r.result.createObjectStore('takes', { keyPath: 'id' }); r.result.createObjectStore('audio', { keyPath: 'id' }); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const tx = async (s, m, f) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction(s, m), r = f(t.objectStore(s)); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error); }); };
const allTakes = async () => { try { return (await tx('takes', 'readonly', s => s.getAll())).sort((a, b) => a.id - b.id); } catch { return []; } };
async function saveTake(t, wav) {
  await tx('takes', 'readwrite', s => s.put(t)); await tx('audio', 'readwrite', s => s.put({ id: t.id, wav }));
  const k = (await tx('audio', 'readonly', s => s.getAllKeys())).sort((a, b) => a - b); for (const id of k.slice(0, -40)) await tx('audio', 'readwrite', s => s.delete(id));
}

/* ---------- models ---------- */
const params = new URLSearchParams(location.search); let worker, jobs = {}, jid = 0, ready = false;
const model = () => store.get('model', 'quick');
function boot() {
  worker = new Worker('worker.js', { type: 'module' });
  worker.onmessage = ({ data: d }) => { if (d.type === 'download') { S.dl = d; paintDl(); return; } const j = jobs[d.id]; if (d.type === 'step') return j?.step?.(d); if (d.type === 'ready') { ready = true; S.dl = null; store.set('have_' + model(), 1); paintDl(); } if (d.type === 'fail') { delete jobs[d.id]; return j?.no(d); } delete jobs[d.id]; ready = true; S.dl = null; j?.ok(d); };
  worker.onerror = () => { for (const k in jobs) { jobs[k].no({ why: 'error', msg: 'The speech engine could not load. Check your connection and reopen the app.' }); delete jobs[k]; } paintDl('Could not load the speech engine. Check your connection, then reopen the app.'); };
}
const ask = (m, step, tr) => new Promise((ok, no) => { const id = ++jid; jobs[id] = { ok, no, step }; worker.postMessage({ id, model: model(), ...m }, tr || []); });
function paintDl(err) { const e = $('#dl'); if (!e) return; if (err) { e.textContent = err; return; } e.textContent = S.dl ? S.dl.got >= S.dl.of ? 'Almost ready. You can record already.' : `One-time setup: ${Math.round(S.dl.got / 1e6)} of ${Math.round(S.dl.of / 1e6)} MB. You can record already.` : ready ? 'Ready. Works offline.' : store.get('have_' + model()) ? 'Waking up the speech engine…' : 'Setting up the speech engine (about 100 MB, once)…'; }

/* ---------- state + routes ---------- */
const S = { prompt: store.get('prompt') || PROMPTS[0], drill: null, parent: null, focus: store.get('focus', null), dl: null, R: null };
const nav = v => { document.body.dataset.view = v; $('meta[name=theme-color]').content = v === 'rec' ? '#d9103a' : /talk|busy/.test(v) ? '#ffc629' : matchMedia('(prefers-color-scheme:dark)').matches ? '#15132b' : '#ffffff'; $$('nav a').forEach(a => a.hash === '#' + v ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')); scrollTo(0, 0); };
const go = h => { if (location.hash === h) route(); else location.hash = h; };
async function route() {
  if (rec) return; stopPlay(); const h = location.hash.slice(1) || 'talk';
  if (h.startsWith('take-')) { const t = await tx('takes', 'readonly', s => s.get(+h.slice(5))); return t ? viewTake(t) : go('#progress'); }
  if (h === 'talk') { S.drill = null; } ({ talk: viewTalk, train: viewTrain, progress: viewProgress, settings: viewSettings })[h]?.() ?? viewTalk();
}
addEventListener('hashchange', route);

const micSvg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><rect x="9" y="2.5" width="6" height="11" rx="3" fill="currentColor"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3.5"/></svg>';
const tangle = '<svg class="sm" viewBox="0 0 400 270" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g fill="none" stroke="#14142b" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"><path d="M-8 40C40 0 78 34 52 62S-6 78 14 46 92 24 84 78 20 128 14 96 74 72 78 118 34 190 18 160 60 116 74 150 86 140 120 135"/><path d="M200 135H410"/></g><g fill="#fff" stroke="#14142b" stroke-width="6"><circle cx="338" cy="135" r="10"/><circle cx="380" cy="135" r="10"/></g></svg><svg class="lg" viewBox="0 0 1200 270" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g fill="none" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"><path stroke="#14142b" d="M-20 190C60 60 170 40 176 128S70 236 84 128 250 20 292 128 210 250 208 150 330 30 384 118 330 232 312 160 420 70 470 128 530 136 600 135"/><path stroke="#14142b" d="M600 135H1220"/></g><g fill="#fff" stroke="#14142b" stroke-width="8"><circle cx="790" cy="135" r="15"/><circle cx="910" cy="135" r="15"/><circle cx="1030" cy="135" r="15"/><circle cx="1150" cy="135" r="15"/></g></svg>';

function viewTalk() {
  nav('talk');
  main.innerHTML = `<div class="wrap talk"><div class="ask"><h1 id="ask">${esc(S.prompt)}</h1><div class="row"><button id="shuf">New question</button><button id="own">My own topic</button></div>${S.focus ? `<p class="aim">This take, one job: ${esc(S.focus.t.toLowerCase())}.</p>` : ''}</div>
  <div class="stage">${tangle}<button class="mic" id="go">${micSvg}Tap and talk</button></div>
  <div class="foot"><span id="dl" class="soft"></span><label class="btn file" style="background:none;padding-inline:0;text-decoration:underline;text-underline-offset:4px">Check an old recording<input type="file" id="file" accept="audio/*,video/mp4,video/webm" aria-label="Check an old recording"></label></div></div>`;
  paintDl();
  $('#shuf').onclick = () => { let p; do p = PROMPTS[Math.random() * PROMPTS.length | 0]; while (p === S.prompt); setPrompt(p); };
  $('#own').onclick = () => { const h = $('#ask'); h.contentEditable = 'plaintext-only'; h.textContent = ''; h.focus(); h.setAttribute('role', 'textbox'); h.setAttribute('aria-label', 'Your topic'); const end = () => { h.contentEditable = false; setPrompt(h.textContent.trim().slice(0, 160) || S.prompt); }; h.onblur = end; h.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); h.blur(); } }; };
  $('#go').onclick = () => start(); $('#file').onchange = e => openFile(e.target.files[0]);
}
const setPrompt = p => { S.prompt = p; S.parent = null; store.set('prompt', p); $('#ask').textContent = p; };

/* ---------- recording ---------- */
let rec = null;
async function start() {
  if (rec || document.body.dataset.view === 'busy') return; stopPlay(); rec = { wait: true };
  let stream; try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } }); }
  catch (e) { rec = null; return toast(e.name === 'NotFoundError' ? 'No microphone found on this device.' : 'The microphone is blocked. Tap the icon beside the address bar, allow the microphone, then try again.', 7000); }
  const type = ['audio/webm;codecs=opus', 'audio/mp4', ''].find(t => !t || MediaRecorder.isTypeSupported(t)), mr = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 96000 } : {}), parts = [];
  const ac = new AudioContext(), an = ac.createAnalyser(); an.fftSize = 1024; ac.createMediaStreamSource(stream).connect(an); ac.resume?.();
  mr.ondataavailable = e => e.data.size && parts.push(e.data); mr.start(1000);
  rec = { mr, stream, ac, an, parts, t0: performance.now(), hist: [], quiet: 0 }; try { rec.lock = await navigator.wakeLock?.request('screen'); } catch { }
  const d = S.drill; nav('rec');
  main.innerHTML = `<div class="wrap rec"><div><div class="clock" id="clock" role="timer">0:00</div>${d?.read ? `<p class="passage">${esc(S.passage)}</p>` : `<h2 style="margin-top:10px">${esc(d ? d.ask || d.name : S.prompt)}</h2>`}${d?.stops ? `<ol class="stops">${d.stops.map((s, i) => `<li${i ? '' : ' class="on"'}>${esc(s)}</li>`).join('')}</ol>` : ''}</div><div class="wave"><canvas aria-hidden="true"></canvas></div><div style="display:grid;gap:10px"><p class="hint" id="hint" aria-live="polite">${esc(d ? d.how : S.focus ? S.focus.next : 'Just talk. Say it the way you would tell a friend.')}</p><div class="row"><button class="stop" id="stop">Done</button><button id="cancel">Discard</button></div></div></div>`;
  $('#stop').onclick = () => finish(true); $('#cancel').onclick = () => finish(false); draw();
}
function draw() {
  if (!rec?.an) return; const c = $('canvas', main), b = new Float32Array(1024); rec.an.getFloatTimeDomainData(b); let e = 0; for (const v of b) e += v * v; const db = 10 * Math.log10(e / 1024 + 1e-9), t = (performance.now() - rec.t0) / 1000;
  rec.hist.push(Math.max(0, Math.min(1, (db + 62) / 48))); if (rec.hist.length > 240) rec.hist.shift();
  const r = devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight; if (c.width !== Math.round(w * r)) { c.width = w * r; c.height = h * r; } const g = c.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h);
  g.strokeStyle = '#fff'; g.lineWidth = 9; g.lineCap = g.lineJoin = 'round'; g.beginPath(); const n = rec.hist.length, sx = w * 0.86 / 239; rec.hist.forEach((v, i) => { const x = w * 0.86 - (n - 1 - i) * sx, y = h / 2 + Math.sin((i + t * 60 - n) * 0.42) * v * h * 0.4; i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke();
  g.fillStyle = '#ffc629'; g.beginPath(); g.arc(w * 0.86, h / 2, 13 + rec.hist[n - 1] * 16, 0, 7); g.fill();
  const lim = S.drill?.secs; $('#clock').textContent = lim ? mmss(Math.abs(lim - t) + (t < lim ? 0.99 : 0)) : mmss(t); if (lim && t > lim && !rec.over) { rec.over = 1; $('#hint').textContent = 'Time. Land it now, then tap Done.'; }
  if (S.drill?.stops) { const k = Math.min(4, t / lim * 5 | 0); if (k !== rec.k) { rec.k = k; $$('.stops li').forEach((l, i) => l.classList.toggle('on', i === k)); } }
  if (t > 600) return finish(true); rec.raf = requestAnimationFrame(draw);
}
async function finish(keep) {
  const r = rec; if (!r?.mr) return; cancelAnimationFrame(r.raf); await new Promise(ok => { r.mr.onstop = ok; r.mr.stop(); }); r.stream.getTracks().forEach(t => t.stop()); r.ac.close(); r.lock?.release?.(); rec = null;
  if (!keep) return S.drill ? go('#train') : go('#talk'); await analyse(new Blob(r.parts, { type: r.mr.mimeType }));
}
async function decode(blob) { const b = await new OfflineAudioContext(1, 1, 16000).decodeAudioData(await blob.arrayBuffer()), x = new Float32Array(b.length); for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = 0; i < x.length; i++) x[i] += d[i] / b.numberOfChannels; } return x; }
function wavOf(x) { const v = new DataView(new ArrayBuffer(44 + x.length * 2)), s = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0))); s(0, 'RIFF'); v.setUint32(4, 36 + x.length * 2, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, x.length * 2, true); let p = 0; for (const a of x) p = Math.max(p, Math.abs(a)); const g = p > 0.01 ? Math.min(12, 0.9 / p) : 1; for (let i = 0; i < x.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x[i] * g)) * 32767, true); return new Blob([v], { type: 'audio/wav' }); }
async function openFile(f) { if (!f) return; S.drill = null; S.parent = null; analyse(f, f.name); }

function busy(title) { nav('busy'); main.innerHTML = `<div class="wrap busy"><h1 id="bt">${esc(title)}</h1><div class="bar" role="progressbar" aria-label="Progress"><i></i></div><p id="dl" class="soft" style="font-weight:600"></p></div>`; $('#dl').textContent = ''; return d => { if (!$('#bt')) return; $('#bt').textContent = d.name; $('.bar i').style.width = d.v * 100 + '%'; if (!S.dl) $('#dl').textContent = 'This happens on your device. Nothing is uploaded.'; }; }
async function analyse(blob, name) {
  const step = busy('Hearing your voice'), d = S.drill, back = d ? '#train' : '#talk'; let x;
  try { x = await decode(blob); } catch { toast('I could not open that audio. Try an MP3, M4A or WAV file.', 6000); return go(back); }
  if (x.length > 16000 * 900) { x = x.slice(0, 16000 * 900); toast('Long file: checking the first 15 minutes.'); }
  const wav = wavOf(x), script = d?.read ? S.passage : null;
  try {
    const { R } = await ask({ job: 'take', x, script }, step), id = Date.now();
    const t = { id, prompt: name || (d ? d.name : S.prompt), drill: d?.id || null, parent: S.parent, R }; if (!name && !d) { S.parent = id; } 
    if (d) { const [ok, msg] = script ? readScore(R) : d.test(R); t.pass = ok; t.msg = msg; } else { S.focus = R.fixes[0] ? { id: R.fixes[0].id, t: R.fixes[0].t, next: R.fixes[0].next } : null; store.set('focus', S.focus); }
    try { await saveTake(t, wav); navigator.storage?.persist?.(); } catch { toast('This take could not be saved. Your device may be out of space.'); S.temp = { t, wav }; return viewTake(t, wav); }
    location.hash = '#take-' + id;
  } catch (e) { toast(e.why === 'quiet' ? 'I could not hear enough speech. Move closer to the mic and talk for at least ten seconds.' : 'That did not work: ' + (e.msg || e.message || 'unknown problem'), 8000); go(back); }
}
const readScore = R => { const ok = R.read.filter(w => w.ok).length / R.read.length; return [ok >= 0.93, ok < 0.4 ? 'That did not match the passage. Read the words on screen as written.' : `${Math.round(ok * 100)}% of the words came through clearly.`]; };

/* ---------- playback ---------- */
let au = new Audio(), auEnd = 0, auId = null, auTick;
async function play(t, a, b) {
  if (auId !== t.id) { const r = S.temp?.t === t ? S.temp : await tx('audio', 'readonly', s => s.get(t.id)); if (!r?.wav) return toast('The audio for this take is no longer stored. Only the last 40 are kept.'); if (au.src) URL.revokeObjectURL(au.src); au.src = URL.createObjectURL(r.wav); auId = t.id; }
  au.currentTime = Math.max(0, a - 0.1); auEnd = b; try { await au.play(); } catch { return; } clearInterval(auTick); auTick = setInterval(() => { const now = au.currentTime; $$('.words span[data-a]').forEach(s => s.classList.toggle('now', now >= +s.dataset.a - 0.05 && now < +s.dataset.b)); if (now >= auEnd || au.ended || au.paused) stopPlay(); }, 60);
}
function stopPlay() { clearInterval(auTick); au.pause(); $$('.now').forEach(s => s.classList.remove('now')); }
const sayWord = w => { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(w); const v = speechSynthesis.getVoices(); u.voice = v.find(x => /en[-_]IN/i.test(x.lang)) || v.find(x => /^en/i.test(x.lang)) || null; u.lang = u.voice?.lang || 'en-IN'; u.rate = 0.8; speechSynthesis.speak(u); };

/* ---------- thought map ---------- */
const STOPW = /^(the|and|but|that|this|with|have|from|they|them|then|when|what|were|was|had|has|for|not|you|your|our|his|her|its|are|did|does|just|like|about|there|their|would|could|because|who|how|why|will|been|into|than|some|very|really|thing|basically|actually|want|said|told|one|out|all|get|got|only|also|over|by|my|we|he|she|it|is|in|on|of|to|a|an|i|so|as|at|or|if|me|us|day|know|talk|mean)$/i;
const label = u => { const w = u.text.split(/\s+/).map(x => x.replace(/[^\p{L}\p{N}'-]/gu, '')).filter(x => x.length > 2 && !STOPW.test(x)); return w.map((x, i) => [x, x.length + (/^[A-Z0-9]/.test(x) && i ? 3 : 0), i]).sort((a, b) => b[1] - a[1]).slice(0, 2).sort((a, b) => a[2] - b[2]).map(x => x[0]).join(' ') || u.text.slice(0, 14); };
function mapSvg(R, wide) {
  const us = R.us, n = us.length, X0 = 92, st = Math.max(104, Math.min(170, (wide - X0 - 50) / Math.max(1, n))), W = Math.max(wide, X0 + st * n + 10), H0 = 62, LH = 60, H = H0 + LH * 5 + (us.some(u => u.side) ? 52 : -4), x = k => X0 + st * (k + 0.5), y = u => u.side ? H0 + LH * 4.95 : H0 + LH * u.lane; let o = '', path = '', top = '';
  LANES.forEach((l, i) => o += `<line x1="0" x2="${W}" y1="${H0 + LH * i}" y2="${H0 + LH * i}" stroke="var(--line)" stroke-width="2"/>`);
  for (let k = 0; k + 1 < n; k++) { const a = us[k], b = us[k + 1], x1 = x(k), x2 = x(k + 1), y1 = y(a), y2 = y(b), d = Math.min(Math.abs(y2 - y1), st * 0.62) / 2, m = (x1 + x2) / 2, off = a.side || b.side, red = b.again != null; path += `<path d="M${x1} ${y1}H${m - d}L${m + d} ${y2}H${x2}" fill="none" stroke="${red ? 'var(--red)' : off ? 'var(--soft)' : 'var(--blue)'}" stroke-width="${off ? 6 : 11}" stroke-linejoin="round" stroke-linecap="round" ${off ? 'stroke-dasharray="2 12"' : ''}/>`; }
  us.forEach((u, k) => { if (u.again == null) return; const a = x(k), b = x(u.again), h = Math.min(54, 26 + (k - u.again) * 6), yy = y(u); top += `<path d="M${a} ${yy - 15}C${a} ${yy - h - 14} ${b} ${yy - h - 14} ${b} ${yy - 19}" fill="none" stroke="var(--red)" stroke-width="4" stroke-linecap="round"/><path d="M${b - 7} ${yy - 27}L${b} ${yy - 17}L${b + 7} ${yy - 27}" fill="none" stroke="var(--red)" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`; });
  R.stuck.forEach(p => { let k = us.findIndex(u => p.i <= u.i1); if (k < 0) k = n - 1; const u = us[k], f = Math.min(0.42, (p.i - u.i0 + 1) / u.n * 0.42), mid = p.i === u.i1, xx = mid ? x(k) + st / 2 : x(k) - st * 0.42 + f * st * 0.6, yy = mid && us[k + 1] ? (y(u) + y(us[k + 1])) / 2 : y(u); top += `<g><rect x="${xx - 21}" y="${yy - 13}" width="42" height="26" rx="13" fill="var(--heat)"/><text x="${xx}" y="${yy + 5.5}" text-anchor="middle" style="fill:var(--bg);font-weight:800">${p.d.toFixed(1)}s</text></g>`; });
  us.forEach((u, k) => { const c = u.again != null ? 'var(--red)' : u.side ? 'var(--soft)' : 'var(--blue)', L = label(u).split(' '); top += `<g class="stn" tabindex="0" role="button" data-k="${k}" aria-label="${esc((u.again != null ? 'Repeat. ' : u.side ? 'Side road. ' : LANES[u.lane] + '. ') + u.text)}"><rect x="${x(k) - st / 2}" y="${y(u) - 26}" width="${st}" height="68" fill="transparent"/><circle cx="${x(k)}" cy="${y(u)}" r="11" fill="var(--bg)" stroke="${c}" stroke-width="6"/>${L.map((t, i) => `<text x="${x(k)}" y="${y(u) + 28 + i * 15}" text-anchor="middle" stroke="var(--card)" stroke-width="5" paint-order="stroke">${esc(t.length > 13 ? t.slice(0, 12) + '…' : t)}</text>`).join('')}</g>`; });
  LANES.forEach((l, i) => o += `<text class="lane" x="14" y="${H0 + LH * i - 7}">${l}</text>`);
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="group" aria-label="Map of your thoughts, left to right">${o}${path}${top}</svg>`;
}

/* ---------- result ---------- */
const verdict = R => { const l = R.loops.filter(x => !x.callback).length, s = R.stuck.length, d = R.side.length, p = []; if (l) p.push(`looped back ${l === 1 ? 'once' : l === 2 ? 'twice' : l + ' times'}`); if (s) p.push(`got stuck ${s === 1 ? 'once' : s === 2 ? 'twice' : s + ' times'}`); if (d) p.push(`took ${pl(d, 'side road')}`); return p.length ? 'You ' + (p.length > 1 ? p.slice(0, -1).join(', ') + ' and ' + p.at(-1) : p[0]) + '.' : 'Straight through. No loops, no dead ends.'; };
const HANG = /^(i|a|an|the|my|our|your|to|of|and|but|so|because|with|for|from|had|was|were|we|he|she|they|if|then|when)\.$/i;
const tight = R => { let o = '', cap = true, join = false; R.words.forEach(w => { if (w.cut === 'filler') o = o.replace(/, $/, ' '); if (w.cut) { if (/[.?!]$/.test(w.t) && o && !/[.?!]\s*$/.test(o)) { o = o.replace(/[, ]+$/, '') + '. '; cap = true; } return; } let t = w.t.replace(/(\.\.\.|…)$/, ''); if (!t) return; if (join && !/^(I\b|I')/.test(t)) t = t[0].toLowerCase() + t.slice(1); join = HANG.test(t); if (join) t = t.slice(0, -1); if (cap) t = t[0].toUpperCase() + t.slice(1); o += t + ' '; cap = /[.?!]$/.test(t); }); return o.replace(/\s+([.,?!])/g, '$1').replace(/,\s*\./g, '.').trim(); };
const VR = [
  { k: 'wpm', n: 'Pace', lo: 80, hi: 240, b: [130, 170], u: v => Math.round(v) + ' words a minute', s: (v, V) => v > 170 ? 'Quick. Slow the key line down.' : v < 130 ? 'Slow. Lift the setup.' : 'Easy to follow.' },
  { k: 'melody', n: 'Pitch movement', lo: 0.5, hi: 6.5, b: [2.6, 6], u: v => v.toFixed(1) + ' semitones', s: v => v < 2.6 ? 'Flat. Lift the surprising word.' : 'Alive, not monotone.' },
  { k: 'level', n: 'Loud and soft', lo: 0, hi: 7, b: [1.6, 6], u: v => v.toFixed(1) + ' dB', s: v => v < 1.6 ? 'All one volume. Drop to a near-whisper once.' : 'Good contrast.' },
  { k: 'ends', n: 'Holding the last word', lo: -16, hi: 2, b: [-5, 2], u: v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1) + ' dB', s: v => v < -5 ? 'Your line endings fade away.' : 'Lines land fully.' },
  { k: 'smooth', n: 'Smoothness of voice', lo: 0, hi: 16, b: [6.5, 16], u: v => v.toFixed(1) + ' dB', s: v => v < 4.5 ? 'Rough or pressed. Go lower and softer.' : v < 6.5 ? 'A little rough. Hum first.' : 'Clean and warm.' }
];
function voiceRows(R) {
  const ref = store.get('ref'), at = (r, v) => Math.max(1, Math.min(99, (v - r.lo) / (r.hi - r.lo) * 100));
  return VR.map(r => { const v = R.V[r.k]; return `<div class="vr"><b>${r.n}</b><div class="track"><div class="band" style="left:${at(r, r.b[0])}%;right:${100 - at(r, r.b[1])}%"></div>${ref ? `<div class="ref" style="left:${at(r, ref[r.k])}%"></div>` : ''}<div class="you" style="left:${at(r, v)}%"></div></div><div>${r.u(v)}<br><span class="soft">${r.s(v, R.V)}${ref ? ` ${esc(ref.name)}: ${r.u(ref[r.k]).split(' ')[0]}.` : ''}</span></div></div>`; }).join('');
}
async function viewTake(t) {
  nav('take'); const R = t.R, f = R.fixes[0], d = DRILLS.find(x => x.id === t.drill), takes = await allTakes(), prev = t.parent ? takes.find(x => x.id === t.parent) : null, sc = [['flow', 'Flow'], ['story', 'Story'], ['voice', 'Voice']], fd = f && DRILLS.find(x => x.fix.includes(f.id));
  const say1 = d ? `<div><h1>${t.pass ? 'Done. ' : 'Not yet. '}${esc(t.msg)}</h1><p class="why" style="margin-top:12px">${esc(d.name)}. ${mmss(R.dur)}, ${R.wc} words.</p></div><div class="next"><h2>${t.pass ? 'Do it once more to lock it in' : 'Go again now, while it is fresh'}</h2><p>${esc(d.how)}</p><div class="row"><button class="main" id="again">Go again</button><button id="hear">Hear this take</button></div></div>`
    : `<div><h1>${esc(verdict(R))}</h1><p class="why" style="margin-top:12px">${mmss(R.dur)}, ${R.wc} words. ${R.kept < R.wc * 0.97 ? `Without the repeats, side roads and fillers it is ${R.kept} words.` : 'Almost every word earned its place.'}</p><div class="scores">${sc.map(([k, n]) => `<div><b>${R.scores[k]}${prev ? `<em>${delta(R.scores[k] - prev.R.scores[k])}</em>` : ''}</b><small>${n}</small></div>`).join('')}</div></div>
    <div class="next">${f ? `<h2>${esc(f.t)}</h2><p>${esc(f.why)}</p><p><b>Next take:</b> ${esc(f.next)}</p>` : '<h2>Nothing big to fix</h2><p>Tell the same story in half the time, or pick a harder question.</p>'}<div class="row"><button class="main" id="again">Go again, same story</button>${f && f.at ? '<button id="hear">Hear the moment</button>' : ''}${fd ? `<button class="plain" id="practise">Practise this</button>` : ''}</div></div>`;
  const read = R.read ? readHtml(R) : '';
  main.innerHTML = `<section class="head"><div class="wrap grid">${say1}</div></section>${read}
  ${prev ? `<section class="wrap"><h2>Compared with your last take</h2>${compare(prev.R, R)}</section>` : ''}
  ${R.read ? '' : `<section><div class="wrap"><h2>How your thoughts travelled</h2><p class="soft">Left to right is time. A clear story moves down through the five lines. Tap a stop to hear it.</p></div><div class="mapbox" id="map" tabindex="0" aria-label="Thought map, scrolls sideways"></div><div class="wrap"><div class="key"><span style="color:var(--blue)"><i></i>Moving forward</span><span style="color:var(--red)"><i></i>Same idea again</span><span style="color:var(--soft)"><i style="border-top-style:dotted"></i>Side road</span><span style="color:var(--heat)"><i style="border-top-width:14px;border-radius:9px"></i>Stuck mid-sentence</span></div><div class="said" id="said"></div></div></section>
  <section class="wrap"><div class="top"><h2>Your words</h2><div class="seg"><button data-w="all" aria-pressed="true">What you said</button><button data-w="cut" aria-pressed="false">Tight version</button></div></div><div class="words" id="words"></div><div class="row" style="margin-top:14px"><button id="playall">Play the take</button><button id="copy">Copy the tight version</button></div></section>
  <section class="wrap"><h2>The five parts of the story</h2><ol class="spine">${LANES.map((l, i) => { const k = R.has[i][0]; return `<li class="${k == null ? 'no' : ''}"><b>${l}</b><p>${k == null ? 'Missing. ' + esc(LANE_HELP[i]) : esc(R.us[k].text)}</p></li>`; }).join('')}</ol></section>`}
  <section class="wrap"><h2>Your voice</h2><p class="soft" style="margin-bottom:14px;max-width:62ch">Yellow is a good starting target, the dot is you${store.get('ref') ? ', red line is ' + esc(store.get('ref').name) : '. Add a clip of a speaker you admire in Settings to aim at their numbers'}.</p>${voiceRows(R)}${R.V.rush.length ? `<p style="margin-top:12px">You rushed ${pl(R.V.rush.length, 'line')}. <button class="plain" id="rush">Hear the fastest one</button></p>` : ''}</section>
  ${!d && R.fixes.length > 1 ? `<section class="wrap"><h2>Later, not now</h2><p class="soft" style="margin-bottom:12px">Fix one thing per take. These can wait.</p>${R.fixes.slice(1, 6).map(x => `<details><summary>${esc(x.t)}</summary><p>${esc(x.why)}</p><p><b>Try:</b> ${esc(x.next)}</p></details>`).join('')}</section>` : ''}`;
  const on = (s, fn) => { const e = $(s); if (e) e.onclick = fn; };
  on('#again', () => { if (d) S.drill = d, S.passage = t.R.read ? t.R.read.map(w => w.t).join(' ') : S.passage; else { S.drill = null; S.prompt = t.prompt; S.parent = t.id; S.focus = f ? { id: f.id, t: f.t, next: f.next } : null; } start(); });
  on('#hear', () => d ? play(t, 0, R.dur) : play(t, Math.max(0, f.at - 0.3), f.at + 8)); on('#practise', () => { S.drill = fd; if (fd.read) S.passage = PASSAGES[0]; start(); });
  on('#playall', e => au.paused ? play(t, 0, R.dur) : stopPlay()); on('#copy', async () => { try { await navigator.clipboard.writeText(tight(R)); toast('Tight version copied.'); } catch { toast('Copy was blocked by the browser.'); } });
  on('#rush', () => { const r = [...R.V.rush].sort((a, b) => b.wpm - a.wpm)[0]; play(t, r.a, r.b); });
  $$('.heard button').forEach(b => b.onclick = () => sayWord(b.dataset.w));
  if (R.read) return;
  const box = $('#map'); let last = 0; const drawMap = () => { const w = box.clientWidth; if (Math.abs(w - last) < 2) return; last = w; box.innerHTML = mapSvg(R, w); }; drawMap(); const ro = new ResizeObserver(drawMap); ro.observe(box);
  const pick = (k, sound) => { const u = R.us[k], b = $('#said'); b.innerHTML = `<b>${u.again != null ? 'Same idea again' : u.side ? 'Side road' : LANES[u.lane]}, at ${mmss(u.a)}</b><p>${esc(u.text)}</p>${u.again != null ? `<p class="bad" style="font-weight:600">You had already said: “${esc(R.us[u.again].text)}”</p>` : ''}`; if (sound) play(t, u.a, u.b + 0.2); };
  box.onclick = e => { const s = e.target.closest('.stn'); if (s) pick(+s.dataset.k, 1); }; box.onkeydown = e => { const s = e.target.closest('.stn'); if (s && /Enter| /.test(e.key)) { e.preventDefault(); e.stopPropagation(); pick(+s.dataset.k, 1); } };
  const lp = R.us.find(u => u.again != null) || R.us.find(u => u.side) || R.us[0]; pick(lp.k, 0);
  const paint = m => { const w = $('#words'); if (m === 'cut') { w.textContent = tight(R); return; } const st = new Map(R.stuck.map(p => [p.i, p.d])); w.innerHTML = R.words.map((x, i) => `<span class="${x.cut || ''}" data-a="${+x.a}" data-b="${+x.b}">${esc(x.t)}</span>${st.has(i) ? ` <mark>${st.get(i).toFixed(1)}s stuck</mark>` : ''}`).join(' '); };
  paint('all'); $('#words').onclick = e => { const s = e.target.closest('span[data-a]'); if (s) play(t, +s.dataset.a, +s.dataset.a + 5); }; $$('.seg button').forEach(b => b.onclick = () => { $$('.seg button').forEach(c => c.setAttribute('aria-pressed', c === b)); paint(b.dataset.w); });
}
const delta = n => n ? (n > 0 ? '+' : '−') + Math.abs(n) : '';
function compare(a, b) {
  const L = r => r.loops.filter(l => !l.callback).length, rows = [['Repeated ideas', L(a), L(b), 1], ['Stuck mid-sentence', a.stuck.length, b.stuck.length, 1], ['Fillers', a.fl.length, b.fl.length, 1], ['Words', a.wc, b.wc, 1], ['Story parts found', a.has.filter(h => h.length).length, b.has.filter(h => h.length).length, -1], ['Flow', a.scores.flow, b.scores.flow, -1]];
  return `<table><thead><tr><th></th><th>Before</th><th>Now</th></tr></thead><tbody>${rows.map(([n, x, y, s]) => `<tr><td>${n}</td><td>${x}</td><td class="${n === 'Words' || x === y ? '' : (x - y) * s > 0 ? 'up' : 'down'}">${y}</td></tr>`).join('')}</tbody></table>`;
}
function readHtml(R) {
  const seen = new Set(), bad = R.read.filter(w => !w.ok && w.t.replace(/[^a-z]/gi, '').length > 2 && !seen.has(w.t.toLowerCase()) && seen.add(w.t.toLowerCase()));
  return `<section class="wrap"><h2>What a listener would hear</h2><p class="words">${R.read.map(w => w.ok ? esc(w.t) : `<span class="bad">${esc(w.t)}</span>`).join(' ')}</p>${bad.length ? `<h3 style="margin-top:20px">Tap a word to hear it, then say it three times</h3><div class="heard">${bad.slice(0, 12).map(w => { const c = w.t.replace(/[^\p{L}'-]/gu, ''); return `<button data-w="${esc(c)}"><b>${esc(c)}</b><small>${w.heard ? 'sounded like “' + esc(w.heard.replace(/[.,]$/, '')) + '”' : 'not heard'}</small></button>`; }).join('')}</div>` : ''}<p class="soft" style="margin-top:16px;max-width:62ch">Your accent is not the problem to fix. Being understood is. The app mishears sometimes too, so only work on a word that fails twice.</p></section>`;
}

/* ---------- train ---------- */
async function viewTrain() {
  nav('train'); const takes = (await allTakes()).filter(t => t.drill), pick = S.focus && DRILLS.find(d => d.fix.includes(S.focus.id));
  const list = pick ? [pick, ...DRILLS.filter(d => d !== pick)] : DRILLS;
  main.innerHTML = `<section class="wrap"><h1>Train one habit at a time</h1><p class="soft" style="margin-top:10px;max-width:60ch">${pick ? 'The yellow one matches what your last take needs most.' : 'Record a take first and I will point you to the right one. Or start anywhere.'}</p><div class="drills">${list.map(d => { const m = takes.filter(t => t.drill === d.id), w = m.filter(t => t.pass).length; return `<article class="drill${d === pick ? ' yes' : ''}"><h2>${esc(d.name)}</h2><p class="soft">For: ${esc(d.for.toLowerCase())}. ${d.secs} seconds.</p><p>${esc(d.how)}</p><button class="main" data-d="${d.id}">Start</button>${m.length ? `<small class="soft" style="font-size:15px">Passed ${w} of ${m.length}</small>` : ''}</article>`; }).join('')}</div></section>`;
  $$('[data-d]').forEach(b => b.onclick = () => { S.drill = DRILLS.find(d => d.id === b.dataset.d); if (S.drill.read) S.passage = PASSAGES[takes.filter(t => t.drill === 'read').length % PASSAGES.length]; start(); });
}

/* ---------- progress ---------- */
async function viewProgress() {
  nav('progress'); const all = await allTakes(), T = all.filter(t => !t.drill);
  if (!all.length) { main.innerHTML = `<section class="wrap" style="display:grid;gap:16px;justify-items:start"><h1>Your first take goes here</h1><p>Talk for a minute. Then talk again tomorrow and watch the line move.</p><a class="btn main" href="#talk">Record a take</a></section>`; return; }
  const L = r => r.loops.filter(l => !l.callback).length / Math.max(r.dur / 60, 0.5), avg = (a, f) => a.reduce((s, t) => s + f(t.R), 0) / a.length, k = Math.min(3, T.length >> 1), head = T.length >= 4 ? (() => { const a = avg(T.slice(0, k), L), b = avg(T.slice(-k), L); return b < a - 0.15 ? `You now repeat ideas ${b.toFixed(1)} times a minute, down from ${a.toFixed(1)}.` : b > a + 0.15 ? `Repeats are up: ${b.toFixed(1)} a minute, from ${a.toFixed(1)}.` : `Repeats are steady at ${b.toFixed(1)} a minute.`; })() : `${pl(all.length, 'take')} so far.`;
  main.innerHTML = `<section class="wrap"><h1>${head}</h1>${T.length > 1 ? '<svg class="chart" id="chart" role="img" aria-label="Flow, story and voice scores by take"></svg>' : ''}<ul class="takes">${[...all].reverse().map(t => `<li><button class="open" data-o="${t.id}"><b>${esc(t.prompt)}</b><small>${new Date(t.id).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}, ${mmss(t.R.dur)}. ${t.drill ? (t.pass ? 'Passed' : 'Not yet') : esc(verdict(t.R))}</small></button><b>${t.drill ? '' : t.R.scores.flow}</b><button class="plain" data-x="${t.id}" aria-label="Delete ${esc(t.prompt)}">Delete</button></li>`).join('')}</ul></section>`;
  $$('[data-o]').forEach(b => b.onclick = () => go('#take-' + b.dataset.o));
  $$('[data-x]').forEach(b => b.onclick = async () => { if (b.dataset.sure) { await tx('takes', 'readwrite', s => s.delete(+b.dataset.x)); await tx('audio', 'readwrite', s => s.delete(+b.dataset.x)); return viewProgress(); } b.dataset.sure = 1; b.textContent = 'Sure?'; setTimeout(() => { b.textContent = 'Delete'; delete b.dataset.sure; }, 3000); });
  const c = $('#chart'); if (!c) return; const dr = () => { const w = c.clientWidth, h = 240, A = T.slice(-30), x = i => 34 + i * (w - 110) / (A.length - 1), y = v => 14 + (100 - v) * (h - 40) / 100, ser = [['flow', 'Flow', 'var(--blue)'], ['story', 'Story', 'var(--red)'], ['voice', 'Voice', 'var(--soft)']]; const ly = ser.map(s => ({ s, v: y(A.at(-1).R.scores[s[0]]) })).sort((a, b) => a.v - b.v); for (let i = 1; i < 3; i++) if (ly[i].v - ly[i - 1].v < 17) ly[i].v = ly[i - 1].v + 17;
    c.innerHTML = [0, 50, 100].map(v => `<line x1="34" x2="${w - 70}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="0" y="${y(v) + 5}" style="fill:var(--soft)">${v}</text>`).join('') + ser.map(([k, n, col]) => `<polyline fill="none" stroke="${col}" stroke-width="${k === 'flow' ? 6 : 3}" stroke-linejoin="round" stroke-linecap="round" points="${A.map((t, i) => x(i) + ',' + y(t.R.scores[k])).join(' ')}"/>`).join('') + ly.map(l => `<text x="${w - 62}" y="${l.v + 5}" style="fill:${l.s[2]};font-weight:800">${l.s[1]} ${A.at(-1).R.scores[l.s[0]]}</text>`).join(''); }; dr(); const ro = new ResizeObserver(dr); ro.observe(c);
}

/* ---------- settings ---------- */
let installEvt; addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; $('#inst')?.removeAttribute('hidden'); });
async function viewSettings() {
  nav('settings'); const ref = store.get('ref');
  main.innerHTML = `<section class="wrap"><h1>Settings</h1><div style="margin-top:18px">
  <div class="set" id="inst"${installEvt ? '' : ' hidden'}><div><h3>Install First Go</h3><p>Adds it as an app with its own icon.</p></div><button class="main" id="install">Install</button></div>
  <div class="set"><div><label for="auto"><h3>Start listening when I open the app</h3></label><p>One tap on the icon and you are recording. On a laptop, the space bar also starts and stops.</p></div><input type="checkbox" id="auto"${store.get('auto') ? ' checked' : ''}></div>
  <div class="set"><div><label for="model"><h3>Listening accuracy</h3></label><p>Sharp understands accents and fast speech better, but it is a 250 MB download and slower. Best on the laptop.</p></div><select id="model"><option value="quick">Quick</option><option value="sharp"${model() === 'sharp' ? ' selected' : ''}>Sharp</option></select></div>
  <div class="set"><div><h3>Speaker to aim at</h3><p>${ref ? `Now aiming at ${esc(ref.name)}: ${Math.round(ref.wpm)} words a minute, ${ref.melody.toFixed(1)} semitones of pitch movement, ${ref.beats.toFixed(0)} pauses a minute.` : 'Add a one or two minute clip where only that person is talking. I measure their pace, pitch and pauses, and show them beside yours.'}</p></div><div class="row"><label class="btn file">${ref ? 'Change clip' : 'Add a clip'}<input type="file" id="ref" accept="audio/*,video/mp4,video/webm" aria-label="Add a clip"></label>${ref ? '<button class="plain" id="noref">Remove</button>' : ''}</div></div>
  <div class="set"><div><h3>Move my takes to another device</h3><p>Your phone and laptop keep separate histories. Save a file here and open it there. Audio is not included.</p></div><div class="row"><button id="exp">Save file</button><label class="btn file">Open file<input type="file" id="imp" accept=".json,application/json" aria-label="Open file"></label></div></div>
  <div class="set"><div><h3>Privacy and cost</h3><p>Free. Speech recognition (OpenAI Whisper) and meaning matching (MiniLM) are open models that run on this device. After the first download it works offline, and no recording is ever uploaded.</p></div></div></div></section>`;
  $('#auto').onchange = e => store.set('auto', e.target.checked); $('#model').onchange = e => { store.set('model', e.target.value); ready = false; toast('Downloading in the background.'); ask({ job: 'warm' }).then(() => toast('Ready.')).catch(() => toast('The download failed. Check your connection.')); };
  $('#install').onclick = async () => { installEvt?.prompt(); installEvt = null; $('#inst').hidden = true; };
  $('#noref')?.addEventListener('click', () => { store.set('ref', null); viewSettings(); });
  $('#ref').onchange = async e => { const f = e.target.files[0]; if (!f) return; const step = busy('Studying that speaker'); try { let x = await decode(f); if (x.length > 16000 * 180) x = x.slice(0, 16000 * 180); const { ref } = await ask({ job: 'ref', x }, step); store.set('ref', { ...ref, name: f.name.replace(/\.[^.]+$/, '').slice(0, 28) }); toast('Saved. Your next results will show their line in red.'); } catch (er) { toast(er.why === 'quiet' ? 'I could not hear enough speech in that clip.' : 'I could not open that clip. Try an MP3 or M4A.'); } viewSettings(); };
  $('#exp').onclick = async () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ firstgo: 1, takes: await allTakes(), ref: store.get('ref') })], { type: 'application/json' })); a.download = 'first-go-takes.json'; a.click(); };
  $('#imp').onchange = async e => { try { const j = JSON.parse(await e.target.files[0].text()); if (!j.firstgo) throw 0; let n = 0; for (const t of j.takes) if (Number.isFinite(t.id) && t.R?.scores) { await tx('takes', 'readwrite', s => s.put(t)); n++; } if (j.ref && !store.get('ref')) store.set('ref', j.ref); toast(`Added ${pl(n, 'take')}.`); } catch { toast('That is not a First Go file.'); } };
}

/* ---------- go ---------- */
addEventListener('keydown', e => { if (e.code !== 'Space' || e.target.closest('button,a,input,select,summary,[contenteditable],.stn,.mapbox')) return; e.preventDefault(); rec?.mr ? finish(true) : document.body.dataset.view === 'talk' && start(); });
addEventListener('visibilitychange', async () => { if (document.hidden) stopPlay(); else if (rec?.mr) try { rec.lock = await navigator.wakeLock?.request('screen'); } catch { } });
(async () => {
  const live = async () => { route(); boot(); ask({ job: 'warm' }).catch(e => paintDl('The speech engine did not download. Check your connection and reopen the app.')); const h = location.hash; if ((params.has('go') || store.get('auto')) && (!h || h === '#talk')) { try { if ((await navigator.permissions.query({ name: 'microphone' })).state === 'granted') start(); } catch { } } };
  if ('serviceWorker' in navigator && isSecureContext) try {
    await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }); await navigator.serviceWorker.ready;
    if (!self.crossOriginIsolated && !sessionStorage.fgr) { sessionStorage.fgr = 1; if (!navigator.serviceWorker.controller) await Promise.race([new Promise(r => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true })), new Promise(r => setTimeout(r, 1500))]); return location.reload(); }
  } catch { }
  live();
})();
