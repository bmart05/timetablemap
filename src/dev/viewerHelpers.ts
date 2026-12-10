// Pure helpers for the dev floor-plan viewer (floorplans.html), kept apart
// from the Leaflet code so they can be tested.
import type { AffineFit } from '../../scripts/lib/affine';

export interface PlanKey {
  buildingId: string;
  level: number;
}

/** "nancy-rothwell/2" -> { buildingId: "nancy-rothwell", level: 2 }; "kilburn/0.5" works too. */
export function parsePlanKey(key: string): PlanKey | undefined {
  const slash = key.lastIndexOf('/');
  const level = Number(key.slice(slash + 1));
  if (slash <= 0 || key.slice(slash + 1) === '' || !Number.isFinite(level)) return undefined;
  return { buildingId: key.slice(0, slash), level };
}

/** Building id -> its levels, sorted, from the floor-plan index keys. */
export function plansByBuilding(keys: Iterable<string>): Map<string, number[]> {
  const result = new Map<string, number[]>();
  for (const key of keys) {
    const plan = parsePlanKey(key);
    if (!plan) continue;
    result.set(plan.buildingId, [...(result.get(plan.buildingId) ?? []), plan.level].sort((a, b) => a - b));
  }
  return new Map([...result].sort(([a], [b]) => a.localeCompare(b)));
}

/**
 * Where an image's top-left, top-right and bottom-left corners land on the
 * map, as [lat, lng] (Leaflet's order). Three corners pin down an affine
 * transform, which is all a CSS matrix() needs to warp the image onto the map.
 */
export function imageCorners(fit: AffineFit, width: number, height: number): [number, number][] {
  return ([[0, 0], [width, 0], [0, height]] as [number, number][]).map((pixel) => {
    const [lng, lat] = fit.toLngLat(pixel);
    return [lat, lng];
  });
}

export interface Point {
  x: number;
  y: number;
}

/**
 * The CSS transform that puts image pixel (0, 0) at p0, (width, 0) at p1 and
 * (0, height) at p2 (screen points), assuming transform-origin 0 0.
 */
export function cssMatrix(p0: Point, p1: Point, p2: Point, width: number, height: number): string {
  const a = (p1.x - p0.x) / width;
  const b = (p1.y - p0.y) / width;
  const c = (p2.x - p0.x) / height;
  const d = (p2.y - p0.y) / height;
  return `matrix(${a}, ${b}, ${c}, ${d}, ${p0.x}, ${p0.y})`;
}
