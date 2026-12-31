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
        bookings.push({ classId: id, name, people: 1, state, came: past ? rnd() < .92 : null, pay, value: pay === 'pack' ? pack[1] / pack[2] : pay === 'paid' ? price : 0 });
        if (pay === 'paid' && state === 'booked') money.push({ date, kind: 'dropin', item: title, who: name, amount: price, how: 'At the studio' });
      }
    }
    if (wd && date <= now.slice(0, 10) && rnd() < .4) { const p = pick(PACKS); money.push({ date, kind: 'pack', item: p[0], who: pick(NAMES), amount: p[1], how: 'At the studio' }); }
  }
  const visits = days.map(date => { const v = 14 + Math.floor(rnd() * 30), g = Math.floor(v * .4), w = Math.floor(v * .25); return { date, visits: v, from: { Google: g, WhatsApp: w, Instagram: Math.floor(v * .1), Direct: v - g - w - Math.floor(v * .1) }, country: { MU: Math.floor(v * .7), FR: Math.floor(v * .15), GB: v - Math.floor(v * .7) - Math.floor(v * .15) }, book: { 'x-wai-z': Math.floor(v * .12), 'wai-cyclone': Math.floor(v * .09), pilates: Math.floor(v * .05) } }; });
  return { classes, bookings, money, visits, now };
}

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

// Made-up clients for test copies of the website
export const sampleClients = () => [
  ['Aisha Example', 'aisha@example.com', '+23050000001', '2027-01-22', '2027-01-24', '25 to 34', 'Woman', 'WAI Cyclone', 'Evening (after 17:30)'],
  ['Ben Example', 'ben@example.com', '', '2027-01-20', '2027-01-20', '35 to 44', 'Man', 'X WAI Z', 'Early morning (before 07:45)'],
  ['Chloé Example', 'chloe@example.com', '+23050000003', '2027-01-17', '2027-01-23', '45 to 54', 'Woman', 'Pilates', 'Saturday'],
  ['Dev Example', 'dev@example.com', '50000004', '2027-01-12', '2027-01-21', '18 to 24', 'Prefer not to say', 'Functional fitness (coach’s choice)', 'Any time'],
  ['Elena Example', 'elena@example.com', '', '2027-01-08', '2027-01-08', '', '', '', ''],
].map(([name, email, phone, joined, seen, age, gender, training, time]) => ({ name, email, phone, joined, seen, blocked: false, age, gender, training, time }));
