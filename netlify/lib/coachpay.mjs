// What WAI and an outside coach owe each other, month by month. Only coaches with a share per class (TEAM_RULES in Netlify, never in this public repository).
// A client can pay in three ways, and who holds the money decides who has to pay whom:
//   from a pack, or a single class paid to WAI   WAI has the money and owes the coach their share
//   collected by the coach                       the coach has the money and owes WAI the rest
// The bookings and payments are in Wix. The store "coach-pay" holds only what Wix can't know: money a coach collected from someone without a booking, and what was settled.
import { getStore } from '@netlify/blobs';

export const BY_COACH = 'Collected by coach'; // start of the payment method's name in Wix, see payClass in pay.mjs
export const rules = () => { try { return JSON.parse(process.env.TEAM_RULES || '{}'); } catch { console.error('TEAM_RULES is not valid JSON'); return {}; } };
// the coach's part of what a client paid, or null for a coach without a share per class
export const shareOf = (r, coach) => coach && typeof r.share === 'number' && !(r.staff || []).includes(coach) ? r.share : null;

export const book = () => getStore({ name: 'coach-pay', consistency: 'strong' });
export const ledger = async month => { const db = book(); return (await Promise.all((await db.list({ prefix: `${month}/` })).blobs.map(async b => ({ ...await db.get(b.key, { type: 'json' }), key: b.key })))).filter(x => x.kind); };

// The coach on the class of one booking: a substitute counts, not the usual coach
export async function classCoach(call, event) {
  const e = event && ((await call('GET', '/calendar/v3/events?eventIds=' + encodeURIComponent(event))).events || []).find(e => e.id === event), s = e?.resources?.[0];
  return s && e.status !== 'CANCELLED' ? { id: s.id, name: s.name || '' } : null;
}

// classes: as the person may see them, with the bookings of each. entries: the store's list, or null when it could not be read: then no balance is shown, never a wrong one
export function statements(classes, bookings, entries, now, r, slug) {
  const by = new Map(), of = name => { const k = slug(name); if (!by.has(k)) by.set(k, { coach: k, name, rate: shareOf(r, name), classes: 0, lines: [], settled: [] }); return by.get(k); };
  const line = (rate, x) => ({ ...x, share: Math.round(x.amount * rate * 100) / 100 });
  for (const c of classes) {
    const rate = shareOf(r, c.coach);
    if (rate === null || c.cancelled || c.start >= now) continue; // counted once the class was held
    const s = of(c.coach); s.classes++;
    for (const b of bookings[c.id] || []) if (b.state === 'booked') s.lines.push(line(rate, { at: c.start, what: c.title, client: b.name, came: b.came, via: b.pay === 'paid' ? b.byCoach ? 'coach' : 'wai' : b.pay, amount: b.value }));
  }
  for (const e of entries || []) {
    const rate = shareOf(r, e.name); if (rate === null) continue;
    const s = of(e.name);
    if (e.kind === 'walkin' && !e.removed) s.lines.push(line(rate, { at: e.date, what: e.what, client: e.client, came: null, via: 'coach', amount: e.amount, key: e.key, how: e.how, by: e.by }));
    if (e.kind === 'settle' && !e.removed) s.settled.push({ key: e.key, amount: e.amount, how: e.how, at: e.at, by: e.by });
  }
  return [...by.values()].map(s => {
    const sum = (l, f) => l.reduce((a, x) => a + f(x), 0), coachHas = sum(s.lines.filter(x => x.via === 'coach'), x => x.amount);
    // more than zero: WAI pays the coach. Less than zero: the coach pays WAI
    const due = Math.round(sum(s.lines, x => x.share) - coachHas);
    return { ...s, lines: s.lines.sort((a, b) => a.at < b.at ? -1 : 1), due, left: entries ? due - sum(s.settled, x => x.amount) : null };
  }).sort((a, b) => a.name.localeCompare(b.name));
}
