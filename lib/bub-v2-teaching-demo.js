import {createHash} from 'node:crypto';
import {transaction,models} from './db.js';
import {permitted} from './access-scope.js';
import {bubV2Identity} from './bub-v2-access.js';
import {bubV2Models} from './bub-v2-models.js';
import {bubV2AuthorisedRun} from './bub-v2-day.js';
import {v2ExactKeys,v2Text} from './bub-v2-content-rules.js';
import {v2Require as need} from './bub-v2-policy.js';
import {blankV2Demo,normaliseV2Demo} from './bub-v2-demo.js';
import {v2DemoFinishIssues,v2DemoPublishIssues} from './bub-v2-demo-rules.js';

const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const same=(a,b)=>a&&b&&['prompt','notes','understanding','chatLink'].every(key=>a[key]===b[key]);
export const bubV2TeachingActions=new Set(['daily-teaching-save','daily-teaching-publish','daily-teaching-start','daily-teaching-share','daily-teaching-finish']);
export async function bubV2TeachingAction(actor,action,body,now=new Date()){
 need(bubV2TeachingActions.has(action),'Unknown demonstration action.',404);
 v2ExactKeys(body,['runId','contentVersion','packVersion','requestId','exampleId','revision',...(action==='daily-teaching-save'?['draft']:[])]);
 const runId=v2Text(body.runId,'Session',100,1),requestId=v2Text(body.requestId,'Request ID',100,1);
 need(/^[A-Za-z0-9-]+$/.test(requestId)&&[body.contentVersion,body.packVersion].every(n=>Number.isSafeInteger(n)&&n>0)&&Number.isSafeInteger(body.revision)&&body.revision>=0,'Supply the saved demonstration versions.');
 need(now instanceof Date&&Number.isFinite(+now),'A valid server time is required.');
 const draft=action==='daily-teaching-save'?normaliseV2Demo(body.draft):null;
 const authority=user=>need(user.role==='MISSION_COMMANDER'&&permitted(user,'game:write'),'Only the assigned MC can change this demonstration.',403);
 authority(await bubV2Identity(actor));const db=await bubV2Models();await Promise.all([db.BubV2TeachingDemo.init(),db.BubV2TeachingEvent.init()]);
 return transaction(async session=>{
  const user=await bubV2Identity(actor,session);authority(user);
  const {scope,groups}=await bubV2AuthorisedRun(db,user,runId,session,now);
  const day=await db.BubV2Day.findOneAndUpdate({...scope,contentVersion:body.contentVersion},{$inc:{fence:1}},{returnDocument:'after',session});
  need(day&&['APPROVED','OPEN'].includes(day.state),'Use the approved current Day 1 session.',409);
  const payloadHash=hash({action,...body}),prior=await db.BubV2TeachingEvent.findOne({...scope,actorId:user._id,requestId}).session(session).lean();
  if(prior){need(prior.payloadHash===payloadHash,'This command was already used for another change.',409);return prior.receipt;}
  const pack=await db.BubV2DailyPack.findOne(scope).session(session).lean();
  need(pack&&pack.packVersion===body.packVersion&&pack.state!=='DRAFT','CC must approve the saved worked examples first.',409);
  const content=await db.BubV2DailyContent.findOne({...scope,packVersion:pack.packVersion}).session(session).lean(),index=content?.content.examples.findIndex(row=>row.id===body.exampleId);
  need(index>=0,'Choose an approved worked example.',404);
  const completed=await db.BubV2Demo.find({...scope,packVersion:pack.packVersion,exampleId:body.exampleId,groupId:{$in:groups.map(row=>row._id)},finishedAt:{$exists:true}}).session(session).lean();
  const earlier=await db.BubV2TeachingDemo.find({...scope,packVersion:pack.packVersion,exampleId:body.exampleId,'publications.groupId':{$in:groups.map(row=>row._id)}}).session(session).lean();
  const done=new Set([...completed.filter(row=>row.finishedAt).map(row=>row.groupId),...earlier.flatMap(row=>(row.publications||[]).filter(pub=>pub.finishedAt).map(pub=>pub.groupId))]);
  const targets=action==='daily-teaching-publish'?groups:groups.filter(group=>!done.has(group._id));
  let room=await db.BubV2TeachingDemo.findOne({...scope,packVersion:pack.packVersion,exampleId:body.exampleId,ownerId:user._id}).session(session);
  if(!room)room=new db.BubV2TeachingDemo({...scope,_id:hash([runId,pack.packVersion,user._id,body.exampleId]),packVersion:pack.packVersion,exampleId:body.exampleId,ownerId:user._id,revision:0,draft:blankV2Demo(),publications:[]});
  need(room.revision===body.revision,'A newer demonstration is saved. Keep your local work and refresh before retrying.',409);
  need(!room.finishedAt||['daily-teaching-share','daily-teaching-save','daily-teaching-publish'].includes(action),'This demonstration is finished. Its saved work is preserved.',409);
  if(action==='daily-teaching-save'){room.draft=draft;room.savedAt=now;}
  else if(action==='daily-teaching-publish'){
   const issues=v2DemoPublishIssues(room.draft,index);need(!issues.length,issues.join(' '),409);
   await db.BubV2DailyPack.updateOne({...scope,packVersion:pack.packVersion},{$set:{state:'RELEASED'}},{session});
   room.shared={...room.draft,at:now.toISOString(),by:user._id,mcName:user.name||'Mission Commander',mode:'PUBLISH'};
   const pubs=[...room.publications];
   for(const group of targets){const position=pubs.findIndex(row=>row.groupId===group._id),pub={groupId:group._id,exampleId:body.exampleId,mode:'PUBLISH',shared:{...room.shared}};if(position<0)pubs.push(pub);else pubs[position]=pub;}
   room.publications=pubs;
  }
  else if(action==='daily-teaching-start'){
   need(!room.startedAt,'This demonstration has already started.',409);
   const open=await db.BubV2DailyRelease.exists({...scope,packVersion:pack.packVersion,groupId:{$in:targets.map(row=>row._id)},stage:`EXAMPLE_${index+1}`,at:{$lte:now}}).session(session);
   need(day.state==='OPEN'&&open,'Wait for the worked example to open for at least one of your teams.',409);room.startedAt=now;
  }else{
   need(room.startedAt,'Start this demonstration first.',409);
   if(action==='daily-teaching-share'){
    room.shared={...room.draft,at:now.toISOString(),by:user._id};
    // Only current assignments are updated. Previously published copies for
    // teams moved to another MC remain historical copies, never live mirrors.
    const pubs=[...room.publications];
    for(const group of targets){const position=pubs.findIndex(row=>row.groupId===group._id);const pub={groupId:group._id,exampleId:body.exampleId,shared:{...room.shared},startedAt:room.startedAt,finishedAt:room.finishedAt};if(position<0)pubs.push(pub);else if(!room.finishedAt)pubs[position]=pub;}
    room.publications=pubs;
   }else{
    const issues=v2DemoFinishIssues(room.draft,index);need(!issues.length,issues.join(' '),409);
    need(same(room.shared,room.draft)&&targets.every(group=>room.publications.some(pub=>pub.groupId===group._id&&same(pub.shared,room.draft))),'Share the latest saved work with all your assigned teams before finishing.',409);
    room.finishedAt=now;const ids=new Set(targets.map(row=>row._id));room.publications=room.publications.map(pub=>ids.has(pub.groupId)&&same(pub.shared,room.draft)?{...pub,finishedAt:now}:pub);
   }
  }
  room.revision++;await room.save({session});
  const receipt={success:true,revision:room.revision,at:now.toISOString(),groupIds:targets.map(row=>row._id),...(draft?{draft:room.draft}:{})};
  await db.BubV2TeachingEvent.create([{...scope,_id:hash([runId,user._id,requestId]),actorId:user._id,requestId,action,payloadHash,receipt,snapshot:{exampleId:room.exampleId,draft:room.draft,shared:room.shared,publications:room.publications,startedAt:room.startedAt,finishedAt:room.finishedAt},at:now}],{session});
  return receipt;
 },{readConcern:{level:'snapshot'},writeConcern:{w:'majority'},readPreference:'primary'});
}

