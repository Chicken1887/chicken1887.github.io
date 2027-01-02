/* Schach: Partien von Chess.com holen, mit Stockfish auf dem Gerät bewerten, Züge einordnen, Fehler und Muster finden.
   Einordnung nach den veröffentlichten Regeln von Chess.com (Expected Points: Verlust an erwarteten Punkten je Zug).
   Nicht veröffentlicht sind die genaue Umrechnung je Wertungszahl und die Schwellen für Brillant und Großartig, hier stehen eigene Annahmen. */
import { Chess } from '../lib/schach/chess.js';
export { Chess };

/* ---------- Kategorien ---------- */
export const KAT = {
  B: ['Brillant', '!!', '#12908a', 'Bester oder fast bester Zug, der eine Figur opfert, ohne schon vorher klar zu gewinnen'],
  G: ['Großartig', '!', '#3f6fb5', 'Der einzige gute Zug an einer wichtigen Stelle'],
  b: ['Bester Zug', '★', '#4d8a3a', 'Die erste Wahl von Stockfish'],
  a: ['Ausgezeichnet', '✓', '#5f9a4c', 'Fast so gut wie der beste Zug, höchstens 2 % verschenkt'],
  g: ['Gut', '·', '#7e9a63', 'Ordentlich, 2 bis 5 % verschenkt'],
  t: ['Theorie', '≡', '#97744f', 'Bekannter Eröffnungszug'],
  z: ['Erzwungen', '→', '#7d8790', 'Der einzige erlaubte Zug'],
  k: ['Knifflig', '~', '#8a63ad', 'Nicht der beste Zug, aber ein Opfer, das der Gegner erst widerlegen muss'],
  u: ['Ungenauigkeit', '?!', '#c79a1c', '5 bis 10 % verschenkt'],
  f: ['Fehler', '?', '#d0742a', '10 bis 20 % verschenkt'],
  v: ['Verpasst', '×', '#cf5a4a', 'Fehler des Gegners nicht genutzt, der Gewinn ist weg'],
  p: ['Patzer', '??', '#b3302a', 'Mehr als 20 % verschenkt'],
};
export const REIHE = Object.keys(KAT), FEHLER = 'fvp';

/* ---------- Bewertung in Punkte ---------- */
const MAX = 1500, W = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
/* Gewinnaussicht 0 bis 1. Grundkurve von Lichess, für schwächere Spieler flacher, weil Vorteile dort seltener verwertet werden */
export const steil = (elo) => 0.00368208 * Math.min(1.1, Math.max(0.65, 0.65 + (0.35 * ((elo || 1200) - 400)) / 1900));
export const punkte = (cp, k = 0.00368208) => 1 / (1 + Math.exp(-k * Math.max(-MAX, Math.min(MAX, cp))));
export const MATT = 100000;                              // Bewertungen ab 90000: Matt in (100000 - |x|) Zügen
export const alsText = (cp) => (Math.abs(cp) > 90000 ? (Math.abs(cp) === MATT ? '#' : `${cp < 0 ? '-' : ''}M${MATT - Math.abs(cp)}`) : `${cp > 0 ? '+' : cp < 0 ? '−' : ''}${(Math.abs(cp) / 100).toFixed(1).replace('.', ',')}`);
/* Genauigkeit: Chess.com hält die Formel geheim. Nachgemessen an echten Partien, die dort bewertet wurden (Dezember 2026, 163 Partien von Spielern zwischen 300 und 3300):
   Am besten passt der einfache Schnitt der Zugwerte von Lichess, gestreckt auf die Skala von Chess.com. Pro Partie bleiben im Schnitt 3 bis 5 Punkte Abstand, mit der Formel von Lichess waren es 6 bis 8 */
const genauZug = (v) => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * v * 100) - 3.1669 + 1)), strecke = (m) => Math.max(0, Math.min(100, 2.01 * m - 100.3));
export const FORMEL = 3;                                 // Fassung der Formel, steht als gf an jeder Partie. Ohne gf ist acc noch mit der alten gerechnet
export function genauigkeit(ev) {
  const w = [15, ...ev.slice(1)].map((c) => punkte(c));
  return [0, 1].map((s) => { let n = 0, z = 0; for (let i = s; i < w.length - 1; i += 2) { z += genauZug(Math.max(0, s ? w[i + 1] - w[i] : w[i] - w[i + 1])); n++; } return n ? Math.round(strecke(z / n) * 10) / 10 : null; });
}

