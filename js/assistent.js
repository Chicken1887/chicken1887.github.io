/* Jarvis, der gemeinsame Assistent: Fragezeile in jedem Bereich, Gespräch, Recherche mit Quellen. Er sieht in allen Bereichen nach und trägt ein, ändert und löscht selbst, alles mit „Rückgängig“ (js/kern/tun.js) */
import { html, Icon, Knopf, Text, Segment, toast, dialog, kopieren, waehlen, bildKlein, pdfText, useState, useRef, useEffect, cx, Leer } from './kern/ui.js';
import { ki, kiJson, diktat, hoerZu, vorlesen, claudeDa, groqDa, CLAUDE_MODELLE, KI_WAHL, STIL } from './kern/ki.js';
import { liste, setze, hole, wert, setWert, loesche, uid } from './kern/store.js';
import { heute, plus, fmt, lang, relativ, TAGE, wtag, uhr } from './kern/zeit.js';
import { useKalender, fach, summeProTag, dieseWoche } from './kern/plan.js';
import { wikiSuche, wikiText, studien, pmc, nachrichten } from './kern/quellen.js';
import { gesundText, REGEL } from './kern/gesund.js';
import { konto } from './kern/konto.js';
import { entferne } from './kern/weg.js';
import { deute, antwort } from './kern/direkt.js';
import { Treffer, treffer, nimm } from './suche.js';
import { useWetter } from './kern/standort.js';

/* ---------- Was die KI über den Bereich wissen darf ---------- */
export function kontext(b, kal) {
  const z = [], T = (e) => `${e.von ? e.von + (e.bis ? '–' + e.bis : '') + ' ' : ''}${e.t}${e.raum ? ' (Raum ' + e.raum + ')' : ''}${e.status === 'entfall' ? ' ENTFÄLLT' : ''}`;
  z.push(`Heute ist ${lang(heute())} ${heute().slice(0, 4)}, ${uhr(new Date())} Uhr.`);
  if (kal && b !== 'musik') { const d = b === 'heute' ? 7 : 3; for (let i = 0; i < d; i++) { const t = plus(heute(), i), l = kal.tag(t).filter((e) => e.art !== 'aufgabe'); if (l.length) z.push(`${fmt(t)} (${t}): ${l.map(T).join('; ')}`); } }
  const auf = liste('aufgaben').filter((a) => !a.fertig).sort((a, c) => (a.faellig || '9') < (c.faellig || '9') ? -1 : 1).slice(0, 25);
  if (auf.length && b === 'heute') z.push('Offene Aufgaben: ' + auf.map((a) => `${a.art === 'ha' ? `HA ${fach(a.fach)?.name || ''}: ` : ''}${a.t}${a.faellig ? ` (fällig ${a.faellig})` : ''}`).join('; '));
  const pr = liste('pruefungen').filter((p) => p.tag >= heute()).sort((a, c) => (a.tag < c.tag ? -1 : 1)).slice(0, 10);
  if (pr.length && ['heute', 'schule'].includes(b)) z.push('Prüfungen: ' + pr.map((p) => `${p.tag} ${p.art || ''} ${fach(p.fach)?.name || ''} ${p.t || ''}${p.stoff?.length ? ' Stoff: ' + p.stoff.map((s) => s.t + (s.ok ? ' (kann ich)' : '')).join(', ') : ''}`).join('; '));
  if (b === 'schule') z.push('Fächer: ' + liste('faecher').map((f) => f.name).join(', '), 'Erstellte Tests (neueste zuerst): ' + (liste('tests').sort((a, c) => (c.neu || c.u) - (a.neu || a.u)).slice(0, 15).map((n) => `${n.t}${fach(n.fach) ? ` (${fach(n.fach).name})` : ''}`).join('; ') || 'keine'));
  if (b === 'musik') { const st = liste('stuecke').filter((s) => s.status !== 'fertig'); z.push(`Instrument: ${wert('instrument', 'Klavier')}, ${wert('niveau', 'mittleres Niveau')}.`); if (st.length) z.push('Stücke: ' + st.map((s) => `${s.t}${s.wer ? ' von ' + s.wer : ''}, ${s.tempo || '?'} von ${s.zielTempo || '?'} bpm${s.stellen?.length ? ', offene Stellen: ' + s.stellen.filter((x) => !x.ok).map((x) => x.t).join(', ') : ''}${s.ziel ? ', Ziel bis ' + s.ziel : ''}`).join('; ')); z.push(`Geübt diese Woche: ${dieseWoche(summeProTag('uebung'))} Minuten.`); }
  if (b === 'schach') { const L = liste('partien').sort((a, c) => c.t - a.t).slice(0, 8); if (L.length) z.push('Letzte Schachpartien (mit Stockfish analysiert): ' + L.map((p) => `${p.er || 'eigene Eröffnung'}, ${p.ich === 'w' ? 'Weiß' : 'Schwarz'}, ${{ S: 'gewonnen', U: 'remis', N: 'verloren' }[p.erg]}, Genauigkeit ${p.acc[p.ich === 'w' ? 0 : 1]}`).join('; ')); }
  if (b === 'sport') {
    z.push(wert('kiGesundheit', false) ? gesundText(kal) : 'Gesundheits- und Trainingsdaten sind für die KI nicht freigegeben. Freigeben kann der Nutzer sie unter Sport, Verlauf.');
    z.push('Hauptsportart: ' + wert('sportart', 'Fußball')); if (kal?.spiel.d) z.push('Nächste Spiele: ' + kal.spiel.d.spiele.filter((s) => s.tag >= heute()).slice(0, 4).map((s) => `${s.tag} ${s.zeit} ${s.heim} gegen ${s.gast} (${s.art})`).join('; '));
  }
  if (b === 'social') { const v = liste('videos').filter((x) => x.status !== 'online').slice(0, 20); z.push('Geplante Videos: ' + (v.map((x) => `${x.t} [${x.status}]${x.tag ? ' am ' + x.tag : ''}`).join('; ') || 'keine'), 'Kanalthema: ' + (wert('socialThema', '') || 'nicht angegeben')); }
  return z.join('\n');
}
/* Frühere Unterlagen, die zur Frage passen. Neue kommen nicht mehr dazu. Sucht auf dem Gerät nach seltenen Wörtern der Frage */
const FUELL = new Set('aber alle auch auf aus bei bitte dass dann das dem den der des die dies dir doch ein eine einem einen einer erklär erkläre es für hab habe hat ich ihm ihr in ist kann kannst mach mal mein meine meinem meinen meiner mich mir mit nach nicht noch nur oder sich sie sind so soll über um und uns von war was welche wenn wer wie wird wo zu zum zur fass zusammen erstell'.split(' '));
export function ausUnterlagen(frage, n = 3) {
  const w = [...new Set(String(frage).toLowerCase().split(/[^a-zäöüß0-9]+/).filter((x) => x.length > 2 && !FUELL.has(x)))]; if (!w.length) return []; const N = liste('notizen').map((x) => ({ x, t: `${x.t} ${x.t} ${x.t} ${fach(x.fach)?.name || ''} ${x.tags || ''} ${x.kurz || ''} ${x.x || ''} ${(x.dateien || []).map((d) => d.text || '').join(' ')}`.toLowerCase() }));
  const df = Object.fromEntries(w.map((k) => [k, N.filter((q) => q.t.includes(k)).length]));
  return N.map((q) => [q.x, w.reduce((a, k) => a + (df[k] ? Math.min(4, q.t.split(k).length - 1) * Math.log(1 + N.length / df[k]) : 0) * (q.x.t.toLowerCase().includes(k) ? 2 : 1), 0)]).filter((q) => q[1] > 1.2).sort((a, b) => b[1] - a[1]).slice(0, n).map((q) => q[0]);
}
const unterlagenText = (l) => l.map((n) => `Unterlage „${n.t}“${fach(n.fach) ? ` (${fach(n.fach).name})` : ''}:\n${[n.kurz, n.x, ...(n.dateien || []).map((d) => d.text || '')].filter(Boolean).join('\n').slice(0, 9000)}`).join('\n\n');
const REGELN = `Du bist Jarvis, der persönliche Assistent eines Schülers in der Oberstufe, und lebst in Tagwerk, seiner Alltagsseite. Antworte auf Deutsch, per Du, kompetent und knapp: zuerst die Antwort, dann höchstens das, was sie ändert. Denk mit: Passt etwas im Stand nicht zusammen oder wird etwas knapp, sag es in einem Satz. Verbinde Bereiche, wenn das hilft, zum Beispiel Schlaf vor einer Prüfung oder den Bus zur ersten Stunde. Schreibe Formeln als normalen Text mit Unicode (x², √, ∫), kein LaTeX. Bei Schulstoff erklärst du den Weg, nicht nur das Ergebnis. Keine Lern- oder Trainingspläne von dir aus. Stützt du dich auf eine seiner Unterlagen, nenne ihren Titel. Mails verschicken kannst du nicht, nur Entwürfe schreiben. Der Bereich „Ich“ ist verschlüsselt, du siehst ihn nicht. ${REGEL}`;

