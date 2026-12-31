// "My account" on the home page: sign in or create an account, then a client's own overview, next classes, packs and past classes, and for the team a button to the reports.
// Everything is read from Wix with the person's own login, so nobody can see anyone else's. Needs signin.js first.
{
const $ = s => document.querySelector(s), form = $('#signin'), my = $('#my'), msg = $('#signmsg');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const day = (d, year) => new Date(d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', ...(year && { year: 'numeric' }), timeZone: 'Indian/Mauritius' });
const hour = d => new Date(d).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Indian/Mauritius' });
const WA = 'https://wa.me/23059347110?text=';
const GONE = WA + encodeURIComponent('Hello WAI, please delete my personal information. My name is: \nThe email address I book with: ');
let turn = 0; // only the newest answer is shown

const mine = async (more, sort, limit, offset = 0, all) => { const r = await waiCall('POST', '/_api/bookings-reader/v2/extended-bookings/query', { withBookingAllowedActions: true,
  query: { filter: { $and: [{ status: 'CONFIRMED' }, more] }, sort: [{ fieldName: 'startDate', order: sort }], paging: { limit, offset } } }); return all ? { list: r.extendedBookings || [], more: !!r.pagingMetadata?.hasNext } : r.extendedBookings || []; };
const next = () => mine({ endDate: { $gte: new Date().toISOString() } }, 'ASC', 100);
const past = offset => mine({ endDate: { $lt: new Date().toISOString() } }, 'DESC', 10, offset, true);
const pastRow = ({ booking: b }) => `<li><span><b>${esc(b.bookedEntity.title)}</b><small>${day(b.startDate, true)}, ${hour(b.startDate)}</small></span></li>`;
const packs = async () => {
  const [b, o] = await Promise.all([waiCall('POST', '/benefit-programs/v1/balances/query', { query: {} }), waiCall('GET', '/pricing-plans/v2/member/orders')]);
  return (b.balances || []).filter(x => x.poolInfo?.status === 'ACTIVE').map(x => { const p = (o.orders || []).find(y => y.id === x.poolInfo.externalProgramId); return p && p.status === 'ACTIVE' && { name: p.planName, left: +x.amount.available, of: +x.poolInfo.creditAmount, end: p.endDate }; }).filter(Boolean);
};
const role = async me => { const m = new Date(Date.now() + 4 * 3600e3).toISOString().slice(0, 7), r = await fetch('/api/team?only=role&month=' + m, { headers: { authorization: me.token } }); if (r.status === 403) return null; if (!r.ok) throw new Error('role ' + r.status); return (await r.json()).role; };
const PANEL = { manager: 'manager', 'head-coach': 'head', coach: 'coach' };

// Four choices, each with its own sign-in screen. Behind them is the same WAI account: what someone may see depends on the account, never on the choice
const WHO = {
  client: ['Client sign-in', 'See your classes and packs, or cancel a class.'],
  coach: ['Coach sign-in', 'See the reports on your own classes.'],
  head: ['Head coach sign-in', 'See the reports and suggest timetable changes.'],
  manager: ['Executive Team sign-in', 'See the reports and approve timetable changes.'],
};
let who = '', signed = false, panel = ''; // panel: the help shown to someone signed in
const screen = () => {
  $('#who').hidden = !!who || signed; $('#whobar').hidden = $('#signbox').hidden = !who || signed;
  if (who) [$('#whoname').textContent, $('#whotext').textContent] = WHO[who];
  $('#tosignup').hidden = who !== 'client'; $('#whonew').hidden = who === 'client';
  document.querySelectorAll('#account [data-who]').forEach(x => { x.hidden = x.dataset.who !== (signed ? panel : who); });
  document.querySelectorAll('#account [data-out]').forEach(x => { x.hidden = signed; });
};
const pick = p => { who = p; if (!signed) show('in'); msg.textContent = ''; screen(); };
$('#who').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; pick(b.dataset.p); $('#account').scrollIntoView(); $('#whoname').focus({ preventScroll: true }); });
$('#whoback').onclick = () => { const was = who; pick(''); $('#account').scrollIntoView(); $(`#who [data-p="${was}"]`).focus({ preventScroll: true }); };
// "My account" always opens on the four choices. From the booking window it is a client who wants to use a pack
document.addEventListener('click', e => { const a = e.target.closest?.('a[href="#account"]'); if (a && !signed) pick(a.closest('.bk') ? 'client' : ''); });

