/** Builds iCalendar (.ics) files from API event objects. */

/** Events only have a start time, so calendar entries use this fixed length. */
export const DEFAULT_DURATION_HOURS = 3;

/** Formats a date as iCalendar UTC, e.g. 20261127T193000Z. */
export function toIcsDate(date) {
  return new Date(date).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

/** Escapes backslashes, semicolons, commas and newlines in text values. */
export function escapeText(value) {
  return String(value)
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

/** Splits lines longer than 75 bytes, as the iCalendar format requires. */
export function foldLine(line) {
  const parts = [];
  let current = '';
  let bytes = 0;
  for (const ch of line) {
    const size = Buffer.byteLength(ch);
    // Continuation lines start with a space, which counts toward the limit.
    const limit = parts.length ? 74 : 75;
    if (bytes + size > limit) {
      parts.push(current);
      current = '';
      bytes = 0;
    }
    current += ch;
    bytes += size;
  }
  parts.push(current);
  return parts.join('\r\n ');
}

/** Joins the venue name and address into one line. */
function venueLocation(venue) {
  if (!venue) return null;
  return [venue.name, venue.address, venue.city, venue.state, venue.postalCode].filter(Boolean).join(', ');
}

/** Returns the VEVENT lines for one event. */
function eventLines(event, now) {
  const start = new Date(event.startsAt);
  const end = new Date(start.getTime() + DEFAULT_DURATION_HOURS * 3600 * 1000);
  const location = venueLocation(event.venue);
  const description = [event.description, event.url && `Tickets: ${event.url}`].filter(Boolean).join('\n\n');

  const lines = [
    'BEGIN:VEVENT',
    `UID:event-${event.id}@happnhub`,
    `DTSTAMP:${toIcsDate(now)}`,
    `DTSTART:${toIcsDate(start)}`,
    `DTEND:${toIcsDate(end)}`,
    `SUMMARY:${escapeText(event.name)}`,
  ];
  if (location) lines.push(`LOCATION:${escapeText(location)}`);
  if (event.venue?.lat != null && event.venue?.lng != null) lines.push(`GEO:${event.venue.lat};${event.venue.lng}`);
  if (description) lines.push(`DESCRIPTION:${escapeText(description)}`);
  if (event.url) lines.push(`URL:${event.url}`);
  lines.push('END:VEVENT');
  return lines;
}

/** Builds a complete calendar file. Events without a start time are skipped. */
export function buildCalendar(events, { name = 'HappnHub', now = new Date() } = {}) {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//HappnHub//Events//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeText(name)}`,
    // Ask subscribed calendar apps to refresh every 6 hours.
    'REFRESH-INTERVAL;VALUE=DURATION:PT6H',
    'X-PUBLISHED-TTL:PT6H',
  ];
  for (const event of events) {
    if (event.startsAt) lines.push(...eventLines(event, now));
  }
  lines.push('END:VCALENDAR');
  return lines.map(foldLine).join('\r\n') + '\r\n';
}

/** Turns an event name into a safe file name, e.g. "taylor-swift.ics". */
export function icsFilename(name) {
  const slug = String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
  return `${slug || 'event'}.ics`;
}
