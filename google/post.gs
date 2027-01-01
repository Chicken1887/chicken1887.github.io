/* Tagwerk, Mails. Läuft in deinem eigenen Google-Konto unter script.google.com.
   Liest nur den Posteingang der letzten Tage. Verschicken, ändern und löschen kann es nicht, dafür fehlt ihm die Erlaubnis.
   Antwort bekommt nur, wer in Tagwerk mit dem Konto unten angemeldet ist. Das prüft Firebase bei jedem Aufruf. */
const KONTO = '__KONTO__', SCHLUESSEL = '__SCHLUESSEL__';

function doPost(e) {
  try {
    const b = JSON.parse(e.postData.contents);
    if (!darf(b.token)) return aus({ fehler: 'konto' });
    const tage = Math.max(1, Math.min(7, Number(b.tage) || 4));
    const l = Gmail.Users.Messages.list('me', { q: 'in:inbox newer_than:' + tage + 'd', maxResults: 30 }).messages || [];
    return aus({ mails: l.map((x) => mail(x.id)) });
  } catch (f) { console.error(f); return aus({ fehler: 'intern' }); }
}
function doGet() { return aus({ info: 'Tagwerk-Mails läuft' }); }

const aus = (o) => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
function darf(token) {
  if (typeof token !== 'string' || token.length < 100) return false;
  const r = UrlFetchApp.fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + SCHLUESSEL, { method: 'post', contentType: 'application/json', payload: JSON.stringify({ idToken: token }), muteHttpExceptions: true });
  const k = r.getResponseCode() === 200 && JSON.parse(r.getContentText()).users;
  return !!k && k[0].localId === KONTO;
}
function mail(id) {
  const m = Gmail.Users.Messages.get('me', id, { format: 'full' }), kopf = (n) => ((m.payload.headers || []).find((h) => h.name.toLowerCase() === n) || {}).value || '';
  return { id: id, von: kopf('from'), betreff: kopf('subject'), zeit: Number(m.internalDate), text: (text(m.payload) || m.snippet || '').slice(0, 1800) };
}
/* Der lesbare Teil der Mail. Google gibt ihn je nach Fall als Bytes oder als Base64 heraus */
function text(p) {
  if (p.mimeType === 'text/plain' && p.body && p.body.data) { const d = p.body.data; return Utilities.newBlob(typeof d === 'string' ? Utilities.base64DecodeWebSafe(d) : d).getDataAsString('UTF-8'); }
  for (const q of p.parts || []) { const t = text(q); if (t) return t; }
  return '';
}
