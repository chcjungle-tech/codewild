# VOW V2 Day 1 — advance-release UI and acceptance

New sessions with the saved `scheduled-player-openings-v1` timing policy use advance-release controls. Sessions without that marker retain their original controls and release rules. This change does not migrate V1 or old V2 sessions.

## MC navigation

Open **Version 2 · Day 1 → Releases**. Choose the group in view, then choose **Selected group** or **All my groups** for the releases you want to apply.

- **Release in advance** schedules an individual approved task.
- **Release all approved tasks** schedules all currently eligible, unscheduled tasks. Unapproved packs are excluded; the server still checks every supplied revision and group.
- The confirmation lists the groups and tasks. Scheduling freezes the selected approved content and spends no energy or credits.
- Buttons and stage tabs show Not released, Scheduled, Waiting for prerequisites, Available, Blocked or Class ended. A scheduled task is not presented as already available to Players.
- Opening and SOD apply to the whole session; Forest and later releases apply to selected assigned groups. Stage status is explicitly labelled for the group in view.
- Browser approval remains under **Learners → Browser access**. Question judging remains under **Questions**. Actual group closure remains under **Close day** at the class end.

## Player behaviour

The PC activity panel shows its scheduled opening and applicable deadline. Waiting notices also appear when inspecting a locked checkpoint. Personal discovery and break times are retained. Research topics, worked examples and the Daily Five scene use their own timing messages. The scheduled opening countdown requests a fresh snapshot when it reaches zero; it never unlocks a task locally.

Missing originals and earlier tasks still block later stages. Demonstrations retain ten minutes each. Daily Five retains its fixed fifteen-minute group window and MC-approved browser boundary. Its exact deadline is not presented as the class end when the opening is still blocked. Free ordinary help remains available after competition closes. Player gameplay remains PC-only.

## Test scope

`npm run test:v2:day1:advance:browser` creates disposable data and exercises actual CC approval, MC individual/bulk advance release, cancellation, group scope, early Player denial, check-in/handbook/SOD, predefined discovery, refresh, break, Forest originals, discussion, demonstrations, browser pairing, Daily Five, EOD, team moves and closure. It also checks responsive staff controls, PC layouts, mobile blocking, V1 user preservation and separate V2 accounts.

The four-hour rehearsal uses explicit, disposable database clock shifts which move scoped V2 timestamps together. There is no production API for changing server time. Additional group members submit original responses through the real backend service. Separate database tests exercise the 25-player command sequence and server timing directly. The older browser scenarios explicitly use legacy-policy fixtures to protect old-session behaviour.

The combined `npm run test:v2:player:acceptance` command now includes this new-session scenario as well as the legacy scenarios and tenant authentication. All browser stages run sequentially because they share the local test port.

## Completed local verification

Phases 2 and 3 are complete locally. The final production build passed, including the MC Forest and worked-example briefing buttons.

| Check | Passed | Evidence |
| --- | ---: | --- |
| V2 regression suite | 241 | `tmp/v2-advance-phase23-regression.log` |
| V1 Day 1 regression suite | 52 | `tmp/v2-advance-phase23-v1.log` |
| New advance-release browser workflow | 52 | `tmp/v2-advance-browser-verified/results.json` |
| Legacy Daily Five / Forest browser workflow | 108 | `tmp/v2-advance-legacy-daily/results.json` |
| Legacy Quest / EOD / rewards browser workflow | 86 | `tmp/v2-advance-legacy-final/results.json` |
| Real-password HTTP checks | 61 | `tmp/bub-v2-tenant-http/results.json` |
| Tenant and role navigation browser checks | 140 | `tmp/bub-v2-ui-phase1/results.json` |

This is 293 regression checks and 447 browser/API checks across separately executed stages. The final 12 focused component checks also passed after restoring the MC briefings; they overlap the regression coverage and are not added to those totals. Build evidence: `tmp/v2-advance-phase23-build-verified.log`. Focused evidence: `tmp/v2-advance-ui-briefing-tests.log`.

No real batch was opened, reset or released by these tests. No push or deployment was performed. Hosted sign-in, the real classroom PC/browser setup, staff-approved batch content and reward rules still require the operator checks listed in the player acceptance handover.
