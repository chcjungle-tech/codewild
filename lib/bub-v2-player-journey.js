import {v2StageState} from './bub-v2-stage-state.js';
// Presentation state derived exclusively from the authorised V2 snapshot.
export const playerStops = [
  ["checkin","Arrival pad","Check-in","MapPin",12,78],
  ["handbook","Your field handbook","Handbook","BookOpen",27,64],
  ["sod","A message from base","SOD","Radio",17,43],
  ["routes","Choose your research route","Your route","Compass",34,25],
  ["mission","Ready for take-off?","Mission","Flag",49,42],
  ["discovery","Independent discovery","Discovery","Search",44,66],
  ["break","The rest clearing","Break","Coffee",62,80],
  ["forest","Knowledge Forest","Forest","Trees",78,63],
  ["examples","See the thinking","Practice","Lightbulb",69,40],
  ["daily","Your Daily Five","Daily Five","ListChecks",83,23],
  ["eod","Back to base camp","EOD","Tent",91,10],
].map(([id,title,short,icon,x,y])=>({id,title,short,icon,x,y}));

export function playerJourney(detail,userId) {
  const day=detail?.day||{}, discovery=detail?.discovery||{};
  const learner=day.learners?.find(row=>row.userId===userId&&row.contentVersion===day.contentVersion);
  const attempt=discovery.attempts?.find(row=>row.userId===userId);
  const groupId=detail?.enrollments?.find(row=>row.userId===userId)?.groupId;
  const group=detail?.groups?.find(row=>row.id===groupId||!groupId&&row.members.includes(userId));
  const own=asset=>detail?.accounts?.find(row=>row.asset===asset&&row.subjectType==="LEARNER"&&row.subjectId===userId);
  const credits=detail?.accounts?.find(row=>row.asset==="QUESTION_CREDITS"&&row.subjectType==="GROUP"&&row.subjectId===group?.id);
  const predefined=discovery.discoverySource==="PREDEFINED_7";
  const questionReady=Boolean(attempt&&(!predefined||attempt.questionChosenAt));
  const finished=Boolean(attempt?.submittedAt||attempt?.state==="EXPIRED");
  const forestReady=Boolean((detail?.forest?.timing?.canParticipate||detail?.forest?.content)&&detail.forest.releases?.some(row=>row.groupId===group?.id&&row.stage==="FOREST"));
  const eod=detail?.completion?.eods?.find(row=>row.userId===userId);
  const dailyAttempt=detail?.daily?.attempts?.find(row=>row.userId===userId);
  // Browser pairing can be requested in advance. It is not a quiz release.
  const unlocked=[true,!!learner?.clockAt,!!learner?.handbookAckAt,!!learner?.sodAckAt,questionReady,!!attempt?.startedAt,finished,forestReady,!!detail?.daily?.examples?.length,!!detail?.daily?.quiz,!!detail?.completion?.canEod||!!eod];
  const forestOriginals=["NETWORK","CACHE","CONNECTION"].every(activity=>detail?.forest?.responses?.some(row=>row.userId===userId&&row.activity===activity&&row.originalId));
  const stages=v2StageState(detail?.stages,userId);
  const complete=[!!learner?.clockAt,!!learner?.handbookAckAt,!!learner?.sodAckAt,questionReady,!!attempt?.startedAt,!!attempt?.submittedAt,!!detail?.forest?.timing?.canParticipate,forestOriginals,stages.practice,!!detail?.daily?.attempts?.find(row=>row.userId===userId)?.submittedAt,!!eod?.submittedAt];
  let active=!learner?.clockAt?0:!learner?.handbookAckAt?1:!learner?.sodAckAt?2:!questionReady?3:!attempt?.startedAt?4:!finished?5:6;
  // Later released activities can remain accessible with a missing baseline;
  // releases do not imply that any earlier evidence has been completed.
  if(finished){
    if(forestReady)active=7;
    if(forestOriginals&&stages.discussion&&unlocked[8])active=8;
    if(forestOriginals&&stages.discussion&&stages.practice&&unlocked[9])active=9;
    // A release makes a later activity available; it is not learner progress.
    // Resume actual started/submitted work, otherwise stay at Forest/discussion.
    if(dailyAttempt?.startedAt)active=9;
    if(dailyAttempt?.submittedAt&&unlocked[10]||eod)active=10;
  }
  const activeTopic=active===7&&forestOriginals&&!stages.discussion&&detail?.forest?.content?.discussionGuide?'DISCUSSION':undefined;
  return {discussionComplete:Boolean(stages.discussion),learner,attempt,group,predefined,questionReady,active,activeTopic,unlocked,complete,energy:own("ENERGY"),credits,seeds:own("SEEDS"),trophies:own("TROPHIES")};
}
