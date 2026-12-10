// Placeholder UI (the map arrives in stage 4).
// It fetches the calendar through the dev server's /api/timetable proxy, runs
// it through the core parser and enricher, and lists today's events as text.
// The browser never sees the feed URL: only the server knows it.
import { enrichEvents, formatUkTime, parseCalendar } from './core';

async function main(): Promise<void> {
  const app = document.querySelector<HTMLElement>('#app');
  if (!app) return;

  const response = await fetch('/api/timetable');
  if (!response.ok) {
    app.textContent = `Could not load the timetable (${response.status}): ${await response.text()}`;
    return;
  }

  const events = enrichEvents(parseCalendar(await response.text()));
  const today = new Date().toDateString();
  const todays = events.filter((e) => e.start.toDateString() === today);

  app.innerHTML = '';
  const heading = document.createElement('h1');
  heading.textContent = `Today: ${todays.length} event(s) of ${events.length}`;
  app.append(heading);

  for (const event of todays) {
    const line = document.createElement('p');
    const where = event.rooms.map((r) => r.displayName).join(' + ') || 'no location';
    line.textContent = `${formatUkTime(event.start)}–${formatUkTime(event.end)} · ${
      event.module?.name ?? event.title ?? event.module?.code ?? 'Event'
    } · ${event.sessionLabel} · ${where}`;
    app.append(line);
  }
}

void main();
