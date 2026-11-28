/** Tests for the .ics calendar builder. */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCalendar, escapeText, foldLine, toIcsDate, icsFilename } from '../src/ics.js';

/** Sample event used by the tests. */
const event = {
  id: 42,
  name: 'Jazz, Blues; and More',
  description: 'Line one\nLine two',
  url: 'https://example.com/tickets',
  startsAt: '2026-12-05T03:30:00.000Z',
  venue: { name: 'The Depot', address: '13 N 400 W', city: 'Salt Lake City', state: 'UT', lat: 40.77, lng: -111.9 },
};

test('dates are UTC basic format', () => {
  assert.equal(toIcsDate('2026-12-05T03:30:00.000Z'), '20261205T033000Z');
});

test('text escapes commas, semicolons, backslashes and newlines', () => {
  assert.equal(escapeText('a,b;c\\d\ne'), 'a\\,b\\;c\\\\d\\ne');
});

test('long lines fold at 75 octets with a leading space', () => {
  const folded = foldLine(`SUMMARY:${'x'.repeat(200)}`);
  for (const line of folded.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75);
  assert.equal(folded.replace(/\r\n /g, ''), `SUMMARY:${'x'.repeat(200)}`);
});

test('calendar has one VEVENT with a 3 hour default length', () => {
  const ics = buildCalendar([event], { now: new Date('2026-11-27T00:00:00Z') });
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
  assert.equal(ics.match(/BEGIN:VEVENT/g).length, 1);
  assert.match(ics, /UID:event-42@happnhub/);
  assert.match(ics, /DTSTART:20261205T033000Z/);
  assert.match(ics, /DTEND:20261205T063000Z/);
  assert.match(ics, /SUMMARY:Jazz\\, Blues\\; and More/);
  assert.match(ics, /GEO:40.77;-111.9/);
});

test('events without a start time are skipped', () => {
  const ics = buildCalendar([{ ...event, startsAt: null }]);
  assert.ok(!ics.includes('BEGIN:VEVENT'));
});

test('filenames are slugged', () => {
  assert.equal(icsFilename('Taylor Swift @ Vivint Arena!'), 'taylor-swift-vivint-arena.ics');
  assert.equal(icsFilename('!!!'), 'event.ics');
});
