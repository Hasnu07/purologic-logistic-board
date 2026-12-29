// The client's pages and emails in other languages. The pages are written in English only; what a client gets is translated on
// its way out, sentence by sentence, from the list in lang.js. A sentence that is not in the list stays English, so a new one
// never breaks a page. What people typed themselves (names, notes, places) is not in the list and stays as they wrote it.
const ROWS = require('./lang');
const { BRAND_ACCESSORIES, STD_ACCESSORIES } = require('./format');

const LANGS = [['', 'English'], ['it', 'Italiano'], ['de', 'Deutsch'], ['es', 'Español'], ['fr', 'Français']];
const COL = { it: 1, de: 2, es: 3, fr: 4 };
const known = (lang) => Object.hasOwn(COL, lang || '');

const MONTHS = {
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  it: ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'],
  de: ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'],
  es: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
  fr: ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
};
const SHORT = {
  it: ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'], de: ['Jan', 'Feb', 'März', 'Apr', 'Mai', 'Juni', 'Juli', 'Aug', 'Sept', 'Okt', 'Nov', 'Dez'],
  es: ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'], fr: ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juill.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']
};
const EN3 = MONTHS.en.map((m) => m.slice(0, 3));
// "12 Mar 2026", "12 Mar, 14:05", "Mar 2026", "March 2026": only a month beside a number is a date. "2d 10h" is a time that passed.
const DATE = new RegExp(`(\\d{1,2} )(${EN3.join('|')})\\b|\\b(${EN3.join('|')})( \\d{4}\\b)|\\b(${MONTHS.en.join('|')})( \\d{4}\\b)`, 'g');
const HEAD = new RegExp(`^(${EN3.join('|')}), (\\d{1,2})$`); // the top of the calendar
const DAY = { it: 'g', de: 'T', es: 'd', fr: 'j' };
const dates = (lang, t) => t.replace(HEAD, (all, m, d) => d + ' ' + m).replace(DATE, (all, d, m, m2, y2, long, y) => (m ? d + SHORT[lang][EN3.indexOf(m)] : m2 ? SHORT[lang][EN3.indexOf(m2)] + y2 : MONTHS[lang][MONTHS.en.indexOf(long)] + y)).replace(/\b(\d+)d (\d+h)\b/g, (all, n, h) => n + DAY[lang] + ' ' + h);

// "{0}" stands for anything; what it stood for is translated in turn when it is a sentence of its own.
const plain = new Map(), shapes = [];
for (const row of ROWS) {
  if (!/\{#?\d\}/.test(row[0])) { plain.set(row[0], row); continue; }
  const order = [];
  const re = row[0].split(/(\{#?\d\})/).map((p) => { const m = /^\{(#?)(\d)\}$/.exec(p); if (m) { order.push(m[2]); return m[1] ? '(\\d+)' : '(.+?)'; } return p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('');
  shapes.push({ re: new RegExp('^' + re + '$'), order, row, fixed: row[0].replace(/\{#?\d\}/g, '').length });
}
shapes.sort((a, b) => b.fixed - a.fixed); // the sentence with the most words of its own wins

const kept = new Map();
let missing = null;
function look(lang, t, deep) {
  const hit = plain.get(t);
  if (hit) return hit[COL[lang]];
  if (deep < 4) for (const s of shapes) {
    const m = s.re.exec(t);
    if (!m) continue;
    const got = {};
    s.order.forEach((n, i) => { got[n] = m[i + 1]; });
    return s.row[COL[lang]].replace(/\{#?(\d)\}/g, (all, n) => one(lang, got[n], deep + 1));
  }
  // The same sentence with a full stop; "Packing: " before a watch; a list of which every word is known.
  if (t.endsWith('.')) { const same = look(lang, t.slice(0, -1), deep); if (same !== null) return same + '.'; }
  const at = t.indexOf(': ');
  if (at > 0 && plain.has(t.slice(0, at))) return plain.get(t.slice(0, at))[COL[lang]] + ': ' + one(lang, t.slice(at + 2), deep + 1);
  if (t.includes(', ')) { const all = t.split(', '); if (all.every((x) => plain.has(x))) return all.map((x) => plain.get(x)[COL[lang]]).join(', '); }
  return null;
}
function one(lang, t, deep = 0) {
  const out = look(lang, t, deep);
  if (out !== null) return out;
  if (missing && deep === 0 && /[A-Za-z]{2}/.test(t)) missing.add(t);
  return dates(lang, t);
}
// One sentence, without the spaces around it.
function tr(lang, text) {
  if (!known(lang) || !text) return text;
  const [, a, t, b] = /^(\s*)([\s\S]*?)(\s*)$/.exec(String(text));
  if (!t) return text;
  const key = lang + ' ' + t.replace(/\s+/g, ' ');
  if (!kept.has(key)) { if (kept.size > 4000) kept.clear(); kept.set(key, one(lang, key.slice(3))); }
  return a + kept.get(key) + b;
}

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: '\u00a0', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', minus: '−', rarr: '→', times: '×', middot: '·', mdash: '—', ndash: '–', hellip: '…' };
const open = (t) => t.replace(/&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));/gi, (all, d, h, n) => (d ? String.fromCodePoint(+d) : h ? String.fromCodePoint(parseInt(h, 16)) : NAMED[n] ?? all));
const shut = (t) => t.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&#34;', "'": '&#39;' }[c]));
const say = (lang, raw) => { if (!/[A-Za-z]/.test(raw)) return raw; const t = open(raw), out = tr(lang, t); return out === t ? raw : shut(out); };
const PARTS = /<!--[\s\S]*?-->|<(script|style|textarea|svg)\b[\s\S]*?<\/\1>|<(?:"[^"]*"|'[^']*'|[^'">])*>/gi;
const SAID = /(\s(?:placeholder|aria-label|title|alt|data-confirm|data-yes|data-view)=")([^"]*)"/g;
// A whole page. Only words between the tags and in the few attributes people read are touched, and what goes back in is escaped again.
function page(lang, html) {
  if (!known(lang)) return html;
  let out = '', at = 0;
  for (const m of html.matchAll(PARTS)) {
    out += say(lang, html.slice(at, m.index));
    let tag = m[0];
    const quiet = /^<(script|style|svg|!--)/i.test(tag);
    if (!quiet || /^<svg/i.test(tag)) tag = tag.replace(SAID, (all, a, v) => a + say(lang, v) + '"');
    out += tag; at = m.index + m[0].length;
  }
  return (out + say(lang, html.slice(at))).replace('<html lang="en"', `<html lang="${lang}"`);
}
const THINGS = new Set([...STD_ACCESSORIES, ...Object.values(BRAND_ACCESSORIES).flat()]);
// The few words the scripts on a page say by themselves.
const forScripts = (lang) => (known(lang) ? Object.fromEntries(ROWS.filter((r) => r.js || THINGS.has(r[0])).map((r) => [r[0], r[COL[lang]]])) : null);

module.exports = { LANGS, known, tr, page, forScripts, collect: (set) => { missing = set; kept.clear(); }, ROWS };
