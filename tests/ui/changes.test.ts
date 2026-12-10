// Redraw only what changed.
import { describe, expect, it } from 'vitest';
import { changeGuard, sameMinute } from '../../src/ui/changes';

describe('changeGuard', () => {
  it('says true the first time, then only when an input changes', () => {
    const changed = changeGuard();
    const events: unknown[] = [];
    expect(changed([events, '2026-12-10', undefined])).toBe(true);
    expect(changed([events, '2026-12-10', undefined])).toBe(false);
    expect(changed([events, '2026-12-11', undefined])).toBe(true);
    expect(changed([events, '2026-12-11', 'uid-1'])).toBe(true);
  });

  it('compares arrays by identity, not contents', () => {
    const changed = changeGuard();
    changed([[1, 2]]);
    expect(changed([[1, 2]])).toBe(true); // a new array counts as a change
  });
});

describe('sameMinute', () => {
  it('compares to the minute', () => {
    expect(sameMinute(new Date('2026-12-10T10:00:05Z'), new Date('2026-12-10T10:00:55Z'))).toBe(true);
    expect(sameMinute(new Date('2026-12-10T10:00:55Z'), new Date('2026-12-10T10:01:05Z'))).toBe(false);
  });
});
