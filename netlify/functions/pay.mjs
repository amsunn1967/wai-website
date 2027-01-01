// Class packs and payments for wai-fitness.com/team. Executive Team and head coach. An outside coach can do one thing: say that they collected the money for a class of their own. It writes down in Wix what a client paid at the studio.
//   GET ?plans=1                  the packs on sale
//   GET ?class=<booking>          what is still to pay for one booked class
//   GET ?month=2027-01            who wrote down what in that month
//   POST {action: 'pack', member, plan, price, how, again}   sell a pack. how: cash, card, juice, transfer, or later for "not paid yet"
//   POST {action: 'packpaid', id, price, how}                an unpaid pack is now paid
//   POST {action: 'class', id, price, how, to}               one booked class is now paid. to: 'coach' when the coach of the class has the money, not WAI (../lib/coachpay.mjs)
// "price" is the amount on their screen: if Wix has another one by now, nothing is written. Every action goes into the store "payments" before Wix is asked,
// so if the store is down nothing happens in Wix either. A lock of one minute stops double taps and two phones at the same moment.
import { getStore } from '@netlify/blobs';
import { HOW, owedClass, owedPack, payClass, payPack, plans, recentPack, sell } from '../lib/pay.mjs';
import { classCoach, rules, shareOf } from '../lib/coachpay.mjs';
import { coachFromWix } from '../lib/clients.mjs';
import { person } from '../lib/person.mjs';
import { access } from '../lib/report.mjs';
import { keyCall } from '../lib/timetable.mjs';
import { samplePay } from '../lib/sample.mjs';