/* ---------- Eröffnungen ---------- */
const hash = (f) => { let x = 2166136261; const t = f.split(' ').slice(0, 3).join(' '); for (let i = 0; i < t.length; i++) x = Math.imul(x ^ t.charCodeAt(i), 16777619); return x >>> 0; };
let buch = null;
export function buchAus(j) { const m = new Map(); let v = 0; for (const e of j.p.split(' ')) { const [d, i] = e.split(':'); v += parseInt(d, 36); m.set(v, i === undefined ? -1 : parseInt(i, 36)); } buch = { m, n: j.n }; }
export const buchLaden = async () => { if (!buch) { const r = await fetch(new URL('../lib/schach/eroeffnungen.json', import.meta.url)); if (!r.ok) throw { msg: 'Die Eröffnungen ließen sich nicht laden.' }; buchAus(await r.json()); } };
const imBuch = (fen) => buch.m.get(hash(fen));

/* ---------- Stellungen untersuchen ---------- */
const andere = (c) => (c === 'w' ? 'b' : 'w');
/* Wie viel Material gewinnt die Seite am Zug auf diesem Feld, wenn beide dort bestmöglich schlagen? */
export function gewinn(ch, feld, tiefe = 0) {
  if (tiefe > 6) return 0; let b = null; for (const m of ch.moves({ verbose: true })) if (m.to === feld && m.captured && (!b || W[m.piece] - (m.promotion ? 8 : 0) < W[b.piece] - (b.promotion ? 8 : 0) || (W[m.piece] === W[b.piece] && m.piece === 'k'))) b = m;
  if (!b) return 0; ch.move(b); const g = W[b.captured] + (b.promotion ? W[b.promotion] - 1 : 0) - gewinn(ch, feld, tiefe + 1); ch.undo(); return Math.max(0, g);
}
/* Größter Verlust, den die Seite, die gerade gezogen hat, auf einem Feld erleiden kann: [Wert, Feld, Figur] */
function haengt(ch) { const c = andere(ch.turn()); let r = [0]; const S = new Set(ch.moves({ verbose: true }).filter((m) => m.captured).map((m) => m.to)); for (const z of ch.board()) for (const f of z) if (f && f.color === c && f.type !== 'k' && S.has(f.square)) { const g = gewinn(ch, f.square); if (g > r[0]) r = [g, f.square, f.type]; } return r; }
/* Echtes Opfer? Der Gegner darf eine Figur schlagen, und auch nach dem besten eigenen Zurückschlagen fehlt Material. Ein Tausch oder eine ohnehin verlorene Figur zählt nicht */
const schlagen = (ch, feld) => ch.moves({ verbose: true }).filter((m) => m.to === feld && m.captured).sort((a, b) => (W[a.piece] || 99) - (W[b.piece] || 99))[0];
const besterFang = (ch) => Math.max(0, ...[...new Set(ch.moves({ verbose: true }).filter((m) => m.captured).map((m) => m.to))].map((f) => gewinn(ch, f)));
function opfer(vor, ch, m) {
  const schon = m.captured ? W[m.captured] : 0, S = new Set(ch.moves({ verbose: true }).filter((x) => x.captured).map((x) => x.to));
  for (const z of ch.board()) for (const f of z) {
    if (!f || f.color !== m.color || 'pk'.includes(f.type) || !S.has(f.square) || gewinn(ch, f.square) - schon < 2) continue;
    ch.move(schlagen(ch, f.square)); const zurueck = besterFang(ch); ch.undo(); if (W[f.type] - schon - zurueck < 2) continue;
    if (f.square !== m.to && !rettbar(vor, f.square)) continue; return true;
  }
  return false;
}
/* Konnte die Figur auf dem Feld wegziehen, ohne dort verloren zu gehen? */
const rettbar = (vor, feld) => vor.moves({ square: feld, verbose: true }).some((m) => { vor.move(m); const g = gewinn(vor, m.to); vor.undo(); return g - (m.captured ? W[m.captured] : 0) < 2; });
const figuren = (ch) => ch.board().flat().filter((f) => f && !'pk'.includes(f.type)).length;
export const phase = (ch, i) => { const n = figuren(ch); return n <= 6 ? 'e' : i < 20 && n > 10 ? 'o' : 'm'; };     // o Eröffnung, m Mittelspiel, e Endspiel
/* Greift die Figur auf dem Feld zwei wertvolle Ziele an? */
function gabel(ch, feld) { const f = ch.get(feld); if (!f || f.type === 'k') return false; let n = 0; for (const z of ch.board()) for (const g of z) if (g && g.color !== f.color && g.type !== 'p' && ch.attackers(g.square, f.color).includes(feld) && (g.type === 'k' || W[g.type] > W[f.type] || !ch.attackers(g.square, g.color).length)) n++; return n > 1; }

