/* Einstieg: Rahmen, Navigation, Anmeldung */
import { html, render, Icon, Knopf, Feld, Segment, Ebenen, dialog, toast, cx, useState, useEffect, useRef, useLayoutEffect } from './kern/ui.js';
import { REITER } from './kern/anpassen.js';
import { useErrorBoundary } from './lib/preact.js';
import { starten, useStore, wert, setWert, import_, setze, liste } from './kern/store.js';
import { konto, beiKonto, anmelden, registrieren, passwortVergessen } from './kern/konto.js';
import { workerStand } from './kern/ki.js';
import { NeuKnopf } from './kern/neuladen.js';
import { Assistent, Frag } from './assistent.js';
import { Suche, Neu } from './suche.js';
import { wache } from './kern/erinnern.js';
import { useUhr, halt, weiter } from './kern/stoppuhr.js';
import { useSpieler, spiele, still } from './kern/spieler.js';
import { dauer } from './kern/zeit.js';
import { leiste, zaehle } from './kern/jarvis.js';
import { useBericht, probleme, neue, alsGesehen, pruefen, pruefWache, naechste, ZEITEN } from './kern/pruefung.js';

export const BEREICHE = [['heute', 'Überblick', 'house'], ['schule', 'Schule', 'graduation-cap'], ['musik', 'Musik', 'music'], ['schach', 'Schach', 'chess-knight'], ['sport', 'Sport', 'dumbbell'], ['social', 'Social', 'clapperboard'], ['ich', 'Ich', 'ich']];
const laden = { heute: () => import('./bereiche/heute.js'), schule: () => import('./bereiche/schule.js'), musik: () => import('./bereiche/musik.js'), sport: () => import('./bereiche/sport.js'), social: () => import('./bereiche/social.js'), schach: () => import('./bereiche/schach.js'), ich: () => import('./bereiche/ich.js'), einstellungen: () => import('./einstellungen.js') };

/* ---------- Weg: #/schule/karten ---------- */
export const weg = () => { const [, b, u, ...r] = location.hash.split('/'); return { b: laden[b] ? b : 'heute', u: u || '', r: r.map(decodeURIComponent) }; };
export const gehe = (b, u = '', ...r) => { const h = `#/${b}${u ? '/' + u : ''}${r.length ? '/' + r.map(encodeURIComponent).join('/') : ''}`; if (location.hash === h) return scrollTo({ top: 0, behavior: 'smooth' }); location.hash = h; };
globalThis.tagwerk = { gehe };                // für Module, die app.js nicht einbinden können

/* ---------- Einrichtungslink: #einrichtung=<Daten>, nur im Browser gelesen ---------- */
function einrichtung() {
  const m = location.hash.match(/^#einrichtung=([\w-]+)$/); if (!m) return;
  try { sessionStorage.setItem('tagwerk.einrichtung', m[1]); } catch {} history.replaceState(null, '', location.pathname + '#/heute');
}
export async function einrichten() {
  let r; try { r = sessionStorage.getItem('tagwerk.einrichtung'); } catch {} if (!r) return;
  let o; try { o = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(r.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)))); } catch { sessionStorage.removeItem('tagwerk.einrichtung'); return toast('Der Einrichtungslink ist unvollständig.', { art: 'warn' }); }
  const ok = await dialog('Deine Voreinstellungen', ({ zu }) => html`<p>Dieser Link trägt ein, was du beim Bau schon genannt hast:</p><ul class="text">${(o.was || []).map((x) => html`<li>${x}</li>`)}</ul><p class="leise">Es wird nichts gelöscht. Du kannst alles danach ändern.</p><div class="finfuss"><${Knopf} art="haupt-k" i="check" onClick=${() => zu(true)}>Übernehmen<//><${Knopf} art="still" onClick=${() => zu(false)}>Jetzt nicht<//></div>`);
  if (ok === undefined) return; sessionStorage.removeItem('tagwerk.einrichtung');
  if (ok) { for (const k in o.ein || {}) setWert(k, o.ein[k]); for (const k in o.daten || {}) for (const x of o.daten[k]) if (!liste(k).some((y) => y.id === x.id)) setze(k, x); toast('Voreinstellungen übernommen'); }
}

