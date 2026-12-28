// UI projection only: every completion needs a persisted server receipt.
export function v2StageState(stages,userId){
 const records=(stages?.records||[]).filter(row=>row.userId===userId&&row.id&&row.completedAt);
 const discussion=records.find(row=>row.stage==='DISCUSSION');
 const reviews=['PRACTICE_1','PRACTICE_2'].map(stage=>records.find(row=>row.stage===stage));
 return {discussion,reviews,practice:reviews.every(Boolean)};
}
