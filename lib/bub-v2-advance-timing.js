// Versioned display/access calculation. MC authorisation is never a Player receipt.
export const V2_ADVANCE_TIMING = 'scheduled-player-openings-v1';
export const V2_ADVANCE_STAGES = ['DAY_OPEN','SOD','FOREST','CONNECTION','DISCUSSION','EXAMPLE_1','EXAMPLE_2','QUIZ','QUEST','EOD'];
export function resolveV2AdvanceTiming({schedule,authorizations=[],groups=[],responses=[],day,forest=[],daily=[],quest=[],completion=[],untimed=false,now=new Date()}) {
  if(untimed){
    const clamp=value=>new Date(Math.min(+new Date(value),+now));
    schedule={...schedule,startAt:new Date(+now-1).toISOString(),endAt:new Date(+now+86400000).toISOString()};
    day=structuredClone(day);if(day?.openedAt)day.openedAt=clamp(day.openedAt);if(day?.sod)day.sod.at=clamp(day.sod.at).toISOString();
    forest=forest.map(row=>({...row,at:clamp(row.at)}));daily=daily.map(row=>({...row,at:clamp(row.at)}));quest=quest.map(row=>({...row,at:clamp(row.at)}));completion=completion.map(row=>({...row,...(row.eodAt?{eodAt:clamp(row.eodAt)}:{})}));
  }
  const start=Date.parse(schedule.startAt),end=Date.parse(schedule.endAt),result={day:day?structuredClone(day):null,forest:[...forest],daily:[...daily],quest:[...quest],completion:completion.map(row=>({...row})),pending:[]};
  const auth=(stage,groupId='*')=>authorizations.find(row=>row.stage===stage&&row.groupId===groupId);
  const time=value=>value?+new Date(value):null;
  const plan=(stage,minute,previous,groupId='*')=>{const row=auth(stage,groupId);if(!row)return null;const at=previous===null?null:untimed?start:Math.max(start+minute*60000,time(row.authorizedAt),previous??start);result.pending.push({stage,groupId,authorizedAt:row.authorizedAt,notBeforeAt:new Date(untimed?start:start+minute*60000),opensAt:at!==null&&at<end?new Date(at):null,deadline:stage==='QUIZ'&&at!==null?new Date(at+15*60000):new Date(end),blocked:at===null?'PREREQUISITE':at>=end?'CLASS_ENDED':null});return at!==null&&at<end?at:null;};
  const opened=day?.state==='OPEN'||day?.state==='CLOSED'?time(day.openedAt):plan('DAY_OPEN',0,undefined);
  if(opened!==null&&result.day&&result.day.state==='APPROVED'){result.day.state='OPEN';result.day.openedAt=new Date(opened);result.day.openedBy=auth('DAY_OPEN')?.actorId;}
  const sod=day?.sod?time(day.sod.at):plan('SOD',35,opened);
  if(sod!==null&&result.day&&!result.day.sod)result.day.sod={id:auth('SOD')._id,at:new Date(sod).toISOString(),by:auth('SOD').actorId,contentVersion:day.contentVersion};
  for(const group of groups){
    const gid=group._id;
    const add=(collection,stage,minute,previous)=>{const existing=result[collection].find(row=>row.groupId===gid&&(collection==='quest'||row.stage===stage));if(existing)return time(existing.at);const at=plan(stage,minute,previous,gid),a=auth(stage,gid);if(at===null)return null;const row={_id:a._id,groupId:gid,stage,packVersion:a.packVersion,actorId:a.actorId,at:new Date(at)};if(stage==='QUIZ'){row.deadline=new Date(at+15*60000);if(+row.deadline>end){result.pending.at(-1).blocked='INSUFFICIENT_QUIZ_TIME';result.pending.at(-1).opensAt=null;return null;}}result[collection].push(row);return at;};
    const f=add('forest','FOREST',145,opened),c=add('forest','CONNECTION',165,f);
    const originals=group.members.flatMap(userId=>['NETWORK','CACHE','CONNECTION'].map(activity=>responses.find(row=>row.userId===userId&&row.activity===activity&&row.originalId)));
    const ready=originals.length>0&&originals.every(row=>row?.originalAt)?Math.max(...originals.map(row=>time(row.originalAt))):null;
    const discussion=add('forest','DISCUSSION',170,c===null||ready===null?null:Math.max(c,ready));
    const first=add('daily','EXAMPLE_1',185,discussion),second=add('daily','EXAMPLE_2',195,first===null?null:first+(untimed?0:10*60000));
    const quiz=add('daily','QUIZ',205,second===null?null:second+(untimed?0:10*60000)),quizEnd=quiz===null?null:quiz+(untimed?0:15*60000);
    add('quest','QUEST',220,quizEnd);
    const record=result.completion.find(row=>row.groupId===gid),eod=record?.eodAt?time(record.eodAt):plan('EOD',230,quizEnd,gid);
    if(eod!==null&&!record?.eodAt){const row=record||{groupId:gid};row.eodAt=new Date(eod);row.eodBy=auth('EOD',gid)?.actorId;if(!record)result.completion.push(row);}
  }
  return result;
}
