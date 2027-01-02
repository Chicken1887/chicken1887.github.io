/* Erinnerungen: solange die Seite offen ist direkt, sonst über Web-Push vom Cloudflare-Worker (wenn eingerichtet) */
import { liste, wert, setWert, beiAenderung, cacheHole } from './store.js';
import { heute, plus, datum, minuten, abstand, fmt, iso } from './zeit.js';
import { terminAm, fach } from './plan.js';
import { toast } from './ui.js';
import { konto } from './konto.js';
import { workerRuf, workerStand } from './ki.js';
import { kalenderCache } from './plan.js';
import { morgens } from './jarvis.js';
import { wetterCache } from './standort.js';

/* Wann etwas ist, vom Augenblick der Mitteilung aus: „15:30 Uhr“, „Morgen, 15:30 Uhr“, „Mi., 20. Jan., 19:00 Uhr“ */
const wannText = (tag, von, um) => { const n = Math.round((datum(tag, '12:00') - datum(iso(new Date(um)), '12:00')) / 864e5); return [n === 0 ? (von ? '' : 'Heute') : n === 1 ? 'Morgen' : fmt(tag, { weekday: 'short', day: 'numeric', month: 'short' }), von && `${von} Uhr`].filter(Boolean).join(', '); };
/* Alle Erinnerungen der nächsten Tage: { um: Zeitstempel, titel, text } */
export function faellig(tage = 7) {
  const o = [];
  for (let i = 0; i <= tage; i++) {
    const tag = plus(heute(), i);
    for (const t of liste('termine')) if (t.erinnern !== undefined && t.erinnern !== '' && terminAm(t, tag) && (t.wdh || tag === t.tag)) { const um = datum(tag, t.von || '08:00') - t.erinnern * 6e4; o.push({ id: t.id + tag, um, titel: t.art === 'geburtstag' ? `Geburtstag: ${t.t}` : t.t, text: wannText(tag, t.von, um) + (t.von && t.ort ? ', ' + t.ort : '') }); }
    for (const a of liste('aufgaben')) if (!a.fertig && a.faellig === tag && a.zeit) o.push({ id: a.id, um: +datum(tag, a.zeit), titel: a.t, text: a.fach ? fach(a.fach)?.name || '' : 'Aufgabe fällig' });
    for (const p of liste('pruefungen')) if (p.tag === tag) o.push({ id: p.id, um: +datum(plus(tag, -1), wert('abends', '17:00')), titel: `Morgen: ${p.art || 'Prüfung'} ${fach(p.fach)?.name || ''}`, text: p.t || '' });
  }
  const ab = wert('abends', '17:00');
  for (let i = 0; i <= tage; i++) { const tag = plus(heute(), i), n = liste('aufgaben').filter((a) => a.art === 'ha' && !a.fertig && a.faellig === plus(tag, 1)); if (n.length) o.push({ id: 'ha' + tag, um: +datum(tag, ab), titel: n.length === 1 ? 'Eine Hausaufgabe für morgen' : `${n.length} Hausaufgaben für morgen`, text: n.map((a) => `${fach(a.fach)?.name || ''} ${a.t}`.trim()).join(', ').slice(0, 160) }); }
  return o.filter((x) => x.um > Date.now() - 9e4).sort((a, b) => a.um - b.um);
}
const gezeigt = new Set();
export function wache() {
  setInterval(() => {
    if (!wert('erinnern', true)) return;
    for (const e of faellig(8)) if (e.um <= Date.now() && !gezeigt.has(e.id)) { gezeigt.add(e.id); toast(`${e.titel}${e.text ? ` · ${e.text}` : ''}`, { ms: 12000 }); if (!wert('push') && globalThis.Notification?.permission === 'granted') navigator.serviceWorker?.ready.then((r) => r.showNotification(e.titel, { body: e.text, tag: e.id, icon: 'icons/icon-192.png' })).catch(() => {}); }
  }, 20000);
  /* Verschickt den Plan nur, wenn sich etwas geändert hat. Alle zehn Minuten auch ohne Eintrag, weil sich der Stundenplan ändern kann */
  let t = 0, alt = ''; const sieh = async () => { if (!pushAn() || document.hidden) return; const p = await plan(), n = JSON.stringify(p); if (n === alt) return; alt = n; workerRuf('push/plan', p).catch(() => { alt = ''; }); };
  beiAenderung(() => { clearTimeout(t); t = setTimeout(sieh, 8000); }); setTimeout(sieh, 15000); setInterval(sieh, 6e5);
}
const pushAn = () => { try { return konto() && localStorage.getItem('tagwerk.push') === '1'; } catch { return false; } };
/* Der Morgenbericht steht vorn, damit ihn die Grenze des Workers von 80 Einträgen nie trifft */
const plan = async () => { const d = (await cacheHole('ferien:DE-BY'))?.d, frei = [...(d?.ferien || []), ...(d?.feiertage || [])].map((x) => [x.von, x.bis]), M = await Promise.all([kalenderCache(), wetterCache().catch(() => null)]).then(([k, w]) => morgens(k, w)).catch(() => []); return { erinnerungen: [...M, ...faellig(9)].slice(0, 80).map(({ id, um, titel, text }) => ({ id, um, titel, text })), bus: wert('busPush', false) ? (wert('bus', {}).fenster || []).map((f) => ({ stop: f.stop, linie: f.linie, richtung: f.richtung, tage: f.tage, ziele: f.ziele || [], name: f.stopName, frei: f.schule ? frei : [] })) : [], ab: wert('busPushAb', 3) }; };
export const pushPlan = async () => workerRuf('push/plan', await plan());
export const pushStatus = () => ({ kann: 'PushManager' in window && 'serviceWorker' in navigator, an: pushAn(), erlaubt: globalThis.Notification?.permission });
export async function pushEin() {
  const st = await workerStand(true); if (!st?.push) throw { msg: 'Mitteilungen sind noch nicht eingerichtet. Die Schritte stehen unter Einstellungen, Verbindungen.' };
  if ((await Notification.requestPermission()) !== 'granted') throw { msg: 'Mitteilungen sind für diese Seite nicht erlaubt.' };
  const r = await navigator.serviceWorker.ready, key = Uint8Array.from(atob(st.push.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const abo = (await r.pushManager.getSubscription()) || (await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
  await workerRuf('push/an', { abo: abo.toJSON() }); localStorage.setItem('tagwerk.push', '1'); await pushPlan();
}
export async function pushAus() { localStorage.removeItem('tagwerk.push'); const s = await (await navigator.serviceWorker.ready).pushManager.getSubscription(); if (s) { await workerRuf('push/aus', { endpoint: s.endpoint }).catch(() => {}); await s.unsubscribe(); } }
export { minuten, abstand, setWert };
