// First Go: the three pictures of a talk. Journey (time), logic (cause) and mind map (meaning).
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const LANES = ['Setup', 'Struggle', 'Turn', 'Result', 'Point'], mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
/* ---------- thought map ---------- */
const STOPW = /^(the|and|but|that|this|with|have|from|they|them|then|when|what|were|was|had|has|for|not|you|your|our|his|her|its|are|did|does|just|like|about|there|their|would|could|because|who|how|why|will|been|into|than|some|very|really|thing|basically|actually|want|said|told|one|out|all|get|got|only|also|over|by|my|we|he|she|it|is|in|on|of|to|a|an|i|so|as|at|or|if|me|us|day|know|talk|mean)$/i;
export const label = u => { const w = u.text.split(/\s+/).map(x => x.replace(/[^\p{L}\p{N}'-]/gu, '')).filter(x => x.length > 2 && !STOPW.test(x)); return w.map((x, i) => [x, x.length + (/^[A-Z0-9]/.test(x) && i ? 3 : 0), i]).sort((a, b) => b[1] - a[1]).slice(0, 2).sort((a, b) => a[2] - b[2]).map(x => x[0]).join(' ') || u.text.slice(0, 14); };
export function mapSvg(R, wide) {
  const us = R.us, n = us.length, X0 = 92, st = Math.max(104, Math.min(170, (wide - X0 - 50) / Math.max(1, n))), W = Math.max(wide, X0 + st * n + 10), H0 = 62, LH = 60, H = H0 + LH * 5 + (us.some(u => u.side) ? 52 : -4), x = k => X0 + st * (k + 0.5), y = u => u.side ? H0 + LH * 4.95 : H0 + LH * u.lane; let o = '', path = '', top = '';
  LANES.forEach((l, i) => o += `<line x1="0" x2="${W}" y1="${H0 + LH * i}" y2="${H0 + LH * i}" stroke="var(--line)" stroke-width="2"/>`);
  for (let k = 0; k + 1 < n; k++) { const a = us[k], b = us[k + 1], x1 = x(k), x2 = x(k + 1), y1 = y(a), y2 = y(b), d = Math.min(Math.abs(y2 - y1), st * 0.62) / 2, m = (x1 + x2) / 2, off = a.side || b.side, red = b.again != null; path += `<path d="M${x1} ${y1}H${m - d}L${m + d} ${y2}H${x2}" fill="none" stroke="${red ? 'var(--red)' : off ? 'var(--soft)' : 'var(--blue)'}" stroke-width="${off ? 6 : 11}" stroke-linejoin="round" stroke-linecap="round" ${off ? 'stroke-dasharray="2 12"' : ''}/>`; }
  us.forEach((u, k) => { if (u.again == null) return; const a = x(k), b = x(u.again), h = Math.min(54, 26 + (k - u.again) * 6), yy = y(u); top += `<path d="M${a} ${yy - 15}C${a} ${yy - h - 14} ${b} ${yy - h - 14} ${b} ${yy - 19}" fill="none" stroke="var(--red)" stroke-width="4" stroke-linecap="round"/><path d="M${b - 7} ${yy - 27}L${b} ${yy - 17}L${b + 7} ${yy - 27}" fill="none" stroke="var(--red)" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`; });
  R.stuck.forEach(p => { let k = us.findIndex(u => p.i <= u.i1); if (k < 0) k = n - 1; const u = us[k], f = Math.min(0.42, (p.i - u.i0 + 1) / u.n * 0.42), mid = p.i === u.i1, xx = mid ? x(k) + st / 2 : x(k) - st * 0.42 + f * st * 0.6, yy = mid && us[k + 1] ? (y(u) + y(us[k + 1])) / 2 : y(u); top += `<g><rect x="${xx - 21}" y="${yy - 13}" width="42" height="26" rx="13" fill="var(--heat)"/><text x="${xx}" y="${yy + 5.5}" text-anchor="middle" style="fill:var(--bg);font-weight:800">${p.d.toFixed(1)}s</text></g>`; });
  us.forEach((u, k) => { const c = u.again != null ? 'var(--red)' : u.side ? 'var(--soft)' : 'var(--blue)', L = label(u).split(' '); top += `<g class="stn" tabindex="0" role="button" data-k="${k}" aria-label="${esc((u.again != null ? 'Repeat. ' : u.side ? 'Side road. ' : LANES[u.lane] + '. ') + u.text)}"><rect x="${x(k) - st / 2}" y="${y(u) - 26}" width="${st}" height="68" fill="transparent"/><circle cx="${x(k)}" cy="${y(u)}" r="11" fill="var(--bg)" stroke="${c}" stroke-width="6"/>${L.map((t, i) => `<text x="${x(k)}" y="${y(u) + 28 + i * 15}" text-anchor="middle" stroke="var(--card)" stroke-width="5" paint-order="stroke">${esc(t.length > 13 ? t.slice(0, 12) + '…' : t)}</text>`).join('')}</g>`; });
  LANES.forEach((l, i) => o += `<text class="lane" x="14" y="${H0 + LH * i - 7}">${l}</text>`);
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="group" aria-label="Map of your thoughts, left to right">${o}${path}${top}</svg>`;
}


const wrap = (t, n, max) => { const o = ['']; for (const w of t.split(/\s+/)) { if ((o[o.length - 1] + ' ' + w).trim().length > n && o[o.length - 1]) { if (o.length === max) { o[max - 1] = o[max - 1].replace(/[,.;]$/, '') + '…'; return o; } o.push(w); } else o[o.length - 1] = (o[o.length - 1] + ' ' + w).trim(); } return o; };

/* ---------- mind map: the core idea in the middle, everything else hanging off it ---------- */
// branches: [{ name, items: [{ t, k, x (times said), side, tip }] }]
export function mindSvg(core, branches, W) {
  const two = W >= 1080, CW = two ? 26 : Math.max(18, Math.floor((W - 96) / 8.6)), IH = 22, half = [[], []];
  branches.forEach((b, i) => half[two ? (i < Math.ceil(branches.length / 2) ? 1 : 0) : 1].push(b));
  if (two) half[0].reverse();
  const size = b => (b.items.length ? b.items.map(x => (x.L = wrap(x.t, CW, 2)).length * 18 + IH).reduce((s, x) => s + x, 0) : 30) + (two ? 14 : 44);
  const cl = wrap(core || 'Say your point in one line', two ? 20 : Math.floor((W - 60) / 11), 4), ch = cl.length * 23 + 28, cw = two ? 236 : W - 32;
  const tall = half.map(h => h.reduce((s, b) => s + (b.h = size(b)), 0)), H = two ? Math.max(tall[0], tall[1], ch) + 48 : ch + 44 + tall[1]; let o = '', lines = '';
  const cx = W / 2, cy = two ? H / 2 : 16 + ch / 2;
  const node = (x, y, b, dir) => {
    const none = !b.items.length, col = none ? 'var(--line)' : b.side ? 'var(--soft)' : 'var(--blue)', bx = two ? cx + dir * (cw / 2 + 74) : 34, anchor = dir < 0 ? 'end' : 'start', by = two ? y + b.h / 2 : y + 20;
    if (two) lines += `<path d="M${cx + dir * cw / 2 - dir * 6} ${cy}C${cx + dir * (cw / 2 + 44)} ${cy} ${bx - dir * 50} ${by} ${bx - dir * 4} ${by}" fill="none" stroke="${col}" stroke-width="${none ? 4 : 9}" stroke-linecap="round" ${none ? 'stroke-dasharray="2 10"' : ''}/>`;
    else lines += `<path d="M22 ${16 + ch - 4}V${by - 12}Q22 ${by} 32 ${by}" fill="none" stroke="${col}" stroke-width="${none ? 3 : 6}" stroke-linecap="round" ${none ? 'stroke-dasharray="2 9"' : ''}/>`;
    const nw = b.name.length * 9.2 + 26; o += `<g><rect x="${dir < 0 ? bx - nw : bx}" y="${by - 15}" width="${nw}" height="30" rx="15" fill="${none ? 'var(--bg)' : col}" stroke="${col}" stroke-width="2"/><text x="${dir < 0 ? bx - nw / 2 : bx + nw / 2}" y="${by + 6}" text-anchor="middle" style="font-weight:800;fill:${none ? 'var(--soft)' : 'var(--bg)'}">${esc(b.name)}</text></g>`;
    if (none) { o += `<text x="${two ? (dir < 0 ? bx - nw - 12 : bx + nw + 12) : bx + nw + 12}" y="${by + 5}" text-anchor="${anchor}" style="fill:var(--soft)">missing</text>`; return; }
    let yy = two ? y + 7 : y + 44; const ix = two ? bx + dir * (nw + 34) : 62;
    b.items.forEach(it => {
      const h = it.L.length * 18 + IH, my = yy + h / 2, c = it.x > 1 ? 'var(--red)' : col;
      lines += two ? `<path d="M${bx + dir * nw} ${by}C${bx + dir * (nw + 18)} ${by} ${ix - dir * 22} ${my} ${ix - dir * 5} ${my}" fill="none" stroke="${c}" stroke-width="4" stroke-linecap="round"/>` : `<path d="M46 ${by + 14}V${my - 8}Q46 ${my} 56 ${my}" fill="none" stroke="${c}" stroke-width="3" stroke-linecap="round"/>`;
      o += `<g class="stn" ${it.k != null ? `tabindex="0" role="button" data-k="${it.k}" aria-label="${esc(b.name + '. ' + (it.x > 1 ? 'Said ' + it.x + ' times. ' : '') + it.t)}"` : ''}><rect x="${dir < 0 ? ix - CW * 8.4 : ix - 4}" y="${yy}" width="${CW * 8.4}" height="${h}" fill="transparent"/>${it.L.map((t, i) => `<text x="${ix}" y="${my + 5 - (it.L.length - 1) * 9 + i * 18}" text-anchor="${anchor}" ${it.x > 1 ? 'style="fill:var(--red)"' : ''}>${esc(t)}${it.x > 1 && i === it.L.length - 1 ? ` ×${it.x}` : ''}</text>`).join('')}</g>`; yy += h;
    });
  };
  half.forEach((h, s) => { let y = two ? (H - tall[s]) / 2 : 16 + ch + 14; h.forEach(b => { node(0, y, b, s ? 1 : -1); y += b.h; }); });
  o += `<rect x="${two ? cx - cw / 2 : 16}" y="${cy - ch / 2}" width="${cw}" height="${ch}" rx="22" fill="var(--sun)"/>${cl.map((t, i) => `<text x="${cx}" y="${cy - (cl.length - 1) * 11.5 + i * 23 + 6}" text-anchor="middle" style="font-size:18px;font-weight:800;fill:#14142b">${esc(t)}</text>`).join('')}`;
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="group" aria-label="Mind map. Core idea: ${esc(core)}">${lines}${o}</svg>`;
}
const clean = t => t.replace(/^(so|and|but|then|okay|um|uh|basically|now)[, ]+/i, '').replace(/[.,]$/, '');
export const mindOf = R => { const G = R.logic, times = {}; R.us.forEach(u => { if (u.again != null) times[u.again] = (times[u.again] || 1) + 1; }); const B = LANES.map((n, l) => ({ name: n, items: R.us.filter(u => u.lane === l && !u.side && u.again == null && u.k !== G.core).map(u => ({ t: clean(u.text), k: u.k, x: times[u.k] || 1 })) })); const c = R.us[G.core]; if (c && !B[c.lane].items.length) B[c.lane].items.push({ t: 'This is your core idea', k: c.k, x: times[c.k] || 1 }); const s = R.us.filter(u => u.side); if (s.length) B.push({ name: 'Side road', side: 1, items: s.map(u => ({ t: clean(u.text), k: u.k, x: 1 })) }); return [clean(c?.text || ''), B]; };

/* ---------- logic chain: which word joins each idea to the last ---------- */
const JOIN = { but: 'but', so: 'so', then: 'and then', same: 'again', side: 'off topic' };
export const chainHtml = R => `<ol class="chain">${R.us.map((u, k) => { const l = R.logic.links[k]; return `<li>${l ? `<span class="join ${l.t}${l.said === false && l.t !== 'then' ? ' soft' : ''}">${JOIN[l.t]}${l.said === false && l.t !== 'then' ? ' (not said)' : ''}</span>` : ''}<button class="idea" data-k="${k}"><b>${esc(u.text)}</b><small>${LANES[u.lane]}, ${mmss(u.a)}${k === R.logic.moment ? '. This is your turning moment' : ''}${k === R.logic.stake ? '. This is the stakes' : ''}</small></button></li>`; }).join('')}</ol>`;
export function chainSays(R, other) {
  const L = R.logic.links.filter(Boolean), n = t => L.filter(l => l.t === t).length, push = n('but') + n('so'), real = push + n('then'), un = L.filter(l => (l.t === 'but' || l.t === 'so') && l.said === false).length;
  if (!real) return 'Only one real idea here, so there is nothing to connect yet.';
  return `${push} of ${real} steps push the story forward with a “but” or a “so”. ${n('then') ? `${n('then')} just ${n('then') === 1 ? 'follows' : 'follow'} on.` : 'Nothing is just a list.'}${un > 1 && !other ? ` You left ${un} of those joining words unsaid. Say them out loud and the logic gets easier to follow.` : ''}`;
}
