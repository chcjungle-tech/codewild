import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { connect, models } from "../lib/db.js";
import { bubV2Models } from "../lib/bub-v2-models.js";
import { planV2TeamRoster, bubV2GroupNamePreview, updateV2GroupName } from "../lib/bub-v2-team-roster.js";
import { prepareBubV2, bubV2PreparationOptions, bubV2Snapshot } from "../lib/bub-v2-foundation.js";
import { createBubV2Handler } from "../lib/bub-v2-http.js";

const people = [
  {_id:"cc",name:"Leena",role:"CENTRE_COMMAND"}, {_id:"mc",name:"Maya",role:"MISSION_COMMANDER"},
  {_id:"g0",name:"Aarav",role:"GAMER",teamId:"viper"}, {_id:"g1",name:"Diya",role:"GAMER",teamId:"viper"},
  {_id:"g2",name:"Nila",role:"GAMER",teamId:"tigers"},
].map(p=>({...p,cohortId:"roster-cohort",email:`${p._id}@roster.invalid`}));
const teams = [{_id:"viper",name:"Viper Syndicate",commanderId:"mc",code:"VPR",cohortId:"roster-cohort"},
  {_id:"tigers",name:"Tiger Trail",code:"TGR",commanderId:"mc",cohortId:"roster-cohort"}, {_id:"empty",name:"Empty team",code:"EMP",cohortId:"roster-cohort"}];
const [cc,mc,g0] = people;
test("V2 recognizes V1's legacy MC assignment only for original alpha teams",()=>{
  const commander={_id:"usr_mc01",name:"Commander Vikramaditya",role:"MISSION_COMMANDER"};
  const learner={_id:"aarav",name:"Aarav",role:"GAMER",teamId:"team_01"};
  const team={_id:"team_01",name:"Viper Syndicate"};
  const input=JSON.stringify([commander,learner,team]);
  const roster=planV2TeamRoster([commander,learner],[team]);
  assert.deepEqual(roster.problems,[]);assert.equal(roster.groups[0].commanderId,"usr_mc01");
  assert.equal(JSON.stringify([commander,learner,team]),input);
  for(const unavailable of [{...commander,active:false},{...commander,permissions:["reports:read"]},{...commander,cohortId:"another"}])
    assert.match(planV2TeamRoster([unavailable,learner],[team]).problems.join(" "),/assign an active MC/);
  assert.match(planV2TeamRoster([commander,learner],[{...team,commanderId:"missing-explicit-mc"}]).problems.join(" "),/assign an active MC/);
  assert.match(planV2TeamRoster([commander,{...learner,teamId:"new-team"}],[{...team,_id:"new-team"}]).problems.join(" "),/assign an active MC/);
  assert.match(planV2TeamRoster([commander,learner],[{...team,cohortId:"another"}]).problems.join(" "),/assign an active MC/);
  const explicit={_id:"other-mc",name:"Assigned MC",role:"MISSION_COMMANDER"};
  assert.equal(planV2TeamRoster([commander,explicit,learner],[{...team,commanderId:explicit._id}]).groups[0].commanderId,explicit._id);
});
test("saved teams retain names, memberships and MC without alphabetical splitting",()=>{
  const options=planV2TeamRoster(people,teams);
  assert.deepEqual(options.problems,[]); assert.equal(options.groups.length,2); assert.equal(options.emptyTeamCount,1);
  assert.deepEqual(options.groups.find(g=>g.sourceTeamId==="viper").members,["g0","g1"]);
  assert.equal(options.rosterRevision,planV2TeamRoster([...people].reverse(),[...teams].reverse()).rosterRevision);
  assert.notEqual(options.rosterRevision,planV2TeamRoster(people,teams.map(t=>({...t,name:`${t.name}!`}))).rosterRevision);
});
test("unassigned, discontinued, oversized, paused and missing-MC teams need CC attention",()=>{
  const invalid = [...people.map(p=>p._id==="g0"?{...p,teamId:"missing"}:p),
    ...Array.from({length:5},(_,i)=>({_id:`extra-${i}`,name:`Extra ${i}`,role:"GAMER",teamId:"tigers"})),
    {_id:"discontinued",name:"Former member",role:"GAMER",teamId:"viper",teamMembershipStatus:"DISCONTINUED"}];
  const result = planV2TeamRoster(invalid,teams.map(t=>t._id==="tigers"?{...t,commanderId:"unknown",membershipPaused:true}:t));
  for(const message of [/Aarav: assign/,/discontinued/,/six|6 active/,/paused/,/assign an active MC/]) assert.match(result.problems.join(" "),message);
  assert.equal(result.groups.find(g=>g.sourceTeamId==="tigers").members.length,6);
  assert.match(planV2TeamRoster(people.map(p=>p.role==="MISSION_COMMANDER"?{...p,permissions:["reports:read"]}:p),teams).problems.join(" "),/game access/);
});

