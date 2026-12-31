// The classes in the Wix calendar, and the two changes the website can make there itself once a suggestion is approved: move a class, or cancel it.
// call(method, path, body) sends one request to www.wixapis.com with the site's key and gives back the JSON.
const EVENTS = '/calendar/v3/events', ZONE = 'Indian/Mauritius', DAYS = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
export const today = () => new Date(Date.now() + 4 * 3600e3).toISOString().slice(0, 10);
export const plusDays = (date, n) => new Date(Date.parse(date + 'T00:00Z') + n * 864e5).toISOString().slice(0, 10);
const weekday = date => new Date(date + 'T00:00Z').getUTCDay();
const plusMinutes = (at, n) => new Date(Date.parse(at + ':00Z') + n * 6e4).toISOString().slice(0, 16);

export const keyCall = async (method, path, body) => {
  const r = await fetch('https://www.wixapis.com' + path, { method, headers: { authorization: process.env.WIX_API_KEY, 'wix-site-id': process.env.WIX_SITE_ID || '7a80d406-da5f-4533-9239-e8d708a1b1f8', 'content-type': 'application/json' }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw Object.assign(new Error(`Wix ${r.status} on ${method} ${path.split('?')[0].replace(/[0-9a-f-]{36,}/gi, '…')}`), { status: r.status });
  return r.json();
};

// Classes from one date up to, not including, another. Hidden and cancelled classes are left out.
export async function classes(call, from, to) {
  const page = cursor => call('POST', EVENTS + '/query', { fromLocalDate: from + 'T00:00:00', toLocalDate: to + 'T00:00:00', timeZone: ZONE, query: cursor ? { cursorPaging: { limit: 1000, cursor } } : { filter: { type: 'CLASS' }, cursorPaging: { limit: 1000 } } });
  const [{ services = [] }, first] = await Promise.all([call('POST', '/bookings/v2/services/query', { query: { filter: { hidden: { $eq: false } }, paging: { limit: 100 } } }), page()]);
  const events = first.events || [];
  for (let next = first.pagingMetadata?.cursors?.next; next;) { const r = await page(next); events.push(...(r.events || [])); next = r.pagingMetadata?.cursors?.next; }
  const open = new Map(services.map(s => [s.id, s]));
  return events.filter(e => e.status !== 'CANCELLED' && open.has(e.externalScheduleId) && e.adjustedStart.localDate.slice(0, 10) >= from).map(e => {
    const s = open.get(e.externalScheduleId);
    return { id: e.id, series: e.recurringEventId || '', every: e.recurringEventId ? e.recurrenceRule?.interval || 1 : 0, revision: e.revision, start: e.adjustedStart.localDate.slice(0, 16), end: e.adjustedEnd.localDate.slice(0, 16),
      name: s.name, slug: s.mainSlug?.name || '', space: e.location?.name || '', coach: e.resources?.[0]?.name || '', booked: Math.max(0, (e.totalCapacity || 0) - (e.remainingCapacity ?? e.totalCapacity ?? 0)), movedAlone: !!e.recurringEventId && !(e.inheritedFields || []).includes('TIME') };
  }).sort((a, b) => (a.start < b.start ? -1 : 1));
}

// The classes a suggestion is about. s: {kind: 'move' or 'cancel', scope: 'once' or 'on', classId, series, date, start, toDate, toTime}
export function target(s, all) {
  const one = all.find(c => c.id === s.classId && c.start === s.start);
  if (!one) return [];
  return s.scope === 'on' && one.series ? all.filter(c => c.series === one.series && c.start >= one.start) : [one];
}
// where one of those classes would go: the same number of days later or earlier, at the new time
const moved = (s, c) => { const start = `${plusDays(c.start.slice(0, 10), (Date.parse(s.toDate) - Date.parse(s.start.slice(0, 10))) / 864e5)}T${s.toTime}`; return { start, end: plusMinutes(start, (Date.parse(c.end + 'Z') - Date.parse(c.start + 'Z')) / 6e4) }; };

// What the person who approves has to know first: people already booked, and other classes in the way
export function look(s, all) {
  const mine = target(s, all), ids = new Set(mine.map(c => c.id));
  const clash = s.kind !== 'move' ? [] : mine.flatMap(c => { const m = moved(s, c); return all.filter(o => !ids.has(o.id) && o.start < m.end && m.start < o.end && (o.space === c.space || o.coach && o.coach === c.coach)); });
  return { found: mine.length > 0, booked: mine.reduce((n, c) => n + c.booked, 0), clash: clash.slice(0, 1).map(c => ({ name: c.name, start: c.start }))[0] || null };
}

const same = (n, c, at) => n.name === c.name && n.space === c.space && n.start === at.start && n.end === at.end;
// Makes an approved change in Wix, then reads the calendar again to see that it is right. Only for classes nobody has booked.
export async function apply(call, s, all) {
  const mine = target(s, all), one = mine[0], day = one?.start.slice(0, 10), put = (id, revision, m, rule) => call('PATCH', `${EVENTS}/${id}`, { event: { id, revision, start: { localDate: m.start + ':00' }, end: { localDate: m.end + ':00' }, ...(rule && { recurrenceRule: rule }) } });
  if (!one || mine.some(c => c.booked)) throw new Error('not free to change');
  if (s.scope !== 'on' || !one.series) await (s.kind === 'cancel' ? call('POST', `${EVENTS}/${one.id}/cancel`, {}) : put(one.id, one.revision, moved(s, one)));
  else {
    // earlier dates of this class still to come: cut the series in two, and change only the second part
    const cut = all.some(c => c.series === one.series && c.start < one.start);
    const part = cut ? (await call('POST', `${EVENTS}/${one.series}/split`, { splitLocalDate: day + 'T00:00:00' })).newRecurringEventStartingFromSplit : (await call('GET', `${EVENTS}/${one.series}`)).event;
    if (s.kind === 'cancel') await call('POST', `${EVENTS}/${part.id}/cancel`, {});
    else {
      const first = part.start.localDate.slice(0, 16), m = moved(s, { start: first, end: part.end.localDate.slice(0, 16) }), { adjustedUntil, ...rule } = part.recurrenceRule;
      await put(part.id, part.revision, m, { ...rule, days: [DAYS[weekday(m.start.slice(0, 10))]] });
    }
    // a date that was changed on its own before does not follow its series, so cancel it separately
    if (s.kind === 'cancel') for (const c of (await classes(call, day, plusDays(day, 180))).filter(n => mine.some(c => same(n, c, c)))) await call('POST', `${EVENTS}/${c.id}/cancel`, {});
  }
  // look at the next two months: every class is at its new place, and none is left at an old one. Wix can take a few seconds to show a change
  const near = mine.filter(c => c.start < plusDays(day, 60) && (c === one || s.kind === 'cancel' || !c.movedAlone)), goal = s.kind === 'move' ? near.map(c => moved(s, c)) : [], days = [day, s.kind === 'move' ? s.toDate : day].sort();
  for (let i = 0; i < 5; i++) {
    if (i) await new Promise(ok => setTimeout(ok, 1500));
    const now = await classes(call, days[0], plusDays(days[1], s.scope === 'on' ? 70 : 1)), there = (c, at) => now.some(n => same(n, c, at));
    if (goal.every((g, j) => there(near[j], g)) && !near.some(c => !goal.some(g => g.start === c.start) && there(c, c))) return true;
  }
  return false;
}
