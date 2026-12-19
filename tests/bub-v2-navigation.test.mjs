import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { build } from "esbuild";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { v2WorkspaceLinks, v2GlobalDayHref } from "../lib/bub-v2-navigation.js";

const bundle = await build({ entryPoints: ["components/BubV2Shell.js"], bundle: true, packages: "external", platform: "node", format: "cjs", write: false,
  alias: { "@": resolve(".") }, loader: { ".js": "jsx" }, jsx: "automatic" });
const module = { exports: {} };
new Function("require", "module", "exports", bundle.outputFiles[0].text)(createRequire(import.meta.url), module, module.exports);
const Shell = module.exports.default;
const workspace = { college: { id: "college-a", name: "College for test" }, cohort: { id: "alpha", name: "Alpha Cohort 2026" }, portal: { slug: "college-for-test", pathBased: true } };

test("MC and Player links retain college scope and have one active V2 entry", () => {
  for (const role of ["MISSION_COMMANDER", "GAMER", "CENTRE_COMMAND"]) {
    const links = v2WorkspaceLinks(role, workspace);
    assert.equal(links.filter(row => row.active).length, 1);
    assert.equal(links.at(-1).href, "/c/college-for-test/bub-v2/day1");
    assert.ok(links.every(row => row.href.startsWith("/c/college-for-test/")));
    assert.match(links[0].href, new RegExp(`/${role === "GAMER" ? "gamer" : role === "MISSION_COMMANDER" ? "commander" : "centre-command"}/dashboard$`));
  }
});
test("global CC links preserve selected college/cohort and the V2 query route", () => {
  const links = v2WorkspaceLinks("CENTRE_COMMAND", { globalCC: { collegeId: "college-a", cohortId: "beta" } });
  assert.ok(links.slice(0,-1).every(row => row.href.startsWith("/platform/colleges/college-a/workspace/beta/")));
  assert.equal(links.at(-1).href, "/bub-v2/day1?collegeId=college-a&cohortId=beta");
  assert.equal(v2GlobalDayHref("college-a", "alpha"), "/bub-v2/day1?collegeId=college-a&cohortId=alpha");
});
test("role shell uses familiar navigation and scope without V1 meters or game state", () => {
  for (const role of ["MISSION_COMMANDER", "GAMER", "CENTRE_COMMAND"]) {
    const html = renderToStaticMarkup(React.createElement(Shell, { user: { name: "Test learner", role }, workspace }, React.createElement("div", null, "V2 content")));
    assert.match(html, /College for test/); assert.match(html, /Alpha Cohort 2026/);
    assert.match(html, /aria-current="page"/); assert.match(html, /Open navigation/);
    assert.match(html, /Log out/); assert.match(html, /V2 content/);
    assert.doesNotMatch(html, /hp-pips|player-energy|<select|<details|<summary|Back to workspace/);
  }
});
