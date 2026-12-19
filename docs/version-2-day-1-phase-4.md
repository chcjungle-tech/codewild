# VOW 2.0 Day 1 — Phase 4

Status: implemented and verified locally at `/bub-v2/day1`: protected break, released Network/Cache research, individual connection response, group discussion, separate supported revisions and factual staff feedback. Daily Five, competition credit transactions, EOD and final assessments remain later phases. No production cohort was prepared, changed or released.

## Approved timing and participation

The user explicitly selected a full ten-minute break after a late starter finishes discovery, with the class end unchanged. For an ordinary learner the break is class minutes 135–145. For a later discovery finish it begins at the later of minute 135 and the actual submission/deadline; Forest participation waits ten minutes after that. Existing discovery starts/deadlines are not paused, compressed or extended. If no class time remains after the personal break, learner submissions stay unavailable; staff must resolve catch-up separately.

Forest can be released from minute 145, connection from 165 and discussion from 170. Each MC releases only their assigned groups. A release for one group does not release another group's activities. Neither pending baseline marking nor a missing baseline score becomes zero or blocks later teaching; an active individual discovery window and its protected break are respected.

After a learner explicitly opens a Forest item or starts an activity response, a fresh independent discovery baseline is blocked for staff resolution. This prevents an obvious fresh-baseline-after-teaching path while preserving all previously started attempts, original deadlines and evidence. The block does not claim that a visit proves understanding.

## Content and release contract

- CC saves an independent Forest content pack: Network research prompt, Cache research prompt, Connect the Dots prompt, separate discussion/clarification guide, and zero to six optional exploration cards.
- Drafts may be incomplete. Approval requires complete reviewed content and a note; a changed save creates a new revision and invalidates approval.
- MC receives the approved briefing only. Players do not receive unapproved prompts, another group's releases or a discussion guide before their own group's discussion release.
- The first group Forest release freezes the pack for every group. No post-release content amendment is inferred. Existing open Day 1 handbook/scenario content is not rewritten to configure Forest.
- Connection is available to a learner only after their own original Network and Cache responses and their group's connection release.
- Discussion release requires every enrolled learner in that group to have original Network, Cache and connection responses. Pending originals are shown to staff, not assigned a score or silently waived. A missing learner may therefore hold their group's discussion; no exemption rule was invented.

## Evidence, feedback and optional exploration

Learners can save partial text drafts and submit original written explanations without speaking publicly. Saved draft versions reject conflicting edits from another tab; the UI keeps local text and provides explicit saved-draft recovery. Original submissions are immutable and have server receipts. Identical requests do not create a second original.

Once group discussion is released, learners can save and submit supported revisions. These append evidence and update the latest supported view; the original text, evidence ID and timestamp remain unchanged. MC/CC feedback references an existing original or supported evidence record and is saved separately, after discussion. Learners see their own responses/feedback only. Staff receive submitted evidence within their assigned scope, without private in-progress draft text. Learner writes and activity feedback are inside the class window; released material and saved evidence remain readable afterward.

Opening a core concept or optional exploration card records at most one discovery per learner/item. It is a visit receipt, not proof of understanding, grading or mastery. Discovery receipts expose `rewardStatus: NOT_CONFIGURED` as a future eligibility hook. No seed amount, seed payout, energy spend, credit transaction or speculative score is introduced. Optional cards are never required during the break.

## Backend and database

The V2 endpoint adds `forest-content-save`, `forest-content-approve`, `forest-release`, `forest-discover`, `forest-save`, `forest-submit` and `forest-feedback`. Commands require current `runId`, Day 1 `contentVersion`, Forest `packVersion` and bounded `requestId`. Responses use explicit `activity`, `kind` (`ORIGINAL`/`SUPPORTED`) and `draftVersion`; feedback names its target learner and submitted evidence ID. Release commands name the currently assigned group and stage.

Seven tenant-local V2 collections were added: `cwBubV2ForestPack`, `cwBubV2ForestContent`, `cwBubV2ForestRelease`, `cwBubV2ForestResponse`, `cwBubV2ForestEvidence`, `cwBubV2ForestDiscovery` and `cwBubV2ForestEvent`. Unique indexes and the existing V2 transaction fence serialize releases/submissions, deduplicate visits/commands and prevent response overwrites. Audit failure rolls back feedback/evidence. Current role, permissions, group assignment and enrolment are rechecked; clients cannot supply actor identity, timestamps, scores, rewards or another learner's original response.

The existing VOW logo, expedition theme, fonts, Panel/Badge and button patterns are reused. Forms and evidence use visible sections, labelled fields and explicit buttons; no dropdown section controls or native disclosure triangles are added. Version 1 code and data are not migrated or edited for this phase.

## Repeatable verification

- Selected regression gate: **177 passed, 0 failed, 0 skipped**, including the V2 suite and selected V1 regressions.
- Production build passed.
- Authenticated Phase 4 browser rehearsal: **44 checks passed**, with zero client runtime errors. CC configuration/approval, MC scoped release, Player originals/draft reload, discussion, separate revision, optional visit and feedback were exercised. Released pack freeze, unchanged balances/V1 records and 390px/320px overflow checks passed.
- The Phase 3 authenticated discovery browser regression also passed **46 checks** against the same build (`tmp/bub-v2-phase4-discovery-browser.log`), covering genre selection, pinned timer/scenario, draft conflict recovery, original evidence, technical support and CC usability review alongside the new Forest panel.
- CC, MC and Player screenshots were inspected in `tmp/bub-v2-phase4-browser/`. The browser test's initial asynchronous-field wait was corrected; the final rehearsal passed against the unchanged production build.

```powershell
npm run test:v2:day1
$env:CODEWILD_BUILD_CHECK = '1'
npx next build --webpack
npm run test:v2:day1:phase4:browser
```

Database tests cover both class and personal break boundaries, late discovery finish, approved versus private content, version conflicts, current MC group scope, exact original/connection/discussion ordering, immutable originals, separate feedback/revisions, rollback, unique optional visits, revoked permissions, class end and unchanged V1/V2 balances. A 25-learner concurrent fixture submits 75 originals and 25 supported revisions with one optional discovery each.

The browser rehearsal uses local Chrome, a production build and disposable fictional users. It exercises real CC pack configuration/approval, MC group releases, Player response draft/reload, both core originals, original connection, supported revision, optional exploration, MC feedback and mobile layout. Other fictional members of the target group submit through the real backend service to satisfy the discussion gate; the browser does not claim that all 25 users were operated manually. Break boundaries and concurrency are verified by database tests rather than waiting a real class period.

Evidence paths: `tmp/bub-v2-phase4-regressions.log`, `tmp/bub-v2-phase4-build.log` and `tmp/bub-v2-phase4-browser/`. This is local automated acceptance, not hosted deployment or physical classroom UAT. The two previously documented V1 database regression failures remain unresolved and are excluded from the selected regression gate; the whole repository suite is not claimed green.
