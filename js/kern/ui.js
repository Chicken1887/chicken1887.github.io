/* Bausteine für die Oberfläche */
import { html, render, useState, useEffect, useRef, useLayoutEffect } from '../lib/preact.js';
import { ICONS } from './icons.js';
import { heute, plus, wtag, montag, fmt, TG, abstand } from './zeit.js';
export { html, useState, useEffect, useRef, useLayoutEffect };
import { useErrorBoundary } from '../lib/preact.js';
export { useMemo, useCallback } from '../lib/preact.js';

export const cx = (...a) => a.filter(Boolean).join(' ');
export const pl = (n, a, b) => `${n} ${n === 1 ? a : b}`;
export const zahl = (n, s = 0) => (n === null || n === undefined || Number.isNaN(+n) ? '–' : (+n).toLocaleString('de-DE', { maximumFractionDigits: s, minimumFractionDigits: 0 }));
export const Icon = ({ n, g = 22, class: c }) => (ICONS[n] || console.error('Symbol fehlt: ' + n), html`<svg class=${cx('ic', c)} width=${g} height=${g} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" dangerouslySetInnerHTML=${{ __html: ICONS[n] || ICONS.circle }}></svg>`);

export const Knopf = ({ i, art, class: c, children, ...p }) => html`<button type="button" class=${cx('knopf', art, !children && 'nur', c)} ...${p}>${i && html`<${Icon} n=${i} g=${20} />`}${children && html`<span>${children}</span>`}</button>`;
/* Fragt vor dem Löschen einmal nach, ohne Fenster */
export function Sicher({ i = 'trash-2', art, frage = 'Wirklich löschen?', tun, children, ...p }) {
  const [da, s] = useState(false);
  useEffect(() => { if (!da) return; const t = setTimeout(() => s(false), 4000); return () => clearTimeout(t); }, [da]);
  return html`<${Knopf} i=${i} art=${cx(art, da && 'rot')} ...${p} onClick=${(e) => { e.stopPropagation(); da ? (s(false), tun()) : s(true); }}>${da ? frage : children}<//>`;
}
export const Karte = ({ titel, i, rechts, class: c, zu, children, ...p }) => html`<section class=${cx('karte', c)} ...${p}>${(titel || rechts) && html`<header class="kkopf">${zu ? html`<button type="button" class="ktitel" onClick=${zu}>${i && html`<${Icon} n=${i} g=${20} />`}<h2>${titel}</h2><${Icon} n="chevron-right" g=${18} /></button>` : html`<div class="ktitel">${i && html`<${Icon} n=${i} g=${20} />`}<h2>${titel}</h2></div>`}${rechts}</header>`}${children}</section>`;
/* Fängt Fehler einer Karte ab, damit der Rest der Seite stehen bleibt. still: dann verschwindet sie nur */
export function Rand({ still, name, children }) { const [f, neu] = useErrorBoundary((e) => console.error(e)); if (!f) return children; return still ? null : html`<section class="karte"><p class="leise">${name ? `„${name}“ lässt` : 'Dieser Teil lässt'} sich gerade nicht anzeigen.</p><div class="reihe"><${Knopf} art="klein" i="refresh-cw" onClick=${neu}>Noch einmal<//></div></section>`; }
export const Leer = ({ i, children, knopf }) => html`<div class="leer">${i && html`<${Icon} n=${i} g=${28} />`}<p>${children}</p>${knopf}</div>`;
export const Segment = ({ wert, tun, optionen, name, class: c }) => html`<div class=${cx('segment', c)} role="group" aria-label=${name}>${optionen.map(([k, t, i]) => html`<button type="button" key=${k} aria-pressed=${wert === k} onClick=${() => tun(k)}>${i && html`<${Icon} n=${i} g=${18} />`}${t}</button>`)}</div>`;
export const Feld = ({ name, hinweis, fehler, breit, children }) => html`<label class=${cx('feld', breit && 'breit')}><span>${name}</span>${children}${fehler ? html`<small class="rot" role="alert">${fehler}</small>` : hinweis && html`<small>${hinweis}</small>`}</label>`;
export const Wahl = ({ optionen, ...p }) => html`<select ...${p}>${optionen.map((o) => { const [k, t] = Array.isArray(o) ? o : [o, o]; return html`<option key=${k} value=${k} selected=${String(p.value) === String(k)}>${t}</option>`; })}</select>`;
export const Schalter = ({ an, tun, children }) => html`<label class="schalter"><input type="checkbox" checked=${!!an} onChange=${(e) => tun(e.target.checked)} /><i></i><span>${children}</span></label>`;
export const Haken = ({ an, tun, name }) => html`<button type="button" class="haken" role="checkbox" aria-checked=${!!an} aria-label=${name} onClick=${(e) => { e.stopPropagation(); tun(!an); }}>${an && html`<${Icon} n="check" g=${18} />`}</button>`;
export const standZeit = (z) => { const d = new Date(z); return d.toLocaleString('de-DE', { ...(d.toDateString() !== new Date().toDateString() && { weekday: 'short' }), hour: '2-digit', minute: '2-digit' }); };
export const Stand = ({ q }) => html`<span class="stand">${q.fehler ? html`<${Icon} n="triangle-alert" g=${14} />${q.fehler}${q.d && q.zeit ? `, Stand ${standZeit(q.zeit)}` : ''}` : q.laedt && !q.zeit ? 'Lädt …' : q.zeit ? `Stand ${standZeit(q.zeit)}` : ''}${q.neu && html`<button type="button" aria-label="Aktualisieren" class=${q.laedt ? 'dreht' : ''} onClick=${q.neu}><${Icon} n="refresh-cw" g=${15} /></button>`}</span>`;

