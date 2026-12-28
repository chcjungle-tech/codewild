import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { build } from "esbuild";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { suggestedV2Groups, moveV2Learner, v2PreparationProblems, BUB_V2_TIMELINE, isBubV2PortraitPage } from "../lib/bub-v2-ui.js";
import { collegePortalTarget, collegePortalHref } from "../lib/college-portal-path.js";

const bundle = await build({ entryPoints: ["components/BubV2Workspace.js"], bundle: true, packages: "external", platform: "node", format: "cjs", write: false,
  alias: { "@": resolve(".") }, loader: { ".js": "jsx" }, jsx: "automatic" });
const module = { exports: {} };
new Function("require", "module", "exports", bundle.outputFiles[0].text)(createRequire(import.meta.url), module, module.exports);
const { BubV2WorkspaceView, BubV2PreparationForm } = module.exports;
const html = (Component, props) => renderToStaticMarkup(React.createElement(Component, props));
const learners = Array.from({ length: 25 }, (_, index) => ({ id: `learner-${index}`, name: `Gamer ${index + 1}` }));
const commanders = [{ id: "mc", name: "Maya" }];

test("25 learners form five groups; moving a learner never duplicates or overfills a group", () => {
  const groups = suggestedV2Groups(learners);
  assert.equal(groups.length, 5);
  assert.equal(new Set(groups.flatMap(group => group.members)).size, 25);
  assert.equal(moveV2Learner(groups, "learner-0", "group-2"), groups);
  const withEmpty = [...groups, { id: "group-6", name: "Group 6", members: [], commanderId: "mc" }];
  const moved = moveV2Learner(withEmpty, "learner-0", "group-6");
  assert.equal(moved[0].members.length, 4);
  assert.deepEqual(moved[5].members, ["learner-0"]);
  assert.equal(new Set(moved.flatMap(group => group.members)).size, 25);
  assert.equal(moveV2Learner(moved, "learner-0", "missing"), moved);
});

test("preparation validation catches missing MC, incomplete membership and empty groups", () => {
  const body = { name: "Day One", reason: "Reviewed accounts and groups.", groups: suggestedV2Groups(learners) };
  assert.match(v2PreparationProblems(body, learners, commanders).join(" "), /Assign an MC/);
  body.groups = body.groups.map(group => ({ ...group, commanderId: "mc" }));
  assert.deepEqual(v2PreparationProblems(body, learners, commanders), []);
  body.groups[0].members[0] = "learner-6";
  assert.match(v2PreparationProblems(body, learners, commanders).join(" "), /exactly one/);
  assert.match(v2PreparationProblems({ ...body, groups: [] }, [], []).join(" "), /active learners/);
});

const detail = {
  programme: { id: "saved-run", name: "December Day 1" },
  people: [{ id: "g0", name: "Aarav", role: "GAMER" }, { id: "g1", name: "Diya", role: "GAMER" }, { id: "mc", name: "Maya", role: "MISSION_COMMANDER" }],
  groups: [{ id: "group-a", name: "Forest Crew", members: ["g0", "g1"], commanderId: "mc" }],
  enrollments: [{ userId: "g0" }],
  accounts: [{ id: "energy", asset: "ENERGY", subjectType: "LEARNER", subjectId: "g0", balance: 5 }, { id: "credits", asset: "QUESTION_CREDITS", subjectType: "GROUP", subjectId: "group-a", balance: 500 }],
  ledger: [{ id: "receipt-energy", accountId: "energy", asset: "ENERGY", amount: 5 }, { id: "receipt-credits", accountId: "credits", asset: "QUESTION_CREDITS", amount: 500 }],
};
test("Player enters the V2 expedition with Week/Day navigation and separately owned balances", () => {
  const rendered = html(BubV2WorkspaceView, { user: { _id: "g0", name: "Aarav", role: "GAMER" }, detail,
    list: [{ id: "saved-run", name: "December Day 1" }] });
  for (const phrase of ["Your energy", "Your group credits", "Find your own path", "Meet your group", "Waiting for MC", "Voyage of Wilderness", "Play", "500"])
    assert.ok(rendered.includes(phrase), phrase);
  assert.doesNotMatch(rendered, /<details|<summary|<select|Prepare a new session|accountId|saved-run/);
  assert.match(rendered,/data-scene="journey"/);
  assert.doesNotMatch(rendered,/helicopter-right|aerial-clouds|BOARDING PASS|Your flight path/);
  for(const label of ["Show Expedition","Show Week 1","Show Day 1","Enter full screen"])assert.ok(rendered.includes(`aria-label="${label}"`));
  assert.equal(BUB_V2_TIMELINE.length, 7);
  assert.equal(BUB_V2_TIMELINE.at(-1)[0], "230-240");
});
test("CC preparation and MC waiting screens do not expose Player-only assumptions", () => {
  const cc = html(BubV2WorkspaceView, { user: { name: "CC", role: "CENTRE_COMMAND" }, canPrepare: true });
  assert.match(cc, /Prepare a new session/);
  const mc = html(BubV2WorkspaceView, { user: { name: "MC", role: "MISSION_COMMANDER" }, detail });
  assert.match(mc, /Learners in your view/);
  assert.doesNotMatch(mc, /Prepare a new session|Your energy/);
  assert.doesNotMatch(mc,/Delete session/);
  const selectedCC=html(BubV2WorkspaceView,{user:{name:"CC",role:"CENTRE_COMMAND"},detail,canPrepare:true});
  assert.match(selectedCC,/Delete session/);
  const readOnlyCC=html(BubV2WorkspaceView,{user:{name:"CC",role:"CENTRE_COMMAND"},detail,canPrepare:false});
  assert.doesNotMatch(readOnlyCC,/Delete session/);
  const empty = html(BubV2WorkspaceView, { user: { name: "Gamer", role: "GAMER" }, error: "Access unavailable" });
  assert.match(empty, /VOW title screen/);
  assert.doesNotMatch(empty, /Your Week 1 expedition|vpp-select-session/);
  assert.match(empty, /role="alert"/);
  const paused = html(BubV2WorkspaceView, { user: { name: "Gamer", role: "GAMER" }, detail, fresh: false });
  assert.match(paused, /class="live-private-region" hidden/);
});

