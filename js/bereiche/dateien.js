/* Einstellungen, Dateien: alles Gespeicherte an einem Ort, mit Größe, zum Öffnen und Löschen */
import { html, Icon, Knopf, Karte, Leer, Sicher, toast, cx, pl, zahl, useState, useEffect } from '../kern/ui.js';
import { liste, hole } from '../kern/store.js';
import { leserDa } from '../kern/notenpdf.js';
import { entferne, useAuswahl, AuswahlKnopf, AuswahlLeiste } from '../kern/weg.js';
import { blattZeigen } from './blaetter.js';
import { notizZeigen } from './notizen.js';
const gehe = (...a) => globalThis.tagwerk.gehe(...a), ARTEN = { pdf: 'Noten-PDFs', noten: 'Digitale Noten', schule: 'Schule', ton: 'Aufnahmen', rest: 'Ohne Zuordnung' };
const mb = (n) => (n >= 1e6 ? `${zahl(n / 1e6, 1)} MB` : `${zahl(Math.max(1, n / 1e3))} KB`), roh = (id) => (hole('dateien', id)?.d?.length || 0) * 0.75, merk = new Map();
const lang = (x) => { const m = merk.get(x.id); if (m?.[0] === x.u) return m[1]; const n = JSON.stringify(x).length; merk.set(x.id, [x.u, n]); return n; };
function alles() {
  const o = [], da = new Set(), dazu = (art, i, k, id, t, u, gr, auf, m = {}) => o.push({ art, i, k, id, key: k + id, t: t || 'Ohne Titel', u, gr, auf, ...m });
  for (const x of liste('blaetter')) { if (x.datei) da.add(x.datei); dazu('pdf', 'file-text', 'blaetter', x.id, x.t, x.datei || !x.gr ? 'Notenmappe' : 'Notenmappe, nur auf diesem Gerät', x.gr || 0, () => blattZeigen(x)); }
  for (const k of ['werke', 'lieder']) for (const x of liste(k)) dazu('noten', 'music', k, x.id, x.t, x.samml || x.wer || 'Musik', lang(x), () => gehe('musik', 'noten', x.id));
  for (const t of liste('tests')) dazu('schule', 'pencil', 'tests', t.id, t.t, 'Test', lang(t) + (hole('tinte', t.id) ? lang(hole('tinte', t.id)) : 0), () => gehe('schule', 'tests', t.id));
  for (const n of liste('notizen')) if (!n.dateien?.length) dazu('schule', 'file-text', 'notizen', n.id, n.t, 'Frühere Unterlage', lang(n), () => notizZeigen(n.id)); else for (const d of n.dateien || []) { da.add(d.id); dazu('schule', d.typ === 'bild' ? 'image' : 'file-text', 'dateien', d.id, d.n, `in „${n.t || 'Ohne Titel'}“`, roh(d.id) || d.text?.length || 0, () => notizZeigen(n.id), { notiz: n.id }); }
  const st = (id) => hole('stuecke', id)?.t || 'einem gelöschten Stück';
  for (const p of liste('proben')) { da.add(p.toene); dazu('ton', 'mic', 'proben', p.id, p.n, `Aufnahme zu „${st(p.stueck)}“`, roh(p.toene), () => gehe('musik', 'vergleich', p.stueck)); }
  for (const s of liste('stuecke')) if (s.vorlage) { da.add(s.vorlage.toene); dazu('ton', 'music', 'dateien', s.vorlage.toene, s.vorlage.t, `Vorlage zu „${s.t}“`, roh(s.vorlage.toene), () => gehe('musik', 'vergleich', s.id), { stueck: s.id }); }
  for (const x of liste('dateien')) if (!da.has(x.id)) dazu('rest', 'file-text', 'dateien', x.id, x.n, 'gehört zu nichts mehr', roh(x.id), null);
  return o.sort((a, b) => b.gr - a.gr);
}
/* Anhänge stehen auch in ihrer Notiz, Vorlagen in ihrem Stück. Beides wird mitgeändert */
function weg(L) {
  const N = new Map(); for (const x of L) if (x.notiz) N.set(x.notiz, [...(N.get(x.notiz) || []), x.id]);
  return entferne(L.map((x) => [x.k, x.id]), pl(L.length, 'Datei', 'Dateien'), [...[...N].map(([id, d]) => ['notizen', id, { dateien: hole('notizen', id).dateien.filter((y) => !d.includes(y.id)) }]), ...L.filter((x) => x.stueck).map((x) => ['stuecke', x.stueck, { vorlage: null }])]);
}
/* Einträge ohne Datei, auch aus Bereichen, die es in der Oberfläche nicht mehr gibt */
const MENGEN = [['aufgaben', 'Aufgaben'], ['termine', 'Termine'], ['noten', 'Schulnoten'], ['pruefungen', 'Prüfungen'], ['stapel', 'Kartenstapel mit Karten'], ['tests', 'Erstellte Tests'], ['notizen', 'Frühere Unterlagen und Notizen'], ['stuecke', 'Klavierstücke'], ['uebung', 'Übezeiten'], ['partien', 'Schachpartien'], ['training', 'Trainings'], ['tag', 'Schlaf- und Körperwerte', 'Garmin lädt die letzten Wochen beim nächsten Abgleich neu'], ['berichte', 'Tägliche Auswertungen'], ['videos', 'Videos und Ideen'], ['statistik', 'Follower-Zahlen'], ['chat', 'Gespräche mit der KI'], ['lernzeit', 'Lernzeiten'], ['gewohnheit', 'Gewohnheiten']];
export default function Dateien() {
  const [f, sf] = useState(''), [viel, sv] = useState(60), [nl, snl] = useState(false), [kl, skl] = useState(0), w = useAuswahl(), E = alles(), A = Object.keys(ARTEN).filter((k) => E.some((x) => x.art === k)), art = A.includes(f) ? f : '', L = E.filter((x) => !art || x.art === art), M = MENGEN.map(([k, n, x]) => [k, n, liste(k), x]).filter((x) => x[2].length);
  useEffect(() => { leserDa().then(snl); caches.open('klavier-1').then((c) => c.keys()).then((k) => skl(k.length)).catch(() => {}); }, []);
  return html`<div class="stapel"><${Karte} titel="Dateien" rechts=${E.length > 0 && html`<${AuswahlKnopf} w=${w} />`}>${E.length ? html`<p class="leise">${pl(E.length, 'Datei', 'Dateien')}, zusammen etwa ${mb(E.reduce((a, x) => a + x.gr, 0))}. Die größten stehen oben.</p>${A.length > 1 && html`<div class="reihe"><button type="button" class="chip" aria-pressed=${!art} onClick=${() => sf('')}>Alle</button>${A.map((k) => html`<button type="button" class="chip" key=${k} aria-pressed=${art === k} onClick=${() => sf(k)}>${ARTEN[k]}</button>`)}</div>`}
      <div class="liste">${L.slice(0, viel).map((x) => html`<div class=${cx('zeile', w.k(x.key))} key=${x.key}><button type="button" class="zauf" aria-pressed=${w.an ? w.da(x.key) : undefined} disabled=${!w.an && !x.auf} onClick=${() => (w.an ? w.tippe(x.key) : x.auf())}><${Icon} n=${x.i} /><span><b>${x.t}</b><small>${[x.gr > 0 && mb(x.gr), x.u].filter(Boolean).join(', ')}</small></span></button>${!w.an && html`<${Sicher} art="klein still" frage="Löschen?" aria-label=${`${x.t} löschen`} tun=${() => weg([x])} />`}</div>`)}</div>${L.length > viel && html`<${Knopf} art="still" onClick=${() => sv(viel + 100)}>Weitere ${L.length - viel} zeigen<//>`}` : html`<${Leer} i="file-text">Noch keine Dateien gespeichert.<//>`}<//>
    <${AuswahlLeiste} w=${w} ids=${L.map((x) => x.key)} name=${(n) => pl(n, 'Datei', 'Dateien')} tun=${(ids) => weg(L.filter((x) => ids.includes(x.key)))} />
    <div class="raster">${M.length > 0 && html`<${Karte} titel="Ganze Sammlungen löschen"><p class="leise">Einzelne Einträge löschst du direkt in ihrem Bereich. Hier verschwindet jeweils alles auf einmal.</p><div class="liste">${M.map(([k, n, l, x]) => html`<div class="zeile" key=${k}><div><b>${n}</b><small>${pl(l.length, 'Eintrag', 'Einträge')}${x ? `. ${x}` : ''}</small></div><${Sicher} art="klein still" frage="Alle löschen?" aria-label=${`${n} löschen`} tun=${() => entferne(l.map((y) => [k, y.id]), n)} /></div>`)}</div><//>`}
      <${Karte} titel="Außerdem">${nl && html`<div class="zeile"><div><b>Notenleser</b><small>160 MB auf diesem Gerät. Wird beim nächsten Einlesen neu geladen</small></div><${Sicher} art="klein still" frage="Entfernen?" aria-label="Notenleser löschen" tun=${async () => { await caches.delete('noten-1'); snl(false); toast('Notenleser entfernt, rund 160 MB sind wieder frei'); }} /></div>`}${kl > 0 && html`<div class="zeile"><div><b>Klavierklänge</b><small>${kl > 1 ? `${kl} Klaviere` : 'Ein Klavier'}, etwa ${kl * 5} MB. Werden beim nächsten Abspielen neu geladen</small></div><${Sicher} art="klein still" frage="Entfernen?" aria-label="Klavierklänge löschen" tun=${async () => { await caches.delete('klavier-1'); skl(0); toast('Klavierklänge entfernt'); }} /></div>`}<div class="zeile"><div><b>Bereich „Ich“</b><small>Diese Dateien sind verschlüsselt und lassen sich nur dort löschen</small></div><${Knopf} art="klein" onClick=${() => gehe('ich')}>Öffnen<//></div><//></div></div>`;
}
