// Who came, and the money between WAI and its outside coaches, for wai-fitness.com/team. A coach can do this for their own classes only, so they need no Wix login.
// (Marking one booked class as paid, by WAI or by the coach, is in pay.mjs. What everyone sees is in /api/team.)
//   POST {action: 'came', id, came}                                       did this client come? Saved in Wix. Coach of the class, Executive Team, head coach
//   POST {action: 'walkin', ref, coach, date, what, client, amount, how}  the coach collected money from someone who had no booking. Same people
//   POST {action: 'settle', ref, coach, month, amount, how}               the balance of a month was paid: more than zero by WAI, less than zero by the coach. Executive Team and head coach
//   POST {action: 'remove', key}                                          takes one of the last two out again. It stays in the store, with the name of who removed it
// "ref" is a new number from the page for every form, so that a double tap is written down once.
import { HOW } from '../lib/pay.mjs';
import { book, classCoach, ledger, rules, shareOf } from '../lib/coachpay.mjs';
import { coachFromWix } from '../lib/clients.mjs';
import { person } from '../lib/person.mjs';
import { access, report, slug } from '../lib/report.mjs';
import { keyCall } from '../lib/timetable.mjs';
import { monthFromWix } from '../lib/wixmonth.mjs';

const say = (status, body) => Response.json(body, { status, headers: { 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' } });
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/, MONTH = /^20\d\d-(0[1-9]|1[0-2])$/;
const local = (n = 0) => new Date(Date.now() + 4 * 3600e3 + n).toISOString(); // Mauritius time
const text = (x, n) => typeof x === 'string' && x.trim() && x.length <= n ? x.trim() : '';
const isDay = d => /^20\d\d-\d\d-\d\d$/.test(d || '') && !isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d);

export default async (req, context) => {
  if (req.method !== 'POST') return say(405, { error: 'method' });
  const live = context.deploy?.context === 'production';
  let me;
  if (live) { me = await person(req); if (!me.id) return say(me.status, { error: 'login' }); } else me = { id: 'demo', name: 'Example', who: access(new URL(req.url).searchParams.get('as') || '') };
  const who = me.who; if (!who) return say(403, { error: 'role' });
  let b; try { b = JSON.parse((await req.text()).slice(0, 2000)); } catch { b = null; }
  const at = new Date().toISOString(), by = me.name || me.email || '', a = b?.action;

  if (a === 'came') {
    if (!UUID.test(b.id) || typeof b.came !== 'boolean') return say(400, { error: 'form' });
    if (!live) return say(200, { sample: true });
    try {
      const r = await keyCall('POST', '/bookings/bookings-reader/v2/extended-bookings/query', { query: { filter: { id: b.id } } }), x = r.extendedBookings?.[0]?.booking;
      if (x?.status !== 'CONFIRMED') return say(409, { error: 'gone' });
      if (!who.all) { const [c, mine] = await Promise.all([classCoach(keyCall, x.bookedEntity?.slot?.eventId), coachFromWix(keyCall, who.coach)]); if (!c || !mine || c.id !== mine) return say(403, { error: 'role' }); }
      if (new Date(x.startDate) > Date.now() + 18e5) return say(409, { error: 'early' });
      await keyCall('POST', '/bookings/v2/attendance/set', { attendance: { bookingId: b.id, eventId: x.bookedEntity?.slot?.eventId, status: b.came ? 'ATTENDED' : 'NOT_ATTENDED', numberOfAttendees: x.totalParticipants || 1 } });
      return say(200, { ok: true });
    } catch (e) { console.error('came:', e.message); return say(502, { error: 'wix' }); }
  }

  if (a === 'remove') {
    if (typeof b.key !== 'string' || !/^20\d\d-\d\d\/[0-9a-f-]{36}$/.test(b.key)) return say(400, { error: 'form' });
    if (!live) return say(200, { sample: true });
    try {
      const db = book(), had = await db.getWithMetadata(b.key, { type: 'json' }), e = had?.data;
      if (!e || e.removed) return say(409, { error: 'gone' });
      if (!who.all && (e.kind !== 'walkin' || e.coach !== who.coach || e.byId !== me.id)) return say(403, { error: 'role' });
      return (await db.setJSON(b.key, { ...e, removed: { at, by, byId: me.id } }, { onlyIfMatch: had.etag })).modified ? say(200, { ok: true }) : say(409, { error: 'changed' });
    } catch (e) { console.error('coach-pay:', e.message); return say(503, { error: 'store' }); }
  }

  const walkin = a === 'walkin', coach = who.all ? b?.coach : who.coach;
  if (!walkin && a !== 'settle') return say(400, { error: 'form' });
  if (!walkin && !who.all) return say(403, { error: 'role' });
  if (!UUID.test(b.ref) || typeof coach !== 'string' || !Object.hasOwn(HOW, b.how) || !Number.isInteger(b.amount) || !b.amount || Math.abs(b.amount) > 1e6) return say(400, { error: 'form' });
  const what = text(b.what, 80), client = text(b.client, 80), month = walkin ? String(b.date).slice(0, 7) : b.month;
  if (walkin && (b.amount < 0 || !what || !client || !isDay(b.date) || b.date > local().slice(0, 10) || b.date < local(-92 * 864e5).slice(0, 10)) || !MONTH.test(month || '')) return say(400, { error: 'form' });
  if (!live) return say(200, { sample: true });
  let name;
  try {
    const all = ((await keyCall('POST', '/bookings/v1/staff-members/query', { query: {} })).staffMembers || []).filter(s => !s.default && slug(s.name || '') === coach);
    if (all.length !== 1 || shareOf(rules(), name = all[0].name) === null) return say(409, { error: 'nocoach' });
  } catch (e) { console.error('coach-pay:', e.message); return say(502, { error: 'wix' }); }

  const entry = { kind: a, coach, name, amount: b.amount, how: HOW[b.how], at, by, byId: me.id, ...(walkin ? { date: b.date, what, client } : {}) };
  let db, lock;
  try {
    db = book();
    if (!walkin) { // one at a time, and only the balance as it is now
      lock = `lock/${coach}-${month}`;
      const had = await db.getWithMetadata(lock, { type: 'json' });
      if (had && Date.now() - had.data.at < 6e4 || !(await db.setJSON(lock, { at: Date.now() }, had ? { onlyIfMatch: had.etag } : { onlyIfNew: true })).modified) { lock = ''; return say(409, { error: 'busy' }); }
      const to = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5), 1)).toISOString().slice(0, 10);
      let raw; try { raw = await monthFromWix(keyCall, month + '-01', to); } catch (e) { console.error('coach-pay:', e.message); return say(502, { error: 'wix' }); }
      const s = report({ ...raw, now: local().slice(0, 16), ledger: await ledger(month) }, who, rules()).pay.find(s => s.coach === coach);
      if (!s?.left || s.left !== b.amount) return say(409, { error: 'changed' });
    }
    await db.setJSON(`${month}/${b.ref}`, entry, { onlyIfNew: true }); // the same number again: already written down
    return say(200, { ok: true });
  } catch (e) { console.error('coach-pay:', e.message); return say(503, { error: 'store' }); }
  finally { if (lock) await db.delete(lock).catch(() => {}); }
};
export const config = { path: '/api/coachpay', rateLimit: { windowLimit: 60, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