/* ---------- Anmeldung ---------- */
export function Anmeldung({ zu, ohne }) {
  const [neu, s] = useState(false), [f, sf] = useState(''), [ok, so] = useState(''), [l, sl] = useState(false);
  const los = async (e) => {
    e.preventDefault(); const m = e.target.mail.value.trim(), p = e.target.pass.value; sl(true); sf(''); so('');
    try { await (neu ? registrieren : anmelden)(m, p); zu?.(true); } catch (x) { sf(x.msg || 'Das hat nicht geklappt.'); } sl(false);
  };
  const verg = async (e) => { const m = e.target.closest('form').mail.value.trim(); if (!m) return sf('Gib zuerst deine E-Mail-Adresse ein.'); try { await passwortVergessen(m); } catch (x) { if (x.code !== 'EMAIL_NOT_FOUND') return sf(x.msg); } sf(''); so('Wenn es dieses Konto gibt, kommt gleich eine E-Mail mit einem Link. Schau auch im Spam-Ordner nach.'); };
  return html`<form class="stapel" onSubmit=${los}><${Segment} name="Anmelden oder registrieren" wert=${neu} tun=${s} optionen=${[[false, 'Anmelden'], [true, 'Konto erstellen']]} />
    <${Feld} name="E-Mail"><input name="mail" type="email" autocomplete="username" required /><//><${Feld} name=${neu ? 'Passwort (mindestens 8 Zeichen)' : 'Passwort'}><input name="pass" type="password" autocomplete=${neu ? 'new-password' : 'current-password'} minlength=${neu ? 8 : 1} required /><//>
    ${f && html`<p class="rot fett" role="alert">${f}</p>`}${ok && html`<p class="gut" role="status">${ok}</p>`}
    <div class="reihe"><button class="knopf haupt-k" disabled=${l}>${l ? 'Einen Moment …' : neu ? 'Konto erstellen' : 'Anmelden'}</button>${!neu && html`<${Knopf} art="still" onClick=${verg}>Passwort vergessen?<//>`}</div>${ohne}</form>`;
}
const Start = ({ ohne }) => html`<main class="start heute"><div><div class="stapel" style="gap:22px"><h1>Tagwerk</h1><p class="mittel" style="font-weight:560;max-width:22em">Dein Tag an einem Ort: Bus, Stundenplan, Tests, Klavier, Schach und Gesundheit.</p><div class="felder5">${BEREICHE.map(([k, , i]) => html`<i class=${k}><${Icon} n=${i} g=${34} /></i>`)}</div></div>
  <div class="karte" style="padding:24px"><h2 class="mittel">Willkommen</h2><${Anmeldung} ohne=${html`<hr style="border:0;border-top:1px solid var(--rand);width:100%" /><${Knopf} onClick=${ohne}>Ohne Konto nur auf diesem Gerät<//><p class="leise klein">Mit Konto sind deine Daten auf iPhone und iPad gleich. Sie liegen dann bei Google Firebase, andere Nutzer sehen sie nicht. Der Betreiber dieser Seite könnte sie technisch einsehen.</p>`} /></div></div></main>`;

