// First Go: the script builder. Speak six rough answers, get a mind map and a script, then practise it.
import { CARDS, ORDER, cardTip, openers, assemble, cues, keysOf } from './story.js';
import { mindSvg } from './maps.js';
export function makeScript(X) {
  const { $, $$, esc, store, ask, decode, nav, go, toast, start, S, main, micSvg, pl } = X;
  const all = () => store.get('scripts', []), save = s => { const a = all().filter(x => x.id !== s.id); a.unshift({ ...s, at: Date.now() }); store.set('scripts', a.slice(0, 60)); };
  const titleOf = s => s.title || (s.cards.moment || s.cards.trouble || s.cards.want || '').split(/\s+/).slice(0, 8).join(' ') || 'Untitled story', full = s => CARDS.filter(c => s.cards[c.id]?.trim()).length;
  const words = t => t.trim() ? t.trim().split(/\s+/).length : 0, time = n => n < 8 ? '' : `${Math.round(n / 150 * 60 / 5) * 5} seconds at an easy pace`;

  // hold a short recording for one card
  let mic = null;
  async function dictate(btn, put) {
    if (mic) { if (mic.btn === btn) mic.mr.stop(); return; }
    let stream; try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true, channelCount: 1 } }); } catch { return toast('The microphone is blocked. Allow it in the browser, or type instead.', 6000); }
    const mr = new MediaRecorder(stream), parts = [], old = btn.innerHTML; mic = { btn, mr }; btn.classList.add('live'); btn.textContent = 'Stop';
    const limit = setTimeout(() => mr.state === 'recording' && mr.stop(), 90000); mr.ondataavailable = e => e.data.size && parts.push(e.data);
    mr.onstop = async () => { clearTimeout(limit); stream.getTracks().forEach(t => t.stop()); btn.classList.remove('live'); btn.textContent = 'Writing…'; btn.disabled = true; try { const { text } = await ask({ job: 'words', x: await decode(new Blob(parts, { type: mr.mimeType })) }); put(text); } catch (e) { toast(e.why === 'quiet' ? 'I did not catch that. Try again, a little closer.' : 'That did not work. You can type it instead.'); } btn.innerHTML = old; btn.disabled = false; mic = null; };
    mr.start(500);
  }

  function list() {
    nav('script'); const a = all();
    main.innerHTML = `<section class="wrap"><h1>Build the story before you tell it</h1><p class="soft lead">Answer six questions out loud. I turn them into a mind map and a script, then you practise it.</p><div class="row" style="margin-top:20px"><button class="main" id="new">Start a new script</button>${S.last ? '<button id="from">Rebuild my last take</button>' : ''}</div>${a.length ? `<ul class="takes" style="margin-top:28px">${a.map(s => `<li><button class="open" data-o="${s.id}"><b>${esc(titleOf(s))}</b><small>${full(s)} of 6 answered${s.runs ? `. Practised ${pl(s.runs, 'time')}` : ''}</small></button><span></span><button class="plain" data-x="${s.id}" aria-label="Delete ${esc(titleOf(s))}">Delete</button></li>`).join('')}</ul>` : ''}</section>`;
    $('#new').onclick = () => { const s = { id: Date.now(), cards: {}, open: 0 }; save(s); go('#script-' + s.id); };
    $('#from')?.addEventListener('click', () => { const s = fromTake(S.last); save(s); go('#script-' + s.id); });
    $$('[data-o]').forEach(b => b.onclick = () => go('#script-' + b.dataset.o));
    $$('[data-x]').forEach(b => b.onclick = () => { if (b.dataset.sure) { store.set('scripts', all().filter(x => x.id !== +b.dataset.x)); return list(); } b.dataset.sure = 1; b.textContent = 'Sure?'; setTimeout(() => { b.textContent = 'Delete'; delete b.dataset.sure; }, 3000); });
  }
  // the best line for each card, lifted from what was actually said
  function fromTake(t) {
    const { us, logic: G, has } = t.R, tx = k => k == null ? '' : us[k].text.replace(/^(so|and|but|then|okay|um|uh|basically)[, ]+/i, '').replace(/^./, c => c.toUpperCase()), used = new Set(), c = {};
    const put = (id, k) => { if (k != null && !used.has(k)) { used.add(k); c[id] = tx(k); } };
    put('moment', has[4].at(-1) ?? G.after); put('want', G.stake); put('turn', has[2][0]); put('trouble', has[1].find(k => !used.has(k))); put('result', has[3][0]); put('before', G.before !== G.stake ? G.before : has[0].find(k => !used.has(k)));
    return { id: Date.now(), title: t.prompt, cards: c, open: 0, from: t.id };
  }

  function edit(id) {
    const s = all().find(x => x.id === id); if (!s) return go('#script'); nav('script');
    main.innerHTML = `<section class="wrap"><a class="plainlink" href="#script">All scripts</a><h1 style="margin-top:6px">${esc(titleOf(s))}</h1><p class="soft lead">Start with the ending. Tap the mic and answer the way you would tell a friend.</p>
    <div class="cards">${CARDS.map((c, i) => `<article class="card" id="c-${c.id}"><div><h3>${i + 1}. ${esc(c.ask)}</h3><p class="soft">${esc(c.help)}</p></div><textarea id="t-${c.id}" rows="2" aria-label="${esc(c.ask)}" placeholder="${esc(c.eg)}">${esc(s.cards[c.id] || '')}</textarea><div class="row"><button class="talk1" data-m="${c.id}">${micSvg}Answer out loud</button><span class="tip" id="p-${c.id}" aria-live="polite"></span></div></article>`).join('')}</div></section>
    <section><div class="wrap"><h2>Your story as a mind map</h2></div><div class="mapbox" id="mind" style="margin-top:12px"></div></section>
    <section class="wrap" id="out"></section>`;
    const text = () => s.text != null && s.own ? s.text : assemble(s.cards, s.open), box = $('#mind'); let lw = 0;
    const mind = () => { const w = box.clientWidth; if (w > 60) box.innerHTML = mindSvg((s.cards.moment || '').replace(/[.]$/, ''), CARDS.filter(c => c.id !== 'moment').sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id)).map(c => ({ name: c.name, items: s.cards[c.id]?.trim() ? (s.cards[c.id].match(/[^.!?]+[.!?]*/g) || []).map(x => x.trim()).filter(Boolean).slice(0, 4).map(t => ({ t: t.replace(/[.]$/, ''), x: 1 })) : [] })), w); };
    const tips = () => CARDS.forEach(c => { const e = $('#p-' + c.id), m = cardTip(c.id, s.cards[c.id] || ''); e.textContent = m === 'ok' ? 'Good' : m; e.className = 'tip ' + (m === 'ok' ? 'good' : ''); });
    const grow = e => { e.style.height = 'auto'; e.style.height = e.scrollHeight + 2 + 'px'; };
    function out() {
      const o = $('#out'), n = full(s); if (n < 3) { o.innerHTML = `<h2>Your script</h2><p class="soft lead">Answer ${3 - n} more and the script writes itself here.</p>`; return; }
      const t = text(), op = openers(s.cards), w = words(t), long = w > 260;
      o.innerHTML = `<div class="top"><h2>Your script</h2><b>${w} words${time(w) ? ', ' + time(w) : ''}</b></div>${long ? '<p class="tip" style="margin-top:6px">Over 90 seconds. Cut the line the ending does not need.</p>' : ''}
      ${!s.own && op.length > 1 ? `<h3 style="margin-top:16px">Pick your first line</h3><div class="openers">${op.map((x, i) => `<button data-op="${i}" aria-pressed="${i === s.open}"><small>${esc(x.n)}</small><b>${esc(x.s)}</b></button>`).join('')}</div>` : ''}
      <textarea id="full" class="full" aria-label="Your script">${esc(t)}</textarea>${s.own ? '<button class="plain" id="redo">Write it again from my answers</button>' : ''}
      <h3 style="margin-top:22px">How to say it</h3><ol class="cues" id="cues"></ol>
      <h3 style="margin-top:22px">Now practise, in three steps</h3><p class="soft" style="max-width:60ch">Learn the points, not the sentences. If you memorise every word, it sounds read.</p><div class="row" style="margin-top:12px"><button class="main" data-p="read">1. Read it</button><button data-p="keys">2. Key words only</button><button data-p="none">3. No notes</button><button class="plain" id="cp">Copy the script</button></div>`;
      const f = $('#full'); grow(f); const showCues = () => $('#cues').innerHTML = cues(f.value).map(l => `<li>${l.c.filter(c => c === 'pause first').map(() => '<i>Pause</i>').join('')}<span>${esc(l.s)}</span>${l.c.filter(c => c !== 'pause first').map(c => `<i class="${/split|swap/.test(c) ? 'fix' : ''}">${esc(c[0].toUpperCase() + c.slice(1))}</i>`).join('')}</li>`).join(''); showCues();
      f.oninput = () => { s.text = f.value; s.own = true; save(s); grow(f); showCues(); }; $$('[data-op]').forEach(b => b.onclick = () => { s.open = +b.dataset.op; save(s); out(); });
      $('#redo')?.addEventListener('click', () => { s.own = false; s.text = null; save(s); out(); });
      $('#cp').onclick = async () => { try { await navigator.clipboard.writeText(f.value); toast('Script copied.'); } catch { toast('Copy was blocked by the browser.'); } };
      $$('[data-p]').forEach(b => b.onclick = () => practise(s, b.dataset.p));
    }
    const wide = $$('.card textarea'); wide.forEach(grow);
    const changed = (id, v) => { s.cards[id] = v; save(s); $('h1').textContent = titleOf(s); tips(); mind(); if (!s.own) out(); };
    CARDS.forEach(c => { const e = $('#t-' + c.id); e.oninput = () => { grow(e); clearTimeout(e.t); e.t = setTimeout(() => changed(c.id, e.value), 350); }; e.onblur = () => { if (e.value !== (s.cards[c.id] || '')) changed(c.id, e.value); }; });
    $$('[data-m]').forEach(b => b.onclick = () => dictate(b, t => { const e = $('#t-' + b.dataset.m); if (!e) return; e.value = (e.value.trim() ? e.value.trim() + ' ' : '') + t; grow(e); changed(b.dataset.m, e.value); }));
    tips(); out(); mind(); const ro = new ResizeObserver(() => { if (box.isConnected && box.clientWidth && Math.abs(box.clientWidth - lw) > 2) { lw = box.clientWidth; mind(); } }); ro.observe(box);
  }
  function practise(s, level) {
    const text = s.own ? s.text : assemble(s.cards, s.open), plan = ORDER.map(id => CARDS.find(c => c.id === id)).filter(c => s.cards[c.id]?.trim()).map(c => ({ name: c.name, text: s.cards[c.id].trim() }));
    S.drill = null; S.prompt = titleOf(s); S.script = { id: s.id, level, text, plan, keys: plan.map(p => ({ n: p.name, k: keysOf(p.text) })) }; S.parent = s.last || null; s.runs = (s.runs || 0) + 1; save(s); start();
  }
  const done = (id, take) => { const s = all().find(x => x.id === id); if (s) { s.last = take; save(s); } };
  const from = t => { const s = fromTake(t); save(s); return '#script-' + s.id; };
  return { list, edit, from, practise, done, get: id => all().find(x => x.id === id), all };
}
