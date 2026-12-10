// Floor-plan specs: our own measurements of a floor-plan image, turned into
// the GeoJSON the map draws (format: public/floorplans/README.md).
//
// A spec lives in scripts/floorplan-specs/<buildingId>-<level>.json and holds
// only numbers we read off the image ourselves: control points (pixel and
// map position of a few building corners) and the pixel corners of each room.
// The image itself is never committed (see the README's licence rule).
import { fit as fitPoints, type AffineFit, type ControlPoint, type FitModel, type Pixel } from './affine.ts';
import { orient, type Ring } from './geometry.ts';

/** A void is open space with no floor (an atrium or the upper part of a theatre). */
export type ShapeKind = 'floor' | 'void' | 'room' | 'corridor' | 'stairs';

export interface SpecShape {
  kind: ShapeKind;
  /** For rooms: our room id from src/core/data/rooms.ts. */
  ref?: string;
  name?: string;
  /** The shape's corners on the image, in order (no need to repeat the first). */
  pixels: Pixel[];
}

export interface FloorPlanSpec {
  buildingId: string;
  /** The floor's level, as in FLOORS in src/core/data/rooms.ts. */
  level: number;
  /** Written into the GeoJSON, e.g. "Traced from the published ... floor plan (2024)". */
  source: string;
  /** Which image and page the pixels refer to, so the tracing can be checked. */
  image: string;
  /**
   * Optional: that image's path inside FLOORPLAN_SOURCES_DIR (outside the
   * repo), e.g. "nancy-rothwell/page4.png". The dev floor-plan viewer uses it
   * to lay the original over the map; nothing else reads it.
   */
  sourceImage?: string;
  /**
   * Control points: at least 3 that are not check-only. Prefer corners of
   * this building's own outline; mark corners of neighbours `checkOnly`.
   */
  controlPoints: ControlPoint[];
  /**
   * How pixels map to the ground (scripts/lib/affine.ts). Default "aligned":
   * rotation, shift and one scale per image axis, no shear. "affine" also
   * allows shear; use it only if the image really is skewed.
   */
  model?: FitModel;
  shapes: SpecShape[];
}

/** What we need to know about a room to check a spec. */
export interface RoomInfo {
  id: string;
  buildingId: string;
  level?: number;
}

const KINDS: readonly ShapeKind[] = ['floor', 'void', 'room', 'corridor', 'stairs'];

/** Everything wrong with a spec, as readable messages (empty when it is fine). */
export function validateSpec(spec: FloorPlanSpec, rooms: readonly RoomInfo[]): string[] {
  const errors: string[] = [];
  if (spec.controlPoints.filter((p) => !p.checkOnly).length < 3) errors.push('needs at least 3 control points that are not checkOnly');
  if (spec.model !== undefined && spec.model !== 'aligned' && spec.model !== 'affine') {
    errors.push(`unknown model "${String(spec.model)}" (use "aligned" or "affine")`);
  }
  spec.shapes.forEach((shape, i) => {
    const label = `shape ${i} (${shape.name ?? shape.ref ?? shape.kind})`;
    if (!KINDS.includes(shape.kind)) errors.push(`${label}: unknown kind "${shape.kind}"`);
    if (shape.pixels.length < 3) errors.push(`${label}: needs at least 3 corners`);
    if (shape.kind === 'room' && shape.ref !== undefined) {
      const room = rooms.find((r) => r.id === shape.ref);
      if (!room) errors.push(`${label}: no room with id "${shape.ref}" in rooms.ts`);
      else if (room.buildingId !== spec.buildingId) errors.push(`${label}: room is in ${room.buildingId}, not ${spec.buildingId}`);
      else if (room.level !== spec.level) {
        errors.push(`${label}: rooms.ts puts this room on level ${room.level ?? '(unknown)'}, the spec says ${spec.level}`);
      }
    }
  });
  if (!spec.shapes.some((s) => s.kind === 'floor')) errors.push('has no "floor" outline');
  return errors;
}

export interface TracedPlan {
  fit: AffineFit;
  geojson: {
    type: 'FeatureCollection';
    source: string;
    features: {
      type: 'Feature';
      properties: { kind: ShapeKind; ref?: string; name?: string };
      geometry: { type: 'Polygon'; coordinates: Ring[] };
    }[];
  };
  /** Room ids that have a shape on this floor. */
  roomRefs: string[];
}

const round = (n: number): number => Math.round(n * 1e7) / 1e7; // ~1 cm

/** Fit a spec's control points with its model (or `model`, to compare). */
export function fitSpec(spec: FloorPlanSpec, model: FitModel = spec.model ?? 'aligned'): AffineFit {
  return fitPoints(spec.controlPoints, model);
}

/** Turn a spec's pixel shapes into map coordinates. */
export function traceSpec(spec: FloorPlanSpec): TracedPlan {
  const fit = fitSpec(spec);
  // Drawing order: floor outline, voids, then corridors and stairs, then rooms on top.
  const DRAW_ORDER: readonly ShapeKind[] = ['floor', 'void', 'corridor', 'stairs', 'room'];
  const order = (kind: ShapeKind) => DRAW_ORDER.indexOf(kind);
  const shapes = [...spec.shapes].sort((a, b) => order(a.kind) - order(b.kind));
  const features = shapes.map((shape) => {
    const ring: Ring = shape.pixels.map((p) => fit.toLngLat(p)).map(([lng, lat]) => [round(lng), round(lat)]);
    ring.push(ring[0]!);
    return {
      type: 'Feature' as const,
      properties: {
        kind: shape.kind,
        ...(shape.ref !== undefined ? { ref: shape.ref } : {}),
        ...(shape.name !== undefined ? { name: shape.name } : {}),
      },
      // Image y points down, so the transform flips rings over; orient()
      // puts them back the way GeoJSON wants (outer rings anticlockwise).
      geometry: { type: 'Polygon' as const, coordinates: [orient(ring, true)] },
    };
  });
  const roomRefs = [...new Set(spec.shapes.flatMap((s) => (s.kind === 'room' && s.ref ? [s.ref] : [])))].sort();
  return { fit, geojson: { type: 'FeatureCollection', source: spec.source, features }, roomRefs };
}
