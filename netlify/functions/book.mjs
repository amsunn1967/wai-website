// POST /api/book: books places in one class. A full class can't be booked:
// the places are checked here, and Wix checks them again when it confirms.
import { configured, json, listSlots, wix, WixError } from '../lib/wix.mjs';

const FULL = new Set(['SESSION_CAPACITY_EXCEEDED', 'SLOT_NOT_AVAILABLE', 'FULL_OUT_OF_STOCK']);
// The fields of the Wix booking form (keys as set there) and ours. Wix refuses a booking without both ticks,
// and keeps the answers on the booking. New waiver wording: change it in Wix, in /waiver and in booking.js.
const FORM = { first_name: 'name', last_name: 'name', email: 'email', phone: 'phone', fit_to_train_ebc1: 'fit', waiver_accepted_c4bf: 'waiver' };

// Wix only takes numbers like +23051234567. A number without a country code is read as a Mauritian one.
function fullNumber(phone) {
  if (!/^\+?[\d\s().-]+$/.test(phone)) return '';
  const digits = phone.replace(/\D/g, '');
  if (phone.startsWith('+')) return '+' + digits;
  if (digits.startsWith('00')) return '+' + digits.slice(2);
  if (/^([57]\d{7}|[2-8]\d{6})$/.test(digits)) return '+230' + digits;
  return /^230\d{7,8}$/.test(digits) ? '+' + digits : '';
}

const BOOKINGS_APP = '13d21c63-b5ec-5912-8397-c3a5ddb27a97';
const SITE_CLIENT = 'e55fdbb3-f7a9-4b75-8516-122397bbe1a5'; // "WAI website sign-in" in Wix, Headless Settings. A public number, not a key

// Bookings are made as a visitor (or as the signed-in client) through Wix's own checkout, like on the Wix page.
// Bookings made with the site's key send no emails, neither to the customer nor to the studio.
const visitor = async () => (await wix('/oauth2/token', { clientId: SITE_CLIENT, grantType: 'anonymous' }, 'none')).access_token;

// `committing` runs just before the call that makes the booking final; if anything fails earlier, nothing is
// booked or taken from a pack. Returns false if the client wants to use a pack but has no usable one.
async function checkOut(bookingId, client, token, withPack, committing) {
  const { checkout } = await wix('/ecom/v1/checkouts', {
    channelType: 'WEB',
    lineItems: [{ quantity: 1, catalogReference: { appId: BOOKINGS_APP, catalogItemId: bookingId } }],
    checkoutInfo: { buyerInfo: { email: client.email }, billingInfo: { contactDetails: { firstName: client.firstName, lastName: client.lastName, phone: client.phone } } },
  }, token);
  const pack = checkout.membershipOptions?.selectedMemberships?.memberships?.[0];
  if (withPack && !pack) return false;
  if (!withPack) committing();
  const { orderId } = await wix(`/ecom/v1/checkouts/${checkout.id}/create-order`, {}, token);
  if (!withPack) return true;
  committing();
  await wix('/ecom/v1/order-billing/charge-order', {
    orderId,
    memberId: client.memberId,
    memberships: [{ lineItemId: checkout.lineItems[0].id, membershipIdentifier: { existingMembership: { appId: pack.appId, membershipId: pack.id } } }],
  }, token);
  return true;
}

// Wix settles the booking a few seconds after the order: confirmed, or declined if someone else took the last place.
async function outcome(bookingId, token) {
  for (let tries = 0; tries < 10; tries++) {
    // A failed look says nothing about the booking, so look again instead of calling it refused.
    const found = await wix('/_api/bookings-reader/v2/extended-bookings/query', { query: { filter: { id: bookingId } } }, token).catch(() => null);
    const status = found?.extendedBookings?.[0]?.booking?.status;
    if (status && status !== 'CREATED') return status;
    await new Promise(done => setTimeout(done, 700));
  }
  throw new Error('ordered but not confirmed in time');
}

// Whose pack it is comes from the login itself, never from what the page sends
async function memberOf(token) {
  const res = await fetch('https://www.wixapis.com/members/v1/members/my', { headers: { Authorization: token }, signal: AbortSignal.timeout(8000) });
  const id = res.ok && (await res.json()).member?.id;
  if (!id) throw new WixError(res.ok ? 401 : res.status, 'MEMBER');
  return id;
}

