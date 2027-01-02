/* KI-Basis. Kurze Fragen (bis 1000 Zeichen) beantwortet OVHcloud ohne Konto direkt aus dem Browser, 2 pro Minute.
   Alles andere geht an den eigenen Cloudflare-Worker mit seiner Kette aus Anbietern. Fällt einer aus, kommt der nächste.
   Ist im Worker ein Schlüssel für Claude hinterlegt, antwortet Claude überall zuerst. */
import { konto, token } from './konto.js';
import { wert } from './store.js';

export const WORKER = 'https://edu-ki.f9w85j9wgk.workers.dev/';
const OVH = 'https://oai.endpoints.kepler.ai.cloud.ovh.net/v1/';
const OVHM = 'Qwen3.8-27B', OVHMAX = 1000, PRO_MIN = 2;      // Grenzen ohne Konto, gemessen am 25.12.2026. Andere Modelle erlauben dort nur 1 Anfrage pro Woche
export const schoen = (m = '') => (/^claude-/.test(m) ? m.replace(/^claude-(\w+)-(\d+)-(\d+).*$/, (_, a, b, c) => `${a[0].toUpperCase() + a.slice(1)} ${b}.${c}`) : m).replace(/^@cf\/[^/]+\//, '').replace(/^[^/]+\//, '').replace(/[-_](instruct|it|\d{4})(?=$|[-_:])/gi, '').replace(/:free$/, '').replace(/[-_]/g, ' ');

/* ---------- Zähler, damit man das Kontingent sieht. Der Tag beginnt wie bei Cloudflare um 00:00 UTC ---------- */
export const NEURONS = 10000;                                  // schenkt Cloudflare jedem Konto am Tag
const ZK = 'tagwerk.ki', utc = () => new Date().toISOString().slice(0, 10), leer = () => ({ tag: utc(), n: {}, fehl: {}, neu: 0, rest: {} });
let z = null; try { z = JSON.parse(localStorage.getItem(ZK)); } catch {}
/* n: Antworten je Anbieter, neu: geschätzte Neurons dieses Geräts, rest: freie Anfragen je Modell bei Groq [frei, von] */
export const zaehler = () => (z = z?.tag === utc() ? { ...leer(), ...z } : leer());
const zaehle = (wer, ok, neu = 0, rest) => { const x = zaehler(), o = ok ? x.n : x.fehl; o[wer] = (o[wer] || 0) + 1; x.neu += neu; if (rest) x.rest[rest[0]] = rest[1]; try { localStorage.setItem(ZK, JSON.stringify(x)); } catch {} };
export const neuAb = () => new Date(new Date().setUTCHours(24, 0, 0, 0)).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
/* Neurons je Million Tokens laut Preisliste von Workers AI, ein Token sind im Deutschen etwa 3,2 Zeichen */
const neurons = (modell, rein, raus) => { const [a, b] = /gpt/i.test(modell) ? [31818, 68182] : [9091, 27273]; return (rein * a + raus * b) / 1e6; };
/* Verbrauch des ganzen Kontos, gezählt im Worker (ab Version 9). null, wenn er das nicht sagen kann */
export const verbrauch = async () => { if (!konto() || !((await workerStand())?.version >= 9)) return null; try { return await workerRuf('verbrauch', {}); } catch { return null; } };

/* Letzte Versuche, damit man in den Einstellungen sieht, woran es hakt */
export const protokoll = [];
const notiere = (wer, was) => { protokoll.unshift({ zeit: Date.now(), wer, was }); protokoll.length = Math.min(protokoll.length, 14); };

/* ---------- OVH ---------- */
let laeufe = [], gesperrt = 0;
export const ovhFrei = () => Math.max(0, gesperrt > Date.now() ? 0 : PRO_MIN - laeufe.filter((t) => Date.now() - t < 61000).length);
const zeichen = (v) => v.reduce((n, x) => n + (typeof x.content === 'string' ? x.content.length : x.content.reduce((m, c) => m + (c.text?.length || 0), 0)), 0);

/* Liest die Antwort Stück für Stück (Server-Sent Events) */
async function strom(r, beiText, wach, extra = {}) {
  const rd = r.body.getReader(), dec = new TextDecoder(); let t = '', rest = '';
  for (; ;) {
    const { done, value } = await rd.read(); if (done) break; wach();
    rest += dec.decode(value, { stream: true }); const zl = rest.split('\n'); rest = zl.pop();
    for (const q of zl) { if (!q.startsWith('data:')) continue; const d = q.slice(5).trim(); if (d === '[DONE]') continue; try { const j = JSON.parse(d); if (j.quellen) { extra.quellen = j.quellen; continue; } if (j.suche) { extra.beiSuche?.(); continue; } if (j.fehler) { extra.fehler = j.fehler; continue; } const c = j.choices?.[0]?.delta?.content ?? j.response; if (typeof c === 'string' && c) { t += c; const x = sauber(t); if (x) beiText(x); } } catch {} }
  }
  return t;
}
async function ovh(verlauf, o) {
  laeufe = [...laeufe.filter((t) => Date.now() - t < 61000), Date.now()];
  const ctl = new AbortController(), ende = () => ctl.abort(); o.signal?.addEventListener('abort', ende); let w = setTimeout(ende, 40000); const wach = () => { clearTimeout(w); w = setTimeout(ende, 40000); };
  try {
    const r = await fetch(OVH + 'chat/completions', { method: 'POST', signal: ctl.signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model: OVHM, messages: verlauf, max_tokens: o.max || 2500, temperature: o.warm ?? 0.4, stream: !!o.beiText, reasoning_effort: 'none' }) });
    if (!r.ok) { const s = +r.headers.get('ratelimit-reset') || 60; if (r.status !== 400) gesperrt = Date.now() + Math.min(s, 3600) * 1000 + 500; throw { status: r.status, voll: r.status === 429, grund: (await r.text().catch(() => '')).slice(0, 160) }; }
    if (o.beiText) return await strom(r, o.beiText, wach);
    wach(); return (await r.json()).choices?.[0]?.message?.content || '';
  } finally { clearTimeout(w); o.signal?.removeEventListener('abort', ende); }
}

