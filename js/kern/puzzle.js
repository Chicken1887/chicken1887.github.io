/* Puzzles: Aufgaben laden und auswählen, eigene Wertung führen, Steigerung bei Puzzle Rush.
   Vorbild ist Chess.com: Jeder Versuch zählt seit Oktober 2025 dort wie eine Partie gegen die Aufgabe (Glicko), drei Schwierigkeiten relativ zur eigenen Wertung,
   Rush mit 3 Minuten, 5 Minuten oder ohne Zeit und höchstens drei Fehlern. Nicht veröffentlicht sind die Abstände der Schwierigkeiten und die genaue Steigerung im Rush, hier stehen eigene Annahmen.
   Die Aufgaben stammen aus der freien Sammlung von Lichess (CC0). Ihre Wertung wird mit um() auf die Skala von Chess.com umgerechnet, alle Zahlen hier gelten auf dieser Skala. */
import { hole, setze, wert } from './store.js';
import { heute } from './zeit.js';

/* ---------- Aufgaben: js/lib/schach/puzzle/<Wertung>.txt, eine je Zeile: Kennung, Wertung, Stellung (4 Teile), Züge, Themen ---------- */
/* Umrechnung, gemessen im Dezember 2026 an 65 Spielern mit Konten auf beiden Seiten (Korrelation 0,92, Streuung etwa 100 Punkte). Unter 1000 gibt es kaum Daten, dort eine Annahme: Chess.com reicht weiter nach unten */
export const um = (l) => Math.round(l >= 1000 ? 0.82 * l + 261 : 1081 + (l - 1000) * 1.3);
const zurueck = (c) => (c >= 1081 ? (c - 261) / 0.82 : 1000 + (c - 1081) / 1.3);
const VON = 400, BIS = 2900, TIEFST = um(400), HOECHST = um(3150);
const baender = new Map(), band_ = (c) => Math.max(VON, Math.min(BIS, Math.floor(zurueck(c) / 100) * 100));
export const aus = (z) => { const [id, r, a, b, c, d, ...m] = z.split(' '), k = m.pop(); return { id, r: um(+r), fen: `${a} ${b} ${c} ${d} 0 1`, m, k, z }; };
export const lade = (r) => ladeBand(band_(r));
function ladeBand(b) {
  if (!baender.has(b)) { const p = (async () => { const a = await fetch(new URL(`../lib/schach/puzzle/${b}.txt`, import.meta.url)).catch(() => null); if (!a?.ok) throw { msg: 'Die Aufgaben ließen sich nicht laden. Prüf die Verbindung und versuch es noch einmal.' }; return (await a.text()).split('\n').filter(Boolean).map((z) => [um(+z.split(' ', 2)[1]), z]); })(); baender.set(b, p); p.catch(() => baender.delete(b)); }
  return baender.get(b);
}
/* Zufällige Aufgabe möglichst nah an der gewünschten Wertung, die nicht in „weg“ steht */
export async function waehle(ziel, weg = new Set(), nah = 40) {
  const z = Math.max(TIEFST, Math.min(HOECHST, ziel)); let L = [];
  for (const n of [nah, nah * 2, 150, 400]) { L = (await Promise.all([...new Set([band_(z - n), band_(z), band_(z + n)])].map(lade))).flat().filter(([r, x]) => Math.abs(r - z) <= n && !weg.has(x.slice(0, 5))); if (L.length >= 5) break; }
  if (!L.length) L = await lade(z); return aus(L[Math.floor(Math.random() * L.length)][1]);
}
export const THEMA = { 1: 'Matt in 1', 2: 'Matt in 2', 3: 'Matt in 3', 4: 'Matt in 4 oder mehr', g: 'Gabel', f: 'Fesselung', s: 'Spieß', a: 'Abzugsangriff', d: 'Doppelschach', o: 'Opfer', l: 'Ablenkung', h: 'Hinlenkung', r: 'Grundreihenmatt', e: 'Ersticktes Matt', n: 'Hängende Figur', t: 'Gefangene Figur', u: 'Umwandlung', w: 'Unterverwandlung', q: 'Stiller Zug', z: 'Zugzwang', i: 'Zwischenzug', v: 'Verteidigung', b: 'Verstellung', x: 'Röntgenangriff', c: 'Räumung', k: 'Verteidiger schlagen', j: 'Offener König', 7: 'Angriff auf f2 oder f7', p: 'En passant', y: 'Weit vorgerückter Bauer', K: 'Angriff am Königsflügel', D: 'Angriff am Damenflügel', B: 'Bauernendspiel', R: 'Turmendspiel', L: 'Läuferendspiel', S: 'Springerendspiel', Q: 'Damenendspiel', E: 'Eröffnung', G: 'Endspiel', M: 'Mittelspiel' };

