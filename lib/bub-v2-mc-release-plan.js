// Release-only plan from a server-authorized MC snapshot. No grades, evidence,
// acknowledgements, device grants or rewards are ever manufactured here.
export function dueV2McReleases(detail){
  if(detail?.day?.state!=='OPEN')return [];
  const actions=[];
  for(const group of detail.forest?.groups||[])for(const stage of ['FOREST','CONNECTION','DISCUSSION'])if(group.canRelease?.[stage])actions.push({action:'forest-release',body:{groupId:group.id,stage,packVersion:detail.forest.packVersion}});
  for(const group of detail.daily?.groups||[])for(const stage of ['EXAMPLE_1','EXAMPLE_2','QUIZ'])if(group.canRelease?.[stage])actions.push({action:'daily-release',body:{groupId:group.id,stage,packVersion:detail.daily.packVersion}});
  for(const group of detail.quest?.groups||[])if(group.canRelease)actions.push({action:'quest-release',body:{groupId:group.id}});
  for(const group of detail.completion?.groups||[])if(group.canReleaseEod)actions.push({action:'completion-eod-release',body:{groupId:group.id}});
  return actions;
}
