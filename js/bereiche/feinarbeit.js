/* Feinarbeit: Eine KI vergleicht eingelesene Noten mit dem Original, bewertet Fehler und bessert sie aus. Danach nimmt sie Hinweise an, was falsch gelesen ist oder falsch klingt.
   Neue Stücke prüft Claude Pro von selbst, das ist die einzige Ausnahme von „nichts läuft von selbst über Claude Pro“ und lässt sich abschalten.
   Die KI schlägt nur Änderungen je Takt vor (Schreibweise in notentext.js). Eingesetzt, geprüft und rückgängig gemacht wird hier.
   Am Lied: befund { wer, zeit, wert, kurz, quelle, wunsch, L: [{ t, neu, alt, was, art, schwere 1–3, sicher 0–1, an, ein fehlende Takte }], falsch: [[Takt, Grund]], spiel, spielAlt, spielWas, spielAn }.
   Takte zählen hier ab 0, für die KI und den Nutzer wie auf dem Blatt (taktNr) */
import { html, Icon, Knopf, Feld, Segment, toast, dialog, cx, pl, useState, useEffect } from '../kern/ui.js';
import { hole, setze, wert, setWert } from '../kern/store.js';
import { usePro, proStart, proStand, proPruefen, auftraege, proWeg, lang as dauer, ProWahl } from '../kern/claudepro.js';
import { kiJson, alsJson } from '../kern/ki.js';
import { konto } from '../kern/konto.js';
import { TONARTEN, anzahlTakte, taktNr } from './noten.js';
import { SCHRIFT, alsText, setzeTakte, setzeEin, nimmRaus, bauAus, tonartAus, zerlegt, taktText, namen, abdruck } from './notentext.js';
import { KLAVIERE } from '../kern/fluegel.js';
const wo = (id) => (hole('werke', id) ? 'werke' : hole('lieder', id) ? 'lieder' : ''), lied = (id) => hole('werke', id) || hole('lieder', id), JE = 48, enge = (x, a, b) => Math.max(a, Math.min(b, +x || 0));

/* In einer frühen Fassung lag der Befund im Feld ki, das bei komponierten Stücken den Namen der KI enthält */
export const befundVon = (l) => l.befund || (l.ki && typeof l.ki === 'object' ? l.ki : null);
const mitBefund = (l, befund) => { const n = { ...l, befund }; if (n.ki && typeof n.ki === 'object') delete n.ki; if (!befund) delete n.befund; return n; };
/* So viele Starts braucht eine Prüfung: Ein Auftrag fasst 48 Bilder von Notenzeilen */
const packen = (L) => { const o = []; let n = 1e9; for (const [x, z] of L) { if (n + z > JE) { o.push([]); n = 0; } o.at(-1).push(x); n += z; } return o; };
export const startsFuer = (Z) => packen(Z.map((z) => [0, z])).length;

