// Who is asking: checks the website sign-in with Wix, and looks up the person's role in TEAM_PEOPLE (kept in Netlify, never in this public repository).
import { access } from './report.mjs';

// {"account number": "role"}
export const team = () => { try { return JSON.parse(process.env.TEAM_PEOPLE || '{}'); } catch { console.error('TEAM_PEOPLE is not valid JSON'); return {}; } };

export async function person(req) {
  const token = req.headers.get('authorization');
  if (!token) return { status: 401 };
  // Wix checks the login itself, every time. The answer is the person's own account, so nobody can pretend to be someone else
  const r = await fetch('https://www.wixapis.com/members/v1/members/my?fieldsets=FULL', { headers: { authorization: token } }), m = r.ok ? (await r.json()).member : null;
  if (!m?.id) return { status: r.status < 500 ? 401 : 503 };
  const people = team();
  // by account number, never by email: anyone can type an email when they sign up
  return { id: m.id, name: [m.contact?.firstName, m.contact?.lastName].filter(Boolean).join(' '), who: Object.hasOwn(people, m.id) ? access(people[m.id]) : null };
}
