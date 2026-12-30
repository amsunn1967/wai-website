// The installed WAI app always loads the page from the internet, so nobody sees an old timetable or old prices.
// Only offline.html is saved on the phone. Never save index.html here.
const SAVED = 'wai-offline-1'; // change the number after editing offline.html
self.addEventListener('install', e => e.waitUntil(caches.open(SAVED).then(c => c.add(new Request('/offline.html', { cache: 'reload' }))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== SAVED).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.mode !== 'navigate' || new URL(e.request.url).pathname !== '/') return;
  e.respondWith(fetch(e.request).catch(async () => (await caches.match('/offline.html')) || Response.error()));
});
