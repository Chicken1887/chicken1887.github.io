/* Notenleser im Hintergrund: startet Python (Pyodide) mit homr und rechnet die Modelle in onnxruntime-web, alles auf dem Gerät.
   Uses homr (https://github.com/liebharc/homr), licensed under AGPL-3.0. Diese Datei steht unter derselben Lizenz, siehe LIESMICH.md */
import { ortLaden } from './ort.js';
const HIER = new URL('./', import.meta.url), SPEICHER = 'noten-1';
/* Name, Größe in MB (für den Balken) */
export const DATEIEN = [['python/pyodide.asm.wasm', 9.6], ['python/pyodide.asm.mjs', 1.3], ['python/python_stdlib.zip', 2.5], ['python/numpy-2.4.6-cp314-cp314-pyemscripten_2026_0_wasm32.whl', 3], ['python/opencv_python-4.11.0.86-cp314-cp314-pyemscripten_2026_0_wasm32.whl', 10.7], ['python/pillow-12.2.0-cp314-cp314-pyemscripten_2026_0_wasm32.whl', 1], ['python/pyodide.mjs', 0.1], ['python/pyodide-lock.json', 0.1], ['ort/ort-wasm-simd.wasm', 10.6], ['ort/ort-wasm-simd.js', 0.1], ['homr.zip', 0.2], ['tagwerk.py', 0.1], ['zeichen.py', 0.1], ['zeichen.npz', 0.1], ['modelle/segnet.bin', 28.7], ['modelle/encoder.bin', 26.4], ['modelle/decoder.bin', 47.2], ['modelle/relationen.bin', 0.8], ['modelle/stuecke.bin', 0.7], ['modelle/woerter.bin', 4.2], ['modelle/zahlen.bin', 7.1]];
const netz = self.fetch.bind(self), melde = (art, ...w) => self.postMessage({ art, w });
/* Die großen Dateien aus den Unterordnern einmal laden, dann bleiben sie im Speicher des Browsers und gehen auch ohne Internet. Die kleinen liegen im Speicher der Seite (sw.js) */
async function hole(name, zaehle) {
  const u = new URL(name, HIER).href, gross = name.includes('/'), c = gross && (await caches.open(SPEICHER).catch(() => null)), da = c && (await c.match(u)); if (da) { zaehle?.(1); return da; }
  const r = await netz(u); if (!r.ok) throw new Error(`Laden: ${name} (${r.status})`);
  const T = [], l = r.body.getReader(); let n = 0; for (;;) { const { done, value } = await l.read(); if (done) break; T.push(value); n += value.length; zaehle?.(0, n / 1e6); }
  const a = new Response(new Blob(T), { headers: { 'content-type': name.endsWith('.wasm') ? 'application/wasm' : /js$/.test(name) ? 'text/javascript' : 'application/octet-stream' } }); if (c) await c.put(u, a.clone()).catch(() => {}); return a;
}
async function alles() {
  const ges = DATEIEN.reduce((s, d) => s + d[1], 0), da = DATEIEN.map(() => 0), zeig = () => melde('laden', da.reduce((a, b) => a + b, 0), ges);
  const Q = DATEIEN.map((d, i) => [d, i]); await Promise.all([0, 1, 2].map(async () => { for (let q; (q = Q.shift());) { const [[n, mb], i] = q; await hole(n, (fertig, x) => { da[i] = fertig ? mb : Math.min(mb, x); zeig(); }); da[i] = mb; zeig(); } }));
}
const bytes = async (n) => new Uint8Array(await (await hole(n)).arrayBuffer());

