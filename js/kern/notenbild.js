/* Liest Noten aus einem Bild: Linien suchen, Köpfe an ihrer Lage messen, Hälse, Fähnchen, Balken, Punkte, Vorzeichen und Pausen zuordnen.
   Läuft ganz auf dem Gerät. Eingabe: Graubild { w, h, g }, Ausgabe: Notenmodell des Komponisten und eine geschätzte Genauigkeit */

/* ---------- Bild vorbereiten ---------- */
function binaer({ w, h, g }) {                     // örtliche Schwelle, damit Schatten auf Fotos nicht stören
  const I = new Float64Array((w + 1) * (h + 1)), b = new Uint8Array(w * h), r = Math.max(12, Math.round(w / 40));
  for (let y = 0; y < h; y++) { let s = 0; for (let x = 0; x < w; x++) { s += g[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + s; } }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const a = Math.max(0, x - r), c = Math.min(w, x + r + 1), d = Math.max(0, y - r), e = Math.min(h, y + r + 1), m = (I[e * (w + 1) + c] - I[d * (w + 1) + c] - I[e * (w + 1) + a] + I[d * (w + 1) + a]) / ((c - a) * (e - d)), v = g[y * w + x]; b[y * w + x] = v < m * 0.82 && v < m - 14 || v < 70 && m < 110 ? 1 : 0; }
  return b;
}
function drehe({ w, h, g }, grad) {
  const c = Math.cos((grad * Math.PI) / 180), s = Math.sin((grad * Math.PI) / 180), o = new Uint8Array(w * h).fill(255), mx = w / 2, my = h / 2;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = (x - mx) * c - (y - my) * s + mx, v = (x - mx) * s + (y - my) * c + my, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= w - 1 || j >= h - 1) continue; const f = u - i, q = v - j, k = j * w + i; o[y * w + x] = g[k] * (1 - f) * (1 - q) + g[k + 1] * f * (1 - q) + g[k + w] * (1 - f) * q + g[k + w + 1] * f * q; }
  return { w, h, g: o };
}
/* Schräglage: Bei gerader Lage ist die Zeilensumme am stärksten gezackt */
function schraeg(b, w, h) {
  const P = []; for (let y = 0; y < h; y += 1) for (let x = (y * 7) % 5; x < w; x += 5) if (b[y * w + x]) P.push(x - w / 2, y); if (P.length < 400) return 0;
  const wert = (grad) => { const t = Math.tan((grad * Math.PI) / 180), Z = new Float64Array(h + 400); for (let i = 0; i < P.length; i += 2) { const y = Math.round(P[i + 1] - P[i] * t) + 200; if (y >= 0 && y < Z.length) Z[y]++; } let s = 0; for (let i = 1; i < Z.length; i++) s += (Z[i] - Z[i - 1]) ** 2; return s; };
  let best = 0, bw = -1; for (let a = -6; a <= 6; a += 0.5) { const v = wert(a); if (v > bw) { bw = v; best = a; } } for (let a = best - 0.5; a <= best + 0.5; a += 0.1) { const v = wert(a); if (v > bw) { bw = v; best = a; } } return best;
}
const haeufig = (H, a, b) => { let k = a; for (let i = a; i <= b; i++) if (H[i] > H[k]) k = i; return k; };

