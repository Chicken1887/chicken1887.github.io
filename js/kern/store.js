/* Speicher der ganzen App. Sammlungen (Aufgaben, Termine …) bestehen aus Einträgen { id, u, … }.
   Alles liegt auf dem Gerät (IndexedDB) und wird, wenn man angemeldet ist, mit Firebase abgeglichen.
   Bei Änderungen auf zwei Geräten gewinnt pro Eintrag die neuere Fassung (u = Zeitpunkt der Änderung). */
import { useState, useEffect } from '../lib/preact.js';
import { konto, beiKonto, aenderungen, inhalte, schreiben } from './konto.js';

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
/* Geht die Uhr des anderen Geräts vor, zählt die spätere Änderung trotzdem */
const neuer = (k, id) => Math.max(Date.now(), (db.get(k).get(id)?.u || 0) + 1);
export function setze(k, x) {
  const n = { ...x, id: x.id || uid() }; n.u = neuer(k, n.id); delete n.weg;
  db.get(k).set(n.id, n); geaendert(k, n.id); return n;
}
export const aendere = (k, id, teil) => { const x = hole(k, id); return x && setze(k, { ...x, ...teil }); };
export function loesche(k, id) { if (!db.get(k).has(id)) return; db.get(k).set(id, { id, u: neuer(k, id), weg: 1 }); geaendert(k, id); }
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
/* Was schon im Konto steht, darf sich die Seite nur merken, wenn es auch auf dem Gerät gespeichert ist. Sonst überschreibt sie beim nächsten Mal das Konto mit weniger */
const merkAb = (fertig) => { try {
  /* Ein zweiter Tab hat vielleicht eigene offene Änderungen vermerkt. Sie dürfen hier nicht verloren gehen */
  let da = {}; try { const x = JSON.parse(localStorage.getItem(MS)); if (x?.wem && x.wem === ab.wem) da = { ...x.offen }; } catch {} delete da[fertig];
  localStorage.setItem(MS, JSON.stringify({ ...ab, offen: { ...da, ...ab.offen }, ...(idbOk ? {} : { srv: '', stand: {} }) })); } catch {} };
const kanal = 'BroadcastChannel' in self ? new BroadcastChannel('tagwerk') : null;

