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
