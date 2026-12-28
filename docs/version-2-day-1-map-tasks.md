# Day 1 map and task overlays

The V2 Player Day 1 map is the main screen. The overhead forest image fills the viewport, with compact profile/account badges shared with Week 1. All twelve checkpoints remain on the map. The former sidebar and separate activity workspace are replaced by native task dialogs over the forest.

## Navigation and progress

Opening a checkpoint moves the explorer and opens its existing task UI. Short induction tasks use a narrower dialog; research, Forest activities, Daily Five and EOD use the larger scrolling dialog. Map navigation, Help, settings and checkpoint selection remain explicit buttons. The original opening times and prerequisite checks still apply.

Successful check-in, handbook/SOD acknowledgement, final question selection, explicit discovery Start, discovery submission, Forest response submission, Daily Five submission and EOD submission return to the map only after both a successful command result and its matching refreshed Player receipt. Saves, viewing content, browser-access requests, failed requests and expired drafts do not complete a checkpoint. A delayed response cannot close a different task opened afterward.

The map highlights the next available checkpoint without opening it, starting its timer or awarding anything. Partially completed Forest work remains at the Forest checkpoint and offers the next missing original topic. Discussion and worked examples retain their existing read-only/unscored semantics; the UI does not fabricate participation or completion receipts. A protected-break dialog returns to the map when the server reports its break has ended, while completed breaks remain available for review.

After all three Forest originals, the player stays at Forest if group Discussion is still locked. The next-checkpoint search cannot skip Discussion and Practice to a later stage. When the guide is released, the next Forest topic is Discussion. A waiting panel explains the group prerequisite and identifies Exploration as optional; missing optional cards do not prevent progress.

Daily Five unlocks only from the authorized quiz release. Permission to request or receive MC browser approval does not unlock that checkpoint. Early browser setup remains available from the gamer profile, with an explicit explanation that it does not start or unlock the quiz. A stale map selection is corrected when its checkpoint is locked, while open tasks and unsaved work are retained.

When several later stages are released together, the suggested checkpoint remains Forest/Discussion until the player chooses to move on. Actual started Daily Five work resumes at the quiz, and an actual quiz submission can suggest EOD. A release by itself does not move the explorer past required activities. Discussion provides a Continue to worked examples button; the second worked example provides Continue to Daily Five when the quiz is released. These are navigation controls and do not create learning, attendance or reward receipts.

## Drafts, timers and accessibility

Task forms stay mounted when their dialog closes. Genre selection, mission controls, discovery, Forest, quiz and EOD drafts are preserved while visiting the map or Week 1. Changing sessions, signing out or leaving the page still uses the existing unsaved-work guard. Dialogue close and Escape simply return to the map; they never submit or discard work.

Discovery and Daily Five timers stay in the Player controller. A clock appears over the map and in the task header; closing a dialog, refreshing or opening settings does not restart a deadline. Errors appear inside the task and retain the inputs. Read-only companions retain their restrictions.

Native dialogs provide modal focus containment and layering. Closing restores focus to the map checkpoint; reduced motion skips the walk. The PC gate suspends native dialogs when its window/device restriction is active and restores the task after a valid PC viewport returns, retaining drafts. Phones and tablets remain blocked.

## Terrain alignment

Checkpoints are anchored to pixel locations on the original 1536 × 1024 forest image. The image, traced dirt route and explorer share one proportional canvas, centred and cropped to cover the PC viewport. Do not reposition checkpoints inside a separate screen-height inset: that makes them drift away from the image paths. Marker icon centres (rather than their full button/label boxes) sit at the anchors. The explorer follows the sampled trail bends; task tabs no longer move it off the dirt path. The map caption stays away from Check-in and is visually hidden on the smallest supported PC layout.

For PC aspect ratios at or below 4:3 or at or above 2.2:1, the camera fits the entire landmark canvas, with feathered forest scenery filling the remaining viewport. This keeps all checkpoints reachable on portrait and ultrawide PCs while preserving the image aspect ratio and marker alignment. Standard PC aspect ratios retain the full-bleed cover view. The minimum game viewport remains 1024 × 600; phones and tablets remain blocked.

The V2 route has its own streamed loading fallback in `app/bub-v2/loading.js`. Its critical styles are embedded with the fallback so its full-screen, centred forest layout does not depend on global/route stylesheets or hydration arriving first. The V1/shared game loading component is unchanged.

The latest clearing arrangement places the route choice in the bright upper opening, moves Forest into the right-hand clearing and separates the final two stops along the lower trail. All twelve positions and the sampled walking route use the same updated source-image anchors. Static ground highlights make each task location legible without changing saved/unlocked state. The upper opening's explorer marker sits alongside its task so it remains visible on wide PCs.

