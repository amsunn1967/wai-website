// "My account" on the home page: sign in or create an account, then a client's own overview, next classes, packs and past classes, and for the team a button to the reports.
// Everything is read from Wix with the person's own login, so nobody can see anyone else's. Needs signin.js first.
{
const $ = s => document.querySelector(s), form = $('#signin'), my = $('#my'), msg = $('#signmsg');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const day = (d, year) => new Date(d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', ...(year && { year: 'numeric' }), timeZone: 'Indian/Mauritius' });
const hour = d => new Date(d).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Indian/Mauritius' });
const WA = 'https://wa.me/23059347110?text=';
const GONE = WA + encodeURIComponent('Hello WAI, please delete my personal information. My name is: \nThe email address I book with: ');
let turn = 0, drawn = 0; // only the newest answer is shown. drawn: when the lists were last asked for

const mine = async (more, sort, limit, offset = 0, all) => { const r = await waiCall('POST', '/_api/bookings-reader/v2/extended-bookings/query', { withBookingAllowedActions: true,
  query: { filter: { $and: [{ status: 'CONFIRMED' }, more] }, sort: [{ fieldName: 'startDate', order: sort }], paging: { limit, offset } } }); return all ? { list: r.extendedBookings || [], more: !!r.pagingMetadata?.hasNext } : r.extendedBookings || []; };
const next = () => mine({ endDate: { $gte: new Date().toISOString() } }, 'ASC', 100);
// Classes booked this month and this year so far, counted as on /team/: by the date of the class in Mauritius, without cancelled ones, the whole current month included
const counts = async () => {
  const now = new Date(Date.now() + 4 * 3600e3), y = now.getUTCFullYear(), m = now.getUTCMonth(), at = month => new Date(Date.UTC(y, month) - 4 * 3600e3).toISOString(), from = at(m);
  let year = 0, month = 0;
  for (let offset = 0, more = true; more; offset += 100) {
    const r = await mine({ $and: [{ startDate: { $gte: at(0) } }, { startDate: { $lt: at(m + 1) } }] }, 'ASC', 100, offset, true);
    year += r.list.length; month += r.list.filter(x => Date.parse(x.booking.startDate) >= Date.parse(from)).length; more = r.more && r.list.length > 0;
  }
  return { month, year, name: now.toLocaleDateString('en-GB', { month: 'long', timeZone: 'UTC' }), y };
};
const past = offset => mine({ endDate: { $lt: new Date().toISOString() } }, 'DESC', 10, offset, true);
// The same calendar choice as after booking (booking.js), for who did not use it then. The classes our calendar file knows, by their number in Wix
const SLUG = { '89bbb057-1e8e-4ee1-bcb6-9a86bfc3d054': 'x-wai-z', '21ca725b-c6b7-4873-85a6-4b5077b1e23d': 'wai-cyclone', '39c01455-8de0-4e9a-86d9-ab555e53b490': 'wained-down', '6271b4fd-8db3-4bf5-b519-3d3c41ad3ebc': 'wai-weekend-bootcamp', '591dc1d1-aa62-470f-8f5e-fc1409a78889': 'coach-s-choice', 'a0f732be-9a29-4490-b230-c069bc267f17': 'pilates', '1deb6cb2-d102-45aa-9d60-4c9e6ad3058c': 'stretching', '36a1511e-dc85-465b-850f-5ee18b9b23b2': 'meditation', '4f0f35b9-fc35-46c4-80f7-3df48d482221': 'yoga', 'b7a3cb00-6551-4876-98b7-2eb69fad66ba': 'personal-training', '618aa08a-8140-49a0-be1f-912d30ca3647': 'curated-on-demand-group-or-personal-training' };
const toCalendar = b => window.waiCalendar?.({ slug: SLUG[b.bookedEntity.slot?.serviceId], name: b.bookedEntity.title, start: new Date(Date.parse(b.startDate) + 4 * 3600e3).toISOString().slice(0, 16), mins: Math.round((Date.parse(b.endDate) - Date.parse(b.startDate)) / 6e4) }, 'lk') || '';
// A class that can't be cancelled online. Less than 24 hours before, it is charged: WAI does that by hand
const tell = b => `${WA}${encodeURIComponent(`Hello WAI, I can’t come to ${b.bookedEntity.title}, ${day(b.startDate)} at ${hour(b.startDate)}. My name is: `)}`;
const late = b => `<small class="late">${Date.parse(b.startDate) - Date.now() < 864e5 ? 'Less than 24 hours before class, you can’t cancel online. The class is still charged, or taken from your pack. Can’t come?' : 'To change this class,'} <a href="${esc(tell(b))}">${Date.parse(b.startDate) - Date.now() < 864e5 ? 'Tell' : 'tell'} us on WhatsApp, +230 5934 7110</a></small>`;
const pastRow = ({ booking: b }) => `<li><span><b>${esc(b.bookedEntity.title)}</b><small>${day(b.startDate, true)}, ${hour(b.startDate)}</small></span></li>`;
const packs = async () => {
  const [b, o] = await Promise.all([waiCall('POST', '/benefit-programs/v1/balances/query', { query: {} }), waiCall('GET', '/pricing-plans/v2/member/orders')]);
  return (b.balances || []).filter(x => x.poolInfo?.status === 'ACTIVE').map(x => { const p = (o.orders || []).find(y => y.id === x.poolInfo.externalProgramId); return p && p.status === 'ACTIVE' && { name: p.planName, left: +x.amount.available, of: +x.poolInfo.creditAmount, end: p.endDate }; }).filter(Boolean);
};
const role = async me => { const m = new Date(Date.now() + 4 * 3600e3).toISOString().slice(0, 7), r = await fetch('/api/team?only=role&month=' + m, { headers: { authorization: me.token } }); if (r.status === 403) return { asked: (await r.json()).asked }; if (!r.ok) throw new Error('role ' + r.status); return r.json(); };
const ASK = { coach: 'coach', head: 'head-coach', manager: 'manager' }, TITLE = { coach: 'Coach', 'head-coach': 'Head coach', manager: 'Executive Team' };
// Asking gives no access: the Executive Team or the head coach answers on /team/#access
const askRole = async (me, role) => { const r = await fetch('/api/access', { method: 'POST', headers: { authorization: me.token, 'content-type': 'application/json' }, body: JSON.stringify({ action: 'ask', role }) }), j = await r.json(); if (!j.asked) throw new Error('ask ' + r.status); return j.asked; };
const PANEL = { manager: 'manager', 'head-coach': 'head', coach: 'coach' };

// Four choices, each with its own sign-in screen. Behind them is the same WAI account: what someone may see depends on the account, never on the choice
const WHO = {
  client: ['Client sign-in', 'See your classes and packs, or cancel a class.'],
  coach: ['Coach sign-in', 'See who is booked, mark who came and check your pay.'],
  head: ['Head coach sign-in', 'See the reports and suggest timetable changes.'],
  manager: ['Executive Team sign-in', 'See the reports and approve timetable changes.'],
};
let who = '', signed = false, panel = ''; // panel: the help shown to someone signed in
// The Executive Team and the head coach keep the four choices after signing in, to look at each view (Anamore). It holds their account number, once the server has said their role.
// It only changes what this page shows: what the reports, clients and access pages give is still decided by the server, from the account
let every = '', crew = false; // crew: anyone in the team, outside coaches too. They also book classes as clients, so their own classes are on every view (Anamore)
const screen = () => {
  const all = signed && !!every;
  $('#who').hidden = signed ? !all : !!who; $('#who').classList.toggle('sw', all); $('#who p').textContent = all ? 'Choose a view.' : 'Choose yours to sign in.';
  document.querySelectorAll('#who button').forEach(b => { all ? b.setAttribute('aria-pressed', b.dataset.p === panel) : b.removeAttribute('aria-pressed'); });
  my.querySelectorAll('[data-for]').forEach(x => { x.hidden = all ? !x.dataset.for.includes(panel) : x.matches('.note, #tomine'); });
  const h = $('#nexth'); if (h) h.textContent = crew ? 'Classes I have booked' : 'Next classes';
  $('#newhere').hidden = !!who || signed;
  $('#whobar').hidden = $('#signbox').hidden = !who || signed;
  if (who) [$('#whoname').textContent, $('#whotext').textContent] = WHO[who];
  // The team creates an account here too. It has only client rights until it is approved, whatever was chosen
  $('#uptext').textContent = ASK[who] ? `Create your ${TITLE[ASK[who]]} account. WAI will then confirm your access.` : 'Create your account. Use the email address you book with.';
  document.querySelectorAll('#account [data-who]').forEach(x => { x.hidden = x.dataset.who !== (signed ? panel : who); });
  document.querySelectorAll('#account [data-out]').forEach(x => { x.hidden = signed; });
};
const pick = p => { who = p; if (!signed) show('in'); msg.textContent = $('#forgotmsg').textContent = ''; screen(); };
$('#who').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (signed) { who = panel = b.dataset.p; return screen(); } pick(b.dataset.p); $('#account').scrollIntoView(); $('#whoname').focus({ preventScroll: true }); });
$('#whoback').onclick = () => { const was = who; pick(''); $('#account').scrollIntoView(); $(`#who [data-p="${was}"]`).focus({ preventScroll: true }); };
// "My account" always opens on the four choices. From the booking window it is a client who wants to use a pack
document.addEventListener('click', e => { const a = e.target.closest?.('a[href="#account"]'); if (!a) return; if (!signed) pick(a.closest('.bk') ? 'client' : ''); else if (Date.now() - drawn > 1e4) draw(); });

