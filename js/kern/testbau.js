/* Tests bauen: Regeln der Testarten am bayerischen Gymnasium, Aufträge an die KI, Antwort prüfen und in Form bringen.
   Grundlage: Gymnasialschulordnung (BayGSO) §§ 21 bis 23, geprüft im Dezember 2026, und die Hinweise des ISB zum Abitur ab 2026. Kommt ohne Oberfläche aus */
import { lies } from './formel.js';

/* Schlüssel: [Name, was sie ausmacht, erlaubte Minuten je Jahrgangsstufe]. In Deutsch darf eine Schulaufgabe ab der 8. Klasse länger dauern (§ 22 Abs. 5) */
const lang = (j, fach) => j > 7 && /deutsch/i.test(fach || '');
export const ARTEN = {
  sa: ['Schulaufgabe', 'Angekündigt, großer Leistungsnachweis', (j, fach) => [...(j > 11 ? [45, 60, 90] : j > 10 ? [45, 60] : [40, 45, 60]), ...(lang(j, fach) ? [j > 11 ? 120 : 90] : [])]],
  ka: ['Kurzarbeit', 'Angekündigt, Stoff aus höchstens zehn Stunden', () => [20, 25, 30]],
  ex: ['Stegreifaufgabe', 'Unangekündigt, Stoff der letzten zwei Stunden', () => [10, 15, 20]],
  abi: ['Abituraufgabe', 'Umfang und Stil der schriftlichen Prüfung', () => [60, 90, 120, 180]],
};
const STANDARD = { sa: (j) => (j > 11 ? 90 : j > 10 ? 60 : 45), ka: () => 30, ex: () => 20, abi: () => 90 };
export const minutenFuer = (art, j, m, fach) => (ARTEN[art][2](j, fach).includes(m) ? m : STANDARD[art](j));
export const artAus = (t = '') => (/abitur/i.test(t) ? 'abi' : /kurzarbeit/i.test(t) ? 'ka' : /stegreif|\bex\b/i.test(t) ? 'ex' : 'sa');
/* Anteile der Anforderungsbereiche: I wiedergeben, II anwenden, III übertragen und beurteilen */
export const STUFEN = {
  leicht: ['Leicht', [50, 40, 10], 'Grundlagen in bekannten Zusammenhängen, kleine Schritte, klare Hinweise auf den Weg.'],
  normal: ['Normal', [30, 50, 20], 'So schwer wie ein durchschnittlicher Test in der Schule.'],
  schwer: ['Schwer', [20, 50, 30], 'Weniger Hinweise, mehrere Schritte pro Aufgabe, ein unbekannter Zusammenhang.'],
  sehr: ['Sehr schwer', [10, 45, 45], 'Deutlich härter als in der Schule: unbekannte Zusammenhänge, Verknüpfung mehrerer Themen, Begründungen und Beweise. Trotzdem mit dem Schulstoff lösbar.'],
};
/* Wie die Tests der Fächer aussehen */
const FAECHER = [
  [/mathe/i, 'Beginne mit einem Teil A ohne Hilfsmittel (etwa ein Drittel der BE, kurze Aufgaben), danach Teil B mit Taschenrechner und Formelsammlung mit zusammenhängenden Teilaufgaben, davon eine im Sachzusammenhang. Benutze Graphen. Beispiele für Arbeitsaufträge: „Geben Sie … an“, „Bestimmen Sie“, „Berechnen Sie“, „Zeigen Sie, dass“, „Begründen Sie“, „Skizzieren Sie“, „Interpretieren Sie im Sachzusammenhang“.', 'Mathematik'],
  [/deutsch/i, 'Wenige große Schreibaufträge statt vieler kleiner Fragen: einen kurzen literarischen Text erschließen und interpretieren, einen Sachtext analysieren oder mit Materialien erörtern. Schreib dafür selbst einen passenden Text oder nimm einen gemeinfreien, mit Zeilenangaben alle fünf Zeilen. Teilaufgabe b ergänzt einen Vergleich oder eine Stellungnahme.', 'Deutsch'],
  [/englisch|franz|spanisch|italien|russisch/i, 'Aufgabenstellungen in der Fremdsprache. Teile: Textverstehen mit einem eigenen Lesetext (Zuordnen, Ankreuzen, Kurzantworten), Schreiben (zusammenhängender Text mit Angabe der Wortzahl) und Sprachmittlung (deutscher Ausgangstext, Zusammenfassung in der Fremdsprache für einen genannten Empfänger). Bis Jahrgangsstufe 10 zusätzlich Wortschatz und Grammatik in einem Text. Bewertet werden Inhalt und Sprache. Hörverstehen lässt sich hier nicht prüfen, lass es weg.', 'Fremdsprachen'],
  [/latein|griech/i, 'Übersetzungsteil mit einem zusammenhängenden Originaltext in passender Länge mit Angaben seltener Wörter, danach ein Aufgabenteil zu Sprache, Stilmitteln, Inhalt und kulturellem Hintergrund.', 'Latein und Griechisch'],
  [/physik/i, 'Aufgaben zu Versuchen, Messwerten und Diagrammen. Mischung aus Erklären, Herleiten und Rechnen mit Einheiten, gegebene Konstanten nennen.', 'Physik'],
  [/chemie|bio/i, 'Materialgebundene Aufgaben: Versuchsbeschreibung, Messwerte als Tabelle, Fallbeispiel. Dazu Fachwissen erklären, Material auswerten, Hypothesen begründen, bei Chemie Reaktionsgleichungen.', 'Chemie und Biologie'],
  [/geschichte|politik|sozial|geogra|wirtschaft/i, 'Mit Materialien arbeiten (M1 Quelle oder Text, M2 Tabelle oder Zahlen). Echte Quellen und Zahlen nur, wenn sie im Material stehen oder du sie sicher kennst, sonst schreib „für diesen Test erfunden“ dazu. Erst einordnen und erläutern, dann das Material auswerten, zuletzt beurteilen oder Stellung nehmen.', 'Geschichte, Politik, Geographie, Wirtschaft'],
  [/informatik/i, 'Modelle, Diagramme in Worten, Quelltext und Algorithmen. Quelltext lesen, ergänzen und selbst schreiben, Entscheidungen begründen.', 'Informatik'],
  [/religion|ethik|musik|kunst|psycho|philos/i, 'Mit einem kurzen Text oder einer genauen Beschreibung eines Werks arbeiten: Fachwissen darstellen, Material erschließen, eigene begründete Stellungnahme.', 'Religion, Ethik, Musik, Kunst'],
];
const REGEL = {
  sa: (j, fach) => `Schulaufgabe (großer Leistungsnachweis, ${lang(j, fach) ? 'in Deutsch auch länger als' : 'höchstens'} ${j > 11 ? 90 : 60} Minuten). Umfasst den Stoff mehrerer Wochen und Grundwissen. Mehrere Aufgaben, die in sich schwerer werden.`,
  ka: () => 'Kurzarbeit (angekündigt, höchstens 30 Minuten). Stoff aus höchstens zehn Unterrichtsstunden, zwei bis vier Aufgaben.',
  ex: () => 'Stegreifaufgabe (unangekündigt, höchstens 20 Minuten). Stoff der letzten zwei Unterrichtsstunden, zwei bis vier kurze Aufgaben, die ohne Vorbereitung lösbar sind.',
  abi: () => 'Aufgabe im Stil des bayerischen Abiturs ab 2026: zusammenhängende Aufgabengruppe mit vielen Teilaufgaben a, b, c, genaue Operatoren, BE nach jeder Teilaufgabe.',
};
/* So viele Zeichen gehen höchstens an die KI */
export const GRENZE = { alt: 22000, stoff: 36000 };
export const lesAuftrag = (alt) => (alt ? 'Das sind Fotos alter Schultests. Schreibe alle Aufgaben wörtlich ab, mit Nummern, Teilaufgaben und Punkten (BE). Nenne oben Fach, Thema, Jahrgangsstufe, Testart und Arbeitszeit, falls sichtbar. Beschreibe Abbildungen und Graphen in einem Satz in eckigen Klammern. Handschriftliche Lösungen, Korrekturen, Noten und alle Namen lässt du weg.' : 'Das sind Fotos von Unterrichtsmaterial. Schreibe den Inhalt vollständig und geordnet ab: Überschriften mit ##, Aufzählungen mit -. Beschreibe Abbildungen in einem Satz in eckigen Klammern. Namen von Personen aus der Schule lässt du weg.') + ' Formeln mit Unicode, kein LaTeX. Unleserliches als [unleserlich]. Gib nur den Text aus.';

