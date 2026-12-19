import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {globalCCPath,parseGlobalCCPath,scopedWorkspaceHref} from "../lib/global-cc-path.js";
import {platformModels,authenticatePlatform,createPlatformSession,platformAdminFromToken,publicAdmin,changePlatformPassword} from "../lib/platform-auth.js";
import {globalCCMigration,globalCCWorkspace,authenticateLegacyCC} from "../lib/global-cc.js";
import {platformCreateCollege,platformCollegeDetail,platformCohortCommand,platformTeamCommand} from "../lib/platform-management.js";
import {manageAdministrator} from "../lib/platform-administrators.js";
import {contextForCollege,registryModels,closeCollegeConnections} from "../lib/college-registry.js";
import {runWithCollege} from "../lib/college-context.js";
import {hashPassword} from "../lib/password.js";
import {programAction} from "../lib/week-one-program.js";
import {scope} from "../lib/access-scope.js";

test("CC workspace URLs carry college and cohort across pages and API requests",()=>{
 const context={collegeId:"college-a",cohortId:"winter"};
 assert.equal(globalCCPath("college-a","winter"),"/platform/colleges/college-a/workspace/winter/dashboard");
 assert.equal(scopedWorkspaceHref("/centre-command/week-one-results?x=1#review",context),"/platform/colleges/college-a/workspace/winter/week-one-results?x=1#review");
 assert.equal(scopedWorkspaceHref("/gamer/dashboard",context),"/gamer/dashboard");
 assert.deepEqual(parseGlobalCCPath("/api/cc-workspace/college-a/winter/week1/program/open-first-part"),{collegeId:"college-a",cohortId:"winter",api:true,target:"/api/week1/program/open-first-part"});
 assert.equal(parseGlobalCCPath("/platform/colleges/a/workspace/%2f/dashboard"),null);
});

