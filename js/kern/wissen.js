/* Wissensgrundlage der KI: je Bereich geprüfte Studien und Gesetze mit Quelle. ki.js hängt sie an, wenn ein Aufruf „bereich“ setzt.
   Jede Aussage wurde am 26.12.2026 an der Kurzfassung oder am Gesetzestext geprüft. Neue Einträge nur mit Quelle, die man öffnen kann.
   s: Ergebnis, g: Grenze, q: Kurzbeleg, u: Adresse. Die KI verweist mit [Q1], belege() macht daraus Fußnoten */
import { STUDIEN as S } from './ichstudien.js';

const doi = (d) => 'https://doi.org/' + d, aus = (k) => ({ s: S[k].s, g: S[k].g, q: `${S[k].a} ${S[k].j}`, u: doi(S[k].d) }), gso = (p, s) => ({ s, q: `GSO § ${p}, Stand 1.8.2026`, u: `https://www.gesetze-bayern.de/Content/Document/BayGSO-${p}` });
const SCHLAF = { s: 'Für 13- bis 18-Jährige empfehlen Schlafmediziner regelmäßig 8 bis 10 Stunden Schlaf in 24 Stunden.', q: 'Paruthi et al. 2016', u: doi('10.5664/jcsm.5866') };
const UEBEN = (w, p) => ({ s: `Gezieltes Üben erklärt im Mittel etwa ${p} % der Leistungsunterschiede ${w}. Es ist nötig, reicht allein aber nicht.`, q: 'Hambrick et al. 2014', u: doi('10.1016/j.intell.2013.04.001') });
export const WISSEN = {
  heute: [SCHLAF, aus('regel'), aus('bett'), aus('jetlag'),
    { s: 'Wer einen Vorsatz als Wenn-dann-Plan mit Zeit und Ort festlegt, setzt ihn deutlich öfter um (94 Tests, Effekt 0,65).', q: 'Gollwitzer und Sheeran 2006', u: doi('10.1016/S0065-2601(06)38002-1') }, aus('messen')],
  schule: [aus('lernen'),
    { s: 'Nach 5 Minuten schneidet besser ab, wer den Text noch einmal liest. Nach 2 Tagen und nach 1 Woche behält deutlich mehr, wer sich abgefragt hat.', g: 'Wiederlesen fühlt sich trotzdem sicherer an. Geprüft mit Sachtexten.', q: 'Roediger und Karpicke 2006', u: doi('10.1111/j.1467-9280.2006.01693.x') },
    { s: 'Der beste Abstand bis zur Wiederholung liegt bei etwa 20 bis 40 % der Zeit bis zum Test, wenn der in einer Woche ist, und bei 5 bis 10 %, wenn er in einem Jahr ist (über 1.350 Personen).', q: 'Cepeda et al. 2008', u: doi('10.1111/j.1467-9280.2008.02209.x') },
    { s: 'Lernen auf mehrere Termine zu verteilen hilft beim Behalten. Je länger man etwas behalten will, desto größer sollte der Abstand sein (Übersicht über 317 Experimente).', q: 'Cepeda et al. 2006', u: doi('10.1037/0033-2909.132.3.354') },
    { s: 'Gemischte statt nach Thema sortierte Matheaufgaben brachten 61 statt 38 % in einem unangekündigten Test (787 Schüler, 4 Monate).', g: 'Siebte Klasse in den USA.', q: 'Rohrer et al. 2020', u: doi('10.1037/edu0000367') },
    aus('schlafnote'),
    gso(22, 'Schulaufgaben werden spätestens eine Woche vorher angekündigt. Höchstens eine am Tag, in einer Woche sollen es nicht mehr als zwei sein. Dauer höchstens 60 Minuten, in Jahrgangsstufe 12 und 13 höchstens 90 (Deutsch und Kunst auch länger). Freiwillig wiederholen darf man sie nicht.'),
    gso(23, 'Kurzarbeiten werden spätestens eine Woche vorher angekündigt und umfassen höchstens zehn Unterrichtsstunden, höchstens 30 Minuten. Stegreifaufgaben kommen unangekündigt, höchstens zwei Unterrichtsstunden Stoff, höchstens 20 Minuten.'),
    gso(28, 'Jahrgangsstufe 5 bis 11: In Fächern mit zwei Schulaufgaben zählen große und kleine Leistungsnachweise grundsätzlich 1 zu 1, bei mehr als zwei Schulaufgaben 2 zu 1.'),
    gso(29, 'Jahrgangsstufe 12 und 13: Die Punktzahl eines Halbjahres ist der Durchschnitt aus der Schulaufgabe und dem Schnitt der kleinen Leistungsnachweise. Ausnahmen gelten für Kunst, Musik, Sport und 13/2.')],
  musik: [{ s: 'Gezieltes Üben über Jahre hängt stark mit musikalischer Leistung zusammen (13 Studien, 788 Personen, Zusammenhang 0,61 von 1).', q: 'Platz et al. 2014', u: doi('10.3389/fpsyg.2014.00646') }, UEBEN('in der Musik', 30),
    { s: 'Ob eine schwere Stelle am nächsten Tag sitzt, hing bei Klavierspielern davon ab, wie fehlerfrei sie übten, nicht davon, wie lange.', g: 'Nur 17 Personen und drei Takte.', q: 'Duke et al. 2009', u: doi('10.1177/0022429408328851') },
    { s: 'Wer Übungen in gemischter Reihenfolge statt jede am Stück übte, spielte sie beim späteren Test schneller.', g: '41 Anfänger an der Klarinette. Beim Üben selbst war kein Unterschied zu merken.', q: 'Stambaugh 2011', u: doi('10.1177/0022429410385945') },
    { s: 'Üben im Kopf verbessert schwere Klavierstellen messbar, aber weniger als Üben am Klavier.', g: 'Erfahrene Pianisten.', q: 'Bernardi et al. 2013', u: doi('10.3389/fnhum.2013.00451') },
    { s: 'Pausen mit Schlaf zwischen den Übezeiten helfen vermutlich der Genauigkeit beim Lernen einer Tonfolge am Klavier.', g: '29 Musiker, die nicht Klavier spielen.', q: 'Simmons 2012', u: doi('10.1177/0022429411424798') },
    { s: 'Musik ist in Deutschland 70 Jahre nach dem Tod des Urhebers frei. Neue wissenschaftliche Ausgaben freier Werke können 25 Jahre lang eigens geschützt sein.', q: 'UrhG §§ 64 und 70', u: 'https://www.gesetze-im-internet.de/urhg/__64.html' }],
  schach: [UEBEN('im Schach', 34),
    { s: 'Übung ist notwendig, genügt aber nicht. Wer vor 13 ernsthaft anfing, erreichte in etwa 1 von 4 Fällen internationales Niveau, sonst in 1 von 55.', g: '104 Spieler aus Argentinien.', q: 'Gobet und Campitelli 2007', u: doi('10.1037/0012-1649.43.1.159') },
    { s: 'Langsames, genaues Rechnen ist für starke Spieler mindestens so wichtig wie für schwächere.', q: 'van Harreveld et al. 2007', u: doi('10.1007/s00426-006-0076-0') },
    { s: 'Schlechte Luft kostet Genauigkeit: 10 µg/m³ mehr Feinstaub im Raum erhöhten die Wahrscheinlichkeit für einen Fehler um 26,3 % (30.000 Züge).', q: 'Künn et al. 2023', u: doi('10.1287/mnsc.2022.4643') },
    { s: 'Schachunterricht verbesserte Mathe und Lesen mäßig (24 Studien, Effekt 0,34).', g: 'Keine der Studien war gut genug angelegt, um das Schach selbst als Ursache zu belegen.', q: 'Sala und Gobet 2016', u: doi('10.1016/j.edurev.2016.02.002') },
    aus('lernen'), aus('koennen')],
  sport: [{ s: 'Kinder und Jugendliche sollen sich im Schnitt 60 Minuten am Tag mäßig bis intensiv bewegen, dazu regelmäßig die Muskeln kräftigen.', q: 'WHO, Bull et al. 2020', u: doi('10.1136/bjsports-2020-102955') }, SCHLAF,
    { s: 'Wenig Schlaf ging bei jugendlichen Sportlern mit mehr Verletzungen einher.', g: 'Umfrage unter 112 Jugendlichen, zeigt keine Ursache.', q: 'Milewski et al. 2014', u: doi('10.1097/BPO.0000000000000151') },
    { s: 'Das Aufwärmprogramm FIFA 11+ senkte Verletzungen im Fußball um etwa 39 % (4 Studien).', g: 'Freizeit- und unterer Leistungsbereich. Das ältere Programm „11“ half nicht.', q: 'Thorborg et al. 2017', u: doi('10.1136/bjsports-2016-097066') },
    { s: 'Programme mit der Nordic-Hamstring-Übung halbierten Verletzungen an der Oberschenkelrückseite ungefähr (15 Studien).', q: 'van Dyk et al. 2019', u: doi('10.1136/bjsports-2018-100045') },
    { s: 'Statisches Dehnen von 60 Sekunden und mehr je Muskel senkt die Leistung direkt danach um etwa 4,6 %, kürzeres nur um etwa 1,1 %. Dynamisches Dehnen direkt davor hilft leicht.', q: 'Behm et al. 2016', u: doi('10.1139/apnm-2015-0235') }, aus('regel')],
  social: [{ s: 'Inhalte, die stark bewegen (Staunen, Ärger, Sorge), werden öfter geteilt, traurige seltener.', g: 'Geprüft an Artikeln der New York Times, nicht an Kurzvideos.', q: 'Berger und Milkman 2012', u: doi('10.1509/jmr.10.0353') },
    { s: 'Ausführliche Videobeschreibungen gehen mit mehr Aufrufen einher. Bei Schlagwörtern hilft eine mittlere Zahl, zu viele schaden.', g: '4.398 Videos aus den YouTube-Trends, ein Zusammenhang und keine Ursache.', q: 'Tafesse 2020', u: doi('10.1108/INTR-10-2019-0406') },
    { s: 'Die meisten von 25 Übersichtsarbeiten nennen den Zusammenhang zwischen sozialen Medien und psychischer Gesundheit bei Jugendlichen schwach oder uneinheitlich, wenige nennen ihn deutlich.', q: 'Valkenburg et al. 2022', u: doi('10.1016/j.copsyc.2021.08.017') },
    aus('wohl'), aus('schaetzen'),
    { s: 'Bilder und Videos von Personen dürfen nur mit deren Einwilligung veröffentlicht werden. Ausnahmen stehen in § 23.', q: 'KunstUrhG § 22', u: 'https://www.gesetze-im-internet.de/kunsturhg/__22.html' }],
};
WISSEN.ich = Object.keys(S).map(aus);

