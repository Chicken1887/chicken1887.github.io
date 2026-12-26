/* Klang: Klaviertöne (Samples, sonst einfacher Synthesizer), Klicks und Hinweistöne */
let ac = null, aus = null, ende = null, mess = null, gebaut = 0, uhr = null, stumm = null;
/* Alles läuft durch ende. Zweiter Weg (nur auf diesem Gerät gemerkt): Der Ton geht über ein Audio-Element wie bei einem Musikstück, das hilft, wenn der direkte Weg stumm bleibt */
const WEG = 'tagwerk.tonweg'; export const tonweg = () => { try { return localStorage.getItem(WEG) === '2' ? 2 : 1; } catch { return 1; } };
export function setTonweg(n) { try { n === 2 ? localStorage.setItem(WEG, '2') : localStorage.removeItem(WEG); } catch {} weg(); }
function weg() { const c = ac; ac = null; uhr = null; if (stumm) { stumm.pause(); stumm.srcObject = null; stumm = null; } c?.close?.().catch(() => {}); }
/* Safari hält die Tonausgabe an, wenn die App lange im Hintergrund war oder ein anderes Programm Ton abspielt. Manchmal wacht sie nie mehr auf: „interrupted“, oder sie meldet „running“ und die Uhr steht. Dann hilft nur eine neue */
function tot() {
  if (!ac) return false; if (ac.state === 'closed') return true; if (performance.now() - gebaut < 2500) return false; if (ac.state === 'interrupted') return true; if (ac.state !== 'running') { uhr = null; return false; }
  const t = performance.now(), z = ac.currentTime; if (!uhr || t - uhr[0] > 6e4) { uhr = [t, z]; return false; } if (t - uhr[0] < 400) return false; const steht = z - uhr[1] < 0.02; uhr = [t, z]; return steht;
}
function bau() {
  if (navigator.audioSession) try { navigator.audioSession.type = 'playback'; } catch {}      // sonst schweigt Safari im Lautlos-Modus
  ac = new (window.AudioContext || window.webkitAudioContext)(); gebaut = performance.now(); uhr = null; ende = ac.createGain(); mess = ac.createAnalyser(); mess.fftSize = 2048; ende.connect(mess); aus = ac.createDynamicsCompressor(); aus.connect(ende); ac.onstatechange = () => { uhr = null; };
  if (tonweg() === 2 && ac.createMediaStreamDestination) { const m = ac.createMediaStreamDestination(); ende.connect(m); stumm = new Audio(); stumm.srcObject = m.stream; stumm.setAttribute('playsinline', ''); } else ende.connect(ac.destination);
}
export function audio() {
  if (tot()) weg(); if (!ac) bau();
  if (ac.state !== 'running') ac.resume()?.catch?.(() => {}); if (stumm?.paused) stumm.play()?.catch?.(() => {}); return ac;
}
/* Wohin Klänge gehen: im laufenden Betrieb durch ende, beim Ausrechnen einer Datei direkt */
export const ziel = (c) => (c === ac ? ende : c.destination);
/* Wartet, bis die Tonausgabe wirklich läuft. Tut sie das nicht, ist beim nächsten Tippen eine neue da */
export async function laeuft(c, ms = 1500) { const t0 = performance.now(), z0 = c.currentTime; while (performance.now() - t0 < ms) { if (c.state === 'running' && c.currentTime > z0 + 0.005) return true; await new Promise((r) => setTimeout(r, 40)); } if (c === ac) weg(); return false; }
/* Wie laut es gerade ist, 0 bis 1. Zeigt, ob Tagwerk Ton abgibt, auch wenn man nichts hört */
export function pegel() { if (!mess) return 0; const d = new Float32Array(mess.fftSize); mess.getFloatTimeDomainData(d); return d.reduce((a, x) => Math.max(a, Math.abs(x)), 0); }
export const ausgang = () => (audio(), aus);
export const hz = (m, a = 440) => a * 2 ** ((m - 69) / 12);
const EN = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
export const DE = ['C', 'Cis', 'D', 'Es', 'E', 'F', 'Fis', 'G', 'As', 'A', 'B', 'H'];
export const DEKREUZ = ['C', 'Cis', 'D', 'Dis', 'E', 'F', 'Fis', 'G', 'Gis', 'A', 'Ais', 'H'];
export const nname = (m) => DE[m % 12];
const samples = new Map(), URL_ = 'https://paulrosen.github.io/midi-js-soundfonts/FluidR3_GM/acoustic_grand_piano-mp3/';
export function lade(m) {
  if (samples.has(m)) return samples.get(m);
  const p = fetch(`${URL_}${EN[m % 12]}${Math.floor(m / 12) - 1}.mp3`).then((r) => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then((b) => audio().decodeAudioData(b)).then((b) => { samples.set(m, b); return b; }).catch(() => { samples.set(m, null); return null; });
  samples.set(m, p); return p;
}
/* wann: Zeit im AudioContext, sek: Länge. Liefert stopp() */
export function note(m, { wann, sek = 1.4, laut = 0.8 } = {}) {
  const c = audio(), t = Math.max(wann ?? c.currentTime, c.currentTime), g = c.createGain(); g.connect(aus); const s = samples.get(m), ende = [];
  if (s instanceof AudioBuffer) { const q = c.createBufferSource(); q.buffer = s; q.connect(g); g.gain.setValueAtTime(laut * 1.5, t); q.start(t); ende.push(q); } else {
    if (s === undefined) lade(m); const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(Math.min(9000, hz(m) * 7), t); f.frequency.exponentialRampToValueAtTime(Math.max(300, hz(m) * 1.6), t + 0.7); f.connect(g);
    for (const [k, v, d] of [[1, 0.6, 0], [2, 0.22, 3], [3, 0.1, -4]]) { const o = c.createOscillator(), h = c.createGain(); o.type = k === 1 ? 'triangle' : 'sine'; o.frequency.value = hz(m) * k; o.detune.value = d; h.gain.value = v; o.connect(h); h.connect(f); o.start(t); ende.push(o); }
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(laut * 0.6, t + 0.008); g.gain.exponentialRampToValueAtTime(laut * 0.14, t + Math.max(0.25, sek * 0.7));
  }
  const los = (z) => { try { g.gain.cancelScheduledValues(z); g.gain.setTargetAtTime(0.0001, z, 0.07); ende.forEach((o) => o.stop(z + 0.5)); } catch {} };
  los(t + sek); return () => los(c.currentTime);
}
export const akkord = (l, o = {}) => { const s = l.map((m, i) => note(m, { ...o, wann: (o.wann ?? audio().currentTime) + (o.arpeggio ? i * o.arpeggio : 0), laut: (o.laut || 0.8) * 0.75 })); return () => s.forEach((f) => f()); };
export function klick(wann, hoch = 1) { const c = audio(), o = c.createOscillator(), g = c.createGain(), t = wann ?? c.currentTime; o.type = 'square'; o.frequency.value = [880, 1320, 1760][hoch] || 880; g.gain.setValueAtTime([0.1, 0.18, 0.3][hoch] ?? 0.15, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05); o.connect(g); g.connect(aus); o.start(t); o.stop(t + 0.06); }
export function gong(n = 1) { const c = audio(); for (let i = 0; i < n; i++) for (const [f, v] of [[660, 0.25], [990, 0.12]]) { const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + i * 0.28; o.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9); o.connect(g); g.connect(aus); o.start(t); o.stop(t + 1); } }
/* Rauschen zum Konzentrieren */
let r = null;
export function rauschen(art) {
  r?.stop(); r = null; if (!art) return; const c = audio(), n = c.sampleRate * 6, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); let a = 0;
  for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; if (art === 'weiss') d[i] = w * 0.12; else { a = (a + 0.02 * w) / 1.02; d[i] = a * 2.2; } }
  const k = Math.floor(c.sampleRate * 0.4); for (let i = 0; i < k; i++) d[i] = d[i] * (i / k) + d[n - k + i] * (1 - i / k);
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; s.loop = true; s.loopEnd = (n - k) / c.sampleRate; f.type = 'lowpass'; f.frequency.value = art === 'regen' ? 2600 : art === 'weiss' ? 9000 : 700; g.gain.value = art === 'regen' ? 0.9 : 0.7; s.connect(f); f.connect(g); g.connect(aus); s.start(); r = s;
}
