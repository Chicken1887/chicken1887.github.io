/* Bereich „Ich“, Werte von 1 bis 100: alle Faktoren mit ihren Gewichten, für jeden Tag auf dem Gerät gerechnet.
   70 ist ein normaler Tag. Was fehlt, zählt nicht mit, die übrigen Faktoren wiegen dann entsprechend mehr.
   Gewichte ändern: nur BEREICHE anfassen, zusammen 100 je Bereich. Die eigene Bewertung zählt nur an Tagen, an denen es eine gibt (EIGEN) */
import { liste, hole, wert } from './store.js';
import { heute, plus, wtag, abstand, minuten, ausMinuten, iso } from './zeit.js';
import { stunden, freiAm, summeProTag, sportart, SPORTARTEN } from './plan.js';
import { nacht, schlafplan } from './gesund.js';

export const EIGEN = 35, NORMAL = 70, MINDEST = 25;
export const BEREICHE = {
  mental: { n: 'Mentale Gesundheit', g: { Schlaf: { nacht: 16, naechte: 8, note: 6, rhythmus: 6 }, Belastung: { schule: 12, pruefung: 9, frei: 7, beginn: 4 }, Körper: { stress: 8, hrv: 5, puls: 3 }, 'Was guttut': { termine: 9, bewegung: 7 } } },
  gesund: { n: 'Gesundheit', g: { Schlaf: { nacht: 22, note: 13, rhythmus: 10 }, Aktivität: { bewegung: 13, bewoche: 12 }, Stress: { stress: 12, hrv: 8, puls: 5, bb: 5 } } },
  leistung: { n: 'Leistung', g: { Schule: { noten: 30 }, Schach: { schach: 25, puzzle: 15 }, Schlaf: { nacht: 20 }, Musik: { ueben: 10 } } },
};

const z = (v, s = 0) => (+v).toLocaleString('de-DE', { maximumFractionDigits: s }), mittel = (l) => l.reduce((a, b) => a + b, 0) / l.length, streu = (l) => { const m = mittel(l); return Math.sqrt(mittel(l.map((x) => (x - m) ** 2))); };
const grenz = (v) => Math.max(1, Math.min(100, Math.round(v)));
/* Zwischen festen Punkten [x, Wert] gerade verbinden */
const kurve = (x, P) => { if (x <= P[0][0]) return P[0][1]; for (let i = 1; i < P.length; i++) if (x <= P[i][0]) { const [a, b] = P[i - 1], [c, d] = P[i]; return b + ((x - a) / (c - a)) * (d - b); } return P.at(-1)[1]; };
const reihe = (n) => Array.from({ length: n }, (_, i) => i);
const schlafWert = (h) => kurve(h - wert('schlafziel', 8.5), [[-4, 5], [-3, 20], [-2, 45], [-1, 75], [0, 96], [0.5, 100], [1.5, 95], [3, 80]]);

/* ---------- Termine: tun sie an diesem Tag eher gut? ---------- */
const PFLICHT = /arzt|ärzt|kieferorth|impf|zahn|nachhilfe|fahrstunde|fahrschule|prüfung|\bamt\b|behörde|bewerbung|\bjob\b|schicht|\barbeit\b|putzen|aufräumen/i, TREFFEN = /treffen|freund|party|feier|geburtstag|kino|konzert|ausflug|grillen|besuch|essen gehen|spieleabend|festival|weihnacht/i, MUSIK = /musik|klavier|gitarre|geige|cello|flöte|schlagzeug|gesang|\bchor\b|orchester|\bband\b/i, SPORT = new RegExp([...SPORTARTEN, 'fussball', 'soccer', 'training', 'turnier', 'fitness', 'gym\\b', 'sport', 'kicken', 'joggen'].join('|'), 'i');
export const KLASSEN = { sport: ['Sport', 25], treffen: ['Treffen', 25], musik: ['Musik', 15], pflicht: ['Pflicht', -15], sonst: ['Termin', 0] };
export const klasse = (e) => { const t = `${e.t} ${e.kn || ''}`; return ['spiel', 'training'].includes(e.art) || t.toLowerCase().includes(sportart().toLowerCase()) ? 'sport' : PFLICHT.test(e.t) ? 'pflicht' : MUSIK.test(t) || t.toLowerCase().includes(wert('instrument', 'Klavier').toLowerCase()) ? 'musik' : SPORT.test(t) ? 'sport' : TREFFEN.test(t) ? 'treffen' : 'sonst'; };

