/* Führt Stundenplan, Termine, Spielplan, Prüfungen und alles andere mit Datum zusammen */
import { liste, hole, wert, cacheHole } from './store.js';
import { useQuelle, kalenderAbo, untisApp, bfv, ferien } from './quellen.js';
import { heute, plus, wtag, abstand, minuten, datum, montag, kw, jetzt, uhr, fmt } from './zeit.js';

export const fach = (id) => (id && hole('faecher', id)) || null;
export const faecher = () => liste('faecher').sort((a, b) => a.name.localeCompare(b.name, 'de'));
export const fachFarbe = (id) => fach(id)?.farbe || '#a3b1c2';
/* Erkennt ein Fach an Name oder Kürzel in einem Text */
export function fachAus(text) {
  const t = ' ' + String(text || '').toLowerCase().replace(/[^a-zäöüß0-9]+/g, ' ') + ' '; let b = null, l = 0;
  for (const f of liste('faecher')) for (const n of [f.name, f.kurz, ...(f.auch || '').split(',')]) { const q = String(n || '').toLowerCase().replace(/[^a-zäöüß0-9]+/g, ' ').trim(); if (q && t.includes(` ${q} `) && q.length > l) { b = f; l = q.length; } }
  if (!b) for (const w of t.trim().split(' ')) if (w.length > 3 || ['bio', 'geo', 'inf', 'rel', 'phy', 'che'].includes(w)) { const f = liste('faecher').find((x) => x.name.toLowerCase().startsWith(w)); if (f) return f; }
  return b;
}
export const useFerien = () => useQuelle('ferien:DE-BY', () => ferien(), { alle: 86400, titel: 'Ferien und Feiertage' });
export const freiAm = (q, tag) => { const d = q?.d; if (!d) return null; return d.feiertage.find((f) => tag >= f.von && tag <= f.bis) || d.ferien.find((f) => tag >= f.von && tag <= f.bis) || null; };

export const useUntis = () => { const u = wert('untis', ''); return useQuelle(u ? 'untis:' + u : null, () => (u === 'app' ? untisApp() : kalenderAbo(u)), { alle: 600, titel: 'WebUntis' }); };
export function useAbos() {
  const l = wert('kalender', []).filter((k) => k.an !== false);
  return useQuelle(l.length ? 'abos:' + l.map((k) => k.id + k.url).join() : null, async () => { const r = await Promise.allSettled(l.map((k) => kalenderAbo(k.url))); if (r.every((x) => x.status === 'rejected')) throw r[0].reason; return r.flatMap((x, i) => (x.status === 'fulfilled' ? x.value.map((e) => ({ ...e, kal: l[i].id, farbe: l[i].farbe, kn: l[i].name })) : [])); }, { alle: 900, titel: 'Kalender-Abos' });
}
/* ---------- Hauptsportart. Nur Fußball hat den automatischen Spielplan vom BFV, alles andere wird selbst eingetragen ---------- */
export const SPORTARTEN = ['Fußball', 'Tennis', 'Basketball', 'Handball', 'Volleyball', 'Tischtennis', 'Badminton', 'Hockey', 'Eishockey', 'Laufen', 'Schwimmen', 'Radfahren', 'Leichtathletik', 'Turnen', 'Klettern', 'Ski'];
export const sportart = () => wert('sportart', 'Fußball');
const RENNEN = ['Laufen', 'Schwimmen', 'Radfahren', 'Leichtathletik', 'Turnen', 'Klettern', 'Ski'];
export const istRennen = (s = sportart()) => RENNEN.includes(s);
export const wettTitel = (x) => (x.gegner ? `${x.sport} gegen ${x.gegner}` : x.t || x.sport);
/* Nächstes Spiel aus Spielplan und eigenen Einträgen: { tag, zeit, t, s } */
export const naechstes = (kal) => [...(kal.spiel.d?.spiele || []).filter((s) => !s.erg).map((s) => ({ tag: s.tag, zeit: s.zeit, t: s.daheim ? 'gegen ' + s.gast : 'bei ' + s.heim, links: s.heim, rechts: s.gast })), ...liste('wettkampf').filter((x) => !x.aus && !x.erg && !x.platz && x.sport === sportart()).map((x) => ({ tag: x.tag, zeit: x.zeit, t: x.gegner ? 'gegen ' + x.gegner : x.t, links: x.gegner ? 'Du' : '', rechts: x.gegner || x.t }))].filter((x) => x.tag >= heute()).sort((a, b) => (a.tag + a.zeit < b.tag + b.zeit ? -1 : 1))[0];
export const useBfv = () => { const t = sportart() === 'Fußball' ? wert('bfv', '') : ''; return useQuelle(t ? 'bfv:' + t : null, () => bfv(t), { alle: 1800, titel: 'Spielplan (BFV)' }); };

