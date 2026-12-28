import test from "node:test";
import assert from "node:assert/strict";
import {build} from "esbuild";
import {createRequire} from "node:module";
import {resolve} from "node:path";
import React from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {forestMapState} from "../lib/bub-v2-forest-journey.js";
const bundle=await build({entryPoints:["components/BubV2PlayerActivities.js"],bundle:true,packages:"external",platform:"node",format:"cjs",write:false,alias:{"@":resolve(".")},loader:{".js":"jsx"},jsx:"automatic"});
const module={exports:{}};new Function("require","module","exports",bundle.outputFiles[0].text)(createRequire(import.meta.url),module,module.exports);
const render=(name,props)=>renderToStaticMarkup(React.createElement(module.exports[name],{forestTheme:true,busy:false,onAction:async()=>false,onDirty:()=>{},onTravel:()=>{},...props}));
const daily={packVersion:1,serverTime:"2026-12-23T10:00:00Z",mainGame:false,canRequestSession:true,questions:[{id:"q1",prompt:"Released question"}],examples:[],quiz:{deadline:"2026-12-23T10:15:00Z"},attempts:[{userId:"p",state:"RUNNING",answers:{q1:"PRIVATE ANSWER"},draftVersion:1}]};
test("Campfire is a separate visual destination with server-derived access and no inferred completion",()=>{
 const journey={active:7,unlocked:Array(11).fill(true),complete:Array(11).fill(true)};
 let rows=forestMapState(journey,{forest:{content:{}}},"forest:DISCUSSION");assert.equal(rows.length,12);let camp=rows.find(r=>r.id==="discussion");assert.equal(camp.target,7);assert.equal(camp.unlocked,false);assert.equal(camp.complete,false);
 rows=forestMapState(journey,{forest:{content:{discussionGuide:"Approved questions"}}},"forest:DISCUSSION");camp=rows.find(r=>r.id==="discussion");assert.equal(camp.unlocked,true);assert.equal(camp.current,true);assert.equal(camp.complete,false);assert.equal(rows.find(r=>r.id==="forest").current,false);
});
test("Rest clearing preserves the personal ten-minute countdown and does not invent a submission",()=>{
 const html=render("PlayerBreak",{detail:{day:{schedule:{timeZone:"UTC"}},forest:{serverTime:"2026-12-23T10:00:00Z",timing:{state:"BREAK",breakStartAt:"2026-12-23T10:00:00Z",breakEndAt:"2026-12-23T10:10:00Z"}}},onRefresh:()=>{},onReview:()=>{}});
 assert.match(html,/data-forest-scene="break"/);assert.match(html,/10:00/);assert.match(html,/not a submission or a zero score/);assert.doesNotMatch(html,/earned|textarea|50 seeds/i);
});
test("Knowledge grove does not reveal prompts or editors before release",()=>{
 const html=render("PlayerForest",{user:{_id:"p"},detail:{day:{},forest:{content:null,responses:[],timing:{state:"BREAK"}}}});assert.match(html,/data-forest-scene="forest"/);assert.match(html,/0 \/ 3/);assert.doesNotMatch(html,/textarea|saved mastery|example answer/i);
});
test("Challenge clearing keeps companion questions read-only even if a saved answer is present in a fixture",()=>{
 const html=render("PlayerDaily",{user:{_id:"p"},daily});assert.match(html,/data-forest-scene="daily"/);assert.match(html,/Read-only companion/);assert.match(html,/Released question/);assert.doesNotMatch(html,/PRIVATE ANSWER|textarea|Answers submitted/);
});
test("Guide clearing displays approved demonstrations without publishing later material or quiz keys",()=>{
 const html=render("PlayerPractice",{daily:{...daily,examples:[{id:"example-1",title:"First example",prompt:"First demonstration",walkthrough:"Approved reasoning"}],privateKey:"SECRET KEY"}});assert.match(html,/data-forest-scene="practice"/);assert.match(html,/1 \/ 2 examples released/);assert.match(html,/Your takeaway/);assert.match(html,/Waiting for MC to publish/);assert.match(html,/UNSCORED/);assert.doesNotMatch(html,/SECRET KEY|PRIVATE ANSWER|Daily Five answer/);
});
test("Base camp keeps reflection pending until EOD release and does not turn scenes into rewards",()=>{
 const html=render("PlayerEod",{user:{_id:"p"},detail:{day:{state:"OPEN"},completion:{eods:[],canEod:false},accounts:[],groups:[]}});assert.match(html,/data-forest-scene="eod"/);assert.match(html,/Waiting for EOD release/);assert.match(html,/Day 2 stays locked/);assert.doesNotMatch(html,/Reflection saved|50 seeds|\/34/);
});
test("Ranger station preserves free help and the explicit competition cost",()=>{
 const html=render("PlayerHelp",{user:{_id:"p",role:"GAMER"},detail:{day:{},quest:{entries:[],publicQuestions:[],canHelp:true,creditDebt:0},accounts:[],groups:[]}});assert.match(html,/data-forest-scene="help"/);assert.match(html,/Ordinary help is free/);assert.match(html,/30-credit stake/);assert.doesNotMatch(html,/<select|<details|<summary/);
});


test("EOD journal displays supplied balances and preserves a submitted reflection as read-only",()=>{
 const detail={day:{state:"OPEN"},completion:{canEod:false,eods:[{userId:"p",submittedAt:"2026-12-23T11:00:00Z",draftVersion:2,data:{progress:"PARTIAL",learned:"My saved learning",uncertain:"My saved doubt",nextStep:"My saved next step"}}]},accounts:[{asset:"ENERGY",subjectType:"LEARNER",subjectId:"p",balance:3},{asset:"QUESTION_CREDITS",subjectType:"GROUP",subjectId:"g",balance:0}],groups:[{id:"g",name:"Saved team",members:["p"]}],enrollments:[{userId:"p",groupId:"g"}]};
 const before=JSON.stringify(detail),html=render("PlayerEod",{user:{_id:"p",name:"Aarav Patel"},detail,onReturn:()=>{}});
 assert.match(html,/Aarav Patel/);assert.match(html,/Saved team/);assert.ok(html.includes("3 / 5"));assert.ok(html.includes("Group credits</dt><dd>0</dd>"));
 assert.match(html,/My saved learning/);assert.match(html,/My saved doubt/);assert.match(html,/My saved next step/);assert.match(html,/readOnly/);assert.match(html,/Return to forest map/);
 assert.doesNotMatch(html,/Save EOD draft|Submit truthful EOD|type="checkbox"/);assert.equal(JSON.stringify(detail),before);
});

test("open EOD journal retains explicit save, truthful confirmation and required reflection gates",()=>{
 const html=render("PlayerEod",{user:{_id:"p",name:"Player"},detail:{day:{state:"OPEN"},completion:{canEod:true,eods:[]},accounts:[],groups:[]}});
 assert.match(html,/Your expedition journal/);assert.match(html,/No draft saved yet/);assert.match(html,/What remains uncertain<small>Optional/);assert.match(html,/type="checkbox"/);assert.match(html,/Save EOD draft/);assert.match(html,/disabled=""[^>]*>.*Submit truthful EOD/);assert.doesNotMatch(html,/<select|<details|<summary/);
});
