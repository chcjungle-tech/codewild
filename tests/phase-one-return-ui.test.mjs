import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { build } from "esbuild";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

test("flight objectives keep Phase 1 selection and the college portal in the rendered link", async () => {
  const compiled = await build({
    stdin: { contents: 'export {default as ObjectivesLink} from "./components/ViewObjectivesLink.js"; export {CollegePortalContext} from "./components/WorkspaceLink.js";', resolveDir: resolve("."), loader: "jsx" },
    bundle: true, packages: "external", platform: "node", format: "cjs", write: false,
    alias: { "@": resolve(".") }, loader: { ".js": "jsx" }, jsx: "automatic",
    plugins: [{name:"router-for-render",setup(b){
      b.onResolve({filter:/^next\/navigation$/},()=>({path:"navigation",namespace:"router-test"}));
      b.onLoad({filter:/.*/,namespace:"router-test"},()=>({contents:'export const useRouter=()=>({push(){}});',loader:"js"}));
    }}],
  });
  const module = {exports:{}};
  new Function("require","module","exports",compiled.outputFiles[0].text)(createRequire(import.meta.url),module,module.exports);
  const {ObjectivesLink,CollegePortalContext}=module.exports;
  const html=renderToStaticMarkup(React.createElement(CollegePortalContext.Provider,
    {value:{pathBased:true,slug:"example-college"}},
    React.createElement(ObjectivesLink,{level:4,ownerId:"player"})));
  assert.match(html,/href="\/c\/example-college\/gamer\/objectives\?level=4&amp;phase=1"/);
  assert.match(html,/View objectives/);
});
