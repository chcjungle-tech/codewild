# VOW 2.0 Day 1 — Phase 2

Status: Phase 2 implementation complete locally at `/bub-v2/day1`, including the remaining MC briefing and audited induction-support flow. No live cohort was opened or migrated. Phase 3 discovery and later Day 1 activities remain unavailable.

## Implemented behaviour

- CC configures the class date, start time and timezone, Gamer Code, Day 1 handbook chapter, SOD and exactly three scenarios for each retained genre: Automobiles, Nature, Economics and Space.
- Incomplete drafts can be saved. Approval requires a complete pack, 12 scenarios with distinct prompts within each genre, explicit review and an approval note. Every changed save creates a revision and invalidates earlier approval.
- An assigned MC can open the approved day within its saved 240-minute schedule. Opening freezes the content and schedule. MC explicitly releases the approved SOD after induction, at or after minute 35; it never releases automatically.
- Players check in, open/read the handbook and explicitly acknowledge understanding, then read and acknowledge the actual released SOD. Server receipts retain the content version, release identity and original timestamps across reloads/retries. Waiting creates no penalty.
- CC/MC see only their authorised learner register. MC and Player responses never include the private scenario prompts. Random assignment belongs to Phase 3.
- Assigned MCs preview the approved Gamer Code, BUB chapter and SOD before opening/releasing. Unapproved drafts remain CC-only; Players do not receive the staff briefing or unreleased SOD.
- CC and assigned MCs record and resolve induction support notes for access, technical or late-arrival problems. Notes are staff-only, scoped to assigned groups, retain server timestamps and actor attribution, and create once-only audit events. Staff can finish documenting a resolution after the class window. These records do not fabricate attendance/acknowledgements, extend time or change balances. Learners complete their own steps.
- Read-only staff receive no editing/support controls. When MC opens the day while a CC has unsaved local edits, the editor switches to the actual approved frozen revision.
- The UI uses the existing VOW logo, expedition theme, fonts and shared Panel/Badge/button patterns. Tabs and visible controls replace dropdown section controls. VOW is the application name; BUB remains the Day 1 stage name.

## Backend and database

The existing V2 endpoint accepts `content-save`, `content-approve`, `day-open`, `sod-release`, `check-in`, `handbook-view`, `handbook-ack`, `sod-view`, `sod-ack`, `induction-issue-open` and `induction-issue-resolve`. Commands require a saved `runId` and current `contentVersion`; acknowledgement commands also require their explicit confirmation or SOD release ID. Opening a support issue requires a bounded `requestId`, enrolled `userId` and factual `reason`; resolution requires its saved `issueId` and resolution `reason`. Identical retries return the original receipt; conflicting reuse cannot overwrite notes. Timestamps and actor identity are server-controlled.

Five additional tenant-local V2 collections hold day state, immutable content revisions, learner receipts, support records and audit events: `cwBubV2Day`, `cwBubV2ContentRevision`, `cwBubV2LearnerDay`, `cwBubV2InductionIssue` and `cwBubV2DayEvent`. Unique identities, transactions and a V2-only concurrency fence prevent duplicate receipts and competing approval/opening updates. Audit failure rolls back the action, including support resolution.

Version 1 rules, APIs and saved assignments are not migrated. V2 energy accounts, credit accounts and ledger are unchanged by induction. The opening balances remain five learner energy and 500 group credits. Branding corrections are presentation-only. Existing internal routes, database keys and historical source labels retain their identifiers for compatibility.

## Verification and repeatable checks

Before the VOW UI revision, 128 regression tests passed with zero failures/skips, the production build passed and 27 authenticated browser checks passed. These cover incomplete/stale drafts, approval invalidation, schedule guards, permission revocation, transactional rollback, concurrency, confidential content, acknowledgement ordering, duplicate retries, V1 preservation and 25 concurrent learners completing induction without changing balances.

After applying the existing VOW UI and branding, the focused suite passed **33 tests, zero failures/skips**, the production build passed and the authenticated browser rehearsal passed **28 checks**. Desktop and mobile screenshots were inspected for readable fields, receipts and controls. The extra browser check verifies VOW branding and the existing expedition theme.

A broader existing-suite run also exposed an academy test-output assertion in `tests/academy-individual.test.mjs:107`: its child test reports 50 passing checks using the current Node reporter, while the wrapper expects the TAP string `# tests 50`. A separate targeted rerun reproduced the mismatch. That broader run was stopped and is not reported as passing. No academy application logic or existing test was changed to hide it.

### Phase 2 completion verification

- The final focused unit/component/database suite passed **37 tests, 0 failed, 0 skipped**. Evidence: `tmp/bub-v2-phase2-completion-focused.log`.
- The final Phase 2 browser rehearsal passed **33 checks**, including actual MC briefing preview, saving/resolving a support issue, no fabricated learner receipts, support/SOD privacy, frozen-revision recovery, existing VOW styling and V1 preservation. Screenshot: `tmp/bub-v2-phase2-browser/mc-induction-support-desktop.png`.
- The production build passed after the application changes. Evidence: `tmp/bub-v2-phase2-completion-build.log`.
- A selected 132-test regression run finished with **130 passed, 2 failed, 0 skipped**. All V2 tests passed. The two failures are in existing V1 tests: `level-one-database.test.mjs:339` expects 125 replay XP but receives 150, and `research-choice-database.test.mjs:84` expects `level-one-v1` but receives the existing `level-one-single-research-v2` policy. Those tests exercise existing V1 code, which this completion did not modify. They are recorded as unresolved existing-workspace regressions; the full regression run is not green. Evidence: `tmp/bub-v2-phase2-completion-regressions.log`.
- New tests cover concurrent/idempotent support, wrong-role/assignment rejection, revoked write access, stale revisions, audit rollback, after-window documentation, privacy between MC groups in the same run, read-only UI and unchanged V1/V2 accounts and learner receipts.

Run focused unit/component/database tests:

```powershell
npm run test:v2:day1
```

Build and rehearse the authenticated UI against disposable MongoDB and fictional accounts:

```powershell
$env:CODEWILD_BUILD_CHECK = '1'
npx next build --webpack
npm run test:v2:day1:phase2:browser
```

The browser rehearsal exercises actual CC authoring/approval, MC opening/SOD release and Player check-in/acknowledgements. It checks desktop, 768px tablet, 390px/320px mobile, reload, sign-out, private prompt exclusion and V1 preservation. Results and screenshots are written to `tmp/bub-v2-phase2-browser/`. This is local automated acceptance, not hosted deployment or human classroom acceptance.

## Remaining phases

There is no post-opening amendment workflow, baseline attempt, scenario assignment, activity submission, energy spend or credit stake/award command in Phase 2. Those are outside this phase. Existing content is deliberately frozen on opening; later correction rules require a separately audited workflow. CC must supply/review real handbook and scenario content; synthetic test text is confined to disposable test fixtures.