export async function v2TeachingView(db,scope,groups,packVersion,user,legacy,releases,examples,now,session=null){
 const ids=groups.map(row=>row._id),player=user.role==='GAMER';
 const rooms=await db.BubV2TeachingDemo.find({...scope,packVersion,$or:[{ownerId:user._id},{'publications.groupId':{$in:ids}}]}).session(session).lean();
 const authorIds=[...new Set(rooms.map(room=>room.ownerId))],authors=new Map((authorIds.length?await models.User.find({_id:{$in:authorIds}}).select('name').lean():[]).map(row=>[row._id,row.name]));
 const ready=(groupId,exampleId)=>{const index=examples.findIndex(row=>row.id===exampleId);return index>=0&&releases.some(row=>row.groupId===groupId&&row.stage===`EXAMPLE_${index+1}`&&now>=new Date(row.at));};
 const records=[...legacy];
 for(const room of rooms)for(const pub of room.publications||[]){
  if(!ids.includes(pub.groupId)||player&&!ready(pub.groupId,pub.exampleId))continue;
  const position=records.findIndex(row=>row.groupId===pub.groupId&&row.exampleId===pub.exampleId),old=records[position];
  if(pub.mode!=='PUBLISH'&&legacy.some(row=>row.groupId===pub.groupId&&row.exampleId===pub.exampleId&&row.finishedAt))continue;
  if(pub.mode!=='PUBLISH'&&old?.finishedAt||old?.shared?.at&&new Date(old.shared.at)>new Date(pub.shared.at))continue;
  const shared={...pub.shared,mcName:pub.shared.mcName||authors.get(room.ownerId)||'Mission Commander'};
  const record={groupId:pub.groupId,exampleId:pub.exampleId,...(pub.mode!=='PUBLISH'?{startedAt:pub.startedAt,finishedAt:pub.finishedAt}:{}),shared,...(!player?{revision:room.revision,draft:pub.shared}: {})};
  if(position<0)records.push(record);else records[position]=record;
 }
 const teaching=player?[]:rooms.filter(room=>room.ownerId===user._id).map(room=>({exampleId:room.exampleId,revision:room.revision,draft:room.draft,shared:room.shared?{...room.shared,mcName:room.shared.mcName||authors.get(room.ownerId)||'Mission Commander'}:null,startedAt:room.startedAt,finishedAt:room.finishedAt,savedAt:room.savedAt,audience:groups.map(group=>({id:group._id,name:group.name,completed:legacy.some(row=>row.groupId===group._id&&row.exampleId===room.exampleId&&row.finishedAt)||rooms.some(other=>other.exampleId===room.exampleId&&(other.publications||[]).some(pub=>pub.groupId===group._id&&pub.finishedAt)),shared:(room.publications||[]).some(pub=>pub.groupId===group._id&&same(pub.shared,room.shared)),ready:ready(group._id,room.exampleId)}))}));
 return {records,teaching};
}
