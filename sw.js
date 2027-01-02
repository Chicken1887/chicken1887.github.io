/* Hält Tagwerk offline startfähig und zeigt Mitteilungen an */
const V = 'tagwerk-75', N = 'noten-1', P = 'puzzle-1', G = 'gross-1';
const KERN = ['./', 'index.html', 'css/app.css', 'css/schrift/onest.woff2', 'manifest.webmanifest', 'js/app.js', 'js/assistent.js', 'js/suche.js', 'js/einstellungen.js', 'js/lib/preact.js', ...['arbeiter.js', 'ort.js', 'tagwerk.py', 'zeichen.py', 'zeichen.npz', 'homr.zip'].map((x) => `js/lib/homr/${x}`), ...['anpassen', 'rat', 'direkt', 'notenjob', 'notenpdf', 'notenvideo', 'gehoert', 'gesund', 'eroeffnungsnamen', 'tresor', 'ichlesen', 'ichrechnen', 'ichstudien', 'ichki', 'ichwerte', 'neuladen', 'vergleich', 'weg', 'wissen', 'erinnern', 'fsrs', 'formel', 'garmin', 'icons', 'ki', 'claudepro', 'konto', 'plan', 'pruefung', 'puzzle', 'quellen', 'schach', 'schachzahlen', 'pdf', 'figuren', 'tiere', 'spieler', 'standort', 'stoppuhr', 'store', 'testbau', 'tinte', 'ton', 'fluegel', 'ui', 'zeit', 'jarvis', 'tun', 'post'].map((x) => `js/kern/${x}.js`), ...['heute', 'lage', 'start', 'termin', 'aufgaben', 'schule', 'karten', 'notizen', 'tests', 'testblatt', 'notenbuch', 'musik', 'klavier', 'metronom', 'gehoer', 'theorie', 'noten', 'komponist', 'kinoten', 'vortrag', 'spielen', 'notentext', 'feinarbeit', 'erfassen', 'blaetter', 'vergleich', 'video', 'sport', 'schach', 'schachstatistik', 'puzzle', 'meinsport', 'vorschlag', 'weiter', 'gesundheit', 'ich', 'ichseiten', 'dateien', 'strecke', 'social'].map((x) => `js/bereiche/${x}.js`), 'js/lib/schach/chess.js', 'js/lib/schach/figuren.js'];
/* Große Bibliotheken ändern sich fast nie. Sie überleben neue Fassungen der Seite, damit nicht jede 2 MB kostet. Ändert sich eine, G erhöhen */
const GROSS = ['js/lib/abcjs.js', 'js/lib/schach/eroeffnungen.json', 'js/lib/schach/stockfish.js', 'js/lib/schach/stockfish.wasm'], istGross = (p) => GROSS.some((x) => p.endsWith('/' + x)) || /\/js\/lib\/(fit|jspdf|leaflet|pdf|pdf-lib|pdf\.worker)\.m?js$/.test(p);
const hol = (u) => fetch(new Request(u, { cache: 'no-cache' }));
/* Erst wenn alles da ist, löst die neue Fassung die alte ab. Bricht das Netz ab, bleibt die alte vollständig und der Browser versucht es später wieder */
self.addEventListener('install', (e) => e.waitUntil((async () => {
  const frisch = !(await caches.has(V)), c = await caches.open(V), g = await caches.open(G), lade = async (c, l) => (await Promise.all(l.map((u) => hol(u).then(async (r) => { if (!r.ok) throw 0; await c.put(u, r); return null; }).catch(() => u)))).filter(Boolean);
  let rest = await lade(c, KERN); if (rest.length) rest = await lade(c, rest); if (rest.length) { if (frisch) await caches.delete(V); throw new Error('unvollständig: ' + rest[0]); }
  const neu = []; for (const u of GROSS) { if (await g.match(u)) continue; const da = await caches.match(u); da ? await g.put(u, da) : neu.push(u); } await lade(g, neu);
  await self.skipWaiting();
})()));
self.addEventListener('activate', (e) => e.waitUntil((async () => { for (const k of await caches.keys()) if ((k !== V && k.startsWith('tagwerk-')) || (k !== N && k.startsWith('noten-')) || (k !== P && k.startsWith('puzzle-')) || (k !== G && k.startsWith('gross-'))) await caches.delete(k); await self.clients.claim(); })()));
/* Alles kommt sofort aus dem Speicher, nichts wartet auf das Netz. Neues bringt eine höhere Nummer in V oder die Prüfung unten */
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/chicken1887.github.io-KI/') || u.pathname.endsWith('/sw.js')) return;      // die Seite der Freunde hat ihren eigenen Speicher
  if (/\/klavier\/.*\.bin$/.test(u.pathname)) return;      // Klavierklänge verwaltet js/kern/fluegel.js selbst
  /* Der Notenleser ist groß und ändert sich selten. Er hat einen eigenen Speicher, der neue Fassungen der Seite überlebt */
  if (/\/js\/lib\/homr\/(python|ort|modelle)\//.test(u.pathname)) return e.respondWith((async () => { const da = await (await caches.open(N)).match(e.request, { ignoreSearch: true }); return da || fetch(e.request); })());
  /* Aufgaben für Puzzles kommen erst bei Bedarf und bleiben auch bei neuen Fassungen der Seite liegen */
  const puz = /\/js\/lib\/schach\/puzzle\//.test(u.pathname);
  e.respondWith((async () => {
    const c = await caches.open(puz ? P : istGross(u.pathname) ? G : V), da = await c.match(e.request, { ignoreSearch: true }); if (da) return da;
    try { const r = await fetch(e.request.url, { cache: 'no-cache' }); if (r.ok) c.put(e.request, r.clone()); return r; } catch { return (e.request.mode === 'navigate' && (await c.match('index.html'))) || Response.error(); }
  })());
});
/* Höchstens einmal pro Stunde: Hat sich eine Datei geändert, ohne dass V erhöht wurde? Dann alle zusammen tauschen.
   GitHub gibt bei jedem Hochladen allen Dateien eine neue Kennung, deshalb zählt der Inhalt. Für die großen gibt es G */
