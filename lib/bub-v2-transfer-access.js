import {v2ClockAllowed,v2TestingTimeActive} from './bub-v2-testing-time.js';
// Per-player access carried at the time of a move. Never follow a former
// group's later releases, modify financial ownership, or renew a deadline.
export function mergeV2ReleaseAccess(current=[],carried=[],packVersion){
  const byStage=new Map();
  for(const row of [...current,...carried]){
    if(packVersion!==undefined&&row.packVersion!==packVersion)continue;
    const previous=byStage.get(row.stage);
    const time=item=>+(new Date(item.stage==="QUIZ"?item.deadline:item.at));
    if(!previous||time(row)<time(previous))byStage.set(row.stage,row);
  }
  return [...byStage.values()];
}

export function mergeV2DailyAccess(current=[],carried=[],packVersion){
  const rows=mergeV2ReleaseAccess(current,carried,packVersion);
  for(const stage of ["EXAMPLE_1","EXAMPLE_2"]){
    const preserved=carried.find(row=>row.stage===stage&&(packVersion===undefined||row.packVersion===packVersion));
    if(preserved){const index=rows.findIndex(row=>row.stage===stage);if(index>=0)rows[index]=preserved;}
  }
  const first=rows.find(row=>row.stage==="EXAMPLE_1"),second=rows.find(row=>row.stage==="EXAMPLE_2");
  if(first&&second&&+new Date(second.at)<+new Date(first.at)+600000){const index=rows.indexOf(second);rows[index]={...second,at:new Date(+new Date(first.at)+600000)};}
  return rows;
}

export async function v2RetainedAccess(db,scope,userId,session=null){
  return (await db.BubV2Enrollment.findOne({...scope,userId}).select("retainedAccess").session(session).lean())?.retainedAccess||null;
}

export async function retainV2AccessOnMove(db,scope,userId,fromGroupId,session){
  const enrolment=await db.BubV2Enrollment.findOne({...scope,userId}).session(session).lean();
  const before=enrolment.retainedAccess||{};
  const forest=await db.BubV2ForestRelease.find({...scope,groupId:fromGroupId}).session(session).lean();
  const daily=await db.BubV2DailyRelease.find({...scope,groupId:fromGroupId}).session(session).lean();
  const completion=await db.BubV2CompletionGroup.findOne({...scope,groupId:fromGroupId}).session(session).lean();
  const earliestEod=[before.eodAt,completion?.eodAt].filter(Boolean).sort((a,b)=>+new Date(a)-+new Date(b))[0];
  const retainedAccess={forest:mergeV2ReleaseAccess(forest,before.forest),daily:mergeV2DailyAccess(daily,before.daily),...(earliestEod?{eodAt:earliestEod}:{}),transfers:(before.transfers||0)+1};
  await db.BubV2Enrollment.updateOne({...scope,userId},{$set:{retainedAccess}},{session});
  return retainedAccess;
}

export async function v2PersonalForestReleases(db,scope,userId,groupId,packVersion,session=null,projection=null){
  const current=projection?projection.forest.filter(row=>row.groupId===groupId):await db.BubV2ForestRelease.find({...scope,groupId}).session(session).lean();
  const access=await v2RetainedAccess(db,scope,userId,session);
  return mergeV2ReleaseAccess(current,access?.forest,packVersion);
}

export async function v2PersonalDailyReleases(db,scope,userId,groupId,packVersion,session=null,projection=null){
  const current=projection?projection.daily.filter(row=>row.groupId===groupId):await db.BubV2DailyRelease.find({...scope,groupId}).session(session).lean();
  const access=await v2RetainedAccess(db,scope,userId,session);
  const attempt=await db.BubV2DailyAttempt.findOne({...scope,userId}).session(session).lean();
  const releases=mergeV2DailyAccess(current,access?.daily,packVersion);
  if(attempt){
    const pinned=await db.BubV2DailyRelease.findOne({...scope,_id:attempt.releaseId}).session(session).lean();
    if(pinned)return [...releases.filter(row=>row.stage!=="QUIZ"),pinned];
  }
  return releases;
}

export async function v2TransferredDailyReady(db,scope,userId,groupId,session=null,now=new Date(),projection=null){
  if(!await v2RetainedAccess(db,scope,userId,session))return true;
  if(await db.BubV2DailyAttempt.exists({...scope,userId}).session(session))return true;
  if(!await v2TransferredForestReady(db,scope,userId,groupId,session,projection))return false;
  const daily=await v2PersonalDailyReleases(db,scope,userId,groupId,undefined,session,projection),second=daily.find(row=>row.stage==="EXAMPLE_2");
  return Boolean(second&&v2ClockAllowed(now>=new Date(+new Date(second.at)+600000)));
}

export async function v2TransferredForestReady(db,scope,userId,groupId,session=null,projection=null){
  if(!await v2RetainedAccess(db,scope,userId,session))return true;
  if(await db.BubV2DailyAttempt.exists({...scope,userId}).session(session))return true;
  const originals=await db.BubV2ForestResponse.countDocuments({...scope,userId,activity:{$in:["NETWORK","CACHE","CONNECTION"]},originalId:{$exists:true}}).session(session);
  const releases=await v2PersonalForestReleases(db,scope,userId,groupId,undefined,session,projection);
  return originals===3&&releases.some(row=>row.stage==="DISCUSSION");
}

export async function reconcileV2GenreRoster(db,scope,groups,session){
  const states=await db.BubV2GenreChoices.find(scope).session(session);
  const offers=new Map(states.flatMap(state=>state.offers.map(row=>[row.userId,row])));
  const claims=new Map(states.flatMap(state=>state.claims.map(row=>[row.userId,row])));
  const attempts=await db.BubV2DiscoveryAttempt.find(scope).session(session).lean();
  const template=states[0];if(!template)return;
  for(const group of groups){
    let state=states.find(row=>row.groupId===group.id);
    const incomingOffers=group.members.map(id=>offers.get(id)).filter(Boolean);
    const incomingClaims=group.members.flatMap(id=>{
      const attempt=attempts.find(row=>row.userId===id&&row.bankVersion===template.bankVersion);
      return attempt?[claims.get(id)||{userId:id,genreId:attempt.genreId}]:[];
    });
    if(!state&&!incomingOffers.length&&!incomingClaims.length)continue;
    if(!state)state=new db.BubV2GenreChoices({...scope,_id:`${scope.runId}:${template.contentVersion}:${group.id}`,contentVersion:template.contentVersion,groupId:group.id,bankVersion:template.bankVersion,revision:0,offers:[],claims:[]});
    if(JSON.stringify(state.offers)!==JSON.stringify(incomingOffers)||JSON.stringify(state.claims)!==JSON.stringify(incomingClaims)){
      state.offers=incomingOffers;state.claims=incomingClaims;state.revision++;await state.save({session});
    }
  }
}
