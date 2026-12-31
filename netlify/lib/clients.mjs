// Everyone with a WAI account who is not in the team, from Wix's member list. Read only. For the private Clients tab of /team/.
// Wix adds random letters to the end of the keys of its own fields (custom.age-group-abc...), so each one is found by how it starts.
const local = utc => utc ? new Date(+new Date(utc) + 4 * 3600e3).toISOString().slice(0, 10) : ''; // the date in Mauritius
const FIELDS = { age: 'custom.age-group', gender: 'custom.gender', training: 'custom.preferred-training', time: 'custom.preferred-time' };

export async function clientsFromWix(call, team = {}) {
  const members = new Map();
  for (let offset = 0; ; offset += 100) {
    const r = await call('POST', '/members/v1/members/query', { fieldsets: ['FULL'], query: { paging: { limit: 100, offset }, sorting: [{ fieldName: 'createdDate', order: 'DESC' }] } });
    for (const m of r.members || []) members.set(m.id, m); // someone who joins while we read moves the pages along, so the same person can come twice
    if (!r.members?.length || offset + 100 >= (r.metadata?.total ?? 0)) break;
  }
  return [...members.values()].filter(m => !Object.hasOwn(team, m.id)).map(m => {
    const c = m.contact || {}, own = Object.entries(c.customFields || {});
    const about = Object.fromEntries(Object.entries(FIELDS).map(([n, start]) => [n, String(own.find(([k]) => k === start || k.startsWith(start + '-'))?.[1]?.value ?? '')]));
    return { name: [c.firstName, c.lastName].filter(Boolean).join(' ').trim() || m.profile?.nickname || '', email: m.loginEmail || '', phone: c.phones?.[0] || '', joined: local(m.createdDate), seen: local(m.lastLoginDate), blocked: m.status === 'BLOCKED', ...about };
  });
}
