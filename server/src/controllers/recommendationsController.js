/**
 * Recommendations for the For You tab, based on the user's saved events.
 *
 * 1. Profile: each category of each saved event earns points. Subcategories (Rock) earn 2,
 *    groups (Music) earn 1, and older saves count less.
 * 2. Candidates: upcoming events inside the search radius that the user hasn't saved.
 * 3. Score: 60% category match, 15% saved venue, 10% distance, 10% how soon, 5% popularity.
 *    With no saved events, it ranks by popularity, how soon and distance instead.
 * 4. Shows that repeat on many dates (same name) appear only once.
 */

import { query } from '../db.js';
import { HttpError } from '../middleware/errorHandler.js';
import { EVENT_COLUMNS, toEvent } from './eventsController.js';

/** Only recommend events starting within this many days. */
export const WINDOW_DAYS = 90;
/** How quickly older saves lose weight, in days. */
export const DECAY_DAYS = 60;

/** Builds the recommendations SQL for one user and location. */
export function buildRecommendationsQuery(userId, { lat, lng, radiusKm, limit = 20 }) {
  const params = [];
  const add = (value) => {
    params.push(value);
    return `$${params.length}`;
  };
  const user = add(userId);
  const point = `ST_SetSRID(ST_MakePoint(${add(lng)}, ${add(lat)}), 4326)::geography`;
  const radiusM = add(radiusKm * 1000);

  const text = `
    WITH prefs AS (
      SELECT ec.category_id,
             SUM(CASE WHEN c.parent_id IS NULL THEN 1.0 ELSE 2.0 END
                 * exp(-EXTRACT(EPOCH FROM now() - f.created_at) / 86400.0 / ${DECAY_DAYS})) AS weight
      FROM user_favorites f
      JOIN event_categories ec ON ec.event_id = f.event_id
      JOIN categories c ON c.id = ec.category_id
      WHERE f.user_id = ${user}
      GROUP BY ec.category_id
    ),
    fav_venues AS (
      SELECT DISTINCT e.venue_id
      FROM user_favorites f JOIN events e ON e.id = f.event_id
      WHERE f.user_id = ${user} AND e.venue_id IS NOT NULL
    ),
    candidates AS (
      SELECT
        e.id, e.name, e.starts_at,
        ST_Distance(v.location, ${point}) AS distance_m,
        COALESCE((SELECT SUM(p.weight) FROM event_categories ec
                  JOIN prefs p ON p.category_id = ec.category_id
                  WHERE ec.event_id = e.id), 0) AS affinity,
        (SELECT c.name FROM event_categories ec
           JOIN prefs p ON p.category_id = ec.category_id
           JOIN categories c ON c.id = ec.category_id
         WHERE ec.event_id = e.id
         ORDER BY (c.parent_id IS NULL), p.weight DESC, c.name
         LIMIT 1) AS reason_category,
        EXISTS (SELECT 1 FROM fav_venues fv WHERE fv.venue_id = e.venue_id) AS fav_venue,
        (SELECT COUNT(*) FROM user_favorites f2 WHERE f2.event_id = e.id) AS saves
      FROM events e
      JOIN venues v ON v.id = e.venue_id
      WHERE e.starts_at >= now()
        AND e.starts_at < now() + interval '${WINDOW_DAYS} days'
        AND ST_DWithin(v.location, ${point}, ${radiusM})
        AND NOT EXISTS (SELECT 1 FROM user_favorites f WHERE f.user_id = ${user} AND f.event_id = e.id)
    ),
    scored AS (
      SELECT c.*,
             EXISTS (SELECT 1 FROM prefs) AS personalized,
             GREATEST(0, 1 - c.distance_m / ${radiusM}) AS proximity,
             GREATEST(0, 1 - EXTRACT(EPOCH FROM c.starts_at - now()) / 86400.0 / ${WINDOW_DAYS}) AS soonness,
             LEAST(c.saves, 5) / 5.0 AS popularity,
             c.affinity / NULLIF(MAX(c.affinity) OVER (), 0) AS match
      FROM candidates c
    ),
    final AS (
      SELECT s.*,
             CASE WHEN s.personalized THEN
               0.60 * COALESCE(s.match, 0) + 0.15 * s.fav_venue::int
               + 0.10 * s.proximity + 0.10 * s.soonness + 0.05 * s.popularity
             ELSE
               0.50 * s.popularity + 0.30 * s.soonness + 0.20 * s.proximity
             END AS score
      FROM scored s
      WHERE NOT s.personalized OR s.affinity > 0 OR s.fav_venue
    ),
    deduped AS (
      SELECT DISTINCT ON (lower(f.name)) f.*
      FROM final f
      ORDER BY lower(f.name), f.score DESC, f.starts_at ASC
    ),
    top AS (
      SELECT * FROM deduped ORDER BY score DESC, starts_at ASC, id ASC LIMIT ${add(limit)}
    )
    SELECT ${EVENT_COLUMNS}, t.distance_m, t.score, t.reason_category, t.fav_venue, t.saves, t.personalized
    FROM top t
    JOIN events e ON e.id = t.id
    JOIN venues v ON v.id = e.venue_id
    ORDER BY t.score DESC, e.starts_at ASC, e.id ASC
  `;
  return { text, params };
}

/** The "why" text shown under each recommendation. */
export function recommendationReason(row) {
  if (row.personalized) {
    if (row.reason_category) return `Because you saved ${row.reason_category} events`;
    if (row.fav_venue) return `At ${row.venue_name}, where you've saved events`;
  }
  if (Number(row.saves) > 0) return 'Popular nearby';
  return 'Coming up soon nearby';
}

/** GET /api/me/recommendations?lat=&lng=&radius=&limit= */
export async function getRecommendations(req, res, next) {
  try {
    const { lat, lng, radiusKm } = req.search;
    if (lat === undefined) throw new HttpError(400, 'lat and lng are required');
    const limit = Math.min(req.search.limit, 50);
    const { text, params } = buildRecommendationsQuery(req.user.id, { lat, lng, radiusKm, limit });
    const { rows } = await query(text, params);
    res.json({
      data: rows.map((row) => ({
        ...toEvent(row),
        score: Math.round(row.score * 1000) / 1000,
        reason: recommendationReason(row),
      })),
      meta: {
        total: rows.length,
        personalized: rows[0]?.personalized ?? false,
        radiusKm,
      },
    });
  } catch (err) {
    next(err);
  }
}
