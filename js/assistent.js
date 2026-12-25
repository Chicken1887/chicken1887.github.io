/* Der gemeinsame KI-Assistent: Fragezeile in jedem Bereich, Gespräch, Recherche mit Quellen und Vorschläge, die man mit einem Tipp einträgt */
import { html, Icon, Knopf, Text, Segment, toast, dialog, kopieren, waehlen, bildKlein, pdfText, useState, useRef, useEffect, cx, Leer } from './kern/ui.js';
import { ki, kiJson, diktat, hoerZu, vorlesen, claudeDa, CLAUDE_MODELLE } from './kern/ki.js';
import { liste, setze, hole, wert, setWert, loesche, uid } from './kern/store.js';
import { heute, plus, fmt, lang, relativ, TAGE, wtag, uhr } from './kern/zeit.js';
import { useKalender, fach, fachAus, summeProTag, dieseWoche } from './kern/plan.js';
import { wikiSuche, wikiText, studien, pmc, nachrichten } from './kern/quellen.js';
import { gesundText, REGEL } from './kern/gesund.js';

/* ---------- Was die KI über den Bereich wissen darf ---------- */
export function kontext(b, kal) {
  const z = [], T = (e) => `${e.von ? e.von + (e.bis ? '–' + e.bis : '') + ' ' : ''}${e.t}${e.raum ? ' (Raum ' + e.raum + ')' : ''}${e.status === 'entfall' ? ' ENTFÄLLT' : ''}`;
  z.push(`Heute ist ${lang(heute())} ${heute().slice(0, 4)}, ${uhr(new Date())} Uhr.`);
  if (kal && b !== 'musik') { const d = b === 'heute' ? 7 : 3; for (let i = 0; i < d; i++) { const t = plus(heute(), i), l = kal.tag(t).filter((e) => e.art !== 'aufgabe'); if (l.length) z.push(`${fmt(t)} (${t}): ${l.map(T).join('; ')}`); } }
  const auf = liste('aufgaben').filter((a) => !a.fertig).sort((a, c) => (a.faellig || '9') < (c.faellig || '9') ? -1 : 1).slice(0, 25);
  if (auf.length && b === 'heute') z.push('Offene Aufgaben: ' + auf.map((a) => `${a.art === 'ha' ? `HA ${fach(a.fach)?.name || ''}: ` : ''}${a.t}${a.faellig ? ` (fällig ${a.faellig})` : ''}`).join('; '));
  const pr = liste('pruefungen').filter((p) => p.tag >= heute()).sort((a, c) => (a.tag < c.tag ? -1 : 1)).slice(0, 10);
  if (pr.length && ['heute', 'schule'].includes(b)) z.push('Prüfungen: ' + pr.map((p) => `${p.tag} ${p.art || ''} ${fach(p.fach)?.name || ''} ${p.t || ''}${p.stoff?.length ? ' Stoff: ' + p.stoff.map((s) => s.t + (s.ok ? ' (kann ich)' : '')).join(', ') : ''}`).join('; '));
  if (b === 'schule') z.push('Fächer: ' + liste('faecher').map((f) => f.name).join(', '), 'Unterlagen (neueste zuerst): ' + liste('notizen').sort((a, c) => c.u - a.u).slice(0, 25).map((n) => `${n.t}${fach(n.fach) ? ` (${fach(n.fach).name})` : ''}`).join('; '));
  if (b === 'musik') { const st = liste('stuecke').filter((s) => s.status !== 'fertig'); z.push(`Instrument: ${wert('instrument', 'Klavier')}, ${wert('niveau', 'mittleres Niveau')}.`); if (st.length) z.push('Stücke: ' + st.map((s) => `${s.t}${s.wer ? ' von ' + s.wer : ''}, ${s.tempo || '?'} von ${s.zielTempo || '?'} bpm${s.stellen?.length ? ', offene Stellen: ' + s.stellen.filter((x) => !x.ok).map((x) => x.t).join(', ') : ''}${s.ziel ? ', Ziel bis ' + s.ziel : ''}`).join('; ')); z.push(`Geübt diese Woche: ${dieseWoche(summeProTag('uebung'))} Minuten.`); }
  if (b === 'schach') { const L = liste('partien').sort((a, c) => c.t - a.t).slice(0, 8); if (L.length) z.push('Letzte Schachpartien (mit Stockfish analysiert): ' + L.map((p) => `${p.er || 'eigene Eröffnung'}, ${p.ich === 'w' ? 'Weiß' : 'Schwarz'}, ${{ S: 'gewonnen', U: 'remis', N: 'verloren' }[p.erg]}, Genauigkeit ${p.acc[p.ich === 'w' ? 0 : 1]}`).join('; ')); }
  if (b === 'sport') {
    z.push(wert('kiGesundheit', false) ? gesundText(kal) : 'Gesundheits- und Trainingsdaten sind für die KI nicht freigegeben. Freigeben kann der Nutzer sie unter Sport, Verlauf.');
    z.push('Hauptsportart: ' + wert('sportart', 'Fußball')); if (kal?.spiel.d) z.push('Nächste Spiele: ' + kal.spiel.d.spiele.filter((s) => s.tag >= heute()).slice(0, 4).map((s) => `${s.tag} ${s.zeit} ${s.heim} gegen ${s.gast} (${s.art})`).join('; '));
  }
  if (b === 'social') { const v = liste('videos').filter((x) => x.status !== 'online').slice(0, 20); z.push('Geplante Videos: ' + (v.map((x) => `${x.t} [${x.status}]${x.tag ? ' am ' + x.tag : ''}`).join('; ') || 'keine'), 'Kanalthema: ' + (wert('socialThema', '') || 'nicht angegeben')); }
  return z.join('\n');
}
/* Eigene Unterlagen, die zur Frage passen. Sucht auf dem Gerät nach seltenen Wörtern der Frage */
const FUELL = new Set('aber alle auch auf aus bei bitte dass dann das dem den der des die dies dir doch ein eine einem einen einer erklär erkläre es für hab habe hat ich ihm ihr in ist kann kannst mach mal mein meine meinem meinen meiner mich mir mit nach nicht noch nur oder sich sie sind so soll über um und uns von war was welche wenn wer wie wird wo zu zum zur fass zusammen erstell'.split(' '));
export function ausUnterlagen(frage, n = 3) {
  const w = [...new Set(String(frage).toLowerCase().split(/[^a-zäöüß0-9]+/).filter((x) => x.length > 2 && !FUELL.has(x)))]; if (!w.length) return []; const N = liste('notizen').map((x) => ({ x, t: `${x.t} ${x.t} ${x.t} ${fach(x.fach)?.name || ''} ${x.tags || ''} ${x.kurz || ''} ${x.x || ''} ${(x.dateien || []).map((d) => d.text || '').join(' ')}`.toLowerCase() }));
  const df = Object.fromEntries(w.map((k) => [k, N.filter((q) => q.t.includes(k)).length]));
  return N.map((q) => [q.x, w.reduce((a, k) => a + (df[k] ? Math.min(4, q.t.split(k).length - 1) * Math.log(1 + N.length / df[k]) : 0) * (q.x.t.toLowerCase().includes(k) ? 2 : 1), 0)]).filter((q) => q[1] > 1.2).sort((a, b) => b[1] - a[1]).slice(0, n).map((q) => q[0]);
}
const unterlagenText = (l) => l.map((n) => `Unterlage „${n.t}“${fach(n.fach) ? ` (${fach(n.fach).name})` : ''}:\n${[n.kurz, n.x, ...(n.dateien || []).map((d) => d.text || '')].filter(Boolean).join('\n').slice(0, 9000)}`).join('\n\n');
const REGELN = `Du bist der Assistent in Tagwerk, der persönlichen Alltagsseite eines Schülers in der Oberstufe. Antworte auf Deutsch, per Du, klar und knapp. Beginne mit der Antwort, nicht mit einer Einleitung. Erfinde nichts: Wenn du etwas nicht sicher weißt, sag es. Schreibe Formeln als normalen Text mit Unicode (x², √, ∫), kein LaTeX. Bei Schulstoff erklärst du den Weg, nicht nur das Ergebnis. Stützt du dich auf eine seiner Unterlagen, nenne ihren Titel. Denk auch an andere Bereiche, wenn das hilft, zum Beispiel Schlaf vor einer Prüfung oder den Bus zur ersten Stunde. ${REGEL}
Nur wenn der Nutzer etwas eintragen oder erstellen will, hängst du am Ende einen Block an, eine JSON-Zeile pro Eintrag:
\`\`\`aktion
{"art":"termin","t":"Text","tag":"JJJJ-MM-TT","von":"HH:MM"}
\`\`\`
Erlaubte Formen: {"art":"termin","t","tag","von":"HH:MM","bis","ort"}, {"art":"pruefung","t","fach","tag"}, {"art":"notiz","t","x","fach"}, {"art":"karten","stapel","fach","karten":[{"v":"Frage","r":"Antwort"}]}, {"art":"video","t","x","platt":["yt","tt","ig"]}. Der Nutzer bestätigt jeden Eintrag selbst. Sage nie, du hättest schon etwas eingetragen.`;

