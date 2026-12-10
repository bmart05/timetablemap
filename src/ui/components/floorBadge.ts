// The badge shown while zoomed in on an event: which building, floor and
// room to head for, with a back button to the campus view.
import type { RoomRef } from '../../core';
import { whereText } from '../format';

/** "← Kilburn · Second floor · 2.19"; two rooms are both shown. */
export function floorBadgeText(rooms: readonly RoomRef[]): string {
  return `← ${whereText(rooms)}`;
}

/**
 * @param rooms the selected event's rooms, or undefined to hide the badge.
 */
export function renderFloorBadge(
  el: HTMLElement,
  rooms: readonly RoomRef[] | undefined,
  onBack: () => void,
): void {
  el.replaceChildren();
  el.hidden = rooms === undefined;
  if (!rooms) return;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'floor-badge';
  button.setAttribute('aria-label', `Back to campus. ${whereText(rooms)}`);
  button.textContent = floorBadgeText(rooms);
  button.addEventListener('click', onBack);
  el.append(button);
}
