/* Löschen: nimmt Anhänge mit, lässt sich kurz danach zurücknehmen und kann mehrere Einträge auf einmal (Auswahl mit Leiste) */
import { html, Knopf, Sicher, toast, useState } from './ui.js';
import { liste, hole, setze, aendere, loesche, cacheHole, cacheSetze, cacheWeg } from './store.js';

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
/* E: [[Sammlung, id], …], was: Text für die Meldung, A: Einträge, die sich dabei nur ändern, [[Sammlung, id, Teil], …] */
export async function entferne(E, was, A = []) {
  const alt = [], gross = [], da = new Set(), nimm = ([k, id]) => { const x = hole(k, id); if (!x || da.has(k + id)) return; da.add(k + id); alt.push([k, x]); DAZU[k]?.(x).forEach(nimm); if (k === 'blaetter' && !x.datei) gross.push('blatt:' + id); };
  E.forEach(nimm); const G = await Promise.all(gross.map(async (k) => [k, await cacheHole(k)])), V = A.map(([k, id]) => [k, hole(k, id)]).filter((x) => x[1]);
  alt.forEach(([k, x]) => loesche(k, x.id)); A.forEach(([k, id, t]) => aendere(k, id, t)); G.forEach(([k]) => cacheWeg(k));
  if (alt.length || V.length) toast(`${was} gelöscht`, { knopf: 'Rückgängig', ms: 8000, tun: () => { [...alt, ...V].forEach(([k, x]) => setze(k, x)); G.forEach(([k, b]) => b && cacheSetze(k, b)); } });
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
