// Consistency checks for the hand-written lookup tables.
import { describe, expect, it } from 'vitest';
import { BUILDINGS, findBuildingById } from '../../../src/core/data/buildings';
import { ROOMS, normaliseRoomText } from '../../../src/core/data/rooms';
import { MODULE_NAMES } from '../../../src/core/data/modules';

describe('lookup tables', () => {
  it('every room belongs to a known building', () => {
    for (const room of ROOMS) expect(findBuildingById(room.buildingId), room.id).toBeDefined();
  });

  it('ids are unique', () => {
    expect(new Set(ROOMS.map((r) => r.id)).size).toBe(ROOMS.length);
    expect(new Set(BUILDINGS.map((b) => b.id)).size).toBe(BUILDINGS.length);
  });

  it('no alias points at two different rooms', () => {
    const seen = new Map<string, string>();
    for (const room of ROOMS) {
      for (const alias of room.aliases) {
        const key = normaliseRoomText(alias);
        expect(seen.get(key) ?? room.id, alias).toBe(room.id);
        seen.set(key, room.id);
      }
    }
  });

  it('every building is on the Oxford Road campus', () => {
    for (const b of BUILDINGS) {
      expect(b.lat, b.id).toBeGreaterThan(53.46);
      expect(b.lat, b.id).toBeLessThan(53.475);
      expect(b.lng, b.id).toBeGreaterThan(-2.24);
      expect(b.lng, b.id).toBeLessThan(-2.225);
    }
  });

  it('module names have no broken characters', () => {
    for (const name of Object.values(MODULE_NAMES)) expect(name).not.toContain('¿');
  });
});
