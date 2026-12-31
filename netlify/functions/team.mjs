// Figures for wai-fitness.com/team. Sent only to people who are signed in, and only what their role may see (see ../lib/report.mjs).
// Settings kept in Netlify, never in this public repository. Without WIX_API_KEY, the page shows made-up figures.
//   WIX_API_KEY                to read bookings and payments from Wix
//   TEAM_PEOPLE                who is in the team: {"account number": "manager"}, see ../lib/report.mjs for the roles
//   TEAM_RULES                 coaches' share, see ../lib/report.mjs
import { access, report } from '../lib/report.mjs';
import { sampleMonth } from '../lib/sample.mjs';
import { monthVisits } from '../lib/visits.mjs';
import { monthFromWix } from '../lib/wixmonth.mjs';

const say = (status, body) => Response.json(body, { status, headers: { 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' } });

export default async (req, context) => {
  const q = new URL(req.url).searchParams, month = q.get('month') || '', key = process.env.WIX_API_KEY, demo = context.deploy?.context !== 'production' && q.get('as');
  if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(month)) return say(400, { error: 'month' });

  let who, name = '';
  if (demo) who = access(demo); // test copies of the site: made-up figures only, so no login needed
  else {
    const token = req.headers.get('authorization');
    if (!token) return say(401, { error: 'login' });
    // Wix checks the login itself, every time. The answer is the person's own account, so nobody can pretend to be someone else
    const r = await fetch('https://www.wixapis.com/members/v1/members/my?fieldsets=FULL', { headers: { authorization: token } }), m = r.ok ? (await r.json()).member : null;
    if (!m?.id) return say(r.status < 500 ? 401 : 503, { error: 'login' });
    let people = {}; try { people = JSON.parse(process.env.TEAM_PEOPLE || '{}'); } catch { console.error('TEAM_PEOPLE is not valid JSON'); }
    who = Object.hasOwn(people, m.id) ? access(people[m.id]) : null; // by account number, never by email: anyone can type an email when they sign up
    name = [m.contact?.firstName, m.contact?.lastName].filter(Boolean).join(' ');
  }
  if (!who) return say(403, { error: 'role' });
  if (q.get('only') === 'role') return say(200, { role: who.role });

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
  return say(200, { month, name, sample: !!demo || !key, ...report(raw, who, rules) });
};
export const config = { path: '/api/team' };
