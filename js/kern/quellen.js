/* Live-Daten aus dem Internet. Jede Quelle wird zwischengespeichert, regelmäßig und beim Zurückkehren zur Seite erneuert. */
import { useState, useEffect, useRef } from '../lib/preact.js';
import { cacheHole, cacheSetze, cacheWeg } from './store.js';
import { workerStand, workerRuf, worker } from './ki.js';
import { iso, uhr, datum, plus, heute, montag, wtag } from './zeit.js';

export const quellen = new Map();            // für die Übersicht in den Einstellungen: name -> { ok, zeit, fehler, titel }
const mem = new Map(), wartet = new Map();
/* Für den Knopf „Alles neu laden“ (neuladen.js): jede Quelle, die seit dem Öffnen gebraucht wurde, und die gerade sichtbaren. Was vor „ab“ geladen wurde, gilt danach als alt */
const gesehen = new Map(), offen = new Map(); let ab = 0;
async function holen(key, f) { return wartet.get(key) || (() => { const p = f().finally(() => wartet.delete(key)); wartet.set(key, p); return p; })(); }

/* Eine Antwort zählt nur, wenn das Nötigste darin steht. Sonst bliebe etwas Kaputtes gespeichert und die Seite auch nach dem Neuladen hängen */
const L_ = Array.isArray, PRUEF = { wetter: (d) => L_(d.hourly?.time) && L_(d.hourly.temperature_2m) && L_(d.hourly.precipitation_probability) && L_(d.hourly.weather_code) && L_(d.daily?.time) && ['sunrise', 'sunset', 'weather_code', 'temperature_2m_min', 'temperature_2m_max'].every((k) => L_(d.daily[k])) && Number.isFinite(d.current?.temperature_2m) && L_(d.warnungen), ferien: (d) => L_(d.ferien) && L_(d.feiertage), untis: (d) => L_(d) && d.every((x) => x.tag && x.t), abos: (d) => L_(d) && d.every((x) => x.tag && x.t), bfv: (d) => L_(d.spiele) && L_(d.tabelle), bus: L_, alle: L_, news: (d) => L_(d) && d.every((x) => x.t), stoerungen: L_, feeds: L_, post: L_, kanaele: L_ };
const heil = (key, d) => { const p = PRUEF[key.split(':')[0]]; try { return !p || !!p(d); } catch { return false; } }, sicher = (key, d) => { if (!heil(key, d)) throw { msg: 'unvollständige Antwort' }; return d; };

