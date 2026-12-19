# VOW V2 Day 1 UI and UX enhancement plan

Date: 18 December 2026

Status: Phases 1-3 implemented locally. See [Phase 1 verification](version-2-day-1-ui-phase-1.md) and [CC/MC workspace implementation and verification](version-2-day-1-ui-staff-workspace.md). Player redesign (Phase 4) is deferred at the user’s request. Staff responsive acceptance is included now; the combined Phase 5 gate remains after the Player work. No real college database, account, content approval or class release was changed by the UI work.

Revision after Phase 1 review: prioritise the post-session page structure and consistent guidance across all roles, starting with CC preparation. The remaining phase order below supersedes the earlier Player-first sequence. CC and MC now use this section layout. Player remains on the existing gamer view.

## Outcome

Make Day 1 feel like part of the existing VOW application. CC should see what needs configuration or review, MC should see what to release and who needs attention, and Players should see what to do now. Each role should reach its current task without scrolling through unrelated forms and records.

Keep the VOW name, existing visual language, four genres, V1 behaviour and separate V2 accounts. Preserve all existing server permissions, releases, evidence, deadlines, approvals and financial rules. This is a presentation and navigation change, not a rewrite of the Day 1 rules.

## Findings before the staff workspace change

The review used the current components and CSS, the existing workspace shells, and saved browser-rehearsal screenshots. It did not involve a new live sign-in or a new classroom test.

- `BubV2Workspace` still renders the day, discovery, Forest, Daily Five, Quest and completion panels together after session creation. Journey information, group cards and transaction history then follow the operational forms. This is the main remaining cause of excessive page length.
- Phase 1 restored the normal workspace frame and reduced heading/summary sizes. That fixes visual continuity but does not solve the long stack of activity panels.
- The selected session is still repeated in a selection panel and a summary. The selection list should move out of the working view once a session is selected.
- Staff repeatedly scan learner cards across several activity panels. Releases, missing evidence, browser approval, feedback and marking are separated by long scroll distances.
- Many panels have equal visual weight. Pending and future activities compete with the task the user can actually perform.
- Shared `Panel`, `Badge`, button patterns and VOW theme tokens already exist. The problem is not a missing brand or a need for another component library.
- Routine guidance, readiness findings, approval explanations and operational status currently have inconsistent emphasis. Amber/yellow guidance competes with actual problems and approvals.

## Post-session experience: the priority change

After preparing or selecting a session, land on the role's Overview/My Day view. Show a compact session name, college/cohort, class window and operational status. Use a **Change session** button to open a dedicated selection dialog with named session choices. Do not keep a large session catalogue or duplicate welcome panel above every task.

Below that context, show explicit role-specific section buttons and **only the selected section's working content**. The full-day stack of forms must disappear. Changing a section must actually change the working view, rather than only jump to an anchor farther down the same long page.

For CC, the first view shows a compact readiness summary with separate entries for base Day 1 content, Forest, Daily Five and the rubric/reward policy. Each entry has its real state and an action such as Configure or Review. Selecting an entry opens that editor directly. Keep readiness for induction distinct from readiness for marking/payouts; do not add a new server gate.

Within Content, use explicit choices for Schedule, Handbook and SOD, Scenarios, Forest and Daily Five. For scenarios, select one of the four genres and one of its three scenarios; show that scenario's editor, not twelve long prompt forms. Keep completion counts and access to every scenario visible.

Large rosters and review lists need search/filtering and bounded pages. Selecting a learner opens that learner's detail view. Transaction history belongs in its own selected view, not beneath every activity. Preserve the current data scope and latest-200 ledger limit unless a separately tested pagination API is added.

Long handbook text or an active findings editor may still need normal scrolling. The goal is one readable page scroll for the selected task, not a fixed-height screen that squeezes forms or creates nested scroll boxes. Unrelated stages must not add to its length.

## One guidance and approval pattern

