// The week view: the whole week as one list, grouped under day headers.
//
// This combines both ideas from Ben's feedback: you see every event of the
// week at once (colour-coded by module), and tapping a day's header opens
// that day in the day view. Tapping an event shows it on the map, as in the
// day view.
import { eventsOnDay, type EnrichedEvent } from '../../core';
import { weekDayTitle } from '../range';
import { eventRow, type ColourOf } from './eventList';

export function renderWeekList(
  el: HTMLElement,
  weekKeys: readonly string[],
  events: EnrichedEvent[],
  todayKey: string,
  selectedId: string | undefined,
  colourOf: ColourOf,
  onSelect: (uid: string) => void,
  onOpenDay: (dayKey: string) => void,
): void {
  const list = document.createElement('ul');
  list.className = 'event-list week-list';
  for (const dayKey of weekKeys) {
    const dayEvents = eventsOnDay(events, dayKey);

    const header = document.createElement('li');
    header.className = 'week-day';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'week-day__button';
    if (dayKey === todayKey) button.classList.add('week-day__button--today');
    const title = weekDayTitle(dayKey, todayKey);
    button.textContent = dayEvents.length === 0 ? `${title} · no events` : title;
    button.setAttribute('aria-label', `Open ${title} in the day view`);
    button.addEventListener('click', () => onOpenDay(dayKey));
    header.append(button);
    list.append(header);

    for (const event of dayEvents) list.append(eventRow(event, selectedId, colourOf, onSelect, true));
  }
  el.replaceChildren(list);
}
