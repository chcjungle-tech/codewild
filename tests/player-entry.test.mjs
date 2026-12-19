import test from 'node:test';
import assert from 'node:assert/strict';
import {MongoClient} from 'mongodb';
import {runWithCollege} from '../lib/college-context.js';
import {v2PlayerHome} from '../lib/player-entry.js';
const learner={_id:'aarav',role:'GAMER',cohortId:'alpha',active:true};
test('V2 entry selects enrolled players while retaining staff, password setup and explicit V1 entry',async()=>{
 for(const user of [null,{...learner,role:'MISSION_COMMANDER'},{...learner,role:'CENTRE_COMMAND'},{...learner,active:false},{...learner,mustChangePassword:true}])assert.equal(await v2PlayerHome(user,{findEnrollment:()=>assert.fail('Ineligible identity must not query V2')}),null);
 assert.equal(await v2PlayerHome(learner,{findEnrollment:async()=>true}),'/bub-v2/day1');
 assert.equal(await v2PlayerHome(learner,{findEnrollment:async()=>false}),null);
 assert.equal(await v2PlayerHome(learner,{legacy:true,findEnrollment:()=>assert.fail('Explicit legacy entry must remain available')}),null);
});
test('entry reads only the current college/cohort and requires a real matching V2 run',{skip:!process.env.TEST_MONGODB_URI},async()=>{
 const client=new MongoClient(process.env.TEST_MONGODB_URI);await client.connect();const a=client.db('entry_college_a'),b=client.db('entry_college_b');
 const query=(db,user)=>runWithCollege({college:{_id:db.databaseName},connection:{db},models:{}},()=>v2PlayerHome(user));
 const scope={cohortId:'alpha',programmeId:'codewild-bub-v2',programmeVersion:2};
 try{
  await a.collection('users').insertOne({...learner,energy:3,trophies:8});const before=await a.collection('users').findOne({_id:learner._id});
  await a.collection('cwBubV2Enrollment').insertOne({...scope,userId:learner._id,runId:'run'});
  assert.equal(await query(a,learner),null,'Orphan enrolments do not choose a home');
  await a.collection('cwBubV2Run').insertOne({...scope,_id:'run'});
  assert.equal(await query(a,learner),'/bub-v2/day1');assert.equal(await query(b,learner),null);
  assert.equal(await query(a,{...learner,cohortId:'other'}),null);
  assert.deepEqual(await a.collection('users').findOne({_id:learner._id}),before);
 }finally{await a.dropDatabase();await b.dropDatabase();await client.close();}
});
