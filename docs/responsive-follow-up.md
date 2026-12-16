# Responsive follow-up

16 December 2026. Local QA with disposable player and staff accounts.

## Completed in this pass

- Checked player notifications, calendar, journal checkpoint navigation, Week 1 hub and the expanded Ask MC form on small landscape screens.
- Checked the Centre Command dashboard, attendance register and attendance correction dialog at 667 × 375. Opened the correction dialog without changing attendance.
- Fixed a CSS priority conflict: secondary player pages used a 68px minimum header despite the compact 56px layout. Their header now measures 56px in short landscape viewports.
- Reduced oversized expedition banners and excess briefing spacing on short landscape player pages. Instructions remain visible and pages scroll normally.
- Fixed the floating Crew shortcut covering form actions. Crew is available through **Navigation → Your crew** throughout Phase 2, with its floating shortcut retained on the expedition map. Active screen-sharing status and Stop sharing remain available.
- Confirmed the new navigation action opens the actual Crew panel.
- Confirmed the expanded support form has no floating Crew overlay at 568 × 320. A draft was entered; no support message was sent.

## Breakpoint measurements

The notification page was measured after the changes:

| Viewport | Player header | Horizontal page overflow |
| --- | --- | --- |
| 568 × 320 | 56px | None |
| 667 × 375 | 56px | None |
| 1024 × 768 | About 94px | None |
| 1920 × 1080 | About 94px | None |

Programme navigation rails intentionally scroll horizontally. Long forms and dialogs scroll vertically.

## Verification

- 14 distinct navigation and player-monitor interaction tests passed, including a new regression checking that the Crew shortcut stays off forms while the map shortcut and active Stop sharing controls remain available.
- `git diff --check` passed.
- Final isolated production build passed (`CODEWILD_BUILD_CHECK=1 npm run build`, exit code 0).

Actual screenshots:

- `outputs/responsive-follow-up/support-phone-after.jpg`
- `outputs/responsive-follow-up/notifications-phone-after.jpg`
- `outputs/responsive-follow-up/staff-attendance-phone.jpg`

## Still requiring validation

This extends the first audit; it does not certify every task or staff screen.

1. Physical Android Chrome and iPhone Safari: rotate with a dialog open, show and dismiss the keyboard, test browser bars, and confirm manual landscape fallback.
2. Browser zoom and larger system text: verify focus, labels and buttons at enlarged settings.
3. Remaining task-specific Phase 2 content, Mission Commander workflows and populated reports/support cases.
4. Full mission completion across device sizes, including result screens and network failure/retry states.
5. Deployment and checks against the live environment. All changes remain local; nothing was pushed or deployed.

The subsequent [Phase 2 task flow check](phase-two-task-qa.md) covers one real task submission, saved progression and fixes to feedback and completion screens. It also records the unresolved live-preview environment check.
