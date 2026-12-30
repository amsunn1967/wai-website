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
const placesText = n => (n === 1 ? '1 place left' : `${n} places left`);

let slots = null;      // null until the live places have loaded
let slug = '';         // show one class only, when opened from that class
let day = '';
let chosen = null;
let opener = null;
const details = { name: '', email: '', phone: '' }; // kept while the page is open

const box = document.createElement('dialog');
box.className = 'bk';
box.setAttribute('aria-labelledby', 'bk-title');
box.innerHTML = `<div class="bk-top"><button type="button" data-back aria-label="Back to the classes" hidden>&#8592;</button><h2 id="bk-title" tabindex="-1"></h2><button type="button" data-close aria-label="Close booking">&#215;</button></div><div class="bk-main"></div>`;
document.body.append(box);
const main = box.querySelector('.bk-main');
const title = box.querySelector('h2');
const back = box.querySelector('[data-back]');

async function load() {
  const res = await fetch('/api/slots');
  if (!res.ok) throw new Error('slots ' + res.status);
  slots = (await res.json()).slots;
}

function screen(heading, html, canGoBack = false) {
  title.textContent = heading;
  back.hidden = !canGoBack;
  main.innerHTML = html;
  main.scrollTop = 0;
  title.focus();
}

// All classes: the next two weeks. One class: every date we have, so a single class weeks away can be booked.
const soon = () => new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10);
const shown = () => slots.filter(s => (slug ? s.slug === slug : dateOf(s) <= soon()));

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
      : `<p>No dates ${slug ? 'yet' : 'in the next two weeks'}.</p>`) +
    `<p class="bk-soft bk-foot">Pay at the studio. Have a WAI Platform class pack, or want one? <a href="${WHATSAPP}">Message us on WhatsApp</a>.</p>`);
  if (list.length) {
    drawDay();
    main.querySelector('[data-day][aria-pressed=true]').scrollIntoView({ block: 'nearest', inline: 'center' });
  }
}

function drawDay() {
  main.querySelectorAll('[data-day]').forEach(b => b.setAttribute('aria-pressed', b.dataset.day === day));
  main.querySelector('#bk-day').innerHTML = `<p class="bk-soft">${longDate(day)}, Mauritius time</p><ul class="bk-list">${shown().filter(s => dateOf(s) === day).map(s => {
    const label = s.state === 'full' ? 'Full' : s.state === 'closed' ? 'Closed' : `${s.left} of ${s.total} left`;
    return `<li><button type="button" class="bk-slot" data-slot="${esc(s.id)}"${s.state === 'open' ? '' : ' disabled'}><span class="t">${timeOf(s)}</span><span class="n">${esc(s.name)}</span><span class="d">${place(s) ? `${esc(place(s))}<br>` : ''}${minutes(s)} min, ${price(s)}</span><span class="p${s.state === 'open' && s.left <= 3 ? ' few' : ''}">${label}</span></button></li>`;
  }).join('')}</ul>`;
}

const pick = s => `<div class="bk-pick"><b>${esc(s.name)}</b>${longDate(dateOf(s))} at ${timeOf(s)}, ${minutes(s)} min${place(s) ? `<br>${esc(place(s))}` : ''}`;

function showForm() {
  const max = Math.min(chosen.perBooking, chosen.left);
  const field = (id, label, type, auto, hint = '') => `<div><label for="bk-${id}">${label}</label><input id="bk-${id}" name="${id}" type="${type}" autocomplete="${auto}" value="${esc(details[id])}" aria-describedby="bk-${id}-hint bk-${id}-err" required>${hint && `<p class="bk-soft bk-hint" id="bk-${id}-hint">${hint}</p>`}<p class="bk-err" id="bk-${id}-err"></p></div>`;
  screen('Your details',
    `${pick(chosen)}<br>${price(chosen)}${chosen.price ? ' per person, pay at the studio' : ''}. ${placesText(chosen.left)}.</div>
    <form novalidate>
     ${field('name', 'Full name', 'text', 'name')}
     ${field('email', 'Email', 'email', 'email', 'Check the spelling, so our emails reach you.')}
     ${field('phone', 'Phone or WhatsApp', 'tel', 'tel')}
     ${max > 1
       ? `<div><label for="bk-places">Number of people</label><select id="bk-places" name="places">${Array.from({ length: max }, (_, i) => `<option>${i + 1}</option>`).join('')}</select></div>`
       : '<input type="hidden" name="places" value="1"><p class="bk-soft">One person per booking.</p>'}
     <div class="bk-trap" aria-hidden="true"><label>Website<input name="website" tabindex="-1" autocomplete="off"></label></div>
     <p class="bk-err" role="alert" id="bk-form-err"></p>
     <button class="btn o" type="submit">Confirm booking</button>
     <p class="bk-soft">We use your details only to manage your booking.</p>
    </form>`, true);
}