/* ---------- Notenlinien ---------- */
function masse(b, w, h) {
  const S = new Int32Array(h + 2), W = new Int32Array(h + 2), SW = new Int32Array(h + 2);
  for (let x = 0; x < w; x += 2) { let l = 1, a = b[x], vor = 0; for (let y = 1; y < h; y++) { const v = b[y * w + x]; if (v === a) l++; else { if (a) { S[l]++; vor = l; } else { W[l]++; if (vor) SW[Math.min(h, l + vor)]++; } a = v; l = 1; } } }
  const d = haeufig(S, 1, Math.min(30, h)), sp = haeufig(SW, Math.max(5, d * 2), Math.min(160, h)); return { d, sp };
}
function systeme(b, w, h, { d, sp }) {
  /* Abschnittsweise Zeilensummen, dann fünf gleich weit entfernte Spitzen */
  const Z = new Float64Array(h); for (let y = 0; y < h; y++) { let l = 0, s = 0; for (let x = 0; x < w; x++) { if (b[y * w + x] || (y && b[(y - 1) * w + x])) l++; else { if (l > sp * 2.2) s += l; l = 0; } } if (l > sp * 2.2) s += l; Z[y] = s; }
  const mx = Math.max(...Z), L = [], kamm = (y, s) => { let m = 1e9, su = 0; for (let k = 0; k < 5; k++) { let q = 0; for (let e = -1; e <= 1; e++) q = Math.max(q, Z[Math.round(y + k * s) + e] || 0); m = Math.min(m, q); su += q; } return m * 2 + su / 5; };
  const K = []; for (let y = 1; y < h - 4 * sp - 1; y++) { let v = 0, s = sp; for (const f of [sp - 1, sp - 0.5, sp, sp + 0.5, sp + 1]) { const q = kamm(y, f); if (q > v) { v = q; s = f; } } if (v > Math.max(w * 0.25, mx * 0.3) * 1.6) K.push([v, y, s]); }
  K.sort((a, b_) => b_[0] - a[0]); for (const [v, y, s] of K) if (!L.some((q) => Math.abs(q.y - y) < 5.5 * sp)) L.push({ y, s, v }); L.sort((a, b_) => a.y - b_.y);
  /* Linien über die Breite verfolgen, damit gewölbtes Papier nicht stört */
  return L.map((q) => {
    const n = Math.max(4, Math.round(sp * 3)), T = [], miss = (x, y, s) => { let c = 0; for (let k = 0; k < 5; k++) { const yy = Math.round(y + k * s); for (let i = x; i < Math.min(w, x + n); i += 2) if (b[yy * w + i] || b[(yy + 1) * w + i]) c++; } return c / (5 * (n / 2)); };
    const folge = (von, schritt) => { let y = q.y, leer = 0; for (let x = von; x >= 0 && x < w; x += schritt) { let bv = -1, by = y; for (let e = -Math.ceil(sp * 0.35); e <= sp * 0.35; e++) { const v = miss(x, y + e, q.s) - Math.abs(e) * 0.012; if (v > bv) { bv = v; by = y + e; } } if (bv < 0.45) { if (++leer > 3) break; } else { leer = 0; y = by; T.push([x + n / 2, y]); } } };
    let m = Math.floor(w / 2 / n) * n; if (miss(m, q.y, q.s) < 0.6) { let bv = 0; for (let x = 0; x < w - n; x += n) for (const e of [-2, -1, 0, 1, 2]) { const v = miss(x, q.y + e, q.s) - Math.abs(x - w / 2) / w * 0.1; if (v > bv + 0.02) { bv = v; m = x; } } } folge(m, n); folge(m - n, -n); T.sort((a, c) => a[0] - c[0]); if (T.length < 4) return null;
    const G = T.map((t, i) => [t[0], T.slice(Math.max(0, i - 1), i + 2).map((u) => u[1]).sort((a, c) => a - c)[Math.min(1, T.length - 1)] ?? t[1]]);
    return { x0: G[0][0] - n / 2, x1: G.at(-1)[0] + n / 2, s: q.s, y: (x) => { if (x <= G[0][0]) return G[0][1]; for (let i = 1; i < G.length; i++) if (x <= G[i][0]) { const [a, c] = G[i - 1], [e, f] = G[i]; return c + ((f - c) * (x - a)) / (e - a); } return G.at(-1)[1]; } };
  }).filter(Boolean);
}
function ohneLinien(b, w, h, L, d) {
  const o = b.slice(), gr = Math.max(d + 1, Math.round(d * 1.7));
  for (const s of L) for (let x = Math.max(0, Math.floor(s.x0)); x < Math.min(w, s.x1); x++) for (let k = 0; k < 5; k++) {
    const y = Math.round(s.y(x) + k * s.s); let t = -1; for (let e = 0; e <= Math.max(2, d); e++) { if (b[(y + e) * w + x]) { t = y + e; break; } if (b[(y - e) * w + x]) { t = y - e; break; } } if (t < 0) continue;
    let a = t, c = t; while (a > 0 && b[(a - 1) * w + x]) a--; while (c < h - 1 && b[(c + 1) * w + x]) c++; if (c - a + 1 <= gr) for (let i = a; i <= c; i++) o[i * w + x] = 0;
  }
  return o;
}
function teile(b, w, h) {                          // zusammenhängende Flecken
  const M = new Int32Array(w * h), L = [], st = new Int32Array(w * h);
  for (let i = 0; i < w * h; i++) if (b[i] && !M[i]) { let n = 0, a = 1e9, c = -1, e = 1e9, f = -1, z = 0, id = L.length + 1; st[z++] = i; M[i] = id; while (z) { const p = st[--z], x = p % w, y = (p - x) / w; n++; if (x < a) a = x; if (x > c) c = x; if (y < e) e = y; if (y > f) f = y; for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) { const X = x + u, Y = y + v; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const q = Y * w + X; if (b[q] && !M[q]) { M[q] = id; st[z++] = q; } } } L.push({ id, n, x0: a, x1: c, y0: e, y1: f, w: c - a + 1, h: f - e + 1 }); }
  return { M, L };
}

