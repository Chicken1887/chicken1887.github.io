/* Worker „claude-pro“, Version 2. Startet auf Wunsch eine Aufgabe in Claude, die über das eigene Pro-Abo läuft, und bewahrt die Antwort auf, bis Tagwerk sie abholt.
   Neu in Version 2: Zu einem Auftrag können Anlagen gehören, zum Beispiel Bilder der Notenzeilen. Sie werden gelöscht, sobald die Antwort da ist.
   Er ist absichtlich vom Worker „edu-ki“ getrennt: Die Seite der Freunde kennt ihn nicht, und kein anderer KI-Weg wechselt von selbst hierher.
   Schlüssel stehen NIE in diesem Code, sondern unter Settings > Variables and Secrets.

   Binding:   DB           D1-Datenbank (die Tabellen legt der Worker selbst an)
   Secrets:   ERLAUBT      deine Konto-ID aus Tagwerk. Ohne sie darf niemand etwas
              START_URL    Adresse der Aufgabe in Claude, endet auf /fire
              START_TOKEN  Schlüssel dieser Aufgabe */
const VERSION = 2, SEITE = 'https://chicken1887.github.io', PROJEKT = 'edu-app-45a30';
const GRENZE = 5;                                    // Starts pro Tag. Schützt dein Pro-Kontingent
const TAGE = 3, MAX_AUFTRAG = 60000, MAX_ANTWORT = 400000, MAX_ANLAGE = 900000, MAX_ANLAGEN = 60;

const JWKS = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const ZIEL = /^https:\/\/api\.anthropic\.com\/v1\/claude_code\/routines\/[\w-]+\/fire$/;      // der Schlüssel darf nirgendwo anders hin
const kopf = { 'Access-Control-Allow-Origin': SEITE, 'Access-Control-Allow-Headers': 'authorization,content-type', 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Max-Age': '86400', 'Cache-Control': 'no-store', Vary: 'Origin' };
const antwort = (j, status = 200) => Response.json(j, { status, headers: kopf });
const krach = (fehler, status, text) => Object.assign(new Error(fehler), { fehler, status, text });
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const zufall = (n) => hex(crypto.getRandomValues(new Uint8Array(n))), abdruck = async (t) => hex(await crypto.subtle.digest('SHA-256', enc.encode(t)));
const heute = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });

/* Anmeldung: Token von Firebase prüfen (Unterschrift, Projekt, Ablauf) und mit ERLAUBT vergleichen */
let keys = null, keysBis = 0;
async function konto(token) {
  try {
    const [h, p, s] = token.split('.'), k0 = JSON.parse(dec.decode(b64(h))), d = JSON.parse(dec.decode(b64(p))), jetzt = Date.now() / 1000;
    if (k0.alg !== 'RS256' || d.aud !== PROJEKT || d.iss !== 'https://securetoken.google.com/' + PROJEKT || !d.sub || !(d.exp > jetzt) || d.iat > jetzt + 300) return null;
    if (!keys || Date.now() > keysBis || !keys.some((k) => k.kid === k0.kid)) { keys = (await (await fetch(JWKS)).json()).keys; keysBis = Date.now() + 3600e3; }
    const k = keys.find((x) => x.kid === k0.kid); if (!k) return null;
    const key = await crypto.subtle.importKey('jwk', k, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    return await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64(s), enc.encode(h + '.' + p)) ? d.sub : null;
  } catch { return null; }
}

let angelegt = false;
async function db(env) {
  if (!env.DB) throw krach('einrichten', 501, 'Im Worker claude-pro fehlt noch die Datenbank (Binding DB).');
  if (!angelegt) { await env.DB.batch([env.DB.prepare('CREATE TABLE IF NOT EXISTS auftrag (id TEXT PRIMARY KEY, uid TEXT NOT NULL, code TEXT NOT NULL, zustand TEXT NOT NULL, art TEXT NOT NULL, zeit INTEGER NOT NULL, fertig INTEGER, sitzung TEXT, antwort TEXT)'), env.DB.prepare('CREATE TABLE IF NOT EXISTS anlage (id TEXT PRIMARY KEY, uid TEXT NOT NULL, auftrag TEXT, name TEXT NOT NULL, zeit INTEGER NOT NULL, daten TEXT NOT NULL)'), env.DB.prepare('CREATE TABLE IF NOT EXISTS tage (tag TEXT NOT NULL, uid TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (tag, uid))')]); angelegt = true; }
  return env.DB;
}
const benutzt = async (D, uid) => (await D.prepare('SELECT n FROM tage WHERE tag = ? AND uid = ?').bind(heute(), uid).first())?.n || 0;
const bereit = (env) => ZIEL.test((env.START_URL || '').trim()) && !!env.START_TOKEN?.trim();

