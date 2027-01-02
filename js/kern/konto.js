/* Verbindung zu Firebase: Konten und Speicher über die REST-Schnittstellen.
   Fehler werden als { msg, code, status } geworfen, msg ist ein fertiger Text für die Anzeige. */

// Diese Werte sind nicht geheim. Den Schutz übernehmen die Regeln in firestore.rules.
export const FIREBASE = { apiKey: 'AIzaSyA6CfKlUZYRt9YE7KxA88djRv7E5qoH5nM', projectId: 'edu-app-45a30' };
const MERK = 'konto.v1', DOCS = `projects/${FIREBASE.projectId}/databases/(default)/documents`, FS = 'https://firestore.googleapis.com/v1/' + DOCS;
const TEXTE = {
  EMAIL_EXISTS: 'Zu dieser E-Mail-Adresse gibt es schon ein Konto. Melde dich an.',
  EMAIL_NOT_FOUND: 'E-Mail oder Passwort stimmt nicht.', INVALID_PASSWORD: 'E-Mail oder Passwort stimmt nicht.', INVALID_LOGIN_CREDENTIALS: 'E-Mail oder Passwort stimmt nicht.',
  INVALID_EMAIL: 'Das ist keine gültige E-Mail-Adresse.', WEAK_PASSWORD: 'Das Passwort ist zu kurz.', PASSWORD_DOES_NOT_MEET_REQUIREMENTS: 'Das Passwort ist zu einfach.',
  USER_DISABLED: 'Dieses Konto ist gesperrt.', TOO_MANY_ATTEMPTS_TRY_LATER: 'Zu viele Versuche. Warte ein paar Minuten.', login: 'Bitte melde dich neu an.',
};
export const fehler = (code, status, st) => ({ code, status, st, msg: TEXTE[code] || 'Das hat nicht geklappt. Versuch es später noch einmal.' });

let sitzung = null; const hoerer = new Set();
try { sitzung = JSON.parse(localStorage.getItem(MERK)); } catch {}
const merken = (s) => { const alt = sitzung?.uid; sitzung = s; try { s ? localStorage.setItem(MERK, JSON.stringify(s)) : localStorage.removeItem(MERK); } catch {} if (alt !== s?.uid) hoerer.forEach((f) => f(konto())); };
export const konto = () => sitzung && { uid: sitzung.uid, email: sitzung.email };
export const beiKonto = (f) => { hoerer.add(f); return () => hoerer.delete(f); };
addEventListener('storage', (e) => { if (e.key === MERK) { const alt = sitzung?.uid; try { sitzung = JSON.parse(e.newValue); } catch {} if (alt !== sitzung?.uid) hoerer.forEach((f) => f(konto())); } });

export async function anfrage(url, { body, token, method = 'POST', signal, kopf } = {}) {
  let r;
  try {
    r = await fetch(url, { method, signal: signal || AbortSignal.timeout?.(45000), headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: 'Bearer ' + token } : {}), ...kopf }, body: body && JSON.stringify(body) });
  } catch { throw { code: signal?.aborted ? 'abgebrochen' : 'offline', msg: signal?.aborted ? 'Abgebrochen.' : 'Keine Verbindung. Prüfe dein Internet.' }; }
  const j = await r.json().catch((e) => { if (r.ok && e?.name !== 'SyntaxError') throw { code: signal?.aborted ? 'abgebrochen' : 'offline', msg: signal?.aborted ? 'Abgebrochen.' : 'Die Verbindung ist unterwegs abgebrochen.' }; return {}; });
  if (!r.ok) { const e = j.error || j[0]?.error || {}; throw { ...fehler(j.fehler || String(e.message || '').split(' ')[0], r.status, e.status), ...(j.text ? { msg: j.text } : {}) }; }
  return j;
}
const authUrl = (x) => `https://identitytoolkit.googleapis.com/v1/accounts:${x}?key=${FIREBASE.apiKey}`;
const alsSitzung = (j, email) => ({ uid: j.localId || j.user_id, email: j.email || email, tok: j.idToken || j.id_token, ref: j.refreshToken || j.refresh_token, bis: Date.now() + ((+(j.expiresIn || j.expires_in) || 3600) - 60) * 1000 });

export async function registrieren(email, password) { merken(alsSitzung(await anfrage(authUrl('signUp'), { body: { email, password, returnSecureToken: true }, kopf: { 'X-Firebase-Locale': 'de' } }), email)); }
export async function anmelden(email, password) { merken(alsSitzung(await anfrage(authUrl('signInWithPassword'), { body: { email, password, returnSecureToken: true } }), email)); }
export const abmelden = () => merken(null);
export const passwortVergessen = (email) => anfrage(authUrl('sendOobCode'), { body: { requestType: 'PASSWORD_RESET', email }, kopf: { 'X-Firebase-Locale': 'de' } });
/* vorher: läuft nach geprüftem Passwort, solange die Anmeldung noch gilt, zum Beispiel Mitteilungen abmelden */
export async function kontoLoeschen(password, vorher) {
  const s = alsSitzung(await anfrage(authUrl('signInWithPassword'), { body: { email: sitzung.email, password, returnSecureToken: true } }), sitzung.email);
  merken(s); await vorher?.();
  for (const d of await aenderungen('')) await fs(':commit', { writes: [{ delete: d.name }] });
  await anfrage(authUrl('delete'), { body: { idToken: s.tok } }); merken(null);
}