/* ---------- Fenster und Meldungen ---------- */
const ebenen = []; let neuZeichnen = () => {};
/* Die Zurück-Taste schließt das oberste Fenster, statt die Seite zu wechseln. Dafür bekommt jedes offene Fenster einen Eintrag im Verlauf (state.fen: wie viele offen sind).
   angleichen räumt Einträge weg, zu denen es kein Fenster mehr gibt, aber erst nach dem Tipp: Hat der die Seite gewechselt, gibt es dort keinen mehr */
const tief = () => history.state?.fen || 0, auffuellen = () => { while (tief() < ebenen.length) history.pushState({ fen: tief() + 1 }, ''); };
/* history.go wirkt erst später. Geht in der Zwischenzeit ein neues Fenster auf, darf das Ankommen es nicht gleich wieder schließen */
let raeumt = 0; const angleichen = () => { if (!raeumt && tief() > ebenen.length) { raeumt = setTimeout(() => { raeumt = 0; }, 800); history.go(ebenen.length - tief()); } };
addEventListener('popstate', () => { if (raeumt) { clearTimeout(raeumt); raeumt = 0; auffuellen(); return angleichen(); } const n = tief(); if (n > ebenen.length) return angleichen(); while (ebenen.length > n) { const e = ebenen.at(-1); if (e.offen?.()) { history.pushState({ fen: ebenen.length }, ''); return e.fragt(); } e.zu(); } }); setTimeout(angleichen);
/* Kurz nach dem Schließen trifft ein zweiter Tipp sonst die Leiste darunter */
let zuletzt = 0, spur = [], getippt = null; addEventListener('click', (x) => { getippt = { e: x.target.closest?.('button,a,summary,input,[tabindex]'), zeit: Date.now() }; if (Date.now() - zuletzt < 350 && x.detail && x.target.closest?.('nav.leiste')) { x.preventDefault(); x.stopPropagation(); } }, true);
/* Wohin der Fokus nach dem Schließen gehört: auf den Knopf, der das Fenster geöffnet hat (Safari fokussiert Knöpfe beim Tippen nicht, deshalb getippt). Ging ein Fenster aus einem anderen hervor, zählt dessen Knopf (spur).
   Gibt es keinen mehr oder hat die Seite gewechselt, geht er auf die Überschrift */
