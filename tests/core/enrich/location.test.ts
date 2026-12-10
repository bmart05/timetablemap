// parseLocation: LOCATION text -> rooms with building and floor.
import { describe, expect, it } from 'vitest';
import { parseLocation } from '../../../src/core/enrich/location';

describe('parseLocation', () => {
  it('reads Building_Room', () => {
    const { rooms, warnings } = parseLocation('Simon_TH B');
    expect(warnings).toEqual([]);
    expect(rooms).toHaveLength(1);
    expect(rooms[0]).toMatchObject({
      raw: 'Simon_TH B',
      roomId: 'simon-theatre-b',
      building: { id: 'simon' },
      floor: { level: 0 },
      displayName: 'Simon Theatre B',
      hasFloorPlan: false,
    });
  });

  it('splits two rooms separated by a comma', () => {
    const { rooms } = parseLocation('Nancy Rothwell_2A.013 M&T, Nancy Rothwell_2A.012 M&T');
    expect(rooms.map((r) => r.roomId)).toEqual(['nancy-rothwell-2A.013', 'nancy-rothwell-2A.012']);
  });

  it('matches spelling variants of the same room', () => {
    for (const text of ['Kilburn_1.8+1.10', 'Kilburn_1.8/1.10']) {
      expect(parseLocation(text).rooms[0]?.roomId).toBe('kilburn-1.8+1.10');
    }
    for (const text of ['Kilburn_Collab 1+2', 'Kilburn_Collab (1+2)']) {
      expect(parseLocation(text).rooms[0]?.roomId).toBe('kilburn-collab');
    }
    for (const text of ['Nancy Rothwell_Lecture ThA (2A.040)', 'Nancy Rothwell_LECTURE ThA (2A.040)']) {
      expect(parseLocation(text).rooms[0]?.roomId).toBe('nancy-rothwell-theatre-a');
    }
  });

  it('puts IT407 in the IT Building on level 4, not in Kilburn', () => {
    expect(parseLocation('Kilburn_IT407').rooms[0]).toMatchObject({
      building: { id: 'it-building' },
      floor: { level: 4 },
    });
  });

  it('knows the lower first floor', () => {
    expect(parseLocation('Kilburn_LF31').rooms[0]?.floor).toEqual({ level: 0.5, label: 'Lower first floor' });
  });

  it('reads Nancy Rothwell 2A.041', () => {
    expect(parseLocation('Nancy Rothwell_Lecture ThB (2A.041)').rooms[0]).toMatchObject({
      roomId: 'nancy-rothwell-theatre-b',
      building: { id: 'nancy-rothwell' },
    });
  });

  it('reads venues written without "_"', () => {
    expect(parseLocation('Sugden Sports Centre').rooms[0]?.building?.id).toBe('sugden');
    expect(parseLocation('Academy 1').rooms[0]?.building?.id).toBe('manchester-academy');
    expect(parseLocation('Nancy Rothwell CL 4 & 5').rooms[0]?.building?.id).toBe('nancy-rothwell');
  });

  it('returns no rooms for a missing location', () => {
    expect(parseLocation(undefined)).toEqual({ rooms: [], warnings: [] });
    expect(parseLocation('')).toEqual({ rooms: [], warnings: [] });
  });

  it('keeps the building of an unknown room, with a warning', () => {
    const { rooms, warnings } = parseLocation('Kilburn_3.99');
    expect(rooms[0]).toMatchObject({ raw: 'Kilburn_3.99', building: { id: 'kilburn' }, displayName: 'Kilburn 3.99' });
    expect(rooms[0]?.roomId).toBeUndefined();
    expect(warnings).toHaveLength(1);
  });

  it('warns about a completely unknown place', () => {
    const { rooms, warnings } = parseLocation('Mystery Hall_101');
    expect(rooms[0]?.building).toBeUndefined();
    expect(warnings[0]).toMatch(/Unknown location/);
  });
});
