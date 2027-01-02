// Booking window: pick a day, pick a class, leave your details. Opens from every
// "Book" button and every class in the timetable. Live classes and places come from
// /api/slots (Wix Bookings). If that isn't available, or a class has no dates, its
// buttons stay normal links to the Wix booking pages. If Wix refuses a booking, the
// customer gets a link to the Wix page of that class.
{
const WIX = 'https://amsunn.wixsite.com/my-site-1';
const WHATSAPP = 'https://wa.me/23059347110';
const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dateOf = s => s.start.slice(0, 10);
const timeOf = s => s.start.slice(11, 16);
const minutes = s => Math.round((Date.parse(s.end + 'Z') - Date.parse(s.start + 'Z')) / 6e4);
const price = s => (s.price ? 'Rs ' + s.price.toLocaleString('en-US') : 'Free');
const longDate = d => { const x = new Date(d + 'T00:00Z'); return `${DAY_LONG[x.getUTCDay()]} ${x.getUTCDate()} ${MONTH[x.getUTCMonth()]}`; };
// Two classes can run at the same time in different spaces, so name the space once there is more than one.
const space = s => (new Set(slots.map(x => x.space)).size > 1 ? s.space : '');
const place = s => [space(s), s.coach && `with ${s.coach}`].filter(Boolean).join(' ');
const wixPage = s => `${WIX}/${s.slug ? `booking-calendar/${encodeURIComponent(s.slug)}?from=wai-fitness&date=${dateOf(s)}&time=${timeOf(s)}` : 'book-online'}`; // Wix opens on that day, with that time chosen
// Cancelling less than 24 hours before class is charged. WAI does this by hand, so never write that it is taken automatically. The limit itself is set in the Wix booking policy.
const TELL = `<a href="${WHATSAPP}">+230 5934 7110</a>`;
const RULE = `at least 24 hours before class. If you cancel later than that, the class is still charged, or taken from your pack. The same goes if you don’t come. Please let us know on WhatsApp: ${TELL}.`;
const isLate = start => Date.parse(start.slice(0, 16) + ':00+04:00') - Date.now() < 864e5; // start: Mauritius time
const lateNote = booked => `<p class="bk-late"><b>This class starts in less than 24 hours.</b> ${booked ? 'You can’t cancel it online any more.' : 'After booking, you can’t cancel it online.'} If you cancel or don’t come, the class is still charged, or taken from your pack. Please let us know on WhatsApp: ${TELL}.</p>`;
const changeNote = start => start && isLate(start) ? lateNote(true) : `<p class="bk-soft"><b>Change or cancel:</b> tap <b>Manage Booking</b> in the email, ${RULE}</p>`;
// A full class is still open to a message: the studio may add someone, or suggest another class.
const askFull = s => `${WHATSAPP}?text=${encodeURIComponent(`Hello WAI, this class is full online: ${s.name}, ${longDate(dateOf(s))} at ${timeOf(s)}. Can I still book a place? My name is: \nI have read and accept the WAI health and injury waiver: https://wai-fitness.com/waiver`)}`;
const placesText = n => (n === 1 ? '1 place left' : `${n} places left`);

let slots = null;      // null until the live places have loaded
let slug = '';         // show one class only, when opened from that class
let day = '';
let chosen = null;
let opener = null;
let opened = null;     // changes each time the window opens, so a slow answer never lands in a later one
let member = null;     // { token, memberId, name, email } of a signed-in client, from signin.js
let noPack = false;    // this client has no class left on a pack
const details = { name: '', email: '', phone: '' }; // kept while the page is open

const box = document.createElement('dialog');
box.className = 'bk';
box.setAttribute('aria-labelledby', 'bk-title');
box.innerHTML = `<div class="bk-top"><button type="button" data-back aria-label="Back to the classes" hidden>&#8592;</button><h2 id="bk-title" tabindex="-1"></h2><button type="button" data-close>Back to WAI</button></div><div class="bk-main"></div>`;
document.body.append(box);
const main = box.querySelector('.bk-main');
const title = box.querySelector('h2');
const back = box.querySelector('[data-back]');

async function load() {
  const res = await fetch('/api/slots');
  if (!res.ok) throw new Error('slots ' + res.status);
  slots = (await res.json()).slots;
}

// signin.js is a separate part of the site. Without it, everyone books as a guest.
async function whoIsIn() {
  const before = member?.memberId;
  member = await window.waiLogin?.().catch(() => null) || null;
  if (member?.memberId !== before) noPack = false;
  checkPack();
  for (const id of ['name', 'email']) details[id] ||= member?.[id] || '';
}

// A client without a class left on a pack starts on paying at the studio. If Wix doesn't answer, the pack stays first: the server checks it again.
async function checkPack() {
  const who = member?.memberId;
  if (!who) return;
  const answer = await window.waiCall('POST', '/benefit-programs/v1/balances/query', { query: {} }).catch(() => null);
  if (!answer || member?.memberId !== who) return;
  noPack = !(answer.balances || []).some(b => b.poolInfo?.status === 'ACTIVE' && Number(b.amount?.available) >= 1);
  const pay = box.querySelector('.bk-pay:not([data-touched])'); // the form may be open already; never change what someone chose
  if (pay) pay.querySelector(`[value=${noPack ? 'studio' : 'pack'}]`).checked = true;
}

function screen(heading, html, canGoBack = false) {
  title.textContent = title.dataset.en = heading; // data-en: the French page changes the words (lang.js)
  back.hidden = !canGoBack;
  main.innerHTML = html;
  main.scrollTop = 0;
  title.focus();
}

// All classes: the next two weeks. One class: every date we have, so a single class weeks away can be booked.
// 'early' = Wix doesn't take bookings for it yet (the limit is in the Wix booking policy). Those are not listed; a note says when the next one opens.
const soon = () => new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10);
const shown = () => slots.filter(s => s.state !== 'early' && (slug ? s.slug === slug : dateOf(s) <= soon()));
const opening = () => {
  const s = slots.find(x => x.state === 'early' && x.opens && (!slug || x.slug === slug));
  if (!s) return '';
  const days = Math.round((Date.parse(s.start + 'Z') - Date.parse(s.opens + 'Z')) / 864e5);
  return `Booking opens ${days === 14 ? 'two weeks' : days === 1 ? '1 day' : `${days} days`} before each class. Next to open: ${slug ? '' : `${s.name}, `}${longDate(dateOf(s))} at ${timeOf(s)}, from ${longDate(s.opens.slice(0, 10))} at ${s.opens.slice(11, 16)}.`;
};

