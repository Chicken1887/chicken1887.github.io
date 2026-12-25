/* Notensatz mit abcjs und das Notenmodell des Komponisten: Töne ↔ ABC */
import { skript } from '../kern/ui.js';
export const abcjs = async () => { if (!globalThis.ABCJS) await skript('js/lib/abcjs.js'); return globalThis.ABCJS; };
const B = 'CDEFGAB', HT = [0, 2, 4, 5, 7, 9, 11];
export const TONARTEN = [['C', 'C-Dur', 0], ['G', 'G-Dur', 1], ['D', 'D-Dur', 2], ['A', 'A-Dur', 3], ['E', 'E-Dur', 4], ['B', 'H-Dur', 5], ['F#', 'Fis-Dur', 6], ['F', 'F-Dur', -1], ['Bb', 'B-Dur', -2], ['Eb', 'Es-Dur', -3], ['Ab', 'As-Dur', -4], ['Db', 'Des-Dur', -5], ['Am', 'a-Moll', 0], ['Em', 'e-Moll', 1], ['Bm', 'h-Moll', 2], ['F#m', 'fis-Moll', 3], ['C#m', 'cis-Moll', 4], ['G#m', 'gis-Moll', 5], ['Dm', 'd-Moll', -1], ['Gm', 'g-Moll', -2], ['Cm', 'c-Moll', -3], ['Fm', 'f-Moll', -4], ['Bbm', 'b-Moll', -5]];
export const vz = (ton) => { const n = TONARTEN.find((t) => t[0] === ton)?.[2] || 0, o = {}; if (n > 0) [3, 0, 4, 1, 5, 2, 6].slice(0, n).forEach((s) => { o[s] = 1; }); else [6, 2, 5, 1, 4, 0, 3].slice(0, -n).forEach((s) => { o[s] = -1; }); return o; };
/* Ton: { s: Stufe 0–6, o: Oktave (4 = eingestrichen), a: Vorzeichen −1/0/1 } */
export const midi = (t) => 12 * (t.o + 1) + HT[t.s] + (t.a || 0);
export function ausMidi(m, ton) { const v = vz(ton), pc = m % 12, nv = TONARTEN.find((t) => t[0] === ton)?.[2] || 0, b = nv < 0 || (nv < 2 && (pc === 10 || pc === 3)); let k = null; for (let s = 0; s < 7; s++) if ((HT[s] + (v[s] || 0) + 12) % 12 === pc) k = { s, a: v[s] || 0 }; if (!k) { const s = HT.indexOf(pc); if (s >= 0) k = { s, a: 0 }; else if (b) { const q = HT.indexOf((pc + 1) % 12); k = { s: q, a: -1 }; } else k = { s: HT.indexOf((pc + 11) % 12), a: 1 }; } return { ...k, o: Math.floor((m - (k.a || 0)) / 12) - 1 }; }
export const schieb = (t, n, ton) => { const z = t.o * 7 + t.s + n, s = ((z % 7) + 7) % 7; return { s, o: Math.floor(z / 7), a: vz(ton)[s] || 0 }; };
const hoehe = (t) => { let x = t.o >= 5 ? B[t.s].toLowerCase() : B[t.s]; if (t.o > 5) x += "'".repeat(t.o - 5); if (t.o < 4) x += ','.repeat(4 - t.o); return x; };
export const taktLaenge = (t) => { const [z, n] = t.split('/').map(Number); return (z * 16) / n; };      // in Sechzehnteln
const schlag = (t) => { const [z, n] = t.split('/').map(Number); return n === 8 && z % 3 === 0 ? 6 : 16 / n; };
const LEN = (d) => (d === 1 ? '' : Number.isInteger(d) ? String(d) : `${d * 2}/2`);
/* Längen, die man als eine Note schreiben kann */
const EINE = [16, 12, 8, 6, 4, 3, 2, 1.5, 1, 0.5]; const zerlege = (d) => { const o = []; let r = d; for (const e of EINE) while (r >= e - 1e-9) { o.push(e); r -= e; } return o; };
export const klingt = (e) => e.d * (e.tri ? 2 / 3 : 1);

