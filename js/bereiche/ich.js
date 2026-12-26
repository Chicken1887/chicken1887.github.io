/* Bereich „Ich“: mit eigenem Passwort verschlüsselt, sperrt sich beim Verlassen. Hier Sperre, Rahmen und „Dein Bild“: Dateien hinein, Befunde und ein belegter Bericht heraus. Die Reiter mit den Werten stehen in ichseiten.js */
import { html, Icon, Knopf, Karte, Feld, Schalter, Sicher, Text, Balken, toast, cx, zahl, waehlen, useState, useEffect, useRef, useMemo } from '../kern/ui.js';
import { useStore, beiAenderung, abgleich, uid, liste, wert } from '../kern/store.js';
import { konto } from '../kern/konto.js';
import { kiJson, claudeDa, workerStand } from '../kern/ki.js';
import { useKalender } from '../kern/plan.js';
import { fmt, iso, heute, TG } from '../kern/zeit.js';
import { Kopf } from '../app.js';
import { Zuhause } from '../kern/figuren.js';
import * as T from '../kern/tresor.js';
import { lesen } from '../kern/ichlesen.js';
import { befunde, zusammen, raster, GRUPPEN, SCHAETZ } from '../kern/ichrechnen.js';
import { STUDIEN, FRAGEN, MERKMALE } from '../kern/ichstudien.js';
import { schreibBericht, frage, proben } from '../kern/ichki.js';
import { rechner } from '../kern/ichwerte.js';
import { useVerlauf, nachrechnen } from './schach.js';
import { imTresor, StudieFenster, StudienChips, Uebersicht, Gesundheit, Mental, Leistung } from './ichseiten.js';

const PAUSE = 60000, RUHE = 600000;

/* ---------- Sperre ---------- */
function Sperre() {
  useStore(); const neu = !T.gibt(), [f, sf] = useState(''), [l, sl] = useState(false), warte = neu && konto() && !abgleich.zeit && !['offline', 'fehler', 'login'].includes(abgleich.zustand);
  const los = async (e) => { e.preventDefault(); const p = e.target.pw.value, w = e.target.pw2?.value; sf(''); if (neu && p !== w) return sf('Die beiden Passwörter sind nicht gleich.'); sl(true); try { await (neu ? T.anlegen(p) : T.oeffnen(p)); } catch (x) { sf(x.msg || 'Das hat nicht geklappt.'); sl(false); } };
  if (!T.kann()) return html`<div class="karte"><p>Dieser Browser kann den Bereich nicht verschlüsseln. Du brauchst iOS 16.4 oder neuer.</p></div>`;
  return html`<div class="sperre"><${Icon} n="lock" g=${40} /><h2>${neu ? 'Leg ein eigenes Passwort fest' : 'Dieser Bereich ist gesperrt'}</h2><p class="leise">${neu ? 'Es gilt nur hier. Damit wird alles in diesem Bereich verschlüsselt, bevor es gespeichert wird.' : 'Gib das Passwort für diesen Bereich ein.'}</p>
    ${warte ? html`<p class="leise">Gleicht gerade mit deinem Konto ab …</p>` : html`<form onSubmit=${los}><input type="text" name="name" autocomplete="username" value="Tagwerk Ich" hidden /><input name="pw" type="password" aria-label="Passwort" placeholder="Passwort" required minlength=${neu ? 8 : 1} autocomplete=${neu ? 'new-password' : 'current-password'} />${neu && html`<input name="pw2" type="password" aria-label="Passwort wiederholen" placeholder="Passwort wiederholen" required autocomplete="new-password" />`}${f && html`<p class="rot" role="alert">${f}</p>`}<button class="knopf haupt-k" disabled=${l}>${l ? 'Einen Moment …' : neu ? 'Bereich anlegen' : 'Öffnen'}</button></form>`}
    ${neu ? html`<p class="leise klein">Mindestens 8 Zeichen, am besten ein kurzer Satz. Vergisst du es, kann es niemand zurücksetzen, und die Daten hier sind weg.</p>` : html`<details class="klein"><summary>Passwort vergessen</summary><p class="leise">Es lässt sich nicht zurücksetzen. Du kannst nur alles in diesem Bereich löschen und neu anfangen.</p><${Sicher} art="klein" frage="Alles hier löschen?" tun=${T.allesLoeschen}>Bereich zurücksetzen<//></details>`}</div>`;
}