| Type | Presentation | What stays visible |
| --- | --- | --- |
| Routine instructions | A consistent labelled info button beside the relevant section title, such as **How approval works**. | The title, current state and main action. |
| Field help | A short neutral hint beside the field; longer explanation uses the same info control. | Required field labels, formats and concise constraints. |
| Actual missing prerequisite | A short warning beside the disabled action, with a link/button to the missing input. | For example, **2 scenarios incomplete** and **View missing scenarios**. |
| Validation or save failure | Inline field error and a concise actionable summary where needed. | The failure and what to correct. Do not hide it in an info button. |
| Saved / approved / frozen state | Consistent neutral or success status and revision information. | Saved version, whether approval is current and why editing is frozen. |
| Approval or spending consent | A clear review checkbox/confirmation and action in the active form's action area. | Required approval note and explicit approval or debit consent. |

Use the existing VOW colours and components. Reserve amber for genuine caution or a blocker needing attention, not general instructions. Use the existing success and error patterns consistently. Do not scatter yellow paragraphs throughout the page.

The info button must work by click, touch and keyboard, not hover alone or a browser `title` attribute. On desktop it opens a compact accessible popover/dialog. On narrow screens it opens a readable sheet/dialog with a close button. It must have an accessible name, associate with its explanation, support Escape, restore focus on close and keep long help text readable. Opening help must not change saved state or clear an editor.

Approval controls should occupy a consistent action area in the selected editor: saved revision/state, required confirmation/note and Approve. Routine explanation goes behind the info button. Real missing requirements remain beside Approve. Never hide a required acknowledgement, permission warning, credit charge or irreversible confirmation as optional help.

## Responsive layout contract

| Width | Layout |
| --- | --- |
| Desktop, approximately 1200px and wider | Existing VOW sidebar, compact session context, one row of section buttons where it fits, and one main working area. Use two form columns only when both remain readable. |
| Tablet, approximately 768-1199px | Existing responsive workspace navigation, wrapping section buttons and a single main editor column. Detail views replace the list or use the existing accessible dialog pattern. |
| Mobile, 320-767px | Existing navigation drawer, concise session context, section buttons arranged into compact rows, and full-width fields/actions. A task remains readable without horizontal page scrolling. |

- Do not replace section buttons with a dropdown, disclosure triangle or hidden accordion navigation.
- Avoid stacking several sticky headers and footers. Keep enough usable space for the active form, especially when the keyboard opens.
- Do not set an arbitrary fixed page height. Long content scrolls naturally within the active task.
- Show one clear primary action for the current task. Keep Save draft and secondary actions consistently placed and labelled.
- Check long session/learner names, real-length handbook text, approval notes and validation messages at every target width.
- Use readable body text and practical touch targets. Info controls must remain easy to activate on mobile.

## Proposed layout

Use the established role workspace frame, a compact Day 1 header and explicit section buttons. Keep college, cohort, session and operational state visible. Use the existing sidebar/header spacing, typography, surfaces, borders, buttons and form conventions appropriate to each role.

Do not make all three roles visually identical. CC should match the CMS college workspace; MC should match the staff workspace; Players should match the learner workspace. They share components and status language while retaining the context of the pages around them.

### Player

Proposed sections: **My Day / Discovery / Forest / Daily Five / Questions / EOD**.

- My Day opens with **Your next step**, a brief explanation and one primary action, such as Check in, Read handbook or Continue discovery.
- Show a compact progress strip. Mark future stages as waiting and make completed work/receipts available deliberately.
- Keep the active countdown beside the task it governs. Discovery uses the individual's actual deadline; Daily Five uses the group's fixed deadline. Show the protected break and the actual time the learner can continue.
- Show energy, shared available credits and debt compactly. Place detailed transactions and group membership behind explicit buttons or a dedicated secondary view.
- Put instructions above the input they explain. Keep save state and submission receipt close to the form.
- Clearly label Main game versus Read-only companion. Show exactly how to request approval and which browser code MC must match.
- Keep ordinary help easy to reach, including after closure. Distinguish its free action from a paid competition submission.

