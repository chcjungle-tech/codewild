export const BUB_V2_TIMELINE = [
  ["0-35", "Enter VOW", "Sign in, orient yourself and read the Gamer Code."],
  ["35-45", "Accept the mission", "Acknowledge SOD, choose a genre and prepare your fresh AI chat."],
  ["45-135", "Independent discovery", "Investigate one assigned scenario and submit your evidence."],
  ["135-145", "Recharge", "Take a protected ten-minute break."],
  ["145-185", "Explore and connect", "Discover Network and Cache, then explain their relationship."],
  ["185-230", "Question Hour", "Two examples, Daily Five and the Question of the Day."],
  ["230-240", "Reflect and finish", "Record your learning and submit EOD."],
];

export const isBubV2PortraitPage = path => /^(?:\/c\/[^/]+)?\/bub-v2\/(?:day1|player-prototype|forest-prototype)\/?$/.test(path || "");

export function suggestedV2Groups(learners) {
  return Array.from({ length: Math.ceil(learners.length / 5) }, (_, index) => ({
    id: `group-${index + 1}`, name: `Group ${index + 1}`, commanderId: "",
    members: learners.slice(index * 5, index * 5 + 5).map(person => person.id),
  }));
}

export function moveV2Learner(groups, userId, groupId) {
  if (!groups.some(group => group.id === groupId)) return groups;
  const target = groups.find(group => group.id === groupId);
  if (target.members.includes(userId) || target.members.length >= 5) return groups;
  return groups.map(group => ({ ...group, members: group.id === groupId
    ? [...group.members.filter(id => id !== userId), userId]
    : group.members.filter(id => id !== userId) }));
}

export function v2PreparationProblems({ name, reason, groups }, learners, commanders) {
  const problems = [];
  if (!name.trim() || name.length > 120) problems.push("Enter a session name of up to 120 characters.");
  if (reason.trim().length < 10 || reason.length > 2000) problems.push("Add a preparation note of 10-2,000 characters.");
  if (!learners.length) problems.push("Add active learners to this cohort before preparing Day 1.");
  if (!commanders.length) problems.push("An active MC with report access is needed.");
  if (!groups.length || groups.some(group => group.members.length < 1 || group.members.length > 5))
    problems.push("Each group needs one to five learners.");
  const members = groups.flatMap(group => group.members);
  if (members.length !== learners.length || new Set(members).size !== members.length ||
    learners.some(person => !members.includes(person.id))) problems.push("Place every learner in exactly one group.");
  if (groups.some(group => !commanders.some(person => person.id === group.commanderId)))
    problems.push("Assign an MC to every group.");
  return problems;
}
