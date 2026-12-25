/* Vergleicht eine eigene Aufnahme mit einer Vorlage, beide als Tonlisten { t: Sekunde, d: Dauer, m: MIDI, v: Stärke }.
   1. Anschläge beider Seiten einander zuordnen (Smith-Waterman, darf mitten im Stück beginnen und enden)
   2. daraus eine Zeitkarte bauen und Ton für Ton prüfen
   3. Umfang, Harmonik, Melodik, Rhythmik je Abschnitt bewerten
   Beide Tonlisten stammen meist aus der Tonerkennung und haben selbst Fehler. Die Grenzen in EICH sind deshalb an
   Testaufnahmen geeicht: Fehlerfrei gespielt soll nahe 100 ergeben, zufällig Passendes nahe 0. */
export const EICH = { ton: [0.1, 0.86], melodie: [0.1, 0.95], akkord: [0.35, 0.93], takt: [0.42, 0.13] };
const klemm = (x) => Math.max(0, Math.min(1, x)), stufe = (x, [a, b]) => klemm((x - a) / (b - a)), mitte = (l) => { const s = [...l].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };
const bits = (x) => { x -= (x >>> 1) & 0x55555555; x = (x & 0x33333333) + ((x >>> 2) & 0x33333333); return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24; };

export function anschlaege(N) {
  const G = []; for (const n of [...N].sort((a, b) => a.t - b.t)) { const g = G.at(-1); if (g && n.t - g.t < 0.07) g.n.push(n); else G.push({ t: n.t, n: [n] }); }
  for (const g of G) { g.a = g.b = g.c = g.k = 0; for (const { m } of g.n) { const p = m - 21; if (p < 30) g.a |= 1 << p; else if (p < 60) g.b |= 1 << (p - 30); else g.c |= 1 << (p - 60); g.k |= 1 << m % 12; } g.z = bits(g.a) + bits(g.b) + bits(g.c); g.zk = bits(g.k); }
  return G;
}
/* Zuordnung der Anschläge. Liefert Paare [i, j, Ähnlichkeit] in zeitlicher Folge und die Punktzahl */
export function ordne(A, B) {
  const n = A.length, m = B.length, W = new Uint8Array((n + 1) * (m + 1)); let v = new Float32Array(m + 1), u = new Float32Array(m + 1), best = 0, bi = 0, bj = 0; const L = 0.22;
  const aehn = (x, y) => { const g = bits(x.a & y.a) + bits(x.b & y.b) + bits(x.c & y.c), k = bits(x.k & y.k); return 0.72 * ((2 * g) / (x.z + y.z)) + 0.28 * ((2 * k) / (x.zk + y.zk)); };
  for (let i = 1; i <= n; i++) {
    u[0] = 0; const a = A[i - 1], z = i * (m + 1);
    for (let j = 1; j <= m; j++) { const b = B[j - 1]; let w = 0, p = 0; const s = a.k & b.k ? v[j - 1] + aehn(a, b) * 1.7 - 0.7 : v[j - 1] - 0.7; if (s > w) { w = s; p = 1; } if (v[j] - L > w) { w = v[j] - L; p = 2; } if (u[j - 1] - L > w) { w = u[j - 1] - L; p = 3; } u[j] = w; W[z + j] = p; if (w > best) { best = w; bi = i; bj = j; } }
    [v, u] = [u, v];
  }
  const P = []; let i = bi, j = bj; while (i > 0 && j > 0) { const p = W[i * (m + 1) + j]; if (!p) break; if (p === 1) { const s = aehn(A[i - 1], B[j - 1]); if (s > 0.3) P.push([i - 1, j - 1, s]); i--; j--; } else if (p === 2) i--; else j--; }
  return { P: P.reverse(), punkte: best };
}
/* Zeitkarte: rechnet eine Stelle der Vorlage in die Zeit der eigenen Aufnahme um */
function karte(X, Y) {
  const n = X.length, tempo = (a, b) => (Y[b] - Y[a]) / Math.max(0.05, X[b] - X[a]), v = tempo(0, Math.min(n - 1, 8)), h = tempo(Math.max(0, n - 9), n - 1); let k = 0;
  return (x) => { if (x <= X[0]) return Y[0] + (x - X[0]) * v; if (x >= X[n - 1]) return Y[n - 1] + (x - X[n - 1]) * h; if (k > 0 && X[k] > x) k = 0; while (k < n - 2 && X[k + 1] < x) k++; return Y[k] + ((x - X[k]) * (Y[k + 1] - Y[k])) / Math.max(1e-6, X[k + 1] - X[k]); };
}
/* Melodie: oberster Ton je Anschlag, solange er nicht deutlich unter einem noch klingenden höheren Ton liegt */
export function melodie(N) {
  const M = new Set(), G = anschlaege(N); let oben = null;
  for (const g of G) { const h = g.n.reduce((a, b) => (b.m > a.m ? b : a)); if (oben && h.m < oben.m - 4 && g.t < oben.t + Math.max(0.25, Math.min(oben.d, 1.6)) - 0.04) continue; if (h.m < 52 && G.length > 8 && oben && oben.m - h.m > 11) continue; M.add(h); oben = h; }
  return M;
}
export const TEILE = (dauer) => Math.max(6, Math.min(48, Math.round(dauer / 4)));

