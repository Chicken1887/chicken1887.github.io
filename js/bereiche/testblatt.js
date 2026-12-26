/* Testblatt: ein erstellter Test wie auf Papier. Schreiben mit Apple Pencil, Finger, Maus oder Tastatur, Lösungen ansehen, drucken */
import { html, render, Icon, Knopf, Feld, Wahl, Segment, Sicher, Text, dialog, toast, cx, useState, useEffect, useLayoutEffect, useRef } from '../kern/ui.js';
import { hole, setze, aendere, sichern } from '../kern/store.js';
import { entferne } from '../kern/weg.js';
import { faecher, fach, fachFarbe } from '../kern/plan.js';
import { lies } from '../kern/formel.js';
import { ARTEN, STUFEN, platz, buchstabe } from '../kern/testbau.js';
import { Tinte, FARBEN, male } from '../kern/tinte.js';
const gehe = (...a) => globalThis.tagwerk.gehe(...a), BLATT = 800, RAND = 40;

/* ---------- Karos, Linien und Koordinatensysteme ---------- */
const reihe = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
const KARO = reihe(120, (i) => `M0 ${(i + 1) * 20}H720`) + reihe(37, (i) => `M${i * 20} 0V2400`), LINIEN = reihe(66, (i) => `M0 ${(i + 1) * 36}H720`);
const Grund = ({ d }) => html`<div class="tgrund" aria-hidden="true"><svg viewBox="0 0 720 2400"><path d=${d} /></svg></div>`;
const schritt = (s) => { const p = 10 ** Math.floor(Math.log10(s / 12)); return [1, 2, 5, 10].map((k) => k * p).find((k) => s / k <= 14) || 10 * p; };
const de = (v) => String(+v.toPrecision(6)).replace('.', ',').replace('-', '−');
/* Zeichnet Achsen, Gitter und die Graphen aus der Aufgabe */
export function System({ x, y, f = [], b = 720, h = 480 }) {
  const X = (v) => 24 + ((v - x[0]) / (x[1] - x[0])) * (b - 48), Y = (v) => h - 24 - ((v - y[0]) / (y[1] - y[0])) * (h - 48), gx = schritt(x[1] - x[0]), gy = schritt(y[1] - y[0]), m = (q, s) => { const o = []; for (let i = Math.ceil(q[0] / s - 1e-9); i * s <= q[1] + 1e-9; i++) o.push(+(i * s).toFixed(9)); return o; }, y0 = Y(Math.max(y[0], Math.min(y[1], 0))), x0 = X(Math.max(x[0], Math.min(x[1], 0)));
  const kurve = (t) => { let g; try { g = lies(t).f; } catch { return ''; } let d = '', an = false; for (let i = 0; i <= 480; i++) { const v = x[0] + ((x[1] - x[0]) * i) / 480, w = g(v), p = Y(w); if (!Number.isFinite(p) || p < -h || p > 2 * h) { an = false; continue; } d += `${an ? 'L' : 'M'}${X(v).toFixed(1)} ${p.toFixed(1)}`; an = true; } return d; };
  return html`<svg class="tsys" viewBox=${`0 0 ${b} ${h}`} role="img" aria-label=${f.length ? `Graph von ${f.join(' und ')}` : 'Koordinatensystem'}><g class="git">${m(x, gx).map((v) => html`<line x1=${X(v)} x2=${X(v)} y1="24" y2=${h - 24} />`)}${m(y, gy).map((v) => html`<line x1="24" x2=${b - 24} y1=${Y(v)} y2=${Y(v)} />`)}</g>
    <g class="ach"><path d=${`M12 ${y0}H${b - 8}M${b - 17} ${y0 - 5}l9 5l-9 5M${x0} ${h - 12}V8M${x0 - 5} 17l5 -9l5 9`} />${m(x, gx).filter((v) => v).map((v) => html`<text x=${X(v)} y=${y0 + 18} text-anchor="middle">${de(v)}</text>`)}${m(y, gy).filter((v) => v).map((v) => html`<text x=${x0 - 8} y=${Y(v) + 5} text-anchor="end">${de(v)}</text>`)}<text x=${b - 10} y=${y0 - 10} text-anchor="end" class="nam">x</text><text x=${x0 + 12} y="18" class="nam">y</text></g>
    ${f.map((t, i) => html`<path class="kurv" d=${kurve(t)} stroke-dasharray=${['', '9 6', '2 6', '14 5 3 5'][i]} />`)}</svg>`;
}

