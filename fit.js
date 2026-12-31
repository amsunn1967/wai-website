// Chrome on Android can ask for the "desktop site", also inside the WAI app. It then lays the page out 980 pixels wide and shrinks it
// to the screen: on a closed foldable, text comes out at a third of its size. The page's viewport line is ignored in that mode.
// This finds that case, enlarges the page by the same amount, and gives the styles the real screen width, so the phone layout shows.
// It changes nothing on phones in normal mode, iPhones, iPads and computers. Load it after the styles.
{
const device = window.screen, root = document.documentElement, was = new Map(); // was: the styles as written
const each = (list, f) => { for (const r of list) { f(r); if (r.cssRules) each(r.cssRules, f); } };
const set = (rule, part, key, change) => {
  if (!was.has(rule)) was.set(rule, part[key]);
  const text = change(was.get(rule));
  if (part[key] !== text) part[key] = text;
};
let now = 1;
const fit = () => {
  const seen = window.visualViewport, real = Math.min(outerWidth || Infinity, device.width, seen ? seen.width * seen.scale : Infinity), shrunk = innerWidth / real;
  const by = navigator.maxTouchPoints > 0 && /Linux|Android/.test(navigator.platform) && shrunk > 1.1 && shrunk < 4 ? shrunk : 1;
  root.style.zoom = by === 1 ? '' : by * (real >= 600 && real <= 1100 ? 1.12 : 1); // 1.12: as in the styles for open foldables
  if (by === now) return;
  now = by;
  for (const sheet of document.styleSheets) {
    let list; try { list = sheet.cssRules; } catch { continue; } // Google's fonts can't be read, and needn't be
    each(list, r => {
      if (r.media && /width/.test(r.media.mediaText)) set(r, r.media, 'mediaText', t => t.replace(/([\d.]+)px/g, (_, n) => n * by + 'px'));
      else if (r.style && /\d(vw|d?vh)\b/.test(was.get(r) ?? r.style.cssText)) set(r, r.style, 'cssText', t => t.replace(/([\d.]+)(vw|d?vh)\b/g, (_, n, unit) => n / by + unit));
    });
  }
};
fit();
addEventListener('resize', fit); // folded, unfolded or turned
addEventListener('load', fit); // some phones know the real width only now
}
