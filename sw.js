// Keeps First Go working offline, and turns on multi-core speech recognition (needs isolation headers).
const V = 'firstgo-2', SHELL = ['./', 'index.html', 'app.css', 'app.js', 'data.js', 'engine.js', 'flow.js', 'story.js', 'hear.js', 'maps.js', 'script.js', 'worker.js', 'manifest.webmanifest', 'icon.svg'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('firstgo-') && n !== V && n !== 'firstgo-lib').map(n => caches.delete(n)))).then(() => clients.claim())));
const iso = r => { if (!r || r.status === 0 || r.redirected) return r; const h = new Headers(r.headers); h.set('Cross-Origin-Embedder-Policy', 'credentialless'); h.set('Cross-Origin-Opener-Policy', 'same-origin'); h.set('Cross-Origin-Resource-Policy', 'cross-origin'); return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h }); };
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET') return;
  if (u.origin === location.origin) {
    // fresh copy when online, saved copy when not
    e.respondWith((async () => {
      const c = await caches.open(V), key = e.request.mode === 'navigate' ? './' : e.request;
      try { const r = await Promise.race([fetch(e.request), new Promise((_, n) => setTimeout(n, 3500))]); if (r.ok) c.put(key, r.clone()); return iso(r); }
      catch { return iso(await c.match(key, { ignoreSearch: true }) || await fetch(e.request)); }
    })());
  } else if (/cdn\.jsdelivr\.net|fonts\.(googleapis|gstatic)\.com/.test(u.host)) {
    e.respondWith(caches.open('firstgo-lib').then(async c => { const m = await c.match(e.request); if (m) return m; const r = await fetch(e.request); if (r.ok) c.put(e.request, r.clone()); return r; }));
  }
});
