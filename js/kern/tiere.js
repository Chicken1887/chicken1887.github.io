/* Eule, Katze und Schneemann wandern ab und zu durch die Seiten: laufen auf Kartenrändern, wechseln den Bereich mit und können etwas. Eule: bringt Mitteilungen, sagt, was ansteht. Katze: führt zur letzten Arbeit. Schneemann: zählt die Ferientage */
import { html, render, useState, cx, pl, Icon, toast } from './ui.js';
import { liste, wert, cacheHole } from './store.js';
import { heute, minuten, abstand, uhr, relativ, lang } from './zeit.js';
import { useKalender, freiAm, schultag, fach } from './plan.js';
import { faellig } from './erinnern.js';
import { da, Mann } from './spass.js';
const gehe = (...a) => globalThis.tagwerk.gehe(...a), eins = (l) => l[Math.floor(Math.random() * l.length)], zw = (a, b) => a + Math.random() * (b - a), warte = (ms) => new Promise((r) => setTimeout(r, ms));
const ruhig = matchMedia('(prefers-reduced-motion:reduce)');
let B = 60, H = 56;      // Größe einer Figur, auf dem Handy kleiner, damit sie zwischen zwei Karten passt
const mass = () => { B = innerWidth < 640 ? 50 : 60; H = Math.round(B * 0.945); };

/* ---------- Zeichnungen, alle in 110 × 104 ---------- */
const katzenkopf = html`<path class="schwanz" d="M150 84c22 2 34-8 31-24-2-10-13-10-13-2" fill="none" stroke="#d98f4e" stroke-width="8" />
  <path d="M91 96c-3-22 7-38 28-38s33 15 31 38Z" fill="#e6a263" /><path d="M108 96c-2-14 3-22 11-22s14 8 12 22Z" fill="#fbeedb" stroke="none" />
  <g class="kopf_"><path d="M96 26c-2-8-2-14-1-19 6 2 11 6 14 10 7-1 14-1 20 0 3-4 8-8 14-10 1 6 0 12-1 19 6 17-4 35-23 35S90 43 96 26Z" fill="#e6a263" /><path d="M99 13c3 1 5 3 7 5l-6 5ZM139 13c-3 1-5 3-7 5l6 5Z" fill="#f3c5b0" stroke="none" /><path d="M119 18v8M112 19l1 6M126 19l-1 6" stroke="#b86f35" /><path d="M119 40c9 0 13 4 13 9 0 6-6 10-13 10s-13-4-13-10c0-5 4-9 13-9Z" fill="#fbeedb" stroke="none" /><g class="augen"><ellipse cx="108" cy="36" rx="2.600" ry="3.600" class="voll" /><ellipse cx="130" cy="36" rx="2.600" ry="3.600" class="voll" /></g><path d="M116 43h6l-3 3.500Z" fill="#d9604f" /><path d="M119 47c-1 4-6 5-8 2M119 47c1 4 6 5 8 2" /><path d="M99 44l-14-3M99 48l-14 2M139 44l14-3M139 48l14 2" stroke-width="1.300" /></g>`;