function showClasses(message = '') {
  chosen = null;
  const list = shown();
  const dates = [...new Set(list.map(dateOf))];
  if (!dates.includes(day)) day = dateOf(list.find(s => s.state === 'open') || list[0] || { start: '' });
  const only = slug && (slots.find(s => s.slug === slug)?.name || 'this class');
  screen('Book a class',
    (message ? `<p class="bk-err" role="alert">${esc(message)}</p>` : '') +
    (slug ? `<p>Showing ${esc(only)}. <button type="button" class="bk-link" data-all>Show all classes</button></p>` : '') +
    (list.length
      ? `<div class="bk-days" role="group" aria-label="Choose a day">${dates.map(d => {
          const x = new Date(d + 'T00:00Z');
          return `<button type="button" data-day="${d}" aria-label="${longDate(d)}" aria-pressed="${d === day}">${DAY[x.getUTCDay()]}<b>${x.getUTCDate()}</b>${MONTH[x.getUTCMonth()].slice(0, 3)}</button>`;
        }).join('')}</div><div id="bk-day"></div>`
      : `<p>No dates ${slug ? 'open for booking yet' : 'in the next two weeks'}.</p>`) +
    (opening() && `<p class="bk-soft" style="margin-top:14px">${esc(opening())}</p>`) +
    `<p class="bk-soft bk-foot">Pay at the studio: cash, card or MCB Juice. Have a class pack? Book X WAI Z, WAI Cyclone, WAIned Down or Pilates with the same email address, and we take the class from your pack. To buy a pack, <a href="${WHATSAPP}">message us on WhatsApp</a>.</p>`);
  if (list.length) {
    drawDay();
    main.querySelector('[data-day][aria-pressed=true]').scrollIntoView({ block: 'nearest', inline: 'center' });
  }
}

