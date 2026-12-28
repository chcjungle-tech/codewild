import test from "node:test";
import assert from "node:assert/strict";
import {build} from "esbuild";
import {createRequire} from "node:module";
import {resolve} from "node:path";
import React from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {forestPlayerStops} from "../lib/bub-v2-forest-journey.js";
import {playerJourney,playerStops} from "../lib/bub-v2-player-journey.js";
const result=await build({entryPoints:["components/BubV2ForestScenery.js","components/BubV2PlayerJourney.js","components/BubV2ForestLobby.js"],outdir:"out",bundle:true,packages:"external",platform:"node",format:"cjs",write:false,alias:{"@":resolve(".")},loader:{".js":"jsx"},jsx:"automatic"});
const modules=result.outputFiles.map(file=>{const loaded={exports:{}};new Function("require","module","exports",file.text)(createRequire(import.meta.url),loaded,loaded.exports);return loaded.exports;});
const html=(component,props)=>renderToStaticMarkup(React.createElement(component,props));
const data=()=>({programme:{id:"run",name:"Saved V2 session"},day:{contentVersion:1,state:"OPEN",canParticipate:true,learners:[]},discovery:{discoverySource:"PREDEFINED_7",attempts:[]},enrollments:[{userId:"p",groupId:"team"}],groups:[{id:"team",name:"Forest team",members:["p"]}],accounts:[{asset:"ENERGY",subjectType:"LEARNER",subjectId:"p",balance:5},{asset:"QUESTION_CREDITS",subjectType:"GROUP",subjectId:"team",balance:410}],ledger:[]});
test("forest changes visual locations while retaining the original server stage identifiers",()=>{assert.deepEqual(forestPlayerStops.map(s=>s.id),playerStops.map(s=>s.id));assert.equal(forestPlayerStops[5].location,"Explorer’s desk");assert.equal(forestPlayerStops[4].title,"Ready to explore?");});
test("forest map reflects real locks and saved receipts rather than demo completion",()=>{
 const d=data(),j=playerJourney(d,"p"),rendered=html(modules[0].ForestTrail,{expanded:true,step:0,journey:j,heading:{current:null}});
 assert.match(rendered,/deep-forest-overhead-v1.webp/);assert.match(rendered,/Open Handbook, locked/);assert.equal((rendered.match(/class="vfp-node /g)||[]).length,12);assert.doesNotMatch(rendered,/demo|prototype|helicopter|aria-current="step">Discovery/i);
 assert.match(rendered,/<h1 id="vpp-content"/);
 d.day.learners=[{userId:"p",contentVersion:1,clockAt:"saved",handbookAckAt:"saved",sodAckAt:"saved"}];
 assert.equal(playerJourney(d,"p").active,3);assert.equal(playerJourney(d,"p").unlocked[5],false);
});
test("forest journey restores saved discovery and uses real owner account balances",()=>{
 const d=data();d.day.learners=[{userId:"p",contentVersion:1,clockAt:"2026-12-23T10:00:00Z",handbookAckAt:"saved",sodAckAt:"saved"}];d.discovery.serverTime="2026-12-23T11:00:00Z";d.discovery.attempts=[{userId:"p",genreName:"Nature",questionChosenAt:"saved",startedAt:"2026-12-23T10:50:00Z",deadline:"2026-12-23T12:20:00Z",draftVersion:1,draft:{findings:"My preserved findings",conversationUrl:"https://chatgpt.com/c/saved"},scenario:{title:"My saved question",prompt:"My approved prompt"}}];
 const rendered=html(modules[1].default,{forest:true,user:{_id:"p",name:"Player",role:"GAMER"},detail:d,fresh:true});
 assert.match(rendered,/data-scene="day"/);assert.match(rendered,/My preserved findings/);assert.match(rendered,/My approved prompt/);assert.match(rendered,/410/);assert.match(rendered,/Discovery time remaining/);assert.doesNotMatch(rendered,/helicopter-right|aerial-clouds|BOARDING PASS|Demo draft|90:00/);
 assert.equal((rendered.match(/id="vpp-content"/g)||[]).length,1);
});
test("week navigation keeps future days locked and explains scheduled opening",()=>{
 const rendered=html(modules[0].ForestOverview,{scene:"week",day:{openingScheduled:true},disabled:false});assert.match(rendered,/Day 2 locked/);assert.match(rendered,/Day 3 locked/);assert.match(rendered,/Day 1 is scheduled/);assert.doesNotMatch(rendered,/Board Day 1|Beyond the clouds/);
});

test("unselected sessions start at the game title rather than an extra Week 1 picker",()=>{
 const rendered=html(modules[1].default,{forest:true,user:{_id:"p",name:"Player",role:"GAMER"},list:[{id:"a",name:"First session"},{id:"b",name:"Second session"}],fresh:true});
 assert.match(rendered,/VOW title screen/);assert.match(rendered,/Voyage of Wilderness/);assert.match(rendered,/>Play</);assert.match(rendered,/data-scene="journey"/);
 assert.doesNotMatch(rendered,/First session|Second session|Your Week 1 expedition|Explore Week 1|Your energy/);
 assert.equal((rendered.match(/id="vpp-content"/g)||[]).length,1);
});

test("Week lobby shows actual V2 owner balances and keeps zero trophies distinct from pending",()=>{
 const rendered=html(modules[2].default,{day:{state:"OPEN"},sessionName:"Saved session",journey:{energy:{balance:5},credits:{balance:410,correctionDebt:20},trophies:{balance:0},group:{name:"Forest team"}},user:{name:"Aarav Patel"}});
 assert.match(rendered,/Your energy: 5 \/ 5/);assert.match(rendered,/Group credits: 410/);assert.match(rendered,/Spending on hold/);assert.match(rendered,/Trophies: 0/);assert.doesNotMatch(rendered,/Pending|500|XP/);
 assert.match(rendered,/Open gamer profile/);assert.match(rendered,/Forest team/);assert.match(rendered,/lobby-energy.webp/);assert.match(rendered,/lobby-credits.webp/);assert.match(rendered,/lobby-trophy.webp/);
 assert.match(rendered,/Day 2 locked/);assert.match(rendered,/Day 3 locked/);
});

test("unselected Week lobby cannot invent accounts; profile uses the supplied own portrait",()=>{
 const rendered=html(modules[2].default,{day:{},user:{name:"Aarav Patel",avatarPortrait:"data:image/svg+xml,own-portrait"}});
 assert.match(rendered,/Your energy: Not loaded/);assert.match(rendered,/Group credits: Not loaded/);assert.match(rendered,/Trophies: Pending/);assert.doesNotMatch(rendered,/500|5 \/ 5/);assert.match(rendered,/data:image\/svg\+xml,own-portrait/);
});


test("unread mail does not add Player map or navigation dots or remove completion ticks",()=>{
 const d=data();d.inbox={unread:27,messages:[]};
 d.day.learners=[{userId:"p",contentVersion:1,clockAt:"saved",handbookAckAt:"saved",sodAckAt:"saved"}];
 const before=JSON.stringify(d),j=playerJourney(d,"p");
 const map=html(modules[0].ForestTrail,{expanded:true,step:j.active,journey:j,detail:d,heading:{current:null}});
 assert.doesNotMatch(map,/v2-unread-dot/);
 assert.match(map,/is-explored/);assert.match(map,/aria-description="Completed"/);
 const page=html(modules[1].default,{forest:true,user:{_id:"p",name:"Player",role:"GAMER"},detail:d,fresh:true});
 assert.match(page,/class="v2-inbox-count">27</);assert.match(page,/Open inbox, 27 unread/);
 assert.doesNotMatch(page,/v2-unread-dot/);assert.equal(JSON.stringify(d),before);
});
