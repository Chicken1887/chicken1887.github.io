/* Sammel-PDF mit Noten: Seiten zeichnen, Titel lesen, Stückanfänge finden und die PDF in einzelne PDFs schneiden */
import { skript } from './ui.js';

/* ---------- Arbeiter ---------- */
let W = null, nr = 0, direkt = null; const offen = new Map();
const hier = async (m) => { direkt ??= await import('./notenleser.js'); await new Promise((r) => setTimeout(r, 20)); return direkt.tue(m); };
export async function leser(m) {
  if (direkt || !('Worker' in globalThis)) return hier(m);
  if (!W) { W = new Worker(new URL('./notenleser.js', import.meta.url), { type: 'module' }); W.onmessage = (e) => { const o = offen.get(e.data.nr); offen.delete(e.data.nr); e.data.f ? o?.no(new Error(e.data.f)) : o?.ok(e.data.r); }; W.onerror = () => { W = null; for (const o of offen.values()) o.no({ start: 1 }); offen.clear(); }; }
  const n = ++nr, { g, ...k } = m.bild || {};
  try { return await new Promise((ok, no) => { offen.set(n, { ok, no }); W.postMessage({ ...m, nr: n, ...(g ? { bild: { ...k, g } } : {}) }); }); } catch (e) { if (e?.start && !leser.lief) return hier(m); throw e; } finally { leser.lief = !direkt; }
}
export const leserWeg = () => { W?.terminate(); W = null; leser.lief = false; direkt?.tue({ art: 'weg' }); direkt = null; offen.clear(); };

