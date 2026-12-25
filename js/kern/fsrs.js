/* Wiederholen nach FSRS 4.5: Jede Karte hat eine Schwierigkeit D (1–10) und eine Stabilität S (Tage, nach denen man sie noch zu 90 % weiß) */
import { heute, plus, abstand } from './zeit.js';
const W = [0.4872, 1.4003, 3.7145, 13.8206, 5.1618, 1.2298, 0.8975, 0.031, 1.6474, 0.1367, 1.0461, 2.1072, 0.0793, 0.3246, 1.587, 0.2272, 2.8755], F = 19 / 81;
const klemm = (x, a, b) => Math.min(b, Math.max(a, x));
export const abruf = (k, tag = heute()) => (k.S ? (1 + (F * Math.max(0, abstand(tag, k.zuletzt || tag))) / k.S) ** -0.5 : 0);
/* g: 1 nochmal, 2 schwer, 3 gut, 4 leicht. ziel: gewünschte Behaltensquote */
export function bewerte(k, g, ziel = 0.9) {
  let D, S; const t = heute();
  if (!k.S) { S = W[g - 1]; D = klemm(W[4] - (g - 3) * W[5], 1, 10); } else {
    const R = abruf(k), d = k.D || 5; D = klemm(W[7] * W[4] + (1 - W[7]) * (d - W[6] * (g - 3)), 1, 10);
    S = g === 1 ? Math.min(k.S, W[11] * D ** -W[12] * ((k.S + 1) ** W[13] - 1) * Math.exp(W[14] * (1 - R))) : k.S * (1 + Math.exp(W[8]) * (11 - D) * k.S ** -W[9] * (Math.exp(W[10] * (1 - R)) - 1) * (g === 2 ? W[15] : g === 4 ? W[16] : 1));
  }
  const n = g === 1 ? 0 : Math.max(1, Math.min(365, Math.round((S / F) * (ziel ** -2 - 1))));
  return { D: +D.toFixed(2), S: +Math.max(0.1, S).toFixed(2), zuletzt: t, faellig: plus(t, n), n: (k.n || 0) + 1, f: (k.f || 0) + (g === 1 ? 1 : 0), tage: n };
}
export const spanne = (n) => (n === 0 ? 'gleich' : n === 1 ? '1 Tag' : n < 31 ? `${n} Tage` : n < 365 ? `${Math.round(n / 30)} Mon.` : '1 Jahr');
