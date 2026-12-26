/* Claude Pro: große Aufgaben über das eigene Claude-Abo, die Antwort kommt nach einigen Minuten. Läuft nur über den eigenen Worker „claude-pro“, nie über „edu-ki“.
   Feste Regeln: Voreingestellt ist immer die Edu-KI, nichts wechselt von selbst hierher oder zurück. Einzige Ausnahme auf Wunsch: Eingelesene Noten prüft Claude von selbst (js/bereiche/feinarbeit.js, abschaltbar), und beim Verbessern von Noten ist es vorgewählt. Solange der Worker das eigene Konto nicht bestätigt hat, bleibt alles unsichtbar. Nie in die Seite der Freunde übernehmen */
import { html, Icon, Knopf, toast, pl, useState, useEffect } from './ui.js';
import { bringe } from './spass.js';
import { konto, token } from './konto.js';
import { wert, setWert, setze } from './store.js';

const WORKER = 'https://claude-pro.f9w85j9wgk.workers.dev/', GEDULD = 60 * 6e4;      // nach einer Stunde ohne Antwort nicht weiter fragen
const gehe = (...a) => globalThis.tagwerk.gehe(...a);
let stand = null, wem = '', zeit = 0, frage = null; const hoerer = new Set(), melde = () => hoerer.forEach((f) => f());
async function ruf(pfad, body = {}, ms = 45000) {
  if (!konto()) throw { code: 'login', msg: 'Melde dich an, um das zu nutzen.' };
  let r; try { r = await fetch(WORKER + pfad, { method: 'POST', signal: AbortSignal.timeout(ms), headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (await token()) }, body: JSON.stringify(body) }); } catch (e) { throw e?.msg ? e : { code: 'offline', msg: 'Der Worker für Claude Pro war nicht erreichbar.' }; }
  const j = await r.json().catch(() => ({})); if (!r.ok) throw { status: r.status, code: j.fehler, msg: j.text || 'Claude Pro hat gerade nicht geantwortet.' }; return j;
}

/* ---------- Darf dieses Konto? Die Antwort wird nie gespeichert, im Zweifel bleibt es aus ---------- */
export const proStand = () => (konto() && wem === konto().uid ? stand : null);
export function proPruefen(neu) {
  const uid = konto()?.uid; if (!uid) return Promise.resolve(null); if (!neu && wem === uid && Date.now() - zeit < 3e5) return Promise.resolve(stand);
  return (frage ??= ruf('stand', {}, 9000).then((j) => (j.ok ? j : null), () => null).then((j) => { stand = j; wem = uid; zeit = Date.now(); frage = null; melde(); return proStand(); }));
}
export function usePro() { const [, s] = useState(0); useEffect(() => { const f = () => s((x) => x + 1); hoerer.add(f); proPruefen(); return () => hoerer.delete(f); }, []); return proStand(); }

/* ---------- Aufträge: starten, abholen, einsortieren. Sie stehen im Konto und kommen auf jedem eigenen Gerät an ---------- */
export const auftraege = () => wert('proAuftraege', []);
const merke = (id, teil) => setWert('proAuftraege', teil ? auftraege().map((x) => (x.id === id ? { ...x, ...teil } : x)) : auftraege().filter((x) => x.id !== id));
/* anlagen: [{ name, daten }] Texte oder Bilder als data-Adresse. Sie brauchen den Worker ab Version 2 */
export async function proStart({ art, t, text, p, anlagen = [] }) {
  try { const ids = Array(anlagen.length), Q = anlagen.map((a, i) => [a, i]); await Promise.all(Array.from({ length: 4 }, async () => { for (let q; (q = Q.shift());) ids[q[1]] = (await ruf('anlage', { name: q[0].name, daten: q[0].daten.replace(/^data:[^,]*,/, '') }, 60000)).id; })); const r = await ruf('start', { art, text, ...(ids.length ? { anlagen: ids } : {}) }, 60000); if (stand) stand = { ...stand, frei: r.frei }; setWert('proAuftraege', [...auftraege(), { id: r.id, art, t, p, zeit: Date.now(), sitzung: r.sitzung }]); wachePro(); return r; } finally { proPruefen(true); }
}
export const proWeg = (id) => { merke(id); ruf('weg', { ids: [id] }).catch(() => {}); };
const FERTIG = {
  stueck: async (x, text) => { const l = (await import('../bereiche/kinoten.js')).ausPro(text, x.p || {}), id = 'pro' + x.id; setze('lieder', { ...l, id }); return { text: `„${l.t}“ von Claude Pro ist fertig`, knopf: 'Ansehen', tun: () => gehe('musik', 'noten', id) }; },
  noten: async (x, text) => (await import('../bereiche/feinarbeit.js')).ausClaude(x, text),
  test: async (x, text, dauer) => { if (!/tagwerk/i.test(text)) throw { msg: 'Es kam eine Antwort, aber nicht die erwartete.' }; setWert('proTest', { zeit: Date.now(), dauer }); return { text: `Claude Pro läuft. Die Antwort kam nach ${lang(dauer)}.` }; },
};
export const lang = (ms) => { const s = Math.round(ms / 1000); return s < 90 ? pl(s, 'Sekunde', 'Sekunden') : pl(Math.round(s / 60), 'Minute', 'Minuten'); };
let uhr = 0, laeuft = false;
const offen = () => auftraege().filter((x) => !x.f);
async function holen() {
  if (laeuft || !konto()) return; laeuft = true;
  try {
    const L = offen(), da = new Map((await ruf('holen', { ids: L.map((x) => x.id) }, 20000)).auftraege.map((x) => [x.id, x]));
    for (const x of L) {
      const a = da.get(x.id); if (a?.zustand === 'laeuft' && Date.now() - x.zeit < GEDULD) continue;
      if (a?.zustand !== 'fertig') { merke(x.id, { f: a ? 'Es kam keine Antwort zurück. Sieh in Claude nach, woran es lag.' : 'Der Auftrag ist nicht mehr da. Vielleicht hat ihn ein anderes Gerät abgeholt.' }); continue; }
      try { const m = await FERTIG[x.art](x, a.antwort, a.fertig - a.zeit); proWeg(x.id); bringe(m.text, { ...m, ms: 12000 }); } catch (e) { merke(x.id, { f: e?.msg || 'Die Antwort war nicht zu gebrauchen.' }); }
    }
  } catch {} finally { laeuft = false; melde(); }
}
/* Fragt nur nach, solange etwas offen und die Seite zu sehen ist */
export function wachePro() { clearTimeout(uhr); if (!offen().length) return; const alt = Date.now() - Math.max(...offen().map((x) => x.zeit)); uhr = setTimeout(async () => { if (!document.hidden) await holen(); wachePro(); }, alt < 3e5 ? 12000 : 30000); }
export function proAnfang() { if (!offen().length) return; holen().then(wachePro); document.addEventListener('visibilitychange', () => { if (!document.hidden && offen().length) holen().then(wachePro); }); }