### MC

Proposed sections: **Today / Learners / Releases / Questions / Close day**.

- Today shows the selected group's current stage, next permitted release and a short list of learners needing attention.
- Use visible group buttons to change the group in view. Display the selected group consistently in the release controls and learner register.
- Releases presents the chronological release sequence with the next useful action. Explain unavailable actions with their actual reason: a future time, a missing original, an approval requirement or an unfinished prior stage.
- Use a compact learner register with statuses for induction, discovery, Forest originals, browser access, Daily Five and EOD. Open an individual learner's evidence/support view from the register.
- Put browser requests beside their learner, including the matching code and current approval. Keep transfers/revocations explicit.
- Questions separates private help from competition judging and public selection. Keep stake, award and correction state understandable.
- Close day distinguishes group closure from whole-day closure and missing work from completed work. Pending private marking must not appear as a closure error.

### CC

Proposed sections: **Overview / Content / Groups / Reviews / Rewards**.

- Overview shows separate readiness states for the base day, Forest pack, Daily Five pack and rubric/reward policy. Link each missing item to its editor.
- Do not invent a new backend gate: an unconfigured marking policy must not be presented as blocking induction if the existing server allows induction to open.
- Content separates the handbook/SOD, four-genre scenario bank, Forest and Daily Five editors. Edit one pack at a time.
- Keep each pack's revision, saved/unsaved state, approval and freeze state beside its controls. Approval notes and review confirmations remain explicit.
- Groups contains preparation, roster review and MC assignment, rather than repeating group cards below every content form.
- Reviews provides a learner queue, conversation-usability review and private assessment. Keep the private rubric and notes restricted to CC.
- Rewards contains policy configuration, mastery review and deliberate settlement. Clearly distinguish pending rewards, paid rewards and corrections.

## Shared interaction rules

- Use explicit buttons, tabs and visible sections. No dropdown section navigation or native disclosure triangles.
- Use text and icons as well as colour for Waiting, Ready, In progress, Submitted, Expired, Needs review and Closed.
- Explain a disabled action near the control; do not make the user infer the reason from a distant panel.
- Preserve local unsaved drafts while moving between sections. Do not silently autosave, discard text or force navigation when polling updates the current stage.
- On a deliberate session/college switch, handle dirty drafts explicitly and clear previous-scope private data. Access revocation still removes private content promptly.
- Put validation errors beside fields and retain a useful summary when necessary. Keep saving, saved, failed and submitted states distinct.
- Use accessible buttons/tabs, clear focus order, announced messages, readable text and touch targets. On narrow screens, wrap section buttons into usable rows rather than introducing a dropdown or horizontal page overflow.
- Keep the exact scope of transaction history honest. The current latest-200 projection must not be labelled as the complete ledger.
- Keep drafts above the active panel, keyed by session and editor, so rendering only one section does not discard text. Alternatively use an equally explicit draft-preservation design. Do not store private assessment/evidence drafts in browser local storage merely to make tab switching easier.
- Keep the selected section when polling refreshes server state. Do not switch the user to a new stage while they are reading or typing. Show the new availability and let the user choose to continue.
- If URLs record a selected section/session, preserve the authenticated college/cohort context and recheck access. A URL can select a view, never approve content or unlock an activity.

## Implementation phases and acceptance

