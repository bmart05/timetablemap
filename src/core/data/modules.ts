// Lookup table: unit code -> module name.
//
// This is only a FALLBACK. Most events carry the module name themselves (the
// "Description" line of DESCRIPTION), and that always wins. The table is
// needed for events that have no name, mainly exams: an exam's SUMMARY is
// just "COMP15111T-11" and its DESCRIPTION has no Unit Code or Description.
//
// Names were collected from the feed's Unit Code / Description pairs.
// The feed writes "Managing My Future ¿ Y2 ..."; the "¿" is a broken dash,
// fixed here (and in description.ts for the live feed).
export const MODULE_NAMES: Record<string, string> = {
  // Year 1
  COMP10120: 'First Year Team Project',
  COMP11120: 'Mathematical Techniques for Computer Science',
  COMP11212: 'Fundamentals of Computation',
  COMP12111: 'Fundamentals of Computer Engineering',
  COMP13212: 'Data Science',
  COMP15111: 'Fundamentals of Computer Architecture',
  COMP15212: 'Operating Systems',
  COMP16321: 'Introduction to Programming 1',
  COMP16412: 'Introduction to Programming 2',
  COMP1HS: 'Mandatory Health and Safety Computer Science',
  COMP1INTRO: 'Computer Science Welcome Week Activities Yr 1 (UG)',
  COMP1PASS: 'PASS Year 1 (Computer Science)',
  COMP1RDMC: 'Respect & Dignity at Manchester',
  COMP1TUT: 'COMP 1st Year Tutorial',
  // Year 2
  COMP22111: 'Processor Microarchitecture',
  COMP22712: 'Microcontrollers',
  COMP23111: 'Database Systems',
  COMP23311: 'Software Engineering 1',
  COMP23412: 'Software Engineering 2',
  COMP24011: 'Introduction to AI',
  COMP24112: 'Machine Learning',
  COMP26020: 'Programming Languages & Paradigms',
  COMP26120: 'Algorithms and Data Structures',
  COMP27112: 'Introduction to Visual Computing',
  COMP2ASP: 'Managing My Future – Y2 Computer Science',
  COMP2CARS: 'COMP Careers Yr 2',
  COMP2PASS: 'PASS Year 2 (Computer Science)',
  COMP2TUT: 'COMP 2nd Year Tutorial',
};

export function findModuleName(code: string): string | undefined {
  return MODULE_NAMES[code];
}