function drawDay() {
  main.querySelectorAll('[data-day]').forEach(b => b.setAttribute('aria-pressed', b.dataset.day === day));
  main.querySelector('#bk-day').innerHTML = `<p class="bk-soft">${longDate(day)}, Mauritius time</p><ul class="bk-list">${shown().filter(s => dateOf(s) === day).map(s => {
    const label = s.state === 'full' ? 'Full' : s.state === 'closed' ? 'Closed' : `${s.left} of ${s.total} left`;
    const full = s.state === 'full';
    const row = `<span class="t">${timeOf(s)}</span><span class="n">${esc(s.name)}</span><span class="d">${place(s) ? `${esc(place(s))}<br>` : ''}${minutes(s)} min, ${price(s)}</span><span class="p${s.state === 'open' && s.left <= 3 ? ' few' : ''}">${label}</span>`;
    if (!full) return `<li><button type="button" class="bk-slot" data-slot="${esc(s.id)}"${s.state === 'open' ? '' : ' disabled'}>${row}</button></li>`;
    return `<li class="bk-slot full">${row}<span class="w"><a class="btn m" href="${esc(askFull(s))}" target="_blank" rel="noopener">Book on WhatsApp</a>${s.waitlist ? `<a href="${esc(wixPage(s))}" data-direct>Join the waiting list</a>` : ''}</span></li>`; // the waiting list is on the Wix page
  }).join('')}</ul>`;
}

const pick = s => `<div class="bk-pick"><b>${esc(s.name)}</b>${longDate(dateOf(s))} at ${timeOf(s)}, ${minutes(s)} min${place(s) ? `<br>${esc(place(s))}` : ''}`;

function showForm() {
  const max = Math.min(chosen.perBooking, chosen.left);
  const field = (id, label, type, auto, hint = '') => `<div><label for="bk-${id}">${label}</label><input id="bk-${id}" name="${id}" type="${type}" autocomplete="${auto}" value="${esc(details[id])}" aria-describedby="bk-${id}-hint bk-${id}-err" required>${hint && `<p class="bk-soft bk-hint" id="bk-${id}-hint">${hint}</p>`}<p class="bk-err" id="bk-${id}-err"></p></div>`;
  // The ticks use the same words as the Wix booking form. The version is the date on the /waiver page.
  const tick = (id, label) => `<div class="bk-tick"><input id="bk-${id}" name="${id}" type="checkbox" aria-describedby="bk-${id}-err" required><label for="bk-${id}">${label}</label><p class="bk-err" id="bk-${id}-err"></p></div>`;
  screen('Your details',
    `${pick(chosen)}<br>${price(chosen)}${chosen.price ? ' per person, pay at the studio' : ''}${chosen.pack ? ', or use your class pack' : ''}. ${placesText(chosen.left)}.</div>
    <form novalidate>
     ${field('name', 'First and last name', 'text', 'name')}
     ${field('email', 'Email', 'email', 'email', 'Check the spelling, so our emails reach you.')}
     ${field('phone', 'Phone or WhatsApp', 'tel', 'tel', 'Not a Mauritian number? Start with the country code, such as +33.')}
     ${max > 1
       ? `<div><label for="bk-places">Number of people</label><select id="bk-places" name="places">${Array.from({ length: max }, (_, i) => `<option>${i + 1}</option>`).join('')}</select></div>`
       : '<input type="hidden" name="places" value="1"><p class="bk-soft">One person per booking.</p>'}
     ${tick('fit', 'I am fit to train, or a doctor has said that I can. I will tell my coach about any injury, medical condition or pregnancy before class.')}
     ${tick('waiver', 'I have read and accept the <a href="/waiver" target="_blank" rel="noopener">WAI health and injury waiver</a> (version 31 December 2026). If the person training is under 18, I am their parent or guardian.')}
     <div class="bk-trap" aria-hidden="true"><label>Website<input name="website" tabindex="-1" autocomplete="off"></label></div>
     ${!chosen.pack || !window.waiLogin ? '' : member
       ? `<fieldset class="bk-pay"><legend>How do you want to pay?</legend><label><input type="radio" name="pay" value="pack"${noPack ? '' : ' checked'}> With my class pack</label><label><input type="radio" name="pay" value="studio"${noPack ? ' checked' : ''}> ${price(chosen)} at the studio</label></fieldset>`
       : '<p class="bk-soft">Have a class pack? <a href="#account" data-close>Sign in first</a>, and we take the class from it right away.</p>'}
     <p class="bk-err" role="alert" id="bk-form-err"></p>
     ${isLate(chosen.start) ? lateNote(false) : `<p class="bk-soft"><b>Change or cancel</b> ${RULE}</p>`}
     <button class="btn o" type="submit">Confirm booking</button>
     <p class="bk-soft">We use your details only to manage your booking.</p>
    </form>`, true);
}

