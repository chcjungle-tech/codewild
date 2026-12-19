# Version 2 Day 1 implementation plan

Status: historical design and decision register, followed by the delivery plan and implementation reports linked below. Earlier unresolved alternatives are superseded by subsequent user decisions and the final Phases 6–8 report. No deployment, real cohort release or V1 migration is included.

Implementation progress: local delivery Phases 0–8 are implemented. This includes isolated accounts, induction, discovery, Forest, Daily Five, Question Quest with audited correction debt, truthful EOD/closure and CC-approved private assessment/rewards. See the [Phases 6–8 report](version-2-day-1-phases-6-8.md) for the final behavior, validation and operational limits. The existing VOW UI and current four genres remain. Real curriculum/rubric/reward values require CC approval; no deployment or real cohort release has occurred.

Execution now follows the [frontend/backend/database delivery plan](version-2-day-1-delivery-plan.md). Subsequent user decisions select three approved scenarios per retained genre, assigned randomly, and a 30-credit competition stake with +50 for a Good question. These decisions supersede the corresponding open alternatives below; unstated refunds/other payouts are not inferred.

Phase 3 decisions supersede the earlier genre/timing alternatives: reuse the current V1 four shared genre buttons and acknowledgement lock, apply one V2 change before acknowledgement, and reveal the random scenario only at Start. The user requires 90 minutes remaining in the saved class window for every allowed start; other late cases are recorded for staff. Exceptional extensions/retries and post-submission corrections remain unapproved.

## 1. Confirmed scope

Implement the proposed 240-minute Before You Board (BUB) Day 1 journey as a separately versioned programme. Keep the existing system as Version 1, including its current scheduled, original Level 1, historical bank and completion/academy behaviours.

The user's confirmed requirements for this plan are:

- Keep Version 1 unchanged, including existing assignments, questions, attempts, deadlines, retries, assessment results, balances and history.
- Retain the current four Level 1 genres in Version 2: **Automobiles, Nature, Economics and Space**.
- Keep Version 2 energy, credit balances and their rules separate from Version 1.
- Plan the complete Version 2 Day 1 journey, not only its 90-minute discovery baseline.

Requirement source: `CodeWild_2.0_BUB_Day_1_Colour_Visual_Walkthrough.pdf`, supplied by the user, eight pages. The earlier `CodeWild_2.0_BUB_Day_1_240_Minute_Visual_Walkthrough.pdf` has the same requirement body. The posters contain proposed mechanisms and unresolved rules; they are not all final approved configuration. PDF page references below refer to these sources.

The source's Travel/Food/Gaming examples and 17-genre bank are superseded for the Version 2 genre catalogue by the user's explicit choice of the four current genres. They remain preserved in Version 1.

## 2. Version boundary and preservation contract

### 2.1 Reuse infrastructure; select behaviour explicitly

Reuse authentication, named accounts, college/cohort permissions, transaction utilities, scoped staff dashboards and evidence/audit patterns. Add a Version 2 implementation behind an explicit programme/enrolment selector; do not change Version 1 defaults to make new cohorts behave as Version 2.

Proposed policy identifiers:

| Purpose | Proposed identifier |
| --- | --- |
| Programme | `codewild-bub-v2` |
| Day 1 workflow | `bub-v2-day1-240m-v1` |
| Independent attempt | `bub-v2-day1-baseline-90m-v1` |
| Energy | `bub-v2-week1-energy-fixed5-v1` |
| Question Credits | `bub-v2-question-credits-v1` |
| Trophy events | `bub-v2-day1-trophies-v1` |

These identifiers are design proposals. Product Version 2 is distinct from a policy revision or content revision. For example, the existing `wild6-day1-v2-33` rubric identifier remains Version 1 data; its text does not make an enrolment a Version 2 enrolment.

