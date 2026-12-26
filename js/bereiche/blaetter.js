/* Noten finden: Suche bei IMSLP, freie PDFs von Mutopia und Wikimedia Commons, eigene Notenmappe mit Anzeige */
import { html, Icon, Knopf, Karte, Leer, Feld, Wahl, Sicher, dialog, toast, cx, pl, zahl, waehlen, speichern, useState, useEffect, useRef } from '../kern/ui.js';
import { liste, hole, setze, aendere, uid, cacheHole, cacheSetze } from '../kern/store.js';
import { entferne, useAuswahl, AuswahlKnopf, AuswahlLeiste } from '../kern/weg.js';
import { konto } from '../kern/konto.js';
import { workerStand, workerRuf } from '../kern/ki.js';
import { wach } from '../kern/stoppuhr.js';

const IM = 'https://imslp.org/', MU = 'https://www.mutopiaproject.org/', SYNC = 680000, MAX = 4e7;
const rein = (t) => String(t || '').replace(/\s+/g, ' ').trim();
const holen = async (url, als) => (als === 'json' ? workerRuf('hole', { url, als }, { ms: 25000 }) : (await workerRuf('hole', { url, als: 'text' }, { ms: 25000 })).text);
/* IMSLP beantwortet Abfragen aus fremden Seiten nur als Skript (JSONP von MediaWiki). Damit so ein Skript nie an deine Daten kommt,
   läuft es in einem abgeschotteten Rahmen mit eigener Herkunft und schickt nur das Ergebnis heraus */
const direkt = (url) => new Promise((ok, nein) => {
  const f = document.createElement('iframe'), weg = () => { clearTimeout(w); removeEventListener('message', h); f.remove(); }, h = (e) => { if (e.source !== f.contentWindow) return; weg(); e.data?.j && typeof e.data.j === 'object' ? ok(e.data.j) : nein({ msg: 'IMSLP antwortet gerade nicht.' }); }, w = setTimeout(() => { weg(); nein({ msg: 'IMSLP antwortet gerade nicht.' }); }, 20000);
  f.sandbox = 'allow-scripts'; f.hidden = true; f.title = 'Abfrage bei IMSLP'; addEventListener('message', h);
  f.srcdoc = `<script>fertig=(j)=>parent.postMessage({j},'*')</${''}script><script src="${`${url}&callback=fertig`.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}" onerror="parent.postMessage({},'*')"></${''}script>`; document.body.append(f);
});
/* Zuerst direkt aus dem Browser, das geht ohne Anmeldung. Klappt das nicht, über den eigenen Worker */
const gemerkt = new Map(); let frei = 0;          // IMSLP bittet um zwei Sekunden Abstand zwischen Abfragen
async function imslp(frage, feld) {
  const url = `${IM}api.php?${frage}&uselang=de&format=json`; if (gemerkt.has(url)) return gemerkt.get(url); let j = null, f; const jetzt = Date.now(), dran = Math.max(jetzt, frei); frei = dran + 2000; if (dran > jetzt) await new Promise((r) => setTimeout(r, dran - jetzt));
  try { j = await direkt(url); } catch (e) { f = e; if (konto() && (await workerStand())?.version >= 6) j = await holen(url, 'json').catch(() => null); }
  if (!j?.[feld]) throw f || { msg: j?.error ? 'Dieses Werk gibt es bei IMSLP nicht mehr.' : 'IMSLP antwortet gerade nicht.' }; gemerkt.set(url, j[feld]); if (gemerkt.size > 30) gemerkt.delete(gemerkt.keys().next().value); return j[feld];
}