/* ---------- Dateien ---------- */
const WEGE = [['WhatsApp', 'Chat öffnen, oben auf den Namen tippen, „Chat exportieren“, „Ohne Medien“, „In Dateien sichern“. Mehrere Chats machen das Bild genauer.'], ['TikTok', 'Profil, Menü, „Einstellungen und Datenschutz“, „Konto“, „Daten herunterladen“. Wähle alle Daten und das Format JSON. Es dauert bis zu ein paar Tagen.'], ['Bildschirmzeit', 'iPhone-Einstellungen, „Bildschirmzeit“, „Alle App- und Websiteaktivitäten anzeigen“, „Woche“. Mach davon Bildschirmfotos.'], ['Instagram', 'In der Kontenübersicht „Deine Informationen und Berechtigungen“, „Informationen exportieren“. Wähle JSON, nicht HTML.'], ['ChatGPT und Claude', 'In den Einstellungen unter Datenkontrollen oder Datenschutz „Daten exportieren“. Der Link kommt per E-Mail.'], ['Eigene Texte', 'Aufsätze, Tagebuch, Seminararbeit als Word, PDF, Text oder Foto.'], ['Tabellen', 'Jede Excel- oder CSV-Datei mit einer Datumsspalte, zum Beispiel Stimmung oder Gewohnheiten.']];
function WerBistDu({ namen, titel, zu }) { return html`<p>In „${titel}“ kommen mehrere Namen vor. Welcher bist du? Das frage ich nur einmal.</p><div class="liste">${namen.slice(0, 40).map((n) => html`<button type="button" class="zeile" key=${n} onClick=${() => zu(n)}><b>${n}</b></button>`)}</div>`; }
const Anleitung = () => html`<details><summary>So kommst du an deine Daten</summary><dl class="begr">${WEGE.map(([a, b]) => html`<dt>${a}</dt><dd>${b}</dd>`)}</dl></details>`;
function Einwurf({ Q, arbeitet }) {
  const [an, sa] = useState(false), [st, ss] = useState(null), L = useRef({});
  const nimm = async (d) => {
    if (!d.length) return; arbeitet(true); L.current = Object.fromEntries(d.map((f) => [f.name, ['wartet', '']])); ss({ ...L.current }); const sag = (n, t, a = '') => { L.current[n] = [t, a]; ss({ ...L.current }); }, ich = T.lies('ich') || { id: 'ich', sorte: 'ich', namen: [] };
    try {
      const r = await lesen(d, { sag, namen: ich.namen, frag: (namen, titel) => imTresor('Wer bist du?', WerBistDu, { p: { namen, titel } }), bild: async (f, bilder) => { if (!konto() || !(await workerStand())?.version) throw { msg: 'Bilder liest die KI. Dafür musst du angemeldet sein.' }; return (await kiJson(f, { bilder, stufe: 'stark', max: 3500, frisch: true, privat: true, form: (j) => Array.isArray(j.bilder) })).json; } });
      if (!T.istOffen()) return; if (r.namen.length !== ich.namen.length) await T.schreib({ ...ich, namen: r.namen });
      for (const q of r.quellen) { const alt = T.alle('quelle').find((x) => x.art === q.art && x.app === q.app && x.titel === q.titel && (q.art !== 'schirm' || x.bis === q.bis)); if (alt && alt.n > q.n) continue; await T.schreib({ ...q, id: alt?.id || uid(), zeit: Date.now() }); }
      if (r.quellen.length) toast(r.quellen.length === 1 ? 'Eine Quelle dazu' : `${r.quellen.length} Quellen dazu`); ss(r.hinweise.length ? Object.fromEntries(r.hinweise.map(([n, t]) => [n, [t, 'warn']])) : null);
    } catch (e) { if (T.istOffen()) toast(e?.msg || 'Das hat nicht geklappt.', { art: 'warn' }); } finally { arbeitet(false); }
  };
  const liste_ = st && html`<div class="liste">${Object.entries(st).map(([n, [t, a]]) => html`<div class="zeile" key=${n}><div><b>${n}</b><small class=${a === 'warn' ? 'warnt' : a}>${t}</small></div></div>`)}</div>`;
  if (Q.length) return html`<div class="reihe zw"><${Knopf} art="klein" i="plus" onClick=${async () => nimm(await waehlen('', true))}>Dateien hineinlegen<//><${Knopf} art="klein" i="lock" onClick=${T.sperren}>Sperren<//></div>${st && html`<section class="karte">${liste_}</section>`}`;
  return html`<section class="karte"><button type="button" class=${cx('einwurf', an && 'an')} onClick=${async () => nimm(await waehlen('', true))} onDragOver=${(e) => { e.preventDefault(); sa(true); }} onDragLeave=${() => sa(false)} onDrop=${(e) => { e.preventDefault(); sa(false); nimm([...e.dataTransfer.files]); }}><${Icon} n="upload" g=${26} /><b>Dateien hineinlegen</b><span>WhatsApp, TikTok, Bildschirmzeit, Noten, Texte, Tabellen. Alles auf einmal, die Seite erkennt selbst, was es ist.</span></button>${liste_}<${Anleitung} />
    <p class="leise klein">Gelesen und gerechnet wird auf deinem Gerät. Die Originaldatei wird nicht gespeichert. Nachrichten anderer werden nur gezählt. Nur Bilder gehen zum Lesen an die KI.</p></section>`;
}