const KATZE = {
  geht: () => html`<g class="wedel"><path d="M23 64C5 58 5 38 15 28" fill="none" stroke-width="11" /><path d="M23 64C5 58 5 38 15 28" fill="none" stroke="#d98f4e" stroke-width="7.500" /></g>${[[36, '#cf8440', 1], [74, '#cf8440', 0], [26, '#e6a263', 0], [64, '#e6a263', 1]].map(([x, f, i]) => html`<g class=${'bein b' + i} style=${`transform-origin:${x + 5}px 72px`}><path d=${`M${x} 68h11l-1 31c-1 4-8 4-9 0Z`} fill=${f} /></g>`)}<path d="M19 64c4-12 24-15 42-13 17 0 25 6 25 16 0 13-9 18-22 18H36c-14 0-20-9-17-21Z" fill="#e6a263" /><path d="M34 52l2 10M44 51l1 11M54 51v10" stroke="#b86f35" /><g class="kopf_"><path d="M70 38c-1-7-1-13 0-18 5 2 9 5 12 9 4-1 8-1 12 0 3-4 7-7 12-9 1 6 1 11 0 18 5 14-3 26-18 26S65 52 70 38Z" fill="#e6a263" /><path d="M96 48c7 0 9 3 9 6 0 5-6 7-11 7s-8-3-8-6 4-7 10-7Z" fill="#fbeedb" stroke="none" /><path d="M85 29v6M90 29v6" stroke="#b86f35" /><ellipse cx="84" cy="43" rx="2.300" ry="3.200" class="voll" /><ellipse cx="101" cy="43" rx="2.300" ry="3.200" class="voll" /><path d="M94 49h5l-2.500 3Z" fill="#d9604f" /><path d="M96 53c-1 3-5 3-6 1M96 53c1 3 5 3 6 1" /></g>`,
  sitzt: () => html`<g transform="translate(-68 -4)">${katzenkopf}<g class="pfote p1"><path d="M97 82c8-2 12 2 12 9l-1 14c-1 5-11 5-12 0Z" fill="#e6a263" /><path d="M96 101c0 7 12 7 12 0Z" fill="#fbeedb" /></g><g class="pfote p2"><path d="M142 82c-8-2-12 2-12 9l1 14c1 5 11 5 12 0Z" fill="#e6a263" /><path d="M143 101c0 7-12 7-12 0Z" fill="#fbeedb" /></g></g>`,
  schlaeft: () => html`<g class="leib_"><path d="M13 101C7 73 32 59 58 62c27 1 42 20 38 39Z" fill="#e6a263" /><path d="M40 64l3 11M52 62l1 12M64 63l-1 11" stroke="#b86f35" /><path d="M94 92c2 14-30 12-52 8" fill="none" stroke="#d98f4e" stroke-width="8" /></g><path d="M12 84c-1-6-1-11 0-16 5 2 8 4 11 8h10c3-4 6-6 11-8 1 5 1 10 0 16 4 11-4 19-16 19S8 95 12 84Z" fill="#e6a263" /><path d="M17 87c2 3 5 3 7 0M32 87c2 3 5 3 7 0" /><path d="M26 92h4l-2 2.500Z" fill="#d9604f" />${zz(52, 50)}` };
function zz(x, y) { return [0, 1, 2].map((i) => html`<text class="zz" style=${`--i:${i}`} x=${x + i * 11} y=${y - i * 13} font-size=${15 + i * 4}>z</text>`); }
const eulenleib = html`<g class="leib"><path d="M92 36c2 5 3 7 6 9-8 10-9 24-7 36 2 14 12 23 28 23s27-9 29-23c2-12 1-26-7-36 3-2 4-4 6-9-7 1-12 3-16 5-8-2-16-2-24 0-4-2-9-4-15-5Z" fill="#a9805c" /><path d="M120 70c12 0 18 8 18 17 0 10-7 16-18 16s-19-6-19-16c0-9 7-17 19-17Z" fill="#ecd9bd" stroke="none" /><path d="M110 82l4 4 4-4M121 82l4 4 4-4M115 92l4 4 4-4" /><path d="M92 62c-5 12-4 24 4 33 5-10 4-23-4-33ZM147 62c5 12 4 24-4 33-5-10-4-23 4-33Z" fill="#8a6242" />
    <circle cx="107" cy="57" r="12" fill="#fff8ea" /><circle cx="132" cy="57" r="12" fill="#fff8ea" /><circle cx="108" cy="58" r="5" class="voll" /><circle cx="131" cy="58" r="5" class="voll" /><circle cx="110" cy="56" r="1.600" fill="#fff" stroke="none" /><circle cx="133" cy="56" r="1.600" fill="#fff" stroke="none" />
    <g class="lid"><path d="M95 57a12 12 0 0 1 24 0c-7 5-17 5-24 0ZM120 57a12 12 0 0 1 24 0c-7 5-17 5-24 0Z" fill="#a9805c" /></g><path d="M116 63l7 0-3.500 8Z" fill="#ec8a3d" /></g>`;
