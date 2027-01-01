// Registered clients for wai-fitness.com/team. Personal details, so the server decides who gets what:
//   Executive Team and head coach   every client
//   an outside coach                only clients booked in that coach's own classes, and only those classes. Everyone else: nothing
//   GET /api/clients                the list, with packs, next and last class
//   GET /api/clients?id=<id>        one client's classes: paid, from a pack or not paid
// Test copies of the website show made-up people only.
import { person, team } from '../lib/person.mjs';
import { access } from '../lib/report.mjs';
import { classesFromWix, clientsFromWix, coachFromWix, packsFromWix, recentFromWix } from '../lib/clients.mjs';
import { keyCall } from '../lib/timetable.mjs';
import { sampleClasses, sampleClients } from '../lib/sample.mjs';

const say = (status, body) => Response.json(body, { status, headers: { 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' } });
const orNull = (p, what) => p.catch(e => { console.error(what + ':', e.message); return null; });

export default async (req, context) => {
  if (req.method !== 'GET') return say(405, { error: 'method' });
  const live = context.deploy?.context === 'production', q = new URL(req.url).searchParams, id = q.get('id');
  let who;
  if (live) { const p = await person(req); if (!p.id) return say(p.status, { error: 'login' }); who = p.who; } else who = access(q.get('as') || '');
  if (!who) return say(403, { error: 'role' });
  if (id !== null && !/^[\w-]{1,40}$/.test(id)) return say(400, { error: 'id' });
  if (!live) return say(200, id ? { classes: sampleClasses(id, who) } : { sample: true, clients: sampleClients(who) });
  try {
    let coach;
    if (!who.all) { coach = await coachFromWix(keyCall, who.coach); if (!coach) return id ? say(404, { error: 'client' }) : say(200, { clients: [] }); }
    if (id) {
      if (Object.hasOwn(await team(), id)) return say(404, { error: 'client' }); // the list has clients only, and so has this
      const { member } = await keyCall('GET', `/members/v1/members/${id}?fieldsets=FULL`), classes = await classesFromWix(keyCall, member.contactId, coach);
      return !classes.length && coach ? say(404, { error: 'client' }) : say(200, { classes });
    }
    // the list still works for the managers if packs or bookings can't be read: they are then null, never "none". A coach's list depends on the bookings
    const recent = recentFromWix(keyCall, coach);
    const [clients, packs, seen] = await Promise.all([team().then(t => clientsFromWix(keyCall, t)), orNull(packsFromWix(keyCall), 'packs'), coach ? recent : orNull(recent, 'recent')]);
    return say(200, { clients: clients.filter(c => !coach || seen[c.contact]).map(({ contact, verified, ...c }) => ({ ...c, packs: packs && (packs[c.id] || []), recent: seen && (seen[contact] || { next: '', last: '', owed: 0 }) })) });
  } catch (e) { console.error('clients:', e.message); return say(e.status === 404 ? 404 : 502, { error: 'wix' }); }
};
export const config = { path: '/api/clients', rateLimit: { windowLimit: 60, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
