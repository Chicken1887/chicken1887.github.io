/* Kleine PDF-Dateien nur mit Text, ohne Bibliothek. textPdf('Titel', [['h', 'Überschrift'], ['p', 'Absatz'], ['l', 'Listenpunkt'], ['k', 'klein', 'https://…']]) gibt einen Blob zurück */
const B = 595, H = 842, R = 56, ART = { t: [20, 26, 1, 0], h: [13, 18, 1, 14], p: [11, 16, 0, 6], l: [11, 16, 0, 4], k: [9, 13, 0, 4] };      // Größe, Zeilenhöhe, fett, Abstand davor
/* Die eingebauten Schriften kennen nur WinAnsi. Was dort fehlt, wird umschrieben */
const WIN = { '€': 128, '‚': 130, '„': 132, '…': 133, '‘': 145, '’': 146, '“': 147, '”': 148, '•': 149, '–': 150, '—': 151, '™': 153 }, STATT = { '≥': '>=', '≤': '<=', '−': '-', '→': '->', '\u202f': ' ', '\u00a0': ' ', '\u2011': '-', 'α': 'alpha', 'β': 'beta', 'Δ': 'Delta' };
const glatt = (t) => [...String(t)].map((c) => STATT[c] ?? c).join('').replace(/[^\x20-\x7e\xa0-\xff]/g, (c) => (WIN[c] ? c : c.normalize('NFKD').replace(/[^\x20-\x7e]/g, '')));
const bytes = (t) => [...t].map((c) => { const n = WIN[c] || c.charCodeAt(0); return n === 40 || n === 41 || n === 92 ? '\\' + c : n > 126 ? '\\' + n.toString(8).padStart(3, '0') : c; }).join('');
export function textPdf(titel, L) {
  const ctx = document.createElement('canvas').getContext('2d'), weit = (t, g, f) => { ctx.font = `${f ? 'bold ' : ''}${g}px Helvetica, Arial, "Liberation Sans", sans-serif`; return ctx.measureText(t).width; }, S = []; let y = 0, s; const neu = () => { s = { z: [], a: [] }; S.push(s); y = H - R; }; neu();
  for (const [art, text, url] of [['t', titel], ...L]) {
    if (!text) continue; const [g, zh, fett, vor] = ART[art], ein = art === 'l' ? 14 : 0, Z = []; let z = '';
    for (const w of glatt(text).split(/\s+/)) { const n = z ? `${z} ${w}` : w; if (z && weit(n, g, fett) > B - 2 * R - ein) { Z.push(z); z = w; } else z = n; } Z.push(z);
    if (y < H - R) y -= vor; if (art === 'h' && y < R + 60) neu();
    Z.forEach((x, i) => { if (y - zh < R) neu(); y -= zh; if (art === 'l' && !i) s.z.push(`BT /F1 ${g} Tf ${R} ${y} Td (\\225) Tj ET`); s.z.push(`BT /F${fett ? 2 : 1} ${g} Tf ${R + ein} ${y} Td (${bytes(x)}) Tj ET`); if (/^https:\/\/[\x21-\x7e]+$/.test(url || '')) s.a.push([R, y - 3, R + weit(x, g, fett), y + g, url]); });
  }
  const O = ['<</Type/Catalog/Pages 2 0 R>>', '', '<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>', '<</Type/Font/Subtype/Type1/BaseFont/Helvetica-Bold/Encoding/WinAnsiEncoding>>', `<</Title(${bytes(glatt(titel))})>>`], K = [];
  for (const q of S) { const c = q.z.join('\n'); O.push(`<</Length ${c.length}>>\nstream\n${c}\nendstream`); const i = O.length; O.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${B} ${H}]/Resources<</Font<</F1 3 0 R/F2 4 0 R>>>>/Contents ${i} 0 R/Annots[${q.a.map(([a, b, c_, d, u]) => `<</Type/Annot/Subtype/Link/Border[0 0 0]/Rect[${[a, b, c_, d].map((v) => v.toFixed(1)).join(' ')}]/A<</S/URI/URI(${bytes(u)})>>>>`).join('')}]>>`); K.push(O.length); }
  O[1] = `<</Type/Pages/Count ${K.length}/Kids[${K.map((k) => `${k} 0 R`).join(' ')}]>>`;
  let t = '%PDF-1.4\n'; const wo = O.map((o, i) => { const p = t.length; t += `${i + 1} 0 obj\n${o}\nendobj\n`; return p; }), x = t.length;
  t += `xref\n0 ${O.length + 1}\n0000000000 65535 f \n${wo.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<</Size ${O.length + 1}/Root 1 0 R/Info 5 0 R>>\nstartxref\n${x}\n%%EOF`; return new Blob([t], { type: 'application/pdf' });
}
