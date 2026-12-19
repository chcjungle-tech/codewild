import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { build } from "esbuild";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { blankV2CompletionPolicy, v2CompletionPolicyIssues } from "../lib/bub-v2-completion-rules.js";
import { v2ApprovedPolicyFixture, v2AssessmentFixture } from "./bub-v2-final-fixture.mjs";

async function load(path) {
  const bundle = await build({ entryPoints: [path], bundle: true, packages: "external", platform: "node", format: "cjs", write: false, alias: { "@": resolve(".") }, loader: { ".js": "jsx" }, jsx: "automatic" });
  const module = { exports: {} }; new Function("require", "module", "exports", bundle.outputFiles[0].text)(createRequire(import.meta.url), module, module.exports); return module.exports;
}
const Quest = (await load("components/BubV2QuestPanel.js")).default;
const Policy = (await load("components/BubV2CompletionPolicy.js")).default;
const { default: Completion, BubV2EodForm: Eod, BubV2PrivateReview: Review } = await load("components/BubV2CompletionPanel.js");
const { useCommand } = await load("components/BubV2DiscoveryPanel.js");
const render = (Component, props) => renderToStaticMarkup(React.createElement(Component, props));
const user = { _id: "g0", role: "GAMER" };
const completion = { state: "OPEN", policy: blankV2CompletionPolicy(), policyState: "UNCONFIGURED", policyVersion: 0, canConfigure: true, canReview: true, policyIssues: v2CompletionPolicyIssues(blankV2CompletionPolicy()), eods: [], notes: [], optional: [], groups: [], assessments: [], assessmentHistory: [], mastery: [], canEod: true, day2Locked: true };
const detail = { programme: { id: "run" }, accounts: [], day: { schedule: { timeZone: "UTC" } }, people: [{ id: "g0", name: "Maya" }], enrollments: [{ userId: "g0" }], discovery: { attempts: [] }, forest: { evidence: [] }, daily: { attempts: [] }, completion };
const quest = { canHelp: true, canCompete: false, creditDebt: 75, groups: [], entries: [], publicQuestions: [], stake: 30, goodAward: 50 };

test("caller-owned financial intent IDs survive uncertain retries and local field changes", () => {
  const calls = []; let send;
  function Harness() { send = useCommand((action, body) => calls.push({ action, body })); return null; }
  render(Harness, {});
  send("quest-submit", { requestId: "same-financial-intent", text: "Original" });
  send("quest-submit", { requestId: "same-financial-intent", text: "Edited after an uncertain response" });
  assert.equal(calls[0].body.requestId, "same-financial-intent"); assert.equal(calls[1].body.requestId, calls[0].body.requestId);
  send("other", { text: "Stable generic command" }); send("other", { text: "Stable generic command" });
  assert.equal(calls[2].body.requestId, calls[3].body.requestId);
});

test("Question Quest explains the shared stake and debt while ordinary help remains accessible", () => {
  const html = render(Quest, { user, detail: { ...detail, quest } });
  for (const text of ["Ordinary help is free", "debits 30 group credits", "Good adds 50", "no award or refund", "no weekly slot limit", "Correction debt: 75", "Send free help question", "Your private questions and replies", "Free ordinary help remains available after class", "during working hours"]) assert.ok(html.includes(text), text);
  assert.doesNotMatch(html, /<select|<details|<summary|CodeWild/);
});

test("CC policy starts without marks or payout defaults and freezes historical rules after settlement", () => {
  const html = render(Policy, { completion });
  for (const text of ["Criterion 5 maximum", "Trophies", "Seeds and evidence", "Review rubric and reward policy", "Approve rubric and reward policy", "items need attention"]) assert.ok(html.includes(text), text);
  assert.doesNotMatch(html, /aria-label="eod trophy deadline"|aria-label="NETWORK seed amount"/);
  assert.ok(render(Policy, { completion, initialSection: "trophies" }).includes('aria-label="eod trophy deadline"'));
  assert.ok(render(Policy, { completion, initialSection: "seeds" }).includes('aria-label="NETWORK seed amount"'));
  assert.match(html, /Approve rubric and reward policy<\/button>/); assert.doesNotMatch(html, /<select|<details|<summary/);
  const frozen = render(Policy, { completion: { ...completion, canConfigure: false, policyFrozen: true, policyState: "APPROVED", policyVersion: 1, policy: v2ApprovedPolicyFixture(), policyIssues: [] } });
  assert.match(frozen, /Frozen for historical consistency/); assert.doesNotMatch(frozen, /Save rubric and reward draft|Approve rubric and reward policy/); assert.match(frozen, /readOnly=""/i);
});

test("EOD accepts truthful partial work, requires confirmation and preserves submitted receipts", () => {
  const html = render(Eod, { completion, zone: "UTC" });
  assert.match(html, /Partial progress/); assert.match(html, /including incomplete work/); assert.match(html, /disabled="">Submit truthful EOD/);
  const submitted = render(Eod, { completion: { ...completion, canEod: false, eods: [{ draftVersion: 2, submittedAt: "2026-12-17T07:25:00Z", data: { progress: "PARTIAL", learned: "I learned something", uncertain: "More practice", nextStep: "Review" } }] }, zone: "UTC" });
  assert.match(submitted, /original reflection preserved/); assert.doesNotMatch(submitted, /Submit truthful EOD|Save EOD draft/); assert.match(submitted, /readOnly=""/i);
});

test("Player and MC completion surfaces exclude private marks and keep Day 2 locked", () => {
  const privateCompletion = { ...completion, assessments: [{ userId: "g0", data: { total: 31.5, note: "SECRET_PRIVATE_MARKS" } }] };
  for (const role of ["GAMER", "MISSION_COMMANDER"]) {
    const html = render(Completion, { user: { ...user, role }, detail: { ...detail, completion: privateCompletion } });
    assert.doesNotMatch(html, /SECRET_PRIVATE_MARKS|31\.5|Private assessment|<select|<details|<summary/); assert.match(html, /Day 2 (?:stays |remains )?locked/);
  }
});

test("private CC assessment separates AI/human evidence and leaves missing weekly marks pending", () => {
  const policy = v2ApprovedPolicyFixture(), data = { ...v2AssessmentFixture(policy), total: 31.5, max: 34 };
  const html = render(Review, { detail, completion: { ...completion, policy, policyState: "APPROVED", policyVersion: 1, assessments: [{ userId: "g0", assessmentVersion: 1, state: "DRAFT", data }] } });
  for (const text of ["31.5/34", "AI 50% + human 50%", "Private AI evidence source", "Independent human baseline review", "Approve private assessment", "Reconcile approved rewards", "submitted evidence required"]) assert.ok(html.includes(text), text);
  assert.match(html, /name=""|Private consistency contribution/); assert.doesNotMatch(html, /<select|<details|<summary/);
});
