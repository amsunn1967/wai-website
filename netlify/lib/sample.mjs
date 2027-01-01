import { summary } from './clients.mjs';
// Made-up month, shown until the reports are connected to Wix. No real person or figure is in here.
const NAMES = 'Aisha P.,Ben R.,Chloé D.,Dev S.,Elena M.,Farouk A.,Grace L.,Hugo T.,Inès B.,Jay N.,Karine V.,Leo C.,Maya R.,Nadia H.,Olivier G.,Priya J.,Quentin F.,Rosa K.,Sam W.,Tania E.'.split(',');
const WEEK = [['06:45', "Coach's Choice", 10, 650, 'Coach A'], ['07:45', 'X WAI Z', 12, 750, 'Head coach'], ['09:00', 'WAI Cyclone', 12, 750, 'Head coach'], ['17:45', 'WAIned Down', 12, 750, 'Coach A']];
const PACKS = [['10-class pack', 6000, 10], ['20-class pack', 11000, 20], ['30-class pack', 15000, 30]];

export function sampleMonth(from, to) {
  let seed = [...from].reduce((a, c) => a * 31 + c.charCodeAt(0) >>> 0, 7);
  const rnd = () => (seed = seed * 1664525 + 1013904223 >>> 0) / 2 ** 32, pick = a => a[Math.floor(rnd() * a.length)];
  const now = from.slice(0, 8) + '24T12:00', classes = [], bookings = [], money = [], days = [];
  for (let t = Date.parse(from); t < Date.parse(to); t += 864e5) {
    const date = new Date(t).toISOString().slice(0, 10), wd = new Date(t).getUTCDay();
    if (date <= now.slice(0, 10)) days.push(date);
    const list = wd === 0 ? [] : wd === 6 ? [['09:00', 'Pilates', 10, 750, 'Coach B'], ['10:00', 'WAI Weekend Bootcamp', 12, 950, 'Coach A']] : WEEK;
    for (const [at, title, places, price, usual] of list) {
      const id = date + at, start = date + 'T' + at, past = start < now, coach = usual === 'Head coach' && rnd() < .06 ? 'Coach B' : usual;
      classes.push({ id, start, title, coach, places, cancelled: past && rnd() < .02 });
      const n = Math.min(places, Math.round(places * ((past ? .3 : .1) + rnd() * (at > '17' || at < '08' ? .65 : .4))));
      const names = [...NAMES].sort(() => rnd() - .5).slice(0, n);
      for (const name of names) {
        const state = rnd() < .07 ? 'cancelled' : 'booked', packable = !['Pilates', "Coach's Choice", 'WAI Weekend Bootcamp'].includes(title), k = rnd();
        const pay = !past ? packable && k < .5 ? 'pack' : 'unpaid' : packable && k < .5 ? 'pack' : k < .95 ? 'paid' : 'unpaid', pack = pick(PACKS);
        const byCoach = pay === 'paid' && coach !== 'Head coach' && k > .75;
        bookings.push({ id: `00000000-0000-4000-8000-${String(bookings.length).padStart(12, '0')}`, byCoach, classId: id, name, people: 1, state, came: past ? rnd() < .92 : null, pay, value: pay === 'pack' ? pack[1] / pack[2] : pay === 'paid' ? price : 0 });
        if (pay === 'paid' && state === 'booked') money.push({ date, kind: byCoach ? 'coach' : 'dropin', item: title, who: name, amount: price, how: byCoach ? 'Collected by coach (Cash)' : 'At the studio' });
      }
    }
    if (wd && date <= now.slice(0, 10) && rnd() < .4) { const p = pick(PACKS); money.push({ date, kind: 'pack', item: p[0], who: pick(NAMES), amount: p[1], how: 'At the studio' }); }
  }
  const visits = days.map(date => { const v = 14 + Math.floor(rnd() * 30), g = Math.floor(v * .4), w = Math.floor(v * .25); return { date, visits: v, from: { Google: g, WhatsApp: w, Instagram: Math.floor(v * .1), Direct: v - g - w - Math.floor(v * .1) }, country: { MU: Math.floor(v * .7), FR: Math.floor(v * .15), GB: v - Math.floor(v * .7) - Math.floor(v * .15) }, book: { 'x-wai-z': Math.floor(v * .12), 'wai-cyclone': Math.floor(v * .09), pilates: Math.floor(v * .05) } }; });
  const m = from.slice(0, 7), e = (n, x) => ({ key: `${m}/00000000-0000-4000-8000-00000000000${n}`, at: `${m}-16T09:00:00.000Z`, ...x });
  const ledger = [e(1, { kind: 'walkin', coach: 'coach-b', name: 'Coach B', date: m + '-12', what: 'Private session', client: 'Marie Example', amount: 1500, how: 'Cash', by: 'Coach B' }), e(2, { kind: 'settle', coach: 'coach-a', name: 'Coach A', amount: 3000, how: 'Bank transfer', by: 'Example owner' })];
  return { classes, bookings, money, visits, now, ledger };
}

