# Landscape entry and header alignment

Verified locally on 16 December 2026 with a disposable QA player.

## Mobile entry

- Portrait phones show a landscape entry screen instead of the game. Touch tablets up to 1024px wide also require landscape.
- On mobile entry, the app attempts the standard landscape orientation lock.
- The **Enter landscape** button requests fullscreen and then landscape locking where those browser APIs are available.
- Browsers that reject or do not implement orientation locking show manual rotation guidance. The website cannot override this browser restriction.
- Installed apps request landscape through the web app manifest.
- Rotating to portrait hides the game without unmounting it. The typed claim remained intact on returning to landscape in the browser test.

## Header correction

The achievements group inherited `flex: 0 0 100%` inside the compact header controls. This made the trophy badge overflow its allotted group and crowd the life and energy icons. The compact header now gives the player status and controls separate grid columns, makes the controls size to their content, and removes that inherited flex basis.

The avatar, trophy button and account controls share the same vertical center. Small landscape screens use a 56px HUD. Mission navigation begins below it. The decorative league emblem and streak move out of the compact HUD; the trophy count and profile access remain available.

Mission switching now resets the mission scroll container to its beginning. Short landscape maps put the bottom map controls and mission action beside each other, with room for Kiko.

## Actual browser checks

| Viewport | Page overflow | Header status overlaps controls | Compact controls centered |
| --- | --- | --- | --- |
| 568 × 320 | None | No | Yes, y=28px |
| 667 × 375 | None | No | Yes, y=28px |
| 740 × 600 | None | No | Yes, y=28px |
| 844 × 464 | None | No | Yes, y=28px |
| 1024 × 768 | None | No | Yes, primary groups y=46px |
| 1366 × 768 | None | No | Yes, primary groups y=46px |
| 1920 × 1080 | None | No | Yes, primary groups y=46px |

Also checked the portrait gate at 390 × 844, manual rotation fallback, draft preservation across rotation, opening and closing the profile from the corrected header, and mission entry scroll reset. The browser reported no console errors or warnings during the final run.

The five orientation tests and 21 existing mission/UI checks passed. Screenshots and measured header bounds are in `outputs/landscape-qa/`.

## Scope

This verifies browser viewport behavior for the flight map and Level 1. Physical Android rotation, installed-app rotation and iPhone/Safari behavior require real-device testing; those capabilities were not simulated or claimed to work universally. Other game areas still need their own interaction checks.