/* o: { art, jgst, stufe, min, selbst, alt, stoff, fach, faecher } */
export function auftrag(o) {
  const [n, [a, b, c], s] = STUFEN[o.stufe], be = Math.max(10, Math.round((o.min * (/deutsch/i.test(o.fach) ? 0.6 : 0.65)) / 5) * 5), f = FAECHER.filter(([r]) => !o.fach || r.test(o.fach)), sie = o.jgst > 10;
  return `Erstelle einen neuen Test für ein bayerisches Gymnasium, Jahrgangsstufe ${o.jgst}, so wie ihn eine erfahrene Lehrkraft stellen würde.

Testart: ${REGEL[o.art](o.jgst, o.fach)}
Arbeitszeit: ${o.min} Minuten, zusammen etwa ${be} BE (Bewertungseinheiten).${o.alt ? ' Zeigen die alten Tests einen anderen Maßstab für BE pro Minute, nimm diesen.' : ''} In der Zeit muss der Test zu schaffen sein.
Schwierigkeit: ${n}. ${s} Anteile der BE: etwa ${a} % Wiedergeben (Bereich 1), ${b} % Anwenden (Bereich 2), ${c} % Übertragen und Beurteilen (Bereich 3).
Fach: ${o.fach || `erkenne es am Material. Nimm genau einen Namen aus dieser Liste, wenn einer passt: ${o.faecher.join(', ') || 'noch leer'}. Sonst den üblichen Namen des Fachs`}.
Anrede: ${sie ? '„Sie“ („Berechnen Sie …“)' : '„du“ („Berechne …“)'}.
${!f.length ? 'Halte dich an den üblichen Aufbau in diesem Fach.' : f.length === 1 ? `So sehen Tests in diesem Fach aus: ${f[0][1]}` : `So sehen Tests in den Fächern aus, halte dich an das passende:\n${f.map(([, t, n]) => `- ${n}: ${t}`).join('\n')}`}
${o.selbst ? `\nEinschätzung des Schülers. Sie bestimmt Themen und Schwerpunkte. Was ihm schwerfällt, kommt öfter vor:\n${o.selbst.slice(0, 4000)}\n` : ''}${o.alt ? `\nAlte Tests. Übernimm Aufbau, Aufgabentypen, Tonfall und Punkteverteilung, aber keine Aufgabe wörtlich. Denk dir neue Zahlen, Texte und Zusammenhänge aus:\n${o.alt.slice(0, GRENZE.alt)}\n` : ''}${o.stoff ? `\nUnterrichtsmaterial. Prüfe nur, was hier vorkommt oder dafür Voraussetzung ist, in der Fachsprache und Schreibweise des Materials:\n${o.stoff.slice(0, GRENZE.stoff)}\n` : ''}
Form der Antwort:
{"titel":"Thema in 2 bis 6 Wörtern","fach":"","hilfsmittel":"erlaubte Hilfsmittel, sonst leer","aufgaben":[{"titel":"kurz, zum Beispiel Teil A: ohne Hilfsmittel, sonst leer","text":"gemeinsame Angaben, Material oder Text, sonst leer","graph":{"f":["0.5*x^2-2"],"x":[-4,4],"y":[-3,6]},"teile":[{"text":"Arbeitsauftrag","be":4,"bereich":2,"feld":"rechnen","optionen":[]}]}]}
Regeln:
- "feld" ist "rechnen" (kariert), "text" (Linien), "zeichnen" (Koordinatensystem, dann mit "x" und "y" als Bereichen wie bei graph) oder "ankreuzen" (dann "optionen" mit 3 bis 6 Aussagen).
- "graph" nur, wenn die Aufgabe einen Funktionsgraphen zeigt, sonst weglassen. Funktionen als Rechenausdruck in x mit ^, *, /, sqrt(), sin(), cos(), exp(), ln(). Andere Abbildungen gibt es nicht. Beschreibe sie nicht, sondern gib die Angaben als Text oder Tabelle.
- Alles, was zum Lösen nötig ist, steht im Test. Nichts verweist auf Material, das nicht abgedruckt ist.
- Formeln mit Unicode (x², √, ∫, ⃗), Malpunkt als ·, nie *. Brüche als {Zähler//Nenner}, kein LaTeX. Tabellen als Markdown mit |. Absätze mit \\n.
- Nummern wie 1 und a) nicht in die Texte schreiben, sie kommen von selbst.
- Keine Lösungen und keine Hinweise darauf, die kommen später.
- Jede Aufgabe muss eindeutig lösbar sein. Zahlen so wählen, dass ohne Taschenrechner glatte Ergebnisse herauskommen.`;
}
/* Zweiter Schritt: Die KI löst den fertigen Test wie eine zweite Lehrkraft. Dabei fallen Aufgaben auf, die nicht aufgehen */
export const loesAuftrag = (t) => `Du bist die zweite Lehrkraft. Löse diesen Test${t.fachName ? ` in ${t.fachName}` : ''} für Jahrgangsstufe ${t.jgst} an einem bayerischen Gymnasium selbst, Schritt für Schritt, und schreibe den Erwartungshorizont.
${t.aufgaben.map((a, i) => `Aufgabe ${i + 1}${a.text ? `: ${a.text}` : ''}${a.graph ? ` [Graph von ${a.graph.f.join(' und ')}]` : ''}\n${a.teile.map((x, j) => `Teil ${i + 1}.${j + 1} (${x.be} BE): ${x.text}${x.optionen ? ` Zum Ankreuzen: ${x.optionen.join(' / ')}` : ''}`).join('\n')}`).join('\n\n')}

Form: {"loesungen":[{"teil":"1.1","loesung":"Weg und Ergebnis, dahinter in Klammern die BE für jeden Schritt"}],"korrekturen":[{"teil":"1.2","text":"neuer Arbeitsauftrag"}]}
Regeln:
- Eine Lösung für jeden Teil, knapp, aber mit allen Rechenschritten. Bei Schreibaufgaben Stichpunkte, was eine gute Antwort enthält. Bei Aufgaben zum Ankreuzen die richtigen Aussagen mit kurzer Begründung.
- "korrekturen" nur, wenn eine Aufgabe falsch, unlösbar oder missverständlich ist. Die Lösung passt dann zum neuen Text. Sonst leer.
- Formeln mit Unicode, Brüche als {Zähler//Nenner}, kein LaTeX. Absätze mit \\n.`;

