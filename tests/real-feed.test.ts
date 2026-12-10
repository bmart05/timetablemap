// Runs the whole pipeline over your full downloaded feed, if you have one.
// data/raw/ is gitignored, so this test is skipped on other machines and in CI.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { enrichEvents, parseCalendar } from '../src/core';

const FEED = 'data/raw/feed.ics';

describe.skipIf(!existsSync(FEED))('the real feed', () => {
  it('enriches every event without throwing', () => {
    const raw = parseCalendar(readFileSync(FEED, 'utf8'));
    const events = enrichEvents(raw);
    expect(events.length).toBe(raw.length);
    expect(events.length).toBeGreaterThan(0);
    // Every event with a location should at least be placed in a building.
    const unplaced = events.flatMap((e) => e.rooms).filter((r) => !r.building);
    expect(unplaced.map((r) => r.raw)).toEqual([]);
  });
});
