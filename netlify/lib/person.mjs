// Who is asking: checks the website sign-in with Wix, and looks up the person's role. Two places hold roles, neither is in this public repository:
//   TEAM_PEOPLE in Netlify, {"account number": "role"}. Nobody can change these on the website, so that WAI can never lock itself out. Anamore only: everyone else is approved on /team/#access
//   the store "team-access": people who asked for a role, and the answer (../functions/access.mjs)
import { getStore } from '@netlify/blobs';
import { access } from './report.mjs';

export const fixed = () => { try { return JSON.parse(process.env.TEAM_PEOPLE || '{}'); } catch { console.error('TEAM_PEOPLE is not valid JSON'); return {}; } };
export const store = () => getStore({ name: 'team-access', consistency: 'strong' });
// If the store is down it tries again for a long time. Nobody should wait for that, and Anamore's own access does not need it
const soon = p => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error('slow')), 4000); })]).finally(() => clearTimeout(t)); };
// Everyone who asked for a role or was given one
export const records = () => soon((async () => { const s = store(); return (await Promise.all((await s.list()).blobs.map(b => s.get(b.key, { type: 'json' })))).filter(Boolean); })());
export const waiting = async () => (await records()).filter(r => r.status === 'waiting').length;
// {"account number": "role"} for the whole team
export const team = async () => ({ ...Object.fromEntries((await records()).filter(r => r.status === 'approved').map(r => [r.id, r.role])), ...fixed() });

export async function person(req) {
  const token = req.headers.get('authorization');
  if (!token) return { status: 401 };
  // Wix checks the login itself, every time. The answer is the person's own account, so nobody can pretend to be someone else
  const r = await fetch('https://www.wixapis.com/members/v1/members/my?fieldsets=FULL', { headers: { authorization: token } }), m = r.ok ? (await r.json()).member : null;
  if (!m?.id) return { status: r.status < 500 ? 401 : 503 };
  // by account number, never by email or name: anyone can type those when they sign up
  const own = fixed(), me = { id: m.id, name: [m.contact?.firstName, m.contact?.lastName].filter(Boolean).join(' '), email: m.loginEmail || '' };
  if (Object.hasOwn(own, m.id)) return { ...me, who: access(own[m.id]) };
  let rec; try { rec = await soon(store().get(m.id, { type: 'json' })); } catch (e) { console.error('team-access:', e.message); return { status: 503 }; }
  return { ...me, who: rec?.status === 'approved' ? access(rec.role) : null, asked: rec ? { role: rec.asked, status: rec.status, at: rec.at } : null };
}
