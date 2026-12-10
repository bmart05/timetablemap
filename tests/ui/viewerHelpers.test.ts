// Helpers of the dev floor-plan viewer.
import { describe, expect, it } from 'vitest';
import { fitAffine } from '../../scripts/lib/affine';
import { cssMatrix, imageCorners, parsePlanKey, plansByBuilding } from '../../src/dev/viewerHelpers';

describe('plan keys', () => {
  it('parses building and level, including fractional levels', () => {
    expect(parsePlanKey('nancy-rothwell/2')).toEqual({ buildingId: 'nancy-rothwell', level: 2 });
    expect(parsePlanKey('kilburn/0.5')).toEqual({ buildingId: 'kilburn', level: 0.5 });
    expect(parsePlanKey('kilburn/-1')).toEqual({ buildingId: 'kilburn', level: -1 });
    expect(parsePlanKey('nonsense')).toBeUndefined();
    expect(parsePlanKey('kilburn/')).toBeUndefined();
  });

  it('groups levels by building, sorted', () => {
    expect([...plansByBuilding(['simon/1', 'kilburn/1', 'kilburn/0.5'])]).toEqual([
      ['kilburn', [0.5, 1]],
      ['simon', [1]],
    ]);
  });
});

describe('image placement', () => {
  it('puts the image corners where the fit says', () => {
    const fit = fitAffine([
      { name: 'a', pixel: [0, 0], lngLat: [-2.235, 53.47] },
      { name: 'b', pixel: [100, 0], lngLat: [-2.234, 53.47] },
      { name: 'c', pixel: [0, 100], lngLat: [-2.235, 53.469] },
    ]);
    const [tl, tr, bl] = imageCorners(fit, 200, 100);
    expect(tl![0]).toBeCloseTo(53.47, 6);
    expect(tl![1]).toBeCloseTo(-2.235, 6);
    expect(tr![1]).toBeCloseTo(-2.233, 6);
    expect(bl![0]).toBeCloseTo(53.469, 6);
  });

  it('builds a CSS matrix from three screen points', () => {
    // A 200x100 image scaled by 2 and moved to (10, 20).
    expect(cssMatrix({ x: 10, y: 20 }, { x: 410, y: 20 }, { x: 10, y: 220 }, 200, 100)).toBe('matrix(2, 0, 0, 2, 10, 20)');
  });
});
