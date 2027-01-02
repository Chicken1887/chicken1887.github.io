/* Notensatz mit abcjs und das Notenmodell des Komponisten: Töne ↔ ABC */
import { skript } from '../kern/ui.js';
export const abcjs = async () => { for (let v = 0; !globalThis.ABCJS && v < 3; v++) await skript('js/lib/abcjs.js' + (v ? `?neu=${Date.now()}` : '')).catch((e) => { if (v > 1) throw e; }); if (!globalThis.ABCJS) throw { msg: 'Das Notenbild ließ sich nicht laden. Prüf die Internetverbindung und lade die Seite neu.' }; return globalThis.ABCJS; };
/* Nur was für Tonhöhe und Rhythmus nötig ist. Die Einträge bleiben gezählt wie im Original, damit Antippen und Mitlaufen stimmen */
const schlicht = (l, ganz) => ({ ...l, bau: l.bau?.map(({ li, re, v, ve, ta, ton, ...b }) => ({ ...b, ...(ganz ? {} : { ...(ta ? { ta } : {}), ...(ton ? { ton } : {}) }) })), stimmen: l.stimmen.map((s) => ({ ...s, noten: s.noten.map(({ d, n, tup, tri, bogen, x, schl }) => ({ d, ...(n ? { n } : {}), ...(x ? { x } : {}), ...(tup ? { tup } : {}), ...(tri ? { tri } : {}), ...(ganz ? {} : { ...(bogen ? { bogen } : {}), ...(schl ? { schl } : {}) }) })) })) });
/* Zeichnet ein Lied nach el. An seltenen Zeichenfolgen scheitert abcjs, dann kommt das Stück ohne Vortragszeichen, statt gar nicht. Zurück: { v Notenbild, o Ergebnis von zuAbc, ohne: Zeichen weggelassen }.
   abcjs.js ist an einer Stelle geändert (appendStartingElement), bei einer neuen Fassung dort wieder eintragen */
