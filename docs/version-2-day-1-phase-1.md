# Version 2 Day 1: first frontend phase

Status: implemented and verified locally. The [delivery plan](version-2-day-1-delivery-plan.md) covers the complete frontend/backend/database journey. This phase connects the isolated foundation to CC, MC and Player screens; it does not implement the remaining classroom activities.

## Delivered

- A separate `/bub-v2/day1` workspace with explicit entry links in the existing MC/Player workspace and selected-cohort CC CMS navigation. It does not reuse the Version 1 game snapshot or energy header.
- CC loads the authorised cohort's named learners/MCs, reviews suggested groups of five, moves learners using explicit group buttons, assigns MCs and saves a session with its opening accounts. Validation, disabled-submit states, transaction receipts and retry protection use the real backend.
- MC selects a saved session and reads only assigned groups, scoped learners and group balances.
- Player selects an assigned session and sees their energy, group credits, named group/MC and opening receipts. Another learner's energy is not projected to the Player.
- The four retained genres, the agreed three-scenario/random-assignment design, and the 30-credit stake/+50 Good rule are explained in the workspace. Classroom activity controls and spending remain unavailable until their implementation phases.
- The Day 1 timeline is clearly labelled **Awaiting release**. It is an orientation overview, not a claim of playable discovery, Forest, Daily Five or EOD.
- Loading/error/empty/waiting/success states, responsive layout, keyboard focus, labelled controls and mobile portrait access. New controls use buttons and visible sections, with no selects/disclosure triangles.
- Foreground refresh with request-generation checks, no private browser-storage cache, background privacy hiding and account clearing for both college and global CC sign-out. A late response cannot restore cleared private state.

## Integration boundaries

New preparation options are served by the CC-only `GET /api/v2/bub/day1?view=setup`. Responses contain names/IDs, not credentials, emails or private assessments. Existing account snapshots now include names only for people in their scoped groups.

The new page supports college portal URLs such as `/c/<college>/bub-v2/day1`. Selected global CC workspaces use the authenticated college/cohort context and matching CC API prefix. Query parameters select a context but do not authorise access; existing session checks still decide that.

Existing Version 1 routes and calculations retain their meanings. Changes to shared UI are additive navigation entries, permission to route the new college page, and a portrait-orientation exception limited to the new Version 2 route. Version 1 landscape enforcement remains in place. Dark field styles are overridden only inside the Version 2 component.

## Verification evidence

- Production build passed; the new page and API are dynamic routes. Build evidence: `tmp/bub-v2-workspace-build.log`.
- The final regression run passed **115 tests, 0 failed, 0 skipped**, recorded in `tmp/bub-v2-workspace-tests.log`. It includes the Version 2 database/API tests, role-specific component tests and Version 1 scheduled baseline, original Level 1/retry, research, release, Quest/discussion and energy regressions, plus landscape behaviour.
- The authenticated local browser rehearsal passed **15 checks** against a disposable 25-learner/five-group database. It exercised real CC form submission and persisted accounts, MC/Player views, desktop/mobile layouts, 320px overflow checks, reload without reallocating balances, sign-out clearing, no client runtime errors and unchanged Version 1 user records.
- Browser results: `tmp/bub-v2-workspace-browser/results.json`. Screenshots: `cc-preparation-desktop.png`, `mc-desktop.png`, `player-mobile.png` and `player-journey-mobile.png` in that directory.

The browser rehearsal found and repaired the inherited portrait-orientation gate that initially hid the V2 mobile screen. It also identified inherited dark form fields; the corrected screenshots were inspected. A test-harness wait was corrected to wait for hydration before clicking the reloaded session button.

These are local Phase 1 results, not evidence of a complete 240-minute classroom journey, physical-device UAT or hosted acceptance. No production cohort was prepared, migrated, reset or released.

## Repeatable focused tests

```powershell
npm run test:v2:day1
```

This uses the existing disposable MongoDB test runner for Version 2 foundation, scope, preparation and component checks. It does not load the real cohort database.

For the production-build browser rehearsal on this Windows workspace:

```powershell
$env:CODEWILD_BUILD_CHECK = '1'
node node_modules/next/dist/bin/next build --webpack
npm run test:v2:day1:browser
```

The browser script uses installed Chrome, a dedicated test profile, port 3198 and a disposable MongoDB replica. It does not use the user's normal browser profile or production database. Run against the latest `.next-check` build; Chrome may require execution outside the restricted sandbox on this host.

## Next executable phase

Phase 2 adds the real CC content/release workflow: cohort schedule, versioned Gamer Code/BUB content, twelve reviewed scenarios, readiness validation and approval. It then adds MC day opening/SOD release and Player check-in/acknowledgement receipts. That phase must preserve this foundation and include database/API tests and observed browser actions before it is marked complete.

Later phases cover the independent timer/evidence journey, Forest/connection, Daily Five, credit spending/judgement, EOD and private assessment. The baseline /34 criteria and seed amounts remain unspecified; keep their dependent scoring/payouts pending rather than invent them.
