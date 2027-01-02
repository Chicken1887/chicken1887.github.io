/* Gesundheit: rechnet mit den Werten von Garmin auf dem Gerät (eigener Normalbereich, Zusammenhänge zwischen den Bereichen) und schreibt auf Knopfdruck die Auswertung des Tages mit Studien. Ältere werden klein gemacht und je Monat zusammengefasst */
import { useState, useEffect } from '../lib/preact.js';
import { liste, hole, setze, loesche, wert, setWert, abgleich } from './store.js';
import { heute, plus, plusMonat, wtag, abstand, minuten, ausMinuten, fmt, useTakt } from './zeit.js';
import { freiAm, summeProTag, tagesplan, schulbus, istSpiel } from './plan.js';
import { kiJson, worker, workerStand } from './ki.js';
import { konto } from './konto.js';
import { pmc, studien } from './quellen.js';
import { garminAbgleich } from './garmin.js';

/* Schlüssel: [Name, Einheit, Nachkommastellen, gut wenn höher (1) oder niedriger (-1), kurzer Name] */
export const WERTE = { schlaf: ['Schlaf', 'Std.', 1, 1, 'Schlaf'], schlafnote: ['Schlafnote', 'von 100', 0, 1, 'Schlafnote'], hrv: ['Herzfrequenzvariabilität', 'ms', 0, 1, 'HRV'], ruhepuls: ['Ruhepuls', 'pro Min.', 0, -1, 'Ruhepuls'], bb: ['Body Battery', 'höchstens', 0, 1, 'Body Battery'], stress: ['Stress', 'von 100', 0, -1, 'Stress'], schritte: ['Schritte', '', 0, 0, 'Schritte'], tief: ['Tiefschlaf', 'Std.', 1, 1, 'Tiefschlaf'], rem: ['REM-Schlaf', 'Std.', 1, 1, 'REM-Schlaf'] };
const mittel = (l) => l.reduce((a, b) => a + b, 0) / l.length, z = (v, s = 0) => (+v).toLocaleString('de-DE', { maximumFractionDigits: s });
export const mitte = (l) => { const s = [...l].sort((a, b) => a - b), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
export const reihe = (k, n = 28) => Array.from({ length: n }, (_, i) => { const t = plus(heute(), i - n + 1), v = hole('tag', t)?.[k]; return [t, v > 0 ? v : null]; });
/* Minuten nach 18 Uhr, damit 23:40 und 0:20 nebeneinander liegen */
export const nacht = (u) => (minuten(u) - 1080 + 1440) % 1440;

/* ---------- Heute im Vergleich zum eigenen Normalbereich (28 Tage davor). Schlaf wird mit gleichen Tagen verglichen: Nächte vor der Schule sind kürzer als freie.
   Ferien kennt nur der Kalender, den merkt sich kenne(), weil lage() an vielen Stellen ohne ihn gerufen wird ---------- */
let kalZ = null; export const kenne = (kal) => { if (kal?.fer) kalZ = kal; };
const freierTag = (t) => (kalZ ? tagesplan(kalZ, t).frei : wtag(t) > 4);
export function lage() {
  const o = [];
  for (const [k, [n, e, s, gut, kurz]] of Object.entries(WERTE)) {
    const r = reihe(k, 30).filter((x) => x[1] !== null); if (!r.length) continue; const [tag, v] = r.at(-1); if (abstand(heute(), tag) > 2) continue;
    let vor = r.slice(0, -1).map((x) => x[1]), gleich = ''; if (k === 'schlaf') { const f = freierTag(tag), g = reihe(k, 43).filter((x) => x[1] !== null && x[0] < tag && freierTag(x[0]) === f).slice(-20).map((x) => x[1]); if (g.length > 6) { vor = g; gleich = f ? 'frei' : 'schule'; } } if (vor.length < 7) { o.push({ k, n, e, s, kurz, gut, tag, v }); continue; }
    const m = mittel(vor), sd = Math.max(Math.sqrt(mittel(vor.map((x) => (x - m) ** 2))), Math.abs(m) * 0.02), q = (v - m) / sd;
    o.push({ k, n, e, s, kurz, gut, tag, v, m, sd, q, gleich, von: m - sd, bis: m + sd, stufe: Math.abs(q) < 1 ? 0 : Math.abs(q) < 2 ? 1 : 2, art: Math.abs(q) < 1 || !gut ? '' : q * gut > 0 ? 'gut' : 'schlecht' });
  }
  return o;
}
export const lageWort = (x) => (x.m === undefined ? 'noch zu wenig Tage' : !x.stufe ? 'normal für dich' : `${x.stufe > 1 ? 'deutlich' : 'etwas'} ${(['schlaf', 'tief', 'rem', 'schritte'].includes(x.k) ? ['mehr', 'weniger'] : ['höher', 'niedriger'])[x.q > 0 ? 0 : 1]} als sonst`);
/* Schlaf, Schlafnote und Body Battery messen dasselbe und zählen zusammen einmal. Die Schwellen sind an Zufallswerten eingestellt: „Ruhe“ kommt dort an etwa 4 von 100 Tagen.
   Mindestens zwei Gruppen müssen aus dem Rahmen fallen, oder die Nacht war sehr kurz */
export function form(l = lage()) {
  const w = l.filter((x) => ['schlaf', 'schlafnote', 'hrv', 'ruhepuls', 'bb', 'stress'].includes(x.k) && x.q !== undefined); if (w.length < 2) return null;
  const G = [['schlaf', 'schlafnote', 'bb'], ['hrv'], ['ruhepuls'], ['stress']].map((g) => w.filter((x) => g.includes(x.k)).map((x) => -x.q * x.gut)).filter((g) => g.length).map((g) => Math.max(-1, Math.min(3, mittel(g)))), p = G.reduce((a, b) => a + b, 0), viele = G.filter((x) => x >= 1).length > 1, kurz = (w.find((x) => x.k === 'schlaf')?.q ?? 0) < -2.5;
  const wer = ((l) => (l.length > 3 ? `${l.slice(0, 2).join(', ')} und ${l.length - 2} weitere Werte` : l.length > 1 ? `${l.slice(0, -1).join(', ')} und ${l.at(-1)}` : l.join('')))(w.filter((x) => x.art === 'schlecht').map((x) => x.kurz));
  const Q = ['schlaf', 'hrv', 'ruhepuls'].map((k) => w.find((x) => x.k === k && x.art === 'schlecht')).find(Boolean), zahl = !Q ? `${wer} schlechter als sonst` : Q.k === 'schlaf' ? `Nur ${z(Q.v, 1)} statt sonst ${z(Q.m, 1)} Stunden geschlafen` : `${Q.k === 'hrv' ? 'Deine HRV' : 'Dein Ruhepuls'} liegt bei ${z(Q.v)} statt sonst ${z(Q.m)}`;
  return p >= 5.5 && viele ? { s: 2, t: 'Dein Körper braucht heute Ruhe', x: zahl } : (p >= 3.5 && viele) || kurz ? { s: 1, t: 'Heute eher locker', x: zahl } : { s: 0, t: p <= -2.5 ? 'Du bist richtig gut erholt' : 'Du bist normal erholt', x: wer ? wer + ' etwas schlechter als sonst' : 'Alle Werte in deinem Bereich' };
}

/* ---------- Zusammenhänge: vergleicht zwei Gruppen eigener Tage. Zufall wird durch 2000-faches Mischen abgeschätzt. Weil viele Paare geprüft werden,
   muss er deutlich unwahrscheinlicher sein als bei einem (Benjamini-Hochberg, 5 %) ---------- */
export function tafel(kal, n = 240) {
  const sport = summeProTag('training'), S = {}, o = []; for (const p of liste('partien')) { const a = p.acc?.[p.ich === 'w' ? 0 : 1], t = p.t && new Date(p.t < 1e12 ? p.t * 1000 : p.t); if (a > 0 && t) { const d = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; (S[d] ||= []).push(a); } }
  for (let i = 0; i < n; i++) { const t = plus(heute(), -i), d = hole('tag', t); if (!d) continue; const g = plus(t, -1); o.push({ ...d, tag: t, gestern: sport[g] || (hole('tag', g) ? 0 : null), gschritte: hole('tag', g)?.schritte, schach: S[t] ? mittel(S[t]) : null, schule: kal?.fer?.d ? wtag(t) < 5 && !freiAm(kal.fer, t) : null, spaet: d.bett ? nacht(d.bett) : null }); }
  return o;
}
export function pruefe(a, b) {
  const alle = [...a, ...b], d = mittel(a) - mittel(b); let s = 7, n = 0; const zufall = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 2000; k++) { for (let i = 0; i < a.length; i++) { const j = i + Math.floor(zufall() * (alle.length - i)); [alle[i], alle[j]] = [alle[j], alle[i]]; } let x = 0, y = 0; alle.forEach((v, i) => (i < a.length ? (x += v) : (y += v))); if (Math.abs(x / a.length - y / b.length) >= Math.abs(d) - 1e-9) n++; }
  return { ma: mittel(a), mb: mittel(b), na: a.length, nb: b.length, d, p: (n + 1) / 2001 };
}
export function muster(kal) {
  const T = tafel(kal), ja = (k) => T.map((x) => x[k]).filter((v) => v > 0), sl = ja('schlaf'); if (T.length < 14) return { l: [], n: 0, tage: T.length };
  const G = sl.filter((v) => v < 7).length >= 6 && sl.filter((v) => v >= 7).length >= 6 ? 7 : sl.length ? Math.round(mitte(sl) * 2) / 2 : 7, sp = ja('spaet').length ? mitte(ja('spaet')) + 30 : null, sm = ja('gschritte').length ? mitte(ja('gschritte')) : null, kurz = (x) => (x.schlaf > 0 ? x.schlaf < G : null), viel = (x) => (x.gestern === null ? null : x.gestern >= 45), W = (k, v) => `${z(v, WERTE[k]?.[2] ?? 1)}${{ schlaf: ' Std.', hrv: ' ms' }[k] || ''}`;
  const N = `Nach Nächten unter ${z(G, 1)} Stunden`, A = [
    ['schach', kurz, 'schach', (v) => `${N} spielst du Schach mit ${z(v.ma, 1)} % Genauigkeit, sonst mit ${z(v.mb, 1)} %.`, ['Schlaf', 'Schach']],
    ['schlafhrv', kurz, 'hrv', (v) => `${N} liegt deine HRV bei ${W('hrv', v.ma)}, sonst bei ${W('hrv', v.mb)}.`, ['Schlaf', 'HRV']],
    ['schlafpuls', kurz, 'ruhepuls', (v) => `${N} liegt dein Ruhepuls bei ${z(v.ma, 1)}, sonst bei ${z(v.mb, 1)}.`, ['Schlaf', 'Ruhepuls']],
    ['schlafstress', kurz, 'stress', (v) => `${N} misst die Uhr am Tag Stress ${z(v.ma)}, sonst ${z(v.mb)}.`, ['Schlaf', 'Stress']],
    ['sportschlaf', viel, 'schlaf', (v) => `Nach Tagen mit mindestens 45 Minuten Sport schläfst du ${W('schlaf', v.ma)}, sonst ${W('schlaf', v.mb)}`, ['Sport', 'Schlaf']],
    ['sporthrv', viel, 'hrv', (v) => `Nach Tagen mit mindestens 45 Minuten Sport liegt deine HRV bei ${W('hrv', v.ma)}, sonst bei ${W('hrv', v.mb)}.`, ['Sport', 'HRV']],
    ['schule', (x) => x.schule, 'schlaf', (v) => `Vor Schultagen schläfst du ${W('schlaf', v.ma)}, vor freien Tagen ${W('schlaf', v.mb)}`, ['Schule', 'Schlaf']],
    ['schulstress', (x) => x.schule, 'stress', (v) => `An Schultagen misst die Uhr Stress ${z(v.ma)}, an freien Tagen ${z(v.mb)}.`, ['Schule', 'Stress']],
    ['schritte', (x) => (x.gschritte > 0 && sm ? x.gschritte > sm : null), 'schlaf', (v) => `Nach Tagen mit mehr als ${z(Math.round(sm / 500) * 500)} Schritten schläfst du ${W('schlaf', v.ma)}, sonst ${W('schlaf', v.mb)}`, ['Schritte', 'Schlaf']],
    ['spaetnote', (x) => (x.spaet > 0 && sp ? x.spaet > sp : null), 'schlafnote', (v) => `Schläfst du nach ${ausMinuten((Math.round(sp / 5) * 5 + 1080) % 1440)} Uhr ein, ist deine Schlafnote ${z(v.ma)}, sonst ${z(v.mb)}.`, ['Einschlafzeit', 'Schlafnote']],
    ['spaethrv', (x) => (x.spaet > 0 && sp ? x.spaet > sp : null), 'hrv', (v) => `Schläfst du nach ${ausMinuten((Math.round(sp / 5) * 5 + 1080) % 1440)} Uhr ein, liegt deine HRV bei ${W('hrv', v.ma)}, sonst bei ${W('hrv', v.mb)}.`, ['Einschlafzeit', 'HRV']],
  ]; const l = []; let n = 0;
  for (const [id, wo, k, text, paar] of A) { const a = [], b = []; for (const x of T) { const g = wo(x), v = x[k]; if (g === null || g === undefined || !(v > 0)) continue; (g ? a : b).push(v); } if (a.length < 6 || b.length < 6) continue; n++; const v = pruefe(a, b); l.push({ id, paar, t: text(v), ...v, sicher: v.p < 0.005 ? 'deutlich' : 'schwach' }); }
  l.sort((a, b) => a.p - b.p); return { l: l.slice(0, l.reduce((m, x, i) => (x.p <= (0.05 * (i + 1)) / n ? i + 1 : m), 0)), n, tage: T.length, grenze: G };
}