const draw = async () => {
  const now = ++turn; let me;
  try { me = await waiLogin(); } catch { me = null; msg.textContent = 'No connection. Please try again.'; }
  if (now !== turn) return;
  my.hidden = !me; signed = !!me; panel = 'client'; if (me) show(''); else if (Object.values(forms).every(f => f.hidden)) show('in');
  screen();
  if (!me) { my.innerHTML = ''; return; }
  my.innerHTML = `<p style="font-size:18px;margin:0">Hello${me.name ? ' <b>' + esc(me.name) + '</b>' : ''}. You are signed in.</p><div class="btns" id="mygo"><a class="btn o" href="#timetable">Book a class</a></div>
<div id="mylists"><p role="status" style="margin-top:14px">Getting your classes…</p></div><div class="dl"><button type="button" class="lk" id="signout">Sign out</button><button type="button" class="lk" id="goodbye">Delete my account</button></div>
<div id="sure" hidden><p style="margin-top:14px"><b>Delete your account for good?</b> You can no longer sign in, or use classes left in your packs. Please cancel your booked classes first. <a href="/delete-account">What is deleted</a></p>
<p role="status"></p><div class="btns"><button type="button" class="btn g" id="keep">Keep my account</button><button type="button" class="btn m" id="erase">Delete it</button></div></div>`;
  $('#signout').onclick = () => { who = ''; waiSignOut(); };
  $('#goodbye').onclick = () => { $('#sure').hidden = false; $('#keep').focus(); };
  $('#keep').onclick = () => { $('#sure').hidden = true; $('#goodbye').focus(); };
  // Google Play asks for this: whoever can create an account in the app can also delete it there
  $('#erase').onclick = async e => { const b = e.currentTarget; b.disabled = true; b.textContent = 'Deleting…';
    try { await waiCall('DELETE', '/members/v1/members/my'); } catch { b.disabled = false; b.textContent = 'Delete it'; $('#sure [role=status]').innerHTML = `Your account could not be deleted just now. Try again in a minute, or <a href="${GONE}">ask us on WhatsApp</a>.`; return; }
    who = 'client'; waiSignOut(); // the sign-in screen holds the message below
    msg.innerHTML = `Your account is deleted. To have your past bookings and contact details deleted too, <a href="${GONE}">ask us on WhatsApp</a>.`; };
  role(me).then(r => { if (now !== turn) return;
    if (!r) { if (who && who !== 'client') my.firstElementChild.insertAdjacentHTML('afterend', `<p role="status" style="margin-top:12px">This account is not in the WAI team yet, so you see the client view. <a href="${WA}${encodeURIComponent('Hello WAI, please add my account to the team. My name is: ')}">Ask WAI to add you</a></p>`); return; }
    panel = PANEL[r]; screen(); $('#mygo').insertAdjacentHTML('afterbegin', '<a class="btn m" href="/team/">Open the reports</a>'); 
    if (r !== 'coach') { $('#mygo .m').insertAdjacentHTML('afterend', `<a class="btn g" href="/team/#timetable" id="myplan">${r === 'manager' ? 'Timetable suggestions' : 'Suggest a timetable change'}</a>`);
      if (r === 'manager') fetch('/api/suggest?only=count', { headers: { authorization: me.token } }).then(x => x.json()).then(x => { if (now === turn && x.waiting) $('#myplan').textContent += ` (${x.waiting})`; }).catch(() => {}); } }).catch(() => {});
  const [c, p, o] = await Promise.allSettled([next(), packs(), past(0)]);
  if (now !== turn) return;
  if ([c, p, o].some(x => x.reason?.status === 401)) { who ||= panel; msg.textContent = 'Please sign in again.'; return waiSignOut(); }
  const oops = what => `<p role="status">We could not get your ${what} just now. Please try again in a minute.</p>`;
  const left = p.value?.reduce((n, x) => n + x.left, 0), first = c.value?.[0]?.booking;
  $('#mylists').innerHTML = `<div class="sum"><p><b>${c.value ? c.value.length : '–'}</b>${c.value?.length === 1 ? 'class' : 'classes'} booked</p><p><b>${left ?? '–'}</b>${left === 1 ? 'class' : 'classes'} left in my packs</p></div>`
  + (first ? `<p class="nx"><b>Next:</b> ${esc(first.bookedEntity.title)}, ${day(first.startDate)}, ${hour(first.startDate)}</p>` : '')
  + '<h3>Next classes</h3>' + (c.status === 'rejected' ? oops('classes') : c.value.length ? '<ul>' + c.value.map(({ booking: b, allowedActions: a }) => {
    const s = b.bookedEntity, pack = b.selectedPaymentOption === 'MEMBERSHIP', paid = b.paymentStatus === 'PAID';
    return `<li data-id="${esc(b.id)}" data-rev="${esc(b.revision)}"${pack ? ' data-pack' : ''}><span><b>${esc(s.title)}</b><small>${day(b.startDate)}, ${hour(b.startDate)}. ${pack ? 'From your pack' : paid ? 'Paid' : 'Pay at the studio'}</small></span>${a?.cancel ? '<button type="button" class="lk" data-cancel>Cancel</button>' : '<small>To change this class, message us on WhatsApp</small>'}</li>`; }).join('') + '</ul>'
    : '<p>No classes booked yet. A class you booked with another email address is not shown here, but it is still booked.</p>')
  + '<h3>My packs</h3>' + (p.status === 'rejected' ? oops('packs') : p.value.length ? '<ul>' + p.value.map(x => `<li><span><b>${esc(x.name)}</b><small>${x.end ? 'Use it by ' + day(x.end) : ''}</small></span><b>${x.left} of ${x.of} left</b></li>`).join('') + '</ul>'
    : `<p>No pack at the moment. <a href="${WA}${encodeURIComponent('Hello WAI, I would like to buy a class pack. My name is: ' + me.name + '\nPack (10, 20 or 30 classes): ')}">Ask for a pack on WhatsApp</a></p>`)
  + '<h3>Past classes</h3>' + (o.status === 'rejected' ? oops('past classes') : o.value.list.length ? '<ul id="past">' + o.value.list.map(pastRow).join('') + '</ul>' + (o.value.more ? '<button type="button" class="lk" id="older">Show older classes</button>' : '') : '<p>Your past classes will be listed here.</p>');
  const older = $('#older'); if (older) older.onclick = async () => {
    older.disabled = true;
    try { const r = await past($('#past').children.length); $('#past').insertAdjacentHTML('beforeend', r.list.map(pastRow).join('')); if (!r.more) return older.remove(); } catch { older.textContent = 'That did not work. Try again'; }
    older.disabled = false; };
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

const ERR = x => x.code === 'REQUIRE_OWNER_APPROVAL' ? 'WAI still has to approve your account.' : null;
const LATER = 'That did not work just now. Please try again in a minute.';
const forms = { in: form, up: $('#signup'), code: $('#signcode') };
const show = k => { for (const f in forms) forms[f].hidden = f !== k; };
const busy = async (f, text, work) => { const b = f.querySelector('button.btn'), was = b.textContent, say = f.querySelector('[role=status]'); b.disabled = true; b.textContent = text; say.textContent = '';
  try { await work(); f.reset(); } catch (x) { if (x.code === 'REQUIRE_EMAIL_VERIFICATION') { f.reset(); show('code'); forms.code.code.focus(); } else say.textContent = x.say || ERR(x) || LATER; }
  b.disabled = false; b.textContent = was; };
const say = text => { throw Object.assign(new Error(text), { say: text }); };

form.addEventListener('submit', e => { e.preventDefault(); busy(form, 'Signing in…', () => waiSignIn(form.email.value.trim(), form.password.value).catch(x => { if (!ERR(x) && x.status >= 400 && x.status < 500 && x.status !== 429) say('This email and password don’t match. Check them, or tap “Forgot your password?”. If you signed up with Google or Facebook, set a password there first.'); throw x; })); });

// Create an account without leaving the website. Wix asks for Google's "I'm not a robot" box here. It is loaded only when someone opens this form
let robot = '', box;
const loadRobot = () => box ||= new Promise((ok, no) => {
  window.waiRobot = () => ok(grecaptcha.enterprise.render('robot', { sitekey: '6Ld0J8IcAAAAANyrnxzrRlX1xrrdXsOmsepUYosy', size: forms.up.clientWidth < 304 ? 'compact' : 'normal', callback: t => { robot = t; }, 'expired-callback': () => { robot = ''; } })); // Wix's own public number, from its documentation
  const s = document.createElement('script'); s.src = 'https://www.google.com/recaptcha/enterprise.js?render=explicit&onload=waiRobot'; s.onerror = no; document.head.append(s);
}).catch(() => { box = null; $('#robot').innerHTML = `<p>The “I’m not a robot” check could not load. Try again in a minute, or <a href="${WA}${encodeURIComponent('Hello WAI, please help me create my account. My name is: ')}">ask us on WhatsApp</a>.</p>`; });
$('#tosignup').onclick = () => { show('up'); forms.up.email.value = form.email.value; loadRobot(); forms.up.first.focus(); };
$('#tosignin').onclick = $('#tosignin2').onclick = () => { show('in'); form.email.focus(); };
forms.up.addEventListener('submit', e => { e.preventDefault(); const f = forms.up;
  busy(f, 'Creating your account…', async () => {
    if (!robot) say('Please tick “I’m not a robot” first.');
    const token = robot; robot = '';
    try { await waiSignUp({ first: f.first.value.trim(), last: f.last.value.trim(), email: f.email.value.trim(), password: f.password.value, robot: token }); }
    catch (x) { if (x.code === '-19995') say('This email already has an account. Go back to sign in, or tap “Forgot your password?” there.'); if (/^-1997[01]$/.test(x.code)) say('Please tick “I’m not a robot” again.'); throw x; }
    finally { box?.then(id => grecaptcha.enterprise.reset(id)).catch(() => {}); }
  }); });
forms.code.addEventListener('submit', e => { e.preventDefault(); busy(forms.code, 'Checking…', () => waiCode(forms.code.code.value.trim()).catch(x => { if (!ERR(x) && x.status >= 400 && x.status < 500 && x.status !== 429) say('This code is not right, or it is too old. Check the newest email from WAI.'); throw x; })); });
$('#forgot').addEventListener('click', async () => {
  if (!form.email.reportValidity()) return;
  try { await waiNewPassword(form.email.value.trim()); } catch (x) { if (!(x.status >= 400 && x.status < 500)) { msg.textContent = 'That did not work just now. Please try again in a minute.'; return; } }
  msg.textContent = 'If this email has an account, a message to set a new password is on its way. Look in spam too.';
});
addEventListener('wai-login', draw);
addEventListener('storage', e => { if (e.key === 'wai-login') draw(); });
draw();
}
