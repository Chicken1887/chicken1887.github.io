/* Hintergrund-Arbeiter für das Notenlesen, damit die Seite dabei bedienbar bleibt. Gelesene Seiten bleiben hier liegen,
   die Stücke werden daraus zusammengesetzt. So kostet Trennen oder Verbinden keine neue Bilderkennung */
import { lesen, zusammen } from './notenbild.js';
const S = new Map();
export function tue(m) {
  if (m.art === 'weg') return S.clear();
  if (m.art === 'lesen') { const D = lesen(m.bild); S.set(m.seite, D); return D ? D.info : []; }
  const G = m.teile.flatMap(([s, a, b]) => S.get(s)?.G.slice(a, b) || []); return zusammen(G, S.get(m.teile[0]?.[0]) || {});
}
if (typeof document === 'undefined') self.onmessage = (e) => { let r, f = ''; try { r = tue(e.data); } catch (x) { f = String(x?.message || x); } self.postMessage({ nr: e.data.nr, r, f }); };
