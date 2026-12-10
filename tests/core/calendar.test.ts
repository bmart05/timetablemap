// Week and month arithmetic on day keys, and eventsInRange.
import { describe, expect, it } from 'vitest';
import {
  eventsInRange,
  shiftDay,
  shiftMonth,
  ukMonthGrid,
  ukWeekKeys,
  type EnrichedEvent,
} from '../../src/core';

function event(uid: string, start: string): EnrichedEvent {
  const s = new Date(start);
  return {
    uid,
    start: s,
    end: new Date(s.getTime() + 3_600_000),
    sessionType: 'lecture',
    sessionLabel: 'Lecture 1',
    rooms: [],
    warnings: [],
  };
}

describe('shiftDay / shiftMonth', () => {
  it('crosses month and year ends', () => {
    expect(shiftDay('2026-12-31', 1)).toBe('2027-01-01');
    expect(shiftDay('2027-03-01', -1)).toBe('2027-02-28');
  });

  it('keeps the day of the month, clamped to the shorter month', () => {
    expect(shiftMonth('2026-12-10', 1)).toBe('2027-01-10');
    expect(shiftMonth('2027-01-31', 1)).toBe('2027-02-28');
    expect(shiftMonth('2026-03-31', -1)).toBe('2026-02-28');
    expect(shiftMonth('2026-01-15', -1)).toBe('2025-12-15');
  });
});

describe('ukWeekKeys', () => {
  it('returns Monday to Sunday for a midweek day', () => {
    // Thu 10 Dec 2026.
    expect(ukWeekKeys('2026-12-10')).toEqual([
      '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10',
      '2026-12-11', '2026-12-12', '2026-12-13',
    ]);
  });

  it('treats Sunday as the end of the week, not the start', () => {
    expect(ukWeekKeys('2026-12-13')[0]).toBe('2026-12-07');
    expect(ukWeekKeys('2026-12-14')[0]).toBe('2026-12-14');
  });

  it('is unaffected by the clocks going back (Sun 25 Oct 2026)', () => {
    expect(ukWeekKeys('2026-10-25')).toEqual([
      '2026-10-19', '2026-10-20', '2026-10-21', '2026-10-22',
      '2026-10-23', '2026-10-24', '2026-10-25',
    ]);
  });
});

describe('ukMonthGrid', () => {
  it('covers December 2026 in whole Monday-to-Sunday weeks', () => {
    const grid = ukMonthGrid('2026-12-10');
    // 1 Dec 2026 is a Tuesday and 31 Dec a Thursday: 5 rows.
    expect(grid).toHaveLength(5);
    expect(grid[0]![0]).toBe('2026-11-30');
    expect(grid[4]![6]).toBe('2027-01-03');
    expect(grid.every((week) => week.length === 7)).toBe(true);
  });

  it('needs six rows when a 31-day month starts on a Sunday', () => {
    // 1 Mar 2026 is a Sunday.
    const grid = ukMonthGrid('2026-03-20');
    expect(grid).toHaveLength(6);
    expect(grid[0]![6]).toBe('2026-03-01');
    expect(grid[5]![1]).toBe('2026-03-31');
  });
});

describe('eventsInRange', () => {
  it('picks the events of a week that spans BST -> GMT, by UK day', () => {
    const week = ukWeekKeys('2026-10-21'); // Mon 19 – Sun 25 Oct 2026
    const events = [
      event('sun-late', '2026-10-25T23:30:00Z'), // 23:30 GMT Sun 25: in
      event('wed', '2026-10-21T09:00:00Z'),
      // 23:30 UTC Sun 18 Oct is 00:30 BST Mon 19: in
      event('mon-early', '2026-10-18T23:30:00Z'),
      // 23:30 UTC Sat 17 Oct is 00:30 BST Sun 18, the week before: out
      event('before', '2026-10-17T23:30:00Z'),
      event('after', '2026-10-26T00:30:00Z'), // 00:30 GMT Mon 26: out
    ];
    expect(eventsInRange(events, week).map((e) => e.uid)).toEqual(['mon-early', 'wed', 'sun-late']);
  });
});
