# Version 2 Day 1 delivery and testing plan

Status: phased local implementation. Version 1 remains available with its existing data, rules and screens. Passing a phase does not claim that all Day 1 features are complete or deployed.

Current checkpoint: Phases 0–8 are implemented locally. The [Phases 6–8 report](version-2-day-1-phases-6-8.md) covers Question Quest, debt-aware credits, truthful EOD/closure, CC-only policy/assessment/mastery, reward reconciliation and local acceptance. Existing VOW components and the four genres are retained. Production curriculum/rubric/reward values still require explicit CC configuration and approval; deployment and classroom UAT are separate. The original two V1 test failures are now repaired without runtime changes. See the [real-batch readiness report](version-2-day-1-batch-readiness.md) for current checks, draft launch content and remaining operator/CC gates.

## Confirmed product decisions

- Four genres: Automobiles, Nature, Economics and Space.
- Three CC-approved scenarios per genre; assign one randomly when an individual attempt starts. Never reroll on refresh.
- Separate Version 2 Week 1 energy at five and group Question Credits opening at 500.
- A competition question costs 30 credits; a Good question receives +50 credits. The debit and award are separate events; no additional stake refund or other grade payout has been specified. Ordinary help is free.
- Preserve Version 1 assignments, timers, paid retry rules, energy/lives, Quest points, results and history.
- Use explicit buttons, visible sections and tabs. No dropdown-style section controls or native disclosure triangles in new UI.
- Phase 3 retains the current V1 shared four-genre buttons and acknowledgement lock, with one V2 genre change before acknowledgement and random reveal at Start. Late starts require a full 90 minutes remaining in the saved class window; other cases are documented for staff.
- Phase 4 gives a late starter ten minutes after discovery finishes before Forest unlocks, with the class end unchanged. Group discussion waits for every member's three originals; revisions and feedback append separately. Optional visits do not award unapproved seeds.
- Phase 5 uses MC approval of a specific learner browser for main-game answer entry. Other sessions are read-only companions regardless of viewport. Each example has ten actual minutes; quiz release opens one fixed fifteen-minute group window. Expiry reviews retain unsent drafts without inventing on-time submissions.

## Delivery phases

Each phase must deliver matching database/API/UI behaviour, focused tests, a regression check and an updated status record. A visible button must either perform a real authorised operation or explain that it is unavailable. A timeline of future work must not pretend those activities are playable.

| Phase | Frontend | Backend | Database | Acceptance gate |
| --- | --- | --- | --- | --- |
| 0. Isolated foundation | None initially | Version 2 preparation and scoped account reads | Separate run, enrolment, group, energy/credit account, opening ledger and audit collections | Already implemented: 102 focused tests and production build passed |
| 1. Three-role workspace | Dedicated V2 workspace; CC roster/group preparation; MC assigned groups; Player group/energy/credits; account history; responsive waiting/error states | CC-only preparation options with safe account names; same preparation/read services; server-authorised entry | Existing isolated foundation, no V1 migration | CC prepares through UI, MC sees assigned groups, Player sees only own energy/group credits; duplicate prevention; desktop/mobile checks; no fake activity controls |
| 2. Configure and open Day 1 | CC date/times, handbook and 12 scenario editor; validation/readiness; MC open/check-in/SOD; Player handbook/SOD acknowledgement | Approved content revisions, release state, role-specific commands, check-in/SOD receipts and exceptions | V2 day/content pack, learner-day status, acknowledgements and release audit | Unapproved content stays hidden; minute-36 SOD handoff; no false penalties or duplicate receipts; all actions persist after reload |
| 3. Independent discovery | Four-genre choice, one pre-start change, Start, pinned task/timer, recoverable link/findings draft, submission receipt, MC monitor | Server-time 90-minute deadline; random selection from three approved scenarios; idempotent Start; draft/submission revisions; technical-support log; CC usability check | V2 baseline attempt, immutable question/version, drafts, evidence revisions, support/extension history | Refresh/re-login cannot reroll/reset; concurrent changes safe; no coaching/automatic grading; outage/late handling explicit |
| 4. Forest and connection | Break state, Network/Cache discovery, two individual responses, connection response before discussion, separate revision and staff feedback | Activity release and original/revised response contracts; accessible response handling; unique discovery tracking | V2 activity assignments/responses, original and revised evidence; seed hooks without speculative awards | No compulsory task in break; everyone can submit without public speaking; clicks do not imply understanding; no unapproved seed payout |
| 5. Daily Five | Two unscored demonstrations; five released questions; 15-minute answer form; main-game submission and companion read-only view | Versioned questions/keys; server deadline; initial answers retained; accepted-equivalent and expiry review rules | V2 question set, individual attempt, answers, provisional grading and review history | Demonstrations/keys do not leak; answers persist; incorrect genuine attempt remains an attempt; no scored companion submission |
| 6. Question Quest credits | Separate free-help/competition entry; show 30-credit cost and group balance; MC Good judgement; selected public question | Atomic stake debit and once-only +50 Good award; scoped private replies; CC correction via reversing/compensating events | Extend V2 ledger with linked debit/award/correction events and economic policy revision | No overspend, duplicate charge or duplicate award; failed submissions uncharged; ordinary help free; Version 1 Quest unchanged |
| 7. EOD and private review | Truthful reflection/receipt; operational closure; MC evidence review; CC private ratings; optional mobile recap | Closure independent from pending baseline marking; approved trophy rules; private 50:50 assessment after rubric approval | V2 EOD, assessment revisions/approval and reward receipts | Pending does not become zero; next day stays locked; original evidence retained; no public baseline scores |
| 8. Full acceptance | Role-by-role journey on desktop/mobile with keyboard access and readable layout | API security/concurrency/recovery rehearsal and observed full-flow browser tests | Disposable 25-player/five-group dataset; V1 preservation snapshots; restore/retry checks | All applicable decisions settled; full 240-minute sequence rehearsed; zero unexpected console/API failures; no V1 changes; build passes |

