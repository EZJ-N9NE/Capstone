const BASE_URL = 'https://api.seatgeek.com/2';

// External IDs are prefixed so SeatGeek rows can't collide with rows from any other source.
const PREFIX = 'sg:';

// SeatGeek returns at most 100 events per page and at most 100 pages per query,
// so a single query can never see more than 10,000 events. Callers that need more
// should split the query into smaller date windows (see `from` / `to`).
export const MAX_PAGE_SIZE = 100;
export const MAX_RESULTS_PER_QUERY = 10_000;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// SeatGeek expects naive UTC timestamps like 2026-11-27T00:00:00.
const toSgTime = (d) => d.toISOString().slice(0, 19);

// Fetches one page of events from the SeatGeek Platform API.
// `page` is 0-based for the caller; SeatGeek itself is 1-based.
// `from` (inclusive) and `to` (exclusive) are optional Date bounds on the start time.
export async function fetchEventsPage({
  lat, lng, radiusKm = 50, page = 0, size = MAX_PAGE_SIZE, from, to, clientId,
}) {
  const key = clientId || process.env.SEATGEEK_CLIENT_ID;
  if (!key) throw new Error('SEATGEEK_CLIENT_ID is not set');

  const url = new URL(`${BASE_URL}/events`);
  url.searchParams.set('client_id', key);
  url.searchParams.set('lat', String(lat));
  url.searchParams.set('lon', String(lng));
  url.searchParams.set('range', `${Math.round(radiusKm)}km`);
  url.searchParams.set('per_page', String(Math.min(size, MAX_PAGE_SIZE)));
  url.searchParams.set('page', String(page + 1));
  url.searchParams.set('sort', 'datetime_utc.asc');
  if (from) url.searchParams.set('datetime_utc.gte', toSgTime(from));
  if (to) url.searchParams.set('datetime_utc.lt', toSgTime(to));

  // Retry rate limits and transient server errors with backoff.
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url);
    if (res.ok) {
      const body = await res.json();
      const total = body.meta?.total ?? 0;
      const perPage = body.meta?.per_page || size;
      return {
        events: (body.events || []).map(normalizeEvent).filter(Boolean),
        total,
        totalPages: Math.ceil(total / perPage),
      };
    }
    const retryable = res.status === 429 || res.status >= 500;
    if (!retryable || attempt >= 4) {
      const body = await res.text();
      throw new Error(`SeatGeek request failed (${res.status}): ${body.slice(0, 200)}`);
    }
    await sleep(1000 * 2 ** attempt);
  }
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

// Converts a raw SeatGeek event into the shape the ingest script stores.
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
