# Plan: stages 2 and 3 (approved by Ben, 10 Dec 2026)

Based on the stage 1 findings in `stage1-calendar-patterns.md`.

## 1. Stack review

Your stack holds up. I'd keep TypeScript, Vite, Leaflet + OpenStreetMap and Vitest,
with three changes:

1. **A small server-side piece is required, not optional.** The browser must never
   see the feed URL. Vite copies any `VITE_*` variable into the shipped JavaScript,
   and the university's server probably blocks cross-site requests from browsers
   (CORS). So a few lines of Node will fetch the feed and serve it at
   `/api/timetable`. During development this is a Vite dev-server middleware. When
   you want it on your phone, the same function moves to a free serverless host.
   It is also where the MCP server will plug in later, because both run on Node.
2. **Use `ical.js` for the iCalendar format, and write our own code for the
   university's codes.** `ical.js` is Mozilla's parser from Thunderbird: maintained,
   no dependencies, ships TypeScript types, and runs in both the browser and Node.
   It handles line unfolding, escaping, time zones and repeat rules, so it keeps
   working if the university's feed ever changes shape. Everything specific to
   Manchester (SUMMARY codes, room codes, DESCRIPTION fields) is ours to write and
   test. Optional side exercise: write a ~40-line parser for this feed yourself and
   check its output against `ical.js` in a test.
3. **No date library.** `Intl.DateTimeFormat` with `timeZone: "Europe/London"`
   handles the UTC-to-UK conversion, including the BST changeover.

Why stay on Leaflet rather than MapLibre GL? Leaflet is simpler to learn, and it
draws GeoJSON building outlines and room polygons well. MapLibre only wins if you
later want 3D extruded buildings.

## 2. Map behaviour and floor plans (agreed with Ben, 10 Dec)