const zeile = (x, i) => `[Q${i + 1}] ${x.s}${x.g ? ` Grenze: ${x.g}` : ''} (${x.q})`, FUELL = /^(aber|alle|auch|dann|dass|dein|deine|diese|dieser|eine|einem|einen|einer|haben|hast|kann|mehr|mein|meine|nach|nicht|oder|sind|über|wann|warum|welche|wenn|werden|wird|wie)$/;
/* Alles zum Bereich, oder so viel davon, wie in „platz“ Zeichen passt. Dann zuerst, was Wörter mit der Frage teilt */
export function grundlage(b, frage = '', platz = Infinity) {
  const L = (WISSEN[b] || WISSEN.heute).map(zeile); if (platz === Infinity) return L.join('\n');
  const w = [...new Set(String(frage).toLowerCase().split(/[^a-zäöüß0-9]+/).filter((x) => x.length > 3 && !FUELL.test(x)).map((x) => x.slice(0, 6)))], r = L.map((z, i) => [z, i, w.filter((x) => z.toLowerCase().includes(x)).length]).filter((x) => x[2]).sort((p, q) => q[2] - p[2] || p[1] - q[1]); let t = '';
  for (const [z] of r) if (t.length + z.length + 1 <= platz) t += (t ? '\n' : '') + z; return t;
}
/* [Q7] wird zur Fußnote [1] mit Quelle. Unbekannte Kennungen und erfundene DOI-Adressen fallen weg */
export function belege(t, b) {
  const L = WISSEN[b] || WISSEN.heute, da = []; t = String(t).replace(/\s?[[(](Q\d{1,2}(?:\s*(?:,|;|und)\s*Q\d{1,2})*)[\])]/g, (m, k) => { const n = [...new Set(k.match(/\d+/g).map((x) => L[x - 1]).filter(Boolean).map((x) => { if (!da.includes(x)) da.push(x); return da.indexOf(x) + 1; }))].sort((p, q) => p - q); return n.length ? ' ' + n.map((x) => `[${x}]`).join('') : ''; });
  t = t.replace(/\s?\(?(?:https?:\/\/(?:dx\.)?doi\.org\/|\bdoi:\s*)10\.\d{4,9}\/[^\s\]]+/gi, (m) => (L.some((x) => m.includes(x.u.split('doi.org/')[1] || '§')) ? m : ''));
  return { text: t, quellen: da.map((x) => ({ t: x.q, url: x.u })) };
}