/* Woran lag der Fehler? vor, nach: Stellungen; best: bester Zug; antwort: beste Antwort des Gegners */
export const THEMEN = {
  haengt: ['Figur eingestellt', 'Nach deinem Zug konnte der Gegner eine Figur oder Material einfach gewinnen.', 'Prüf vor jedem Zug: Welche meiner Figuren ist danach angegriffen, und wie oft ist sie gedeckt?', 'hangingPiece'],
  gabel: ['Gabel zugelassen', 'Der Gegner konnte zwei Ziele zugleich angreifen.', 'Achte auf Springer- und Bauernzüge, die zwei Figuren treffen, vor allem König und Dame.', 'fork'],
  matt: ['Matt zugelassen', 'Dein Zug hat ein erzwungenes Matt erlaubt.', 'Schau vor jedem Zug auf alle Schachgebote des Gegners. Ein Luftloch für den König hilft gegen Matt auf der Grundreihe.', 'mateIn2'],
  mattweg: ['Matt übersehen', 'Du hattest ein erzwungenes Matt.', 'Such zuerst nach Schachgeboten, dann nach Schlagzügen, dann nach Drohungen.', 'mateIn2'],
  taktik: ['Taktik übersehen', 'Es gab einen Zug, der Material gewinnt.', 'Frag dich nach jedem Zug des Gegners: Was hängt jetzt bei ihm? Löse täglich 10 Taktikaufgaben.', 'mix'],
  gewinn: ['Gewinnstellung verschenkt', 'Du standest klar besser und hast den Vorteil abgegeben.', 'Mit Vorteil: Figuren tauschen, Drohungen des Gegners zuerst stoppen, nicht hetzen.', 'advantage'],
  eroeffnung: ['Fehler in der Eröffnung', 'Schon in den ersten zehn Zügen ging etwas schief.', 'Zentrum besetzen, Springer und Läufer entwickeln, früh rochieren. Sieh dir deine häufigste Eröffnung bis Zug 8 an.', 'opening'],
  endspiel: ['Fehler im Endspiel', 'Mit wenigen Figuren ging Boden verloren.', 'Übe König und Bauer gegen König und Turmendspiele. Der König gehört im Endspiel nach vorn.', 'endgame'],
  still: ['Stiller Fehler', 'Kein direkter Verlust, aber deine Stellung wurde deutlich schlechter.', 'Vergleich deinen Zug mit dem besten Zug und frag dich, welche Figur schlechter steht oder welches Feld schwach wurde.', 'mix'],
  hast: ['Zu schnell gezogen', 'Der Fehler kam nach wenigen Sekunden, obwohl noch viel Zeit da war.', 'Nimm dir an kritischen Stellen Zeit: nach jedem Schlagzug, Schach oder überraschenden Zug.', ''],
  zeitnot: ['Zeitnot', 'Der Fehler kam mit sehr wenig Restzeit.', 'Teil dir die Zeit ein oder spiel mit Zuschlag, zum Beispiel 10+5 statt 10 Minuten.', ''],
};
function themen({ vor, nach, ich, i, cpVor, cpNach, epVor, epNach, best, antwort, uhr, vorUhr, start, plus }) {
  const T = [], ph = phase(vor, i);
  if (cpNach < -90000 && cpVor > -90000) T.push('matt'); if (cpVor > 90000 && cpNach < 90000) T.push('mattweg');
  const [h] = haengt(nach); let hatGabel = false;
  if (antwort) { try { const m = nach.move(antwort); if (m && !m.captured) hatGabel = gabel(nach, m.to); nach.undo(); } catch {} }
  if (h >= 2) T.push('haengt'); else if (hatGabel) T.push('gabel');
  if (best && !T.includes('mattweg')) { const z = vor.moves({ verbose: true }).find((m) => m.lan === best); if (z?.captured && gewinn(vor, z.to) >= 2) T.push('taktik'); else if (z) { vor.move(z); if (gabel(vor, z.to)) T.push('taktik'); vor.undo(); } }
  if (epVor >= 0.8 && epNach < 0.6) T.push('gewinn'); if (ph === 'o') T.push('eroeffnung'); if (ph === 'e') T.push('endspiel');
  if (!T.length) T.push('still');
  if (uhr !== undefined && start >= 60) { const weg = vorUhr !== undefined ? vorUhr - uhr + plus : 99; if (uhr < Math.max(8, start * 0.08)) T.push('zeitnot'); else if (weg <= Math.max(2, start / 200) && uhr > start * 0.35 && i > 9) T.push('hast'); }
  return T;
}

