import test from "node:test";
import assert from "node:assert/strict";
import { blankV2Content, v2ContentReadiness } from "../lib/bub-v2-content-rules.js";
import { dayV2RequirementGroups, groupV2Requirements } from "../lib/bub-v2-requirement-ui.js";
import { v2ContentFixture } from "./bub-v2-content-fixture.mjs";

test("every missing Day 1 requirement has a section and edit destination", () => {
  const content={...blankV2Content(),discoverySource:"CUSTOM_12"}, groups=dayV2RequirementGroups(content);
  assert.equal(groups.length,6);
  assert.deepEqual(groups.flatMap(group=>group.items.map(item=>item.description)),v2ContentReadiness(content));
  assert.ok(groups.every(group=>group.items.every(item=>item.target?.section && item.target.field)));
  assert.equal(groups.find(group=>group.id==="genre-3").items[2].target.scenarioIndex,2);
  assert.equal(groups[0].items[0].target.field,"Class date");
});

test("checklist reflects trimmed local work and targets the remaining scenario prompt", () => {
  const content=v2ContentFixture();assert.deepEqual(dayV2RequirementGroups(content),[]);
  content.genres[1].scenarios[1].prompt="   ";
  const groups=dayV2RequirementGroups(content);
  assert.equal(groups.length,1);assert.equal(groups[0].title,"Nature");
  assert.deepEqual(groups[0].items[0].target,{section:"scenarios",genreId:"genre-2",scenarioIndex:1,field:"Scenario 2 prompt"});
  content.genres[1].scenarios[1].prompt="A completed and distinct research prompt for the learner.";
  assert.deepEqual(dayV2RequirementGroups(content),[]);
});

test("future requirement messages remain visible rather than silently disappearing", () => {
  assert.equal(groupV2Requirements(["New server requirement"],[])[0].items[0].description,"New server requirement");
});
