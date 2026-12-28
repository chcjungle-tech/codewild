// Player-safe team view. Never return peer answers, reviews, rewards or ledger rows.
export function teamCampCheckpoint({learner,discovery,originals=0,daily,eod}){
 if(eod?.submittedAt)return 'Day 1 finished';
 if(daily?.submittedAt)return 'Daily Five submitted';
 if(daily?.startedAt)return 'Daily Five';
 if(originals===3)return 'Discussion ready';
 if(originals>0)return `Forest · ${originals}/3 originals`;
 if(discovery?.submittedAt)return 'Discovery submitted';
 if(discovery?.startedAt)return 'Discovery';
 if(discovery?.missionAckAt)return 'Ready for Discovery';
 if(discovery?.questionChosenAt)return 'Mission';
 if(discovery)return 'Choose a question';
 if(learner?.sodAckAt)return 'Choose a genre';
 if(learner?.handbookAckAt)return 'SOD';
 if(learner?.clockAt)return 'Handbook';
 return 'Not checked in';
}

export async function bubV2TeamCamp(db,{scope,group,people,accounts,userId}){
 if(!group?.members.includes(userId))return null;
 const enrolled=await db.BubV2Enrollment.find({...scope,groupId:group._id,userId:{$in:group.members}}).select('userId').lean();
 if(!enrolled.some(row=>row.userId===userId))return null;
 const ids=enrolled.map(row=>row.userId),filter={...scope,userId:{$in:ids}};
 const [energy,learners,discoveries,responses,daily,eods]=await Promise.all([
  db.BubV2Account.find({...scope,asset:'ENERGY',subjectType:'LEARNER',subjectId:{$in:ids}}).select('subjectId balance').lean(),
  db.BubV2LearnerDay.find(filter).select('userId clockAt handbookAckAt sodAckAt').lean(),
  db.BubV2DiscoveryAttempt.find(filter).select('userId questionChosenAt missionAckAt startedAt submittedAt').lean(),
  db.BubV2ForestResponse.find({...filter,originalId:{$exists:true},activity:{$in:['NETWORK','CACHE','CONNECTION']}}).select('userId activity').lean(),
  db.BubV2DailyAttempt.find(filter).select('userId startedAt submittedAt').lean(),
  db.BubV2Eod.find(filter).select('userId submittedAt').lean(),
 ]);
 const ownCredits=accounts.find(row=>row.asset==='QUESTION_CREDITS'&&row.subjectType==='GROUP'&&row.subjectId===group._id);
 return {groupId:group._id,name:group.name,commanderName:people.find(row=>row._id===group.commanderId)?.name||'Not assigned',
  credits:ownCredits?{balance:ownCredits.balance,correctionDebt:ownCredits.correctionDebt||0}:null,
  members:group.members.filter(id=>ids.includes(id)).map(id=>({id,name:people.find(row=>row._id===id)?.name||'Explorer',
   energy:energy.find(row=>row.subjectId===id)?.balance??null,
   checkpoint:teamCampCheckpoint({learner:learners.find(row=>row.userId===id),discovery:discoveries.find(row=>row.userId===id),
    originals:new Set(responses.filter(row=>row.userId===id).map(row=>row.activity)).size,daily:daily.find(row=>row.userId===id),eod:eods.find(row=>row.userId===id)})}))};
}
