/* Knopf „Alles neu laden“ im Kopf jedes Bereichs: holt alles, was sich ändert, gleichzeitig neu und sagt, was nicht ging. Was sonst noch offen war, lädt beim nächsten Öffnen frisch */
import { html, Knopf, Icon, dialog, toast, standZeit, useState, useEffect } from './ui.js';
import { wert, setWert, abgleich, abgleichen } from './store.js';
import { konto } from './konto.js';
import { workerStand } from './ki.js';
import { quellenNeu, allesAlt } from './quellen.js';
import { useKalender, busFenster } from './plan.js';
import { garminHolen } from './gesund.js';
import { standort, standortNeu } from './standort.js';

const lauf = { an: false, zeit: 0, l: [], Holer: null }, hoerer = new Set(), melde = () => hoerer.forEach((f) => f()), warte = (ms) => new Promise((r) => setTimeout(r, ms));
const frist = (p, ms = 40000) => Promise.race([p, warte(ms).then(() => { throw { msg: 'antwortet nicht' }; })]);
/* Quellen ohne eigenen Titel */
const NAMEN = [[/^schach\d*:/, 'Chess.com, Profil'], [/^ytstat/, 'YouTube-Statistik'], [/^(kf:|kanaele)/, 'YouTube-Kanäle'], [/^yttrend/, 'YouTube-Trends'], [/^medien/, 'Medien-News'], [/^radio/, 'Radiosender'], [/^feeds/, 'Eigene Nachrichten-Quellen']];

/* Diese Quellen sollen immer dabei sein, auch wenn ihr Bereich noch nicht offen war */
async function holer() {
  const [H, S] = await Promise.all([import('../bereiche/heute.js'), import('../bereiche/schach.js')]), Bus = ({ f }) => { H.useBus(f, true); return null; };
  return { S, Holer: () => { const kal = useKalender(); H.useWetter(); H.useNews(); S.useSpieler_(wert('schachname', '')); useEffect(() => lauf.da?.(), []); return busFenster(undefined, kal.fer).alle.map((f) => html`<${Bus} f=${f} key=${f.stop + f.linie + f.richtung} />`); } };
}
export async function neuLaden() {
  if (lauf.an) return; Object.assign(lauf, { an: true, l: [] }); melde(); const l = [], tu = async (n, f, ms) => { try { const t = await frist(f(), ms); l.push([n, true, t || '']); } catch (e) { l.push([n, false, e?.msg || 'nicht erreichbar']); } };
  try {
    allesAlt(); const w = await frist(workerStand(true), 12000).catch(() => null), h = await holer().catch(() => null); if (h) { lauf.Holer = h.Holer; const da = new Promise((r) => { lauf.da = r; }); melde(); await Promise.race([da, warte(1500)]); }
    await Promise.all([warte(700),
      frist(quellenNeu(), 45000).then((r) => { const G = new Map(); for (const x of r) { const n = x.titel || NAMEN.find(([re]) => re.test(x.key))?.[1]; if (n) { const a = G.get(n); G.set(n, a && !a[1] ? a : [n, x.ok, x.ok ? '' : x.fehler]); } } l.push(...G.values()); }).catch(() => l.push(['Daten aus dem Internet', false, 'antworten nicht'])),
      w?.garmin && konto() && tu('Garmin', async () => { const r = await garminHolen(wert('garminzeit') ? 7 : 28); if (r.fehlt.length) throw { msg: `ohne ${r.fehlt.join(', ')}` }; }, 60000),
      h && wert('schachname') && tu('Chess.com, Partien', async () => { const n = await h.S.schachNeu(); return n ? `${n} neue` : ''; }, 45000),
      standort.an && tu('Standort', standortNeu, 20000),
      konto() && tu('Dein Konto', async () => { await abgleichen(); if (abgleich.zustand && abgleich.zustand !== 'laeuft') throw { msg: { offline: 'kein Internet', login: 'bitte neu anmelden' }[abgleich.zustand] || 'Abgleich ging nicht' }; }),
      navigator.serviceWorker?.getRegistration?.().then((r) => { r?.active?.postMessage('pruefen'); r?.update().catch(() => {}); }).catch(() => {}),
    ]);
  } finally { Object.assign(lauf, { an: false, zeit: Date.now(), Holer: null, l: l.sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0], 'de')) }); melde(); }
  const f = l.filter((x) => !x[1]).map((x) => x[0]), m = { knopf: 'Details', tun: zeigStand };
  if (navigator.onLine === false) toast('Kein Internet. Du siehst den letzten Stand.', { art: 'warn' }); else toast(f.length ? `Neu geladen, ohne ${f.slice(0, 2).join(' und ')}${f.length > 2 ? ` und ${f.length - 2} weitere` : ''}` : 'Alles neu geladen', m);
}

