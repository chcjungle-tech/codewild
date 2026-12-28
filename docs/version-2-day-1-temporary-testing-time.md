# Temporary untimed Day 1 testing

This is a server-controlled, expiring option on a single V2 run. A persisted `testingTime` record must contain `enabled`, `enabledAt`, `expiresAt`, `enabledBy` and `reason`. Existing and newly prepared runs have no default opt-in. HTTP request bodies and query strings cannot enable it.

The authenticated action and snapshot entry points select the persisted run within the college connection and cohort, then use an isolated async context for its timing policy. Other simultaneous requests keep normal timing. Expired or disabled records restore normal schedule/deadline checks automatically.

While active, the mode pauses scheduled openings, the class window, Discovery expiry, the protected break wait, worked-example waits and Daily Five expiry. The existing MC advance authorizations project tasks without clock offsets. Required content approvals, acknowledgements, independent originals, group discussion prerequisites, immutable submissions, browser pairing, account rules and CC assessment/reward configuration remain enforced. No tasks are marked submitted by enabling this mode. Existing timers and saved work are retained.

The Player sees a testing notice and no active countdowns. The break screen explicitly says the break is skipped for testing. Staff also see the testing notice. Account transactions remain the normal V2 transactions; enabling testing itself does not change balances.

Only an operator action may set or clear the record. Back up the selected run before changing it and record the reason and expiry in an operator audit collection. For college-for-test, the requested temporary test ends at 23:59 IST on 26 December 2026. To stop early, set this run's `testingTime.enabled` to false. This does not reset player work or the schedule.

Coverage includes async context isolation, mode expiry, rejection of client activation, the complete service flow outside the normal class window, original-response and browser boundaries, normal-timing regressions, and a browser rehearsal using disposable data.
