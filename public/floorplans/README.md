# Floor plans

When you tap an event, the map zooms to its building and, if a plan exists
for that floor, draws the floor and highlights your room. Without a plan the
building stays highlighted and the floor badge still tells you the floor and
room, so plans are optional and can be added one floor at a time.

## Where files go

```
public/floorplans/<buildingId>/<level>.geojson
```

- `buildingId` is the id from `src/core/data/buildings.ts`, e.g. `kilburn`.
- `level` is the floor's `level` number from `src/core/data/rooms.ts`
  (`FLOORS`): `-1` basement, `0` ground, `0.5` Kilburn's lower first floor,
  `1` first floor, and so on. Example: `kilburn/0.5.geojson`.

## Format

A GeoJSON `FeatureCollection` in WGS84 longitude/latitude (the same
coordinates as OpenStreetMap). Each feature is a `Polygon` (or
`MultiPolygon`) with these properties:

| property | meaning |
|----------|---------|
| `kind`   | `"floor"` (the outline of the whole floor), `"void"` (open space with no floor, like an atrium), `"room"`, `"corridor"` or `"stairs"` |
| `ref`    | for rooms: our room id, exactly as `id` in `src/core/data/rooms.ts` (e.g. `kilburn-lf31`). This is how your event's room is found and highlighted. |
| `name`   | optional, a human name such as `"Tootill 0"` |

```json
{
  "type": "FeatureCollection",
  "features": [
    {
      "type": "Feature",
      "properties": { "kind": "room", "ref": "kilburn-lf31", "name": "LF31" },
      "geometry": { "type": "Polygon", "coordinates": [[[-2.2340, 53.4675], "..."]] }
    }
  ]
}
```

## How a plan is made

Don't hand-edit the `.geojson` files: write a spec and generate them.

1. Keep the floor-plan image outside the repo (e.g. `../TimetableMap-sources/`).
2. Write `scripts/floorplan-specs/<buildingId>-<level>.json` (format:
   `FloorPlanSpec` in `scripts/lib/floorplanSpec.ts`):
   - `controlPoints`: at least 3 building corners, each with its pixel
     position on the image and its `[lng, lat]` on the OpenStreetMap outline.
     Use this building's own corners. Corners of neighbouring buildings are
     worth adding with `"checkOnly": true`: they are reported but not
     fitted, because plans often draw neighbours only roughly (Nancy
     Rothwell's plan puts Engineering B 3-9 m off);
   - `shapes`: the floor outline, the rooms (with `ref`) and landmarks
     (corridors, stairs), each as the list of its corners in pixels.
3. Run `npm run trace-floorplans`. It fits a least-squares transform from
   pixels to the map (`scripts/lib/affine.ts`), prints the error at each
   control point in metres (warning above 3 m), what the fit does to the
   image (rotation, metres per pixel along each image axis, shear) and how
   far the plan's axes are from the OSM outline's (should be ~0°), writes
   the `.geojson` here, and regenerates `src/core/data/floorPlanIndex.ts` so
   those rooms get `hasFloorPlan: true`.

   The default model, `"aligned"`, only rotates, shifts and scales along the
   image's own axes, so the plan stays square. A spec can set
   `"model": "affine"` to also allow shear, but a real plan has none: shear
   in a fit means it is bending the plan to absorb bad points.
   `npm run trace-floorplans -- --compare` prints both side by side and
   writes nothing.

### Reading the rooms off a coloured plan

Don't trace rooms by eye: the first Nancy Rothwell trace did, and it was
wrong. If the plan colours its rooms (most wayfinding plans do),
`scripts/tools/plan_regions.py` finds them for you. It needs Python 3 with
`numpy`, `opencv-python` and `Pillow`, plus `pdftotext` (poppler-utils).

```bash
pdftoppm -r 144 -png -f 4 -l 4 plan.pdf ../TimetableMap-sources/<building>/page
python3 scripts/tools/plan_regions.py page-4.png plan.pdf 4 \
  --box x1,y1,x2,y2 --dpi 144 --ref 3A.082=nancy-rothwell-3A.082 > shapes.json
```

How it works:

1. Each palette colour (`PALETTE` in the script) becomes a mask. Red notes
   drawn on the plan are painted out first.
2. Morphological opening and closing (3×3) split rooms that touch through an
   anti-aliased line and rejoin rooms that their own number split apart.
3. Each connected region becomes a shape, and a region that fills at least
   80% of its bounding box becomes that box. It drops wall fragments (under
   15% of their box), small icons, and icons sitting on a linked room.
4. Room numbers come from the PDF's text layer (`pdftotext -bbox`), not OCR,
   so `2A.013` is exactly `2A.013`.

Use its `shapes` in the spec, but measure the floor outline and control
points yourself, then check the result in the viewer with the overlay on.
Expect to fix a few shapes by hand.

## Checking a plan: the floor-plan viewer

`npm run floorplans` starts the dev server and opens `/floorplans.html`
(or open it on a dev server that is already running). Pick a building and
floor to see:

- every traced shape, coloured by kind and labelled; rooms linked to the
  timetable are outlined in amber;
- the OpenStreetMap outline of the building, dashed;
- the control points as numbered dots with their residual in metres (red
  above 3 m);
- with "Show the original plan", the source image warped onto the map with
  the same transform. At about 50% opacity, any shape that does not sit on
  the drawing underneath is easy to spot.

The image comes from `FLOORPLAN_SOURCES_DIR` (default `../TimetableMap-sources`),
named by the spec's `sourceImage`, and is served only by the dev server at
`/__sources/...` (see `server/sources.ts`, which refuses paths outside that
folder). It is never copied into `public/`. A link such as
`/floorplans.html?plan=nancy-rothwell/3&overlay=1` opens a plan directly.

## Source and licence rule

Plans are traced on top of the OpenStreetMap building outline, using a
floor plan image only as a guide. The spec holds our own measurements
(numbers read off the image), never the image itself.

- **Never commit the source images** (university PDFs, photos of fire-exit
  plans, screenshots). They are not ours to publish. Keep them outside the
  repo.
- Only the traced GeoJSON is committed, and it should contain only the
  shapes and the properties above.

Note: some timetable "rooms" are really two rooms booked together, such as
`kilburn-tootill` (Tootill 0 + 1) or `kilburn-1.8+1.10`. Give each of the two
room shapes that same `ref`, and both are highlighted.