test("CC can find deletion beside each session before opening it; other roles and read-only CC cannot",()=>{
  const list=[{id:"unused-a",name:"Unused morning session"},{id:"unused-b",name:"Unused afternoon session"}];
  const rendered=html(BubV2WorkspaceView,{user:{name:"CC",role:"CENTRE_COMMAND"},list,canPrepare:true});
  assert.equal((rendered.match(/class="bubv2-session-card"/g)||[]).length,2);
  for(const run of list)assert.ok(rendered.includes(`aria-label="Delete session: ${run.name}"`));
  assert.match(rendered,/Delete session beside/);
  assert.doesNotMatch(rendered,/Confirm deletion/);
  for(const props of [{role:"CENTRE_COMMAND",canPrepare:false},{role:"MISSION_COMMANDER",canPrepare:false},{role:"GAMER",canPrepare:false}]){
    const restricted=html(BubV2WorkspaceView,{user:{name:"User",role:props.role},list,canPrepare:props.canPrepare});
    assert.doesNotMatch(restricted,/Delete session/);
  }
});
test("CC form uses named choices and labelled fields without dropdown/disclosure controls", () => {
  const rendered = html(BubV2PreparationForm, { options: { learners, commanders, groups:suggestedV2Groups(learners).map(g=>({...g,commanderId:"mc",name:`Saved ${g.name}`})), rosterRevision:"a".repeat(64),problems:[] }, onSubmit: async () => {}, onCancel: () => {} });
  assert.match(rendered, /25 learners in 5 groups/);
  assert.match(rendered, /Maya/);
  assert.match(rendered, /Session name/);
  assert.match(rendered, /Preparation note/);
  assert.match(rendered, /Saved Group 1/);
  assert.match(rendered, /Refresh teams/);
  assert.match(rendered, /Manage teams and MCs/);
  assert.doesNotMatch(rendered, /Add a group|Move to|Remove empty group/);
  assert.doesNotMatch(rendered, /<select|<details|<summary|password|policyVersion/);
});
test("CC sees actionable roster problems and cannot prepare incomplete saved teams",()=>{
  const rendered=html(BubV2PreparationForm,{options:{learners,commanders,groups:[],problems:["Aarav: assign an existing team in Manage teams."],rosterRevision:"a".repeat(64)},onSubmit:async()=>{}});
  assert.match(rendered,/role="alert"/);assert.match(rendered,/Aarav: assign/);
  assert.match(rendered,/<button[^>]+type="submit"[^>]+disabled/);
  assert.doesNotMatch(rendered,/<select|<details|<summary|Add a group/);
});

test("new Version 2 page keeps existing college portal routes and traversal guards", () => {
  assert.equal(collegePortalTarget("/bub-v2/day1"), true);
  assert.equal(collegePortalHref("/bub-v2/day1", { slug: "alpha", pathBased: true }), "/c/alpha/bub-v2/day1");
  for (const path of ["/bub-v2/day1/../secrets", "/bub-v2/other", "/bub-v2/day1/%2e%2e", "//outside.invalid/bub-v2/day1"])
    assert.equal(collegePortalTarget(path), false);
  assert.equal(collegePortalTarget("/gamer/dashboard"), true);
  assert.equal(isBubV2PortraitPage("/bub-v2/day1"), true);
  assert.equal(isBubV2PortraitPage("/c/alpha/bub-v2/day1"), true);
  for (const path of ["/gamer/dashboard", "/gamer/week-one-games", "/bub-v2/day1-other", "/centre-command/setup"])
    assert.equal(isBubV2PortraitPage(path), false);
});
