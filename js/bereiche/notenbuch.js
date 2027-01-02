/* Noten: eintragen, einscannen, gewichten, Schnitte rechnen */
import { html, Knopf, Karte, Leer, Segment, Feld, Wahl, Schalter, Sicher, Linie, dialog, toast, cx, pl, zahl, waehlen, bildKlein, pdfText, useState, FARBEN } from '../kern/ui.js';
import { liste, hole, setze, wert, setWert, uid } from '../kern/store.js';
import { entferne } from '../kern/weg.js';
import { heute, fmt } from '../kern/zeit.js';
import { fach, faecher, fachAus } from '../kern/plan.js';
import { kiJson } from '../kern/ki.js';
import { konto } from '../kern/konto.js';
import { Zahnrad } from '../kern/anpassen.js';
import { Anmeldung } from '../app.js';

/* ---------- Arten und Gewichte ---------- */
export const PRUEFARTEN = ['Klausur', 'Schulaufgabe', 'Kurzarbeit', 'Stegreifaufgabe', 'Referat', 'Abfrage', 'Abiturprüfung', 'Prüfung'];
export const NOTENARTEN = [...PRUEFARTEN, 'Mündliche Note', 'Praktische Note', 'Projekt', 'Sonstige'], ZEUGNIS = 'Zeugnisnote';
const GROSS = ['Klausur', 'Schulaufgabe', 'Abiturprüfung'];
export const punkte = () => wert('notenart', 'punkte') === 'punkte';
const regeln = () => ({ gew: 'auto', arten: {}, gruppen: {}, zeugnis: true, ...wert('gewichte', {}) });
/* Reihenfolge: Einstellung im Fach, dann die allgemeine, dann der Standard */
export const gruppeVon = (typ, fid) => fach(fid)?.gruppen?.[typ] || regeln().gruppen[typ] || (GROSS.includes(typ) ? 'gross' : 'klein');
export const gewichtVon = (typ, fid) => fach(fid)?.arten?.[typ] ?? regeln().arten[typ] ?? 1;
export const teilungVon = (fid) => fach(fid)?.gew ?? regeln().gew;
const gruppe = (n) => (n.typ ? gruppeVon(n.typ, n.fach) : n.art === 'gross' ? 'gross' : 'klein');
const gewicht = (n) => (n.gewk || 1) * (n.typ ? gewichtVon(n.typ, n.fach) : 1);

/* ---------- Rechnen ---------- */
export const hjVon = (t) => { const y = +t.slice(0, 4), md = t.slice(5); return md >= '08-01' ? `${y}-1` : md < '02-15' ? `${y - 1}-1` : `${y - 1}-2`; };
const hjName = (h) => { const [y, n] = h.split('-'); return `${n}. Halbjahr ${y.slice(2)}/${String(+y + 1).slice(2)}`; };
const hjTag = (h) => { const [y, n] = h.split('-'), t = `${+y + 1}-${n === '1' ? '02-12' : '07-28'}`; return hjVon(heute()) === h && t > heute() ? heute() : t; };
const mittel = (l) => { const g = l.reduce((s, n) => s + gewicht(n), 0); return g > 0 ? l.reduce((s, n) => s + n.wert * gewicht(n), 0) / g : null; };
function einzeln(fid, n) {
  let v = teilungVon(fid); if (v === 'direkt') return mittel(n);
  /* § 28 GSO: Ab drei Schulaufgaben im Schuljahr zählen sie doppelt. In der Oberstufe mit Punkten gibt es nie so viele */
  if (v === 'auto') { const J = new Set(n.map((x) => hjVon(x.tag).slice(0, 4))), da = new Set(liste('noten').map((x) => x.id)); v = !punkte() && [...liste('noten'), ...n.filter((x) => !da.has(x.id))].filter((x) =>      // gedachte Noten aus „Was brauche ich?“ zählen mit
     x.fach === fid && gruppe(x) === 'gross' && x.typ !== ZEUGNIS && J.has(hjVon(x.tag).slice(0, 4))).length > 2 ? 2 : 1; }
  const g = mittel(n.filter((x) => gruppe(x) === 'gross')), k = mittel(n.filter((x) => gruppe(x) !== 'gross')); return g === null ? k : k === null ? g : (g * v + k) / (v + 1);
}
export function fachSchnitt(fid, l = notenJetzt()) {
  const alle = l.filter((x) => x.fach === fid), n = alle.filter((x) => x.typ !== ZEUGNIS), z = alle.filter((x) => x.typ === ZEUGNIS);
  if (!z.length || !regeln().zeugnis) return einzeln(fid, n);
  /* Eine Zeugnisnote ist das Ergebnis ihres Halbjahres und ersetzt dort die Einzelnoten */
  const H = [...new Set(alle.map((x) => hjVon(x.tag)))].map((h) => z.filter((x) => hjVon(x.tag) === h).at(-1)?.wert ?? einzeln(fid, n.filter((x) => hjVon(x.tag) === h))).filter((x) => x !== null);
  return H.length ? H.reduce((a, b) => a + b, 0) / H.length : null;
}
export const notenJetzt = (h = wert('hj', '') || hjVon(heute())) => liste('noten').filter((n) => h === 'alle' || (h.length === 4 ? hjVon(n.tag).startsWith(h) : hjVon(n.tag) === h));      // „2026“ ist das ganze Schuljahr 26/27
/* Schnitte: jeder hat eigene Gewichte je Fach, 0 heißt zählt nicht */
export const schnitte = () => wert('schnitte', [{ id: 'gesamt', name: 'Gesamtschnitt', g: {} }]);
const schnittAn = () => schnitte().find((s) => s.id === wert('schnittAn', 'gesamt')) || schnitte()[0];
export function gesamt(l = notenJetzt(), s = schnittAn()) {
  let a = 0, b = 0; for (const f of new Set(l.map((n) => n.fach))) { if (!fach(f)) continue; const g = s.g[f] ?? 1, w = fachSchnitt(f, l); if (w === null || !g) continue; a += w * g; b += g; } return b ? a / b : null;
}
export const alsNote = (p) => Math.max(1, (17 - p) / 3);

