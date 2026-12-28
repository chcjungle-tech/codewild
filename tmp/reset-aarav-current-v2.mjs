import assert from 'node:assert/strict';
import {MongoClient,BSON} from 'mongodb';
import {createHash,randomUUID} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {mongoNetworkOptions} from '../lib/mongo-network.js';
const client=new MongoClient(process.env.MASTER_MONGODB_URI||process.env.MONGODB_URI,{...mongoNetworkOptions(),serverSelectionTimeoutMS:10000});
const runId='1856af7dba4022a37637655ee0a74814c060d760171a1a8de28c3ffe078e3b1c',scope={runId,cohortId:'alpha'},userId='usr_g01';
const hash=value=>createHash('sha256').update(BSON.serialize({value})).digest('hex');
try{
 await client.connect();const registry=client.db(process.env.MASTER_DB_NAME||'jungle_platform').collection('colleges'),college=await registry.findOne({_id:'980544aa-d457-4358-a2b4-288eedf00ef3',slug:'college-for-test',status:'ACTIVE'});
 assert.equal(college?.dbName,'codewild');assert.equal(college.connectionProfile,'LEGACY');assert.equal(await registry.countDocuments({dbName:college.dbName}),1);
 const db=client.db(college.dbName),user=await db.collection('users').findOne({_id:userId});assert.equal(user?.name,'Aarav Patel');assert.equal(user.role,'GAMER');
 const run=await db.collection('cwBubV2Run').findOne({_id:runId,cohortId:'alpha',state:{$ne:'DELETED'}});assert.equal(run?.name,'VOW Day 1');
 const names=(await db.listCollections({name:/^cwBubV2/}).toArray()).map(row=>row.name);
 const before=Object.fromEntries(await Promise.all(names.map(async name=>[name,await db.collection(name).find(scope).sort({_id:1}).toArray()])));
 const users=await db.collection('users').find().sort({_id:1}).toArray();
 const day=before.cwBubV2Day[0];assert.equal(day?.state,'OPEN');assert.equal(day.contentVersion,2);
 assert.equal(before.cwBubV2LearnerDay.filter(row=>row.userId===userId).length,1);
 const deletable=['cwBubV2LearnerDay','cwBubV2DayEvent','cwBubV2DiscoveryEvent'];
 const userQuery={...scope,userId};
 // Stop if newer gameplay exists: this operator reset is limited to the inspected induction-only state.
 for(const name of names){if([...deletable,'cwBubV2Account','cwBubV2Enrollment','cwBubV2GenreChoices'].includes(name))continue;
  assert.ok(!before[name].some(row=>row.userId===userId),`Additional ${name} progress needs a dependency-aware reset`);
 }
 assert.ok(before.cwBubV2Account.filter(row=>row.subjectId===userId).every(row=>row.asset==='ENERGY'&&row.balance===5&&row.correctionDebt===0));
 const choices=before.cwBubV2GenreChoices.filter(row=>row.offers?.some(o=>o.userId===userId)||row.claims?.some(o=>o.userId===userId));
 assert.ok(choices.every(row=>!row.claims.some(o=>o.userId===userId)),'New genre claim appeared; inspect before resetting');
 const expected=structuredClone(before),deleted={};
 for(const name of deletable){deleted[name]=expected[name].filter(row=>row.userId===userId).length;expected[name]=expected[name].filter(row=>row.userId!==userId);}
 for(const row of expected.cwBubV2GenreChoices){if(choices.some(old=>old._id===row._id)){row.offers=row.offers.filter(o=>o.userId!==userId);row.claims=row.claims.filter(o=>o.userId!==userId);row.revision++;}}
 const operationId=randomUUID(),backup=resolve('.data/operations/college-for-test-aarav-reset',operationId);await mkdir(backup,{recursive:true});
 await writeFile(join(backup,'before.bson'),BSON.serialize({run,records:before,userRecordsHash:hash(users),reason:'User requested only Aarav Patel current V2 Day 1 gameplay reset for testing from the beginning.'}),{flag:'wx',mode:0o600});
 const session=client.startSession();try{await session.withTransaction(async()=>{
  for(const name of names)assert.equal(hash(await db.collection(name).find(scope,{session}).sort({_id:1}).toArray()),hash(before[name]),`${name} changed during preflight`);
  for(const name of deletable){const result=await db.collection(name).deleteMany(userQuery,{session});assert.equal(result.deletedCount,deleted[name]);}
  for(const row of choices){const result=await db.collection('cwBubV2GenreChoices').updateOne({...scope,_id:row._id,revision:row.revision},{$pull:{offers:{userId},claims:{userId}},$inc:{revision:1}},{session});assert.equal(result.modifiedCount,1);}
  for(const name of names)assert.equal(hash(await db.collection(name).find(scope,{session}).sort({_id:1}).toArray()),hash(expected[name]),`${name} did not match the scoped reset`);
  assert.equal(hash(await db.collection('users').find({},{session}).sort({_id:1}).toArray()),hash(users),'V1 user data changed');
  await db.collection('cwBubV2OperatorPlayerReset').insertOne({_id:operationId,...scope,userId,actorId:'operator:user-request',at:new Date(),reason:'Reset Aarav Patel induction and unclaimed genre offers for unit testing; preserve accounts, ledger, enrolment, releases and other players.',deleted,backup},{session});
 },{readConcern:{level:'snapshot'},writeConcern:{w:'majority'}});}finally{await session.endSession();}
 for(const name of deletable)assert.equal(await db.collection(name).countDocuments(userQuery),0);
 for(const name of ['cwBubV2Account','cwBubV2Ledger','cwBubV2Enrollment','cwBubV2AdvanceRelease','cwBubV2ForestPack','cwBubV2DailyPack'])assert.equal(hash(await db.collection(name).find(scope).sort({_id:1}).toArray()),hash(before[name]));
 const result={college:'college-for-test',session:run.name,player:user.name,resetTo:'CHECK_IN',deleted,genreOffersCleared:true,energy:5,balancesUnchanged:true,sessionSetupAndMcReleasesUnchanged:true,otherPlayersUnchanged:true,version1UsersUnchanged:true,backup};
 await writeFile(join(backup,'result.json'),JSON.stringify(result,null,2),{flag:'wx',mode:0o600});console.log(JSON.stringify(result,null,2));
}catch(e){console.error('Player reset stopped: '+(e.message||e.name));process.exitCode=1;}finally{await client.close();}