// My details of a client's account. It opens by itself after "Create your account", so that signing up stays short. Saved on the person's own card in Wix, where the team sees them under Contacts.
// Each key is a field made in Wix. The team may read these answers, so never ask about health here
const ABOUT = [
  ['age', 'custom.age-group-dalojtasielmbzkrareagameo', 'Age group', ['Under 18', '18 to 24', '25 to 34', '35 to 44', '45 to 54', '55 to 64', '65 or over', 'Prefer not to say']],
  ['gender', 'custom.gender-okbngiwrcapbnakkdjnfqbmrafue', 'Gender', ['Woman', 'Man', 'Other', 'Prefer not to say']],
  ['training', 'custom.preferred-training-fmwwtwbfcyeelznt', 'Training you prefer', ['X WAI Z', 'WAI Cyclone', 'WAIned Down', 'WAI Weekend Bootcamp', 'Functional fitness (coach’s choice)', 'Pilates', 'Yoga', 'Stretching', 'Meditation', 'Personal training', 'Private group', 'Not sure yet']],
  ['time', 'custom.preferred-time-ftabugvrqjxslvynmcbg', 'Time you prefer', ['Early morning (before 07:45)', 'Morning (07:45 to 10:00)', 'Midday (10:00 to 14:00)', 'Afternoon (14:00 to 17:30)', 'Evening (after 17:30)', 'Saturday', 'Any time']],
];
document.querySelectorAll('[data-about]').forEach(x => {
  x.innerHTML = '<label>Phone (optional)<input type="tel" name="phone" autocomplete="tel" pattern="[0-9+\\(\\) .\\-]{7,20}" title="Numbers only, for example +230 5123 4567"></label>'
  + ABOUT.map(([n, , label, list]) => `<label>${label}<select name="${n}"><option value="">Choose…</option>${list.map(o => `<option>${o}</option>`).join('')}</select></label>`).join('')
  + '<small>The WAI team and the coaches of your classes can see this, to plan classes and to reach you. You can change it in My account at any time. Under 18? Please fill this in with a parent or guardian.</small>'; });
