// Calendar file for a booked class, opened by the iPhone "Add to my calendar" button on the Wix confirmation page.
// /calendar.ics?class=x-wai-z&start=20270104T074500 (Mauritius time). Only the classes below work, so nobody can make other events with our address.
const CLASSES = {
  'x-wai-z': ['X WAI Z', 60],
  'wai-cyclone': ['WAI Cyclone', 60],
  'wained-down': ['WAIned Down', 60],
  'wai-weekend-bootcamp': ['WAI Weekend Bootcamp', 90],
  'coach-s-choice': ["Coach's Choice (Functional Fitness and Calisthenics)", 45],
  'pilates': ['Pilates', 60],
};
const stamp = d => d.toISOString().replace(/[-:]|\.\d{3}/g, '');
const esc = s => s.replace(/[\\;,]/g, '\\$&');

export default req => {
  const q = new URL(req.url).searchParams, slug = q.get('class') || '', start = q.get('start') || '';
  const c = Object.hasOwn(CLASSES, slug) && CLASSES[slug];
  const m = /^(20\d\d)(\d\d)(\d\d)T(\d\d)(\d\d)00$/.exec(start);
  const from = m && new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:00+04:00`);
  if (!c || !from || isNaN(from)) return new Response('Class not found', { status: 404 });
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//WAI//Booking//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
    `UID:${slug}-${start}@wai-fitness.com`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(from)}`, `DTEND:${stamp(new Date(+from + c[1] * 6e4))}`,
    `SUMMARY:${esc(c[0])}`, `LOCATION:${esc('Route des Gorges, Petite Rivière Noire, Mauritius')}`,
    'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
  return new Response(ics, { headers: { 'content-type': 'text/calendar; charset=utf-8', 'content-disposition': `inline; filename="${slug}.ics"`, 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
};
export const config = { path: '/calendar.ics' };
