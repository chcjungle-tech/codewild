# V2 Week 1 forest lobby

Week 1 now fills the viewport behind the navigation. The inset content frame and long energy/credits bar are replaced by a floating gamer profile, three illustrated account badges and three forest destinations. Day 1 opens the existing top-view map; Day 2 and Day 3 explain their locks. The title screen keeps its separate picture, larger logo and pale-yellow sans-serif text.

## Profile and accounts

The profile shows the player's name and the selected V2 team. It opens a keyboard-accessible modal with team details, settings and sign-out. A validated rendering of the player's existing avatar is passed from the server; initials remain the fallback. No V1 profile, XP, reward migration or account writes are used.

The lightning badge shows the actual V2 energy account and five visual segments. Coins show the current V2 group's shared Question Credits. Trophies show their settled V2 account, including a real zero balance, or Pending when no award account exists. Missing accounts show Not loaded; selecting a day never creates a visual reward or changes balances. Audited correction debt retains its spending restriction and is labelled Spending on hold.

Selecting a badge opens the existing account rules and ledger. Existing opening times, discovery deadlines, acknowledgements, MC releases, browser permissions, EOD, saved drafts and PC-only access remain intact. Session selection still happens at Day 1 when multiple sessions are available.

## Implementation

- `components/BubV2ForestLobby.js`: lobby, day destinations, account display and profile presentation.
- `app/bub-v2/day1/player-forest-lobby.css`: V2 Week-only full-screen layout and responsive styles.
- `components/BubV2ForestScenery.js` and `BubV2PlayerJourney.js`: connect existing navigation and modals.
- `app/bub-v2/day1/page.js`: supplies only the signed-in player's validated avatar rendering.

The generated transparent gold badge images are encoded as WebP without changing their artwork: `lobby-energy.webp` (117,788 bytes), `lobby-credits.webp` (286,088 bytes), and `lobby-trophy.webp` (251,042 bytes) under `public/images/vow-v2/`. They are decorative; buttons retain readable names, labels and numeric balances.

## Verification

The browser audit covers edge-to-edge geometry, profile/counter separation and destination bounds at 1920 × 1080, 1440 × 900, 1280 × 720 and 1024 × 600. It also checks missing-account states, settled/pending account display, badge image loading, keyboard profile access, team/settings navigation, focus restoration, account-rule navigation, locked days and unchanged accounts. The complete existing CC → MC → Player rehearsal continues through EOD with disposable data and class-time fixtures.

| Check | Result | Evidence |
| --- | --- | --- |
| Complete CC → MC → Player browser rehearsal | 220 passed; no client runtime errors | `tmp/v2-week-lobby-connected/results.json` |
| V2 regression, including 25 concurrent learners | 257 passed | `tmp/v2-week-lobby-regression.log` |
| V1 Day 1 regression | 52 passed | `tmp/v2-week-lobby-v1.log` |
| Real password-login and college-isolation HTTP checks | 61 passed, including own saved-avatar rendering | `tmp/v2-week-lobby-tenant.log` |
| Production verification build | Passed | `tmp/v2-week-lobby-build.log` |
| Focused rendering checks | 22 passed; included in V2 total | `tmp/v2-week-lobby-focused.log` |

The V2 regression ran with test-file concurrency set to one, while its acceptance cases still exercised concurrent learner commands. Browser checks used disposable data and scoped class-time fixtures. Screenshots for selected and unselected lobbies are `week-lobby-selected-*` and `week-lobby-unselected-*` in the browser evidence directory.

No real college session was reset, and no push or deployment was part of this work. Human acceptance on the classroom PCs and a hosted deployment remain separate from these local checks.

## Compact HUD adjustment

The floating profile and badges now use approximately 54–58 px heights instead of roughly 80 px. Portraits and artwork are 40–44 px; balance values stay readable at 21–22 px. Decorative Player text and secondary badge notes are hidden in the floating HUD; accessible counter names and the existing account-details modal retain the explanations. Profile modal portraits keep their larger size.

The CSS-only adjustment was visually checked at all four PC sizes using actual static component markup and current development styles. Controls remain at least 44 px high, the profile and counters stay separated, and there is no page overflow. Evidence: `tmp/v2-week-compact-hud/`. Workflow tests and the production build above were not rerun for this sizing-only change.