- Persist the programme version at enrolment/cohort setup and pin the exact policy/content revisions on a released day and started attempt.
- Resolve the version from authenticated server records. A client-supplied version, URL or feature flag cannot grant access or choose financial rules.
- Existing unversioned records continue through the current Version 1 path. A missing or invalid selector must never opt a learner into Version 2.
- Scope Version 2 reads, writes, indexes, caches, exports, background jobs and summaries by college, cohort, programme/enrolment, and relevant learner/group/day.
- Allow the same named account to have separate authorised enrolments without copying credentials or sharing balances.
- Do not repurpose the Version 1 `User.energy`, life meter, trophy/XP balances, Quest points or reward-version constants for Version 2.

### 2.2 Add isolated storage and server commands

Prefer dedicated Version 2 collections/models for day releases, learner attempts, activity responses and economic records, leaving existing collection contracts intact. Reuse generic utilities only after confirming their assumptions fit Version 2.

Proposed records:

| Record | Contents |
| --- | --- |
| V2 enrolment | Programme identity, learner/cohort membership and effective policy references |
| V2 Day 1 release | Proposed timeline, approved handbook/content, genre questions, activity releases, staff authority and revision history |
| V2 learner day | Check-in reference, versioned acknowledgements, current stage and operational receipts |
| V2 baseline attempt | Genre, scenario/version, start/deadline, support events, drafts, submissions, verification and private assessment |
| V2 activity response | Core concept, Connect the Dots or Daily Five assignment; original answer, revisions, timestamps and review |
| V2 energy account | Learner/enrolment balance and pinned Week 1 policy |
| V2 group credit account | Temporary-group balance, policy and membership snapshot |
| V2 economic ledger | Separate asset type, subject, signed amount, reason, source event, policy version and reversal linkage |
| V2 exception/audit event | Actor, scope, decision, previous/current evidence references and timestamp |

Separate asset types and ownership: energy belongs to the learner/enrolment; Question Credits belong to the approved group; seeds and trophies belong to the learner. Existing support allowances and Version 1 Quest points are different records, not aliases for Question Credits.

Expose dedicated Version 2 handlers, proposed under `/api/v2/bub/day1/...`, with existing session/origin protections. Keep Version 1 routes and payloads working. Shared routes may dispatch only after resolving the persisted programme identity.

## 3. Four-genre design

### 3.1 Retain the current catalogue

Use Automobiles, Nature, Economics and Space. CC authors/reviews Version 2 question content for those genres and releases a pinned content version. Do not silently import the 17-genre bank, rename genres or rewrite an existing Version 1 question.

The PDF proposes three scenarios per genre, random assignment and reveal at Start. If adopted, CC needs **12 approved scenarios across the same four genres**. Existing approved questions can be copied into a reviewable Version 2 draft with provenance; copying is not automatic approval of a new scenario set.

Before Start, show mission status and genre names. Once the scenario mechanism is approved, reveal only the selected scenario, pin it once and start the individual 90-minute timer. Refresh or repeated Start must not reroll it. Keep unreleased prompts and keys out of learner API responses, not merely hidden in the interface.

### 3.2 Resolve four genres versus five learners

The current four-genre flow permits sharing. The PDF also describes exclusive claims in five-person groups. **Four genres cannot provide five distinct simultaneous claims in one five-person group.** Retaining four names alone does not settle this conflict.

Recommended Version 2 design: retain shared genre selection, matching the current four-genre behaviour, and permit one pre-start genre change. This needs an explicit decision because it departs from the PDF's exclusive-claim rule. Do not implement exclusivity or change group sizes by inference.

If exclusivity is required, define an approved allocation model that works with four genres and the intended roster before implementation. Do not invent a fifth genre or silently fall back to the 17-genre bank. If the shared approach is chosen, returning the old genre to a pool is unnecessary; if an exclusive allocation is chosen, release the old reservation atomically when a switch succeeds.

### 3.3 One pre-start change