/* key: eindeutiger Name (null = aus), alle: Abstand in Sekunden */
export function useQuelle(key, f, { alle = 900, titel } = {}) {
  const [, s] = useState(0), r = useRef({}), mal = () => s((x) => x + 1);
  if (r.current.key !== key) r.current = { key, laedt: !!key, ...(mem.get(key) || {}) };
  useEffect(() => {
    if (!key) return; const e = r.current; let da = true;
    const hol = async (zwang) => {
      if (!zwang && e.zeit && Date.now() - e.zeit < alle * 1000 && (e.zeit >= ab || alle > 172800)) { if (e.laedt) { e.laedt = false; if (da) mal(); } return; }
      e.laedt = true; mal();
      try { const d = sicher(key, await holen(key, f)); Object.assign(e, { d, zeit: Date.now(), fehler: '' }); mem.set(key, { d, zeit: e.zeit }); cacheSetze(key, { d, zeit: e.zeit }); if (titel) quellen.set(titel, { ok: true, zeit: e.zeit }); } catch (x) { e.fehler = x?.msg || 'nicht erreichbar'; e.code = x?.code; if (titel) quellen.set(titel, { ok: false, zeit: Date.now(), fehler: e.fehler }); }
      e.laedt = false; if (da) mal();
    };
    e.neu = () => hol(true); gesehen.set(key, { f, titel, alle }); const M = offen.get(key) || new Set(); offen.set(key, M); M.add(e.neu);
    (async () => { if (!e.zeit) { let c = await cacheHole(key); if (c && !heil(key, c.d)) { cacheWeg(key); c = null; } if (c && !e.zeit) { Object.assign(e, c); if (da) mal(); } } hol(); })();
    const t = setInterval(() => { if (!document.hidden) hol(); }, Math.min(alle, 60) * 1000), v = () => { if (!document.hidden) hol(); };
    document.addEventListener('visibilitychange', v); addEventListener('online', v);
    return () => { da = false; M.delete(e.neu); clearInterval(t); document.removeEventListener('visibilitychange', v); removeEventListener('online', v); };
  }, [key, alle]);
  return r.current;
}
export const allesAlt = () => { ab = Date.now(); };
/* Lädt alles Gesehene neu. Haltestellen einer Linie und Ortsnamen ändern sich kaum und bleiben. Ergebnis: [{ key, titel, ok, fehler }] */
export const quellenNeu = () => Promise.all([...gesehen].filter(([, q]) => q.alle <= 172800).map(async ([key, { f, titel }]) => {
  offen.get(key)?.forEach((n) => n()); let r; try { const d = sicher(key, await holen(key, f)), zeit = Date.now(); mem.set(key, { d, zeit }); cacheSetze(key, { d, zeit }); r = { ok: true, zeit }; } catch (x) { r = { ok: false, zeit: Date.now(), fehler: x?.msg || 'nicht erreichbar' }; }
  if (titel) quellen.set(titel, r); return { key, titel, ...r };
}));
export async function json(url, o = {}) {
  let r; try { r = await fetch(url, { signal: AbortSignal.timeout(o.ms || 15000), ...(Date.now() - ab < 30000 && { cache: 'no-cache' }) }); } catch { throw { code: 'offline', msg: navigator.onLine === false ? 'offline' : 'nicht erreichbar' }; }
  if (!r.ok) throw { status: r.status, msg: 'nicht erreichbar' }; return r.json();
}
const mitWorker = async () => (await workerStand()).version >= 2;
export const workerNeu = () => worker.stand?.version >= 2;

