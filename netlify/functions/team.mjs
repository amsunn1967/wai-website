// Figures for wai-fitness.com/team. Sent only to people who are signed in, and only what their role may see (see ../lib/report.mjs).
// Settings kept in Netlify, never in this public repository. Without WIX_API_KEY, the page shows made-up figures.
//   WIX_API_KEY                to read bookings and payments from Wix
//   TEAM_PEOPLE                Anamore, see ../lib/person.mjs. Everyone else in the team is approved on /team/#access (access.mjs)
//   TEAM_RULES                 coaches' share, see ../lib/report.mjs
import { access, countBooked, report } from '../lib/report.mjs';
import { person, waiting } from '../lib/person.mjs';
import { sampleAccess, sampleMonth, sampleMonths } from '../lib/sample.mjs';
import { ledger, rules as teamRules } from '../lib/coachpay.mjs';
import { monthVisits } from '../lib/visits.mjs';
import { monthFromWix, countsFromWix } from '../lib/wixmonth.mjs';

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

  const span = m => [m + '-01', new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 1)).toISOString().slice(0, 10)], [from, to] = span(month);
  const wix = async (method, path, body) => {
    const r = await fetch('https://www.wixapis.com' + path, { method, headers: { authorization: key, 'wix-site-id': process.env.WIX_SITE_ID || '7a80d406-da5f-4533-9239-e8d708a1b1f8', 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
    if (!r.ok) throw new Error(`Wix ${r.status} on ${path.split('?')[0]}`);
    return r.json();
  };
  // classes booked from January up to the month before this one, for the running total. The page asks for it after the month itself, so that the month never waits for it
  if (q.get('only') === 'before') {
    const months = Array.from({ length: +month.slice(5) - 1 }, (_, i) => span(`${month.slice(0, 5)}${String(i + 1).padStart(2, '0')}`));
    try { return say(200, { before: !months.length ? 0 : countBooked(demo || !key ? sampleMonths(months) : await countsFromWix(wix, months), who) }); }
    catch (e) { console.error(e); return say(502, { error: 'wix' }); }
  }
  let rules = teamRules(), raw;
  if (demo || !key) rules = { share: rules.share ?? .5, staff: ['Head coach'] };
  try {
    if (demo || !key) raw = sampleMonth(from, to);
    else {
      const [m, l] = await Promise.all([monthFromWix(wix, from, to), ledger(month).catch(e => { console.error('coach-pay:', e.message); return null; })]);
      raw = { ...m, ledger: l };
      raw.now = new Date(Date.now() + 4 * 3600e3).toISOString().slice(0, 16);
    }
    if (key && !demo && who.all) raw.visits = await monthVisits(month);
  } catch (e) { console.error(e); return say(502, { error: 'wix' }); }
  return say(200, { month, name, sample: !!demo || !key, ...own, ...report(raw, who, rules) });
};
export const config = { path: '/api/team' };
