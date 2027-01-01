import { writeFileSync } from 'node:fs';
import * as P from '../lib/pay.mjs';
import { keyCall } from '../lib/timetable.mjs';
// Temporary: may the saved Wix key sell a pack and write down a payment? Uses a made-up client and shows answer codes only.
const M = 'ba612315-2dae-4aba-90b7-0a6991f0af60', B = 'c2e9b06e-405b-4ea5-b1b1-6626773767eb';
export const onBuild = async () => {
  const seen = {}, go = async (n, f) => { try { seen[n] = await f(); } catch (e) { seen[n] = 'x' + (e.status || e.code || e.name); } };
  let l = [], o, w; const wait = s => new Promise(r => setTimeout(r, s * 1000));
  await go('plans', async () => (l = await P.plans(keyCall)).map(p => p.price).join('.'));
  await go('recent', async () => (await P.recentPack(keyCall, M)) ? 'yes' : 'no');
  await go('sell', async () => (o = await P.sell(keyCall, M, l[0], false)) ? 'ok' : 'none');
  await wait(6);
  await go('owedpack', async () => (await P.owedPack(keyCall, o.id)).amount);
  await go('paypack', async () => { await P.payPack(keyCall, o.id); return 'ok'; });
  await go('paypack2', async () => { await P.payPack(keyCall, o.id); return 'ok'; });
  await go('owedclass', async () => (w = await P.owedClass(keyCall, B)).amount);
  await go('payclass', async () => { await P.payClass(keyCall, B, w, 'cash'); return 'ok'; });
  await wait(4);
  await go('payclass2', async () => (await P.owedClass(keyCall, B)).amount);
  writeFileSync('keycheck-' + Object.entries(seen).map(([k, v]) => k + '_' + v).join('-') + '.html', '<p>ok');
};