/* Ab welchem Abstand zum zweitbesten Zug ist ein Zug großartig? Chess.com ist bei schwächeren Spielern großzügiger, die Zahlen sind eigene Annahmen */
const gross = (elo) => 0.2 + 0.1 * Math.max(0, Math.min(1, ((elo || 1200) - 800) / 1400));

/* ---------- Eine Partie einordnen ----------
   p: { zuege: [san], w: { e }, b: { e }, uhr: [Sekunden], tc }, E: je Stellung { cp (Sicht der Seite am Zug), zug, cp2 } */
export function einordnen(p, E) {
  const ch = new Chess(), ev = [], kat = [], best = [], th = {}; let theorie = true, name = -1, letzter = null, verlustDavor = 0; const [start, plus] = zeitmass(p.tc);
  const weiss = (i) => (i % 2 ? -1 : 1) * E[i].cp; ev.push(weiss(0));
  p.zuege.forEach((san, i) => {
    const f = ch.turn(), k = steil(p[f].e), e = E[i], vor = new Chess(ch.fen()), anz = vor.moves().length, m = ch.move(san), n = E[i + 1], cpVor = e.cp, cpNach = -n.cp, epVor = punkte(cpVor, k), epNach = punkte(cpNach, k), ist = m.lan === e.zug, verlust = ist ? 0 : Math.max(0, epVor - epNach), b = imBuch(ch.fen()); let c;
    ev.push(weiss(i + 1)); best.push(e.zug || ''); if (theorie && b === undefined) theorie = false; if (theorie && b >= 0) name = b;
    const ep2 = e.cp2 === undefined ? null : punkte(e.cp2, k), wieder = letzter?.captured && m.captured && letzter.to === m.to;
    if (theorie) c = 't'; else if (anz === 1) c = 'z'; else {
      const matt = ch.isCheckmate(), geopfert = !matt && verlust < 0.1 && opfer(vor, ch, m);
      if (verlust <= 0.02 && geopfert && !m.promotion && epNach >= 0.45 && !wieder && (ep2 === null || ep2 < 0.9)) c = 'B';
      else if (verlust <= 0.02 && ep2 !== null && !matt && !wieder && epVor >= 0.4 && ((epVor >= 0.7 && ep2 <= 0.58) || (epVor >= 0.42 && ep2 <= 0.32) || epVor - ep2 >= gross(p[f].e)) && ist && !(m.captured && gewinn(vor, m.to) >= 2)) c = 'G';
      else if (ist || matt) c = 'b'; else if (verlust <= 0.02) c = 'a'; else if (geopfert && epNach >= 0.4 && verlust >= 0.02) c = 'k'; else if (verlust < 0.05) c = 'g'; else if (verlust < 0.1) c = 'u';
      else if (verlustDavor >= 0.1 && epVor >= 0.7 && epNach >= 0.35 && epNach < 0.7) c = 'v'; else c = verlust < 0.2 ? 'f' : 'p';
    }
    if (FEHLER.includes(c)) { const t = themen({ vor, nach: ch, ich: f, i, cpVor, cpNach, epVor, epNach, best: e.zug, antwort: n.zug, uhr: p.uhr?.[i], vorUhr: p.uhr?.[i - 2] ?? start, start, plus }); th[i] = t; }
    kat.push(c); verlustDavor = theorie ? 0 : verlust; letzter = m;
  });
  const [eco, er] = name >= 0 ? buch.n[name].split('|') : ['', '']; return { ev, kat: kat.join(''), best: best.join(' '), th, eco, er, acc: genauigkeit(ev), gf: FORMEL };
}
export const zeitmass = (tc) => { const m = String(tc || '').match(/^(\d+)(?:\+(\d+))?$/); return m ? [+m[1], +(m[2] || 0)] : [0, 0]; };

