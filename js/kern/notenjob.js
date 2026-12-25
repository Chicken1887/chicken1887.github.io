/* Noten einlesen als Auftrag im Hintergrund: läuft weiter, während man in Tagwerk etwas anderes macht. Gelesene Seiten bleiben gespeichert,
   nach einer Unterbrechung geht es dort weiter. Hier steht nur der Ablauf, gelesen wird in js/lib/homr */
import { useState, useEffect, toast } from './ui.js';
import { cacheHole, cacheSetze, cacheWeg } from './store.js';
import { konto } from './konto.js';
import { kiJson } from './ki.js';
import { wach } from './stoppuhr.js';
import { leser, leserWeg, quelle, seite, streifen, anfaenge, stuecke, tempoAus } from './notenpdf.js';
export const MAXS = 150;
/* { stand: 'liest' | 'fertig', name, t Text, p Anteil, rest Minuten, stueck, blatt (liegt schon in der Mappe), Q Quellen, S Seiten, A Systeme, O Stücke } */
let J = null, nr = 0; const hoerer = new Set(), sag = (t) => { J = J && { ...J, ...t }; hoerer.forEach((f) => f()); };
export const auftrag = () => J;
export function useAuftrag() { const [, s] = useState(0); useEffect(() => { const f = () => s((x) => x + 1); hoerer.add(f); return () => hoerer.delete(f); }, []); return J; }
export async function weg() { nr++; const S = J?.schl || []; J = null; hoerer.forEach((f) => f()); leserWeg(); wach(false); await cacheWeg('notenauftrag'); for (const k of S) await cacheWeg(k); }
/* Wurde die Seite mitten im Lesen geschlossen? Dann liegt der Auftrag noch da */
export const unterbrochen = async () => (J ? null : (await cacheHole('notenauftrag')) || null);
const RECHNER = 'homr1a';      // ändert sich, wenn der Leser anders liest, dann gelten alte Seiten nicht mehr

/* Titel aus Seitenbildern liest nur eine KI mit Augen. Sie bekommt dafür den Streifen über dem ersten System */
async function titelLesen(L, ok) {
  for (let i = 0; i < L.length; i += 3) {
    const T = L.slice(i, i + 3); if (!ok()) return;
    const { json } = await kiJson(`Du siehst ${T.length} Ausschnitte aus Noten, jeweils über dem Anfang einer Notenzeile. Lies für jeden Ausschnitt den Titel des Stücks, den Komponisten und die Tempoangabe genau so ab, wie sie dort stehen. Seitenzahlen, Verlag und Liedtext sind kein Titel. "bpm" ist die Zahl hinter einem Notenzeichen und einem Gleichheitszeichen, sonst 0. Steht etwas nicht da, lass den Text leer. Erfinde nichts.\nForm: {"stuecke":[{"titel":"","komponist":"","tempo":"","bpm":0}]} mit genau ${T.length} Einträgen in der Reihenfolge der Bilder.`, { bilder: T.map((x) => x.bild), max: 700, form: (j) => Array.isArray(j.stuecke) && j.stuecke.length === T.length });
    T.forEach((x, k) => { const j = json.stuecke[k] || {}; x.titel = String(j.titel || '').trim().slice(0, 90); x.wer = String(j.komponist || '').trim().slice(0, 60); x.tempo = tempoAus(`${j.tempo || ''}${+j.bpm > 20 ? ` = ${+j.bpm}` : ''}`); });
  }
}
/* Aus den Systemen die Stücke bilden. Unveränderte Stücke behalten Titel und Noten */
async function bilden(Q, S, A, alt, ok) {
  const O = stuecke(A), aus = [];
  for (const [i, o] of O.entries()) {
    const da = alt.find((x) => x.sys.join() === o.sys.join()), vor = alt.find((x) => x.sys[0] === o.sys[0]); if (da) { aus.push(da); continue; }
    sag({ t: O.length > 1 ? `Setzt die Noten zusammen: Stück ${i + 1} von ${O.length}` : 'Setzt die Noten zusammen', p: 0.93 + (0.07 * i) / O.length }); let l = null; try { l = await leser({ art: 'stueck', systeme: o.teile.flatMap(([s, a, b]) => S[s].roh.slice(a, b)) }); } catch (e) { console.warn('Noten', e); } if (!ok()) return null;
    const [s, a, b] = o.teile[0], I = S[s].info; let bild = vor?.bild; if (!bild) { const { c } = await seite(Q[s], 1500); bild = streifen(c, a ? I[a - 1].y1 + 0.006 : Math.max(0, Math.min(I[0].y0 - 0.16, 0.03)), I[Math.min(b - 1, a + 1)].y1 + 0.02, 760); }
    const tempo = vor?.l?.tempo || A[o.sys[0]].tempo; aus.push({ ...o, titel: vor?.titel ?? o.titel, wer: vor?.wer ?? o.wer, an: vor?.an ?? true, l: l && { ...l, tempo: tempo || 90, ohneTempo: !tempo }, e: l && note(l), bild });
  }
  return aus;
}
/* Wie gut das Ergebnis vermutlich ist: Anteil der Takte, deren Rhythmus aufgeht */
function note(l) { const n = l.mess.n, x = l.pruef.length, q = x / Math.max(1, n); return { wert: l.mess.noten < 3 ? 2 : x === 0 ? 9 : q < 0.05 ? 8 : q < 0.12 ? 7 : q < 0.25 ? 6 : q < 0.45 ? 4 : 3, g: [x ? `${n - x} von ${n} Takten gehen rechnerisch auf` : 'Alle Takte gehen rechnerisch auf'] }; }