## UX requirements applied in every phase

- Keep Version 2 visually and functionally distinct from Version 1. Name the current cohort/session; retain a clear return path.
- Reuse the existing VOW branding, UI components, expedition theme and typography. Staff pages prioritise preparation/status; the Player page prioritises the next available action.
- Use real names in group and account views. Avoid raw account IDs, JSON editors or policy identifiers in routine workflows.
- Show learner energy and group-owned credits as different balances with ownership labels. Never show another learner's energy to a Player.
- Provide deliberate loading, empty, waiting, success, stale-data, failed-save and unauthorised states. Retain a failed preparation form so the CC can correct/retry it.
- Avoid automatic mutation replay after reconnect. Keep explicit submission pending states and prevent repeated clicks from posting twice.
- Use labelled fields, keyboard-operable controls, visible focus, announced errors/status, comfortable touch targets and reduced-motion support.
- Validate 1440px desktop, 768px tablet and 390px/320px mobile layouts. Horizontal overflow, overlapping controls, clipped text and hidden action buttons are failures.
- Hide private data on sign-out/background navigation until fresh authorisation succeeds. Do not store private snapshots in browser storage.

## Automated checks and user testing

Unit tests cover policy selection, preparation grouping/validation, timer and economic calculations, response revisions and client request race handling. Database tests run against disposable MongoDB replicas and cover transactions, concurrency, duplicate events, scope and Version 1 preservation. API checks cover auth, current permissions, origin, request bounds and server-controlled fields. Render/component checks cover each role and error/empty states; browser tests exercise real clicks/forms and capture desktop/mobile screenshots.

For each phase record the exact test command, pass/fail/skip counts, build result, browser observations, remaining limitations and status in the implementation report. A mocked component preview is useful for layout inspection but is not proof of the full authenticated application flow. A local test is not hosted or human classroom acceptance.

### Manual UAT scripts

1. **CC:** select Version 2, prepare five groups of five, assign MCs, review opening accounts, configure/review content and authorise release. Confirm a duplicate click/retry cannot reallocate credits.
2. **MC:** see only assigned groups, open the scheduled activity, monitor 25 learners, record technical support, handle release exceptions and complete the teaching sequence without exposing private scores.
3. **Player:** see only their group/account, acknowledge released rules/SOD, choose a retained genre, start/resume the same scenario, submit link and findings, complete released learning/questions/EOD and review optional material.
4. **Failure cases:** expired session, revoked MC access, missing account, invalid evidence URL, outage, refresh mid-attempt, simultaneous genre switch, competing credit spends, insufficient group credits and correction after judgement.
5. **Preservation:** perform the Version 1 scheduled, original Level 1 retry and existing Quest journeys; verify their saved policies, balances, assignments, deadlines and results are unchanged.

## Remaining rule decisions

- Shared genre choice and the V1-style acknowledgement lock are implemented in Phase 3. No 17-bank fallback or fifth genre is imported.
- Late starts require 90 minutes remaining. Exceptional catch-up, extensions and corrections after teaching still need their own approved rules; staff can record technical support without changing original evidence or deadlines.
- Supply the five Version 2 rubric maxima if /34 is required. Version 1 retains /33. Qualitative review can remain pending without fabricated marks.
- Supply seed amounts, mastery/discovery eligibility and optional fruit retry/mobile-answer rules.
- Confirm trophy timing anchors and the Day 1 contribution to Communication 35 / Consistency 35 / Cognition 30.
- Competition decisions are settled and implemented: 30-credit stake, separate +50 Good award, no non-Good refund/award, no weekly slots, same-run funds, audited debt on an uncovered CC reversal, debt-blocked spending and future-award repayment. Ordinary help stays free.

Unspecified rubric/reward values are handled through explicit CC configuration and approval in Phase 7. Their dependent marks/payouts remain pending until configured; no synthetic defaults are applied. Exceptional extensions, retries, post-opening amendments and after-class answers remain outside the approved Day 1 scope.
