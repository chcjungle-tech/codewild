import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import {randomUUID} from 'node:crypto';
import {models,createModels} from '../lib/db.js';
import {runWithCollege} from '../lib/college-context.js';
import {bubV2Models} from '../lib/bub-v2-models.js';
import {prepareBubV2,bubV2Action,bubV2Snapshot} from '../lib/bub-v2-foundation.js';
import {blankV2Demo} from '../lib/bub-v2-demo.js';
import {playerJourney} from '../lib/bub-v2-player-journey.js';
import {forestMapState} from '../lib/bub-v2-forest-journey.js';
import {confirmedMapTask,nextMapCheckpoint} from '../lib/bub-v2-map-tasks.js';
import {v2StageState} from '../lib/bub-v2-stage-state.js';
import {v2ContentFixture,v2ForestFixture,v2DailyFixture} from './bub-v2-content-fixture.mjs';

test('Discussion and Practice require immutable, scoped completion evidence; V1, saved work and balances survive',{skip:!process.env.TEST_MONGODB_URI,timeout:120000},async()=>{
 const connection=await mongoose.createConnection(process.env.TEST_MONGODB_URI,{dbName:`v2_stages_${Date.now()}`}).asPromise();
 try{await runWithCollege({college:{_id:'stages-fixture'},connection,models:createModels(connection)},async()=>{
  const db=await bubV2Models();await Promise.all([models.User,models.Cohort,models.DayOneRecord,...Object.values(db)].map(model=>model.init()));
  const make=(id,role)=>({_id:id,name:id,email:`${id}@stages.invalid`,role,cohortId:'class',rewardVersion:2});
  const cc=make('cc','CENTRE_COMMAND'),mc=make('mc','MISSION_COMMANDER'),other=make('other','MISSION_COMMANDER'),a=make('a','GAMER'),b=make('b','GAMER');
  await models.User.insertMany([cc,mc,other,a,b]);await models.Cohort.create({_id:'class',name:'Stages fixture',college:'Fixture',startDate:'2026-12-17'});
  await models.DayOneRecord.create({_id:'v1',cohortId:'class',userId:'a',data:{keep:'unchanged'}});
  const at=n=>new Date(Date.parse('2026-12-17T03:30:00Z')+n*60000);
  const runId=(await prepareBubV2(cc,{runKey:'stages',name:'Stage completion',reason:'Test genuine stage completion records.',groups:[{id:'a',name:'Team A',members:['a'],commanderId:'mc'},{id:'b',name:'Team B',members:['b'],commanderId:'other'}]},at(-30))).programme.id;
  const call=(actor,action,body={},minute=210)=>bubV2Action(actor,action,{runId,contentVersion:1,...(!['content-save','content-approve','day-open'].includes(action)?{packVersion:1,requestId:randomUUID()}:{}),...body},at(minute));
  const view=(actor=a,minute=211)=>bubV2Snapshot(actor,{runId},at(minute));
  await call(cc,'content-save',{contentVersion:0,content:v2ContentFixture()},-20);await call(cc,'content-approve',{reviewed:true,reason:'Approve the testing day.'},-10);
  for(const [prefix,content]of [['forest',v2ForestFixture()],['daily',v2DailyFixture()]]){await call(cc,`${prefix}-content-save`,{packVersion:0,content},-5);await call(cc,`${prefix}-content-approve`,{reviewed:true,reason:'Approve the saved activity content.'},-5);}
  await call(mc,'day-open',{},0);
  const groups=await db.BubV2Group.find({runId}).lean(),group=groups.find(row=>row.members.includes('a'));
  const scope={cohortId:'class',runId,programmeId:'codewild-bub-v2',programmeVersion:2};
  const participation={userId:'a',observed:true,text:'Observed a clear written comparison of the original findings.'};
  await assert.rejects(call(a,'stage-discussion-confirm',participation),e=>e.status===403);
  await assert.rejects(call(cc,'stage-discussion-confirm',participation),e=>e.status===403);
  await assert.rejects(call(other,'stage-discussion-confirm',participation),e=>e.status===403);
  await assert.rejects(call(mc,'stage-discussion-confirm',participation),/Release Discussion/);
  await db.BubV2ForestRelease.create({...scope,_id:'released-discussion',groupId:group._id,packVersion:1,stage:'DISCUSSION',actorId:'mc',at:at(170)});
  await assert.rejects(call(mc,'stage-discussion-confirm',participation),/three independent originals/);
  await db.BubV2ForestResponse.insertMany(['NETWORK','CACHE','CONNECTION'].map(activity=>({...scope,_id:activity,packVersion:1,userId:'a',groupId:group._id,activity,draftVersion:1,draft:'Original research preserved.',draftKind:'ORIGINAL',originalId:`evidence-${activity}`,originalText:'My original research.',originalAt:at(165)})));
  const protect=async()=>JSON.stringify(await Promise.all([models.User.find().sort({_id:1}).lean(),models.DayOneRecord.find().lean(),db.BubV2Account.find().sort({_id:1}).lean(),db.BubV2Ledger.find().sort({_id:1}).lean(),db.BubV2ForestResponse.find().sort({_id:1}).lean(),db.BubV2DailyAttempt.find().lean(),db.BubV2LearnerDay.find().lean()]));
  const before=await protect();
  await assert.rejects(call(mc,'stage-discussion-confirm',{...participation,observed:false}),/observed/);
  await assert.rejects(call(mc,'stage-discussion-confirm',{...participation,text:'short'}),/Participation note/);
  assert.deepEqual((await view()).stages.records,[]);
  const confirmed=await Promise.all([call(mc,'stage-discussion-confirm',{...participation,requestId:'once'}),call(mc,'stage-discussion-confirm',{...participation,requestId:'once'})]);
  assert.equal(confirmed[0].completionId,confirmed[1].completionId);assert.equal(await db.BubV2StageProgress.countDocuments({stage:'DISCUSSION'}),1);
  await assert.rejects(call(mc,'stage-discussion-confirm',{...participation,text:'Attempt to replace the original confirmation note.'}),/already confirmed/);
  let snapshot=await view();assert.equal(v2StageState(snapshot.stages,'a').discussion.id,confirmed[0].completionId);assert.equal(snapshot.stages.records[0].text,undefined);
  assert.ok((await view(mc)).stages.records[0].text);assert.deepEqual((await view(b)).stages.records,[]);
  const examples=v2DailyFixture().examples;
  for(let index=0;index<2;index++){
   const exampleId=examples[index].id,review={exampleId,publicationKey:'not-published',text:`I learned how to check my findings independently in example ${index+1}.`};
   await assert.rejects(call(mc,'practice-review-submit',review),e=>e.status===403);
   await assert.rejects(call(a,'practice-review-submit',review),/Wait for your released/);
   await call(mc,'daily-release',{groupId:group._id,stage:`EXAMPLE_${index+1}`},185+index*10);
   if(index===1){
    // Temporary testing may release both examples together. Reading and submitting
    // must use the same releases, without introducing a new ten-minute wait.
    await db.BubV2Run.updateOne({_id:runId},{$set:{testingTime:{enabled:true,enabledAt:at(209),expiresAt:at(500),enabledBy:'fixture',reason:'Test simultaneous example releases.'}}});
    await db.BubV2DailyRelease.updateMany({...scope,groupId:group._id,stage:{$in:['EXAMPLE_1','EXAMPLE_2']}},{$set:{at:at(210)}});
   }
   await assert.rejects(call(a,'practice-review-submit',review),/MC to publish/);
   await call(mc,'daily-teaching-save',{exampleId,revision:0,draft:{...blankV2Demo(),understanding:'My published demonstration explanation.',chatLink:index?'':'https://chatgpt.com/share/teaching'}});
   await call(mc,'daily-teaching-publish',{exampleId,revision:1});
   snapshot=await view();assert.equal(v2StageState(snapshot.stages,'a').practice,false);
   await assert.rejects(call(a,'practice-review-submit',review),/published example changed/);
   review.publicationKey=snapshot.stages.publications.find(row=>row.exampleId===exampleId).key;
   await assert.rejects(call(a,'practice-review-submit',{...review,text:'too short'}),/takeaway/);
   const result=await call(a,'practice-review-submit',review);assert.equal((await call(a,'practice-review-submit',review)).completionId,result.completionId);
   snapshot=await view();assert.equal(v2StageState(snapshot.stages,'a').practice,index===1);
   assert.equal(Boolean(confirmedMapTask(snapshot,'a','practice-review-submit',review,result)),index===1);
   if(!index){
    await call(mc,'daily-teaching-save',{exampleId,revision:2,draft:{...blankV2Demo(),understanding:'An updated publication after the learner submitted.',chatLink:'https://chatgpt.com/share/teaching'}});await call(mc,'daily-teaching-publish',{exampleId,revision:3});
    assert.equal((await call(a,'practice-review-submit',review)).completionId,result.completionId);
   }
  }
  const state=v2StageState((await view()).stages,'a');assert.equal(state.practice,true);assert.equal(state.reviews[0].text.includes('independently'),true);
  await db.BubV2Group.updateOne({_id:group._id},{$set:{commanderId:'other'}});
  await assert.rejects(call(mc,'stage-discussion-confirm',participation),e=>e.status===404||e.status===403);
  assert.equal(v2StageState((await view(other)).stages,'a').practice,true);
  const second=groups.find(row=>row.members.includes('b'));
  await db.BubV2Group.updateOne({_id:group._id},{$pull:{members:'a'}});await db.BubV2Group.updateOne({_id:second._id},{$push:{members:'a'}});await db.BubV2Enrollment.updateOne({...scope,userId:'a'},{$set:{groupId:second._id}});
  assert.equal(v2StageState((await view()).stages,'a').practice,true);
  assert.equal(await protect(),before);
 });}finally{await connection.dropDatabase();await connection.close();}
});

