import { writeFileSync } from 'node:fs';
import { keyCall } from '../lib/timetable.mjs';
// Temporary: may the saved Wix key write down who came? Uses a cancelled test booking and shows answer codes only.
export const onBuild = async () => {
  let seen; try { const r = await keyCall('POST', '/bookings/v2/attendance/set', { attendance: { bookingId: '66bfbcb4-973a-4727-bba1-fd8816bfa22d', eventId: 'd36c3ead-96d2-47d5-8f29-ceede3cdaf80', status: 'NOT_ATTENDED', numberOfAttendees: 1 } }); seen = r.attendance?.status || 'empty'; } catch (e) { seen = 'x' + (e.status || e.name); }
  writeFileSync('keycheck-came_' + seen + '.html', '<p>ok ' + Date.now());
};