const MESSAGES = { name: 'Enter your first and last name.', email: 'Enter a valid email address.', phone: 'Enter a valid phone number, with the country code if it isn’t Mauritian.', fit: 'Please tick this box to book.', waiver: 'Please read the waiver and tick this box to book.' };
function markErrors(form, wrong) {
  for (const id of Object.keys(MESSAGES)) {
    const bad = wrong.includes(id);
    form[id].setAttribute('aria-invalid', bad);
    form.querySelector(`#bk-${id}-err`).textContent = bad ? MESSAGES[id] : '';
  }
  form.querySelector('[aria-invalid=true]')?.focus();
}

async function send(form) {
  const data = Object.fromEntries(new FormData(form));
  for (const id of Object.keys(details)) details[id] = data[id].trim();
  const wrong = [];
  if (!/\S\s+\S/.test(details.name)) wrong.push('name');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(details.email)) wrong.push('email');
  if (!/^\+?[\d\s().-]+$/.test(details.phone) || !/^\d{7,15}$/.test(details.phone.replace(/\D/g, ''))) wrong.push('phone');
  for (const id of ['fit', 'waiver']) if (!form[id].checked) wrong.push(id);
  markErrors(form, wrong);
  if (wrong.length) return;

  const slot = chosen, places = Number(data.places);
  const button = form.querySelector('[type=submit]');
  const problem = form.querySelector('#bk-form-err');
  button.disabled = true;
  button.textContent = 'Booking, about 10 seconds…';
  problem.textContent = '';
  let status = 0, answer = {};
  if (data.pay === 'pack') await whoIsIn(); // a fresh login token
  const pack = data.pay === 'pack' && member ? { pay: 'pack', token: member.token } : {};
  if (data.pay === 'pack' && !member) answer.error = 'signed_out';
  else try {
    const res = await fetch('/api/book', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: slot.id, ...details, places, fit: true, waiver: true, website: data.website, ...pack }) });
    status = res.status;
    answer = await res.json();
  } catch { /* handled below as "we can't tell" */ }

  if (status === 200 && answer.status || answer.error === 'unavailable') dispatchEvent(new Event('wai-booked')); // My account shows it without a reload
  if (answer.left !== undefined) {
    slot.left = answer.left;
    if (!slot.left) slot.state = 'full';
  }
  if (answer.error === 'closed') slot.state = 'closed';
  if (chosen !== slot || !box.open) return; // the customer moved on meanwhile

  if (status === 200 && answer.status) return showDone(slot, places, answer.status, Boolean(pack.pay));
  if (answer.error === 'full') {
    return showClasses(slot.left ? `Only ${placesText(slot.left)} in that class now. Pick it again for fewer people, or choose another.` : `That class has just filled up. Choose another, or tap “Book on WhatsApp” next to it.`);
  }
  if (answer.error === 'closed') return showClasses('Online booking for that class has closed. Please choose another.');
  button.disabled = false;
  button.textContent = 'Confirm booking';
  if (answer.fields) return markErrors(form, answer.fields);
  if (answer.error === 'no_pack') {
    noPack = true;
    form.querySelector('.bk-pay').dataset.touched = '';
    form.querySelector('[value=studio]').checked = true;
    problem.innerHTML = `Nothing was booked: we found no class left on a pack in your account. You can pay at the studio, or <a href="${WHATSAPP}">ask us on WhatsApp</a>.`;
    return;
  }
  if (answer.error === 'signed_out') { problem.innerHTML = 'Nothing was booked: please <a href="#account" data-close>sign in again</a> to use your class pack.'; return; }
  if (status === 429) { problem.textContent = 'Too many tries. Wait a minute, then try again.'; return; }
  if (answer.error === 'refused') {
    problem.innerHTML = `Nothing was booked. <a href="${esc(wixPage(slot))}" data-direct>Book this class on our Wix page</a> or <a href="${WHATSAPP}">message us on WhatsApp</a>.`;
    return;
  }
  problem.innerHTML = `We couldn’t confirm this booking. Before you try again, check your email or <a href="${WHATSAPP}">ask us on WhatsApp</a>.`;
}

