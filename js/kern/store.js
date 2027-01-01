/* Speicher der ganzen App. Sammlungen (Aufgaben, Termine …) bestehen aus Einträgen { id, u, … }.
   Alles liegt auf dem Gerät (IndexedDB) und wird, wenn man angemeldet ist, mit Firebase abgeglichen.
   Bei Änderungen auf zwei Geräten gewinnt pro Eintrag die neuere Fassung (u = Zeitpunkt der Änderung). */
import { useState, useEffect } from '../lib/preact.js';
import { konto, beiKonto, aenderungen, schreiben } from './konto.js';

/* Name: Anzahl der Dokumente, auf die eine Sammlung verteilt wird (Firestore erlaubt 1 MB pro Dokument) */
const S = { ein: 1, aufgaben: 1, termine: 1, stunden: 1, faecher: 1, pruefungen: 1, karten: 12, stapel: 1, notizen: 8, noten: 1, lernzeit: 2, stuecke: 1, uebung: 2, proben: 2, lieder: 4, werke: 0, blaetter: 1, partien: 8, spiel: 1, wettkampf: 1, vorschlag: 1, training: 2, tag: 2, plan: 1, videos: 2, statistik: 1, kanaele: 1, gewohnheit: 1, chat: 2, berichte: 1, dateien: 0, ich: 0, tests: 0, tinte: 0, puzzle: 1, merk: 1, jarvis: 1, post: 1 };
const VOR = 'tw-';
const db = new Map();                 // 'sammlung' -> Map(id -> Eintrag)
for (const k in S) db.set(k, new Map());
const hash = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h; };
const docVon = (k, id) => `${VOR}${k}-${S[k] ? hash(id) % S[k] : id}`;
const teile = (doc) => { const [, k, n] = doc.match(/^tw-([a-z]+)-(.+)$/) || []; return S[k] === undefined ? null : [k, n]; };
const inhalt = (doc) => { const [k] = teile(doc); return [...db.get(k).values()].filter((x) => docVon(k, x.id) === doc); };

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const hoerer = new Set(); let geplant = false;
const melden = () => { if (geplant) return; geplant = true; queueMicrotask(() => { geplant = false; hoerer.forEach((f) => f()); }); };

/* ---------- Lesen und Schreiben ---------- */
export const liste = (k) => [...db.get(k).values()].filter((x) => !x.weg);
export const hole = (k, id) => { const x = db.get(k).get(id); return x && !x.weg ? x : null; };
export function setze(k, x) {
  const n = { ...x, id: x.id || uid(), u: Date.now() }; delete n.weg;
  db.get(k).set(n.id, n); geaendert(k, n.id); return n;
}
export const aendere = (k, id, teil) => { const x = hole(k, id); return x && setze(k, { ...x, ...teil }); };
export function loesche(k, id) { if (!db.get(k).has(id)) return; db.get(k).set(id, { id, u: Date.now(), weg: 1 }); geaendert(k, id); }
export const wert = (k, sonst) => hole('ein', k)?.v ?? sonst;
export const setWert = (k, v) => setze('ein', { id: k, v });
export function useStore() { const [, s] = useState(0); useEffect(() => { const f = () => s((x) => x + 1); hoerer.add(f); return () => hoerer.delete(f); }, []); }
export const beiAenderung = (f) => { hoerer.add(f); return () => hoerer.delete(f); };

/* ---------- Gerät ---------- */
let idb = null, idbOk = true;
const oeffnen = () => new Promise((ok) => { const t = setTimeout(() => ok(null), 4000); try { const r = indexedDB.open('tagwerk', 1); r.onupgradeneeded = () => { r.result.createObjectStore('docs'); r.result.createObjectStore('cache'); }; r.onsuccess = () => { clearTimeout(t); ok(r.result); }; r.onerror = () => { clearTimeout(t); ok(null); }; } catch { clearTimeout(t); ok(null); } });
const tu = (st, f, m = 'readwrite') => new Promise((ok, no) => { if (!idb) return ok(null); try { const t = idb.transaction(st, m), q = f(t.objectStore(st)); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error); } catch (e) { no(e); } });
export const cacheHole = (k) => tu('cache', (s) => s.get(k), 'readonly').catch(() => null);
export const cacheSetze = (k, v) => tu('cache', (s) => s.put(v, k)).catch(() => null);
export const cacheWeg = (k) => tu('cache', (s) => s.delete(k)).catch(() => null);