/* ---------- Das Blatt ---------- */
const Schicht = () => html`<svg class="tinte" aria-hidden="true"><g></g></svg>`;
function Getippt({ wert, tun, fokus }) { const r = useRef(), hoch = () => { const e = r.current; e.style.height = 'auto'; e.style.height = `${e.scrollHeight}px`; }; useLayoutEffect(hoch, [wert]); useEffect(() => { if (fokus) r.current.focus({ preventScroll: true }); }, []); return html`<textarea ref=${r} rows="1" class="ttipp" aria-label="Deine Antwort" placeholder="Deine Antwort" value=${wert} onInput=${(e) => tun(e.target.value)}></textarea>`; }
/* st: { x: getippt, mc: angekreuzt, h: Zusatzhöhe }, tun(Art, Feld, Wert). druck: ohne Knöpfe, für Papier */
function Blatt({ t, st, tun, loes, druck, tippt, klein }) {
  const einzeln = (a) => a.teile.length === 1;
  const antwort = (x, k) => {
    if (x.feld === 'ankreuzen') { const an = st.mc[k] || []; return html`<div class="tb tkreuz" data-b=${k} key=${k}>${x.optionen.map((o, i) => html`<button type="button" role="checkbox" aria-checked=${an.includes(i)} key=${i} onClick=${() => tun?.('mc', k, an.includes(i) ? an.filter((q) => q !== i) : [...an, i])}><i>${an.includes(i) && html`<${Icon} n="x" g=${22} />`}</i><${Text} t=${o} /></button>`)}<${Schicht} /></div>`; }
    const h = platz(x) + (st.h[k] || 0), txt = st.x[k], zeig = txt || tippt === k;
    return html`<div class=${cx('tb tant', x.feld)} data-b=${k} key=${k} style=${`--h:${h}`}><${Grund} d=${x.feld === 'text' ? LINIEN : KARO} />${x.feld === 'zeichnen' && html`<div class="tgrund weiss"><${System} x=${x.x || [-6, 6]} y=${x.y || [-4, 4]} /></div>`}${druck ? txt && html`<div class="ttipp">${txt}</div>` : zeig && html`<${Getippt} key=${tippt === k} wert=${txt || ''} fokus=${tippt === k} tun=${(v) => tun('x', k, v)} />`}<${Schicht} />
      ${!druck && html`<div class="tknopf">${!zeig && x.feld !== 'zeichnen' && html`<button type="button" aria-label="Antwort tippen" title="Antwort tippen" onClick=${() => tun('tippt', k)}><${Icon} n="keyboard" g=${20} /></button>`}${(st.h[k] || 0) > 0 && html`<button type="button" aria-label="Weniger Platz" title="Weniger Platz" onClick=${() => tun('h', k, Math.max(0, st.h[k] - 180))}><${Icon} n="minus" g=${20} /></button>`}${h < 2200 && html`<button type="button" aria-label="Mehr Platz" title="Mehr Platz" onClick=${() => tun('h', k, (st.h[k] || 0) + 180)}><${Icon} n="plus" g=${20} /></button>`}</div>`}</div>`;
  };
  return html`<div class="tb tkopf" data-b="k"><div class="tname"><span>Name</span><i></i><span>Datum</span><i class="kurz"></i></div><h2>${ARTEN[t.art]?.[0] || 'Test'}${fach(t.fach)?.name || t.fachName ? ` im Fach ${fach(t.fach)?.name || t.fachName}` : ''}</h2><p><b>${t.t}</b></p><p>Jahrgangsstufe ${t.jgst}, ${t.min} Minuten, ${t.be} BE</p>${t.hilf && html`<p>Hilfsmittel: ${t.hilf}</p>`}<${Schicht} /></div>
    ${t.aufgaben.map((a, i) => { const kopf = a.titel || a.text || a.graph, nr = html`<b class="nr">${i + 1}</b>`, be = a.teile.reduce((s, x) => s + x.be, 0); return html`<section class="taufg" key=${i}>${kopf && html`<div class="tb tzeile" data-b=${`${i}`}>${nr}<div>${a.titel && html`<h3>${a.titel}</h3>`}${a.text && html`<${Text} t=${a.text} />`}${a.graph && html`<${System} ...${a.graph} b=${klein ? 390 : 600} h=${klein ? 280 : 400} />`}</div><em>${!einzeln(a) && `${be} BE`}</em><${Schicht} /></div>`}
      ${a.teile.map((x, j) => html`<div class="tteil" key=${j}><div class="tb tzeile" data-b=${`${i}.${j}`}>${!kopf && !j ? nr : html`<b class="nr">${!einzeln(a) ? `${buchstabe(j)})` : ''}</b>`}<div>${!kopf && !j && !einzeln(a) && html`<b>a) </b>`}<${Text} t=${x.text} /></div><em>${x.be} BE</em><${Schicht} /></div>${antwort(x, `${i}.${j}a`)}${loes && html`<div class="tloes"><b>Lösung</b>${x.loesung ? html`<${Text} t=${x.loesung} />` : html`<p>Für diese Aufgabe fehlt sie.</p>`}</div>`}</div>`)}</section>`; })}`;
}