/* ---------- Eigene Wertung nach Glicko: r Wertung, rd Unsicherheit ---------- */
const Q = Math.log(10) / 400, RD_MIN = 50, RD_MAX = 300, RD_P = 80, JE_TAG = (RD_MAX ** 2 - RD_MIN ** 2) / 365;     // nach einem Jahr Pause ist die Wertung wieder ganz offen
const g = (rd) => 1 / Math.sqrt(1 + (3 * Q * Q * rd * rd) / Math.PI ** 2);
export const chance = (r, p) => 1 / (1 + 10 ** ((-g(RD_P) * (r - p)) / 400));
export const unsicher = (s, jetzt = Date.now()) => Math.min(RD_MAX, Math.sqrt(s.rd ** 2 + JE_TAG * Math.max(0, (jetzt - s.t) / 864e5)));
export function rechneNeu(s, p, ok, jetzt = Date.now()) {
  const rd = unsicher(s, jetzt), G = g(RD_P), E = chance(s.r, p), d = 1 / (Q * Q * G * G * E * (1 - E)), n = 1 / (1 / rd ** 2 + 1 / d);
  return { r: Math.max(100, Math.min(3400, s.r + Q * n * G * ((ok ? 1 : 0) - E))), rd: Math.max(RD_MIN, Math.sqrt(n)), t: jetzt };
}
export const STUFE = { n: ['Standard', -100], s: ['Schwer', 50], x: ['Sehr schwer', 200] };
export const stufe = () => (STUFE[wert('puzzlestufe')] ? wert('puzzlestufe') : 'n');
const streu = () => (Math.random() + Math.random() + Math.random() - 1.5) * 90;

/* ---------- Stand: Sammlung puzzle mit den Einträgen stand, weg (zuletzt gestellte Aufgaben), rush und stat ---------- */
export const stand = () => hole('puzzle', 'stand');
const wegListe = () => new Set((hole('puzzle', 'weg')?.l || '').split(' ').filter(Boolean));
export const beginne = (r, rd, q = {}) => setze('puzzle', { id: 'stand', r: Math.max(200, Math.min(3000, Math.round(r))), rd, t: Date.now(), n: 0, ok: 0, v: [], ...q });
/* Eine angefangene Aufgabe bleibt stehen, bis sie gewertet ist. So lässt sich eine schwere nicht durch Neuladen überspringen */
export async function naechste() { const s = stand(); if (s.p) return aus(s.p); const p = await waehle(s.r + STUFE[stufe()][1] + streu(), wegListe()); setze('puzzle', { ...stand(), p: p.z }); return p; }
/* Für die Statistik: l die letzten 1000 Puzzles (Tag, Wertung der Aufgabe, gelöst, Sekunden, Motive, eigene Wertung), t Summen je Tag (Anzahl, gelöst, Sekunden), sb längste Serie */
export const puzzleStat = () => hole('puzzle', 'stat') || { l: [], t: [] };
function notiere(p, ok, sek, r, serie) {
  const s = puzzleStat(), h = heute(), t = [...(s.t || [])], [tag, n, o, z] = (t.at(-1) || '').split(' '), da = tag === h; if (da) t.pop(); t.push(`${h} ${(da ? +n : 0) + 1} ${(da ? +o : 0) + (ok ? 1 : 0)} ${(da ? +z : 0) + sek}`);
  setze('puzzle', { ...s, id: 'stat', ab: s.ab || h, sb: Math.max(s.sb || 0, serie), l: [...(s.l || []), `${h} ${p.r} ${ok ? 1 : 0} ${sek} ${p.k || '-'} ${r}`].slice(-1000), t: t.slice(-400) });
}
export function verbuche(p, ok, sek = 0) {
  const s = stand(), n = rechneNeu(s, p.r, ok), h = heute(), v = [...(s.v || [])], r = Math.round(n.r); if (v.at(-1)?.startsWith(h)) v[v.length - 1] = `${h} ${r}`; else v.push(`${h} ${r}`);
  const tag = s.am === h ? { hn: (s.hn || 0) + 1, ho: (s.ho || 0) + (ok ? 1 : 0) } : { hn: 1, ho: ok ? 1 : 0 };
  setze('puzzle', { ...s, ...n, p: '', n: (s.n || 0) + 1, ok: (s.ok || 0) + (ok ? 1 : 0), serie: ok ? (s.serie || 0) + 1 : 0, best: Math.max(s.best || 0, r), am: h, ...tag, v: v.slice(-180) });
  setze('puzzle', { id: 'weg', l: [...wegListe(), p.id].slice(-3000).join(' ') }); notiere(p, ok, Math.max(0, Math.min(600, Math.round(sek))), Math.round(s.r), (s.serie || 0) + (ok ? 1 : 0)); return r - Math.round(s.r);
}