/* ---------- Modelle ---------- */
let O, py, tw; const M = new Map(), Z = new Map();
/* Die Gewichte liegen in halber Genauigkeit und werden erst im Speicher des Rechners auf volle gebracht */
let F16; const f16 = () => { if (F16) return F16; F16 = new Float32Array(65536); for (let i = 0; i < 65536; i++) { const s = i & 32768 ? -1 : 1, e = (i >> 10) & 31, m = i & 1023; F16[i] = e === 31 ? (m ? NaN : s * Infinity) : e ? s * 2 ** (e - 15) * (1 + m / 1024) : s * 2 ** -14 * (m / 1024); } return F16; };
function sitzung(name) {
  if (Z.has(name)) return Z.get(name); const b = M.get(name), n = new DataView(b.buffer, b.byteOffset).getUint32(4, true), k = JSON.parse(new TextDecoder().decode(b.subarray(8, 8 + n))), t = f16();
  const s = O.sitzung(k.n, (H, p) => { let q = 8 + n, z = 0; const puf = new Float32Array(65536), roh = new Uint8Array(puf.buffer); for (let i = 0; i < k.r.length; i += 2) { const a = k.r[i], l = k.r[i + 1]; H.set(b.subarray(q, q + a - z), p + z); q += a - z; for (let o = 0; o < l / 4; o += 65536) { const c = Math.min(65536, l / 4 - o); for (let j = 0; j < c; j++) puf[j] = t[b[q + 2 * j] | (b[q + 2 * j + 1] << 8)]; H.set(roh.subarray(0, c * 4), p + a + o * 4); q += c * 2; } z = a + l; } H.set(b.subarray(q), p + z); });
  Z.set(name, s); M.delete(name); return s;
}
const frei = (...N) => N.forEach((n) => { Z.get(n)?.weg(); Z.delete(n); });
/* Nur die Modelle im Speicher, die gerade gebraucht werden. Auf dem iPad ist er knapp */
const modelle = async (...N) => { for (const n of N) if (!Z.has(n)) { M.set(n, await bytes(`modelle/${n}.bin`)); sitzung(n); } };
const zahl = (v) => [7, [1, 1], BigInt64Array.of(BigInt(v))], best = (d) => { let b = 0; for (let i = 1; i < d.length; i++) if (d[i] > d[b]) b = i; return b; };
const rechner = {
  frei,
  lauf(name, ein) { const e = {}; for (const [k, f, d] of ein) e[k] = [1, [...f], d]; return O.lauf(sitzung(name), e).map((t) => { const { form, daten } = O.lies(t), c = { form, daten: new Uint8Array(daten.buffer, daten.byteOffset, daten.byteLength).slice() }; O.weg(t); return c; }); },
  /* Eine Notenzeile: Bild → Merkmale → Zeichen für Zeichen */
  zeile(bild, max, ende) {
    const x = bild.getBuffer ? bild.getBuffer('f32') : null, d = x ? x.data : bild, [t] = O.lauf(sitzung('encoder'), { input: [1, [1, 1, 256, 1280], d] }); x?.release(); const s = sitzung('decoder'), kopf = O.lies(t), kurz = kopf.daten.slice(0, 512), namen = [...s.ein.keys()].filter((k) => k.startsWith('cache_in')).sort((a, b) => a.slice(8) - b.slice(8)), leer = new Float32Array(0), wo = s.aus.map((a) => a[1]), CO = namen.map((_, i) => wo.indexOf(`cache_out${i}`)), kn = ['rhythms', 'pitchs', 'lifts', 'articulations', 'slurs'], aus = ['out_rhythms', 'out_pitchs', 'out_lifts', 'out_articulations', 'out_slurs', 'out_positions'].map((n) => wo.indexOf(n)), at = wo.indexOf('attention');
    let K = [], v = [1, 0, 0, 0, 0]; const Zn = [], Or = [];
    try {
      for (let i = 0; i < max; i++) {
        const e = { context: i ? [1, [1, 1, 512], kurz] : t, cache_len: [7, [1], BigInt64Array.of(BigInt(i))] }; kn.forEach((k, j) => { e[k] = zahl(v[j]); }); namen.forEach((k, j) => { e[k] = i ? K[j] : [1, [1, 8, 0, 64], leer]; });
        const r = O.lauf(s, e), w = aus.map((j) => best(O.lies(r[j]).daten)), p = [...O.lies(r[at]).daten]; K.forEach(O.weg); K = CO.map((j) => r[j]); r.forEach((q, j) => { if (!CO.includes(j)) O.weg(q); });
        if (w[0] === ende) break; Zn.push(w[0], w[1], w[2], w[3], w[4], w[5]); Or.push(p[0], p[1]); v = w.slice(0, 5);
      }
    } finally { K.forEach(O.weg); O.weg(t); }
    return { zeichen: new Uint8Array(Int32Array.from(Zn).buffer), orte: new Uint8Array(Float32Array.from(Or).buffer) };
  },
};

/* ---------- Start ---------- */
let bereit; const start = () => (bereit ??= (async () => {
  await alles(); melde('start');
  const { loadPyodide } = await import('./python/pyodide.mjs');
  /* Pyodide holt seine Dateien selbst. Hier kommen sie aus dem Speicher */
  self.fetch = (u, o) => { const a = String(u?.url || u); return a.startsWith(HIER.href) ? hole(a.slice(HIER.href.length)) : netz(u, o); };
  const P = (async () => { py = await loadPyodide({ indexURL: new URL('python/', HIER).href, packages: ['numpy', 'opencv-python', 'pillow'], stdout: () => {}, stderr: () => {} }); py.unpackArchive(await bytes('homr.zip'), 'zip', { extractDir: '/homr' }); for (const n of ['tagwerk.py', 'zeichen.py', 'zeichen.npz']) py.FS.writeFile(`/homr/${n}`, await bytes(n)); py.runPython("import sys\nsys.path.insert(0,'/homr')"); tw = py.pyimport('tagwerk'); tw.einrichten(rechner, (...w) => melde(...w)); })();
  const R = (async () => { const f = (await import('./ort/ort-wasm-simd.js')).default; O = await ortLaden(f, await bytes('ort/ort-wasm-simd.wasm')); })();
  await Promise.all([P, R]);
})().catch((e) => { bereit = null; throw e; }));
const tue = {
  async seite(d) {
    await modelle('relationen', 'stuecke', 'segnet', 'woerter'); const n = tw.finden(new Uint8Array(d.rgba), d.w, d.h); frei('segnet', 'woerter'); if (!n) return []; const auf = tw.aufrecht(); if (auf < 1.6 && !d.fest) return { auf };
    await modelle('zahlen', 'encoder', 'decoder'); for (let k = 0; k < n; k++) { melde('zeile', k, n); tw.zeile(k); } frei('encoder', 'decoder'); return JSON.parse(tw.fertig());
  },
  stueck: (d) => JSON.parse(tw.stueck(JSON.stringify(d.systeme))),
};
self.onmessage = async ({ data: d }) => {
  try { await start(); self.postMessage({ nr: d.nr, r: await tue[d.art](d) }); }
  catch (e) { self.postMessage({ nr: d.nr, f: String(e?.message || e).slice(-600) }); }
};