const koennte = (x) => x?.isConnected && x !== document.body && !x.disabled && x.getClientRects().length > 0;
const zurueckZu = (e) => { const D = [...document.querySelectorAll('dialog.fenster[open]')].at(-1), A = document.activeElement; if (A && A !== document.body && (!D || D.contains(A))) return; ((location.hash === e.wo && e.von.find((x) => koennte(x) && (!D || D.contains(x)))) || D || document.querySelector('main h1'))?.focus({ preventScroll: true }); };
export function dialog(titel, Inhalt, o = {}) {
  return new Promise((ok) => {
    const e = { titel, Inhalt, o, id: Math.random(), wo: location.hash, von: [document.activeElement, Date.now() - (getippt?.zeit || 0) < 1500 && getippt.e, ...(Date.now() - zuletzt < 1500 ? spur : [])], zu: (w) => { const i = ebenen.indexOf(e); if (i < 0) return; ebenen.splice(i, 1); zuletzt = Date.now(); spur = e.von; setTimeout(angleichen); neuZeichnen(); ok(w); for (const ms of [0, 80, 300]) setTimeout(zurueckZu, ms, e); } };
    ebenen.push(e); if (!raeumt) auffuellen(); neuZeichnen();
  });
}
const Fenster = ({ e }) => {
  const r = useRef(), [frag, s] = useState(false), neu = useRef(false);
  /* Ungespeicherte Eingaben: nur in Fenstern, die man mit „Speichern“ oder „Eintragen“ abschließt */
  e.offen = () => neu.current && !e.o.egal && [...(r.current?.querySelectorAll('.finhalt .haupt-k') || [])].some((b) => /Speichern|Eintragen/.test(b.textContent)); e.fragt = () => s(true); const weg = () => (e.offen() ? s(true) : e.zu());
  useEffect(() => { const d = r.current; if (!d.open) { d.showModal(); (d.querySelector('[data-zuerst]') || d).focus({ preventScroll: true }); } return () => d.close(); }, []);
  return html`<dialog ref=${r} tabindex="-1" class=${cx('fenster', e.o.class)} aria-label=${e.titel} onInput=${() => { neu.current = true; }} onCancel=${(x) => { x.preventDefault(); weg(); }} onClose=${() => { if (ebenen.includes(e)) e.offen() ? r.current.showModal() : e.zu(); }} onClick=${(x) => { if (x.target === r.current && !e.o.fest) weg(); }}>
    <div class="fin"><header><h2>${e.titel}</h2><${Meldungen} an=${e === ebenen.at(-1)} /><button type="button" class="knopf nur still" aria-label="Schließen" onClick=${weg}><${Icon} n="x" /></button></header>${frag && html`<div class="verwerf" role="alertdialog" aria-label="Eingaben verwerfen?"><b>Noch nicht gespeichert</b><div class="reihe eng"><${Knopf} art="klein haupt-k" onClick=${() => s(false)}>Weiter bearbeiten<//><${Knopf} art="klein still" onClick=${() => e.zu()}>Verwerfen<//></div></div>`}<div class="finhalt"><${e.Inhalt} zu=${e.zu} ...${e.o.p} /></div></div></dialog>`;
};
/* Immer nur eine Meldung: Warnungen vor denen mit Knopf, die vor reinen Hinweisen. „Rückgängig“ wird so nie verdrängt, ein Hinweis wartet kurz dahinter */
let melde = [], gezeigt = null, seit = 0, uhrM = 0;
const rang = (m) => (m.knopf ? 1 : m.art === 'warn' ? 2 : 0), melderaus = (m) => { melde = melde.filter((x) => x !== m); meldeTakt(); };
function meldeTakt(hoechstens = Infinity) {
  const v = melde.reduce((a, m) => (!a || rang(m) >= rang(a) ? m : a), null), jetzt = Date.now();
  if (gezeigt) gezeigt.ms -= jetzt - seit; clearTimeout(uhrM); gezeigt = v; seit = jetzt; if (v) { v.ms = Math.min(Math.max(1500, v.ms), hoechstens); uhrM = setTimeout(melderaus, v.ms, v); } neuZeichnen();
}
/* Ein offenes Fenster sperrt alles außerhalb, auch „Rückgängig“. Deshalb stehen Meldungen dann in seinem Kopf anstelle des Titels, dort verdecken sie nichts. Die leeren Bereiche sind immer da, sonst liest ein Vorleseprogramm neue Meldungen nicht vor */
const Meldungen = ({ an }) => html`<div class="toasts">${['status', 'alert'].map((rolle) => { const m = an && gezeigt && (gezeigt.art === 'warn') === (rolle === 'alert') ? gezeigt : null; return html`<div role=${rolle} key=${rolle}>${m && html`<div class=${cx('toast', m.art)} key=${m.id}><span>${m.text}</span>${m.knopf && html`<button type="button" onClick=${() => { melderaus(m); m.tun(); }}>${m.knopf}</button>`}</div>`}</div>`; })}</div>`;
export function toast(text, o = {}) {
  const m = { id: Math.random(), text, ...o, ms: o.ms || (o.knopf ? 7000 : 3500) }, r = rang(m);
  melde = [...melde.filter((x) => rang(x) !== r || (x.knopf === 'Neu laden' && m.knopf !== x.knopf)), m]; meldeTakt(!r && melde.length > 1 ? 3000 : Infinity);
}
export function Ebenen() {
  const [, s] = useState(0); useEffect(() => { neuZeichnen = () => s((x) => x + 1); neuZeichnen(); }, []);
  return html`${ebenen.map((e) => html`<${Fenster} key=${e.id} e=${e} />`)}<${Meldungen} an=${!ebenen.length} />`;
}

