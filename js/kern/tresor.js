/* Tresor für den Bereich „Ich“. Alles darin wird im Browser mit einem eigenen Passwort verschlüsselt (PBKDF2, AES-GCM).
   Auf dem Gerät und im Konto liegt nur der verschlüsselte Text. Ohne das Passwort liest ihn niemand, auch nicht der Betreiber der Seite */
import { liste, hole, setze, loesche } from './store.js';

const RUNDEN = 600000, enc = new TextEncoder(), dec = new TextDecoder(), M = 'tagwerk.ich';
const zu64 = (b) => { b = new Uint8Array(b); let t = ''; for (let i = 0; i < b.length; i += 32768) t += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(t); }, aus64 = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0)), zufall = (n) => crypto.getRandomValues(new Uint8Array(n));
const durch = async (b, S) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(S)).arrayBuffer());
const ausPasswort = async (pw, salz, iterations) => crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: salz, iterations }, await crypto.subtle.importKey('raw', enc.encode(pw.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
const zu = async (k, b, id) => { const iv = zufall(12); return { iv: zu64(iv), c: zu64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(id) }, k, b)) }; };
const auf = async (k, x, id) => new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: aus64(x.iv), additionalData: enc.encode(id) }, k, aus64(x.c)));

let schl = null, serie = '', inhalt = new Map(); const hoerer = new Set(), melde = () => hoerer.forEach((f) => f());
export const beiTresor = (f) => { hoerer.add(f); return () => hoerer.delete(f); };
export const kann = () => !!globalThis.crypto?.subtle && 'CompressionStream' in globalThis;
export const gibt = () => !!hole('ich', 'schloss');
export const istOffen = () => !!schl;
export const sperren = () => { if (!schl) return; schl = null; serie = ''; inhalt = new Map(); melde(); };

/* Der Inhalt hat einen eigenen Zufallsschlüssel, das Passwort schützt nur ihn. So lässt sich das Passwort ändern, ohne alles neu zu verschlüsseln */
async function schloss(pw, roh, s) { const salz = zufall(16); setze('ich', { id: 'schloss', s, salz: zu64(salz), runden: RUNDEN, ...(await zu(await ausPasswort(pw, salz, RUNDEN), roh, 'schloss' + s)) }); }
const alsKey = (roh) => crypto.subtle.importKey('raw', roh, 'AES-GCM', false, ['encrypt', 'decrypt']);
export async function anlegen(pw) { const roh = zufall(32), s = zu64(zufall(6)); await schloss(pw, roh, s); schl = await alsKey(roh); serie = s; inhalt = new Map(); melde(); }

const versuche = () => { try { return JSON.parse(localStorage.getItem(M)) || { n: 0, bis: 0 }; } catch { return { n: 0, bis: 0 }; } }, merke = (v) => { try { localStorage.setItem(M, JSON.stringify(v)); } catch {} };
async function rohSchluessel(pw) {
  const x = hole('ich', 'schloss'), v = versuche(); if (v.bis > Date.now()) throw { msg: `Zu viele Versuche. Warte noch ${Math.ceil((v.bis - Date.now()) / 1000)} Sekunden.` };
  try { const r = await auf(await ausPasswort(pw, aus64(x.salz), x.runden), x, 'schloss' + x.s); merke({ n: 0, bis: 0 }); return r; } catch { const n = v.n + 1; merke({ n, bis: n >= 5 ? Date.now() + Math.min(900, 30 * 2 ** (n - 5)) * 1000 : 0 }); throw { msg: 'Das Passwort stimmt nicht.' }; }
}
export async function oeffnen(pw) { const roh = await rohSchluessel(pw); schl = await alsKey(roh); serie = hole('ich', 'schloss').s; inhalt = new Map(); await auffrischen(); melde(); }
export async function passwortAendern(alt, neu) { const roh = await rohSchluessel(alt); await schloss(neu, roh, hole('ich', 'schloss').s); }
/* Liest, was neu dazugekommen ist, zum Beispiel vom anderen Gerät */
export async function auffrischen() {
  if (!schl) return; const k = schl; let neu = false; const da = liste('ich').filter((x) => x.id !== 'schloss' && x.s === serie);
  for (const x of da) if (inhalt.get(x.id)?.u !== x.u) try { const o = JSON.parse(dec.decode(await durch(await auf(k, x, x.id), new DecompressionStream('gzip')))); if (schl !== k) return; inhalt.set(x.id, { u: x.u, o }); neu = true; } catch {}
  for (const id of inhalt.keys()) if (!da.some((x) => x.id === id)) { inhalt.delete(id); neu = true; }
  if (neu) melde();
}
export const alle = (art) => [...inhalt.values()].map((x) => x.o).filter((o) => !art || o.sorte === art);
export const lies = (id) => inhalt.get(id)?.o || null;
export async function schreib(o) { const k = schl; if (!k) throw { msg: 'Der Bereich ist gesperrt.' }; const x = await zu(k, await durch(enc.encode(JSON.stringify(o)), new CompressionStream('gzip')), o.id); if (schl !== k) throw { msg: 'Der Bereich ist gesperrt.' }; const e = setze('ich', { id: o.id, s: serie, ...x }); inhalt.set(o.id, { u: e.u, o }); melde(); return o; }
export function weg(id) { loesche('ich', id); inhalt.delete(id); melde(); }
export function allesLoeschen() { for (const x of liste('ich')) loesche('ich', x.id); merke({ n: 0, bis: 0 }); schl = null; serie = ''; inhalt = new Map(); melde(); }
