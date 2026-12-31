// Who may see what. This is the only place that decides it, and it runs on the server:
// a coach's phone is never sent another coach's classes, clients or income.
//   role "manager" (Executive Team) or "head-coach": everything
//   role "coach-<full name in Wix>", e.g. coach-first-last: that coach's own classes, clients and income, and their own share
//   anything else: nothing
export const slug = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function access(role) {
  if (role === 'manager' || role === 'head-coach') return { all: true, role };
  const own = typeof role === 'string' && /^coach-([a-z0-9-]+)$/.exec(role);
  return own ? { all: false, role: 'coach', coach: own[1] } : null;
}

// rules: {share: 0.7, staff: ["Full Name"]}, kept in the Netlify setting TEAM_RULES. "staff" are coaches with no share per class.
export function report(raw, who, rules = {}) {
  let classes = raw.classes, me = '';
  if (!who.all) {
    // the whole name must match, so that two coaches with the same first name never see each other's figures
    const names = [...new Set(raw.classes.map(c => c.coach).filter(Boolean))].filter(n => slug(n) === who.coach);
    me = names.length === 1 ? names[0] : '';
    classes = me ? classes.filter(c => c.coach === me) : [];
  }
  const share = c => c.coach && typeof rules.share === 'number' && !(rules.staff || []).includes(c.coach) ? rules.share : null, by = {};
  for (const b of raw.bookings) (by[b.classId] ||= []).push(b);
  const rows = classes.map(({ id, ...c }) => {
    const people = c.cancelled ? [] : (by[id] || []).filter(b => b.state === 'booked'), sum = f => people.reduce((a, b) => a + f(b), 0), income = Math.round(sum(b => b.value)), s = share(c);
    return { ...c, booked: sum(b => b.people), came: sum(b => b.came === true ? b.people : 0), absent: sum(b => b.came === false ? b.people : 0), left: (by[id] || []).filter(b => b.state === 'cancelled').length,
      income, share: s === null ? null : Math.round(income * s), people: people.map(b => ({ name: b.name, came: b.came, pay: b.pay })) };
  }).sort((a, b) => a.start < b.start ? -1 : 1);
  const out = { all: who.all, now: raw.now, classes: rows };
  if (!who.all) return { ...out, coach: me };
  return { ...out, money: [...raw.money].sort((a, b) => a.date < b.date ? 1 : -1), visits: raw.visits };
}