export async function starte(dateien, { stueck = '', blatt = '', mitKi = true } = {}) {
  const ich = ++nr, ok = () => ich === nr && !!J, name = dateien[0].name; leserWeg(); J = { stand: 'liest', name, t: 'Öffnet die Datei …', p: 0, stueck, blatt, schl: [] }; sag({}); wach(true);
  try {
    const Q = await quelle(dateien); if (!ok()) return; if (Q.length > MAXS) throw { msg: `Das sind ${Q.length} Seiten. Höchstens ${MAXS} auf einmal, teile die PDF vorher auf.` };
    cacheSetze('notenauftrag', { dateien, stueck, blatt, mitKi, name, u: Date.now() }); const S = [], N = Q.length, K = Q.map((q) => ['noten', RECHNER, q.datei.name, q.datei.size, q.datei.lastModified || 0, q.i].join('|')); sag({ schl: K }); let tFeld = 0, tZeile = 0, nZeilen = 10;      // gemessene Zeiten für ein Bildfeld und eine Notenzeile, daraus die Restzeit
    for (const [i, q] of Q.entries()) {
      const wo = N > 1 ? `Seite ${i + 1} von ${N}` : 'Liest die Noten', s = await seite(q); let roh = await cacheHole(K[i]); if (!ok()) return;
      if (!roh) {
        const felder = 6 * Math.max(1, Math.ceil((1920 * s.c.height) / s.c.width / 320)); let t1 = 0; if (i && i % 6 === 0) leserWeg();      // hält den Speicher klein
        roh = await leser({ art: 'seite', rgba: s.roh(), w: s.c.width, h: s.c.height }, (art, a, b) => { if (!ok()) return; if (art === 'laden') { if (a < b - 0.5) sag({ t: `Lädt einmalig den Notenleser: ${Math.round(a)} von ${Math.round(b)} MB`, p: 0, rest: 0 }); return; } if (art === 'start') return sag({ t: 'Startet den Notenleser …' }); const t = Date.now(), je = t - t1; t1 = t; let da, offen_; if (art === 'bild') { if (a > 1) tFeld = tFeld ? tFeld * 0.8 + je * 0.2 : je; da = 0.3 * Math.min(1, a / felder); offen_ = Math.max(0, felder - a) * tFeld + nZeilen * (tZeile || tFeld * 10); } else if (art === 'zeile') { if (a) tZeile = tZeile ? tZeile * 0.6 + je * 0.4 : je; nZeilen = b; da = 0.3 + (0.7 * a) / b; offen_ = (b - a) * (tZeile || tFeld * 10); } else return;
          sag({ t: art === 'bild' ? `${wo}: sucht die Notenlinien` : `${wo}: Notenzeile ${a + 1} von ${b}`, p: (0.92 * (i + da)) / N, rest: tFeld ? Math.max(1, Math.round((offen_ + (N - i - 1) * (felder * tFeld + nZeilen * (tZeile || tFeld * 10))) / 6e4)) : 0 }); });
        if (!ok()) return; await cacheSetze(K[i], roh);
      }
      S.push({ text: s.text, lese: q.lese || [], roh, info: roh.map(({ zeilen, extra, n, ...g }) => ({ ...g, g: 0, zeilen: n })) }); s.c.width = 0;
    }
    const A = anfaenge(S); if (!A.length) throw { msg: 'Ich habe keine Notenzeilen gefunden. Es braucht gedruckte Noten mit fünf durchgehenden Linien.' };
    const L = A.map((g, i) => ({ g, i })).filter(({ g }) => (g.start && (!g.titel || (!g.tempo && !S[g.s].text.length))) || (!g.start && g.punkte >= 2 && g.unsicher && g.text >= 4));
    if (mitKi && konto() && L.length) try { sag({ t: 'Liest Titel und Tempo …', p: 0.92, rest: 0 }); for (const x of L.slice(0, 40)) { const { c } = await seite(Q[x.g.s], 1500); x.bild = streifen(c, Math.max(x.g.von, x.g.y0 - 0.22), x.g.y0 + 0.01, 900); } await titelLesen(L.slice(0, 40), ok); for (const x of L) { if (x.titel) { x.g.start = true; x.g.titel ||= x.titel; x.g.wer ||= x.wer; } if (x.tempo) x.g.tempo ||= x.tempo; } } catch { toast('Titel und Tempo konnte die KI gerade nicht lesen. Du kannst sie eintippen.', { art: 'warn', ms: 6000 }); }
    if (!ok()) return; const O = await bilden(Q, S, A, [], ok); if (!O || !ok()) return; sag({ stand: 'fertig', Q, S, A, O, p: 1, t: '' }); wach(false); leserWeg();
    if (!document.querySelector('dialog[open] .einlesen')) toast('Die Noten sind fertig gelesen. Du findest sie bei Musik unter Noten.', { ms: 9000 });
  } catch (x) { if (ich !== nr) return; const knapp = /memory|Speicher|allocat/i.test(x?.message || ''); console.warn('Noten einlesen', x); await weg(); toast(x?.msg || (knapp ? 'Der Speicher des Geräts war zu voll. Schließ andere Tabs und versuch es noch einmal, gelesene Seiten bleiben erhalten.' : /^Laden|fetch|network/i.test(x?.message || '') ? 'Der Notenleser ließ sich nicht laden. Prüf die Internetverbindung und versuch es noch einmal.' : 'Die Datei ließ sich nicht lesen.'), { art: 'warn', ms: 9000 }); }
}
/* Grenzen der Stücke ändern, ohne die Seiten noch einmal zu lesen */
export async function neuTeilen(f) { const { Q, S, A, O } = J, ich = nr; f(A); sag({ stand: 'liest', t: 'Setzt die Noten zusammen', p: 0.93, rest: 0 }); const N = await bilden(Q, S, A, O, () => ich === nr); if (N) sag({ stand: 'fertig', O: N }); leserWeg(); }
export const setzeStueck = (i, t) => sag({ O: J.O.map((o, k) => (k === i ? { ...o, ...t } : o)) });