/* ---------- Eintragen ---------- */
export function fachNeu(name) {
  const da = faecher().map((f) => f.farbe), k = { Mathematik: 'M', Deutsch: 'D', Englisch: 'E', Physik: 'Ph', Biologie: 'Bio', Chemie: 'C', Geschichte: 'G', Musik: 'Mu', Sport: 'Spo', Latein: 'L', Französisch: 'F', Geographie: 'Geo', Informatik: 'Inf', Kunst: 'Ku', Religion: 'Rel', Ethik: 'Eth', 'Politik und Gesellschaft': 'PuG', 'Wirtschaft und Recht': 'WR', Spanisch: 'Sp', 'W-Seminar': 'W-Sem', 'P-Seminar': 'P-Sem' }[name];
  return setze('faecher', { name, kurz: k || name.slice(0, 3), farbe: FARBEN.find((f) => !da.includes(f)) || FARBEN[faecher().length % FARBEN.length] });
}
const GEW = [[0, 'zählt nicht'], [0.5, 'halb'], [1, 'einfach'], [1.5, '1,5-fach'], [2, 'doppelt'], [3, 'dreifach'], [4, 'vierfach']];
const FachWahl = (p) => html`<${Wahl} ...${p} optionen=${[['', 'Auswählen'], ...faecher().map((q) => [q.id, q.name])]} />`;
export const noteDialog = (x = {}) => dialog(x.id ? 'Note' : 'Neue Note', NoteDialog, { p: { x } });
function NoteDialog({ zu, x }) {
  const P = punkte(), [f, s] = useState({ fach: '', wert: P ? 10 : 2, tag: heute(), t: '', ...x, typ: x.typ || (x.id ? (x.art === 'gross' ? 'Schulaufgabe' : 'Sonstige') : wert('letzteArt', 'Kurzarbeit')) }), set = (o) => s({ ...f, ...o }), z = f.typ === ZEUGNIS;
  return html`<div class="formular"><${Feld} name="Fach"><${FachWahl} value=${f.fach} onChange=${(e) => set({ fach: e.target.value })} /><//><${Feld} name="Art" hinweis=${z ? 'Gilt als Ergebnis des Halbjahres' : `${gruppeVon(f.typ, f.fach) === 'gross' ? 'Großer' : 'Kleiner'} Nachweis, zählt ${zahl(gewichtVon(f.typ, f.fach), 2)}-fach`}><${Wahl} value=${f.typ} onChange=${(e) => set({ typ: e.target.value })} optionen=${[...NOTENARTEN, ZEUGNIS]} /><//></div><div class="feld"><span>${P ? 'Punkte' : 'Note'}</span><div class="punktw">${(P ? Array.from({ length: 16 }, (_, i) => 15 - i) : [1, 2, 3, 4, 5, 6]).map((n) => html`<button type="button" aria-pressed=${+f.wert === n} onClick=${() => set({ wert: n })}>${n}</button>`)}</div></div>
    <div class="formular"><${Feld} name="Datum"><input type="date" value=${f.tag} onInput=${(e) => e.target.value && set({ tag: e.target.value })} /><//><${Feld} name="Thema"><input value=${f.t} placeholder="z. B. Integralrechnung" onInput=${(e) => set({ t: e.target.value })} /><//>${!z && html`<${Feld} name="Nur diese Note"><${Wahl} value=${f.gewk || 1} onChange=${(e) => set({ gewk: +e.target.value })} optionen=${GEW.slice(1)} /><//>`}</div>
    <div class="finfuss"><${Knopf} art="haupt-k" disabled=${!f.fach} onClick=${() => { setze('noten', { ...f, art: z ? 'gross' : gruppeVon(f.typ, f.fach) }); if (!x.id) setWert('letzteArt', z ? 'Kurzarbeit' : f.typ); zu(); }}>Speichern<//>${x.id && html`<${Sicher} tun=${() => { entferne([['noten', x.id]], 'Note'); zu(); }}>Löschen<//>`}</div>`;
}

