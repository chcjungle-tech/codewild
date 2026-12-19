# VOW 2.0 player journey — P2

The existing `/bub-v2/day1` page now uses the aerial player journey for GAMER users. CC and MC keep their staff workspace. The standalone P1 demo remains at `/bub-v2/player-prototype`; real play does not read its sample state or browser storage.

## Navigation

1. Sign in through the normal college Player workspace and open **VOW 2.0 · Day 1**.
2. Choose the assigned session, then **Explore Week 1 → Board Day 1**. Week and day navigation uses closing/opening clouds. Day 2 and Day 3 remain locked.
3. **Arrival pad → Check in to Day 1** creates the existing V2 attendance receipt. The helicopter advances only after the refreshed server snapshot confirms it.
4. **Open handbook**, read the approved **Gamer Code** and **BUB Day 1** chapter, confirm the reading checkbox and press **Yes, I understand**.
5. Wait for MC release, then **Read SOD → Acknowledge SOD**. The released content and receipt refer to the current content version and SOD release.
6. Choose from the seven real saved random genre offers, then **Lock selected genre**. Choose one of the three questions in that genre and press its **Confirm** button. The timer has not started.
7. Read the independent mission, confirm both acknowledgements, then press **Acknowledge discovery mission**. Press **Start independent discovery** when the server permits a full 90 minutes inside the class window.
8. Read the pinned prompt, enter the full shared-conversation link and individual findings, then **Save discovery draft** or confirm ownership and **Submit discovery evidence**.
9. Submission moves the helicopter to the protected-break checkpoint. **Review saved discovery** reopens the original evidence and its usability status. An expired draft remains missing evidence, not a submission or a zero score.

When resuming a session with saved attendance or an existing attempt, Day 1 opens at the server-derived current checkpoint. The same question, deadline and saved draft are restored. Map navigation changes the view only; it does not write progress or debit an account.

## Data and UI safeguards

- `lib/bub-v2-player-journey.js` derives progress, available stops and account ownership from the authorised V2 snapshot. Local demo flags cannot unlock real activities.
- The HUD reads the player's own LEARNER energy account and their enrolled group's Question Credits. It displays no opening-balance substitutes when a real account is absent. Credit debt is visible and the backend's spending block remains enforced.
- Existing V2 account, credit, energy, timing, content approval, question reservation and submission services are unchanged. V1 collections, routes and policies are unchanged.
- Acknowledgement actions use their original exact payloads. Discovery actions use the existing request-id mechanism, choice/draft versions and transactional commands.
- The countdown uses the saved server deadline and server-time anchor. It remains visible in the HUD during an active attempt even when returning to the week map. An expired timer triggers one refresh for authoritative status.
- Discovery forms remain mounted when switching checkpoints or returning to the week map. New snapshots do not overwrite dirty local findings. A conflicting draft offers explicit saved-draft recovery. Session switching and workspace exit ask before discarding dirty discovery edits; browser reload/navigation also receives the native unsaved-work warning. The saved-discovery review button remains visibly disabled while refresh is pending, then reopens the updated usability status.
- Session/access changes hide personal content through the existing private live-region and session watcher. No private staff marking is added to Player responses.
- Mobile uses the compact helicopter strip and optional expanded map. The activity reader scrolls independently on desktop. Activity changes reset the reader and bring the flight scene into view on mobile. Nested controls no longer inherit the old full-viewport workspace minimum height.

## Later Day 1 activities

Forest, practice, Daily Five, EOD and Question Quest remain accessible through their actual releases and existing V2 controls inside the activity panel or help dialog. Their backend boundaries remain active. P3 still covers the dedicated visual treatment of those activities and the full later-day player experience; P2 does not substitute demo controls or unlock later content.

The optional custom 12-scenario mode remains supported. It uses the existing four genres, one allowed change before mission acknowledgement and random assignment at Start. Use **All checkpoints → Your route** to review or change the genre before it locks.

## Verification

The combined V2/V1 suite passed 141 checks, including receipt/version handling, account separation, the 25-player command sequence, predefined-genre concurrency, legacy discovery, sky navigation and the new player state adapter. Focused UI/state checks passed 16 tests after the final control adjustment. Production build passed.

The predefined browser flow passed 54 checks, including desktop/tablet/mobile layouts, real submission, rejected private-link recovery, retained drafts on map visits, second-tab conflicts, idempotent submission retry and access-ended hiding. The retained custom flow passed 47 checks, including the saved usability review. All 696 V1 application/component/library source files matched the saved baseline.

Logs are `tmp/bub-v2-player-p2-browser.log`, `tmp/bub-v2-player-p2-custom-browser.log`, `tmp/bub-v2-player-p2-regression.log` and `tmp/bub-v2-player-p2-build.log`. Browser/database rehearsals use disposable data; no live college session was reset, approved or opened by this work.
