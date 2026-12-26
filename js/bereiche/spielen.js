/* Ein Lied abspielen: rechnet den Vortrag, spielt ihn auf dem gewählten Klavier und meldet, welche Noten gerade klingen. Dazu die Einstellungen für Klang und Vortrag */
import { html, Knopf, Segment, Schalter, dialog, useState } from '../kern/ui.js';
import { wert, setWert } from '../kern/store.js';
import { vortrag } from './vortrag.js';
import { audio, akkord, laeuft, pegel, tonweg, setTonweg } from '../kern/ton.js';
import { spiele, alsWav, alsMidi, KLAVIERE } from '../kern/fluegel.js';
export const klavierVon = (l) => l.spiel?.klavier || wert('klavier', 'konzert');
const instr = (l) => l.stimmen.map((s) => s.instr || 0);
/* v: Notenbild von abcjs, o: Ergebnis von zuAbc, ab: { s Stimme, i Eintrag }, aus: stumme Stimmen. beiNote({ elements, takt }) je Einsatz, beiNote(null) am Ende */
export async function liedSpielen(l, { v, o, tempo = 1, aus = [], ab, beiNote, sag, gilt, klavier }) {
  const V = vortrag(l, { tempo, aus }); let von = 0; if (ab) { const m = V.marken.find((x) => x[1] === ab.s && x[2] === ab.i) || (ab.takt !== undefined && V.takte.find((x) => x[1] === ab.takt)); von = m ? m[0] : 0; }
  const Z = new Map(); for (const [c, , s, i] of o?.pos || []) if (!Z.has(`${s}.${i}`)) Z.set(`${s}.${i}`, c); const teil = new Map(), bild = (s, i) => { const k = `${s}.${i}`; if (!teil.has(k)) teil.set(k, v?.getElementFromChar(Z.get(k))?.abselem?.elemset || []); return teil.get(k); };
  const P = await spiele(V, { klavier: klavier || klavierVon(l), instr: instr(l), ab: von, sag, gilt, bei: (M) => beiNote?.(M && { elements: M.map(([, s, i]) => bild(s, i)), takt: V.takte.findLast((t) => t[0] <= M[0][0] + 0.01)?.[1] || 0 }) });
  return P && Object.assign(P.stopp, { V, zeit: P.zeit });
}
export const liedWav = (l, sag) => alsWav(vortrag(l), { klavier: klavierVon(l), instr: instr(l), sag });
export const liedMidi = (l) => alsMidi(vortrag(l), instr(l));
/* Dialog: drei Klaviere und wie frei gespielt wird. ok(spiel) speichert beim Stück, das Klavier gilt für alle Stücke */
export function KlangDialog({ zu, l, ok }) {
  const [s, setze] = useState({ pedal: 'noten', dynamik: 1, frei: 0.35, balance: 0, ...l.spiel }), [k, sk] = useState(klavierVon(l)), t = (x) => setze({ ...s, ...x }), nah = (w, L) => L.reduce((a, b) => (Math.abs(b - w) < Math.abs(a - w) ? b : a)), mitPedal = l.stimmen.some((q) => q.noten.some((e) => e.ped));
  return html`<div class="stapel"><div class="klaviere" role="radiogroup" aria-label="Klavier">${KLAVIERE.map(([id, n, was]) => html`<button type="button" role="radio" key=${id} aria-checked=${k === id} onClick=${() => sk(id)}><b>${n}</b><small>${was}</small></button>`)}</div>
    <h4>Dynamik</h4><${Segment} name="Dynamik" wert=${nah(s.dynamik, [0.55, 1, 1.4])} tun=${(dynamik) => t({ dynamik })} optionen=${[[0.55, 'flacher'], [1, 'wie notiert'], [1.4, 'deutlicher']]} /><h4>Lauter ist</h4><${Segment} name="Lauter ist" wert=${nah(s.balance, [-0.6, 0, 0.6])} tun=${(balance) => t({ balance })} optionen=${[[-0.6, 'links'], [0, 'ausgewogen'], [0.6, 'rechts']]} /><h4>Pedal</h4><${Segment} name="Pedal" wert=${s.pedal} tun=${(pedal) => t({ pedal })} optionen=${[['noten', 'wie notiert'], ['auto', 'von selbst'], ['aus', 'ohne']]} />
    <p class="leise klein">${mitPedal ? '„Von selbst“ ergänzt Pedal nur dort, wo keins notiert ist.' : 'In diesen Noten steht kein Pedal. Mit „von selbst“ wechselt es bei jeder neuen Harmonie.'}</p><${Schalter} an=${s.frei > 0} tun=${(x) => t({ frei: x ? 0.35 : 0 })}>Kleine Ungleichheiten wie bei einem Menschen<//><p class="leise klein">Die Klavierklänge werden einmal geladen, je Klavier rund 5 MB, danach gehen sie ohne Internet.</p></div>
    <div class="finfuss"><${Knopf} art="haupt-k" onClick=${() => { const { klavier, ...r } = s; setWert('klavier', k); ok(r); zu(); }}>Übernehmen<//></div>`;
}
/* Hilfe, wenn nichts zu hören ist: Testton, dazu die Messung, ob Tagwerk überhaupt Ton abgibt */
export const tonHilfe = () => dialog('Kein Ton?', TonHilfe, { class: 'musik' });
function TonHilfe() {
  const [r, s] = useState(''), [z, sz] = useState(tonweg() === 2);
  const test = async () => { s('…'); let c = audio(); if (!(await laeuft(c)) && !(await laeuft(audio()))) return s('aus'); akkord([60, 64, 67, 72], { arpeggio: 0.18, sek: 1.2, laut: 1 }); let p = 0; for (let i = 0; i < 20; i++) { await new Promise((ok) => setTimeout(ok, 50)); p = Math.max(p, pegel()); } s(p > 0.005 ? 'an' : 'leer'); };
  return html`<div class="stapel"><p>Der Testton zeigt, ob Tagwerk Ton abgibt.</p><div class="reihe"><${Knopf} art="haupt-k" i="play" disabled=${r === '…'} onClick=${test}>Testton spielen<//></div><div role="status">${r === 'an' ? html`<p><b>Tagwerk gibt Ton ab.</b> Hörst du nichts, liegt es am Gerät:</p><ol class="text"><li>Lautstärke mit den Tasten am Gerät hochstellen, während der Ton läuft.</li><li>Kontrollzentrum öffnen (von oben rechts wischen). Ist die Glocke durchgestrichen, tippe darauf.</li><li>Dort auch prüfen, wohin der Ton geht: Er kann noch an Kopfhörer oder einen Lautsprecher gehen.</li></ol>` : r === 'aus' || r === 'leer' ? html`<p><b>Die Tonausgabe springt nicht an.</b> Schließ Tagwerk ganz (vom unteren Rand nach oben wischen, dann Tagwerk nach oben schieben) und öffne es neu.</p>` : ''}</div>
    <${Schalter} an=${z} tun=${(x) => { setTonweg(x ? 2 : 1); sz(x); s(''); }}>Anderen Tonweg benutzen<//><p class="leise klein">Hilft das alles nicht, schalte das ein und spiel den Testton noch einmal. Es gilt nur für dieses Gerät.</p></div>`;
}
