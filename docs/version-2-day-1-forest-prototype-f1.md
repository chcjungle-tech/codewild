# VOW deep forest prototype — F1

Preview on the local development server: **http://127.0.0.1:3000/bub-v2/forest-prototype**.

This is an isolated visual prototype. It does not connect to college-for-test, call gameplay APIs, write progress, run real deadlines or change any account balance. The real V2 Day 1 page is now connected separately through [F2](version-2-day-1-forest-player-f2.md); this demo route remains unchanged. V1 retains its existing UI.

## Review path

1. Open the preview on a PC with at least a 1024 × 600 browser window.
2. Select **Explore Week 1**, then **Enter the forest** on Day 1. Days 2 and 3 explain their locked state.
3. Choose any trail location. The explorer follows the waypoints to it. Choose **Preview location** to inspect its sample scene.
4. Choose **Discovery**, then **Open research workspace** for the representative writing screen. Enter sample findings and select **Save demo draft**.
5. Use **Back to trail** and return to Discovery. The draft stays in memory while navigating. Refreshing clears demo work.
6. Inspect energy, credits, rewards and help. All balances are labelled demo values. Rewards stay Pending.
7. Use the full-screen button or **Journey settings → Reduced motion**. System reduced motion is respected too.

## Visual direction

The welcome and Week screens use the existing dense-canopy, misty forest artwork. The Day 1 map uses a purpose-made, straight-down deep-forest image: dense overlapping tree crowns, narrow shaded woodland paths and small clearings. The terrain, ground trail, locations and explorer share one 3:2 coordinate surface. It scales without cropping terrain or changing marker alignment. Asset and generation prompt: [deep forest asset notes](version-2-day-1-deep-forest-asset.md).

The HUD uses the VOW emblem, forest greens, cream type, lime actions and restrained gold accents. Activity screens have a wide work area, a compact location rail and a fixed action footer. Only the work area scrolls. Explicit buttons replace dropdown section controls.

Phones and tablets show the PC-only message. A too-small PC window shows the size message and preserves the mounted workspace until enlarged. The prototype route is excluded from the older landscape prompt so that it cannot conceal this message. Existing V1 route matching is unchanged.

## Scope after F1

F2 connects check-in through discovery to actual V2 actions and snapshots. F3 connects the remainder of Day 1. Real scheduled openings, prerequisites, main-browser permission, timers and reward settlement must continue to come from the existing backend. F1 preview navigation does not prove a real activity is unlocked.

## Verification

The production preview requires `VOW_PLAYER_PROTOTYPE=1`; without this explicit flag it returns not found. Development previews require no flag. The repeatable check is `npm run test:v2:player:forest:browser`, run after a verification build using `CODEWILD_BUILD_CHECK=1`.

Evidence is saved under `tmp/v2-forest-f1/`, with build and regression logs at `tmp/v2-forest-f1-build.log` and `tmp/v2-forest-f1-regression.log`. Final browser results are in `tmp/v2-forest-f1/results.json`.

Final local verification passed: **14 regression checks**, **41 browser checks** and the production build. Browser coverage includes four supported PC sizes, terrain/waypoint alignment, movement, draft retention, full-screen mode, focus restoration, reduced motion, small-window recovery, phone/tablet blocking and production opt-in. No API requests or mutations occurred in the rehearsal. Screenshots: `01-deep-forest-1440.png`, `02-week-1440.png`, `03-trail-1440.png`, `04-research-1440.png` and `05-phone-blocked.png` under the evidence directory above.