/* ---------- Diagramme ---------- */
export function useBreite() { const r = useRef(), [b, s] = useState(320); useLayoutEffect(() => { const o = new ResizeObserver(([e]) => s(Math.max(160, Math.round(e.contentRect.width)))); o.observe(r.current); return () => o.disconnect(); }, []); return [r, b]; }
export function Linie({ reihen, von, bis, h = 170, x, fmtY = (v) => zahl(v, 1), band }) {
  const [r, b] = useBreite(), alle = reihen.flatMap((q) => q.p.map((p) => p[1])).filter((v) => v !== null && Number.isFinite(v));
  if (!alle.length) return html`<div ref=${r}><p class="leise">Noch keine Werte.</p></div>`;
  let lo = von ?? Math.min(...alle), hi = bis ?? Math.max(...alle); if (hi - lo < 1e-9) { hi += 1; lo -= von === undefined ? 1 : 0; }
  const L = 40, T = 10, B = 24, n = Math.max(...reihen.map((q) => q.p.length)), X = (i) => L + (n < 2 ? (b - L - 10) / 2 : (i * (b - L - 10)) / (n - 1)), Y = (v) => T + (h - T - B) * (1 - (v - lo) / (hi - lo));
  const marken = [lo, (lo + hi) / 2, hi], schritt = Math.max(1, Math.ceil(n / Math.max(2, Math.floor((b - L) / 74))));
  return html`<div ref=${r} class="dia"><svg width=${b} height=${h} role="img" aria-label=${`Verlauf, zuletzt ${fmtY(reihen[0].p.map((p) => p[1]).filter(Number.isFinite).at(-1) ?? alle.at(-1))}, zwischen ${fmtY(Math.min(...alle))} und ${fmtY(Math.max(...alle))}`}>
    ${band && html`<rect x=${L} width=${b - L - 10} y=${Y(band[1])} height=${Y(band[0]) - Y(band[1])} fill="var(--b)" opacity=".5" rx="6" />`}
    ${marken.map((m) => html`<line x1=${L} x2=${b - 10} y1=${Y(m)} y2=${Y(m)} class="gitter" /><text x=${L - 8} y=${Y(m) + 4} text-anchor="end">${fmtY(m)}</text>`)}
    ${reihen[0].p.map((p, i) => (n - 1 - i) % schritt === 0 && html`<text x=${X(i)} y=${h - 6} text-anchor=${i === n - 1 && n > 1 ? 'end' : 'middle'}>${x ? x(p[0]) : p[0]}</text>`)}
    ${reihen.map((q, k) => { const pts = q.p.map((p, i) => [X(i), p[1]]).filter((p) => p[1] !== null && Number.isFinite(p[1])).map(([a, v]) => [a, Y(v)]); return html`<path d=${'M' + pts.map((p) => p.map((z) => z.toFixed(1)).join(' ')).join('L')} fill="none" stroke=${q.f || (k ? 'var(--leise)' : 'var(--a)')} stroke-width="2.5" stroke-linejoin="round" stroke-dasharray=${q.strich || ''} />${pts.length && html`<circle cx=${pts.at(-1)[0]} cy=${pts.at(-1)[1]} r="4.5" fill=${q.f || (k ? 'var(--leise)' : 'var(--a)')} />`}`; })}
  </svg>${reihen.length > 1 && html`<div class="legende">${reihen.map((q, k) => html`<span><i style=${`background:${q.f || (k ? 'var(--leise)' : 'var(--a)')}`}></i>${q.n}</span>`)}</div>`}</div>`;
}
export function Balken({ p, h = 150, x, fmtY = (v) => zahl(v, 1), ziel, farbe, dicht }) {
  const [r, b] = useBreite(), hi = Math.max(ziel || 0, ...p.map((q) => q[1] || 0), 1e-9), T = 20, B = 24, w = b / p.length, s = dicht ? 1 : Math.max(1, Math.ceil(p.length / (b / 34)));
  return html`<div ref=${r} class="dia"><svg width=${b} height=${h} role="img" aria-label=${`Balken: ${p.filter((q) => q[1] > 0).slice(-7).map(([k, v]) => `${x ? x(k) : k} ${fmtY(v)}`).join(', ') || 'noch keine Werte'}`}>${p.map(([k, v], i) => { const hh = ((h - T - B) * (v || 0)) / hi; return html`<rect x=${i * w + w * 0.16} width=${w * 0.68} y=${h - B - Math.max(hh, 2)} height=${Math.max(hh, 2)} rx=${Math.min(6, w * 0.3)} fill=${v ? (farbe?.(k, v) || 'var(--a)') : 'var(--rand)'} />${v > 0 && w > Math.max(20, String(fmtY(v)).length * 7.6) && html`<text x=${i * w + w / 2} y=${h - B - hh - 6} text-anchor="middle">${fmtY(v)}</text>`}${(p.length - 1 - i) % s === 0 && html`<text x=${i * w + w / 2} y=${h - 6} text-anchor="middle">${x ? x(k) : k}</text>`}`; })}${ziel && html`<line x1="0" x2=${b} y1=${h - B - ((h - T - B) * ziel) / hi} y2=${h - B - ((h - T - B) * ziel) / hi} class="ziel" />`}</svg></div>`;
}
export const Ring = ({ w, g = 92, d = 10, farbe = 'var(--a)', children }) => { const r = (g - d) / 2, u = 2 * Math.PI * r, v = Math.max(0, Math.min(1, w || 0)); return html`<div class="ring" style=${`width:${g}px;height:${g}px`}><svg width=${g} height=${g}><circle cx=${g / 2} cy=${g / 2} r=${r} fill="none" stroke="var(--rand)" stroke-width=${d} />${v > 0 && html`<circle cx=${g / 2} cy=${g / 2} r=${r} fill="none" stroke=${farbe} stroke-width=${d} stroke-linecap="round" stroke-dasharray=${`${u * v} ${u}`} transform=${`rotate(-90 ${g / 2} ${g / 2})`} />`}</svg><div>${children}</div></div>`; };
/* Karten im Raster rücken ab zwei Spalten nach oben auf, sonst bleiben unter kurzen Karten Löcher. Die Reihenfolge bleibt */
export function packe(wurzel) {
  const da = new WeakSet(); let r = 0, vor = false;
  const los = () => { r = 0; const weit = innerWidth >= 640; if (!weit && !vor) return; vor = weit;
    for (const R of wurzel.querySelectorAll('.raster')) { R.classList.toggle('dicht', weit); for (const k of R.children) { if (!da.has(k)) { da.add(k); RO.observe(k); } const z = weit ? `span ${k.offsetHeight ? Math.ceil(k.offsetHeight / 4) + 4 : 1}` : ''; if (k.style.gridRowEnd !== z) k.style.gridRowEnd = z; } } };
  const RO = new ResizeObserver(los); new MutationObserver(() => { r ||= requestAnimationFrame(los); }).observe(wurzel, { childList: true, subtree: true }); addEventListener('resize', los); los();
}
/* Kalender der letzten Wochen, Farbe nach Menge */
export function Waerme({ werte, stufen = [1, 20, 45, 90], einheit = 'Min.' }) {
  const [r, b] = useBreite(), [an, s] = useState(null), n = Math.max(8, Math.min(40, Math.floor((b - 24) / 17))), h = heute(), start = plus(montag(h), -7 * (n - 1));
  return html`<div ref=${r}><div class="waerme" style=${`grid-template-columns:22px repeat(${n},minmax(0,1fr))`}>${TG.map((t, i) => html`<span style=${`grid-row:${i + 1}`}>${i % 2 ? '' : t}</span>`)}${Array.from({ length: n * 7 }, (_, i) => { const t = plus(start, i), v = werte[t] || 0; if (t > h) return null; return html`<i class=${cx('s' + stufen.filter((g) => v >= g).length, t === h && 'jetzt')} style=${`grid-row:${(i % 7) + 1};grid-column:${Math.floor(i / 7) + 2}`} onClick=${() => s(t)}></i>`; })}</div><p class="leise klein">${an ? `${fmt(an, { weekday: 'long', day: 'numeric', month: 'long' })}: ${zahl(werte[an] || 0)} ${einheit}` : 'Tippe auf ein Kästchen, um den Tag zu sehen.'}</p></div>`;
}

