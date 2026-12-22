import { BUB_V2_GENRES } from "./bub-v2-policy.js";
import { v2ContentReadiness, v2Schedule } from "./bub-v2-content-rules.js";

// Presentation destinations only; the existing server readiness rules still
// decide approval. Every issue is retained, including an unfamiliar message.
export function groupV2Requirements(issues, routes) {
  const groups = [];
  for (const [index, description] of issues.entries()) {
    const route = routes.find(row => row.matches(description));
    const groupId = route?.groupId || "other";
    let group = groups.find(row => row.id === groupId);
    if (!group) { group = { id: groupId, title: route?.groupTitle || "Other requirements", items: [] }; groups.push(group); }
    group.items.push({ id: `${groupId}-${index}`, title: route?.title || "Review requirement", description, target: typeof route?.target === "function" ? route.target(description) : route?.target });
  }
  return groups;
}

export function dayV2RequirementGroups(content) {
  // Saved content is trimmed by the service; show matching local progress.
  const trim = value => typeof value === "string" ? value.trim() : Array.isArray(value) ? value.map(trim) : value && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([key,item]) => [key,trim(item)])) : value;
  const draft = trim(content), issues = v2ContentReadiness(draft);
  let scheduleIssue;
  try { v2Schedule(draft); } catch (error) { scheduleIssue = error.message; }
  return groupV2Requirements(issues, [
    { groupId: "schedule", groupTitle: "Schedule", title: "Set the class schedule", matches: issue => issue === scheduleIssue, target: { section: "schedule", field: !draft.schedule.date ? "Class date" : !draft.schedule.startTime ? "Class start time" : "Classroom time zone" } },
    ...[["handbook version","Handbook version label"],["Gamer Code","Gamer Code of Conduct"],["BUB chapter","Day 1 BUB chapter"],["SOD announcement","Approved SOD announcement"]].map(([phrase,field]) => ({ groupId: "handbook", groupTitle: "Handbook and SOD", title: field, matches: issue => issue.includes(phrase), target: { section: "handbook", field } })),
    ...BUB_V2_GENRES.map(genre => ({ groupId: genre.id, groupTitle: genre.name, title: "Complete scenario content", matches: issue => issue.includes(genre.name), target: issue => {
      const index = Number(issue.match(/scenario (\d+)/)?.[1] || 1)-1;
      const row = draft.genres.find(item => item.id === genre.id)?.scenarios[index];
      return { section: "scenarios", genreId: genre.id, scenarioIndex: index, field: `Scenario ${index+1} ${row?.title.length < 3 ? "title" : "prompt"}` };
    } })),
  ]);
}
