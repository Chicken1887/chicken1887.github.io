/* Datum und Uhrzeit. Tage sind immer Texte wie "2026-12-28", Uhrzeiten wie "07:10". */
import { useState, useEffect } from '../lib/preact.js';

const p2 = (n) => String(n).padStart(2, '0');
export const iso = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const uhr = (d) => `${p2(d.getHours())}:${p2(d.getMinutes())}`;
export const jetzt = () => new Date();
export const heute = () => iso(new Date());
export const datum = (tag, zeit = '00:00') => { const [y, m, d] = tag.split('-').map(Number), [h, n] = (zeit || '00:00').split(':').map(Number); return new Date(y, m - 1, d, h || 0, n || 0); };
export const plus = (tag, n) => { const d = datum(tag); d.setDate(d.getDate() + n); return iso(d); };
export const plusMonat = (tag, n) => { const d = datum(tag); d.setDate(1); d.setMonth(d.getMonth() + n); return iso(d); };
/* Montag = 0 … Sonntag = 6 */
export const wtag = (tag) => (datum(tag).getDay() + 6) % 7;
export const montag = (tag) => plus(tag, -wtag(tag));
const utc = (tag) => { const [y, m, d] = tag.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
export const abstand = (a, b = heute()) => utc(a) - utc(b);
export const minuten = (z) => { const [h, m] = String(z || '0:0').split(':').map(Number); return h * 60 + (m || 0); };
export const ausMinuten = (m) => `${p2(Math.floor(((m % 1440) + 1440) % 1440 / 60))}:${p2(Math.round(m) % 60)}`;
export const TAGE = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
export const TG = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
export const fmt = (tag, o = { weekday: 'short', day: 'numeric', month: 'short' }) => (tag ? datum(tag).toLocaleDateString('de-DE', o) : '');
export const lang = (tag) => fmt(tag, { weekday: 'long', day: 'numeric', month: 'long' });
export const kurz = (tag) => fmt(tag, { day: 'numeric', month: 'numeric' });
export const relativ = (tag) => {
  const n = abstand(tag);
  return n === 0 ? 'heute' : n === 1 ? 'morgen' : n === -1 ? 'gestern' : n > 1 && n < 7 ? TAGE[wtag(tag)] : n > 0 ? `in ${n} Tagen` : `vor ${-n} Tagen`;
};
export const dauer = (sek) => { const s = Math.max(0, Math.round(sek)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return h ? `${h}:${p2(m)}:${p2(s % 60)}` : `${m}:${p2(s % 60)}`; };
export const stdMin = (min) => { const m = Math.round(min), h = Math.floor(m / 60); return h ? `${h} Std.${m % 60 ? ` ${m % 60} Min.` : ''}` : `${m} Min.`; };
export const kw = (tag) => { const do_ = plus(montag(tag), 3), eins = montag(`${do_.slice(0, 4)}-01-04`); return Math.floor(abstand(do_, eins) / 7) + 1; };

/* Zeichnet eine Ansicht alle ms neu und sofort, wenn die Seite wieder sichtbar wird */
export function useTakt(ms = 30000) {
  const [, s] = useState(0);
  useEffect(() => {
    const f = () => { if (!document.hidden) s((x) => x + 1); }, t = setInterval(f, ms);
    document.addEventListener('visibilitychange', f);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', f); };
  }, [ms]);
  return new Date();
}

/* Versteht kurze Eingaben wie "Mathe S. 23 bis Freitag", "Zahnarzt 14.1. um 15:30", "morgen Training 18 Uhr" */
export function lesen(text) {
  let t = ' ' + text + ' ', tag = null, zeit = null;
  const nimm = (re, f) => { const m = t.match(re); if (m) { const r = f(m); if (r !== false) t = t.replace(m[0], ' '); } };
  const h = heute();
  nimm(/\s(?:um |ab )?(\d{1,2}):(\d{2})(?: uhr)?(?=\s)/i, (m) => { if (+m[1] > 23 || +m[2] > 59) return false; zeit = p2(+m[1]) + ':' + m[2]; });
  if (!zeit) nimm(/\s(?:um |ab )?(\d{1,2}) uhr(?: (\d{2}))?(?=\s)/i, (m) => { if (+m[1] > 23) return false; zeit = p2(+m[1]) + ':' + (m[2] || '00'); });
  nimm(/\s(?:bis |am |zum )?(\d{1,2})\.(\d{1,2})\.(\d{4}|\d{2})?(?=\s)/i, (m) => {
    if (+m[2] < 1 || +m[2] > 12 || +m[1] < 1 || +m[1] > 31) return false;
    const y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : +h.slice(0, 4);
    tag = `${y}-${p2(+m[2])}-${p2(+m[1])}`; if (!m[3] && tag < h) tag = `${y + 1}${tag.slice(4)}`;
  });
  if (!tag) nimm(/\s(?:bis |am |zum )?(übermorgen|morgen|heute)(?=\s)/i, (m) => { tag = plus(h, { heute: 0, morgen: 1, übermorgen: 2 }[m[1].toLowerCase()]); });
  if (!tag) nimm(/\s(?:bis |am |zum |nächsten |nächste )*(montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)(?=\s)/i, (m) => {
    const w = TAGE.findIndex((x) => x.toLowerCase() === m[1].toLowerCase()); tag = plus(h, ((w - wtag(h) + 6) % 7) + 1);
  });
  if (!tag) nimm(/\sin (\d{1,3}) tagen(?=\s)/i, (m) => { tag = plus(h, +m[1]); });
  return { tag, zeit, rest: t.replace(/\s+/g, ' ').trim() };
}
