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
