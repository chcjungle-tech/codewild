# VOW 2.0 Day 1: predefined discovery

## Player flow

The default source is the existing 17-genre predefined question bank. Each player receives seven random genre offers, matching the older Level 1 selection method. Offers persist across refreshes. A genre can be claimed by one player per group; if a teammate claims an offered genre, only that unavailable offer is replaced.

The player selects a genre and presses **Lock selected genre**, then confirms one of that genre's three predefined questions. Both choices lock after confirmation. The player acknowledges the mission before pressing **Start discovery**. Selecting a question does not start the timer.

V2 prerequisites and timing still apply: check-in, handbook and SOD acknowledgements, the discovery opening time, a full 90 minutes remaining in the class window, and the explicit 90-minute timer. Existing V2 break, Forest, Daily Five, energy and credit rules remain separate from V1.

## CC and MC navigation

1. CC opens **VOW 2.0 · Day 1 → Content → Day 1 basics → Discovery questions**.
2. Select **Predefined · seven random genres**. Use **Review predefined questions** to inspect the existing bank by genre and question.
3. Keep the existing class schedule, handbook and SOD, updating them if needed. Save the content draft.
4. Complete the review acknowledgement and approve the current content. Approval pins a snapshot of the predefined bank for that content version.
5. MC opens the approved Day 1 session within its schedule, then releases SOD after induction. Players follow their normal check-in and acknowledgement steps before genre selection becomes available.

The alternative **Custom · 12 scenarios (optional)** retains the four-genre, three-scenarios-per-genre mode. Twelve complete scenarios are required only when CC selects that source. Switching sources preserves saved custom scenarios, handbook and SOD. A source change needs a saved draft and new approval; the source is locked after MC opens the day.

## Compatibility and data

Existing complete legacy custom packs continue using custom discovery. Existing attempts remain intact. New drafts and incomplete legacy drafts default to predefined discovery without discarding their custom content. Legacy content without an explicit source keeps its original canonical representation for revision hash compatibility.

Genre offers and claims use a dedicated V2 collection, isolated by cohort, run, content version and group. Claims and question choices use the existing V2 transaction and idempotency controls. Player responses expose only their own offers and their selected genre's questions; MC does not receive the full question bank.

No live college data was reset or overwritten, and no live session was approved or released by this implementation.

## Validation

- Combined V2 and V1 regression suite: 130 checks passed.
- Dedicated predefined integration tests: three passed, including 25 players across five groups, concurrent genre claims, pinned questions, timing, privacy and account preservation.
- Predefined browser flow: 43 checks passed, covering CC approval without custom scenarios, MC opening and SOD release, persistent seven offers, three-question selection, explicit Start, saved evidence, bank review, narrow-screen layout and the locked source after opening.
- Optional custom browser flow: 46 checks passed.
- Final focused UI tests: 19 passed. Production build passed.
- Compared all 696 V1 application/component/library source files against the saved pre-change baseline: zero changed by this work.

Test commands and logs are in `package.json`, `tmp/bub-v2-predefined-regression.log`, `tmp/bub-v2-predefined-new.log`, `tmp/bub-v2-predefined-browser.log`, and `tmp/bub-v2-predefined-custom-browser.log`. Browser and database tests use disposable test data.
