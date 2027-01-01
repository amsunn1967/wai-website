import { slug } from './report.mjs';
// Everyone with a WAI account, from Wix's member list, and everyone who booked without one. Read only. For the private Clients tab of /team/.
// Wix adds random letters to the end of the keys of its own fields (custom.age-group-abc...), so each one is found by how it starts.
const local = utc => utc ? new Date(+new Date(utc) + 4 * 3600e3).toISOString().slice(0, 10) : ''; // the date in Mauritius
const FIELDS = { age: 'custom.age-group', gender: 'custom.gender', training: 'custom.preferred-training', time: 'custom.preferred-time' };

// Packs per member: what was bought (cancelled ones and unfinished checkouts left out) and how many classes are left. Wix keeps the two in different places.
export async function packsFromWix(call) {
  const orders = [], left = {}, by = {};
  for (let offset = 0; ; offset += 50) {
    const r = await call('GET', `/pricing-plans/v2/orders?limit=50&offset=${offset}&sorting.fieldName=createdDate&sorting.order=DESC`);
    orders.push(...(r.orders || []));
    if (!r.pagingMetadata?.hasNext) break;
  }
  for (let cursor; ;) {
    const r = await call('POST', '/benefit-programs/v1/balances/query', { query: cursor ? { cursorPaging: { limit: 100, cursor } } : { cursorPaging: { limit: 100 } } });
    for (const b of r.balances || []) left[b.poolInfo?.externalProgramId] = { left: +b.amount?.available || 0, of: +b.poolInfo?.creditAmount || 0 };
    if (!r.metadata?.hasNext || !(cursor = r.metadata.cursors?.next)) break;
  }
  const seen = new Set();
  for (const o of orders) {
    if (seen.has(o.id) || !['ACTIVE', 'PENDING', 'PAUSED', 'ENDED'].includes(o.status)) continue;
    seen.add(o.id);
    const open = o.status !== 'ENDED', b = left[o.id];
    // left: null when Wix has no count for this pack yet (it can take a few seconds after the sale)
    (by[o.buyer?.memberId] ||= []).push({ id: o.id, price: +o.pricing?.prices?.[0]?.price?.total || 0, name: o.planName || 'Pack', bought: local(o.createdDate), until: local(o.endDate), open, paid: o.lastPaymentStatus === 'PAID', left: b ? b.left : null, of: b ? b.of : null });
  }
  return by;
}

const clock = utc => new Date(+new Date(utc) + 4 * 3600e3).toISOString().slice(0, 16);
const bookings = (call, filter, offset) => call('POST', '/bookings/bookings-reader/v2/extended-bookings/query', { withBookingAttendanceInfo: true,
  query: { filter: { $and: [...filter, { status: 'CONFIRMED' }] }, sort: [{ fieldName: 'startDate', order: 'DESC' }], paging: { limit: 100, offset } } });
const row = ({ booking: b, attendance: a }) => ({ id: b.id, event: b.bookedEntity?.slot?.eventId, contact: b.contactDetails?.contactId, who: b.contactDetails,
  title: b.bookedEntity?.title || '', start: clock(b.startDate), held: +new Date(b.startDate) < Date.now(),
  // a pack used at the studio after booking shows as paid, only a pack chosen while booking shows as pack
  pay: b.paymentStatus === 'PAID' || b.paymentStatus === 'EXEMPT' ? b.selectedPaymentOption === 'MEMBERSHIP' ? 'pack' : 'paid' : b.paymentStatus === 'REFUNDED' ? 'refunded' : 'unpaid',
  came: a?.status === 'ATTENDED' ? true : a?.status === 'NOT_ATTENDED' ? false : null });
// The coach on that one class, so a substitute counts and not the usual coach. A coach only gets rows where this is surely them; cancelled classes are left out for everyone
const only = (list, events, coach) => list.filter(x => { const e = events.get(x.event); return e ? e.status !== 'CANCELLED' && (!coach || e.resources?.[0]?.id === coach) : !coach; });

// The coach's number in Wix, from the full name in their role. Two coaches with the same name: nobody, never the wrong one
export async function coachFromWix(call, name) {
  const r = await call('POST', '/bookings/v1/staff-members/query', { query: {} }), l = (r.staffMembers || []).filter(s => !s.default && slug(s.name || '') === name);
  return l.length === 1 ? l[0].resourceId : null;
}

