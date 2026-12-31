// GET /api/slots: upcoming classes and how many places each one has left.
import { configured, json, listSlots } from '../lib/wix.mjs';

export default async () => {
  if (!configured()) return json({ error: 'not_configured' }, 503);
  try {
    // Shared for 15 seconds, so a busy page doesn't call Wix for every visitor.
    // /api/book always checks the places again before it books.
    return json({ slots: await listSlots() }, 200, { 'Netlify-CDN-Cache-Control': 'public, s-maxage=15' });
  } catch (err) {
    console.error('slots:', err.message);
    return json({ error: 'unavailable' }, 502);
  }
};

export const config = { path: '/api/slots', method: 'GET' };