/* ---------- Wetter: Open-Meteo, Warnungen: Deutscher Wetterdienst über Bright Sky ---------- */
export async function wetter({ lat, lon }) {
  const [w, l, a] = await Promise.all([
    json(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&timezone=Europe%2FBerlin&forecast_days=8&current=temperature_2m,apparent_temperature,weather_code,is_day,wind_speed_10m,wind_gusts_10m,relative_humidity_2m,precipitation&hourly=temperature_2m,precipitation_probability,precipitation,weather_code,is_day&minutely_15=precipitation&forecast_minutely_15=12&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_probability_max,precipitation_sum,uv_index_max,wind_gusts_10m_max`),
    json(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=european_aqi,uv_index,grass_pollen,birch_pollen,alder_pollen,ragweed_pollen`).catch(() => null),
    json(`https://api.brightsky.dev/alerts?lat=${lat}&lon=${lon}`).catch(() => null),
  ]);
  return { ...w, luft: l?.current || null, warnungen: (a?.alerts || []).map((x) => ({ t: x.headline_de, x: x.description_de, v: x.onset || x.effective, b: x.expires, s: x.severity, i: x.instruction_de })) };
}
export const ortSuche = async (q) => ((await json(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=de`)).results || []).map((r) => ({ name: r.name, zusatz: [r.admin3, r.admin1].filter(Boolean).join(', '), lat: +r.latitude.toFixed(3), lon: +r.longitude.toFixed(3) }));
const WC = [[[0], 'Klar', 'sun', 'moon'], [[1], 'Meist klar', 'sun', 'moon'], [[2], 'Teils bewölkt', 'cloud-sun', 'cloud-moon'], [[3], 'Bedeckt', 'cloud'], [[45, 48], 'Nebel', 'cloud-fog'], [[51, 53, 55, 56, 57], 'Nieselregen', 'cloud-drizzle'], [[61, 63, 65, 66, 67, 80, 81, 82], 'Regen', 'cloud-rain'], [[71, 73, 75, 77, 85, 86], 'Schnee', 'cloud-snow'], [[95, 96, 99], 'Gewitter', 'cloud-lightning']];
export const wcode = (c, tag = 1) => { const w = WC.find((x) => x[0].includes(c)) || WC[3]; return { t: w[1], i: tag ? w[2] : w[3] || w[2] }; };

/* ---------- Bus und Bahn. Echtzeit: MVV-Auskunft über den Worker, sonst MVG; Ersatz: Soll-Fahrplan von Transitous ---------- */
const abf = (x) => ({ ...x, min: Math.round((new Date(x.echt) - Date.now()) / 60000), spaet: Math.round((new Date(x.echt) - new Date(x.soll)) / 60000) });
async function mvv(stop, um) {
  const d = um || new Date(), j = await workerRuf('hole', { url: `https://efa.mvv-muenchen.de/ng/XML_DM_REQUEST?outputFormat=rapidJSON&language=de&type_dm=any&name_dm=${encodeURIComponent(stop)}&mode=direct&useRealtime=1&depType=stopEvents&limit=30&itdDate=${iso(d).replace(/-/g, '')}&itdTime=${uhr(d).replace(':', '')}`, als: 'json' }, { ms: 12000 });
  return (j.stopEvents || []).map((e) => ({ linie: e.transportation?.number || e.transportation?.disassembledName, ziel: e.transportation?.destination?.name || '', soll: e.departureTimePlanned, echt: e.departureTimeEstimated || e.departureTimePlanned, live: !!(e.isRealtimeControlled || e.departureTimeEstimated), ausfall: !!e.isCancelled || (e.realtimeStatus || []).some((x) => /CANCEL/i.test(x)), info: (e.infos || []).map((i) => i.infoLinks?.[0]?.urlText || i.infoLinks?.[0]?.subtitle).filter(Boolean)[0], voll: { EMPTY: 'fast leer', MANY_SEATS: 'viele freie Plätze', FEW_SEATS: 'wenige freie Plätze', STANDING_ONLY: 'nur Stehplätze', CRUSHED_STANDING_ONLY: 'sehr voll', FULL: 'voll' }[e.location?.properties?.occupancy] || '', quelle: 'MVV' }));
}
async function mvg(stop, um) {
  const v = um ? Math.max(0, Math.round((um - Date.now()) / 60000)) : 0;
  return (await json(`https://www.mvg.de/api/bgw-pt/v3/departures?globalId=${encodeURIComponent(stop)}&limit=40&offsetInMinutes=${v}&transportTypes=UBAHN,REGIONAL_BUS,BUS,TRAM,SBAHN`, { ms: 9000 })).map((x) => ({ linie: x.label, ziel: x.destination, soll: new Date(x.plannedDepartureTime).toISOString(), echt: new Date(x.realtimeDepartureTime || x.plannedDepartureTime).toISOString(), live: !!x.realtime, ausfall: !!x.cancelled, info: x.messages?.[0], gleis: x.platform, quelle: 'MVG' }));
}
async function transitous(stop, um) {
  const q = await json(`https://api.transitous.org/api/v5/stoptimes?stopId=${encodeURIComponent('de-DELFI_' + stop + ':0:1')}&n=30&radius=120&time=${(um || new Date()).toISOString()}`, { ms: 12000 });
  return (q.stopTimes || []).map((x) => ({ linie: x.displayName || x.routeShortName, ziel: x.headsign, soll: x.place.scheduledDeparture, echt: x.place.departure || x.place.scheduledDeparture, live: !!x.realTime, ausfall: !!(x.cancelled || x.place.cancelled), quelle: 'Fahrplan' }));
}
export async function abfahrten(stop, um) {
  const w = []; if (await mitWorker()) w.push(mvv); w.push(mvg, transitous); let e;
  for (const f of w) try { const l = (await f(stop, um)).filter((x) => x.linie && !Number.isNaN(+new Date(x.echt))).map((x) => ({ ...x, linie: String(x.linie), ziel: String(x.ziel || '') })); if (l.length) return l; e = null; } catch (x) { e = x; }
  if (e) throw { msg: 'Abfahrten nicht erreichbar' }; return [];
}
export { abf };
export const haltSuche = async (q) => (await json(`https://www.mvg.de/api/bgw-pt/v3/locations?query=${encodeURIComponent(q)}&locationTypes=STATION`)).filter((x) => x.type === 'STATION').slice(0, 8).map((x) => ({ id: x.globalId, name: x.name, ort: x.place }));
export const stoerungen = async () => (await json('https://www.mvg.de/api/bgw-pt/v3/messages')).map((m) => ({ t: m.title, x: String(m.description || '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&'), linien: [...new Set((m.lines || []).map((l) => l.label))], von: m.validFrom, bis: m.validTo, art: m.type }));

/* ---------- Fußball: Bayerischer Fußball-Verband und Bundesliga (OpenLigaDB) ---------- */
const BFV = 'https://widget-prod.bfv.de/api/service/widget/v1/';
export async function bfv(team) {
  const m = (await json(BFV + `team/${team}/matches`)).data, t = await json(BFV + `competition/${m.team.compoundId}/table`).catch(() => null);
  return { team: { id: m.team.permanentId, name: m.team.name, art: m.team.typeName, liga: m.team.competitionName }, tabelle: (t?.data?.table || []).map((x) => ({ p: x.position, n: x.team.name, id: x.team.permanentId, sp: x.matches, s: x.matchesWon, u: x.matchesDrawn, v: x.matchesLost, d: x.goalsDiff, pk: x.points })),
    spiele: m.matches.filter((x) => x.kickoffDate).map((x) => { const [d, mo, y] = x.kickoffDate.split('.'); const heim = x.homeTeamPermanentId === m.team.permanentId; const [a, b] = (x.result || '').split(':').map((q) => parseInt(q, 10)); return { id: x.matchId, tag: `${y}-${mo}-${d}`, zeit: x.kickoffTime || '', heim: x.homeTeamName, gast: x.guestTeamName, daheim: heim, erg: Number.isFinite(a) && Number.isFinite(b) ? [a, b] : null, art: x.competitionType, wett: x.competitionName }; }).sort((a, b) => (a.tag + a.zeit < b.tag + b.zeit ? -1 : 1)) };
}
/* Nimmt eine Adresse von bfv.de oder eine Kennung und liefert die Mannschaftskennung */
export const bfvId = (t) => (String(t).match(/\b[0-9A-Z]{32}\b/) || [])[0] || '';
export const bundesliga = async () => { const y = +heute().slice(0, 4) - (+heute().slice(5, 7) < 7 ? 1 : 0), [t, s] = await Promise.all([json(`https://api.openligadb.de/getbltable/bl1/${y}`), json('https://api.openligadb.de/getmatchdata/bl1')]); return { tabelle: t.map((x, i) => ({ p: i + 1, n: x.shortName || x.teamName, sp: x.matches, d: x.goalDiff, pk: x.points })), spiele: s.map((x) => ({ zeit: x.matchDateTime, h: x.team1.shortName, g: x.team2.shortName, e: (x.matchResults.find((r) => r.resultTypeID === 2) || x.matchResults.at(-1) || null), fertig: x.matchIsFinished })), tag: s[0]?.group?.groupName }; };

/* ---------- Kalender-Abos (WebUntis, Google, Apple …) über den Worker ---------- */
const icsZeit = (v, p = '') => {
  if (/VALUE=DATE(;|$|:)/.test(p + ';') || /^\d{8}$/.test(v)) return { tag: `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}`, zeit: '' };
  const m = v.match(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)?(Z)?/); if (!m) return null;
  if (m[7]) { const d = new Date(Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5])); return { tag: iso(d), zeit: uhr(d) }; }
  /* Andere Zeitzone: so lange verschieben, bis die Uhrzeit dort stimmt */
  const zone = p.match(/TZID="?([^";:]+)/)?.[1]; if (zone && /^[A-Z][a-z]+\/\w/.test(zone) && zone !== Intl.DateTimeFormat().resolvedOptions().timeZone) try { const soll = Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5]), dort = (t) => { const q = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(t).map((x) => [x.type, +x.value])); return Date.UTC(q.year, q.month - 1, q.day, q.hour, q.minute); }; let t = soll; for (let i = 0; i < 2; i++) t += soll - dort(t); return { tag: iso(new Date(t)), zeit: uhr(new Date(t)) }; } catch {}
  return { tag: `${m[1]}-${m[2]}-${m[3]}`, zeit: `${m[4]}:${m[5]}` };
};
const icsText = (v) => v.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');
export function ics(t, von = plus(heute(), -45), bis = plus(heute(), 400)) {
  const L = t.replace(/\r/g, '').replace(/\n[ \t]/g, '').split('\n'), aus = [], aend = new Map(); let e = null;
  const ev = [];
  for (const l of L) {
    if (l === 'BEGIN:VEVENT') { e = { ex: [] }; continue; } if (l === 'END:VEVENT') { if (e?.s) ev.push(e); e = null; continue; } if (!e) continue;
    if (l === 'BEGIN:VALARM') e.al = 1; else if (l === 'END:VALARM') e.al = 0; if (e.al) continue;      // die Erinnerung hat einen eigenen Titel, der gehört nicht zum Termin
    const i = l.indexOf(':'), k = l.slice(0, i), v = l.slice(i + 1), [n, ...pp] = k.split(';'), p = pp.join(';');
    if (n === 'DTSTART') e.s = icsZeit(v, p); else if (n === 'DTEND') e.e = icsZeit(v, p); else if (n === 'SUMMARY') e.t = icsText(v); else if (n === 'LOCATION') e.ort = icsText(v); else if (n === 'DESCRIPTION') e.x = icsText(v); else if (n === 'UID') e.id = v; else if (n === 'RRULE') e.r = Object.fromEntries(v.split(';').map((q) => q.split('='))); else if (n === 'EXDATE') v.split(',').forEach((q) => { const z = icsZeit(q, p); if (z) e.ex.push(z.tag); }); else if (n === 'STATUS') e.st = v; else if (n === 'RECURRENCE-ID') e.rid = icsZeit(v, p)?.tag; else if (n === 'CATEGORIES') e.kat = icsText(v);
  }
  for (const x of ev) if (x.rid) aend.set(x.id + x.rid, 1);
  const add = (x, tag) => { if (tag < von || tag > bis) return; const tage = x.e ? Math.round((datum(x.e.tag) - datum(x.s.tag)) / 864e5) : 0; aus.push({ id: (x.id || x.t) + tag + x.s.zeit, t: x.t || 'Termin', tag, bisTag: x.s.zeit ? plus(tag, tage) : plus(tag, Math.max(0, tage - 1)), von: x.s.zeit, bis: x.e?.zeit || '', ort: x.ort || '', x: x.x || '', weg: x.st === 'CANCELLED', kat: x.kat || '' }); };
  const BY = { MO: 0, TU: 1, WE: 2, TH: 3, FR: 4, SA: 5, SU: 6 };
  for (const x of ev) {
    if (!x.r || x.rid) { add(x, x.s.tag); continue; }
    const iv = +(x.r.INTERVAL || 1), end = x.r.UNTIL ? icsZeit(x.r.UNTIL)?.tag || bis : bis, max = x.r.COUNT ? +x.r.COUNT : 1e9, wt = (x.r.BYDAY || '').split(',').map((q) => BY[q.slice(-2)]).filter((q) => q !== undefined); let n = 0;
    const nimm = (tag) => { if (tag < x.s.tag || tag > end || n >= max) return; n++; if (!x.ex.includes(tag) && !aend.has(x.id + tag)) add(x, tag); };
    for (let i = 0, g = 0; g < 4000 && n < max; i += iv, g++) {
      if (x.r.FREQ === 'DAILY') { const d = plus(x.s.tag, i); if (d > end || d > bis) break; if (!wt.length || wt.includes(wtag(d))) nimm(d); } else if (x.r.FREQ === 'WEEKLY') { const m = plus(montag(x.s.tag), 7 * i); if (m > end || m > bis) break; (wt.length ? [...wt].sort() : [(datum(x.s.tag).getDay() + 6) % 7]).forEach((q) => nimm(plus(m, q))); } else if (x.r.FREQ === 'MONTHLY' || x.r.FREQ === 'YEARLY') { const d = datum(x.s.tag), tagImMonat = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + i * (x.r.FREQ === 'YEARLY' ? 12 : 1)); const o = x.r.BYDAY?.match(/^(-?\d)(\w\w)$/); let t2; if (o) { const w = BY[o[2]], a = Array.from({ length: 31 }, (_, k) => new Date(d.getFullYear(), d.getMonth(), k + 1)).filter((q) => q.getMonth() === d.getMonth() && (q.getDay() + 6) % 7 === w); t2 = a.at(+o[1] > 0 ? +o[1] - 1 : +o[1]); } else { t2 = new Date(d.getFullYear(), d.getMonth(), tagImMonat); if (t2.getMonth() !== d.getMonth()) continue; } if (!t2) continue; const s = iso(t2); if (s > end || s > bis) break; nimm(s); } else break;
    }
  }
  return aus.sort((a, b) => (a.tag + a.von < b.tag + b.von ? -1 : 1));
}
export async function kalenderAbo(url) {
  if (!(await mitWorker())) throw { code: 'worker', msg: 'Dein Server ist gerade nicht erreichbar' };
  const j = await workerRuf('hole', { url: url.replace(/^webcals?:/i, 'https:'), als: 'text' }); if (!/BEGIN:VCALENDAR/.test(j.text || '')) throw { msg: 'Unter der Adresse liegt kein Kalender.' };
  return ics(j.text);
}
/* Stundenplan über den Zugang der Untis-App. Der Schlüssel liegt nur im Worker */
export const untisApp = async () => { if (!(await mitWorker())) throw { code: 'worker', msg: 'Dein Server ist gerade nicht erreichbar' }; return (await workerRuf('untis', {})).stunden; };
export async function ferien(land = 'DE-BY') { const v = plus(heute(), -30), b = plus(heute(), 420), u = (x) => json(`https://openholidaysapi.org/${x}?countryIsoCode=DE&subdivisionCode=${land}&languageIsoCode=DE&validFrom=${v}&validTo=${b}`), [s, f] = await Promise.all([u('SchoolHolidays'), u('PublicHolidays')]); const m = (l) => l.map((x) => ({ t: x.name[0].text, von: x.startDate, bis: x.endDate })); return { ferien: m(s), feiertage: m(f) }; }

