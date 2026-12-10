// Turns .ics text into RawEvent objects.
//
// The iCalendar format itself (folded lines, "\," escapes, dates and time
// zones) is handled by the ical.js library: it is a well-specified standard
// with many edge cases, so we let a maintained library deal with it. Our own
// code starts once we have plain strings, and only does one extra thing here:
// splitting DESCRIPTION into its "Key: value" lines.
import ICAL from 'ical.js';
import type { RawEvent } from '../model';

export function parseCalendar(icsText: string): RawEvent[] {
  const calendar = new ICAL.Component(ICAL.parse(icsText));

  // The feed declares a "GMT Standard Time" zone. Our events all use UTC
  // ("...Z") times, but registering the calendar's zones means any event that
  // does refer to one is still converted correctly instead of being treated
  // as a "floating" local time.
  for (const zone of calendar.getAllSubcomponents('vtimezone')) {
    ICAL.TimezoneService.register(zone);
  }

  return calendar.getAllSubcomponents('vevent').map((vevent) => {
    const event = new ICAL.Event(vevent);
    const location = event.location?.trim();
    return {
      uid: event.uid,
      summary: event.summary?.trim() ?? '',
      ...(location ? { location } : {}),
      description: splitDescription(event.description ?? ''),
      start: event.startDate.toJSDate(),
      end: event.endDate.toJSDate(),
    };
  });
}

/**
 * Split a DESCRIPTION into its "Key: value" lines.
 *
 *   "Event type: LECTURE\nUnit Code: COMP23311\t" ->
 *   { "Event type": "LECTURE", "Unit Code": "COMP23311" }
 *
 * Only the first ": " on a line separates key from value, because values can
 * contain colons too (e.g. "Notes: Location: Nancy Rothwell..."). A line
 * without ": " is treated as a continuation of the previous value.
 */
export function splitDescription(description: string): Record<string, string> {
  const fields: Record<string, string> = {};
  let lastKey: string | undefined;

  for (const line of description.split('\n')) {
    if (line.trim() === '') continue;
    const separator = line.indexOf(': ');
    if (separator > 0) {
      lastKey = line.slice(0, separator).trim();
      fields[lastKey] = line.slice(separator + 2).trim();
    } else if (lastKey !== undefined) {
      fields[lastKey] = `${fields[lastKey]} ${line.trim()}`;
    }
  }
  return fields;
}
