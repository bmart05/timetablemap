// readDescription: facts from DESCRIPTION, and floors from Directions.
import { describe, expect, it } from 'vitest';
import { cleanText, floorFromDirections, readDescription } from '../../../src/core/enrich/description';
import { rawBySummary } from '../../helpers';

describe('readDescription', () => {
  it('reads type, unit, module name, weeks and floor from a real event', () => {
    expect(readDescription(rawBySummary('COMP23311/LECTURE1/').description)).toEqual({
      eventType: 'LECTURE',
      sessionType: 'lecture',
      unitCode: 'COMP23311',
      moduleName: 'Software Engineering 1',
      weeks: '2-6, 8-13',
      floor: { level: 0, label: 'Ground floor' },
    });
  });

  it('maps the feed event type, even when SUMMARY says something else', () => {
    // SUMMARY says TUTORIAL; DESCRIPTION says ACADEMIC ADVISEMENT.
    expect(readDescription(rawBySummary('COMP1TUT/TUTORIAL1/SEM2/Z03').description).sessionType).toBe('advisement');
    expect(readDescription({ 'Event type': 'Examination' }).sessionType).toBe('exam');
    expect(readDescription({ 'Event type': 'Booking_Accepted' }).sessionType).toBe('booking');
  });

  it('keeps an unknown event type so we can warn about it', () => {
    expect(readDescription({ 'Event type': 'SEMINAR' })).toEqual({ eventType: 'SEMINAR' });
  });

  it('returns nothing for an empty description', () => {
    expect(readDescription({})).toEqual({});
  });
});

describe('cleanText', () => {
  it('fixes the broken dash and double spaces', () => {
    expect(cleanText('Managing My Future ¿ Y2 Computer Science')).toBe('Managing My Future – Y2 Computer Science');
    expect(cleanText('Computer Science -  Welcome Week')).toBe('Computer Science - Welcome Week');
  });
});

describe('floorFromDirections', () => {
  const cases: [string, number | undefined][] = [
    ['Simon Theatre E is located in the basement of the Simon building.', -1],
    ['Simon Theatre B is located on the ground floor of the Simon building.', 0],
    ['Kilburn_LF31 is located on the lower first floor level of the Kilburn Building.', 0.5],
    ['Kilburn_Collab (1+2) is located on the first floor (lower level) of the Kilburn Building.', 0.5],
    ['Kilburn_1.8+1.10 is located on the first floor of the Kilburn Building.', 1],
    ['Kilburn_2.7 is located on the second floor of the Kilburn Building', 2],
    ['Uni Place_TH A is located on the third floor of University Place.', 3],
    ['Kilburn_IT407 is located on Level 4 of the IT Building (Access ...)', 4],
    ['Somewhere is located on the roof.', undefined],
  ];
  it.each(cases)('%s -> %s', (sentence, level) => {
    expect(floorFromDirections(sentence)?.level).toBe(level);
  });

  it('refuses to guess when two rooms are described', () => {
    expect(
      floorFromDirections(
        '2A.012 is located on the second floor of the Nancy Rothwell Building., 2A.013 is located on the second floor of the Nancy Rothwell Building.',
      ),
    ).toBeUndefined();
  });
});
