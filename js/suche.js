/* Ein Feld für alles: Was man tippt, wird eingetragen, eingestellt, geöffnet, gefunden oder geht an Jarvis. Dazu „Mehr“, das Fenster hinter dem letzten Knopf der Leiste */
import { html, Icon, cx, dialog, toast, pl } from './kern/ui.js';
import { liste, wert } from './kern/store.js';
import { relativ, fmt, heute } from './kern/zeit.js';
import { fach } from './kern/plan.js';
import { SEITEN, leiste, verborgen, haeufig } from './kern/jarvis.js';
import { deute, seiten } from './kern/direkt.js';
import { useBericht, probleme } from './kern/pruefung.js';

const gehe = (...z) => globalThis.tagwerk.gehe(...z);
const termin = (x) => import('./bereiche/termin.js').then((m) => dialog(x.art === 'geburtstag' ? 'Geburtstag' : 'Termin', m.TerminDialog, { p: { x, tag: x.tag } }));
/* Wo gesucht wird: Sammlung, Symbol, Felder, zweite Zeile, Ziel (Seite oder Funktion) */
const W = [
  ['pruefungen', 'graduation-cap', (x) => [x.t, x.art, fach(x.fach)?.name], (x) => `${x.art || 'Prüfung'}, ${fmt(x.tag)}`, (x) => () => import('./bereiche/schule.js').then((m) => m.pruefDialog(x))],
  ['termine', 'calendar', (x) => [x.t, x.ort, x.notiz], (x) => `Termin, ${fmt(x.tag)}`, (x) => () => termin(x)],
  ['aufgaben', 'list-todo', (x) => [x.t, x.notiz], (x) => (x.faellig ? relativ(x.faellig) : 'Aufgabe'), (x) => () => import('./bereiche/aufgaben.js').then((m) => m.aufgabeDialog(x))],
  ['faecher', 'book-open', (x) => [x.name, x.kurz, x.auch], () => 'Fach', () => ['schule', 'noten']],
  ['tests', 'file-text', (x) => [x.t, fach(x.fach)?.name || x.fachName], (x) => `Test${fach(x.fach) ? ` in ${fach(x.fach).name}` : ''}`, (x) => ['schule', 'tests', x.id]],
  ['stapel', 'layers', (x) => [x.t], () => 'Kartenstapel', (x) => ['schule', 'karten', x.id]],
  ['karten', 'layers', (x) => [x.v, x.r], (x) => x.r.slice(0, 70), (x) => ['schule', 'karten', x.st]],
  ['stuecke', 'music', (x) => [x.t, x.wer], (x) => x.wer || 'Stück', () => ['musik', 'ueben']],
  ['lieder', 'music', (x) => [x.t], () => 'Eigenes Stück', (x) => ['musik', 'noten', x.id]],
  ['werke', 'music', (x) => [x.t, x.wer, x.samml], (x) => x.wer || 'Digitale Noten', (x) => ['musik', 'noten', x.id]],
  ['blaetter', 'file-text', (x) => [x.t, x.wer], () => 'Notenmappe', () => ['musik', 'blaetter']],
  ['training', 'dumbbell', (x) => [x.t, x.art, x.notiz], (x) => `Training, ${fmt(x.tag)}`, () => ['sport', 'training']],
  ['videos', 'clapperboard', (x) => [x.t, x.skript], (x) => `Video, ${x.status}`, (x) => ['social', 'videos', x.id]],
  ['merk', 'lightbulb', (x) => [x.t], () => 'Gedächtnis', () => ['heute', 'wissen']],
  ['post', 'mail', (x) => [x.betreff, x.von, x.s], (x) => `Mail von ${x.von}`, () => ['heute', 'post']],
  ['notizen', 'file-text', (x) => [x.t, x.x, x.kurz], (x) => (x.kurz || x.x || 'Frühere Unterlage').slice(0, 70), (x) => () => import('./bereiche/notizen.js').then((m) => m.notizZeigen(x.id))],
];
/* Kommendes zuerst, dann das Neueste */
const rang = (x) => (x.tag >= heute() ? 2e13 - Date.parse(x.tag) : x.u || 0);
export const finde = (q, n = 5) => { const w = q.trim().toLowerCase(); return w.length < 2 ? [] : W.flatMap(([k, i, f, u, z]) => liste(k).filter((x) => f(x).some((y) => String(y || '').toLowerCase().includes(w))).map((x) => ({ art: 'da', i, t: f(x)[0] || f(x)[1], x: u(x), z: z(x), g: (String(f(x)[0] || '').toLowerCase().startsWith(w) ? 1e14 : 0) + rang(x) })).sort((a, b) => b.g - a.g).slice(0, 3)).sort((a, b) => b.g - a.g).slice(0, n); };

