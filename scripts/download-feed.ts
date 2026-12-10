// npm run download-feed
//
// Saves your real timetable to data/raw/feed.ics (gitignored), for the
// whole-feed test and for `npm run make-fixture`. It reuses server/feed.ts,
// so the URL is handled in exactly one place and is never printed.
import { mkdirSync, writeFileSync } from 'node:fs';
import { fetchFeed } from '../server/feed.ts';

const OUTPUT = 'data/raw/feed.ics';

// Node 20.12+ can read .env files itself, so no dotenv package is needed.
try {
  process.loadEnvFile('.env');
} catch {
  // No .env file: fetchFeed() below explains what to do.
}

try {
  const ics = await fetchFeed(process.env.TIMETABLE_ICS_URL);
  mkdirSync('data/raw', { recursive: true });
  writeFileSync(OUTPUT, ics);
  const count = ics.match(/BEGIN:VEVENT/g)?.length ?? 0;
  console.log(`Saved ${count} events to ${OUTPUT}`);
} catch (error) {
  // fetchFeed's messages never contain the URL.
  console.error(error instanceof Error ? error.message : 'Download failed');
  process.exit(1);
}