const eule_ = (stand, brief) => html`<g transform="translate(-83 -22) scale(1.15)">${stand === 'fliegt' && html`<g class="flug f1"><path d="M97 60C80 40 58 40 42 52c9 3 12 8 14 13 5 0 8 3 10 8 6-1 10 2 12 7 8-1 14 1 19 5Z" fill="#8a6242" /></g><g class="flug f2"><path d="M142 60c17-20 39-20 55-8-9 3-12 8-14 13-5 0-8 3-10 8-6-1-10 2-12 7-8-1-14 1-19 5Z" fill="#8a6242" /></g>`}${eulenleib}<path d="M110 102v7M115 103v6M125 103v6M130 102v7" stroke="#ec8a3d" stroke-width="3" />${brief && html`<path d="M100 108h40v24h-40Z" fill="#fff8ea" /><path d="M100 108l20 14 20-14" /><circle cx="120" cy="122" r="3.500" fill="#d9604f" />`}</g>`;
const BILD = { katze: (s) => (KATZE[s] || KATZE.sitzt)(), eule: (s, brief) => html`${eule_(s, brief)}${s === 'schlaeft' && zz(88, 34)}`, schneemann: () => html`<g transform="translate(-52 -8) scale(.95)"><${Mann} /></g>` };
const NAME = { katze: 'Katze', eule: 'Eule', schneemann: 'Schneemann' };

/* ---------- Was sie sagen: jede Figur hat ihre Art. Schlüssel ist der Bereich, x gilt überall ---------- */
const SAGT = {
  katze: { x: ['Ich sitze hier. Das ist jetzt meins.', 'Hast du was zu essen?', 'Ich helfe. Mit Zuschauen.'], heute: ['Ist schon Futterzeit?'], schule: ['Ich habe deine Hausaufgaben nicht gefressen.', 'Auf Papier schläft es sich am besten.'], musik: ['Am Klavier bin ich besser als am Napf.', 'Spiel mal was mit Pfoten.'], schach: ['Darf ich die Figuren runterwerfen?', 'Den Springer finde ich süß.'], sport: ['Ich mache Pause. Für uns beide.'], social: ['Katzenvideos gehen immer.'], einstellungen: ['Kaputt machen ist mein Job.'] },
  eule: { x: ['Schuhu.', 'Ich sehe alles.', 'Eine Pause ist auch eine kluge Idee.'], heute: ['Ich habe den Überblick.'], schule: ['Wer fragt, weiß danach mehr.'], musik: ['Schuhu. Das war sauber gesungen.'], schach: ['Erst denken, dann ziehen.', 'Schau auf die ungedeckten Figuren.'], sport: ['Fliegen zählt auch als Sport.'], social: ['Erst lesen, dann posten.'], einstellungen: ['Ordnung. Das gefällt mir.'] },
  schneemann: { x: ['Hier ist es aber warm.', 'Hatschi!', 'Heizung bitte aus lassen.'], schule: ['Ferien! Was machst du denn hier?'], sport: ['Skifahren? Ich bin dabei.'], musik: ['Kennst du was mit Glöckchen?'] },
};
const FOLGT = { katze: ['Warte auf mich!', 'Du kommst mir nicht davon.'], eule: ['Ich begleite dich.'], schneemann: ['Puh, bist du schnell.'] };
const bereich = () => location.hash.split('/')[1] || 'heute', spruch = (a) => { const S = SAGT[a], b = S[bereich()]; return eins(b && Math.random() < 0.65 ? b : S.x); };

