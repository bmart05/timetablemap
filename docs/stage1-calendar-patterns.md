# Stage 1: what's in the calendar feed

Source: the live feed, downloaded to `data/raw/feed.ics` (gitignored) on 10 Dec 2026.
No personal names, seats or the feed URL appear in this document.

## The headline finding

The feed is less cryptic than it looks. SUMMARY and LOCATION are terse codes,
but every event also has a **DESCRIPTION** made of `Key: value` lines, and those
already contain:

- the full module name (`Description: Software Engineering 1`)
- the unit code (`Unit Code: COMP23311`)
- the building's GPS coordinates (inside `Map link`)
- a sentence saying which floor the room is on (`Directions`)
- the teaching weeks (`Weeks: 2-6, 8-13`)

So the design shifts from "decode codes with big hand-written tables" to
"parse DESCRIPTION first, and use small tables only to tidy up and fill gaps".

## Calendar-level facts

| Fact | Value | Why it matters |
|---|---|---|
| Producer | `//Web Resource Booking//` (Scientia) | Format is stable across the university |
| Events | 584, 22 Sep 2025 → 14 May 2027 | Covers year 1 and year 2 |
| Times | All UTC with `Z` (e.g. `20260929T090000Z`) | Must convert to Europe/London for display; the VTIMEZONE block is unused |
| Line folding | ~12,000 continuation lines, CRLF line endings | Need a proper unfolding step (or a library) |
| Escaping | `\,` and `\n` | Must unescape before splitting on commas |
| Every event has | SUMMARY, DTSTART, DTEND, UID, DESCRIPTION | |
| LOCATION | Present on 562 of 584 | 22 are online / asynchronous / "see notes" |

## SUMMARY pattern

```
UNITCODE / SESSIONTYPE[stream][split][_variant] / [extra…] / [group]  [<weeks>]
COMP23311/LECTURE1/
COMP22712/LABORATORY1/02 <20-26, 30-32, 34>
COMP1TUT/TUTORIAL1/SEM2/Z03
COMP26020/LABORATORY2_WK10/DROP-IN/SEM1/
```

- **Unit code**: `COMP` + year digit + theme digit + 3 digits (`COMP23311`).
  Non-module codes use year + tag: `COMP2PASS`, `COMP2TUT`, `COMP1INTRO`, `COMP1HS`.
- **Session type** (from DESCRIPTION `Event type`, counts across both years):
  LECTURE 249, LABORATORY 109, WORKSHOP 69, DROP-IN 68, EXAMPLES 31,
  ACADEMIC ADVISEMENT 20, Examination 10, ONLINE LECTURE 9, TEAM STUDY 8,
  TEST 5, ASYNCHRONOUS 3, POSTER SESSION 1, PRESENTATIONS 1, Booking_Accepted 1.
- **Slot / split**: `LECTURE1` vs `LECTURE2` are different weekly slots you attend both of (e.g. Tuesday and Thursday), not repeat streams; `LECTURE1A` is a split.
- **Extra segments**: `SEM1`/`SEM2`/`SEM2B` semester; `01`–`05` or `Z03` group; `1A`–`1E` sub-group.
- **Weeks**: optional `<20-26, 30-32>` suffix, also in DESCRIPTION.
- **Exceptions** (the parser must not crash on these):
  - Exams: `COMP15111T-11`, `COMP16412X` (no slashes, no module name in DESCRIPTION)
  - Room bookings: SUMMARY `Study`, type `Booking_Accepted`
  - Welcome-week free text: `COMP1INTRO/LECTURE1/Welcome to Department/`

**Design consequence:** treat SUMMARY as a *secondary* source. Take session type
and module from DESCRIPTION when present, and only fall back to parsing SUMMARY.

## LOCATION pattern

Usually `Building_Room`. 32 distinct values; the common ones:

| Count | LOCATION | Building | Room part |
|---|---|---|---|
| 65 | `Simon_TH B` | Simon | Theatre B |
| 65 | `Kilburn_Tootill (0 + 1)` | Kilburn | Tootill labs 0+1 |
| 64 | `Kilburn_1.8+1.10` | Kilburn | floor 1, rooms 8+10 |
| 52 | `Kilburn_IT407` | **IT Building** (filed under Kilburn) | level 4 |
| 45 | `Nancy Rothwell_Lecture ThB (2A.041)` | Nancy Rothwell | floor 2, wing A, room 041 |
| 33 | `Crawford House_TH 1` | Crawford House | Theatre 1 |
| 21 | `Kilburn_2.19` | Kilburn | floor 2, room 19 |
| 13 | `Kilburn_LF31` | Kilburn | Lower First floor, room 31 |

Room-code formats found:

| Format | Example | Meaning |
|---|---|---|
| `floor.room` | `2.19`, `1.8` | Kilburn |
| `FloorWing.Room` | `2A.041`, `2B.025` | Nancy Rothwell / Engineering B (MECD) |
| `LF` + number | `LF31` | Kilburn lower first floor |
| `IT` + floor + room | `IT407` | IT Building level 4 |
| Theatre name | `TH B`, `Lecture ThB`, `TH 1` | Floor comes only from Directions |

Quirks to handle:

- Same room, different spellings: `1.8+1.10` / `1.8/1.10`; `Collab 1+2` / `Collab (1+2)`; `Lecture ThA` / `LECTURE ThA`.
- Three exam venues have no underscore: `Academy 1`, `Sugden Sports Centre`, `Nancy Rothwell CL 4 & 5`.
- One event has two rooms separated by an escaped comma, and its Map links come in a different order.
- `Engineering B` shares coordinates with Nancy Rothwell (same MECD complex).
- One module name contains a mis-encoded `¿` where a dash should be.

## Buildings and coordinates (from the feed's Map links)

| Building | Lat, Lng |
|---|---|
| Kilburn | 53.467335, -2.234203 |
| IT Building | 53.467896, -2.233206 |
| Nancy Rothwell / Engineering B | 53.469297, -2.233941 |
| Simon | 53.4657, -2.231734 |
| Roscoe | 53.466838, -2.231565 |
| Crawford House | 53.468305, -2.234885 |
| University Place | 53.466757, -2.233696 |
| Stopford | 53.463834, -2.230496 |

Missing from the feed: Academy 1, Sugden Sports Centre, Nancy Rothwell CL 4 & 5
(exam venues), which need hand-entered coordinates.
