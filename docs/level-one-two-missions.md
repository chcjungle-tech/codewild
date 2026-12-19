# Historical Level 1 claim-check format

The live Level 1 journey now contains one research mission for existing and new player profiles. The second card, prompts and completion gate have been removed, including when an older record still stores `claimCheckRequired: true`. New starts and retries do not reinstate that gate. Earlier claim-check answers remain in the saved history, and optional historical API requests still retain their validation and account boundaries.

The text below documents the retired two-mission format for interpreting earlier records; it is not the current completion contract. The [original scheduled baseline workflow](original-level-one-workflow.md) separately supplies reviewed four-genre setup, private assessment and staff release. Existing timer, result and reward records are preserved; an older pending research result can be rechecked through the existing shared-chat review action.

## Mission 2 completion checklist

The mission now shows its requirements before Start and beside the answer form:

It also displays the explicit Mission 2 question, the player's original research
question, and a complete fictional example with labelled Claim, Source link,
Verdict and Explanation. The example uses OWASP's authorization guidance to
challenge the idea that signing in grants access to all private student records.
It stays visible without a dropdown and never fills or replaces the player's answers.

1. Choose a specific claim from the submitted research, 20–600 characters.
2. Read an independent source and supply its HTTPS URL, up to 2,000 characters.
3. Choose Supported, Challenged or Still uncertain. All three are valid conclusions.
4. Explain the source, comparison and judgement in at least 20 words, up to 1,200 characters.
5. Complete the claim check and wait for its saved result.

Live character/word counts and a missing-requirements list use the same validation
rules as submission. Rejections display the actual reason in the mission and keep
the answers. Submission validates first, waits for an acknowledged draft save and
uses that save's version. Failed or duplicate submissions do not grant extra rewards.

Stars belong to Level 1 as a whole, covering both missions. Complete relevant,
readable research and the independent check for one star. Stronger research also
needs three player messages, three AI responses, a comparison and an HTTPS source
in the conversation. With both missions complete, that stronger research earns
three stars on time or two outside the saved deadline. Mission 2 shares the original
research timer. An independent-source URL alone does not replace the required
source link inside the research chat. The star guide now explicitly names both
submissions in its deadline requirement.

New research-mode Level 1 attempts have two concepts:

1. **Explore with AI.** Keep the existing genre/question reservation, acknowledgement, server timer and public-chat reading. Ask useful follow-up questions and compare evidence.
2. **Check one claim.** Select one claim from the research, read an independent HTTPS source, choose supported/challenged/uncertain, and explain the check in at least 20 words. All three verdicts are valid when explained; this is not a guessing quiz.

Mission 2 opens only after the system accepts readable, relevant research. The second check is bound to that research submission revision. Changing the research requires a new check. Independent source content is not automatically fetched or certified; the system validates a bounded source reference and written reasoning, and MC/CC retain result overrides.

`claimCheckRequired` versions the requirement. New research-mode records and new starts/replays enable it. Existing started attempts and completed results retain their original rules until replay; no live records are migrated or reset. Replay archives the check and its draft, clears them, and preserves the existing best-result/reward policy.

Both missions use the existing research timer. The final check affects the on-time star condition and elapsed time. New attempts earn their result and unlock Level 2 only after both missions; trophies remain 15/25/30 and XP remains 5× trophies. Drafts use a separate revision counter, own-account binding and authenticated APIs. Late claim checks remain editable while Day 1 is open, matching the existing Level 1 late-research policy; the on-time star requires both missions before the deadline. Retried completion cannot mint duplicate rewards or change the original completion time.

Kiko has an account-persisted claim-check tutorial step. The objective page and three-star guide describe both missions. The three-step genre/question/chat setup remains inside the first mission.

Verification uses isolated MongoDB fixtures for prerequisite locks, source validation, stale writes, account isolation, atomic awards, replay, research revision invalidation and Level 2 progression. UI checks cover restored notes, verdicts and existing Level 1 flows. Browser UAT uses a disposable local fixture, without resetting live players.