export const buchstabe = (i) => 'abcdefghijklmnop'[i] || i + 1;
const S = (x, n) => String(x ?? '').replace(/\\n/g, '\n').trim().slice(0, n), Z = (x, a, b, s) => (Number.isFinite(+x) ? Math.max(a, Math.min(b, +x)) : s), bereich = (q, s) => (Array.isArray(q) && Number.isFinite(+q[0]) && +q[1] > +q[0] ? [+q[0], +q[1]] : s);
export const formOk = (j) => Array.isArray(j?.aufgaben) && j.aufgaben.some((a) => Array.isArray(a?.teile) && a.teile.some((t) => t?.text));
const ohneNr = (t) => t.replace(/^\s*(?:\(?[a-h]\)|\d{1,2}[.)](?!\d)|aufgabe\s+\d+\s*[:.]?)\s+/i, '');
/* Macht aus der Antwort der KI einen Test, der sich sicher anzeigen lässt */
export function testAus(j, o = {}) {
  const aufgaben = j.aufgaben.map((a) => {
    let text = S(a.text, 9000), graph = null; const g = a.graph;
    if (g && Array.isArray(g.f)) { const F = g.f.map((f) => S(f, 120)).filter((f) => { try { return Number.isFinite(lies(f).f(0.37)) || Number.isFinite(lies(f).f(1.7)); } catch { return false; } }).slice(0, 4), x = bereich(g.x, [-5, 5]); if (F.length) graph = { f: F, x, y: bereich(g.y, [-5, 5]) }; else if (g.f.length) text += `\n\nGegeben: f(x) = ${S(g.f[0], 120)}`; }
    const teile = (Array.isArray(a.teile) ? a.teile : []).filter((t) => t?.text).slice(0, 14).map((t) => {
      const opt = (Array.isArray(t.optionen) ? t.optionen : []).map((x) => S(x, 300)).filter(Boolean).slice(0, 8), feld = opt.length > 1 ? 'ankreuzen' : ['rechnen', 'text', 'zeichnen'].includes(t.feld) ? t.feld : 'text';
      return { text: ohneNr(S(t.text, 3000)), be: Math.round(Z(t.be, 1, 60, 2)), afb: Math.round(Z(t.bereich, 1, 3, 2)), feld, ...(feld === 'ankreuzen' ? { optionen: opt } : {}), ...(feld === 'zeichnen' && t.x ? { x: bereich(t.x, [-5, 5]), y: bereich(t.y, [-5, 5]) } : {}) };
    });
    return { titel: ohneNr(S(a.titel, 90)), text, ...(graph ? { graph } : {}), teile };
  }).filter((a) => a.teile.length).slice(0, 12);
  return { t: S(j.titel, 90) || 'Neuer Test', fachName: S(j.fach, 40), hilf: S(j.hilfsmittel, 200), art: o.art || 'sa', jgst: o.jgst || 12, stufe: o.stufe || 'normal', min: o.min || 60, be: aufgaben.reduce((s, a) => s + a.teile.reduce((q, t) => q + t.be, 0), 0), aufgaben };
}
export const loesOk = (j) => Array.isArray(j?.loesungen) && j.loesungen.some((x) => x?.loesung);
/* Trägt Lösungen und Korrekturen ein. loes: 1 heißt, dass zu jedem Teil etwas da ist */
export function mitLoesung(t, j) {
  const A = t.aufgaben.map((a) => ({ ...a, teile: a.teile.map((x) => ({ ...x })) })), an = (l, f) => { for (const k of Array.isArray(l) ? l : []) { const [i, m] = String(k?.teil || '').split('.').map((x) => +x - 1), x = A[i]?.teile[m]; if (x) f(x, k); } };
  an(j.korrekturen, (x, k) => { if (S(k.text) && x.feld !== 'ankreuzen') x.text = ohneNr(S(k.text, 3000)); }); an(j.loesungen, (x, k) => { if (S(k.loesung)) x.loesung = S(k.loesung, 4000); });
  return { ...t, aufgaben: A, loes: 1 };
}
/* Platz zum Schreiben in Punkten eines 720 breiten Blatts. 40 Punkte sind ungefähr ein Zentimeter auf Papier */
export const platz = (t) => (t.feld === 'ankreuzen' ? 0 : t.feld === 'zeichnen' ? 480 : t.feld === 'rechnen' ? Math.min(900, Math.max(160, Math.ceil(t.be * 3) * 20)) : Math.min(1440, Math.max(108, Math.ceil(t.be * 1.8) * 36)));