/* ---------- Vorschläge eintragen ---------- */
const fid = (n) => (n && (liste('faecher').find((f) => f.name.toLowerCase() === String(n).toLowerCase()) || fachAus(n))?.id) || '';
const TAG = (t) => (/^\d{4}-\d\d-\d\d$/.test(t || '') ? t : ''), ZT = (t) => (/^\d\d:\d\d$/.test(t || '') ? t : '');
export const AKT = {
  pruefung: ['Prüfung', 'graduation-cap', (a) => setze('pruefungen', { t: String(a.t || ''), fach: fid(a.fach), tag: TAG(a.tag || a.faellig) || plus(heute(), 7), art: 'Prüfung', stoff: [], plan: [] })],
  termin: ['Termin', 'calendar', (a) => setze('termine', { art: 'termin', t: String(a.t), tag: TAG(a.tag) || heute(), von: ZT(a.von), bis: ZT(a.bis), ort: String(a.ort || '') })],
  notiz: ['Notiz', 'notebook-pen', (a) => setze('notizen', { t: String(a.t || 'Notiz'), x: String(a.x || ''), fach: fid(a.fach) })],
  karten: ['Karteikarten', 'layers', (a) => { const k = (a.karten || []).filter((q) => q?.v && q?.r), n = String(a.stapel || 'Von der KI'), s = liste('stapel').find((x) => x.t === n) || setze('stapel', { t: n, fach: fid(a.fach), art: 'karten' }); k.forEach((q) => setze('karten', { st: s.id, v: String(q.v), r: String(q.r) })); return k.length; }],
  video: ['Videoidee', 'clapperboard', (a) => setze('videos', { t: String(a.t), skript: String(a.x || ''), platt: Array.isArray(a.platt) ? a.platt.filter((p) => ['yt', 'tt', 'ig'].includes(p)) : ['yt'], status: 'idee' })],
};
export function aktionen(t) {
  const m = t.match(/```aktion\s*([\s\S]*?)(```|$)/); if (!m) return { text: t, l: [] };
  const l = []; for (const z of m[1].split('\n')) { try { const a = JSON.parse(z.trim().replace(/,$/, '')); for (const x of Array.isArray(a) ? a : [a]) if (AKT[x.art]) l.push(x); } catch {} }
  if (!l.length) try { const a = JSON.parse(m[1]); for (const x of Array.isArray(a) ? a : [a]) if (AKT[x.art]) l.push(x); } catch {}
  return { text: t.replace(m[0], '').trim(), l };
}
const AktionsZeile = ({ a }) => { const [ok, s] = useState(false), [n, i, f] = AKT[a.art]; return html`<div class="zeile"><${Icon} n=${i} /><div><b>${a.t || a.stapel}</b><small>${[n, a.fach, a.faellig || a.tag ? relativ(TAG(a.faellig || a.tag) || heute()) : '', a.von, a.karten ? `${a.karten.length} Karten` : ''].filter(Boolean).join(', ')}</small></div><${Knopf} art=${cx('klein', !ok && 'haupt-k')} i=${ok ? 'check' : 'plus'} disabled=${ok} onClick=${() => { f(a); s(true); }}>${ok ? 'Drin' : 'Eintragen'}<//></div>`; };

