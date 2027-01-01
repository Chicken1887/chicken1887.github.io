/* Garmin Connect über den eigenen Worker. Die Antworten werden nach Feldnamen durchsucht, damit kleine Änderungen bei Garmin nichts kaputt machen */
import { garmin } from './quellen.js';
import { workerStand } from './ki.js';
import { heute, plus } from './zeit.js';
import { hole, setze, liste, wert, setWert } from './store.js';
import { sportName } from '../bereiche/strecke.js';
const such = (o, n, t = 0) => { if (!o || typeof o !== 'object' || t > 5) return undefined; for (const k of n) if (o[k] !== undefined && o[k] !== null && typeof o[k] !== 'object') return o[k]; for (const k in o) { const r = Array.isArray(o[k]) ? undefined : such(o[k], n, t + 1); if (r !== undefined) return r; } return undefined; };
const reihe = (o, t = 0) => { if (Array.isArray(o)) return o; if (!o || typeof o !== 'object' || t > 3) return []; for (const k in o) { const r = reihe(o[k], t + 1); if (r.length && typeof r[0] === 'object') return r; } return []; };
const tagVon = (x) => String(such(x, ['calendarDate', 'date', 'summaryDate', 'startDate']) || '').slice(0, 10), z = (v, f = 1, s = 0) => (Number.isFinite(+v) && v !== '' && v !== null && +v > 0 ? +(+v * f).toFixed(s) : undefined);
/* Garmin schreibt Ortszeiten als Zeitstempel, der wie UTC gelesen wird */
const ortszeit = (v) => { if (!v) return undefined; const t = typeof v === 'number' || /^\d{12,}$/.test(v) ? new Date(+v).toISOString() : String(v).replace(' ', 'T'); return /T\d\d:\d\d/.test(t) ? t.slice(11, 16) : undefined; };
/* Intensitätsminuten, 0 ist ein gültiger Wert. intm mäßig, intv intensiv, ohne Garmins doppelte Zählung */
const null_ = (v) => (v !== undefined && v !== null && v !== '' && +v >= 0 ? Math.round(+v) : undefined), intens = (x) => ({ intm: null_(such(x, ['moderateIntensityMinutes', 'moderateValue', 'moderateMinutes'])), intv: null_(such(x, ['vigorousIntensityMinutes', 'vigorousValue', 'vigorousMinutes'])) });
export async function holGarmin(n = 28) {
  const b = heute(), a = plus(b, -n + 1), T = {}, add = (tag, o) => { if (!/^\d{4}-\d\d-\d\d$/.test(tag)) return; const q = (T[tag] ||= {}); for (const k in o) if (o[k] !== undefined) q[k] = o[k]; }, f = [];
  const J = async (n_, p, q, tun) => { try { tun(await garmin(p, q)); } catch (e) { if (['login', 'konto', 'einrichten', 'offline'].includes(e.code)) throw e; f.push(n_); } };
  await J('Tageswerte', '/usersummary-service/v2/dailysummaries', { startDate: a, endDate: b }, (r) => reihe(r).forEach((x) => add(tagVon(x), { schritte: z(such(x.movement || x, ['totalSteps', 'steps'])), ruhepuls: z(such(x.heartRate || x, ['restingHeartRate', 'resting', 'restingHeartRateInBeatsPerMinute'])), stress: z(such(x.stress || {}, ['averageStressLevel', 'avgStressLevel', 'overallStressLevel', 'average'])), bb: z(such(x.bodyBattery || {}, ['highestValue', 'maxValue', 'highest', 'max', 'bodyBatteryHighestValue'])), ...intens(x) })));
  await Promise.all([
    J('Schlaf', '/sleep-service/sleep/dailySleepSummariesByDate', { startDate: a, endDate: b }, (r) => reihe(r).forEach((x) => add(tagVon(x), { schlaf: z(such(x, ['sleepTimeSeconds', 'totalSleepSeconds', 'sleepTimeInSeconds']), 1 / 3600, 1), tief: z(such(x, ['deepSleepSeconds']), 1 / 3600, 1), rem: z(such(x, ['remSleepSeconds']), 1 / 3600, 1), bett: ortszeit(such(x, ['sleepStartTimestampLocal'])), auf: ortszeit(such(x, ['sleepEndTimestampLocal'])), schlafnote: z(x.sleepScores?.overall?.value ?? such(x.sleepScores?.overall || {}, ['value'])), ...(such(x, ['restingHeartRate']) ? { ruhepuls: z(such(x, ['restingHeartRate'])) } : {}) }))),
    J('HRV', `/hrv-service/hrv/daily/${a}/${b}`, {}, (r) => reihe(r).forEach((x) => add(tagVon(x), { hrv: z(such(x, ['lastNightAvg', 'lastNight', 'weeklyAvg'])) }))),
    J('Schritte', `/usersummary-service/stats/steps/daily/${a}/${b}`, {}, (r) => reihe(r).forEach((x) => add(tagVon(x), { schritte: z(such(x, ['totalSteps', 'steps'])), strecke: z(such(x, ['totalDistance', 'totalDistanceMeters']), 1 / 1000, 2) }))),
    J('Stress', `/usersummary-service/stats/stress/daily/${a}/${b}`, {}, (r) => reihe(r).forEach((x) => add(tagVon(x), { stress: z(such(x, ['overallStressLevel', 'averageStressLevel', 'avgStressLevel'])) }))),
    J('Body Battery', '/wellness-service/wellness/bodyBattery/reports/daily', { startDate: a, endDate: b }, (r) => reihe(r).forEach((x) => { const v = (x.bodyBatteryValuesArray || []).map((q) => +(Array.isArray(q) ? q.at(-1) : q)).filter((q) => q > 0 && q <= 100); add(tagVon(x), { bb: v.length ? Math.max(...v) : undefined, bbtief: v.length ? Math.min(...v) : undefined }); })),
  ]);
  if ((await workerStand())?.version >= 10) await J('Intensitätsminuten', `/usersummary-service/stats/im/daily/${a}/${b}`, {}, (r) => reihe(r).forEach((x) => add(tagVon(x), intens(x))));
  let akt = [], vo2; await J('Aktivitäten', '/activitylist-service/activities/search/activities', { start: 0, limit: 60, startDate: a, endDate: b }, (r) => { akt = reihe(r).map((x) => { const s = String(x.startTimeLocal || such(x, ['startTimeLocal', 'startTime']) || '').replace('T', ' '); return { gid: 'g' + (x.activityId ?? such(x, ['activityId'])), tag: s.slice(0, 10), von: s.slice(11, 16), art: sportName(x.activityType?.typeKey || such(x, ['typeKey', 'activityType'])), min: Math.round((such(x, ['duration', 'movingDuration', 'elapsedDuration']) || 0) / 60), km: z(such(x, ['distance']), 1 / 1000, 2) || 0, puls: z(such(x, ['averageHR', 'averageHeartRate'])) || '', pmax: z(such(x, ['maxHR', 'maxHeartRate'])) || '', auf: z(such(x, ['elevationGain'])) || 0, last: z(such(x, ['activityTrainingLoad'])) || '', name: String(x.activityName || '') }; }).filter((x) => /^\d{4}-/.test(x.tag) && x.min > 0); });
  await J('VO₂max', `/metrics-service/metrics/maxmet/daily/${plus(b, -60)}/${b}`, {}, (r) => { vo2 = reihe(r).map((x) => [tagVon(x), +such(x, ['vo2MaxPreciseValue', 'vo2MaxValue'])]).filter((x) => x[0] && x[1] > 0); });
  return { T, akt, vo2: vo2 || [], fehlt: f };
}
const ANSTR = (x) => (x.last ? Math.max(1, Math.min(10, Math.round(x.last / Math.max(10, x.min) * 3.2))) : x.puls ? Math.max(1, Math.min(10, Math.round((x.puls - 80) / 11))) : 5);
export async function garminAbgleich(n) {
  /* Kommen Strecke oder Intensitätsminuten neu dazu, einmal die vier Wochen nachholen */
  const im = (await workerStand())?.version >= 10, art = im ? 2 : 1, nach = wert('garminfelder', 0) < art, g = await holGarmin(nach ? Math.max(n || 28, 28) : n); let neu = 0; if (nach && !g.fehlt.length) setWert('garminfelder', art);
  for (const [t, o] of Object.entries(g.T)) { const a = hole('tag', t) || { id: t, tag: t }, x = { ...a, ...o, g: 1 }; if (JSON.stringify({ ...a, u: 0 }) !== JSON.stringify({ ...x, u: 0 })) setze('tag', x); }
  const da = new Map(liste('training').filter((x) => x.gid).map((x) => [x.gid, x]));
  for (const a of g.akt) { if (da.has(a.gid)) continue; const h = liste('training').find((x) => !x.gid && x.tag === a.tag && x.art === a.art && Math.abs(x.min - a.min) < 30); if (h) setze('training', { ...h, ...a, rpe: h.rpe, t: h.t || a.name, min: a.min, quelle: 'Garmin' }); else { setze('training', { ...a, id: a.gid, rpe: ANSTR(a), t: a.name, quelle: 'Garmin' }); neu++; } }
  setWert('garminvo2', g.vo2.slice(-30)); return { neu, tage: Object.keys(g.T).length, fehlt: g.fehlt };
}