/* ref: Vorlage, ich: eigene Aufnahme, beide schon bereinigt */
export function vergleiche(ref, ich) {
  if (ref.length < 8) throw { msg: 'In der Vorlage sind zu wenige Töne.' }; if (ich.length < 6) throw { msg: 'In deiner Aufnahme sind zu wenige Töne zu erkennen.' };
  ref = [...ref].sort((a, b) => a.t - b.t); ich = [...ich].sort((a, b) => a.t - b.t); const A = anschlaege(ref); let B = anschlaege(ich), Z = ordne(A, B), schub = 0; const guete = (z, b) => z.punkte / Math.min(A.length, b.length);
  /* Passt es kaum, ist die Vorlage vielleicht höher oder tiefer gestimmt oder in einer anderen Tonart */
  if (guete(Z, B) < 0.4) for (const s of [-1, 1, -2, 2, -3, 3, -4, 4, -5, 5, 6]) { const b = anschlaege(ich.map((n) => ({ ...n, m: Math.max(21, Math.min(108, n.m + s)) }))), z = ordne(A, b); if (guete(z, b) > guete(Z, B) * 1.35 + 0.05) { Z = z; B = b; schub = s; } }
  if (schub) ich = ich.map((n) => ({ ...n, m: Math.max(21, Math.min(108, n.m + schub)) }));
  const P = Z.P, pass = guete(Z, B); if (P.length < 8 || pass < 0.16) throw { code: 'fremd', msg: 'Deine Aufnahme und die Vorlage passen nicht zusammen. Prüfe, ob es wirklich dasselbe Stück ist und ob die Vorlage nur aus Klavier besteht.' };
  const X = [], Y = []; for (const [i, j, s] of P) if (s >= 0.45 && (!X.length || (A[i].t > X.at(-1) + 0.02 && B[j].t > Y.at(-1) + 0.02))) { X.push(A[i].t); Y.push(B[j].t); } if (X.length < 6) throw { code: 'fremd', msg: 'Deine Aufnahme und die Vorlage passen nicht zusammen. Prüfe, ob es wirklich dasselbe Stück ist.' };
  const auf = karte(X, Y), T0 = ref[0].t, T1 = Math.max(A.at(-1).t + 0.5, T0 + 1), n = TEILE(T1 - T0), teil = (t) => Math.max(0, Math.min(n - 1, Math.floor(((t - T0) / (T1 - T0)) * n)));
  const von = X[0] - 0.3, bis = X.at(-1) + 0.3, tempo = (X.at(-1) - X[0]) / (Y.at(-1) - Y[0]), M = melodie(ref), mv = mitte(ref.map((r) => r.v)) || 1, mi = mitte(ich.map((r) => r.v)) || 1;

  /* ---------- Ton für Ton ---------- */
  const treffer = (R, frei, f, lose = 1) => { const S = Array.from({ length: 128 }, () => []); for (const x of frei) S[x.m].push(x); const da = new Map(), weg = new Set(); let abst = 0.2; for (let k = 0; k < R.length; k++) { const r = R[k], u = f(r.t); const nah = R.find((q, i) => i > k && q.m === r.m); abst = Math.min(0.3, Math.max(0.11, nah ? (f(nah.t) - u) * 0.45 : 0.3)) * lose; let b = null, bw = abst; for (const x of S[r.m]) { if (weg.has(x)) continue; const w = Math.abs(x.t - u); if (w < bw) { bw = w; b = x; } if (x.t > u + abst) break; } if (b) { weg.add(b); da.set(r, b); } } return { da, weg }; };
  const innen = ref.filter((r) => r.t >= von && r.t <= bis), { da, weg } = treffer(innen, ich, auf);
  /* Lücken: In der Vorlage steht vielleicht eine Wiederholung, die man nicht gespielt hat, oder man hat neu angesetzt */
  const wdh = new Map(), dran = (t) => t >= von && t <= bis; { const quote = Array.from({ length: n }, () => [0, 0]); for (const r of ref) { const q = quote[teil(r.t)]; q[1]++; if (da.has(r)) q[0]++; }
    let a = -1; for (let k = 0; k <= n; k++) { const leer = k < n && quote[k][1] > 0 && quote[k][0] / quote[k][1] < 0.3; if (leer && a < 0) a = k; if (!leer && a >= 0) { const t0 = T0 + ((T1 - T0) * a) / n, t1 = T0 + ((T1 - T0) * k) / n, AA = A.filter((g) => g.t >= t0 && g.t < t1); if (AA.length >= 10) { const z = ordne(AA, B); if (z.punkte / AA.length > 0.42) { const x = [], y = []; for (const [i, j, s] of z.P) if (s >= 0.45 && (!x.length || (AA[i].t > x.at(-1) + 0.02 && B[j].t > y.at(-1) + 0.02))) { x.push(AA[i].t); y.push(B[j].t); } if (x.length > 5) { const f = karte(x, y), R = ref.filter((r) => r.t >= Math.max(t0, x[0] - 0.3) && r.t < Math.min(t1, x.at(-1) + 0.3)); for (const [r, b] of treffer(R, ich, f).da) wdh.set(r, b); for (let c = teil(x[0] + 0.01); c <= teil(x.at(-1) - 0.01); c++) wdh.set('t' + c, 1); } } } a = -1; } } }
  const hat = (r) => da.has(r) || wdh.has(r), gew = (r) => 0.4 + klemm(r.v / mv) * 0.6;

  const E = Array.from({ length: n }, () => ({ t: [0, 0], m: [0, 0], h: [0, 0], r: [0, 0] })), auch = (k) => { const a = T0 + ((T1 - T0) * k) / n, b = a + (T1 - T0) / n; return wdh.has('t' + k) || (Math.min(b, bis) - Math.max(a, von)) / (b - a) > 0.4; };
  for (const r of ref) { const e = E[teil(r.t)]; if (!dran(r.t) && !wdh.has('t' + teil(r.t))) continue; const g = gew(r), h = hat(r) ? g : 0; e.t[0] += h; e.t[1] += g; if (M.has(r)) { e.m[0] += h; e.m[1] += g; } }

  /* ---------- Harmonik: Klangfarbe der Begleitung in Fenstern von etwa einem halben Schlag ---------- */
  const beg = ref.filter((r) => !M.has(r)), hatHarm = beg.length > ref.length * 0.15, mel = new Set([...M].map((r) => da.get(r) || wdh.get(r)).filter(Boolean)), rest = ich.filter((x) => !mel.has(x) && x.v > mi * 0.4);
  if (hatHarm) { const w = 0.6, chroma = (L, a, b, s) => { const c = new Float64Array(12); let i = 0; for (const x of L) { if (x.t > b) break; const e = x.t + Math.min(x.d, 1.6 * s); if (e < a) continue; const l = Math.min(e, b) - Math.max(x.t, a); if (l > 0) { c[x.m % 12] += Math.sqrt(l / s) * (x.m < 55 ? 1.25 : 1); i++; } } return i ? c : null; };
    for (let t = Math.max(T0, von); t < Math.min(T1, bis) - w / 2; t += w / 2) { const k = teil(t + w / 2), a = chroma(beg, t, t + w, 1); if (!a) continue; const u0 = auf(t), u1 = auf(t + w); if (!(u1 > u0)) continue; const b = chroma(rest, u0, u1, (u1 - u0) / w) || new Float64Array(12); let s = 0, x = 0, y = 0; for (let i = 0; i < 12; i++) { s += a[i] * b[i]; x += a[i] ** 2; y += b[i] ** 2; } E[k].h[0] += y ? s / Math.sqrt(x * y) : 0; E[k].h[1]++; } }

  /* ---------- Rhythmik: Abweichung vom eigenen, langsam wandernden Tempo ---------- */
  const stocker = [], nah = 5; for (let k = 0; k < X.length; k++) {
    const a = Math.max(0, k - nah), b = Math.min(X.length - 1, k + nah), I = []; for (let i = a; i <= b; i++) if (i !== k) I.push(i); if (I.length < 4) continue;
    /* Steigung und Lage als Median, damit ein Stocker nicht seine ganze Umgebung verdirbt */
    const S = []; for (let i = a; i < b; i++) S.push((Y[i + 1] - Y[i]) / (X[i + 1] - X[i])); const s = mitte(S), lage = mitte(I.map((i) => Y[i] - s * X[i])), einheit = Math.max(0.16, mitte(I.slice(1).map((_, q) => X[Math.min(b, a + q + 1)] - X[a + q])) * s), f = Math.min(1, Math.abs(Y[k] - s * X[k] - lage) / einheit), q = E[teil(X[k])]; q.r[0] += f; q.r[1]++;
    if (k) { const dx = (X[k] - X[k - 1]) * s, dy = Y[k] - Y[k - 1]; if (X[k] - X[k - 1] < 2.5 && dy - dx > Math.max(0.55, dx * 0.9)) { stocker.push([X[k - 1], Y[k - 1], dy - dx]); q.r[0] += 1; } }
  }
  /* ---------- Ersetzte Töne: Vorlage sagt x, gespielt wurde knapp daneben ---------- */
  const F = new Map(); for (const r of innen) { if (hat(r) || r.v < mv * 0.9) continue; const u = auf(r.t), x = ich.find((q) => !weg.has(q) && Math.abs(q.t - u) < 0.13 && Math.abs(q.m - r.m) <= 2 && q.m !== r.m && q.v > mi * 0.95); if (!x || innen.some((q) => q.m === x.m && Math.abs(q.t - r.t) < 0.35)) continue; const key = r.m + '>' + x.m, l = F.get(key) || []; l.push(x.t); F.set(key, l); }

  const w = (z, um) => (z[1] ? um(z[0] / z[1]) : null), ton = (x) => stufe(x, EICH.ton), da_ = (k) => auch(k) && E[k].t[1] > 0, g = (x) => (x === null ? null : Math.round(x * 100));
  const reihe = { k: [], m: [], h: [], r: [], u: [] }; for (let k = 0; k < n; k++) { const e = E[k], ok = da_(k); reihe.k.push(E[k].t[1] || !ref.some((r) => teil(r.t) === k) ? (ok ? g(ton(e.t[0] / e.t[1])) : null) : null); reihe.m.push(ok ? g(w(e.m, (x) => stufe(x, EICH.melodie))) : null); reihe.h.push(ok ? g(w(e.h, (x) => stufe(x, EICH.akkord))) : null); reihe.r.push(ok && e.r[1] > 1 ? g(w(e.r, (x) => stufe(x, EICH.takt))) : null); reihe.u.push(dran(T0 + ((T1 - T0) * (k + 0.5)) / n) ? Math.round(auf(T0 + ((T1 - T0) * k) / n) * 10) / 10 : null); }
  const ges = (f, um) => { let a = 0, b = 0; E.forEach((e, k) => { if (da_(k)) { a += e[f][0]; b += e[f][1]; } }); return b ? g(um(a / b)) : null; }, leer = Array.from({ length: n }, (_, k) => !ref.some((r) => teil(r.t) === k));
  return { n, dauer: Math.round((T1 - T0) * 10) / 10, start: T0, leer, ...reihe, mel: ges('m', (x) => stufe(x, EICH.melodie)), har: hatHarm ? ges('h', (x) => stufe(x, EICH.akkord)) : null, rhy: ((x) => x === null ? null : Math.round(x * (1 - Math.min(0.35, (0.035 * stocker.length * 60) / Math.max(20, X.at(-1) - X[0])))))(ges('r', (x) => stufe(x, EICH.takt))), umfang: umfang([{ k: reihe.k }], leer), tempo: Math.round(tempo * 100), schub, pass: Math.round(pass * 100) / 100,
    stocker: stocker.sort((a, b) => b[2] - a[2]).slice(0, 6).map((s) => s.map((x) => Math.round(x * 10) / 10)), falsch: [...F].map(([k, l]) => { const [a, b] = k.split('>').map(Number); return { soll: a, ist: b, n: l.length, t: Math.round(l[0] * 10) / 10 }; }).sort((a, b) => b.n - a.n).slice(0, 4), roh: { ton: E.reduce((s, e) => s + e.t[0], 0) / Math.max(1e-9, E.reduce((s, e) => s + e.t[1], 0)), akk: E.reduce((s, e) => s + e.h[0], 0) / Math.max(1e-9, E.reduce((s, e) => s + e.h[1], 0)), takt: E.reduce((s, e) => s + e.r[0], 0) / Math.max(1e-9, E.reduce((s, e) => s + e.r[1], 0)) } };
}

