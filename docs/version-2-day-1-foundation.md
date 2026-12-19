# Version 2 Day 1 foundation

Implemented locally: explicit Version 2 programme preparation, isolated learner enrolments, group membership, energy accounts, Question Credit accounts and opening history. This is the first slice of the [Day 1 plan](version-2-day-1-implementation-plan.md), not the complete classroom workflow.

## What is available

- A CC explicitly prepares a Version 2 run for their current college/cohort. Existing cohorts and learners are not automatically converted.
- Automobiles, Nature, Economics and Space are saved as the run's four genres. Preparation does not assign a question, enable genre exclusivity or decide the outstanding one-versus-three-scenario policy.
- Each enrolled learner receives a separate Version 2 energy account at 5. Each temporary group receives a separate Question Credit account at 500.
- Run creation, groups, enrolments, accounts, opening ledger events and the preparation audit event commit in one transaction. A failure rolls everything back. Retrying the same preparation does not allocate again; changing a prepared run's payload is rejected.
- Each group explicitly names an active cohort MC. All active cohort Gamers must appear exactly once, in groups of one to five. Group sizes do not determine genre allocation in this foundation.
- A learner reads their energy and their own group's credits. An MC reads only assigned groups and their learners. CC reads the current cohort. All reads recheck the active account, account version, password setup and applicable staff permission.
- Reads never create or replenish accounts. The default selector remains Version 1; the Version 2 run ID must reference a saved authorised run.

## Version 1 preservation

Version 2 uses six new tenant-local collections: `cwBubV2Run`, `cwBubV2Enrollment`, `cwBubV2Group`, `cwBubV2Account`, `cwBubV2Ledger` and `cwBubV2Audit`. The models are registered separately from the Version 1 model catalogue.

No Version 1 application file, model definition, API handler or default was edited for this slice. Existing three-energy/life accounting, 33-mark rubric, acknowledgement tiers, retry mechanics and Quest point/slot rules remain in their existing paths. A Version 1 rubric/policy name containing `v2` does not select product Version 2.

The endpoint uses the existing signed session and college routing but reads the user without invoking the legacy reward migration performed by `currentUser()`. Authentication to Version 2 therefore does not itself migrate Version 1 reward balances. Account/college session revocations remain enforced.

## API

Route: `/api/v2/bub/day1`. Use the existing college portal or CC workspace API prefix when appropriate; the existing `collegeRoute` wrapper resolves the tenant. Responses are private/no-store. Cross-origin POSTs are denied. The current Phase 5 body bound is 1 MiB to support complete multilingual content packs; the original foundation used a smaller bound.

### List authorised Version 2 runs

`GET /api/v2/bub/day1`

Returns `defaultProgrammeVersion: 1` and up to 50 authorised prepared runs, newest first. No Version 2 enrolment is inferred from the request. An unconfigured learner sees an empty list.

### Read a saved run and accounts

`GET /api/v2/bub/day1?runId=<saved-run-id>`

Returns the saved programme/policy identity, four genres, disabled classroom/economic capabilities, scoped groups/enrolments, account balances and opening ledger history. Another cohort's run or another MC's unassigned run is unavailable. Client-supplied programme versions, balances and policy overrides are rejected.

### Prepare a run

`POST /api/v2/bub/day1` with a current CC session and `game:write` permission:

```json
{
  "action": "prepare",
  "runKey": "bub-2026-day1",
  "name": "Version 2 BUB Day 1",
  "reason": "Prepare the reviewed Version 2 cohort foundation.",
  "groups": [
    {
      "id": "group-a",
      "name": "Temporary Group A",
      "members": ["learner-a", "learner-b"],
      "commanderId": "assigned-mc"
    }
  ]
}
```

IDs in the example are placeholders for current authorised accounts. Supply every active cohort Gamer exactly once. The run key is the idempotent preparation identity within that cohort; resubmitting the same logical groups, including a different list order, returns the saved run. A different name, roster, group assignment or reason under the same key returns a conflict rather than rewriting history. Another run key creates a separate enrolment/account namespace; it does not reset the earlier run.