const about = $('#about'), aboutForm = about.querySelector('form'), aboutSay = aboutForm.querySelector('[role=status]');
let fresh = null, phones = []; // fresh: who has just created an account and the choice they made, kept until that person is signed in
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
const drawAbout = async (me, now, isNew) => {
  if (!about.hidden && about.dataset.id === me.memberId) { gapNote(); return; } // don't wipe what someone is typing
  about.hidden = true; about.open = false; aboutSay.textContent = '';
  const { member } = await waiCall('GET', '/members/v1/members/my?fieldsets=FULL');
  if (now !== turn) return;
  const c = member.contact || {}; phones = c.phones || [];
  const a = { phone: phones[0] || '', ...Object.fromEntries(ABOUT.map(([n, key]) => [n, String(c.customFields?.[key]?.value ?? '')])) };
  fillAbout(a); about.dataset.id = me.memberId; about.hidden = false;
  if (isNew) { about.open = true; aboutSay.textContent = 'Your account is ready. These last questions help us plan classes for you. You can also do this later.'; }
};
aboutForm.addEventListener('submit', async e => { e.preventDefault(); const a = answers(aboutForm), b = aboutForm.querySelector('button');
  b.disabled = true; b.textContent = 'Saving…'; aboutSay.textContent = '';
  try { await saveAbout(about.dataset.id, a); fillAbout(a); aboutSay.textContent = 'Saved. Thank you.'; } catch (x) { aboutSay.textContent = x.status === 401 ? 'Please sign out, sign in again and save once more.' : LATER; }
  b.disabled = false; b.textContent = 'Save my details'; });

