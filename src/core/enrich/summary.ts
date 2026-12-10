// Decodes the SUMMARY line, the timetable's compact event code.
//
// Most summaries follow   UNIT/TYPE[slot][part][_variant]/extra.../group <weeks>
//   COMP23311/LECTURE1/                      unit, lecture slot 1
//   COMP12111/LECTURE1A/                     slot 1, part A
//   COMP1TUT/TUTORIAL1/SEM2/Z03              semester 2, group Z03
//   COMP26120/DROP-IN/SEM2/1C/               sub-group 1C
//   COMP22712/LABORATORY1/02 <20-26, 30-32>  group 02, teaching weeks
//   COMP1INTRO/LECTURE1/Welcome to Department/   free-text title
// with two exceptions:
//   COMP15111T-11, COMP16412X                exams: unit code + exam suffix
//   Study                                    a room booking you made
//
// The number after the type is a slot, not a repeat of the same session:
// COMP23311 has LECTURE1 on Tuesdays and LECTURE2 on Thursdays, and you go to
// both. A letter after the number splits a slot further (LECTURE1A, 1B...).
//
// SUMMARY is our last resort (DESCRIPTION is clearer), but it is the only
// place that has the slot number, part and group, so we always decode it.
import type { SessionType } from '../model';
import { toSessionType } from './description';

export interface SummaryFacts {
  unitCode?: string;
  /** The session word as written, e.g. "LECTURE" or "PEER ASSISTED STUDY SESSIONS". */
  typeWord?: string;
  sessionType?: SessionType;
  /** Slot number: LECTURE2 -> "2", DROP-IN_1 -> "1". */
  slot?: string;
  /** Part within a slot: LECTURE1A -> "A". */
  part?: string;
  /** Any other suffix after "_", e.g. LABORATORY2_WK10 -> "WK10". */
  variant?: string;
  semester?: string;
  group?: string;
  /** Upper-case extra segments, e.g. "DROP-IN" in LABORATORY1/DROP-IN. */
  modifiers: string[];
  /** Free text such as "Welcome to Department" (or the whole of "Study"). */
  title?: string;
  /** Week list from the trailing "<...>", e.g. "20-26, 30-32". */
  weeks?: string;
  /** False when the summary did not look like any known pattern. */
  recognised: boolean;
}

// Exams: a five-digit unit code followed by "T-<number>" or "X".
const EXAM = /^([A-Z]{4}\d{5})(?:T-\d+|X)$/;
// The TYPE segment: lazy name, then optional slot digits + part letter,
// then an optional "_variant".
const TYPE_SEGMENT = /^(.+?)(?:(\d+)([A-Z])?)?(?:_(.+))?$/;
const WEEKS_SUFFIX = /\s*<([^>]*)>\s*$/;

export function parseSummary(summary: string): SummaryFacts {
  const facts: SummaryFacts = { modifiers: [], recognised: false };
  let text = summary.trim();

  const weeks = text.match(WEEKS_SUFFIX);
  if (weeks) {
    facts.weeks = weeks[1]?.trim();
    text = text.slice(0, weeks.index).trim();
  }

  const exam = text.match(EXAM);
  if (exam) {
    facts.unitCode = exam[1];
    facts.sessionType = 'exam';
    facts.recognised = true;
    return facts;
  }

  if (!text.includes('/')) {
    // e.g. "Study": nothing to decode, so keep it as a title.
    if (text) facts.title = text;
    return facts;
  }

  // "COMP23311/LECTURE1/" splits into ["COMP23311", "LECTURE1", ""].
  const [unit, typeSegment, ...extras] = text.split('/').map((s) => s.trim());
  if (unit) facts.unitCode = unit;
  if (typeSegment) readTypeSegment(typeSegment, facts);

  const titleParts: string[] = [];
  for (const segment of extras) {
    if (segment === '') continue;
    if (/^SEM\d[A-Z]?$/.test(segment)) facts.semester = segment;
    else if (/^Z?\d{2}$/.test(segment)) facts.group = segment;
    // A sub-group like "1C" only counts as the group if no "02"-style one exists.
    else if (/^\d[A-Z]$/.test(segment)) facts.group ??= segment;
    else if (/[a-z]/.test(segment)) titleParts.push(segment);
    else facts.modifiers.push(segment);
  }
  if (titleParts.length > 0) facts.title = titleParts.join(' · ');

  facts.recognised = facts.unitCode !== undefined && facts.typeWord !== undefined;
  return facts;
}

function readTypeSegment(segment: string, facts: SummaryFacts): void {
  const match = segment.match(TYPE_SEGMENT);
  if (!match) return;
  const [, word, slot, part, variant] = match;
  if (!word) return;

  facts.typeWord = word.trim();
  const sessionType = toSessionType(facts.typeWord);
  if (sessionType) facts.sessionType = sessionType;
  if (slot) facts.slot = slot;
  if (part) facts.part = part;
  if (variant) {
    // "DROP-IN_1" uses the underscore for a slot number, so treat a
    // purely numeric variant as the slot.
    if (/^\d+$/.test(variant) && !facts.slot) facts.slot = variant;
    else facts.variant = variant;
  }
}
