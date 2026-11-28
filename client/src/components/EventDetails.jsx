import { formatDate, formatPrice } from '../format.js';
import FavoriteButton from './FavoriteButton.jsx';
import AddToCalendar from './AddToCalendar.jsx';

/** Details panel for the selected event. */
export default function EventDetails({ event, onClose }) {
  if (!event) return null;
  const { venue } = event;
  const address = venue && [venue.address, venue.city, venue.state, venue.postalCode].filter(Boolean).join(', ');
  const price = formatPrice(event);

  return (
    <article className="event-details" aria-label="Event details">
      <button type="button" className="close" onClick={onClose} aria-label="Close details">
        ×
      </button>
      {event.imageUrl && <img src={event.imageUrl} alt="" />}
      <h2>{event.name}</h2>
      {event.categories?.length > 0 && (
        <div className="tags">
          {event.categories.map((c) => (
            <span key={c.id} className="tag">{c.name}</span>
          ))}
        </div>
      )}
      <dl>
        <dt>When</dt>
        <dd>{formatDate(event.startsAt, true)}</dd>
        {venue && (
          <>
            <dt>Where</dt>
            <dd>
              {venue.name}
              {address && <div className="muted">{address}</div>}
            </dd>
          </>
        )}
        {price && (
          <>
            <dt>Price</dt>
            <dd>{price}</dd>
          </>
        )}
        {event.distanceKm != null && (
          <>
            <dt>Distance</dt>
            <dd>{event.distanceKm} km away</dd>
          </>
        )}
      </dl>
      {event.description && <p>{event.description}</p>}
      <div className="detail-actions">
        {event.url && (
          <a className="button" href={event.url} target="_blank" rel="noreferrer">
            Get tickets
          </a>
        )}
        <FavoriteButton event={event} withLabel />
      </div>
      <AddToCalendar event={event} />
    </article>
  );
}
