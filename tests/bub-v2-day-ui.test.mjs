import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { build } from "esbuild";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { v2ContentFixture } from "./bub-v2-content-fixture.mjs";
import { v2Schedule,blankV2Content } from "../lib/bub-v2-content-rules.js";

const bundle = await build({ entryPoints: ["components/BubV2DayPanel.js"], bundle: true, packages: "external", platform: "node", format: "cjs", write: false,
  alias: { "@": resolve(".") }, loader: { ".js": "jsx" }, jsx: "automatic" });
const module = { exports: {} };
new Function("require", "module", "exports", bundle.outputFiles[0].text)(createRequire(import.meta.url), module, module.exports);
const { default: Panel, BubV2ContentEditor: Editor, BubV2PlayerInduction: Player } = module.exports;
const render = (Component, props) => renderToStaticMarkup(React.createElement(Component, props));
const content = v2ContentFixture();
const day = { state: "APPROVED", contentVersion: 2, draft: content, schedule: v2Schedule(content), issues: [], history: [{ version: 2 }], learners: [],
  canOpen: true, canReleaseSod: false, canParticipate: false, handbook: null, sod: null };

test("CC content editor presents 12-scenario readiness and explicit section buttons", () => {
  const html = render(Editor, { day, onAction: async () => true });
  for (const text of ["12/12 scenarios complete", "Class schedule", "Handbook and SOD", "12 scenarios", "Save content draft", "Revision 2 approved"])
    assert.ok(html.includes(text), text);
  assert.doesNotMatch(html, /<select|<details|<summary/);
  assert.match(html, /aria-label="Classroom time zone"/);
  assert.match(html,/India — IST \(Asia\/Kolkata\)/);
  assert.match(html, /Choose date/);assert.match(html, /Choose time/);
});

test("new CC draft presents India as the searchable classroom time-zone default",()=>{
  const html=render(Editor,{day:{...day,state:"UNCONFIGURED",draft:blankV2Content(),contentVersion:0}});
  assert.match(html,/India — IST \(Asia\/Kolkata\)/);assert.match(html,/aria-haspopup="listbox"/);
  assert.doesNotMatch(html,/Use an IANA name/);
});

test("a saved non-India classroom zone is preserved in the editor",()=>{
  const draft=structuredClone(content);draft.schedule.timeZone="UTC";
  const html=render(Editor,{day:{...day,draft}});
  assert.match(html,/Coordinated Universal Time — UTC \(UTC\)/);
});

test("an opened day explains its schedule lock without offering editable dates or a save action", () => {
  const html=render(Editor,{day:{...day,state:"OPEN",canConfigure:true},onAction:async()=>true});
  assert.match(html,/Schedule and content are locked because MC has opened Day 1/);
  assert.match(html,/readOnly=""/i);assert.doesNotMatch(html,/Save content draft/);
  assert.match(html,/disabled="">Choose date/);assert.match(html,/disabled="">Choose time/);
  assert.match(html,/<button[^>]*aria-label="Classroom time zone"[^>]*disabled/);
});
test("CC can approve predefined discovery without completing custom scenarios",()=>{
  const draft=structuredClone(content);draft.discoverySource="PREDEFINED_7";
  for(const genre of draft.genres)for(const scenario of genre.scenarios){scenario.title="";scenario.prompt="";}
  const html=render(Editor,{day:{...day,state:"DRAFT",draft,issues:[]},onAction:async()=>true});
  assert.match(html,/Predefined bank · seven random genres per player/);
  assert.doesNotMatch(html,/0\/12 scenarios complete|items need attention/);
  assert.match(html,/selected discovery source/);assert.match(html,/Approve current content/);
});

test("MC controls are gated and do not expose CC scenarios or approval fields", () => {
  const html = render(Panel, { user: { role: "MISSION_COMMANDER" }, detail: { day, programme: { id: "run" }, enrollments: [], people: [] }, onAction: async () => true });
  assert.match(html, /Open Day 1/);
  assert.doesNotMatch(html, /PRIVATE SCENARIO|Research prompt|Approve current content|Save content draft/);
  const waiting = render(Panel, { user: { role: "MISSION_COMMANDER" }, detail: { day: { ...day, state: "DRAFT", canOpen: false }, programme: { id: "run" }, enrollments: [], people: [] } });
  assert.match(waiting, /disabled=""/);
});
test("Player waits before opening without penalties or unreleased content", () => {
  const html = render(Player, { day, onAction: async () => true });
  assert.match(html, /Waiting for Day 1 to open/);
  assert.match(html, /No penalty applies/);
  assert.doesNotMatch(html, /Synthetic Gamer Code|PRIVATE SCENARIO|type="checkbox"/);
});

test("MC can preview approved handbook and SOD; only staff receive support controls", () => {
  const open = { ...day, state: "OPEN", canManageIssues: true, briefing: { handbook: content.handbook, sod: content.sod }, inductionIssues: [
    { id: "issue-1", userId: "g0", status: "OPEN", reason: "Device connection problem recorded by staff.", openedAt: "2026-12-17T04:10:00Z" },
  ] };
  const detail = { day: open, programme: { id: "run" }, enrollments: [{ userId: "g0" }], people: [{ id: "g0", name: "Maya" }] };
  const html = render(Panel, { user: { role: "MISSION_COMMANDER" }, detail });
  for (const text of ["Approved MC briefing", "Approved SOD", "Record issue for Maya", "Resolve issue for Maya", "do not check anyone in"])
    assert.ok(html.includes(text), text);
  assert.doesNotMatch(html, /PRIVATE SCENARIO|<select|<details|<summary/);
  const readOnly = render(Panel, { user: { role: "MISSION_COMMANDER" }, detail: { ...detail, day: { ...open, canManageIssues: false } } });
  assert.doesNotMatch(readOnly, /Record issue for|Resolve issue for/);
  const player = render(Panel, { user: { role: "GAMER" }, detail: { ...detail, day: { ...open, learners: [], handbook: content.handbook } } });
  assert.doesNotMatch(player, /Induction support|Device connection|Approved MC briefing/);
});

test("CC read-only content uses labelled fields without save or approval controls", () => {
  const html = render(Editor, { day: { ...day, state: "DRAFT", canConfigure: false } });
  assert.match(html, /read-only access/);
  assert.match(html, /readOnly=""/i);
  assert.doesNotMatch(html, /Save content draft|Approve current content/);
});
test("Player receipts and released SOD remain readable with no extra check-in control", () => {
  const open = { ...day, state: "OPEN", canParticipate: true, handbook: content.handbook,
    sod: { id: "release", text: content.sod, at: "2026-12-17T04:06:00Z" },
    learners: [{ userId: "g0", contentVersion: 2, clockAt: "2026-12-17T03:32:00Z", handbookViewedAt: "2026-12-17T03:50:00Z", handbookAckAt: "2026-12-17T04:00:00Z", sodViewedAt: "2026-12-17T04:06:00Z", sodAckAt: "2026-12-17T04:06:01Z" }] };
  const html = render(Player, { day: open, onAction: async () => true });
  for (const text of ["Checked in", "Handbook acknowledged", "SOD acknowledged", "Synthetic SOD", "Gamer Code", "BUB Day 1"])
    assert.ok(html.includes(text), text);
  assert.doesNotMatch(html, /Check in to Day 1|PRIVATE SCENARIO|Research prompt/);
  assert.match(html, /Independent discovery below/);
});
