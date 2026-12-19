# V2 player default entry and delegated MC releases

Enrolled V2 players now receive `/bub-v2/day1` as their sign-in destination. The college prefix is retained. Opening the normal Player dashboard also redirects to Day 1; password setup still takes precedence. Non-enrolled V1 players and staff retain their existing entry flow. An explicit `?journey=v1` return link keeps the original workspace available without a redirect loop.

The lookup is read-only and scoped to the current college, cohort, learner and a matching V2 run. V2 sign-in skips the V1 `dayOneSignIn` path and returns the minimal V2 identity rather than invoking V1 progression logic. A single V2 session is selected automatically, and the player lands directly on the Day 1 scene at their current checkpoint. Week/day navigation remains accessible.

Implementation: `lib/player-entry.js`, the auth route, workspace layout/dashboard guards, Arena's login redirect handling, V2 return link, session selection and initial player scene. The V2 list snapshot reports version 2 for enrolled players with runs; empty/unassigned and staff lists keep their prior default.

## College-for-test operation

The user authorized MC releases for all six groups, especially Aarav Patel's Group 1, for the 19 December 2026 class at 13:45–17:45 Asia/Kolkata. The existing operator worker was extended to plan only release actions from the MC's server snapshot. Every action still passes the application's current identity, permissions, group, timing, pack-version and evidence checks. It does not submit learner work, approve private marks, judge questions, award rewards or grant unverified browser access.

Earliest releases are SOD 14:20, Forest 16:10, connection 16:30, discussion 16:35, examples 16:50/17:00, Daily Five 17:10, Question Quest 17:25 and EOD 17:35. Prerequisites may postpone or block a release; the worker never backdates a timestamp or extends the class. Discussion still requires the group's originals; worked examples retain ten minutes each; Daily Five must retain a full fifteen-minute window. It stops when the class window ends. The local computer must remain running for this operator worker.

Day opening was verified at 13:45:04 IST under Commander Vikramaditya. Worker health and actual releases are recorded in `.data/operations/test-college-day1-2026-12-19-1345/`. Player progress and V1 balances are not manufactured by release automation.

## Verification

Verification passed: production build, 56 service/unit tests, 26 real-password tenant/API checks, 139 CC/MC/Player navigation checks and 58 arrival-through-discovery browser checks. Coverage includes automatic sign-in/default-dashboard redirection, direct Day 1 landing, scoped college URLs, V1 return access, current-college/cohort boundaries, orphan enrolments, release planning and normal Forest/Daily Five role and timing gates. No client runtime errors were reported; disposable V1 user records remained unchanged. Evidence: `tmp/v2-player-default-entry-tests.log`, `tmp/v2-player-default-entry-build.log`, `tmp/v2-player-default-entry-tenant.log` and `tmp/v2-player-default-entry-browser.log`. Browser tests use disposable databases, not live college progress.
