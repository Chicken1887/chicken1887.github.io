/* Dünne, synchrone Hülle um onnxruntime-web, nur CPU und ein Kern. Synchron, damit Python direkt rechnen kann.
   Absichtlich Version 1.18.0 ohne Threads: Neuere Fassungen brauchen geteilten Speicher und laufen auf iPad und iPhone oft in „Out of memory“ */
const TYP = { 1: Float32Array, 2: Uint8Array, 3: Int8Array, 6: Int32Array, 7: BigInt64Array, 9: Uint8Array };
export async function ortLaden(fabrik, wasmBinary) {
  const m = await fabrik({ instantiateWasm: (im, da) => { WebAssembly.instantiate(wasmBinary, im).then((x) => da(x.instance, x.module)); return {}; } }), u = (p) => m.HEAPU32[p >> 2], setz = (p, v) => { m.HEAP32[p >> 2] = v; };
  const fehler = (t) => { const s = m.stackSave(), o = m.stackAlloc(8); m._OrtGetLastError(o, o + 4); const z = u(o + 4), x = z ? m.UTF8ToString(z) : ''; m.stackRestore(s); throw new Error(`${t}: ${x}`); };
  if (m._OrtInit(1, 3)) fehler('Start');
  const dabei = new Uint8Array(0);
  return {
    m,
    /* n: Größe des Modells in Bytes, schreib(speicher, stelle) legt es ab */
    sitzung(n, schreib) {
      const p = m._malloc(n); if (!p) throw new Error('Speicher voll'); schreib(m.HEAPU8, p);
      const o = m._OrtCreateSessionOptions(99, false, false, 0, false, 0, 0, 3, 0, 0); if (!o) fehler('Optionen');
      const h = m._OrtCreateSession(p, n, o); m._OrtReleaseSessionOptions(o); m._free(p); if (!h) fehler('Modell');
      const s = m.stackSave(), q = m.stackAlloc(8); m._OrtGetInputOutputCount(h, q, q + 4); const ni = u(q), no = u(q + 4); m.stackRestore(s);
      const ein = new Map(), aus = []; for (let i = 0; i < ni; i++) { const a = m._OrtGetInputName(h, i); ein.set(m.UTF8ToString(a), a); } for (let i = 0; i < no; i++) { const a = m._OrtGetOutputName(h, i); aus.push([a, m.UTF8ToString(a)]); }
      return { h, ein, aus, weg() { m._OrtReleaseSession(h); for (const a of [...ein.values(), ...aus.map((x) => x[0])]) m._OrtFree(a); } };
    },
    /* Eingaben: { name: [typ, form, daten] | Griff }. Gibt Griffe zurück */
    lauf(z, ein) {
      const s = m.stackSave(), E = Object.entries(ein), frei = [], tmp = [], n = E.length, k = z.aus.length;
      try {
        const iv = m.stackAlloc(n * 4), im = m.stackAlloc(n * 4), ov = m.stackAlloc(k * 4), om = m.stackAlloc(k * 4);
        E.forEach(([name, w], i) => { let t = w; if (typeof w !== 'number') { const [typ, form, d] = w, b = d.byteLength, p = m._malloc(b || 1); frei.push(p); m.HEAPU8.set(b ? new Uint8Array(d.buffer, d.byteOffset, b) : dabei, p); const f = m.stackAlloc(4 * form.length || 4); form.forEach((x, j) => setz(f + j * 4, x)); t = m._OrtCreateTensor(typ, p, b, f, form.length, 1); if (!t) fehler('Tensor'); tmp.push(t); } setz(iv + i * 4, t); setz(im + i * 4, z.ein.get(name)); });
        z.aus.forEach(([a], i) => { setz(ov + i * 4, 0); setz(om + i * 4, a); });
        if (m._OrtRun(z.h, im, iv, n, om, k, ov, 0)) fehler('Rechnen');
        return z.aus.map((_, i) => u(ov + i * 4));
      } finally { tmp.forEach((t) => m._OrtReleaseTensor(t)); frei.forEach((p) => m._free(p)); m.stackRestore(s); }
    },
    /* Griff → { form, daten }. daten ist nur eine Sicht in den Speicher, sofort benutzen oder kopieren */
    lies(t) { const s = m.stackSave(), q = m.stackAlloc(16); m._OrtGetTensorData(t, q, q + 4, q + 8, q + 12); const typ = u(q), d = u(q + 4), fp = u(q + 8), r = u(q + 12), form = []; for (let i = 0; i < r; i++) form.push(u(fp + i * 4)); m._OrtFree(fp); m.stackRestore(s); return { form, daten: new TYP[typ](m.HEAPU8.buffer, d, form.reduce((a, b) => a * b, 1)) }; },
    weg: (t) => m._OrtReleaseTensor(t),
  };
}
