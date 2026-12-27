/* Eule, Schneemann und Katze gibt es je genau einmal. Jede ist immer in irgendeinem Bereich und zieht selten weiter: nur Zierde, ohne Aufgabe und ohne Text. Sie stehen immer dort, wo weder Text noch Knopf ist, tun etwas für sich, reagieren auf Antippen und machen selten etwas zusammen. Sie schlafen die meiste Zeit und kommen nur mit Schwerkraft von der Stelle. Zeichnungen in figuren.js */
import { html, render } from './ui.js';
import { wert } from './store.js';
import { Figur, Mini, FIGUR, DING, HEIM } from './figuren.js';

const zw = (a, b) => a + Math.random() * (b - a), eins = (l) => l[Math.floor(Math.random() * l.length)], warte = (ms) => new Promise((r) => setTimeout(r, ms)), misch = (l) => l.map((x) => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
const ruhig = matchMedia('(prefers-reduced-motion:reduce)'), da = () => wert('spass', true) !== false;
let buehne = null, F = [];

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
  const [x] = getComputedStyle(f.el).translate.split(' ').map(parseFloat); f.lauf = {}; for (const w of [f.el]) for (const q of w.getAnimations({ subtree: true })) if (!(q instanceof CSSTransition || q instanceof CSSAnimation)) q.cancel();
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
  else if (f.art === 'eule') { dr(f, 'alles', [-4, 4], T, o); sch(f, 'alles', [[0, 0], [0, -26], [0, 0]], T, { iterations: n }); sch(f, 'fuss1', [[0, -9], [4, 0]], T, o); sch(f, 'fuss2', [[4, 0], [0, -9]], T, o); }
  else { a(f, 'alles', { translate: ['0 0', '0 -20px', '0 0'], scale: ['1.05 .94', '.98 1.03', '1.05 .94'] }, T, { iterations: n }); dr(f, 'arm1', [0, 14, 0], T, { iterations: n }); dr(f, 'arm2', [0, -14, 0], T, { iterations: n }); }
  const von = f.x; if (f.art === 'schneemann') for (let i = 1; i <= n && i < 30; i++) spur(f, von + (x - von) * i / n, i * T); ort(f, x, f.y); await sch(f, f.el, [[von, f.y], [x, f.y]], d, { easing: 'linear' }); f.fig.classList.remove('geht');
}
async function flieg(f, x, y, hoch, ms) {
  schau(f, x < f.x); f.luft = true; f.el.classList.add('fliegt'); fluegel(f, ms, 110); dr(f, 'alles', [0, 9, -5, 0], ms); const von = [f.x, f.y]; ort(f, x, y); await sch(f, f.el, bahn(von, [x, y], hoch), ms, { easing: 'ease-in-out' }); f.el.classList.remove('fliegt'); f.luft = Math.abs(y - boden(f)) > 2;
  await gr(f, 'alles', [[1, 1], [1.07, 0.9], [1, 1]], 260);
}
const hopp = (f, h, ms, o) => a(f, 'alles', { translate: ['0 0', '0 0', `0 ${-h}px`, '0 0', '0 0'], scale: ['1 1', '1.1 .86', '.95 1.07', '1.1 .88', '1 1'], offset: [0, 0.18, 0.5, 0.82, 1] }, ms, o);

/* ---------- Was jede für sich tut ---------- */
const umher = async (f) => { const [x0, x1] = f.raum, w = f.b * zw(0.8, 3), hin = [f.x - w, f.x + w].filter((x) => x >= x0 && x <= x1); const x = !hin.length ? zw(x0, x1) : Math.random() < 0.7 ? hin.sort((a, b) => randnah(b, f.b) - randnah(a, f.b))[0] : eins(hin); await (f.art === 'eule' && weit(f, x) ? fluege(f, x, f.y) : geh(f, x)); };
/* Kurze Strecken hoppelt die Eule, weite fliegt sie */
const weit = (f, x) => Math.abs(x - f.x) > f.b * 3.1;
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
async function tippe(f) { if (f.tippt || !f.da) return; f.tippt = true; if (f.schlaf || f.regie) { f.el.querySelector('svg').animate({ translate: ['0 0', '0 -4px', '0 0'], scale: ['1', '1.04 .97', '1'] }, 420); f.tippt = false; return; } try { if (ruhig.matches) { f.fig.classList.add('lacht'); await warte(1400); f.fig.classList.remove('lacht'); } else { const l = Object.keys(REAGIERT[f.art]).filter((x) => !f.war.includes(x)); const k = eins(l); f.war = [...f.war.slice(-2), k]; await tue(f, REAGIERT[f.art][k]); } } catch (e) { console.error(e); } finally { f.tippt = false; } }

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
  const w = document.createTreeWalker(document.body, 5, (n) => n.nodeType === 3 ? (n.data.trim() ? 1 : 3) : n.matches('.tiere,.heim,script,style,[hidden],dialog:not([open])') ? 2 : n.matches(FEST) ? 1 : 3);
  while (w.nextNode()) { const n = w.currentNode; if (n.nodeType === 3) { r.selectNodeContents(n); for (const q of r.getClientRects()) nimm(q); } else nimm(n.getBoundingClientRect()); } return L;
}
const stoert = (L, x, y, b, h) => L.some((q) => q.left < x + b && q.right > x && q.top < y + h && q.bottom > y);
const frei_ = (x, y, b, h) => y > 0 && !stoert(hindernisse(), x, y, b, h);
const linie = (q) => { if (q.art === 'grund') return grund(); if (q.art === 'ende') return document.documentElement.scrollHeight - scrollY - innerHeight + grund(); const r = q.k.getBoundingClientRect(); if (HEIM[q.art]) return r.top + r.height * HEIM[q.art] / HEIM.h; return q.art === 'oben' ? r.top + 1 : r.bottom - (q.art === 'titel' ? 5 : 1); };
const boden = (f) => Math.round(linie(f.q) + scrollY - 325 * f.k);
function plaetze(h, ganz, mehr = []) {
  const L = [...hindernisse(ganz), ...mehr], W = document.documentElement.clientWidth, R = [];
  const Q = [...[...document.querySelectorAll('main .karte')].flatMap((k) => [{ k, art: 'oben' }, { k, art: 'unten' }]), ...[...document.querySelectorAll('main .kopf h1')].map((k) => ({ k, art: 'titel' })), ...[...document.querySelectorAll('main')].slice(0, 1).map((k) => ({ k, art: 'ende' }))];
  for (const q of Q) {
    const r = (q.art === 'titel' ? q.k.parentElement : q.k).getBoundingClientRect(), y = linie(q); if (r.width < 150 || y - h + (ganz ? scrollY : 0) < 8 || (!ganz && y > (q.art === 'ende' ? innerHeight : innerHeight - 96))) continue;
    /* An einer Karte am Bildschirmrand dürfen sie von draußen hereinlaufen */
    const fest = q.art === 'oben' || q.art === 'ende', l = fest && r.left < 40 ? -80 : r.left + 8, e = fest && r.right > W - 40 ? W + 80 : r.right - 8, S = L.filter((o) => o.top < y - 1 && o.bottom > y - h - 2 && o.right > l && o.left < e).sort((a, b) => a.left - b.left);
    let x = l; for (const o of [...S, { left: e + 5, right: e + 5 }]) { if (o.left - 5 > x) R.push({ q, x0: x, x1: o.left - 5, W }); x = Math.max(x, o.right + 5); }
  }
  return R.map((p) => ({ ...p, i0: Math.max(p.x0, 6), i1: Math.min(p.x1, W - 6) }));
}

