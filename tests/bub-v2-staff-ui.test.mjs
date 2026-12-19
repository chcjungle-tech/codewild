import test from "node:test";
import assert from "node:assert/strict";
import { scopeV2StaffDetail, v2StaffReadiness, v2StaffInitialLearner } from "../lib/bub-v2-staff-ui.js";
import { build } from "esbuild";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

const fixture = {
  programme: { id: "run", name: "Staff classroom" },
  groups: [{ id: "a", name: "A" }, { id: "b", name: "B" }],
  enrollments: [{ userId: "one", groupId: "a" }, { userId: "two", groupId: "b" }],
  people: [], accounts: [], ledger: [],
  day: { learners: [{ userId: "one" }, { userId: "two" }], inductionIssues: [{ userId: "two" }] },
  discovery: { attempts: [{ userId: "one" }, { userId: "two" }] },
  forest: { groups: [{ id: "a" }, { id: "b" }], evidence: [{ userId: "two" }] },
  daily: { groups: [{ id: "a" }, { id: "b" }], sessions: [{ userId: "one" }, { userId: "two" }] },
  quest: { groups: [{ id: "a" }, { id: "b" }], entries: [{ groupId: "a" }, { groupId: "b" }] },
  completion: { groups: [{ id: "a" }, { id: "b" }], assessments: [{ userId: "one" }, { userId: "two" }] },
};

test("staff group and learner projections preserve the source and isolate displayed evidence", () => {
  const before = JSON.stringify(fixture), scoped = scopeV2StaffDetail(fixture, "a", "one");
  assert.deepEqual(scoped.enrollments, [{ userId: "one", groupId: "a" }]);
  assert.deepEqual(scoped.forest.groups, [{ id: "a" }]);
  assert.deepEqual(scoped.forest.evidence, []);
  assert.deepEqual(scoped.day.inductionIssues, []);
  assert.deepEqual(scoped.daily.sessions, [{ userId: "one" }]);
  assert.deepEqual(scoped.quest.entries, [{ groupId: "a" }]);
  assert.deepEqual(scoped.completion.assessments, [{ userId: "one" }]);
  assert.equal(JSON.stringify(fixture), before);
  assert.equal(scopeV2StaffDetail(fixture), fixture);
  assert.deepEqual(scopeV2StaffDetail(fixture, "missing").enrollments, []);
});

test("readiness distinguishes content release from explicit marks and payout approval", () => {
  const rows = v2StaffReadiness({ ...fixture, day: { state: "APPROVED", issues: [] } });
  assert.equal(rows.length, 4); assert.equal(rows[0].state, "APPROVED");
  assert.equal(rows[3].state, "UNCONFIGURED"); assert.match(rows[3].note, /not induction/);
});

test("MC initially selects a learner in the displayed group even when enrollment order differs", () => {
  const reordered = { ...fixture, groups: [fixture.groups[1],fixture.groups[0]] };
  assert.equal(v2StaffInitialLearner(reordered,false), "two");
  assert.equal(v2StaffInitialLearner(reordered,true), "one");
  assert.equal(v2StaffInitialLearner({ groups: [], enrollments: [] },false), "");
});

const bundle = await build({ entryPoints: ["components/BubV2StaffWorkspace.js"], bundle: true, packages: "external", platform: "node", format: "cjs", write: false, alias: { "@": resolve(".") }, loader: { ".js": "jsx" }, jsx: "automatic" });
const module = { exports: {} };
new Function("require", "module", "exports", bundle.outputFiles[0].text)(createRequire(import.meta.url), module, module.exports);
for (const role of ["CENTRE_COMMAND", "MISSION_COMMANDER"]) test(`${role} starts with overview instead of the full classroom stack`, () => {
  const html = renderToStaticMarkup(React.createElement(module.exports.default, { user: { role }, detail: fixture, list: [], onAction: async () => true }));
  assert.match(html, /Staff classroom|Day 1 workspace sections/);
  assert.doesNotMatch(html, /<textarea|<details|<summary|<select|bubv2-daily-editor|bubv2-content-editor/);
  assert.match(html, /Session and balance rules/);
  assert.ok(html.includes(role === "CENTRE_COMMAND" ? "Prepare your classroom day" : "Your classroom today"));
});
