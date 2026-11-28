-- HappnHub database schema. Every statement is safe to run more than once.

-- PostGIS stores points as (longitude, latitude).
CREATE EXTENSION IF NOT EXISTS postgis;

-- Two-level category tree. parent_id is NULL for top-level groups.
CREATE TABLE IF NOT EXISTS categories (
  id          SERIAL PRIMARY KEY,
  name        TEXT NOT NULL UNIQUE,
  external_id TEXT UNIQUE
);

ALTER TABLE categories ADD COLUMN IF NOT EXISTS parent_id INTEGER REFERENCES categories(id) ON DELETE SET NULL;

-- Venues and their locations.
CREATE TABLE IF NOT EXISTS venues (
  id          SERIAL PRIMARY KEY,
  external_id TEXT UNIQUE,
  name        TEXT NOT NULL,
  address     TEXT,
  city        TEXT,
  state       TEXT,
  postal_code TEXT,
  location    GEOGRAPHY(POINT, 4326) NOT NULL
);

CREATE INDEX IF NOT EXISTS venues_location_gix ON venues USING GIST (location);

-- Events. search_vector powers keyword search.
CREATE TABLE IF NOT EXISTS events (
  id            SERIAL PRIMARY KEY,
  external_id   TEXT UNIQUE,
  name          TEXT NOT NULL,
  description   TEXT,
  url           TEXT,
  image_url     TEXT,
  starts_at     TIMESTAMPTZ,
  price_min     NUMERIC(10, 2),
  price_max     NUMERIC(10, 2),
  currency      TEXT,
  venue_id      INTEGER REFERENCES venues(id) ON DELETE SET NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  search_vector TSVECTOR GENERATED ALWAYS AS (
    setweight(to_tsvector('english', coalesce(name, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(description, '')), 'B')
  ) STORED
);

CREATE INDEX IF NOT EXISTS events_search_gin ON events USING GIN (search_vector);
CREATE INDEX IF NOT EXISTS events_starts_at_idx ON events (starts_at);
CREATE INDEX IF NOT EXISTS events_venue_idx ON events (venue_id);

-- Events used to have a single category; they now use event_categories.
ALTER TABLE events DROP COLUMN IF EXISTS category_id;

-- Which categories each event has.
CREATE TABLE IF NOT EXISTS event_categories (
  event_id    INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  PRIMARY KEY (event_id, category_id)
);

CREATE INDEX IF NOT EXISTS event_categories_category_idx ON event_categories (category_id);

-- Users who signed in with Auth0. auth0_sub is Auth0's user ID.
CREATE TABLE IF NOT EXISTS users (
  id           SERIAL PRIMARY KEY,
  auth0_sub    TEXT NOT NULL UNIQUE,
  email        TEXT,
  name         TEXT,
  picture_url  TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Secret token in each user's calendar feed URL.
ALTER TABLE users ADD COLUMN IF NOT EXISTS calendar_token TEXT UNIQUE;

-- Saved events. Rows are deleted with the event once it is over.
CREATE TABLE IF NOT EXISTS user_favorites (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_id   INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, event_id)
);

CREATE INDEX IF NOT EXISTS user_favorites_event_idx ON user_favorites (event_id);
