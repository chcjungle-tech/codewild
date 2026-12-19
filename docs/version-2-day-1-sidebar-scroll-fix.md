# V2 Day 1 sidebar scrolling

The V2 staff shell rendered its navigation directly inside the fixed sidebar. The shared VOW account layout intentionally hides overflow on that outer sidebar and expects its menu inside `.sidebar-scroll-area`. V2 omitted that container, so items below the available height were clipped rather than scrollable.

The V2 shell now uses the shared, labelled, keyboard-focusable menu scroll region. Branding and the account/logout area remain outside it. V2-scoped CSS gives the region the available flex height, enables vertical scrolling and contains overscroll. A thin scrollbar makes the available scrolling visible. CC's existing CMS menu also receives the visible scrollbar treatment, without changing shared V1 styles.

The browser regression reproduced the missing MC scroll region on the previous production build at 1440×600. The added checks exercise real mouse-wheel, PageDown and touch-swipe input, focus on the final menu item, logout visibility, page-scroll isolation and horizontal overflow for CC and MC at 1440×600, 390×400 and 568×320. Existing tenant tests also exercise role navigation, mobile open/close, focus return and Player's separate game UI.

Verification passed: production build, nine navigation/workspace unit tests, 25 real-password tenant/API checks and 137 CC/MC/Player navigation checks (including 28 sidebar scroll checks). The rehearsals reported zero client runtime errors. Evidence: `tmp/bub-v2-sidebar-scroll-build.log`, `tmp/bub-v2-sidebar-scroll-unit.log`, `tmp/bub-v2-sidebar-scroll-after.log` and `tmp/bub-v2-ui-phase1/results.json`. Baseline reproduction: `tmp/bub-v2-sidebar-scroll-before.log`. Desktop and short-screen screenshots are `tmp/bub-v2-ui-phase1/{cc,mc}-sidebar-{width}x{height}.png`.

Only V2 shell presentation and its navigation test harness changed. No V1 styles, gameplay rules, V2 accounts or real college progress were modified.
