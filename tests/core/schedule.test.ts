// eventsOnDay, nextEvent and buildingsInUse: the questions the map screen asks.
// The events are built by hand so each test shows exactly what it depends on.
import { describe, expect, it } from 'vitest';
import { BUILDINGS, buildingsInUse, eventsOnDay, nextEvent, type EnrichedEvent, type RoomRef } from '../../src/core';

function room(buildingId: string, displayName: string): RoomRef {
  const building = BUILDINGS.find((b) => b.id === buildingId);
  if (!building) throw new Error(`No building ${buildingId}`);
  return { raw: displayName, building, displayName, hasFloorPlan: false };
}

function event(uid: string, start: string, end: string, rooms: RoomRef[] = []): EnrichedEvent {
  return {
    uid,
    start: new Date(start),
    end: new Date(end),
    sessionType: 'lecture',
    sessionLabel: 'Lecture 1',
    rooms,
    warnings: [],
  };
}

describe('eventsOnDay', () => {
  it('returns only that UK day, sorted by start time', () => {
    const events = [
      event('afternoon', '2026-12-10T15:00:00Z', '2026-12-10T16:00:00Z'),
      event('other-day', '2026-12-11T09:00:00Z', '2026-12-11T10:00:00Z'),
      event('morning', '2026-12-10T09:00:00Z', '2026-12-10T10:00:00Z'),
    ];
    expect(eventsOnDay(events, '2026-12-10').map((e) => e.uid)).toEqual(['morning', 'afternoon']);
  });

  it('puts a late-evening BST event on the next UK day', () => {
    // 23:30 UTC on 30 Sep is 00:30 on 1 Oct in the UK.
    const late = event('late', '2026-09-30T23:30:00Z', '2026-10-01T00:30:00Z');
    expect(eventsOnDay([late], '2026-09-30')).toEqual([]);
    expect(eventsOnDay([late], '2026-10-01')).toEqual([late]);
  });

  it('does not change the order of the array it was given', () => {
    const events = [
      event('b', '2026-12-10T15:00:00Z', '2026-12-10T16:00:00Z'),
      event('a', '2026-12-10T09:00:00Z', '2026-12-10T10:00:00Z'),
    ];
    eventsOnDay(events, '2026-12-10');
    expect(events.map((e) => e.uid)).toEqual(['b', 'a']);
  });
});

describe('nextEvent', () => {
  const events = [
    event('second', '2026-12-10T12:00:00Z', '2026-12-10T13:00:00Z'),
    event('first', '2026-12-10T09:00:00Z', '2026-12-10T11:00:00Z'),
  ];

  it('returns the next event to start', () => {
    expect(nextEvent(events, new Date('2026-12-10T08:00:00Z'))?.uid).toBe('first');
  });

  it('counts an event in progress as next', () => {
    expect(nextEvent(events, new Date('2026-12-10T10:30:00Z'))?.uid).toBe('first');
  });

  it('moves on once an event has ended', () => {
    expect(nextEvent(events, new Date('2026-12-10T11:00:00Z'))?.uid).toBe('second');
  });

  it('returns undefined when nothing is left', () => {
    expect(nextEvent(events, new Date('2026-12-10T13:00:00Z'))).toBeUndefined();
  });
});

describe('buildingsInUse', () => {
  it('collects buildings from every room, without duplicates', () => {
    const events = [
      // A two-room event in two different buildings.
      event('a', '2026-12-10T09:00:00Z', '2026-12-10T10:00:00Z', [
        room('kilburn', 'Kilburn 1.8'),
        room('it-building', 'IT Building 407'),
      ]),
      event('b', '2026-12-10T11:00:00Z', '2026-12-10T12:00:00Z', [room('kilburn', 'Kilburn LF31')]),
    ];
    expect([...buildingsInUse(events)].sort()).toEqual(['it-building', 'kilburn']);
  });

  it('skips rooms whose building is unknown and events with no room', () => {
    const unknown: RoomRef = { raw: 'Somewhere_X', displayName: 'Somewhere X', hasFloorPlan: false };
    const events = [
      event('a', '2026-12-10T09:00:00Z', '2026-12-10T10:00:00Z', [unknown]),
      event('online', '2026-12-10T11:00:00Z', '2026-12-10T12:00:00Z'),
    ];
    expect(buildingsInUse(events).size).toBe(0);
  });
});
