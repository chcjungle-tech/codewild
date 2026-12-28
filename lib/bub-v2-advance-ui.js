import {V2_ADVANCE_TIMING} from './bub-v2-advance-timing.js';
export const advanceEnabled=detail=>detail?.programme?.timingPolicy===V2_ADVANCE_TIMING;
export const advanceStages=[
 ['DAY_OPEN','Day 1 opening',0,'day'],['SOD','SOD',35,'day'],
 ['FOREST','Network and Cache',145,'forest'],['CONNECTION','Connect the Dots',165,'forest'],['DISCUSSION','Group discussion',170,'forest'],
 ['EXAMPLE_1','Worked example 1',185,'daily'],['EXAMPLE_2','Worked example 2',195,'daily'],['QUIZ','Daily Five',205,'daily'],
 ['QUEST','Question Quest',220,'closing'],['EOD','EOD',230,'closing']
];
export function advanceRows(detail,groupId){
 const start=Date.parse(detail.day?.schedule?.startAt),end=detail.day?.schedule?.endAt;
 const forest=detail.forest?.groups?.find(row=>row.id===groupId),daily=detail.daily?.groups?.find(row=>row.id===groupId);
 return advanceStages.map(([stage,label,minute,area])=>{
  const global=['DAY_OPEN','SOD'].includes(stage),gid=global?'*':groupId;
  const authorization=detail.advanceRelease?.authorizations?.find(row=>row.stage===stage&&row.groupId===gid);
  const planned=detail.scheduledReleases?.find(row=>row.stage===stage&&row.groupId===gid);
  const released=stage==='DAY_OPEN'?detail.day?.openedAt:stage==='SOD'?detail.day?.sod?.at:area==='forest'?forest?.releases?.find(row=>row.stage===stage)?.at:area==='daily'?daily?.releases?.find(row=>row.stage===stage)?.at:stage==='QUEST'?detail.quest?.groups?.find(row=>row.id===groupId)?.releasedAt:detail.completion?.groups?.find(row=>row.id===groupId)?.eodAt;
  const approved=['APPROVED','OPEN'].includes(detail.day?.state)&&Boolean(detail.day?.approvedAt);
  const pack=area==='forest'?detail.forest:area==='day'?null:detail.daily;
  const missing=!approved?'Waiting for CC to approve Day 1.':pack&&!['APPROVED','RELEASED'].includes(pack.state)?`Waiting for CC to approve ${area==='forest'?'Forest':'worked examples and Daily Five'}.`:'';
  const blocked=planned?.blocked;
  const ended=detail.day?.state==='CLOSED'||!detail.testingTime?.active&&Date.parse(detail.day?.serverTime)>=Date.parse(end);
  const status=ended?'Class ended':released?'Available':authorization?(blocked==='INSUFFICIENT_QUIZ_TIME'||blocked==='CLASS_ENDED'?'Blocked':blocked?'Waiting for prerequisites':'Scheduled'):'Not released';
  const effective=planned?.opensAt||released,example=stage.startsWith('EXAMPLE_');
  const deadline=example?(effective?new Date(Date.parse(effective)+10*60000).toISOString():null):stage==='QUIZ'?daily?.releases?.find(row=>row.stage==='QUIZ')?.deadline||(planned?.opensAt&&!blocked?planned.deadline:null):end;
  return {stage,label,area,global,authorized:Boolean(authorization),released,opensAt:planned?.opensAt||(!Number.isNaN(start)?new Date(start+minute*60000).toISOString():null),deadline:detail.testingTime?.active?null:deadline,deadlineLabel:example?'Demonstration ends':stage==='QUIZ'?'Complete by':'Class ends',status,reason:ended?'The class window has ended.':missing||(blocked==='INSUFFICIENT_QUIZ_TIME'?'A full 15-minute quiz no longer fits before class ends.':blocked==='CLASS_ENDED'?'The class window has ended.':blocked==='PREREQUISITE'?(stage==='DISCUSSION'?'Waiting for every group member’s three originals.':'Waiting for the earlier required activities.'):'Players keep their scheduled opening and prerequisites.'),canRelease:Boolean(detail.advanceRelease?.canAuthorize&&!missing&&!authorization&&!released)};
 });
}

