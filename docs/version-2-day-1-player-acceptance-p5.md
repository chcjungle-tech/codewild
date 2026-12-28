# VOW V2 Day 1 — P5 acceptance

P5 is the combined acceptance and testing handover after the PC player UI phases P1–P4. It adds no new reward policy, content, release rule or gameplay stage. Version 1 remains separate.

## Repeat the automated checks

From the project folder, run:

```powershell
npm run test:v2:player:acceptance
```

The command builds `.next-check`, runs the complete V2 Day 1 regression list and the existing V1 Day 1 regression list, then runs arrival/discovery/break, Forest/practice/Daily Five, Question Quest/EOD/rewards and real-password college navigation checks. Browser rehearsals run sequentially because they share a test port. An occupied test port stops the check; an existing server is never killed.

Evidence is saved in a new `tmp/v2-player-acceptance-<timestamp>/` folder. Read `results.json` first, then the named log for any failed stage. Browser screenshots are inside `arrival/`, `daily/` and `eod/`. The existing tenant harness saves its additional screenshots and report in `tmp/bub-v2-ui-phase1/` and `tmp/bub-v2-tenant-http/`.

For a previously successful production build with unchanged application code:

```powershell
npm run test:v2:player:acceptance -- --skip-build
```

The report explicitly records that the build was reused. Build again after changing application code or styles. These checks use disposable databases; they do not reset, approve or release `college-for-test`. Browser tests use elapsed-class fixtures to avoid waiting four hours; service acceptance separately exercises the real command sequence.

After a test-harness or environment failure, resume unfinished stages only when application code and the production build are unchanged:

```powershell
npm run test:v2:player:acceptance -- --resume=tmp/v2-player-acceptance-<timestamp>
```

The report retains previous failures and their log paths. Passed stages are reused explicitly. Start a fresh run after a product change.

## Quick manual rehearsal in college-for-test

Use a PC with a window at least 1024 × 600. Phones and tablets cannot play. CC and MC retain their staff navigation. Keep separate browser profiles for each role.

| Step | Who and navigation | Expected result |
| --- | --- | --- |
| 1 | CC → select **College for test** and the cohort → **Version 2 · Day 1** → current session | The correct college, cohort and session are visible. Check the schedule before opening the day. |
| 2 | CC → **Content** → **Day 1 basics**, **Forest**, **Daily Five** | Save the required content and approve each pack. Save and failure messages are readable. Approved content matches the intended batch. |
| 3 | CC → **Groups** | Team names, players and assigned MC match the batch. Confirm reward rules through **Rewards** before any payouts. |
| 4 | MC → **Version 2 · Day 1** → **Releases** → **Induction and SOD** | Open Day 1 during its class window. Release SOD after the induction wait. Disabled controls explain what is missing. |
| 5 | Player → V2 Day 1 → **Week 1** → **Day 1** | Clouds open the day. Check in, read and acknowledge the handbook and released SOD. Energy and group credits come from V2 accounts. |
| 6 | Player → route selection → mission → discovery | Seven saved random genre choices lead to a question and explicit Start. The full discovery deadline survives refresh. Save a draft, then submit with confirmation. |
| 7 | Player → **Break**; MC → **Releases** → **Forest stages** | The protected break is respected. MC releases the permitted Forest stages for the selected group. |
| 8 | Player → **Forest** → **Network**, **Cache**, **Connect the Dots** | Research prompts and own examples are separate from the player's explanation. Saving differs from submitting. Originals remain available. |
| 9 | MC → **Forest stages** → release discussion; Player → **Discussion** | All group originals are required. The guide appears after release; it supplies no example answers. |
| 10 | MC → **Examples and quiz**; Player → **Practice** | Each worked example has its own ten-minute demonstration. Example two and Daily Five remain locked until permitted. |
| 11 | Player → **Daily Five** → request answer access; MC → learner browser approval | Only the approved browser can answer. Another session is a read-only companion. Save, review and submit within the fixed group deadline. |
| 12 | MC → **Close day** → release EOD; Player → **EOD** | Save and submit a truthful reflection, including partial progress. The summary does not invent completed tasks. |
| 13 | CC → **Reviews** and **Rewards**; MC → **Close day** | Apply approved review/settlement rules. Player sees settled own-account rewards or Pending. Private marks stay with CC. |
| 14 | Player → journey settings, flight map, earlier checkpoints | Tab focus is visible, Escape closes dialogs, reduced motion works, and returning to an activity keeps drafts. A small PC window shows the size message and resumes the same activity when enlarged. |

Do not advance the local machine clock to bypass a live session. Use a disposable rehearsal or an authorized staff schedule for testing. Browser automation passing is local acceptance, not approval of batch content or proof that a hosted deployment is ready.

## Remaining human checks before a real batch

For new sessions using the advance-release timing policy, MC uses **Day 1 → Releases → Selected group / All my groups** to schedule individual or all approved tasks. Players retain their scheduled opening times and deadlines. Older sessions retain the manual release navigation in the table above. The combined acceptance command now also includes the new-session advance-release rehearsal; see [the current handover](version-2-day-1-advance-release-phase-2-3.md) for its separate verification results.

- Sign in on the actual hosted URL as CC, MC and Player; verify environment configuration and college routing.
- Check the real PC/browser setup, keyboard use and a screen reader with a human reviewer.
- Staff confirm the batch schedule, players, MC assignments, approved content and reward rules.

No deployment, real-batch release, database reset or reward settlement is performed by this acceptance command.

## Local verification — 22 December 2026

The combined report passed: 229 V2 tests, 52 V1 Day 1 tests, 265 connected gameplay browser checks, 57 real-password HTTP checks and 140 tenant/navigation browser checks. The successful P4 `.next-check` build was reused because P5 changes test tooling and documentation only. No application source, schema, account balance or live batch was changed in P5.

The tenant stage initially exposed stale test assumptions: native date increments were being attempted on an empty replacement-session date, and the custom scenario editor was assumed to be the new-session default. Complete date/time values and an explicit custom-content fixture now cover that editor; predefined gameplay remains covered separately. The navigation test now uses the PC game frame, its explicit Week/Day controls and the small-window gate. Failed attempts remain in the report history; only that stage was resumed after the harness fixes.

Evidence: `tmp/v2-player-acceptance-2026-12-22T12-36-44-882Z/results.json`. The hosted, physical-PC and human checks above remain pending.
