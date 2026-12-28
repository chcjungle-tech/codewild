import { v2ExactKeys, v2Text } from "./bub-v2-content-rules.js";
import { v2Require as need } from "./bub-v2-policy.js";
import {V2_DEFAULT_FOREST_PROMPTS,V2_DEFAULT_DISCUSSION_GUIDE} from "./bub-v2-forest-defaults.js";

export const V2_FOREST_ACTIVITIES = ["NETWORK", "CACHE", "CONNECTION"];
export const blankV2Forest = ({prompts=V2_DEFAULT_FOREST_PROMPTS,discussionGuide=V2_DEFAULT_DISCUSSION_GUIDE}={}) => ({ networkPrompt: prompts.networkPrompt??"", cachePrompt: prompts.cachePrompt??"", connectionPrompt: prompts.connectionPrompt??"", discussionGuide, fruits: [] });
export function normaliseV2Forest(value) {
  v2ExactKeys(value, ["networkPrompt", "cachePrompt", "connectionPrompt", "discussionGuide", "fruits"]);
  need(Array.isArray(value.fruits) && value.fruits.length <= 6, "Use up to six optional exploration cards.");
  const content = Object.fromEntries(["networkPrompt", "cachePrompt", "connectionPrompt", "discussionGuide"].map(key => [key, v2Text(value[key], key, 6000)]));
  content.fruits = value.fruits.map(row => { v2ExactKeys(row, ["id", "title", "text"]);
    const id = v2Text(row.id, "Exploration card ID", 60, 1); need(/^fruit-[a-zA-Z0-9-]+$/.test(id), "Optional exploration IDs must begin with fruit-.");
    return { id, title: v2Text(row.title, "Exploration title", 120), text: v2Text(row.text, "Exploration text", 4000) };
  });
  need(new Set(content.fruits.map(row => row.id)).size === content.fruits.length, "Use unique optional exploration IDs.");
  return content;
}
export function v2ForestReadiness(content) {
  const issues = [];
  for (const [key, label] of [["networkPrompt", "Network prompt"], ["cachePrompt", "Cache prompt"], ["connectionPrompt", "Connection prompt"], ["discussionGuide", "Discussion guide"]])
    if (content[key].length < 20) issues.push(`Complete the ${label} (at least 20 characters).`);
  for (const row of content.fruits) if (row.title.length < 3 || row.text.length < 10) issues.push(`Complete or remove optional exploration ${row.id}.`);
  return issues;
}
export function v2ForestTiming(schedule, attempt, now, {timingDisabled=false}={}) {
  if (!schedule) return { state: "WAITING", canParticipate: false };
  if(timingDisabled)return {timingDisabled:true,state:'READY',canParticipate:true,breakStartAt:now.toISOString(),breakEndAt:now.toISOString(),forestAt:now.toISOString(),connectionAt:now.toISOString(),discussionAt:now.toISOString(),classEndAt:schedule.endAt};
  const start = +new Date(schedule.startAt), end = +new Date(schedule.endAt);
  const finish = attempt?.startedAt ? Math.min(+new Date(attempt.submittedAt || attempt.deadline), +new Date(attempt.deadline)) : start + 135 * 60000;
  const breakStart = Math.max(start + 135 * 60000, finish), breakEnd = breakStart + 10 * 60000;
  return { breakStartAt: new Date(breakStart).toISOString(), breakEndAt: new Date(breakEnd).toISOString(),
    forestAt: new Date(start + 145 * 60000).toISOString(), connectionAt: new Date(start + 165 * 60000).toISOString(), discussionAt: new Date(start + 170 * 60000).toISOString(),
    classEndAt: schedule.endAt, state: +now >= end ? "CLASS_ENDED" : +now < breakStart ? (attempt?.startedAt && +now >= start + 135 * 60000 ? "DISCOVERY_ACTIVE" : "BEFORE_BREAK") : +now < breakEnd ? "BREAK" : "READY",
    canParticipate: +now >= breakEnd && +now < end };
}