Plan a persisted change counter and a single transaction for a confirmed switch. A rejected switch consumes nothing. An idempotent retry of the same confirmed request consumes no additional change. The old and new genre references, actor, time and reason/status remain in history.

Recommended cutoff: Start locks the genre and assigned scenario. The PDF leaves the exact earlier cutoff open, so finalise that rule before enabling switching. After Start, preserve the same genre/scenario and actual deadline unless a specifically approved exceptional process applies. This is separate from the unchanged Version 1 retry behaviour.

## 4. Version 2 energy and credit rules

### 4.1 Energy: fixed at five during Week 1

Implement the PDF's Week 1 rule in a Version 2 account: opening energy **5**, with balance remaining **5** during Week 1. [PDF pp. 1, 5 and 8]

- Initialisation happens once per eligible enrolment; refresh, re-login or day reopening does not recreate an opening allocation.
- Normal Start, saves, submissions, the break and optional exploration do not spend energy.
- Version 1 life loss, attendance deductions, recovery resets and paid-retry functions must never debit or clamp a Version 2 energy account.
- Do not change the shared Version 1 `MAX_ENERGY = 3` to 5. Render the Version 2 balance through a dedicated policy-aware projection and component.
- No automatic energy increase, seed conversion, life conversion or purchase is introduced.
- Add no paid Version 2 baseline retry by inheritance. Whether an exceptional fresh attempt is permitted, and how it preserves baseline independence, is a separate decision. Any future debit rule must respect or explicitly amend the fixed-five Week 1 policy.
- Energy rules after Week 1 are outside this Day 1 plan; no future replenishment or penalty schedule is inferred.

Use an immutable initialisation/policy receipt. If later approved energy transactions are added, use the Version 2 ledger with concurrency and duplicate protection. Never reset an account to five on every read, which would conceal historical transactions.

### 4.2 Group Question Credits: opening balance 500

Create one Version 2 Question Credit account per released temporary group with an opening balance of **500**, allocated exactly once. [PDF pp. 1 and 8]

- Ordinary doubts and technical/rule help remain separate from competition entries and do not debit competition credits.
- Competition debit, award, refund and correction are distinct ledger events, each linked to the entry, judgement and frozen credit-policy revision.
- Balance checks and posting happen in one transaction. Unique event keys prevent duplicate charges or refunds under retries/concurrent requests.
- Failed validation or failed submission does not charge. Corrections use compensating entries rather than editing original transactions.
- Display opening balance, available balance and transaction history with appropriate group/staff scope. Define reserved balance only if the approved rule uses reservations.
- Do not convert Version 1 Quest points, weekly slots, support credits, trophies, seeds or energy into Question Credits.
- Do not carry group balances into another group or programme version when membership changes. Define the approved ownership/transfer rule first.

The source conflicts between a 30-credit stake with +50 for a Good question and a later 50-credit/top-three-refund note. Implement the account and transaction infrastructure first, but keep credit-consuming competition actions unavailable until a complete policy is approved. Ordinary help remains available.

Approval must specify stake amount, debit timing, award amounts, whether an award includes repayment of the stake, refund eligibility/timing, ties, corrections, insufficient funds, submission limits and credit expiry/carryover. Do not inherit Version 1's two-weekly-slot model without a separate decision.

### 4.3 Other balances and assessment

- Trophies start at 0 in Version 2. Prepare separate events for on-time clock-in +1, qualifying SOD acknowledgement +4, timely mission acknowledgement +5, verified on-time discovery +6, and timely EOD +4. The PDF calls 20 a legacy maximum; final eligibility and timing anchors must be approved before release. The Version 1 +2 acknowledgement tier is not a Version 2 default.
- Seeds start at 0. Add a separate seed ledger and Seed Bank. Discovery/mastery amounts, uniqueness, retries and optional wild-fruit eligibility remain unapproved. Record evidence without minting speculative awards.
- Baseline marks remain private and independent of all balances. The PDF's /34 needs five approved criterion maxima. Version 1 retains its approved 6/7/7/8/5 = 33 rubric. Never rescale old marks or invent a 34th mark.
- Prepare Version 2 weekly evidence mapping for Communication 35, Consistency 35 and Cognition 30. Do not change Version 1 readiness weights, derive marks from clicks/seed counts or invent the Day 1 activity allocation.

