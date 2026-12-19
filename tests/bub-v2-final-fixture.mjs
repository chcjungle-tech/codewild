import { blankV2CompletionPolicy } from "../lib/bub-v2-completion-rules.js";
export function v2ApprovedPolicyFixture() {
  const policy = blankV2CompletionPolicy();
  policy.rubric = [6, 7, 7, 8, 6].map((max, i) => ({ id: `criterion-${i + 1}`, label: `Synthetic criterion ${i + 1}`, max }));
  for (const [key, amount, deadlineMinute] of [["checkin", 1, 5], ["sod", 4, 45], ["mission", 5, 45], ["discovery", 6, 150], ["eod", 4, 240]]) policy.trophies[key] = { enabled: true, amount, deadlineMinute };
  policy.seeds = { NETWORK: 3, CACHE: 3, CONNECTION: 4, DAILY: 5, OPTIONAL: 2 }; policy.optionalAnswersEnabled = true;
  policy.weeklyAllocation = { communication: 5, consistency: 5, cognition: 5 };
  return policy;
}
export function v2AssessmentFixture(policy = v2ApprovedPolicyFixture()) {
  return { aiScores: Object.fromEntries(policy.rubric.map(row => [row.id, row.max])), humanScores: Object.fromEntries(policy.rubric.map(row => [row.id, row.max - 1])), aiSource: "Synthetic external AI rubric evidence, independently reviewed by CC.", humanConfirmed: true, note: "PRIVATE CC ASSESSMENT: independent original-evidence assessment.", weeklyMarks: { communication: 4, consistency: null, cognition: 3 } };
}