test("team preparation and audited existing-session name correction preserve V1 and V2 accounts",{skip:!process.env.TEST_MONGODB_URI,timeout:120000},async t=>{
  const uri=new URL(process.env.TEST_MONGODB_URI);uri.pathname=`/v2_roster_${Date.now()}`;process.env.MONGODB_URI=uri.toString();
  await connect();const db=await bubV2Models(); await Promise.all([...Object.values(db),models.Team,models.User,models.Cohort].map(m=>m.init()));
  try {
    await models.User.insertMany(people); await models.Team.insertMany(teams); await models.Cohort.create({_id:cc.cohortId,name:"Roster fixture",college:"Synthetic",startDate:"2026-12-17"});
    await models.User.create({_id:"outside",name:"Outside",email:"outside@roster.invalid",role:"GAMER",cohortId:"another",teamId:"outside-team"});
    await models.Team.create({_id:"outside-team",name:"Outside secret",code:"OUT",cohortId:"another",commanderId:"mc"});
    const beforeV1=JSON.stringify(await Promise.all([models.User.find().sort({_id:1}).lean(),models.Team.find().sort({_id:1}).lean()]));
    let options=await bubV2PreparationOptions(cc);
    assert.equal(JSON.stringify(options).includes("Outside"),false);
    const prep = (key,opts=options)=>({runKey:key,name:"Day 1",reason:"Review existing team roster for Day 1.",groups:opts.groups,rosterRevision:opts.rosterRevision});
    await t.test("changed roster and forged team labels are rejected atomically",async()=>{
      const forged=prep("forged"); forged.groups=forged.groups.map(g=>({...g,name:"Forged name"}));
      await assert.rejects(prepareBubV2(cc,forged),e=>e.status===409);
      await models.Team.updateOne({_id:"viper"},{$set:{name:"Viper Syndicate II"}});
      await assert.rejects(prepareBubV2(cc,prep("stale")),/Refresh teams/);
      assert.equal(await db.BubV2Run.countDocuments(),0);assert.equal(await db.BubV2Account.countDocuments(),0);
      await models.Team.updateOne({_id:"viper"},{$set:{name:"Viper Syndicate"}});
    });
    let run;
    await t.test("team-source preparation opens V2 accounts once and each role sees saved names",async()=>{
      run=(await prepareBubV2(cc,prep("from-teams"))).programme.id;
      assert.equal((await prepareBubV2(cc,prep("from-teams"))).created,false);
      assert.equal(await db.BubV2Account.countDocuments(),5);assert.equal(await db.BubV2Ledger.countDocuments(),5);
      const group=await db.BubV2Group.findOne({sourceTeamId:"viper"}).lean();assert.notEqual(group._id,"viper");
      for(const actor of [cc,mc,g0]) assert.ok((await bubV2Snapshot(actor,{runId:run})).groups.some(g=>g.name==="Viper Syndicate"));
    });
    const legacy=(await prepareBubV2(cc,{runKey:"legacy",name:"Old session",reason:"Existing saved V2 groups fixture.",groups:[
      {id:"a",name:"Group 1",members:["g0","g1"],commanderId:"mc"},{id:"b",name:"Group 2",members:["g2"],commanderId:"mc"}]})).programme.id;
    const savedGroup=await db.BubV2Group.findOne({runId:legacy,key:"a"}).lean();
    await db.BubV2Account.updateOne({runId:legacy,subjectId:savedGroup._id},{$set:{balance:0,correctionDebt:20}});
    await db.BubV2ForestRelease.create({_id:"saved-release",cohortId:cc.cohortId,programmeId:"codewild-bub-v2",programmeVersion:2,runId:legacy,packVersion:1,groupId:savedGroup._id,stage:"FOREST",actorId:"mc",at:new Date()});
    const unchanged=async()=>JSON.stringify(await Promise.all([db.BubV2Account.find().sort({_id:1}).lean(),db.BubV2Ledger.find().sort({_id:1}).lean(),db.BubV2Enrollment.find().sort({_id:1}).lean(),db.BubV2Run.find().select("-lifecycleFence").sort({_id:1}).lean(),db.BubV2ForestRelease.find().lean()]));
    const before=await unchanged();let row,body;
    await t.test("preview is CC-only and confirms exact membership and MC",async()=>{
      for(const actor of [mc,g0]) await assert.rejects(bubV2GroupNamePreview(actor,legacy),e=>e.status===403);
      await assert.rejects(bubV2GroupNamePreview(cc,"no-such-run"),e=>e.status===404);
      row=(await bubV2GroupNamePreview(cc,legacy)).rows.find(r=>r.currentName==="Group 1");assert.equal(row.status,"READY");assert.equal(row.newName,"Viper Syndicate");
      body={runId:legacy,groupId:row.groupId,sourceTeamId:row.sourceTeamId,labelVersion:row.labelVersion,previewHash:row.previewHash,reviewed:true,reason:"Reviewed exact members and MC; use saved team name.",requestId:"rename-once"};
    });
    await t.test("confirmation rejects stale match, unreviewed, unauthorized and cross-session edits",async()=>{
      await assert.rejects(updateV2GroupName(mc,body),e=>e.status===403);
      await assert.rejects(updateV2GroupName(g0,body),e=>e.status===403);
      await assert.rejects(updateV2GroupName(cc,{...body,reviewed:false}));
      await assert.rejects(updateV2GroupName(cc,{...body,runId:run}),e=>e.status===404);
      await models.Team.updateOne({_id:"viper"},{$set:{name:"Changed during review"}});
      await assert.rejects(updateV2GroupName(cc,body),e=>e.status===409);
      await models.Team.updateOne({_id:"viper"},{$set:{name:"Viper Syndicate"}});
    });
    await t.test("concurrent duplicate confirmation is audited once; progress, balances and debt stay untouched",async()=>{
      const result=await Promise.all([updateV2GroupName(cc,body),updateV2GroupName(cc,body)]);
      assert.deepEqual(result[0],result[1]);assert.equal(await db.BubV2GroupLabelEvent.countDocuments(),1);
      assert.equal(await unchanged(),before);
      await assert.rejects(updateV2GroupName(cc,{...body,reason:"A different correction using the same request."}),e=>e.status===409);
      const group=await db.BubV2Group.findById(row.groupId).lean();assert.equal(group.name,"Viper Syndicate");assert.equal(group.labelVersion,1);assert.deepEqual(group.members,["g0","g1"]);
      for(const actor of [mc,g0]) assert.ok((await bubV2Snapshot(actor,{runId:legacy})).groups.some(g=>g.name==="Viper Syndicate"));
    });
    await t.test("an audit failure rolls back the label correction",async()=>{
      const other=(await bubV2GroupNamePreview(cc,legacy)).rows.find(r=>r.currentName==="Group 2");
      const create=db.BubV2GroupLabelEvent.create;
      db.BubV2GroupLabelEvent.create=async()=>{throw new Error("Synthetic audit failure");};
      try {await assert.rejects(updateV2GroupName(cc,{...body,requestId:"rollback",groupId:other.groupId,sourceTeamId:other.sourceTeamId,labelVersion:other.labelVersion,previewHash:other.previewHash}),/Synthetic audit failure/);}
      finally {db.BubV2GroupLabelEvent.create=create;}
      assert.equal((await db.BubV2Group.findById(other.groupId).lean()).name,"Group 2");assert.equal(await db.BubV2GroupLabelEvent.countDocuments(),1);
    });
    await t.test("mixed rosters and changed MCs require manual review",async()=>{
      await models.User.updateOne({_id:"g1"},{$set:{teamId:"tigers"}});
      assert.equal((await bubV2GroupNamePreview(cc,legacy)).rows.find(r=>r.groupId===row.groupId).status,"REVIEW_REQUIRED");
      await models.User.updateOne({_id:"g1"},{$set:{teamId:"viper"}});
      await models.Team.updateOne({_id:"viper"},{$set:{commanderId:"different-mc"}});
      assert.equal((await bubV2GroupNamePreview(cc,legacy)).rows.find(r=>r.groupId===row.groupId).status,"REVIEW_REQUIRED");
      await models.Team.updateOne({_id:"viper"},{$set:{commanderId:"mc"}});
    });
    await t.test("HTTP preview rejects ambiguous selectors and non-CC readers",async()=>{
      const handler=createBubV2Handler(async()=>cc), url=`http://localhost/api/v2/bub/day1?view=group-names&runId=${legacy}`;
      assert.equal((await handler(new Request(url))).status,200);
      assert.equal((await handler(new Request(url+"&runId=other"))).status,400);
      assert.equal((await createBubV2Handler(async()=>mc)(new Request(url))).status,403);
    });
    assert.equal(JSON.stringify(await Promise.all([models.User.find().sort({_id:1}).lean(),models.Team.find().sort({_id:1}).lean()])),beforeV1);
    await t.test("database preparation preserves the original implicit MC assignment without modifying V1 teams",async()=>{
      const legacyCC={_id:"legacy-cc",name:"Legacy CC",role:"CENTRE_COMMAND",email:"legacy-cc@roster.invalid",cohortId:"alpha"};
      const legacyMC={_id:"usr_mc01",name:"Commander Vikramaditya",role:"MISSION_COMMANDER",email:"legacy-mc@roster.invalid",cohortId:"alpha"};
      await models.Cohort.create({_id:"alpha",name:"Original cohort",college:"Synthetic",startDate:"2026-12-17"});
      await models.User.insertMany([legacyCC,legacyMC,{_id:"legacy-player",name:"Legacy player",role:"GAMER",email:"legacy-player@roster.invalid",teamId:"team_01",cohortId:"alpha"}]);
      await models.Team.create({_id:"team_01",name:"Viper Syndicate",code:"VPR",cohortId:"alpha"});
      await models.Team.updateOne({_id:"team_01"},{$unset:{cohortId:1}});
      const original=JSON.stringify(await models.Team.findById("team_01").lean());
      const saved=await bubV2PreparationOptions(legacyCC);assert.deepEqual(saved.problems,[]);assert.equal(saved.groups[0].commanderId,legacyMC._id);
      const created=await prepareBubV2(legacyCC,prep("legacy-assignment",saved));
      const view=await bubV2Snapshot(legacyMC,{runId:created.programme.id});
      assert.equal(view.groups[0].name,"Viper Syndicate");assert.equal(view.groups[0].commanderId,legacyMC._id);
      assert.equal(JSON.stringify(await models.Team.findById("team_01").lean()),original);
    });
  } finally {await mongoose.connection.dropDatabase();await mongoose.disconnect();}
});
