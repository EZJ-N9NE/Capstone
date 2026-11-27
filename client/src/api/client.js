// Thin wrapper around fetch that unwraps the API's { data, meta } / { error } envelope.

// Set by <AuthTokenBridge> once Auth0 is ready; returns an access token or null if signed out.
let getAccessToken = async () => null;
export function setAccessTokenGetter(fn) {
  getAccessToken = fn;
}

async function request(path, params = {}, { signal, method = 'GET', body, auth = false } = {}) {
  const url = new URL(path, window.location.origin);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, value);
  }

  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth) {
    const token = await getAccessToken();
    if (!token) throw new Error('Please sign in first');
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(url, {
    signal,
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 204) return { data: null, meta: {} };
  let json;
  try {
    json = await res.json();
  } catch {
    throw new Error(`Unexpected response from server (${res.status})`);
  }
  if (!res.ok) throw new Error(json?.error?.message || `Request failed (${res.status})`);
  return json;
}

export function searchEvents(params, options) {
  return request('/api/events', params, options);
}

export function getEvent(id, options) {
  return request(`/api/events/${id}`, {}, options);
}

export function getCategories(options) {
  return request('/api/categories', {}, options);
}

export function geocode(q, options) {
  return request('/api/geocode', { q }, options);
}

export function getMe(options) {
  return request('/api/me', {}, { ...options, auth: true });
}

export function getFavorites(options) {
  return request('/api/me/favorites', {}, { ...options, auth: true });
}

export function addFavorite(eventId) {
  return request(`/api/me/favorites/${eventId}`, {}, { method: 'PUT', auth: true });
}

export function removeFavorite(eventId) {
  return request(`/api/me/favorites/${eventId}`, {}, { method: 'DELETE', auth: true });
}

export function getRecommendations(params, options) {
  return request('/api/me/recommendations', params, { ...options, auth: true });
}

export function getCalendarFeed() {
  return request('/api/me/calendar', {}, { auth: true });
}

export function resetCalendarFeed() {
  return request('/api/me/calendar/reset', {}, { method: 'POST', auth: true });
}

export function eventIcsUrl(eventId) {
  return `/api/events/${eventId}/ics`;
}
