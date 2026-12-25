/* Verbindung zu Firebase (Konten, Speicher) und Cloudflare (KI). Grundlage für neue Projekte auf dieser Seite.
   Einbinden: import { anmelden, speichern, laden, ki } from './js/verbindung.js'
   Fehler werden als { msg, code } geworfen, msg ist ein fertiger deutscher Text für die Anzeige. */

// Diese Werte sind nicht geheim. Den Schutz übernehmen die Regeln in firestore.rules.
export const FIREBASE = { apiKey: 'AIzaSyA6CfKlUZYRt9YE7KxA88djRv7E5qoH5nM', projectId: 'edu-app-45a30' };
export const KI_ADRESSE = 'https://edu-ki.f9w85j9wgk.workers.dev/';

const MERK = 'konto.v1';
const DOCS = `projects/${FIREBASE.projectId}/databases/(default)/documents`;
const FS = 'https://firestore.googleapis.com/v1/' + DOCS;
const TEXTE = {
  EMAIL_EXISTS: 'Zu dieser E-Mail-Adresse gibt es schon ein Konto. Melde dich an.',
  EMAIL_NOT_FOUND: 'E-Mail oder Passwort stimmt nicht.',
  INVALID_PASSWORD: 'E-Mail oder Passwort stimmt nicht.',
  INVALID_LOGIN_CREDENTIALS: 'E-Mail oder Passwort stimmt nicht.',
  INVALID_EMAIL: 'Das ist keine gültige E-Mail-Adresse.',
  WEAK_PASSWORD: 'Das Passwort ist zu kurz.',
  TOO_MANY_ATTEMPTS_TRY_LATER: 'Zu viele Versuche. Warte ein paar Minuten.',
  login: 'Melde dich neu an.',
  limit: 'Du hast dein KI-Limit für heute erreicht.',
  voll: 'Das kostenlose Tageskontingent der KI ist aufgebraucht. Morgen geht es wieder.',
  gross: 'Der Text ist zu lang.',
};

let sitzung = null;
try { sitzung = JSON.parse(localStorage.getItem(MERK)); } catch {}
const merken = (s) => { sitzung = s; try { s ? localStorage.setItem(MERK, JSON.stringify(s)) : localStorage.removeItem(MERK); } catch {} };
const fehler = (code, status) => ({ code, status, msg: TEXTE[code] || 'Das hat nicht geklappt. Versuch es später noch einmal.' });

async function anfrage(url, { body, token, method = 'POST', signal } = {}) {
  let r;
  try {
    r = await fetch(url, { method, signal, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body && JSON.stringify(body) });
  } catch { throw { code: signal?.aborted ? 'abgebrochen' : 'offline', msg: signal?.aborted ? 'Abgebrochen.' : 'Keine Verbindung. Prüfe dein Internet.' }; }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw fehler(j.fehler || String(j.error?.message || j[0]?.error?.message || '').split(' ')[0], r.status);
  return j;
}
const authUrl = (x) => `https://identitytoolkit.googleapis.com/v1/accounts:${x}?key=${FIREBASE.apiKey}`;
const alsSitzung = (j, email) => ({ uid: j.localId || j.user_id, email: j.email || email, tok: j.idToken || j.id_token, ref: j.refreshToken || j.refresh_token, bis: Date.now() + ((+(j.expiresIn || j.expires_in) || 3600) - 60) * 1000 });

/* ---------- Konto ---------- */
export const konto = () => sitzung && { uid: sitzung.uid, email: sitzung.email };
export async function registrieren(email, password) { merken(alsSitzung(await anfrage(authUrl('signUp'), { body: { email, password, returnSecureToken: true } }), email)); return konto(); }
export async function anmelden(email, password) { merken(alsSitzung(await anfrage(authUrl('signInWithPassword'), { body: { email, password, returnSecureToken: true } }), email)); return konto(); }
export const abmelden = () => merken(null);
export const passwortVergessen = (email) => anfrage(authUrl('sendOobCode'), { body: { requestType: 'PASSWORD_RESET', email } });

async function token() {
  if (!sitzung) throw fehler('login', 401);
  if (Date.now() < sitzung.bis) return sitzung.tok;
  const s = sitzung;
  try {
    const neu = alsSitzung(await anfrage('https://securetoken.googleapis.com/v1/token?key=' + FIREBASE.apiKey, { body: { grant_type: 'refresh_token', refresh_token: s.ref } }), s.email);
    if (sitzung === s) merken(neu);
    return neu.tok;
  } catch (e) { throw [400, 401, 403].includes(e.status) ? fehler('login', 401) : e; }
}

/* ---------- Speicher: jedes Konto hat seinen eigenen Bereich users/{uid}/items ---------- */
const pfad = (id = '') => `/users/${sitzung.uid}/items${id && '/' + encodeURIComponent(id)}`;
const lesen = (d) => { try { return JSON.parse(d.fields.json.stringValue); } catch { return null; } };

export async function speichern(id, daten) {
  const t = await token();
  await anfrage(FS + pfad(id), { method: 'PATCH', token: t, body: { fields: { json: { stringValue: JSON.stringify(daten) } } } });
}
export async function laden(id) {
  const t = await token();
  try { return lesen(await anfrage(FS + pfad(id), { method: 'GET', token: t })); } catch (e) { if (e.status === 404) return null; throw e; }
}
/* Alle Einträge, deren Name mit vorsilbe beginnt, als [{ id, daten }]. Eine eigene Vorsilbe wie "neu-" trennt sie von alten Edu-Daten. */
export async function alleLaden(vorsilbe = '') {
  const t = await token(), liste = [];
  for (let seite = ''; ;) {
    const j = await anfrage(`${FS}${pfad()}?pageSize=100${seite && '&pageToken=' + encodeURIComponent(seite)}`, { method: 'GET', token: t });
    for (const d of j.documents || []) { const id = d.name.split('/').pop(); if (id.startsWith(vorsilbe)) liste.push({ id, daten: lesen(d) }); }
    if (!(seite = j.nextPageToken || '')) return liste;
  }
}
export async function loeschen(id) { const t = await token(); await anfrage(FS + pfad(id), { method: 'DELETE', token: t }); }

/* ---------- KI über den Cloudflare-Worker (cloudflare/worker.js). bilder: bis zu 4 data:image/…-Adressen ---------- */
export async function ki(text, { bilder = [], signal } = {}) { return (await anfrage(KI_ADRESSE, { token: await token(), body: { text, bilder }, signal })).text; }