export function zeichne(A, el, l, breite, wie, ohneTempo) {
  for (const w of [0, 1, 2]) try { const o = zuAbc(w ? schlicht(l, w > 1) : l, breite), v = A.renderAbc(el, ohneTempo ? o.abc.replace(/^Q:.*\n/m, '') : o.abc, wie)[0]; el.querySelectorAll('svg[aria-label]').forEach((x) => x.setAttribute('aria-label', l.t ? `Noten: ${l.t}` : 'Notenblatt')); return { v, o, ohne: w > 0 }; } catch (e) { console.warn('Notensatz', w, e?.message || e); el.replaceChildren(); if (w > 1) throw { msg: 'Dieses Stück ließ sich nicht zeichnen. Lies es noch einmal ein.' }; }
}
const B = 'CDEFGAB', HT = [0, 2, 4, 5, 7, 9, 11];
export const TONARTEN = [['C', 'C-Dur', 0], ['G', 'G-Dur', 1], ['D', 'D-Dur', 2], ['A', 'A-Dur', 3], ['E', 'E-Dur', 4], ['B', 'H-Dur', 5], ['F#', 'Fis-Dur', 6], ['F', 'F-Dur', -1], ['Bb', 'B-Dur', -2], ['Eb', 'Es-Dur', -3], ['Ab', 'As-Dur', -4], ['Db', 'Des-Dur', -5], ['Am', 'a-Moll', 0], ['Em', 'e-Moll', 1], ['Bm', 'h-Moll', 2], ['F#m', 'fis-Moll', 3], ['C#m', 'cis-Moll', 4], ['G#m', 'gis-Moll', 5], ['Dm', 'd-Moll', -1], ['Gm', 'g-Moll', -2], ['Cm', 'c-Moll', -3], ['Fm', 'f-Moll', -4], ['Bbm', 'b-Moll', -5], ['Gb', 'Ges-Dur', -6], ['Cb', 'Ces-Dur', -7], ['C#', 'Cis-Dur', 7], ['D#m', 'dis-Moll', 6], ['A#m', 'ais-Moll', 7], ['Ebm', 'es-Moll', -6], ['Abm', 'as-Moll', -7]];
export const vz = (ton) => { const n = TONARTEN.find((t) => t[0] === ton)?.[2] || 0, o = {}; if (n > 0) [3, 0, 4, 1, 5, 2, 6].slice(0, n).forEach((s) => { o[s] = 1; }); else [6, 2, 5, 1, 4, 0, 3].slice(0, -n).forEach((s) => { o[s] = -1; }); return o; };
/* Ton: { s: Stufe 0–6, o: Oktave (4 = eingestrichen), a: Vorzeichen −2 bis 2 } */
export const midi = (t) => 12 * (t.o + 1) + HT[t.s] + (t.a || 0);
export function ausMidi(m, ton) { const v = vz(ton), pc = m % 12, nv = TONARTEN.find((t) => t[0] === ton)?.[2] || 0, b = nv < 0 || (nv < 2 && (pc === 10 || pc === 3)); let k = null; for (let s = 0; s < 7; s++) if ((HT[s] + (v[s] || 0) + 12) % 12 === pc) k = { s, a: v[s] || 0 }; if (!k) { const s = HT.indexOf(pc); if (s >= 0) k = { s, a: 0 }; else if (b) { const q = HT.indexOf((pc + 1) % 12); k = { s: q, a: -1 }; } else k = { s: HT.indexOf((pc + 11) % 12), a: 1 }; } return { ...k, o: Math.floor((m - (k.a || 0)) / 12) - 1 }; }
export const schieb = (t, n, ton) => { const z = t.o * 7 + t.s + n, s = ((z % 7) + 7) % 7; return { s, o: Math.floor(z / 7), a: vz(ton)[s] || 0 }; };
const hoehe = (t) => { let x = t.o >= 5 ? B[t.s].toLowerCase() : B[t.s]; if (t.o > 5) x += "'".repeat(t.o - 5); if (t.o < 4) x += ','.repeat(4 - t.o); return x; };
export const taktLaenge = (t) => { const [z, n] = t.split('/').map(Number); return (z * 16) / n; };      // in Sechzehnteln
const schlag = (t) => { const [z, n] = t.split('/').map(Number); return n === 8 && z % 3 === 0 ? 6 : 16 / n; };
const LEN = (d) => { if (d === 1) return ''; let z = d, n = 1; while (n < 64 && Math.abs(z - Math.round(z)) > 1e-6) { z *= 2; n *= 2; } return n === 1 ? String(z) : `${Math.round(z)}/${n}`; };
/* Längen, die man als eine Note schreiben kann */
const EINE = [16, 12, 8, 6, 4, 3, 2, 1.5, 1, 0.5], FEIN = [...EINE, 0.75, 0.25].sort((a, b) => b - a); const zerlege = (d, fein) => { const o = []; let r = d; for (const e of fein ? FEIN : EINE) while (r >= e - 1e-9) { o.push(e); r -= e; } return o; };
export const klingt = (e) => (e.tup ? (e.d * e.tup[1]) / e.tup[0] : e.d * (e.tri ? 2 / 3 : 1));

/* ---------- Eingelesene Noten tragen mehr als selbst geschriebene. Alles ist freiwillig und darf fehlen ----------
   Ton-Eintrag: tup [3, 2] N-tole, vor [{ n, d }] Vorschläge, art ['stac', …], dyn 'mf', txt 'dolce' unter und txo 'rit.' über der Note, tp neues Tempo in Vierteln, ba/bz Bögen auf und zu, gab ['<(' …] Gabeln,
   ped ['an' | 'aus'], schl neuer Schlüssel ab hier, x unsichtbare Pause, g ganztaktige Pause. Was davon wie klingt, steht in vortrag.js
   Stimme: zeile Nummer der Notenzeile, zwei Stimmen können sich eine teilen
   Lied: bau [{ l Länge in 16teln, ta neuer Takt, ton neue Tonart, li/re Taktstrich links und rechts, v Klammer 1 oder 2, ve Klammer zu Ende, sys Zeile im Original }], spiel Einstellungen fürs Abspielen (vortrag.js), ki was eine KI geprüft hat (feinarbeit.js) */