## 5. Day 1 workflow and release boundaries

Use separate baseline, classroom-stage and operational-day state. Finishing discovery does not close the whole day. A pending private assessment does not prevent the later classroom stages or operational closure.

| Elapsed minutes | Stage | Required behaviour |
| --- | --- | --- |
| Before 0 | Preparation | Named users; approved temporary groups/content; room/devices; common ChatGPT access; evidence route checked |
| 0-5 | Login/check-in | Assigned group and My Day; timestamp once; scoped attendance; future days locked |
| 5-20 | Orientation | Announcements, Missions and Handbook; Version 2 balances; navigation guidance without baseline coaching |
| 20-35 | Gamer Code | Permanent rules/BUB chapter; versioned acknowledgement and questions |
| 35-37 | SOD handoff | MC releases around minute 36; read, acknowledge, receipt, return to missions; Waiting if unreleased |
| 37-43 | Genre choice | Four retained genres; approved sharing/allocation rule; one pre-start switch |
| 43-45 | Mission/AI readiness | Mission acknowledgement; individual fresh unpersonalised ChatGPT; access exceptions recorded |
| 45-135 | Independent discovery | Actual Start +90 minutes; pinned scenario; no reasoning coaching; full-thread evidence and individual findings; usual submission 130-135 |
| 135-145 | Break | Protected ten minutes without another compulsory task |
| 145-165 | Knowledge Forest | Release Network and Cache; independent research; attributable short response for each; optional wild fruits |
| 165-170 | Connect the Dots | Individual Network + Cache relationship explanation before discussion |
| 170-185 | Discussion/closure | Facilitate clarification; preserve original response separately from supported revision |
| 185-205 | Worked examples | Two approved ten-minute demonstrations; unscored and distinct from Daily Five |
| 205-220 | Daily Five | One versioned five-question release; individual 15-minute attempt; AI permitted; main-game scored answers |
| 220-230 | Question of the Day | Free ordinary doubts; approved competition entries; selected public question; private remaining questions/replies |
| 230-240 | EOD/closure | Truthful reflection and receipt; authorised operational closure; private assessment can remain pending |
| After class | Optional exploration/review | Released material, handbook, questions and forest on mobile; separate asynchronous private staff assessment |

All schedule times are the source's proposed elapsed minutes. Save the cohort timezone, actual releases and actual learner starts. Do not quietly restart clocks or compress a late starter's 90-minute window. Late-start, outage and catch-up treatment needs an approved exception policy that protects both the baseline and the class schedule.

### 5.1 Staff controls

- CC approves the Version 2 release pack, question content, rules, policies, permissions and exceptions.
- MC performs the source's classroom releases: SOD, prepared forest activity, Daily Five and EOD. Provide explicit stage buttons with readiness/status, rather than changing Version 1 authority.
- CC independently verifies conversation usability and enters/approves private assessment. MC records support and permitted offline-AI suggestions separately from independent human ratings.
- Staff see operational grids for 25 Gamers: acknowledgement, not started/active/submitted, link issue, activity completion, EOD and exception status. Keep private rubric/ratings out of MC and learner responses.
- Permit day closure with pending marking; preserve all receipts/history. The next day's release remains separately authorised. Full Day 2 implementation is outside scope.

### 5.2 Evidence and assistance

Store the evidence chain: learner/enrolment -> released genre/scenario/version -> actual start/deadline -> conversation evidence revision -> individual findings -> recorded AI suggestion -> independent human rating -> private approval.

