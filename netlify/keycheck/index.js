import { writeFileSync } from 'node:fs';
import { getStore } from '@netlify/blobs';
// Temporary: where does the newest request stand, and do careful writes work? Shows states only, never a name or email.
export const onBuild = async () => {
  const seen = {}, go = async (n, f) => { try { seen[n] = await f(); } catch (e) { seen[n] = 'x' + String(e.message).slice(0, 60); } };
  await go('state', async () => { const s = getStore({ name: 'team-access', consistency: 'strong' }), l = (await s.list()).blobs; return (await Promise.all(l.map(async b => { const g = await s.getWithMetadata(b.key, { type: 'json' }), r = g.data; return [b.key.slice(0, 4), r.status, r.asked, r.role || 'norole', ...r.log.map(x => x.what), g.etag === b.etag ? 'sameetag' : 'otheretag', g.etag.startsWith('W/') ? 'weak' : 'strong'].join('.'); }))).join('_'); });
  await go('small', () => probe(20)); await go('big', () => probe(400)); await go('huge', () => probe(3000));
  const n = 'keycheck-' + Object.entries(seen).map(([k, v]) => k + '_' + v).join('-').replace(/[^\w.-]/g, '') + '.html'; writeFileSync(n, '<!DOCTYPE html><title>check</title><p>' + Date.now());
};
// on a store of its own, emptied again
const probe = async size => { const s = getStore({ name: 'write-check', consistency: 'strong' }), k = 'k' + size, v = { t: 'abc '.repeat(size / 4) }; const a = (await s.setJSON(k, v, { onlyIfNew: true })).modified, g = await s.getWithMetadata(k, { type: 'json' }), b = (await s.setJSON(k, { ...v, n: 1 }, { onlyIfMatch: g.etag })).modified; await s.delete(k); return [a ? 'new' : 'notnew', g.etag.startsWith('W/') ? 'weak' : 'strong', b ? 'saved' : 'refused'].join('.'); };
