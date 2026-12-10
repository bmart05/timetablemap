// Floor-plan specs: checking them against rooms.ts and tracing them to GeoJSON.
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ROOMS } from '../../src/core/data/rooms';
import { signedArea } from '../../scripts/lib/geometry';
import { traceSpec, validateSpec, type FloorPlanSpec } from '../../scripts/lib/floorplanSpec';

const rooms = [
  { id: 'nancy-rothwell-theatre-b', buildingId: 'nancy-rothwell', level: 1 },
  { id: 'kilburn-lf31', buildingId: 'kilburn', level: 0.5 },
];

// About 0.05 m per pixel, north up: x -> east, y -> south.
const px = (x: number, y: number): [number, number] => [-2.234 + x * 7.5e-7, 53.469 - y * 4.5e-7];
function spec(overrides: Partial<FloorPlanSpec> = {}): FloorPlanSpec {
  return {
    buildingId: 'nancy-rothwell',
    level: 1,
    source: 'Traced from a test plan',
    image: 'test.png page 1',
    controlPoints: [
      { name: 'NW', pixel: [0, 0], lngLat: px(0, 0) },
      { name: 'NE', pixel: [1000, 0], lngLat: px(1000, 0) },
      { name: 'SW', pixel: [0, 600], lngLat: px(0, 600) },
    ],
    shapes: [
      { kind: 'floor', pixels: [[0, 0], [1000, 0], [1000, 600], [0, 600]] },
      { kind: 'room', ref: 'nancy-rothwell-theatre-b', name: 'Theatre B', pixels: [[100, 100], [300, 100], [300, 250], [100, 250]] },
    ],
    ...overrides,
  };
}

describe('validateSpec', () => {
  it('accepts a good spec', () => {
    expect(validateSpec(spec(), rooms)).toEqual([]);
  });

  it('catches unknown rooms, wrong buildings and wrong floors', () => {
    const shapes = (ref: string) => [spec().shapes[0]!, { kind: 'room' as const, ref, pixels: spec().shapes[1]!.pixels }];
    expect(validateSpec(spec({ shapes: shapes('nowhere') }), rooms)[0]).toMatch(/no room with id/);
    expect(validateSpec(spec({ shapes: shapes('kilburn-lf31') }), rooms)[0]).toMatch(/is in kilburn/);
    expect(validateSpec(spec({ level: 2 }), rooms)[0]).toMatch(/rooms.ts puts this room on level 1, the spec says 2/);
  });

  it('needs a floor outline and enough control points', () => {
    const errors = validateSpec(spec({ controlPoints: [], shapes: [spec().shapes[1]!] }), rooms);
    expect(errors).toContain('needs at least 3 control points that are not checkOnly');
    expect(errors).toContain('has no "floor" outline');
  });
});

describe('traceSpec', () => {
  const { geojson, roomRefs, fit } = traceSpec(spec());

  it('maps pixels onto the map', () => {
    const room = geojson.features.find((f) => f.properties.ref === 'nancy-rothwell-theatre-b')!;
    const ring = room.geometry.coordinates[0]!;
    expect(ring).toContainEqual(px(100, 100).map((n) => Math.round(n * 1e7) / 1e7));
    expect(fit.rms).toBeLessThan(0.01);
  });

  it('closes rings and makes them anticlockwise, as GeoJSON wants', () => {
    for (const feature of geojson.features) {
      const ring = feature.geometry.coordinates[0]!;
      expect(ring[0]).toEqual(ring.at(-1));
      expect(signedArea(ring)).toBeGreaterThan(0);
    }
  });

  it('puts the floor first and lists the traced rooms', () => {
    expect(geojson.features[0]!.properties.kind).toBe('floor');
    expect(geojson.source).toBe('Traced from a test plan');
    expect(roomRefs).toEqual(['nancy-rothwell-theatre-b']);
  });
});

describe('committed specs', () => {
  const dir = 'scripts/floorplan-specs';
  const files = readdirSync(dir).filter((f) => f.endsWith('.json'));
  const allRooms = ROOMS.map((r) => ({ id: r.id, buildingId: r.buildingId, ...(r.floor ? { level: r.floor.level } : {}) }));

  it('are all valid against rooms.ts', () => {
    for (const file of files) {
      const s = JSON.parse(readFileSync(`${dir}/${file}`, 'utf8')) as FloorPlanSpec;
      expect(validateSpec(s, allRooms), file).toEqual([]);
    }
  });
});
