// Questions the UI asks about a list of enriched events: "what is on today?",
// "what is next?" and "which buildings should be highlighted?".
//
// They live in the core, not the UI, because they are plain logic about
// events with no DOM involved, so they are easy to test and can be reused
// (for example by an MCP server answering "where is my next lecture?").
// `now` is always passed in rather than read from the clock inside, so tests
// can pick any moment and get the same answer every time.
import type { EnrichedEvent } from './model';
import { ukDayKey } from './time';

/** Sort by start time, then end time, without changing the input array. */
function byStart(events: EnrichedEvent[]): EnrichedEvent[] {
  return [...events].sort(
    (a, b) => a.start.getTime() - b.start.getTime() || a.end.getTime() - b.end.getTime(),
  );
}

/**
 * Events that start on the given UK day ("YYYY-MM-DD", see ukDayKey), sorted
 * by start time. An event is listed on the day it starts.
 */
export function eventsOnDay(events: EnrichedEvent[], dayKey: string): EnrichedEvent[] {
  return byStart(events.filter((event) => ukDayKey(event.start) === dayKey));
}

/**
 * Events that start on any of the given UK days, sorted by start time.
 * Used by the week and month views: pass ukWeekKeys(...) or the flattened
 * ukMonthGrid(...).
 */
export function eventsInRange(events: EnrichedEvent[], dayKeys: readonly string[]): EnrichedEvent[] {
  const days = new Set(dayKeys);
  return byStart(events.filter((event) => days.has(ukDayKey(event.start))));
}

/**
 * The event to show on the "next" card: the earliest-starting event that has
 * not finished yet. An event in progress counts, because if you are late for
 * it, it is still the one you need to find.
 *
 * Room bookings are included on purpose: if you booked a room, you still
 * need to get there. The UI can filter `sessionType === 'booking'` out before
 * calling this if it ever wants "next lecture" only.
 */
export function nextEvent(events: EnrichedEvent[], now: Date): EnrichedEvent | undefined {
  return byStart(events).find((event) => event.end.getTime() > now.getTime());
}

/**
 * Ids of every building the events take place in (a two-room event can add
 * more than one). Rooms whose building we could not recognise are skipped.
 */
export function buildingsInUse(events: EnrichedEvent[]): Set<string> {
  const ids = new Set<string>();
  for (const event of events) {
    for (const room of event.rooms) {
      if (room.building) ids.add(room.building.id);
    }
  }
  return ids;
}
