// Timetable suggestions from the team, for wai-fitness.com/team. Only signed-in people whose role sees everything (../lib/report.mjs) may read or send them,
// and only the role "manager" may approve or decline. Nothing changes in Wix before that.
//   GET                                              the suggestions, and the classes of the next weeks to choose from
//   POST {action: 'suggest', kind, scope, ...}       kind: move, cancel or other
//   POST {action: 'withdraw', id}                    by the person who sent it
//   POST {action: 'approve' or 'decline', id, ...}   by a manager. "seen" is the number of booked people shown on their screen
//   POST {action: 'done', id}                        an approved change that a manager made in Wix by hand
// A suggestion is waiting, declined, withdrawn, approved (still to be made in Wix by hand) or done.
import { getStore } from '@netlify/blobs';
import { person } from '../lib/person.mjs';
import { access } from '../lib/report.mjs';
import { apply, classes, keyCall, look, plusDays, today } from '../lib/timetable.mjs';
import { sampleSuggestions } from '../lib/sample.mjs';

const say = (status, body) => Response.json(body, { status, headers: { 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' } });
const text = (x, n) => String(x ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const isDate = x => /^20\d\d-\d\d-\d\d$/.test(x) && !isNaN(Date.parse(x)) && new Date(x).toISOString().startsWith(x);
const isTime = x => /^([01]\d|2[0-3]):[0-5]\d$/.test(x);
// changes for a month come in by the 20th of the month before
export const isLate = (date, now) => { const d = new Date(date.slice(0, 7) + '-01T00:00Z'); d.setUTCMonth(d.getUTCMonth() - 1); return now > d.toISOString().slice(0, 8) + '20'; };

export default async (req, context) => {
  // only the live website keeps suggestions or changes Wix. Test copies show made-up ones and save nothing
  const live = context.deploy?.context === 'production', q = new URL(req.url).searchParams;
  let me;
  if (live) { me = await person(req); if (!me.id) return say(me.status, { error: 'login' }); } else me = { id: 'demo', name: 'Example', who: access(q.get('as') || '') };
  if (!me.who?.all) return say(403, { error: 'role' });
  const can = { decide: me.who.role === 'manager' }, now = today(), HORIZON = 180;
  const store = live && getStore({ name: 'timetable-suggestions', consistency: 'strong' }), sample = live ? null : sampleSuggestions(now);
  const read = async id => live ? store.getWithMetadata(id, { type: 'json' }) : (x => x && { data: x, etag: '' })(sample.list.find(x => x.id === id));
  // writes only if nobody else changed it in the meantime, so two answers at the same moment can't both count
  const save = async (s, etag) => !live || (await store.setJSON(s.id, s, etag ? { onlyIfMatch: etag } : { onlyIfNew: true })).modified;
  const calendar = () => live ? classes(keyCall, now, plusDays(now, HORIZON)) : sample.classes;
  const shown = (s, all) => ({ ...s, by: undefined, mine: s.by === me.id, ...(s.status === 'waiting' && s.kind !== 'other' && all && { now: look(s, all) }) });

  if (req.method === 'GET') {
    let list = sample?.list;
    if (live) {
      const keys = (await store.list()).blobs.map(b => b.key).sort().reverse().slice(0, 80);
      list = (await Promise.all(keys.map(k => store.get(k, { type: 'json' })))).filter(Boolean);
    }
    if (q.get('only') === 'count') return say(200, { waiting: list.filter(s => s.status === 'waiting').length });
    let all = null; try { all = await calendar(); } catch (e) { console.error('suggest:', e.message); }
    return say(200, { can, today: now, sample: !live, list: list.map(s => shown(s, all)), classes: all && all.filter(c => c.start.slice(0, 10) < plusDays(now, 92)).map(({ id, start, end, name, every, booked, movedAlone }) => ({ id, start, end, name, every: movedAlone ? 0 : every, booked })) });
  }
  if (req.method !== 'POST') return say(405, { error: 'method' });
  let b; try { b = JSON.parse((await req.text()).slice(0, 4000)); } catch { b = null; }
  if (!b || typeof b !== 'object') return say(400, { error: 'form' });

  if (b.action === 'suggest') {
    const s = { id: `${new Date().toISOString().replace(/\D/g, '').slice(0, 14)}-${crypto.randomUUID()}`, status: 'waiting', at: new Date().toISOString(), by: me.id, name: me.name, kind: b.kind, why: text(b.why, 500) };
    let all = null;
    if (b.kind === 'other') {
      Object.assign(s, { start: b.date, what: text(b.what, 500) });
      if (!isDate(b.date) || b.date < now || !s.what) return say(400, { error: 'form' });
    } else if (b.kind === 'move' || b.kind === 'cancel') {
      try { all = await calendar(); } catch (e) { console.error('suggest:', e.message); return say(502, { error: 'wix' }); }
      const c = all.find(c => c.id === b.classId && c.start === b.start);
      if (!c) return say(409, { error: 'gone' });
      Object.assign(s, { classId: c.id, start: c.start, title: c.name, every: c.every, scope: b.scope === 'on' && c.every && !c.movedAlone ? 'on' : 'once' });
      if (b.kind === 'move') {
        if (!isDate(b.toDate) || !isTime(b.toTime) || b.toDate < now || Math.abs(Date.parse(b.toDate) - Date.parse(c.start.slice(0, 10))) > 60 * 864e5 || `${b.toDate}T${b.toTime}` === c.start) return say(400, { error: 'form' });
        Object.assign(s, { toDate: b.toDate, toTime: b.toTime });
      }
    } else return say(400, { error: 'form' });
    s.late = isLate([s.start.slice(0, 10), s.toDate || '9'].sort()[0], now);
    await save(s);
    return say(200, { item: shown(s, all) });
  }

  if (typeof b.id !== 'string' || !/^[\w-]{1,80}$/.test(b.id)) return say(400, { error: 'form' });
  const had = await read(b.id), s = had?.data, need = b.action === 'done' ? 'approved' : 'waiting';
  if (!s) return say(404, { error: 'gone' });
  if (b.action === 'withdraw' ? s.by !== me.id && live : !can.decide) return say(403, { error: 'role' });
  if (s.status !== need) return say(409, { error: 'answered', item: shown(s) });
  const answer = { answeredAt: new Date().toISOString(), answeredBy: me.name, note: text(b.note, 300) };

  if (['withdraw', 'decline', 'done'].includes(b.action)) {
    const next = b.action === 'done' ? { ...s, status: 'done' } : { ...s, ...answer, status: b.action === 'decline' ? 'declined' : 'withdrawn' };
    return await save(next, had.etag) ? say(200, { item: shown(next) }) : say(409, { error: 'answered' });
  }
  if (b.action !== 'approve') return say(400, { error: 'form' });

  // hand: why somebody still has to make the change in Wix
  let hand = 'other', all;
  if (s.kind !== 'other') {
    try { all = await calendar(); } catch (e) { console.error('suggest:', e.message); return say(502, { error: 'wix' }); }
    const l = look(s, all);
    if (!l.found) return say(409, { error: 'changed', item: shown(s, all) });
    if (l.booked > (Number(b.seen) || 0)) return say(409, { error: 'booked', item: shown(s, all) });
    hand = l.booked ? 'booked' : 'check';
  }
  // saved as "to be made by hand" first: if anything stops halfway, the change is on the list and not lost
  const next = { ...s, ...answer, status: 'approved', hand };
  if (!await save(next, had.etag)) return say(409, { error: 'answered' });
  if (hand === 'check') {
    let made = !live;
    if (live) try { made = await apply(keyCall, s, all); } catch (e) { console.error('suggest:', e.message); }
    if (made) { Object.assign(next, { status: 'done', hand: undefined }); if (live) await store.setJSON(s.id, next); }
  }
  return say(200, { item: shown(next) });
};
export const config = { path: '/api/suggest' };