The top-left corner of every connected forest Player scene now shows the current player's portrait/initials, name and team, opening the existing profile dialog. The former corner VOW link and duplicate lower profile are removed. The central title-screen VOW identity remains. Week and Day account badges still show only the existing V2 account values. Standalone/non-forest and V1 presentations are preserved.

## Scope

No database schema, authorization endpoint, scoring, energy, credit, seed, trophy or schedule rule changes are required. Existing CC/MC controls, V1, current sessions and historical receipts remain unchanged. No real college progress is reset and no deployment or push is part of this work.

## Verification

Focused helper tests cover current-content induction receipts, final question selection, matching discovery/Forest/quiz/EOD receipts, failed saves, expired drafts and non-mutating next-checkpoint selection. Browser verification exercises task-return receipts, draft preservation, forced submission failure, modal focus, PC blocking/recovery, offline/slow-network recovery, map geometry and task layouts at supported PC sizes, plus the full disposable CC → MC → Player workflow.

Validated locally:

- All 264 V2 Day 1 tests pass (`tmp/v2-map-tasks-regression.log`).
- All 52 V1 regression tests pass (`tmp/v2-map-tasks-v1.log`).
- All 61 authenticated tenant HTTP checks pass (`tmp/v2-map-tasks-tenant.log`).
- The production build passes (`tmp/v2-map-tasks-build-final.log`).
- All 228 connected CC → MC → Player browser checks pass (`tmp/v2-map-tasks-connected/results.json`, `tmp/v2-map-tasks-browser.log`). This includes check-in through EOD, each submission returning to its map, failed submission staying open, companion restrictions, ended-class read-only EOD, locked Day 2, team transfer preserving receipts/accounts and V1 user records remaining byte-for-byte unchanged.
- Real browser screenshots cover map and research dialogs at 1920×1080, 1440×900, 1280×720 and 1024×600. Keyboard focus, reduced motion, PC blocking/recovery, offline/slow refresh and unchanged server deadlines/accounts pass. The explorer uses transform movement; its sampled layout work is recorded in `map-performance.json`.

The browser/HTTP checks use disposable local database fixtures and elapsed-class clock shifts, not a real four-hour classroom or a hosted deployment. Existing college-for-test progress was not reset. Human acceptance on classroom PCs remains a separate step.

Terrain-alignment follow-up: 16 focused map/journey/motion tests, the production build, five static PC layout previews and all 232 connected browser checks pass. The browser checks now measure each marker icon centre against its source-image anchor at 1920×1080, 1440×900, 1280×720 and 1024×600. Evidence: `tmp/v2-terrain-focused.log`, `tmp/v2-terrain-build.log`, `tmp/v2-terrain-preview`, `tmp/v2-terrain-connected/results.json` and `tmp/v2-terrain-browser.log`. No V1 or backend/account rule changes were made.

Responsiveness follow-up: the production build, 19 focused device/journey/motion/map tests, nine loading-first-paint checks and all 256 connected CC → MC → Player browser checks pass. The gameplay map is verified at 1920×1080, 1920×900, 1536×864, 1440×900, 1366×768, 1280×800, 1280×720, 1280×1024, 1024×600, 1024×1366, 2560×1080 and 3440×1440. Each viewport checks full-screen scenery, image/marker anchor alignment, visible checkpoint buttons and compact controls. The loader is separately verified without external CSS or hydration, including 1280×800 and small fallback/status viewports; small-device loader rendering does not permit gameplay. Evidence: `tmp/v2-responsive-connected/results.json`, `tmp/v2-responsive-loading/results.json`, `tmp/v2-responsive-preview`, `tmp/v2-responsive-focused.log`, `tmp/v2-responsive-build.log`. V1 records and V2 energy/credit balances remain unchanged in the disposable workflow rehearsal.

Clearing/profile follow-up: 21 focused tests, the production build and all 325 connected browser checks pass. All 144 forward/reverse explorer moves terminate at their updated clearing anchors. Twelve PC viewports retain image/marker alignment and visible controls. The browser confirms exactly one profile trigger in the header, with no corner brand link, and exercises its profile/team/settings actions. The full workflow preserves V1 records, saved receipts, timers and V2 account balances. Evidence: `tmp/v2-clearings-focused.log`, `tmp/v2-clearings-build.log`, `tmp/v2-clearings-connected/results.json`, `tmp/v2-clearings-browser.log`. No real college data was reset.
