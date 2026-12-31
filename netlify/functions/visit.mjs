// Counts visits to wai-fitness.com. No cookies, and nothing about the person is kept:
// only the day, from which website, from which country, and which Book button was tapped.
import { addVisit } from '../lib/visits.mjs';
const CLASSES = ['x-wai-z', 'wai-cyclone', 'wained-down', 'wai-weekend-bootcamp', 'coach-s-choice', 'pilates'];
const SOURCES = [[/(^|\.)google\./, 'Google'], [/(^|\.)(facebook\.com|fb\.me)$/, 'Facebook'], [/(^|\.)instagram\.com$/, 'Instagram'], [/(^|\.)(whatsapp\.com|wa\.me)$/, 'WhatsApp'], [/(^|\.)(bing\.com|duckduckgo\.com|yahoo\.com|ecosia\.org)$/, 'Other search'], [/(^|\.)wixsite\.com$/, 'Booking page']];
const done = new Response(null, { status: 204 });

export default async (req, context) => {
  if (context.deploy?.context !== 'production' || req.method !== 'POST') return done.clone();
  if (req.headers.get('origin') !== 'https://wai-fitness.com' || /bot|crawl|spider|headless|preview|lighthouse/i.test(req.headers.get('user-agent') || '')) return done.clone();
  let b; try { b = JSON.parse((await req.text()).slice(0, 500)); } catch { return done.clone(); }
  if (!b || b.book && !CLASSES.includes(b.book)) return done.clone();
  const host = String(b.from || ''), source = host === 'app' ? 'WAI app' : !host ? 'Direct' : SOURCES.find(([r]) => r.test(host))?.[1] || 'Other websites';
  const country = /^[A-Z]{2}$/.test(context.geo?.country?.code || '') ? context.geo.country.code : '??';
  const day = new Date(Date.now() + 4 * 3600e3).toISOString().slice(0, 10);
  await (b.book ? addVisit(day, 'book', b.book) : addVisit(day, 'visit', source, country));
  return done.clone();
};
export const config = { path: '/api/visit' };
