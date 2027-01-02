/* Einrichten in fünf Schritten: Stundenplan, Bus, Ort, Chess.com, Garmin. Jeder Schritt lässt sich überspringen, was schon da ist, gilt als erledigt */
import { html, Icon, Knopf, cx, dialog, toast, pl, useState } from '../kern/ui.js';
import { liste, wert, setWert, useStore, abgleich } from '../kern/store.js';
import { konto } from '../kern/konto.js';
import { worker } from '../kern/ki.js';
import { lage } from '../kern/gesund.js';
import { untisApp } from '../kern/quellen.js';
import { standort, useStandort, standortAn } from '../kern/standort.js';

const gehe = (...z) => globalThis.tagwerk.gehe(...z), weg = (k) => setWert('startWeg', { ...wert('startWeg', {}), [k]: 1 });
const S = [
  ['plan', 'Stundenplan', 'graduation-cap', 'Damit weiß Jarvis, wann du aufstehen musst und was ausfällt.', () => !!wert('untis', '') || liste('stunden').length > 0 || !!wert('ohnePlan'), 'Ich habe keinen'],
  ['bus', 'Bus', 'bus', 'Dann siehst du morgens, wann du losgehen musst.', () => (wert('bus', {}).fenster || []).some((f) => f.stop), 'Ich fahre nicht Bus'],
  ['ort', 'Ort', 'cloud-sun', 'Für das Wetter und Haltestellen in deiner Nähe.', () => standort.an || !!wert('ort', null), 'Ohne Wetter'],
  ['schach', 'Chess.com', 'chess-knight', 'Jarvis liest deine öffentlichen Partien. Ein Passwort brauchst du nicht.', () => !!wert('schachname', ''), 'Ich spiele dort nicht'],
  ['garmin', 'Garmin', 'watch', 'Schlaf, Puls und Erholung fließen in deine Empfehlungen ein.', () => lage().length > 0 || (!!worker.stand?.garmin && !!konto()), 'Ich habe keine Garmin-Uhr'],
];
export const offen = () => S.filter(([k, , , , da]) => !da() && !wert('startWeg', {})[k]).map((x) => x[0]);
export const startDialog = (k) => dialog('Einrichten', Start, { p: { k }, egal: 1 });

