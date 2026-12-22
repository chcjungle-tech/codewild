import { createHash } from "node:crypto";
import { models, transaction } from "./db.js";
import { cohortFilter, cohortOf, permitted } from "./access-scope.js";
import { bubV2Identity } from "./bub-v2-access.js";
import { bubV2Models } from "./bub-v2-models.js";
import { BUB_V2_PROGRAMME, v2Require as need } from "./bub-v2-policy.js";
import { teams as originalTeams } from "./catalog.js";
import { requireActiveV2Run } from "./bub-v2-session-lifecycle.js";

const digest = value => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const scope = user => ({ cohortId: cohortOf(user), programmeId: BUB_V2_PROGRAMME, programmeVersion: 2 });
const sameMembers = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());

// CC's existing teams are read only. V2 still owns its own group IDs and accounts.
export function planV2TeamRoster(people, teams) {
  const learners = people.filter(p => p.role === "GAMER" && p.active !== false).sort((a,b) => a.name.localeCompare(b.name) || a._id.localeCompare(b._id));
  const commanders = people.filter(p => p.role === "MISSION_COMMANDER" && p.active !== false && permitted(p, "reports:read") && permitted(p, "game:write"));
  const problems = [], groups = [], blockedTeamIds = [];
  if (!learners.length) problems.push("Add active players before preparing Day 1.");
  for (const person of learners) {
    if (!person.teamId || !teams.some(team => team._id === person.teamId)) problems.push(`${person.name}: assign an existing team in Manage teams.`);
    if (person.teamMembershipStatus === "DISCONTINUED") problems.push(`${person.name}: resolve discontinued team membership in Manage teams.`);
  }
  for (const team of [...teams].sort((a,b) => a._id.localeCompare(b._id))) {
    const members = learners.filter(p => p.teamId === team._id).map(p => p._id).sort();
    if (!members.length) continue;
    // Match V1's access-scope rule for the original alpha teams. An explicit
    // assignment always wins, including one that needs CC attention.
    const commanderId = team.commanderId || (cohortOf(team) === "alpha" &&
      originalTeams.some(original => original._id === team._id) &&
      commanders.some(person => person._id === "usr_mc01" && cohortOf(person) === "alpha") ? "usr_mc01" : "");
    const previousProblems = problems.length;
    if (!team.name?.trim() || team.name.length > 120) problems.push(`Team ${team.code || "without a name"}: use a name of 1–120 characters.`);
    if (members.length > 5) problems.push(`${team.name}: ${members.length} active players; V2 requires at most five per group. Review membership in Manage teams.`);
    if (team.membershipPaused) problems.push(`${team.name}: resolve paused team membership before preparation.`);
    if (!commanders.some(p => p._id === commanderId)) problems.push(`${team.name}: assign an active MC with report and game access.`);
    if (problems.length !== previousProblems || learners.some(p => members.includes(p._id) && p.teamMembershipStatus === "DISCONTINUED")) blockedTeamIds.push(team._id);
    groups.push({ id: `team-${digest(team._id).slice(0,24)}`, sourceTeamId: team._id, name: team.name?.trim() || "Unnamed team", members, commanderId });
  }
  if (groups.length > 50) problems.push("V2 supports at most 50 groups per session.");
  const rosterRevision = digest({ groups, problems, learners: learners.map(p => [p._id,p.name,p.teamId,p.teamMembershipStatus]), commanders: commanders.map(p => [p._id,p.name]).sort() });
  return { learners: learners.map(p => ({ id:p._id, name:p.name })), commanders: commanders.map(p => ({ id:p._id,name:p.name })), groups, problems, blockedTeamIds, rosterRevision, emptyTeamCount: teams.length - groups.length };
}

export async function loadV2TeamRoster(user, session = null) {
  const people = await models.User.find({ $and: [cohortFilter(user), { active: { $ne:false }, role: { $in:["GAMER","MISSION_COMMANDER"] } }] })
    .select("_id name role permissions cohortId teamId teamMembershipStatus").session(session).lean();
  const teams = await models.Team.find(cohortFilter(user)).select("_id name code cohortId commanderId membershipPaused").session(session).lean();
  return planV2TeamRoster(people, teams);
}

