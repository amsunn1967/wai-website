// Registered clients for wai-fitness.com/team. Personal details, so the server decides who gets what:
//   Executive Team and head coach   every client, and team members who booked a class or bought a pack themselves
//   an outside coach                only clients booked in that coach's own classes, and only those classes. Everyone else: nothing
//   GET /api/clients                the list, with packs, next and last class
//   GET /api/clients?id=<id>        one client's classes: paid, from a pack or not paid
// Test copies of the website show made-up people only.
import { person, team } from '../lib/person.mjs';
import { access } from '../lib/report.mjs';
import { GUEST, classesFromWix, clientsFromWix, coachFromWix, guests, packsFromWix, recentFromWix } from '../lib/clients.mjs';
import { keyCall } from '../lib/timetable.mjs';
import { sampleClasses, sampleClients } from '../lib/sample.mjs';

const say = (status, body) => Response.json(body, { status, headers: { 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' } });
// the numbers and prices that "Mark as paid" needs (pay.mjs) go only to those who may use it
const bare = (who, list) => who.all ? list : list.map(({ id, price, ...x }) => x);
const orNull = (p, what) => p.catch(e => { console.error(what + ':', e.message); return null; });

export default async (req, context) => {
  if (req.method !== 'GET') return say(405, { error: 'method' });
  const live = context.deploy?.context === 'production', q = new URL(req.url).searchParams, id = q.get('id');
  let who;
  if (live) { const p = await person(req); if (!p.id) return say(p.status, { error: 'login' }); who = p.who; } else who = access(q.get('as') || '');
  if (!who) return say(403, { error: 'role' });
  if (id !== null && !/^[\w-]{1,50}$/.test(id)) return say(400, { error: 'id' });
  if (!live) return say(200, id ? { classes: bare(who, sampleClasses(id, who)) } : { sample: true, clients: sampleClients(who).map(c => ({ ...c, packs: bare(who, c.packs) })) });
  try {
    let coach;
    if (!who.all) { coach = await coachFromWix(keyCall, who.coach); if (!coach) return id ? say(404, { error: 'client' }) : say(200, { clients: [] }); }
    if (id) {
      const contact = id.startsWith(GUEST) ? id.slice(GUEST.length) : (await keyCall('GET', `/members/v1/members/${id}?fieldsets=FULL`)).member.contactId;
      if (!contact) return say(404, { error: 'client' });
      const classes = await classesFromWix(keyCall, contact, coach);
      return !classes.length && coach ? say(404, { error: 'client' }) : say(200, { classes: bare(who, classes) });
    }
    // the list still works for the managers if packs or bookings can't be read: they are then null, never "none". A coach's list depends on the bookings
    const recent = recentFromWix(keyCall, coach);
    const [members, packs, seen] = await Promise.all([team().then(t => clientsFromWix(keyCall, t)), orNull(packsFromWix(keyCall), 'packs'), coach ? recent : orNull(recent, 'recent')]);
    // the team is listed only when they train here too. An outside coach sees only who booked with them, team or not
    const list = [...members, ...guests(seen, members)].filter(c => coach ? seen[c.contact] : !c.team || seen?.[c.contact] || packs?.[c.id]);
    const brief = ({ next, last, owed } = { next: '', last: '', owed: 0 }) => ({ next, last, owed });
    return say(200, { clients: list.map(({ contact, verified, ...c }) => ({ ...c, packs: packs && bare(who, packs[c.id] || []), recent: seen && brief(seen[contact]) })) });
  } catch (e) { console.error('clients:', e.message); return say(e.status === 404 ? 404 : 502, { error: 'wix' }); }
};
export const config = { path: '/api/clients', rateLimit: { windowLimit: 60, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
