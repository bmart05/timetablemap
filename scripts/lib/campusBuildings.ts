// The two decisions fetch-buildings.ts makes about OpenStreetMap buildings,
// kept as pure functions so they can be tested without the network:
//
// 1. decideBuilding: is this a University of Manchester building?
//    building=university alone is not enough: Manchester Metropolitan
//    University (MMU), next door on Oxford Road, uses the same tag, and so
//    does the Royal Northern College of Music. So we check, in order:
//    our own lists, the operator/owner/name tags, and which campus area
//    (OSM's amenity=university outlines) the building's centre lies in.
//
// 2. groupBuildings: which map shapes are really one building? OSM sometimes
//    maps one building as several parts (University Place is a block plus a
//    round drum). We merge parts that belong together into one feature, so
//    the map colours, selects and labels them as one building.
import { centroid, pointInGeometry, polygonsOf, signedArea, touches, type Geometry, type Position } from './geometry.ts';

export type Tags = Record<string, string>;

/** An OSM building the script is deciding about. `key` is "way/123" or "relation/456". */
export interface Candidate {
  key: string;
  tags: Tags;
  geometry: Geometry;
}

export interface CampusArea {
  name: string;
  geometry: Geometry;
}

export interface FilterContext {
  /** Keys of the OSM objects listed in src/core/data/buildings.ts: always kept. */
  ours: ReadonlySet<string>;
  /** Hand-checked fixes: key -> why. Include wins over everything but `ours`. */
  include: ReadonlyMap<string, string>;
  exclude: ReadonlyMap<string, string>;
  /** The University of Manchester's campus outline(s). */
  uomCampus: readonly Geometry[];
  /** Other universities' campus outlines (MMU's). */
  otherCampuses: readonly CampusArea[];
}

export interface Decision {
  keep: boolean;
  reason: string;
}

const MMU = /manchester metropolitan|\bmmu\b/i;
const UOM = /university of manchester/i;

/** The tags that say who a building belongs to. */
function whoseTags(tags: Tags): string[] {
  return [tags.operator, tags.owner, tags.name].filter((v): v is string => v !== undefined);
}

export function decideBuilding(candidate: Candidate, ctx: FilterContext): Decision {
  const { key, tags, geometry } = candidate;
  if (ctx.ours.has(key)) return { keep: true, reason: 'listed in src/core/data/buildings.ts' };
  const include = ctx.include.get(key);
  if (include) return { keep: true, reason: `INCLUDE list: ${include}` };
  const exclude = ctx.exclude.get(key);
  if (exclude) return { keep: false, reason: `EXCLUDE list: ${exclude}` };
  if (whoseTags(tags).some((v) => MMU.test(v))) {
    return { keep: false, reason: 'operator/owner/name says Manchester Metropolitan' };
  }

  const centre: Position = centroid(geometry);
  const other = ctx.otherCampuses.find((area) => pointInGeometry(centre, area.geometry));
  if (other) return { keep: false, reason: `centre is inside the "${other.name}" campus area` };
  if ([tags.operator, tags.owner].some((v) => v !== undefined && UOM.test(v))) {
    return { keep: true, reason: 'operator/owner is the University of Manchester' };
  }
  if (ctx.uomCampus.some((area) => pointInGeometry(centre, area))) {
    return { keep: true, reason: 'centre is inside the University of Manchester campus area' };
  }
  return { keep: false, reason: 'centre is outside the University of Manchester campus area' };
}

// --- Grouping ---

/** A building that passed decideBuilding, before grouping. */
export interface KeptBuilding {
  key: string;
  /** The name to show, or null if OSM has none. */
  name: string | null;
  /** Our id from data/buildings.ts, if this OSM object is one of ours. */
  buildingId: string | null;
  geometry: Geometry;
}

/** One building on the map, made of one or more OSM parts. */
export interface BuildingGroup {
  /** Stable id: our building id if we have one, else a slug of the name, else the OSM key. */
  groupId: string;
  name: string | null;
  buildingId: string | null;
  /** The OSM objects it was made from, e.g. ["way/354359689", "way/354359690"]. */
  parts: string[];
  geometry: Geometry;
}

