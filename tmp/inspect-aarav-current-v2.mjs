import {MongoClient} from 'mongodb';
import {mongoNetworkOptions} from '../lib/mongo-network.js';
const client=new MongoClient(process.env.MASTER_MONGODB_URI||process.env.MONGODB_URI,{...mongoNetworkOptions(),serverSelectionTimeoutMS:10000});
try{
 await client.connect();const college=await client.db(process.env.MASTER_DB_NAME||'jungle_platform').collection('colleges').findOne({slug:'college-for-test',status:'ACTIVE'});if(college?.dbName!=='codewild')throw Error('Unexpected college');
 const db=client.db(college.dbName),runId='1856af7dba4022a37637655ee0a74814c060d760171a1a8de28c3ffe078e3b1c',scope={runId,cohortId:'alpha'},userId='usr_g01';
 const user=await db.collection('users').findOne({_id:userId},{projection:{_id:1,name:1,role:1}});const collections=await db.listCollections({name:/^cwBubV2/}).toArray(),records={};
 for(const {name} of collections){const rows=await db.collection(name).find({...scope,$or:[{userId},{actorId:userId},{subjectId:userId},{'offers.userId':userId},{'claims.userId':userId}]}).toArray();if(rows.length)records[name]=rows;}
 console.log(JSON.stringify({user,run:await db.collection('cwBubV2Run').findOne({_id:runId},{projection:{name:1,state:1}}),records},null,2));
}catch(e){console.error(e.message);process.exitCode=1;}finally{await client.close();}
