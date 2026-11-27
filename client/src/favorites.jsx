import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth0 } from '@auth0/auth0-react';
import { addFavorite, getFavorites, removeFavorite } from './api/client.js';
import { authEnabled } from './auth.jsx';

const FavoritesContext = createContext({
  enabled: false,
  signedIn: false,
  events: [],
  ids: new Set(),
  loading: false,
  error: null,
  version: 0,
  isSaved: () => false,
  toggle: async () => {},
  signIn: () => {},
});

const byStart = (a, b) =>
  (a.startsAt ? Date.parse(a.startsAt) : Infinity) - (b.startsAt ? Date.parse(b.startsAt) : Infinity) || a.id - b.id;

// Holds the signed-in user's saved events so the list, details panel and "Saved" tab agree.
// Saving/unsaving updates the UI immediately and rolls back if the server call fails.
export function FavoritesProvider({ children }) {
  if (!authEnabled) return children;
  return <FavoritesProviderInner>{children}</FavoritesProviderInner>;
}

function FavoritesProviderInner({ children }) {
  const { isAuthenticated, isLoading, loginWithRedirect } = useAuth0();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  // Bumped on every change so recommendations know to refresh.
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (isLoading) return undefined;
    if (!isAuthenticated) {
      setEvents([]);
      return undefined;
    }
    const controller = new AbortController();
    setLoading(true);
    getFavorites({ signal: controller.signal })
      .then(({ data }) => {
        setEvents(data);
        setError(null);
      })
      .catch((err) => err.name !== 'AbortError' && setError(err.message))
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [isAuthenticated, isLoading]);

  const ids = useMemo(() => new Set(events.map((e) => e.id)), [events]);

  const toggle = useCallback(
    async (event) => {
      if (!isAuthenticated) {
        loginWithRedirect();
        return;
      }
      const wasSaved = ids.has(event.id);
      setEvents((list) =>
        wasSaved ? list.filter((e) => e.id !== event.id) : [...list, event].sort(byStart),
      );
      try {
        await (wasSaved ? removeFavorite(event.id) : addFavorite(event.id));
        setError(null);
        setVersion((v) => v + 1);
      } catch (err) {
        setError(`Could not ${wasSaved ? 'remove' : 'save'} "${event.name}": ${err.message}`);
        setEvents((list) =>
          wasSaved ? [...list.filter((e) => e.id !== event.id), event].sort(byStart) : list.filter((e) => e.id !== event.id),
        );
      }
    },
    [ids, isAuthenticated, loginWithRedirect],
  );

  const value = useMemo(
    () => ({
      enabled: true,
      signedIn: isAuthenticated,
      events,
      ids,
      loading,
      error,
      version,
      isSaved: (id) => ids.has(id),
      toggle,
      signIn: () => loginWithRedirect(),
    }),
    [isAuthenticated, events, ids, loading, error, version, toggle, loginWithRedirect],
  );

  return <FavoritesContext.Provider value={value}>{children}</FavoritesContext.Provider>;
}

export function useFavorites() {
  return useContext(FavoritesContext);
}
