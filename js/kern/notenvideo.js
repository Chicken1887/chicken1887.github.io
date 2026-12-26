/* Bildschirmaufnahme einer Notenapp → Notenseiten und Bilder ihrer Einstellungen. Blättern, senkrechtes Scrollen und Fenster über den Noten werden getrennt, alles auf dem Gerät */
import { kiJson } from './ki.js';
import { TONARTEN } from '../bereiche/noten.js';
export const istVideo = (f) => /^video\//.test(f.type) || /\.(mp4|mov|m4v|webm)$/i.test(f.name);
const LANG = 480, SP = 32, GLEICH = 0.93, MAXMIN = 20;      // Vergleichsbild: lange Seite in Punkten, Spalten je Zeile
const warte = (ms) => new Promise((ok) => setTimeout(ok, ms));
const leinwand = (w, h) => { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); return [c, c.getContext('2d', { willReadFrequently: true })]; };
const grau = (x, w, h) => { const d = x.getImageData(0, 0, w, h).data, G = new Float32Array(w * h); for (let i = 0; i < G.length; i++) G[i] = (d[4 * i] * 3 + d[4 * i + 1] * 6 + d[4 * i + 2]) / 10; return G; };

async function oeffne(f) {
  const v = document.createElement('video'), url = URL.createObjectURL(f); Object.assign(v, { muted: true, playsInline: true, preload: 'auto' }); v.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:0;pointer-events:none'; document.body.append(v);
  const zu = () => { v.removeAttribute('src'); v.load(); v.remove(); URL.revokeObjectURL(url); };
  try { await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = no; setTimeout(no, 30000); v.src = url; v.load(); }); if (!v.videoWidth) throw 0; } catch { zu(); throw { msg: `„${f.name}“ lässt sich in diesem Browser nicht abspielen.`, rat: 'Nimm die Bildschirmaufnahme am besten auf demselben Gerät auf, auf dem du sie einliest. Sonst gehen auch Bildschirmfotos der Seiten.' }; }
  const springe = (t) => new Promise((ok, no) => { const u = setTimeout(() => no({ msg: 'Das Video ließ sich nicht durchsuchen.', rat: 'Kürze die Aufnahme oder mach Bildschirmfotos der Seiten.' }), 12000); let neu = false; v.requestVideoFrameCallback?.(() => { neu = true; }); v.onseeked = async () => { for (let i = 0; i < 5 && !neu; i++) await warte(12); clearTimeout(u); ok(); }; v.currentTime = t; });      // Safari meldet „fertig“, bevor das Bild da ist
  if (!Number.isFinite(v.duration)) await springe(1e7).catch(() => {});
  return { v, dauer: v.duration, springe, zu };
}

