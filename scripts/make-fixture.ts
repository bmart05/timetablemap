// npm run make-fixture
//
// Builds tests/fixtures/sample.ics: about 20 real events picked from your
// downloaded feed (data/raw/feed.ics), one for each format our decoders must
// handle, with personal details replaced. The tests run against this file, so
// they work for anyone who clones the repo, without the private feed.
//
// We edit the raw text instead of re-generating it with ical.js, so the
// fixture keeps the feed's real quirks: CRLF line endings, lines folded at
// 75 bytes, "\," and "\n" escapes, trailing tabs.
//
// Anonymisation: staff names -> "Staff A, Staff B...", degree programme
// lists -> "[programmes]", exam seats -> "[SEAT]", booking reference ->
// "[REF]", calendar name -> "Timetable". The script then checks that no
// staff name from the feed survived, and refuses to write the file if one did.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const INPUT = 'data/raw/feed.ics';
const OUTPUT = 'tests/fixtures/sample.ics';

// One entry per case we want covered. Each picks the first event whose
// (unfolded) text matches. The comment says why the case matters.
const WANTED: { why: string; match: RegExp }[] = [
  { why: 'plain lecture, Simon TH B', match: /^SUMMARY:COMP23311\/LECTURE1\/$/m },
  { why: 'lecture with part letter', match: /^SUMMARY:COMP12111\/LECTURE1A\/$/m },
  { why: 'lab with <weeks> in SUMMARY', match: /^SUMMARY:COMP22712\/LABORATORY1\/02 </m },
  { why: 'tutorial with semester + group', match: /^SUMMARY:COMP1TUT\/TUTORIAL1\/SEM2\/Z03$/m },
  { why: 'PASS session (summary word differs from event type)', match: /^SUMMARY:COMP1PASS\//m },
  { why: 'drop-in with _1 slot', match: /^SUMMARY:COMP16321\/DROP-IN_1\/02$/m },
  { why: 'drop-in with slot and _W34 variant', match: /^SUMMARY:COMP16412\/DROP-IN1_W34\/$/m },
  { why: 'drop-in with sub-group', match: /^SUMMARY:COMP26120\/DROP-IN\/SEM2\/1C\/$/m },
  { why: 'lab drop-in modifier', match: /^SUMMARY:COMP13212\/LABORATORY1\/DROP-IN\/01$/m },
  { why: 'lab with _WK10 variant', match: /^SUMMARY:COMP26020\/LABORATORY2_WK10\//m },
  { why: 'exam T-nn, Kilburn 1.8/1.10 spelling', match: /^SUMMARY:COMP15111T-11$/m },
  { why: 'exam X suffix, venue without "_"', match: /^SUMMARY:COMP16412X$/m },
  { why: 'exam at Sugden', match: /^LOCATION:Sugden Sports Centre$/m },
  { why: 'room booking "Study"', match: /^SUMMARY:Study$/m },
  { why: 'welcome-week free text title', match: /^SUMMARY:COMP1INTRO\/LECTURE1\/Welcome to Department\/$/m },
  { why: 'no location, location only in Notes', match: /^SUMMARY:COMP1INTRO\/DROP-IN\/Community Fair\/$/m },
  { why: 'online lecture, no location', match: /^SUMMARY:COMP23412\/ONLINE LECTURE\/$/m },
  { why: 'two rooms in LOCATION, "¿" in name', match: /^LOCATION:.*\\, /m },
  { why: 'IT407 (filed under Kilburn)', match: /^LOCATION:Kilburn_IT407$/m },
  { why: 'Kilburn LF31, lower first floor', match: /^LOCATION:Kilburn_LF31$/m },
  { why: 'Kilburn Collab (1+2) spelling', match: /^LOCATION:Kilburn_Collab \(1\+2\)$/m },
  { why: 'Nancy Rothwell 2A.041', match: /^LOCATION:Nancy Rothwell_Lecture ThB \(2A\.041\)$/m },
  { why: 'basement theatre', match: /^LOCATION:Simon_TH E$/m },
  { why: 'University Place', match: /^LOCATION:Uni Place_TH A$/m },
];

function main(): void {
  if (!existsSync(INPUT)) {
    console.error(`${INPUT} not found. Download your feed there first (see README).`);
    process.exit(1);
  }
  const text = readFileSync(INPUT, 'utf8');
  const firstEvent = text.indexOf('BEGIN:VEVENT');
  const header = text.slice(0, firstEvent);
  const events = text.match(/BEGIN:VEVENT\r?\n[\s\S]*?END:VEVENT\r?\n/g) ?? [];

  const chosen: string[] = [];
  for (const { why, match } of WANTED) {
    const event = events.find((e) => match.test(unfold(e)) && !chosen.includes(e));
    if (!event) {
      console.warn(`No event found for: ${why}`);
      continue;
    }
    chosen.push(event);
  }

  const output =
    anonymiseHeader(header) +
    chosen.map((e) => fold(anonymiseEvent(unfold(e)))).join('') +
    'END:VCALENDAR\r\n';

  checkNoStaffNamesLeft(events, output);
  writeFileSync(OUTPUT, output);
  console.log(`Wrote ${chosen.length} events to ${OUTPUT}`);
}

/** Undo line folding: a line break followed by a space continues the line. */
function unfold(block: string): string {
  return block.replace(/\r?\n[ \t]/g, '');
}

/** Re-fold lines at 75 bytes, as RFC 5545 asks, without splitting UTF-8 characters. */
function fold(block: string): string {
  return block
    .split(/\r?\n/)
    .filter((line) => line !== '')
    .map((line) => {
      const bytes = Buffer.from(line, 'utf8');
      const pieces: string[] = [];
      let start = 0;
      let limit = 75; // first line: 75 bytes; continuation lines: space + 74
      while (bytes.length - start > limit) {
        let end = start + limit;
        // Step back if we would cut a multi-byte character (bytes 10xxxxxx).
        while (((bytes[end] ?? 0) & 0b1100_0000) === 0b1000_0000) end--;
        pieces.push(bytes.subarray(start, end).toString('utf8'));
        start = end;
        limit = 74;
      }
      pieces.push(bytes.subarray(start).toString('utf8'));
      return pieces.join('\r\n ') + '\r\n';
    })
    .join('');
}

function anonymiseHeader(header: string): string {
  return header.replace(/^(X-WR-CAL(?:NAME|DESC)):.*$/gm, '$1:Timetable');
}

function anonymiseEvent(event: string): string {
  return (
    event
      // "Staff Member: Smith\, Alex\, Jones\, Sam" holds "Surname\, First" pairs.
      .replace(/Staff Member: (.*?)(\t?\\n)/g, (_all, names: string, end: string) => {
        const count = Math.max(1, Math.ceil(names.split('\\, ').length / 2));
        const placeholders = Array.from({ length: count }, (_, i) => `Staff ${String.fromCharCode(65 + i)}`);
        return `Staff Member: ${placeholders.join('\\, ')}${end}`;
      })
      .replace(/POS Description: .*?(\t?\\n)/g, 'POS Description: [programmes]$1')
      .replace(/Seat: [^\t\\]*/g, 'Seat: [SEAT]')
      .replace(/Reference: [^\t\\]*/g, 'Reference: [REF]')
  );
}

/** Safety net: fail if any staff name from the whole feed appears in the output. */
function checkNoStaffNamesLeft(allEvents: string[], output: string): void {
  const names = new Set<string>();
  for (const event of allEvents) {
    const staff = unfold(event).match(/Staff Member: (.*?)\t?\\n/)?.[1];
    for (const name of staff?.split('\\, ') ?? []) {
      if (name.trim().length >= 3) names.add(name.trim());
    }
  }
  const leaked = [...names].filter((name) => new RegExp(`\\b${escapeRegExp(name)}\\b`).test(output));
  if (leaked.length > 0) {
    console.error(`Refusing to write ${OUTPUT}: ${leaked.length} staff name(s) still present.`);
    process.exit(1);
  }
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

main();