/* ---------- Auftrag schreiben ---------- */
const FORM = `{"wert": 1 bis 10, wie gut die Noten jetzt stimmen, "kurz": "ein bis drei einfache Sätze auf Deutsch, was du gefunden hast", "quelle": "womit du verglichen hast, sonst leer", "stueck": {"tempo": Zahl, "ton": "Eb", "t": "Titel", "wer": "Komponist"} nur mit dem, was sich ändern soll,
"aenderungen": [{"takt": 5, "neu": {"R1": "der ganze Takt dieser Stimme neu"}, "was": "kurz auf Deutsch, zum Beispiel: b statt h, Bogen fehlte", "art": "ton|rhythmus|bogen|dynamik|text|pedal|sonst", "schwere": 1 kaum hörbar, 2 hörbar, 3 grob falsch, "sicher": 0 bis 1}],
"spiel": {} oder Einstellungen fürs Abspielen, "spielWas": "was sich am Klang ändert"}`;
const REGELN = `- Gib in "neu" immer den ganzen Takt der Stimme an, auch das, was schon stimmt. Je Takt und Stimme höchstens ein Eintrag. Die Längen müssen genau aufgehen.
- Eine zweite Stimme in derselben Zeile legst du mit R2 oder L2 an. Dann ergeben auch dort die Längen den ganzen Takt, Lücken schreibst du als x.
- Wiederholungen, Taktart, Tonart und Klammern stehen in "bau", zum Beispiel {"takt": 8, "bau": {"re": ":|"}, "was": "Wiederholung fehlte"}. Erlaubt sind li "|:", re ":|" "||" "|]", ta "3/4", ton "Eb", v "1", ve 1, zum Entfernen null. Ändert sich die Länge eines Takts, gib "lang" in Sechzehnteln und alle seine Stimmen an.
- Fehlt eine ganze Notenzeile, trag ihre Takte ein: {"nach": 7, "einfuegen": [{"R1": "…", "L1": "…"}, …], "was": "Zeile 2 ergänzt", "schwere": 3, "sicher": 0.9}. "nach" ist der letzte Takt davor. Die Nummern aller anderen Takte bleiben in deiner Antwort so, wie sie im Auftrag stehen.
- Taktnummern zählen wie auf dem Blatt, ein Auftakt ist Takt 0.
- "sicher" ehrlich angeben. Unter 0.75 entscheidet der Nutzer selbst.
- Ändere nichts, was stimmt, und erfinde nichts dazu.`;
const SPIEL = `Einstellungen in "spiel" (nur angeben, was sich ändern soll): "klavier": "konzert" | "jazz" | "klavier", "pedal": "noten" wie notiert | "auto" ergänzt | "aus", "balance": -1 linke Hand lauter bis 1 rechte Hand lauter, "dynamik": 0 flach bis 1.5 sehr deutlich, 1 wie notiert, "frei": 0 genau bis 1 sehr frei, "stellen": [{"von": 9, "bis": 12, "tempo": 0.9 mal so schnell, "laut": -2 bis 2 Stufen, "pedal": true, "art": "legato" | "staccato", "hand": 0 rechts | 1 links}] mit Takten einschließlich. "stellen" ersetzt die bisherige Liste.
Der Spieler setzt Dynamik, Gabeln, Bögen, Artikulation, Fermaten, Verzierungen und Wörter wie rit., a tempo, più mosso, cresc., dolce, legato, con pedale schon selbst um. Oft genügt es deshalb, ein fehlendes Zeichen in die Noten einzutragen, statt an den Einstellungen zu drehen.`;
const kopf = (l) => `Titel: ${l.t || 'unbekannt'}\nKomponist: ${l.wer || 'unbekannt'}\nTonart: ${l.ton} (${TONARTEN.find((t) => t[0] === l.ton)?.[1] || ''}), Taktart: ${l.takt}, Tempo: ${l.tempo} Viertel pro Minute\nStimmen: ${namen(l).map((n, i) => `${n} ${l.stimmen[i].name || ''}`.trim()).join(', ')}\nTakte: ${taktNr(l, 0)} bis ${taktNr(l, anzahlTakte(l) - 1)}${l.quelle?.pruef?.length ? `\nHier geht der Rhythmus nicht auf, zuerst ansehen: Takt ${l.quelle.pruef.map((t) => taktNr(l, t)).join(', ')}` : ''}${l.quelle?.ohne?.length ? `\nNicht oder nur zum Teil gelesen: ${l.quelle.ohne.map((i) => fehlt(l, i)).join(' ')}` : ''}${l.spiel ? `\nEinstellungen jetzt: ${JSON.stringify(stellenAus(l, l.spiel))}` : ''}`;
const stellenAus = (l, s) => ({ ...s, ...(s.stellen ? { stellen: s.stellen.map((x) => ({ ...x, von: taktNr(l, x.von), bis: taktNr(l, x.bis - 1) })) } : {}) });
const fehlt = (l, i) => { const t = (l.bau || []).findIndex((b) => b.sys >= i), da = l.bau?.[t]?.sys === i; return da ? `Notenzeile ${i + 1} (Takt ${taktNr(l, t)} bis ${taktNr(l, l.bau.findLastIndex((b) => b.sys === i))}), dort fehlt eine Hand.` : `Notenzeile ${i + 1} fehlt ganz, sie gehört ${t === 0 ? 'an den Anfang' : `hinter Takt ${taktNr(l, (t < 0 ? l.bau.length : t) - 1)}`}.`; };
const zeilenBilder = (l) => (l.bau || []).reduce((M, b, t) => { const i = b.sys || 0; (M[i] ||= [t, t])[1] = t; return M; }, []);
const BLICK = `Arbeite wie ein Lektor im Notenverlag und achte auf Feinheiten. Vergleiche Takt für Takt mit dem Original:
1. Tonhöhen und Vorzeichen, auch Auflösungszeichen, Vorzeichen aus demselben Takt, Schlüsselwechsel und 8va.
2. Rhythmus: Punktierungen, N-tolen, Pausen, Haltebögen, Vorschlagsnoten, welche Töne zu welcher Stimme gehören.
3. Bögen: Wo beginnt und endet jeder einzelne? Bindebogen und Haltebogen nicht verwechseln. Bögen über den Zeilenwechsel.
4. Dynamik, Gabeln, Akzente, staccato, tenuto, Fermaten, Verzierungen, Pedal.
5. Wörter zu Tempo, Rhythmus und Ausdruck, Metronomzahl, Wiederholungen und Klammern.
6. Klingt es musikalisch sinnvoll? Dissonanzen, die nicht zum Stil passen, sind oft Lesefehler.`;
/* L: Lieder, wunsch: Hinweis des Nutzers oder leer. mitBild: Bilder der Notenzeilen liegen bei */
function auftragstext(L, { wunsch, von, bis, bilder, ohneBild = [], pro }) {
  const viele = L.length > 1, einzeln = von !== undefined; return `${wunsch ? `Der Nutzer hat eingelesene Noten vor sich und meldet ein Problem. Finde die Ursache und behebe genau das, in den Noten, beim Abspielen oder in beidem. Fällt dir daneben ein klarer Lesefehler auf, nimm ihn dazu.\nHinweis des Nutzers: „${wunsch}“${einzeln ? `\nEs geht um Takt ${taktNr(L[0], von)} bis ${taktNr(L[0], bis - 1)}.` : ''}` : `Ein Programm hat ${viele ? `${L.length} Klavierstücke` : 'ein Musikstück'} aus gedruckten Noten eingelesen. Prüfe das Ergebnis, bevor es abgespielt wird, bewerte die Fehler und bessere sie aus.`}

${BLICK}
${bilder ? `\nDie Bilder der Notenzeilen liegen bei und sind maßgeblich. ${pro ? 'Sieh dir jedes an.' : ''} Dateiname: Stück, Zeile, Takte.${ohneBild.length ? ` Kein Bild gibt es von: ${ohneBild.join(', ')}. Dort änderst du nur, was sich aus den Noten selbst ergibt.` : ''}` : '\nEin Bild liegt nicht bei. Ändere deshalb nur, was sich aus den Noten selbst oder aus einer verlässlichen Quelle ergibt.'}${pro ? '\nErkennst du das Stück, recherchiere im Internet eine freie Ausgabe (Mutopia, IMSLP, Wikipedia, KernScores) oder Angaben zu Tempo und Vortrag, wenn dir das bei Zweifeln hilft. Bei Unterschieden gilt das Bild, denn Ausgaben weichen voneinander ab.' : ''}

${SCHRIFT}

${SPIEL}

Antworte nur mit JSON${viele ? `: {"stuecke": [{"nr": 1, …}, …]}, je Stück in dieser Form` : ' in dieser Form'}:
${FORM}
Regeln:
${REGELN}

${L.map((l, i) => `${viele ? `===== Stück ${i + 1} =====\n` : ''}${kopf(l)}\n\n${alsText(l, einzeln ? Math.max(0, von - 2) : 0, einzeln ? bis + 2 : 1e9)}`).join('\n\n')}`;
}

