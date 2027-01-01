// Who is in the team, for wai-fitness.com/team/#access. Clients need no approval. Anyone may ask for a team role, and asking gives nothing: only the Executive Team and the head coach can give, change or take away a role, never their own, and never the one of the people in TEAM_PEOPLE (Anamore).
//   GET                                      approvers: the requests, the team, the other accounts, and the coaches in Wix
//   POST {action: 'ask', role}               anyone signed in, for their own account
//   POST {action: 'approve', id, role, email, spoke}   approvers. Also changes a role, or gives one to an account that did not ask. "email" is the address on their screen, "spoke" is true when they say that they spoke to a person whose address is not confirmed
//   POST {action: 'decline' or 'remove', id}    approvers
// Roles: manager, head-coach, or coach-<name in Wix>, which decides whose classes and clients that coach sees.
import { clientsFromWix } from '../lib/clients.mjs';
import { fixed, person, records, store } from '../lib/person.mjs';
import { access, slug } from '../lib/report.mjs';
import { sampleAccess } from '../lib/sample.mjs';
import { keyCall } from '../lib/timetable.mjs';

const say = (status, body) => Response.json(body, { status, headers: { 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' } });
// Two coaches with the same name in Wix: neither can be chosen, so that nobody sees the wrong clients
const coachesFromWix = async () => { const l = ((await keyCall('POST', '/bookings/v1/staff-members/query', { query: {} })).staffMembers || []).filter(s => !s.default && slug(s.name || '')).map(s => ({ name: s.name, role: 'coach-' + slug(s.name) }));
  return l.filter(c => l.filter(x => x.role === c.role).length === 1); };

export default async (req, context) => {
  // test copies of the website show made-up people and save nothing
  const live = context.deploy?.context === 'production', sample = live ? null : sampleAccess();
  let me;
  if (live) { me = await person(req); if (!me.id) return say(me.status, { error: 'login' }); } else { const who = access(new URL(req.url).searchParams.get('as') || ''); me = { id: who?.role === 'head-coach' ? 'team-3' : 'demo', name: 'Example', who }; }

  if (req.method === 'GET') {
    if (!me.who?.all) return say(403, { error: 'role' });
    if (!live) return say(200, { sample: true, me: me.id, ...sample });
    try {
      const own = fixed(), [recs, all, coaches] = await Promise.all([records(), clientsFromWix(keyCall), coachesFromWix()]), by = new Map(all.map(c => [c.id, c])), had = new Map(recs.map(r => [r.id, r]));
      const now = c => c && { name: c.name, email: c.email, verified: c.verified, joined: c.joined };
      return say(200, { me: me.id, coaches, owners: Object.keys(own).map(id => ({ id, name: by.get(id)?.name || by.get(id)?.email || '', role: own[id] })),
        list: recs.filter(r => !Object.hasOwn(own, r.id)).map(r => ({ ...r, ...(now(by.get(r.id)) || { gone: true }) })).sort((a, b) => a.at < b.at ? 1 : -1),
        others: all.filter(c => !Object.hasOwn(own, c.id) && !had.has(c.id)).map(c => ({ id: c.id, ...now(c) })) });
    } catch (e) { console.error('access:', e.message); return say(502, { error: 'wix' }); }
  }
  if (req.method !== 'POST') return say(405, { error: 'method' });
  let b; try { b = JSON.parse((await req.text()).slice(0, 2000)); } catch { b = null; }
  if (!b || typeof b !== 'object') return say(400, { error: 'form' });
  const at = new Date().toISOString(), db = live && store();
  // writes only if nobody else changed it in the meantime
  const save = async (r, etag) => !live || (await db.setJSON(r.id, r, etag ? { onlyIfMatch: etag } : { onlyIfNew: true })).modified;

  if (b.action === 'ask') {
    if (!['manager', 'head-coach', 'coach'].includes(b.role)) return say(400, { error: 'form' });
    if (me.who) return say(409, { error: 'has' });
    const had = live && await db.getWithMetadata(me.id, { type: 'json' }), was = had?.data;
    if (was && was.status !== 'waiting') return say(409, { error: 'closed', asked: { role: was.asked, status: was.status, at: was.at } }); // after a no, only an approver can open it again
    const r = { id: me.id, name: me.name, email: me.email, status: 'waiting', asked: b.role, at, log: [...(was?.log || []), { at, what: 'asked', role: b.role }].slice(-30) };
    if (was?.asked !== b.role && !await save(r, had?.etag)) return say(409, { error: 'answered' });
    return say(200, { asked: { role: b.role, status: 'waiting', at: was?.asked === b.role ? was.at : at } });
  }

  if (!me.who?.all) return say(403, { error: 'role' });
  if (typeof b.id !== 'string' || !/^[\w-]{1,40}$/.test(b.id) || !['approve', 'decline', 'remove'].includes(b.action)) return say(400, { error: 'form' });
  if (Object.hasOwn(fixed(), b.id)) return say(409, { error: 'fixed' });
  if (b.id === me.id) return say(409, { error: 'self' });
  const had = live ? await db.getWithMetadata(b.id, { type: 'json' }) : (x => x && { data: x })([...sample.list, ...sample.others].find(x => x.id === b.id)), was = had?.data;
  const log = (what, role) => [...(was?.log || []), { at, what, role, by: me.name }].slice(-30);

  if (b.action !== 'approve') {
    const need = b.action === 'decline' ? 'waiting' : 'approved';
    if (!was) return say(404, { error: 'gone' });
    if (was.status !== need) return say(409, { error: 'answered' });
    const next = { ...was, status: b.action === 'decline' ? 'declined' : 'removed', role: undefined, answeredAt: at, answeredBy: me.name, log: log(b.action === 'decline' ? 'declined' : 'removed', was.role || was.asked) };
    return await save(next, had.etag) ? say(200, { item: next }) : say(409, { error: 'answered' });
  }
  let who = was;
  try {
    const coach = typeof b.role === 'string' && b.role.startsWith('coach-');
    if (!coach && !['manager', 'head-coach'].includes(b.role)) return say(400, { error: 'form' });
    if (coach && !(live ? await coachesFromWix() : sample.coaches).some(c => c.role === b.role)) return say(400, { error: 'coach' });
    if (live) { // the account as it is now, not as it was when the person asked
      const { member: m } = await keyCall('GET', `/members/v1/members/${b.id}?fieldsets=FULL`);
      who = { name: [m.contact?.firstName, m.contact?.lastName].filter(Boolean).join(' ') || m.profile?.nickname || '', email: m.loginEmail || '', verified: m.loginEmailVerified === true };
      if (who.email !== b.email) return say(409, { error: 'changed' });
    } else if (!was) return say(404, { error: 'gone' });
  } catch (e) { console.error('access:', e.message); return e.status === 404 ? say(404, { error: 'gone' }) : say(502, { error: 'wix' }); }
  // anyone can sign up with somebody else's name and address, so an unconfirmed one needs a second, deliberate yes
  if (!who.verified && was?.status !== 'approved' && b.spoke !== true) return say(409, { error: 'unconfirmed' });
  const next = { id: b.id, asked: was?.asked, at: was?.at || at, name: who.name, email: who.email, status: 'approved', role: b.role, answeredAt: at, answeredBy: me.name, log: log(was?.status === 'approved' ? 'changed' : 'approved', b.role) };
  return await save(next, had?.etag) ? say(200, { item: { ...next, verified: who.verified } }) : say(409, { error: 'answered' });
};
export const config = { path: '/api/access', rateLimit: { windowLimit: 30, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
