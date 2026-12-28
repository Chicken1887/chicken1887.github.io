/* Zahlen für die Statistik im Bereich Schach: Partien und Puzzles auswählen, nach Tag, Woche, Monat oder Elo bündeln, Muster ausrechnen */
import { FEHLER, zeitmass } from './schach.js';
import { iso, datum, montag, plus, heute, wtag, TAGE } from './zeit.js';

const mittel = (l) => l.reduce((a, b) => a + b, 0) / l.length;
export const ZEIT = { z10: ['Letzte 10 Partien', 10], z30: ['Letzte 30 Partien', 30], t30: ['30 Tage', 30], t90: ['3 Monate', 90], t365: ['12 Monate', 365], alle: ['Alles', 0] };
/* Neueste zuerst. Partien haben t in Millisekunden, die eigene Farbe steht bei Analysen in ich, bei Chess.com in f */
export function auswahl(L, { zeit = 't90', farbe = '', art = '' } = {}) {
  const l = L.filter((p) => (!art || p.art === art) && (!farbe || (p.ich || p.f) === farbe)).sort((a, b) => b.t - a.t), n = ZEIT[zeit]?.[1] || 0;
  return !n ? l : zeit[0] === 'z' ? l.slice(0, n) : l.filter((p) => p.t >= datum(plus(heute(), -n)).getTime());
}

/* ---------- Bündeln: P = [{ t, e, y, id }], je: '1', 'tag', 'woche', 'monat' oder 'elo'. wie: 'mittel', 'letzter' oder 'zahl' ---------- */
export const JE = { 1: 'Je Partie', tag: 'Je Tag', woche: 'Je Woche', monat: 'Je Monat', elo: 'Nach Elo' };
const LANG = { tag: 1, woche: 7, monat: 30 };
export function buendle(P, je, wie = 'mittel') {
  const S = P.filter((p) => Number.isFinite(p.y)).sort((a, b) => a.t - b.t); if (je === '1') return S.map((p) => ({ ...p, x: p.t, n: 1 }));
  const G = new Map(); for (const p of S) { const d = iso(new Date(p.t)), k = je === 'elo' ? Math.floor(p.e / 50) * 50 : je === 'tag' ? d : je === 'woche' ? montag(d) : `${d.slice(0, 7)}-01`; if (je === 'elo' && !(p.e > 0)) continue; G.has(k) ? G.get(k).push(p) : G.set(k, [p]); }
  return [...G].map(([k, l]) => ({ k, x: je === 'elo' ? k + 25 : datum(k).getTime() + LANG[je] * 432e5, y: wie === 'zahl' ? l.reduce((s, p) => s + p.y, 0) : wie === 'letzter' ? l.at(-1).y : l.reduce((s, p) => s + p.y * (p.g ?? 1), 0) / (l.reduce((s, p) => s + (p.g ?? 1), 0) || 1), n: l.length })).sort((a, b) => a.x - b.x);
}
export const breite = (je) => (LANG[je] || 1) * 864e5;

