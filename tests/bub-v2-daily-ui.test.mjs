import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { build } from "esbuild";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { v2DailyFixture } from "./bub-v2-content-fixture.mjs";
import { blankV2DailyAnswers } from "../lib/bub-v2-daily-rules.js";

const bundle = await build({ entryPoints: ["components/BubV2DailyPanel.js"], bundle: true, packages: "external", platform: "node", format: "cjs", write: false,
  alias: { "@": resolve(".") }, loader: { ".js": "jsx" }, jsx: "automatic" });
const module = { exports: {} };
new Function("require", "module", "exports", bundle.outputFiles[0].text)(createRequire(import.meta.url), module, module.exports);
const { BubV2DailyEditor: Editor, BubV2DailyPlayer: Player, BubV2DailyAnswers: Answers, BubV2DailyStaff: Staff } = module.exports;
const render = (Component, props) => renderToStaticMarkup(React.createElement(Component, props));
const content = v2DailyFixture();
const daily = { state: "APPROVED", packVersion: 1, draft: content, canConfigure: true, issues: [], serverTime: "2026-12-17T06:55:00Z", mainGame: false, browserSession: null,
  canRequestSession: true, examples: [], questions: [], quiz: null, attempts: [], groups: [], sessions: [] };

test("CC configures two examples and five private answer-key sets with visible sections", () => {
  const html = render(Editor, { daily });
  for (const text of ["Worked example 1 walkthrough", "Worked example 2", "Question 5", "Save Daily Five draft"])
    assert.ok(html.includes(text), text);
  assert.doesNotMatch(html, /aria-label="Worked example 2 walkthrough"|aria-label="Daily Five question 5 prompt"/);
  for (let index = 0; index < 2; index++) assert.match(render(Editor, { daily, initialItem: `example-${index}` }), new RegExp(`aria-label="Worked example ${index + 1} walkthrough"`));
  for (let index = 0; index < 5; index++) {
    const question = render(Editor, { daily, initialItem: `question-${index}` });
    assert.ok(question.includes(`aria-label="Daily Five question ${index + 1} prompt"`));
    assert.ok(question.includes(`aria-label="Daily Five question ${index + 1} answer equivalents"`));
  }
  assert.doesNotMatch(html, /<select|<details|<summary/);
  const frozen = render(Editor, { daily: { ...daily, state: "RELEASED", canConfigure: false } });
  assert.doesNotMatch(frozen, /Save Daily Five draft|Approve Daily Five pack/); assert.match(frozen, /readOnly=""/i);
});

test("ordinary companion sessions read released questions without answer fields or start controls", () => {
  const html = render(Player, { daily: { ...daily, examples: [content.examples[0]], questions: content.questions.map(({ id, prompt }) => ({ id, prompt })), quiz: { releasedAt: daily.serverTime, deadline: "2026-12-17T07:10:00Z" } } });
  for (const text of ["Read-only companion", "Request main-game answer access", "UNSCORED DEMO 1", "QUIZ PRIVATE PROMPT 5", "screen size does not grant access"])
    assert.ok(html.includes(text), text);
  assert.doesNotMatch(html, /Daily Five answer 1|<textarea|Start Daily Five answers|PRIVATE_APPROVED_KEY/);
});

test("MC approval enables the explicit main-game start and a fixed shared countdown", () => {
  const html = render(Player, { daily: { ...daily, mainGame: true, canStart: true, browserSession: { code: "ABCD1234", state: "APPROVED" },
    quiz: { releasedAt: daily.serverTime, deadline: "2026-12-17T07:10:00Z" } } });
  assert.match(html, /Start Daily Five answers/); assert.match(html, /15:00/); assert.match(html, /does not restart the 15 minutes/);
  assert.doesNotMatch(html, /Request main-game answer access|PRIVATE_APPROVED_KEY/);
});

test("expired drafts are not submissions and submitted originals are read-only with separate provisional review", () => {
  const attempt = { userId: "g0", draftVersion: 1, answers: { ...blankV2DailyAnswers(), "daily-1": "Saved answer" } };
  const expired = render(Answers, { daily: { ...daily, questions: content.questions, canAnswer: false }, attempt, expired: true });
  assert.match(expired, /not a submitted or on-time attempt/); assert.match(expired, /readOnly=""/i);
  const submitted = render(Answers, { daily: { ...daily, questions: content.questions }, attempt: { ...attempt, submittedAt: daily.serverTime, submissionId: "original-submission",
    grading: { "daily-1": "MATCHED", "daily-2": "NEEDS_REVIEW", "daily-3": "UNANSWERED", "daily-4": "UNANSWERED", "daily-5": "UNANSWERED" } } });
  assert.match(submitted, /Original answers preserved/); assert.match(submitted, /Pending equivalent-answer review/); assert.match(submitted, /separate from final assessment and rewards/);
  assert.doesNotMatch(submitted, /Submit Daily Five|Save Daily Five answers/);
});

test("MC session controls match browser codes and expiry review does not pretend to submit answers", () => {
  const html = render(Staff, { daily: { ...daily, canGrant: true, canRevoke: true, canReview: true, sessions: [{ id: "session", userId: "g0", code: "ABCD1234", state: "REQUESTED" }],
    attempts: [{ userId: "g0", state: "EXPIRED", deadline: daily.serverTime, answers: blankV2DailyAnswers(), reviews: [] }] }, detail: { day: {}, people: [{ id: "g0", name: "Maya" }], enrollments: [{ userId: "g0" }] } });
  assert.match(html, /Enable main game for Maya ABCD1234/); assert.match(html, /Record expiry review for Maya/);
  assert.doesNotMatch(html, /tokenHash|dailySessionToken|<select|<summary/);
});