**Campus view (default), styled after the official UoM campus map (Ben's reference image):**
- A muted, light OpenStreetMap base map (street detail without colour noise, e.g. a
  greyscale/low-saturation OSM style), so the university buildings stand out.
- Every university building is drawn as a **solid filled shape**, not an outline,
  taken from OpenStreetMap (building=university / UoM-operated buildings in the
  campus area) and saved once as a static GeoJSON file in the repo (with the OSM
  attribution). No building numbers, labels or lists on the map itself.
- Buildings you have events in today are filled in a strong colour (UoM purple);
  all the others are solid but greyed out. The selected building gets a highlight.
- Rooms are never drawn at this level.

**Event view (after clicking an event in the list or card):**
1. The map flies to that event's building.
2. That building's floor plan is shown for the correct floor, with a floor label
   ("Kilburn · 2nd floor").
3. The event's room is highlighted. Two-room events highlight both.
4. Going back returns to the campus view.

**Data reality:** OpenStreetMap has outlines for all your buildings, but no indoor
data at all on this part of campus. So a floor plan means a GeoJSON file per
building per floor that we trace ourselves: a floor outline, the event rooms as
polygons and, optionally, a few landmarks such as corridors or stairs. The trace
could come from the university's floor plans if their licence allows it, or from
your own sketches. Roughly: 10 floors across Kilburn, IT, Simon, Nancy Rothwell,
Roscoe, Crawford House, University Place and Stopford.

**Graceful fallback:** if a building or floor has no traced plan yet, the event view
still flies to the building, highlights its outline and shows the floor label. Plans
can then be added one file at a time, with no code changes. Stage 4 builds the
behaviour and the fallback, plus one real traced floor (Kilburn floor 2) to prove
it works. Stage 4b traces the rest.

**Performance:** floor-plan files load only when you click an event, so the campus
view stays fast on a phone. All drawing lives in the UI; the core only says
"Kilburn, floor 2, room 2.19", which is also what an MCP server would answer.

**Model consequence:** `RoomRef` carries `buildingId`, `floor.level` and `roomId`,
which is exactly the key the map needs to find `floorplans/<building>/<level>.geojson`
and the room polygon inside it (matched on a `ref` property, like OSM's `ref` tag).

## 3. Data model (stage 2)

```ts
// What the parser produces: the feed, faithfully, with no interpretation.
interface RawEvent {
  uid: string;
  summary: string;
  location?: string;
  description: Record<string, string>; // the "Key: value" lines, unescaped
  start: Date;                         // an exact instant (UTC)
  end: Date;
}

// What the UI and a future MCP server consume.
interface EnrichedEvent {
  uid: string;
  start: Date;
  end: Date;
  module: { code: string; name?: string };       // "COMP23311", "Software Engineering 1"
  sessionType: SessionType;                      // "lecture" | "lab" | "exam" | ...
  sessionLabel: string;                          // human text, e.g. "Lecture (stream 1)"
  group?: string;                                // "02", "Z03"
  rooms: RoomRef[];                              // usually 1, sometimes 0 (online) or 2
  warnings: string[];                            // e.g. "Unknown room: Academy 1"
}

interface RoomRef {
  raw: string;                 // "Kilburn_1.8/1.10", kept for debugging
  roomId?: string;             // canonical key in the rooms table
  building?: Building;
  floor?: { level: number; label: string }; // { level: -0.5, label: "Lower first floor" }
  displayName: string;         // "Kilburn 1.8 + 1.10"
  hasFloorPlan: boolean;       // a traced plan exists for this building + floor
}
```

Design decisions:

- **Keep raw and enriched separate.** Parsing (text to `RawEvent`) and meaning
  (`RawEvent` to `EnrichedEvent`) are different jobs. Each gets tested on its own, and
  a bug in one can't hide in the other.
- **Never throw on an unknown code.** The parser records a `warning` and carries on,
  so one odd exam venue can't blank out the whole timetable.
- **Order of trust:** DESCRIPTION fields first, then our lookup tables, then parsing SUMMARY.
- **Times stay as UTC `Date`s in the core.** Converting to UK time only happens when
  something is displayed, which avoids the classic double-conversion bug.

## 4. Lookup tables (stage 2)

Plain typed TypeScript files in `src/core/data/`, so the compiler checks them:

- `buildings.ts`: id → name, aliases, coordinates, OSM way/relation id (for the outline later).
  Pre-filled from the feed's Map links. We add Academy 1, Sugden and the IT Building by hand.
- `rooms.ts`: canonical room → building, floor, display name, plus **aliases**
  (`1.8+1.10` and `1.8/1.10` both map to one room). This fixes the spelling quirks,
  and `Kilburn_IT407` correctly resolves to the IT Building.
- `modules.ts`: only a fallback for events without a name, such as exams (`COMP15111T-11`).
  Every other module name comes straight from the feed, so there's no table to maintain.
- `floorplans/` (stage 4b): GeoJSON room polygons per building and level.

## 5. Stage 3: parser, enrichment and tests

```
src/core/                  ← no DOM, no Leaflet: reusable from Node / MCP
  ics/parse.ts             text → RawEvent[] (thin wrapper around ical.js)
  enrich/description.ts    "Key: value\n" → Record
  enrich/summary.ts        "COMP22712/LABORATORY1/02 <20-26>" → parts
  enrich/location.ts       "Kilburn_2.19" → RoomRef[] (handles two rooms, no underscore)
  enrich/enrich.ts         RawEvent → EnrichedEvent
  data/                    lookup tables
  index.ts                 public API: parseCalendar(), enrichEvents()
server/feed.ts             reads TIMETABLE_ICS_URL, fetches, never logs it
tests/fixtures/sample.ics  anonymised real events (see question below)
```

Tests are drawn from the real feed, with one test file per module:

- the ical.js wrapper: a folded DESCRIPTION comes back whole, UIDs and times intact
- unescaping: `\,` and `\n` handled; the two-room LOCATION splits into two rooms
- times: `20260929T090000Z` displays as 10:00 (BST) and `20261210T…Z` in GMT
- every SUMMARY shape: lecture, lab with weeks, tutorial with SEM and group, drop-in variants, exam `T-11`, exam `X`, booking `Study`, welcome-week free text
- every room format: `2.19`, `2A.041`, `LF31`, `IT407` (resolves to the IT Building), `TH B`, aliases, no-underscore venues, missing location
- whole-file check (runs only when `data/raw/feed.ics` exists locally, skipped otherwise): all events parse, and the test lists any that produced warnings

To keep the real feed out of git, I'd add a script, `npm run make-fixture`, which
builds `tests/fixtures/sample.ics` from your raw feed. It strips staff names,
degree-programme lists, exam seats, booking references and your name from
`X-WR-CALNAME`. Only that anonymised file is committed.

## Questions for you

1. ~~Go ahead with stages 2–3 as above?~~ **Yes (Ben, 10 Dec).**
2. ~~Is it OK to commit the anonymised fixture?~~ **Yes (Ben, 10 Dec):** about 20
   representative events, with names, seats and booking references stripped.
3. Floor plans: stage 4 ships the behaviour, the fallback and one traced floor
   (Kilburn floor 2), and stage 4b traces the rest. **Agreed.**