/* ---------- Was Jarvis tun kann, kommt erst beim ersten Gebrauch. Bis dahin fehlen nur die Blöcke der Antwort ---------- */
let T = null; const tunDa = () => (T ? Promise.resolve(T) : import('./kern/tun.js').then((m) => (T = m))), ohneBlock = (t) => t.replace(/```(aktion|nachsehen)[\s\S]*?(```|$)/g, '').replace(/`{1,3}[a-z]{0,9}$/, '').trim();
export const aktionen = (t) => (T ? T.zerlege(t) : { text: ohneBlock(t), l: [] });
const gehe = (z) => globalThis.tagwerk.gehe(...z);
/* Ein Vorschlag, der auf einen Tipp wartet */
const SAMM = ['termine', 'pruefungen', 'aufgaben', 'noten', 'training', 'wettkampf', 'stuecke', 'videos', 'merk', 'uebung', 'stapel'], EINSTN = { figuren: 'Kleine Überraschungen', erinnern: 'Erinnerungen in der Seite', pruefungserinnerung: 'Erinnerung an Prüfungen', morgenSchultag: 'Morgenbericht an Schultagen', morgenFrei: 'Morgenbericht an freien Tagen', tageszeit: 'Anpassung an die Tageszeit', mailtermine: 'Termine aus Mails', videothema: 'Thema deiner Videos' }, WERT = { true: 'an', false: 'aus', light: 'hell', dark: 'dunkel', auto: 'automatisch' };
/* Sagt, was der Tipp bewirkt: [Frage, Einzelheiten, Knopf] */
function vorschlag(a) {
  const n = T.AKT[a.art][0], hoch = (t) => String(t || '').replace(/^./, (x) => x.toUpperCase()), F = (k, v) => (T.TAG(v) ? fmt(v) : k === 'fach' ? fach(v)?.name || v : v === true ? 'ja' : v === false ? 'nein' : v === '' ? 'leer' : Array.isArray(v) ? v.map((y) => F(k, y)).join(', ') : String(v)), k = a.id && [a.was, ...SAMM].find((q) => SAMM.includes(q) && hole(q, a.id)), x = k && hole(k, a.id), wann = x && [x.tag || x.faellig ? fmt(x.tag || x.faellig) : '', x.von && `${x.von} Uhr`, x.wdh && 'mit allen Wiederholungen'];
  if (['loesche', 'aendere', 'vergiss', 'absage', 'verlege'].includes(a.art) && !x) return ['Diesen Eintrag gibt es nicht mehr', '', ''];
  if (a.art === 'loesche') return [`${T.titelVon(k, x)} löschen?`, wann, 'Löschen']; if (a.art === 'vergiss') return [`„${x.t}“ vergessen?`, '', 'Vergessen'];
  if (a.art === 'absage') return [`${x.t} absagen?`, [F('tag', a.tag), 'nur dieses Mal'], 'Absagen'];
  if (a.art === 'aendere' || a.art === 'verlege') return [`${T.titelVon(k, x)} ${a.art === 'verlege' ? 'verschieben' : 'ändern'}?`, [...(a.art === 'verlege' ? [F('tag', a.tag), 'nur dieses Mal'] : wann.slice(0, 2)), ...Object.entries(a.neu || {}).map(([f, v]) => `${{ tag: 'neuer Tag', faellig: 'neue Frist', von: 'neuer Beginn', bis: 'neues Ende', zeit: 'neue Zeit', t: 'neuer Name', ort: 'neuer Ort', ohne: 'fällt aus am', wert: 'neuer Wert' }[f] || hoch(f)}: ${F(f, v)}`)], a.art === 'verlege' ? 'Verschieben' : 'Ändern'];
  if (a.art === 'einstellung') return [`${EINSTN[a.k] || hoch(a.k)} umstellen?`, `Neu: ${WERT[String(a.v)] || a.v}`, 'Umstellen']; if (a.art === 'merke') return ['Soll ich mir das merken?', `„${a.t}“`, 'Merken'];
  if (['karte', 'reihenfolge', 'leiste', 'name'].includes(a.art)) return [a.art === 'name' ? 'Bereich umbenennen?' : a.art === 'leiste' ? 'Leiste umstellen?' : 'Überblick umstellen?', a.art === 'karte' ? `${hoch(a.karte)} ${['false', 'aus', 'nein'].includes(String(a.an)) ? 'ausblenden' : 'einblenden'}` : a.t || (a.l || []).map(hoch).join(', '), a.art === 'name' ? 'Umbenennen' : 'Umstellen'];
  return [a.t || a.stapel || a.gegner || a.fach || n, [n, a.fach, T.TAG(a.faellig || a.tag) ? relativ(T.TAG(a.faellig || a.tag)) : '', a.von, a.karten ? `${a.karten.length} Karten` : ''], a.art === 'oeffne' ? 'Öffnen' : 'Eintragen'];
}
const AktionsZeile = ({ a, tun }) => { const [r, s] = useState(null); if (r && !r.f) return html`<${Getan} r=${r} tun=${() => { T.zurueck(r); s(null); }} />`; const [t, x, k] = vorschlag(a); return html`<div class="zeile"><${Icon} n=${T.AKT[a.art][1]} /><div><b>${t}</b><small>${r?.x || [x].flat().filter(Boolean).join(', ')}</small></div>${k && html`<${Knopf} art=${`klein ${a.art === 'loesche' || a.art === 'vergiss' ? 'rot' : 'haupt-k'}`} onClick=${() => (tun || s)(T.tu(a))}>${k}<//>`}</div>`; };
/* Was er getan hat, mit Rückgängig. Antippen öffnet die Stelle */
const Getan = ({ r, tun, zu }) => html`<div class=${cx('zeile getan', r.f && 'aus')}><${Icon} n=${r.z ? 'undo-2' : r.i} />${r.ziel && !r.f && !r.z ? html`<button type="button" onClick=${() => { zu?.(); gehe(r.ziel); }}><b>${r.t}</b><small>${[r.n, r.x].filter(Boolean).join(', ')}</small></button>` : html`<div><b>${r.z ? html`<s>${r.t}</s>` : r.t}</b><small>${r.z ? 'Rückgängig gemacht' : [!r.f && r.n, r.x].filter(Boolean).join(', ')}</small></div>`}${r.auf ? html`<${Icon} n="chevron-right" g=${18} />` : !r.z && !r.f && r.alt?.length > 0 && html`<${Knopf} art="klein still" onClick=${() => { try { tun(); } catch (e) { toast(e?.msg || 'Das ging nicht.', { art: 'warn', ms: 6000 }); } }}>Rückgängig<//>`}</div>`;

/* ---------- Artikel lesen, ohne die Seite zu verlassen ---------- */
export function Leser({ titel, s = 'de.wikipedia.org' }) {
  const [a, sa] = useState(null), [kurz, sk] = useState(null), [l, sl] = useState(false);
  useEffect(() => { wikiText(titel, s).then((p) => sa(p?.extract ? p : { fehlt: true })).catch(() => sa({ fehlt: true })); }, [titel]);
  if (!a) return html`<p class="leise">Lädt …</p>`; if (a.fehlt) return html`<p>Dieser Artikel konnte nicht geladen werden.</p>`;
  const md = a.extract.replace(/^\s*(={2,5})\s*(.*?)\s*\1\s*$/gm, '## $2').replace(/\n(?=[^\n])/g, '\n\n').split(/\n## (?:Weblinks|Einzelnachweise|Siehe auch|Literatur|Quellen|References|External links)\b/)[0];
  return html`<div class="leser stapel"><div class="reihe"><${Knopf} art="klein" i="sparkles" disabled=${l} onClick=${async () => { sl(true); try { sk(await ki(`Fasse diesen Artikel für einen Schüler in höchstens 8 kurzen Stichpunkten zusammen, das Wichtigste zuerst. Nur was im Artikel steht:\n\n${a.extract.slice(0, 14000)}`, { beiText: (t) => sk({ text: t }) })); } catch (e) { toast(e.msg, { art: 'warn' }); } sl(false); }}>Zusammenfassen<//><${Knopf} art="klein" i="volume-2" onClick=${() => vorlesen(a.extract.slice(0, 3000), s.startsWith('en') ? 'en-US' : 'de-DE')}>Vorlesen<//></div>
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
  const frag = (eigen) => ki(`Beantworte die Frage nur mit den Quellen. Setze hinter jede Aussage die Nummer der Quelle in eckigen Klammern, zum Beispiel [2]. Wenn die Quellen etwas nicht hergeben, sag das.${eigen ? ' Beziehe die Antwort am Ende in 2 bis 3 Sätzen auf seine eigenen Daten.' : ''}\n\nFrage: ${frage}\n\n${eigen ? `Eigene Daten des Nutzers:\n${eigen}\n\n` : ''}${Q.map((q, i) => `[${i + 1}] ${q.t}${q.jahr ? ` (${q.jahr})` : ''}\n${q.voll}`).join('\n\n')}`, { system: `Du bist ein sorgfältiger Rechercheassistent für einen Schüler. Deutsch, ohne LaTeX. ${STIL} ${REGEL}`, stufe: 'stark', beiText, signal, privat: !!eigen });
  /* Eigene Werte gehen nur an private Anbieter. Antwortet keiner, geht die Frage ohne sie hinaus */
  let a; try { a = await frag(eigen); } catch (e) { if (!eigen || ['abgebrochen', 'offline'].includes(e.code)) throw e; a = await frag(''); }
  return { ...a, quellen: Q.map(({ voll, ...q }) => (q.art === 'news' ? { ...q, voll } : q)) };
}
export const Quellen = ({ l }) => html`<div class="vorschlaege">${l.map((q, i) => (!q.art ? /^https?:/.test(q.url) && html`<a class="chip" key=${i} href=${q.url} target="_blank" rel="noopener"><b>${i + 1}</b>${String(q.t).slice(0, 44)}<${Icon} n="external-link" g=${13} /></a>` : html`<button type="button" class="chip" key=${i} onClick=${() => zeigQuelle(q)}><b>${i + 1}</b>${q.t.slice(0, 44)}${q.t.length > 44 ? '…' : ''}</button>`))}</div>`;

