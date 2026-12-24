// Edu-KI: nimmt Anfragen von Edu an, prüft die Anmeldung und fragt ein Modell von Cloudflare Workers AI.
// Einrichten: Worker anlegen, diesen Code einfügen, Binding "Workers AI" mit dem Namen AI hinzufügen.
const SEITE = 'https://chicken1887.github.io';       // nur diese Seite darf den Worker benutzen
const PROJEKT = 'edu-app-45a30';                     // Firebase-Projekt der Konten
const MODELL = '@cf/google/gemma-4-26b-a4b-it';
const PRO_TAG = 60;                                  // Anfragen pro Konto und Tag (ungefähr, zählt je Server)

const JWKS = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
let keys = null, keysBis = 0, zaehler = new Map(), tag = '';

const kopf = { 'Access-Control-Allow-Origin': SEITE, 'Access-Control-Allow-Headers': 'authorization,content-type', 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Max-Age': '86400', Vary: 'Origin' };
const antwort = (j, status = 200) => Response.json(j, { status, headers: kopf });
const b64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const json = (s) => JSON.parse(new TextDecoder().decode(b64(s)));

// Prüft das Anmelde-Token von Firebase (Unterschrift, Projekt, Ablauf). Ergebnis: Konto-ID oder null
async function konto(token) {
  try {
    const [h, p, s] = token.split('.'), kopfteil = json(h), d = json(p), jetzt = Date.now() / 1000;
    if (kopfteil.alg !== 'RS256' || d.aud !== PROJEKT || d.iss !== 'https://securetoken.google.com/' + PROJEKT || !d.sub || !(d.exp > jetzt) || d.iat > jetzt + 300) return null;
    if (!keys || Date.now() > keysBis || !keys.some((k) => k.kid === kopfteil.kid)) {
      const r = await fetch(JWKS);
      keys = (await r.json()).keys; keysBis = Date.now() + 3600e3;
    }
    const k = keys.find((x) => x.kid === kopfteil.kid);
    if (!k) return null;
    const key = await crypto.subtle.importKey('jwk', k, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    return await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64(s), new TextEncoder().encode(h + '.' + p)) ? d.sub : null;
  } catch { return null; }
}

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: kopf });
    if (req.method !== 'POST') return antwort({ info: 'Edu-KI läuft', ki: !!env.AI });
    if (req.headers.get('Origin') !== SEITE) return antwort({ fehler: 'seite' }, 403);
    const uid = await konto((req.headers.get('Authorization') || '').replace(/^Bearer /, ''));
    if (!uid) return antwort({ fehler: 'login' }, 401);

    const heute = new Date().toISOString().slice(0, 10);
    if (tag !== heute) { tag = heute; zaehler = new Map(); }
    const n = (zaehler.get(uid) || 0) + 1;
    if (n > PRO_TAG) return antwort({ fehler: 'limit' }, 429);
    zaehler.set(uid, n);

    if (+(req.headers.get('Content-Length') || 0) > 8e6) return antwort({ fehler: 'gross' }, 413);
    let b; try { b = await req.json(); } catch { return antwort({ fehler: 'anfrage' }, 400); }
    const bilder = Array.isArray(b?.bilder) ? b.bilder : [];
    if (typeof b?.text !== 'string' || !b.text || bilder.length > 4 || !bilder.every((x) => typeof x === 'string' && x.startsWith('data:image/'))) return antwort({ fehler: 'anfrage' }, 400);
    if (b.text.length > 110000) return antwort({ fehler: 'gross' }, 413);

    try {
      const r = await env.AI.run(MODELL, {
        messages: [{ role: 'user', content: bilder.length ? [{ type: 'text', text: b.text }, ...bilder.map((url) => ({ type: 'image_url', image_url: { url } }))] : b.text }],
        max_completion_tokens: 9000, temperature: 0.3, chat_template_kwargs: { enable_thinking: false },
      });
      const text = r?.choices?.[0]?.message?.content ?? r?.response;
      if (!text) return antwort({ fehler: 'leer' }, 502);
      return antwort({ text: typeof text === 'string' ? text : JSON.stringify(text) });
    } catch (e) {
      const m = String(e?.message || e);
      console.log(m);
      return /3036|neuron|daily free/i.test(m) ? antwort({ fehler: 'voll' }, 429) : antwort({ fehler: 'ki' }, 502);
    }
  },
};
