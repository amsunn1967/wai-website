// "My account" on the home page: after sign-in, a client's own classes and packs, and for the team a button to the reports.
// Everything is read from Wix with the person's own login, so nobody can see anyone else's. Needs signin.js first.
{
const $ = s => document.querySelector(s), form = $('#signin'), my = $('#my'), msg = $('#signmsg');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const day = d => new Date(d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Indian/Mauritius' });
const hour = d => new Date(d).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Indian/Mauritius' });
const WA = 'https://wa.me/23059347110?text=';
let turn = 0; // only the newest answer is shown

const classes = async () => (await waiCall('POST', '/_api/bookings-reader/v2/extended-bookings/query', { withBookingAllowedActions: true,
  query: { filter: { $and: [{ status: 'CONFIRMED' }, { startDate: { $gte: new Date().toISOString() } }] }, sort: [{ fieldName: 'startDate', order: 'ASC' }], paging: { limit: 50 } } })).extendedBookings || [];
const packs = async () => {
  const [b, o] = await Promise.all([waiCall('POST', '/benefit-programs/v1/balances/query', { query: {} }), waiCall('GET', '/pricing-plans/v2/member/orders')]);
  return (b.balances || []).filter(x => x.poolInfo?.status === 'ACTIVE').map(x => { const p = (o.orders || []).find(y => y.id === x.poolInfo.externalProgramId); return p && p.status === 'ACTIVE' && { name: p.planName, left: +x.amount.available, of: +x.poolInfo.creditAmount, end: p.endDate }; }).filter(Boolean);
};
const role = async me => { const m = new Date(Date.now() + 4 * 3600e3).toISOString().slice(0, 7), r = await fetch('/api/team?only=role&month=' + m, { headers: { authorization: me.token } }); return r.ok ? (await r.json()).role : null; };
const PANEL = { manager: 'manager', 'head-coach': 'head', coach: 'coach' };

const draw = async () => {
  const mine = ++turn; let me;
  try { me = await waiLogin(); } catch { me = null; msg.textContent = 'No connection. Please try again.'; }
  if (mine !== turn) return;
  form.hidden = !!me; my.hidden = !me;
  if (!me) { my.innerHTML = ''; return; }
  my.innerHTML = `<p style="font-size:18px;margin:0">Hello${me.name ? ' <b>' + esc(me.name) + '</b>' : ''}. You are signed in.</p><div class="btns" id="mygo"><a class="btn o" href="#timetable">Book a class</a></div>
<div id="mylists"><p role="status" style="margin-top:14px">Getting your classes…</p></div><button type="button" class="lk" id="signout">Sign out</button>`;
  $('#signout').onclick = () => waiSignOut();
  role(me).then(r => { if (mine !== turn || !r) return; $('#mygo').insertAdjacentHTML('afterbegin', '<a class="btn m" href="/team/">Open the reports</a>'); $(`#who [data-p="${PANEL[r]}"]`)?.click(); $('#helpfor').open = true; }).catch(() => {});
  const [c, p] = await Promise.allSettled([classes(), packs()]);
  if (mine !== turn) return;
  if ([c, p].some(x => x.reason?.status === 401)) { msg.textContent = 'Please sign in again.'; return waiSignOut(); }
  const oops = what => `<p role="status">We could not get your ${what} just now. Please try again in a minute.</p>`;
  $('#mylists').innerHTML = '<h3>My classes</h3>' + (c.status === 'rejected' ? oops('classes') : c.value.length ? '<ul>' + c.value.map(({ booking: b, allowedActions: a }) => {
    const s = b.bookedEntity, pack = b.selectedPaymentOption === 'MEMBERSHIP', paid = b.paymentStatus === 'PAID';
    return `<li data-id="${esc(b.id)}" data-rev="${esc(b.revision)}"${pack ? ' data-pack' : ''}><span><b>${esc(s.title)}</b><small>${day(b.startDate)}, ${hour(b.startDate)}. ${pack ? 'From your pack' : paid ? 'Paid' : 'Pay at the studio'}</small></span>${a?.cancel ? '<button type="button" class="lk" data-cancel>Cancel</button>' : '<small>To change this class, message us on WhatsApp</small>'}</li>`; }).join('') + '</ul>'
    : '<p>No classes booked yet. A class you booked without signing in is not shown here, but it is still booked.</p>')
  + '<h3>My packs</h3>' + (p.status === 'rejected' ? oops('packs') : p.value.length ? '<ul>' + p.value.map(x => `<li><span><b>${esc(x.name)}</b><small>${x.end ? 'Use it by ' + day(x.end) : ''}</small></span><b>${x.left} of ${x.of} left</b></li>`).join('') + '</ul>'
    : `<p>No pack at the moment. <a href="${WA}${encodeURIComponent('Hello WAI, I would like to buy a class pack. My name is: ' + me.name + '\nPack (10, 20 or 30 classes): ')}">Ask for a pack on WhatsApp</a></p>`);
};

// Cancel asks once more, in the same place. withRefund gives the class back to the pack: without it, the class is lost
my.addEventListener('click', async e => {
  const b = e.target.closest('[data-cancel]'); if (!b) return;
  if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Tap again to cancel this class'; setTimeout(() => { if (b.isConnected && !b.disabled) { delete b.dataset.sure; b.textContent = 'Cancel'; } }, 6000); return; }
  const li = b.closest('li'); b.disabled = true; b.textContent = 'Cancelling…';
  try {
    await waiCall('POST', `/_api/bookings-service/v2/bookings/${li.dataset.id}/cancel`, { revision: li.dataset.rev, participantNotification: { notifyParticipants: true }, flowControlSettings: { withRefund: 'pack' in li.dataset } });
    li.innerHTML = `<span role="status">Cancelled.${'pack' in li.dataset ? ' The class goes back to your pack.' : ''}</span>`;
    if ('pack' in li.dataset) setTimeout(draw, 10000); // Wix needs a few seconds to give the class back
  } catch { li.insertAdjacentHTML('beforeend', `<p role="status">This class could not be cancelled here. <a href="${WA}${encodeURIComponent('Hello WAI, I need to cancel a class. My name is: ')}">Message us on WhatsApp</a></p>`); b.remove(); }
});

form.addEventListener('submit', async e => {
  e.preventDefault(); const b = form.querySelector('button.btn'); b.disabled = true; b.textContent = 'Signing in…'; msg.textContent = '';
  try { await waiSignIn(form.email.value.trim(), form.password.value); form.password.value = ''; }
  catch (x) { msg.textContent = x.code === 'REQUIRE_OWNER_APPROVAL' ? 'WAI still has to approve your account.' : x.status >= 400 && x.status < 500 && x.status !== 429 ? 'This email and password don’t match. Check them, or tap “Forgot your password?”. If you signed up with Google or Facebook, set a password there first.' : 'Signing in did not work just now. Please try again in a minute.'; }
  b.disabled = false; b.textContent = 'Sign in';
});
$('#forgot').addEventListener('click', async () => {
  if (!form.email.reportValidity()) return;
  try { await waiNewPassword(form.email.value.trim()); } catch (x) { if (!(x.status >= 400 && x.status < 500)) { msg.textContent = 'That did not work just now. Please try again in a minute.'; return; } }
  msg.textContent = 'If this email has an account, a message to set a new password is on its way. Look in spam too.';
});
addEventListener('wai-login', draw);
addEventListener('storage', e => { if (e.key === 'wai-login') draw(); });
draw();
}
