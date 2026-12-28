import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import {randomUUID} from 'node:crypto';
import {models,createModels} from '../lib/db.js';
import {runWithCollege} from '../lib/college-context.js';
import {bubV2Models} from '../lib/bub-v2-models.js';
import {prepareBubV2,bubV2Action,bubV2Snapshot} from '../lib/bub-v2-foundation.js';
import {normaliseV2Demo,blankV2Demo} from '../lib/bub-v2-demo.js';
import {v2DemoFlow,v2DemoFinishIssues} from '../lib/bub-v2-demo-rules.js';
import {v2ContentFixture,v2DailyFixture} from './bub-v2-content-fixture.mjs';

test('Demo drafts accept normal and shared ChatGPT links without fetching them',()=>{
 assert.equal(normaliseV2Demo({...blankV2Demo(),chatLink:'[chat](https://chatgpt.com/c/example-123)'}).chatLink,'https://chatgpt.com/c/example-123');
 assert.equal(normaliseV2Demo({...blankV2Demo(),chatLink:'https://chatgpt.com/share/example-123'}).chatLink,'https://chatgpt.com/share/example-123');
 assert.throws(()=>normaliseV2Demo({...blankV2Demo(),chatLink:'javascript:alert(1)'}),/HTTPS/);
 assert.throws(()=>normaliseV2Demo({...blankV2Demo(),acceptedAnswers:['secret']}),/Unknown/);
});
test('Discovery requires a GPT link; Forest requires understanding but allows no link',()=>{
 const written={...blankV2Demo(),understanding:'My researched explanation and own example.'};
 assert.equal(v2DemoFlow(0).id,'DISCOVERY');assert.equal(v2DemoFlow(1).id,'FOREST');
 assert.match(v2DemoFinishIssues(written,0).join(' '),/ChatGPT conversation link/);
 assert.deepEqual(v2DemoFinishIssues(written,1),[]);
 assert.match(v2DemoFinishIssues(blankV2Demo(),1).join(' '),/understanding/);
 assert.deepEqual(v2DemoFinishIssues({...written,chatLink:'https://chatgpt.com/c/research'},0),[]);
 assert.throws(()=>normaliseV2Demo({...written,chatLink:'https://another-site.invalid/chat'}),/HTTPS ChatGPT/);
});

