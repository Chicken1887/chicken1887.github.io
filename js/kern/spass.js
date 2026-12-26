/* Kleine gezeichnete Überraschungen: Schneemann (Weihnachtsferien), Eule (spät abends), Katze (Musik). Bewegen sich kurz, wenn sie ins Bild kommen, und beim Antippen noch einmal. Aus mit dem Schalter in den Einstellungen (wert('spass')) */
import { html, useState, useEffect, useRef, cx } from './ui.js';
import { wert } from './store.js';

function Figur({ art, name, spruch, vb, children }) {
  const [da, sd] = useState(false), [n, s] = useState(0), r = useRef();
  useEffect(() => { const o = new IntersectionObserver(([e]) => { if (e.isIntersecting) { sd(true); o.disconnect(); } }, { threshold: 0.5 }); o.observe(r.current); return () => o.disconnect(); }, []);
  return html`<div class="figur"><button type="button" ref=${r} aria-label=${name} class=${cx(art, da && 'los', n > 0 && 'nochmal')} onClick=${() => s(n + 1)}><svg key=${n} viewBox=${vb} aria-hidden="true">${children}</svg></button><p role="status">${n > 0 && spruch[(n - 1) % spruch.length]}</p></div>`;
}
const da = () => wert('spass', true);
const note = (x, y, i) => html`<g class="ton" style=${`--i:${i}`}><path d=${`M${x} ${y}v-13l8-2v12`} class="nur" /><ellipse cx=${x - 2.6} cy=${y} rx="3.4" ry="2.5" class="voll" /><ellipse cx=${x + 5.4} cy=${y - 3} rx="3.4" ry="2.5" class="voll" /></g>`;

export const Schneemann = () => da() && html`<${Figur} art="schneemann" name="Schneemann" vb="0 0 240 134" spruch=${['Hallo! Schöne Ferien.', 'Mir ist gar nicht kalt.', 'Hatschi!']}>
  <path class="schnee" d="M6 125C40 113 78 119 112 117S192 111 234 124C200 132 40 133 6 125Z" />
  <path d="M42 60c-5 11-11 17-17 22l9-1c-5 9-11 14-17 19 16 5 36 5 51 0-7-5-12-11-16-19l8 1c-7-6-13-12-18-22Z" fill="#6f9a7c" /><path d="M42 102v14" class="ast" /><path d="M31 82c7 3 14 3 21 0M25 98c11 4 24 4 35 0" stroke="#fff" />
  <path d="M95 68C83 65 75 58 68 49M76 57l-9 1M73 54l1-9" class="ast" />
  <g class="arm"><path d="M130 67c10-4 17-12 23-22M147 54l10-1M150 50l-2-9" class="ast" /></g>
  <path class="schnee" d="M113 73c17-1 28 9 28 22 1 14-11 25-28 25-18 1-29-9-29-23 0-13 11-24 29-24Z" /><path class="schnee" d="M112 48c12 0 20 8 20 17 0 11-9 18-20 18s-20-7-20-17c0-11 8-18 20-18Z" />
  <g class="kopf_"><path class="schnee" d="M112 23c9 0 16 6 16 14s-7 15-16 15-16-6-16-14 6-15 16-15Z" /><circle cx="106" cy="35" r="1.9" class="voll" /><circle cx="118" cy="34.500" r="1.900" class="voll" /><path d="M112 38l15 3.500-15 2.500Z" fill="#ec8a3d" /><path d="M105 45c4 3 9 3 13 1" /><path d="M96 48c9 6 23 6 32 0l1 6c-10 6-24 6-34 0Z" fill="#d9604f" /><path d="M123 54l8 15-8 3-6-16Z" fill="#d9604f" />
    <g class="hut"><path d="M102 25l-1-18c7-2 15-2 21-1l1 17Z" fill="#4a4340" /><path d="M94 26c12-3 24-4 36-3" stroke-width="4" /><path d="M102 21c7-1 14-2 21-2" stroke="#d9604f" stroke-width="3" /></g></g>
  <circle cx="112" cy="67" r="2" class="voll" /><circle cx="113" cy="88" r="2.200" class="voll" /><circle cx="113" cy="101" r="2.200" class="voll" />
  ${[20, 66, 92, 140, 162, 184, 206, 226].map((x, i) => html`<circle class="flocke" style=${`--i:${i}`} cx=${x} cy=${6 + (i % 3) * 5} r=${2 + (i % 2)} />`)}<//>`;