/* ---------- Stockfish ---------- */
export const STUFEN = { schnell: ['Schnell', 11], normal: ['Normal', 14], tief: ['Gründlich', 17] };
class Motor {
  constructor() { this.w = new Worker(new URL('../lib/schach/stockfish.js', import.meta.url)); this.z = []; this.w.onmessage = (e) => { const t = typeof e.data === 'string' ? e.data : ''; this.z[0]?.zeile(t); }; this.w.onerror = () => { this.kaputt = true; this.z.splice(0).forEach((x) => x.no({ msg: 'Stockfish ließ sich nicht starten.' })); }; this.sende('uci'); this.sende('setoption name MultiPV value 2'); this.sende('setoption name Hash value 16'); }
  sende(t) { this.w.postMessage(t); }
  bewerte(zuege, tiefe, fen) {
    return new Promise((ok, no) => {
      const r = { cp: 0 }, a = { no, zeile: (t) => { if (t.startsWith('info') && / pv /.test(t) && !/bound/.test(t)) { const n = +(t.match(/ multipv (\d)/)?.[1] || 1), s = t.match(/ score (cp|mate) (-?\d+)/); if (!s) return; const v = s[1] === 'cp' ? +s[2] : +s[2] > 0 ? MATT - +s[2] : -MATT - +s[2]; if (n === 1) { r.cp = v; r.zug = t.match(/ pv (\S+)/)[1]; r.pv = t.match(/ pv (.+)/)[1].split(' ').slice(0, 8); } else r.cp2 = v; } else if (t.startsWith('bestmove')) { this.z.shift(); if (!r.zug) r.zug = t.split(' ')[1]; ok(r); } } };
      if (this.kaputt) return no({ msg: 'Stockfish ließ sich nicht starten.' }); this.z.push(a); this.sende(`position ${fen ? 'fen ' + fen : 'startpos'}${zuege.length ? ' moves ' + zuege.join(' ') : ''}`); this.sende(`go depth ${tiefe}`);
    });
  }
  weg() { this.w.terminate(); this.z.splice(0).forEach((x) => x.no({ ab: true })); }
}
let einzel = null, ruhe = 0;
/* Einzelne Stellung, zum Üben */
export async function stellung(fen, tiefe = 13) { clearTimeout(ruhe); einzel ||= new Motor(); try { return await einzel.bewerte([], tiefe, fen); } catch (e) { einzel = null; throw e; } finally { ruhe = setTimeout(() => { einzel?.weg(); einzel = null; }, 60000); } }
const kerne = () => Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1));
/* Bewertet alle Stellungen einer Partie auf mehreren Kernen. Jeder nimmt sich zusammenhängende Stücke, dann hilft der Zwischenspeicher */
export async function rechne(p, tiefe, motoren, fort, signal) {
  const ch = new Chess(), lan = p.zuege.map((s) => ch.move(s).lan), n = lan.length + 1, E = new Array(n), ende = ch.isGameOver() ? { cp: ch.isCheckmate() ? -MATT : 0, zug: '' } : null, G = 6, teile = []; let fertig = 0;
  for (let i = 0; i < n; i += G) teile.push(i); if (ende) { E[n - 1] = ende; fertig++; }
  await Promise.all(motoren.map(async (m) => { let i; while ((i = teile.shift()) !== undefined) for (let k = i; k < Math.min(n, i + G); k++) { if (signal?.aborted) throw { ab: true }; if (E[k]) continue; E[k] = await m.bewerte(lan.slice(0, k), tiefe); fort?.(++fertig / n); } })); return E;
}
export const motoren = () => Array.from({ length: kerne() }, () => new Motor());

