/* Standort des Geräts. Fragt erst nach einem Tipp, merkt sich die Erlaubnis nur auf diesem Gerät.
   Der genaue Ort bleibt hier: das Wetter bekommt ihn auf etwa 1 km gerundet, die nächste Haltestelle wird auf dem Gerät ausgerechnet. */
import { useState, useEffect } from '../lib/preact.js';
import { useQuelle, json, wetter } from './quellen.js';
import { cacheHole, wert, setWert } from './store.js';
import { opt, setOpt } from './anpassen.js';
const K = 'tagwerk.standort', lies = () => { try { return JSON.parse(localStorage.getItem(K)) || {}; } catch { return {}; } }, merk = (o) => { try { localStorage.setItem(K, JSON.stringify(o)); } catch {} };
export const standort = { an: !!lies().an, pos: null, grob: null, fehler: '', laedt: false };
{ const g = lies().grob; if (standort.an && g && Date.now() - g.zeit < 36e5) standort.grob = g; }
const hoerer = new Set(), melde = () => hoerer.forEach((f) => f());
export const meter = (a, b) => { const R = Math.PI / 180, x = Math.sin(((b.lat - a.lat) * R) / 2) ** 2 + Math.cos(a.lat * R) * Math.cos(b.lat * R) * Math.sin(((b.lon - a.lon) * R) / 2) ** 2; return 12742000 * Math.asin(Math.sqrt(x)); };
let zuletzt = 0;
function hol(zwang) {
  if (!standort.an || standort.laedt || (!zwang && Date.now() - zuletzt < 60000)) return; if (!navigator.geolocation) { standort.fehler = 'Dieser Browser kennt keinen Standort.'; return melde(); }
  standort.laedt = true; zuletzt = Date.now(); melde();
  navigator.geolocation.getCurrentPosition((p) => {
    const q = { lat: p.coords.latitude, lon: p.coords.longitude, genau: p.coords.accuracy, zeit: Date.now() }; Object.assign(standort, { pos: q, laedt: false, fehler: '' });
    if (!standort.grob || meter(standort.grob, q) > 1200) standort.grob = { lat: +q.lat.toFixed(2), lon: +q.lon.toFixed(2) }; standort.grob.zeit = Date.now(); merk({ an: true, grob: standort.grob }); melde();
  }, (e) => { standort.laedt = false; standort.fehler = e.code === 1 ? 'Der Standort ist für diese Seite gesperrt. Erlaube ihn in den Einstellungen deines Browsers oder Handys.' : 'Der Standort ließ sich gerade nicht bestimmen.'; if (e.code === 1) { standort.pos = null; standort.grob = null; } melde(); }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 45000 });
}
/* Für den Knopf „Alles neu laden“: wartet, bis der neue Ort da ist */
export const standortNeu = async () => { hol(true); while (standort.laedt) await new Promise((r) => setTimeout(r, 200)); if (standort.fehler) throw { msg: standort.fehler }; };
/* k: nur 'wetter' oder nur 'bus' umstellen, sonst beides */
export function standortAn(k) { standort.an = true; merk({ ...lies(), an: true }); for (const x of ['wetter', 'bus']) if ((!k || k === x) && !opt(x).gps) setOpt(x, { gps: true }); hol(true); }
export function standortAus() { Object.assign(standort, { an: false, pos: null, grob: null, fehler: '' }); merk({ an: false }); melde(); }
let wartet = false;
export function useStandort() {
  const [, s] = useState(0);
  useEffect(() => { const f = () => s((x) => x + 1); hoerer.add(f); hol(); const t = setInterval(() => !document.hidden && hol(), 120000), v = () => !document.hidden && hol(); document.addEventListener('visibilitychange', v); return () => { hoerer.delete(f); clearInterval(t); document.removeEventListener('visibilitychange', v); }; }, []);
  /* Schon früher erlaubt: ohne Nachfrage einschalten, außer jemand hat ihn hier ausgeschaltet */
  useEffect(() => { if (standort.an || wartet || lies().an === false) return; wartet = true; navigator.permissions?.query({ name: 'geolocation' }).then((p) => { if (p.state === 'granted') { standort.an = true; merk({ an: true }); hol(true); } }).catch(() => {}); }, []);
  return standort;
}

/* ---------- Ort für das Wetter: Standort, sonst der gewählte Ort ---------- */
export const ortWaehlen = (o) => { setWert('ort', o); setOpt('wetter', { gps: false }); };
const MOTIS = 'https://api.transitous.org/api/';
async function ortsname(g) { const l = await json(`${MOTIS}v1/reverse-geocode?place=${g.lat},${g.lon}&language=de`); for (const x of l) { const a = (x.areas || []).filter((q) => q.adminLevel >= 6 && q.adminLevel <= 8).sort((p, q) => q.adminLevel - p.adminLevel); const n = (x.areas || []).find((q) => q.default)?.name || a[0]?.name; if (n) return n; } throw { msg: 'kein Ort' }; }
export function useWetterOrt() {
  const s = useStandort(), g = s.an && opt('wetter').gps ? s.grob : null, n = useQuelle(g ? `ortsname:${g.lat},${g.lon}` : null, () => ortsname(g), { alle: 6048e2 });
  return g ? { lat: g.lat, lon: g.lon, name: n.d || 'Dein Standort', gps: true } : wert('ort', null);
}

