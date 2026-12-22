import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import {connect,models} from "../lib/db.js";
import {bubV2Models} from "../lib/bub-v2-models.js";
import {bubV2Action,bubV2PreparationOptions,bubV2Snapshot,prepareBubV2} from "../lib/bub-v2-foundation.js";
import {bubV2SessionRoster,updateV2SessionRoster} from "../lib/bub-v2-session-roster.js";
import {moveOrSwapV2Player,sameV2Roster,v2RosterProblems,v2RosterChanges} from "../lib/bub-v2-roster-rules.js";
import {v2ContentFixture} from "./bub-v2-content-fixture.mjs";

test("roster editor moves into free places and swaps full groups without duplicate players",()=>{
  const groups=[{id:"a",name:"Viper",commanderId:"mc",members:["a1","a2","a3","a4","a5"]},{id:"b",name:"Falcons",commanderId:"mc",members:["b1","b2","b3","b4","b5"]}];
  assert.equal(moveOrSwapV2Player(groups,"a1","b"),groups);
  const swapped=moveOrSwapV2Player(groups,"a1","b","b1");
  assert.deepEqual(swapped.map(g=>g.members.length),[5,5]);assert.equal(new Set(swapped.flatMap(g=>g.members)).size,10);
  assert.ok(swapped[0].members.includes("b1"));assert.ok(swapped[1].members.includes("a1"));
  assert.ok(sameV2Roster(moveOrSwapV2Player(swapped,"a1","a","b1"),groups));
  const available=[{...groups[0],members:["a1","a2"]},{...groups[1],members:["b1"]}];
  assert.deepEqual(moveOrSwapV2Player(available,"a1","b").map(g=>g.members.length),[1,2]);
  assert.equal(moveOrSwapV2Player(available,"b1","a"),available);
  assert.ok(v2RosterProblems([{...groups[0],members:["a1","a1"]}],[{id:"a1"},{id:"a2"}],[{id:"mc"}]).some(p=>p.includes("exactly one")));
});

test("review shows both sides of a swap and only net MC/member changes",()=>{
  const original=[{id:"a",name:"Viper",members:["p1","p2"],commanderId:"mc1"},{id:"b",name:"Falcons",members:["p3"],commanderId:"mc1"}];
  const changed=moveOrSwapV2Player(original,"p1","b","p3").map(group=>group.id==="b"?{...group,commanderId:"mc2"}:group);
  const rows=v2RosterChanges(original,changed);
  assert.equal(rows.length,3);
  assert.deepEqual(rows.find(row=>row.userId==="p1"),{id:"player:p1",kind:"PLAYER",userId:"p1",fromGroupId:"a",toGroupId:"b"});
  assert.deepEqual(rows.find(row=>row.kind==="MC"),{id:"mc:b",kind:"MC",groupId:"b",fromCommanderId:"mc1",toCommanderId:"mc2"});
  assert.deepEqual(v2RosterChanges(original,structuredClone(original)),[]);
  const reverted=moveOrSwapV2Player(changed,"p1","a","p3");
  assert.equal(v2RosterChanges(original,reverted).length,1);
  assert.deepEqual(v2RosterChanges(original,reverted.map(group=>({...group,commanderId:"mc1"}))),[]);
});

