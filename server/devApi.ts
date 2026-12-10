// A small Vite plugin that adds GET /api/timetable to the dev server.
//
// Why return the raw .ics text rather than enriched JSON? The proxy's only
// job is to keep the secret URL on the server. Parsing stays in src/core,
// which runs in the browser, so:
// - the browser gets real Date objects without a JSON "revive" step,
// - the future PWA can cache the .ics file itself for offline use,
// - the same core code is exercised in the browser, the tests and later an
//   MCP server, rather than the server doing it on the browser's behalf.
// The .ics text contains your timetable (personal data) but not the token.
import type { Plugin } from 'vite';
import { FeedError, fetchFeed } from './feed.ts';

export function timetableApi(feedUrl: string | undefined): Plugin {
  return {
    name: 'timetable-api',
    configureServer(server) {
      server.middlewares.use('/api/timetable', (_request, response) => {
        fetchFeed(feedUrl)
          .then((ics) => {
            response.setHeader('Content-Type', 'text/calendar; charset=utf-8');
            response.setHeader('Cache-Control', 'no-store');
            response.end(ics);
          })
          .catch((error: unknown) => {
            const status = error instanceof FeedError ? error.status : 500;
            const message = error instanceof FeedError ? error.message : 'Unexpected error while loading the feed';
            // Our messages never contain the URL, so they are safe to log.
            server.config.logger.error(`[timetable-api] ${message}`);
            response.statusCode = status;
            response.setHeader('Content-Type', 'text/plain; charset=utf-8');
            response.end(message);
          });
      });
    },
  };
}