/* ---------- Bilder der Notenzeilen aus der Original-PDF ---------- */
/* l.lage: je Notenzeile [Seite der PDF, oben, unten] als Anteil. Fehlt das, gehen ganze Seiten mit */
async function bilderVon(l, nr, von, bis) {
  const x = l.blatt && hole('blaetter', l.blatt); if (!x) return []; const { bytes } = await import('./blaetter.js'), b = await bytes(x); if (!b) return []; const { quelle, seite, streifen } = await import('../kern/notenpdf.js'), Q = await quelle([new File([b], 'noten.pdf', { type: 'application/pdf' })]), M = zeilenBilder(l), o = [], S = new Map();
  const blatt = async (s) => { if (!S.has(s)) { for (const q of S.values()) q.c.width = 0; S.clear(); S.set(s, await seite(Q[s], 2400)); } return S.get(s).c; }, zwei = (n) => String(n).padStart(2, '0');
  if (l.lage?.length) { for (const [i, z] of l.lage.entries()) { const m = M[i]; if (!z || !Q[z[0]] || (von !== undefined && (!m || m[1] < von || m[0] >= bis))) continue; const c = await blatt(z[0]), vor = l.lage[i - 1]?.[0] === z[0] ? l.lage[i - 1][2] : 0, nach = l.lage[i + 1]?.[0] === z[0] ? l.lage[i + 1][1] : 1, rand = 0.05; o.push({ name: `stueck${nr}_zeile${zwei(i + 1)}${m ? `_takt${taktNr(l, m[0])}-${taktNr(l, m[1])}` : '_fehlt'}.jpg`, daten: streifen(c, Math.max(0, z[1] - Math.min(rand, (z[1] - vor) * 0.8)), Math.min(1, z[2] + Math.min(rand, (nach - z[2]) * 0.8)), 1900, 0.7) }); } }
  else for (let s = 0; s < Math.min(Q.length, 12); s++) { const c = await blatt(s); o.push({ name: `stueck${nr}_seite${zwei(s + 1)}.jpg`, daten: streifen(c, 0, 1, Math.min(1700, c.width), 0.65) }); }
  for (const q of S.values()) q.c.width = 0; return o;
}

/* ---------- Starten ---------- */
export const laeuftFuer = (id) => auftraege().find((x) => x.art === 'noten' && x.p?.ids?.includes(id)), wartetFuer = (id) => wert('notenWarten', []).some((x) => x.ids.includes(id));
const nichtMehrWarten = (ids) => { const W = wert('notenWarten', []), n = W.map((x) => ({ ...x, ids: x.ids.filter((i) => !ids.includes(i)) })).filter((x) => x.ids.length); if (n.length !== W.length || W.some((x, i) => x.ids.length !== n[i]?.ids.length)) setWert('notenWarten', n); };
const druecke = (l) => { const Z = zerlegt(l), N = namen(l), o = {}; Z.G.forEach((_, t) => N.forEach((n, i) => { const w = taktText(Z, i, t); if (w && !/^x:[\d.]+$/.test(w)) o[`${t}|${n}`] = abdruck(w); })); return o; };
/* Ein Auftrag an Claude Pro für ein oder mehrere Stücke */
export async function anClaude(ids, { wunsch = '', von, bis } = {}) {
  const L = ids.map(lied).filter(Boolean); if (!L.length) return null; const st = proStand() || (await proPruefen(true)), kannBild = st?.version >= 2, anlagen = [], ohneBild = [], mit = [];
  if (kannBild) for (const [i, l] of L.entries()) { let B = []; try { B = await bilderVon(l, i + 1, von, bis); } catch (e) { console.warn('Bilder für Claude', e); } const passt = B.slice(0, JE - anlagen.length); anlagen.push(...passt); mit[i] = passt.length > 0; if (passt.length < B.length || !B.length) ohneBild.push(passt.length ? `Stück ${i + 1} ab ${B[passt.length].name.replace(/^stueck\d+_|\.jpg$/g, '').replace('_', ' ')}` : `Stück ${i + 1}`); }
  const text = auftragstext(L, { wunsch, von, bis, bilder: anlagen.length > 0, ohneBild, pro: true }), grenze = kannBild ? 6e5 : 58000; if (text.length > grenze && L.length > 1) { await anClaude(ids.slice(0, ids.length >> 1), { wunsch }); return anClaude(ids.slice(ids.length >> 1), { wunsch }); } if (text.length > grenze) throw { msg: 'Das Stück ist zu lang für einen Auftrag. Wähle einen Taktbereich.' };
  const D = Object.fromEntries(L.map((l) => [l.id, druecke(l)])), gross = JSON.stringify(D).length > 60000, r = await proStart({ art: 'noten', t: wunsch ? `„${L[0].t || 'Stück'}“ verbessern` : L.length > 1 ? `${L.length} eingelesene Stücke prüfen` : `„${L[0].t || 'Stück'}“ prüfen`, text: kannBild ? 'Die ganze Aufgabe steht in der Anlage aufgabe.txt. Die übrigen Anlagen sind Bilder der Notenzeilen aus dem Original.' : text, anlagen: kannBild ? [{ name: 'aufgabe.txt', daten: text }, ...anlagen] : [], p: { ids: L.map((l) => l.id), wunsch, von, bis, bild: mit, nr0: L.map((l) => taktNr(l, 0)), D: gross ? Object.fromEntries(L.map((l) => [l.id, { ganz: abdruck(alsText(l)) }])) : D } }); nichtMehrWarten(ids); return r;
}
/* Nach dem Einlesen: sofort prüfen lassen, oder merken und nachholen, sobald wieder Starts frei sind. Viele Stücke verteilen sich auf mehrere Aufträge */
const zeilenZahl = (l) => Math.max(1, l?.lage?.length || (l?.bau?.at(-1)?.sys ?? 5) + 1), merken = (P) => P.length && setWert('notenWarten', [...wert('notenWarten', []), ...P.map((ids) => ({ ids, zeit: Date.now() }))]);
export async function pruefenLassen(ids) {
  if (!ids.length || !konto() || !wert('notenPruefung', true)) return; const st = proStand() || (await proPruefen()); if (!st) return; const P = packen(ids.map((id) => [id, zeilenZahl(lied(id))]));
  if (!st.bereit || st.frei < 1) { merken(P); toast(st.bereit ? 'Für heute sind alle Starts von Claude Pro verbraucht. Geprüft wird beim nächsten Öffnen mit freien Starts.' : 'Claude Pro ist noch nicht fertig eingerichtet, die Prüfung wartet so lange.', { ms: 8000 }); return; }
  let n = 0; for (const [i, q] of P.entries()) try { if (i >= st.frei) throw { msg: 'Für heute sind alle Starts verbraucht.' }; await anClaude(q); n++; } catch (e) { merken(P.slice(i)); toast(`${n ? 'Ein Teil der Prüfung' : 'Die Prüfung durch Claude'} wartet: ${e?.msg || 'Das hat gerade nicht geklappt.'}`, { art: 'warn', ms: 9000 }); return; }
  toast(ids.length > 1 ? 'Claude prüft jetzt die Stücke. Du kannst sie schon abspielen.' : 'Claude prüft jetzt die Noten. Du kannst das Stück schon abspielen.', { ms: 6000 });
}
let geholt = false;
export async function nachholen() { if (geholt) return; geholt = true; const W = wert('notenWarten', []); if (!W.length || !wert('notenPruefung', true)) return; const st = await proPruefen(); if (!st?.bereit || !(st.frei > 0)) return; const ids = W[0].ids.filter((i) => lied(i) && !laeuftFuer(i)); if (!ids.length) return nichtMehrWarten(W[0].ids); try { await anClaude(ids); toast('Claude prüft jetzt die Noten, die noch gewartet haben.'); } catch {} }

