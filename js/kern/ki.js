/* KI-Basis. Reihenfolge: zuerst Anbieter ohne Tageslimit (OVHcloud, ohne Konto direkt aus dem Browser),
   dann der eigene Cloudflare-Worker mit seiner Kette aus Gratis-Anbietern. Fällt einer aus, kommt automatisch der nächste. */
import { konto, token } from './konto.js';
import { wert } from './store.js';
import { heute } from './zeit.js';

export const WORKER = 'https://edu-ki.f9w85j9wgk.workers.dev/';
const OVH = 'https://oai.endpoints.kepler.ai.cloud.ovh.net/v1/';
const PRO_MIN = 2;                       // OVH erlaubt ohne Konto 2 Anfragen pro Minute und Modell
const MODELLE = {
  stark: ['Qwen3.5-397B-A17B', 'DeepSeek-V4.1-Flash-1017', 'gpt-oss-120b', 'Qwen3.8-27B', 'Qwen3.6-27B', 'qwen3.6-35b-a3b', 'nemotron3-omni-30b', 'Meta-Llama-3_3-70B-Instruct', 'gemma-4-26b-a4b', 'Mistral-Small-3.2-24B-Instruct-2506', 'Qwen2.5-VL-72B-Instruct', 'qwen3-vl-30b-a3b'],
  schnell: ['Qwen3.8-27B', 'gemma-4-26b-a4b', 'Mistral-Small-3.2-24B-Instruct-2506', 'qwen3.6-35b-a3b', 'qwen3-vl-30b-a3b', 'Qwen3.5-9B', 'nemotron3-omni-30b', 'Qwen2.5-VL-72B-Instruct', 'gpt-oss-20b', 'Meta-Llama-3_3-70B-Instruct', 'Qwen3.6-27B', 'gpt-oss-120b'],
  bild: ['Qwen3.5-397B-A17B', 'Qwen3.8-27B', 'Qwen2.5-VL-72B-Instruct', 'qwen3-vl-30b-a3b', 'gemma-4-26b-a4b', 'Mistral-Small-3.2-24B-Instruct-2506', 'nemotron3-omni-30b'],
};
export const schoen = (m = '') => m.replace(/^@cf\/[^/]+\//, '').replace(/^[^/]+\//, '').replace(/[-_](instruct|it|\d{4})(?=$|[-_:])/gi, '').replace(/:free$/, '').replace(/[-_]/g, ' ');

/* ---------- Zähler, damit man das Kontingent sieht ---------- */
const ZK = 'tagwerk.ki';
let z = { tag: '', n: {}, fehl: {} }; try { z = JSON.parse(localStorage.getItem(ZK)) || z; } catch {}
const zaehle = (wer, ok) => { if (z.tag !== heute()) z = { tag: heute(), n: {}, fehl: {} }; const o = ok ? z.n : z.fehl; o[wer] = (o[wer] || 0) + 1; try { localStorage.setItem(ZK, JSON.stringify(z)); } catch {} };
export const zaehler = () => (z.tag === heute() ? z : { tag: heute(), n: {}, fehl: {} });

/* Letzte Versuche, damit man in den Einstellungen sieht, woran es hakt */
export const protokoll = [];
const notiere = (wer, was) => { protokoll.unshift({ zeit: Date.now(), wer, was }); protokoll.length = Math.min(protokoll.length, 14); };

/* ---------- OVH ---------- */
const laeufe = new Map(), sperre = new Map(), ohneDenk = new Set(); let verfuegbar = null, geprueft = 0;
async function ovhModelle() {
  if (Date.now() - geprueft < 6 * 36e5) return; geprueft = Date.now();
  try { const j = await (await fetch(OVH + 'models', { signal: AbortSignal.timeout(8000) })).json(); verfuegbar = new Set(j.data.filter((m) => m.context_length > 0).map((m) => m.id)); } catch {}
}
const frei = (m) => (sperre.get(m) || 0) < Date.now() && (laeufe.get(m) || []).filter((t) => Date.now() - t < 61000).length < PRO_MIN && (!verfuegbar || verfuegbar.has(m));
export const ovhFrei = () => { const a = [...new Set(Object.values(MODELLE).flat())].filter((m) => !verfuegbar || verfuegbar.has(m)); return { frei: a.filter(frei).length, alle: a.length }; };

async function ovh(modell, verlauf, o) {
  const denk = /^(qwen3|gpt-oss|gemma-4|nemotron|deepseek)/i.test(modell) && !/-vl-/i.test(modell) && !ohneDenk.has(modell) ? { reasoning_effort: o.stufe === 'stark' || /gpt-oss/.test(modell) ? 'low' : 'none' } : {};
  laeufe.set(modell, [...(laeufe.get(modell) || []).filter((t) => Date.now() - t < 61000), Date.now()]);
  const strom = !!o.beiText, ctl = new AbortController(), ende = () => ctl.abort(); o.signal?.addEventListener('abort', ende); let wache = setTimeout(ende, 40000);
  try {
    const r = await fetch(OVH + 'chat/completions', { method: 'POST', signal: ctl.signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model: modell, messages: verlauf, max_tokens: (o.max || 3000) + (o.stufe === 'stark' ? 1500 : 0), temperature: o.warm ?? 0.4, stream: strom, ...denk }) });
    if (r.status === 400 && denk.reasoning_effort) { ohneDenk.add(modell); return await ovh(modell, verlauf, o); }
    if (!r.ok) { const grund = await r.text().catch(() => ''); sperre.set(modell, Date.now() + (r.status === 429 ? 62000 : r.status === 404 ? 864e5 : 3e5)); throw { status: r.status, voll: r.status === 429, grund: grund.slice(0, 160) }; }
    if (!strom) { clearTimeout(wache); wache = setTimeout(ende, 90000); const j = await r.json(); return j.choices?.[0]?.message?.content || ''; }
    const rd = r.body.getReader(), dec = new TextDecoder(); let t = '', rest = '';
    for (; ;) {
      const { done, value } = await rd.read(); if (done) break;
      clearTimeout(wache); wache = setTimeout(ende, 40000);
      rest += dec.decode(value, { stream: true }); const zl = rest.split('\n'); rest = zl.pop();
      for (const q of zl) { if (!q.startsWith('data:')) continue; const d = q.slice(5).trim(); if (d === '[DONE]') continue; try { const c = JSON.parse(d).choices?.[0]?.delta?.content; if (c) { t += c; const s = sauber(t); if (s) o.beiText(s); } } catch {} }
    }
    return t;
  } finally { clearTimeout(wache); o.signal?.removeEventListener('abort', ende); }
}

