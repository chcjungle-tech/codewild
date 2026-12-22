import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import {connect,models} from "../lib/db.js";
import {bubV2Models} from "../lib/bub-v2-models.js";
import {prepareBubV2,bubV2Action,bubV2Snapshot,bubV2PreparationOptions} from "../lib/bub-v2-foundation.js";
import {v2SessionNameKey,nextV2SessionName} from "../lib/bub-v2-session-rules.js";
import {bubV2GroupNamePreview,updateV2GroupName} from "../lib/bub-v2-team-roster.js";
import {v2PlayerHome} from "../lib/player-entry.js";
import {v2ContentFixture} from "./bub-v2-content-fixture.mjs";

test("session names ignore case, Unicode compatibility and extra spaces",()=>{
  assert.equal(v2SessionNameKey("  VOW \t DAY  1 "),v2SessionNameKey("Vow Day 1"));
  assert.equal(v2SessionNameKey("ＶＯＷ Day 1"),v2SessionNameKey("VOW Day 1"));
  assert.equal(nextV2SessionName(["vow day 1","VOW Day 1 (2)"]),"VOW Day 1 (3)");
});

test("V2 session deletion, unique names, role boundaries and preservation",{skip:!process.env.TEST_MONGODB_URI,timeout:120000},async t=>{
  const uri=new URL(process.env.TEST_MONGODB_URI);uri.pathname=`/v2_lifecycle_${Date.now()}`;process.env.MONGODB_URI=uri.toString();
  await connect();const db=await bubV2Models();await Promise.all([...Object.values(db),models.User,models.Cohort].map(m=>m.init()));
  const cc={_id:"cc",name:"CC",role:"CENTRE_COMMAND",cohortId:"lifecycle",email:"cc@lifecycle.invalid"};
  const mc={...cc,_id:"mc",name:"MC",role:"MISSION_COMMANDER",email:"mc@lifecycle.invalid"};
  const player={...cc,_id:"player",name:"Player",role:"GAMER",email:"player@lifecycle.invalid"};
  const other={...cc,_id:"other-cc",cohortId:"other",email:"other@lifecycle.invalid"};
  const prep=(key,name="VOW Day 1")=>({runKey:key,name,reason:"Reviewed isolated lifecycle test session.",groups:[{id:"a",name:"Viper Syndicate",commanderId:"mc",members:["player"]}]});
  const when=new Date("2026-12-20T09:00:00Z");let runId,command;
  const preserved=async()=>JSON.stringify(await Promise.all(Object.entries(db).filter(([name])=>!["BubV2Run","BubV2SessionName","BubV2SessionEvent"].includes(name)).map(async([name,model])=>[name,await model.find().sort({_id:1}).lean()])));
  try{
    await models.User.insertMany([cc,mc,player,other]);await models.Cohort.create({_id:cc.cohortId,name:"Lifecycle",college:"Synthetic",startDate:"2026-12-20"});
    const v1=JSON.stringify(await models.User.find().sort({_id:1}).lean());
    await t.test("normalization and concurrent different requests permit one active name",async()=>{
      const results=await Promise.allSettled([prepareBubV2(cc,prep("first")),prepareBubV2(cc,prep("second","  vow   DAY 1  "))]);
      assert.equal(results.filter(r=>r.status==="fulfilled").length,1);assert.equal(results.find(r=>r.status==="rejected").reason.status,409);
      const run=await db.BubV2Run.findOne().lean();runId=run._id;
      const firstBody=prep(run.key,run.name);
      assert.equal((await prepareBubV2(cc,firstBody)).created,false);
      assert.equal(await db.BubV2Account.countDocuments(),2);assert.equal(await db.BubV2SessionName.countDocuments(),1);
      await assert.rejects(prepareBubV2(cc,prep("third",run.name.toUpperCase())),e=>e.status===409);
      assert.deepEqual((await bubV2PreparationOptions(cc)).sessionNames,[run.name]);
    });
    await t.test("legacy runs without a name claim are included in uniqueness checks",async()=>{
      await db.BubV2SessionName.deleteMany({});
      const run=await db.BubV2Run.findById(runId).lean();
      await assert.rejects(prepareBubV2(cc,prep("legacy-collision",run.name)),e=>e.status===409);
      assert.equal(await db.BubV2Run.countDocuments(),1);
    });
    await t.test("an open session with a real Player receipt can be deleted only by CC with a reason and no typed name",async()=>{
      const run=await db.BubV2Run.findById(runId).lean();
      await bubV2Action(cc,"content-save",{runId,contentVersion:0,content:v2ContentFixture({date:"2026-12-20",startTime:"09:00",timeZone:"UTC"})},when);
      await bubV2Action(cc,"content-approve",{runId,contentVersion:1,reviewed:true,reason:"Review valid synthetic classroom content for lifecycle testing."},when);
      await bubV2Action(mc,"day-open",{runId,contentVersion:1},when);
      await bubV2Action(player,"check-in",{runId,contentVersion:1},when);
      assert.equal(await v2PlayerHome(player),"/bub-v2/day1");
      command={runId,requestId:"delete-once",reason:"Retire this disposable test session and prepare a fresh one."};
      for(const actor of [mc,player])await assert.rejects(bubV2Action(actor,"session-delete",command),e=>e.status===403);
      await assert.rejects(bubV2Action(other,"session-delete",command),e=>e.status===404);
      for(const reason of [undefined,"","   ","short","x".repeat(2001)])await assert.rejects(bubV2Action(cc,"session-delete",{...command,reason}),e=>e.status===400);
      await assert.rejects(bubV2Action(cc,"session-delete",{...command,unexpected:true}),e=>e.status===400);
      const before=await preserved();
      const results=await Promise.all([bubV2Action(cc,"session-delete",command),bubV2Action(cc,"session-delete",command)]);
      assert.deepEqual(results[0],results[1]);assert.equal(await preserved(),before);
      assert.equal(await db.BubV2SessionEvent.countDocuments(),1);
      assert.equal((await db.BubV2Run.findById(runId).lean()).state,"DELETED");
      assert.equal((await db.BubV2Day.findOne({runId}).lean()).state,"OPEN");
      assert.equal(await db.BubV2LearnerDay.countDocuments({runId}),1);
    });
    await t.test("deleted sessions vanish for every role and cannot be read, resumed or changed from old tabs",async()=>{
      for(const actor of [cc,mc,player]){
        assert.deepEqual((await bubV2Snapshot(actor)).programmes,[]);
        await assert.rejects(bubV2Snapshot(actor,{runId}),e=>e.status===404);
      }
      assert.equal(await v2PlayerHome(player),null);
      assert.deepEqual((await bubV2PreparationOptions(cc)).sessionNames,[]);
      await assert.rejects(bubV2Action(player,"check-in",{runId,contentVersion:1},when),e=>e.status===404);
      await assert.rejects(bubV2Action(mc,"sod-release",{runId,contentVersion:1},new Date(+when+35*60000)),e=>e.status===404);
      await assert.rejects(bubV2GroupNamePreview(cc,runId),e=>e.status===404);
      await assert.rejects(updateV2GroupName(cc,{runId,groupId:"a",sourceTeamId:"a",labelVersion:0,previewHash:"hash",requestId:"rename",reason:"Attempt to rename a deleted group.",reviewed:true}),e=>e.status===404);
      await assert.rejects(bubV2Action(cc,"session-delete",{...command,reason:"Changed deletion details must not reuse an intent."}),e=>e.status===409);
      await assert.rejects(bubV2Action(cc,"session-delete",{...command,requestId:"delete-again"}),e=>e.status===409);
    });
    await t.test("a new session may reuse the deleted label but receives separate accounts and cannot resurrect the old request",async()=>{
      const old=await db.BubV2Run.findById(runId).lean();
      await assert.rejects(prepareBubV2(cc,prep(old.key,old.name)),e=>e.status===409);
      const replacement=await prepareBubV2(cc,prep("replacement",old.name));assert.notEqual(replacement.programme.id,runId);
      assert.equal(await db.BubV2Account.countDocuments(),4);assert.equal(await db.BubV2SessionName.countDocuments(),1);
      assert.equal((await bubV2Snapshot(player)).programmes.length,1);
      assert.equal(await v2PlayerHome(player),"/bub-v2/day1");
      const namesBefore=await db.BubV2SessionName.countDocuments();await bubV2Action(cc,"session-delete",command);
      assert.equal(await db.BubV2SessionName.countDocuments(),namesBefore);
    });
    await t.test("audit failure rolls deletion and name release back together",async()=>{
      const run=await db.BubV2Run.findOne({state:{$ne:"DELETED"}}).lean(),create=db.BubV2SessionEvent.create;
      db.BubV2SessionEvent.create=async()=>{throw new Error("Synthetic delete audit failure");};
      try{await assert.rejects(bubV2Action(cc,"session-delete",{...command,runId:run._id,requestId:"rollback"}),/Synthetic delete audit failure/);}finally{db.BubV2SessionEvent.create=create;}
      assert.equal((await db.BubV2Run.findById(run._id).lean()).state,"PREPARED");assert.equal(await db.BubV2SessionName.countDocuments(),1);
    });
    await t.test("an activity racing deletion commits before retirement or is rejected; later writes always stop",async()=>{
      const run=await db.BubV2Run.findOne({state:{$ne:"DELETED"}}).lean();
      const write={runId:run._id,contentVersion:0,content:v2ContentFixture()};
      const [activity,deletion]=await Promise.allSettled([bubV2Action(cc,"content-save",write),bubV2Action(cc,"session-delete",{...command,runId:run._id,requestId:"race-deletion"})]);
      assert.equal(deletion.status,"fulfilled");if(activity.status==="rejected")assert.equal(activity.reason.status,404);
      const count=await db.BubV2ContentRevision.countDocuments({runId:run._id});
      await assert.rejects(bubV2Action(cc,"content-save",write),e=>e.status===404);
      assert.equal(await db.BubV2ContentRevision.countDocuments({runId:run._id}),count);
    });
    assert.equal(JSON.stringify(await models.User.find().sort({_id:1}).lean()),v1);
  }finally{await mongoose.connection.dropDatabase();await mongoose.disconnect();}
});
