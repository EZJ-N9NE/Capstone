import { auth } from 'express-oauth2-jwt-bearer';
import { query } from '../db.js';
import { HttpError } from './errorHandler.js';

// Verifies the Auth0 access token in `Authorization: Bearer <token>` and loads the matching
// row from `users` into req.user, creating it on the user's first request.
//
// Env: AUTH0_DOMAIN (e.g. dev-xxxx.us.auth0.com) and AUTH0_AUDIENCE (the Auth0 API identifier).

let verifyToken;
function getVerifier() {
  if (verifyToken) return verifyToken;
  const domain = process.env.AUTH0_DOMAIN;
  const audience = process.env.AUTH0_AUDIENCE;
  if (!domain || !audience) return null;
  verifyToken = auth({ issuerBaseURL: `https://${domain}/`, audience, tokenSigningAlg: 'RS256' });
  return verifyToken;
}

// Access tokens only carry the user id (`sub`), so name/email/picture come from Auth0's
// /userinfo endpoint. That's called once, when the user is first seen.
async function fetchProfile(token) {
  try {
    const res = await fetch(`https://${process.env.AUTH0_DOMAIN}/userinfo`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return {};
    return await res.json();
  } catch {
    return {};
  }
}

async function loadUser(sub, token) {
  const { rows } = await query(
    `UPDATE users SET last_seen_at = now() WHERE auth0_sub = $1
     RETURNING id, email, name, picture_url`,
    [sub],
  );
  if (rows[0]) return rows[0];

  const profile = await fetchProfile(token);
  const inserted = await query(
    `INSERT INTO users (auth0_sub, email, name, picture_url) VALUES ($1, $2, $3, $4)
     ON CONFLICT (auth0_sub) DO UPDATE SET last_seen_at = now()
     RETURNING id, email, name, picture_url`,
    [sub, profile.email ?? null, profile.name ?? profile.nickname ?? null, profile.picture ?? null],
  );
  return inserted.rows[0];
}

export function requireAuth(req, res, next) {
  const verifier = getVerifier();
  if (!verifier) return next(new HttpError(503, 'Sign-in is not configured on the server'));

  verifier(req, res, async (err) => {
    if (err) return next(new HttpError(err.status || 401, 'Please sign in again'));
    try {
      const token = req.headers.authorization.slice('Bearer '.length);
      const row = await loadUser(req.auth.payload.sub, token);
      req.user = { id: row.id, email: row.email, name: row.name, pictureUrl: row.picture_url };
      next();
    } catch (e) {
      next(e);
    }
  });
}
