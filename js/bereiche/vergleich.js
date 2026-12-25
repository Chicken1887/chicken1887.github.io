/* Können messen: eigene Klavieraufnahmen mit einer Vorlage vergleichen. Umfang, Harmonik, Melodik, Rhythmik in Prozent.
   Vorlage: freie Aufnahme von Wikimedia Commons, eigene Audiodatei (z. B. von IMSLP) oder MIDI-Datei. YouTube gibt den Ton
   nicht heraus (auch die Nutzungsregeln verbieten es), dort kann man nur daneben anhören. Gespeichert werden nur erkannte Töne, kein Ton */
import { html, Icon, Knopf, Karte, Feld, Wahl, Segment, Sicher, Haken, Ring, Linie, toast, cx, pl, zahl, waehlen, useState, useEffect, useRef } from '../kern/ui.js';
import { liste, hole, setze, aendere, loesche, uid } from '../kern/store.js';
import { entferne } from '../kern/weg.js';
import { heute, fmt } from '../kern/zeit.js';
import { konto } from '../kern/konto.js';
import { wach } from '../kern/stoppuhr.js';
import { json } from '../kern/quellen.js';
import { spiele, useSpieler } from '../kern/spieler.js';
import { DE, DEKREUZ } from '../kern/ton.js';
import { KiHilfe } from '../assistent.js';
import { vergleiche, gesamt, befund, midiLesen, packen, auspacken, zeit } from '../kern/vergleich.js';
import { imslpSuche } from './blaetter.js';
import { Player, ytId } from './video.js';
const MAXSEK = 600, AUDIO = 'audio/*,video/mp4,.m4a,.mp3,.wav,.ogg,.flac', gehe = (...a) => globalThis.tagwerk.gehe(...a);
const TEILE = [['har', 'Harmonik', 'Akkorde und Bässe'], ['mel', 'Melodik', 'Töne der Melodie'], ['rhy', 'Rhythmik', 'gleichmäßig, ohne Stocken']];
const proben = (id) => liste('proben').filter((p) => p.stueck === id).sort((a, b) => a.zeit - b.zeit);
const toeneVon = (id) => auspacken(hole('dateien', id)?.d);

/* ---------- Auswerten ---------- */
async function hoere(blob, sag) { const g = await import('../kern/gehoert.js'); const N = g.sauber(await g.toene(blob, sag, MAXSEK)); if (N.length < 8) throw { msg: 'Es waren kaum Töne zu erkennen. Ist es eine Klavieraufnahme und laut genug?' }; return N; }
const ERG = (v) => ({ k: v.k, m: v.m, h: v.h, r: v.r, uz: v.u, har: v.har, mel: v.mel, rhy: v.rhy, tempo: v.tempo, stocker: v.stocker, falsch: v.falsch, umfang: v.umfang, fehler: '' });
const LEER = { k: [], m: [], h: [], r: [], uz: [], har: null, mel: null, rhy: null, tempo: null, stocker: [], falsch: [], umfang: null };
function bewerte(p, ref) { try { return ERG(vergleiche(ref, toeneVon(p.toene))); } catch (e) { return { ...LEER, fehler: e?.msg || 'Ließ sich nicht vergleichen.' }; } }
/* Neue Vorlage: Töne ablegen und alle bisherigen Aufnahmen neu bewerten */
async function setzeVorlage(s, N, info) {
  const alt = hole('stuecke', s.id)?.vorlage, d = setze('dateien', { n: `Vorlage ${s.t}`, typ: 'toene', d: packen(N) }); let r; try { r = vergleiche(N, N); } catch (e) { loesche('dateien', d.id); throw e; }
  aendere('stuecke', s.id, { vorlage: { ...info, toene: d.id, n: r.n, dauer: r.dauer, leer: r.leer } }); if (alt?.toene) loesche('dateien', alt.toene);
  for (const p of proben(s.id)) aendere('proben', p.id, bewerte(p, N));
}

