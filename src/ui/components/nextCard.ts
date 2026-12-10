// The "next" card: the one thing you most need to know at a glance.
//
// Like every component here, it only ever writes event data with
// textContent, never innerHTML, so text from the feed can never be run as
// HTML (an injection risk if the feed ever contained "<script>").
import { formatUkTime, type EnrichedEvent } from '../../core';
import { eventName, whereText } from '../format';

/**
 * The card's text, separated from the DOM so it can be tested.
 * "Next: 10:00 · Software Engineering 1 · Simon · Ground floor · Theatre B",
 * "Now: ..." while it is on, or "Nothing else today".
 */
export function nextCardText(event: EnrichedEvent | undefined, now: Date): string {
  if (!event) return 'Nothing else today';
  const ongoing = event.start.getTime() <= now.getTime();
  return `${ongoing ? 'Now' : 'Next'}: ${formatUkTime(event.start)} · ${eventName(event)} · ${whereText(event.rooms)}`;
}

export function renderNextCard(
  el: HTMLElement,
  event: EnrichedEvent | undefined,
  now: Date,
  onSelect: (uid: string) => void,
): void {
  el.replaceChildren();
  const text = nextCardText(event, now);
  if (!event) {
    const p = document.createElement('p');
    p.className = 'next-card next-card--empty';
    p.textContent = text;
    el.append(p);
    return;
  }
  // A button, so it is reachable by keyboard and screen readers, and tapping
  // it shows the event on the map.
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'next-card';
  button.textContent = text;
  button.addEventListener('click', () => onSelect(event.uid));
  el.append(button);
}
