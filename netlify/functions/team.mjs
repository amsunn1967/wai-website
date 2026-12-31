// Figures for wai-fitness.com/team. Sent only to people who are signed in, and only what their role may see (see ../lib/report.mjs).
// Settings kept in Netlify, never in this public repository. Without WIX_API_KEY, the page shows made-up figures.
//   WIX_API_KEY                to read bookings and payments from Wix
//   TEAM_PEOPLE                Anamore, see ../lib/person.mjs. Everyone else in the team is approved on /team/#access (access.mjs)
//   TEAM_RULES                 coaches' share, see ../lib/report.mjs
import { access, report } from '../lib/report.mjs';
import { person, waiting } from '../lib/person.mjs';
import { sampleAccess, sampleMonth } from '../lib/sample.mjs';
import { monthVisits } from '../lib/visits.mjs';
import { monthFromWix } from '../lib/wixmonth.mjs';

const say = (status, body) => Response.json(body, { status, headers: { 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' } });

export default async (req, context) => {
  const q = new URL(req.url).searchParams, month = q.get('month') || '', key = process.env.WIX_API_KEY, demo = context.deploy?.context !== 'production' && q.get('as');
  if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(month)) return say(400, { error: 'month' });

  let who, asked, name = '';
  if (demo) who = access(demo); // test copies of the site: made-up figures only, so no login needed
  else {
    const p = await person(req);
    if (!p.id) return say(p.status, { error: 'login' });
    ({ who, name, asked } = p);
  }
  if (!who) return say(403, { error: 'role', asked });
  // those who can approve also hear how many people are waiting for an answer
  const own = who.all ? { waiting: demo ? sampleAccess().list.filter(r => r.status === 'waiting').length : await waiting().catch(e => { console.error('team-access:', e.message); return 0; }) } : {};
  if (q.get('only') === 'role') return say(200, { role: who.role, ...own });

  const from = month + '-01', to = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5), 1)).toISOString().slice(0, 10);
  let rules = {}, raw;
  try { rules = JSON.parse(process.env.TEAM_RULES || '{}'); } catch { console.error('TEAM_RULES is not valid JSON'); }
  try {
    if (demo || !key) raw = sampleMonth(from, to);
    else {
      raw = await monthFromWix(async (method, path, body) => {
        const r = await fetch('https://www.wixapis.com' + path, { method, headers: { authorization: key, 'wix-site-id': process.env.WIX_SITE_ID || '7a80d406-da5f-4533-9239-e8d708a1b1f8', 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
        if (!r.ok) throw new Error(`Wix ${r.status} on ${path.split('?')[0]}`);
        return r.json();
      }, from, to);
      raw.now = new Date(Date.now() + 4 * 3600e3).toISOString().slice(0, 16);
    }
    if (key && !demo && who.all) raw.visits = await monthVisits(month);
  } catch (e) { console.error(e); return say(502, { error: 'wix' }); }
  return say(200, { month, name, sample: !!demo || !key, ...own, ...report(raw, who, rules) });
};
export const config = { path: '/api/team' };
