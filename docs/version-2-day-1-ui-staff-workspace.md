# VOW V2 Day 1 staff workspace

18 December 2026

This change restructures CC and MC Day 1 after session selection or preparation. Player's gamer view is deferred. It reuses the VOW theme, navigation frame, panels, buttons and accessible modal rather than introducing a new UI library.

## Navigation

Choose **VOW 2.0 · Day 1**, then select or prepare the session. The initial view is a compact overview. **Change session** opens a session chooser instead of leaving the entire session list above every task.

| Role | Section | Work available |
| --- | --- | --- |
| CC | Overview | Separate readiness cards for induction, Forest, Daily Five and rubric/rewards. Open the card to configure its content. |
| CC | Content → Day 1 basics | Schedule, handbook/SOD, four genres with three scenarios each. Select a genre, then one scenario. Save and approve the saved revision explicitly. |
| CC | Content → Forest | Choose Network, Cache, Connection, Discussion or Exploration. Save and approve the complete pack. |
| CC | Content → Daily Five | Choose one worked example or question. Two examples and five questions remain in the same saved pack. Answer equivalents stay private. |
| CC | Groups | Paginated prepared group membership and assigned MCs. |
| CC | Reviews | Search/select a learner, then conversation usability, Forest evidence, Daily Five results or private assessment. Question Quest corrections and EOD/private notes remain accessible here. |
| CC | Rewards | Configure rubric/rules, review submitted mastery evidence, reconcile rewards or inspect paginated transactions. |
| MC | Today | Selected group, induction/discovery counts and links to releases or learners. |
| MC | Learners | Search/select a learner in the selected group, then induction support, discovery, Forest, Daily Five or browser approval. |
| MC | Releases | Choose induction/SOD, Forest stages or examples/quiz. Server timing and approval gates still determine which actions are available. |
| MC | Questions | Group competition release, private help/replies, judgments and consented public selection. |
| MC | Close day | EOD release, evidence notes and operational group closure. Pending private marks remain pending. |

## Interaction details

- Only the selected working sections participate in layout. A section mounts when first visited and remains hidden/inert after leaving it, retaining in-memory drafts. Polling and Refresh do not switch the selected task.
- Switching sections retains drafts. Changing learner/group, session, college/cohort or leaving the page checks for unsaved work. Saving updates the existing server revision; stale-edit conflicts retain the existing explicit recovery controls. Server-frozen content continues to load its approved saved revision.
- Cancelling a staff form or explicitly loading the saved draft clears that task's unsaved warning. Search text is not treated as an unsaved staff note. Learner/group selectors visibly disable during a pending refresh or save, and MC's initial learner belongs to the displayed group regardless of enrollment order.
- Routine guidance uses labelled info buttons and the existing modal with focus management, Escape and focus restoration. On small screens, the session info control becomes an accessible icon button.
- Readiness warnings show a count and an explicit button for the complete missing-requirements list. Errors, read-only status, approval confirmations and financial confirmations remain visible in their relevant task.
- Yellow is reserved for missing requirements. Informational and successful status messages use the normal VOW surfaces.
- Rosters, groups, staff questions and account history are paginated. The page scrolls naturally within the chosen task; the full-day stack is removed from staff screens.

## Preservation and validation

No API, database model, migration, account rule or timing rule changed. V1, the four genres and separate V2 energy/credit/reward accounts are retained. The test harness uses disposable databases and fixtures; it does not reset or release anything in `college-for-test`.

The extracted staff editors retain the existing command identifiers for idempotent retries. Induction commands keep their original exact payload shape. No service validation was relaxed to accommodate the new layout.

| Verification | Result |
| --- | --- |
| Combined V2 regression suite plus college routing and both V1 database regressions | 121 passed, 0 failed. Includes the 25-learner Day 1 command sequence, immutable evidence, timings, account isolation, corrections and rewards. |
| Focused component checks | 33 passed. Includes all scenario/question selectors, frozen/read-only forms, role overviews, readiness and group/learner projections. These overlap with the regression suite. |
| Real-password tenant HTTP checks | 25 passed, including authorization, tenant boundaries, revoked access and V1 record/balance preservation. |
| Real-password browser navigation and responsive staff acceptance | 86 passed. CC, MC and unchanged Player navigation; draft retention and guarded scope changes; info-dialog focus/Escape; pending-refresh selectors; 1440, 1024, 768, 390 and 320px staff layouts. |
| Content/induction/cancelled-note browser rehearsal | 34 passed, including saved/approved content, actual MC opening/SOD release, Player receipts and cancellation without a database resolution. |
| Discovery/support browser rehearsal | 46 passed, including genre choice, pinned timer/evidence, MC technical support and CC usability review. |
| Daily Five/browser pairing rehearsal | 66 passed, including example/quiz releases, main-game approval, companion denial, preserved answers, equivalent-answer review, expiry review and browser transfer. |
| Question Quest/private review/closure rehearsal | 68 passed, including uncertain-receipt recovery, credits/corrections, truthful EOD, closure, private assessment and once-only/compensating rewards. |
| Production build | `next build --webpack` passed with `CODEWILD_BUILD_CHECK=1`. |
| V1 source preservation | All 696 tracked application files in the pre-change snapshot retain their SHA-256 hashes. Existing unrelated workspace changes were preserved. |