const MS = 'tagwerk.abgleich';
let ab = { wem: '', srv: '', stand: {}, offen: {} };
try { ab = { ...ab, ...JSON.parse(localStorage.getItem(MS)) }; } catch {}
/* Kommt eine Sammlung dazu, einmal alles neu ansehen: Eine ältere Fassung der Seite hat ihre Dokumente vielleicht schon übergangen */
const SAMML = Object.keys(S).length; if (ab.samml !== SAMML) { ab.srv = ''; ab.samml = SAMML; }
const merkAb = () => { try { localStorage.setItem(MS, JSON.stringify(ab)); } catch {} };
const kanal = 'BroadcastChannel' in self ? new BroadcastChannel('tagwerk') : null;

const zuSpeichern = new Set(); let spT = 0;
function geaendert(k, id) { const d = docVon(k, id); zuSpeichern.add(d); ab.offen[d] = (ab.offen[d] || 0) + 1; clearTimeout(spT); spT = setTimeout(sichern, 250); melden(); bald(); }
export async function sichern() {
  clearTimeout(spT); const l = [...zuSpeichern]; zuSpeichern.clear(); merkAb();
  try { await tu('docs', (s) => { l.forEach((d) => s.put(inhalt(d), d)); }); idbOk = true; } catch { idbOk = false; l.forEach((d) => zuSpeichern.add(d)); melden(); }
  kanal?.postMessage(l);
}
addEventListener('pagehide', () => { if (zuSpeichern.size) sichern(); });
function mischen(items) {      // übernimmt neuere Einträge, meldet, ob die eigene Fassung etwas Neueres hat
  let neu = false;
  for (const x of items) { if (!x?.id) continue; const [k] = teile(x.__d) || []; if (!k) continue; const e = db.get(k).get(x.id), { __d, ...y } = x; if (!e || (y.u || 0) > (e.u || 0)) { db.get(k).set(y.id, y); neu = true; } }
  return neu;
}
const mitDoc = (doc, l) => (Array.isArray(l) ? l.map((x) => ({ ...x, __d: doc })) : []);
kanal && (kanal.onmessage = async (e) => { for (const d of e.data) if (teile(d)) mischen(mitDoc(d, await tu('docs', (s) => s.get(d), 'readonly').catch(() => null))); melden(); });

export async function starten() {
  idb = await oeffnen(); idbOk = !!idb; geladen = !idb;
  if (idb) {
    /* Anhänge können viele Megabyte haben. Sie kommen erst, wenn die Seite schon steht */
    const D = `${VOR}dateien-`, lade = async (r) => { const [ks, vs] = await Promise.all([tu('docs', (s) => s.getAllKeys(r), 'readonly'), tu('docs', (s) => s.getAll(r), 'readonly')]).catch(() => [[], []]); (ks || []).forEach((d, i) => teile(d) && mischen(mitDoc(d, vs[i]))); };
    await Promise.all([lade(IDBKeyRange.upperBound(D, true)), lade(IDBKeyRange.lowerBound(`${D}\uffff`))]);
    const rest = lade(IDBKeyRange.bound(D, `${D}\uffff`)).then(() => { geladen = true; melden(); bald(100); }); if (konto() && !ab.wem) await rest;
    navigator.storage?.persist?.().catch?.(() => {});
  }
  if (konto()) { await wechsel(konto()); bald(300); }
  beiKonto(async (k) => { while (!geladen) await new Promise((r) => setTimeout(r, 50)); await wechsel(k); melden(); bald(100); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) bald(200); else if (zuSpeichern.size) sichern(); });
  addEventListener('online', () => bald(200));
  setInterval(() => { if (!document.hidden) bald(0); }, 90000);
  melden();
}