const zuSpeichern = new Set(); let spT = 0, spZ = 0;
/* Die erste Änderung kommt sofort auf das Gerät, erst beim Tippen wird gesammelt */
function geaendert(k, id) { const d = docVon(k, id); zuSpeichern.add(d); ab.offen[d] = (ab.offen[d] || 0) + 1; clearTimeout(spT); spT = setTimeout(sichern, Date.now() - spZ > 500 ? 0 : 250); melden(); bald(); }
export async function sichern() {
  clearTimeout(spT); spZ = Date.now(); const l = [...zuSpeichern], vor = idbOk; zuSpeichern.clear(); merkAb();
  try { await tu('docs', (s) => { l.forEach((d) => s.put(inhalt(d), d)); }); idbOk = !!idb; } catch { idbOk = false; l.forEach((d) => zuSpeichern.add(d)); melden(); }
  if (idbOk !== vor) merkAb(); kanal?.postMessage(l);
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
  idb = await oeffnen(); idbOk = !!idb; geladen = !idb; const da = new Set();
  /* Fehlt etwas auf dem Gerät, das im Konto steht, erst alles neu holen. Vorher wird nichts geschrieben */
  const vonVorn = () => { ab.srv = ''; ab.stand = {}; };
  if (!idb) vonVorn();
  if (idb) {
    /* Anhänge können viele Megabyte haben. Sie kommen erst, wenn die Seite schon steht */
    const D = `${VOR}dateien-`, lade = async (r) => { const [ks, vs] = await Promise.all([tu('docs', (s) => s.getAllKeys(r), 'readonly'), tu('docs', (s) => s.getAll(r), 'readonly')]).catch(() => [[], []]); (ks || []).forEach((d, i) => { da.add(d); if (teile(d)) mischen(mitDoc(d, vs[i])); }); };
    await Promise.all([lade(IDBKeyRange.upperBound(D, true)), lade(IDBKeyRange.lowerBound(`${D}\uffff`))]);
    const rest = lade(IDBKeyRange.bound(D, `${D}\uffff`)).then(() => { if (Object.keys(ab.stand).some((d) => teile(d) && !da.has(d))) vonVorn(); geladen = true; melden(); bald(100); }); if (konto() && !ab.wem) await rest;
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
export const abgleich = { zustand: '', zeit: 0, alt: [], zuGross: 0 };   // zustand: '', 'laeuft', 'offline', 'fehler', 'login'
export const geraetOk = () => idbOk;
async function wechsel(k) {
  if (!k) return;                                  // abgemeldet: Daten räumt leeren() weg
  if (ab.wem && ab.wem !== k.uid) await leeren();
  if (!ab.wem) { ab = { wem: k.uid, srv: '', stand: {}, offen: {}, samml: SAMML }; for (const [n, m] of db) for (const id of m.keys()) ab.offen[docVon(n, id)] = 1; merkAb(); }
}
export async function leeren() { for (const m of db.values()) m.clear(); ab = { wem: '', srv: '', stand: {}, offen: {}, samml: SAMML }; merkAb(); zuSpeichern.clear(); await tu('docs', (s) => s.clear()).catch(() => {}); await tu('cache', (s) => s.clear()).catch(() => {}); for (const k of ['nutzung', 'standort', 'vorschlag', 'push', 'uhr'].map((x) => 'tagwerk.' + x)) try { localStorage.removeItem(k); } catch {} abgleich.alt = []; zuGross.clear(); abgleich.zuGross = 0; melden(); }
export const offen = () => Object.keys(ab.offen).length;

const zuGross = new Map();                         // Dokumente über 1 MB: sie bleiben offen, bis sie wieder passen
let abT = 0, laeuft = false, nochmal = false, geladen = false;      // vor dem Laden aller Anhänge kein Abgleich, sonst gingen leere Dokumente ins Konto
function bald(ms = 1800) { if (!konto()) return; clearTimeout(abT); abT = setTimeout(abgleichen, ms); }
const zust = (z) => { if (abgleich.zustand !== z) { abgleich.zustand = z; melden(); } };
const ALT = 90 * 864e5;
/* Holt den Inhalt der geänderten Dokumente, Anhänge zuletzt. Jede Gruppe ist sofort gespeichert: Bricht das Netz ab, geht es beim nächsten Mal dort weiter */
async function holen(l, wem) {
  const L = l.filter((d) => !d.id.startsWith('tf-') && (teile(d.id) ? ab.stand[d.id] !== d.stand : !d.weg && !abgleich.alt.some((x) => x.id === d.id && x.stand === d.stand))), gross = (d) => d.id.startsWith(`${VOR}dateien-`);      // tf- gehört zur Seite der Freunde
  const G = []; for (const [x, n] of [[L.filter((d) => !gross(d)), 12], [L.filter(gross), 2]]) for (let i = 0; i < x.length; i += n) G.push(x.slice(i, i + n));
  for (const g of G) {
    let D; try { D = await inhalte(g.map((d) => d.id)); } catch (e) { if (['offline', 'login'].includes(e?.code) || e?.status === 429 || e?.status >= 500) throw e; D = await aenderungen(ab.srv, true); g.ganz = true; }      // lehnt der Server die Gruppen ab, alles auf die alte Art
    if (ab.wem !== wem) return; const S2 = {};
    for (const d of D) {
      if (d.id.startsWith('tf-') || (teile(d.id) && ab.stand[d.id] === d.stand)) continue;
      if (!teile(d.id)) { if (!d.weg && d.json) abgleich.alt = [...abgleich.alt.filter((x) => x.id !== d.id), { id: d.id, json: d.json, stand: d.stand }]; continue; }
      S2[d.id] = d.stand; zuSpeichern.add(d.id); let x = []; try { x = JSON.parse(d.json).i || []; } catch {}
      mischen(mitDoc(d.id, x));
      const fern = new Map(x.map((y) => [y.id, y.u || 0]));
      if (inhalt(d.id).some((y) => (fern.has(y.id) || !y.weg || y.u > Date.now() - ALT) && (y.u || 0) > (fern.get(y.id) ?? -1))) ab.offen[d.id] ||= 1;
    }
    if (Object.keys(S2).length) { await sichern(); if (ab.wem !== wem) return; Object.assign(ab.stand, S2); merkAb(); melden(); }
    if (g.ganz) return;
  }
}
export async function abgleichen() {
  if (!konto() || ab.wem !== konto().uid || !geladen) return;
  if (laeuft) { nochmal = true; return; }
  laeuft = true; nochmal = false; clearTimeout(abT); const wem = ab.wem;
  if (offen() > zuGross.size || !ab.srv) zust('laeuft');
  try {
    for (let n = 0; n < 4; n++) {
      const l = await aenderungen(ab.srv); if (ab.wem !== wem) return;
      await holen(l, wem); if (ab.wem !== wem) return;
      for (const d of l) if (d.srv > ab.srv) ab.srv = d.srv; merkAb();
      let krach = false;
      for (const id of Object.keys(ab.offen)) {
        if (zuSpeichern.size) await sichern(); const v = ab.offen[id]; if (zuGross.get(id) === v) continue;
        let json = JSON.stringify({ i: inhalt(id) }); if (new Blob([json]).size > 1000000) json = JSON.stringify({ i: inhalt(id).filter((x) => !x.weg || x.u > Date.now() - ALT) });      // Löschmarken sind winzig und bleiben, sonst bringt ein lange ausgeschaltetes Gerät Gelöschtes zurück
        if (new Blob([json]).size > 1000000) { zuGross.set(id, v); continue; }
        zuGross.delete(id);
        try { ab.stand[id] = await schreiben(id, json, ab.stand[id]); if (ab.wem !== wem) return; if (ab.offen[id] === v) { delete ab.offen[id]; merkAb(id); } else merkAb(); } catch (e) { if (!['FAILED_PRECONDITION', 'ALREADY_EXISTS'].includes(e.st)) throw e; krach = true; delete ab.stand[id]; }
      }
      if (!krach) break; ab.srv = '';
    }
    abgleich.zuGross = zuGross.size; abgleich.zeit = Date.now(); zust('');
  } catch (e) { zust(e?.code === 'login' ? 'login' : e?.code === 'offline' ? 'offline' : 'fehler'); } finally { laeuft = false; if (nochmal) bald(400); }
}

/* ---------- Sicherung ---------- */
export const export_ = () => { const o = { tagwerk: 1, zeit: new Date().toISOString(), daten: {} }; for (const [k] of db) o.daten[k] = liste(k); return o; };
export function import_(o) { let n = 0; for (const k in o.daten || {}) if (db.has(k)) for (const x of o.daten[k]) { if (!x?.id) continue; const e = db.get(k).get(x.id); if (!e || e.weg || (x.u || 0) > (e.u || 0)) { setze(k, x); n++; } } return n; }
