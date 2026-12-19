import {MongoClient} from 'mongodb';
import {mongoNetworkOptions} from '../lib/mongo-network.js';
import {testCollegeResetPlan} from '../lib/test-college-progress-reset.js';
const clients=[];
try{
 const master=new MongoClient(process.env.MASTER_MONGODB_URI||process.env.MONGODB_URI,{...mongoNetworkOptions(),serverSelectionTimeoutMS:10000,maxPoolSize:2});clients.push(master);await master.connect();
 const registry=master.db(process.env.MASTER_DB_NAME||'jungle_platform');
 const college=await registry.collection('colleges').findOne({slug:'college-for-test'},{projection:{_id:1,name:1,slug:1,dbName:1,connectionProfile:1,status:1}});
 if(!college||college.status!=='ACTIVE')throw Error('TEST_COLLEGE_NOT_ACTIVE');
 const tenant=new MongoClient(college.connectionProfile==='LEGACY'?process.env.MONGODB_URI:process.env.TENANT_MONGODB_URI||process.env.MONGODB_URI,{...mongoNetworkOptions(),dbName:college.dbName,serverSelectionTimeoutMS:10000,maxPoolSize:2});clients.push(tenant);await tenant.connect();
 const plan=await testCollegeResetPlan(tenant.db());
 console.log(JSON.stringify({collegeId:college._id,slug:college.slug,database:college.dbName,sharedDatabaseCollegeCount:await registry.collection('colleges').countDocuments({dbName:college.dbName}),...plan},null,2));
}catch(error){console.error(error.name+': '+(/^(Mongo|Mongoose)/.test(error.name)?'Database inspection failed.':error.message));process.exitCode=1;}finally{await Promise.all(clients.map(client=>client.close()));}