/* ---------- Befunde ---------- */
function Abweichung({ q }) { const m = Math.max(...q.map((x) => Math.abs(x[1])), 0.5); return html`<div class="abw">${q.map(([n, v]) => html`<span>${n}</span><div><i class=${v < 0 ? 'm' : ''} style=${`${v < 0 ? 'right' : 'left'}:50%;width:${(Math.abs(v) / m) * 48}%`}></i></div><b>${v > 0 ? '+' : ''}${zahl(v, 1)}</b>`)}</div>`; }
function Befund({ b }) {
  const [o, s] = useState(false); return html`<div class="befund"><button type="button" class="zeile" aria-expanded=${o} onClick=${() => s(!o)}><div><b>${b.t}</b>${b.ca && html`<small>geschätzt</small>`}</div><span class="wert_">${b.v}</span><${Icon} n="chevron-right" g=${17} class=${o ? 'runter' : ''} /></button>${o && html`<div class="bmehr"><p>${b.x}</p>${b.bild?.p?.length > 4 && html`<${Balken} p=${b.bild.p} h=${120} dicht x=${(t) => (t === b.bild.p.at(-1)[0] || t === b.bild.p[0][0] ? fmt(t, { day: 'numeric', month: 'numeric' }) : '')} fmtY=${() => ''} />`}${b.bild?.q && html`<${Abweichung} q=${b.bild.q} />`}${b.st && html`<${StudienChips} l=${b.st} />`}</div>`}</div>`;
}
const Woche = ({ h }) => html`<${Karte} titel="Deine Woche"><div class="wraster" role="img" aria-label="Aktivität nach Wochentag und Uhrzeit">${TG.map((t, d) => html`<span>${t}</span>${Array.from({ length: 24 }, (_, i) => html`<i key=${i} style=${`--v:${Math.round(Math.sqrt(h[d * 24 + i]) * 100)}%`}></i>`)}`)}<span></span>${Array.from({ length: 24 }, (_, i) => html`<em>${i % 6 ? '' : i}</em>`)}</div><p class="leise klein">Je kräftiger, desto aktiver warst du zu dieser Stunde in den Apps, die du hineingelegt hast.</p><//>`;

