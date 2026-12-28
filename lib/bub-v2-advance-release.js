import {createHash} from 'node:crypto';
import {transaction} from './db.js';
import {permitted} from './access-scope.js';
import {bubV2Models} from './bub-v2-models.js';
import {bubV2Identity} from './bub-v2-access.js';
import {requireActiveV2Run} from './bub-v2-session-lifecycle.js';
import {BUB_V2_PROGRAMME,v2Require as need} from './bub-v2-policy.js';
import {v2ExactKeys,v2Text,v2Schedule} from './bub-v2-content-rules.js';
import {V2_ADVANCE_TIMING,V2_ADVANCE_STAGES,resolveV2AdvanceTiming} from './bub-v2-advance-timing.js';
import {v2TestingTimeActive,v2ClockAllowed} from './bub-v2-testing-time.js';
const id=(...values)=>createHash('sha256').update(JSON.stringify(values)).digest('hex');

export async function projectV2Advance(db,run,scope,now,session=null,persist=false){
  if(run.timingPolicy!==V2_ADVANCE_TIMING)return null;
  const authorizations=await db.BubV2AdvanceRelease.find(scope).session(session).lean();if(!authorizations.length)return null;
  let day=await db.BubV2Day.findOne(scope).session(session).lean();if(!day||day.state==='CLOSED')return null;
  const testing=v2TestingTimeActive(),storedDay=day;
  if(!testing&&(day.testingOpened||day.testingSod)){
    day={...day};if(day.testingOpened){day.state='APPROVED';delete day.openedAt;delete day.openedBy;}if(day.testingSod)delete day.sod;
    if(persist){const unset={testingOpened:'',testingSod:''};if(storedDay.testingOpened){unset.openedAt='';unset.openedBy='';}if(storedDay.testingSod)unset.sod='';await db.BubV2Day.updateOne(scope,{$set:{state:day.state},$unset:unset},{session});}
  }
  const saved=await db.BubV2ContentRevision.findOne({...scope,contentVersion:day.contentVersion}).session(session).lean();if(!saved)return null;
  const read=name=>db[name].find(scope).session(session).lean();
  const [groups,responses,forest,daily,quest,completion]=await Promise.all(['BubV2Group','BubV2ForestResponse','BubV2ForestRelease','BubV2DailyRelease','BubV2QuestRelease','BubV2CompletionGroup'].map(read));
  const normal=rows=>testing?rows:rows.filter(row=>!row.testingOnly||row.closedAt);
  const result=resolveV2AdvanceTiming({schedule:v2Schedule(saved.content),authorizations:authorizations.filter(row=>row.contentVersion===day.contentVersion),groups,responses,day,forest:normal(forest),daily:normal(daily),quest:normal(quest),completion:normal(completion),untimed:testing,now});
  if(+new Date(result.day.openedAt)>+now)result.day=day;
  else if(result.day.sod&&+new Date(result.day.sod.at)>+now)result.day.sod=day.sod;
  for(const key of ['forest','daily','quest'])result[key]=result[key].filter(row=>+new Date(row.at)<=+now);
  result.completion=result.completion.map(row=>row.eodAt&&+new Date(row.eodAt)>+now?{...row,eodAt:undefined,eodBy:undefined}:row).filter(row=>row._id||row.eodAt);
  if(persist){
    if(!testing&&[...forest,...daily,...quest,...completion].some(row=>row.testingOnly))for(const name of ['BubV2ForestRelease','BubV2DailyRelease','BubV2QuestRelease','BubV2CompletionGroup'])await db[name].deleteMany({...scope,testingOnly:true,...(name==='BubV2CompletionGroup'?{closedAt:{$exists:false}}:{})},{session});
    if(result.day.state==='OPEN'&&day.state==='APPROVED')await db.BubV2Day.updateOne({...scope,state:'APPROVED'},{$set:{state:'OPEN',openedAt:result.day.openedAt,openedBy:result.day.openedBy,...(testing?{testingOpened:true}:{})}},{session});
    if(result.day.sod&&!day.sod)await db.BubV2Day.updateOne(scope,{$set:{sod:result.day.sod,...(testing?{testingSod:true}:{})}},{session});
    for(const [key,name]of [['forest','BubV2ForestRelease'],['daily','BubV2DailyRelease'],['quest','BubV2QuestRelease']])for(const row of result[key]){
      const stored=key==='quest'?{_id:row._id,groupId:row.groupId,at:row.at,actorId:row.actorId}:row;
      await db[name].updateOne({...scope,_id:row._id},{$setOnInsert:{...scope,...stored,...(testing?{testingOnly:true}:{})}},{upsert:true,session});
    }
    for(const row of result.completion)if(row.eodAt)await db.BubV2CompletionGroup.updateOne({...scope,groupId:row.groupId},{$setOnInsert:{...scope,_id:row._id||id(scope.runId,row.groupId,'completion'),groupId:row.groupId},$set:{eodAt:row.eodAt,eodBy:row.eodBy,...(testing?{testingOnly:true}:{})}},{upsert:true,session});
  }
  return {...result,authorizations};
}