/* ---------- Text aus der KI: Überschriften, Listen, fett, Code, Tabellen, Brüche als {Zähler//Nenner} ---------- */
const zeile = (t) => { const o = []; let r = t, m; const re = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*|\[\d{1,2}\]|\[[^\]]+\]\(https?:\/\/[^)\s]+\)|\{[^{}]+?\/\/[^{}]+\})/; while ((m = r.match(re))) { if (m.index) o.push(r.slice(0, m.index)); const x = m[0]; if (x.startsWith('**')) o.push(html`<b>${x.slice(2, -2)}</b>`); else if (x[0] === '{') { const [a, b] = x.slice(1, -1).split('//'); o.push(html`<span class="bruch"><span>${a.trim()}</span><span>${b.trim()}</span></span>`); } else if (x[0] === '`') o.push(html`<code>${x.slice(1, -1)}</code>`); else if (x[0] === '*') o.push(html`<em>${x.slice(1, -1)}</em>`); else if (/^\[\d+\]$/.test(x)) o.push(html`<sup>${x}</sup>`); else { const [, a, u] = x.match(/\[([^\]]+)\]\(([^)]+)\)/); o.push(html`<a href=${u} target="_blank" rel="noopener">${a}</a>`); } r = r.slice(m.index + x.length); } o.push(r); return o; };
export function Text({ t = '', class: c }) {
  const o = [], L = String(t).replace(/\r/g, '').split('\n'); let i = 0;
  while (i < L.length) {
    const z = L[i];
    if (!z.trim()) { i++; continue; }
    if (z.startsWith('```')) { const a = []; i++; while (i < L.length && !L[i].startsWith('```')) a.push(L[i++]); i++; o.push(html`<pre>${a.join('\n')}</pre>`); continue; }
    if (/^#{1,6}\s/.test(z)) { o.push(html`<h4>${zeile(z.replace(/^#+\s*/, ''))}</h4>`); i++; continue; }
    if (/^\s*\|.*\|\s*$/.test(z)) { const a = []; while (i < L.length && /^\s*\|.*\|\s*$/.test(L[i])) a.push(L[i++].trim().slice(1, -1).split('|').map((q) => q.trim())); const b = a.filter((q) => !q.every((w) => /^:?-+:?$/.test(w))); o.push(html`<div class="quer"><table><thead><tr>${b[0].map((q) => html`<th>${zeile(q)}</th>`)}</tr></thead><tbody>${b.slice(1).map((q) => html`<tr>${q.map((w) => html`<td>${zeile(w)}</td>`)}</tr>`)}</tbody></table></div>`); continue; }
    const li = /^\s*(?:[-*•]|\d{1,3}[.)])\s+/;
    if (li.test(z)) { const num = /^\s*\d/.test(z), a = []; while (i < L.length && (li.test(L[i]) || (/^\s{2,}\S/.test(L[i]) && a.length))) { if (li.test(L[i])) a.push(L[i].replace(li, '')); else a[a.length - 1] += ' ' + L[i].trim(); i++; } o.push(num ? html`<ol>${a.map((q) => html`<li>${zeile(q)}</li>`)}</ol>` : html`<ul>${a.map((q) => html`<li>${zeile(q)}</li>`)}</ul>`); continue; }
    if (/^(-{3,}|\*{3,})$/.test(z.trim())) { i++; continue; }
    const a = []; while (i < L.length && L[i].trim() && !/^(#{1,6}\s|```|\s*\|)/.test(L[i]) && !li.test(L[i])) a.push(L[i++]);
    if (!a.length) a.push(L[i++]);
    o.push(html`<p>${a.flatMap((q, k) => (k ? [html`<br />`, ...zeile(q)] : zeile(q)))}</p>`);
  }
  return html`<div class=${cx('text', c)}>${o}</div>`;
}

/* ---------- Dateien und Kleinkram ---------- */
export function speichern(name, inhalt, typ = 'application/json') { const a = document.createElement('a'); a.href = URL.createObjectURL(inhalt instanceof Blob ? inhalt : new Blob([inhalt], { type: typ })); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 8000); }
export const waehlen = (accept, viele) => new Promise((ok) => { const e = document.createElement('input'); e.type = 'file'; e.accept = accept; e.multiple = !!viele; e.style.display = 'none'; document.body.append(e); e.onchange = () => { ok([...e.files]); e.remove(); }; e.addEventListener('cancel', () => { ok([]); e.remove(); }); e.click(); });
export async function kopieren(t, sagt = 'Kopiert') { try { await navigator.clipboard.writeText(t); toast(sagt); return true; } catch { toast('Kopieren ging nicht. Markiere den Text von Hand.', { art: 'warn' }); return false; } }
export async function bildKlein(datei, max = 1400, q = 0.78) { const b = await createImageBitmap(datei), f = Math.min(1, max / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = Math.round(b.width * f); c.height = Math.round(b.height * f); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', q); }
const geladen = {};
export const skript = (src) => (geladen[src] ??= new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { delete geladen[src]; no(new Error('Laden fehlgeschlagen')); }; document.head.append(s); }));
export async function pdfText(datei, seiten = 60, scans = 4) {
  const p = await import('../lib/pdf.mjs'); p.GlobalWorkerOptions.workerSrc = new URL('../lib/pdf.worker.mjs', import.meta.url).href;
  const d = await p.getDocument({ data: await datei.arrayBuffer(), isEvalSupported: false }).promise; let t = ''; const bilder = [];
  for (let i = 1; i <= Math.min(d.numPages, seiten); i++) {
    const s = await d.getPage(i), x = (await s.getTextContent()).items.map((y) => y.str + (y.hasEOL ? '\n' : '')).join('').trim();
    if (x.length > 40) { t += x + '\n\n'; continue; }
    if (bilder.length >= scans) continue;
    const v0 = s.getViewport({ scale: 1 }), v = s.getViewport({ scale: 1400 / Math.max(v0.width, v0.height) }), c = document.createElement('canvas'); c.width = v.width; c.height = v.height; await s.render({ canvasContext: c.getContext('2d'), viewport: v }).promise; bilder.push(c.toDataURL('image/jpeg', 0.75));
  }
  return { text: t.trim(), bilder, seiten: d.numPages };
}
export const mischen = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const FARBEN = ['#8fbfe0', '#e8c25a', '#e79a83', '#93c49e', '#b7a0dd', '#7cc4bf', '#e6a5c0', '#c4b48c', '#a3b1c2', '#e3a75f', '#b5c96a', '#8ea6e6'];
export { render, abstand, wtag };