/* ---------- Ergebnisse aus allen Partien bei Chess.com ---------- */
export const punkte_ = (p) => (p.erg === 'S' ? 1 : p.erg === 'U' ? 0.5 : 0);
export function bilanz(L) { const o = { n: L.length, S: 0, U: 0, N: 0 }; L.forEach((p) => o[p.erg]++); o.q = o.n ? (o.S + o.U / 2) / o.n : null; return o; }
export const TEILE = [['Morgens', 5, 12], ['Nachmittags', 12, 18], ['Abends', 18, 22], ['Nachts', 22, 29]];
export const tageszeiten = (L) => TEILE.map(([t, a, b]) => ({ t, ...bilanz(L.filter((p) => { const h = new Date(p.t).getHours(), u = h < 5 ? h + 24 : h; return u >= a && u < b; })) }));
export const wochentage = (L) => TAGE.map((t, i) => ({ t, ...bilanz(L.filter((p) => wtag(iso(new Date(p.t))) === i)) }));
/* Wie läuft die nächste Partie, wenn sie höchstens eine Stunde später endet? sicher: Der Unterschied ist größer, als Zufall meistens erklärt (zwei Standardfehler) */
export function danach(L) {
  const A = L.filter((p) => p.art !== 'daily').sort((a, b) => a.t - b.t), s = [], n = []; for (let i = 1; i < A.length; i++) if (A[i].t - A[i - 1].t < 36e5) (A[i - 1].erg === 'S' ? s : A[i - 1].erg === 'N' ? n : []).push(A[i]);
  const S = bilanz(s), N = bilanz(n); if (S.n < 5 || N.n < 5) return { S, N, sicher: false, zuwenig: true }; const q = mittel([...s, ...n].map(punkte_)); return { S, N, sicher: Math.abs(S.q - N.q) > 2 * Math.sqrt(q * (1 - q) * (1 / S.n + 1 / N.n)) };
}
/* Gegner nach Stärke. erw: was die Elo-Formel aus dem Abstand erwarten lässt */
export const staerken = (L) => [['Stärkere (über +50)', (d) => d > 50], ['Gleich starke', (d) => Math.abs(d) <= 50], ['Schwächere (unter −50)', (d) => d < -50]].map(([t, f]) => { const l = L.filter((p) => p.g > 0 && p.e > 0 && f(p.g - p.e)); return { t, ...bilanz(l), erw: l.length ? mittel(l.map((p) => 1 / (1 + 10 ** ((p.g - p.e) / 400)))) : null }; });
export function enden(L) { const o = {}; for (const p of L) if (p.d) (o[p.d] ||= { t: p.d, n: 0, S: 0, U: 0, N: 0 })[p.erg]++, o[p.d].n++; return Object.values(o).sort((a, b) => b.n - a.n); }
export function serien(L) { const A = [...L].sort((a, b) => a.t - b.t); let l = 0, best = 0; for (const p of A) { l = p.erg === 'S' ? l + 1 : 0; best = Math.max(best, l); } return { best, jetzt: l }; }

/* ---------- Bedenkzeit und Fehler aus eigenen Analysen (p mit aufgeteilten Listen, siehe auf in schach.js) ---------- */
export const DENK = [['Unter 5 Sekunden', 0, 5], ['5 bis 20 Sekunden', 5, 20], ['Über 20 Sekunden', 20, 1e9]];
export function bedenkzeit(L) {
  const B = DENK.map(([t]) => ({ t, n: 0, f: 0 })), knapp = { t: 'Mit weniger als 10 % Restzeit', n: 0, f: 0 }, Z = { o: [], m: [], e: [] };
  for (const p of L) {
    const [start, plus_] = zeitmass(p.tc), s = p.ich === 'w' ? 0 : 1; if (!start || !p.uhr?.length) continue;
    for (let i = s; i < p.kat.length; i += 2) { const c = p.kat[i], weg = Math.max(0, (p.uhr[i - 2] ?? start) - p.uhr[i] + plus_); if (p.ph?.[i]) Z[p.ph[i]].push(weg); if (c === 't' || c === 'z') continue; const f = FEHLER.includes(c) ? 1 : 0, b = B[DENK.findIndex(([, a, e]) => weg >= a && weg < e)]; b.n++; b.f += f; if (p.uhr[i] < start * 0.1) { knapp.n++; knapp.f += f; } }
  }
  return { l: [...B, knapp], je: Object.fromEntries(Object.entries(Z).map(([k, l]) => [k, l.length ? mittel(l) : null])), n: B.reduce((a, b) => a + b.n, 0) };
}

/* ---------- Puzzles ---------- */
export const einzeln = (s) => (s.l || []).map((z) => { const [tag, r, ok, sek, k, eigen] = z.split(' '); return { tag, r: +r, ok: ok === '1', sek: +sek, k, eigen: +eigen }; });
export const tage = (s) => (s.t || []).map((z) => { const [tag, n, ok, sek] = z.split(' '); return { tag, n: +n, ok: +ok, sek: +sek }; });
/* Eröffnung, Mittelspiel und Endspiel sind keine Motive und bleiben draußen */
export function motive(L) { const o = {}; for (const p of L) for (const c of p.k) if (!'EGM-'.includes(c)) { const x = (o[c] ||= { c, n: 0, ok: 0, sek: 0 }); x.n++; x.ok += p.ok; x.sek += p.sek; } return Object.values(o).map((x) => ({ ...x, q: x.ok / x.n, sek: x.sek / x.n })); }
export const schwere = (L) => [['Leichter als du', (d) => d < -100], ['Dein Niveau', (d) => Math.abs(d) <= 100], ['Schwerer als du', (d) => d > 100]].map(([t, f]) => { const l = L.filter((p) => p.eigen > 0 && f(p.r - p.eigen)); return { t, n: l.length, q: l.length ? l.filter((p) => p.ok).length / l.length : null, sek: l.length ? mittel(l.map((p) => p.sek)) : null }; });
