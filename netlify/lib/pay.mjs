// Money records in Wix, made from /team/ by the Executive Team and the head coach (../functions/pay.mjs): sell a class pack, mark a pack or a class as paid.
// Nothing here takes money. It writes down what was received at the studio, as the Wix dashboard does.
const BOOKINGS_APP = '13d21c63-b5ec-5912-8397-c3a5ddb27a97';
import { BY_COACH } from './coachpay.mjs';
export const HOW = { cash: 'Cash', card: 'Card', juice: 'MCB Juice', transfer: 'Bank transfer' };
const local = utc => utc ? new Date(+new Date(utc) + 4 * 3600e3).toISOString().slice(0, 16) : ''; // Mauritius time
const problem = code => Object.assign(new Error(code), { code });
const price = o => +o.pricing?.prices?.[0]?.price?.total || 0;

// The packs on sale, with the price as it is in Wix now
export async function plans(call) {
  const r = await call('POST', '/pricing-plans/v3/plans/query', { query: { cursorPaging: { limit: 100 } } });
  return (r.plans || []).filter(p => p.status === 'ACTIVE' && !p.archived).map(p => ({ id: p.id, name: p.name, about: p.description || '', price: +p.pricingVariants?.[0]?.pricingStrategies?.[0]?.flatRate?.amount || 0 }))
    .filter(p => p.price > 0).sort((a, b) => a.price - b.price);
}
// A pack that this client bought in the last 24 hours, so that two people do not write down the same sale
export async function recentPack(call, member) {
  const r = await call('GET', `/pricing-plans/v2/orders?buyerIds=${member}&limit=50&sorting.fieldName=createdDate&sorting.order=DESC`);
  const o = (r.orders || []).find(o => o.status !== 'CANCELED' && Date.now() - new Date(o.createdDate) < 864e5);
  return o && { name: o.planName || 'Pack', at: local(o.createdDate) };
}
export async function sell(call, member, plan, paid) {
  const { order: o } = await call('POST', '/pricing-plans/v2/checkout/orders/offline', { planId: plan.id, memberId: member, paid });
  // the number of classes left is ready some seconds later, so the page says "no count yet" until then
  return { id: o.id, name: o.planName || plan.name, bought: local(o.createdDate || new Date()).slice(0, 10), until: local(o.endDate).slice(0, 10), open: true, paid, left: null, of: null, price: plan.price };
}

// What is still to pay for one pack, or a reason why it can't be marked as paid: gone, paid, hand (only possible in Wix itself)
export async function owedPack(call, id) {
  const { order: o } = await call('GET', `/pricing-plans/v2/orders/${id}`);
  if (!o || ['CANCELED', 'DRAFT'].includes(o.status)) throw problem('gone');
  if (o.lastPaymentStatus === 'PAID') throw problem('paid');
  if (o.type !== 'OFFLINE' || o.lastPaymentStatus !== 'UNPAID' || !price(o)) throw problem('hand');
  return { item: o.planName || 'Pack', amount: price(o), member: o.buyer?.memberId };
}
export const payPack = (call, id) => call('POST', `/pricing-plans/v2/orders/${id}/mark-as-paid`, {});

// The same for one booked class. The amount is the open balance of its order, so a booking for two people counts twice
export async function owedClass(call, id) {
  const r = await call('POST', '/bookings/bookings-reader/v2/extended-bookings/query', { query: { filter: { id } } }), b = r.extendedBookings?.[0]?.booking;
  if (!b || b.status !== 'CONFIRMED') throw problem('gone');
  if (['PAID', 'EXEMPT'].includes(b.paymentStatus)) throw problem('paid');
  const s = await call('POST', '/ecom/v1/orders/search', { search: { filter: { 'lineItems.catalogReference.catalogItemId': id }, cursorPaging: { limit: 5 } } });
  const orders = (s.orders || []).filter(o => o.status === 'APPROVED' && o.lineItems?.some(l => l.catalogReference?.catalogItemId === id && l.catalogReference.appId === BOOKINGS_APP));
  if (orders.length !== 1 || orders[0].lineItems.length !== 1) throw problem('hand');
  const [o] = orders, amount = +o.balanceSummary?.balance?.amount || 0;
  if (o.paymentStatus === 'PAID' || amount < 0) throw problem('paid');
  if (b.paymentStatus === 'REFUNDED' || !amount || +o.balanceSummary.pending?.amount) throw problem('hand');
  return { item: b.bookedEntity?.title || 'Class', start: local(b.startDate), amount, order: o.id, event: b.bookedEntity?.slot?.eventId, client: [b.contactDetails?.firstName, b.contactDetails?.lastName].filter(Boolean).join(' ') };
}
// byCoach: the coach has the money, not WAI. The reports find that back by the name of the payment method (wixmonth.mjs)
export const payClass = (call, id, owed, how, byCoach) => call('POST', `/ecom/v1/payments/orders/${owed.order}/add-payment`, { payments: [{ amount: { amount: owed.amount.toFixed(2) }, refundDisabled: false, status: 'APPROVED',
  // Wix refuses the same number twice, but not when two requests arrive together (tried on 1 Jan 2027: it wrote down both). The lock in ../functions/pay.mjs is for that
  regularPaymentDetails: { offlinePayment: true, status: 'APPROVED', gatewayTransactionId: 'wai-' + id, paymentMethodName: { buyerLanguageName: byCoach ? `${BY_COACH} (${HOW[how]})` : HOW[how] } } }] });
