# F4 — forest Player UI polish

The connected V2 Player journey keeps the VOW forest look and supports desktop and laptop windows from 1024 × 600. Phones and tablets remain blocked. CC and MC retain their existing staff interfaces.

## Changes

- Compact PC layouts leave more room for activity fields and controls. The current checkpoint stays in view in the scrolling trail rail. Dialog titles and Close controls remain accessible while their content scrolls.
- Keyboard focus follows the selected Forest topic, quiz answer or EOD section. Skip navigation has one visible destination; dialogs trap focus and restore their trigger. Temporarily shrinking the PC window moves focus to the gate and restores the original input when the window becomes usable again, retaining its unsaved text.
- Deliberate map navigation shows a short explorer walk before opening the destination. Movement uses transforms and lasts at most 540 ms; the activity opens after 600 ms. Rapid repeated navigation is guarded. Reduced motion skips the walk. Week/Day transitions finish within 600 ms. Typing, saving and polling do not trigger navigation animations.
- Focus indicators, high-contrast borders, text wrapping, task-state wording and saved-draft labels are clearer. Timers continue through window blocking, offline states and navigation.

These are presentation changes. Existing authorization, opening times, deadlines, receipts, submissions and account rules remain the source of truth. Navigation never spends energy or credits, grants rewards or completes a task. V1 is outside the forest selectors and workflow changes.

## Verification

`npm run test:v2:player:forest:polish` rehearses the complete connected CC → MC → Player workflow with disposable data and scoped class-time fixtures. It covers content approval, advance release, check-in, acknowledgements, seven genres, discovery, protected break, Forest originals, discussion, worked examples, main-browser approval, Daily Five, EOD, optional help, roster transfer, closure and device blocking.

The additional F4 checks cover keyboard names and labels, dialog focus, reduced-motion preferences, full screen, 1920 × 1080 / 1440 × 900 / 1280 × 720 / 1024 × 600 layouts, window blocking and recovery, text spacing, high contrast, transform movement, unsaved draft retention, offline and throttled-network recovery and unchanged V2 accounts and discovery deadlines.

Local Chrome layout and resource samples are written with screenshots and results in `tmp/v2-forest-f4-connected/`. These samples do not establish a frame-rate guarantee on every PC or replace human keyboard/screen-reader and hosted acceptance checks. No real college progress is reset, and no push or deployment is part of this phase.

## Completed local checks

| Check | Result | Evidence |
| --- | --- | --- |
| V2 regression, including 25-learner database acceptance | 254 passed | `tmp/v2-forest-f4-regression-verified.log` |
| V1 Day 1 regression | 52 passed | `tmp/v2-forest-f4-v1.log` |
| Complete forest browser rehearsal | 176 passed; no client runtime errors | `tmp/v2-forest-f4-connected/results.json` |
| Real password-login and tenant HTTP checks | 60 passed | `tmp/v2-forest-f4-tenant.log` |
| Production verification build | Passed | `tmp/v2-forest-f4-build-verified.log` |

The initial regression run alongside the build timed out. The complete isolated rerun used `npm run test:v2:day1 -- --test-concurrency=1` and passed with no backend changes. Test-file serialization still exercises 25 concurrent learner commands within the acceptance tests. Browser verification also identified and corrected the global reduced-motion style overriding the Player's explicit Full animation choice; the correction is scoped to the V2 forest.

The local movement sample recorded two layout passes and 0.001821 seconds of layout work. The sampled HUD label contrast was 9.06:1. The overhead map is 565,348 bytes, the welcome forest is 409,300 bytes, and the shared logo is 603,511 bytes. Cached resource entries can report zero transferred bytes; these file sizes were checked separately. Screenshots include `f4-research-*` and `p3-*-1024.png` through `p3-*-1920.png` in the evidence folder.

F1–F4 are complete locally. Review the normal Player → V2 Day 1 route using the existing college-for-test session; saved progress resumes. Deployment and a human review on the intended classroom PCs, including assistive technology where needed, remain separate acceptance steps.