function showDone(slot, places, status, withPack) {
  const people = places === 1 ? '1 person' : `${places} people`;
  const cost = withPack ? 'Paid with your class pack' : slot.price ? `Rs ${(slot.price * places).toLocaleString('en-US')} to pay at the studio${slot.pack ? ', or one class from your pack' : ''}` : 'Free';
  screen(status === 'pending' ? 'Request received' : 'You’re booked',
    `${pick(slot)}<br>${people}. ${cost}.</div>
    <p>${status === 'pending' ? 'The coach will confirm your place.' : `Your place is saved under ${esc(details.name)}.`}</p>
    <p class="bk-soft">Petite Rivière Noire, on the Black River Gorges road. <a href="https://maps.app.goo.gl/5jtboYZja4FawzKD6" target="_blank" rel="noopener">Get directions</a></p>
    <p class="bk-soft">Look for our confirmation email.${member && details.email.toLowerCase() === member.email?.toLowerCase() ? ' This class is also in <a href="#account" data-close>My account</a>.' : ''}</p>
    ${changeNote(slot.start)}
    <div class="btns"><button type="button" class="btn m" data-close>Done</button>${status === 'pending' ? '' : calendarLink({ slug: slot.slug, name: slot.name, start: slot.start.slice(0, 16), mins: minutes(slot) })}<button type="button" class="btn g" data-all>Book another class</button></div>`);
}

