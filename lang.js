// English or French. The pages are written in English. When a visitor chooses FR (or opens an address with ?lang=fr), this replaces each English
// text on the page by its French one from fr.js, also in parts drawn later: the booking window, My account, notes. A text without French stays in English.
// So: after changing or adding an English text anywhere, change or add its line in fr.js. Load this file in the head, before away.js.
// The choice is kept on the device. Class names (X WAI Z, WAI Cyclone...) are never translated.
(() => {
const KEY = 'wai-lang', AT = 'wai-lang-at', root = document.documentElement, asked = new URLSearchParams(location.search).get('lang');
let lang = 'en';
try { if (asked === 'fr' || asked === 'en') localStorage.setItem(KEY, asked); lang = localStorage.getItem(KEY) || 'en'; } catch { lang = asked || 'en'; }
const fr = lang === 'fr';

const css = document.createElement('style');
css.textContent = `.lang{display:inline-flex;flex:none;border:1.5px solid currentColor;border-radius:10px;overflow:hidden;color:light-dark(#03606a,#4fc3cd)}
.lang button{min-width:40px;min-height:44px;margin:0;padding:0 7px;border:0;background:none;color:inherit;font:700 16px/1 Montserrat,sans-serif;cursor:pointer}
.lang button[aria-pressed=true]{background:#03606a;color:#fff}
.lang button:focus-visible{outline:3px solid #F19A5C;outline-offset:-3px}
html[lang=fr] #sess .btn{padding-left:10px;padding-right:10px;max-width:100%}
@media print{.lang{display:none!important}}
.fr-wait body{visibility:hidden}`;
document.head.append(css);

document.addEventListener('click', e => {
  const b = e.target.closest?.('.lang [data-lang]');
  if (!b || b.dataset.lang === lang) return;
  try {
    localStorage.setItem(KEY, b.dataset.lang);
    // the page loads again: stay at the same section
    const s = [...document.querySelectorAll('main section[id]')].filter(x => x.getBoundingClientRect().top < innerHeight * .4).pop();
    if (s && scrollY > 200) sessionStorage.setItem(AT, s.id);
  } catch {}
  const u = new URL(location.href);
  u.searchParams.delete('lang');
  if (!storageWorks()) u.searchParams.set('lang', b.dataset.lang);
  u.hash = '';
  if (u.href === location.href.replace(/#.*$/, '')) location.reload(); else location.replace(u.href);
});
const storageWorks = () => { try { return !!localStorage.getItem(KEY); } catch { return false; } };
const buttons = () => document.querySelectorAll('.lang [data-lang]').forEach(b => b.setAttribute('aria-pressed', b.dataset.lang === lang));
const backToSection = () => { try { const id = sessionStorage.getItem(AT); sessionStorage.removeItem(AT); if (id) document.getElementById(id)?.scrollIntoView({ behavior: 'instant' }); } catch {} };
const parsed = new Promise(ok => document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', ok) : ok());

if (!fr) return void parsed.then(() => { buttons(); requestAnimationFrame(backToSection); });

// ---- French ----
root.lang = 'fr';
root.classList.add('fr-wait');
const show = () => root.classList.remove('fr-wait');
const words = new Promise((ok, no) => { const s = document.createElement('script'); s.src = '/fr.js'; s.onload = ok; s.onerror = no; document.head.append(s); });
setTimeout(show, 4000); // never leave anyone with an empty page

// Dates as this website writes them in English: "Friday 8 January 2027", "Fri, 8 Jan", "8 January", "4 to 9 Jan", "January", "Fri"
const DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'], MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const EN_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], EN_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const D = '(?:Sun|Mon|Tue|Wed|Thu|Fri|Sat)(?:day|sday|nesday|rsday|urday)?', M = '(?:' + EN_MONTHS.map(m => m.slice(0, 3) + `(?:${m.slice(3)})?`).join('|').replace('Sep(', 'Sept?(') + ')';
const dayName = x => { const i = EN_DAYS.findIndex(d => d.startsWith(x.slice(0, 3))); return x.length > 3 ? DAYS[i] : DAYS[i].slice(0, 3) + '.'; };
const monthName = (x, full) => { const i = EN_MONTHS.findIndex(m => m.startsWith(x.slice(0, 3))); return full || x.length > 3 && x !== 'Sept' ? MONTHS[i] : SHORT[i]; };
const first = n => n === '1' ? '1er' : n;
const DATE = `(?:(?:${D}),? )?\\d{1,2} ${M}(?: \\d{4})?|\\d{1,2}(?: ${M})? to \\d{1,2} ${M}|${D}|${M}`;
const ONE = new RegExp(`^(?:(${D}),? )?(\\d{1,2}) (${M})( \\d{4})?$`), RANGE = new RegExp(`^(\\d{1,2})(?: (${M}))? to (\\d{1,2}) (${M})$`), isDay = new RegExp(`^${D}$`), isMonth = new RegExp(`^${M}$`);
const date = s => {
  let m;
  if (isDay.test(s)) return dayName(s);
  if (isMonth.test(s)) return monthName(s);
  if (m = RANGE.exec(s)) return `${first(m[1])}${m[2] ? ' ' + monthName(m[2]) : ''} au ${first(m[3])} ${monthName(m[4])}`;
  if (m = ONE.exec(s)) return `${m[1] ? dayName(m[1]) + ' ' : ''}${first(m[2])} ${monthName(m[3], m[1]?.length > 3)}${m[4] || ''}`;
  return null;
};

// The lines of fr.js. In a line, {d} is a date, {n} a number, {t} one or more times, {} anything. In French they come back in the same order, or as {1}, {2} when the order differs
const exact = new Map(), patterns = [], known = new Map(), missing = new Set();
const KIND = { '{d}': `(${DATE})`, '{n}': '(\\d[\\d,]*)', '{t}': '(\\d\\d:\\d\\d(?:, \\d\\d:\\d\\d)*)', '{}': '(.+?)' };
const even = s => s.replace(/\s+/g, ' ').trim();
const learn = list => { for (const [en, f] of Object.entries(list)) {
  const k = even(en);
  if (/\{[dnt]?\}/.test(k)) patterns.push([new RegExp('^' + k.split(/(\{[dnt]?\})/).map(p => KIND[p] || p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('') + '$'), f, k.match(/\{[dnt]?\}/g)]);
  else exact.set(k, f);
} };
const money = s => s.replace(/Rs (\d{1,3}),(\d{3})/g, 'Rs $1\u00a0$2').replace(/ ([?!:;»])/g, '\u00a0$1').replace(/« /g, '«\u00a0');
const whole = s => {
  const at = exact.get(s) ?? date(s);
  if (at != null) return at;
  for (const [re, f, kinds] of patterns) {
    const m = re.exec(s);
    if (!m) continue;
    let i = 0;
    return f.replace(/\{([dnt]|\d+)?\}/g, (_, n) => { const j = n > 0 ? +n : ++i, v = m[j]; return (kinds[j - 1] === '{d}' ? date(v) : isDay.test(v) || isMonth.test(v) ? null : text(v)) ?? v; }); // a person called May or April keeps the name
  }
  return null;
};
// One text. When it isn't known as a whole, each sentence on its own
const text = s => {
  const k = even(s);
  if (!/[a-z]{2}/i.test(k)) return null;
  if (known.has(k)) return known.get(k);
  let out = whole(k);
  if (out == null) {
    const parts = k.split(/(?<=[.!?:,”])(?= )/);
    if (parts.length > 1 && !/</.test(k)) {
      // the longest run of sentences that is known comes first
      let done = '', hit = false;
      for (let i = 0; i < parts.length;) {
        let n = parts.length, v = null;
        for (; n > i; n--) { v = whole(parts.slice(i, n).join('').trim()); if (v != null) break; }
        if (v == null) { done += parts[i++]; } else { done += (i ? ' ' : '') + v; i = n; hit = true; }
      }
      if (hit) out = done;
    }
  }
  if (out != null) out = money(/^(<\d+>)*[A-Z]/.test(k) ? out.replace(/^(?:<\d+>)*[a-zà-ÿ]/, x => x.slice(0, -1) + x.slice(-1).toUpperCase()) : out); else missing.add(k);
  known.set(k, out);
  return out;
};
// Longer texts such as WhatsApp messages, line by line. Spaces at the ends stay, so people can type after "Mon nom : "
window.waiFr = s => s.split('\n').map(l => { const t = text(l); return t == null ? l : l.match(/^\s*/)[0] + t + l.match(/\s*$/)[0]; }).join('\n');
window.waiFr.missing = missing;

// A text with links or bold words in it is one line in fr.js: "See <0>the waiver</0> first". The links themselves stay, only their words change and, if needed, their order
const INLINE = new Set(['A', 'B', 'STRONG', 'EM', 'I', 'SPAN']), SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'IFRAME']);
const ATTRS = ['aria-label', 'alt', 'placeholder', 'title', 'aria-valuetext', 'label'];
const ours = new WeakMap(); // texts this file wrote
const hasText = el => [...el.childNodes].some(n => n.nodeType === 3 && /[a-z]{2}|\d/i.test(n.data));
const words1 = (el, kids) => [...el.childNodes].map(n => {
  if (n.nodeType === 3) return n.data.replace(/</g, '‹');
  if (n.nodeType !== 1) return '';
  const i = kids.push(n) - 1;
  return INLINE.has(n.tagName) && !n.matches('.lang, [data-apart]') ? `<${i}>${words1(n, kids)}</${i}>` : `<${i}/>`;
}).join('');
const fill = (el, s, kids, at = { i: 0 }) => {
  const out = [], re = /<(\/?)(\d+)(\/?)>/g;
  while (at.i < s.length) {
    re.lastIndex = at.i;
    const m = re.exec(s);
    const t = s.slice(at.i, m ? m.index : s.length);
    if (t) out.push(document.createTextNode(t));
    if (!m) { at.i = s.length; break; }
    at.i = re.lastIndex;
    if (m[1]) break;
    const kid = kids[m[2]];
    if (!m[3]) fill(kid, s, kids, at);
    out.push(kid);
  }
  // keep the node when only its words change: code may hold on to it
  if (out.length === 1 && el.childNodes.length === 1 && el.firstChild.nodeType === 3 && out[0].nodeType === 3) el.firstChild.data = out[0].data;
  else el.replaceChildren(...out);
};
const attrs = el => { for (const a of ATTRS) {
  const v = el.getAttribute(a), mine = ours.get(el)?.[a];
  if (!v || v === mine) continue;
  const t = text(v);
  if (t != null) { if (t !== v) el.setAttribute(a, t); ours.set(el, { ...ours.get(el), [a]: t }); }
} };
const visit = el => {
  if (SKIP.has(el.tagName) || el.matches('.lang, [translate=no]')) return;
  attrs(el);
  if (!hasText(el)) { for (const c of [...el.children]) visit(c); return; }
  const kids = [], s = words1(el, kids), k = even(s);
  if (ours.get(el)?.words === k) { kids.forEach(attrs); return; }
  if (el.tagName === 'OPTION' && !el.hasAttribute('value')) el.value = el.textContent; // the answer that is saved stays the English one
  const t = text(s);
  if (t != null) { fill(el, s.match(/^\s*/)[0] + t + s.match(/\s*$/)[0], kids); ours.set(el, { ...ours.get(el), words: even(words1(el, [])) }); }
  for (const c of kids) { attrs(c); if (!INLINE.has(c.tagName) || t == null) visit(c); }
};
// the outermost element whose own words changed: a bold word inside a sentence belongs to the sentence
const unit = el => { while (el.parentElement && INLINE.has(el.tagName) && hasText(el.parentElement)) el = el.parentElement; return el; };

Promise.all([parsed, words]).then(() => {
  learn(window.WAI_FR);
  const main = new MutationObserver(list => {
    const todo = new Set();
    const attributes = new Set();
    for (const r of list) {
      const el = r.target.nodeType === 1 ? r.target : r.target.parentElement;
      if (!el?.isConnected) continue;
      if (r.type === 'attributes') attributes.add(el);
      else if (r.type === 'childList' && !hasText(el)) { for (const n of r.addedNodes) if (n.nodeType === 1) todo.add(n); } // a new part in a large block: only that part
      else todo.add(unit(el));
    }
    for (const el of attributes) if (el.isConnected && !el.closest('.lang, [translate=no]')) attrs(el);
    for (const el of todo) if (el.isConnected && !el.closest('.lang, [translate=no]')) visit(el);
    main.takeRecords();
  });
  document.title = text(document.title) ?? document.title;
  visit(document.body);
  buttons();
  main.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  show();
  dispatchEvent(new Event('resize')); // the top bar measures its height again
  requestAnimationFrame(backToSection);
}).catch(e => { console.error(e); root.lang = 'en'; buttons(); show(); });
})();
