import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import {randomUUID} from "node:crypto";
import {connect,models} from "../lib/db.js";
import {bubV2Models} from "../lib/bub-v2-models.js";
import {bubV2Action,bubV2Snapshot,prepareBubV2} from "../lib/bub-v2-foundation.js";
import {bubV2SessionRoster,updateV2SessionRoster} from "../lib/bub-v2-session-roster.js";
import {moveOrSwapV2Player} from "../lib/bub-v2-roster-rules.js";
import {mergeV2DailyAccess,mergeV2ReleaseAccess} from "../lib/bub-v2-transfer-access.js";
import {v2ContentFixture,v2ForestFixture,v2DailyFixture} from "./bub-v2-content-fixture.mjs";
import {v2CurrentStaffSelection} from "../lib/bub-v2-staff-ui.js";

test("staff selection follows the currently authorized roster when a group or learner moves",()=>{
  const detail={groups:[{id:"b"}],enrollments:[{groupId:"b",userId:"g2"},{groupId:"b",userId:"g3"}]};
  assert.deepEqual(v2CurrentStaffSelection(detail,false,"a","g0"),{groupId:"b",learnerId:"g2"});
  assert.deepEqual(v2CurrentStaffSelection(detail,false,"b","g0"),{groupId:"b",learnerId:"g2"});
  assert.deepEqual(v2CurrentStaffSelection(detail,false,"b","g3"),{groupId:"b",learnerId:"g3"});
});

test("carried releases preserve example windows and never extend a quiz deadline",()=>{
  const row=(stage,minute,deadline)=>({stage,packVersion:1,at:new Date(minute*60000),...(deadline?{deadline:new Date(deadline*60000)}:{})});
  const preserved=[row("EXAMPLE_1",195),row("QUIZ",205,220)];
  const current=[row("EXAMPLE_1",185),row("EXAMPLE_2",195),row("QUIZ",210,225)];
  const effective=mergeV2DailyAccess(current,preserved,1);
  assert.equal(+effective.find(r=>r.stage==="EXAMPLE_1").at,195*60000);
  assert.equal(+effective.find(r=>r.stage==="EXAMPLE_2").at,205*60000);
  assert.equal(+effective.find(r=>r.stage==="QUIZ").deadline,220*60000);
  assert.equal(mergeV2ReleaseAccess(current,preserved,2).length,0);
});