/* ---------- Einscannen ---------- */
const WORT = { 'sehr gut': 1, gut: 2, befriedigend: 3, ausreichend: 4, mangelhaft: 5, 'ungenügend': 6 };
/* Liest „2+“, „11“, „gut“ und rechnet bei Bedarf ins eingestellte System um */
export function notenWert(x, vonP, nachP) {
  const s = String(x ?? '').trim().toLowerCase().replace(',', '.'), m = s.match(/^(\d+(?:\.\d+)?)\s*([+-])?/), n = WORT[s] ?? (m ? +m[1] : NaN), t = m?.[2] === '+' ? 1 : m?.[2] === '-' ? -1 : 0;
  if (!Number.isFinite(n) || (vonP ? n < 0 || n > 15 : n < 1 || n > 6)) return null;
  if (vonP === nachP) return vonP ? Math.round(n) : n;
  return nachP ? (n >= 6 ? 0 : Math.max(0, Math.min(15, Math.round(17 - 3 * n) + t))) : Math.round(n) === 0 ? 6 : Math.ceil((16 - Math.round(n)) / 3);
}
const tagAus = (d) => { d = String(d || ''); if (/^\d\d-\d\d$/.test(d)) { const y = +heute().slice(0, 4); d = `${y}-${d}` > heute() ? `${y - 1}-${d}` : `${y}-${d}`; } return /^20\d\d-\d\d-\d\d$/.test(d) && !Number.isNaN(+new Date(d)) && d <= heute() && d > `${+heute().slice(0, 4) - 9}` ? d : ''; };
export function auslesen(j) {
  const zeugnis = j.quelle === 'zeugnis', vonP = j.system === 'punkte' || (j.system !== 'noten' && j.noten.some((n) => parseFloat(n.wert) > 6)), P = punkte(), sj = String(j.schuljahr || '').match(/20(\d\d)/), hj = zeugnis && sj ? `20${sj[1]}-${+j.halbjahr === 1 ? 1 : 2}` : '';
  const l = j.noten.map((n) => { const w = notenWert(n.wert, vonP, P); if (w === null || !String(n.fach || '').trim()) return null; const name = String(n.fach).trim().slice(0, 40), f = fachAus(name), typ = zeugnis ? ZEUGNIS : NOTENARTEN.includes(n.art) ? n.art : 'Sonstige', g = +n.gewicht; return { k: uid(), an: true, fach: f?.id || 'neu', name, wert: w, typ, tag: zeugnis ? '' : tagAus(n.datum), t: String(n.thema || '').slice(0, 80), roh: String(n.wert), ...(!zeugnis && g > 0 && g <= 4 && g !== 1 ? { gewk: g } : {}) }; }).filter(Boolean);
  return { zeugnis, vonP, hj: hj && hj <= hjVon(heute()) ? hj : hjVon(heute()), l };
}
const FRAGE = () => `Lies die Schulnoten aus den Bildern ab. Es ist ein Zeugnis, ein Notenbogen oder der Bildschirm einer Noten-App.
Form: {"quelle":"zeugnis" oder "liste","system":"punkte" (0 bis 15) oder "noten" (1 bis 6),"schuljahr":"2026/27 oder leer","halbjahr":1 oder 2 (Jahreszeugnis = 2),"noten":[{"fach":"ausgeschriebener Name","wert":"genau wie abgebildet, z. B. 2+ oder 11","art":"","datum":"JJJJ-MM-TT, ohne Jahr MM-TT, sonst leer","thema":"","gewicht":1}]}
"art" ist eine aus: ${NOTENARTEN.join(', ')}. SA = Schulaufgabe, KA = Kurzarbeit, Ex oder Stegi = Stegreifaufgabe, mdl. = Mündliche Note.
Jede einzelne Note ist ein Eintrag. Durchschnitte, Notenschnitte und Zwischensummen sind keine Noten, lass sie weg. Kommt eine Note auf zwei Bildern vor, nimm sie nur einmal. Trage nur ein, was du sicher lesen kannst, und rate nie. Namen von Personen und Bemerkungen gibst du nicht aus.`;
export const scanDialog = () => dialog('Noten einscannen', ScanDialog, { class: 'breitf schule' });
function ScanDialog({ zu }) {
  const [e, se] = useState(null), [laedt, sl] = useState(''), P = punkte();
  const los = async (kamera) => {
    const d = (await waehlen(kamera ? 'image/*' : 'image/*,application/pdf', true)).slice(0, 8); if (!d.length) return; let text = ''; const bi = []; sl('Bereitet die Bilder vor …');
    try { for (const x of d) if (/pdf$/i.test(x.type + x.name)) { const p = await pdfText(x, 6); text += p.text + '\n'; if (p.text.trim().length < 80) bi.push(...p.bilder); } else bi.push(await bildKlein(x, 1900, 0.85)); } catch { sl(''); return toast('Eine Datei ließ sich nicht lesen.', { art: 'warn' }); }
    const pakete = []; for (let i = 0; i < Math.min(8, bi.length); i += 2) pakete.push([bi.slice(i, i + 2), '']); if (text.trim().length >= 80) pakete.push([[], text.slice(0, 20000)]);
    const alle = []; let kopf = null, fehl = 0, msg = '';
    for (const [i, [b, t]] of pakete.entries()) { sl(pakete.length > 1 ? `Liest Teil ${i + 1} von ${pakete.length} …` : 'Liest die Noten …'); try { const { json } = await kiJson(FRAGE() + (t ? `\n\nText aus dem PDF:\n${t}` : ''), { ...(b.length ? { bilder: b, stufe: 'bild' } : { stufe: 'stark' }), privat: true, max: 5000, frisch: true, form: (j) => Array.isArray(j.noten) }); const a = auslesen(json); kopf ||= a; alle.push(...a.l); } catch (x) { fehl++; msg = x?.msg || ''; } }
    sl(''); if (!alle.length) return toast(msg || 'Ich habe keine Noten erkannt. Versuch es mit einem schärferen, geraden Bild.', { art: 'warn', ms: 7000 }); if (fehl) toast('Ein Teil der Bilder ließ sich nicht lesen.', { art: 'warn', ms: 6000 });
    se(markiere({ ...kopf, zeugnis: kopf.zeugnis, l: alle, tag: '' }));
  };
  /* Was schon eingetragen ist, wird nicht doppelt übernommen */
  function markiere(o) { const N = liste('noten'), benutzt = new Set(); return { ...o, l: o.l.map((x) => { const tag = x.tag, d = N.find((n) => !benutzt.has(n.id) && n.fach === x.fach && (n.typ || '') === x.typ && (x.typ === ZEUGNIS ? hjVon(n.tag) === o.hj : +n.wert === +x.wert && (tag ? n.tag === tag : hjVon(n.tag) === o.hj))); if (d) benutzt.add(d.id); return { ...x, da: d?.id || '', an: d ? x.typ === ZEUGNIS && +d.wert !== +x.wert : x.an }; }) }; }
  const set = (k, o) => se({ ...e, l: e.l.map((x) => (x.k === k ? { ...x, ...o } : x)) }), n = e?.l.filter((x) => x.an).length || 0;
  const nimm = () => { const neu = new Map(); for (const x of e.l) { if (!x.an) continue; let f = x.fach; if (f === 'neu') { const q = x.name.toLowerCase(); if (!neu.has(q)) neu.set(q, fachNeu(x.name).id); f = neu.get(q); } setze('noten', { ...(x.typ === ZEUGNIS && x.da ? hole('noten', x.da) : {}), fach: f, wert: +x.wert, typ: x.typ, art: x.typ === ZEUGNIS ? 'gross' : gruppeVon(x.typ, f), tag: x.tag || e.tag || hjTag(e.hj), t: x.t, ...(x.gewk ? { gewk: x.gewk } : {}) }); } if (e.hj !== hjVon(heute())) setWert('hj', e.hj); toast(`${pl(n, 'Note', 'Noten')} eingetragen`); zu(); };
  if (laedt) return html`<p class="mittel" role="status">${laedt}</p><p class="leise">Das dauert meist 10 bis 40 Sekunden.</p>`;
  if (!konto()) return html`<p>Zum Lesen der Bilder musst du angemeldet sein.</p><${Knopf} art="haupt-k" onClick=${() => { zu(); dialog('Anmelden', Anmeldung); }}>Anmelden<//>`;
  if (!e) return html`<p>Nimm ein Foto vom Zeugnis oder Screenshots aus deiner Noten-App. Du kannst mehrere Bilder oder ein PDF auf einmal wählen.</p><div class="reihe"><${Knopf} art="haupt-k" i="image" onClick=${() => los()}>Bilder oder PDF wählen<//></div><ul class="text"><li>Fotografiere gerade, hell und nah genug.</li><li>Decke Name, Geburtsdatum und Bemerkungen ab oder schneide sie weg. Die KI braucht nur Fächer und Noten.</li><li>Vor dem Eintragen siehst du alles zum Prüfen.</li></ul><p class="leise klein">Das Bild geht zum Lesen an ein KI-Modell. Tagwerk speichert es nicht.</p>`;
  const HJ = Array.from({ length: 6 }, (_, i) => { const [y, q] = hjVon(heute()).split('-').map(Number), z = y * 2 + q - 1 - i; return `${Math.floor(z / 2)}-${(z % 2) + 1}`; });
  return html`<p>${pl(e.l.length, 'Note', 'Noten')} erkannt. Vergleiche kurz mit dem Original, die KI kann sich verlesen.</p>${e.vonP !== P && html`<p class="fett">Umgerechnet in ${P ? 'Punkte' : 'Noten 1 bis 6'}</p>`}
    <div class="formular"><${Feld} name=${e.zeugnis ? 'Zeugnis für' : 'Noten ohne Datum gehören zu'}><${Wahl} value=${e.hj} onChange=${(x) => se(markiere({ ...e, hj: x.target.value }))} optionen=${[...new Set([...HJ, e.hj])].map((h) => [h, hjName(h)])} /><//></div>
    <div class="scanl">${e.l.map((x) => html`<div class=${cx('scanz', !x.an && 'aus')} key=${x.k}><${Schalter} an=${x.an} tun=${(an) => set(x.k, { an })}><b>${fach(x.fach)?.name || x.name}</b>${x.da ? html` <small class="leise">schon eingetragen</small>` : x.fach === 'neu' ? html` <small class="leise">neues Fach</small>` : ''}<//>
      <div class="scanf"><${Wahl} aria-label="Fach" value=${x.fach} onChange=${(v) => set(x.k, { fach: v.target.value })} optionen=${[...(x.fach === 'neu' || !fachAus(x.name) ? [['neu', `Neu: ${x.name}`]] : []), ...faecher().map((q) => [q.id, q.name])]} /><${Wahl} aria-label=${P ? 'Punkte' : 'Note'} value=${x.wert} onChange=${(v) => set(x.k, { wert: +v.target.value })} optionen=${[...new Set([...(P ? Array.from({ length: 16 }, (_, i) => 15 - i) : [1, 2, 3, 4, 5, 6]), x.wert])].map((w) => [w, `${zahl(w, 1)}${P ? ' P.' : ''}`])} /><${Wahl} aria-label="Art" value=${x.typ} onChange=${(v) => set(x.k, { typ: v.target.value })} optionen=${[...NOTENARTEN, ZEUGNIS]} />${x.typ !== ZEUGNIS && html`<input type="date" aria-label="Datum" value=${x.tag} onInput=${(v) => set(x.k, { tag: v.target.value })} />`}</div>${(x.t || e.vonP !== P) && html`<small class="leise">${[x.t, e.vonP !== P && `im Bild: ${x.roh}`].filter(Boolean).join(', ')}</small>`}</div>`)}</div>
    <div class="finfuss"><${Knopf} art="haupt-k" i="check" disabled=${!n} onClick=${nimm}>${pl(n, 'Note', 'Noten')} eintragen<//><${Knopf} art="still" onClick=${() => se(null)}>Andere Bilder<//></div>`;
}