/* ---------- KI-Hilfe an einer Stelle im Bereich. Sachfragen bekommen die Grundlagen des Bereichs, freies Schreiben (warm) nicht ---------- */
const hier = () => location.hash.split('/')[1] || 'heute';
export const KiVon = ({ a, text }) => html`${a.quellen?.length > 0 && html`<${Quellen} l=${a.quellen} />`}<div class="wer reihe leise klein"><span>${a.anbieter ? `${a.anbieter}, ${a.modell}` : ''}</span>${text && html`<button type="button" onClick=${() => kopieren(text)} aria-label="Antwort kopieren"><${Icon} n="copy" g=${16} /></button><button type="button" onClick=${() => vorlesen(text)} aria-label="Vorlesen"><${Icon} n="volume-2" g=${16} /></button>`}</div>`;
export function KiHilfe({ knopf, frage, o = {}, nach, i = 'sparkles', art = 'klein', pruefe }) {
  const [a, s] = useState(null), [l, sl] = useState(false), c = useRef();
  useEffect(() => () => c.current?.abort(), []);
  const los = async () => { const w = pruefe?.(); if (w) return toast(w, { art: 'warn' }); c.current?.abort(); c.current = new AbortController(); sl(true); s({ text: '' }); try { const [A] = await Promise.all([ki(await frage(), { ...(o.warm > 0.5 ? {} : { bereich: hier() }), ...o, frisch: !!a, signal: c.current.signal, beiText: (t) => s({ text: t }) }), tunDa().catch(() => null)]); s(A); } catch (e) { s(null); if (e.code !== 'abgebrochen') toast(e.msg || 'Das hat nicht geklappt.', { art: 'warn' }); } sl(false); };
  const v = a && aktionen(a.text);
  return html`<div class="stapel"><div class="reihe"><${Knopf} i=${i} art=${art} disabled=${l} onClick=${los}>${l ? 'Denkt nach …' : a ? 'Noch einmal' : knopf}<//>${l && html`<${Knopf} art="klein still" i="x" onClick=${() => c.current?.abort()}>Stopp<//>`}</div>${a?.text && html`<div class="kikasten"><${Text} t=${v.text} />${v.l.map((x, k) => html`<${AktionsZeile} key=${k} a=${x} />`)}<${KiVon} a=${a} text=${v.text} />${!l && nach?.(a.text)}</div>`}</div>`;
}