/* ---------- Nachrichten, Kanäle, Trends ---------- */
export function rss(t) {
  const d = new DOMParser().parseFromString(t, 'text/xml'), g = (e, n) => e.getElementsByTagName(n)[0]?.textContent?.trim() || '';
  return { titel: g(d, 'title'), eintraege: [...d.querySelectorAll('item, entry')].slice(0, 30).map((e) => ({ t: g(e, 'title'), x: g(e, 'description').replace(/<[^>]+>/g, '').trim() || g(e, 'media:description'), url: g(e, 'link') || e.querySelector('link')?.getAttribute('href') || '', zeit: g(e, 'pubDate') || g(e, 'published') || g(e, 'updated'), vid: g(e, 'yt:videoId'), bild: e.getElementsByTagName('media:thumbnail')[0]?.getAttribute('url') || '', aufrufe: +(e.getElementsByTagName('media:statistics')[0]?.getAttribute('views') || 0), wer: g(e, 'author') && (e.querySelector('author name')?.textContent || ''), verkehr: g(e, 'ht:approx_traffic') })) };
}
/* Öffentliche Feeds: über den Worker, sonst über den Gratisdienst rss2json (nur für öffentliche Adressen) */
export async function feed(url) {
  if (await mitWorker()) try { return rss((await workerRuf('hole', { url, als: 'text' })).text); } catch {}
  const j = await json('https://api.rss2json.com/v1/api.json?rss_url=' + encodeURIComponent(url)); if (j.status !== 'ok') throw { msg: 'nicht erreichbar' };
  return { titel: j.feed.title, eintraege: j.items.map((e) => ({ t: e.title, x: (e.description || '').replace(/<[^>]+>/g, '').trim(), url: e.link, zeit: e.pubDate?.replace(' ', 'T') + 'Z', vid: (e.guid || '').match(/yt:video:(.+)/)?.[1] || '', bild: e.thumbnail || e.enclosure?.link || '', wer: e.author })) };
}
export async function nachrichten() {
  if (await mitWorker()) try { const j = await workerRuf('hole', { url: 'https://www.tagesschau.de/api2u/homepage/', als: 'json' }); const l = (j.news || []).filter((n) => n.title && n.content?.length).map((n) => ({ t: n.title, o: n.topline, x: n.firstSentence, zeit: n.date, bild: n.teaserImage?.imageVariants?.['16x9-512'], art: n.content.filter((c) => c.type === 'text' || c.type === 'headline').map((c) => c.value.replace(/<h2>(.*?)<\/h2>/g, '## $1').replace(/<br\s*\/?>/g, '\n').replace(/<\/?strong>/g, '**').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"')) })); if (l.length) return l.slice(0, 14); } catch {}
  return (await feed('https://www.tagesschau.de/index~rss2.xml')).eintraege.map((n) => ({ t: n.t, x: n.x, zeit: n.zeit, bild: n.bild, art: null })).slice(0, 14);
}
export async function trends() {
  const [g, m, b] = await Promise.all([feed('https://trends.google.com/trending/rss?geo=DE').catch(() => null), json('https://mastodon.social/api/v1/trends/tags?limit=12').catch(() => []), json('https://public.api.bsky.app/xrpc/app.bsky.unspecced.getTrendingTopics?limit=12').catch(() => ({ topics: [] }))]);
  if (!g && !m.length && !b.topics.length) throw { msg: 'nicht erreichbar' };
  return { google: g?.eintraege.map((x) => ({ t: x.t, n: x.verkehr })) || [], tags: m.map((x) => ({ t: '#' + x.name, n: x.history.reduce((s, h) => s + +h.uses, 0) })), bsky: b.topics.map((x) => ({ t: x.displayName || x.topic, x: x.description })) };
}
export const youtube = (pfad, p) => workerRuf('youtube', { pfad, p });

/* ---------- Nachschlagen: Wikipedia, Wiktionary, OpenAlex, MyMemory ---------- */
const WIKI = (s) => `https://${s}/w/api.php?format=json&formatversion=2&origin=*&`;
export const wikiSuche = async (q, n = 8, s = 'de.wikipedia.org') => ((await json(WIKI(s) + `action=query&generator=search&gsrsearch=${encodeURIComponent(q)}&gsrlimit=${n}&prop=extracts|pageimages|description&exintro=1&explaintext=1&exlimit=${n}&exchars=400&piprop=thumbnail&pithumbsize=240`)).query?.pages || []).sort((a, b) => a.index - b.index).map((p) => ({ t: p.title, x: p.extract || p.description || '', bild: p.thumbnail?.source, s }));
export const wikiText = async (titel, s = 'de.wikipedia.org', zeichen) => (await json(WIKI(s) + `action=query&prop=extracts|info&inprop=url&redirects=1&explaintext=1&exsectionformat=wiki${zeichen ? `&exchars=${zeichen}` : ''}&titles=${encodeURIComponent(titel)}`)).query?.pages?.[0];
export const wikiTag = async () => { const [y, m, d] = heute().split('-'); return json(`https://api.wikimedia.org/feed/v1/wikipedia/de/featured/${y}/${m}/${d}`); };
export async function studien(q, n = 8) {
  return (await json(`https://api.openalex.org/works?search=${encodeURIComponent(q)}&per-page=${n}&filter=has_abstract:true`)).results.map((w) => {
    const a = []; for (const [k, l] of Object.entries(w.abstract_inverted_index || {})) for (const i of l) a[i] = k;
    const au = (w.authorships || []).map((x) => x.author.display_name), nach = au.map((x) => { const p = x.split(' '); return `${p.at(-1)}, ${p.slice(0, -1).map((y) => y[0] + '.').join(' ')}`; }), q2 = w.primary_location?.source?.display_name, b = w.biblio || {};
    return { id: w.id, t: w.title, jahr: w.publication_year, au, quelle: q2, x: a.join(' '), zitiert: w.cited_by_count, doi: w.doi, frei: w.open_access?.oa_url, apa: `${nach.length > 20 ? nach.slice(0, 19).join(', ') + ', … ' + nach.at(-1) : nach.length > 1 ? nach.slice(0, -1).join(', ') + ' & ' + nach.at(-1) : nach[0] || 'o. V.'} (${w.publication_year}). ${w.title}.${q2 ? ` ${q2}` : ''}${b.volume ? `, ${b.volume}` : ''}${b.issue ? `(${b.issue})` : ''}${b.first_page ? `, ${b.first_page}${b.last_page && b.last_page !== b.first_page ? '–' + b.last_page : ''}` : ''}. ${w.doi || ''}`.trim() };
  });
}
/* Medizinische Studien aus Europe PMC, ohne Schlüssel. Gibt dieselbe Form zurück wie studien(). uebersicht: nur Arbeiten, die viele Studien zusammenfassen */
const ohneTags = (t) => new DOMParser().parseFromString(String(t || '').replace(/<\/?(h4|p|br)[^>]*>/gi, ' '), 'text/html').body.textContent.replace(/\s+/g, ' ').trim();
export async function pmc(q, n = 8, uebersicht) {
  const f = `(${q}) AND HAS_ABSTRACT:Y AND LANG:eng${uebersicht ? ' AND (PUB_TYPE:"systematic review" OR PUB_TYPE:"meta-analysis" OR PUB_TYPE:"review")' : ''}`, l = (await json(`https://www.ebi.ac.uk/europepmc/webservices/rest/search?format=json&resultType=core&pageSize=${n}&query=${encodeURIComponent(f)}`)).resultList?.result || [];
  return l.filter((w) => w.abstractText && w.title).map((w) => {
    const T = ohneTags(w.title).replace(/\.$/, ''), au = (w.authorList?.author || []).map((a) => a.fullName || a.collectiveName).filter(Boolean), nach = (w.authorList?.author || []).map((a) => (a.lastName ? `${a.lastName}, ${(a.initials || '').split('').map((x) => x + '.').join(' ')}` : a.collectiveName)).filter(Boolean), j = w.journalInfo || {}, z = j.journal?.title?.split(' : ')[0], art = (w.pubTypeList?.pubType || []).join(' ').toLowerCase();
    return { id: `${w.source}${w.id}`, t: T, jahr: +w.pubYear || '', au, quelle: z, x: ohneTags(w.abstractText), zitiert: w.citedByCount || 0, doi: w.doi && `https://doi.org/${w.doi}`, url: `https://europepmc.org/article/${w.source}/${w.id}`, frei: w.isOpenAccess === 'Y' && w.pmcid ? `https://europepmc.org/articles/${w.pmcid}` : '', typ: /meta-analysis/.test(art) ? 'Metaanalyse' : /systematic review/.test(art) ? 'Systematische Übersicht' : /review/.test(art) ? 'Übersicht' : /randomi/.test(art) ? 'Zufallsversuch' : 'Einzelstudie', apa: `${nach.length > 20 ? nach.slice(0, 19).join(', ') + ', … ' + nach.at(-1) : nach.length > 1 ? nach.slice(0, -1).join(', ') + ' & ' + nach.at(-1) : nach[0] || 'o. V.'} (${w.pubYear}). ${T}.${z ? ` ${z}` : ''}${j.volume ? `, ${j.volume}` : ''}${j.issue ? `(${j.issue})` : ''}${w.pageInfo ? `, ${w.pageInfo}` : ''}.${w.doi ? ` https://doi.org/${w.doi}` : ''}` };
  });
}
export const uebersetze = async (t, von, nach) => { const j = await json(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(t.slice(0, 480))}&langpair=${von}|${nach}`); if (+j.responseStatus !== 200) throw { msg: 'nicht erreichbar' }; return { t: j.responseData.translatedText, mehr: [...new Set((j.matches || []).map((m) => m.translation))].filter((x) => x && x !== j.responseData.translatedText).slice(0, 4) }; };

/* ---------- Musik ---------- */
export const radio = async (q) => (await json(`https://de1.api.radio-browser.info/json/stations/search?${q}&hidebroken=true&order=clickcount&reverse=true&limit=24`)).filter((s) => /^https:/.test(s.url_resolved)).map((s) => ({ id: s.stationuuid, n: s.name.trim(), url: s.url_resolved, tags: s.tags, bild: /^https:/.test(s.favicon) ? s.favicon : '' }));
export const itunes = async (q) => (await json(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&country=DE&media=music&entity=song&limit=20`)).results.map((x) => ({ id: x.trackId, t: x.trackName, wer: x.artistName, alb: x.collectionName, bild: x.artworkUrl100, hoer: x.previewUrl, sek: x.trackTimeMillis / 1000 }));

/* ---------- Garmin (persönlicher API-Schlüssel, liegt nur im Worker) ---------- */
export const garmin = (pfad, p) => workerRuf('garmin', { pfad, p });
