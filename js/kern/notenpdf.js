/* Sammel-PDF mit Noten: Seiten zeichnen, Titel lesen, Stückanfänge finden und die PDF in einzelne PDFs schneiden */
import { skript } from './ui.js';

/* ---------- Arbeiter ---------- */
/* leser({ art: 'seite', rgba, w, h }) → Systeme einer Seite, leser({ art: 'stueck', systeme }) → Stück. sag(art, …) meldet den Stand */
let W = null, nr = 0, melder = null; const offen = new Map();
export function leser(m, sag) {
  if (!W) { W = new Worker(new URL('../lib/homr/arbeiter.js', import.meta.url), { type: 'module' }); W.onmessage = ({ data: d }) => { if (!d.nr) return melder?.(d.art, ...d.w); const o = offen.get(d.nr); offen.delete(d.nr); d.f ? o?.no(new Error(d.f)) : o?.ok(d.r); }; W.onerror = (e) => { W?.terminate(); W = null; for (const o of offen.values()) o.no(new Error(e.message || 'Laden')); offen.clear(); }; }
  const n = ++nr; if (sag) melder = sag; return new Promise((ok, no) => { offen.set(n, { ok, no }); W.postMessage({ ...m, nr: n }, m.rgba ? [m.rgba] : []); });
}
export const leserWeg = () => { W?.terminate(); W = null; melder = null; for (const o of offen.values()) o.no(new Error('abgebrochen')); offen.clear(); };
export const leserDa = async () => { try { return !!(await (await caches.open('noten-1')).match(new URL('../lib/homr/modelle/decoder.bin', import.meta.url).href)); } catch { return false; } };