/* Macht aus einem Lied ABC-Text. pos: Zeichenbereich → [Stimme, Index] zum Antippen */
export function zuAbc(l, { proZeile = 4, an = null } = {}) {
  const T = taktLaenge(l.takt), SL = schlag(l.takt), V = vz(l.ton), pos = [], voll = Math.max(1, ...l.stimmen.map((s) => Math.ceil(s.noten.reduce((x, e) => x + klingt(e), 0) / T - 1e-6)));
  let k = `X:1\nT:${(l.t || '').replace(/\n/g, ' ')}\n${l.wer ? `C:${l.wer.replace(/\n/g, ' ')}\n` : ''}M:${l.takt}\nL:1/16\nQ:1/4=${l.tempo}\n`; if (l.stimmen.length > 1) k += `%%score ${l.klammer !== false && l.stimmen.length === 2 ? `{ 1 | 2 }` : l.stimmen.map((_, i) => i + 1).join(' ')}\n`;
  l.stimmen.forEach((s, i) => { k += `V:${i + 1} clef=${s.schl}${l.stimmen.length > 1 && s.name && l.stimmen.length !== 2 ? ` name="${s.name.replace(/"/g, '')}"` : ''}\n`; }); k += `K:${l.ton}\n`; l.stimmen.forEach((s, i) => { k += `[V:${i + 1}]\n%%MIDI program ${s.instr || 0}\n`; });
  const zeilen = l.stimmen.map((s, vi) => {
    const takte = [[]]; let p = 0, akz = {}, tri = 0, takt = 0;
    const neu = () => { takte.push([]); akz = {}; p = 0; takt++; };
    s.noten.forEach((e, i) => {
      let r = klingt(e), erst = true; if (e.tri) { if (!tri) { takte.at(-1).push({ x: '(3' }); tri = 3; } tri--; }
      while (r > 1e-6) {
        const passt = Math.min(r, T - p), teile = e.tri ? [e.d] : zerlege(passt), nimmt = e.tri ? r : passt;
        teile.forEach((d, q) => {
          const mehr = r - nimmt > 1e-6 || q < teile.length - 1; let x = '';
          if (vi === 0 && p < 1e-6 && q === 0 && l.akk?.[takt]) x += `"${l.akk[takt].replace(/"/g, '')}"`;
          if (!e.n?.length) x += 'z' + LEN(d); else { const tn = [...e.n].sort((a, b) => midi(a) - midi(b)).map((t) => { const kk = t.s + '.' + t.o, gilt = akz[kk] ?? V[t.s] ?? 0, z = (t.a || 0) === gilt || (!erst) ? '' : ['_', '=', '^'][(t.a || 0) + 1]; if (z) akz[kk] = t.a || 0; return z + hoehe(t); }); if (!erst) e.n.forEach((t) => { if ((t.a || 0) !== (V[t.s] || 0) && p < 1e-6) akz[t.s + '.' + t.o] = V[t.s] || 0; }); x += (tn.length > 1 ? `[${tn.join('')}]` : tn[0]) + LEN(d) + (mehr || (e.bogen && q === teile.length - 1) ? '-' : ''); }
          const start = p + teile.slice(0, q).reduce((a, b) => a + b, 0), ends = start + (e.tri ? nimmt : d); takte.at(-1).push({ x, i, luecke: Math.floor((ends + 1e-6) / SL) > Math.floor((start + 1e-6) / SL) || d >= 4 }); erst = false;
        });
        p += nimmt; r -= nimmt; if (p >= T - 1e-6) neu();
      }
    });
    const rest = takte.at(-1); if (!rest.length && takte.length > 1) takte.pop(); else if (p > 1e-6) zerlege(T - p).reverse().forEach((d) => rest.push({ x: 'x' + LEN(d) }));
    while (takte.length < voll) takte.push([{ x: 'x' + LEN(T) }]); if (takte.length === 1 && !takte[0].length) takte[0].push({ x: 'x' + LEN(T) }); return takte;
  });
  for (let z = 0; z < voll; z += proZeile) l.stimmen.forEach((_, vi) => { k += `[V:${vi + 1}] `; for (let t = z; t < Math.min(voll, z + proZeile); t++) { for (const e of zeilen[vi][t]) { const a = k.length; k += e.x; if (e.i !== undefined) pos.push([a, k.length, vi, e.i]); if (e.luecke) k += ' '; } k += t === voll - 1 ? ' |]' : ' | '; } k += '\n'; });
  return { abc: k, pos, takte: voll };
}
export const taktVon = (l, vi, i) => { let p = 0; for (let k = 0; k < i; k++) p += klingt(l.stimmen[vi].noten[k]); return Math.floor(p / taktLaenge(l.takt) + 1e-6); };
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
export function takteVon(noten, T) {
  const B = [[]]; let p = 0;
  for (const e of noten) { let r = klingt(e), erst = true; if (e.tri) { B.at(-1).push(e); p += r; if (p >= T - 1e-6) { B.push([]); p = 0; } continue; } while (r > 1e-6) { const d = Math.min(r, T - p), mehr = r - d > 1e-6; B.at(-1).push({ ...e, d, ...(mehr ? { _t: 1 } : {}), ...(erst ? {} : { _f: 1 }) }); erst = false; r -= d; p += d; if (p >= T - 1e-6) { B.push([]); p = 0; } } }
  if (!B.at(-1).length) B.pop(); return B;
}
export function fuege(B) { const o = []; for (const e0 of B.flat()) { const { _f, _t, ...e } = e0, l = o.at(-1); if (_f && l?._t && (gleich(l, e) || (!l.n && !e.n))) { l.d += e.d; if (_t) l._t = 1; else delete l._t; } else o.push(_t ? { ...e, _t } : e); } return o.map(({ _t, ...e }) => e); }
export const anzahlTakte = (l) => Math.max(1, ...l.stimmen.map((s) => Math.ceil(s.noten.reduce((x, e) => x + klingt(e), 0) / taktLaenge(l.takt) - 1e-6)));
/* Nur die Takte a bis b (b ausgeschlossen), als eigenes kleines Lied */
export const ausschnitt = (l, a, b) => { const T = taktLaenge(l.takt); return { ...l, akk: Object.fromEntries(Object.entries(l.akk || {}).filter(([k]) => +k >= a && +k < b).map(([k, v]) => [k - a, v])), stimmen: l.stimmen.map((s) => ({ ...s, noten: fuege(takteVon(s.noten, T).slice(a, b)) })) }; };

/* ---------- Abspielen ---------- */
/* v: gezeichnetes Notenbild von abcjs. tempo als Faktor, aus: stumme Stimmen, von: Anteil 0 bis 1, beiNote(null) am Ende */
export async function notenSpielen(v, { ton, tempo = 1, aus = [], swing, von = 0, beiNote }) {
  const A = await abcjs(), y = new A.synth.CreateSynth(), bpm = v.getBpm() * tempo; let tc, weg = false; A.synth.registerAudioContext(ton);
  await y.init({ visualObj: v, audioContext: ton, millisecondsPerMeasure: v.millisecondsPerMeasure(bpm), options: { chordsOff: true, qpm: bpm, ...(aus.length ? { voicesOff: aus } : {}), ...(swing ? { swing: 64 } : {}) } }); await y.prime(); if (weg) return;
  tc = new A.TimingCallbacks(v, { qpm: bpm, eventCallback: (e) => { if (!weg) beiNote?.(e || null); } }); y.start(); if (von > 0) y.seek(von); tc.start(von || undefined);
  return () => { weg = true; try { y.stop(); tc.stop(); } catch {} };
}