// Someone who waits for an answer leaves this page open: look every minute, and when the page comes back to the front
let hoping = false, looked = 0;
const look = async () => { if (!hoping || document.hidden || Date.now() - looked < 2e4) return; looked = Date.now(); const now = turn;
  try { const me = await waiLogin(), j = me && await role(me); if (j && now === turn && j.asked?.status !== 'waiting') draw(); } catch {} };
document.addEventListener('visibilitychange', look); setInterval(look, 6e4);

const draw = async () => {
  const now = ++turn; let me; hoping = false; drawn = Date.now();
  try { me = await waiLogin(); } catch { me = null; msg.textContent = 'No connection. Please try again.'; }
  if (now !== turn) return;
  my.hidden = !me; signed = !!me; if (every !== me?.memberId) { every = ''; crew = false; } if (!every) panel = 'client'; if (me) show(''); else if (Object.values(forms).every(f => f.hidden)) show('in');
  screen();
  if (!me) { my.innerHTML = ''; about.hidden = true; aboutForm.reset(); return; }
  my.innerHTML = `<p style="font-size:18px;margin:0">Hello${me.name ? ' <b>' + esc(me.name) + '</b>' : ''}. You are signed in.</p><div class="btns" id="mygo"><a class="btn o" href="#timetable">Book a class</a></div>
<p class="note" data-for="coach" hidden>A coach sees only their own classes and clients in the reports. Yours show everyone’s.</p>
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
    msg.innerHTML = `Your account is deleted. To have your past bookings and the details you gave us deleted too, <a href="${GONE}">ask us on WhatsApp</a>.`; };
  // My details is for clients only (Anamore), so it waits for the role
  const mine = fresh?.email === me.email.toLowerCase() && fresh, wish = ASK[who]; fresh = null;
  role(me).then(async j => { const r = j.role; let asked = j.asked;
    if (!r && mine?.role && !asked) asked = await askRole(me, mine.role).catch(() => null);
    if (now !== turn) { if (mine && !asked) fresh ||= mine; return; }
    if (!r) {
      if (crew) { every = ''; crew = false; panel = 'client'; screen(); }
      const note = () => {
        const name = TITLE[asked?.role || wish], tell = `<a href="https://wa.me/?text=${encodeURIComponent(`Hello, I have created my WAI account and asked for ${name} access. My name is ${me.name}, my email is ${me.email}. You can answer here: https://wai-fitness.com/team/#access`)}" target="_blank" rel="noopener">Tell WAI on WhatsApp</a>`;
        $('#asked')?.remove();
        my.firstElementChild.insertAdjacentHTML('afterend', `<div role="status" id="asked"><p>${asked?.status === 'waiting' ? `<b>Waiting for approval.</b> Your account is ready, but WAI still has to confirm your ${name} access. Until then you see the client view. This page changes by itself when it is done. ${tell}` : asked ? 'This account has no team access. If you think this is wrong, please speak to WAI.' : `This account has no ${name} access yet, so you see the client view. <button type="button" class="lk" id="askgo">Ask for ${name} access</button>`}</p></div>`);
        const go = $('#askgo'); if (go) go.onclick = async () => { go.disabled = true; go.textContent = 'Asking…'; try { asked = await askRole(me, wish); if (now === turn) { about.hidden = true; $('#aboutgo')?.remove(); hoping = true; note(); } } catch { go.disabled = false; go.textContent = 'That did not work. Try again'; } };
      };
      hoping = asked?.status === 'waiting';
      if (asked?.status === 'waiting' || wish) note();
      if (asked?.status !== 'waiting' && !mine?.role) drawAbout(me, now, !!mine).catch(() => {});
      return; }
    waiTeam(); about.hidden = true; crew = true; every = r === 'coach' ? '' : me.memberId; panel = every && who || PANEL[r]; if (r === 'coach') screen(); $('#mygo').insertAdjacentHTML('afterbegin', '<a class="btn m" data-for="coach head manager" href="/team/">Open the reports</a>');
    if (r !== 'coach') $('#mygo .m').insertAdjacentHTML('afterend', `<a class="btn g" data-for="head manager" href="/team/#access">Team access${j.waiting ? ` (${j.waiting} waiting)` : ''}</a>`);
    if (r === 'coach') $('#mygo .m').insertAdjacentHTML('afterend', '<a class="btn g" href="/team/#classes">My classes</a><a class="btn g" href="/team/#pay">My pay</a><a class="btn g" href="/team/#clients">My clients</a>');
    if (r !== 'coach') { $('#mygo .m').insertAdjacentHTML('afterend', `<a class="btn g" data-for="head manager" href="/team/#timetable" id="myplan">${r === 'manager' ? 'Timetable suggestions' : 'Suggest a timetable change'}</a>`);
      $('#myplan').insertAdjacentHTML('beforebegin', '<a class="btn g" data-for="head manager" href="/team/#clients">All clients</a>');
      screen();
      if (r === 'manager') fetch('/api/suggest?only=count', { headers: { authorization: me.token } }).then(x => x.json()).then(x => { if (now === turn && x.waiting) $('#myplan').textContent += ` (${x.waiting})`; }).catch(() => {}); } }).catch(() => {});
  const [c, p, o, n] = await Promise.allSettled([next(), packs(), past(0), counts()]);
  if (now !== turn) return;
  if ([c, p, o, n].some(x => x.reason?.status === 401)) { who ||= panel; msg.textContent = 'Please sign in again.'; return waiSignOut(); }
  const oops = what => `<p role="status">We could not get your ${what} just now. Please try again in a minute.</p>`;
  const left = p.value?.reduce((n, x) => n + x.left, 0);
  $('#mylists').innerHTML = `<div class="sum"><p><b>${c.value ? c.value.length : '–'}</b>${c.value?.length === 1 ? 'class' : 'classes'} coming up</p><p><b>${left ?? '–'}</b>${left === 1 ? 'class' : 'classes'} left in my packs</p>${n.value ? `<p><b>${n.value.month}</b>booked in ${n.value.name}</p><p><b>${n.value.year}</b>booked in ${n.value.y} so far</p>` : ''}</div>`
  + '<h3 id="nexth">Next classes</h3>' + (c.status === 'rejected' ? oops('classes') : c.value.length ? '<p class="note">You can cancel here up to 24 hours before class. Later than that, the class is still charged, or taken from your pack.</p><ul>' + c.value.map(({ booking: b, allowedActions: a }) => {
    const s = b.bookedEntity, pack = b.selectedPaymentOption === 'MEMBERSHIP', paid = b.paymentStatus === 'PAID';
    return `<li data-id="${esc(b.id)}" data-rev="${esc(b.revision)}"${pack ? ' data-pack' : ''}><span><b>${esc(s.title)}</b><small>${day(b.startDate)}, ${hour(b.startDate)}. ${pack ? 'From your pack' : paid ? 'Paid' : 'Pay at the studio'}</small></span>${toCalendar(b)}${a?.cancel ? '<button type="button" class="lk" data-cancel>Cancel</button>' : late(b)}</li>`; }).join('') + '</ul>'
    : '<p>No classes booked yet. A class you booked with another email address is not shown here, but it is still booked.</p>')
  + '<button type="button" class="lk" id="tomine" data-for="coach head manager" hidden>My packs and past classes</button><div data-for="client"><h3>My packs</h3>' + (p.status === 'rejected' ? oops('packs') : p.value.length ? '<ul>' + p.value.map(x => `<li><span><b>${esc(x.name)}</b><small>${x.end ? 'Use it by ' + day(x.end) : ''}</small></span><b>${x.left} of ${x.of} left</b></li>`).join('') + '</ul>'
    : `<p>No pack at the moment. <a href="${WA}${encodeURIComponent('Hello WAI, I would like to buy a class pack. My name is: ' + me.name + '\nPack (10, 20 or 30 classes): ')}">Ask for a pack on WhatsApp</a></p>`)
  + '<h3>Past classes</h3>' + (o.status === 'rejected' ? oops('past classes') : o.value.list.length ? '<ul id="past">' + o.value.list.map(pastRow).join('') + '</ul>' + (o.value.more ? '<button type="button" class="lk" id="older">Show older classes</button>' : '') : '<p>Your past classes will be listed here.</p>') + '</div>';
  screen();
  $('#tomine').onclick = () => { who = panel = 'client'; screen(); $('#account').scrollIntoView(); $('#who [data-p=client]').focus({ preventScroll: true }); };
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
  } catch { li.insertAdjacentHTML('beforeend', `<p role="status">This class could not be cancelled here. Less than 24 hours before class, it is still charged, or taken from your pack. <a href="${WA}${encodeURIComponent('Hello WAI, I need to cancel a class. My name is: ')}">Tell us on WhatsApp, +230 5934 7110</a></p>`); b.remove(); }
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
// The passwords that are tried first: the best-known ones, one character again and again, a row of numbers, or the person's own name or email
const weak = f => { const p = f.password.value.toLowerCase(), bare = p.replace(/[^a-z]/g, ''), mine = [f.first.value, f.last.value, f.first.value + f.last.value, f.email.value.split('@')[0], 'wai', 'waifitness'].map(x => x.toLowerCase().replace(/[^a-z]/g, '')).filter(Boolean);
  return /^(.)\1*$/.test(p) || '01234567890123456789'.includes(p) || '98765432109876543210'.includes(p) || p === f.email.value.trim().toLowerCase() || mine.includes(bare)
    || /^(password|passw|motdepasse|qwerty|qwertyuiop|azerty|azertyuiop|abc|abcd|abcdefgh|iloveyou|welcome|letmein|admin|football|mauritius|maurice|fitness)$/.test(bare) || /^(p[a@]ssw[o0]rd|1q2w3e4r)/.test(p); };
$('#tosignup').onclick = () => { show('up'); forms.up.email.value = form.email.value; loadRobot(); forms.up.first.focus(); };
// the button under the four choices: a new client
$('#newacct').onclick = () => { pick('client'); $('#account').scrollIntoView(); $('#tosignup').click(); };
$('#tosignin').onclick = $('#tosignin2').onclick = () => { show('in'); form.email.focus(); };
forms.up.addEventListener('submit', e => { e.preventDefault(); const f = forms.up;
  busy(f, 'Creating your account…', async () => {
    if (weak(f)) { f.password.focus(); say('This password is easy to guess. Please choose another one. Three words that have nothing to do with each other work well.'); }
    if (!robot) say('Please tick “I’m not a robot” first.');
    const token = robot; robot = ''; fresh = { email: f.email.value.trim().toLowerCase(), role: ASK[who] };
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
addEventListener('wai-booked', () => { if (signed) draw(); }); // a class booked in the window on this page (booking.js)
addEventListener('storage', e => { if (e.key === 'wai-login') draw(); });
draw();
}
