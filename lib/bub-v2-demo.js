import {createHash} from 'node:crypto';
import {transaction,models} from './db.js';
import {permitted} from './access-scope.js';
import {bubV2Identity} from './bub-v2-access.js';
import {bubV2Models} from './bub-v2-models.js';
import {bubV2AuthorisedRun} from './bub-v2-day.js';
import {v2ExactKeys,v2Text} from './bub-v2-content-rules.js';
import {v2Require as need} from './bub-v2-policy.js';
import {chatGptConversationLink} from './conversation-link.js';
import {v2DemoFinishIssues} from './bub-v2-demo-rules.js';

const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
export const bubV2DemoActions=new Set(['daily-demo-save','daily-demo-start','daily-demo-share','daily-demo-finish']);
export const blankV2Demo=()=>({prompt:'',notes:'',understanding:'',chatLink:''});
export function normaliseV2Demo(value){
 v2ExactKeys(value,['prompt','notes','understanding','chatLink']);
 const draft=Object.fromEntries(['prompt','notes','understanding'].map(key=>[key,v2Text(value[key],key==='prompt'?'Research prompt':key==='notes'?'Research notes':'My understanding',key==='prompt'?4000:12000,0)]));
 const link=v2Text(value.chatLink,'Chat link',2048,0);
 try{draft.chatLink=link?chatGptConversationLink(link).url:'';}catch(error){need(false,error.message);}
 return draft;
}
export async function bubV2DemoAction(actor,action,body,now=new Date()){
 need(bubV2DemoActions.has(action),'Unknown demonstration action.',404);
 v2ExactKeys(body,['runId','contentVersion','packVersion','requestId','groupId','exampleId','revision',...(action==='daily-demo-save'?['draft']:[])]);
 const runId=v2Text(body.runId,'Session',100,1),requestId=v2Text(body.requestId,'Request ID',100,1);
 need(/^[a-zA-Z0-9-]+$/.test(requestId)&&[body.contentVersion,body.packVersion].every(n=>Number.isSafeInteger(n)&&n>0)&&Number.isSafeInteger(body.revision)&&body.revision>=0,'Supply the saved demonstration versions.');
 need(now instanceof Date&&Number.isFinite(+now),'A valid server time is required.');
 const draft=action==='daily-demo-save'?normaliseV2Demo(body.draft):null;
 const db=await bubV2Models(),authority=user=>need(user.role==='MISSION_COMMANDER'&&permitted(user,'game:write'),'Only the assigned MC can change a demonstration.',403);
 authority(await bubV2Identity(actor));
 await Promise.all([db.BubV2Demo.init(),db.BubV2DemoEvent.init()]);
 return transaction(async session=>{
  const user=await bubV2Identity(actor,session);authority(user);
  const {scope,groups}=await bubV2AuthorisedRun(db,user,runId,session,now);
  const group=groups.find(row=>row._id===body.groupId);need(group,'This group is outside your assignment.',404);
  const day=await db.BubV2Day.findOneAndUpdate({...scope,contentVersion:body.contentVersion},{$inc:{fence:1}},{returnDocument:'after',session});
  need(day&&['APPROVED','OPEN'].includes(day.state),'Use the approved current Day 1 session.',409);
  const payloadHash=hash({action,...body}),prior=await db.BubV2DemoEvent.findOne({...scope,actorId:user._id,requestId}).session(session).lean();
  if(prior){need(prior.payloadHash===payloadHash,'This command was already used for another demonstration change.',409);return prior.receipt;}
  const pack=await db.BubV2DailyPack.findOne(scope).session(session).lean();
  need(pack&&pack.packVersion===body.packVersion&&pack.state!=='DRAFT','CC must approve this saved example pack first.',409);
  const content=await db.BubV2DailyContent.findOne({...scope,packVersion:pack.packVersion}).session(session).lean();
  const index=content?.content.examples.findIndex(row=>row.id===body.exampleId);need(index>=0,'Choose an approved worked example.',404);
  let demo=await db.BubV2Demo.findOne({...scope,packVersion:pack.packVersion,groupId:group._id,exampleId:body.exampleId}).session(session);
  if(!demo)demo=new db.BubV2Demo({...scope,_id:hash([runId,pack.packVersion,group._id,body.exampleId]),packVersion:pack.packVersion,groupId:group._id,exampleId:body.exampleId,revision:0,draft:blankV2Demo()});
  need(body.revision===demo.revision,'A newer demonstration is saved. Keep your local notes and refresh before retrying.',409);
  need(!demo.finishedAt,'This demonstration is finished. Its saved work is preserved.',409);
  if(action==='daily-demo-save'){demo.draft=draft;demo.savedAt=now;}
  else if(action==='daily-demo-start'){
   const release=await db.BubV2DailyRelease.findOne({...scope,packVersion:pack.packVersion,groupId:group._id,stage:`EXAMPLE_${index+1}`}).session(session).lean();
   need(day.state==='OPEN'&&release&&now>=new Date(release.at),'Wait for this group’s worked example to open before starting.',409);
   need(!demo.startedAt,'This demonstration has already started.',409);demo.startedAt=now;demo.startedBy=user._id;
  }else{
   need(demo.startedAt,'Start this demonstration first.',409);
   if(action==='daily-demo-share')demo.shared={...demo.draft,revision:demo.revision+1,at:now.toISOString(),by:user._id};
   else{
    const issues=v2DemoFinishIssues(demo.draft,index);need(!issues.length,issues.join(' '),409);
    need(demo.shared&&['prompt','notes','understanding','chatLink'].every(key=>demo.shared[key]===demo.draft[key]),'Share the latest saved demonstration with players before finishing.',409);
    demo.finishedAt=now;demo.finishedBy=user._id;
   }
  }
  demo.revision++;await demo.save({session});
  const receipt={success:true,revision:demo.revision,at:now.toISOString(),...(action==='daily-demo-save'?{draft:demo.draft}:{})};
  await db.BubV2DemoEvent.create([{...scope,_id:hash([runId,user._id,requestId]),actorId:user._id,groupId:group._id,requestId,action,payloadHash,receipt,snapshot:{exampleId:body.exampleId,draft:demo.draft,shared:demo.shared,startedAt:demo.startedAt,finishedAt:demo.finishedAt},at:now}],{session});
  return receipt;
 },{readConcern:{level:'snapshot'},writeConcern:{w:'majority'},readPreference:'primary'});
}

export async function v2DemoSnapshot(db,scope,groups,packVersion,player,session=null){
 const rows=await db.BubV2Demo.find({...scope,packVersion,groupId:{$in:groups.map(row=>row._id)}}).session(session).lean();
 const ids=[...new Set(rows.map(row=>row.shared?.by||row.startedBy).filter(Boolean))],authors=new Map((ids.length?await models.User.find({_id:{$in:ids}}).select('name').lean():[]).map(row=>[row._id,row.name]));
 return rows.map(row=>({groupId:row.groupId,exampleId:row.exampleId,startedAt:row.startedAt,finishedAt:row.finishedAt,
  ...(player?{shared:row.shared?{prompt:row.shared.prompt,notes:row.shared.notes,understanding:row.shared.understanding,chatLink:row.shared.chatLink,at:row.shared.at,mcName:row.shared.mcName||authors.get(row.shared.by||row.startedBy)||'Mission Commander'}:null}:{revision:row.revision,draft:row.draft,shared:row.shared?{...row.shared,mcName:row.shared.mcName||authors.get(row.shared.by||row.startedBy)||'Mission Commander'}:null,savedAt:row.savedAt})}));
}
