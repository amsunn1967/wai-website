// GET /api/timetable: the classes of the next six weeks as they are in Wix, for the timetable on the home page. Days, times and names only.
// It starts at midnight, so a class that began earlier today is still shown (unlike /api/slots, which lists what can be booked).
import { json } from '../lib/wix.mjs';
import { classes, keyCall, plusDays, today } from '../lib/timetable.mjs';

export default async () => {
  if (!process.env.WIX_API_KEY) return json({ error: 'not_configured' }, 503);
  try {
    const from = today(), list = await classes(keyCall, from, plusDays(from, 42));
    // shared for a minute, so a busy page doesn't call Wix for every visitor
    return json({ classes: list.map(({ start, end, name, slug, space }) => ({ start, end, name, slug, space })) }, 200, { 'Netlify-CDN-Cache-Control': 'public, s-maxage=60' });
  } catch (err) {
    console.error('timetable:', err.message);
    return json({ error: 'unavailable' }, 502);
  }
};

export const config = { path: '/api/timetable', method: 'GET' };