/* ---------- Startwert aus dem Profil bei Chess.com ----------
   Die öffentliche Schnittstelle nennt nur den höchsten und den niedrigsten Puzzle-Wert mit Datum, nicht den aktuellen (geprüft im Dezember 2026, beide Werte gelten schon auf der neuen Skala).
   Der jüngere der beiden liegt am nächsten am heutigen Stand. 400 ist der Startwert neuer Konten, also kein echter Tiefpunkt. Ohne Puzzle-Wert hilft die Wertung in Partien, die Umrechnung stammt aus 540 Konten */
export function schaetze(d, jetzt = Date.now()) {
  const t = d?.puzzle, w = d?.wert || {}, partie = w.rapid || w.blitz || w.bullet || w.daily;
  const her = (d) => (d ? Math.max(0, (jetzt / 1000 - d) / 86400) : 999);
  if (t?.hoch > 400) { const a = her(t.hochAm), b = t.tief > 400 ? her(t.tiefAm) : 999, tage = Math.min(a, b), r = b < a ? t.tief + 0.3 * (t.hoch - t.tief) : Math.max(t.tief || 0, t.hoch - (a < 14 ? 30 : a < 120 ? 70 : 120)); return { r: Math.round(r), rd: tage < 14 ? 120 : tage < 120 ? 160 : 220, von: 'puzzle', hoch: t.hoch, hochAm: t.hochAm || 0, ...(b < a ? { tief: t.tief, tiefAm: t.tiefAm } : {}) }; }
  return partie ? { r: Math.round(Math.max(partie, 1050 + 0.47 * partie)), rd: 260, von: 'partie', hoch: partie } : null;
}

/* ---------- Puzzle Rush ---------- */
export const RUSH = { 3: ['3 Minuten', 180], 5: ['5 Minuten', 300], s: ['Survival', 0] }, LEBEN = 3;
/* Zielwertung der i-ten Aufgabe (ab 0): leicht beginnen, gleichmäßig steigern, nach oben flacher. Eingestellt an den Bestwerten von 39 echten Konten:
   Mit Puzzle-Wertung 1700 liegt der beste von fünf Läufen in der Rechnung wie dort bei etwa 35, mit 2200 bei etwa 53 */
export const rushZiel = (i) => Math.min(HOECHST - 50, i < 20 ? 400 + i * 42 : 1240 + (i - 20) * 29);
export const rushAufgabe = (i, weg) => waehle(rushZiel(i) + (Math.random() - 0.5) * 40, weg, 50);
export const rushVorladen = async () => { for (let b = VON; b <= BIS; b += 100) try { await ladeBand(b); } catch { return; } };
export const rushStand = () => hole('puzzle', 'rush') || {};
export function rushErgebnis(art, punkte) {
  const s = rushStand(), a = s['m' + art] || {}, neu = punkte > (a.b || 0), h = heute();
  setze('puzzle', { ...s, id: 'rush', ['m' + art]: { b: Math.max(a.b || 0, punkte), am: neu ? h : a.am || h, n: (a.n || 0) + 1 }, l: [...(s.l || []), `${h} ${art} ${punkte}`].slice(-200) }); return neu;
}
