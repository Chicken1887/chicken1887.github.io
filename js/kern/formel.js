/* Liest Rechenausdrücke wie „2x² - 3sin(x)/k“ und macht daraus eine Funktion. Ohne eval. */
const FN = { sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan, sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, ln: Math.log, log: Math.log10, lg: Math.log10, exp: Math.exp, sqrt: Math.sqrt, wurzel: Math.sqrt, abs: Math.abs, fak: (n) => { let r = 1; for (let i = 2; i <= Math.min(170, Math.round(n)); i++) r *= i; return r; } };
const HOCH = { '⁰': 0, '¹': 1, '²': 2, '³': 3, '⁴': 4, '⁵': 5, '⁶': 6, '⁷': 7, '⁸': 8, '⁹': 9 };
export function lies(text, grad = false) {
  const t = String(text).trim().replace(/^\s*(?:y|[a-zA-Z]\s*\(\s*x\s*\))\s*=\s*/, '').replace(/(\d),(\d)/g, '$1.$2').replace(/[·×∙]/g, '*').replace(/[÷:]/g, '/').replace(/[−–]/g, '-').replace(/\*\*/g, '^').replace(/π/g, ' pi ').replace(/√/g, 'sqrt').replace(/⁻([⁰¹²³⁴⁵⁶⁷⁸⁹]+)/g, (_, z) => `^(-${[...z].map((c) => HOCH[c]).join('')})`).replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (z) => '^' + [...z].map((c) => HOCH[c]).join(''));
  let i = 0; const par = new Set(), ws = () => { while (/\s/.test(t[i] || '')) i++; }, fehler = (m) => { throw new Error(m); };
  const summe = () => { let a = produkt(); for (; ;) { ws(); const c = t[i]; if (c !== '+' && c !== '-') return a; i++; const l = a, r = produkt(); a = c === '+' ? (v) => l(v) + r(v) : (v) => l(v) - r(v); } };
  const produkt = () => { let a = vorz(); for (; ;) { ws(); const c = t[i]; if (c === '*' || c === '/') { i++; const l = a, r = vorz(); a = c === '*' ? (v) => l(v) * r(v) : (v) => l(v) / r(v); } else if (c && /[a-zA-Zα-ωΑ-Ω0-9.(|]/.test(c) && !(c === '|' && betrag)) { const l = a, r = potenz(); a = (v) => l(v) * r(v); } else return a; } };
  const vorz = () => { ws(); if (t[i] === '-') { i++; const a = vorz(); return (v) => -a(v); } if (t[i] === '+') { i++; return vorz(); } return potenz(); };
  const potenz = () => { let a = atom(); ws(); if (t[i] === '!') { i++; const b = a; a = (v) => FN.fak(b(v)); ws(); } if (t[i] === '^') { i++; const l = a, r = vorz(); a = (v) => { const x = l(v), y = r(v), z = x ** y; if (Number.isNaN(z) && x < 0) { const n = Math.round(1 / y); if (Math.abs(1 / y - n) < 1e-9 && n % 2) return -((-x) ** y); } return z; }; } return a; };
  let betrag = 0;
  const atom = () => {
    ws(); const c = t[i]; if (c === undefined) fehler('Da fehlt noch etwas.');
    if (c === '(') { i++; const b0 = betrag; betrag = 0; const a = summe(); betrag = b0; ws(); if (t[i] !== ')') fehler('Eine Klammer fehlt.'); i++; return a; }
    if (c === '|') { i++; betrag++; const a = summe(); betrag--; ws(); if (t[i] !== '|') fehler('Ein Betragsstrich fehlt.'); i++; return (v) => Math.abs(a(v)); }
    const z = t.slice(i).match(/^(\d+\.?\d*|\.\d+)(?:[eE]([+-]?\d+)(?![a-zA-Z]))?/); if (z) { i += z[0].length; const n = +z[0]; return () => n; }
    const w = t.slice(i).match(/^[a-zA-Zα-ωΑ-Ω]+/); if (!w) fehler(`„${c}“ verstehe ich nicht.`);
    const f = Object.keys(FN).sort((a, b) => b.length - a.length).find((k) => w[0].toLowerCase().startsWith(k));
    if (f) { i += f.length; ws(); let e = null; if (t[i] === '^') { i++; e = atom(); ws(); } const a = t[i] === '(' ? atom() : potenz(), g = FN[f], in_ = grad && /^(sin|cos|tan)$/.test(f) ? Math.PI / 180 : 1, aus = grad && /^a(sin|cos|tan)$/.test(f) ? 180 / Math.PI : 1; return e ? (v) => (g(a(v) * in_) * aus) ** e(v) : (v) => g(a(v) * in_) * aus; }
    if (/^pi/i.test(w[0])) { i += 2; return () => Math.PI; }
    const n = w[0][0]; i++; if (n === 'e') return () => Math.E; if (n !== 'x') par.add(n); return (v) => v[n] ?? 1;
  };
  const a = summe(); ws(); if (i < t.length) fehler(t[i] === ')' ? 'Eine Klammer ist zu viel.' : `„${t[i]}“ verstehe ich nicht.`);
  return { f: (x, p = {}) => a({ ...p, x }), par: [...par].sort() };
}
export const abl = (f, n = 1) => (x) => { const h = (n === 1 ? 1e-5 : 1e-3) * Math.max(1, Math.abs(x)); return n === 1 ? (f(x - 2 * h) - 8 * f(x - h) + 8 * f(x + h) - f(x + 2 * h)) / (12 * h) : (-f(x - 2 * h) + 16 * f(x - h) - 30 * f(x) + 16 * f(x + h) - f(x + 2 * h)) / (12 * h * h); };
/* Nullstellen mit Vorzeichenwechsel und Berührstellen in [a, b] */
export function nullstellen(f, a, b, n = 1600) {
  const o = [], add = (x) => { if (Number.isFinite(x) && !o.some((y) => Math.abs(y - x) < (b - a) * 1e-4)) o.push(Math.abs(x) < 1e-9 ? 0 : x); }, h = (b - a) / n; let x0 = a, y0 = f(a), ym = NaN;
  for (let i = 1; i <= n; i++) {
    const x1 = a + i * h, y1 = f(x1);
    if (y0 === 0) add(x0); else if (y0 * y1 < 0) { let l = x0, r = x1, yl = y0; for (let k = 0; k < 60; k++) { const m = (l + r) / 2, y = f(m); if (y === 0) { l = r = m; break; } if (yl * y < 0) r = m; else { l = m; yl = y; } } const m = (l + r) / 2; if (Math.abs(f(m)) < 1e-3 * (1 + Math.max(Math.abs(y0), Math.abs(y1)))) add(m); } else if (Math.abs(y0) < Math.abs(ym) && Math.abs(y0) <= Math.abs(y1) && ym * y0 > 0) { let l = x0 - h, r = x1; for (let k = 0; k < 90; k++) { const p = l + (r - l) / 3, q = r - (r - l) / 3; Math.abs(f(p)) < Math.abs(f(q)) ? (r = q) : (l = p); } if (Math.abs(f((l + r) / 2)) < 1e-9 * (1 + Math.abs(ym))) add((l + r) / 2); }
    ym = y0; x0 = x1; y0 = y1;
  }
  return o.sort((p, q) => p - q).slice(0, 30);
}
export function integral(f, a, b, n = 2000) { const h = (b - a) / n; let s = f(a) + f(b); for (let i = 1; i < n; i++) s += f(a + i * h) * (i % 2 ? 4 : 2); return (s * h) / 3; }
export const rund = (x, s = 6) => { if (!Number.isFinite(x)) return Number.isNaN(x) ? 'nicht definiert' : x > 0 ? '∞' : '−∞'; if (x !== 0 && (Math.abs(x) >= 1e9 || Math.abs(x) < 1e-5)) { const [m, e] = x.toExponential(Math.min(s - 1, 8)).split('e'); return `${String(+m).replace('.', ',').replace('-', '−')} · 10${String(+e).replace(/./g, (c) => (c === '-' ? '⁻' : '⁰¹²³⁴⁵⁶⁷⁸⁹'[c]))}`; } return String(+x.toPrecision(s)).replace('.', ',').replace('-', '−'); };
