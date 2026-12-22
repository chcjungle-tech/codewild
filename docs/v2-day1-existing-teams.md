# VOW 2.0 Day 1: existing CC teams

New sessions start with the current cohort's saved teams, active players and assigned MCs. CC can create accounts and name teams in **College management**, then adjust the V2 session roster inside Day 1.

## Manage players and MCs from one button

Choose **Manage teams and MCs** during preparation or in the current-session header including after MC opens Day 1. Team setup opens in the page, with the previous screen and its drafts kept mounted. It does not open a modal.

1. Search for a team, player or MC in the team list. Select a team to see its assigned MC and players together. On mobile, **Back to teams** returns to the team list.
2. Choose **Move** beside a player, then choose the destination team. With a free place, review the preview and choose **Apply move**. For a full team (or a source with one remaining player), choose a player to exchange, review both moves and choose **Apply swap**. These changes only update the local draft.
3. Choose **Change MC** on the selected team, select an eligible MC and choose **Apply MC change**. One MC can guide multiple teams.
4. Use **Undo** to reverse the last draft action. The footer counts net player/MC changes. **Review changes** shows each affected player's old/new team and each changed team's old/new MC. The reason field appears only at review.
5. Enter the reason and select **Apply to session draft** during preparation, or **Save session changes** for an existing prepared or opened session. Back returns to the previous screen. Leaving with unsaved changes offers **Keep editing** or **Discard and return**; reloading stale data also requires an explicit discard choice. Browser navigation warns about unsaved changes.

The sticky action footer remains accessible on narrow screens. Detailed rules live behind **How team changes work**, with a short session status shown in the workspace. Read-only rosters show their explanation in guidance. There are no dropdown section controls or nested modals.

These are V2 session changes. They do not move players in College management, alter V1, transfer credits, recreate accounts or change energy. Group IDs and group credit ownership stay unchanged; session enrolments follow the selected groups. Past competition entries keep their original charged group for stakes, Good awards and corrections. New entries use the learner’s new group. The learner’s current MC manages their preserved private questions, while the former MC loses access if they no longer supervise that learner. Every player must appear once, each group must have 1–5 players, and MCs must be active with the required permissions.

Opened sessions remain editable by CC. Moves retain all learner-keyed progress, chosen questions, original submissions, draft versions and timer deadlines. Existing group release records and financial history are not rewritten. Already-released Forest stages, worked examples, quiz windows and EOD access are retained for the moved learner only; the old group’s future releases do not follow them. A started quiz remains pinned to its original release and deadline, and main-game browser approval stays with the learner. Incoming learners still need their own independent originals and worked-example windows before new teaching/quiz access. Closed/deleted sessions remain read-only. MC opening, roster changes, learner writes and session deletion are serialized on the server.

## Prepare a session

New V2 sessions start with the eight simple **VOW Gamer Code** rules. CC opens **Content → Day 1 basics → Handbook and SOD** to preview them, use **Edit rules**, or **Restore default** before saving and approving the content. These controls disappear once Day 1 opens. MC and Players read the approved wording; the existing Player handbook acknowledgement remains required.

The starting code is pinned when a new run is created. Existing runs have no automatic backfill: old empty drafts, CC-authored revisions, approvals and acknowledgement records remain unchanged. No V1 data or energy/credit account is modified by this default.

New sessions also start with a short Day 1 announcement. In **Handbook and SOD**, CC can preview it, use **Edit message**, or **Restore default** before saving and approving. MC must still open the approved day and release SOD after induction. Players then read and acknowledge the released message. The default is pinned at new-session creation; existing blank, saved or approved announcements are never replaced automatically.

New sessions also start with the agreed Network, Cache and Connect the Dots research questions. In **Content → Forest**, CC can preview each question, use **Edit prompt**, or **Restore default** before saving and approving the Forest pack. The prompts ask Players to find their own examples. New sessions also include six simple discussion questions, with no example answers. CC can use Edit guide or Restore default before saving and approving the Forest pack. Players receive the guide only after every group member submits all three originals and MC releases Discussion. MC releases, personal breaks, independent originals and supported revisions work as before. Prompts freeze after Forest release. Existing sessions and saved packs are never backfilled; new runs pin their starting prompts at creation.

