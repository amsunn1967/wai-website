import { writeFileSync } from 'node:fs';
import { keyCall } from '../lib/timetable.mjs';
// Temporary: may the saved Wix key read from which pack a class was taken? Shows an answer code only.
export const onBuild = async () => {
  let seen; try { const r = await keyCall('POST', '/benefit-programs/v1/transactions/query', { query: { filter: { id: { $in: ['fee78f67-28c3-4250-828f-add946d8ed91'] } }, cursorPaging: { limit: 100 } } }), o = (await keyCall('GET', '/pricing-plans/v2/orders/' + r.transactions[0].pool.externalProgramId)).order; seen = 'ok_' + o.lastPaymentStatus; } catch (e) { seen = 'x' + (e.status || e.name); }
  writeFileSync('keycheck-pack_' + seen + '.html', '<p>ok ' + Date.now());
};
