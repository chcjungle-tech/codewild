# Level 1: original Phase 1 baseline with the retained retry flow

The original sources are the Week 1 shared technical handover and Day 1 functional specification in `CODEWILD_Week1_Daily_Functional_Specs_V1.zip`. The user separately requested keeping the existing retry flow. This implementation preserves that exception rather than claiming paid retries came from the original brief.

The one-mission Level 1 screen and completion rule apply to existing profiles too. Stored historical claim-check flags do not create a second card or block research completion. Existing assignments, deadlines, claim evidence and completed results remain stored. Rechecking an older pending shared chat uses the single-research rule and reconciles rewards without duplicate awards. Selecting the full scheduled workflow below remains a separate cohort operation.

## CC setup

1. In Game Configuration, choose **Set up original Level 1** for a new or unstarted cohort. This selects the original workflow and creates a hidden draft. It does not open the game, invent questions or approve curriculum.
2. Use **Level 1 setup** to configure the date, start/finish times and four genre questions. The four initial names are Automobiles, Nature, Economics and Space; CC supplies and reviews the actual questions.
3. Prepare the setup and publish Game Rules. MC or CC can then explicitly open Day 1 and publish its agenda.

The original workflow cannot replace a cohort that already has learner records, attempts or published results. Earlier release content and configuration versions are retained in history. Historical completion-flight attempts continue under their pinned rules.

## Learner activity

- Clock in and independently read/acknowledge the agenda.
- Select one of four genres; multiple learners may choose the same genre.
- Acknowledge the assigned question and explicitly begin a 90-minute research attempt. Refresh and re-login preserve the deadline.
- Investigate, verify and explain in one external AI conversation, then submit its shareable URL.
- There is one core mission. No separate claim-check mission, automatic stars or baseline answer coaching is added.
- Complete the applicable class, Showcase and EOD workflow. MC can assist with access and submission issues; teaching follows the independent baseline.

## CC assessment and staff progression

CC verifies the submitted link and records external-AI and independent human criterion ratings, averaged 50/50 using the unchanged 6/7/7/8/5 = 33 baseline. Learner and MC projections omit private criterion ratings. The original approved baseline is retained separately.

Submitting research or verifying a link does not automatically close Day 1 or open Day 2. MC or CC closes Day 1 after its configured activity window and explicitly opens prepared Day 2. Baseline marking may remain pending. The MC release exception applies only to Days 1–2 for this version; other scheduled programmes retain their existing authority policy.

## Retained retry flow — explicit user exception

- Retry Level 1 remains available after submission or expiry, with confirmation and a 1-energy cost.
- It uses the existing life/energy accounting and recovery mechanics. Normal start, saving and submission remain free.
- Archive previous submissions, draft, timer, verification and private assessment. Preserve the original approved baseline and earned rewards.
- Keep the pinned genre/question. The new 90-minute timer starts only on Begin after acknowledgement.
- Reject retry before charging if the released day lacks a full 90-minute window, the baseline is sealed, results are locked or another pending retry already exists.
- Duplicate requests charge only once. Day 1 event rewards cannot be minted twice. Baseline retries do not introduce flight stars or star-based bonuses. Existing completion-flight retry reward rules remain unchanged.

No live cohort migration, release, account reset or database seed is needed or run by the code change. CC selects the new workflow through the UI for eligible cohorts.
