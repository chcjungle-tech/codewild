import test from "node:test";
import assert from "node:assert/strict";
import {build} from "esbuild";
import {createRequire} from "node:module";
import {resolve} from "node:path";
import React from "react";
import {renderToStaticMarkup} from "react-dom/server";
const result=await build({entryPoints:["components/BubV2PlayerBoarding.js"],bundle:true,packages:"external",platform:"node",format:"cjs",write:false,alias:{"@":resolve(".")},loader:{".js":"jsx"},jsx:"automatic"});
const loaded={exports:{}};new Function("require","module","exports",result.outputFiles[0].text)(createRequire(import.meta.url),loaded,loaded.exports);
const html=(name,props)=>renderToStaticMarkup(React.createElement(loaded.exports[name],props));
const day={contentVersion:1,canParticipate:true,schedule:{timeZone:"Asia/Kolkata"},handbook:{gamerCode:"Use your own account.",bubChapter:"Approved Day 1 chapter"}};
test("boarding pass uses the player's saved identity and crew and respects MC opening",()=>{
  const render=canParticipate=>html("Arrival",{step:0,day:{...day,canParticipate},user:{name:"Aarav"},group:{name:"Viper Syndicate"}});
  assert.match(render(true),/Aarav/);assert.match(render(true),/Viper Syndicate/);assert.doesNotMatch(render(true),/disabled=""/);
  assert.match(render(false),/AWAITING MC/);assert.match(render(false),/disabled=""/);
});
test("journal cover does not expose unread content and acknowledgement requires a player confirmation",()=>{
  const cover=html("Arrival",{step:1,day,learner:{clockAt:"saved"}});assert.match(cover,/Open handbook/);assert.doesNotMatch(cover,/Use your own account/);
  const opened=html("Arrival",{step:1,day,learner:{clockAt:"saved",handbookViewedAt:"saved"}});assert.match(opened,/Use your own account/);assert.match(opened,/disabled="">Yes, I understand/);
});
test("radio keeps unreleased and unread SOD private while preserving acknowledgement receipts",()=>{
  const waiting=html("Arrival",{step:2,day,learner:{handbookAckAt:"saved"}});assert.match(waiting,/Waiting for MC/);assert.doesNotMatch(waiting,/Acknowledge SOD/);
  const unread=html("Arrival",{step:2,day:{...day,sod:{id:"sod",text:"Released announcement"}},learner:{handbookAckAt:"saved"}});assert.match(unread,/Read SOD/);assert.doesNotMatch(unread,/Released announcement/);
  const read=html("Arrival",{step:2,day:{...day,sod:{id:"sod",text:"Released announcement"}},learner:{handbookAckAt:"saved",sodViewedAt:"saved"}});assert.match(read,/Released announcement/);assert.match(read,/Acknowledge SOD/);
});
test("genre cards render only the seven offered genres and do not reveal questions before locking",()=>{
  const offeredGenres=Array.from({length:7},(_,i)=>({id:`route-${i}`,name:`Route ${i}`}));
  const rendered=html("ResearchRoutes",{predefined:true,discovery:{inductionReady:true,canChoose:true,offeredGenres,questionOptions:[{id:"private",title:"Hidden question",prompt:"Hidden prompt"}]}});
  assert.equal((rendered.match(/aria-pressed="false"/g)||[]).length,7);assert.doesNotMatch(rendered,/Hidden prompt/);assert.match(rendered,/disabled="">Lock selected genre/);
});
test("mission cannot start before acknowledgement or outside its server-approved start window",()=>{
  const props={predefined:true,zone:"UTC",discovery:{canChoose:true,canStart:false},attempt:{scenario:{title:"Chosen question",prompt:"Independent prompt"}}};
  const pending=html("Mission",props);assert.match(pending,/90:00/);assert.match(pending,/disabled="">Start independent discovery/);
  const running=html("Mission",{...props,attempt:{...props.attempt,missionAckAt:"2026-12-22T10:00:00Z",startedAt:"2026-12-22T10:00:00Z"}});assert.doesNotMatch(running,/90:00/);assert.match(running,/Your deadline is saved/);
});
