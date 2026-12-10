// fetchFeed: errors must never reveal the secret URL.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FeedError, fetchFeed } from '../../server/feed';

const SECRET = 'https://example.test/feed.ics?token=SECRET-TOKEN-123';

async function errorFrom(promise: Promise<unknown>): Promise<FeedError> {
  try {
    await promise;
  } catch (error) {
    return error as FeedError;
  }
  throw new Error('expected an error');
}

afterEach(() => vi.unstubAllGlobals());

describe('fetchFeed', () => {
  it('explains a missing URL', async () => {
    const error = await errorFrom(fetchFeed(undefined));
    expect(error.message).toMatch(/TIMETABLE_ICS_URL is not set/);
  });

  it('turns webcal:// into https:// and sends a real Accept-Language', async () => {
    const fetchMock = vi.fn(async () => new Response('BEGIN:VCALENDAR\r\nEND:VCALENDAR'));
    vi.stubGlobal('fetch', fetchMock);
    await fetchFeed('webcal://example.test/feed.ics');
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://example.test/feed.ics');
    expect((init.headers as Record<string, string>)['Accept-Language']).toBe('en-GB');
  });

  it('does not put the URL in an HTTP error', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('nope', { status: 500 })));
    const error = await errorFrom(fetchFeed(SECRET));
    expect(error.status).toBe(502);
    expect(error.message).toMatch(/HTTP 500/);
    expect(error.message).not.toContain('SECRET-TOKEN-123');
  });

  it('does not leak the URL from a network error', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => {
      throw new TypeError(`fetch failed for ${SECRET}`);
    }));
    const error = await errorFrom(fetchFeed(SECRET));
    expect(error.message).not.toContain('SECRET-TOKEN-123');
    expect(String(error.cause ?? '')).not.toContain('SECRET-TOKEN-123');
  });

  it('rejects a response that is not a calendar', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>login</html>')));
    expect((await errorFrom(fetchFeed(SECRET))).message).toMatch(/did not return a calendar/);
  });
});
