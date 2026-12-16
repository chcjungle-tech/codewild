import { claimCheckAnswers } from "./first-discovery-check.js";

// Submit the validated snapshot only after the latest draft is acknowledged.
// Let the caller display the server's exact rejection without replacing notes.
export async function submitClaimCheck({ answers, work, act, ownerId, researchRevisionId }) {
  const snapshot = claimCheckAnswers(answers, true);
  await work.flush(undefined, { force: true });
  const result = await act("day1/claim-check-submit", {
    ownerId, researchRevisionId, answers: snapshot, draftVersion: work.getVersion(),
  }, "Your claim check and Level 1 result are saved.", { throwOnError: true });
  if (!result) throw Error("Your check was not confirmed. Your notes are kept here; retry.");
  return result;
}
