# VOW V2 Day 1 UI enhancement: Phase 1

Date: 18 December 2026

Phase 1 implements the shared workspace frame and compact session summary. Role-specific activity navigation and the current-task experience remain in the later phases of the [UI plan](version-2-day-1-ui-enhancement-plan.md).

## Changes

- Global CC uses the existing `CmsShell`, including CMS navigation, college/cohort controls and scoped workspace links. Switching college or cohort remains on V2 Day 1 and clears the previous scope's session view.
- College MC and Player use the familiar VOW sidebar, brand, role-specific navigation, topbar and visible college/cohort strip. Links retain `/c/<college-slug>/...`; their existing workspace also links back into V2.
- The V2 shell reuses presentation and navigation definitions without mounting `Arena`, `CmsCollegeWorkspace`, V1 state polling, V1 reward migration or V1 life/energy meters.
- The heading, session picker, welcome summary and opening-balance display use smaller spacing and typography consistent with VOW. The four genres, account values and all activity controls remain backed by the same V2 services.
- MC/Player mobile navigation has an inert closed drawer, backdrop, reverse-Tab containment, Escape closure, restored trigger focus and a scoped logout action. The global CC adapter closes CMS navigation when its links are selected and identifies the active V2 link.
- Activity panels remain mounted in their existing order. This phase does not introduce section switching or reset form drafts, and it does not change class timers, release rules, approval requirements or financial behaviour.

## Validation

- Production build passed with the final application changes: `tmp/bub-v2-ui-phase1-build.log`.
- V2 suite plus navigation, college-portal and the two original V1 regression files: **116 passed, 0 failed/skipped**. Evidence: `tmp/bub-v2-ui-phase1-regression.log`.
- Final component/navigation rerun after the shell focus adjustments: **15 passed, 0 failed/skipped**. These overlap the regression gate and are not additional unique test cases. Evidence: `tmp/bub-v2-ui-phase1-components.log`.
- Real-password disposable tenant check: **25 HTTP/authentication checks passed**. Its extended browser run passed **43 navigation checks**, covering CC scope switching, MC/Player workspace round trips, active/scoped links, mobile navigation/focus/logout, 768px/390px/320px widths, no V1 state requests while on the V2 shell and no client runtime errors. Evidence: `tmp/bub-v2-tenant-http/results.json` and `tmp/bub-v2-ui-phase1/results.json`.
- The existing CC preparation/approval, MC opening/SOD and Player induction browser rehearsal also passed **33 checks** on the final build. It exercises the actual content forms and receipts under the new frame with unchanged balances and V1 user records. Evidence: `tmp/bub-v2-ui-phase1-induction.log` and `tmp/bub-v2-phase2-browser/results.json`. These browser suites cover some of the same behaviours and their counts should not be added as unique cases.
- The initial browser launcher failed inside the restricted environment. The successful run used the existing local Chrome test harness outside that launcher. A missing required college field in the disposable Beta-cohort fixture was corrected before the successful run; application validation was retained.
- A start/end SHA-256 comparison found **696 tracked application files unchanged**. The baseline is private in `.data/v2-ui-phase1/v1-before.json`. Existing dirty V1 files were preserved as found, not reset to Git HEAD. V2 changes are isolated to the V2 route/components/navigation/CSS and their test harnesses.

Screenshots: `tmp/bub-v2-ui-phase1/cc-desktop.png`, `cc-mobile.png`, `mc-desktop.png`, `mc-mobile.png`, `player-desktop.png` and `player-mobile.png`.

The checks use disposable local databases and accounts. No `college-for-test` records, content approvals, balances or class releases were changed. This is local implementation and verification, not a hosted deployment or a real classroom rehearsal.

## Repeatable checks

```powershell
node --test tests/bub-v2-navigation.test.mjs tests/bub-v2-workspace.test.mjs tests/bub-v2-day-ui.test.mjs
$env:CODEWILD_BUILD_CHECK = '1'
node node_modules/next/dist/bin/next build --webpack
node scripts/check-bub-v2-tenant-http.mjs --ui-phase1
```

The browser command needs local Chrome and permission to launch it. It creates its own disposable replica set and local production server; it does not read the real college connection from `.env.local`.
