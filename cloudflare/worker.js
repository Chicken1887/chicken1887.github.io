/* Tagwerk-Worker, Version 10. Läuft bei Cloudflare (Gratisstufe) und ist die Brücke zwischen der Seite und Diensten,
   die einen geheimen Schlüssel brauchen oder keinen direkten Zugriff aus dem Browser erlauben.
   Schlüssel stehen NIE in diesem Code, sondern unter Settings > Variables and Secrets.

   Bindings:  AI        Workers AI (gibt es schon)
              SPEICHER  KV-Namespace, für Mitteilungen, die Prüfung bei geschlossener Seite und die Zählung der Neurons
   Secrets:   ERLAUBT   Konto-IDs, die den Worker benutzen dürfen, mit Komma getrennt (steht in Tagwerk unter Einstellungen)
              CLAUDE_KEY  Schlüssel aus der Claude Console. Nur für Konten in ERLAUBT, nie für Freunde. Antwortet dann zuerst
              GROQ_KEY, OPENROUTER_KEY, NVIDIA_KEY, GEMINI_KEY   weitere KI-Anbieter, alle freiwillig
              YOUTUBE_KEY, GARMIN_KEY, INSTAGRAM_TOKEN           Verbindungen, alle freiwillig
              UNTIS     der graue Text aus WebUntis, Freigaben, Zugriff über Untis Mobile (Schule, Url, Benutzer, Schlüssel)
              FREUNDE   Einladungscode für die Seite der Freunde (mindestens 12 Zeichen). Neuer Code = alte Einladungen gelten nicht mehr
   Cron:      * * * * *  für Mitteilungen und die Prüfung um 2, 6, 10 und 18 Uhr */
const SEITE = 'https://chicken1887.github.io';       // nur diese Seite darf den Worker benutzen
const PROJEKT = 'edu-app-45a30';                     // Firebase-Projekt der Konten
const PRO_TAG = { ki: 250, claude: 300, suche: 60, hole: 4000, youtube: 400, garmin: 400, hoer: 60, push: 300 };
const GAST = { ki: 40, hole: 1500, hoer: 10 };          // dasselbe für Freunde
/* Freunde zusammen: 40 % der 10.000 Neurons von Cloudflare am Tag, höchstens 400 Antworten (40 % der 1.000 KV-Schreibvorgänge) und 20 Konten */
const ANTEIL = 40, NEURONS = 100 * ANTEIL, ANTWORTEN = 10 * ANTEIL, PLAETZE = 20;   // Anfragen pro Konto und Tag (ungefähr, zählt je Server)

const JWKS = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const kopf = { 'Access-Control-Allow-Origin': SEITE, 'Access-Control-Allow-Headers': 'authorization,content-type,x-einladung', 'Access-Control-Allow-Methods': 'GET,POST', 'Access-Control-Max-Age': '86400', 'Access-Control-Expose-Headers': 'X-Anbieter,X-Modell,X-Rest', Vary: 'Origin' };
const antwort = (j, status = 200) => Response.json(j, { status, headers: kopf });
const krach = (fehler, status = 400, text) => Object.assign(new Error(fehler), { fehler, status, text });
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const zu64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const json = (s) => JSON.parse(dec.decode(b64(s)));
const GEMMA = '@cf/google/gemma-4-26b-a4b-it', GPT = '@cf/openai/gpt-oss-120b';
const ids = (s) => String(s || '').split(/[\s,;]+/).filter(Boolean);

/* ---------- Anmeldung: Token von Firebase prüfen (Unterschrift, Projekt, Ablauf) ---------- */
let keys = null, keysBis = 0;
async function konto(token) {
  try {
    const [h, p, s] = token.split('.'), kopfteil = json(h), d = json(p), jetzt = Date.now() / 1000;
    if (kopfteil.alg !== 'RS256' || d.aud !== PROJEKT || d.iss !== 'https://securetoken.google.com/' + PROJEKT || !d.sub || !(d.exp > jetzt) || d.iat > jetzt + 300) return null;
    if (!keys || Date.now() > keysBis || !keys.some((k) => k.kid === kopfteil.kid)) { keys = (await (await fetch(JWKS)).json()).keys; keysBis = Date.now() + 3600e3; }
    const k = keys.find((x) => x.kid === kopfteil.kid); if (!k) return null;
    const key = await crypto.subtle.importKey('jwk', k, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    return await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64(s), enc.encode(h + '.' + p)) ? d.sub : null;
  } catch { return null; }
}
let zaehler = new Map(), tag = '';
function zaehle(uid, art, gast) {
  const heute = new Date().toISOString().slice(0, 10); if (tag !== heute) { tag = heute; zaehler = new Map(); }
  const k = art + uid, n = (zaehler.get(k) || 0) + 1; if (n > ((gast && GAST[art]) || PRO_TAG[art])) throw krach('limit', 429); zaehler.set(k, n);
}

/* ---------- Freunde: Einladung prüfen und ihr gemeinsames KI-Kontingent zählen ---------- */
let gaeste = null, gz = { tag: '', n: 0, a: 0 };
const codes = (env) => ids(env.FREUNDE).filter((x) => x.length >= 12);
async function einlass(env, uid, code) {
  if (!codes(env).includes(code)) throw krach('einladung', 403, codes(env).length ? 'Diese Einladung gilt nicht mehr. Lass dir einen neuen Link schicken.' : 'Der Zugang für Freunde ist noch nicht eingerichtet.');
  if (!env.SPEICHER || gaeste?.has(uid)) return; gaeste = new Set((await env.SPEICHER.get('gaeste', 'json')) || []);
  if (gaeste.has(uid)) return; if (gaeste.size >= PLAETZE) throw krach('einladung', 403, `Alle ${PLAETZE} Plätze sind belegt.`); gaeste.add(uid); await env.SPEICHER.put('gaeste', JSON.stringify([...gaeste]));
}
async function gastStand(env) {
  const heute = new Date().toISOString().slice(0, 10); if (gz.tag !== heute) gz = { tag: heute, n: 0, a: 0 };
  const x = await env.SPEICHER?.get('gast:' + heute, 'json'); if (x) gz = { tag: heute, n: Math.max(gz.n, x.n), a: Math.max(gz.a, x.a) }; return gz;
}
/* Neurons je Million Tokens, gelesen und geschrieben (Preisliste von Workers AI). Whisper 46,63 je Minute Ton */
const PREIS = { [GEMMA]: [9091, 27273], [GPT]: [31818, 68182] };
const neurons = (rein, raus, m = GEMMA) => (rein * PREIS[m][0] + raus * PREIS[m][1]) / 1e6, tonNeurons = (ton) => 46.63 * Math.max(0.2, (ton.length * 0.75 * 8) / 32000 / 60);
async function bucht(env, n) { gz.n += n; gz.a++; await env.SPEICHER.put('gast:' + gz.tag, JSON.stringify({ n: Math.round(gz.n * 10) / 10, a: gz.a }), { expirationTtl: 2 * 86400 }).catch(() => {}); }
async function gastDarf(env) {
  if (!env.SPEICHER) throw krach('einrichten', 501, 'Die KI für Freunde ist noch nicht eingerichtet. Kurze Fragen gehen trotzdem.');
  const s = await gastStand(env); if (s.n >= NEURONS || s.a >= ANTWORTEN) throw krach('voll', 429, 'Das KI-Kontingent für alle Freunde ist heute aufgebraucht. Kurze Fragen gehen weiter, alles andere wieder ab ein oder zwei Uhr nachts.');
}

