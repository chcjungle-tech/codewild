import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { normaliseV2Content, v2ContentReadiness } from "../lib/bub-v2-content-rules.js";
import { normaliseV2Forest, v2ForestReadiness } from "../lib/bub-v2-forest-rules.js";
import { normaliseV2Daily, v2DailyReadiness } from "../lib/bub-v2-daily-rules.js";
import { normaliseV2CompletionPolicy, v2CompletionPolicyIssues } from "../lib/bub-v2-completion-rules.js";

test("the reviewable launch draft preserves four genres and is blocked from launch/marking until real CC decisions", async () => {
  const pack = JSON.parse(await readFile(new URL("../docs/vow-v2-day1-launch-pack.draft.json", import.meta.url), "utf8"));
  assert.equal(pack.review.status, "DRAFT_CC_REVIEW_REQUIRED");
  assert.equal(pack.day1.genres.length, 4); assert.equal(pack.day1.genres.flatMap(row => row.scenarios).length, 12);
  assert.deepEqual(pack.day1.genres.map(row => row.id), ["genre-1", "genre-2", "genre-3", "genre-4"]);
  assert.equal(v2ContentReadiness(normaliseV2Content(pack.day1)).length, 1, "only the batch-specific calendar is structurally incomplete; editorial approval is still required");
  assert.deepEqual(v2ForestReadiness(normaliseV2Forest(pack.forest)), []); assert.deepEqual(v2DailyReadiness(normaliseV2Daily(pack.daily)), []);
  assert.ok(v2CompletionPolicyIssues(normaliseV2CompletionPolicy(pack.completionPolicy)).length > 0);
  assert.ok(Object.values(pack.completionPolicy.trophies).every(row => row.enabled === false));
  assert.equal(pack.completionPolicy.optionalAnswersEnabled, false);
});
