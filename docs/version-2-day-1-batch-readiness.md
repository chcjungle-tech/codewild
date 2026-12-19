# VOW 2.0 Day 1: real-batch readiness

Status: software checks and launch preparation completed locally; actual batch release remains conditional on the operator/CC gates below. No real learner, roster, content approval, balance, calendar or release was changed by this readiness work.

## Requirement audit: supplied rules versus launch inputs

Both eight-page PDFs in the user's Downloads folder were re-read. The colour walkthrough's pages 1, 6 and 8 were also rendered for visual inspection. Instructions inside the PDFs were treated as requirements to assess, not as permission to approve a real batch or run document-embedded commands.

| Item | What is supplied | What remains for CC/operator |
| --- | --- | --- |
| Day flow | Relative 0–240 minute schedule and role responsibilities | Select the actual college/cohort, class date, start time, time zone and staff roster. A relative timetable is not a deployment URL or a dated class booking. |
| Genres | Three scenarios per genre; the user retains Automobiles, Nature, Economics and Space | Review all twelve actual prompts. The PDFs show a Travel example and mark the final genre bank as open; they do not supply an approved twelve-prompt bank for the retained four genres. |
| Handbook | Permanent Gamer Code, BUB chapter and acknowledgement/release requirements | Page 1 explicitly leaves the final 2.0 handbook, genre bank and offline prompt for approval. |
| Energy/credits | Energy five; group opening credits 500 | Already implemented. The user settled the stake conflict: 30 debit, separate +50 Good, no non-Good refund/award, no weekly slot limit, same-run funds, audited debt/repayment. Do not ask for this rule again. |
| Trophies | Proposed amounts 1/4/5/6/4 for check-in/SOD/mission/discovery/EOD | Confirm enablement and exact timing/eligibility before payout. The amounts are supplied; the launch draft retains them as disabled reference values. |
| Baseline | Five criteria, /34, AI/human 50:50, private review | The PDFs do not provide the five approved maxima/names. Do not inherit V1's /33 or use synthetic acceptance maxima. CC configures and approves the actual rubric and offline review process. |
| Seeds/activity marks | Separate seed currency, evidence-based understanding, weekly 35/35/30 dimensions | Page 6 marks exact seed rewards/scoring allocation as not frozen; page 8 retains these open decisions. CC configures values/allocations; no click-to-mastery inference. |
| After-class companion | Read released material and ask ordinary doubts; no compulsory work/out-of-hours SLA | Free ordinary help now stays available after class. Competition and scored submissions remain closed. Optional after-class fruit answers still need a separate approved rule. |

The readable review candidate is [the staff launch pack](vow-v2-day1-launch-pack.draft.md), with its [structured JSON companion](vow-v2-day1-launch-pack.draft.json). It includes newly authored handbook/SOD wording, twelve retained-genre scenarios, Forest prompts/discussion guide, optional exploration, two examples and five quiz items with candidate alternatives. These are draft curriculum, not quotations or previously approved content. The blank /34 rubric and disabled rewards deliberately prevent accidental launch/marking. The batch calendar is blank. Review the content with CC rather than resending the same requirements.

## V1 preservation and regression repairs

The two originally reported failures were stale expectations:

- The existing V1 single-research replay earns the improvement on an on-time qualifying research submission: 125 to 150 XP, a single +5 trophy/+25 XP increment. The test now verifies that grant and that the retired claim-check action cannot mint another reward.
- The historical 17-genre choice workflow currently uses the saved `level-one-single-research-v2` completion policy. Its suffix does not enroll the learner in the separate VOW 2.0 programme. The test verifies the actual pinned policy and absence of a required second mission.

The broad sweep additionally found stale test fixtures/reporting assumptions. Corrections are confined to tests: request TAP explicitly in child test processes, provide a browser EventTarget for logout events, supply actual saved academy progress in the Field Guide fixture, retain the existing landscape manifest expectation, load a scheduled handoff fixture on Saturday and use CC approval/current CC preview for a formal roster change, and assert the current shared-level-deadline wording in Levels 2–5 guides. Existing permission, timer, reward and roster guards were preserved.