/* Ein Bild: Vergleichswerte f je Zeile und Spalte, q dasselbe quer, k Kontrast */
function aufnahme(v, t) {
  const g = Math.min(1, 2600 / Math.max(v.videoWidth, v.videoHeight)), [c, x] = leinwand(v.videoWidth * g, v.videoHeight * g); x.drawImage(v, 0, 0, c.width, c.height);
  const m = LANG / Math.max(c.width, c.height), [o, y] = leinwand(c.width * m, c.height * m); y.imageSmoothingQuality = 'high'; y.drawImage(c, 0, 0, o.width, o.height);
  const w = o.width, h = o.height, G = grau(y, w, h), f = new Float32Array(h * SP), q = new Float32Array(w * SP), nf = new Float32Array(SP), nq = new Float32Array(SP); let s = 0, s2 = 0;
  for (let i = 0; i < w; i++) nf[(i * SP / w) | 0]++; for (let j = 0; j < h; j++) nq[(j * SP / h) | 0]++;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const p = G[j * w + i], a = (i * SP / w) | 0, b = (j * SP / h) | 0; f[j * SP + a] += p / nf[a]; q[i * SP + b] += p / nq[b]; s += p; s2 += p * p; }
  const n = G.length; return { t, c, w, h, G, f, q, k: Math.sqrt(Math.max(0, s2 / n - (s / n) ** 2)) };
}
const frei = (a) => { if (a?.c) { a.c.width = 0; a.c = null; } };
/* Um wie viele Zeilen ist b gegenüber a weitergescrollt? Ränder mit Leisten zählen nicht mit. { s, r Übereinstimmung bis 1 } */
function versatz(a, b, n, F = 'f') {
  const A = a[F], B = b[F], u = Math.round(n * 0.13), o = n - u, L = o - u; let best = { s: 0, r: -1 };
  const r = (s, schritt) => { const v = Math.max(u, u - s), z = Math.min(o, o - s); let sa = 0, sb = 0, aa = 0, bb = 0, ab = 0, m = 0; for (let y = v; y < z; y += schritt) for (let i = 0; i < SP; i++) { const p = A[(y + s) * SP + i], q = B[y * SP + i]; sa += p; sb += q; aa += p * p; bb += q * q; ab += p * q; m++; } const va = aa / m - (sa / m) ** 2, vb = bb / m - (sb / m) ** 2; if (va < 6 && vb < 6) return s ? 0 : Math.abs(sa - sb) / m < 6 ? 1 : 0; if (va < 6 || vb < 6) return 0; return (ab / m - (sa / m) * (sb / m)) / Math.sqrt(va * vb); };
  const r0 = r(0, 1); if (r0 > 0.985) return { s: 0, r: r0 };
  for (let s = -Math.floor(L * 0.72); s <= L * 0.72; s++) { const x = r(s, 2); if (x > best.r) best = { s, r: x }; } best.r = r(best.s, 1); return r0 >= best.r - 0.004 ? { s: 0, r: r0 } : best;
}
/* Notenzeilen: fünf lange dünne Striche in gleichem Abstand. Zurück: Mitten der Zeilen in Bildpunkten */
export function notenzeilen(c) {
  const [o, x] = leinwand(c.width, c.height); x.drawImage(c, 0, 0); const w = o.width, h = o.height, G = grau(x, w, h); o.width = 0; let hell = 0; for (let i = 0; i < G.length; i += 97) hell += G[i]; if (hell / Math.ceil(G.length / 97) < 100) for (let i = 0; i < G.length; i++) G[i] = 255 - G[i];
  const D = Math.max(2, Math.round(Math.max(w, h) / 700)), Z = [], N = new Float32Array(h); for (let y = D; y < h - D; y++) { let n = 0; for (let i = 0; i < w; i += 2) { const p = G[y * w + i]; if (G[(y - D) * w + i] - p > 14 && G[(y + D) * w + i] - p > 14) n++; } N[y] = (2 * n) / w; }
  for (let y = 1; y < h - 1; y++) if (N[y] > 0.22 && N[y] >= N[y - 1] && N[y] > N[y + 1]) { if (Z.length && y - Z.at(-1) < 3) { if (N[y] > N[Z.at(-1)]) Z[Z.length - 1] = y; } else Z.push(y); }
  const E = []; for (let i = 0; i + 4 < Z.length; i++) { const d = (Z[i + 4] - Z[i]) / 4; if (d < 3 || d > h * 0.05) continue; if ([1, 2, 3].every((k) => Math.abs(Z[i + k] - Z[i] - k * d) <= Math.max(1.2, d * 0.2))) { E.push((Z[i] + Z[i + 4]) / 2); i += 4; } } return E;
}
/* Liegt b als Fenster über a? Anteil der bedruckten Kästchen von a, die in b unverändert sind, auch abgedunkelt */
function unveraendert(a, b) {
  const K = Math.round(a.w / 10); let n = 0, g = 0; if (a.w !== b.w) return 0;
  for (let y = Math.round(a.h * 0.1); y + K < a.h * 0.92; y += K) for (let x = 0; x + K <= a.w; x += K) { let sa = 0, sb = 0, aa = 0, bb = 0, ab = 0; const m = K * K; for (let j = y; j < y + K; j++) for (let i = x; i < x + K; i++) { const p = a.G[j * a.w + i], q = b.G[j * a.w + i]; sa += p; sb += q; aa += p * p; bb += q * q; ab += p * q; } const va = aa / m - (sa / m) ** 2, vb = bb / m - (sb / m) ** 2; if (va < 60) continue; n++; if (vb > 4 && (ab / m - (sa * sb) / m / m) / Math.sqrt(va * vb) > 0.9) g++; } return n ? g / n : 0;
}