test("existing and new CCs manage every college with one identity, independent cohort memberships and revocable sessions",{skip:!process.env.TEST_MONGODB_URI,timeout:180000},async()=>{
 const previous={...process.env};Object.assign(process.env,{MONGODB_URI:process.env.TEST_MONGODB_URI,TENANT_MONGODB_URI:process.env.TEST_MONGODB_URI,MASTER_MONGODB_URI:process.env.TEST_MONGODB_URI,MASTER_DB_NAME:`gcc_${randomUUID().replaceAll("-","")}`,TENANCY_ENABLED:"true",SESSION_SECRET:"disposable-global-cc-test-secret-at-least-32-chars"});
 const databases=[];
 try {
  const {PlatformAdmin}=await platformModels();await PlatformAdmin.init();
  await PlatformAdmin.create({_id:"owner",name:"CMS CC",email:"owner@cms.invalid",passwordHash:await hashPassword("Owner-password-123"),mustChangePassword:false});
  const create=slug=>platformCreateCollege("owner",{name:slug,slug,startDate:"2026-11-01"});
  const a=await create("global-college-a"),b=await create("global-college-b");
  const ca=await contextForCollege({_id:a.id}),cb=await contextForCollege({_id:b.id});databases.push(ca.connection,cb.connection);
  assert.equal(await ca.models.Credential.countDocuments(),0,"college creation needs no extra CC password");
  const legacy={_id:"old-cc",name:"Existing CC",role:"CENTRE_COMMAND",email:"existing@cms.invalid",cohortId:"alpha"};
  await ca.models.User.create(legacy);await ca.models.Credential.create({_id:legacy._id,passwordHash:await hashPassword("Existing-password-123"),mustChangePassword:false});
  await cb.models.User.create({...legacy,_id:"duplicate"});
  await cb.models.Credential.create({_id:"duplicate",passwordHash:await hashPassword("Duplicate-password-123"),mustChangePassword:false});
  await cb.models.User.create({...legacy,_id:"no-password",email:"orphan@cms.invalid"});
  const blocked=await globalCCMigration();
  assert.equal(blocked.accounts.filter(row=>row.status==="EMAIL_CONFLICT").length,2);
  assert.equal(blocked.accounts.find(row=>row.userId==="no-password").status,"NO_CREDENTIAL");
  await assert.rejects(globalCCMigration({apply:true}),/dry-run report/);
  assert.equal(await PlatformAdmin.countDocuments(),1,"migration preflight rejects conflicts before copying any accounts");
  const invalid=await globalCCMigration({emailOverrides:{[`${b.id}:duplicate`]:"invalid"}});
  assert.equal(invalid.accounts.find(row=>row.userId==="duplicate").status,"INVALID_EMAIL");
  await cb.models.User.deleteMany({_id:{$in:["duplicate","no-password"]}});await cb.models.Credential.deleteOne({_id:"duplicate"});
  await ca.models.User.create({_id:"mc",name:"Guide",role:"MISSION_COMMANDER",email:"mc@a.invalid",cohortId:"alpha"});
  await cb.models.User.create({_id:"player",name:"Player",role:"GAMER",email:"player@b.invalid",cohortId:"alpha"});
  const dry=await globalCCMigration();assert.equal(dry.accounts[0].status,"READY");assert.equal(await PlatformAdmin.countDocuments(),1);
  const migrated=await globalCCMigration({apply:true});assert.equal(migrated.accounts[0].status,"MIGRATED");assert.equal((await globalCCMigration()).accounts[0].status,"LINKED");
  const cc=await authenticatePlatform(legacy.email,"Existing-password-123");assert.equal(publicAdmin(cc).role,"CENTRE_COMMAND");
  await ca.models.User.updateOne({_id:legacy._id},{$unset:{globalCCId:1}});
  await globalCCMigration({apply:true});
  assert.equal((await ca.models.User.findById(legacy._id).lean()).globalCCId,cc._id,"retry repairs a link after an interrupted migration without copying a second account");
  const source=await globalCCWorkspace(cc._id,a.id,"alpha"),other=await globalCCWorkspace(cc._id,b.id,"alpha");
  assert.equal(source.globalCCUser._id,legacy._id,"old actor IDs and staff history survive migration");
  assert.notEqual(other.globalCCUser._id,source.globalCCUser._id);assert.equal(await cb.models.Credential.exists({_id:other.globalCCUser._id}),null,"cross-college membership cannot sign in independently");
  const updateMembership=cb.models.User.findOneAndUpdate;let membershipWrites=0;
  cb.models.User.findOneAndUpdate=function(...args){membershipWrites++;return updateMembership.apply(this,args);};
  try {
    await globalCCWorkspace(cc._id,b.id,"alpha");await globalCCWorkspace(cc._id,b.id,"alpha");assert.equal(membershipWrites,0,"ordinary workspace reads do not rewrite the global CC membership");
    await cb.models.User.updateOne({_id:other.globalCCUser._id},{$set:{permissions:[]}});
    await globalCCWorkspace(cc._id,b.id,"alpha");assert.equal(membershipWrites,1,"outdated membership permissions are repaired before use");
  }finally{cb.models.User.findOneAndUpdate=updateMembership;}
  const winter=await platformCohortCommand(cc._id,b.id,"create",{requestId:randomUUID(),name:"Winter",code:"winter",startDate:"2026-11-02"});
  const another=await globalCCWorkspace(cc._id,b.id,winter.id);assert.notEqual(another.globalCCUser._id,other.globalCCUser._id);
  const contexts=await Promise.all([runWithCollege(source,async()=>({actor:(await scope(source.globalCCUser)).user._id,count:await source.models.User.countDocuments({role:"GAMER"})})),runWithCollege(other,async()=>({actor:(await scope(other.globalCCUser)).user._id,count:await other.models.User.countDocuments({role:"GAMER"})}))]);
  assert.equal(contexts[0].count,0);assert.equal(contexts[1].count,1);
  await runWithCollege(other,()=>programAction(other.globalCCUser,"open-first-part",{}));
  assert.equal((await cb.models.WeekOneProgram.findById("alpha").lean()).data.progressionMode,"SCHEDULED");assert.equal(await ca.models.WeekOneProgram.exists({_id:"alpha"}),null,"game controls affect only the selected college");
  const newCC=await manageAdministrator(cc._id,"create",{name:"New global CC",email:"new@cms.invalid",password:"New-password-123"});
  await changePlatformPassword(newCC.id,"New-password-123","New-permanent-456");
  const fresh=await globalCCWorkspace(newCC.id,a.id,"alpha");assert.equal(fresh.globalCCUser.role,"CENTRE_COMMAND");assert.equal((await platformCollegeDetail(newCC.id,b.id)).people.some(p=>p.id==="player"),true);
  const token=await createPlatformSession(await PlatformAdmin.findById(cc._id).lean());assert.ok(await platformAdminFromToken(token));
  await changePlatformPassword(cc._id,"Existing-password-123","Changed-password-456");
  assert.equal(await platformAdminFromToken(token),null);
  const sourceUser=await ca.models.User.findById(legacy._id).lean();assert.equal((await authenticateLegacyCC(ca,sourceUser,"Changed-password-456"))._id,cc._id,"college sign-in uses the global password after migration");
  await assert.rejects(authenticateLegacyCC(ca,sourceUser,"Existing-password-123"),e=>e.status===401);
  await assert.rejects(globalCCWorkspace("mc",b.id,"alpha"),e=>e.status===401);
  const mc=await ca.models.User.findById("mc").lean();await runWithCollege(ca,async()=>{assert.equal((await scope(mc)).userIds.length,0);});
  const {College}=await registryModels();await College.updateOne({_id:a.id},{$set:{status:"INACTIVE"}});
  await ca.models.User.create({...legacy,_id:"inactive-college-cc",email:"inactive-college@cms.invalid"});
  await ca.models.Credential.create({_id:"inactive-college-cc",passwordHash:await hashPassword("Inactive-source-password-123"),mustChangePassword:false});
  assert.equal((await globalCCMigration()).accounts.find(row=>row.userId==="inactive-college-cc").status,"READY","migration inventories inactive colleges without opening their portals");
  await assert.rejects(contextForCollege({_id:a.id}),e=>e.status===403);await assert.rejects(globalCCWorkspace(cc._id,a.id,"alpha"),e=>e.status===403);
  assert.equal((await platformCollegeDetail(cc._id,a.id)).people.some(p=>p.id===legacy._id),true,"CC can inspect inactive college records in CMS while its public/workspace access stays blocked");
  await PlatformAdmin.updateOne({_id:cc._id},{$set:{active:false}});await assert.rejects(globalCCWorkspace(cc._id,b.id,"alpha"),e=>e.status===401);
 }finally {for(const connection of databases)await connection.dropDatabase();const {connection}=await registryModels();await connection.dropDatabase();await closeCollegeConnections();for(const key of Object.keys(process.env))if(!(key in previous))delete process.env[key];Object.assign(process.env,previous);}
});