/* ---------- Abgleich ---------- */
export const abgleich = { zustand: '', zeit: 0, alt: [] };   // zustand: '', 'laeuft', 'offline', 'fehler', 'login'
export const geraetOk = () => idbOk;
async function wechsel(k) {
  if (!k) return;                                  // abgemeldet: Daten räumt leeren() weg
  if (ab.wem && ab.wem !== k.uid) await leeren();
  if (!ab.wem) { ab = { wem: k.uid, srv: '', stand: {}, offen: {}, samml: SAMML }; for (const [n, m] of db) for (const id of m.keys()) ab.offen[docVon(n, id)] = 1; merkAb(); }
}
export async function leeren() { for (const m of db.values()) m.clear(); ab = { wem: '', srv: '', stand: {}, offen: {}, samml: SAMML }; merkAb(); zuSpeichern.clear(); await tu('docs', (s) => s.clear()).catch(() => {}); await tu('cache', (s) => s.delete(IDBKeyRange.bound('blatt:', 'blatt:\uffff'))).catch(() => {}); await cacheWeg('post'); abgleich.alt = []; melden(); }
export const offen = () => Object.keys(ab.offen).length;

let abT = 0, laeuft = false, nochmal = false, geladen = false;      // vor dem Laden aller Anhänge kein Abgleich, sonst gingen leere Dokumente ins Konto
function bald(ms = 1800) { if (!konto()) return; clearTimeout(abT); abT = setTimeout(abgleichen, ms); }
const zust = (z) => { if (abgleich.zustand !== z) { abgleich.zustand = z; melden(); } };
export async function abgleichen() {
  if (!konto() || ab.wem !== konto().uid || !geladen) return;
  if (laeuft) { nochmal = true; return; }
  laeuft = true; nochmal = false; clearTimeout(abT); const wem = ab.wem;
  if (offen() || !ab.srv) zust('laeuft');
  try {
    for (let n = 0; n < 4; n++) {
      const l = await aenderungen(ab.srv); if (ab.wem !== wem) return;
      let neu = false;
      for (const d of l) {
        if (d.srv > ab.srv) ab.srv = d.srv;
        if (d.id.startsWith('tf-')) continue;      // gehört zur Seite der Freunde
        if (!teile(d.id)) { if (!d.weg && d.json) abgleich.alt = [...abgleich.alt.filter((x) => x.id !== d.id), { id: d.id, json: d.json }]; continue; }
        if (ab.stand[d.id] === d.stand) continue;
        ab.stand[d.id] = d.stand; let x = []; try { x = JSON.parse(d.json).i || []; } catch {}
        if (mischen(mitDoc(d.id, x))) { neu = true; zuSpeichern.add(d.id); }
        const fern = new Map(x.map((y) => [y.id, y.u || 0]));
        if (inhalt(d.id).some((y) => (y.u || 0) > (fern.get(y.id) ?? -1))) ab.offen[d.id] ||= 1;
      }
      if (neu) { sichern(); melden(); }
      merkAb();
      let krach = false;
      for (const id of Object.keys(ab.offen)) {
        const v = ab.offen[id], alt = Date.now() - 90 * 864e5;
        const json = JSON.stringify({ i: inhalt(id).filter((x) => !x.weg || x.u > alt) });
        if (new Blob([json]).size > 1000000) { delete ab.offen[id]; abgleich.zuGross = true; continue; }
        try { ab.stand[id] = await schreiben(id, json, ab.stand[id]); if (ab.wem !== wem) return; if (ab.offen[id] === v) delete ab.offen[id]; merkAb(); } catch (e) { if (!['FAILED_PRECONDITION', 'ALREADY_EXISTS'].includes(e.st)) throw e; krach = true; delete ab.stand[id]; }
      }
      if (!krach) break; ab.srv = '';
    }
    abgleich.zeit = Date.now(); zust('');
  } catch (e) { zust(e?.code === 'login' ? 'login' : e?.code === 'offline' ? 'offline' : 'fehler'); } finally { laeuft = false; if (nochmal) bald(400); }
}

/* ---------- Sicherung ---------- */
export const export_ = () => { const o = { tagwerk: 1, zeit: new Date().toISOString(), daten: {} }; for (const [k] of db) o.daten[k] = liste(k); return o; };
export function import_(o) { let n = 0; for (const k in o.daten || {}) if (db.has(k)) for (const x of o.daten[k]) { if (!x?.id) continue; const e = db.get(k).get(x.id); if (!e || e.weg || (x.u || 0) > (e.u || 0)) { setze(k, x); n++; } } return n; }