/* ---------- Freie Aufnahmen bei Wikimedia Commons ---------- */
export function commonsTon(j) {
  if (j.error) throw { msg: 'Wikimedia ist gerade überlastet. Versuch es gleich noch einmal.' };
  return Object.values(j.query?.pages || {}).sort((a, b) => a.index - b.index).map((p) => { const i = p.videoinfo?.[0] || {}, m = (i.derivatives || []).find((d) => /mpeg|mp3/.test(d.type || '')); return { id: String(p.pageid), t: p.title.replace(/^(File|Datei):/, '').replace(/\.\w{2,4}$/, '').replace(/_/g, ' '), url: m?.src || (i.url || '').split('?')[0], seite: i.descriptionurl, dauer: i.duration || 0, recht: i.extmetadata?.LicenseShortName?.value || '' }; }).filter((x) => x.url && x.dauer >= 15 && x.dauer <= 1500);
}
const commonsSuche = async (q) => commonsTon(await json(`https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(q + ' filetype:audio')}&gsrnamespace=6&gsrlimit=20&prop=videoinfo&viprop=url|size|mime|derivatives|extmetadata&viextmetadatafilter=LicenseShortName&format=json&origin=*`));
const suchwort = (s) => `${(s.wer || '').trim().split(' ').at(-1)} ${s.t}`.replace(/[„“"()]/g, ' ').replace(/\s+/g, ' ').trim();

function Frei({ s, nimm }) {
  const [q, sq] = useState(suchwort(s)), [l, sl] = useState(null), [a, sa] = useState(false), sp = useSpieler();
  const such = async (e) => { e?.preventDefault(); if (!q.trim()) return; sa(true); try { let r = await commonsSuche(q); if (!r.length && q !== s.t) r = await commonsSuche(s.t); sl(r); } catch (x) { sl(null); toast(x?.msg || 'Wikimedia ist gerade nicht erreichbar.', { art: 'warn' }); } sa(false); };
  useEffect(() => { such(); }, []);
  return html`<form class="reihe eng" onSubmit=${such}><input type="search" aria-label="Freie Aufnahme suchen" value=${q} onInput=${(e) => sq(e.target.value)} /><button class="knopf haupt-k" disabled=${a}>${a ? 'Sucht …' : 'Suchen'}</button></form>
    ${l && html`<div class="liste">${l.map((x) => { const an = sp?.url === x.url && sp.zustand === 'an'; return html`<div class="zeile" key=${x.id}><button type="button" class="spk" aria-label=${`${x.t} ${an ? 'anhalten' : 'anhören'}`} onClick=${() => spiele({ url: x.url, n: x.t, wer: 'Wikimedia Commons' })}><${Icon} n=${an ? 'pause' : 'play'} /></button><div><b>${x.t}</b><small>${zeit(x.dauer)}${x.recht ? `, ${x.recht}` : ''}</small></div><${Knopf} art="klein" onClick=${() => nimm(async (sag) => { let r; try { r = await fetch(x.url, { signal: AbortSignal.timeout(90000) }); } catch { throw { msg: 'Die Aufnahme ließ sich nicht laden.' }; } if (!r.ok) throw { msg: 'Die Aufnahme ließ sich nicht laden.' }; return [await hoere(await r.blob(), sag), { t: x.t, art: 'Wikimedia Commons', seite: x.seite, recht: x.recht }]; })}>Nehmen<//></div>`; })}</div>`}
    ${l && !l.length && html`<p class="leise">Keine freie Aufnahme gefunden. Versuch den Originaltitel, zum Beispiel „Clair de lune“, oder nimm eine eigene Datei.</p>`}
    <p class="leise klein">Hör kurz hinein: Es sollte nur Klavier sein, kein Orchester und keine Bearbeitung.</p>`;
}
function Imslp({ s, datei }) {
  const [l, sl] = useState(null), [f, sf] = useState(''), q = suchwort(s);
  useEffect(() => { if (konto()) imslpSuche(q).then(sl).catch((e) => sf(e?.msg || 'IMSLP antwortet gerade nicht.')); }, []);
  return html`<ol class="text"><li>Öffne das Stück bei IMSLP und geh auf „Recordings“ oder „Performances“.</li><li>Lade dort eine Klavieraufnahme als MP3 herunter.</li><li>Komm zurück und wähle die Datei hier aus.</li></ol>
    ${l?.length > 0 && html`<div class="liste">${l.slice(0, 5).map((x) => html`<a class="zeile" key=${x.id} target="_blank" rel="noopener" href=${`https://imslp.org/wiki/${encodeURIComponent(x.id.replace(/ /g, '_'))}`}><${Icon} n="external-link" /><div><b>${x.t}</b><small>${x.wer}</small></div></a>`)}</div>`}${f && html`<p class="leise">${f}</p>`}
    <div class="reihe"><a class="knopf" target="_blank" rel="noopener" href=${`https://imslp.org/index.php?title=Special:Search&search=${encodeURIComponent(q)}`}><${Icon} n="search" g=${20} /><span>Bei IMSLP suchen</span></a><${Knopf} art="haupt-k" i="upload" onClick=${() => datei('IMSLP')}>Datei wählen<//></div><p class="leise klein">IMSLP erlaubt Webseiten nicht, die Dateien direkt zu laden. Deshalb dieser Umweg.</p>`;
}
function Yt({ s }) {
  const [t, st] = useState(s.link || ''), id = ytId(t);
  return html`<p>YouTube gibt den Ton nicht an andere Webseiten weiter, und seine Regeln verbieten das Auslesen. Messen kann die Seite damit nicht. Zum Anhören neben deiner Aufnahme geht es.</p><${Feld} name="YouTube-Link"><input value=${t} placeholder="https://youtu.be/…" onInput=${(e) => st(e.target.value)} onChange=${(e) => aendere('stuecke', s.id, { link: e.target.value.trim() })} /><//>${id && html`<${Player} id=${id} />`}`;
}
function Vorlage({ s, sperre, arbeite }) {
  const v = s.vorlage, [auf, sa] = useState(false), [w, sw] = useState('frei'), offen = !v || auf;
  const nimm = (f) => arbeite('Vorlage', async (sag) => { const [N, info] = await f(sag); await setzeVorlage(s, N, info); sa(false); toast('Vorlage gespeichert'); });
  const datei = async (art = 'Eigene Datei') => { const [f] = await waehlen(AUDIO + ',.mid,.midi'); if (f) nimm(async (sag) => (/\.midi?$/i.test(f.name) ? [midiLesen(new Uint8Array(await f.arrayBuffer())), { t: f.name, art: 'MIDI-Datei' }] : [await hoere(f, sag), { t: f.name, art }])); };
  return html`<${Karte} titel="Vorlage" i="music" rechts=${v && html`<div class="reihe eng"><${Knopf} art="klein still" onClick=${() => sa(!auf)}>${auf ? 'Abbrechen' : 'Ändern'}<//><${Sicher} art="klein still" frage="Löschen?" aria-label="Vorlage löschen" tun=${() => entferne([['dateien', v.toene]], 'Vorlage', [['stuecke', s.id, { vorlage: null }]])} /></div>`}>
    ${v && html`<div><b>${v.t}</b><p class="leise klein">${v.art}, ${zeit(v.dauer)}${v.recht ? `, ${v.recht}` : ''}${v.seite ? html`, <a href=${v.seite} target="_blank" rel="noopener">Quelle</a>` : ''}</p></div>`}
    ${offen && html`<fieldset class="ohne stapel" disabled=${sperre}>${!v && html`<p>Mit dieser Aufnahme wird dein Spiel verglichen.</p>`}<${Segment} name="Woher" wert=${w} tun=${sw} optionen=${[['frei', 'Freie Aufnahme'], ['imslp', 'IMSLP'], ['yt', 'YouTube'], ['datei', 'Datei']]} />
      ${w === 'frei' ? html`<${Frei} key=${s.id} s=${s} nimm=${nimm} />` : w === 'imslp' ? html`<${Imslp} key=${s.id} s=${s} datei=${datei} />` : w === 'yt' ? html`<${Yt} key=${s.id} s=${s} />` : html`<p>Eine Audiodatei oder am genauesten eine MIDI-Datei, denn darin stehen die Noten fehlerfrei.</p><${Knopf} art="haupt-k" i="upload" onClick=${() => datei()}>Datei wählen<//>`}</fieldset>`}<//>`;
}

/* ---------- Eigene Aufnahmen ---------- */
function Aufnehmen({ sperre, fertig }) {
  const [an, sa] = useState(false), [sek, ss] = useState(0), R = useRef({}); useEffect(() => () => { R.current.weg = 1; if (R.current.m?.state === 'recording') R.current.m.stop(); }, []);
  const los = async () => {
    if (an) return R.current.m.stop();
    try { const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); if (R.current.weg) return s.getTracks().forEach((x) => x.stop()); const m = new MediaRecorder(s), d = [], t0 = Date.now(), t = setInterval(() => { const q = Math.floor((Date.now() - t0) / 1000); ss(q); if (q >= MAXSEK) m.stop(); }, 500);
      m.ondataavailable = (e) => e.data.size && d.push(e.data); m.onstop = () => { clearInterval(t); wach(false); s.getTracks().forEach((x) => x.stop()); if (R.current.weg) return; sa(false); fertig(new File(d, `Aufnahme ${new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}`, { type: m.mimeType })); }; R.current.m = m; m.start(1000); wach(true); ss(0); sa(true);
    } catch { toast('Das Mikrofon ist nicht erlaubt. Gib es in den Einstellungen des Browsers für diese Seite frei.', { art: 'warn', ms: 7000 }); }
  };
  return html`<${Knopf} art=${an ? 'rot' : ''} i=${an ? 'square' : 'mic'} disabled=${sperre && !an} onClick=${los}>${an ? `Fertig, ${zeit(sek)}` : 'Aufnehmen'}<//>`;
}
function Meine({ s, P, sperre, arbeite }) {
  const rein = (L) => L.length && arbeite('Aufnahme', async (sag, nenne) => {
    const ref = s.vorlage && toeneVon(s.vorlage.toene); let gut = 0; const schlecht = [];
    for (const [i, f] of L.entries()) { nenne(L.length > 1 ? `Aufnahme ${i + 1} von ${L.length}` : 'Aufnahme'); try { const N = await hoere(f, sag), d = setze('dateien', { n: f.name, typ: 'toene', d: packen(N) }), p = { id: uid(), stueck: s.id, n: f.name.replace(/\.\w{2,4}$/, ''), tag: heute(), zeit: Date.now(), dauer: Math.round(N.at(-1).t + 1), toene: d.id, an: true }; setze('proben', { ...p, ...(ref?.length ? bewerte(p, ref) : LEER) }); gut++; } catch (e) { schlecht.push(`${f.name}: ${e?.msg || 'ließ sich nicht lesen'}`); } }
    if (schlecht.length) toast(schlecht[0] + (schlecht.length > 1 ? ` und ${schlecht.length - 1} weitere` : ''), { art: 'warn', ms: 8000 }); else toast(`${pl(gut, 'Aufnahme', 'Aufnahmen')} ausgewertet`);
  });
  return html`<${Karte} titel="Deine Aufnahmen" i="mic"><div class="reihe"><${Knopf} art="haupt-k" i="upload" disabled=${sperre} onClick=${async () => rein(await waehlen(AUDIO, true))}>Dateien wählen<//><${Aufnehmen} sperre=${sperre} fertig=${(f) => rein([f])} /></div>
    ${P.length ? html`<div class="liste">${[...P].reverse().map((p) => html`<div class="zeile" key=${p.id}><${Haken} an=${p.an} name=${`${p.n} zählt mit`} tun=${(an) => aendere('proben', p.id, { an })} /><div><b>${p.n}</b><small>${fmt(p.tag, { day: 'numeric', month: 'short' })}, ${zeit(p.dauer)}${p.umfang === null || p.umfang === undefined ? '' : `, Stück ${p.umfang} %, H ${p.har ?? '–'}, M ${p.mel ?? '–'}, R ${p.rhy ?? '–'}`}</small>${p.fehler && html`<small class="warnt">${p.fehler}</small>`}</div><${Sicher} art="klein still" frage="Weg?" aria-label="Löschen" tun=${() => entferne([['proben', p.id]], 'Aufnahme')} /></div>`)}</div><p class="leise klein">Aufnahmen mit Haken zählen in den Durchschnitt.</p>` : html`<p class="leise">Du kannst mehrere Dateien auf einmal wählen, auch nur einen Teil des Stücks. Je mehr Aufnahmen, desto verlässlicher der Durchschnitt.</p>`}
    <p class="leise klein">Der Ton bleibt auf deinem Gerät. Gespeichert werden nur die erkannten Noten. Höchstens 10 Minuten pro Aufnahme.</p><//>`;
}

/* ---------- Ergebnis ---------- */
const farbe = (w) => (w === null || w === undefined ? 'var(--rand)' : w >= 80 ? 'var(--gut)' : w >= 55 ? 'var(--warn)' : 'var(--rot)');
function Ergebnis({ s, L }) {
  const V = s.vorlage, G = gesamt(L, V.leer), [k, sk] = useState(null), R = G.reihe, t = (i) => zeit((V.dauer * i) / V.n), ton = (m) => (/b|F$|Dm|Gm|Cm|Fm/.test(s.ton || '') ? DE : DEKREUZ)[m % 12] + (m < 55 ? ' im Bass' : ''), B = befund(L, V, ton), schon = new Set((s.stellen || []).map((x) => x.t)), Z = (x) => (x === null || x === undefined ? '–' : `${Math.round(x)} %`);
  return html`<${Karte} titel="So gut kannst du es" i="target" class="farbig"><div class="koennen"><${Ring} w=${G.umfang / 100} g=${148} d=${14}><b class="gross">${G.umfang} %</b><span>des Stücks</span><//><div class="stapel eng">${TEILE.map(([f, n, x]) => html`<div key=${f}><div class="reihe zw"><b>${n}</b><b>${Z(G[f])}</b></div><div class="fort"><i style=${`width:${G[f] || 0}%`}></i></div><small class="leise">${G[f] === null && f === 'har' ? 'Die Vorlage hat keine Begleitung' : x}</small></div>`)}</div></div>
    <p class="leise klein">${L.length > 1 ? `Durchschnitt aus ${L.length} Aufnahmen. ` : 'Eine Aufnahme. '}Harmonik, Melodik und Rhythmik gelten für die Teile, die du gespielt hast.</p>
    <div class="abschnitte" role="group" aria-label="Abschnitte des Stücks">${Array.from({ length: V.n }, (_, i) => html`<button type="button" key=${i} aria-pressed=${k === i} aria-label=${`${t(i)} bis ${t(i + 1)}: ${V.leer[i] ? 'Pause' : Z(R.k[i])}`} style=${`--h:${V.leer[i] ? 6 : Math.max(10, R.k[i] ?? 10)}%;--f:${V.leer[i] ? 'var(--rand)' : farbe(R.k[i])}`} onClick=${() => sk(k === i ? null : i)}><i></i></button>`)}</div><div class="reihe zw leise klein"><span>0:00</span><span>${k === null ? 'Tippe auf einen Abschnitt' : ''}</span><span>${zeit(V.dauer)}</span></div>
    ${k !== null && html`<p><b>${t(k)} bis ${t(k + 1)}</b>: ${V.leer[k] ? 'Pause in der Vorlage' : R.k[k] === null ? 'noch nicht aufgenommen' : `Töne ${Z(R.k[k])}, Harmonik ${Z(R.h[k])}, Melodik ${Z(R.m[k])}, Rhythmik ${Z(R.r[k])}`}</p>`}<//>
    <${Karte} titel="Daran arbeiten" i="list-checks">${B.length ? html`<div class="liste">${B.map((b) => html`<div class="zeile" key=${b.titel}><${Icon} n=${{ stelle: 'target', stocken: 'pause', ton: 'music', tempo: 'timer', fehlt: 'mic' }[b.art]} /><div><b>${b.titel}</b><small>${b.text}</small></div>${b.stelle && html`<${Knopf} art="nur klein still" i=${schon.has(b.stelle) ? 'check' : 'plus'} disabled=${schon.has(b.stelle)} aria-label="Als schwere Stelle merken" onClick=${() => { aendere('stuecke', s.id, { stellen: [...(s.stellen || []), { id: uid(), t: b.stelle }] }); toast('Bei den schweren Stellen gemerkt'); }} />`}</div>`)}</div><p class="leise klein">Zeiten ohne Zusatz gelten für die Vorlage. Mit Plus merkst du eine Stelle beim Üben vor.</p>` : html`<p>Keine auffällige Schwachstelle. Nimm dir jetzt Tempo, Lautstärke und Ausdruck vor, die misst die Seite nicht.</p>`}
      <${KiHilfe} knopf="Übeplan aus dem Ergebnis" frage=${() => `Ich übe am Klavier „${s.t}“${s.wer ? ` von ${s.wer}` : ''}. Messung: ${G.umfang} % des Stücks, Harmonik ${Z(G.har)}, Melodik ${Z(G.mel)}, Rhythmik ${Z(G.rhy)}. Auffällig: ${B.slice(0, 4).map((b) => b.titel).join('; ') || 'nichts'}. Mach daraus einen Übeplan für 20 Minuten mit konkreten Methoden, höchstens 6 Punkte. Erfinde keine Taktzahlen.`.slice(0, 940)} /><//>
    ${L.length > 1 && html`<${Karte} titel="Verlauf" i="trending-up"><${Linie} reihen=${[{ n: 'Stück', p: L.map((p) => [p.tag, p.umfang]) }, { n: 'Schnitt aus H, M, R', p: L.map((p) => { const w = [p.har, p.mel, p.rhy].filter((x) => x !== null); return [p.tag, w.length ? w.reduce((a, b) => a + b) / w.length : null]; }), strich: '5 4' }]} von=${0} bis=${100} x=${(d) => fmt(d, { day: 'numeric', month: 'numeric' })} fmtY=${(v) => `${zahl(v)} %`} /><//>`}`;
}
function NeuesStueck({ fertig }) {
  const [t, st] = useState(''), [w, sw] = useState('');
  return html`<form class="formular" onSubmit=${(e) => { e.preventDefault(); if (t.trim()) fertig(setze('stuecke', { t: t.trim(), wer: w.trim(), status: 'arbeit', tempo: '', zielTempo: '', stellen: [], ziel: '', notiz: '', link: '' }).id); }}><${Feld} name="Name des Stücks"><input value=${t} placeholder="z. B. Für Elise" onInput=${(e) => st(e.target.value)} /><//><${Feld} name="Komponist"><input value=${w} placeholder="z. B. Ludwig van Beethoven" onInput=${(e) => sw(e.target.value)} /><//><button class="knopf haupt-k" disabled=${!t.trim()}><span>Anlegen</span></button></form>`;
}
export default function Vergleich({ r }) {
  const S = liste('stuecke').sort((a, b) => a.t.localeCompare(b.t, 'de')), s = hole('stuecke', r) || (r === 'neu' ? null : S.find((x) => x.vorlage) || S.find((x) => x.status === 'arbeit') || S[0]), P = s ? proben(s.id) : [], L = P.filter((p) => p.an && p.umfang !== null && p.umfang !== undefined && !p.fehler), [a, sa] = useState(null), da = useRef(true);
  useEffect(() => () => { da.current = false; }, []);
  const arbeite = async (was, f) => { if (a) return; const setz = (x) => da.current && sa((y) => ({ ...y, ...x })); sa({ was, p: 0 }); wach(true); try { await f((p) => setz({ p }), (w) => setz({ was: w, p: 0 })); } catch (e) { toast(e?.msg || 'Das ließ sich nicht auswerten.', { art: 'warn', ms: 8000 }); } wach(false); if (da.current) sa(null); };
  return html`<div class="stapel"><${Karte} titel="Können messen" i="piano">${S.length > 0 && html`<${Wahl} aria-label="Stück" disabled=${!!a} value=${s ? s.id : 'neu'} onChange=${(e) => gehe('musik', 'vergleich', e.target.value)} optionen=${[...S.map((x) => [x.id, x.wer ? `${x.t}, ${x.wer}` : x.t]), ['neu', 'Neues Stück …']]} />`}${!s && html`<${NeuesStueck} fertig=${(id) => gehe('musik', 'vergleich', id)} />`}
      ${a && html`<div role="status"><p class="mittel">${a.was}: ${a.p ? `hört zu, ${Math.round(a.p * 100)} %` : 'wird geladen …'}</p><div class="fort"><i style=${`width:${a.p * 100}%`}></i></div><p class="leise klein">Dauert höchstens etwa so lang wie die Aufnahme, auf neuen Geräten kürzer. Lass die Seite so lange offen.</p></div>`}<//>
    ${s && html`${s.vorlage && L.length > 0 && html`<${Ergebnis} key=${'e' + s.id} s=${s} L=${L} />`}<div class="raster" key=${s.id}><${Vorlage} s=${s} sperre=${!!a} arbeite=${arbeite} /><${Meine} s=${s} P=${P} sperre=${!!a} arbeite=${arbeite} /></div>
      ${!s.vorlage && P.length > 0 && html`<p class="leise">Wähle noch eine Vorlage, dann werden deine Aufnahmen bewertet.</p>`}
      <${Karte} titel="Wie genau ist das?" i="lightbulb"><ul class="text"><li>Die Seite erkennt die Töne beider Aufnahmen und vergleicht sie. Beide Erkennungen machen Fehler, deshalb sind die Werte Schätzungen.</li><li>Aussagekräftiger als eine einzelne Zahl sind der Durchschnitt und der Verlauf.</li><li>Lautstärke, Anschlag, Pedal und Ausdruck werden nicht bewertet, ein langsameres Tempo kostet keine Punkte.</li><li>Am besten klappt es mit wenig Pedal und dem Gerät ein bis zwei Meter neben dem Klavier.</li></ul><//>`}</div>`;
}
