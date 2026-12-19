# VOW 2.0 Day 1 — Phase 3

Status: Phase 3 implemented and verified locally at `/bub-v2/day1`, from induction completion through the original discovery submission and a separate CC conversation-usability review. Forest, Daily Five, Question Quest spending, EOD and final assessment remain later phases. No production cohort was migrated or released.

## Confirmed genre and timing flow

The user requested the current Version 1 genre selection/flow adapted to Version 2. The current four-genre implementation uses shared genre buttons and locks selection at challenge acknowledgement (`components/DayOneFeatures.js`, `lib/day-one.js`). V2 retains those interactions with Automobiles, Nature, Economics and Space, applies the V2 one-change limit before mission acknowledgement, and reveals a random approved scenario only at Start. It does not use the historical 17-genre bank, exclusive claims or the old player-selected three-question flow.

The user explicitly selected: require a full 90 minutes remaining in the approved Day 1 class window; record other cases for staff. Discovery can start from class minute 45 through class minute 150 inclusive. A start at minute 150 ends at minute 240. A later start is rejected rather than compressed, backdated or silently moved outside class.

## Player flow

1. Complete Phase 2 check-in, handbook and released SOD acknowledgements.
2. Choose a retained genre using the existing genre-button pattern. Genres may be shared. One actual change is saved with history; rejected/duplicate requests consume nothing.
3. Read the independent mission, acknowledge the 90-minute timer and declare a fresh, unpersonalised ChatGPT chat ready. These are declarations, not automated proof of understanding. Acknowledgement locks the genre as in the current V1 interaction.
4. Press Start when available. The server chooses one of that genre's three CC-approved scenarios, pins its exact title/prompt/content version and saves the actual start plus 90-minute deadline. Repeated Start, reload and re-login cannot reroll or reset it.
5. Save partial shared-link/findings drafts explicitly. Draft revisions survive reload. A conflicting save from another tab retains local edits and offers an explicit load-saved-draft action; unsaved text is not represented as saved or stored in browser storage.
6. Submit a valid HTTPS ChatGPT shared-conversation link and individual findings before the deadline, with an explicit own-work declaration. One original submission is frozen with a server receipt. Failed validation consumes no balance or submission slot. Identical retries return the saved receipt; different later evidence cannot overwrite the original.
7. Read the submission receipt and usability status. An expired unsent draft remains an expired draft; pending/inaccessible evidence does not become a zero score or automatic pass. After expiry, local unsaved text can be copied while staff records technical issues.

No correction-after-teaching, extra attempt or deadline-extension rule has been invented. Those remain separate product decisions. V2 Week 1 energy stays five; discovery never spends group credits or awards speculative trophies/seeds.

## Staff flow and confidentiality

- MC and CC monitor only their authorised learners: selected/ready/running/expired/submitted, genre, actual start/deadline and conversation-usability status.
- MC records factual technical support, including a missed late-start window. Notes retain staff identity, server time and request identity; they do not coach reasoning, change a deadline or impersonate learner work.
- MC API responses do not include assigned scenario prompts, draft findings, conversation links or private CC review notes.
- CC opens the saved submitted conversation, reads the original findings and independently records Usable, Inaccessible or Needs clarification with a note and explicit checked confirmation. The application does not fetch or grade the conversation automatically. Ordered review revisions preserve corrections and history, even with equal timestamps.
- Players receive only their own attempt and usability status. Staff notes and other learner work are excluded from their response. Private baseline marks and the unresolved /34 rubric are not implemented in this phase.

## Backend and database

The existing V2 endpoint adds `discovery-select`, `discovery-ready`, `discovery-start`, `discovery-save`, `discovery-submit`, `discovery-support` and `discovery-review`. Commands require current `runId`, approved `contentVersion` and bounded `requestId`. Genre/ready/start commands use `choiceVersion`; evidence commands use `draftVersion`. Staff commands include the target enrolled learner; CC reviews must name the original `submissionId`.

Server-controlled identities, permission rechecks, scope, timestamps and approved content remain authoritative. Transactions use the existing V2 day fence to serialize choice/start/evidence/review races. An audit failure rolls back the attempt, evidence and review writes. Matching command IDs replay their original receipt; conflicting reuse is rejected.

Four tenant-local V2 collections were added: `cwBubV2DiscoveryAttempt`, `cwBubV2DiscoveryRevision`, `cwBubV2DiscoveryEvent`, `cwBubV2DiscoveryReview`. Attempts pin `bub-v2-day1-baseline-90m-v1`; unsupported saved policies are rejected. V1 model definitions and logic were not modified for Phase 3.

The UI reuses VOW branding, shared Panel/Badge/button styles, expedition theme and fonts. Player tasks, countdown, evidence fields, stale-save recovery and staff controls use visible sections/buttons, with no dropdown section controls or native disclosure triangles.

## Repeatable verification

The final focused unit/component/database run passed **52 tests, 0 failed, 0 skipped** (`tmp/bub-v2-phase3-tests.log`). The selected regression gate passed **163 tests, 0 failed, 0 skipped** (`tmp/bub-v2-phase3-regressions.log`). The production build passed. These selected checks do not include the two already documented failing V1 database tests.

The authenticated local browser rehearsal passed **46 checks** (`tmp/bub-v2-phase3-browser/results.json`), covering CC preparation/approval, MC opening/SOD/technical support, Player induction, V1-style genre choice and its one V2 change, mission lock, random Start, pinned 90-minute deadline, reload, a real second-tab draft conflict, preservation/recovery of unsaved edits, original submission, manual CC usability review, private-note exclusion, unchanged accounts/V1 records and zero client runtime errors. Screenshots were inspected at mobile width and the CC review screen; 390px/320px overflow checks passed. This is automated local acceptance, not deployment or physical classroom UAT.

```powershell
npm run test:v2:day1
$env:CODEWILD_BUILD_CHECK = '1'
npx next build --webpack
npm run test:v2:day1:phase3:browser
```

Tests use disposable MongoDB replicas and fictional users, not real cohort data. Browser output is under `tmp/bub-v2-phase3-browser/`. Build evidence is `tmp/bub-v2-phase3-build.log`; selected regression evidence is `tmp/bub-v2-phase3-regressions.log`.

The focused suite covers URL validation, confidentiality, one-change/acknowledgement locking, simultaneous switches, idempotent random Start, actual-start deadlines, late rejection, expired drafts, conflicting saves, once-only original evidence, staff scope, ordered usability revisions and transactional rollback. A 25-player concurrent run exercises shared genre choice, pinned starts and individual submissions without changing V1 users or V2 accounts/ledger. Component tests cover the countdown, genre buttons, running/expired/submitted UI and staff permission states.

Earlier Phase 2 verification recorded two existing V1 regression failures in `level-one-database.test.mjs` and `research-choice-database.test.mjs`. They remain unresolved; the current selected regression gate does not claim the entire repository suite is green. See the [Phase 2 report](version-2-day-1-phase-2.md).