/* ---------- Eigener Worker ---------- */
export const worker = { stand: null, zeit: 0 };       // stand: { version, anbieter: [...], … } oder { version: 0 } wenn nicht erreichbar
let pr = null;
export async function workerStand(neu) {
  if (!neu && worker.stand && Date.now() - worker.zeit < 3e5) return worker.stand;
  return pr ??= (async () => {
    try { const j = await (await fetch(WORKER, { signal: AbortSignal.timeout(9000) })).json(); worker.stand = { version: j.version || 1, ...j }; } catch { worker.stand = worker.stand?.version ? worker.stand : { version: 0 }; }
    worker.zeit = Date.now(); pr = null; return worker.stand;
  })();
}
export async function workerRuf(pfad, body, o = {}) {
  if (!konto()) throw { code: 'login', msg: 'Melde dich an, um das zu nutzen.' };
  let r; try { r = await fetch(WORKER + pfad, { method: 'POST', signal: o.signal || AbortSignal.timeout(o.ms || 30000), headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (await token()) }, body: JSON.stringify(body) }); } catch (e) { throw e?.msg ? e : { code: 'offline', msg: 'Der Cloudflare-Worker war nicht erreichbar.' }; }
  if (o.roh && r.ok) return r;
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw { status: r.status, code: j.fehler, msg: j.text || { login: 'Melde dich neu an.', konto: 'Dein Konto ist im Worker nicht freigeschaltet (ERLAUBT).', limit: 'Dein Tageslimit im Worker ist erreicht.', voll: 'Das Tageskontingent ist aufgebraucht.', einrichten: 'Das ist im Worker noch nicht eingerichtet.', gross: 'Das ist zu groß.' }[j.fehler] || 'Der Dienst hat gerade nicht geantwortet.' };
  return j;
}

