# VOW 2.0 Day 1 — Phases 6–8

Readiness follow-up: the two original V1 test failures have been repaired without changing V1 runtime behavior. See [real-batch readiness](version-2-day-1-batch-readiness.md) for the latest regression, recovery, authentication, draft curriculum and operator gates. After-class free ordinary help is now supported; competition and scored forms retain their closure guards.

Date: 17 December 2026. Status: implemented locally; validation results below. This work adds to the existing V2 workspace and uses the existing VOW components and theme. It does not deploy, release a real cohort, migrate V1 records or unlock Day 2.

## Confirmed rules

The user explicitly approved the following rules during implementation:

- Each successful competition submission debits 30 shared group Question Credits. A Good judgment adds a separate 50 credits. Non-Good receives no award or stake refund. Ordinary help is free.
- There is no weekly slot limit. Funds remain within the same V2 run.
- CC reversals preserve the original events and append compensation. If the available balance cannot cover a reversal, record correction debt. Block competition spending while any debt remains. Future awards repay debt before increasing available funds.
- Rubric maxima, trophy eligibility/deadlines, seed amounts and other unspecified marking/payout values require explicit CC configuration and approval. Synthetic acceptance values are never production defaults.
- Preserve V1 and the four genres: Automobiles, Nature, Economics and Space. V2 energy remains fixed at five during Week 1; credits, trophies and seeds have separate accounts.

## Phase 6: Question Quest

Player has explicit free-help and competition buttons, a shared-account stake confirmation and a separate public-selection consent. MC releases competition from class minute 220 after the group's Daily Five window ends. Free help does not need a competition release, funds, a weekly slot or a debt-free account.

Entries and replies are private to the author and currently authorized staff. MC records the initial Good/non-Good judgment. CC can correct a previously judged entry with a reason and the current judgment version. Only a consented Good competition question can be selected for its group's public discussion. A later non-Good correction removes it from the public projection; private replies and author IDs are not published.

Debit, entry, financial ledger and command audit commit in one database transaction. Request IDs protect retries; the V2 day fence serializes competing commands. The shared UI helper preserves a caller-owned financial intent ID, including after local field edits. An edited retry cannot silently become a second charge; an unchanged retry recovers the original receipt after an uncertain response. Corrections record the nominal adjustment, available-balance change and debt change separately. A failed audited submission leaves no charge or entry. New commands never write V1 Quest points, weekly slots, `User.energy`, lives, XP or trophies.

## Phase 7: EOD, closure, private assessment and rewards

MC releases EOD from minute 230 after Daily Five ends. Player can save a versioned draft, describe completed/partial/needs-help progress and explicitly confirm a truthful final reflection. Unsaved local edits survive a remote-draft conflict. Submitted originals and receipts are immutable; a missing reflection remains pending.

MC closes assigned groups at or after the approved class end, without requiring completed EOD or baseline marking. The V2 day becomes CLOSED after every group closes. New competition/scored learner submissions stop; free ordinary help remains available after class. Saved handbook, released content, questions, responses and receipts remain readable. Staff evidence notes, CC conversation-usability checks, private marking and financial corrections remain possible after closure. No command unlocks Day 2.

CC configures and explicitly approves:

- Five named positive criterion maxima totalling 34.
- Explicit trophy enablement, amounts and deadlines measured in minutes from the saved class start, separately for check-in, SOD, mission acknowledgment, verified on-time discovery and EOD.
- Explicit seed amounts for Network, Cache, Connection, Daily Five and optional written exploration evidence.
- Whether authenticated learner sessions may submit optional written exploration evidence during the released in-class Forest period. After-class materials remain readable; this setting does not authorize after-class answer submission or baseline retries.
- Optional Day 1 weekly allocations within Communication 35, Consistency 35 and Cognition 30. Zero allocations and unobserved marks remain unconfigured/pending.

The first approved assessment or explicit reward settlement freezes the approved policy for historical consistency. It cannot silently rewrite earlier awards or assessments.

Private assessment records separate AI criterion scores and their evidence source, independently confirmed human scores, a private review note and a reason. The /34 total is the 50:50 average. This is a CC entry/review workflow; it does not call an AI service or fabricate an AI opinion. Approval requires a preserved discovery original and an independent usable-conversation review. Revisions preserve earlier private records. Numeric marks, rubric records and CC assessment notes are excluded from MC and Player API payloads.

CC mastery review requires an actual submitted Forest original/supported explanation, a Daily Five original after its window, or an explicitly enabled optional written explanation. A card visit is insufficient. Staff can record a later needs-work review without deleting the earlier evidence.

