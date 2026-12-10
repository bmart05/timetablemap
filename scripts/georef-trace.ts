// npm run trace-floorplans
//
// Turns every floor-plan spec in scripts/floorplan-specs/ into
// public/floorplans/<buildingId>/<level>.geojson, and regenerates
// src/core/data/floorPlanIndex.ts, which tells the core which rooms have a
// traced shape (so RoomRef.hasFloorPlan can be true).
//
// For each floor it prints how well the control points agree (residuals in
// metres) and warns when one is over 3 m: that usually means a corner was
// matched to the wrong corner, or the image is not drawn to scale. It also
// prints what the fit does to the image (rotation, metres per pixel along
// each image axis, shear) and how far the plan's axes are from the
// OpenStreetMap outline's axes, which should be close to 0°.
// See scripts/lib/affine.ts for the maths and scripts/lib/floorplanSpec.ts
// for the spec format.
//
//   npm run trace-floorplans -- --compare
// writes nothing and instead prints, per floor, the default fit next to the
// full affine fit (with and without check points), to see what shear costs.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { ROOMS } from '../src/core/data/rooms.ts';
import { axisDifferenceDeg, outlineAxisDeg, type AffineFit, type LngLat } from './lib/affine.ts';
import { fitSpec, traceSpec, validateSpec, type FloorPlanSpec } from './lib/floorplanSpec.ts';

const SPECS = 'scripts/floorplan-specs';
const INDEX = 'src/core/data/floorPlanIndex.ts';
const WARN_METRES = 3;
const COMPARE = process.argv.includes('--compare');

/** The main axis of each building's OpenStreetMap outline (its largest ring), in degrees. */
const osmAxes = new Map<string, number>();
for (const f of JSON.parse(readFileSync('public/campus-buildings.geojson', 'utf8')).features) {
  const id = f.properties?.buildingId as string | undefined;
  if (!id) continue;
  const g = f.geometry;
  const rings: LngLat[][] = g.type === 'Polygon' ? [g.coordinates[0]] : g.coordinates.map((p: LngLat[][]) => p[0]);
  const ring = rings.reduce((a, b) => (b.length > a.length ? b : a));
  osmAxes.set(id, outlineAxisDeg(ring.slice(0, -1)));
}

/** One line on what the fit does to the image, and how its axes sit against OSM's. */
function describe(fit: AffineFit, buildingId: string): string {
  const { rotationDeg, metresPerPixelX, metresPerPixelY, shearDeg } = fit.shape;
  const osm = osmAxes.get(buildingId);
  // The image's y axis on the map points at rotation + 90° + shear.
  const vsOsm =
    osm === undefined
      ? 'no OSM outline to compare'
      : `axes vs OSM: x ${axisDifferenceDeg(osm, rotationDeg).toFixed(2)}°, y ${axisDifferenceDeg(osm, rotationDeg + 90 + shearDeg).toFixed(2)}°`;
  return (
    `${fit.model}: rotation ${rotationDeg.toFixed(2)}°, scale ${(metresPerPixelX * 100).toFixed(2)} x ` +
    `${(metresPerPixelY * 100).toFixed(2)} cm/px, shear ${shearDeg.toFixed(2)}°, ${vsOsm}`
  );
}

function printResiduals(fit: AffineFit): void {
  console.log(`    control points: RMS ${fit.rms.toFixed(2)} m (fitted points only)`);
  for (const r of fit.residuals) {
    const warn =
      r.metres <= WARN_METRES ? '' : r.checkOnly ? `  (over ${WARN_METRES} m: plan and map disagree here)` : `  <-- over ${WARN_METRES} m, check this point`;
    const check = r.checkOnly ? ' (check)' : '';
    console.log(`      ${(r.name + check).padEnd(32)} ${r.metres.toFixed(2)} m${warn}`);
  }
}

const rooms = ROOMS.map((r) => ({ id: r.id, buildingId: r.buildingId, ...(r.floor ? { level: r.floor.level } : {}) }));
const index: Record<string, string[]> = {};
let failed = false;

for (const file of readdirSync(SPECS).filter((f) => f.endsWith('.json')).sort()) {
  const spec = JSON.parse(readFileSync(`${SPECS}/${file}`, 'utf8')) as FloorPlanSpec;
  const errors = validateSpec(spec, rooms);
  if (errors.length > 0) {
    console.error(`✗ ${file}:\n${errors.map((e) => `    ${e}`).join('\n')}`);
    failed = true;
    continue;
  }
  if (COMPARE) {
    console.log(`${file}`);
    const allPoints = { ...spec, controlPoints: spec.controlPoints.map((p) => ({ ...p, checkOnly: false })) };
    for (const [label, fit] of [
      ['default', fitSpec(spec)],
      ['affine, same points', fitSpec(spec, 'affine')],
      ['affine, all points (the old fit)', fitSpec(allPoints, 'affine')],
    ] as const) {
      console.log(`  ${label}: ${describe(fit, spec.buildingId)}`);
      printResiduals(fit);
    }
    continue;
  }
  const { fit, geojson, roomRefs } = traceSpec(spec);
  const out = `public/floorplans/${spec.buildingId}/${spec.level}.geojson`;
  mkdirSync(`public/floorplans/${spec.buildingId}`, { recursive: true });
  writeFileSync(out, `${JSON.stringify(geojson, null, 1)}\n`);
  index[`${spec.buildingId}/${spec.level}`] = roomRefs;

  console.log(`✓ ${file} -> ${out} (${geojson.features.length} shapes, rooms: ${roomRefs.join(', ') || 'none'})`);
  console.log(`    ${describe(fit, spec.buildingId)}`);
  printResiduals(fit);
}

if (COMPARE) process.exit(failed ? 1 : 0);

const body = Object.entries(index)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([key, refs]) => `  '${key}': [${refs.map((r) => `'${r}'`).join(', ')}],`)
  .join('\n');
writeFileSync(
  INDEX,
  `// Generated by scripts/georef-trace.ts: do not edit by hand.
//
// Which rooms have a traced shape, per floor plan ("<buildingId>/<level>").
// The enrichment uses it to set RoomRef.hasFloorPlan.
export const FLOOR_PLAN_ROOMS: Readonly<Record<string, readonly string[]>> = {
${body ? `${body}\n` : ''}};
`,
);
console.log(`Wrote ${INDEX} (${Object.keys(index).length} floor plans)`);
if (failed) process.exit(1);
