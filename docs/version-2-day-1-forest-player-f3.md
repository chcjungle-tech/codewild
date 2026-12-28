# VOW forest journey — F3

The connected V2 Player page now presents the later Day 1 activities as forest locations. No database schema, release policy, timer, assessment rule or reward amount changes in this phase.

## Locations

- **Rest clearing:** forest campsite, saved-discovery receipt, protected countdown and actual break times. An expired draft is identified as unsubmitted. The class end does not move.
- **Knowledge grove:** explicit Network, Cache, Connection, Discussion and Exploration buttons; full-width prompts and response workspace. Original receipts remain separate from supported revisions and mastery review. Players discover their own examples.
- **Campfire:** separate top-view map marker and direct navigation to the Discussion tab. It remains locked until the authorized snapshot includes the discussion guide. The waiting dialog uses the Discussion timing rule, not the earlier Forest opening. The scene shows only the Player's three original-response receipts; it does not invent group progress or mark discussion complete merely because it was released.
- **Guide's clearing:** two individually released examples, ten-minute windows, approved MC walkthroughs and an explicit unscored label. No private quiz answer key is rendered.
- **Challenge clearing:** actual browser approval, saved-answer and submission states. The existing group deadline, companion boundary, five retained editors and submission confirmation remain in effect.
- **Base camp:** reflection, saved day summary and actual seed/trophy accounts or Pending. Visiting the rewards scene does not settle rewards.
- **Ranger's station:** optional Help and Question Quest panel with the free-help and competition prices intact. It is not a required progression checkpoint.

## Navigation and motion

The overhead trail and checkpoint list contain twelve visual locations. The backend still uses its original eleven checkpoint groups: Forest and Discussion share the existing Forest controller. All visible numbering follows the twelve-location map. Clicking a released Campfire marker selects the real Discussion view without changing saved evidence or bypassing prerequisites.

The explorer moves along the trail when the current stage changes, and small local movements reflect topic, example, question and EOD-section navigation. Motion changes only presentation. It never submits, spends funds, marks mastery or starts a clock. Device reduced-motion preferences and the existing Player setting still apply.

The existing protected PC gate remains in place. Form drafts remain mounted across topic changes and map navigation. Version 1 is unchanged.

## Verification

Use `npm run test:v2:player:forest:chapters` after the verification production build (`CODEWILD_BUILD_CHECK=1`). It creates disposable CC/MC/Player data and uses scoped class-time fixtures. No live college schedule or system clock is altered.

The rehearsal covers the complete early flow, advance release gates, break, independent originals, locked/unlocked Campfire navigation, examples, browser pairing, Daily Five, EOD, rewards remaining pending, optional help, roster transfers, closure and phone blocking. Each new activity scene is captured at 1440 × 900, 1280 × 720 and 1024 × 600, with draft-retention and privacy checks.

Local evidence is recorded in `tmp/v2-forest-f3-*.log` and `tmp/v2-forest-f3-connected/`. Hosted and human visual acceptance remain separate. No real college-for-test progress is reset or advanced, and no push or deployment is performed by this work.

## Completed local checks

| Check | Passed | Evidence |
| --- | ---: | --- |
| V2 regression suite | 252 | `tmp/v2-forest-f3-regression.log` |
| V1 Day 1 regression suite | 52 | `tmp/v2-forest-f3-v1.log` |
| Full connected forest browser rehearsal | 87 | `tmp/v2-forest-f3-connected/results.json` |
| Final focused scene / rendering checks | 25 | `tmp/v2-forest-f3-focused-final.log` |

The final production build passed: `tmp/v2-forest-f3-build-verified.log`. The focused checks overlap the regression suite and are not added to the total of 304 regression checks. The final browser evidence is `tmp/v2-forest-f3-browser-verified.log`.

Visual review corrected two presentation issues before final acceptance: Campfire no longer inherits the original-response Saved badge, and compact headers leave more room for activity controls. The final browser run explicitly verifies that released discussion is not labelled as a saved completion. Scene screenshots are named `p3-rest-clearing-*`, `p3-knowledge-grove-*`, `p3-campfire-*`, `p3-guide-clearing-*`, `p3-challenge-clearing-*`, `p3-base-camp-*` and `p3-ranger-station-*` in the browser evidence directory.

Use the regular **Player → V2 Day 1** page in college-for-test to review the redesign. Existing receipts and attempts resume normally. F4 remains for the final accessibility, responsive, animation/performance and hosted/human acceptance polish.
