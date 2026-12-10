// Floor plans: one GeoJSON file per building floor, drawn when you tap an
// event so you can see where on the floor your room is.
//
// Files live at public/floorplans/<buildingId>/<level>.geojson (see the
// README there for the format). Most floors have no plan yet, and that is
// fine: a missing file just means the map shows the building highlighted and
// the floor badge, without room shapes.
//
// No Leaflet here either: just fetching and filtering GeoJSON.
import type { Feature, FeatureCollection } from 'geojson';

/** "/floorplans/kilburn/0.5.geojson" for Kilburn's lower first floor. */
export function floorPlanUrl(buildingId: string, level: number): string {
  return `/floorplans/${buildingId}/${level}.geojson`;
}

// Remember each answer (including "no plan"), so switching between events
// does not download the same file twice. We store the promise rather than the
// result, so two calls at the same moment share one download.
const cache = new Map<string, Promise<FeatureCollection | undefined>>();

/** The floor plan, or undefined if there is none (or it failed to load). */
export function loadFloorPlan(buildingId: string, level: number): Promise<FeatureCollection | undefined> {
  const url = floorPlanUrl(buildingId, level);
  let plan = cache.get(url);
  if (!plan) {
    plan = fetchPlan(url);
    cache.set(url, plan);
  }
  return plan;
}

async function fetchPlan(url: string): Promise<FeatureCollection | undefined> {
  try {
    const response = await fetch(url);
    // Vite's dev server answers a missing file in public/ with index.html
    // (status 200), so check the content type as well as the status.
    const type = response.headers.get('Content-Type') ?? '';
    if (!response.ok || type.includes('text/html')) return undefined;
    const data = (await response.json()) as FeatureCollection;
    return data.type === 'FeatureCollection' ? data : undefined;
  } catch {
    return undefined; // a broken plan should never break the map
  }
}

/** For tests: forget every cached plan. */
export function clearFloorPlanCache(): void {
  cache.clear();
}

/** The room shapes whose `properties.ref` is one of our room ids. */
export function findRoomFeatures(plan: FeatureCollection, roomIds: readonly string[]): Feature[] {
  return plan.features.filter((feature) => {
    const ref: unknown = feature.properties?.ref;
    return typeof ref === 'string' && roomIds.includes(ref);
  });
}
