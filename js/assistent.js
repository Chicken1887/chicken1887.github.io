/* Der gemeinsame KI-Assistent: Gespräch, Recherche mit Quellen und Vorschläge, die man mit einem Tipp einträgt */
import { html, Icon, Knopf, Text, Segment, toast, dialog, kopieren, waehlen, bildKlein, pdfText, useState, useRef, useEffect, cx, Leer } from './kern/ui.js';
import { ki, kiJson, diktat, hoerZu, vorlesen } from './kern/ki.js';
import { liste, setze, hole, wert, loesche, uid } from './kern/store.js';
import { heute, plus, fmt, lang, relativ, TAGE, wtag, uhr } from './kern/zeit.js';
import { useKalender, fach, fachAus, summeProTag, dieseWoche } from './kern/plan.js';
import { wikiSuche, wikiText, studien, nachrichten } from './kern/quellen.js';

/* ---------- Was die KI über den Bereich wissen darf ---------- */
export function kontext(b, kal) {
  const z = [], T = (e) => `${e.von ? e.von + (e.bis ? '–' + e.bis : '') + ' ' : ''}${e.t}${e.raum ? ' (Raum ' + e.raum + ')' : ''}${e.status === 'entfall' ? ' ENTFÄLLT' : ''}`;
  z.push(`Heute ist ${lang(heute())} ${heute().slice(0, 4)}, ${uhr(new Date())} Uhr.`);
  if (kal && b !== 'musik') { const d = b === 'heute' ? 7 : 3; for (let i = 0; i < d; i++) { const t = plus(heute(), i), l = kal.tag(t).filter((e) => e.art !== 'aufgabe'); if (l.length) z.push(`${fmt(t)} (${t}): ${l.map(T).join('; ')}`); } }
  const auf = liste('aufgaben').filter((a) => !a.fertig).sort((a, c) => (a.faellig || '9') < (c.faellig || '9') ? -1 : 1).slice(0, 25);
  if (auf.length && ['heute', 'schule'].includes(b)) z.push('Offene Aufgaben: ' + auf.map((a) => `${a.art === 'ha' ? `HA ${fach(a.fach)?.name || ''}: ` : ''}${a.t}${a.faellig ? ` (fällig ${a.faellig})` : ''}`).join('; '));
  const pr = liste('pruefungen').filter((p) => p.tag >= heute()).sort((a, c) => (a.tag < c.tag ? -1 : 1)).slice(0, 10);
  if (pr.length && ['heute', 'schule'].includes(b)) z.push('Prüfungen: ' + pr.map((p) => `${p.tag} ${p.art || ''} ${fach(p.fach)?.name || ''} ${p.t || ''}${p.stoff?.length ? ' Stoff: ' + p.stoff.map((s) => s.t + (s.ok ? ' (kann ich)' : '')).join(', ') : ''}`).join('; '));
  if (b === 'schule') z.push('Fächer: ' + liste('faecher').map((f) => f.name).join(', '), 'Kartenstapel: ' + liste('stapel').map((s) => s.t).join(', '));
  if (b === 'musik') { const st = liste('stuecke').filter((s) => s.status !== 'fertig'); z.push(`Instrument: ${wert('instrument', 'Klavier')}, ${wert('niveau', 'mittleres Niveau')}.`); if (st.length) z.push('Stücke: ' + st.map((s) => `${s.t}${s.wer ? ' von ' + s.wer : ''}, ${s.tempo || '?'} von ${s.zielTempo || '?'} bpm${s.stellen?.length ? ', offene Stellen: ' + s.stellen.filter((x) => !x.ok).map((x) => x.t).join(', ') : ''}${s.ziel ? ', Ziel bis ' + s.ziel : ''}`).join('; ')); z.push(`Geübt diese Woche: ${dieseWoche(summeProTag('uebung'))} Minuten.`); }
  if (b === 'schach') { const L = liste('partien').sort((a, c) => c.t - a.t).slice(0, 8); if (L.length) z.push('Letzte Schachpartien (mit Stockfish analysiert): ' + L.map((p) => `${p.er || 'eigene Eröffnung'}, ${p.ich === 'w' ? 'Weiß' : 'Schwarz'}, ${{ S: 'gewonnen', U: 'remis', N: 'verloren' }[p.erg]}, Genauigkeit ${p.acc[p.ich === 'w' ? 0 : 1]}`).join('; ')); }
  if (b === 'sport') {
    if (wert('kiGesundheit', false)) { const tr = liste('training').sort((a, c) => (a.tag < c.tag ? 1 : -1)).slice(0, 14); z.push('Letzte Trainings: ' + tr.map((t) => `${t.tag} ${t.art} ${t.min} Min.${t.rpe ? ` Anstrengung ${t.rpe}/10` : ''}${t.km ? ` ${t.km} km` : ''}`).join('; ')); const g = liste('tag').sort((a, c) => (a.id < c.id ? 1 : -1)).slice(0, 7); if (g.length) z.push('Letzte Tage: ' + g.map((d) => `${d.id}: ${[d.schlaf && `Schlaf ${d.schlaf} h`, d.ruhepuls && `Ruhepuls ${d.ruhepuls}`, d.hrv && `HRV ${d.hrv}`, d.energie && `Energie ${d.energie}/5`, d.muskel && `Muskelkater ${d.muskel}/5`].filter(Boolean).join(', ')}`).join('; ')); } else z.push('Gesundheits- und Trainingsdaten sind für die KI nicht freigegeben.');
    z.push('Hauptsportart: ' + wert('sportart', 'Fußball')); if (kal?.spiel.d) z.push('Nächste Spiele: ' + kal.spiel.d.spiele.filter((s) => s.tag >= heute()).slice(0, 4).map((s) => `${s.tag} ${s.zeit} ${s.heim} gegen ${s.gast} (${s.art})`).join('; '));
  }
  if (b === 'social') { const v = liste('videos').filter((x) => x.status !== 'online').slice(0, 20); z.push('Geplante Videos: ' + (v.map((x) => `${x.t} [${x.status}]${x.tag ? ' am ' + x.tag : ''}`).join('; ') || 'keine'), 'Kanalthema: ' + (wert('socialThema', '') || 'nicht angegeben')); }
  return z.join('\n');
}
const REGELN = `Du bist der Assistent in Tagwerk, der persönlichen Alltagsseite eines Schülers in der Oberstufe. Antworte auf Deutsch, per Du, klar und knapp. Erfinde nichts: Wenn du etwas nicht sicher weißt, sag es. Schreibe Formeln als normalen Text mit Unicode (x², √, ∫), kein LaTeX. Bei Schulstoff erklärst du den Weg, nicht nur das Ergebnis. Bei Gesundheit: keine Diagnosen, bei Schmerzen oder Verletzungen Arzt oder Trainer empfehlen.
Nur wenn der Nutzer etwas eintragen, planen oder erstellen will, hängst du am Ende einen Block an, eine JSON-Zeile pro Eintrag:
\`\`\`aktion
{"art":"aufgabe","t":"Text","faellig":"JJJJ-MM-TT"}
\`\`\`
Erlaubte Formen: {"art":"hausaufgabe","t","fach","faellig"}, {"art":"pruefung","t","fach","tag"}, {"art":"termin","t","tag","von":"HH:MM","bis","ort"}, {"art":"notiz","t","x","fach"}, {"art":"karten","stapel","fach","karten":[{"v":"Frage","r":"Antwort"}]}, {"art":"training","t","tag","min"}, {"art":"video","t","x","platt":["yt","tt","ig"]}. Der Nutzer bestätigt jeden Eintrag selbst. Sage nie, du hättest schon etwas eingetragen.`;

