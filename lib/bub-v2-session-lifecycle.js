import { createHash } from "node:crypto";
import { transaction } from "./db.js";
import { cohortOf } from "./access-scope.js";
import { bubV2Models } from "./bub-v2-models.js";
import { bubV2Identity } from "./bub-v2-access.js";
import { BUB_V2_PROGRAMME, v2Require as need } from "./bub-v2-policy.js";
import { v2SessionNameKey } from "./bub-v2-session-rules.js";

const digest = value => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const scopeOf = user => ({cohortId:cohortOf(user),programmeId:BUB_V2_PROGRAMME,programmeVersion:2});
export const v2SessionNameId = (cohortId,name) => digest([cohortId,BUB_V2_PROGRAMME,v2SessionNameKey(name)]);

// Every activity transaction touches this fence. Deletion cannot commit between
// its access check and its writes, including a replay from an already-open tab.
export async function requireActiveV2Run(db,user,runId,session = null) {
  const filter={...scopeOf(user),_id:runId,state:{$ne:"DELETED"}};
  const run=session
    ? await db.BubV2Run.findOneAndUpdate(filter,{$inc:{lifecycleFence:1}},{session,returnDocument:"after"}).lean()
    : await db.BubV2Run.findOne(filter).lean();
  need(run,"Version 2 session is unavailable or has been deleted.",404);
  return run;
}

export async function deleteV2Session(actor,body,now = new Date()) {
  const fields=["runId","requestId","confirmationName","reason","contentVersion"];
  need(body && typeof body === "object" && !Array.isArray(body) && Object.keys(body).every(key=>fields.includes(key)),"Supply only session deletion fields.");
  for(const key of ["runId","requestId"]) need(typeof body[key] === "string" && body[key].length>0 && body[key].length<=100,`Supply ${key}.`);
  // Older open tabs may still send this field. New requests require only the
  // reason; retain the legacy payload hash so audited retries remain replayable.
  if(body.confirmationName!==undefined)need(typeof body.confirmationName === "string"&&body.confirmationName.length<=120,"Invalid legacy session name.");
  need(typeof body.reason === "string" && body.reason.trim().length>=10 && body.reason.length<=2000,"Record a deletion reason of 10–2000 characters.");
  need(now instanceof Date && Number.isFinite(+now),"Supply a valid server time.");
  const db=await bubV2Models();await bubV2Identity(actor,null,true);await db.BubV2SessionEvent.init();
  const payloadHash=digest([body.runId,body.requestId,body.confirmationName,body.reason]);
  const execute=()=>transaction(async session=>{
    const user=await bubV2Identity(actor,session,true),scope={...scopeOf(user),runId:body.runId};
    const eventId=digest([scope,user._id,body.requestId]);
    const previous=await db.BubV2SessionEvent.findById(eventId).session(session).lean();
    if(previous){need(previous.payloadHash===payloadHash,"This deletion request was already used with different details.",409);return previous.receipt;}
    const run=await db.BubV2Run.findOne({...scopeOf(user),_id:body.runId}).session(session).lean();
    need(run,"Version 2 session not found in your scope.",404);
    need(run.state!=="DELETED","This session has already been deleted.",409);
    const changed=await db.BubV2Run.updateOne({...scopeOf(user),_id:run._id,state:{$ne:"DELETED"}},
      {$set:{state:"DELETED",deletedAt:now,deletedBy:user._id,deletionReason:body.reason.trim()},$inc:{lifecycleFence:1}},{session});
    need(changed.modifiedCount===1,"The session changed. Refresh before deleting it.",409);
    await db.BubV2SessionName.deleteOne({_id:v2SessionNameId(scope.cohortId,run.name),runId:run._id,...scopeOf(user)},{session});
    const receipt={success:true,deleted:true,runId:run._id,name:run.name};
    await db.BubV2SessionEvent.create([{...scope,_id:eventId,actorId:user._id,requestId:body.requestId,kind:"DELETED",payloadHash,reason:body.reason.trim(),at:now,receipt}],{session});
    return receipt;
  });
  try{return await execute();}catch(error){if(error.code===11000)return execute();throw error;}
}
