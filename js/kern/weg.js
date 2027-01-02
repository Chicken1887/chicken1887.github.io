/* Löschen: nimmt Anhänge mit, lässt sich kurz danach und 30 Tage lang unter „Zuletzt gelöscht“ zurücknehmen und kann mehrere Einträge auf einmal (Auswahl mit Leiste) */
import { html, Knopf, Sicher, toast, useState, useEffect } from './ui.js';
import { liste, hole, setze, aendere, loesche, uid, cacheHole, cacheSetze, cacheWeg } from './store.js';

const datei = (id) => (id ? [['dateien', id]] : []);
/* Was mit einem Eintrag verschwindet, damit nichts Unsichtbares liegen bleibt */
const DAZU = {
  blaetter: (x) => datei(x.datei),
  notizen: (x) => (x.dateien || []).flatMap((d) => datei(d.id)),
  proben: (x) => datei(x.toene),
  stuecke: (x) => [...datei(x.vorlage?.toene), ...liste('proben').filter((p) => p.stueck === x.id).map((p) => ['proben', p.id])],
  tests: (x) => [['tinte', x.id]],
  stapel: (x) => liste('karten').filter((k) => k.st === x.id).map((k) => ['karten', k.id]),
};
/* „Zuletzt gelöscht“ liegt nur im Zwischenspeicher dieses Geräts, den Abmelden und „Alles löschen“ leeren. papierkorb: Liste ohne Inhalt, papierkorb:ID der Inhalt.
   Tresor und Mails kommen nie hinein */
const KORB = 'papierkorb', NIE = ['ich', 'post'], TAGE = 30, HOECHST = 200, PLATZ = 20e6; let kette = Promise.resolve(); const korbHoerer = new Set();
const korbTun = (f) => (kette = kette.then(async () => { const alt = (await cacheHole(KORB)) || [], l = await f(alt); const B = []; let gr = 0; for (const x of l) { if (x.zeit < Date.now() - TAGE * 864e5 || B.length >= HOECHST || gr + x.gr > PLATZ) continue; gr += x.gr; B.push(x); }
  for (const x of [...alt, ...l]) if (!B.some((y) => y.id === x.id)) await cacheWeg(`${KORB}:${x.id}`); if (alt.length || B.length) await cacheSetze(KORB, B); korbHoerer.forEach((h) => h(B)); return B; }).catch(() => []));
