/* Noten einlesen als Auftrag im Hintergrund: läuft weiter, während man in Tagwerk etwas anderes macht. Gelesene Seiten bleiben gespeichert,
   nach einer Unterbrechung geht es dort weiter. Hier steht nur der Ablauf, gelesen wird in js/lib/homr */
import { useState, useEffect, toast } from './ui.js';
import { cacheHole, cacheSetze, cacheWeg } from './store.js';
import { konto } from './konto.js';
import { kiJson } from './ki.js';
import { wach } from './stoppuhr.js';
import { leser, leserWeg, quelle, seite, lage, streifen, anfaenge, stuecke, tempoAus } from './notenpdf.js';
import { istVideo, ausVideo, einstellungen, anwenden } from './notenvideo.js';
export const MAXS = 150;
/* { stand: 'video' (Video wird durchsucht) | 'auswahl' (V: gefundene Bilder) | 'liest' | 'fertig' | 'fehler', pannen: [Seite, Grund] …, name, t Text, p Anteil, rest Minuten, stueck, blatt (liegt schon in der Mappe), Q Quellen, S Seiten, A Systeme, O Stücke } */
let J = null, nr = 0; const hoerer = new Set(), sag = (t) => { J = J && { ...J, ...t }; hoerer.forEach((f) => f()); };
export const auftrag = () => J;
export function useAuftrag() { const [, s] = useState(0); useEffect(() => { const f = () => s((x) => x + 1); hoerer.add(f); return () => hoerer.delete(f); }, []); return J; }
export async function weg() { nr++; const S = J?.schl || []; J = null; hoerer.forEach((f) => f()); leserWeg(); wach(false); await cacheWeg('notenauftrag'); for (const k of S) await cacheWeg(k); }
/* Wurde die Seite mitten im Lesen geschlossen? Dann liegt der Auftrag noch da */
export const unterbrochen = async () => (J ? null : (await cacheHole('notenauftrag')) || null);
const RECHNER = 'homr3';      // ändert sich, wenn der Leser anders liest, dann gelten alte Seiten nicht mehr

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
    sag({ t: O.length > 1 ? `Setzt die Noten zusammen: Stück ${i + 1} von ${O.length}` : 'Setzt die Noten zusammen', p: 0.93 + (0.07 * i) / O.length }); let l = null, fehler = ''; for (let v = 0; v < 2 && !l; v++) { if (v) leserWeg(); try { l = await leser({ art: 'stueck', systeme: o.teile.flatMap(([s, a, b]) => S[s].roh.slice(a, b)) }); fehler ||= l ? '' : 'Zusammensetzen ohne Ergebnis'; } catch (e) { console.warn('Noten', e); fehler = String(e?.message || e); } if (!ok()) return null; }      // beim zweiten Mal mit frischem Speicher
    if (!l) J.log?.push(`Zusammensetzen von Stück ${i + 1}: ${fehler}`);
    const [s, a, b] = o.teile[0], I = S[s].info; let bild = vor?.bild; if (!bild) { const { c } = await seite(Q[s], 1500); bild = streifen(c, a ? I[a - 1].y1 + 0.006 : Math.max(0, Math.min(I[0].y0 - 0.16, 0.03)), I[Math.min(b - 1, a + 1)].y1 + 0.02, 760); }
    const e0 = l?.stimmen.flatMap((s) => s.noten.slice(0, 2)).map((e) => `${e.txo || ''} ${e.txt || ''}`).join(' ') || '', tempo = (vor?.l && !vor.l.ohneTempo && vor.l.tempo) || A[o.sys[0]].tempo || (l && !l.ohneTempo && l.tempo) || tempoAus(e0, true); aus.push({ ...o, titel: vor?.titel ?? o.titel, wer: vor?.wer ?? o.wer, an: vor?.an ?? true, l: l && { ...l, tempo: tempo || 90, ohneTempo: !tempo }, e: l && note(l, o), grund: l ? null : deutung({ message: fehler }), bild }); if (vor?.app) aus.push({ ...anwenden(aus.pop(), vor.app), app: vor.app });
  }
  return aus;
}
/* „Seite 1, Zeile 2“ für die i-te Notenzeile eines Stücks */
function zeilenOrt(o, i) { for (const [s, a, b] of o.teile) { if (i < b - a) return `Seite ${s + 1}, Zeile ${a + i + 1}`; i -= b - a; } return ''; }
/* Wie gut das Ergebnis vermutlich ist: Anteil der Takte, deren Rhythmus aufgeht */
function note(l, o) { const n = l.mess.n, x = l.pruef.length, q = x / Math.max(1, n), F = l.ohneSysteme || [], w = l.mess.noten < 3 ? 2 : x === 0 ? 9 : q < 0.05 ? 8 : q < 0.12 ? 7 : q < 0.25 ? 6 : q < 0.45 ? 4 : 3; return { wert: F.length ? Math.min(w, F.length * 4 > o.sys.length ? 3 : 5) : w, g: [...(F.length ? [`Nicht oder nur zum Teil gelesen: ${F.map((i) => zeilenOrt(o, i)).join('; ')}`] : []), x ? `${n - x} von ${n} Takten gehen rechnerisch auf` : 'Alle Takte gehen rechnerisch auf'] }; }