/* ---------- Eigener Verbrauch bei Workers AI. Cloudflare schenkt dem Konto 10.000 Neurons am Tag und zählt um 00:00 UTC neu.
   Freunde stehen schon unter gast:, hier kommt nur dazu, was das eigene Konto benutzt. Ein Schreibvorgang je Antwort ---------- */
const GRENZE = 10000; let ez = { tag: '', n: 0, a: 0 };
async function eigenStand(env) {
  const tag = new Date().toISOString().slice(0, 10); if (ez.tag !== tag) ez = { tag, n: 0, a: 0 };
  const x = await env.SPEICHER?.get('neurons:' + tag, 'json').catch(() => null); if (x && ez.tag === tag) ez = { tag, n: Math.max(ez.n, x.n), a: Math.max(ez.a, x.a) }; return ez;
}
async function bucheEigen(env, n) { await eigenStand(env); ez.n += n; ez.a++; await env.SPEICHER?.put('neurons:' + ez.tag, JSON.stringify({ n: Math.round(ez.n * 10) / 10, a: ez.a }), { expirationTtl: 2 * 86400 }).catch(() => {}); }
async function verbrauch(env) { const e = await eigenStand(env), g = await gastStand(env); return { tag: e.tag, neurons: Math.min(GRENZE, Math.round(e.n + g.n)), freunde: Math.round(g.n), antworten: e.a + g.a, grenze: GRENZE, gespeichert: !!env.SPEICHER }; }