/* ---------- Suche ---------- */
/* „Nocturne in C-sharp minor, B.49 (Chopin, Frédéric)“ -> Titel und Komponist */
export function werkName(s) { const m = String(s).match(/^(.*) \(([^,()]+(?:\([^()]*\))?[^,()]*, .+)\)$/); return m ? { id: s, t: m[1], wer: m[2].split(', ').reverse().join(' ') } : null; }
/* Mit Sternchen findet „Nocturne“ auch „Nocturnes, Op.9“. Vorne steht, was am besten zur ganzen Eingabe passt */
const zahlen = (t) => t.replace(/\b(?:kv|k\.\s?v\.?)\s*\.?\s*(?=\d)/gi, 'K.').replace(/\bop(?:us)?\.?\s*(?=\d)/gi, 'Op.').replace(/\bn[ro]\.?\s*(?=\d)/gi, 'No.');          // so schreibt IMSLP Werkzahlen
export async function imslpSuche(q, ganz = q) {
  const s = rein(zahlen(q).replace(/["*]/g, ' ')).split(' ').map((w) => (/^\p{L}{4,}$/u.test(w) ? w + '*' : w)).join(' '), W = einfach(zahlen(ganz)).split(' ').filter((w) => w && !/^(op|no|k|in)$/.test(w)), da = (t) => W.reduce((n, w) => n + (!(w.length > 3 ? t.includes(w) : ` ${t} `.includes(` ${w} `)) ? 0 : /\d/.test(w) ? 2 : 1), 0);
  const j = await imslp(`action=query&list=search&srsearch=${encodeURIComponent(s)}&srlimit=50`, 'query');
  return (j.search || []).filter((x) => !/^\s*#(<[^>]+>)?REDIRECT/i.test(x.snippet || '')).map((x) => werkName(x.title)).filter(Boolean).map((x, i) => [x, da(einfach(x.id)), i]).sort((a, b) => b[1] - a[1] || a[2] - b[2]).map((x) => x[0]).slice(0, 20);
}
/* Alle PDF-Ausgaben eines Werks aus der Werkseite. Der dritte Teil der Kennzeichnung (USA/Kanada/EU) sagt, ob die Datei in der EU noch geschützt ist */
const RECHT = /copyright|urheberrecht/i;           // IMSLP beschriftet je nach Sprache deutsch oder englisch
export function imslpLesen(h) {
  const d = new DOMParser().parseFromString(h, 'text/html'), aus = []; let kopf = '';
  for (const e of d.querySelectorAll('h2, h3, h4, h5, .we')) {
    if (!e.classList.contains('we')) { kopf = rein(e.textContent); continue; }
    const I = {}; for (const r of e.querySelectorAll('[class*=we_edition_info] tr')) { const th = r.querySelector(':scope > th'), td = r.querySelector(':scope > td'); if (th && td) { td.querySelectorAll('.noanon, script').forEach((x) => x.remove()); I[rein(th.textContent)] ??= rein(td.textContent); } }
    const w = (r) => Object.entries(I).find(([k]) => r.test(k))?.[1] || '', D = [];
    for (const f of e.querySelectorAll('[id^=IMSLP]')) {
      const a = f.querySelector('a[href*="ImagefromIndex/"]'), id = a?.getAttribute('href').match(/ImagefromIndex\/(\d+)/)?.[1]; if (!id || /we_audio/.test(f.className) || !/\.pdf/i.test(f.querySelector('.we_file_info2 a')?.getAttribute('href') || '.pdf')) continue;
      const t = rein(f.querySelector('.we_file_info2')?.textContent), g = t.match(/([\d.]+)\s*MB/), s = t.match(/(\d+)\s*(?:pp?\.|Seiten?|S\.)/), k = rein(f.querySelector('a[href*="IMSLPEditCTag"]')?.textContent).split('/');
      D.push({ id, t: rein(a.textContent) || 'Noten', mb: g ? +g[1] : 0, s: s ? +s[1] : 0, eu: /^N/.test(k[2] || '') || /non-pd eu/i.test(t + w(RECHT)) });
    }
    if (D.length) aus.push({ kopf, verlag: w(/^(pub|verlag)/i).replace(/\s*URTEXT EDITION.*$/s, ' Urtext-Ausgabe, laut IMSLP in der EU meist höchstens 25 Jahre ab Erscheinen geschützt'), hrsg: w(/editor|herausgeber/i), bearb: w(/arrang|bearbeiter/i), recht: w(RECHT), d: D });
  }
  return aus;
}
const imslpWerk = async (titel) => imslpLesen((await imslp(`action=parse&prop=text&page=${encodeURIComponent(titel)}`, 'parse')).text?.['*'] || '');
export function mutopiaLesen(h) {
  const d = new DOMParser().parseFromString(h, 'text/html'), o = [];
  for (const a of d.querySelectorAll('a[href$="-a4.pdf"]')) {
    const T = a.closest('table'), Z = [...(T?.querySelectorAll('td') || [])].filter((x) => !x.querySelector('td')).map((x) => rein(x.textContent)).filter(Boolean), f = (r) => Z.find((x) => r.test(x)) || '', url = new URL(a.getAttribute('href'), MU + 'cgibin/').href.replace(/^http:/, 'https:'); if (!url.startsWith(MU + 'ftp/')) continue;
    o.push({ q: 'Mutopia', url, t: Z[0] || 'Noten', wer: f(/^by /i).replace(/^by /i, '').replace(/\s*\(.*\)$/, ''), x: [f(/^for /i).replace(/^for /i, 'für '), f(/^(op\.?|bwv|kv?\b|woo|hwv|d\. ?\d)/i)].filter(Boolean).join(', '), recht: f(/creative commons|public domain/i) });
  }
  return o;
}
const mutopia = async (q) => mutopiaLesen(await holen(`${MU}cgibin/make-table.cgi?searchingfor=${encodeURIComponent(q)}`)).slice(0, 12);
/* Commons enthält auch Bücher: nur Dateien, deren Name zur Suche passt und die nicht zu dick sind */
export function commonsLesen(j, q) {
  const W = einfach(q).split(' ').filter((w) => w.length > 2);
  return Object.values(j.query?.pages || {}).sort((a, b) => a.index - b.index).map((p) => { const i = p.imageinfo?.[0] || {}; return { q: 'Wikimedia Commons', url: i.url, t: p.title.replace(/^(File|Datei):/, '').replace(/\.pdf$/i, '').replace(/_/g, ' '), wer: '', gr: i.size, s: i.pagecount, recht: i.extmetadata?.LicenseShortName?.value || '' }; })
    .filter((x) => x.url && x.gr < MAX && !(x.s > 60) && W.filter((w) => einfach(x.t).includes(w)).length >= Math.max(1, Math.ceil(W.length * 0.6))).map((x) => ({ ...x, x: [x.s && pl(x.s, 'Seite', 'Seiten'), `${zahl(x.gr / 1e6, 1)} MB`].filter(Boolean).join(', ') }));
}
const einfach = (t) => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
async function commons(q) {
  const r = await fetch(`https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(q + ' filemime:application/pdf')}&gsrnamespace=6&gsrlimit=20&prop=imageinfo&iiprop=url|size|extmetadata&iiextmetadatafilter=LicenseShortName&format=json&origin=*`, { signal: AbortSignal.timeout(15000) }); if (!r.ok) throw 0; const j = await r.json(); if (j.error) throw 0; return commonsLesen(j, q);
}

/* ---------- Mappe: kleine PDFs wandern mit ins Konto, große bleiben auf dem Gerät ---------- */
const zu64 = (b) => { let z = ''; for (let i = 0; i < b.length; i += 32768) z += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(z); };
const istPdf = (b) => String.fromCharCode(...b.subarray(0, 1024)).includes('%PDF-');
async function laden(x) { let r; if (x.q === 'Mutopia') r = await workerRuf('hole', { url: x.url, als: 'pdf' }, { roh: true, ms: 60000 }); else { try { r = await fetch(x.url, { signal: AbortSignal.timeout(90000) }); } catch { throw { msg: 'Die Datei war nicht erreichbar.' }; } if (!r.ok) throw { msg: 'Die Datei war nicht erreichbar.' }; } const b = new Uint8Array(await r.arrayBuffer()); if (!istPdf(b)) throw { msg: 'Unter der Adresse liegt kein PDF.' }; return b; }
export async function ablegen(b, m) {
  const o = { t: m.t, wer: m.wer || '', stueck: m.stueck || '', q: m.q, url: m.url || '', recht: m.recht || '', gr: b.length };
  if (b.length < SYNC) o.datei = setze('dateien', { n: m.t, typ: 'pdf', d: zu64(b) }).id; else { o.id = uid(); await cacheSetze('blatt:' + o.id, b); if (!(await cacheHole('blatt:' + o.id))) throw { msg: 'Auf diesem Gerät ist kein Platz für das PDF.' }; }
  return setze('blaetter', o);
}
/* Die Datei zu einem Blatt, null, wenn sie nur auf einem anderen Gerät liegt */
export const bytes = async (x) => { if (x.datei) { const d = hole('dateien', x.datei)?.d; return d ? Uint8Array.from(atob(d), (c) => c.charCodeAt(0)) : null; } const b = await cacheHole('blatt:' + x.id); return b ? new Uint8Array(b) : null; };
const dname = (t) => `${String(t).replace(/[^\p{L}\p{N} ._-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Noten'}.pdf`;

/* Zeichnet nur die Seiten, die gerade zu sehen sind. So reicht der Speicher auch auf dem Handy */
function Seiten({ b }) {
  const r = useRef(), [f, sf] = useState('');
  useEffect(() => {
    let da = true, D, io; wach(true);
    (async () => {
      const p = await import('../lib/pdf.mjs'); p.GlobalWorkerOptions.workerSrc = new URL('../lib/pdf.worker.mjs', import.meta.url).href; D = await p.getDocument({ data: b.slice(), isEvalSupported: false }).promise; if (!da) return D.destroy();
      const v1 = (await D.getPage(1)).getViewport({ scale: 1 }), auf = new Map();
      io = new IntersectionObserver((E) => E.forEach(async (e) => { const n = +e.target.dataset.n; if (!e.isIntersecting) { auf.get(n)?.cancel?.(); auf.delete(n); e.target.replaceChildren(); return; } if (auf.has(n)) return; auf.set(n, {}); try { const s = await D.getPage(n), v0 = s.getViewport({ scale: 1 }), v = s.getViewport({ scale: (e.target.clientWidth / v0.width) * Math.min(2, devicePixelRatio || 1) }), c = document.createElement('canvas'); c.width = v.width; c.height = v.height; e.target.style.aspectRatio = `${v0.width}/${v0.height}`; if (!auf.has(n)) return; const t = s.render({ canvasContext: c.getContext('2d'), viewport: v }); auf.set(n, t); await t.promise; if (auf.has(n)) e.target.replaceChildren(c); } catch {} }), { root: r.current.closest('dialog'), rootMargin: '600px' });
      for (let n = 1; n <= D.numPages; n++) { const e = document.createElement('div'); e.className = 'nseite'; e.dataset.n = n; e.setAttribute('role', 'img'); e.setAttribute('aria-label', `Seite ${n} von ${D.numPages}`); e.style.aspectRatio = `${v1.width}/${v1.height}`; r.current.append(e); io.observe(e); }
    })().catch(() => da && sf('Das PDF ließ sich nicht anzeigen. Herunterladen geht trotzdem.'));
    return () => { da = false; io?.disconnect(); D?.destroy(); wach(false); };
  }, [b]);
  return html`${f && html`<p class="rot">${f}</p>`}<div class="nseiten" ref=${r}></div>`;
}
/* x: Eintrag der Mappe oder Treffer aus der Suche (dann wird erst geladen) */
export const blattZeigen = (x) => dialog(x.t, Blatt, { class: 'breitf musik', p: { x } });
function Blatt({ x: x0, zu }) {
  const [x, sx] = useState(x0), [b, sb] = useState(null), [f, sf] = useState(''), [st, ss] = useState(x0.stueck || ''), da = !!hole('blaetter', x.id || ''), S = liste('stuecke');
  const hol = async () => { sf(''); try { const y = da ? await bytes(x) : null; if (y) return sb(y); if (x.url && x.q !== 'IMSLP') { const n = await laden(x); if (da && !x.datei) await cacheSetze('blatt:' + x.id, n); return sb(n); } sf('Dieses PDF liegt nur auf dem Gerät, auf dem du es eingelegt hast.'); } catch (e) { sf(e?.msg || 'Das hat nicht geklappt.'); } };
  useEffect(() => { hol(); }, []);
  const digital = async () => { try { const y = da ? hole('blaetter', x.id) : await ablegen(b, { ...x, stueck: st }), m = await import('./erfassen.js'); zu(); m.blattLesen(y, b); } catch (e) { toast(e?.msg || 'Das hat nicht geklappt.', { art: 'warn' }); } };
  const stueck = (v) => { if (v === '+') v = setze('stuecke', { t: x.t, wer: x.wer || '', status: 'arbeit', tempo: '', zielTempo: '', stellen: [], ziel: '', notiz: '', link: '' }).id; ss(v); if (da) aendere('blaetter', x.id, { stueck: v }); };
  return html`<p class="leise">${[x.wer, x.q, x.recht].filter(Boolean).join(', ')}</p><div class="reihe">${!da && html`<${Knopf} art="haupt-k" i="plus" disabled=${!b} onClick=${async () => { try { sx(await ablegen(b, { ...x, stueck: st })); toast(st ? `Bei „${hole('stuecke', st)?.t}“ abgelegt` : 'In deiner Notenmappe'); } catch (e) { toast(e?.msg || 'Das hat nicht geklappt.', { art: 'warn' }); } }}>${st ? 'Zum Stück hinzufügen' : 'In die Mappe'}<//>`}<${Knopf} art=${da ? 'haupt-k' : ''} i="scan-text" disabled=${!b} onClick=${digital}>Digital einlesen<//><${Knopf} i="download" disabled=${!b} onClick=${() => speichern(dname(x.t), b, 'application/pdf')}>Herunterladen<//>${da && html`<${Sicher} art="still" tun=${() => { entferne([['blaetter', x.id]], 'PDF'); zu(); }}>Löschen<//>`}</div>
    <${Feld} name="Gehört zu"><${Wahl} value=${st} onChange=${(e) => stueck(e.target.value)} optionen=${[['', 'Keinem Stück'], ...S.map((s) => [s.id, s.t]), ['+', 'Als neues Stück anlegen']]} /><//>
    ${b ? html`<${Seiten} b=${b} />` : f ? html`<p class="rot">${f}</p>${x.url && x.q !== 'IMSLP' && html`<${Knopf} onClick=${hol}>Noch einmal<//>`}` : html`<p class="leise" role="status">Lädt das PDF …</p>`}`;
}
export async function einlegen(m = {}) {
  const l = await waehlen('application/pdf,.pdf', !m.t); let n = 0, e;
  for (const f of l) try { if (f.size > MAX) throw { msg: `„${f.name}“ ist größer als 40 MB.` }; const b = new Uint8Array(await f.arrayBuffer()); if (!istPdf(b)) throw { msg: `„${f.name}“ ist kein PDF.` }; e = await ablegen(b, { t: m.t || f.name.replace(/\.pdf$/i, '').replace(/_/g, ' '), wer: m.wer, stueck: m.stueck, q: m.q || 'Eigene Datei' }); n++; } catch (x) { toast(x?.msg || 'Das PDF ließ sich nicht lesen.', { art: 'warn', ms: 6000 }); }
  if (n) toast(`${pl(n, 'PDF', 'PDFs')} ${m.stueck ? `bei „${hole('stuecke', m.stueck)?.t}“ abgelegt` : 'in der Mappe'}`); return n === 1 ? e : null;
}

/* ---------- Ein Werk bei IMSLP ---------- */
function Werk({ x, zu, fuer }) {
  const [l, sl] = useState(null), [f, sf] = useState(''), [offen, so] = useState(null), [alle, sa] = useState(false), seite = IM + 'wiki/' + encodeURIComponent(x.id.replace(/ /g, '_')).replace(/%2C/g, ',');
  useEffect(() => { imslpWerk(x.id).then(sl).catch((e) => sf(e?.msg || 'IMSLP antwortet gerade nicht.')); }, []);
  const ein = async () => { const e = await einlegen({ t: x.t, wer: x.wer, q: 'IMSLP', stueck: fuer }); if (e) { zu(); blattZeigen(e); } }, n = l?.reduce((a, g) => a + g.d.length, 0) || 0;
  return html`<p class="leise">${x.wer}</p>${offen && html`<div class="kikasten" role="status"><b>„${offen}“ ist im neuen Fenster offen</b><ol class="text"><li>Lies dort den Hinweis zum Urheberrecht und bestätige ihn.</li><li>Warte, bis der Link zum Herunterladen erscheint. Fragt IMSLP nach einer Prüfung, mach sie dort.</li><li>Sichere das PDF. Auf iPhone und iPad: Teilen, dann „In Dateien sichern“.</li><li>Komm zurück und leg es hier ein.</li></ol><${Knopf} art="haupt-k" i="upload" onClick=${ein}>PDF einlegen<//></div>`}
    ${f && html`<p class="rot">${f}</p><p><a href=${seite} target="_blank" rel="noopener">Werk bei IMSLP öffnen</a></p>`}${!l && !f && html`<p class="leise" role="status">Lädt die Ausgaben …</p>`}${l && !n && html`<p>Zu diesem Werk gibt es bei IMSLP keine PDF-Noten.</p>`}
    ${l?.slice(0, alle ? 400 : 12).map((g, i) => html`${g.kopf && g.kopf !== l[i - 1]?.kopf && html`<h4>${g.kopf}</h4>`}<div class="ausgabe"><small>${[g.verlag, g.hrsg && `Herausgeber: ${g.hrsg}`, g.bearb && `Bearbeitung: ${g.bearb}`, g.recht].filter(Boolean).join(' · ')}</small>${g.d.map((d) => html`<div class="zeile" key=${d.id}><div><b>${d.t}</b><small>${[d.s && pl(d.s, 'Seite', 'Seiten'), d.mb && `${zahl(d.mb, 1)} MB`].filter(Boolean).join(', ')}</small></div>${d.eu ? html`<span class="chip">in der EU geschützt</span>` : html`<a class="knopf klein" href=${`${IM}wiki/Special:ImagefromIndex/${d.id}`} target="_blank" rel="noopener" onClick=${() => so(d.t)}><${Icon} n="download" g=${18} /><span>PDF holen</span></a>`}</div>`)}</div>`)}
    ${l?.length > 12 && !alle && html`<${Knopf} art="still" onClick=${() => sa(true)}>Alle ${n} PDFs zeigen<//>`}${n > 0 && !offen && html`<p class="leise klein">IMSLP gibt Dateien nur auf der eigenen Seite heraus, nach einem Hinweis zum Urheberrecht. Deshalb öffnet sich kurz ein neues Fenster. <button type="button" class="link" onClick=${ein}>PDF schon geladen? Einlegen</button></p>`}`;
}

/* ---------- Seite ---------- */
let merk = { q: '', e: null, fuer: '' };          // fuer: Stück, zu dem die gefundenen Noten gehören
const suchtext = (s) => `${(s.wer || '').trim().split(' ').at(-1)} ${s.t}`.trim();
/* Ohne Tonart, Opus und Nummer, falls die genaue Suche nichts findet */
const knapp = (t) => rein(t.replace(/\b(op|opus|nr|no|bwv|kv|k|d|woo|hwv)\b\.?\s*\d+[a-z]?/gi, ' ').replace(/\b(in\s+)?[a-h](is|es|s)?[- ](dur|moll)\b/gi, ' ').replace(/[„“"(),]/g, ' '));
/* Deutsche Gattungen heißen bei IMSLP meist englisch */
const EN = { klaviersonate: 'piano sonata', sonate: 'sonata', klavierkonzert: 'piano concerto', konzert: 'concerto', walzer: 'waltz', präludium: 'prelude', präludien: 'preludes', fuge: 'fugue', etüde: 'etude', etüden: 'etudes', klavierstück: 'piano piece', klavierstücke: 'piano pieces', sinfonie: 'symphony', variationen: 'variations', ungarische: 'hungarian', ungarischer: 'hungarian', tanz: 'dance', tänze: 'dances' };
export const englisch = (t) => rein(t.split(' ').map((w) => EN[w.toLowerCase()] || w).join(' '));
/* Zweiter Versuch ohne Werkzahl, dann mit englischen Gattungen. Beides ergänzt die ersten Treffer */
async function mehr(l, t, k, en) {
  if (!l.length && k !== t) l = await imslpSuche(k, t);
  if (en !== k && l.length < 8) { const da = new Set(l.map((x) => x.id)); l = [...l, ...(await imslpSuche(en, englisch(t)).catch(() => [])).filter((x) => !da.has(x.id))].slice(0, 20); } return l;
}
export const notenSuche = (s) => { merk = { q: suchtext(s), e: null, los: 1, fuer: s.id || '' }; globalThis.tagwerk.gehe('musik', 'blaetter'); };
export const BlattZeile = ({ x, zu, w }) => html`<button type="button" class=${cx('zeile', w?.k(x.id))} key=${x.id || x.url} aria-pressed=${w?.an ? w.da(x.id) : undefined} onClick=${() => (w?.an ? w.tippe(x.id) : blattZeigen(x))}><${Icon} n="file-text" /><div><b>${x.t}</b><small>${[zu && zu !== x.t ? `zu „${zu}“` : x.wer, x.x, x.gr && !x.x && `${zahl(Math.max(0.1, x.gr / 1e6), 1)} MB`, x.q].filter(Boolean).join(', ')}</small></div>${!w?.an && html`<${Icon} n="chevron-right" g=${18} />`}</button>`;
export default function Blaetter() {
  const w = useAuswahl();
  const [q, s] = useState(merk.q), [e, se] = useState(merk.e), [l, sl] = useState(false), nr = useRef(0), [fuer, sfu] = useState(hole('stuecke', merk.fuer) ? merk.fuer : ''), fs = hole('stuecke', fuer), setz = (id) => { merk.fuer = id; sfu(id); }, M = liste('blaetter').sort((a, b) => b.u - a.u), S = liste('stuecke').filter((x) => x.status !== 'fertig').slice(0, 6);
  const los = async (t) => {
    t = rein(t); if (!t) return; const n = ++nr.current; s(t); sl(true); se(null); const st = konto() ? await workerStand() : null, neu = st?.version >= 6, warum = neu ? '' : !konto() ? 'Melde dich an, dann sucht die Seite auch bei Mutopia.' : 'Für Mutopia braucht die Seite deinen Worker. Prüfe die Verbindungen in den Einstellungen.';
    const [i, m, c] = await Promise.allSettled([imslpSuche(t), neu ? mutopia(t) : null, commons(t)]), k = knapp(t), en = englisch(k), o = { q: t, warum, i: i.value, m: m.value || [], c: c.value || [], fi: i.status === 'rejected' ? i.reason?.msg || 'IMSLP antwortet gerade nicht.' : '', fc: c.status === 'rejected' }; if (n !== nr.current) return;
    if (k && (k !== t || (en !== k && o.i))) { const [i2, m2, c2] = await Promise.allSettled([o.i && o.i.length < (en === k ? 1 : 8) ? mehr(o.i, t, k, en) : null, neu && !o.m.length ? mutopia(k) : null, !o.c.length ? commons(k) : null]); if (n !== nr.current) return; if (i2.value) o.i = i2.value; if (m2.value) o.m = m2.value; if (c2.value) { o.c = c2.value; o.fc = false; } }
    merk = { ...merk, q: t, e: o }; se(o); sl(false);
  };
  useEffect(() => { if (merk.los) { merk.los = 0; los(merk.q); } }, []); const F = e ? [...e.m, ...e.c] : [], web = `${IM}index.php?title=Special%3ASearch&search=${encodeURIComponent(e?.q || q)}`;
  return html`<div class="raster"><${Karte} titel="Noten suchen" i="search" class="voll">${fs && html`<div class="kikasten reihe zw"><span style="flex:1">Was du hier hinzufügst, kommt zu <b>„${fs.t}“</b>.</span><${Knopf} art="klein" onClick=${() => globalThis.tagwerk.stueck?.(fs)}>Zum Stück<//><${Knopf} art="nur klein still" i="x" aria-label="Nicht zuordnen" onClick=${() => setz('')} /></div>`}<form class="reihe eng" onSubmit=${(x) => { x.preventDefault(); los(q); }}><input type="search" aria-label="Komponist und Titel" placeholder="z. B. Chopin Nocturne" value=${q} onInput=${(x) => s(x.target.value)} /><button class="knopf haupt-k" disabled=${l || !q.trim()}>Suchen</button></form>${S.length > 0 && html`<div class="reihe">${S.map((x) => html`<button type="button" class="chip" key=${x.id} aria-pressed=${fuer === x.id} onClick=${() => { setz(x.id); los(suchtext(x)); }}>${x.t}</button>`)}</div>`}<p class="leise klein">Am besten klappt der Nachname mit dem englischen oder originalen Titel. Frei sind vor allem Noten, deren Komponist seit über 70 Jahren tot ist. Aktuelle Popsongs gibt es hier nicht.</p>${l && html`<p role="status">Sucht …</p>`}<//>
    ${e && html`<${Karte} titel="Sofort als PDF" i="download"><p class="leise klein">Öffnet sich direkt hier, von Mutopia und Wikimedia Commons.</p><div class="liste">${F.map((x) => html`<${BlattZeile} x=${{ ...x, stueck: fuer }} key=${x.url} />`)}</div>${e.warum && html`<p class="leise klein">${e.warum}</p>`}${!F.length && html`<p class="leise">${e.fc ? 'Wikimedia Commons antwortet gerade nicht.' : 'Hier ist nichts dabei. Schau bei IMSLP.'}</p>`}<//>
      <${Karte} titel="IMSLP" i="music">${e.i?.length > 0 && html`<p class="leise klein">Die größte Sammlung. Wähle ein Werk, dann siehst du alle Ausgaben.</p><div class="liste">${e.i.map((x) => html`<button type="button" class="zeile" key=${x.id} onClick=${() => dialog(x.t, Werk, { class: 'breitf musik', p: { x, fuer } })}><div><b>${x.t}</b><small>${x.wer}</small></div><${Icon} n="chevron-right" g=${18} /></button>`)}</div>`}${(e.fi || !e.i?.length) && html`<p class="leise">${e.fi || 'Kein Werk gefunden. Versuch den originalen Titel.'}</p><p><a href=${web} target="_blank" rel="noopener">Bei IMSLP selbst suchen</a></p>`}<//>`}
    <${Karte} titel="Notenmappe" i="layers" rechts=${html`<div class="reihe eng">${M.length > 0 && html`<${AuswahlKnopf} w=${w} />`}<${Knopf} art="klein" i="upload" onClick=${async () => { const x = await einlegen({ stueck: fuer }); if (x) blattZeigen(x); }}>PDF einlegen<//></div>`}><div class="liste">${M.map((x) => html`<${BlattZeile} x=${x} zu=${hole('stuecke', x.stueck)?.t} w=${w} />`)}</div>${!M.length && html`<${Leer} i="file-text">Leg hier deine Noten ab. Du kannst sie beim Üben öffnen, auch ohne Internet.<//>`}<p class="leise klein">PDFs bis etwa 0,7 MB sind mit Konto auf allen Geräten da, größere nur auf diesem.</p><//></div><${AuswahlLeiste} w=${w} ids=${M.map((x) => x.id)} name=${(n) => pl(n, 'PDF', 'PDFs')} tun=${(ids) => entferne(ids.map((id) => ['blaetter', id]), pl(ids.length, 'PDF', 'PDFs'))} />`;
}