/* ---------- Gewichtung ---------- */
const TEIL = [['auto', 'Automatisch: 1 : 1, ab drei Schulaufgaben 2 : 1'], ['0.5', '1 : 2'], ['1', '1 : 1'], ['1.5', '3 : 2'], ['2', '2 : 1'], ['3', '3 : 1'], ['direkt', 'Keine Trennung, nur nach Art']];
const teil = (v) => (v === '' ? undefined : v === 'direkt' || v === 'auto' ? v : +v);
/* Eine Zeile je Art. o: { arten, gruppen }, leer heißt: wie allgemein */
const ArtZeilen = ({ o, set, fid }) => html`<div class="gewl"><div class="gewz leise klein"><span>Art</span><span>Gruppe</span><span>Gewicht</span></div>${NOTENARTEN.map((t) => { const allg = regeln(), G = allg.gruppen[t] || (GROSS.includes(t) ? 'gross' : 'klein'), W = allg.arten[t] ?? 1, setz = (k, v) => { const n = { ...o[k] }; v === '' || v === undefined ? delete n[t] : (n[t] = v); set({ [k]: n }); }; return html`<div class="gewz" key=${t}><span>${t}</span><${Wahl} aria-label=${`Gruppe von ${t}`} value=${fid ? o.gruppen?.[t] || '' : G} onChange=${(e) => setz('gruppen', e.target.value)} optionen=${[...(fid ? [['', `(${G === 'gross' ? 'groß' : 'klein'})`]] : []), ['gross', 'groß'], ['klein', 'klein']]} /><${Wahl} aria-label=${`Gewicht von ${t}`} value=${fid ? o.arten?.[t] ?? '' : W} onChange=${(e) => setz('arten', e.target.value === '' ? '' : +e.target.value)} optionen=${[...(fid ? [['', `(${GEW.find((x) => x[0] === W)?.[1] || zahl(W, 1)})`]] : []), ...GEW]} /></div>`; })}</div>`;
function GewichtDialog({ zu }) {
  const o = regeln(), set = (x) => setWert('gewichte', { ...regeln(), ...x });
  return html`<p class="leise">Das gilt für alle Fächer. Einzelne Fächer kannst du danach abweichend einstellen.</p><${Feld} name="Große zu kleinen Leistungsnachweisen"><${Wahl} value=${String(o.gew)} onChange=${(e) => set({ gew: teil(e.target.value) })} optionen=${TEIL} /><//><${ArtZeilen} o=${o} set=${set} /><${Schalter} an=${o.zeugnis} tun=${(x) => set({ zeugnis: x })}>Zeugnisnote ersetzt die Einzelnoten ihres Halbjahres<//>
    <div class="feld"><span>Abweichende Fächer</span><div class="reihe">${faecher().map((f) => html`<button type="button" class="chip" aria-pressed=${eigen(f)} onClick=${() => fachGewicht(f)}>${f.name}</button>`)}</div></div><div class="finfuss"><${Knopf} art="haupt-k" onClick=${() => zu()}>Fertig<//><${Knopf} art="still" onClick=${() => setWert('gewichte', {})}>Standard<//></div>`;
}
const eigen = (f) => f.gew !== undefined || !!Object.keys(f.arten || {}).length || !!Object.keys(f.gruppen || {}).length;
export const fachGewicht = (f) => dialog(`Gewichtung in ${f.name}`, FachGewicht, { p: { fid: f.id } });
function FachGewicht({ zu, fid }) {
  const f = fach(fid), set = (x) => setze('faecher', { ...fach(fid), ...x }), a = TEIL.find((t) => t[0] === String(regeln().gew))?.[1]; if (!f) return null;
  return html`<p>Schnitt gerade: <b>${zahl(fachSchnitt(fid), 2)}</b></p><${Feld} name="Große zu kleinen Leistungsnachweisen"><${Wahl} value=${f.gew === undefined ? '' : String(f.gew)} onChange=${(e) => set({ gew: teil(e.target.value) })} optionen=${[['', `wie allgemein (${a})`], ...TEIL]} /><//><${ArtZeilen} o=${f} set=${set} fid=${fid} /><p class="leise klein">Werte in Klammern kommen aus der allgemeinen Gewichtung.</p><div class="finfuss"><${Knopf} art="haupt-k" onClick=${() => zu()}>Fertig<//><${Knopf} art="still" onClick=${() => set({ gew: undefined, arten: {}, gruppen: {} })}>Wie allgemein<//></div>`;
}
function SchnittDialog({ zu, id }) {
  const s = schnitte().find((x) => x.id === id), set = (o) => setWert('schnitte', schnitte().map((x) => (x.id === id ? { ...x, ...o } : x))); if (!s) return null;
  return html`<${Feld} name="Name"><input value=${s.name} onChange=${(e) => e.target.value.trim() && set({ name: e.target.value.trim() })} /><//><p>Ergebnis: <b>${zahl(gesamt(undefined, s), 2)}</b></p><div class="gewl">${faecher().map((f) => html`<div class="gewz zwei" key=${f.id}><span>${f.name}</span><${Wahl} aria-label=${`Gewicht von ${f.name}`} value=${s.g[f.id] ?? 1} onChange=${(e) => set({ g: { ...s.g, [f.id]: +e.target.value } })} optionen=${GEW} /></div>`)}</div><div class="finfuss"><${Knopf} art="haupt-k" onClick=${() => zu()}>Fertig<//>${schnitte().length > 1 && html`<${Sicher} art="still" tun=${() => { setWert('schnitte', schnitte().filter((x) => x.id !== id)); zu(); }}>Löschen<//>`}</div>`;
}
const schnittNeu = () => { const id = uid(); setWert('schnitte', [...schnitte(), { id, name: `Schnitt ${schnitte().length + 1}`, g: {} }]); setWert('schnittAn', id); dialog('Schnitt bearbeiten', SchnittDialog, { p: { id } }); };

