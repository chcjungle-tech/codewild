# VOW V2 Day 1 — advance releases, Phase 1

Scope: backend timing, authorization, database records and tests. Phase 2 adds MC advance-release controls and Player opening/deadline messages. No live session, account, schedule or release was changed by implementation tests.

## Session isolation

Newly prepared sessions pin `timingPolicy: scheduled-player-openings-v1`. The schema deliberately has no timing-policy default. Existing runs, including replays of their original preparation request, retain their original release rules. There is no migration or backfill. V1 is untouched.

The legacy stage-release endpoints continue to work. The new `advance-release` action provides advance authorization through the same scoped V2 API. It is MC-only, requires current group assignment and write access, and accepts explicit saved content/pack versions, a request ID, distinct group IDs and distinct stage names. Phase 2 will call it from individual and bulk controls.

Supported stage names: `DAY_OPEN`, `SOD`, `FOREST`, `CONNECTION`, `DISCUSSION`, `EXAMPLE_1`, `EXAMPLE_2`, `QUIZ`, `QUEST`, `EOD`. Sending all ten authorizes the whole sequence for the selected assigned groups. A request is atomic: an unapproved or stale requested pack rejects the request without partially scheduling it. Player-supplied opening times, deadlines or timestamps are rejected.

CC approval remains mandatory. Advance authorization freezes the approved day schedule/content; requested Forest and Daily Five packs are also frozen. This prevents an already-authorized task from silently changing. Existing session deletion remains available if a new setup is required. Closing groups, judging questions, assessing work, pairing a browser and settling rewards are not advance-release operations.

## Player timing

| Stage | Earliest class minute | Additional requirement |
| --- | --- | --- |
| Day opening | 0 | Approved day and MC authorization |
| SOD | 35 | Day opening |
| Forest | 145 | Personal discovery/break gates still apply |
| Connection | 165 | Forest release and the learner's own core originals |
| Discussion | 170 | Every current group member's three originals |
| Example 1 | 185 | Discussion available |
| Example 2 | 195 | Ten minutes after example 1 actually becomes available |
| Daily Five | 205 | Ten minutes after example 2; full fifteen minutes must fit before class end |
| Question Quest | 220 | Daily Five deadline has passed |
| EOD | 230 | Daily Five deadline has passed |

These are the current implementation's minute offsets; the saved 240-minute class end never moves. Late authorization or prerequisites may delay later openings. A quiz that cannot retain its full fifteen minutes before class end stays blocked. The discovery attempt retains its existing ninety-minute timer and full-time-remaining start rule. A late learner retains the protected ten-minute break.

## Storage and reads

`BubV2AdvanceRelease` records the requested stage, group, approving MC, authorization time and pinned versions. `BubV2AdvanceEvent` stores the idempotent request/receipt and payload hash. The scheduled time is separate from the authorization time. No authorization creates a learner completion, score or financial transaction.

Snapshots calculate effective openings without writing. Before its opening, task content stays hidden. An explicit authorized activity command materializes due releases in its transaction, using the effective scheduled opening rather than consuming time from an earlier MC click. The existing run fence serializes this with deletion, roster changes and competing commands. Original due access is materialized before an opened-session team move so the existing access-retention rules can carry it safely.

The V2 snapshot exposes `scheduledReleases` only for the user's permitted groups, with scheduled earliest opening, effective opening, deadline and dependency/insufficient-time status. It does not expose another group's work or private assessment. Each existing activity snapshot continues to enforce its own personal and browser restrictions.

## Verification

Tests cover the complete scheduled sequence, missing originals, late prerequisites, full demonstration/quiz windows, MC scope, CC approval, versions, HTTP role/origin checks, concurrent retry idempotency, protected late breaks, old-session rejection, legacy pre-start guards and unchanged balances/V1 user fields. Broader V2 and V1 regressions and a production build are required before handover. Evidence is saved in `tmp/v2-advance-phase1-*.log`.

Verification completed locally: **234 V2 tests passed**, **52 V1 Day 1 tests passed**, and the production build passed. The latest **16 focused checks** overlap the broad suite and include the additional late-start, HTTP and legacy-record assertions. The built-server real-password rehearsal passed **60 HTTP checks**, including MC advance opening/SOD authorization, replay and future Player access remaining closed. All database data used for these checks was disposable. Logs: `regression`, `v1`, `final-focused`, `http` and `build` under the evidence prefix above.

Phases 2 and 3 are now complete locally: explicit individual/bulk MC controls, Player timing messages and end-to-end rehearsals. See [the UI and acceptance handover](version-2-day-1-advance-release-phase-2-3.md) for navigation and current verification evidence. The counts above remain the historical Phase 1 results.
