export function v2RosterProblems(groups, learners, commanders) {
  const problems=[], members=[];
  if(!Array.isArray(groups)||!groups.length)return ["At least one group is required."];
  for(const group of groups){
    if(!Array.isArray(group.members)||group.members.length<1||group.members.length>5)problems.push(`${group.name}: keep 1–5 players in the group.`);
    if(!commanders.some(person=>person.id===group.commanderId))problems.push(`${group.name}: choose an active MC with report and game access.`);
    members.push(...(group.members||[]));
  }
  if(members.length!==learners.length||new Set(members).size!==members.length||!learners.every(person=>members.includes(person.id)))problems.push("Every session player must belong to exactly one group.");
  return problems;
}

export function moveOrSwapV2Player(groups,userId,targetId,swapId=null){
  const source=groups.find(group=>group.members.includes(userId)),target=groups.find(group=>group.id===targetId);
  if(!source||!target||source.id===target.id)return groups;
  if(swapId ? !target.members.includes(swapId) : target.members.length>=5||source.members.length<=1)return groups;
  return groups.map(group=>group.id===source.id?{...group,members:[...group.members.filter(id=>id!==userId),...(swapId?[swapId]:[])]}:
    group.id===target.id?{...group,members:[...group.members.filter(id=>id!==swapId),userId]}:group);
}

export const sameV2Roster=(left,right)=>JSON.stringify(left.map(group=>({id:group.id,name:group.name,commanderId:group.commanderId,members:[...group.members].sort()})).sort((a,b)=>a.id.localeCompare(b.id)))===JSON.stringify(right.map(group=>({id:group.id,name:group.name,commanderId:group.commanderId,members:[...group.members].sort()})).sort((a,b)=>a.id.localeCompare(b.id)));

// Review net changes against the saved roster, including both sides of a swap.
export function v2RosterChanges(before,after){
  const previous=new Map(before.flatMap(group=>group.members.map(id=>[id,group.id]))),changes=[];
  for(const group of after){
    for(const userId of group.members){const fromGroupId=previous.get(userId);if(fromGroupId&&fromGroupId!==group.id)changes.push({id:`player:${userId}`,kind:"PLAYER",userId,fromGroupId,toGroupId:group.id});}
    const old=before.find(row=>row.id===group.id);if(old&&old.commanderId!==group.commanderId)changes.push({id:`mc:${group.id}`,kind:"MC",groupId:group.id,fromCommanderId:old.commanderId,toCommanderId:group.commanderId});
  }
  return changes;
}
