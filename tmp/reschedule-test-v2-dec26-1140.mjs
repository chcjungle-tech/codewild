// Explicit test-session timeline amendment, backed up and recorded separately.
import assert from 'node:assert/strict';
import {MongoClient,BSON} from 'mongodb';
import {createHash,randomUUID} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {mongoNetworkOptions} from '../lib/mongo-network.js';
import {inCollege,closeCollegeConnections} from '../lib/college-registry.js';
import {models} from '../lib/db.js';
import {bubV2Identity} from '../lib/bub-v2-access.js';
import {bubV2Action,bubV2Snapshot} from '../lib/bub-v2-foundation.js';
import {v2Schedule,v2ContentReadiness} from '../lib/bub-v2-content-rules.js';
const runId='1856af7dba4022a37637655ee0a74814c060d760171a1a8de28c3ffe078e3b1c',userId='usr_g01',scope={runId,cohortId:'alpha'};
const hash=value=>createHash('sha256').update(BSON.serialize({value})).digest('hex');
const clone=value=>BSON.deserialize(BSON.serialize({value})).value;
const client=new MongoClient(process.env.MASTER_MONGODB_URI||process.env.MONGODB_URI,{...mongoNetworkOptions(),serverSelectionTimeoutMS:10000});
try{
 await client.connect();const registry=client.db(process.env.MASTER_DB_NAME||'jungle_platform').collection('colleges');
 const college=await registry.findOne({_id:'980544aa-d457-4358-a2b4-288eedf00ef3',slug:'college-for-test',status:'ACTIVE'});
 assert.equal(college?.dbName,'codewild');assert.equal(college.connectionProfile,'LEGACY');assert.equal(await registry.countDocuments({dbName:college.dbName}),1);
 const db=client.db(college.dbName),c=n=>db.collection('cwBubV2'+n);
 const run=await c('Run').findOne({_id:runId,cohortId:'alpha',state:{$ne:'DELETED'}});assert.equal(run?.name,'VOW Day 1');assert.equal(run.timingPolicy,'scheduled-player-openings-v1');
 const names=(await db.listCollections({name:/^cwBubV2/}).toArray()).map(row=>row.name),before=Object.fromEntries(await Promise.all(names.map(async name=>[name,await db.collection(name).find(scope).sort({_id:1}).toArray()])));
 const day=before.cwBubV2Day[0],rev=before.cwBubV2ContentRevision.find(row=>row.contentVersion===day?.contentVersion),attempt=before.cwBubV2DiscoveryAttempt.find(row=>row.userId===userId);
 assert.equal(day?.state,'OPEN');assert.equal(day.contentVersion,2);assert.equal(day.approval?.contentVersion,2);
 assert.deepEqual(rev.content.schedule,{date:'2026-12-24',startTime:'16:00',timeZone:'Asia/Kolkata'});
 assert.ok(attempt?.submittedAt&&attempt.submissionId,'Expected saved Discovery submission');assert.equal(+attempt.deadline-+attempt.startedAt,90*60000);
 assert.equal(before.cwBubV2LearnerDay.length,1);assert.equal(before.cwBubV2LearnerDay[0].userId,userId);
 for(const n of ['DailyAttempt','DailyRelease','QuestEntry','QuestRelease','CompletionGroup','Eod','RewardState'])assert.equal((before['cwBubV2'+n]||[]).length,0,`${n} requires a separate dependency review`);
 assert.ok(before.cwBubV2DiscoveryAttempt.every(row=>row.userId===userId));assert.ok(before.cwBubV2ForestResponse.every(row=>row.userId===userId));
 assert.equal(before.cwBubV2AdvanceRelease.length,50);assert.equal(before.cwBubV2AdvanceRelease.find(row=>row.stage==='SOD'&&row.groupId==='*')?._id,day.sod.id);
 const newContent=clone(rev.content);newContent.schedule={date:'2026-12-26',startTime:'11:40',timeZone:'Asia/Kolkata'};assert.deepEqual(v2ContentReadiness(newContent),[]);
 const oldSchedule=v2Schedule(rev.content),schedule=v2Schedule(newContent),delta=Date.parse(schedule.startAt)-Date.parse(oldSchedule.startAt);
 assert.ok(new Date()<new Date(schedule.endAt));assert.equal(delta,(43*60+40)*60000);
 const expected=clone(before),shift=value=>value instanceof Date?new Date(+value+delta):new Date(Date.parse(value)+delta).toISOString();
 const fields={LearnerDay:['clockAt','handbookViewedAt','handbookAckAt','sodViewedAt','sodAckAt'],DiscoveryAttempt:['questionChosenAt','freshChatDeclaredAt','missionAckAt','startedAt','deadline','submittedAt'],DiscoveryRevision:['at'],ForestResponse:['originalAt','latestRevisionAt'],ForestEvidence:['at'],ForestDiscovery:['at'],DayEvent:['at'],DiscoveryEvent:['at'],ForestEvent:['at']};
 for(const [name,keys]of Object.entries(fields))for(const row of expected['cwBubV2'+name]||[]){if(row.userId!==userId)continue;for(const key of keys)if(row[key])row[key]=shift(row[key]);
  if(['DiscoveryEvent','ForestEvent'].includes(name)&&row.receipt)for(const key of ['at','startedAt','deadline'])if(row.receipt[key])row.receipt[key]=shift(row.receipt[key]);
 }
 for(const row of expected.cwBubV2GenreChoices)for(const claim of row.claims||[])if(claim.userId===userId&&claim.at)claim.at=shift(claim.at);
 for(const row of expected.cwBubV2ForestRelease)row.at=shift(row.at);
 const amendedRevision=expected.cwBubV2ContentRevision.find(row=>row._id===rev._id);amendedRevision.content=newContent;amendedRevision.contentHash=createHash('sha256').update(JSON.stringify(newContent)).digest('hex');
 const amendedDay=expected.cwBubV2Day[0];amendedDay.state='APPROVED';delete amendedDay.openedAt;delete amendedDay.openedBy;delete amendedDay.sod;amendedDay.fence=(amendedDay.fence||0)+1;
 const amendedAttempt=expected.cwBubV2DiscoveryAttempt.find(row=>row.userId===userId);assert.equal(+amendedAttempt.deadline-+amendedAttempt.startedAt,90*60000);assert.equal(amendedAttempt.submissionId,attempt.submissionId);assert.equal(hash(amendedAttempt.draft),hash(attempt.draft));
 const users=await db.collection('users').find().sort({_id:1}).toArray(),operationId=randomUUID(),backup=resolve('.data/operations/college-for-test-reschedule-dec26-1140',operationId);await mkdir(backup,{recursive:true});
 await writeFile(join(backup,'before.bson'),BSON.serialize({run,records:before,userRecordsHash:hash(users),oldSchedule,newSchedule:schedule,delta}),{flag:'wx',mode:0o600});
 await inCollege('college-for-test',async()=>{
  const mc=await models.User.findById('usr_mc01').lean(),aarav=await models.User.findById(userId).lean();assert.equal(aarav?.name,'Aarav Patel');assert.equal(mc?.role,'MISSION_COMMANDER');await bubV2Identity(mc);
  const session=client.startSession();try{await session.withTransaction(async()=>{
   for(const name of names)assert.equal(hash(await db.collection(name).find(scope,{session}).sort({_id:1}).toArray()),hash(before[name]),`${name} changed during preflight`);
   for(const name of names)for(let i=0;i<before[name].length;i++){if(hash(before[name][i])===hash(expected[name][i]))continue;
    const result=await db.collection(name).replaceOne({...scope,_id:before[name][i]._id},expected[name][i],{session});assert.equal(result.modifiedCount,1);
   }
   for(const name of names)assert.equal(hash(await db.collection(name).find(scope,{session}).sort({_id:1}).toArray()),hash(expected[name]),`${name} differs from the approved timeline amendment`);
   await db.collection('cwBubV2OperatorScheduleAmendment').insertOne({_id:operationId,...scope,actorId:'operator:user-request',at:new Date(),reason:'User confirmed 26 December 2026 11:40 AM IST and requested alignment of Aarav existing timer with the new session, preserving his work. Shift scoped test gameplay timestamps by the exact schedule delta; retain all MC authorizations, account balances and ledger.',oldSchedule,newSchedule:schedule,shiftMilliseconds:delta,userId,backup,preservedSubmissionId:attempt.submissionId,preservedDiscoveryDurationMinutes:90},{session});
  },{readConcern:{level:'snapshot'},writeConcern:{w:'majority'}});}finally{await session.endSession();}
  if(new Date()>=new Date(schedule.startAt))await bubV2Action(mc,'day-open',{runId,contentVersion:2});
  const view=await bubV2Snapshot(aarav,{runId}),timed=view.discovery.attempts.find(row=>row.userId===userId);
  assert.equal(view.day.schedule.startAt,schedule.startAt);assert.equal(view.day.schedule.endAt,schedule.endAt);assert.ok(timed?.submittedAt);assert.equal(+new Date(timed.deadline),+amendedAttempt.deadline);
  assert.equal(hash(await db.collection('users').find().sort({_id:1}).toArray()),hash(users),'Version 1 users changed');
  for(const n of ['Account','Ledger','Enrollment','Group','AdvanceRelease','ForestPack','ForestContent','DailyPack','DailyContent'])assert.equal(hash(await c(n).find(scope).sort({_id:1}).toArray()),hash(before['cwBubV2'+n]));
  const result={college:'college-for-test',session:run.name,date:'2026-12-26',startTime:'11:40',endTime:'15:40',timeZone:'Asia/Kolkata',dayState:view.day.state,player:'Aarav Patel',discoveryStartedAt:amendedAttempt.startedAt,discoveryDeadline:amendedAttempt.deadline,discoverySubmittedAt:amendedAttempt.submittedAt,discoveryAlreadySubmitted:true,discoveryDurationMinutes:90,savedWorkAndSubmissionPreserved:true,balancesUnchanged:true,mcAuthorizationsPreserved:50,version1UsersUnchanged:true,backup};
  await writeFile(join(backup,'result.json'),JSON.stringify(result,null,2),{flag:'wx',mode:0o600});console.log(JSON.stringify(result,null,2));
 });
}catch(e){console.error('Timeline amendment stopped: '+(e.message||e.name));process.exitCode=1;}finally{await closeCollegeConnections();await client.close();}
