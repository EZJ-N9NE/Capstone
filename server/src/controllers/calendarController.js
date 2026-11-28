/** Calendar downloads (.ics) and private calendar feeds. */

import { randomBytes } from 'node:crypto';
import { query } from '../db.js';
import { HttpError } from '../middleware/errorHandler.js';
import { EVENT_COLUMNS, toEvent } from './eventsController.js';
import { listFavoriteEvents, parseEventId } from './favoritesController.js';
import { buildCalendar, icsFilename } from '../ics.js';

/** Sends an .ics response, as a download or inline for calendar apps. */
function sendIcs(res, body, filename, { download }) {
  res.set('Content-Type', 'text/calendar; charset=utf-8');
  res.set('Content-Disposition', `${download ? 'attachment' : 'inline'}; filename="${filename}"`);
  res.send(body);
}

/** GET /api/events/:id/ics */
export async function getEventIcs(req, res, next) {
  try {
    const id = parseEventId(req.params.id);
    const { rows } = await query(
      `SELECT ${EVENT_COLUMNS}, NULL::float AS distance_m
       FROM events e LEFT JOIN venues v ON v.id = e.venue_id
       WHERE e.id = $1`,
      [id],
    );
    if (!rows.length) throw new HttpError(404, 'Event not found');
    const event = toEvent(rows[0]);
    if (!event.startsAt) throw new HttpError(409, 'This event has no start time yet');
    sendIcs(res, buildCalendar([event], { name: event.name }), icsFilename(event.name), { download: true });
  } catch (err) {
    next(err);
  }
}

/** Random, URL-safe feed token. Calendar apps cannot sign in, so this token is the only check. */
const newToken = () => randomBytes(24).toString('base64url');

/** GET /api/me/calendar. Returns the user's feed URL, creating it the first time. */
export async function getCalendarFeed(req, res, next) {
  try {
    const { rows } = await query(
      `UPDATE users SET calendar_token = COALESCE(calendar_token, $2) WHERE id = $1 RETURNING calendar_token`,
      [req.user.id, newToken()],
    );
    res.json({ data: { token: rows[0].calendar_token, path: `/api/calendar/${rows[0].calendar_token}.ics` }, meta: {} });
  } catch (err) {
    next(err);
  }
}

/** POST /api/me/calendar/reset. Replaces the token so the old URL stops working. */
export async function resetCalendarFeed(req, res, next) {
  try {
    const { rows } = await query(
      'UPDATE users SET calendar_token = $2 WHERE id = $1 RETURNING calendar_token',
      [req.user.id, newToken()],
    );
    res.json({ data: { token: rows[0].calendar_token, path: `/api/calendar/${rows[0].calendar_token}.ics` }, meta: {} });
  } catch (err) {
    next(err);
  }
}

/** GET /api/calendar/:token.ics. A user's saved events as a subscribable calendar. */
export async function getFeedIcs(req, res, next) {
  try {
    const token = req.params.token;
    if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) throw new HttpError(404, 'Calendar not found');
    const { rows } = await query('SELECT id FROM users WHERE calendar_token = $1', [token]);
    if (!rows.length) throw new HttpError(404, 'Calendar not found');
    const events = await listFavoriteEvents(rows[0].id);
    sendIcs(res, buildCalendar(events, { name: 'HappnHub – Saved events' }), 'happnhub.ics', { download: false });
  } catch (err) {
    next(err);
  }
}