/* ---------- Antwort einsetzen ---------- */
const SPIELFELDER = { klavier: (v) => (KLAVIERE.some((k) => k[0] === v) ? v : undefined), pedal: (v) => (['noten', 'auto', 'aus'].includes(v) ? v : undefined), balance: (v) => enge(v, -1, 1), dynamik: (v) => enge(v, 0, 1.5), frei: (v) => enge(v, 0, 1), stellen: (v, n, nr0) => (Array.isArray(v) ? v.slice(0, 40).map((s) => { const von = enge(Math.round(s.von) - nr0, 0, n - 1), o = { von, bis: Math.max(von + 1, enge(Math.round(s.bis ?? s.von) - nr0 + 1, 1, n)) }; if (s.tempo) o.tempo = enge(s.tempo, 0.4, 2); if (s.laut) o.laut = enge(s.laut, -3, 3); if (typeof s.pedal === 'boolean') o.pedal = s.pedal; if (['legato', 'staccato'].includes(s.art)) o.art = s.art; if (s.hand === 0 || s.hand === 1) o.hand = s.hand; return o; }) : undefined) };
/* Kommen Takte dazu oder weg, rücken alle Stellen dahinter mit */
const rueck = (t, n) => (x) => (n > 0 ? (x >= t ? x + n : x) : x >= t - n ? x + n : x), ruecke = (l, f) => ({ ...l, ...(l.quelle?.pruef ? { quelle: { ...l.quelle, pruef: l.quelle.pruef.map(f) } } : {}), ...(l.spiel?.stellen ? { spiel: { ...l.spiel, stellen: l.spiel.stellen.map((s) => ({ ...s, von: f(s.von), bis: f(s.bis - 1) + 1 })) } } : {}) });
const ohneZeile = (l, sys, da) => { if (sys === undefined || !l.quelle) return l; const o = (l.quelle.ohne || []).filter((i) => i !== sys); if (!da) o.push(sys); const q = { ...l.quelle, ohne: o.sort((a, b) => a - b) }; if (!o.length) delete q.ohne; return { ...l, quelle: q }; };
const einbau = (l, L, c) => { const r = setzeEin(l, c.t, c.ein, c.sys), f = rueck(c.t, c.ein.length); return [ohneZeile(ruecke(r, f), c.sys, true), L.map((x) => (x === c ? x : { ...x, t: f(x.t) }))]; };
/* j: Antwort der KI für ein Lied. D: Abdrücke der Takte beim Auftrag, damit eigene Änderungen seitdem stehen bleiben, null heißt: gerade erst gefragt. nr0: Nummer des ersten Takts im Auftrag */
export function einsetzen(l, j, { wer, wunsch = '', D = null, bild, nr0 = taktNr(l, 0) } = {}) {
  let n = l, L = []; const falsch = [], N = anzahlTakte(l), da = new Set(), grenze = wunsch ? 0.6 : bild ? 0.75 : 0.85, ganz = D?.ganz && D.ganz !== abdruck(alsText(l)), fremd = (t, k, alt) => !!D && (D.ganz ? ganz : (D[`${t}|${k}`] || '') !== (/^x:[\d.]+$/.test(alt) ? '' : abdruck(alt)));
  const kopf = (a) => ({ was: String(a.was || 'Geändert').slice(0, 160), art: String(a.art || 'sonst').slice(0, 12), schwere: Math.round(enge(a.schwere || 2, 1, 3)), sicher: enge(a.sicher ?? 0.7, 0, 1), an: false }), alle = Array.isArray(j.aenderungen) ? j.aenderungen.slice(0, 400) : [];
  for (const a of alle) {
    if (a?.einfuegen) continue; const t = Math.round(+a?.takt) - nr0; if (!(t >= 0 && t < N)) { if (a?.takt !== undefined) falsch.push([String(a.takt).slice(0, 6), 'diesen Takt gibt es nicht']); continue; }
    try {
      const neu = Object.fromEntries(Object.entries(a.neu && typeof a.neu === 'object' ? a.neu : {}).filter(([k, v]) => typeof v === 'string' && v.trim() && !da.has(`${t}|${k}`))), bau = bauAus(a.bau), mitBau = Object.keys(bau).length > 0; if (!Object.keys(neu).length && !mitBau) continue;
      const c = { t, neu, ...(mitBau ? { bau } : {}), ...(+a.lang > 0 ? { lang: +a.lang } : {}), ...kopf(a) }, r = setzeTakte(n, [c]), alt = r.alt[0], Zn = zerlegt(r.l), Nn = namen(r.l), neuText = Object.fromEntries(Object.keys(neu).map((k) => [k, taktText(Zn, Nn.indexOf(k), t)])); if (!mitBau && Object.entries(neuText).every(([k, w]) => alt.neu[k] === w)) continue;
      c.neu = neuText; c.alt = alt; if (Object.keys(neu).some((k) => fremd(t, k, alt.neu[k]))) c.eigen = 1; if (c.sicher >= grenze && !c.eigen) { n = r.l; c.an = true; } L.push(c); Object.keys(neu).forEach((k) => da.add(`${t}|${k}`));
    } catch (e) { falsch.push([taktNr(l, t), e?.msg || 'passt nicht']); }
  }
  /* Offene Stellen einer früheren Prüfung bleiben stehen */
  const vorher = befundVon(l); for (const c of vorher?.L || []) if (!c.an && !c.nein && !c.ein && !Object.keys(c.neu || {}).some((k) => da.has(`${c.t}|${k}`))) L.push(c);
  for (const a of alle.filter((q) => q?.einfuegen).sort((x, y) => +y.nach - +x.nach)) { const t = Math.round(+a.nach) - nr0 + 1, vor = l.bau?.[t - 1]?.sys ?? -1, nach = l.bau?.[t]?.sys ?? 1e9, sys = l.quelle?.ohne?.find((i) => i > vor && i < nach), c = { t, ein: [a.einfuegen].flat().slice(0, 40).map((x) => ({ neu: x?.neu || Object.fromEntries(Object.entries(x || {}).filter(([k, v]) => k !== 'lang' && typeof v === 'string')), ...(+x?.lang > 0 ? { lang: +x.lang } : {}) })), ...(sys !== undefined ? { sys } : {}), ...kopf(a) }; try { setzeEin(n, t, c.ein, sys); if (c.sicher >= grenze && sys !== undefined && !ganz) { c.an = true; [n, L] = einbau(n, L, c); } L.push(c); } catch (e) { falsch.push([`hinter ${a.nach}`, e?.msg || 'passt nicht']); } }
  L.sort((a, b) => a.t - b.t);
  const s = j.stueck && typeof j.stueck === 'object' ? j.stueck : {}, st = {}, stAlt = {}, ton = tonartAus(s.ton); if (+s.tempo >= 20 && +s.tempo <= 300 && Math.round(+s.tempo) !== l.tempo) st.tempo = Math.round(+s.tempo); if (ton && ton !== l.ton) st.ton = ton; for (const k of ['t', 'wer']) if (typeof s[k] === 'string' && s[k].trim() && !(l[k] || '').trim()) st[k] = s[k].trim().slice(0, 90); for (const k in st) stAlt[k] = l[k] ?? null;
  const sp = {}; if (j.spiel && typeof j.spiel === 'object') for (const [k, f] of Object.entries(SPIELFELDER)) if (j.spiel[k] !== undefined && j.spiel[k] !== null) { const v = f(j.spiel[k], N, nr0); if (v !== undefined) sp[k] = v; }
  const mitSpiel = Object.keys(sp).length > 0 || Object.keys(st).length > 0; if (mitSpiel) n = { ...n, ...st, ...(Object.keys(sp).length ? { spiel: { ...n.spiel, ...sp } } : {}) };
  if (n.quelle?.pruef) { const G = new Set(L.filter((c) => c.an).map((c) => c.t)); n = { ...n, quelle: { ...n.quelle, pruef: n.quelle.pruef.filter((t) => !G.has(t)) } }; if (!n.quelle.pruef.length) delete n.quelle.pruef; } if (n.quelle && !wunsch) n = { ...n, quelle: { ...n.quelle, geprueft: 1, ...(+j.wert ? { wert: Math.round(enge(j.wert, 1, 10)) } : {}) } };
  return mitBefund(n, { wer, zeit: Date.now(), wert: +j.wert ? Math.round(enge(j.wert, 1, 10)) : 0, kurz: String(j.kurz || '').slice(0, 700), quelle: String(j.quelle || '').slice(0, 200), wunsch, bild: !!bild, L, ...(falsch.length ? { falsch: falsch.slice(0, 20) } : {}), ...(mitSpiel ? { st: { neu: st, alt: stAlt }, spiel: sp, spielAlt: l.spiel || null, spielWas: String(j.spielWas || '').slice(0, 200), spielAn: true } : {}), offen: offene(L) });
}
const offene = (L) => L.filter((c) => !c.an && !c.nein).length;
/* Aus claudepro.js, wenn die Antwort da ist. Ohne Abdrücke gilt ein Stück als geändert, wenn es nach dem Start gespeichert wurde */
export function ausClaude(x, text) {
  const j = alsJson(text); if (!j) throw { msg: 'Claude hat geantwortet, aber nicht in der verlangten Form.' }; const ids = x.p.ids, J = Array.isArray(j.stuecke) ? j.stuecke : [j]; let n = 0, offen = 0, letzte = '';
  ids.forEach((id, i) => { const l = lied(id), a = J.find((q) => +q.nr === i + 1) || J[i]; if (!l || !a) return; const r = einsetzen(l, a, { wer: 'Claude', wunsch: x.p.wunsch, D: x.p.D?.[id] || (l.u > x.zeit ? { ganz: '-' } : null), bild: Array.isArray(x.p.bild) ? x.p.bild[i] : x.p.bild, nr0: x.p.nr0?.[i] ?? 1 }), b = r.befund; n += b.L.filter((c) => c.an).length + (b.spielAn ? 1 : 0); offen += b.offen; letzte = id; setze(wo(id), r); });
  if (!letzte) throw { msg: 'Das Stück dazu gibt es nicht mehr.' }; return { text: `Claude ist fertig: ${n ? `${pl(n, 'Verbesserung', 'Verbesserungen')} übernommen` : offen ? 'nichts ohne dich geändert' : 'keine Fehler gefunden'}${offen ? `, ${pl(offen, 'Stelle', 'Stellen')} zum Entscheiden` : ''}`, knopf: 'Ansehen', tun: () => globalThis.tagwerk.gehe('musik', 'noten', ...(ids.length === 1 ? [letzte] : [])) };
}
/* Eine einzelne Änderung oder den Klang ein- und ausschalten. Was der Nutzer danach selbst geändert hat, wird nicht überschrieben */
export function schalte(l, i) {
  const k = befundVon(l); if (i === 'spiel') { const an = !k.spielAn; return mitBefund({ ...l, ...(an ? k.st.neu : Object.fromEntries(Object.entries(k.st.alt).map(([a, b]) => [a, b ?? '']))), spiel: an ? { ...l.spiel, ...k.spiel } : k.spielAlt || undefined }, { ...k, spielAn: an }); }
  const c = k.L[i], Z = zerlegt(l), Nm = namen(l), gleich = (neu, t) => Object.entries(neu).every(([s, w]) => taktText(Z, Nm.indexOf(s), t) === w), eigen = { msg: `Takt ${taktNr(l, c.t)} hast du danach selbst geändert. Mit „Bearbeiten“ kannst du ihn anpassen` };
  if (c.ein) { let n, L; if (c.an) { if (!c.ein.every((x, q) => gleich(x.neu, c.t + q))) throw eigen; const f = rueck(c.t, -c.ein.length); n = ohneZeile(ruecke(nimmRaus(l, c.t, c.ein.length), f), c.sys, false); L = k.L.map((x) => (x === c ? x : { ...x, t: f(x.t) })); } else [n, L] = einbau(l, k.L, c); L = L.map((x, q) => (q === i ? { ...x, an: !x.an } : x)); return mitBefund(n, { ...k, L, offen: offene(L) }); }
  if (c.an && !gleich(c.neu, c.t)) throw eigen; const r = setzeTakte(l, [c.an ? { ...c.alt, t: c.t } : { t: c.t, neu: c.neu, bau: c.bau, lang: c.lang }]), L = k.L.map((x, n) => (n === i ? { ...x, an: !x.an, ...(c.an ? {} : { alt: r.alt[0] }) } : x)); return mitBefund(r.l, { ...k, L, offen: offene(L) });
}

