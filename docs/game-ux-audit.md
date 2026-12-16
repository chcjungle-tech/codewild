# Game UI and UX check

Checked on 16 December 2026 in a local, disposable QA environment.

## What was fixed

| Problem | Result |
| --- | --- |
| Header groups competed for space on short landscape screens | Compact player headers use consistent alignment, spacing and control sizes in both phases. |
| Kiko covered story navigation and mission actions | Phase 1 companion lives in its own header slot and disappears behind open dialogs. |
| Crew control covered a Phase 2 map action | Crew control sits on the opposite side of the map. |
| Level 2 writing area was cramped | Notes have a taller input, scrollable content and reachable action buttons. |
| Level 4 and 5 mission selections retained an old scroll position | Changing the selected mission resets the introduction to the top. |
| Optional avatar and attendance prompts reappeared after navigation | Dismissal is remembered for the current browser session and player. Header controls still reopen them. Required avatar selection is retained. |
| Navigation stayed open after account changes | Navigation and account-specific overlays reset on account changes. |
| Portrait rotation with a native mission dialog produced an unusable screen | The landscape prompt uses the browser dialog layer, takes focus in portrait, and restores the existing dialog in landscape. |
| Small modal close controls were difficult to tap | Shared dialog close controls have a 44-pixel minimum target. |
| Code Lab was difficult to use in short landscape screens | A workspace Fullscreen control expands files, editor, output and terminal together. Editor maximize and Escape restore the layout without unmounting the editor. |
| Timer help described separate mission timers | Help now explains the shared level deadline and existing saved deadlines. |
| Trophy rules used rejected disclosure controls | Promotion and conduct rules are visible sections with headings. |
| A released Phase 2 entry without an optional prior review reference crashed the programme snapshot | Notification identifiers now have a stable release fallback. A database regression test covers this. |

The earlier Level 1 improvements remain in place: a clear question, a complete answer example, field-specific errors, draft preservation, and a three-star guide button matching Mission 1.

## Browser checks performed

- Phase 1 Levels 2–5: mission entry, story and investigation screens, quiz feedback, incomplete-submission guidance and navigation.
- Level 2: saved a note and advanced to the next clue.
- Level 3: assembled a request sequence and received the expected positive feedback.
- Level 5: review correctly identified unanswered checkpoints and prevented sealing an incomplete run.
- Phase 2: map, dismissed prompts, manual clock-in, task preparation, Objectives and an assigned Code Lab task.
- Code Lab: workspace focus, editor maximize, Escape restoration and retained code.
- Portrait rotation with both the native mission information dialog and the shared profile dialog open; returning to landscape restored the previous dialog.
- Responsive browser checks included 844 × 390 landscape phone, 390 × 844 portrait gate, 1024 × 768 tablet and 1366 × 768 laptop. The laptop had no horizontal document overflow; the tablet profile dialog stayed within the viewport without horizontal content overflow.

Actual screenshots are in `outputs/game-ux-audit/`, including `level2-phone-after.jpg`, `code-lab-phone-focus.jpg`, `profile-tablet.jpg` and `code-lab-laptop.jpg`.

## Verification

- 60 relevant UI, navigation, attendance, rewards and landscape helper tests passed.
- 1 database regression test passed for the released-entry crash.
- After the final rotation and workspace changes, all 9 relevant landscape and Code Lab tests passed again.
- `git diff --check` passed.
- Final isolated production build passed (`CODEWILD_BUILD_CHECK=1 npm run build`, exit code 0).

## Scope and limits

These changes are local and have not been deployed or pushed. The audit used disposable accounts and an isolated database; production player records were not changed.

Browser viewport testing does not replace physical Android and iOS testing. Native automatic rotation depends on the device and browser; the manual landscape prompt remains available. This audit did not complete every Phase 2 task or every staff workflow, and it does not establish that every screen is perfect.

Further small-screen fixes and staff checks are recorded in [the responsive follow-up](responsive-follow-up.md).