function Plan({ zu, f }) {
  const [l, sl] = useState(false), an = worker.stand?.untis && konto();
  return html`<div class="stapel">${an && html`<${Knopf} art="haupt-k" i="graduation-cap" disabled=${l} onClick=${async () => { sl(true); try { const L = await untisApp(); setWert('untis', 'app'); toast(`Verbunden, ${pl(L.length, 'Stunde', 'Stunden')} gefunden`); f(); } catch (e) { toast(e?.msg || 'Das hat nicht geklappt.', { art: 'warn' }); } sl(false); }}>${l ? 'Verbindet …' : 'WebUntis verbinden'}<//>`}
    <${Knopf} art=${an ? '' : 'haupt-k'} i="camera" onClick=${async () => { const m = await import('./schule.js'); await m.ausFoto(); if (liste('stunden').length) f(); }}>Foto vom Stundenplan<//><${Knopf} i="pencil" onClick=${() => { zu(); gehe('schule', 'stundenplan', 'neu'); }}>Selbst eintragen<//></div>`;
}
function Ort({ f }) { const s = useStandort(), [m, sm] = useState(null); return html`<div class="stapel"><${Knopf} art="haupt-k" i="map-pin" onClick=${() => { standortAn(); setTimeout(f, 900); }}>Standort benutzen<//>${s.fehler && html`<p class="rot klein">${s.fehler}</p>`}${m ? html`<${m} dann=${f} />` : html`<${Knopf} i="search" onClick=${() => import('./heute.js').then((x) => sm(() => x.OrtWahl))}>Ort suchen<//>`}</div>`; }
function Schach({ f }) { const [m, sm] = useState(null); if (!m) import('./schach.js').then((x) => sm(() => x.NameFeld)); return m ? html`<${m} fertig=${f} />` : html`<p class="leise">Lädt …</p>`; }
const Inhalt = {
  plan: Plan, ort: Ort, schach: Schach,
  bus: ({ f }) => html`<div class="stapel"><${Knopf} art="haupt-k" i="bus" onClick=${async () => { const m = await import('./heute.js'); await dialog('Dein Bus', m.FensterDialog); if ((wert('bus', {}).fenster || []).some((x) => x.stop)) f(); }}>Haltestelle und Linie wählen<//></div>`,
  garmin: ({ zu }) => html`<div class="stapel">${konto() ? html`<p>Dafür braucht es einmal einen Schlüssel von Garmin. Die Schritte stehen unter Verbindungen.</p><${Knopf} art="haupt-k" i="watch" onClick=${() => { zu(); gehe('einstellungen', 'verbindungen'); }}>Schritte ansehen<//>` : html`<p>Das geht nur mit Konto, weil deine Werte sonst nirgends sicher liegen.</p><${Knopf} art="haupt-k" onClick=${async () => { const m = await import('../app.js'); dialog('Anmelden', m.Anmeldung); }}>Anmelden<//>`}</div>`,
};
function Start({ zu, k }) {
  useStore(); const [i, s] = useState(() => { const j = S.findIndex((x) => x[0] === (k || offen()[0])); return j < 0 ? S.length : j; }), weiter = () => s(i + 1), x = S[i], punkte = html`<div class="schrittp" role="img" aria-label=${x ? `Schritt ${i + 1} von ${S.length}` : 'Fertig'}>${S.map((y, j) => html`<i key=${y[0]} class=${cx(y[4]() && 'da', j === i && 'an')}></i>`)}</div>`;
  const O = offen(); if (!x) return html`${punkte}<h3 class="mittel">${O.length ? 'Später geht es hier weiter' : 'Fertig eingerichtet'}</h3>${O.length > 0 && html`<p class="leise">Noch offen: ${S.filter((y) => O.includes(y[0])).map((y) => y[1]).join(', ')}. Du findest das unter „Mehr“.</p>`}<p>${O.length ? 'Schon jetzt' : 'Ab jetzt'} reicht ein Feld. Probier zum Beispiel:</p><div class="stapel eng">${['Zahnarzt Dienstag 15 Uhr', 'Was steht heute an?', 'Erinner mich um 18 Uhr an die Sporttasche'].map((t) => html`<button type="button" class="chip" key=${t} onClick=${() => { zu(); globalThis.tagwerk.assistent('heute', { text: t }); }}>${t}</button>`)}</div><div class="finfuss"><${Knopf} art="haupt-k" onClick=${() => { zu(); gehe('heute'); }}>Zum Überblick<//><${Knopf} art="still" onClick=${() => s(O.length ? S.findIndex((y) => y[0] === O[0]) : 0)}>${O.length ? 'Jetzt weiter einrichten' : 'Noch einmal ansehen'}<//></div>`;
  const I = Inhalt[x[0]], da = x[4]();
  return html`${punkte}<div class="stapel eng" key=${x[0]}><p class="leise klein">Schritt ${i + 1} von ${S.length}</p><h3 class="mittel"><${Icon} n=${x[2]} g=${24} class="inl" /> ${x[1]}</h3><p>${x[3]}</p></div>${da ? html`<p class="gut fett"><${Icon} n="check" g=${18} class="inl" /> Schon eingerichtet</p>` : html`<${I} zu=${zu} f=${weiter} key=${x[0]} />`}
    <div class="finfuss zw">${i > 0 && html`<${Knopf} art="still" i="arrow-left" aria-label="Zurück" onClick=${() => s(i - 1)} />`}${da ? html`<${Knopf} art="haupt-k" onClick=${weiter}>Weiter<//>` : html`<${Knopf} art="still" onClick=${() => { x[0] === 'plan' ? setWert('ohnePlan', 1) : weg(x[0]); weiter(); }}>${x[5]}<//><${Knopf} art="still" onClick=${weiter}>Später<//>`}</div>`;
}
/* Karte im Überblick, solange etwas fehlt. Erst nach dem ersten Abgleich, sonst fehlt auf einem neuen Gerät scheinbar alles */
export function StartKarte() {
  const o = offen(); if (!o.length || wert('startAus') || (konto() && !(abgleich.zeit > 0))) return null;
  return html`<section class="karte startk"><h2 class="ktit">${o.length === S.length ? 'Einrichten in fünf Schritten' : `Noch ${pl(o.length, 'Schritt', 'Schritte')}`}</h2><p class="leise">${S.filter((x) => o.includes(x[0])).map((x) => x[1]).join(', ')}. Je mehr Jarvis weiß, desto besser passt der Überblick.</p><div class="reihe"><${Knopf} art="klein haupt-k" onClick=${() => startDialog()}>${o.length === S.length ? 'Loslegen' : 'Weiter einrichten'}<//><${Knopf} art="klein still" onClick=${() => { setWert('startAus', 1); toast('Du findest es jederzeit unter „Mehr“', { knopf: 'Rückgängig', tun: () => setWert('startAus', 0) }); }}>Nicht jetzt<//></div></section>`;
}
