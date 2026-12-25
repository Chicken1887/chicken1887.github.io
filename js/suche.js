/* Schnelleingabe und Suche über alle Bereiche */
import { html, Icon, Knopf, Segment, Feld, Wahl, toast, dialog, useState, useRef, useEffect, Leer } from './kern/ui.js';
import { liste, setze, hole } from './kern/store.js';
import { lesen, relativ, heute, plus, fmt } from './kern/zeit.js';
import { fachAus, faecher, fach, useUntis, useFerien, naechsteStunde } from './kern/plan.js';
import { wikiSuche } from './kern/quellen.js';
import { zeigQuelle } from './assistent.js';

const ARTEN = [['todo', 'Aufgabe', 'list-todo'], ['ha', 'Hausaufgabe', 'backpack'], ['pruefung', 'Prüfung', 'graduation-cap'], ['termin', 'Termin', 'calendar'], ['notiz', 'Notiz', 'notebook-pen'], ['video', 'Videoidee', 'clapperboard']];
function raten(t, b) {
  if (/\b(klausur|schulaufgabe|kurzarbeit|ex|stegreifaufgabe|abfrage|referat|test|prüfung|abitur)\b/i.test(t)) return 'pruefung';
  if (/\b(ha|hausaufgabe|hausi|aufgabe s\.|s\. ?\d+|seite \d+|nr\. ?\d+)\b/i.test(t)) return 'ha';
  if (/\b(video|reel|short|tiktok|idee)\b/i.test(t)) return 'video'; if (/^notiz\b/i.test(t)) return 'notiz';
  if (lesen(t).zeit) return 'termin'; if (fachAus(t)) return 'ha';
  return b === 'social' ? 'video' : 'todo';
}
export function Neu({ zu, b, art: a0 }) {
  const [t, s] = useState(''), [wahl, sw] = useState(a0 || ''), [tag, st] = useState(null), [fid, sf] = useState(null), r = useRef(), untis = useUntis(), fer = useFerien();
  useEffect(() => { r.current?.focus(); }, []);
  const art = wahl || raten(t, b), l = lesen(t), f = fid ?? (fachAus(t)?.id || ''), nt = art === 'ha' && f ? naechsteStunde(f, untis, fer) : '', T = tag ?? (l.tag || nt || (art === 'termin' ? heute() : '')), rest = l.rest.replace(/^(ha|hausaufgabe|notiz|termin|aufgabe|idee|video)\s*:?\s+/i, '');
  const los = (e) => {
    e.preventDefault(); if (!rest) return; let x = rest; const F = fach(f); if (F && ['ha', 'pruefung'].includes(art)) { const q = [F.name, F.kurz].filter(Boolean).map((y) => y.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'); x = x.replace(new RegExp(`^(${q})\\s*:?\\s+`, 'i'), '') || rest; }
    if (art === 'todo' || art === 'ha') setze('aufgaben', { art, t: x, faellig: T, zeit: l.zeit || '', fach: art === 'ha' ? f : '', prio: 0 });
    else if (art === 'pruefung') { const m = x.match(/\b(klausur|schulaufgabe|kurzarbeit|ex|stegreifaufgabe|abfrage|referat|test|abitur)\b/i); setze('pruefungen', { art: m ? m[0][0].toUpperCase() + m[0].slice(1) : 'Prüfung', t: m ? x.replace(m[0], '').replace(/\s+/g, ' ').trim() : x, fach: f, tag: T || plus(heute(), 7), von: l.zeit || '', stoff: [], plan: [] }); } else if (art === 'termin') setze('termine', { art: 'termin', t: x, tag: T || heute(), von: l.zeit || '', bis: '', erinnern: l.zeit ? 30 : '' });
    else if (art === 'notiz') setze('notizen', { t: x.slice(0, 80), x: x.length > 80 ? x : '', fach: f }); else setze('videos', { t: x, status: 'idee', platt: ['yt'], tag: T });
    toast(`${ARTEN.find((q) => q[0] === art)[1]} eingetragen${T ? `, ${relativ(T)}` : ''}`); s(''); st(null); sf(null); sw(a0 || ''); r.current?.focus();
  };
  return html`<form class="stapel" onSubmit=${los}><input ref=${r} aria-label="Was willst du eintragen?" placeholder="z. B. Mathe S. 23 Nr. 4 bis Freitag" value=${t} onInput=${(e) => s(e.target.value)} />
    <${Segment} name="Art" wert=${art} tun=${sw} optionen=${ARTEN.map(([k, n]) => [k, n])} />
    <div class="formular">${art !== 'notiz' && html`<${Feld} name=${art === 'ha' || art === 'todo' ? 'Fällig' : art === 'video' ? 'Geplant für' : 'Datum'}><input type="date" value=${T} onInput=${(e) => st(e.target.value)} /><//>`}${['ha', 'pruefung', 'notiz'].includes(art) && html`<${Feld} name="Fach"><${Wahl} value=${f} onChange=${(e) => sf(e.target.value)} optionen=${[['', 'Kein Fach'], ...faecher().map((x) => [x.id, x.name])]} /><//>`}</div>
    <p class="leise">${rest ? html`<b>${rest}</b>${T ? `, ${relativ(T)} (${fmt(T)})` : ''}${l.zeit ? `, ${l.zeit} Uhr` : ''}${nt && !tag && !l.tag ? ', zur nächsten Stunde' : ''}` : 'Datum, Uhrzeit und Fach erkenne ich im Text: „Zahnarzt 14.1. um 15:30“, „Bio Klausur am 20.1.“'}</p>
    <div class="finfuss"><button class="knopf haupt-k" disabled=${!rest}><${Icon} n="plus" g=${20} />Eintragen</button><${Knopf} art="still" onClick=${() => zu()}>Fertig<//></div></form>`;
}

const W = [
  ['aufgaben', 'list-todo', (x) => [x.t, x.notiz], (x) => (x.faellig ? relativ(x.faellig) : 'Aufgabe'), () => ['schule', 'aufgaben']],
  ['pruefungen', 'graduation-cap', (x) => [x.t, x.art, fach(x.fach)?.name], (x) => `Prüfung, ${fmt(x.tag)}`, () => ['schule', 'aufgaben']],
  ['termine', 'calendar', (x) => [x.t, x.ort, x.notiz], (x) => `Termin, ${fmt(x.tag)}`, () => ['heute', 'kalender']],
  ['notizen', 'notebook-pen', (x) => [x.t, x.x], (x) => (x.x || 'Notiz').slice(0, 70), (x) => ['schule', 'notizen', x.id]],
  ['stapel', 'layers', (x) => [x.t], () => 'Kartenstapel', (x) => ['schule', 'karten', x.id]],
  ['karten', 'layers', (x) => [x.v, x.r], (x) => x.r.slice(0, 70), (x) => ['schule', 'karten', x.st]],
  ['stuecke', 'music', (x) => [x.t, x.wer], (x) => x.wer || 'Stück', () => ['musik', 'ueben']],
  ['lieder', 'music', (x) => [x.t], () => 'Eigenes Stück', (x) => ['musik', 'noten', x.id]],
  ['werke', 'music', (x) => [x.t, x.wer, x.samml], (x) => x.wer || 'Digitale Noten', (x) => ['musik', 'noten', x.id]],
  ['blaetter', 'file-text', (x) => [x.t, x.wer], () => 'Notenmappe', () => ['musik', 'blaetter']],
  ['training', 'dumbbell', (x) => [x.t, x.art, x.notiz], (x) => `Training, ${fmt(x.tag)}`, () => ['sport', 'tagebuch']],
  ['videos', 'clapperboard', (x) => [x.t, x.skript], (x) => `Video, ${x.status}`, (x) => ['social', 'videos', x.id]],
];
export function Suche({ zu }) {
  const [q, s] = useState(''), [w, sw] = useState(null), r = useRef(); useEffect(() => { r.current?.focus(); }, []);
  const n = q.trim().toLowerCase(), t = n.length < 2 ? [] : W.flatMap(([k, i, f, u, z]) => liste(k).filter((x) => f(x).some((y) => String(y || '').toLowerCase().includes(n))).slice(0, 6).map((x) => ({ i, t: f(x)[0] || f(x)[1], u: u(x), z: z(x) })));
  return html`<form class="reihe eng" onSubmit=${(e) => { e.preventDefault(); if (n) wikiSuche(q, 5).then(sw).catch(() => toast('Wikipedia ist nicht erreichbar.', { art: 'warn' })); }}><input ref=${r} type="search" aria-label="Suchen" placeholder="In allen Bereichen suchen" value=${q} onInput=${(e) => { s(e.target.value); sw(null); }} /></form>
    <div class="liste">${t.map((x) => html`<button type="button" class="zeile" onClick=${() => { zu(); globalThis.tagwerk.gehe(...x.z); }}><${Icon} n=${x.i} /><div><b>${x.t}</b><small>${x.u}</small></div><${Icon} n="chevron-right" g=${18} /></button>`)}</div>
    ${n.length > 1 && !t.length && html`<${Leer} i="search">In deinen Einträgen steht dazu nichts.<//>`}
    ${n.length > 1 && html`<div class="reihe"><${Knopf} i="globe" onClick=${() => wikiSuche(q, 6).then(sw).catch(() => toast('Wikipedia ist nicht erreichbar.', { art: 'warn' }))}>Bei Wikipedia nachschlagen<//><${Knopf} i="sparkles" onClick=${() => { zu(); globalThis.tagwerk.assistent('heute', { text: q, modus: 'recherche' }); }}>Mit KI recherchieren<//></div>`}
    ${w && html`<div class="liste">${w.map((x) => html`<button type="button" class="zeile" onClick=${() => zeigQuelle({ art: 'wiki', ...x })}><${Icon} n="book-open" /><div><b>${x.t}</b><small>${x.x.slice(0, 120)}</small></div></button>`)}${!w.length && html`<p class="leise">Kein Artikel gefunden.</p>`}</div>`}`;
}
export { dialog, hole };
