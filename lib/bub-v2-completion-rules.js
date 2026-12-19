import { v2ExactKeys, v2Text } from "./bub-v2-content-rules.js";
import { v2Require as need } from "./bub-v2-policy.js";

export const TROPHY_EVENTS = ["checkin", "sod", "mission", "discovery", "eod"];
export const SEED_EVENTS = ["NETWORK", "CACHE", "CONNECTION", "DAILY", "OPTIONAL"];
export const blankV2CompletionPolicy = () => ({ rubric: [1, 2, 3, 4, 5].map(i => ({ id: `criterion-${i}`, label: "", max: 0 })), trophies: Object.fromEntries(TROPHY_EVENTS.map(key => [key, { enabled: false, amount: 0, deadlineMinute: 240 }])), seeds: Object.fromEntries(SEED_EVENTS.map(key => [key, 0])), optionalAnswersEnabled: false, weeklyAllocation: { communication: 0, consistency: 0, cognition: 0 } });
export function normaliseV2CompletionPolicy(value) {
  v2ExactKeys(value, ["rubric", "trophies", "seeds", "optionalAnswersEnabled", "weeklyAllocation"]);
  need(Array.isArray(value.rubric) && value.rubric.length === 5, "Configure the five Version 2 baseline criteria.");
  const rubric = [1, 2, 3, 4, 5].map(i => { const row = value.rubric.find(item => item?.id === `criterion-${i}`); v2ExactKeys(row, ["id", "label", "max"]);
    need(Number.isSafeInteger(row.max) && row.max >= 0 && row.max <= 34, "Criterion maxima must be integers between 0 and 34."); return { id: row.id, label: v2Text(row.label, "Criterion label", 120), max: row.max }; });
  v2ExactKeys(value.trophies, TROPHY_EVENTS); v2ExactKeys(value.seeds, SEED_EVENTS);
  const trophies = Object.fromEntries(TROPHY_EVENTS.map(key => { const row = value.trophies[key]; v2ExactKeys(row, ["enabled", "amount", "deadlineMinute"]);
    need(typeof row.enabled === "boolean" && Number.isSafeInteger(row.amount) && row.amount >= 0 && row.amount <= 1000 && Number.isSafeInteger(row.deadlineMinute) && row.deadlineMinute >= 0 && row.deadlineMinute <= 240, "Configure explicit trophy amounts and class-minute deadlines."); return [key, { ...row }]; }));
  const seeds = Object.fromEntries(SEED_EVENTS.map(key => { const amount = value.seeds[key]; need(Number.isSafeInteger(amount) && amount >= 0 && amount <= 1000, "Seed amounts must be explicit nonnegative integers."); return [key, amount]; }));
  need(typeof value.optionalAnswersEnabled === "boolean", "Choose whether optional written exploration evidence is enabled.");
  v2ExactKeys(value.weeklyAllocation, ["communication", "consistency", "cognition"]);
  const weeklyAllocation = Object.fromEntries(Object.entries({ communication: 35, consistency: 35, cognition: 30 }).map(([key, max]) => { const amount = value.weeklyAllocation[key]; need(Number.isSafeInteger(amount) && amount >= 0 && amount <= max, "Configure Day 1 contributions within Communication 35, Consistency 35 and Cognition 30. Zero leaves that contribution unconfigured."); return [key, amount]; }));
  return { rubric, trophies, seeds, optionalAnswersEnabled: value.optionalAnswersEnabled, weeklyAllocation };
}
export function v2CompletionPolicyIssues(value) {
  const issues = [];
  if (value.rubric.some(row => !row.label || row.max < 1) || value.rubric.reduce((sum, row) => sum + row.max, 0) !== 34) issues.push("Approve five named criterion maxima totalling 34; do not inherit Version 1's /33 rubric.");
  if (TROPHY_EVENTS.some(key => value.trophies[key].enabled && value.trophies[key].amount === 0)) issues.push("Enabled trophy rules need an explicit positive award.");
  if (value.seeds.OPTIONAL > 0 && !value.optionalAnswersEnabled) issues.push("Enable written optional evidence before configuring optional mastery rewards.");
  return issues;
}
export function v2EodData(value, complete = false) {
  v2ExactKeys(value, ["progress", "learned", "uncertain", "nextStep"]);
  need(["COMPLETED", "PARTIAL", "NEED_HELP"].includes(value.progress), "Choose a truthful progress status.");
  return { progress: value.progress, learned: v2Text(value.learned, "What you learned", 2000, complete ? 1 : 0), uncertain: v2Text(value.uncertain, "Uncertainty", 2000), nextStep: v2Text(value.nextStep, "Next step", 2000, complete ? 1 : 0) };
}
export function v2AssessmentData(value, policy) {
  v2ExactKeys(value, ["aiScores", "humanScores", "aiSource", "humanConfirmed", "note", "weeklyMarks"]);
  need(value.humanConfirmed === true, "Confirm an independent human evidence review.");
  if (value.weeklyMarks) v2ExactKeys(value.weeklyMarks, ["communication", "consistency", "cognition"]);
  const scores = key => { v2ExactKeys(value[key], policy.rubric.map(row => row.id)); return Object.fromEntries(policy.rubric.map(row => { const score = value[key][row.id]; need(typeof score === "number" && Number.isFinite(score) && score >= 0 && score <= row.max, `Keep ${row.label} scores inside its approved maximum.`); return [row.id, score]; })); };
  const aiScores = scores("aiScores"), humanScores = scores("humanScores");
  const weeklyMarks = Object.fromEntries(Object.entries(policy.weeklyAllocation).map(([key, max]) => { const score = value.weeklyMarks?.[key] ?? null; need(score === null || typeof score === "number" && Number.isFinite(score) && max > 0 && score >= 0 && score <= max, "Weekly contribution marks need an approved allocation and evidenced score; keep unobserved values pending."); return [key, max > 0 ? score : null]; }));
  return { aiScores, humanScores, aiSource: v2Text(value.aiSource, "AI evidence source", 4000, 10), humanConfirmed: true, note: v2Text(value.note, "Private review note", 6000, 10), total: (Object.values(aiScores).reduce((a, b) => a + b, 0) + Object.values(humanScores).reduce((a, b) => a + b, 0)) / 2, max: 34, weeklyMarks, weeklyState: Object.entries(policy.weeklyAllocation).some(([key, max]) => max > 0 && weeklyMarks[key] !== null) ? "EVIDENCED_CONTRIBUTIONS" : "PENDING" };
}