/* ---------- Chess.com (öffentliche Schnittstelle, nur nacheinander fragen) ---------- */
const API = 'https://api.chess.com/pub/player/';
async function hol(u) { let r; try { r = await fetch(u, { signal: AbortSignal.timeout(25000) }); } catch { throw { msg: 'Chess.com ist gerade nicht erreichbar.' }; } if (r.status === 404 || r.status === 410) throw { msg: 'Diesen Benutzer gibt es bei Chess.com nicht.' }; if (!r.ok) throw { msg: r.status === 429 ? 'Chess.com bittet um eine kurze Pause.' : 'Chess.com ist gerade nicht erreichbar.' }; return r.json(); }
export const name_ = (t) => (String(t).trim().match(/(?:chess\.com\/(?:\w+\/)?(?:member|stats\/\w+(?:\/chess)?)\/)?@?([\w-]{2,30})\/?$/i) || [])[1]?.toLowerCase() || '';
/* Puzzles: Chess.com nennt hier nur den höchsten und den niedrigsten Wert mit Datum, den aktuellen nicht */
const puzzleAus = (t) => (t?.highest?.rating ? { hoch: t.highest.rating, hochAm: t.highest.date || 0, tief: t.lowest?.rating || 0, tiefAm: t.lowest?.date || 0 } : null);
export async function spieler(n) { const [a, s] = [await hol(API + n), await hol(`${API + n}/stats`).catch(() => ({}))]; return { bilanz: Object.fromEntries(['rapid', 'blitz', 'bullet', 'daily'].map((k) => [k, s[`chess_${k}`]?.record]).filter((x) => x[1]).map(([k, r]) => [k, { S: r.win || 0, U: r.draw || 0, N: r.loss || 0 }])), name: a.url?.split('/').pop() || n, seit: a.joined, puzzle: puzzleAus(s.tactics), rush: s.puzzle_rush?.best?.score || 0, wert: Object.fromEntries(['rapid', 'blitz', 'bullet', 'daily'].map((k) => [k, s[`chess_${k}`]?.last?.rating]).filter((x) => x[1])), best: Object.fromEntries(['rapid', 'blitz', 'bullet', 'daily'].map((k) => [k, s[`chess_${k}`]?.best?.rating]).filter((x) => x[1])) }; }
export const monate = async (n) => ((await hol(`${API + n}/games/archives`)).archives || []).map((u) => u.split('/').slice(-2).join('/')).reverse();
const REMIS = ['agreed', 'repetition', 'stalemate', 'insufficient', '50move', 'timevsinsufficient'];
const GRUND = { checkmated: 'Matt', resigned: 'Aufgabe', timeout: 'Zeit', abandoned: 'Abbruch', agreed: 'Remis vereinbart', repetition: 'Stellungswiederholung', stalemate: 'Patt', insufficient: 'zu wenig Material', '50move': '50-Züge-Regel', timevsinsufficient: 'Zeit, zu wenig Material' };
export async function partien(n, monat) { return ((await hol(`${API + n}/games/${monat}`)).games || []).map((g) => partieAus(g, n)).filter(Boolean).reverse(); }
/* Nur Ergebnis, Wertungszahlen (e eigene, g Gegner), eigene Farbe f, Ende d und die Genauigkeit a, die Chess.com nach einer Analyse dort veröffentlicht */
export async function kurzliste(n, monat) { return ((await hol(`${API + n}/games/${monat}`)).games || []).filter((g) => g.rules === 'chess').map((g) => { const f = g.white.username.toLowerCase() === n.toLowerCase() ? 'white' : 'black', o = g[f === 'white' ? 'black' : 'white'], r = g[f].result, a = g.accuracies?.[f]; return { id: 'cc' + (g.url || '').split('/').pop(), t: g.end_time * 1000, e: g[f].rating, g: o.rating, f: f[0], art: g.time_class, erg: r === 'win' ? 'S' : REMIS.includes(r) ? 'U' : 'N', d: GRUND[r === 'win' ? o.result : r] || '', ...(a > 0 ? { a } : {}) }; }); }
export function partieAus(g, n) {
  if (g.rules !== 'chess' || !g.pgn || /\[SetUp "1"\]/.test(g.pgn)) return null; const ich = g.white.username.toLowerCase() === n.toLowerCase() ? 'w' : 'b', r = g[ich === 'w' ? 'white' : 'black'].result, er = g[ich === 'w' ? 'black' : 'white'].result; let ch; try { ch = new Chess(); ch.loadPgn(g.pgn); } catch { return null; }
  const zuege = ch.history(); if (zuege.length < 6) return null; const uhr = [...g.pgn.matchAll(/\[%clk ([\d:.]+)\]/g)].map((m) => Math.round(m[1].split(':').reduce((a, b) => a * 60 + +b, 0) * 10) / 10), S = (x) => ({ n: x.username, e: x.rating });
  return { id: 'cc' + (g.url || '').split('/').pop(), url: g.url, t: g.end_time * 1000, w: S(g.white), b: S(g.black), ich, erg: r === 'win' ? 'S' : REMIS.includes(r) ? 'U' : 'N', grund: GRUND[r === 'win' ? er : r] || '', art: g.time_class, tc: g.time_control, zuege, uhr: uhr.length === zuege.length ? uhr : [], cc: g.accuracies ? [g.accuracies.white, g.accuracies.black] : null };
}

