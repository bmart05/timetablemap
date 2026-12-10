// parseCalendar: the .ics format layer (folding, escaping, dates).
import { describe, expect, it } from 'vitest';
import { parseCalendar } from '../../../src/core';
import { splitDescription } from '../../../src/core/ics/parse';
import { fixtureText, rawBySummary, rawEvents } from '../../helpers';

describe('parseCalendar', () => {
  it('reads every event in the fixture', () => {
    expect(rawEvents).toHaveLength(24);
    expect(rawEvents.every((e) => e.uid && e.summary)).toBe(true);
  });

  it('joins folded lines back together', () => {
    // In the file this sentence is split across two folded lines.
    const event = rawBySummary('COMP23311/LECTURE1/');
    expect(fixtureText).not.toContain('Simon Theatre B is located on the ground floor of the Simon building.');
    expect(event.description['Directions']).toBe(
      'Simon Theatre B is located on the ground floor of the Simon building.',
    );
  });

  it('unescapes \\, and \\n', () => {
    const event = rawBySummary('COMP23311/LECTURE1/');
    expect(event.description['Date']).toBe('Tuesday, 29 September 2026');
    expect(event.description['Weeks']).toBe('2-6, 8-13');
    const lab = rawBySummary('COMP22712/LABORATORY1/02 <20-26, 30-32, 34>');
    expect(lab.summary).toContain('<20-26, 30-32, 34>');
  });

  it('trims the trailing tabs the feed adds to values', () => {
    expect(rawBySummary('COMP23311/LECTURE1/').description['Unit Code']).toBe('COMP23311');
  });

  it('reads UTC times as exact instants', () => {
    const event = rawBySummary('COMP23311/LECTURE1/');
    expect(event.start.toISOString()).toBe('2026-09-29T09:00:00.000Z');
    expect(event.end.toISOString()).toBe('2026-09-29T10:00:00.000Z');
  });

  it('leaves location undefined when the event has none', () => {
    expect(rawBySummary('COMP23412/ONLINE LECTURE/').location).toBeUndefined();
  });

  it('copes with a minimal calendar', () => {
    const ics = [
      'BEGIN:VCALENDAR',
      'BEGIN:VEVENT',
      'UID:1',
      'SUMMARY:COMP23311/LECTURE1/',
      'DTSTART:20261201T100000Z',
      'DTEND:20261201T110000Z',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');
    const [event] = parseCalendar(ics);
    expect(event?.description).toEqual({});
    expect(event?.start.toISOString()).toBe('2026-12-01T10:00:00.000Z');
  });
});

describe('splitDescription', () => {
  it('splits on the first ": " only, so values can contain colons', () => {
    expect(splitDescription('Notes: Location: Nancy Rothwell\nWeeks: 1\t')).toEqual({
      'Notes': 'Location: Nancy Rothwell',
      'Weeks': '1',
    });
  });

  it('appends a line without a key to the previous value', () => {
    expect(splitDescription('Notes: first part\nsecond part')).toEqual({ Notes: 'first part second part' });
  });
});
