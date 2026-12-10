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
// Which buildings are kept (the rules are in scripts/lib/campusBuildings.ts,
// where they are tested):
// - every OSM object listed in src/core/data/buildings.ts, even if it is
//   outside the box or not tagged as a university building (e.g. exam venues);
// - the INCLUDE list below; never the EXCLUDE list;
// - otherwise, buildings tagged building=university (or with a university
//   operator/owner) that belong to the University of Manchester: not
//   Manchester Metropolitan University (MMU) by their tags, not inside
//   another university's campus area, and either operated by UoM or inside
//   the UoM campus area. Both universities use building=university, and the
//   campuses meet on Oxford Road, so the tag alone is not enough.
// Bicycle shelters are tagged as university buildings too, but they are not
// places you go to for a lecture, so they are left out.
//
// Then OSM objects that are really one building (University Place's block and
// drum) are merged into one feature with one groupId, so the map treats them
// as one building. The script prints every dropped building with its reason,
// every kept building without a name, and possible splits to check by hand.
import { mkdirSync, writeFileSync } from 'node:fs';
import { BUILDINGS } from '../src/core/data/buildings.ts';
import {
  decideBuilding,
  groupBuildings,
  type CampusArea,
  type Candidate,
  type KeptBuilding,
} from './lib/campusBuildings.ts';
import { orient, pointInRing, type Geometry, type Ring } from './lib/geometry.ts';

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

/**
 * Hand-checked fixes for buildings the rules get wrong. Each entry says why.
 * Keys are "way/<id>" or "relation/<id>".
 */
const INCLUDE = new Map<string, string>([
  [
    'relation/2519806',
    'Denmark Building, Denmark Road: mapped from the University of Manchester campus map (source tag), ' +
      'but it lies outside the OSM campus outline',
  ],
]);
const EXCLUDE = new Map<string, string>([
  ['way/79819312', 'Royal Northern College of Music (addr:housename): a separate institution, tagged building=university'],
]);

/**
 * Parts to merge by hand that the automatic rules do not catch: key -> a
 * part of the building it belongs to. Only add one after checking the
 * university's own campus map.
 */
const MANUAL_MERGES = new Map<string, string>([]);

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

const keyOf = (ref: { type: string; id: number }) => `${ref.type}/${ref.id}`;
const ourRefs = BUILDINGS.flatMap((b) => (b.osm ?? []).map((ref) => ({ ref, buildingId: b.id })));

// Buildings from our table may lie outside the box (the exam venues), so
// fetch each one with all its nodes ("/full").
const wanted = [...ourRefs.map((r) => r.ref), ...EXTRAS];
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

// --- Campus areas (amenity=university) ---
// A campus can be a closed way, a multipolygon relation, or a "site"
// relation whose members are the campus parts (MMU maps it that way).
// Their outlines usually reach outside our box, so each is fetched in full.
const campusAreas: { name: string; operator: string; geometry: Geometry }[] = [];
const campusKeys = new Set<string>(); // a site's member ways are also found on their own
const addCampus = (key: string, area: { name: string; operator: string; geometry: Geometry }) => {
  if (!campusKeys.has(key)) campusAreas.push(area);
  campusKeys.add(key);
};
for (const relation of [...relations.values()].filter((r) => r.tags?.amenity === 'university')) {
  await download(`/relation/${relation.id}/full.json`);
  const name = relation.tags?.name ?? `relation/${relation.id}`;
  const operator = relation.tags?.operator ?? name;
  if (relation.tags?.type === 'multipolygon') {
    const geometry = relationGeometry(relation);
    if (geometry) addCampus(`relation/${relation.id}`, { name, operator, geometry });
  } else if (relation.tags?.type === 'site') {
    for (const member of relation.members.filter((m) => m.type === 'way')) {
      const way = ways.get(member.ref);
      const geometry = way && wayGeometry(way);
      if (geometry) addCampus(`way/${way.id}`, { name: way.tags?.name ?? name, operator, geometry });
    }
  }
}
for (const way of [...ways.values()].filter((w) => w.tags?.amenity === 'university')) {
  const geometry = wayGeometry(way);
  if (geometry) {
    addCampus(`way/${way.id}`, { name: way.tags?.name ?? `way/${way.id}`, operator: way.tags?.operator ?? '', geometry });
  }
}
const isUoM = (area: { name: string; operator: string }) =>
  /university of manchester/i.test(`${area.name} ${area.operator}`);