const gleich = async (a, b) => { const [x, y] = await Promise.all([a, b].map((r) => r.clone().arrayBuffer().then((q) => new Uint8Array(q)))); return x.length === y.length && x.every((v, i) => v === y[i]); };
self.addEventListener('message', (e) => { if (e.data !== 'pruefen') return; e.waitUntil((async () => {
  const c = await caches.open(V), neu = []; for (const u of KERN) { const alt = await c.match(u), r = await hol(u).catch(() => null); if (!r?.ok) { if (!r) return; continue; } if (!alt || (r.headers.get('etag') && r.headers.get('etag') !== alt.headers.get('etag'))) neu.push([u, r, !!alt && !(await gleich(alt, r))]); }
  for (const [u, r] of neu) await c.put(u, r); if (neu.some((x) => x[2])) for (const k of await self.clients.matchAll({ type: 'window' })) k.postMessage('neu');
})()); });
self.addEventListener('push', (e) => { let d = {}; try { d = e.data.json(); } catch {} e.waitUntil(self.registration.showNotification(d.titel || 'Tagwerk', { body: d.text || '', tag: d.id || 'tagwerk', icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', lang: 'de', data: { ziel: d.bus ? '#/heute/bus' : '#/heute' } })); });
self.addEventListener('notificationclick', (e) => { e.notification.close(); e.waitUntil((async () => { const l = await self.clients.matchAll({ type: 'window', includeUncontrolled: true }), z = e.notification.data?.ziel || '#/heute'; if (l[0]) { await l[0].focus(); return l[0].navigate?.(new URL('./' + z, self.registration.scope).href).catch(() => {}); } return self.clients.openWindow(new URL('./' + z, self.registration.scope).href); })()); });