const FRAGE = /\?\s*$|^(wer|was|wann|wo|wie|wieso|warum|weshalb|welche|erklär|schreib|kann|soll|muss|ist|hab)/i;
/* Alle Möglichkeiten zu einem Text. Die erste ist die, die die Eingabetaste nimmt */
export function treffer(t, b) {
  const q = t.trim(); if (!q) return []; const D = deute(q), sicher = D.find((x) => x.sicher), da = new Set(D.filter((x) => x.art === 'seite').map((x) => x.z.join('/'))), E = finde(q), S = seiten(q, 3).filter((x) => !da.has(x.s)).map((x) => ({ art: 'seite', i: x.i, n: 'Öffnen', t: x.t, x: '', z: x.s.split('/') })), J = { art: 'frag', i: 'sparkles', n: 'Jarvis fragen', t: q, b }, kurz = q.split(/\s+/).length < 3 && !FRAGE.test(q), rest = [...D.filter((x) => x !== sicher), ...S, ...E];
  return sicher ? [sicher, ...rest, J] : kurz && rest.length ? [...rest, J] : [J, ...rest];
}
/* Führt eine Möglichkeit aus. Eingetragenes lässt sich gleich zurücknehmen */
export async function nimm(x, { zu, frag } = {}) {
  if (x.art === 'frag') return frag ? frag(x.t) : globalThis.tagwerk.assistent(x.b, { text: x.t, los: true });
  if (x.art === 'tun') { const T = await import('./kern/tun.js'), r = T.tu(x.a); zu?.(); return toast(r.f ? r.x : `${r.n}: ${r.t}${r.x ? `, ${r.x}` : ''}`, r.f ? { art: 'warn' } : { ms: 9000, knopf: 'Rückgängig', tun: () => { try { T.zurueck(r); toast('Rückgängig gemacht'); } catch (e) { toast(e?.msg || 'Das ging nicht.', { art: 'warn' }); } } }); }
  zu?.(); typeof x.z === 'function' ? x.z() : gehe(...x.z);
}
const pfeil = (e) => { const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!d) return; const B = [...e.currentTarget.querySelectorAll('button')], n = B[B.indexOf(document.activeElement) + d]; e.preventDefault(); n ? n.focus() : d < 0 && e.currentTarget.closest('.fragz,.fin')?.querySelector('input,textarea')?.focus(); };
export function Treffer({ t, b, zu, frag }) {
  const l = treffer(t, b); if (!l.length) return null;
  return html`<div class="treffer" role="group" aria-label="Möglichkeiten" onKeyDown=${pfeil}>${l.map((x, i) => html`<button type="button" class=${cx('zeile', !i && 'erste')} key=${x.art + x.t + i} onClick=${() => nimm(x, { zu, frag })}><${Icon} n=${x.i} /><div><small>${x.n || x.x}</small><b>${x.t}</b>${x.n && x.x && html`<small>${x.x}</small>`}</div>${!i && html`<kbd aria-label="Eingabetaste">↵</kbd>`}</button>`)}</div>`;
}

/* ---------- Mehr: alles, was nicht in der Leiste steht ---------- */
const BI = { schule: 'graduation-cap', sport: 'dumbbell', social: 'clapperboard', ich: 'ich', schach: 'chess-knight', musik: 'music' }, BX = { schule: 'Noten, Stundenplan, Tests, Karten', sport: 'Gesundheit, Training, Spiele', social: 'Videos, Kanäle, Zahlen', ich: 'Privat, mit eigenem Passwort', schach: 'Partien, Puzzles, Statistik', musik: 'Noten, Stücke, Werkzeuge' };
export const mehrDialog = () => dialog('Mehr', Mehr, { class: 'mehrf' });
function Mehr({ zu }) {
  useBericht(); const V = verborgen(), N = wert('bereiche', { name: {} }).name || {}, da = new Set([...leiste(), ...V]), H = haeufig(8).filter((s) => !da.has(s)).slice(0, 4), p = probleme().length, auf = (...z) => { zu(); gehe(...z); };
  const Z = ({ i, t, x, tun, neu }) => html`<button type="button" class="zeile" onClick=${tun}><${Icon} n=${i} /><div><b>${t}</b>${x && html`<small>${x}</small>`}</div>${neu && html`<i class="punkt" style="--p:var(--rot)"></i>`}<${Icon} n="chevron-right" g=${18} /></button>`;
  return html`<div class="mehrg">${V.map((b) => html`<button type="button" class=${b} key=${b} onClick=${() => auf(b)}><${Icon} n=${BI[b]} g=${26} /><b>${N[b] || SEITEN[b][0].split(' ')[0]}</b><small>${BX[b]}</small></button>`)}</div>
    ${H.length > 0 && html`<div><h4>Oft benutzt</h4><div class="reihe" style="padding-top:8px">${H.map((s) => html`<button type="button" class="chip" key=${s} onClick=${() => auf(...s.split('/'))}><${Icon} n=${SEITEN[s][1]} g=${17} />${SEITEN[s][0]}</button>`)}</div></div>`}
    <div class="liste"><${Z} i="settings" t="Einstellungen" x="Darstellung, Verbindungen, Konto und Daten" tun=${() => auf('einstellungen')} /><${Z} i="bell" t="Läuft alles?" neu=${p > 0} x=${p ? `${pl(p, 'Punkt braucht', 'Punkte brauchen')} deine Aufmerksamkeit` : 'Verbindungen und Daten in Ordnung'} tun=${() => { zu(); globalThis.tagwerk.pruefung(); }} /><${Z} i="list-checks" t="Einrichten in fünf Schritten" x="Stundenplan, Bus, Ort, Chess.com, Garmin" tun=${() => { zu(); import('./bereiche/start.js').then((m) => m.startDialog()); }} /></div>`;
}