/* Eine Anlage hinterlegen, bevor der Auftrag startet. Was nach einem Tag keiner abgeholt hat, wird gelöscht */
async function anlage(env, uid, b) {
  if (!/^[\w.-]{1,80}$/.test(b?.name || '') || typeof b.daten !== 'string' || !b.daten) throw krach('anfrage', 400); if (b.daten.length > MAX_ANLAGE) throw krach('gross', 413, 'Ein Bild ist zu groß für Claude Pro.');
  const D = await db(env); await D.prepare('DELETE FROM anlage WHERE zeit < ?').bind(Date.now() - 864e5).run();
  const n = (await D.prepare('SELECT COUNT(*) AS n FROM anlage WHERE uid = ? AND auftrag IS NULL').bind(uid).first())?.n || 0; if (n >= 2 * MAX_ANLAGEN) throw krach('viele', 429, 'Es liegen noch zu viele Bilder bereit. Versuch es morgen noch einmal.');
  const id = zufall(8); await D.prepare('INSERT INTO anlage (id, uid, name, zeit, daten) VALUES (?, ?, ?, ?, ?)').bind(id, uid, b.name, Date.now(), b.daten).run(); return { id };
}

async function starte(env, uid, b) {
  if (typeof b?.text !== 'string' || !b.text.trim() || !/^[a-z]{2,20}$/.test(b.art || '')) throw krach('anfrage', 400);
  if (b.text.length > MAX_AUFTRAG) throw krach('gross', 413, 'Der Auftrag ist zu lang für Claude Pro.');
  if (!bereit(env)) throw krach('einrichten', 501, 'Im Worker claude-pro fehlen noch START_URL oder START_TOKEN.');
  const an = (Array.isArray(b.anlagen) ? b.anlagen : []).filter((x) => /^[0-9a-f]{16}$/.test(x)).slice(0, MAX_ANLAGEN);
  const D = await db(env), tag = heute(), id = zufall(8), code = zufall(24);
  const z = await D.prepare('INSERT INTO tage (tag, uid, n) VALUES (?, ?, 1) ON CONFLICT (tag, uid) DO UPDATE SET n = n + 1 WHERE n < ? RETURNING n').bind(tag, uid, GRENZE).first();
  if (!z) throw krach('limit', 429, `Für heute sind alle ${GRENZE} Starts verbraucht. Morgen geht es weiter.`);
  await D.batch([D.prepare('DELETE FROM auftrag WHERE zeit < ?').bind(Date.now() - TAGE * 864e5), D.prepare('INSERT INTO auftrag (id, uid, code, zustand, art, zeit) VALUES (?, ?, ?, ?, ?, ?)').bind(id, uid, await abdruck(code), 'laeuft', b.art, Date.now()), ...(an.length ? [D.prepare(`UPDATE anlage SET auftrag = ? WHERE uid = ? AND auftrag IS NULL AND id IN (${an.map(() => '?').join(',')})`).bind(id, uid, ...an)] : [])]);
  let r, j = {}; try { r = await fetch(env.START_URL.trim(), { method: 'POST', signal: AbortSignal.timeout(40000), headers: { Authorization: 'Bearer ' + env.START_TOKEN.trim(), 'Content-Type': 'application/json', 'anthropic-version': '2023-06-01', 'anthropic-beta': 'experimental-cc-routine-2026-04-01' }, body: JSON.stringify({ text: `Auftrag: ${id}\nCode: ${code}\nArt: ${b.art}${an.length ? `\nAnlagen: ${an.length}` : ''}\n\nAufgabe:\n${b.text}` }) }); j = await r.json().catch(() => ({})); } catch {}
  if (!r?.ok) {
    await D.batch([D.prepare('DELETE FROM auftrag WHERE id = ?').bind(id), D.prepare('DELETE FROM anlage WHERE auftrag = ?').bind(id), D.prepare('UPDATE tage SET n = n - 1 WHERE tag = ? AND uid = ? AND n > 0').bind(tag, uid)]);
    console.log('Start abgelehnt', r?.status, String(j?.error?.message || '').slice(0, 200));
    throw krach('claude', 502, { 400: 'Die Aufgabe in Claude ist pausiert oder nimmt den Auftrag nicht an.', 401: 'Claude nimmt den Schlüssel nicht an. Prüfe START_TOKEN im Worker claude-pro.', 403: 'Dein Claude-Konto darf diese Aufgabe gerade nicht starten.', 404: 'Claude findet die Aufgabe nicht. Prüfe START_URL im Worker claude-pro.', 429: 'Claude nimmt gerade keine Starts an. Dein Pro-Kontingent oder das Stundenlimit ist aufgebraucht.' }[r?.status] || 'Claude war gerade nicht erreichbar. Es wurde nichts verbraucht.');
  }
  const sitzung = /^https:\/\/claude\.ai\//.test(j.claude_code_session_url || '') ? j.claude_code_session_url : null;
  await D.prepare('UPDATE auftrag SET sitzung = ? WHERE id = ?').bind(sitzung, id).run();
  return { id, sitzung, frei: GRENZE - z.n };
}