/* Unterricht an einem Tag: aus Untis, sonst aus dem eigenen Stundenplan. Beides zusammen zeigt Ausfälle und Änderungen */
export const woche = (tag) => (kw(tag) % 2 ? 'A' : 'B');
export function stunden(tag, untis, fer) {
  const frei = freiAm(fer, tag), basis = liste('stunden').filter((s) => s.wt === wtag(tag) && (!s.woche || s.woche === woche(tag))).sort((a, b) => minuten(a.von) - minuten(b.von));
  const u = untis?.d?.filter((e) => e.tag === tag && e.von), hatUntis = untis?.d?.length && tag >= untis.d[0].tag && tag <= untis.d.at(-1).tag;
  if (hatUntis) {
    let l = u.map((e) => { const f = fachAus(e.t) || fachAus(e.kurz) || fachAus(e.x), b = basis.find((s) => minuten(s.von) < minuten(e.bis) && minuten(s.bis) > minuten(e.von)); return { id: e.id, tag, von: e.von, bis: e.bis, fach: f?.id || '', t: f?.name || e.t, roh: e.t, raum: e.ort, info: e.x, status: e.weg ? 'entfall' : b && f && b.fach && b.fach !== f.id ? 'neu' : b && b.raum && e.ort && b.raum !== e.ort ? 'raum' : e.anders ? 'neu' : '' }; });
    /* Klassenzugang zeigt parallele Kurse: steht im eigenen Plan, welcher deiner ist, bleibt nur der */
    l = l.filter((e) => { const b = basis.find((s) => minuten(s.von) < minuten(e.bis) && minuten(s.bis) > minuten(e.von)); return !b?.fach || e.fach === b.fach || !l.some((q) => q.fach === b.fach && q.status !== 'entfall' && minuten(q.von) < minuten(e.bis) && minuten(q.bis) > minuten(e.von)); });
    if (!frei && u.length) for (const s of basis) if (!l.some((e) => minuten(s.von) < minuten(e.bis) && minuten(s.bis) > minuten(e.von))) l.push({ ...s, id: s.id + tag, tag, t: fach(s.fach)?.name || s.t || 'Stunde', status: 'entfall' });
    return l.sort((a, b) => minuten(a.von) - minuten(b.von));
  }
  return frei ? [] : basis.map((s) => ({ ...s, id: s.id + tag, tag, t: fach(s.fach)?.name || s.t || 'Stunde', status: '' }));
}
/* Weiß die Seite überhaupt, ob an dem Tag Unterricht ist? Ohne Stundenplan, oder wenn WebUntis noch nie geantwortet hat, wäre „frei“ nur geraten */
export function planBekannt(kal, tag = heute()) { if (wtag(tag) > 4 || freiAm(kal.fer, tag) || liste('stunden').length) return true; const d = kal.untis?.d; return !!d?.length && tag >= d[0].tag && tag <= d.at(-1).tag; }
/* WebUntis antwortet nicht und der letzte Stand ist älter als 12 Stunden: Zeitpunkt dieses Stands, sonst 0 */
export const planVeraltet = (kal) => (kal.untis?.d && kal.untis.fehler && Date.now() - kal.untis.zeit > 432e5 ? kal.untis.zeit : 0);
/* Der späteste eigene Bus, der sicher reicht: Er fährt höchstens 5 Minuten knapper vor der ersten Stunde ab als der knappste, den der Nutzer an normalen Schultagen nimmt */
const busse = (tag) => (wert('bus', {}).fenster || []).filter((f) => f.stop && f.tage?.includes(wtag(tag))).flatMap((f) => (f.ziele || []).map((q) => ({ q, f })));
const busVor = (tag, von, min) => busse(tag).filter((x) => minuten(x.q) <= minuten(von) - min && minuten(x.q) > minuten(von) - 120).sort((a, b) => minuten(b.q) - minuten(a.q))[0] || null;
export function vorlauf() {
  const B = Object.values(liste('stunden').reduce((o, s) => { if (!o[s.wt] || minuten(s.von) < minuten(o[s.wt])) o[s.wt] = s.von; return o; }, {})), t = montag(heute()), frueh = B.length && B.reduce((a, b) => (minuten(b) < minuten(a) ? b : a)); if (!frueh) return 10;
  const l = [0, 1, 2, 3, 4].map((i) => busVor(plus(t, i), frueh, 10)).filter(Boolean).map((x) => minuten(frueh) - minuten(x.q)); return l.length ? Math.max(10, Math.min(...l) - 5) : 10;
}
export const schulbus = (tag, von) => busVor(tag, von, vorlauf());
/* Der erste eigene Bus nach der letzten Stunde */
export const heimbus = (tag, bis) => busse(tag).filter((x) => minuten(x.q) >= minuten(bis) + 3 && minuten(x.q) < minuten(bis) + 90).sort((a, b) => minuten(a.q) - minuten(b.q))[0] || null;
/* Spiele stehen im Spielplan oder nur als Termin: „Spiel gegen …“, „Turnier“ */
export const istSpiel = (e) => e.art === 'spiel' || (['termin', 'abo', 'training'].includes(e.art) && /(^|[^a-zäöüß])((liga|punkt|pokal|test|freundschafts|heim|auswärts)spiel|spiel (gegen|bei|in|vs)\b)|(^|[^h])turnier/i.test(e.t));
/* Ein Tag, wie ihn alle sehen: Kacheln, Bericht, „Das eine“, Wecker und Bettzeit lesen nur hier, damit sie sich nie widersprechen.
   schule: 'ja', 'nein' (frei), 'entfall' (alle Stunden fallen aus) oder '' (unbekannt). soll: wie der Tag ohne Ausfälle wäre */