function previewRow(group, roster) {
  const candidates = roster.groups.filter(team => sameMembers(team.members,group.members) && team.commanderId === group.commanderId && (!group.sourceTeamId || team.sourceTeamId === group.sourceTeamId));
  const candidate = candidates.length === 1 ? candidates[0] : null;
  const safe = candidate && !roster.blockedTeamIds.includes(candidate.sourceTeamId);
  const row = { groupId:group._id, currentName:group.name, newName:candidate?.name || "", sourceTeamId:candidate?.sourceTeamId || "", labelVersion:group.labelVersion || 0,
    matchingPlayers: roster.learners.filter(person => group.members.includes(person.id)).map(person => person.name),
    commanderName: roster.commanders.find(person => person.id === group.commanderId)?.name || "Assigned MC is unavailable",
    status: !safe ? "REVIEW_REQUIRED" : group.name === candidate.name && group.sourceTeamId === candidate.sourceTeamId ? "CURRENT" : "READY",
    explanation: safe ? "Members and MC match the existing team exactly." : "Members or MC do not match one eligible existing team. Review manually; this action cannot move players or change the MC." };
  return { ...row, previewHash:digest(row) };
}

export async function bubV2GroupNamePreview(actor, runId) {
  const db = await bubV2Models(), user = await bubV2Identity(actor,null,true);
  need(typeof runId === "string" && runId.length > 0 && runId.length <= 100,"Supply a valid session.");
  const filter = { ...scope(user), runId };
  await requireActiveV2Run(db,user,runId);
  const groups = await db.BubV2Group.find(filter).sort({key:1}).lean(), roster = await loadV2TeamRoster(user);
  return { rows:groups.map(group => previewRow(group,roster)) };
}

export async function updateV2GroupName(actor, body, now = new Date()) {
  const fields = ["runId","groupId","sourceTeamId","labelVersion","previewHash","reason","reviewed","requestId","contentVersion"];
  need(body && Object.keys(body).every(key => fields.includes(key)),"Unknown group name correction field.");
  for (const key of ["runId","groupId","sourceTeamId","previewHash","requestId"]) need(typeof body[key] === "string" && body[key].length > 0 && body[key].length <= 200,`Supply ${key}.`);
  need(body.reviewed === true && Number.isSafeInteger(body.labelVersion) && body.labelVersion >= 0,"Review the exact team match before confirming.");
  need(typeof body.reason === "string" && body.reason.trim().length >= 10 && body.reason.length <= 2000,"Record a correction reason of 10–2000 characters.");
  const db = await bubV2Models(); await bubV2Identity(actor,null,true); await db.BubV2GroupLabelEvent.init();
  const payloadHash = digest(Object.fromEntries(fields.filter(key => key !== "contentVersion").map(key => [key,body[key]])));
  const execute = () => transaction(async session => {
    const user = await bubV2Identity(actor,session,true), filter = { ...scope(user), runId:body.runId };
    await requireActiveV2Run(db,user,body.runId,session);
    const eventId = digest([filter,user._id,body.requestId]);
    const existing = await db.BubV2GroupLabelEvent.findById(eventId).session(session).lean();
    if (existing) { need(existing.payloadHash === payloadHash,"This correction request was already used with different details.",409); return { success:true, receipt:existing.receipt }; }
    const group = await db.BubV2Group.findOne({ ...filter,_id:body.groupId }).session(session).lean();
    need(group,"Version 2 group not found in your scope.",404);
    const row = previewRow(group,await loadV2TeamRoster(user,session));
    need(row.status === "READY" && row.previewHash === body.previewHash && row.sourceTeamId === body.sourceTeamId && row.labelVersion === body.labelVersion,"The team match changed. Review team names again before confirming.",409);
    const version = row.labelVersion + 1;
    const changed = await db.BubV2Group.updateOne({ ...filter,_id:group._id, ...(group.labelVersion === undefined ? {labelVersion:{$exists:false}} : {labelVersion:group.labelVersion}) },
      {$set:{name:row.newName,sourceTeamId:row.sourceTeamId,labelVersion:version}}, {session});
    need(changed.modifiedCount === 1,"The group changed. Review team names again.",409);
    const receipt = { groupId:group._id,previousName:group.name,name:row.newName,labelVersion:version };
    await db.BubV2GroupLabelEvent.create([{ ...filter,_id:eventId,groupId:group._id,sourceTeamId:row.sourceTeamId,actorId:user._id,requestId:body.requestId,payloadHash,reason:body.reason.trim(),at:now,receipt }],{session});
    return { success:true,receipt };
  });
  try { return await execute(); } catch(error) { if(error.code === 11000) return execute(); throw error; }
}