/* ---------- Zeichen ---------- */
const VIO = [3, 5], BAS = [5, 3];                  // oberste Linie: f'' im Violin-, a im Bassschlüssel (Stufe, Oktave)
function lies(bild) {
  const { w, h } = bild, b = binaer(bild), m = masse(b, w, h), L = systeme(b, w, h, m); if (!L.length) return null;
  const { d } = m, o = ohneLinien(b, w, h, L, d), sp0 = m.sp, P = (B, x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : B[Math.round(y) * w + Math.round(x)]);
  const { M, L: F } = teile(o, w, h), alle = [];
  L.forEach((S, si) => {
    const sp = S.s, r = { S, si, kopf: [], strich: [], rest: [] }; alle.push(r); const oben = (si ? (L[si - 1].y(w / 2) + 4 * sp0 + S.y(w / 2)) / 2 : 0), unten = si < L.length - 1 ? (S.y(w / 2) + 4 * sp + L[si + 1].y(w / 2)) / 2 : h, da = F.filter((f) => { const my = (f.y0 + f.y1) / 2; return my >= oben && my < unten && f.x1 > S.x0 - sp && f.x0 < S.x1 + sp; });
    /* Taktstriche: gehen genau von der obersten bis zur untersten Linie, ohne Kopf daneben */
    const spalte = (x, y0, y1) => { let c = 0; for (let y = Math.round(y0); y <= y1; y++) if (P(b, x, y) || P(b, x - 1, y) || P(b, x + 1, y)) c++; return c / (y1 - y0 + 1); };
    for (let x = Math.round(S.x0); x < S.x1 + sp * 0.3; x++) { const y = S.y(x); if (spalte(x, y, y + 4 * sp) < 0.97) continue; let e = x; while (e < w && spalte(e, y, y + 4 * sp) >= 0.97) e++; const mx = (x + e - 1) / 2; let seite = 0; for (let q = y + 0.25 * sp; q < y + 3.9 * sp; q += sp * 0.12) for (const u of [-1, 1]) for (const a of [0.35, 0.6]) seite += P(o, mx + u * ((e - x) / 2 + a * sp), q); const ueber = spalte(mx, y - 1.1 * sp, y - 0.4 * sp), drunter = spalte(mx, y + 4.4 * sp, y + 5.1 * sp); if (seite < 9 && !(ueber > 0.8 !== drunter > 0.8 && r.si >= 0 && (ueber > 0.8 ? !(si && L[si - 1]) : si === L.length - 1))) r.strich.push(mx); x = e; }
    r.strich = r.strich.filter((x, i, a) => !i || x - a[i - 1] > sp * 0.8);
    /* Schlüssel: erster großer Fleck links */
    const li = S.x0 + (r.strich[0] - S.x0 < sp ? r.strich[0] - S.x0 : 0) + sp * 0.3, tinte = (x, y0, y1) => { let c = 0; for (let y = Math.round(y0); y < y1; y++) c += P(o, x, y); return c; };
    let cx = 0; for (let x = Math.round(li); x < li + 4 * sp; x++) if (tinte(x, S.y(x) - 1.5 * sp, S.y(x) + 5.5 * sp) > sp * 0.6) { cx = x; break; } let auf = 0, ab_ = 0; for (let x = cx; x < cx + 2.8 * sp; x++) { auf += tinte(x, S.y(x) - 1.7 * sp, S.y(x) - 0.45 * sp); ab_ += tinte(x, S.y(x) + 4.5 * sp, S.y(x) + 6 * sp); }
    r.schl = !!cx && cx < li + 3 * sp; r.bass = r.schl && !(auf > sp * sp * 0.12 && ab_ > sp * sp * 0.2); const ab = r.schl ? cx + sp * 2.75 : li + sp * 0.3; r.ab = ab;
    /* Köpfe: an jeder möglichen Tonhöhe eine schräge Ellipse anlegen */
    const EL = [], RI = [], IN = []; for (let y = -0.62; y <= 0.62; y += 1.6 / sp) for (let x = -0.95; x <= 0.95; x += 1.6 / sp) { const c = Math.cos(-0.35), s = Math.sin(-0.35), u = x * c + y * s, v = -x * s + y * c, q = (u / 0.62) ** 2 + (v / 0.41) ** 2, q2 = (u / 0.42) ** 2 + (v / 0.17) ** 2; if (q <= 0.86) EL.push([x * sp, y * sp]); else if (q > 1.75 && q < 2.6) RI.push([x * sp, y * sp]); if (q2 <= 1) IN.push([x * sp, y * sp]); }
    const INH = []; for (let y = -0.27; y <= 0.27; y += 1 / sp) for (let x = -0.36; x <= 0.36; x += 1.6 / sp) if (Math.abs(y) * sp > d * 0.5 + 1 && (x / 0.36) ** 2 + (y / 0.3) ** 2 <= 1) INH.push([x * sp - y * sp * 0.4, y * sp]);          // Hohlraum über und unter einer Hilfslinie
    const K = [], anteil = (B, l, x, y) => { let c = 0; for (const [u, v] of l) c += P(B, x + u, y + v); return c / l.length; };
    for (let x = Math.round(ab); x < Math.min(w, S.x1 + sp * 0.2); x += Math.max(1, Math.round(sp / 14))) for (let p = -7; p <= 15; p++) {
      const y0 = S.y(x) + (p * sp) / 2; if (y0 < oben - sp || y0 > unten + sp) continue;
      for (const e of [-0.14, 0, 0.14]) { const y = y0 + e * sp, v = anteil(b, EL, x, y); if (v > 0.86) { const ra = anteil(o, RI, x, y); if (ra < 0.62) K.push({ x, y, p, v: v - ra * 0.35 - Math.abs(e) * 0.15, voll: true }); } else if (v > 0.3) { const hilf = p % 2 === 0 && (p < 0 || p > 8), inn = anteil(o, hilf ? INH : IN, x, y); if (inn < 0.3) { let c = 0; const N = 22; for (let k = 0; k < N; k++) { const a = (k / N) * 2 * Math.PI, u = Math.cos(a), t = Math.sin(a); let tr = 0; for (let q = 0.72; q <= 1.22; q += 0.1) { const X = u * 0.62 * q, Y = t * 0.42 * q, cs = Math.cos(-0.35), sn = Math.sin(-0.35); if (P(o, x + (X * cs - Y * sn) * sp, y + (X * sn + Y * cs) * sp)) { tr = 1; break; } } c += tr; } const ra = anteil(o, RI, x, y); if (c / N > 0.8 && ra < 0.5) K.push({ x, y, p, v: 0.55 + (c / N) * 0.3 - inn * 0.4 - ra * 0.35 - Math.abs(e) * 0.15, voll: false }); } } }
    }
    K.sort((a, c) => c.v - a.v); const kf = []; for (const k of K) if (!kf.some((q) => Math.abs(q.x - k.x) < sp * 0.95 && Math.abs(q.y - k.y) < sp * 0.72)) kf.push(k);
    /* Hals: lange senkrechte Linie am linken oder rechten Rand des Kopfes */
    const lauf = (x, y, ri) => { let n = 0, l = 0, q = y; while (l <= Math.max(2, sp * 0.18)) { q += ri; if (q < 0 || q >= h) break; if (P(b, x, q) || P(b, x - 1, q) || P(b, x + 1, q)) { n = Math.abs(q - y); l = 0; } else l++; } return n; };
    for (const k of kf) { let best = null; for (const [ri, u] of [[-1, 1], [1, -1], [-1, -1], [1, 1]]) for (let a = 0.38; a <= 0.86; a += 0.08) { const x = k.x + u * a * sp, n = lauf(x, k.y - ri * 0, ri), wert = n - ((ri === -1) === (u === 1) ? 0 : sp * 0.9); if (n > sp * 1.9 && (!best || wert > best.wert + 1)) best = { ri, x, n, wert, u }; } k.hals = best; }
    /* Balken sehen stellenweise wie volle Köpfe aus: dort geht das Schwarz seitlich gleichmäßig dick weiter */
    const dick = (x, y) => { for (let e = 0; e <= sp * 0.75; e++) for (const u of [e, -e]) if (P(o, x, y + u)) { let a = y + u, c = a; while (P(o, x, a - 1) && c - a < sp * 1.2) a--; while (P(o, x, c + 1) && c - a < sp * 1.2) c++; const l = (c - a + 1) / sp; if (l > 0.28 && l < 1.05) return 1; } return 0; }, seite_ = (k, u, bis) => { let c = 0, n = 0; for (let q = 1.0; q <= bis; q += 0.15) { n++; c += dick(k.x + u * q * sp, k.y); } return c / n; };
    for (const k of kf) if (k.voll && ((seite_(k, 1, 1.6) > 0.95 && seite_(k, -1, 1.6) > 0.95) || seite_(k, 1, 3) > 0.95 || seite_(k, -1, 3) > 0.95)) k.balken = true;
    r.kopf = kf.filter((k) => { if (k.balken) return false; const fl = F[M[Math.round(k.y) * w + Math.round(k.x)] - 1]; if (k.voll && fl && fl.w < sp * 1.25 && fl.h < sp * 3.25 && fl.h > sp * 1.8) return false; if (!k.voll) { let q = null; for (let a = 0; a < 16 && !q; a++) { const i = M[Math.round(k.y + Math.sin(a / 2.55) * sp * 0.45) * w + Math.round(k.x + Math.cos(a / 2.55) * sp * 0.6)]; if (i && F[i - 1].n > sp * sp * 0.5) q = F[i - 1]; } if (q && (q.h < sp * 2.6 || (q.h < sp * 3.3 && q.w < sp * 1.3))) return false; if (q && kf.some((g) => g.voll && !g.balken && g.hals && Math.abs(g.x - k.x) < sp && F[M[Math.round(g.y) * w + Math.round(g.x)] - 1] === q)) return false; } if (!k.voll && k.hals && kf.some((q) => q !== k && q.voll && !q.balken && q.hals && Math.abs(q.hals.x - k.hals.x) < sp * 0.35 && Math.abs(q.y - k.y) < 5 * sp)) return false; if (k.voll && !k.hals) return false; if (!k.voll && !k.hals) return false; if (k.p < -1 || k.p > 9) { const z = k.p < 0 ? Math.ceil(k.p / 2) * 2 : Math.floor(k.p / 2) * 2; let c = 0; for (const u of [-0.85, 0.85]) for (let e = -2; e <= 2; e++) if (P(b, k.x + u * sp * 0.92, S.y(k.x) + (z * sp) / 2 + e)) { c++; break; } if (!c && k.v < 0.8) return false; } return true; });
    /* Ganze Noten: breiter Ring ohne Hals */
    const ganz = []; for (let x = Math.round(ab + sp * 0.6); x < Math.min(w, S.x1 - sp * 0.5); x += Math.max(1, Math.round(sp / 12))) for (let p = -7; p <= 15; p++) { const y = S.y(x) + (p * sp) / 2; if (y < oben - sp || y > unten + sp) continue; if (p % 2 === 0 && (p < 0 || p > 8) ? P(o, x, y - 0.2 * sp) || P(o, x, y + 0.2 * sp) : P(o, x, y) || P(o, x + 1, y - 1)) continue; const re = [0.5, 0.6, 0.7].filter((q) => P(b, x + q * sp, y)).length, l = [0.5, 0.6, 0.7].filter((q) => P(b, x - q * sp, y)).length; if (re < 2 || l < 2) continue; if (P(o, x + 1.25 * sp, y - 0.12 * sp) || P(o, x - 1.25 * sp, y - 0.12 * sp) || P(o, x + 1.15 * sp, y + 0.3 * sp) || P(o, x - 1.15 * sp, y - 0.3 * sp)) continue; let c = 0; const N = 24; for (let k = 0; k < N; k++) { const a = (k / N) * 2 * Math.PI; for (let q = 0.8; q <= 1.25; q += 0.1) if (P(b, x + Math.cos(a) * 0.78 * q * sp, y + Math.sin(a) * 0.43 * q * sp)) { c++; break; } } let aus = 0; for (let k = 0; k < N; k++) { const a = (k / N) * 2 * Math.PI; aus += P(o, x + Math.cos(a) * 1.25 * sp, y + Math.sin(a) * 0.82 * sp); } const fi = M[Math.round(y) * w + Math.round(x + 0.6 * sp)] || M[Math.round(y) * w + Math.round(x - 0.6 * sp)], fl = fi && F[fi - 1]; if (fl && (fl.h > sp * 2.8 || (fl.h > sp * 1.5 && fl.w < sp * 1.72))) continue; if (c / N > 0.9 && aus / N < 0.18) ganz.push({ x, y, p, v: 0.6 + (c / N) * 0.35 - (aus / N) * 0.5 - Math.abs(re - l) * 0.02, voll: false, hals: null }); }
    ganz.sort((a, c) => c.v - a.v); for (const k of ganz) if (!r.kopf.some((q) => Math.abs(q.x - k.x) < sp * 1.2 && Math.abs(q.y - k.y) < sp * 0.8)) r.kopf.push(k);
    /* Taktziffern (Bäuche von 6, 8, 9) und Kreuze sehen wie hohle Köpfe aus */
    { const e = Math.min(...r.kopf.map((k) => k.x)), st = r.kopf.filter((k) => k.x < e + sp * 0.7); if (e < ab + sp * 9 && st.length > 1 && st.every((k) => !k.voll)) { const f = st.map((k) => { for (let a = 0; a < 16; a++) { const i = M[Math.round(k.y + Math.sin(a / 2.55) * sp * 0.45) * w + Math.round(k.x + Math.cos(a / 2.55) * sp * 0.6)]; if (i && F[i - 1].n > sp * sp * 0.4) return F[i - 1]; } return null; }); if (f.every((q) => q && q.w < sp * 2.3 && q.y0 > S.y(e) - sp * 0.35 && q.y1 < S.y(e) + 4.35 * sp)) r.kopf = r.kopf.filter((k) => !st.includes(k)); } }
    r.kopf = r.kopf.filter((k) => k.voll || !r.kopf.some((q) => q !== k && !q.voll && q.x - k.x > sp * 0.75 && q.x - k.x < sp * 1.8 && Math.abs(q.p - k.p) === 2));
    /* Balken und Fähnchen am Halsende zählen */
    for (const k of r.kopf) {
      k.bal = 0; if (!k.hals) { k.d = 16; continue; } if (!k.voll) { k.d = 8; continue; }
      const { ri, x, n } = k.hals, ende = k.y + ri * n, zaehl = (u) => { const C = []; for (const a of [0.34, 0.5, 0.66]) { const X = x + u * a * sp; let c = 0, l = 0, y = ende - ri * -sp * 0.35; const bis = k.y + ri * sp * 1.35; for (let q = ende + ri * sp * 0.45; ri * (q - bis) > 0; q -= ri) { if (P(o, X, q)) l++; else { if (l > sp * 0.3 && l < sp * 1.02) c++; else if (l >= sp * 1.02) c += Math.min(3, Math.round((l / sp + 0.25) / 0.75)); l = 0; } } if (l > sp * 0.3 && l < sp) c++; C.push(c); } return C.sort((a, c) => a - c)[1]; };
      k.links = zaehl(-1); k.rechts = zaehl(1); k.bal = Math.min(3, Math.max(k.links, k.rechts));
      k.d = [4, 2, 1, 0.5][k.bal];
    }
    /* Punkte */
    const klein = da.filter((f) => f.w >= sp * 0.18 && f.h >= sp * 0.18 && f.w <= sp * 0.62 && f.h <= sp * 0.62 && f.n > f.w * f.h * 0.55);
    for (const k of r.kopf) { const f = klein.find((q) => { const mx = (q.x0 + q.x1) / 2 - k.x, my = (q.y0 + q.y1) / 2 - k.y; return mx > sp * 0.75 && mx < sp * 2.1 && my > -sp * 0.75 && my < sp * 0.35; }); if (f) { k.punkt = true; f.weg = 1; } }
    /* Übrige Flecken: Vorzeichen und Pausen. Wer einen Kopf enthält, gehört zur Note */
    const beiKopf = new Set(); for (const k of r.kopf) for (let u = -0.4; u <= 0.4; u += 0.1) for (let v = -0.3; v <= 0.3; v += 0.1) { const i = M[Math.round(k.y + v * sp) * w + Math.round(k.x + u * sp)]; if (i) beiKopf.add(i); }
    const voll = (f, a, c, e, g) => { let n = 0, z = 0; for (let y = f.y0 + f.h * e; y < f.y0 + f.h * g; y++) for (let x = f.x0 + f.w * a; x < f.x0 + f.w * c; x++) { z++; if (M[Math.floor(y) * w + Math.floor(x)] === f.id) n++; } return z ? n / z : 0; };
    const hoch = (f, a, c) => { let mx = 0; for (let x = Math.floor(f.x0 + f.w * a); x <= Math.min(f.x1, f.x0 + f.w * c); x++) { let l = 0, lk = 0; for (let y = f.y0; y <= f.y1; y++) { if (M[y * w + x] === f.id) { l += 1 + lk; lk = 0; mx = Math.max(mx, l); } else if (++lk > d * 2.2) { l = 0; lk = 0; } } } return mx / sp; };
    r.acc = []; r.pau = [];
    for (const f of da) {
      if (beiKopf.has(f.id) || f.weg || f.x0 < ab - sp * 0.3) continue; const W = f.w / sp, H = f.h / sp, mx = (f.x0 + f.x1) / 2, my = (f.y0 + f.y1) / 2, p = ((my - S.y(mx)) / sp) * 2, A = f.n / (f.w * f.h);
      if (W > 0.45 && W < 1.45 && H > 1.9 && H < 3.6) {
        const l = hoch(f, 0, 0.5), re = hoch(f, 0.5, 1), lo = voll(f, 0, 0.35, 0, 0.3), ru = voll(f, 0.65, 1, 0.7, 1), ro = voll(f, 0.6, 1, 0, 0.35), lu = voll(f, 0, 0.35, 0.72, 1);
        let art = ''; if (l > 1.7 && re > 1.7) art = voll(f, 0.5, 1, 0, 0.18) < 0.14 && voll(f, 0, 0.5, 0.82, 1) < 0.14 ? 0 : 1; else if (l > 1.6 && ro < 0.16 && H < 3.1) art = -1;
        const nah = art !== '' && (r.kopf.some((k) => k.x - mx > sp * 0.6 && k.x - mx < sp * 2.6 && Math.abs(k.p - (art === -1 ? ((f.y1 - 0.5 * sp - S.y(mx)) / sp) * 2 : p)) < 1.7) || (mx < ab + sp * 8.5 && !r.kopf.some((k) => k.x < mx)));
        if (nah) { r.acc.push({ x: mx, x1: f.x1, a: art, p: Math.round(art === -1 ? ((f.y1 - 0.5 * sp - S.y(mx)) / sp) * 2 : p) }); continue; }
      }
      if (p > -1 && p < 9 && f.x0 > ab) {
        if (H > 2.3 && H < 3.5 && W > 0.6 && W < 1.4 && A > 0.25 && Math.abs(p - 4) < 1.6) r.pau.push({ x: mx, d: hoch(f, 0, 1) < 1.35 && voll(f, 0, 0.45, 0, 0.25) > 0.38 && A < 0.42 ? 1 : 4, f });
        else if (H > 1.3 && H < 2.3 && W > 0.55 && W < 1.5 && Math.abs(p - 4) < 1.7 && A > 0.18) r.pau.push({ x: mx, d: 2, f });
        else if (H > 0.28 && H < 0.78 && W > 0.8 && W < 1.9 && A > 0.75 && p > 1.4 && p < 4.6) r.pau.push({ x: mx, d: p < 2.95 ? 16 : 8, f, ganz: p < 2.95 });
      }
    }
    /* Taktangabe vor der ersten Note (zwei Ziffern übereinander oder C) und dicker Schlussstrich: daran erkennt man Anfang und Ende eines Stücks */
    { const e0 = Math.min(ab + sp * 12, ...r.kopf.map((k) => k.x - sp * 0.5)), Z = da.filter((f) => f.x0 > ab - sp * 0.3 && f.x1 < e0).map((f) => ({ x: (f.x0 + f.x1) / 2, w: f.w / sp, h: f.h / sp, p: (((f.y0 + f.y1) / 2 - S.y(f.x0)) / sp) * 2 })); r.ts = Z.some((a) => (a.h > 3.3 && a.h < 4.5 && a.w > 0.8 && a.w < 2.6 && Math.abs(a.p - 4) < 0.8) || (a.h > 1.6 && a.h < 2.6 && a.w > 1.3 && a.w < 2.4 && Math.abs(a.p - 4) < 0.7) || (a.h > 1.2 && a.h < 2.4 && a.w > 0.5 && a.w < 2.4 && Math.abs(a.p - 2) < 0.9 && Z.some((c) => c.h > 1.2 && c.h < 2.4 && c.w > 0.5 && Math.abs(c.p - 6) < 0.9 && Math.abs(c.x - a.x) < sp * 0.7)));
      let dk = 0, l = 0; for (let x = Math.round(S.x1 - sp * 2.5); x < Math.min(w, S.x1 + sp); x++) { const y = S.y(Math.min(x, S.x1)); let c = 0; for (let q = Math.round(y); q <= y + 4 * sp; q++) c += P(b, x, q); if (c > sp * 3.7) dk = Math.max(dk, ++l); else l = 0; } r.fin = dk > sp * 0.32; }
    for (const q of r.pau) { const f = klein.find((k) => { const mx = (k.x0 + k.x1) / 2 - q.f.x1, my = (((k.y0 + k.y1) / 2 - S.y(q.x)) / sp) * 2; return !k.weg && mx > sp * 0.1 && mx < sp * 1.1 && my > 2 && my < 4.4; }); if (f && q.d < 16) q.punkt = true; }
  });
  return { alle, w, h, sp: sp0, L, b, P, F };
}

