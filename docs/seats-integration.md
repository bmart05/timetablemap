# Can TimetableMap integrate with SEAtS? (research, 10 Dec 2026)

Research only, no code. Sources are at the bottom.

## 1. How SEAtS check-in actually works at UoM

- **App:** "SEAtS Mobile" by SEAtS Software Ltd (iOS / Android). Web fallback at
  `https://uom.seats.cloud/` for anyone without a working phone.
- **Proof of presence is a code, not your location.** At each timetabled, on-campus
  session the lecturer shows a time-limited **QR code or six-digit PIN**. You scan it
  (or type the PIN) in the app. Small classes may use a digital register instead.
  The vendor app *can* do Bluetooth/GPS check-in, but UoM's student and staff FAQs
  only describe QR/PIN, so don't assume location checks are switched on here.
- **Window:** a code is valid from **10 minutes before** the session until it ends.
  No rotating codes yet (UoM says it is "exploring" them).
- **Network:** UoM tells students to use **eduroam**; SEAtS doesn't work on
  UoM_wifi / UoM_Guest. Offline check-ins sync when you reconnect.
- **Scope:** only full-time, on-campus taught sessions that are on Syllabus+, the same
  timetabling system your .ics feed comes from. Sessions appear about 6 days ahead.
- **Rules:** "Students should only record their own attendance and must not share QR
  or PIN codes." Sharing a code so someone who isn't there gets marked present is a
  disciplinary offence under the *Conduct and Discipline of Students* rules, **for
  both sender and receiver**. For international students, attendance also feeds into
  visa monitoring, so the stakes are real.

## 2. What that means for an integration

The design lesson: **the trust anchor is the code shown in the room.** SEAtS'
security model is "only someone physically present can see the code". Any feature
that gets a code to you *without* you being in the room (code sharing, scraping,
replaying, automated submission) breaks the thing the system exists to measure.
That is attendance fraud, so TimetableMap should never touch the code itself. Good
news: it doesn't need to. The useful part is everything *around* the check-in.

| Idea | Feasible? | Why |
|---|---|---|
| Reminder when the check-in window opens (T-10 min) | ✅ Yes | You already have start times from the .ics. Pure client-side. |
| "Check in" button on the next-lecture card | ✅ Yes, with caveats | Opens the SEAtS app or `uom.seats.cloud`; you still scan the code yourself. See §3. |
| Local "I checked in" tick per event | ✅ Yes | Self-reported, stored only on your device. Handy as a personal log, not an official record. |
| "Are you on eduroam?" hint on the card | ⚠️ Partly | Browsers can't read the Wi-Fi name; at most a static tip. |
| Show your official attendance % / status | ❌ No official route | See below. |
| Auto check-in (geofence, Bluetooth, submitting the PIN) | 🚫 Don't | Needs the in-room code; automating or proxying it is fraud. |

**Why no official attendance status:** SEAtS does have a Data API, but it is an
**institution-level** integration API (developer API keys issued via the SEAtS project
manager, 90-day expiry) for systems like student records. It is not a student-facing
OAuth API. The only other route would be scraping `uom.seats.cloud` with your
login, which is brittle, probably against UoM's IT acceptable-use rules, and means
storing your university credentials in the app. Not worth it. If you want this, the
legitimate move is to email `engagementanalyticssupport@manchester.ac.uk` and ask
whether students can export their own attendance (you can also ask for your data
under UK GDPR).

## 3. Opening the SEAtS app from a web app/PWA

- **No documented URL scheme or deep links.** I couldn't find any public docs.
  UoM does say scanning the room QR with the phone camera opens the app directly,
  which suggests the codes are universal/app links, but their format isn't public and
  we shouldn't reverse-engineer or construct them.
- **Android:** an `intent://` link with the package name (third-party listings show
  `com.seatssoftware.mobile4`, unverified) plus a fallback URL can launch the app.
- **iOS:** web pages can't launch an arbitrary app without a known scheme.
- **Simplest robust choice:** link to `https://uom.seats.cloud/` everywhere, optionally
  try the Android intent first. Then the button works on every device, and if SEAtS
  changes their app nothing breaks.

## 4. Recommendation

Build a small **"check-in helper"**, not an integration:

1. In stage 4's next-lecture card, show a **Check in** button only during the valid
   window (10 min before → end), linking to `uom.seats.cloud` (plus the Android intent if
   you want).
2. In stage 5 (PWA), add an optional **notification at T-10 min** ("Check-in open for
   COMP2xxxx in Kilburn 1.1, remember eduroam").
3. Optionally a local **"checked in" tick** so you can see at a glance which you did.

Keep it in the UI layer: it only needs `start`/`end` from the enriched event, so
the parsing/enrichment module stays SEAtS-free and reusable. Skip attendance
status unless the university offers an official export.

## Sources

- [UoM: Using SEAtS (FAQs)](https://www.studentsupport.manchester.ac.uk/study-support/seats/faqs/)
- [UoM: Your guide to SEAtS](https://www.studentsupport.manchester.ac.uk/study-support/seats/)
- [UoM StaffNet: SEAtS FAQs](https://staffnet.manchester.ac.uk/tlso/policy-guidance/student-support-development/recording-attendance/seats/seats-faqs)
- [UoM Student News: How to get the most from SEAtS](https://studentnews.manchester.ac.uk/2024/10/09/how-to-get-the-most-from-seats/amp/)
- [The Mancunion: University implements SEAtS](https://mancunion.com/2024/11/20/university-implements-seats-attendance/)
- [App Store: SEAtS Mobile](https://apps.apple.com/gb/app/seats-2024/id6483496011)
- [SEAtS ONE Help Centre: Data API specification](https://seatsoneforum.pages.dev/article-data-api-specification)
- [AppGoblin: SEAtS Mobile Android listing](https://appgoblin.info/apps/com.seatssoftware.mobile4)