test("opened-session transfers preserve live progress, fixed timers, evidence, pairing and credit ownership",{skip:!process.env.TEST_MONGODB_URI,timeout:180000},async t=>{
  const uri=new URL(process.env.TEST_MONGODB_URI);uri.pathname=`/open_roster_${Date.now()}`;process.env.MONGODB_URI=uri.toString();await connect();const db=await bubV2Models();
  await Promise.all([...Object.values(db),models.User,models.Cohort].map(m=>m.init()));
  const make=(id,role)=>({_id:id,name:id,role,cohortId:"class",email:`${id}@open-roster.invalid`});
  const cc=make("cc","CENTRE_COMMAND"),mc=make("mc","MISSION_COMMANDER"),next=make("next","MISSION_COMMANDER"),players=Array.from({length:4},(_,i)=>make(`g${i}`,"GAMER"));
  const at=minute=>new Date(Date.parse("2026-12-20T09:00:00Z")+minute*60000),context={dailySessionToken:"a".repeat(64)};let runId;
  const call=(actor,action,body={},minute=0)=>bubV2Action(actor,action,{runId,contentVersion:1,...(/^(discovery|forest|daily|quest|completion)-/.test(action)?{requestId:randomUUID()}:{}),...(/^(forest|daily)-/.test(action)?{packVersion:1}:{}),...body},at(minute),actor._id==="g0"?context:{});
  const view=(actor,minute)=>bubV2Snapshot(actor,{runId},at(minute),actor._id==="g0"?context:{});
  const finances=async()=>JSON.stringify(await Promise.all([db.BubV2Account.find({runId}).sort({_id:1}).lean(),db.BubV2Ledger.find({runId}).sort({_id:1}).lean()]));
  const protectedProgress=async()=>JSON.stringify(await Promise.all(["BubV2LearnerDay","BubV2DiscoveryAttempt","BubV2DiscoveryRevision","BubV2DiscoveryReview","BubV2ForestResponse","BubV2ForestEvidence","BubV2DailyAttempt","BubV2DailyRevision","BubV2DailySession","BubV2QuestEntry","BubV2QuestReply","BubV2Eod"].map(name=>db[name].find({runId}).sort({_id:1}).lean())));
  async function swap(minute,mcChange){
    const roster=await bubV2SessionRoster(cc,runId),beforeMoney=await finances(),beforeWork=await protectedProgress();
    let groups=moveOrSwapV2Player(roster.groups,"g0",roster.groups.find(g=>g.members.includes("g2")).id,"g2");
    if(mcChange)groups=groups.map(mcChange);
    const body={runId,revision:roster.revision,groups,requestId:randomUUID(),reason:"Move two active learners and preserve all saved progress and group balances."};
    await Promise.all([updateV2SessionRoster(cc,body,at(minute)),updateV2SessionRoster(cc,body,at(minute))]);
    assert.equal(await finances(),beforeMoney);assert.equal(await protectedProgress(),beforeWork);
  }
  try{
    await models.User.insertMany([cc,mc,next,...players]);await models.Cohort.create({_id:"class",name:"Transfer rehearsal",college:"Synthetic",startDate:"2026-12-20"});
    const v1=JSON.stringify(await models.User.find().sort({_id:1}).lean());
    runId=(await prepareBubV2(cc,{runKey:"transfers",name:"VOW live transfers",reason:"Test real opened-session transfers safely.",groups:[{id:"a",name:"Viper",members:["g0","g1"],commanderId:"mc"},{id:"b",name:"Falcons",members:["g2","g3"],commanderId:"next"}]})).programme.id;
    await call(cc,"content-save",{contentVersion:0,content:v2ContentFixture({date:"2026-12-20",startTime:"09:00",timeZone:"UTC"})},-20);await call(cc,"content-approve",{reviewed:true,reason:"Approve synthetic classroom content for this test."},-10);
    for(const [prefix,content] of [["forest",v2ForestFixture()],["daily",v2DailyFixture()]]){await call(cc,`${prefix}-content-save`,{packVersion:0,content},-9);await call(cc,`${prefix}-content-approve`,{reviewed:true,reason:"Approve synthetic activity pack for this test."},-8);}
    await call(mc,"day-open",{},0);await call(mc,"sod-release",{},35);
    for(const actor of players){await call(actor,"check-in",{},36);await call(actor,"handbook-view",{},36);await call(actor,"handbook-ack",{understood:true},36);const sod=(await view(actor,36)).day.sod.id;await call(actor,"sod-view",{sodReleaseId:sod},36);await call(actor,"sod-ack",{sodReleaseId:sod},36);await call(actor,"discovery-select",{genreId:"genre-1",choiceVersion:0},40);await call(actor,"discovery-ready",{choiceVersion:1,understood:true,freshChat:true},44);await call(actor,"discovery-start",{choiceVersion:1},45);}
    const groups=(await view(cc,46)).groups,a=groups.find(g=>g.name==="Viper").id,b=groups.find(g=>g.name==="Falcons").id;
    await t.test("a running discovery keeps its chosen scenario, draft, check-in and 90-minute deadline",async()=>{
      await call(players[0],"discovery-save",{draftVersion:0,data:{conversationUrl:"https://chatgpt.com/c/transfer-discovery",findings:"Saved independent discovery before moving groups."}},46);
      const original=await db.BubV2DiscoveryAttempt.findOne({runId,userId:"g0"}).lean();
      await swap(50,g=>({...g,commanderId:"next"}));
      const current=await view(players[0],51);assert.equal(current.groups[0].id,b);assert.deepEqual(current.discovery.attempts[0].scenario,original.scenario);assert.equal(+new Date(current.discovery.attempts[0].deadline),+original.deadline);
      await assert.rejects(call(mc,"discovery-support",{userId:"g0",reason:"Former MC must not retain private learner access."},51),e=>e.status===404);
      await call(next,"discovery-support",{userId:"g0",reason:"New MC can support the moved learner without changing the clock."},51);
      for(const actor of players){const attempt=await db.BubV2DiscoveryAttempt.findOne({runId,userId:actor._id}).lean();await call(actor,"discovery-submit",{draftVersion:attempt.draftVersion,ownWork:true,data:{conversationUrl:`https://chatgpt.com/c/${actor._id}-transfer`,findings:`Independent original findings from ${actor._id}.`}},120);}
    });
    await t.test("a failed open-session audit rolls back membership and carried access together",async()=>{
      const roster=await bubV2SessionRoster(cc,runId),before=JSON.stringify([await db.BubV2Group.find({runId}).sort({_id:1}).lean(),await db.BubV2Enrollment.find({runId}).sort({_id:1}).lean()]);
      const changed=moveOrSwapV2Player(roster.groups,"g0",roster.groups.find(g=>g.members.includes("g2")).id,"g2"),create=db.BubV2RosterEvent.create;
      db.BubV2RosterEvent.create=async()=>{throw Error("Synthetic open transfer audit failure");};
      try{await assert.rejects(updateV2SessionRoster(cc,{runId,revision:roster.revision,groups:changed,requestId:randomUUID(),reason:"Verify complete rollback of an opened-session transfer."},at(125)),/open transfer audit failure/);}finally{db.BubV2RosterEvent.create=create;}
      assert.equal(JSON.stringify([await db.BubV2Group.find({runId}).sort({_id:1}).lean(),await db.BubV2Enrollment.find({runId}).sort({_id:1}).lean()]),before);
    });
    await t.test("Forest drafts carry prior unlocks, original work counts in the new group, and future old-group releases do not leak",async()=>{
      await call(next,"forest-release",{groupId:b,stage:"FOREST"},145);await call(players[0],"forest-save",{activity:"NETWORK",kind:"ORIGINAL",draftVersion:0,text:"Preserved Network draft before another transfer."},146);
      await swap(150);
      assert.equal((await view(players[0],151)).forest.canParticipate,true);
      for(const activity of ["NETWORK","CACHE"]){const response=await db.BubV2ForestResponse.findOne({runId,userId:"g0",activity}).lean();await call(players[0],"forest-submit",{activity,kind:"ORIGINAL",draftVersion:response?.draftVersion||0,text:`Original ${activity} by g0.`},151);}
      await call(next,"forest-release",{groupId:b,stage:"CONNECTION"},165);
      assert.equal((await view(players[0],165)).forest.content.connectionPrompt,null);
      await call(next,"forest-release",{groupId:a,stage:"FOREST"},165);await call(next,"forest-release",{groupId:a,stage:"CONNECTION"},165);
      for(const actor of players){for(const activity of ["NETWORK","CACHE","CONNECTION"]){if(await db.BubV2ForestResponse.exists({runId,userId:actor._id,activity,originalId:{$exists:true}}))continue;await call(actor,"forest-submit",{activity,kind:"ORIGINAL",draftVersion:0,text:`Independent ${activity} explanation from ${actor._id}.`},166);}}
      await call(next,"forest-release",{groupId:a,stage:"DISCUSSION"},170);await call(next,"forest-release",{groupId:b,stage:"DISCUSSION"},170);
      assert.ok((await view(players[0],170)).forest.content.discussionGuide);
    });
    await t.test("an approved browser and in-flight Daily Five retain their original release, answers and deadline",async()=>{
      for(const [groupId,offset] of [[a,0],[b,1]])for(const [stage,minute] of [["EXAMPLE_1",185],["EXAMPLE_2",195],["QUIZ",205]])await call(next,"daily-release",{groupId,stage},minute+offset);
      await call(players[0],"daily-session-request",{},205);const session=await db.BubV2DailySession.findOne({runId,userId:"g0"}).lean();await call(next,"daily-session-approve",{sessionId:session._id,reason:"Approve this learner's main-game browser."},205);
      await call(players[0],"daily-start",{},205);const answers=Object.fromEntries([1,2,3,4,5].map(i=>[`daily-${i}`,`PRIVATE_APPROVED_KEY_${i}`]));await call(players[0],"daily-save",{draftVersion:0,answers},206);
      const original=await db.BubV2DailyAttempt.findOne({runId,userId:"g0"}).lean();
      await swap(207,g=>g.id===b?{...g,commanderId:"mc"}:g);
      const current=await view(players[0],208);assert.equal(current.daily.mainGame,true);assert.equal(+new Date(current.daily.quiz.deadline),+original.deadline);assert.equal(+new Date(current.daily.attempts[0].deadline),+original.deadline);
      const roster=await bubV2SessionRoster(cc,runId),moved=moveOrSwapV2Player(roster.groups,"g0",roster.groups.find(g=>g.members.includes("g2")).id,"g2");
      await Promise.all([call(players[0],"daily-save",{draftVersion:1,answers:{...answers,"daily-1":"My revised independent answer."}},208),updateV2SessionRoster(cc,{runId,revision:roster.revision,groups:moved,requestId:randomUUID(),reason:"Save quiz answers concurrently with an authorized group move."},at(208))]);
      assert.equal((await db.BubV2DailyAttempt.findOne({runId,userId:"g0"}).lean()).answers["daily-1"],"My revised independent answer.");
      await swap(210);
      await call(players[0],"daily-submit",{draftVersion:2,answers,attempted:true},219);
      assert.equal((await db.BubV2DailyAttempt.findOne({runId,userId:"g0"}).lean()).releaseId,original.releaseId);
    });
    await t.test("new MC owns past questions but stakes, awards and corrections stay on the original financial group",async()=>{
      await call(next,"quest-release",{groupId:a},220);await call(mc,"quest-release",{groupId:b},221);
      const requestId=randomUUID(),question={requestId,kind:"COMPETITION",text:"Original question before another group move.",acceptStake:true,publicConsent:false};
      const receipt=await call(players[0],"quest-submit",question,222);const entry=await db.BubV2QuestEntry.findById(receipt.entryId).lean();assert.equal(entry.groupId,b);
      await swap(223);const scoped=await view(next,224);assert.ok(scoped.quest.entries.some(row=>row.id===entry._id&&row.groupId===a&&row.creditGroupId===b));
      await assert.rejects(call(mc,"quest-judge",{entryId:entry._id,judgmentVersion:0,verdict:"GOOD",reason:"Former MC must not judge the moved player's question."},224),e=>e.status===404);
      await call(next,"quest-judge",{entryId:entry._id,judgmentVersion:0,verdict:"GOOD",reason:"New MC reviews the original question; preserve its charged account."},224);
      const budget=id=>db.BubV2Account.findOne({runId,subjectId:id,asset:"QUESTION_CREDITS"}).lean();assert.equal((await budget(b)).balance,520);assert.equal((await budget(a)).balance,500);
      await call(players[0],"quest-submit",question,224);assert.equal((await budget(a)).balance,500);
      await call(players[0],"quest-submit",{kind:"COMPETITION",text:"New question after moving to the new group.",acceptStake:true,publicConsent:false},225);assert.equal((await budget(a)).balance,470);
      await call(cc,"quest-correct",{entryId:entry._id,judgmentVersion:1,verdict:"NOT_GOOD",reason:"Correct the original award on the original group account."},226);assert.equal((await budget(b)).balance,470);assert.equal((await budget(a)).balance,470);
    });
    await t.test("a saved EOD draft and its release survive a move to a group whose EOD is still unreleased",async()=>{
      await call(next,"completion-eod-release",{groupId:a},230);
      const eod={progress:"COMPLETED",learned:"Completed independent discovery and quiz.",uncertain:"I will revisit my uncertain examples.",nextStep:"Continue practising with my new group."};
      await call(players[0],"completion-eod-save",{draftVersion:0,data:eod},231);
      await swap(232);assert.equal((await view(players[0],232)).completion.canEod,true);
      await call(players[0],"completion-eod-submit",{draftVersion:1,data:eod,truthful:true},232);
      assert.ok((await db.BubV2Eod.findOne({runId,userId:"g0"}).lean()).submittedAt);
    });
    await t.test("an incoming learner cannot skip independent Forest work by joining an advanced group",async()=>{
      // A fresh learner in this disposable run has no personal original evidence.
      await db.BubV2ForestResponse.deleteMany({runId,userId:"g3"});
      await db.BubV2Enrollment.updateOne({runId,userId:"g3"},{$set:{retainedAccess:{forest:[],daily:[],transfers:1}}});
      const snapshot=await view(players[3],210);assert.equal(snapshot.forest.content.discussionGuide,null);assert.equal(snapshot.daily.examples.length,0);assert.equal(snapshot.daily.questions.length,0);
      await assert.rejects(call(players[3],"forest-submit",{activity:"NETWORK",kind:"SUPPORTED",draftVersion:0,text:"A transferred learner cannot skip independent original evidence."},210),e=>e.status===409);
    });
    await t.test("locked predefined genres and questions survive a transfer even when the destination already claimed that genre",async()=>{
      runId=(await prepareBubV2(cc,{runKey:"genre-transfer",name:"VOW preserved genre transfers",reason:"Test locked genres through an active-session transfer.",groups:[{id:"a",name:"Viper",members:["g0","g1"],commanderId:"mc"},{id:"b",name:"Falcons",members:["g2","g3"],commanderId:"next"}]})).programme.id;
      const content={...v2ContentFixture({date:"2026-12-20",startTime:"09:00",timeZone:"UTC"}),discoverySource:"PREDEFINED_7"};
      await call(cc,"content-save",{contentVersion:0,content},-20);await call(cc,"content-approve",{reviewed:true,reason:"Approve the original predefined genre bank for this transfer test."},-10);await call(mc,"day-open",{},0);await call(mc,"sod-release",{},35);
      const groups=(await view(cc,35)).groups,bank=(await db.BubV2Day.findOne({runId}).lean()).approval.discoveryBank;
      const scope={cohortId:"class",runId,programmeId:"codewild-bub-v2",programmeVersion:2};
      for(const group of groups)await db.BubV2GenreChoices.create({...scope,_id:`${runId}:1:${group.id}`,groupId:group.id,contentVersion:1,bankVersion:bank.version,revision:1,offers:group.members.map(userId=>({userId,genreIds:bank.genres.slice(0,7).map(row=>row.id)})),claims:[]});
      for(const actor of [players[0],players[2]]){
        await call(actor,"check-in",{},36);await call(actor,"handbook-view",{},36);await call(actor,"handbook-ack",{understood:true},36);const sod=(await view(actor,36)).day.sod.id;await call(actor,"sod-view",{sodReleaseId:sod},36);await call(actor,"sod-ack",{sodReleaseId:sod},36);
        await call(actor,"discovery-select",{genreId:bank.genres[0].id,choiceVersion:0},40);await call(actor,"discovery-question",{choiceVersion:1,questionId:bank.genres[0].questions[0].id},41);await call(actor,"discovery-ready",{choiceVersion:2,understood:true,freshChat:true},44);await call(actor,"discovery-start",{choiceVersion:2},45);
      }
      const before=await protectedProgress(),money=await finances(),roster=await bubV2SessionRoster(cc,runId),destination=roster.groups.find(g=>g.members.includes("g3"));
      await updateV2SessionRoster(cc,{runId,revision:roster.revision,groups:moveOrSwapV2Player(roster.groups,"g0",destination.id,"g3"),reason:"Preserve both existing locked genres when learners join the same group.",requestId:randomUUID()},at(50));
      assert.equal(await protectedProgress(),before);assert.equal(await finances(),money);
      const choices=await db.BubV2GenreChoices.findOne({runId,groupId:destination.id}).lean();assert.equal(choices.claims.filter(row=>row.genreId===bank.genres[0].id).length,2);
      const current=await view(players[0],51);assert.equal(current.discovery.attempts[0].genreId,bank.genres[0].id);assert.equal(current.discovery.attempts[0].scenario.id,bank.genres[0].questions[0].id);
      const departed=await db.BubV2GenreChoices.findOne({runId,groupId:roster.groups.find(g=>g.members.includes("g0")).id}).lean();assert.equal(departed.claims.some(row=>row.userId==="g0"),false);
    });
    assert.equal(JSON.stringify(await models.User.find().sort({_id:1}).lean()),v1);
    assert.equal(await db.BubV2Account.countDocuments({runId,asset:"ENERGY",balance:5}),4);
  }finally{await mongoose.connection.dropDatabase();await mongoose.disconnect();}
});