/* ---------- Seiten ---------- */
const pdfjs = async () => { const p = await import('../lib/pdf.mjs'); p.GlobalWorkerOptions.workerSrc = new URL('../lib/pdf.worker.mjs', import.meta.url).href; return p; };
function grau(c) {
  const d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height).data, g = new Uint8Array(c.width * c.height); let s = 0;
  for (let i = 0; i < g.length; i++) s += g[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11;
  if (s / g.length < 100) for (let i = 0; i < g.length; i++) g[i] = 255 - g[i];        // dunkler Modus: helle Noten auf dunklem Grund
  return { w: c.width, h: c.height, g };
}
const BUCH = /[A-Za-zÀ-ÖØ-öø-ÿ\u0100-\u0151\u0154-\u017f\u0400-\u04ff]/g, buch = (t) => (t.match(BUCH) || []).length;
/* Textzeilen einer Seite mit Lage und Größe als Anteil der Höhe. Notenschriften liefern einzelne Zeichen und fallen heraus */
async function zeilenVon(s, v) {
  const L = [], T = (await s.getTextContent()).items.filter((i) => i.str?.trim()).map((i) => { const [x, y] = v.convertToViewportPoint(i.transform[4], i.transform[5]), h = Math.hypot(i.transform[2], i.transform[3]); return { t: i.str, x: x / v.width, y: y / v.height, h: (h * v.scale) / v.height, b: (i.width * v.scale) / v.width }; }).sort((a, b) => a.y - b.y || a.x - b.x);
  for (const i of T) { const z = L.find((q) => Math.abs(q.y - i.y) < Math.max(q.h, i.h) * 0.35 && Math.abs(q.h - i.h) < q.h * 0.25 && i.x - q.x1 < q.h * 2.5 && i.x >= q.x1 - q.h); if (z) { z.t += (i.x - z.x1 > z.h * 0.12 && !z.t.endsWith(' ') ? ' ' : '') + i.t; z.x1 = i.x + i.b; } else L.push({ ...i, x1: i.x + i.b }); }
  return L.map((z) => ({ ...z, t: z.t.replace(/\s+/g, ' ').trim() })).filter((z) => buch(z.t) >= 3 && buch(z.t) >= z.t.replace(/\s/g, '').length * 0.5);
}
/* Quelle: { n, seite(i) → { bild, c, text } }. Fotos zählen als je eine Seite */
export async function quelle(dateien) {
  const Q = [];
  for (const f of dateien) {
    if (/pdf$/i.test(f.type) || /\.pdf$/i.test(f.name)) {
      const b = new Uint8Array(await f.arrayBuffer()); let d; try { d = await (await pdfjs()).getDocument({ data: b.slice(), isEvalSupported: false }).promise; } catch (e) { throw { msg: e?.name === 'PasswordException' ? `„${f.name}“ ist mit einem Passwort geschützt.` : `„${f.name}“ ließ sich nicht öffnen.` }; }
      const L = new Map(); try { const gehe = async (l) => { for (const o of l || []) { let z = o.dest; if (typeof z === 'string') z = await d.getDestination(z); if (z?.[0]) { const i = typeof z[0] === 'object' ? await d.getPageIndex(z[0]) : z[0]; if (!L.has(i)) L.set(i, []); L.get(i).push(o.title); } await gehe(o.items); } }; await gehe(await d.getOutline()); } catch {}
      for (let i = 0; i < d.numPages; i++) Q.push({ datei: f, b, i, d, lese: L.get(i) || [] });
    } else Q.push({ datei: f, i: 0 });
  }
  return Q;
}
export async function seite(q, lang = 2600) {
  const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }); let text = [];
  if (q.d) { const s = await q.d.getPage(q.i + 1), v0 = s.getViewport({ scale: 1 }), v = s.getViewport({ scale: lang / Math.max(v0.width, v0.height) }); c.width = Math.round(v.width); c.height = Math.round(v.height); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); await s.render({ canvasContext: x, viewport: v }).promise; try { text = await zeilenVon(s, v); } catch {} s.cleanup(); }
  else { const b = await createImageBitmap(q.datei).catch(() => { throw { msg: `„${q.datei.name}“ ist kein lesbares Bild.` }; }), f = Math.min(1, lang / Math.max(b.width, b.height)); c.width = Math.round(b.width * f); c.height = Math.round(b.height * f); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0, c.width, c.height); b.close?.(); }
  return { c, text, bild: () => grau(c) };
}
/* Ausschnitt als kleines Bild, für Vorschau und Titelerkennung */
export function streifen(c, y0, y1, breit, guete = 0.72) { const a = Math.max(0, Math.floor(y0 * c.height)), h = Math.max(8, Math.min(c.height, Math.ceil(y1 * c.height)) - a), f = breit / c.width, o = document.createElement('canvas'); o.width = breit; o.height = Math.max(4, Math.round(h * f)); o.getContext('2d').drawImage(c, 0, a, c.width, h, 0, 0, o.width, o.height); return o.toDataURL('image/jpeg', guete); }