export const Eule = () => da() && html`<${Figur} art="eule" name="Eule" vb="0 0 240 124" spruch=${['Schuhu. Schon so spät?', 'Ich bin wach. Du musst nicht.', 'Gute Nacht!']}>
  <path transform="translate(16 0)" d="M186 16c-13 3-20 16-15 28 4 11 17 16 28 11-10 0-18-6-20-16-2-9 1-18 7-23Z" fill="#f0c95c" />${[[34, 30], [66, 14], [208, 76], [148, 12]].map(([x, y], i) => html`<path class="stern" style=${`--i:${i}`} d=${`M${x} ${y - 5}l1.500 3.500 3.500 1.500-3.500 1.500-1.500 3.500-1.500-3.500-3.500-1.500 3.500-1.500Z`} />`)}
  <path d="M14 106c50-7 130 5 212-6M190 102c8-6 15-8 24-9M50 103c-7-6-13-8-21-8" class="ast" stroke-width="5" /><path d="M214 92c6-8 14-8 18-5-3 6-10 9-18 5ZM29 94c-6-7-13-7-17-3 3 5 10 7 17 3Z" fill="#8fae7a" />
  <g class="leib"><path d="M92 36c2 5 3 7 6 9-8 10-9 24-7 36 2 14 12 23 28 23s27-9 29-23c2-12 1-26-7-36 3-2 4-4 6-9-7 1-12 3-16 5-8-2-16-2-24 0-4-2-9-4-15-5Z" fill="#a9805c" /><path d="M120 70c12 0 18 8 18 17 0 10-7 16-18 16s-19-6-19-16c0-9 7-17 19-17Z" fill="#ecd9bd" stroke="none" /><path d="M110 82l4 4 4-4M121 82l4 4 4-4M115 92l4 4 4-4" /><path d="M92 62c-5 12-4 24 4 33 5-10 4-23-4-33ZM147 62c5 12 4 24-4 33-5-10-4-23 4-33Z" fill="#8a6242" />
    <circle cx="107" cy="57" r="12" fill="#fff8ea" /><circle cx="132" cy="57" r="12" fill="#fff8ea" /><circle cx="108" cy="58" r="5" class="voll" /><circle cx="131" cy="58" r="5" class="voll" /><circle cx="110" cy="56" r="1.600" fill="#fff" stroke="none" /><circle cx="133" cy="56" r="1.600" fill="#fff" stroke="none" />
    <g class="lid"><path d="M95 57a12 12 0 0 1 24 0c-7 5-17 5-24 0ZM120 57a12 12 0 0 1 24 0c-7 5-17 5-24 0Z" fill="#a9805c" /></g><path d="M116 63l7 0-3.500 8Z" fill="#ec8a3d" /></g>
  <path d="M110 102v6M115 103v6M125 103v6M130 102v6" stroke="#ec8a3d" stroke-width="3" />
  ${[0, 1, 2].map((i) => html`<text class="zz" style=${`--i:${i}`} x=${152 + i * 9} y=${44 - i * 11} font-size=${11 + i * 3}>z</text>`)}<//>`;

export const Katze = () => da() && html`<${Figur} art="katze" name="Katze am Klavier" vb="0 0 240 128" spruch=${['Miau-Dur.', 'Das war Absicht.', 'Noch einmal, mit Gefühl.']}>
  <path class="schwanz" d="M150 84c22 2 34-8 31-24-2-10-13-10-13-2" fill="none" stroke="#d98f4e" stroke-width="8" />
  <path d="M91 96c-3-22 7-38 28-38s33 15 31 38Z" fill="#e6a263" /><path d="M108 96c-2-14 3-22 11-22s14 8 12 22Z" fill="#fbeedb" stroke="none" />
  <g class="kopf_"><path d="M96 26c-2-8-2-14-1-19 6 2 11 6 14 10 7-1 14-1 20 0 3-4 8-8 14-10 1 6 0 12-1 19 6 17-4 35-23 35S90 43 96 26Z" fill="#e6a263" /><path d="M99 13c3 1 5 3 7 5l-6 5ZM139 13c-3 1-5 3-7 5l6 5Z" fill="#f3c5b0" stroke="none" /><path d="M119 18v8M112 19l1 6M126 19l-1 6" stroke="#b86f35" /><path d="M119 40c9 0 13 4 13 9 0 6-6 10-13 10s-13-4-13-10c0-5 4-9 13-9Z" fill="#fbeedb" stroke="none" /><g class="augen"><ellipse cx="108" cy="36" rx="2.600" ry="3.600" class="voll" /><ellipse cx="130" cy="36" rx="2.600" ry="3.600" class="voll" /></g><path d="M116 43h6l-3 3.500Z" fill="#d9604f" /><path d="M119 47c-1 4-6 5-8 2M119 47c1 4 6 5 8 2" /><path d="M99 44l-14-3M99 48l-14 2M139 44l14-3M139 48l14 2" stroke-width="1.300" /></g>
  <path d="M38 96h164v24c-54 3-110 3-164 0Z" fill="#fffdf8" />${[58, 79, 99, 120, 140, 161, 181].map((x) => html`<path d=${`M${x} 97v24`} />`)}${[52, 73, 114, 134, 155].map((x) => html`<path d=${`M${x} 96h11v13h-11Z`} class="voll" />`)}<path d="M30 96c60-2 120-2 180 0" stroke-width="4" />
  <g class="pfote p1"><path d="M97 82c8-2 12 2 12 9l-1 14c-1 5-11 5-12 0Z" fill="#e6a263" /><path d="M96 101c0 7 12 7 12 0Z" fill="#fbeedb" /></g><g class="pfote p2"><path d="M142 82c-8-2-12 2-12 9l1 14c1 5 11 5 12 0Z" fill="#e6a263" /><path d="M143 101c0 7-12 7-12 0Z" fill="#fbeedb" /></g>
  ${note(66, 78, 0)}${note(178, 54, 1)}${note(52, 58, 2)}${note(196, 76, 3)}<//>`;
