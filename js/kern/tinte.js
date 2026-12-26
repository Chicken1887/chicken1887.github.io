/* Schreiben mit Apple Pencil, Finger oder Maus: Striche aufnehmen, zeichnen, radieren und klein speichern.
   Ein Blatt besteht aus Feldern [data-b] mit je einem <svg class="tinte">. Alle Koordinaten beziehen sich auf eine Feldbreite von 720, so passt die Schrift auf jedem Gerät */
export const BREITE = 720;
/* Ein Strich ist ein Text: Farbe, Breite, dann die Wege von Punkt zu Punkt in Viertelpunkten, je ein Zeichen. Große Sprünge stehen als ~ mit drei Zeichen */
const Z = Array.from({ length: 92 }, (_, i) => String.fromCharCode(35 + i)).filter((c) => c !== '\\' && c !== '~'), N = Z.length, W = new Map(Z.map((c, i) => [c, i])), H = N >> 1, G = Math.floor(N ** 3 / 2);
const zahl = (v) => { if (v >= -H && v < N - H) return Z[v + H]; const n = Math.max(0, Math.min(N ** 3 - 1, v + G)); return '~' + Z[Math.floor(n / N / N)] + Z[Math.floor(n / N) % N] + Z[n % N]; };
export function packe(art, P) { let x = 0, y = 0, t = art; for (const [a, b] of P) { const X = Math.round(a * 4), Y = Math.round(b * 4); t += zahl(X - x) + zahl(Y - y); x = X; y = Y; } return t; }
const merk = new Map();
export function lies(s) {
  let P = merk.get(s); if (P) return P; P = []; let i = 2, x = 0, y = 0; const n = () => { if (s[i] === '~') { const v = W.get(s[i + 1]) * N * N + W.get(s[i + 2]) * N + W.get(s[i + 3]) - G; i += 4; return v; } return W.get(s[i++]) - H; };
  while (i < s.length) { x += n(); y += n(); if (!Number.isFinite(x + y)) break; P.push([x / 4, y / 4]); } if (merk.size > 9000) merk.clear(); merk.set(s, P); return P;
}
const r = (v) => Math.round(v * 100) / 100;
export function weg(P) { if (!P.length) return ''; let d = `M${r(P[0][0])} ${r(P[0][1])}`; if (P.length < 3) return d + `L${r(P.at(-1)[0] + 0.01)} ${r(P.at(-1)[1])}`; for (let i = 1; i < P.length - 1; i++) d += `Q${r(P[i][0])} ${r(P[i][1])} ${r((P[i][0] + P[i + 1][0]) / 2)} ${r((P[i][1] + P[i + 1][1]) / 2)}`; return d + `L${r(P.at(-1)[0])} ${r(P.at(-1)[1])}`; }
export const FARBEN = { s: ['#1d1d1f', 'Schwarz'], b: ['#1f4fbf', 'Blau'], g: ['#1f7a3d', 'Grün'], r: ['#c22a20', 'Rot'], m: ['#ffd400', 'Marker'] };
const DICK = { 1: 1.7, 2: 2.5, 3: 4, 9: 18 };
const NS = 'http://www.w3.org/2000/svg';
const strich = (s) => { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', weg(lies(s))); p.setAttribute('stroke', FARBEN[s[0]]?.[0] || '#1d1d1f'); p.setAttribute('stroke-width', DICK[s[1]] || 2.5); if (s[0] === 'm') p.setAttribute('opacity', '.4'); p.__s = s; return p; };

/* Verbindet ein Blatt mit seinen Strichen. o: { stand: { Feld: [Strich, …] }, neu(stand) nach jeder Änderung, zug(n, m) für Rückgängig und Wiederholen, hinweis() wenn ein Finger auf ein Antwortfeld tippt } */
export class Tinte {
  constructor(el, o) { Object.assign(this, { el, o, s: o.stand || {}, vor: [], nach: [], art: 'b2', mittel: 'stift', finger: false, penZeit: 0, akt: null }); this.ab = new AbortController(); const ev = (t, f, p) => el.addEventListener(t, f, { signal: this.ab.signal, ...p });
    ev('pointerdown', (e) => this.runter(e)); ev('pointermove', (e) => this.zieh(e)); ev('pointerup', (e) => { const t = this.tipp; this.tipp = null; if (t && Date.now() - t[2] < 350 && Math.hypot(e.clientX - t[0], e.clientY - t[1]) < 9) this.o.hinweis?.(); this.hoch(e); }); ev('pointercancel', (e) => this.hoch(e, true));
    /* Der Stift schreibt, der Finger verschiebt die Seite. Deshalb nur beim Schreiben das Scrollen unterbinden, auch für den Handballen. Schreibt der Finger, verschieben zwei Finger */
    const halt = (e) => { if (this.finger && e.touches.length > 1) { const y = [...e.touches].reduce((a, t) => a + t.clientY, 0) / e.touches.length; if (e.type === 'touchmove' && this.zwei) scrollBy(0, this.zwei - y); this.zwei = y; if (e.cancelable) e.preventDefault(); return; } this.zwei = 0; const st = [...e.changedTouches].some((t) => t.touchType === 'stylus'); if (st) this.penZeit = Date.now(); if (this.frei(e.target)) return; if (st || this.akt || Date.now() - this.penZeit < 500 || (this.finger && e.touches.length === 1 && this.feld(e.changedTouches[0], true))) { if (e.cancelable) e.preventDefault(); } };
    ev('touchstart', halt, { passive: false }); ev('touchmove', halt, { passive: false }); ev('contextmenu', (e) => !this.frei(e.target) && e.preventDefault()); }
  weg() { this.ab.abort(); }
  frei(t) { return !!t?.closest?.('button,textarea,a,input,summary'); }
  /* Das Feld unter dem Punkt, sonst das nächste. genau: nur, wenn der Punkt darin liegt */
  feld(e, genau) { let b = e.target.closest?.('[data-b]'); if (!b && !genau) { let d = 1e9; for (const x of this.el.querySelectorAll('[data-b]')) { const q = x.getBoundingClientRect(), a = Math.max(q.top - e.clientY, e.clientY - q.bottom, 0); if (q.height && a < d) { d = a; b = x; } } } return b?.querySelector('svg.tinte')?.getClientRects().length ? b : null; }
  ort(b, e) { const q = b.getBoundingClientRect(), k = BREITE / q.width; return [(e.clientX - q.left) * k, (e.clientY - q.top) * k]; }
  runter(e) {
    if (this.frei(e.target) || (e.pointerType === 'mouse' && e.button)) return; if (e.pointerType === 'pen') this.penZeit = Date.now();
    if (e.pointerType === 'touch') { if (this.akt?.typ === 'touch') { this.hoch({ pointerId: this.akt.id }, true); return; } if (!this.finger || Date.now() - this.penZeit < 500) { if (!this.finger && e.target.closest?.('.tant')) this.tipp = [e.clientX, e.clientY, Date.now()]; return; } }
    if (this.akt) return; const b = this.feld(e); if (!b) return; e.preventDefault(); try { this.el.setPointerCapture(e.pointerId); } catch {}
    const m = this.mittel === 'radierer' || e.buttons & 32 ? 'radierer' : this.mittel; this.akt = { id: e.pointerId, typ: e.pointerType, b, m, P: [], start: this.s };
    if (m === 'radierer') return this.radiere(e); const art = m === 'marker' ? 'm9' : this.art, p = document.createElementNS(NS, 'path'); p.setAttribute('stroke', FARBEN[art[0]][0]); p.setAttribute('stroke-width', DICK[art[1]]); if (art[0] === 'm') p.setAttribute('opacity', '.4'); b.querySelector('svg.tinte g').append(p); Object.assign(this.akt, { p, art }); this.punkt(e);
  }
  punkt(e) { const A = this.akt, L = e.getCoalescedEvents?.() || []; for (const q of L.length ? L : [e]) { const [x, y] = this.ort(A.b, q), v = A.P.at(-1); if (v) { const nx = v[0] + (x - v[0]) * 0.72, ny = v[1] + (y - v[1]) * 0.72; if (Math.hypot(nx - v[0], ny - v[1]) < 0.7) continue; A.P.push([nx, ny]); } else A.P.push([x, y]); } A.letzt = this.ort(A.b, e); if (!A.bild) A.bild = requestAnimationFrame(() => { A.bild = 0; A.p?.setAttribute('d', weg(A.P)); }); }
  zieh(e) { const A = this.akt; if (!A || e.pointerId !== A.id) return; if (A.typ === 'pen') this.penZeit = Date.now(); A.m === 'radierer' ? this.radiere(e) : this.punkt(e); }
  hoch(e, abbruch) {
    const A = this.akt; if (!A || e.pointerId !== A.id) return; this.akt = null; if (A.typ === 'pen') this.penZeit = Date.now(); cancelAnimationFrame(A.bild); const k = A.b.dataset.b;
    if (A.m === 'radierer') { if (this.s !== A.start) this.merke(A.start); return; }
    A.p.remove(); if (abbruch && A.typ === 'touch') return; if (A.letzt && Math.hypot(A.letzt[0] - A.P.at(-1)[0], A.letzt[1] - A.P.at(-1)[1]) > 0.4) A.P.push(A.letzt);
    this.s = { ...this.s, [k]: [...(this.s[k] || []), packe(A.art, A.P)] }; this.male(k); this.merke(A.start);
  }
  /* Der Radierer nimmt ganze Striche weg, auch solche, die aus einem Nachbarfeld herüberragen */
  radiere(e) {
    for (const b of this.el.querySelectorAll('[data-b]')) { const k = b.dataset.b, L = this.s[k]; if (!L?.length) continue; const [x, y] = this.ort(b, e), R = 9, n = L.filter((s) => { const P = lies(s), z = R + (s[0] === 'm' ? 6 : 0); return !P.some(([a, c], i) => { const [p, q] = P[i + 1] || [a, c], l = (p - a) ** 2 + (q - c) ** 2, t = l ? Math.max(0, Math.min(1, ((x - a) * (p - a) + (y - c) * (q - c)) / l)) : 0; return (a + t * (p - a) - x) ** 2 + (c + t * (q - c) - y) ** 2 < z * z; }); }); if (n.length !== L.length) { this.s = { ...this.s, [k]: n }; this.male(k); } }
  }
  merke(alt) { this.vor.push(alt); if (this.vor.length > 200) this.vor.shift(); this.nach = []; this.sag(); }
  sag() { this.o.zug?.(this.vor.length, this.nach.length); this.o.neu?.(this.s); }
  zurueck() { if (!this.vor.length) return; this.nach.push(this.s); this.s = this.vor.pop(); this.male(); this.sag(); }
  wieder() { if (!this.nach.length) return; this.vor.push(this.s); this.s = this.nach.pop(); this.male(); this.sag(); }
  setze(s) { this.s = s || {}; this.vor = []; this.nach = []; this.male(); this.o.zug?.(0, 0); }
  /* Gleicht die Pfade eines Feldes mit den Strichen ab und fasst nur an, was sich geändert hat */
  male(nur) { for (const b of this.el.querySelectorAll('[data-b]')) if (!nur || b.dataset.b === nur) male(b, this.s[b.dataset.b] || []); }
}
export function male(b, L) {
  const g = b.querySelector('svg.tinte g'); if (!g) return; const t = `scale(${(b.clientWidth || BREITE) / BREITE})`; if (g.__t !== t) g.setAttribute('transform', (g.__t = t)); const alt = g.__L; if (alt === L || (!alt && !L.length)) return; g.__L = L;
  if (alt && L.length === alt.length + 1 && L.at(-2) === alt.at(-1)) { g.append(strich(L.at(-1))); return; }
  const da = new Map(); for (const p of [...g.children]) if (p.__s && !da.has(p.__s)) da.set(p.__s, p); else p.remove();
  for (const s of L) { g.append(da.get(s) || strich(s)); da.delete(s); } for (const p of da.values()) p.remove();
}
