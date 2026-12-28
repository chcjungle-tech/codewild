// Read-only UI projections. These never grant authority or change service rules.
export function v2StaffInitialLearner(detail, cc) {
  return (detail.enrollments || []).find(row => cc || row.groupId === detail.groups?.[0]?.id)?.userId || "";
}

export function v2CurrentStaffSelection(detail,cc,groupId,learnerId){
  const currentGroup=detail.groups?.some(group=>group.id===groupId)?groupId:detail.groups?.[0]?.id||"";
  const available=(detail.enrollments||[]).filter(row=>cc||row.groupId===currentGroup);
  return {groupId:currentGroup,learnerId:available.some(row=>row.userId===learnerId)?learnerId:available[0]?.userId||""};
}

export function scopeV2StaffDetail(detail, groupId, userId) {
  if (!groupId && !userId) return detail;
  const groups = (detail.groups || []).filter(row => !groupId || row.id === groupId);
  const groupIds = new Set(groups.map(row => row.id));
  const enrolled = (detail.enrollments || []).filter(row => groupIds.has(row.groupId) && (!userId || row.userId === userId));
  const users = new Set(enrolled.map(row => row.userId));
  const byUser = rows => (rows || []).filter(row => users.has(row.userId));
  const byGroup = rows => (rows || []).filter(row => groupIds.has(row.id || row.groupId));
  return { ...detail, groups, enrollments: enrolled,
    stages: detail.stages && {...detail.stages,records:byUser(detail.stages.records),discussionReady:(detail.stages.discussionReady||[]).filter(id=>users.has(id))},
    day: detail.day && { ...detail.day, learners: byUser(detail.day.learners), inductionIssues: byUser(detail.day.inductionIssues) },
    discovery: detail.discovery && { ...detail.discovery, attempts: byUser(detail.discovery.attempts), support: byUser(detail.discovery.support) },
    forest: detail.forest && { ...detail.forest, groups: byGroup(detail.forest.groups), responses: byUser(detail.forest.responses), evidence: byUser(detail.forest.evidence), discoveries: byUser(detail.forest.discoveries) },
    daily: detail.daily && { ...detail.daily, demonstrations:byGroup(detail.daily.demonstrations),groups: byGroup(detail.daily.groups), attempts: byUser(detail.daily.attempts), sessions: byUser(detail.daily.sessions) },
    quest: detail.quest && { ...detail.quest, groups: byGroup(detail.quest.groups), entries: (detail.quest.entries || []).filter(row => groupIds.has(row.groupId)), publicQuestions: (detail.quest.publicQuestions || []).filter(row => groupIds.has(row.groupId)) },
    completion: detail.completion && { ...detail.completion, groups: byGroup(detail.completion.groups), eods: byUser(detail.completion.eods), notes: byUser(detail.completion.notes), assessments: byUser(detail.completion.assessments), assessmentHistory: byUser(detail.completion.assessmentHistory), optional: byUser(detail.completion.optional) },
  };
}

export function v2StaffReadiness(detail) {
  return [
    { id: "base", title: "Day 1 basics", state: detail.day?.state || "UNCONFIGURED", issues: detail.day?.issues || [], note: "Schedule, handbook, SOD and discovery source" },
    { id: "forest", title: "Knowledge Forest", state: detail.forest?.state || "UNCONFIGURED", issues: detail.forest?.issues || [], note: "Network, Cache and the connection activity" },
    { id: "daily", title: "Worked examples and Daily Five", state: detail.daily?.state || "UNCONFIGURED", issues: detail.daily?.issues || [], note: "Two examples, five questions and private keys" },
    { id: "policy", title: "Rubric and rewards", state: detail.completion?.policyState || "UNCONFIGURED", issues: detail.completion?.policyIssues || [], note: "Required for marks and payouts, not induction" },
  ];
}
