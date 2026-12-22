import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { build } from "esbuild";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { v2ForestFixture } from "./bub-v2-content-fixture.mjs";

const bundle = await build({ entryPoints: ["components/BubV2ForestPanel.js"], bundle: true, packages: "external", platform: "node", format: "cjs", write: false,
  alias: { "@": resolve(".") }, loader: { ".js": "jsx" }, jsx: "automatic" });
const module = { exports: {} };
new Function("require", "module", "exports", bundle.outputFiles[0].text)(createRequire(import.meta.url), module, module.exports);
const { BubV2ForestEditor: Editor, BubV2ForestPlayer: Player, BubV2ForestResponseEditor: Response, BubV2ForestStaff: Staff } = module.exports;
const render = (Component, props) => renderToStaticMarkup(React.createElement(Component, props));
const forest = { state: "DRAFT", packVersion: 1, draft: v2ForestFixture(), canConfigure: true, issues: [], timing: { state: "BREAK", breakStartAt: "2026-12-17T05:45:00Z", breakEndAt: "2026-12-17T05:55:00Z" },
  canParticipate: false, content: null, evidence: [], responses: [], discoveries: [], groups: [], releases: [] };

test("CC configures core prompts, a separate discussion guide and optional exploration without rewards", () => {
  const html = render(Editor, { forest });
  for (const text of ["Network research prompt", "Cache prompt", "Connection prompt", "Discussion guide", "Exploration cards", "Save Forest draft", "Approve Forest pack"])
    assert.ok(html.includes(text), text);
  assert.equal((html.match(/<textarea aria-label="(?:Network|Cache|Connect|Discussion)/g) || []).length, 0);
  assert.match(html,/Edit prompt/);assert.match(html,/Restore default/);
  for (const [initialItem, text] of [["cachePrompt", "Cache research prompt"], ["connectionPrompt", "Connect the Dots prompt"], ["discussionGuide", "Discussion and clarification guide"], ["exploration", "Exploration 1 text"]])
    assert.ok(render(Editor, { forest, initialItem }).includes(text), text);
  assert.doesNotMatch(html, /<select|<details|<summary/);
  const frozen = render(Editor, { forest: { ...forest, state: "RELEASED", canConfigure: false } });
  assert.doesNotMatch(frozen, /Save Forest draft|Approve Forest pack|Add optional exploration/);
  assert.match(frozen, /data-read-only="true"/);assert.doesNotMatch(frozen,/Edit prompt|Restore default/);
});

test("the protected break and late discovery waiting screens contain no compulsory activity controls", () => {
  const html = render(Player, { forest });
  assert.match(html, /protected ten-minute break/); assert.match(html, /No Forest response or exploration is required/);
  assert.doesNotMatch(html, /<textarea|<button|PRIVATE FOREST|DISCUSSION SECRET/);
  const late = render(Player, { forest: { ...forest, timing: { ...forest.timing, state: "DISCOVERY_ACTIVE" } } });
  assert.match(late, /ten minutes after discovery finishes/);
});

test("released learning uses accessible written responses and does not reveal withheld connection or discussion", () => {
  const html = render(Player, { forest: { ...forest, content: { ...v2ForestFixture(), connectionPrompt: null, discussionGuide: null }, canParticipate: true,
    discoveries: [{ itemId: "NETWORK" }] } });
  for (const text of ["speaking publicly is not required", "Network original response", "Submit Network original", "Explore Optional curiosity", "visits do not award seeds"])
    assert.ok(html.includes(text), text);
  assert.doesNotMatch(html, /PRIVATE CONNECTION|DISCUSSION SECRET|<select|<summary/);
});

test("supported revisions display alongside the immutable original and staff feedback", () => {
  const html = render(Response, { activity: "NETWORK", forest: { ...forest, content: v2ForestFixture(), canParticipate: true,
    responses: [{ activity: "NETWORK", draftVersion: 2, originalId: "original-1", originalText: "My independent original.", originalAt: "2026-12-17T06:00:00Z", latestRevisionId: "revision-1", latestRevisionText: "My supported revision.", latestRevisionAt: "2026-12-17T06:25:00Z" }],
    evidence: [{ id: "feedback-1", activity: "NETWORK", kind: "FEEDBACK", text: "A factual separate feedback note.", at: "2026-12-17T06:26:00Z" }] } });
  for (const text of ["My independent original.", "My supported revision.", "A factual separate feedback note.", "Network supported response", "will not replace your original"])
    assert.ok(html.includes(text), text);
});

test("MC group release controls show pending originals without exposing response drafts", () => {
  const scoped = { ...forest, groups: [{ id: "a", name: "Group A", releases: [], canRelease: { FOREST: true, CONNECTION: false, DISCUSSION: false }, missingOriginals: [{ userId: "g0", activity: "CONNECTION" }] }], responses: [{ userId: "g0", activity: "NETWORK", draft: "PRIVATE DRAFT" }] };
  const html = render(Staff, { forest: scoped, detail: { day: {}, people: [{ id: "g0", name: "Maya" }], enrollments: [{ userId: "g0", groupId: "a" }] } });
  assert.match(html, /Release Forest for Group A/); assert.match(html, /Maya \(Connect the Dots\)/);
  assert.doesNotMatch(html, /PRIVATE DRAFT|Feedback on Maya/);
});
