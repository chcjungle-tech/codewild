import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import { createModels,models } from "../lib/db.js";
import { runWithCollege } from "../lib/college-context.js";
import { bubV2Models } from "../lib/bub-v2-models.js";
import { bubV2Action,bubV2Snapshot,prepareBubV2 } from "../lib/bub-v2-foundation.js";
import { blankV2Content,normaliseV2Content,v2ContentReadiness,v2DiscoverySource } from "../lib/bub-v2-content-rules.js";
import { offerV2Genres } from "../lib/bub-v2-predefined.js";
import { bank } from "../lib/research-bank.js";
import { v2ContentFixture } from "./bub-v2-content-fixture.mjs";

test("predefined mode makes custom scenarios optional and preserves all authored data",()=>{
  const custom=v2ContentFixture(),predefined={...structuredClone(custom),discoverySource:"PREDEFINED_7"};
  predefined.genres[0].scenarios[0].prompt="CC work in progress";
  assert.deepEqual(v2ContentReadiness(normaliseV2Content(predefined)),[]);
  assert.deepEqual(normaliseV2Content(predefined).genres,predefined.genres);
  assert.match(v2ContentReadiness({...predefined,discoverySource:"CUSTOM_12"}).join(" "),/scenario/);
  const legacy=structuredClone(custom);delete legacy.discoverySource;
  assert.equal(v2DiscoverySource(legacy),"CUSTOM_12");
  assert.equal(normaliseV2Content(legacy).discoverySource,undefined);
  legacy.genres[0].scenarios[0].prompt="";assert.equal(v2DiscoverySource(legacy),"PREDEFINED_7");
  assert.equal(v2DiscoverySource(blankV2Content()),"PREDEFINED_7");
});

test("seven offers stay stable and replace only reserved genres",()=>{
  const first=offerV2Genres(bank,[],[]);assert.equal(new Set(first).size,7);
  assert.deepEqual(offerV2Genres(bank,first,[]),first);
  const next=offerV2Genres(bank,first,[{genreId:first[2]}]);
  assert.equal(next.length,7);assert.ok(!next.includes(first[2]));
  assert.deepEqual(next.slice(0,6),first.filter(id=>id!==first[2]));
});