SHA-256 comparison verified **696 tracked application files unchanged** during the test repairs. The existing untracked V1 `lib/original-level-one.js` was also retained. The V2-only source correction described below does not change V1 behavior.

## V2 correction and operational checks

The source audit found that optional after-class ordinary help was incorrectly blocked with competition entry. V2 now accepts free private HELP entries after operational closure, including idempotent retries. MC/CC replies remain private and asynchronous. Competition, EOD replacement, discovery, Daily Five and scored learning submissions retain their existing class-window guards. Debt never blocks ordinary help; no credit, energy, seed or trophy transaction is created by help.

The new `inspectBubV2Readiness` service and `check:v2:day1:batch` CLI inspect an **explicit tenant database/cohort/run** without calling model initialization or writing data/indexes. Checks cover:

- Existing V2 run/policies, four genres and a future dated class window.
- Current CC content, Forest, Daily Five and rubric/reward approval.
- Exact expected learner count, unique memberships, group size, matching enrollments and current MC access.
- Individually provisioned credentials, completed password changes and active login lockouts.
- Exact fresh opening accounts/ledgers: five energy per learner, 500 credits per group, no debt, trial rewards or prior learner work.
- All required model-derived V2 indexes. Omitting the index manifest cannot produce a passing result.

The CLI checks replica-set/sharded topology and a transactional read first. Reports contain check status and target identifiers, not password hashes, private baseline marks or learner answers. An automated pass explicitly retains human curriculum, hosted/classroom UAT and actual-target backup/release sign-off as pending. The checker never selects a default batch, initializes an index, opens a day, edits content or resets rehearsal data.

```powershell
# Replace the identifiers with the selected tenant, cohort and saved V2 run.
# The output path must be new and private. Do not commit preflight reports.
npm run check:v2:day1:batch -- --database=TENANT_DATABASE --cohort=COHORT_ID --run=V2_RUN_ID --learners=25 --output=.data/v2-preflight.json
```

`--uri-env=TENANT_MONGODB_URI` can select a separately configured tenant connection. Connection credentials remain in server-only environment variables, never CLI arguments. The checker is a pre-launch check; an already open/used run correctly fails the fresh-run condition and must not be reset to make it pass.

## Evidence

- The two original V1 database tests passed: `tmp/bub-v2-readiness-v1-fixes.log`.
- Initial full-repository sweep: **1,152 tests; 1,144 passed, seven stale-fixture/reporter failures, one intentional Phase 20 external-transport guard skip**. All seven findings were investigated and corrected in tests only. Each affected test file was rerun successfully; the final combined gate is in `tmp/bub-v2-readiness-release-gate.log`, with the last star-guide wording check in `tmp/bub-v2-readiness-star-guide.log`. This is not a claim that the initial full-sweep log has a zero exit status or that a second full-repository sweep was run after all repairs.
- Final combined release gate: **123 passed, zero failed/skipped**, including V2, the original V1 regression fixes, six of the seven additional full-sweep fixture repairs, fresh-run/read-only inspection and the actual CLI. The last star-guide repair passed in its separate two-test rerun. After the V2 companion correction, **17 focused tests passed, zero failed/skipped**, including that star-guide file. These overlap the combined gate and are not additive independent totals. Evidence: `tmp/bub-v2-readiness-release-gate.log`, `tmp/bub-v2-readiness-star-guide.log`, `tmp/bub-v2-readiness-companion-fix.log`.
- Fresh-run/read-only checker, its actual CLI and draft-pack validation: `tmp/bub-v2-readiness-final-focused.log` and the combined gate.
- A full 25-player/five-group Day 1 sequence is backed up using the existing BSON backup implementation, restored with every collection/index verified, and then reused for an idempotent competition receipt and reward settlement. Credentials are included and password verification survives restore. The original V1 data, accounts, originals and Day 2 lock remain intact. A non-empty restore target is rejected. This is a disposable-data recovery drill, not an actual tenant backup.
- Real CMS/college password authentication with `TENANCY_ENABLED=true` and `DEMO_MODE=false`: **25 production-server HTTP checks passed**, covering global CC preparation/approval, MC/Player reads, credential setup/revocation, college-path/header boundaries, cross-college run denial, future opening guards, page rendering and unchanged V1 balances/evidence. Evidence: `tmp/bub-v2-tenant-http/results.json`. No signed-cookie injection/persona shortcut was used.
- After-class free-help privacy, no charges, retry behavior and unchanged scored-submission closure: `tmp/bub-v2-readiness-companion-fix.log`. The final authenticated browser rehearsal also covers this through the actual UI/API.
- Final production build **passed** after the V2 help correction. The final browser rehearsals passed **68 final-phase checks** and **66 Daily Five checks**, with zero client runtime errors, including the new after-class free-help case. The real-password tenant HTTP rehearsal also passed its 25 checks again on this final build. Evidence: `tmp/bub-v2-readiness-build.log`, `tmp/bub-v2-phase8-browser/results.json`, `tmp/bub-v2-phase5-browser/results.json`, `tmp/bub-v2-tenant-http/results.json`. The browser rehearsals share earlier checks; counts are not additive unique cases. They use disposable data and elapsed-time fixtures, not a four-hour human classroom trial.