/* ---------- Was sie können: beim Antippen ---------- */
let kal = null, fer = null;
const KANN = {
  katze(n) {
    if (n % 2) return { text: eins(['Schnurr …', 'Da. Genau da. Weiter.', 'Na gut, einmal streicheln.']), herz: true };
    const l = [['tests', 'schule', 'tests'], ['werke', 'musik', 'noten'], ['lieder', 'musik', 'noten'], ['stapel', 'schule', 'karten']].flatMap(([k, b, u]) => liste(k).map((x) => ({ x, b, u }))).sort((p, q) => q.x.u - p.x.u)[0];
    if (l) return { text: `Du warst bei „${(l.x.t || 'Ohne Titel').slice(0, 40)}“. Weiter?`, knopf: 'Weiter', tun: () => gehe(l.b, l.u, l.x.id) };
    const aus = wert('bereiche', { aus: [] }).aus || [], z = eins([['musik', 'Musik'], ['schach', 'Schach'], ['schule', 'Schule'], ['sport', 'Sport']].filter(([k]) => k !== bereich() && !aus.includes(k))); return z ? { text: `Mir ist langweilig. Kommst du mit zu ${z[1]}?`, knopf: 'Mitgehen', tun: () => gehe(z[0]) } : { text: spruch('katze') };
  },
  eule(n) {
    const jetzt = new Date(), e = faellig(2).find((x) => x.um > Date.now()), s = kal && schultag(kal), M = [];
    if (e) M.push(`Als Nächstes erinnere ich dich an „${e.titel.slice(0, 60)}“, ${relativ(tagVon(e.um)).toLowerCase()} um ${uhr(new Date(e.um))}.`);
    if (s && abstand(s.tag, heute()) > 0) M.push(`${abstand(s.tag, heute()) === 1 ? 'Morgen' : lang(s.tag)} geht es um ${s.l[0].von} los${fach(s.l[0].fach) ? ` mit ${fach(s.l[0].fach).name}` : ''}.`);
    const p = liste('pruefungen').filter((q) => q.tag > heute()).sort((a, b) => (a.tag < b.tag ? -1 : 1))[0]; if (p) M.push(`Noch ${pl(abstand(p.tag, heute()), 'Tag', 'Tage')} bis zu deiner Prüfung${fach(p.fach) ? ` in ${fach(p.fach).name}` : ''}.`);
    if (jetzt.getHours() >= 22 || jetzt.getHours() < 5) M.push('Ich bin wach. Du musst nicht.');
    return { text: M.length ? M[(n - 1) % M.length] : eins(['Es steht nichts an. Genieß es.', 'Alles ruhig. Ich passe auf.']) };
  },
  schneemann(n) { fer = kal?.fer?.d || fer; const f = fer && freiAm({ d: { ferien: fer.ferien, feiertage: [] } }, heute()), t = f && abstand(f.bis, heute()); return { text: n % 2 && f ? (t > 0 ? `Noch ${pl(t, 'Tag', 'Tage')} Ferien. Dann schmelze ich.` : 'Heute ist der letzte Ferientag!') : spruch('schneemann'), hut: true }; },
};
const tagVon = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/* ---------- Bühne: eine Figur zur Zeit. nr zählt die Auftritte, ein neuer beendet den alten ---------- */
let T = null, el = null, nr = 0, X = 0, Y = 0, zeichne = () => {}, karte = null, naechster = Date.now() + zw(20000, 45000), zuletzt = '', folgen = 0, botet = false; const Q = [];
const setz = (o) => { T = o && { ...T, ...o }; zeichne(); }, neu = (o) => { T = null; setz(o); }, ort = (x, y) => `translate(${x}px,${y}px)`;
const Merker = () => { kal = useKalender(); return null; };
function Buehne() {
  const [, s] = useState(0); zeichne = () => s((x) => x + 1);
  const b = T?.bote, blase = T?.text && html`<div class=${cx('blase', b && 'post', T.da === false && 'warte')} role="status" style=${b ? '' : `--bx:${T.bx || 0}px;width:${breite()}px`}><span>${T.text}</span>${T.knopf && html`<button type="button" onClick=${() => { const f = T.tun; T.bis = 0; if (!b) setz({ text: '', knopf: '' }); f?.(); }}>${T.knopf}</button>`}${b && html`<button type="button" class="zu" aria-label="Schließen" onClick=${() => { T.bis = 0; }}><${Icon} n="x" g=${18} /></button>`}</div>`;
  return html`${b && blase}<div class=${cx('tier', T?.art, T?.stand, b && 'fest')} hidden=${!T} ref=${(e) => { if (e) el = e; }}>${T && html`${!b && blase}<button type="button" class=${cx(T.links && 'links', T.herz && 'herzt', T.hut && 'huetet')} aria-label=${NAME[T.art]} disabled=${T.stand === 'geht' || T.stand === 'fliegt'} onClick=${tippe}><svg key=${T.stand + (T.n || 0)} viewBox="0 0 110 104" aria-hidden="true">${BILD[T.art](T.stand, b && T.stand === 'fliegt' && !T.leer)}${T.herz && [0, 1, 2].map((i) => html`<path class="hz" style=${`--i:${i}`} transform=${`translate(${18 + i * 32} ${14 - (i % 2) * 8})`} d="M0 4C-8-3-3-10 0-5 3-10 8-3 0 4Z" />`)}</svg></button>${!b && html`<${Merker} />`}`}</div>`;
}
function tippe() { if (T.bote) { T.bis = 0; return; } const n = (T.n || 0) + 1; setz({ knopf: '', tun: null, herz: false, hut: false, stand: 'sitzt', ...KANN[T.art](n), n, bis: Date.now() + 9000 }); blaseLage(); }
const breite = () => Math.min(214, Math.max(T?.knopf ? 120 : 0, (T?.text || '').length * 7.4 + 32));
const blaseLage = () => { const w = breite(), m = X + B / 2; setz({ bx: Math.round(Math.max(12, Math.min(document.documentElement.clientWidth - w - 12, m - w / 2)) - X) }); };
async function bewege(x, y, ms, { bogen = 0, weich = 'linear' } = {}) {
  const von = ort(X, Y), a = el.animate([{ transform: von }, ...(bogen ? [{ transform: ort((X + x) / 2, Math.min(Y, y) - bogen) }] : []), { transform: ort(x, y) }], { duration: ruhig.matches ? 1 : ms, easing: weich }); X = x; Y = y; el.style.transform = ort(x, y); await a.finished.catch(() => {});
}
/* Sichtbare Karten, auf deren oberem Rand Platz ist */
const kanten = () => [...document.querySelectorAll('main .karte')].map((k) => ({ k, r: k.getBoundingClientRect() })).filter(({ r }) => r.width > 200 && r.top > 150 && r.top < innerHeight - 150);
const yVon = (k) => Math.round(k.getBoundingClientRect().top + scrollY - H + 3);
/* Ein Platz, an dem die Figur keinen Knopf verdeckt */
function platz(k) { const r = k.getBoundingClientRect(); for (let i = 0; i < 12; i++) { const x = zw(r.left + 14, r.right - B - 14); if (![[0.1, 0.27], [0.5, 0.27], [0.9, 0.27], [0.1, 0.7], [0.5, 0.7], [0.9, 0.7]].some(([a, b]) => document.elementFromPoint(x + B * a, r.top - H + H * b)?.closest('button,a,input,select,textarea,summary,label'))) return Math.round(x); } return null; }
/* Nicht stören: beim Lösen, Spielen, Tippen, in Fenstern und im Bereich „Ich“ bleibt es ruhig */
const erlaubt = () => { const [, b = 'heute', u = '', r] = location.hash.split('/'); return da() && !r && b !== 'ich' && !/puzzle|training|gehoer|werkzeug|vergleich|karten/.test(u) && !document.querySelector('dialog[open]'); };
const frei = () => erlaubt() && !document.hidden && !ruhig.matches && !T && !botet && !document.activeElement?.matches('input,textarea,select');

