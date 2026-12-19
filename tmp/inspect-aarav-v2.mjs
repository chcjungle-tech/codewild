import {MongoClient} from 'mongodb';
import {mongoNetworkOptions} from '../lib/mongo-network.js';
import {existingWorkspaceMongo} from '../scripts/dev-runtime.mjs';
import {resolve} from 'node:path';
import {v2Schedule} from '../lib/bub-v2-content-rules.js';
import {v2ForestTiming} from '../lib/bub-v2-forest-rules.js';
const clients=[];
try{
 if(process.argv.includes('--workspace-local')){const uri=await existingWorkspaceMongo(27019,resolve('.data/mongo'));process.env.MONGODB_URI=uri;process.env.MASTER_MONGODB_URI=uri;process.env.TENANT_MONGODB_URI=uri;}
 const registry=new MongoClient(process.env.MASTER_MONGODB_URI||process.env.MONGODB_URI,{...mongoNetworkOptions(),serverSelectionTimeoutMS:10000,maxPoolSize:2});clients.push(registry);await registry.connect();
 const college=await registry.db(process.env.MASTER_DB_NAME||'jungle_platform').collection('colleges').findOne({slug:'college-for-test'},{projection:{_id:1,name:1,slug:1,dbName:1,connectionProfile:1,status:1}});
 if(!college)throw Error('TEST_COLLEGE_NOT_FOUND');
 const uri=college.connectionProfile==='LEGACY'?process.env.MONGODB_URI:process.env.TENANT_MONGODB_URI||process.env.MONGODB_URI;
 const tenant=new MongoClient(uri,{...mongoNetworkOptions(),dbName:college.dbName,serverSelectionTimeoutMS:10000,maxPoolSize:2});clients.push(tenant);await tenant.connect();const db=tenant.db();
 const users=await db.collection('users').find({name:/^aarav\s+patel$/i},{projection:{_id:1,name:1,role:1,cohortId:1,active:1}}).toArray();
 const reports=[];const c=name=>db.collection('cwBubV2'+name);
 for(const user of users){const enrollments=await c('Enrollment').find({userId:user._id}).toArray();const runs=[];
 for(const enrollment of enrollments){const scope={runId:enrollment.runId,cohortId:enrollment.cohortId},own={...scope,userId:user._id},groupScope={...scope,groupId:enrollment.groupId};
 const specs=[['run','Run',scope,{_id:1,name:1,createdAt:1}],['group','Group',{...scope,_id:enrollment.groupId},{_id:1,name:1,key:1,members:1,commanderId:1}],['day','Day',scope,{_id:0,contentVersion:1,state:1,approval:1,openedAt:1,sod:1}],['forestPack','ForestPack',scope,{_id:0,packVersion:1,state:1,approval:1}],['dailyPack','DailyPack',scope,{_id:0,packVersion:1,state:1,approval:1}],['policy','CompletionPolicy',scope,{_id:0,policyVersion:1,state:1,approval:1}],['induction','LearnerDay',own,{_id:0,contentVersion:1,clockAt:1,handbookViewedAt:1,handbookAckAt:1,sodViewedAt:1,sodAckAt:1}],['discovery','DiscoveryAttempt',own,{_id:0,contentVersion:1,genreId:1,genreName:1,questionChosenAt:1,missionAckAt:1,startedAt:1,deadline:1,submittedAt:1,submissionId:1,draftVersion:1,reviewVersion:1}],['assessment','Assessment',own,{_id:0,state:1,assessmentVersion:1,approvedAt:1}],['eod','Eod',own,{_id:0,submittedAt:1,draftVersion:1}],['dailyAttempt','DailyAttempt',own,{_id:0,startedAt:1,deadline:1,submittedAt:1,submissionId:1}],['completionGroup','CompletionGroup',groupScope,{_id:0,eodAt:1,closedAt:1}]];
 const result=Object.fromEntries(await Promise.all(specs.map(async([key,name,filter,projection])=>[key,await c(name).findOne(filter,{projection})])));
 const many=[['forestReleases','ForestRelease',groupScope,{_id:0,stage:1,at:1}],['dailyReleases','DailyRelease',groupScope,{_id:0,stage:1,at:1,deadline:1}],['forestResponses','ForestResponse',own,{_id:0,activity:1,originalId:1,supportedId:1,draftVersion:1}],['discoveryReviews','DiscoveryReview',own,{_id:0,verdict:1,revision:1,at:1}],['mastery','Mastery',own,{_id:0,itemId:1,revision:1,mastered:1,at:1}],['dailySessions','DailySession',own,{_id:0,state:1,approvedAt:1}],['dailyReviews','DailyReview',own,{_id:0,kind:1,verdict:1,questionId:1,at:1}],['questEntries','QuestEntry',own,{_id:0,kind:1,state:1,at:1}],['accounts','Account',{...scope,subjectId:{$in:[user._id,enrollment.groupId]}},{_id:0,asset:1,balance:1,correctionDebt:1}],['questReleases','QuestRelease',groupScope,{_id:0,at:1}]];
 Object.assign(result,Object.fromEntries(await Promise.all(many.map(async([key,name,filter,projection])=>[key,await c(name).find(filter,{projection}).toArray()]))));
 result.groupForestOriginals=await c('ForestResponse').find(groupScope,{projection:{_id:0,userId:1,activity:1,originalId:1}}).toArray();
 result.commander=result.group?await db.collection('users').findOne({_id:result.group.commanderId},{projection:{_id:1,name:1}}):null;
 result.cohort=await db.collection('cohorts').findOne({_id:enrollment.cohortId},{projection:{_id:1,name:1}});
 if(result.group)result.group.members=await db.collection('users').find({_id:{$in:result.group.members}},{projection:{_id:1,name:1}}).toArray();
 if(!result.run)result.run=await c('Run').findOne({_id:enrollment.runId,cohortId:enrollment.cohortId},{projection:{_id:1,name:1,createdAt:1}});
 if(result.day?.approval)result.day.approval={contentVersion:result.day.approval.contentVersion,at:result.day.approval.at,discoverySource:result.day.approval.discoverySource};
 if(result.day?.sod)result.day.sod={id:result.day.sod.id,at:result.day.sod.at};
 const revision=await c('ContentRevision').findOne({...scope,contentVersion:result.day?.contentVersion},{projection:{_id:0,'content.schedule':1}});
 if(revision){const schedule=v2Schedule(revision.content);result.schedule=schedule;result.breakTiming=v2ForestTiming(schedule,result.discovery,new Date());}
 runs.push(result);
 }reports.push({user,runs});}
 console.log(JSON.stringify({checkedAt:new Date(),college:{name:college.name,slug:college.slug,status:college.status},reports},null,2));
}catch(error){console.error('Read-only inspection failed: '+(error.codeName||error.code||error.name));if(error.reason?.servers)console.error(JSON.stringify([...error.reason.servers.values()].map(server=>({type:server.type,error:server.error?.code,cause:server.error?.cause?.code}))));process.exitCode=1;}finally{await Promise.all(clients.map(client=>client.close()));}
