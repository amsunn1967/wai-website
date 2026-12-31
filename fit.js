// Two jobs. Load it after the styles.
// 1. Chrome on Android can ask for the "desktop site", also inside the WAI app. It then lays the page out 980 pixels wide and shrinks it
//    to the screen: on a closed foldable, text comes out at a third of its size. The page's viewport line is ignored in that mode.
//    This finds that case, enlarges the page by the same amount, and gives the styles the real screen width.
// 2. wai-fitness.com/phone opens /?phone: always the phone layout, with a short menu (.phone in index.html), on any screen.
// Otherwise it changes nothing: phones in normal mode, iPhones, iPads and computers.
{
const PHONE = 480; // the styles show the phone layout up to this width
const device = window.screen, root = document.documentElement, was = new Map(); // was: the styles as written
const phone = new URLSearchParams(location.search).has('phone');
root.classList.toggle('phone', phone);
const each = (list, f) => { for (const r of list) { f(r); if (r.cssRules) each(r.cssRules, f); } };
const set = (rule, part, key, change) => {
  if (!was.has(rule)) was.set(rule, part[key]);
  const text = change(was.get(rule));
  if (part[key] !== text) part[key] = text;
};
let now = '1 1 1';
const fit = () => {
  const seen = window.visualViewport, real = Math.min(outerWidth || Infinity, device.width, seen ? seen.width * seen.scale : Infinity), shrunk = innerWidth / real;
  const by = navigator.maxTouchPoints > 0 && /Linux|Android/.test(navigator.platform) && shrunk > 1.1 && shrunk < 4 ? shrunk : 1;
  const width = innerWidth / by, small = phone && width > PHONE, computer = small && width > 1100;
  // zoom: how much larger the page is drawn. wide, across, down: what to do with widths in @media, with vw, and with vh
  const zoom = by * (computer ? 1 : small ? 1.35 : width >= 600 && width <= 1100 ? 1.12 : 1); // 1.12: as in the styles for open foldables
  const wide = small ? innerWidth / PHONE : by, across = computer ? innerWidth / PHONE : small ? zoom : by, down = small ? zoom : by;
  root.style.zoom = by === 1 && !small ? '' : zoom;
  root.classList.toggle('column', computer);
  const key = [wide, across, down].join(' ');
  if (key === now) return;
  now = key;
  for (const sheet of document.styleSheets) {
    let list; try { list = sheet.cssRules; } catch { continue; } // Google's fonts can't be read, and needn't be
    each(list, r => {
      if (r.media && /width/.test(r.media.mediaText)) set(r, r.media, 'mediaText', t => t.replace(/([\d.]+)px/g, (_, n) => n * wide + 'px'));
      else if (r.style && /\d(vw|d?vh)\b/.test(was.get(r) ?? r.style.cssText)) set(r, r.style, 'cssText', t => t.replace(/([\d.]+)(vw|d?vh)\b/g, (_, n, unit) => n / (unit === 'vw' ? across : down) + unit));
    });
  }
};
fit();
addEventListener('resize', fit); // folded, unfolded or turned
addEventListener('load', fit); // some phones know the real width only now
}