/* ---------- Faktoren. Jeder gibt { w: 1 bis 100, t: Messwert als Text } zurück, ohne w fehlt er ---------- */
const nachNormal = (k, gut, einheit, s = 0) => (t, D) => { const x = D.norm(k, t); return !x ? { t: 'kein Messwert' } : x.m === undefined ? { t: `${z(x.v, s)}${einheit}, noch zu wenig Tage zum Vergleichen` } : { w: NORMAL + 15 * x.q * gut, t: `${z(x.v, s)}${einheit}, sonst ${z(x.m, s)}` }; };
export const FAKTOREN = {
  nacht: { n: 'Letzte Nacht', st: ['paruthi', 'palmer'], x: 'Schlafdauer im Vergleich zu deinem Schlafziel. Eine Stunde zu wenig ergibt 75, zwei Stunden 45.', f: (t) => { const h = hole('tag', t)?.schlaf; return h > 0 ? { w: schlafWert(h), t: `${z(h, 1)} Std., Ziel ${z(wert('schlafziel', 8.5), 1)}` } : { t: 'kein Messwert' }; } },
  naechte: { n: 'Letzte 5 Nächte', st: ['short', 'tomaso'], x: 'Durchschnitt der letzten fünf Nächte. So zählt auch Schlafmangel, der sich ansammelt.', f: (t) => { const l = reihe(5).map((i) => hole('tag', plus(t, -i))?.schlaf).filter((v) => v > 0); return l.length > 2 ? { w: schlafWert(mittel(l)), t: `im Schnitt ${z(mittel(l), 1)} Std.` } : { t: 'zu wenig Nächte' }; } },
  note: { n: 'Schlafnote', st: ['schlafnote'], x: 'Die Schlafnote der Uhr im Vergleich zu deinen letzten vier Wochen.', f: (t, D) => { const x = D.norm('schlafnote', t); return !x ? { t: 'kein Messwert' } : { w: x.m === undefined ? x.v : NORMAL + 15 * x.q, t: `${z(x.v)}${x.m === undefined ? ' von 100' : `, sonst ${z(x.m)}`}` }; } },
  rhythmus: { n: 'Regelmäßiger Schlaf', st: ['regel', 'jetlag'], x: 'Wie stark deine Einschlafzeit in den letzten 14 Nächten schwankt.', f: (t, D) => { const s = D.schwankt(t); return s === null ? { t: 'zu wenig Nächte' } : { w: kurve(s, [[0, 98], [15, 95], [30, 80], [60, 55], [90, 30], [120, 10], [180, 1]]), t: `Einschlafzeit schwankt um ${z(s)} Min.` }; } },
  schule: { n: 'Stundenplan', st: ['steare'], x: 'Je mehr Unterricht, desto niedriger. Frei ergibt 90, sechs Stunden 66, acht 50, zehn 34. Entfall ist abgezogen.', f: (t, D) => { const s = D.schule(t); return !s ? { t: 'kein Stundenplan für diesen Tag' } : { w: kurve(s.n, [[0, 90], [6, 66], [8, 50], [10, 34], [12, 18]]), t: s.n ? `${z(s.n)} ${Math.round(s.n) === 1 ? 'Stunde' : 'Stunden'}, ${s.von} bis ${s.bis}` : 'schulfrei' }; } },
  beginn: { n: 'Schulbeginn', st: ['steare', 'jetlag'], x: 'Früher Beginn kostet Schlaf. Acht Uhr ergibt 60, kurz vor neun 75.', f: (t, D) => { const s = D.schule(t); return !s ? { t: 'kein Stundenplan für diesen Tag' } : !s.n ? { aus: 1, t: 'schulfrei' } : { w: kurve(minuten(s.von), [[420, 35], [480, 60], [525, 75], [580, 90]]), t: `${s.von} Uhr` }; } },
  pruefung: { n: 'Prüfungen', st: ['steare'], x: 'Prüfungen an diesem Tag und den drei Tagen danach. Klausuren und Schulaufgaben zählen voll, kleine zur Hälfte.', f: (t, D) => { const l = D.pruef(t); if (!l) return { t: 'keine Prüfungen eingetragen' }; if (!l.length) return { w: 80, t: 'keine in den nächsten Tagen' }; const w = l.map((p) => 80 - (80 - [35, 40, 55, 65][p.in]) * (p.klein ? 0.5 : 1)).sort((a, b) => a - b); return { w: w[0] - l.slice(1).reduce((s, p) => s + (p.klein ? 5 : 10), 0), t: `${l[0].t}, ${['heute', 'morgen', 'übermorgen', 'in 3 Tagen'][l[0].in]}${l.length > 1 ? ` und ${l.length - 1} weitere` : ''}` }; } },
  frei: { n: 'Freie Zeit', st: ['pressman'], x: 'Zeit bis 22 Uhr, die nach Schule und Terminen übrig bleibt. Hausaufgaben sind nicht abgezogen.', f: (t, D) => { const h = D.frei(t); return h === null ? { t: 'kein Stundenplan für diesen Tag' } : { w: kurve(h, [[0, 15], [1, 30], [2, 48], [3, 65], [4, 78], [6, 90]]), t: `etwa ${z(h, h < 5 ? 1 : 0)} Std.` }; } },
  stress: { n: 'Stress der Uhr', st: ['hrvstress'], x: 'Der Stresswert von Garmin im Vergleich zu deinen letzten vier Wochen. Auch Sport oder ein Infekt erhöhen ihn.', f: (t, D) => { const x = D.norm('stress', t); return !x ? { t: 'kein Messwert' } : { w: x.m === undefined ? 100 - x.v * 1.2 : NORMAL - 15 * x.q, t: `${z(x.v)}${x.m === undefined ? ' von 100' : `, sonst ${z(x.m)}`}` }; } },
  hrv: { n: 'HRV', st: ['hrvstress'], x: 'Herzfrequenzvariabilität der Nacht im Vergleich zu deinen letzten vier Wochen. Mehr ist meist ein Zeichen von Erholung.', f: nachNormal('hrv', 1, ' ms') },
  puls: { n: 'Ruhepuls', st: [], x: 'Im Vergleich zu deinen letzten vier Wochen. Niedriger ist besser.', f: nachNormal('ruhepuls', -1, '') },
  bb: { n: 'Body Battery', st: [], x: 'Der höchste Wert des Tages, so wie Garmin ihn schätzt.', f: (t) => { const v = hole('tag', t)?.bb; return v > 0 ? { w: v, t: `höchstens ${z(v)}` } : { t: 'kein Messwert' }; } },
  termine: { n: 'Termine', st: ['panza', 'pressman', 'witte'], x: 'Sport und Treffen heben den Wert, Musik etwas weniger, Pflichten senken ihn. Wie viel, hängt vom Schlaf, von der Schule und von Prüfungen am nächsten Tag ab.', f: (t, D) => { const l = D.termine(t); return l.length ? { w: mittel(l.map((e) => e.w)), t: l.map((e) => e.t).slice(0, 3).join(', ') } : { aus: 1, t: 'kein Termin' }; } },
  bewegung: { n: 'Bewegung', st: ['chaput', 'rodriguez'], x: 'Schritte oder Training, je nachdem was mehr ist. 100 heißt 60 Minuten Sport oder 10.000 Schritte. Heute wird die Uhrzeit berücksichtigt.', f: (t, D) => { const b = D.bewegt(t), h = new Date().getHours() + new Date().getMinutes() / 60; if (!b) return { t: 'kein Messwert' }; if (t === heute() && h < 12 && b.s < 1) return { aus: 1, t: `${b.t}, zählt ab mittags` }; return { w: 25 + 75 * Math.min(1, b.s / (t === heute() ? Math.min(1, (h - 8) / 12) : 1)), t: b.t }; } },
  bewoche: { n: 'Bewegung in 7 Tagen', st: ['chaput'], x: 'Durchschnitt der sieben Tage davor. Empfohlen sind im Schnitt 60 Minuten am Tag.', f: (t, D) => { const l = reihe(7).map((i) => D.bewegt(plus(t, -i - 1))?.s).filter((v) => v !== undefined); return l.length > 2 ? { w: 25 + 75 * Math.min(1, mittel(l.map((v) => Math.min(1.5, v)))), t: `im Schnitt ${z(Math.min(100, mittel(l.map((v) => Math.min(1.5, v))) * 100))} % vom Ziel` } : { t: 'zu wenig Tage' }; } },
  noten: { n: 'Noten', st: [], x: 'Deine Noten der letzten 60 Tage, große zählen doppelt. 15 Punkte ergeben 100, 10 Punkte 68.', f: (t, D) => { const l = D.noten.filter((n) => n.tag <= t && abstand(t, n.tag) < 60), g = l.reduce((s, n) => s + n.g, 0); if (!g) return { t: 'keine Noten in den letzten 60 Tagen' }; const p = l.reduce((s, n) => s + n.p * n.g, 0) / g; return { w: 5 + p * 6.3, t: `${D.punkte ? `${z(p, 1)} Punkte` : `Schnitt ${z((17 - p) / 3, 1)}`} aus ${l.length} ${l.length === 1 ? 'Note' : 'Noten'}` }; } },
  schach: { n: 'Schachgenauigkeit', st: [], x: 'Genauigkeit deiner Partien an diesem Tag im Vergleich zu den 90 Tagen davor. Es zählen Partien, die hier oder auf Chess.com ausgewertet sind.', f: (t, D) => { const h = D.schach[t]; if (!h) return { aus: 1, t: 'keine ausgewertete Partie' }; const v = mittel(h), l = Object.entries(D.schach).filter(([d]) => d < t && abstand(t, d) < 90).flatMap((x) => x[1]); return { w: l.length > 4 ? NORMAL + (15 * (v - mittel(l))) / Math.max(3, streu(l)) : v * 2 - 90, t: `${z(v, 1)} %${l.length > 4 ? `, sonst ${z(mittel(l), 1)} %` : ''}` }; } },
  puzzle: { n: 'Puzzles', st: [], x: 'Wie sich deine Puzzle-Wertung an diesem Tag verändert hat.', f: (t, D) => { const i = D.puzzle.findIndex((x) => x[0] === t); if (i < 0) return { aus: 1, t: 'keine Puzzles' }; if (!i) return { aus: 1, t: 'erster Tag' }; const d = D.puzzle[i][1] - D.puzzle[i - 1][1]; return { w: 65 + d, t: `Wertung ${z(D.puzzle[i][1])} (${d > 0 ? '+' : ''}${z(d)})` }; } },
  ueben: { n: 'Übezeit', st: ['messen'], x: 'Minuten am Instrument in den letzten sieben Tagen im Vergleich zu deinem Wochenziel.', f: (t, D) => { const s = (n, a = 0) => reihe(n).reduce((x, i) => x + (D.uebung[plus(t, -i - a)] || 0), 0), ziel = wert('uebeziel', 120); return !s(60) ? { t: 'keine Übezeit eingetragen' } : { w: 25 + 75 * Math.min(1, s(7) / ziel), t: `${z(s(7))} von ${z(ziel)} Min. in 7 Tagen` }; } },
};