export interface GroupResult {
  groups: BuildingGroup[];
  /** Things a person should look at: possible splits we did not merge. */
  notes: string[];
}

/** "University  place " -> "university place": how names are compared. */
export function normaliseName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

/** "Williamson Building" -> "williamson-building". */
export function slug(text: string): string {
  return normaliseName(text).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

/**
 * Merge OSM parts into buildings:
 * - parts with the same buildingId (ours lists several OSM objects) are one;
 * - parts with the same name (ignoring case and spaces) that touch are one;
 * - `manual` maps a key to a part it should join (hand-checked merges).
 * Unnamed parts touching a named building, and same-name parts that do not
 * touch, are not merged automatically: they are reported in `notes`.
 */
export function groupBuildings(
  buildings: readonly KeptBuilding[],
  manual: ReadonlyMap<string, string> = new Map(),
): GroupResult {
  // Union-find: each part points at a representative of its group.
  const parent = new Map(buildings.map((b) => [b.key, b.key]));
  const find = (key: string): string => {
    let root = key;
    while (parent.get(root) !== root) root = parent.get(root)!;
    parent.set(key, root);
    return root;
  };
  const union = (a: string, b: string) => parent.set(find(a), find(b));

  const notes: string[] = [];
  for (let i = 0; i < buildings.length; i++) {
    for (let j = i + 1; j < buildings.length; j++) {
      const a = buildings[i]!;
      const b = buildings[j]!;
      if (a.buildingId && a.buildingId === b.buildingId) union(a.key, b.key);
      else if (a.name && b.name && normaliseName(a.name) === normaliseName(b.name)) {
        if (touches(a.geometry, b.geometry)) union(a.key, b.key);
        else notes.push(`Same name "${a.name}" but not touching, kept apart: ${a.key}, ${b.key}`);
      }
    }
  }
  for (const [from, to] of manual) {
    if (parent.has(from) && parent.has(to)) union(from, to);
    else notes.push(`Manual merge ${from} -> ${to}: one of them is not on the map`);
  }

  const members = new Map<string, KeptBuilding[]>();
  for (const b of buildings) {
    const root = find(b.key);
    members.set(root, [...(members.get(root) ?? []), b]);
  }

  const groups: BuildingGroup[] = [];
  const usedIds = new Set<string>();
  for (const parts of members.values()) {
    parts.sort((a, b) => a.key.localeCompare(b.key, 'en', { numeric: true }));
    const buildingId = parts.find((p) => p.buildingId)?.buildingId ?? null;
    // The name of the biggest named part (University Place, not "University place").
    const named = parts.filter((p) => p.name).sort((a, b) => area(b.geometry) - area(a.geometry));
    const name = named[0]?.name ?? null;
    let groupId = buildingId ?? (name ? slug(name) : parts[0]!.key.replace('/', '-'));
    for (let n = 2; usedIds.has(groupId); n++) groupId = `${groupId.replace(/-\d+$/, '')}-${n}`;
    usedIds.add(groupId);
    const polygons = parts.flatMap((p) => polygonsOf(p.geometry));
    groups.push({
      groupId,
      name,
      buildingId,
      parts: parts.map((p) => p.key),
      geometry:
        polygons.length === 1
          ? { type: 'Polygon', coordinates: polygons[0]! }
          : { type: 'MultiPolygon', coordinates: polygons },
    });
  }

  // Unnamed parts stuck to a named building might be part of it, or a
  // separate building that happens to share a wall. Only a person can tell
  // (from the university's campus map), so list them instead of guessing.
  for (const lone of groups.filter((g) => g.name === null)) {
    const neighbours = groups.filter((g) => g.name !== null && touches(lone.geometry, g.geometry));
    if (neighbours.length > 0) {
      notes.push(`Unnamed ${lone.parts.join('+')} touches ${neighbours.map((g) => `"${g.name}"`).join(', ')}`);
    }
  }

  groups.sort((a, b) => a.groupId.localeCompare(b.groupId));
  return { groups, notes };
}

/** Size of a geometry, in squared degrees (only used to compare parts). */
function area(geometry: Geometry): number {
  return polygonsOf(geometry).reduce((sum, [outer]) => sum + (outer ? Math.abs(signedArea(outer)) / 2 : 0), 0);
}
