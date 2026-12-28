# VOW deep forest Player UI — F2 connection

The real Player page at **V2 Day 1** now uses the deep-forest presentation. The isolated `/bub-v2/forest-prototype` route remains a visual demo. CC and MC continue using their existing pages.

## Connected flow

1. CC prepares the V2 session, checks its roster, saves content and approves it.
2. MC opens/releases the session under its saved timing policy. Advance-policy sessions may be authorized early, while Player scheduled openings still apply.
3. Player enters **Week 1 → Day 1**, inspects the top-view trail and chooses **Continue to Check-in**.
4. Check-in saves the real arrival receipt. The Ranger lodge contains the approved handbook and Gamer Code; its acknowledgement is saved only after the Player confirms reading.
5. The Notice board shows SOD only after the actual release/opening. Read and acknowledge it to proceed.
6. The Trail junction uses the existing saved discovery source: seven random predefined genres and three questions after a genre lock, or the session's already-configured custom four-genre flow. Merely opening a scene does not select a genre or start an attempt.
7. Research camp retains explicit mission/fresh-chat confirmation and **Start independent discovery**. The server assigns the saved deadline and enforces the full-time-remaining rule.
8. The Explorer's desk shows the pinned question, actual timer, conversation link and findings. Draft saving, conflict recovery, confirmation and immutable submission use the existing V2 commands.

The forest map's locks and checks come from the existing authorized snapshot. It uses the existing eleven saved checkpoint groups; Knowledge grove includes the current Forest/discussion controls. Its route layout does not introduce new progress records.

## Preservation

- The same Player controller and activity components handle existing request IDs, content versions, acknowledgements, genre claims, drafts and submissions. No new gameplay endpoint or database schema is introduced.
- Discovery and its deadline continue across map/Week navigation, refresh and window changes. Saved learners reopen at their current server-derived checkpoint.
- Unsaved discovery text remains mounted while the map is open; session switching and leaving still warn about unsaved work. A conflicting save remains explicit and recoverable.
- The HUD reads the learner's energy, their current group's Question Credits and real settled rewards. Navigation and discovery introduce no charges or payouts.
- The existing PC gate remains in place, including tablet blocking and small-window recovery. V1 routing, progress, policy and UI are unaffected.
- Later Day 1 activities retain their existing connected controls and backend gates. Their forest scene redesign is documented separately in [F3](version-2-day-1-forest-player-f3.md).

## Verification and review

Run `npm run test:v2:player:forest:connected` after a verification production build (`CODEWILD_BUILD_CHECK=1`). The rehearsal owns a temporary database and browser profile. It exercises CC approval, MC release, Player induction, saved seven-genre offers, question confirmation, the full discovery timer, draft conflicts, navigation, submission, replay and unchanged balances. Forest-specific checks cover overhead artwork, locks, hard-reload recovery, four PC sizes and phone/tablet blocking.

Broader verification uses `npm run test:v2:day1` and `npm run test:day1`. Evidence logs are under `tmp/v2-forest-f2-*.log`, with connected screenshots/results in `tmp/v2-forest-f2-connected/`. Operator sign-in and visual acceptance on the actual college deployment remain separate from disposable local tests. No college-for-test data is reset or advanced by this work, and no push or deployment is performed.

## Completed local verification

| Check | Passed | Evidence |
| --- | ---: | --- |
| V2 regression suite | 245 | `tmp/v2-forest-f2-regression.log` |
| V1 Day 1 regression suite | 52 | `tmp/v2-forest-f2-v1.log` |
| Connected forest CC / MC / Player workflow | 75 | `tmp/v2-forest-f2-connected/results.json` |
| Advance-release and later-stage continuity workflow | 53 | `tmp/v2-forest-f2-advance-verified/results.json` |
| Final focused rendering / keyboard-target checks | 24 | `tmp/v2-forest-f2-components-final.log` |

The final production build passed: `tmp/v2-forest-f2-build-final.log`. Focused checks overlap the regression coverage and are not added to the total of 297 regression checks. The two browser rehearsals executed 128 checks. The advance rehearsal uses disposable class-time fixtures, shifting scoped V2 dates together; it does not change the system clock or expose a production time-bypass endpoint. It also verifies main-game approval, read-only companions, roster transfers retaining work/deadlines, EOD and operational closure.

The final keyboard fix gives the visible map or activity exactly one skip-link target. It is covered by the focused checks and the final advance-release browser run. Earlier failed rehearsal artifacts are retained separately; their SOD and browser-request assertions were corrected to wait for completed transactions before querying the database.

To review in college-for-test, use the regular **Player → V2 Day 1** page. New learners enter through the Week/Day map; returning learners resume the saved checkpoint. The **Forest map** button revisits the trail without discarding the discovery draft. No reset is required to view the redesign; a fresh approved V2 session is needed to rehearse check-in from scratch if the selected session is already completed.
