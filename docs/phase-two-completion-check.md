# Phase 2 implementation and verification

16 December 2026. Changes and checks are local. Nothing was deployed, and no production learner records were changed.

## Player journey covered

| Step | Implemented behaviour | Evidence |
| --- | --- | --- |
| Enter Phase 2 | Attendance and enrollment gates protect direct writes as well as the interface. | Database integration tests. |
| Complete foundation tasks | Requirements, private drafts, checks, explanations and submission work together. Accepted tasks show a saved completion and a **View next objective** button. | Actual Level 1 Task 1 submission; persisted 1/25 progress; next task unlocked. |
| See the result | HTML/CSS screens render actual learner source without Node startup. Other app scenarios retain the Node runtime. | Real game screenshot below; sandbox and source assertions. |
| Recover from problems | Draft conflicts preserve device code; startup waits are bounded and offer a refreshed Code Lab. | Conflict inspection in game; draft, timeout and cancellation regressions. |
| Advance as a crew | Ownership, catch-up work, handoffs, individual staff approvals and level gates are enforced. | Isolated database tests, including Levels 3–10 progression. |
| Earn rewards | First awards, retries, review corrections and certificate gates retain their existing once-only rules. | Reward and certificate integration tests. |
| Revisit Phase 1 | Phase 2 players can view and replay earlier missions. | Existing return navigation and replay regressions. |

## Repairs in this pass

- Completed tasks no longer promise to open the next task while leaving the current task selected.
- Short landscape screens keep avatar messages and reply buttons reachable through scrolling.
- Graduation notices handle a missing historical review safely.
- HTML/CSS **Run app** now opens the learner's screen directly. It includes local CSS and Bootstrap, and never substitutes an expected solution.
- The direct screen preview blocks scripts, external requests, navigation and form submission. Full JavaScript/server execution continues through the private runtime.
- Node startup timeout recovery now provides an explicit **Open refreshed Code Lab** action.

## Automated checks

- Broad Phase 2 suite: **217 passed, 0 failed, 0 skipped**, against a disposable MongoDB replica set. Includes academy, foundation, alumni, runtime and helicopter test files.
- Preview and mission interaction checks after the preview change: **28 passed**. These overlap the broad suite; they are not an additional 28 distinct tests.
- Supplemental attendance, single-member progression and runtime recovery checks: **9 passed**. Map checks: **3 passed**. Programme policy/projection checks: **13 passed**. These batches also overlap the broad suite.
- An older map assertion expected completed sprint history to switch programmes. It now matches the saved-programme policy, retaining the existing route. No routing policy was changed to satisfy the test.
- A map integration rerun was interrupted by a long host pause; a fresh isolated run passed all three map cases.
- `git diff --check` passed. Isolated production build passed: `CODEWILD_BUILD_CHECK=1 npm run build`, exit code 0, including all eight static pages and build traces. An earlier build was stopped after the host pause; this result is from a fresh complete run.

Reproduce the broad suite in PowerShell:

```powershell
$phaseTests = rg --files tests | Where-Object { $_ -match '(academy|foundation|alumni|runtime|helicopter).*\.test\.mjs$' }
$phaseArgs = $phaseTests | ForEach-Object { '--test-file=' + [IO.Path]::GetFileName($_) }
node scripts/check-day-one.mjs --test-concurrency=2 @phaseArgs
```

Run the additional cases:

```powershell
node scripts/check-day-one.mjs --test-file=phase-two-attendance.test.mjs --test-file=phase-two-map.test.mjs --test-file=single-member-phase-two.test.mjs --test-file=runtime-startup.test.mjs --test-file=foundation-runtime-status.test.mjs
```

The test runner starts and stops its own isolated database. Progression fixtures sometimes set accepted status directly to isolate a later gate; these tests do not mean every task was played manually.

## Actual game evidence

![Actual learner HTML screen rendered inside Code Lab](../outputs/phase-two-task-qa/screen-preview-verified.jpg)

The preview showed the actual Camp desk heading, input and Ready status. Its iframe had an empty sandbox permission list. Source inspection confirmed that the screen used the selected draft, with the trusted preview policy applied.

Earlier successful submission and mobile completion evidence is in [the task flow check](phase-two-task-qa.md).

## Release verification still required

- **Full browser Node preview:** the embedded browser could not connect to the provider within the startup limit. Its failure recovery works, and real HTTP execution is covered by automated tests, but a successful Node preview in an installed supported browser is still unverified. The direct HTML/CSS preview was verified successfully.
- **Physical devices:** Android/iPhone keyboards, rotation and browser-specific runtime behaviour need physical-device verification. Browser viewport checks cannot establish these results.
- **Deployment:** deployment, live configuration and a production smoke test have not happened in this pass.

The code and automated coverage are substantially complete locally. These release checks must be resolved before calling Phase 2 fully verified in production.