The response includes `created: true` on creation or `created: false` on an identical retry, plus the saved programme identity. State is `PREPARED`; no day is opened and no live cohort has been prepared as part of development.

## Deliberately unavailable

Energy spending, credit stakes, credit awards/refunds, balance adjustments, day release, baseline attempts and activity submissions have no enabled commands in this slice. A request for those operations is rejected without changing accounts. Energy remains five under the pinned Week 1 policy; the Version 1 meter cannot debit or clamp this balance.

Competition credit spending remains disabled until stake/reward/refund rules are settled. Separate Version 2 seeds, trophies, scoring and their final eligibility are later slices. No copying of Version 1 points/balances occurs.

The subsequent [three-role workspace phase](version-2-day-1-delivery-plan.md) connects these APIs to CC preparation, MC assigned-group views and Player account/group views at `/bub-v2/day1`. Entry links are additive in the existing workspace/CMS navigation. Day 1 classroom activities are still future phases; their timeline is labelled awaiting release.

For the new CC preparation form, `GET /api/v2/bub/day1?view=setup` returns only the authorised cohort's active learner names/IDs and eligible MC names/IDs. It requires CC game-write authority. Detailed snapshots include names only for people in the requester's scoped groups; no account credentials or private baseline marks are included.

The user has now selected a 30-credit competition stake with +50 for a Good question and three random scenarios per genre. Those activity commands are still unavailable in this foundation; the choices are recorded in the current delivery plan and capability metadata.

## Verification

The focused disposable-MongoDB test run passed **102 tests, 0 failed, 0 skipped**, including:

- Version 2 concurrent/idempotent preparation, rollback and exactly-once opening history.
- Learner/group/MC permissions, stale/revoked identities, permanent-password requirement, API authentication/origin/input boundaries and cross-college isolation.
- A 25-learner/five-group preparation and concurrent scoped reads, with 25 energy accounts and five 500-credit accounts.
- Preserved Version 1 records and balances during Version 2 preparation/reads; a Version 1 energy/life update does not alter the Version 2 energy account.
- Existing Day 1 scoring/rewards/setup/database flow, scheduled baseline/UI, research random/choice engines, day release, Quest/discussions, mission energy and original Level 1 preparation regressions.

Command:

```powershell
node scripts/check-day-one.mjs --test-concurrency=2 --test-file=bub-v2-foundation.test.mjs --test-file=day-one-rules.test.mjs --test-file=day-one-database.test.mjs --test-file=day-one-setup.test.mjs --test-file=scheduled-baseline.test.mjs --test-file=scheduled-baseline-ui.test.mjs --test-file=research-engine.test.mjs --test-file=research-choice-engine.test.mjs --test-file=week-one-rules.test.mjs --test-file=week-one-database.test.mjs --test-file=question-quest.test.mjs --test-file=group-discussion.test.mjs --test-file=rules.test.mjs --test-file=mission-energy.test.mjs --test-file=first-part-launch.test.mjs
```

The production Next.js build also passed, using `CODEWILD_BUILD_CHECK=1` and `next build --webpack`. The build includes the new dynamic `/api/v2/bub/day1` route and writes to the separate `.next-check` directory.

Evidence: `tmp/bub-v2-foundation-tests.log` and `tmp/bub-v2-foundation-build.log`. Test data uses fictional accounts in disposable databases. No live learner action, migration, account allocation, deployment or classroom release was performed.

## Phase 2 update

Approved content revisions, MC day opening/SOD release and Player induction receipts are now implemented in four additional V2-only collections. The earlier limitations above describe the original foundation slice. See the [current Phase 2 report](version-2-day-1-phase-2.md). Spending and discovery remain unavailable. The application uses VOW branding and the existing expedition UI.
