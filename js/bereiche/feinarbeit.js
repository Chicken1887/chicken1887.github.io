/* Feinarbeit: Eine KI vergleicht eingelesene Noten mit dem Original, bewertet Fehler und bessert sie aus. Danach nimmt sie Hinweise an, was falsch gelesen ist oder falsch klingt.
   Neue Stücke prüft Claude Pro von selbst, das ist die einzige Ausnahme von „nichts läuft von selbst über Claude Pro“ und lässt sich abschalten.
   Die KI schlägt nur Änderungen je Takt vor (Schreibweise in notentext.js). Eingesetzt, geprüft und rückgängig gemacht wird hier.
   Am Lied: ki { wer, zeit, wert, kurz, quelle, wunsch, L: [{ t, neu, alt, was, art, schwere 1–3, sicher 0–1, an }], spiel, spielAlt, spielWas, spielAn } */
import { html, Icon, Knopf, Feld, Segment, toast, dialog, cx, pl, useState, useEffect } from '../kern/ui.js';
import { hole, setze, wert, setWert } from '../kern/store.js';
import { usePro, proStart, proStand, proPruefen, auftraege, proWeg, lang as dauer, ProWahl } from '../kern/claudepro.js';
import { kiJson, alsJson } from '../kern/ki.js';
import { konto } from '../kern/konto.js';
import { TONARTEN, anzahlTakte, taktNr } from './noten.js';
import { SCHRIFT, alsText, setzeTakte, zerlegt, taktText, namen, abdruck } from './notentext.js';
import { KLAVIERE } from '../kern/fluegel.js';
const wo = (id) => (hole('werke', id) ? 'werke' : hole('lieder', id) ? 'lieder' : ''), lied = (id) => hole('werke', id) || hole('lieder', id), enge = (x, a, b) => Math.max(a, Math.min(b, +x || 0));

