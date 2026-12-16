// Disposable local browser QA. Never reads the application's environment file.
process.env.TENANCY_ENABLED = "false";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import mongoose from "mongoose";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { models } from "../lib/db.js";
import { seed } from "../lib/seed.js";
import { fixtureConfig } from "../tests/day-one-fixture.mjs";
import { newLevelOne, scoreLevelOne } from "../lib/level-one-rules.js";
import { blankProgram, validateDayContent } from "../lib/week-one-program-rules.js";
import { hashPassword } from "../lib/password.js";
import { starterFlightContent } from "../lib/flight-starter-content.js";
import { flightLevelId } from "../lib/week-one-levels.js";

const replica = await MongoMemoryReplSet.create({ binary:{version:"7.0.24"}, replSet:{count:1,storageEngine:"wiredTiger"} });
process.env.MONGODB_URI = replica.getUri("mission_two_browser_qa");
let server;
async function close(){if(server)server.kill();await mongoose.disconnect();await replica.stop();}
process.once("SIGINT",async()=>{await close();process.exit(0);});
process.once("SIGTERM",async()=>{await close();process.exit(0);});
try{
  await seed();
  const now=new Date(), start=new Date(+now-120000).toISOString(), deadline=new Date(+now+3600000).toISOString();
  const config=fixtureConfig();
  Object.assign(config,{day:now.toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"}),availableAt:start,officialStart:start,clockCutoff:deadline,closingCutoff:deadline,revealAfter:deadline,durationMinutes:60,weekdays:[0,1,2,3,4,5,6]});
  config.genres[0].question="How should a college portal protect private student records?";
  const userId="usr_g01";
  await models.User.updateOne({_id:userId},{$set:{name:"Mission 2 QA Player",username:"mission2qa",email:"mission2qa@example.invalid",cohortId:"alpha",active:true,rewardVersion:2,xp:0,trophies:0,hp:5,energy:3}});
  await models.Credential.updateOne({_id:userId},{$set:{passwordHash:await hashPassword("Mission2-QA-Only!"),mustChangePassword:false,failures:0}},{upsert:true});
  await models.DayOneSetup.create({_id:"alpha",revision:0,released:config,draft:config});
  await models.WeekOneRelease.create({_id:"alpha",revision:0,days:[1,2,3,4,5].map(day=>({day,state:day===1?"OPEN":"DRAFT",...(day===1?{content:config,officialStart:start,scheduledEnd:deadline,openedAt:start}:{})}))});
  await models.WeekOneProgram.create({_id:"alpha",version:0,data:{...blankProgram(),progressionMode:"COMPLETION",flightLaunch:{openedAt:start}}});
  const transcript=`User: How should a college portal protect private student records? Compare sign-in with permission checks and give sources.\nAssistant: Signing in establishes identity. Permission checks decide which private student records a person may view. Compare these alternatives carefully: allowing every signed-in user to see every record is unsafe, whereas checking ownership and role on each request protects student information. Read https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html for the authorization guidance.\nUser: What does that comparison mean for a student account?\nAssistant: A student should receive only the access needed for their approved activities. Signing in alone does not establish permission to see another person's private records.\nUser: How should teachers verify these claims and their limitations?\nAssistant: Teachers should check the institution's actual access policy, test permitted and forbidden requests, and review the evidence. This fictional transcript is seeded for local browser QA only; it is not a real student's research.`;
  const submission={id:"synthetic-research-qa",url:"https://chatgpt.com/share/synthetic-qa-example",transcript,at:start};
  const data={config,availableAt:start,clockAt:start,genreId:config.genres[0].id,acknowledgedAt:start,startedAt:start,deadline,submissions:[submission],ledger:[],verification:{revision:submission.id,status:"VERIFIED"},missionEnergy:{policy:"free-missions-v2"},levelOne:{...newLevelOne(),claimCheckRequired:true}};
  data.levelOne.automatic=scoreLevelOne(data,submission);
  await models.DayOneRecord.create({_id:`alpha:${userId}`,cohortId:"alpha",userId,version:0,data});
  await models.FlightOpening.create({_id:JSON.stringify(["alpha",userId]),cohortId:"alpha",userId,completedAt:now});
  if (process.argv.includes("--audit")) {
    const days=[{day:1,state:"OPEN",content:config,officialStart:start,scheduledEnd:deadline,openedAt:start},...[2,3,4,5].map(day=>({day,state:"OPEN",content:validateDayContent(day,{...starterFlightContent(day,config),officialStart:start,closingCutoff:deadline,nudgeAt:new Date(+now+1800000).toISOString()},config),officialStart:start,scheduledEnd:deadline,openedAt:start,contentVersion:1}))];
    await models.WeekOneRelease.updateOne({_id:"alpha"},{$set:{days}});
    const base=await models.User.findById(userId).lean();
    const passwordHash=await hashPassword("Browser-QA-Only!");
    for (const [id, username] of [["usr_mc01", "auditcommander"], ["usr_cc01", "auditcentre"]]) {
      await models.User.updateOne({_id:id}, {$set:{username,cohortId:"alpha",active:true}});
      await models.Credential.updateOne({_id:id}, {$set:{passwordHash,mustChangePassword:false,failures:0}}, {upsert:true});
    }
    for(const level of [2,3,4,5,6]) {
      const id=`audit-level-${level}`, username=level===6?"auditphase2":`auditlevel${level}`;
      await models.User.create({...base,_id:id,name:level===6?"Phase 2 QA Player":`Level ${level} QA Player`,username,email:`${username}@example.invalid`,xp:150,trophies:30});
      await models.Credential.create({_id:id,passwordHash,mustChangePassword:false,failures:0});
      const saved=structuredClone(data);
      saved.levelOne.automatic={...saved.levelOne.automatic,completed:true,stars:3};
      saved.claimCheck={at:start,researchRevisionId:submission.id,answers:{claim:"Synthetic completed prerequisite for browser QA only.",source:"https://example.invalid/qa",verdict:"UNCERTAIN",finding:"Synthetic saved prerequisite. This is not a real learner submission."}};
      await models.DayOneRecord.create({_id:`alpha:${id}`,cohortId:"alpha",userId:id,version:0,data:saved});
      for(let day=2;day<Math.min(level,6);day++)await models.WeekOneLevel.create({_id:flightLevelId("alpha",id,day),cohortId:"alpha",userId:id,day,version:0,data:{attempt:1,history:[],awards:[],automatic:{completed:true,stars:3},creditedTrophies:0,creditedXp:0}});
      await models.FlightOpening.create({_id:JSON.stringify(["alpha",id]),cohortId:"alpha",userId:id,completedAt:now});
      if(level===6){
        const teamId="qa-phase-two-team";
        await models.Team.create({_id:teamId,name:"QA crew",code:"QA",cohortId:"alpha"});
        await models.User.updateOne({_id:id},{$set:{teamId}});
        await models.WeekOneProgram.updateOne({_id:"alpha"},{$set:{"data.flightGraduation":{policy:"FIVE_LEVEL_COMPLETION",entries:{[id]:{teamId,releasedAt:start}},releases:[{id:"qa-release",at:start,teams:[{id:teamId,name:"QA crew",members:[id]}]}]}}});
        await models.CrashArrival.create({_id:JSON.stringify(["alpha",id]),cohortId:"alpha",userId:id,completedAt:now,characterSelectedAt:now});
        if (process.argv.includes("--phase-two")) {
          // Synthetic browser prerequisites only; task repairs and submission
          // remain interactive. These records exist only in this memory DB.
          await models.Cohort.updateOne({_id:"alpha"},{$set:{workingCalendar:{timeZone:"Asia/Kolkata",weekdays:[0,1,2,3,4,5,6]},attendanceHours:{startTime:"00:00",endTime:"23:59"}}});
          await models.Attendance.create({_id:`qa-phase-two:${id}`,userId:id,cohortId:"alpha",day:config.day,clockAt:new Date(+now-60000),sessionState:"ACTIVE",cutoffAt:new Date(+now+3600000)});
          const { academyAction } = await import("../lib/academy.js");
          await academyAction(await models.User.findById(id).lean(),{teamId,action:"ENTER_LEVEL",level:1});
        }
      }
    }
    console.log("Audit accounts: auditlevel2, auditlevel3, auditlevel4, auditlevel5, auditphase2. Password: Browser-QA-Only! All prerequisites are synthetic.");
    try {
      const { snapshot } = await import("../lib/snapshot.js");
      await snapshot(await models.User.findById("audit-level-6").lean());
    } catch (error) { console.error("Phase 2 fixture smoke check:", error.stack); }
  }
  server=spawn(process.execPath,["node_modules/next/dist/bin/next","dev","--webpack","--hostname","127.0.0.1","--port","3117"],{windowsHide:true,stdio:"inherit",env:{...process.env,CODEWILD_BUILD_CHECK:"1",DEMO_MODE:"false",SESSION_SECRET:randomBytes(48).toString("hex"),APP_ORIGIN:"http://127.0.0.1:3117",MASTER_MONGODB_URI:"",TENANT_MONGODB_URI:"",BLOB_READ_WRITE_TOKEN:"",LIVEKIT_URL:"",SMTP_HOST:"",WEEK1_NOTIFICATION_WEBHOOK_URL:"",WEEK1_NOTIFICATION_WEBHOOK_TOKEN:"",WEEK1_COLLEGE_CONTACTS_JSON:"{}"}});
  server.once("exit",async code=>{server=null;await close();process.exit(code||0);});
  console.log("Disposable Mission 2 QA: http://127.0.0.1:3117 — username mission2qa, password Mission2-QA-Only! — Mission 1 is a synthetic checkpoint.");
}catch(error){console.error(error);await close();process.exitCode=1;}
