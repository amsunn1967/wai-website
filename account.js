// "My account" on the home page: sign in or create an account, then a client's own overview, next classes, packs and past classes, and for the team a button to the reports.
// Everything is read from Wix with the person's own login, so nobody can see anyone else's. Needs signin.js first.
{
const $ = s => document.querySelector(s), form = $('#signin'), my = $('#my'), msg = $('#signmsg');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const day = (d, year) => new Date(d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', ...(year && { year: 'numeric' }), timeZone: 'Indian/Mauritius' });
const hour = d => new Date(d).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Indian/Mauritius' });
const WA = 'https://wa.me/23059347110?text=';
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
  // The team creates an account here too, without the client questions. It has only client rights until WAI adds it to the team, whatever was chosen
  const team = !!who && who !== 'client', ask = $('#signup [data-about]'); ask.hidden = team; ask.querySelectorAll('input,select').forEach(x => { x.disabled = team; });
  $('#uptext').textContent = team ? `Create your ${WHO[who][0].replace(' sign-in', '')} account. Anamore will then confirm your access.` : 'Create your account. Use the email address you book with.';
  document.querySelectorAll('#account [data-who]').forEach(x => { x.hidden = x.dataset.who !== (signed ? panel : who); });
  document.querySelectorAll('#account [data-out]').forEach(x => { x.hidden = signed; });
};
const pick = p => { who = p; if (!signed) show('in'); msg.textContent = $('#forgotmsg').textContent = ''; screen(); };
$('#who').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; pick(b.dataset.p); $('#account').scrollIntoView(); $('#whoname').focus({ preventScroll: true }); });
$('#whoback').onclick = () => { const was = who; pick(''); $('#account').scrollIntoView(); $(`#who [data-p="${was}"]`).focus({ preventScroll: true }); };
// "My account" always opens on the four choices. From the booking window it is a client who wants to use a pack
document.addEventListener('click', e => { const a = e.target.closest?.('a[href="#account"]'); if (a && !signed) pick(a.closest('.bk') ? 'client' : ''); });

// "About you": the same questions when an account is created and in My details of a client's account. Saved on the person's own card in Wix, where the team sees them under Contacts.
// Each key is a field made in Wix. The team may read these answers, so never ask about health here
const ABOUT = [
  ['age', 'custom.age-group-dalojtasielmbzkrareagameo', 'Age group', ['Under 18', '18 to 24', '25 to 34', '35 to 44', '45 to 54', '55 to 64', '65 or over', 'Prefer not to say']],
  ['gender', 'custom.gender-okbngiwrcapbnakkdjnfqbmrafue', 'Gender', ['Woman', 'Man', 'Other', 'Prefer not to say']],
  ['training', 'custom.preferred-training-fmwwtwbfcyeelznt', 'Training you prefer', ['X WAI Z', 'WAI Cyclone', 'WAIned Down', 'WAI Weekend Bootcamp', 'Functional fitness (coach’s choice)', 'Pilates', 'Yoga', 'Stretching', 'Meditation', 'Personal training', 'Private group', 'Not sure yet']],
  ['time', 'custom.preferred-time-ftabugvrqjxslvynmcbg', 'Time you prefer', ['Early morning (before 07:45)', 'Morning (07:45 to 10:00)', 'Midday (10:00 to 14:00)', 'Afternoon (14:00 to 17:30)', 'Evening (after 17:30)', 'Saturday', 'Any time']],
];
document.querySelectorAll('[data-about]').forEach(x => { const must = x.closest('#signup') ? ' required' : '';
  x.innerHTML = '<label>Phone (optional)<input type="tel" name="phone" autocomplete="tel" pattern="[0-9+\\(\\) .\\-]{7,20}" title="Numbers only, for example +230 5123 4567"></label>'
  + ABOUT.map(([n, , label, list]) => `<label>${label}<select name="${n}"${must}><option value="">Choose…</option>${list.map(o => `<option>${o}</option>`).join('')}</select></label>`).join('')
  + '<small>The WAI team and the coaches of your classes can see this, to plan classes and to reach you. You can change it in My account at any time. Under 18? Please fill this in with a parent or guardian.</small>'; });
