// Visits to the website. Each one is an empty note whose name says it all: 2027-01-05/visit/Google/MU/<random>. Nothing to overwrite,
// so two visits at the same moment both count, and a month is read from the list of names alone.
import { getStore } from '@netlify/blobs';
export const addVisit = (day, kind, what, country = '') => getStore('visits').set([day, kind, what, country, crypto.randomUUID()].map(encodeURIComponent).join('/'), '1');
export const tally = keys => {
  const days = {};
  for (const k of keys) {
    const [date, kind, what, country] = k.split('/').map(decodeURIComponent), d = days[date] ||= { date, visits: 0, from: {}, country: {}, book: {} }, up = (o, x) => o[x] = (o[x] || 0) + 1;
    if (kind === 'book') up(d.book, what); else { d.visits++; up(d.from, what); up(d.country, country); }
  }
  return Object.values(days);
};
export const monthVisits = async month => tally((await getStore('visits').list({ prefix: month + '-' })).blobs.map(b => b.key));
