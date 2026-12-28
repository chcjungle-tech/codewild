import {createHash} from 'node:crypto';
import {models} from './db.js';
import {cohortOf} from './access-scope.js';
import {BUB_V2_PROGRAMME,v2Require as need} from './bub-v2-policy.js';
import {v2ExactKeys,v2Text} from './bub-v2-content-rules.js';

const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const stageNames={NETWORK:'Network',CACHE:'Cache',CONNECTION:'Connect the Dots'};
const targets={checkin:{area:'induction',step:0},handbook:{area:'induction',step:1},sod:{area:'induction',step:2},discovery:{area:'discovery',step:5},forest:{area:'forest',step:7},discussion:{area:'stages',step:7,topic:'DISCUSSION'},practice:{area:'stages',step:8},daily:{area:'daily',step:9},eod:{area:'eod',step:10},access:{area:'access',popup:'access'}};

// The committed V2 audit/evidence records are the durable delivery source.
// Project metadata only; draft answers, private assessments and unreleased content
// never enter a message. Read receipts are the only additional writes.
export async function bubV2InboxSnapshot(db,user,detail,now=new Date()){
 const runId=detail.programme.id,scope={cohortId:cohortOf(user),runId,programmeId:BUB_V2_PROGRAMME,programmeVersion:2};
 const player=user.role==='GAMER',cc=user.role==='CENTRE_COMMAND',mc=user.role==='MISSION_COMMANDER';
 const ids=detail.enrollments.map(row=>row.userId),groupIds=detail.groups.map(row=>row.id),byUser={...scope,userId:{$in:ids}},byGroup={...scope,groupId:{$in:groupIds}};
 const read=(model,query,fields)=>db[model].find(query).select(fields).lean();
 const [dayEvents,attempts,discoveryReviews,forest,stages,dailyAttempts,dailyReviews,dailyEvents,questEvents,eods,approvals,teaching,roster,labels,assessments,optional,completionGroups,retained,financial,mastery,legacyTeaching]=await Promise.all([
  read('BubV2DayEvent',{...scope,$or:[{userId:{$in:ids}},{action:{$in:['content-approve','day-open','sod-release']}}]},'_id action actorId userId contentVersion at'),
  read('BubV2DiscoveryAttempt',byUser,'_id userId submittedAt submissionId questionChosenAt startedAt'),
  read('BubV2DiscoveryReview',byUser,'_id userId actorId verdict reason at submissionId revision'),
  read('BubV2ForestEvidence',{...byUser,kind:{$in:['ORIGINAL','SUPPORTED','FEEDBACK']}},'_id userId actorId activity kind at'),
  read('BubV2StageProgress',byUser,'_id userId actorId stage completedAt exampleId'),
  read('BubV2DailyAttempt',byUser,'_id userId submittedAt submissionId'),
  read('BubV2DailyReview',byUser,'_id userId actorId kind at submissionId'),
  read('BubV2DailyEvent',{...byUser,action:{$in:['daily-session-request','daily-session-approve','daily-session-revoke']}},'_id userId actorId action at receipt'),
  read('BubV2QuestEvent',{...byUser,action:{$in:['quest-submit','quest-reply','quest-judge','quest-correct']}},'_id userId actorId action at receipt'),
  read('BubV2Eod',byUser,'_id userId submittedAt'),
  player?[]:Promise.all([
   read('BubV2ForestEvent',{...scope,action:'forest-content-approve'},'_id actorId at packVersion'),
   read('BubV2DailyEvent',{...scope,action:'daily-content-approve'},'_id actorId at receipt.packVersion'),
   read('BubV2CompletionEvent',{...scope,action:'completion-policy-approve'},'_id actorId at'),
  ]),
  read('BubV2TeachingEvent',{...scope,action:{$in:['daily-teaching-publish','daily-teaching-share']}},'_id actorId at receipt.groupIds snapshot.exampleId'),
  read('BubV2RosterEvent',{...scope,kind:'UPDATED'},'_id actorId at before after'),
  read('BubV2GroupLabelEvent',byGroup,'_id groupId actorId at'),
  !cc?[]:read('BubV2Assessment',{...byUser,state:'APPROVED'},'_id userId approvedAt approvedBy assessmentVersion'),
  read('BubV2ExplorationEvidence',byUser,'_id userId itemId at'),
  read('BubV2CompletionGroup',byGroup,'_id groupId eodAt'),
  read('BubV2Enrollment',byUser,'userId retainedAccess.eodAt'),
  read('BubV2Ledger',{...scope,accountId:{$in:detail.accounts.map(row=>row.id)},kind:{$in:['REWARD','REWARD_REVERSAL','GOOD_AWARD','CREDIT_CORRECTION','STAKE']}},'_id accountId actorId kind asset amount createdAt'),
  cc?read('BubV2Mastery',byUser,'_id userId actorId itemId revision mastered at'):[],
  read('BubV2DemoEvent',{...byGroup,action:{$in:['daily-demo-share','daily-demo-finish']}},'_id actorId at groupId snapshot.exampleId'),
 ]);
 const sameGroup=(a,b)=>b&&a.name===b.name&&a.commanderId===b.commanderId&&JSON.stringify([...(a.members||[])].sort())===JSON.stringify([...(b.members||[])].sort());
 const messages=new Map(),people=new Map((detail.people||[]).map(row=>[row.id,row.name])),enrollment=id=>detail.enrollments.find(row=>row.userId===id);
 const groupFor=id=>enrollment(id)?.groupId,person=id=>id===user._id?'You':people.get(id)||'Learner';
 function add(source,key,{at,actorId,userId,groupId,title,body,status='Update',needsAction=false,target,staffOnly=false}){
  if(!at||!Number.isFinite(+new Date(at))||new Date(at)>now||player&&staffOnly)return;
  if(userId&&!ids.includes(userId)||groupId&&!groupIds.includes(groupId))return;
  const id=hash([runId,source,key]);if(messages.has(id))return;
  messages.set(id,{id,at:new Date(at).toISOString(),actorId:actorId||null,userId,groupId,title,body,status,needsAction:Boolean(needsAction),target:{...target,...(userId?{userId}:{}),...(groupId?{groupId}:{})}});
 }
 function learner(source,row,event){add(source,row._id,{...event,at:event.at||row.at,actorId:event.actorId||row.actorId||row.userId,userId:row.userId,groupId:groupFor(row.userId),body:event.body||`${person(row.userId)} · ${event.title}. Open the activity to view the saved record.`});}
 for(const row of dayEvents){
  const kind={'check-in':['Check-in completed','checkin'],'handbook-ack':['Handbook acknowledged','handbook'],'sod-ack':['SOD acknowledged','sod']}[row.action];
  if(kind)learner('day',row,{title:kind[0],status:'Completed',target:targets[kind[1]]});
  if(row.action==='content-approve')add('day-approval',row.contentVersion,{...row,title:'Day 1 content approved',body:'CC approved this Day 1 revision. MC can review the saved content and schedule its release.',status:'Approved',staffOnly:true,needsAction:mc&&(detail.day.canOpen||detail.advanceRelease?.canAuthorize)&&detail.day.state==='APPROVED'&&!detail.advanceRelease?.authorizations?.some(item=>item.stage==='DAY_OPEN'),target:{area:'content-base'}});
  if(['induction-issue-open','induction-issue-resolve'].includes(row.action))learner('induction-support',row,{title:row.action.endsWith('resolve')?'Induction support resolved':'Induction support requested',status:row.action.endsWith('resolve')?'Resolved':'Support requested',target:targets.handbook});
 }
 for(const row of attempts){if(row.questionChosenAt)learner('route-confirmed',row,{at:row.questionChosenAt,title:'Research route confirmed',status:'Confirmed',target:{area:'discovery',step:3}});if(row.startedAt)learner('mission-started',row,{at:row.startedAt,title:'Discovery mission started',status:'Started',target:{area:'discovery',step:4}});}
 for(const row of attempts)if(row.submittedAt)learner('discovery-submitted',row,{at:row.submittedAt,title:'Discovery submitted',status:'Submitted',needsAction:cc&&detail.discovery?.canReview&&!discoveryReviews.some(review=>review.userId===row.userId&&review.submissionId===row.submissionId),target:targets.discovery});
 for(const row of discoveryReviews){const clarification=['INACCESSIBLE','NEEDS_CLARIFICATION'].includes(row.verdict),latest=discoveryReviews.filter(item=>item.userId===row.userId).every(item=>item.revision<=row.revision);
  learner('discovery-review',row,{title:clarification?'Discovery needs attention':'Discovery evidence reviewed',status:clarification?'Needs attention':'Reviewed',body:clarification?(cc?`${person(row.userId)} · ${row.reason}`:'CC flagged the conversation evidence for attention. Open Discovery to check its status and contact CC for clarification.'):undefined,needsAction:player&&clarification&&latest,target:targets.discovery});}
 for(const row of forest)learner('forest-evidence',row,{title:`${stageNames[row.activity]||'Forest'} ${row.kind==='FEEDBACK'?'feedback received':row.kind==='SUPPORTED'?'revision submitted':'original submitted'}`,status:row.kind==='FEEDBACK'?'Feedback':'Submitted',target:{...targets.forest,topic:row.activity}});
 for(const row of stages)learner('stage-completion',row,{at:row.completedAt,title:row.stage==='DISCUSSION'?'Discussion confirmed':`Practice example ${row.stage.slice(-1)} takeaway submitted`,status:row.stage==='DISCUSSION'?'Approved':'Submitted',target:row.stage==='DISCUSSION'?targets.discussion:targets.practice});
 for(const userId of ids){
  const originals=forest.filter(row=>row.userId===userId&&row.kind==='ORIGINAL');
  if(['NETWORK','CACHE','CONNECTION'].every(activity=>originals.some(row=>row.activity===activity))){const last=originals.sort((a,b)=>+new Date(b.at)-+new Date(a.at))[0];learner('forest-completed',{...last,_id:userId},{title:'Forest research originals completed',status:'Completed',body:'All three independent originals are saved. Discussion participation is confirmed separately by MC.',target:targets.forest});}
  const own=stages.filter(row=>row.userId===userId&&row.stage.startsWith('PRACTICE_'));if(own.length===2){const last=own.sort((a,b)=>+new Date(b.completedAt)-+new Date(a.completedAt))[0];learner('practice-completed',{...last,_id:userId},{at:last.completedAt,title:'Practice completed',status:'Completed',target:targets.practice});}
  if(mc&&detail.stages?.discussionReady?.includes(userId)){const originals=forest.filter(row=>row.userId===userId&&row.kind==='ORIGINAL'),last=originals.sort((a,b)=>+new Date(b.at)-+new Date(a.at))[0];if(last)learner('discussion-ready',{...last,_id:userId},{title:'Discussion participation ready to confirm',status:stages.some(row=>row.userId===userId&&row.stage==='DISCUSSION')?'Confirmed':'Needs confirmation',needsAction:!stages.some(row=>row.userId===userId&&row.stage==='DISCUSSION'),target:targets.discussion});}}
 for(const row of dailyAttempts)if(row.submittedAt)learner('daily-submitted',row,{at:row.submittedAt,title:'Daily Five submitted',status:'Submitted',target:targets.daily});
 for(const row of dailyReviews)learner('daily-review',row,{title:row.kind==='EXPIRY'?'Daily Five expiry reviewed':'Daily Five reviewed',status:'Reviewed',target:targets.daily});
 for(const row of dailyEvents){const requested=row.action==='daily-session-request';learner('browser-access',row,{title:requested?'Browser answer access requested':row.action.endsWith('approve')?'Browser answer access approved':'Browser answer access revoked',status:requested?'Pending approval':row.action.endsWith('approve')?'Approved':'Revoked',needsAction:mc&&detail.daily?.canGrant&&requested&&detail.daily?.sessions?.some(item=>item.userId===row.userId&&item.state==='REQUESTED'),target:targets.access});}
 for(const row of questEvents){const submitted=row.action==='quest-submit',reply=row.action==='quest-reply';learner('question-quest',row,{title:submitted?'Question sent':reply?'A reply is available':'Question judgment updated',status:submitted?'Submitted':reply?'Reply':'Reviewed',needsAction:mc&&detail.quest?.canJudge&&submitted&&detail.quest?.entries?.some(item=>item.id===row.receipt?.entryId&&item.state==='PENDING'),target:{area:'questions',popup:'help'}});}
 for(const row of eods)if(row.submittedAt)learner('eod-submitted',row,{at:row.submittedAt,title:'EOD submitted',status:'Submitted',target:targets.eod});
 for(const row of optional)learner('exploration-submitted',row,{title:'Optional exploration evidence submitted',status:'Submitted',target:{...targets.forest,topic:'EXPLORE'}});
 for(const row of assessments)learner('private-assessment',row,{at:row.approvedAt,actorId:row.approvedBy,title:'Private baseline assessment approved',status:'Approved',staffOnly:true,target:{area:'assessment'}});
 if(!player)for(const [index,rows]of approvals.entries())for(const row of rows.sort((a,b)=>+a.at-+b.at))add('pack-approved',`${index}:${row.packVersion??row.receipt?.packVersion??row._id}`,{...row,title:['Forest content approved','Daily Five content approved','Reward rules approved'][index],body:'CC approved the saved content. Open the related section to review it.',staffOnly:true,status:'Approved',target:{area:['content-forest','content-daily','rewards'][index]}});
 // Scheduled activity mail follows the same personal visibility as the task UI.
 const visibleReleases=[];
 if(player){const groupId=detail.enrollments[0]?.groupId;
  if(detail.day.handbook)visibleReleases.push({key:'day',at:detail.day.openedAt||detail.day.schedule?.startAt,groupId,title:'Day 1 is open',target:targets.checkin});
  if(detail.day.sod)visibleReleases.push({key:'sod',at:detail.day.sod.at||detail.day.sod.releasedAt,groupId,title:'SOD is available',target:targets.sod});
  for(const row of detail.forest?.releases||[]){const allowed=row.stage==='FOREST'?!!detail.forest.content:row.stage==='CONNECTION'?!!detail.forest.content?.connectionPrompt:!!detail.forest.content?.discussionGuide;if(allowed)visibleReleases.push({key:`forest:${row.stage}`,at:row.at,groupId,title:`${{FOREST:'Knowledge Forest',CONNECTION:'Connect the Dots',DISCUSSION:'Discussion'}[row.stage]} is available`,target:row.stage==='DISCUSSION'?targets.discussion:{...targets.forest,topic:row.stage==='CONNECTION'?'CONNECTION':'NETWORK'}});}
  for(const row of detail.daily.examples||[])visibleReleases.push({key:`example:${row.id}`,at:row.releasedAt,groupId,title:'A worked example is available',target:{...targets.practice,exampleId:row.id}});
  if(detail.daily.quiz)visibleReleases.push({key:'daily-five',at:detail.daily.quiz.releasedAt,groupId,title:'Daily Five is available',target:targets.daily});
  const eodAt=completionGroups.find(row=>row.groupId===groupId)?.eodAt||retained.find(row=>row.userId===user._id)?.retainedAccess?.eodAt;
  if(eodAt&&(detail.completion?.canEod||now>=new Date(eodAt)&&(!detail.daily.quiz?.deadline||now>=new Date(detail.daily.quiz.deadline))))visibleReleases.push({key:'eod',at:eodAt,groupId,title:'EOD released',target:targets.eod});
 }else{
  for(const row of detail.advanceRelease?.authorizations||[])visibleReleases.push({key:`scheduled:${row.stage}`,at:row.authorizedAt,groupId:row.groupId==='*'?undefined:row.groupId,title:`${row.stage.replaceAll('_',' ')} release scheduled`,status:'Scheduled',target:{area:'releases'}});
  for(const [prefix,groups]of [['forest',detail.forest.groups],['daily',detail.daily.groups]])for(const group of groups||[])for(const row of group.releases||[])visibleReleases.push({key:`${prefix}:${row.stage}`,at:row.at,groupId:group.id,title:`${row.stage.replaceAll('_',' ')} released`,target:{area:'releases',releaseTab:prefix==='forest'?'forest':'daily'}});
 }
 for(const row of visibleReleases)add('release',`${row.groupId||'*'}:${row.key}`,{...row,body:`${detail.groups.find(group=>group.id===row.groupId)?.name||detail.programme.name} · ${row.title}. Scheduled requirements still apply.`,status:row.status||'Released'});
 for(const row of teaching){const groups=row.receipt?.groupIds?.filter(id=>groupIds.includes(id))||[];if(!groups.length)continue;
  if(player&&!detail.daily.examples?.some(item=>item.id===row.snapshot?.exampleId))continue;
  add('teaching-published',row._id,{...row,title:'MC demonstration published',body:'The published worked example is ready to read in See the thinking.',status:'Published',target:{area:'demonstrations',step:8,exampleId:row.snapshot?.exampleId,groupId:player?groupIds[0]:groups[0]}});}
 for(const row of legacyTeaching){if(player&&!detail.daily.examples.some(item=>item.id===row.snapshot?.exampleId))continue;add('legacy-demo-published',row._id,{...row,title:'MC demonstration published',body:'A saved worked example has been shared. Open See the thinking to read it.',status:'Published',target:{area:'demonstrations',step:8,exampleId:row.snapshot?.exampleId}});}
 for(const row of mastery)learner('mastery-review',row,{title:'Evidence mastery review recorded',status:'Reviewed',staffOnly:true,target:{area:'rewards',rewardTab:'mastery'}});
 for(const row of roster){const changed=(row.after||[]).filter(group=>!sameGroup(group,(row.before||[]).find(old=>old.id===group.id)));
  if(player&&!changed.some(group=>group.members?.includes(user._id))||!cc&&!player&&!changed.some(group=>groupIds.includes(group.id)))continue;
  for(const group of changed.filter(group=>groupIds.includes(group.id)&&(!player||group.members?.includes(user._id))))add('team-update',`${row._id}:${group.id}`,{...row,groupId:group.id,title:'Team setup updated',body:`${detail.groups.find(item=>item.id===group.id)?.name||'Your team'} · Team members or MC assignments changed. Saved player progress and balances are preserved.`,status:'Updated',target:{area:'groups',popup:player?'team':undefined}});}
 for(const row of labels)add('team-label',row._id,{...row,title:'Team name updated',body:'Your team label has changed. Open team details to view the current name.',target:{area:'groups',popup:player?'team':undefined}});
 for(const row of financial.map(row=>({...row,id:row._id})))if(['REWARD','REWARD_REVERSAL','GOOD_AWARD','CREDIT_CORRECTION','STAKE'].includes(row.kind)){
  const account=detail.accounts.find(item=>item.id===row.accountId);if(!account)continue;
  add('balance-event',row.id,{at:row.createdAt,actorId:row.actorId,userId:account.subjectType==='LEARNER'?account.subjectId:undefined,groupId:account.subjectType==='GROUP'?account.subjectId:groupFor(account.subjectId),title:row.kind==='REWARD'?'Approved reward received':row.kind==='REWARD_REVERSAL'?'Reward adjustment recorded':'Group credits updated',body:`${row.asset.replaceAll('_',' ')}: ${row.amount>=0?'+':''}${row.amount}. Open the saved account history for details.`,status:'Recorded',target:{area:row.asset==='QUESTION_CREDITS'?'questions':'rewards',popup:player?'balances':undefined}});
 }
 const values=[...messages.values()].sort((a,b)=>b.at.localeCompare(a.at)||b.id.localeCompare(a.id));
 const actorIds=[...new Set(values.map(row=>row.actorId).filter(Boolean))];
 const [actors,reads]=await Promise.all([actorIds.length?models.User.find({_id:{$in:actorIds},cohortId:scope.cohortId}).select('_id name').lean():[],db.BubV2InboxRead.find({...scope,userId:user._id,messageId:{$in:values.map(row=>row.id)}}).select('messageId readAt').lean()]);
 const names=new Map(actors.map(row=>[row._id,row.name])),readAt=new Map(reads.map(row=>[row.messageId,row.readAt]));
 return {scope:'CURRENT_SESSION',messages:values.map(row=>({...row,sender:row.actorId?names.get(row.actorId)||'VOW team':'VOW',readAt:readAt.get(row.id)||null})),unread:values.filter(row=>!readAt.has(row.id)).length};
}