const text = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

export default async req => {
  if (!configured()) return json({ error: 'not_configured' }, 503);

  const input = await req.json().catch(() => null);
  if (!input || typeof input !== 'object') return json({ error: 'invalid' }, 400);
  if (input.website) return json({ error: 'invalid' }, 400); // hidden field: only bots fill it in

  const name = text(input.name, 80);
  const email = text(input.email, 120);
  const phone = fullNumber(text(input.phone, 30));
  const places = Number(input.places);
  const token = input.pay === 'pack' ? text(input.token, 5000) : ''; // a signed-in client who uses a class pack
  const fields = [];
  const [firstName, ...rest] = name.split(/\s+/);
  if (!firstName || !rest.length) fields.push('name'); // Wix needs a first and a last name
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fields.push('email');
  if (!/^\+\d{7,15}$/.test(phone)) fields.push('phone');
  if (input.fit !== true) fields.push('fit');
  if (input.waiver !== true) fields.push('waiver');
  if (!Number.isInteger(places) || places < 1) fields.push('places');
  if (input.pay === 'pack' && !token) return json({ error: 'signed_out' }, 401); // never book it as unpaid instead
  if (fields.length) return json({ error: 'invalid', fields }, 400);

  let confirming = false; // until then nothing can have been booked
  try {
    const slot = (await listSlots()).find(s => s.id === input.id);
    if (!slot || slot.state === 'closed' || slot.state === 'early') return json({ error: 'closed' }, 409);
    if (places > slot.perBooking) return json({ error: 'invalid', fields: ['places'] }, 400);
    if (token && (!slot.pack || places !== 1)) return json({ error: 'no_pack' }, 409);
    if (slot.left < places) return json({ error: 'full', left: slot.left }, 409);

    const memberId = token ? await memberOf(token) : '';
    const as = token || await visitor();
    const { booking } = await wix('/bookings/v2/bookings', {
      booking: {
        bookedEntity: { slot: { eventId: slot.id, serviceId: slot.serviceId } },
        totalParticipants: places,
        selectedPaymentOption: token ? 'MEMBERSHIP' : 'OFFLINE',
      },
      formSubmission: { first_name: firstName, last_name: rest.join(' '), email, phone, fit_to_train_ebc1: true, waiver_accepted_c4bf: true },
      sendSmsReminder: false, // SMS is a paid Wix extra
      participantNotification: { notifyParticipants: true }, // without it Wix only emails the studio
    }, as);

    const client = { memberId, email, phone, firstName, lastName: rest.join(' ') };
    if (!await checkOut(booking.id, client, as, Boolean(token), () => { confirming = true; })) return json({ error: 'no_pack' }, 409);
    const status = await outcome(booking.id, as);
    if (status === 'DECLINED') return json({ error: 'full', left: 0 }, 409);
    if (status !== 'CONFIRMED' && status !== 'PENDING') throw new Error(`unexpected status ${status}`);
    return json({ status: status.toLowerCase(), left: slot.left - places });
  } catch (err) {
    if (err instanceof WixError && FULL.has(err.code)) return json({ error: 'full', left: 0 }, 409);
    if (err instanceof WixError && err.code === 'BOOKING_POLICY_VIOLATION') return json({ error: 'closed' }, 409);
    if (token && err.status === 401 && !confirming) return json({ error: 'signed_out' }, 401);
    const wrong = err instanceof WixError ? [...new Set(err.fields.map(f => FORM[f]).filter(Boolean))] : [];
    // Only when every problem is one that the customer can correct; anything else goes to the Wix page.
    if (wrong.length && err.fields.every(f => FORM[f])) return json({ error: 'invalid', fields: wrong }, 400);
    console.error('book:', err.message); // never log the customer's details
    // "refused": certainly not booked, so the customer can safely book on Wix instead.
    // Otherwise the booking may have gone through, and trying again could book twice.
    const refused = !confirming || (err instanceof WixError && err.status < 500);
    return json({ error: refused ? 'refused' : 'unavailable' }, 502);
  }
};

export const config = {
  path: '/api/book',
  method: 'POST',
  rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
