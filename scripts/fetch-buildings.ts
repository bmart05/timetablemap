// npm run fetch-buildings
//
// Downloads University of Manchester building outlines from OpenStreetMap
// and saves them as public/campus-buildings.geojson, which the map screen
// draws as solid shapes.
//
// Why a script instead of asking OSM from the browser every time?
// - The OSM API is meant for editing, not for serving every page view, so
//   we fetch once and commit the result (it is small and rarely changes).
// - The app then works offline (PWA) and loads faster.
// - GeoJSON is the format Leaflet reads directly (L.geoJSON).
// Re-run it when buildings change in OSM. The data is © OpenStreetMap
// contributors under the ODbL, so the file carries an attribution line.
//
// What is kept:
// - ways and multipolygon relations tagged building=university, or
//   building=* with an operator/owner mentioning "University of Manchester";
// - every OSM object listed in src/core/data/buildings.ts, even if it is
//   outside the box or not tagged as a university building (e.g. exam venues);
// - the EXTRAS below.
// Bicycle shelters are tagged as university buildings too, but they are not
// places you go to for a lecture, so they are left out.
import { mkdirSync, writeFileSync } from 'node:fs';
import { BUILDINGS } from '../src/core/data/buildings.ts';

const OUTPUT = 'public/campus-buildings.geojson';
const API = 'https://api.openstreetmap.org/api/0.6';
// A generic name so OSM can tell who is calling, without personal details.
const USER_AGENT = 'TimetableMap/0.1 (student project)';
// The main campus: Sackville Street in the north to Whitworth Park in the south.
const BBOX = { south: 53.46, west: -2.242, north: 53.4725, east: -2.226 };

/**
 * University buildings the tag filter misses or leaves unnamed, with the name
 * to show. In OSM, "Manchester Museum" is only a point; the building it sits in
 * (found by checking which outline contains that point) has no name.
 */
const EXTRAS: { type: 'way' | 'relation'; id: number; name: string }[] = [
  { type: 'way', id: 79819877, name: 'Manchester Museum' },
];

// --- OSM API types (only the fields we use) ---
type Tags = Record<string, string>;
interface OsmNode { type: 'node'; id: number; lat: number; lon: number }
interface OsmWay { type: 'way'; id: number; nodes: number[]; tags?: Tags }
interface OsmMember { type: 'node' | 'way' | 'relation'; ref: number; role: string }
interface OsmRelation { type: 'relation'; id: number; members: OsmMember[]; tags?: Tags }
type OsmElement = OsmNode | OsmWay | OsmRelation;

/** Everything downloaded so far, by id. Downloads overlap, so we merge them. */
const nodes = new Map<number, OsmNode>();
const ways = new Map<number, OsmWay>();
const relations = new Map<number, OsmRelation>();

async function download(path: string): Promise<void> {
  const response = await fetch(`${API}${path}`, { headers: { 'User-Agent': USER_AGENT } });
  if (!response.ok) {
    throw new Error(`OSM API answered ${response.status} for ${path}: ${(await response.text()).slice(0, 200)}`);
  }
  const data = (await response.json()) as { elements: OsmElement[] };
  for (const element of data.elements) {
    if (element.type === 'node') nodes.set(element.id, element);
    else if (element.type === 'way') ways.set(element.id, element);
    else relations.set(element.id, element);
  }
}

/**
 * Download the box. The API refuses areas with more than 50,000 nodes, so if
 * it says no (HTTP 400) we split the box into four and try each quarter.
 */
async function downloadBox(box: typeof BBOX, depth = 0): Promise<void> {
  const path = `/map.json?bbox=${box.west},${box.south},${box.east},${box.north}`;
  try {
    await download(path);
  } catch (error) {
    if (depth >= 3) throw error;
    const midLat = (box.south + box.north) / 2;
    const midLng = (box.west + box.east) / 2;
    console.log(`Box too big, splitting it into four (level ${depth + 1})`);
    for (const [south, north] of [[box.south, midLat], [midLat, box.north]] as const) {
      for (const [west, east] of [[box.west, midLng], [midLng, box.east]] as const) {
        await downloadBox({ south, west, north, east }, depth + 1);
      }
    }
  }
}

