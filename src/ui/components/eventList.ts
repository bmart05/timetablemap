// The day's events as a list of tappable rows, plus the day switcher above it.
import { formatUkTime, type EnrichedEvent } from '../../core';
import { dayLabel, eventName, shiftDay, whereText } from '../format';

/** The "‹ Today ›" header that moves between days. */
export function renderDayHeader(
  el: HTMLElement,
  dayKey: string,
  todayKey: string,
  onSetDay: (dayKey: string) => void,
): void {
  el.replaceChildren();
  const arrow = (label: string, text: string, days: number) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'day-arrow';
    button.setAttribute('aria-label', label);
    button.textContent = text;
    button.addEventListener('click', () => onSetDay(shiftDay(dayKey, days)));
    return button;
  };
  const title = document.createElement('h2');
  title.className = 'day-title';
  title.textContent = dayLabel(dayKey, todayKey);
  el.append(arrow('Previous day', '‹', -1), title, arrow('Next day', '›', 1));
}

export function renderEventList(
  el: HTMLElement,
  events: EnrichedEvent[],
  selectedId: string | undefined,
  onSelect: (uid: string) => void,
): void {
  el.replaceChildren();
  if (events.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'event-list__empty';
    empty.textContent = 'No events on this day';
    el.append(empty);
    return;
  }

  for (const event of events) {
    const item = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'event-row';
    if (event.uid === selectedId) button.setAttribute('aria-current', 'true');
    button.addEventListener('click', () => onSelect(event.uid));

    const time = document.createElement('span');
    time.className = 'event-row__time';
    time.textContent = `${formatUkTime(event.start)}–${formatUkTime(event.end)}`;

    const name = document.createElement('span');
    name.className = 'event-row__name';
    name.textContent = eventName(event);

    const detail = document.createElement('span');
    detail.className = 'event-row__detail';
    detail.textContent = `${event.sessionLabel} · ${whereText(event.rooms)}`;

    button.append(time, name, detail);
    item.append(button);
    el.append(item);
  }
}
