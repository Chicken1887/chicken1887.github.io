/* „Weiterarbeiten“: die zuletzt bearbeiteten Notizen, Noten und Kartenstapel, damit man mit einem Tipp wieder drin ist */
import { html, Icon, Knopf, Karte, waehlen } from '../kern/ui.js';
import { liste } from '../kern/store.js';
import { fach } from '../kern/plan.js';
const gehe = (...a) => globalThis.tagwerk.gehe(...a);
const wann = (u) => { const t = new Date(u), h = new Date(), g = new Date(Date.now() - 864e5), z = t.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }); return t.toDateString() === h.toDateString() ? `heute ${z}` : t.toDateString() === g.toDateString() ? `gestern ${z}` : t.toLocaleDateString('de-DE', { day: 'numeric', month: 'short' }); };
const ARTEN = { notizen: ['notebook-pen', (x) => ['schule', 'notizen', x.id], (x) => fach(x.fach)?.name || 'Notiz'], werke: ['music', (x) => ['musik', 'noten', x.id], () => 'Digitale Noten'], lieder: ['music', (x) => ['musik', 'noten', x.id], () => 'Eigenes Stück'], stapel: ['layers', (x) => ['schule', 'karten', x.id], () => 'Karteikarten'] };
export function Weiter({ arten = Object.keys(ARTEN), n = 4 }) {
  const l = arten.flatMap((k) => liste(k).map((x) => ({ k, x }))).sort((a, b) => b.x.u - a.x.u).slice(0, n);
  return html`<${Karte} titel="Weiterarbeiten" i="pencil">${l.length ? html`<div class="liste">${l.map(({ k, x }) => html`<button type="button" class="zeile" key=${x.id} onClick=${() => gehe(...ARTEN[k][1](x))}><${Icon} n=${ARTEN[k][0]} /><div><b>${x.t || 'Ohne Titel'}</b><small>${ARTEN[k][2](x)}, ${wann(x.u)}</small></div><${Icon} n="chevron-right" g=${18} /></button>`)}</div>` : html`<p class="leise">Hier findest du wieder, woran du zuletzt gearbeitet hast.</p>`}<div class="reihe"><${Knopf} i="upload" onClick=${async () => { const d = await waehlen('image/*,application/pdf', true); if (!d.length) return; const id = await (await import('./notizen.js')).aufnehmen(d); if (id) gehe('schule', 'notizen', id); }}>Hochladen<//><${Knopf} i="plus" onClick=${() => gehe('schule', 'notizen', 'neu')}>Notiz<//></div><//>`;
}