export function tagesplan(kal, tag) {
  const alle = stunden(tag, kal.untis, kal.fer), da = alle.filter((s) => s.status !== 'entfall'), ende = (l) => l.reduce((a, s) => (minuten(s.bis) > minuten(a) ? s.bis : a), '00:00'), schule = da.length ? 'ja' : alle.length && !freiAm(kal.fer, tag) ? 'entfall' : planBekannt(kal, tag) ? 'nein' : '', e = da[0], noch = new Set(da.map((s) => s.t));
  return { tag, schule, frei: schule === 'nein' || schule === 'entfall', alle, da, e, von: e?.von || '', bis: ende(da), soll: { von: alle[0]?.von || '', bis: ende(alle) }, aus: [...new Set(alle.filter((s) => s.status === 'entfall').map((s) => s.t))], ganz: (t) => !noch.has(t), neu: da.filter((s) => s.status),
    /* Termine mit Uhrzeit, zu denen man hinmuss. auf: spätestens dann aufstehen, 75 Minuten vor dem ersten, vor einem Spiel zwei Stunden */
    get fest() { return this.termine.filter((x) => !['aufgabe', 'pruefung', 'video'].includes(x.art) && minuten(x.von) >= 240); }, get erster() { return this.fest[0] || null; }, get letzter() { return this.fest.at(-1) || null; }, get auf() { const l = this.fest.map((x) => minuten(x.von) - (istSpiel(x) ? 120 : 75)); return l.length ? Math.min(...l) : null; },
    /* Einzelne Termine, die in die Schulzeit fallen, mit den Fächern, die er dann verpasst. Was jede Woche ist oder nach Schule klingt, gehört dorthin */
    get inSchule() { return this.fest.filter((x) => ['termin', 'abo', 'spiel'].includes(x.art) && !hole('termine', x.ref)?.wdh && !/schul|unterricht|wandertag|ausflug|exkursion|projekt|klasse|stufe|referat|prüfung|test|probe|\bags?\b/i.test(x.t)).map((x) => ({ e: x, fach: [...new Set(da.filter((s) => minuten(s.von) < (x.bis ? minuten(x.bis) : minuten(x.von) + 60) && minuten(s.bis) > minuten(x.von)).map((s) => s.t))] })).filter((x) => x.fach.length); },
    get bus() { return e ? schulbus(tag, e.von) : null; }, get heim() { return e ? heimbus(tag, ende(da)) : null; }, get termine() { return (kal.tag?.(tag, { stunden: false }) || []).filter((x) => x.von && !x.ganz && !x.fertig); } };
}
/* Nächster Tag, an dem ein Fach stattfindet */
export function naechsteStunde(fid, untis, fer) { for (let i = 1; i < 22; i++) { const t = plus(heute(), i); if (stunden(t, untis, fer).some((s) => s.fach === fid && s.status !== 'entfall')) return t; } return ''; }

