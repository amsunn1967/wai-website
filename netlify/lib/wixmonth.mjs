// Reads one month from Wix for the private reports. Read only: nothing here changes Wix.
// call(method, path, body) sends one request to www.wixapis.com and gives back the JSON.
import { BY_COACH } from './coachpay.mjs';
const PLANS_APP = '1522827f-c56c-a5c9-2ac9-00f9e6ae12d3';
const TEST_ORDERS = ['10015']; // our own test pack, marked paid on 30 Dec 2026
const num = x => Number(x?.amount ?? x ?? 0) || 0;
const full = c => [c?.firstName, c?.lastName].filter(Boolean).join(' ').trim();
// Wix gives UTC; the studio is in Mauritius (UTC+4, no summer time)
const local = utc => new Date(+new Date(utc) + 4 * 3600e3).toISOString().slice(0, 16);

const utc = d => new Date(d + 'T00:00:00+04:00').toISOString();
const STATE = { CONFIRMED: 'booked', CANCELED: 'cancelled', DECLINED: 'cancelled' }, state = b => STATE[b.status] || 'pending', slot = b => b.bookedEntity?.slot?.eventId;

async function readEvents(call, from, to) {
  const events = [];
  for (let cursor; ;) {
    const r = await call('POST', '/calendar/v3/events/query', { fromLocalDate: from + 'T00:00:00', toLocalDate: to + 'T00:00:00', timeZone: 'Indian/Mauritius',
      query: cursor ? { cursorPaging: { limit: 100, cursor } } : { filter: { type: 'CLASS' }, cursorPaging: { limit: 100 } } });
    events.push(...(r.events || []));
    if (!(cursor = r.pagingMetadata?.cursors?.next)) return events;
  }
}
async function readBookings(call, from, to) {
  const bookings = [];
  for (let offset = 0; ; offset += 100) {
    const r = await call('POST', '/bookings/bookings-reader/v2/extended-bookings/query', { withBookingAttendanceInfo: true,
      query: { filter: { $and: [{ startDate: { $gte: utc(from) } }, { startDate: { $lt: utc(to) } }] }, sort: [{ fieldName: 'startDate', order: 'ASC' }], paging: { limit: 100, offset } } });
    bookings.push(...(r.extendedBookings || []));
    if (!r.pagingMetadata?.hasNext) return bookings;
  }
}
const readStaff = call => call('POST', '/bookings/v1/staff-members/query', { query: {} });
const ownerIds = staff => new Set((staff.staffMembers || []).filter(s => s.default).map(s => s.resourceId));
// the coach on this one class, so a substitute is counted, not the usual coach
const coachOf = (e, owner) => { const s = (e.resources || [])[0]; return s && !owner.has(s.id) ? s.name : ''; };

// Only what is needed to count the bookings of several months: no names, no payments. months: [[from, to], ...]
export async function countsFromWix(call, months) {
  const owner = ownerIds(await readStaff(call));
  const all = await Promise.all(months.map(async ([from, to]) => {
    const bookings = (await readBookings(call, from, to)).map(({ booking: b }) => ({ classId: slot(b), people: b.totalParticipants || 1, state: state(b) })).filter(b => b.classId && b.state === 'booked');
    const events = bookings.length ? await readEvents(call, from, to) : []; // months without bookings need no second question to Wix
    return { bookings, classes: events.map(e => ({ id: e.id, start: e.adjustedStart.localDate.slice(0, 16), coach: coachOf(e, owner), cancelled: e.status === 'CANCELLED' })) };
  }));
  return { classes: all.flatMap(m => m.classes), bookings: all.flatMap(m => m.bookings) };
}

// What a client really paid for one class from a pack: the price of the pack they bought, divided by its classes. Nothing yet while the pack is not paid.
// uses: the numbers Wix gave when it took the classes from the packs. Gives a Map from that number to {value, paid}
async function packValues(call, uses) {
  const taken = [], packs = new Map(), out = new Map();
  for (let i = 0; i < uses.length; i += 100) taken.push(...((await call('POST', '/benefit-programs/v1/transactions/query', { query: { filter: { id: { $in: uses.slice(i, i + 100) } }, cursorPaging: { limit: 100 } } })).transactions || []));
  const ids = [...new Set(taken.map(t => t.pool?.externalProgramId).filter(Boolean))];
  for (let i = 0; i < ids.length; i += 10) await Promise.all(ids.slice(i, i + 10).map(async id => packs.set(id, (await call('GET', `/pricing-plans/v2/orders/${id}`)).order)));
  for (const t of taken) {
    const o = packs.get(t.pool?.externalProgramId), price = num(o?.pricing?.prices?.[0]?.price?.total), n = Number(t.pool?.creditAmount), paid = o?.lastPaymentStatus === 'PAID';
    if (o && n) out.set(t.id, { paid, value: paid ? price / n * (Number(t.amount) || 1) : 0 });
  }
  return out;
}

