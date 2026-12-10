# Stage 4 plan: the map screen

Diagrams (rendered PNGs, Mermaid sources alongside):
- `overview.png`: how the pieces fit, browser vs Node, what is new
- `core.png`: the existing core (stages 2–3) with every function and key variable
- `ui.png`: the planned frontend modules with functions and key variables
- `seq.png`: what happens when you tap an event

## The screen (phone first)

```
┌──────────────────────────────┐
│  [map: muted OSM base,       │
│   university buildings as    │
│   solid shapes: today's =    │
│   purple, others = grey]     │
│                              │
│  ┌ floor badge (event view) ┐│
│  │ ← Kilburn · 2nd floor·2.19││
│  └──────────────────────────┘│
├──────────────────────────────┤
│ NEXT: 10:00 Software Eng 1   │  ← next-lecture card (tap = event view)
│ Simon · Ground · Theatre B   │
├──────────────────────────────┤
│ ‹ Thu 10 Dec ›               │  ← day switcher
│ 09:00 Processor Microarch…   │  ← today's list (tap = event view)
│ 12:00 PASS Year 2 …          │
└──────────────────────────────┘
```

## Design decisions

1. **One small store, no framework.** `ui/state.ts` holds an `AppState` and
   notifies listeners (the observer pattern). Components never talk to each other;
   they call store actions (`selectEvent`, `backToCampus`, `setDay`), and
   `main.ts` re-renders from the new state. This is the core idea behind React and
   Redux, small enough to read in one sitting.
2. **Day and next-lecture logic go in core, not UI.** `core/schedule.ts`
   (`eventsOnDay`, `nextEvent`, `buildingsInUse`) is pure and testable, and it's
   exactly what an MCP "what's my next lecture?" tool would need. It also fixes a
   small bug: the placeholder used the phone's time zone for "today", while
   `ukDayKey()` always uses Europe/London.
3. **Building shapes are pre-fetched, not live.** `scripts/fetch-buildings.ts`
   downloads university building outlines from OpenStreetMap once and saves
   `public/campus-buildings.geojson` (with ODbL attribution). The app loads one
   small static file, with no OSM API calls from your phone, and it works offline
   later in the PWA.
4. **`CampusMap` is the only file that touches Leaflet.** It is a class because
   it owns long-lived things: the map, the building layer and the current floor
   layer. Everything else is plain functions. If we ever swap to MapLibre, only
   this file changes.
5. **Styles live in one place.** `buildingStyles.ts` holds the purple, grey,
   selected and room-highlight styles, so the look can be tuned without touching
   any logic.
6. **Floor plans load lazily.** `floorPlans.ts` fetches
   `floorplans/<building>/<level>.geojson` only when you tap an event, and caches
   it. A missing file is the normal case for now, and the fallback is to keep the
   building highlighted and show the floor badge.
7. **Base map:** standard OpenStreetMap tiles with a CSS greyscale/lighten filter.
   That gives the muted look without needing an account with a different tile
   provider. The attribution stays visible.

## Build order (small commits)

1. `core/schedule.ts` + `ukDayKey` + tests
2. `scripts/fetch-buildings.ts` → `public/campus-buildings.geojson`
3. Leaflet + `CampusMap` campus view (solid purple/grey buildings)
4. Store + event list + next-lecture card + day switcher
5. Event view: fly to building, floor badge, back button, lazy floor-plan loader
6. First traced floor plan: Kilburn 2nd floor (2.19, 2.7, 2.25), from the CS
   studentnet plan (source image kept out of git)
7. Phone check: `vite --host`, so you can open it on your phone over Wi-Fi
