/* Schnelleingabe und Suche über alle Bereiche */
import { html, Icon, Knopf, Segment, Feld, Wahl, toast, dialog, useState, useRef, useEffect, Leer } from './kern/ui.js';
import { liste, setze, hole } from './kern/store.js';
import { lesen, relativ, heute, plus, fmt } from './kern/zeit.js';
import { fachAus, faecher, fach } from './kern/plan.js';
import { wikiSuche } from './kern/quellen.js';
import { zeigQuelle } from './assistent.js';
import { aufgabeDialog } from './bereiche/aufgaben.js';
import { SEITEN } from './kern/jarvis.js';

const ARTEN = [['termin', 'Termin', 'calendar'], ['pruefung', 'Prüfung', 'graduation-cap'], ['video', 'Videoidee', 'clapperboard']];
function raten(t, b) {
  if (/\b(klausur|schulaufgabe|kurzarbeit|ex|stegreifaufgabe|abfrage|referat|test|prüfung|abitur)\b/i.test(t)) return 'pruefung';
  if (/\b(video|reel|short|tiktok|idee)\b/i.test(t)) return 'video';
  if (lesen(t).zeit || lesen(t).tag) return 'termin';
  return b === 'social' ? 'video' : 'termin';
}
export function Neu({ zu, b, art: a0 }) {
  const [t, s] = useState(''), [wahl, sw] = useState(a0 || ''), [tag, st] = useState(null), [fid, sf] = useState(null), r = useRef();
  useEffect(() => { r.current?.focus(); }, []);
  const art = wahl || raten(t, b), l = lesen(t), f = fid ?? (fachAus(t)?.id || ''), T = tag ?? (l.tag || (art === 'termin' ? heute() : '')), rest = l.rest.replace(/^(ha|hausaufgabe|termin|aufgabe|idee|video)\s*:?\s+/i, '');
  const los = (e) => {
    e.preventDefault(); if (!rest) return; let x = rest; const F = fach(f); if (F && art === 'pruefung') { const q = [F.name, F.kurz].filter(Boolean).map((y) => y.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'); x = x.replace(new RegExp(`^(${q})\\s*:?\\s+`, 'i'), '') || rest; }
    if (art === 'pruefung') { const m = x.match(/\b(klausur|schulaufgabe|kurzarbeit|ex|stegreifaufgabe|abfrage|referat|test|abitur)\b/i); setze('pruefungen', { art: m ? m[0][0].toUpperCase() + m[0].slice(1) : 'Prüfung', t: m ? x.replace(m[0], '').replace(/\s+/g, ' ').trim() : x, fach: f, tag: T || plus(heute(), 7), von: l.zeit || '', stoff: [], plan: [] }); } else if (art === 'termin') setze('termine', { art: 'termin', t: x, tag: T || heute(), von: l.zeit || '', bis: '', erinnern: l.zeit ? 30 : '' });
    else setze('videos', { t: x, status: 'idee', platt: ['yt'], tag: T });
    toast(`${ARTEN.find((q) => q[0] === art)[1]} eingetragen${T ? `, ${relativ(T)}` : ''}`); s(''); st(null); sf(null); sw(a0 || ''); r.current?.focus();
  };
  return html`<form class="stapel" onSubmit=${los}><input ref=${r} aria-label="Was willst du eintragen?" placeholder="z. B. Zahnarzt 14.1. um 15:30" value=${t} onInput=${(e) => s(e.target.value)} />
    <${Segment} name="Art" wert=${art} tun=${sw} optionen=${ARTEN.map(([k, n]) => [k, n])} />
    <div class="formular"><${Feld} name=${art === 'video' ? 'Geplant für' : 'Datum'}><input type="date" value=${T} onInput=${(e) => st(e.target.value)} /><//>${art === 'pruefung' && html`<${Feld} name="Fach"><${Wahl} value=${f} onChange=${(e) => sf(e.target.value)} optionen=${[['', 'Kein Fach'], ...faecher().map((x) => [x.id, x.name])]} /><//>`}</div>
    <p class="leise">${rest ? html`<b>${rest}</b>${T ? `, ${relativ(T)} (${fmt(T)})` : ''}${l.zeit ? `, ${l.zeit} Uhr` : ''}` : 'Datum, Uhrzeit und Fach erkenne ich im Text: „Zahnarzt 14.1. um 15:30“, „Bio Klausur am 20.1.“'}</p>
    <div class="finfuss"><button class="knopf haupt-k" disabled=${!rest}><${Icon} n="plus" g=${20} />Eintragen</button><${Knopf} art="still" onClick=${() => zu()}>Fertig<//></div></form>`;
}

const W = [
  ['aufgaben', 'list-todo', (x) => [x.t, x.notiz], (x) => (x.faellig ? relativ(x.faellig) : 'Aufgabe'), (x) => () => aufgabeDialog(x)],
  ['pruefungen', 'graduation-cap', (x) => [x.t, x.art, fach(x.fach)?.name], (x) => `Prüfung, ${fmt(x.tag)}`, () => ['schule']],
  ['termine', 'calendar', (x) => [x.t, x.ort, x.notiz], (x) => `Termin, ${fmt(x.tag)}`, () => ['heute', 'kalender']],
  ['tests', 'file-text', (x) => [x.t, fach(x.fach)?.name || x.fachName], (x) => `Test${fach(x.fach) ? ` in ${fach(x.fach).name}` : ''}`, (x) => ['schule', 'tests', x.id]],
  ['notizen', 'file-text', (x) => [x.t, x.x, x.kurz], (x) => (x.kurz || x.x || 'Frühere Unterlage').slice(0, 70), (x) => () => import('./bereiche/notizen.js').then((m) => m.notizZeigen(x.id))],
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
];
/* Seiten der Oberfläche: So findet man auch Bereiche, die nicht in der Leiste stehen */
const seiten = (n) => Object.entries(SEITEN).filter(([, [t]]) => t.toLowerCase().includes(n)).slice(0, 5).map(([s, [t, i]]) => ({ i, t, u: 'Seite öffnen', z: s.split('/') }));
export function Suche({ zu }) {
  const [q, s] = useState(''), [w, sw] = useState(null), r = useRef(); useEffect(() => { r.current?.focus(); }, []);
  const n = q.trim().toLowerCase(), t = n.length < 2 ? [] : [...seiten(n), ...W.flatMap(([k, i, f, u, z]) => liste(k).filter((x) => f(x).some((y) => String(y || '').toLowerCase().includes(n))).slice(0, 6).map((x) => ({ i, t: f(x)[0] || f(x)[1], u: u(x), z: z(x) })))];
  return html`<form class="reihe eng" onSubmit=${(e) => { e.preventDefault(); if (n) wikiSuche(q, 5).then(sw).catch(() => toast('Wikipedia ist nicht erreichbar.', { art: 'warn' })); }}><input ref=${r} type="search" aria-label="Suchen" placeholder="In allen Bereichen suchen" value=${q} onInput=${(e) => { s(e.target.value); sw(null); }} /></form>
    <div class="liste">${t.map((x) => html`<button type="button" class="zeile" onClick=${() => { zu(); typeof x.z === 'function' ? x.z() : globalThis.tagwerk.gehe(...x.z); }}><${Icon} n=${x.i} /><div><b>${x.t}</b><small>${x.u}</small></div><${Icon} n="chevron-right" g=${18} /></button>`)}</div>
    ${n.length > 1 && !t.length && html`<${Leer} i="search">In deinen Einträgen steht dazu nichts.<//>`}
    ${n.length > 1 && html`<div class="reihe"><${Knopf} i="globe" onClick=${() => wikiSuche(q, 6).then(sw).catch(() => toast('Wikipedia ist nicht erreichbar.', { art: 'warn' }))}>Bei Wikipedia nachschlagen<//><${Knopf} i="sparkles" onClick=${() => { zu(); globalThis.tagwerk.assistent('heute', { text: q, modus: 'recherche', los: true }); }}>Mit KI recherchieren<//></div>`}
    ${w && html`<div class="liste">${w.map((x) => html`<button type="button" class="zeile" onClick=${() => zeigQuelle({ art: 'wiki', ...x })}><${Icon} n="book-open" /><div><b>${x.t}</b><small>${x.x.slice(0, 120)}</small></div></button>`)}${!w.length && html`<p class="leise">Kein Artikel gefunden.</p>`}</div>`}`;
}
export { dialog, hole };
