// Entirely synthetic databases; does not load .env.local or use application data.
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { createModels } from "../lib/db.js";
import { registryModels, closeCollegeConnections } from "../lib/college-registry.js";
import { seed } from "../lib/seed.js";
import { runWithCollege } from "../lib/college-context.js";
import { hashPassword } from "../lib/password.js";
import { signToken } from "../lib/session-token.js";
import {existsSync,rmSync} from "node:fs";
import { platformModels } from "../lib/platform-auth.js";
import { defaultSetup, localParts, validateSetup } from "../lib/day-one-rules.js";
import { scheduleInstant } from "../lib/day-one-setup.js";
import { researchConfig, researchMode, provisionResearch } from "../lib/research.js";
import { blankProgram, validateDayContent } from "../lib/week-one-program-rules.js";
import { initialDays, prepareDay } from "../lib/week-one-rules.js";
import { starterFlightContent } from "../lib/flight-starter-content.js";
import { ORIGINAL_LEVEL_ONE_WORKFLOW } from "../lib/original-level-one.js";

// A saved historical launch exercises V1 receipts, review notices and retries.
// New launch requests must not manufacture this already-approved fixture.
async function historicalFlight(models, cohortId, userId) {
  const now = new Date(), at = now.toISOString(), base = defaultSetup();
  const day = localParts(now, base.timeZone).day;
  const config = validateSetup(researchConfig({
    ...base, day, startTime: "00:00", endTime: "23:59",
    availableAt: scheduleInstant(day, "00:00", base.timeZone),
    officialStart: scheduleInstant(day, "00:00", base.timeZone),
    clockCutoff: scheduleInstant(day, "00:30", base.timeZone),
    closingCutoff: scheduleInstant(day, "23:59", base.timeZone),
    revealAfter: new Date(+now + 8 * 86400000).toISOString(),
    selectionMode: researchMode, questionSelection: "PLAYER_CHOICE",
    bankApproval: "Saved synthetic approval for the historical regression fixture.",
    researchGroups: [{ members: [userId] }],
    markingInstructions: "Review the saved synthetic evidence using the frozen rubric before approving results.",
    championPrompt: "Explain a verified claim, its independent evidence and one limitation without assistance.",
  }));
  config.version = 1;
  config.genres = config.genres.map(genre => ({ ...genre, version: 1 }));
  await provisionResearch(config, cohortId, null, { allowSmallGroups: true });
  config.releasedAt = at;
  await models.DayOneSetup.create({ _id: cohortId, revision: 1, draft: config, released: config, versions: [config] });
  const release = { _id: cohortId, days: initialDays() };
  for (const number of [1, 2, 3, 4, 5]) {
    const content = number === 1 ? config : { ...validateDayContent(number, starterFlightContent(number, config), config), version: 1 };
    prepareDay(release, number, content, "launch-cc", at);
  }
  Object.assign(release.days[0], { state: "OPEN", openedAt: at, openedBy: "launch-cc" });
  await models.WeekOneRelease.create(release);
  await models.WeekOneProgram.create({ _id: cohortId, data: {
    ...blankProgram(), progressionMode: "COMPLETION",
    flightLaunch: { openedAt: at, openedBy: "launch-cc", version: 1 },
  } });
}
const replica = await MongoMemoryReplSet.create({ binary: { version: "7.0.24" }, replSet: { count: 1 } });
let server, output = "", checks = 0;
const connections = [], suffix = randomUUID().replaceAll("-", "");
const port = Number(process.env.COLLEGE_TEST_PORT || 3199), base = `http://127.0.0.1:${port}`;
const password = "Synthetic-test-password-123";
const cookieFrom=response=>response.headers.getSetCookie().map(value=>value.split(";")[0]).filter(value=>!value.endsWith("=")).join("; ");
try {
  process.env.MONGODB_URI = replica.getUri(`http_legacy_${suffix}`);
  process.env.TENANT_MONGODB_URI = process.env.MONGODB_URI;
  process.env.MASTER_MONGODB_URI = process.env.MONGODB_URI;
  process.env.MASTER_DB_NAME = `http_registry_${suffix}`;
  process.env.TENANCY_ENABLED = "true";
  process.env.SESSION_SECRET = "synthetic-http-college-session-secret-at-least-32-chars";
  const { College } = await registryModels(); await College.init();
  const colleges = [];
  for (const [index, slug] of ["college-for-test", "second-college"].entries()) {
    const connection = await mongoose.createConnection(process.env.MONGODB_URI, { dbName: `http_college_${index}_${suffix}` }).asPromise();
    connections.push(connection);
    const models = createModels(connection), college = { _id: randomUUID(), name: index ? "Second College" : "College for test", slug,
      dbName: connection.name, connectionProfile: "DEFAULT", status: "ACTIVE", accessRevision: 1 };
    await College.create(college);
    await runWithCollege({ college, connection, models }, async () => {
      await seed();
      await models.Cohort.updateOne({ _id: "alpha" }, { $set: { college: college.name, currentWeek: 2 } });
      const passwordHash = await hashPassword(password);
      for (const id of ["usr_g01", "usr_mc01", "usr_cc01"]) {
        await models.User.updateOne({ _id: id }, { $set: { username: id, name: `${college.name} ${id}` } });
        if(id==="usr_cc01")await models.User.updateOne({_id:id},{$set:{email:`cc-${index}@http.invalid`}});
        await models.Credential.create({ _id: id, passwordHash, mustChangePassword: false });
      }
      if(index===0){
        for(const cohortId of ["launch", "reviewed-launch"]){
          await models.Cohort.create({_id:cohortId,name:cohortId==="launch"?"Historical flight":"Reviewed launch",college:college.name,startDate:"2026-11-27",currentWeek:1});
          for(const [suffix,role] of [["cc","CENTRE_COMMAND"],["player","GAMER"]]){
            const id=`${cohortId}-${suffix}`;
            await models.User.create({_id:id,name:id,username:id,email:`${id}@http.invalid`,cohortId,role});
            await models.Credential.create({_id:id,passwordHash,mustChangePassword:false});
          }
        }
        await historicalFlight(models, "launch", "launch-player");
      }
      const bytes = Buffer.from(`Private evidence for ${college.name}`), sha256 = createHash("sha256").update(bytes).digest("hex");
      await models.PilotSprint.create({ _id: "same-sprint", cohortId: "alpha", state: "DRAFT", data: { teams: [{ teamId: "team_01", commanderId: "usr_mc01", members: ["usr_g01"] }] } });
      await models.PilotEvidence.create({ _id: "same-file", cohortId: "alpha", sprintId: "same-sprint", teamId: "team_01", userId: "usr_g01", state: "READY",
        data: { provider: "MONGODB", size: bytes.length, sha256, filename: "evidence.csv", contentType: "text/csv" } });
      await models.PrivateReportFile.create({ _id: "same-file", cohortId: "alpha", bytes, sha256 });
    });
    colleges.push(college);
  }
  const env = { ...process.env, DEMO_MODE: "false", APP_ORIGIN: base, BLOB_READ_WRITE_TOKEN: "", CRON_SECRET: "", WEEK1_NOTIFICATION_WEBHOOK_URL: "", WEEK1_COLLEGE_CONTACTS_JSON: "{}" };
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "-p", String(port)], { env, windowsHide: true });
  server.stdout.on("data", bytes => output += bytes); server.stderr.on("data", bytes => output += bytes);
  let ready = false;
  for (let n = 0; n < 80; n++) {
    try { if ((await fetch(`${base}/api/health`)).ok) { ready = true; break; } } catch {}
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  assert.ok(ready, output);
  const request = async (path, { cookie, college, globalCC=false, cohortId="alpha", body, method = body ? "POST" : "GET", status = 200 } = {}) => {
    const target=globalCC&&path.startsWith("/api/")&&!path.startsWith("/api/platform/")?`/api/cc-workspace/${college._id}/${cohortId}/${path.slice(5)}`:path;
    const response = await fetch(base + target, { method, redirect: "manual", headers: {
      ...(cookie ? { Cookie: cookie } : {}), ...(college ? { "x-codewild-college": college._id } : {}),
      ...(body ? { "Content-Type": "application/json", Origin: base } : {}),
    }, ...(body ? { body: JSON.stringify(body) } : {}) });
    const text = await response.text();
    if(Array.isArray(status)) assert.ok(status.includes(response.status),`${method} ${path}: ${response.status}`);
    else assert.equal(response.status, status, `${method} ${path}: ${text.slice(0, 250)}`);
    checks++;
    return { response, text, json: () => JSON.parse(text) };
  };
  const anonymousPortal=await request('/gamer/dashboard');
  assert.ok(!anonymousPortal.text.includes('NEXT_REDIRECT;replace;/platform'),'missing college context must not send a player to CMS');
  assert.ok(anonymousPortal.text.includes('Open the college sign-in URL'),'missing context shows neutral college-link guidance');
  const oldCCCookie=`codewild_session=${signToken('usr_cc01',colleges[0])}`;
  const oldCCPortal=await request(`/c/${colleges[0].slug}`,{cookie:oldCCCookie});
  assert.ok(oldCCPortal.text.includes('vow-login-form'));
  assert.ok(oldCCPortal.text.includes(colleges[0].name));
  assert.ok(!oldCCPortal.text.includes('NEXT_REDIRECT;replace;/platform'),'legacy CC cookies must not hijack public college entry');
  const otherPortal=await request(`/c/${colleges[1].slug}`,{cookie:`${oldCCCookie}; vow_college_entry=${colleges[0].slug}`});
  assert.ok(otherPortal.text.includes(colleges[1].name),'explicit second-college entry wins over remembered first-college context');
  assert.ok(!otherPortal.text.includes('NEXT_REDIRECT;replace;/platform'));
  const rememberedRoot=await request('/',{cookie:`vow_college_entry=${colleges[0].slug}`,status:307});
  assert.equal(new URL(rememberedRoot.response.headers.get('location'),base).pathname,`/c/${colleges[0].slug}`);
  assert.equal(rememberedRoot.response.headers.get('cache-control'),'private, no-store');
  const signedRoot=await request('/',{cookie:`codewild_session=${signToken('usr_g01',colleges[0])}; vow_college_entry=${colleges[1].slug}`,status:307});
  assert.equal(new URL(signedRoot.response.headers.get('location'),base).pathname,'/gamer/dashboard');
  assert.equal(new URL((await request('/',{status:307})).response.headers.get('location'),base).pathname,'/gamer/dashboard');
  // Shared-host portals use the path as identity, not the last entry cookie.
  const first=colleges[0],second=colleges[1],portal=`/c/${first.slug}`;
  const portalLogin=await request(`${portal}/api/auth/login`,{cookie:`vow_college_entry=${second.slug}`,body:{collegeId:first._id,identifier:"usr_g01",password}});
  const portalCookie=cookieFrom(portalLogin.response);
  assert.equal(portalLogin.json().user.collegeId,first._id);
  assert.equal((await request(`${portal}/api/auth/me`,{cookie:portalCookie})).json().user.collegeId,first._id);
  await request(`/c/${second.slug}/api/auth/me`,{cookie:portalCookie,status:409});
  const redirectTarget=result=>result.response.headers.get("location") || result.text.match(/NEXT_REDIRECT;(?:replace|push);([^;]+);/)?.[1];
  const legacyPage=await request('/gamer/dashboard?from=refresh',{cookie:portalCookie,status:[200,307]});
  assert.ok(redirectTarget(legacyPage),"legacy navigation must emit a scoped redirect, including streamed Next responses");
  assert.equal(new URL(redirectTarget(legacyPage),base).pathname,`${portal}/gamer/dashboard`);
  assert.equal(new URL(redirectTarget(legacyPage),base).search,'?from=refresh');
  const page=await request(`${portal}/gamer/dashboard`,{cookie:portalCookie});
  assert.ok(page.text.includes(first.name));assert.ok(!page.text.includes('NEXT_REDIRECT;replace;/platform'));
  const expired=await request(`${portal}/gamer/dashboard`,{cookie:`codewild_session=expired; vow_college_entry=${second.slug}`});
  assert.ok(expired.text.includes(first.name));assert.ok(expired.text.includes('vow-login-form'));assert.ok(!expired.text.includes('CC sign-in'));
  for(const path of [`${portal}/gamer/ide?level=1`,`${portal}/code-studio?workspace=academy&level=3`]){
    const document=await request(path,{cookie:portalCookie,status:[200,307]});
    assert.equal(document.response.headers.get('cross-origin-opener-policy'),'same-origin');assert.equal(document.response.headers.get('cross-origin-embedder-policy'),'credentialless');
    const destination=redirectTarget(document);if(destination)assert.ok(new URL(destination,base).pathname.startsWith(portal+'/'));
  }
  await request(`${portal}/api/auth/logout`,{cookie:portalCookie,college:first,body:{}});
  const signedOut=await request(portal);assert.ok(signedOut.text.includes(first.name));assert.ok(signedOut.text.includes('vow-login-form'));
  const mcLogin=await request(`${portal}/api/auth/login`,{body:{collegeId:first._id,identifier:"usr_mc01",password}});
  const mcEntry=await request(portal,{cookie:cookieFrom(mcLogin.response),status:[200,307]});
  assert.ok(redirectTarget(mcEntry),"MC entry must emit the scoped commander redirect");
  assert.equal(new URL(redirectTarget(mcEntry),base).pathname,`${portal}/commander/dashboard`);
  if(process.argv.includes("--portal-only")){
    console.log(JSON.stringify({checks,passed:true,syntheticOnly:true,base,portal}));
    if(process.argv.includes("--hold")){
      const stopFile=".data/college-portal-browser.done";rmSync(stopFile,{force:true});
      console.log("Browser fixture ready; finish by creating "+stopFile);
      await new Promise(resolve=>{const timer=setInterval(()=>{if(existsSync(stopFile)){clearInterval(timer);resolve();}},250);});
    }
  }else{
  assert.equal((await request("/api/auth/me")).json().authenticated, false);
  assert.ok((await request(`/c/${colleges[0].slug}`)).text.includes(colleges[0].name));
  await request("/api/auth/login", { body: { identifier: "usr_g01", password }, status: 400 });
  await request("/api/auth/login", { body: { collegeSlug: "unknown-college", identifier: "usr_g01", password }, status: 404 });
  await request("/api/auth/login", { body: { collegeId: "nonexistent-college", collegeSlug: colleges[0].slug, identifier: "usr_g01", password }, status: 404 });
  const sessions = [];
  const reviewedSessions={};
  for(const role of ["cc", "player"]){
    const login=await request("/api/auth/login",{body:{collegeId:colleges[0]._id,identifier:`reviewed-launch-${role}`,password}});
    reviewedSessions[role]={college:colleges[0],cookie:cookieFrom(login.response),globalCC:role==="cc",cohortId:"reviewed-launch"};
  }
  await request("/api/week1/program/open-first-part",{...reviewedSessions.player,body:{},status:403});
  const prepared=(await request("/api/week1/program/open-first-part",{...reviewedSessions.cc,body:{}})).json();
  assert.equal(prepared.prepared,true);
  assert.equal(prepared.setupRequired,true);
  assert.equal(prepared.mode,"SCHEDULED");
  assert.equal(prepared.opened,undefined,"preparing a fresh cohort must not open the game");
  assert.equal((await request("/api/week1/program/open-first-part",{...reviewedSessions.cc,body:{}})).json().alreadyPrepared,true);
  const reviewedState=(await request("/api/state",reviewedSessions.player)).json();
  assert.equal(reviewedState.weekOneProgram.progression.mode,"SCHEDULED");
  assert.equal(reviewedState.weekOneProgram.levelOneWorkflow,ORIGINAL_LEVEL_ONE_WORKFLOW);
  assert.equal(reviewedState.weekOneProgram.flightLaunch,null);
  assert.equal(reviewedState.dayOne.config,null,"unreleased draft content stays hidden from players");
  assert.notEqual(reviewedState.playSession.state,"FREE_PLAY");
  const reviewedModels=createModels(connections[0]);
  const reviewedSetup=await reviewedModels.DayOneSetup.findById("reviewed-launch").lean();
  const reviewedRelease=await reviewedModels.WeekOneRelease.findById("reviewed-launch").lean();
  assert.equal(reviewedSetup.draft.durationMinutes,90);
  assert.deepEqual(reviewedSetup.draft.genres.map(genre=>genre.name),["Automobiles","Nature","Economics","Space"]);
  assert.ok(reviewedSetup.draft.genres.every(genre=>!genre.question));
  assert.ok(reviewedRelease.days.every(day=>day.state==="DRAFT"&&!day.content));
  assert.equal(await reviewedModels.ResearchSelection.countDocuments({cohortId:"reviewed-launch"}),0);
  assert.equal(await createModels(connections[1]).DayOneSetup.exists({_id:"reviewed-launch"}),null,"preparation stays in the selected college");
  await request("/api/day1/clock",{...reviewedSessions.player,body:{},status:[403,409]});
  const launchSessions={};
  for(const id of ["launch-cc","launch-player"]){
    const login=await request("/api/auth/login",{body:{collegeId:colleges[0]._id,identifier:id,password}});
    launchSessions[id]={college:colleges[0],cookie:cookieFrom(login.response),globalCC:id==="launch-cc",cohortId:"launch"};
  }
  await request("/api/week1/program/open-first-part",{...launchSessions["launch-player"],body:{},status:403});
  const retained=(await request("/api/week1/program/open-first-part",{...launchSessions["launch-cc"],body:{}})).json();
  assert.equal(retained.alreadyOpen,true);
  assert.equal(retained.legacy,true,"existing historical launches retain their saved workflow");
  const flightState=(await request("/api/state",launchSessions["launch-player"])).json();
  assert.equal(flightState.weekOneProgram.progression.mode,"COMPLETION");
  assert.equal(flightState.weekOneProgram.progression.levels[0].available,true);
  assert.equal(flightState.weekOneProgram.progression.levels[1].available,false);
  assert.deepEqual(flightState.weekOneProgram.rules,[]);
  assert.equal(flightState.playSession.state,"FREE_PLAY");
  assert.equal(flightState.playSession.attendanceRequired,false);
  await request("/api/story/flight-intro",{...launchSessions["launch-player"],body:{}});
  await request("/api/day1/clock",{...launchSessions["launch-player"],body:{}});
  await request("/api/day1/genre-offer",{...launchSessions["launch-player"],body:{}});
  await runWithCollege({college:colleges[0],connection:connections[0],models:createModels(connections[0])},async()=>{
    await createModels(connections[0]).DayOneRecord.updateOne({cohortId:"launch",userId:"launch-player"},{$push:{"data.submissions":{$each:[{id:"history-first",at:"2026-11-27T10:00:00Z",url:"https://example.invalid/first-chat",transcript:"First saved conversation"},{id:"history-revised",at:"2026-11-27T11:00:00Z",url:"https://example.invalid/revised-chat",transcript:"Revised saved conversation"}]}}});
  });
  const completeHistory=await request("/api/week1/submission-history?userId=launch-player&day=1",launchSessions["launch-cc"]);
  assert.equal(completeHistory.response.headers.get("cache-control"),"private, no-store");
  assert.equal(completeHistory.json().attempts[0].missions[0].submissions.length,2);
  await request("/api/week1/submission-history?userId=launch-player&day=1",{...launchSessions["launch-player"],status:403});
  await request("/api/week1/submission-history?userId=launch-player&day=9",{...launchSessions["launch-cc"],status:400});
  const reviewState=(await request("/api/state",launchSessions["launch-cc"])).json();
  const reviewRecord=reviewState.dayOne.records.find(record=>record.userId==="launch-player");
  const reviewBody={userId:"launch-player",members:["launch-player"],versions:{"launch-player":reviewRecord.version},operation:"result",stars:2,reason:"Verified the saved synthetic submission evidence.",reviewedEvidence:true};
  await request("/api/day1/level-result",{...launchSessions["launch-cc"],body:reviewBody});
  const notified=(await request("/api/state",launchSessions["launch-player"])).json().notifications.items.filter(notice=>notice.id.startsWith("level-review:"));
  assert.equal(notified.length,1);assert.match(notified[0].message,/Centre Command launch-cc changed your Level 1 result from incomplete to 2\/3 stars/);
  await request("/api/notifications/read",{...launchSessions["launch-player"],body:{ids:[notified[0].id]}});
  await request("/api/day1/level-result",{...launchSessions["launch-cc"],body:reviewBody,status:409});
  const readState=(await request("/api/state",launchSessions["launch-player"])).json();
  assert.equal(readState.notifications.items.find(notice=>notice.id===notified[0].id).read,true);
  assert.equal(readState.notifications.items.filter(notice=>notice.id.startsWith("level-review:")).length,1,"a stale retry cannot create a second notice");
  const retryBody={day:1,attempt:readState.dayOne.records[0].levelOne.attempt,userId:"someone-else"};
  await request("/api/week1/program/level-retry",{...launchSessions["launch-cc"],body:retryBody,status:403});
  await request("/api/week1/program/level-retry",{...launchSessions["launch-player"],body:retryBody});
  assert.equal((await request("/api/week1/program/level-retry",{...launchSessions["launch-player"],body:retryBody})).json().alreadyRetried,true);
  const retriedState=(await request("/api/state",launchSessions["launch-player"])).json();
  assert.equal(retriedState.user.energy,readState.user.energy-1,"duplicate retry requests charge exactly once");
  assert.equal(retriedState.user.hp,readState.user.hp,"retrying never removes a life");
  assert.equal(retriedState.dayOne.records[0].levelOne.attempt,retryBody.attempt+1);
  const retryHistory=(await request("/api/week1/submission-history?userId=launch-player&day=1",launchSessions["launch-cc"])).json();
  assert.equal(retryHistory.attempts[0].missions[0].submissions.length,2,"retry archives every submitted chat");
  for (const college of colleges) for (const id of ["usr_g01", "usr_mc01", "usr_cc01"]) {
    const login = await request("/api/auth/login", { body: { collegeId: college._id, identifier: id, password } });
    const cookie = cookieFrom(login.response),session={college,cookie,globalCC:id==="usr_cc01"};
    if(session.globalCC)assert.equal(login.json().redirect,"/platform");else assert.equal(login.json().user.collegeId, college._id);
    const state = (await request("/api/state", session)).json();
    assert.equal(state.college.name, college.name);
    assert.equal(state.user.name, `${college.name} ${id}`);
    const help=await request("/api/staff-help",{...session,status:id==="usr_g01"?403:200});
    if(id!=="usr_g01") {
      assert.equal(help.json().cohortId,"alpha");
      assert.equal(help.json().userId,state.user._id);
      assert.equal(help.response.headers.get("cache-control"),"private, no-store");
    }
    if(id==="usr_cc01")await request("/api/week1/submission-history?userId=launch-player&day=1",{...session,status:403});
    const page = await request(session.globalCC?`/platform/colleges/${college._id}/workspace/alpha/dashboard`:`/c/${college.slug}/${id === "usr_g01" ? "gamer" : "commander"}/dashboard`, { cookie });
    assert.ok(page.text.includes(college.name), "SSR carries college identity");
    const file = await request("/api/pilot/files/same-file", session);
    assert.equal(file.text, `Private evidence for ${college.name}`);
    assert.equal(file.response.headers.get("cache-control"), "private, no-store");
    sessions.push(session);
  }
  await Promise.all(sessions.map(async session => {
    const state = (await request("/api/state", session)).json();
    assert.equal(state.college.id, session.college._id);
  }));
  await request("/api/map/layout", { ...sessions[2], body: { revision: 0, positions: {} } });
  assert.equal(await connections[0].db.collection("maplayouts").countDocuments(), 1);
  assert.equal(await connections[1].db.collection("maplayouts").countDocuments(), 0, "write stays in selected college");
  const { cookie } = sessions[0], college = colleges[0];
  await request("/api/state", { cookie, college: colleges[1], status: 409 });
  await request("/api/notifications/read", { cookie, body: { ids: ["anything"] }, status: 409 });
  const legacy = `codewild_session=${signToken("usr_g01")}`;
  assert.equal((await request("/api/auth/me", { cookie: legacy })).json().authenticated, false);
  const suspendedCookie = sessions[3].cookie;
  await College.updateOne({ _id: colleges[1]._id }, { $set: { status: "SUSPENDED" }, $inc: { accessRevision: 1 } });
  await request("/api/state", { cookie: suspendedCookie, status: 403 });
  await request("/api/auth/login", { body: { collegeSlug: colleges[1].slug, identifier: "usr_g01", password }, status: 403 });
  await request("/api/auth/logout", { cookie: suspendedCookie, body: {} });
  await request("/api/state", { cookie, college });
  const {PlatformAdmin}=await platformModels();
  await PlatformAdmin.create({_id:"http-owner",name:"Synthetic owner",email:"owner@http.invalid",passwordHash:await hashPassword(password),mustChangePassword:false});
  const cmsLogin=await request("/api/platform/auth/login",{body:{email:"owner@http.invalid",password}});
  const cmsCookie=cookieFrom(cmsLogin.response);
  const collegePath=`/api/platform/colleges/${college._id}`;
  const lifecycle=async(action)=>{
    const detail=(await request(collegePath,{cookie:cmsCookie})).json().college;
    return request(`${collegePath}/access`,{cookie:cmsCookie,body:{action,version:detail.version,accessRevision:detail.accessRevision}});
  };
  await request(collegePath,{method:"DELETE",body:{confirmationSlug:college.slug,version:1,accessRevision:1},status:401});
  await lifecycle("deactivate");
  const inactiveEntry=await request(`/c/${college.slug}`,{status:[200,404]});
  assert.ok(inactiveEntry.text.includes("Signal lost."),"streamed Next not-found UI blocks inactive entry");
  assert.ok(!inactiveEntry.text.includes('name="identifier"'),"inactive entry never renders a college sign-in form");
  for(const session of sessions.filter(row=>row.college._id===college._id)) {
    await request("/api/state",{...session,status:403});
    await request("/api/pilot/files/same-file",{...session,status:403});
  }
  await request("/api/auth/login",{body:{collegeId:college._id,identifier:"usr_g01",password},status:403});
  const blocked=(await request(collegePath,{cookie:cmsCookie})).json();assert.equal(blocked.college.status,"INACTIVE");assert.ok(blocked.people.length>0,"CMS can inspect retained inactive college records");
  assert.ok(await connections[0].db.collection("users").countDocuments()>0);
  await lifecycle("restore");
  for(const session of sessions.filter(row=>row.college._id===college._id)) await request("/api/state",{...session,status:session.globalCC?200:401});
  const restoredLogin=await request("/api/auth/login",{body:{collegeId:college._id,identifier:"usr_g01",password}});
  const restoredCookie=cookieFrom(restoredLogin.response);
  await request("/api/state",{cookie:restoredCookie,college});
  const latest=(await request(collegePath,{cookie:cmsCookie})).json().college;
  await request(collegePath,{method:"DELETE",cookie:cmsCookie,body:{confirmationSlug:"wrong",version:latest.version,accessRevision:latest.accessRevision},status:400});
  await request(collegePath,{method:"DELETE",cookie:cmsCookie,body:{confirmationSlug:college.slug,version:latest.version,accessRevision:latest.accessRevision}});
  await request(collegePath,{cookie:cmsCookie,status:404});
  const removedEntry=await request(`/c/${college.slug}`,{status:[200,404]});
  assert.ok(removedEntry.text.includes("Signal lost."));
  assert.ok(!removedEntry.text.includes('name="identifier"'));
  await request("/api/state",{cookie:restoredCookie,college,status:404});
  assert.ok(!(await connections[1].db.admin().listDatabases()).databases.some(db=>db.name===college.dbName));
  assert.ok(await connections[1].db.collection("users").countDocuments()>0,"other college data survives deletion");
  console.log(JSON.stringify({ checks, passed: true, colleges: 2, rolesPerCollege: 3, syntheticOnly: true }));
  }
} finally {
  if (server && server.exitCode === null) { server.kill(); await new Promise(resolve => server.once("exit", resolve)); }
  for (const connection of connections) await connection.close();
  await closeCollegeConnections(); await mongoose.disconnect(); await replica.stop();
}
