import { eventIcsUrl } from '../api/client.js';
import { googleCalendarUrl } from '../format.js';

// "Add to calendar" links: a Google Calendar pre-filled form, and an .ics file that
// Apple Calendar, Outlook and most other calendar apps open directly.
export default function AddToCalendar({ event }) {
  const google = googleCalendarUrl(event);
  if (!google) return null;
  return (
    <div className="add-to-calendar">
      <span className="muted">Add to calendar:</span>
      <a href={google} target="_blank" rel="noreferrer">Google</a>
      <a href={eventIcsUrl(event.id)} download>Apple / Outlook (.ics)</a>
    </div>
  );
}