export const sampleMonths = months => { const all = months.map(m => sampleMonth(...m)); return { classes: all.flatMap(m => m.classes), bookings: all.flatMap(m => m.bookings) }; };

// Made-up classes and timetable suggestions for test copies of the website
export function sampleSuggestions(today) {
  const day = n => new Date(Date.parse(today) + n * 864e5), iso = d => d.toISOString().slice(0, 10), classes = [];
  for (let n = 1; n < 60; n++) {
    const wd = day(n).getUTCDay(); if (!wd) continue;
    for (const [at, name, , , coach] of wd === 6 ? [['10:00', 'WAI Weekend Bootcamp', 12, 950, 'Coach A']] : WEEK) {
      const start = `${iso(day(n))}T${at}`;
      classes.push({ id: start, series: `${wd}${at}`, every: 1, start, end: new Date(Date.parse(start + 'Z') + 36e5).toISOString().slice(0, 16), name, space: 'WAI Platform', coach, booked: n < 8 && at > '17' ? 3 : 0 });
    }
  }
  const free = classes.find(c => c.start > iso(day(20)) && c.start.endsWith('07:45')), full = classes.find(c => c.booked), about = c => ({ classId: c.id, start: c.start, title: c.name, every: 1 });
  const base = { by: 'demo', name: 'Example coach', at: day(-1).toISOString(), why: '' };
  return { classes, list: [
    { ...base, id: 'demo-1', status: 'waiting', kind: 'move', scope: 'on', ...about(free), toDate: free.start.slice(0, 10), toTime: '08:00', why: 'Clients ask for a later start.' },
    { ...base, id: 'demo-2', status: 'waiting', kind: 'cancel', scope: 'once', ...about(full), late: true },
    { ...base, id: 'demo-3', status: 'approved', hand: 'other', kind: 'other', start: iso(day(30)), what: 'Add a second WAIned Down on Friday evenings.', answeredBy: 'Example manager', answeredAt: day(0).toISOString(), note: '' },
    { ...base, id: 'demo-4', status: 'declined', kind: 'cancel', scope: 'once', ...about(free), answeredBy: 'Example manager', answeredAt: day(0).toISOString(), note: 'This is our fullest day.' },
  ] };
}