/* ---------- Fragen ---------- */
const sauber = (t) => t.replace(/<think>[\s\S]*?(<\/think>|$)/g, '').replace(/^\s+/, '');
const gleich = new Map();
export async function ki(frage, o = {}) {
  const verlauf = [...(o.system ? [{ role: 'system', content: o.system }] : []), ...(Array.isArray(frage) ? frage : [{ role: 'user', content: frage }])];
  if (o.bilder?.length) { const l = verlauf.at(-1); verlauf[verlauf.length - 1] = { role: 'user', content: [{ type: 'text', text: l.content }, ...o.bilder.slice(0, 4).map((url) => ({ type: 'image_url', image_url: { url } }))] }; }
  const stufe = o.bilder?.length ? 'bild' : o.stufe || 'schnell', key = !o.frisch && !o.bilder && JSON.stringify([stufe, verlauf]);
  if (key && gleich.has(key)) { const g = gleich.get(key); o.beiText?.(g.text); return g; }
  ovhModelle();
  const vorzug = wert('kiVorzug', 'auto'), ov = MODELLE[stufe].filter(frei), st = konto() ? await workerStand() : null;
  const wk = st?.version ? [{ art: 'worker' }] : [], od = ov.map((m) => ({ art: 'ovh', m }));
  const kette = vorzug === 'worker' ? [...wk, ...od] : vorzug === 'ovh' ? [...od, ...wk] : [...od.slice(0, 7), ...wk, ...od.slice(7)];
  let letzter = null;
  for (const k of kette) {
    if (o.signal?.aborted) throw { code: 'abgebrochen', msg: 'Abgebrochen.' };
    try {
      let a;
      if (k.art === 'ovh') a = { text: sauber(await ovh(k.m, verlauf, { ...o, stufe })), anbieter: 'OVHcloud', modell: schoen(k.m) };
      else if (st.version >= 2) { const j = await workerRuf('ki', { verlauf, stufe, max: o.max, warm: o.warm }, { signal: o.signal, ms: 100000 }); a = { text: sauber(j.text), anbieter: j.anbieter, modell: schoen(j.modell) }; } else { const j = await workerRuf('', { text: verlauf.map((v) => (typeof v.content === 'string' ? v.content : v.content[0].text)).join('\n\n'), bilder: o.bilder || [] }, { signal: o.signal, ms: 100000 }); a = { text: sauber(j.text), anbieter: 'Cloudflare', modell: 'gemma 4' }; }
      if (!a.text.trim()) throw { leer: true };
      if (o.pruefe && !o.pruefe(a.text)) throw { form: true };
      zaehle(a.anbieter, true); notiere(`${a.anbieter}, ${a.modell}`, 'geantwortet'); if (key) { gleich.set(key, a); if (gleich.size > 40) gleich.delete(gleich.keys().next().value); }
      o.beiText?.(a.text); return a;
    } catch (e) { if (o.signal?.aborted) throw { code: 'abgebrochen', msg: 'Abgebrochen.' }; letzter = e; notiere(k.art === 'ovh' ? `OVHcloud, ${schoen(k.m)}` : 'Worker', e?.voll ? 'gerade belegt' : e?.leer ? 'leere Antwort' : e?.form ? 'falsches Format' : e?.name === 'AbortError' ? 'zu langsam' : [e?.status, e?.grund || e?.msg || e?.message].filter(Boolean).join(' ') || 'nicht erreichbar'); zaehle(k.art === 'ovh' ? 'OVHcloud' : 'Worker', false); }
  }
  throw { code: 'ki', msg: navigator.onLine === false ? 'Du bist offline. Die KI braucht Internet.' : !kette.length ? 'Alle freien KI-Plätze sind für etwa eine Minute belegt. Versuch es gleich noch einmal.' : letzter?.form ? 'Die KI hat nicht im richtigen Format geantwortet. Versuch es noch einmal.' : konto() ? 'Gerade hat keine KI geantwortet. Versuch es in einer Minute noch einmal.' : 'Gerade hat keine KI geantwortet. Mit einer Anmeldung stehen mehr Anbieter bereit.' };
}
export function alsJson(t) {
  const roh = t.replace(/```(?:json)?/g, '');
  for (const [a, b] of [['{', '}'], ['[', ']']].sort((x, y) => (roh.indexOf(x[0]) + 1 || 1e9) - (roh.indexOf(y[0]) + 1 || 1e9))) {
    const i = roh.indexOf(a), j = roh.lastIndexOf(b); if (i < 0 || j < i) continue;
    const s = roh.slice(i, j + 1);
    for (const v of [s, s.replace(/,\s*([}\]])/g, '$1'), s.replace(/[“”„]/g, '"')]) try { return JSON.parse(v); } catch {}
  }
  return null;
}
export async function kiJson(frage, o = {}) { const a = await ki(frage + '\n\nAntworte nur mit gültigem JSON, ohne Text davor oder danach.', { ...o, warm: o.warm ?? 0.2, pruefe: (t) => { const j = alsJson(t); return j && (!o.form || o.form(j)); } }); return { ...a, json: alsJson(a.text) }; }

/* Sprache zu Text (Whisper bei OVH, ohne Konto) */
export async function diktat(blob) {
  const f = new FormData(); f.append('file', blob, 'aufnahme.' + (blob.type.includes('mp4') ? 'mp4' : 'webm')); f.append('model', 'whisper-large-v3'); f.append('language', 'de');
  const r = await fetch(OVH + 'audio/transcriptions', { method: 'POST', body: f, signal: AbortSignal.timeout(60000) }).catch(() => null);
  if (!r?.ok && konto() && (await workerStand())?.version >= 2) { const b = new Uint8Array(await blob.arrayBuffer()); let t = ''; for (let i = 0; i < b.length; i += 32768) t += String.fromCharCode(...b.subarray(i, i + 32768)); const j = await workerRuf('hoer', { ton: btoa(t) }, { ms: 60000 }).catch(() => null); if (j?.text) { zaehle('Cloudflare', true); return j.text; } }
  if (!r?.ok) throw { msg: 'Die Spracherkennung war gerade nicht erreichbar.' };
  zaehle('OVHcloud', true); return ((await r.json()).text || '').trim();
}
export function vorlesen(t, sprache = 'de-DE', tempo = 1) { if (!('speechSynthesis' in window)) return; speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t.replace(/[*#`|]/g, '')); u.lang = sprache; u.rate = tempo; const v = speechSynthesis.getVoices().find((x) => x.lang.replace('_', '-') === sprache); if (v) u.voice = v; speechSynthesis.speak(u); }
