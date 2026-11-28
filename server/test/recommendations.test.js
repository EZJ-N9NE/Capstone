/** Recommendation ranking tests. Needs the local database; each test is rolled back. */

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { pool } from '../src/db.js';
import { buildRecommendationsQuery } from '../src/controllers/recommendationsController.js';

let client;
before(async () => { client = await pool.connect(); });
after(async () => { client.release(); await pool.end(); });

/** Runs fn inside a transaction that is always rolled back. */
async function inRollback(fn) {
  await client.query('BEGIN');
  try { await fn(); } finally { await client.query('ROLLBACK'); }
}

/** Search center on the equator, far from any real events. */
const ORIGIN = { lng: 30, lat: 0 };

/** Creates test users, categories and venues, plus an event() helper. */
async function setup() {
  const one = async (sql, params) => (await client.query(sql, params)).rows[0].id;
  const userId = await one(`INSERT INTO users (auth0_sub) VALUES ('test|recs') RETURNING id`);
  const otherUser = await one(`INSERT INTO users (auth0_sub) VALUES ('test|other') RETURNING id`);
  const music = await one(`INSERT INTO categories (name) VALUES ('test-Music') RETURNING id`);
  const rock = await one(`INSERT INTO categories (name, parent_id) VALUES ('test-Rock', $1) RETURNING id`, [music]);
  const sports = await one(`INSERT INTO categories (name) VALUES ('test-Sports') RETURNING id`);
  const venue = (name, lat) => one(
    `INSERT INTO venues (external_id, name, location)
     VALUES ($1, $1, ST_SetSRID(ST_MakePoint($2, $3), 4326)::geography) RETURNING id`,
    [`test-${name}`, ORIGIN.lng, lat],
  );
  const near = await venue('near', 0.01);
  const near2 = await venue('near2', 0.02);
  const far = await venue('far', 1);

  const event = async (name, venueId, days, categories) => {
    const id = await one(
      `INSERT INTO events (external_id, name, starts_at, venue_id)
       VALUES ($1, $1, now() + make_interval(days => $2), $3) RETURNING id`,
      [`test-${name}-${days}`, days, venueId],
    );
    for (const c of categories) await client.query('INSERT INTO event_categories VALUES ($1, $2)', [id, c]);
    return id;
  };
  return { userId, otherUser, music, rock, sports, near, near2, far, event };
}

/** Runs the recommendations query for a user around ORIGIN. */
const run = async (userId) => {
  const { text, params } = buildRecommendationsQuery(userId, { ...ORIGIN, radiusKm: 25, limit: 20 });
  return (await client.query(text, params)).rows;
};

test('ranks events matching saved categories first and excludes saved ones', async () => {
  await inRollback(async () => {
    const s = await setup();
    const saved = await s.event('saved-rock-show', s.near, 3, [s.music, s.rock]);
    await client.query('INSERT INTO user_favorites (user_id, event_id) VALUES ($1, $2)', [s.userId, saved]);

    await s.event('other-rock-show', s.near2, 10, [s.music, s.rock]);
    await s.event('pop-show', s.near2, 10, [s.music]);
    await s.event('ball-game', s.near2, 1, [s.sports]);
    await s.event('venue-game', s.near, 1, [s.sports]);
    await s.event('far-rock-show', s.far, 10, [s.music, s.rock]);

    const rows = await run(s.userId);
    const names = rows.map((r) => r.name);
    assert.equal(names[0], 'test-other-rock-show-10');
    assert.deepEqual(new Set(names), new Set(['test-other-rock-show-10', 'test-pop-show-10', 'test-venue-game-1']));
    assert.equal(rows[0].reason_category, 'test-Rock');
    assert.equal(rows[0].personalized, true);
    assert.equal(rows.find((r) => r.name === 'test-venue-game-1').fav_venue, true);
  });
});

test('repeating shows collapse to one entry', async () => {
  await inRollback(async () => {
    const s = await setup();
    const saved = await s.event('saved', s.near, 3, [s.rock]);
    await client.query('INSERT INTO user_favorites (user_id, event_id) VALUES ($1, $2)', [s.userId, saved]);
    for (const days of [5, 6, 7]) {
      await client.query(
        `INSERT INTO events (external_id, name, starts_at, venue_id)
         VALUES ($1, 'test-nightly', now() + make_interval(days => $2), $3)`,
        [`test-nightly-${days}`, days, s.near],
      );
    }
    await client.query(
      `INSERT INTO event_categories SELECT id, $1 FROM events WHERE name = 'test-nightly'`, [s.rock],
    );
    const rows = await run(s.userId);
    assert.equal(rows.filter((r) => r.name === 'test-nightly').length, 1);
  });
});

test('with no saved events it falls back to popular events nearby', async () => {
  await inRollback(async () => {
    const s = await setup();
    await s.event('quiet', s.near, 2, [s.sports]);
    const popular = await s.event('popular', s.near, 20, [s.music]);
    await client.query('INSERT INTO user_favorites (user_id, event_id) VALUES ($1, $2)', [s.otherUser, popular]);

    const rows = await run(s.userId);
    assert.equal(rows[0].name, 'test-popular-20');
    assert.equal(rows[0].personalized, false);
    assert.equal(rows.length, 2);
  });
});
