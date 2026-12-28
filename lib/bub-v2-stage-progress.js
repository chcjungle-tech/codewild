import {createHash} from 'node:crypto';
import {transaction} from './db.js';
import {permitted} from './access-scope.js';
import {bubV2Identity} from './bub-v2-access.js';
import {bubV2Models} from './bub-v2-models.js';
import {bubV2AuthorisedRun} from './bub-v2-day.js';
import {v2ExactKeys,v2Text} from './bub-v2-content-rules.js';
import {v2Require as need,BUB_V2_PROGRAMME} from './bub-v2-policy.js';
import {v2PersonalForestReleases,v2PersonalDailyReleases,v2TransferredForestReady} from './bub-v2-transfer-access.js';
import {v2DemoSnapshot} from './bub-v2-demo.js';
import {v2TeachingView} from './bub-v2-teaching-demo.js';

const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const activities=['NETWORK','CACHE','CONNECTION'];
// Pin the visible publication, including historical publications without an ID.
const publicationKey=demo=>hash([demo.exampleId,...['at','prompt','notes','understanding','chatLink'].map(key=>demo.shared?.[key]||'')]);
export const bubV2StageActions=new Set(['stage-discussion-confirm','practice-review-submit']);

export async function bubV2StageAction(actor,action,body,now=new Date()){
 need(bubV2StageActions.has(action),'Unknown stage completion action.',404);
 const discussion=action==='stage-discussion-confirm';
 v2ExactKeys(body,['runId','contentVersion','packVersion','requestId','text',...(discussion?['userId','observed']:['exampleId','publicationKey'])]);
 const runId=v2Text(body.runId,'Session',100,1),requestId=v2Text(body.requestId,'Request ID',100,1);
 need(Number.isFinite(+now)&&now instanceof Date&&[body.contentVersion,body.packVersion].every(n=>Number.isSafeInteger(n)&&n>0),'Use the current saved content versions.');
 const text=v2Text(body.text,discussion?'Participation note':'Your takeaway',2000,discussion?10:20);
 if(discussion)need(body.observed===true,'Confirm you observed the spoken or written contribution.');
 const authority=user=>need(discussion?user.role==='MISSION_COMMANDER'&&permitted(user,'game:write'):user.role==='GAMER','Your role cannot record this completion.',403);
 authority(await bubV2Identity(actor));
 const db=await bubV2Models();await db.BubV2StageProgress.init();
 return transaction(async session=>{
  const user=await bubV2Identity(actor,session);authority(user);
  const {scope,groups}=await bubV2AuthorisedRun(db,user,runId,session,now);
  const day=await db.BubV2Day.findOneAndUpdate({...scope,contentVersion:body.contentVersion},{$inc:{fence:1}},{returnDocument:'after',session});
  // Completion evidence can be recorded after class; existing answer deadlines stay intact.
  need(day&&['OPEN','CLOSED'].includes(day.state),'Open the approved Day 1 session first.',409);
  const userId=discussion?v2Text(body.userId,'Learner',100,1):user._id;
  const enrollment=await db.BubV2Enrollment.findOne({...scope,userId,groupId:{$in:groups.map(row=>row._id)}}).session(session).lean();
  need(enrollment,'Choose a learner in your assigned teams.',403);
  const group=groups.find(row=>row._id===enrollment.groupId);
  const pack=await (discussion?db.BubV2ForestPack:db.BubV2DailyPack).findOne(scope).session(session).lean();
  need(pack&&pack.state!=='DRAFT'&&pack.packVersion===body.packVersion,'Refresh the approved activity pack.',409);
  let stage='DISCUSSION',publication,exampleId,evidenceIds=[];
  if(discussion){
   const releases=await v2PersonalForestReleases(db,scope,userId,group._id,pack.packVersion,session);
   need(releases.some(row=>row.stage==='DISCUSSION'&&now>=new Date(row.at)),'Release Discussion before confirming participation.',409);
   const originals=await db.BubV2ForestResponse.find({...scope,userId,activity:{$in:activities},originalId:{$exists:true}}).session(session).lean();
   need(activities.every(activity=>originals.some(row=>row.activity===activity)),'The learner must submit all three independent originals first.',409);
   evidenceIds=originals.map(row=>row.originalId);
  }else{
   exampleId=v2Text(body.exampleId,'Worked example',100,1);
   const content=await db.BubV2DailyContent.findOne({...scope,packVersion:pack.packVersion}).session(session).lean();
   const index=content?.content.examples.findIndex(row=>row.id===exampleId);
   need(index>=0&&index<2,'Choose an approved worked example.',404);stage=`PRACTICE_${index+1}`;
   // A repeated submission returns the immutable receipt, even after MC republishes.
   const previous=await db.BubV2StageProgress.findOne({...scope,userId,stage}).session(session).lean();
   if(previous){need(previous.text===text&&previous.exampleId===exampleId&&previous.publicationKey===body.publicationKey,'This takeaway is already submitted. Your saved work is preserved.',409);return stageReceipt(previous);}
   // Match the Player snapshot: only transferred learners use carried releases.
   // Merging a normal enrolment would invent a ten-minute delay in untimed tests.
   const releases=enrollment.retainedAccess?await v2PersonalDailyReleases(db,scope,userId,group._id,pack.packVersion,session):
    await db.BubV2DailyRelease.find({...scope,groupId:group._id,packVersion:pack.packVersion}).session(session).lean();
   need(releases.some(row=>row.stage===`EXAMPLE_${index+1}`&&now>=new Date(row.at))&&await v2TransferredForestReady(db,scope,userId,group._id,session),'Wait for your released worked example.',409);
   const legacy=await v2DemoSnapshot(db,scope,[group],pack.packVersion,true,session);
   const {records}=await v2TeachingView(db,scope,[group],pack.packVersion,user,legacy,releases,content.content.examples,now,session);
   const demo=records.find(row=>row.exampleId===exampleId);
   need(demo?.shared?.understanding,'Wait for MC to publish this demonstration.',409);
   need(publicationKey(demo)===body.publicationKey,'The published example changed. Read it again before submitting; keep your takeaway.',409);
   publication={...demo.shared};
  }
  const previous=await db.BubV2StageProgress.findOne({...scope,userId,stage}).session(session).lean();
  if(previous){need(previous.text===text,'Participation was already confirmed. The saved note is preserved.',409);return stageReceipt(previous);}
  const [record]=await db.BubV2StageProgress.create([{...scope,_id:hash([runId,userId,stage]),userId,groupId:group._id,stage,contentVersion:day.contentVersion,packVersion:pack.packVersion,actorId:user._id,requestId,text,exampleId,publicationKey:publication?body.publicationKey:undefined,publication,evidenceIds,completedAt:now}],{session});
  return stageReceipt(record);
 },{readConcern:{level:'snapshot'},writeConcern:{w:'majority'},readPreference:'primary'});
}
const stageReceipt=row=>({success:true,stage:row.stage,completionId:row._id,completedAt:row.completedAt.toISOString()});

