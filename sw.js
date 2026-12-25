/* Hält Tagwerk offline startfähig und zeigt Mitteilungen an */
const V = 'tagwerk-24', FEST = /\/(js\/lib|css\/schrift|icons)\//;
const KERN = ['./', 'index.html', 'css/app.css', 'css/schrift/onest.woff2', 'manifest.webmanifest', 'js/app.js', 'js/assistent.js', 'js/suche.js', 'js/einstellungen.js', 'js/lib/preact.js', ...['anpassen', 'notenbild', 'notenleser', 'notenpdf', 'gehoert', 'vergleich', 'erinnern', 'fsrs', 'formel', 'garmin', 'icons', 'ki', 'konto', 'plan', 'pruefung', 'quellen', 'schach', 'spieler', 'standort', 'stoppuhr', 'store', 'ton', 'ui', 'zeit'].map((x) => `js/kern/${x}.js`), ...['heute', 'termin', 'aufgaben', 'schule', 'karten', 'notizen', 'nachschlagen', 'rechnen', 'notenbuch', 'musik', 'klavier', 'metronom', 'gehoer', 'theorie', 'noten', 'komponist', 'kinoten', 'erfassen', 'blaetter', 'vergleich', 'video', 'sport', 'schach', 'meinsport', 'vorschlag', 'workout', 'strecke', 'social'].map((x) => `js/bereiche/${x}.js`), 'js/lib/abcjs.js', ...['chess.js', 'figuren.js', 'eroeffnungen.json', 'stockfish.js', 'stockfish.wasm'].map((x) => 'js/lib/schach/' + x)];
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(V).then((c) => Promise.allSettled(KERN.map((u) => c.add(new Request(u, { cache: 'no-cache' })))))); });
self.addEventListener('activate', (e) => e.waitUntil((async () => { for (const k of await caches.keys()) if (k !== V && k.startsWith('tagwerk-')) await caches.delete(k); await self.clients.claim(); })()));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/chicken1887.github.io-KI/')) return;      // die Seite der Freunde hat ihren eigenen Speicher
 
  e.respondWith((async () => {
    const c = await caches.open(V), da = await c.match(e.request, { ignoreSearch: true }); if (da && FEST.test(u.pathname)) return da;
    const netz = fetch(e.request.url, { cache: 'no-cache' }).then((r) => { if (r.ok) c.put(e.request, r.clone()); return r; });
    if (!da) return netz.catch(async () => (e.request.mode === 'navigate' && (await c.match('index.html'))) || Response.error());
    return Promise.race([netz.catch(() => da), new Promise((ok) => setTimeout(() => ok(da), 3000))]);
  })());
});
self.addEventListener('push', (e) => { let d = {}; try { d = e.data.json(); } catch {} e.waitUntil(self.registration.showNotification(d.titel || 'Tagwerk', { body: d.text || '', tag: d.id || 'tagwerk', icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', lang: 'de', data: { ziel: d.bus ? '#/heute/bus' : '#/heute' } })); });
self.addEventListener('notificationclick', (e) => { e.notification.close(); e.waitUntil((async () => { const l = await self.clients.matchAll({ type: 'window', includeUncontrolled: true }), z = e.notification.data?.ziel || '#/heute'; if (l[0]) { await l[0].focus(); return l[0].navigate?.(new URL('./' + z, self.registration.scope).href).catch(() => {}); } return self.clients.openWindow(new URL('./' + z, self.registration.scope).href); })()); });
