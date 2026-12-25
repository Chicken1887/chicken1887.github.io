/* Stücke erfassen: Sammel-PDF oder Bilder einlesen, in Stücke trennen und digitalisieren, oder Gespieltes aufschreiben. Läuft auf dem Gerät und endet beim Komponieren */
import { html, Knopf, Feld, Wahl, Schalter, dialog, toast, cx, pl, waehlen, useState, useEffect, useRef } from '../kern/ui.js';
import { setze, uid } from '../kern/store.js';
import { konto } from '../kern/konto.js';
import { kiJson } from '../kern/ki.js';
import { leser, leserWeg, quelle, seite, streifen, anfaenge, stuecke, schneide } from '../kern/notenpdf.js';
import { abcjs, zuAbc, TONARTEN } from './noten.js';
import { ablegen } from './blaetter.js';
const TAKTE = ['4/4', '3/4', '2/4', '6/8', '3/8', '5/4', '9/8', '12/8'];
const oeffne = (l, art, e, t) => globalThis.tagwerk.gehe('musik', 'noten', setze('lieder', { id: uid(), t, wer: '', ton: l.ton, takt: l.takt, tempo: l.tempo, akk: {}, stimmen: l.stimmen, quelle: { art, wert: e.wert, g: e.g } }).id);
export const Einschaetzung = ({ e, art }) => html`<div class="genau"><div class=${cx('genauz', e.wert >= 7 ? 'gut' : e.wert >= 4 ? 'mittelm' : 'schwach')}><b>${e.wert}</b><small>von 10</small></div><div><b>${e.wert >= 8 ? 'Wahrscheinlich ziemlich genau' : e.wert >= 6 ? 'Gute Grundlage, einzelne Fehler' : e.wert >= 4 ? 'Einiges musst du nachbessern' : 'Eher ein grober Entwurf'}</b><small>${e.g.join(', ')}. Geschätzt aus ${art === 'bild' ? 'Taktsummen und Schärfe der Noten' : 'Klarheit der Töne und Gleichmaß des Rhythmus'}, vergleiche mit dem Original.</small></div></div>`;
function Vorschau({ l }) {
  const r = useRef(); useEffect(() => { let da = true; abcjs().then((A) => da && r.current && A.renderAbc(r.current, zuAbc({ ...l, t: '', wer: '' }, { proZeile: r.current.clientWidth > 560 ? 4 : 2 }).abc.replace(/^Q:.*\n/m, ''), { responsive: 'resize', staffwidth: Math.max(300, r.current.clientWidth - 8), paddingtop: 0, paddingbottom: 0, paddingleft: 0, paddingright: 0, add_classes: true })).catch(() => {}); return () => { da = false; }; }, [l]);
  return html`<div class="noten vorsch" ref=${r}></div>`;
}

