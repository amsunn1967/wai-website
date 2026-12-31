// POST /api/book: books places in one class. A full class can't be booked:
// the places are checked here, and Wix checks them again when it confirms.
import { configured, json, listSlots, wix, WixError } from '../lib/wix.mjs';

const FULL = new Set(['SESSION_CAPACITY_EXCEEDED', 'SLOT_NOT_AVAILABLE']);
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

// Pays for a new booking with the client's own class pack, as Wix's checkout does. Nothing is taken from the
// pack before the last call; `charging` runs just before it. Returns false if the client has no usable pack.
async function payWithPack(bookingId, client, token, charging) {
  const { checkout } = await wix('/ecom/v1/checkouts', {
    channelType: 'WEB',
    lineItems: [{ quantity: 1, catalogReference: { appId: BOOKINGS_APP, catalogItemId: bookingId } }],
    checkoutInfo: { buyerInfo: { email: client.email }, billingInfo: { contactDetails: { firstName: client.firstName, lastName: client.lastName } } },
  }, token);
  const pack = checkout.membershipOptions?.selectedMemberships?.memberships?.[0];
  if (!pack) return false;
  const { orderId } = await wix(`/ecom/v1/checkouts/${checkout.id}/create-order`, {}, token);
  charging();
  await wix('/ecom/v1/order-billing/charge-order', {
    orderId,
    memberId: client.memberId,
    memberships: [{ lineItemId: checkout.lineItems[0].id, membershipIdentifier: { existingMembership: { appId: pack.appId, membershipId: pack.id } } }],
  }, token);
  return true;
}

// Wix confirms a booking paid with a pack a moment after the payment.
async function confirmed(bookingId, token) {
  for (let tries = 0; tries < 8; tries++) {
    const found = await wix('/_api/bookings-reader/v2/extended-bookings/query', { query: { filter: { id: bookingId } } }, token);
    const status = found.extendedBookings?.[0]?.booking?.status;
    if (status === 'CONFIRMED' || status === 'PENDING') return status;
    await new Promise(done => setTimeout(done, 700));
  }
  throw new Error('paid with a pack but not confirmed');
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
    if (!slot || slot.state === 'closed') return json({ error: 'closed' }, 409);
    if (places > slot.perBooking) return json({ error: 'invalid', fields: ['places'] }, 400);
    if (token && (!slot.pack || places !== 1)) return json({ error: 'no_pack' }, 409);
    if (slot.left < places) return json({ error: 'full', left: slot.left }, 409);

    const { booking } = await wix('/bookings/v2/bookings', {
      booking: {
        bookedEntity: { slot: { eventId: slot.id, serviceId: slot.serviceId } },
        totalParticipants: places,
        selectedPaymentOption: token ? 'MEMBERSHIP' : 'OFFLINE',
      },
      formSubmission: { first_name: firstName, last_name: rest.join(' '), email, phone, fit_to_train_ebc1: true, waiver_accepted_c4bf: true },
      sendSmsReminder: false, // SMS is a paid Wix extra
      // A free class has no payment option to match, so Wix shouldn't reject on that. Clients may not set this.
      ...!token && { flowControlSettings: { skipSelectedPaymentOptionValidation: true } },
    }, token);

    if (token) {
      const client = { memberId: text(input.memberId, 36), email, firstName, lastName: rest.join(' ') };
      if (!await payWithPack(booking.id, client, token, () => { confirming = true; })) return json({ error: 'no_pack' }, 409);
      return json({ status: (await confirmed(booking.id, token)).toLowerCase(), left: slot.left - places });
    }

    confirming = true;
    // With NOT_PAID, Wix declines the booking if someone else took the last place meanwhile.
    const { booking: result } = await wix(`/bookings/v2/confirmation/${booking.id}:confirmOrDecline`, { paymentStatus: 'NOT_PAID' });
    if (result?.status === 'DECLINED') return json({ error: 'full', left: 0 }, 409);
    if (result?.status !== 'CONFIRMED' && result?.status !== 'PENDING') throw new Error(`unexpected status ${result?.status}`);
    return json({ status: result.status.toLowerCase(), left: slot.left - places });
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
