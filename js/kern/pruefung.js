/* Die Glocke: prüft viermal am Tag, ob Schlüssel noch gelten und alle Dienste antworten.
   Nachts und bei geschlossener Seite prüft der Worker (braucht KV und Cron), sonst holt die Seite die Prüfung beim Öffnen nach. */
import { useState, useEffect } from '../lib/preact.js';
import { wert, abgleich, geraetOk } from './store.js';
import { heute, plus, datum, abstand } from './zeit.js';
import { konto, vorschlagHolen } from './konto.js';
import { workerStand, workerRuf } from './ki.js';
import { wetter, abfahrten, bfv, kalenderAbo, nachrichten } from './quellen.js';

export const ZEITEN = ['02:00', '06:00', '10:00', '18:00'], WORKERNEU = 10;
export const letzte = () => { const j = Date.now(); return Math.max(...[-1, 0].flatMap((t) => ZEITEN.map((z) => +datum(plus(heute(), t), z))).filter((x) => x <= j)); };
export const naechste = () => { const j = Date.now(); return Math.min(...[0, 1].flatMap((t) => ZEITEN.map((z) => +datum(plus(heute(), t), z))).filter((x) => x > j)); };
const lese = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch { return d; } }, merke = (k, x) => { try { localStorage.setItem(k, JSON.stringify(x)); } catch {} };
export const bericht = { ...lese('tagwerk.pruefung', { zeit: 0, punkte: [] }), laeuft: false };
let gesehen = lese('tagwerk.gesehen', []); const hoerer = new Set(), melden = () => hoerer.forEach((f) => f());
export const useBericht = () => { const [, s] = useState(0); useEffect(() => { const f = () => s((x) => x + 1); hoerer.add(f); return () => hoerer.delete(f); }, []); return bericht; };
export const probleme = () => bericht.punkte.filter((p) => p.art === 'fehler' || p.art === 'warn');
const marke = (p) => p.id + p.art + p.text;
export const neue = () => probleme().filter((p) => !gesehen.includes(marke(p))).length;
export const alsGesehen = () => { gesehen = probleme().map(marke); merke('tagwerk.gesehen', gesehen); melden(); };

