// Temporary: does the saved Wix key let the reports read each part of Wix? Shows answers codes and the number of classes only.
import { writeFileSync } from 'node:fs';
import { monthFromWix } from '../lib/wixmonth.mjs';
export const onBuild = async ({ utils }) => {
  const seen = {}, key = process.env.WIX_API_KEY; let end = 'no key';
  if (key) try {
    const m = await monthFromWix(async (method, path, body) => {
      const r = await fetch('https://www.wixapis.com' + path, { method, headers: { authorization: key, 'wix-site-id': process.env.WIX_SITE_ID || '7a80d406-da5f-4533-9239-e8d708a1b1f8', 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
      seen[path] = r.status;
      return r.ok ? r.json() : {};
    }, '2027-01-01', '2027-02-01');
    end = `classes ${m.classes.length}, bookings all matched to a class ${m.bookings.length > 0 && m.bookings.filter(b => b.state === 'booked').every(b => m.classes.some(c => c.id === b.classId))}`;
  } catch (e) { end = 'stopped: ' + e.name; }
  const n = 'keycheck-' + Object.entries(seen).map(([p, c]) => p.split('/')[1] + '_' + p.split('/').at(-1) + '_' + c).join('-') + '-' + end.replace(/[^a-z0-9]+/gi, '_') + '.html';
  writeFileSync(n, '<p>' + n);
  utils.status.show({ title: 'Key check', summary: `${end}; ${JSON.stringify(seen)}` });
};
