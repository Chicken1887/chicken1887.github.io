/* Radio und Hörproben: spielen weiter, wenn man den Bereich wechselt */
import { useState, useEffect } from '../lib/preact.js';
import { toast } from './ui.js';
const a = new Audio(); let s = null, z = ''; const h = new Set(), melde = () => h.forEach((f) => f());
a.addEventListener('playing', () => { z = 'an'; melde(); }); a.addEventListener('pause', () => { if (z !== 'laedt') { z = 'aus'; melde(); } }); a.addEventListener('ended', () => { s = null; z = ''; melde(); }); a.addEventListener('error', () => { if (!s) return; toast(`„${s.n}“ lässt sich gerade nicht abspielen.`, { art: 'warn' }); s = null; z = ''; melde(); });
export function spiele(x) { if (s?.url === x.url) { if (a.paused) { z = 'laedt'; a.play().catch(() => {}); } else a.pause(); return melde(); } s = x; z = 'laedt'; a.src = x.url; a.play().catch(() => {}); if ('mediaSession' in navigator) try { navigator.mediaSession.metadata = new MediaMetadata({ title: x.n, artist: x.wer || 'Radio' }); } catch {} melde(); }
export const still = () => { s = null; z = ''; a.pause(); a.removeAttribute('src'); a.load(); melde(); };
export function useSpieler() { const [, m] = useState(0); useEffect(() => { const f = () => m((x) => x + 1); h.add(f); return () => h.delete(f); }, []); return s && { ...s, zustand: z }; }