// Made-up clients for test copies of the website. Dates are counted from today, so that the follow-up list has something to show
const from = n => new Date(Date.now() + 4 * 3600e3 + n * 864e5).toISOString().slice(0, 10);
const pack = (name, bought, until, left, of, open = true, paid = true) => ({ id: 'demo-pack' + left, price: (PACKS.find(p => p[0] === name) || [])[1], name, bought: from(bought), until: from(until), open, paid, left, of });
const PEOPLE = [
  ['Aisha Example', 'aisha@example.com', '+23050000001', -70, -1, '25 to 34', 'Woman', 'WAI Cyclone', 'Evening (after 17:30)', [pack('10-class pack', -20, 40, 7, 10), pack('10-class pack', -69, -9, 0, 10, false)],
    [['WAI Cyclone', 3, '09:00', 'unpaid', null, 'coach-a'], ['X WAI Z', 1, '07:45', 'pack', null, 'head'], ['Pilates', -4, '09:00', 'unpaid', true, 'coach-a'], ['WAI Cyclone', -6, '09:00', 'pack', true, 'head'], ['WAIned Down', -9, '17:45', 'pack', false, 'coach-a']]],
  ['Ben Example', 'ben@example.com', '', -40, -30, '35 to 44', 'Man', 'X WAI Z', 'Early morning (before 07:45)', [], [['X WAI Z', -24, '07:45', 'paid', true, 'head']]],
  ['Chloé Example', 'chloe@example.com', '+23050000003', -50, -2, '45 to 54', 'Woman', 'Pilates', 'Saturday', [pack('20-class pack', -10, 80, 18, 20, true, false)], [['WAI Weekend Bootcamp', 5, '10:00', 'unpaid', null, 'coach-a'], ['X WAI Z', -3, '07:45', 'pack', true, 'head']]],
  ['Dev Example', 'dev@example.com', '50000004', -55, -5, '18 to 24', 'Prefer not to say', 'Functional fitness (coach’s choice)', 'Any time', [pack('10-class pack', -52, 8, 2, 10)], [['WAIned Down', 2, '17:45', 'pack', null, 'coach-a'], ['WAIned Down', -5, '17:45', 'pack', true, 'coach-a']]],
  ['Elena Example', 'elena@example.com', '', -3, -3, '', '', '', '', [], []],
  ['Eva Example', 'eva@example.com', '+23050000006', -6, -1, '', '', '', '', [], [['X WAI Z', 4, '07:45', 'unpaid', null, 'head']], 'team'],
  ['Farid Example', 'farid@example.com', '+23050000007', null, null, '', '', '', '', [], [['WAI Cyclone', 3, '09:00', 'unpaid', null, 'coach-a']], 'guest'],
];
const theirs = (i, who) => (PEOPLE[i]?.[10] || []).filter(c => who.all || c[5] === who.coach).map(([title, n, at, pay, came], k) => ({ id: `demo-${i}-${k}`, title, start: from(n) + 'T' + at, held: n < 0, pay, came }));
export const sampleClasses = (id, who) => theirs(+id.replace('demo-', ''), who);
export const sampleClients = who => PEOPLE.map(([name, email, phone, joined, seen, age, gender, training, time, packs, , kind], i) => ({ id: 'demo-' + i, name, email, phone, joined: joined === null ? '' : from(joined), seen: seen === null ? '' : from(seen), blocked: false, team: kind === 'team', guest: kind === 'guest', age, gender, training, time, packs, recent: summary(theirs(i, who).map(c => ({ ...c, contact: 'x' }))).x || { next: '', last: '', owed: 0 } }))
  .filter((c, i) => who.all || theirs(i, who).length);

// Made-up accounts for the page where the team is approved. team-3 is the one who looks when the test copy is opened as head coach
export const sampleAccess = () => {
  const log = (n, what, role) => ({ at: from(n) + 'T08:00:00.000Z', what, role, ...(what !== 'asked' && { by: 'Example owner' }) }), one = (id, name, verified, status, asked, n, role) => ({ id, name, email: name.split(' ')[0].toLowerCase() + '@example.com', verified, status, asked, role, at: from(n) + 'T08:00:00.000Z', joined: from(n), log: [log(n, 'asked', asked), ...(role ? [log(n + 1, 'approved', role)] : [])], ...(role && { answeredAt: from(n + 1) + 'T08:00:00.000Z', answeredBy: 'Example owner' }) });
  return { coaches: [{ name: 'Coach A', role: 'coach-coach-a' }, { name: 'Coach B', role: 'coach-coach-b' }], owners: [{ id: 'demo', name: 'Example owner', role: 'manager' }],
    list: [one('ask-1', 'Marc Example', true, 'waiting', 'head-coach', 0), one('ask-2', 'Lina Example', false, 'waiting', 'coach', -1), one('team-1', 'Eva Example', true, 'approved', 'manager', -6, 'manager'), one('team-3', 'Ivan Example', true, 'approved', 'head-coach', -6, 'head-coach'), one('team-2', 'Tom Example', true, 'approved', 'coach', -5, 'coach-coach-b')],
    others: PEOPLE.slice(0, 3).map(([name, email, , joined], i) => ({ id: 'demo-' + i, name, email, verified: true, joined: from(joined) })) };
};

// Packs on sale, an amount to pay and a record of payments, for test copies of the website
export const samplePay = q => q.has('plans') ? { plans: PACKS.map(([name, price, n]) => ({ id: 'demo-' + n, name, about: `${n} classes`, price })) }
  : q.has('class') ? { item: 'WAI Cyclone', start: from(-4) + 'T09:00', amount: 750, coach: 'Coach A' }
  : { log: [
    { at: from(0) + 'T06:10:00.000Z', by: 'Example owner', what: 'pack', client: 'Chloé Example', item: '20-class pack', amount: 11000, paid: false, how: '', state: 'done' },
    { at: from(-1) + 'T13:40:00.000Z', by: 'Ivan Example', what: 'class', client: 'Ben Example', item: 'X WAI Z, ' + from(-1) + ' 07:45', amount: 750, paid: true, how: 'MCB Juice', state: 'done' }] };
