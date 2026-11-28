/**
 * Loads upcoming SeatGeek events into the database, then deletes past events.
 *
 * Usage (from server/):
 *   npm run ingest                                         every city in cities.js
 *   npm run ingest -- --cities slc,abq                     specific cities
 *   npm run ingest -- --lat 40.76 --lng -111.89 --radius 50   one custom point
 *   npm run ingest -- --days 90                            next 90 days only (default 365)
 */

import 'dotenv/config';
import { pool, ensureSchema } from '../db.js';
import { ALL_CATEGORIES } from '../categories.js';
import { fetchEventsPage, MAX_PAGE_SIZE, MAX_RESULTS_PER_QUERY } from '../services/seatgeek.js';
import { CITIES } from './cities.js';

// Pause between SeatGeek requests.
const REQUEST_DELAY_MS = 250;
// Never split a date window smaller than one hour.
const MIN_WINDOW_MS = 60 * 60 * 1000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Reads --cities, --lat/--lng/--radius and --days from the command line. */
function parseArgs(argv) {
  const raw = {};
  for (let i = 0; i < argv.length; i += 2) raw[argv[i]?.replace(/^--/, '')] = argv[i + 1];

  const days = Number(raw.days ?? 365);
  if (raw.lat != null || raw.lng != null) {
    const lat = Number(raw.lat);
    const lng = Number(raw.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) throw new Error('--lat and --lng must both be numbers');
    return {
      days,
      areas: [{ slug: 'custom', name: `(${lat}, ${lng})`, lat, lng, radiusKm: Number(raw.radius ?? 50) }],
    };
  }

  const wanted = (raw.cities ?? 'all').toLowerCase();
  if (wanted === 'all') return { days, areas: CITIES };
  const slugs = wanted.split(',').map((s) => s.trim()).filter(Boolean);
  const unknown = slugs.filter((s) => !CITIES.some((c) => c.slug === s));
  if (unknown.length) {
    throw new Error(`Unknown city: ${unknown.join(', ')}. Known: ${CITIES.map((c) => c.slug).join(', ')}`);
  }
  return { days, areas: CITIES.filter((c) => slugs.includes(c.slug)) };
}

/** Makes the categories table match categories.js. Returns a name -> id map. */
async function syncCategories() {
  const ids = new Map();
  for (const c of ALL_CATEGORIES) {
    const { rows } = await pool.query(
      `INSERT INTO categories (name, external_id, parent_id) VALUES ($1, $2, $3)
        ON CONFLICT (name) DO UPDATE SET external_id = EXCLUDED.external_id, parent_id = EXCLUDED.parent_id
        RETURNING id`,
      [c.name, `cat:${c.name}`, c.parent ? ids.get(c.parent) : null],
    );
    ids.set(c.name, rows[0].id);
  }
  const removed = await pool.query('DELETE FROM categories WHERE NOT (id = ANY($1::int[]))', [[...ids.values()]]);
  if (removed.rowCount) console.log(`Removed ${removed.rowCount} old categories.`);
  return ids;
}

/** Inserts or updates a venue by external ID. Returns its id. */
async function upsertVenue(client, v) {
  const { rows } = await client.query(
    `INSERT INTO venues (external_id, name, address, city, state, postal_code, location)
      VALUES ($1, $2, $3, $4, $5, $6, ST_SetSRID(ST_MakePoint($7, $8), 4326)::geography)
      ON CONFLICT (external_id) DO UPDATE SET
        name = EXCLUDED.name, address = EXCLUDED.address, city = EXCLUDED.city,
        state = EXCLUDED.state, postal_code = EXCLUDED.postal_code, location = EXCLUDED.location
      RETURNING id`,
    [v.externalId, v.name, v.address, v.city, v.state, v.postalCode, v.lng, v.lat],
  );
  return rows[0].id;
}

