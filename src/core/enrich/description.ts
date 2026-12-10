// Reads the useful facts out of a DESCRIPTION's "Key: value" fields.
//
// DESCRIPTION is the most trustworthy part of an event: it spells out the
// event type, unit code, module name and week numbers that SUMMARY only
// hints at. So enrichment reads it first, and falls back to the lookup tables
// and to SUMMARY parsing only when a field is missing.
import type { Floor, SessionType } from '../model';
import { FLOORS } from '../data/rooms';

export interface DescriptionFacts {
  sessionType?: SessionType;
  /** The "Event type" text, kept so we can warn about unknown types. */
  eventType?: string;
  unitCode?: string;
  moduleName?: string;
  weeks?: string;
  /** Floor described by the "Directions" sentence, if there is one sentence. */
  floor?: Floor;
}

// "Event type" values seen in the feed, mapped to our SessionType.
const EVENT_TYPES: Record<string, SessionType> = {
  'LECTURE': 'lecture',
  'LABORATORY': 'lab',
  'WORKSHOP': 'workshop',
  'DROP-IN': 'drop-in',
  'EXAMPLES': 'examples',
  'TUTORIAL': 'tutorial',
  'ACADEMIC ADVISEMENT': 'advisement',
  'EXAMINATION': 'exam',
  'TEST': 'test',
  'ONLINE LECTURE': 'online-lecture',
  'TEAM STUDY': 'team-study',
  'ASYNCHRONOUS': 'async',
  'POSTER SESSION': 'poster',
  'PRESENTATIONS': 'presentation',
  'BOOKING_ACCEPTED': 'booking',
};

/** Map a session type word ("LECTURE", "Examination"...) to a SessionType. */
export function toSessionType(text: string): SessionType | undefined {
  return EVENT_TYPES[text.trim().toUpperCase()];
}

export function readDescription(fields: Record<string, string>): DescriptionFacts {
  const facts: DescriptionFacts = {};

  const eventType = fields['Event type'];
  if (eventType) {
    facts.eventType = eventType;
    const sessionType = toSessionType(eventType);
    if (sessionType) facts.sessionType = sessionType;
  }

  if (fields['Unit Code']) facts.unitCode = fields['Unit Code'];
  if (fields['Description']) facts.moduleName = cleanText(fields['Description']);
  if (fields['Weeks']) facts.weeks = fields['Weeks'];

  const directions = fields['Directions'];
  if (directions) {
    const floor = floorFromDirections(directions);
    if (floor) facts.floor = floor;
  }
  return facts;
}

/**
 * Tidy text from the feed: the "¿" is a dash that was broken by a character
 * encoding mix-up somewhere upstream, and some names contain double spaces
 * or " - " separators ("Computer Science -  Welcome Week").
 */
export function cleanText(text: string): string {
  return text.replace(/¿/g, '–').replace(/\s+/g, ' ').trim();
}

/**
 * Work out the floor from a Directions sentence such as
 * "Simon Theatre E is located in the basement of the Simon building."
 *
 * Returns undefined when the sentence names no floor, or when it describes
 * more than one room (two-room events join their sentences with ", ", and
 * then we cannot tell which floor belongs to which room).
 */
export function floorFromDirections(directions: string): Floor | undefined {
  const sentences = directions.match(/is located/g) ?? [];
  if (sentences.length !== 1) return undefined;

  const text = directions.toLowerCase();
  // Order matters: check "lower first" before "first".
  if (text.includes('basement')) return FLOORS.basement;
  if (text.includes('lower first') || text.includes('first floor (lower level)')) {
    return FLOORS.lowerFirst;
  }
  if (text.includes('ground floor')) return FLOORS.ground;
  if (text.includes('first floor')) return FLOORS.first;
  if (text.includes('second floor')) return FLOORS.second;
  if (text.includes('third floor')) return FLOORS.third;

  const level = text.match(/\blevel (\d+)/);
  if (level?.[1]) return floorFromNumber(Number(level[1]));
  return undefined;
}

function floorFromNumber(level: number): Floor {
  const known = Object.values(FLOORS).find((floor) => floor.level === level);
  return known ?? { level, label: `Level ${level}` };
}