export async function bubV2StageSnapshot(db,run,user,enrollments,day,forest,daily,now){
 const scope={cohortId:run.cohortId,runId:run._id,programmeId:BUB_V2_PROGRAMME,programmeVersion:2};
 const rows=await db.BubV2StageProgress.find({...scope,userId:{$in:enrollments.map(row=>row.userId)}}).lean();
 const player=user.role==='GAMER';
 return {
  records:rows.map(row=>({id:row._id,userId:row.userId,stage:row.stage,exampleId:row.exampleId,publicationKey:row.publicationKey,completedAt:row.completedAt,
   ...(!player||row.stage!=='DISCUSSION'?{text:row.text,actorId:row.actorId}: {})})),
  publications:player?(daily.demonstrations||[]).filter(row=>row.shared?.understanding&&daily.examples.some(example=>example.id===row.exampleId)).map(row=>({exampleId:row.exampleId,key:publicationKey(row)})):[],
  discussionReady:!player&&user.role==='MISSION_COMMANDER'&&permitted(user,'game:write')&&['OPEN','CLOSED'].includes(day.state)&&['APPROVED','RELEASED'].includes(forest.state)?enrollments.filter(learner=>{
   const releases=[...(forest.releases||[]).filter(row=>row.groupId===learner.groupId),...(learner.retainedAccess?.forest||[]).filter(row=>row.packVersion===forest.packVersion)];
   return releases.some(row=>row.stage==='DISCUSSION'&&now>=new Date(row.at))&&activities.every(activity=>forest.responses.some(row=>row.userId===learner.userId&&row.activity===activity&&row.originalId));
  }).map(row=>row.userId):[],
 };
}