/* ---------- Drucken ---------- */
const leer = (id) => ({ s: {}, x: {}, mc: {}, h: {}, ...(hole('tinte', id) || {}) });
function drucken(t, st, loes) {
  document.getElementById('druck')?.remove(); const d = document.createElement('div'); d.id = 'druck'; d.className = 'tblatt aufpapier'; d.style.display = 'none'; document.body.append(d);
  render(html`<${Blatt} t=${t} st=${st} loes=${loes} druck />`, d); for (const b of d.querySelectorAll('[data-b]')) male(b, st.s[b.dataset.b] || []); setTimeout(() => print(), 80);
}
const DruckDialog = ({ zu, t, st }) => { const [mit, s] = useState(true), [l, sl] = useState(false); return html`<${Segment} name="Was drucken?" wert=${mit} tun=${s} optionen=${[[true, 'Mit meinen Antworten'], [false, 'Leeres Blatt']]} />${t.loes && html`<${Segment} name="Lösungen" wert=${l} tun=${sl} optionen=${[[false, 'Ohne Lösungen'], [true, 'Mit Lösungen']]} />`}<div class="finfuss"><${Knopf} art="haupt-k" i="printer" onClick=${() => { zu(); drucken(t, mit ? st : { s: {}, x: {}, mc: {}, h: {} }, l); }}>Drucken oder als PDF sichern<//></div>`; };