export async function besuch(art, folgt = false) {
  mass(); const ich = ++nr, ok = () => { if (ich !== nr) throw 0; }, pause = async (ms) => { await warte(ms); ok(); }; let von = 1;
  const geh = async (x, y, o) => { const flug = art === 'eule'; setz({ stand: flug ? 'fliegt' : 'geht', links: x < X, text: '', knopf: '', herz: false, hut: false }); await bewege(x, y, o?.ms || Math.max(500, Math.hypot(x - X, y - Y) * (flug ? 3.2 : 13)), o); ok(); };
  try {
    const W = document.documentElement.clientWidth, K = kanten().map((q) => ({ ...q, x: platz(q.k) })).filter((q) => q.x !== null), rand = K.filter(({ r }) => art === 'eule' || r.left < 130 || r.right > W - 60), z = rand.length ? eins(rand) : null; if (!z) return false;
    karte = z.k; von = z.r.left < 130 && (z.r.right <= W - 60 || Math.random() < 0.5) ? -1 : 1; neu({ art, stand: 'geht', n: 0 }); X = von < 0 ? -B - 10 : W + 10; Y = art === 'eule' ? scrollY + 90 : yVon(karte); el.style.transform = ort(X, Y);
    await geh(z.x, yVon(karte), art === 'eule' ? { weich: 'ease-out' } : {});
    const nacht = new Date().getHours() >= 21 || new Date().getHours() < 6, sitze = async (ms, satz) => {
      const muede = !satz && art !== 'schneemann' && Math.random() < (nacht === (art === 'katze') ? 0.45 : 0.12); setz({ stand: muede ? 'schlaeft' : 'sitzt', links: false, bis: Date.now() + ms, text: satz || '' }); if (satz) blaseLage(); let still = Date.now() + 4500;
      while (Date.now() < T.bis) { await pause(300); if (!da()) throw 0; if (!karte.isConnected) throw 0; const y = yVon(karte); if (Math.abs(y - Y) > 1) { Y = y; el.style.transform = ort(X, Y); } if (satz && !T.n && T.text && Date.now() > still) setz({ text: '' }); }
    };
    await sitze(zw(9000, 14000), folgt ? eins(FOLGT[art]) : Math.random() < 0.6 ? spruch(art) : '');
    for (let i = 0; i < 2 && Math.random() < 0.6; i++) { const L = kanten().filter((q) => q.k !== karte).map((q) => ({ ...q, x: platz(q.k) })).filter((q) => q.x !== null); if (!L.length) break; const q = eins(L); karte = q.k; await geh(q.x, yVon(karte), { ms: art === 'eule' ? 1300 : 750, bogen: art === 'eule' ? 60 : 46, weich: 'ease-in-out' }); await sitze(zw(7000, 12000), Math.random() < 0.3 ? spruch(art) : ''); }
    const r = karte.getBoundingClientRect(), links = r.left < 130 && (r.right <= W - 60 || X < W / 2);
    if (art === 'eule') await geh(links ? -B - 20 : W + 20, Math.max(0, Y - 260), { ms: 1600, weich: 'ease-in' }); else if (r.left >= 130 && r.right <= W - 60) await bewege(X, Y + 30, 300); else await geh(links ? -B - 10 : W + 10, Y);
  } catch (e) { if (e) console.error(e); }
  if (ich === nr) { neu(null); zuletzt = art; naechster = Date.now() + zw(180000, 420000); }
  return true;
}
function wen() { const h = new Date().getHours(), f = fer && freiAm({ d: { ferien: fer.ferien, feiertage: [] } }, heute()), l = [...Array(bereich() === 'musik' ? 5 : 3).fill('katze'), ...Array(h >= 21 || h < 5 ? 5 : 2).fill('eule'), ...(f && /weihnacht|winterferien/i.test(f.t) && !document.querySelector('.figur .schneemann') ? Array(3).fill('schneemann') : [])], m = l.filter((x) => x !== zuletzt); return eins(m.length ? m : l); }

