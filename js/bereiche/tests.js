/* Tests: aus Fotos alter Tests, Unterrichtsmaterial und der eigenen Einschätzung einen neuen Test machen. Gespeichert wird nur der fertige Test */
import { html, Icon, Knopf, Karte, Leer, Segment, Feld, Wahl, toast, cx, pl, waehlen, bildKlein, pdfText, useState, useEffect } from '../kern/ui.js';
import { bringe } from '../kern/spass.js';
import { liste, hole, setze, aendere, wert, setWert } from '../kern/store.js';
import { entferne, useAuswahl, AuswahlKnopf, AuswahlLeiste } from '../kern/weg.js';
import { faecher, fach, fachAus, fachFarbe } from '../kern/plan.js';
import { ki, kiJson } from '../kern/ki.js';
import { ARTEN, STUFEN, GRENZE, minutenFuer, artAus, lesAuftrag, auftrag, formOk, testAus, loesAuftrag, loesOk, mitLoesung } from '../kern/testbau.js';
import { fachNeu } from './notenbuch.js';
import Testblatt from './testblatt.js';
const gehe = (...a) => globalThis.tagwerk.gehe(...a), MAX = 12;

/* ---------- Erstellen, läuft weiter, auch wenn man die Seite wechselt ---------- */
let lauf = null; const loest = new Set(), horcher = new Set(), melde = () => horcher.forEach((f) => f());
const useLauf = () => { const [, s] = useState(0); useEffect(() => { const f = () => s((x) => x + 1); horcher.add(f); return () => horcher.delete(f); }, []); return lauf; };
const frisch = () => ({ alt: [], stoff: [], selbst: '', fach: '', art: 'sa', stufe: 'normal', min: 0 });
let entwurf = frisch();
/* Öffnet das Formular mit Angaben, zum Beispiel aus einer eingetragenen Prüfung */
export function testNeu(o = {}) { entwurf = { ...frisch(), ...o, art: o.art ? artAus(o.art) : 'sa' }; gehe('schule', 'tests', 'neu'); }
const schritt = (t) => { if (lauf) { lauf.schritt = t; melde(); } };
/* Bilder und PDFs zu Text. Die KI sieht höchstens drei Bilder auf einmal */
async function lesen(L, alt, signal, zaehl) {
  const text = [], bilder = [];
  for (const f of L) { if (/pdf/i.test(f.type) || /\.pdf$/i.test(f.name)) { const p = await pdfText(f, 40, MAX); if (p.text) text.push(p.text); bilder.push(...p.bilder); } else { let d = await bildKlein(f, 1600, 0.8); if (d.length > 900000) d = await bildKlein(f, 1300, 0.7); bilder.push(d); } }
  for (let i = 0; i < bilder.length; i += 3) { zaehl(Math.min(3, bilder.length - i)); text.push((await ki(lesAuftrag(alt), { bilder: bilder.slice(i, i + 3), stufe: 'bild', max: 6000, signal })).text); }
  return text.join('\n\n').trim();
}
async function erstellen(o) {
  if (lauf) return; lauf = { ctl: new AbortController(), schritt: 'Fängt an' }; melde(); const signal = lauf.ctl.signal; let id = '';
  try {
    let n = 0; const zaehl = (k) => { schritt(`Liest ${o.alt.length + o.stoff.length > 1 ? 'deine Unterlagen' : 'deine Unterlage'}, ab Bild ${n + 1}`); n += k; }; if (o.alt.length + o.stoff.length) schritt('Öffnet deine Dateien');
    const alt = await lesen(o.alt, true, signal, zaehl), stoff = await lesen(o.stoff, false, signal, zaehl); if (!alt && !stoff && !o.selbst.trim()) throw { msg: 'Auf den Bildern war nichts zu lesen. Fotografiere sie noch einmal bei mehr Licht.' };
    if (alt.length > GRENZE.alt || stoff.length > GRENZE.stoff) toast('Das war sehr viel Stoff. Für den Test zählt der Anfang.', { ms: 6000 });
    schritt('Schreibt den Test'); const F = fach(o.fach), v = { ...o, alt, stoff, selbst: o.selbst.trim(), fach: F?.name || '', faecher: faecher().map((f) => f.name) }, { json } = await kiJson(auftrag(v), { stufe: 'stark', max: 8000, warm: 0.6, frisch: true, form: formOk, signal });
    const t = testAus(json, v); if (!t.aufgaben.length) throw { msg: 'Die KI hat keine Aufgaben geliefert. Versuch es noch einmal.' };
    /* Fach zuordnen. Kennt die Seite es noch nicht, wird es angelegt */
    let f = F || fachAus(t.fachName) || (!t.fachName && fachAus(t.t)) || null, neu = false; if (!f && t.fachName) { f = fachNeu(t.fachName); neu = true; }
    id = setze('tests', { ...t, fach: f?.id || '', neu: Date.now() }).id; entwurf = { ...frisch(), art: o.art, stufe: o.stufe };
    schritt('Löst den Test und schreibt den Erwartungshorizont'); try { await loesen(id, signal); } catch (e) { if (e.code !== 'abgebrochen') toast('Der Test ist fertig, die Lösungen fehlen noch. Du kannst sie im Test erstellen lassen.', { ms: 7000 }); }
    lauf = null; melde(); if (neu) toast(`Fach „${f.name}“ neu angelegt`); if (/^#\/schule\/tests\/neu/.test(location.hash)) gehe('schule', 'tests', id); else bringe('Dein Test ist fertig.', { knopf: 'Öffnen', ms: 12000, tun: () => gehe('schule', 'tests', id) });
  } catch (e) { lauf = null; melde(); if (e.code !== 'abgebrochen') toast(e.msg || 'Das hat nicht geklappt. Versuch es noch einmal.', { art: 'warn', ms: 8000 }); }
}
async function loesen(id, signal) { const { json } = await kiJson(loesAuftrag(hole('tests', id)), { stufe: 'stark', max: 8000, frisch: true, form: loesOk, signal }), t = hole('tests', id); if (t) setze('tests', mitLoesung(t, json)); }
async function nachloesen(id) { if (loest.has(id)) return false; loest.add(id); melde(); let ok = true; try { await loesen(id); } catch (e) { ok = false; toast(e.msg || 'Das hat nicht geklappt.', { art: 'warn', ms: 6000 }); } loest.delete(id); melde(); return ok; }
const Fortschritt = () => { const l = useLauf(); return l && html`<section class="karte" role="status"><div class="reihe zw"><div><b>Dein Test entsteht</b><p class="leise tipptipp">${l.schritt} <span>·</span><span>·</span><span>·</span></p></div><${Knopf} art="klein still" onClick=${() => l.ctl.abort()}>Abbrechen<//></div><p class="leise klein">Lass Tagwerk so lange offen. In andere Bereiche darfst du wechseln.</p></section>`; };

/* ---------- Formular ---------- */
function Quelle({ name, hinweis, l, tun }) {
  const [url, su] = useState([]); useEffect(() => { const u = l.map((f) => (f.type.startsWith('image/') ? URL.createObjectURL(f) : '')); su(u); return () => u.forEach((x) => x && URL.revokeObjectURL(x)); }, [l]);
  return html`<div class="tquell"><div><div><b>${name}</b><small>${hinweis}</small></div><${Knopf} art="klein" i="camera" onClick=${async () => { const d = (await waehlen('image/*,application/pdf', true)).filter((f) => f.type.startsWith('image/') || /pdf$/i.test(f.type + f.name)), n = [...l, ...d]; if (n.length > MAX) toast(`Höchstens ${MAX} Dateien pro Feld.`); if (d.length) tun(n.slice(0, MAX)); }}>Dazu<//></div>${l.length > 0 && html`<div class="tbild">${l.map((f, i) => html`<button type="button" key=${f.name + i} aria-label=${`${f.name} entfernen`} onClick=${() => tun(l.filter((_, k) => k !== i))}>${url[i] ? html`<img src=${url[i]} alt="" />` : f.name.slice(0, 26)}<${Icon} n="x" g=${18} /></button>`)}</div>`}</div>`;
}
function Formular() {
  const [f, s] = useState(entwurf), l = useLauf(), set = (o) => { entwurf = { ...entwurf, ...o }; s(entwurf); }, jgst = wert('jahrgang', 12), fn = faecher().find((q) => q.id === f.fach)?.name, min = minutenFuer(f.art, jgst, f.min, fn), da = f.alt.length || f.stoff.length || f.selbst.trim().length > 2;
  return html`<div class="reihe"><${Knopf} art="klein" i="arrow-left" onClick=${() => gehe('schule', 'tests')}>Alle Tests<//></div><${Fortschritt} />
    ${!l && html`<div class="raster"><${Karte} titel="Woraus soll der Test entstehen?"><p class="leise">Eine Angabe reicht, mehr macht ihn genauer.</p><${Quelle} name="Alte Tests" hinweis="Fotos oder PDF. Aufbau und Stil werden übernommen" l=${f.alt} tun=${(alt) => set({ alt })} /><${Quelle} name="Unterrichtsmaterial" hinweis="Heft, Buch oder Arbeitsblatt" l=${f.stoff} tun=${(stoff) => set({ stoff })} /><${Feld} name="Deine Einschätzung"><textarea style="min-height:110px" placeholder="Was kommt dran, was fällt dir schwer? Zum Beispiel: Integrale, Flächen zwischen zwei Graphen. Sachaufgaben liegen mir nicht." value=${f.selbst} onInput=${(e) => set({ selbst: e.target.value })}></textarea><//><p class="leise klein">Fotos und PDFs liest die KI einmal, gespeichert werden sie nicht.</p><//>
    <${Karte} titel="Wie soll er sein?"><${Feld} name="Schwierigkeit" hinweis=${STUFEN[f.stufe][2]}><${Segment} class="eng" name="Schwierigkeit" wert=${f.stufe} tun=${(stufe) => set({ stufe })} optionen=${Object.entries(STUFEN).map(([k, x]) => [k, x[0]])} /><//><div class="formular"><${Feld} name="Testart" hinweis=${ARTEN[f.art][1]}><${Wahl} value=${f.art} onChange=${(e) => set({ art: e.target.value })} optionen=${Object.entries(ARTEN).map(([k, x]) => [k, x[0]])} /><//><${Feld} name="Dauer"><${Wahl} value=${min} onChange=${(e) => set({ min: +e.target.value })} optionen=${ARTEN[f.art][2](jgst, fn).map((m) => [m, `${m} Minuten`])} /><//><${Feld} name="Jahrgangsstufe"><${Wahl} value=${jgst} onChange=${(e) => setWert('jahrgang', +e.target.value)} optionen=${[5, 6, 7, 8, 9, 10, 11, 12, 13].map((j) => [j, `${j}. Klasse`])} /><//><${Feld} name="Fach"><${Wahl} value=${f.fach} onChange=${(e) => set({ fach: e.target.value })} optionen=${[['', 'Von selbst erkennen'], ...faecher().map((q) => [q.id, q.name])]} /><//></div><${Knopf} art="haupt-k" disabled=${!da} onClick=${() => erstellen({ ...f, jgst, min })}>Test erstellen<//>${!da && html`<p class="leise klein">Füge ein Foto dazu oder schreib, was drankommt.</p>`}<//></div>`}`;
}

/* ---------- Liste ---------- */
export const TestZeile = ({ t, w }) => { const an = hole('tinte', t.id); return html`<button type="button" class=${cx('zeile', w?.k(t.id))} aria-pressed=${w?.an ? w.da(t.id) : undefined} onClick=${() => (w?.an ? w.tippe(t.id) : gehe('schule', 'tests', t.id))}><span class="balk" style=${`--p:${fachFarbe(t.fach)}`}></span><div><b>${t.t}</b><small>${[fach(t.fach)?.name || t.fachName, ARTEN[t.art]?.[0], `${t.min} Min.`, STUFEN[t.stufe]?.[0], an && 'angefangen'].filter(Boolean).join(', ')}</small></div>${!w?.an && html`<${Icon} n="chevron-right" g=${18} />`}</button>`; };
const sortiert = () => liste('tests').sort((a, b) => (b.neu || b.u) - (a.neu || a.u));
/* Karte der Übersicht */
export function TestKarte() { const l = sortiert(); useLauf(); return html`<${Karte} titel="Tests" zu=${() => gehe('schule', 'tests')}>${lauf ? html`<p class="leise tipptipp">${lauf.schritt} <span>·</span><span>·</span><span>·</span></p>` : !l.length && html`<p class="leise">Fotografiere alte Tests oder dein Heft, und die KI macht daraus einen neuen Test. Ausfüllen kannst du ihn mit dem Apple Pencil.</p>`}${l.length > 0 && html`<div class="liste">${l.slice(0, 4).map((t) => html`<${TestZeile} t=${t} key=${t.id} />`)}</div>`}<div class="reihe"><${Knopf} art="haupt-k" i="plus" onClick=${() => gehe('schule', 'tests', 'neu')}>Test erstellen<//></div><//>`; }
function Alle() {
  const [f, sf] = useState(''), w = useAuswahl(), alle = sortiert(), da = [...new Set(alle.map((t) => t.fach))].filter(fach), l = alle.filter((t) => !f || t.fach === f);
  return html`<${Fortschritt} /><div class="reihe zw"><div class="reihe">${da.length > 1 && [html`<button type="button" class="chip" key="" aria-pressed=${!f} onClick=${() => sf('')}>Alle</button>`, ...da.map((x) => html`<button type="button" class="chip" key=${x} aria-pressed=${f === x} onClick=${() => sf(f === x ? '' : x)}><span class="punkt" style=${`--p:${fachFarbe(x)}`}></span>${fach(x).name}</button>`)]}</div><div class="reihe">${alle.length > 0 && html`<${AuswahlKnopf} w=${w} />`}<${Knopf} art="haupt-k" i="plus" onClick=${() => gehe('schule', 'tests', 'neu')}>Test erstellen<//></div></div>
    <section class="karte">${l.length ? html`<div class="liste">${l.map((t) => html`<${TestZeile} t=${t} w=${w} key=${t.id} />`)}</div>` : html`<${Leer}>Noch keine Tests. Fotografiere alte Tests oder dein Heft, oder schreib einfach, was drankommt.<//>`}</section><${AuswahlLeiste} w=${w} ids=${l.map((t) => t.id)} name=${(n) => pl(n, 'Test', 'Tests')} tun=${(ids) => entferne(ids.map((id) => ['tests', id]), pl(ids.length, 'Test', 'Tests'))} />`;
}
export default function Tests({ r }) {
  useLauf(); if (r[0] === 'neu') return html`<${Formular} />`; const t = r[0] && hole('tests', r[0]);
  return t ? html`<${Testblatt} key=${t.id} t=${t} loest=${loest.has(t.id)} loesen=${() => nachloesen(t.id)} />` : html`<${Alle} />`;
}
