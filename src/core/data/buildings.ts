// Lookup table: building -> name, coordinates and OpenStreetMap outline.
//
// Where the coordinates come from:
// - Most come from the feed itself: each event's DESCRIPTION has a
//   "Map link" with a Google Maps pin for its building.
// - The rest were added by hand, as the centre of the building's outline in
//   OpenStreetMap: the IT Building (the feed files IT407 under Kilburn and
//   gives Kilburn's pin), Engineering Building B (the feed reuses the Nancy
//   Rothwell pin), Manchester Academy and the Sugden Sports Centre (exam
//   venues, which have no map link at all).
// OSM ids were checked against the OpenStreetMap API in December 2026.
//
// `aliases` are the names the timetable writes before the "_" in LOCATION,
// e.g. "Uni Place_TH A". They are matched case-insensitively.
import type { Building } from '../model';

export const BUILDINGS: Building[] = [
  {
    id: 'kilburn',
    name: 'Kilburn Building',
    aliases: ['Kilburn'],
    lat: 53.467335,
    lng: -2.234203,
    osm: [{ type: 'way', id: 75361245 }],
  },
  {
    id: 'it-building',
    name: 'IT Building',
    aliases: ['IT Building', 'Information Technology Building'],
    lat: 53.467915,
    lng: -2.233131,
    osm: [{ type: 'way', id: 79819311 }],
  },
  {
    id: 'nancy-rothwell',
    name: 'Nancy Rothwell Building',
    aliases: ['Nancy Rothwell'],
    lat: 53.469297,
    lng: -2.233941,
    osm: [{ type: 'way', id: 419460176 }],
  },
  {
    id: 'engineering-b',
    name: 'Engineering Building B',
    aliases: ['Engineering B'],
    lat: 53.470173,
    lng: -2.233929,
    osm: [{ type: 'way', id: 419460177 }],
  },
  {
    id: 'simon',
    name: 'Simon Building',
    aliases: ['Simon'],
    lat: 53.4657,
    lng: -2.231734,
    osm: [{ type: 'way', id: 79819295 }],
  },
  {
    id: 'roscoe',
    name: 'Roscoe Building',
    aliases: ['Roscoe'],
    lat: 53.466838,
    lng: -2.231565,
    osm: [{ type: 'way', id: 79819293 }],
  },
  {
    id: 'crawford-house',
    name: 'Crawford House',
    aliases: ['Crawford House'],
    lat: 53.468305,
    lng: -2.234885,
    osm: [{ type: 'relation', id: 5491708 }],
  },
  {
    id: 'university-place',
    name: 'University Place',
    aliases: ['Uni Place', 'University Place'],
    lat: 53.466757,
    lng: -2.233696,
    osm: [
      { type: 'way', id: 354359689 }, // the main block
      { type: 'way', id: 354359690 }, // the round drum, mapped as its own way in OSM
    ],
  },
  {
    id: 'stopford',
    name: 'Stopford Building',
    aliases: ['Stopford'],
    lat: 53.463834,
    lng: -2.230496,
    osm: [{ type: 'relation', id: 1839023 }],
  },
  {
    id: 'manchester-academy',
    name: 'Manchester Academy',
    aliases: ['Academy'],
    lat: 53.463661,
    lng: -2.231537,
    osm: [{ type: 'way', id: 172821403 }],
  },
  {
    id: 'sugden',
    name: 'Sugden Sports Centre',
    aliases: ['Sugden Sports Centre', 'Sugden'],
    lat: 53.471186,
    lng: -2.2359995,
    osm: [{ type: 'way', id: 26508327 }],
  },
];

/** Normalise a name for comparison: lower case, single spaces. */
function norm(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function findBuildingById(id: string): Building | undefined {
  return BUILDINGS.find((b) => b.id === id);
}

/** Find a building by one of the names the timetable uses for it. */
export function findBuildingByAlias(alias: string): Building | undefined {
  const wanted = norm(alias);
  return BUILDINGS.find((b) => b.aliases.some((a) => norm(a) === wanted));
}
