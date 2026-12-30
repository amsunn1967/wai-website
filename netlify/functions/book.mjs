// POST /api/book: books places in one class. A full class can't be booked:
// the places are checked here, and Wix checks them again when it confirms.
import { configured, json, listSlots, wix, WixError } from '../lib/wix.mjs';

const FULL = new Set(['SESSION_CAPACITY_EXCEEDED', 'SLOT_NOT_AVAILABLE']);
const text = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

export default async req => {
  if (!configured()) return json({ error: 'not_configured' }, 503);

  const input = await req.json().catch(() => null);
  if (!input || typeof input !== 'object') return json({ error: 'invalid' }, 400);
  if (input.website) return json({ error: 'invalid' }, 400); // hidden field: only bots fill it in

  const name = text(input.name, 80);
  const email = text(input.email, 120);
  const phone = text(input.phone, 30);
  const places = Number(input.places);
  const fields = [];
  if (name.length < 2) fields.push('name');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fields.push('email');
  if (!/^\+?[\d\s().-]+$/.test(phone) || !/^\d{7,15}$/.test(phone.replace(/\D/g, ''))) fields.push('phone');
  if (!Number.isInteger(places) || places < 1) fields.push('places');
  if (fields.length) return json({ error: 'invalid', fields }, 400);

  let confirming = false; // until then nothing can have been booked
  try {
    const slot = (await listSlots()).find(s => s.id === input.id);
    if (!slot || slot.state === 'closed') return json({ error: 'closed' }, 409);
    if (places > slot.perBooking) return json({ error: 'invalid', fields: ['places'] }, 400);
    if (slot.left < places) return json({ error: 'full', left: slot.left }, 409);

    const [firstName, ...rest] = name.split(/\s+/);
    const { booking } = await wix('/bookings/v2/bookings', {
      booking: {
        bookedEntity: { slot: { eventId: slot.id, serviceId: slot.serviceId } },
        contactDetails: { firstName, lastName: rest.join(' '), email, phone },
        additionalFields: [],
        totalParticipants: places,
        selectedPaymentOption: 'OFFLINE',
      },
      sendSmsReminder: false, // SMS is a paid Wix extra
      // A free class has no payment option to match, so Wix shouldn't reject on that.
      flowControlSettings: { skipSelectedPaymentOptionValidation: true },
    });

    confirming = true;
    // With NOT_PAID, Wix declines the booking if someone else took the last place meanwhile.
    const { booking: result } = await wix(`/bookings/v2/confirmation/${booking.id}:confirmOrDecline`, { paymentStatus: 'NOT_PAID' });
    if (result?.status === 'DECLINED') return json({ error: 'full', left: 0 }, 409);
    if (result?.status !== 'CONFIRMED' && result?.status !== 'PENDING') throw new Error(`unexpected status ${result?.status}`);
    return json({ status: result.status.toLowerCase(), left: slot.left - places });
  } catch (err) {
    if (err instanceof WixError && FULL.has(err.code)) return json({ error: 'full', left: 0 }, 409);
    if (err instanceof WixError && err.code === 'BOOKING_POLICY_VIOLATION') return json({ error: 'closed' }, 409);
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