/* ---------- Wo fängt ein Stück an? ---------- */
const mitte = (l) => [...l].sort((a, b) => a - b)[l.length >> 1] || 0;
/* S: [{ info, text, lese }] je Seite → flache Liste der Systeme mit start, titel, wer, unsicher */
export function anfaenge(S) {
  const mitText = S.some((s) => s.text.length && s.info.length), A = [];
  S.forEach((s, si) => s.info.forEach((g, gi) => A.push({ ...g, s: si, g: gi, text: g.text, von: gi ? s.info[gi - 1].y1 : 0 })));
  const mx = mitte(A.map((g) => g.x0)), luft = mitte(A.filter((g) => g.g).map((g) => g.luft)) || 8, oben = mitte(A.filter((g) => !g.g).map((g) => g.y0));
  A.forEach((g, i) => {
    const zh = (g.y1 - g.y0) / (g.zeilen > 1 ? 3 : 1), T = S[g.s].text.filter((z) => z.y > g.von && z.y < g.y0 + zh * 0.2), G = T.filter((z) => z.h > zh * 0.55 && !/^(seite|page)?\s*\d+$/i.test(z.t)).sort((a, b) => b.h - a.h), gr = G[0], M = gr ? T.filter((z) => Math.abs(z.h - gr.h) < gr.h * 0.12 && Math.abs(z.y - gr.y) < gr.h * 3.2).sort((a, b) => a.y - b.y) : [], lese = g.g ? [] : S[g.s].lese;
    let p = 0; if (gr) p += gr.h > zh * 0.85 ? 3 : 2; if (lese.length) p += 2.5; if (g.x0 > mx + 0.02) p += 1.5; if (g.ts) p += 1.5; if (A[i - 1]?.fin) p += 1.5; if (g.g ? g.luft > luft * 1.5 : g.y0 > oben + 0.04) p += 1; if (!T.length && g.text >= 4 && g.hoch > 1.4) p += 1;
    /* Hat die PDF echten Text, braucht ein neues Stück eine Überschrift. So bleiben Sätze ohne Titel beisammen */
    g.punkte = p; g.start = !i || p >= 3 && (!mitText || !!gr || !!lese.length || p >= 5); g.unsicher = !gr && !lese.length;
    if (g.start) { g.titel = (M.map((z) => z.t).join(' ') || lese[0] || '').replace(/\s+/g, ' ').slice(0, 90); g.wer = (T.filter((z) => z !== gr && !M.includes(z) && z.x1 > 0.72 && z.x > 0.45 && buch(z.t) >= 4).sort((a, b) => b.y - a.y).at(-1)?.t || '').replace(/^(komponist|music by|musik|composer|composed by|von|by)\s*:?\s+/i, '').slice(0, 60); }
  });
  return A;
}
/* Systeme → Stücke: { titel, wer, sys: [i…], teile: [[seite, von, bis]…] } */
export function stuecke(A) { const O = []; A.forEach((g, i) => { if (g.start || !O.length) O.push({ titel: g.titel || '', wer: g.wer || '', sys: [] }); O.at(-1).sys.push(i); }); return O.map((o) => ({ ...o, teile: teileVon(A, o.sys) })); }
export const teileVon = (A, sys) => { const T = []; for (const i of sys) { const { s, g } = A[i], t = T.at(-1); if (t && t[0] === s && t[2] === g) t[2]++; else T.push([s, g, g + 1]); } return T; };

/* ---------- PDF schneiden ---------- */
/* Seiten bleiben scharf wie im Original. Teilt sich eine Seite auf zwei Stücke auf, zeigt jede PDF nur ihren Teil */
export async function schneide(Q, A, teile, S) {
  await skript('js/lib/pdf-lib.js'); const L = globalThis.PDFLib, D = await L.PDFDocument.create();
  for (const [s, a, b] of teile) {
    const q = Q[s], n = S[s].info.length, I = S[s].info, y0 = a ? (I[a - 1].y1 + schnitt(A, s, a)) : 0, y1 = b < n ? I[b - 1].y1 + schnitt(A, s, b) : 1; let ok = false;
    if (q.b) try { q.pl ??= await L.PDFDocument.load(q.b, { updateMetadata: false }); Q.forEach((z) => { if (z.b === q.b) z.pl = q.pl; }); const [p] = await D.copyPages(q.pl, [q.i]), m = p.getCropBox(), dr = p.getRotation().angle % 360; if ((a || b < n) && !dr) p.setCropBox(m.x, m.y + m.height * (1 - y1), m.width, m.height * (y1 - y0)); if (dr && (a || b < n)) throw 0; D.addPage(p); ok = true; } catch {}
    if (!ok) { const { c } = await seite(q, 2200), im = await D.embedJpg(streifen(c, y0, y1, c.width, 0.8)), w = 595, h = (w * im.height) / im.width; D.addPage([w, h]).drawImage(im, { x: 0, y: 0, width: w, height: h }); }
  }
  return D.save();
}
/* Schnitt knapp unter dem letzten System des vorigen Stücks, damit die Überschrift beim neuen bleibt */
const schnitt = (A, s, g) => { const n = A.find((x) => x.s === s && x.g === g), v = A.find((x) => x.s === s && x.g === g - 1); return Math.min(0.022, (n.y0 - v.y1) * 0.3); };