| Phase | Work | Complete when |
| --- | --- | --- |
| 1. Shared frame and visual consistency | Match CC to CMS and MC/Player to their workspace; compact the heading, scope and balances; consolidate V2 styling around existing tokens and components. | Existing V2 entry URLs, college-path URLs, global CC scope and return navigation work. There is one header/navigation frame, no duplicate sidebar and no V1 balance shown as V2 energy. |
| 2. Post-session workspace, info controls and CC preparation | Replace the full-day stack with one selected section; add the compact session context and Change session dialog; implement the common info/status/approval pattern; organise CC Overview, Content, Groups, Reviews and Rewards. | Immediately after session creation, CC sees a compact readiness overview. Opening one editor does not render the other activity forms. Guidance is available through consistent accessible info buttons. Required approvals/blockers stay visible. Drafts survive section changes, and the new views work at desktop, tablet and mobile widths. |
| 3. MC classroom operations | Add the Today view, selected-group releases, learner register, browser request handling and clear blocker explanations. | MC can find a missing original, identify the affected learner, release the next permitted stage and close groups without searching the entire page. |
| 4. Player journey | Use the shared section layout for My Day, Discovery, Forest, Daily Five, Questions and EOD; lead with the learner's current task and improve timing/save/receipt feedback. | A learner sees what to do next without scrolling through the entire day. Completed work remains accessible. Section changes do not lose unsaved text, reset timers or turn a companion into a main-game session. |
| 5. Responsive polish and acceptance | Refine spacing, mobile navigation, focus, errors, loading/conflict states and before/after screenshots; update the quick testing guide. | CC, MC and Player pass their full workflows and relevant regressions on desktop, tablet and 390px/320px mobile layouts. No horizontal page overflow, hidden submit action, inaccessible tab or client runtime error remains. |

Run relevant unit/component and integration checks in each phase. Phase 5 is the final combined acceptance gate, not the first time testing occurs. Complete one phase before starting the next so each change is small enough to inspect and regressions can be traced.

Responsiveness and accessible info behaviour are acceptance requirements in Phases 2-4, not work deferred entirely to Phase 5.

## Engineering boundaries

- Begin with `components/BubV2Workspace.js` and its role composition, followed by the relevant V2 activity panels and `app/bub-v2/day1/workspace.css`.
- Reuse the presentation of `WorkspaceShell`, CMS and staff/Player navigation carefully. Do not mount a second V1 game state/polling system merely to obtain its header, or inherit V1 balances/actions into V2.
- Retain current authenticated global-CC and college-portal routing. Section navigation must preserve scope and must not grant permission by URL or selected tab.
- Keep existing V2 service commands and database models as the default. Introduce an API change only if a specific view needs it and test its role/scope projection. No migration or reset is planned.
- Prefer existing shared components. Any necessary addition should be scoped so it does not restyle or alter existing V1 pages.
- Read the installed Next.js guides before implementing route/layout changes, as required by `AGENTS.md`.

## Verification

1. Component tests: only the active working section is exposed; role sections, current task, waiting/disabled reasons, saved/unsaved/conflict states, keyboard navigation and draft retention across section changes. Info buttons open/close accessibly without hiding errors or removing required confirmations.
2. API/database regression: permissions and privacy, pinned scenarios, individual versus group deadlines, protected breaks, main-game approval, immutable evidence, idempotent credits/rewards and audit rollback.
3. Browser tests: CC preparation and approvals; MC group-specific opening/releases; Player check-in through EOD; companion denial/transfer; after-class free help; CC private review and reward correction.
4. Visual checks: compare with existing VOW pages; capture empty, prepared, open, active, pending-review and closed states for each role. Check mobile forms with long content and error messages. Specifically inspect the immediate post-session screen, open info dialog, missing-requirement warning and approval action area at 1440px, 1024px, 768px, 390px and 320px.
5. Preservation: verify V1 tests and V1 records/balances around V2-only actions. Do not alter assertions merely because the new navigation initially hides a section; update the harness to navigate to it and retain the underlying behavioural assertions.

Use disposable fixtures for automated tests. Do not reset `college-for-test`, open a new day or change its approved content just to obtain design screenshots. An actual manual rehearsal there can follow the user's chosen session and schedule separately.

## First deliverable

CC and MC now use compact post-session views, selected-task workspaces and shared info controls. Their content editors, learner reviews, releases and reward tools are available through explicit buttons. The remaining role redesign is Player, which the user asked to defer. See the staff implementation report for navigation and verification evidence.
