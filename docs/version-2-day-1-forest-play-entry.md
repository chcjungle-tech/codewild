# VOW Play entry

The connected V2 Player entry now opens on the VOW logo, game name and a single Play button over the deep-forest picture. Play opens the Week 1 day choices directly. The former session picker before the welcome screen and the extra Week 1 welcome action are removed from this forest flow.

Opening Day 1 uses the selected session or selects the only assigned session. If several sessions are available, the chooser opens at that point; selecting a session enters its Day 1 map directly. If none is available, the chooser explains that MC is preparing the session. Session loading preserves the player's navigation destination instead of sending them back to Play.

The HUD appears after the title screen when a real session is selected. Existing saved work, deadlines, account balances, acknowledgements, PC-only blocking and permission checks remain intact. Opening Play, Week 1 or a map does not check in, start discovery, submit work or grant rewards. V1 and the Day 1 overhead terrain are unchanged.

## Local verification

- 27 focused V2 rendering and navigation checks passed: `tmp/v2-forest-entry-focused.log`.
- Production verification build passed: `tmp/v2-forest-entry-build.log`.
- Full disposable CC → MC → Player forest browser rehearsal passed: `tmp/v2-forest-entry-connected/results.json`. This includes title/Play layouts at 1920 × 1080, 1440 × 900 and 1024 × 600; deferred multi-session selection; no repeated entry step; saved discovery recovery after reload; the complete day through EOD; unchanged V1 user records and V2 balances; and no client runtime exceptions.

The session-choice test temporarily adds a second list-only fixture to the disposable database, removes it before gameplay, and selects the original complete session. No real college data is reset or advanced. Screenshots include `forest-title-*.png` and `forest-week-1440.png` in the browser evidence folder. No push or deployment is part of this change.

## Full-screen title picture

The title screen now uses a separate generated forest image, `public/images/vow-v2/deep-forest-title-v3.webp` (1672 × 941; 402,962 bytes). The `.vff-title-open` presentation class puts the picture behind the entire viewport, including the header. It removes the inset world border and margins on the title screen and overlays the header and college label. Week 1 retains its previous forest image; the Day 1 top-view map, V1 and gameplay rules are unaffected.

Thirteen existing rendering checks passed after this presentation update. The actual component's static markup with current development styles was checked in an isolated, unauthenticated browser at 1920 × 1080, 1440 × 900 and 1024 × 600. The root and title world reach all four viewport edges, the world border is zero, Play remains visible and no page overflow occurs. Evidence: `tmp/v2-title-fullscreen/` and `tmp/v2-title-fullscreen-render.log`. This is a picture/layout check; the earlier complete workflow rehearsal and production build were not rerun for this asset-only revision.