export function playerAdvanceTiming(detail,stopId,activityKey=''){
 if(!advanceEnabled(detail)||!detail.day?.schedule)return null;
 const map={checkin:'DAY_OPEN',handbook:'DAY_OPEN',sod:'SOD',forest:'FOREST',examples:'EXAMPLE_1',daily:'QUIZ',eod:'EOD',quest:'QUEST'};
 let stage=map[stopId];
 if(stopId==='forest')stage=activityKey==='forest:CONNECTION'?'CONNECTION':activityKey==='forest:DISCUSSION'?'DISCUSSION':'FOREST';
 if(stopId==='examples'&&activityKey==='practice:1')stage='EXAMPLE_2';
 const schedule=detail.day.schedule,now=Date.parse(detail.day.serverTime),start=Date.parse(schedule.startAt),ended=detail.day.state==='CLOSED'||now>=Date.parse(schedule.endAt);
 const groupId=detail.enrollments?.[0]?.groupId||detail.groups?.[0]?.id;
 const row=advanceRows(detail,groupId).find(item=>item.stage===stage);
 if(!row){
  if(!['routes','mission','discovery','break'].includes(stopId))return null;
  const attempt=detail.discovery?.attempts?.[0],isBreak=stopId==='break';
  return {label:isBreak?'Protected break':'Independent discovery',status:ended?'Class ended':isBreak?'Rest time':attempt?.submittedAt?'Submitted':attempt?.deadline&&Date.parse(attempt.deadline)<=now?'Window ended':attempt?.startedAt?'In progress':'Scheduled',opensAt:isBreak?detail.forest?.timing?.breakStartAt:new Date(start+45*60000).toISOString(),deadline:isBreak?detail.forest?.timing?.breakEndAt:attempt?.deadline||new Date(start+150*60000).toISOString(),deadlineLabel:isBreak?'Break ends':attempt?.deadline?'Complete by':'Latest start',reason:isBreak?'Your ten-minute break is protected. Forest still needs its release.':'Discovery keeps its full 90-minute timer. Complete the required acknowledgements before Start.',waitForTime:false};
 }
 const actual=stage==='DAY_OPEN'?detail.day.openedAt:stage==='SOD'?detail.day.sod?.at:stage==='FOREST'?detail.forest?.content&&detail.forest.timing?.breakEndAt:stage==='CONNECTION'?detail.forest?.content?.connectionPrompt&&detail.forest.timing?.connectionAt:stage==='DISCUSSION'?detail.forest?.content?.discussionGuide&&detail.forest.timing?.discussionAt:stage.startsWith('EXAMPLE_')?detail.daily?.examples?.[Number(stage.at(-1))-1]?.releasedAt:stage==='QUIZ'?detail.daily?.quiz?.releasedAt:stage==='EOD'?detail.completion?.canEod&&row.opensAt:detail.quest?.canCompete&&row.opensAt;
 const planned=detail.scheduledReleases?.find(item=>item.stage===stage&&(item.groupId==='*'||item.groupId===groupId));
 const open=planned?.opensAt||actual||row.opensAt;
 const block=planned?.blocked;
 const personalBreak=stage==='FOREST'&&detail.forest?.timing?.breakEndAt&&Date.parse(detail.forest.timing.breakEndAt)>now;
 const opensAt=personalBreak&&open?new Date(Math.max(Date.parse(open),Date.parse(detail.forest.timing.breakEndAt))).toISOString():open;
 const available=Boolean(actual)&&!personalBreak;
 const example=stage.startsWith('EXAMPLE_')?detail.daily?.examples?.[Number(stage.at(-1))-1]:null;
 const deadline=stage==='QUIZ'?detail.daily?.quiz?.deadline||(planned?.opensAt&&!block?planned.deadline:null):stage.startsWith('EXAMPLE_')?example?.endsAt||row.deadline:schedule.endAt;
 return {label:row.label,status:ended?(stage==='QUEST'?'Competition closed':'Class ended'):stage==='QUIZ'&&detail.daily?.quiz&&Date.parse(deadline)<=now?'Answer window ended':example&&Date.parse(deadline)<=now?'Demonstration finished':stage==='QUEST'&&row.authorized&&open&&Date.parse(open)<=now&&!block&&!available?'Check credits or prerequisites':available?'Available':row.authorized?(block==='CLASS_ENDED'||block==='INSUFFICIENT_QUIZ_TIME'?'Blocked':block?'Waiting for prerequisites':'Scheduled'):'Waiting for MC',opensAt,deadline,windowNote:!deadline?(stage==='QUIZ'?'Full 15-minute answer window':stage.startsWith('EXAMPLE_')?'Ten-minute demonstration':null):null,deadlineLabel:stage.startsWith('EXAMPLE_')?'Demonstration ends':'Complete by',authorized:row.authorized,waitForTime:Boolean(row.authorized&&!block&&opensAt&&now<Date.parse(opensAt)),reason:ended?(stage==='QUEST'?'Competition is closed. Ordinary help stays free after class.':'Saved work remains available to read.'):stage==='QUEST'&&row.authorized&&!available&&!block?'Competition needs available group credits, no correction debt and a finished quiz window. Ordinary help stays free.':personalBreak?'Your protected break must finish before Forest opens.':!row.authorized&&!actual?'MC has not scheduled this task yet.':block?row.reason:available?'Your required acknowledgements, evidence and browser permissions still apply.':'MC has scheduled this task. It will open at the shown time after its prerequisites.'};
}
