/* Drei Klaviere aus echten Aufnahmen, je Klavier eine Datei in klavier/ (Herkunft und Lizenzen: klavier/LIESMICH.md). Nach dem ersten Laden gehen sie auch ohne Internet.
   spiele(vortrag) spielt, was js/bereiche/vortrag.js ausrechnet */
import { audio, hz, ziel, laeuft } from './ton.js';
export const KLAVIERE = [['konzert', 'Konzertflügel', 'Steinway im Saal, voll und lang klingend'], ['jazz', 'Jazz-Flügel', 'Yamaha C5, nah und klar'], ['klavier', 'Klavier', 'Kawai im Wohnzimmer, warm und kurz']];
/* hall: Anteil, saal: Länge in Sekunden, hell: Höhen in dB, tief: Bass in dB, los: Ausklingen beim Loslassen */
const ART = { konzert: { hall: 0.3, saal: 2.6, hell: 0, tief: 1, los: 0.09, laut: 1 }, jazz: { hall: 0.09, saal: 0.9, hell: 2.5, tief: -1.5, los: 0.06, laut: 1 }, klavier: { hall: 0.07, saal: 0.45, hell: -1.5, tief: 0, los: 0.075, laut: 1.05 } };
const SPEICHER = 'klavier-1', K = new Map(), HALL = new Map();
export const leihe = (n) => (ART[n] ? n : 'konzert');
/* Alle Töne eines Klaviers liegen in einer Datei: Kopf mit [Ton, Schicht, Start, Länge, Lautstärke], dahinter MP3-Stücke. Entpackt wird nur, was ein Stück braucht */
const KEIN = 'Der Klavierklang ließ sich nicht laden. Prüf die Internetverbindung.';
async function vomNetz(u, sag) {
  const r = await fetch(u, { cache: 'no-cache', signal: AbortSignal.timeout(120000) }); if (!r.ok) throw { msg: KEIN }; const ges = +r.headers.get('content-length') || 5e6, T = [], l = r.body.getReader(); let n = 0; for (;;) { const { done, value } = await l.read(); if (done) break; T.push(value); n += value.length; sag?.(Math.min(0.7, (0.7 * n) / ges)); } return new Blob(T).arrayBuffer();
}
function lies(b) { const n = new DataView(b).getUint32(4, true), T = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 8, n))).t, S = [], ab = 8 + n; if (T.some((t) => ab + t[2] + t[3] > b.byteLength)) throw new Error('unvollständig'); T.forEach((t) => (S[t[1]] ||= []).push(t)); return { b, ab, S, P: new Map() }; }
async function hole(name, sag) {
  if (K.has(name)) return K.get(name); const p = (async () => {
    const u = new URL(`../../klavier/${name}.bin`, import.meta.url).href, c = await caches.open(SPEICHER).catch(() => null), da = c && (await c.match(u).catch(() => null));
    if (da) try { return lies(await da.arrayBuffer()); } catch (e) { console.warn('Klavier', name, e); await c.delete(u).catch(() => {}); }      // halb geladen gespeichert: noch einmal holen
    const b = await vomNetz(u, sag), k = lies(b); if (c) c.put(u, new Response(b.slice(0), { headers: { 'content-type': 'application/octet-stream' } })).catch(() => {}); return k;
  })().catch((e) => { K.delete(name); console.warn('Klavier', name, e); throw e?.msg ? e : { msg: KEIN }; }); K.set(name, p); return p;
}
const schicht = (k, v) => (k.S.length > 2 ? (v < 0.42 ? 0 : v < 0.7 ? 1 : 2) : v < 0.6 ? 0 : 1);
function wahl(k, m, v) { let s = schicht(k, v), t; for (; s >= 0; s--) { t = k.S[s].reduce((a, b) => (Math.abs(b[0] - m) < Math.abs(a[0] - m) ? b : a)); if (Math.abs(t[0] - m) <= 4 || !s) break; } return t; }
const ent = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
function dekodiere(k, t) { const id = t[2]; if (!k.P.has(id)) k.P.set(id, new ent(2, 1, 32000).decodeAudioData(k.b.slice(k.ab + t[2], k.ab + t[2] + t[3])).then((b) => { const d = b.getChannelData(0); let i = 0; while (i < 4800 && Math.abs(d[i]) < 0.012) i++; k.P.set(id, { b, ab: Math.max(0, i / b.sampleRate - 0.002), db: t[4], m: t[0] }); })); return k.P.get(id); }
/* Andere Instrumente als Klavier kommen Ton für Ton aus dem Internet (freie FluidR3-Klänge) */
const GM = { 6: 'harpsichord', 19: 'church_organ', 24: 'acoustic_guitar_nylon', 32: 'acoustic_bass', 40: 'violin', 41: 'viola', 42: 'cello', 48: 'string_ensemble_1', 52: 'choir_aahs', 56: 'trumpet', 60: 'french_horn', 65: 'alto_sax', 71: 'clarinet', 73: 'flute', 46: 'orchestral_harp', 11: 'vibraphone' }, EN = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'], G = new Map();
const fremd = (i, m) => { const id = `${GM[i]}/${m}`; if (!G.has(id)) G.set(id, fetch(`https://paulrosen.github.io/midi-js-soundfonts/FluidR3_GM/${GM[i]}-mp3/${EN[m % 12]}${Math.floor(m / 12) - 1}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject())).then((b) => audio().decodeAudioData(b)).then((b) => { G.set(id, { b, ab: 0, db: -14, m }); }, () => { G.set(id, null); })); return G.get(id); };
/* Nachhall aus abklingendem Rauschen, links und rechts verschieden */
function saal(c, sek) { const id = `${sek}|${c.sampleRate}`; if (HALL.has(id)) return HALL.get(id); const n = Math.round(c.sampleRate * sek), b = c.createBuffer(2, n, c.sampleRate), vor = Math.round(c.sampleRate * Math.min(0.018, sek * 0.01)); for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); let y = 0; for (let i = vor; i < n; i++) { const t = i / n, f = 0.65 - 0.5 * t; y += f * ((Math.random() * 2 - 1) - y); d[i] = y * (1 - t) ** 1.5 * Math.exp(-5.2 * t); } } HALL.set(id, b); return b; }
/* Weg eines Klaviers bis zum Lautsprecher: Klangregler, Hall, Begrenzer. Der Kompressor aus ton.js würde die Dynamik einebnen */
function weg(c, name) {
  const a = ART[name], ein = c.createGain(), t = c.createBiquadFilter(), h = c.createBiquadFilter(), aus = c.createGain(), lim = c.createDynamicsCompressor(), con = c.createConvolver(), w = c.createGain();
  t.type = 'lowshelf'; t.frequency.value = 160; t.gain.value = a.tief; h.type = 'highshelf'; h.frequency.value = 3200; h.gain.value = a.hell; con.buffer = saal(c, a.saal); w.gain.value = a.hall * 2.2; aus.gain.value = a.laut; lim.threshold.value = -8; lim.knee.value = 6; lim.ratio.value = 14; lim.attack.value = 0.001; lim.release.value = 0.12;
  ein.connect(t); t.connect(h); h.connect(aus); h.connect(con); con.connect(w); w.connect(aus); aus.connect(lim); lim.connect(ziel(c)); return { ein, aus, los: a.los, zu: () => { try { aus.disconnect(); lim.disconnect(); con.disconnect(); } catch {} } };
}
const DB = (v) => -44 + 28 * v;      // wie laut ein Ton sein soll. pp und ff liegen gut 16 dB auseinander, das hört man auch am iPad noch
function ton(c, w, s, n, t, dauer) {
  const q = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter(); q.buffer = s.b; q.playbackRate.value = 2 ** ((n.m - s.m) / 12); f.type = 'lowpass'; f.frequency.value = Math.min(15000, (n.corda ? 0.55 : 1) * (900 + hz(n.m) * 3 + 15000 * n.v ** 1.6)); f.Q.value = 0.3;
  const p = 10 ** ((DB(n.v) - (0.75 * s.db - 3.5) - Math.max(0, n.m - 70) * 0.17) / 20), los = n.m > 88 ? 0.5 : w.los * (n.ped ? 1.8 : n.m < 48 ? 1.4 : 1), ende = t + dauer; g.gain.setValueAtTime(p, t); g.gain.setValueAtTime(p, ende); g.gain.setTargetAtTime(0, ende, los); q.connect(f); f.connect(g); g.connect(w.ein); q.start(t, s.ab); q.stop(ende + los * 7); return { q, g, ende: ende + los * 7 };
}
/* Alle nötigen Töne bereitlegen. instr: Stimme → Instrument (0 Klavier). Fehlt ein fremdes Instrument, spielt das Klavier mit */
async function bereit(name, N, instr, sag) {
  const k = await hole(name, sag), A = new Map(), F = new Map(); for (const n of N) { const i = instr[n.vi] || 0; if (GM[i]) F.set(`${i}|${n.m}`, [i, n.m]); else { const t = wahl(k, n.m, n.v); A.set(t[2], t); } } const L = [...[...A.values()].map((t) => () => dekodiere(k, t)), ...[...F.values()].map(([i, m]) => async () => { await fremd(i, m); if (!G.get(`${GM[i]}/${m}`)) await dekodiere(k, wahl(k, m, 0.55)); })]; let da = 0; const ges = L.length; await Promise.all(Array.from({ length: 6 }, async () => { for (let f; (f = L.shift());) { await f(); sag?.(++da / ges); } }));
  /* Töne, die lange keiner brauchte, geben ihren Speicher frei */
  if (k.P.size > 150) for (const id of k.P.keys()) if (!A.has(id) && k.P.size > 110) k.P.delete(id);
  return (n) => { const i = instr[n.vi] || 0; if (GM[i]) { const s = G.get(`${GM[i]}/${n.m}`); if (s?.b) return s; } const s = k.P.get(wahl(k, n.m, GM[i] ? 0.55 : n.v)[2]); return s?.b ? s : null; };
}
/* V: Ergebnis von vortrag(). ab: Sekunde, bei der es losgeht. bei(marken) je Einsatz, bei(null) am Ende. Zurück: { stopp, zeit } */
export async function spiele(V, { klavier = 'konzert', instr = [], ab = 0, bei, sag, gilt = () => true } = {}) {
  let c = audio(); const name = leihe(klavier), N = V.noten.filter((n) => n.t >= ab - 0.02), such = await bereit(name, N, instr, sag); if (!gilt()) return null; if (!(await laeuft(c)) && !(await laeuft(c = audio()))) throw { msg: 'Der Ton ist nicht angesprungen. Tippe noch einmal auf Abspielen.', ton: 1 }; if (!gilt()) return null;
  const w = weg(c, name), t0 = c.currentTime + 0.12 - ab, lebt = new Set(); let i = 0, m = V.marken.findIndex((x) => x[0] >= ab - 0.02), an = true; if (m < 0) m = V.marken.length;
  const plane = () => { const bis = c.currentTime + 1.4; for (; i < N.length && t0 + N[i].t < bis; i++) { const n = N[i], s = such(n); if (s) lebt.add(ton(c, w, s, n, Math.max(c.currentTime, t0 + n.t), n.d)); } for (const x of lebt) if (x.ende < c.currentTime) lebt.delete(x); }; plane();
  const uhr = setInterval(plane, 200), stopp = () => { if (!an) return; an = false; clearInterval(uhr); cancelAnimationFrame(bild); const z = c.currentTime; for (const x of lebt) try { x.g.gain.cancelScheduledValues(z); x.g.gain.setTargetAtTime(0, z, 0.05); x.q.stop(z + 0.4); } catch {} setTimeout(w.zu, 1500); };
  /* Anzeige: der Ton ist um die Ausgabeverzögerung später zu hören */
  let bild = 0; const lauf = () => { if (!an) return; const z = c.currentTime - t0 - (c.outputLatency || c.baseLatency || 0), L = []; while (m < V.marken.length && V.marken[m][0] <= z) L.push(V.marken[m++]); if (L.length) { const t = L.at(-1)[0]; bei?.(L.filter((x) => x[0] > t - 0.03)); } if (z > V.dauer + 0.4) { an = false; clearInterval(uhr); bei?.(null); setTimeout(w.zu, 4000); return; } bild = requestAnimationFrame(lauf); }; bild = requestAnimationFrame(lauf);
  return { stopp, zeit: () => c.currentTime - t0 };
}
/* Als WAV ausrechnen, schneller als in Echtzeit */
export async function alsWav(V, { klavier = 'konzert', instr = [], sag } = {}) {
  const name = leihe(klavier), such = await bereit(name, V.noten, instr), sr = 44100, dauer = V.dauer + ART[name].saal + 0.5, c = new ent(2, Math.ceil(dauer * sr), sr), w = weg(c, name); for (const n of V.noten) { const s = such(n); if (s) ton(c, w, s, n, n.t + 0.05, n.d); } sag?.(0.5); const b = await c.startRendering(), L = b.getChannelData(0), Re = b.getChannelData(1), o = new DataView(new ArrayBuffer(44 + L.length * 4)), s = (p, t) => [...t].forEach((z, i) => o.setUint8(p + i, z.charCodeAt(0)));
  s(0, 'RIFF'); o.setUint32(4, 36 + L.length * 4, true); s(8, 'WAVEfmt '); o.setUint32(16, 16, true); o.setUint16(20, 1, true); o.setUint16(22, 2, true); o.setUint32(24, sr, true); o.setUint32(28, sr * 4, true); o.setUint16(32, 4, true); o.setUint16(34, 16, true); s(36, 'data'); o.setUint32(40, L.length * 4, true); for (let i = 0; i < L.length; i++) { o.setInt16(44 + i * 4, Math.max(-1, Math.min(1, L[i])) * 32767, true); o.setInt16(46 + i * 4, Math.max(-1, Math.min(1, Re[i])) * 32767, true); } return new Blob([o], { type: 'audio/wav' });
}
/* MIDI mit Lautstärke, Pedal und Tempo so, wie es hier gespielt wird */
export function alsMidi(V, instr = []) {
  const E = [], tk = (s) => Math.round(s * 960); for (const n of V.noten) { const k = n.vi % 9; E.push([tk(n.t), 1, [0x90 | k, n.m, Math.round(Math.max(1, Math.min(127, n.v * 127)))]], [tk(n.t + n.d), 0, [0x80 | k, n.m, 0]]); } for (const [a, b] of V.pedale) for (const k of new Set(V.noten.map((n) => n.vi % 9))) E.push([tk(a) + 10, 2, [0xb0 | k, 64, 127]], [tk(b), 0, [0xb0 | k, 64, 0]]); E.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const vl = (x) => { const o = [x & 127]; while ((x >>= 7)) o.unshift((x & 127) | 128); return o; }, D = [0, 0xff, 0x51, 3, 0x07, 0xa1, 0x20]; instr.forEach((p, i) => D.push(0, 0xc0 | (i % 9), p || 0)); let t = 0; for (const [z, , d] of E) { D.push(...vl(z - t), ...d); t = z; } D.push(0, 0xff, 0x2f, 0); const u32 = (x) => [x >>> 24, (x >> 16) & 255, (x >> 8) & 255, x & 255];
  return new Blob([new Uint8Array([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 480 >> 8, 480 & 255, 0x4d, 0x54, 0x72, 0x6b, ...u32(D.length), ...D])], { type: 'audio/midi' });
}