/* ---------- Ganze Aufnahme durchgehen ---------- */
/* Szene: { von, bis, B: [{ a Aufnahme, o Versatz in Zeilen, b Bilddatei }] }. Ein Bild gehört zur Szene, wenn es dasselbe zeigt oder weitergescrollt ist */
async function szenen(V, sag, ok) {
  const S = [], schritt = Math.max(0.4, V.dauer / 1200); let akt = null, vor = null, waag = 0, zahl = 0;
  const sichere = async (b) => { if (!b.b && b.a.c) { b.b = await new Promise((z) => b.a.c.toBlob(z, 'image/jpeg', 0.93)); frei(b.a); } };
  const nimm = async (t) => { await V.springe(Math.max(0, Math.min(V.dauer - 0.02, t))); zahl++; return aufnahme(V.v, t); };
  const passt = (a, b) => { if (a.w !== b.w) return null; const x = versatz(a, b, a.h); return x.r > GLEICH ? x.s : null; };
  const dazu = async (sz, b, a, s) => { sz.bis = a.t; const o = b.o + s; if (!s) { if (sz.B.length === 1 ? !sz.noten || a.k > b.a.k * 1.02 : a.k > b.a.k * 1.02) { frei(b.a); b.a = a; b.b = null; } } else if (Math.abs(s) > a.h * 0.3) { const da = sz.B.find((x) => Math.abs(x.o - o) < a.h * 0.03); if (da) sz.K = da; else { const n = { a, o }; sz.B.push(n); await sichere(b); sz.K = n; } } if (vor && vor.a !== a && !sz.B.some((x) => x.a === vor.a)) frei(vor.a); vor = { a, o, sz }; };
  /* Beim Verlassen einer Szene das letzte Stück Gescrolltes behalten */
  const schliesse = async () => { if (!akt) return; if (vor?.sz === akt && vor.a.c && !akt.B.some((x) => Math.abs(x.o - vor.o) < 2)) akt.B.push({ a: vor.a, o: vor.o }); for (const b of akt.B) await sichere(b); };
  const ordne = async (a, tiefe) => {
    if (!akt) return neu(a); let s = passt(akt.K.a, a); if (s !== null) return dazu(akt, akt.K, a, s);
    if (vor?.sz === akt && vor.a !== akt.K.a && vor.a.c && passt(vor.a, a) !== null) { let k = akt.B.find((x) => Math.abs(x.o - vor.o) < a.h * 0.03); if (!k) { k = { a: vor.a, o: vor.o }; akt.B.push(k); await sichere(akt.K); } akt.K = k; s = passt(k.a, a); if (s !== null) return dazu(akt, k, a, s); }
    if (vor && vor.a.w === a.w) { const x = versatz(vor.a, a, a.w, 'q'); if (x.r > GLEICH && Math.abs(x.s) > a.w * 0.02) waag++; }
    if (tiefe < 3 && vor && a.t - vor.a.t > 0.09) { const m = await nimm((vor.a.t + a.t) / 2); await ordne(m, tiefe + 1); return ordne(a, tiefe + 1); }
    for (const z of [...S].reverse()) for (const b of z.B) { const q = passt(b.a, a); if (q !== null) { if (akt !== z) await schliesse(); akt = z; z.K = b; return dazu(z, b, a, q); } } return neu(a);
  };
  const neu = async (a) => { await schliesse(); const b = { a, o: 0 }; akt = { von: a.t, bis: a.t, B: [b], K: b, noten: notenzeilen(a.c).length }; S.push(akt); vor = { a, o: 0, sz: akt }; const p = await nimm(a.t + 0.15); const s = passt(a, p); if (s !== null) akt.bis = p.t; frei(p); };
  for (let t = 0.05; t < V.dauer; t += schritt) { if (!ok()) return null; sag(t / V.dauer); await ordne(await nimm(t), 0); if (waag >= 10 && waag > zahl * 0.2) break; }
  await schliesse(); for (const z of S) for (const b of z.B) await sichere(b); return { S: S.filter((z) => z.bis - z.von > 0.12), waag, zahl };
}