test("CC can prepare and edit a V2-only roster before opening without changing V1 or balances",{skip:!process.env.TEST_MONGODB_URI,timeout:120000},async t=>{
  const uri=new URL(process.env.TEST_MONGODB_URI);uri.pathname=`/v2_roster_edit_${Date.now()}`;process.env.MONGODB_URI=uri.toString();await connect();const db=await bubV2Models();
  await Promise.all([...Object.values(db),models.User,models.Team,models.Cohort].map(m=>m.init()));
  const user=(id,role)=>({_id:id,name:id,role,cohortId:"editor",email:`${id}@editor.invalid`});
  const cc=user("cc","CENTRE_COMMAND"),mc=user("mc","MISSION_COMMANDER"),next=user("next","MISSION_COMMANDER");
  const learners=Array.from({length:10},(_,i)=>({...user(`g${i}`,"GAMER"),teamId:i<5?"team-a":"team-b"}));
  const when=new Date("2026-12-20T09:00:00Z");let runId,body;
  const v1=async()=>JSON.stringify(await Promise.all([models.User.find().sort({_id:1}).lean(),models.Team.find().sort({_id:1}).lean()]));
  const balances=async()=>JSON.stringify(await Promise.all([db.BubV2Account.find().sort({_id:1}).lean(),db.BubV2Ledger.find().sort({_id:1}).lean()]));
  try{
    await models.User.insertMany([cc,mc,next,...learners]);await models.Cohort.create({_id:"editor",name:"Editor",college:"Synthetic",startDate:"2026-12-20"});
    await models.Team.insertMany([{_id:"team-a",name:"Viper",code:"VPR",cohortId:"editor",commanderId:"mc"},{_id:"team-b",name:"Falcons",code:"FLC",cohortId:"editor",commanderId:"mc"}]);
    const beforeV1=await v1(),options=await bubV2PreparationOptions(cc);
    let groups=moveOrSwapV2Player(options.groups,"g0",options.groups.find(g=>g.sourceTeamId==="team-b").id,"g5");
    groups=groups.map(g=>g.sourceTeamId==="team-b"?{...g,commanderId:"next"}:g);
    const preparation={runKey:"session-editor",name:"VOW editable session",reason:"Review the V2-only roster adjustments.",groups,rosterRevision:options.rosterRevision,rosterMode:"SESSION",rosterReason:"Swap two players and assign the second MC for this session only."};
    await t.test("preparation accepts explicit overrides but still checks source labels and current roster revision",async()=>{
      await assert.rejects(prepareBubV2(cc,{...preparation,rosterRevision:"a".repeat(64)}),e=>e.status===409);
      await assert.rejects(prepareBubV2(cc,{...preparation,groups:groups.map(g=>({...g,name:"Spoofed"}))}),e=>e.status===409);
      const created=await prepareBubV2(cc,preparation);runId=created.programme.id;
      assert.equal((await prepareBubV2(cc,preparation)).created,false);
      assert.equal(await db.BubV2RosterEvent.countDocuments({kind:"PREPARED"}),1);
      assert.equal(await v1(),beforeV1);
      const player=await bubV2Snapshot(learners[0],{runId});assert.equal(player.groups[0].name,"Falcons");assert.equal(player.groups[0].commanderId,"next");
      assert.equal((await bubV2Snapshot(mc,{runId})).groups.length,1);assert.equal((await bubV2Snapshot(next,{runId})).groups.length,1);
    });
    const beforeBalances=await balances();
    await t.test("only CC may load and edit the session roster; stale and forged changes are rejected",async()=>{
      for(const actor of [mc,learners[0]])await assert.rejects(bubV2SessionRoster(actor,runId),e=>e.status===403);
      const view=await bubV2SessionRoster(cc,runId);assert.equal(view.canEdit,true);
      const destination=view.groups.find(g=>g.members.includes("g5"));
      const changed=moveOrSwapV2Player(view.groups,"g0",destination.id,"g5").map(g=>g.name==="Falcons"?{...g,commanderId:"mc"}:g);
      body={runId,revision:view.revision,groups:changed,reason:"Restore the two players and assign the first MC to both session groups.",requestId:"update-once"};
      await assert.rejects(updateV2SessionRoster(mc,body),e=>e.status===403);
      await assert.rejects(updateV2SessionRoster(cc,{...body,revision:"stale"}),e=>e.status===409);
      await assert.rejects(updateV2SessionRoster(cc,{...body,groups:changed.map(g=>({...g,commanderId:"foreign-mc"}))}),e=>e.status===409);
      await assert.rejects(updateV2SessionRoster(cc,{...body,groups:[changed[0],changed[0]]}));
      await assert.rejects(updateV2SessionRoster(cc,{...body,groups:changed.map(g=>({...g,members:["g0",...g.members.slice(1)]}))}),e=>e.status===409);
    });
    await t.test("an audited update is once-only and moves enrolments without rewriting account ownership",async()=>{
      const results=await Promise.all([updateV2SessionRoster(cc,body),updateV2SessionRoster(cc,body)]);assert.deepEqual(results[0],results[1]);
      assert.equal(await db.BubV2RosterEvent.countDocuments({kind:"UPDATED"}),1);
      assert.equal(await balances(),beforeBalances);assert.equal(await v1(),beforeV1);
      assert.equal((await bubV2Snapshot(learners[0],{runId})).groups[0].name,"Viper");
      assert.equal((await bubV2Snapshot(mc,{runId})).groups.length,2);assert.equal((await bubV2Snapshot(next)).programmes.length,0);
      await assert.rejects(updateV2SessionRoster(cc,{...body,requestId:"stale-second-intent"}),e=>e.status===409);
    });
    await t.test("audit failure rolls back the groups and enrolments",async()=>{
      const view=await bubV2SessionRoster(cc,runId),before=JSON.stringify([await db.BubV2Group.find().sort({_id:1}).lean(),await db.BubV2Enrollment.find().sort({_id:1}).lean()]);
      const changed=view.groups.map(g=>({...g,commanderId:"next"})),create=db.BubV2RosterEvent.create;db.BubV2RosterEvent.create=async()=>{throw Error("Synthetic roster audit failure");};
      try{await assert.rejects(updateV2SessionRoster(cc,{...body,revision:view.revision,groups:changed,requestId:"rollback"}),/audit failure/);}finally{db.BubV2RosterEvent.create=create;}
      assert.equal(JSON.stringify([await db.BubV2Group.find().sort({_id:1}).lean(),await db.BubV2Enrollment.find().sort({_id:1}).lean()]),before);
    });
    await t.test("MC opening and roster changes serialize; only a closed session is locked",async()=>{
      await bubV2Action(cc,"content-save",{runId,contentVersion:0,content:v2ContentFixture({date:"2026-12-20",startTime:"09:00",timeZone:"UTC"})},when);
      await bubV2Action(cc,"content-approve",{runId,contentVersion:1,reviewed:true,reason:"Review complete synthetic session content."},when);
      const view=await bubV2SessionRoster(cc,runId),changed=view.groups.map(g=>({...g,commanderId:"next"}));
      const outcomes=await Promise.allSettled([bubV2Action(mc,"day-open",{runId,contentVersion:1},when),updateV2SessionRoster(cc,{...body,revision:view.revision,groups:changed,requestId:"race"})]);
      assert.equal(outcomes[1].status,"fulfilled");
      if((await db.BubV2Day.findOne({runId}).lean()).state!=="OPEN")await bubV2Action(next,"day-open",{runId,contentVersion:1},when);
      assert.equal((await bubV2SessionRoster(cc,runId)).canEdit,true);
      for(const group of changed)await bubV2Action(next,"completion-group-close",{runId,contentVersion:1,requestId:crypto.randomUUID(),groupId:group.id,reason:"Close the synthetic session after the approved class end."},new Date(+when+241*60000));
      const locked=await bubV2SessionRoster(cc,runId);assert.equal(locked.canEdit,false);
      await assert.rejects(updateV2SessionRoster(cc,{...body,revision:locked.revision,groups:locked.groups,requestId:"after-opening"}),e=>e.status===409);
      assert.equal(await balances(),beforeBalances);assert.equal(await v1(),beforeV1);
    });
  }finally{await mongoose.connection.dropDatabase();await mongoose.disconnect();}
});
