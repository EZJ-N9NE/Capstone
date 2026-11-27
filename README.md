# HappnHub

Local event discovery with a map and location search.

## Prerequisites
- Node.js 20+
- Docker Desktop
- A [Mapbox](https://account.mapbox.com/) access token
- A [SeatGeek Platform API](https://seatgeek.com/account/develop) client ID (only needed for ingestion)

## Setup

```sh
docker compose up -d

# 2. API server
cd server
cp .env.example .env        # fill in SEATGEEK_CLIENT_ID
npm install
npm run dev                 # http://localhost:4000

# 3. Client (in a second terminal)
cd client
cp .env.example .env        
npm install
npm run dev                 # http://localhost:5173
```

## Loading real events

Events come from SeatGeek for the metro areas listed in `server/src/scripts/cities.js`
(SLC, Albuquerque, and ~30 major US cities). Each run also deletes events that have already happened.

```sh
cd server
npm run ingest                          # all cities (~90k events, ~15-20 min)
npm run ingest -- --cities slc,abq      # specific cities by slug
npm run ingest -- --lat 40.76 --lng -111.89 --radius 50   # one custom point
npm run ingest -- --days 90             # only the next 90 days (default 365)
```

In production, the `happnhub-ingest` cron job in `render.yaml` runs this daily.

## Tests

```sh
cd server
npm test    # requires the database to be running
```

## API

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/health` | Health check |
| GET | `/api/events` | Search: `lat`, `lng`, `radius` (km), `q`, `category`, `from`, `to`, `limit`, `offset` |
| GET | `/api/events/:id` | Single event |
| GET | `/api/categories` | Categories that have events, with event counts. `parentId` is null for groups (Music, Sports, ...) and set for subcategories (Rock, Basketball, ...). Events can have several categories. |
| GET | `/api/geocode?q=` | Place name → coordinates (Mapbox) |
| GET | `/api/events/:id/ics` | One event as a downloadable `.ics` calendar file |
| GET | `/api/me` | 🔒 Signed-in user's profile (creates the user on first call) |
| GET | `/api/me/favorites` | 🔒 Saved events, soonest first |
| PUT / DELETE | `/api/me/favorites/:eventId` | 🔒 Save / unsave an event (idempotent) |
| GET | `/api/me/recommendations` | 🔒 "For You" events: `lat`, `lng`, `radius`, `limit`. Ranked by the categories and venues of saved events, then proximity, how soon, and popularity; popular nearby events for users with no saves |
| GET | `/api/me/calendar` | 🔒 The user's private calendar-feed URL (created on first call) |
| POST | `/api/me/calendar/reset` | 🔒 Replace the feed URL; the old one stops working |
| GET | `/api/calendar/:token.ics` | Subscribable feed of a user's saved events (the token is the secret) |

🔒 = needs `Authorization: Bearer <Auth0 access token>`.

## Sign-in (Auth0)

The client uses an Auth0 **Single Page Application** and the server verifies access tokens for an Auth0 **API**
(identifier `https://happnhub-api`). Set `VITE_AUTH0_DOMAIN`, `VITE_AUTH0_CLIENT_ID`, `VITE_AUTH0_AUDIENCE` in
`client/.env` and `AUTH0_DOMAIN`, `AUTH0_AUDIENCE` in `server/.env`. In the Auth0 dashboard:

- Application → Allowed Callback / Logout URLs and Web Origins: `http://localhost:5173` and the deployed site URL
- API → Application Access: allow user access for the HappnHub application, and turn on **Allow Offline Access**
  (refresh tokens keep users signed in across reloads)

Responses are `{ data, meta }` on success and `{ error: { message } }` on failure.