/** Inserts or updates an event by external ID and replaces its categories. */
async function upsertEvent(client, e, venueId, categoryIds) {
  const { rows } = await client.query(
    `INSERT INTO events (external_id, name, description, url, image_url, starts_at,
      price_min, price_max, currency, venue_id)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      ON CONFLICT (external_id) DO UPDATE SET
        name = EXCLUDED.name, description = EXCLUDED.description, url = EXCLUDED.url,
        image_url = EXCLUDED.image_url, starts_at = EXCLUDED.starts_at,
        price_min = EXCLUDED.price_min, price_max = EXCLUDED.price_max, currency = EXCLUDED.currency,
        venue_id = EXCLUDED.venue_id, updated_at = now()
      RETURNING id`,
    [e.externalId, e.name, e.description, e.url, e.imageUrl, e.startsAt,
      e.priceMin, e.priceMax, e.currency, venueId],
  );
  const eventId = rows[0].id;
  await client.query(
    'DELETE FROM event_categories WHERE event_id = $1 AND NOT (category_id = ANY($2::int[]))',
    [eventId, categoryIds],
  );
  await client.query(
    `INSERT INTO event_categories (event_id, category_id)
      SELECT $1, unnest($2::int[]) ON CONFLICT DO NOTHING`,
    [eventId, categoryIds],
  );
}

/** Saves a page of events in one transaction. */
async function saveEvents(events, categoryIds) {
  if (!events.length) return 0;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const e of events) {
      const venueId = await upsertVenue(client, e.venue);
      const ids = e.categories.map((name) => categoryIds.get(name)).filter(Boolean);
      await upsertEvent(client, e, venueId, ids);
    }
    await client.query('COMMIT');
    return events.length;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Ingests every event in [from, to) for one area.
 * If there are more than one query can return, splits the window in half.
 */
async function ingestWindow(area, from, to, categoryIds) {
  const query = { lat: area.lat, lng: area.lng, radiusKm: area.radiusKm, from, to };
  const first = await fetchEventsPage({ ...query, page: 0 });
  await sleep(REQUEST_DELAY_MS);

  if (first.total > MAX_RESULTS_PER_QUERY && to - from > MIN_WINDOW_MS) {
    const mid = new Date(from.getTime() + (to - from) / 2);
    return (await ingestWindow(area, from, mid, categoryIds)) + (await ingestWindow(area, mid, to, categoryIds));
  }

  let saved = await saveEvents(first.events, categoryIds);
  const lastPage = Math.min(first.totalPages, MAX_RESULTS_PER_QUERY / MAX_PAGE_SIZE);
  for (let page = 1; page < lastPage; page++) {
    const { events } = await fetchEventsPage({ ...query, page });
    saved += await saveEvents(events, categoryIds);
    await sleep(REQUEST_DELAY_MS);
  }
  return saved;
}

/** Deletes events that started over a day ago, and venues with no events left. */
async function deletePastEvents() {
  const events = await pool.query(`DELETE FROM events WHERE starts_at < now() - interval '1 day'`);
  const venues = await pool.query(
    `DELETE FROM venues v WHERE NOT EXISTS (SELECT 1 FROM events e WHERE e.venue_id = v.id)`,
  );
  return { events: events.rowCount, venues: venues.rowCount };
}

/** Ingests every requested area, then cleans up past events. */
async function main() {
  if (!process.env.SEATGEEK_CLIENT_ID) {
    throw new Error('SEATGEEK_CLIENT_ID is not set. Add it to server/.env locally, or to the service\'s Environment settings on Render.');
  }
  const { areas, days } = parseArgs(process.argv.slice(2));
  await ensureSchema();
  const categoryIds = await syncCategories();
  const from = new Date();
  const to = new Date(from.getTime() + days * 24 * 60 * 60 * 1000);
  console.log(`Ingesting SeatGeek events for ${areas.length} area(s), next ${days} days...`);

  let total = 0;
  const failed = [];
  for (const area of areas) {
    const started = Date.now();
    try {
      const saved = await ingestWindow(area, from, to, categoryIds);
      total += saved;
      console.log(`  ${area.name}: ${saved} events (${((Date.now() - started) / 1000).toFixed(0)}s)`);
    } catch (err) {
      failed.push(area.slug);
      console.error(`  ${area.name}: FAILED - ${err.message}`);
    }
  }

  const removed = await deletePastEvents();
  console.log(`Removed ${removed.events} past events and ${removed.venues} unused venues.`);
  console.log(`Done. Upserted ${total} events.${failed.length ? ` Failed: ${failed.join(', ')}` : ''}`);
  if (failed.length) process.exitCode = 1;
}

main()
  .catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