/* ---------- Erst schätzen, dann sehen ---------- */
function Schaetzen({ B, fertig }) {
  const l = SCHAETZ.map((s) => [B.find((b) => s[0].test(b.id)), s]).filter((x) => x[0]).slice(0, 5), [v, sv] = useState(() => l.map(([, s]) => Math.round((s[2] + s[3]) / 2 / s[5]) * s[5]));
  return html`<${Karte} titel="Erst schätzen, dann sehen"><p>Bevor du die Ergebnisse siehst: Wie schätzt du dich ein? Der Unterschied zwischen Gefühl und Messung ist oft das Spannendste.</p>${l.map(([b, s], i) => html`<label class="feld" key=${b.id}><span>${s[1](b)}</span><div class="reihe eng"><input type="range" min=${s[2]} max=${s[3]} step=${s[5]} value=${v[i]} onInput=${(e) => sv(v.map((q, k) => (k === i ? +e.target.value : q)))} /><b class="wert_">${s[4](v[i])}</b></div></label>`)}<div class="reihe"><${Knopf} art="haupt-k" onClick=${() => fertig(Object.fromEntries(l.map(([b], i) => [b.id, v[i]])))}>Ergebnisse zeigen<//><${Knopf} art="still" onClick=${() => fertig(null)}>Überspringen<//></div><//>`;
}
function Fragebogen({ zu }) {
  const [a, sa] = useState([]), i = a.length; const wahl = async (n) => { const b = [...a, n]; sa(b); if (b.length < FRAGEN.length) return; const S = {}; FRAGEN.forEach(([k, r], j) => (S[k] ||= []).push(r > 0 ? b[j] : 6 - b[j])); await T.schreib({ ...(T.lies('selbst') || { id: 'selbst', sorte: 'selbst' }), merk: Object.fromEntries(Object.entries(S).map(([k, l]) => [k, l.reduce((x, y) => x + y, 0) / 4])), merkZeit: Date.now() }); zu(); toast('Gespeichert'); };
  if (i >= FRAGEN.length) return null; return html`<div class="fort"><i style=${`width:${(i / FRAGEN.length) * 100}%`}></i></div><p class="mittel" style="min-height:3.6em">${FRAGEN[i][2]}</p><div class="stapel eng-st">${['Stimmt gar nicht', 'Stimmt eher nicht', 'Teils, teils', 'Stimmt eher', 'Stimmt genau'].map((t, n) => html`<${Knopf} key=${`${i}-${n}`} onClick=${() => wahl(n + 1)}>${t}<//>`)}</div><div class="reihe zw"><span class="leise klein">Frage ${i + 1} von ${FRAGEN.length}</span>${i > 0 && html`<${Knopf} art="klein still" onClick=${() => sa(a.slice(0, -1))}>Zurück<//>`}</div>`;
}

