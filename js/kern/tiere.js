/* Eule, Schneemann und Katze gibt es je genau einmal. Jede ist immer in irgendeinem Bereich und zieht ab und zu weiter: nur Zierde, ohne Aufgabe und ohne Text. Sie stehen immer dort, wo weder Text noch Knopf ist, tun etwas für sich, reagieren auf Antippen und machen selten etwas zusammen. Zeichnungen in figuren.js */
import { html, render } from './ui.js';
import { wert } from './store.js';
import { Figur, FIGUR, DING } from './figuren.js';

const zw = (a, b) => a + Math.random() * (b - a), eins = (l) => l[Math.floor(Math.random() * l.length)], warte = (ms) => new Promise((r) => setTimeout(r, ms)), misch = (l) => l.map((x) => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
const ruhig = matchMedia('(prefers-reduced-motion:reduce)'), da = () => wert('spass', true) !== false;
let buehne = null, F = [], nr = 0, ende = 0, naechster = 0, ganzeSeite = false, wo_ = {};

/* ---------- Bewegen. Jede Bewegung gehört zu einem Lauf der Figur. Beginnt ein neuer (Antippen, Seitenwechsel), brechen alle alten von selbst ab ---------- */
const teil = (f, t) => !t ? f.fig : typeof t === 'string' ? f.el.querySelector('.t-' + t) : t;
function a(f, t, kf, ms, o = {}) {
  const l = f.lauf, p = teil(f, t).animate(kf, { duration: ms, easing: 'ease-in-out', ...o }).finished.then(() => { if (f.lauf !== l) throw 0; }); p.catch(() => {}); return p;
}
const dr = (f, t, l, ms, o = {}) => a(f, t, { rotate: l.map((x) => x + 'deg'), ...(o.bei && { offset: o.bei }) }, ms, o), px = (x) => typeof x === 'number' ? x + 'px' : x;
const sch = (f, t, l, ms, o = {}) => a(f, t, { translate: l.map(([x, y]) => `${px(x)} ${px(y)}`), ...(o.bei && { offset: o.bei }) }, ms, o);
const gr = (f, t, l, ms, o = {}) => a(f, t, { scale: l.map(([x, y]) => `${x} ${y}`), ...(o.bei && { offset: o.bei }) }, ms, o);
const pause = async (f, ms) => { const l = f.lauf; await warte(ms); if (f.lauf !== l) throw 0; };
const miene = (f, k, ms) => { const l = f.lauf; f.fig.classList.add(k); if (ms) setTimeout(() => f.lauf === l && f.fig.classList.remove(k), ms); };
const ort = (f, x, y) => { f.x = x; f.y = y; f.el.style.translate = `${x}px ${y}px`; };
const schau = (f, links) => { f.links = links; f.fig.style.scale = links ? '-1 1' : ''; };
/* Neuer Lauf: Figur bleibt, wo sie gerade ist, alles andere geht in die Ruhestellung */
function neu(f) {
  const [x] = getComputedStyle(f.el).translate.split(' ').map(parseFloat); f.lauf = {}; for (const w of [f.el]) for (const q of w.getAnimations({ subtree: true })) if (!(q instanceof CSSTransition)) q.cancel();
  for (const d of f.dinge.splice(0)) d.remove(); f.fig.className = 'fig'; f.el.classList.remove('taucht', 'fliegt'); f.luft = false; ort(f, x || 0, boden(f));
}
const abbruch = (e) => e === 0 || e?.name === 'AbortError';
async function tue(f, fn, ...r) { neu(f); const l = f.lauf; try { await fn(f, ...r); } catch (e) { if (!abbruch(e)) throw e; } if (f.lauf === l && f.el.isConnected) neu(f); }
/* Umkippen über den Rand der Standfläche statt um die Mitte, sonst sänke die Figur in den Boden */
const kipp = (g, r = 70) => { const w = g * Math.PI / 180, p = r * Math.sign(g); return [p * (1 - Math.cos(w)), -p * Math.sin(w)]; };
const kippt = (f, L, ms, o = {}) => Promise.all([dr(f, 'alles', L, ms, o), sch(f, 'alles', L.map((g) => kipp(g, o.r)), ms, o)]);
/* Punkt der Zeichnung auf der Seite */
const wo = (f, x, y) => { const u = (x - FIGUR[f.art][1]) * f.k; return [f.x + (f.links ? f.b - u : u), f.y + (y - 16) * f.k]; };
function ding(f, name, u = 1) { const e = document.createElement('div'), g = 100 * f.k * u; e.className = 'tier ding'; e.style.cssText = `width:${g}px;height:${g}px;margin:${-g / 2}px 0 0 ${-g / 2}px`; render(html`<svg viewBox="-50 -50 100 100">${DING[name]}</svg>`, e); buehne.append(e); f.dinge.push(e); return e; }
const bahn = ([x, y], [u, v], hoch, n = 12) => [...Array(n + 1)].map((_, i) => { const t = i / n; return [x + (u - x) * t, y + (v - y) * t - 4 * hoch * t * (1 - t)]; });
async function werfe(f, d, von, zu, hoch, ms, o) { d.style.translate = zu.map(px).join(' '); await sch(f, d, bahn(von, zu, hoch), ms, { easing: 'linear', ...o }); }
/* Ein paar kleine Dinge steigen auf oder fallen */
const streu = (f, name, n, { x = [-60, 60], y = 80, hin = -70, ms = 1500, u = 1, dreh = 0 } = {}) => { for (let i = 0; i < n; i++) { const d = ding(f, name, u * zw(0.8, 1.1)), m = FIGUR[f.art][1] + 120, p = wo(f, m + x[0] + (x[1] - x[0]) * (i + zw(0.2, 0.8)) / n, y), z = [p[0] + zw(-9, 9), p[1] + hin * f.k * zw(0.8, 1.2)], o = { delay: i * 160, fill: 'both' }; sch(f, d, [p, z], ms, { ...o, easing: 'ease-out' }); a(f, d, { opacity: [0, 1, 1, 0] }, ms, o); if (dreh) dr(f, d, [zw(-40, 40), zw(-dreh, dreh)], ms, o); } };
const fluegel = (f, ms, takt = 170) => { const n = Math.ceil(ms / takt), o = { iterations: n, direction: 'alternate', duration: takt }; dr(f, 'fluegel', [15, 78], takt, o); dr(f, 'fluegel2', [-15, -92], takt, o); };

/* ---------- Gehen und fliegen ---------- */
const TEMPO = { eule: 17, schneemann: 21, katze: 30 };
async function geh(f, x, ms) {
  const w = Math.abs(x - f.x); if (w < 2) return; schau(f, x < f.x); const d = ms || w / TEMPO[f.art] * 1000, takt = f.art === 'schneemann' ? 480 : f.art === 'katze' ? 210 : 260, n = Math.max(1, Math.round(d / takt)), T = d / n, o = { iterations: n, direction: 'alternate' };
  if (f.art === 'katze') { miene(f, 'geht'); for (const [b, s] of [['b1', 1], ['b4', 1], ['b2', -1], ['b3', -1]]) dr(f, b, [-17 * s, 17 * s], T, o); sch(f, 'alles', [[0, 0], [0, -5]], T, o); dr(f, 'schwanz2', [-7, 9], T * 2, { iterations: n / 2, direction: 'alternate' }); }
  else if (f.art === 'eule') { dr(f, 'alles', [-6, 6], T, o); sch(f, 'fuss1', [[0, -9], [4, 0]], T, o); sch(f, 'fuss2', [[4, 0], [0, -9]], T, o); }
  else { a(f, 'alles', { translate: ['0 0', '0 -20px', '0 0'], scale: ['1.05 .94', '.98 1.03', '1.05 .94'] }, T, { iterations: n }); dr(f, 'arm1', [0, 14, 0], T, { iterations: n }); dr(f, 'arm2', [0, -14, 0], T, { iterations: n }); }
  const von = f.x; ort(f, x, f.y); await sch(f, f.el, [[von, f.y], [x, f.y]], d, { easing: 'linear' }); f.fig.classList.remove('geht');
}
async function flieg(f, x, y, hoch, ms) {
  schau(f, x < f.x); f.luft = true; f.el.classList.add('fliegt'); fluegel(f, ms, 110); dr(f, 'alles', [0, 9, -5, 0], ms); const von = [f.x, f.y]; ort(f, x, y); await sch(f, f.el, bahn(von, [x, y], hoch), ms, { easing: 'ease-in-out' }); f.el.classList.remove('fliegt'); f.luft = y !== boden(f);
  await gr(f, 'alles', [[1, 1], [1.07, 0.9], [1, 1]], 260);
}
const hopp = (f, h, ms, o) => a(f, 'alles', { translate: ['0 0', '0 0', `0 ${-h}px`, '0 0', '0 0'], scale: ['1 1', '1.1 .86', '.95 1.07', '1.1 .88', '1 1'], offset: [0, 0.18, 0.5, 0.82, 1] }, ms, o);

/* ---------- Was jede für sich tut ---------- */
const umher = async (f) => { const [x0, x1] = f.raum, w = f.b * zw(0.8, 3), hin = [f.x - w, f.x + w].filter((x) => x >= x0 && x <= x1); await geh(f, hin.length ? eins(hin) : zw(x0, x1)); };
const ruhe = async (f, ms) => { const n = Math.max(1, Math.round(ms / 3000)); gr(f, 'alles', [[1, 1], [0.988, 1.02], [1, 1]], ms / n, { iterations: n }); if (f.art === 'katze') { dr(f, 'schwanz', [0, 13, -4, 0], 2600, { iterations: n }); if (Math.random() < 0.5) miene(f, 'lacht'); } await pause(f, ms * 0.35); const g = zw(4, 8) * eins([-1, 1]); dr(f, 'kopf', [0, g, g, 0], 1900, { bei: [0, 0.25, 0.75, 1] }); sch(f, 'augen', [[0, 0], [g * 0.7, 1], [g * 0.7, 1], [0, 0]], 1900, { bei: [0, 0.25, 0.75, 1] }); await pause(f, ms * 0.65); };
const winke = { eule: (f) => Promise.all([dr(f, 'fluegel2', [0, -105, -70, -105, -70, -105, 0], 1500), dr(f, 'kopf', [0, 6, 6, 0], 1500)]), schneemann: (f) => Promise.all([dr(f, 'arm2', [0, -24, 16, -24, 16, -24, 0], 1500), dr(f, 'kopf', [0, 5, 5, 0], 1500)]), katze: (f) => (miene(f, 'lacht'), Promise.all([dr(f, 'pfote', [0, -140, -112, -140, -112, -140, 0], 1700), dr(f, 'kopf', [0, 5, 5, 0], 1700)])) };
export const TUT = {
  eule: {
    umher,
    umsehen: async (f) => { const b = { bei: [0, 0.15, 0.4, 0.6, 0.85, 1] }; dr(f, 'kopf', [0, -13, -13, 15, 15, 0], 3000, b); await sch(f, 'gesicht', [[0, 0], [-14, 0], [-14, 0], [9, 0], [9, 0], [0, 0]], 3000, b); },
    putzen: async (f) => { miene(f, 'zu', 2100); dr(f, 'fluegel', [0, 24, 24, 20, 24, 0], 2400); await a(f, 'kopf', { rotate: ['0deg', '-24deg', '-19deg', '-25deg', '-19deg', '-25deg', '0deg'], translate: ['0 0', '-12px 12px', '-12px 8px', '-12px 13px', '-12px 8px', '-12px 12px', '0 0'] }, 2400); },
    flattern: async (f) => { f.el.classList.add('fliegt'); fluegel(f, 1300, 110); await sch(f, 'alles', [[0, 0], [0, -58], [0, -48], [0, -56], [0, 0]], 1300); f.el.classList.remove('fliegt'); await gr(f, 'alles', [[1, 1], [1.08, 0.9], [1, 1]], 260); },
    einnicken: async (f) => { miene(f, 'zu', 3600); await a(f, 'kopf', { rotate: ['0deg', '4deg', '3deg', '10deg'], translate: ['0 0', '0 5px', '0 4px', '4px 17px'] }, 3600, { fill: 'forwards' }); miene(f, 'weit', 900); sch(f, 'muetze', [[0, 0], [0, -26], [0, 0]], 420); a(f, 'kopf', { rotate: ['10deg', '-4deg', '0deg'], translate: ['4px 17px', '0 -6px', '0 0'] }, 380, { fill: 'forwards' }); await hopp(f, 18, 420); await pause(f, 700); },
  },
  schneemann: {
    umher,
    muetze: async (f) => { dr(f, 'arm2', [0, -38, -30, -38, 0], 1900); dr(f, 'kopf', [0, 7, 7, 0], 1900); await dr(f, 'muetze', [0, 0, -9, 6, -5, 0], 1900); },
    schneeball: async (f) => { const d = ding(f, 'ball'), h = wo(f, 452, 158); dr(f, 'kopf', [0, 7, 7, 0], 2300); sch(f, 'augen', [[0, 0], [5, -5], [5, -5], [0, 0]], 2300); for (const w of [48, 70, 56]) { dr(f, 'arm2', [0, 13, -13, 0], 720); await werfe(f, d, h, h, w * f.k * 1.7, 720); } await werfe(f, d, h, wo(f, 480, 334), 14 * f.k, 420); await a(f, d, { opacity: [1, 0], scale: ['1 1', '1.8 .3'] }, 350); },
    flocken: async (f) => { miene(f, 'weit', 2300); streu(f, 'flocke', 6, { x: [-105, 105], y: -20, hin: 330, ms: 2600, dreh: 180, u: 1.7 }); await dr(f, 'kopf', [0, -8, 6, -6, 0], 2600); miene(f, 'lacht', 900); await dr(f, 'kopf', [0, 5, -5, 0], 900); },
    wiegen: async (f) => { miene(f, 'lacht'); const o = { iterations: 3 }; dr(f, 'alles', [0, 5, 0, -5, 0], 1100, o); dr(f, 'kopf', [0, -8, 0, 8, 0], 1100, o); dr(f, 'arm1', [0, 24, 0, -12, 0], 1100, o); await dr(f, 'arm2', [0, 12, 0, -24, 0], 1100, o); },
  },
  katze: {
    umher,
    putzen: async (f) => { miene(f, 'zu', 2700); dr(f, 'pfote', [0, -128, -146, -124, -146, -124, -146, 0], 2900); await dr(f, 'kopf', [0, -7, -3, -9, -3, -9, -3, 0], 2900); },
    strecken: async (f) => { miene(f, 'zu', 1700); dr(f, 'schwanz', [0, 24, 24, 0], 2100); dr(f, 'kopf', [0, -9, 7, 0], 2100); await gr(f, 'alles', [[1, 1], [1.13, 0.84], [1.13, 0.84], [0.93, 1.09], [1, 1]], 2100, { bei: [0, 0.25, 0.5, 0.75, 1] }); },
    wolle: async (f) => { const d = ding(f, 'wolle'), A = wo(f, 448, 316), l = (s, ms, o) => { const z = [A[0] - s * f.k * (f.links ? -1 : 1), A[1]], v = d.stelle || [A[0] - 95 * f.k * (f.links ? -1 : 1), A[1]]; d.stelle = z; d.style.translate = z.map(px).join(' '); dr(f, d, [0, (z[0] - v[0]) * 6], ms, o); return sch(f, d, [v, z], ms, { easing: 'ease-out', ...o }); }; a(f, d, { opacity: [0, 1] }, 300); await l(0, 900); for (const s of [70, 0, 88, 0]) { if (s) { dr(f, 'pfote', [0, 62, 0], 380); dr(f, 'kopf', [0, -8, 0], 700); await pause(f, 130); } await l(s, s ? 650 : 800, s ? {} : { easing: 'ease-in-out' }); } miene(f, 'lacht', 900); await a(f, d, { opacity: [1, 0] }, 600, { delay: 400, fill: 'forwards' }); },
    schlafen: async (f) => { miene(f, 'zu'); a(f, 'kopf', { rotate: ['0deg', '-6deg'], translate: ['0 0', '-4px 20px'] }, 1400, { fill: 'forwards' }); gr(f, 'alles', [[1, 1], [1.05, 0.93]], 1400, { fill: 'forwards' }); await pause(f, 1400); await gr(f, 'alles', [[1.05, 0.93], [1.03, 0.97], [1.05, 0.93]], 2400, { iterations: 3 }); a(f, 'kopf', { rotate: ['-6deg', '0deg'], translate: ['-4px 20px', '0 0'] }, 600, { fill: 'forwards' }); await gr(f, 'alles', [[1.05, 0.93], [0.96, 1.05], [1, 1]], 700, { fill: 'forwards' }); },
  },
};

/* ---------- Wie sie aufs Antippen reagieren ---------- */
const kreis = (f, ms) => a(f, 'kopf', { rotate: ['0deg', '7deg', '0deg', '-7deg', '0deg'], translate: ['0 0', '4px 3px', '0 5px', '-4px 3px', '0 0'] }, ms / 2, { iterations: 2, easing: 'linear' });
/* Der Schneemann schwankt, der Kopf rutscht herunter und rollt weg. Der Körper tastet danach, dann hüpft der Kopf zurück. o ist der Fuß, h der Hals, m die Kopfmitte: aus der Bahn der Mitte und der Neigung des Körpers wird die Verschiebung des Kopfs zurückgerechnet */
function kopfweg(neig, mitte, dreh, n = 24) {
  const o = [348, 341], h = [338, 196], m = [334, 140], R = (g, [x, y]) => { const w = g * Math.PI / 180; return [x * Math.cos(w) - y * Math.sin(w), x * Math.sin(w) + y * Math.cos(w)]; }, V = [], D = [], K = [], G = [];
  for (let i = 0; i <= n; i++) { const t = i / n, g = neig(t), d = kipp(g, 78), c = mitte(t), p = dreh(t), r = R(p, [m[0] - h[0], m[1] - h[1]]), q = R(-g, [c[0] - r[0] - o[0] - d[0], c[1] - r[1] - o[1] - d[1]]); V.push([q[0] - h[0] + o[0], q[1] - h[1] + o[1]]); D.push(p - g); K.push(d); G.push(g); } return { V, D, K, G };
}
const glatt = (t) => t * t * (3 - 2 * t), klemm = (t) => Math.max(0, Math.min(1, t));
export const REAGIERT = {
  eule: {
    schreck: async (f) => { miene(f, 'weit', 1500); f.el.classList.add('fliegt'); fluegel(f, 700, 80); streu(f, 'feder', 4, { x: [-110, 110], y: 170, hin: 130, ms: 1500, dreh: 160 }); sch(f, 'muetze', [[0, 0], [0, -46], [0, -30], [0, 0]], 700); await sch(f, 'alles', [[0, 0], [0, -74], [0, 0]], 700); f.el.classList.remove('fliegt'); await gr(f, 'alles', [[1, 1], [1.12, 0.84], [1, 1]], 300); await dr(f, 'kopf', [0, -10, 10, 0], 800); },
    rundum: async (f) => { const o = { easing: 'linear' }; await sch(f, 'gesicht', [[0, 0], [-22, 0]], 260); for (const ms of [460, 420]) { await sch(f, 'gesicht', [[-22, 0], [-175, 0]], ms * 0.45, o); await sch(f, 'gesicht', [[175, 0], [-22, 0]], ms * 0.55, o); } await sch(f, 'gesicht', [[-22, 0], [8, 0], [0, 0]], 400); miene(f, 'zu', 300); await dr(f, 'kopf', [0, 9, -6, 0], 700); },
    plustern: async (f) => { const o = { fill: 'forwards' }; dr(f, 'fluegel', [0, 34], 260, o); dr(f, 'fluegel2', [0, -34], 260, o); await gr(f, 'alles', [[1, 1], [1.2, 1.07]], 260, o); await dr(f, 'alles', [0, -3, 3, -3, 3, -3, 3, 0], 900, { easing: 'linear' }); streu(f, 'feder', 2, { x: [-80, 90], y: 200, hin: 90, dreh: 120 }); dr(f, 'fluegel', [34, 0], 500, o); dr(f, 'fluegel2', [-34, 0], 500, o); await gr(f, 'alles', [[1.2, 1.07], [0.96, 1.02], [1, 1]], 500, o); await pause(f, 300); },
    muetze: async (f) => { const o = { fill: 'forwards' }; await sch(f, 'muetze', [[0, 0], [4, 58]], 340, { ...o, easing: 'ease-in' }); await dr(f, 'kopf', [0, -9, 9, -9, 9, 0], 1000); dr(f, 'fluegel2', [0, -118, -118, 0], 800); await pause(f, 260); miene(f, 'weit', 900); await sch(f, 'muetze', [[4, 58], [0, -22], [0, 0]], 420, o); await pause(f, 600); },
    umfallen: async (f) => { const o = { fill: 'forwards' }; await kippt(f, [0, 7, -8, 5], 600, o); miene(f, 'weit'); f.el.classList.add('fliegt'); await kippt(f, [5, -30, -62, -84], 380, { ...o, easing: 'ease-in' }); const s = { iterations: 4, direction: 'alternate' }; dr(f, 'fuss1', [-25, 30], 190, s); dr(f, 'fuss2', [30, -25], 190, s); await dr(f, 'fluegel', [0, 40], 190, s); fluegel(f, 500, 90); await kippt(f, [-84, -50, -14, 6, 0], 560, o); f.fig.classList.remove('weit'); await dr(f, 'kopf', [0, -8, 8, 0], 600); },
  },
  schneemann: {
    kopf: async (f) => {
      const o = { fill: 'forwards', easing: 'linear' }; miene(f, 'weit'); await kippt(f, [0, -9, 11, -13, 0], 900, { r: 78 }); const P = [485, 127], Z = [545, 288], spiel = (k, ms) => Promise.all([dr(f, 'alles', k.G, ms, o), sch(f, 'alles', k.K, ms, o), sch(f, 'kopf', k.V, ms, o), dr(f, 'kopf', k.D, ms, o)]);
      dr(f, 'arm1', [0, 40, -20, 30, 0], 1000); await kippt(f, [0, 16, 40], 340, { r: 78, ...o, easing: 'ease-in' });
      await spiel(kopfweg((t) => 40 * (1 - glatt(klemm(t * 1.3))), (t) => [P[0] + (Z[0] - P[0]) * t, t < 0.55 ? P[1] + (Z[1] - P[1]) * (t / 0.55) ** 2 : Z[1] - Math.abs(Math.sin((t - 0.55) / 0.45 * Math.PI)) * 22], (t) => 40 + 230 * t), 900);
      dr(f, 'arm1', [0, 34, -30, 34, -30, 0], 1300); await dr(f, 'arm2', [0, -34, 40, -20, 70, 0], 1300); miene(f, 'lacht', 0); f.fig.classList.remove('weit');
      dr(f, 'arm2', [0, 60, -30, 0], 800); await spiel(kopfweg(() => 0, (t) => [Z[0] + (334 - Z[0]) * t, Z[1] + (140 - Z[1]) * t - 420 * t * (1 - t)], (t) => 270 + 90 * t), 760);
      gr(f, 'alles', [[1, 1], [1.08, 0.88], [0.98, 1.03], [1, 1]], 420); await dr(f, 'kopf', [0, 14, 14, 14], 420, { fill: 'forwards' }); dr(f, 'arm2', [0, -34, 0], 700); await dr(f, 'kopf', [14, 14, -5, 0], 800, { fill: 'forwards' });
    },
    nase: async (f) => { const o = { fill: 'forwards' }; miene(f, 'weit'); dr(f, 'nase', [0, 200], 620, o); sch(f, 'nase', [[0, 0], [6, 172], [12, 138], [18, 172]], 620, { ...o, bei: [0, 0.55, 0.78, 1] }); await pause(f, 620); await a(f, 'kopf', { rotate: ['0deg', '9deg', '-7deg', '9deg'], translate: ['0 0', '0 6px', '0 6px', '0 6px'] }, 1300, o); dr(f, 'arm2', [0, 96, 96, 0], 900); dr(f, 'nase', [200, 380, 360], 620, { ...o, delay: 260 }); sch(f, 'nase', [[18, 172], [40, 20], [0, 0]], 620, { ...o, delay: 260 }); await pause(f, 880); f.fig.classList.remove('weit'); miene(f, 'lacht'); await a(f, 'kopf', { rotate: ['9deg', '-6deg', '0deg'], translate: ['0 6px', '0 -5px', '0 0'] }, 600, o); await pause(f, 500); },
    schmelzen: async (f) => { const o = { fill: 'forwards' }; miene(f, 'weit'); streu(f, 'punkt', 4, { x: [-70, 70], y: 180, hin: 110, ms: 900 }); dr(f, 'arm1', [0, -46], 1300, o); dr(f, 'arm2', [0, 52], 1300, o); await gr(f, 'alles', [[1, 1], [1.3, 0.44]], 1300, { ...o, easing: 'ease-in' }); await gr(f, 'alles', [[1.3, 0.44], [1.33, 0.4], [1.3, 0.44]], 500, { iterations: 2 }); f.fig.classList.remove('weit'); dr(f, 'arm1', [-46, 20, 0], 420, o); dr(f, 'arm2', [52, -20, 0], 420, o); await gr(f, 'alles', [[1.3, 0.44], [0.85, 1.17], [1.07, 0.94], [1, 1]], 560, { ...o, easing: 'ease-out' }); miene(f, 'lacht'); await pause(f, 700); },
    hut: async (f) => { miene(f, 'weit', 1500); dr(f, 'arm1', [0, 30, 0], 500); dr(f, 'arm2', [0, -30, 0], 500); dr(f, 'muetze', [0, 200, 360], 1150); sch(f, 'augen', [[0, 0], [0, -8], [0, -8], [0, 0]], 1150); await sch(f, 'muetze', [[0, 0], [0, -120], [0, -140], [0, -100], [0, 0]], 1150, { easing: 'linear', bei: [0, 0.35, 0.5, 0.7, 1] }); dr(f, 'muetze', [0, -10, 4, 0], 500); await gr(f, 'alles', [[1, 1], [1.07, 0.9], [1, 1]], 320); miene(f, 'lacht', 800); await dr(f, 'kopf', [0, 6, -6, 0], 800); },
    kitzeln: async (f) => { miene(f, 'lacht'); const o = { iterations: 5 }; streu(f, 'flocke', 5, { x: [-100, 100], y: 210, hin: -120, ms: 1300, dreh: 160, u: 1.5 }); dr(f, 'arm1', [0, 26, -14, 0], 290, o); dr(f, 'arm2', [0, -26, 14, 0], 290, o); dr(f, 'kopf', [0, 7, -7, 0], 290, o); await gr(f, 'rumpf', [[1, 1], [1.06, 0.95], [0.97, 1.03], [1, 1]], 290, o); await pause(f, 500); },
  },
  katze: {
    schnurren: async (f) => { miene(f, 'lacht'); streu(f, 'herz', 3, { x: [-70, 70], y: 90, hin: -80, ms: 1700, u: 0.9 }); dr(f, 'schwanz', [0, 18, -6, 18, 0], 2200); await a(f, 'kopf', { rotate: ['0deg', '-11deg', '6deg', '-11deg', '0deg'], translate: ['0 0', '-5px 4px', '5px 2px', '-5px 4px', '0 0'] }, 2200); },
    sprung: async (f) => { miene(f, 'weit', 1500); dr(f, 'schwanz', [0, -34, -34, 0], 1500); dr(f, 'pfote', [0, -60, 0], 620); dr(f, 'alles', [0, -9, 7, 0], 720); await hopp(f, 96, 720); await dr(f, 'kopf', [0, -9, 9, 0], 900); },
    ruecken: async (f) => { const o = { fill: 'forwards', r: 92 }; miene(f, 'lacht'); f.el.classList.add('fliegt'); await kippt(f, [0, 8, -30, -70, -96], 650, o); const s = { iterations: 5, direction: 'alternate' }; dr(f, 'pfote', [-10, -62], 230, s); dr(f, 'schwanz', [-8, 16], 230, s); await kippt(f, [-96, -88, -101, -90, -96], 1200, { r: 92 }); await kippt(f, [-96, -55, -12, 7, 0], 620, o); await pause(f, 400); },
    schwanzjagd: async (f) => { miene(f, 'geht'); const s = { iterations: 9, direction: 'alternate' }; for (const b of ['b1', 'b4']) dr(f, b, [-20, 20], 120, s); for (const b of ['b2', 'b3']) dr(f, b, [20, -20], 120, s); const v = f.links ? -1 : 1; await a(f, null, { scale: [`${v} 1`, `${-v} 1`, `${v} 1`] }, 360, { iterations: 3, easing: 'linear' }); f.fig.classList.remove('geht'); miene(f, 'zu', 1300); streu(f, 'stern', 3, { x: [-60, 60], y: 80, hin: -25, ms: 1300, dreh: 200 }); await kreis(f, 1300); await hopp(f, 8, 350); },
    pfoetchen: async (f) => { miene(f, 'lacht'); dr(f, 'kopf', [0, 7, 7, 0], 1300); await a(f, 'pfote', { rotate: ['0deg', '-96deg', '-104deg', '-96deg', '0deg'], scale: ['1', '1', '1.45', '1.2', '1'] }, 1300, { bei: [0, 0.3, 0.5, 0.7, 1] }); await pause(f, 200); },
  },
};
async function tippe(f) { if (f.tippt || !f.da) return; f.tippt = true; ende = Math.max(ende, Date.now() + 9000); try { if (ruhig.matches) { f.fig.classList.add('lacht'); await warte(1400); f.fig.classList.remove('lacht'); } else { const l = Object.keys(REAGIERT[f.art]).filter((x) => !f.war.includes(x)); const k = eins(l); f.war = [...f.war.slice(-2), k]; await tue(f, REAGIERT[f.art][k]); } } catch (e) { console.error(e); } finally { f.tippt = false; } }

/* ---------- Was sie selten zusammen machen: Schlüssel, wer nötig ist, Ablauf ---------- */
const zu = (f, g) => schau(f, g.x < f.x), ueber = (f, g, u) => f.x < g.x ? g.x - f.b * u : g.x + g.b * u;
export const SZENEN = {
  schlacht: ['schneemann', async (S, G) => { const g = eins(G); zu(S, g); zu(g, S); for (let i = 0; i < 2; i++) { const d = ding(S, 'ball'), h = wo(S, 452, 158); dr(S, 'arm2', [0, 40, 40, -46, 0], 760, { bei: [0, 0.3, 0.55, 0.75, 1] }); a(S, d, { opacity: [0, 1] }, 250); sch(S, d, [h, h], 520); d.style.translate = h.map(px).join(' '); await pause(S, 500); await werfe(S, d, h, wo(g, FIGUR[g.art][1] + 120, 170), 70 * S.k, 420); d.remove(); streu(g, 'punkt', 5, { x: [-60, 60], y: 170, hin: 90, ms: 700 }); miene(g, 'weit', 800); miene(S, 'lacht', 1200); await dr(g, 'alles', [0, g.links ? -9 : -9, 4, 0], 600); } await dr(g, 'kopf', [0, -12, 12, -12, 12, 0], 700); miene(g, 'lacht'); await hopp(g, 14, 500, { iterations: 2 }); }],
  aufhut: ['eule schneemann', async (S, G, A) => { const E = A.find((f) => f.art === 'eule'), M = A.find((f) => f.art === 'schneemann'), x0 = E.x, y = M.y - E.h * 0.86; if (!frei_(M.x - 4, y - scrollY - E.h * 0.3, M.b + 8, E.h * 1.1)) return tanz(A); await flieg(E, M.x + (M.links ? -2 : 2), y, 26, 1200); miene(M, 'weit', 900); sch(M, 'augen', [[0, 0], [0, -7], [0, -7], [0, 0]], 1600); await gr(M, 'alles', [[1, 1], [1.05, 0.95], [1, 1]], 400); await winke.eule(E); miene(M, 'lacht'); const o = { iterations: 2 }; dr(M, 'kopf', [0, 3, 0, -3, 0], 1300, o); await sch(E, 'alles', [[0, 0], [9, 1], [0, 0], [-9, 1], [0, 0]], 1300, o); await flieg(E, x0, boden(E), 20, 1100); }],
  anschleichen: ['eule katze', async (S, G, A) => { const E = A.find((f) => f.art === 'eule'), K = A.find((f) => f.art === 'katze'), xe = E.x, xk = K.x, l = xe < xk; schau(E, !l === false); zu(K, E); miene(E, 'zu', 2600); await gr(K, 'alles', [[1, 1], [1.06, 0.88], [1.06, 0.88], [1, 1]], 900); await geh(K, xk + (xe - xk) * 0.35, 1500); await dr(K, 'alles', [0, 3, -3, 3, -3, 0], 600); miene(E, 'weit', 1500); const hoch = frei_(Math.min(xe, xk), boden(E) - scrollY - E.h, Math.abs(xe - xk) + E.b, E.h) ? E.h * 0.95 : E.h * 0.55; const p = flieg(E, xk, boden(E), hoch, 1300); await pause(K, 180); hopp(K, 34, 520); const von = K.x; ort(K, xe, K.y); await sch(K, K.el, [[von, K.y], [xe, K.y]], 520); await p; miene(K, 'weit', 900); await dr(K, 'kopf', [0, -12, 12, 0], 900); zu(K, E); zu(E, K); miene(E, 'lacht'); miene(K, 'lacht'); await hopp(E, 12, 450, { iterations: 2 }); }],
  wolle: ['katze', async (S, G) => { const g = eins(G), d = ding(S, 'wolle'); zu(S, g); zu(g, S); const m = (f) => f.x + f.b / 2, l = m(S) < m(g) ? 1 : -1, A = m(S) + S.b * 0.42 * l, B = m(g) - g.b * 0.42 * l, y = boden(S) + (316 - 16) * S.k; let v = A; a(S, d, { opacity: [0, 1] }, 300); d.style.translate = `${v}px ${y}px`; for (let i = 0; i < 4; i++) { const f = i % 2 ? g : S, z = i % 2 ? A : B; if (f.art === 'katze') dr(f, 'pfote', [0, -70, 0], 420); else kippt(f, [0, -6, 9, 0], 460); await pause(S, 220); d.style.translate = `${z}px ${y}px`; dr(S, d, [0, (z - v) * 6], 900, { easing: 'ease-out' }); await sch(S, d, [[v, y], [z, y]], 900, { easing: 'ease-out' }); v = z; } miene(S, 'lacht'); miene(g, 'lacht'); a(S, d, { opacity: [1, 0] }, 500, { delay: 500, fill: 'forwards' }); hopp(g, 12, 500); await hopp(S, 12, 500, { iterations: 2 }); }],
  nasenklau: ['katze schneemann', async (S, G, A) => { const K = A.find((f) => f.art === 'katze'), M = A.find((f) => f.art === 'schneemann'), x0 = K.x, o = { fill: 'forwards' }; await geh(K, ueber(K, M, 0.72)); zu(K, M); dr(K, 'pfote', [0, -128, 0], 520); await hopp(K, 40, 520); const d = ding(K, 'nase'), n = wo(M, 338, 154), im = () => { const p = wo(K, 606, 236); return [p[0], p[1]]; }; a(M, 'nase', { opacity: [0, 0] }, 10, o); await werfe(K, d, n, im(), 6, 300); miene(M, 'weit'); const da0 = im(), hin = K.x; const g = geh(K, x0, 1500); const s = (K.links ? -1 : 1) * 60 * K.k, weg = im(); d.style.translate = weg.map(px).join(' '); sch(K, d, [[da0[0] - hin + hin, da0[1]], weg], 1500, { easing: 'linear' }); dr(M, 'arm1', [0, 34, -20, 34, 0], 1500); dr(M, 'arm2', [0, -34, 20, -34, 0], 1500); await g; miene(K, 'geht'); await sch(K, 'alles', [[0, 0], [0, -12], [0, 0]], 300, { iterations: 3 }); const y1 = im(), z = ueber(K, M, 0.72), g2 = geh(K, z, 1500), y2 = im(); d.style.translate = y2.map(px).join(' '); sch(K, d, [y1, y2], 1500, { easing: 'linear' }); await g2; await werfe(K, d, y2, n, 10, 420); d.remove(); a(M, 'nase', { opacity: [1, 1] }, 10, o); M.fig.classList.remove('weit'); miene(M, 'lacht'); miene(K, 'lacht'); streu(M, 'herz', 2, { x: [-50, 60], y: 60, hin: -60 }); await dr(M, 'kopf', [0, 7, -5, 0], 1200); await geh(K, x0); }],
  kuscheln: ['', async (S, G, A) => { const L = [...A].sort((a, b) => a.x - b.x), m = L.reduce((s, f) => s + f.x, 0) / L.length; await Promise.all(L.map((f, i) => geh(f, m + (i - (L.length - 1) / 2) * f.b * 0.8, 1300))); L.forEach((f, i) => { schau(f, i > (L.length - 1) / 2); miene(f, 'lacht'); }); streu(L[0], 'herz', 2, { x: [40, 130], y: 60, hin: -80, ms: 2000 }); await Promise.all(L.map((f, i) => dr(f, 'alles', [0, 4, 0, 4, 0], 3000))); await Promise.all(L.map((f) => geh(f, f.platz, 1300))); }],
  polonaise: ['', async (S, G, A) => { const L = [...A].sort((a, b) => a.x - b.x), [x0, x1] = S.raum, r = x1 - L.at(-1).x, l = L[0].x - x0, w = Math.min(Math.max(r, l), S.b * 2.5) * (r >= l ? 1 : -1); if (Math.abs(w) < S.b * 0.6) return tanz(A); await Promise.all(L.map((f) => geh(f, f.x + w, Math.abs(w) * 50))); L.forEach((f) => miene(f, 'lacht', 900)); await Promise.all(L.map((f, i) => pause(f, i * 130).then(() => hopp(f, 24, 520)))); await Promise.all(L.map((f) => geh(f, f.platz, Math.abs(w) * 50))); }],
  tanz: ['', (S, G, A) => tanz(A)],
};
async function tanz(A) { const o = { iterations: 4 }; streu(A[0], 'stern', 3, { x: [-60, 180], y: 30, hin: -50, ms: 2200, dreh: 90 }); await Promise.all(A.map((f, i) => { miene(f, 'lacht'); const s = i % 2 ? -1 : 1; dr(f, 'kopf', [0, -7 * s, 0, 7 * s, 0], 1000, o); if (f.art === 'schneemann') { dr(f, 'arm1', [0, 24, 0, -10, 0], 1000, o); dr(f, 'arm2', [0, 10, 0, -24, 0], 1000, o); } if (f.art === 'eule') { dr(f, 'fluegel', [0, 30, 0, 30, 0], 1000, o); dr(f, 'fluegel2', [0, -40, 0, -40, 0], 1000, o); } if (f.art === 'katze') dr(f, 'schwanz', [0, 20, 0, -8, 0], 1000, o); return dr(f, 'alles', [0, 5 * s, 0, -5 * s, 0], 1000, o); })); await Promise.all(A.map((f) => hopp(f, 26, 560))); }

/* ---------- Wo Platz ist: Oberkante oder Boden einer Karte oder neben der Überschrift, und nur in Lücken ohne Text, Knopf oder Bild ---------- */
const FEST = 'button,a,input,select,textarea,summary,label,img,svg,canvas,video,iframe,progress,[role=img]';
function hindernisse(ganz) {
  const L = [], H = innerHeight, r = document.createRange(), nimm = (q) => { if (q.width > 1 && q.height > 1 && (ganz || (q.bottom > 0 && q.top < H))) L.push(q); };
  const w = document.createTreeWalker(document.body, 5, (n) => n.nodeType === 3 ? (n.data.trim() ? 1 : 3) : n.matches('.tiere,script,style,[hidden],dialog:not([open])') ? 2 : n.matches(FEST) ? 1 : 3);
  while (w.nextNode()) { const n = w.currentNode; if (n.nodeType === 3) { r.selectNodeContents(n); for (const q of r.getClientRects()) nimm(q); } else nimm(n.getBoundingClientRect()); } return L;
}
const stoert = (L, x, y, b, h) => L.some((q) => q.left < x + b && q.right > x && q.top < y + h && q.bottom > y);
const frei_ = (x, y, b, h) => y > 0 && !stoert(hindernisse(), x, y, b, h);
const linie = (q) => { const r = q.k.getBoundingClientRect(); return q.art === 'oben' ? r.top + 1 : r.bottom - (q.art === 'titel' ? 5 : 1); };
const boden = (f) => Math.round(linie(f.q) + scrollY - 325 * f.k);
function plaetze(h, ganz) {
  const L = hindernisse(ganz), W = document.documentElement.clientWidth, R = [];
  const Q = [...[...document.querySelectorAll('main .karte')].flatMap((k) => [{ k, art: 'oben' }, { k, art: 'unten' }]), ...[...document.querySelectorAll('main .kopf h1')].map((k) => ({ k, art: 'titel' }))];
  for (const q of Q) {
    const r = (q.art === 'titel' ? q.k.parentElement : q.k).getBoundingClientRect(), y = linie(q); if (r.width < 150 || y - h + (ganz ? scrollY : 0) < 8 || (!ganz && y > innerHeight - 96)) continue;
    /* An einer Karte am Bildschirmrand dürfen sie von draußen hereinlaufen */
    const l = q.art === 'oben' && r.left < 40 ? -80 : r.left + 8, e = q.art === 'oben' && r.right > W - 40 ? W + 80 : r.right - 8, S = L.filter((o) => o.top < y - 1 && o.bottom > y - h - 2 && o.right > l && o.left < e).sort((a, b) => a.left - b.left);
    let x = l; for (const o of [...S, { left: e + 5, right: e + 5 }]) { if (o.left - 5 > x) R.push({ q, x0: x, x1: o.left - 5, W }); x = Math.max(x, o.right + 5); }
  }
  return R.map((p) => ({ ...p, i0: Math.max(p.x0, 6), i1: Math.min(p.x1, W - 6) }));
}

/* ---------- Kommen und gehen ---------- */
function figur(art, q, h) { const el = document.createElement('div'), b = h * 240 / 330; el.className = 'tier ' + art; el.style.cssText = `width:${b}px;height:${h}px`; render(html`<div class="fig"><${Figur} art=${art} /></div>`, el); buehne.append(el); const f = { art, el, fig: el.firstChild, q, h, b, k: h / 330, dinge: [], war: [], lauf: {}, blink: Date.now() + zw(1500, 4000) }; el.addEventListener('click', () => tippe(f)); return f; }
const fertig = (f) => { f.da = true; f.el.classList.add('da'); };
async function komme(f, p) {
  const W = p.W, links = p.x0 < -40, rechts = p.x1 > W + 40; ort(f, f.platz, boden(f));
  if (ruhig.matches || p.sofort) return a(f, f.el, { opacity: [0, 1] }, 300);
  if (f.art === 'eule' && Math.random() < 0.6 && frei_(f.x - 10, f.y - scrollY - f.h, f.b + 20, f.h * 1.6)) { const x = f.x, y = f.y; ort(f, x + zw(-1, 1) * f.b * 0.5, y - f.h); a(f, f.el, { opacity: [0, 1] }, 350); return flieg(f, x, y, 0, 1300); }
  if ((links || rechts) && Math.random() < 0.5) { const l = links && (!rechts || f.platz < W / 2), x = f.platz, weg = l ? x : W - x; if (weg < f.b * 5) { ort(f, l ? -f.b - 6 : W + 6, f.y); return geh(f, x); } }
  f.el.classList.add('taucht'); await sch(f, null, [[0, '104%'], [0, '52%'], [0, '52%'], [0, '-6%'], [0, 0]], 1500, { bei: [0, 0.3, 0.62, 0.9, 1] }); f.el.classList.remove('taucht');
}
async function gehe_(f, p) {
  f.da = false; f.el.classList.remove('da'); if (ruhig.matches) return a(f, f.el, { opacity: [1, 0] }, 400, { fill: 'forwards' });
  const W = p.W, l = p.x0 < -40 && f.x < f.b * 4, r = p.x1 > W + 40 && f.x > W - f.b * 5;
  if (f.art === 'eule' && Math.random() < 0.6 && frei_(f.x - 10, f.y - scrollY - f.h, f.b + 20, f.h * 1.6)) { a(f, f.el, { opacity: [1, 1, 0] }, 1000, { fill: 'forwards' }); return flieg(f, f.x + zw(-1, 1) * f.b, f.y - f.h, 0, 1000); }
  if (F.length === 1 && (l || r) && Math.random() < 0.6) return geh(f, l ? -f.b - 6 : W + 6);
  f.el.classList.add('taucht'); await sch(f, null, [[0, 0], [0, '-7%'], [0, '104%']], 620, { fill: 'forwards' });
}
const raeume = () => { const L = F; F = []; for (const f of L) { f.lauf = {}; f.da = false; f.el.classList.remove('da'); f.dinge.forEach((d) => d.remove()); f.el.animate({ opacity: [1, 0] }, 160).finished.catch(() => {}).then(() => f.el.remove()); } };
async function spiele(A, k) { const [w, fn] = SZENEN[k], S = A.find((f) => f.art === w) || A[0]; A.forEach(neu); const l = A.map((f) => f.lauf); try { await fn(S, A.filter((f) => f !== S), A); } catch (e) { if (!abbruch(e)) throw e; } A.forEach((f, i) => { if (f.lauf === l[i] && f.el.isConnected) neu(f); }); }
/* arten: wer kommt. szene: Schlüssel aus SZENEN oder leer für Zufall */
export async function besuch(arten, szene, sofort) {
  start(); const ich = ++nr; raeume(); let p, h; const n = arten.length, abst = 1.12;
  /* Zuerst im sichtbaren Teil, notfalls kleiner. Passt keine Gruppe hin, zieht jemand weiter, allein wartet jemand weiter unten auf der Seite */
  for (const ganz of n > 1 ? [false] : [false, true]) for (const g of [zw(0.92, 1.1), 0.88, 0.78]) { if (p) break; h = (innerWidth < 640 ? 46 : 54) * g; const b = h * 240 / 330, noetig = b * (1 + (n - 1) * abst) + (n > 1 ? 8 : 4), P = plaetze(h, ganz).filter((q) => q.i1 - q.i0 >= noetig); if (P.length) { const T = P.filter((q) => q.q.art !== 'unten'); p = { ...eins(T.length && Math.random() < 0.75 ? T : P), sofort: sofort || ganz }; ganzeSeite = ganz; } }
  if (!p && n > 1) { const [weg, ...rest] = misch(arten); wo_[weg] = eins(ORTE.filter((o) => o !== hier())); return besuch(rest, null, sofort); }
  if (!p) return false;
  const ok = () => { if (ich !== nr) throw 0; }, b = h * 240 / 330, breit = b * (1 + (n - 1) * abst), x = zw(p.i0, p.i1 - breit);
  F = arten.map((art, i) => Object.assign(figur(art, p.q, h), { platz: x + i * b * abst, raum: [p.i0, p.i1 - b] })); const A = F; ende = Date.now() + zw(60000, 130000);
  const alle = async (fn) => { await Promise.all(A.map((f, i) => f.tippt ? 0 : tue(f, fn, i))); while (A.some((f) => f.tippt)) await warte(150); ok(); };
  const allein = (f) => tue(f, ruhe, zw(4500, 11000)).then(() => { if (f.tippt || ich !== nr || document.hidden || tippt()) return; const l = Object.keys(TUT[f.art]).filter((k) => k !== f.tat && (n === 1 || k !== 'umher') && (n === 1 || k !== 'wolle')), k = f.tat = eins(l); return tue(f, TUT[f.art][k]); });
  const zusammen = () => { const L = Object.keys(SZENEN).filter((k) => SZENEN[k][0].split(' ').filter(Boolean).every((q) => arten.includes(q))); return spiele(A, szene || eins(L)); };
  try {
    await Promise.all(A.map((f, i) => warte(i * 420).then(() => { ok(); return tue(f, komme, p); }))); ok(); A.forEach(fertig);
    if (ruhig.matches) { while (Date.now() < ende) { await warte(300); ok(); } } else {
      if (!sofort) await alle((f, i) => pause(f, i * 120).then(() => winke[f.art](f)));
      let mal = 0; while (Date.now() < ende) {
        if (n > 1 && mal % 4 === (sofort ? 1 : 2) && !document.hidden && !tippt()) { await zusammen(); while (A.some((f) => f.tippt)) await warte(150); ok(); if (n > 1 && ende > Date.now()) for (const f of A) if (Math.abs(f.x - f.platz) > 3) f.platz = f.x; }
        else { await Promise.all(A.map((f) => f.tippt ? 0 : allein(f))); while (A.some((f) => f.tippt)) await warte(150); ok(); } mal++;
      }
    }
    A.forEach((f) => { f.da = false; }); await Promise.all(A.map((f, i) => warte(i * 260).then(() => { ok(); neu(f); return gehe_(f, p); })));
  } catch (e) { if (!abbruch(e)) console.error(e); }
  if (ich === nr) { raeume(); naechster = 0; } return true;
}

/* ---------- Wer wo ist: wo_ nennt zu jeder Figur ihren einen Bereich. Beim Lösen, Spielen und in geöffneten Sachen zeigen sie sich nicht ---------- */
const ORTE = ['heute', 'schule', 'musik', 'schach', 'sport', 'social', 'ich'], hier = () => location.hash.split('/')[1] || 'heute';
const wer = () => Object.keys(FIGUR).filter((a) => wo_[a] === hier());
let umzug = 0;
/* Eine Figur zieht um, öfter dorthin, wo du gerade bist oder wo schon jemand ist. Betrifft es diesen Bereich, geht der Besuch zu Ende und beginnt mit den Neuen */
function zieh() {
  umzug = Date.now() + zw(35000, 80000); const a = eins(Object.keys(FIGUR)), alt = wo_[a], z = Math.random(), b = alt !== hier() && z < 0.4 ? hier() : z < 0.55 ? eins(Object.values(wo_)) : eins(ORTE);
  if (b === alt || !ORTE.includes(b)) return; wo_[a] = b; if (alt === hier() || b === hier()) ende = 0;
}
const tippt = () => !!document.activeElement?.matches('input,textarea,select'), fenster = () => !!document.querySelector('dialog[open]');
const erlaubt = () => { const [, , u = '', r] = location.hash.split('/'); return da() && !r && !/puzzle|training|gehoer|werkzeug|vergleich|karten/.test(u); };
const komm = (sofort) => { naechster = Date.now() + 1200; const l = wer(); if (l.length) besuch(l, null, sofort).catch(console.error); };
function takt() {
  const jetzt = Date.now(); if (!erlaubt()) { if (F.length) { nr++; raeume(); } return; }
  if (document.hidden || fenster()) return;
  if (jetzt > umzug && !tippt()) zieh();
  if (!F.length) { if (jetzt > naechster) komm(false); return; }
  if (!F[0].q.k.isConnected) { if (!wer().length) { nr++; raeume(); } return komm(true); }
  for (const f of F) { if (!f.luft && f.da) { const y = boden(f); if (Math.abs(y - f.y) > 1) ort(f, f.x, y); } if (jetzt > f.blink && !ruhig.matches) { f.blink = jetzt + zw(2200, 5500); f.fig.classList.add('blink'); setTimeout(() => f.fig.classList.remove('blink'), 140); } }
  if (jetzt < takt.pruef || F.some((f) => !f.da || f.tippt)) return; takt.pruef = jetzt + 900;
  /* Rückt etwas an ihren Platz, machen sie ihn frei. Aus dem Bild gescrollt, kommen sie nach */
  const L = hindernisse(); if (F.some((f) => stoert(L, f.x + 3, f.y - scrollY + 5, f.b - 6, f.h - 9))) return komm(true);
  if (jetzt > gescrollt + 700 && F.every((f) => f.y - scrollY > innerHeight - 90 || f.y + f.h - scrollY < 20)) { const f = F[0]; if (plaetze(f.h * (ganzeSeite ? 0.78 : 1)).some((q) => q.i1 - q.i0 >= f.b + 4)) komm(false); }
}
let gescrollt = 0; takt.pruef = 0;
export function start() {
  if (buehne) return; buehne = document.createElement('div'); buehne.className = 'tiere'; buehne.setAttribute('aria-hidden', 'true'); document.body.append(buehne); const O = misch(ORTE); Object.keys(FIGUR).forEach((a, i) => { wo_[a] = O[i]; }); umzug = Date.now() + zw(20000, 45000); setInterval(takt, 200);
  addEventListener('scroll', () => { gescrollt = Date.now(); }, { passive: true });
  /* Neue Seite: wer dort wohnt, sitzt schon da, sobald sie gezeichnet ist */
  addEventListener('hashchange', () => { nr++; raeume(); naechster = Date.now() + 5000; clearTimeout(start.t); start.t = setTimeout(() => { if (!document.hidden && erlaubt() && !fenster()) komm(true); else naechster = 0; }, 350); });
}
export const wohnt = () => ({ ...wo_ });