const VERB = ['einstellungen', 'verbindungen'], pause = (ms) => new Promise((r) => setTimeout(r, ms));
export async function pruefen() {
  if (bericht.laeuft || navigator.onLine === false) return; bericht.laeuft = true; melden();
  const P = [], neu = (id, name, art, text, ziel) => P.push({ id, name, art, text, ziel });
  /* Zweiter Versuch, damit ein kurzer Aussetzer nicht als Problem gilt */
  const dienst = async (id, name, f, ziel, wasTun) => { for (let i = 0; i < 2; i++) try { const t = await f(); return neu(id, name, Array.isArray(t) ? t[0] : 'gut', Array.isArray(t) ? t[1] : t || 'läuft', ziel); } catch (e) { if (i) return neu(id, name, 'warn', `${e?.msg || 'nicht erreichbar'}. ${wasTun || 'Das liegt meist am Anbieter und gibt sich von selbst.'}`, ziel); await pause(2500); } };
  const st = await workerStand(true), an = !!konto(), arbeit = [];
  if (!st.version) neu('worker', 'Verbindung zu Garmin, WebUntis und KI', 'fehler', 'Sie antwortet nicht. Garmin, WebUntis und die KI gehen so lange nicht. Prüfe zuerst dein Internet.', VERB);
  else if (st.version < WORKERNEU) neu('worker', 'Eigener Server', 'warn', 'Dafür liegt eine neue Fassung bereit. Die Schritte stehen unter Verbindungen, Für Betreuer.', VERB);
  else if (!st.erlaubt) neu('worker', 'Eigener Server', 'warn', 'Dein Konto ist dort noch nicht freigeschaltet. Die Schritte stehen unter Verbindungen, Für Betreuer.', VERB);
  else neu('worker', 'Eigener Server', 'gut', `Version ${st.version} läuft`, VERB);
  if (!an) neu('konto', 'Konto', 'aus', 'Du benutzt Tagwerk ohne Anmeldung.', ['einstellungen', 'daten']);
  else if (abgleich.zustand === 'login') neu('konto', 'Konto', 'fehler', 'Deine Anmeldung ist abgelaufen. Melde dich neu an.', ['einstellungen', 'daten']);
  else if (abgleich.zustand === 'fehler' || abgleich.zuGross) neu('konto', 'Konto und Sicherung', 'warn', abgleich.zuGross ? 'Ein Teil deiner Daten ist zu groß für das Konto und liegt nur auf diesem Gerät.' : 'Der Abgleich klemmt gerade.', ['einstellungen', 'daten']);
  else neu('konto', 'Konto und Sicherung', 'gut', 'Alles gesichert', ['einstellungen', 'daten']);
  if (!geraetOk()) neu('speicher', 'Speicher auf diesem Gerät', 'fehler', 'Dieser Browser speichert gerade nichts dauerhaft.');
  if (an && st.version >= 5 && st.erlaubt) arbeit.push(workerRuf('pruefung', { ab: letzte() > bericht.zeit ? letzte() : Date.now() - 6e4 }, { ms: 60000 }).then((r) => { r.punkte.forEach((p) => P.push({ ...p, ziel: VERB })); if (!st.push) neu('nacht', 'Prüfung bei geschlossener Seite', 'aus', 'Dafür fehlt noch ein Schritt, er steht bei den Mitteilungen.', VERB); }).catch((e) => neu('schluessel', 'Schlüssel auf dem Server', 'warn', e?.msg || 'Die Prüfung ist fehlgeschlagen.', VERB)));
  const bis = wert('garminBis', ''); if (st.garmin && bis) { const n = abstand(bis); if (n < 22) neu('garminbis', 'Laufzeit des Garmin-Schlüssels', n < 0 ? 'fehler' : 'warn', n < 0 ? 'Der Schlüssel ist abgelaufen. Erstelle bei Garmin einen neuen.' : `Der Schlüssel läuft in ${n} ${n === 1 ? 'Tag' : 'Tagen'} ab.`, VERB); else neu('garminbis', 'Laufzeit des Garmin-Schlüssels', 'gut', `noch ${n} Tage`, VERB); }
  const ort = wert('ort', null), F = wert('bus', {}).fenster || [], T = wert('bfv', ''), un = wert('untis', ''), K = wert('kalender', []).filter((k) => k.an !== false);
  if (ort) arbeit.push(dienst('wetter', 'Wetter', async () => { await wetter(ort); return `Daten für ${ort.name}`; }, ['heute', 'wetter']));
  if (F.some((f) => f.stop)) arbeit.push(dienst('bus', 'Busabfahrten', async () => { await abfahrten(F.find((f) => f.stop).stop); }, ['heute', 'bus']));
  if (T && wert('sportart', 'Fußball') === 'Fußball') arbeit.push(dienst('bfv', 'Fußball beim BFV', async () => { const r = await bfv(T), l = r.spiele.at(-1); return l && l.tag < plus(heute(), -30) ? ['warn', 'Der Spielplan ist zu Ende. Trag die Adresse der neuen Saison ein.'] : `${r.spiele.length} Spiele`; }, ['sport', 'fussball'], 'Zur neuen Saison ändert sich die Adresse der Mannschaft.'));
  if (un && un !== 'app' && st.version >= 2 && an) arbeit.push(dienst('ical', 'WebUntis-Kalender', async () => { await kalenderAbo(un); }, VERB, 'Prüfe die Adresse.'));
  if (st.version >= 2 && an) K.forEach((k) => arbeit.push(dienst('k' + k.id, `Kalender ${k.name}`, async () => { await kalenderAbo(k.url); }, VERB, 'Prüfe, ob der Link noch gilt.')));
  arbeit.push(dienst('news', 'Nachrichten', async () => { await nachrichten(); }, ['heute', 'news']));
  /* Nur bei Entwicklern: neue Vorschläge seit dem letzten Blick in den Posteingang */
  let seit = ''; try { seit = localStorage.getItem('tagwerk.entwickler') || ''; } catch {} if (seit && an) arbeit.push(vorschlagHolen().then((l) => { const n = l.filter((x) => seit === '1' || x.zeit > seit).length; if (n) neu('vorschlaege', 'Posteingang', 'warn', n === 1 ? 'Ein neuer Vorschlag von Nutzern' : `${n} neue Vorschläge von Nutzern`, ['einstellungen', 'vorschlaege']); }).catch(() => {}));
  let push = false; try { push = localStorage.getItem('tagwerk.push') === '1'; } catch {} if (push) globalThis.Notification?.permission === 'granted' ? neu('push', 'Mitteilungen', 'gut', 'sind an', VERB) : neu('push', 'Mitteilungen', 'fehler', 'Mitteilungen sind auf diesem Gerät nicht mehr erlaubt.', VERB);
  await Promise.allSettled(arbeit); const R = { fehler: 0, warn: 1, gut: 2, aus: 3 };
  Object.assign(bericht, { zeit: Date.now(), punkte: P.sort((a, b) => R[a.art] - R[b.art]), laeuft: false }); merke('tagwerk.pruefung', { zeit: bericht.zeit, punkte: bericht.punkte }); melden();
}
export function pruefWache() {
  const los = () => { if (!document.hidden && bericht.zeit < letzte()) pruefen().catch(() => { bericht.laeuft = false; melden(); }); };
  setTimeout(los, 6000); setInterval(los, 60000); document.addEventListener('visibilitychange', () => setTimeout(los, 3000));
}