/* ---------- Bericht ---------- */
const SICHER = { hoch: 'gut belegt', mittel: 'wahrscheinlich', niedrig: 'nur eine Vermutung' };
const BelegFenster = ({ b }) => html`${b.v && html`<p class="gross">${b.v}</p>`}<p>${b.x}</p>${b.ca && html`<p class="leise klein">Dieser Wert ist geschätzt.</p>`}`;
const Belege = ({ l, B }) => html`<div class="reihe belege">${l.map((k) => { const b = B[k]; return b && html`<button type="button" class="chip" key=${k} onClick=${() => (b.studie ? imTresor('Studie', StudieFenster, { p: { id: b.studie } }) : imTresor(b.t, BelegFenster, { p: { b } }))}>${b.studie ? `${STUDIEN[b.studie]?.a}, ${STUDIEN[b.studie]?.j}` : b.t}</button>`; })}</div>`;
const Aussage = ({ x, B }) => html`<div class="aussage"><h4>${x.t}</h4><p>${x.warum || x.plan}</p>${x.messen && html`<p class="leise">${x.messen}</p>`}${x.warum && html`<small class="leise">${SICHER[x.sicher]}</small>`}<${Belege} l=${x.belege} B=${B} /></div>`;
export const Bericht = ({ b }) => html`${b.satz && html`<h2 class="kernsatz">${b.satz}</h2>`}${b.hilfe && html`<div class="kikasten"><p><b>In deinen Texten steht etwas, das nach einer schweren Zeit klingt.</b></p><p>Das wertet diese Seite nicht aus. Sprich bitte mit jemandem, dem du vertraust. Die Telefonseelsorge erreichst du jederzeit und kostenlos unter <a href="tel:08001110111">0800 1110111</a>. Bei akuter Gefahr wähle 112.</p></div>`}
  <div class="btafel">${b.staerken.length > 0 && html`<section><h3>Was dich stark macht</h3>${b.staerken.map((x) => html`<${Aussage} x=${x} B=${b.belege} />`)}</section>`}${b.muster.length > 0 && html`<section><h3>Muster</h3>${b.muster.map((x) => html`<${Aussage} x=${x} B=${b.belege} />`)}</section>`}${b.widerspruch && html`<section><h3>Wo es nicht zusammenpasst</h3><${Aussage} x=${b.widerspruch} B=${b.belege} /></section>`}${b.versuch && html`<section><h3>Dein Versuch für 14 Tage</h3><${Aussage} x=${b.versuch} B=${b.belege} /></section>`}${b.fragen.length > 0 && html`<section><h3>Zum Nachdenken</h3><ul class="text">${b.fragen.map((x) => html`<li>${x}</li>`)}</ul></section>`}</div>
  <p class="leise klein">${b.fehlt} Geschrieben von ${b.wer} am ${fmt(iso(new Date(b.zeit)), { day: 'numeric', month: 'long' })}.${b.raus > 0 ? ` ${b.raus === 1 ? 'Eine Aussage' : `${b.raus} Aussagen`} ohne ausreichenden Beleg hat die Seite gestrichen.` : ''} Keine Diagnose und kein psychologischer Test.</p>`;