- Drafts are recoverable, distinguishable from submitted evidence and do not earn submission rewards.
- Validate the approved URL/transcript format. A valid URL is not proof of accessible or complete evidence.
- The Version 2 baseline must not invoke Version 1 automatic shared-chat reading, star grading or replay helpers.
- Record neutral technical support separately from content coaching. Preserve support timestamps and staff identity without treating access difficulty as low capability.
- Original responses remain immutable; clarification, feedback, revisions and verification are appended/linked. Whether baseline corrections remain allowed after instructional learning begins must be explicitly defined.
- Keep missing, incomplete, late, pending review and inaccessible distinct. No automatic zero, pass/fail or public baseline ranking.

### 5.3 Mobile boundary and UI

Use explicit buttons, tabs and visible sections; avoid dropdown-style section controls, `<details>` and native disclosure triangles in new/redesigned UI. Present programme version clearly to staff and prevent confusing Version 1 balances with Version 2 balances.

Daily Five released questions are read-only in the mobile experience; scored entry is through the main game. A responsive breakpoint alone is not an access boundary. Before implementation, define how the main-game answer session and mobile companion access are distinguished and enforced at the server. Optional fruit-challenge answer access needs its own approved rule.

Phase 5 decision: the user selected MC-enabled main-game sessions. The server uses an opaque HttpOnly browser cookie plus an MC-approved, scoped database grant; ordinary sessions remain read-only companions irrespective of screen width. Detailed timing and review contracts are in the Phase 5 report. Optional fruit-challenge answers remain outside that approval.

Optional after-class activity is not compulsory, automatically marked or subject to an out-of-hours support SLA. Reuse existing safe foreground update/session handling, without caching private marks or unreleased questions.

## 6. Implementation phases

Each phase is a reviewable change set. Independent infrastructure can proceed while a content/policy decision remains open; dependent live behaviour stays unavailable until the relevant decision is settled.

| Phase | Deliverables | Dependency and completion gate |
| --- | --- | --- |
| 0. Freeze scope and rules | Record Version 1 preservation baseline; four genres; decision register; Version 2 release checklist | Identify changed/dirty workspace files without reverting them; establish isolated fixtures and current regression baseline |
| 1. Version isolation | Enrolment selector, policy registry, isolated models/commands, server dispatch and scoped projections | Version 1 fixtures still execute their exact existing rules; spoofed/cross-version requests rejected |
| 2. Economic foundation | Fixed-five energy; once-only 500-credit opening; separate ledgers for credits/trophies/seeds; histories | Concurrency, idempotency, reversals, insufficient balance and cross-version isolation verified; unresolved debit/award rules disabled |
| 3. Induction and releases | CC setup, four-genre content authoring, handbook/BUB, check-in reference, SOD receipt, MC stage controls | Minute-36 handoff works; unreleased material stays hidden; Version 2 rules and balances shown correctly |
| 4. Discovery baseline | Approved genre allocation/switch, assignment/reveal, 90-minute attempt, findings draft/submission, access verification and support/exception records | Assignment cannot reroll; original deadline persists; no automatic grading; approved late/correction treatment implemented |
| 5. Forest and connection | Network/Cache research, optional wild fruits, individual response and supported revision, seed eligibility hooks | Everyone can submit without public speaking; original/revised evidence separate; no unapproved seeds/marks |
| 6. Question Hour and credits | Two unscored demos; Daily Five release/timer/answers; private help/competition; selected public question; approved credit events | 20+15+10 minute structure works; answers/keys private; ordinary help free; competition policy settled before enabling debits |
| 7. EOD, review and companion | EOD receipt/closure; private assessment; approved trophy reconciliation; mobile read-only Daily Five; Seed Bank | Operational close works with pending assessment; no next-day self-unlock; no cross-version balances or leaked marks |
| 8. Regression and pilot readiness | Full 25-Gamer classroom rehearsal, failure/concurrency cases, Version 1 preservation evidence, staff runbook and release controls | All required policy decisions and content approved; reviewable pilot package ready; deployment/cohort release remains a separate action |

