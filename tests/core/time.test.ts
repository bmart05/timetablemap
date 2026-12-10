// formatUkTime: UTC instants shown in UK local time.
import { describe, expect, it } from 'vitest';
import { formatUkDate, formatUkTime, ukDayKey } from '../../src/core';

describe('formatUkTime', () => {
  it('adds an hour in summer (BST)', () => {
    expect(formatUkTime(new Date('2026-09-29T09:00:00Z'))).toBe('10:00');
  });

  it('shows the same time in winter (GMT)', () => {
    expect(formatUkTime(new Date('2026-12-10T16:00:00Z'))).toBe('16:00');
  });

  it('handles the day the clocks go back', () => {
    // 25 Oct 2026: 00:30 UTC is 01:30 BST; 01:30 UTC is 01:30 GMT.
    expect(formatUkTime(new Date('2026-10-25T00:30:00Z'))).toBe('01:30');
    expect(formatUkTime(new Date('2026-10-25T01:30:00Z'))).toBe('01:30');
  });

  it('formats the date in UK time too', () => {
    // 23:30 UTC on 30 Sep is already 1 Oct in the UK.
    expect(formatUkDate(new Date('2026-09-30T23:30:00Z'))).toMatch(/1 Oct/);
  });
});

describe('ukDayKey', () => {
  it('uses the UK day, not the UTC day, in summer (BST)', () => {
    // 23:30 UTC on 30 Sep is 00:30 BST on 1 Oct.
    expect(ukDayKey(new Date('2026-09-30T23:30:00Z'))).toBe('2026-10-01');
  });

  it('matches the UTC day in winter (GMT)', () => {
    expect(ukDayKey(new Date('2026-12-10T23:30:00Z'))).toBe('2026-12-10');
    expect(ukDayKey(new Date('2026-12-11T00:00:00Z'))).toBe('2026-12-11');
  });
});