/* ---------- Mehrere Aufnahmen: je Abschnitt der Schnitt der Aufnahmen, die ihn enthalten. Nie Gespieltes zählt 0 ---------- */
export const schnitt = (L, f) => { const n = Math.max(0, ...L.map((x) => x[f]?.length || 0)); return Array.from({ length: n }, (_, k) => { const w = L.map((x) => x[f]?.[k]).filter((x) => x !== null && x !== undefined); return w.length ? w.reduce((a, b) => a + b) / w.length : null; }); };
export function umfang(L, leer = []) { const S = schnitt(L, 'k'); let s = 0, n = 0; S.forEach((x, k) => { if (leer[k]) return; n++; s += x || 0; }); return n ? Math.round(s / n) : 0; }
export function gesamt(L, leer) {
  const m = (f) => { let a = 0, b = 0; for (const x of L) if (x[f] !== null && x[f] !== undefined) { const g = x.k.filter((y) => y !== null).length || 1; a += x[f] * g; b += g; } return b ? Math.round(a / b) : null; };
  return { umfang: umfang(L, leer), har: m('har'), mel: m('mel'), rhy: m('rhy'), tempo: m('tempo'), reihe: { k: schnitt(L, 'k'), m: schnitt(L, 'm'), h: schnitt(L, 'h'), r: schnitt(L, 'r') } };
}

