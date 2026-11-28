/** The signed-in user's saved events. */

import { query } from '../db.js';
import { HttpError } from '../middleware/errorHandler.js';
import { EVENT_COLUMNS, toEvent } from './eventsController.js';

/** Parses a positive integer event ID, or throws a 400 error. */
export function parseEventId(value) {
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1) throw new HttpError(400, 'Event id must be a positive integer');
  return id;
}

/** Returns a user's saved events, soonest first. */
export async function listFavoriteEvents(userId) {
  const { rows } = await query(
    `SELECT ${EVENT_COLUMNS}, NULL::float AS distance_m, f.created_at AS saved_at
     FROM user_favorites f
     JOIN events e ON e.id = f.event_id
     LEFT JOIN venues v ON v.id = e.venue_id
     WHERE f.user_id = $1
     ORDER BY e.starts_at ASC NULLS LAST, e.id ASC`,
    [userId],
  );
  return rows.map((row) => ({ ...toEvent(row), savedAt: row.saved_at }));
}

/** GET /api/me/favorites */
export async function getFavorites(req, res, next) {
  try {
    const events = await listFavoriteEvents(req.user.id);
    res.json({ data: events, meta: { total: events.length } });
  } catch (err) {
    next(err);
  }
}

/** PUT /api/me/favorites/:eventId. Saving an event twice is fine. */
export async function addFavorite(req, res, next) {
  try {
    const eventId = parseEventId(req.params.eventId);
    const { rowCount } = await query(
      `INSERT INTO user_favorites (user_id, event_id)
       SELECT $1, id FROM events WHERE id = $2
       ON CONFLICT DO NOTHING`,
      [req.user.id, eventId],
    );
    if (!rowCount) {
      const exists = await query('SELECT 1 FROM events WHERE id = $1', [eventId]);
      if (!exists.rowCount) throw new HttpError(404, 'Event not found');
    }
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}

/** DELETE /api/me/favorites/:eventId */
export async function removeFavorite(req, res, next) {
  try {
    const eventId = parseEventId(req.params.eventId);
    await query('DELETE FROM user_favorites WHERE user_id = $1 AND event_id = $2', [req.user.id, eventId]);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}