const MESSAGES = { name: 'Enter your full name.', email: 'Enter a valid email address.', phone: 'Enter a phone number with 7 to 15 digits.' };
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
  if (details.name.length < 2) wrong.push('name');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(details.email)) wrong.push('email');
  if (!/^\+?[\d\s().-]+$/.test(details.phone) || !/^\d{7,15}$/.test(details.phone.replace(/\D/g, ''))) wrong.push('phone');
  markErrors(form, wrong);
  if (wrong.length) return;

  const slot = chosen, places = Number(data.places);
  const button = form.querySelector('[type=submit]');
  const problem = form.querySelector('#bk-form-err');
  button.disabled = true;
  button.textContent = 'Booking…';
  problem.textContent = '';
  let status = 0, answer = {};
  try {
    const res = await fetch('/api/book', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: slot.id, ...details, places, website: data.website }) });
    status = res.status;
    answer = await res.json();
  } catch { /* handled below as "we can't tell" */ }

  if (answer.left !== undefined) {
    slot.left = answer.left;
    if (!slot.left) slot.state = 'full';
  }
  if (answer.error === 'closed') slot.state = 'closed';
  if (chosen !== slot || !box.open) return; // the customer moved on meanwhile

  if (status === 200 && answer.status) return showDone(slot, places, answer.status);
  if (answer.error === 'full') {
    return showClasses(slot.left ? `Only ${placesText(slot.left)} in that class now. Pick it again for fewer people, or choose another.` : 'That class has just filled up. Please choose another.');
  }
  if (answer.error === 'closed') return showClasses('Online booking for that class has closed. Please choose another.');
  button.disabled = false;
  button.textContent = 'Confirm booking';
  if (answer.fields) return markErrors(form, answer.fields);
  if (status === 429) { problem.textContent = 'Too many tries. Wait a minute, then try again.'; return; }
  if (answer.error === 'refused') {
    problem.innerHTML = `Nothing was booked. <a href="${WIX}/${slot.slug ? 'booking-calendar/' + encodeURIComponent(slot.slug) + '?from=wai-fitness' : 'book-online'}" data-direct>Book this class on our Wix page</a> or <a href="${WHATSAPP}">message us on WhatsApp</a>.`;
    return;
  }
  problem.innerHTML = `We couldn’t confirm this booking. Before you try again, check your email or <a href="${WHATSAPP}">ask us on WhatsApp</a>.`;
}

function showDone(slot, places, status) {
  const people = places === 1 ? '1 person' : `${places} people`;
  const cost = slot.price ? `Rs ${(slot.price * places).toLocaleString('en-US')} to pay at the studio` : 'Free';
  screen(status === 'pending' ? 'Request received' : 'You’re booked',
    `${pick(slot)}<br>${people}. ${cost}.</div>
    <p>${status === 'pending' ? 'The coach will confirm your place.' : `Your place is saved under ${esc(details.name)}.`}</p>
    <p class="bk-soft">Route des Gorges, Petite Rivière Noire. To change or cancel, <a href="${WHATSAPP}">message us on WhatsApp</a>.</p>
    <div class="btns"><button type="button" class="btn m" data-close>Done</button><button type="button" class="btn g" data-all>Book another class</button></div>`);
}

async function open(classSlug = '') {
  opener = document.activeElement;
  slug = classSlug;
  day = '';
  box.showModal();
  document.documentElement.classList.add('bk-open');
  if (slots) showClasses();
  else screen('Book a class', '<p>Loading classes…</p>');
  try {
    await load();
    if (box.open && !chosen && title.textContent === 'Book a class') showClasses();
  } catch {
    if (!slots) screen('Book a class', `<p>We can’t load the classes right now. You can still book here:</p><div class="btns"><a class="btn m" href="${WIX}/book-online" data-direct>Open the booking page</a><a class="btn g" href="${WHATSAPP}">WhatsApp us</a></div>`);
  }
}

// Keep the buttons as plain links unless live places are available.
const fromHash = () => {
  if (location.hash !== '#book' || box.open) return;
  if (slots?.some(s => dateOf(s) <= soon())) open();
  else location.replace('#timetable'); // no window to show: go to the class picker and timetable
};
const ready = load().catch(() => {}).then(fromHash);

document.addEventListener('click', e => {
  const link = e.target.closest?.('a');
  if (!slots || !link || !link.href.startsWith(WIX) || 'direct' in link.dataset || e.button || e.metaKey || e.ctrlKey || e.shiftKey) return;
  const wanted = link.href.match(/\/(?:service-page|booking-calendar)\/([^/?#]+)/)?.[1];
  if (!slots.some(s => (wanted ? s.slug === wanted : dateOf(s) <= soon()))) return;
  e.preventDefault();
  e.stopPropagation(); // the page would otherwise show "Opening…" on the button, as if it left for Wix
  open(wanted);
}, true);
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
box.addEventListener('submit', e => { e.preventDefault(); send(e.target); });
box.addEventListener('close', () => {
  chosen = null;
  document.documentElement.classList.remove('bk-open');
  if (location.hash === '#book') history.replaceState(null, '', location.pathname + location.search);
  opener?.focus?.();
});
}
