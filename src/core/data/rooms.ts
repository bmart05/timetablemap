// Lookup table: room text in the timetable -> our room (building, floor, name).
//
// Every LOCATION value seen in the feed (Sep 2025 – May 2027) is listed here.
// Floors come from the "Directions" sentence the feed attaches to each event,
// e.g. "Simon Theatre E is located in the basement of the Simon building."
//
// The timetable spells some rooms in several ways ("Kilburn_1.8+1.10" and
// "Kilburn_1.8/1.10"). Rather than list every spelling, normaliseRoomText()
// ignores case, spaces and brackets and treats "/" like "+", so most
// variants match automatically. `aliases` lists the spellings actually seen,
// which also documents them for the reader.
import type { Floor } from '../model';

export interface Room {
  /** Our stable id, used later to find the traced floor-plan shape. */
  id: string;
  buildingId: string;
  /** Undefined when the feed never told us the floor. */
  floor?: Floor;
  displayName: string;
  /** Full LOCATION strings that mean this room. */
  aliases: string[];
}

// Shared floor values, so every room on the same floor uses the same label.
export const FLOORS = {
  basement: { level: -1, label: 'Basement' },
  ground: { level: 0, label: 'Ground floor' },
  // Kilburn has a "lower first floor" between ground and first. A
  // fractional level keeps floors sortable without a special case.
  lowerFirst: { level: 0.5, label: 'Lower first floor' },
  first: { level: 1, label: 'First floor' },
  second: { level: 2, label: 'Second floor' },
  third: { level: 3, label: 'Third floor' },
  fourth: { level: 4, label: 'Fourth floor' },
} satisfies Record<string, Floor>;