test('MC demos preserve private drafts, publish copies, enforce scope and finish once without changing progress or balances',{skip:!process.env.TEST_MONGODB_URI,timeout:120000},async()=>{
 const connection=await mongoose.createConnection(process.env.TEST_MONGODB_URI,{dbName:`v2_demo_${Date.now()}`}).asPromise();
 try{await runWithCollege({college:{_id:'demo-fixture'},connection,models:createModels(connection)},async()=>{
  const db=await bubV2Models();await Promise.all([models.User,models.Cohort,models.DayOneRecord,...Object.values(db)].map(model=>model.init()));
  const make=(id,role)=>({_id:id,name:id,email:`${id}@demo.invalid`,role,cohortId:'class',rewardVersion:2});
  const cc=make('cc','CENTRE_COMMAND'),mc=make('mc','MISSION_COMMANDER'),other=make('other','MISSION_COMMANDER'),p=make('p','GAMER'),q=make('q','GAMER');
  await models.User.insertMany([cc,mc,other,p,q]);await models.Cohort.create({_id:'class',name:'Demo fixture',college:'Fixture',startDate:'2026-12-17'});
  await models.DayOneRecord.create({_id:'v1',cohortId:'class',userId:'p',data:{keep:'unchanged'}});
  const at=n=>new Date(Date.parse('2026-12-17T03:30:00Z')+n*60000);
  const runId=(await prepareBubV2(cc,{runKey:'demo',name:'Demo classroom',reason:'Test demonstration work in isolation.',groups:[{id:'a',name:'Team A',members:['p'],commanderId:'mc'},{id:'b',name:'Team B',members:['q'],commanderId:'other'}]},at(-30))).programme.id;
  const call=(actor,action,body={},minute=185)=>bubV2Action(actor,action,{runId,contentVersion:1,...(action.startsWith('daily-')?{packVersion:1,requestId:randomUUID()}:{}),...body},at(minute));
  const view=(actor,minute=190)=>bubV2Snapshot(actor,{runId},at(minute));
  await call(cc,'content-save',{contentVersion:0,content:v2ContentFixture()},-20);await call(cc,'content-approve',{reviewed:true,reason:'Approve Day 1 for teaching.'},-10);await call(mc,'day-open',{},0);
  await call(cc,'daily-content-save',{packVersion:0,content:v2DailyFixture()},180);await call(cc,'daily-content-approve',{reviewed:true,reason:'Approve the teaching examples and questions.'},180);
  const group=(await view(mc)).groups[0].id,otherGroup=(await view(other)).groups[0].id,exampleId=v2DailyFixture().examples[0].id;
  const base={groupId:group,exampleId,revision:0},draft={prompt:'PRIVATE research prompt',notes:'PRIVATE source notes',understanding:'An explanation in my own words.',chatLink:'https://chatgpt.com/c/example-123'};
  const protect=async()=>JSON.stringify(await Promise.all([models.User.find().sort({_id:1}).lean(),models.DayOneRecord.find().lean(),db.BubV2Account.find().sort({_id:1}).lean(),db.BubV2Ledger.find().sort({_id:1}).lean(),db.BubV2LearnerDay.find().lean()]));const before=await protect();
  await assert.rejects(call(p,'daily-demo-save',{...base,draft}),e=>e.status===403);
  await assert.rejects(call(cc,'daily-demo-save',{...base,draft}),e=>e.status===403);
  await assert.rejects(call(other,'daily-demo-save',{...base,draft}),e=>e.status===404);
  await assert.rejects(call(mc,'daily-demo-save',{...base,groupId:otherGroup,draft}),e=>e.status===404);
  const receipt=await call(mc,'daily-demo-save',{...base,draft},180);assert.equal(receipt.revision,1);
  assert.equal(JSON.stringify((await view(p)).daily).includes('PRIVATE'),false);
  await assert.rejects(call(mc,'daily-demo-start',{...base,revision:1}),/worked example to open/);
  await db.BubV2ForestRelease.create({_id:'discussion',cohortId:'class',runId,programmeId:'codewild-bub-v2',programmeVersion:2,packVersion:1,groupId:group,stage:'DISCUSSION',actorId:'mc',at:at(170)});
  await call(mc,'daily-release',{groupId:group,stage:'EXAMPLE_1'});
  const start={...base,revision:1,requestId:'start-demo-once'};await call(mc,'daily-demo-start',start);await call(mc,'daily-demo-start',start);
  assert.equal(await db.BubV2DemoEvent.countDocuments({action:'daily-demo-start'}),1);
  await assert.rejects(call(mc,'daily-demo-finish',{...base,revision:2}),/Share the latest/);
  await call(mc,'daily-demo-share',{...base,revision:2});
  let publicDemo=(await view(p)).daily.demonstrations[0];assert.equal(publicDemo.draft,undefined);assert.equal(publicDemo.shared.notes,draft.notes);assert.equal(publicDemo.shared.chatLink,draft.chatLink);
  assert.equal((await view(q)).daily.demonstrations.length,0);
  const changed={...draft,notes:'NEW PRIVATE notes'};await call(mc,'daily-demo-save',{...base,revision:3,draft:changed});
  assert.equal((await view(p)).daily.demonstrations[0].shared.notes,draft.notes);
  await assert.rejects(call(mc,'daily-demo-share',{...base,revision:3}),/newer demonstration/);
  await assert.rejects(call(mc,'daily-demo-finish',{...base,revision:4}),/Share the latest/);
  await call(mc,'daily-demo-share',{...base,revision:4});
  const finish={...base,revision:5,requestId:'finish-demo-once'};await Promise.all([call(mc,'daily-demo-finish',finish),call(mc,'daily-demo-finish',finish)]);
  publicDemo=(await view(p)).daily.demonstrations[0];assert.ok(publicDemo.finishedAt);assert.equal(publicDemo.shared.notes,changed.notes);
  assert.equal(await db.BubV2DemoEvent.countDocuments({action:'daily-demo-finish'}),1);
  await assert.rejects(call(mc,'daily-demo-save',{...base,revision:6,draft}),/finished/);
  // Example two follows Forest and can finish with no chat link at all.
  const second={...base,exampleId:v2DailyFixture().examples[1].id,revision:0},forestDraft={...draft,chatLink:''};
  await call(mc,'daily-release',{groupId:group,stage:'EXAMPLE_2'},195);
  await call(mc,'daily-demo-save',{...second,draft:forestDraft},195);
  await call(mc,'daily-demo-start',{...second,revision:1},195);
  await call(mc,'daily-demo-share',{...second,revision:2},195);
  await call(mc,'daily-demo-finish',{...second,revision:3},195);
  const secondPublic=(await view(p,196)).daily.demonstrations.find(row=>row.exampleId===second.exampleId);
  assert.ok(secondPublic.finishedAt);assert.equal(secondPublic.shared.chatLink,'');assert.equal(secondPublic.shared.understanding,forestDraft.understanding);
  // The same omission is rejected by the service for Discovery, even after sharing.
  await db.BubV2ForestRelease.create({_id:'discussion-b',cohortId:'class',runId,programmeId:'codewild-bub-v2',programmeVersion:2,packVersion:1,groupId:otherGroup,stage:'DISCUSSION',actorId:'other',at:at(170)});
  await call(other,'daily-release',{groupId:otherGroup,stage:'EXAMPLE_1'});
  const otherBase={...base,groupId:otherGroup};
  await call(other,'daily-demo-save',{...otherBase,draft:forestDraft});
  await call(other,'daily-demo-start',{...otherBase,revision:1});
  await call(other,'daily-demo-share',{...otherBase,revision:2});
  await assert.rejects(call(other,'daily-demo-finish',{...otherBase,revision:3}),/Example 1 follows Discovery/);
  assert.equal(await protect(),before);assert.equal(await db.BubV2DailyAttempt.countDocuments(),0);
 });}finally{await connection.dropDatabase();await connection.close();}
});
