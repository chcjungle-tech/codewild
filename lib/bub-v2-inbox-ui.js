export function v2InboxDestination(role,target={}){
 const area=target.area||'stages',cc=role==='CENTRE_COMMAND';
 if(role==='GAMER')return {...target,step:target.step??({induction:1,discovery:5,forest:7,stages:7,daily:9,eod:10,demonstrations:8}[area])};
 if(area.startsWith('content-'))return {...target,section:cc?'content':'releases',tab:area.slice(8)==='base'?'base':area.slice(8)};
 if(area==='releases')return {...target,section:cc?'overview':'releases',tab:target.releaseTab||'day'};
 if(area==='demonstrations')return {...target,section:cc?'reviews':'demonstrations',tab:cc?'daily':undefined};
 if(area==='rewards')return {...target,section:cc?'rewards':'close',tab:cc?(target.rewardTab||'history'):undefined};
 if(area==='questions')return {...target,section:cc?'reviews':'questions',tab:cc?'questions':undefined};
 if(area==='groups')return {...target,section:cc?'groups':'learners',tab:cc?undefined:'induction'};
 return {...target,section:cc?'reviews':area==='eod'?'close':'learners',tab:area==='access'?'access':area};
}
export function v2InboxIndicators(inbox,role){
 const result={sections:{},tabs:{},groups:{},users:{}};
 for(const row of inbox?.messages||[]){if(row.readAt)continue;const target=v2InboxDestination(role,row.target);
  for(const [name,key]of [['sections',target.section],['tabs',`${target.section}:${target.tab}`],['groups',target.groupId],['users',target.userId]])if(key)result[name][key]=(result[name][key]||0)+1;
 }
 return result;
}
export function v2CheckpointUnread(inbox,step,topic){
 return (inbox?.messages||[]).some(row=>!row.readAt&&row.target?.step===step&&(step!==7||Boolean(row.target.topic==='DISCUSSION')===Boolean(topic==='DISCUSSION')));
}
