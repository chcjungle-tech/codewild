# VOW 2.0 player activities — P3

P3 replaces the later Day 1 player panels with focused game activities on the existing `/bub-v2/day1` route. It reuses VOW scenery, fonts, the helicopter and the cloud journey. P1 remains an isolated demo; real players use approved V2 content, snapshots and actions.

## Player navigation

- **Break:** the live clock shows time until the scheduled personal break, then its remaining duration. A completed countdown refreshes the server state once. Forest remains dependent on the protected break and MC release; the class end never moves.
- **Forest:** choose **Network**, **Cache**, **Connect the Dots**, **Discussion** or **Exploration**. Only the selected research activity appears. Submitting an original moves the helicopter to the next Forest stop. Revisiting a concept shows its original, supported revision and feedback separately. Locked connection/discussion panels explain the outstanding requirement.
- **Practice:** select **Worked example 1** or **Worked example 2**. Each screen shows one released example and its reasoning, labelled unscored. The clock uses the actual release plus ten minutes; MC controls the next release.
- **Daily Five:** request main-game answer access, show the browser code to MC, then start when the quiz is released. Select **Question 1–5** to work on one answer at a time. **Save Daily Five answers** saves the whole draft; **Review & submit** shows all answers and the ownership confirmation before submitting. Blanks remain unanswered. Companions can page through released prompts but never receive saved answers or answer fields.
- **Help & Question Quest:** ordinary help and competition have separate prices and explicit choices. **Credit rules** opens guidance inside the same dialog. Closing the dialog preserves an unsent question. Submission errors appear inside the dialog, with a retained confirmation warning for uncertain receipts. Ordinary help remains free, including after class; competition requires consent to the 30-credit group stake and follows the existing release, balance and debt rules.
- **EOD:** **Reflection** uses the real truthful reflection form; **Day summary** shows saved and pending evidence; **Rewards** displays only settled personal V2 seeds and trophies, otherwise Pending. Day closure and evidence review are separate. Day 2 and Day 3 remain locked.

Use **All checkpoints** to revisit available activities. Navigation and animations never complete learning evidence or award rewards.

## Staff responsibilities remain unchanged

CC configures and approves Forest prompts, distinct examples, five questions, rubric and reward rules. MC releases Forest from minute 145, connection from 165 and discussion from 170 after all originals. Worked examples release from minute 185 and 195 with their actual ten-minute windows protected. Daily Five releases from minute 205 with its fixed fifteen-minute group window. EOD releases from minute 230 after the quiz window; groups close at the class end even if evidence or marking is pending.

MC approves each main-game browser. Window size does not grant answer access, and transferring approval retains the original deadline and submitted work. CC's private /34 assessment and notes remain absent from Player and MC payloads. Approved rewards require evidence and settlement, never a client-side click.

## Implementation and preservation

- New player activity components: `components/BubV2PlayerActivities.js`.
- Scoped styles: `app/bub-v2/day1/player-activities.css`.
- The existing V2 Forest, answer and EOD editors retain their transactional/versioned services. Optional presentation/dirty callbacks leave their default staff and legacy V2 presentation contracts intact.
- Daily Five's Player snapshot adds `releasedAt` and `endsAt` only for already released worked examples. No answer keys, unreleased prompts or new progress records are exposed.
- Forest tabs, quiz pages, EOD tabs and the help dialog retain local drafts. The existing page-exit/session-switch guard now covers all these drafts. A confirmed discard bypasses a second native warning; subsequent editing restores the warning.
- The help dialog closes while access is being verified and retains its draft across ordinary foreground changes. Sign-out or loss of the selected authorised session removes the private component tree.
- Forest completion is based on all three submitted originals. Visits and releases are not treated as mastery. Closed sessions still allow reading released Forest material and saved evidence.
- Personal energy, group Question Credits, seeds and trophies keep their separate V2 accounts. V1 files and policies are unchanged. No database migration or live college reset is required.

## Validation

The combined V2/V1 regression run passed 147 checks. A focused follow-up passed 24 checks, including the exact worked-example release timestamps; final UI checks passed 19 tests after the help-dialog adjustment. The Forest/practice/Daily Five browser run passed 67 checks with real CC authoring, MC release and browser approval, a distinct companion, reloads, conflicts, preserved originals, expiry review and browser transfer. Production build passed.

The final Quest/EOD browser run passed 73 checks: stakes and corrections, retained help drafts, lost-receipt and edited-retry protection, truthful EOD, private CC review, operational closure, settled rewards and no reward from opening the Rewards tab. The arrival/discovery regression passed another 54 browser checks, giving 194 browser checks across the three flows. All 696 V1 application/component/library source files matched the saved baseline; disposable V1 User records also remained unchanged.

Logs and screenshots are under `tmp/bub-v2-player-p3-*.log`, `tmp/bub-v2-phase5-browser/` and `tmp/bub-v2-phase8-browser/`. Browser runs use disposable stage fixtures to avoid classroom waits. Full service tests traverse the real 25-player Day 1 sequence without those browser clock fixtures. No real cohort was reset, approved or opened by this implementation.

P4 accessibility, animation/performance and responsive polish is now implemented and locally verified. See `version-2-day-1-player-polish-p4.md` for the final checks and real-batch acceptance boundary.
