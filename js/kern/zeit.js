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
/* Intl-Formate sind teuer, deshalb je Angabe nur eines */
const FORM = {}, form = (o) => (FORM[JSON.stringify(o)] ||= new Intl.DateTimeFormat('de-DE', o));
export const fmt = (tag, o = { weekday: 'short', day: 'numeric', month: 'short' }) => (tag ? form(o).format(datum(tag)) : '');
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

/* Versteht kurze Eingaben wie "Zahnarzt 14.1. um 15:30", "morgen Training 18 bis 19.30 Uhr", "jeden Dienstag Chor um 17 Uhr", "3. März Referat", "in 20 Minuten Pizza".
   Liefert { tag, zeit, bis, wdh, rest }, was fehlt, ist null */
const MON = ['januar', 'februar', 'märz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember'], ZWO = ['ein', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf'];
export function lesen(text) {
  let t = ' ' + String(text).replace(/[„“"]/g, '').replace(/,(?=\s)/g, ' ') + ' ', tag = null, zeit = null, bis = null, wdh = null;
  const nimm = (re, f) => { const m = t.match(re); if (m) { const r = f(m); if (r !== false) t = t.replace(m[0], ' '); } }, h = heute();
  const U = (s, m) => (+s > 23 || +(m || 0) > 59 ? null : `${p2(+s)}:${p2(+(m || 0))}`), echt = (y, mo, d) => { const x = new Date(y, mo - 1, d); return x.getMonth() === mo - 1 && x.getDate() === +d ? iso(x) : null; }, zahl = (x) => (/\d/.test(x) ? +x : ZWO.findIndex((w) => x.toLowerCase().startsWith(w)) + 1), W = (x) => TAGE.findIndex((y) => y.toLowerCase() === x.toLowerCase()), naechst = (w) => plus(h, ((w - wtag(h) + 6) % 7) + 1), ANF = '\\s(?:bis |am |zum |ab |den )?';
  /* Wiederholung */
  nimm(/\s(?:jeden|immer am|immer|jede woche am|jede woche) (montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)s?(?=\s)/i, (m) => { wdh = 'woche'; tag = W(m[1]) === wtag(h) ? h : naechst(W(m[1])); });
  if (!wdh) nimm(/\s(montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)s(?=\s)/i, (m) => { wdh = 'woche'; tag = W(m[1]) === wtag(h) ? h : naechst(W(m[1])); });
  if (!wdh) nimm(/\s(?:jeden tag|täglich)(?=\s)/i, () => { wdh = 'tag'; tag = h; }); if (!wdh) nimm(/\s(?:jeden werktag|werktags)(?=\s)/i, () => { wdh = 'werktag'; tag = wtag(h) < 5 ? h : naechst(0); });
  /* Gleich: in 20 Minuten, in 2 Stunden */
  nimm(/\sin (\d{1,3}|einer|zwei|drei|vier|fünf|zehn) (minuten?|min\.?|stunden?|std\.?)(?=\s)/i, (m) => { const d = new Date(Date.now() + zahl(m[1]) * (/^s/i.test(m[2]) ? 36e5 : 6e4)); zeit = uhr(d); tag = iso(d); });
  /* Datum zuerst, damit „14.1.“ keine Uhrzeit wird */
  if (!tag) nimm(RegExp(`${ANF}(\\d{1,2})\\.(\\d{1,2})\\.(\\d{4}|\\d{2})?(?=\\s)`, 'i'), (m) => { const y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : +h.slice(0, 4); let d = echt(y, +m[2], +m[1]); if (!d && !m[3]) d = echt(y + 1, +m[2], +m[1]); if (!d) return false; tag = !m[3] && d < h ? echt(y + 1, +m[2], +m[1]) || d : d; });
  if (!tag) nimm(RegExp(`${ANF}(\\d{1,2})\\.? ?(${MON.join('|')}|jan|feb|mär|apr|jun|jul|aug|sept?|okt|nov|dez)\\.?(?: (\\d{4}))?(?=\\s)`, 'i'), (m) => { const mo = MON.findIndex((x) => x.startsWith(m[2].toLowerCase().slice(0, 3))) + 1, y = m[3] ? +m[3] : +h.slice(0, 4), d = echt(y, mo, +m[1]); if (!d) return false; tag = !m[3] && d < h ? echt(y + 1, mo, +m[1]) || d : d; });
  if (!tag) nimm(/\s(?:bis |am |zum |ab )?(übermorgen|morgen|heute)(?: (?:früh|vormittag|mittag|nachmittag|abend|nacht))?(?=\s)/i, (m) => { tag = plus(h, { heute: 0, morgen: 1, übermorgen: 2 }[m[1].toLowerCase()]); });
  if (!tag) nimm(/\s(?:am )?(montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag) (?:in einer woche|nächste woche)(?=\s)/i, (m) => { tag = plus(montag(h), 7 + W(m[1])); });
  if (!tag) nimm(/\snächste woche (?:am )?(montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)(?=\s)/i, (m) => { tag = plus(montag(h), 7 + W(m[1])); });
  if (!tag) nimm(/\s(?:bis |am |zum |ab |nächsten |nächste |kommenden )*(montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)(?:früh|vormittag|mittag|nachmittag|abend)?(?=\s)/i, (m) => { tag = naechst(W(m[1])); });
  if (!tag) nimm(/\s(?:am )?(Mo|Di|Mi|Do|Fr|Sa)\.?(?=\s)/, (m) => { tag = naechst(TG.indexOf(m[1])); });
  if (!tag) nimm(/\sin (\d{1,3}|einem|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn) (tag|woche)(?:en|n)?(?=\s)/i, (m) => { tag = plus(h, zahl(m[1]) * (/^w/i.test(m[2]) ? 7 : 1)); });
  if (!tag) nimm(/\s(?:in einer woche|nächste woche)(?=\s)/i, () => { tag = plus(h, 7); }); if (!tag) nimm(/\s(?:am )?(?:nächstes )?wochenende(?=\s)/i, () => { tag = wtag(h) > 4 ? h : naechst(5); });
  /* Zeitspanne, dann einzelne Uhrzeit */
  const Z = '(\\d{1,2})(?:[:.](\\d{2}))?'; if (!zeit) nimm(RegExp(`\\s(?:von |um |ab )?${Z}(?: uhr)? ?(?:bis|-|–) ?${Z}(?: uhr)?(?=\\s)`, 'i'), (m) => { const a = U(m[1], m[2]), b = U(m[3], m[4]); if (!a || !b || a >= b || (!/uhr|:|\.\d\d|von /i.test(m[0]))) return false; zeit = a; bis = b; });
  if (!zeit) nimm(/\s(?:um |ab |gegen )?(\d{1,2}):(\d{2})(?: uhr)?(?=\s)/i, (m) => { zeit = U(m[1], m[2]); return !!zeit; });
  if (!zeit) nimm(/\s(?:um |ab |gegen )?(\d{1,2})[.](\d{2}) uhr(?=\s)/i, (m) => { zeit = U(m[1], m[2]); return !!zeit; }); if (!zeit) nimm(/\s(?:um|ab|gegen) (\d{1,2})[.](\d{2})(?=\s)/i, (m) => { zeit = U(m[1], m[2]); return !!zeit; });
  if (!zeit) nimm(/\s(?:um |ab |gegen )?(\d{1,2}) ?uhr(?: (\d{2}))?(?=\s)/i, (m) => { zeit = U(m[1], m[2]); return !!zeit; });
  /* „um halb vier“ und „um 4“ meinen tagsüber den Nachmittag */
  const tags = (s) => (s < 7 ? s + 12 : s); if (!zeit) nimm(/\s(?:um |ab |gegen )?halb (\d{1,2}|ein|eins|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|elf|zwölf)(?: uhr)?(?=\s)/i, (m) => { const s = zahl(m[1]); if (s < 1 || s > 12) return false; zeit = U(tags(s - 1 || 12), 30); });
  if (!zeit) nimm(/\s(?:um|gegen|ab) (\d{1,2}|eins|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|elf|zwölf)(?=\s)/i, (m) => { const s = zahl(m[1]); if (s < 1 || s > 23) return false; zeit = U(tags(s)); });
  return { tag, zeit, bis, wdh, rest: t.replace(/\s+/g, ' ').replace(/\s(?:um|am|bis|ab|von|im)\s*$/i, '').trim() };
}