/* Was ein Termin über mehrere Tage an einem davon zeigt: am ersten den Beginn, am letzten das Ende. Eine Feier bis 1 Uhr nachts gehört nur zum Abend davor */
export function tagesteil(t, tag) {
  if (!t.von || t.wdh || !(t.bisTag > t.tag)) return t; const ende = t.bis ? `${t.bis} Uhr` : '';
  if (tag === t.tag) return { ...t, bis: '', zusatz: [t.zusatz, `bis ${fmt(t.bisTag, { weekday: 'short' })} ${ende}`.trim()].filter(Boolean).join(', ') };
  if (tag < t.bisTag) return { ...t, von: '', bis: '' }; return t.bis && t.bis <= '06:00' ? null : { ...t, von: '', bis: '', ...(ende ? { zusatz: `bis ${ende}` } : {}) };
}
/* Eigene Termine mit Wiederholung */
export function terminAm(t, tag) {
  if (tag < t.tag || (t.wdhBis && tag > t.wdhBis) || t.ohne?.includes(tag)) return false;
  if (!t.wdh) return tag <= (t.bisTag || t.tag);
  const n = abstand(tag, t.tag);
  if (t.wdh === 'tag') return true; if (t.wdh === 'woche') return n % 7 === 0; if (t.wdh === '2wochen') return n % 14 === 0; if (t.wdh === 'werktag') return wtag(tag) < 5;
  if (t.wdh === 'monat') { const l = new Date(+tag.slice(0, 4), +tag.slice(5, 7), 0).getDate(); return +tag.slice(8) === Math.min(+t.tag.slice(8), l); } if (t.wdh === 'jahr') return tag.slice(5) === (t.tag.slice(5) === '02-29' && new Date(+tag.slice(0, 4), 2, 0).getDate() < 29 ? '02-28' : t.tag.slice(5)); return false;
}
export const ARTEN = { stunde: ['Schule', 'schule'], termin: ['Termine', 'heute'], abo: ['Kalender-Abos', 'neutral'], spiel: ['Spiele', 'sport'], training: ['Training', 'sport'], pruefung: ['Prüfungen', 'schule'], aufgabe: ['Aufgaben', 'schule'], video: ['Social Media', 'social'], musik: ['Musikziele', 'musik'], frei: ['Ferien', 'neutral'], geburtstag: ['Geburtstage', 'heute'] };

