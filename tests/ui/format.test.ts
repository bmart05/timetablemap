// Display text for places and days.
import { describe, expect, it } from 'vitest';
import { BUILDINGS, type RoomRef } from '../../src/core';
import { floorBadgeText } from '../../src/ui/components/floorBadge';
import { laterWhen, nextCardText } from '../../src/ui/components/nextCard';
import { dayLabel, placeOf, shiftDay, whereText } from '../../src/ui/format';

function room(buildingId: string | undefined, displayName: string, floor?: string): RoomRef {
  const building = BUILDINGS.find((b) => b.id === buildingId);
  return {
    raw: displayName,
    displayName,
    hasFloorPlan: false,
    ...(building ? { building } : {}),
    ...(floor ? { floor: { level: 0, label: floor } } : {}),
  };
}

describe('placeOf', () => {
  it('strips the building alias from the room name', () => {
    expect(placeOf(room('simon', 'Simon Theatre B', 'Ground floor'))).toEqual({
      building: 'Simon',
      floor: 'Ground floor',
      room: 'Theatre B',
    });
    expect(placeOf(room('it-building', 'IT Building 407')).room).toBe('407');
  });

  it('falls back to the room text when the building is unknown', () => {
    expect(placeOf(room(undefined, 'Somewhere X'))).toEqual({ building: 'Somewhere X', room: '' });
  });
});

describe('whereText', () => {
  it('describes one room', () => {
    expect(whereText([room('kilburn', 'Kilburn 2.19', 'Second floor')])).toBe('Kilburn · Second floor · 2.19');
  });

  it('shares building and floor for two rooms on the same floor', () => {
    const rooms = [room('kilburn', 'Kilburn 1.8', 'First floor'), room('kilburn', 'Kilburn 1.10', 'First floor')];
    expect(whereText(rooms)).toBe('Kilburn · First floor · 1.8 + 1.10');
  });

  it('lists rooms in different places separately', () => {
    const rooms = [room('kilburn', 'Kilburn 1.8', 'First floor'), room('it-building', 'IT Building 407', 'Fourth floor')];
    expect(whereText(rooms)).toBe('Kilburn · First floor · 1.8 / IT Building · Fourth floor · 407');
  });

  it('says when there is no location', () => {
    expect(whereText([])).toBe('No location');
  });
});

describe('days', () => {
  it('shifts across month and year ends', () => {
    expect(shiftDay('2026-12-31', 1)).toBe('2027-01-01');
    expect(shiftDay('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('shifts across the clocks changing', () => {
    expect(shiftDay('2026-10-24', 1)).toBe('2026-10-25');
    expect(shiftDay('2026-10-25', 1)).toBe('2026-10-26');
  });

  it('labels nearby days in words and others by date', () => {
    expect(dayLabel('2026-12-10', '2026-12-10')).toBe('Today');
    expect(dayLabel('2026-12-11', '2026-12-10')).toBe('Tomorrow');
    expect(dayLabel('2026-12-09', '2026-12-10')).toBe('Yesterday');
    expect(dayLabel('2026-12-14', '2026-12-10')).toMatch(/Mon 14 Dec/);
  });
});

describe('component text', () => {
  const event = {
    uid: 'a',
    start: new Date('2026-12-15T10:00:00Z'),
    end: new Date('2026-12-15T11:00:00Z'),
    module: { code: 'COMP23311', name: 'Software Engineering 1' },
    sessionType: 'lecture' as const,
    sessionLabel: 'Lecture 1',
    rooms: [room('simon', 'Simon Theatre B', 'Ground floor')],
    warnings: [],
  };

  it('says Next before the event and Now while it is on', () => {
    expect(nextCardText({ today: event, hadEventsToday: true, now: new Date('2026-12-15T09:00:00Z') })).toBe(
      'Next: 10:00 · Software Engineering 1 · Simon · Ground floor · Theatre B',
    );
    expect(nextCardText({ today: event, hadEventsToday: true, now: new Date('2026-12-15T10:30:00Z') })).toMatch(
      /^Now: 10:00/,
    );
  });

  it('points to the next event after today once today is over', () => {
    // Thu 10 Dec 2026, evening; the event is on Tue 15 Dec.
    const now = new Date('2026-12-10T20:00:00Z');
    expect(nextCardText({ later: event, hadEventsToday: true, now })).toBe(
      'Done for today · next: Tue 10:00 Software Engineering 1',
    );
    expect(nextCardText({ later: event, hadEventsToday: false, now })).toBe(
      'Nothing today · next: Tue 10:00 Software Engineering 1',
    );
  });

  it('says when nothing is left at all', () => {
    expect(nextCardText({ hadEventsToday: true, now: new Date() })).toBe('Done for today');
  });

  it('puts a back arrow on the floor badge', () => {
    expect(floorBadgeText(event.rooms)).toBe('← Simon · Ground floor · Theatre B');
  });
});

describe('laterWhen', () => {
  const now = new Date('2026-12-10T20:00:00Z'); // Thu 10 Dec

  it('uses Tomorrow, then the weekday, then the date', () => {
    expect(laterWhen(new Date('2026-12-11T09:00:00Z'), now)).toBe('Tomorrow 09:00');
    expect(laterWhen(new Date('2026-12-16T09:00:00Z'), now)).toBe('Wed 09:00');
    expect(laterWhen(new Date('2026-12-17T09:00:00Z'), now)).toMatch(/^Thu 17 Dec 09:00$/);
  });

  it('uses the UK day, including after the clocks change', () => {
    // 23:30 UTC on 30 Sep is 00:30 BST on Thu 1 Oct: tomorrow, seen from 30 Sep.
    expect(laterWhen(new Date('2026-09-30T23:30:00Z'), new Date('2026-09-30T12:00:00Z'))).toBe('Tomorrow 00:30');
  });

});
