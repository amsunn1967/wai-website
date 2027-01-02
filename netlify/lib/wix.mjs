// Shared helpers for the booking functions. Wix Bookings is the single source of
// truth for classes, prices, the maximum places per class and who has booked.
//
// Two values must be set in Netlify (Project configuration > Environment variables):
//   WIX_API_KEY  a Wix API key with access to Wix Bookings on the WAI site (secret)
//   WIX_SITE_ID  the id of the Wix site that holds the bookings
export const TIME_ZONE = 'Indian/Mauritius';
export const DAYS_AHEAD = 42; // six weeks, as in the Wix booking policy (limitEarlyBookingPolicy, 60480 minutes)
const STAFF = '1cd44cf8-756f-41c3-bd90-3e2ffcaf1155'; // Wix's resource type for staff members

export const configured = () => Boolean(process.env.WIX_API_KEY && process.env.WIX_SITE_ID);

export class WixError extends Error {
  constructor(status, code, fields = []) {
    super(`Wix answered ${status} ${code}`);
    this.status = status;
    this.code = code;
    this.fields = fields; // the booking form fields that Wix didn't accept
  }
}

// With `token`, a visitor's or a signed-in client's, Wix treats the call as theirs. 'none' sends no login.
export async function wix(path, body, token = '') {
  const res = await fetch('https://www.wixapis.com' + path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? token !== 'none' && { Authorization: token } : { Authorization: process.env.WIX_API_KEY, 'wix-site-id': process.env.WIX_SITE_ID }),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const { applicationError: app, validationError: invalid } = data?.details || {};
    const wrong = [app, ...(invalid?.fieldViolations || [])].flatMap(x => x?.data?.formViolations || []);
    throw new WixError(res.status, app?.code || '', [...new Set(wrong.map(v => v.fieldName))]);
  }
  return data;
}

export const json = (body, status = 200, headers = {}) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } });

// "2026-12-24T18:00:00" as the clock on the wall shows it in Mauritius (UTC+4, no DST)
const localTime = ms => new Date(ms + 4 * 3600e3).toISOString().slice(0, 19);

// Every upcoming class that customers may see, with its places.
export async function listSlots() {
  const now = Date.now();
  const window = {
    fromLocalDate: localTime(now),
    toLocalDate: localTime(now + DAYS_AHEAD * 864e5),
    timeZone: TIME_ZONE,
    includeNonBookable: true,
    cursorPaging: { limit: 500 },
  };
  const [{ services = [] }, { timeSlots = [] }] = await Promise.all([
    wix('/bookings/v2/services/query', { query: { filter: { hidden: { $eq: false } }, paging: { limit: 100 } } }),
    wix('/_api/service-availability/v2/time-slots/event', window),
  ]);
  const byId = new Map(services.filter(s => s.type === 'CLASS').map(s => [s.id, s]));

  return timeSlots.flatMap(slot => {
    const service = byId.get(slot.serviceId);
    const eventId = slot.eventInfo?.eventId;
    // Skip hidden classes, cancelled sessions and classes that are by invitation only.
    if (!service || !eventId || slot.nonBookableReasons?.eventCancelled || slot.bookingPolicyViolations?.bookOnlineDisabled) return [];
    const left = Math.max(0, slot.bookableCapacity ?? slot.remainingCapacity ?? 0);
    const price = service.payment?.fixed?.price;
    const policy = service.bookingPolicy?.participantsPolicy;
    // Wix's booking policy may open each class only some days before it starts. Without that limit, no class is 'early'.
    const early = slot.bookingPolicyViolations?.tooEarlyToBook === true;
    const ahead = service.bookingPolicy?.limitEarlyBookingPolicy?.earliestBookingInMinutes;
    return [{
      id: eventId,
      serviceId: service.id,
      name: service.name,
      slug: service.mainSlug?.name || '',
      space: slot.location?.name || '', // the Wix location the session is in
      coach: slot.availableResources?.find(r => r.resourceTypeId === STAFF)?.resources?.[0]?.name || '',
      start: slot.localStartDate,
      end: slot.localEndDate,
      total: slot.totalCapacity,
      left,
      // Wix's booking policy: how many people one booking may include
      perBooking: policy?.enabled ? policy.maxParticipantsPerBooking : 1,
      price: price ? Number(price.value) : 0,
      pack: Boolean(service.payment?.options?.pricingPlan), // class packs cover it
      waitlist: slot.eventInfo.waitingList?.remainingCapacity > 0,
      ...(early && ahead && { opens: new Date(Date.parse(slot.localStartDate + 'Z') - ahead * 6e4).toISOString().slice(0, 19) }), // when booking opens, Mauritius time
      state: early ? 'early' : left === 0 ? 'full' : slot.bookable ? 'open' : 'closed',
    }];
  });
}