const say = (status, body) => Response.json(body, { status, headers: { 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' } });
const isId = x => typeof x === 'string' && /^[\w-]{1,50}$/.test(x);
const LOCK = 6e4;

export default async (req, context) => {
  const live = context.deploy?.context === 'production', q = new URL(req.url).searchParams;
  let me;
  if (live) { me = await person(req); if (!me.id) return say(me.status, { error: 'login' }); } else me = { id: 'demo', name: 'Example', who: access(q.get('as') || '') };
  const all = me.who?.all;
  if (!me.who || !all && req.method === 'GET' && !q.has('class')) return say(403, { error: 'role' });
  // One class to pay, with the coach who has a share in it, if any. An outside coach only gets classes of their own
  const oneClass = async id => {
    const owed = await owedClass(keyCall, id), [c, mine] = await Promise.all([classCoach(keyCall, owed.event), all ? null : coachFromWix(keyCall, me.who.coach)]), coach = c && shareOf(rules(), c.name) !== null ? c.name : '';
    if (!all && (!coach || !mine || c.id !== mine)) throw Object.assign(new Error('role'), { code: 'role' });
    return { ...owed, coach };
  };
  const db = live && getStore({ name: 'payments', consistency: 'strong' });
  // a known reason (see ../lib/pay.mjs), or Wix gave no answer
  const why = e => typeof e.code === 'string' ? say(409, { error: e.code }) : (console.error('pay:', e.message), e.status === 404 ? say(409, { error: 'gone' }) : say(502, { error: 'wix' }));

  if (req.method === 'GET') {
    const month = q.get('month'), booking = q.get('class');
    if (!live) return say(200, samplePay(q));
    try {
      if (q.has('plans')) return say(200, { plans: await plans(keyCall) });
      if (booking !== null) { if (!isId(booking)) return say(400, { error: 'form' }); const { item, start, amount, coach } = await oneClass(booking); return say(200, { item, start, amount, coach }); }
      if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(month || '')) return say(400, { error: 'form' });
      const list = (await Promise.all((await db.list({ prefix: `log/${month}/` })).blobs.map(b => db.get(b.key, { type: 'json' })))).filter(Boolean);
      return say(200, { log: list.map(({ byId, ref, ...x }) => x).sort((a, b) => a.at < b.at ? 1 : -1) });
    } catch (e) { return why(e); }
  }
  if (req.method !== 'POST') return say(405, { error: 'method' });
  let b; try { b = JSON.parse((await req.text()).slice(0, 2000)); } catch { b = null; }
  const pack = b?.action === 'pack', target = pack ? b.member : b?.id;
  if (!['pack', 'packpaid', 'class'].includes(b?.action) || !isId(target) || pack && !isId(b.plan) || typeof b.price !== 'number' || !(Object.hasOwn(HOW, b.how) || pack && b.how === 'later')) return say(400, { error: 'form' });
  const paid = b.how !== 'later', toCoach = b.action === 'class' && b.to === 'coach';
  if (!all && !toCoach) return say(403, { error: 'role' });
  if (!live) return say(200, { sample: true, ...(pack && { pack: { ...samplePay(new URLSearchParams('plans=1')).plans.find(p => p.id === b.plan), id: 'demo-new', bought: new Date().toISOString().slice(0, 10), until: '', open: true, paid, left: null, of: null } }) });

  const lock = `lock/${b.action}-${target}`, free = () => db.delete(lock).catch(() => {});
  try {
    const had = await db.getWithMetadata(lock, { type: 'json' });
    if (had && Date.now() - had.data.at < LOCK) return say(409, { error: 'busy' });
    if (!(await db.setJSON(lock, { at: Date.now() }, had ? { onlyIfMatch: had.etag } : { onlyIfNew: true })).modified) return say(409, { error: 'busy' });
  } catch (e) { console.error('pay store:', e.message); return say(503, { error: 'store' }); }

  // from here Wix is read again, never the page
  const at = new Date().toISOString(), entry = { at, by: me.name || me.email, byId: me.id, what: b.action, how: paid ? HOW[b.how] : '', paid, ...(toCoach && { to: 'coach' }), state: 'started' }, key = `log/${new Date(Date.now() + 4 * 3600e3).toISOString().slice(0, 7)}/${at}-${crypto.randomUUID()}`;
  let plan, owed;
  try {
    const named = async id => { const { member: m } = await keyCall('GET', `/members/v1/members/${id}?fieldsets=FULL`); return [m.contact?.firstName, m.contact?.lastName].filter(Boolean).join(' ') || m.profile?.nickname || m.loginEmail || ''; };
    if (pack) {
      const [packs, client, recent] = await Promise.all([plans(keyCall), named(target), recentPack(keyCall, target)]);
      plan = packs.find(p => p.id === b.plan);
      if (!plan || plan.price !== b.price) { await free(); return say(409, { error: 'changed' }); }
      if (recent && b.again !== true) { await free(); return say(409, { error: 'recent', recent }); }
      Object.assign(entry, { client, item: plan.name, amount: plan.price, ref: target });
    } else {
      owed = b.action === 'class' ? await oneClass(target) : await owedPack(keyCall, target);
      if (toCoach && !owed.coach) { await free(); return say(409, { error: 'nocoach' }); }
      if (owed.amount !== b.price) { await free(); return say(409, { error: 'changed' }); }
      Object.assign(entry, { client: owed.client ?? (owed.member ? await named(owed.member) : ''), item: owed.start ? `${owed.item}, ${owed.start.replace('T', ' ')}` : owed.item, amount: owed.amount, ref: target });
    }
  } catch (e) { await free(); return why(e); }
  try { await db.setJSON(key, entry); } catch (e) { console.error('pay store:', e.message); await free(); return say(503, { error: 'store' }); }

  // The lock stays from here on, whatever happens: Wix needs some seconds before it shows a new payment
  const end = state => db.setJSON(key, { ...entry, state }).catch(e => console.error('pay store:', e.message));
  try {
    const made = pack ? await sell(keyCall, target, plan, paid) : b.action === 'class' ? await payClass(keyCall, target, owed, b.how, toCoach) : await payPack(keyCall, target);
    await end('done');
    return say(200, pack ? { pack: made } : { ok: true });
  } catch (e) {
    console.error('pay:', e.message);
    // Wix said no: certainly not written. 409 and no answer at all: it may have been
    const no = e.status >= 400 && e.status < 500 && e.status !== 409;
    await end(no ? 'refused' : 'unsure');
    return say(502, { error: no ? 'refused' : 'unsure' });
  }
};
export const config = { path: '/api/pay', rateLimit: { windowLimit: 30, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
