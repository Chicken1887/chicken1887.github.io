/* Vortrag: macht aus dem Notenbild, was gespielt wird. Dynamik, Tempo, Artikulation, Bögen, Verzierungen, Pedal und Wiederholungen. Reine Rechnung ohne Klang, den macht js/kern/fluegel.js.
   Lied: spiel { klavier, balance −1 linke bis 1 rechte Hand, pedal 'noten' | 'auto' | 'aus', frei 0 bis 1, dynamik 0 bis 1.5, stellen: [{ von, bis (Takte ab 0, bis ausgeschlossen), tempo Faktor, laut Stufen ±, pedal, art 'legato' | 'staccato', hand 0 | 1 }] } */
import { geruest, klingt, midi, schieb } from './noten.js';
import { tempoAus } from '../kern/notenpdf.js';
export const STUFE = { pppp: 0.1, ppp: 0.17, pp: 0.26, p: 0.37, mp: 0.47, mf: 0.57, f: 0.7, ff: 0.83, fff: 0.93, ffff: 0.98 }, AKZENT = { sfz: 0.2, sffz: 0.27, sf: 0.18, fz: 0.18, ffz: 0.24, rf: 0.14, rfz: 0.16, sfp: 0.2, fp: 0.16 };
const enge = (x, a, b) => Math.max(a, Math.min(b, x));

