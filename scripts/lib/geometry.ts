// Small, pure geometry helpers for building outlines, used by
// fetch-buildings.ts. Coordinates are GeoJSON [longitude, latitude].
//
// On campus scale (a kilometre or two) we can treat longitude/latitude as
// flat x/y. The shapes come out slightly squashed (a degree of longitude is
// shorter than a degree of latitude at 53°N), but "is this point inside?"
// and "do these touch?" do not change under that squash, and the centroid
// moves by a negligible amount.

export type Position = [number, number];
/** A closed ring: the first and last positions are the same. */
export type Ring = Position[];
/** A polygon: an outer ring, then any holes. */
export type Polygon = Ring[];
export type Geometry =
  | { type: 'Polygon'; coordinates: Polygon }
  | { type: 'MultiPolygon'; coordinates: Polygon[] };

/** The polygons of a geometry, whichever type it is. */
export function polygonsOf(geometry: Geometry): Polygon[] {
  return geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
}

/** Twice the signed area: positive when the ring runs anticlockwise. */
export function signedArea(ring: Ring): number {
  let sum = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const [x1, y1] = ring[i]!;
    const [x2, y2] = ring[i + 1]!;
    sum += x1 * y2 - x2 * y1;
  }
  return sum;
}

/** GeoJSON's rule: outer rings anticlockwise, holes clockwise. */
export function orient(ring: Ring, outer: boolean): Ring {
  const anticlockwise = signedArea(ring) > 0;
  return anticlockwise === outer ? ring : [...ring].reverse();
}

/**
 * Is a point inside a ring? Ray casting: draw a line from the point to the
 * right and count how many edges it crosses; an odd count means inside.
 */
export function pointInRing([x, y]: Position, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]!;
    const [xj, yj] = ring[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Inside the outer ring and not inside any of the holes. */
export function pointInPolygon(point: Position, [outer, ...holes]: Polygon): boolean {
  return outer !== undefined && pointInRing(point, outer) && !holes.some((hole) => pointInRing(point, hole));
}

export function pointInGeometry(point: Position, geometry: Geometry): boolean {
  return polygonsOf(geometry).some((polygon) => pointInPolygon(point, polygon));
}

/**
 * The centre of mass of the outer rings (holes ignored, which is fine for
 * deciding which campus a building is on). Each ring is weighted by its area.
 */
export function centroid(geometry: Geometry): Position {
  let area = 0;
  let cx = 0;
  let cy = 0;
  for (const [outer] of polygonsOf(geometry)) {
    if (!outer) continue;
    for (let i = 0; i < outer.length - 1; i++) {
      const [x1, y1] = outer[i]!;
      const [x2, y2] = outer[i + 1]!;
      const cross = x1 * y2 - x2 * y1;
      area += cross;
      cx += (x1 + x2) * cross;
      cy += (y1 + y2) * cross;
    }
  }
  return [cx / (3 * area), cy / (3 * area)];
}

/**
 * Do two outlines touch or overlap? In OSM, buildings that touch nearly
 * always share nodes, so the first check is "same corner in both". As a
 * fallback, a corner of one lying inside the other means they overlap.
 * (Two shapes whose edges cross with no corner inside either would be
 * missed, but that does not happen with real building outlines.)
 */
export function touches(a: Geometry, b: Geometry): boolean {
  const corners = (g: Geometry) => polygonsOf(g).flatMap(([outer]) => outer ?? []);
  const cornersA = corners(a);
  const cornersB = corners(b);
  const keysA = new Set(cornersA.map(([x, y]) => `${x},${y}`));
  if (cornersB.some(([x, y]) => keysA.has(`${x},${y}`))) return true;
  return cornersA.some((p) => pointInGeometry(p, b)) || cornersB.some((p) => pointInGeometry(p, a));
}
