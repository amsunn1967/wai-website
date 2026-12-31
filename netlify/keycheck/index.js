import { writeFileSync } from 'node:fs';
// Temporary: may the saved Wix key read the member list? Shows the answer code only.
export const onBuild = async ({ utils }) => {
  const key = process.env.WIX_API_KEY;
  const r = key && await fetch('https://www.wixapis.com/members/v1/members/query', { method: 'POST', headers: { authorization: key, 'wix-site-id': process.env.WIX_SITE_ID || '7a80d406-da5f-4533-9239-e8d708a1b1f8', 'content-type': 'application/json' }, body: JSON.stringify({ fieldsets: ['FULL'], query: { paging: { limit: 1 } } }) });
  const n = r ? 'members_' + r.status : 'nokey'; writeFileSync('keycheck-' + n + '.html', '<p>' + n);
  utils.status.show({ title: 'Key check', summary: n });
};
