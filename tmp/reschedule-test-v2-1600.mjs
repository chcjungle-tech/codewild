// One explicit user-authorized schedule amendment; never resets player work.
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
import {bubV2Models} from '../lib/bub-v2-models.js';
import {v2Schedule,v2ContentReadiness} from '../lib/bub-v2-content-rules.js';
const target={collegeId:'980544aa-d457-4358-a2b4-288eedf00ef3',slug:'college-for-test',runId:'1856af7dba4022a37637655ee0a74814c060d760171a1a8de28c3ffe078e3b1c',cohortId:'alpha'};
const scope={runId:target.runId,cohortId:target.cohortId},amendmentId=randomUUID(),reason='User requested the current college-for-test V2 Day 1 start be changed to 4:00 PM IST on 24 December 2026 for unit testing, with existing work and balances preserved and assigned-MC release authorization.';
const hash=value=>createHash('sha256').update(BSON.serialize({value})).digest('hex');
const client=new MongoClient(process.env.MASTER_MONGODB_URI||process.env.MONGODB_URI,{...mongoNetworkOptions(),serverSelectionTimeoutMS:10000});
try{
 await client.connect();
 const college=await client.db(process.env.MASTER_DB_NAME||'jungle_platform').collection('colleges').findOne({_id:target.collegeId,slug:target.slug,status:'ACTIVE'});
 assert.equal(college?.dbName,'codewild');assert.equal(college.connectionProfile,'LEGACY');
 assert.equal(await client.db(process.env.MASTER_DB_NAME||'jungle_platform').collection('colleges').countDocuments({dbName:college.dbName}),1);
 const db=client.db(college.dbName),c=n=>db.collection('cwBubV2'+n);
 const run=await c('Run').findOne({_id:target.runId,cohortId:target.cohortId,state:{$ne:'DELETED'}});assert.equal(run?.name,'VOW Day 1');assert.equal(run.timingPolicy,'scheduled-player-openings-v1');
 const day=await c('Day').findOne(scope),revision=await c('ContentRevision').findOne({...scope,contentVersion:day?.contentVersion});
 assert.equal(day?.contentVersion,2);assert.equal(day?.state,'OPEN');assert.equal(day.approval?.contentVersion,2);assert.equal(revision.content.schedule.date,'2026-12-24');assert.equal(revision.content.schedule.startTime,'11:00');
 const groups=await c('Group').find(scope).toArray();assert.equal(groups.length,6);assert.ok(groups.every(g=>g.commanderId==='usr_mc01'));
 const advance=await c('AdvanceRelease').find(scope).toArray();assert.equal(advance.find(a=>a.stage==='SOD'&&a.groupId==='*')?._id,day.sod?.id,'Existing SOD ID must remain valid for preserved acknowledgements');
 const protectedNames=['Account','Ledger','Enrollment','Group','LearnerDay','DiscoveryAttempt','GenreChoices','ForestResponse','ForestEvidence','DailyAttempt','DailyRevision','DailySession','QuestEntry','Eod','Mastery','RewardState'];
 const protectedData=Object.fromEntries(await Promise.all(protectedNames.map(async n=>[n,await c(n).find(scope).sort({_id:1}).toArray()]))),users=await db.collection('users').find().sort({_id:1}).toArray();
 assert.ok(protectedData.DiscoveryAttempt.every(a=>!a.startedAt&&!a.deadline));assert.equal(protectedData.DailyAttempt.length,0);
 for(const n of ['ForestRelease','DailyRelease','QuestRelease','CompletionGroup'])assert.equal(await c(n).countDocuments(scope),0,`Existing ${n} requires a separate timed-progress migration`);
 const amended=structuredClone(revision.content);amended.schedule={...amended.schedule,date:'2026-12-24',startTime:'16:00',timeZone:'Asia/Kolkata'};assert.deepEqual(v2ContentReadiness(amended),[]);const schedule=v2Schedule(amended);assert.ok(new Date()<new Date(schedule.endAt));
 const backup=resolve('.data/operations/college-for-test-reschedule-2026-12-24-1600',amendmentId);await mkdir(backup,{recursive:true});
 await writeFile(join(backup,'before.bson'),BSON.serialize({college,run,day,revision,advance,protectedData,userRecordsHash:hash(users)}),{flag:'wx',mode:0o600});
 await inCollege(target.slug,async()=>{
  const mc=await models.User.findById('usr_mc01').lean();assert.equal(mc?.role,'MISSION_COMMANDER');assert.equal(mc.name,'Commander Vikramaditya');await bubV2Identity(mc);
  const session=client.startSession();
  try{await session.withTransaction(async()=>{
   const currentDay=await c('Day').findOne({...scope,contentVersion:2},{session}),currentRevision=await c('ContentRevision').findOne({_id:revision._id},{session});
   assert.equal(hash(currentDay),hash(day),'Day changed during preflight');assert.equal(hash(currentRevision),hash(revision),'Content changed during preflight');
   assert.equal(await c('DiscoveryAttempt').countDocuments({...scope,startedAt:{$exists:true}},{session}),0);assert.equal(await c('DailyAttempt').countDocuments(scope,{session}),0);
   await c('ContentRevision').updateOne({_id:revision._id,contentVersion:2,contentHash:revision.contentHash},{$set:{content:amended,contentHash:createHash('sha256').update(JSON.stringify(amended)).digest('hex')}},{session});
   const changed=await c('Day').updateOne({_id:day._id,contentVersion:2,fence:day.fence},{$set:{state:'APPROVED'},$unset:{openedAt:'',openedBy:'',sod:''},$inc:{fence:1}},{session});assert.equal(changed.modifiedCount,1);
   await db.collection('cwBubV2OperatorScheduleAmendment').insertOne({_id:amendmentId,...scope,programmeId:run.programmeId,programmeVersion:2,actorId:'operator:user-request',reason,at:new Date(),beforeSchedule:revision.content.schedule,afterSchedule:amended.schedule,backup,previousRevisionHash:hash(revision),previousDay:day,preservedContentVersion:2,preservedPlayerWork:true},{session});
  },{readConcern:{level:'snapshot'},writeConcern:{w:'majority'}});}finally{await session.endSession();}
  const v2=await bubV2Models(),daily=await v2.BubV2DailyPack.findOne(scope).lean(),forest=await v2.BubV2ForestPack.findOne(scope).lean();
  const stages=['DAY_OPEN','SOD'];if(daily&&['APPROVED','RELEASED'].includes(daily.state))stages.push('EXAMPLE_1','EXAMPLE_2','QUIZ','QUEST','EOD');if(forest&&['APPROVED','RELEASED'].includes(forest.state))stages.push('FOREST','CONNECTION','DISCUSSION');
  const release=await bubV2Action(mc,'advance-release',{runId:run._id,contentVersion:2,dailyVersion:daily?.packVersion,forestVersion:forest?.packVersion,requestId:randomUUID(),stages,groupIds:groups.map(g=>g._id)});
  // Persist the same projection used by the regular MC/day-open operation.
  await bubV2Action(mc,'day-open',{runId:run._id,contentVersion:2});
  const mcView=await bubV2Snapshot(mc,{runId:run._id}),aarav=await models.User.findById('usr_g01').lean(),playerView=await bubV2Snapshot(aarav,{runId:run._id});
  assert.equal(playerView.day.schedule.startAt,schedule.startAt);assert.equal(playerView.day.schedule.endAt,schedule.endAt);assert.equal(playerView.day.state,'OPEN');assert.equal(playerView.day.canParticipate,true);
  if(new Date()<new Date(schedule.sodAvailableAt))assert.equal(playerView.day.sod,null);
  assert.equal(hash(await db.collection('users').find().sort({_id:1}).toArray()),hash(users),'V1 user records changed');
  for(const n of protectedNames)assert.equal(hash(await c(n).find(scope).sort({_id:1}).toArray()),hash(protectedData[n]),`${n} changed`);
  const result={college:target.slug,session:run.name,runId:run._id,date:amended.schedule.date,startTime:'16:00',endTime:'20:00',timeZone:'Asia/Kolkata',state:playerView.day.state,canCheckIn:playerView.day.canParticipate,sodAt:schedule.sodAvailableAt,mc:mc.name,mcAuthorizedStages:release.stages,groups:groups.length,forestNeedsCcApproval:!forest,playerProgressAndBalancesUnchanged:true,version1UsersUnchanged:true,backup,amendmentId};
  await writeFile(join(backup,'result.json'),JSON.stringify(result,null,2),{flag:'wx',mode:0o600});console.log(JSON.stringify(result,null,2));
 });
}catch(e){console.error('Schedule operation stopped: '+(e.message||e.name));process.exitCode=1;}finally{await closeCollegeConnections();await client.close();}