function isUniversityBuilding(tags: Tags | undefined): boolean {
  if (!tags?.building) return false;
  if (tags.amenity === 'bicycle_parking' || tags.name === 'Bicycle Shelter') return false;
  if (tags.building === 'university') return true;
  return [tags.operator, tags.owner].some((value) => value?.includes('University of Manchester'));
}

// --- Geometry ---
type Position = [number, number]; // GeoJSON order: [longitude, latitude]
type Ring = Position[];

const round = (n: number): number => Math.round(n * 1e6) / 1e6;

/** A way's node ids as coordinates, or undefined if a node is missing. */
function wayCoordinates(nodeIds: number[]): Ring | undefined {
  const ring: Ring = [];
  for (const id of nodeIds) {
    const node = nodes.get(id);
    if (!node) return undefined;
    ring.push([round(node.lon), round(node.lat)]);
  }
  return ring;
}

/**
 * Join way pieces into closed rings. A multipolygon's outline is often split
 * over several ways that share end nodes, in any order or direction, so we
 * keep extending a ring with any piece that touches its end until it closes.
 */
function joinRings(pieces: number[][]): number[][] | undefined {
  const remaining = pieces.map((p) => [...p]);
  const rings: number[][] = [];
  while (remaining.length > 0) {
    const ring = remaining.shift()!;
    while (ring[0] !== ring[ring.length - 1]) {
      const end = ring[ring.length - 1];
      const index = remaining.findIndex((p) => p[0] === end || p[p.length - 1] === end);
      if (index === -1) return undefined; // broken outline in OSM
      const piece = remaining.splice(index, 1)[0]!;
      if (piece[0] !== end) piece.reverse();
      ring.push(...piece.slice(1));
    }
    rings.push(ring);
  }
  return rings;
}

/** Twice the signed area: positive when the ring runs anticlockwise. */
function signedArea(ring: Ring): number {
  let sum = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const [x1, y1] = ring[i]!;
    const [x2, y2] = ring[i + 1]!;
    sum += x1 * y2 - x2 * y1;
  }
  return sum;
}

/** GeoJSON's rule: outer rings anticlockwise, holes clockwise. */
function orient(ring: Ring, outer: boolean): Ring {
  const anticlockwise = signedArea(ring) > 0;
  return anticlockwise === outer ? ring : [...ring].reverse();
}

