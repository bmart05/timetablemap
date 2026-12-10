// The [Day | Week | Month] switch above the timetable.
//
// Buttons with aria-pressed rather than ARIA tabs: they are simpler to get
// right, and a screen reader still announces which one is on.
import { RANGES, type Range } from '../range';

export function renderRangeTabs(el: HTMLElement, current: Range, onSetRange: (range: Range) => void): void {
  el.replaceChildren(
    ...RANGES.map(({ range, label }) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'range-tab';
      button.textContent = label;
      button.setAttribute('aria-pressed', String(range === current));
      button.addEventListener('click', () => onSetRange(range));
      return button;
    }),
  );
}
