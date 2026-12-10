// enrichEvent: the whole pipeline on real (anonymised) events.
import { describe, expect, it } from 'vitest';
import { enrichEvents } from '../../../src/core';
import { enrichedBySummary, rawEvents } from '../../helpers';

describe('enrichEvent', () => {
  it('decodes a lecture completely', () => {
    const event = enrichedBySummary('COMP23311/LECTURE1/');
    expect(event).toMatchObject({
      module: { code: 'COMP23311', name: 'Software Engineering 1' },
      sessionType: 'lecture',
      sessionLabel: 'Lecture 1',
      weeks: '2-6, 8-13',
      warnings: [],
    });
    expect(event.rooms[0]).toMatchObject({
      displayName: 'Simon Theatre B',
      building: { name: 'Simon Building' },
      floor: { label: 'Ground floor' },
    });
  });

  it('labels slots, parts and modifiers', () => {
    expect(enrichedBySummary('COMP12111/LECTURE1A/').sessionLabel).toBe('Lecture 1A');
    expect(enrichedBySummary('COMP13212/LABORATORY1/DROP-IN/01').sessionLabel).toBe('Lab 1 · drop-in');
    expect(enrichedBySummary('COMP16321/DROP-IN_1/02')).toMatchObject({ sessionLabel: 'Drop-in 1', group: '02' });
  });

  it('trusts DESCRIPTION over SUMMARY for the session type', () => {
    expect(enrichedBySummary('COMP1PASS/PEER ASSISTED STUDY SESSIONS/SEM1/04').sessionType).toBe('workshop');
    expect(enrichedBySummary('COMP1TUT/TUTORIAL1/SEM2/Z03')).toMatchObject({
      sessionType: 'advisement',
      group: 'Z03',
    });
  });

  it('names exam modules from the lookup table', () => {
    const exam = enrichedBySummary('COMP15111T-11');
    expect(exam).toMatchObject({
      sessionType: 'exam',
      module: { code: 'COMP15111', name: 'Fundamentals of Computer Architecture' },
      warnings: [],
    });
    expect(exam.rooms[0]?.roomId).toBe('kilburn-1.8+1.10');
    expect(enrichedBySummary('COMP16412X').module?.name).toBe('Introduction to Programming 2');
  });

  it('treats the Study booking as a room booking without a module', () => {
    const booking = enrichedBySummary('Study');
    expect(booking).toMatchObject({ sessionType: 'booking', sessionLabel: 'Room booking', title: 'Study' });
    expect(booking.module).toBeUndefined();
    expect(booking.rooms[0]?.floor?.level).toBe(3);
    expect(booking.warnings).toEqual([]);
  });

  it('keeps welcome-week titles', () => {
    expect(enrichedBySummary('COMP1INTRO/LECTURE1/Welcome to Department/').title).toBe('Welcome to Department');
  });

  it('gives two rooms for a two-room event, and fixes the broken dash', () => {
    const event = enrichedBySummary('COMP2ASP/LECTURE/02');
    expect(event.rooms).toHaveLength(2);
    expect(event.module?.name).toBe('Managing My Future – Y2 Computer Science');
  });

  it('expects no room for an online lecture', () => {
    const event = enrichedBySummary('COMP23412/ONLINE LECTURE/');
    expect(event.rooms).toEqual([]);
    expect(event.warnings).toEqual([]);
  });

  it('warns when an in-person event has no location', () => {
    expect(enrichedBySummary('COMP1INTRO/DROP-IN/Community Fair/').warnings).toContain('No location given');
  });

  it('warns when the floor of a known room is unknown', () => {
    expect(enrichedBySummary('COMP16412X').warnings).toContain('Floor unknown for Nancy Rothwell CL 4 & 5');
  });

  it('warns instead of throwing on unknown codes', () => {
    const [event] = enrichEvents([
      {
        uid: 'x',
        summary: 'MATH99999/SEMINAR3/',
        location: 'Alan Turing_G.207',
        description: { 'Event type': 'SEMINAR' },
        start: new Date(0),
        end: new Date(0),
      },
    ]);
    expect(event?.sessionType).toBe('other');
    expect(event?.warnings.length).toBeGreaterThanOrEqual(3);
  });

  it('enriches every fixture event, and only the expected ones have warnings', () => {
    const withWarnings = enrichEvents(rawEvents)
      .filter((e) => e.warnings.length > 0)
      .flatMap((e) => e.warnings);
    expect(withWarnings.sort()).toEqual([
      'Floor unknown for Nancy Rothwell CL 4 & 5',
      'Floor unknown for Sugden Sports Centre',
      'No location given',
    ]);
  });
});