// "Add to my calendar", here and in My account (account.js): a choice of calendars that fits the device. start: Mauritius time, 2027-01-04T07:45.
// The file (netlify/functions/calendar.mjs) opens Apple Calendar, an Android phone's own calendar or the Outlook app. Outlook on the web is for computers only: on phones its link often opens an empty page.
const IN_FILE = ['x-wai-z', 'wai-cyclone', 'wained-down', 'wai-weekend-bootcamp', 'coach-s-choice', 'pilates', 'stretching', 'meditation', 'yoga', 'personal-training', 'curated-on-demand-group-or-personal-training'];
const calendarLink = window.waiCalendar = ({ slug: of, name, start, mins }, look = 'btn g') => {
  const ua = navigator.userAgent, apple = /iPhone|iPad|iPod|Macintosh/.test(ua), phone = /iPhone|iPad|iPod|Android/.test(ua);
  const bare = start.replace(/[-:]/g, '') + '00', known = name && mins > 0, where = 'Route des Gorges, Petite Rivière Noire, Mauritius', list = [];
  const end = known && new Date(Date.parse(start + ':00Z') + mins * 6e4).toISOString().slice(0, 16);
  const add = (text, href, out) => list.push(`<a href="${esc(href)}"${out ? ' target="_blank" rel="noopener"' : ''}>${text}</a>`);
  if (known) add('Google Calendar', 'https://calendar.google.com/calendar/render?' + new URLSearchParams({ action: 'TEMPLATE', text: name, dates: `${bare}/${end.replace(/[-:]/g, '')}00`, ctz: 'Indian/Mauritius', location: where }), true);
  if (IN_FILE.includes(of)) { add(apple ? 'Apple Calendar' : phone ? 'My phone’s calendar' : 'Outlook app or another calendar', `/calendar.ics?class=${of}&start=${bare}${known ? `&mins=${mins}` : ''}`); if (apple) list.unshift(list.pop()); }
  if (known && !phone) add('Outlook on the web', 'https://outlook.live.com/calendar/0/action/compose?' + new URLSearchParams({ rru: 'addevent', subject: name, startdt: `${start}:00+04:00`, enddt: `${end}:00+04:00`, location: where }), true);
  return list.length ? `<details class="cal"><summary class="${look}">Add to my calendar</summary><p>${list.join('')}</p></details>` : '';
};

// Back from Wix: a booking finished on a Wix page opens the website with ?booked=<class>&start=20270104T074500
// (sent by the Wix addition "WAI booking pages only"). Show what was booked, as after a booking made here.
function showBooked(wixSlug, start) {
  const known = slots?.filter(s => s.slug === wixSlug) || [];
  const at = /^(20\d\d)(\d\d)(\d\d)T(\d\d)(\d\d)\d\d$/.exec(start || '');
  const when = at && !isNaN(Date.parse(`${at[1]}-${at[2]}-${at[3]}T${at[4]}:${at[5]}Z`)) ? `${longDate(`${at[1]}-${at[2]}-${at[3]}`)} at ${at[4]}:${at[5]}` : '';
  const named = /^[a-z][a-z-]{1,40}$/.test(wixSlug);
  const calendar = when && named ? calendarLink({ slug: wixSlug, name: known[0]?.name, start: `${at[1]}-${at[2]}-${at[3]}T${at[4]}:${at[5]}`, mins: known[0] && minutes(known[0]) }) : '';
  opener = null;
  box.showModal();
  document.documentElement.classList.add('bk-open');
  screen('You’re booked',
    `${known[0] || when ? `<div class="bk-pick"><b>${esc(known[0]?.name || 'Your class')}</b>${when}</div>` : ''}
    <p>Your booking is done and you are back on the WAI website. Look for our confirmation email.</p>
    ${changeNote(when && `${at[1]}-${at[2]}-${at[3]}T${at[4]}:${at[5]}`)}
    <div class="btns"><button type="button" class="btn m" data-close>Done</button>${calendar}${slots ? '<button type="button" class="btn g" data-all>Book another class</button>' : ''}</div>`);
}

// Someone tapped Book next to one class in the timetable: go straight to that class, never to another date of it.
// If it can't be booked, say so, because the list below then shows other times.
function showWanted(at) {
  const s = slots.find(x => x.slug === slug && x.start.slice(0, 16) === at);
  day = at.slice(0, 10);
  if (s?.state === 'open') { chosen = s; return showForm(); }
  const name = (s || slots.find(x => x.slug === slug))?.name || 'This class';
  const why = { full: 'is full', closed: 'is closed for online booking', early: 'isn’t open for booking yet' }[s?.state] || 'can’t be booked online';
  showClasses(`${name} on ${longDate(day)} at ${at.slice(11)} ${why}. ${s?.state === 'full' ? 'Tap “Book on WhatsApp” next to it, or choose another class.' : 'The times below are other choices: check the day before you book.'}`);
}