1. Open **VOW 2.0 · Day 1 → Prepare a new session**.
2. Review the team cards. They initially show the college's saved names, MCs and players. Use **Manage teams and MCs** for V2 session adjustments.
3. Use **Manage teams** to resolve missing assignments, paused or discontinued membership, or teams with more than five active players. Teams are never split automatically. Empty teams are excluded.
4. Return and choose **Refresh teams** to reload the college roster. If you already adjusted the V2 session roster, confirm before discarding those adjustments. The session name and preparation note remain in the form.
5. Enter the preparation note and choose **Prepare session and opening accounts**.

The server verifies the reviewed roster again inside the preparation transaction. A stale roster must be refreshed. V2 stores source team references but creates independent V2 group IDs, energy accounts and credit accounts. Content approval and MC day/stage releases continue through the existing Day 1 flow.

Active session names must be unique within the cohort. Comparisons ignore capitalization, extra whitespace and Unicode compatibility variants. The preparation form suggests the next available name, such as **VOW Day 1 (2)**. Existing requests can be retried without creating duplicate accounts.

## Delete a session

As CC with game access, open **VOW 2.0 → Day 1** and choose **Delete session** directly beside the session on the first session selection screen. You do not need to open it first. If a session is already open, **Change session** also shows a delete action beside every session; the current-session header retains its own **Delete session** button. Each action names the exact target session for screen readers. The confirmation displays the session name; enter a deletion reason of at least 10 characters and select **Confirm deletion**. You do not need to type the session name. **Keep session** cancels the operation.

Deletion removes the session from all CC, MC and Player selection lists and blocks future reads and activity writes, including old browser tabs. Their next refresh removes the selected session. Saved work, memberships, balances and transaction history remain in the database for audit; they are not transferred to a replacement session. Deletion itself has an audited, once-only receipt. MCs and Players cannot delete sessions.

After deletion, CC can prepare a new session using the same display name. The replacement receives separate V2 accounts and starts with fresh progress. Retrying an old preparation cannot resurrect the deleted session.

## Assign an MC to a team

Open **Manage college → select the cohort → pencil icon beside the team → Assigned Guide**, choose the MC and save. Create the MC in **Guides (MC) → Create MC** first if needed. In V2 preparation, use **Refresh teams** to load the assignment before saving the session. The same MC may guide multiple teams.

The original five alpha-cohort teams also recognize V1's legacy assignment to Commander Vikramaditya when no explicit MC is saved. An explicit assignment takes precedence. Inactive MCs and MCs lacking the required report/game permissions cannot prepare playable groups. Existing V2 sessions retain their saved MC assignment; changing the source team does not silently reassign an open session.

## Correct an existing session's group names

1. As CC, select the session and open **Groups → Review team names**.
2. Review each suggested name, player list and assigned MC.
3. Enter a correction reason, check the review confirmation and choose **Confirm team name**.
4. MC and Player views receive the corrected name on their next refresh.

This updates the label and source team reference only. It preserves group IDs, membership, MC assignment, releases, submissions, accounts, debt and ledger entries. Every correction has an audit event and an idempotent request receipt. Existing sessions do not automatically follow subsequent team edits.

Groups with mixed membership, a changed MC, an unavailable player or an ineligible source team show **Manual review needed**. The name correction action cannot move players or reassign an MC. Resolve those cases separately rather than resetting progress to make names match.

Version 1 data is read only in this flow. The older CC-only preparation command remains compatible with existing integrations; the new preparation screen always uses a verified saved-team roster.

## Verification

- `npm run test:v2:day1` includes saved-team validation, transaction rollback, role checks, stale review rejection and preservation of V1/V2 records.
- After a production build, `node scripts/check-bub-v2-tenant-http.mjs` tests real authentication and college/cohort isolation.
- After a production build, `node scripts/check-bub-v2-workspace-browser.mjs --phase2 --team-roster --roster-editor --session-lifecycle` tests the single roster editor, CC preparation, explicit name correction, MC navigation, Player names, protected opening, session deletion/replacement and responsive layouts with disposable data.
- Existing phase browser checks also prepare from saved teams.

These checks use synthetic databases; they do not rename or reset a live college's saved sessions.