Phases 1-2 provide the shared foundation. Content drafting and stage UI can progress independently once contracts are stable. Integration follows the actual Day 1 order, with Version 1 regression checks after any shared boundary changes.

### 6.1 Expected implementation areas

Proposed new modules/components: Version 2 policy resolver, enrolment/release store, economics service, baseline service, forest activities, Daily Five service, Question Credit transactions, V2 staff controls, learner My Day and mobile companion projections. Names and exact file splits can be chosen during implementation.

Existing modules to inspect for reusable infrastructure: `lib/access-scope.js`, `lib/college-context.js`, `lib/db.js`, transaction helpers and authenticated API handling. Shared model registration may require additive edits, with no change to Version 1 schemas/indexes/defaults. Add scoped additive dispatch only where needed.

Existing behaviour to preserve: `lib/day-one-policy.js`, `lib/day-one-rules.js`, `lib/day-one.js`, `lib/research-engine.js`, `lib/first-part-launch.js`, `lib/rules.js`, `lib/mission-energy.js`, `lib/question-quest*.js` and their current callers. Do not globally rewrite these to Version 2 values. Read the relevant installed Next.js guides before any future application code change, as required by `AGENTS.md`.

## 7. Decision register

No clarification is needed to preserve Version 1 or keep the four named genres; those are settled. The following items are not settled by that choice.

| ID | Decision | Proposed treatment and release dependency |
| --- | --- | --- |
| V2-D01 | Four genres with five-person groups: shared or exclusive selection? | Recommend current shared selection. Confirm before Phase 4 allocation; no fifth genre or 17-bank fallback |
| V2-D02 | One question per genre or three random scenarios? | PDF proposes three/random at Start. Approve mechanism and, if adopted, 12 reviewed scenarios before baseline release |
| V2-D03 | Genre change cutoff and failure behaviour | Recommend one successful switch before Start; confirm before enabling switch |
| V2-D04 | Question Credit stake, reward and refund conflict | Approve complete policy, limits, ties and insufficient-funds handling before competition debits; help remains free |
| V2-D05 | Group-credit lifecycle | Confirm opening allocation lifetime, carryover, reset and membership-change ownership before enabling recurring allocations/transfers |
| V2-D06 | Exact baseline /34 rubric | Supply/approve five maxima and private rating criteria for Version 2. Retain Version 1 /33 without rescaling; final V2 rating approval blocked until settled |
| V2-D07 | Late start, outage and baseline correction after deadline/teaching | Approve extensions, evidence alternatives, late states and catch-up process before pilot |
| V2-D08 | Entry to teaching/Quest while usability verification is pending | Baseline marking must not block class. Define separate integrity/usable-evidence gate without inheriting Version 1 seal+verification requirements |
| V2-D09 | Trophy anchors | Resolve mission-acknowledgement 30-minute anchor, SOD-before-discovery, clock punctuality and correction eligibility before awards enabled |
| V2-D10 | Seeds and wild-fruit challenges | Approve amounts, discovery/mastery eligibility, retries and optional mobile answer path; otherwise preserve evidence with no seed payout |
| V2-D11 | Activity response formats and marks | Approve text/voice alternatives, Daily Five equivalents/expiry and allocation into 35/35/30 before scoring release |
| V2-D12 | Version 2 baseline exceptional retry | Do not inherit Version 1 paid retry; define if needed, preserving fixed-five energy and original baseline independence |
| V2-D13 | Exact EOD/closure exceptions and mobile answer boundary | Finalise before operational pilot; no automatic next-day unlock or viewport-only enforcement |

## 8. Verification plan

### 8.1 Version 1 preservation

Use isolated Version 1 fixtures for scheduled four-genre, historical 17-genre random/choice, original Level 1 retry and completion/academy paths. Compare saved policies, genres, questions, balances, results, deadlines and history before/after Version 2 actions. No live database inspection, migration or reset is needed for this verification.