const bildVon = async (b) => { const i = await createImageBitmap(b), [c, x] = leinwand(i.width, i.height); x.drawImage(i, 0, 0); i.close(); return c; };
/* Leisten oben und unten, die beim Scrollen oder Blättern stehen bleiben, in Zeilen des Vergleichsbilds. P: [a, b, Versatz] */
function leisten(P) {
  if (!P.length) return [0, 0]; const h = P[0][0].h, papier = [...P[0][0].f].sort((a, b) => a - b)[(h * SP) >> 1];
  /* 1 steht fest, 0 leeres Papier, -1 hat sich geändert */
  const wie = (y) => { let r = 0, m = 0, ink = 0; for (const [a, b, s] of P) { let lo = papier, hi = papier; for (let i = 0; i < SP; i++) { const p = a.f[y * SP + i]; r += Math.abs(p - b.f[y * SP + i]); lo = Math.min(lo, p); hi = Math.max(hi, p); const z = y + s; m += s && z >= 0 && z < h ? Math.abs(a.f[z * SP + i] - b.f[y * SP + i]) : 9; } ink = Math.max(ink, hi - lo); } r /= P.length * SP; m /= P.length * SP; return r > 2.5 ? -1 : ink > 5 && r < m * 0.5 ? 1 : 0; };
  /* Eine Uhr darf umspringen, eine Überschrift der ersten Seite ist höher */
  const lauf = (z) => { let bis = 0; for (let i = 0, leer = 0, neu = 0; i < h * 0.2; i++) { const w = wie(z(i)); if (w > 0) { bis = i + 1; leer = neu = 0; } else if (w < 0) neu++; else leer++; if (leer > h * 0.09 || neu > h * 0.016) break; } return bis; };
  return [lauf((i) => i), lauf((i) => h - 1 - i)];
}
/* Wie leer ist jede Zeile? Ein Taktstrich reicht, damit sie nicht leer ist */
function leerheit(c) { const x = c.getContext('2d', { willReadFrequently: true }), w = c.width, h = c.height, G = grau(x, w, h), L = new Uint8Array(h); for (let y = 0; y < h; y++) { let lo = 255, hi = 0; for (let i = Math.round(w * 0.03); i < w * 0.97; i++) { const p = G[y * w + i]; if (p < lo) lo = p; if (p > hi) hi = p; } L[y] = hi - lo < 45 ? 1 : 0; } return L; }
/* Zeile zum Schneiden zwischen a und b: Mitte der höchsten leeren Lücke, möglichst nah an z */
function luecke(L, a, b, z) { let best = -1, gut = -1; for (let y = a; y < b;) { if (!L[y]) { y++; continue; } let e = y; while (e < b && L[e]) e++; const m = (y + e) >> 1, g = (e - y) * (1 - 0.5 * Math.abs(m - z) / Math.max(1, b - a)); if (g > gut) { gut = g; best = m; } y = e; } return best; }
/* Gescrolltes zu einem langen Blatt zusammensetzen und zwischen den Notenzeilen in Seiten schneiden */
async function blaetter(z, raus) {
  const B = [...z.B].sort((a, b) => a.o - b.o), P = B.slice(1).map((b, i) => [B[i].a, b.a, b.o - B[i].o]), [lo, lu] = B.length > 1 ? leisten(P) : z.rand || [0, 0], c0 = await bildVon(B[0].b), W = c0.width, H = c0.height, m = H / B[0].a.h, oben = Math.round(lo * m), unten = H - Math.round(lu * m);
  if (B.length < 2) { const Z = notenzeilen(c0), oben = Math.max(0, Math.round(Math.min(lo * m, (Z[0] ?? 0) - W * 0.12))), unten = Math.round(Math.max(H - lu * m, Math.min(H, (Z.at(-1) ?? H) + W * 0.12)));      // nie in die Noten schneiden
    const [c, x] = leinwand(W, unten - oben); x.drawImage(c0, 0, -oben); return raus(c); }
  /* Genauer Versatz am großen Bild, dann Naht in einer leeren Zeile. T: Streifen { c, a, b } */
  const zeilen = (c) => { const G = grau(c.getContext('2d', { willReadFrequently: true }), W, H), R = new Float32Array(H * 48); for (let y = 0; y < H; y++) for (let i = 0; i < W; i++) R[y * 48 + ((i * 48 / W) | 0)] += G[y * W + i]; return R; };
  let vor = c0, Rv = zeilen(c0), Lv = leerheit(c0), von = oben, rest = null; const lang = Math.round(Math.min(W * 1.45, 2500));
  const an = async (c, a, b) => { if (b <= a) return; const [n, x] = leinwand(W, (rest?.height || 0) + b - a); if (rest) x.drawImage(rest, 0, 0); x.drawImage(c, 0, a, W, b - a, 0, rest?.height || 0, W, b - a); if (rest) rest.width = 0; rest = n; while (rest.height > lang * 1.25) { const y = luecke(leerheit(rest), Math.round(lang * 0.55), Math.min(rest.height - 1, Math.round(lang * 1.2)), lang), s = y > 0 ? y : lang, [p, q] = leinwand(W, s), [r, t] = leinwand(W, rest.height - s); q.drawImage(rest, 0, 0); t.drawImage(rest, 0, -s); rest.width = 0; rest = r; await raus(p); } };
  for (let k = 1; k < B.length; k++) {
    const c = await bildVon(B[k].b), R = zeilen(c), grob = Math.round((B[k].o - B[k - 1].o) * m); let d = grob, gut = Infinity; for (let s = grob - Math.ceil(m * 2.5); s <= grob + Math.ceil(m * 2.5); s++) { let e = 0, n = 0; for (let y = Math.max(oben, oben - s) + 4; y < Math.min(unten, unten - s) - 4; y += 2) { for (let i = 0; i < 48; i++) e += Math.abs(Rv[(y + s) * 48 + i] - R[y * 48 + i]); n++; } if (n && e / n < gut) { gut = e / n; d = s; } }
    if (d <= 0) { c.width = 0; continue; } const a = Math.max(von, oben + d), b = unten, y = a < b ? luecke(Lv, a, b, (a + b) >> 1) : -1, naht = y > 0 ? y : Math.max(von, Math.min(b, (Math.max(a, oben) + b) >> 1)); await an(vor, von, naht); von = naht - d; vor.width = 0; vor = c; Rv = R; Lv = leerheit(c);
  }
  await an(vor, von, unten); vor.width = 0; if (rest) await raus(rest);
}
const klein = (c, lang, g) => { const f = Math.min(1, lang / Math.max(c.width, c.height)), [o, x] = leinwand(c.width * f, c.height * f); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, o.width, o.height); return o.toDataURL('image/jpeg', g); };

