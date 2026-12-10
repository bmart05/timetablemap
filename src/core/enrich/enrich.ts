// Combines the three decoders into one EnrichedEvent.
//
// Trust order, from most to least reliable:
//   1. DESCRIPTION fields (the university spells things out there)
//   2. our lookup tables in data/
//   3. SUMMARY parsing (compact codes, only source of slot/part/group)
//
// Nothing here throws on unexpected input. Anything we cannot decode ends up
// in `warnings`, so one odd event never breaks the whole timetable.
import type { EnrichedEvent, RawEvent, RoomRef, SessionType } from '../model';
import { findModuleName } from '../data/modules';
import { readDescription } from './description';
import { parseLocation } from './location';
import { parseSummary, type SummaryFacts } from './summary';

// Event types that are not expected to have a room.
const NO_ROOM_NEEDED: SessionType[] = ['online-lecture', 'async'];

export function enrichEvents(events: RawEvent[]): EnrichedEvent[] {
  return events.map(enrichEvent);
}

export function enrichEvent(raw: RawEvent): EnrichedEvent {
  const fromDescription = readDescription(raw.description);
  const fromSummary = parseSummary(raw.summary);
  const location = parseLocation(raw.location);
  const warnings = [...location.warnings];

  // --- Session type ---
  const sessionType = fromDescription.sessionType ?? fromSummary.sessionType ?? 'other';
  if (fromDescription.eventType && !fromDescription.sessionType) {
    warnings.push(`Unknown event type "${fromDescription.eventType}"`);
  }
  if (sessionType === 'other') {
    warnings.push(`Could not tell the session type of "${raw.summary}"`);
  }

  // --- Module ---
  let module: EnrichedEvent['module'];
  const code = fromDescription.unitCode ?? fromSummary.unitCode;
  if (code) {
    const name = fromDescription.moduleName ?? findModuleName(code);
    module = name ? { code, name } : { code };
    if (!name) warnings.push(`No module name for ${code}: add it to data/modules.ts`);
  } else if (sessionType !== 'booking') {
    warnings.push(`No module code in "${raw.summary}"`);
  }
  if (!fromSummary.recognised && sessionType !== 'booking') {
    warnings.push(`SUMMARY "${raw.summary}" does not match a known pattern`);
  }

  // --- Rooms and floors ---
  const rooms = location.rooms.map((room) =>
    // Directions only describe the floor reliably when there is one room.
    location.rooms.length === 1 ? applyDirectionsFloor(room, fromDescription.floor, warnings) : room,
  );
  if (rooms.length === 0 && !NO_ROOM_NEEDED.includes(sessionType)) {
    warnings.push('No location given');
  }
  for (const room of rooms) {
    if (room.roomId && !room.floor) warnings.push(`Floor unknown for ${room.displayName}`);
  }

  const weeks = fromDescription.weeks ?? fromSummary.weeks;
  return {
    uid: raw.uid,
    start: raw.start,
    end: raw.end,
    ...(module ? { module } : {}),
    sessionType,
    sessionLabel: sessionLabel(sessionType, fromSummary),
    ...(fromSummary.title ? { title: fromSummary.title } : {}),
    ...(fromSummary.group ? { group: fromSummary.group } : {}),
    ...(weeks ? { weeks } : {}),
    rooms,
    warnings,
  };
}

/**
 * Prefer the floor from the event's Directions sentence (trust order rule 1).
 * If it disagrees with our table, keep the Directions floor but warn, because
 * the table is probably out of date.
 */
function applyDirectionsFloor(
  room: RoomRef,
  directionsFloor: RoomRef['floor'],
  warnings: string[],
): RoomRef {
  if (!directionsFloor) return room;
  if (room.floor && room.floor.level !== directionsFloor.level) {
    warnings.push(
      `Directions put ${room.displayName} on "${directionsFloor.label}" but data/rooms.ts says "${room.floor.label}"`,
    );
  }
  return { ...room, floor: directionsFloor };
}

const TYPE_LABELS: Record<SessionType, string> = {
  'lecture': 'Lecture',
  'lab': 'Lab',
  'workshop': 'Workshop',
  'drop-in': 'Drop-in',
  'examples': 'Examples class',
  'tutorial': 'Tutorial',
  'advisement': 'Academic advisement',
  'exam': 'Exam',
  'test': 'Test',
  'online-lecture': 'Online lecture',
  'team-study': 'Team study',
  'async': 'Self-paced online',
  'poster': 'Poster session',
  'presentation': 'Presentations',
  'booking': 'Room booking',
  'other': 'Session',
};

/** e.g. "Lecture 1", "Lecture 1A" or "Lab 1 · drop-in". */
export function sessionLabel(type: SessionType, summary: SummaryFacts): string {
  let label = TYPE_LABELS[type];
  if (summary.slot) label += ` ${summary.slot}${summary.part ?? ''}`;
  // Don't repeat "drop-in" for something already labelled a drop-in.
  const modifiers = summary.modifiers
    .map((m) => m.toLowerCase())
    .filter((m) => !(type === 'drop-in' && m === 'drop-in'));
  if (modifiers.length > 0) label += ` · ${modifiers.join(' · ')}`;
  return label;
}