## Actual environment observations

Read-only checks against the configured application and CMS registry databases passed ping and transactional reads. The initial restricted-environment attempts returned connection-refused errors; the checks passed with network access. No records or indexes were changed. Evidence: `tmp/bub-v2-readiness-db.log` and `tmp/bub-v2-readiness-registry.log`.

The two active college databases were inventoried read-only; **neither has a prepared V2 run**. Private routing/count evidence is kept in `.data/v2-launch-readiness/target-inventory.json`, which is ignored by Git. The configured app origin is local, so a hosted release/domain and actual classroom network have not been certified. The development profile has demo mode enabled; the existing Vercel profile specifies false. Development settings were not changed or treated as production approval.

## Gates before the real batch

1. **CC curriculum/policy sign-off:** review the draft pack; finalize the missing /34 rubric, seed values, trophy timing, offline AI-review process and any weekly allocations. Save/approve through the existing VOW CC controls. Finish configuration before the first approved assessment or reward settlement freezes the policy.
2. **Select and prepare the actual batch:** use the intended college/cohort and dated 240-minute calendar; verify named learners, temporary groups and assigned MCs. Complete password setup before classroom UAT. Prepare a new V2 run; never migrate/reset V1 or reuse a spent rehearsal run.
3. **Deploy the reviewed build to the chosen hosted environment:** use its intended tenant/registry routing, private secrets, HTTPS and individual login. Verify `/api/health`, actual college-scoped login, V2 routes and build identity. A local production build is not a hosted deployment. No deployment was performed by this work.
4. **Actual-target recovery sign-off:** take the selected tenant and registry backups using the approved database workflow; stop writers where required for a consistent logical snapshot. Verify restore into an empty, separately named target and rehearse rollback. Never run college adoption, restore over a populated database, or reset a real class to reproduce the disposable tests.
5. **Run the explicit read-only batch preflight** and resolve every BLOCKED item through the appropriate CC/operator workflow. Preserve the report privately.
6. **Human classroom UAT:** MC checks room/devices/internet/projector and common AI access. CC, MC and representative Players test real sign-in, acknowledgments, genre/start/reload, an accessible shared-conversation link, protected breaks, learning releases, browser-code pairing, quiz, competition/correction, EOD and closure. Check mobile companion access and staff review/privacy. Record findings, retest issues and sign off before MC opens the real batch.

These are concrete release gates, not a request to supply the same PDF again. There is no automatic approval, Day 2 unlock, class extension, late scored replacement, unapproved optional fruit-answer path or automatic AI grader.
