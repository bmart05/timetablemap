// Public API of the core module: the only file other code should import from.
//
// The core turns .ics text into decoded events and knows nothing about the
// browser, Leaflet or Node, so the same code can run in the web app, in the
// dev server, or later in an MCP server. Typical use:
//
//   const events = enrichEvents(parseCalendar(icsText));
//   events[0].module?.name   // "Software Engineering 1"
//   events[0].rooms[0].floor // { level: 0, label: "Ground floor" }
export type { Building, EnrichedEvent, Floor, OsmRef, RawEvent, RoomRef, SessionType } from './model';
export { parseCalendar } from './ics/parse';
export { enrichEvent, enrichEvents } from './enrich/enrich';
export {
  formatUkDate,
  formatUkTime,
  middayOf,
  sameMonth,
  shiftDay,
  shiftMonth,
  ukDayKey,
  ukMonthGrid,
  ukWeekKeys,
} from './time';
export { buildingsInUse, eventsInRange, eventsOnDay, nextEvent } from './schedule';
export { BUILDINGS } from './data/buildings';
