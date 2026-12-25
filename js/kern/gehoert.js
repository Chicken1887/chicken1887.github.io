/* Schreibt Gespieltes auf: Tonerkennung mit Basic Pitch (Spotify, Apache 2.0) auf dem Gerät, danach Rhythmus, Tonart und Hände.
   Rückgabe: Notenmodell des Komponisten und Messwerte für die geschätzte Genauigkeit */
import { ausMidi, TONARTEN, taktLaenge } from '../bereiche/noten.js';
const RATE = 22050; let lib = null, netz = null;
export async function toene(blob, sag = () => {}, max = 180) {
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext, c = new AC(); let a; try { a = await c.decodeAudioData(await blob.arrayBuffer()); } finally { c.close?.(); }
  if (a.duration < 1) throw { msg: 'Die Aufnahme ist zu kurz.' }; const dauer = Math.min(max, a.duration), o = new OfflineAudioContext(1, Math.ceil(dauer * RATE), RATE), q = o.createBufferSource(); q.buffer = a; q.connect(o.destination); q.start(); const m = (await o.startRendering()).getChannelData(0);
  let sp = 0; for (const x of m) sp = Math.max(sp, Math.abs(x)); if (sp < 0.004) throw { msg: 'Die Aufnahme ist fast stumm. Prüfe das Mikrofon.' }; const f = 0.7 / sp; for (let i = 0; i < m.length; i++) m[i] = m[i] * f + (Math.random() - 0.5) * 0.012;      // leises Rauschen, sonst meldet das Netz in völliger Stille Geistertöne
  /* Lautstärke in Schritten von 50 ms: In Pausen erfindet das Netz Töne, die fallen später weg */
  const S = Math.round(RATE / 20), E = Array.from({ length: Math.ceil(m.length / S) }, (_, i) => Math.sqrt(m.subarray(i * S, i * S + S).reduce((a, b) => a + b * b, 0) / S)), laut = [...E].sort((a, b) => b - a)[Math.floor(E.length * 0.1)], da = (t) => Math.max(...E.slice(Math.floor(t * 20), Math.floor(t * 20) + 4)) > laut * 0.05;
  sag(0); lib ??= await import('../lib/hoeren/abhoeren.js'); try { await lib.tf.setBackend('webgl'); await lib.tf.ready(); } catch { await lib.tf.setBackend('cpu'); }
  netz ??= new lib.BasicPitch(new URL('../lib/hoeren/model.json', import.meta.url).href); const F = [], O = []; await netz.evaluateModel(m, (a_, b) => { F.push(...a_); O.push(...b); }, (p) => sag(p));
  return lib.noteFramesToTime(lib.outputToNotesPoly(F, O, 0.5, 0.3, 6)).map((n) => ({ t: n.startTimeSeconds, d: n.durationSeconds, m: n.pitchMidi, v: n.amplitude })).filter((n) => da(n.t)).sort((x, y) => x.t - y.t);
}
/* Obertöne, die das Netz als eigene leise Töne meldet, und Zufallstreffer entfernen */
export function sauber(N) {
  const laut = [...N].map((n) => n.v).sort((a, b) => b - a)[Math.floor(N.length * 0.2)] || 1;
  /* Nachklang, der noch einmal als Anschlag gemeldet wird, gehört zum vorigen Ton */
  const V = []; for (const n of N) { const q = V.findLast((x) => x.m === n.m); if (q && n.t - (q.t + q.d) < 0.06 && n.v < q.v * 0.62) q.d = n.t + n.d - q.t; else if (q && n.t - (q.t + q.d) < 0.1 && n.v < q.v * 0.84 && N.some((x) => x.m !== n.m && x.v > n.v * 1.18 && n.t - x.t > -0.05 && n.t - x.t < 0.27)) continue; else V.push({ ...n }); } N = V;
  return N.filter((n) => n.v > laut * 0.33 && n.d > 0.05 && n.m >= 21 && n.m <= 108 && !N.some((q) => q !== n && [12, 19, 24, 28, 31].includes(n.m - q.m) && Math.abs(n.t - q.t) < 0.07 && n.v < q.v * 0.72));
}
const KR = [[6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88], [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17]], PCT = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export function tonart(N) {
  const H = Array(12).fill(0); for (const n of N) H[n.m % 12] += Math.min(n.d, 1.5) + 0.15; const mh = H.reduce((a, b) => a + b) / 12; let best = ['C', -2], zw = -2; const l = N.length && [...N].sort((a, b) => b.t - a.t || a.m - b.m)[0].m % 12;
  for (const [k] of TONARTEN) { const moll = k.endsWith('m'), g = (PCT[k[0]] + (k[1] === '#' ? 1 : k[1] === 'b' ? -1 : 0) + 12) % 12, P = KR[moll ? 1 : 0], mp = P.reduce((a, b) => a + b) / 12; let s = 0, x = 0, y = 0; for (let i = 0; i < 12; i++) { const a = H[(g + i) % 12] - mh, b = P[i] - mp; s += a * b; x += a * a; y += b * b; } const v = s / Math.sqrt(x * y || 1) + (l === g ? 0.06 : 0) - H.reduce((q, h, i) => q + ((moll ? [0, 2, 3, 5, 7, 8, 10, 11] : [0, 2, 4, 5, 7, 9, 11]).includes((i - g + 12) % 12) ? 0 : h), 0) / (mh * 12) * 3 - (moll ? 0.07 : 0); if (v > best[1]) { zw = best[1]; best = [k, v]; } else if (v > zw) zw = v; }
  return best[0];
}
/* Gleichzeitig Angeschlagenes zusammenfassen */
const gruppen = (N) => { const G = []; for (const n of N) { const g = G.at(-1); if (g && n.t - g.t < 0.075) { g.n.push(n); } else G.push({ t: n.t, n: [n] }); } return G; };
/* Tempo: dasjenige, bei dem die Abstände am besten auf ein einfaches Raster fallen */
export function tempoVon(T) {
  const I = []; for (let i = 1; i < T.length; i++) { const d = T[i] - T[i - 1]; if (d > 0.07 && d < 4) I.push(d); if (i > 1 && T[i] - T[i - 2] < 3) I.push(T[i] - T[i - 2]); } if (I.length < 2) return { bpm: 90, guete: 0 };
  const preis = { 1: 0.34, 2: 0.1, 3: 0.3, 4: 0, 6: 0.14, 8: 0.03, 12: 0.1, 16: 0.05 }; let B = null;
  for (let bpm = 48; bpm <= 176; bpm += 0.5) { const s = 15 / bpm; let c = 0; for (const d of I) { const q = d / s, r = Math.max(1, Math.round(q)); c += Math.min(1, (Math.abs(q - r) / Math.min(1.2, 0.35 + r * 0.12)) ** 1.3) + (preis[r] ?? 0.4); } c /= I.length; c += Math.abs(Math.log2(bpm / 96)) * 0.16; if (!B || c < B[0]) B = [c, bpm]; } return { bpm: B[1], guete: Math.max(0, 1 - B[0] * 1.6) };
}
/* Rasterplätze in Sechzehnteln. Das Tempo darf langsam wandern */
export function raster(T, bpm, fein) {
  let s = 15 / bpm; const s0 = s, P = [0], E = []; let anker = T[0], pa = 0;
  for (let i = 1; i < T.length; i++) {
    const soll = pa + (T[i] - anker) / s, k = Math.max(P[i - 1] + fein, Math.round(soll / fein) * fein); let b = k, bw = 1e9;
    for (const c of [k - fein, k, k + fein]) { if (c <= P[i - 1]) continue; const w = Math.abs(soll - c) + (c % 4 === 0 ? 0 : c % 2 === 0 ? 0.1 : 0.24); if (w < bw) { bw = w; b = c; } }
    P.push(b); E.push(Math.min(1, Math.abs(soll - b) / fein / 0.5)); const d = b - pa; if (d >= 4) { const neu = (T[i] - anker) / d; s = Math.min(s0 * 1.18, Math.max(s0 * 0.85, s * 0.6 + neu * 0.4)); anker = T[i] * 0.75 + (anker + d * s) * 0.25; pa = b; }
  }
  return { P, fehler: E.length ? E.reduce((a, b) => a + b) / E.length : 0 };
}
const HAELT = [16, 12, 8, 6, 4, 3, 2, 1];
export function aufschreiben(roh, { bpm = 0, takt = '4/4', fein = 1, ton = '', haende = 'auto', auftakt = 0 } = {}) {
  const N = sauber(roh); if (N.length < 2) return null; const G = gruppen(N), T = G.map((g) => g.t), te = bpm ? { bpm, guete: 1 } : tempoVon(T), { P, fehler } = raster(T, te.bpm, fein), K = ton || tonart(N), TL = taktLaenge(takt), s16 = 15 / te.bpm;
  const zwei = haende === '2' || (haende === 'auto' && N.some((n) => n.m < 55) && N.some((n) => n.m > 62) && Math.max(...N.map((n) => n.m)) - Math.min(...N.map((n) => n.m)) > 19), H = zwei ? [[], []] : [[]];
  /* Hände trennen: an der größten Lücke um das eingestrichene c herum */
  G.forEach((g, i) => { if (!zwei) return void H[0].push({ p: P[i], n: g.n }); const M = [...g.n].sort((a, b) => a.m - b.m); let c = 60; if (M.length > 1) { let l = 0; for (let k = 1; k < M.length; k++) { const a = M[k].m - M[k - 1].m, m = (M[k].m + M[k - 1].m) / 2; if (a > 4 && m > 50 && m < 68 && a - Math.abs(m - 59) * 0.4 > l) { l = a - Math.abs(m - 59) * 0.4; c = m; } } } const u = M.filter((n) => n.m < c), o = M.filter((n) => n.m >= c); if (o.length) H[0].push({ p: P[i], n: o }); if (u.length) H[1].push({ p: P[i], n: u }); });
  const start = Math.min(...H.flat().map((e) => e.p)), ende = Math.ceil((Math.max(...H.flat().map((e) => e.p)) - start + auftakt + 1) / TL) * TL;
  const stimmen = H.map((L, i) => { const o = [], pause = (d) => { for (const e of [16, 12, 8, 6, 4, 3, 2, 1]) while (d >= e) { o.push({ d: e }); d -= e; } }; let p = 0; L.forEach((e, k) => {
    const a = e.p - start + auftakt; if (a > p) { pause(a - p); p = a; } const bis = k + 1 < L.length ? L[k + 1].p - start + auftakt - a : Math.max(1, ende - a), kl = Math.max(...e.n.map((n) => n.d)) / s16; let d = bis; if (kl < bis * 0.55 && bis - kl > 2) d = Math.min(bis, HAELT.find((x) => x <= kl * 1.25 + 0.3 && x % fein === 0) || fein); if (k === L.length - 1) d = Math.min(bis, HAELT.reduce((x, y) => (Math.abs(y - kl) < Math.abs(x - kl) ? y : x), fein));
    o.push({ d, n: [...new Set(e.n.map((n) => n.m))].sort((x, y) => x - y).slice(0, 6).map((m) => ausMidi(m, K)) }); p = a + d; }); if (p % TL) pause(TL - (p % TL)); return { name: i ? 'Linke Hand' : 'Rechte Hand', instr: 0, schl: i || (!zwei && N.reduce((x, n) => x + n.m, 0) / N.length < 55) ? 'bass' : 'treble', noten: o }; }).filter((s) => s.noten.some((e) => e.n));
  const klar = N.reduce((x, n) => x + Math.min(1, n.v / 0.62), 0) / N.length, dicht = N.length / G.length;
  return { ton: K, takt, tempo: Math.round(te.bpm), akk: {}, stimmen, mess: { klar, rhythmus: 1 - fehler, tempo: te.guete, dicht, weg: 1 - N.length / roh.length, noten: N.length } };
}
/* Einschätzung von 1 bis 9. Eine 10 gibt es nie, weil das niemand garantieren kann */
export function noteFuer(m) {
  if ('takte' in m) { const w = 0.62 * m.takte ** 1.2 + 0.38 * Math.max(0, (m.klar - 0.6) / 0.36), g = []; if (m.takte < 0.8) g.push(`${Math.round(m.takte * 100)} % der Takte gehen rechnerisch auf`); else g.push('Fast alle Takte gehen rechnerisch auf'); if (m.klar < 0.86) g.push('Notenköpfe sind teils undeutlich'); if (m.noten < 6) g.push('nur wenige Noten gefunden'); return { wert: Math.max(1, Math.min(9, Math.round(1 + w * 8 - (m.noten < 6 ? 2 : 0)))), g }; }
  const g = [], r = Math.max(0, Math.min(1, (m.rhythmus - 0.35) / 0.4)), te = Math.max(0, Math.min(1, (m.tempo - 0.28) / 0.32)); let w = 0.3 * Math.max(0, Math.min(1, (m.klar - 0.5) / 0.45)) + 0.32 * r + 0.38 * te; if (m.dicht > 1.3) { w -= 0.22; g.push('mehrere Töne gleichzeitig'); } if (m.dicht > 2.2) w -= 0.1; if (m.weg > 0.4) { w -= 0.08; g.push('viele Nebengeräusche oder Obertöne'); } if (m.klar < 0.72) g.push('Töne sind leise oder verschwommen'); if (r < 0.6 || te < 0.6) g.push('der Rhythmus ist schwer zu fassen'); if (m.noten < 6) w -= 0.2; if (!g.length) g.push('Töne sind klar, der Rhythmus ist gleichmäßig'); return { wert: Math.max(1, Math.min(8, Math.round(1 + w * 7.4))), g };
}
