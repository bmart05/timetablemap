// The data model shared by every part of the app.
//
// There are two levels on purpose:
// - RawEvent is a faithful copy of what the .ics file says, with no
//   interpretation. If enrichment gets something wrong, we can always look at
//   the RawEvent to see what the university actually sent.
// - EnrichedEvent is our interpretation: module, session type, rooms with
//   building and floor. Anything we could not work out is left undefined and
//   explained in `warnings`, rather than throwing an error.
//
// All times are JavaScript Dates (which are instants in UTC). Converting to
// UK local time is only done when displaying, see time.ts.

/** One VEVENT, as close to the source as possible. */
export interface RawEvent {
  uid: string;
  summary: string;
  /** The LOCATION property, unescaped. Missing for online/asynchronous events. */
  location?: string;
  /**
   * The DESCRIPTION property split into its "Key: value" lines,
   * e.g. { "Event type": "LECTURE", "Unit Code": "COMP23311", ... }.
   * Values are unescaped and trimmed (the feed ends many values with a tab).
   */
  description: Record<string, string>;
  start: Date;
  end: Date;
}

export type SessionType =
  | 'lecture'
  | 'lab'
  | 'workshop'
  | 'drop-in'
  | 'examples'
  | 'tutorial'
  | 'advisement'
  | 'exam'
  | 'test'
  | 'online-lecture'
  | 'team-study'
  | 'async'
  | 'poster'
  | 'presentation'
  | 'booking'
  | 'other';

/** One OpenStreetMap object, e.g. { type: 'way', id: 75361245 }. */
export interface OsmRef {
  type: 'way' | 'relation';
  id: number;
}

export interface Building {
  /** Our own stable id, e.g. "kilburn". */
  id: string;
  /** Full name for display, e.g. "Kilburn Building". */
  name: string;
  /** Names the timetable uses before the "_" in LOCATION, e.g. "Uni Place". */
  aliases: string[];
  lat: number;
  lng: number;
  /**
   * The building's outline in OpenStreetMap. A list, because OSM sometimes
   * maps one building as several parts (University Place is a block plus a
   * round drum); fetch-buildings.ts merges the parts into one map shape.
   */
  osm?: OsmRef[];
}

export interface Floor {
  /**
   * Numeric level so floors sort naturally: -1 basement, 0 ground, 1 first...
   * Kilburn's "lower first floor" sits between ground and first, so it is 0.5.
   */
  level: number;
  /** Human label, e.g. "Lower first floor". */
  label: string;
}

/** One room an event takes place in (an event can have 0, 1 or 2). */
export interface RoomRef {
  /** The room text exactly as it appeared in LOCATION. */
  raw: string;
  /** Our room id from data/rooms.ts, if we recognised the room. */
  roomId?: string;
  building?: Building;
  floor?: Floor;
  /** Friendly name, e.g. "Simon Theatre B". Falls back to `raw`. */
  displayName: string;
  /** Whether a traced floor plan exists for this room (stage 4+). */
  hasFloorPlan: boolean;
}

export interface EnrichedEvent {
  uid: string;
  start: Date;
  end: Date;
  /** Missing only for events that are not about a module, e.g. a room booking. */
  module?: { code: string; name?: string };
  sessionType: SessionType;
  /** Human label, e.g. "Lecture 1", "Lecture 1A" or "Lab 2 · drop-in". */
  sessionLabel: string;
  /** Free-text title some events carry, e.g. "Welcome to Department". */
  title?: string;
  /** Your teaching group, e.g. "02", "Z03" or "1C". */
  group?: string;
  /** University teaching weeks, as the feed writes them, e.g. "2-6, 8-13". */
  weeks?: string;
  rooms: RoomRef[];
  /** Things we could not decode. Empty when everything was understood. */
  warnings: string[];
}
