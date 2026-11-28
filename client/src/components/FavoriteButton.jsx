import { useFavorites } from '../favorites.jsx';

/** Heart button that saves an event. Signed-out users are sent to sign in. */
export default function FavoriteButton({ event, withLabel = false }) {
  const { enabled, isSaved, toggle } = useFavorites();
  if (!enabled) return null;
  const saved = isSaved(event.id);
  const label = saved ? `Remove ${event.name} from saved events` : `Save ${event.name}`;

  return (
    <button
      type="button"
      className={`favorite ${saved ? 'saved' : ''} ${withLabel ? 'with-label' : ''}`}
      aria-pressed={saved}
      aria-label={label}
      title={saved ? 'Saved' : 'Save'}
      onClick={(e) => {
        e.stopPropagation();
        toggle(event);
      }}
    >
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <path
          d="M12 21s-7.5-4.6-10-9.3C.4 8.5 2.3 4.5 6.2 4.5c2.2 0 3.8 1.2 4.8 2.7.9-1.5 2.6-2.7 4.8-2.7 3.9 0 5.8 4 4.2 7.2C19.5 16.4 12 21 12 21z"
          fill={saved ? 'currentColor' : 'none'}
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      </svg>
      {withLabel && <span>{saved ? 'Saved' : 'Save'}</span>}
    </button>
  );
}