const ARTIK = { stac: '.', stcm: '!wedge!', akz: '!accent!', marc: '!marcato!', ten: '!tenuto!', atem: '!breath!', ferm: '!fermata!', arp: '!arpeggio!', tr: '!trill!', mord: '!mordent!', prall: '!uppermordent!', dopp: '!turn!', trem: '!//!' }, DYN = ['pppp', 'ppp', 'pp', 'p', 'mp', 'mf', 'f', 'ff', 'fff', 'sfz'], VOR = { '-2': '__', '-1': '_', 0: '=', 1: '^', 2: '^^' }, SCHL = { treble: 'treble', bass: 'bass', alto: 'alto', tenor: 'tenor' };
/* In ABC beginnt mit % ein Kommentar und \\ hebt das nächste Zeichen auf. Beides verschluckt sonst den Rest der Zeile */
const kopfz = (t) => String(t || '').replace(/[\\\n\r]/g, ' ').replace(/%/g, '\uFF05').trim(), text = (t) => kopfz(t).replace(/"/g, "'") || ' ';
const schl = (s) => (SCHL[s] ? s : s?.replace('+8', '+8') || 'treble');
/* Beginn und Länge jedes Takts bis zur Stelle bis */
export function geruest(l, bis = 0) { const G = []; let p = 0, i = 0, T = taktLaenge(l.takt); do { const b = l.bau?.[i]; if (b?.ta) T = taktLaenge(b.ta); const n = b?.l || T; G.push({ von: p, l: n, voll: T, b: b || {} }); p += n; i++; } while (p < bis - 1e-2); return G; }
const dauer = (N) => N.reduce((x, e) => x + klingt(e), 0), laenge = (l) => Math.max(0, ...l.stimmen.map((s) => dauer(s.noten)));
/* Zusammengehörige N-tolen: Anfang → Zahl der Einträge */
function gruppen(N) { const o = new Map(); for (let i = 0; i < N.length; i++) { const u = N[i].tup; if (!u) continue; let j = i, s = 0; for (; j < N.length && N[j].tup?.[0] === u[0] && N[j].tup[1] === u[1]; j++) { s += klingt(N[j]); if (j > i && Math.abs(s * 4 - Math.round(s * 4)) < 1e-3) { j++; break; } } o.set(i, j - i); i = j - 1; } return o; }

/* Haltebögen in Akkorden findet abcjs nur, wenn der Ton in beiden Akkorden an derselben Stelle steht. ordne() legt die Reihenfolge fest,
   davor: Reihenfolge und gehaltene Töne des vorigen Akkords. Zurück kommen Reihenfolge, Töne mit Haltebogen und ob alle halten */
function ordne(n, davor, danach) {
  const M = n.map(midi).sort((a, b) => a - b), D = danach?.map(midi), halten = D ? M.filter((m) => D.includes(m)) : []; if (!davor && (!halten.length || halten.length === M.length && D.length === M.length)) return { ord: M, zu: halten, alle: halten.length > 0 };
  const P = Array(M.length).fill(null); davor?.ord.forEach((m, j) => { if (davor.zu.includes(m) && j < P.length && M.includes(m)) P[j] = m; }); const rest = M.filter((m) => !P.includes(m)).sort((a, b) => halten.includes(b) - halten.includes(a) || a - b); for (let j = 0; j < P.length; j++) if (P[j] === null) P[j] = rest.shift(); if (P.includes(undefined)) return { ord: M, zu: [], alle: false };
  return { ord: P, zu: P.filter((m, j) => halten.includes(m) && j < D.length), alle: halten.length === M.length && D.length === M.length };
}
/* Macht aus einem Lied ABC-Text. pos: Zeichenbereich → [Stimme, Index] zum Antippen. breit: Breite in Pixeln, dann richtet sich die Zahl der Takte pro Zeile nach ihrem Inhalt */
export function zuAbc(l, { proZeile = 4, breit = 0 } = {}) {
  const G = geruest(l, laenge(l)), voll = G.length, pos = [], ped = [], mehrere = l.stimmen.length > 1, Z = new Map(); l.stimmen.forEach((s, i) => { const z = s.zeile ?? `s${i}`; Z.set(z, [...(Z.get(z) || []), i + 1]); });
  /* Wer zuerst in der Klammer steht, bekommt die Hälse nach oben. Das muss die höhere Stimme sein */
  const hoch = (i) => { let s = 0, n = 0; for (const x of l.stimmen[i - 1].noten) for (const t of x.n || []) { s += midi(t); n++; } return n ? s / n : 0; }, ord = (v) => [...v].sort((a, b) => hoch(b) - hoch(a) || a - b), hals = (i) => { const v = [...Z.values()].find((x) => x.includes(i)); return v.length > 1 ? ` stem=${ord(v)[0] === i ? 'up' : 'down'}` : ''; };
  const paar = [...Z].map(([z, v]) => { const t = v.length > 1 ? `(${ord(v).join(' ')})` : v[0], o = Z.get(z + 1); return typeof z !== 'number' ? t : z % 2 ? (Z.has(z - 1) ? '' : t) : o ? `{ ${t} | ${o.length > 1 ? `(${ord(o).join(' ')})` : o[0]} }` : t; }).filter(Boolean).join(' '), namen = Z.size > 2;
  let k = `X:1\nT:${kopfz(l.t)}\n${l.wer ? `C:${kopfz(l.wer)}\n` : ''}M:${l.takt}\nL:1/16\nQ:1/4=${l.tempo}\n`; if (mehrere) k += `%%score ${l.klammer !== false && l.stimmen.length === 2 && Z.size === 2 ? `{ 1 | 2 }` : paar}\n`;
  l.stimmen.forEach((s, i) => { k += `V:${i + 1} clef=${schl(s.schl)}${namen && s.name && Z.get(s.zeile ?? `s${i}`)[0] === i + 1 && !/Hand$|^Zeile \d+$/.test(s.name) ? ` name="${text(s.name)}"` : ''}${hals(i + 1)}\n`; }); k += `K:${l.ton}\n`; l.stimmen.forEach((s, i) => { k += `[V:${i + 1}]\n%%MIDI program ${s.instr || 0}\n`; });
  const zeilen = l.stimmen.map((s, vi) => {
    const takte = [], GR = gruppen(s.noten); let p = 0, akz = {}, tri = 0, halt = null, takt = -1, T = 0, SL = 4, V = {}, ab = 0, ton = l.ton, ta = l.takt;
    const neu = () => { takt++; const g = G[takt] || { l: taktLaenge(ta), voll: taktLaenge(ta), b: {} }, X = []; if (takt && g.b.ta) { ta = g.b.ta; X.push({ x: `[M:${ta}]` }); } if (takt && g.b.ton) { ton = g.b.ton; X.push({ x: `[K:${ton}]` }); } V = vz(ton); T = g.l; SL = schlag(ta); ab = !takt && T < g.voll ? g.voll - T : 0; takte.push(X); akz = {}; p = 0; }; neu();
    s.noten.forEach((e, i) => {
      let r = klingt(e), erst = true, vorne = ''; if (e.schl) vorne += `[K:clef=${schl(e.schl)}]`; if (e.tri) { if (!tri) { vorne += '(3'; tri = 3; } tri--; } if (GR.has(i)) { const n = GR.get(i), [a, b] = e.tup; vorne += a === 3 && b === 2 && n === 3 ? '(3' : `(${a}:${b}:${n}`; }
      const ntole = e.tri || e.tup, ton1 = (t) => { const kk = t.s + '.' + t.o, gilt = akz[kk] ?? V[t.s] ?? 0, z = (t.a || 0) === gilt ? '' : VOR[t.a || 0]; if (z) akz[kk] = t.a || 0; return z + hoehe(t); }, teil = halt && !halt.alle, H = e.n?.length ? ordne(e.n, halt, e.bogen ? s.noten[i + 1]?.n : null) : null, stell = (n) => { const R = [...n]; return H && n === e.n ? H.ord.map((m) => R.splice(R.findIndex((t) => midi(t) === m), 1)[0]) : R.sort((a, b) => midi(a) - midi(b)); }, bund = (n, zu) => { const tn = stell(n).map((t) => ton1(t) + (zu?.includes(midi(t)) ? '-' : '')); return tn.length > 1 || (n === e.n && (teil || zu?.length)) ? `[${tn.join('')}]` : tn[0]; }; halt = H?.zu.length ? H : null;
      if (e.vor?.length) vorne += `{${e.vor.map((g) => bund(g.n) + LEN(g.d)).join('')}}`;
      while (r > 1e-6) {
        const passt = Math.min(r, T - p), teile = ntole || (l.bau && [14, 7, 3.5].includes(passt)) ? [ntole ? e.d : passt] : zerlege(passt, l.bau), nimmt = ntole ? r : passt; if (!teile.length) { p += passt; r -= passt; if (p >= T - 1e-3) neu(); continue; }
        teile.forEach((d, q) => {
          const mehr = r - nimmt > 1e-6 || q < teile.length - 1; let v = erst ? vorne : '', x = '';
          if (vi === 0 && p < 1e-6 && q === 0 && l.akk?.[takt]) v += `"${text(l.akk[takt])}"`;
          if (erst) { if (e.tp) v = `[Q:1/4=${e.tp}]` + v; if (e.txo) v += `"^${text(e.txo)}"`; if (e.txt) v += `"_${text(e.txt)}"`; if (e.ped?.length) v += `"_${e.ped.map((z) => (z === 'an' ? 'Ped.' : '✱')).join(' ')}"`; if (e.dyn) v += DYN.includes(e.dyn) ? `!${e.dyn}!` : `"_${e.dyn}"`; for (const a of e.art || []) v += ARTIK[a] || ''; for (const g of e.gab || []) if (g.endsWith('(')) v += `!${g}!`; } if (!mehr) for (const g of e.gab || []) if (g.endsWith(')')) v += `!${g}!`;
          if (erst && e.ba) v += '('.repeat(e.ba);
          if (e.x) x = (e.tup || e.tri ? 'z' : 'x') + LEN(d); else if (!e.n?.length) x = 'z' + LEN(d);      // unsichtbare Pausen in einer Triole bringen abcjs zum Absturz
          else { const alle = mehr || H.alle, zu = alle ? null : H.zu; if (erst) x = bund(e.n, zu); else { const tn = stell(e.n).map((t) => hoehe(t) + (zu?.includes(midi(t)) ? '-' : '')); x = tn.length > 1 || zu?.length ? `[${tn.join('')}]` : tn[0]; e.n.forEach((t) => { if ((t.a || 0) !== (V[t.s] || 0) && p < 1e-6) akz[t.s + '.' + t.o] = V[t.s] || 0; }); } x += LEN(d) + (alle ? '-' : ''); }
          if (!mehr && e.bz) x += ')'.repeat(e.bz);
          const start = ab + p + teile.slice(0, q).reduce((a, b) => a + b, 0), ends = start + (ntole ? nimmt : d); const arp = d < 4 && e.art?.includes('arp'), vor = takte.at(-1).at(-1); if (arp && vor) vor.luecke = true;      // unter einem Balken setzt abcjs das Arpeggio falsch
          takte.at(-1).push({ v, x, i, luecke: arp || Math.floor((ends + 1e-6) / SL) > Math.floor((start + 1e-6) / SL) || d >= 4 }); erst = false;
        });
        p += nimmt; r -= nimmt; if (p >= T - 1e-3) neu();
      }
    });
    const rest = takte.at(-1); if (!rest.some((x) => x.i !== undefined) && takte.length > 1) takte.pop(); else if (p > 1e-6) zerlege(T - p, l.bau).reverse().forEach((d) => rest.push({ x: 'x' + LEN(d) }));
    if (takte.length === 1 && !takte[0].length) takte[0].push({ x: 'x' + LEN(T) }); while (takte.length < voll) { neu(); takte.at(-1).push({ x: 'x' + LEN(T) }); } return takte;
  });
  /* Zeilen füllen: enge Takte brauchen mehr Platz */
  const R = []; if (breit) { const w = G.map((_, t) => 34 + Math.max(...zeilen.map((z) => (z[t] || []).reduce((a, e) => a + (e.i === undefined ? 0 : 17 + 9 * (e.x.match(/[_^=]/g) ? 1 : 0) + (e.v?.includes('{') ? 14 : 0) + Math.max(0, 5 * Math.max(0, ...[...(e.v || '').matchAll(/"[_^]([^"]*)"/g)].map((q) => q[1].length)) - 34) * 0.6), 0)), 40)); let a = 0, s = 70; w.forEach((x, t) => { if (t > a && s + x > breit) { R.push([a, t]); a = t; s = 60; } s += x; }); R.push([a, voll]); } else for (let z = 0; z < voll; z += proZeile) R.push([z, Math.min(voll, z + proZeile)]);
  const strich = (t) => { const a = G[t].b, b = G[t + 1]?.b || {}, w = a.re === ':|', li = b.li === '|:'; return (w && li ? ' ::' : w ? ' :|' : li ? ' |:' : t === voll - 1 ? ' |]' : a.re ? ` ${a.re}` : a.ve && !b.v ? ' ||' : ' |') + (b.v ? `[${b.v} ` : ' '); };
  for (const [a, b] of R) l.stimmen.forEach((_, vi) => { k += `[V:${vi + 1}] ${a ? '' : (G[0].b.li ? '|: ' : '') + (G[0].b.v ? `[${G[0].b.v} ` : '')}`; for (let t = a; t < b; t++) { for (const e of zeilen[vi][t]) { k += e.v || ''; const q = k.length; k += e.x; if (e.i !== undefined) { pos.push([q, k.length, vi, e.i]); const w = l.stimmen[vi].noten[e.i].ped; if (w && e.v?.includes('"_')) ped.push([q, w.at(-1), vi, w.length > 1]); } if (e.luecke) k += ' '; } k += strich(t); } k = k.trimEnd() + '\n'; });
  return { abc: k, pos, ped, takte: voll };
}
/* Was man einzeln hören kann: jede Notenzeile mit all ihren Stimmen → [[Name, [Stimmen]], …] */
export function haende(l) { const Z = new Map(); l.stimmen.forEach((s, i) => { const z = s.zeile ?? `s${i}`; Z.has(z) ? Z.get(z)[1].push(i) : Z.set(z, [s.name || `Stimme ${i + 1}`, [i]]); }); const H = [...Z.values()]; if (H.length === 2) { H[0][0] = 'Rechts'; H[1][0] = 'Links'; } return H.map(([n, v]) => [{ 'Rechte Hand': 'Rechts', 'Linke Hand': 'Links' }[n] || n, v]); }
/* Eingelesene Stücke haben feste Takte (bau). Damit eine Korrektur nichts dahinter verschiebt, gleichen Pausen den Unterschied aus */
const pausen = (d) => (d < 0.2 ? [] : Math.abs(d * 4 - Math.round(d * 4)) < 1e-3 ? zerlege(d, true).map((x) => ({ d: x })) : [{ d: Math.round(d * 6) / 4, tup: [3, 2] }]);
/* Nimmt ab Stelle i so viel Pause aus dem Takt, wie eine neue oder längere Note braucht. null, wenn der Takt voll ist */
function nimm(N, i, menge, G) { const M = [...N]; let p = dauer(N.slice(0, i)), j = i; const g = G.find((x) => p < x.von + x.l - 1e-3), ende = g ? g.von + g.l : Infinity; while (menge > 1e-6 && j < M.length && p < ende - 1e-3) { const k = klingt(M[j]); if (M[j].n) { p += k; j++; continue; } const w = Math.min(k, menge), r = pausen(k - w); M.splice(j, 1, ...r); menge -= w; p += k - w; j += r.length; } return menge > 1e-3 ? null : M; }
/* G: Taktgerüst bei eingelesenen Stücken, sonst leer. Beide geben null zurück, wenn im Takt kein Platz ist */
export function einfuegen(N, i, e, G) { const M = G && i < N.length ? nimm(N, i, klingt(e), G) : [...N]; M?.splice(i, 0, e); return M; }
export function mitLaenge(N, i, e, G) { const r = klingt(e) - klingt(N[i]), M = G && r > 1e-6 && i + 1 < N.length ? nimm(N, i + 1, r, G) : [...N]; if (!M) return null; M[i] = e; if (G && r < -1e-6) M.splice(i + 1, 0, ...pausen(-r)); return M; }
/* Zweite Stimme in der Notenzeile von Stimme vi, für Töne, die verschieden lang klingen. Sie setzt bei Note i ein, davor stehen unsichtbare Pausen. Zeilen bekommen dafür Nummern: Gerade und die folgende ungerade gehören unter eine Klammer. Zurück: [Lied, Stelle für die Auswahl] */
export function stimmeDazu(l, vi, i) {
  const nr = l.stimmen.some((s) => typeof s.zeile === 'number'), paar = !nr && (l.stimmen.length === 2 || l.stimmen[1]?.name === 'Linke Hand'); let z = Math.max(-2, ...l.stimmen.map((s) => (typeof s.zeile === 'number' ? s.zeile : -2)));
  const S = l.stimmen.map((s, k) => (typeof s.zeile === 'number' ? s : { ...s, zeile: (z = paar && k === 1 ? 1 : (z >> 1) * 2 + 2) })), p = dauer(S[vi].noten.slice(0, i)), noten = []; let ab = -1;
  /* Feste Takte (bau) sind immer ganz mit Pausen gefüllt, sonst reicht es bis zum Einsatz */
  for (const g of geruest(l, l.bau ? laenge(l) : p + 0.01)) { const leer = (d) => { if (d > 1e-3) noten.push(...(d > g.l - 1e-3 ? [{ d: g.l }] : pausen(d)).map((e) => ({ ...e, x: 1 }))); }, r = Math.max(0, Math.min(g.l, p - g.von)); leer(r); if (ab < 0 && r < g.l - 1e-3) ab = noten.length; if (l.bau) leer(g.l - r); }
  return [{ ...l, stimmen: [...S, { ...S[vi], name: `${S[vi].name || `Stimme ${vi + 1}`} 2`, noten }] }, l.bau ? ab : noten.length - 1];
}
/* Gedruckte Taktzahl: Ein Auftakt zählt nicht mit */
export const taktNr = (l, t) => t + (l.bau?.[0]?.l < taktLaenge(l.takt) ? 0 : 1);
export const taktVon = (l, vi, i) => { const p = dauer(l.stimmen[vi].noten.slice(0, i)); return geruest(l, p + 0.02).length - 1; };
/* Liest einfaches ABC (eigene Ausgaben und viele freie Noten) zurück ins Modell */
export async function ausAbc(text) {
  const A = await abcjs(), v = A.parseOnly(text)[0]; if (!v?.lines?.length) throw new Error('leer');
  const st = new Map(), TI = { ...v.metaText }; let ton = 'C', takt = '4/4', tempo = v.metaText?.tempo?.bpm || 90; const m = text.match(/^M:\s*(\S+)/m), k = text.match(/^K:\s*([A-G][b#]?m?)/m), q = text.match(/^Q:.*?(\d+)\s*$/m); if (m) takt = m[1] === 'C' ? '4/4' : m[1] === 'C|' ? '2/2' : m[1]; if (k) ton = k[1]; if (q) tempo = +q[1]; if (!TONARTEN.some((t) => t[0] === ton)) ton = 'C'; const V = vz(ton);
  v.lines.forEach((z) => { let nr = 0; z.staff?.forEach((s) => s.voices.forEach((vo) => { const id = nr++; if (!st.has(id)) st.set(id, { name: '', instr: 0, schl: s.clef?.type?.startsWith('bass') ? 'bass' : 'treble', noten: [] }); let akz = {}, tri = 0, geb = null; const N = st.get(id).noten; vo.forEach((e) => { if (e.el_type === 'bar') { akz = {}; return; } if (e.el_type !== 'note') return; if (e.startTriplet) tri = 1; const d = Math.round(e.duration * 16 * 2) / 2; if (e.rest) { if (e.rest.type !== 'invisible') N.push({ d }); } else { const neu = { d, ...(tri ? { tri: true } : {}), ...(e.pitches.some((p) => p.startTie) ? { bogen: true } : {}), n: e.pitches.map((p) => { const s = ((p.pitch % 7) + 7) % 7, o = 4 + Math.floor(p.pitch / 7), kk = s + '.' + o; if (p.accidental) akz[kk] = { sharp: 1, flat: -1, natural: 0 }[p.accidental] ?? 0; return { s, o, a: akz[kk] ?? (geb?.has(kk) ? geb.get(kk) : V[s] ?? 0) }; }) }, vor = N.at(-1); if (vor?.bogen && !vor.tri && !neu.tri && vor.n.map(midi).join() === neu.n.map(midi).join()) { vor.d += neu.d; neu.bogen ? 0 : delete vor.bogen; } else N.push(neu); } geb = N.at(-1)?.bogen ? new Map(N.at(-1).n.map((t) => [t.s + '.' + t.o, t.a])) : null; if (e.endTriplet) tri = 0; }); })); });
  return { t: TI.title || 'Ohne Titel', wer: TI.composer || '', ton, takt, tempo, akk: {}, stimmen: [...st.values()].filter((s) => s.noten.length).slice(0, 4) };
}

/* ---------- Takte: ein Stück in Takte zerlegen, einzelne ersetzen und wieder zusammenfügen ---------- */
const gleich = (a, b) => a.n && b.n && a.n.map(midi).sort().join() === b.n.map(midi).sort().join();
/* Noten über den Taktstrich werden geteilt und mit _t markiert, damit fuege() sie wieder verbindet */
/* T: Taktlänge oder das Gerüst aus geruest() */
export function takteVon(noten, T0) {
  const B = [[]]; let p = 0, T = 0; const lang = () => { T = Array.isArray(T0) ? (T0[B.length - 1] || T0.at(-1)).l : T0; }; lang();
  for (const e of noten) { let r = klingt(e), erst = true; if (e.tri || e.tup) { B.at(-1).push(e); p += r; if (p >= T - 1e-3) { B.push([]); p = 0; lang(); } continue; } while (r > 1e-3) { const d = Math.min(r, T - p), mehr = r - d > 1e-3; B.at(-1).push({ ...e, d, ...(mehr ? { _t: 1 } : {}), ...(erst ? {} : { _f: 1 }) }); erst = false; r -= d; p += d; if (p >= T - 1e-3) { B.push([]); p = 0; lang(); } } }
  if (!B.at(-1).length) B.pop(); return B;
}
export function fuege(B) { const o = []; for (const e0 of B.flat()) { const { _f, _t, ...e } = e0, l = o.at(-1); if (_f && l?._t && (gleich(l, e) || (!l.n && !e.n))) { l.d += e.d; if (_t) l._t = 1; else delete l._t; } else o.push(_t ? { ...e, _t } : e); } return o.map(({ _t, ...e }) => e); }
export const anzahlTakte = (l) => geruest(l, laenge(l)).length;
/* Nur die Takte a bis b (b ausgeschlossen), als eigenes kleines Lied */
export const ausschnitt = (l, a, b) => { const T = geruest(l, laenge(l)); return { ...l, ...(l.bau ? { bau: l.bau.slice(a, b) } : {}), akk: Object.fromEntries(Object.entries(l.akk || {}).filter(([k]) => +k >= a && +k < b).map(([k, v]) => [k - a, v])), stimmen: l.stimmen.map((s) => ({ ...s, noten: fuege(takteVon(s.noten, T).slice(a, b)) })) }; };
