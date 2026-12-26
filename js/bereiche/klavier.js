/* Klaviertastatur zum Spielen und Zeigen, mit mehreren Fingern, Glissando, Computertastatur und MIDI */
import { html, useState, useEffect, useRef, cx } from '../kern/ui.js';
import { note, lade, DE, DEKREUZ, audio } from '../kern/ton.js';
const SCHWARZ = [1, 3, 6, 8, 10], schwarz = (m) => SCHWARZ.includes(m % 12);
const PC = 'awsedftzhujkolpöä'.split('').concat("'");
/* zeig: { midi: { f: Farbe, t: Text } }, tun(m, mit): mit heißt, die Taste gehört mit einer noch gedrückten zusammen, also zu einem Akkord */
const ZUGLEICH = 130;
export function Klavier({ von = 60, bis = 76, zeig = {}, tun, los, stumm, namen = 'c', h = 150, pc, kreuz }) {
  const [an, sa] = useState(new Set()), f = useRef(new Map()), r = useRef(), zuletzt = useRef(0), N = kreuz ? DEKREUZ : DE;
  const auf = (id) => { const e = f.current.get(id); if (!e) return; f.current.delete(id); e.aus?.(); los?.(e.m); sa(new Set([...f.current.values()].map((x) => x.m))); };
  const drueck = (id, m, laut = 0.8) => { const e = f.current.get(id); if (e?.m === m) return; if (e) { e.aus?.(); los?.(e.m); } const t = performance.now(), mit = !e && f.current.size > 0 && t - zuletzt.current < ZUGLEICH; zuletzt.current = t; f.current.set(id, { m, aus: stumm ? null : note(m, { sek: 6, laut }) }); tun?.(m, mit); sa(new Set([...f.current.values()].map((x) => x.m))); };
  const m_ = (e) => { const x = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('[data-m]'); return x && r.current.contains(x) ? +x.dataset.m : null; };
  useEffect(() => { const t = setTimeout(() => { for (let m = von; m <= bis; m++) lade(m); }, 1200); return () => clearTimeout(t); }, [von, bis]);
  useEffect(() => () => [...f.current.keys()].forEach(auf), []);
  useEffect(() => {
    if (!pc) return; const d = (e) => { if (e.repeat || e.metaKey || e.ctrlKey || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || document.querySelector('dialog[open]')) return; const i = PC.indexOf(e.key.toLowerCase()); if (i >= 0 && von + i <= bis) { e.preventDefault(); drueck('k' + i, von + i); } }, u = (e) => { const i = PC.indexOf(e.key.toLowerCase()); if (i >= 0) auf('k' + i); };
    addEventListener('keydown', d); addEventListener('keyup', u); return () => { removeEventListener('keydown', d); removeEventListener('keyup', u); };
  }, [pc, von, bis, tun]);
  const T = Array.from({ length: bis - von + 1 }, (_, i) => von + i), w = T.filter((m) => !schwarz(m)), b = 100 / w.length;
  return html`<div class="klav" ref=${r} style=${`height:${h}px`} role="group" aria-label="Klaviatur" onPointerDown=${(e) => { const m = m_(e); if (m === null) return; e.preventDefault(); try { audio(); } catch {} e.target.releasePointerCapture?.(e.pointerId); drueck(e.pointerId, m); }} onPointerMove=${(e) => { if (!f.current.has(e.pointerId)) return; const m = m_(e); if (m !== null) drueck(e.pointerId, m); }} onPointerUp=${(e) => auf(e.pointerId)} onPointerCancel=${(e) => auf(e.pointerId)} onPointerLeave=${(e) => auf(e.pointerId)} onContextMenu=${(e) => e.preventDefault()}>
    ${w.map((m, i) => html`<div key=${m} data-m=${m} class=${cx('wt', an.has(m) && 'an')} style=${`left:${i * b}%;width:${b}%;${zeig[m]?.f ? `--z:${zeig[m].f}` : ''}`} data-z=${zeig[m] ? 1 : null}><span>${zeig[m]?.t ?? (namen === 'alle' || (namen === 'c' && m % 12 === 0) ? (m % 12 ? N[m % 12] : ['C', 'c', 'c′', 'c″', 'c‴'][Math.floor(m / 12) - 3] || 'C') : '')}</span></div>`)}
    ${T.filter(schwarz).map((m) => { const i = w.filter((x) => x < m).length; return html`<div key=${m} data-m=${m} class=${cx('st', an.has(m) && 'an')} style=${`left:${i * b - b * 0.31}%;width:${b * 0.62}%;${zeig[m]?.f ? `--z:${zeig[m].f}` : ''}`} data-z=${zeig[m] ? 1 : null}><span>${zeig[m]?.t ?? (namen === 'alle' ? N[m % 12] : '')}</span></div>`; })}</div>`;
}
/* tun(m, Stärke, gedrückt, mit). MIDI-Keyboard: Chrome, Edge und Firefox können das, Safari auf iPhone und iPad nicht */
export const midiGeht = () => 'requestMIDIAccess' in navigator;
export function useMidi(an, tun) {
  const [n, s] = useState(null), t = useRef(tun); t.current = tun;
  useEffect(() => { if (!an || !midiGeht()) return; let a, weg = false, zuletzt = 0; const da = new Set(); navigator.requestMIDIAccess().then((x) => { if (weg) return; a = x; const bind = () => { const l = [...a.inputs.values()]; s(l.map((i) => i.name)); l.forEach((i) => { i.onmidimessage = (e) => { const [st, m, v] = e.data; if ((st & 240) === 144 && v) { const j = performance.now(), mit = da.size > 0 && j - zuletzt < ZUGLEICH; zuletzt = j; da.add(m); t.current(m, v / 127, true, mit); } else if ((st & 240) === 128 || ((st & 240) === 144 && !v)) { da.delete(m); t.current(m, 0, false); } }; }); }; a.onstatechange = bind; bind(); }).catch(() => s([])); return () => { weg = true; a?.inputs.forEach((i) => { i.onmidimessage = null; }); }; }, [an]); return n;
}
