/** Saved events, shared by the list, the details panel and the Saved tab. */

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

// Sort by start time; events without one go last.
const byStart = (a, b) =>
  (a.startsAt ? Date.parse(a.startsAt) : Infinity) - (b.startsAt ? Date.parse(b.startsAt) : Infinity) || a.id - b.id;

/** Loads saved events after sign-in and provides save/unsave. */
export function FavoritesProvider({ children }) {
  if (!authEnabled) return children;
  return <FavoritesProviderInner>{children}</FavoritesProviderInner>;
}

function FavoritesProviderInner({ children }) {
  const { isAuthenticated, isLoading, loginWithRedirect } = useAuth0();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  // Goes up on every change so recommendations know to refresh.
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
      // Update the UI first, then undo it if the request fails.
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

/** Returns saved events, isSaved(id), toggle(event) and sign-in state. */
export function useFavorites() {
  return useContext(FavoritesContext);
}
