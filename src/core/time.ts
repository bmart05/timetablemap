// Display helpers for times.
//
// Inside the core every time is a Date, which is an instant (UTC under the
// hood). We only convert to UK local time at the moment we show it, using the
// built-in Intl API with the "Europe/London" zone. That handles the switch
// between GMT (winter) and BST (summer) for us, with no date library, and it
// gives the right answer whatever time zone the phone or server is set to.

const ukTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/London',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const ukDate = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/London',
  weekday: 'short',
  day: 'numeric',
  month: 'short',
});

/** 2026-09-29T09:00:00Z -> "10:00" (BST); 2026-12-10T16:00:00Z -> "16:00" (GMT). */
export function formatUkTime(date: Date): string {
  return ukTime.format(date);
}

/** 2026-09-29T09:00:00Z -> "Tue 29 Sept". */
export function formatUkDate(date: Date): string {
  return ukDate.format(date);
}

// en-CA happens to format dates as YYYY-MM-DD, which is exactly the key we
// want. Using the UK zone here (not the device's) means "today" is the UK day
// even on a phone or server set to another time zone.
const ukDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/London',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/**
 * The UK calendar day an instant falls on, as "YYYY-MM-DD".
 * 2026-09-30T23:30:00Z -> "2026-10-01" (00:30 BST); 2026-12-10T23:30:00Z -> "2026-12-10" (GMT).
 * Plain strings compare and sort correctly, so they make simple day keys.
 */
export function ukDayKey(date: Date): string {
  return ukDay.format(date);
}

// --- Calendar arithmetic on day keys ---
//
// A day key names a calendar day, not an instant, so moving between days,
// weeks and months is plain calendar maths. We do it on a Date set to noon
// UTC of that day and only read its UTC fields: then the clock change and
// the device's own time zone can never push us onto the wrong day.

/** Noon UTC on that day: safely inside the same UK day whatever the season. */
export function middayOf(dayKey: string): Date {
  return new Date(`${dayKey}T12:00:00Z`);
}

function keyOf(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Move a day key by whole days: shiftDay("2026-12-31", 1) -> "2027-01-01". */
export function shiftDay(dayKey: string, days: number): string {
  const date = middayOf(dayKey);
  date.setUTCDate(date.getUTCDate() + days);
  return keyOf(date);
}

/**
 * Move by whole months, keeping the day of the month where possible:
 * shiftMonth("2026-01-31", 1) -> "2026-02-28" (February has no 31st).
 */
export function shiftMonth(dayKey: string, months: number): string {
  const date = middayOf(dayKey);
  const day = date.getUTCDate();
  date.setUTCDate(1); // so that changing the month cannot overflow
  date.setUTCMonth(date.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(day, lastDay));
  return keyOf(date);
}

/** 0 = Monday ... 6 = Sunday (UK weeks start on Monday; getUTCDay starts on Sunday). */
function mondayIndex(dayKey: string): number {
  return (middayOf(dayKey).getUTCDay() + 6) % 7;
}

/** The 7 day keys, Monday to Sunday, of the week that contains dayKey. */
export function ukWeekKeys(dayKey: string): string[] {
  const monday = shiftDay(dayKey, -mondayIndex(dayKey));
  return Array.from({ length: 7 }, (_, i) => shiftDay(monday, i));
}

/**
 * The month containing dayKey as a calendar grid: whole Monday-to-Sunday
 * weeks, from the week of the 1st to the week of the last day. The first and
 * last weeks include days from the months either side, as on a wall calendar.
 */
export function ukMonthGrid(dayKey: string): string[][] {
  const first = `${dayKey.slice(0, 7)}-01`;
  const last = shiftDay(shiftMonth(first, 1), -1);
  const weeks: string[][] = [];
  for (let monday = ukWeekKeys(first)[0]!; monday <= last; monday = shiftDay(monday, 7)) {
    weeks.push(ukWeekKeys(monday));
  }
  return weeks;
}

/** Whether two day keys are in the same calendar month. */
export function sameMonth(a: string, b: string): boolean {
  return a.slice(0, 7) === b.slice(0, 7);
}
