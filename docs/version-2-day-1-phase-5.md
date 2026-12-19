# VOW 2.0 Day 1 — Phase 5

Status: implemented and verified locally at `/bub-v2/day1`: two unscored worked examples, versioned Daily Five content, MC group releases, a server-enforced main-game browser, fixed group deadlines, answer drafts/originals and separate staff reviews. Question Quest credit transactions, EOD and final assessment remain later phases. No real cohort was migrated, opened or changed.

## Teaching and timing

CC configures exactly two distinct worked examples with walkthroughs and five questions with explicit approved answer equivalents. Incomplete drafts can be saved. Approval requires complete content and explicit review; changed saves create a revision and invalidate approval. Exact reuse of a demonstration prompt as a quiz prompt is rejected at readiness; CC still reviews semantic distinctness.

An assigned MC releases worked example 1 from class minute 185, after that group's Forest discussion. Example 2 opens from minute 195 and only after ten actual minutes since example 1's release. Daily Five opens from minute 205 and only after another ten actual minutes. The first example release freezes the whole pack. Examples are labelled unscored and create no graded attempt or reward.

MC's quiz release opens one fixed **15-minute group window**. Late entry, reload, browser transfer and repeated Start do not restart the clock. A full fifteen minutes must fit before the saved class end; no late release silently shortens or extends the class. A learner who joins an already open group window receives its remaining time, as shown before Start. This is distinct from the discovery baseline's actual-start 90-minute policy.

## Main-game and companion access

The user explicitly selected MC-enabled main-game answer sessions. Screen width, user-agent and a client `mode` field grant no access.

- Authenticated V2 HTTP requests establish a random opaque browser cookie, `vow_v2_daily_device`, with HttpOnly and SameSite=Strict; HTTPS uses Secure. The raw token is never included in JSON or stored in application records. Database records hold its hash.
- A learner requests access from their intended browser and shows its code to MC. The assigned MC selects that code and records an approval note. Other browsers for the same signed-in learner remain read-only companions.
- Start, Save and Submit recheck the current learner, enrolment, browser token, account auth version and approved session inside the transaction. Injected body flags/tokens cannot authorize a companion.
- Approving a replacement browser revokes the previous approval atomically while retaining the original attempt, deadline and answers. Staff can explicitly revoke a pending/approved browser with a note; revoked browsers must request again. CC can revoke for security but cannot grant main-game access.
- Ordinary companions can read released demonstrations/questions and their attempt status. Saved answer entry remains in the approved main-game browser. Signing out hides private workspace content; possessing this cookie alone is not authentication.

The browser key is host-scoped but grants are tenant/run/learner/group scoped. New account auth versions require renewed approval. Access requests and grants are inside the class window. V1 authentication/session handlers are unchanged.

## Answers and review

Learners explicitly Start, save drafts and submit their five answer fields. Partial submissions are allowed with at least one nonempty answer and an own-attempt declaration. Blank fields stay unanswered; incorrect genuine responses are preserved. Conflicting saves retain local answers and offer explicit saved-draft recovery. A submission freezes the original answers and timestamp; identical retries do not create another original.

Approved-key comparison normalizes Unicode, case and whitespace. It recognizes only CC-approved equivalents; it does not guess semantic similarity or call an AI grader. Provisional states are Match, Needs review and Unanswered. Private answer keys are never returned to Players. Player grading status is withheld until the group's deadline, including after early submission.

MC/CC can append a scoped accepted-equivalent or incorrect judgement to a submitted question with a reason. Ordered review revisions retain corrections even at identical timestamps; original answers and provisional evidence remain immutable. Private staff reasons are excluded from Player responses. Counts of matches/accepted answers are separate from final assessment, baseline rubric, energy, credits, seeds and trophies.

An expired unsent draft remains an expired draft. Staff can record factual expiry context after the deadline without inventing an on-time submission, resetting time, accepting late replacement answers or awarding marks. Any future late-submission acceptance/catch-up policy requires its own explicit contract. A read does not auto-submit or auto-grade an expired draft.

