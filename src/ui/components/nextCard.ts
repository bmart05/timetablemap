// The "next" card: the one thing you most need to know at a glance.
//
// Like every component here, it only ever writes event data with
// textContent, never innerHTML, so text from the feed can never be run as
// HTML (an injection risk if the feed ever contained "<script>").
import { formatUkDate, formatUkTime, shiftDay, ukDayKey, type EnrichedEvent } from '../../core';
import { eventName, whereText } from '../format';

const ukWeekday = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', weekday: 'short' });

/**
 * When a later event starts, as short as it can be while staying clear:
 * "Tomorrow 09:00" -> "Fri 09:00" (within the next week) -> "Mon 4 Jan 09:00".
 */
export function laterWhen(start: Date, now: Date): string {
  const todayKey = ukDayKey(now);
  const dayKey = ukDayKey(start);
  const time = formatUkTime(start);
  if (dayKey === shiftDay(todayKey, 1)) return `Tomorrow ${time}`;
  if (dayKey < shiftDay(todayKey, 7)) return `${ukWeekday.format(start)} ${time}`;
  return `${formatUkDate(start)} ${time}`;
}

/** What the card is about. */
export interface NextCardInput {
  /** The next event today (in progress or yet to start), if any. */
  today?: EnrichedEvent;
  /** When nothing is left today: the first event after today, if any. */
  later?: EnrichedEvent;
  /** Whether today had any events at all ("Done for today" vs "Nothing today"). */
  hadEventsToday: boolean;
  now: Date;
}

/**
 * The card's text, separated from the DOM so it can be tested.
 * "Next: 10:00 · Software Engineering 1 · Simon · Ground floor · Theatre B",
 * "Now: ..." while it is on. When today is over:
 * "Done for today · next: Fri 09:00 Software Engineering 1"
 * ("Nothing today · next: ..." on a day with no events).
 */
export function nextCardText({ today, later, hadEventsToday, now }: NextCardInput): string {
  if (today) {
    const ongoing = today.start.getTime() <= now.getTime();
    return `${ongoing ? 'Now' : 'Next'}: ${formatUkTime(today.start)} · ${eventName(today)} · ${whereText(today.rooms)}`;
  }
  const lead = hadEventsToday ? 'Done for today' : 'Nothing today';
  if (!later) return lead;
  return `${lead} · next: ${laterWhen(later.start, now)} ${eventName(later)}`;
}

/**
 * @param onShow called with the event to show when the card is tapped.
 */
export function renderNextCard(el: HTMLElement, input: NextCardInput, onShow: (event: EnrichedEvent) => void): void {
  el.replaceChildren();
  const text = nextCardText(input);
  const event = input.today ?? input.later;
  // A button, so it is reachable by keyboard and screen readers, and tapping
  // it shows the event on the map (for a later event, on its own day).
  const button = document.createElement('button');
  button.type = 'button';
  button.className = input.today ? 'next-card' : 'next-card next-card--done';
  button.textContent = text;
  if (event) button.addEventListener('click', () => onShow(event));
  else button.disabled = true;
  el.append(button);
}