/* ---------- Oberfläche ---------- */
const SCHWERE = ['', 'klein', 'hörbar', 'grob'], stimme = (k) => ({ R: 'rechte Hand', L: 'linke Hand' })[k?.[0]] || `Zeile ${k?.slice(1).replace(/\D/g, '')}`;
/* Was die KI gefunden hat. setz(neues Lied) speichert, zuTakt(t) zeigt die Stelle */
export function KiBefund({ l, setz, zuTakt }) {
  const [, s] = useState(0), [start, sst] = useState(false), [auf, sauf] = useState(null), st = usePro(), k = befundVon(l), lauf = laeuftFuer(l.id), wartet = !lauf && wartetFuer(l.id); useEffect(() => { if (!lauf) return; const t = setInterval(() => s((x) => x + 1), 15000); return () => clearInterval(t); }, [!!lauf]);
  const um = (i) => { try { setz(schalte(l, i)); } catch (e) { toast(`${e?.msg || 'Der Takt wurde inzwischen geändert'}.`, { art: 'warn', ms: 7000 }); } }, nein = (i) => { const L = k.L.map((x, n) => (n === i ? { ...x, nein: 1 } : x)); setz(mitBefund(l, { ...k, L, offen: offene(L) })); }, los = async (o) => { sst(true); try { await anClaude([l.id], o); if (lauf) proWeg(lauf.id); } catch (e) { toast(e?.msg || 'Das hat nicht geklappt.', { art: 'warn', ms: 8000 }); } sst(false); }, zu = start || !st?.bereit || !(st.frei > 0);
  const Z = ({ c, i }) => html`<div class="befund"><button type="button" class="linkk" onClick=${() => zuTakt(Math.min(c.t, anzahlTakte(l) - 1))}>${c.ein && !c.an ? `hinter ${taktNr(l, c.t) - 1}` : `Takt ${taktNr(l, c.t)}${c.ein?.length > 1 ? ` bis ${taktNr(l, c.t + c.ein.length - 1)}` : ''}`}</button><div><span>${c.was}</span><small>${[c.ein ? pl(c.ein.length, 'neuer Takt', 'neue Takte') : [...new Set(Object.keys(c.neu || {}).map(stimme))].join(', '), SCHWERE[c.schwere], !c.an && c.eigen ? 'hier hast du selbst etwas geändert' : '', c.an ? '' : `${Math.round(c.sicher * 100)} % sicher`].filter(Boolean).join(', ')}</small></div><div class="reihe eng">${c.an ? html`<${Knopf} art="klein still" onClick=${() => um(i)}>Zurück<//>` : html`<${Knopf} art="klein" onClick=${() => um(i)}>Übernehmen<//>${!c.nein && html`<${Knopf} art="klein still" aria-label="Nicht übernehmen" i="x" onClick=${() => nein(i)} />`}`}</div></div>`;
  const nieGeprueft = !k && !lauf && !wartet && st && l.quelle?.art === 'bild' && !l.quelle.geprueft && l.blatt; if (!k && !lauf && !wartet && !nieGeprueft) return null; const A = (k?.L || []).map((c, i) => ({ c, i })), an = A.filter((x) => x.c.an), of = A.filter((x) => !x.c.an && !x.c.nein), aus = A.filter((x) => x.c.nein && !x.c.an);
  return html`<section class="karte kibef">${nieGeprueft ? html`<div class="reihe zw"><div><b>Noch nicht mit dem Original verglichen</b><p class="leise klein">Claude sucht Lesefehler und bessert sie aus. ${st.frei > 0 ? `Heute sind noch ${st.frei} von ${st.grenze} Starts frei.` : 'Für heute sind alle Starts verbraucht.'}</p></div><${Knopf} art="klein" disabled=${zu} onClick=${() => los({})}>${start ? 'Startet …' : 'Prüfen lassen'}<//></div>` : ''}${lauf ? (lauf.f ? html`<p>${lauf.f}</p><div class="reihe"><${Knopf} art="klein" disabled=${zu} onClick=${() => los({ wunsch: lauf.p.wunsch, von: lauf.p.von, bis: lauf.p.bis })}>${start ? 'Startet …' : 'Noch einmal'}<//><${Knopf} art="klein still" onClick=${() => { proWeg(lauf.id); s((x) => x + 1); }}>Schließen<//></div>` : html`<div role="status"><b>Claude ${lauf.p.wunsch ? 'arbeitet an deinem Hinweis' : 'prüft die Noten'}</b><p class="leise klein">Seit ${dauer(Date.now() - lauf.zeit)}. Meist dauert es fünf bis fünfzehn Minuten. Du kannst das Stück schon abspielen und die Seite schließen.${lauf.sitzung ? html` <a href=${lauf.sitzung} target="_blank" rel="noopener">In Claude zusehen</a>` : ''}</p></div>`) : wartet ? html`<div class="reihe zw"><div><b>Prüfung durch Claude wartet</b><p class="leise klein">${st?.bereit && !st.frei ? 'Für heute sind alle Starts verbraucht. Beim nächsten Öffnen mit freien Starts geht es weiter.' : 'Sie startet beim nächsten Öffnen.'}</p></div>${st?.frei > 0 && html`<${Knopf} art="klein" disabled=${zu} onClick=${() => los({})}>Jetzt prüfen<//>`}</div>` : ''}
    ${k && html`<details open=${auf ?? (of.length > 0 && of.length < 4)} onToggle=${(e) => sauf(e.currentTarget.open)}><summary><b>${k.wunsch ? `${k.wer} hat deinen Hinweis bearbeitet` : `Geprüft von ${k.wer}`}${k.wert ? `, ${k.wert} von 10` : ''}</b><small>${[an.length && `${an.length} übernommen`, of.length && `${of.length} zum Entscheiden`, k.spielAn && 'Klang angepasst'].filter(Boolean).join(', ') || 'Nichts zu ändern'}</small></summary><div class="stapel">${k.wunsch && html`<p class="leise klein">„${k.wunsch}“</p>`}${k.kurz && html`<p>${k.kurz}</p>`}${k.quelle && html`<p class="leise klein">Verglichen mit: ${k.quelle}</p>`}
      ${of.length > 0 && html`<h4>Zum Entscheiden</h4>${of.slice(0, 5).map(Z)}${of.length > 5 && html`<details><summary>${of.length - 5} weitere</summary>${of.slice(5).map(Z)}</details>`}`}
      ${k.spiel || k.st ? html`<div class="befund"><span>Klang</span><div><span>${k.spielWas || Object.entries(k.st?.neu || {}).map(([a, b]) => `${{ tempo: 'Tempo', ton: 'Tonart', t: 'Titel', wer: 'Komponist' }[a]} ${b}`).join(', ') || 'Einstellungen geändert'}</span></div><${Knopf} art="klein still" onClick=${() => um('spiel')}>${k.spielAn ? 'Zurück' : 'Übernehmen'}<//></div>` : ''}
      ${an.length > 0 && html`<h4>Übernommen</h4>${an.slice(0, 6).map(Z)}${an.length > 6 && html`<details><summary>${an.length - 6} weitere</summary>${an.slice(6).map(Z)}</details>`}`}${aus.length > 0 && html`<details><summary>${pl(aus.length, 'Vorschlag', 'Vorschläge')} abgelehnt</summary>${aus.map(Z)}</details>`}${k.falsch?.length > 0 && html`<p class="leise klein">${pl(k.falsch.length, 'Vorschlag passte', 'Vorschläge passten')} nicht und ${k.falsch.length > 1 ? 'fehlen' : 'fehlt'} deshalb: ${k.falsch.map(([t, g]) => `Takt ${t} (${g})`).join('; ')}.</p>`}${k.bild === false && k.wer === 'Claude' && html`<p class="leise klein">Ohne Bild geprüft. ${st?.version < 2 ? 'Mit der neuen Fassung des Workers claude-pro sieht Claude auch das Original, die Anleitung steht in den Einstellungen unter Verbindungen.' : 'Die PDF dazu liegt nicht auf diesem Gerät.'}</p>`}<div class="reihe"><${Knopf} art="klein still" onClick=${() => setz(mitBefund(l))}>Hinweise schließen<//></div></div></details>`}</section>`;
}
const BEISPIELE = { noten: ['Ein Bogen fehlt', 'Eine Note ist falsch', 'Der Rhythmus stimmt nicht'], klang: ['Zu schnell', 'Links zu laut', 'rit. deutlicher', 'Mehr Pedal'] };
/* Dialog: der KI sagen, was nicht stimmt. Claude ist vorgewählt, wenn das Konto es nutzen darf. Ohne Hinweis prüft Claude alles */
export function Verbessern({ zu, l, takt = -1, ok }) {
  const st = usePro(), N = anzahlTakte(l), nr0 = taktNr(l, 0), [w, sw] = useState(''), [f, sf] = useState(takt >= 0 ? 'teil' : 'alles'), [a, sa] = useState(String(Math.max(0, takt) + nr0)), [b, sb] = useState(String(Math.max(0, takt) + nr0)), [wer, swer] = useState('pro'), [lauf, sl] = useState(''), pro = !!st && wer === 'pro', P = (x, y) => enge(Math.round(+x || y) - nr0, 0, N - 1), von = f === 'teil' ? P(a, nr0) : undefined, bis = f === 'teil' ? Math.max(P(a, nr0), P(b, N)) + 1 : undefined, leer = pro && (!st.bereit || st.frei < 1);
  const los = async () => {
    const wunsch = w.trim().slice(0, 1500); if (!wunsch && !pro) return toast('Schreib kurz auf, was nicht stimmt.'); sl('Startet …');
    try {
      if (pro) { sl('Schickt Noten und Bilder …'); await anClaude([l.id], { wunsch, von, bis }); toast('Claude arbeitet daran. Das Ergebnis erscheint hier von selbst.', { ms: 7000 }); return zu(); }
      const v = von ?? 0, z = bis ?? N; if (z - v > 24) throw { msg: 'Die Edu-KI schafft höchstens 24 Takte auf einmal. Wähle einen Bereich.' }; sl('Denkt nach …'); let B = []; try { B = (await bilderVon(l, 1, v, z)).slice(0, 4).map((x) => x.daten); } catch {} const { json, anbieter } = await kiJson(auftragstext([l], { wunsch, von: v, bis: z, bilder: B.length > 0 }), { stufe: 'stark', max: 6000, ...(B.length ? { bilder: B } : {}), form: (j) => Array.isArray(j.aenderungen) || !!j.spiel }), r = einsetzen(l, json, { wer: anbieter || 'Edu-KI', wunsch, bild: B.length > 0 }); if (!r.befund.L.length && !r.befund.spielAn) toast(r.befund.kurz || 'Die KI hat nichts geändert.', { ms: 8000 }); ok(r); zu();
    } catch (e) { toast(e?.msg || 'Das hat nicht geklappt.', { art: 'warn', ms: 9000 }); } sl('');
  };
  return html`<div class="stapel"><${Feld} name="Was stimmt nicht?"><textarea rows="4" value=${w} placeholder="z. B. In Takt 12 fehlt links ein Bogen, und das Ende soll langsamer werden" onInput=${(e) => sw(e.target.value)}></textarea><//><div class="chipsw">${[...BEISPIELE.noten, ...BEISPIELE.klang].map((x) => html`<button type="button" class="chip" key=${x} onClick=${() => sw(w.trim() ? `${w.trim().replace(/[.,]$/, '')}. ${x}` : x)}>${x}</button>`)}</div>
    <${Segment} name="Wo" wert=${f} tun=${sf} optionen=${[['alles', 'Ganzes Stück'], ['teil', 'Nur ein Teil']]} />${f === 'teil' && html`<div class="formular"><${Feld} name="Von Takt"><input inputmode="numeric" value=${a} onInput=${(e) => sa(e.target.value)} /><//><${Feld} name="bis Takt"><input inputmode="numeric" value=${b} onInput=${(e) => sb(e.target.value)} /><//></div>`}
    ${st ? html`<${ProWahl} wer=${wer} tun=${swer} frage="Wer soll das machen?" />${pro && html`<p class="leise klein">${!st.bereit ? 'Claude Pro ist noch nicht fertig eingerichtet.' : `Heute noch ${st.frei} von ${st.grenze} Starts frei. Claude ${st.version >= 2 ? 'bekommt die Noten und Bilder des Originals und ' : ''}recherchiert bei Bedarf im Internet. Es dauert einige Minuten.`}</p>`}` : html`<p class="leise klein">Die Noten dieser Takte gehen an die KI.</p>`}</div>
    <div class="finfuss"><${Knopf} art="haupt-k" disabled=${!!lauf || leer} onClick=${los}>${lauf || (pro && !w.trim() ? 'Alles prüfen lassen' : 'Verbessern lassen')}<//></div>`;
}
export const verbessern = (p) => dialog('Verbessern lassen', Verbessern, { class: 'musik', p });