/* ---------- Details: was geladen wurde und was nicht von selbst geht ---------- */
const GRENZEN = [
  ['Garmin', 'Die Werte sind so neu wie die letzte Übertragung der Uhr. Öffne kurz die App Garmin Connect, warte bis sie fertig ist, und lade dann neu.'],
  ['Schachpartien analysieren', 'Neue Partien kommen von selbst. Die Analyse rechnet dein Gerät und dauert, deshalb startest du sie unter Schach, Partien.'],
  ['WebUntis', 'Vertretungen erscheinen erst, wenn die Schule sie einträgt. Der Worker merkt sich den Plan bis zu zwei Minuten.'],
  ['Noten und Prüfungen', 'Noten gibt es nicht zum Abrufen, du trägst sie ein. Prüfungen kommen nur, wenn sie in WebUntis stehen.'],
  ['WhatsApp, TikTok, Bildschirmzeit', 'Diese Apps geben nichts an Webseiten heraus. Du legst eine neue Datei oder ein Bildschirmfoto unter Ich, Dein Bild hinein.'],
  ['Deine Bewertung des Tages', 'Die gibst nur du ab. Aus einer anderen App lässt sie sich nicht holen.'],
  ['Wenn die Seite zu ist', 'Dann lädt nichts im Hintergrund, das erlaubt der Browser nicht. Beim Öffnen holt sie veraltete Daten selbst.'],
];
function Stand() {
  useLauf(); return html`<p class="leise">${lauf.an ? 'Lädt gerade …' : lauf.zeit ? `Zuletzt neu geladen: ${standZeit(lauf.zeit)}` : 'Seit dem Öffnen noch nicht neu geladen.'}</p>
    ${lauf.l.length > 0 && html`<div class="liste">${lauf.l.map(([n, ok, t]) => html`<div class="zeile" key=${n}><${Icon} n=${ok ? 'check' : 'triangle-alert'} g=${19} class=${ok ? 'gut' : 'warnt'} /><div><b>${n}</b>${t && html`<small>${t}</small>`}</div></div>`)}</div>`}
    <details open=${!lauf.l.length}><summary>Was nicht von selbst geht</summary><dl class="begr">${GRENZEN.map(([a, b]) => html`<dt>${a}</dt><dd>${b}</dd>`)}</dl></details><div class="finfuss"><${Knopf} art="haupt-k" disabled=${lauf.an} onClick=${neuLaden}>Noch einmal laden<//></div>`;
}
export const zeigStand = () => dialog('Alles neu laden', Stand);
function useLauf() { const [, s] = useState(0); useEffect(() => { const f = () => s((x) => x + 1); hoerer.add(f); return () => hoerer.delete(f); }, []); return lauf; }
export function NeuKnopf() { const { an, Holer } = useLauf(); return html`<button type="button" class=${an ? 'dreht' : ''} aria-label=${an ? 'Lädt alles neu' : 'Alles neu laden'} aria-busy=${an} onClick=${() => (an ? zeigStand() : neuLaden())}><${Icon} n="refresh-cw" /></button>${an && Holer && html`<${Holer} />`}`; }