export const korbWeg = (...ids) => korbTun((l) => l.filter((x) => !ids.includes(x.id)));
function ablegen(was, alt, A, V, G) {
  const E = alt.filter(([k]) => !NIE.includes(k)), id = uid(); if (!E.length) return null;
  const inhalt = { E, G: G.filter(([, b]) => b), A: A.filter(([k]) => !NIE.includes(k)).map(([k, i, teil]) => { const y = V.find(([q, z]) => q === k && z.id === i)?.[1]; return y && [k, i, Object.fromEntries(Object.keys(teil).map((f) => [f, y[f]]))]; }).filter(Boolean) };
  const gr = JSON.stringify(E).length + inhalt.G.reduce((a, [, b]) => a + (b.byteLength || b.length || 0), 0), x = E[0][1], t = [x.t, x.name, x.n].find((y) => typeof y === 'string' && y) || '';
  korbTun(async (l) => { if (gr <= PLATZ) await cacheSetze(`${KORB}:${id}`, inhalt); return [{ id, zeit: Date.now(), was, t: E.length < 2 ? t : '', n: E.length, gr }, ...l]; }); return id;
}
/* Gleiche Kennungen wie vorher. Was es inzwischen wieder gibt, bleibt, wie es ist. Felder anderer Einträge kommen nur zurück, wo sie noch leer sind, Listen werden ergänzt */
export async function zurueckholen(id) {
  await kette; const d = await cacheHole(`${KORB}:${id}`); if (!d) { korbWeg(id); return false; }
  const da = new Set(d.E.map(([, x]) => x.id)); d.E.forEach(([k, x]) => hole(k, x.id) || setze(k, x)); for (const [k, b] of d.G) await cacheSetze(k, b);
  d.A.forEach(([k, i, alt]) => { const x = hole(k, i), teil = {}; if (!x) return; for (const [f, v] of Object.entries(alt)) if (Array.isArray(v) && Array.isArray(x[f])) teil[f] = [...x[f], ...v.filter((y) => da.has(y?.id) && !x[f].some((z) => z?.id === y.id))]; else if (x[f] === null || x[f] === undefined) teil[f] = v; aendere(k, i, teil); });
  await korbWeg(id); return true;
}
export function useKorb() { const [l, s] = useState([]); useEffect(() => { korbHoerer.add(s); korbTun((x) => x); return () => korbHoerer.delete(s); }, []); return l; }
/* E: [[Sammlung, id], …], was: Text für die Meldung, A: Einträge, die sich dabei nur ändern, [[Sammlung, id, Teil], …] */
export async function entferne(E, was, A = []) {
  const alt = [], gross = [], da = new Set(), nimm = ([k, id]) => { const x = hole(k, id); if (!x || da.has(k + id)) return; da.add(k + id); alt.push([k, x]); DAZU[k]?.(x).forEach(nimm); if (k === 'blaetter' && !x.datei) gross.push('blatt:' + id); };
  E.forEach(nimm); const G = await Promise.all(gross.map(async (k) => [k, await cacheHole(k)])), V = A.map(([k, id]) => [k, hole(k, id)]).filter((x) => x[1]);
  alt.forEach(([k, x]) => loesche(k, x.id)); A.forEach(([k, id, t]) => aendere(k, id, t)); G.forEach(([k]) => cacheWeg(k));
  const korb = ablegen(was, alt, A, V, G);
  if (alt.length || V.length) toast(`${was} gelöscht`, { knopf: 'Rückgängig', ms: 8000, tun: () => { if (korb) korbWeg(korb); [...alt, ...V].forEach(([k, x]) => setze(k, x)); G.forEach(([k, b]) => b && cacheSetze(k, b)); } });
  await kette;
}

/* Mehrere auswählen: w = useAuswahl(), Einträge bekommen class=${w.k(id)} und rufen beim Antippen w.tippe(id) */
export function useAuswahl() {
  const [m, s] = useState(null), an = !!m;
  return { an, n: m?.size || 0, ids: [...(m || [])], da: (id) => !!m?.has(id), k: (id) => (an ? (m.has(id) ? 'wbar ausg' : 'wbar') : ''), start: () => s(new Set()), ende: () => s(null), alle: (l) => s(new Set(l)), tippe: (id) => { const n = new Set(m); n.has(id) ? n.delete(id) : n.add(id); s(n); } };
}
export const AuswahlKnopf = ({ w }) => !w.an && html`<${Knopf} art="klein still" i="trash-2" onClick=${w.start}>Löschen<//>`;
/* ids: alle gerade sichtbaren, name: (n) => '3 Stücke', tun(ids) löscht */
export function AuswahlLeiste({ w, ids, name, tun, children }) {
  if (!w.an) return null; const L = w.ids.filter((x) => ids.includes(x)), alle = L.length === ids.length;
  return html`<section class="karte klebt ausw" role="group" aria-label="Löschen"><div class="reihe zw"><b role="status">${L.length ? `${name(L.length)} gewählt` : 'Tippe an, was weg soll'}</b><${Knopf} art="klein still" onClick=${() => (alle ? w.alle([]) : w.alle(ids))}>${alle ? 'Keine' : 'Alle'}<//></div>${L.length > 0 && children}<div class="reihe"><${Sicher} frage=${`${name(L.length)} löschen?`} disabled=${!L.length} tun=${async () => { await tun(L); w.ende(); }}>Löschen<//><${Knopf} art="still" onClick=${w.ende}>Abbrechen<//></div></section>`;
}
