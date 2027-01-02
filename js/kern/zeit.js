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

/* Versteht kurze Eingaben wie "Zahnarzt 14.1. um 15:30", "morgen Training 18 bis 19.30 Uhr", "jeden Dienstag Chor um 17 Uhr", "3. März Referat", "in 20 Minuten Pizza", "Skikurs vom 15. bis 20. Februar".
   Liefert { tag, zeit, bis, bisTag, wdh, teil, rest }, was fehlt, ist null. teil: früh, vormittag, mittag, nachmittag, abend oder nacht */
const MON = ['januar', 'februar', 'märz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember'], ZWO = ['ein', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf'];
const WT = 'montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag', MO = `${MON.join('|')}|jan|feb|mär|apr|jun|jul|aug|sept?|okt|nov|dez`, TEIL = 'früh|vormittag|mittag|nachmittag|abend|nacht', ST = 'eins?|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|elf|zwölf';
/* Was morgens und was abends gemeint ist, wenn nur „um 6“ oder „um 8“ dasteht */
const MORGENS = /aufsteh|aufwach|wecke|frühstück|abflug|\bflug|\bzug\b|losfahr/i, ABENDS = /\b(kino|party|konzert|theater|abendessen|disco|feiern)\b/i;
const eins = (a, b) => { if (Math.abs(a.length - b.length) > 1) return false; let i = 0; while (i < a.length && a[i] === b[i]) i++; return a.slice(i + 1) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i) || a.slice(i) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2)); };
export function lesen(text) {
  let t = ' ' + String(text).replace(/[„“"]/g, '').replace(/,(?=\s)/g, ' ') + ' ', tag = null, zeit = null, bis = null, bisTag = null, nacht = false, wdh = null, teil = null, grob = 0;
  t = t.replace(/\s(?:mrgn|morgn|mogen|moregn|morgne)(?=\s)/gi, ' morgen').replace(/\s(?:übermorgn|übermrgn|uebermorgen)(?=\s)/gi, ' übermorgen').replace(/\s(?:heut|haute)(?=\s)/gi, ' heute').replace(/\sheut(?:e)?abend(?=\s)/gi, ' heute abend').replace(/\sin der (früh|nacht)(?=\s)/gi, ' $1');
  /* Vertipper bei Wochentagen: ein Buchstabe fehlt, ist zu viel oder falsch, zwei sind vertauscht */
  t = t.replace(/(?<=\s)[a-zäöü]{5,11}(?=\s)/gi, (w) => { const k = w.toLowerCase(); if (/tagen?$/.test(k) || TAGE.some((x) => [x.toLowerCase(), x.toLowerCase() + 's'].includes(k))) return w; return TAGE.find((x) => eins(k, x.toLowerCase())) || w; });
  const nimm = (re, f) => { const m = t.match(re); if (m) { const r = f(m); if (r !== false) t = t.replace(m[0], ' '); } }, h = heute();
  const U = (s, m) => (+s > 23 || +(m || 0) > 59 ? null : `${p2(+s)}:${p2(+(m || 0))}`), echt = (y, mo, d) => { const x = new Date(y, mo - 1, d); return x.getMonth() === mo - 1 && x.getDate() === +d ? iso(x) : null; }, zahl = (x) => (/\d/.test(x) ? +x : ZWO.findIndex((w) => x.toLowerCase().startsWith(w)) + 1), W = (x) => TAGE.findIndex((y) => y.toLowerCase() === x.toLowerCase()), naechst = (w) => plus(h, ((w - wtag(h) + 6) % 7) + 1), ANF = '\\s(?:bis |am |zum |ab |den )?', monat = (x) => (/\d/.test(x) ? +x : MON.findIndex((y) => y.startsWith(x.toLowerCase().slice(0, 3))) + 1), te = (x) => { if (x) teil = x.toLowerCase(); };
  /* Wiederholung */
  nimm(RegExp(`\\s(?:jeden|immer am|immer|jede woche am|jede woche) (${WT})s?(?: (${TEIL}))?(?=\\s)`, 'i'), (m) => { wdh = 'woche'; te(m[2]); tag = W(m[1]) === wtag(h) ? h : naechst(W(m[1])); });
  if (!wdh) nimm(RegExp(`\\s(${WT})s(?=\\s)`, 'i'), (m) => { wdh = 'woche'; tag = W(m[1]) === wtag(h) ? h : naechst(W(m[1])); });
  if (!wdh) nimm(/\s(?:jeden tag|täglich)(?=\s)/i, () => { wdh = 'tag'; tag = h; }); if (!wdh) nimm(/\s(?:jeden werktag|werktags)(?=\s)/i, () => { wdh = 'werktag'; tag = wtag(h) < 5 ? h : naechst(0); });
  /* Gleich: in 20 Minuten, in 2 Stunden */
  nimm(/\sin (\d{1,3}|einer|zwei|drei|vier|fünf|zehn) (minuten?|min\.?|stunden?|std\.?)(?=\s)/i, (m) => { const d = new Date(Date.now() + zahl(m[1]) * (/^s/i.test(m[2]) ? 36e5 : 6e4)); zeit = uhr(d); tag = iso(d); });
  /* Mehrere Tage: vom 15. bis 20. Februar, 8.2. bis 14.2., Montag bis Mittwoch */
  if (!tag) nimm(RegExp(`\\s(?:vom |von |ab |am )?(\\d{1,2})\\.(?: ?(\\d{1,2})\\.| ?(${MO})\\.?)? ?(?:bis|-|–)(?: zum| zu)? ?(\\d{1,2})\\.? ?(?:(\\d{1,2})\\.?|(${MO})\\.?)(?: ?(\\d{4}))?(?! ?uhr)(?=\\s)`, 'i'), (m) => { const m2 = monat(m[5] || m[6]), m1 = m[2] || m[3] ? monat(m[2] || m[3]) : m2, f = (y) => { const a = echt(y, m1, +m[1]), b = echt(m2 < m1 ? y + 1 : y, m2, +m[4]); return a && b && b > a ? [a, b] : null; }; let r = f(m[7] ? +m[7] : +h.slice(0, 4)); if (r && !m[7] && r[1] < h) r = f(+h.slice(0, 4) + 1); if (!r) return false; [tag, bisTag] = r; });
  if (!tag) nimm(RegExp(`\\s(?:von |am )?(${WT}) ?(bis|und|-|–) ?(${WT})(?=\\s)`, 'i'), (m) => { const a = naechst(W(m[1])), n = (W(m[3]) - W(m[1]) + 7) % 7; if (!n || (/und/i.test(m[2]) && n > 1)) return false; tag = a; bisTag = plus(a, n); });
  /* Datum zuerst, damit „14.1.“ keine Uhrzeit wird */
  const jahr = (y, mo, d, fest) => { let x = echt(y, mo, d); if (!x && !fest) x = echt(y + 1, mo, d); return x && (!fest && x < h ? echt(y + 1, mo, d) || x : x); };
  if (!tag) nimm(RegExp(`${ANF}(\\d{1,2})\\.(\\d{1,2})\\.(\\d{4}|\\d{2})?(?=\\s)`, 'i'), (m) => { tag = jahr(m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : +h.slice(0, 4), +m[2], +m[1], m[3]); return !!tag; });
  if (!tag) nimm(/\s(?:am|zum|bis|den) (\d{1,2})\.(\d{1,2})(?! ?uhr)(?=\s)/i, (m) => { tag = +m[2] && +m[2] < 13 ? jahr(+h.slice(0, 4), +m[2], +m[1]) : null; return !!tag; });
  if (!tag) nimm(RegExp(`${ANF}(\\d{1,2})\\.? ?(${MO})\\.?(?: (\\d{4}))?(?=\\s)`, 'i'), (m) => { tag = jahr(m[3] ? +m[3] : +h.slice(0, 4), monat(m[2]), +m[1], m[3]); return !!tag; });
  if (!tag) nimm(/\s(?:am|zum|bis|bis zum|ab dem|den) (\d{1,2})\.(?=\s)(?! (?:geburtstag|klasse|stock|platz|spieltag|stunde|runde))/i, (m) => { for (let i = 0; i < 12 && !tag; i++) { const x = plusMonat(h, i), d = echt(+x.slice(0, 4), +x.slice(5, 7), +m[1]); if (d && d >= h) tag = d; } return !!tag; });
  if (!tag) nimm(RegExp(`\\s(?:bis |am |zum |ab )?(übermorgen|morgen|heute)(?: (${TEIL}))?(?=\\s)`, 'i'), (m) => { te(m[2]); tag = plus(h, { heute: 0, morgen: 1, übermorgen: 2 }[m[1].toLowerCase()]); });
  /* „in zwei Wochen Dienstag“, „Dienstag in zwei Wochen“, „übernächste Woche Dienstag“ zählen Kalenderwochen, „übernächsten Dienstag“ ist der nach dem nächsten */
  if (!tag) { const WO_ = '(?:in (\\d|zwei|drei|vier|fünf|sechs) wochen|(übernächste) woche)'; nimm(RegExp(`\\s(?:am )?${WO_} (?:am )?(${WT})(?: (${TEIL}))?(?=\\s)`, 'i'), (m) => { te(m[4]); tag = plus(montag(h), 7 * (m[2] ? 2 : zahl(m[1])) + W(m[3])); }); if (!tag) nimm(RegExp(`\\s(?:am )?(${WT})(?: (${TEIL}))? ${WO_}(?=\\s)`, 'i'), (m) => { te(m[2]); tag = plus(montag(h), 7 * (m[4] ? 2 : zahl(m[3])) + W(m[1])); }); }
  if (!tag) nimm(RegExp(`\\s(?:am )?übernächste[nr]? (${WT})(?: (${TEIL}))?(?=\\s)`, 'i'), (m) => { te(m[2]); tag = plus(naechst(W(m[1])), 7); }); if (!tag) nimm(/\sübernächste woche(?=\s)/i, () => { tag = plus(h, 14); });
  if (!tag) nimm(RegExp(`\\s(?:am )?(${WT}) (?:in einer woche|nächste woche)(?=\\s)`, 'i'), (m) => { tag = plus(montag(h), 7 + W(m[1])); });
  if (!tag) nimm(RegExp(`\\snächste woche (?:am )?(${WT})(?=\\s)`, 'i'), (m) => { tag = plus(montag(h), 7 + W(m[1])); });
  if (!tag) nimm(RegExp(`\\s(?:bis |am |zum |ab |diesen |nächsten |nächste |kommenden )*(${WT}) ?(${TEIL})?(?=\\s)`, 'i'), (m) => { te(m[2]); tag = naechst(W(m[1])); });
  if (!tag) nimm(/\s(?:am )?(Mo|Di|Mi|Do|Fr|Sa)\.?(?=\s)/, (m) => { tag = naechst(TG.indexOf(m[1])); });
  /* Klein geschrieben nur, wenn es nicht „do“ oder „so“ mitten im Satz sein kann */
  if (!tag) nimm(/(?:^|\sam)\s(mo|di|mi|do|fr|sa|so)\.?(?=\s(?:\d|um |ab |früh |abend |$))|\s(mo|di|mi|do|fr|sa|so)\.?(?=\s\d{1,2}(?:[:.]\d\d| ?uhr)\s)/i, (m) => { m[1] ||= m[2]; if (/^so$/i.test(m[1]) && !/\sso\.?\s\d/i.test(t)) return false; tag = naechst(TG.findIndex((x) => x.toLowerCase() === m[1].toLowerCase())); });
  if (!tag) nimm(/\sin (\d{1,3}|einem|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn) (tag|woche)(?:en|n)?(?=\s)/i, (m) => { tag = plus(h, zahl(m[1]) * (/^w/i.test(m[2]) ? 7 : 1)); });
  if (!tag) nimm(/\s(?:in einer woche|nächste woche)(?=\s)/i, () => { tag = plus(h, 7); }); if (!tag) nimm(/\s(?:am )?(?:nächstes )?wochenende(?=\s)/i, () => { tag = wtag(h) > 4 ? h : naechst(5); });
  nimm(/\s(?:am )?(morgens|vormittags?|mittags?|nachmittags?|abends?|nachts)(?=\s)/i, (m) => { if (!/s$/i.test(m[1]) && !/\sam\s/i.test(m[0])) return false; te(m[1].toLowerCase() === 'morgens' ? 'früh' : m[1].replace(/s$/i, '')); });
  /* Zeitspanne, dann einzelne Uhrzeit */
  const Z = '(\\d{1,2})(?:[:.](\\d{2}))?'; if (!zeit) nimm(RegExp(`\\s(?:von |um |ab )?${Z}(?: uhr)? ?(?:bis|-|–) ?${Z}(?: uhr)?(?=\\s)`, 'i'), (m) => { const a = U(m[1], m[2]), c = +m[3] === 24 && !+m[4] ? '00:00' : U(m[3], m[4]), d = c && p2(+c.slice(0, 2) + 12) + c.slice(2); let b = c; if (!a || !b || (!/uhr|:|\.\d\d|von /i.test(m[0]))) return false; /* Ende vor dem Beginn: „9 bis 5“ meint den Nachmittag, ab mittags höchstens 16 Stunden in den nächsten Tag */
    if (a >= b) { const w = (+b.slice(0, 2) + 24) * 60 + +b.slice(3) - +a.slice(0, 2) * 60 - +a.slice(3); if ((a >= '12:00' && w <= 960) || (/abend|nacht/.test(teil) && a >= '05:00' && b <= '08:00')) nacht = true; else if (a < '12:00' && b < '12:00' && d > a) b = d; else return false; } zeit = a; bis = b; });
  if (!zeit) nimm(/\s(?:um |ab |gegen )?(\d{1,2}):(\d{2})(?: uhr)?(?=\s)/i, (m) => { zeit = U(m[1], m[2]); return !!zeit; });
  if (!zeit) nimm(/\s(?:um |ab |gegen )?(\d{1,2})[.](\d{2}) uhr(?=\s)/i, (m) => { zeit = U(m[1], m[2]); return !!zeit; }); if (!zeit) nimm(/\s(?:um|ab|gegen) (\d{1,2})[.](\d{2})(?=\s)/i, (m) => { zeit = U(m[1], m[2]); return !!zeit; });
  /* Steht der Tag schon fest, ist „14.15“ eine Uhrzeit */
  if (!zeit && tag) nimm(/\s(\d{1,2})[.](\d{2})(?=\s)(?! ?(?:km|kilometer|euro|€|min|stunden|grad|prozent|%))/i, (m) => { zeit = U(m[1], m[2]); return !!zeit; });
  if (!zeit) nimm(/\s(?:um |ab |gegen )?(\d{1,2}) ?(?:uhr|h)(?: (\d{2}))?(?=\s)/i, (m) => { zeit = U(m[1], m[2]); if (+m[1] < 6) grob = 1; return !!zeit; });
  /* „viertel nach drei“, „viertel vier“ und „drei viertel vier“, wie man es in Bayern sagt */
  const S = `(\\d{1,2}|${ST})(?: uhr)?(?=\\s)`, G = (s, m) => { if (s < 1 || s > 12) return false; zeit = U(s % 24, m); grob = 1; }; if (!zeit) nimm(RegExp(`\\s(?:um |ab |gegen )?(viertel nach|viertel vor|drei ?viertel|viertel) ${S}`, 'i'), (m) => { const s = zahl(m[2]), n = /nach/i.test(m[1]); return n ? G(s, 15) : G(s - 1 || 12, /^viertel$/i.test(m[1]) ? 15 : 45); });
  /* „um halb vier“ und „um 4“ meinen tagsüber den Nachmittag */
  if (!zeit) nimm(RegExp(`\\s(?:um |ab |gegen )?halb ${S}`, 'i'), (m) => { const s = zahl(m[1]); return s < 1 || s > 12 ? false : G(s - 1 || 12, 30); });
  if (!zeit) nimm(RegExp(`\\s(?:um|gegen|ab) (\\d{1,2}|${ST})(?=\\s)`, 'i'), (m) => { const s = zahl(m[1]); if (s < 1 || s > 23) return false; zeit = U(s); grob = 1; });
  if (zeit) {
    const s = +zeit.slice(0, 2), q = (z, n) => z && p2(+z.slice(0, 2) + n) + z.slice(2), dazu = () => { zeit = q(zeit, 12); if (bis?.startsWith('12')) { bis = '00' + bis.slice(2); nacht = true; } else if (bis && !nacht && +bis.slice(0, 2) < 12) bis = q(bis, 12); };
    if (teil === 'nacht') { if (s === 12) zeit = '00' + zeit.slice(2); if (s === 12 || s < 6) tag = (tag || h) === h && new Date().getHours() < 5 && zeit > uhr(new Date()) ? h : plus(tag || h, 1); else if (s > 7 && s < 12) dazu(); }
    else if ((/abend|nachmittag/.test(teil) && s < 12) || (teil === 'mittag' && s < 6)) dazu();
    else if (grob && !teil && s < 12 && !MORGENS.test(t) && (s < 7 || ABENDS.test(t) || (tag === h && zeit <= uhr(new Date()) && !wdh))) dazu();
  }
  return { tag, zeit, bis, bisTag, nacht, wdh, teil, rest: t.replace(/\s+/g, ' ').replace(/\s(?:um|am|bis|ab|von|im)\s*$/i, '').trim() };
}