test('map ticks and progression need own saved stage evidence; later attempts remain accessible',()=>{
 const d={day:{contentVersion:1,learners:[{userId:'a',contentVersion:1,clockAt:'yes',handbookAckAt:'yes',sodAckAt:'yes'}]},enrollments:[{userId:'a',groupId:'g'}],groups:[{id:'g',members:['a']}],discovery:{attempts:[{userId:'a',startedAt:'yes',submittedAt:'yes'}]},forest:{timing:{canParticipate:true},content:{discussionGuide:'Released guide'},releases:[{groupId:'g',stage:'FOREST'}],responses:['NETWORK','CACHE','CONNECTION'].map(activity=>({userId:'a',activity,originalId:activity}))},daily:{examples:[{id:'one'},{id:'two'}],quiz:{},attempts:[]},completion:{canEod:true}};
 let journey=playerJourney(d,'a');assert.equal(journey.complete[8],false);assert.equal(forestMapState(journey,d).find(row=>row.id==='discussion').complete,false);assert.equal(journey.activeTopic,'DISCUSSION');
 d.stages={records:[{id:'other',userId:'b',stage:'DISCUSSION',completedAt:'yes'}]};assert.equal(playerJourney(d,'a').discussionComplete,false);
 d.stages.records.push({id:'discussion',userId:'a',stage:'DISCUSSION',completedAt:'yes'});journey=playerJourney(d,'a');assert.equal(journey.active,8);assert.equal(forestMapState(journey,d).find(row=>row.id==='discussion').complete,true);
 d.stages.records.push({id:'first',userId:'a',stage:'PRACTICE_1',completedAt:'yes'});assert.equal(playerJourney(d,'a').complete[8],false);
 d.stages.records.push({id:'second',userId:'a',stage:'PRACTICE_2',completedAt:'yes'});journey=playerJourney(d,'a');assert.equal(journey.complete[8],true);assert.equal(journey.active,9);
 journey.unlocked[9]=false;assert.deepEqual(nextMapCheckpoint(journey,d,'a',8),{step:8});
 d.stages.records=[];d.daily.attempts=[{userId:'a',startedAt:'yes',submittedAt:'yes'}];journey=playerJourney(d,'a');assert.equal(journey.active,10);assert.equal(journey.unlocked[9],true);assert.equal(journey.complete[8],false);
});
