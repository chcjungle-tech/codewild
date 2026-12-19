import { v2ExactKeys, v2Text } from "./bub-v2-content-rules.js";
import { v2Require as need } from "./bub-v2-policy.js";

export const V2_DAILY_DURATION = 15 * 60000;
export const V2_EXAMPLE_DURATION = 10 * 60000;
export const V2_DAILY_POLICY = "bub-v2-day1-daily-five-15m-v1";
export const blankV2Daily = () => ({ examples: [1, 2].map(i => ({ id: `example-${i}`, title: "", prompt: "", walkthrough: "" })), questions: [1, 2, 3, 4, 5].map(i => ({ id: `daily-${i}`, prompt: "", acceptedAnswers: [] })) });
export const blankV2DailyAnswers = () => Object.fromEntries([1, 2, 3, 4, 5].map(i => [`daily-${i}`, ""]));
export const normaliseDailyAnswer = value => value.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("en");
export function normaliseV2Daily(value) {
  v2ExactKeys(value, ["examples", "questions"]);
  need(Array.isArray(value.examples) && value.examples.length === 2 && Array.isArray(value.questions) && value.questions.length === 5, "Configure exactly two worked examples and five Daily Five questions.");
  const examples = [1, 2].map(i => {
    const row = value.examples.find(item => item?.id === `example-${i}`); v2ExactKeys(row, ["id", "title", "prompt", "walkthrough"]);
    return { id: row.id, title: v2Text(row.title, "Example title", 120), prompt: v2Text(row.prompt, "Example prompt", 4000), walkthrough: v2Text(row.walkthrough, "Example walkthrough", 6000) };
  });
  const questions = [1, 2, 3, 4, 5].map(i => {
    const row = value.questions.find(item => item?.id === `daily-${i}`); v2ExactKeys(row, ["id", "prompt", "acceptedAnswers"]);
    need(Array.isArray(row.acceptedAnswers) && row.acceptedAnswers.length <= 12, "Use up to 12 approved answer equivalents per question.");
    return { id: row.id, prompt: v2Text(row.prompt, "Daily Five prompt", 3000), acceptedAnswers: [...new Set(row.acceptedAnswers.map(answer => v2Text(answer, "Approved answer", 2000)).filter(Boolean))] };
  });
  return { examples, questions };
}
export function v2DailyReadiness(content) {
  const issues = [];
  for (const row of content.examples) if (row.title.length < 3 || row.prompt.length < 10 || row.walkthrough.length < 20) issues.push(`Complete ${row.id}: title, prompt and unscored walkthrough.`);
  for (const row of content.questions) {
    if (row.prompt.length < 10 || !row.acceptedAnswers.length) issues.push(`Complete ${row.id} and its approved answer equivalents.`);
    if (content.examples.some(example => normaliseDailyAnswer(example.prompt) === normaliseDailyAnswer(row.prompt))) issues.push(`Keep ${row.id} distinct from the unscored worked examples.`);
  }
  if (new Set(content.questions.map(row => normaliseDailyAnswer(row.prompt))).size < 5) issues.push("Use five distinct Daily Five prompts.");
  return issues;
}
export function v2DailyAnswers(value, submit = false) {
  const ids = Object.keys(blankV2DailyAnswers()); v2ExactKeys(value, ids);
  need(ids.every(id => Object.hasOwn(value, id)), "Supply all five answer fields; unanswered fields may be blank.");
  const answers = Object.fromEntries(ids.map(id => [id, v2Text(value[id], "Daily Five answer", 2000)]));
  if (submit) need(Object.values(answers).some(Boolean), "Attempt at least one question before submitting; blank drafts remain drafts.");
  return answers;
}
export function v2DailyGrade(content, answers) {
  return Object.fromEntries(content.questions.map(row => [row.id, !answers[row.id] ? "UNANSWERED" : row.acceptedAnswers.some(answer => normaliseDailyAnswer(answer) === normaliseDailyAnswer(answers[row.id])) ? "MATCHED" : "NEEDS_REVIEW"]));
}