/* ---------- Artikel lesen, ohne die Seite zu verlassen ---------- */
export function Leser({ titel, s = 'de.wikipedia.org' }) {
  const [a, sa] = useState(null), [kurz, sk] = useState(null), [l, sl] = useState(false);
  useEffect(() => { wikiText(titel, s).then((p) => sa(p?.extract ? p : { fehlt: true })).catch(() => sa({ fehlt: true })); }, [titel]);
  if (!a) return html`<p class="leise">Lädt …</p>`; if (a.fehlt) return html`<p>Dieser Artikel konnte nicht geladen werden.</p>`;
  const md = a.extract.replace(/^\s*(={2,5})\s*(.*?)\s*\1\s*$/gm, '## $2').replace(/\n(?=[^\n])/g, '\n\n').split(/\n## (?:Weblinks|Einzelnachweise|Siehe auch|Literatur|Quellen|References|External links)\b/)[0];
  return html`<div class="leser stapel"><div class="reihe"><${Knopf} art="klein" i="sparkles" disabled=${l} onClick=${async () => { sl(true); try { sk(await ki(`Fasse diesen Artikel für einen Schüler in höchstens 8 Stichpunkten zusammen:\n\n${a.extract.slice(0, 14000)}`, { beiText: (t) => sk({ text: t }) })); } catch (e) { toast(e.msg, { art: 'warn' }); } sl(false); }}>Zusammenfassen<//><${Knopf} art="klein" i="notebook-pen" onClick=${() => { setze('notizen', { t: a.title, x: (kurz?.text ? kurz.text + '\n\n' : '') + `Quelle: Wikipedia, „${a.title}“, ${a.fullurl || ''}` }); toast('Als Notiz gespeichert'); }}>Als Notiz<//><${Knopf} art="klein" i="volume-2" onClick=${() => vorlesen(a.extract.slice(0, 3000), s.startsWith('en') ? 'en-US' : 'de-DE')}>Vorlesen<//></div>
    ${kurz && html`<div class="kikasten"><${Text} t=${kurz.text} /></div>`}<${Text} t=${md} /><p class="leise klein">Text: Wikipedia-Autoren, CC BY-SA 4.0</p></div>`;
}
const Studie = ({ q }) => html`<div class="leser stapel"><h3>${q.t}</h3><p class="leise">${q.au.slice(0, 6).join(', ')}${q.au.length > 6 ? ' u. a.' : ''} (${q.jahr})${q.quelle ? `, ${q.quelle}` : ''}. ${q.typ ? `${q.typ}. ` : ''}Zitiert: ${q.zitiert}</p><p>${q.x}</p><h4>Quellenangabe (APA)</h4><p class="pre">${q.apa}</p><div class="reihe"><${Knopf} i="copy" onClick=${() => kopieren(q.apa)}>Quellenangabe kopieren<//>${/^https:/.test(q.frei || q.url || '') && html`<a class="knopf" href=${q.frei || q.url} target="_blank" rel="noopener"><${Icon} n="external-link" />${q.frei ? 'Volltext' : 'Zur Studie'}</a>`}</div></div>`;
export const zeigQuelle = (q) => dialog(q.art === 'studie' ? 'Studie' : q.t, q.art === 'studie' ? Studie : q.art === 'news' ? ({}) => html`<div class="leser"><${Text} t=${(q.voll || [q.x]).join('\n\n')} /><p class="leise klein">Quelle: tagesschau.de</p></div>` : Leser, { class: 'breitf', p: q.art === 'studie' ? { q } : { titel: q.t, s: q.s } });

/* Recherche: KI wählt Suchbegriffe, die Seite holt Quellen, die KI antwortet nur daraus */
export async function recherche(frage, { schritt = () => {}, beiText, signal, b, eigen = '' } = {}) {
  schritt('Überlegt sich Suchbegriffe');
  let p = { wiki: [frage], studien: b === 'sport' ? [frage] : [], news: false };
  try { p = { ...p, ...(await kiJson(`Frage: ${frage}\n\nWelche Suchbegriffe führen zu guten Quellen? Form: {"wiki":["1 bis 3 kurze deutsche Wikipedia-Suchbegriffe"],"studien":["${b === 'sport' ? '2' : '0 bis 2'} englische Suchphrasen für wissenschaftliche Studien, 2 bis 4 Wörter${b === 'sport' ? '' : ', leer wenn unnötig'}"],"news":true nur bei aktuellen Nachrichten}`, { form: (j) => Array.isArray(j.wiki), signal, max: 900 })).json }; } catch (e) { if (e.code === 'abgebrochen') throw e; }
  schritt('Liest Quellen'); const Q = [];
  const w = await Promise.all((p.wiki || []).slice(0, 3).map((q) => wikiSuche(String(q), 3).catch(() => []))), da = new Set();
  for (const l of w) for (const a of l.slice(0, 2)) if (!da.has(a.t) && Q.length < 5) { da.add(a.t); Q.push({ art: 'wiki', ...a }); }
  await Promise.all(Q.map(async (q, i) => { const v = await wikiText(q.t, q.s, i < 2 ? 6500 : 2600).catch(() => null); q.voll = v?.extract || q.x; }));
  for (const l of await Promise.all((p.studien || []).slice(0, 2).map((q) => (b === 'sport' ? pmc(String(q).replace(/[():"]/g, ' '), 4, true).then((l) => (l.length ? l : Promise.reject())) : Promise.reject()).catch(() => studien(String(q), 3)).catch(() => [])))) for (const s of l) if (Q.length < 9 && !da.has(s.id)) { da.add(s.id); Q.push({ art: 'studie', ...s, voll: s.x.slice(0, 1800) }); }
  if (p.news) { const wo = frage.toLowerCase().split(/\W+/).filter((x) => x.length > 4), n = await nachrichten().catch(() => []); for (const a of n.filter((x) => wo.some((y) => (x.t + x.x).toLowerCase().includes(y))).slice(0, 3)) Q.push({ art: 'news', t: a.t, x: a.x, voll: (a.art || [a.x]).join('\n').slice(0, 2500) }); }
  if (!Q.length) throw { msg: 'Dazu habe ich keine Quellen gefunden.' };
  schritt('Schreibt die Antwort');
  const a = await ki(`Beantworte die Frage nur mit den Quellen. Setze hinter jede Aussage die Nummer der Quelle in eckigen Klammern, zum Beispiel [2]. Wenn die Quellen etwas nicht hergeben, sag das.${eigen ? ' Beziehe die Antwort am Ende in 2 bis 3 Sätzen auf seine eigenen Daten.' : ''}\n\nFrage: ${frage}\n\n${eigen ? `Eigene Daten des Nutzers:\n${eigen}\n\n` : ''}${Q.map((q, i) => `[${i + 1}] ${q.t}${q.jahr ? ` (${q.jahr})` : ''}\n${q.voll}`).join('\n\n')}`, { system: `Du bist ein sorgfältiger Rechercheassistent für einen Schüler. Deutsch, gegliedert, ohne LaTeX. ${REGEL}`, stufe: 'stark', beiText, signal });
  return { ...a, quellen: Q.map(({ voll, ...q }) => (q.art === 'news' ? { ...q, voll } : q)) };
}
export const Quellen = ({ l }) => html`<div class="vorschlaege">${l.map((q, i) => (!q.art ? /^https?:/.test(q.url) && html`<a class="chip" key=${i} href=${q.url} target="_blank" rel="noopener"><b>${i + 1}</b>${String(q.t).slice(0, 44)}<${Icon} n="external-link" g=${13} /></a>` : html`<button type="button" class="chip" key=${i} onClick=${() => zeigQuelle(q)}><b>${i + 1}</b>${q.t.slice(0, 44)}${q.t.length > 44 ? '…' : ''}</button>`))}</div>`;

/* ---------- KI-Hilfe an einer Stelle im Bereich ---------- */
export const KiVon = ({ a, text }) => html`<div class="wer reihe leise klein"><span>${a.anbieter ? `${a.anbieter}, ${a.modell}` : ''}</span>${text && html`<button type="button" onClick=${() => kopieren(text)} aria-label="Antwort kopieren"><${Icon} n="copy" g=${16} /></button><button type="button" onClick=${() => vorlesen(text)} aria-label="Vorlesen"><${Icon} n="volume-2" g=${16} /></button>`}</div>`;
export function KiHilfe({ knopf, frage, o = {}, nach, i = 'sparkles', art = 'klein', pruefe }) {
  const [a, s] = useState(null), [l, sl] = useState(false), c = useRef();
  useEffect(() => () => c.current?.abort(), []);
  const los = async () => { const w = pruefe?.(); if (w) return toast(w, { art: 'warn' }); c.current?.abort(); c.current = new AbortController(); sl(true); s({ text: '' }); try { s(await ki(await frage(), { ...o, frisch: !!a, signal: c.current.signal, beiText: (t) => s({ text: t }) })); } catch (e) { s(null); if (e.code !== 'abgebrochen') toast(e.msg || 'Das hat nicht geklappt.', { art: 'warn' }); } sl(false); };
  const v = a && aktionen(a.text);
  return html`<div class="stapel"><div class="reihe"><${Knopf} i=${i} art=${art} disabled=${l} onClick=${los}>${l ? 'Denkt nach …' : a ? 'Noch einmal' : knopf}<//>${l && html`<${Knopf} art="klein still" i="x" onClick=${() => c.current?.abort()}>Stopp<//>`}</div>${a?.text && html`<div class="kikasten"><${Text} t=${v.text} />${v.l.map((x, k) => html`<${AktionsZeile} key=${k} a=${x} />`)}<${KiVon} a=${a} text=${v.text} />${!l && nach?.(a.text)}</div>`}</div>`;
}

/* ---------- Gespräch ---------- */
const START = {
  heute: ['Was ist heute wichtig?', 'Was steht diese Woche an?', 'Erklär mir die wichtigste Nachricht von heute'],
  schule: ['Was kommt morgen dran?', 'Erklär mir das De-Broglie-Prinzip', 'Mach mir 10 Karteikarten zum Ruhepotenzial'],
  musik: ['Erklär mir die Quintfallsequenz', 'Schlag mir ein Stück vor, das zu meinen passt', 'Wie werde ich bei schweren Stellen schneller?'],
  schach: ['Woran verliere ich meistens?', 'Welche Eröffnung passt zu mir?', 'Erklär mir die Idee der Italienischen Partie'],
  sport: ['Warum schwankt meine HRV?', 'Wie erhole ich mich nach dem Spiel am besten?', 'Was hilft nachweislich beim Einschlafen?'],
  social: ['5 Videoideen für diese Woche', 'Schreib einen starken Einstieg für mein nächstes Video', 'Mach aus einer Idee ein Skript für 30 Sekunden'],
};
/* Vorschläge, die zu den eigenen Daten passen */
function ideen(b) {
  const n = liste('notizen').sort((x, y) => y.u - x.u)[0], st = liste('stuecke').filter((s) => s.status !== 'fertig')[0]; return [...(b === 'schule' && n?.t ? [`Frag mich zu „${n.t.slice(0, 40)}“ ab`] : b === 'musik' && st ? [`Worauf muss ich bei „${st.t.slice(0, 40)}“ achten?`] : []), ...(START[b] || START.heute)].slice(0, 3);
}
/* Die Fragezeile unter dem Kopf jedes Bereichs */
export function Frag({ b }) {
  const [t, s] = useState(''), platz = { heute: 'Frag etwas zu deinem Tag', schule: 'Frag zu Schule oder deinen Unterlagen', musik: 'Frag zu Musik und deinen Stücken', schach: 'Frag zu deinen Partien', sport: 'Frag zu deinen Werten oder nach Studien', social: 'Frag nach Ideen und Texten' }[b] || 'Deine Frage';
  return html`<div class="innen fragz"><form class="frag" onSubmit=${(e) => { e.preventDefault(); if (!t.trim()) return; globalThis.tagwerk.assistent(b, { text: t.trim(), los: true }); s(''); }}><${Icon} n="sparkles" g=${20} /><input aria-label=${platz} placeholder=${platz} enterkeyhint="send" value=${t} onInput=${(e) => s(e.target.value)} />${t.trim() && html`<button class="knopf nur haupt-k" aria-label="Fragen"><${Icon} n="send" g=${18} /></button>`}</form><div class="ideen">${ideen(b).map((x) => html`<button type="button" class="chip" key=${x} onClick=${() => globalThis.tagwerk.assistent(b, { text: x, los: true })}>${x}</button>`)}</div></div>`;
}
/* Wer antwortet gerade? Mit Schlüssel im Worker ist es das echte Claude, sonst die Gratis-KIs */
const WerAntwortet = ({ frage, kal, b, zu }) => {
  const c = claudeDa(), gib = () => `${frage() || 'Hilf mir bei dieser Frage:'}\n\nDas weißt du über meinen Stand:\n${kontext(b, kal)}`;
  return html`<div class="reihe wera">${c ? html`<label class="chip"><${Icon} n="sparkles" g=${15} />Claude<select aria-label="Modell" value=${wert('claudeModell', 'sonnet')} onChange=${(e) => setWert('claudeModell', e.target.value)}>${CLAUDE_MODELLE.map(([k, n]) => html`<option value=${k} selected=${wert('claudeModell', 'sonnet') === k}>${n}</option>`)}</select></label>` : html`<span class="leise klein">Es antwortet eine Gratis-KI.</span><button type="button" class="chip" onClick=${() => { zu?.(); globalThis.tagwerk.gehe('einstellungen', 'verbindungen'); }}>Claude hier einrichten</button><a class="chip" href="https://claude.ai/new" target="_blank" rel="noopener" onClick=${() => kopieren(gib(), 'Frage kopiert. In Claude einfügen')}>In Claude öffnen<${Icon} n="external-link" g=${13} /></a>`}</div>`;
};
export function Assistent({ b: b0 = 'heute', text = '', modus: m0 = 'chat', los: sofort, zu }) {
  const b = START[b0] ? b0 : 'heute', kal = useKalender(), [c, sc] = useState({ id: uid(), m: [] }), [e, se] = useState(text), [l, sl] = useState(''), [modus, sm] = useState(m0), [an, san] = useState([]), [rec, sr] = useState(null), [alte, salt] = useState(false), ctl = useRef(), ende = useRef();
  useEffect(() => { ende.current?.scrollIntoView({ block: 'end' }); }, [c.m.length, l]);
  useEffect(() => { if (sofort && text) los(text); return () => ctl.current?.abort(); }, []);
  const merk = (x) => { sc(x); setze('chat', { id: x.id, b, titel: x.m[0]?.t.slice(0, 60), m: x.m.slice(-30) }); const a = liste('chat').sort((p, q) => q.u - p.u); a.slice(25).forEach((y) => loesche('chat', y.id)); };
  const los = async (t = e.trim()) => {
    if ((!t && !an.length) || l) return; const bild = an.filter((x) => x.url).map((x) => x.url), dt = an.filter((x) => x.text).map((x) => `Datei „${x.n}“:\n${x.text.slice(0, 40000)}`).join('\n\n');
    const n = { ...c, m: [...c.m, { r: 'user', t: t || 'Sieh dir das an.', d: an.map((x) => x.n), dt: dt.slice(0, 12000) }] }; sc(n); se(''); san([]); ctl.current = new AbortController(); const sig = ctl.current.signal, live = (x) => sc({ ...n, m: [...n.m, { r: 'ki', t: x, live: 1 }] });
    try {
      let a;
      const U = ausUnterlagen(t, b === 'schule' ? 3 : 2), eigen = b === 'sport' && wert('kiGesundheit') ? gesundText(kal) : '';
      if (modus === 'recherche' && !claudeDa()) a = await recherche(t, { schritt: sl, beiText: live, signal: sig, b, eigen });
      else { sl('Denkt nach'); const v = n.m.slice(-12).map((x, i, z) => ({ role: x.r === 'user' ? 'user' : 'assistant', content: (x.dt && i > z.length - 5 ? x.dt + '\n\n' : '') + (i === z.length - 1 && dt ? dt + '\n\n' : '') + x.t })); a = await ki(v, { system: REGELN + (modus === 'recherche' ? '\nSuche im Netz nach guten Quellen, bei Gesundheit nach Studien, und stütze dich darauf.' : '') + '\n\nStand:\n' + kontext(b, kal) + (U.length ? '\n\nPassende Unterlagen:\n' + unterlagenText(U) : ''), stufe: 'stark', suche: modus === 'recherche', privat: b === 'sport' && wert('kiGesundheit', false), beiSuche: () => sl('Sucht im Netz'), bilder: bild, beiText: live, signal: sig, frisch: true, kurz: `Antworte einem Schüler auf Deutsch, klar und knapp, Formeln in Unicode. ${t}` }); }
      merk({ ...n, m: [...n.m, { r: 'ki', t: a.text, wer: `${a.anbieter}, ${a.modell}`, q: a.quellen }] });
    } catch (x) { sc(c); se(t); if (x.code !== 'abgebrochen') toast(x.msg || 'Das hat nicht geklappt.', { art: 'warn' }); }
    sl('');
  };
  const dazu = async (fl) => { for (const f of fl) { try { if (f.type.startsWith('image/')) { const url = await bildKlein(f); san((x) => [...x, { n: f.name, url }]); } else if (/pdf$/i.test(f.type + f.name)) { const p = await pdfText(f); san((x) => [...x, { n: f.name, text: p.text }, ...p.bilder.map((url, i) => ({ n: `${f.name} S. ${i + 1}`, url }))]); } else { const t2 = await f.text(); san((x) => [...x, { n: f.name, text: t2 }]); } } catch { toast(`„${f.name}“ konnte nicht gelesen werden.`, { art: 'warn' }); } } };
  const aufnehmen = async () => { try { const st = await navigator.mediaDevices.getUserMedia({ audio: true }), r = new MediaRecorder(st), d = []; r.ondataavailable = (x) => d.push(x.data); r.onstop = async () => { st.getTracks().forEach((x) => x.stop()); sr(null); sl('Versteht dich'); try { const t = await diktat(new Blob(d, { type: r.mimeType })); se((x) => (x ? x + ' ' : '') + t); } catch (x) { toast(x.msg, { art: 'warn', ms: 6000 }); } sl(''); }; r.start(); sr(() => () => r.stop()); setTimeout(() => r.state === 'recording' && r.stop(), 90000); } catch { toast('Das Mikrofon ist nicht freigegeben.', { art: 'warn' }); } };
  const sprich = () => {
    if (rec) return rec(); const vor = e ? e + ' ' : '';
    const st = hoerZu((t) => se(vor + t), (f) => { sr(null); if (['service-not-allowed', 'language-not-supported', 'network'].includes(f)) aufnehmen(); else if (f === 'not-allowed') toast('Das Mikrofon ist nicht freigegeben.', { art: 'warn' }); });
    if (st) sr(() => st); else aufnehmen();
  };
  if (alte) return html`<div class="stapel"><${Knopf} i="arrow-left" art="klein" onClick=${() => salt(false)}>Zurück<//><div class="liste">${liste('chat').sort((p, q) => q.u - p.u).map((x) => html`<div class="zeile" key=${x.id}><button type="button" style="flex:1" onClick=${() => { sc(x); salt(false); }}><b>${x.titel}</b><small>${new Date(x.u).toLocaleDateString('de-DE')}, ${x.m.length} Nachrichten</small></button><${Knopf} art="nur klein still" i="trash-2" aria-label="Löschen" onClick=${() => loesche('chat', x.id)} /></div>`)}</div>${!liste('chat').length && html`<${Leer} i="message-circle">Hier erscheinen deine Gespräche.<//>`}</div>`;
  return html`<${WerAntwortet} b=${b} kal=${kal} zu=${zu} frage=${() => e || c.m.filter((x) => x.r === 'user').at(-1)?.t || ''} /><div class="reihe zw"><${Segment} name="Art" wert=${modus} tun=${sm} optionen=${[['chat', 'Gespräch', 'message-circle'], ['recherche', 'Recherche', 'globe']]} /><div class="reihe"><${Knopf} art="klein still" i="history" aria-label="Frühere Gespräche" onClick=${() => salt(true)}>Früher<//>${c.m.length > 0 && html`<${Knopf} art="klein still" i="plus" onClick=${() => { ctl.current?.abort(); sc({ id: uid(), m: [] }); }}>Neu<//>`}</div></div>
    <div class="gespraech" aria-live="polite">${!c.m.length && html`<p class="leise">${modus === 'recherche' ? 'Ich suche in Studien, Wikipedia und Nachrichten und antworte mit Quellen.' : 'Ich kenne deinen Stundenplan, deine Unterlagen und den Bereich, in dem du gerade bist.'}</p><div class="vorschlaege">${(modus === 'recherche' ? ['Wie wirkt Golden Rice gegen Vitamin-A-Mangel?', 'Was war das Baseler Programm von 1897?', 'Wie schläft man nachweislich besser?'] : ideen(b)).map((t) => html`<button type="button" class="chip" onClick=${() => los(t)}>${t}</button>`)}</div>`}
      ${c.m.map((m, i) => { if (m.r === 'user') return html`<div class="ich" key=${i}><span class="pre">${m.t}</span>${m.d?.length > 0 && html`<div class="klein leise">${m.d.join(', ')}</div>`}</div>`; const v = aktionen(m.t); return html`<div class="sie" key=${i}><${Text} t=${v.text} />${m.q && html`<${Quellen} l=${m.q} />`}${!m.live && v.l.length > 0 && html`<div class="kikasten">${v.l.map((x, k) => html`<${AktionsZeile} key=${k} a=${x} />`)}</div>`}${!m.live && html`<div class="wer"><span>${m.wer}</span><button type="button" onClick=${() => kopieren(v.text)}><${Icon} n="copy" g=${15} />Kopieren</button><button type="button" onClick=${() => vorlesen(v.text)}><${Icon} n="volume-2" g=${15} />Vorlesen</button><button type="button" onClick=${() => { setze('notizen', { t: c.m[i - 1]?.t.slice(0, 80) || 'KI-Antwort', x: v.text }); toast('Als Notiz gespeichert'); }}><${Icon} n="notebook-pen" g=${15} />Notiz</button></div>`}</div>`; })}
      ${l && html`<p class="leise tipptipp">${l} <span>·</span><span>·</span><span>·</span></p>`}<div ref=${ende}></div></div>
    <div><div class="vorschlaege">${an.map((x, i) => html`<button type="button" class="chip" onClick=${() => san(an.filter((_, k) => k !== i))}>${x.n}<${Icon} n="x" g=${14} /></button>`)}</div>
    <form class="eingabe" onSubmit=${(x) => { x.preventDefault(); los(); }}><${Knopf} i="paperclip" aria-label="Foto, PDF oder Text anhängen" onClick=${async () => dazu(await waehlen('image/*,application/pdf,.txt,.md,.csv', true))} /><textarea aria-label="Nachricht" placeholder=${modus === 'recherche' ? 'Dein Thema' : 'Deine Frage'} value=${e} onInput=${(x) => { se(x.target.value); x.target.style.height = '48px'; x.target.style.height = Math.min(180, x.target.scrollHeight) + 'px'; }} onKeyDown=${(x) => { if (x.key === 'Enter' && !x.shiftKey && matchMedia('(pointer:fine)').matches) { x.preventDefault(); los(); } }}></textarea><${Knopf} i=${rec ? 'square' : 'mic'} art=${rec ? 'rot' : ''} aria-label=${rec ? 'Aufnahme beenden' : 'Sprechen'} onClick=${sprich} />${l ? html`<${Knopf} i="square" art="rot" aria-label="Stopp" onClick=${() => ctl.current?.abort()} />` : html`<button class="knopf nur haupt-k" aria-label="Senden"><${Icon} n="send" g=${20} /></button>`}</form></div>`;
}
export { hole, TAGE, wtag };