/* ---------- Seiten ---------- */
const pdfjs = async () => { const p = await import('../lib/pdf.mjs'); p.GlobalWorkerOptions.workerSrc = new URL('../lib/pdf.worker.mjs', import.meta.url).href; return p; };
/* Tempo in Vierteln pro Minute, aus „♩ = 72“ oder einem Wort wie Andante */
const WORT = [['prestissimo', 190], ['presto', 176], ['vivacissimo', 168], ['vivace', 152], ['vivo', 150], ['allegretto', 112], ['allegro', 132], ['moderato', 104], ['andantino', 88], ['andante', 78], ['larghetto', 62], ['adagietto', 72], ['adagio', 68], ['largo', 50], ['lento', 54], ['grave', 42], ['sehr schnell', 160], ['schnell', 144], ['lebhaft', 132], ['bewegt', 116], ['mäßig', 96], ['sehr langsam', 46], ['langsam', 58], ['ruhig', 72]];
/* Wörter, die nur am Anfang eines Stücks ein Tempo nahelegen */
const ANFANG = [['con fuoco', 148], ['con brio', 144], ['agitato', 138], ['animato', 120], ['scherzando', 126], ['con moto', 104], ['giocoso', 120], ['grazioso', 104], ['maestoso', 84], ['tranquillo', 72], ['cantabile', 76], ['sostenuto', 66], ['dolente', 60]];
export function tempoAus(t, anfang) { const m = String(t).match(/(\.|)\s*=\s*(?:ca?\.?\s*)?(\d{2,3})(?!\d)/), n = m && +m[2]; if (n >= 24 && n <= 300) return Math.round(m[1] ? n * 1.5 : n); const k = ` ${String(t).toLowerCase()} `; return (anfang ? [...WORT, ...ANFANG] : WORT).find(([w]) => new RegExp(`[^a-zäöü]${w}[^a-zäöü]`).test(k))?.[1] || 0; }
const BUCH = /[A-Za-zÀ-ÖØ-öø-ÿ\u0100-\u0151\u0154-\u017f\u0400-\u04ff]/g, buch = (t) => (t.match(BUCH) || []).length;
/* Textzeilen einer Seite mit Lage und Größe als Anteil der Höhe. Notenschriften liefern einzelne Zeichen und fallen heraus */
async function zeilenVon(s, v) {
  const L = [], T = (await s.getTextContent()).items.filter((i) => i.str?.trim()).map((i) => { const [x, y] = v.convertToViewportPoint(i.transform[4], i.transform[5]), h = Math.hypot(i.transform[2], i.transform[3]); return { t: i.str, x: x / v.width, y: y / v.height, h: (h * v.scale) / v.height, b: (i.width * v.scale) / v.width }; }).sort((a, b) => a.y - b.y || a.x - b.x);
  for (const i of T) { const z = L.find((q) => Math.abs(q.y - i.y) < Math.max(q.h, i.h) * 0.35 && Math.abs(q.h - i.h) < q.h * 0.25 && i.x - q.x1 < q.h * 2.5 && i.x >= q.x1 - q.h); if (z) { z.t += (i.x - z.x1 > z.h * 0.12 && !z.t.endsWith(' ') ? ' ' : '') + i.t; z.x1 = i.x + i.b; } else L.push({ ...i, x1: i.x + i.b }); }
  const zahlen = T.filter((i) => /=\s*(ca?\.?\s*)?\d{2,3}/.test(i.t) || (/^\d{2,3}\)?$/.test(i.t.trim()) && T.some((q) => q !== i && Math.abs(q.y - i.y) < i.h * 0.5 && /=\s*$/.test(q.t) && i.x - q.x > 0 && i.x - q.x < 0.08))).map((i) => ({ ...i, t: i.t.includes('=') ? i.t : `= ${i.t}`, bpm: 1 }));
  return L.map((z) => ({ ...z, t: z.t.replace(/\s+/g, ' ').trim() })).filter((z) => buch(z.t) >= 3 && buch(z.t) >= z.t.replace(/\s/g, '').length * 0.5).concat(zahlen);
}
/* Quelle: { n, seite(i) → { bild, c, text } }. Fotos zählen als je eine Seite */
export async function quelle(dateien) {
  const Q = [];
  for (const f of dateien) {
    if (/pdf$/i.test(f.type) || /\.pdf$/i.test(f.name)) {
      const b = new Uint8Array(await f.arrayBuffer()); let d; try { d = await (await pdfjs()).getDocument({ data: b.slice(), isEvalSupported: false }).promise; } catch (e) { throw e?.name === 'PasswordException' ? { msg: `„${f.name}“ ist mit einem Passwort geschützt.`, rat: 'Öffne die PDF, tippe auf Teilen und Drucken und sichere sie von dort als neue PDF. Die hat kein Passwort mehr.' } : { msg: `„${f.name}“ ließ sich nicht öffnen. Die Datei ist wohl beschädigt oder nicht ganz geladen.`, rat: 'Lade sie noch einmal herunter oder nimm Bildschirmfotos der Seiten.', roh: String(e?.message || e) }; }
      const L = new Map(); try { const gehe = async (l) => { for (const o of l || []) { let z = o.dest; if (typeof z === 'string') z = await d.getDestination(z); if (z?.[0]) { const i = typeof z[0] === 'object' ? await d.getPageIndex(z[0]) : z[0]; if (!L.has(i)) L.set(i, []); L.get(i).push(o.title); } await gehe(o.items); } }; await gehe(await d.getOutline()); } catch {}
      for (let i = 0; i < d.numPages; i++) Q.push({ datei: f, b, i, d, lese: L.get(i) || [] });
    } else Q.push({ datei: f, i: 0 });
  }
  return Q;
}
/* Manche Formate wie HEIC öffnet Safari nur als normales Bild */
async function alsBild(f) { const u = URL.createObjectURL(f), b = new Image(); try { b.src = u; await b.decode(); if (!b.naturalWidth) throw 0; return Object.assign(b, { width: b.naturalWidth, height: b.naturalHeight }); } catch { throw { msg: `„${f.name}“ ist kein lesbares Bild.`, rat: 'Öffne das Bild, mach ein Bildschirmfoto davon und lies das Bildschirmfoto ein.' }; } finally { setTimeout(() => URL.revokeObjectURL(u), 6e4); } }
/* Liegt die Seite quer? Notenlinien sind die längsten geraden Striche. tinte: Anteil dunkler Punkte, fast 0 bei leeren Seiten */
export function lage(c) {
  const f = 1000 / Math.max(c.width, c.height), w = Math.max(1, Math.round(c.width * f)), h = Math.max(1, Math.round(c.height * f)), o = document.createElement('canvas'), x = o.getContext('2d', { willReadFrequently: true }); o.width = w; o.height = h; x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data, G = new Uint8Array(w * h), K = 20, bw = Math.ceil(w / K), bh = Math.ceil(h / K), B = new Float32Array(bw * bh); let n = 0, hell = 0; for (let i = 0; i < G.length; i++) { G[i] = (d[4 * i] * 3 + d[4 * i + 1] * 6 + d[4 * i + 2]) / 10; hell += G[i]; } if (hell / G.length < 100) for (let i = 0; i < G.length; i++) G[i] = 255 - G[i];      // dunkler Modus
  /* So hell ist das Papier in jedem Kästchen. Erst im Vergleich damit ist etwas Tinte, sonst zählen Schatten mit. Viel dunklere Kästchen sind der Tisch neben dem Blatt */
  for (let q = 0; q < B.length; q++) { const x0 = (q % bw) * K, y0 = Math.floor(q / bw) * K, L = []; for (let j = y0; j < Math.min(h, y0 + K); j++) for (let i = x0; i < Math.min(w, x0 + K); i++) L.push(G[j * w + i]); L.sort((r, s) => r - s); B[q] = L[Math.floor(L.length * 0.75)]; }
  const papier = B.slice().sort()[B.length >> 1], D = new Uint8Array(w * h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const u = Math.max(0, Math.min(bw - 1, i / K - 0.5)), v = Math.max(0, Math.min(bh - 1, j / K - 0.5)), a = Math.floor(u), b = Math.floor(v), a1 = Math.min(bw - 1, a + 1), b1 = Math.min(bh - 1, b + 1), o = B[b * bw + a], p = B[b * bw + a1], q = B[b1 * bw + a], r = B[b1 * bw + a1]; if (Math.min(o, p, q, r) < papier * 0.3) continue; const m = (o + (p - o) * (u - a)) * (1 - v + b) + (q + (r - q) * (u - a)) * (v - b); const g = G[j * w + i]; if (g < m * 0.9) { D[j * w + i] = 2; n++; } else if (g < m * 0.95) D[j * w + i] = 1; }
  const lauf = (a, b, da, db, ab) => { let s = 0; for (let i = 0; i < a; i++) for (let j = 0, l = 0; j <= b; j++) if (j < b && D[i * da + j * db] >= ab) l++; else { if (l >= 30) s += l; l = 0; } return s; };
  let quer = lauf(w, h, 1, w, 2), laengs = lauf(h, w, w, 1, 2); if (Math.max(quer, laengs) < 4 * h) { quer = lauf(w, h, 1, w, 1); laengs = lauf(h, w, w, 1, 1); } return { quer: quer > 2.5 * laengs && quer > 4 * h, tinte: n / G.length };
}
export async function seite(q, lang = 2600) {
  const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }); let text = [];
  if (q.d) { const s = await q.d.getPage(q.i + 1), v0 = s.getViewport({ scale: 1 }), v = s.getViewport({ scale: lang / Math.max(v0.width, v0.height) }); c.width = Math.round(v.width); c.height = Math.round(v.height); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); await s.render({ canvasContext: x, viewport: v }).promise; try { text = await zeilenVon(s, v); } catch {} s.cleanup(); }
  else { const b = await createImageBitmap(q.datei).catch(() => alsBild(q.datei)), f = Math.min(1, lang / Math.max(b.width, b.height)); c.width = Math.round(b.width * f); c.height = Math.round(b.height * f); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0, c.width, c.height); b.close?.(); }
  if (q.dreh) { const g = q.dreh, d = document.createElement('canvas'), y = d.getContext('2d', { willReadFrequently: true }), h = g % 180 ? 1 : 0; d.width = h ? c.height : c.width; d.height = h ? c.width : c.height; y.translate(d.width / 2, d.height / 2); y.rotate((g * Math.PI) / 180); y.drawImage(c, -c.width / 2, -c.height / 2); c.width = 0; return { c: d, text: [], roh: () => y.getImageData(0, 0, d.width, d.height).data.buffer }; }
  return { c, text, roh: () => x.getImageData(0, 0, c.width, c.height).data.buffer };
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
    const zh = (g.y1 - g.y0) / (g.zeilen > 1 ? 3 : 1), U = S[g.s].text.filter((z) => z.y > g.von && z.y < g.y0 + zh * 0.2), T = U.filter((z) => !z.bpm), G = T.filter((z) => z.h > zh * 0.55 && !/^(seite|page)?\s*\d+$/i.test(z.t)).sort((a, b) => b.h - a.h), gr = G[0], M = gr ? T.filter((z) => Math.abs(z.h - gr.h) < gr.h * 0.12 && Math.abs(z.y - gr.y) < gr.h * 3.2).sort((a, b) => a.y - b.y) : [], lese = g.g ? [] : S[g.s].lese;
    let p = 0; if (gr) p += gr.h > zh * 0.85 ? 3 : 2; if (lese.length) p += 2.5; if (g.x0 > mx + 0.02) p += 1.5; if (g.ts) p += 1.5; if (A[i - 1]?.fin) p += 1.5; if (g.g ? g.luft > luft * 1.5 : g.y0 > oben + 0.04) p += 1; if (!T.length && g.text >= 4 && g.hoch > 1.4) p += 1;
    /* Hat die PDF echten Text, braucht ein neues Stück eine Überschrift. So bleiben Sätze ohne Titel beisammen */
    g.punkte = p; g.start = !i || p >= 3 && (!mitText || !!gr || !!lese.length || p >= 5); g.unsicher = !gr && !lese.length;
    if (g.start) { const B = U.filter((z) => z.y > g.y0 - zh * 3.5); g.tempo = tempoAus(B.find((z) => z.bpm)?.t || '') || tempoAus(B.map((z) => z.t).join(' ')); g.titel = (M.map((z) => z.t).join(' ') || lese[0] || '').replace(/\s+/g, ' ').slice(0, 90); g.wer = (T.filter((z) => z !== gr && !M.includes(z) && z.x1 > 0.72 && z.x > 0.45 && buch(z.t) >= 4).sort((a, b) => b.y - a.y).at(-1)?.t || '').replace(/^(komponist|music by|musik|composer|composed by|von|by)\s*:?\s+/i, '').slice(0, 60); }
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
    const q = Q[s], n = S[s].info.length, I = S[s].info, y0 = a ? I[a - 1].y1 + schnitt(I, a) : 0, y1 = b < n ? I[b - 1].y1 + schnitt(I, b) : 1; let ok = false;
    if (q.b) try { q.pl ??= await L.PDFDocument.load(q.b, { updateMetadata: false }); Q.forEach((z) => { if (z.b === q.b) z.pl = q.pl; }); const [p] = await D.copyPages(q.pl, [q.i]), m = p.getCropBox(), dr = p.getRotation().angle % 360; if ((a || b < n) && !dr && !q.dreh) p.setCropBox(m.x, m.y + m.height * (1 - y1), m.width, m.height * (y1 - y0)); if ((dr || q.dreh) && (a || b < n)) throw 0; if (q.dreh) p.setRotation(L.degrees((dr + q.dreh) % 360)); D.addPage(p); ok = true; } catch {}
    if (!ok) { const { c } = await seite(q, 2200), im = await D.embedJpg(streifen(c, y0, y1, c.width, 0.8)), w = 595, h = (w * im.height) / im.width; D.addPage([w, h]).drawImage(im, { x: 0, y: 0, width: w, height: h }); }
  }
  return D.save();
}
/* Schnitt knapp unter dem letzten System des vorigen Stücks, damit die Überschrift beim neuen bleibt */
export const schnitt = (I, g) => Math.min(0.022, (I[g].y0 - I[g - 1].y1) * 0.3);
