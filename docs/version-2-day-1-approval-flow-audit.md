# V2 Day 1 approval-flow audit

Compared both supplied Day 1 visual walkthroughs with the current backend gates and staff navigation. The sources divide **CC approval**, **MC release/facilitation**, and **player submission**. They do not require CC to approve each click or every response before the learner can continue.

The colour walkthrough explicitly states on page 5 that evidence verification may be asynchronous and baseline marking need not block the class. Page 8 assigns EOD release and operational closure to MC while marking remains pending. The 240-minute walkthrough describes the same division.

| Stage | CC responsibility and current navigation | MC / Player operation | Current enforcement |
| --- | --- | --- | --- |
| Session preparation | CC prepares roster, groups and assigned MCs | Learners see their own enrolment | CC-only preparation and scoped access |
| Schedule, handbook, SOD and discovery source | Content → Day 1 basics → review and approve the saved revision | MC opens the day and releases SOD; Player checks in, reads and acknowledges | MC cannot open an unapproved revision; pre-opening edits invalidate approval; opened content is frozen |
| Independent discovery | Reviews → Conversation usability → explicit evidence review | Player selects, starts, saves and submits; MC records technical support | Original evidence and receipt are retained; submission can progress while usability/marks remain pending |
| Network, Cache, connection and discussion | Content → Forest → approve the content pack | MC releases Forest, connection and discussion in order; Player submits individual originals | Approved pack, group scope, stage times, protected break and required originals are enforced |
| Worked examples and Daily Five | Content → Daily Five → approve both examples, all five questions and answer equivalents | MC releases each stage and approves the main-game browser; Player submits answers | Unapproved packs and companion answer entry are blocked; unreleased questions/keys remain private |
| Question Quest | CC handles disputes/corrections under the agreed rules | MC releases competition, judges eligible questions and selects a consented public question | Ordinary help is free; competition stakes and Good awards have audited, idempotent V2 credit events |
| Baseline marks | Rewards → Rubric and rules, then Reviews → Private assessment | CC saves and explicitly approves the assessment | Approved rubric, original submission and a human USABLE conversation review are required before final baseline approval |
| Mastery, seeds and trophies | Rewards → Mastery review / Settlement | CC reviews evidence and settles eligible awards | Human mastery review requires submitted evidence; payouts require an approved policy and eligible evidence; settlement cannot pay twice |
| EOD and class closure | CC reviews outstanding issues and private marking | MC releases EOD and closes at the approved class end; Player submits a truthful reflection | Pending assessment does not block closure; future days stay locked |

## Interpretation and boundaries

- CC approves each content pack/version, not each individual player's check-in, acknowledgement, draft or answer. A saved draft is not approval.
- Each Forest topic/example/question is covered by its approved pack. MC still controls separate timed releases; approving a pack does not make all its contents immediately visible.
- Provisional objective grading and MC's scoped accepted-equivalent review operate under CC-approved question keys. Final private baseline approval and reward settlement remain CC-controlled. Adding a CC click after every answer would change the described workflow.
- Forest/Daily Five/rubric approvals are separate. Approval of Day 1 basics permits induction, but does not approve a later content pack. The UI already exposes these separate readiness states on CC's Overview.
- Preserve the user's subsequent decisions: seven random predefined genre offers with optional custom scenarios, accepted `/c/` links with pending human review, fixed 30-credit stake/+50 Good policy, separate V2 accounts, and no automatic next-day unlock. The audit does not restore superseded draft requirements.

No missing mandatory CC approval gate was identified in this comparison. No extra per-task approval block was added. **All 60 targeted approval/lifecycle tests passed**, including a 25-learner Day 1 command sequence, role/assignment checks, approval invalidation on edits, release timing, explicit private assessment approval, reward settlement and closure with pending marks. Evidence: `tmp/bub-v2-approval-flow-audit.log`. Tests use disposable server times to traverse the 240-minute sequence, not a real four-hour classroom/browser session. No application code, real college progress, V1 behaviour or V2 balances were changed by this audit.

Backend references: `lib/bub-v2-day.js`, `lib/bub-v2-discovery.js`, `lib/bub-v2-forest.js`, `lib/bub-v2-daily.js`, `lib/bub-v2-quest.js`, `lib/bub-v2-completion.js`. Staff navigation: `components/BubV2StaffWorkspace.js`.
