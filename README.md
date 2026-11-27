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

Responses are `{ data, meta }` on success and `{ error: { message } }` on failure.