/* ---------- Vorschläge eintragen ---------- */
const fid = (n) => (n && (liste('faecher').find((f) => f.name.toLowerCase() === String(n).toLowerCase()) || fachAus(n))?.id) || '';
const TAG = (t) => (/^\d{4}-\d\d-\d\d$/.test(t || '') ? t : ''), ZT = (t) => (/^\d\d:\d\d$/.test(t || '') ? t : '');
export const AKT = {
  aufgabe: ['Aufgabe', 'list-todo', (a) => setze('aufgaben', { art: 'todo', t: String(a.t), faellig: TAG(a.faellig || a.tag), zeit: ZT(a.zeit || a.von), prio: 0 })],
  hausaufgabe: ['Hausaufgabe', 'backpack', (a) => setze('aufgaben', { art: 'ha', t: String(a.t), fach: fid(a.fach), faellig: TAG(a.faellig || a.tag), prio: 0 })],
  pruefung: ['Prüfung', 'graduation-cap', (a) => setze('pruefungen', { t: String(a.t || ''), fach: fid(a.fach), tag: TAG(a.tag || a.faellig) || plus(heute(), 7), art: 'Prüfung', stoff: [], plan: [] })],
  termin: ['Termin', 'calendar', (a) => setze('termine', { art: 'termin', t: String(a.t), tag: TAG(a.tag) || heute(), von: ZT(a.von), bis: ZT(a.bis), ort: String(a.ort || '') })],
  notiz: ['Notiz', 'notebook-pen', (a) => setze('notizen', { t: String(a.t || 'Notiz'), x: String(a.x || ''), fach: fid(a.fach) })],
  karten: ['Karteikarten', 'layers', (a) => { const k = (a.karten || []).filter((q) => q?.v && q?.r), n = String(a.stapel || 'Von der KI'), s = liste('stapel').find((x) => x.t === n) || setze('stapel', { t: n, fach: fid(a.fach), art: 'karten' }); k.forEach((q) => setze('karten', { st: s.id, v: String(q.v), r: String(q.r) })); return k.length; }],
  training: ['Training', 'dumbbell', (a) => setze('plan', { t: String(a.t), tag: TAG(a.tag) || heute(), min: +a.min || 45, von: ZT(a.von), art: 'Sonstiges' })],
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
const Studie = ({ q }) => html`<div class="leser stapel"><h3>${q.t}</h3><p class="leise">${q.au.slice(0, 6).join(', ')}${q.au.length > 6 ? ' u. a.' : ''} (${q.jahr})${q.quelle ? `, ${q.quelle}` : ''}. Zitiert: ${q.zitiert}</p><p>${q.x}</p><h4>Quellenangabe (APA)</h4><p class="pre">${q.apa}</p><div class="reihe"><${Knopf} i="copy" onClick=${() => kopieren(q.apa)}>Quellenangabe kopieren<//>${q.frei && html`<a class="knopf" href=${q.frei} target="_blank" rel="noopener"><${Icon} n="external-link" />Volltext<//>`}</div></div>`;
export const zeigQuelle = (q) => dialog(q.art === 'studie' ? 'Studie' : q.t, q.art === 'studie' ? Studie : q.art === 'news' ? ({}) => html`<div class="leser"><${Text} t=${(q.voll || [q.x]).join('\n\n')} /><p class="leise klein">Quelle: tagesschau.de</p></div>` : Leser, { class: 'breitf', p: q.art === 'studie' ? { q } : { titel: q.t, s: q.s } });

/* Recherche: KI wählt Suchbegriffe, die Seite holt Quellen, die KI antwortet nur daraus */
export async function recherche(frage, { schritt = () => {}, beiText, signal } = {}) {
  schritt('Überlegt sich Suchbegriffe');
  let p = { wiki: [frage], studien: [], news: false };
  try { p = { ...p, ...(await kiJson(`Frage: ${frage}\n\nWelche Suchbegriffe führen zu guten Quellen? Form: {"wiki":["1 bis 3 kurze deutsche Wikipedia-Suchbegriffe"],"studien":["0 bis 2 englische Suchphrasen für wissenschaftliche Studien, leer wenn unnötig"],"news":true nur bei aktuellen Nachrichten}`, { form: (j) => Array.isArray(j.wiki), signal, max: 900 })).json }; } catch (e) { if (e.code === 'abgebrochen') throw e; }
  schritt('Liest Quellen'); const Q = [];
  const w = await Promise.all((p.wiki || []).slice(0, 3).map((q) => wikiSuche(String(q), 3).catch(() => []))), da = new Set();
  for (const l of w) for (const a of l.slice(0, 2)) if (!da.has(a.t) && Q.length < 5) { da.add(a.t); Q.push({ art: 'wiki', ...a }); }
  await Promise.all(Q.map(async (q, i) => { const v = await wikiText(q.t, q.s, i < 2 ? 6500 : 2600).catch(() => null); q.voll = v?.extract || q.x; }));
  for (const l of await Promise.all((p.studien || []).slice(0, 2).map((q) => studien(String(q), 3).catch(() => [])))) for (const s of l) if (Q.length < 9 && !da.has(s.id)) { da.add(s.id); Q.push({ art: 'studie', ...s, voll: s.x.slice(0, 1800) }); }
  if (p.news) { const wo = frage.toLowerCase().split(/\W+/).filter((x) => x.length > 4), n = await nachrichten().catch(() => []); for (const a of n.filter((x) => wo.some((y) => (x.t + x.x).toLowerCase().includes(y))).slice(0, 3)) Q.push({ art: 'news', t: a.t, x: a.x, voll: (a.art || [a.x]).join('\n').slice(0, 2500) }); }
  if (!Q.length) throw { msg: 'Dazu habe ich keine Quellen gefunden.' };
  schritt('Schreibt die Antwort');
  const a = await ki(`Beantworte die Frage nur mit den Quellen. Setze hinter jede Aussage die Nummer der Quelle in eckigen Klammern, zum Beispiel [2]. Wenn die Quellen etwas nicht hergeben, sag das.\n\nFrage: ${frage}\n\n${Q.map((q, i) => `[${i + 1}] ${q.t}${q.jahr ? ` (${q.jahr})` : ''}\n${q.voll}`).join('\n\n')}`, { system: 'Du bist ein sorgfältiger Rechercheassistent für einen Schüler. Deutsch, gegliedert, ohne LaTeX.', stufe: 'stark', beiText, signal });
  return { ...a, quellen: Q.map(({ voll, ...q }) => (q.art === 'news' ? { ...q, voll } : q)) };
}
export const Quellen = ({ l }) => html`<div class="vorschlaege">${l.map((q, i) => html`<button type="button" class="chip" key=${i} onClick=${() => zeigQuelle(q)}><b>${i + 1}</b>${q.t.slice(0, 44)}${q.t.length > 44 ? '…' : ''}</button>`)}</div>`;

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
  heute: ['Was ist heute wichtig?', 'Plane mir den Nachmittag', 'Was steht diese Woche an?', 'Woran muss ich für morgen denken?'],
  schule: ['Erstelle einen Lernplan für die nächste Prüfung', 'Erklär mir das De-Broglie-Prinzip', 'Mach mir 10 Karteikarten zum Ruhepotenzial', 'Was sollte ich heute lernen?'],
  musik: ['Mach mir einen Übeplan für 30 Minuten', 'Erklär mir die Quintfallsequenz', 'Wie werde ich bei schweren Stellen schneller?', 'Schlag mir ein Stück auf mittlerem Niveau vor'],
  sport: ['Plane meine Trainingswoche mit Spieltag', 'Aufwärmprogramm für meine Sportart, 12 Minuten', 'Wie beuge ich Verletzungen am Sprunggelenk vor?', 'Was tun am Tag nach dem Spiel?'],
  social: ['5 Videoideen für diese Woche', 'Schreib einen starken Einstieg für mein nächstes Video', 'Welche Hashtags passen?', 'Mach aus einer Idee ein Skript für 30 Sekunden'],
};
export function Assistent({ b: b0 = 'heute', text = '', modus: m0 = 'chat' }) {
  const b = START[b0] ? b0 : 'heute', kal = useKalender(), [c, sc] = useState({ id: uid(), m: [] }), [e, se] = useState(text), [l, sl] = useState(''), [modus, sm] = useState(m0), [an, san] = useState([]), [rec, sr] = useState(null), [alte, salt] = useState(false), ctl = useRef(), ende = useRef();
  useEffect(() => { ende.current?.scrollIntoView({ block: 'end' }); }, [c.m.length, l]);
  useEffect(() => () => ctl.current?.abort(), []);
  const merk = (x) => { sc(x); setze('chat', { id: x.id, b, titel: x.m[0]?.t.slice(0, 60), m: x.m.slice(-30) }); const a = liste('chat').sort((p, q) => q.u - p.u); a.slice(25).forEach((y) => loesche('chat', y.id)); };
  const los = async (t = e.trim()) => {
    if ((!t && !an.length) || l) return; const bild = an.filter((x) => x.url).map((x) => x.url), dt = an.filter((x) => x.text).map((x) => `Datei „${x.n}“:\n${x.text.slice(0, 40000)}`).join('\n\n');
    const n = { ...c, m: [...c.m, { r: 'user', t: t || 'Sieh dir das an.', d: an.map((x) => x.n), dt: dt.slice(0, 12000) }] }; sc(n); se(''); san([]); ctl.current = new AbortController(); const sig = ctl.current.signal, live = (x) => sc({ ...n, m: [...n.m, { r: 'ki', t: x, live: 1 }] });
    try {
      let a;
      if (modus === 'recherche') a = await recherche(t, { schritt: sl, beiText: live, signal: sig });
      else { sl('Denkt nach'); const v = n.m.slice(-12).map((x, i, z) => ({ role: x.r === 'user' ? 'user' : 'assistant', content: (x.dt && i > z.length - 5 ? x.dt + '\n\n' : '') + (i === z.length - 1 && dt ? dt + '\n\n' : '') + x.t })); a = await ki(v, { system: REGELN + '\n\nStand:\n' + kontext(b, kal), stufe: 'stark', bilder: bild, beiText: live, signal: sig, frisch: true, kurz: `Antworte einem Schüler auf Deutsch, klar und knapp, Formeln in Unicode. ${t}` }); }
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
  return html`<div class="reihe zw"><${Segment} name="Art" wert=${modus} tun=${sm} optionen=${[['chat', 'Gespräch', 'message-circle'], ['recherche', 'Recherche', 'globe']]} /><div class="reihe"><${Knopf} art="klein still" i="history" aria-label="Frühere Gespräche" onClick=${() => salt(true)}>Früher<//>${c.m.length > 0 && html`<${Knopf} art="klein still" i="plus" onClick=${() => { ctl.current?.abort(); sc({ id: uid(), m: [] }); }}>Neu<//>`}</div></div>
    <div class="gespraech" aria-live="polite">${!c.m.length && html`<p class="leise">${modus === 'recherche' ? 'Ich suche in Wikipedia, wissenschaftlichen Studien und Nachrichten und antworte mit Quellen, die du hier lesen kannst.' : 'Ich kenne deinen Kalender und den Bereich, in dem du gerade bist. Ich kann erklären, planen und Einträge vorschlagen.'}</p><div class="vorschlaege">${(modus === 'recherche' ? ['Wie wirkt Golden Rice gegen Vitamin-A-Mangel?', 'Was war das Baseler Programm von 1897?', 'Wie schläft man nachweislich besser?'] : START[b]).map((t) => html`<button type="button" class="chip" onClick=${() => los(t)}>${t}</button>`)}</div>`}
      ${c.m.map((m, i) => { if (m.r === 'user') return html`<div class="ich" key=${i}><span class="pre">${m.t}</span>${m.d?.length > 0 && html`<div class="klein leise">${m.d.join(', ')}</div>`}</div>`; const v = aktionen(m.t); return html`<div class="sie" key=${i}><${Text} t=${v.text} />${m.q && html`<${Quellen} l=${m.q} />`}${!m.live && v.l.length > 0 && html`<div class="kikasten">${v.l.map((x, k) => html`<${AktionsZeile} key=${k} a=${x} />`)}</div>`}${!m.live && html`<div class="wer"><span>${m.wer}</span><button type="button" onClick=${() => kopieren(v.text)}><${Icon} n="copy" g=${15} />Kopieren</button><button type="button" onClick=${() => vorlesen(v.text)}><${Icon} n="volume-2" g=${15} />Vorlesen</button><button type="button" onClick=${() => { setze('notizen', { t: c.m[i - 1]?.t.slice(0, 80) || 'KI-Antwort', x: v.text }); toast('Als Notiz gespeichert'); }}><${Icon} n="notebook-pen" g=${15} />Notiz</button></div>`}</div>`; })}
      ${l && html`<p class="leise tipptipp">${l} <span>·</span><span>·</span><span>·</span></p>`}<div ref=${ende}></div></div>
    <div><div class="vorschlaege">${an.map((x, i) => html`<button type="button" class="chip" onClick=${() => san(an.filter((_, k) => k !== i))}>${x.n}<${Icon} n="x" g=${14} /></button>`)}</div>
    <form class="eingabe" onSubmit=${(x) => { x.preventDefault(); los(); }}><${Knopf} i="paperclip" aria-label="Foto, PDF oder Text anhängen" onClick=${async () => dazu(await waehlen('image/*,application/pdf,.txt,.md,.csv', true))} /><textarea aria-label="Nachricht" placeholder=${modus === 'recherche' ? 'Dein Thema' : 'Deine Frage'} value=${e} onInput=${(x) => { se(x.target.value); x.target.style.height = '48px'; x.target.style.height = Math.min(180, x.target.scrollHeight) + 'px'; }} onKeyDown=${(x) => { if (x.key === 'Enter' && !x.shiftKey && matchMedia('(pointer:fine)').matches) { x.preventDefault(); los(); } }}></textarea><${Knopf} i=${rec ? 'square' : 'mic'} art=${rec ? 'rot' : ''} aria-label=${rec ? 'Aufnahme beenden' : 'Sprechen'} onClick=${sprich} />${l ? html`<${Knopf} i="square" art="rot" aria-label="Stopp" onClick=${() => ctl.current?.abort()} />` : html`<button class="knopf nur haupt-k" aria-label="Senden"><${Icon} n="send" g=${20} /></button>`}</form></div>`;
}
export { hole, TAGE, wtag };