/* ---------- Eigener Worker ---------- */
export const worker = { stand: null, zeit: 0 };       // stand: { version, anbieter: [...], … } oder { version: 0 } wenn nicht erreichbar
/* Antwortet hier das echte Claude? */
export const claudeDa = () => !!(konto() && worker.stand?.claude);
/* Welche KI zuerst? „worker“ heißt aus alten Einstellungen so und meint Cloudflare. Fällt die gewählte aus, springt die nächste ein */
export const KI_WAHL = [['auto', 'Automatisch: spart dein Kontingent'], ['worker', 'Cloudflare zuerst'], ['groq', 'Groq zuerst']];
export const groqDa = () => !!worker.stand?.anbieter?.includes('Groq');
export const CLAUDE_MODELLE = [['haiku', 'Haiku (am sparsamsten)'], ['sonnet', 'Sonnet (gründlicher)'], ['opus', 'Opus (am stärksten)']];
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
  let r; try { r = await fetch(WORKER + pfad, { method: 'POST', signal: o.signal || AbortSignal.timeout(o.ms || 30000), headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (await token()) }, body: JSON.stringify(body) }); } catch (e) { throw e?.msg ? e : { code: 'offline', msg: 'Die KI war gerade nicht erreichbar. Versuch es gleich noch einmal.' }; }
  if (o.roh && r.ok) return r;
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw { status: r.status, code: j.fehler, msg: j.text || { login: 'Melde dich neu an.', konto: 'Dein Konto ist auf dem Server noch nicht freigeschaltet. Die Schritte stehen unter Einstellungen, Verbindungen.', limit: 'Dein Tageslimit ist erreicht, morgen geht es weiter.', voll: 'Das Tageskontingent ist aufgebraucht.', einrichten: 'Das ist noch nicht eingerichtet. Die Schritte stehen unter Einstellungen, Verbindungen.', gross: 'Das ist zu groß.' }[j.fehler] || 'Der Dienst hat gerade nicht geantwortet.' };
  return j;
}