/* Quellen einmal holen, danach beliebig viele Tage abfragen */
export const useKalender = () => kalenderAus({ untis: useUntis(), abos: useAbos(), spiel: useBfv(), fer: useFerien() });
/* Dasselbe aus dem Zwischenspeicher, ohne Ansicht: für Mitteilungen, die im Voraus geschrieben werden */
export async function kalenderCache() {
  const u = wert('untis', ''), K = wert('kalender', []).filter((k) => k.an !== false), b = sportart() === 'Fußball' ? wert('bfv', '') : '', c = async (k) => (k && (await cacheHole(k))) || {};
  const [untis, abos, spiel, fer] = await Promise.all([c(u && 'untis:' + u), c(K.length && 'abos:' + K.map((k) => k.id + k.url).join()), c(b && 'bfv:' + b), c('ferien:DE-BY')]); return kalenderAus({ untis, abos, spiel, fer });
}
export function kalenderAus({ untis, abos, spiel, fer }) {
  return {
    untis, abos, spiel, fer,
    tag(tag, o = {}) {
      const l = [];
      const frei = freiAm(fer, tag); if (frei) l.push({ art: 'frei', id: 'f' + tag, tag, t: frei.t, ganz: true });
      if (o.stunden !== false) stunden(tag, untis, fer).forEach((s) => {
        l.push({ art: 'stunde', farbe: fachFarbe(s.fach), ...s });
        /* Prüfungen aus WebUntis, außer du hast sie selbst schon eingetragen */
        if (/^Prüfung/.test(s.info || '') && s.status !== 'entfall' && !l.some((e) => e.art === 'pruefung' && e.t === `Prüfung ${s.t}`) && !liste('pruefungen').some((p) => p.tag === tag && (p.fach || '') === (s.fach || ''))) l.push({ art: 'pruefung', id: 'up' + s.id, tag, t: `Prüfung ${s.t}`, zusatz: 'aus WebUntis', farbe: fachFarbe(s.fach), ganz: true });
      });
      liste('stuecke').filter((s) => s.ziel === tag && s.status !== 'fertig').forEach((s) => l.push({ art: 'musik', id: 'mz' + s.id, tag, ganz: true, t: `Ziel: ${s.t}`, zusatz: s.zielTempo ? `Tempo ${s.tempo || '?'} von ${s.zielTempo}` : 'Musik' }));
      liste('termine').filter((t) => terminAm(t, tag)).map((t) => tagesteil(t, tag)).filter(Boolean).forEach((t) => l.push({ ...t, art: t.art === 'geburtstag' ? 'geburtstag' : 'termin', ganz: !t.von, tag, ref: t.id, ...(t.art === 'geburtstag' && t.jahr ? { zusatz: `wird ${+tag.slice(0, 4) - t.jahr}` } : {}) }));
      (abos.d || []).filter((e) => tag >= e.tag && tag <= (e.bisTag || e.tag) && !e.weg).map((e) => tagesteil(e, tag)).filter(Boolean).forEach((e) => l.push({ ...e, art: 'abo', ganz: !e.von, tag }));
      liste('wettkampf').filter((x) => x.tag === tag).forEach((x) => l.push({ art: 'spiel', id: x.id, eigen: x.id, tag, von: x.zeit, bis: x.zeit ? uhr(new Date(datum(tag, x.zeit).getTime() + 90 * 6e4)) : '', ganz: !x.zeit, t: wettTitel(x), ort: x.ort, zusatz: x.erg || x.art }));
      (spiel.d?.spiele || []).filter((s) => s.tag === tag).forEach((s) => l.push({ art: 'spiel', id: s.id, tag, von: s.zeit, bis: s.zeit ? uhr(new Date(datum(tag, s.zeit).getTime() + 105 * 6e4)) : '', t: `${s.heim} – ${s.gast}`, zusatz: s.erg ? s.erg.join(':') : s.art, s }));
      liste('plan').filter((p) => (p.tag ? p.tag === tag : p.wt === wtag(tag)) && (!p.ab || tag >= p.ab)).forEach((p) => l.push({ ...p, art: 'training', ref: p.id, id: p.id + tag, tag, bis: p.bis || (p.von && p.min ? uhr(new Date(datum(tag, p.von).getTime() + p.min * 6e4)) : ''), ganz: !p.von }));
      liste('pruefungen').forEach((p) => { if (p.tag === tag) l.push({ art: 'pruefung', id: p.id, ref: p.id, tag, t: `${p.art || 'Prüfung'} ${fach(p.fach)?.name || ''}`.trim(), zusatz: p.t, farbe: fachFarbe(p.fach), ganz: !p.von, von: p.von }); });
      liste('aufgaben').filter((a) => a.faellig === tag && !a.fertig).forEach((a) => l.push({ art: 'aufgabe', id: a.id, ref: a.id, tag, von: a.zeit, ganz: !a.zeit, t: a.t, fertig: !!a.fertig, zusatz: a.art === 'ha' ? `Hausaufgabe ${fach(a.fach)?.name || ''}` : '', farbe: a.fach ? fachFarbe(a.fach) : undefined }));
      liste('videos').filter((v) => v.tag === tag).forEach((v) => l.push({ art: 'video', id: v.id, ref: v.id, tag, von: v.zeit, ganz: !v.zeit, t: v.t, fertig: v.status === 'online' }));
      return l.sort((a, b) => (a.ganz ? 0 : 1) - (b.ganz ? 0 : 1) || minuten(a.von) - minuten(b.von));
    },
  };
}

