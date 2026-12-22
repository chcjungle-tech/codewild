import test from "node:test";
import assert from "node:assert/strict";
import {build} from "esbuild";
import {createRequire} from "node:module";
import React from "react";
import {renderToStaticMarkup} from "react-dom/server";

const bundle=await build({entryPoints:["components/BubV2Toast.js"],bundle:true,packages:"external",platform:"node",format:"cjs",write:false,loader:{".js":"jsx"},jsx:"automatic"});
const loaded={exports:{}};
new Function("require","module","exports",bundle.outputFiles[0].text)(createRequire(import.meta.url),loaded,loaded.exports);
const markup=notice=>renderToStaticMarkup(React.createElement(loaded.exports.BubV2ToastView,{notice}));

test("successful save notifications are polite, named and dismissible",()=>{
  const html=markup({id:1,type:"success",message:"Content draft saved."});
  assert.match(html,/role="status"/);assert.match(html,/aria-live="polite"/);
  assert.match(html,/Content draft saved\./);assert.match(html,/Dismiss notification/);
  assert.match(html,/data-notification-id="1"/);assert.doesNotMatch(html,/autofocus/i);
});
test("failed saves announce an error and safely render server messages",()=>{
  const html=markup({id:2,type:"error",message:"Could not save <script>alert(1)</script>"});
  assert.match(html,/role="alert"/);assert.match(html,/aria-live="assertive"/);
  assert.match(html,/Action failed/);assert.doesNotMatch(html,/<script>/);
  assert.match(html,/&lt;script&gt;/);
});
test("confirmed saves with a refresh problem show a warning instead of claiming a failed write",()=>{
  const html=markup({id:3,type:"warning",message:"Saved successfully, but the latest view could not refresh."});
  assert.match(html,/bubv2-toast warning/);assert.match(html,/Please check/);
  assert.match(html,/Saved successfully/);assert.doesNotMatch(html,/Action failed/);
});
