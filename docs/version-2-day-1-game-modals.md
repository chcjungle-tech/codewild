# Week 1 game modals

The connected V2 Player task dialog now has one visible game header: a checkpoint emblem, Week/Day context, task title, actual saved state, a timer when applicable, refresh and close controls. The previous secondary toolbar and duplicate visible heading are removed. A textured forest header, gold frame, warm action buttons and native darkened backdrop keep the map underneath. Existing native modal focus, Escape, PC suspension, retained forms and receipt-driven return to the map remain intact.

Predefined discovery selection uses a separate forest-only research board. Its seven server-offered genres have distinct emblems for all 17 bank categories, compact cards, a local selection highlight and a selected-route area. Locking still requires the explicit server action. The Info button explains reservations, random offers and the unchanged Start rule. Unavailable genres are not fabricated or exposed; the board uses the existing filtered offers.

After locking a genre, three explicit question buttons select one readable mission panel. Reading never confirms a question or starts a timer. A separate confirmation sends the original question ID and choice version. The old custom-genre presentation and non-forest journey remain available without a workflow change.

No CC/MC approvals, release gates, deadlines, energy, credit or database schema changes are included. No real college progress is reset and nothing is pushed or deployed.

## Task panels and supporting dialogs

- G2: check-in uses an explorer-pass treatment, the handbook uses a bound field-journal treatment, SOD uses a notice board, and mission/discovery use matching research panels. Existing approved text, acknowledgements and evidence fields are retained.
- G3: break uses a framed countdown, Forest uses selectable research stations, discussion retains its campfire artwork, examples use the guide board, Daily Five uses challenge markers, and EOD uses matching summary and reward panels. Only real receipts are highlighted; pending rewards remain pending.
- G4: profile, team, accounts, settings, checkpoints, session selection, Help, locks, future days and unsaved-work confirmations use a shared supporting-dialog frame with contextual icons, textured headers and matching controls. Native focus trapping, Escape, PC suspension and draft guards remain intact.

All styles are limited to the forest Player UI. The non-forest journey, CC/MC screens and Version 1 presentation are unchanged.

## Validation

The first G1 rehearsal passed 19 focused tests, the production build and 276 connected browser checks. The full visual pass passes 33 focused boarding/journey/activity/chapter/map tests and all 324 connected browser checks. Static and connected real-component screenshots were inspected at desktop and minimum PC sizes. Connected validation includes all three question choices, selection/reading without database mutation, explicit lock/confirmation, supporting dialog keyboard access, responsive modals, the unsaved-work exit guard and the full disposable CC → MC → Player flow. The final production build passes.

Evidence: `tmp/v2-game-modals-focused.log`, `tmp/v2-game-modals-build.log`, `tmp/v2-game-modals-connected/results.json` and `tmp/v2-game-modals-browser.log`. Screenshots include game genre/question boards, all nine supporting dialog types, the Keep working confirmation, and the later activity bodies at supported PC sizes. No client runtime errors were recorded. V1 user records remain byte-for-byte unchanged, and V2 account balances/deadlines are preserved. These are local disposable rehearsals, not a reset of college-for-test or a hosted deployment.
# Handbook consistency follow-up

The V2 forest handbook uses the same dark green and warm yellow palette as its task frame. Chapter buttons run across the top, and the eight Gamer Code rules use two columns on larger PC windows and one column below 1100px. Approved chapter text keeps its saved line breaks. Rule lists reset inherited paper styles and whitespace so they stay compact. The existing outer task scroll area keeps long content and the acknowledgement accessible; no additional scroll panel is introduced.

Only the forest Player modal CSS changes. Saved content, acknowledgement commands, deadlines, accounts, MC releases and Version 1 are unchanged. The browser rehearsal checks handbook contrast, overflow and access to the acknowledgement at 1920×1080, 1440×900, 1280×720 and 1024×600 using disposable data.