export async function monthFromWix(call, from, to) { // from and to are dates like 2027-01-01, "to" is the first day after
  const orders = [], events = await readEvents(call, from, to), bookings = await readBookings(call, from, to);
  // people can pay some weeks after they order, so look back 90 days
  for (let cursor; ;) {
    const since = new Date(+new Date(utc(from)) - 90 * 864e5).toISOString();
    const r = await call('POST', '/ecom/v1/orders/search', { search: cursor ? { cursorPaging: { limit: 100, cursor } } : { filter: { createdDate: { $gte: since } }, cursorPaging: { limit: 100 } } });
    orders.push(...(r.orders || []).filter(o => !TEST_ORDERS.includes(String(o.number))));
    if (!(cursor = r.metadata?.cursors?.next)) break;
  }
  const paid = {};
  for (let i = 0; i < orders.length; i += 100) {
    const r = await call('POST', '/ecom/v1/payments/list-by-ids', { orderIds: orders.slice(i, i + 100).map(o => o.id) });
    for (const t of r.orderTransactions || []) paid[t.orderId] = t;
  }
  const [services, staff] = await Promise.all([
    call('POST', '/bookings/v2/services/query', { query: { paging: { limit: 100 } } }),
    readStaff(call),
  ]);

  const money = [], byBooking = {};
  for (const o of orders) {
    const t = paid[o.id] || {}, item = o.lineItems?.[0], ref = item?.catalogReference || {}, isPack = ref.appId === PLANS_APP;
    let cash = 0, pack = null, byCoach = false;
    const add = (date, amount, how, kind = byCoach ? 'coach' : isPack ? 'pack' : 'dropin') => { cash += amount; const at = local(date); if (at >= from && at < to) money.push({ date: at.slice(0, 10), kind, item: item?.productName?.original || '', who: full(o.billingInfo?.contactDetails), amount, how }); };
    for (const p of t.payments || []) {
      if (p.membershipPaymentDetails) { if (!p.membershipPaymentDetails.voided) pack = p.membershipPaymentDetails.externalTransactionId || ''; }
      else if (p.regularPaymentDetails?.status === 'APPROVED') {
        const d = p.regularPaymentDetails, name = d.paymentMethodName?.buyerLanguageName || '';
        if (!isPack && name.startsWith(BY_COACH)) byCoach = true;
        add(p.createdDate, num(p.amount), byCoach ? name : d.offlinePayment ? 'At the studio' : 'Online');
      }
    }
    for (const r of t.refunds || []) for (const x of r.transactions || []) if (x.refundStatus !== 'FAILED') add(r.createdDate, -num(x.amount), 'Refund');
    if (!isPack && ref.catalogItemId) byBooking[ref.catalogItemId] = { cash, pack, byCoach };
  }

  const used1 = await packValues(call, Object.values(byBooking).map(b => b.pack).filter(Boolean));

  const booked = bookings.map(({ booking: b, attendance: a }) => {
    const p = byBooking[b.id] || { cash: 0, pack: null }, k = p.pack === null ? null : used1.get(p.pack);
    if (p.pack !== null && !k) console.error('pack not found for booking', b.id);
    return { id: b.id, classId: slot(b), name: full(b.contactDetails) || 'No name', people: b.totalParticipants || 1, state: state(b),
      came: a?.status === 'ATTENDED' ? true : a?.status === 'NOT_ATTENDED' ? false : null,
      pay: p.pack !== null ? k?.paid ? 'pack' : 'packdue' : p.cash > 0 || b.paymentStatus === 'PAID' ? 'paid' : 'unpaid',
      byCoach: p.byCoach && p.pack === null && p.cash > 0,
      value: p.pack !== null ? k?.value ?? 0 : p.cash };
  }).filter(b => b.classId && b.state !== 'pending');

  const hidden = new Set((services.services || []).filter(s => s.hidden).map(s => s.schedule?.id));
  const owner = ownerIds(staff);
  const used = new Set(booked.filter(b => b.state === 'booked').map(b => b.classId));
  const classes = events.filter(e => used.has(e.id) || !hidden.has(e.externalScheduleId) && !hidden.has(e.scheduleId)).map(e => ({ id: e.id, start: e.adjustedStart.localDate.slice(0, 16), title: e.title, coach: coachOf(e, owner), places: e.totalCapacity || 0, cancelled: e.status === 'CANCELLED' }));
  return { classes, bookings: booked, money };
}
