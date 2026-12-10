// Loads the timetable in the browser.
//
// The dev server's /api/timetable route fetches the real feed on the server
// side (see server/devApi.ts), so the secret URL never reaches the browser.
// Here we only turn the .ics text into enriched events with the core.
import { enrichEvents, parseCalendar, type EnrichedEvent } from '../core';

export async function loadEvents(): Promise<EnrichedEvent[]> {
  let response: Response;
  try {
    response = await fetch('/api/timetable');
  } catch {
    throw new Error('Could not reach the app server. Is `npm run dev` still running?');
  }
  if (!response.ok) {
    // The server's messages are written by hand and never contain the URL.
    const detail = (await response.text()).trim();
    throw new Error(`Could not load your timetable (${response.status})${detail ? `: ${detail}` : ''}`);
  }
  return enrichEvents(parseCalendar(await response.text()));
}