/* ---------- Oberfläche ---------- */
export const ProWahl = ({ wer, tun, frage }) => html`<div class="stapel eng" role="radiogroup" aria-label=${frage}><b>${frage}</b>${[['edu', 'Edu-KI', 'Schnell und kostenlos'], ['pro', 'Claude Pro', 'Gründlich, verbraucht dein Pro-Kontingent']].map(([k, n, x]) => html`<button type="button" class="proopt" role="radio" key=${k} aria-checked=${wer === k} onClick=${() => tun(k)}><i></i><span><b>${n}</b><small>${x}</small></span></button>`)}</div>`;
/* Nachfrage vor jedem Start. los() liefert den Start, danach schließt fertig() das Fenster */
export function ProFrage({ st, los, fertig, zurueck }) {
  const [l, s] = useState(false), leer = !st?.bereit || st.frei < 1;
  return html`<p>${!st?.bereit ? 'Claude Pro ist noch nicht fertig eingerichtet. Sieh in den Einstellungen unter Verbindungen nach.' : leer ? `Für heute sind alle ${st.grenze} Starts verbraucht. Morgen geht es weiter.` : 'Das verbraucht dein Pro-Kontingent und kann einige Minuten dauern. Du kannst die Seite so lange schließen.'}</p>${st?.bereit && html`<p class="leise">Heute noch ${st.frei} von ${st.grenze} Starts frei</p>`}
    <div class="finfuss"><${Knopf} art="haupt-k" disabled=${l || leer} onClick=${async () => { s(true); try { await los(); fertig(); } catch (e) { toast(e?.msg || 'Das hat nicht geklappt.', { art: 'warn', ms: 9000 }); s(false); } }}>${l ? 'Startet …' : 'Starten'}<//><${Knopf} art="still" disabled=${l} onClick=${zurueck}>Zurück<//></div>`;
}
export function ProListe({ art, nackt }) {
  const [, s] = useState(0); useEffect(() => { const f = () => s((x) => x + 1), t = setInterval(f, 20000); hoerer.add(f); return () => { hoerer.delete(f); clearInterval(t); }; }, []);
  const L = konto() ? auftraege().filter((x) => !art || x.art === art) : []; if (!L.length) return null;
  const Z = html`<div class="liste">${L.map((x) => html`<div class="zeile" key=${x.id}><${Icon} n=${x.f ? 'triangle-alert' : 'timer'} /><div><b>${x.t}</b><small>${x.f || `Claude arbeitet seit ${lang(Date.now() - x.zeit)}`}</small>${x.sitzung && html`<small><a href=${x.sitzung} target="_blank" rel="noopener">In Claude ansehen</a></small>`}</div>${x.f && html`<${Knopf} art="klein still" onClick=${() => proWeg(x.id)}>Entfernen<//>`}</div>`)}</div>`; return nackt ? Z : html`<section class="karte"><h3>Claude Pro</h3>${Z}</section>`;
}