Explicit reward reconciliation opens V2 learner trophy/seed accounts at zero and pays only configured, eligible receipts or verified mastery. It records per-item awarded amounts and appends only the difference on later reconciliation. Repeated or concurrent settlement cannot double-pay. Changed eligibility/mastery creates compensating entries. No settlement changes energy or Question Credits. GET requests never create balances, marks or awards.

## Database and API

New tenant-local models are defined in `lib/bub-v2-final-models.js`: Quest release, entry, reply and audit; completion group, EOD, policy and policy revisions; private assessments and revisions; evidence notes; mastery revisions; optional written evidence; per-item reward state; completion audit.

The existing V2 account/ledger schemas additionally support signed financial movements, correction debt, trophies and seeds. All actions use current identity/permissions, college/cohort/run enrollment and assigned-group checks. Reads project only permitted data. Command audits, linked ledger events, unique indexes, expected versions and the transaction fence support attribution, rollback and retries. Existing V2 HTTP origin/authentication/body-limit/no-store controls cover the new actions.

Services: `lib/bub-v2-quest.js`, `lib/bub-v2-completion.js`, `lib/bub-v2-completion-rules.js`. UI: `components/BubV2QuestPanel.js`, `components/BubV2CompletionPanel.js`, `components/BubV2CompletionPolicy.js`. The existing `/bub-v2/day1` workspace and scoped V2 API routes are retained. Controls use visible sections, buttons and tabs, with no native select/disclosure section controls.

## Phase 8: local acceptance

- Full V2 suite: **106 passed, 0 failed, 0 skipped**. Evidence: `tmp/bub-v2-final-regression.log`.
- Final focused checks after the caller-owned intent-ID fix and additional partial-debt/audit-rollback assertions: **36 passed, 0 failed, 0 skipped**. These overlap the full suite; they are not 36 additional independent tests. Evidence: `tmp/bub-v2-final-focused.log`.
- The 25-player/five-group service acceptance exercises actual preparation, content approvals, induction commands, four-genre discovery, 90-minute deadlines, protected breaks, Forest originals/discussion/revisions, browser pairing, both ten-minute examples, the fixed fifteen-minute quiz, free help, competition and Good awards, truthful EOD, operational closure, later private review, seed correction and ledger reconciliation. It uses an explicit server-time argument for the 240-minute sequence, with no stage-record shortcuts. The public API accepts no client clock override.
- V1 regression selection: **45 passed, 2 failed, 0 skipped**. The same previously documented failures remain: `level-one-database.test.mjs:339` expects replay XP 125 but the existing V1 flow returns 150; `research-choice-database.test.mjs:84` expects `level-one-v1` but the existing flow returns `level-one-single-research-v2`. V1 game code was not changed to make these assertions pass. Evidence: `tmp/bub-v2-final-v1-regressions.log`. This is not a claim that the full repository suite is green.
- Final production build: **passed**. Final-phase authenticated browser rehearsal: **67 checks passed**; Daily Five compatibility rehearsal on the same final build: **66 checks passed**. Checks include keyboard operation, actual peer privacy, once-only recovery from a deliberately lost competition receipt, rejected edited-intent reuse, no client runtime errors and V1 user-record preservation. These rehearsals share earlier induction/Forest checks and should not be treated as 133 unique cases.
- Production build and final browser results are recorded in `tmp/bub-v2-final-build.log`, `tmp/bub-v2-phase8-browser/results.json` and `tmp/bub-v2-phase5-browser/results.json`. The authenticated final-phase browser rehearsal checks real UI/API writes, privacy, compensation, policy approval, EOD, closure, private marking, rewards, keyboard access and desktop/tablet/390px/320px layouts. It uses documented disposable elapsed-class/completed-quiz/original-baseline fixtures; the separate service acceptance proves the entire command sequence. No real user browser profile or cohort is used.

Run:

```powershell
npm run test:v2:day1
$env:CODEWILD_BUILD_CHECK = '1'
npx next build --webpack
npm run test:v2:day1:phase8:browser
npm run test:v2:day1:phase5:browser
```

## Operational boundary

Local implementation and automated acceptance do not constitute hosted deployment or human classroom UAT. CC must enter/review real curriculum and explicitly approve real rubric/reward values before using those dependent features. The synthetic policy in `tests/bub-v2-final-fixture.mjs` is acceptance data only. The original two V1 regression failures have since been repaired in tests; see the readiness follow-up for current verification and the broader regression findings. There is no new automatic energy spend, cross-run credit carryover, paid baseline retry, class extension, post-opening content rewrite, automatic next-day release or after-class answer authorization.
