// The list of registered clients for wai-fitness.com/team. Personal details: only for people whose role sees everything (../lib/report.mjs),
// which is the Executive Team and the head coach. Never for outside coaches. Test copies of the website show made-up people only.
import { person, team } from '../lib/person.mjs';
import { access } from '../lib/report.mjs';
import { clientsFromWix } from '../lib/clients.mjs';
import { keyCall } from '../lib/timetable.mjs';
import { sampleClients } from '../lib/sample.mjs';

const say = (status, body) => Response.json(body, { status, headers: { 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' } });

export default async (req, context) => {
  if (req.method !== 'GET') return say(405, { error: 'method' });
  const live = context.deploy?.context === 'production';
  let who;
  if (live) { const p = await person(req); if (!p.id) return say(p.status, { error: 'login' }); who = p.who; } else who = access(new URL(req.url).searchParams.get('as') || '');
  if (!who?.all) return say(403, { error: 'role' });
  if (!live) return say(200, { sample: true, clients: sampleClients() });
  try { return say(200, { sample: false, clients: await clientsFromWix(keyCall, team()) }); }
  catch (e) { console.error('clients:', e.message); return say(502, { error: 'wix' }); }
};
export const config = { path: '/api/clients' };
