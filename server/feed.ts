// Server-side only: downloads the private timetable feed.
//
// The feed URL contains a secret token, so it must never reach the browser.
// The browser asks our own dev server for /api/timetable, and this code makes
// the real request. Every error message here is written by hand and never
// includes the URL (or the underlying error, which might quote it).

export class FeedError extends Error {
  constructor(
    message: string,
    /** HTTP status to send back to the browser. */
    readonly status: number,
  ) {
    super(message);
    this.name = 'FeedError';
  }
}

/** Fetch the .ics text. `feedUrl` comes from TIMETABLE_ICS_URL in .env. */
export async function fetchFeed(feedUrl: string | undefined): Promise<string> {
  if (!feedUrl) {
    throw new FeedError('TIMETABLE_ICS_URL is not set: copy .env.example to .env and fill it in', 500);
  }

  // Calendar apps often share "webcal://" links; that is just HTTPS.
  const url = feedUrl.trim().replace(/^webcal:\/\//i, 'https://');
  if (!/^https:\/\//i.test(url)) {
    throw new FeedError('TIMETABLE_ICS_URL must be an https:// or webcal:// link', 500);
  }

  let response: Response;
  try {
    response = await fetch(url, {
      // Node's fetch sends "Accept-Language: *" by default, and the
      // university's timetable server answers that with HTTP 500 (found by
      // testing: curl works, Node did not). A real language fixes it.
      headers: { 'Accept-Language': 'en-GB', 'Accept': 'text/calendar, */*' },
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    // Deliberately drop the original error: its message can contain the URL.
    throw new FeedError('Could not reach the timetable feed (network error or timeout)', 502);
  }
  if (!response.ok) {
    throw new FeedError(`The timetable feed answered with HTTP ${response.status}`, 502);
  }

  const text = await response.text();
  if (!text.includes('BEGIN:VCALENDAR')) {
    throw new FeedError('The timetable feed did not return a calendar', 502);
  }
  return text;
}