/** Is a point inside a ring? (Ray casting: count edge crossings.) */
function pointInRing([x, y]: Position, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]!;
    const [xj, yj] = ring[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

type Geometry =
  | { type: 'Polygon'; coordinates: Ring[] }
  | { type: 'MultiPolygon'; coordinates: Ring[][] };

function wayGeometry(way: OsmWay): Geometry | undefined {
  const ring = wayCoordinates(way.nodes);
  if (!ring || ring.length < 4 || way.nodes[0] !== way.nodes[way.nodes.length - 1]) return undefined;
  return { type: 'Polygon', coordinates: [orient(ring, true)] };
}

function relationGeometry(relation: OsmRelation): Geometry | undefined {
  const piecesFor = (role: string) =>
    relation.members
      .filter((m) => m.type === 'way' && (m.role === role || (role === 'outer' && m.role === '')))
      .map((m) => ways.get(m.ref)?.nodes)
      .filter((p): p is number[] => p !== undefined);

  const outerIds = joinRings(piecesFor('outer'));
  const innerIds = joinRings(piecesFor('inner')) ?? [];
  if (!outerIds || outerIds.length === 0) return undefined;
  const outers = outerIds.map(wayCoordinates);
  const inners = innerIds.map(wayCoordinates);
  if (outers.some((r) => !r) || inners.some((r) => !r)) return undefined;

  // Each polygon is one outer ring plus the holes that sit inside it.
  const polygons: Ring[][] = (outers as Ring[]).map((outer) => [orient(outer, true)]);
  for (const inner of inners as Ring[]) {
    const owner = polygons.find((polygon) => pointInRing(inner[0]!, polygon[0]!));
    owner?.push(orient(inner, false));
  }
  return polygons.length === 1
    ? { type: 'Polygon', coordinates: polygons[0]! }
    : { type: 'MultiPolygon', coordinates: polygons };
}

// --- Main ---
console.log('Downloading the campus area from the OpenStreetMap API...');
await downloadBox(BBOX);

// Buildings from our table may lie outside the box (the exam venues), so
// fetch each one with all its nodes ("/full").
const wanted = [...BUILDINGS.flatMap((b) => (b.osm ? [b.osm] : [])), ...EXTRAS];
for (const { type, id } of wanted) {
  const have = type === 'way' ? ways.has(id) : relations.has(id);
  if (!have) await download(`/${type}/${id}/full.json`);
  // A relation inside the box can still have member ways outside it.
  if (type === 'relation') {
    const relation = relations.get(id);
    const missing = relation?.members.some((m) => m.type === 'way' && !ways.has(m.ref));
    if (missing) await download(`/relation/${id}/full.json`);
  }
}

const ourIdFor = new Map(
  BUILDINGS.filter((b) => b.osm).map((b) => [`${b.osm!.type}/${b.osm!.id}`, b.id]),
);
const extraNameFor = new Map(EXTRAS.map((e) => [`${e.type}/${e.id}`, e.name]));
const isWanted = (key: string) => ourIdFor.has(key) || extraNameFor.has(key);

const keptRelations = [...relations.values()].filter(
  (r) =>
    isWanted(`relation/${r.id}`) ||
    (r.tags?.type === 'multipolygon' && isUniversityBuilding(r.tags)),
);
// A way that is the outline of a kept relation would be drawn twice: skip it.
const outlineOfKeptRelation = new Set(
  keptRelations.flatMap((r) => r.members.filter((m) => m.type === 'way' && m.role !== 'inner').map((m) => m.ref)),
);
const keptWays = [...ways.values()].filter(
  (w) =>
    isWanted(`way/${w.id}`) ||
    (isUniversityBuilding(w.tags) && !outlineOfKeptRelation.has(w.id)),
);

const features = [];
const skipped: string[] = [];
for (const element of [...keptWays, ...keptRelations]) {
  const geometry = element.type === 'way' ? wayGeometry(element) : relationGeometry(element);
  const key = `${element.type}/${element.id}`;
  if (!geometry) {
    skipped.push(key);
    continue;
  }
  features.push({
    type: 'Feature',
    properties: {
      osmType: element.type,
      osmId: element.id,
      name: extraNameFor.get(key) ?? element.tags?.name ?? null,
      buildingId: ourIdFor.get(key) ?? null,
    },
    geometry,
  });
}
// Stable order, so re-running the script gives a small, readable git diff.
features.sort((a, b) => a.properties.osmType.localeCompare(b.properties.osmType) || a.properties.osmId - b.properties.osmId);

const geojson = {
  type: 'FeatureCollection',
  attribution: '© OpenStreetMap contributors, ODbL',
  features,
};
mkdirSync('public', { recursive: true });
const text = `${JSON.stringify(geojson)}\n`;
writeFileSync(OUTPUT, text);

const matched = features.filter((f) => f.properties.buildingId).map((f) => f.properties.buildingId);
console.log(`Saved ${features.length} buildings to ${OUTPUT} (${(text.length / 1024).toFixed(1)} KiB)`);
console.log(`Matched ${matched.length}/${BUILDINGS.length} of our buildings: ${matched.join(', ')}`);
const unmatched = BUILDINGS.filter((b) => !matched.includes(b.id)).map((b) => b.id);
if (unmatched.length > 0) console.log(`NOT matched: ${unmatched.join(', ')}`);
if (skipped.length > 0) console.log(`Skipped (incomplete outline in OSM): ${skipped.join(', ')}`);
