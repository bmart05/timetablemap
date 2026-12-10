// The timetable under the map: the header with ‹ › arrows, and the day
// view's list of events. The week and month views are in weekList.ts and
// monthGrid.ts; all three share eventRow() and renderRangeHeader().
import { formatUkTime, type EnrichedEvent } from '../../core';
import { eventName, whereText } from '../format';
import type { Range } from '../range';

/** Module code -> colour; see moduleColours.ts. */
export type ColourOf = (code: string | undefined) => string;

/** The "‹ Today ›" / "‹ This week ›" / "‹ December 2026 ›" header. */
export function renderRangeHeader(
  el: HTMLElement,
  range: Range,
  title: string,
  onStep: (step: -1 | 1) => void,
): void {
  el.replaceChildren();
  const arrow = (label: string, text: string, step: -1 | 1) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'day-arrow';
    button.setAttribute('aria-label', label);
    button.textContent = text;
    button.addEventListener('click', () => onStep(step));
    return button;
  };
  const heading = document.createElement('h2');
  heading.className = 'day-title';
  heading.textContent = title;
  el.append(arrow(`Previous ${range}`, '‹', -1), heading, arrow(`Next ${range}`, '›', 1));
}

/**
 * One tappable event. The module colour is passed to CSS as a custom
 * property (--module), which draws the bar on the row's left edge.
 * `compact` drops the session label, for the busier week view.
 */
export function eventRow(
  event: EnrichedEvent,
  selectedId: string | undefined,
  colourOf: ColourOf,
  onSelect: (uid: string) => void,
  compact = false,
): HTMLLIElement {
  const item = document.createElement('li');
  const button = document.createElement('button');
  button.type = 'button';
  button.className = compact ? 'event-row event-row--compact' : 'event-row';
  button.style.setProperty('--module', colourOf(event.module?.code));
  if (event.uid === selectedId) button.setAttribute('aria-current', 'true');
  button.addEventListener('click', () => onSelect(event.uid));

  const time = document.createElement('span');
  time.className = 'event-row__time';
  time.textContent = compact
    ? formatUkTime(event.start)
    : `${formatUkTime(event.start)}–${formatUkTime(event.end)}`;

  const name = document.createElement('span');
  name.className = 'event-row__name';
  name.textContent = eventName(event);

  const detail = document.createElement('span');
  detail.className = 'event-row__detail';
  detail.textContent = compact ? whereText(event.rooms) : `${event.sessionLabel} · ${whereText(event.rooms)}`;

  button.append(time, name, detail);
  item.append(button);
  return item;
}

/** The day view: that day's events, in order. */
export function renderEventList(
  el: HTMLElement,
  events: EnrichedEvent[],
  selectedId: string | undefined,
  colourOf: ColourOf,
  onSelect: (uid: string) => void,
): void {
  const list = document.createElement('ul');
  list.className = 'event-list';
  if (events.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'event-list__empty';
    empty.textContent = 'No events on this day';
    list.append(empty);
  }
  for (const event of events) list.append(eventRow(event, selectedId, colourOf, onSelect));
  el.replaceChildren(list);
}