/* ---------- Wörter deuten ---------- */
/* Was eine Vortragsangabe bewirkt. Mehreres auf einmal ist möglich, „dim. e rit.“ zum Beispiel */
const REGELN = [
  [/a tempo|in tempo|tempo giusto|erstes zeitmaß|im zeitmaß|zeitmaß|au mouv|mouvement/, { zurueck: 1 }], [/tempo i(?![a-z])|tempo primo|tempo 1/, { zurueck: 1, anfang: 1 }],
  [/molto (rit|rall)|sehr (langsamer|zurückh)/, { rampe: 0.58 }], [/poco (a poco )?(rit|rall)|un poco rit|un pochettino rit|etwas (langsamer|zurück)/, { rampe: 0.86 }], [/riten(uto|uta|ente|u)/, { sofort: 0.8 }],
  [/(^|[^a-z])(rit\.?|ritard\w*\.?|riten\.?|rall\w*\.?|slent\w*|rilasc\w*|ralent\w*|cédez|retenu\w*|retenez|langsamer werden|zurückhaltend|ruhiger werden)([^a-z]|$)/, { rampe: 0.74 }], [/allarg|largando/, { rampe: 0.76, dyn: 1 }], [/calando|smorz|morendo|perdendo|estinto|mancando|verhallend/, { rampe: 0.82, dyn: -1.4 }],
  [/accel|string(\.|endo)|affrett|stringendo|pressez|pressant|beschleun|drängend|animando|animez/, { rampe: 1.24 }],
  [/molto più mosso/, { setz: 1.3 }], [/(un )?poco (più |piu )?(mosso|animato)|etwas (schneller|bewegter|lebhafter)/, { setz: 1.09 }], [/(più|piu) (mosso|moto|animato|vivo|allegro|presto|stretto)|(^|[^a-z])(schneller|bewegter|lebhafter|rascher|faster|stretto|stretta|plus vite)/, { setz: 1.17 }], [/poco meno([^a-z]|$)(?!f|p)/, { setz: 0.92 }], [/meno (mosso|allegro|moto|vivo)|(più|piu) (lento|largo|tranquillo|sostenuto)|(^|[^a-z])(langsamer|ruhiger|breiter|slower|moins vite)/, { setz: 0.84 }], [/doppio movimento/, { setz: 2 }],
  [/(^|[^a-z])cresc/, { dyn: 1 }], [/decresc|dimin|(^|[^a-z])dim([^a-z]|$)/, { dyn: -1 }], [/sotto voce|mezza voce/, { stufe: 0.31 }], [/con (tutta |molta )?forza|strepitoso|feroce|martell|kräftig|con fuoco/, { heber: 0.09 }], [/una corda|u\. ?c\./, { corda: 1 }], [/tre corde|tutte le corde|t\. ?c\./, { corda: 0 }],
  [/non legato|portat|portament|mezzo staccato/, { art: 'port' }], [/legat|gebunden|lié|sostenuto|sosten\./, { art: 'leg' }], [/stacc/, { art: 'stac' }], [/leggier|legger|(^|[^a-z])legg\.|leicht|léger/, { art: 'leicht', heber: -0.03 }], [/marcat|(^|[^a-z])marc\.|pesante|ben ritmato|markiert/, { gewicht: 0.05 }],
  [/dolce|tener|delicat|zart|innig|doux/, { heber: -0.03, gesang: 0.03 }], [/espr|cantab|cantando|ausdruck|expressif|appass|con anima/, { gesang: 0.05, frei: 0.25 }], [/rubato|ad lib|a piacere|libitum|recit/, { frei: 0.5 }],
  [/(con|col|mit|sempre|with) ped|ped\w*\.? ?sim/, { pedal: 1 }], [/senza ped|ohne ped|sans péd|without ped/, { pedal: 0 }], [/(^|[^a-z])animato|agitat|con moto|(^|[^a-z])mosso/, { farbe: 1.08 }], [/tranquill|calmato|sostenuto|(^|[^a-z])(ruhig|breit)([^a-z]|$)/, { farbe: 0.92 }], [/lauter/, { dyn: 1 }], [/leiser|zurücknehmen/, { dyn: -1 }], [/fortissimo|sehr laut/, { stufe: 0.83 }], [/mezzo ?forte/, { stufe: 0.57 }], [/mezzo ?piano/, { stufe: 0.47 }], [/pianissimo|sehr leise/, { stufe: 0.26 }], [/(^|[^a-z])forte([^a-z]|$)|(^|[^a-zäöü])laut([^a-zäöü]|$)/, { stufe: 0.7 }], [/(sempre|subito|molto|(^|[^a-z])poco) piano|(^|[^a-zäöü])leise([^a-zäöü]|$)/, { stufe: 0.37 }],
  [/swing|shuffle/, { swing: 1 }], [/straight/, { swing: 0 }],
];
/* „senza rit.“ hebt auf, was dahinter steht. Ein Dynamikzeichen im Text („sempre pp“) zählt wie ein gedrucktes, hinter cresc. oder dim. ist es das Ziel. setz ändert das Tempo ab hier, farbe (agitato, sostenuto) nur leicht gegenüber dem Grundtempo */
export function deute(t) { const k = ` ${String(t).toLowerCase().replace(/\s+/g, ' ')} `.replace(/(senza|ohne|non troppo|non) (rit|rall|cresc|dim|decresc|accel|espress|rubat|string|rigor|allarg|slent)[a-zäöü]*\.?/g, ' '), o = {}, z = k.match(/[^a-z](p{1,4}|f{1,4}|mp|mf)(?=[^a-z])/); if (z) o.stufe = STUFE[z[1]]; for (const [r, w] of REGELN) if (r.test(k)) for (const [n, v] of Object.entries(w)) if (!(n in o)) o[n] = v; if (o.art === 'leg' && /non legato/.test(k)) o.art = 'port'; if (o.setz && o.rampe) delete o.setz; if (o.zurueck) { delete o.setz; delete o.sofort; } if (o.setz || o.rampe || o.sofort || o.zurueck) delete o.farbe; if (o.dyn && 'stufe' in o) { const w = k.search(/cresc|dim|allarg|largando|calando|smorz|morendo|perdendo|estinto|mancando|lauter|leiser/), s = z ? z.index : k.search(/forte|piano|fortissimo|pianissimo|laut([^e]|$)|leise([^r]|$)/); if (w >= 0 && s > w) { o.ziel = o.stufe; delete o.stufe; } } if (o.sofort) delete o.rampe; if (o.dyn < 0 && /decresc/.test(k)) o.dyn = -1; return o; }
const mehrOder = (t) => (/meno/i.test(t) ? -1 : 1), PLUS = /(più|piu|meno)\s*(p{1,4}|f{1,4}|mp|mf|piano|forte)([^a-zäöü]|$)/i, PLUSZ = /(più|piu|meno)(?!\s*[a-zäöü])/i;      // „più f“ und „meno f“ gelten gegenüber dem, was gerade klingt
const tempoWort = (t) => tempoAus(String(t).replace(/(^|[^a-zäöü])(ruhig|breit|animato|agitato|tranquillo|sostenuto)(?=[^a-zäöü]|$)/gi, '$1'));      // mitten im Stück sind das Ausdruckswörter
const allmaehlich = (t) => /poco a poco|nach und nach|sempre (più|piu|cresc|dim|accel)|allmählich|peu à peu/i.test(t);