/* Partie aus eingefügtem Text: PGN oder nur die Züge, englisch oder deutsch (S, L, T, D). Varianten und Kommentare fallen weg */
const EN = { S: 'N', L: 'B', T: 'R', D: 'Q' };
export function ausText(text, { ich, gegner, erg, tag } = {}) {
  const kopf = (k) => (text.match(RegExp(`\\[${k}\\s+"([^"]*)"\\]`, 'i')) || [])[1]?.trim().replace(/^[?.\s-]+$/, '') || '', uhr = [...text.matchAll(/\[%clk ([\d:.]+)\]/g)].map((m) => m[1].split(':').reduce((a, b) => a * 60 + +b, 0));
  if (/\[SetUp\s+"1"\]/i.test(text)) throw { msg: 'Partien mit eigener Anfangsstellung gehen hier nicht.' };
  let t = text.replace(/^\s*\[\w+\s+"[^"]*"\]\s*$/gm, ' ').replace(/\{[^}]*\}/g, ' ').replace(/;.*$/gm, ' ').replace(/[♔♚]\uFE0E?/g, 'K').replace(/[♕♛]\uFE0E?/g, 'D').replace(/[♖♜]\uFE0E?/g, 'T').replace(/[♗♝]\uFE0E?/g, 'L').replace(/[♘♞]\uFE0E?/g, 'S').replace(/([a-h][18])\(([SLTDNBRQ])\)/g, '$1=$2').replace(/\s*(\+\+|(?<=[a-h][1-8SLTDNBRQ]|O|0)\s+(?:schach)?matt\b)/gi, '#'); while (/\([^()]*\)/.test(t)) t = t.replace(/\([^()]*\)/g, ' ');
  const ch = new Chess(), W = t.replace(/\$\d+/g, ' ').replace(/(\d+)\s*\.+/g, ' ').replace(/[–—]/g, '-').split(/\s+/).map((x) => x.replace(/[!?]+$/, '').replace(/e\.?p\.?$/, '')).filter((x) => x && !/^[.…]+$/.test(x)); let e = erg || '';
  for (const w of W) {
    if (/^(remis|unentschieden|patt|aufgegeben|matt|schach)[.,]?$/i.test(w)) { if (/^[rup]/i.test(w)) e ||= 'r'; continue; }
    if (/^(1-0|0-1|1\/2-1\/2|½-½|\*)$/.test(w)) { e ||= w === '1-0' ? 'w' : w === '0-1' ? 'b' : w === '*' ? '' : 'r'; break; }
    const z = w.replace(/^0-0-0/, 'O-O-O').replace(/^0-0/, 'O-O').replace(/:/g, 'x'), V = [z, z.replace(/^[SLTD](?=[a-h1-8x])/, (c) => EN[c]).replace(/=?([SLTD])(?=[+#]?$)/, (_, c) => '=' + EN[c])]; let ok = false;
    for (const v of V) try { ch.move(v); ok = true; break; } catch {}
    if (!ok) { const n = ch.history().length; throw { msg: `Zug ${Math.floor(n / 2) + 1} von ${n % 2 ? 'Schwarz' : 'Weiß'} („${w.slice(0, 12)}“) ist so nicht möglich. Prüf ihn und die Züge davor.` }; }
  }
  const zuege = ch.history(); if (zuege.length < 6 && !ch.isCheckmate()) throw { msg: 'Das sind zu wenige Züge. Es braucht mindestens drei von jeder Seite.' };
  if (ch.isCheckmate()) e = ch.turn() === 'w' ? 'b' : 'w'; const d = kopf('Date').match(/^(\d{4})\.(\d{2})\.(\d{2})$/), T = tag || (d ? d.slice(1).join('-') : ''), S = (f) => ({ n: (f === ich ? '' : gegner) || kopf(f === 'w' ? 'White' : 'Black') || (f === ich ? 'Du' : 'Gegner'), e: +kopf(f === 'w' ? 'WhiteElo' : 'BlackElo') || 0 });
  let q = 7; for (const c of zuege.join()) q = (q * 31 + c.charCodeAt(0)) >>> 0;
  return { id: `pgn${q.toString(36)}${ich}`, url: '', t: T ? new Date(`${T}T12:00:00`).getTime() : Date.now(), w: S('w'), b: S('b'), ich, erg: !e ? '' : e === 'r' ? 'U' : e === ich ? 'S' : 'N', grund: ch.isCheckmate() ? 'Matt' : '', art: 'verein', tc: '', zuege, uhr: uhr.length === zuege.length ? uhr : [], cc: null, kopf: { w: kopf('White'), b: kopf('Black') } };
}

/* ---------- Auswertung über mehrere Partien ---------- */
export const meine = (p) => { const s = p.ich === 'w' ? 0 : 1; return { s, kat: [...p.kat].filter((_, i) => i % 2 === s), acc: p.acc[s], gegen: p.acc[1 - s] }; };
export function statistik(L) {
  const n = L.length, mittel = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null), K = {}, KG = {}, T = {}, ph = { o: [0, 0, 0], m: [0, 0, 0], e: [0, 0, 0] }, E = {}, erg = { S: 0, U: 0, N: 0 }, farbe = { w: { S: 0, U: 0, N: 0, a: [] }, b: { S: 0, U: 0, N: 0, a: [] } }; let zuege = 0, gewinnbar = 0, verwertet = 0;
  for (const p of L) {
    const m = meine(p); m.kat.forEach((c) => { K[c] = (K[c] || 0) + 1; }); [...p.kat].forEach((c, i) => { if (i % 2 !== m.s) KG[c] = (KG[c] || 0) + 1; }); zuege += m.kat.length; erg[p.erg]++; farbe[p.ich][p.erg]++; farbe[p.ich].a.push(m.acc);
    for (const [i, t] of Object.entries(p.th || {})) if (i % 2 === m.s) t.forEach((x) => (T[x] ||= []).push({ p, i: +i }));
    [...p.ph].forEach((c, i) => { if (i % 2 !== m.s) return; const v = Math.max(0, (m.s ? -1 : 1) * (punkte(p.ev[i]) - punkte(p.ev[i + 1]))); ph[c][0] += genauZug(v); ph[c][1]++; if (FEHLER.includes(p.kat[i])) ph[c][2]++; });
    const best = Math.max(...p.ev.map((c) => (m.s ? -c : c))); if (best >= 300) { gewinnbar++; if (p.erg === 'S') verwertet++; }
    const f = (p.er || 'Unbekannt').split(':')[0], e = (E[f + p.ich] ||= { n: f, ich: p.ich, z: 0, S: 0, U: 0, N: 0, a: [] }); e.z++; e[p.erg]++; e.a.push(m.acc);
  }
  return { n, zuege, K, KG, erg, acc: mittel(L.map((p) => meine(p).acc)), gegen: mittel(L.map((p) => meine(p).gegen)), farbe: Object.fromEntries(['w', 'b'].map((f) => [f, { ...farbe[f], n: farbe[f].a.length, acc: mittel(farbe[f].a) }])), phasen: Object.fromEntries(Object.entries(ph).map(([k, [s, z, f]]) => [k, z ? { acc: strecke(s / z), z, f } : null])), themen: Object.entries(T).sort((a, b) => b[1].length - a[1].length), eroeffnungen: Object.values(E).map((e) => ({ ...e, acc: mittel(e.a), q: (e.S + e.U / 2) / e.z })).sort((a, b) => b.z - a.z), gewinnbar, verwertet };
}
export const phasen = (zuege) => { const ch = new Chess(); let s = ''; zuege.forEach((z, i) => { s += phase(ch, i); ch.move(z); }); return s; };
