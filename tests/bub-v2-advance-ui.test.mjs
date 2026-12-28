import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {build} from 'esbuild';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {advanceEnabled,advanceRows,playerAdvanceTiming} from '../lib/bub-v2-advance-ui.js';
const start=Date.parse('2026-12-23T09:30:00Z'),at=n=>new Date(start+n*60000).toISOString();
const fixture=()=>({programme:{id:'run',timingPolicy:'scheduled-player-openings-v1'},day:{state:'APPROVED',approvedAt:at(-60),serverTime:at(-30),schedule:{startAt:at(0),endAt:at(240),timeZone:'Asia/Kolkata'}},groups:[{id:'a',name:'Crew A'},{id:'b',name:'Crew B'}],enrollments:[{userId:'p',groupId:'a'}],advanceRelease:{canAuthorize:true,authorizations:[]},forest:{state:'APPROVED',packVersion:1,groups:[]},daily:{state:'DRAFT',packVersion:1,examples:[],groups:[]},completion:{},quest:{}});
const bundle=await build({entryPoints:['components/BubV2AdvanceReleases.js','components/BubV2PlayerStageTiming.js','components/BubV2PlayerJourney.js'],bundle:true,packages:'external',platform:'node',format:'cjs',outdir:'out',write:false,alias:{'@':resolve('.')},loader:{'.js':'jsx'},jsx:'automatic'});
const components={};for(const output of bundle.outputFiles){const module={exports:{}};new Function('require','module','exports',output.text)(createRequire(import.meta.url),module,module.exports);components[output.path.split(/[\\/]/).at(-1)]=module.exports.default;}
test('old sessions are not opted into new controls or Player timing messages',()=>{
 const data=fixture();delete data.programme.timingPolicy;assert.equal(advanceEnabled(data),false);assert.equal(playerAdvanceTiming(data,'sod'),null);
 const html=renderToStaticMarkup(React.createElement(components['BubV2PlayerStageTiming.js'],{detail:data,stopId:'sod'}));assert.equal(html,'');
});
test('bulk eligibility excludes unapproved packs and reflects each selected group',()=>{
 const data=fixture();data.advanceRelease.authorizations=[{stage:'FOREST',groupId:'a',authorizedAt:at(-30)}];
 assert.equal(advanceRows(data,'a').find(row=>row.stage==='FOREST').canRelease,false);assert.equal(advanceRows(data,'b').find(row=>row.stage==='FOREST').canRelease,true);
 assert.equal(advanceRows(data,'a').find(row=>row.stage==='QUIZ').canRelease,false);assert.match(advanceRows(data,'a').find(row=>row.stage==='QUIZ').reason,/CC to approve/);
});
test('MC screen has explicit group scopes, a bulk action, stage tabs and no dropdown sections',()=>{
 const html=renderToStaticMarkup(React.createElement(components['BubV2AdvanceReleases.js'],{detail:fixture(),groupId:'a',busy:false,onAction:async()=>false}));
 assert.match(html,/Release all approved tasks/);assert.match(html,/All my groups/);assert.match(html,/Confirm|Induction and SOD/);assert.match(html,/Schedule classroom releases/);assert.doesNotMatch(html,/<select|<details|<summary/);
});
test('scheduled Player SOD keeps its time and does not claim availability',()=>{
 const data=fixture();data.advanceRelease.authorizations=[{stage:'SOD',groupId:'*',authorizedAt:at(-30)}];data.scheduledReleases=[{stage:'SOD',groupId:'*',opensAt:at(35),deadline:at(240)}];
 const timing=playerAdvanceTiming(data,'sod');assert.equal(timing.status,'Scheduled');assert.equal(timing.waitForTime,true);assert.equal(timing.opensAt,at(35));
 const html=renderToStaticMarkup(React.createElement(components['BubV2PlayerStageTiming.js'],{detail:data,stopId:'sod'}));assert.match(html,/Complete by/);assert.match(html,/Opens in/);assert.doesNotMatch(html,/Available/);
});
test('a late personal break delays the Forest message without extending class',()=>{
 const data=fixture();data.day.serverTime=at(145);data.advanceRelease.authorizations=[{stage:'FOREST',groupId:'a'}];data.scheduledReleases=[{stage:'FOREST',groupId:'a',opensAt:at(145)}];data.forest.timing={breakEndAt:at(160)};
 const timing=playerAdvanceTiming(data,'forest');assert.equal(timing.opensAt,at(160));assert.equal(timing.deadline,at(240));assert.match(timing.reason,/protected break/);
});
test('missing group originals stay a prerequisite; expired quiz and class remain explicit',()=>{
 const data=fixture();data.day.serverTime=at(170);data.advanceRelease.authorizations=[{stage:'DISCUSSION',groupId:'a'}];data.scheduledReleases=[{stage:'DISCUSSION',groupId:'a',opensAt:null,blocked:'PREREQUISITE'}];
 assert.equal(playerAdvanceTiming(data,'forest','forest:DISCUSSION').status,'Waiting for prerequisites');
 data.daily.quiz={releasedAt:at(205),deadline:at(220)};data.day.serverTime=at(221);assert.equal(playerAdvanceTiming(data,'daily').status,'Answer window ended');
 data.day.serverTime=at(240);assert.equal(playerAdvanceTiming(data,'daily').status,'Class ended');
});

test('the new Player journey includes timing in its activity panel while old journeys omit it',()=>{
 const data=fixture();data.day.learners=[];data.forest={...data.forest,responses:[],discoveries:[],evidence:[],timing:{},content:null};data.daily={...data.daily,attempts:[],questions:[]};data.completion={eods:[],optional:[],notes:[]};
 const render=detail=>renderToStaticMarkup(React.createElement(components['BubV2PlayerJourney.js'],{detail,user:{_id:'p',name:'Player'},list:[],onAction:async()=>false,onSelect:()=>{},onRefresh:()=>{},returnHref:'/gamer/dashboard'}));
 assert.match(render(data),/class="v2-player-stage-time"/);delete data.programme.timingPolicy;assert.doesNotMatch(render(data),/class="v2-player-stage-time"/);
});
