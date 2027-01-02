// Merkt sich Seite, letzten Stand und Bilder (verschlüsselt), damit die App auch ohne Internet den letzten Stand zeigt
const LAGER = 'studio-1';
const SCHALE = ['./', 'index.html', 'app.css', 'app.js', 'manifest.webmanifest', 'symbol.png', 'symbol-192.png'];
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(LAGER).then(c => c.addAll(SCHALE))); });
// Videos und große Bilder werden nie gemerkt, sie würden das Handy füllen
const GROSS = /\/(videos|gross)\//;
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  const lager = await caches.open(LAGER);
  for (const r of await lager.keys()) if (GROSS.test(r.url)) await lager.delete(r);
  await self.clients.claim();
})()));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || GROSS.test(u.pathname)) return;
  const schluessel = u.origin + u.pathname;
  e.respondWith((async () => {
    const lager = await caches.open(LAGER);
    if (u.pathname.includes('/bilder/')) { const da = await lager.match(schluessel); if (da) return da; }
    try {
      const r = await fetch(e.request);
      if (r.ok) await lager.put(schluessel, r.clone());
      return r;
    } catch (f) {
      const da = await lager.match(schluessel);
      if (!da) throw f;
      const kopf = new Headers(da.headers); kopf.set('x-aus-lager', '1');
      return new Response(da.body, { status: da.status, headers: kopf });
    }
  })());
});