/* ---------- Zusammensetzen ---------- */
const KREUZ = [0, 3, -1, 2, 5, 1, 4], BE = [4, 1, 5, 2, 6, 3, 7], TON = { 0: 'C', 1: 'G', 2: 'D', 3: 'A', 4: 'E', 5: 'B', 6: 'F#', '-1': 'F', '-2': 'Bb', '-3': 'Eb', '-4': 'Ab', '-5': 'Db' };
const VZ = (n) => { const o = {}; if (n > 0) [3, 0, 4, 1, 5, 2, 6].slice(0, n).forEach((s) => { o[s] = 1; }); else [6, 2, 5, 1, 4, 0, 3].slice(0, -n).forEach((s) => { o[s] = -1; }); return o; };
function skaliere({ w, h, g }, f) {
  const W = Math.round(w * f), H = Math.round(h * f), o = new Uint8Array(W * H); for (let y = 0; y < H; y++) { const v = Math.min(h - 1.001, y / f), j = Math.floor(v), q = v - j; for (let x = 0; x < W; x++) { const u = Math.min(w - 1.001, x / f), i = Math.floor(u), e = u - i, k = j * w + i; o[y * W + x] = g[k] * (1 - e) * (1 - q) + g[k + 1] * e * (1 - q) + g[k + w] * (1 - e) * q + g[k + w + 1] * e * q; } } return { w: W, h: H, g: o };
}
/* Erster Schritt: eine Seite lesen. G sind die Systeme (eine Zeile oder zwei verbundene Klavierzeilen), info ihre Lage und Merkmale */
export function lesen(bild) {
  const b0 = binaer(bild), g0 = schraeg(b0, bild.w, bild.h); let gerade = Math.abs(g0) > 0.15 ? drehe(bild, g0) : bild; const m0 = masse(Math.abs(g0) > 0.15 ? binaer(gerade) : b0, bild.w, bild.h), fk = 18 / m0.sp; if (m0.sp > 4 && (fk > 1.15 || fk < 0.75) && gerade.w * gerade.h * fk * fk < 2.4e7) gerade = skaliere(gerade, fk);
  const D = lies(gerade); if (!D) return null;
  const { alle, sp, w, h, P, b, F } = D;
  /* Klaviersystem: zwei Zeilen, die links durch einen Strich verbunden sind. Der Strich darf leicht schräg laufen */
  const verb = (a, c) => { for (let x0 = Math.max(1, Math.round(a.S.x0 - sp * 2)); x0 < a.S.x0 + sp * 3.4; x0++) { const y0 = a.S.y(x0) + 4 * a.S.s, y1 = c.S.y(x0); let n = 0, x = x0; for (let y = y0; y < y1; y++) { const u = [0, 1, -1, 2, -2].find((q) => P(b, x + q, y)); if (u !== undefined) { n++; if (Math.abs(x + u - x0) <= sp * 0.6) x += Math.sign(u); } } if (n / (y1 - y0) > 0.6) return true; } return false; };
  const G = []; for (let i = 0; i < alle.length; i++) { alle[i].sp = sp; if (i + 1 < alle.length && verb(alle[i], alle[i + 1])) { alle[i + 1].sp = sp; G.push([alle[i], alle[i + 1]]); i++; } else G.push([alle[i]]); }
  /* Taktstriche gehen durch beide Klavierzeilen. So fallen Notenhälse weg, und beide Hände haben gleich viele Takte */
  for (const g of G) if (g.length === 2) {
    const [a, c] = g, voll = (x) => { const y0 = a.S.y(x) + 4.2 * sp, y1 = c.S.y(x) - 0.2 * sp; let n = 0; for (let y = y0; y < y1; y++) if ([0, 1, -1, 2, -2].some((u) => P(b, x + u, y))) n++; return n / Math.max(1, y1 - y0) > 0.8; }, K = [...a.strich, ...c.strich].sort((p, q) => p - q), N = [];
    for (const x of K) if (!N.length || x - N.at(-1) > sp * 0.8) { if (voll(x) || (a.strich.some((q) => Math.abs(q - x) < sp * 0.7) && c.strich.some((q) => Math.abs(q - x) < sp * 0.7))) N.push(x); } if (N.length) { a.strich = N; c.strich = N.slice(); }
  }
  const info = G.map((g, i) => {
    const o = g[0].S, u = g.at(-1).S, m = (o.x0 + o.x1) / 2, y0 = o.y(m), y1 = u.y(m) + 4 * u.s, vor = i ? G[i - 1].at(-1).S : null, va = vor ? vor.y(m) + 4 * vor.s : 0;
    const T = F.filter((f) => f.y0 > va + sp * 2 && f.y1 < y0 - sp * 1.2 && f.h > sp * 0.7 && f.h < sp * 5 && f.w < sp * 6 && f.w > sp * 0.15);      // Buchstaben zwischen den Systemen
    return { y0: y0 / h, y1: y1 / h, x0: o.x0 / w, luft: (y0 - va) / sp, text: T.length, hoch: T.length ? T.map((f) => f.h / sp).sort((p, q) => q - p)[Math.min(3, T.length - 1)] : 0, ts: g.some((r) => r.ts), fin: g.every((r) => r.fin), noten: g.reduce((n, r) => n + r.kopf.length, 0), zeilen: g.length };
  });
  return { G, info, g0, sp };
}
export function notenAusBild(bild) { const D = lesen(bild); return D && zusammen(D.G, D); }
/* Zweiter Schritt: Systeme, auch von mehreren Seiten, zu einem Stück mit einer Tonart und einer Taktart zusammensetzen */
export function zusammen(G, { g0 = 0 } = {}) {
  const alle = G.flat(); if (!alle.length) return null;
  for (const r of alle) {
    const sp = r.sp;
    /* Tonart: Vorzeichen zwischen Schlüssel und erster Note, gleiche Art, in der üblichen Reihenfolge */
    const e = Math.min(...r.kopf.map((k) => k.x), ...r.pau.map((k) => k.x), r.strich.find((x) => x > r.ab) || 1e9), v = r.acc.filter((a) => a.x < e - sp * 0.6).sort((a, c) => a.x - c.x); let n = 0; const O = v[0]?.a === 1 ? KREUZ : BE;
    for (const a of v) { if (a.a !== v[0].a || !a.a || a.x - (n ? v[n - 1].x : r.ab) > sp * (n ? 1.9 : 3)) break; if (Math.abs(a.p - (O[n] + (r.bass ? 2 : 0))) > 1.6) break; n++; } r.n = n * (v[0]?.a || 0); r.sig = new Set(v.slice(0, n)); r.erste = e;
  }
  const T = new Map(); alle.forEach((r) => T.set(r.n, (T.get(r.n) || 0) + 1)); const tn = [...T].sort((a, c) => c[1] - a[1] || Math.abs(c[0]) - Math.abs(a[0]))[0]?.[0] || 0, V = VZ(tn);
  const paar = G.filter((g) => g.length === 2).length >= G.length / 2 && G.some((g) => g.length === 2), st = paar ? [[], []] : [[]];
  /* Takte einzeln lesen */
  const lesTakt = (r, a, c) => {
    const sp = r.sp;
    const K = r.kopf.filter((k) => k.x > a && k.x < c).sort((p, q) => p.x - q.x), Z = []; for (const k of K) { const z = Z.at(-1); if (z && k.x - z.x < sp * 0.75) z.k.push(k); else if (z && k.x - z.x < sp * 1.45 && k.hals && z.k.some((q) => q.hals && Math.abs(q.hals.x - k.hals.x) < sp * 0.35)) z.k.push(k); else Z.push({ x: k.x, k: [k] }); }
    for (const p of r.pau) if (p.x > a && p.x < c && !Z.some((z) => z.k && Math.abs(z.x - p.x) < sp * 0.9)) Z.push({ x: p.x, pause: p }); Z.sort((p, q) => p.x - q.x);
    const akz = {}; return Z.map((z) => {
      if (z.pause) return { d: z.pause.d * (z.pause.punkt ? 1.5 : 1), ganz: z.pause.ganz, sicher: 0.8 };
      const d0 = Math.max(...z.k.map((k) => k.d)), pk = z.k.some((k) => k.punkt), [s0, o0] = r.bass ? BAS : VIO, n = z.k.map((k) => { const i = o0 * 7 + s0 - k.p, s = ((i % 7) + 7) % 7, o = Math.floor(i / 7), v = r.acc.find((q) => !r.sig.has(q) && k.x - q.x > sp * 0.6 && k.x - q.x < sp * 2.6 && Math.abs(q.p - k.p) <= 1); if (v) akz[i] = v.a; return { s, o, a: akz[i] ?? V[s] ?? 0 }; });
      return { d: d0 * (pk ? 1.5 : 1), n: n.filter((t, i) => n.findIndex((q) => q.s === t.s && q.o === t.o) === i), sicher: Math.min(...z.k.map((k) => Math.min(1, k.v))) };
    });
  };
  const roh = st.map(() => []); for (const g of G) g.forEach((r, i) => { const R = roh[paar ? i : 0]; if (!R) return; const sp = r.sp, er = Math.min(...g.map((q) => q.erste)), s = [er > 1e8 ? r.ab : er - sp * 1.2, ...r.strich.filter((x) => x > er), r.S.x1 + sp]; const t = []; for (let k = 1; k < s.length; k++) if (s[k] - s[k - 1] > sp * 1.5) { const q = lesTakt(r, s[k - 1], s[k]); if (q.length || k < s.length - 1) t.push(q); } g.takte = Math.max(g.takte || 0, t.length); g.teil = [...(g.teil || []), [R, t]]; }); 
  /* Hat eine Hand in einem System weniger Takte, wird mit leeren aufgefüllt. Fehlt sie ganz, auch */
  for (const g of G) { (g.teil || []).forEach(([R, t]) => { while (t.length < g.takte) t.push([]); R.push(...t); }); if (paar && g.length < 2) for (let i = 0; i < g.takte; i++) roh[1].push([]); delete g.teil; delete g.takte; }
  /* Taktart: die häufigste Summe gewinnt */
  const su = (t) => t.reduce((x, e) => x + (e.ganz ? 0 : e.d), 0), H = {}; roh.flat().forEach((t) => { if (!t.some((e) => e.ganz)) { const s = su(t); if (s >= 6 && s <= 24) H[s] = (H[s] || 0) + 1; } }); const TL = +(Object.entries(H).filter(([s]) => [6, 8, 12, 16, 18, 20, 24].includes(+s)).sort((a, c) => c[1] - a[1])[0]?.[0] || 16);
  const achtel = alle.flatMap((r) => r.kopf.filter((k) => k.bal)).length, takt = { 6: '3/8', 8: '2/4', 12: achtel && dreier(roh.flat()) ? '6/8' : '3/4', 16: '4/4', 18: '9/8', 20: '5/4', 24: '12/8' }[TL];
  let gut = 0, n = 0, sich = 0, z = 0; const auf = roh[0]?.[0] && su(roh[0][0]) < TL;
  const stimmen = roh.map((R, i) => { const N = []; R.forEach((t, k) => { t.forEach((e) => { if (e.ganz) e.d = TL; sich += e.sicher; z++; }); const s = t.reduce((x, e) => x + e.d, 0); if (t.length) n++; if (t.length && (Math.abs(s - TL) < 1e-6 || (k === R.length - 1 && auf && s < TL))) gut++; const o = t.map(({ d, n: q }) => (q ? { d, n: q } : { d })); if (k === 0 && auf && s < TL) { o.unshift(...stuecke(TL - s)); gut++; } else if (s < TL) o.push(...stuecke(TL - s)); else if (s > TL) { let u = s - TL; while (u > 1e-6 && o.length) { const l = o.at(-1); if (l.d > u) { l.d -= u; u = 0; } else { u -= l.d; o.pop(); } } } N.push(...o); }); return { name: i ? 'Linke Hand' : 'Rechte Hand', instr: 0, schl: (paar ? G.map((g) => g[i]) : alle).filter(Boolean).filter((r) => r.bass).length > (paar ? G.length : alle.length) / 2 ? 'bass' : 'treble', noten: N }; }).filter((s) => s.noten.some((e) => e.n));
  const noten = stimmen.reduce((x, s) => x + s.noten.filter((e) => e.n).length, 0); if (!noten) return null;
  const takte = n ? Math.min(1, gut / n) : 0, klar = z ? sich / z : 0;
  return { ton: TON[tn] || 'C', takt, tempo: 90, akk: {}, stimmen, mess: { takte, klar, noten, anz: n, zeilen: alle.length, dreh: g0 } };
}
const stuecke = (d) => { const o = []; for (const e of [16, 12, 8, 6, 4, 3, 2, 1, 0.5]) while (d >= e - 1e-9) { o.push({ d: e }); d -= e; } return o; };
/* 6/8 statt 3/4: Achtel in Dreiergruppen, punktierte Viertel */
const dreier = (T) => { let a = 0, c = 0; for (const t of T) { let p = 0; for (const e of t) { if (e.d === 6 || e.d === 12) a += 2; if (e.d === 4 && p % 6 === 2 || e.d === 8) c++; if (e.d === 4 && p % 6 === 0) a++; if (e.d === 4 && p === 4) c++; p += e.d; } } return a > c * 1.5; };