/* Ein anderes Notensystem rechnet die vorhandenen Noten um. vorher merkt sich den alten Wert, damit hin und zurück nichts verloren geht */
function systemWechsel(x) {
  const P = punkte(), nach = x === 'punkte', L = liste('noten'); if (nach === P) return; setWert('notenart', x); if (!L.length) return;
  L.forEach((n) => { const w = n.vorher && n.vorher.p === nach && n.vorher.e === n.wert ? n.vorher.w : notenWert(n.wert, P, nach) ?? n.wert; setze('noten', { ...n, wert: w, vorher: { w: n.wert, p: P, e: w } }); });
  toast(`${pl(L.length, 'Note', 'Noten')} umgerechnet`, { knopf: 'Rückgängig', ms: 8000, tun: () => { L.forEach((n) => setze('noten', n)); setWert('notenart', P ? 'punkte' : 'noten'); } });
}

/* ---------- Ansicht ---------- */
export default function Noten() {
  const P = punkte(), h = wert('hj', '') || hjVon(heute()), l = notenJetzt(h), S = schnitte(), an = schnittAn(), g = gesamt(l), HJ = [...new Set([hjVon(heute()), h, ...liste('noten').map((n) => hjVon(n.tag))])].filter((x) => x !== 'alle' && x.length > 4).sort().reverse(), SJ = [...new Set(HJ.map((x) => x.slice(0, 4)))], F = faecher().filter((f) => l.some((n) => n.fach === f.id)), zu = (v) => (v === null ? 0 : P ? v / 15 : (6 - v) / 5), verlauf = [...l].sort((a, b) => (a.tag < b.tag ? -1 : 1)).map((n, i, a) => [n.tag, gesamt(a.slice(0, i + 1))]).filter((x) => x[1] !== null);
  return html`<div class="raster"><section class="karte farbig voll"><div class="reihe zw"><div>${g !== null ? html`<p class="gross">${zahl(g, 2)}</p><p>${an.name}${P ? `, entspricht Note ${zahl(alsNote(g), 2)}` : ''}</p>` : html`<p class="mittel">Noch keine Noten</p>`}</div><div class="reihe"><${Wahl} style="width:210px" aria-label="Zeitraum" value=${h} onChange=${(e) => setWert('hj', e.target.value === hjVon(heute()) ? '' : e.target.value)} optionen=${[...HJ.map((x) => [x, hjName(x)]), ...SJ.map((y) => [y, `Schuljahr ${y.slice(2)}/${String(+y + 1).slice(2)}`]), ...(SJ.length > 1 || h === 'alle' ? [['alle', 'Alle Schuljahre']] : [])]} /><${Knopf} i="camera" onClick=${scanDialog}>Einscannen<//><${Knopf} art="haupt-k" i="plus" onClick=${() => noteDialog()}>Note<//></div></div></section>
    <${Karte} titel="Fächer" i="book-open">${F.length ? F.map((f) => { const s = fachSchnitt(f.id, l), n = l.filter((x) => x.fach === f.id).sort((a, b) => (a.tag < b.tag ? -1 : 1)); return html`<div class="notenz" key=${f.id} style=${`--p:${f.farbe}`}><div class="reihe zw"><b>${f.name}</b><span class="reihe eng"><b class="mittel">${zahl(s, 1)}</b><${Zahnrad} name=${`Gewichtung in ${f.name}`} tun=${() => fachGewicht(f)} /></span></div><div class="fort"><i style=${`width:${zu(s) * 100}%`}></i></div><div class="reihe">${n.map((x) => html`<button type="button" class=${cx('notec', gruppe(x) === 'gross' && 'gr', x.typ === ZEUGNIS && 'zg')} title=${[x.typ, x.t].filter(Boolean).join(', ')} aria-label=${`${x.wert}, ${[x.typ, x.t].filter(Boolean).join(' ')} ${fmt(x.tag)}`} onClick=${() => noteDialog(x)}><b>${zahl(x.wert, 1)}</b>${x.typ && html`<small>${KURZ[x.typ] ?? x.typ.slice(0, 3)}</small>`}</button>`)}<button type="button" class="notec plus" aria-label="Note dazu" onClick=${() => noteDialog({ fach: f.id })}>+</button></div></div>`; }) : html`<${Leer} i="trending-up" knopf=${html`<${Knopf} i="camera" onClick=${scanDialog}>Zeugnis oder Screenshot einscannen<//>`}>Trag Noten ein oder scanne sie, dann siehst du Schnitt und Verlauf.<//>`}<//>
    <div class="stapel"><${Karte} titel="Schnitte" i="trending-up"><p class="leise klein">Jeder Schnitt gewichtet die Fächer auf seine Art, zum Beispiel nur Naturwissenschaften oder Leistungsfach doppelt.</p><div class="liste">${S.map((s) => html`<div class="zeile" key=${s.id}><button type="button" style="flex:1" aria-pressed=${s.id === an.id} onClick=${() => setWert('schnittAn', s.id)}><b>${s.name}</b><small>${s.id === an.id ? 'wird oben angezeigt' : 'antippen zum Anzeigen'}</small></button><b class="mittel">${zahl(gesamt(l, s), 2)}</b><${Zahnrad} name=${s.name} tun=${() => dialog('Schnitt bearbeiten', SchnittDialog, { p: { id: s.id } })} /></div>`)}</div><div class="reihe"><${Knopf} i="plus" onClick=${schnittNeu}>Neuer Schnitt<//><${Knopf} i="sliders-horizontal" onClick=${() => dialog('Gewichtung', GewichtDialog)}>Gewichtung der Arten<//></div><//><${Brauche} l=${l} P=${P} key=${P} />${verlauf.length > 2 && html`<${Karte} titel="Verlauf des Schnitts" i="trending-up"><${Linie} reihen=${[{ p: verlauf }]} x=${(t) => fmt(t, { day: 'numeric', month: 'numeric' })} von=${P ? 0 : 1} bis=${P ? 15 : 6} fmtY=${(v) => zahl(v, 0)} /><//>`}<${Karte} titel="Notensystem" i="settings"><${Segment} name="Notensystem" wert=${P ? 'punkte' : 'noten'} tun=${systemWechsel} optionen=${[['punkte', '0 bis 15 Punkte'], ['noten', 'Noten 1 bis 6']]} /><//></div></div>`;
}
const KURZ = { Klausur: 'KL', Schulaufgabe: 'SA', Kurzarbeit: 'KA', Stegreifaufgabe: 'Ex', Referat: 'Ref', Abfrage: 'Abf', 'Abiturprüfung': 'Abi', 'Prüfung': 'Prf', 'Mündliche Note': 'mdl', 'Praktische Note': 'prk', Projekt: 'Prj', Sonstige: 'sonst', [ZEUGNIS]: 'Zg' };
function Brauche({ l, P }) {
  const F = faecher(), [f, s] = useState(F[0]?.id || ''), [z, sz] = useState(P ? 11 : 2), [a, sa] = useState('Schulaufgabe'); if (!F.length) return null;
  const L = l.filter((x) => x.typ !== ZEUGNIS), W = P ? Array.from({ length: 16 }, (_, i) => i) : [6, 5, 4, 3, 2, 1], ok = W.find((w) => { const n = fachSchnitt(f, [...L, { fach: f, typ: a, wert: w, tag: heute() }]); return n !== null && (P ? n >= z - 1e-9 : n <= z + 1e-9); }), jetzt = fachSchnitt(f, L);
  return html`<${Karte} titel="Was brauche ich?" i="target"><div class="formular"><${Feld} name="Fach"><${Wahl} value=${f} onChange=${(e) => s(e.target.value)} optionen=${F.map((q) => [q.id, q.name])} /><//><${Feld} name="Nächster Nachweis"><${Wahl} value=${a} onChange=${(e) => sa(e.target.value)} optionen=${NOTENARTEN} /><//></div><label class="feld"><span>Wunschschnitt: ${zahl(z, 1)}</span><input type="range" min="1" max=${P ? 15 : 5} step="0.5" value=${z} onInput=${(e) => sz(+e.target.value)} /></label><p class="mittel">${gewichtVon(a, f) === 0 ? 'Diese Art zählt in dem Fach nicht' : ok === undefined ? 'Mit einer Note allein nicht zu schaffen' : ok === W[0] ? 'Schon sicher, egal was kommt' : P ? `Mindestens ${ok} Punkte` : `Mindestens eine ${ok}`}</p><p class="leise klein">${jetzt === null ? 'Noch keine Note in diesem Fach.' : `Du stehst gerade bei ${zahl(jetzt, 2)}.`}</p><//>`;
}