/* Eigene Bewertung (Stimmung 1 bis 10, Energie 1 bis 5) auf 1 bis 100 */
export const eigenWert = (b) => { if (!b?.mood) return null; const m = ((b.mood - 1) / 9) * 99 + 1; return grenz(b.energie ? m * 0.85 + (((b.energie - 1) / 4) * 99 + 1) * 0.15 : m); };
export const wortZu = (v) => (v === null ? 'noch zu wenig Daten' : v >= 80 ? 'besser als normal' : v >= 62 ? 'normal für dich' : v >= 45 ? 'etwas darunter' : 'deutlich darunter');

/* ---------- Rechner: holt jede Quelle einmal, danach beliebig viele Tage. stim: { Tag: Bewertung }, partien: Kurzliste von Chess.com mit Genauigkeit a ---------- */
export function rechner(kal, stim = {}, partien = []) {
  const C = {}, einmal = (n, f) => (t) => ((C[n] ||= {})[t] !== undefined ? C[n][t] : (C[n][t] = f(t))), sport = summeProTag('training'), U = kal.untis.d, plan = liste('stunden').length > 0;
  const D = { punkte: wert('notenart', 'punkte') === 'punkte', uebung: summeProTag('uebung'), puzzle: (hole('puzzle', 'stand')?.v || []).map((x) => x.split(' ')).map(([t, r]) => [t, +r]), schach: {} };
  D.noten = liste('noten').filter((n) => n.tag && n.wert !== '' && Number.isFinite(+n.wert)).map((n) => ({ tag: n.tag, g: n.art === 'gross' ? 2 : 1, p: Math.max(0, Math.min(15, D.punkte ? +n.wert : 17 - 3 * n.wert)) }));
  /* Eigene Analyse vor der von Chess.com, beide haben dieselbe Skala. Partien mit alter Formel rechnet nachrechnen() in schach.js um */
  const da = new Set(), ins = (t, a) => (D.schach[iso(new Date(t < 1e12 ? t * 1000 : t))] ||= []).push(a); for (const p of liste('partien')) { const a = p.acc?.[p.ich === 'w' ? 0 : 1]; if (a > 0 && p.t && (p.gf || !p.ev)) { ins(p.t, a); da.add(p.id); } } for (const p of partien) if (p.a > 0 && p.t && !da.has(p.id)) ins(p.t, p.a);
  const ev = einmal('ev', (t) => kal.tag(t));
  D.norm = (k, t) => { const v = hole('tag', t)?.[k]; if (!(v > 0)) return null; const l = reihe(28).map((i) => hole('tag', plus(t, -i - 1))?.[k]).filter((x) => x > 0); if (l.length < 7) return { v }; const m = mittel(l); return { v, m, q: (v - m) / Math.max(streu(l), Math.abs(m) * 0.03) }; };
  D.schwankt = einmal('sw', (t) => { const l = reihe(14).map((i) => hole('tag', plus(t, -i))?.bett).filter(Boolean).map(nacht); return l.length > 4 ? Math.round(streu(l)) : null; });
  /* Unterricht als Zahl von 45-Minuten-Stunden, gleichzeitige Kurse nur einmal. null: für diesen Tag ist nichts bekannt */
  D.schule = einmal('schule', (t) => {
    const l = stunden(t, kal.untis, kal.fer).filter((s) => s.status !== 'entfall' && s.von && s.bis).map((s) => [minuten(s.von), minuten(s.bis)]).sort((a, b) => a[0] - b[0]), gibt = plan || U?.length;
    if (!l.length) return gibt && (plan || wtag(t) > 4 || freiAm(kal.fer, t) || (t >= U[0].tag && t <= U.at(-1).tag)) ? { n: 0 } : null;
    let m = 0, e = 0; for (const [a, b] of l) { m += Math.max(0, b - Math.max(a, e)); e = Math.max(e, b); } return { n: m / 45, von: ausMinuten(l[0][0]), bis: ausMinuten(e), ende: e };
  });
  D.pruef = einmal('pr', (t) => { if (!U?.length && !liste('pruefungen').length) return null; return reihe(4).flatMap((i) => ev(plus(t, i)).filter((e) => e.art === 'pruefung').map((e) => ({ in: i, t: e.t, klein: /stegreif|\bex\b|abfrage|referat|kurzarbeit|test/i.test(`${e.t} ${e.zusatz || ''}`) }))); });
  /* Dieselbe Sache aus zwei Kalendern zählt einmal. Ganztägiges zählt nur, wenn klar ist, was es ist */
  const roh = einmal('roh', (t) => { const o = []; for (const e of ev(t)) { if (!['termin', 'abo', 'spiel', 'training'].includes(e.art) || !e.t) continue; const k = klasse(e), a = e.von ? minuten(e.von) : null, b = a === null ? null : Math.max(a + 15, e.bis ? minuten(e.bis) : a + 60); if (a === null && k === 'sonst') continue; if (o.some((x) => x.k === k && (x.t.toLowerCase() === e.t.toLowerCase() || (k !== 'sonst' && (a === null || x.a === null || (x.a < b && x.b > a)))))) continue; o.push({ k, t: e.t, von: e.von || '', bis: e.bis || '', a, b, ref: e.art === 'termin' ? e.ref : '' }); } return o; });
  D.frei = einmal('frei', (t) => { const s = D.schule(t); if (!s) return null; const von = s.n ? s.ende + 30 : 600; let e = von, weg = 0; for (const x of roh(t).filter((y) => y.a !== null).sort((p, q) => p.a - q.a)) { const b = Math.min(1320, x.b); weg += Math.max(0, b - Math.max(x.a, e)); e = Math.max(e, b); } return Math.max(0, 1320 - von - weg) / 60; });
  D.termine = einmal('te', (t) => {
    const h = hole('tag', t)?.schlaf, s = D.schule(t), morgen = plus(t, 1), ziel = wert('schlafziel', 8.5), schwach = (D.norm('hrv', t)?.q ?? 0) <= -1 || (D.norm('ruhepuls', t)?.q ?? 0) >= 1, prM = (D.pruef(t) || []).some((p) => p.in === 1), schuleM = D.schule(morgen)?.n > 0;
    return roh(t).map((e) => { const G = [[KLASSEN[e.k][0], KLASSEN[e.k][1]]]; if (h > 0) { if (h < 6) G.push(['sehr wenig Schlaf', -25]); else if (h < 7) G.push(['wenig Schlaf', -15]); else if (h >= ziel - 0.5) G.push(['ausgeschlafen', 5]); } if (s && !s.n) G.push(['schulfrei', 5]); else if (s?.n >= 7.5) G.push(['langer Schultag', -10]); if (prM) G.push(['morgen Prüfung', -15]); if (schuleM && e.b > 1260) G.push(['spät vor einem Schultag', -10]); if (e.k === 'sport' && schwach) G.push(['schwach erholt', -10]); return { ...e, w: grenz(65 + G.reduce((a, g) => a + g[1], 0)), G: G.filter((g) => g[1]) }; });
  });
  D.bewegt = einmal('bw', (t) => { const s = hole('tag', t)?.schritte, m = sport[t] || 0; return s > 0 || m ? { s: Math.max((s || 0) / 10000, m / 60), t: [s > 0 && `${z(s)} Schritte`, m > 0 && `${z(m)} Min. Sport`].filter(Boolean).join(', '), min: m, schritte: s } : null; });

  const fak = einmal('f', (kt) => { const [k, t] = kt.split(' '), r = FAKTOREN[k].f(t, D); return { ...r, w: Number.isFinite(r.w) ? grenz(r.w) : null }; });
  const tag = einmal('tag', (bt) => {
    const [b, t] = bt.split(' '), F = Object.entries(BEREICHE[b].g).flatMap(([g, l]) => Object.entries(l).map(([k, gew]) => ({ k, g, gew, n: FAKTOREN[k].n, ...fak(`${k} ${t}`) }))), da = F.filter((f) => f.w !== null), voll = da.reduce((s, f) => s + f.gew, 0), daten = voll >= MINDEST ? da.reduce((s, f) => s + f.w * f.gew, 0) / voll : null, eigen = b === 'mental' ? eigenWert(stim[t]) : null;
    for (const f of F) f.anteil = f.w === null || !voll ? 0 : (f.gew / voll) * 100;
    const w = eigen === null ? daten : daten === null ? eigen : (daten * (100 - EIGEN) + eigen * EIGEN) / 100;
    return { t, w: w === null ? null : grenz(w), daten: daten === null ? null : grenz(daten), eigen, F, da: da.length, voll };
  });
  const woche = (b) => reihe(7).map((i) => tag(`${b} ${plus(heute(), i - 6)}`));
  /* Längere Zeiträume. Der Stundenplan steht auch für Tage fest, an denen sonst nichts bekannt ist: Ältere Tage zählen deshalb nur mit Messwert oder eigener Bewertung.
     b: Bereich oder 'alle', teil: Gruppe aus BEREICHE, bei 'alle' ein Bereich */
  const nurPlan = ['schule', 'pruefung', 'frei', 'beginn', 'termine'], gilt = (x) => (x.w === null || (x.eigen === null && x.t < plus(heute(), -6) && !x.F.some((f) => f.w !== null && !nurPlan.includes(f.k))) ? null : x.w);
  const amTag = (b, teil, t) => { if (b !== 'alle') { const x = tag(`${b} ${t}`); return teil ? gruppen({ b, F: x.F }).find((g) => g.g === teil).w : gilt(x); } if (teil) return amTag(teil, '', t); const l = Object.keys(BEREICHE).map((k) => amTag(k, '', t)).filter((w) => w !== null); return l.length ? grenz(mittel(l)) : null; };
  const start = () => { let s = heute(); const min = (t) => { if (t && t < s) s = t; }; for (const k of ['tag', 'noten', 'uebung', 'training']) for (const x of liste(k)) min(x.tag); for (const t of [...Object.keys(stim), ...Object.keys(D.schach), ...D.puzzle.map((x) => x[0])]) min(t); const f = plus(heute(), -5 * 365); return s < f ? f : s; };
  return {
    D, termine: D.termine,
    /* n Tage bis heute, 0 heißt alles. p: Punkte [erster Tag, Wert, letzter Tag], je nach Länge Tage, Wochen oder Monate. davor: Schnitt des gleich langen Zeitraums davor */
    zeit(b, n, teil = '') {
      const h = heute(), von = n ? plus(h, 1 - n) : start(), l = reihe(abstand(h, von) + 1).map((i) => plus(von, i)).map((t) => [t, amTag(b, teil, t)]), w = (x) => x.filter((y) => y[1] !== null).map((y) => y[1]), v = w(l), art = l.length <= 45 ? 'tag' : l.length <= 400 ? 'woche' : 'monat';
      const G = {}; l.forEach((x, i) => { const k = art === 'tag' ? x[0] : art === 'woche' ? 1e4 - Math.floor((l.length - 1 - i) / 7) : x[0].slice(0, 7); (G[k] ||= []).push(x); });
      const p = Object.values(G).map((g) => [g[0][0], w(g).length >= (art === 'tag' ? 1 : 2) ? grenz(mittel(w(g))) : null, g.at(-1)[0]]), alt = n ? w(reihe(n).map((i) => { const t = plus(von, i - n); return [t, amTag(b, teil, t)]; })) : [], erst = p.findIndex((x) => x[1] !== null);
      return { w: v.length ? grenz(mittel(v)) : null, tage: v.length, art, p: erst < 0 ? [] : p.slice(erst), seit: erst > 0 ? l.find((x) => x[1] !== null)[0] : '', davor: v.length >= n / 3 && alt.length >= n / 3 && alt.length ? grenz(mittel(alt)) : null };
    },
    bereich: (b) => { const l = woche(b), v = l.filter((x) => x.w !== null).map((x) => x.w); return { ...l.at(-1), b, n: BEREICHE[b].n, woche: v.length ? grenz(mittel(v)) : null, tage: v.length, verlauf: l.map((x) => [x.t, x.w]) }; },
  };
}
export const gruppen = (r) => Object.keys(BEREICHE[r.b].g).map((g) => { const l = r.F.filter((f) => f.g === g), d = l.filter((f) => f.w !== null), s = d.reduce((a, f) => a + f.gew, 0); return { g, l, w: s ? grenz(d.reduce((a, f) => a + f.w * f.gew, 0) / s) : null, gew: l.reduce((a, f) => a + f.gew, 0) }; });
/* Was den Wert heute am stärksten hebt und senkt */
export function einfluss(r) { const l = r.F.filter((f) => f.w !== null).map((f) => ({ ...f, e: ((f.w - NORMAL) * f.anteil) / 100 })).sort((a, b) => b.e - a.e); return { hebt: l.filter((f) => f.e >= 1).slice(0, 2), senkt: l.filter((f) => f.e <= -1).reverse().slice(0, 2) }; }
export function schnitt(R) { const m = (l) => (l.length ? grenz(mittel(l)) : null), v = (k) => R.map((r) => r[k]).filter((x) => x !== null); return { w: m(v('w')), woche: m(v('woche')), tage: Math.max(...R.map((r) => r.tage)), verlauf: R[0].verlauf.map(([t], i) => [t, m(R.map((r) => r.verlauf[i][1]).filter((x) => x !== null))]) }; }