let wkey = '';      // zuletzt benutzter Ort, für die Mitteilung am Morgen
export const wetterCache = async () => (wkey && (await cacheHole(wkey))?.d) || null;
export const useWetter = () => { const o = useWetterOrt(), q = useQuelle(o ? `wetter:${o.lat},${o.lon}` : null, () => wetter(o), { alle: 900, titel: 'Wetter' }); if (o) wkey = `wetter:${o.lat},${o.lon}`; return { ...q, d: jetzigesWetter(q) }; };
/* Ist der Wetterdienst nicht erreichbar, gilt die gespeicherte Vorhersage für die jetzige Stunde, nicht der alte Messwert */
function jetzigesWetter({ d: w, zeit }) {
  if (!w) return w; const t = new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Berlin' }).replace(' ', 'T'), W = { ...w, warnungen: w.warnungen.filter((x) => !x.b || +new Date(x.b) > Date.now()) }; if (Date.now() - zeit < 3e6) return W;
  const h = w.hourly, i = h.time.findIndex((x) => x.slice(0, 13) === t.slice(0, 13)), j = w.daily.time.indexOf(t.slice(0, 10)), k = w.minutely_15?.time.findIndex((x) => x > t.slice(0, 16)); if (i < 0 || j < 0) return null;
  return { ...W, alt: zeit, current: { ...w.current, time: h.time[i], temperature_2m: h.temperature_2m[i], weather_code: h.weather_code[i], is_day: h.is_day[i], apparent_temperature: null }, daily: Object.fromEntries(Object.entries(w.daily).map(([n, l]) => [n, l.slice(j)])), minutely_15: k >= 0 ? { time: w.minutely_15.time.slice(k), precipitation: w.minutely_15.precipitation.slice(k) } : null };
}

/* ---------- Haltestellen der eigenen Linie, aus dem Fahrplan von Transitous. Damit lässt sich die nächste hier ausrechnen ---------- */
const kennung = (id) => (String(id).match(/de:\d+:\d+/) || [])[0];
const nahe = async (p) => (await json(`https://www.mvg.de/api/bgw-pt/v3/stations/nearby?latitude=${p.lat.toFixed(3)}&longitude=${p.lon.toFixed(3)}`)).map((x) => ({ id: x.globalId, name: x.name, lat: x.latitude, lon: x.longitude }));
async function linienweg(linie, saat) {
  const H = new Map(), nimm = (x) => { const id = kennung(x?.stopId); if (!id) return; const h = H.get(id) || { id, name: x.name, n: 0, lat: 0, lon: 0 }; h.lat = (h.lat * h.n + x.lat) / (h.n + 1); h.lon = (h.lon * h.n + x.lon) / (h.n + 1); h.n++; H.set(id, h); };
  for (const s of saat) {
    let l; try { l = (await json(`${MOTIS}v5/stoptimes?stopId=${encodeURIComponent(`de-DELFI_${s}:0:1`)}&n=80&radius=200`, { ms: 15000 })).stopTimes || []; } catch { continue; }
    const T = new Map(); for (const x of l) if (String(x.displayName || x.routeShortName) === linie) { const k = `${x.directionId}|${x.tripFrom?.name}|${x.tripTo?.name}`; if (!T.has(k)) T.set(k, x.tripId); }
    for (const id of [...T.values()].slice(0, 6)) try { for (const g of (await json(`${MOTIS}v5/trip?tripId=${encodeURIComponent(id)}`, { ms: 15000 })).legs || []) if (String(g.displayName || g.routeShortName) === linie) [g.from, ...(g.intermediateStops || []), g.to].forEach(nimm); } catch {}
    if (H.size) return [...H.values()].map(({ n, ...h }) => h);
  }
  throw { msg: 'Die Haltestellen der Linie sind gerade nicht erreichbar.' };
}
export const nahLinie = () => String(opt('bus').linie ?? (wert('bus', {}).fenster || [])[0]?.linie ?? '').trim();
/* Die nächsten Haltestellen: [{ id, name, m }], nach Entfernung */
export function useNahe(an) {
  const s = useStandort(), p = an && s.an ? s.pos : null, linie = nahLinie(), F = (wert('bus', {}).fenster || []).filter((f) => f.linie === linie && f.stop).map((f) => f.stop), weg = useQuelle(p && linie ? `linie:${linie}:${F.join()}` : null, async () => linienweg(linie, [...new Set([...F, ...(await nahe(p).catch(() => [])).slice(0, 4).map((h) => h.id)])]), { alle: 3 * 86400 });
  const g = p && `${p.lat.toFixed(3)},${p.lon.toFixed(3)}`, alle = useQuelle(p && !linie ? `nahe:${g}` : null, () => nahe(p), { alle: 86400 }), q = linie ? weg : alle;
  return { s, linie, q, l: p && q.d ? q.d.map((h) => ({ ...h, m: meter(p, h) })).sort((a, b) => a.m - b.m).slice(0, 3) : [] };
}
