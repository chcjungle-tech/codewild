# VOW V2 Day 1 — forest journey redesign

## Direction

Replace the Player flight presentation with a full-screen forest expedition. Keep the VOW logo, existing forest artwork, deep green surfaces, warm cream text and lime actions. Reuse the visual language of the existing forest-themed VOW pages. This plan supersedes the helicopter, boarding pass, flight map and cloud-transition presentation in the earlier Player UI plan; it does not change the learning sequence.

PC-only gameplay remains in force. Phones and tablets keep the existing explanatory block. Design for 1440 × 900 first, then 1920 × 1080, 1280 × 720 and the supported minimum 1024 × 600. Offer full-screen mode through a user-controlled button; the game must also work in an ordinary maximised browser.

## Layout and navigation

- A stable top HUD contains VOW, Week 1 / Day 1, the current task and deadline, energy, group credits, rewards, help and settings. Actual countdowns take priority over decorative labels.
- Week selection becomes a forest region map. Selecting Week 1 reveals visible Day 1, Day 2 and Day 3 trail markers. Days 2 and 3 remain locked until supported by the real workflow.
- Day 1 opens the forest trail map. A small explorer marker replaces the helicopter. Completed locations have a check; the current location has a ring and label; locked locations explain their reason on selection. State never depends on colour alone.
- Selecting an available location opens a focused activity scene. The work surface occupies most of the viewport, with a compact progress rail and a Map button. Avoid squeezing research and quiz forms into the current narrow side panel.
- Keep one main activity visible. Use explicit buttons and tabs, not dropdown section navigation. Long content scrolls inside one clearly labelled work surface; the HUD and primary action remain accessible. Avoid nested scrolling areas and long stacked cards.
- Show the real team name in a Team panel. Help and Question Quest remain optional side destinations, separate from the required trail.

## Locations and tasks

| Existing task | Forest location | Main interaction |
| --- | --- | --- |
| Check-in | Forest gate | Enter Day 1; show saved check-in receipt |
| Gamer Code / handbook | Ranger lodge | Read simple rules and acknowledge |
| SOD | Notice board | Read the approved announcement and acknowledge |
| Seven genres / question selection | Trail junction | See the seven offered genres, then choose an available question |
| Mission acknowledgement / Start | Research camp | Review the mission and explicitly start the attempt |
| Discovery | Explorer's desk | Large research workspace with prompt, findings, chat link, Save and Submit |
| Protected break | Rest clearing | Quiet scene with personal countdown and return time |
| Network, Cache and Connection | Knowledge grove | Topic tabs, research prompt and independent response workspace |
| Discussion | Campfire | Show the released guide and team readiness without exposing private assessment |
| Two worked examples | Guide's clearing | One MC-led, unscored demonstration at a time |
| Daily Five | Challenge clearing | Five questions, progress, saved state and a prominent deadline |
| EOD | Base camp | Reflection, submission receipt, day summary and actual reward status |

Use familiar task labels beside location names: for example, “Knowledge grove · Forest activities.” The theme must not hide what the player needs to do.

## Visual and interaction rules

Forest scenery frames the workspace; opaque dark panels protect reading contrast. Use the existing icon family consistently, with text for important actions. Restrict decorative display type to headings; use the existing readable body font for prompts and answers. Keep consistent field padding, button heights and dialog spacing.

Each activity has a short purpose, its current state and one clear primary action. Save draft and Submit remain visibly different. Success feedback says what was saved; failed requests preserve inputs and show a useful retry message. Completion celebrates only a server-confirmed milestone. EOD distinguishes submitted, partial, pending review and awarded rewards.

Replace cloud curtains with a brief canopy/mist fade for Week/Day changes, around 400–600 ms total. Move the explorer along the trail for deliberate navigation, around 500–800 ms. Avoid transitions between quiz answers, typing, saving, polling or reconnects. Load the next scene before fading. Reduced motion uses an immediate change or short fade. Ambient sound stays off unless the player enables it; preserve their preference.