const uomCampus = campusAreas.filter(isUoM).map((a) => a.geometry);
const otherCampuses: CampusArea[] = campusAreas.filter((a) => !isUoM(a)).map(({ name, geometry }) => ({ name, geometry }));
console.log(`Campus areas: ${campusAreas.map((a) => a.name).join('; ')}`);
if (uomCampus.length === 0) throw new Error('No University of Manchester campus area found in OSM');

// --- Choose the buildings ---
const ourIdFor = new Map(ourRefs.map(({ ref, buildingId }) => [keyOf(ref), buildingId]));
const extraNameFor = new Map(EXTRAS.map((e) => [keyOf(e), e.name]));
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

const filterContext = {
  ours: new Set([...ourIdFor.keys(), ...extraNameFor.keys()]),
  include: INCLUDE,
  exclude: EXCLUDE,
  uomCampus,
  otherCampuses,
};
const kept: KeptBuilding[] = [];
const dropped: string[] = [];
const skipped: string[] = [];
for (const element of [...keptWays, ...keptRelations]) {
  const geometry = element.type === 'way' ? wayGeometry(element) : relationGeometry(element);
  const key = keyOf(element);
  if (!geometry) {
    skipped.push(key);
    continue;
  }
  // Some outlines have no name but do have addr:housename (e.g. part of the
  // Samuel Alexander Building, Waterloo Place), which is just as good here.
  const name = extraNameFor.get(key) ?? element.tags?.name ?? element.tags?.['addr:housename'] ?? null;
  const candidate: Candidate = { key, tags: element.tags ?? {}, geometry };
  const decision = decideBuilding(candidate, filterContext);
  if (!decision.keep) {
    dropped.push(`${key} ${name ?? '(no name)'}: ${decision.reason}`);
    continue;
  }
  kept.push({ key, name, buildingId: ourIdFor.get(key) ?? null, geometry });
}

const { groups, notes } = groupBuildings(kept, MANUAL_MERGES);
const features = groups.map((group) => ({
  type: 'Feature',
  properties: {
    groupId: group.groupId,
    name: group.name,
    buildingId: group.buildingId,
    osm: group.parts,
  },
  geometry: group.geometry,
}));

const geojson = {
  type: 'FeatureCollection',
  attribution: '© OpenStreetMap contributors, ODbL',
  features,
};
mkdirSync('public', { recursive: true });
const text = `${JSON.stringify(geojson)}\n`;
writeFileSync(OUTPUT, text);

// --- Report, so the result can be checked by a person ---
console.log(`\nSaved ${features.length} buildings (from ${kept.length} OSM objects) to ${OUTPUT} (${(text.length / 1024).toFixed(1)} KiB)`);
const matched = groups.flatMap((g) => (g.buildingId ? [g.buildingId] : []));
console.log(`Matched ${matched.length}/${BUILDINGS.length} of our buildings`);
const unmatched = BUILDINGS.filter((b) => !matched.includes(b.id)).map((b) => b.id);
if (unmatched.length > 0) console.log(`NOT matched: ${unmatched.join(', ')}`);
const merged = groups.filter((g) => g.parts.length > 1);
if (merged.length > 0) console.log(`\nMerged:\n${merged.map((g) => `  ${g.groupId}: ${g.parts.join(' + ')}`).join('\n')}`);
console.log(`\nDropped (${dropped.length}):\n${dropped.map((d) => `  ${d}`).join('\n')}`);
const unnamed = groups.filter((g) => !g.name);
if (unnamed.length > 0) console.log(`\nKept without a name:\n${unnamed.map((g) => `  ${g.parts.join(' + ')}`).join('\n')}`);
if (notes.length > 0) console.log(`\nCheck by hand:\n${notes.map((n) => `  ${n}`).join('\n')}`);
if (skipped.length > 0) console.log(`\nSkipped (incomplete outline in OSM): ${skipped.join(', ')}`);
