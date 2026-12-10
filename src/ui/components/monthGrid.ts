// The month view: a wall-calendar grid, Monday to Sunday. Each day shows its
// number and a coloured dot per event (module colours, at most four, then
// "+n"). Tapping a day opens it in the day view.
//
// It is a real <table>, so a screen reader can announce the weekday column
// as you move through the days; each day's button also has a full label
// such as "Mon 14 Dec, 3 events".
import { eventsOnDay, formatUkDate, middayOf, sameMonth, type EnrichedEvent } from '../../core';
import type { ColourOf } from './eventList';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
/** Dots shown per day before switching to "+n". */
export const MAX_DOTS = 4;

/** "3 events", "1 event", "no events". */
export function eventCount(n: number): string {
  if (n === 0) return 'no events';
  return n === 1 ? '1 event' : `${n} events`;
}

export function renderMonthGrid(
  el: HTMLElement,
  grid: readonly (readonly string[])[],
  dayKey: string,
  events: EnrichedEvent[],
  todayKey: string,
  colourOf: ColourOf,
  onOpenDay: (dayKey: string) => void,
): void {
  const table = document.createElement('table');
  table.className = 'month-grid';
  const head = table.createTHead().insertRow();
  for (const name of WEEKDAYS) {
    const th = document.createElement('th');
    th.scope = 'col';
    th.textContent = name;
    head.append(th);
  }

  const body = table.createTBody();
  for (const week of grid) {
    const row = body.insertRow();
    for (const key of week) {
      const cell = row.insertCell();
      const dayEvents = eventsOnDay(events, key);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'month-day';
      if (!sameMonth(key, dayKey)) button.classList.add('month-day--outside');
      if (key === todayKey) {
        button.classList.add('month-day--today');
        button.setAttribute('aria-current', 'date');
      }
      button.setAttribute('aria-label', `${formatUkDate(middayOf(key))}, ${eventCount(dayEvents.length)}`);
      button.addEventListener('click', () => onOpenDay(key));

      const number = document.createElement('span');
      number.className = 'month-day__number';
      number.textContent = String(Number(key.slice(8)));

      // The dots repeat what the label already says, so hide them from
      // screen readers.
      const dots = document.createElement('span');
      dots.className = 'month-day__dots';
      dots.setAttribute('aria-hidden', 'true');
      for (const event of dayEvents.slice(0, MAX_DOTS)) {
        const dot = document.createElement('span');
        dot.className = 'month-day__dot';
        dot.style.setProperty('--module', colourOf(event.module?.code));
        dots.append(dot);
      }
      if (dayEvents.length > MAX_DOTS) {
        const more = document.createElement('span');
        more.className = 'month-day__more';
        more.textContent = `+${dayEvents.length - MAX_DOTS}`;
        dots.append(more);
      }

      button.append(number, dots);
      cell.append(button);
    }
  }
  el.replaceChildren(table);
}
