const BASE_URL = 'https://api.seatgeek.com/2';

// External IDs are prefixed so SeatGeek rows can never collide with Ticketmaster rows.
const PREFIX = 'sg:';

// Fetches one page of events from the SeatGeek Platform API.
// `page` is 0-based to match the Ticketmaster service; SeatGeek itself is 1-based.
export async function fetchEventsPage({ lat, lng, radiusKm = 50, page = 0, size = 100, clientId }) {
  const key = clientId || process.env.SEATGEEK_CLIENT_ID;
  if (!key) throw new Error('SEATGEEK_CLIENT_ID is not set');

  const url = new URL(`${BASE_URL}/events`);
  url.searchParams.set('client_id', key);
  url.searchParams.set('lat', String(lat));
  url.searchParams.set('lon', String(lng));
  url.searchParams.set('range', `${Math.round(radiusKm)}km`);
  url.searchParams.set('per_page', String(size));
  url.searchParams.set('page', String(page + 1));
  url.searchParams.set('sort', 'datetime_utc.asc');

  const res = await fetch(url);
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`SeatGeek request failed (${res.status}): ${body.slice(0, 200)}`);
  }
  const body = await res.json();
  const total = body.meta?.total ?? 0;
  const perPage = body.meta?.per_page || size;
  return {
    events: (body.events || []).map(normalizeEvent).filter(Boolean),
    totalPages: Math.ceil(total / perPage),
  };
}

function titleCase(s) {
  return s.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

// Picks a broad, human-readable category (e.g. "Concert", "Sports", "Theater").
function pickCategory(raw) {
  const tax = raw.taxonomies?.find((t) => t.parent_id == null) || raw.taxonomies?.[0];
  const name = tax?.name || raw.type;
  if (!name) return null;
  return { externalId: `${PREFIX}${tax?.id ?? name}`, name: titleCase(name) };
}

function pickImage(performers = []) {
  const p = performers.find((x) => x.primary) || performers[0];
  return p?.images?.huge || p?.image || null;
}

// Converts a raw SeatGeek event into the same shape the Ticketmaster service produces.
// Returns null for events without a usable venue location.
export function normalizeEvent(raw) {
  const venue = raw.venue;
  const lng = Number(venue?.location?.lon);
  const lat = Number(venue?.location?.lat);
  if (!venue || !Number.isFinite(lng) || !Number.isFinite(lat)) return null;

  const stats = raw.stats || {};
  const hasPrice = stats.lowest_price != null || stats.highest_price != null;

  return {
    externalId: `${PREFIX}${raw.id}`,
    name: raw.title || raw.short_title,
    description: raw.description || null,
    url: raw.url || null,
    imageUrl: pickImage(raw.performers),
    // datetime_utc has no zone suffix; mark it as UTC so Postgres stores the right instant.
    startsAt: raw.datetime_utc ? `${raw.datetime_utc}Z` : raw.datetime_local || null,
    priceMin: stats.lowest_price ?? null,
    priceMax: stats.highest_price ?? null,
    currency: hasPrice ? 'USD' : null,
    category: pickCategory(raw),
    venue: {
      externalId: `${PREFIX}${venue.id}`,
      name: venue.name,
      address: venue.address || null,
      city: venue.city || null,
      state: venue.state || null,
      postalCode: venue.postal_code || null,
      lng,
      lat,
    },
  };
}
