/* Ein Feld für alles: Was man tippt, wird eingetragen, eingestellt, geöffnet, gefunden oder geht an Jarvis. Dazu „Mehr“, das Fenster hinter dem letzten Knopf der Leiste */
import { html, Icon, cx, dialog, toast, pl, useMemo } from './kern/ui.js';
import { liste, wert, setWert } from './kern/store.js';
import { relativ, fmt, heute } from './kern/zeit.js';
import { fach, useKalender, fachAus } from './kern/plan.js';
import { useWetter } from './kern/standort.js';
import { SEITEN, leiste, verborgen, haeufig } from './kern/jarvis.js';
import { deute, seiten, antwort, pruefungOhneTag, kommt } from './kern/direkt.js';
import { useBericht, probleme } from './kern/pruefung.js';

const gehe = (...z) => globalThis.tagwerk.gehe(...z);
/* Bei Serien zählt der nächste Tag, nicht der erste: „Nur dieses Mal absagen“ meint dann den */
const naechst = (x) => (x.wdh && kommt(x)) || x.tag, termin = (x) => import('./bereiche/termin.js').then((m) => dialog(x.art === 'geburtstag' ? 'Geburtstag' : 'Termin', m.TerminDialog, { p: { x, tag: naechst(x) } }));
/* Wo gesucht wird: Sammlung, Symbol, Felder, zweite Zeile, Ziel (Seite oder Funktion) */
const W = [
  ['pruefungen', 'graduation-cap', (x) => [x.t, x.art, fach(x.fach)?.name], (x) => `${x.art || 'Prüfung'}, ${fmt(x.tag)}`, (x) => () => import('./bereiche/schule.js').then((m) => m.pruefDialog(x))],
  ['termine', 'calendar', (x) => [x.t, x.ort, x.notiz], (x) => `${x.art === 'geburtstag' ? 'Geburtstag' : 'Termin'}, ${fmt(naechst(x))}`, (x) => () => termin(x)],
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
const rang = (x) => ((x.wdh ? naechst(x) : x.tag) >= heute() ? 2e13 - Date.parse(x.wdh ? naechst(x) : x.tag) : x.u || 0);
export const finde = (q, n = 5) => { const w = q.trim().toLowerCase(); return w.length < 2 ? [] : W.flatMap(([k, i, f, u, z]) => liste(k).filter((x) => f(x).some((y) => String(y || '').toLowerCase().includes(w))).map((x) => ({ art: 'da', i, t: f(x)[0] || f(x)[1], x: u(x), z: z(x), g: (String(f(x)[0] || '').toLowerCase().startsWith(w) ? 1e14 : 0) + rang(x) })).sort((a, b) => b.g - a.g).slice(0, 3)).sort((a, b) => b.g - a.g).slice(0, n); };

/* Tätigkeiten öffnen gleich das passende Fenster oder die passende Seite: [Muster, Symbol, Titel, Ziel] */
const TUN = '(?:eintragen|anlegen|hinzufügen|erstellen|eingeben|notieren|dazu|schreiben|neu)', N_ = '(?:neue[rsn]? |ein(?:e|en)? (?:neue[rsn]? )?)?';
const FORM = [
  [`${N_}(?:termin|kalendereintrag)`, 'calendar', 'Termin eintragen', () => import('./bereiche/termin.js').then((m) => dialog('Neuer Termin', m.TerminDialog, { p: {} }))], [`${N_}geburtstag`, 'cake', 'Geburtstag eintragen', () => import('./bereiche/termin.js').then((m) => dialog('Neuer Geburtstag', m.TerminDialog, { p: { art: 'geburtstag' } }))],
  [`${N_}(?:prüfung|schulaufgabe|klausur|ex|kurzarbeit|referat)`, 'graduation-cap', 'Prüfung eintragen', () => import('./bereiche/schule.js').then((m) => m.pruefDialog())], [`${N_}(?:note|schulnote)`, 'trending-up', 'Note eintragen', () => import('./bereiche/notenbuch.js').then((m) => m.noteDialog())],
  [`${N_}(?:training|einheit|trainingseinheit|sport)`, 'dumbbell', 'Training eintragen', () => import('./bereiche/sport.js').then((m) => m.trainDialog())], [`${N_}(?:noten|musik|lied|melodie|notenblatt)`, 'music', 'Noten schreiben', ['musik', 'noten']], [`${N_}(?:stück|stücke|klavierstück)`, 'music', 'Stück anlegen', ['musik', 'ueben']],
].map(([r, ...x]) => [RegExp(`^(?:${r} ${TUN}|neue[rsn]? ${r})$`, 'i'), ...x]).concat([
  [/^(?:komponieren|noten komponieren)$/i, 'music', 'Noten schreiben', ['musik', 'noten']], [/^(?:(?:schach)?partien? (?:eingeben|eintragen|einfügen|vom brett|hinzufügen|analysieren)|(?:eigene|neue) (?:schach)?partie(?: .*)?)$/i, 'chess-knight', 'Partie vom Brett eingeben', () => import('./bereiche/schach.js').then((m) => m.partieEingeben())],
  [/^(?:karten?|überblick|startseite|seite) (?:aus|ein)blenden$|^(?:karten|überblick|seite|startseite) (?:anpassen|sortieren|ordnen)$/i, 'sliders-horizontal', 'Überblick anpassen', () => { gehe('heute'); setTimeout(() => document.querySelector('main .anpassen button')?.click(), 500); }], [/^(?:bus|haltestelle|busse)(?: \w+)? (?:einrichten|einstellen|ändern|hinzufügen)$|^bus einrichten$/i, 'bus', 'Bus einrichten', () => import('./bereiche/start.js').then((m) => m.startDialog('bus'))], [/^(?:app|seite|alles|tagwerk) einrichten$|^einrichten$/i, 'list-checks', 'Einrichten in fünf Schritten', () => import('./bereiche/start.js').then((m) => m.startDialog())],
  [/^(?:meine |alle )?(?:dateien|uploads|papierkorb|speicherplatz|gelöscht(?:e[rsn]?)?(?: (?:dateien|sachen|einträge|termine))?)$/i, 'folder', 'Dateien und Gespeichertes', ['einstellungen', 'dateien']], [/^was (?:weißt|weisst) du (?:alles )?(?:über|von) mi[rch]+\??$|^was hast du dir (?:über mich )?gemerkt\??$|^gedächtnis$/i, 'user', 'Das weiß Jarvis über dich', ['heute', 'wissen']],
]);
/* Das Metronom liest sein Tempo beim Öffnen aus „metronom“. Ist es schon offen, geht es kurz zu */
const metronom = (bpm) => { setWert('metronom', { ...wert('metronom', {}), bpm }); if (location.hash !== '#/musik/werkzeug') return gehe('musik', 'werkzeug'); gehe('musik', 'ueben'); setTimeout(() => gehe('musik', 'werkzeug'), 80); };
/* „Was brauche ich (in Mathe)?“: die Karte bei den Noten, mit dem Fach darin */
const brauche = (f) => { gehe('schule', 'noten'); setTimeout(() => { const k = [...document.querySelectorAll('main .karte')].find((x) => /^Was brauche ich/.test(x.innerText)), w = k?.querySelector('select'); if (w && f) { w.value = f; w.dispatchEvent(new Event('change', { bubbles: true })); } k?.scrollIntoView({ block: 'center' }); }, 500); };
const formVon = (q) => { const br = q.match(/^was (?:brauche?|muss) ich(?: noch)?(?: in ([a-zäöüß]+))?(?: (?:noch )?(?:schreiben|haben|schaffen))?(?: für (?:eine?|ne|die) (?:note )?\d{1,2}[+-]?)?(?: in ([a-zäöüß]+))?\??$/i), bf = br && fachAus(br[1] || br[2] || ''); if (br && (bf || !(br[1] || br[2]))) return { art: 'seite', i: 'target', n: 'Öffnen', t: `Was brauche ich${bf ? ` in ${bf.name}` : ''}?`, x: '', z: () => brauche(bf?.id), sicher: true };  const me = q.match(/^(?:metronom|tempo)(?: auf| mit| bei)? (\d{2,3})(?: ?bpm)?$/i); if (me && +me[1] >= 20 && +me[1] <= 300) return { art: 'seite', i: 'timer', n: 'Öffnen', t: `Metronom mit Tempo ${+me[1]}`, x: '', z: () => metronom(+me[1]), sicher: true }; const f = FORM.find(([r]) => r.test(q)); if (f) return { art: 'seite', i: f[1], n: 'Öffnen', t: f[2], x: '', z: f[3], sicher: true }; const p = pruefungOhneTag(q); return p ? { art: 'seite', i: 'graduation-cap', n: 'Prüfung eintragen', t: [p.typ, p.f.name].join(' '), x: 'Nur der Tag fehlt noch', z: () => import('./bereiche/schule.js').then((m) => m.pruefDialog(null, { art: p.typ, fach: p.f.id })), sicher: true } : null; };

const FRAGE = /\?\s*$|^(wer|was|wann|wo|wie|wieso|warum|weshalb|welche|erklär|schreib|kann|soll|muss|ist|hab)/i;
/* Alle Möglichkeiten zu einem Text. Die erste ist die, die die Eingabetaste nimmt */
export function treffer(t, b) {
  const q = t.trim().replace(/\s+/g, ' '); if (!q) return []; const f = formVon(q), D = f ? [f] : deute(q), sicher = D.find((x) => x.sicher), da = new Set(D.filter((x) => Array.isArray(x.z)).map((x) => x.z.join('/'))), E = finde(q), S = seiten(q, 3).filter((x) => !da.has(x.s)).map((x) => ({ art: 'seite', i: x.i, n: 'Öffnen', t: x.t, x: '', z: x.s.split('/') })), J = { art: 'frag', i: 'sparkles', n: 'Jarvis fragen', t: q, b }, kurz = q.split(/\s+/).length < 3 && !FRAGE.test(q), rest = [...D.filter((x) => x !== sicher), ...S, ...E];
  /* Mehrere Deutungen stehen oben. Antippen nimmt eine, die Eingabetaste fragt erst nach */
  const wahl = D.filter((x) => x.wahl); if (wahl.length) return [...wahl.map((x) => ({ ...x, wahl })), ...rest.filter((x) => !x.wahl), J];
  /* Was nur vielleicht gemeint ist, trägt die Eingabetaste nie ein */
  return sicher ? [sicher, ...rest, J] : kurz && rest.length && rest[0].art !== 'tun' ? [...rest, J] : [J, ...rest];
}
/* Führt eine Möglichkeit aus. Eingetragenes lässt sich gleich zurücknehmen */
const Welche = ({ zu, l }) => html`<div class="liste">${l.map((x) => html`<button type="button" class="zeile" key=${x.t + x.x} onClick=${() => { zu(); nimm(x, { klick: 1 }); }}><${Icon} n=${x.i} /><div><b>${x.t}</b>${x.x && html`<small>${x.x}</small>`}</div></button>`)}</div>`;
export async function nimm(x, { zu, frag, klick } = {}) {
  if (x.wahl?.length && !klick) { zu?.(); return dialog('Was meinst du?', Welche, { p: { l: x.wahl } }); }
  if (x.art === 'frag') return frag ? frag(x.t) : globalThis.tagwerk.assistent(x.b, { text: x.t, los: true });
  if (x.art === 'tun') { const T = await import('./kern/tun.js'), r = T.tu(x.a); zu?.(); return toast(r.f ? r.x : `${r.n}: ${r.t}${r.x ? `, ${r.x}` : ''}`, r.f ? { art: 'warn' } : { ms: 9000, knopf: 'Rückgängig', tun: () => { try { T.zurueck(r); toast('Rückgängig gemacht'); } catch (e) { toast(e?.msg || 'Das ging nicht.', { art: 'warn' }); } } }); }
  zu?.(); typeof x.z === 'function' ? x.z() : gehe(...x.z);
}
const pfeil = (e) => { const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!d) return; const B = [...e.currentTarget.querySelectorAll('button')], n = B[B.indexOf(document.activeElement) + d]; e.preventDefault(); n ? n.focus() : d < 0 && e.currentTarget.closest('.fragz,.fin')?.querySelector('input,textarea')?.focus(); };
export function Treffer({ t, b, zu, frag }) {
  const kal = useKalender(), w = useWetter(), l = treffer(t, b), a = useMemo(() => { try { return l[0]?.art === 'tun' ? null : antwort(t, kal, w); } catch { return null; } }, [t, kal.untis?.d, kal.abos?.d, kal.fer?.d, w?.d]); if (!l.length) return null;
  /* Was das Gerät schon weiß, steht gleich da. Das Gespräch braucht es dafür nicht */
  return html`<div class="treffer" role="group" aria-label="Möglichkeiten" onKeyDown=${pfeil}>${a && html`<div class="zeile auskunft" role="status"><${Icon} n="lightbulb" /><div><small>Von deinem Gerät</small><b>${a}</b></div></div>`}${l.map((x, i) => html`<button type="button" class=${cx('zeile', !i && 'erste')} key=${x.art + x.t + i} onClick=${() => nimm(x, { zu, frag, klick: 1 })}><${Icon} n=${x.i} /><div><small>${x.n || x.x}</small><b>${x.t}</b>${x.n && x.x && html`<small>${x.x}</small>`}</div>${!i && html`<kbd aria-label="Eingabetaste">↵</kbd>`}</button>`)}</div>`;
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