/* ---------- Schlafenszeit für morgen ---------- */
/* Wann er aufstehen muss. An Schultagen zählt, wie lange vor der ersten Stunde er sonst aufsteht: Fällt sie aus, rückt der Wecker mit. Er muss aber immer den Bus erreichen:
   Abfahrt minus Fußweg minus die Zeit, die er morgens sonst braucht (aus Garmin, ohne genug Tage 45 Minuten). Es gilt der frühere Wert */
const wachZeiten = (kal) => Array.from({ length: 42 }, (_, i) => hole('tag', plus(heute(), -i))).filter((x) => x?.auf && minuten(x.auf) > 240 && minuten(x.auf) < 780).map((x) => ({ auf: minuten(x.auf), P: tagesplan(kal, x.id) }));
const losZeit = (b) => minuten(b.q) - (b.f.weg ?? 5);
export function busgrenze(kal, t, von, T = wachZeiten(kal)) {
  const b = von && schulbus(t, von); if (!b) return null; const l = T.filter((x) => x.P.e).slice(0, 20).map((x) => (x.P.bus ? losZeit(x.P.bus) - x.auf : 0)).filter((x) => x >= 15 && x < 150); return losZeit(b) - (l.length > 3 ? mitte(l) : 45);
}
export function weckzeit(kal, t, von) {
  const T = wachZeiten(kal), P = tagesplan(kal, t), s = von === undefined ? P.von : von, W = (f) => T.filter((x) => x.P.frei === f).slice(0, 20).map((x) => x.auf), fest = P.auf ?? 1440;      // fest: früher Termin, auch an freien Tagen
  if (!s && P.frei) { const w = W(true); return Math.min(fest, w.length > 3 ? mitte(w) : 545); }
  const w = W(false); if (!s) return Math.min(fest, w.length > 3 ? mitte(w) : 420);      // Werktag, aber der Stundenplan fehlt: nicht als frei behandeln
  const m = minuten(s), ab = T.filter((x) => x.P.e).slice(0, 20).map((x) => minuten(x.P.von) - x.auf).filter((x) => x > 20 && x < 200), bus = busgrenze(kal, t, s, T);
  return Math.min(ab.length > 3 ? m - mitte(ab) : Math.min(w.length > 3 ? mitte(w) : 1440, m - 75), bus ?? 1440, fest);
}
/* bett: nie später als sonst und höchstens 45 Minuten früher, sonst hält sich keiner daran. std: so viel Schlaf wird es dann. spaet: die Zeit ist schon vorbei, rest sagt, was noch bleibt */
export function schlafplan(kal, d = new Date()) {
  const m = d.getHours() * 60 + d.getMinutes(), t = m < 300 ? heute() : plus(heute(), 1), Q = tagesplan(kal, t), ziel = wert('schlafziel', 8.5), frei = (x) => tagesplan(kal, x).frei, N = Array.from({ length: 28 }, (_, i) => hole('tag', plus(heute(), -i))).filter((x) => x?.bett), auf = Math.round(weckzeit(kal, t) / 5) * 5, lang = Q.frei && auf >= 480;      // lang: ausschlafen. Muss er an einem freien Tag früh raus, gilt die Bettzeit wie vor der Schule
  const B = N.map((x) => nacht(x.bett)), wie = N.filter((x) => frei(x.id) === lang).map((x) => nacht(x.bett)), ueblich = wie.length > 4 ? mitte(wie) : B.length > 4 ? mitte(B) : null, spaetestens = lang ? 345 : 300, wunsch = auf + 360 - ziel * 60 - 15;      // Minuten nach 18 Uhr, 345 ist 23:45
  let b = Math.min(wunsch, spaetestens, ueblich ?? 1e9); if (ueblich !== null) b = Math.max(b, Math.min(ueblich, spaetestens) - 45); b = Math.ceil(b / 5) * 5;
  const jetzt = (m - 1080 + 1440) % 1440, spaet = jetzt < 660 && jetzt > b + 10, std = (x) => Math.round(((auf + 360 - x - 15) / 60) * 10) / 10;
  return { tag: t, auf: ausMinuten(auf), bett: ausMinuten((b + 1080) % 1440), ziel, std: std(b), spaet, rest: spaet ? Math.max(0, std(jetzt)) : null, frueher: ueblich === null ? 0 : Math.max(0, Math.round((ueblich - b) / 5) * 5), erste: Q.von, frei: Q.frei, unklar: !Q.schule, schwankt: B.length > 6 ? Math.round(Math.sqrt(mittel(B.map((x) => (x - mittel(B)) ** 2)))) : null };
}
const um = (t) => t.replace(/^0/, '');
export const bettSatz = (p) => (p.spaet ? `Leg dich jetzt hin, dann sind es noch etwa ${z(p.rest, 1)} Stunden Schlaf bis ${um(p.auf)}.` : `Geh um ${um(p.bett)} ins Bett, dann sind es etwa ${z(p.std, 1)} Stunden Schlaf bis ${um(p.auf)}.`);

