# TimetableMap

## Goal
A web app that shows Ben's University of Manchester timetable on a campus map.
The timetable comes from an .ics calendar feed whose events only contain cryptic
codes. The app decodes each event into the module name, building, floor and room,
and shows them as pins on a map, with a "next lecture" card.

This is a learning project for a second-year CS student: explain design
decisions, prefer readable code over clever code, and keep changes small enough
to review.

## Stack
- TypeScript (strict mode)
- Vite for the dev server and build
- Leaflet with OpenStreetMap tiles for the map (keep the OSM attribution visible)
- Vitest for tests
- Must work well on a phone; a PWA is planned for later

## Architecture rule
Parsing and enrichment logic lives in its own module (`src/core/`), separate
from the UI. It must not import anything from the UI, the DOM or Leaflet, so it
can be reused elsewhere (for example in an MCP server running under Node).
The UI depends on the core, never the other way round.

## Secret feed URL rule
The real calendar feed URL contains a private token.
- It lives only in `.env` (as `TIMETABLE_ICS_URL`), and `.env` is gitignored.
- Never hardcode it, log it, print it, put it in an error message, or commit it.
- Never expose it to browser code. Vite inlines any `VITE_`-prefixed variable
  into the client bundle, so the URL must never get that prefix. Only
  server-side/Node code (a dev proxy or a fetch script) may read it.
- `.env.example` documents the variable name with an empty value.
- Raw downloaded feeds (`data/raw/`) contain personal data and are gitignored.
  Only anonymised samples may be committed as test fixtures.

## Stages
1. Inspect the calendar and report SUMMARY / LOCATION patterns (no code).
2. Data model for an enriched event, plus lookup tables:
   module code → name, room code → building/floor/room, building → coordinates.
3. Parser and enrichment layer, with tests based on real (anonymised) samples.
4. Basic map view: today's events as pins, plus a "next lecture" card.
5. Later: building outlines, walking routes between back-to-back lectures, PWA.
