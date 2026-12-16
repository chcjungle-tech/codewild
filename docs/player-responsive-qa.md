# Player responsive layout check

Checked locally on 16 December 2026 using the actual game UI and a disposable test database. No live player records were changed.

**Updated requirement:** phones must play in landscape. The earlier portrait-play changes below describe the previous pass and are superseded by the landscape entry gate and manifest preference. See `landscape-and-header-qa.md` for the current behavior and latest verification.

## What caused the problems

- Portrait touch devices were blocked by an orientation screen.
- Mission 2 kept its desktop answer columns and verdict row on phones.
- The mobile HUD and mission navigation used incompatible vertical offsets.
- The map rendered the objectives link twice, leaving too little room for its title.
- Floating Kiko could cover the mission action button.

## Changes

- Removed the forced landscape gate.
- Added `app/player-responsive.css`, imported after the scene styles, for the player layout rules.
- Phone mission cards, answer fields and verdicts stack vertically. Inputs remain at least 16px and answer areas have room for several lines.
- Navigation clears the HUD in phone portrait and short landscape screens.
- The phone map heading and tools use separate rows, and its mission action card is compact.
- Kiko sits below mission content, with extra space after the content so controls remain reachable.
- Kept the existing Mission 1 star-guide button and dialog for Mission 2.

## Browser verification

| Viewport | Horizontal page overflow | HUD overlaps mission navigation |
| --- | --- | --- |
| 320 × 740 | None | No |
| 390 × 844 | None | No |
| 768 × 1024 | None | No |
| 844 × 390 | None | No |
| 1280 × 900 | None | No |

Mission 2 was submitted successfully at phone size and awarded 3 stars, 30 trophies and 150 XP. Reopening restored the saved answer. The browser reported no console errors or warnings during the verification run.

Screenshots and measured viewport results are in `outputs/responsive-qa/`. The visible player is a QA fixture, not a real learner.

## Scope

Verified the flight map, Level 1 mission selection, Mission 2 form, star guide and completion result. This is browser viewport testing, not physical-device testing. Phase 2, other mission interactions, the mobile keyboard and Safari still need their own checks before describing the entire game as verified on all devices.