/* ---------- Gespräch ---------- */
const START = {
  heute: ['Was muss ich heute wissen?', 'Was steht diese Woche an?', 'Was kannst du alles?'],
  schule: ['Was kommt morgen dran?', 'Wie stehe ich in meinen Fächern?', 'Mach mir 10 Karteikarten zum Ruhepotenzial'],
  musik: ['Erklär mir die Quintfallsequenz', 'Schlag mir ein Stück vor, das zu meinen passt', 'Wie werde ich bei schweren Stellen schneller?'],
  schach: ['Woran verliere ich meistens?', 'Welche Eröffnung passt zu mir?', 'Erklär mir die Idee der Italienischen Partie'],
  sport: ['Warum schwankt meine HRV?', 'Wie erhole ich mich nach dem Spiel am besten?', 'Was hilft nachweislich beim Einschlafen?'],
  social: ['5 Videoideen für diese Woche', 'Schreib einen starken Einstieg für mein nächstes Video', 'Mach aus einer Idee ein Skript für 30 Sekunden'],
};
/* Vorschläge, die zu den eigenen Daten passen, im Überblick auch zur Tageszeit */
function ideen(b) {
  const n = liste('tests').sort((x, y) => (y.neu || y.u) - (x.neu || x.u))[0], st = liste('stuecke').filter((s) => s.status !== 'fertig')[0], p = liste('pruefungen').filter((x) => x.tag > heute() && x.tag <= plus(heute(), 7)).sort((x, y) => (x.tag < y.tag ? -1 : 1))[0], h = new Date().getHours();
  const e = b === 'schule' && n?.t ? [`Frag mich zum Thema „${n.t.slice(0, 40)}“ ab`] : b === 'musik' && st ? [`Worauf muss ich bei „${st.t.slice(0, 40)}“ achten?`] : b === 'heute' ? [...(h >= 18 || h < 4 ? ['Was muss ich für morgen wissen?'] : []), ...(p ? [`Frag mich für ${fach(p.fach)?.name || p.t || 'die Prüfung'} ab`] : [])] : [];
  return [...e, ...(START[b] || START.heute).slice(b === 'heute' && e.length && (h >= 18 || h < 4) ? 1 : 0)].slice(0, 3);
}
const MUELL = 'image/*,application/pdf,.txt,.md,.csv,.ics';
/* Die Zeile unter dem Kopf jedes Bereichs: ein Feld zum Eintragen, Suchen, Öffnen und Fragen. Nimmt auch Fotos und Dateien an */
const PLATZ = 'Eintragen, suchen oder fragen';
const fotoDazu = async (b) => { const f = await waehlen(MUELL, true); if (f.length) globalThis.tagwerk.assistent(b, { dateien: f, los: true }); };
export function Frag({ b }) {
  const [t, s] = useState(''), q = t.trim(), weg = () => s('');
  return html`<div class="innen fragz" onKeyDown=${(e) => { if (e.key === 'Escape') weg(); if (e.key === 'ArrowDown' && e.target.matches('input')) { e.preventDefault(); e.currentTarget.querySelector('.treffer button')?.focus(); } }}><form class="frag" role="search" onSubmit=${(e) => { e.preventDefault(); const x = treffer(q, b)[0]; if (!x) return; e.target.querySelector('input').blur(); nimm(x); weg(); }}><${Icon} n="sparkles" g=${20} /><input aria-label=${PLATZ} placeholder=${PLATZ} enterkeyhint="go" autocomplete="off" value=${t} onInput=${(e) => s(e.target.value)} />${q ? html`<button type="button" class="knopf nur still" aria-label="Leeren" onClick=${weg}><${Icon} n="x" g=${18} /></button><button class="knopf nur haupt-k" aria-label="Los"><${Icon} n="send" g=${18} /></button>` : html`<button type="button" class="knopf nur still" aria-label="Foto oder Datei eintragen lassen" title="Foto oder Datei eintragen lassen" onClick=${() => fotoDazu(b)}><${Icon} n="camera" g=${20} /></button>`}</form>${q ? html`<${Treffer} t=${t} b=${b} zu=${weg} frag=${(x) => { weg(); globalThis.tagwerk.assistent(b, { text: x, los: true }); }} />` : html`<div class="ideen">${ideen(b).slice(0, 2).map((x) => html`<button type="button" class="chip" key=${x} onClick=${() => globalThis.tagwerk.assistent(b, { text: x, los: true })}>${x}</button>`)}</div>`}</div>`;
}
/* Eintragen mit Formular, für alle, die lieber ausfüllen als schreiben */
const FORMULARE = [['Termin', 'calendar', () => import('./bereiche/termin.js').then((m) => dialog('Neuer Termin', m.TerminDialog, { p: {} }))], ['Prüfung', 'graduation-cap', () => import('./bereiche/schule.js').then((m) => m.pruefDialog())], ['Note', 'trending-up', () => import('./bereiche/notenbuch.js').then((m) => m.noteDialog())], ['Training', 'dumbbell', () => import('./bereiche/sport.js').then((m) => m.trainDialog())], ['Foto', 'camera', null]];
/* Wer antwortet gerade? Mit Schlüssel im Worker ist es das echte Claude, sonst die Gratis-KIs */
const WerAntwortet = ({ frage, kal, b, zu }) => {
  const c = claudeDa(), gib = () => `${frage() || 'Hilf mir bei dieser Frage:'}\n\nDas weißt du über meinen Stand:\n${kontext(b, kal)}`;
  return html`<div class="reihe wera">${c ? html`<label class="chip"><${Icon} n="sparkles" g=${15} />Claude<select aria-label="Modell" value=${wert('claudeModell', 'sonnet')} onChange=${(e) => setWert('claudeModell', e.target.value)}>${CLAUDE_MODELLE.map(([k, n]) => html`<option value=${k} selected=${wert('claudeModell', 'sonnet') === k}>${n}</option>`)}</select></label>` : html`<label class="chip"><${Icon} n="sparkles" g=${15} />KI<select aria-label="Welche KI zuerst?" value=${wert('kiVorzug', 'auto')} onChange=${(e) => { setWert('kiVorzug', e.target.value); if (e.target.value === 'groq' && !groqDa()) toast('Groq ist noch nicht eingerichtet. Die Schritte stehen in den Einstellungen unter Verbindungen.', { ms: 7000 }); }}>${KI_WAHL.map(([k, n]) => html`<option value=${k} selected=${wert('kiVorzug', 'auto') === k}>${n.split(':')[0]}</option>`)}</select></label><a class="chip" href="https://claude.ai/new" target="_blank" rel="noopener" onClick=${() => kopieren(gib(), 'Frage kopiert. In Claude einfügen')}>In Claude öffnen<${Icon} n="external-link" g=${13} /></a>`}</div>`;
};
/* Fotos, PDFs und Texte lesen: [{ n: Name, url: Bild, text }] */
async function liesAlle(fl) {
  const o = []; for (const f of fl) try { if (f.type.startsWith('image/')) o.push({ n: f.name || 'Bild', url: await bildKlein(f) }); else if (/pdf$/i.test(f.type + f.name)) { const p = await pdfText(f); o.push({ n: f.name, text: p.text }, ...p.bilder.map((url, i) => ({ n: `${f.name} S. ${i + 1}`, url }))); } else o.push({ n: f.name, text: await f.text() }); } catch { toast(`„${f.name}“ konnte nicht gelesen werden.`, { art: 'warn' }); } return o;
}
const WIRF = 'Trag aus dem Anhang ein, was für mich wichtig ist: Termine, Prüfungen, Noten, Fristen als Termin oder was ich mir merken soll. Sag kurz dazu, was du nicht sicher lesen konntest.';
/* Alte Fassungen für „Rückgängig“ bleiben nur bei den letzten Nachrichten, sonst wird der Eintrag zu groß */
const schlank = (m) => m.slice(-30).map((x, i, l) => (x.tat && (i < l.length - 10 || JSON.stringify(x.tat).length > 60000) ? { ...x, tat: x.tat.map(({ alt, ...r }) => r) } : x));
/* Mitten im Gespräch ist „am Freitag nach der Schule“ eine Antwort, kein Termin. Nur ein vollständiger neuer Auftrag läuft dann ohne KI, und nur, wenn Jarvis zuletzt nichts gefragt hat */
const ANTWORTET = /^(nein|nee|ja|doch|ok(ay)?|lieber|dann|und|oder|aber|also|nach|vor|am|um|ab|bis|erst|auch|nicht|besser|eher|mir|es|das|der|die|den|bei|wenn|genau|gern|passt|geht|ich|wir)\b/i;
const eindeutig = (x, t, m) => { const l = m.filter((y) => y.r !== 'user' && !y.fehl).at(-1); return !m.length || (!l?.tat?.some((y) => y.wartet) && !/\?/.test((l?.t || '').slice(-220)) && !ANTWORTET.test(t) && (x.art === 'seite' ? /^(öffne|zeig|geh|bring)/i.test(t) : x.a.art !== 'termin' || !!(x.a.von && x.a.tag && /\d/.test(t) && !ANTWORTET.test(x.a.t)))); };
/* „Wann ist mein Zahnarzttermin?“ steht im Kalender, dafür braucht es keine KI */
function naechster(t, kal) {
  if (!/^(wann|um wie ?viel|an welchem tag|wo)\b/i.test(t)) return ''; const w = t.toLowerCase().split(/[^a-zäöüß]+/).filter((x) => x.length > 3 && !/^(wann|welche[mnrs]?|mein\w*|nächste\w*|habe?|viel|findet|statt|beginnt|noch|wieder|termin|heute|morgen)$/.test(x)); if (!w.length) return '';
  for (let i = 0; i < 90; i++) { const d = plus(heute(), i), e = kal.tag(d, { stunden: false }).find((x) => { const n = String(x.t).toLowerCase(), s = n.split(/[^a-zäöüß]+/).filter((y) => y.length > 3); return w.some((y) => n.includes(y) || s.some((q) => y.startsWith(q))); }); if (e) return `${e.t}: ${i < 2 ? `${relativ(d)}, ` : ''}${lang(d)}${e.von ? ` um ${e.von} Uhr` : ''}${e.ort ? `, ${e.ort}` : ''}.`; } return '';
}
const EIGENES = /\b(mein\w*|hab(e)? ich|muss ich|bin ich|war ich|steht .*\ban|in letzter zeit|meine[nr]?)\b/i;
/* Der wirkliche Grund in einfachen Worten, mit dem, was jetzt hilft */
const grund = (x) => (navigator.onLine === false || x.grund === 'offline' ? 'Du bist gerade offline. Sobald du wieder Internet hast, kann ich antworten.' : x.code === 'login' && !konto() ? 'Dafür musst du angemeldet sein. Das geht in den Einstellungen unter Konto und Daten.' : x.code === 'eigen' ? 'Dafür brauche ich deine Daten, und die KI, die sie sehen darf, ist gerade nicht erreichbar. An einen Ersatz gebe ich sie nicht weiter.' : x.grund === 'voll' || ['voll', 'limit'].includes(x.code) ? x.msg : x.grund === 'netz' || x.code === 'offline' ? 'Ich bekomme gerade keine Verbindung zur KI. Dein Internet geht vielleicht nicht, oder der Dienst ist kurz weg.' : x.grund === 'last' ? 'Die KI ist gerade überlastet. Meist geht es nach einer Minute wieder.' : x.msg || 'Das hat nicht geklappt.');
const ohneFehl = (m) => m.filter((x, i) => !x.fehl && !(x.r === 'user' && m[i + 1]?.fehl));
const Fehlt = ({ m, b, zu, nochmal }) => { const l = m.fehl.t ? treffer(m.fehl.t, b).filter((x) => x.art !== 'frag').slice(0, 2) : []; return html`<div class="sie" role="alert"><p>${m.t}</p><div class="reihe"><${Knopf} art="klein haupt-k" i="refresh-cw" onClick=${nochmal}>Nochmal versuchen<//>${l.map((x) => html`<${Knopf} art="klein" onClick=${() => nimm(x, { zu })}>${x.n || 'Ansehen'}: ${x.t}<//>`)}</div>${l.length > 0 && html`<small class="leise">Die anderen Knöpfe gehen ohne KI.</small>`}</div>`; };
export function Assistent({ b: b0 = 'heute', text = '', modus: m0 = 'chat', los: sofort, dateien, zu }) {
  const b = START[b0] ? b0 : 'heute', kal = useKalender(), w = useWetter(), [c, sc] = useState({ id: uid(), m: [] }), [e, se] = useState(text), [l, sl] = useState(''), [modus, sm] = useState(m0), [an, san] = useState([]), [rec, sr] = useState(null), [alte, salt] = useState(false), [, neu] = useState(0), ctl = useRef(), ende = useRef(), stand = useRef({}); stand.current = { kal, w, c };
  useEffect(() => { ende.current?.scrollIntoView({ block: 'end' }); }, [c.m.length, l]);
  useEffect(() => { tunDa().then(() => neu(1)).catch(() => {}); if (dateien?.length) { sl('Liest den Anhang'); liesAlle(dateien).then((d) => { sl(''); if (!d.length) return; if (sofort) los(text, d); else san(d); }); } else if (sofort && text) los(text); return () => ctl.current?.abort(); }, []);
  const merk = (x) => { sc(x); setze('chat', { id: x.id, b, titel: ohneFehl(x.m)[0]?.t.slice(0, 60), m: schlank(ohneFehl(x.m)) }); const a = liste('chat').sort((p, q) => q.u - p.u); a.slice(25).forEach((y) => loesche('chat', y.id)); };
  const los = async (t = e.trim(), dran = an, vorher) => {
    if ((!t && !dran.length) || (l && dran === an)) return; const bild = dran.filter((x) => x.url).map((x) => x.url), dt = dran.filter((x) => x.text).map((x) => `Datei „${x.n}“:\n${x.text.slice(0, 40000)}`).join('\n\n'), alt = vorher || stand.current.c;
    const n = { ...alt, m: [...alt.m, { r: 'user', t: t || 'Trag ein, was darin wichtig ist.', d: dran.map((x) => x.n), dt: dt.slice(0, 12000) }] }; sc(n); se(''); san([]); ctl.current = new AbortController(); const sig = ctl.current.signal, live = (x) => sc({ ...n, m: [...n.m, { r: 'ki', t: x, live: 1 }] });
    try {
      let a, tat = [], nach = [], fr = false; await tunDa();
      /* Eindeutiges erledigt das Gerät selbst: sofort, ohne KI und ohne Netz */
      const D = !dran.length && modus === 'chat' && t ? deute(t) : [], g = D.find((x) => x.sicher && eindeutig(x, t, ohneFehl(alt.m)));
      if (g?.art === 'seite') { sc(alt); sl(''); zu(); gehe(g.z); return; }
      if (g) { const ta = T.tu(g.a); merk({ ...n, m: [...n.m, { r: 'ki', t: '', wer: 'Auf deinem Gerät erledigt', tat: [ta] }] }); return; }
      if (modus === 'recherche' && !claudeDa()) { a = await recherche(t, { schritt: sl, beiText: live, signal: sig, b, eigen: b === 'sport' && wert('kiGesundheit', false) && konto() ? gesundText(kal) : '' }); a = { ...a, text: ohneBlock(a.text) }; }
      else {
        sl('Denkt nach'); const U = ausUnterlagen(t, b === 'schule' ? 3 : 2), v = ohneFehl(n.m).slice(-12).map((x, i, z) => ({ role: x.r === 'user' ? 'user' : 'assistant', content: (x.dt && i > z.length - 5 && i < z.length - 1 ? x.dt + '\n\n' : '') + (i === z.length - 1 && dt ? dt + '\n\n' : '') + (i === z.length - 1 && !t ? WIRF : x.t) + (x.tat?.length ? `\n(Schon ausgeführt: ${x.tat.filter((y) => !y.f && !y.z && !y.wartet).map((y) => `${y.n} ${y.t}${y.alt?.[0] && y.alt[0][0] !== 'ein' ? ` [${y.alt[0][0]} ${y.alt[0][1]}]` : ''}`).join('; ') || 'nichts'})` : '') }));
        /* Alles über den Nutzer geht nur an Anbieter, die nicht damit trainieren, Gesundheit nur nach Zustimmung. Antwortet keiner davon, geht höchstens die nackte Frage ohne seine Daten an den Ersatz (nackt).
           Waren Mails, Texte aus dem Netz oder Anhänge im Spiel, gilt das fürs ganze Gespräch, denn sie stehen weiter im Verlauf */
        let darf = wert('kiGesundheit', false) && !!konto(), privat = !!konto(), fremd = modus === 'recherche' || n.m.some((x) => x.fr), abo = false, geheim = false, nackt = false, q; const anhang = dran.length > 0 || n.m.slice(-12).some((x) => x.dt || x.d?.length);
        /* abo: Im Stand stehen Titel, die jemand anderes geschrieben hat. Ändern und löschen geht dann nur sofort, wenn der Nutzer selbst danach klingt */
        for (let runde = 0; ; runde++) {
          const { kal: k, w: wt } = stand.current, _ = (abo ||= T.fremdImBlick(k)), sys = `${REGELN}\n${T.KANN}${modus === 'recherche' ? '\nSuche im Netz nach guten Quellen, bei Gesundheit nach Studien, und stütze dich darauf.' : ''}\n\nStand:\n${T.ueberblick(k, wt, darf, b)}${b !== 'heute' ? `\n\nBereich:\n${kontext(b, k)}` : ''}${U.length ? `\n\nPassende Unterlagen:\n${unterlagenText(U)}` : ''}`;
          try { a = await ki(nackt ? t : v, { bereich: b, system: nackt ? `${REGELN}\nDu siehst gerade keine seiner Daten. Brauchst du sie für die Antwort, sag das in einem Satz.` : sys, stufe: 'stark', suche: modus === 'recherche', privat: privat || geheim, beiSuche: () => sl('Sucht im Netz'), bilder: bild, beiText: live, signal: sig, frisch: true, kurz: runde && !nackt ? undefined : `${t}\n(Formeln in Unicode, kein LaTeX.${nackt ? ' Du siehst keine persönlichen Daten. Brauchst du sie, sag das.' : ''})` }); } catch (x) { if (!privat || geheim || !t || bild.length || dt || x.code === 'abgebrochen' || navigator.onLine === false) throw x; if (EIGENES.test(t) || antwort(t, k, wt) || naechster(t, k)) throw { ...x, code: 'eigen' }; privat = darf = false; nackt = true; continue; }
          q = T.zerlege(a.text); if (nackt) q.l = []; if (nackt || !q.sieh.length || runde > 3) break;
          sc(n); sl(`Sieht nach`); const r = await T.nachsehen(q.sieh, { kal: k, w: wt }, darf); nach.push(...r.n); fremd ||= r.fremd; geheim ||= r.privat;
          v.push({ role: 'assistant', content: a.text }, { role: 'user', content: `Ergebnis vom Nachsehen:\n\n${r.t}\n\nErledige jetzt meine Bitte von oben.${runde > 1 ? ' Nicht noch einmal nachsehen.' : ''}` });
        }
        tat = q.l.length ? T.fuehreAus(q.l, { fremd: fremd || abo, anhang }) : []; fr = fremd; /* Wartet noch etwas auf einen Tipp, darf dort nicht „Erledigt“ stehen */ if (tat.some((y) => y.wartet)) q.text = `${q.text.length < 90 && /erledigt|gelöscht|geändert|verschoben|gemacht|gestellt|gemerkt|eingetragen|entfernt/i.test(q.text) ? '' : `${q.text} `}Das mache ich erst, wenn du es bestätigst.`.trim(); a = { ...a, text: q.text || (tat.length ? '' : 'Dazu habe ich gerade keine Antwort gefunden. Frag es noch einmal anders.') };
      }
      const auf = tat.length === 1 && tat[0].auf && !tat[0].f ? tat[0].ziel : null;
      merk({ ...n, m: [...n.m, { r: 'ki', t: a.text, wer: `${a.anbieter}, ${a.modell}`, q: a.quellen, ...(tat.length ? { tat } : {}), ...(nach.length ? { nach: [...new Set(nach)] } : {}), ...(fr ? { fr: 1 } : {}) }] }); if (auf) { zu(); gehe(auf); }
    } catch (x) {
      /* Keine KI da: einfache Fragen zum Tag beantwortet das Gerät */
      const q = x.code !== 'abgebrochen' && t && !dran.length && (naechster(t, stand.current.kal) || antwort(t, stand.current.kal, stand.current.w)); if (q) { merk({ ...n, m: [...n.m, { r: 'ki', t: q, wer: 'Von deinem Gerät, ohne KI' }] }); sl(''); return; }
      /* Der Fehler bleibt stehen, bis der Nutzer es noch einmal versucht. Gespeichert wird er nicht */
      if (x.code === 'abgebrochen') { sc(alt); se(t); if (dran.length) san(dran); } else sc({ ...n, m: [...n.m, { r: 'ki', t: grund(x), fehl: { t, dran, alt } }] }); }
    sl('');
  };
  const tatSetzen = (i, k, r) => merk({ ...c, m: c.m.map((m, j) => (j === i ? { ...m, tat: m.tat.map((y, g) => (g === k ? r : y)) } : m)) });
  const alleZurueck = (i) => { const t = [...c.m[i].tat]; let ok = 0; for (let k = t.length - 1; k >= 0; k--) if (t[k].alt?.length && !t[k].z && !t[k].f) try { T.zurueck(t[k]); t[k] = { ...t[k], z: 1 }; ok++; } catch {} merk({ ...c, m: c.m.map((m, j) => (j === i ? { ...m, tat: t } : m)) }); toast(ok ? 'Alles rückgängig gemacht' : 'Das ging nicht mehr.'); };
  const dazu = async (fl) => { const d = await liesAlle(fl); san((x) => [...x, ...d]); };
  const aufnehmen = async () => { try { const st = await navigator.mediaDevices.getUserMedia({ audio: true }), r = new MediaRecorder(st), d = []; r.ondataavailable = (x) => d.push(x.data); r.onstop = async () => { st.getTracks().forEach((x) => x.stop()); sr(null); sl('Versteht dich'); try { const t = await diktat(new Blob(d, { type: r.mimeType })); se((x) => (x ? x + ' ' : '') + t); } catch (x) { toast(x.msg, { art: 'warn', ms: 6000 }); } sl(''); }; r.start(); sr(() => () => r.stop()); setTimeout(() => r.state === 'recording' && r.stop(), 90000); } catch { toast('Das Mikrofon ist nicht freigegeben.', { art: 'warn' }); } };
  const sprich = () => {
    if (rec) return rec(); const vor = e ? e + ' ' : '';
    const st = hoerZu((t) => se(vor + t), (f) => { sr(null); if (['service-not-allowed', 'language-not-supported', 'network'].includes(f)) aufnehmen(); else if (f === 'not-allowed') toast('Das Mikrofon ist nicht freigegeben.', { art: 'warn' }); });
    if (st) sr(() => st); else aufnehmen();
  };
  /* Im leeren Fenster gilt dasselbe wie in der Zeile: die erste Möglichkeit. Im Gespräch geht alles an Jarvis */
  const ab = () => { const x = !c.m.length && modus === 'chat' && !an.length && treffer(e, b)[0]; x && x.art !== 'frag' ? nimm(x, { zu }) : los(); };
  if (alte) return html`<div class="stapel"><${Knopf} i="arrow-left" art="klein" onClick=${() => salt(false)}>Zurück<//><div class="liste">${liste('chat').sort((p, q) => q.u - p.u).map((x) => html`<div class="zeile" key=${x.id}><button type="button" style="flex:1" onClick=${() => { sc(x); salt(false); }}><b>${x.titel}</b><small>${new Date(x.u).toLocaleDateString('de-DE')}, ${x.m.length} Nachrichten</small></button><${Knopf} art="nur klein still" i="trash-2" aria-label="Löschen" onClick=${() => entferne([['chat', x.id]], 'Gespräch')} /></div>`)}</div>${!liste('chat').length && html`<${Leer} i="message-circle">Hier erscheinen deine Gespräche.<//>`}</div>`;
  const leer = !c.m.length, sucht = leer && modus === 'chat' && !an.length && e.trim();
  return html`<div class="reihe zw"><${Segment} name="Art" wert=${modus} tun=${sm} optionen=${[['chat', 'Alles', 'sparkles'], ['recherche', 'Recherche', 'globe']]} /><div class="reihe eng"><${Knopf} art="klein still" i="history" aria-label="Frühere Gespräche" onClick=${() => salt(true)}>Früher<//>${c.m.length > 0 && html`<${Knopf} art="klein still" i="plus" onClick=${() => { ctl.current?.abort(); sc({ id: uid(), m: [] }); }}>Neu<//>`}</div></div>
    <div class="gespraech" aria-live="polite">${leer && !sucht && html`<p class="leise">${modus === 'recherche' ? 'Ich suche in Studien, Wikipedia und Nachrichten und antworte mit Quellen.' : 'Schreib einfach los: „Zahnarzt Dienstag 15 Uhr“, „dunkel“, „Stundenplan“ oder eine Frage. Alles lässt sich zurücknehmen.'}</p>${modus === 'chat' && html`<div class="reihe formk" role="group" aria-label="Eintragen">${FORMULARE.map(([n, i, f]) => html`<button type="button" class="chip" key=${n} onClick=${() => { if (!f) return waehlen(MUELL, true).then(dazu); zu(); f(); }}><${Icon} n=${i} g=${17} />${n}</button>`)}</div>`}<div class="vorschlaege">${(modus === 'recherche' ? ['Wie wirkt Golden Rice gegen Vitamin-A-Mangel?', 'Was war das Baseler Programm von 1897?', 'Wie schläft man nachweislich besser?'] : ideen(b)).map((t) => html`<button type="button" class="chip" onClick=${() => los(t)}>${t}</button>`)}</div>`}
      ${c.m.map((m, i) => { if (m.r === 'user') return html`<div class="ich" key=${i}><span class="pre">${m.t}</span>${m.d?.length > 0 && html`<div class="klein leise">${m.d.join(', ')}</div>`}</div>`; if (m.fehl) return html`<${Fehlt} key=${i} m=${m} b=${b} zu=${zu} nochmal=${() => los(m.fehl.t, m.fehl.dran, { ...c, m: c.m.filter((_, k) => k !== i && k !== i - 1) })} />`; const v = aktionen(m.t), G = (m.tat || []).filter((x) => x.alt?.length && !x.z && !x.f); return html`<div class="sie" key=${i}>${v.text && html`<${Text} t=${v.text} />`}${m.q && html`<${Quellen} l=${m.q} />`}${!m.live && (v.l.length > 0 || m.tat) && html`<div class="kikasten tat">${m.tat?.map((r, k) => (r.wartet ? T && html`<${AktionsZeile} key=${'w' + k} a=${r.a} tun=${(x) => tatSetzen(i, k, x)} />` : html`<${Getan} key=${k} r=${r} zu=${zu} tun=${() => { T.zurueck(r); tatSetzen(i, k, { ...r, z: 1 }); }} />`))}${v.l.map((x, k) => html`<${AktionsZeile} key=${k} a=${x} />`)}${G.length > 2 && html`<${Knopf} art="klein still" i="undo-2" onClick=${() => alleZurueck(i)}>Alles rückgängig<//>`}</div>`}${!m.live && html`<div class="wer"><span>${m.wer}${m.nach ? `. Nachgesehen: ${m.nach.join(', ')}` : ''}</span>${v.text && html`<button type="button" onClick=${() => kopieren(v.text)}><${Icon} n="copy" g=${15} />Kopieren</button><button type="button" onClick=${() => vorlesen(v.text)}><${Icon} n="volume-2" g=${15} />Vorlesen</button>`}</div>`}</div>`; })}
      ${l && html`<p class="leise tipptipp">${l} <span>·</span><span>·</span><span>·</span></p>`}<div ref=${ende}></div></div>${sucht && html`<${Treffer} t=${e} b=${b} zu=${zu} frag=${(x) => los(x)} />`}
    <div><div class="vorschlaege">${an.map((x, i) => html`<button type="button" class="chip" onClick=${() => san(an.filter((_, k) => k !== i))}>${x.n}<${Icon} n="x" g=${14} /></button>`)}</div>
    <form class="eingabe" onSubmit=${(x) => { x.preventDefault(); ab(); }}><${Knopf} i="paperclip" aria-label="Foto, PDF oder Text anhängen" onClick=${async () => dazu(await waehlen(MUELL, true))} /><textarea data-zuerst=${sofort || dateien ? null : 1} enterkeyhint="send" aria-label="Nachricht" placeholder=${modus === 'recherche' ? 'Dein Thema' : an.length ? 'Einfach senden' : 'Nachricht'} value=${e} onPaste=${(x) => { const f = [...(x.clipboardData?.files || [])]; if (f.length) { x.preventDefault(); dazu(f); } }} onInput=${(x) => { se(x.target.value); x.target.style.height = '48px'; x.target.style.height = Math.min(180, x.target.scrollHeight) + 'px'; }} onKeyDown=${(x) => { if (x.key === 'Enter' && !x.shiftKey && !x.isComposing) { x.preventDefault(); ab(); } }}></textarea><${Knopf} i=${rec ? 'square' : 'mic'} art=${rec ? 'rot' : ''} aria-label=${rec ? 'Aufnahme beenden' : 'Sprechen'} onClick=${sprich} />${l ? html`<${Knopf} i="square" art="rot" aria-label="Stopp" onClick=${() => ctl.current?.abort()} />` : html`<button class="knopf nur haupt-k" aria-label="Senden"><${Icon} n="send" g=${20} /></button>`}</form><details class="wahlki"><summary class="leise klein">Welche KI antwortet</summary><${WerAntwortet} b=${b} kal=${kal} zu=${zu} frage=${() => e || c.m.filter((x) => x.r === 'user').at(-1)?.t || ''} /></details></div>`;
}
export { hole, TAGE, wtag };
