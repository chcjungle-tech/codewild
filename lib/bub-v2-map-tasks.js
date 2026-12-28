// UI projection only. This module never grants access or writes a receipt.
export const mapClosingActions=new Set(['check-in','handbook-ack','sod-ack','discovery-select','discovery-question','discovery-start','discovery-submit','forest-submit','practice-review-submit','daily-submit','completion-eod-submit']);
export const forestOriginalTopics=['NETWORK','CACHE','CONNECTION'];
export function nextForestTopic(detail,userId){return forestOriginalTopics.find(activity=>!detail?.forest?.responses?.some(row=>row.userId===userId&&row.activity===activity&&row.originalId))||'NETWORK';}

export function confirmedMapTask(detail,userId,action,body={},result){
 if(!result||!mapClosingActions.has(action))return null;
 const own=rows=>rows?.find(row=>row.userId===userId),learner=detail?.day?.learners?.find(row=>row.userId===userId&&row.contentVersion===detail.day.contentVersion),attempt=own(detail?.discovery?.attempts);
 const done=(step,receipt)=>receipt?{step,receipt:String(receipt)}:null;
 if(action==='check-in')return done(0,learner?.clockAt);
 if(action==='handbook-ack')return done(1,learner?.handbookAckAt);
 if(action==='sod-ack')return learner?.sodReleaseId===body.sodReleaseId?done(2,learner.sodAckAt):null;
 if(action==='discovery-select')return detail?.discovery?.discoverySource!=='PREDEFINED_7'&&attempt?.genreId===body.genreId?done(3,attempt.choiceVersion):null;
 if(action==='discovery-question')return attempt?.scenario?.id===body.questionId&&(!result.choiceVersion||attempt.choiceVersion===result.choiceVersion)?done(3,attempt.questionChosenAt):null;
 if(action==='discovery-start')return !result.deadline||attempt?.deadline===result.deadline?done(4,attempt?.startedAt):null;
 if(action==='discovery-submit')return !result.submissionId||attempt?.submissionId===result.submissionId?done(5,attempt?.submittedAt):null;
 if(action==='forest-submit'){
  const row=detail?.forest?.responses?.find(row=>row.userId===userId&&row.activity===body.activity),receipt=body.kind==='SUPPORTED'?row?.latestRevisionId:row?.originalId;
  return !result.evidenceId||receipt===result.evidenceId?done(7,receipt):null;
 }
 if(action==='practice-review-submit'){
  const reviews=detail?.stages?.records||[],both=['PRACTICE_1','PRACTICE_2'].every(stage=>reviews.some(row=>row.userId===userId&&row.stage===stage&&row.completedAt));
  return both&&reviews.some(row=>row.id===result.completionId&&row.userId===userId)?done(8,result.completionId):null;
 }
 if(action==='daily-submit'){
  const row=own(detail?.daily?.attempts);return !result.submissionId||row?.submissionId===result.submissionId?done(9,row?.submittedAt):null;
 }
 if(action==='completion-eod-submit'){
  const row=own(detail?.completion?.eods);return !result.draftVersion||row?.draftVersion===result.draftVersion?done(10,row?.submittedAt):null;
 }
 return null;
}

export function nextMapCheckpoint(journey,detail,userId,completedStep){
 if(completedStep===7){
  if(!journey.complete[7])return {step:7,topic:nextForestTopic(detail,userId)};
  // Wait at Forest if the group's discussion is not released. Never jump over
  // locked Discussion/Practice to a later browser-access or EOD entry.
  if(journey.discussionComplete&&journey.unlocked[8])return {step:8};
  return {step:7,topic:detail?.forest?.content?.discussionGuide?'DISCUSSION':'NETWORK'};
 }
 if(completedStep===8)return {step:journey.unlocked[9]?9:8};
 const next=journey.unlocked.findIndex((allowed,index)=>index>completedStep&&allowed&&!journey.complete[index]);
 return {step:next<0?completedStep:next};
}