/* ---------- MIDI-Dateien als Vorlage: enthalten die Noten exakt ---------- */
export function midiLesen(b) {
  const d = new DataView(b.buffer, b.byteOffset, b.byteLength), S = (p) => String.fromCharCode(b[p], b[p + 1], b[p + 2], b[p + 3]); let p = 0; if (S(0) === 'RIFF') p = 20; if (S(p) !== 'MThd') throw { msg: 'Das ist keine gültige MIDI-Datei.' };
  const spuren = d.getUint16(p + 10), tpq = d.getUint16(p + 12); if (tpq & 0x8000) throw { msg: 'Dieses MIDI-Format wird nicht unterstützt.' }; p += 8 + d.getUint32(p + 4); const N = [], TE = [[0, 500000]];
  for (let s = 0; s < spuren && p + 8 <= b.length; s++) {
    const ende = Math.min(b.length, p + 8 + d.getUint32(p + 4)); if (S(p) !== 'MTrk') { p = ende; s--; continue; } p += 8; let t = 0, st = 0; const an = new Map(), zahl = () => { let v = 0, c; do { c = b[p++]; v = v * 128 + (c & 127); } while (c & 128 && p < ende); return v; };
    while (p < ende) { t += zahl(); if (b[p] & 128) st = b[p++]; if (st === 0xff) { const a = b[p++], l = zahl(); if (a === 0x51) TE.push([t, (b[p] << 16) | (b[p + 1] << 8) | b[p + 2]]); p += l; } else if (st === 0xf0 || st === 0xf7) p += zahl(); else { const a = st >> 4, x = b[p++], y = a === 12 || a === 13 ? 0 : b[p++]; if ((st & 15) === 9) continue; const k = (st & 15) * 128 + x; if (a === 9 && y) { if (an.has(k)) N.push([...an.get(k), t]); an.set(k, [x, t, y]); } else if ((a === 8 || a === 9) && an.has(k)) { N.push([...an.get(k), t]); an.delete(k); } } } p = ende;
  }
  TE.sort((a, b) => a[0] - b[0]); const sek = (t) => { let s = 0, l = 0, q = 500000; for (const [a, b] of TE) { if (a >= t) break; s += ((a - l) * q) / tpq / 1e6; l = a; q = b; } return s + ((t - l) * q) / tpq / 1e6; };
  const o = N.map(([m, a, v, e]) => ({ t: sek(a), d: Math.max(0.05, sek(e) - sek(a)), m, v: v / 127 })).filter((x) => x.m >= 21 && x.m <= 108).sort((a, b) => a.t - b.t); if (!o.length) throw { msg: 'In der MIDI-Datei sind keine Noten.' }; const t0 = o[0].t; return o.map((x) => ({ ...x, t: x.t - t0 }));
}
/* Platzsparend ablegen: vier ganze Zahlen je Ton, Zeiten als Abstand in Hundertstelsekunden */
export const packen = (N) => { let l = 0; return N.map((n) => { const t = Math.round(n.t * 100), s = [t - l, Math.round(n.d * 100), n.m, Math.round(n.v * 99)].join(','); l = t; return s; }).join(';'); };
export const auspacken = (s) => { let t = 0; return String(s || '').split(';').filter(Boolean).map((x) => { const [a, d, m, v] = x.split(',').map(Number); t += a; return { t: t / 100, d: d / 100, m, v: v / 99 }; }); };

