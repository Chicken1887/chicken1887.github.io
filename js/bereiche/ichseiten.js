/* Bereich „Ich“, die Reiter Übersicht, Gesundheit, Mentale Gesundheit und Leistung: Kreise mit Werten, Faktoren, Empfehlungen und eigene Bewertung.
   Gerechnet wird in js/kern/ichwerte.js. Eigene Bewertungen liegen verschlüsselt im Tresor (sorte 'stimmung', id 'st-' + Tag) */
import { html, Knopf, Karte, Ring, Balken, Linie, Segment, Wahl, Sicher, dialog, toast, cx, pl, zahl, useState, useEffect, useRef, useLayoutEffect } from '../kern/ui.js';
import { wert, setWert, setze, hole, liste } from '../kern/store.js';
import { heute, plus, wtag, fmt, relativ, stdMin, TG, TAGE } from '../kern/zeit.js';
import { sportart } from '../kern/plan.js';
import { reihe, lage } from '../kern/gesund.js';
import * as T from '../kern/tresor.js';
import { studie } from '../kern/ichstudien.js';
import { BEREICHE, FAKTOREN, EIGEN, STUFEN, OHNE, grund, gruppen, einfluss, schnitt, empfehlungen, wortZu, klasse } from '../kern/ichwerte.js';
import { TerminDialog } from './termin.js';
const gehe = (...a) => globalThis.tagwerk.gehe(...a);

