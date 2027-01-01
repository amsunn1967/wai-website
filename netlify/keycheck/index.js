import { writeFileSync } from 'node:fs';
import { keyCall } from '../lib/timetable.mjs';
// Temporary: may the saved Wix key write down who came? Uses a cancelled test booking and shows answer codes only.
export const onBuild = async () => {
  let seen; try { const r = await keyCall('POST', '/bookings/v2/attendance/set', { attendance: { bookingId: 'c2e9b06e-405b-4ea5-b1b1-6626773767eb', status: 'NOT_ATTENDED', numberOfAttendees: 1 } }); seen = r.attendance?.status || 'empty'; } catch (e) { seen = 'x' + (e.status || e.name); }
  writeFileSync('keycheck-came_' + seen + '.html', '<p>ok ' + Date.now());
};