/* ---------- Glocke ---------- */
const wann = (t) => new Date(t).toLocaleString('de-DE', { weekday: 'short', hour: '2-digit', minute: '2-digit' });
function Pruefung({ zu }) {
  const b = useBericht(), p = probleme(), gut = b.punkte.filter((x) => x.art === 'gut'), aus = b.punkte.filter((x) => x.art === 'aus'); useEffect(() => { alsGesehen(); }, [b.zeit]);
  const Z = ({ x }) => html`<div class="zeile"><span class=${'pzeichen ' + x.art}><${Icon} n=${x.art === 'gut' ? 'check' : x.art === 'aus' ? 'minus' : 'triangle-alert'} g=${18} /></span><div><b>${x.name}</b><small>${x.text}</small></div>${x.ziel && x.art !== 'gut' && html`<${Knopf} art="klein" onClick=${() => { zu(); gehe(...x.ziel); }}>Ansehen<//>`}</div>`;
  return html`<p class="mittel">${!b.zeit ? (b.laeuft ? 'Die erste Prüfung läuft.' : 'Noch nicht geprüft.') : p.length ? `${p.length} ${p.length === 1 ? 'Punkt braucht' : 'Punkte brauchen'} deine Aufmerksamkeit` : 'Alles in Ordnung'}</p>
    ${p.length > 0 && html`<div class="liste">${p.map((x) => html`<${Z} x=${x} key=${x.id} />`)}</div>`}
    ${gut.length > 0 && html`<details open=${!p.length}><summary class="fett">${gut.length} ohne Probleme</summary><div class="liste">${gut.map((x) => html`<${Z} x=${x} key=${x.id} />`)}</div></details>`}${aus.length > 0 && html`<details><summary class="fett">${aus.length} nicht eingerichtet</summary><div class="liste">${aus.map((x) => html`<${Z} x=${x} key=${x.id} />`)}</div></details>`}
    <p class="leise klein">${b.zeit ? `Zuletzt geprüft: ${wann(b.zeit)}. ` : ''}Nächste Prüfung: ${wann(naechste())}. Geprüft wird täglich um ${ZEITEN.map((z) => +z.slice(0, 2)).join(', ').replace(/, (\d+)$/, ' und $1')} Uhr. War die Seite zu, holt sie die Prüfung beim Öffnen nach.</p>
    <div class="finfuss"><${Knopf} art="haupt-k" i="refresh-cw" disabled=${b.laeuft} onClick=${() => pruefen()}>${b.laeuft ? 'Prüft …' : 'Jetzt prüfen'}<//></div>`;
}
function Glocke() { useBericht(); const n = neue(), p = probleme().length; return html`<button type="button" class="glocke" aria-label=${p ? `Prüfung: ${p} ${p === 1 ? 'Problem' : 'Probleme'}` : 'Prüfung: alles in Ordnung'} onClick=${() => dialog('Prüfung', Pruefung)}><${Icon} n="bell" />${n > 0 ? html`<i class="neu">${n}</i>` : p > 0 ? html`<i></i>` : ''}</button>`; }

/* ---------- Rahmen ---------- */
export const Werkzeuge = ({ b }) => html`<div class="werkzeug"><${NeuKnopf} /><button type="button" aria-label="Neu eintragen" onClick=${() => dialog('Neu', Neu, { p: { b } })}><${Icon} n="plus" g=${24} /></button><button type="button" aria-label="Suchen" onClick=${() => dialog('Suche', Suche)}><${Icon} n="search" /></button><${Glocke} /><button type="button" aria-label="Einstellungen" onClick=${() => gehe('einstellungen')}><${Icon} n="settings" /></button><button type="button" class="ki" onClick=${() => assistent(b)}><${Icon} n="sparkles" g=${19} />Jarvis</button></div>`;
export const assistent = (b = 'heute', p = {}) => dialog('Jarvis', Assistent, { class: 'breitf ' + b, p: { b, ...p } });
globalThis.tagwerk.assistent = assistent;
const Reiter = ({ b, l, u, name }) => {
  const r = useRef(); useLayoutEffect(() => { const e = r.current.querySelector('[aria-current]'); if (e) r.current.scrollLeft = e.offsetLeft - (r.current.clientWidth - e.offsetWidth) / 2; }, [b, u]);
  return html`<nav class="reiter" ref=${r} aria-label=${name}>${l.map(([k, t]) => html`<button type="button" key=${k} aria-current=${u === k ? 'page' : null} onClick=${() => gehe(b, k)}>${t}</button>`)}</nav>`;
};
const bName = (b, t) => wert('bereiche', { name: {} }).name?.[b] || t;
/* Kopf eines Bereichs mit Reitern. Ein Reiter ist [Seite, Name] oder [Seite, Name, [[Seite, Name], …]] mit Unterseiten,
   die als zweite Zeile erscheinen. allein: keine zweite Zeile, z. B. wenn ein einzelnes Stück offen ist */
