import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {build} from "esbuild";
import {createRequire} from "node:module";
import {resolve} from "node:path";
import {V2_DEFAULT_GAMER_CODE,V2_GAMER_RULES,v2GamerCodeItems} from "../lib/bub-v2-gamer-code.js";
import {blankV2Content} from "../lib/bub-v2-content-rules.js";
const bundle=await build({entryPoints:["components/BubV2GamerCode.js"],bundle:true,packages:"external",platform:"node",format:"cjs",write:false,alias:{"@":resolve(".")},loader:{".js":"jsx"},jsx:"automatic"});
const module={exports:{}};new Function("require","module","exports",bundle.outputFiles[0].text)(createRequire(import.meta.url),module,module.exports);
const render=(Component,props)=>renderToStaticMarkup(React.createElement(Component,props));
test("new V2 content contains the agreed eight simple rules, with an explicit empty legacy option",()=>{
  assert.equal(blankV2Content().handbook.gamerCode,V2_DEFAULT_GAMER_CODE);
  assert.equal(blankV2Content({gamerCode:""}).handbook.gamerCode,"");
  assert.deepEqual(v2GamerCodeItems(V2_DEFAULT_GAMER_CODE),V2_GAMER_RULES);assert.equal(V2_GAMER_RULES.length,8);
  const html=render(module.exports.default,{text:V2_DEFAULT_GAMER_CODE});assert.equal((html.match(/<li>/g)||[]).length,8);
});
test("existing plain text is displayed as saved, and never replaced with the default",()=>{
  const text="Our existing rules <keep these>\nA custom second line.";
  assert.equal(v2GamerCodeItems(text),null);
  const html=render(module.exports.default,{text});assert.match(html,/Our existing rules &lt;keep these&gt;/);assert.doesNotMatch(html,/Keep your password private/);
  assert.doesNotMatch(render(module.exports.default,{text:""}),/Keep your password private/);
  assert.equal(v2GamerCodeItems("5. Keep the original number\n10. Keep this number too"),null);
});
test("CC previews the rules before editing, and frozen/read-only views have no edit or restore controls",()=>{
  const Editor=module.exports.BubV2GamerCodeEditor,props={value:V2_DEFAULT_GAMER_CODE,editing:false};
  const preview=render(Editor,props);assert.match(preview,/Edit rules/);assert.match(preview,/Restore default/);assert.doesNotMatch(preview,/<textarea/);
  assert.match(render(Editor,{...props,editing:true}),/aria-label="Gamer Code of Conduct"/);
  const frozen=render(Editor,{...props,editing:true,readOnly:true});assert.doesNotMatch(frozen,/Edit rules|Restore default|<textarea/);
});
