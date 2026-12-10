// The building filter and merge rules from scripts/lib, on small made-up
// shapes (unit squares), so each test shows exactly what it depends on.
import { describe, expect, it } from 'vitest';
import {
  decideBuilding,
  groupBuildings,
  normaliseName,
  slug,
  type Candidate,
  type FilterContext,
  type KeptBuilding,
} from '../../scripts/lib/campusBuildings';
import { centroid, pointInGeometry, touches, type Geometry } from '../../scripts/lib/geometry';

/** An anticlockwise square with its bottom-left corner at (x, y). */
function square(x: number, y: number, size = 1): Geometry {
  return {
    type: 'Polygon',
    coordinates: [[[x, y], [x + size, y], [x + size, y + size], [x, y + size], [x, y]]],
  };
}

describe('geometry', () => {
  it('finds points inside, and not inside holes', () => {
    const withHole: Geometry = {
      type: 'Polygon',
      coordinates: [
        [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]],
        [[4, 4], [4, 6], [6, 6], [6, 4], [4, 4]],
      ],
    };
    expect(pointInGeometry([1, 1], withHole)).toBe(true);
    expect(pointInGeometry([5, 5], withHole)).toBe(false);
    expect(pointInGeometry([11, 5], withHole)).toBe(false);
  });

  it('works out the centre of a square', () => {
    expect(centroid(square(2, 4, 2))).toEqual([3, 5]);
  });

  it('says shapes touch when they share a corner or overlap', () => {
    expect(touches(square(0, 0), square(1, 0))).toBe(true); // shared edge
    expect(touches(square(0, 0), square(0.5, 0.5))).toBe(true); // overlap
    expect(touches(square(0, 0), square(3, 0))).toBe(false);
  });
});

describe('decideBuilding', () => {
  const ctx: FilterContext = {
    ours: new Set(['way/1']),
    include: new Map([['way/2', 'checked by hand']]),
    exclude: new Map([['way/3', 'a music college']]),
    uomCampus: [square(0, 0, 10)],
    otherCampuses: [{ name: 'MMU All Saints', geometry: square(20, 0, 10) }],
  };
  const at = (key: string, x: number, tags: Record<string, string> = { building: 'university' }): Candidate => ({
    key,
    tags,
    geometry: square(x, 1),
  });

  it('always keeps our own buildings and the INCLUDE list', () => {
    expect(decideBuilding(at('way/1', 50), ctx).keep).toBe(true);
    expect(decideBuilding(at('way/2', 50), ctx)).toEqual({ keep: true, reason: 'INCLUDE list: checked by hand' });
  });

  it('drops the EXCLUDE list even on campus', () => {
    expect(decideBuilding(at('way/3', 1), ctx).keep).toBe(false);
  });

  it('drops buildings whose tags say MMU, wherever they are', () => {
    expect(decideBuilding(at('way/4', 1, { building: 'university', operator: 'Manchester Metropolitan University' }), ctx).keep).toBe(false);
    expect(decideBuilding(at('way/5', 1, { building: 'yes', name: 'The Salutation', operator: 'The Union MMU' }), ctx).keep).toBe(false);
  });

  it('keeps buildings inside the UoM campus and drops those inside another campus', () => {
    expect(decideBuilding(at('way/6', 1), ctx).keep).toBe(true);
    expect(decideBuilding(at('way/7', 21), ctx)).toEqual({
      keep: false,
      reason: 'centre is inside the "MMU All Saints" campus area',
    });
  });

  it('keeps a UoM-operated building off campus, but not an untagged one', () => {
    expect(decideBuilding(at('way/8', 50, { building: 'yes', operator: 'University of Manchester' }), ctx).keep).toBe(true);
    expect(decideBuilding(at('way/9', 50), ctx).keep).toBe(false);
  });
});

describe('groupBuildings', () => {
  const b = (key: string, name: string | null, geometry: Geometry, buildingId: string | null = null): KeptBuilding => ({
    key,
    name,
    buildingId,
    geometry,
  });

  it('merges parts listed under one of our buildings into one MultiPolygon', () => {
    const { groups } = groupBuildings([
      b('way/1', 'University Place', square(0, 0), 'university-place'),
      b('way/2', 'University place', square(1, 0), 'university-place'),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ groupId: 'university-place', parts: ['way/1', 'way/2'] });
    expect(groups[0]!.geometry.type).toBe('MultiPolygon');
  });

  it('merges touching parts with the same name, ignoring case and spaces', () => {
    const { groups } = groupBuildings([
      b('way/1', 'Williamson Building', square(0, 0, 2)),
      b('way/2', 'williamson  building', square(2, 0)),
    ]);
    expect(groups.map((g) => g.groupId)).toEqual(['williamson-building']);
    // The bigger part's spelling of the name wins.
    expect(groups[0]!.name).toBe('Williamson Building');
  });

  it('keeps same-name parts apart when they do not touch, and says so', () => {
    const { groups, notes } = groupBuildings([b('way/1', 'Library', square(0, 0)), b('way/2', 'Library', square(5, 0))]);
    expect(groups.map((g) => g.groupId)).toEqual(['library', 'library-2']);
    expect(notes[0]).toMatch(/not touching/);
  });

  it('reports an unnamed part touching a named building instead of merging it', () => {
    const { groups, notes } = groupBuildings([b('way/1', 'Simon Building', square(0, 0)), b('way/2', null, square(1, 0))]);
    expect(groups).toHaveLength(2);
    expect(groups.find((g) => g.name === null)?.groupId).toBe('way-2');
    expect(notes).toEqual(['Unnamed way/2 touches "Simon Building"']);
  });

  it('applies hand-checked merges', () => {
    const { groups } = groupBuildings(
      [b('way/1', 'Simon Building', square(0, 0)), b('way/2', null, square(1, 0))],
      new Map([['way/2', 'way/1']]),
    );
    expect(groups).toHaveLength(1);
    expect(groups[0]!.groupId).toBe('simon-building');
  });
});

describe('names', () => {
  it('normalises and slugs names', () => {
    expect(normaliseName('  University   place ')).toBe('university place');
    expect(slug("St Anselm's Hall")).toBe('st-anselm-s-hall');
  });
});