/* ---------- KI: ein Anbieter nach dem anderen, bis einer antwortet ---------- */
const KETTE = [
  { n: 'Claude', key: 'CLAUDE_KEY', eigen: true, privat: true, m: { stark: ['claude-sonnet-5-6'], schnell: ['claude-haiku-5-5'], bild: ['claude-sonnet-5-6'] } },
  { n: 'Groq', key: 'GROQ_KEY', privat: true, proMinute: 7800, bilder: 3, url: 'https://api.groq.com/openai/v1/chat/completions', m: { stark: ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b'], schnell: ['openai/gpt-oss-20b', 'openai/gpt-oss-120b'], bild: ['qwen/qwen3.8-27b'] } },
  { n: 'Cloudflare', privat: true, m: { stark: [GEMMA, GPT], schnell: [GEMMA], bild: [GEMMA] } },
  { n: 'OpenRouter', key: 'OPENROUTER_KEY', url: 'https://openrouter.ai/api/v1/chat/completions', m: { stark: ['openrouter/free'], schnell: ['openrouter/free'], bild: ['openrouter/free'] } },
  { n: 'NVIDIA', key: 'NVIDIA_KEY', url: 'https://integrate.api.nvidia.com/v1/chat/completions', m: { stark: ['openai/gpt-oss-120b'], schnell: ['openai/gpt-oss-20b'] } },
  { n: 'Gemini', key: 'GEMINI_KEY', url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', m: { stark: ['gemini-flash-latest'], schnell: ['gemini-flash-lite-latest'], bild: ['gemini-flash-latest'] } },
];
const da = (env, a) => (a.key ? !!env[a.key] : !!env.AI), pause = new Map();
const pause_ = (ms) => new Promise((r) => setTimeout(r, ms));
const inhalt = (r) => { const t = r?.choices?.[0]?.message?.content ?? r?.response; return typeof t === 'string' ? t : t ? JSON.stringify(t) : ''; };
/* ---------- Claude über die Messages API. Der Strom wird in dieselbe Form gebracht wie bei den anderen Anbietern ----------
   Dazu kommen eigene Zeilen: {"suche":"…"} sobald Claude im Netz sucht und am Ende {"quellen":[{t,url}]} */
const CLAUDE = { haiku: 'claude-haiku-5-5', sonnet: 'claude-sonnet-5-6', opus: 'claude-opus-5-6' };
async function claude(env, model, messages, { tok, strom, stufe, suche }) {
  const system = messages.filter((m) => m.role === 'system').map((m) => (typeof m.content === 'string' ? m.content : m.content.map((c) => c.text || '').join('\n'))).join('\n\n');
  const teil = (c) => { if (c.type === 'text') return c; const [, media_type, data] = c.image_url.url.match(/^data:(image\/(?:png|jpeg|gif|webp));base64,(.+)$/s) || []; if (!data) throw krach('anfrage', 400, 'Dieses Bildformat kann Claude nicht lesen.'); return { type: 'image', source: { type: 'base64', media_type, data } }; };
  const v = messages.filter((m) => m.role !== 'system').map((m) => ({ role: m.role, content: typeof m.content === 'string' ? m.content || ' ' : m.content.map(teil) })); while (v[0]?.role === 'assistant') v.shift();
  const q = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', signal: AbortSignal.timeout(170000), headers: { 'Content-Type': 'application/json', 'x-api-key': env.CLAUDE_KEY.trim(), 'anthropic-version': '2023-06-01' }, body: JSON.stringify({ model, max_tokens: tok + 6000, ...(system ? { system } : {}), messages: v, output_config: { effort: suche || stufe === 'stark' ? 'medium' : 'low' }, ...(strom ? { stream: true } : {}), ...(suche ? { tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 4, user_location: { type: 'approximate', country: 'DE', timezone: 'Europe/Berlin' } }] } : {}) }) });
  if (!q.ok) { const t = (await q.text()).slice(0, 300), leer = /credit balance/i.test(t); throw Object.assign(new Error(`Claude ${q.status} ${t}`), { voll: q.status === 429 || leer, warte: leer || q.status === 401 ? 3600 : +q.headers.get('retry-after') || (q.status === 429 ? 60 : q.status >= 500 ? 20 : 0) }); }
  const Q = new Map(), quelle = (x) => x?.url && /^https?:/.test(x.url) && !Q.has(x.url) && Q.set(x.url, { t: x.title || x.url, url: x.url }), liste = () => [...Q.values()].slice(0, 8);
  if (!strom) { const j = await q.json(), text = (j.content || []).filter((c) => c.type === 'text').map((c) => { (c.citations || []).forEach(quelle); return c.text; }).join(''); return { text, model: j.model, quellen: liste() }; }
  let rest = '';
  return q.body.pipeThrough(new TextDecoderStream()).pipeThrough(new TransformStream({
    transform(c, x) {
      const z = (o) => x.enqueue(`data: ${JSON.stringify(o)}\n\n`); rest += c; const l = rest.split('\n'); rest = l.pop();
      for (const y of l) { if (!y.startsWith('data:')) continue; let e; try { e = JSON.parse(y.slice(5)); } catch { continue; }
        if (e.type === 'content_block_delta' && e.delta?.type === 'text_delta') z({ choices: [{ delta: { content: e.delta.text } }] }); else if (e.type === 'content_block_delta' && e.delta?.type === 'citations_delta') quelle(e.delta.citation);
        else if (e.type === 'content_block_start' && e.content_block?.type === 'server_tool_use') z({ suche: 1 }); else if (e.type === 'error') z({ fehler: String(e.error?.type || 'fehler') }); }
    },
    flush(x) { if (Q.size) x.enqueue(`data: ${JSON.stringify({ quellen: liste() })}\n\n`); x.enqueue('data: [DONE]\n\n'); },
  })).pipeThrough(new TextEncoderStream());
}
async function ki(env, { verlauf, stufe = 'schnell', max = 3000, warm = 0.4, strom, suche, privat, modell: wunsch, zuerst }, gast, ctx, frei, Z) {
  if (gast) await gastDarf(env);
  if (!Array.isArray(verlauf) || !verlauf.length || verlauf.length > 40) throw krach('anfrage');
  let n = 0, bilder = 0;
  const messages = verlauf.map((v) => {
    if (!['system', 'user', 'assistant'].includes(v?.role)) throw krach('anfrage');
    if (typeof v.content === 'string') { n += v.content.length; return { role: v.role, content: v.content }; }
    if (!Array.isArray(v.content)) throw krach('anfrage');
    return { role: v.role, content: v.content.map((c) => { if (c?.type === 'text' && typeof c.text === 'string') { n += c.text.length; return { type: 'text', text: c.text }; } if (c?.type === 'image_url' && /^data:image\//.test(c.image_url?.url || '')) { bilder++; return { type: 'image_url', image_url: { url: c.image_url.url } }; } throw krach('anfrage'); }) };
  });
  if (n > (gast ? 45000 : 110000) || bilder > 4) throw krach('gross', 413);
  const art = bilder ? 'bild' : ['stark', 'schnell'].includes(stufe) ? stufe : 'schnell', tok = Math.min(8000, Math.max(50, +max || 3000)), t = Math.min(1.5, Math.max(0, +warm || 0)); let voll = 0, alle = 0;
  /* zuerst: Groq oder Cloudflare, vom Nutzer gewählt. Fällt er aus, geht es in der üblichen Reihenfolge weiter */
  for (const a of !gast && ['Groq', 'Cloudflare'].includes(zuerst) ? [...KETTE].sort((x, y) => (y.n === zuerst) - (x.n === zuerst)) : KETTE) {
    if (!da(env, a) || (gast && a.key) || (a.eigen && !frei) || (privat && !a.privat) || bilder > (a.bilder || 4)) continue;
    /* Groq zählt Frage und Antwort zusammen pro Minute. Was nicht hineinpasst, geht gleich an den nächsten */
    const platz = a.proMinute ? a.proMinute - Math.ceil(n / 3) - bilder * 2048 : tok; if (platz < Math.min(tok, 700)) continue;
    for (const modell of gast ? [GEMMA] : a.eigen && art !== 'schnell' && CLAUDE[wunsch] ? [CLAUDE[wunsch]] : a.m[art] || []) {
      alle++; const k = a.n + modell; if ((pause.get(k) || 0) > Date.now()) { voll++; continue; }
      try {
        let r, rest = '';
        if (a.eigen) { try { Z('claude'); if (suche) Z('suche'); } catch (e) { throw Object.assign(e, { voll: true }); } try { r = await claude(env, modell, messages, { tok, strom, stufe: art, suche: suche === true }); } catch (e) { if (e.warte) pause.set(k, Date.now() + Math.min(e.warte, 3600) * 1000); throw e; } } else if (!a.key) r = await env.AI.run(modell, { messages, max_completion_tokens: tok, temperature: t, ...(strom ? { stream: true } : {}), ...(modell === GEMMA ? { chat_template_kwargs: { enable_thinking: false } } : {}) });
        else {
          const q = await fetch(a.url, { method: 'POST', signal: AbortSignal.timeout(45000), headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + env[a.key], ...(a.n === 'OpenRouter' ? { 'HTTP-Referer': SEITE, 'X-Title': 'Tagwerk' } : {}) }, body: JSON.stringify({ model: modell, messages, max_tokens: Math.min(tok, platz), temperature: t, ...(strom ? { stream: true } : {}), ...(/gpt-oss/.test(modell) ? { reasoning_effort: 'low' } : a.n === 'Groq' && /qwen/.test(modell) ? { reasoning_effort: 'none' } : {}) }) });
          if (!q.ok) { if (q.status === 413 || q.status === 400) throw new Error(`${a.n} ${q.status}`); const w = +q.headers.get('retry-after') || (q.status === 429 ? 60 : 300); pause.set(k, Date.now() + Math.min(w, 3600) * 1000); throw Object.assign(new Error(`${a.n} ${q.status}`), { voll: q.status === 429 }); }
          if (a.n === 'Groq' && q.headers.get('x-ratelimit-limit-requests')) rest = `${q.headers.get('x-ratelimit-remaining-requests')}/${q.headers.get('x-ratelimit-limit-requests')}`;      // Anfragen am Tag für dieses Modell
          r = strom ? q.body : await q.json();
        }
        const rein = n / 3.2 + bilder * 1200;
        if (gast && strom && r instanceof ReadableStream) {
          let raus = 0, fertig; const zu = new Promise((ok) => { fertig = ok; }), t2 = new TransformStream({ transform(c, x) { for (const y of c) if (y === 10) raus += 0.5; x.enqueue(c); }, flush() { fertig(); } });      // je Token eine Zeile und eine Leerzeile
          ctx?.waitUntil(Promise.race([zu, pause_(25000)]).then(() => bucht(env, neurons(rein, Math.max(raus, 60))))); r = r.pipeThrough(t2);
        }
        if (!gast && !a.key && strom && r instanceof ReadableStream) {
          let raus = 0, ende = '', aus = false, zuletzt = Date.now(); const d = new TextDecoder(), t2 = new TransformStream({ transform(c, x) { zuletzt = Date.now(); for (const y of c) if (y === 10) raus += 0.5; ende = (ende + d.decode(c, { stream: true })).slice(-1500); x.enqueue(c); }, flush() { aus = true; } });
          /* Bucht am Ende des Stroms oder 8 Sekunden nach dem letzten Stück, falls die Seite vorher geschlossen wurde */
          ctx?.waitUntil((async () => { while (!aus && Date.now() - zuletzt < 8000) await pause_(700); const u = (k) => +([...ende.matchAll(new RegExp(`"${k}":\\s*(\\d+)`, 'g'))].at(-1)?.[1] || 0); await bucheEigen(env, neurons(u('prompt_tokens') || rein, u('completion_tokens') || Math.max(raus, 30), modell)); })()); r = r.pipeThrough(t2);
        }
        if (strom && r instanceof ReadableStream) return new Response(r, { headers: { ...kopf, 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'X-Anbieter': a.n, 'X-Modell': modell, ...(rest ? { 'X-Rest': rest } : {}) } });
        const text = a.eigen ? r.text : inhalt(r); if (gast) await bucht(env, neurons(r?.usage?.prompt_tokens || rein, r?.usage?.completion_tokens || text.length / 3.2)); else if (!a.key) { const p = bucheEigen(env, neurons(r?.usage?.prompt_tokens || rein, r?.usage?.completion_tokens || text.length / 3.2, modell)); if (ctx) ctx.waitUntil(p); else await p; } if (text.trim()) return { text, anbieter: a.n, modell: r?.model || modell, ...(rest ? { rest } : {}), ...(r?.quellen?.length ? { quellen: r.quellen } : {}) }; throw new Error('leer');
      } catch (e) { const m = String(e?.message || e); if (e.voll || /3036|neuron|daily free/i.test(m)) { voll++; if (!a.key) { pause.set(k, Date.now() + 9e5); if (!gast && /3036|neuron|daily free/i.test(m)) await bucheEigen(env, Math.max(0, GRENZE - ez.n)); } } console.log(a.n, modell, m.slice(0, 160)); }
    }
  }
  throw krach(alle && voll === alle ? 'voll' : 'ki', alle && voll === alle ? 429 : 502);
}
async function hoer(env, { ton }, gast) { if (gast) await gastDarf(env); if (!env.AI) throw krach('einrichten', 501); if (typeof ton !== 'string' || ton.length > 9e6) throw krach('gross', 413); const r = await env.AI.run('@cf/openai/whisper-large-v3-turbo', { audio: ton, language: 'de' }); await (gast ? bucht : bucheEigen)(env, tonNeurons(ton)); return { text: String(r?.text || '').trim() }; }

/* ---------- Seiten holen, die der Browser nicht direkt lesen darf. Nur diese Adressen, Kalender nur für freigeschaltete Konten ---------- */
const OFFEN = [['efa.mvv-muenchen.de', /^\/(ng\/)?XML_/, 20], ['www.tagesschau.de', /^\/(api2u\/|.*\.xml$)/, 240], ['trends.google.com', /^\/trending\/rss/, 900], ['www.youtube.com', /^\/(feeds\/videos\.xml|@[^/]+$)/, 600], ['www.netzwelt.de', /^\/rss\//, 900], ['www.heise.de', /^\/rss\//, 900], ['www.br.de', /\.(rss|xml)$/, 900], ['www.spiegel.de', /\.rss$/, 600], ['www.kicker.de', /rss|\.xml/, 600],
  /* Noten: Suche und Ausgabenliste von IMSLP (die Dateien selbst nicht, dort gelten eigene Regeln), Suche und freie PDFs von Mutopia */
  ['imslp.org', /^\/api\.php$/, 86400, 0, (q) => ['query', 'parse'].includes(q.get('action')) && q.get('format') === 'json'], ['www.mutopiaproject.org', /^\/cgibin\/make-table\.cgi$/, 86400], ['www.mutopiaproject.org', /^\/ftp\/[\w/.+-]+\.pdf$/, 604800, 'pdf'],
  /* Tennis: öffentliche Druckversion von Tabelle und Spielplan einer Gruppe */
  ['btv.liga.nu', /^\/cgi-bin\/WebObjects\/nuLigaDokumentTENDE\.woa\/wa\/nuDokument$/, 1800, 'pdf', (q) => q.get('dokument') === 'ScheduleReportFOP' && /^\d{3,10}$/.test(q.get('group') || '') && q.size === 2]];
const PDFMAX = 2e7;
const KALENDER = [/(^|\.)webuntis\.com$/, /^calendar\.google\.com$/, /^p\d+-(caldav|calendars|calendarws)\.icloud\.com$/, /^outlook\.(live|office365|office)\.com$/];
async function lies(r, max) { const l = r.body?.getReader(); if (!l) return ''; const t = []; let n = 0; for (; ;) { const { done, value } = await l.read(); if (done) break; n += value.length; if (n > max) { l.cancel(); throw krach('gross', 413); } t.push(value); } const o = new Uint8Array(n); let i = 0; for (const x of t) { o.set(x, i); i += x.length; } return new TextDecoder(/charset=(iso-8859-1|windows-1252)/i.test(r.headers.get('content-type') || '') ? 'windows-1252' : 'utf-8').decode(o); }
async function hole(env, { url, als }, frei) {
  let u; try { u = new URL(url); } catch { throw krach('anfrage'); } let ttl = 0;
  const pruef = (x) => { if (x.protocol !== 'https:' || x.port || x.username) throw krach('adresse', 403); const o = OFFEN.find((q) => q[0] === x.hostname && q[1].test(decodeURI(x.pathname)) && (q[3] === 'pdf') === (als === 'pdf') && (!q[4] || q[4](x.searchParams))); if (o) { ttl = o[2]; return; } if (als === 'pdf') throw krach('adresse', 403, 'Diese Adresse ist im Worker nicht freigegeben.'); if (KALENDER.some((q) => q.test(x.hostname))) { if (!frei) throw krach('konto', 403, 'Trag zuerst deine Konto-ID im Worker unter ERLAUBT ein.'); ttl = 0; return; } if (frei === true && /\.(ics|rss|xml|atom)$|\/(feed|rss)\/?$/i.test(x.pathname) && !/^[\d.:[\]]+$/.test(x.hostname) && x.hostname.includes('.')) { ttl = 600; return; } throw krach('adresse', 403, 'Diese Adresse ist im Worker nicht freigegeben.'); };
  let r; for (let i = 0; i < 4; i++) {
    pruef(u); try { r = await fetch(u.href, { redirect: 'manual', signal: AbortSignal.timeout(15000), headers: { 'User-Agent': 'Mozilla/5.0 (Tagwerk; persoenliche Startseite)', Accept: '*/*', 'Accept-Language': 'de', ...(u.hostname === 'www.youtube.com' ? { Cookie: 'SOCS=CAI' } : {}) }, ...(ttl ? { cf: { cacheTtl: ttl, cacheEverything: true } } : {}) }); } catch { throw krach('quelle', 502, 'Die Quelle hat nicht geantwortet.'); }
    if (r.status >= 300 && r.status < 400 && r.headers.get('location')) { u = new URL(r.headers.get('location'), u); continue; } break;
  }
  if (!r.ok) throw krach('quelle', 502, r.status === 401 || r.status === 403 || r.status === 404 ? 'Die Adresse gibt es nicht oder sie ist nicht mehr freigegeben.' : 'Die Quelle hat nicht geantwortet.');
  if (als === 'pdf') {
    if (!/pdf|octet-stream/i.test(r.headers.get('content-type') || '')) throw krach('quelle', 502, 'Unter der Adresse liegt kein PDF.'); if (+r.headers.get('content-length') > PDFMAX) throw krach('gross', 413, 'Das PDF ist zu groß.');
    let n = 0; return new Response(r.body.pipeThrough(new TransformStream({ transform(c, x) { n += c.length; n > PDFMAX ? x.error(new Error('gross')) : x.enqueue(c); } })), { headers: { ...kopf, 'Content-Type': 'application/pdf', 'X-Content-Type-Options': 'nosniff' } });
  }
  const t = await lies(r, 4e6); return als === 'json' ? new Response(t, { headers: { ...kopf, 'Content-Type': 'application/json' } }) : { text: /^\/@/.test(u.pathname) ? (t.match(/"(?:externalId|channelId)":"UC[\w-]{22}"/) || [''])[0] + (t.match(/<meta property="og:title" content="[^"]*">/) || [''])[0] : t };
}

/* ---------- YouTube, Garmin, Instagram ---------- */
async function youtube(env, { pfad, p }) {
  if (!env.YOUTUBE_KEY) throw krach('einrichten', 501); if (!['search', 'videos', 'channels', 'playlistItems'].includes(pfad)) throw krach('anfrage');
  const q = new URLSearchParams(); for (const [k, v] of Object.entries(p || {})) if (/^[a-zA-Z]+$/.test(k) && k !== 'key') q.set(k, String(v).slice(0, 600)); q.sort(); const cache = globalThis.caches?.default, ck = new Request(`${SEITE}/yt/${pfad}?${q}`), c = await cache?.match(ck); if (c) return c.json();
  const r = await fetch(`https://www.googleapis.com/youtube/v3/${pfad}?${q}&key=${env.YOUTUBE_KEY}`, { signal: AbortSignal.timeout(15000) }), j = await r.json().catch(() => ({}));
  if (!r.ok) { const g = j.error?.errors?.[0]?.reason || ''; throw /quota|rateLimit/i.test(g) ? krach('voll', 429, 'Das YouTube-Kontingent für heute ist aufgebraucht.') : krach('quelle', 502, /key/i.test(g + j.error?.message) ? 'YouTube lehnt den Schlüssel ab. Prüfe YOUTUBE_KEY.' : 'YouTube hat die Anfrage abgelehnt.'); }
  await cache?.put(ck, new Response(JSON.stringify(j), { headers: { 'Content-Type': 'application/json', 'Cache-Control': `max-age=${pfad === 'search' ? 21600 : 900}` } })); return j;
}
const GP = [/^\/usersummary-service\/v2\/dailysummaries$/, /^\/usersummary-service\/stats\/(steps|stress|im)\/daily\/[\d-]+\/[\d-]+$/, /^\/sleep-service\/sleep\/(dailySleepSummariesByDate|dailySleep)$/, /^\/hrv-service\/hrv\/daily\/[\d-]+\/[\d-]+$/, /^\/wellness-service\/wellness\/(bodyBattery\/reports\/daily|dailyHeartRate)$/, /^\/metrics-service\/metrics\/maxmet\/daily\/[\d-]+\/[\d-]+$/, /^\/activitylist-service\/activities\/search\/activities$/, /^\/activity-service\/activity\/\d+$/];
const GHOST = 'https://personal.connectapi.garmin.com'; let gt = null;
async function garminToken(env, neu) {
  if (!neu && gt?.bis > Date.now()) return gt.t; if (!neu && env.SPEICHER) { const x = await env.SPEICHER.get('garmin', 'json'); if (x?.bis > Date.now()) { gt = x; return x.t; } }
  const r = await fetch(`${GHOST}/personalapitoken-service/personal-api/personal-api-key/token`, { method: 'POST', headers: { Authorization: 'ApiKey ' + env.GARMIN_KEY.trim() }, signal: AbortSignal.timeout(15000) }); if (!r.ok) throw krach('quelle', 502, r.status === 401 || r.status === 403 ? 'Der Garmin-Schlüssel ist abgelaufen oder falsch. Erstelle in Garmin Connect einen neuen.' : 'Garmin hat nicht geantwortet.');
  let t = (await r.text()).trim().replace(/^"|"$/g, ''); if (t.startsWith('{')) { const j = JSON.parse(t); t = j.token || j.access_token || j.accessToken || ''; } gt = { t, bis: Date.now() + 20 * 36e5 }; await env.SPEICHER?.put('garmin', JSON.stringify(gt), { expirationTtl: 20 * 3600 }); return t;
}
async function garmin(env, { pfad, p }) {
  if (!env.GARMIN_KEY) throw krach('einrichten', 501); if (!GP.some((x) => x.test(pfad || ''))) throw krach('anfrage'); const q = new URLSearchParams(Object.entries(p || {}).map(([k, v]) => [k, String(v).slice(0, 80)]));
  for (const neu of [false, true]) { const r = await fetch(`${GHOST}${pfad}${q.size ? '?' + q : ''}`, { headers: { Authorization: 'Bearer ' + (await garminToken(env, neu)), Accept: 'application/json' }, signal: AbortSignal.timeout(20000) }); if (r.status === 401 && !neu) continue; if (r.status === 204) return {}; if (!r.ok) throw krach('quelle', 502, r.status === 429 ? 'Garmin bittet um eine Pause. Versuch es später.' : 'Garmin hat diese Daten nicht geliefert.'); return new Response(r.body, { headers: { ...kopf, 'Content-Type': 'application/json' } }); }
}
/* WebUntis über den Zugang der Untis-App: nur lesen, nur der eigene Plan. Aus dem Schlüssel entsteht alle 30 Sekunden ein Einmalcode */
export function untisDaten(s) {
  s = String(s || '').trim(); let d;
  if (/^untis:/i.test(s)) { const p = new URLSearchParams(s.split('?')[1]); d = [p.get('url'), p.get('school'), p.get('user'), p.get('key')]; } else if (/Benutzer:|User:/i.test(s)) { const f = (n) => (s.match(new RegExp(`(?:${n}):\\s*(.*?)\\s*(?=Schulnummer:|School ?number:|Schule:|School:|Url:|Benutzer:|User:|Schlüssel:|Key:|$)`, 'is')) || [])[1]; d = [f('Url'), f('Schule|School'), f('Benutzer|User'), f('Schlüssel|Key')]; } else d = s.split(/[,;\n]+/);
  const [host, schule, user, key] = d.map((x) => String(x || '').trim()); const h = host.replace(/^https?:\/\//i, '').replace(/\/.*$/, '').toLowerCase(), k = key?.replace(/\s/g, '').toUpperCase();
  return /^[\w-]+\.webuntis\.com$/.test(h) && schule && user && /^[A-Z2-7]{8,}=*$/.test(k || '') ? { host: h, schule, user, key: k } : null;
}
export async function einmalcode(key, zeit) {
  let bits = ''; for (const c of key.replace(/=/g, '')) bits += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0');
  const roh = Uint8Array.from(bits.match(/.{8}/g), (x) => parseInt(x, 2)), z = new DataView(new ArrayBuffer(8)); z.setUint32(4, Math.floor(zeit / 30000));
  const m = new Uint8Array(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', roh, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']), z.buffer)); return (new DataView(m.buffer).getUint32(m[19] & 15) & 0x7fffffff) % 1e6;
}
let ut = new Map();
/* zugang: eigener Text aus WebUntis, wird nur für diese Anfrage benutzt und nicht gespeichert. klasse: Plan einer anderen Klasse derselben Schule */
async function untis(env, { zugang, klasse } = {}) {
  const quelle = typeof zugang === 'string' && zugang ? zugang.slice(0, 800) : env.UNTIS, eigen = quelle !== env.UNTIS; klasse = Math.max(0, +klasse | 0);
  if (!quelle) throw krach('einrichten', 501); const z = untisDaten(quelle); if (!z) throw eigen ? krach('anfrage', 400, 'Der Text aus WebUntis ist unvollständig. Kopiere alles von Schulnummer bis Schlüssel.') : krach('einrichten', 501, 'Der Text in UNTIS ist unvollständig. Nötig sind Schule, Url, Benutzer und Schlüssel.');
  const merk = quelle + '|' + klasse, alt = ut.get(merk); if (alt && Date.now() - alt.zeit < 120000) return alt.d;
  const frag = async (method, p) => {
    const clientTime = Date.now(); let r, j; try { r = await fetch(`https://${z.host}/WebUntis/jsonrpc_intern.do?m=${method}&school=${encodeURIComponent(z.schule)}&v=i2.2`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(20000), body: JSON.stringify({ id: 'tagwerk', jsonrpc: '2.0', method, params: [{ ...p, auth: { user: z.user, otp: await einmalcode(z.key, clientTime), clientTime } }] }) }); j = await r.json(); } catch { throw krach('quelle', 502, 'WebUntis hat nicht geantwortet.'); }
    if (j.error || !j.result) { const c = j.error?.code; console.log('Untis', method, c); throw krach('quelle', 502, [-8504, -8502, -8998].includes(c) ? `WebUntis lehnt den Zugang ab. Prüfe Benutzer und Schlüssel${eigen ? '' : ' in UNTIS'}.` : c === -8500 ? `WebUntis kennt die Schule nicht. Prüfe ${eigen ? 'den Text' : 'UNTIS'}.` : klasse && c === -8509 ? 'Dieser Zugang darf den Plan der Klasse nicht sehen.' : `WebUntis hat die Anfrage abgelehnt${c ? ` (Code ${c})` : ''}.`); } return j.result;
  };
  const a = await frag('getUserData2017', { elementId: 0, deviceOs: 'AND', deviceOsVersion: '' }), u = a.userData || {}, md = a.masterData || {}, tag = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10), h = tag(0);
  let id = u.elemId, type = u.elemType; if (!type || !(id > 0)) { const k = (md.klassen || []).find((x) => x.name?.toLowerCase() === z.user.toLowerCase()); id = u.klassenIds?.[0] || k?.id; type = 'CLASS'; } if (klasse) { id = klasse; type = 'CLASS'; } if (!id) throw krach('quelle', 502, 'WebUntis zeigt diesem Zugang keinen Stundenplan.');
  let startDate = tag(-7), endDate = tag(28); const j = (md.schoolyears || []).find((x) => x.startDate <= h && x.endDate >= h); if (j) { if (startDate < j.startDate) startDate = j.startDate; if (endDate > j.endDate) endDate = j.endDate; }
  const t = await frag('getTimetable2017', { id, type, startDate, endDate, masterDataTimestamp: 0, timetableTimestamp: 0, timetableTimestamps: [] }), M = (n) => new Map([...(md[n] || []), ...(t.masterData?.[n] || [])].map((x) => [x.id, x])), F = M('subjects'), R = M('rooms');
  const d = (t.timetable?.periods || []).filter((p) => !(p.is || []).some((x) => /OFFICE|BREAK/.test(x))).map((p) => {
    const e = (n) => (p.elements || []).filter((x) => x.type === n), f = e('SUBJECT').map((x) => F.get(x.id) || F.get(x.orgId)).filter(Boolean), r = e('ROOM').map((x) => R.get(x.id)?.name).filter(Boolean), is = p.is || [], tx = p.text || {};
    return { id: 'u' + p.id, tag: p.startDateTime.slice(0, 10), von: p.startDateTime.slice(11, 16), bis: p.endDateTime.slice(11, 16), t: f.map((x) => x.longName || x.name).join(', ') || tx.lesson || tx.info || 'Stunde', kurz: f.map((x) => x.name).join(' '), ort: r.join(', '), x: [is.includes('EXAM') ? 'Prüfung' : '', tx.substitution, tx.info, f.length ? tx.lesson : ''].filter(Boolean).join(' · '), weg: is.includes('CANCELLED'), anders: is.includes('IRREGULAR') };
  }).sort((q, w) => (q.tag + q.von < w.tag + w.von ? -1 : 1));
  const o = { art: type, stunden: d, id, klassen: (md.klassen || []).filter((k) => k.id && k.name && k.active !== false).map((k) => ({ id: k.id, n: k.name })).slice(0, 200) }; if (ut.size > 40) ut = new Map(); ut.set(merk, { zeit: Date.now(), d: o }); return o;
}
async function igToken(env) { return (await env.SPEICHER?.get('ig')) || env.INSTAGRAM_TOKEN; }
async function instagram(env) {
  if (!env.INSTAGRAM_TOKEN) throw krach('einrichten', 501); const t = await igToken(env), G = async (x) => { const r = await fetch(`https://graph.instagram.com/${x}&access_token=${encodeURIComponent(t)}`, { signal: AbortSignal.timeout(15000) }); if (!r.ok) throw krach('quelle', 502, 'Instagram lehnt den Zugang ab. Der Token gilt 60 Tage, erstelle einen neuen.'); return r.json(); };
  const [a, m] = await Promise.all([G('me?fields=username,followers_count,media_count'), G('me/media?limit=20&fields=id,caption,media_type,permalink,timestamp,like_count,comments_count').catch(() => ({ data: [] }))]); return { name: a.username, abos: a.followers_count, beitraege: a.media_count, medien: m.data };
}

/* ---------- Push-Mitteilungen (Web Push nach RFC 8291 und 8292) ---------- */
const PUSHHOST = /(^|\.)(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/;
let vk = null;
async function vapid(env) {
  if (vk) return vk; let j = await env.SPEICHER.get('vapid', 'json');
  if (!j) { const k = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']); j = { priv: await crypto.subtle.exportKey('jwk', k.privateKey), pub: zu64(await crypto.subtle.exportKey('raw', k.publicKey)) }; await env.SPEICHER.put('vapid', JSON.stringify(j)); }
  return (vk = { pub: j.pub, key: await crypto.subtle.importKey('jwk', j.priv, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']) });
}
const hkdf = async (salt, ikm, info, n) => new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']), n * 8));
const kette = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
async function verschluessle(abo, text) {
  const ua = b64(abo.keys.p256dh), auth = b64(abo.keys.auth), k = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']), as = new Uint8Array(await crypto.subtle.exportKey('raw', k.publicKey)), geheim = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', ua, { name: 'ECDH', namedCurve: 'P-256' }, false, []) }, k.privateKey, 256));
  const ikm = await hkdf(auth, geheim, kette(enc.encode('WebPush: info\0'), ua, as), 32), salt = crypto.getRandomValues(new Uint8Array(16)), cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16), nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']), kette(enc.encode(text), new Uint8Array([2])))); return kette(salt, new Uint8Array([0, 0, 16, 0, 65]), as, c);
}
async function sende(env, abo, o) {
  const v = await vapid(env), u = new URL(abo.endpoint), h = zu64(enc.encode('{"typ":"JWT","alg":"ES256"}')) + '.' + zu64(enc.encode(JSON.stringify({ aud: u.origin, exp: Math.floor(Date.now() / 1000) + 43200, sub: SEITE }))), s = zu64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, v.key, enc.encode(h)));
  const r = await fetch(abo.endpoint, { method: 'POST', headers: { 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '1800', Urgency: 'high', Authorization: `vapid t=${h}.${s}, k=${v.pub}` }, body: await verschluessle(abo, JSON.stringify(o)) }); return r.status;
}
const alles = async (env) => (await env.SPEICHER.get('push', 'json')) || {};
async function push(env, uid, art, b) {
  if (!env.SPEICHER) throw krach('einrichten', 501); const a = await alles(env), m = (a[uid] ||= { abos: [], plan: {}, gesagt: {} });
  if (art === 'an') { const x = b.abo; if (!x?.endpoint || !PUSHHOST.test(new URL(x.endpoint).hostname) || !x.keys?.p256dh || !x.keys?.auth) throw krach('anfrage'); m.abos = [...m.abos.filter((q) => q.endpoint !== x.endpoint), { endpoint: x.endpoint, keys: { p256dh: x.keys.p256dh, auth: x.keys.auth } }].slice(-6); } else if (art === 'aus') { m.abos = m.abos.filter((q) => q.endpoint !== b.endpoint); if (!m.abos.length) delete a[uid]; } else if (art === 'plan') {
    const T = (s, n) => String(s || '').slice(0, n); m.plan = { ab: Math.max(1, Math.min(30, +b.ab || 3)), erinnerungen: (b.erinnerungen || []).slice(0, 80).map((e) => ({ id: T(e.id, 60), um: +e.um || 0, titel: T(e.titel, 120), text: T(e.text, 200) })).filter((e) => e.um > Date.now() - 6e4), bus: (b.bus || []).slice(0, 10).map((f) => ({ stop: T(f.stop, 40), linie: T(f.linie, 10), richtung: T(f.richtung, 60), name: T(f.name, 60), tage: (f.tage || []).map(Number).slice(0, 7), ziele: (f.ziele || []).filter((z) => /^\d\d:\d\d$/.test(z)).slice(0, 6), frei: (f.frei || []).slice(0, 40).map((x) => [T(x[0], 10), T(x[1], 10)]) })) };
  } else if (art === 'test') { const s = await Promise.all(m.abos.map((x) => sende(env, x, { titel: 'Tagwerk', text: 'Mitteilungen funktionieren.' }).catch(() => 0))); return { ok: s.filter((x) => x >= 200 && x < 300).length, status: s }; } else throw krach('anfrage');
  await env.SPEICHER.put('push', JSON.stringify(a)); return { ok: true };
}
const berlin = (d) => { const o = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d).map((x) => [x.type, x.value])); return { tag: `${o.year}-${o.month}-${o.day}`, zeit: `${o.hour}:${o.minute}`, min: +o.hour * 60 + +o.minute, wt: (new Date(`${o.year}-${o.month}-${o.day}T12:00:00Z`).getUTCDay() + 6) % 7 }; };
async function abfahrten(stop, linie, richtung) {
  const j = await (await fetch(`https://efa.mvv-muenchen.de/ng/XML_DM_REQUEST?outputFormat=rapidJSON&language=de&type_dm=any&name_dm=${encodeURIComponent(stop)}&mode=direct&useRealtime=1&depType=stopEvents&limit=40`, { signal: AbortSignal.timeout(12000) })).json();
  return (j.stopEvents || []).filter((e) => String(e.transportation?.number || e.transportation?.disassembledName) === linie && (!richtung || (e.transportation?.destination?.name || '').toLowerCase().includes(richtung.toLowerCase()))).map((e) => ({ soll: e.departureTimePlanned, spaet: Math.round((new Date(e.departureTimeEstimated || e.departureTimePlanned) - new Date(e.departureTimePlanned)) / 6e4), aus: !!e.isCancelled || (e.realtimeStatus || []).some((x) => /CANCEL/i.test(x)) }));
}
async function runde(env, jetzt = new Date()) {
  if (!env.SPEICHER) return; const a = await alles(env); let neu = false; const b = berlin(jetzt), cache = new Map();
  for (const uid of Object.keys(a)) {
    const m = a[uid]; if (!m.abos?.length) continue; const raus = []; m.gesagt ||= {};
    for (const e of m.plan.erinnerungen || []) if (e.um <= +jetzt) raus.push({ titel: e.titel, text: e.text, id: e.id }); if (raus.length) { m.plan.erinnerungen = m.plan.erinnerungen.filter((e) => e.um > +jetzt); neu = true; }
    if (b.min % 2 === 0) for (const f of m.plan.bus || []) {
      if (!f.tage.includes(b.wt) || (f.frei || []).some(([v, z]) => b.tag >= v && b.tag <= z)) continue; const Z = f.ziele.filter((z) => { const n = +z.slice(0, 2) * 60 + +z.slice(3) - b.min; return n <= 30 && n >= -10; }); if (!Z.length) continue;
      const k = f.stop + f.linie + f.richtung; if (!cache.has(k)) cache.set(k, await abfahrten(f.stop, f.linie, f.richtung).catch(() => null)); const l = cache.get(k); if (!l) continue;
      for (const z of Z) { const x = l.find((q) => berlin(new Date(q.soll)).zeit === z); if (!x) continue; const s = `${b.tag} ${z}`, alt = m.gesagt[s]; if (x.aus ? alt !== 'aus' : x.spaet >= m.plan.ab && (alt === undefined || alt === 'aus' || Math.abs(x.spaet - alt) >= 3)) { m.gesagt[s] = x.aus ? 'aus' : x.spaet; neu = true; raus.push({ titel: x.aus ? `${f.linie} um ${z} fällt aus` : `${f.linie} um ${z}: ${x.spaet} Min. später`, text: `${f.name} Richtung ${f.richtung}`, id: 'bus' + z, bus: 1 }); } }
    }
    for (const k of Object.keys(m.gesagt)) if (k.slice(0, 10) < b.tag) { delete m.gesagt[k]; neu = true; }
    for (const o of raus) for (const x of [...m.abos]) { const s = await sende(env, x, o).catch(() => 0); if (s === 404 || s === 410) { m.abos = m.abos.filter((q) => q !== x); neu = true; } }
  }
  if (neu) await env.SPEICHER.put('push', JSON.stringify(a));
  if (env.INSTAGRAM_TOKEN && b.wt === 0 && b.zeit === '04:10') { const r = await fetch(`https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(await igToken(env))}`).catch(() => null), j = r?.ok && (await r.json()); if (j?.access_token) await env.SPEICHER.put('ig', j.access_token); }
}

/* ---------- Prüfung für die Glocke: gelten die Schlüssel noch, antworten die Dienste? ---------- */
const PRUEFZEITEN = ['02:00', '06:00', '10:00', '18:00'];
export async function pruefe(env) {
  const P = [], teil = async (id, name, da, f) => {
    const p = { id, name, art: 'aus', text: 'nicht eingerichtet' }; P.push(p); if (!da) return;
    try { p.text = (await f()) || 'läuft'; p.art = 'gut'; } catch (e) { p.text = e?.text || 'Antwortet gerade nicht. Das gibt sich meist von selbst.'; p.art = /lehnt|abgelaufen|Prüfe|unvollständig/.test(p.text) ? 'fehler' : 'warn'; }
  };
  const schluessel = (n, url, headers) => async () => { let r; try { r = await fetch(url, { headers, signal: AbortSignal.timeout(12000) }); } catch { throw krach('quelle', 502); } if ([400, 401, 403].includes(r.status)) throw krach('quelle', 502, `${n} lehnt den Schlüssel ab. Erstelle einen neuen.`); if (!r.ok && r.status !== 429) throw krach('quelle', 502); return 'Schlüssel gültig'; };
  await Promise.all([
    teil('garmin', 'Garmin', env.GARMIN_KEY, async () => { await garminToken(env, true); return 'Schlüssel gültig'; }),
    teil('untis', 'WebUntis', env.UNTIS, async () => { ut = new Map(); return `Zugang gültig, ${(await untis(env)).stunden.length} Stunden in den nächsten Wochen`; }),
    teil('ki', 'KI bei Cloudflare', env.AI, async () => { try { await env.AI.run(GEMMA, { messages: [{ role: 'user', content: 'Antworte nur mit: ok' }], max_completion_tokens: 5, chat_template_kwargs: { enable_thinking: false } }); } catch (e) { throw krach('ki', 502, /3036|neuron|daily free/i.test(String(e?.message)) ? 'Das Tageskontingent ist aufgebraucht. Um 1 Uhr (Sommerzeit 2 Uhr) gibt es neues.' : 'Das Modell antwortet gerade nicht.'); } }),
    teil('mvv', 'Echtzeit vom MVV', true, async () => { await abfahrten('de:09162:2', '', ''); }),
    teil('youtube', 'YouTube', env.YOUTUBE_KEY, async () => { await youtube(env, { pfad: 'videos', p: { part: 'id', id: 'jNQXAC9IVRw' } }); return 'Schlüssel gültig'; }),
    teil('instagram', 'Instagram', env.INSTAGRAM_TOKEN, async () => { await instagram(env); return 'Zugang gültig'; }),
    ...(env.CLAUDE_KEY ? [teil('claude', 'Claude', 1, schluessel('Claude', 'https://api.anthropic.com/v1/models?limit=1', { 'x-api-key': env.CLAUDE_KEY.trim(), 'anthropic-version': '2023-06-01' }))] : []),
    ...(env.GROQ_KEY ? [teil('groq', 'Groq', 1, schluessel('Groq', 'https://api.groq.com/openai/v1/models', { Authorization: 'Bearer ' + env.GROQ_KEY }))] : []),
    ...(env.OPENROUTER_KEY ? [teil('openrouter', 'OpenRouter', 1, schluessel('OpenRouter', 'https://openrouter.ai/api/v1/key', { Authorization: 'Bearer ' + env.OPENROUTER_KEY }))] : []),
    ...(env.GEMINI_KEY ? [teil('gemini', 'Gemini', 1, schluessel('Gemini', 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1', { 'x-goog-api-key': env.GEMINI_KEY }))] : []),
  ]);
  const o = { zeit: Date.now(), punkte: P }; await env.SPEICHER?.put('pruefung', JSON.stringify(o)); return o;
}
async function pruefung(env, { ab }) { const a = await env.SPEICHER?.get('pruefung', 'json'); return a?.zeit >= (+ab || Infinity) ? a : pruefe(env); }

/* ---------- Eingang ---------- */
export default {
  async fetch(req, env, ctx) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: kopf });
    if (req.method !== 'POST') return antwort({ info: 'Tagwerk-Worker läuft', version: 10, claude: !!env.CLAUDE_KEY && !!ids(env.ERLAUBT).length, freunde: !!codes(env).length, freundeKi: !!codes(env).length && !!env.SPEICHER && !!env.AI, ki: !!env.AI, anbieter: KETTE.filter((a) => da(env, a) && (!a.eigen || ids(env.ERLAUBT).length)).map((a) => a.n), youtube: !!env.YOUTUBE_KEY, garmin: !!env.GARMIN_KEY && !!ids(env.ERLAUBT).length, untis: !!untisDaten(env.UNTIS) && !!ids(env.ERLAUBT).length, instagram: !!env.INSTAGRAM_TOKEN && !!ids(env.ERLAUBT).length, erlaubt: !!ids(env.ERLAUBT).length, push: env.SPEICHER ? (await vapid(env).catch(() => null))?.pub || '' : '' });
    if (req.headers.get('Origin') !== SEITE) return antwort({ fehler: 'seite' }, 403);
    try {
      const uid = await konto((req.headers.get('Authorization') || '').replace(/^Bearer /, '')); if (!uid) throw krach('login', 401);
      const liste = ids(env.ERLAUBT), code = (req.headers.get('X-Einladung') || '').trim().slice(0, 200), gast = !!code, frei = !gast && liste.includes(uid); if (gast) await einlass(env, uid, code); else if (liste.length && !frei) throw krach('konto', 403);
      if (+(req.headers.get('Content-Length') || 0) > 12e6) throw krach('gross', 413);
      let b; try { b = await req.json(); } catch { throw krach('anfrage'); } const pfad = new URL(req.url).pathname.replace(/^\/+|\/+$/g, ''); let r;
      const privat = () => { if (!frei) throw krach('konto', 403, 'Trag zuerst deine Konto-ID im Worker unter ERLAUBT ein.'); };
      const Z = (a) => zaehle(uid, a, gast);
      if (gast && !['ki', 'hoer', 'hole', 'untis', 'gast'].includes(pfad)) throw krach('konto', 403, 'Das gibt es auf dieser Seite nicht.');
      if (pfad === 'gast') { Z('hole'); const s = await gastStand(env); r = { ok: true, untis: !!untisDaten(env.UNTIS), ki: !!env.SPEICHER && !!env.AI, anteil: Math.min(100, Math.round(Math.max(s.n / NEURONS, s.a / ANTWORTEN) * 100)), plaetze: PLAETZE, belegt: gaeste?.size || 0 }; } else if (pfad === '') { Z('ki'); const bl = Array.isArray(b?.bilder) ? b.bilder : []; if (typeof b?.text !== 'string' || !b.text) throw krach('anfrage'); r = await ki(env, { verlauf: [{ role: 'user', content: bl.length ? [{ type: 'text', text: b.text }, ...bl.map((url) => ({ type: 'image_url', image_url: { url } }))] : b.text }], stufe: 'stark', max: 8000, warm: 0.3 }); } else if (pfad === 'ki') { Z('ki'); r = await ki(env, b, gast, ctx, frei, Z); } else if (pfad === 'hoer') { Z('hoer'); r = await hoer(env, b, gast); } else if (pfad === 'hole') { Z('hole'); r = await hole(env, b, gast ? 'gast' : frei); } else if (pfad === 'youtube') { Z('youtube'); r = await youtube(env, b); } else if (pfad === 'garmin') { privat(); Z('garmin'); r = await garmin(env, b); } else if (pfad === 'verbrauch') { privat(); Z('hole'); r = await verbrauch(env); } else if (pfad === 'pruefung') { privat(); Z('push'); r = await pruefung(env, b); } else if (pfad === 'untis') { if (!gast) privat(); Z('hole'); r = await untis(env, b); } else if (pfad === 'instagram') { privat(); Z('garmin'); r = await instagram(env); } else if (/^push\/(an|aus|plan|test)$/.test(pfad)) { privat(); Z('push'); r = await push(env, uid, pfad.slice(5), b); } else throw krach('anfrage', 404);
      return r instanceof Response ? r : antwort(r);
    } catch (e) { if (!e?.fehler) console.log(String(e?.message || e).slice(0, 200)); return antwort({ fehler: e?.fehler || 'intern', ...(e?.text ? { text: e.text } : {}) }, e?.status || 500); }
  },
  async scheduled(_ereignis, env, ctx) { ctx.waitUntil(Promise.allSettled([runde(env), ...(env.SPEICHER && PRUEFZEITEN.includes(berlin(new Date()).zeit) ? [pruefe(env)] : [])])); },
};
