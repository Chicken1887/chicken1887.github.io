/* Eine laufende Uhr für Lernen und Üben. Sie überlebt Seitenwechsel und Neuladen. */
import { useState, useEffect } from '../lib/preact.js';
import { gong } from './ton.js';
import { toast } from './ui.js';
const K = 'tagwerk.uhr'; let s = null; try { s = JSON.parse(localStorage.getItem(K)); } catch {}
const hoerer = new Set(), merk = () => { try { s ? localStorage.setItem(K, JSON.stringify(s)) : localStorage.removeItem(K); } catch {} hoerer.forEach((f) => f()); };
/* o: { art:'lernen'|'ueben', titel, meta, arbeit, pause } arbeit/pause in Minuten, 0 = Stoppuhr */
export const start = (o) => { s = { ...o, von: Date.now(), summe: 0, phase: 0 }; merk(); };
const verg = () => (s ? s.summe + (s.von ? Date.now() - s.von : 0) : 0) / 1000;
export const halt = () => { if (!s?.von) return; s.summe += Date.now() - s.von; s.von = 0; merk(); };
export const weiter = () => { if (!s || s.von) return; s.von = Date.now(); merk(); };
export function stand() {
  if (!s) return null; const v = verg(), a = (s.arbeit || 0) * 60, p = (s.pause || 0) * 60;
  if (!a) return { ...s, laeuft: !!s.von, sek: v, netto: v, pauseJetzt: false, n: 0 };
  const z = a + p, n = p ? Math.floor(v / z) : Math.floor(v / a), r = p ? v % z : v % a, pj = p > 0 && r >= a;
  return { ...s, laeuft: !!s.von, n, pauseJetzt: pj, rest: pj ? z - r : a - r, anteil: pj ? (r - a) / p : r / a, netto: n * a + Math.min(r, a), ph: n * 2 + (pj ? 1 : 0) };
}
export const ende = () => { const x = stand(); s = null; merk(); return x && { ...x, min: Math.round(x.netto / 60) }; };
setInterval(() => { const x = stand(); if (!x?.arbeit || !x.laeuft || x.ph === s.phase) return; const vor = s.phase; s.phase = x.ph; merk(); if (x.ph > vor) { try { gong(x.pauseJetzt ? 2 : 1); } catch {} toast(x.pauseJetzt ? `Pause, ${s.pause} Minuten` : 'Weiter geht’s'); } }, 1000);
export function useUhr() { const [, m] = useState(0); useEffect(() => { const f = () => m((x) => x + 1), t = setInterval(() => s?.von && f(), 500); hoerer.add(f); return () => { clearInterval(t); hoerer.delete(f); }; }, []); return stand(); }
/* Bildschirm anlassen, solange etwas läuft */
let w = null; export async function wach(an) { try { if (an && !w) { w = await navigator.wakeLock?.request('screen'); w?.addEventListener('release', () => (w = null)); } else if (!an) { await w?.release(); w = null; } } catch {} }