const Alte = () => html`<div class="stapel">${T.alle('bild').sort((a, b) => b.zeit - a.zeit).slice(1).map((b) => html`<details key=${b.id}><summary class="fett">${fmt(iso(new Date(b.zeit)), { day: 'numeric', month: 'long', year: 'numeric' })}</summary><${Bericht} b=${b} /></details>`)}</div>`;
function Bild({ B, Z, Q, arbeitet }) {
  const alt = T.alle('bild').sort((a, b) => b.zeit - a.zeit), b = alt[0], hatText = Q.some((q) => q.x), [l, sl] = useState(false), [f, sf] = useState(''), [mit, sm] = useState(b ? !!b.mitText : false), ctl = useRef(); useEffect(() => () => ctl.current?.abort(), []);
  const los = async () => { sf(''); sl(true); arbeitet(true); ctl.current = new AbortController(); try { const r = await schreibBericht({ B, Z: Z.l, texte: mit && hatText ? proben(Q) : '', frueher: b, signal: ctl.current.signal }); if (!T.istOffen()) return; await T.schreib({ id: uid(), sorte: 'bild', zeit: Date.now(), ...r }); for (const x of alt.slice(9)) T.weg(x.id); } catch (e) { if (T.istOffen()) sf(e?.msg || 'Das hat nicht geklappt.'); } finally { sl(false); arbeitet(false); } };
  return html`<${Karte} titel="Dein Bild" class="voll bildk" rechts=${alt.length > 1 && html`<${Knopf} art="klein still" onClick=${() => imTresor('Frühere Auswertungen', Alte, { class: 'breitf ich' })}>Frühere<//>`}>${l ? html`<p class="leise tipptipp">Die KI verbindet ${B.length} Befunde mit den Studien <span>·</span><span>·</span><span>·</span></p>` : b ? html`<${Bericht} b=${b} />` : html`<p>Die KI verbindet deine ${B.length} Befunde mit geprüften Studien und schreibt dir, was daran wirklich nur für dich gilt. Jede Aussage zeigt ihren Beleg.</p>`}
    ${f && html`<p class="rot">${f}</p>`}${!l && html`${hatText && html`<${Schalter} an=${mit} tun=${sm}>Auch Ausschnitte aus meinen eigenen Texten mitschicken<//>`}<div class="reihe"><${Knopf} art=${b ? '' : 'haupt-k'} i="sparkles" disabled=${!konto()} onClick=${los}>${b ? 'Neu auswerten' : 'Auswerten'}<//></div><p class="leise klein">${konto() ? `An ${claudeDa() ? 'Claude von Anthropic' : 'die KI in deinem Worker (Groq oder Cloudflare)'} gehen die Zahlen aus diesem Bereich${mit && hatText ? ' und Ausschnitte aus deinen Texten, Namen werden ersetzt' : ''}. Nicht verschickt werden Dateien und Nachrichten anderer. Diese Anbieter nutzen Eingaben laut ihren Bedingungen nicht zum Training.` : 'Melde dich an, damit die KI antworten kann.'}</p>`}<//>`;
}
function Fragen({ B, Z, Q }) {
  const [v, sv] = useState([]), [t, st] = useState(''), [l, sl] = useState(false), ctl = useRef(); useEffect(() => () => ctl.current?.abort(), []);
  const los = async (e, x = t) => { e?.preventDefault(); x = x.trim(); if (!x || l) return; const w = [...v, { role: 'user', content: x }]; st(''); sv([...w, { role: 'assistant', content: '' }]); sl(true); ctl.current = new AbortController(); const zeig = (c) => sv([...w, { role: 'assistant', content: c }]); try { const a = await frage(w.slice(-7), { B, Z: Z.l, texte: '', beiText: zeig, signal: ctl.current.signal }); zeig(a.text); } catch (y) { if (T.istOffen()) zeig(y?.msg || 'Das hat nicht geklappt.'); } sl(false); };
  return html`<${Karte} titel="Frag etwas über dich" class="voll">${v.length > 0 && html`<div class="gespraech">${v.map((m, i) => (m.role === 'user' ? html`<div class="ich" key=${i}>${m.content}</div>` : html`<div class="sie" key=${i}>${m.content ? html`<${Text} t=${m.content} />` : html`<p class="leise tipptipp"><span>·</span><span>·</span><span>·</span></p>`}</div>`))}</div>`}${!v.length && html`<div class="reihe">${['Wann arbeite ich am besten?', 'Was unterschätze ich an mir?', 'Was sollte ich zuerst ändern?'].map((x) => html`<button type="button" class="chip" key=${x} onClick=${() => los(null, x)}>${x}</button>`)}</div>`}<form class="reihe eng" onSubmit=${los}><input value=${t} onInput=${(e) => st(e.target.value)} placeholder="Deine Frage" aria-label="Deine Frage" /><button class="knopf haupt-k nur" aria-label="Fragen" disabled=${l || !t.trim() || !konto()}><${Icon} n="send" g=${20} /></button></form><p class="leise klein">Dieses Gespräch wird nicht gespeichert.</p><//>`;
}

/* ---------- Verwaltung ---------- */
const NeuesPw = ({ zu }) => { const [f, sf] = useState(''), [l, sl] = useState(false); return html`<form class="stapel" onSubmit=${async (e) => { e.preventDefault(); const { alt, neu, neu2 } = e.target; sf(''); if (neu.value !== neu2.value) return sf('Die beiden neuen Passwörter sind nicht gleich.'); sl(true); try { await T.passwortAendern(alt.value, neu.value); zu(); toast('Passwort geändert'); } catch (x) { sf(x.msg || 'Das hat nicht geklappt.'); sl(false); } }}><${Feld} name="Bisheriges Passwort"><input name="alt" type="password" required autocomplete="current-password" /><//><${Feld} name="Neues Passwort"><input name="neu" type="password" minlength="8" required autocomplete="new-password" /><//><${Feld} name="Neues Passwort wiederholen"><input name="neu2" type="password" required autocomplete="new-password" /><//>${f && html`<p class="rot">${f}</p>`}<button class="knopf haupt-k" disabled=${l}>Ändern</button></form>`; };
const zeitraum = (q) => [q.von && q.bis ? `${fmt(q.von, { month: 'short', year: 'numeric' })} bis ${fmt(q.bis, { month: 'short', year: 'numeric' })}` : q.bis && fmt(q.bis, { day: 'numeric', month: 'short', year: 'numeric' }), q.n > 1 && `${zahl(q.n)} Einträge`].filter(Boolean).join(', ');
function Quellen({ Q }) {
  const aus = [['Noten', liste('noten').length], ['Nächte und Körperwerte', liste('tag').length], ['Schachpartien', liste('partien').length], ['Übezeiten', liste('uebung').length], ['Trainings', liste('training').length]].filter((x) => x[1]);
  return html`<${Karte} titel="Deine Daten">${Q.length > 0 && html`<div class="liste">${Q.map((q) => html`<div class="zeile" key=${q.id}><div><b>${q.app === q.titel ? q.app : `${q.app}, ${q.titel}`}</b><small>${zeitraum(q)}</small></div><${Sicher} art="klein still" frage="Löschen?" aria-label="Löschen" tun=${() => T.weg(q.id)} /></div>`)}</div>`}${aus.length > 0 && html`<p class="leise klein">Aus Tagwerk kommt dazu: ${aus.map(([n, z]) => `${n} (${zahl(z)})`).join(', ')}.</p>`}${Q.length > 0 && html`<${Anleitung} />`}<div class="reihe"><${Knopf} art="klein" onClick=${() => imTresor('20 Fragen zu dir', Fragebogen)}>20 Fragen zu dir<//><${Knopf} art="klein" onClick=${() => imTresor('Passwort ändern', NeuesPw)}>Passwort ändern<//><${Sicher} art="klein still" frage="Wirklich alles?" tun=${T.allesLoeschen}>Alles löschen<//></div><//>`;
}

const Zu = () => html`<div class="reihe zw"><p class="leise klein">Sperrt sich, sobald du gehst.</p><${Knopf} art="klein" i="lock" onClick=${T.sperren}>Sperren<//></div>`;
function DeinBild({ kal, arbeitet }) {
  const Q = T.alle('quelle').sort((a, b) => b.zeit - a.zeit), S = T.lies('selbst') || {}, stand = Q.map((q) => q.id + q.zeit).join() + JSON.stringify(S), B = useMemo(() => befunde(Q, kal, S), [stand, !!kal.fer?.d]), Z = useMemo(() => zusammen(Q, kal), [stand, !!kal.fer?.d]), R = useMemo(() => raster(Q), [stand]);
  const kannSch = B.filter((b) => SCHAETZ.some((x) => x[0].test(b.id))).length, erst = S.schaetz === undefined && kannSch > 1, merke = (v) => T.schreib({ ...S, id: 'selbst', sorte: 'selbst', schaetz: v || {} });
  return html`${!Q.length && html`<${Zu} />`}
    <${Einwurf} Q=${Q} arbeitet=${arbeitet} />
    ${erst ? html`<${Schaetzen} key=${B.map((b) => b.id).join()} B=${B} fertig=${merke} />` : html`${B.length > 2 ? html`<${Bild} B=${B} Z=${Z} Q=${Q} arbeitet=${arbeitet} />` : html`<section class="karte"><p>Sobald genug Daten da sind, stehen hier Befunde und deine Auswertung. Ein Chat, ein paar Bildschirmfotos oder deine Noten reichen für den Anfang.</p></section>`}
      ${(B.length > 0 || R) && html`<div class="spalten">${R && html`<div><${Woche} h=${R} /></div>`}${Object.entries(GRUPPEN).map(([g, t]) => { const l = B.filter((b) => b.g === g); return l.length ? html`<div key=${g}><${Karte} titel=${t}><div>${l.map((b) => html`<${Befund} b=${b} key=${b.id} />`)}</div>${g === 'selbst' && !S.merk && html`<${Knopf} art="klein" onClick=${() => imTresor('20 Fragen zu dir', Fragebogen)}>20 Fragen zu dir<//>`}<//></div>` : null; })}${Z.n > 0 && html`<div><${Karte} titel="Was zusammenhängt">${Z.l.length ? html`<div class="stapel">${Z.l.slice(0, 6).map((x) => html`<div class="gfund" key=${x.t}><p>${x.t}</p><small class="leise">${x.sicher === 'deutlich' ? 'deutlich' : 'noch schwach'}, ${x.na} gegen ${x.nb} Tage</small></div>`)}</div>` : html`<p class="leise">${Z.n} Vergleiche gerechnet. Noch ist keiner deutlicher als Zufall.</p>`}<p class="leise klein">Ein Zusammenhang heißt nicht, dass das eine das andere verursacht.</p><//></div>`}</div>`}
      ${B.length > 2 && html`<${Fragen} B=${B} Z=${Z} Q=${Q} />`}`}
    <${Quellen} Q=${Q} />`;
}
const SEITEN = { '': Uebersicht, gesundheit: Gesundheit, mental: Mental, leistung: Leistung };
function Offen({ kal, u }) {
  const [stand, s] = useState(0), besch = useRef(0), arbeitet = (x) => { besch.current += x ? 1 : -1; }, [weg, sw] = useState(false);
  useEffect(() => { const f = () => s((x) => x + 1), ab = T.beiTresor(f), ab2 = beiAenderung(f); T.auffrischen(); return () => { ab(); ab2(); }; }, []);
  /* Nach einer Minute im Hintergrund oder zehn Minuten ohne Eingabe sperren, außer es wird gerade gerechnet */
  useEffect(() => { let seit = 0, letzte = Date.now(); const v = () => { if (document.hidden) { seit = Date.now(); sw(true); } else { if (seit && Date.now() - seit > PAUSE && besch.current <= 0) T.sperren(); seit = 0; sw(false); } }, e = () => { letzte = Date.now(); }, t = setInterval(() => { if (besch.current <= 0 && (Date.now() - letzte > RUHE || (seit && Date.now() - seit > PAUSE))) T.sperren(); }, 5000); document.addEventListener('visibilitychange', v); for (const x of ['pointerdown', 'keydown']) addEventListener(x, e); return () => { document.removeEventListener('visibilitychange', v); for (const x of ['pointerdown', 'keydown']) removeEventListener(x, e); clearInterval(t); }; }, []);
  const V = useVerlauf(); useEffect(nachrechnen, []);
  /* Der Rechner merkt sich jeden Tag, deshalb nur neu, wenn sich Daten ändern. Alle zehn Minuten wegen der Uhrzeit */
  const S = SEITEN[u], R = useMemo(() => rechner(kal, Object.fromEntries(T.alle('stimmung').map((b) => [b.tag, b])), V), [stand, kal.untis.d, kal.abos.d, kal.spiel.d, kal.fer.d, V.length, heute(), Math.floor(Date.now() / 6e5)]);
  return html`<div class=${cx('innen inhalt', weg && 'verdeckt')}>${S ? html`<${S} key=${u} R=${R} kal=${kal} /><${Zu} />` : html`<${DeinBild} kal=${kal} arbeitet=${arbeitet} />`}</div>`;
}
/* Erst nach dem Passwort sichtbar. Auf dem iPhone kurz, damit alle vier Reiter nebeneinander passen */
const reiter = () => [['', 'Übersicht'], ['gesundheit', 'Gesundheit'], ['mental', matchMedia('(min-width:500px)').matches ? 'Mentale Gesundheit' : 'Mental'], ['leistung', 'Leistung', [['leistung', 'Leistung'], ['bild', 'Dein Bild']]]];
export default function Ich({ u = '' }) {
  const kal = useKalender(), [, s] = useState(0); useEffect(() => { const ab = T.beiTresor(() => s((x) => x + 1)); return () => { ab(); T.sperren(); }; }, []);
  const v = SEITEN[u] || u === 'bild' ? u : '';
  return html`<${Kopf} b="ich" titel="Ich" u=${v} reiter=${T.istOffen() ? reiter() : null} />${T.istOffen() ? html`<${Offen} kal=${kal} u=${v} />` : html`<div class="innen inhalt"><${Sperre} /></div>`}${wert('spass', true) !== false && html`<${Zuhause} />`}`;
}
export { MERKMALE };