/* ---------- Befund: die wichtigsten Baustellen, die schlimmste zuerst ---------- */
export const zeit = (s) => { s = Math.max(0, Math.round(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const TEIL = { m: ['Melodik', 'Spiel die Melodie allein und langsam, mit festem Fingersatz, dann erst mit Begleitung.'], h: ['Harmonik', 'Greif die Akkorde und Bässe erst einzeln, dann in Folge ohne Melodie.'], r: ['Rhythmik', 'Üb die Stelle mit Metronom bei 60 % deines Tempos und zähl laut mit.'] };
export function befund(L, V, name = (m) => m) {
  if (!L.length) return []; const G = gesamt(L, V.leer), R = G.reihe, n = V.n, neu = [...L].sort((a, b) => b.zeit - a.zeit)[0], t = (k) => (V.dauer * k) / n, aus = [];
  /* schwache Abschnitte zusammenfassen */
  const last = (k) => (R.k[k] === null || V.leer[k] ? null : ['m', 'h', 'r'].map((f) => [f, R[f][k] === null || R[f][k] === undefined ? 0 : 100 - R[f][k]]).sort((a, b) => b[1] - a[1])), schwach = [];
  for (let k = 0; k < n; k++) { const l = last(k); if (!l || l[0][1] < 32) continue; const s = schwach.at(-1), sum = l.reduce((a, x) => a + x[1], 0); if (s && s.bis === k && k - s.von < Math.max(3, Math.round(14 / (V.dauer / n)))) { s.bis = k + 1; s.sum += sum; for (const [f, w] of l) s[f] += w; } else schwach.push({ von: k, bis: k + 1, sum, ...Object.fromEntries(l) }); }
  for (const s of schwach.sort((a, b) => b.sum - a.sum).slice(0, 3)) {
    const z = s.bis - s.von, f = ['m', 'h', 'r'].sort((a, b) => s[b] - s[a]), ich = neu.uz?.[s.von], w = f.filter((x) => s[x] / z >= 32 && s[x] > s[f[0]] * 0.75).map((x) => TEIL[x][0]);
    aus.push({ art: 'stelle', titel: `${zeit(t(s.von))} bis ${zeit(t(s.bis))}: ${w.join(' und ')}`, text: `${TEIL[f[0]][1]}${typeof ich === 'number' ? ` In deiner letzten Aufnahme ab ${zeit(ich)}.` : ''}`, stelle: `${zeit(t(s.von))} bis ${zeit(t(s.bis))} der Vorlage, ${w.join(' und ')}` });
  }
  if (neu.stocker?.length) aus.push({ art: 'stocken', titel: `Du stockst bei ${neu.stocker.slice(0, 3).map((s) => s[1]).sort((a, b) => a - b).map(zeit).join(', ')}`, text: 'Zeiten in deiner letzten Aufnahme. Üb dort nur den Übergang: zwei Takte davor bis einen Takt danach.' });
  const F = (neu.falsch || []).filter((x) => x.n > 1).slice(0, 2); if (F.length) aus.push({ art: 'ton', titel: F.map((x) => `${name(x.ist)} statt ${name(x.soll)}`).join(', '), text: `Vermutlich falsche Töne, ${F.map((x) => `${x.n}-mal, zuerst bei ${zeit(x.t)}`).join(' und ')} deiner letzten Aufnahme. Vergleich die Stellen mit den Noten.` });
  if (neu.tempo && neu.tempo < 80) aus.push({ art: 'tempo', titel: `Tempo: etwa ${neu.tempo} % der Vorlage`, text: 'Das kostet keine Punkte. Steigere es erst, wenn die Stellen oben sicher sind, in Schritten von 4 bpm.' }); else if (neu.tempo > 118) aus.push({ art: 'tempo', titel: `Tempo: etwa ${neu.tempo} % der Vorlage`, text: 'Du bist deutlich schneller als die Vorlage. Langsamer wird es oft sauberer.' });
  const luecke = []; for (let k = 0; k < n; k++) if (R.k[k] === null && !V.leer[k]) { const l = luecke.at(-1); if (l && l[1] === k) l[1]++; else luecke.push([k, k + 1]); }
  const gross = luecke.filter(([a, b]) => t(b) - t(a) > 6); if (gross.length) aus.push({ art: 'fehlt', titel: `Noch nicht aufgenommen: ${gross.slice(0, 3).map(([a, b]) => `${zeit(t(a))} bis ${zeit(t(b))}`).join(', ')}`, text: 'Diese Teile zählen beim Stück als 0. Lade eine Aufnahme davon hoch, auch einzeln.' });
  return aus;
}
