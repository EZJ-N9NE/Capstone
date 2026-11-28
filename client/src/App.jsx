/** Main layout: header, sidebar with Search / Saved / For You tabs, and the map. */

import { useMemo, useState } from 'react';
import SearchControls from './components/SearchControls.jsx';
import ResultsList from './components/ResultsList.jsx';
import EventDetails from './components/EventDetails.jsx';
import EventMap from './components/EventMap.jsx';
import CalendarFeed from './components/CalendarFeed.jsx';
import { useEvents } from './hooks/useEvents.js';
import { useRecommendations } from './hooks/useRecommendations.js';
import { AuthButton } from './auth.jsx';
import { useFavorites } from './favorites.jsx';

const DEFAULT_LOCATION = { lat: 40.7608, lng: -111.891, name: 'Salt Lake City, UT' };

/** Converts a YYYY-MM-DD date to the start of that day (local time) as ISO. */
function dayStart(date) {
  return date ? new Date(`${date}T00:00:00`).toISOString() : undefined;
}
/** Converts a YYYY-MM-DD date to the end of that day (local time) as ISO. */
function dayEnd(date) {
  return date ? new Date(`${date}T23:59:59.999`).toISOString() : undefined;
}

const TABS = [
  { id: 'search', label: 'Search' },
  { id: 'saved', label: 'Saved' },
  { id: 'foryou', label: 'For You' },
];

/** Shown on the Saved and For You tabs when signed out. */
function SignInPrompt({ text, onSignIn }) {
  return (
    <div className="signin-prompt">
      <p className="status">{text}</p>
      <button type="button" onClick={onSignIn}>Sign in</button>
    </div>
  );
}

export default function App() {
  const [filters, setFilters] = useState({
    lat: DEFAULT_LOCATION.lat,
    lng: DEFAULT_LOCATION.lng,
    radius: 25,
    q: '',
    category: undefined,
    from: undefined,
    to: undefined,
  });
  const [locationName, setLocationName] = useState(DEFAULT_LOCATION.name);
  const [selectedId, setSelectedId] = useState(null);
  const [tab, setTab] = useState('search');
  const favorites = useFavorites();

  const apiFilters = useMemo(
    () => ({ ...filters, from: dayStart(filters.from), to: dayEnd(filters.to) }),
    [filters],
  );
  const search = useEvents(apiFilters);
  const recommendations = useRecommendations({
    lat: filters.lat,
    lng: filters.lng,
    radius: filters.radius,
    enabled: tab === 'foryou' && favorites.signedIn,
    version: favorites.version,
  });

  // The list and the map show whichever tab is active.
  const listEvents =
    tab === 'saved' ? favorites.events : tab === 'foryou' ? recommendations.events : search.events;
  const selectedEvent = listEvents.find((e) => e.id === selectedId) || null;

  function updateFilters(patch, newLocationName) {
    setFilters((f) => ({ ...f, ...patch }));
    if (newLocationName) setLocationName(newLocationName);
    setSelectedId(null);
  }

  function changeTab(id) {
    setTab(id);
    setSelectedId(null);
  }

  /** Renders the sidebar list for the active tab. */
  function renderList() {
    if (tab === 'search') {
      return (
        <ResultsList
          events={search.events}
          meta={search.meta}
          loading={search.loading}
          error={search.error}
          selectedId={selectedId}
          onSelect={setSelectedId}
        />
      );
    }
    if (!favorites.signedIn) {
      return (
        <SignInPrompt
          text={tab === 'saved' ? 'Sign in to save events and see them here.' : 'Sign in to get recommendations based on the events you save.'}
          onSignIn={favorites.signIn}
        />
      );
    }
    if (tab === 'saved') {
      return (
        <>
          <CalendarFeed />
          <ResultsList
            events={favorites.events}
            meta={{ total: favorites.events.length }}
            loading={favorites.loading}
            error={null}
            selectedId={selectedId}
            onSelect={setSelectedId}
            countSuffix="saved"
            emptyText="No saved events yet. Tap the heart on any event to save it."
          />
        </>
      );
    }
    return (
      <>
        <p className="hint tab-hint">
          {recommendations.meta && !recommendations.meta.personalized
            ? 'Popular events coming up near '
            : 'Picked for you from your saved events, near '}
          <strong>{locationName}</strong> (within {filters.radius} km).
          {recommendations.meta && !recommendations.meta.personalized && ' Save a few events to personalize this.'}
        </p>
        <ResultsList
          events={recommendations.events}
          meta={recommendations.meta}
          loading={recommendations.loading}
          error={recommendations.error}
          errorPrefix="Could not load recommendations"
          selectedId={selectedId}
          onSelect={setSelectedId}
          countSuffix="recommended"
          emptyText="No upcoming events nearby to recommend. Try a wider radius on the Search tab."
        />
      </>
    );
  }

  return (
    <div className="app">
      <header className="app-header">
        <h1>HappnHub</h1>
        <span className="tagline">Find what's happening near you</span>
        <AuthButton />
      </header>
      <main className="layout">
        <aside className="sidebar">
          {favorites.enabled && (
            <nav className="tabs" aria-label="Views">
              {TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`tab ${tab === t.id ? 'active' : ''}`}
                  aria-current={tab === t.id ? 'page' : undefined}
                  onClick={() => changeTab(t.id)}
                >
                  {t.label}
                  {t.id === 'saved' && favorites.events.length > 0 && (
                    <span className="tab-count">{favorites.events.length}</span>
                  )}
                </button>
              ))}
            </nav>
          )}
          {favorites.error && <p className="status error">{favorites.error}</p>}
          {tab === 'search' && (
            <SearchControls filters={filters} locationName={locationName} onChange={updateFilters} />
          )}
          {selectedEvent ? (
            <EventDetails event={selectedEvent} onClose={() => setSelectedId(null)} />
          ) : (
            renderList()
          )}
        </aside>
        <EventMap
          center={{ lat: filters.lat, lng: filters.lng }}
          radiusKm={filters.radius}
          events={listEvents}
          selectedId={selectedId}
          onSelect={setSelectedId}
        />
      </main>
    </div>
  );
}
