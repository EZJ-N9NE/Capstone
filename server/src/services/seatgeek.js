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

// SeatGeek's top-level taxonomy only has three values (concert, theater, sports), which
// lumps almost everything together. Instead we map each event to one of our own categories
// using its `type`, its sport taxonomy, and (for concerts) the primary performer's genre.

// Performer genre slug -> music category.
const GENRE_CATEGORIES = {
  rock: 'Rock', 'hard-rock': 'Rock', 'classic-rock': 'Rock', alternative: 'Rock',
  indie: 'Rock', punk: 'Rock', metal: 'Rock', emo: 'Rock', grunge: 'Rock',
  pop: 'Pop',
  'hip-hop': 'Hip-Hop & R&B', rap: 'Hip-Hop & R&B', rnb: 'Hip-Hop & R&B',
  soul: 'Hip-Hop & R&B', funk: 'Hip-Hop & R&B',
  electronic: 'Electronic & Dance', techno: 'Electronic & Dance', house: 'Electronic & Dance',
  edm: 'Electronic & Dance', dubstep: 'Electronic & Dance', trance: 'Electronic & Dance',
  country: 'Country & Folk', folk: 'Country & Folk', bluegrass: 'Country & Folk',
  jazz: 'Jazz & Blues', blues: 'Jazz & Blues',
  latin: 'Latin', reggaeton: 'Latin', reggae: 'Latin',
};

// Event type (or any taxonomy name on the event) -> category, checked before the fallbacks.
const TYPE_CATEGORIES = {
  music_festival: 'Festivals',
  broadway: 'Broadway & Musicals', broadway_tickets_national: 'Broadway & Musicals',
  comedy: 'Comedy',
  dance: 'Dance', dance_performance_tour: 'Dance',
  classical: 'Classical & Opera', orchestral: 'Classical & Opera',
  opera: 'Classical & Opera', vocal: 'Classical & Opera',
  family: 'Family', circus: 'Family', cirque_du_soleil: 'Family', disney_on_ice: 'Family',
  film: 'Film', entertainment: 'Shows & Entertainment',
  monster_truck: 'Motorsports',
};

// Second-level sports taxonomy -> category.
const SPORT_CATEGORIES = {
  basketball: 'Basketball', hockey: 'Hockey', football: 'Football', baseball: 'Baseball',
  soccer: 'Soccer', volleyball: 'Volleyball', golf: 'Golf', tennis: 'Tennis',
  fighting: 'Combat Sports', auto_racing: 'Motorsports', animal_sports: 'Rodeo & Horse Racing',
};

const TOP_LEVEL_FALLBACKS = { concert: 'Live Music', theater: 'Theater', sports: 'Sports' };

function primaryGenre(performers = []) {
  for (const p of [...performers].sort((a, b) => Number(!!b.primary) - Number(!!a.primary))) {
    const g = p.genres?.find((x) => x.primary) || p.genres?.[0];
    if (g?.slug) return g.slug;
  }
  return null;
}

export function categorize(raw) {
  const taxonomies = raw.taxonomies || [];
  const names = [raw.type, ...taxonomies.map((t) => t.name)].filter(Boolean);

  for (const n of names) if (TYPE_CATEGORIES[n]) return TYPE_CATEGORIES[n];

  const topTax = taxonomies.find((t) => t.parent_id == null);
  const top = topTax?.name || (raw.type === 'concert' ? 'concert' : null);

  if (top === 'concert') {
    return GENRE_CATEGORIES[primaryGenre(raw.performers)] || TOP_LEVEL_FALLBACKS.concert;
  }
  if (top === 'sports') {
    const sport = taxonomies.find((t) => t.parent_id === topTax.id);
    return SPORT_CATEGORIES[sport?.name] || TOP_LEVEL_FALLBACKS.sports;
  }
  return TOP_LEVEL_FALLBACKS[top] || (raw.type ? 'Other' : null);
}

const slugify = (s) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function pickCategory(raw) {
  const name = categorize(raw);
  return name ? { externalId: `cat:${slugify(name)}`, name } : null;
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
