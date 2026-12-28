import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { build } from "esbuild";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { playerJourney } from "../lib/bub-v2-player-journey.js";
const bundle=await build({entryPoints:["components/BubV2PlayerActivities.js"],bundle:true,packages:"external",platform:"node",format:"cjs",write:false,alias:{"@":resolve(".")},loader:{".js":"jsx"},jsx:"automatic"});
const module={exports:{}};new Function("require","module","exports",bundle.outputFiles[0].text)(createRequire(import.meta.url),module,module.exports);
const {PlayerDaily,PlayerPractice,PlayerForest,PlayerEod,PlayerHelp}=module.exports;
const render=(Component,props)=>renderToStaticMarkup(React.createElement(Component,{busy:false,onAction:async()=>false,onDirty:()=>{},onTravel:()=>{},...props}));
const daily={packVersion:1,serverTime:"2026-12-18T10:00:00Z",mainGame:false,canRequestSession:true,browserSession:null,examples:[],quiz:{deadline:"2026-12-18T10:15:00Z"},questions:Array.from({length:5},(_,i)=>({id:`q${i}`,prompt:`Approved prompt ${i+1}`})),attempts:[{userId:"p",answers:{q0:"PRIVATE SAVED ANSWER"},state:"IN_PROGRESS",draftVersion:1}]};

test("companion gets one released prompt and no saved-answer fields or private answers",()=>{
  const html=render(PlayerDaily,{user:{_id:"p"},daily});assert.match(html,/Read-only companion/);assert.match(html,/Approved prompt 1/);assert.doesNotMatch(html,/textarea|PRIVATE SAVED ANSWER|Approved prompt 2/);assert.match(html,/Request main-game answer access/);
});
test("main-game pagination retains all answers but exposes one editor at a time",()=>{
  const html=render(PlayerDaily,{user:{_id:"p"},daily:{...daily,mainGame:true,canAnswer:true}});
  assert.equal((html.match(/<textarea/g)||[]).length,5);assert.equal((html.match(/<article[^>]*hidden=""/g)||[]).length,4);assert.match(html,/Review &amp; submit/);assert.match(html,/PRIVATE SAVED ANSWER/);
});
test("practice shows only released unscored material, never a quiz answer key",()=>{
  const html=render(PlayerPractice,{daily:{...daily,examples:[{id:"example-1",title:"Approved demonstration",prompt:"Watch this mechanism",walkthrough:"Reason through each step."}]}});
  assert.match(html,/Approved demonstration/);assert.match(html,/UNSCORED/);assert.match(html,/Your takeaway/);assert.match(html,/Waiting for MC to publish/);assert.doesNotMatch(html,/PRIVATE SAVED ANSWER|Daily Five answer|Approved prompt/);
});
test('See the thinking includes the MC published demonstration for the selected example',()=>{
 const html=render(PlayerPractice,{daily:{...daily,examples:[{id:'example-1',title:'Approved question',prompt:'Research this question',walkthrough:'Approved teaching guide'}],demonstrations:[{exampleId:'example-1',finishedAt:'now',draft:{notes:'PRIVATE UNSHARED DRAFT'},shared:{notes:'PUBLISHED DEMO NOTES',understanding:'MC OWN UNDERSTANDING',chatLink:'https://chatgpt.com/share/example-demo'}}]}});
 assert.match(html,/Individual findings/);assert.match(html,/MC OWN UNDERSTANDING/);assert.match(html,/Published demonstration/);assert.match(html,/https:\/\/chatgpt.com\/share\/example-demo/);assert.doesNotMatch(html,/PRIVATE UNSHARED DRAFT|PUBLISHED DEMO NOTES/);
});
test("Forest cannot expose prompts or editors before the protected-break release",()=>{
  const html=render(PlayerForest,{user:{_id:"p"},detail:{day:{},forest:{content:null,timing:{state:"BREAK"},responses:[]}}});assert.match(html,/protected break/);assert.doesNotMatch(html,/textarea/);assert.doesNotMatch(html,/<select|<details|<summary/);
});
test("Forest completion requires all original evidence; a release or card visit is insufficient",()=>{
  const detail={day:{contentVersion:1,learners:[]},groups:[{id:"g",members:["p"]}],enrollments:[{userId:"p",groupId:"g"}],forest:{timing:{canParticipate:true},releases:[{groupId:"g",stage:"FOREST"}],responses:[],discoveries:[{itemId:"NETWORK"}]}};
  assert.equal(playerJourney(detail,"p").complete[7],false);detail.forest.responses=["NETWORK","CACHE","CONNECTION"].map(activity=>({userId:"p",activity,originalId:`original-${activity}`}));assert.equal(playerJourney(detail,"p").complete[7],true);
});

test("Player Forest hides Exploration until CC provides released cards",()=>{
  const detail={day:{},forest:{canParticipate:true,responses:[],discoveries:[],content:{fruits:[]}}};
  for(const fruits of [[],undefined]){
    const html=render(PlayerForest,{user:{_id:"p"},detail:{...detail,forest:{...detail.forest,content:{fruits}}}});
    assert.doesNotMatch(html,/aria-label="Exploration"|Optional exploration|Take the side trail|No optional exploration cards/);
    assert.match(html,/Forest stops/);
  }
  const html=render(PlayerForest,{user:{_id:"p"},detail:{...detail,forest:{...detail.forest,content:{fruits:[{id:"extra",title:"Extra research",text:"Find a connection."}]}}}});
  assert.match(html,/aria-label="Exploration"/);assert.match(html,/vpf-optional-label/);
});
test("EOD remains explicitly pending before release and does not invent rewards or private marks",()=>{
  const html=render(PlayerEod,{user:{_id:"p"},detail:{day:{state:"OPEN"},completion:{eods:[],canEod:false},accounts:[],groups:[]}});assert.match(html,/waiting for MC release/);assert.match(html,/Day 2 stays locked/);assert.doesNotMatch(html,/\/34|AI score|50 seeds/);
});
test("question submission failures are readable inside the help panel",()=>{
  const html=render(PlayerHelp,{user:{_id:"p",role:"GAMER"},error:"Receipt was not confirmed",detail:{day:{},quest:{entries:[],publicQuestions:[],canHelp:true,creditDebt:0},accounts:[],groups:[]}});
  assert.match(html,/role="alert">Receipt was not confirmed/);assert.match(html,/aria-controls="vpa-credit-rules"/);assert.doesNotMatch(html,/aria-haspopup="dialog"/);
});
