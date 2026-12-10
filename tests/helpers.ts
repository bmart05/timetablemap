// Shared helpers for the tests: load the anonymised fixture once and find
// events in it by their SUMMARY.
import { readFileSync } from 'node:fs';
import { enrichEvent, parseCalendar, type EnrichedEvent, type RawEvent } from '../src/core';

export const fixtureText = readFileSync('tests/fixtures/sample.ics', 'utf8');
export const rawEvents = parseCalendar(fixtureText);

export function rawBySummary(summary: string): RawEvent {
  const event = rawEvents.find((e) => e.summary === summary);
  if (!event) throw new Error(`Fixture has no event with SUMMARY "${summary}"`);
  return event;
}

export function enrichedBySummary(summary: string): EnrichedEvent {
  return enrichEvent(rawBySummary(summary));
}
