# VOW 2.0 player journey and rapid prototype plan

## Direction

Retain the existing VOW aerial expedition identity: helicopter artwork, jungle landscape, cloud imagery, typography, sound preferences and familiar controls. For V2 players, replace the current Level 1 / Level 2 entry presentation with a Week 1 destination. This changes V2 navigation, not V1 workflows or records.

Navigation: **Journey map → Week 1 → Day 1 / Day 2 / Day 3 → Day 1 expedition**. Closing clouds cover the scene, the destination changes beneath them, then clouds open. Back navigation follows the same pattern. Days 2 and 3 are visible locked destinations with an explanation; this UI work does not implement or release those days.

## Screen layout

- A compact top HUD shows Week 1 / Day 1, energy, group Question Credits and a rewards button. The server-backed timer appears during timed work. Back, sound and motion controls remain reachable.
- The map fills the available scene area, with a helicopter at the current stop, completed stops marked clearly and the next available stop highlighted. A textual journey button provides an accessible alternative to spatial navigation.
- One activity panel is open at a time. Desktop uses a side panel beside the map; tablet uses a smaller map above the active panel; mobile uses a compact route strip and a full-width activity screen. Long handbook or question content scrolls inside its reading area without creating an endless stack of sections.
- Each panel has a short purpose, visible status and one primary next action. Secondary actions include Save draft, Back to map and Help. Rules belong in labelled information buttons. No dropdown-style section controls or native disclosure triangles.
- Completed work remains viewable without losing the current station, saved answers or timer. Pending, waiting, complete and locked states use words and icons as well as colour.

## Day 1 stops

| Stop | Activity panel | Helicopter and expected state |
|---|---|---|
| Arrival pad | Check in | Park at arrival; successful saved check-in moves to handbook. Waiting for MC is explicit. |
| Field handbook | Gamer Code and Day 1 chapter, then acknowledgement | Advance only after the required acknowledgement is saved; opening the handbook alone is not completion. |
| Radio station | Released SOD, read and acknowledge | Show Waiting for MC until release; advance after saved acknowledgement. |
| Research routes | Seven random genres, lock one available genre, confirm one of three questions | Use the implemented predefined flow. Genre and question selection are small waypoints within research preparation. Preserve offers and locks across reloads. |
| Mission pad | Mission/fresh-chat acknowledgement and Start discovery | Readiness does not start the timer. Explicit Start begins the server-backed 90-minute attempt. |
| Discovery zone | Prompt, conversation link, findings, save and submit | Helicopter stays at discovery while working. Saving shows confirmation; successful submission or the authoritative timer state determines the next available stop. |
| Rest clearing | Personalised ten-minute break | Show an accurate countdown and unlock reason. A late learner gets ten minutes after discovery finishes; the class end stays unchanged. |
| Knowledge Forest | Network, Cache, Connect the Dots, discussion and optional exploration | Small route movements between saved activity milestones. Keep independent evidence distinct from discussion and optional visits. |
| Practice clearing | Two worked examples | Clearly labelled guided, unscored practice. Show the examples one at a time and reflect the actual release/window rules. |
| Daily Five pad | Five questions and submission | MC-enabled main-game sessions can answer; companions remain read-only. Display the server deadline and retained draft state. |
| EOD base camp | Reflection, submit, saved day summary | Wait for MC EOD release. Confirm the saved reflection and show submitted, incomplete or pending work honestly. Day closure and private marking remain separate. |

Question Quest and ordinary help are accessible side destinations throughout permitted stages. They must not become mandatory checkpoints or block the main route. Opening a help panel can move the helicopter briefly to a nearby help pad; returning restores its current main-route position. No flight on every keystroke or routine poll: movements correspond to deliberate navigation and meaningful saved milestones.

## Motion specification

1. Week/day changes: clouds close for about 350–450 ms, reveal the next prepared scene, then open for about 400–500 ms. Preload existing artwork. If loading takes longer, show a useful loading state rather than holding a blank curtain indefinitely.
2. Activity transitions: short helicopter lift, curved flight and landing, typically 600–1,000 ms. Small waypoint confirmations use shorter movements. Animate transforms and opacity; avoid layout-heavy animation.
3. The server confirms an action before the route advances. Failed requests retain the panel, input and helicopter position, with an inline retry. Prevent duplicate navigation while a transition is active; animation completion never creates rewards or submits work.
4. Initial loading restores the latest saved station directly. Refreshes, reconnects and routine updates do not replay all earlier flights or celebrations. Visiting an earlier stop does not change learning progress.
5. Respect reduced motion with a brief fade or immediate transition, and provide a motion toggle. Preserve sound preferences; do not autoplay newly enabled audio. Move keyboard focus to the new screen heading and announce meaningful stage changes.
6. Active discovery and Daily Five timers keep running across panels, cloud transitions and reloads, using server deadlines. Animation must not reduce the allocated work window or conceal a timer that has already started.

## Energy, credits and points

| HUD item | Source and presentation |
|---|---|
| Energy | Player's V2 ENERGY account: five, fixed during Week 1. Show 5/5 with information explaining the fixed rule. No flight, retry, navigation or help charge is introduced. |
| Question Credits | Current group's V2 account, initially 500. Label it Group credits. A successful competition submission debits 30; Good adds 50 separately. Non-Good has no refund or award. Ordinary help is free. Show credit correction debt and the spending block clearly. |
| Seeds | Player's settled V2 SEEDS account. Explain approved evidence-based awards in the rewards panel. A visit or animation is not mastery. If policy or settlement is pending, show Pending rather than inventing a reward. |
| Trophies | Player's settled V2 TROPHIES account, based on explicitly approved amounts and event deadlines. Show actual ledger changes once; never a decorative fake payout. |
| Points / assessment | Do not invent a combined XP/points balance or import V1 stars, lives, retry charges or rankings. The /34 baseline and evidenced weekly marks remain CC-private under the current rules. Use the public reward names Seeds and Trophies unless an approved requirement establishes a distinct player-visible points account. |