async function open(classSlug = '', at = '') { // at: Mauritius time, 2027-01-08T17:45
  opener = document.activeElement;
  slug = classSlug;
  day = '';
  chosen = null;
  box.showModal();
  document.documentElement.classList.add('bk-open');
  const login = whoIsIn();
  if (at) {
    // The form comes first here, so wait for fresh places and for the login it is filled in from (3 seconds at most).
    const mine = opened = {};
    screen('Book a class', '<p>Loading your class…</p>');
    await Promise.all([load().catch(() => {}), Promise.race([login, new Promise(r => setTimeout(r, 3000))])]);
    if (box.open && opened === mine) showWanted(at);
    return;
  }
  opened = {};
  if (slots) showClasses();
  else screen('Book a class', '<p>Loading classes…</p>');
  try {
    await load();
    if (box.open && !chosen && title.dataset.en === 'Book a class') showClasses();
  } catch {
    if (!slots) screen('Book a class', `<p>We can’t load the classes right now. You can still book here:</p><div class="btns"><a class="btn m" href="${WIX}/book-online" data-direct>Open the booking page</a><a class="btn g" href="${WHATSAPP}">WhatsApp us</a></div>`);
  }
}

// Keep the buttons as plain links unless live places are available.
const fromHash = () => {
  if (location.hash !== '#book' || box.open) return;
  if (slots?.some(s => s.state !== 'early' && dateOf(s) <= soon())) open();
  else location.replace('#timetable'); // no window to show: go to the class picker and timetable
};
const ready = load().catch(() => {}).then(fromHash);

const returned = new URLSearchParams(location.search);
if (returned.has('booked')) {
  const [was, start] = [returned.get('booked'), returned.get('start')];
  returned.delete('booked');
  returned.delete('start');
  history.replaceState(null, '', location.pathname + (returned.size ? '?' + returned : '') + location.hash); // a reload doesn't show it again
  Promise.race([ready, new Promise(r => setTimeout(r, 4000))]).then(() => showBooked(was, start));
}

document.addEventListener('click', e => {
  const link = e.target.closest?.('a');
  if (!slots || !link || !link.href.startsWith(WIX) || 'direct' in link.dataset || e.button || e.metaKey || e.ctrlKey || e.shiftKey) return;
  const wanted = link.href.match(/\/(?:service-page|booking-calendar)\/([^/?#]+)/)?.[1];
  if (!wanted || !slots.some(s => s.slug === wanted)) return; // account links and the like stay normal links
  e.preventDefault();
  e.stopPropagation(); // the page would otherwise show "Opening…" on the button, as if it left for Wix
  const q = new URL(link.href).searchParams, at = `${q.get('date')}T${q.get('time')}`;
  open(wanted, /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(at) ? at : '');
}, true);
addEventListener('wai-login', whoIsIn); // someone signed in or out
addEventListener('hashchange', () => ready.then(fromHash));

box.addEventListener('click', e => {
  if (e.target === box || e.target.closest('[data-close]')) return box.close();
  if (e.target.closest('[data-back]')) return showClasses();
  if (e.target.closest('[data-all]')) { slug = ''; return showClasses(); }
  const d = e.target.closest('[data-day]');
  if (d) { day = d.dataset.day; return drawDay(); }
  const s = e.target.closest('[data-slot]');
  if (s) { chosen = slots.find(x => x.id === s.dataset.slot); showForm(); }
});
// Clear a field's error as soon as the customer corrects it; it is checked again on send.
box.addEventListener('input', e => {
  if (e.target.getAttribute('aria-invalid') !== 'true') return;
  e.target.setAttribute('aria-invalid', false);
  main.querySelector(`#bk-${e.target.name}-err`).textContent = '';
});
box.addEventListener('change', e => { if (e.target.name === 'pay') e.target.closest('.bk-pay').dataset.touched = ''; });
box.addEventListener('submit', e => { e.preventDefault(); send(e.target); });
box.addEventListener('close', () => {
  chosen = null;
  document.documentElement.classList.remove('bk-open');
  if (location.hash === '#book') history.replaceState(null, '', location.pathname + location.search);
  opener?.focus?.({ preventScroll: true });
});
}