/* ---------- Die Eule bringt Mitteilungen. false: gerade nicht möglich, dann kommt die normale Meldung ---------- */
export function eule(text, o = {}) { if (!erlaubt()) return false; start(); Q.push({ text, ...o }); if (!botet) austragen(); return true; }
async function austragen() {
  botet = true; nr++; mass();
  let m; try { while (Q.length) {
    m = Q.shift(); neu({ art: 'eule', stand: 'fliegt', bote: true, da: false, text: m.text, knopf: m.knopf, tun: m.tun, links: true }); for (let i = 0; i < 20 && !document.querySelector('.blase.post'); i++) await warte(40);
    const P = document.querySelector('.blase.post').getBoundingClientRect(), x = Math.round(P.right - B - 22), y = Math.round(P.top - H + 3); X = innerWidth + 20; Y = Math.max(40, y - 260); el.style.transform = ort(X, Y);
    await bewege(x, y, 1300, { weich: 'ease-out' }); let rest = Math.max(9000, m.ms || 12000); setz({ da: true, stand: 'sitzt', bis: Infinity }); m = null;
    while (T.bis && rest > 0) { await warte(200); if (!document.hidden) rest -= 200; }
    setz({ text: '', stand: 'fliegt', links: false, leer: true }); await bewege(innerWidth + 20, Math.max(40, y - 260), 1100, { weich: 'ease-in' });
  } } catch (e) { console.error(e); for (const x of [m, ...Q.splice(0)]) if (x) toast(x.text, x); } finally { botet = false; neu(null); naechster = Math.max(naechster, Date.now() + 90000); }
}

let an = false;
export function start() {
  if (an) return; an = true; const w = document.createElement('div'); w.className = 'tiere'; document.body.append(w); render(html`<${Buehne} />`, w);
  cacheHole('ferien:DE-BY').then((c) => { fer = c?.d || null; }).catch(() => {});
  setInterval(() => { if (Date.now() > naechster && frei()) { folgen = 0; naechster = Date.now() + 30000; if (!fer) cacheHole('ferien:DE-BY').then((c) => { fer = c?.d || null; }).catch(() => {}); besuch(wen()); } }, 4000);
  /* Wechselst du die Seite, bleibt die Figur zurück oder kommt nach */
  addEventListener('hashchange', () => { if (!T || botet) return; const a = T.art; nr++; neu(null); naechster = Date.now() + zw(60000, 240000); if (folgen < 2 && Math.random() < 0.7) { folgen++; setTimeout(() => frei() && besuch(a, true), 1500); } });
}