/* → [{ art: 'noten' | 'einst' | 'weg', datei, url Vorschau, gross Bild für die KI }] in der Reihenfolge der Aufnahme */
export async function ausVideo(f, sag, ok) {
  const V = await oeffne(f), aus = [];
  try {
    if (!(V.dauer > 0.3) || V.dauer > MAXMIN * 60) throw { msg: V.dauer > 1 ? `Das Video ist länger als ${MAXMIN} Minuten.` : 'Das Video ist zu kurz.', rat: 'Zeig jede Seite etwa eine Sekunde und kürze den Rest in der Fotos-App.' };
    const E = await szenen(V, (p) => sag(p * 0.85), ok); if (!E) return null; const N = E.S.filter((z) => z.noten), uber = new Set();
    /* Fenster über den Noten: große Teile dahinter sind unverändert, aber weniger Notenzeilen sind zu sehen */
    for (const a of N) for (const b of N) if (a !== b && !uber.has(a) && b.B.length === 1 && b.noten <= a.noten && (b.noten < a.noten || b.von > a.von)) if (a.B.some((x) => unveraendert(x.a, b.B[0].a) > 0.3)) uber.add(b);
    const echt = N.filter((z) => !uber.has(z)), quer = E.waag >= 6 && E.waag > E.zahl * 0.2;
    if (quer) throw { msg: 'In der Aufnahme laufen die Noten seitlich durch.', rat: 'Der Leser braucht ganze Seiten. Stell in der Notenapp auf Seitenansicht oder senkrechtes Scrollen um und nimm noch einmal auf. Geht das nicht, hilft der PDF-Export der App.' };
    if (!echt.length) throw { msg: 'In dem Video sind keine Notenzeilen zu erkennen.', rat: 'Zeig jede Seite etwa eine Sekunde ruhig und so groß, dass eine Notenzeile fast die ganze Breite füllt.' };
    const einzeln = echt.filter((z) => z.B.length === 1), rand = leisten(einzeln.slice(1).map((z, i) => [einzeln[i].B[0].a, z.B[0].a, 0]).filter(([a, b]) => a.w === b.w)); einzeln.forEach((z) => { z.rand = rand; }); let nr = 0, i = 0;
    const name = f.name.replace(/\.[a-z0-9]+$/i, ''), einst = async (b, art = 'einst') => { const c = await bildVon(b); aus.push({ art, url: klein(c, 460, 0.7), gross: klein(c, 1500, 0.82), datei: new File([b], `${name} Bild ${aus.length + 1}.jpg`, { type: 'image/jpeg', lastModified: f.lastModified || 1 }) }); c.width = 0; };
    for (const z of E.S.sort((a, b) => a.von - b.von)) {
      if (!ok()) return null; sag(0.85 + (0.15 * i++) / E.S.length);
      if (echt.includes(z)) { const erst = !nr; await blaetter(z, async (c) => { if (!notenzeilen(c).length) return; const b = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.93)); aus.push({ art: 'noten', url: klein(c, 460, 0.7), gross: klein(c, 1500, 0.82), datei: new File([b], `${name} Seite ${++nr}.jpg`, { type: 'image/jpeg', lastModified: f.lastModified || 1 }) }); c.width = 0; }); if (erst && nr) { const c = await bildVon(z.B[0].b); aus.find((x) => x.art === 'noten').leiste = klein(c, 1500, 0.82); c.width = 0; } }      // auch die Leiste der App nennt oft Tempo und Tonart
      else for (const b of z.B) await einst(b.b);
    }
    return aus;
  } finally { V.zu(); }
}