/* ---------- Empfehlungen: feste Regeln aus den eigenen Werten, jede mit Studien. b: für welche Bereiche, d: wie dringend ---------- */
export function empfehlungen(R, kal) {
  const o = [], t = heute(), D = R.D, h = new Date().getHours(), tag = hole('tag', t) || {}, ziel = wert('schlafziel', 8.5), p = schlafplan(kal), F = (b, k) => R.bereich(b).F.find((f) => f.k === k), nac = F('mental', 'nacht'), fuenf = F('mental', 'naechte'), rh = D.schwankt(t), bw = D.bewegt(t), bz = F('gesund', 'bewoche'), st = F('mental', 'stress'), pr = (D.pruef(t) || []).filter((x) => x.in > 0 || h < 8), s = D.schule(t), frei = D.frei(t), te = D.termine(t);
  const dazu = (b, d, ti, x, stu) => o.push({ b, d, t: ti, x, st: stu });
  if ((nac.w !== null && nac.w < 70) || (fuenf.w !== null && fuenf.w < 75)) dazu(['mental', 'gesund', 'leistung'], 100 - Math.min(nac.w ?? 99, fuenf.w ?? 99) + 20, p ? `Heute um ${p.bett} ins Bett` : 'Heute früher schlafen', `${nac.w !== null && nac.w < 70 ? `Letzte Nacht waren es ${z(tag.schlaf, 1)} Stunden, dein Ziel sind ${z(ziel, 1)}.` : `Die letzten Nächte waren es ${fuenf.t.replace('Std.', 'Stunden')}, dein Ziel sind ${z(ziel, 1)}.`}${p ? ` So kommst du bis ${p.auf} wieder darauf.` : ''} Zu wenig Schlaf drückt in Versuchen vor allem die gute Laune.`, ['palmer', 'paruthi']);
  if (rh !== null && rh > 45) dazu(['mental', 'gesund', 'leistung'], Math.min(70, rh * 0.6), 'Zur gleichen Zeit einschlafen', `Deine Einschlafzeit schwankt um ${rh} Minuten. Bleib auch am Wochenende möglichst in derselben halben Stunde.`, ['regel', 'jetlag']);
  if (nac.w !== null && nac.w < 75 && h >= 17) dazu(['gesund'], 28, 'Handy vor dem Schlafen weglegen', 'Wer es im Bett noch nutzt, schläft in Studien deutlich öfter zu kurz.', ['bett']);
  if (bw && h >= 12 && h < 20 && bw.s < 0.6 && !te.some((e) => e.k === 'sport')) dazu(['gesund', 'mental'], 38 - bw.s * 20, 'Heute noch bewegen', `Bisher ${bw.t}. Empfohlen sind im Schnitt 60 Minuten am Tag, auch zügiges Gehen und Radfahren zählen.`, ['chaput', 'rodriguez']);
  else if (bz.w !== null && bz.w < 70) dazu(['gesund'], 30, 'Mehr Bewegung über die Woche', `Du liegst ${bz.t}. Es zählt der Durchschnitt, nicht jeder einzelne Tag.`, ['chaput', 'kredlow']);
  if (st.w !== null && st.w < 58) dazu(['mental', 'gesund'], 75 - st.w, 'Kurz runterkommen', `Die Uhr misst heute mehr Stress als sonst (${st.t}). Ein paar Minuten langsam atmen oder ruhige Musik hören senkt Stress im Durchschnitt etwas.`, ['fincham', 'witte']);
  if (pr.length) dazu(['mental', 'leistung'], 46 - pr[0].in * 8, `${pr[0].t} ${['heute', 'morgen', 'übermorgen', 'in 3 Tagen'][pr[0].in]}`, `Frag dich selbst ab, statt alles noch einmal zu lesen${pr[0].in ? ', und kürze dafür nicht den Schlaf' : ''}.`, ['lernen', 'regel']);
  if (s?.n >= 7.5 || (frei !== null && frei < 3)) dazu(['mental'], 30, 'Etwas Zeit für dich lassen', `${s?.n ? `${z(s.n)} Stunden Schule, danach` : 'Heute'} bleiben etwa ${z(frei, 1)} Stunden frei. Halte einen Teil davon für etwas, das dir Spaß macht.`, ['pressman', 'steare']);
  for (const e of te.filter((x) => x.k !== 'sonst' && x.k !== 'pflicht').slice(0, 2)) if (e.w >= 70) dazu(['mental'], 24, `${e.t} tut dir heute wahrscheinlich gut`, { sport: 'Wer Sport treibt, hat im Durchschnitt etwas weniger Ängste und gedrückte Stimmung.', musik: 'Musik senkt Stress im Durchschnitt spürbar.', treffen: 'Menschen mit mehr schöner Freizeit berichten von besserer Stimmung.' }[e.k], [{ sport: 'panza', musik: 'witte', treffen: 'pressman' }[e.k]]); else if (e.w < 55) dazu(['mental', 'gesund'], 36, `${e.t} heute eher locker`, `Es kommt viel zusammen: ${e.G.filter((g) => g[1] < 0).map((g) => g[0]).join(', ')}. Danach zählt vor allem Schlaf.`, ['palmer']);
  if (h >= 8 && h < 21) dazu(['leistung'], 8, 'Vor dem Denken kurz bewegen', 'Direkt nach Bewegung fallen Aufgaben, die Konzentration brauchen, im Durchschnitt leichter. Das passt vor Schach oder Lernen.', ['verburgh']);
  return R.bereich('mental').da || R.bereich('gesund').da ? o.sort((a, b) => b.d - a.d) : [];
}