export async function markV2InboxRead(db,user,body,inbox,now){
 v2ExactKeys(body,['runId','ids','all','contentVersion']);v2Text(body.runId,'Session',100,1);
 need(body.all===true||Array.isArray(body.ids)&&body.ids.length>0&&body.ids.length<=200&&body.ids.every(id=>typeof id==='string'&&/^[a-f0-9]{64}$/.test(id)),'Choose messages to mark as read.');
 const visible=new Set(inbox.messages.map(row=>row.id)),ids=body.all===true?[...visible]:[...new Set(body.ids)];
 need(ids.every(id=>visible.has(id)),'This message is outside your current inbox.',404);
 await db.BubV2InboxRead.init();
 const scope={cohortId:cohortOf(user),runId:body.runId,programmeId:BUB_V2_PROGRAMME,programmeVersion:2,userId:user._id};
 if(ids.length)try{await db.BubV2InboxRead.bulkWrite(ids.map(messageId=>({updateOne:{filter:{...scope,messageId},update:{$setOnInsert:{...scope,_id:hash([body.runId,user._id,messageId]),messageId,readAt:now}},upsert:true}})),{ordered:false});}catch(error){
  if(error.code!==11000||await db.BubV2InboxRead.countDocuments({...scope,messageId:{$in:ids}})!==ids.length)throw error;
 }
 return {success:true,read:ids.length,readAt:now.toISOString()};
}