export const Kopf = ({ b, titel, reiter, u, bild, allein, children }) => { if (reiter) REITER[b] = reiter.flatMap(([k, t, s]) => s || [[k, t]]); const weg_ = wert('reiterAus', {})[b] || [], G = (reiter || []).map(([k, t, s]) => [t, (s || [[k, t]]).filter(([q]) => !q || q === u || !weg_.includes(q))]).filter((x) => x[1].length), da = G.find((x) => x[1].some(([q]) => q === u)); return html`<header class="kopf"><div class="innen"><div class="oben"><h1>${BEREICHE.some((x) => x[0] === b && x[1] === titel) ? bName(b, titel) : titel}</h1><${Werkzeuge} b=${b} /></div>${children}</div>${bild}<div class="innen">${reiter && html`<${Reiter} b=${b} l=${G.map(([t, s]) => [s[0][0], t])} u=${da?.[1][0][0]} name=${titel} />`}</div></header>${!u && !['einstellungen', 'ich'].includes(b) && html`<${Frag} b=${b} />`}${!allein && da?.[1].length > 1 && html`<div class="innen unterl"><${Segment} class="unter" name="Seite" wert=${u} tun=${(k) => gehe(b, k)} optionen=${da[1]} /></div>`}`; };

const Sicherung = ({ children }) => { const [f, zurueck] = useErrorBoundary((e) => console.error(e)); return f ? html`<div class="innen" style="padding-top:80px"><div class="karte"><h2>Hier ist etwas schiefgegangen</h2><p class="leise">Deine Daten sind davon nicht betroffen. ${String(f.message || f)}</p><div class="reihe"><${Knopf} art="haupt-k" onClick=${zurueck}>Noch einmal versuchen<//><${Knopf} onClick=${() => location.reload()}>Seite neu laden<//></div></div></div>` : children; };
/* Laufende Uhr und Radio bleiben in jedem Bereich sichtbar */
function Laeuft({ w }) {
  const u = useUhr(), r = useSpieler(), z = { ueben: ['musik', 'ueben'] }[u?.art], da = u && z && !(w.b === z[0] && w.u === z[1]);
  if (!da && !r) return null;
  return html`<div class="laeuft">${r && !(w.b === 'musik' && w.u === 'hoeren') && html`<div><button type="button" onClick=${() => gehe('musik', 'hoeren')}><${Icon} n="radio" g=${18} />${r.n.slice(0, 22)}</button><button type="button" aria-label="Radio anhalten oder weiter" onClick=${() => spiele(r)}><${Icon} n=${r.zustand === 'an' ? 'pause' : 'play'} g=${18} /></button><button type="button" aria-label="Radio beenden" onClick=${still}><${Icon} n="x" g=${18} /></button></div>`}${da && html`<div><button type="button" onClick=${() => gehe(...z)}><${Icon} n="timer" g=${18} />${dauer(u.arbeit ? u.rest : u.sek)}</button><button type="button" aria-label=${u.laeuft ? 'Uhr anhalten' : 'Uhr weiter'} onClick=${u.laeuft ? halt : weiter}><${Icon} n=${u.laeuft ? 'pause' : 'play'} g=${18} /></button></div>`}</div>`;
}
/* Hover-Effekte nur, solange Maus oder Touchpad benutzt wird. Beim Tippen bleibt so nichts hängen */
for (const x of ['pointerover', 'pointerdown']) addEventListener(x, (e) => document.documentElement.classList.toggle('maus', e.pointerType === 'mouse'), { passive: true });
const module = {};
/* Die übrigen Bereiche laden, sobald die Seite steht und nichts zu tun ist. Der Wechsel ist dann sofort da */
const vorladen = async () => { const ruhe = () => new Promise((r) => (globalThis.requestIdleCallback ? requestIdleCallback(r, { timeout: 4000 }) : setTimeout(r, 400))), aus = wert('bereiche', { aus: [] }).aus || []; for (const k of [...leiste(), ...BEREICHE.map((x) => x[0])]) if (!module[k] && !aus.includes(k)) { await ruhe(); try { const m = await laden[k](); module[k] ||= m.default; } catch {} } };
function App() {
  useStore(); const [, s] = useState(0), [ohne, so] = useState(() => { try { return !!localStorage.getItem('tagwerk.ohne'); } catch { return false; } }), mal = () => s((x) => x + 1);
  useEffect(() => { const merk = () => { const q = weg(); zaehle(q.b, q.u); }, h = () => { mal(); scrollTo(0, 0); merk(); }, k = beiKonto(() => { mal(); setTimeout(einrichten, 600); }); addEventListener('hashchange', h); merk(); return () => { removeEventListener('hashchange', h); k(); }; }, []);
  const w = weg(), th = wert('modus', 'auto'), L = leiste();      // ein Bereich, der nicht in der Leiste steht, erscheint dort nur, solange er offen ist
  useEffect(() => { th === 'auto' ? delete document.documentElement.dataset.theme : (document.documentElement.dataset.theme = th); }, [th]);
  const M = module[w.b]; useEffect(() => { if (!M) laden[w.b]().then((m) => { module[w.b] = m.default; mal(); }).catch(() => { module[w.b] = () => { throw new Error('Dieser Teil konnte nicht geladen werden. Prüfe dein Internet.'); }; mal(); }); }, [w.b]);
  if (!konto() && !ohne) return html`<${Start} ohne=${() => { try { localStorage.setItem('tagwerk.ohne', '1'); } catch {} so(true); setTimeout(einrichten, 400); }} /><${Ebenen} />`;
  return html`<div class=${w.b === 'einstellungen' ? 'neutral' : w.b}><nav class="leiste" aria-label="Bereiche"><div class="marke" aria-hidden="true"><svg width="44" height="44" viewBox="0 0 44 44"><rect width="44" height="44" rx="13" fill="var(--tinte)" /><path d="M11 29a11 11 0 0 1 22 0" fill="none" stroke="var(--grund)" stroke-width="3.6" stroke-linecap="round" /><circle cx="29.500" cy="20" r="4.600" fill="#f0c95c" /></svg></div>${[...L, ...(L.includes(w.b) ? [] : [w.b])].map((k) => BEREICHE.find((x) => x[0] === k)).filter(Boolean).map(([k, t, i]) => html`<button type="button" key=${k} class=${k} aria-current=${w.b === k ? 'page' : null} onClick=${() => gehe(k)}><${Icon} n=${i} />${bName(k, t)}</button>`)}</nav>
    <main class="haupt"><${Sicherung} key=${w.b}>${M ? html`<${M} u=${w.u} r=${w.r} />` : html`<div class="kopf" style="min-height:220px"></div>`}<//></main><${Laeuft} w=${w} /><${Ebenen} /></div>`;
}
einrichtung();
starten().then(() => { render(html`<${App} />`, document.getElementById('app')); workerStand().then(() => {}); wache(); pruefWache(); setTimeout(vorladen, 1500); setTimeout(() => konto() && wert('proAuftraege', []).length && import('./kern/claudepro.js').then((m) => m.proAnfang()).catch(() => {}), 2500); setTimeout(() => konto() && wert('notenWarten', []).length && import('./bereiche/feinarbeit.js').then((m) => m.nachholen()).catch(() => {}), 9000); setTimeout(() => konto() && import('./bereiche/vorschlag.js').then((m) => m.nachsenden()).catch(() => {}), 20000); if (konto() || localStorage.getItem('tagwerk.ohne')) setTimeout(einrichten, 700); setTimeout(() => import('./kern/tiere.js').then((m) => m.start()).catch(() => {}), 1200); });
/* Die Seite startet immer aus dem Speicher des Geräts. Ob es etwas Neues gibt, wird im Hintergrund geprüft */
const SW = navigator.serviceWorker;
if (SW && (location.protocol === 'https:' || localStorage.getItem('tagwerk.sw'))) {
  let hatte = !!SW.controller, tippte = false, sah = Date.now(); for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => (tippte = true), { once: true });
  const neueFassung = () => { if (!tippte && performance.now() < 9000) return location.reload(); toast('Es gibt eine neue Fassung der Seite.', { knopf: 'Neu laden', tun: () => location.reload(), ms: 15000 }); };
  SW.addEventListener('controllerchange', () => { if (hatte) neueFassung(); hatte = true; }); SW.addEventListener('message', (e) => e.data === 'neu' && neueFassung());
  SW.register('sw.js').then((r) => { const frag = () => { sah = Date.now(); r.active?.postMessage('pruefen'); }; let alt = 0; try { alt = +localStorage.getItem('tagwerk.geprueft') || 0; if (Date.now() - alt > 36e5) { localStorage.setItem('tagwerk.geprueft', Date.now()); setTimeout(frag, 12000); } } catch {} document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - sah > 18e5) { sah = Date.now(); r.update().catch(() => {}); } }); }).catch(() => {});
}