let lauf = null;
export async function token(neu) {
  if (!sitzung) throw fehler('login', 401);
  if (!neu && Date.now() < sitzung.bis) return sitzung.tok;
  return lauf ??= (async () => {
    const s = sitzung;
    try {
      const n = alsSitzung(await anfrage('https://securetoken.googleapis.com/v1/token?key=' + FIREBASE.apiKey, { body: { grant_type: 'refresh_token', refresh_token: s.ref } }), s.email);
      if (sitzung?.uid === s.uid) merken(n);
      return n.tok;
    } catch (e) { throw [400, 401, 403].includes(e.status) ? fehler('login', 401) : e; } finally { lauf = null; }
  })();
}
async function fs(pfad, body) {
  try { return await anfrage(FS + pfad, { body, token: await token() }); } catch (e) { if (e.status !== 401 || e.code === 'login') throw e; return anfrage(FS + pfad, { body, token: await token(true) }); }
}

/* Alles, was sich auf dem Server seit dem Zeitpunkt geändert hat. Ohne ganz kommen nur Kennung und Stand, das sind wenige Byte je Dokument.
   Den Inhalt holt inhalte() in kleinen Gruppen, damit auch ein langsames Netz durchkommt und nichts doppelt geladen wird */
export async function aenderungen(seit, ganz) {
  const seite = ganz ? 40 : 300;
  const ab0 = seit ? new Date(Date.parse(seit) - 10000).toISOString() : '1970-01-01T00:00:00Z', uid = sitzung.uid, rows = [];
  for (let ab = null; ;) {
    const l = (await fs(`/users/${uid}:runQuery`, { structuredQuery: { ...(ganz ? {} : { select: { fields: [{ fieldPath: 'srv' }, { fieldPath: 'deleted' }] } }), from: [{ collectionId: 'items' }], where: { fieldFilter: { field: { fieldPath: 'srv' }, op: 'GREATER_THAN', value: { timestampValue: ab0 } } }, orderBy: [{ field: { fieldPath: 'srv' }, direction: 'ASCENDING' }], limit: seite, ...(ab ? { startAt: { values: [{ timestampValue: ab }], before: false } } : {}) } })).filter((x) => x.document);
    rows.push(...l); if (l.length < seite) break; ab = l.at(-1).document.fields.srv.timestampValue;
  }
  return rows.map(({ document: d }) => ({ id: d.name.split('/').pop(), name: d.name, json: d.fields.json?.stringValue, weg: !!d.fields.deleted?.booleanValue, srv: d.fields.srv?.timestampValue, stand: d.updateTime }));
}
export async function inhalte(ids) {
  const l = await fs(':batchGet', { documents: ids.map((id) => `${DOCS}/users/${sitzung.uid}/items/${id}`) }); if (!Array.isArray(l)) throw { code: 'unbekannt', msg: 'Unerwartete Antwort.' };
  return l.filter((x) => x.found).map(({ found: d }) => ({ id: d.name.split('/').pop(), json: d.fields?.json?.stringValue, weg: !!d.fields?.deleted?.booleanValue, stand: d.updateTime }));
}
/* Schreibt ein Dokument. stand ist die zuletzt gelesene Fassung, sonst schlägt das Schreiben fehl (st = FAILED_PRECONDITION) */
export async function schreiben(id, json, stand) {
  const j = await fs(':commit', { writes: [{ update: { name: `${DOCS}/users/${sitzung.uid}/items/${id}`, fields: { json: { stringValue: json }, deleted: { booleanValue: false } } }, updateTransforms: [{ fieldPath: 'srv', setToServerValue: 'REQUEST_TIME' }], currentDocument: stand ? { updateTime: stand } : { exists: false } }] });
  return j.writeResults?.[0]?.updateTime || j.commitTime;
}

/* ---------- Vorschläge an die Entwickler. Die Kennung enthält Konto, Tag und Nummer, damit die Regeln höchstens 5 am Tag zulassen ---------- */
export async function vorschlagSenden(v) {
  const uid = sitzung?.uid; if (!uid) throw fehler('login', 401); const tag = Math.floor(Date.now() / 864e5), F = Object.fromEntries(['text', 'art', 'bereich', 'antwort', 'geraet'].map((k) => [k, { stringValue: String(v[k] || '') }]));
  let n = 1; try { const z = JSON.parse(localStorage.getItem('tagwerk.vorschlag')); if (z?.tag === tag && z.uid === uid) n = z.n + 1; } catch {}
  for (let i = n; i <= 5; i++) { const id = `${uid}_${tag}_${i}`; try { await fs(':commit', { writes: [{ update: { name: `${DOCS}/vorschlaege/${id}`, fields: F }, updateTransforms: [{ fieldPath: 'srv', setToServerValue: 'REQUEST_TIME' }], currentDocument: { exists: false } }] }); try { localStorage.setItem('tagwerk.vorschlag', JSON.stringify({ uid, tag, n: i })); } catch {} return id; } catch (e) { if (![403, 409].includes(e.status)) throw e; } }
  throw { code: n > 1 ? 'voll' : 'zu', msg: 'Der Posteingang nimmt gerade nichts an.' };
}
export const vorschlagHolen = async () => (await fs(':runQuery', { structuredQuery: { from: [{ collectionId: 'vorschlaege' }], orderBy: [{ field: { fieldPath: 'srv' }, direction: 'DESCENDING' }], limit: 100 } })).filter((x) => x.document).map(({ document: d }) => ({ id: d.name.split('/').pop(), zeit: d.fields.srv?.timestampValue, ...Object.fromEntries(Object.entries(d.fields).filter(([, w]) => w.stringValue !== undefined).map(([k, w]) => [k, w.stringValue])) }));
export const vorschlagWeg = (id) => fs(':commit', { writes: [{ delete: `${DOCS}/vorschlaege/${id}` }] });
