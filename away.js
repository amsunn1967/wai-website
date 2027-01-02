// WhatsApp and Google Maps links. No website can pull someone back out of another app, so this keeps the WAI page open behind it:
// - Android: opens the app directly, without a web page in between, which used to be what people came back to
// - iPhone and iPad: WhatsApp in the same tab, which stays on WAI when the app opens. The map in a new tab, because many iPhones have no Google Maps app
// - computers: a new tab. Browsers inside other apps: the web page
// Messages to WAI start with "Back to website" and a link (/back): once sent, one tap on it in the chat opens the website. WhatsApp can't hold a real button. It comes first, because many messages end with blanks to fill in.
// Phones, first time on each device: says so before WhatsApp opens, because the phone's Back button often doesn't lead back to WAI.
// Then it says how to come back, and "Welcome back" on return, with the page where it was left.
// The Wix booking pages have their own copy, for WhatsApp only (custom embed "WhatsApp and back"): after a change to that part, update it too.
(() => {
  if (window.top !== window) return;
  const KEY = 'wai-whatsapp', HOUR = 36e5, onWix = /wixsite\.com$/.test(location.hostname);
  const ua = navigator.userAgent, touch = navigator.maxTouchPoints > 0;
  const inside = /; wv\)|FBA[NV]|Instagram/.test(ua); // the browser inside Instagram, Facebook and the like can't open apps this way
  const android = /Android/.test(ua) || touch && /^Linux (arm|aarch)/i.test(navigator.platform); // the second: Chrome's "desktop site"
  const apple = /iPhone|iPad|iPod/.test(ua) || touch && /^Mac/.test(navigator.platform);
  const store = v => { try { v ? sessionStorage.setItem(KEY, JSON.stringify(v)) : sessionStorage.removeItem(KEY); } catch {} };
  const stored = () => { try { const v = JSON.parse(sessionStorage.getItem(KEY)); return v && Date.now() - v.at < 3 * HOUR ? v : null; } catch { return null; } };
  const told = () => { try { return !!localStorage.getItem(KEY); } catch { return false; } };
  const say = window.waiFr || (t => t); // French page: messages in French too (lang.js)
  const SITE = '\u{1F449} *BACK TO WEBSITE:* https://wai-fitness.com/back'; // the stars make it bold in WhatsApp
  const MAP = /^https:\/\/maps\.app\.goo\.gl\//;
  const ours = a => a && !('map' in a.dataset) && (MAP.test(a.href) || /^https:\/\/(wa\.me|api\.whatsapp\.com)\//.test(a.href)); // data-map: opens WAI's own map first

  const css = document.createElement('style');
  css.textContent = `.wa-back{position:fixed;z-index:2147483000;left:50%;bottom:16px;transform:translateX(-50%);width:calc(100% - 24px);max-width:460px;box-sizing:border-box;margin:0;padding:18px;border-radius:16px;background:#1A1A1A;color:#F8F9FA;font:500 18px/1.45 Montserrat,sans-serif;text-align:left;box-shadow:0 10px 30px rgba(0,0,0,.35)}
.wa-back b{display:block;font-size:20px}.wa-back p{margin:2px 0 14px;color:#F8F9FA;font-size:18px}.wa-back div{display:flex;flex-wrap:wrap;gap:10px}
.wa-back :is(a,button){flex:1 1 auto;display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;min-height:50px;padding:8px 16px;border:2px solid #F19A5C;border-radius:10px;background:#F19A5C;color:#1A1A1A!important;font:700 18px/1.2 Montserrat,sans-serif;text-decoration:none!important;cursor:pointer}
.wa-back .again{background:none;color:#F8F9FA!important;border-color:#8a9094}
.wa-back :is(a,button):focus-visible{outline:3px solid #fff;outline-offset:2px}`;
  document.head.append(css);

  let note, left = false, timer, off;
  const close = () => { clearTimeout(off); note?.remove(); note = null; store(null); left = false; };
  const show = (title, text, href, before) => {
    clearTimeout(off);
    note?.remove();
    note = document.createElement('div');
    note.className = 'wa-back';
    note.setAttribute('role', 'status');
    note.innerHTML = '<b></b><p></p><div></div>';
    note.children[0].textContent = title;
    note.children[1].textContent = text;
    const go = document.createElement(onWix && !before ? 'a' : 'button'), again = document.createElement('a');
    if (onWix && !before) go.href = 'https://wai-fitness.com/'; else go.type = 'button';
    go.textContent = onWix ? 'Back to website' : 'Carry on';
    go.addEventListener('click', close);
    again.className = 'again';
    again.href = href;
    again.textContent = MAP.test(href) ? 'Open the map again' : 'Open WhatsApp again';
    if (before) { // the way out comes first, and nobody has left yet
      again.dataset.go = '';
      again.textContent = 'Open WhatsApp';
      again.className = '';
      go.className = 'again';
      go.textContent = 'Not now';
    }
    note.children[2].append(...before ? [again, go] : [go, again]);
    // an open window (booking, class details) covers the page and blocks taps outside it, so the note goes inside it
    ([...document.querySelectorAll('dialog[open]')].pop() || document.body).append(note);
  };
  const welcome = () => {
    const was = stored();
    if (!was || document.hidden) return;
    left = false;
    clearTimeout(timer);
    show('Welcome back to WAI', onWix ? 'Go back to the website, or stay here to finish your booking.' : 'Your page is just as you left it.', was.href);
    off = setTimeout(close, 20000);
  };

  document.addEventListener('click', e => {
    const a = e.target.closest?.('a');
    if (!ours(a) || e.button || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const url = new URL(a.href), map = MAP.test(a.href), app = map ? 'Google Maps' : 'WhatsApp', toWai = url.pathname === '/23059347110';
    const text = url.searchParams.get('text') || '';
    if (toWai && !text.startsWith(SITE) && !text.startsWith(say(SITE))) a.href = `https://wa.me/23059347110?text=${encodeURIComponent(say(SITE + '\n\n' + (text || 'Hello WAI, ')))}`;
    const href = a.href;
    url.search = new URL(href).search;
    if (toWai && (android || apple || inside) && !('go' in a.dataset) && !told()) {
      e.preventDefault();
      return show('Your way back to WAI', 'After you send your message, tap \u201CBack to website\u201D at the top of it.', href, true);
    }
    if ('go' in a.dataset) try { localStorage.setItem(KEY, '1'); } catch {}
    left = false;
    store({ at: Date.now(), href });
    if (android && !inside) {
      e.preventDefault();
      const ask = [['phone', url.pathname.slice(1)], ['text', url.searchParams.get('text')]].filter(x => x[1]).map(x => x[0] + '=' + encodeURIComponent(x[1])).join('&');
      location.href = `intent://${map ? url.host + url.pathname + '#Intent;scheme=https;package=com.google.android.apps.maps' : `send?${ask}#Intent;scheme=whatsapp`};S.browser_fallback_url=${encodeURIComponent(href)};end`; // the app is not on the phone: its web page
    } else if ((apple || inside) && !map) a.removeAttribute('target');
    else { a.target = '_blank'; a.rel = 'noopener'; }
    a.closest('dialog[data-leave]')?.close(); // our map: people come back to the page itself
    const link = toWai ? 'To come back, tap \u201CBack to website\u201D in your sent message' : '';
    setTimeout(() => show('Opening ' + app, android || inside ? `${link || 'To come back'}${link ? ', or' : ','} open your recent apps and choose this page.` : apple ? `${link || 'To come back'}${link ? ', or' : ','} tap the small arrow at the top left${map ? ' or close the map tab' : ''}.` : 'WAI stays open in this tab.', href)); // after the tap is done: it may have been on the note itself
    // never left the page (the app was refused): don't welcome anyone back later
    clearTimeout(timer);
    timer = setTimeout(() => { if (!left) close(); }, 15000);
  }, true);

  document.addEventListener('visibilitychange', () => { if (document.hidden) left = !!stored(); else if (left) welcome(); });
  addEventListener('pageshow', welcome); // came back with the Back button, or the page was loaded again meanwhile
})();