/* ---------- Auftrag schreiben ---------- */
const FORM = `{"wert": 1 bis 10, wie gut die Noten jetzt stimmen, "kurz": "ein bis drei einfache Sätze auf Deutsch, was du gefunden hast", "quelle": "womit du verglichen hast, sonst leer", "stueck": {"tempo": Zahl, "ton": "Eb", "t": "Titel", "wer": "Komponist"} nur mit dem, was sich ändern soll,
"aenderungen": [{"takt": 5, "neu": {"R1": "der ganze Takt dieser Stimme neu"}, "was": "kurz auf Deutsch, zum Beispiel: b statt h, Bogen fehlte", "art": "ton|rhythmus|bogen|dynamik|text|pedal|sonst", "schwere": 1 kaum hörbar, 2 hörbar, 3 grob falsch, "sicher": 0 bis 1}],
"spiel": {} oder Einstellungen fürs Abspielen, "spielWas": "was sich am Klang ändert"}`;
const REGELN = `- Gib in "neu" immer den ganzen Takt der Stimme an, auch das, was schon stimmt. Je Takt und Stimme höchstens ein Eintrag. Die Längen müssen genau aufgehen.
- Eine zweite Stimme in derselben Zeile legst du mit R2 oder L2 an. Dann ergeben auch dort die Längen den ganzen Takt, Lücken schreibst du als x.
- Wiederholungen, Taktart, Tonart und Klammern stehen in "bau", zum Beispiel {"takt": 8, "bau": {"re": ":|"}, "was": "Wiederholung fehlte"}. Erlaubt sind li "|:", re ":|" "||" "|]", ta "3/4", ton "Eb", v "1", ve 1, zum Entfernen null. Ändert sich die Länge eines Takts, gib "lang" in Sechzehnteln und alle seine Stimmen an.
- "sicher" ehrlich angeben. Unter 0.75 entscheidet der Nutzer selbst.
- Ändere nichts, was stimmt, und erfinde nichts dazu.`;
const SPIEL = `Einstellungen in "spiel" (nur angeben, was sich ändern soll): "klavier": "konzert" | "jazz" | "klavier", "pedal": "noten" wie notiert | "auto" ergänzt | "aus", "balance": -1 linke Hand lauter bis 1 rechte Hand lauter, "dynamik": 0 flach bis 1.5 sehr deutlich, 1 wie notiert, "frei": 0 genau bis 1 sehr frei, "stellen": [{"von": 9, "bis": 12, "tempo": 0.9 mal so schnell, "laut": -2 bis 2 Stufen, "pedal": true, "art": "legato" | "staccato", "hand": 0 rechts | 1 links}] mit Takten einschließlich. "stellen" ersetzt die bisherige Liste.
Der Spieler setzt Dynamik, Gabeln, Bögen, Artikulation, Fermaten, Verzierungen und Wörter wie rit., a tempo, più mosso, cresc., dolce, legato, con pedale schon selbst um. Oft genügt es deshalb, ein fehlendes Zeichen in die Noten einzutragen, statt an den Einstellungen zu drehen.`;
const kopf = (l) => `Titel: ${l.t || 'unbekannt'}\nKomponist: ${l.wer || 'unbekannt'}\nTonart: ${l.ton} (${TONARTEN.find((t) => t[0] === l.ton)?.[1] || ''}), Taktart: ${l.takt}, Tempo: ${l.tempo} Viertel pro Minute\nStimmen: ${namen(l).map((n, i) => `${n} ${l.stimmen[i].name || ''}`.trim()).join(', ')}\nTakte: ${anzahlTakte(l)}${l.quelle?.pruef?.length ? `\nHier geht der Rhythmus nicht auf, zuerst ansehen: Takt ${l.quelle.pruef.map((t) => t + 1).join(', ')}` : ''}${l.spiel ? `\nEinstellungen jetzt: ${JSON.stringify(stellenAus(l.spiel))}` : ''}`;
const stellenAus = (s) => ({ ...s, ...(s.stellen ? { stellen: s.stellen.map((x) => ({ ...x, von: x.von + 1 })) } : {}) });
const zeilenBilder = (l) => (l.bau || []).reduce((M, b, t) => { const i = b.sys || 0; (M[i] ||= [t + 1, t + 1])[1] = t + 1; return M; }, []);
const BLICK = `Arbeite wie ein Lektor im Notenverlag und achte auf Feinheiten. Vergleiche Takt für Takt mit dem Original:
1. Tonhöhen und Vorzeichen, auch Auflösungszeichen, Vorzeichen aus demselben Takt, Schlüsselwechsel und 8va.
2. Rhythmus: Punktierungen, N-tolen, Pausen, Haltebögen, Vorschlagsnoten, welche Töne zu welcher Stimme gehören.
3. Bögen: Wo beginnt und endet jeder einzelne? Bindebogen und Haltebogen nicht verwechseln. Bögen über den Zeilenwechsel.
4. Dynamik, Gabeln, Akzente, staccato, tenuto, Fermaten, Verzierungen, Pedal.
5. Wörter zu Tempo, Rhythmus und Ausdruck, Metronomzahl, Wiederholungen und Klammern.
6. Klingt es musikalisch sinnvoll? Dissonanzen, die nicht zum Stil passen, sind oft Lesefehler.`;
/* L: Lieder, wunsch: Hinweis des Nutzers oder leer. mitBild: Bilder der Notenzeilen liegen bei */
function auftragstext(L, { wunsch, von, bis, bilder, pro }) {
  const viele = L.length > 1, einzeln = von !== undefined; return `${wunsch ? `Der Nutzer hat eingelesene Noten vor sich und meldet ein Problem. Finde die Ursache und behebe genau das, in den Noten, beim Abspielen oder in beidem. Fällt dir daneben ein klarer Lesefehler auf, nimm ihn dazu.\nHinweis des Nutzers: „${wunsch}“${einzeln ? `\nEs geht um Takt ${von + 1} bis ${bis}.` : ''}` : `Ein Programm hat ${viele ? `${L.length} Klavierstücke` : 'ein Musikstück'} aus gedruckten Noten eingelesen. Prüfe das Ergebnis, bevor es abgespielt wird, bewerte die Fehler und bessere sie aus.`}

${BLICK}
${bilder ? `\nDie Bilder der Notenzeilen liegen bei und sind maßgeblich. ${pro ? 'Sieh dir jedes an.' : ''} Dateiname: Stück, Zeile, Takte.` : '\nEin Bild liegt nicht bei. Ändere deshalb nur, was sich aus den Noten selbst oder aus einer verlässlichen Quelle ergibt.'}${pro ? '\nErkennst du das Stück, recherchiere im Internet eine freie Ausgabe (Mutopia, IMSLP, Wikipedia, KernScores) oder Angaben zu Tempo und Vortrag, wenn dir das bei Zweifeln hilft. Bei Unterschieden gilt das Bild, denn Ausgaben weichen voneinander ab.' : ''}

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
  if (l.lage?.length) { for (const [i, z] of l.lage.entries()) { const m = M[i]; if (!z || !Q[z[0]] || (von !== undefined && m && (m[1] <= von || m[0] > bis))) continue; const c = await blatt(z[0]), vor = l.lage[i - 1]?.[0] === z[0] ? l.lage[i - 1][2] : 0, nach = l.lage[i + 1]?.[0] === z[0] ? l.lage[i + 1][1] : 1, rand = 0.05; o.push({ name: `stueck${nr}_zeile${zwei(i + 1)}${m ? `_takt${m[0]}-${m[1]}` : ''}.jpg`, daten: streifen(c, Math.max(0, z[1] - Math.min(rand, (z[1] - vor) * 0.8)), Math.min(1, z[2] + Math.min(rand, (nach - z[2]) * 0.8)), 1900, 0.7) }); } }
  else for (let s = 0; s < Math.min(Q.length, 12); s++) { const c = await blatt(s); o.push({ name: `stueck${nr}_seite${zwei(s + 1)}.jpg`, daten: streifen(c, 0, 1, Math.min(1700, c.width), 0.65) }); }
  for (const q of S.values()) q.c.width = 0; return o;
}

/* ---------- Starten ---------- */
export const laeuftFuer = (id) => auftraege().find((x) => x.art === 'noten' && x.p?.ids?.includes(id)), wartetFuer = (id) => wert('notenWarten', []).some((x) => x.ids.includes(id));
const nichtMehrWarten = (ids) => { const W = wert('notenWarten', []), n = W.map((x) => ({ ...x, ids: x.ids.filter((i) => !ids.includes(i)) })).filter((x) => x.ids.length); if (n.length !== W.length || W.some((x, i) => x.ids.length !== n[i]?.ids.length)) setWert('notenWarten', n); };
const druecke = (l) => { const Z = zerlegt(l), N = namen(l), o = {}; Z.G.forEach((_, t) => N.forEach((n, i) => { const w = taktText(Z, i, t); if (w && !/^x:[\d.]+$/.test(w)) o[`${t}|${n}`] = abdruck(w); })); return o; };
/* Ein Auftrag an Claude Pro für ein oder mehrere Stücke */
export async function anClaude(ids, { wunsch = '', von, bis } = {}) {
  const L = ids.map(lied).filter(Boolean); if (!L.length) return null; const st = proStand() || (await proPruefen(true)), kannBild = st?.version >= 2, anlagen = []; if (kannBild) for (const [i, l] of L.entries()) if (anlagen.length < 48) try { anlagen.push(...(await bilderVon(l, i + 1, von, bis)).slice(0, 48 - anlagen.length)); } catch (e) { console.warn('Bilder für Claude', e); }
  const text = auftragstext(L, { wunsch, von, bis, bilder: anlagen.length > 0, pro: true }), grenze = kannBild ? 6e5 : 58000; if (text.length > grenze && L.length > 1) { await anClaude(ids.slice(0, ids.length >> 1), { wunsch }); return anClaude(ids.slice(ids.length >> 1), { wunsch }); } if (text.length > grenze) throw { msg: 'Das Stück ist zu lang für einen Auftrag. Wähle einen Taktbereich.' };
  const D = Object.fromEntries(L.map((l) => [l.id, druecke(l)])), r = await proStart({ art: 'noten', t: wunsch ? `„${L[0].t || 'Stück'}“ verbessern` : L.length > 1 ? `${L.length} eingelesene Stücke prüfen` : `„${L[0].t || 'Stück'}“ prüfen`, text: kannBild ? 'Die ganze Aufgabe steht in der Anlage aufgabe.txt. Die übrigen Anlagen sind Bilder der Notenzeilen aus dem Original.' : text, anlagen: kannBild ? [{ name: 'aufgabe.txt', daten: text }, ...anlagen] : [], p: { ids: L.map((l) => l.id), wunsch, bild: anlagen.length > 0 } }); try { localStorage.setItem(`tagwerk.druck.${r.id}`, JSON.stringify(D)); } catch {} nichtMehrWarten(ids); return r;
}
/* Nach dem Einlesen: sofort prüfen lassen, oder merken und nachholen, sobald wieder Starts frei sind */
export async function pruefenLassen(ids) {
  if (!ids.length || !konto() || !wert('notenPruefung', true)) return; const st = proStand() || (await proPruefen()); if (!st) return; const warten = () => setWert('notenWarten', [...wert('notenWarten', []), { ids, zeit: Date.now() }]);
  if (!st.bereit || st.frei < 1) { warten(); toast(st.bereit ? 'Gespeichert. Für heute sind alle Starts von Claude Pro verbraucht, geprüft wird beim nächsten Öffnen mit freien Starts.' : 'Gespeichert. Claude Pro ist noch nicht fertig eingerichtet, die Prüfung wartet so lange.', { ms: 8000 }); return; }
  try { await anClaude(ids); toast(ids.length > 1 ? 'Claude prüft jetzt die Stücke. Du kannst sie schon abspielen.' : 'Claude prüft jetzt die Noten. Du kannst das Stück schon abspielen.', { ms: 6000 }); } catch (e) { warten(); toast(`Die Prüfung durch Claude wartet: ${e?.msg || 'Das hat gerade nicht geklappt.'}`, { art: 'warn', ms: 9000 }); }
}
let geholt = false;
export async function nachholen() { if (geholt) return; geholt = true; const W = wert('notenWarten', []); if (!W.length || !wert('notenPruefung', true)) return; const st = await proPruefen(); if (!st?.bereit || !(st.frei > 0)) return; const ids = W[0].ids.filter((i) => lied(i) && !laeuftFuer(i)); if (!ids.length) return nichtMehrWarten(W[0].ids); try { await anClaude(ids); toast('Claude prüft jetzt die Noten, die noch gewartet haben.'); } catch {} }

/* ---------- Antwort einsetzen ---------- */
const SPIELFELDER = { klavier: (v) => (KLAVIERE.some((k) => k[0] === v) ? v : undefined), pedal: (v) => (['noten', 'auto', 'aus'].includes(v) ? v : undefined), balance: (v) => enge(v, -1, 1), dynamik: (v) => enge(v, 0, 1.5), frei: (v) => enge(v, 0, 1), stellen: (v, n) => (Array.isArray(v) ? v.slice(0, 40).map((s) => { const von = Math.round(enge(s.von, 1, n)) - 1, o = { von, bis: Math.max(von + 1, Math.round(enge(s.bis ?? s.von, 1, n))) }; if (s.tempo) o.tempo = enge(s.tempo, 0.4, 2); if (s.laut) o.laut = enge(s.laut, -3, 3); if (typeof s.pedal === 'boolean') o.pedal = s.pedal; if (['legato', 'staccato'].includes(s.art)) o.art = s.art; if (s.hand === 0 || s.hand === 1) o.hand = s.hand; return o; }) : undefined) };
/* j: Antwort der KI für ein Lied. D: Abdrücke der Takte beim Auftrag, damit eigene Änderungen seitdem stehen bleiben. bereich: nur dort automatisch */
export function einsetzen(l, j, { wer, wunsch = '', D, bild } = {}) {
  let n = l; const L = [], N = anzahlTakte(l), da = new Set(), grenze = wunsch ? 0.6 : bild ? 0.75 : 0.85; for (const a of Array.isArray(j.aenderungen) ? j.aenderungen.slice(0, 400) : []) {
    const t = Math.round(+a?.takt) - 1; if (!(t >= 0 && t < N)) continue; const neu = Object.fromEntries(Object.entries(a.neu && typeof a.neu === 'object' ? a.neu : {}).filter(([k, v]) => typeof v === 'string' && v.trim() && !da.has(`${t}|${k}`))), bau = a.bau && typeof a.bau === 'object' ? Object.fromEntries(Object.entries(a.bau).filter(([k]) => ['ta', 'ton', 'li', 're', 'v', 've'].includes(k))) : null; if (!Object.keys(neu).length && !(bau && Object.keys(bau).length)) continue;
    const c = { t, neu, ...(bau && Object.keys(bau).length ? { bau } : {}), ...(+a.lang > 0 ? { lang: +a.lang } : {}), was: String(a.was || 'Geändert').slice(0, 160), art: String(a.art || 'sonst').slice(0, 12), schwere: Math.round(enge(a.schwere || 2, 1, 3)), sicher: enge(a.sicher ?? 0.7, 0, 1), an: false };
    try { const Z = zerlegt(n), Nm = namen(n), gleich = Object.entries(neu).every(([k, w]) => taktText(Z, Nm.indexOf(k), t) === w.trim()) && !c.bau; if (gleich) continue; const r = setzeTakte(n, [c]), alt = r.alt[0], neuText = Object.fromEntries(Object.keys(neu).map((k) => [k, taktText(zerlegt(r.l), namen(r.l).indexOf(k), t)])); if (!c.bau && Object.entries(neuText).every(([k, w]) => alt.neu[k] === w)) continue; c.neu = neuText; c.alt = alt; const beruehrt = D && Object.keys(neu).some((k) => D[`${t}|${k}`] && D[`${t}|${k}`] !== abdruck(alt.neu[k])); if (c.sicher >= grenze && !beruehrt) { n = r.l; c.an = true; } L.push(c); Object.keys(neu).forEach((k) => da.add(`${t}|${k}`)); } catch (e) { console.warn('Änderung passt nicht', t + 1, e?.msg || e); }
  }
  const s = j.stueck && typeof j.stueck === 'object' ? j.stueck : {}, st = {}, stAlt = {}; if (+s.tempo >= 20 && +s.tempo <= 300 && Math.round(+s.tempo) !== l.tempo) st.tempo = Math.round(+s.tempo); if (TONARTEN.some((t) => t[0] === s.ton) && s.ton !== l.ton) st.ton = s.ton; for (const k of ['t', 'wer']) if (typeof s[k] === 'string' && s[k].trim() && !(l[k] || '').trim()) st[k] = s[k].trim().slice(0, 90); for (const k in st) stAlt[k] = l[k] ?? null;
  const sp = {}; if (j.spiel && typeof j.spiel === 'object') for (const [k, f] of Object.entries(SPIELFELDER)) if (j.spiel[k] !== undefined && j.spiel[k] !== null) { const v = f(j.spiel[k], N); if (v !== undefined) sp[k] = v; }
  const mitSpiel = Object.keys(sp).length > 0 || Object.keys(st).length > 0; if (mitSpiel) n = { ...n, ...st, ...(Object.keys(sp).length ? { spiel: { ...n.spiel, ...sp } } : {}) }; const offen = L.filter((c) => !c.an);
  if (n.quelle?.pruef && (!wunsch || L.some((c) => c.an))) { const G = new Set(L.filter((c) => c.an).map((c) => c.t)); n = { ...n, quelle: { ...n.quelle, pruef: n.quelle.pruef.filter((t) => !G.has(t)) } }; if (!n.quelle.pruef.length) delete n.quelle.pruef; } if (n.quelle && !wunsch && +j.wert) n = { ...n, quelle: { ...n.quelle, wert: Math.round(enge(j.wert, 1, 10)) } };
  return { ...n, ki: { wer, zeit: Date.now(), wert: +j.wert ? Math.round(enge(j.wert, 1, 10)) : 0, kurz: String(j.kurz || '').slice(0, 700), quelle: String(j.quelle || '').slice(0, 200), wunsch, bild: !!bild, L, ...(mitSpiel ? { st: { neu: st, alt: stAlt }, spiel: sp, spielAlt: l.spiel || null, spielWas: String(j.spielWas || '').slice(0, 200), spielAn: true } : {}), offen: offen.length } };
}
/* Aus claudepro.js, wenn die Antwort da ist */
export function ausClaude(x, text) {
  const j = alsJson(text); if (!j) throw { msg: 'Claude hat geantwortet, aber nicht in der verlangten Form.' }; let D = {}; try { D = JSON.parse(localStorage.getItem(`tagwerk.druck.${x.id}`) || '{}'); localStorage.removeItem(`tagwerk.druck.${x.id}`); } catch {}
  const ids = x.p.ids, J = Array.isArray(j.stuecke) ? j.stuecke : [j]; let n = 0, offen = 0, letzte = ''; ids.forEach((id, i) => { const l = lied(id), a = J.find((q) => +q.nr === i + 1) || J[i]; if (!l || !a) return; const r = einsetzen(l, a, { wer: 'Claude', wunsch: x.p.wunsch, D: D[id], bild: x.p.bild }); n += r.ki.L.filter((c) => c.an).length + (r.ki.spielAn ? 1 : 0); offen += r.ki.offen; letzte = id; setze(wo(id), r); });
  if (!letzte) throw { msg: 'Das Stück dazu gibt es nicht mehr.' }; return { text: `Claude ist fertig: ${n ? `${pl(n, 'Verbesserung', 'Verbesserungen')} übernommen` : offen ? 'nichts ohne dich geändert' : 'keine Fehler gefunden'}${offen ? `, ${pl(offen, 'Stelle', 'Stellen')} zum Entscheiden` : ''}`, knopf: 'Ansehen', tun: () => globalThis.tagwerk.gehe('musik', 'noten', ...(ids.length === 1 ? [letzte] : [])) };
}
/* Eine einzelne Änderung oder den Klang ein- und ausschalten */
export function schalte(l, i) {
  const k = l.ki; if (i === 'spiel') { const an = !k.spielAn; return { ...l, ...(an ? k.st.neu : Object.fromEntries(Object.entries(k.st.alt).map(([a, b]) => [a, b ?? '']))), spiel: an ? { ...l.spiel, ...k.spiel } : k.spielAlt || undefined, ki: { ...k, spielAn: an } }; }
  const c = k.L[i], q = c.an ? { ...c.alt, t: c.t } : { t: c.t, neu: c.neu, bau: c.bau, lang: c.lang }, r = setzeTakte(l, [q]), L = k.L.map((x, n) => (n === i ? { ...x, an: !x.an, ...(c.an ? {} : { alt: r.alt[0] }) } : x)); return { ...r.l, ki: { ...k, L, offen: L.filter((x) => !x.an && !x.nein).length } };
}

/* ---------- Oberfläche ---------- */
const SCHWERE = ['', 'klein', 'hörbar', 'grob'], stimme = (k) => ({ R: 'rechte Hand', L: 'linke Hand' })[k?.[0]] || `Zeile ${k?.slice(1).replace(/\D/g, '')}`;
/* Was die KI gefunden hat. setz(neues Lied) speichert, zuTakt(t) zeigt die Stelle */
export function KiBefund({ l, setz, zuTakt }) {
  const [, s] = useState(0), st = usePro(), k = l.ki, lauf = laeuftFuer(l.id), wartet = !lauf && wartetFuer(l.id); useEffect(() => { if (!lauf) return; const t = setInterval(() => s((x) => x + 1), 15000); return () => clearInterval(t); }, [!!lauf]);
  const um = (i) => { try { setz(schalte(l, i)); } catch (e) { toast(e?.msg ? `Das passt nicht mehr: ${e.msg}.` : 'Das passt nicht mehr, der Takt wurde inzwischen geändert.', { art: 'warn' }); } }, nein = (i) => { const L = k.L.map((x, n) => (n === i ? { ...x, nein: 1 } : x)); setz({ ...l, ki: { ...k, L, offen: L.filter((x) => !x.an && !x.nein).length } }); };
  const Z = ({ c, i }) => html`<div class="befund"><button type="button" class="linkk" onClick=${() => zuTakt(c.t)}>Takt ${taktNr(l, c.t)}</button><div><span>${c.was}</span><small>${[...new Set(Object.keys(c.neu || {}).map(stimme))].join(', ')}${c.schwere ? `${Object.keys(c.neu || {}).length ? ', ' : ''}${SCHWERE[c.schwere]}` : ''}${c.an ? '' : `, ${Math.round(c.sicher * 100)} % sicher`}</small></div><div class="reihe eng">${c.an ? html`<${Knopf} art="klein still" onClick=${() => um(i)}>Zurück<//>` : html`<${Knopf} art="klein" onClick=${() => um(i)}>Übernehmen<//>${!c.nein && html`<${Knopf} art="klein still" aria-label="Nicht übernehmen" i="x" onClick=${() => nein(i)} />`}`}</div></div>`;
  if (!k && !lauf && !wartet) return null; const A = (k?.L || []).map((c, i) => ({ c, i })), an = A.filter((x) => x.c.an), of = A.filter((x) => !x.c.an && !x.c.nein), aus = A.filter((x) => x.c.nein && !x.c.an);
  return html`<section class="karte kibef">${lauf ? (lauf.f ? html`<div class="reihe zw"><p>${lauf.f}</p><${Knopf} art="klein still" onClick=${() => { proWeg(lauf.id); s((x) => x + 1); }}>Schließen<//></div>` : html`<div role="status"><b>Claude ${lauf.p.wunsch ? 'arbeitet an deinem Hinweis' : 'prüft die Noten'}</b><p class="leise klein">Seit ${dauer(Date.now() - lauf.zeit)}. Meist dauert es fünf bis fünfzehn Minuten. Du kannst das Stück schon abspielen und die Seite schließen.${lauf.sitzung ? html` <a href=${lauf.sitzung} target="_blank" rel="noopener">In Claude zusehen</a>` : ''}</p></div>`) : wartet ? html`<div class="reihe zw"><div><b>Prüfung durch Claude wartet</b><p class="leise klein">${st?.bereit && !st.frei ? 'Für heute sind alle Starts verbraucht. Beim nächsten Öffnen mit freien Starts geht es weiter.' : 'Sie startet beim nächsten Öffnen.'}</p></div>${st?.frei > 0 && html`<${Knopf} art="klein" onClick=${() => anClaude([l.id]).then(() => s((x) => x + 1), (e) => toast(e?.msg || 'Das hat nicht geklappt.', { art: 'warn' }))}>Jetzt prüfen<//>`}</div>` : ''}
    ${k && html`<div class="reihe zw"><b>${k.wunsch ? `${k.wer} hat deinen Hinweis bearbeitet` : `Geprüft von ${k.wer}`}${k.wert ? `, ${k.wert} von 10` : ''}</b><${Knopf} art="klein still" onClick=${() => setz({ ...l, ki: undefined })}>Fertig<//></div>${k.wunsch && html`<p class="leise klein">„${k.wunsch}“</p>`}${k.kurz && html`<p>${k.kurz}</p>`}${k.quelle && html`<p class="leise klein">Verglichen mit: ${k.quelle}</p>`}
      ${of.length > 0 && html`<h4>${pl(of.length, 'Stelle', 'Stellen')} zum Entscheiden</h4>${of.slice(0, 4).map(Z)}${of.length > 4 && html`<details><summary>${of.length - 4} weitere</summary>${of.slice(4).map(Z)}</details>`}`}
      ${k.spiel || k.st ? html`<div class="befund"><span>Klang</span><div><span>${k.spielWas || Object.entries(k.st?.neu || {}).map(([a, b]) => `${{ tempo: 'Tempo', ton: 'Tonart', t: 'Titel', wer: 'Komponist' }[a]} ${b}`).join(', ') || 'Einstellungen geändert'}</span></div><${Knopf} art="klein still" onClick=${() => um('spiel')}>${k.spielAn ? 'Zurück' : 'Übernehmen'}<//></div>` : ''}
      ${an.length > 0 && html`<details><summary>${pl(an.length, 'Verbesserung', 'Verbesserungen')} übernommen</summary>${an.map(Z)}</details>`}${aus.length > 0 && html`<details><summary>${pl(aus.length, 'Vorschlag', 'Vorschläge')} abgelehnt</summary>${aus.map(Z)}</details>`}${!A.length && !k.spiel && !k.st && html`<p class="leise">Nichts zu ändern.</p>`}${k.bild === false && k.wer === 'Claude' && html`<p class="leise klein">Ohne Bild geprüft. Mit der neuen Fassung des Workers claude-pro sieht Claude auch das Original, die Anleitung steht in den Einstellungen unter Verbindungen.</p>`}`}</section>`;
}
const BEISPIELE = { noten: ['Ein Bogen fehlt', 'Eine Note ist falsch', 'Der Rhythmus stimmt nicht'], klang: ['Zu schnell', 'Links zu laut', 'rit. deutlicher', 'Mehr Pedal'] };
/* Dialog: der KI sagen, was nicht stimmt. Claude ist vorgewählt, wenn das Konto es nutzen darf */
export function Verbessern({ zu, l, takt = -1, ok }) {
  const st = usePro(), N = anzahlTakte(l), [w, sw] = useState(''), [f, sf] = useState(takt >= 0 ? 'teil' : 'alles'), [a, sa] = useState(Math.max(1, takt + 1)), [b, sb] = useState(Math.min(N, Math.max(1, takt + 1))), [wer, swer] = useState('pro'), [lauf, sl] = useState(''), pro = !!st && wer === 'pro', versatz = taktNr(l, 0) - 1, P = (x, y) => Math.max(1, Math.min(N, Math.round(+x) || y)), von = f === 'teil' ? P(a, 1) - 1 : undefined, bis = f === 'teil' ? Math.max(P(a, 1), P(b, N)) : undefined, leer = pro && (!st.bereit || st.frei < 1);
  const los = async () => {
    const wunsch = w.trim().slice(0, 1500); if (!wunsch) return toast('Schreib kurz auf, was nicht stimmt.'); sl('Startet …');
    try {
      if (pro) { sl('Schickt Noten und Bilder …'); await anClaude([l.id], { wunsch, von, bis }); toast('Claude arbeitet daran. Das Ergebnis erscheint hier von selbst.', { ms: 7000 }); return zu(); }
      const v = von ?? 0, z = bis ?? N; if (z - v > 24) throw { msg: 'Die Edu-KI schafft höchstens 24 Takte auf einmal. Wähle einen Bereich.' }; sl('Denkt nach …'); let B = []; try { B = (await bilderVon(l, 1, v, z)).slice(0, 4).map((x) => x.daten); } catch {} const { json, anbieter } = await kiJson(auftragstext([l], { wunsch, von: v, bis: z, bilder: B.length > 0 }), { stufe: 'stark', max: 6000, ...(B.length ? { bilder: B } : {}), form: (j) => Array.isArray(j.aenderungen) || !!j.spiel }), r = einsetzen(l, json, { wer: anbieter || 'Edu-KI', wunsch, bild: B.length > 0 }); if (!r.ki.L.length && !r.ki.spielAn) toast(r.ki.kurz || 'Die KI hat nichts geändert.', { ms: 8000 }); ok(r); zu();
    } catch (e) { toast(e?.msg || 'Das hat nicht geklappt.', { art: 'warn', ms: 9000 }); } sl('');
  };
  return html`<div class="stapel"><${Feld} name="Was stimmt nicht?"><textarea rows="4" value=${w} placeholder="z. B. In Takt 12 fehlt links ein Bogen, und das Ende soll langsamer werden" onInput=${(e) => sw(e.target.value)}></textarea><//><div class="chipsw">${[...BEISPIELE.noten, ...BEISPIELE.klang].map((x) => html`<button type="button" class="chip" key=${x} onClick=${() => sw(w.trim() ? `${w.trim().replace(/[.,]$/, '')}. ${x}` : x)}>${x}</button>`)}</div>
    <${Segment} name="Wo" wert=${f} tun=${sf} optionen=${[['alles', 'Ganzes Stück'], ['teil', 'Nur ein Teil']]} />${f === 'teil' && html`<div class="formular"><${Feld} name="Von Takt"><input inputmode="numeric" value=${a + versatz} onInput=${(e) => sa((+e.target.value || 0) - versatz)} /><//><${Feld} name="bis Takt"><input inputmode="numeric" value=${b + versatz} onInput=${(e) => sb((+e.target.value || 0) - versatz)} /><//></div>`}
    ${st ? html`<${ProWahl} wer=${wer} tun=${swer} frage="Wer soll das machen?" />${pro && html`<p class="leise klein">${!st.bereit ? 'Claude Pro ist noch nicht fertig eingerichtet.' : `Heute noch ${st.frei} von ${st.grenze} Starts frei. Claude ${st.version >= 2 ? 'bekommt die Noten und Bilder des Originals und ' : ''}recherchiert bei Bedarf im Internet. Es dauert einige Minuten.`}</p>`}` : html`<p class="leise klein">Die Noten dieser Takte gehen an die KI.</p>`}</div>
    <div class="finfuss"><${Knopf} art="haupt-k" disabled=${!!lauf || leer} onClick=${los}>${lauf || 'Verbessern lassen'}<//></div>`;
}
export const verbessern = (p) => dialog('Verbessern lassen', Verbessern, { class: 'musik', p });
