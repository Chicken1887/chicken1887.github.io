/* Komponieren mit KI: Die KI liefert Melodie, Akkorde und einen Begleitrhythmus als Text. Takte, Tonumfang und Harmonien werden hier geprüft und nachgebessert */
import { html, Knopf, Feld, Wahl, Segment, dialog, toast, pl, useState, useEffect, useRef } from '../kern/ui.js';
import { uid } from '../kern/store.js';
import { audio } from '../kern/ton.js';
import { kiJson, alsJson } from '../kern/ki.js';
import { usePro, proStart, ProWahl, ProFrage } from '../kern/claudepro.js';
import { abcjs, zuAbc, midi, ausMidi, vz, klingt, taktLaenge, takteVon, geruest, fuege, anzahlTakte, ausschnitt, TONARTEN } from './noten.js';
import { liedSpielen } from './spielen.js';

/* ---------- Noten als Text ---------- */
const ST = 'CDEFGAB', ZEI = { 1: '#', '-1': 'b' };
const zuText = (B) => B.map((e) => (e.n?.length ? e.n.map((t) => ST[t.s] + (ZEI[t.a || 0] || '') + t.o).join('+') : 'r') + ':' + e.d + (e.tri || e.tup ? 't' : '')).join(' ');
function tonAus(x, ton) { const m = x.match(/^([A-Ga-g])([#♯b♭x]{0,2})(-?\d)$/); if (!m) return null; const a = [...m[2]].reduce((s, c) => s + (c === 'x' ? 2 : /[#♯]/.test(c) ? 1 : -1), 0), t = { s: ST.indexOf(m[1].toUpperCase()), o: +m[3], a }; return Math.abs(a) > 1 ? ausMidi(midi(t), ton) : t; }
const LAENGEN = [16, 12, 8, 6, 4, 3, 2, 1.5, 1, 0.5];
/* Ein Takt Text → Noten, genau T Sechzehntel lang und im Tonumfang. null, wenn nichts Brauchbares drin ist */
export function taktAus(text, T, ton, tief, hoch) {
  const N = []; let ok = 0;
  for (const w of String(text || '').split(/[\s,|]+/).filter(Boolean)) {
    const m = w.match(/^\[?([^:\]]+)\]?:(\d+(?:\.\d+)?)(t)?$/); if (!m) continue; const d = LAENGEN.reduce((a, b) => (Math.abs(b - m[2]) < Math.abs(a - m[2]) ? b : a)); let n = /^(r|R|z|-|x)$/.test(m[1]) ? [] : m[1].split('+').map((x) => tonAus(x, ton)).filter(Boolean);
    n = n.map((t) => { let o = t.o; while (midi({ ...t, o }) < tief) o++; while (midi({ ...t, o }) > hoch) o--; return { ...t, o }; }).filter((t, i, a) => a.findIndex((q) => midi(q) === midi(t)) === i); N.push(n.length ? { d, n, ...(m[3] ? { tri: true } : {}) } : { d, ...(m[3] ? { tri: true } : {}) }); ok++;
  }
  if (!ok) return null; for (let i = 0; i < N.length; i++) if (N[i].tri) { if (N[i + 1]?.tri && N[i + 2]?.tri && N[i].d === N[i + 1].d && N[i].d === N[i + 2].d) i += 2; else delete N[i].tri; }
  return passend(N, T);
}
function passend(N, T) {
  const o = []; let p = 0; for (const e of N) { const r = T - p; if (r < 0.26) break; if (klingt(e) > r + 1e-6) { o.push({ ...e, d: r, tri: undefined }); p = T; } else { o.push(e); p += klingt(e); } }
  const r = T - p; if (r > 1e-6) { const l = o.at(-1); if (l && !l.tri && r <= 2 && l.d + r <= 8) l.d += r; else for (const d of LAENGEN) { let q = T - o.reduce((s, e) => s + klingt(e), 0); while (q >= d - 1e-6) { o.push({ d }); q -= d; } } } return o.map(({ tri, ...e }) => (tri ? { ...e, tri } : e));
}

/* ---------- Akkorde ---------- */
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }, DE = { B: 'H', Bb: 'B', Eb: 'Es', Ab: 'As', Db: 'Des', Gb: 'Ges', 'F#': 'Fis', 'C#': 'Cis', 'G#': 'Gis', 'D#': 'Dis', 'A#': 'Ais' };
/* Englische Namen von der KI: Bb7, F#m, Gmaj7, Bdim */
export function akkEn(x) { const m = String(x || '').trim().match(/^([A-G])([#♯b♭]?)(.*)$/); if (!m) return null; const z = /[#♯]/.test(m[2]) ? 1 : m[2] ? -1 : 0, r = m[3].replace(/\/.*$/, ''), dim = /dim|°|ø|m7b5/.test(r), moll = !dim && /^(m(?!aj)|min|-)/.test(r), gr = /maj7|M7|Δ/.test(r), s = m[1] + (z > 0 ? '#' : z < 0 ? 'b' : ''); return { pc: (PC[m[1]] + z + 12) % 12, art: dim ? 'dim' : moll ? 'm' : '', sieben: gr ? 11 : /7|9|13/.test(r) ? 10 : 0, n: (DE[s] || s) + (dim ? 'dim' : moll ? 'm' : '') + (gr ? 'maj7' : /7|9|13/.test(r) ? '7' : '') }; }
const stufen = (a) => ({ 1: 0, 2: 2, 3: a.art ? 3 : 4, 4: 5, 5: a.art === 'dim' ? 6 : 7, 6: 9, 7: typeof a.sieben === 'number' && a.sieben ? a.sieben : 10, 8: 12, 9: 14, 10: a.art ? 15 : 16, 12: a.art === 'dim' ? 18 : 19 });
function musterAus(text, T) { const o = []; let p = 0; for (const w of String(text || '').split(/[\s,|]+/).filter(Boolean)) { const m = w.match(/^([\d+r-]+):(\d+(?:\.\d+)?)$/); if (!m) return null; const g = m[1] === 'r' ? [] : m[1].split('+').map((x) => x.match(/^(\d+)(-?)$/)).map((x) => x && +x[1] <= 12 && +x[1] !== 11 && [+x[1], !!x[2]]); if (g.some((x) => !x)) return null; o.push({ g, d: +m[2] }); p += +m[2]; } return Math.abs(p - T) < 1e-6 ? o : null; }

/* ---------- Stile, die ohne KI sicher klingen. Muster in Akkordstufen, eine Zeile je Taktlänge ---------- */
export const STILE = [
  ['swing', 'Swing', /swing|jazz/i, { 16: 'lauf', 12: 'lauf' }, { swing: 1 }], ['reggae', 'Reggae', /reg+ae|reag+e|ska\b/i, { 16: ['1:2 r:2 3+5+8:2 r:2 5-:2 r:2 3+5+8:2 r:2'] }], ['bossa', 'Bossa nova', /bossa|samba|latin/i, { 16: ['1:3 3+5+8:3 5-:2 5-:3 3+5+8:3 1:2', '1:3 3+5+8:3 5-:2 5-:2 3+5+8:4 1:2'] }],
  ['walzer', 'Walzer', /walzer|waltz/i, { 12: ['1:4 3+5:4 3+5:4', '5-:4 3+5:4 3+5:4'] }], ['boogie', 'Boogie', /boogie|blues|rock.?n/i, { 16: ['1+5:2 1+5:2 1+6:2 1+6:2 1+5:2 1+5:2 1+6:2 1+6:2'] }, { swing: 1 }], ['tango', 'Tango', /tango|habanera/i, { 16: ['1:3 5:1 8:2 5:2 1:3 5:1 8:2 5:2'], 8: ['1:3 5:1 8:2 5:2'] }],
  ['pop', 'Pop', /\bpop\b|rock/i, { 16: ['1:4 3+5+8:2 5:2 1:4 3+5+8:4'] }], ['ballade', 'Ballade', /ballade|film|romantisch|traurig|sanft|träum/i, { 16: ['1:2 5:2 8:2 10:2 8:4 5:4'], 12: ['1:2 5:2 8:2 10:2 8:2 5:2'] }], ['marsch', 'Marsch', /marsch|marsch|polka/i, { 16: ['1:4 3+5:4 5-:4 3+5:4'], 8: ['1:4 3+5:4'] }],
  ['ruhig', 'Melodie im Vordergrund', /melodie.*(vordergrund|schwerpunkt|betont|wichtig|fokus)|(vordergrund|schwerpunkt|fokus|betont).*melodie|ruhig|schlicht|einfach/i, { 16: ['1+5:8 5-+3:8'], 12: ['1+5:12'], 8: ['1+5:8'] }],
  ['gebrochen', 'Gebrochen', null, { 16: ['1:2 3:2 5:2 8:2 1:2 3:2 5:2 8:2'], 12: ['1:2 3:2 5:2 8:2 5:2 3:2'], 8: ['1:2 3:2 5:2 8:2'] }], ['alberti', 'Alberti-Bass', /alberti|klassisch|mozart/i, { 16: ['1:2 5:2 3:2 5:2 1:2 5:2 3:2 5:2'], 12: ['1:2 5:2 3:2 5:2 3:2 5:2'], 8: ['1:2 5:2 3:2 5:2'] }], ['schlag', 'Bass und Akkord', null, { 16: ['1:4 3+5:4 1:4 3+5:4'], 12: ['1:4 3+5:4 3+5:4'], 8: ['1:4 3+5:4'] }], ['block', 'Blockakkorde', null, { 16: ['1+3+5:8 1+3+5:8'], 12: ['1+3+5:12'], 8: ['1+3+5:8'] }],
];
export const stilAus = (text, T) => STILE.find((s) => s[2]?.test(text || '') && s[3][T]);
const ersatz = (T) => { const o = []; let r = T; while (r >= 4) { o.push(o.length ? '3+5:4' : '1:4'); r -= 4; } if (r) o.push(`r:${r}`); return [o.join(' ')]; };
/* Linke Hand aus Akkorden und Muster. Ergebnis: ein Array Noten je Takt. schluss: letzter Takt als langer Akkord */
export function linkeHand(A, muster, T, ton, schluss = true) {
  const M = muster === 'lauf' ? null : (Array.isArray(muster) ? muster : [muster]).map((m) => musterAus(m, T)).filter(Boolean), name = (m, a) => { const t = ausMidi(m, ton); if (a.art === '' && m % 12 === (a.pc + 4) % 12 && t.a < 0 && !vz(ton)[t.s]) return { s: (t.s + 6) % 7, o: t.s === 0 ? t.o - 1 : t.o, a: 1 }; return t; }, tief = (pc) => 36 + pc + (pc < 5 ? 12 : 0);
  if (M && !M.length) M.push(...ersatz(T).map((m) => musterAus(m, T)));
  return A.map((a, i) => {
    const b = tief(a.pc), S = stufen(a), h = (g, u) => b + S[g] - (u ? 12 : 0), Z = (m, d) => ({ n: m.map((x) => name(x, a)), d });
    if (schluss && i === A.length - 1) return LAENGEN.includes(T) ? [Z([b, b + S[5]], T)] : passend([Z([b, b + S[5]], 16)], T);
    if (!M) { const z = tief((A[i + 1] || A[0]).pc), nah = z > b + S[5] ? z - 1 : z + 1, V = [b, b + S[3], b + S[5]], n = Math.floor(T / 4), o = []; for (let k = 0; k < n; k++) o.push(Z([k === n - 1 && n > 2 ? nah : V[k % 3]], 4)); return passend(o, T); }
    return M[i % M.length].map((m) => (m.g.length ? Z([...new Set(m.g.map(([g, u]) => h(g, u && h(g, 1) >= 28)))].sort((x, y) => x - y), m.d) : { d: m.d }));
  });
}
/* Auf schweren Zeiten stehen lange Töne, die sich am Akkord reiben, einen Schritt daneben besser */
function glaette(B, A, T, ton) {
  const halb = T % 6 === 0 && T % 8 ? T / 2 : 8; return B.map((N, i) => { const a = A[i]; if (!a) return N; const S = stufen(a), K = [0, S[3], S[5]].map((h) => (a.pc + h) % 12); let p = 0; return N.map((e) => { const schwer = p % halb < 1e-6 && e.d >= 4 && !e.tri; p += klingt(e); if (!schwer || !e.n || e.n.length > 1) return e; const m = midi(e.n[0]), c = m % 12; if (K.includes(c) || !K.some((k) => [1, 11].includes((c - k + 12) % 12)) || c === (a.pc + 10) % 12) return e; const z = [1, -1, 2, -2].find((d) => K.includes((m + d + 12) % 12)); return z ? { ...e, n: [ausMidi(m + z, ton)] } : e; }); });
}

/* Kleine Modelle schreiben gern nur Viertel. Dann bekommen Takte aus lauter Vierteln einen lebendigeren Rhythmus mit denselben Tönen, im Wechsel wie ein Motiv */
function belebe(B, T, stil) {
  const E = B.flat().filter((e) => e.n), v = E.filter((e) => e.d === 4 && !e.tri).length; if (!E.length || v / E.length < 0.7) return B;
  const M = T === 16 ? (['swing', 'boogie', 'bossa', 'reggae'].includes(stil) ? [[4, 2, 6, 4], [2, 2, 8, 4], [4, 2, 6, 4], [6, 2, 4, 4]] : [[6, 2, 4, 4], [2, 2, 4, 8], [6, 2, 4, 4], [4, 4, 2, 6]]) : T === 12 ? [[6, 2, 4], [4, 2, 6], [6, 2, 4], [2, 2, 8]] : null; if (!M) return B;
  return B.map((N, i) => (N.length === T / 4 && N.every((e) => e.d === 4 && !e.tri) && i < B.length - 1 ? N.map((e, k) => ({ ...e, d: M[i % 4][k] })) : N));
}
/* Pausen nach dem Schlusston gehören noch zum Ton */
const ausklingen = (N) => { const o = N.map((e) => ({ ...e })); while (o.length > 1 && !o.at(-1).n && o.at(-2).n && !o.at(-2).tri) { const p = o.pop(); o.at(-1).d += p.d; } return o.length > 1 && !o.at(-1).n && !o.at(-2).n ? ausklingen([...o.slice(0, -2), { d: o.at(-1).d + o.at(-2).d }]) : o; };

/* ---------- Anfragen ---------- */
const tonName = (ton) => TONARTEN.find((t) => t[0] === ton)?.[1] || ton, REGELN = 'Baue auf einem einprägsamen Motiv von ein bis zwei Takten auf, wiederhole und variiere es. Überwiegend Tonschritte, nach einem Sprung in die Gegenrichtung. Akkordtöne auf den schweren Zeiten, abwechslungsreicher, aber spielbarer Rhythmus aus Achteln, Punktierten, Vierteln und Halben, nie nur Viertel, nach je vier Takten ein Atemzug, ein Höhepunkt im dritten Viertel. Durchdachte Harmonik mit klaren Schlüssen.';
const schrift = (T) => `Schreibweise der Noten: Tonname mit Oktave, Doppelpunkt, Länge in Sechzehnteln. C4:4 ist das mittlere C als Viertel, F#4:2 ein Achtel, Bb4:8 eine Halbe, E4+G4:4 ein Zweiklang, r:4 eine Pause. Englische Tonnamen. Jeder Takt ist ein Text und ergibt genau ${T}.`;
const mustertext = (T) => `"muster": Begleitrhythmus der linken Hand für einen oder zwei Takte im Wechsel, in Akkordstufen mit Länge: 1 Grundton, 3 Terz, 5 Quinte, 5- tiefe Quinte, 6, 7, 8 Oktave, 10. Je Takt genau ${T}. Beispiel: ["${(T === 12 ? '1:4 3+5:4 3+5:4' : T === 16 ? '1:4 3+5+8:4 5-:4 3+5+8:4' : ersatz(T)[0])}"].`;
const brauchbar = (L, T, ton) => (Array.isArray(L) ? L.map((x) => taktAus(x, T, ton, 57, 88)) : []);
const KI = { stufe: 'stark', max: 6500, warm: 0.8, frisch: true, system: 'Du bist ein erfahrener Komponist und Arrangeur für Klavier. Du schreibst eigene Musik und übernimmst keine bekannten geschützten Melodien.' };
/* Baut Melodie, Akkorde und Muster zu Takten beider Hände zusammen */
function baue(j, { T, ton, n, wunsch, ende = true }) {
  const A = (j.akkorde || []).map(akkEn).slice(0, n), st = stilAus(wunsch, T), mus = st ? st[3][T] : (j.muster || []).some((m) => musterAus(m, T)) ? j.muster.filter((m) => musterAus(m, T)) : ersatz(T); for (let i = 0; i < A.length; i++) A[i] ||= A[i - 1] || A.find(Boolean); let R = brauchbar(j.melodie, T, ton).slice(0, n); R = R.map((x, i) => x || (i % 2 ? R[i - 1] : null) || [{ d: T }]).map((x) => (x.length === 1 && !x[0].n ? passend([{ d: T }], T) : x)); R = belebe(glaette(R, A, T, ton), T, st?.[0]); if (ende && R.length) R[R.length - 1] = ausklingen(R.at(-1)); return { A, st, R, L: linkeHand(A, mus, T, ton, ende), swing: !!(st?.[4]?.swing || j.swing) };
}
export async function komponiere({ wunsch, ton, takt, n, haende = 2 }, abbruch) {
  const T0 = takt ? taktLaenge(takt) : 16, frei = `${ton ? `Tonart ${tonName(ton)}.` : 'Wähle eine passende Tonart.'} ${takt ? `Takt ${takt}.` : 'Takt 4/4.'}`, form = '{"titel":"","ton":"C oder Am","tempo":90,"swing":false,"akkorde":["C","Am"],"melodie":["C4:4 …"],"muster":["…"],"kurz":"ein Satz auf Deutsch, was das Stück ausmacht"}';
  const { json: j, anbieter } = await kiJson(`Komponiere ein kurzes, wirklich gutes Klavierstück mit genau ${n} Takten.\nWunsch: ${wunsch || 'frei, eingängig und warm'}\n${frei}\n${REGELN} Der letzte Takt endet auf dem Grundton.\n\n${schrift(T0)}\n"melodie": ${n} Takte für die rechte Hand, zwischen A3 und E6.\n"akkorde": ${n} Akkorde, einer je Takt, englisch: C, Am, F#m, Bb7, Gmaj7, Bdim.\n${mustertext(T0)}\n"ton": Dur wie "Eb", Moll wie "F#m".\nForm: ${form}`, { ...KI, signal: abbruch,
    kurz: `Komponiere ein gutes Klavierstück, ${Math.min(8, n)} Takte. Wunsch: ${(wunsch || 'eingängig').slice(0, 160)}. ${frei} Noten: Ton+Oktave:Sechzehntel, C4:4 = Viertel, r:4 = Pause, je Takt genau ${T0}. Muster in Akkordstufen, z. B. "1:4 3+5:4". Motiv wiederholen, Rhythmus mischen (Achtel, Punktierte, Halbe), Schluss auf Grundton. Nur JSON: ${form}`, form: (q) => brauchbar(q.melodie, T0, 'C').filter(Boolean).length >= Math.min(6, n * 0.6) && (q.akkorde || []).filter(akkEn).length >= Math.min(6, n * 0.6) });
  const wahl = TONARTEN.some((t) => t[0] === j.ton) ? j.ton : null, tn = ton || wahl || 'C', m = Math.min(n, j.akkorde.length, j.melodie.length), t = baue(j, { T: T0, ton: tn, n: m, wunsch });
  return { l: { id: uid(), t: String(j.titel || 'Neues Stück').slice(0, 80), wer: '', ton: tn, takt: takt || '4/4', tempo: Math.max(40, Math.min(220, +j.tempo || 90)), akk: Object.fromEntries(t.A.map((a, i) => [i, a.n])), ...(t.swing ? { swing: true } : {}), ki: anbieter, stimmen: [{ name: 'Rechte Hand', instr: 0, schl: 'treble', noten: fuege(t.R) }, ...(haende > 1 ? [{ name: 'Linke Hand', instr: 0, schl: 'bass', noten: fuege(t.L) }] : [])] }, kurz: String(j.kurz || ''), anbieter };
}
/* Dasselbe für Claude Pro: ein längerer Auftrag mit ausgeschriebener linker Hand. Die Antwort kommt Minuten später und geht durch ausPro */
const PROTAKTE = { '4/4': 16, '3/4': 12, '6/8': 12, '2/4': 8 };
export const proText = ({ wunsch, ton, takt, n }) => `Komponiere ein wirklich gutes Klavierstück mit genau ${n} Takten.
Wunsch des Nutzers: ${wunsch || 'frei, eingängig und warm'}
${ton ? `Tonart ${tonName(ton)}, also "ton":"${ton}".` : 'Wähle eine Tonart, die zum Wunsch passt.'} ${takt ? `Takt ${takt}.` : 'Wähle den Takt passend zum Wunsch.'}
Schreib eigene Musik und übernimm keine bekannte geschützte Melodie. Mittleres Niveau, mit zwei Händen bequem spielbar.

Geh so vor: Leg zuerst Form (zum Beispiel A A' B A''), Motiv und Harmonieplan fest. Schreib dann aus, prüf alle Takte und überarbeite den Entwurf einmal als strenger Lektor: Ist das Motiv einprägsam? Gibt es Spannung, einen Höhepunkt und einen echten Schluss? Klingt die linke Hand abwechslungsreich und passt sie zum Stil?
${REGELN}

Form der Antwort, nur dieses JSON: {"titel":"","ton":"","takt":"4/4","tempo":90,"swing":false,"akkorde":["C"],"melodie":["C5:4 …"],"links":["C3:4 …"],"kurz":"ein Satz auf Deutsch, was das Stück ausmacht"}
"ton": einer von ${TONARTEN.map((t) => t[0]).join(', ')}. "takt": 4/4 (16 Sechzehntel), 3/4 (12), 6/8 (12) oder 2/4 (8). "tempo": Viertel pro Minute, 40 bis 220.
"melodie" (rechte Hand, F3 bis C7), "links" (linke Hand, E1 bis C5) und "akkorde" haben je genau ${n} Einträge, einen pro Takt.
Noten: Tonname mit Oktave, Doppelpunkt, Länge in Sechzehnteln. C4:4 ist das mittlere C als Viertel, F#4:2 ein Achtel, Bb4:6 eine punktierte Viertel, E4+G4:4 ein Zweiklang, r:4 eine Pause. Erlaubte Längen: 16, 12, 8, 6, 4, 3, 2, 1.5, 1. Achteltriolen: drei Noten mit 2t. Englische Tonnamen, nur # und b. Jeder Takt ergibt genau seine Länge, kein Ton reicht über den Taktstrich.
Akkorde englisch: C, Am, F#m, Bb7, Gmaj7, Dm7, Bdim, Gsus4.`;
export function ausPro(text, { ton, takt, n = 16 }) {
  const j = alsJson(text), tk = PROTAKTE[j?.takt] ? j.takt : takt || '4/4', T = PROTAKTE[tk], tn = TONARTEN.some((t) => t[0] === j?.ton) ? j.ton : ton || 'C', M = Array.isArray(j?.melodie) ? j.melodie.slice(0, Math.max(n, 8)) : [], leer = () => passend([{ d: T }], T), R0 = M.map((x) => taktAus(x, T, tn, 53, 96));
  if (M.length < 4 || R0.filter(Boolean).length < M.length * 0.8) throw { msg: 'Claude hat keine lesbaren Noten geschickt. Starte es noch einmal.' };
  const A = M.map((_, i) => akkEn(j.akkorde?.[i])); A.forEach((a, i) => { A[i] ||= A[i - 1] || A.find(Boolean) || akkEn('C'); }); const E = linkeHand(A, ersatz(T), T, tn), L = M.map((_, i) => taktAus(j.links?.[i], T, tn, 28, 72) || E[i]);
  return { t: String(j.titel || 'Neues Stück').slice(0, 80), wer: '', ton: tn, takt: tk, tempo: Math.max(40, Math.min(220, +j.tempo || 90)), akk: Object.fromEntries(A.map((a, i) => [i, a.n])), ...(j.swing === true ? { swing: true } : {}), ki: 'Claude Pro', stimmen: [{ name: 'Rechte Hand', instr: 0, schl: 'treble', noten: fuege(R0.map((x) => x || leer())) }, { name: 'Linke Hand', instr: 0, schl: 'bass', noten: fuege(L) }] };
}
/* art: begleitung, weiter, umbau, stimme. a bis b sind Takte (b ausgeschlossen), n nur beim Weiterschreiben */
export async function ergaenze(l, { art, wunsch, a, b, n, instr = 48 }, abbruch) {
  const T = taktLaenge(l.takt), N = anzahlTakte(l), G = geruest(l, 1e-3 + Math.max(0, ...l.stimmen.map((s) => s.noten.reduce((x, e) => x + klingt(e), 0)))), leer = (i) => [{ d: G[i]?.l || T }], B = l.stimmen.map((s) => { const x = takteVon(s.noten, G); while (x.length < N) x.push(leer(x.length)); return x; }), mitZ = l.stimmen.some((s) => typeof s.zeile === 'number'), lk0 = mitZ ? l.stimmen.findIndex((s) => s.zeile === 1) : 1, lk = lk0 < 0 ? l.stimmen.length : lk0, weiter = art === 'weiter', m = weiter ? n : b - a, zeig = (v, x, y) => (B[v] || []).slice(x, y).map((t, i) => `${x + i + 1}: ${zuText(t)}`).join('\n'), kopf = `Stück „${l.t || 'ohne Titel'}“, ${tonName(l.ton)}, Takt ${l.takt}, ${l.tempo} bpm, ${N} Takte.`, W = `Wunsch: ${wunsch || 'passend zum Stück'}`;
  const ref = weiter ? `Bisher, rechte Hand:\n${zeig(0, Math.max(0, N - 12), N)}${B[lk] ? `\nLinke Hand:\n${zeig(lk, Math.max(0, N - 6), N)}` : ''}` : `Melodie, Takte ${a + 1} bis ${b}:\n${zeig(0, a, b)}${B[lk] && art !== 'begleitung' ? `\nLinke Hand:\n${zeig(lk, a, b)}` : ''}`, akko = `"akkorde": ${m} Akkorde, einer je Takt, englisch: C, Am, F#m, Bb7, Gmaj7.`, kurz = '"kurz":"ein Satz auf Deutsch, was du gemacht hast"';
  let auf, form, pruef;
  if (art === 'stimme') { auf = `Schreibe eine zusätzliche Stimme zu den Takten ${a + 1} bis ${b}, zwischen G3 und C6. Sie ergänzt die Melodie mit Gegenbewegung und längeren Tönen, füllt Pausen und verdeckt sie nicht.\n${schrift(T)}\n"melodie": genau ${m} Takte.`; form = `{"melodie":["…"],${kurz}}`; }
  else if (art === 'begleitung') { auf = `Finde eine Begleitung für die linke Hand. Die Melodie bleibt, wie sie ist.\n${akko} Sie passen zu den Melodietönen und haben klare Schlüsse.\n${mustertext(T)}`; form = `{"akkorde":["C"],"muster":["…"],"swing":false,${kurz}}`; }
  else { auf = `${weiter ? `Schreibe genau ${m} neue Takte, die nahtlos anschließen. Greife das Motiv auf, entwickle es weiter und schließe am Ende ab.` : `Gestalte die Takte ${a + 1} bis ${b} nach dem Wunsch um. Die Melodie soll wiedererkennbar bleiben.`} ${REGELN}\n${schrift(T)}\n"melodie": genau ${m} Takte rechte Hand, zwischen A3 und E6.\n${akko}\n${mustertext(T)}`; form = `{"melodie":["…"],"akkorde":["C"],"muster":["…"],"swing":false,${kurz}}`; }
  pruef = (q) => (art === 'begleitung' || brauchbar(q.melodie, T, l.ton).filter(Boolean).length >= m * 0.7) && (art === 'stimme' || (q.akkorde || []).filter(akkEn).length >= m * 0.7);
  const { json: j, anbieter } = await kiJson(`${kopf}\n${W}\n\n${schrift(T)}\n${ref}\n\nAufgabe: ${auf}\nForm: ${form}`, { ...KI, warm: art === 'begleitung' ? 0.5 : 0.8, signal: abbruch, form: pruef }), fuelle = (L) => { const o = L.slice(0, m); while (o.length < m) o.push(o[o.length % 4] || passend([{ d: T }], T)); return o; };
  while ((j.akkorde || []).length < m && j.akkorde?.length) j.akkorde.push(j.akkorde[j.akkorde.length % 4] || j.akkorde[0]);
  const t = art === 'stimme' ? { R: fuelle(brauchbar(j.melodie, T, l.ton).map((x) => x || passend([{ d: T }], T))) } : baue(j, { T, ton: l.ton, n: m, wunsch, ende: weiter || b >= N }); if (t.R && art !== 'begleitung') t.R = fuelle(t.R);
  const S = l.stimmen.map((s) => ({ ...s })), setz = (v, neu) => { const x = B[v]; S[v].noten = fuege(weiter ? [...x, ...neu] : [...x.slice(0, a), ...neu, ...x.slice(b)]); }, ab = weiter ? N : a;
  if (art === 'stimme') { const x = Array.from({ length: N }, (_, i) => leer(i)); x.splice(a, m, ...t.R); S.push({ name: 'Zusatzstimme', instr, schl: 'treble', noten: fuege(x) }); }
  else { if (art !== 'begleitung') setz(0, t.R); if (!S[lk]) { S.push({ name: 'Linke Hand', instr: 0, schl: 'bass', noten: [], ...(mitZ ? { zeile: 1 } : {}) }); B[lk] = Array.from({ length: N }, (_, i) => leer(i)); } setz(lk, t.L); if (weiter || mitZ) for (let v = 1; v < S.length; v++) if (v !== lk && (weiter || S[v].zeile === 1 || (art !== 'begleitung' && S[v].zeile === 0))) setz(v, Array.from({ length: m }, () => passend([{ d: T }], T))); }
  /* Neue Takte haben die übliche Länge, auch wo vorher ein kürzerer stand */
  const bau = l.bau && !weiter ? l.bau.map((x, i) => (i >= a && i < b ? { ...x, l: T } : x)) : l.bau;
  return { l: { ...l, ...(bau ? { bau } : {}), stimmen: S, akk: { ...l.akk, ...Object.fromEntries((t.A || []).map((x, i) => [ab + i, x.n])) }, ...(t.swing && (weiter || m >= N) ? { swing: true } : {}) }, von: ab, bis: ab + m, kurz: String(j.kurz || ''), anbieter };
}

/* ---------- Hörbare Vorschau ---------- */
export function Hoerprobe({ l }) {
  const r = useRef(), S = useRef({}), [an, sa] = useState(false), stopp = () => { S.current.nr = (S.current.nr || 0) + 1; S.current.stopp?.(); S.current.stopp = null; r.current?.querySelectorAll('.spielt').forEach((e) => e.classList.remove('spielt')); sa(false); };
  useEffect(() => { let da = true; abcjs().then((A) => { if (!da || !r.current) return; const b = r.current.clientWidth, o = S.current.o = zuAbc({ ...l, t: '', wer: '' }, { proZeile: b > 620 ? 4 : b > 420 ? 3 : 2 }); S.current.v = A.renderAbc(r.current, o.abc, { responsive: 'resize', staffwidth: Math.max(300, b - 8), paddingtop: 0, paddingbottom: 0, paddingleft: 0, paddingright: 0, add_classes: true, format: { gchordfont: 'Onest 15 bold' } })[0]; }).catch(() => {}); return () => { da = false; stopp(); }; }, [l]);
  const los = async () => { if (an) return stopp(); sa(true); const nr = S.current.nr = (S.current.nr || 0) + 1; try { audio(); S.current.stopp = await liedSpielen(l, { gilt: () => S.current.nr === nr, v: S.current.v, o: S.current.o, beiNote: (e) => { r.current?.querySelectorAll('.spielt').forEach((q) => q.classList.remove('spielt')); if (!e) return stopp(); e.elements.flat().forEach((q) => q.classList?.add('spielt')); } }); } catch (e) { toast(e?.msg || 'Das Abspielen hat nicht geklappt.', { art: 'warn' }); stopp(); } };
  return html`<div class="noten vorsch probe" ref=${r}></div><div><${Knopf} i=${an ? 'square' : 'play'} onClick=${los}>${an ? 'Stopp' : 'Anhören'}<//></div>`;
}

/* ---------- Fenster ---------- */
const WUENSCHE = ['Swing', 'Reggae', 'Bossa nova', 'Walzer', 'Ballade', 'Boogie', 'Tango', 'Filmmusik', 'Melodie im Vordergrund', 'Leicht zu spielen'];
function Wunsch({ w, tun }) {
  const hat = (x) => w.toLowerCase().includes(x.toLowerCase()), um = (x) => tun(hat(x) ? w.replace(new RegExp(`(,\\s*)?${x}`, 'i'), '').replace(/^,\s*/, '').trim() : [w.trim(), x].filter(Boolean).join(', '));
  return html`<${Feld} name="Anweisung an die KI"><textarea rows="2" maxlength="400" placeholder="z. B. Swing, Schwerpunkt auf der Melodie, am Ende ruhiger" value=${w} onInput=${(e) => tun(e.target.value)}></textarea><//><div class="reihe">${WUENSCHE.map((x) => html`<button type="button" class="chip" key=${x} aria-pressed=${hat(x)} onClick=${() => um(x)}>${x}</button>`)}</div>`;
}
const useKi = () => { const [laeuft, sl] = useState(false), c = useRef(); useEffect(() => () => c.current?.abort(), []); return { laeuft, halt: () => c.current?.abort(), los: async (f) => { c.current = new AbortController(); sl(true); try { return await f(c.current.signal); } catch (e) { if (e?.code !== 'abgebrochen') toast(e?.msg || 'Das hat nicht geklappt.', { art: 'warn', ms: 7000 }); return null; } finally { sl(false); } } }; };
const Denkt = ({ halt }) => html`<div class="reihe zw" role="status"><p class="mittel">Komponiert …</p><${Knopf} art="still" onClick=${halt}>Abbrechen<//></div><p class="leise klein">Das dauert meist 10 bis 40 Sekunden.</p>`;
export const neuMitKi = () => dialog('Mit KI komponieren', Neu, { class: 'breitf musik' });
function Neu({ zu }) {
  const [w, sw] = useState(''), [f, sf] = useState({ ton: '', takt: '', n: 16 }), [e, se] = useState(null), K = useKi(), st = usePro(), [wer, swer] = useState('edu'), [sicher, ssi] = useState(false), pro = !!st && wer === 'pro', los = async () => { const takt = f.takt || (/walzer|waltz/i.test(w) ? '3/4' : ''), r = await K.los((s) => komponiere({ ...f, takt, wunsch: w }, s)); if (r) se(r); };
  if (K.laeuft) return html`<${Denkt} halt=${K.halt} />`;
  if (e) return html`<h4>${e.l.t}</h4><p class="leise">${[tonName(e.l.ton), e.l.takt, `${e.l.tempo} bpm`, pl(anzahlTakte(e.l), 'Takt', 'Takte')].join(', ')}${e.kurz ? `. ${e.kurz}` : ''}</p><${Hoerprobe} l=${e.l} /><div class="finfuss"><${Knopf} art="haupt-k" i="check" onClick=${() => zu(e.l)}>Übernehmen<//><${Knopf} i="refresh-cw" onClick=${los}>Noch ein Versuch<//><${Knopf} art="still" onClick=${() => se(null)}>Anweisung ändern<//></div>`;
  if (sicher && pro) return html`<h4>Mit Claude Pro starten?</h4><${ProFrage} st=${st} zurueck=${() => ssi(false)} los=${() => proStart({ art: 'stueck', t: w.trim().slice(0, 60) || 'Neues Klavierstück', text: proText({ ...f, wunsch: w }), p: { ton: f.ton, takt: f.takt, n: f.n } })} fertig=${() => { zu(); toast('Claude komponiert jetzt. Das Stück erscheint bei deinen Noten, sobald es fertig ist.', { ms: 7000 }); globalThis.tagwerk.gehe('musik', 'noten'); }} />`;
  return html`<${Wunsch} w=${w} tun=${sw} /><div class="formular"><${Feld} name="Tonart"><${Wahl} value=${f.ton} onChange=${(q) => sf({ ...f, ton: q.target.value })} optionen=${[['', 'KI entscheidet'], ...TONARTEN]} /><//><${Feld} name="Takt"><${Wahl} value=${f.takt} onChange=${(q) => sf({ ...f, takt: q.target.value })} optionen=${[['', 'Passend'], '4/4', '3/4', '6/8', '2/4']} /><//><${Feld} name="Länge"><${Wahl} value=${f.n} onChange=${(q) => sf({ ...f, n: +q.target.value })} optionen=${[8, 16, 24, 32, ...(pro ? [48, 64] : [])].map((n) => [n, `${n} Takte`])} /><//></div>${st && html`<${ProWahl} frage="Wer soll komponieren?" wer=${wer} tun=${(q) => { swer(q); if (q === 'edu' && f.n > 32) sf({ ...f, n: 32 }); }} />`}<div class="finfuss"><${Knopf} art="haupt-k" i=${pro ? '' : 'sparkles'} onClick=${pro ? () => ssi(true) : los}>${pro ? 'Weiter' : 'Komponieren'}<//></div>`;
}
const ARTEN = [['begleitung', 'Begleitung'], ['weiter', 'Weiterschreiben'], ['umbau', 'Umgestalten'], ['stimme', 'Neue Stimme']], WAS = { begleitung: 'Die Melodie bleibt, die linke Hand wird neu geschrieben.', weiter: 'Hängt neue Takte an, die zum Stück passen.', umbau: 'Schreibt Melodie und Begleitung in den gewählten Takten um.', stimme: 'Fügt ein weiteres Instrument dazu.' };
/* ok(neues Lied) wird erst nach dem Übernehmen gerufen */
export function KiDialog({ zu, l, takt = 0, ok }) {
  const N = anzahlTakte(l), leer = !l.stimmen[0].noten.length, a0 = N > 24 ? Math.max(0, Math.min(N - 8, takt)) : 0, [art, s] = useState(l.stimmen.length < 2 ? 'begleitung' : 'weiter'), [w, sw] = useState(''), [f, sf] = useState({ a: a0 + 1, b: N > 24 ? a0 + 8 : N, n: 8, instr: 48 }), [e, se] = useState(null), K = useKi(), P = (x, y) => Math.max(1, Math.min(N, Math.round(+x) || y));
  const a = P(f.a, 1), b = Math.min(a + 31, Math.max(a, P(f.b, N))), los = async () => { const r = await K.los((q) => ergaenze(l, { ...f, art, wunsch: w, a: a - 1, b }, q)); if (r) se(r); };
  if (leer) return html`<p>In diesem Stück stehen noch keine Noten. Lass dir ein neues komponieren oder gib zuerst eine Melodie ein.</p><div class="reihe"><${Knopf} art="haupt-k" i="sparkles" onClick=${async () => { const x = await neuMitKi(); if (x) { ok({ ...x, id: l.id, t: l.t || x.t }); zu(); } }}>Komponieren lassen<//></div>`;
  if (K.laeuft) return html`<${Denkt} halt=${K.halt} />`;
  if (e) return html`<p class="leise">Takt ${e.von + 1} bis ${e.bis}${e.kurz ? `. ${e.kurz}` : ''}</p><${Hoerprobe} l=${ausschnitt(e.l, e.von, e.bis)} /><div class="finfuss"><${Knopf} art="haupt-k" i="check" onClick=${() => { ok(e.l); zu(); }}>Übernehmen<//><${Knopf} i="refresh-cw" onClick=${los}>Noch ein Versuch<//><${Knopf} art="still" onClick=${() => se(null)}>Anweisung ändern<//></div>`;
  return html`<${Segment} name="Was" wert=${art} tun=${s} optionen=${l.stimmen.length > 3 ? ARTEN.slice(0, 3) : ARTEN} /><p class="leise">${WAS[art]}</p><${Wunsch} w=${w} tun=${sw} />
    <div class="formular">${art === 'weiter' ? html`<${Feld} name="Wie viel?"><${Wahl} value=${f.n} onChange=${(q) => sf({ ...f, n: +q.target.value })} optionen=${[[4, '4 Takte'], [8, '8 Takte'], [16, '16 Takte']]} /><//>` : html`<${Feld} name="Von Takt"><input inputmode="numeric" value=${f.a} onInput=${(q) => sf({ ...f, a: q.target.value })} /><//><${Feld} name="bis Takt" hinweis=${`Das Stück hat ${N}, höchstens 32 auf einmal`}><input inputmode="numeric" value=${f.b} onInput=${(q) => sf({ ...f, b: q.target.value })} /><//>`}${art === 'stimme' && html`<${Feld} name="Instrument"><${Wahl} value=${f.instr} onChange=${(q) => sf({ ...f, instr: +q.target.value })} optionen=${[[48, 'Streicher'], [73, 'Flöte'], [40, 'Violine'], [42, 'Cello'], [71, 'Klarinette'], [65, 'Saxofon'], [0, 'Klavier']]} /><//>`}</div>
    <div class="finfuss"><${Knopf} art="haupt-k" i="sparkles" onClick=${los}>Los<//></div>${art !== 'weiter' && art !== 'stimme' && l.stimmen[1]?.noten.length > 0 && html`<p class="leise klein">Die linke Hand wird in diesen Takten ersetzt. Du hörst das Ergebnis vorher und kannst es danach rückgängig machen.</p>`}`;
}
