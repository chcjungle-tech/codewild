import {projectV2Advance} from './bub-v2-advance-release.js';
import {createHash} from "node:crypto";
import {models,transaction} from "./db.js";
import {bubV2Models} from "./bub-v2-models.js";
import {bubV2Identity} from "./bub-v2-access.js";
import {cohortOf,cohortFilter} from "./access-scope.js";
import {BUB_V2_PROGRAMME,v2Require as need} from "./bub-v2-policy.js";
import {requireActiveV2Run} from "./bub-v2-session-lifecycle.js";
import {loadV2TeamRoster} from "./bub-v2-team-roster.js";
import {v2RosterProblems} from "./bub-v2-roster-rules.js";
import {retainV2AccessOnMove,reconcileV2GenreRoster} from "./bub-v2-transfer-access.js";

const hash=value=>createHash("sha256").update(JSON.stringify(value)).digest("hex");
export const v2EditedRosterRevision=groups=>hash(groups.map(group=>({id:group.id,name:group.name,members:[...group.members].sort(),commanderId:group.commanderId})).sort((a,b)=>a.id.localeCompare(b.id)));

async function rosterView(db,user,runId,session=null){
  await requireActiveV2Run(db,user,runId,session);
  const scope={cohortId:cohortOf(user),programmeId:BUB_V2_PROGRAMME,programmeVersion:2,runId};
  const groups=(await db.BubV2Group.find(scope).sort({key:1}).session(session).lean()).map(group=>({id:group._id,name:group.name,members:group.members,commanderId:group.commanderId}));
  const enrolments=await db.BubV2Enrollment.find(scope).session(session).lean();
  const source=await loadV2TeamRoster(user,session);
  const people=await models.User.find({$and:[cohortFilter(user),{_id:{$in:enrolments.map(row=>row.userId)},role:"GAMER"}]}).select("_id name active").session(session).lean();
  const learners=enrolments.map(row=>({id:row.userId,name:people.find(person=>person._id===row.userId)?.name||"Unavailable player"}));
  const day=await db.BubV2Day.findOne(scope).session(session).lean();
  const locked=day?.state==="CLOSED";
  const unavailable=enrolments.some(row=>!source.learners.some(person=>person.id===row.userId));
  return {scope,groups,learners,commanders:source.commanders,revision:v2EditedRosterRevision(groups),canEdit:!locked&&!unavailable,
    opened:day?.state==="OPEN",explanation:locked?"This session is closed. Its final roster and saved work remain read-only.":unavailable?"A saved session player is no longer active in this cohort. Resolve their account before changing this roster.":"Move or swap players and assign MCs. Player progress, existing timers and already-unlocked activities are preserved. Each group's credits and each player's energy stay unchanged. College teams and V1 remain unchanged."};
}

export async function bubV2SessionRoster(actor,runId){
  need(typeof runId==="string"&&runId.length>0&&runId.length<=100,"Choose a valid session.");
  const db=await bubV2Models(),user=await bubV2Identity(actor,null,true);
  const {scope,...view}=await rosterView(db,user,runId);return view;
}

export async function updateV2SessionRoster(actor,body,now=new Date()){
  need(body&&typeof body==="object"&&!Array.isArray(body)&&Object.keys(body).every(key=>["runId","requestId","revision","groups","reason","contentVersion"].includes(key)),"Supply only roster change fields.");
  for(const key of ["runId","requestId","revision"])need(typeof body[key]==="string"&&body[key].length>0&&body[key].length<=100,`Supply ${key}.`);
  need(typeof body.reason==="string"&&body.reason.trim().length>=10&&body.reason.length<=2000,"Enter a roster change note of 10–2000 characters.");
  need(Array.isArray(body.groups)&&body.groups.length>0&&body.groups.length<=50,"Supply the saved session groups.");
  const groups=body.groups.map(group=>{
    need(group&&typeof group==="object"&&Object.keys(group).every(key=>["id","name","members","commanderId"].includes(key)),"Supply only group names, players and MCs.");
    for(const key of ["id","name","commanderId"])need(typeof group[key]==="string"&&group[key].length>0&&group[key].length<=200,`Supply group ${key}.`);
    need(Array.isArray(group.members)&&group.members.length>=1&&group.members.length<=5&&group.members.every(id=>typeof id==="string"&&id.length>0&&id.length<=200),"Keep 1–5 players per group.");
    return {id:group.id,name:group.name,members:[...group.members].sort(),commanderId:group.commanderId};
  }).sort((a,b)=>a.id.localeCompare(b.id));
  need(new Set(groups.map(group=>group.id)).size===groups.length,"Groups must not be duplicated.");
  const db=await bubV2Models();await bubV2Identity(actor,null,true);await db.BubV2RosterEvent.init();
  const payloadHash=hash([body.runId,body.requestId,body.revision,groups,body.reason]);
  const execute=()=>transaction(async session=>{
    const user=await bubV2Identity(actor,session,true),view=await rosterView(db,user,body.runId,session);
    const run=await db.BubV2Run.findById(body.runId).session(session).lean();
    const advance=await projectV2Advance(db,run,view.scope,now,session,true);
    if(advance?.day.state==="OPEN")view.opened=true;
    const eventId=hash([view.scope,user._id,body.requestId]);
    const previous=await db.BubV2RosterEvent.findById(eventId).session(session).lean();
    if(previous){need(previous.payloadHash===payloadHash,"This roster request was used with different details.",409);return previous.receipt;}
    need(view.canEdit,view.explanation,409);
    need(view.revision===body.revision,"The roster changed in another tab. Reload the saved roster before applying changes.",409);
    need(groups.length===view.groups.length&&groups.every(group=>view.groups.some(saved=>saved.id===group.id&&saved.name===group.name)),"Keep the session's existing groups and names.",409);
    const problems=v2RosterProblems(groups,view.learners,view.commanders);need(!problems.length,problems.join(" "),409);
    need(v2EditedRosterRevision(groups)!==view.revision,"Make a player or MC change before saving.",409);
    if(view.opened){
      let moved=false;
      for(const group of groups)for(const userId of group.members){
        const original=view.groups.find(row=>row.members.includes(userId));
        if(original.id!==group.id){await retainV2AccessOnMove(db,view.scope,userId,original.id,session);moved=true;}
      }
      if(moved)await reconcileV2GenreRoster(db,view.scope,groups,session);
    }
    for(const group of groups){
      const saved=await db.BubV2Group.updateOne({...view.scope,_id:group.id},{$set:{members:group.members,commanderId:group.commanderId}},{session});
      const enrolled=await db.BubV2Enrollment.updateMany({...view.scope,userId:{$in:group.members}},{$set:{groupId:group.id}},{session});
      need(saved.matchedCount===1&&enrolled.matchedCount===group.members.length,"Group membership changed. Reload the saved roster.",409);
    }
    await db.BubV2Run.updateOne({_id:body.runId,cohortId:cohortOf(user)},{$set:{rosterMode:"SESSION"}},{session});
    const receipt={success:true,revision:v2EditedRosterRevision(groups)};
    await db.BubV2RosterEvent.create([{...view.scope,_id:eventId,actorId:user._id,requestId:body.requestId,kind:"UPDATED",payloadHash,reason:body.reason.trim(),before:view.groups,after:groups,at:now,receipt}],{session});
    return receipt;
  });
  try{return await execute();}catch(error){if(error.code===11000)return execute();throw error;}
}