Use the same HUD component for map and activity scenes. Keep energy and group credits immediately visible; show the seeds/trophies summary in a compact rewards panel, expanding it on larger screens if space allows. Use explicit account ownership, actual values and Pending states. Mock values in a prototype must be labelled as demo data and never write to live accounts.

## Implementation phases

| Phase | Deliverable | Acceptance gate |
|---|---|---|
| P1 — rapid visual prototype | Isolated V2 player prototype using existing assets. Clickable Week 1 → days → Day 1; cloud transitions; helicopter route; compact HUD; one activity panel; desktop and mobile layouts. Include check-in, SOD, seven-genre selection, discovery, break, Forest, practice, Daily Five and EOD with labelled simulated states. | Review the visual journey immediately without changing the real college session. All Day 1 stops can be previewed; Days 2/3 stay locked. |
| P2 — connect arrival and discovery | Connect the approved prototype shell to existing V2 snapshots/actions for check-in, handbook, SOD, offers, genre/question confirmation, explicit Start, draft saving and submission. | Real browser rehearsal follows CC approval → MC open/release → Player discovery, with correct locks, persistence and full timer. |
| P3 — connect the rest of Day 1 | Connect break, Forest, worked examples, Daily Five, Quest/help and EOD. Wire real account HUD and approved rewards. | A disposable batch completes the full flow, including companion restrictions, late-start break protection, pending marking and operational closure. |
| P4 — polish and regression | Keyboard/reduced-motion support, responsive tuning, slow network/reconnect handling, transition cleanup, focus and contrast checks. | Unit/component/integration/browser checks pass; V1 behaviour and CC/MC navigation remain intact. |
| P5 — combined PC acceptance and handover | One repeatable command for V2 and V1 regressions, connected browser journeys and real-password tenant navigation; quick role testing guide. | All automated stages pass with disposable data. Hosted and human acceptance remain explicit separate checks. See [P5 testing guide](version-2-day-1-player-acceptance-p5.md). |

Current device requirement supersedes the original mobile prototype target: connected Player gameplay is PC-only, with a minimum 1024 × 600 window. Phones and tablets are blocked. Staff pages retain responsive layouts.

Build P1 first for the fastest review. Do not make a complete backend rewrite or final artwork production a prerequisite for the prototype. P1 is a demonstrator; it is not proof that the connected workflow is ready for a real batch. Estimate later phases after measuring asset reuse and checking the first prototype on the target devices.

## Technical approach

- Reuse the artwork and flight motion ideas in `SkyFlightMap`, `lib/sky-flight.js` and the existing sound controls. Introduce V2-specific scene, cloud-transition, HUD, route-map and active-activity components; avoid modifying the V1 map to understand V2 state.
- Use a pure V2 journey-state adapter to derive current stop, available destinations, completed receipts, blocking reason and deadline from existing authorised V2 snapshots. UI scene selection is separate from completion state. No animation or local storage flag may unlock learning steps.
- Preserve existing V2 action names, transactions, request-id handling, group ownership, privacy and database collections. Extend Player presentation contracts only if a real gap is found; avoid new progress records when saved acknowledgements and attempts already provide the evidence.
- Keep form drafts mounted or explicitly preserved while navigating. Warn before discarding unsaved edits. Store no private CC marking in player payloads, even if the UI would hide it.
- Isolate the prototype behind a development-only route or feature flag with a visible Prototype / demo data label. The integration flag must select V2 enrolled players only; V1 and CC/MC layouts stay as they are.
- Read the installed Next.js documentation before introducing client-boundary or routing changes. Match existing dependencies and styling rather than installing a second UI system just for this journey.

## Testing checklist

- Unit: journey-state mapping for every stage, lock explanations, late discovery/break, expired class, EOD pending, source modes, account ownership, correction debt and reward Pending states.
- Components: seven offered genres and three questions, one active panel, correct primary action, visible timer, locked Day 2/3, keyboard destinations, reduced motion and no inaccessible hidden panels.
- Backend/database: reuse V2 integration tests for acknowledgements, concurrent genre claims, explicit Start/deadline, idempotent saves/submissions, Quiz main-session enforcement, EOD and separate ledgers. Verify that navigation does not write progress or spend funds.
- Browser: complete the CC/MC/Player sequence using disposable data, then rehearse in college-for-test under the normal approved test setup. Check desktop, tablet, 390px mobile and a 360px narrow screen. Check reload mid-flight, reload mid-timer, duplicate clicks, failed submission, reconnect, back navigation and no horizontal page overflow.
- Regression: rerun relevant V1 map/navigation tests and V2 staff navigation checks; compare V1 source preservation. Record screenshots and short transition captures for prototype review.

P1 is implemented as an isolated demo at `/bub-v2/player-prototype`. P2 connects arrival through discovery submission, and P3 provides the later activity presentation on the existing `/bub-v2/day1` Player page. P4 completes accessibility, responsive, motion and performance polish with 157 regression tests and 378 browser/API checks passing. See the P1–P4 implementation notes for scope and verification. Local automated acceptance is complete; physical-device, screen-reader and hosted acceptance remain separate human checks before a real batch.
