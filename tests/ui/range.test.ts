// Day / week / month: days covered, arrow steps and titles.
import { describe, expect, it } from 'vitest';
import { rangeDays, rangeTitle, stepRange, weekDayTitle } from '../../src/ui/range';

const today = '2026-12-10'; // a Thursday

describe('rangeDays', () => {
  it('covers one day, a Monday-to-Sunday week, or the days of the month', () => {
    expect(rangeDays('day', today)).toEqual([today]);
    expect(rangeDays('week', today)).toHaveLength(7);
    expect(rangeDays('week', today)[0]).toBe('2026-12-07');
    const month = rangeDays('month', today);
    expect(month).toHaveLength(31);
    expect(month[0]).toBe('2026-12-01');
    expect(month.at(-1)).toBe('2026-12-31');
  });
});

describe('stepRange', () => {
  it('moves by a day, a week or a month', () => {
    expect(stepRange('day', today, 1)).toBe('2026-12-11');
    expect(stepRange('week', today, -1)).toBe('2026-12-03');
    expect(stepRange('month', today, 1)).toBe('2027-01-10');
  });
});

describe('rangeTitle', () => {
  it('names nearby days and weeks in words', () => {
    expect(rangeTitle('day', today, today)).toBe('Today');
    expect(rangeTitle('week', '2026-12-13', today)).toBe('This week');
    expect(rangeTitle('week', '2026-12-14', today)).toBe('Next week');
    expect(rangeTitle('week', '2026-12-01', today)).toBe('Last week');
  });

  it('shows dates for other weeks and the month name for months', () => {
    expect(rangeTitle('week', '2026-12-23', today)).toBe('21 Dec – 27 Dec');
    expect(rangeTitle('month', today, today)).toBe('December 2026');
  });
});

describe('weekDayTitle', () => {
  it('marks today', () => {
    expect(weekDayTitle(today, today)).toMatch(/^Today · Thu 10 Dec/);
    expect(weekDayTitle('2026-12-14', today)).toMatch(/^Mon 14 Dec/);
  });
});