const about = $('#about'), aboutForm = about.querySelector('form'), aboutSay = aboutForm.querySelector('[role=status]');
let fresh = null, phones = []; // fresh: answers from "Create your account", kept until that person is signed in
const answers = f => Object.fromEntries(['phone', ...ABOUT.map(a => a[0])].map(n => [n, f[n].value.trim()]));
const saveAbout = async (id, a) => {
  const others = phones.slice(1), path = '/members/v1/members/' + id, list = a.phone ? [a.phone, ...others] : others;
  await waiCall('PATCH', path, { member: { contact: { ...(list.length && { phones: list }), customFields: Object.fromEntries(ABOUT.map(([n, key]) => [key, { value: a[n] }])) } } });
  if (!list.length && phones.length) await waiCall('DELETE', path + '/phones'); // Wix ignores an empty list
  phones = list;
};
let saved = {};
const gapNote = () => {
  const gap = ABOUT.some(([n]) => !saved[n]), go = $('#aboutgo');
  $('#aboutgap').textContent = gap ? '(please complete)' : '';
  if (!gap) go?.remove(); else if (!go && $('#mygo')) { $('#mygo').insertAdjacentHTML('beforeend', '<button type="button" class="btn g" id="aboutgo">Complete my details</button>'); $('#aboutgo').onclick = () => { about.open = true; about.scrollIntoView(); aboutForm.phone.focus({ preventScroll: true }); }; }
};
const fillAbout = a => {
  for (const n in a) { const el = aboutForm[n]; if (el.options && a[n] && ![...el.options].some(o => o.value === a[n])) el.add(new Option(a[n])); el.value = a[n]; }
  saved = a; gapNote();
};
const drawAbout = async (me, now) => {
  const mineNew = fresh?.email === me.email.toLowerCase() && fresh.a; fresh = null;
  if (!about.hidden && about.dataset.id === me.memberId && !mineNew) { gapNote(); return; } // don't wipe what someone is typing
  about.hidden = true; about.open = false; aboutSay.textContent = '';
  const { member } = await waiCall('GET', '/members/v1/members/my?fieldsets=FULL');
  if (now !== turn) { if (mineNew) fresh ||= { email: me.email.toLowerCase(), a: mineNew }; return; }
  const c = member.contact || {}; phones = c.phones || [];
  let a = { phone: phones[0] || '', ...Object.fromEntries(ABOUT.map(([n, key]) => [n, String(c.customFields?.[key]?.value ?? '')])) };
  if (mineNew) { const all = { ...mineNew, phone: mineNew.phone || a.phone };
    try { await saveAbout(me.memberId, all); a = all; } catch { a = all; about.open = true; aboutSay.textContent = 'Your account is ready, but these details were not saved. Please tap “Save my details”.'; } if (now !== turn) return; }
  fillAbout(a); about.dataset.id = me.memberId; about.hidden = false;
};
aboutForm.addEventListener('submit', async e => { e.preventDefault(); const a = answers(aboutForm), b = aboutForm.querySelector('button');
  b.disabled = true; b.textContent = 'Saving…'; aboutSay.textContent = '';
  try { await saveAbout(about.dataset.id, a); fillAbout(a); aboutSay.textContent = 'Saved. Thank you.'; } catch (x) { aboutSay.textContent = x.status === 401 ? 'Please sign out, sign in again and save once more.' : LATER; }
  b.disabled = false; b.textContent = 'Save my details'; });

