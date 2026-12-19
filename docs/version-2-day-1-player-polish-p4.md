# VOW 2.0 Day 1 — P4 UI polish

The live player journey remains on `/bub-v2/day1`, within the signed-in college context. The prototype route remains a separate demo. These changes do not reset or approve `college-for-test` content.

## Accessibility and responsive behaviour

- Player dialogs focus Close, contain keyboard navigation, close with Escape and restore the trigger. Their sticky headers retain a reachable Close button in short landscape windows. V2 staff information dialogs retain their existing keyboard handling and gain the same short-screen spacing.
- Focus outlines, accessible field/control names, skip targets and connection-status focus support keyboard use. Mobile navigation, settings and activity controls have enlarged touch targets. Labels and long names wrap within their containers.
- Player pages are checked at 320–1440px, portrait and landscape, including a 720px viewport representing reflow at 200% of a 1440px window. Text-spacing overrides are checked separately. Activity editors remain mounted when switching checkpoints, preserving local drafts.
- Settings offer explicit buttons for device preference, full animation or reduced motion. Reduced motion changes scenes directly; device preference is the default. The choice is stored locally, independently of learning progress and accounts.
- Player settings include the existing VOW logout control. Unsaved discovery/activity work uses the existing keep/discard choice before leaving.

## Animation and performance

Helicopter movement uses a composited transform track rather than changing layout coordinates each frame. Decorative animation pauses in hidden tabs. Display clocks stop work while their activity is parked or the page is hidden, catch up from the original server snapshot, and stop scheduling at expiry. Server deadlines and activity rules remain authoritative.

Three V2-only WebP assets preserve the original artwork while reducing their combined file size from 5,126,824 to 177,822 bytes (96.5%). The original PNGs and V1 references are retained. Regenerate the copies with `scripts/prepare-bub-v2-player-assets.mjs`.

## Verification

Production build and 157 V2/V1 regression tests passed. Real-password, tenant-scoped testing passed 25 authentication/API checks and 109 CC/MC/Player navigation, typing, modal and responsive checks. Tests use isolated disposable databases and browsers; no real cohort is opened or modified.

The P4 browser audit passed 104 checks, including Chromium's accessibility tree, field labels, duplicate IDs, native keyboard activation, dialog focus/Tab/Escape, offline/reconnect draft preservation, motion preference behaviour, touch targets, HUD text contrast, text-spacing reflow and optimized image requests. A measured helicopter flight caused three layout passes (10.3ms total layout time); this is a local Chromium sample, not a frame-rate guarantee for all devices.

Lifecycle browser rehearsals cover discovery, Forest, worked examples, Daily Five, Question Quest, EOD and staff review/rewards. The Forest/practice/Daily Five rehearsal passed 67 checks, including main-game browser approval and a distinct read-only companion. The final Quest/EOD rehearsal passed 73 checks, including free help, 30-credit stake, separate +50 Good award, retry protection, audited corrections, private CC marking, truthful EOD, closure and reward settlement. Browser stages use disposable elapsed-class and saved-baseline fixtures to avoid classroom waits; the service regression suite separately traverses the actual 25-player command sequence.

Final totals: **157 regression tests and 378 browser/API checks passed**, with zero client runtime errors in the rehearsals. Production build exited successfully. Logs are `tmp/bub-v2-player-p4-{build,regression,polish,daily,final,tenant}.log`; browser results and screenshots are in `tmp/bub-v2-predefined-browser/`, `tmp/bub-v2-phase5-browser/`, `tmp/bub-v2-phase8-browser/` and `tmp/bub-v2-ui-phase1/`. `tmp/bub-v2-predefined-browser/p4-performance.json` records the flight sample. `tmp/bub-v2-player-p4-v1-preservation.json` records the source comparison.

To repeat the browser checks after a successful production build, run `node scripts/check-bub-v2-workspace-browser.mjs --predefined --polish`, then the same script with `--phase5` and `--phase8` sequentially (they share a disposable port). Run `node scripts/check-bub-v2-tenant-http.mjs --ui-phase1` for the real-password tenant checks. Include `tests/bub-v2-deadline-clock.test.mjs` in the normal V2 Day 1 regression command.

All 696 tracked V1 application, component and library files match the saved pre-UI baseline. V2 actions are also checked against disposable V1 records. This phase changes no account schema, energy policy or credit policy: personal V2 energy and group V2 Question Credits retain separate accounts and audited mutations.

Automated coverage uses local production Chromium and emulated viewport/motion conditions. It does not replace human screen-reader, physical-device or hosted deployment acceptance. Approved content, releases and schedules for a real batch remain staff decisions.
