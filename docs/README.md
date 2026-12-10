# Planning records

Dated design notes from building TimetableMap, kept as a record of what was
decided and why. They describe the plan *at the time*; the code and CLAUDE.md
are the current truth where they differ.

| File | What it is |
|---|---|
| [stage1-calendar-patterns.md](stage1-calendar-patterns.md) | Stage 1: what's in the timetable feed (SUMMARY / LOCATION / DESCRIPTION patterns) |
| [plan-stages-2-3.md](plan-stages-2-3.md) | Stack review, data model, lookup tables, parser and tests plan; map behaviour agreed for stage 4 |
| [stage4/plan-stage4-map.md](stage4/plan-stage4-map.md) | Stage 4 map screen plan, with UML diagrams (`stage4/*.png`, Mermaid sources in `*.mmd`) |
| [uni-login-options.md](uni-login-options.md) | Options for "connect my timetable" with the university login, and a secure OIDC design |
| [seats-integration.md](seats-integration.md) | Research: whether TimetableMap could integrate with SEAtS attendance check-in |

Diagrams: `overview.png` (how the pieces fit), `core.png` (decoder modules),
`ui.png` (frontend modules), `seq.png` (what happens when you tap an event).
Regenerate a PNG with `npx @mermaid-js/mermaid-cli -i docs/stage4/ui.mmd -o docs/stage4/ui.png`.
