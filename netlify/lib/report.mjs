// Who may see what. This is the only place that decides it, and it runs on the server:
// a coach's phone is never sent another coach's classes, clients or income.
//   role "manager" (Executive Team) or "head-coach": everything
//   role "coach-<full name in Wix>", e.g. coach-first-last: that coach's own classes, clients and income, and their own share
//   anything else: nothing
import { shareOf, statements } from './coachpay.mjs';
export const slug = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function access(role) {
  if (role === 'manager' || role === 'head-coach') return { all: true, role };
  const own = typeof role === 'string' && /^coach-([a-z0-9-]+)$/.exec(role);
  return own ? { all: false, role: 'coach', coach: own[1] } : null;
}

// the classes this person may see, and a coach's own name as it is in Wix
function seen(all, who) {
  if (who.all) return { classes: all, me: '' };
  // the whole name must match, so that two coaches with the same first name never see each other's figures
  const names = [...new Set(all.map(c => c.coach).filter(Boolean))].filter(n => slug(n) === who.coach), me = names.length === 1 ? names[0] : '';
  return { me, classes: me ? all.filter(c => c.coach === me) : [] };
}

// Places booked in the classes this person may see. Cancelled bookings and cancelled classes do not count.
export function countBooked(raw, who) {
  const mine = new Set(seen(raw.classes, who).classes.filter(c => !c.cancelled).map(c => c.id));
  return raw.bookings.reduce((n, b) => n + (b.state === 'booked' && mine.has(b.classId) ? b.people : 0), 0);
}

// rules: {share: 0.7, staff: ["Full Name"]}, kept in the Netlify setting TEAM_RULES. "staff" are coaches with no share per class.
export function report(raw, who, rules = {}) {
  const { classes, me } = seen(raw.classes, who);
  const share = c => shareOf(rules, c.coach), by = {};
  for (const b of raw.bookings) (by[b.classId] ||= []).push(b);
  const rows = classes.map(({ id, ...c }) => {
    const people = c.cancelled ? [] : (by[id] || []).filter(b => b.state === 'booked'), sum = f => people.reduce((a, b) => a + f(b), 0), income = Math.round(sum(b => b.value)), s = share(c);
    return { ...c, booked: sum(b => b.people), came: sum(b => b.came === true ? b.people : 0), absent: sum(b => b.came === false ? b.people : 0), left: (by[id] || []).filter(b => b.state === 'cancelled').length,
      income, share: s === null ? null : Math.round(income * s), people: people.map(b => ({ id: b.id, name: b.name, came: b.came, pay: b.pay, byCoach: b.byCoach })) };
  }).sort((a, b) => a.start < b.start ? -1 : 1);
  // a coach's own entries are found by the coach's name in Wix, as in the role
  const entries = raw.ledger && raw.ledger.filter(e => who.all || e.coach === who.coach);
  const out = { all: who.all, now: raw.now, classes: rows, pay: statements(classes, by, entries, raw.now, rules, slug) };
  if (!who.all) return { ...out, coach: me };
  return { ...out, money: [...raw.money].sort((a, b) => a.date < b.date ? 1 : -1), visits: raw.visits };
}