/* Eine Seite lesen. Klappt es nicht, folgen andere Wege: gedreht, mit frischem Speicher, kleiner */
async function seiteLesen(q, sagt, ok, log) {
  let s = await seite(q), fest = false, best = null, erst = null; const leere = (r) => r.reduce((n, y) => n + y.zeilen.filter((z) => !z.z.length).length, 0); const wie = lage(s.c), oben = q.dreh ?? 0; if (wie.tinte < 0.0008) { log('leer'); return { s, d: 0, roh: [] }; }
  if (q.dreh == null) { q.dreh = wie.quer ? 90 : 0; if (wie.quer) { log('liegt quer'); s.c.width = 0; s = await seite(q); } }
  for (let v = 0; v < 6; v++) {
    let r; try { r = await leser({ art: 'seite', rgba: s.roh(), w: s.c.width, h: s.c.height, fest }, sagt); } catch (e) {
      const m = String(e?.message || e); if (!ok() || m === 'abgebrochen') throw e; log(m); if (erst) return { s, d: q.dreh, roh: erst }; if (/^Laden|fetch|network|import/i.test(m) || v > 1) throw e;
      leserWeg(); s.c.width = 0; s = await seite(q, v ? 1700 : 2200); continue;      // frischer Speicher, kleineres Bild
    }
    if (!ok()) return { s, d: q.dreh, roh: [] };
    if (Array.isArray(r) && r.length) { if (r[0].fehler) log(r[0].fehler.join(', ')); const n = leere(r); if (n) log(`${n} Notenzeilen leer`); if (n && !erst && ok()) { erst = r; leserWeg(); s.c.width = 0; s = await seite(q, 2200); fest = true; continue; } return { s, d: q.dreh, roh: erst && leere(erst) <= n ? erst : r }; }      // leere Zeilen einmal in anderer Größe versuchen
    /* Nichts gefunden oder ohne Schlüssel am Zeilenanfang: Vielleicht steht die Seite auf dem Kopf */
    const auf = r.auf ?? -1; if (!best) { best = { auf, d: q.dreh }; if (auf < 0 && !wie.quer && wie.tinte < 0.004) break; log(auf < 0 ? 'keine Notenlinien gefunden, dreht die Seite' : 'steht vielleicht auf dem Kopf'); q.dreh = (q.dreh + 180) % 360; }
    else { if (auf <= best.auf) q.dreh = best.d; if (Math.max(auf, best.auf) < 0) { q.dreh = oben; break; } fest = true; }
    s.c.width = 0; s = await seite(q);
  }
  log('keine Notenzeilen'); return { s, d: q.dreh || 0, roh: [] };
}
/* Warum es nicht ging, in Worten, dazu was hilft */
function deutung(x) {
  const m = String(x?.roh || x?.message || ''); if (x?.msg) return [x.msg, x.rat || ''];
  if (/memory|Speicher|allocat|RangeError/i.test(m)) return ['Der Speicher des Geräts war zu voll.', 'Schließ andere Tabs und Apps und versuch es noch einmal. Schon gelesene Seiten bleiben erhalten.'];
  if (/^Laden|fetch|network|import|Failed to load/i.test(m)) return ['Der Notenleser ließ sich nicht laden.', 'Prüf die Internetverbindung und versuch es noch einmal.'];
  return ['Beim Lesen ist ein unerwarteter Fehler passiert.', 'Versuch es noch einmal. Hilft das nicht, mach Bildschirmfotos der Seiten und lies die ein.'];
}
/* Bildschirmaufnahme: erst die Seiten heraussuchen, dann wählt der Nutzer aus, dann läuft starte() wie bei Bildern */
async function videoLesen(dateien, wahl) {
  const ich = ++nr, ok = () => ich === nr && !!J, name = dateien.find(istVideo).name; leserWeg(); J = { stand: 'video', name, t: 'Sucht die Notenseiten im Video', p: 0, stueck: wahl.stueck || '', blatt: '', schl: [], pannen: [], log: [] }; sag({}); wach(true);
  try { const V = []; for (const [i, f] of dateien.entries()) { const L = istVideo(f) ? await ausVideo(f, (p) => ok() && sag({ p: (i + p) / dateien.length }), ok) : [{ art: 'noten', datei: f }]; if (!L || !ok()) return; V.push(...L); }
    sag({ stand: 'auswahl', V, p: 1, wahl: { ...wahl, name } }); if (!document.querySelector('dialog[open] .einlesen')) toast('Das Video ist durchsucht. Wähl bei Musik unter Noten aus, was gelesen wird.', { ms: 9000 });
  } catch (x) { if (!ok()) return; console.warn('Notenvideo', x); const [grund, rat] = deutung(x); nr++; sag({ stand: 'fehler', grund, rat, dateien, wahl, log: `${name}\n${navigator.userAgent}\n${String(x?.message || x?.msg || x)}` }); } finally { if (ich === nr || J?.stand === 'fehler') wach(false); }
}
export const setzeBild = (i, art) => sag({ V: J.V.map((v, k) => (k === i ? { ...v, art } : v)) });
/* Einstellungen gehören zur Seite davor. Die Leiste der App über der ersten Seite kommt zuletzt dran, falls die eigenen Bilder nichts sagen */
export function ausgewaehlt() { const D = [], E = []; let leiste = null; for (const v of J.V) if (v.art === 'noten') { D.push(v.datei); if (v.leiste) leiste ??= { seite: D.length - 1, url: v.leiste }; } else if (v.art === 'einst') E.push({ seite: Math.max(0, D.length - 1), url: v.gross }); return starte(D, { ...J.wahl, einst: [...(leiste ? [leiste] : []), ...E.slice(-11)] }); }
async function einstLesen(O, einst, ok) {
  for (const [i, o] of O.entries()) { const [a, b] = [i ? o.teile[0][0] : 0, o.teile.at(-1)[0]], B = einst.filter((e) => e.seite >= a && e.seite <= b).map((e) => e.url); if (!B.length || !o.l) continue; const app = await einstellungen(B); if (!ok()) return; O[i] = { ...anwenden(o, app), app }; }
}
export async function starte(dateien, { stueck = '', blatt = '', mitKi = true, name: heisst, einst = [] } = {}) {
  if (dateien.some(istVideo)) return videoLesen(dateien, { stueck, mitKi });
  const ich = ++nr, ok = () => ich === nr && !!J, name = heisst || dateien[0].name; leserWeg(); J = { stand: 'liest', name, t: 'Öffnet die Datei …', p: 0, stueck, blatt, schl: [], pannen: [], log: [] }; sag({}); wach(true); const log = J.log, t00 = Date.now(), logt = (w, t) => { log.push(`${Math.round((Date.now() - t00) / 1000)} s ${w}: ${t}`); }; let Q0 = 0;
  try {
    const Q = await quelle(dateien); if (!ok()) return; Q0 = Q.length; if (Q.length > MAXS) throw { msg: `Das sind ${Q.length} Seiten. Höchstens ${MAXS} auf einmal, teile die PDF vorher auf.` };
    cacheSetze('notenauftrag', { dateien, stueck, blatt, mitKi, name, einst, u: Date.now() }); const S = [], N = Q.length, K = Q.map((q) => ['noten', RECHNER, q.datei.name, q.datei.size, q.datei.lastModified || 0, q.i].join('|')); sag({ schl: K }); let tFeld = 0, tZeile = 0, nZeilen = 10;      // gemessene Zeiten für ein Bildfeld und eine Notenzeile, daraus die Restzeit
    for (const [i, q] of Q.entries()) {
      const wo = N > 1 ? `Seite ${i + 1} von ${N}` : 'Liest die Noten', da = await cacheHole(K[i]); if (!ok()) return; let s, roh; if (da) { q.dreh = da.d; roh = da.roh; s = await seite(q); }
      else {
        const felder = 6 * Math.max(1, Math.ceil((1920 * (q.d ? 1.414 : 1.35)) / 320)); let t1 = 0; if (i && i % 6 === 0) leserWeg();      // hält den Speicher klein
        const L = await seiteLesen(q, (art, a, b) => { if (!ok()) return; if (art === 'laden') { if (a < b - 0.5) sag({ t: `Lädt einmalig den Notenleser: ${Math.round(a)} von ${Math.round(b)} MB`, p: 0, rest: 0 }); return; } if (art === 'start') return sag({ t: 'Startet den Notenleser …' }); const t = Date.now(), je = t - t1; t1 = t; let da, offen_; if (art === 'bild') { if (a > 1) tFeld = tFeld ? tFeld * 0.8 + je * 0.2 : je; da = 0.3 * Math.min(1, a / felder); offen_ = Math.max(0, felder - a) * tFeld + nZeilen * (tZeile || tFeld * 10); } else if (art === 'zeile') { if (a) tZeile = tZeile ? tZeile * 0.6 + je * 0.4 : je; nZeilen = b; da = 0.3 + (0.7 * a) / b; offen_ = (b - a) * (tZeile || tFeld * 10); } else return;
          sag({ t: art === 'bild' ? `${wo}: sucht die Notenlinien` : `${wo}: Notenzeile ${a + 1} von ${b}`, p: (0.92 * (i + da)) / N, rest: tFeld ? Math.max(1, Math.round((offen_ + (N - i - 1) * (felder * tFeld + nZeilen * (tZeile || tFeld * 10))) / 6e4)) : 0 }); }, ok, (t) => logt(wo, t)).catch(async (e) => { const m = String(e?.message || ''); if (N < 2 || !ok() || /^Laden|fetch|network|import/i.test(m)) throw e; J.pannen.push([i, /memory|allocat|RangeError/i.test(m) ? 'Der Speicher reichte nicht' : 'Diese Seite ließ sich nicht lesen']); leserWeg(); return { s: await seite(q), roh: [], panne: true }; });
        if (!ok()) return; ({ s, roh } = L); if (!roh.length && !L.panne && N > 1) J.pannen.push([i, 'Keine Notenzeilen gefunden']); if (!L.panne) await cacheSetze(K[i], { d: q.dreh || 0, roh });
      }
      S.push({ text: s.text, lese: q.lese || [], roh, info: roh.map(({ zeilen, extra, n, ...g }) => ({ ...g, g: 0, zeilen: n })) }); s.c.width = 0;
    }
    const A = anfaenge(S); if (!A.length) throw J.pannen.some((p) => p[1] !== 'Keine Notenzeilen gefunden') ? { roh: log.join(' ') } : { msg: 'Auf keiner Seite sind Notenzeilen zu erkennen.', rat: 'Es braucht gedruckte Noten mit fünf durchgehenden Linien. Bei Fotos hilft es, die Seite von oben, bei gutem Licht und ohne Rand zu fotografieren. Handschrift und reine Tabulatur kann der Leser nicht.' };
    const L = A.map((g, i) => ({ g, i })).filter(({ g }) => (g.start && (!g.titel || (!g.tempo && !S[g.s].text.length))) || (!g.start && g.punkte >= 2 && g.unsicher && g.text >= 4));
    if (mitKi && konto() && L.length) try { sag({ t: 'Liest Titel und Tempo …', p: 0.92, rest: 0 }); for (const x of L.slice(0, 40)) { const { c } = await seite(Q[x.g.s], 1500); x.bild = streifen(c, Math.max(x.g.von, x.g.y0 - 0.22), x.g.y0 + 0.01, 900); } await titelLesen(L.slice(0, 40), ok); for (const x of L) { if (x.titel) { x.g.start = true; x.g.titel ||= x.titel; x.g.wer ||= x.wer; } if (x.tempo) x.g.tempo ||= x.tempo; } } catch { toast('Titel und Tempo konnte die KI gerade nicht lesen. Du kannst sie eintippen.', { art: 'warn', ms: 6000 }); }
    if (!ok()) return; const O = await bilden(Q, S, A, [], ok); if (!O || !ok()) return; if (einst.length && mitKi && konto()) try { sag({ t: 'Liest die Einstellungen der App …', p: 0.99, rest: 0 }); await einstLesen(O, einst, ok); if (!ok()) return; } catch { toast('Die Einstellungen der App konnte die KI gerade nicht lesen. Du siehst ihre Bilder unten und kannst das Tempo eintippen.', { art: 'warn', ms: 8000 }); } sag({ stand: 'fertig', einst, Q, S, A, O, p: 1, t: '', kopf: [`${name}, ${Q0} Seiten`, navigator.userAgent] }); wach(false); leserWeg();
    if (!document.querySelector('dialog[open] .einlesen')) toast('Die Noten sind fertig gelesen. Du findest sie bei Musik unter Noten.', { ms: 9000 });
  } catch (x) { if (ich !== nr) return; console.warn('Noten einlesen', x); const [grund, rat] = deutung(x); logt('Ende', String(x?.roh || x?.message || x?.msg || x)); nr++; leserWeg(); wach(false); await cacheWeg('notenauftrag');
    sag({ stand: 'fehler', grund, rat, dateien, wahl: { stueck, blatt, mitKi, name: heisst, einst }, log: [`${name}, ${Q0} Seiten, ${dateien.map((f) => `${f.type || 'ohne Typ'} ${Math.round(f.size / 1024)} KB`).join(', ')}`, navigator.userAgent, ...log].join('\n') }); if (!document.querySelector('dialog[open] .einlesen')) toast(`${name}: ${grund}`, { art: 'warn', ms: 9000 }); }
}
/* Ein Stück, das sich nicht zusammensetzen ließ, noch einmal versuchen */
export async function nochmal(i) { const { Q, S, A, O } = J, ich = nr; leserWeg(); sag({ stand: 'liest', t: 'Setzt die Noten zusammen', p: 0.93, rest: 0 }); const N = await bilden(Q, S, A, O.filter((_, k) => k !== i), () => ich === nr); if (N) sag({ stand: 'fertig', O: N }); leserWeg(); }
/* Grenzen der Stücke ändern, ohne die Seiten noch einmal zu lesen */
export async function neuTeilen(f) { const { Q, S, A, O } = J, ich = nr; f(A); sag({ stand: 'liest', t: 'Setzt die Noten zusammen', p: 0.93, rest: 0 }); const N = await bilden(Q, S, A, O, () => ich === nr); if (N) sag({ stand: 'fertig', O: N }); leserWeg(); }
export const setzeStueck = (i, t) => sag({ O: J.O.map((o, k) => (k === i ? { ...o, ...t } : o)) });