/* ---------- Gedächtnis: wer wo ist, wer bis wann wach ist und schläft, wann sich alle treffen. Nur auf dem Gerät ---------- */
const ARTEN = Object.keys(FIGUR), ORTE = ['heute', 'schule', 'musik', 'schach', 'sport', 'social', 'ich'], hier = () => location.hash.split('/')[1] || 'heute', STD = 36e5;
let W = null; const sichere = () => { try { localStorage.setItem('tagwerk.tiere', JSON.stringify(W)); } catch {} };
/* Sie sind Langschläfer: höchstens gut eine Stunde wach, dann fünf bis neun Stunden Schlaf. seite: die eine Unterseite, auf der sie gerade sind. Sie laufen dem Nutzer nicht nach */
const seite_ = () => location.hash.replace(/^#?\/?/, '').replace(/\/$/, '') || 'heute', versetze = (a, o) => { const z = W.f[a]; z.ort = o; z.platz = z.seite = null; };
const wecke = (a) => { const z = W.f[a]; z.wach = Date.now() + zw(0.4, 1.2) * STD; z.schlaf = z.wach + zw(5, 9) * STD; };
/* Zufälliger Bereich, aber nie der, in dem schon die beiden anderen sind */
const anderswo = (a) => eins(ORTE.filter((o) => o !== W.f[a].ort && !ARTEN.every((b) => b === a || ortVon(b) === o)));
function lade() {
  try { W = JSON.parse(localStorage.getItem('tagwerk.tiere')); } catch {}
  if (!W?.f || ARTEN.some((a) => !ORTE.includes(W.f[a]?.ort) || !(W.f[a].schlaf > W.f[a].wach))) { const O = misch(ORTE); W = { f: {} }; ARTEN.forEach((a, i) => { W.f[a] = { ort: O[i] }; wecke(a); }); }
  if (W.v !== 2) { W.v = 2; W.tag = W.trio = null; for (const a of ARTEN) { const z = W.f[a]; z.heim = 0; z.seite = null; z.wach = Date.now() - zw(0, 4) * STD; z.schlaf = z.wach + zw(5, 9) * STD; } sichere(); }
}
const schlaeft = (a) => { const z = W.f[a], t = Date.now(); while (t >= z.schlaf) { z.wach = z.schlaf + zw(0.4, 1.2) * STD; z.schlaf = z.wach + zw(5, 9) * STD; versetze(a, a === 'eule' ? W.f.schneemann.ort : anderswo(a)); if (a === 'eule') z.seite = W.f.schneemann.seite; } return t >= z.wach; };
/* Die Eule schläft immer auf dem Arm des Schneemanns und ist dann, wo er ist */
const hierSein = (a) => a === 'eule' && schlaeft(a) ? hierSein('schneemann') : W.f[a].ort === hier() && (!!W.trio || daheim(a) || !W.f[a].seite || W.f[a].seite === seite_());
const ortVon = (a) => a === 'eule' && schlaeft(a) ? W.f.schneemann.ort : W.f[a].ort;

/* ---------- Wege. Boden sind die Oberkanten der Karten und der untere Bildschirmrand. Dazwischen gilt Schwerkraft: Die Katze springt oder klettert an der Kante hoch, der Schneemann lässt sich einen Berg schneien, die Eule fliegt ---------- */
const breite = () => document.documentElement.clientWidth, SCHNELL = { eule: 40, schneemann: 52, katze: 85 };
const grund = () => { const r = document.querySelector('nav.leiste')?.getBoundingClientRect(); return (r && r.width > r.height && r.top > innerHeight / 2 ? r.top : innerHeight) - 1; };
/* Am Seitenende liegt der Boden fest über der Leiste und scrollt mit (ende), sonst ist er der Bildschirmrand (grund) */
const GRUND = { art: 'grund' }, unten_ = () => { const k = document.querySelector('main'), q = { k, art: 'ende' }; return k && Math.abs(linie(q) - grund()) < 4 ? q : GRUND; }, STAND = ['oben', 'ende', 'grund', 'heim'], lauf = (f, x) => geh(f, x, Math.abs(x - f.x) / SCHNELL[f.art] * 1000);
const klemme = (x, l, r) => Math.max(l, Math.min(Math.max(l, r), x)), imBild = (f, x) => klemme(x, -f.b * 0.12, breite() - f.b * 0.88);
function knoten() {
  const G = grund(), R = [...document.querySelectorAll('main .karte')].map((k) => { const r = k.getBoundingClientRect(); return { q: { k, art: 'oben' }, l: r.left, r: r.right, y: r.top + 1 }; }).filter((n) => n.r - n.l >= 150 && n.y > 30 && n.y < G - 14);
  const H = heimQ(), h = H && H.k.getBoundingClientRect(); if (H && imBlick()) R.push({ q: H, l: h.left, r: h.right, y: linie(H) });
  return [...R, { q: unten_(), l: -90, r: breite() + 90, y: G }];
}
function kante(f, A, B) {
  const luecke = Math.max(A.l, B.l) - Math.min(A.r, B.r), hoch = A.y - B.y, K = f.art === 'katze'; if (luecke > 170) return null;
  if (hoch < 5) return ['sprung', 1 - hoch / 300]; if (luecke >= 0 && hoch <= (K ? 150 : 34)) return ['sprung', 1 + hoch / 100];
  return luecke > 50 ? null : [K ? 'klettern' : 'berg', 2 + hoch / (K ? 70 : 25)];
}
function route(f, ziel) {
  const N = knoten(), i0 = N.findIndex((n) => n.q.k === f.q.k && n.q.art === f.q.art), i1 = N.findIndex((n) => n.q.k === ziel.k && n.q.art === ziel.art); if (i0 < 0 || i1 < 0) return null;
  const D = N.map(() => Infinity), V = [], fertig_ = new Set(); D[i0] = 0;
  for (;;) { let u = -1; D.forEach((d, i) => { if (!fertig_.has(i) && d < (u < 0 ? Infinity : D[u])) u = i; }); if (u < 0) return null; if (u === i1) break; fertig_.add(u); N.forEach((n, i) => { const k = i !== u && kante(f, N[u], n); if (k && D[u] + k[1] < D[i]) { D[i] = D[u] + k[1]; V[i] = u; } }); }
  const w = [i1]; while (w[0] !== i0) w.unshift(V[w[0]]); return w.map((i) => N[i]);
}
/* Wurf mit echter Fallbeschleunigung: Punkte in gleichen Zeitabständen und die Dauer */
function wurf([x, y], [u, v], auf, n = 16) { const g = 0.0016, o = Math.min(y, v) - auf, t1 = Math.sqrt(2 * (y - o) / g), T = t1 + Math.sqrt(2 * (v - o) / g); return [[...Array(n + 1)].map((_, i) => { const t = i / n * T; return [x + (u - x) * i / n, o + g / 2 * (t - t1) ** 2]; }), T]; }
/* Schnee, den der Schneemann verliert, liegt 15 Sekunden */
const flaeche = (name, x, y, g) => { const e = document.createElement('div'); e.className = 'tier spur'; e.style.cssText = `width:${g}px;height:${g}px;translate:${x - g / 2}px ${y - g / 2}px`; render(html`<svg viewBox="-50 -50 100 100">${DING[name]}</svg>`, e); buehne.prepend(e); return e; };
const spur = (f, x, warte_ = 0) => { const e = flaeche('schnee', x + f.b * zw(0.35, 0.65), f.y + 325 * f.k, 100 * f.k * zw(0.8, 1.2)); e.animate({ opacity: [0, 1, 1, 0], offset: [0, 0.01, 0.8, 1] }, { duration: 15000, delay: warte_, fill: 'both' }).finished.catch(() => {}).then(() => e.remove()); };
async function springe(f, x, q, y) {
  const K = f.art === 'katze', von = [f.x, f.y]; schau(f, x < f.x); await gr(f, 'alles', [[1, 1], [1.1, 0.84]], 170, { fill: 'forwards' }); const z = y ?? boden({ q, k: f.k }), [P, T] = wurf(von, [x, z], K ? 24 : 13);
  f.luft = true; if (K) miene(f, 'geht'); gr(f, 'alles', [[0.95, 1.07], [1, 1]], T, { fill: 'forwards' }); dr(f, 'alles', z > von[1] + 5 ? [K ? -14 : -5, K ? 20 : 6] : [K ? -30 : -7, K ? 8 : 3], T); if (!K) { dr(f, 'arm1', [0, 46, 30], T); dr(f, 'arm2', [0, -46, -30], T); }
  f.q = q || f.q; ort(f, x, z); await sch(f, f.el, P, T, { easing: 'linear' }); f.fig.classList.remove('geht'); f.luft = !q; if (!q) return; if (!K) { spur(f, f.x - f.b * 0.3); spur(f, f.x + f.b * 0.3); }
  await gr(f, 'alles', [[1.13, 0.82], [0.97, 1.04], [1, 1]], 280, { fill: 'forwards' });
}
/* Katze: krallt sich in die Seite der Karte und zieht sich Zug um Zug hoch. s: linke (-1) oder rechte Seite (1) */
async function klettere(f, B, s) {
  const o = { fill: 'forwards' }, u = 110 * f.k, r = B.q.k.getBoundingClientRect(), x = s < 0 ? Math.max(r.left, f.h * 0.56) - u : Math.min(r.right, breite() - f.h * 0.56) - (f.b - u), y0 = f.y, y1 = boden({ q: B.q, k: f.k }), oben = y1 + 24 * f.k; schau(f, s > 0); await gr(f, 'alles', [[1, 1], [1.08, 0.85], [1, 1]], 240);
  f.luft = true; miene(f, 'geht'); miene(f, 'haengt'); dr(f, 'alles', [0, -90], 260, o); let y = y0 - 14; const von = [f.x, y0]; ort(f, x, y); await sch(f, f.el, [von, [x, y]], 260);
  while (y > oben + 1) { const z = Math.max(oben, y - zw(17, 25)); for (const [b, w] of [['b1', 1], ['b4', -1], ['b2', -1], ['b3', 1]]) dr(f, b, [22 * w, -22 * w, 22 * w], 300); dr(f, 'schwanz2', [0, 14, 0], 300); const a0 = y; y = z; ort(f, x, z); await sch(f, f.el, [[x, a0], [x, a0 + 1.5], [x, z]], 300); }
  const x1 = s < 0 ? r.left + f.b * 0.1 : r.right - f.b * 1.1; dr(f, 'alles', [-90, -58, 0], 520, o); f.q = B.q; ort(f, x1, y1); await sch(f, f.el, [[x, y], [x + (x1 - x) * 0.25, y1 - 7], [x1, y1]], 520); f.fig.classList.remove('geht', 'haengt'); f.luft = false;
}
/* Schneemann: Es schneit, der Berg unter ihm wächst, er hüpft mit nach oben. Nach etwa 30 Sekunden ist er geschmolzen */
async function schneiteHoch(f, B) {
  const y0 = f.y, y1 = boden({ q: B.q, k: f.k }), dy = y0 - y1, n = Math.max(2, Math.round(dy / 36)), w = f.b * 1.5 + Math.min(dy * 0.4, 100), e = document.createElement('div'); f.luft = true;
  e.className = 'tier spur berg'; e.style.cssText = `width:${w}px;height:${dy + 3}px;translate:${f.x + f.b / 2 - w / 2}px ${y1 + 325 * f.k}px;scale:1 0`; render(html`<svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M0 100C14 95 27 62 36 24 42-8 58-8 64 24 73 62 86 95 100 100Z" /></svg>`, e); buehne.prepend(e);
  const weg_ = (ms) => { const q = e.animate({ scale: [getComputedStyle(e).scale, '1.15 0'], opacity: [1, 0.5] }, { duration: 8000, delay: ms, fill: 'forwards', easing: 'ease-in' }); q.finished.catch(() => {}).then(() => e.remove()); };
  try { miene(f, 'lacht'); for (let i = 1; i <= n; i++) { streu(f, 'flocke', 4, { x: [-150, 150], y: -90, hin: 400, ms: 1000, dreh: 160, u: 1.6 }); dr(f, 'arm1', [0, 42, 0], 520); dr(f, 'arm2', [0, -42, 0], 520); e.style.scale = `1 ${i / n}`; const a0 = f.y, z = y0 - dy * i / n; ort(f, f.x, z); await sch(f, f.el, [[f.x, a0], [f.x, z - 11], [f.x, z]], 520); if (f.dinge.length > 24) f.dinge.splice(0, 12).forEach((d) => d.remove()); } } finally { weg_(22000); }
}
async function schritt(f, A, B) {
  const [art] = kante(f, A, B), b = f.b, luecke = Math.max(A.l, B.l) - Math.min(A.r, B.r), neben = luecke >= 0 ? Math.sign(B.l + B.r - A.l - A.r) : 0;
  if (art === 'sprung') {
    if (neben) { await lauf(f, imBild(f, neben > 0 ? A.r - b * 0.85 : A.l - b * 0.15)); return springe(f, imBild(f, neben > 0 ? B.l + b * 0.1 : B.r - b * 1.1), B.q); }
    const s = f.x + b / 2 - A.l < A.r - f.x - b / 2 ? -1 : 1, x = imBild(f, s < 0 ? A.l - b * 0.4 : A.r - b * 0.6); await lauf(f, x); return springe(f, imBild(f, klemme(x + s * b * 0.7, B.l, B.r - b)), B.q);
  }
  const s = neben ? -neben : f.x + b / 2 - B.l < B.r - f.x - b / 2 ? -1 : 1;
  if (art === 'klettern') { await lauf(f, imBild(f, neben ? (neben > 0 ? A.r - b * 0.85 : A.l - b * 0.15) : s < 0 ? B.l - b * 0.5 : B.r - b * 0.5)); return klettere(f, B, s); }
  await lauf(f, imBild(f, klemme(s < 0 ? B.l - b * 0.45 : B.r - b * 0.55, A.l - b * 0.2, A.r - b * 0.8))); await schneiteHoch(f, B); return springe(f, imBild(f, s < 0 ? B.l + b * 0.15 : B.r - b * 1.15), B.q);
}
const tauchAuf = async (f) => { f.el.classList.add('taucht'); await sch(f, null, [[0, '104%'], [0, '52%'], [0, '52%'], [0, '-6%'], [0, 0]], 1400, { bei: [0, 0.3, 0.6, 0.9, 1] }); f.el.classList.remove('taucht'); };
const tauchAb = async (f) => { f.el.classList.add('taucht'); await sch(f, null, [[0, 0], [0, '-7%'], [0, '104%']], 620, { fill: 'forwards' }); };
const fluege = (f, x, y) => { const w = Math.hypot(x - f.x, y - f.y); return flieg(f, x, y, 32 + w * 0.13, 650 + w * 3); };
/* Zu einem Platz { q, x }. Neben Überschriften und in Karten ist kein Boden, dort tauchen Katze und Schneemann auf */
async function geheZu(f, p) {
  f.ziel = p; f.raum = p.i0 === undefined ? [p.x, p.x] : [p.i0, p.i1 - f.b]; f.el.classList.remove('da');
  if (f.art === 'eule' && f.q.k === p.q.k && f.q.art === p.q.art && !weit(f, p.x)) await geh(f, p.x);
  else if (f.art === 'eule') { f.q = p.q; await fluege(f, p.x, boden(f)); }
  else if (f.q.k === p.q.k && f.q.art === p.q.art && STAND.includes(p.q.art)) await lauf(f, p.x);
  else { const w = STAND.includes(p.q.art) && STAND.includes(f.q.art) && route(f, p.q); if (w) { for (let i = 1; i < w.length; i++) { const N = knoten(), [A, B] = [w[i - 1], w[i]].map((n) => N.find((m) => m.q.k === n.q.k && m.q.art === n.q.art)); if (!A || !B) throw 0; await schritt(f, A, B); } await lauf(f, p.x); } else { await tauchAb(f); f.q = p.q; ort(f, p.x, boden(f)); await tauchAuf(f); } }
  if (f.da) f.el.classList.add('da');
}

/* ---------- Zuhause auf der Seite „Ich“: Iglu, Kissen und Baum. heim: bis wann sie dort bleiben, drin: der Schneemann ist im Iglu und die Tür ist zu ---------- */
const heimQ = (art = 'heim') => { const k = document.querySelector('.heim svg'); return k && { k, art }; }, heimX = (u) => { const r = heimQ().k.getBoundingClientRect(); return r.left + r.width * u / HEIM.w; };
const imBlick = () => { const H = heimQ(), y = H && linie(H); return !!H && y > 90 && y < grund() + 3; };
const daheim = (a) => { const z = W.f[a]; if (z.ort !== 'ich' || W.trio || !(z.heim > Date.now()) || (a !== 'katze' && schlaeft('eule'))) return false; if (schlaeft(a)) z.heim = Math.max(z.heim, z.schlaf); return true; };
const BETT = { katze: 'bett', eule: 'baum' }, bettPlatz = (f) => { const x = heimX(HEIM.mitte[f.art]) - f.b / 2; return { q: heimQ(BETT[f.art]), x, i0: x, i1: x + f.b }; };
const vorTuer = (f) => heimX(HEIM.tuer) - f.b / 2, tuerweg = (f) => { const t = `0 ${(HEIM.heim - 105) / HEIM.h * -heimQ().k.getBoundingClientRect().height}px`; return [f.el.querySelector('svg'), { scale: ['1', '.6'], translate: ['0 0', t] }]; };
const geh_heim = (a, min) => { if (a !== 'katze' && schlaeft('eule')) return false; const z = W.f[a]; if (z.ort !== 'ich' && ARTEN.every((b) => b === a || ortVon(b) === 'ich')) return false; versetze(a, 'ich'); z.heim = Date.now() + min * 6e4; z.drin = false; sichere(); return true; };
async function heimwaerts(f) {
  if (f.art === 'eule') return geheZu(f, bettPlatz(f));
  if (f.art === 'katze') { const p = bettPlatz(f), s = f.x < p.x ? -1 : 1; await geheZu(f, { q: heimQ(), x: p.x + s * f.b * 1.15 }); f.el.classList.remove('da'); f.ziel = p; await springe(f, p.x, p.q); return dr(f, 'schwanz', [0, 16, 0], 700); }
  await geheZu(f, { q: heimQ(), x: vorTuer(f) }); f.el.classList.remove('da'); await winke.schneemann(f); const [e, k] = tuerweg(f); await a(f, e, k, 1300, { fill: 'forwards' }); await a(f, f.el, { opacity: [1, 0] }, 250, { fill: 'forwards' });
}
async function ausDerTuer(f) { f.q = heimQ(); ort(f, vorTuer(f), boden(f)); const [e, k] = tuerweg(f); a(f, f.el, { opacity: [0, 1] }, 250); await a(f, e, k, 1300, { direction: 'reverse' }); }
/* Fahnen und Tür. Wer genug zu Hause war und dort alle drei antreffen würde, zieht weiter */
function pflege() {
  const t = Date.now(); for (const a of ARTEN) { const z = W.f[a]; if (z.heim && z.heim <= t && !schlaeft(a)) { z.heim = 0; if (!W.trio && ARTEN.every((b) => ortVon(b) === 'ich')) { versetze(a, anderswo(a)); z.drin = false; } sichere(); } }
  /* Schläft die Eule beim Schneemann ein und die Katze ist auch dort, geht die Katze */
  if (!W.trio && ARTEN.every((b) => ortVon(b) === W.f.katze.ort)) { W.f.katze.heim = 0; versetze('katze', anderswo('katze')); sichere(); }
  const H = heimQ()?.k; if (!H) return; const c = H.classList; if (daheim('schneemann') && t < gleich) W.f.schneemann.drin = true;
  for (const a of ARTEN) c.toggle('da-' + a, daheim(a) && (a === 'schneemann' ? !!W.f[a].drin : F.some((f) => f.art === a && f.zuhause))); c.toggle('schnarcht', c.contains('da-schneemann') && schlaeft('schneemann'));
}

/* ---------- Plätze suchen ---------- */
const minis = () => [...document.querySelectorAll('.mini')].map((e) => { const r = e.getBoundingClientRect(); return { left: r.left - 3, right: r.right + 3, top: r.top, bottom: r.bottom - 3 }; });
/* Lieblingsplätze: nah am linken oder rechten Rand des Inhalts, aber nicht ganz außen */
function randnah(x, b) { const K = karten().map((k) => k.getBoundingClientRect()).filter((q) => q.width), l = K.length ? Math.min(...K.map((q) => q.left)) : 16, e = K.length ? Math.max(...K.map((q) => q.right)) : breite() - 16, d = Math.min(x - l, e - x - b); return d < 8 ? 0.015 : Math.exp((8 - d) / ((e - l) * 0.07)) + 0.02; }
function suche(f, breit = f.b, ganz) {
  const L = [...F.filter((g) => g !== f && !f.mit?.includes(g) && g.ziel?.q.k?.isConnected).map((g) => { const y = linie(g.ziel.q); return { left: g.ziel.x - 5, right: g.ziel.x + g.b + 5, top: y - g.h, bottom: y + 2 }; }), ...minis()], H = heimQ(), hr = H?.k.getBoundingClientRect(), traegt = f.art === 'schneemann' && schlaeft('eule') ? f.b * 0.4 : 0;
  /* Vor dem eigenen Zuhause ist immer ein Platz, zusammen auch davor */
  if (H && (ganz || imBlick()) && (f.mit || !f.regie) && Math.random() < 0.6) { const [u, v] = f.mit ? [0, HEIM.w] : HEIM.hof[f.art], i0 = Math.max(6, heimX(u)), i1 = Math.min(breite() - 6, heimX(v)), y = linie(H), x = [...Array(8)].map(() => zw(i0, i1 - breit - traegt)).find((x) => x >= i0 && !L.some((o) => o.left < x + breit + traegt && o.right > x && o.top < y && o.bottom > y - f.h)); if (x !== undefined) return { q: H, x, i0, i1, ganz }; }
  if (H) L.push(hr);
  const P = plaetze(f.h, ganz, L).filter((p) => p.i1 - p.i0 >= breit + traegt + 4), O = P.filter((p) => p.q.art === 'oben'), N = (O.length && Math.random() < 0.85 ? O : P).flatMap((p) => [0, 0.2, 0.4, 0.6, 0.8].map((t) => { const x = p.i0 + (t + zw(0, 0.2)) * (p.i1 - breit - traegt - p.i0); return { p, x, g: randnah(x, breit + traegt) }; }));
  let z = Math.random() * N.reduce((n, q) => n + q.g, 0); const w = N.find((q) => (z -= q.g) <= 0) || N[0]; return w ? { ...w.p, x: w.x, ganz } : ganz === undefined ? suche(f, breit, true) : null;
}
const karten = () => [...document.querySelectorAll('main .karte')];
const merke = (q, x) => { const r = q.k.getBoundingClientRect(); return { s: location.hash, i: q.art === 'ende' || HEIM[q.art] ? 0 : karten().indexOf(q.k), art: q.art, rel: (x - r.left) / r.width }; };
const erinnere = (m) => { const k = m && m.s === location.hash && m.i >= 0 && (HEIM[m.art] ? heimQ()?.k : m.art === 'ende' ? document.querySelector('main') : karten()[m.i]); if (!k) return null; const r = k.getBoundingClientRect(); return { q: { k, art: m.art }, x: r.left + r.width * m.rel }; };

/* ---------- Leben einer Figur, solange die Seite offen ist ---------- */
function figur(art, q, h) { const el = document.createElement('div'), b = h * 240 / 330; el.className = 'tier ' + art; el.style.cssText = `width:${b}px;height:${h}px`; render(html`<div class="fig"><${Figur} art=${art} /></div>`, el); buehne.append(el); const f = { art, el, fig: el.firstChild, q, h, b, k: h / 330, dinge: [], war: [], lauf: {}, blink: Date.now() + zw(1500, 4000), wandert: Date.now() + zw(3e5, 12e5) }; el.addEventListener('click', () => tippe(f)); return f; }
const fertig = (f) => { f.da = true; f.el.classList.add('da'); };
const weg = (f) => { F = F.filter((g) => g !== f); f.lauf = {}; f.da = false; f.dinge.forEach((d) => d.remove()); f.el.remove(); };
const raeume = () => { const L = F; F = []; for (const f of L) { f.lauf = {}; f.da = false; f.el.classList.remove('da'); f.dinge.forEach((d) => d.remove()); f.el.animate({ opacity: [1, 0] }, 160).finished.catch(() => {}).then(() => f.el.remove()); } document.querySelectorAll('.spur,.mini').forEach((e) => e.remove()); };
const erscheine = (f) => a(f, f.el, { opacity: [0, 1] }, 300);
/* Kommt aus einem anderen Bereich herein */
async function rein(f) {
  const p = f.ziel, W_ = breite(), l = p.x + f.b / 2 < W_ / 2; if (!STAND.includes(p.q.art) && f.art !== 'eule') return tauchAuf(f);
  if (f.ausTuer && heimQ()) { f.ausTuer = false; await ausDerTuer(f); await geheZu(f, p); return winke[f.art](f); }
  if (f.vomAst) { const M = f.vomAst; f.vomAst = null; ort(f, M.x + (M.links ? -0.3 : 0.75) * M.b, M.y - f.h * 0.1); return geheZu(f, p); }
  if (f.art === 'eule') ort(f, l ? -f.b - 6 : W_ + 6, boden(f) - zw(60, 140)); else { f.q = unten_(); ort(f, l ? -f.b - 4 : W_ + 4, boden(f)); } await geheZu(f, p); await winke[f.art](f);
}
async function raus(f) {
  f.el.classList.remove('da'); f.da = false; const W_ = breite(), l = f.x + f.b / 2 < W_ / 2; if (ruhig.matches) return a(f, f.el, { opacity: [1, 0] }, 300, { fill: 'forwards' });
  await winke[f.art](f); if (f.art === 'eule') return fluege(f, l ? -f.b - 8 : W_ + 8, f.y - zw(50, 130)); if (!STAND.includes(f.q.art)) return tauchAb(f); if (f.q.art !== 'oben') return lauf(f, l ? -f.b - 6 : W_ + 6);
  const r = f.q.k.getBoundingClientRect(), s = r.left < 40 && (l || r.right <= W_ - 40) ? -1 : r.right > W_ - 40 ? 1 : 0;
  if (s) { await lauf(f, s < 0 ? r.left - f.b * 0.4 : r.right - f.b * 0.6); return springe(f, s < 0 ? -f.b - 8 : W_ + 8, null, f.y + 120); }
  await geheZu(f, { q: unten_(), x: imBild(f, l ? 100 : W_ - f.b) }); await lauf(f, W_ + 6);
}
const einschlafen = { katze: async (f) => { await TUT.katze.strecken(f); }, schneemann: async (f) => { miene(f, 'zu'); await a(f, 'kopf', { rotate: ['0deg', '5deg', '3deg', '6deg'], translate: ['0 0', '0 4px', '0 2px', '0 6px'] }, 2200); } };
const setzUm = (f, p = suche(f)) => { if (!p) return; f.zuhause = false; f.ziel = p; f.q = p.q; f.raum = [p.i0, p.i1 - f.b]; neu(f); ort(f, p.x, boden(f)); erscheine(f); };
async function leben(f, sofort) {
  const dran = () => F.includes(f), hierbleiben = () => hierSein(f.art);
  await tue(f, sofort ? erscheine : rein); if (!dran()) return; fertig(f); f.warSchlaf = sofort;
  while (dran()) {
    if (f.regie || f.tippt || document.hidden || fenster()) { await warte(200); continue; }
    if (!hierbleiben()) { await tue(f, raus); if (dran()) weg(f); return; }
    /* Zum Schlafen geht die Katze auf ihr Kissen, wenn es da ist */
    if (f.art === 'katze' && schlaeft('katze') && !f.warSchlaf && !daheim('katze') && hier() === 'ich' && heimQ() && !W.trio) { W.f.katze.heim = W.f.katze.schlaf; sichere(); }
    if (heimQ() && !tippt() && daheim(f.art) !== !!f.zuhause) {
      const hin = !f.zuhause, zeig = imBlick() && !ruhig.matches; if (hin && f.art === 'schneemann') { if (zeig) { let ok; await tue(f, async () => { await heimwaerts(f); ok = true; f.el.style.opacity = 0; }); if (!ok) continue; } if (dran()) { W.f.schneemann.drin = true; sichere(); weg(f); } return; }
      if (hin) { if (zeig) { let ok; await tue(f, async () => { await heimwaerts(f); ok = true; }); if (!ok || !dran()) continue; } else setzUm(f, bettPlatz(f)); f.raum = [f.x, f.x]; f.zuhause = true; if (!f.regie) fertig(f); }
      else { f.zuhause = false; f.neuPlatz = f.muss = true; f.warSchlaf = false; if (zeig && f.art === 'katze') await tue(f, () => springe(f, f.x - f.b * 1.15, heimQ())); }
      continue;
    }
    if (schlaeft(f.art)) {
      if (f.art === 'eule') { const M = F.find((g) => g.art === 'schneemann' && g.da && !g.regie && !g.luft); if (!M) { await warte(400); continue; } f.el.classList.remove('da'); if (!ruhig.matches) await tue(f, () => fluege(f, M.x + (M.links ? -0.55 : 0.75) * M.b, M.y - f.h * 0.1)); if (dran()) { M.el.classList.add('traegt'); weg(f); } return; }
      if (!f.warSchlaf && !ruhig.matches) { await tue(f, einschlafen[f.art]); if (f.tippt || f.regie) continue; }
      if (!dran()) return; neu(f); f.warSchlaf = f.schlaf = true; f.fig.classList.add('schlaeft'); if (f.q.k) { W.f[f.art].platz = merke(f.q, f.x); sichere(); }
      while (dran() && schlaeft(f.art) && hierbleiben() && !f.regie && !f.neuPlatz) await warte(400); f.schlaf = false; if (!dran()) return;
      if (f.neuPlatz) { f.neuPlatz = false; setzUm(f); } else if (!f.regie) { f.warSchlaf = false; await tue(f, f.art === 'katze' ? TUT.katze.strecken : ruhe, 2500); } continue;
    }
    if (f.zuhause) f.neuPlatz = false;
    else if (hier() === 'ich' && !f.neuPlatz && Date.now() > f.wandert && heimQ() && !W.trio && Math.random() < 0.45 && geh_heim(f.art, zw(30, 90))) { f.wandert = Date.now() + zw(6e5, 15e5); continue; }
    else if (f.neuPlatz || Date.now() > f.wandert) { f.neuPlatz = false; f.wandert = Date.now() + zw(6e5, 15e5); const p = suche(f); if (!p) { await warte(1500); continue; } if (ruhig.matches || p.ganz) { if (p.ganz && !f.muss) continue; f.muss = false; setzUm(f); } else { f.muss = false; await tue(f, geheZu, p); if (dran() && !f.regie) fertig(f); } continue; }
    if (ruhig.matches || tippt()) { await warte(600); continue; }
    await tue(f, ruhe, zw(25000, 60000)); if (!dran() || f.tippt || f.regie || f.neuPlatz || tippt() || !hierbleiben() || schlaeft(f.art)) continue;
    const allein = !f.zuhause && !F.some((g) => g !== f && g.q.k === f.q.k), l = Object.keys(TUT[f.art]).filter((k) => k !== f.tat && (allein || !['umher', 'wolle'].includes(k)) && (k !== 'umher' || Math.random() < 0.2)); f.tat = eins(l); await tue(f, TUT[f.art][f.tat]);
  }
}
const spaeter = {};
function hole(art, sofort, vomAst) {
  if (Date.now() < spaeter[art]) return; const heim = sofort && BETT[art] && heimQ() && daheim(art), tuer = art === 'schneemann' && W.f[art].drin && heimQ() && !sofort; if (art === 'schneemann') W.f[art].drin = false;
  for (const g of [zw(0.95, 1.05), 0.88, 0.78, 0.64]) {
    const h = (innerWidth < 640 ? 46 : 54) * g, m = { art, h, b: h * 240 / 330 }, p = heim ? bettPlatz(m) : (schlaeft(art) && erinnere(W.f[art].platz)) || suche(m); if (!p || (p.ganz && g > 0.78)) continue;
    const f = figur(art, p.q, h); f.ziel = p; f.raum = p.i0 === undefined ? [p.x, p.x] : [p.i0, p.i1 - f.b]; W.f[art].seite = seite_(); sichere(); f.vomAst = vomAst; f.ausTuer = tuer; f.zuhause = !!heim; ort(f, p.x, boden(f)); schau(f, !schlaeft(art) && Math.random() < 0.5); if (art === 'schneemann') f.el.classList.toggle('traegt', schlaeft('eule')); F.push(f); leben(f, sofort || p.ganz || ruhig.matches || (schlaeft(art) && !tuer && !daheim(art))).catch(console.error); return;
  }
  spaeter[art] = Date.now() + 1200;
}

/* ---------- Zusammen. Zu zweit kleine Szenen, zu dritt bauen sie einen Schneemann oder spielen Verstecken ---------- */
let regie = false;
async function fuehre(A, fn) {
  regie = true; for (const f of A) { f.regie = true; if (f.schlaf) f.schlaf = false; neu(f); }
  try { await fn(A); return true; } catch (e) { if (!abbruch(e)) console.error(e); return false; } finally { regie = false; for (const f of A) { f.regie = false; if (F.includes(f)) { neu(f); fertig(f); f.wandert = Date.now() + zw(6e5, 12e5); } } }
}
/* Alle auf eine Linie, nebeneinander mit Abstand. extra: Platz, der zwischen dem ersten und dem zweiten frei bleibt */
async function sammle(A, extra = 0) {
  const b = Math.max(...A.map((f) => f.b)), ab = b * 1.12, m = { art: 'alle', b, h: Math.max(...A.map((f) => f.h)), mit: A }, breit = ab * (A.length - 1) + b + extra, p = suche(m, breit, false); if (!p || !['oben', 'ende', 'heim'].includes(p.q.art)) return null;
  const L = extra ? A : [...A].sort((f, g) => f.x - g.x); await Promise.all(L.map((f, i) => { const x = p.x + i * ab + (i ? extra : 0); f.platz = x; return geheZu(f, { q: p.q, x }).then(() => { f.raum = [p.i0, p.i1 - f.b]; }); })); return p;
}
async function zuZweit(A) { if (!await sammle(A)) return; const arten = A.map((f) => f.art), L = Object.keys(SZENEN).filter((k) => SZENEN[k][0].split(' ').filter(Boolean).every((q) => arten.includes(q))), [w, fn] = SZENEN[eins(L)], S = A.find((f) => f.art === w) || A[0]; await fn(S, A.filter((f) => f !== S), A); }

function mini(q, x, h, fertig_) { const e = document.createElement('div'), b = h * 0.8; e.className = 'tier mini'; e.style.cssText = `width:${b}px;height:${h}px`; render(html`<${Mini} />`, e); buehne.prepend(e); const m = { e, q, x, h, b, y: () => Math.round(linie(q) + scrollY - h * 146 / 150) }; e.style.translate = `${x}px ${m.y()}px`; e.mini = m; if (fertig_) e.classList.add('ganz'); return m; }
const schmilz = (e) => { if (e.weg) return; e.weg = true; e.animate({ scale: ['1 1', '1.15 .6', '1.5 .08'], opacity: [1, 1, 0] }, { duration: 6000, easing: 'ease-in' }).finished.catch(() => {}).then(() => e.remove()); };
async function bauen(A) {
  const [K, M, E] = ['katze', 'schneemann', 'eule'].map((x) => A.find((f) => f.art === x)), h = M.h * 0.62, p = await sammle([K, M, E], h * 0.8); if (!p) return verstecken(A);
  const o = { fill: 'forwards' }, m = mini(p.q, K.x + K.b * 1.06, h), t = (c) => m.e.querySelector('.m-' + c), zeig = (c, kf, ms, z = {}) => { t(c).classList.add('an'); return a(M, t(c), kf, ms, z); }, mitte = m.x + m.b / 2;
  schau(K, false); schau(M, true); schau(E, true); [K, M, E].forEach((f) => miene(f, 'lacht', 900)); await Promise.all([hopp(K, 20, 520), hopp(M, 20, 520), hopp(E, 20, 520)]);
  /* Es schneit, die Katze rollt daraus eine Kugel, der Schneemann setzt den Kopf darauf */
  const schnei = (n) => streu(M, 'flocke', n, { x: [-60, 330], y: -90, hin: 400, ms: 1500, dreh: 160, u: 1.6 }); miene(M, 'weit', 1500); const w = { iterations: 3 }; dr(M, 'arm1', [0, 48, 0], 700, w); dr(M, 'arm2', [0, -48, 0], 700, w); schnei(9); await pause(M, 1500);
  const x0 = K.x; await lauf(K, Math.max(p.i0, x0 - K.b * 0.35)); schau(K, false); schnei(6); const rollt = zeig('k1', { translate: ['-46px 0', '0 0'], scale: ['.25', '1'] }, 2400, { easing: 'linear' }); dr(M, t('r1'), [0, 330], 2400, { easing: 'linear' }); await Promise.all([rollt, geh(K, x0 + K.b * 0.12, 2400)]); await dr(K, 'pfote', [0, -70, 0, -70, 0], 700); miene(K, 'lacht', 1200);
  schnei(5); dr(M, 'arm1', [0, 90, 60, 0], 1100); dr(M, 'alles', [0, 6, -7, 0], 1100); await pause(M, 380); await zeig('k2', { translate: ['60px 20px', '30px -50px', '0 0', '0 -7px', '0 0'], scale: ['.5', '1', '1', '1', '1'] }, 950); await lauf(K, x0); schau(K, false);
  /* Die Eule holt Äste, die Katze gräbt eine Karotte aus */
  const aeste = async () => { const ex = E.x, ey = E.y, W_ = breite(), r = E.x > W_ / 2, aussen = [r ? W_ + 8 : -E.b - 8, ey - 90]; for (const c of ['a2', 'a1']) { await fluege(E, ...aussen); const d = ding(E, 'zweig'), hin = [mitte - E.b / 2 + (c === 'a2' ? 1 : -1) * m.b * 0.3, m.y() - E.h * 0.95], ms = 900 + Math.abs(aussen[0] - hin[0]) * 3, tr = ([x, y]) => [x + E.b / 2, y + E.h * 0.97]; d.style.translate = tr(hin).map(px).join(' '); sch(E, d, bahn(aussen, hin, 20).map(tr), ms); E.x = aussen[0]; await flieg(E, ...hin, 20, ms); d.remove(); zeig(c, { rotate: [c === 'a1' ? '40deg' : '-40deg', c === 'a1' ? '-12deg' : '12deg', '0deg'] }, 420); fluegel(E, 300, 100); await pause(E, 200); } await fluege(E, ex, ey); schau(E, true); };
  const karotte = async () => { await pause(K, 900); await tauchAb(K); await pause(K, 900); miene(K, 'geht'); schau(K, false); const d = ding(K, 'nase'), im = () => wo(K, 606, 236), z = im(); d.style.translate = z.map(px).join(' '); K.el.classList.add('taucht'); a(K, d, { opacity: [0, 0, 1] }, 700); await sch(K, null, [[0, '104%'], [0, '-8%'], [0, 0]], 700, o); K.el.classList.remove('taucht'); await pause(K, 500); await werfe(K, d, z, [mitte, m.y() + h * 0.37], 16, 480); d.remove(); K.fig.classList.remove('geht'); zeig('n', { scale: ['1.5', '1'] }, 260); miene(K, 'lacht'); await hopp(K, 16, 500); };
  const gesicht = async () => { await pause(M, 1600); dr(M, 'arm1', [0, 70, 40, 70, 0], 1300); await pause(M, 500); await zeig('g', { opacity: [0, 1] }, 300); await pause(M, 900); dr(M, 'arm1', [0, 80, 0], 900); await zeig('s', { opacity: [0, 1], translate: ['0 -14px', '0 0'] }, 400); };
  await Promise.all([aeste(), karotte(), gesicht()]); W.mini = { ...merke(p.q, m.x), h, bis: Date.now() + 3e5 }; sichere(); m.e.classList.add('ganz');
  schau(K, false); schau(M, true); schau(E, true); await tanz([K, M, E]);
}
async function verstecken(A) {
  const S = eins(A), V = misch(A.filter((f) => f !== S)); let zaehlt = true; miene(S, 'zu'); const zaehle = (async () => { let n = 0; while (zaehlt || n < 4) { n++; await a(S, 'kopf', { rotate: ['0deg', '6deg', '0deg'], translate: ['0 0', '0 5px', '0 0'] }, 800); } })();
  const verst = Promise.all(V.map(async (v) => { const p = suche(v, v.b, false); if (p) await geheZu(v, p); v.el.classList.remove('da'); v.el.classList.add('taucht'); await sch(v, null, [[0, 0], [0, '-7%'], [0, '56%']], 600, { fill: 'forwards' }); })).finally(() => { zaehlt = false; }); await Promise.all([verst, zaehle]);
  S.fig.classList.remove('zu'); miene(S, 'weit', 900); await dr(S, 'kopf', [0, -13, -13, 14, 14, 0], 1900);
  for (const v of V) {
    const N = v.q.k.getBoundingClientRect(), s = S.x < v.x ? -1 : 1, geht = (x) => x > Math.max(0, N.left - 8) && x + S.b < Math.min(breite(), N.right + 8), x = [v.x + s * v.b * 1.02, v.x - s * v.b * 1.02].find(geht) ?? imBild(S, v.x + s * v.b * 0.9);
    await geheZu(S, { q: v.q, x }); zu(S, v); zu(v, S); await dr(S, 'alles', [0, 9, 9, 0], 900); miene(v, 'weit', 900); miene(S, 'lacht', 1500); hopp(S, 18, 520); await sch(v, null, [[0, '56%'], [0, '-14%'], [0, 0]], 520, { fill: 'forwards' }); v.el.classList.remove('taucht'); await pause(v, 500); miene(v, 'lacht', 1500); await Promise.all([hopp(S, 16, 480), hopp(v, 16, 480)]);
  }
  await Promise.all(A.map((f) => { miene(f, 'lacht'); return hopp(f, 24, 560, { iterations: 2 }); }));
}

/* ---------- Umziehen und Treffen. Zufällig sind höchstens zwei im selben Bereich, alle drei nur bei einem Treffen, etwa jeden dritten Tag ---------- */
let umzug = 0, szene = 0, seit = 0, los_ = 0;
function zieh() {
  umzug = Date.now() + zw(6e5, 15e5); const a = eins(ARTEN); if (W.trio || schlaeft(a) || daheim(a)) return;
  if (Math.random() < 0.35 && geh_heim(a, zw(40, 120))) return; versetze(a, anderswo(a)); sichere();
}
function treffen() {
  const t = Date.now(), tag = new Date().toDateString(), T = W.trio;
  if (W.tag !== tag) { W.tag = tag; const n = new Date().setHours(0, 0, 0, 0); W.treffen = [...Array(Math.random() < 0.3 ? 1 : 0)].map(() => n + zw(7, 21) * STD).sort((x, y) => x - y); sichere(); }
  if (T?.fertig) { if (t > T.fertig && !regie) { const O = misch(ORTE.filter((q) => q !== T.ort)); misch(ARTEN).forEach((a, i) => versetze(a, O[i])); W.trio = null; sichere(); } return; }
  if (T && T.ort !== hier() && !regie && ORTE.includes(hier())) { T.ort = hier(); T.seit = t; for (const a of ARTEN) versetze(a, hier()); sichere(); return; }
  /* Zu eng für drei: Das Treffen fällt aus */
  if (T && !regie && t - seit > 40000 && t - (T.seit ||= t) > 40000) { T.fertig = 1; return; }
  if (T) { if (regie || F.length < 3 || F.some((f) => !f.da || f.tippt || f.zuhause)) return; if (T.ort !== hier()) return; T.fertig = t + 18e4; los_ = t; sichere(); fuehre([...F], ruhig.matches ? async () => {} : T.spiel === 'bauen' ? bauen : verstecken).then((ok) => { if (!W.trio) return; W.trio.fertig = Date.now() + zw(40000, 90000); if (!ok && Date.now() - los_ < 25000) W.trio.fertig = 0; sichere(); }); return; }
  if (!(W.treffen?.[0] <= t) || regie || t - seit < 20000 || !ORTE.includes(hier()) || (ARTEN.some((a) => schlaeft(a) && ortVon(a) === hier()) && t - W.treffen[0] < 1.5 * STD)) return;
  W.treffen = W.treffen.slice(1).map((x) => Math.max(x, t + 1.5 * STD)); W.spiel = W.spiel === 'bauen' || (!W.spiel && Math.random() < 0.5) ? 'verstecken' : 'bauen'; W.trio = { ort: hier(), spiel: W.spiel }; for (const a of ARTEN) { if (schlaeft(a)) { if (a === 'eule') W.f.eule.ort = W.f.schneemann.ort; wecke(a); } versetze(a, hier()); } sichere();
}

/* ---------- Takt. Beim Lösen, Spielen und in geöffneten Sachen zeigen sie sich nicht ---------- */
const tippt = () => !!document.activeElement?.matches('input,textarea,select'), fenster = () => !!document.querySelector('dialog[open]');
const erlaubt = () => { const [, , u = '', r] = location.hash.split('/'); return da() && !r && !/puzzle|training|gehoer|werkzeug|vergleich|karten/.test(u); };
let bereit = 0, gleich = 0, pruef = 0;
function takt() {
  const jetzt = Date.now(); if (!erlaubt()) { if (F.length || document.querySelector('.mini')) raeume(); return; }
  if (document.hidden || fenster() || jetzt < bereit) return;
  if (!tippt()) { if (jetzt > umzug) zieh(); treffen(); } pflege();
  /* Wer hier sein soll, aber fehlt, kommt. Direkt nach dem Seitenwechsel sitzt er schon da */
  const M = F.find((f) => f.art === 'schneemann'); for (const a of ARTEN) if (hierSein(a) && !F.some((f) => f.art === a) && !(a === 'eule' && schlaeft(a)) && !(a === 'schneemann' && daheim(a) && (W.f[a].drin || !heimQ()))) { const ast = a === 'eule' && M?.da && M.el.classList.contains('traegt'); if (ast) M.el.classList.remove('traegt'); hole(a, jetzt < gleich, ast ? M : null); }
  const z = W.mini; if (z) { let e = document.querySelector('.mini'); if (jetzt > z.bis) { W.mini = null; sichere(); if (e) schmilz(e); } else if (!e) { const p = erinnere(z); if (p) mini(p.q, p.x, z.h, true); } }
  for (const e of document.querySelectorAll('.mini')) { if (!e.mini.q.k.isConnected) e.remove(); else e.style.translate = `${e.mini.x}px ${e.mini.y()}px`; }
  for (const f of F) { if (f.q.k && !f.q.k.isConnected) { f.muss = true; if (!f.regie && f.da && !f.tippt) setzUm(f); continue; } if (!f.luft && f.da && !f.regie) { const y = boden(f); if (Math.abs(y - f.y) > 1) ort(f, f.x, y); if (f.zuhause && f.q.k) { const x = heimX(HEIM.mitte[f.art]) - f.b / 2; if (Math.abs(x - f.x) > 1) ort(f, x, f.y); } } if (jetzt > f.blink && !ruhig.matches && !f.schlaf) { f.blink = jetzt + zw(2200, 5500); f.fig.classList.add('blink'); setTimeout(() => f.fig.classList.remove('blink'), 140); } }
  const A = F.filter((f) => f.da && !f.tippt && !f.schlaf && !f.luft && !f.zuhause); if (!regie && !W.trio && F.length === 2 && A.length === 2 && !ruhig.matches && !tippt() && !A.some((f) => schlaeft(f.art) || !hierSein(f.art))) { if (!szene) szene = jetzt + zw(2e5, 5e5); else if (jetzt > szene) { szene = jetzt + zw(12e5, 24e5); fuehre(A, zuZweit); return; } }
  if (jetzt < pruef || regie) return; pruef = jetzt + 900;
  /* Rückt etwas an ihren Platz, machen sie ihn frei. Beim Scrollen bleiben sie, wo sie sind */
  const L = hindernisse(); for (const f of F) { if (!f.da || f.tippt || f.luft || f.neuPlatz || f.zuhause || !f.el.classList.contains('da') || f.y + f.h < scrollY - 40 && f.schlaf) continue;
    if (stoert(L, f.x + 3, f.y - scrollY + 5, f.b - 6, f.h - 9)) { f.neuPlatz = f.muss = true; if (!f.schlaf) neu(f); }
  }
}
export function start() {
  if (buehne) return; buehne = document.createElement('div'); buehne.className = 'tiere'; buehne.setAttribute('aria-hidden', 'true'); document.body.append(buehne); lade(); schlaeft('eule'); if (W.trio && !W.trio.fertig && !ORTE.includes(hier())) W.trio = null; umzug = Date.now() + zw(3e5, 9e5); seit = Date.now(); gleich = seit + 1500; setInterval(takt, 200);
  /* Neue Seite: wer dort ist, sitzt schon da, sobald sie gezeichnet ist. Ein Treffen, das noch nicht losging, kommt mit */
  addEventListener('hashchange', () => { raeume(); seit = Date.now(); szene = 0; bereit = seit + 350; gleich = seit + 1500; if (W.trio && !W.trio.fertig && ORTE.includes(hier())) { W.trio.ort = hier(); for (const a of ARTEN) versetze(a, hier()); sichere(); } });
}
export const stand = () => ({ W, F });