/* Erster Tag ab heute, an dem noch Unterricht kommt */
export function schultag(kal, d = new Date()) {
  const m = d.getHours() * 60 + d.getMinutes();
  for (let i = 0; i < 45; i++) { const t = plus(heute(), i), l = stunden(t, kal.untis, kal.fer).filter((s) => s.status !== 'entfall'); if (l.length && (i || l.some((s) => minuten(s.bis) > m))) return { tag: t, l }; }
  return null;
}

/* ---------- Bus: Zeitfenster, in denen die eigene Linie wichtig ist ---------- */
export function busFenster(d = jetzt(), fer = null) {
  const b = wert('bus', { fenster: [] }), f = (b.fenster || []).filter((x) => x.stop), tag = heute(), m = d.getHours() * 60 + d.getMinutes();
  const geht = (x, t) => x.tage.includes(wtag(t)) && !(x.schule && fer && freiAm(fer, t));
  const an = f.find((x) => geht(x, tag) && m >= minuten(x.von) && m <= minuten(x.bis)); let next = null;
  for (let i = 0; i < 60 && !next; i++) { const t = plus(tag, i), l = f.filter((x) => geht(x, t) && (i || minuten(x.von) > m)).sort((a, c) => minuten(a.von) - minuten(c.von)); if (l[0]) next = { ...l[0], tag: t }; }
  return { an, next, alle: f };
}
export const passt = (x, f) => (!f.linie || String(x.linie) === String(f.linie)) && (!f.richtung || x.ziel.toLowerCase().includes(f.richtung.toLowerCase()));

/* ---------- Wochenauswertung der Lernzeit usw. ---------- */
export const summeProTag = (k, f = (x) => x.min) => { const o = {}; for (const x of liste(k)) if (x.tag) o[x.tag] = (o[x.tag] || 0) + (f(x) || 0); return o; };
export const serie = (o) => { let n = 0; for (let i = o[heute()] ? 0 : -1; o[plus(heute(), i)]; i--) n++; return n; };
export const dieseWoche = (o) => { const m = montag(heute()); let s = 0; for (let i = 0; i < 7; i++) s += o[plus(m, i)] || 0; return s; };
