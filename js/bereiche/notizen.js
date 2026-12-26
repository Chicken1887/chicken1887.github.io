/* Frühere Unterlagen: den Bereich gibt es nicht mehr. Was gespeichert ist, lässt sich hier noch ansehen, sichern und löschen (aus Suche und Dateien) */
import { html, Knopf, Sicher, Text, dialog, toast, speichern, useEffect, useRef } from '../kern/ui.js';
import { hole } from '../kern/store.js';
import { entferne } from '../kern/weg.js';
import { fach } from '../kern/plan.js';
const bytes = (d) => Uint8Array.from(atob(d), (c) => c.charCodeAt(0));
function PdfSicht({ d }) { const r = useRef(); useEffect(() => { let weg = false; (async () => { const p = await import('../lib/pdf.mjs'); p.GlobalWorkerOptions.workerSrc = new URL('../lib/pdf.worker.mjs', import.meta.url).href; const k = await p.getDocument({ data: bytes(d), isEvalSupported: false }).promise; for (let i = 1; i <= Math.min(40, k.numPages) && !weg; i++) { const s = await k.getPage(i), v0 = s.getViewport({ scale: 1 }), b = r.current.clientWidth, v = s.getViewport({ scale: (b / v0.width) * Math.min(2, devicePixelRatio || 1) }), c = document.createElement('canvas'); c.width = v.width; c.height = v.height; c.style.cssText = 'width:100%;border-radius:12px;background:#fff'; r.current.append(c); await s.render({ canvasContext: c.getContext('2d'), viewport: v }).promise; } })().catch(() => toast('Das PDF ließ sich nicht anzeigen.', { art: 'warn' })); return () => { weg = true; }; }, []); return html`<div class="stapel" ref=${r}></div>`; }
const Anhang = ({ d }) => { const o = hole('dateien', d.id); return o && (d.typ === 'bild' ? html`<img src=${o.d} alt=${d.n} style="width:100%;border-radius:14px" />` : d.ganz ? html`<${PdfSicht} d=${o.d} />` : null) || (d.text ? html`<div class="leser pre">${d.text}</div>` : html`<p class="leise">„${d.n}“ ist auf diesem Gerät noch nicht geladen.</p>`); };
const sichernAlle = (n) => { if (n.x || n.kurz) speichern(`${n.t || 'Unterlage'}.md`, `# ${n.t}\n\n${[n.kurz, n.x].filter(Boolean).join('\n\n')}`, 'text/markdown'); for (const d of n.dateien || []) { const o = hole('dateien', d.id); if (o) speichern(d.n, d.typ === 'bild' ? new Blob([bytes(o.d.split(',')[1])], { type: 'image/jpeg' }) : new Blob([bytes(o.d)], { type: 'application/pdf' })); } };
function Zeigen({ zu, id }) {
  const n = hole('notizen', id); if (!n) return html`<p class="leise">Diese Unterlage gibt es nicht mehr.</p>`;
  return html`${fach(n.fach) && html`<p class="leise">${fach(n.fach).name}</p>`}${n.kurz && html`<div class="kikasten"><${Text} t=${n.kurz} /></div>`}${n.x && html`<div class="leser" style="margin:0"><${Text} t=${n.x} /></div>`}${(n.dateien || []).map((d) => html`<${Anhang} d=${d} key=${d.id} />`)}
    <div class="finfuss"><${Knopf} i="download" onClick=${() => sichernAlle(n)}>Herunterladen<//><${Sicher} tun=${() => { zu(); entferne([['notizen', id]], 'Unterlage'); }}>Löschen<//></div>`;
}
export const notizZeigen = (id) => dialog(hole('notizen', id)?.t || 'Unterlage', Zeigen, { class: 'breitf schule', p: { id } });
