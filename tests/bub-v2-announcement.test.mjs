import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {build} from "esbuild";
import {createRequire} from "node:module";
import {resolve} from "node:path";
import {V2_DEFAULT_ANNOUNCEMENT} from "../lib/bub-v2-announcement.js";
import {blankV2Content,v2ContentReadiness} from "../lib/bub-v2-content-rules.js";
const bundle=await build({entryPoints:["components/BubV2AnnouncementEditor.js"],bundle:true,packages:"external",platform:"node",format:"cjs",write:false,alias:{"@":resolve(".")},loader:{".js":"jsx"},jsx:"automatic"});
const module={exports:{}};new Function("require","module","exports",bundle.outputFiles[0].text)(createRequire(import.meta.url),module,module.exports);
const render=props=>renderToStaticMarkup(React.createElement(module.exports.default,props));
test("new V2 content has a simple default announcement and can represent an empty legacy draft",()=>{
  assert.equal(blankV2Content().sod,V2_DEFAULT_ANNOUNCEMENT);
  assert.ok(!v2ContentReadiness(blankV2Content()).some(issue=>issue.includes("SOD announcement")));
  const legacy=blankV2Content({sod:""});assert.equal(legacy.sod,"");assert.ok(v2ContentReadiness(legacy).some(issue=>issue.includes("SOD announcement")));
});
test("CC previews the announcement and explicitly opens editing; saved wording is not replaced",()=>{
  const props={value:"Our existing announcement <keep it>.",editing:false};
  const html=render(props);assert.match(html,/Our existing announcement &lt;keep it&gt;/);assert.match(html,/Edit message/);assert.match(html,/Restore default/);assert.doesNotMatch(html,/<textarea|Welcome to VOW Day 1/);
  assert.match(render({...props,editing:true}),/aria-label="Approved SOD announcement"/);
  assert.doesNotMatch(render({...props,editing:true,readOnly:true}),/<textarea|Edit message|Restore default/);
});
