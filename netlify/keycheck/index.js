import { writeFileSync } from 'node:fs';
// Temporary: may the saved Wix key change classes? Asks for a class that does not exist, so nothing in Wix can change. Shows answer codes only.
export const onBuild = async ({ utils }) => {
  const key = process.env.WIX_API_KEY, seen = {}, id = 'a'.repeat(64);
  const go = async (name, method, path, body) => { const r = await fetch('https://www.wixapis.com' + path, { method, headers: { authorization: key || '', 'wix-site-id': '7a80d406-da5f-4533-9239-e8d708a1b1f8', 'content-type': 'application/json' }, body: JSON.stringify(body) }); const j = await r.json().catch(() => ({})); seen[name] = r.status + ' ' + (j.details?.applicationError?.code || j.message || '').slice(0, 60); };
  await go('cancel', 'POST', `/calendar/v3/events/${id}/cancel`, {});
  await go('split', 'POST', `/calendar/v3/events/${id}/split`, { splitLocalDate: '2027-06-07T00:00:00' });
  await go('update', 'PATCH', `/calendar/v3/events/${id}`, { event: { id, revision: '1', title: 'x' } });
  const n = 'keycheck-' + (key ? '' : 'nokey-') + Object.entries(seen).map(([k, v]) => k + '_' + v.replace(/[^a-z0-9]+/gi, '_')).join('-') + '.html'; writeFileSync(n, '<p>' + n);
  utils.status.show({ title: 'Key check', summary: (key ? '' : 'no key ') + JSON.stringify(seen) });
};