const draw = async () => {
  const now = ++turn; let me;
  try { me = await waiLogin(); } catch { me = null; msg.textContent = 'No connection. Please try again.'; }
  if (now !== turn) return;
  my.hidden = !me; signed = !!me; panel = 'client'; if (me) show(''); else if (Object.values(forms).every(f => f.hidden)) show('in');
  screen();
  if (!me) { my.innerHTML = ''; about.hidden = true; aboutForm.reset(); return; }
  my.innerHTML = `<p style="font-size:18px;margin:0">Hello${me.name ? ' <b>' + esc(me.name) + '</b>' : ''}. You are signed in.</p><div class="btns" id="mygo"><a class="btn o" href="#timetable">Book a class</a></div>
<div id="mylists"><p role="status" style="margin-top:14px">Getting your classes…</p></div><button type="button" class="lk" id="signout">Sign out</button>`;
  $('#signout').onclick = () => { who = ''; waiSignOut(); };
  // My details is for clients only (Anamore), so it waits for the role. Someone who has just created an account under Client is always a client
  const details = () => drawAbout(me, now).catch(() => {}), isTeam = !!who && who !== 'client', isNew = !isTeam && fresh?.email === me.email.toLowerCase();
  if (isTeam) { about.hidden = true; fresh = null; }
  if (isNew) details();
  role(me).then(r => { if (now !== turn) return;
    if (!r) { if (!isNew && !isTeam) details(); if (isTeam) my.firstElementChild.insertAdjacentHTML('afterend', `<p role="status" style="margin-top:12px">Your account is ready. Anamore will confirm your access as ${esc(WHO[who][0].replace(' sign-in', ''))}. Until then you see the client view. <a href="${WA}${encodeURIComponent('Hello WAI, I have created my account. Please confirm my access as ' + WHO[who][0].replace(' sign-in', '') + '. My name is: ' + me.name)}">Tell WAI on WhatsApp</a></p>`); return; }
    about.hidden = true; panel = PANEL[r]; screen(); $('#mygo').insertAdjacentHTML('afterbegin', '<a class="btn m" href="/team/">Open the reports</a>'); 
    if (r === 'coach') $('#mygo .m').insertAdjacentHTML('afterend', '<a class="btn g" href="/team/#clients">My clients</a>');
    if (r !== 'coach') { $('#mygo .m').insertAdjacentHTML('afterend', `<a class="btn g" href="/team/#timetable" id="myplan">${r === 'manager' ? 'Timetable suggestions' : 'Suggest a timetable change'}</a>`);
      $('#myplan').insertAdjacentHTML('beforebegin', '<a class="btn g" href="/team/#clients">All clients</a>');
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
// The eye in a password box shows or hides what is typed. It hides again when the form is sent off successfully or changed for another one
const eye = (b, on) => { b.previousElementSibling.type = on ? 'text' : 'password'; b.setAttribute('aria-pressed', on); };
const hide = f => f.querySelectorAll('.eye').forEach(b => eye(b, false));
document.querySelectorAll('#account .eye').forEach(b => { b.onclick = () => eye(b, b.getAttribute('aria-pressed') === 'false'); b.closest('form').addEventListener('reset', e => hide(e.target)); });
const show = k => { for (const f in forms) { forms[f].hidden = f !== k; hide(forms[f]); } };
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
    const token = robot; robot = ''; fresh = { email: f.email.value.trim().toLowerCase(), a: who === 'client' ? answers(f) : null };
    try { await waiSignUp({ first: f.first.value.trim(), last: f.last.value.trim(), email: f.email.value.trim(), password: f.password.value, robot: token }); }
    catch (x) { if (x.code === '-19995') say('This email already has an account. Go back to sign in, or tap “Forgot your password?” there.'); if (/^-1997[01]$/.test(x.code)) say('Please tick “I’m not a robot” again.'); throw x; }
    finally { box?.then(id => grecaptcha.enterprise.reset(id)).catch(() => {}); }
  }); });
forms.code.addEventListener('submit', e => { e.preventDefault(); busy(forms.code, 'Checking…', () => waiCode(forms.code.code.value.trim()).catch(x => { if (!ERR(x) && x.status >= 400 && x.status < 500 && x.status !== 429) say('This code is not right, or it is too old. Check the newest email from WAI.'); throw x; })); });
// "Forgot your password?": Wix sends the email. The button then rests for a minute, because each new email makes people unsure which one to use
$('#forgot').addEventListener('click', async e => {
  const b = e.currentTarget, m = $('#forgotmsg'), email = form.email.value.trim();
  msg.textContent = '';
  if (!email || !form.email.checkValidity()) { m.textContent = 'First type your email address in the box above. Then tap “Forgot your password?” again.'; form.email.focus(); return; }
  if (b.disabled) return;
  b.disabled = true; m.textContent = 'Sending the email…';
  try { await waiNewPassword(email); } catch (x) { if (!(x.status >= 400 && x.status < 500 && x.status !== 429)) { m.textContent = LATER; b.disabled = false; return; } }
  m.textContent = `Now open your email (${email}). Look for “Reset your password” from Wix.com, in spam too, and use the newest one. Nothing after 5 minutes? This address may not have an account yet.`;
  b.textContent = 'Email requested'; setTimeout(() => { b.disabled = false; b.textContent = 'Forgot your password?'; }, 60000);
});
addEventListener('wai-login', draw);
addEventListener('storage', e => { if (e.key === 'wai-login') draw(); });
draw();
}
