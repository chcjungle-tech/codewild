# VOW V2 Day 1 — current implementation audit

Audit: 22 December 2026. This checks the current source against approved decisions and the latest local acceptance evidence. No database, session, release, balance or application code was changed by this audit. The source is implemented locally; this is not confirmation of a hosted release or the current setup of a real batch.

## Phase status

| Work | Finding |
| --- | --- |
| Foundation and three-role workspace, phases 0–1 | Implemented: isolated runs, enrollment, groups, V2 accounts/ledger, permissions and CC/MC/Player projections. |
| CC content, MC opening/SOD, Player induction, phase 2 | Implemented: versioned content, explicit approval, scheduled opening, check-in and handbook/SOD receipts. |
| Discovery, phase 3 | Implemented: seven saved random predefined genre choices, question selection, explicit Start, server-controlled 90-minute attempt, drafts and immutable submission. The optional custom four-genre/12-scenario pack remains available. |
| Break and Forest, phase 4 | Implemented: protected personal break, MC releases, three originals, group discussion prerequisites, supported revisions and optional exploration. |
| Worked examples and Daily Five, phase 5 | Implemented: two ten-minute demonstrations, fixed fifteen-minute group deadline, MC-approved browser, read-only companions, saved answers and review rules. |
| Question Quest, phase 6 | Implemented: free ordinary help, successful-entry 30-credit stake, separate +50 Good award, audited reversals/debt and spending guards. |
| EOD, private review and rewards, phase 7 | Implemented: truthful reflections, operational closure, CC-only /34 policy/review, mastery and explicit reward reconciliation. Unapproved or unobserved results stay pending. |
| Full acceptance, phase 8 | Local automated acceptance passed. Hosted/classroom acceptance remains separate. |
| Player UI P1–P3 | Implemented: forest game frame, Week/Day navigation, clouds/helicopter, HUD, connected arrival/discovery and all later Day 1 screens. |
| Player UI P4 | Implemented: PC layouts, keyboard/focus, dialog behaviour, reduced motion and display-timer lifecycle improvements. |
| P5 | Implemented: repeatable combined acceptance command, report/history, failed-stage resume and quick role testing handover. |
| Later session/content improvements | Implemented: soft deletion with reason, duplicate active-name protection, team/MC changes with retained progress, default Gamer Code/SOD/Forest/discussion content with CC edits, searchable time zone and save notices. |

The latest decisions supersede earlier documents: Player gameplay is PC-only; phones/tablets cannot play. Desktop companion sessions remain read-only unless MC approves their answer session. New sessions default to seven random genres from the older predefined bank. The four custom genres are an optional authored-content path, not a compulsory replacement for that bank. Existing sessions retain their saved versions.

## Evidence inspected

`tmp/v2-player-acceptance-2026-12-22T12-36-44-882Z/results.json` is PASSED for all six final stages. It records 229 V2 tests, 52 V1 Day 1 tests, 265 gameplay browser checks, 57 real-password HTTP checks and 140 tenant/navigation checks. These are executed checks, not a claim of that many distinct requirements. The P4 production build was reused because P5 changed tooling/documentation only. Prior fixture failures and the successful tenant-stage retry remain recorded.

The audit reviewed account policy, predefined content selection, Forest release projections, optional-evidence policy, session lifecycle, player components and the phase handovers. No new full test run was needed after the passing P5 gate because this audit changes documentation only.

## Still pending

### Before using a real batch

1. Push/release the reviewed local changes and verify the hosted build, private environment configuration, tenant routing and real CC/MC/Player sign-in. This audit did not inspect or certify a deployment.
2. Confirm the actual batch date/window, roster, MC access, approved content and approved /34 rubric, seed values and trophy amounts/deadlines. The software supports these; this audit did not read or approve the current real-batch records.
3. Take and verify the actual target backups/recovery procedure. Earlier disposable recovery tests do not certify a current production backup.
4. Run the explicit read-only batch preflight against the intended fresh run. An already used rehearsal should not be reset merely to obtain a passing fresh-run report.
5. Complete a human rehearsal on classroom PCs, including keyboard/screen-reader use, internet/AI access, browser pairing, releases, EOD and rewards.

### Minor cleanup found

- `components/BubV2ForestPanel.js` always describes exploration seed rewards/challenge grading as “not configured.” Optional written evidence and mastery-based seed settlement are implemented through the separately approved completion policy, so this wording can mislead after configuration. Replace it with neutral wording directing CC to Rewards; do not infer rewards from visits. This is a copy issue, not an absent reward engine.
- Historical delivery, readiness and staff UI notes still contain superseded four-genre-only, mobile-companion and deferred-Player statements. Keep them as dated history or update their status headers to point to this audit and the P5 handover.

### Outside the approved Day 1 scope

Day 2/3, automatic AI grading, exceptional discovery extensions/retries and after-class scored replacements are not implemented as new workflows. They need separate rules and authorization. Their absence is not an unfinished phase of the approved Day 1 work. Week 1 energy remains five by policy; no invented points/XP balance or automatic reward-on-click is needed.

No missing core feature was found in the approved Day 1 implementation. Local acceptance is complete; the operational gates and minor cleanup above remain.