// One client's classes, newest first. Cancelled bookings are left out. With "coach": only the classes of that coach
export async function classesFromWix(call, contact, coach) {
  const list = [], events = new Map();
  for (let offset = 0; ; offset += 100) {
    const r = await bookings(call, [{ 'contactDetails.contactId': contact }], offset);
    list.push(...(r.extendedBookings || []).map(row));
    if (!r.pagingMetadata?.hasNext) break;
  }
  const ids = [...new Set(list.map(x => x.event).filter(Boolean))], parts = [];
  for (let i = 0; i < ids.length; i += 30) parts.push(ids.slice(i, i + 30)); // the numbers are long and travel in the address
  for (const r of await Promise.all(parts.map(p => call('GET', '/calendar/v3/events?' + p.map(x => 'eventIds=' + encodeURIComponent(x)).join('&'))))) for (const e of r.events || []) events.set(e.id, e);
  return only(list, events, coach).map(({ id, title, start, held, pay, came }) => ({ id, title, start, held, pay, came }));
}

// The last 90 days and everything to come, per client: {next, last, owed, who}. "who" is what they typed when booking, "last" is the last class they did not miss, "owed" the classes already held and not paid
export const DAYS = 90;
export async function recentFromWix(call, coach) {
  const from = new Date(Date.now() - DAYS * 864e5), day = n => clock(Date.now() + n * 864e5).slice(0, 10) + 'T00:00:00';
  const load = async () => { const all = []; // six pages at a time, so that a busy studio stays quick
    for (let offset = 0, n = 2; ; offset += n * 100, n = 6) {
      const got = await Promise.all(Array.from({ length: n }, (_, i) => bookings(call, [{ startDate: { $gte: from.toISOString() } }], offset + i * 100)));
      for (const r of got) all.push(...(r.extendedBookings || []));
      if (!got.at(-1).pagingMetadata?.hasNext) return all;
    } };
  const calendar = async () => { const all = new Map(); let cursor;
    do { const r = await call('POST', '/calendar/v3/events/query', { fromLocalDate: day(-DAYS), toLocalDate: day(180), timeZone: 'Indian/Mauritius', query: cursor ? { cursorPaging: { limit: 1000, cursor } } : { filter: { type: 'CLASS' }, cursorPaging: { limit: 1000 } } });
      for (const e of r.events || []) all.set(e.id, e); cursor = r.pagingMetadata?.cursors?.next; } while (cursor);
    return all; };
  const [raw, events] = await Promise.all([load(), calendar()]);
  const list = [...new Map(raw.map(row).map(x => [x.id, x])).values()];
  return summary(only(list, events, coach));
}
export function summary(list) {
  const by = {};
  for (const x of list) {
    if (!x.contact) continue;
    const c = by[x.contact] ||= { next: '', last: '', owed: 0, who: x.who };
    if (!x.held) { if (!c.next || x.start < c.next) c.next = x.start; }
    else { if (x.came !== false && x.start > c.last) c.last = x.start; if (x.pay === 'unpaid') c.owed++; }
  }
  return by;
}

export async function clientsFromWix(call, team = {}) {
  const members = new Map();
  for (let offset = 0; ; offset += 100) {
    const r = await call('POST', '/members/v1/members/query', { fieldsets: ['FULL'], query: { paging: { limit: 100, offset }, sorting: [{ fieldName: 'createdDate', order: 'DESC' }] } });
    for (const m of r.members || []) members.set(m.id, m); // someone who joins while we read moves the pages along, so the same person can come twice
    if (!r.members?.length || offset + 100 >= (r.metadata?.total ?? 0)) break;
  }
  return [...members.values()].map(m => {
    const c = m.contact || {}, own = Object.entries(c.customFields || {});
    const about = Object.fromEntries(Object.entries(FIELDS).map(([n, start]) => [n, String(own.find(([k]) => k === start || k.startsWith(start + '-'))?.[1]?.value ?? '')]));
    return { id: m.id, contact: m.contactId, name: [c.firstName, c.lastName].filter(Boolean).join(' ').trim() || m.profile?.nickname || '', email: m.loginEmail || '', verified: m.loginEmailVerified === true, phone: c.phones?.[0] || '', joined: local(m.createdDate), seen: local(m.lastLoginDate), blocked: m.status === 'BLOCKED', team: Object.hasOwn(team, m.id), ...about };
  });
}

// People who booked without an account, or with another email than the one of their account. "seen" comes from recentFromWix. Their id says that it is a contact in Wix and not an account
export const GUEST = 'guest-';
export function guests(seen, members) {
  const known = new Set(members.map(m => m.contact));
  return Object.entries(seen || {}).filter(([contact]) => !known.has(contact)).map(([contact, { who: w = {} }]) => ({ id: GUEST + contact, contact, guest: true,
    name: [w.firstName, w.lastName].filter(Boolean).join(' ').trim(), email: w.email || '', phone: w.phone || '', joined: '', seen: '', blocked: false, team: false, age: '', gender: '', training: '', time: '' }));
}
