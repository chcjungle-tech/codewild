import {MongoClient} from 'mongodb';
import {mongoNetworkOptions} from '../lib/mongo-network.js';
const clients=[];
try{
const opts={...mongoNetworkOptions(),serverSelectionTimeoutMS:15000,maxPoolSize:2};
const master=new MongoClient(process.env.MASTER_MONGODB_URI||process.env.MONGODB_URI,opts);clients.push(master);await master.connect();
const college=await master.db(process.env.MASTER_DB_NAME||'jungle_platform').collection('colleges').findOne({slug:'college-for-test'},{projection:{_id:1,dbName:1,connectionProfile:1}});
if(!college)throw Error('College not found');
const tenant=new MongoClient(college.connectionProfile==='LEGACY'?process.env.MONGODB_URI:process.env.TENANT_MONGODB_URI||process.env.MONGODB_URI,{...opts,dbName:college.dbName});clients.push(tenant);await tenant.connect();
const db=tenant.db();
const users=await db.collection('users').find({name:/^aarav\s+patel$/i},{projection:{_id:1,name:1,username:1,teamId:1,cohortId:1,active:1}}).toArray();
for(const user of users){const team=await db.collection('teams').findOne({_id:user.teamId},{projection:{_id:0,name:1,code:1}});console.log(JSON.stringify({college:'college-for-test',user,team}));}
}catch(e){console.error('Account lookup failed: '+e.name);process.exitCode=1;}finally{await Promise.all(clients.map(c=>c.close()));}