test("predefined V2 flow isolates offers, reserves genres, pins questions and preserves accounts",{skip:!process.env.TEST_MONGODB_URI,timeout:120000},async()=>{
  const connection=await mongoose.createConnection(process.env.TEST_MONGODB_URI,{dbName:`v2_predefined_${Date.now()}`}).asPromise();
  try{await runWithCollege({college:{_id:"predefined-test"},connection,models:createModels(connection)},async()=>{
    const db=await bubV2Models();await Promise.all([models.User,models.Credential,models.Cohort,...Object.values(db)].map(model=>model.init()));
    const person=(id,role)=>({_id:id,name:id,role,cohortId:"class",email:`${id}@predefined.invalid`,rewardVersion:2});
    const cc=person("cc","CENTRE_COMMAND"),mc=person("mc","MISSION_COMMANDER"),players=Array.from({length:25},(_,i)=>person(`g${i}`,"GAMER"));
    await models.User.insertMany([cc,mc,...players]);await models.Cohort.create({_id:"class",name:"Predefined test",college:"Test",startDate:"2026-12-17"});
    const at=minute=>new Date(Date.parse("2026-12-17T03:30:00Z")+minute*60000);
    const runId=(await prepareBubV2(cc,{runKey:"predefined",name:"VOW predefined flow",reason:"Isolated predefined bank acceptance.",groups:Array.from({length:5},(_,i)=>({id:`group-${i}`,name:`Group ${i}`,members:players.slice(i*5,i*5+5).map(row=>row._id),commanderId:"mc"}))},at(-30))).programme.id;
    const protect=async()=>JSON.stringify(await Promise.all([models.User.find().sort({_id:1}).lean(),db.BubV2Account.find().sort({_id:1}).lean(),db.BubV2Ledger.find().sort({_id:1}).lean()]));
    const before=await protect();
    const content=v2ContentFixture();content.discoverySource="PREDEFINED_7";content.genres[0].scenarios[0].prompt="CC draft retained";
    for(const genre of content.genres)for(const scenario of genre.scenarios)scenario.title="";
    const call=(actor,action,body={},minute=40)=>bubV2Action(actor,action,{runId,contentVersion:1,...(action.startsWith("discovery-")?{requestId:randomUUID()}:{}),...body},at(minute));
    const view=(actor,minute=40)=>bubV2Snapshot(actor,{runId},at(minute));
    await call(cc,"content-save",{contentVersion:0,content},-20);await call(cc,"content-approve",{reviewed:true,reason:"Review the existing predefined bank and saved CC induction content."},-10);
    const approved=await db.BubV2Day.findOne({runId}).lean();assert.equal(approved.approval.discoveryBank.genres.length,17);
    assert.deepEqual((await db.BubV2ContentRevision.findOne({runId}).lean()).content,normaliseV2Content(content));
    await call(mc,"day-open",{},0);await call(mc,"sod-release",{},36);
    const groups=await db.BubV2Group.find({runId}).lean();
    await db.BubV2LearnerDay.insertMany(players.map((row,index)=>({_id:`receipt-${index}`,cohortId:"class",runId,programmeId:"codewild-bub-v2",programmeVersion:2,userId:row._id,groupId:groups.find(group=>group.members.includes(row._id))._id,contentVersion:1,clockAt:at(1),handbookViewedAt:at(20),handbookAckAt:at(30),sodViewedAt:at(36),sodAckAt:at(36),sodReleaseId:(approved.sod?.id || "fixture-sod")})));
    await Promise.all(players.map(row=>call(row,"discovery-offers",{offerVersion:0})));
    const initial=await view(players[0]);assert.equal(initial.discovery.offeredGenres.length,7);assert.deepEqual(initial.discovery.questionOptions,[]);
    await call(players[0],"discovery-offers",{offerVersion:initial.discovery.offerVersion});assert.deepEqual((await view(players[0])).discovery.offeredGenres,initial.discovery.offeredGenres);
    await assert.rejects(call(players[0],"discovery-select",{choiceVersion:0,genreId:"forged"}),/displayed genres/);
    // Force overlapping persisted offers, then race two real claim commands.
    const group=groups.find(row=>row.members.includes("g0")),state=await db.BubV2GenreChoices.findOne({runId,groupId:group._id});
    const shared=state.offers.find(row=>row.userId==="g0").genreIds[0];state.offers.find(row=>row.userId==="g1").genreIds=state.offers.find(row=>row.userId==="g0").genreIds;state.markModified("offers");await state.save();
    const race=await Promise.allSettled(players.slice(0,2).map(row=>call(row,"discovery-select",{choiceVersion:0,genreId:shared})));
    assert.equal(race.filter(row=>row.status==="fulfilled").length,1);
    const winner=players[race[0].status==="fulfilled"?0:1],loser=players[winner._id==="g0"?1:0];
    await call(loser,"discovery-offers",{offerVersion:(await view(loser)).discovery.offerVersion});assert.equal((await view(loser)).discovery.offeredGenres.length,7);
    for(const row of players){
      let snapshot=await view(row);if(!snapshot.discovery.attempts.length){await call(row,"discovery-offers",{offerVersion:snapshot.discovery.offerVersion});snapshot=await view(row);await call(row,"discovery-select",{choiceVersion:0,genreId:snapshot.discovery.offeredGenres[0].id});}
    }
    for(const group of groups){const claims=await db.BubV2DiscoveryAttempt.find({runId,groupId:group._id}).lean();assert.equal(new Set(claims.map(row=>row.genreId)).size,5);}
    let own=(await view(winner)).discovery;assert.equal(own.questionOptions.length,3);assert.equal(own.attempts[0].scenario,null);
    await assert.rejects(call(winner,"discovery-ready",{choiceVersion:1,understood:true,freshChat:true}),/confirm.*question/);
    const question=own.questionOptions[1];await call(winner,"discovery-question",{choiceVersion:1,questionId:question.id});
    own=(await view(winner)).discovery;assert.equal(own.attempts[0].scenario.id,question.id);assert.equal(own.attempts[0].startedAt,undefined);
    await assert.rejects(call(winner,"discovery-select",{choiceVersion:2,genreId:bank.find(row=>row.id!==own.attempts[0].genreId).id}),/genre is locked/);
    const otherQuestion=bank.find(genre=>genre.id===own.attempts[0].genreId).questions.find(row=>row.id!==question.id);
    await assert.rejects(call(winner,"discovery-question",{choiceVersion:2,questionId:otherQuestion.id}),/confirmed question is locked/);
    await call(winner,"discovery-ready",{choiceVersion:2,understood:true,freshChat:true},43);
    await assert.rejects(call(winner,"discovery-start",{choiceVersion:2},151),/full 90-minute/);
    await call(winner,"discovery-start",{choiceVersion:2},45);const started=(await view(winner,46)).discovery.attempts[0];
    assert.equal(+new Date(started.deadline)-+new Date(started.startedAt),90*60000);assert.equal(started.scenario.prompt,question.prompt);
    await call(winner,"discovery-start",{choiceVersion:2},46);assert.equal(+new Date((await view(winner,47)).discovery.attempts[0].deadline),+new Date(started.deadline));
    const data={conversationUrl:"https://chatgpt.com/share/predefined-submission",findings:"Independent evidence collected for my confirmed predefined question."};
    await call(winner,"discovery-save",{draftVersion:0,data},90);
    await call(winner,"discovery-submit",{draftVersion:1,data,ownWork:true},100);
    const submitted=(await view(winner,101)).discovery.attempts[0];assert.equal(submitted.state,"SUBMITTED");assert.equal(submitted.scenario.id,question.id);
    assert.equal(await db.BubV2DiscoveryRevision.countDocuments({runId,userId:winner._id,kind:"SUBMISSION"}),1);
    assert.ok(!JSON.stringify((await view(mc)).discovery).includes(question.prompt));assert.equal((await view(loser)).discovery.questionOptions.length,3);
    assert.equal(await protect(),before);assert.equal(await db.BubV2GenreChoices.countDocuments({runId}),5);
  });}finally{await connection.dropDatabase();await connection.close();}
});