/* ---------- Themen der Tagesauswertung. Die Suche nach Studien steht fest, damit sie nicht von der KI abhängt ---------- */
const THEMEN = {
  schlafdauer: ['Schlafdauer', 'TITLE:(sleep) AND TITLE_ABS:("sleep duration" OR "sleep extension") AND TITLE_ABS:(adolescent OR student OR athlete) AND TITLE_ABS:(performance OR injury)', (L) => schlecht(L, 'schlaf')],
  rhythmus: ['Regelmäßiger Schlaf', 'TITLE:("sleep regularity" OR "social jetlag" OR "sleep variability" OR "irregular sleep")', (L, p) => (p?.schwankt > 55 ? 2 : p?.schwankt > 40 ? 1 : 0)],
  hrv: ['HRV und Erholung', 'TITLE:("heart rate variability") AND TITLE_ABS:(athlete OR training) AND TITLE_ABS:(recovery)', (L) => schlecht(L, 'hrv')],
  ruhepuls: ['Ruhepuls', 'TITLE:("resting heart rate") AND TITLE_ABS:(fitness OR training OR illness)', (L) => schlecht(L, 'ruhepuls')],
  stress: ['Stress abbauen', 'TITLE:(stress) AND TITLE_ABS:(students OR adolescents) AND TITLE_ABS:("breathing" OR "mindfulness" OR "physical activity") AND TITLE_ABS:(intervention)', (L) => schlecht(L, 'stress')],
  schlafsport: ['Sport und Schlaf', 'TITLE:(exercise OR "physical activity") AND TITLE:(sleep) AND TITLE_ABS:(adolescent OR young)', () => 0],
  denken: ['Schlaf und Denken', 'TITLE:(sleep) AND TITLE_ABS:("cognitive performance" OR attention OR "academic performance") AND TITLE_ABS:(adolescent OR student)', (L, p, M) => (M.l.some((x) => x.id === 'schach') ? 1 : 0)],
  bildschirm: ['Bildschirm am Abend', 'TITLE:(sleep) AND TITLE:(screen OR smartphone OR "electronic devices" OR "blue light")', (L, p) => (schlecht(L, 'schlafnote') ? 1 : 0)],
  licht: ['Licht am Morgen', 'TITLE:("light exposure" OR "bright light" OR "morning light" OR daylight) AND TITLE_ABS:(sleep) AND TITLE_ABS:(circadian)', () => 0],
  spiel: ['Erholung nach dem Spiel', 'TITLE:(soccer OR football) AND TITLE_ABS:(recovery) AND TITLE_ABS:("post-match" OR "after match" OR "match-play")', (L, p, M, E) => (E.nach ? 3 : 0)],
  vorspiel: ['Schlaf vor dem Spiel', 'TITLE:(sleep) AND TITLE:(athlete OR soccer OR football) AND TITLE_ABS:(competition OR match OR performance)', (L, p, M, E) => (E.vor ? 3 : 0)],
  verletzung: ['Verletzungen vorbeugen', 'TITLE:(soccer OR football) AND TITLE:("injury prevention" OR "FIFA 11+" OR "neuromuscular training")', () => 0],
  belastung: ['Belastung steuern', 'TITLE:("training load" OR "workload") AND TITLE_ABS:(injury) AND TITLE_ABS:(youth OR adolescent OR soccer)', (L, p, M, E) => (E.viel ? 2 : 0)],
};
const schlecht = (L, k) => { const x = L.find((y) => y.k === k); return x?.art === 'schlecht' ? x.stufe + 0.5 : 0; };
/* Sammlung berichte: ein Eintrag je Tag (id ist der Tag) und je älterem Monat eine Zusammenfassung (id 'monat-2026-10') */
export const berichte = () => liste('berichte').filter((x) => !x.monat).sort((a, b) => (a.id < b.id ? 1 : -1));
export const monatsberichte = () => liste('berichte').filter((x) => x.monat).sort((a, b) => (a.id < b.id ? 1 : -1));
function thema(L, p, M, kal) {
  const E = { vor: [0, 1].some((i) => kal.tag(plus(heute(), i), { stunden: false }).some(istSpiel)), nach: kal.tag(plus(heute(), -1), { stunden: false }).some(istSpiel) }, sp = summeProTag('training'), s7 = (a) => { let s = 0; for (let i = a; i < a + 7; i++) s += sp[plus(heute(), -i)] || 0; return s; }; E.viel = s7(0) > 150 && s7(0) > ((s7(7) + s7(14) + s7(21)) / 3) * 1.5;
  const B = berichte(), her = (k) => { const b = B.find((x) => x.thema === k && x.id !== heute()); return b ? abstand(heute(), b.id) : 60; };
  return Object.keys(THEMEN).map((k) => [k, her(k) < 6 ? -5 + her(k) / 10 : THEMEN[k][2](L, p, M, E) + Math.min(her(k), 60) / 40]).sort((a, b) => b[1] - a[1])[0][0];
}
export async function studienZu(k) {
  const [, q] = THEMEN[k], n = berichte().filter((b) => b.thema === k).flatMap((b) => (b.quellen || []).map((x) => x.id)), frisch = (l) => l.filter((x) => !n.includes(x.id) && x.x.length > 300);
  let l = []; try { l = await pmc(q, 14, true); if (frisch(l).length < 4) l = [...l, ...(await pmc(q, 10))]; } catch { l = await studien(THEMEN[k][1].replace(/TITLE(_ABS)?:|[()"]|\b(AND|OR)\b/g, ' ').replace(/\s+/g, ' ').slice(0, 120), 8).catch(() => []); }
  const g = { Metaanalyse: 3, 'Systematische Übersicht': 2.5, Übersicht: 1.5, Zufallsversuch: 1 }, da = new Set(); l = (frisch(l).length >= 2 ? frisch(l) : l).filter((x) => !da.has(x.id) && da.add(x.id));
  return l.map((x, i) => [x, (g[x.typ] || 0) + Math.min(2, Math.log10((x.zitiert || 0) + 1)) + (x.jahr >= 2018 ? 0.6 : 0) - i * 0.12]).sort((a, b) => b[1] - a[1]).slice(0, 4).map((x) => x[0]);
}
/* Alles, was die KI über die Gesundheit wissen darf, als Text */
export function gesundText(kal, L = lage(), M = muster(kal)) {
  const zeile = (d) => { const x = hole('tag', d); return x && Object.keys(WERTE).some((k) => x[k] > 0) ? `${fmt(d)}: ${Object.entries(WERTE).filter(([k]) => x[k] > 0).map(([k, w]) => `${w[4]} ${z(x[k], w[2])}`).join(', ')}${x.bett ? `, eingeschlafen ${x.bett}, wach ${x.auf || '?'}` : ''}` : ''; }, tr = liste('training').filter((x) => abstand(heute(), x.tag) < 10).sort((a, b) => (a.tag < b.tag ? 1 : -1)), p = schlafplan(kal);
  return [L.length ? 'Werte im Vergleich zum eigenen Normalbereich: ' + L.map((x) => `${x.n} ${z(x.v, x.s)} ${x.e}${x.m !== undefined ? ` (Schnitt ${z(x.m, x.s)}, ${lageWort(x)})` : ''}`).join('; ') : 'Keine aktuellen Messwerte.', 'Letzte Nächte und Tage:\n' + Array.from({ length: 7 }, (_, i) => zeile(plus(heute(), -i))).filter(Boolean).join('\n'), tr.length ? 'Training: ' + tr.map((x) => `${fmt(x.tag)} ${x.art} ${x.min} Min.${x.km > 0 ? ` ${z(x.km, 1)} km` : ''}${x.puls ? ` Puls ${x.puls}` : ''}`).join('; ') : '', M.l.length ? 'Zusammenhänge in seinen Daten: ' + M.l.map((x) => `${x.t} (${x.na} gegen ${x.nb} Tage, ${x.sicher})`).join(' ') : '', p ? `Nächster Morgen: aufstehen etwa ${p.auf}${p.erste ? `, erste Stunde ${p.erste}` : ', frei'}. Vorschlag: um ${p.bett} ins Bett, das sind ${z(p.std, 1)} Stunden Schlaf, sein Ziel sind ${z(p.ziel, 1)}.${p.schwankt ? ` Einschlafzeit schwankt um ${p.schwankt} Minuten.` : ''}` : ''].filter(Boolean).join('\n');
}
export const REGEL = 'Keine Diagnosen, keine Medikamente, keine Nahrungsergänzung, keine Kalorien und kein Gewicht. Sind Werte über mehrere Tage auffällig oder gibt es Beschwerden, rate zu einem Gespräch mit Arzt, Eltern oder Trainer.';
export async function schreibe(kal, schritt = () => {}) {
  const L = lage(), M = muster(kal), p = schlafplan(kal), k = thema(L, p, M, kal); schritt('Sucht passende Studien'); const S = await studienZu(k); if (!S.length) throw { msg: 'Die Studiensuche ist gerade nicht erreichbar.' };
  schritt('Vergleicht sie mit deinen Werten');
  const { json: j, anbieter, modell } = await kiJson(`Schreibe die tägliche Gesundheitsauswertung für einen Schüler in der Oberstufe, der Fußball spielt. Deutsch, per Du, klar, ohne Floskeln.

Seine Daten:
${gesundText(kal, L, M)}

Thema heute: ${THEMEN[k][0]}

Studien:
${S.map((x, i) => `[${i + 1}] ${x.t} (${x.jahr}, ${x.typ || 'Studie'})\n${x.x.slice(0, 1700)}`).join('\n\n')}

Regeln: Nur Zahlen aus den Daten und Aussagen aus den Studien. Sag ehrlich, wenn eine Studie nur bedingt zu ihm passt (Alter, Profis, wenige Teilnehmer). ${REGEL}
Form: {"titel":"Kernaussage für ihn, höchstens 60 Zeichen","befund":"2 bis 3 Sätze: was an seinen Werten heute auffällt oder gut ist, mit Zahlen","forschung":[{"nr":1,"satz":"Was die Studie fand, mit Größe des Effekts wenn genannt, und wie belastbar das ist. Höchstens 2 Sätze"}],"heute":["1 bis 3 konkrete Dinge für heute oder heute Abend, passend zu seinen Zeiten"],"grenze":"1 Satz, was die Daten nicht sagen können"}
Nimm nur Studien auf, die wirklich passen, höchstens 3.`, { stufe: 'stark', max: 2200, frisch: true, privat: true, form: (x) => typeof x.titel === 'string' && typeof x.befund === 'string' && Array.isArray(x.forschung) && Array.isArray(x.heute) });
  const nr = j.forschung.filter((x) => S[x.nr - 1] && x.satz).slice(0, 3);
  return setze('berichte', { id: heute(), thema: k, name: THEMEN[k][0], titel: String(j.titel).slice(0, 90), befund: String(j.befund), forschung: nr.map((x) => ({ satz: String(x.satz), q: x.nr - 1 })), heute: j.heute.slice(0, 3).map(String), grenze: String(j.grenze || ''), quellen: S.map(({ id, t, jahr, au, quelle, x, zitiert, url, frei, typ, apa, doi }) => ({ id, t, jahr, au: au.slice(0, 7), quelle, x: x.slice(0, 1400), zitiert, url: url || doi, frei, typ, apa })), wer: `${anbieter}, ${modell}` });
}

/* ---------- Garmin beim Öffnen abgleichen ---------- */
let holt = null;
export const garminHolen = async (n) => { const r = await (holt ??= garminAbgleich(n).finally(() => { holt = null; })); setWert('garminzeit', Date.now()); return r; };
export function useGarmin(sagt = () => {}) {
  const da = !!worker.stand?.garmin, [q, s] = useState({ l: false, f: '' }), hol = async (n = 28) => { s({ l: true, f: '' }); try { const r = await garminHolen(n); s({ l: false, f: r.fehlt.length ? `Ohne: ${r.fehlt.join(', ')}` : '' }); if (r.neu) sagt(r.neu); } catch (e) { s({ l: false, f: e.msg || 'Garmin hat nicht geantwortet.' }); } };
  useEffect(() => { if (da && !holt && Date.now() - wert('garminzeit', 0) > 45 * 6e4) hol(wert('garminzeit', 0) ? 7 : 28); }, [da]); return { da, hol, ...q };
}

/* ---------- Ablage: vergangene Tage ohne die langen Kurzfassungen der Studien speichern, Monate vor dem letzten zu einem Eintrag zusammenfassen ---------- */
const kiDa = async () => wert('kiGesundheit', false) && !!konto() && (await workerStand())?.version >= 2;
const klein = (b) => { const da = new Set(b.forschung.map((x) => x.q)); setze('berichte', { ...b, s: 1, quellen: b.quellen.map(({ x, ...q }, i) => (da.has(i) ? q : { id: q.id })) }); };
/* Durchschnitt je Wert in einem Monat, nur mit mindestens fünf Tagen */
const schnitte = (m) => { const T = liste('tag').filter((x) => x.id.startsWith(m)); return Object.fromEntries(Object.keys(WERTE).map((k) => [k, T.map((x) => x[k]).filter((v) => v > 0)]).filter((x) => x[1].length >= 5).map(([k, v]) => [k, Math.round(mittel(v) * 100) / 100])); };
async function fasse(m, L) {
  const id = `monat-${m}`, name = fmt(`${m}-01`, { month: 'long', year: 'numeric' }), W = schnitte(m), vor = schnitte(plusMonat(`${m}-01`, -1).slice(0, 7)), w = Object.entries(W).map(([k, v]) => [k, v, vor[k] ?? null]); let text = '', wer = '';
  if (L.length > 2 && (await kiDa().catch(() => false))) try {
    const { json: j, anbieter, modell } = await kiJson(`Fasse die Gesundheitsauswertungen eines Monats für einen jungen Menschen zusammen, der noch zur Schule geht. Deutsch, per Du, klar, ohne Floskeln.\n\nMonat: ${name}\nDurchschnitte: ${w.map(([k, v, a]) => `${WERTE[k][0]} ${z(v, WERTE[k][2])}${a ? ` (Vormonat ${z(a, WERTE[k][2])})` : ''}`).join(', ') || 'keine'}\n\nAuswertungen:\n${L.map((b) => `${fmt(b.id)}: ${b.titel}. ${b.befund}`).join('\n').slice(0, 9000)}\n\nRegeln: Nur was hier steht. ${REGEL}\nForm: {"text":"4 bis 6 Sätze: was sich wiederholt hat, was besser oder schlechter wurde, was am meisten geholfen hat"}`, { stufe: 'stark', max: 1200, privat: true, form: (x) => typeof x.text === 'string' && x.text.length > 40 });
    text = j.text; wer = `${anbieter}, ${modell}`;
  } catch {}
  const l = L.filter((b) => hole('berichte', b.id)), alt = hole('berichte', id), P = [...(alt?.punkte || []), ...l.map((b) => ({ tag: b.id, name: b.name, titel: b.titel }))].filter((x, i, A) => A.findIndex((y) => y.tag === x.tag) === i).sort((a, b) => (a.tag < b.tag ? -1 : 1)); if (!l.length) return;
  const F = [...(alt?.funde || []), ...l.flatMap((b) => b.forschung.filter((x) => b.quellen[x.q]?.t).slice(0, 1).map((x) => { const q = b.quellen[x.q]; return { name: b.name, satz: x.satz, t: q.t, jahr: q.jahr, typ: q.typ || '', url: q.url || '' }; }))].filter((x, i, A) => A.findIndex((y) => y.name === x.name) === i).slice(0, 8);
  setze('berichte', { id, monat: m, titel: name, name: 'Zusammenfassung', befund: text || alt?.befund || '', wer: text ? wer : alt?.wer || '', n: P.length, werte: w.length ? w : alt?.werte || [], punkte: P, funde: F, forschung: [], heute: [], quellen: [], grenze: '' }); l.forEach((b) => loesche('berichte', b.id));
}
/* Zusammengefasst wird ein Monat, sobald der übernächste beginnt: der Januar am 1. März. Vorher einmal abgleichen, damit keine Auswertung vom anderen Gerät fehlt */
let raeumt = null;
export const raeumeAuf = () => (raeumt ??= (async () => {
  berichte().filter((b) => b.id < heute() && !b.s && b.quellen).forEach(klein);
  const G = {}, bis = plusMonat(heute(), -1); for (const b of berichte()) if (b.id < bis) (G[b.id.slice(0, 7)] ||= []).push(b); for (const m of Object.keys(G).sort()) await fasse(m, G[m]);
})().finally(() => { raeumt = null; }));
export function useAblage() { const da = !konto() || abgleich.zeit > 0; useEffect(() => { if (!da) return; const t = setTimeout(raeumeAuf, 1500); return () => clearTimeout(t); }, [da, heute()]); }

/* ---------- Die Auswertung von heute. Am nächsten Tag verschwindet sie von der Übersicht und liegt dann unter Verlauf, eine neue startet der Nutzer selbst ---------- */
let lauf = null;
export function useBericht(kal) {
  useTakt(60000); useAblage(); const h = heute(), b = hole('berichte', h), [st, s] = useState(''), [f, sf] = useState(''), an = wert('kiGesundheit', false), da = lage().length > 0; useEffect(() => sf(''), [h]);
  const los = async () => { if (lauf) return; sf(''); try { lauf = schreibe(kal, s); await lauf; } catch (e) { sf(e?.msg || 'Die Auswertung hat nicht geklappt.'); } lauf = null; s(''); };
  return { b, l: st || (lauf ? 'Schreibt' : ''), f, los, an, da };
}
