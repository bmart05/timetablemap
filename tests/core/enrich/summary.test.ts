// parseSummary: every SUMMARY format seen in the feed.
import { describe, expect, it } from 'vitest';
import { parseSummary } from '../../../src/core/enrich/summary';

describe('parseSummary', () => {
  it('reads a plain lecture', () => {
    expect(parseSummary('COMP23311/LECTURE1/')).toMatchObject({
      unitCode: 'COMP23311',
      typeWord: 'LECTURE',
      sessionType: 'lecture',
      slot: '1',
      recognised: true,
    });
  });

  it('reads a lecture without a slot number', () => {
    const facts = parseSummary('COMP16321/LECTURE/');
    expect(facts.typeWord).toBe('LECTURE');
    expect(facts.slot).toBeUndefined();
  });

  it('reads a part letter after the slot', () => {
    expect(parseSummary('COMP12111/LECTURE1A/')).toMatchObject({ slot: '1', part: 'A' });
  });

  it('reads the group and the <weeks> suffix', () => {
    expect(parseSummary('COMP22712/LABORATORY1/02 <20-26, 30-32, 34>')).toMatchObject({
      sessionType: 'lab',
      slot: '1',
      group: '02',
      weeks: '20-26, 30-32, 34',
    });
  });

  it('reads semester and a Z group', () => {
    expect(parseSummary('COMP1TUT/TUTORIAL1/SEM2/Z03')).toMatchObject({
      sessionType: 'tutorial',
      semester: 'SEM2',
      group: 'Z03',
    });
  });

  it('reads a sub-group such as 1C', () => {
    expect(parseSummary('COMP26120/DROP-IN/SEM2/1C/')).toMatchObject({
      sessionType: 'drop-in',
      semester: 'SEM2',
      group: '1C',
    });
  });

  it('treats DROP-IN_1 as slot 1', () => {
    expect(parseSummary('COMP16321/DROP-IN_1/02')).toMatchObject({ typeWord: 'DROP-IN', slot: '1', group: '02' });
  });

  it('keeps other "_" suffixes as a variant', () => {
    expect(parseSummary('COMP16412/DROP-IN1_W34/')).toMatchObject({ slot: '1', variant: 'W34' });
    expect(parseSummary('COMP26020/LABORATORY2_WK10/DROP-IN/SEM1/')).toMatchObject({
      sessionType: 'lab',
      slot: '2',
      variant: 'WK10',
      modifiers: ['DROP-IN'],
      semester: 'SEM1',
    });
  });

  it('reads multi-word session types', () => {
    expect(parseSummary('COMP23412/ONLINE LECTURE/').sessionType).toBe('online-lecture');
    expect(parseSummary('COMP23412/TEAM STUDY/DROP-IN')).toMatchObject({
      sessionType: 'team-study',
      modifiers: ['DROP-IN'],
    });
    // Recognised as a pattern, but not a session type we know by this word.
    const pass = parseSummary('COMP1PASS/PEER ASSISTED STUDY SESSIONS/SEM1/04');
    expect(pass).toMatchObject({ typeWord: 'PEER ASSISTED STUDY SESSIONS', group: '04', recognised: true });
    expect(pass.sessionType).toBeUndefined();
  });

  it('keeps welcome-week free text as a title', () => {
    expect(parseSummary('COMP1INTRO/LECTURE1/Welcome to Department/')).toMatchObject({
      sessionType: 'lecture',
      title: 'Welcome to Department',
    });
    expect(parseSummary("COMP1INTRO/ASYNCHRONOUS2/Intro to TLSE 'Finding information' session/")).toMatchObject({
      sessionType: 'async',
      slot: '2',
      title: "Intro to TLSE 'Finding information' session",
    });
  });

  it('reads exams with a T-nn suffix', () => {
    expect(parseSummary('COMP15111T-11')).toMatchObject({ unitCode: 'COMP15111', sessionType: 'exam' });
  });

  it('reads exams with an X suffix', () => {
    expect(parseSummary('COMP16412X')).toMatchObject({ unitCode: 'COMP16412', sessionType: 'exam' });
  });

  it('keeps a summary with no code as a title', () => {
    expect(parseSummary('Study')).toMatchObject({ title: 'Study', recognised: false });
  });

  it('does not throw on odd input', () => {
    expect(parseSummary('').recognised).toBe(false);
    expect(parseSummary('/').recognised).toBe(false);
    expect(parseSummary('COMP1/').recognised).toBe(false);
  });
});
