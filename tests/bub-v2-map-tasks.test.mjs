import test from 'node:test';
import assert from 'node:assert/strict';
import {confirmedMapTask,nextMapCheckpoint,nextForestTopic} from '../lib/bub-v2-map-tasks.js';
const own='p';
const base=()=>({day:{contentVersion:2,learners:[{userId:own,contentVersion:2,clockAt:'arrival',handbookAckAt:'rules',sodAckAt:'sod',sodReleaseId:'release'}]},discovery:{discoverySource:'PREDEFINED_7',attempts:[]},forest:{responses:[]},daily:{attempts:[]},completion:{eods:[]}});
test('failed commands, saves, viewing and release updates never complete a map task',()=>{
 const detail=base();for(const action of ['check-in','handbook-ack','sod-ack'])assert.equal(confirmedMapTask(detail,own,action,{},false),null);
 for(const action of ['handbook-view','sod-view','discovery-save','forest-save','daily-save','daily-start','discovery-ready','completion-eod-save','quest-submit'])assert.equal(confirmedMapTask(detail,own,action,{},{}),null);
});
test('induction closes only against the current learner/content and SOD release',()=>{
 const detail=base();assert.equal(confirmedMapTask(detail,own,'check-in',{},{}).step,0);assert.equal(confirmedMapTask(detail,own,'handbook-ack',{},{}).step,1);
 assert.equal(confirmedMapTask(detail,own,'sod-ack',{sodReleaseId:'old'},{}),null);assert.equal(confirmedMapTask(detail,own,'sod-ack',{sodReleaseId:'release'},{}).step,2);
 assert.equal(confirmedMapTask(detail,'other','check-in',{},{}),null);detail.day.contentVersion=3;assert.equal(confirmedMapTask(detail,own,'handbook-ack',{},{}),null);
});
test('predefined genre lock remains open until its question is confirmed in the refreshed snapshot',()=>{
 const detail=base();detail.discovery.attempts=[{userId:own,genreId:'gaming',choiceVersion:2,scenario:{id:'q'},questionChosenAt:'confirmed'}];
 assert.equal(confirmedMapTask(detail,own,'discovery-select',{genreId:'gaming'},{choiceVersion:2}),null);
 assert.equal(confirmedMapTask(detail,own,'discovery-question',{questionId:'wrong'},{choiceVersion:2}),null);
 assert.equal(confirmedMapTask(detail,own,'discovery-question',{questionId:'q'},{choiceVersion:3}),null);
 assert.equal(confirmedMapTask(detail,own,'discovery-question',{questionId:'q'},{choiceVersion:2}).step,3);
});
test('discovery start and submission require their matching saved deadline and receipt',()=>{
 const detail=base();detail.discovery.attempts=[{userId:own,startedAt:'started',deadline:'deadline',submissionId:'original',submittedAt:'submitted'}];
 assert.equal(confirmedMapTask(detail,own,'discovery-start',{}, {deadline:'changed'}),null);assert.equal(confirmedMapTask(detail,own,'discovery-start',{}, {deadline:'deadline'}).step,4);
 assert.equal(confirmedMapTask(detail,own,'discovery-submit',{}, {submissionId:'other'}),null);assert.equal(confirmedMapTask(detail,own,'discovery-submit',{}, {submissionId:'original'}).step,5);
 detail.discovery.attempts[0].submittedAt=null;detail.discovery.attempts[0].state='EXPIRED';assert.equal(confirmedMapTask(detail,own,'discovery-submit',{}, {submissionId:'original'}),null);
});
test('Forest original and supported revision receipts stay distinct, with partial originals on the same checkpoint',()=>{
 const detail=base();detail.forest.responses=[{userId:own,activity:'NETWORK',originalId:'original',latestRevisionId:'supported'}];
 assert.equal(confirmedMapTask(detail,own,'forest-submit',{activity:'NETWORK',kind:'SUPPORTED'},{evidenceId:'original'}),null);
 assert.equal(confirmedMapTask(detail,own,'forest-submit',{activity:'NETWORK',kind:'SUPPORTED'},{evidenceId:'supported'}).step,7);
 assert.equal(nextForestTopic(detail,own),'CACHE');const journey={complete:Array(11).fill(false),unlocked:Array(11).fill(true)};
 assert.deepEqual(nextMapCheckpoint(journey,detail,own,7),{step:7,topic:'CACHE'});journey.complete[7]=true;detail.forest.content={discussionGuide:'approved'};assert.deepEqual(nextMapCheckpoint(journey,detail,own,7),{step:7,topic:'DISCUSSION'});
});
test('quiz and EOD close only on the signed-in learner matching submission versions',()=>{
 const detail=base();detail.daily.attempts=[{userId:'other',submittedAt:'other'},{userId:own,submittedAt:'submitted',submissionId:'quiz'}];detail.completion.eods=[{userId:own,submittedAt:'submitted',draftVersion:4}];
 assert.equal(confirmedMapTask(detail,own,'daily-submit',{}, {submissionId:'old'}),null);assert.equal(confirmedMapTask(detail,own,'daily-submit',{}, {submissionId:'quiz'}).step,9);
 assert.equal(confirmedMapTask(detail,own,'completion-eod-submit',{}, {draftVersion:3}),null);assert.equal(confirmedMapTask(detail,own,'completion-eod-submit',{}, {draftVersion:4}).step,10);
});
test('map progression chooses an available checkpoint without marking anything complete or starting it',()=>{
 const detail=base(),journey={complete:[true,false,false],unlocked:[true,false,false]},before=JSON.stringify([detail,journey]);
 assert.deepEqual(nextMapCheckpoint(journey,detail,own,0),{step:0});assert.equal(JSON.stringify([detail,journey]),before);
 journey.unlocked[1]=true;assert.deepEqual(nextMapCheckpoint(journey,detail,own,0),{step:1});assert.equal(journey.complete[1],false);
});

test('three Forest originals stay at Forest while discussion is pending, even with later checkpoints available',()=>{
 const detail=base(),journey={complete:Array(11).fill(false),unlocked:Array(11).fill(false)};
 journey.complete[7]=true;journey.unlocked[7]=true;journey.unlocked[9]=true;journey.unlocked[10]=true;
 detail.forest.content={discussionGuide:null,fruits:[]};
 assert.deepEqual(nextMapCheckpoint(journey,detail,own,7),{step:7,topic:'NETWORK'});
 detail.forest.content.discussionGuide='Approved group discussion';
 assert.deepEqual(nextMapCheckpoint(journey,detail,own,7),{step:7,topic:'DISCUSSION'});
});