/* Fenster dieses Bereichs schließen sich mit der Sperre */
export const imTresor = (titel, Inhalt, o = {}) => dialog(titel, (p) => { useEffect(() => T.beiTresor(() => { if (!T.istOffen()) p.zu(); }), []); return T.istOffen() ? html`<${Inhalt} ...${p} />` : null; }, { class: 'ich', ...o });
export const StudieFenster = ({ id }) => { const s = studie(id); return html`<p class="mittel">${s.s}</p>${s.g && html`<p>${s.g}</p>`}<p class="leise klein">${s.a} (${s.j}), ${s.z}. ${s.n}.</p><p><a href=${`https://doi.org/${s.d}`} target="_blank" rel="noopener">Studie ansehen</a></p>`; };
export const StudienChips = ({ l }) => html`<div class="reihe">${l.map((id) => html`<button type="button" class="chip" key=${id} onClick=${() => imTresor('Studie', StudieFenster, { p: { id } })}>${studie(id).a}, ${studie(id).j}</button>`)}</div>`;

/* ---------- Kreise und Faktoren ---------- */
const Woche = ({ v }) => html`<${Balken} p=${v} h=${140} x=${(t) => TG[wtag(t)]} fmtY=${(w) => zahl(w)} />`;
const WocheFenster = ({ r }) => html`<p><b class="gross">${r.woche ?? '–'}</b></p><p class="leise">Durchschnitt aus ${pl(r.tage, 'Tag', 'Tagen')}, für die genug Daten da sind.</p><${Woche} v=${r.verlauf} />`;
/* Zeitraum für den zweiten Kreis und den Verlauf, gilt für alle Reiter bis zum Neuladen */
const ZEIT = [[7, 'Woche', 'Letzte 7 Tage', '7 Tage'], [30, 'Monat', 'Letzte 30 Tage', '30 Tage'], [91, '3 Monate', 'Letzte 3 Monate', '3 Monate'], [364, 'Jahr', 'Letztes Jahr', '1 Jahr'], [0, 'Alles', 'Gesamte Zeit', 'Alles']];
let gewaehlt = 7; const useZeit = () => { const [n, s] = useState(gewaehlt); return [n, (x) => { gewaehlt = x; s(x); }]; };
const spanne = (p, art) => { const j = p[0].slice(0, 4) !== heute().slice(0, 4) && { year: 'numeric' }; return art === 'monat' ? fmt(p[0], { month: 'long', year: 'numeric' }) : art === 'tag' ? fmt(p[0], { day: 'numeric', month: 'short', ...j }) : `Woche ab ${fmt(p[0], { day: 'numeric', month: 'short', ...j })}`; };
function Verlauf({ R, b, n }) {
  const [teil, st] = useState(''), z = R.zeit(b, n, teil), da = z.p.filter((x) => x[1] !== null), W = da.map((x) => x[1]), lo = Math.max(0, Math.floor((Math.min(...W) - 4) / 10) * 10), hi = Math.min(100, Math.ceil((Math.max(...W) + 4) / 10) * 10), band = [Math.max(lo, 62), Math.min(hi, 80)], hoch = da.reduce((a, x) => (!a || x[1] > a[1] ? x : a), null), tief = da.reduce((a, x) => (!a || x[1] < a[1] ? x : a), null), d = z.davor === null ? null : z.w - z.davor, normal = !teil && band[0] < band[1];
  const teile = b === 'alle' ? Object.entries(BEREICHE).map(([k, x]) => [k, x.n]) : Object.keys(BEREICHE[b].g);
  return html`<${Karte} titel="Verlauf" class="ichv" rechts=${html`<${Wahl} aria-label="Was der Verlauf zeigt" value=${teil} onChange=${(e) => st(e.target.value)} optionen=${[['', 'Gesamt'], ...teile]} />`}>
    ${da.length > 1 ? html`<${Linie} reihen=${[{ p: z.p }]} von=${lo} bis=${hi} band=${normal ? band : null} fmtY=${(v) => zahl(v)} x=${(t) => fmt(t, z.art === 'monat' ? { month: 'short', year: '2-digit' } : { day: 'numeric', month: 'numeric' })} />
      <div class="zahlen"><div><b>${z.w}</b><span>Durchschnitt${d === null ? '' : d ? `, ${Math.abs(d)} ${d > 0 ? 'mehr' : 'weniger'} als davor` : ', wie davor'}</span></div><div><b>${hoch[1]}</b><span>Am höchsten, ${spanne(hoch, z.art)}</span></div><div><b>${tief[1]}</b><span>Am tiefsten, ${spanne(tief, z.art)}</span></div></div>` : html`<p class="leise">Für diesen Zeitraum gibt es hier noch zu wenig Werte.</p>`}
    <p class="leise klein">${da.length > 1 && z.art !== 'tag' ? `Jeder Punkt ist der Durchschnitt ${z.art === 'woche' ? 'einer Woche' : 'eines Monats'}. ` : ''}${z.seit ? `Werte gibt es ab ${fmt(z.seit, { day: 'numeric', month: 'long', year: 'numeric' })}. ` : ''}${da.length > 1 && normal ? 'Der getönte Bereich ist normal für dich. ' : ''}Ältere Tage sind gröber geschätzt, weil zum Beispiel der Stundenplan aus WebUntis fehlt.</p><//>`;
}
const Kreise = ({ r, unten, R, b = r.b, zeit: [n, sn] }) => { const Z = ZEIT.find((x) => x[0] === n), z = n === 7 ? { w: r.woche, tage: r.tage } : R.zeit(b, n); return html`<section class="ichk"><div>${[['Heute', r.w, wortZu(r.w)], [Z[2], z.w, z.tage ? `aus ${pl(z.tage, 'Tag', 'Tagen')}` : 'noch zu wenig Daten']].map(([n, v, t], i) => html`<button type="button" key=${n} onClick=${() => (i && n === 7 ? imTresor('Letzte 7 Tage', WocheFenster, { p: { r } }) : document.querySelector(i ? '.ichv' : '.ichf')?.scrollIntoView({ behavior: 'smooth', block: 'start' }))} aria-label=${`${n}: ${v ?? 'kein Wert'}${v ? ' von 100' : ''}`}><${Ring} w=${(v || 0) / 100} g=${132} d=${12}><b>${v ?? '–'}</b><//><b>${n}</b><small>${t}</small></button>`)}</div><${Segment} class="eng" name="Zeitraum" wert=${n} tun=${sn} optionen=${ZEIT.map((x) => x.slice(0, 2))} />${unten && html`<p>${unten}</p>`}</section>${n !== 7 && html`<${Verlauf} R=${R} b=${b} n=${n} />`}`; };
const nenn = (l) => l.map((f) => (f.t === 'schulfrei' ? 'Schulfrei' : f.n)).join(', ');
function Einfluss({ r }) { const e = einfluss(r); if (r.daten === null) return null; return html`${e.hebt.length > 0 && html`Hebt: ${nenn(e.hebt)}. `}${e.senkt.length > 0 && html`Senkt: ${nenn(e.senkt)}.`}${!e.hebt.length && !e.senkt.length && 'Alles nah an deinem normalen Tag.'}`; }
function FaktorFenster({ f }) { const F = FAKTOREN[f.k], G = grund(f.b, f.k); return html`<p><b class="gross">${f.w ?? '–'}</b></p><p class="leise">${f.t}</p><p>${F.x}</p><p>Gewicht: ${f.gew} von 100.${f.w !== null && Math.round(f.anteil) !== f.gew ? ` Weil heute anderes fehlt, zählt es ${zahl(f.anteil)} %.` : ''}${f.w === null ? ' Heute zählt es nicht mit.' : ''}</p><h4>Warum so viel?</h4><p>${G.t}</p>${!G.fest && html`<div class="zahlen ichst"><div><b>${STUFEN.w(G.w)}</b><span>Wirkung</span></div><div><b>${STUFEN.b[G.be]}</b><span>Belege</span></div><div><b>${STUFEN.m[G.m]}</b><span>Messung bei dir</span></div></div>`}${G.fest && html`<p class="leise klein">Ein fester Anteil nach deinen Vorgaben, nicht aus Studien.</p>`}${G.st.length > 0 && html`<${StudienChips} l=${G.st} />`}`; }
const OhneFenster = () => html`<div class="stapel ichrat">${OHNE.map(([n, t, l]) => html`<div key=${n}><h4>${n}</h4><p>${t}</p><${StudienChips} l=${l} /></div>`)}</div>`;
const Zeilen = ({ l }) => html`<div class="liste">${l.map((f) => html`<button type="button" class="zeile" key=${f.k} onClick=${() => imTresor(f.n, FaktorFenster, { p: { f } })}><div><b>${f.n}</b><small>${f.t}</small></div><small class="ichg">${f.gew} %</small><span class=${cx('ichw', f.w !== null && f.w < 45 && 'rot')}>${f.w ?? '–'}</span></button>`)}</div>`;
function Faktoren({ r, eigen, kind }) {
  return html`<${Karte} titel="Was in den Wert eingeht" class="ichf"><div>${gruppen(r).map((g) => html`<details key=${g.g} class="ichgr"><summary><span>${g.g}</span><div class="fort"><i style=${`width:${g.w || 0}%`}></i></div><b>${g.w ?? '–'}</b></summary><${Zeilen} l=${g.l} /></details>`)}${eigen}</div>${kind}<p class="leise klein">${r.da} von ${r.F.length} Faktoren haben heute einen Wert. 70 ist ein normaler Tag für dich. Je stärker die Wirkung in Studien, je besser belegt und je genauer gemessen, desto mehr zählt ein Faktor. Der genaue Anteil bleibt eine Schätzung. Tippe auf einen Faktor für die Gründe.</p><div class="reihe"><${Knopf} art="klein still" onClick=${() => imTresor('Was nicht zählt', OhneFenster)}>Was nicht zählt<//></div><//>`;
}

/* ---------- Empfehlungen ---------- */
const Rat = ({ l, voll, leer, mehr }) => html`<${Karte} titel="Empfehlungen aus Studien" class=${voll && 'voll'}>${l.length ? html`<div class="stapel ichrat">${l.map((x) => html`<div key=${x.t}><h4>${x.t}</h4><p>${x.x}</p><${StudienChips} l=${x.st} /></div>`)}</div>` : html`<p class="leise">${leer || 'Heute fällt nichts auf, wozu es eine Empfehlung gibt.'}</p>`}${mehr}<//>`;

/* ---------- Übersicht ---------- */
export function Uebersicht({ R, kal }) {
  const B = Object.keys(BEREICHE).map((b) => R.bereich(b)), s = schnitt(B), E = empfehlungen(R, kal), [alle, sa] = useState(false), zeit = useZeit(), n = zeit[0], ziel = { mental: 'mental', gesund: 'gesundheit', leistung: 'leistung' };
  return html`<${Kreise} R=${R} b="alle" zeit=${zeit} r=${s} unten=${(() => { const d = B.filter((x) => x.w !== null || x.woche !== null).length; return d === 0 ? 'Noch keine Daten' : d === 3 ? 'Durchschnitt aus den drei Bereichen' : d === 1 ? 'Bisher nur aus einem Bereich, für die anderen fehlen Daten' : `Bisher aus ${d} von drei Bereichen`; })()} />
    <div class="raster"><${Karte} titel="Einzelwerte" class="ichf"><div class="ichk2"><span></span><small>Heute</small><small>${ZEIT.find((x) => x[0] === n)[3]}</small>${B.map((r) => html`<button type="button" key=${r.b} onClick=${() => gehe('ich', ziel[r.b])}><b>${r.n}</b><small><${Einfluss} r=${r} /></small></button><b>${r.w ?? '–'}</b><b class="leise">${(n === 7 ? r.woche : R.zeit(r.b, n).w) ?? '–'}</b>`)}</div><//>
    ${n === 7 && s.verlauf.filter((x) => x[1]).length > 2 && html`<${Karte} titel="Letzte 7 Tage"><${Woche} v=${s.verlauf} /><//>`}
    <${Rat} voll l=${alle ? E : E.slice(0, 3)} leer=${!B.some((r) => r.da) && 'Sobald Werte da sind, stehen hier Empfehlungen.'} mehr=${E.length > 3 && html`<div class="reihe"><${Knopf} art="klein" onClick=${() => sa(!alle)}>${alle ? 'Weniger zeigen' : pl(E.length - 3, 'weitere zeigen', 'weitere zeigen')}<//></div>`} /></div>`;
}

/* ---------- Gesundheit: Schlaf, Aktivität, Stress ---------- */
const tagX = (t) => TG[wtag(t)], Teil = ({ n, x, children }) => html`<${Karte} titel=${n} rechts=${html`<b class="mittel">${x.w ?? '–'}</b>`}>${children}<${Zeilen} l=${x.l} /><//>`;
export function Gesundheit({ R, kal }) {
  const r = R.bereich('gesund'), zeit = useZeit(), G = gruppen(r), g = (n) => G.find((x) => x.g === n), S = reihe('schlaf', 14), A = reihe('schritte', 14), St = reihe('stress', 28), hat = (p) => p.filter((x) => x[1] !== null).length > 2, L = lage().find((x) => x.k === 'stress'), sw = St.map((x) => x[1]).filter((x) => x !== null), E = empfehlungen(R, kal).filter((x) => x.b.includes('gesund'));
  return html`<${Kreise} R=${R} zeit=${zeit} r=${r} unten=${html`<${Einfluss} r=${r} />`} />
    ${!liste('tag').length && html`<section class="karte"><p>Schlaf, Stress und Schritte kommen von deiner Garmin-Uhr. Noch sind keine Messwerte da.</p><div class="reihe"><${Knopf} art="haupt-k" onClick=${() => gehe('einstellungen', 'verbindungen')}>Garmin verbinden<//></div></section>`}
    <div class="raster ichf"><${Teil} n="Schlaf" x=${g('Schlaf')}>${hat(S) && html`<${Balken} p=${S.map(([t, v]) => [t, v || 0])} x=${tagX} h=${140} ziel=${wert('schlafziel', 8.5)} />`}<//>
    <${Teil} n="Aktivität" x=${g('Aktivität')}>${hat(A) && html`<${Balken} p=${A.map(([t, v]) => [t, v || 0])} x=${tagX} h=${140} fmtY=${(v) => `${zahl(v / 1000)}k`} />`}<//>
    <${Teil} n="Stress" x=${g('Stress')}>${hat(St) && html`<${Linie} reihen=${[{ p: St }]} x=${(t) => fmt(t, { day: 'numeric', month: 'numeric' })} h=${140} fmtY=${(v) => zahl(v)} band=${L?.von !== undefined ? [Math.max(L.von, Math.min(...sw)), Math.min(L.bis, Math.max(...sw))] : null} />`}<//>
    <${Rat} l=${E.slice(0, 2)} /></div>
    <p class="leise klein">Die Uhr schätzt, sie misst nicht medizinisch. Fühlst du dich länger schlapp, sprich mit deinen Eltern oder einem Arzt.</p>`;
}

/* ---------- Eigene Bewertung: Stimmung 1 bis 10 auf einem Lineal, Energie 1 bis 5 ---------- */
const MOOD = ['', 'Furchtbar', 'Sehr schlecht', 'Schlecht', 'Mäßig', 'Geht so', 'Okay', 'Gut', 'Sehr gut', 'Großartig', 'Perfekt'], ENERGIE = ['', 'Leer', 'Müde', 'Normal', 'Fit', 'Voll'], GEFUEHLE = ['Glücklich', 'Ruhig', 'Dankbar', 'Motiviert', 'Stolz', 'Gestresst', 'Müde', 'Genervt', 'Traurig', 'Einsam'];
const WARUM = { schlecht: ['Warum war der Tag nicht so gut?', ['Stress', 'Streit', 'Zu wenig Schlaf', 'Krank', 'Einsam gefühlt', 'Langeweile', 'Überfordert', 'Sorgen gemacht']], gut: ['Was hat den Tag gut gemacht?', ['Zeit mit Freunden', 'Zeit mit Familie', 'Etwas geschafft', 'Sport gemacht', 'Ausgeschlafen', 'Entspannt', 'Gelacht', 'Gutes Essen']] };
const SCHRITT = 62;
function Lineal({ wert: v, tun }) {
  const r = useRef(), [an, sa] = useState(v || 5), selbst = useRef(false), t = useRef(0), letzt = useRef(v), ziel = useRef(0), da = () => Math.max(1, Math.min(10, Math.round(r.current.scrollLeft / SCHRITT) + 1));
  useLayoutEffect(() => { r.current.scrollLeft = ((v || 5) - 1) * SCHRITT; return () => clearTimeout(t.current); }, []);
  useEffect(() => { if (v !== letzt.current && !selbst.current) r.current.scrollLeft = ((v || 5) - 1) * SCHRITT; letzt.current = v; }, [v]);
  /* Der Wert gilt sofort, sonst speichert ein schneller Tipp auf „Speichern“ noch den alten */
  const fertig = () => { if (!selbst.current || !r.current) return; tun(ziel.current || da()); selbst.current = false; ziel.current = 0; }, roll = () => { sa(da()); if (selbst.current && !ziel.current) tun(da()); clearTimeout(t.current); t.current = setTimeout(fertig, 180); }, beginn = () => { selbst.current = true; ziel.current = 0; };
  const tippe = (n) => { beginn(); if (da() === n) fertig(); else { ziel.current = n; tun(n); r.current.scrollTo({ left: (n - 1) * SCHRITT, behavior: 'smooth' }); clearTimeout(t.current); t.current = setTimeout(fertig, 500); } };
  return html`<div class="lineal"><p aria-live="polite"><b>${v || selbst.current ? an : '–'}</b><span>${v || selbst.current ? MOOD[an] : 'Schieb oder tippe'}</span></p><div class="linealf"><i aria-hidden="true"></i><div ref=${r} class="linealr" onScroll=${roll} onPointerDown=${beginn} onTouchStart=${beginn} onWheel=${beginn}>${Array.from({ length: 10 }, (_, i) => html`<button type="button" key=${i} aria-pressed=${v === i + 1} aria-label=${`${i + 1}, ${MOOD[i + 1]}`} onClick=${() => tippe(i + 1)}>${i + 1}</button>`)}</div></div></div>`;
}
const Chips = ({ l, an, tun }) => html`<div class="reihe">${l.map((x) => html`<button type="button" class="chip" key=${x} aria-pressed=${an.includes(x)} onClick=${() => tun(an.includes(x) ? an.filter((y) => y !== x) : [...an, x])}>${x}</button>`)}</div>`;
/* Angefangenes bleibt beim Wechsel des Tages oder Reiters erhalten, aber nur bis zur Sperre und nur im Arbeitsspeicher */
const entwurf = new Map(); T.beiTresor(() => { if (!T.istOffen()) entwurf.clear(); });
const stimmung = (m) => (m <= 4 ? 'schlecht' : m >= 8 ? 'gut' : '');
function Bogen({ tag }) {
  const id = `st-${tag}`, alt = T.lies(id), da = alt?.mood > 0, [, neu] = useState(0), [l, sl] = useState(false), e = entwurf.get(id), b = e || alt || {}, art = stimmung(b.mood);
  const set = (o) => { entwurf.set(id, { ...(entwurf.get(id) || T.lies(id) || {}), ...o }); neu((n) => n + 1); }, zu = () => { entwurf.delete(id); neu((n) => n + 1); };
  const los = async () => { sl(true); try { await T.schreib({ ...entwurf.get(id), id, sorte: 'stimmung', tag, zeit: Date.now() }); entwurf.delete(id); toast('Bewertung gespeichert'); } catch (x) { if (T.istOffen()) toast(x?.msg || 'Speichern ging nicht. Versuch es noch einmal.', { art: 'warn' }); } sl(false); };
  if (da && !e) return html`<button type="button" class="ichfest" onClick=${() => set({})}><b class="gross">${b.mood}</b><span><b>${MOOD[b.mood]}</b>${[b.energie && `Energie: ${ENERGIE[b.energie]}`, [...(b.gruende || []), ...(b.gefuehle || [])].join(', '), b.notiz].filter(Boolean).map((x) => html`<span>${x}</span>`)}<small>Gespeichert. Tippe hier, um etwas zu ändern.</small></span></button>`;
  return html`<${Lineal} wert=${b.mood} tun=${(mood) => mood !== (entwurf.get(id) || b).mood && set({ mood, ...(stimmung(mood) !== stimmung((entwurf.get(id) || b).mood) ? { gruende: [] } : {}) })} />
    ${b.mood > 0 && html`<div class="feld"><span>Energie${b.energie ? `: ${ENERGIE[b.energie]}` : ''}</span><div class="energie">${[1, 2, 3, 4, 5].map((n) => html`<button type="button" key=${n} class=${b.energie >= n ? 'an' : ''} aria-label=${ENERGIE[n]} aria-pressed=${b.energie === n} onClick=${() => set({ energie: b.energie === n ? 0 : n })}><i></i></button>`)}</div></div>
      ${art && html`<div class="feld"><span>${WARUM[art][0]}</span><${Chips} l=${WARUM[art][1]} an=${b.gruende || []} tun=${(gruende) => set({ gruende })} /></div>`}
      <details open=${!!(alt?.gefuehle?.length || alt?.notiz)}><summary>Gefühle und Notiz</summary><div class="stapel"><${Chips} l=${GEFUEHLE} an=${b.gefuehle || []} tun=${(gefuehle) => set({ gefuehle })} /><textarea aria-label="Notiz" placeholder="Notiz" value=${b.notiz || ''} onInput=${(x) => set({ notiz: x.target.value })}></textarea></div></details>`}
    <div class="reihe"><${Knopf} art="haupt-k" disabled=${!b.mood || l} onClick=${los}>${l ? 'Speichert …' : 'Speichern'}<//>${e && html`<${Knopf} art="still" onClick=${zu}>${da ? 'Abbrechen' : 'Verwerfen'}<//>`}${da && html`<${Sicher} art="klein still" frage="Bewertung löschen?" tun=${() => { zu(); T.weg(id); }}>Löschen<//>`}</div>
    <small class="leise">Zählt für diesen Tag ${EIGEN} %, sobald du speicherst.</small>`;
}
const Bewertungen = () => { const l = T.alle('stimmung').filter((x) => x.mood).sort((a, b) => (a.tag < b.tag ? 1 : -1)); return html`<div class="liste">${l.map((b) => html`<div class="zeile" key=${b.tag}><div><b>${b.mood}, ${MOOD[b.mood]}</b><small>${[fmt(b.tag, { weekday: 'long', day: 'numeric', month: 'long' }), b.energie && `Energie: ${ENERGIE[b.energie]}`, ...(b.gruende || []), ...(b.gefuehle || []), b.notiz].filter(Boolean).join(', ')}</small></div><${Sicher} art="klein still" frage="Löschen?" aria-label="Löschen" tun=${() => T.weg(b.id)} /></div>`)}${!l.length && html`<p class="leise">Noch keine Bewertungen.</p>`}</div>`; };
function Bewertung() {
  const [g, sg] = useState(0), tag = plus(heute(), -g), n = T.alle('stimmung').filter((x) => x.mood).length;
  return html`<${Karte} titel="Wie geht es dir?" rechts=${n > 0 && html`<${Knopf} art="klein still" onClick=${() => imTresor('Deine Bewertungen', Bewertungen)}>Frühere<//>`}><${Segment} name="Tag" wert=${g} tun=${sg} optionen=${[[0, 'Heute'], [1, 'Gestern']]} /><${Bogen} key=${tag} tag=${tag} /><//>`;
}

/* ---------- Bildschirmzeit: Das iPhone gibt sie an keine Webseite heraus, deshalb eintragen oder als Bildschirmfoto unter „Dein Bild“ (sorte 'schirm', n: Tage bis tag) ---------- */
const SchirmListe = () => { const l = T.alle('schirm').sort((a, b) => (a.tag < b.tag ? 1 : -1)); return html`<div class="liste">${l.map((e) => html`<div class="zeile" key=${e.id}><div><b>${stdMin(e.min)}</b><small>${e.n > 1 ? `Schnitt der 7 Tage bis ${fmt(e.tag)}` : fmt(e.tag, { weekday: 'long', day: 'numeric', month: 'long' })}</small></div><${Sicher} art="klein still" frage="Löschen?" aria-label="Löschen" tun=${() => T.weg(e.id)} /></div>`)}${!l.length && html`<p class="leise">Noch nichts eingetragen.</p>`}</div>`; };
function SchirmForm({ id, tag, n, da }) {
  const [f, sf] = useState(da ? { h: Math.floor(da.min / 60), m: da.min % 60 } : { h: '', m: '' });
  const los = async (e) => { e.preventDefault(); const min = (+f.h || 0) * 60 + (+f.m || 0); if (f.h === '' && f.m === '') return toast('Trag Stunden oder Minuten ein.', { art: 'warn' }); if (min > 1440) return toast('Ein Tag hat nur 24 Stunden.', { art: 'warn' }); try { await T.schreib({ id, sorte: 'schirm', tag, min, n, zeit: Date.now() }); toast('Gespeichert'); } catch (x) { if (T.istOffen()) toast(x?.msg || 'Speichern ging nicht.', { art: 'warn' }); } };
  return html`<form class="reihe eng ichsf" onSubmit=${los}><input type="number" inputmode="numeric" min="0" max="24" aria-label="Stunden" value=${f.h} onInput=${(e) => { const h = e.target.value; sf((x) => ({ ...x, h })); }} /><span>Std.</span><input type="number" inputmode="numeric" min="0" max="59" aria-label="Minuten" value=${f.m} onInput=${(e) => { const m = e.target.value; sf((x) => ({ ...x, m })); }} /><span>Min.</span><${Knopf} art="haupt-k" type="submit">${da ? 'Ändern' : 'Eintragen'}<//></form>`;
}
function Schirm({ r }) {
  const [n, sn] = useState(1), tag = plus(heute(), -1), id = `${n > 1 ? 'bw' : 'bz'}-${tag}`, da = T.lies(id), jetzt = r.F.find((x) => x.k === 'schirm'), l = T.alle('schirm').length;
  return html`<${Karte} titel="Bildschirmzeit" rechts=${l > 0 && html`<${Knopf} art="klein still" onClick=${() => imTresor('Deine Bildschirmzeit', SchirmListe)}>Frühere<//>`}>${jetzt.w !== null && html`<p class="leise">${jetzt.t}, das ergibt ${jetzt.w}.</p>`}
    <${Segment} name="Zeitraum der Bildschirmzeit" wert=${n} tun=${sn} optionen=${[[1, 'Gestern'], [7, 'Schnitt der Woche']]} />
    <${SchirmForm} key=${id + (da?.min ?? '')} id=${id} tag=${tag} n=${n} da=${da} />
    <p class="leise klein">Steht in den iPhone-Einstellungen unter „Bildschirmzeit“. Einmal pro Woche der Tagesdurchschnitt reicht. Statt zu tippen kannst du unter <a href="#/ich/bild">Dein Bild</a> ein Bildschirmfoto hineinlegen.</p><//>`;
}

/* ---------- Termine: heutige Wirkung und feste Termine ---------- */
const TerminWirkung = ({ e }) => html`<p><b class="gross">${e.w}</b></p><p>Neutral ist 65. Dazu kommt an diesem Tag:</p><div class="liste">${e.G.map(([n, v]) => html`<div class="zeile" key=${n}><div><b>${n[0].toUpperCase() + n.slice(1)}</b></div><span class="ichw">${v > 0 ? '+' : ''}${v}</span></div>`)}${!e.G.length && html`<p class="leise">Nichts, was ihn verändert.</p>`}</div>`;
const hatFest = (kal) => { const o = {}; for (let i = -6; i < 15; i++) for (const e of kal.tag(plus(heute(), i), { stunden: false })) if (['termin', 'abo', 'training'].includes(e.art) && e.t) o[klasse(e)] = 1; return o; };
function FestZeile({ n }) {
  const [w, sw] = useState([]), [z, sz] = useState({ von: '', bis: '' }), los = () => { for (const d of w) setze('termine', { art: 'termin', t: n, tag: plus(heute(), (d - wtag(heute()) + 7) % 7), von: z.von, bis: z.bis, ort: '', notiz: '', wdh: 'woche', erinnern: '', farbe: '' }); toast(`${n} steht jetzt im Kalender`); };
  return html`<div class="stapel eng-st"><b>${n}</b><div class="wtage">${TG.map((t, i) => html`<button type="button" class="chip" key=${t} aria-label=${TAGE[i]} aria-pressed=${w.includes(i)} onClick=${() => sw(w.includes(i) ? w.filter((x) => x !== i) : [...w, i])}>${t}</button>`)}</div>${w.length > 0 && html`<div class="reihe eng"><input type="time" aria-label="Von" value=${z.von} onInput=${(e) => sz({ ...z, von: e.target.value })} /><span>bis</span><input type="time" aria-label="Bis" value=${z.bis} onInput=${(e) => sz({ ...z, bis: e.target.value })} /><${Knopf} art="klein haupt-k" onClick=${los}>Eintragen<//></div>`}</div>`;
}
function Termine({ R, kal }) {
  const l = R.termine(heute()), F = hatFest(kal), fehlt = wert('ichFesteAus') ? [] : [!F.sport && sportart(), !F.musik && wert('instrument', 'Klavier')].filter(Boolean), oeffne = (e) => imTresor(e.t, ({ zu }) => html`<${TerminWirkung} e=${e} />${e.ref && html`<div class="reihe"><${Knopf} art="klein" onClick=${() => { zu(); dialog('Termin', TerminDialog, { p: { x: hole('termine', e.ref), tag: heute() } }); }}>Termin ändern<//></div>`}`);
  let naechst = null; if (!l.length) for (let i = 1; i < 8 && !naechst; i++) { const x = R.termine(plus(heute(), i)).find((e) => e.k !== 'sonst'); if (x) naechst = [x.t, relativ(plus(heute(), i))]; }
  return html`<${Karte} titel="Termine heute">${l.length ? html`<div class="liste">${l.map((e) => html`<button type="button" class="zeile" key=${e.t + e.von} onClick=${() => oeffne(e)}><div><b>${e.t}</b><small>${[e.von && `${e.von}${e.bis ? ` bis ${e.bis}` : ''}`, e.w >= 75 ? 'tut dir heute wahrscheinlich gut' : e.w >= 55 ? 'ungefähr neutral' : 'heute eher anstrengend'].filter(Boolean).join(', ')}</small></div><span class="ichw">${e.w}</span></button>`)}</div>` : html`<p class="leise">Heute steht nichts an.${naechst ? ` Als Nächstes: ${naechst[0]}, ${naechst[1]}.` : ''}</p>`}
    ${fehlt.length > 0 && html`<div class="kikasten stapel"><p>Hast du feste Termine? Tippe die Wochentage an, dann rechnen sie jede Woche mit.</p>${fehlt.map((n) => html`<${FestZeile} n=${n} key=${n} />`)}<div class="reihe"><${Knopf} art="klein still" onClick=${() => setWert('ichFesteAus', true)}>Brauche ich nicht<//></div></div>`}<//>`;
}
export function Mental({ R, kal }) {
  const r = R.bereich('mental'), zeit = useZeit(), E = empfehlungen(R, kal).filter((x) => x.b.includes('mental')), tief = Array.from({ length: 7 }, (_, i) => T.lies(`st-${plus(heute(), -i)}`)).filter((b) => b?.mood && b.mood <= 3).length;
  return html`<${Kreise} R=${R} zeit=${zeit} r=${r} unten=${html`<${Einfluss} r=${r} />`} />
    ${tief >= 3 && html`<div class="kikasten"><p><b>Die letzten Tage waren für dich oft schwer.</b></p><p>Sprich mit jemandem, dem du vertraust. Die Nummer gegen Kummer erreichst du kostenlos unter <a href="tel:116111">116 111</a>, die Telefonseelsorge jederzeit unter <a href="tel:08001110111">0800 1110111</a>. Bei akuter Gefahr wähle 112.</p></div>`}
    <div class="raster"><div class="ichsp"><${Bewertung} /><${Faktoren} r=${r} eigen=${html`<div class="ichgr fest"><span>Deine Bewertung</span><div class="fort"><i style=${`width:${r.eigen || 0}%`}></i></div><b>${r.eigen ?? '–'}</b></div>`} kind=${html`<p class="leise klein">${r.eigen === null ? `Bewertest du den Tag, zählt das ${EIGEN} %. Ohne Bewertung zählen nur die Daten.` : r.daten === null ? 'Heute zählt nur deine Bewertung, weil Daten fehlen.' : `Daten ${r.daten}, deine Bewertung ${r.eigen}. Sie zählt heute ${EIGEN} %.`}</p>`} /></div><div class="ichsp"><${Schirm} r=${r} /><${Termine} R=${R} kal=${kal} /><${Rat} l=${E.slice(0, 2)} /></div></div>
    <p class="leise klein">Eine Schätzung aus deinen Tagen, keine Diagnose. Wie es dir wirklich geht, weißt du selbst am besten.</p>`;
}

/* ---------- Leistung ---------- */
export function Leistung({ R, kal }) {
  const r = R.bereich('leistung'), zeit = useZeit(), E = empfehlungen(R, kal).filter((x) => x.b.includes('leistung'));
  return html`<${Kreise} R=${R} zeit=${zeit} r=${r} unten=${html`<${Einfluss} r=${r} />`} /><div class="raster"><div><${Faktoren} r=${r} /></div><div><${Rat} l=${E.slice(0, 2)} /></div></div>`;
}
