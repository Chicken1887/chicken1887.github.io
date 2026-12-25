/* Karten ein- und ausblenden, sortieren und einzeln einstellen */
import { html, Knopf, Icon, Schalter, Feld, dialog, cx } from './ui.js';
import { wert, setWert } from './store.js';

/* Einstellungen einer Karte auf „Heute“. Ohne Eintrag gilt der Standard */
export const STANDARD = { bus: { n: 3, sonst: 'naechste' }, wetter: { stunden: true, std: 24, satz: true, kleidung: true }, plan: { aus: [] }, todos: { tage: 1, n: 6 }, news: { n: 4, bilder: true }, blick: { aus: [] } };
export const opt = (k) => ({ ...STANDARD[k], ...wert('kartenOpt', {})[k] });
export const setOpt = (k, o) => { const a = wert('kartenOpt', {}); setWert('kartenOpt', { ...a, [k]: { ...a[k], ...o } }); };
export const Zahnrad = ({ name, tun }) => html`<button type="button" class="zahnrad" aria-label=${`${name} anpassen`} title="Anpassen" onClick=${tun}><${Icon} n="sliders-horizontal" g=${18} /></button>`;
export const Auswahl = ({ l, aus, tun }) => html`<div class="reihe">${l.map(([k, t]) => html`<button type="button" class="chip" key=${k} aria-pressed=${!aus.includes(k)} onClick=${() => tun(aus.includes(k) ? aus.filter((x) => x !== k) : [...aus, k])}>${t}</button>`)}</div>`;

/* l: [[Schlüssel, Name]], in der gezeigten Reihenfolge */
export function KartenWahl({ l, aus, set }) {
  const o = l.map((x) => x[0]), tausch = (i, j) => { const n = [...o]; [n[i], n[j]] = [n[j], n[i]]; set({ o: n }); };
  return html`<div class="liste">${l.map(([k, t], i) => html`<div class="zeile" key=${k}><${Schalter} an=${!aus.includes(k)} tun=${(x) => set({ aus: x ? aus.filter((y) => y !== k) : [...aus, k] })}>${t}<//><span style="flex:1"></span><${Knopf} art="nur klein still" i="arrow-up" aria-label=${`${t} nach oben`} disabled=${!i} onClick=${() => tausch(i, i - 1)} /><${Knopf} art="nur klein still" i="arrow-down" aria-label=${`${t} nach unten`} disabled=${i === l.length - 1} onClick=${() => tausch(i, i + 1)} /></div>`)}</div>`;
}
const ZIELE = { schule: ['lernziel', 'Lernziel pro Woche in Minuten', 300], musik: ['uebeziel', 'Übeziel pro Woche in Minuten', 120], social: ['postziel', 'Videos pro Woche', 2] };
const bestand = {};
const ordnung = (b) => { const w = { o: [], aus: [], ...wert('anp.' + b, {}) }, alle = bestand[b] || []; return { o: [...w.o.filter((k) => alle.includes(k)), ...alle.filter((k) => !w.o.includes(k))], aus: w.aus }; };
function BereichDialog({ zu, b }) {
  const { o, aus } = ordnung(b), z = ZIELE[b];
  return html`<p class="leise">Blende Karten aus oder ändere die Reihenfolge. Es geht nichts verloren.</p><${KartenWahl} l=${o.map((k) => [k, k])} aus=${aus} set=${(x) => setWert('anp.' + b, { o, aus, ...x })} />${z && html`<${Feld} name=${z[1]}><input type="number" min="1" max="3000" value=${wert(z[0], z[2])} onChange=${(e) => +e.target.value > 0 && setWert(z[0], +e.target.value)} /><//>`}<div class="finfuss"><${Knopf} art="haupt-k" onClick=${() => zu()}>Fertig<//><${Knopf} art="still" onClick=${() => setWert('anp.' + b, {})}>Standard wiederherstellen<//></div>`;
}
export const AnpassenKnopf = ({ tun }) => html`<div class="anpassen"><${Knopf} i="sliders-horizontal" onClick=${tun}>Seite anpassen<//></div>`;
/* Raster einer Bereichsübersicht: Karten werden an ihrem Titel erkannt */
export function Raster({ b, class: c, children }) {
  const l = [children].flat(9).filter((x) => x && typeof x === 'object'), T = (x) => x.props?.titel; bestand[b] = [...new Set([...(bestand[b] || []), ...l.map(T).filter(Boolean)])];
  const { o, aus } = ordnung(b), zeig = [...l].filter((x) => !aus.includes(T(x))).sort((x, y) => o.indexOf(T(x)) - o.indexOf(T(y)));
  return html`<div class=${cx('raster', c)}>${zeig.map((x) => html`<div class="zelle" key=${T(x)}>${x}</div>`)}</div><${AnpassenKnopf} tun=${() => dialog('Seite anpassen', BereichDialog, { p: { b } })} />`;
}
