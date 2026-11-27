import { useEffect, useState } from 'react';
import { getRecommendations } from '../api/client.js';

// Fetches "For You" events near the search location. Refetches when the location,
// radius or the user's saved events change (`version`).
export function useRecommendations({ lat, lng, radius, enabled, version }) {
  const [state, setState] = useState({ events: [], meta: null, loading: false, error: null });

  useEffect(() => {
    if (!enabled) return undefined;
    const controller = new AbortController();
    setState((s) => ({ ...s, loading: true, error: null }));
    getRecommendations({ lat, lng, radius, limit: 30 }, { signal: controller.signal })
      .then(({ data, meta }) => setState({ events: data, meta, loading: false, error: null }))
      .catch((err) => {
        if (err.name === 'AbortError') return;
        setState({ events: [], meta: null, loading: false, error: err.message });
      });
    return () => controller.abort();
  }, [lat, lng, radius, enabled, version]);

  return state;
}
