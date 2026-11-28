import { formatDate } from '../format.js';
import FavoriteButton from './FavoriteButton.jsx';

/** Event list used by all three tabs. */
export default function ResultsList({
  events,
  meta,
  loading,
  error,
  selectedId,
  onSelect,
  emptyText = 'No events match your search. Try a wider radius.',
  countSuffix = 'found',
  errorPrefix = 'Could not load events',
}) {
  if (error) return <p className="status error">{errorPrefix}: {error}</p>;
  if (loading && !events.length) return <p className="status">Loading events...</p>;
  if (!events.length) return <p className="status">{emptyText}</p>;

  const total = meta?.total ?? events.length;
  return (
    <section className="results" aria-label="Results">
      <p className="status">
        {total} event{total === 1 ? '' : 's'} {countSuffix}
        {loading && ' · updating...'}
      </p>
      <ul>
        {events.map((event) => (
          <li key={event.id} className="result-item">
            <button
              type="button"
              className={`result ${event.id === selectedId ? 'selected' : ''}`}
              onClick={() => onSelect(event.id)}
            >
              <span className="result-name">{event.name}</span>
              <span className="result-meta">
                {formatDate(event.startsAt)}
                {event.venue && ` · ${event.venue.name}`}
              </span>
              {event.reason && <span className="reason">{event.reason}</span>}
              <span className="result-tags">
                {event.categories?.map((c) => (
                  <span key={c.id} className="tag">{c.name}</span>
                ))}
                {event.distanceKm != null && <span className="distance">{event.distanceKm} km</span>}
              </span>
            </button>
            <FavoriteButton event={event} />
          </li>
        ))}
      </ul>
    </section>
  );
}