/* ---------- Reihenfolge der Takte mit Wiederholungen, Klammern, D.C. und D.S. ---------- */
export function reihenfolge(G, texte) {
  const n = G.length, in_ = Array(n).fill(null); for (let i = 0, v = null, offen = -1; i < n; i++) { const b = G[i].b; if (b.v) { v = String(b.v).match(/\d/g)?.map(Number) || null; let j = i; while (j < n && !G[j].b.ve && G[j].b.re !== ':|' && !(j > i && (G[j].b.v || G[j].b.li))) j++; if (j >= n || (j > i && (G[j].b.v || G[j].b.li))) offen = i; } in_[i] = v; if (b.ve || b.re === ':|' || offen === i) v = null; }      // fehlt das Ende einer Klammer, gilt sie einen Takt lang
  const O = [], hat = (i, r) => texte[i]?.some((t) => r.test(t)), sprung = /D\.? ?C\.?(?![a-z])|da capo/i, zeichen = /D\.? ?S\.?(?![a-z])|dal segno/i, nachC = /to coda|al coda|⊕/i, seg = texte.findIndex((L) => L?.some((t) => /^segno|𝄋/i.test(t))), codaI = texte.findIndex((L) => L?.some((t) => /^coda|^𝄌/i.test(t)));
  const schluss = (i) => { let j = i + 1; while (j < n && in_[j] && !G[j].b.v) j++; return j >= n || !in_[j]; };      // beim zweiten Mal gilt nur die letzte Klammer
  let start = 0, runde = 1, zweit = false, i = 0;
  while (i < n && O.length < 3000) {
    const b = G[i].b; if (b.li && start !== i) { start = i; runde = 1; }
    if (in_[i] && (zweit ? !schluss(i) : !in_[i].includes(runde))) { i++; continue; }
    O.push(i); if (zweit && hat(i, /(^|[^a-zäöü])fine/i) && !hat(i, sprung)) break;
    if (zweit && codaI > i && hat(i, nachC)) { i = codaI; continue; }
    if (b.re === ':|' && !zweit) { let mehr = Math.max(2, ...(in_[i] || [2])); for (let j = i + 1; j < n && in_[j]; j++) mehr = Math.max(mehr, ...in_[j]); if (runde < mehr) { runde++; i = start; continue; } if (!in_[i + 1]) { start = i + 1; runde = 1; } }
    else if (in_[i] && !in_[i + 1] && b.ve) { start = i + 1; runde = 1; }
    if (!zweit && (hat(i, sprung) || hat(i, zeichen))) { zweit = true; i = hat(i, zeichen) && seg >= 0 ? seg : 0; start = 0; runde = 1; continue; }
    i++;
  }
  return O;
}

