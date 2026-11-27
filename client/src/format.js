export function formatDate(value, long = false) {
  if (!value) return 'Date TBA';
  const d = new Date(value);
  return d.toLocaleString(undefined, {
    weekday: long ? 'long' : 'short',
    month: long ? 'long' : 'short',
    day: 'numeric',
    year: long ? 'numeric' : undefined,
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatPrice({ priceMin, priceMax, currency }) {
  if (priceMin == null && priceMax == null) return null;
  const fmt = (n) =>
    new Intl.NumberFormat(undefined, { style: 'currency', currency: currency || 'USD' }).format(n);
  if (priceMin === 0 && (priceMax == null || priceMax === 0)) return 'Free';
  if (priceMax == null || priceMin === priceMax) return fmt(priceMin ?? priceMax);
  return `${fmt(priceMin)} – ${fmt(priceMax)}`;
}

// Event sources only give a start time; calendar entries default to this length (matches the server).
export const CALENDAR_DURATION_HOURS = 3;

// 2026-11-27T19:30:00.000Z -> 20261127T193000Z
function toCalendarDate(date) {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

export function venueAddress(venue) {
  if (!venue) return '';
  return [venue.name, venue.address, venue.city, venue.state, venue.postalCode].filter(Boolean).join(', ');
}

// Link that opens Google Calendar's "new event" form pre-filled with this event.
export function googleCalendarUrl(event) {
  if (!event.startsAt) return null;
  const start = new Date(event.startsAt);
  const end = new Date(start.getTime() + CALENDAR_DURATION_HOURS * 3600 * 1000);
  const url = new URL('https://calendar.google.com/calendar/render');
  url.searchParams.set('action', 'TEMPLATE');
  url.searchParams.set('text', event.name);
  url.searchParams.set('dates', `${toCalendarDate(start)}/${toCalendarDate(end)}`);
  const details = [event.description, event.url && `Tickets: ${event.url}`].filter(Boolean).join('\n\n');
  if (details) url.searchParams.set('details', details.slice(0, 1500));
  const location = venueAddress(event.venue);
  if (location) url.searchParams.set('location', location);
  return url.toString();
}
