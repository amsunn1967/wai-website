import { writeFileSync } from 'node:fs';
import { clientsFromWix, packsFromWix, recentFromWix, classesFromWix, coachFromWix } from '../lib/clients.mjs';
import { keyCall } from '../lib/timetable.mjs';
// Temporary: does the client view work with the saved Wix key? Shows answer codes and counts only, never a name.
export const onBuild = async () => {
  const seen = {}, go = async (n, f) => { try { seen[n] = await f(); } catch (e) { seen[n] = 'x' + (e.status || e.name); } };
  let l = [], id;
  await go('clients', async () => (l = await clientsFromWix(keyCall)).length);
  await go('packclients', async () => Object.keys(await packsFromWix(keyCall)).length);
  await go('balances', async () => (await keyCall('POST', '/benefit-programs/v1/balances/query', { query: { cursorPaging: { limit: 100 } } })).balances.length);
  await go('booked', async () => Object.keys(await recentFromWix(keyCall)).length);
  await go('coach', async () => (id = await coachFromWix(keyCall, 'sergii-kostianyi')) ? 'ok' : 'none');
  await go('coachclients', async () => Object.keys(await recentFromWix(keyCall, id)).length);
  await go('other', async () => Object.keys(await recentFromWix(keyCall, 'nobody')).length);
  await go('classes', async () => (await Promise.all(l.map(c => classesFromWix(keyCall, c.contact)))).map(x => x.length).join('.'));
  await go('coachclasses', async () => (await Promise.all(l.map(c => classesFromWix(keyCall, c.contact, id)))).map(x => x.length).join('.'));
  const n = 'keycheck-' + Object.entries(seen).map(([k, v]) => k + '_' + v).join('-') + '.html'; writeFileSync(n, '<p>ok');
};