/* ---------- Seite mit Werkzeugleiste ---------- */
const gemerkt = () => { try { return JSON.parse(localStorage.getItem('tagwerk.stift')) || {}; } catch { return {}; } };
let hinwZeit = 0;
export default function Testblatt({ t, loesen, loest }) {
  const [w, sw] = useState(0), [stift, ss] = useState({ mittel: 'stift', f: 'b', d: 2, finger: false, ...gemerkt() }), [zug, sz] = useState([0, 0]), [loes, sl] = useState(false), [tippt, st_] = useState(''), [, neu] = useState(0);
  const huelle = useRef(), blatt = useRef(), T = useRef(), st = useRef(), uhr = useRef(0), stand = useRef(0), gross = w >= 600, k = gross ? Math.min(1.15, w / BLATT) : 1;
  if (!st.current) { st.current = leer(t.id); stand.current = hole('tinte', t.id)?.u || 0; }
  const ablegen = () => { if (!uhr.current) return; clearTimeout(uhr.current); uhr.current = 0; const { s, x, mc, h } = st.current; stand.current = setze('tinte', { id: t.id, s, x, mc, h }).u; };
  const merk = (o) => { st.current = { ...st.current, ...o }; clearTimeout(uhr.current); uhr.current = setTimeout(ablegen, 900); };
  const tun = (art, f, v) => { if (art === 'tippt') return st_(f); merk({ [art]: { ...st.current[art], [f]: v } }); neu((q) => q + 1); };
  const stelle = (o) => ss((alt) => { const n = { ...alt, ...o }; try { localStorage.setItem('tagwerk.stift', JSON.stringify(n)); } catch {} return n; });
  /* Hat ein anderes Gerät weitergeschrieben, dessen Stand übernehmen, solange hier nichts offen ist */
  const fern = hole('tinte', t.id), fu = fern?.u || 0; useEffect(() => { if (uhr.current || T.current?.akt || fu === stand.current) return; stand.current = fu; st.current = leer(t.id); T.current?.setze(st.current.s); neu((q) => q + 1); }, [fu]);
  useLayoutEffect(() => { const o = new ResizeObserver(() => { const b = huelle.current?.clientWidth; if (b) sw(b); T.current?.male(); if (huelle.current && blatt.current) huelle.current.style.height = blatt.current.dataset.gross ? `${blatt.current.offsetHeight * +blatt.current.dataset.gross}px` : ''; }); o.observe(huelle.current); o.observe(blatt.current); return () => o.disconnect(); }, []);
  useEffect(() => {
    T.current = new Tinte(blatt.current, { stand: st.current.s, neu: (s) => merk({ s }), zug: (a, b) => sz([a, b]), hinweis: () => { if (Date.now() - hinwZeit < 20000) return; hinwZeit = Date.now(); toast('Mit dem Finger schreiben? Tippe oben auf die Hand.', { ms: 4500 }); } }); T.current.male();
    const weg = () => { if (uhr.current) { ablegen(); sichern(); } }, sicht = () => document.hidden && weg(); addEventListener('pagehide', weg); document.addEventListener('visibilitychange', sicht);
    return () => { removeEventListener('pagehide', weg); document.removeEventListener('visibilitychange', sicht); ablegen(); T.current.weg(); };
  }, []);
  useLayoutEffect(() => { if (T.current) { Object.assign(T.current, { mittel: stift.mittel, art: stift.f + stift.d, finger: stift.finger }); T.current.male(); } });
  const da = Object.values(st.current.s).some((l) => l.length) || Object.values(st.current.x).some(Boolean) || Object.values(st.current.mc).some((l) => l.length), verdeckt = !gross && w > 0 && Object.entries(st.current.s).some(([f, l]) => l.length && !f.endsWith('a'));
  const W = ({ i, name, an, ...p }) => html`<button type="button" aria-label=${name} title=${name} aria-pressed=${an} ...${p}><${Icon} n=${i} g=${22} /></button>`;
  return html`<div class="reihe zw"><${Knopf} art="klein" i="arrow-left" onClick=${() => gehe('schule', 'tests')}>Alle Tests<//><div class="reihe"><${Knopf} art=${cx('klein', loes && 'haupt-k')} i="check-check" aria-pressed=${loes} disabled=${loest} onClick=${async () => { if (!t.loes) { if (await loesen()) sl(true); return; } sl(!loes); }}>${loest ? 'Löst den Test …' : !t.loes ? 'Lösungen erstellen' : loes ? 'Lösungen aus' : 'Lösungen'}<//><${Knopf} art="klein" i="sliders-horizontal" aria-label="Mehr" onClick=${() => dialog('Test', MehrDialog, { p: { t, st: st.current, da, frisch: () => { clearTimeout(uhr.current); uhr.current = 0; } } })} /></div></div>
    <div class="tarbeit"><div class="twz" role="toolbar" aria-label="Schreibwerkzeuge"><${W} i="pencil" name="Stift" an=${stift.mittel === 'stift'} onClick=${() => stelle({ mittel: 'stift' })} /><${W} i="highlighter" name="Marker" an=${stift.mittel === 'marker'} onClick=${() => stelle({ mittel: 'marker' })} /><${W} i="eraser" name="Radierer" an=${stift.mittel === 'radierer'} onClick=${() => stelle({ mittel: 'radierer' })} /><i class="tstr"></i>
      ${['s', 'b', 'g', 'r'].map((f) => html`<button type="button" key=${f} class="tfarb" aria-label=${FARBEN[f][1]} title=${FARBEN[f][1]} aria-pressed=${stift.mittel === 'stift' && stift.f === f} onClick=${() => stelle({ mittel: 'stift', f })}><i style=${`background:${FARBEN[f][0]}`}></i></button>`)}<button type="button" class="tdick" aria-label=${`Strichstärke: ${['', 'fein', 'mittel', 'dick'][stift.d]}`} title="Strichstärke" onClick=${() => stelle({ mittel: 'stift', d: (stift.d % 3) + 1 })}><i style=${`height:${[0, 2, 4, 7][stift.d]}px`}></i></button><i class="tstr"></i>
      <${W} i="undo-2" name="Rückgängig" disabled=${!zug[0]} onClick=${() => T.current.zurueck()} /><${W} i="redo-2" name="Wiederholen" disabled=${!zug[1]} onClick=${() => T.current.wieder()} /><${W} i="hand" name="Mit dem Finger schreiben" an=${stift.finger} onClick=${() => { stelle({ finger: !stift.finger }); toast(stift.finger ? 'Der Finger verschiebt wieder die Seite.' : gross ? 'Der Finger schreibt jetzt. Verschieben geht mit zwei Fingern.' : 'Der Finger schreibt jetzt in die Felder. Verschiebe die Seite neben den Feldern.', { ms: 4500 }); }} /></div>
      ${verdeckt && html`<p class="leise klein">Was du außerhalb der Antwortfelder geschrieben hast, siehst du auf dem iPad und beim Drucken.</p>`}
      ${loes && html`<p class="leise">Die KI hat die Lösungen geschrieben. Sie können Fehler enthalten, vergleiche sie mit deinem Heft.</p>`}
      <div class="thuelle" ref=${huelle}><div class=${cx('tblatt', gross && 'breitb', stift.mittel)} ref=${blatt} data-gross=${gross ? k : null} style=${gross ? `transform:scale(${k});margin-left:${Math.max(0, (w - BLATT * k) / 2)}px` : `--f:${Math.max(0.3, (w - 28) / 720)}`}><${Blatt} t=${t} st=${st.current} tun=${tun} klein=${!gross} loes=${loes && t.loes} tippt=${tippt} /></div></div></div>`;
}
function MehrDialog({ zu, t: t0, st, da, frisch }) {
  const t = hole('tests', t0.id) || t0, [n, s] = useState(t.t);
  return html`<div class="formular"><${Feld} name="Name"><input value=${n} onInput=${(e) => s(e.target.value)} onChange=${() => n.trim() && aendere('tests', t.id, { t: n.trim().slice(0, 90) })} /><//><${Feld} name="Fach"><${Wahl} value=${t.fach || ''} onChange=${(e) => aendere('tests', t.id, { fach: e.target.value })} optionen=${[['', 'Kein Fach'], ...faecher().map((q) => [q.id, q.name])]} /><//></div><p class="leise">${STUFEN[t.stufe]?.[0] || 'Normal'}, erstellt am ${new Date(t.neu || t.u).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })}</p>
    <div class="finfuss"><${Knopf} i="printer" onClick=${() => { zu(); dialog('Drucken', DruckDialog, { p: { t, st } }); }}>Drucken<//>${da && html`<${Sicher} i="eraser" frage="Alle Antworten weg?" tun=${() => { frisch(); setze('tinte', { id: t.id, s: st.s, x: st.x, mc: st.mc, h: st.h }); entferne([['tinte', t.id]], 'Antworten'); zu(); }}>Blatt leeren<//>`}<${Sicher} art="still" tun=${() => { frisch(); entferne([['tests', t.id]], 'Test'); zu(); gehe('schule', 'tests'); }}>Löschen<//></div>`;
}
export const farbe = (t) => fachFarbe(t.fach);
