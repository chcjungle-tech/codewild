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
const runId='1856af7dba4022a37637655ee0a74814c060d760171a1a8de28c3ffe078e3b1c',scope={runId,cohortId:'alpha'};
const hash=value=>createHash('sha256').update(BSON.serialize({value})).digest('hex');
const client=new MongoClient(process.env.MASTER_MONGODB_URI||process.env.MONGODB_URI,{...mongoNetworkOptions(),serverSelectionTimeoutMS:10000});
try{
 await client.connect();const registry=client.db(process.env.MASTER_DB_NAME||'jungle_platform').collection('colleges');
 const college=await registry.findOne({_id:'980544aa-d457-4358-a2b4-288eedf00ef3',slug:'college-for-test',status:'ACTIVE'});assert.equal(college?.dbName,'codewild');assert.equal(college.connectionProfile,'LEGACY');assert.equal(await registry.countDocuments({dbName:college.dbName}),1);
 const db=client.db(college.dbName),c=n=>db.collection('cwBubV2'+n),run=await c('Run').findOne({_id:runId,cohortId:'alpha',state:{$ne:'DELETED'}});
 assert.equal(run?.name,'VOW Day 1');assert.equal(run.timingPolicy,'scheduled-player-openings-v1');assert.ok(!run.testingTime?.enabled,'Testing mode already enabled; inspect before replacing it');
 const day=await c('Day').findOne(scope),content=await c('ContentRevision').findOne({...scope,contentVersion:day?.contentVersion});assert.equal(day.contentVersion,2);assert.equal(day.approval?.contentVersion,2);assert.ok(['APPROVED','OPEN'].includes(day.state));
 assert.deepEqual(content.content.schedule,{date:'2026-12-26',startTime:'11:40',timeZone:'Asia/Kolkata'});
 const groups=await c('Group').find(scope).toArray();assert.equal(groups.length,6);assert.ok(groups.every(g=>g.commanderId==='usr_mc01'));assert.equal(await c('AdvanceRelease').countDocuments(scope),50);
 const protectedNames=['Account','Ledger','Enrollment','Group','LearnerDay','DiscoveryAttempt','DiscoveryRevision','DiscoveryEvent','DiscoveryReview','GenreChoices','ForestResponse','ForestEvidence','ForestDiscovery','ForestEvent','DailyAttempt','DailyRevision','DailySession','QuestEntry','Eod','Mastery','RewardState','AdvanceRelease','ContentRevision','ForestPack','ForestContent','DailyPack','DailyContent'];
 const before=Object.fromEntries(await Promise.all(protectedNames.map(async n=>[n,await c(n).find(scope).sort({_id:1}).toArray()]))),users=await db.collection('users').find().sort({_id:1}).toArray();
 const rule={enabled:true,enabledAt:new Date(),expiresAt:new Date('2026-12-26T18:29:59.999Z'),enabledBy:'operator:user-request',reason:'User requested removal of clock timings and waits for everyone in the current college-for-test session for temporary testing. Keep required work, MC releases, browser approval and account rules.'};assert.ok(rule.expiresAt>rule.enabledAt);
 const operationId=randomUUID(),backup=resolve('.data/operations/college-for-test-untimed',operationId);await mkdir(backup,{recursive:true});await writeFile(join(backup,'before.bson'),BSON.serialize({run,day,content,records:before,userRecordsHash:hash(users)}),{flag:'wx',mode:0o600});
 await inCollege('college-for-test',async()=>{
  const mc=await models.User.findById('usr_mc01').lean(),aarav=await models.User.findById('usr_g01').lean();assert.equal(mc?.role,'MISSION_COMMANDER');assert.equal(aarav?.name,'Aarav Patel');await bubV2Identity(mc);
  const session=client.startSession();try{await session.withTransaction(async()=>{
   assert.equal(hash(await c('Run').findOne({_id:runId},{session})),hash(run),'Session changed during preflight');
   await c('Run').updateOne({_id:runId,cohortId:'alpha'},{$set:{testingTime:rule}},{session});
   await db.collection('cwBubV2OperatorTestingTime').insertOne({_id:operationId,...scope,actorId:rule.enabledBy,at:rule.enabledAt,reason:rule.reason,before:run.testingTime||null,after:rule,backup},{session});
  },{readConcern:{level:'snapshot'},writeConcern:{w:'majority'}});}finally{await session.endSession();}
  await bubV2Action(mc,'day-open',{runId,contentVersion:2});
  const view=await bubV2Snapshot(aarav,{runId}),staff=await bubV2Snapshot(mc,{runId});
  assert.equal(view.testingTime?.active,true);assert.equal(staff.testingTime?.active,true);assert.equal(view.day.canParticipate,true);assert.ok(view.day.sod);assert.equal(view.forest.timing.timingDisabled,true);assert.equal(view.daily.timingDisabled,true);
  assert.equal(staff.forest.groups.length,6);assert.ok(staff.forest.groups.every(g=>g.releases.some(r=>r.stage==='FOREST')&&g.releases.some(r=>r.stage==='CONNECTION')));
  for(const n of protectedNames)assert.equal(hash(await c(n).find(scope).sort({_id:1}).toArray()),hash(before[n]),`${n} changed during enablement; inspect concurrent activity`);
  assert.equal(hash(await db.collection('users').find().sort({_id:1}).toArray()),hash(users),'V1 users changed');
  const result={college:'college-for-test',session:run.name,testingMode:'UNTIMED',allTeams:groups.length,learners:before.Enrollment.length,expiresAt:rule.expiresAt,dayState:view.day.state,sodAvailable:true,forestAndConnectionAuthorizedForAllTeams:true,groupOriginalsAndBrowserApprovalStillRequired:true,playerProgressUnchanged:true,balancesUnchanged:true,version1UsersUnchanged:true,backup};
  await writeFile(join(backup,'result.json'),JSON.stringify(result,null,2),{flag:'wx',mode:0o600});console.log(JSON.stringify(result,null,2));
 });
}catch(e){console.error('Testing mode operation stopped: '+(e.message||e.name));process.exitCode=1;}finally{await closeCollegeConnections();await client.close();}
