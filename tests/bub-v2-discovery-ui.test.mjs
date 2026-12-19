import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { build } from "esbuild";
import React from "react";
import { bank } from "../lib/research-bank.js";
import { renderToStaticMarkup } from "react-dom/server";

const bundle = await build({ entryPoints: ["components/BubV2DiscoveryPanel.js"], bundle: true, packages: "external", platform: "node", format: "cjs", write: false,
  alias: { "@": resolve(".") }, loader: { ".js": "jsx" }, jsx: "automatic" });
const module = { exports: {} };
new Function("require", "module", "exports", bundle.outputFiles[0].text)(createRequire(import.meta.url), module, module.exports);
const { BubV2DiscoveryPlayer: Player, BubV2DiscoveryEvidence: Evidence, BubV2DiscoveryStaff: Staff, v2DiscoveryClock } = module.exports;
const render = (Component, props) => renderToStaticMarkup(React.createElement(Component, props));
const discovery = { serverTime: "2026-12-17T04:15:00Z", opensAt: "2026-12-17T04:15:00Z", latestStartAt: "2026-12-17T06:00:00Z", inductionReady: true,
  attempts: [], support: [], maxChanges: 1, canChoose: true, canStart: true, canSupport: true, canReview: true };
const attempt = { userId: "g0", genreId: "genre-1", choiceVersion: 1, changesUsed: 0, contentVersion: 1, draftVersion: 0,
  draft: { conversationUrl: "", findings: "" }, state: "SELECTED" };

test("predefined discovery presents seven genres, then three questions before V2 acknowledgement",()=>{
  const preset={...discovery,discoverySource:"PREDEFINED_7",offeredGenres:bank.slice(0,7).map(({id,name})=>({id,name})),questionOptions:[],offerVersion:1};
  const offers=render(Player,{discovery:preset});
  for(const row of bank.slice(0,7))assert.ok(offers.includes(row.name));
  assert.match(offers,/Lock selected genre/);assert.doesNotMatch(offers,/change your genre once|Acknowledge discovery mission/);
  const selected={...attempt,genreId:bank[0].id,genreName:bank[0].name,scenario:null};
  const questions=render(Player,{discovery:{...preset,attempts:[selected],questionOptions:bank[0].questions}});
  for(const row of bank[0].questions)assert.ok(questions.includes(row.title));
  assert.equal((questions.match(/>Confirm /g)||[]).length,3);assert.doesNotMatch(questions,/Acknowledge discovery mission/);
  const confirmed=render(Player,{discovery:{...preset,attempts:[{...selected,choiceVersion:2,questionChosenAt:"2026-12-17T04:10:00Z",scenario:bank[0].questions[1]}]}});
  assert.match(confirmed,/Acknowledge discovery mission/);assert.match(confirmed,/timer begins only at Start/);
});

test("V2 discovery retains the V1 four shared genre buttons and explicit acknowledgement flow", () => {
  const html = render(Player, { discovery });
  for (const name of ["Automobiles", "Nature", "Economics", "Space", "Genres may be shared", "change your genre once"])
    assert.ok(html.includes(name), name);
  assert.doesNotMatch(html, /<select|<details|<summary|Travel|Gaming/);
  const chosen = render(Player, { discovery: { ...discovery, attempts: [attempt] } });
  assert.match(chosen, /Acknowledge discovery mission/); assert.match(chosen, /fresh, unpersonalised/);
  assert.doesNotMatch(chosen, /PRIVATE SCENARIO/);
  const waiting = render(Player, { discovery: { ...discovery, inductionReady: false } });
  assert.match(waiting, /timer has not started/); assert.doesNotMatch(waiting, /Choose your research world/);
});

test("discovery countdown rounds seconds correctly and never goes negative", () => {
  assert.equal(v2DiscoveryClock(5400000), "90:00"); assert.equal(v2DiscoveryClock(59999), "1:00");
  assert.equal(v2DiscoveryClock(1), "0:01"); assert.equal(v2DiscoveryClock(-1), "0:00");
});

test("the running Player sees only a pinned task, timer and labelled evidence controls", () => {
  const html = render(Player, { discovery: { ...discovery, attempts: [{ ...attempt, startedAt: discovery.opensAt, deadline: "2026-12-17T05:45:00Z",
    scenario: { title: "Pinned scenario", prompt: "Only this assigned scenario." } }] } });
  for (const text of ["Pinned scenario", "90:00", "Discovery conversation link", "Discovery individual findings", "Save discovery draft", "Submit discovery evidence"])
    assert.ok(html.includes(text), text);
  assert.doesNotMatch(html, /Choose your research world|<select|<details/);
});

test("expired drafts remain readable without enabled save or submission and submitted evidence is frozen", () => {
  const expired = render(Evidence, { attempt, expired: true });
  assert.match(expired, /not a submission or a zero score/); assert.match(expired, /readOnly=""/i);
  const submitted = render(Evidence, { attempt: { ...attempt, submittedAt: "2026-12-17T05:00:00Z", submissionId: "saved-submission", usability: "PENDING" } });
  assert.match(submitted, /original evidence is saved/); assert.match(submitted, /Pending CC review/);
  assert.doesNotMatch(submitted, /Submit discovery evidence|Save discovery draft/);
});

test("staff monitoring separates operational support from CC usability review", () => {
  const detail = { discovery: { ...discovery, attempts: [{ ...attempt, submittedAt: "2026-12-17T05:00:00Z", submissionId: "saved" }] },
    enrollments: [{ userId: "g0" }], people: [{ id: "g0", name: "Maya" }], day: { schedule: { timeZone: "Asia/Kolkata" } } };
  const cc = render(Staff, { detail }); assert.match(cc, /Review evidence for Maya/); assert.match(cc, /Record technical support for Maya/);
  const mc = render(Staff, { detail: { ...detail, discovery: { ...detail.discovery, canReview: false } } });
  assert.doesNotMatch(mc, /Review evidence for|Usability review note/);
  const readOnly = render(Staff, { detail: { ...detail, discovery: { ...detail.discovery, canReview: false, canSupport: false } } });
  assert.doesNotMatch(readOnly, /Record technical support for|Review evidence for/);
});

test("a private conversation gets a nonblocking note and stays pending after submission",()=>{
  const privateAttempt={...attempt,draft:{conversationUrl:"https://chatgpt.com/c/12345678-1234-1234-1234-123456789abc",findings:"Independent findings."}};
  const draft=render(Evidence,{attempt:privateAttempt});
  assert.match(draft,/Private ChatGPT link accepted/);
  assert.match(draft,/Submit discovery evidence/);
  assert.doesNotMatch(draft,/aria-invalid="true"/);
  const submitted=render(Evidence,{attempt:{...privateAttempt,submittedAt:"2026-12-17T05:00:00Z",submissionId:"private-receipt",usability:"PENDING"}});
  assert.match(submitted,/Private ChatGPT link saved/);assert.match(submitted,/Pending CC review/);
  assert.doesNotMatch(submitted,/Usable conversation|Submit discovery evidence/);
});
