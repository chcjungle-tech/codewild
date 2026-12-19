// User-authorized test-college operation. Uses normal role/permission/time gates.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import mongoose from 'mongoose';
import {MongoClient} from 'mongodb';
import {mongoNetworkOptions} from '../lib/mongo-network.js';
import {globalCCWorkspace} from '../lib/global-cc.js';
import {closeCollegeConnections} from '../lib/college-registry.js';
import {runWithCollege} from '../lib/college-context.js';
import {bubV2Action,bubV2Snapshot} from '../lib/bub-v2-foundation.js';
import {bubV2Models} from '../lib/bub-v2-models.js';
import {v2ContentReadiness,v2Schedule} from '../lib/bub-v2-content-rules.js';
import {v2ForestReadiness} from '../lib/bub-v2-forest-rules.js';
import {v2DailyReadiness} from '../lib/bub-v2-daily-rules.js';
import {dueV2McReleases} from '../lib/bub-v2-mc-release-plan.js';

const apply=process.argv.includes('--apply'),watch=process.argv.includes('--watch');
const backup=resolve('.data/backups/college-for-test-progress-1797592744077-d397b83d-f639-46bd-8f24-320d83db4a92');
const output=resolve('.data/operations/test-college-day1-2026-12-19-1345');
const target={collegeId:'980544aa-d457-4358-a2b4-288eedf00ef3',slug:'college-for-test',cohortId:'alpha',runKey:'client-demo-2026-12-19-1345'};
const schedule={date:'2026-12-19',startTime:'13:45',timeZone:'Asia/Kolkata'};
let raw;
const save=async(name,data)=>{await mkdir(output,{recursive:true});await writeFile(join(output,name),JSON.stringify(data,null,2),{mode:0o600});};
async function source(name,manifest){const bytes=await readFile(join(backup,name+'.bson'));assert.equal(createHash('sha256').update(bytes).digest('hex'),manifest.collections.find(row=>row.name===name)?.sha256,'Backup content integrity mismatch');const rows=[];for(let i=0;i<bytes.length;){const size=bytes.readInt32LE(i);assert.ok(size>=5&&i+size<=bytes.length);rows.push(mongoose.mongo.BSON.deserialize(bytes.subarray(i,i+size)));i+=size;}return rows;}
try{
 const reset=JSON.parse(await readFile(join(backup,'reset-result.json'),'utf8'));assert.equal(reset.college,target.slug);assert.equal(reset.database,'codewild');
 const manifest=mongoose.mongo.BSON.deserialize(await readFile(join(backup,'manifest.bson')));
 raw=new MongoClient(process.env.MASTER_MONGODB_URI||process.env.MONGODB_URI,{...mongoNetworkOptions(),serverSelectionTimeoutMS:10000,maxPoolSize:2});await raw.connect();
 const college=await raw.db(process.env.MASTER_DB_NAME||'jungle_platform').collection('colleges').findOne({_id:target.collegeId,slug:target.slug,status:'ACTIVE'});assert.ok(college);assert.equal(college.dbName,reset.database);
 assert.equal(await raw.db(process.env.MASTER_DB_NAME||'jungle_platform').collection('colleges').countDocuments({dbName:college.dbName}),1);
 const [days,revisions,forestPacks,forestVersions,dailyPacks,dailyVersions,oldGroups]=await Promise.all(['cwBubV2Day','cwBubV2ContentRevision','cwBubV2ForestPack','cwBubV2ForestContent','cwBubV2DailyPack','cwBubV2DailyContent','cwBubV2Group'].map(name=>source(name,manifest)));
 const oldDay=days.find(row=>row.cohortId===target.cohortId);assert.ok(oldDay?.approval&&oldDay.approval.contentVersion===oldDay.contentVersion);
 const base=structuredClone(revisions.find(row=>row.runId===oldDay.runId&&row.contentVersion===oldDay.contentVersion).content);base.schedule=schedule;
 const fp=forestPacks.find(row=>row.runId===oldDay.runId),dp=dailyPacks.find(row=>row.runId===oldDay.runId);assert.ok(fp?.approval&&dp?.approval);
 const forest=forestVersions.find(row=>row.runId===oldDay.runId&&row.packVersion===fp.packVersion).content,daily=dailyVersions.find(row=>row.runId===oldDay.runId&&row.packVersion===dp.packVersion).content;
 assert.deepEqual(v2ContentReadiness(base),[]);assert.deepEqual(v2ForestReadiness(forest),[]);assert.deepEqual(v2DailyReadiness(daily),[]);
 const groups=oldGroups.filter(row=>row.runId===oldDay.runId).map(row=>({id:row.key,name:row.name,members:row.members,commanderId:row.commanderId}));
 // Read the exact persisted CC seat; validate its linked platform admin normally.
 const db=raw.db(college.dbName),ccSeat=await db.collection('users').findOne({_id:oldDay.approval.by,role:'CENTRE_COMMAND',active:{$ne:false}});assert.ok(ccSeat?.globalCCId,'Previous CC seat is unavailable');
 const active=await db.collection('users').find({cohortId:target.cohortId,role:'GAMER',active:{$ne:false}},{projection:{_id:1}}).toArray();assert.deepEqual(groups.flatMap(row=>row.members).sort(),active.map(row=>row._id).sort(),'Roster changed; review groups before preparing');
 const runs=await db.collection('cwBubV2Run').find({cohortId:target.cohortId},{projection:{_id:1,key:1,name:1}}).toArray();assert.ok(runs.every(row=>row.key===target.runKey),'Another run exists; select it explicitly instead of creating a competing session');
 const times=v2Schedule(base),preview={college:target.slug,cohort:target.cohortId,schedule:times,groups:groups.map(({name,members,commanderId})=>({name,players:members.length,commanderId})),players:active.length,content:'Previously CC-approved content, seven predefined genre offers',freshProgress:true,existingRuns:runs};
 if(!apply&&!watch){console.log(JSON.stringify(preview,null,2));}
 else{
  await raw.close();raw=null;
  const context=await globalCCWorkspace(ccSeat.globalCCId,target.collegeId,target.cohortId);
  await runWithCollege(context,async()=>{
   const cc=context.globalCCUser,models=context.models,v2=await bubV2Models(),reason='User requested CC/MC reopening of college-for-test using the prior CC-approved content and groups, with a fresh 1:45 PM IST class window.';
   const beforeUsers=await models.User.find().sort({_id:1}).lean(),userHash=rows=>createHash('sha256').update(JSON.stringify(rows)).digest('hex');
   let runId;
   if(apply){
    const prepared=await bubV2Action(cc,'prepare',{runKey:target.runKey,name:'VOW Day 1',groups,reason});runId=prepared.programme.id;
    let day=await v2.BubV2Day.findOne({runId}).lean();
    if(!day){await bubV2Action(cc,'content-save',{runId,contentVersion:0,content:base});day=await v2.BubV2Day.findOne({runId}).lean();}
    if(day.state==='DRAFT')await bubV2Action(cc,'content-approve',{runId,contentVersion:day.contentVersion,reviewed:true,reason});
    for(const [kind,data] of [['forest',forest],['daily',daily]]){
     const model=kind==='forest'?v2.BubV2ForestPack:v2.BubV2DailyPack;let pack=await model.findOne({runId}).lean();
     if(!pack){await bubV2Action(cc,kind+'-content-save',{runId,contentVersion:day.contentVersion,packVersion:0,requestId:randomUUID(),content:data});pack=await model.findOne({runId}).lean();}
     if(pack.state==='DRAFT')await bubV2Action(cc,kind+'-content-approve',{runId,contentVersion:day.contentVersion,packVersion:pack.packVersion,requestId:randomUUID(),reviewed:true,reason});
    }
    assert.equal(userHash(await models.User.find().sort({_id:1}).lean()),userHash(beforeUsers),'V1 user data changed');
    await save('prepared.json',{...preview,runId,preparedAt:new Date(),ccApproved:true,MCOpenAt:times.startAt,SODAt:times.sodAvailableAt,playerProgressChanged:false});
   }else{const run=await v2.BubV2Run.findOne({cohortId:target.cohortId,key:target.runKey}).lean();assert.ok(run,'Prepare before starting the release worker');runId=run._id;}
   const mc=await models.User.findOne({_id:groups[0].commanderId,role:'MISSION_COMMANDER',active:{$ne:false}}).lean();assert.ok(mc);assert.ok(groups.every(row=>row.commanderId===mc._id),'More than one assigned MC requires an explicit release plan');
   async function releaseDue(){const now=new Date(),day=await v2.BubV2Day.findOne({runId}).lean();assert.ok(day);if(now>=new Date(times.endAt)){const status={college:target.slug,runId,at:now,state:day.state,windowEnded:true};await save('status.json',status);return status;}
    if(now>=new Date(times.startAt)&&day.state==='APPROVED')await bubV2Action(mc,'day-open',{runId,contentVersion:day.contentVersion});
    const opened=await v2.BubV2Day.findOne({runId}).lean();
    if(opened.state==='OPEN'&&!opened.sod&&now>=new Date(times.sodAvailableAt))await bubV2Action(mc,'sod-release',{runId,contentVersion:opened.contentVersion});
    if(opened.state==='OPEN'&&now>=new Date(+new Date(times.startAt)+145*60000)){
     const snapshot=await bubV2Snapshot(mc,{runId});
     for(const command of dueV2McReleases(snapshot))await bubV2Action(mc,command.action,{runId,contentVersion:opened.contentVersion,requestId:randomUUID(),...command.body});
     await save('group-releases.json',{at:new Date(),groups:snapshot.groups,forest:snapshot.forest?.groups,daily:snapshot.daily?.groups,quest:snapshot.quest?.groups,completion:snapshot.completion?.groups});
    }
    const final=await v2.BubV2Day.findOne({runId}).lean();const status={college:target.slug,runId,at:new Date(),state:final.state,approvedAt:final.approval?.at,openedAt:final.openedAt||null,SOD:final.sod?{releasedAt:final.sod.at}:null,schedule:times,MC:mc.name};await save('status.json',status);return status;
   }
   let status=await releaseDue();console.log(JSON.stringify(status,null,2));
   if(watch){await save('worker.json',{pid:process.pid,startedAt:new Date(),openAt:times.startAt,sodAt:times.sodAvailableAt,autoReleaseEligibleGroupStages:true,endAt:times.endAt});while(!status.windowEnded){await new Promise(resolve=>setTimeout(resolve,15000));status=await releaseDue();}console.log('Day 1 class window ended; release worker stopped.');}
  });
 }
}catch(error){console.error('Day 1 operation stopped: '+(/^(Mongo|Mongoose)/.test(error.name)?error.name:error.message));if(apply||watch)await save('failure.json',{at:new Date(),type:error.name,message:/^(Mongo|Mongoose)/.test(error.name)?'Database operation failed':error.message});process.exitCode=1;}finally{await raw?.close();await closeCollegeConnections();await mongoose.disconnect();}