/* Claude holt die Anlagen mit demselben Einmal-Code, solange der Auftrag läuft. Ohne X-Name kommt die Liste der Namen */
async function anlagen(req, env) {
  const id = req.headers.get('X-Auftrag') || '', code = req.headers.get('X-Code') || '', name = req.headers.get('X-Name') || ''; if (!/^[0-9a-f]{16}$/.test(id) || !/^[0-9a-f]{48}$/.test(code)) return antwort({ fehler: 'code' }, 403);
  const D = await db(env), da = await D.prepare("SELECT id FROM auftrag WHERE id = ? AND code = ? AND zustand = 'laeuft' AND zeit > ?").bind(id, await abdruck(code), Date.now() - 864e5).first(); if (!da) return antwort({ fehler: 'code' }, 403);
  if (!name) return new Response((await D.prepare('SELECT name FROM anlage WHERE auftrag = ? ORDER BY name').bind(id).all()).results.map((x) => x.name).join('\n') + '\n', { headers: { ...kopf, 'Content-Type': 'text/plain; charset=utf-8' } });
  const x = await D.prepare('SELECT daten FROM anlage WHERE auftrag = ? AND name = ?').bind(id, name).first(); return x ? new Response(x.daten, { headers: { ...kopf, 'Content-Type': 'text/plain; charset=utf-8' } }) : antwort({ fehler: 'fehlt' }, 404);
}

/* Rückweg: Claude schickt die Antwort mit dem Einmal-Code aus dem Auftrag. Der Code gilt nur für diesen Auftrag und nur ein Mal */
async function ergebnis(req, env) {
  const id = req.headers.get('X-Auftrag') || '', code = req.headers.get('X-Code') || '';
  if (!/^[0-9a-f]{16}$/.test(id) || !/^[0-9a-f]{48}$/.test(code)) return antwort({ fehler: 'code' }, 403);
  if (+(req.headers.get('Content-Length') || 0) > MAX_ANTWORT) return antwort({ fehler: 'gross' }, 413);
  const t = (await req.text()).trim(); if (!t) return antwort({ fehler: 'leer' }, 400); if (enc.encode(t).length > MAX_ANTWORT) return antwort({ fehler: 'gross' }, 413);
  const x = await (await db(env)).prepare("UPDATE auftrag SET zustand = 'fertig', antwort = ?, fertig = ? WHERE id = ? AND code = ? AND zustand = 'laeuft' AND zeit > ? RETURNING id").bind(t, Date.now(), id, await abdruck(code), Date.now() - 864e5).first();
  if (x) await env.DB.prepare('DELETE FROM anlage WHERE auftrag = ?').bind(id).run();
  return x ? antwort({ ok: true }) : antwort({ fehler: 'code' }, 403);
}

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: kopf });
    const pfad = new URL(req.url).pathname.replace(/^\/+|\/+$/g, '');
    if (req.method !== 'POST') return antwort({ info: 'Der Worker läuft', version: VERSION });      // verrät Fremden nichts über den Stand
    try {
      if (pfad === 'ergebnis') return await ergebnis(req, env);
      if (pfad === 'anlagen') return await anlagen(req, env);
      if (req.headers.get('Origin') !== SEITE) throw krach('seite', 403);
      const erlaubt = String(env.ERLAUBT || '').split(/[\s,;]+/).filter(Boolean), uid = await konto((req.headers.get('Authorization') || '').replace(/^Bearer /, ''));
      if (!uid) throw krach('login', 401); if (!erlaubt.includes(uid)) throw krach('konto', 403);
      let b; try { b = JSON.parse(await req.text() || '{}'); } catch { throw krach('anfrage', 400); }
      if (pfad === 'stand') { const n = env.DB ? await benutzt(await db(env), uid) : 0; return antwort({ ok: true, version: VERSION, bereit: !!env.DB && bereit(env), db: !!env.DB, url: ZIEL.test((env.START_URL || '').trim()), schluessel: !!env.START_TOKEN?.trim(), frei: Math.max(0, GRENZE - n), grenze: GRENZE }); }
      if (pfad === 'anlage') return antwort(await anlage(env, uid, b));
      if (pfad === 'start') return antwort(await starte(env, uid, b));
      const ids = (Array.isArray(b.ids) ? b.ids : []).filter((x) => /^[0-9a-f]{16}$/.test(x)).slice(0, 20), fr = ids.map(() => '?').join(',');
      if (!ids.length) throw krach('anfrage', 400);
      if (pfad === 'holen') return antwort({ auftraege: (await (await db(env)).prepare(`SELECT id, zustand, art, zeit, fertig, sitzung, antwort FROM auftrag WHERE uid = ? AND id IN (${fr})`).bind(uid, ...ids).all()).results });
      if (pfad === 'weg') { const D = await db(env); await D.batch([D.prepare(`DELETE FROM auftrag WHERE uid = ? AND id IN (${fr})`).bind(uid, ...ids), D.prepare(`DELETE FROM anlage WHERE uid = ? AND auftrag IN (${fr})`).bind(uid, ...ids)]); return antwort({ ok: true }); }
      throw krach('pfad', 404);
    } catch (e) { if (!e?.fehler) console.log(String(e?.message || e).slice(0, 200)); return antwort({ fehler: e?.fehler || 'intern', ...(e?.text ? { text: e.text } : {}) }, e?.status || 500); }
  },
};
