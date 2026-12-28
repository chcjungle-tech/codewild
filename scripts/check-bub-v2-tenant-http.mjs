// Production-server authentication and tenant-path checks; disposable data only.
// No dotenv import, persona shortcuts, signed-cookie injection or live accounts.
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { platformModels } from "../lib/platform-auth.js";
import { platformCreateCollege } from "../lib/platform-management.js";
import { contextForCollege, closeCollegeConnections } from "../lib/college-registry.js";
import { hashPassword } from "../lib/password.js";
import { portInUse } from "./dev-runtime.mjs";
import { v2ContentFixture } from "../tests/bub-v2-content-fixture.mjs";
import {createBubV2Models} from '../lib/bub-v2-models.js';
import {defaultAvatar,avatarImage} from '../lib/avatar.js';

const port = 3196, origin = `http://127.0.0.1:${port}`, checks = [], directory = "tmp/bub-v2-tenant-http";
const password = "Disposable-VOW-classroom-only-2026!";
if (await portInUse(port)) throw new Error("The disposable HTTP check port is already in use; no existing server was stopped.");
await mkdir(directory, { recursive: true });
const replica = await MongoMemoryReplSet.create({ binary: { version: "7.0.24" }, replSet: { count: 1 } });
let server, logs = "";
try {
  for (const key of Object.keys(process.env)) if (key.startsWith("SMTP_")) delete process.env[key];
  Object.assign(process.env, { MONGODB_URI: replica.getUri("v2_tenant_qa"), MASTER_MONGODB_URI: replica.getUri("v2_tenant_qa"), TENANT_MONGODB_URI: replica.getUri("v2_tenant_qa"), MASTER_DB_NAME: `v2_http_${randomUUID().replaceAll("-", "")}`,
    TENANCY_ENABLED: "true", DEMO_MODE: "false", SESSION_SECRET: randomBytes(48).toString("hex"), CODEWILD_BUILD_CHECK: "1", APP_ORIGIN: origin, CMS_PUBLIC_ORIGIN: origin, COLLEGE_ROOT_DOMAIN: "", ROOT_DOMAIN: "",
    BLOB_READ_WRITE_TOKEN: "", CRON_SECRET: "", WEEK1_NOTIFICATION_WEBHOOK_URL: "", WEEK1_NOTIFICATION_WEBHOOK_TOKEN: "", WEEK1_COLLEGE_CONTACTS_JSON: "{}", SMTP_HOST: "", SMTP_USER: "", SMTP_PASS: "" });
  const { PlatformAdmin } = await platformModels(); await PlatformAdmin.init();
  const passwordHash = await hashPassword(password);
  await PlatformAdmin.create({ _id: "v2-owner", name: "VOW QA CC", email: "cc@v2-qa.invalid", passwordHash, mustChangePassword: false });
  const first = await platformCreateCollege("v2-owner", { name: "V2 HTTP College A", slug: "v2-http-college-a", startDate: "2026-12-17" });
  const second = await platformCreateCollege("v2-owner", { name: "V2 HTTP College B", slug: "v2-http-college-b", startDate: "2026-12-17" });
  const context = await contextForCollege({ _id: first.id });
  for (const [id, role] of [["mc", "MISSION_COMMANDER"], ["mc2", "MISSION_COMMANDER"], ["g0", "GAMER"], ["g1", "GAMER"]]) {
    await context.models.User.create({ _id: id, name: id, username: id, role, ...(role === "GAMER" ? {teamId:"viper"} : {}), ...(id==="g0"?{avatar:defaultAvatar()}:{}), cohortId: "alpha", email: `${id}@v2-qa.invalid` });
    await context.models.Credential.create({ _id: id, passwordHash, mustChangePassword: false });
  }
  await context.models.Team.create({_id:"viper",name:"Viper Syndicate",code:"VPR",cohortId:"alpha",commanderId:"mc"});
  await context.models.DayOneRecord.create({ _id: "v1-protected", userId: "g0", cohortId: "alpha", data: { assignment: "preserve original V1", energy: 3, marks: 27, max: 33 } });
  const v1Before = JSON.stringify(await context.models.DayOneRecord.findById("v1-protected").lean());
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "-p", String(port)], { env: { ...process.env }, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  server.stdout.on("data", data => { logs += data; }); server.stderr.on("data", data => { logs += data; });
  let ready = false;
  for (let i = 0; i < 150; i++) {
    if (server.exitCode !== null) throw new Error("The disposable Next server exited before readiness.");
    try { if ((await fetch(origin + "/api/health")).ok) { ready = true; break; } } catch {}
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  assert.ok(ready, "The disposable Next server must start.");
  const cookies = response => response.headers.getSetCookie().map(value => value.split(";")[0]).filter(value => !value.endsWith("=")).join("; ");
  async function request(label, path, { cookie, body, status = 200, headers = {} } = {}) {
    const response = await fetch(origin + path, { redirect: "manual", signal: AbortSignal.timeout(30000), method: body ? "POST" : "GET", headers: { ...headers, ...(cookie ? { Cookie: cookie } : {}), ...(body ? { "Content-Type": "application/json", Origin: origin } : {}), ...(body && path.startsWith("/c/v2-http-college-a/api/v2/") ? { "x-codewild-college": first.id } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
    const text = await response.text(); assert.ok([status].flat().includes(response.status), `${label}: unexpected HTTP ${response.status}; ${text.slice(0, 220)}`);
    checks.push({ label, status: response.status }); return { response, text, json: () => JSON.parse(text) };
  }
  const globalApi = id => `/api/cc-workspace/${id}/alpha/v2/bub/day1`, localApi = "/c/v2-http-college-a/api/v2/bub/day1";
  const ccLogin = await request("CC signs into the real CMS password endpoint", "/api/platform/auth/login", { body: { email: "cc@v2-qa.invalid", password } }), ccCookie = cookies(ccLogin.response);
  await request("Unauthenticated V2 API is denied", globalApi(first.id), { status: 401 });
  const signed = {};
  for (const id of ["mc", "g0", "g1"]) {
    const login = await request(`${id} signs into the real college password endpoint`, "/c/v2-http-college-a/api/auth/login", { body: { collegeSlug: "v2-http-college-a", identifier: `${id}@v2-qa.invalid`, password } });
    signed[id] = cookies(login.response); assert.ok(signed[id].includes("codewild_session="));
    assert.ok(login.response.headers.getSetCookie().some(value => /codewild_session=.*HttpOnly/i.test(value)));
  }
  const balances = async () => JSON.stringify(await context.models.User.find({ _id: { $in: ["g0", "g1"] } }).select("_id energy trophies xp rewardVersion").sort({ _id: 1 }).lean());
  const beforeBalances = await balances();
  const preparation = { action: "prepare", runKey: "real-auth", name: "VOW password and college-path rehearsal", reason: "Disposable production-server acceptance, never a real batch.", groups: [{ id: "a", name: "Group A", members: ["g0", "g1"], commanderId: "mc" }] };
  await request("Player cannot prepare a V2 run", localApi, { cookie: signed.g0, body: preparation, status: 403 });
  const firstRun = await request("Global CC prepares V2 in the selected college", globalApi(first.id), { cookie: ccCookie, body: preparation });
  const runId = firstRun.json().programme.id;
  await request("Duplicate preparation is idempotent with real authentication", globalApi(first.id), { cookie: ccCookie, body: preparation });
  let sessionRoster=(await request("CC opens the single session roster editor",globalApi(first.id)+"?view=roster&runId="+runId,{cookie:ccCookie})).json();
  await request("MC cannot open the CC roster editor",localApi+"?view=roster&runId="+runId,{cookie:signed.mc,status:403});
  await request("Another college cannot load the session roster",globalApi(second.id)+"?view=roster&runId="+runId,{cookie:ccCookie,status:404});
  const changeRoster={action:"roster-update",runId,revision:sessionRoster.revision,groups:sessionRoster.groups.map(g=>({...g,commanderId:"mc2"})),requestId:randomUUID(),reason:"Assign the other MC in this V2 session while preserving the college team."};
  await request("Player cannot edit group membership or MCs",localApi,{cookie:signed.g0,body:changeRoster,status:403});
  await request("CC updates the session MC",globalApi(first.id),{cookie:ccCookie,body:changeRoster});
  await request("Former MC immediately loses the reassigned session",localApi+"?runId="+runId,{cookie:signed.mc,status:404});
  sessionRoster=(await request("CC reloads the updated session roster",globalApi(first.id)+"?view=roster&runId="+runId,{cookie:ccCookie})).json();
  await request("CC can restore the first MC before day opening",globalApi(first.id),{cookie:ccCookie,body:{...changeRoster,revision:sessionRoster.revision,groups:sessionRoster.groups.map(g=>({...g,commanderId:"mc"})),requestId:randomUUID()}});
  const teamOptions=(await request("Global CC reads existing team roster",globalApi(first.id)+"?view=setup",{cookie:ccCookie})).json();
  assert.equal(teamOptions.groups[0].name,"Viper Syndicate");assert.deepEqual(teamOptions.problems,[]);
  await request("Team names preview is denied to MC",localApi+"?view=group-names&runId="+runId,{cookie:signed.mc,status:403});
  await request("Another college cannot preview this run",globalApi(second.id)+"?view=group-names&runId="+runId,{cookie:ccCookie,status:404});
  const preview=(await request("CC reviews exact saved team match",globalApi(first.id)+"?view=group-names&runId="+runId,{cookie:ccCookie})).json().rows[0];
  assert.equal(preview.status,"READY");
  const correction={action:"group-name-update",runId,groupId:preview.groupId,sourceTeamId:preview.sourceTeamId,labelVersion:preview.labelVersion,previewHash:preview.previewHash,reason:"Confirm exact team roster and MC for the existing session.",reviewed:true,requestId:randomUUID()};
  await request("Player cannot correct a group name",localApi,{cookie:signed.g0,body:correction,status:403});
  await request("CC confirms team name without recreating accounts",globalApi(first.id),{cookie:ccCookie,body:correction});
  await request("Repeated team name confirmation is idempotent",globalApi(first.id),{cookie:ccCookie,body:correction});
  const afterName=(await request("Player sees CC's corrected team name",localApi+"?runId="+runId,{cookie:signed.g0})).json();
  assert.equal(afterName.groups[0].name,"Viper Syndicate");
  const strict={...preparation,runKey:"saved-team-roster",name:"Saved team roster rehearsal",groups:teamOptions.groups,rosterRevision:teamOptions.rosterRevision};
  await request("Global CC prepares from the verified saved team roster",globalApi(first.id),{cookie:ccCookie,body:strict});
  await context.models.Team.updateOne({_id:"viper"},{$set:{name:"Viper renamed"}});
  await request("Changed saved team roster rejects stale preparation",globalApi(first.id),{cookie:ccCookie,body:{...strict,runKey:"stale-team-roster",name:"Stale roster rehearsal"},status:409});
  const v1Signins=await context.models.DayOneEvent.countDocuments();
  const v2Login=await request("An enrolled Player signs straight into V2", "/c/v2-http-college-a/api/auth/login",{body:{collegeSlug:"v2-http-college-a",identifier:"g0@v2-qa.invalid",password}});
  assert.equal(v2Login.json().redirect,"/bub-v2/day1");signed.g0=cookies(v2Login.response);
  assert.equal(await context.models.DayOneEvent.countDocuments(),v1Signins,"V2 entry must not create a V1 sign-in event");
  const own = (await request("Player reads only own V2 enrollment/accounts", `${localApi}?runId=${runId}`, { cookie: signed.g0 })).json();
  assert.equal(own.enrollments.length, 1); assert.equal(own.enrollments[0].userId, "g0"); assert.equal(own.accounts.length, 2); assert.equal(own.accounts.find(row => row.asset === "ENERGY").balance, 5); assert.equal(own.accounts.find(row => row.asset === "QUESTION_CREDITS").balance, 500);
  await request("MC reads its assigned V2 group", `${localApi}?runId=${runId}`, { cookie: signed.mc });
  await request("Player cannot load CC setup controls", `${localApi}?view=setup`, { cookie: signed.g0, status: 403 });
  await request("Player cookies cannot authorize a global CC route", `${globalApi(second.id)}?runId=${runId}`, { cookie: signed.g0, status: 401 });
  await request("A run ID cannot cross college databases even for global CC", `${globalApi(second.id)}?runId=${runId}`, { cookie: ccCookie, status: 404 });
  await request("College A session cannot read through College B path", `/c/v2-http-college-b/api/v2/bub/day1?runId=${runId}`, { cookie: signed.g0, status: 409 });
  const forged = (await request("Forged CC headers cannot elevate a Player", `${localApi}?runId=${runId}`, { cookie: signed.g0, headers: { "x-vow-cc-college": second.id, "x-vow-cc-cohort": "alpha" } })).json();
  assert.equal(forged.enrollments.length, 1); assert.equal("policy" in forged.completion, false);
  const content = v2ContentFixture({ date: new Date(Date.now() + 86400000).toISOString().slice(0, 10), startTime: "09:00", timeZone: "UTC" });
  await request("Global CC saves the scoped V2 content draft", globalApi(first.id), { cookie: ccCookie, body: { action: "content-save", runId, contentVersion: 0, content } });
  await request("MC cannot approve curriculum", localApi, { cookie: signed.mc, body: { action: "content-approve", runId, contentVersion: 1, reviewed: true, reason: "MC is not allowed to approve curriculum." }, status: 403 });
  await request("Global CC explicitly approves the saved V2 revision", globalApi(first.id), { cookie: ccCookie, body: { action: "content-approve", runId, contentVersion: 1, reviewed: true, reason: "Approve the synthetic future classroom pack for this isolated HTTP check." } });
  await request("MC cannot open before the configured future class window", localApi, { cookie: signed.mc, body: { action: "day-open", runId, contentVersion: 1 }, status: 409 });
  if(process.argv.includes('--advance')){
    const advance={action:'advance-release',runId,contentVersion:1,requestId:randomUUID(),stages:['DAY_OPEN','SOD'],groupIds:[afterName.groups[0].id]};
    await request('Player cannot authorise advance releases with a real login',localApi,{cookie:signed.g0,body:advance,status:403});
    await request('Assigned MC authorises opening and SOD before the future class',localApi,{cookie:signed.mc,body:advance});
    await request('Authenticated advance-release replay is idempotent',localApi,{cookie:signed.mc,body:advance});
    const waiting=(await request('Early authorisation does not open Player access',localApi+'?runId='+runId,{cookie:signed.g0})).json();
    assert.equal(waiting.day.state,'APPROVED');assert.equal(waiting.day.canParticipate,false);assert.equal(waiting.day.handbook,null);assert.equal(waiting.day.sod,null);
    assert.equal(waiting.scheduledReleases.length,2);
  }
  for (const [role, cookie] of [["MC", signed.mc], ["Player", signed.g0]]) {
    const page = await request(`${role} college V2 page renders through the production server`, "/c/v2-http-college-a/bub-v2/day1", { cookie });
    await writeFile(`${directory}/${role.toLowerCase()}-page.html`,page.text);
    assert.ok(page.text.includes("VOW")&&page.text.includes("Day 1"),`${role} V2 shell retains VOW and Day 1 identification`);
    if(role==="Player"){
      assert.ok(page.text.includes(avatarImage(defaultAvatar())),"Player receives the validated rendering of their own saved avatar");
      checks.push({label:"Player lobby receives its own validated avatar without V1 reward migration",status:200});
    }
  }
  await request("Global CC V2 page renders in its selected college/cohort context", `/bub-v2/day1?collegeId=${first.id}&cohortId=alpha`, { cookie: ccCookie });
  await request("Duplicate session labels are rejected with real authentication",globalApi(first.id),{cookie:ccCookie,body:{...preparation,runKey:"duplicate-label",name:`  ${preparation.name.toUpperCase()}  `},status:409});
  const deletion={action:"session-delete",runId,requestId:randomUUID(),reason:"Delete this disposable session after the authenticated workflow checks."};
  for(const role of ["mc","g0"])await request(`${role} cannot delete a session`,localApi,{cookie:signed[role],body:deletion,status:403});
  await request("CC cannot delete a session from another college",globalApi(second.id),{cookie:ccCookie,body:deletion,status:404});
  await request("Deletion requires a meaningful reason",globalApi(first.id),{cookie:ccCookie,body:{...deletion,reason:"short"},status:400});
  await request("CC deletes the selected session",globalApi(first.id),{cookie:ccCookie,body:deletion});
  await request("Deletion replay returns its original receipt",globalApi(first.id),{cookie:ccCookie,body:deletion});
  await request("Player cannot read a deleted session by its saved URL",`${localApi}?runId=${runId}`,{cookie:signed.g0,status:404});
  await request("CC cannot edit deleted session content",globalApi(first.id),{cookie:ccCookie,body:{action:"content-save",runId,contentVersion:1,content},status:404});
  const remaining=(await request("Deleted session is absent from Player selection",localApi,{cookie:signed.g0})).json();
  assert.ok(remaining.programmes.every(run=>run.id!==runId));
  await request("A new session can reuse a deleted name",globalApi(first.id),{cookie:ccCookie,body:{...preparation,runKey:"replacement-after-delete"}});
  // Remaining revocation tests target the replacement rather than the deleted run.
  const replacement=(await request("MC sees the replacement session",localApi,{cookie:signed.mc})).json().programmes.find(run=>run.name===preparation.name);
  assert.ok(replacement);
  await context.models.User.updateOne({ _id: "mc" }, { $set: { active: false } });
  await request("Revoked MC cannot keep reading V2 data", `${localApi}?runId=${replacement.id}`, { cookie: signed.mc, status: [401, 403] });
  await context.models.Credential.updateOne({ _id: "g1" }, { $set: { mustChangePassword: true } });
  await request("Password-setup accounts cannot bypass the V2 access boundary", `${localApi}?runId=${replacement.id}`, { cookie: signed.g1, status: [401, 403] });
  assert.equal(await balances(), beforeBalances); assert.equal(JSON.stringify(await context.models.DayOneRecord.findById("v1-protected").lean()), v1Before);
  checks.push({ label: "V2 actions preserve existing V1 balances and Day 1 evidence", status: "PASS" });
  let navigation;
  if (process.argv.includes("--ui-phase1")) {
    // This legacy-navigation rehearsal retains the original session controls.
    await createBubV2Models(context.connection).BubV2Run.updateOne({_id:replacement.id},{$unset:{timingPolicy:1}});
    // Restore only the deliberately revoked disposable MC before the navigation check.
    await context.models.User.updateOne({ _id: "mc" }, { $set: { active: true } });
    // Navigation exercises the optional custom-scenario editor. The replacement
    // is a new session and otherwise defaults to the predefined genre bank.
    await request("CC prepares the replacement navigation fixture without approving or opening it",globalApi(first.id),{cookie:ccCookie,body:{action:"content-save",runId:replacement.id,contentVersion:0,content}});
    const { rehearseV2Navigation } = await import("./check-bub-v2-navigation-browser.mjs");
    navigation = await rehearseV2Navigation({ origin, ccCookie, signed, first, second, context, runId:replacement.id });
  }
  const report = { passed: checks.length, checks, scope: "Local production build with TENANCY_ENABLED=true, DEMO_MODE=false, real CMS/college password logins and disposable databases. This is not hosted or human classroom UAT." };
  await writeFile(`${directory}/results.json`, JSON.stringify({ ...report, navigation }, null, 2)); console.log(JSON.stringify({ passed: checks.length, directory, navigation }));
} finally {
  server?.kill(); if (server?.exitCode === null) await new Promise(resolve => server.once("exit", resolve));
  await writeFile(`${directory}/server.log`, logs); await closeCollegeConnections(); await replica.stop();
}