export const ROOMS: Room[] = [
  // --- Kilburn Building ---
  {
    id: 'kilburn-1.8+1.10',
    buildingId: 'kilburn',
    floor: FLOORS.first,
    displayName: 'Kilburn 1.8 + 1.10',
    aliases: ['Kilburn_1.8+1.10', 'Kilburn_1.8/1.10'],
  },
  {
    id: 'kilburn-tootill',
    buildingId: 'kilburn',
    floor: FLOORS.lowerFirst,
    displayName: 'Kilburn Tootill 0 + 1',
    aliases: ['Kilburn_Tootill (0 + 1)'],
  },
  {
    id: 'kilburn-collab',
    buildingId: 'kilburn',
    // Directions: "first floor (lower level)", i.e. the lower first floor.
    floor: FLOORS.lowerFirst,
    displayName: 'Kilburn Collab 1 + 2',
    aliases: ['Kilburn_Collab 1+2', 'Kilburn_Collab (1+2)'],
  },
  {
    id: 'kilburn-lf31',
    buildingId: 'kilburn',
    floor: FLOORS.lowerFirst,
    displayName: 'Kilburn LF31',
    aliases: ['Kilburn_LF31'],
  },
  {
    id: 'kilburn-2.7',
    buildingId: 'kilburn',
    floor: FLOORS.second,
    displayName: 'Kilburn 2.7',
    aliases: ['Kilburn_2.7'],
  },
  {
    id: 'kilburn-2.19',
    buildingId: 'kilburn',
    floor: FLOORS.second,
    displayName: 'Kilburn 2.19',
    aliases: ['Kilburn_2.19'],
  },
  {
    id: 'kilburn-2.25',
    buildingId: 'kilburn',
    floor: FLOORS.second,
    displayName: 'Kilburn 2.25 (A + B)',
    aliases: ['Kilburn_2.25 (A+B)'],
  },

  // --- IT Building ---
  // The timetable files this under Kilburn, but it is in the IT Building,
  // reached by the bridge from Kilburn's first floor.
  {
    id: 'it-407',
    buildingId: 'it-building',
    floor: FLOORS.fourth,
    displayName: 'IT Building 407',
    aliases: ['Kilburn_IT407'],
  },

  // --- Nancy Rothwell Building (MECD) ---
  // Room codes start with "2A" but Directions puts the two lecture theatres on
  // the first floor. We follow Directions, the university's own wording.
  {
    id: 'nancy-rothwell-theatre-a',
    buildingId: 'nancy-rothwell',
    floor: FLOORS.first,
    displayName: 'Nancy Rothwell Lecture Theatre A (2A.040)',
    aliases: ['Nancy Rothwell_Lecture ThA (2A.040)', 'Nancy Rothwell_LECTURE ThA (2A.040)'],
  },
  {
    id: 'nancy-rothwell-theatre-b',
    buildingId: 'nancy-rothwell',
    floor: FLOORS.first,
    displayName: 'Nancy Rothwell Lecture Theatre B (2A.041)',
    aliases: ['Nancy Rothwell_Lecture ThB (2A.041)'],
  },
  {
    id: 'nancy-rothwell-2A.012',
    buildingId: 'nancy-rothwell',
    floor: FLOORS.second,
    displayName: 'Nancy Rothwell 2A.012',
    aliases: ['Nancy Rothwell_2A.012 M&T'],
  },
  {
    id: 'nancy-rothwell-2A.013',
    buildingId: 'nancy-rothwell',
    floor: FLOORS.second,
    displayName: 'Nancy Rothwell 2A.013',
    aliases: ['Nancy Rothwell_2A.013 M&T'],
  },
  {
    id: 'nancy-rothwell-2A.014',
    buildingId: 'nancy-rothwell',
    floor: FLOORS.second,
    displayName: 'Nancy Rothwell 2A.014',
    aliases: ['Nancy Rothwell_2A.014 M&T'],
  },
  {
    id: 'nancy-rothwell-3A.082',
    buildingId: 'nancy-rothwell',
    // Only seen in a room booking, which has no Directions; the floor is
    // taken from the room code (3A = third floor).
    floor: FLOORS.third,
    displayName: 'Nancy Rothwell 3A.082',
    aliases: ['Nancy Rothwell_3A.082 M&T'],
  },
  {
    id: 'nancy-rothwell-event-space',
    buildingId: 'nancy-rothwell',
    floor: FLOORS.ground,
    displayName: 'Nancy Rothwell Event Space',
    aliases: ['Nancy Rothwell_EVENT SPACE COMBINED'],
  },
  {
    id: 'nancy-rothwell-cl-4-5',
    buildingId: 'nancy-rothwell',
    // Exam venue with no Directions: floor unknown.
    displayName: 'Nancy Rothwell CL 4 & 5',
    aliases: ['Nancy Rothwell CL 4 & 5'],
  },

  // --- Engineering Building B ---
  {
    id: 'engineering-b-2B.025',
    buildingId: 'engineering-b',
    floor: FLOORS.second,
    displayName: 'Engineering Building B 2B.025',
    aliases: ['Engineering B_2B.025 M&T'],
  },

  // --- Simon Building ---
  {
    id: 'simon-theatre-b',
    buildingId: 'simon',
    floor: FLOORS.ground,
    displayName: 'Simon Theatre B',
    aliases: ['Simon_TH B'],
  },
  {
    id: 'simon-theatre-c',
    buildingId: 'simon',
    floor: FLOORS.ground,
    displayName: 'Simon Theatre C',
    aliases: ['Simon_TH C'],
  },
  {
    id: 'simon-theatre-d',
    buildingId: 'simon',
    floor: FLOORS.basement,
    displayName: 'Simon Theatre D',
    aliases: ['Simon_TH D'],
  },
  {
    id: 'simon-theatre-e',
    buildingId: 'simon',
    floor: FLOORS.basement,
    displayName: 'Simon Theatre E',
    aliases: ['Simon_TH E'],
  },

  // --- Other teaching buildings ---
  {
    id: 'roscoe-theatre-a',
    buildingId: 'roscoe',
    floor: FLOORS.ground,
    displayName: 'Roscoe Theatre A',
    aliases: ['Roscoe_TH A'],
  },
  {
    id: 'crawford-house-theatre-1',
    buildingId: 'crawford-house',
    floor: FLOORS.ground,
    displayName: 'Crawford House Theatre 1',
    aliases: ['Crawford House_TH 1'],
  },
  {
    id: 'university-place-theatre-a',
    buildingId: 'university-place',
    floor: FLOORS.third,
    displayName: 'University Place Theatre A',
    aliases: ['Uni Place_TH A'],
  },
  {
    id: 'university-place-theatre-b',
    buildingId: 'university-place',
    floor: FLOORS.first,
    displayName: 'University Place Theatre B',
    aliases: ['Uni Place_TH B'],
  },
  {
    id: 'stopford-theatre-1',
    buildingId: 'stopford',
    floor: FLOORS.first,
    displayName: 'Stopford Theatre 1',
    aliases: ['Stopford_TH 1'],
  },

  // --- Exam venues (no "_" in the timetable text, no Directions) ---
  {
    id: 'academy-1',
    buildingId: 'manchester-academy',
    displayName: 'Manchester Academy 1',
    aliases: ['Academy 1'],
  },
  {
    id: 'sugden-sports-centre',
    buildingId: 'sugden',
    displayName: 'Sugden Sports Centre',
    aliases: ['Sugden Sports Centre'],
  },
];

/**
 * Turn room text into a comparison key, so that spelling variants match:
 * "Kilburn_Collab (1+2)" and "kilburn_collab 1+2" both become
 * "kilburn_collab1+2", and "1.8/1.10" becomes "1.8+1.10".
 */
export function normaliseRoomText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\s()]/g, '')
    .replace(/\//g, '+');
}

// Built once: normalised alias -> room. A Map gives fast, exact lookups.
const roomsByAlias = new Map<string, Room>();
for (const room of ROOMS) {
  for (const alias of room.aliases) {
    roomsByAlias.set(normaliseRoomText(alias), room);
  }
}

/** Find a room from one LOCATION entry, e.g. "Simon_TH B". */
export function findRoom(locationText: string): Room | undefined {
  return roomsByAlias.get(normaliseRoomText(locationText));
}