Cover specifically: Version 1 three-energy/life rules, retained retry fees/rewards, approved /33 scoring, +2 acknowledgement tier, existing Quest slots/points, manual scheduled release and completion progression. New Version 2 default values must not appear in these responses or calculations.

The earlier repository comparison ran 71 focused tests with no failures or skips. That is the available Version 1 checkpoint, not evidence that Version 2 exists or passes. Re-run relevant suites against the implementation being reviewed.

### 8.2 Version 2 policy and economic tests

- Same learner in both versions: changing one enrolment cannot alter the other's energy, credits, trophies, marks or access.
- Version 2 stays at energy 5 through attendance, starts, submissions, failures, reloads, optional work and any permitted exceptional workflow.
- Opening group credits post once; concurrent competition requests cannot overspend; duplicate charge/refund requests post once; corrections retain their source events.
- Unapproved credit/seed rules reject their dependent award/debit action without blocking ordinary help.
- Swapping route parameters, policy fields, record IDs, group membership or stale role grants cannot cross an authorised scope.

### 8.3 Day 1 journey tests

- Minute 36: released SOD -> read -> acknowledge -> receipt -> missions -> four genres. Unreleased SOD shows Waiting with no penalty.
- Exercise the chosen sharing/allocation rule for all five members; one-time switches include simultaneous requests, lost responses and idempotent retries.
- Normal Start at minute 45 yields 75/45/15 minutes remaining at class minutes 60/90/120 and expiry at 135. Refresh/re-login preserves the same scenario and deadline.
- Draft findings/link, navigate away and return; submit once; correct invalid input; retain original revisions. Verification never follows from URL syntax alone.
- Expired/inaccessible/missing/pending evidence does not become an invented zero. No baseline prompts, scores or answer keys leak through client payloads.
- Protect the break, release the forest at 145, collect two core responses, collect the original connection before discussion and preserve later revision/support.
- Release five fresh questions at 205, end the usual attempt at 220, retain all initial answers and keep the companion view read-only.
- Keep ordinary doubts free and private; make only the selected approved competition question public under the settled credit rule.
- EOD submission yields a receipt; close at the approved operational boundary with private assessment pending; Tuesday remains locked until separately authorised.
- Check 25 simultaneous learners, two concurrent staff changes, permissions revocation, outage/reconnect, accessibility and narrow/mobile layouts.

Use module tests for rule/economic calculations, disposable MongoDB transaction tests for concurrency/isolation, API permission tests and browser rehearsals for the cross-stage journey. Run the build after application changes. Do not claim hosted/human classroom acceptance from unit tests alone.

## 9. Release and rollback plan

- Build Version 2 behind an off-by-default selector. No existing cohort is automatically converted.
- Prepare a reviewable Version 2 draft and synthetic 25-Gamer rehearsal before requesting any deployment or real cohort release.
- Pin the approved content/rule package at release; started attempts retain it through later configuration revisions.
- Keep economic and grading features with unresolved decisions unavailable, with a clear staff explanation. Full Day 1 readiness requires every applicable release decision to be settled.
- On rollback, disable new Version 2 enrolments/releases and make affected Version 2 work safely reviewable. Do not remap started learners to Version 1, erase ledger history, refund speculatively or delete submissions.
- Provide a staff runbook for exceptions, verification, credit corrections, day closure and recovery of in-progress Version 2 sessions.

## 10. Completion definition

Version 2 Day 1 is ready for a separately authorised pilot when the complete 240-minute journey works for 25 scoped Gamers; the four-genre allocation is coherent; energy and Question Credits obey their own approved policies; evidence and private assessment are preserved; all applicable open rules are resolved; mobile boundaries hold; and Version 1 regression/preservation checks pass.

This plan does not implement later BUB days, post-Week-1 energy rules, six-week team/credit progression, migration of existing learners or deployment.
