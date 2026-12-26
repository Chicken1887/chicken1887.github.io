/* Kleine Überraschungen. Hier: der Schneemann beim Stundenplan (Weihnachtsferien) und bringe(), damit die Eule Mitteilungen überbringt. Eule, Katze und Schneemann, die durch die Seiten wandern, stehen in tiere.js. Aus mit dem Schalter in den Einstellungen (wert('spass')) */
import { html, useState, useEffect, useRef, cx, toast } from './ui.js';
import { wert } from './store.js';

function Figur({ art, name, spruch, vb, children }) {
  const [da, sd] = useState(false), [n, s] = useState(0), r = useRef();
  useEffect(() => { const o = new IntersectionObserver(([e]) => { if (e.isIntersecting) { sd(true); o.disconnect(); } }, { threshold: 0.5 }); o.observe(r.current); return () => o.disconnect(); }, []);
  return html`<div class="figur"><button type="button" ref=${r} aria-label=${name} class=${cx(art, da && 'los', n > 0 && 'nochmal')} onClick=${() => s(n + 1)}><svg key=${n} viewBox=${vb} aria-hidden="true">${children}</svg></button><p role="status">${n > 0 && spruch[(n - 1) % spruch.length]}</p></div>`;
}
export const da = () => wert('spass', true);
/* Etwas ist fertig: Die Eule bringt es. Passt es gerade nicht oder sind die Figuren aus, kommt die normale Meldung (gleiche Angaben wie toast) */
export async function bringe(text, o = {}) { try { if (da() && (await import('./tiere.js')).eule(text, o)) return; } catch {} toast(text, o); }

export const Mann = () => html`<path d="M95 68C83 65 75 58 68 49M76 57l-9 1M73 54l1-9" class="ast" />
  <g class="arm"><path d="M130 67c10-4 17-12 23-22M147 54l10-1M150 50l-2-9" class="ast" /></g>
  <path class="schnee" d="M113 73c17-1 28 9 28 22 1 14-11 25-28 25-18 1-29-9-29-23 0-13 11-24 29-24Z" /><path class="schnee" d="M112 48c12 0 20 8 20 17 0 11-9 18-20 18s-20-7-20-17c0-11 8-18 20-18Z" />
  <g class="kopf_"><path class="schnee" d="M112 23c9 0 16 6 16 14s-7 15-16 15-16-6-16-14 6-15 16-15Z" /><circle cx="106" cy="35" r="1.9" class="voll" /><circle cx="118" cy="34.500" r="1.900" class="voll" /><path d="M112 38l15 3.500-15 2.500Z" fill="#ec8a3d" /><path d="M105 45c4 3 9 3 13 1" /><path d="M96 48c9 6 23 6 32 0l1 6c-10 6-24 6-34 0Z" fill="#d9604f" /><path d="M123 54l8 15-8 3-6-16Z" fill="#d9604f" />
    <g class="hut"><path d="M102 25l-1-18c7-2 15-2 21-1l1 17Z" fill="#4a4340" /><path d="M94 26c12-3 24-4 36-3" stroke-width="4" /><path d="M102 21c7-1 14-2 21-2" stroke="#d9604f" stroke-width="3" /></g></g>
  <circle cx="112" cy="67" r="2" class="voll" /><circle cx="113" cy="88" r="2.200" class="voll" /><circle cx="113" cy="101" r="2.200" class="voll" />`;
/* Manchmal ist er unterwegs, dann steht nur sein Schild da */
export function Schneemann() {
  const [weg] = useState(() => Math.random() < 0.3 || !!document.querySelector('.tier.schneemann')); if (!da()) return null;
  return html`<${Figur} art="schneemann" name=${weg ? 'Schild vom Schneemann' : 'Schneemann'} vb="0 0 240 134" spruch=${weg ? ['Er läuft hier irgendwo herum.', 'Seine Spuren führen in einen anderen Bereich.'] : ['Hallo! Schöne Ferien.', 'Mir ist gar nicht kalt.', 'Hatschi!']}>
  <path class="schnee" d="M6 125C40 113 78 119 112 117S192 111 234 124C200 132 40 133 6 125Z" />
  <path d="M42 60c-5 11-11 17-17 22l9-1c-5 9-11 14-17 19 16 5 36 5 51 0-7-5-12-11-16-19l8 1c-7-6-13-12-18-22Z" fill="#6f9a7c" /><path d="M42 102v14" class="ast" /><path d="M31 82c7 3 14 3 21 0M25 98c11 4 24 4 35 0" stroke="#fff" />
  ${weg ? html`<path d="M113 76v40" class="ast" /><path d="M78 52c22-2 46-3 70-1l1 27c-24 2-48 2-71 0Z" fill="#d9b48a" /><text x="113" y="70" text-anchor="middle" font-size="13" class="schild">Bin kurz weg</text><path d="M150 119l4 1M164 121l4-1M178 120l4 1M192 122l4-1" stroke="#8f98a3" stroke-width="3" />` : html`<${Mann} />`}
  ${[20, 66, 92, 140, 162, 184, 206, 226].map((x, i) => html`<circle class="flocke" style=${`--i:${i}`} cx=${x} cy=${6 + (i % 3) * 5} r=${2 + (i % 2)} />`)}<//>`;
}
