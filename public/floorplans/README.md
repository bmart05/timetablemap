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
| `kind`   | `"floor"` (the outline of the whole floor), `"room"`, `"corridor"` or `"stairs"` |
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
     position on the image and its `[lng, lat]` on the OpenStreetMap outline;
   - `shapes`: the floor outline, the rooms (with `ref`) and landmarks
     (corridors, stairs), each as the list of its corners in pixels.
3. Run `npm run trace-floorplans`. It fits a least-squares affine transform
   from pixels to the map (`scripts/lib/affine.ts`), prints the error at each
   control point in metres (warning above 3 m), writes the `.geojson` here,
   and regenerates `src/core/data/floorPlanIndex.ts` so those rooms get
   `hasFloorPlan: true`.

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
