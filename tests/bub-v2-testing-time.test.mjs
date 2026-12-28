import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import {randomBytes,randomUUID} from 'node:crypto';
import {models,createModels} from '../lib/db.js';
import {runWithCollege} from '../lib/college-context.js';
import {bubV2Models} from '../lib/bub-v2-models.js';
import {prepareBubV2,bubV2Action,bubV2Snapshot} from '../lib/bub-v2-foundation.js';
import {v2ContentFixture,v2ForestFixture,v2DailyFixture} from './bub-v2-content-fixture.mjs';
import {v2TestingTime,v2ClockAllowed,withV2TestingTime} from '../lib/bub-v2-testing-time.js';
const moment=new Date('2026-12-17T02:30:00Z');
const rule={enabled:true,enabledAt:moment,expiresAt:new Date(+moment+24*3600000),enabledBy:'operator',reason:'Disposable testing fixture'};
test('testing clocks require an explicit unexpired persisted rule and stay isolated across concurrent contexts',async()=>{
 assert.equal(v2TestingTime({},moment),false);assert.equal(v2TestingTime({testingTime:{enabled:true}},moment),false);
 assert.equal(v2TestingTime({testingTime:rule},new Date(+moment+25*3600000)),false);
 const result=await Promise.all([withV2TestingTime({_id:'test',testingTime:rule},moment,async()=>{await new Promise(r=>setTimeout(r,5));return v2ClockAllowed(false);}),withV2TestingTime({_id:'normal'},moment,async()=>{await Promise.resolve();return v2ClockAllowed(false);})]);
 assert.deepEqual(result,[true,false]);assert.equal(v2ClockAllowed(false),false);
});
test('untimed V2 preserves approval, evidence, group originals and browser boundaries while removing every clock wait',{skip:!process.env.TEST_MONGODB_URI,timeout:150000},async()=>{
 const connection=await mongoose.createConnection(process.env.TEST_MONGODB_URI,{dbName:`v2_untimed_${Date.now()}`}).asPromise();
 try{await runWithCollege({college:{_id:'untimed-fixture'},connection,models:createModels(connection)},async()=>{
  const db=await bubV2Models();await Promise.all([models.User,models.Cohort,models.Credential,...Object.values(db)].map(m=>m.init()));
  const make=(id,role)=>({_id:id,name:id,email:`${id}@untimed.invalid`,role,cohortId:'class',rewardVersion:2});
  const cc=make('cc','CENTRE_COMMAND'),mc=make('mc','MISSION_COMMANDER'),gamers=['g0','g1','g2'].map(id=>make(id,'GAMER'));
  await models.User.insertMany([cc,mc,...gamers]);await models.Cohort.create({_id:'class',name:'Untimed test',college:'Synthetic',startDate:'2026-12-17'});
  await models.Credential.insertMany([cc,mc,...gamers].map(u=>({_id:u._id,passwordHash:'not-a-login',mustChangePassword:false})));
  const runId=(await prepareBubV2(cc,{runKey:'testing',name:'Untimed V2',reason:'Synthetic test only, preserve normal session policies.',groups:[{id:'a',name:'A',commanderId:'mc',members:['g0','g1']},{id:'b',name:'B',commanderId:'mc',members:['g2']}]},moment)).programme.id;
  const original=JSON.stringify(await db.BubV2Account.find({runId}).sort({_id:1}).lean()),users=JSON.stringify(await models.User.find().sort({_id:1}).lean());
  const contexts=new Map(gamers.map(g=>[g._id,{dailySessionToken:randomBytes(32).toString('hex')}]));let now=moment;
  const call=(actor,action,body={})=>bubV2Action(actor,action,{runId,contentVersion:1,...(/^(discovery|forest|daily|completion|quest)-/.test(action)?{requestId:randomUUID()}:{}),...(/^(forest|daily)-/.test(action)?{packVersion:1}:{}),...body},now,contexts.get(actor._id)||{});
  const view=actor=>bubV2Snapshot(actor,{runId},now,contexts.get(actor._id)||{}),content=v2ContentFixture();
  await call(cc,'content-save',{contentVersion:0,content});await call(cc,'content-approve',{reviewed:true,reason:'Reviewed the complete fictional Day 1 content.'});
  await call(cc,'forest-content-save',{packVersion:0,content:v2ForestFixture()});await call(cc,'forest-content-approve',{reviewed:true,reason:'Reviewed the fictional Forest prompts and guide.'});
  await call(cc,'daily-content-save',{packVersion:0,content:v2DailyFixture()});await call(cc,'daily-content-approve',{reviewed:true,reason:'Reviewed fictional examples and private quiz keys.'});
  await assert.rejects(call(mc,'day-open'),/schedule/);
  await db.BubV2Run.updateOne({_id:runId},{$set:{testingTime:rule}});
  const groups=await db.BubV2Group.find({runId}).lean();await call(mc,'advance-release',{requestId:randomUUID(),forestVersion:1,dailyVersion:1,stages:['DAY_OPEN','SOD','FOREST','CONNECTION','DISCUSSION','EXAMPLE_1','EXAMPLE_2','QUIZ','QUEST','EOD'],groupIds:groups.map(g=>g._id)});
  const early=await view(gamers[0]);assert.equal(early.day.canParticipate,true);assert.ok(early.day.sod);assert.equal(early.testingTime.active,true);
  await assert.rejects(call(gamers[0],'discovery-select',{genreId:content.genres[0].id,choiceVersion:0}),/acknowledgements/);
  for(const g of gamers){await call(g,'check-in');await call(g,'handbook-view');await call(g,'handbook-ack',{understood:true});const sod=(await view(g)).day.sod;await call(g,'sod-view',{sodReleaseId:sod.id});await call(g,'sod-ack',{sodReleaseId:sod.id});await call(g,'discovery-select',{genreId:content.genres[0].id,choiceVersion:0});await call(g,'discovery-ready',{choiceVersion:1,understood:true,freshChat:true});await call(g,'discovery-start',{choiceVersion:1});}
  now=new Date(+moment+6*3600000); // Outside class and beyond all original discovery deadlines.
  for(const g of gamers)await call(g,'discovery-submit',{draftVersion:0,ownWork:true,data:{conversationUrl:'https://chatgpt.com/share/6b21e8c1-0d80-83ec-b1f4-12530a931e94',findings:'My own researched explanation and uncertainty.'}});
  const forest=(await view(gamers[0])).forest;assert.equal(forest.canParticipate,true);assert.equal(forest.timing.timingDisabled,true);
  for(const activity of ['NETWORK','CACHE','CONNECTION'])await call(gamers[0],'forest-submit',{activity,kind:'ORIGINAL',draftVersion:0,text:'My independent explanation and researched example.'});
  assert.equal((await view(gamers[0])).forest.content.discussionGuide,null);
  for(const g of gamers.slice(1))for(const activity of ['NETWORK','CACHE','CONNECTION'])await call(g,'forest-submit',{activity,kind:'ORIGINAL',draftVersion:0,text:'My independent explanation and researched example.'});
  const ready=await view(gamers[0]);assert.equal(ready.daily.examples.length,2);assert.ok(ready.daily.quiz);assert.equal(ready.daily.timingDisabled,true);
  await assert.rejects(call(gamers[0],'daily-start'),/main-game|approve|session/i);
  await call(gamers[0],'daily-session-request');const session=await db.BubV2DailySession.findOne({runId,userId:'g0'}).lean();await call(mc,'daily-session-approve',{sessionId:session._id,reason:'Verified the fictional workstation code.'});await call(gamers[0],'daily-start');
  now=new Date(+now+2*3600000);await call(gamers[0],'daily-submit',{draftVersion:0,attempted:true,answers:Object.fromEntries([1,2,3,4,5].map(i=>[`daily-${i}`,i===1?'My attempted answer':'']))});
  assert.equal((await view(gamers[0])).daily.attempts[0].state,'SUBMITTED');assert.equal((await view(gamers[0])).completion.canEod,true);
  await call(gamers[0],'completion-eod-submit',{draftVersion:0,truthful:true,data:{progress:'PARTIAL',learned:'I checked my research.',uncertain:'I need further practice.',nextStep:'Review my uncertainty.'}});
  assert.equal(await db.BubV2Eod.countDocuments({runId,submittedAt:{$exists:true}}),1);
  assert.equal(JSON.stringify(await db.BubV2Account.find({runId}).sort({_id:1}).lean()),original);assert.equal(JSON.stringify(await models.User.find().sort({_id:1}).lean()),users);
  await assert.rejects(call(gamers[0],'check-in',{testingTime:{enabled:true}}),/server-controlled|field/);
  // Ending testing early must not leave its early releases active under normal timing.
  await db.BubV2Run.updateOne({_id:runId},{$set:{'testingTime.enabled':false}});now=new Date(+moment+10*60000);
  const stopped=await view(gamers[0]);assert.equal(stopped.day.canParticipate,false);assert.equal(stopped.day.sod,null);assert.equal(stopped.daily.quiz,null);assert.equal(stopped.forest.content,null);
  now=new Date('2026-12-17T03:31:00Z');await call(gamers[0],'check-in');
  assert.equal(await db.BubV2DailyRelease.countDocuments({runId,testingOnly:true}),0);assert.equal(await db.BubV2DailyAttempt.countDocuments({runId,submittedAt:{$exists:true}}),1);assert.equal(await db.BubV2Eod.countDocuments({runId,submittedAt:{$exists:true}}),1);
  await db.BubV2Run.updateOne({_id:runId},{$set:{testingTime:rule}});
  now=new Date(+moment+25*3600000);const expired=await view(gamers[0]);assert.equal(expired.testingTime,undefined);assert.equal(expired.day.canParticipate,false);assert.equal(expired.daily.timingDisabled,false);
 });}finally{await connection.dropDatabase();await connection.close();}
});
