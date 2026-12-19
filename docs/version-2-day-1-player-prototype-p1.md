# VOW 2.0 player prototype — P1

Open `/bub-v2/player-prototype` on the local development server. It is an isolated demo, with no login or database connection required. On the current local server: [Open the prototype](http://localhost:3000/bub-v2/player-prototype).

## Try the journey

1. Press **Explore Week 1**. Clouds close, then open on a day map.
2. Inspect **Day 1**, **Day 2** and **Day 3**. Days 2 and 3 explain that they are unreleased.
3. Press **Board Day 1**. The clouds reveal the helicopter route and one activity panel.
4. Complete the demo check-in, handbook and SOD acknowledgements. The helicopter advances between stops.
5. Pick one of seven sample genre offers, lock it, pick one of three sample questions and confirm. The timer has not started yet.
6. Press **Start discovery · demo**. The demo countdown uses its saved start time. Type findings, save a draft and reload to see the same draft and timer restored.
7. Continue through the protected-break illustration, Forest topics, two unscored worked examples, Daily Five and EOD. Use **All checkpoints** to preview any stop immediately.
8. Inspect the energy and group-credit HUD explanations. **Rewards** explains pending seeds and trophies; no points are invented or awarded.
9. Open **Journey settings** for reduced motion or **Reset demo journey**. The operating system's reduced-motion preference is respected automatically. Sound stays off.

## Responsive behaviour

Desktop has the landscape route beside a bounded activity panel. Tablet has the map above the activity. Narrow mobile screens use a compact helicopter progress strip; **Show flight map** reveals the full route and **Compact map** returns to the strip. The checkpoint list offers named navigation at every size.

Native buttons, a skip link, labelled fields, scene-heading focus, named map destinations and native modal focus handling support keyboard use. Escape closes prototype dialogs. Cloud scene changes briefly prevent duplicate navigation. Returning to the map does not change completion or reset a running demo timer.

## Scope and isolation

- Existing VOW landscape, helicopter, logo and fonts are reused. New styles are scoped to the prototype and its dialogs.
- All content, offers, questions, progress, credits and timer displays are explicitly labelled as demonstrations. Offers are fixed samples in P1; the real random-assignment service is reserved for P2 integration.
- Demo progress is stored only in this browser tab under `vow-v2-player-p1`. It does not read or change CC/MC/Player records, accounts, ledger events or college-for-test progress.
- Energy is shown as five, fixed for Week 1; group credits show the 500 opening example. Help and information explain the existing −30 stake / +50 Good rules and correction-debt block.
- Seeds and trophies remain pending. Private marks, V1 lives, XP, rankings and energy charges are not imported into this UI.
- In production, the route renders Next.js's not-found screen unless `VOW_PLAYER_PROTOTYPE=1` is explicitly set. It is always available in development. The route is not added to live player navigation.
- V1 screens and game rules remain untouched. Only the V2 portrait-page helper is extended for the new route.

## Files and validation

- Route: `app/bub-v2/player-prototype/page.js`
- Scene and interactions: `components/BubV2PlayerPrototype.js`
- Scoped layout and motion: `app/bub-v2/player-prototype/prototype.css`
- Demo storage validation and timer: `lib/bub-v2-player-prototype.js`
- Unit/regression command: `npm run test:v2:player:prototype`
- Browser command, after a production build: `npm run test:v2:player:prototype:browser`

The browser script starts an isolated loopback server with the prototype flag, uses its own headless Chrome profile, and does not start MongoDB. It captures desktop, tablet, 390px and 360px screenshots, tests the demo journey, refresh recovery, no API mutations, both motion modes and the production opt-in guard. Artifacts are under `tmp/bub-v2-player-prototype/`.

Validation completed: 44 browser checks and 18 unit/regression checks passed; the production build passed. The 18 include the prototype/workspace checks and existing V1 sky-flight/sky-journey tests. All 696 V1 application, component and library source files matched the saved pre-change baseline. The current development URL returned the prototype successfully.

Logs: `tmp/bub-v2-player-prototype-browser.log`, `tmp/bub-v2-player-prototype-unit.log` and `tmp/bub-v2-player-prototype-build.log`. Next.js may stream its not-found screen with HTTP 200; the opt-in test verifies the not-found content and absence of prototype content as well as supporting a direct 404 response.

Next: P2 connects this reviewed player presentation to the existing V2 snapshots/actions for arrival and discovery. P1 does not replace the live Day 1 workspace.