## Rules that stay connected to the backend

MC authorization can happen early; Player scheduled openings and deadlines still apply. Keep discovery's explicit start, full allowed timer, late-start checks, protected break, independent-original requirements, demonstration windows, main-game browser approval and class end. Refresh restores saved work and current location without replaying the journey.

Energy stays the real fixed Week 1 account. Credits stay the current group's account. Seeds and trophies show actual settled balances or Pending; task animations never imply a payout. Do not add XP, invented points, navigation charges or new reward rules. V1, existing session data, CC/MC controls and private assessment remain unaffected.

## Delivery phases

| Phase | Deliverable | Review / acceptance gate |
| --- | --- | --- |
| F1 — visual prototype | Forest shell, HUD, Week/Day map, trail, explorer movement and one representative research scene; labelled demo data | Review screenshots at 1440 × 900 and 1024 × 600, plus a short transition recording, before extending the style |
| F2 — arrival and research | Connect gate, rules, SOD, genre/question choice, mission and discovery using existing V2 actions | Real saved state, visible deadlines, reload recovery and unchanged account balances |
| F3 — remaining day | Rest, Forest, discussion, examples, Daily Five, Quest/help, EOD and rewards summary | Complete the approved learning sequence; verify locks, evidence privacy and truthful reward states |
| F4 — acceptance | Keyboard/focus, reduced motion, slow network, asset performance and PC layout polish | Relevant V1/V2 tests, build and disposable CC → MC → Player browser rehearsal pass |

Use a scoped V2 Player presentation switch while developing, with the current connected UI available for comparison. Do not rewrite backend workflows for the theme. Do not reset college-for-test progress to demonstrate a prototype.

## Completion criteria

- No helicopter, boarding pass or flight wording in the connected Player journey.
- Week → Day → activity navigation is clear without explanation; Map returns without losing drafts.
- The current task, deadline and next action remain visible on supported PC sizes; no horizontal overflow or clipped controls.
- Keyboard users can use every location and dialog, focus is visible and restored, and reduced motion works.
- Server waits, missed deadlines, missing originals, browser restrictions, reconnects and ended sessions have clear states.
- A complete disposable CC/MC/Player rehearsal preserves V1 behaviour and V2 financial rules.

F1 is implemented as an isolated deep-forest prototype at `/bub-v2/forest-prototype`. The Day 1 trail uses a straight-down terrain map; welcome screens retain the immersive canopy scene. See [F1 review and verification](version-2-day-1-forest-prototype-f1.md).

F2 connects the real V2 Player page from check-in through discovery submission using the existing authorized workflow. See [F2 connection and verification](version-2-day-1-forest-player-f2.md). F1's demo remains separate.

F3 adds the remaining forest locations, a directly accessible Campfire marker and consistent twelve-stop visual numbering. See [F3 implementation and verification](version-2-day-1-forest-player-f3.md). The original backend checkpoint groups, timing and financial rules remain intact.

F4 completes the local PC layout, accessibility, animation and performance polish. The full connected browser rehearsal passed 176 checks, the real password/tenant HTTP run passed 60 checks, V2 regression passed 254 checks, V1 regression passed 52 checks, and the production verification build passed. See [F4 implementation and verification](version-2-day-1-forest-player-f4.md). Hosted deployment and human acceptance on classroom PCs remain separate; no real college progress was reset.

The follow-on [VOW Play entry](version-2-day-1-forest-play-entry.md) removes the extra Week 1 selection. The [Week 1 game lobby](version-2-day-1-week-lobby.md) replaces the framed week page with full-screen forest scenery, a floating gamer profile, illustrated V2 account badges and forest day destinations. Day 1 retains its existing top-view map and authorized workflow.

The [Day 1 map and task overlays](version-2-day-1-map-tasks.md) extend the full-screen presentation into Day 1: compact shared HUD, native task dialogs over the overhead forest, preserved drafts and clocks, and confirmed submissions returning to the map. All timing, permission and account rules stay in the existing V2 services.
