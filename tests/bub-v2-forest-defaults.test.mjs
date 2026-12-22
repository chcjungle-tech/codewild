import test from "node:test";
import assert from "node:assert/strict";
import {build} from "esbuild";
import React from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {createRequire} from "node:module";
import {resolve} from "node:path";
import {V2_DEFAULT_FOREST_PROMPTS,V2_DEFAULT_DISCUSSION_GUIDE,V2_DEFAULT_DISCUSSION_QUESTIONS} from "../lib/bub-v2-forest-defaults.js";
import {blankV2Forest} from "../lib/bub-v2-forest-rules.js";
const bundle=await build({entryPoints:["components/BubV2ForestPromptEditor.js"],bundle:true,packages:"external",platform:"node",format:"cjs",write:false,alias:{"@":resolve(".")},loader:{".js":"jsx"},jsx:"automatic"});
const module={exports:{}};new Function("require","module","exports",bundle.outputFiles[0].text)(createRequire(import.meta.url),module,module.exports);
const render=props=>renderToStaticMarkup(React.createElement(module.exports.default,props));
test("the three defaults use the agreed questions and leave examples to the player",()=>{
  const content=blankV2Forest();assert.equal(Object.keys(V2_DEFAULT_FOREST_PROMPTS).length,3);
  for(const [key,text]of Object.entries(V2_DEFAULT_FOREST_PROMPTS)){assert.equal(content[key],text);assert.ok(text.includes("What example can you find"));assert.ok(text.endsWith("?"));}
  assert.equal(content.discussionGuide,V2_DEFAULT_DISCUSSION_GUIDE);assert.deepEqual(content.fruits,[]);
  assert.equal(blankV2Forest({prompts:{}}).networkPrompt,"");
});

test("the discussion default contains simple questions and read-only guides have no editing controls",()=>{
  assert.equal(V2_DEFAULT_DISCUSSION_QUESTIONS.length,6);
  for(const question of V2_DEFAULT_DISCUSSION_QUESTIONS)assert.ok(question.endsWith("?"));
  assert.equal(blankV2Forest({discussionGuide:""}).discussionGuide,"");
  const props={promptKey:"discussionGuide",label:"Discussion and clarification guide",value:"Existing custom guide: keep these words.",readOnly:false};
  const html=render(props);assert.match(html,/Edit guide/);assert.match(html,/Restore default/);assert.match(html,/Existing custom guide/);assert.doesNotMatch(html,/What did you find|<textarea/);
  const frozen=render({...props,readOnly:true});assert.doesNotMatch(frozen,/Edit guide|Restore default|<textarea/);assert.match(frozen,/Existing custom guide/);
});
test("CC previews saved wording, can edit/restore, and cannot change released prompts",()=>{
  const props={promptKey:"networkPrompt",label:"Network research prompt",value:"Existing custom question <keep it>?",readOnly:false};
  const html=render(props);assert.match(html,/Existing custom question &lt;keep it&gt;\?/);assert.match(html,/Edit prompt/);assert.match(html,/Restore default/);assert.doesNotMatch(html,/<textarea|What is a computer network/);
  const frozen=render({...props,readOnly:true});assert.match(frozen,/Existing custom question/);assert.doesNotMatch(frozen,/Edit prompt|Restore default|<textarea/);
});
