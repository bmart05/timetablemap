// Day, week and month views: which days each one covers, how the ‹ › arrows
// move, and the title between the arrows.
//
// Pure functions of a day key, so they are easy to test. The calendar maths
// itself (weeks start on Monday, month grids) lives in the core's time.ts.
import { formatUkDate, middayOf, shiftDay, shiftMonth, ukMonthGrid, ukWeekKeys } from '../core';
import { dayLabel } from './format';

export type Range = 'day' | 'week' | 'month';

export const RANGES: readonly { range: Range; label: string }[] = [
  { range: 'day', label: 'Day' },
  { range: 'week', label: 'Week' },
  { range: 'month', label: 'Month' },
];

/**
 * The days the view shows events for. For the month view that is only the
 * days of the month itself, not the greyed-out days of the weeks either side,
 * so the map highlights this month's buildings only.
 */
export function rangeDays(range: Range, dayKey: string): string[] {
  if (range === 'day') return [dayKey];
  if (range === 'week') return ukWeekKeys(dayKey);
  return ukMonthGrid(dayKey).flat().filter((key) => key.slice(0, 7) === dayKey.slice(0, 7));
}

/** Where the ‹ (-1) and › (+1) arrows go: one day, week or month along. */
export function stepRange(range: Range, dayKey: string, step: number): string {
  if (range === 'day') return shiftDay(dayKey, step);
  if (range === 'week') return shiftDay(dayKey, 7 * step);
  return shiftMonth(dayKey, step);
}

const monthTitle = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', month: 'long', year: 'numeric' });
const dayMonth = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short' });

/**
 * The title between the arrows:
 * day   -> "Today", "Tomorrow", "Mon 14 Dec"
 * week  -> "This week", "Next week", "Last week", "14 – 20 Dec"
 * month -> "December 2026"
 */
export function rangeTitle(range: Range, dayKey: string, todayKey: string): string {
  if (range === 'day') return dayLabel(dayKey, todayKey);
  if (range === 'month') return monthTitle.format(middayOf(dayKey));

  const [monday] = ukWeekKeys(dayKey);
  const [thisMonday] = ukWeekKeys(todayKey);
  if (monday === thisMonday) return 'This week';
  if (monday === shiftDay(thisMonday!, 7)) return 'Next week';
  if (monday === shiftDay(thisMonday!, -7)) return 'Last week';
  const sunday = shiftDay(monday!, 6);
  return `${dayMonth.format(middayOf(monday!))} – ${dayMonth.format(middayOf(sunday))}`;
}

/** A day header in the week list: "Mon 14 Dec", with "Today" in front for today. */
export function weekDayTitle(dayKey: string, todayKey: string): string {
  const date = formatUkDate(middayOf(dayKey));
  return dayKey === todayKey ? `Today · ${date}` : date;
}
