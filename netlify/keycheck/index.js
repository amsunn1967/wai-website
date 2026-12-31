import { writeFileSync } from 'node:fs';
// Temporary: which lists may the saved Wix key read? Shows answer codes only.
export const onBuild = async () => {
  const key = process.env.WIX_API_KEY, seen = {};
  const go = async (n, method, path, body) => { const r = await fetch('https://www.wixapis.com' + path, { method, headers: { authorization: key, 'wix-site-id': process.env.WIX_SITE_ID || '7a80d406-da5f-4533-9239-e8d708a1b1f8', 'content-type': 'application/json' }, body: body && JSON.stringify(body) }); seen[n] = r.status; };
  await go('members', 'POST', '/members/v1/members/query', { fieldsets: ['FULL'], query: { paging: { limit: 1 } } });
  await go('balances', 'POST', '/benefit-programs/v1/balances/query', { query: { cursorPaging: { limit: 1 } } });
  await go('packs', 'GET', '/pricing-plans/v2/orders?limit=1');
  await go('bookings', 'POST', '/bookings/bookings-reader/v2/extended-bookings/query', { query: { paging: { limit: 1 } } });
  const n = 'keycheck-' + Object.entries(seen).map(([k, v]) => k + '_' + v).join('-') + '.html'; writeFileSync(n, '<p>' + n);
};