export async function authorizeV2Advance(actor,body,now=new Date()){
  v2ExactKeys(body,['runId','contentVersion','forestVersion','dailyVersion','requestId','stages','groupIds']);
  const runId=v2Text(body.runId,'Run ID',100,1),requestId=v2Text(body.requestId,'Request ID',100,1);
  need(/^[\w-]+$/.test(requestId)&&now instanceof Date&&Number.isFinite(+now),'Use a valid request ID and server time.');
  need(Number.isSafeInteger(body.contentVersion)&&body.contentVersion>0&&[body.forestVersion,body.dailyVersion].every(value=>value===undefined||Number.isSafeInteger(value)&&value>=0),'Use the saved content and pack versions.');
  need(Array.isArray(body.stages)&&body.stages.length>0&&body.stages.length<=10&&new Set(body.stages).size===body.stages.length&&body.stages.every(stage=>V2_ADVANCE_STAGES.includes(stage)),'Choose distinct supported release stages.');
  need(Array.isArray(body.groupIds)&&body.groupIds.length>0&&body.groupIds.length<=50&&new Set(body.groupIds).size===body.groupIds.length&&body.groupIds.every(value=>typeof value==='string'&&value.length>0&&value.length<=100),'Choose the assigned groups.');
  const authority=user=>need(user.role==='MISSION_COMMANDER'&&permitted(user,'game:write'),'Only an assigned MC can authorise advance releases.',403);
  const db=await bubV2Models();authority(await bubV2Identity(actor));
  await Promise.all([db.BubV2AdvanceRelease,db.BubV2AdvanceEvent].map(model=>model.init()));
  return transaction(async session=>{
    const user=await bubV2Identity(actor,session);authority(user);const run=await requireActiveV2Run(db,user,runId,session);
    need(run.timingPolicy===V2_ADVANCE_TIMING,'This existing session retains its original release rules.',409);
    const scope={runId,cohortId:run.cohortId,programmeId:BUB_V2_PROGRAMME,programmeVersion:2};
    const groups=await db.BubV2Group.find({...scope,commanderId:user._id}).session(session).lean();
    need(body.groupIds.every(gid=>groups.some(group=>group._id===gid)),'A group is outside your current MC assignment.',404);
    const payloadHash=id(body),prior=await db.BubV2AdvanceEvent.findOne({...scope,actorId:user._id,requestId}).session(session).lean();
    if(prior){need(prior.payloadHash===payloadHash,'This release request was used for different stages or versions.',409);return prior.receipt;}
    const day=await db.BubV2Day.findOneAndUpdate({...scope,contentVersion:body.contentVersion},{$inc:{fence:1}},{session,returnDocument:'after'});
    need(day&&['APPROVED','OPEN'].includes(day.state)&&day.approval?.contentVersion===day.contentVersion,'CC must approve the current Day 1 content.',409);
    const content=await db.BubV2ContentRevision.findOne({...scope,contentVersion:day.contentVersion}).session(session).lean();
    need(v2ClockAllowed(+now<Date.parse(v2Schedule(content.content).endAt)),'The class window has ended.',409);
    const packs={};
    for(const [key,name,version,stages]of [['forest','BubV2ForestPack',body.forestVersion,['FOREST','CONNECTION','DISCUSSION']],['daily','BubV2DailyPack',body.dailyVersion,['EXAMPLE_1','EXAMPLE_2','QUIZ','QUEST','EOD']]])if(body.stages.some(stage=>stages.includes(stage))){
      const pack=await db[name].findOne(scope).session(session);need(pack&&['APPROVED','RELEASED'].includes(pack.state)&&pack.packVersion===version,'CC must approve the current '+key+' pack; refresh its version.',409);packs[key]=pack;
    }
    for(const stage of body.stages)for(const groupId of ['DAY_OPEN','SOD'].includes(stage)?['*']:body.groupIds){
      const packVersion=['FOREST','CONNECTION','DISCUSSION'].includes(stage)?packs.forest?.packVersion:['EXAMPLE_1','EXAMPLE_2','QUIZ','QUEST','EOD'].includes(stage)?packs.daily?.packVersion:undefined;
      await db.BubV2AdvanceRelease.updateOne({...scope,groupId,stage},{$setOnInsert:{...scope,_id:id(runId,'advance',groupId,stage),groupId,stage,contentVersion:day.contentVersion,packVersion,actorId:user._id,authorizedAt:now}},{upsert:true,session});
    }
    for(const pack of Object.values(packs)){pack.state='RELEASED';await pack.save({session});}
    const receipt={success:true,authorizedAt:now.toISOString(),stages:body.stages,groupIds:body.groupIds,timingPolicy:run.timingPolicy};
    await db.BubV2AdvanceEvent.create([{...scope,_id:id(runId,user._id,requestId),actorId:user._id,requestId,payloadHash,receipt,at:now}],{session});
    return receipt;
  },{readConcern:{level:'snapshot'},writeConcern:{w:'majority'},readPreference:'primary'});
}