/* ---------- Einstellungen der App lesen ---------- */
const text = (x, n) => (x === null || x === undefined ? '' : String(x).replace(/\s+/g, ' ').trim().slice(0, n)), SCHLAG = { ganze: 4, halbe: 2, 'punktierte halbe': 3, viertel: 1, 'punktierte viertel': 1.5, achtel: 0.5 };
export async function einstellungen(bilder) {
  const G = []; for (let i = 0; i < bilder.length; i += 3) G.push(bilder.slice(i, i + 3)); const z = { liste: [] };
  for (const g of G) {
    const { json: j } = await kiJson(`Du siehst ${g.length} Bilder aus der Bildschirmaufnahme einer Notenapp, in der Reihenfolge der Aufnahme. Lies ab, was in der App für dieses Stück eingestellt ist. Zeigen zwei Bilder Verschiedenes, gilt das spätere. Nimm nur, was wirklich zu sehen ist, sonst null. Rate nicht. Uhrzeit, Akku, Benachrichtigungen, Namen von Personen außer dem Komponisten und Werbung gehören nicht dazu.
Felder: titel, komponist; bpm (eingestelltes Tempo als Zahl); schlag (Notenwert dazu: Viertel, Halbe, Achtel, punktierte Viertel); original_bpm (Tempo des Stücks, falls die App es extra nennt); prozent (Abspielgeschwindigkeit in Prozent, 0,75x ist 75); tonart (deutsch, zum Beispiel G-Dur oder e-Moll); taktart (zum Beispiel 3/4); transponiert (Halbtöne, mit Vorzeichen); hand ("links" oder "rechts", wenn nur diese Hand erklingt, sonst null); laut_links und laut_rechts (0 bis 100, falls je Hand einstellbar); weitere (alles andere Wichtige wie Instrument, Metronom, Vorzähler, Wiederholung von Takt bis Takt, Stimmung, Fingersätze, höchstens 10, kurz und deutsch).
Form: {"titel":null,"komponist":null,"bpm":null,"schlag":null,"original_bpm":null,"prozent":null,"tonart":null,"taktart":null,"transponiert":null,"hand":null,"laut_links":null,"laut_rechts":null,"weitere":[{"name":"","wert":""}]}`, { bilder: g, max: 900, form: (x) => x && typeof x === 'object' && !Array.isArray(x) });
    const zahl = (k, a, b) => { const n = j[k] === null || j[k] === '' ? NaN : +String(j[k]).replace(',', '.').replace(/[^\d.+-]/g, ''); if (n >= a && n <= b) z[k] = n; }; for (const [k, a, b] of [['bpm', 10, 400], ['original_bpm', 10, 400], ['prozent', 10, 300], ['transponiert', -24, 24], ['laut_links', 0, 100], ['laut_rechts', 0, 100]]) zahl(k, a, b);
    if (+j.bpm && j.schlag) z.schlag = SCHLAG[text(j.schlag, 30).toLowerCase()] || 1; for (const [k, n] of [['titel', 90], ['komponist', 60], ['tonart', 20], ['taktart', 8]]) if (text(j[k], n)) z[k] = text(j[k], n); if (['links', 'rechts'].includes(j.hand)) z.hand = j.hand;
    for (const x of Array.isArray(j.weitere) ? j.weitere.slice(0, 10) : []) { const n = text(x?.name, 40), w = text(x?.wert, 80); if (!n || !w) continue; const da = z.liste.find((q) => q[0].toLowerCase() === n.toLowerCase()); if (da) da[1] = w; else z.liste.push([n, w]); }
  }
  return z;
}
/* Gelesene Einstellungen auf ein Stück anwenden. Am Notentext ändert sich nichts, Abweichungen kommen als Hinweis dazu */
export function anwenden(o, z) {
  if (!z || !o.l) return o; const l = { ...o.l }, s = z.schlag || 1, L = [], hinweis = []; let faktor = z.prozent ? z.prozent / 100 : z.bpm && z.original_bpm ? z.bpm / z.original_bpm : 0;
  /* Zeigt die App Tempo und Prozent, ist das Tempo meist das des Stücks, außer die Noten nennen eins, das mit den Prozenten genau darauf kommt */
  const schon = o.l.ohneTempo ? 0 : o.l.tempo / s, t = z.original_bpm || (z.bpm && z.prozent && schon && Math.abs((schon * z.prozent) / 100 - z.bpm) < 2 ? schon : z.bpm || 0), v = Math.round(t * s); if (v >= 20 && v <= 300) { l.tempo = v; l.ohneTempo = false; L.push(['Tempo', `${v} Viertel pro Minute`]); }
  if (!(faktor >= 0.2 && faktor <= 1.5) || Math.abs(faktor - 1) < 0.02) faktor = 0; if (faktor) L.push(['Geschwindigkeit', `${Math.round(faktor * 100)} %`]); if (z.hand) L.push(['Es erklingt', `nur ${z.hand}`]);
  const a = z.laut_links, b = z.laut_rechts; if (a >= 0 && b >= 0 && Math.abs(a - b) >= 10) { l.spiel = { ...l.spiel, balance: +(((b - a) / 100) * 0.9).toFixed(2) }; L.push(['Lautstärke', `links ${a} %, rechts ${b} %`]); }
  const soll = TONARTEN.find((q) => q[1].toLowerCase() === (z.tonart || '').toLowerCase()), ist = TONARTEN.find((q) => q[0] === l.ton); if (z.tonart) { L.push(['Tonart', z.tonart]); if (soll && ist && soll[2] !== ist[2]) hinweis.push(`Die App zeigt ${soll[1]}, gelesen wurde ${ist[1]}.${z.transponiert ? ' Das kann am Transponieren liegen.' : ' Prüf die Vorzeichen.'}`); }
  if (z.taktart) { L.push(['Taktart', z.taktart]); if (/^\d+\/\d+$/.test(z.taktart) && z.taktart !== l.takt) hinweis.push(`Die App zeigt ${z.taktart}, gelesen wurde ${l.takt}.`); } if (z.transponiert) L.push(['Transponiert', `${z.transponiert > 0 ? '+' : ''}${z.transponiert} Halbtöne, die Noten bleiben wie im Bild`]);
  l.app = { ...(faktor ? { faktor: +faktor.toFixed(2) } : {}), ...(z.hand ? { hand: z.hand } : {}), liste: [...L, ...z.liste] }; return { ...o, titel: o.titel || z.titel || '', wer: o.wer || z.komponist || '', l, hinweis };
}
