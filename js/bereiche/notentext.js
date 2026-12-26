/* Eingelesene Noten als Text für die KI und zurück. Ein Takt einer Stimme ist eine Zeile, zum Beispiel
   C4+E4:4{p,(,^"rit."} F#4:2{stac} r:2 — Töne mit Oktave, Länge in Sechzehnteln, in Klammern alles, was an der Note steht. SCHRIFT erklärt es der KI */
import { geruest, klingt, midi, takteVon, fuege, taktLaenge, taktNr, TONARTEN } from './noten.js';
const ST = 'CDEFGAB', ART = ['stac', 'stcm', 'akz', 'marc', 'ten', 'ferm', 'arp', 'tr', 'mord', 'prall', 'dopp', 'trem', 'atem'], DYN = ['pppp', 'ppp', 'pp', 'p', 'mp', 'mf', 'f', 'ff', 'fff', 'ffff', 'sfz', 'sf', 'fz', 'fp', 'sfp', 'rf', 'rfz', 'sffz', 'ffz'], SCHL = ['treble', 'bass', 'alto', 'tenor', 'treble-8', 'treble+8', 'bass-8'];
export const SCHRIFT = `Schreibweise: Jeder Takt einer Stimme ist eine Folge von Einträgen, durch Leerzeichen getrennt: TÖNE:LÄNGE{ZEICHEN}.
TÖNE: englische Namen mit Vorzeichen und Oktave, C4 ist das eingestrichene C, Akkorde mit +, zum Beispiel Eb3+G3+Bb3. Vorzeichen stehen immer da, auch wenn sie aus der Tonart kommen: In D-Dur heißt der Ton F#4. ## und bb sind doppelt. r ist eine Pause, x eine Lücke ohne gedruckte Pause, R eine ganztaktige Pause.
LÄNGE: in Sechzehnteln, 4 ist eine Viertel, 6 eine punktierte Viertel, 0.5 ein Zweiunddreißigstel. N-tolen: 2(3/2) ist ein Achtel einer Triole (3 statt 2), 1(6/4) ein Sechzehntel einer Sextole.
ZEICHEN, durch Komma getrennt, dürfen fehlen: ~ Haltebogen zur nächsten Note, ( Bogen beginnt, ) Bogen endet, Dynamik wie pp mf sfz, <( <) Crescendo-Gabel von und bis, >( >) Decrescendo-Gabel, ped Pedal treten, *ped Pedal lösen, ^"rit." Text darüber, _"dolce" Text darunter, T=96 neues Tempo in Vierteln, S=bass neuer Schlüssel ab hier (treble, bass, alto, tenor), v[D5:1] Vorschlagsnoten davor, dazu ${ART.join(' ')} (staccato, Keil, Akzent, marcato, tenuto, Fermate, Arpeggio, Triller, Mordent, Praller, Doppelschlag, Tremolo, Atemzeichen).
Die Längen eines Takts müssen in jeder Stimme genau die Taktlänge ergeben.`;
const tonText = (t) => ST[t.s] + (t.a > 0 ? '#'.repeat(t.a) : 'b'.repeat(-(t.a || 0))) + t.o, zahl = (x) => String(Math.round(x * 1e4) / 1e4), txt = (s) => `"${String(s).replace(/["\n]/g, '')}"`;
export function eintrag(e) {
  const z = []; if (e.schl) z.push(`S=${e.schl}`); if (e.tp) z.push(`T=${e.tp}`); if (e.vor?.length) z.push(`v[${e.vor.map((g) => `${g.n.map(tonText).join('+')}:${zahl(g.d)}`).join(' ')}]`); if (e.dyn) z.push(e.dyn); for (const g of e.gab || []) z.push(g); for (const a of e.art || []) z.push(a); for (let i = 0; i < (e.bz || 0); i++) z.push(')'); for (let i = 0; i < (e.ba || 0); i++) z.push('('); if (e.bogen || e._t) z.push('~'); for (const p of e.ped || []) z.push(p === 'an' ? 'ped' : '*ped'); if (e.txo) z.push(`^${txt(e.txo)}`); if (e.txt) z.push(`_${txt(e.txt)}`);
  return `${e.n?.length ? [...e.n].sort((a, b) => midi(a) - midi(b)).map(tonText).join('+') : e.x ? 'x' : e.g ? 'R' : 'r'}:${zahl(e.d)}${e.tup ? `(${e.tup[0]}/${e.tup[1]})` : e.tri ? '(3/2)' : ''}${z.length ? `{${z.join(',')}}` : ''}`;
}
const tonAus = (x) => { const m = x.match(/^([A-Ga-g])(##|bb|#|b|x|♯|♭)?(-?\d)$/); if (!m) throw { msg: `„${x}“ ist kein Ton` }; const t = { s: ST.indexOf(m[1].toUpperCase()), o: +m[3], a: { '##': 2, x: 2, '#': 1, '♯': 1, b: -1, '♭': -1, bb: -2 }[m[2]] || 0 }, k = midi(t); if (k < 21 || k > 108) throw { msg: `„${x}“ liegt außerhalb des Klaviers` }; return t; };
/* An einem Zeichen trennen, aber nicht in Anführungszeichen oder Klammern */
function trenne(s, r) { const o = []; let q = '', zu = 0, an = false; for (const c of s) { if (c === '"') an = !an; else if (!an && (c === '{' || c === '[')) zu++; else if (!an && (c === '}' || c === ']')) zu--; if (!an && !zu && r.test(c)) { if (q) o.push(q); q = ''; } else q += c; } if (q) o.push(q); return o; }
export function eintragAus(w) {
  const m = w.match(/^([^:{]+):(\d+(?:\.\d+)?)(?:\((\d+)\/(\d+)\))?(?:\{(.*)\})?$/s); if (!m) throw { msg: `„${w.slice(0, 40)}“ ist kein gültiger Eintrag` }; const e = { d: +m[2] }; if (!(e.d > 0 && e.d <= 64)) throw { msg: `„${w.slice(0, 40)}“ hat keine gültige Länge` }; if (m[3]) e.tup = [+m[3], +m[4]];
  if (m[1] === 'x') e.x = 1; else if (m[1] === 'R') e.g = 1; else if (m[1] !== 'r') { e.n = m[1].split('+').map(tonAus); e.n = e.n.filter((t, i) => e.n.findIndex((q) => midi(q) === midi(t)) === i); }
  const dazu = (k, v) => { (e[k] ||= []).push(v); }; for (const z0 of trenne(m[5] || '', /,/)) {
    const z = z0.trim(), t = z.match(/^([\^_])"(.*)"$/s); if (!z) continue; if (t) e[t[1] === '^' ? 'txo' : 'txt'] = t[2].slice(0, 120); else if (z === '~') e.bogen = true; else if (z === '(') e.ba = (e.ba || 0) + 1; else if (z === ')') e.bz = (e.bz || 0) + 1; else if (/^[<>][()]$/.test(z)) dazu('gab', z); else if (z === 'ped') dazu('ped', 'an'); else if (z === '*ped') dazu('ped', 'aus'); else if (ART.includes(z)) dazu('art', z); else if (DYN.includes(z)) e.dyn = z; else if (/^T=\d{2,3}$/.test(z)) e.tp = Math.max(20, Math.min(300, +z.slice(2))); else if (z.startsWith('S=') && SCHL.includes(z.slice(2))) e.schl = z.slice(2);
    else if (/^v\[.*\]$/.test(z)) e.vor = z.slice(2, -1).trim().split(/\s+/).map((g) => { const [n, d] = g.split(':'); return { n: n.split('+').map(tonAus), d: +d || 1 }; }); else throw { msg: `Das Zeichen „${z.slice(0, 30)}“ gibt es nicht` };
  }
  if (!e.n) { delete e.bogen; delete e.vor; } return e;
}
/* Ein Takt Text → Einträge, genau T Sechzehntel lang. Wirft { msg }, wenn etwas nicht passt */
export function taktAus(text, T) { const N = trenne(String(text || '').trim(), /\s/).map(eintragAus), s = N.reduce((a, e) => a + klingt(e), 0); if (!N.length) throw { msg: 'Der Takt ist leer' }; if (Math.abs(s - T) > 0.02) throw { msg: `Die Längen ergeben ${zahl(s)} statt ${zahl(T)}` }; return N; }

/* ---------- Ganze Stücke ---------- */
/* Namen der Stimmen: R1 und R2 rechte Hand, L1 linke, sonst Z1, Z2 je Notenzeile. Dahinter, die wievielte Stimme der Zeile es ist */
export function namen(l) { const paar = l.stimmen.length === 2 && l.stimmen.every((s) => s.zeile === undefined) || Math.max(...l.stimmen.map((s) => s.zeile ?? 9)) === 1, je = new Map(); return l.stimmen.map((s, i) => { const z = s.zeile ?? i, k = (je.get(z) || 0) + 1; je.set(z, k); return paar ? `${'RL'[z]}${k}` : `Z${z + 1}${'abcd'[k - 1]}`; }); }
const lang = (l) => Math.max(0, ...l.stimmen.map((s) => s.noten.reduce((x, e) => x + klingt(e), 0)));
export const zerlegt = (l) => { const G = geruest(l, lang(l)); return { G, B: l.stimmen.map((s) => { const T = takteVon(s.noten, G); while (T.length < G.length) T.push([{ d: G[T.length].l, x: 1 }]); return T; }) }; };
const BAU = { ta: 'Takt ab hier', ton: 'Tonart ab hier', li: 'links', re: 'rechts', v: 'Klammer', ve: 'Klammer endet' };
/* von bis (ausgeschlossen) begrenzt auf einen Teil. Stimmen, die im Takt schweigen, fehlen. Gezählt wird wie auf dem Blatt, ein Auftakt ist Takt 0. Der erste gezeigte Takt nennt, was gerade gilt */
export function alsText(l, von = 0, bis = 1e9) {
  const { G, B } = zerlegt(l), N = namen(l), o = []; let T = taktLaenge(l.takt), ta = l.takt, ton = l.ton; for (let t = 0; t < G.length && t < bis; t++) { const b = G[t].b; if (b.ta) T = taktLaenge(ta = b.ta); if (b.ton) ton = b.ton; if (t < von) continue; const z = [...(t === von && von ? [`es gilt ${ta}`, `Tonart ${ton}`] : []), ...Object.entries(BAU).filter(([k]) => b[k]).map(([k, n]) => `${n} ${b[k] === 1 ? '' : b[k]}`.trim())]; if (G[t].l !== T) z.push(`Länge ${zahl(G[t].l)} statt ${zahl(T)}`); o.push(`Takt ${taktNr(l, t)}${z.length ? ` [${z.join(', ')}]` : ''}`); B.forEach((q, i) => { const M = q[t] || []; if (M.some((e) => !e.x || e.ped || e.txt || e.txo || e.dyn || e.gab)) o.push(`${N[i]}| ${M.map(eintrag).join(' ')}`); }); } return o.join('\n');
}
/* Kurzer Fingerabdruck, um zu merken, ob sich ein Takt seit dem Auftrag geändert hat */
export const abdruck = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.codePointAt(0), 16777619); return (h >>> 0).toString(36); };
export const taktText = (Z, vi, t) => (Z.B[vi]?.[t] || []).map(eintrag).join(' ');
/* Eine weitere Stimme in einer vorhandenen Zeile anlegen, zum Beispiel R2. Ändert N, S und B, gibt ihre Nummer zurück */
function stimmeDazu(k, N, S, B, laengen) { const m = k.match(/^([RLZ]\d*)([1-4a-d])$/), vor = m ? N.findIndex((n) => n.startsWith(m[1]) && n.length === k.length) : -1; if (vor < 0 || S.length > 7) throw { msg: `Die Stimme „${k}“ gibt es nicht` }; N.push(k); S.push({ name: `${S[vor].name || 'Stimme'}, 2. Stimme`, instr: S[vor].instr || 0, schl: S[vor].schl, zeile: S[vor].zeile ?? vor, noten: [] }); if (S[vor].zeile === undefined) S.forEach((s, j) => { s.zeile ??= j; }); B.push(laengen.map((d) => [{ d, x: 1 }])); return S.length - 1; }
/* L: [{ t Takt ab 0, neu: { R1: 'Text' }, bau: { … }, lang }]. Gibt { l, alt: [{ neu, bau, lang }] } zurück, alt macht jede Änderung wieder rückgängig. Wirft bei der ersten falschen */
export function setzeTakte(l, L) {
  const Z = zerlegt(l), S = l.stimmen.map((s) => ({ ...s })), B = Z.B.map((q) => [...q]), alt = [], N = namen(l); let bau = l.bau ? l.bau.map((b) => ({ ...b })) : null; const sichern = () => (bau ||= Z.G.map((g, i) => ({ ...(i === 0 || g.b.ta ? {} : {}), l: g.l })));
  for (const { t, neu = {}, bau: b, lang: la } of L) {
    if (!(t >= 0 && t < Z.G.length)) throw { msg: 'Diesen Takt gibt es nicht' }; const T = la || (bau?.[t]?.l ?? Z.G[t].l), a = { t, neu: {} };
    for (const [k, w] of Object.entries(neu)) {
      let i = N.indexOf(k); if (i < 0) i = stimmeDazu(k, N, S, B, Z.G.map((g, q) => bau?.[q]?.l ?? g.l));
      a.neu[k] = B[i][t].map(eintrag).join(' ') || `x:${zahl(T)}`; B[i][t] = taktAus(w, T);
    }
    if (la && Math.abs(la - (bau?.[t]?.l ?? Z.G[t].l)) > 1e-6) { sichern(); a.lang = bau[t].l; bau[t].l = la; B.forEach((q, i) => { if (N[i] in neu) return; if (q[t].every((e) => e.x)) q[t] = [{ d: la, x: 1 }]; else throw { msg: 'Bei einer neuen Taktlänge fehlen die übrigen Stimmen' }; }); }
    if (b && Object.keys(b).length) { sichern(); a.bau = {}; for (const k of ['ta', 'ton', 'li', 're', 'v', 've']) if (k in b) { a.bau[k] = bau[t][k] ?? null; if (b[k] === null || b[k] === '') delete bau[t][k]; else bau[t][k] = b[k]; } }
    alt.push(a);
  }
  return { l: { ...l, ...(bau ? { bau } : {}), stimmen: S.map((s, i) => ({ ...s, noten: fuege(B[i]) })) }, alt };
}
/* Angaben der KI zum Taktgerüst prüfen. Deutsche Tonnamen wie H oder Es kommen vor */
const TA = /^([1-9]|1\d|2\d)\/(1|2|4|8|16|32)$/, DT = { H: 'B', Hm: 'Bm', hm: 'Bm', h: 'Bm', Es: 'Eb', As: 'Ab', Des: 'Db', Ges: 'Gb', Ces: 'Cb', Fis: 'F#', Cis: 'C#' };
export const tonartAus = (s) => { const t = String(s || '').trim(), k = DT[t] || t; return TONARTEN.some((x) => x[0] === k) ? k : ''; };
export function bauAus(b) {
  const o = {}; for (const [k, v] of Object.entries(b && typeof b === 'object' ? b : {})) {
    if (!['ta', 'ton', 'li', 're', 'v', 've'].includes(k)) continue; if (v === null || v === '') { o[k] = null; continue; }
    const w = k === 'ta' ? (TA.test(v) ? v : 0) : k === 'ton' ? tonartAus(v) : k === 'li' ? (v === '|:' ? v : 0) : k === 're' ? ([':|', '||', '|]'].includes(v) ? v : 0) : k === 'v' ? (/^\d(\s*[,.-]\s*\d)*\.?$/.test(String(v)) ? String(v) : 0) : v ? 1 : 0; if (!w) throw { msg: `„${k}: ${String(v).slice(0, 12)}“ gibt es nicht` }; o[k] = w;
  } return o;
}
/* Ganze Takte einsetzen, die beim Einlesen fehlen. T: [{ neu: { R1: 'Text' }, lang }], sys: Notenzeile im Original */
export function setzeEin(l, t, T, sys) {
  const { G, B } = zerlegt(l), N = namen(l), S = l.stimmen.map((s) => ({ ...s })); for (const x of T) for (const k of Object.keys(x.neu || {})) if (!N.includes(k)) stimmeDazu(k, N, S, B, G.map((g) => g.l));
  const norm = taktLaenge([...G.slice(0, t)].reverse().find((g) => g.b.ta)?.b.ta || l.takt), bau = l.bau ? l.bau.map((b) => ({ ...b })) : G.map((g) => ({ l: g.l })), L = T.map((x) => { const la = +x.lang || norm; return { la, V: N.map((n) => (x.neu?.[n] ? taktAus(x.neu[n], la) : [{ d: la, x: 1 }])) }; });
  if (!L.length || !(t >= 0 && t <= G.length)) throw { msg: 'Diese Stelle gibt es nicht' }; bau.splice(t, 0, ...L.map((x) => ({ l: x.la, ...(sys !== undefined ? { sys } : {}) }))); return { ...l, bau, stimmen: S.map((s, i) => { const Q = [...B[i]]; Q.splice(t, 0, ...L.map((x) => x.V[i])); return { ...s, noten: fuege(Q) }; }) };
}
export function nimmRaus(l, t, n) { const { G, B } = zerlegt(l), bau = l.bau ? l.bau.map((b) => ({ ...b })) : G.map((g) => ({ l: g.l })); bau.splice(t, n); return { ...l, bau, stimmen: l.stimmen.map((s, i) => { const Q = [...B[i]]; Q.splice(t, n); return { ...s, noten: fuege(Q) }; }) }; }
