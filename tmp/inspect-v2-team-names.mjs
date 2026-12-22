import {planV2TeamRoster} from "../lib/bub-v2-team-roster.js";
import {MongoClient} from 'mongodb';
import {mongoNetworkOptions} from '../lib/mongo-network.js';
const clients=[];
try {
  const opts={...mongoNetworkOptions(),serverSelectionTimeoutMS:15000,maxPoolSize:2};
  const master=new MongoClient(process.env.MASTER_MONGODB_URI||process.env.MONGODB_URI,opts);clients.push(master);await master.connect();
  const college=await master.db(process.env.MASTER_DB_NAME||'jungle_platform').collection('colleges').findOne({slug:'college-for-test'},{projection:{_id:1,dbName:1,connectionProfile:1}});
  if(!college)throw Error('College not found');
  const tenant=new MongoClient(college.connectionProfile==='LEGACY'?process.env.MONGODB_URI:process.env.TENANT_MONGODB_URI||process.env.MONGODB_URI,{...opts,dbName:college.dbName});clients.push(tenant);await tenant.connect();
  const db=tenant.db(), cohortId='alpha', tenantFilter={$or:[{cohortId},{cohortId:{$exists:false}},{cohortId:null}]};
  const users=await db.collection('users').find(tenantFilter,{projection:{_id:1,name:1,role:1,teamId:1,active:1,cohortId:1,permissions:1,teamMembershipStatus:1}}).toArray();
  const teams=await db.collection('teams').find(tenantFilter,{projection:{_id:1,name:1,commanderId:1,cohortId:1,membershipPaused:1}}).toArray();
  const runs=await db.collection('cwBubV2Run').find({cohortId},{projection:{_id:1,name:1,createdAt:1}}).sort({createdAt:-1}).limit(5).toArray();
  const name=id=>users.find(u=>u._id===id)?.name||id; const roster=planV2TeamRoster(users.filter(u=>u.active!==false),teams);console.log(JSON.stringify({rosterCheck:{problems:roster.problems,groups:roster.groups.map(g=>({name:g.name,mc:name(g.commanderId)}))}}));
  console.log(JSON.stringify({teams:teams.map(t=>({id:t._id,name:t.name,mc:name(t.commanderId),members:users.filter(u=>u.role==='GAMER'&&u.active!==false&&u.teamId===t._id).map(u=>u.name)})),runs},null,2));
  for(const run of runs){
    const groups=await db.collection('cwBubV2Group').find({cohortId,runId:run._id}).toArray();
    const progress={}; for(const collection of ['cwBubV2LearnerDay','cwBubV2DiscoveryAttempt','cwBubV2DiscoveryRevision','cwBubV2ForestRelease','cwBubV2ForestResponse','cwBubV2DailyAttempt','cwBubV2QuestEntry','cwBubV2Ledger']) progress[collection]=await db.collection(collection).countDocuments({cohortId,runId:run._id});
    console.log(JSON.stringify({progress,creditAccounts:await db.collection('cwBubV2Account').find({runId:run._id,asset:'QUESTION_CREDITS'},{projection:{_id:0,balance:1,correctionDebt:1}}).toArray()}));
    console.log(JSON.stringify({run:run.name,groups:groups.map(g=>({name:g.name,mc:name(g.commanderId),sourceTeamId:g.sourceTeamId,members:g.members.map(name),matches:teams.filter(t=>t.commanderId===g.commanderId&&JSON.stringify(users.filter(u=>u.role==='GAMER'&&u.active!==false&&u.teamId===t._id).map(u=>u._id).sort())===JSON.stringify([...g.members].sort())).map(t=>t.name),composition:teams.map(t=>({name:t.name,count:g.members.filter(id=>users.find(u=>u._id===id)?.teamId===t._id).length})).filter(t=>t.count)}))},null,2));
  }
} catch(e){console.error('Group inspection failed: '+e.name);process.exitCode=1;} finally {await Promise.all(clients.map(c=>c.close()));}