Browser suites repeat some setup assertions; their counts are not a count of unique test cases. They use disposable clock/stage fixtures where needed. The separate 25-learner service acceptance traverses the actual Day 1 command sequence. No client runtime errors were recorded in the successful browser runs.

Evidence: `tmp/bub-v2-ui-phase2-regression.log`, `tmp/bub-v2-ui-phase2-components.log`, `tmp/bub-v2-ui-phase2-build.log`, and the `results.json` files under `tmp/bub-v2-tenant-http`, `tmp/bub-v2-ui-phase1`, `tmp/bub-v2-phase2-browser`, `tmp/bub-v2-phase3-browser`, `tmp/bub-v2-phase5-browser` and `tmp/bub-v2-phase8-browser`. The UI acceptance harness retains its original Phase 1 output directory name.

Staff workspaces pass local automated acceptance. Player redesign remains deferred as requested. Hosted deployment and a human rehearsal in `college-for-test` are separate from these local checks; no live session was opened or altered.

## Panel and dialog spacing follow-up

Staff panels now wrap their contents in a padded body, aligned with the shared VOW heading. Text fields, editor tabs and action buttons have 24px insets on desktop and 16px side insets on small screens. V2 info, readiness and session dialogs use a dedicated padded body, including portalled dialogs. Quest and closure panels use the same staff wrapper; Player presentation and shared V1 panel/modal components remain unchanged.

Verification: 23 component checks, 101 browser/navigation/spacing checks, 25 tenant HTTP checks and the production build passed. Browser checks measure actual field/button insets at 1440, 1024, 768, 390 and 320px, including mobile session-dialog buttons and modal focus/Escape. All 696 tracked application source hashes still match the preservation snapshot. Evidence is in `tmp/bub-v2-spacing-components.log`, `tmp/bub-v2-spacing-browser.log` and `tmp/bub-v2-spacing-build.log`; screenshots include `tmp/bub-v2-ui-phase1/cc-schedule-spacing.png` and `tmp/bub-v2-ui-phase1/cc-info-mobile.png`.

## Schedule editing and actionable requirements

Draft schedule date/time inputs now preserve native keyboard edits and partially entered segments during renders, with explicit **Choose date** and **Choose time** buttons. Saved/reloaded values still synchronise, and opened/closed days remain read-only with a visible explanation. The backend schedule lock was not changed.

Day 1 missing requirements are grouped into schedule, handbook/SOD and the affected genres. The modal shows one selected section instead of a full vertical list. Each issue has an Edit button that closes the modal, selects the correct editor/genre/scenario and focuses the missing field. Local progress uses the existing readiness rules and trims content like the save service. The modal distinguishes unsaved progress from saved approval readiness; approval still requires saving and explicit review. Other pack requirement lists are limited to four entries per page.

Verification: 27 component checks, 111 authenticated browser/navigation checks and 25 tenant HTTP checks passed, along with the production build. Browser checks exercise real native keyboard edits to both date and time, retention through Refresh, persistence through the authenticated API, exact scenario/handbook focus, live progress and the grouped modal at 390px/320px. Evidence: `tmp/bub-v2-requirements-components.log`, `tmp/bub-v2-requirements-browser.log`, `tmp/bub-v2-requirements-build.log` and `tmp/bub-v2-ui-phase1/cc-requirements-320.png`. Tests use disposable data, not `college-for-test`.

## Native typing regression

Reproduced the reported failure with actual browser text entry: the first keystroke in an editable CC handbook field was restored to its old value. The staff workspace updated React state during the input capture phase to show an unsaved warning, causing a parent render before the controlled field's change handler could finish. Earlier browser helpers set DOM values programmatically and missed the native event timing.

The unsaved-navigation ref now updates immediately, while the visual state update is deferred to a new browser task, once per dirty pane. A microtask is insufficient because it can run between native capture and bubble listeners. Save, cancellation and context-change guards retain their existing behaviour. No permissions or intentional opened/released content locks were relaxed.

Verification: the new native typing probe fails against the previous build and passes after the fix. Passed 34 component checks, 115 real-password browser/navigation checks, 25 tenant HTTP checks, the 68-check final workflow and the 66-check Daily Five workflow, plus the production build. The workflow field helper now uses real browser text insertion and selection for text, textarea and numeric inputs, including MC support notes, CC content, private assessment and reward configuration. Native checkbox keyboard toggles are also verified. Evidence: `tmp/bub-v2-typing-before.log`, `tmp/bub-v2-typing-after.log`, `tmp/bub-v2-typing-components.log`, `tmp/bub-v2-typing-flow8.log`, `tmp/bub-v2-typing-flow5.log` and `tmp/bub-v2-typing-build.log`.
