import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { resolve } from "node:path";
import { createRequire } from "node:module";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { buildAcademyMap } from "../lib/academy-map.js";

test("the actual sidebar Field Guide route renders ten current level guides rather than optional old encounters",async()=>{
  const result=await build({stdin:{contents:`import React from 'react'; import WorkspaceScreen from './components/WorkspaceScreen.js'; import {WorkspaceContext} from './components/WorkspaceContext.js'; export default function Route({data}) { return <WorkspaceContext.Provider value={{data,user:data.user}}><WorkspaceScreen screen="before-you-board" /></WorkspaceContext.Provider>; }`,resolveDir:resolve('.'),loader:"jsx"},bundle:true,packages:"external",platform:"node",format:"cjs",write:false,alias:{"@":resolve('.')},loader:{".js":"jsx"},jsx:"automatic"});
  const module={exports:{}},require=createRequire(import.meta.url);
  new Function("require","module","exports",result.outputFiles[0].text)(id=>id==="next/navigation"?{...require(id),useRouter:()=>({push:()=>{throw Error("Opening the guide must not navigate or start a level");}})}:require(id),module,module.exports);
  const user={_id:"player",role:"GAMER",teamId:"team"};
  const data={user,story:{flight:false},teams:[],academyMap:buildAcademyMap(user,null),alumniMap:[{_id:"old-sprint",number:1,sprintId:"old",name:"Old expedition",state:"ACTIVE"}]};
  // Exercise a learner with saved academy progress as well as an older sprint.
  // Without that progress the current programme policy correctly selects the
  // saved sprint, so an unstarted academy preview cannot imply academy access.
  data.academyMap[0] = { ...data.academyMap[0], state: "ACTIVE" };
  const before=JSON.stringify(data);
  const html=renderToStaticMarkup(React.createElement(module.exports.default,{data}));
  assert.match(html,/Phase 2 field guide/);
  assert.match(html,/Restore the camp/);
  assert.match(html,/Membership and onboarding/);
  assert.match(html,/Administration and release/);
  assert.match(html,/How to play/);
  assert.match(html,/25/);
  assert.doesNotMatch(html,/<details|<summary/);
  assert.match(html,/Open Level 1/);
  assert.doesNotMatch(html,/Optional lessons to help|These knowledge checks|encounter-grid/);
  assert.equal((html.match(/aria-pressed=/g)||[]).length,12); // two trail tabs plus ten current levels
  assert.equal(JSON.stringify(data),before);
});