/* ---------- PDF und Bilder ---------- */
const MAXS = 150;
export const notenScan = (stueck) => dialog('Noten einlesen', Einlesen, { class: 'breitf musik', fest: true, p: { stueck: typeof stueck === 'string' ? stueck : '' } });
/* Titel aus Seitenbildern liest nur eine KI mit Augen. Sie bekommt dafür den Streifen über dem ersten System */
async function titelLesen(L, abbruch) {
  for (let i = 0; i < L.length; i += 4) {
    const T = L.slice(i, i + 4); if (abbruch()) return;
    const { json } = await kiJson(`Du siehst ${T.length} Ausschnitte aus einem Notenbuch, jeweils über dem Anfang einer Notenzeile. Lies für jeden Ausschnitt den Titel des Stücks und den Komponisten genau so ab, wie sie dort stehen. Tempoangaben, Seitenzahlen, Verlag und Liedtext sind kein Titel. Steht nichts da, lass den Text leer. Erfinde nichts.\nForm: {"stuecke":[{"titel":"","komponist":""}]} mit genau ${T.length} Einträgen in der Reihenfolge der Bilder.`, { bilder: T.map((x) => x.bild), max: 700, form: (j) => Array.isArray(j.stuecke) && j.stuecke.length === T.length });
    T.forEach((x, k) => { x.titel = String(json.stuecke[k]?.titel || '').trim().slice(0, 90); x.wer = String(json.stuecke[k]?.komponist || '').trim().slice(0, 60); });
  }
}
function Einlesen({ zu, stueck }) {
  const [z, sz] = useState(null), [D, sd] = useState(null), [mitKi, sk] = useState(true), [ueben, su] = useState(false), R = useRef({ weg: false }); useEffect(() => () => { R.current.weg = true; leserWeg(); }, []); const weg = () => R.current.weg;
  /* Aus den Systemen die Stücke bilden. Unveränderte Stücke behalten Titel und Noten */
  const bilden = async (Q, S, A, alt = []) => {
    const g = await import('../kern/gehoert.js'), O = stuecke(A), aus = [];
    for (const [i, o] of O.entries()) {
      const da = alt.find((x) => x.sys.join() === o.sys.join()), vor = alt.find((x) => x.sys[0] === o.sys[0]); if (da) { aus.push(da); continue; }
      sz({ t: `Schreibt die Noten auf: Stück ${i + 1} von ${O.length}`, p: 0.8 + (0.2 * i) / O.length }); let l = null; try { l = await leser({ art: 'zusammen', teile: o.teile }); } catch {} if (weg()) return;
      const [s, a, b] = o.teile[0], I = S[s].info; let bild = vor?.bild; if (!bild) { const { c } = await seite(Q[s], 1500); bild = streifen(c, a ? I[a - 1].y1 + 0.006 : Math.max(0, Math.min(I[0].y0 - 0.16, 0.03)), I[Math.min(b - 1, a + 1)].y1 + 0.02, 760); }
      aus.push({ ...o, titel: vor?.titel ?? o.titel, wer: vor?.wer ?? o.wer, an: vor?.an ?? true, l: l && { ...l, takte: undefined }, e: l && g.noteFuer(l.mess), bild });
    }
    if (!weg()) { sd({ Q, S, A, O: aus }); sz(null); }
  };
  const los = async () => {
    const d = await waehlen('application/pdf,.pdf,image/*', true); if (!d.length) return;
    try {
      sz({ t: 'Öffnet die Datei …', p: 0 }); const Q = await quelle(d); if (Q.length > MAXS) throw { msg: `Das sind ${Q.length} Seiten. Höchstens ${MAXS} auf einmal, teile die PDF vorher auf.` }; const S = [];
      for (const [i, q] of Q.entries()) { sz({ t: Q.length > 1 ? `Liest Seite ${i + 1} von ${Q.length}` : 'Liest die Noten', p: (0.75 * i) / Q.length }); const s = await seite(q), info = await leser({ art: 'lesen', seite: i, bild: s.bild() }); if (weg()) return; S.push({ text: s.text, lese: q.lese || [], info: info || [] }); s.c.width = 0; }
      const A = anfaenge(S); if (!A.length) throw { msg: 'Ich habe keine Notenzeilen gefunden. Es braucht gedruckte Noten mit fünf durchgehenden Linien, möglichst gerade und scharf.' };
      const L = A.map((g, i) => ({ g, i })).filter(({ g }) => (g.start && !g.titel) || (!g.start && g.punkte >= 2 && g.unsicher && g.text >= 4));
      if (mitKi && konto() && L.length) try { sz({ t: 'Liest die Titel …', p: 0.77 }); for (const x of L.slice(0, 40)) { const { c } = await seite(Q[x.g.s], 1500); x.bild = streifen(c, Math.max(x.g.von, x.g.y0 - 0.22), x.g.y0 + 0.01, 900); } await titelLesen(L.slice(0, 40), weg); for (const x of L) if (x.titel) { if (!x.g.start) x.g.start = true; x.g.titel = x.titel; x.g.wer = x.wer; } } catch (e) { toast('Die Titel konnte die KI gerade nicht lesen. Du kannst sie eintippen.', { art: 'warn', ms: 6000 }); }
      if (!weg()) await bilden(Q, S, A);
    } catch (x) { if (!weg()) { toast(x?.msg || 'Die Datei ließ sich nicht lesen.', { art: 'warn', ms: 7000 }); sz(null); } }
  };
  const O = D?.O || [], set = (i, t) => sd({ ...D, O: O.map((o, k) => (k === i ? { ...o, ...t } : o)) }), neuT = async (f) => { f(D.A); await bilden(D.Q, D.S, D.A, O); }, W = O.filter((o) => o.an);
  const trenne = async (o) => { const { Q, S, A } = D, B = []; for (const i of o.sys.slice(1, 41)) { const g = A[i], { c } = await seite(Q[g.s], 1000); B.push([i, streifen(c, Math.max(0, g.von + 0.004), g.y1 + 0.01, 560), g]); } const i = await dialog('Wo beginnt das neue Stück?', ({ zu: z2 }) => html`<div class="stapel">${B.map(([k, u, g]) => html`<button type="button" class="trennz" key=${k} onClick=${() => z2(k)}><small>Seite ${g.s + 1}</small><img src=${u} alt=${`Notenzeile auf Seite ${g.s + 1}`} /></button>`)}</div>`, { class: 'breitf musik' }); if (i) neuT((X) => { X[i].start = true; X[i].titel ||= ''; X[i].wer ||= ''; }); };
  const sichern = async () => {
    const samml = D.Q[0].datei.name.replace(/\.[a-z]+$/i, '').replace(/_/g, ' '), ids = []; let gross = 0;
    try {
      for (const [i, o] of W.entries()) {
        sz({ t: `Speichert ${i + 1} von ${W.length}`, p: i / W.length }); const t = o.titel.trim() || (O.length > 1 ? `${samml}, Stück ${O.indexOf(o) + 1}` : samml), pdf = await schneide(D.Q, D.A, o.teile, D.S), st = stueck || (ueben ? setze('stuecke', { t, wer: o.wer, status: 'idee', tempo: '', zielTempo: '', stellen: [], ziel: '', notiz: '', link: '' }).id : ''), b = await ablegen(pdf, { t, wer: o.wer, stueck: st, q: O.length > 1 ? `Aus „${samml}“` : 'Eigene Datei' }); if (!b.datei) gross++;
        if (o.l) { const { mess, takte, ...l } = o.l; ids.push(setze('werke', { id: uid(), ...l, t, wer: o.wer, blatt: b.id, stueck: st, samml: O.length > 1 ? samml : '', nr: i, quelle: { art: 'bild', wert: o.e.wert, g: o.e.g } }).id); }
      }
      toast(`${pl(W.length, 'Stück', 'Stücke')} gespeichert, jedes als eigene PDF und als digitale Noten${gross ? `. ${pl(gross, 'PDF ist', 'PDFs sind')} zu groß fürs Konto und liegt nur auf diesem Gerät` : ''}`, { ms: gross ? 8000 : 4000 }); zu(); globalThis.tagwerk.gehe('musik', 'noten', ...(ids.length === 1 ? [ids[0]] : []));
    } catch (e) { toast(e?.msg || 'Beim Speichern ist etwas schiefgegangen.', { art: 'warn', ms: 7000 }); sz(null); }
  };
  if (z) return html`<p class="mittel" role="status">${z.t}</p><div class="fort"><i style=${`width:${Math.round(z.p * 100)}%`}></i></div><p class="leise">Lass die Seite offen. Pro Notenseite dauert es ein paar Sekunden.</p>`;
  if (!D) return html`<p>Wähle eine PDF mit einem oder vielen Stücken. Die Seite erkennt, wo ein neues Stück anfängt, schneidet für jedes eine eigene PDF heraus und schreibt die Noten digital auf. Danach kannst du sie abspielen und bearbeiten.</p><div class="reihe"><${Knopf} art="haupt-k" i="upload" onClick=${los}>PDF oder Bilder wählen<//></div>${konto() && html`<${Schalter} an=${mitKi} tun=${sk}>Titel von der KI lesen lassen, wenn die Seiten nur Bilder sind<//>`}
    <details><summary>Was gut klappt und was nicht</summary><ul class="text"><li>Am besten sind gedruckte Noten, für eine Stimme oder Klavier mit zwei Zeilen.</li><li>Gelesen werden Tonhöhen, Längen, Punkte, Pausen, Vorzeichen, Tonart und Takt.</li><li>Noch nicht gelesen werden Triolen, Bögen, Verzierungen und zwei Stimmen in einer Zeile. Dort musst du nachbessern.</li><li>Fotos flach, gerade und hell aufnehmen. Handschrift geht nur auf Notenpapier und mit mehr Fehlern.</li></ul></details><p class="leise klein">Das Lesen läuft auf deinem Gerät. Nur für die Titel eingescannter Seiten geht ein kleiner Ausschnitt an die KI, und nur mit dem Schalter oben.</p>`;
  return html`<p>${O.length > 1 ? html`<b>${O.length} Stücke gefunden.</b> Prüfe Titel und Grenzen, dann speichern.` : 'Prüfe den Titel, dann speichern.'}</p>${O.some((o) => !o.titel) && html`<p class="leise klein">Bei Stücken ohne Titel konnte ich keinen lesen. Tippe ihn ein.</p>`}
    <div class="fundl">${O.map((o, i) => html`<section class=${cx('fund', !o.an && 'aus')} key=${o.sys[0]}><img src=${o.bild} alt=${`Anfang von Stück ${i + 1}`} loading="lazy" /><div class="stapel"><div class="reihe zw"><small>${o.teile.length > 1 ? `Seite ${o.teile[0][0] + 1} bis ${o.teile.at(-1)[0] + 1}` : `Seite ${o.teile[0][0] + 1}`}</small>${o.l ? html`<span class=${cx('genaux', o.e.wert >= 7 ? 'gut' : o.e.wert >= 4 ? 'mittelm' : 'schwach')} title="Geschätzte Genauigkeit">${o.e.wert} von 10</span>` : html`<span class="genaux schwach">nur PDF</span>`}</div><input aria-label=${`Titel von Stück ${i + 1}`} placeholder="Titel" value=${o.titel} onInput=${(e) => set(i, { titel: e.target.value })} /><input aria-label=${`Komponist von Stück ${i + 1}`} placeholder="Komponist" value=${o.wer} onInput=${(e) => set(i, { wer: e.target.value })} />
      ${o.l && html`<small>${pl(o.l.mess.noten, 'Note', 'Noten')}, ${TONARTEN.find((q) => q[0] === o.l.ton)?.[1]}, ${o.l.takt}</small>`}<div class="reihe eng">${i > 0 && html`<${Knopf} art="klein" onClick=${() => neuT((X) => { X[o.sys[0]].start = false; })}>Gehört zum vorigen<//>`}${o.sys.length > 1 && html`<${Knopf} art="klein" i="scissors" onClick=${() => trenne(o)}>Trennen<//>`}${O.length > 1 && html`<${Knopf} art="klein still" onClick=${() => set(i, { an: !o.an })}>${o.an ? 'Weglassen' : 'Doch nehmen'}<//>`}</div></div></section>`)}</div>
    ${!stueck && html`<${Schalter} an=${ueben} tun=${su}>Auch zu meinen Übestücken, unter „Vorgemerkt“<//>`}<p class="leise klein">Die Genauigkeit ist eine Schätzung aus Taktsummen und Schärfe der Noten.</p><div class="finfuss"><${Knopf} art="haupt-k" i="check" disabled=${!W.length} onClick=${sichern}>${W.length > 1 ? `${W.length} Stücke speichern` : 'Speichern und öffnen'}<//><${Knopf} art="still" onClick=${() => sd(null)}>Andere Datei<//></div>`;
}

/* ---------- Vorspielen ---------- */
export const abhoeren = () => dialog('Stück aufschreiben lassen', Abhoeren, { class: 'breitf musik', fest: true });
function Abhoeren({ zu }) {
  const [z, sz] = useState('start'), [sek, ss] = useState(0), [pe, sp] = useState(0), [p, spr] = useState(0), [roh, sr] = useState(null), [o, so] = useState({ takt: '4/4', bpm: '', fein: 1, haende: 'auto', auftakt: 0 }), [t, st] = useState(''), [url, su] = useState(''), R = useRef({}), G = useRef();
  const ende = () => { clearInterval(R.current.t); cancelAnimationFrame(R.current.a); R.current.s?.getTracks().forEach((q) => q.stop()); R.current.c?.close?.().catch?.(() => {}); }; useEffect(() => () => { R.current.weg = 1; ende(); }, []); useEffect(() => () => url && URL.revokeObjectURL(url), [url]);
  const lese = async (blob) => { sz('liest'); spr(0); su(URL.createObjectURL(blob)); try { G.current = await import('../kern/gehoert.js'); const N = await G.current.toene(blob, spr); if (G.current.sauber(N).length < 2) throw { msg: 'Ich habe keine Töne gehört. Spiel näher am Mikrofon.' }; sr(N); sz('da'); } catch (e) { toast(e?.msg || 'Die Aufnahme ließ sich nicht auswerten.', { art: 'warn', ms: 7000 }); sz('start'); } };
  const auf = async () => {
    try { const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); if (R.current.weg) return s.getTracks().forEach((q) => q.stop()); const m = new MediaRecorder(s), T = [], c = new (globalThis.AudioContext || globalThis.webkitAudioContext)(), an = c.createAnalyser(), B = new Uint8Array(512); an.fftSize = 512; c.createMediaStreamSource(s).connect(an); m.ondataavailable = (e) => e.data.size && T.push(e.data); m.onstop = () => { const w = R.current.weg; ende(); if (!w) lese(new Blob(T, { type: m.mimeType })); }; m.start(500); const t0 = Date.now();
      R.current = { ...R.current, s, m, c, t: setInterval(() => { const q = Math.floor((Date.now() - t0) / 1000); ss(q); if (q >= 180) m.state === 'recording' && m.stop(); }, 250) }; const mess = () => { an.getByteTimeDomainData(B); let x = 0; for (const v of B) x = Math.max(x, Math.abs(v - 128)); sp(x / 128); R.current.a = requestAnimationFrame(mess); }; mess(); ss(0); sz('nimmt');
    } catch { toast('Das Mikrofon ist nicht erlaubt. Gib es in den Einstellungen des Browsers für diese Seite frei.', { art: 'warn', ms: 7000 }); }
  };
  const datei = async () => { const [f] = await waehlen('audio/*,video/mp4,.m4a,.mp3,.wav'); if (f) lese(f); };
  if (z === 'nimmt') return html`<p class="gross" role="timer">${Math.floor(sek / 60)}:${String(sek % 60).padStart(2, '0')}</p><div class="pegel" aria-hidden="true"><i style=${`width:${Math.min(100, pe * 130)}%`}></i></div><p class="leise">${pe > 0.97 ? 'Zu laut, geh etwas weiter weg.' : 'Spiel jetzt. Höchstens 3 Minuten.'}</p><${Knopf} art="rot" i="square" onClick=${() => R.current.m?.state === 'recording' && R.current.m.stop()}>Fertig<//>`;
  if (z === 'liest') return html`<p class="mittel" role="status">${p ? `Hört zu: ${Math.round(p * 100)} %` : 'Lädt die Tonerkennung …'}</p><div class="fort"><i style=${`width:${p * 100}%`}></i></div><p class="leise">Beim ersten Mal werden etwa 2 MB geladen. Danach dauert es ungefähr so lang wie die Aufnahme, auf neuen Geräten kürzer.</p>`;
  if (z === 'da') {
    const l = G.current.aufschreiben(roh, { ...o, bpm: +o.bpm || 0 }); if (!l) return html`<p>Zu wenige Töne erkannt.</p><${Knopf} onClick=${() => sz('start')}>Noch einmal<//>`; const e = G.current.noteFuer(l.mess), W = (k, n, L) => html`<${Feld} name=${n}><${Wahl} value=${o[k]} onChange=${(q) => so({ ...o, [k]: typeof o[k] === 'number' ? +q.target.value : q.target.value })} optionen=${L} /><//>`;
    return html`<${Einschaetzung} e=${e} art="ton" /><${Vorschau} l=${l} /><p class="leise">${pl(l.mess.noten, 'Ton', 'Töne')}, ${TONARTEN.find((q) => q[0] === l.ton)?.[1]}, etwa ${l.tempo} bpm</p>${url && html`<audio controls src=${url} style="width:100%"></audio>`}<h4>Stimmt der Rhythmus nicht?</h4><p class="leise klein">Das Tempo hilft am meisten. Sind alle Noten doppelt so lang wie gedacht, trag das doppelte Tempo ein.</p><div class="formular eng4">${W('takt', 'Takt', TAKTE)}<${Feld} name="Tempo in bpm"><input inputmode="numeric" placeholder=${`${l.tempo} erkannt`} value=${o.bpm} onChange=${(q) => { const v = +q.target.value; so({ ...o, bpm: v >= 30 && v <= 260 ? v : '' }); }} /><//>${W('fein', 'Kürzeste Note', [[1, 'Sechzehntel'], [2, 'Achtel'], [4, 'Viertel']])}${W('haende', 'Zeilen', [['auto', 'automatisch'], ['1', 'eine'], ['2', 'zwei Hände']])}${W('auftakt', 'Beginnt auf', [[0, 'der Eins'], ...Array.from({ length: 7 }, (_, i) => [(i + 1) * 2, `${pl(i + 1, 'Achtel', 'Achtel')} später`])])}</div><${Feld} name="Titel"><input value=${t} placeholder="z. B. Idee vom Freitag" onInput=${(q) => st(q.target.value)} /><//><div class="finfuss"><${Knopf} art="haupt-k" i="pencil" onClick=${() => { oeffne(l, 'ton', e, t.trim() || 'Vorgespieltes Stück'); zu(); }}>Öffnen und bearbeiten<//><${Knopf} art="still" i="mic" onClick=${() => { sr(null); sz('start'); }}>Neu aufnehmen<//></div>`;
  }
  return html`<p>Spiel etwas vor, die Seite schreibt die Noten auf. Einstimmige Melodien gelingen am besten, Klavier mit zwei Händen wird gröber.</p><div class="reihe"><${Knopf} art="haupt-k" i="mic" onClick=${auf}>Aufnehmen<//><${Knopf} i="upload" onClick=${datei}>Audiodatei wählen<//></div><ul class="text"><li>Spiel gleichmäßig, am besten zum Metronom im Kopfhörer.</li><li>Leg das Gerät ein bis zwei Meter neben das Instrument, ohne andere Geräusche.</li><li>Wenig Pedal, dann sind die Töne klarer.</li></ul><p class="leise klein">Die Aufnahme bleibt auf deinem Gerät und wird nicht gespeichert. Die Tonerkennung stammt von Spotify (Basic Pitch, frei verfügbar).</p>`;
}
