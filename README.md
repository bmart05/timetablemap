# TimetableMap

Shows your University of Manchester timetable on a campus map.

The university's calendar feed only contains codes such as
`COMP23311/LECTURE1/` at `Simon_TH B`. TimetableMap decodes each event into
the module name ("Software Engineering 1"), the session ("Lecture 1"), the
building (Simon Building), the floor (ground floor) and the room (Theatre B).

Status: stages 2–3 are done (data model, parser, enrichment and tests). The map
view is stage 4, so for now the page just lists today's events as text.

## Setup

You need Node 20.12 or newer.

```bash
npm install
cp .env.example .env
```

Then open `.env` and paste your timetable feed link after `TIMETABLE_ICS_URL=`.
Read the secret rule below first.

## npm scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Starts the dev server. The page fetches your timetable through `/api/timetable`. |
| `npm test` | Runs the Vitest tests once. `npm run test:watch` re-runs them on every save. |
| `npm run typecheck` | Type-checks everything, then type-checks `src/core` again without DOM or Node types. |
| `npm run build` | Type-checks, then builds the static site into `dist/`. |
| `npm run download-feed` | Saves your real feed to `data/raw/feed.ics`, which is gitignored. |
| `npm run make-fixture` | Rebuilds the anonymised `tests/fixtures/sample.ics` from `data/raw/feed.ics`. |

## Architecture

```
                 ┌──────────────────────────────┐
                 │ src/core   (pure TypeScript)  │
                 │  ics/parse.ts   .ics -> RawEvent (uses ical.js)
                 │  enrich/        RawEvent -> EnrichedEvent
                 │  data/          buildings, rooms, module names
                 │  index.ts       the public API
                 └──────────────────────────────┘
                     ▲                       ▲
       imports core  │                       │  imports core
┌────────────────────┴──────┐   ┌────────────┴────────────────────┐
│ src/main.ts   (browser UI)│   │ server/ and scripts/   (Node)   │
│ placeholder now, map in   │   │ feed.ts reads the secret URL     │
│ stage 4                   │   │ devApi.ts serves /api/timetable  │
└───────────────────────────┘   └─────────────────────────────────┘
          │  GET /api/timetable (.ics text, no URL)  ▲
          └──────────────────────────────────────────┘
```

The arrows only point towards `src/core`. The core never imports the UI,
the DOM, Leaflet, Vite or Node APIs, so it can be reused later, for example in
an MCP server. Two checks enforce this: `tsconfig.core.json` type-checks the
core without DOM or Node types, and `tests/architecture.test.ts` checks its
imports.

Enrichment trusts the feed's sources in this order:

1. the DESCRIPTION fields, where the university spells out the event type,
   unit code, module name, weeks and directions;
2. our lookup tables in `src/core/data/`;
3. decoding the SUMMARY code, which is the only place that has the slot
   number, part letter and group.

Anything enrichment cannot decode goes into the event's `warnings` list. It
never throws an error, so one odd event cannot break the whole timetable.

Times stay as UTC `Date`s inside the core. `formatUkTime()` converts them to
UK time with `Intl.DateTimeFormat` (Europe/London) only when they are shown.

## The secret rule

Your feed link contains a private token, so anyone who has it can read your
timetable.

- The link lives only in `.env`, which is gitignored. Never commit it, paste
  it into chat, log it or put it in an error message.
- Never give it a `VITE_` prefix. Vite copies `VITE_` variables into the
  browser bundle. Only `server/feed.ts` reads it, and the browser only ever
  talks to `/api/timetable`.
- `data/raw/` holds your real downloaded feed and is gitignored too. Only the
  anonymised fixture in `tests/fixtures/` is committed.