/* ---------- Fragen ---------- */
/* So antwortet die KI überall. Aufrufe mit „bereich“ bekommen das und die Grundlagen aus wissen.js dazu */
export const STIL = `So antwortest du: Zuerst die Kernaussage in einem Satz. Danach höchstens 5 Stichpunkte mit dem, was wirklich zählt, jeder höchstens 2 Sätze. Insgesamt höchstens 120 Wörter. Verlangt die Aufgabe ausdrücklich mehr, eine Herleitung oder eine andere Form, dann gilt die. Keine Einleitung, keine Wiederholung der Frage, kein Schlusssatz.
Sei genau: Erfinde keine Fakten, Zahlen, Studien, Zitate, Namen oder Links. Trenne Gesichertes von Vermutung. Weißt du etwas nicht sicher oder fehlen Angaben, sag das in einem Satz.`;
const STILKURZ = 'Antworte einem Schüler auf Deutsch, per Du: erst die Kernaussage, dann höchstens 4 kurze Stichpunkte. Erfinde nichts und sag, wenn du unsicher bist.', BELEG = 'Geprüfte Grundlagen. Nutzt du eine, setz ihre Kennung dahinter, zum Beispiel [Q2].';
const sauber = (t) => t.replace(/<think>[\s\S]*?(<\/think>|$)/g, '').replace(/^\s+/, '');
const gleich = new Map();
/* o: system, stufe 'schnell'|'stark'|'bild', bilder, max, warm, beiText, signal, frisch, pruefe, suche (Claude sucht im Netz), beiSuche, bereich (hängt STIL und die geprüften Grundlagen des Bereichs an), zuerst 'groq'|'worker' (statt der Einstellung), privat (nur Anbieter, die Eingaben nicht zum Training nutzen), kurz (Ersatz ohne Anmeldung, bis 1000 Zeichen), ersatz (nur dieser Ersatz, nie der Worker) */
export async function ki(frage, o = {}) {
  const baue = (f, sys) => { const v = [...(sys ? [{ role: 'system', content: sys }] : []), ...(Array.isArray(f) ? f : [{ role: 'user', content: f }])]; if (o.bilder?.length) { const l = v.at(-1); v[v.length - 1] = { role: 'user', content: [{ type: 'text', text: l.content }, ...o.bilder.slice(0, 4).map((url) => ({ type: 'image_url', image_url: { url } }))] }; } return v; };
  const ohne = baue(frage, o.system), W = o.bereich ? await import('./wissen.js').catch(() => null) : null, letzte = Array.isArray(frage) ? frage.at(-1).content : frage, roh = o.beiText;
  if (W) o = { ...o, warm: o.warm ?? 0.2, ...(roh ? { beiText: (t) => roh(W.belege(t, o.bereich).text) } : {}) };
  /* OVH nimmt nur 1000 Zeichen: dort kommt an Grundlagen mit, was noch hineinpasst */
  const knapp = (f, sys) => { const v = baue(f, sys); if (!W) return v; const frei = OVHMAX - zeichen(v) - STILKURZ.length - (sys ? 2 : 0); if (frei < 0) return v; const g = W.grundlage(o.bereich, String(letzte).split(/\s+/).filter((x) => x.length > 4).join(' '), frei - BELEG.length - 4); return baue(f, [sys, STILKURZ, g && `${BELEG}\n${g}`].filter(Boolean).join('\n')); };
  const verlauf = W ? baue(frage, [o.system, STIL, `Geprüfte Grundlagen für diesen Bereich. Passt eine zur Frage, stütz dich darauf und setz ihre Kennung hinter die Aussage, zum Beispiel [Q2].${o.suche ? '' : ' Andere Studien nennst du nicht.'} Passt keine, antworte aus sicherem Fachwissen, ohne Kennung und ohne dich auf Studien zu berufen. Keine Kennungen in Karteikarten, Skripten oder JSON.\n${W.grundlage(o.bereich)}`].filter(Boolean).join('\n\n')) : ohne, stufe = o.bilder?.length ? 'bild' : o.stufe || 'schnell', key = !o.frisch && !o.bilder && JSON.stringify([stufe, verlauf]);
  if (key && gleich.has(key)) { const g = gleich.get(key); roh?.(g.text); return g; }
  const st = konto() ? await workerStand() : null, da = !!st?.version; let klein = zeichen(ohne) <= OVHMAX ? knapp(frage, o.system) : null; if (!klein && (!da || o.ersatz) && o.kurz) klein = knapp(o.kurz.slice(0, OVHMAX - 10));
  const wk = da ? ['worker'] : [], ov = klein && ovhFrei() ? ['ovh'] : [], vor = o.zuerst || wert('kiVorzug', 'auto'), kette = vor !== 'auto' || st?.claude ? [...wk, ...ov] : [...ov, ...wk];
  if (o.ersatz) kette.splice(0, 9, ...ov);
  if (o.privat) { kette.splice(0, 9, ...wk); if (da && st.version < 8 && (st.anbieter || []).some((a) => ['OpenRouter', 'NVIDIA', 'Gemini'].includes(a))) throw { code: 'alt', msg: 'Dafür braucht dein Server eine neuere Fassung, damit nur Anbieter antworten, die deine Eingaben nicht zum Training nutzen. Die Schritte stehen unter Einstellungen, Verbindungen.' }; }
  if (!kette.length) throw navigator.onLine === false ? { code: 'offline', msg: 'Du bist offline. Die KI braucht Internet.' } : klein && !o.privat ? konto() ? { code: 'ki', grund: 'netz', msg: 'Die KI ist gerade nicht erreichbar. Versuch es in einer Minute noch einmal.' } : { code: 'ki', msg: 'Ohne Anmeldung sind 2 kurze Fragen pro Minute möglich. Warte kurz oder melde dich an.' } : { code: 'login', msg: konto() ? 'Die KI für private Fragen ist gerade nicht erreichbar.' : 'Für private Fragen braucht die KI deine Anmeldung.' };
  let letzter = null;
  for (const k of kette) {
    if (o.signal?.aborted) throw { code: 'abgebrochen', msg: 'Abgebrochen.' };
    try {
      let a, rest = '';
      if (k === 'ovh') a = { text: sauber(await ovh(klein, o)), anbieter: 'OVHcloud', modell: schoen(OVHM) };
      else if (st.version >= 2) {
        const b = { verlauf, stufe, max: o.max, warm: o.warm, ...(o.privat ? { privat: true } : {}), ...(vor === 'groq' ? { zuerst: 'Groq' } : vor === 'worker' && !st.claude ? { zuerst: 'Cloudflare' } : {}), ...(st.claude ? { modell: wert('claudeModell', 'sonnet'), suche: !!o.suche } : {}) };
        if (o.beiText) { const ctl = new AbortController(), ende = () => ctl.abort(); o.signal?.addEventListener('abort', ende); let w = setTimeout(ende, 90000); const extra = { beiSuche: o.beiSuche }; try { const r = await workerRuf('ki', { ...b, strom: true }, { signal: ctl.signal, roh: true }), t = await strom(r, o.beiText, () => { clearTimeout(w); w = setTimeout(ende, 60000); }, extra); a = { text: sauber(t), ...(extra.quellen ? { quellen: extra.quellen } : {}), anbieter: r.headers.get('X-Anbieter') || 'Worker', modell: schoen(r.headers.get('X-Modell') || '') }; rest = r.headers.get('X-Rest'); } finally { clearTimeout(w); o.signal?.removeEventListener('abort', ende); } }
        if (!a?.text.trim()) { const j = await workerRuf('ki', b, { signal: o.signal, ms: 170000 }); a = { text: sauber(j.text), anbieter: j.anbieter, modell: schoen(j.modell), ...(j.quellen ? { quellen: j.quellen } : {}) }; rest = j.rest; }
      } else { const j = await workerRuf('', { text: verlauf.map((v) => (typeof v.content === 'string' ? v.content : v.content[0].text)).join('\n\n'), bilder: o.bilder || [] }, { signal: o.signal, ms: 100000 }); a = { text: sauber(j.text), anbieter: 'Cloudflare', modell: 'gemma 4' }; }
      if (!a.text.trim()) throw { leer: true };
      if (o.pruefe && !o.pruefe(a.text)) throw { form: true };
      const R = String(rest || '').match(/^(\d+)\/(\d+)$/); zaehle(a.anbieter, true, a.anbieter === 'Cloudflare' ? neurons(a.modell, zeichen(verlauf) / 3.2 + (o.bilder?.length || 0) * 1200, a.text.length / 3.2) : 0, R && [a.modell, [+R[1], +R[2]]]);
      if (W && !a.quellen?.length) { const g = W.belege(a.text, o.bereich); a.text = g.text; if (g.quellen.length) a.quellen = g.quellen; }
      notiere(`${a.anbieter}, ${a.modell}`, 'geantwortet'); if (key) { gleich.set(key, a); if (gleich.size > 40) gleich.delete(gleich.keys().next().value); }
      roh?.(a.text); return a;
    } catch (e) { if (o.signal?.aborted) throw { code: 'abgebrochen', msg: 'Abgebrochen.' }; if (k === 'worker' && o.kurz && !o.privat && !klein && ovhFrei()) { klein = knapp(o.kurz.slice(0, OVHMAX - 10)); kette.push('ovh'); } letzter = e; notiere(k === 'ovh' ? 'OVHcloud' : 'Worker', e?.voll ? 'gerade belegt' : e?.leer ? 'leere Antwort' : e?.form ? 'falsches Format' : e?.name === 'AbortError' ? 'zu langsam' : [e?.status, e?.grund || e?.msg || e?.message].filter(Boolean).join(' ') || 'nicht erreichbar'); zaehle(k === 'ovh' ? 'OVHcloud' : 'Worker', false); }
  }
  const voll = ['voll', 'limit'].includes(letzter?.code), netz = letzter?.code === 'offline' || letzter instanceof TypeError || letzter?.name === 'AbortError';
  throw { code: 'ki', grund: navigator.onLine === false ? 'offline' : voll ? 'voll' : netz ? 'netz' : letzter?.voll || [429, 500, 502, 503, 504, 529].includes(letzter?.status) ? 'last' : '', msg: navigator.onLine === false ? 'Du bist offline. Die KI braucht Internet.' : letzter?.form ? 'Die KI hat nicht im richtigen Format geantwortet. Versuch es noch einmal.' : letzter?.code === 'voll' ? `Das Gratis-Kontingent für heute ist aufgebraucht. Ab ${neuAb()} Uhr geht es weiter, einfache Fragen zu deinem Tag beantwortet die Seite auch so.` : letzter?.code && letzter.msg ? letzter.msg : da ? 'Gerade hat keine KI geantwortet. Versuch es in einer Minute noch einmal.' : netz ? 'Die KI ist gerade nicht erreichbar. Prüf dein Internet und versuch es noch einmal.' : konto() ? 'Die KI ist gerade überlastet. Versuch es in einer Minute noch einmal.' : 'Gerade fragen zu viele gleichzeitig. Warte eine Minute oder melde dich an, dann hast du deine eigene KI.' };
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

/* Sprache zu Text über den eigenen Worker (Whisper bei Cloudflare). Im Gespräch wird zuerst die Spracherkennung des Browsers benutzt */
export async function diktat(blob) {
  if (!konto() || (await workerStand())?.version < 2) throw { msg: 'Spracheingabe geht hier noch nicht. Nutze so lange das Mikrofon auf der Tastatur.' };
  const b = new Uint8Array(await blob.arrayBuffer()); let t = ''; for (let i = 0; i < b.length; i += 32768) t += String.fromCharCode(...b.subarray(i, i + 32768));
  const j = await workerRuf('hoer', { ton: btoa(t) }, { ms: 60000 }); zaehle('Cloudflare', true, 46.63 * Math.max(0.2, (blob.size * 8) / 32000 / 60)); if (!j.text) throw { msg: 'Ich habe nichts verstanden.' }; return j.text;
}
/* Spracherkennung des Browsers. beiText bekommt laufend den Stand, liefert stopp() oder null, wenn es sie nicht gibt */
export function hoerZu(beiText, beiEnde) {
  const R = window.SpeechRecognition || window.webkitSpeechRecognition; if (!R) return null; const r = new R(); let ok = false; r.lang = 'de-DE'; r.interimResults = true; r.continuous = true;
  r.onresult = (e) => { ok = true; beiText([...e.results].map((x) => x[0].transcript).join('').trim()); }; r.onerror = (e) => { if (!ok) beiEnde(e.error); }; r.onend = () => beiEnde('');
  try { r.start(); } catch { return null; } return () => r.stop();
}
export function vorlesen(t, sprache = 'de-DE', tempo = 1) { if (!('speechSynthesis' in window)) return; speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t.replace(/[*#`|]/g, '')); u.lang = sprache; u.rate = tempo; const v = speechSynthesis.getVoices().find((x) => x.lang.replace('_', '-') === sprache); if (v) u.voice = v; speechSynthesis.speak(u); }