/* ---------- Vortrag ---------- */
const R = 0.5;      // Raster für Tempo und Lautstärke in Sechzehnteln
export function vortrag(l, { tempo = 1, aus = [] } = {}) {
  const sp = { balance: 0, pedal: 'noten', frei: 0.35, dynamik: 1, stellen: [], ...l.spiel }, lang = Math.max(1, ...l.stimmen.map((s) => s.noten.reduce((x, e) => x + klingt(e), 0))), G = geruest(l, lang), N = G.length, ges = G[N - 1].von + G[N - 1].l;
  const taktBei = (p) => { let a = 0, b = N - 1; while (a < b) { const m = (a + b + 1) >> 1; if (G[m].von <= p + 1e-3) a = m; else b = m - 1; } return a; }, zeile = (vi) => { const z = l.stimmen[vi].zeile; return typeof z === 'number' ? z : l.stimmen.length === 2 ? vi : vi * 2; }, paar = l.stimmen.length === 2 || l.stimmen.some((s) => typeof s.zeile === 'number' && s.zeile % 2), gruppe = (vi) => (paar ? zeile(vi) >> 1 : zeile(vi));
  /* Tonart je Takt, für Triller und Vorschlagsnoten */
  const TON = []; { let t = l.ton; G.forEach((g, i) => { if (g.b.ton) t = g.b.ton; TON[i] = t; }); }
  /* Alle Einträge mit Beginn, dazu die Zeichen in zeitlicher Reihenfolge */
  const E = l.stimmen.map((s, vi) => { let p = 0; return s.noten.map((e, i) => { const x = { e, i, vi, p, d: klingt(e) }; p += x.d; return x; }); }), Z = [], texte = Array(N).fill(null);
  E.forEach((L, vi) => { const g = gruppe(vi), z = zeile(vi), offen = {}; for (const x of L) { const { e, p } = x; for (const f of ['txo', 'txt']) if (e[f]) { Z.push({ p, g, z, text: e[f], w: deute(e[f]), plus: PLUS.test(e[f]) ? mehrOder(e[f].match(PLUS)[1]) : 0 }); (texte[taktBei(p)] ||= []).push(e[f]); } if (e.tp) Z.push({ p, g, z, tp: e.tp }); if (e.dyn) Z.push({ p, g, z, dyn: e.dyn, plus: PLUSZ.test(e.txt || '') ? mehrOder(e.txt.match(PLUSZ)[1]) : 0 }); for (const q of e.gab || []) if (q[1] === '(') offen[q[0]] = x; else if (offen[q[0]]) { Z.push({ p: offen[q[0]].p, bis: Math.max(p + (p > offen[q[0]].p ? 0 : x.d), offen[q[0]].p + 1), g, z, gabel: q[0] }); delete offen[q[0]]; } } });
  Z.sort((a, b) => a.p - b.p); const k0 = Math.ceil(ges / R) + 1, idx = (p) => enge(Math.round(p / R), 0, k0);

  /* Tempo: Grundtempo mal Faktor, dazu Dehnungen für Fermaten und Atemzeichen */
  const B = new Float64Array(k0 + 1).fill(l.tempo || 90), F = new Float64Array(k0 + 1).fill(1), H = new Float64Array(k0 + 1).fill(1);
  { const T = Z.filter((z) => z.tp || z.w && ('zurueck' in z.w || z.w.rampe || z.w.setz || z.w.farbe || z.w.sofort || (z.p > 0.01 && tempoWort(z.text)))).filter((z, i, L) => !L.slice(0, i).some((q) => Math.abs(q.p - z.p) < 4 && (q.tp ? q.tp === z.tp : z.w && q.w && (q.w.rampe && z.w.rampe || q.w.zurueck && z.w.zurueck || q.text === z.text)))); let b = l.tempo || 90, f = 1, fest = 1, grund = 1, verzog = false; const b0 = b;      // grund: Tempo vor der letzten Änderung, verzog: seitdem gab es ein rit. oder accel.
    const setz = (a, z) => { for (let k = idx(a); k <= k0; k++) { B[k] = b; F[k] = z; } };
    T.forEach((z, i) => {
      const w = z.w || {}, dann = T[i + 1]?.p ?? ges, wt = z.tp || (z.p > 0.01 && !w.setz && !w.zurueck ? tempoWort(z.text) : 0);
      if (wt) { b = wt; f = fest = grund = 1; verzog = false; setz(z.p, 1); } if (w.zurueck) { if (w.anfang) { b = b0; fest = grund = 1; } f = grund = verzog ? fest : grund; fest = f; verzog = false; setz(z.p, f); }
      if ((w.setz || w.farbe && !wt) && z.p > 0.01) { f = fest = w.setz ? enge(fest * w.setz, 0.5, 2) : grund * w.farbe; verzog = false; setz(z.p, f); } if (w.sofort || w.rampe) verzog = true; if (w.sofort) { const t = taktBei(z.p), ende = Math.min(dann, G[Math.min(N - 1, t + 1)].von + G[Math.min(N - 1, t + 1)].l); setz(z.p, f * w.sofort); if (ende < dann - 0.1) setz(ende, f); }
      if (w.rampe) { /* rit. und accel. reichen einen bis zwei Takte weit, „poco a poco“ bis zur nächsten Angabe. Steht danach bis zum Schluss nichts mehr, läuft ein rit. dort aus */
        const t = taktBei(z.p), g = G[Math.min(N - 1, t + (allmaehlich(z.text) ? 15 : 1))], schluss = dann >= ges && w.rampe < 1 && ges - z.p <= G[t].l * 6.01, ende = schluss ? ges : Math.min(dann, Math.max(g.von + g.l, z.p + G[t].l)), ziel = f * w.rampe, a = idx(z.p), e = Math.max(a + 1, idx(ende)); for (let k = a; k <= k0; k++) { B[k] = b; F[k] = k < e ? f + (ziel - f) * ((k - a) / (e - a)) ** 0.8 : ziel; } if (w.rampe > 1) f = ziel; else if (allmaehlich(z.text)) f = ziel; else if (ende < dann - 0.1) setz(ende, f); else f = ziel; }
    });
    const halt = new Map(); for (const L of E) for (const x of L) for (const a of x.e.art || []) if (a === 'ferm') halt.set(x.p, Math.max(halt.get(x.p) || 0, x.d)); for (const [p, d] of halt) { if ([...halt].some(([q, w]) => q !== p && q <= p && q + w > p + 1e-3)) continue; const mehr = Math.max(0.85 * Math.min(d, 8), 2.5), a = idx(p), e = Math.max(a + 1, idx(p + d)); for (let k = a; k < e; k++) H[k] = Math.max(H[k], 1 + mehr / d); }
    for (const L of E) for (const x of L) if (x.e.art?.includes('atem')) H[Math.max(0, idx(x.p + x.d) - 1)] = 3;
    for (const s of sp.stellen) if (s.tempo) { const a = idx(G[enge(s.von, 0, N - 1)].von), e = s.bis >= N ? k0 : idx(G[s.bis].von); for (let k = a; k < e; k++) F[k] *= s.tempo; } }
  const S = new Float64Array(k0 + 2); for (let k = 0; k <= k0; k++) S[k + 1] = S[k] + (R * 15 * H[k]) / enge(B[k] * F[k] * tempo, 10, 600);
  const rein = (p) => { const x = enge(p / R, 0, k0), k = Math.floor(x); return S[k] + (S[k + 1] - S[k]) * (x - k); };
  /* Swing: von zwei Achteln wird die erste länger */
  const SW = Z.filter((z) => z.w && 'swing' in z.w), schwingt = (p) => { let s = !!l.swing; for (const z of SW) if (z.p <= p + 1e-3) s = !!z.w.swing; return s; }, dreier = (p) => { let t = l.takt; for (let i = taktBei(p); i >= 0; i--) if (G[i].b.ta) { t = G[i].b.ta; break; } return /^(3|6|9|12)\/(8|16)$/.test(t); };
  const zeit = !l.swing && !SW.length ? rein : (p) => { if (!schwingt(p) || dreier(p)) return rein(p); const g = G[taktBei(p)], q = p - g.von, u = Math.floor(q / 4 + 1e-6) * 4, x = q - u; return rein(g.von + u + (x < 2 ? x * 1.29 : 2.58 + (x - 2) * 0.71)); };

  /* Lautstärke je Notenzeile. Was zwischen den Zeilen steht, gilt für beide Hände, was unter der linken steht, nur für die linke */
  const stufen = new Map(), GW = [...new Set(E.map((_, vi) => zeile(vi)))], obenHat = new Set(Z.filter((z) => (z.dyn || z.gabel) && z.z % 2 === 0).map((z) => z.g));
  for (const z of GW) {
    const g = paar ? z >> 1 : z, D = Z.filter((q) => (q.dyn || q.gabel || q.w && ('dyn' in q.w || 'stufe' in q.w)) && (paar ? q.g === g && (q.z === z || q.z % 2 === 0 || !obenHat.has(g)) : q.z === z)), eigen = D.filter((q) => q.z === z), L = D.filter((q) => q.z === z || !eigen.some((w) => Math.abs(w.p - q.p) < 4 && !!w.dyn === !!q.dyn)), A = new Float64Array(k0 + 1), fest = (q) => (q.dyn ? STUFE[q.dyn] ?? (/^(fp|sfp)$/.test(q.dyn) ? STUFE.p : null) : q.w?.stufe ?? null);
    const erste = L.find((q) => fest(q) !== null); let cur = erste && erste.p < G[0].l + 0.1 ? fest(erste) : 0.52, bis = 0; const voll = (a, b, von, zu) => { const x = idx(a), y = Math.max(x + 1, idx(b)); for (let k = x; k <= k0; k++) A[k] = k < y ? von + (zu - von) * ((k - x) / (y - x)) : zu; }; A.fill(cur);
    L.forEach((q, i) => {
      const f = fest(q); if (f !== null) { const n = q.plus ? enge((f >= 0.5) === (q.plus > 0) ? (q.plus > 0 ? Math.max(f, cur + 0.1) : Math.max(f, cur + 0.07)) : (q.plus > 0 ? Math.min(f, cur - 0.07) : Math.min(f, cur - 0.1)), 0.12, 0.95) : f; if (q.p < bis - 0.1) voll(q.p, q.p + 0.1, n, n); cur = n; voll(q.p, q.p + 0.1, cur, cur); if (!q.w?.dyn) return; }
      if (q.dyn) return; const auf = q.gabel ? (q.gabel === '<' ? 1 : -1) : q.w.dyn; if (!auf) return;
      const naechst = L.slice(i + 1).find((w) => fest(w) !== null && w.p > q.p + 0.1), wende = L.slice(i + 1).find((w) => w.p > q.p + 0.1 && (w.gabel || w.w?.dyn)), t = taktBei(q.p), weit = allmaehlich(q.text || '') ? 8 : 3, ende = q.gabel ? q.bis : Math.min(naechst?.p ?? 1e9, wende?.p ?? 1e9, G[Math.min(N - 1, t + weit)].von + G[Math.min(N - 1, t + weit)].l), nah = naechst && naechst.p <= ende + G[taktBei(ende)].l * 1.01 ? fest(naechst) : q.w?.ziel ?? null, stark = q.gabel ? enge(0.09 + (q.bis - q.p) * 0.004, 0.1, 0.17) : 0.17 * Math.abs(auf), von = A[idx(q.p)], ziel = nah !== null && Math.sign(nah - von) === Math.sign(auf);
      /* Eine kurze Gabel ohne Ziel ist ein Atmen in der Phrase: Danach geht es in der alten Lautstärke weiter. Lange Gabeln und Wörter führen in eine neue */
      const kurz = q.gabel && !ziel && q.bis - q.p <= G[t].l * 1.6, zu = ziel ? nah : kurz && Math.abs(von - cur) > 0.05 && Math.sign(cur - von) === Math.sign(auf) ? cur : enge(von + Math.sign(auf) * stark, 0.15, 0.87);
      voll(q.p, ende, von, zu); bis = ende; if (kurz) { if (Math.abs(zu - cur) > 0.01) voll(ende, ende + Math.min(8, G[t].l * 0.6), zu, cur); } else cur = zu;
    });
    stufen.set(z, A);
  }
  /* Zustände, die ab einer Stelle gelten: Spielweise, Gewicht, Gesang, una corda, Pedal von selbst */
  const ab = (k, start) => { const L = Z.filter((z) => z.w && k in z.w); return (p, g, z) => { let x = start; for (const q of L) if (q.p <= p + 1e-3 && q.g === g && (q.z === z || q.z % 2 === 0 || !paar)) x = q.w[k]; return x; }; }, spielart = ab('art', ''), corda = ab('corda', 0), pedVon = ab('pedal', null);
  const kurzWirkt = (k) => { const L = Z.filter((z) => z.w?.[k]); return (p, g) => { let x = 0; for (const q of L) if (q.g === g && q.p <= p + 1e-3 && p < q.p + G[taktBei(q.p)].l * 8) x = q.w[k]; return x; }; }, heber = kurzWirkt('heber'), gewicht = kurzWirkt('gewicht'), gesang = kurzWirkt('gesang');
  const stelle = (p) => { const t = taktBei(p); return sp.stellen.filter((s) => t >= s.von && t < s.bis); };

  /* Töne in Notenzeit */
  const T = [], spitze = new Map(); E.forEach((L, vi) => { if (zeile(vi) % 2 && paar) return; for (const x of L) if (x.e.n?.length) { const k = `${gruppe(vi)}|${Math.round(x.p * 8)}`, m = Math.max(...x.e.n.map(midi)); if (!(spitze.get(k) >= m)) spitze.set(k, m); } });
  E.forEach((L, vi) => {
    if (aus.includes(vi)) return; const z = zeile(vi), g = gruppe(vi), links = paar && z % 2 === 1, A = stufen.get(z); let tief = 0, halt = new Map(), anfang = 0, bogenZahl = 0;
    L.forEach((x, k) => {
      const { e, p, d } = x; const war = tief; if (e.ba) { if (!tief) { anfang = p; bogenZahl = 0; } tief += e.ba; } const unter = tief > 0; if (e.bz) tief = Math.max(0, tief - e.bz); const letzte = unter && !tief && (war > 0 || e.ba) && !e.ba;
      if (!e.n?.length) { if (!e.x) halt = new Map(); return; } bogenZahl++;
      const t = taktBei(p), T0 = G[t], q = p - T0.von + (t ? 0 : T0.voll - T0.l > 0.1 ? T0.voll - T0.l : 0), art = /(^|[^a-z])ten(uto|\.)/i.test(`${e.txo || ''} ${e.txt || ''}`) ? [...(e.art || []), 'ten'] : e.art || [], st = stelle(p).filter((s) => s.hand === undefined || s.hand === (links ? 1 : 0)), neu = new Map(), M = e.n.map(midi), hoch = Math.max(...M), melodie = !links && spitze.get(`${g}|${Math.round(p * 8)}`) === hoch, sa = st.find((s) => s.art)?.art;
      let v = A[idx(p)]; v = 0.55 + (v - 0.55) * sp.dynamik + heber(p, g) + gewicht(p, g) + (corda(p, g, z) ? -0.07 : 0) + st.reduce((s, y) => s + (y.laut || 0) * 0.1, 0);
      v += q < 0.01 ? 0.03 : T0.voll % 12 === 0 && Math.abs(q % 12) < 0.01 || T0.voll === 16 && Math.abs(q - 8) < 0.01 ? 0.012 : Math.abs(q % 4) > 0.01 ? -0.018 : 0; if (unter) { v += p === anfang ? 0.012 : letzte ? -0.04 : 0.008; }
      if (art.includes('akz')) v += 0.12; if (art.includes('marc')) v += 0.17; if (art.includes('ten')) v += 0.03; if (AKZENT[e.dyn]) v = Math.max(v, e.dyn[0] === 'f' && e.dyn[1] === 'p' ? 0.66 : 0.5) + AKZENT[e.dyn] * 0.8;
      const leise = links ? -0.05 - Math.max(0, sp.balance) * 0.14 : Math.min(0, sp.balance) * 0.14; v += leise;
      let anteil = sa === 'legato' ? 1.02 : sa === 'staccato' ? 0.45 : unter && !letzte ? 1.02 : letzte ? 0.86 : { leg: 1.0, stac: 0.5, port: 0.75, leicht: 0.82 }[spielart(p, g, z)] ?? 0.94; if (art.includes('stac')) anteil = unter ? 0.7 : 0.46; if (art.includes('stcm')) anteil = 0.3; if (art.includes('marc')) anteil = Math.min(anteil, 0.85); if (art.includes('ten')) anteil = Math.max(anteil, 1);
      e.n.forEach((tn, ni) => { const m = M[ni], alt = halt.get(m); if (alt) { alt.p1 = p + d; alt.anteil = anteil; if (e.bogen) neu.set(m, alt); return; } const o = { m, tn, p, p1: p + d, anteil, v: v + (melodie ? (m === hoch ? 0.045 + gesang(p, g) : -0.045) : !links && M.length > 1 ? -0.02 : links && M.length > 2 && m !== Math.min(...M) ? -0.03 : 0), vi, i: x.i, art, g, links, rang: 0, zahl: M.length, takt: t, vor: ni === M.indexOf(hoch) || M.length === 1 ? e.vor : null, corda: corda(p, g, z) }; T.push(o); if (e.bogen) neu.set(m, o); });
      const folge = L[k + 1]; if (e.bogen && folge && folge.e.x && !folge.e.n) for (const o of neu.values()) o.p1 = folge.p + folge.d; halt = neu; [...M].sort((a, b) => a - b).forEach((m, r) => { const o = T.findLast((y) => y.vi === vi && y.i === x.i && y.m === m); if (o) o.rang = r; });
    });
  });

  /* Pedal in Notenzeit: [an, aus] je Gruppe */
  const ped = new Map(), haengt = (g) => ped.get(g) || ped.set(g, []).get(g);
  if (sp.pedal !== 'aus') {
    const roh = []; E.forEach((L, vi) => { for (const x of L) for (const a of x.e.ped || []) roh.push([x.p, a, gruppe(vi)]); }); roh.sort((a, b) => a[0] - b[0]); for (const [p, a, g] of roh) { const L = haengt(g), z = L.at(-1); if (z && z[1] === null) z[1] = p; if (a === 'an') L.push([p, null]); } for (const L of ped.values()) for (const z of L) z[1] = Math.min(z[1] ?? ges, G[Math.min(N - 1, taktBei(z[0]) + 3)].von + G[Math.min(N - 1, taktBei(z[0]) + 3)].l);
    /* Von selbst: bei jedem neuen Basston oder Takt wechseln. Nur, wo keine Zeichen stehen */
    const selbst = (p, g) => { const s = stelle(p).find((y) => y.pedal !== undefined); if (s) return s.pedal; const w = pedVon(p, g, g * 2); return w !== null ? !!w : sp.pedal === 'auto'; }; for (const g of new Set(E.map((_, vi) => gruppe(vi)))) G.forEach((t, i) => { if (!selbst(t.von + 0.01, g) || haengt(g).some(([a, b]) => a < t.von + t.l - 0.1 && b > t.von + 0.1)) return; const X = T.filter((o) => o.g === g && o.takt === i && !o.art.includes('stac')); if (!X.length) return; const W = [t.von]; for (let q = t.voll % 12 === 0 && t.voll > 12 ? 6 : 4; q < t.l - 0.1; q += t.voll % 12 === 0 && t.voll > 12 ? 6 : 4) { const p = t.von + q, neu = X.filter((o) => Math.abs(o.p - p) < 0.01), da = X.filter((o) => o.p >= W.at(-1) - 0.01 && o.p < p - 0.01); if (!neu.length || !da.length) continue; const bass = Math.min(...neu.map((o) => o.m)), tiefst = Math.min(...da.map((o) => o.m)); if (bass <= tiefst + 2 && bass % 12 !== tiefst % 12 || neu.filter((o) => !da.some((y) => y.m % 12 === o.m % 12) && o.links).length > 1) W.push(p); } W.forEach((p, k) => haengt(g).push([p, W[k + 1] ?? t.von + t.l])); });
    for (const L of ped.values()) L.sort((a, b) => a[0] - b[0]);
  }

  /* In Sekunden, in der gespielten Reihenfolge. Freiheit: Phrasen ganz leicht atmen lassen */
  const folge = reihenfolge(G, texte), aus_ = [], marken = [], takte = [], pedale = []; let jetzt = 0; const frei = sp.frei * 0.02;
  const jeTakt = G.map(() => []); for (const o of T) jeTakt[o.takt].push(o); const markJe = G.map(() => []); E.forEach((L, vi) => { if (!aus.includes(vi)) for (const x of L) if (x.e.n?.length) markJe[taktBei(x.p)].push(x); });
  const nachbar = (tn, r, t) => midi(schieb({ ...tn, a: 0 }, r, TON[t])), rnd = (a) => { const x = Math.sin(a * 12.9898) * 43758.5453; return x - Math.floor(x) - 0.5; };
  for (const [nr, i] of folge.entries()) {
    const g = G[i], z0 = zeit(g.von), hin = (p) => jetzt + zeit(p) - z0; takte.push([jetzt, i]);
    for (const x of markJe[i]) marken.push([hin(x.p), x.vi, x.i]);
    for (const [gr, L] of ped) for (const [a, b] of L) if (a >= g.von - 1e-3 && a < g.von + g.l - 1e-3) pedale.push([hin(a), hin(b), gr]); else if (a < g.von && b > g.von + 1e-3 && nr && folge[nr - 1] !== i - 1) pedale.push([jetzt, hin(b), gr]);
    for (const o of jeTakt[i]) {
      let t = hin(o.p); const voll = Math.max(0.04, hin(o.p1) - t), ist = Math.max(0.05, o.anteil < 0.6 ? Math.min(voll * o.anteil, 0.34) : voll * o.anteil), schl = 60 / ((B[idx(o.p)] || 90) * tempo), add = (m, a, d, v = o.v, extra) => aus_.push({ t: Math.max(0, a), d, m, v: enge(v > 0.88 ? 0.88 + (v - 0.88) * 0.4 : v < 0.2 ? 0.2 + (v - 0.2) * 0.5 : v, 0.06, 1) + rnd(aus_.length + m) * 0.014, vi: o.vi, g: o.g, corda: o.corda, ...extra });
      t += (rnd(o.i * 7 + o.vi * 3 + o.m) * 0.006 + (o.rang < o.zahl - 1 ? 0.004 : 0)) * (sp.frei > 0 ? 1 : 0);
      if (o.vor?.length) { const n = o.vor.length, je = Math.min(0.085, (0.3 * schl) / n), start = Math.max(0, t - je * n); o.vor.forEach((q, j) => q.n.forEach((y) => add(midi(y), start + je * j, je * 1.05, o.v - 0.05))); }
      if (o.art.includes('arp')) t += o.rang * Math.min(0.045, (0.5 * schl) / o.zahl);
      const oben = o.rang === o.zahl - 1; if (oben && o.art.includes('tr') && voll > 0.18) { const h = nachbar(o.tn, 1, i); let n = Math.max(3, Math.round(voll / 0.088)); if (n % 2 === 0) n--; const je = voll / n; for (let k = 0; k < n; k++) add(k % 2 ? h : o.m, t + k * je, je * 1.05, o.v - (k ? 0.04 : 0)); continue; }
      const kurz = Math.min(0.075, voll / 6); if (oben && (o.art.includes('mord') || o.art.includes('prall'))) { const h = nachbar(o.tn, o.art.includes('prall') ? 1 : -1, i); add(o.m, t, kurz); add(h, t + kurz, kurz, o.v - 0.03); add(o.m, t + 2 * kurz, Math.max(0.05, ist - 2 * kurz)); continue; }
      if (oben && o.art.includes('dopp') && voll > 0.16) { const h = nachbar(o.tn, 1, i), u = nachbar(o.tn, -1, i), je = Math.min(0.1, voll / 5); [h, o.m, u].forEach((m, k) => add(m, t + k * je, je, o.v - 0.02)); add(o.m, t + 3 * je, Math.max(0.05, ist - 3 * je)); continue; }
      if (o.art.includes('trem') && voll > 0.2) { const n = Math.max(2, Math.round(voll / 0.09)), je = voll / n; for (let k = 0; k < n; k++) add(o.m, t + k * je, je, o.v - (k % 4 ? 0.06 : 0)); continue; }
      add(o.m, t + (frei ? rnd(i) * frei * 0.2 : 0), ist);
    }
    jetzt += zeit(g.von + g.l) - z0;
  }
  /* Pedal verlängert, bis es gelöst oder derselbe Ton neu angeschlagen wird. Gewechselt wird kurz nach dem Anschlag, so reißt nichts ab */
  aus_.sort((a, b) => a.t - b.t || a.m - b.m); pedale.sort((a, b) => a[0] - b[0]); const letzter = new Map(); for (let k = aus_.length - 1; k >= 0; k--) { const n = aus_[k], ende = n.t + n.d, p = pedale.find((q) => q[2] === n.g && q[0] < ende + 0.03 && q[1] > ende && q[1] > n.t + 0.06), kk = n.g + '|' + n.m, naechst = letzter.get(kk) ?? 1e9; if (p) { n.d = Math.max(n.d, Math.min(p[1] + 0.07, naechst - 0.02) - n.t); n.ped = true; } else n.d = Math.min(n.d, Math.max(0.04, naechst - n.t - 0.015)); letzter.set(kk, n.t); }
  marken.sort((a, b) => a[0] - b[0]); return { noten: aus_, marken, takte, pedale, dauer: jetzt, G, bpm: (i) => Math.round(B[idx(G[i].von)] * F[idx(G[i].von)] * tempo) };
}