## Backend and database

The V2 endpoint adds `daily-content-save`, `daily-content-approve`, `daily-release`, `daily-session-request`, `daily-session-approve`, `daily-session-revoke`, `daily-start`, `daily-save`, `daily-submit`, `daily-review` and `daily-expiry-review`. Mutations require saved run/content/pack versions and bounded request IDs. Browser identity comes exclusively from the server cookie context. Draft versions and original submission IDs prevent stale writes/reviews.

Eight tenant-local V2 collections were added: `cwBubV2DailyPack`, `cwBubV2DailyContent`, `cwBubV2DailyRelease`, `cwBubV2DailySession`, `cwBubV2DailyAttempt`, `cwBubV2DailyRevision`, `cwBubV2DailyReview` and `cwBubV2DailyEvent`. Unique indexes, current scope checks and the existing V2 day transaction fence prevent competing releases, duplicate originals, unauthorized browser writes and unscoped staff review. Audit failure rolls back the corresponding evidence/review/access changes.

V2 request bodies are bounded at **1 MiB** to accommodate complete multilingual content and answer alternatives. V1 request limits are unchanged. No V1 model or game logic is modified, and none of these operations spend energy/credits or mint rewards.

The existing VOW theme, fonts, logo, Panel/Badge and button styles are reused. New forms have explicit labels, status/waiting/conflict states and visible sections; no native disclosure controls or dropdown section selectors are introduced.

## Repeatable checks

- Selected regression gate: **193 passed, 0 failed, 0 skipped**, including V2 and selected V1 regressions.
- After increasing the content transport bound, **31 final focused checks passed, 0 failed/skipped**. These overlap the regression gate and add the multilingual HTTP test; they are not 31 additional independent tests.
- The production build passed with the final application code.
- The authenticated browser rehearsal passed **66 checks**, including main-game approval, an independent companion browser, direct companion API rejection, desktop-resize rejection, fixed group deadline, saved-answer reload, stale-draft recovery, partial/incorrect original answers, private keys/early grading, equivalent and expiry review, browser transfer, unchanged balances/V1 records and zero client runtime errors. Mobile layout checks passed at 390px and 320px.
- Browser test waits were corrected to wait for enabled approval controls and the completed access refresh. These were harness timing assumptions; the final passing rehearsal uses the unchanged production build. Screenshots are available under `tmp/bub-v2-phase5-browser/`.

```powershell
npm run test:v2:day1
$env:CODEWILD_BUILD_CHECK = '1'
npx next build --webpack
npm run test:v2:day1:phase5:browser
```

All automated fixtures use disposable MongoDB and fictional learners. The 25-player database rehearsal covers browser requests/approvals, fixed group windows, drafts, concurrent duplicate submissions and unchanged balances. Focused checks cover actual ten-minute example boundaries, private keys, companion API rejection, browser transfer/account revocation, stale drafts, partial/incorrect attempts, original preservation, accepted-equivalent corrections, audit rollback, expiry notes and bounded Unicode transport.

The browser rehearsal runs CC approval, MC releases, distinct same-learner browser contexts, code approval, read-only companion API checks (including desktop resize), main-game draft/reload/conflict/submission, staff equivalent review, expiry review and browser transfer. Two disposable example-release timestamps simulate elapsed teaching time; a separate valid expired-group fixture tests expiry review. There is no application API for client-supplied clock overrides. Full timing is tested through the backend, not by claiming a real twenty-minute lesson or fifteen-minute wait was observed.

Evidence paths are `tmp/bub-v2-phase5-regressions.log`, `tmp/bub-v2-phase5-build.log` and `tmp/bub-v2-phase5-browser/`. This is local automated acceptance, not hosted deployment or classroom UAT. Previously documented V1 database failures remain unresolved; selected regression results do not claim the whole repository suite is green.
