import {bubV2InboxSnapshot,markV2InboxRead} from './bub-v2-inbox.js';
import {bubV2StageActions,bubV2StageAction,bubV2StageSnapshot} from './bub-v2-stage-progress.js';
import {authorizeV2Advance,projectV2Advance} from './bub-v2-advance-release.js';
import {V2_ADVANCE_TIMING} from './bub-v2-advance-timing.js';
import {bubV2TeamCamp} from './bub-v2-team-camp.js';
import {withV2TestingTime,v2TestingTimeActive,v2ClockAllowed} from './bub-v2-testing-time.js';
import { createHash } from "node:crypto";
import {V2_DEFAULT_GAMER_CODE} from "./bub-v2-gamer-code.js";
import {V2_DEFAULT_ANNOUNCEMENT} from "./bub-v2-announcement.js";
import {V2_DEFAULT_FOREST_PROMPTS,V2_DEFAULT_DISCUSSION_GUIDE} from "./bub-v2-forest-defaults.js";
import { models, transaction } from "./db.js";
import { cohortOf, cohortFilter, permitted } from "./access-scope.js";
import { bubV2Models } from "./bub-v2-models.js";
import { bubV2Identity as identity } from "./bub-v2-access.js";
import { loadV2TeamRoster, updateV2GroupName } from "./bub-v2-team-roster.js";
import { v2SessionNameKey } from "./bub-v2-session-rules.js";
import { v2SessionNameId, deleteV2Session } from "./bub-v2-session-lifecycle.js";
import { updateV2SessionRoster } from "./bub-v2-session-roster.js";
import { bubV2DayActions, bubV2DayAction, bubV2DaySnapshot } from "./bub-v2-day.js";
import { bubV2DiscoveryActions, bubV2DiscoveryAction, bubV2DiscoverySnapshot } from "./bub-v2-discovery.js";
import { bubV2ForestActions, bubV2ForestAction, bubV2ForestSnapshot } from "./bub-v2-forest.js";
import { bubV2DailyActions, bubV2DailyAction, bubV2DailySnapshot } from "./bub-v2-daily.js";
import {bubV2DemoActions,bubV2DemoAction} from './bub-v2-demo.js';
import {bubV2TeachingActions,bubV2TeachingAction} from './bub-v2-teaching-demo.js';
import { bubV2QuestActions, bubV2QuestAction, bubV2QuestSnapshot } from "./bub-v2-quest.js";
import { bubV2CompletionActions, bubV2CompletionAction, bubV2CompletionSnapshot } from "./bub-v2-completion.js";
import {
  BUB_V2_PROGRAMME, BUB_V2_GENRES, BUB_V2_POLICIES,
  BUB_V2_OPENING_ENERGY, BUB_V2_OPENING_CREDITS,
  programmeVersion, v2Capabilities, v2Require as need,
} from "./bub-v2-policy.js";

const CC = "CENTRE_COMMAND", MC = "MISSION_COMMANDER", GAMER = "GAMER";
const hash = value => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const recordId = (...parts) => hash(parts);
const copy = value => JSON.parse(JSON.stringify(value));
const programmeFields = { programmeId: BUB_V2_PROGRAMME, programmeVersion: 2 };

function exactKeys(value, keys) {
  need(value && typeof value === "object" && !Array.isArray(value), "Supply a JSON object.");
  need(Object.keys(value).every(key => keys.includes(key)), "Unknown Version 2 field; balances and policies are server-controlled.");
}
function text(value, label, min = 1, max = 120) {
  need(typeof value === "string" && value.trim().length >= min && value.length <= max,
    `${label} must contain ${min}-${max} characters.`);
  return value.trim();
}
function identifier(value, label) {
  const id = text(value, label, 1, 100);
  need(/^[A-Za-z0-9_-]+$/.test(id), `${label} must use letters, numbers, hyphens or underscores.`);
  return id;
}
function preparation(body) {
  exactKeys(body, ["runKey", "name", "groups", "reason", "rosterRevision", "rosterMode", "rosterReason"]);
  const fromTeams = body.rosterRevision !== undefined;
  need(body.rosterMode===undefined||body.rosterMode==="SESSION"&&fromTeams,"Session roster changes require a reviewed college-team roster.");
  need(body.rosterMode!==undefined||body.rosterReason===undefined,"A roster change note requires session roster mode.");
  if (fromTeams) need(typeof body.rosterRevision === "string" && /^[a-f0-9]{64}$/.test(body.rosterRevision), "Refresh the saved team roster.");
  need(Array.isArray(body.groups) && body.groups.length >= 1 && body.groups.length <= 50,
    "Supply 1-50 temporary groups.");
  const groups = body.groups.map(group => {
    exactKeys(group, ["id", "name", "members", "commanderId", "sourceTeamId"]);
    need(fromTeams || group.sourceTeamId === undefined, "A source team requires a reviewed roster revision.");
    need(Array.isArray(group.members) && group.members.length >= 1 && group.members.length <= 5,
      "Each temporary group requires 1-5 distinct learners.");
    return {
      key: identifier(group.id, "Group ID"), name: text(group.name, "Group name"),
      members: group.members.map(id => text(id, "Learner ID", 1, 200)).sort(),
      commanderId: text(group.commanderId, "MC ID", 1, 200),
      ...(fromTeams ? { sourceTeamId: text(group.sourceTeamId, "Source team ID", 1, 200) } : {}),
    };
  }).sort((a, b) => a.key.localeCompare(b.key));
  const members = groups.flatMap(group => group.members);
  need(new Set(groups.map(group => group.key)).size === groups.length, "Group IDs must be distinct.");
  need(new Set(members).size === members.length, "Each learner must belong to exactly one temporary group.");
  return {
    key: identifier(body.runKey, "Run key"), name: text(body.name, "Programme name"), groups,
    reason: text(body.reason, "Preparation reason", 10, 2000),
    ...(fromTeams ? { rosterRevision: body.rosterRevision } : {}),
    ...(body.rosterMode ? {rosterMode:body.rosterMode,rosterReason:text(body.rosterReason,"Roster change note",10,2000)} : {}),
  };
}

function summary(run) {
  need(programmeVersion(run) === 2, "An explicitly prepared Version 2 programme is required.", 409);
  return {
    id: run._id, key: run.key, name: run.name,
    ...programmeFields, state: run.state, policies: copy(run.policies),
    ...(run.timingPolicy?{timingPolicy:run.timingPolicy}:{}),
    genres: copy(run.genres), capabilities: v2Capabilities(),
  };
}

async function opening(db, common, asset, subjectType, subjectId, balance, policy, actorId, reason, session) {
  const accountId = recordId(common.runId, asset, subjectId);
  await db.BubV2Account.create([{
    ...common, _id: accountId, asset, subjectType, subjectId, balance, policy,
  }], { session });
  await db.BubV2Ledger.create([{
    ...common, _id: recordId(accountId, "opening"), accountId, eventKey: "opening",
    kind: "OPENING", asset, amount: balance, balanceAfter: balance, policy, actorId, reason,
  }], { session });
}

export async function prepareBubV2(actor, body, now = new Date()) {
  const data = preparation(body);
  need(now instanceof Date && Number.isFinite(+now), "A valid preparation time is required.");
  const db = await bubV2Models();
  await identity(actor, null, true);
  // Initialise only new Version 2 indexes, outside the transaction.
  await Promise.all(Object.values(db).map(model => model.init()));
  const preparationHash = hash(data);
  const execute = () => transaction(async session => {
    const user = await identity(actor, session, true);
    const cohortId = cohortOf(user), runId = recordId(cohortId, BUB_V2_PROGRAMME, data.key);
    const existing = await db.BubV2Run.findOne({ _id: runId, cohortId, ...programmeFields }).session(session).lean();
    if (existing) {
      need(existing.state !== "DELETED", "This session was deleted. Prepare a new session with a new request.", 409);
      need(existing.preparationHash === preparationHash,
        "This Version 2 run already has different saved preparation. Use its saved roster and policies.", 409);
      return { success: true, created: false, programme: summary(existing) };
    }
    need(await models.Cohort.exists({ _id: cohortId }).session(session), "Prepare Version 2 in an existing cohort.", 409);
    const nameKey=v2SessionNameKey(data.name),nameScope={cohortId,...programmeFields};
    // Include historical runs without a name claim; no migration of live data.
    const activeNames=await db.BubV2Run.find({...nameScope,state:{$ne:"DELETED"}}).select("name").session(session).lean();
    need(!activeNames.some(run=>v2SessionNameKey(run.name)===nameKey),"A Version 2 session with this name already exists in this cohort. Choose another name or delete that session.",409);
    const nameId=v2SessionNameId(cohortId,data.name);
    need(!await db.BubV2SessionName.exists({_id:nameId}).session(session),"A Version 2 session with this name already exists in this cohort. Choose another name.",409);
    await db.BubV2SessionName.create([{...nameScope,_id:nameId,runId,nameKey}],{session});
    let sourceGroups;
    if (data.rosterRevision) {
      const saved = await loadV2TeamRoster(user, session);
      const canonical = saved.groups.map(({id,...group}) => ({key:id,...group})).sort((a,b) => a.key.localeCompare(b.key));
      sourceGroups=canonical;
      const matchesSource=data.rosterMode==="SESSION"
        ? canonical.length===data.groups.length&&data.groups.every(group=>canonical.some(original=>original.key===group.key&&original.name===group.name&&original.sourceTeamId===group.sourceTeamId))
        : !saved.problems.length&&hash(canonical.map(group => ({key:group.key,name:group.name,members:group.members,commanderId:group.commanderId,sourceTeamId:group.sourceTeamId})))===hash(data.groups);
      need(saved.rosterRevision === data.rosterRevision && matchesSource,
        "Saved teams changed or need attention. Refresh teams and review them before preparing the session.", 409);
    }
    const roster = await models.User.find({ $and: [cohortFilter(user), { role: GAMER, active: { $ne: false } }] })
      .select("_id").session(session).lean();
    const members = data.groups.flatMap(group => group.members);
    need(roster.length === members.length && roster.every(learner => members.includes(learner._id)),
      "Version 2 groups must contain every active cohort learner exactly once.", 409);
    const commanderIds = [...new Set(data.groups.map(group => group.commanderId))];
    const commanders = await models.User.find({ $and: [cohortFilter(user), {
      _id: { $in: commanderIds }, role: MC, active: { $ne: false },
    }] }).session(session).lean();
    need(commanders.length === commanderIds.length && commanders.every(mc => permitted(mc, "reports:read")&&(!data.rosterMode||permitted(mc,"game:write"))),
      "Assign an active cohort MC with report access to each temporary group.", 409);
    const common = { cohortId, runId, ...programmeFields, createdAt: now };
    const run = {
      _id: runId, cohortId, ...programmeFields, key: data.key, name: data.name,
      timingPolicy: V2_ADVANCE_TIMING,
      gamerCodeDefault: V2_DEFAULT_GAMER_CODE,
      sodDefault: V2_DEFAULT_ANNOUNCEMENT,
      forestPromptDefaults: {...V2_DEFAULT_FOREST_PROMPTS},
      forestDiscussionDefault: V2_DEFAULT_DISCUSSION_GUIDE,
      state: "PREPARED", preparationHash, policies: { ...BUB_V2_POLICIES },
      genres: BUB_V2_GENRES.map(genre => ({ ...genre })), createdBy: user._id, createdAt: now,
      ...(data.rosterMode?{rosterMode:data.rosterMode}:{}),
    };
    await db.BubV2Run.create([run], { session });
    for (const group of data.groups) {
      const groupId = recordId(runId, "group", group.key);
      await db.BubV2Group.create([{ ...common, ...group, _id: groupId, ...(data.rosterRevision ? {sourceRosterRevision:data.rosterRevision} : {}) }], { session });
      await opening(db, common, "QUESTION_CREDITS", "GROUP", groupId,
        BUB_V2_OPENING_CREDITS, BUB_V2_POLICIES.questionCredits, user._id, data.reason, session);
      for (const userId of group.members) {
        await db.BubV2Enrollment.create([{
          ...common, _id: recordId(runId, "enrolment", userId), userId, groupId, policies: { ...BUB_V2_POLICIES },
        }], { session });
        await opening(db, common, "ENERGY", "LEARNER", userId,
          BUB_V2_OPENING_ENERGY, BUB_V2_POLICIES.energy, user._id, data.reason, session);
      }
    }
    await db.BubV2Audit.create([{
      ...common, _id: recordId(runId, "prepared"), kind: "PREPARED", actorId: user._id,
      reason: data.reason, preparationHash,
    }], { session });
    if(data.rosterMode)await db.BubV2RosterEvent.create([{cohortId,runId,...programmeFields,_id:recordId(runId,"roster-prepared"),actorId:user._id,requestId:data.key,kind:"PREPARED",payloadHash:preparationHash,reason:data.rosterReason,before:sourceGroups,after:data.groups,at:now,receipt:{success:true}}],{session});
    return { success: true, created: true, programme: summary(run) };
  }, { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" }, readPreference: "primary" });
  try { return await execute(); }
  catch (error) {
    // A competing identical preparation may have committed its unique run key.
    // Re-enter the transaction to verify the saved hash and current authority.
    if (error.code === 11000) return execute();
    throw error;
  }
}

export async function bubV2Snapshot(actor, query = {}, now = new Date(), context = {}) {
  exactKeys(query, ["runId"]);
  const runId = query.runId === undefined ? undefined : text(query.runId, "Run ID", 1, 100);
  const db = await bubV2Models();
  const user = await identity(actor);
  const scope = { cohortId: cohortOf(user), ...programmeFields };
  const groups = await db.BubV2Group.find({ ...scope,
    ...(user.role === GAMER ? { members: user._id } : user.role === MC ? { commanderId: user._id } : {}),
    ...(runId ? { runId } : {}),
  }).lean();
  const permittedRunIds = [...new Set(groups.map(group => group.runId))];
  if (!runId) {
    const runs = await db.BubV2Run.find({ ...scope, state:{$ne:"DELETED"},
      ...(user.role === CC ? {} : { _id: { $in: permittedRunIds } }),
    }).sort({ createdAt: -1, _id: 1 }).limit(50).lean();
    return { defaultProgrammeVersion: user.role===GAMER&&runs.length?2:1, programmes: runs.map(summary) };
  }
  const run = await db.BubV2Run.findOne({ ...scope, _id: runId, state:{$ne:"DELETED"} }).lean();
  need(run && (user.role === CC || permittedRunIds.includes(runId)), "Version 2 programme not found in your scope.", 404);
  return withV2TestingTime(run,now,async()=>{
  const programme = summary(run);
  const advance=await projectV2Advance(db,run,{...scope,runId},now);
  const groupIds = groups.map(group => group._id);
  const enrollments = await db.BubV2Enrollment.find({ ...scope, runId,
    ...(user.role === GAMER ? { userId: user._id } : { groupId: { $in: groupIds } }),
  }).lean();
  for (const enrolment of enrollments) need(programmeVersion(enrolment) === 2, "Unsupported enrolment policy.", 409);
  need(user.role !== GAMER || enrollments.length === 1, "No current Version 2 enrolment is available.", 403);
  const accounts = await db.BubV2Account.find({ ...scope, runId, $or: [
    { asset: { $in: ["ENERGY", "TROPHIES", "SEEDS"] }, subjectType: "LEARNER", subjectId: { $in: enrollments.map(row => row.userId) } },
    { asset: "QUESTION_CREDITS", subjectType: "GROUP", subjectId: { $in: groupIds } },
  ] }).sort({ asset: 1, subjectId: 1 }).lean();
  const ledger = await db.BubV2Ledger.find({ ...scope, runId, accountId: { $in: accounts.map(row => row._id) } })
    .sort({ createdAt: -1, _id: -1 }).limit(200).lean();
  const people = await models.User.find({ $and: [cohortFilter(user), {
    _id: { $in: [...new Set(groups.flatMap(group => [...group.members, group.commanderId]))] },
  }] }).select("_id name role").lean();
  const dayView=await bubV2DaySnapshot(db,run,user,enrollments,now,advance);
  if(run.timingPolicy===V2_ADVANCE_TIMING)dayView.advanceReleaseEnabled=true;
  const authorizations=run.timingPolicy===V2_ADVANCE_TIMING?(advance?.authorizations||await db.BubV2AdvanceRelease.find({...scope,runId}).lean()):[];
  if(authorizations.length){dayView.contentFrozen=true;dayView.canConfigure=false;}
  const forestView=await bubV2ForestSnapshot(db,run,user,enrollments,groups,now,advance);
  const dailyView=await bubV2DailySnapshot(db,run,user,enrollments,groups,now,context,advance);
  return {
    programme,
    ...(v2TestingTimeActive()?{testingTime:{active:true,expiresAt:run.testingTime.expiresAt}}:{}),
    ...(user.role===GAMER?{teamCamp:await bubV2TeamCamp(db,{scope:{...scope,runId},group:groups.find(row=>row._id===enrollments[0]?.groupId),people,accounts,userId:user._id})}:{}),
    ...(run.timingPolicy===V2_ADVANCE_TIMING?{advanceRelease:{canAuthorize:Boolean(user.role===MC&&permitted(user,"game:write")&&["APPROVED","OPEN"].includes(dayView.state)&&dayView.approvedAt&&dayView.schedule&&v2ClockAllowed(+now<Date.parse(dayView.schedule.endAt))),authorizations:authorizations.filter(row=>row.groupId==="*"||groupIds.includes(row.groupId)).map(row=>({stage:row.stage,groupId:row.groupId,authorizedAt:row.authorizedAt}))}}:{}),
    ...(advance?{scheduledReleases:advance.pending.filter(row=>row.groupId==="*"||groups.some(group=>group._id===row.groupId))}:{}),
    day: dayView,
    discovery: await bubV2DiscoverySnapshot(db, run, user, enrollments, now,advance),
    forest: forestView,
    daily: dailyView,
    stages: await bubV2StageSnapshot(db,run,user,enrollments,dayView,forestView,dailyView,now),
    quest: await bubV2QuestSnapshot(db, run, user, enrollments, groups, now,advance),
    completion: await bubV2CompletionSnapshot(db, run, user, enrollments, groups, now,advance),
    people: people.map(person => ({ id: person._id, name: person.name, role: person.role })),
    groups: groups.map(group => ({ id: group._id, key: group.key, name: group.name,
      members: group.members, commanderId: group.commanderId })),
    enrollments: enrollments.map(row => ({ id: row._id, userId: row.userId, groupId: row.groupId })),
    accounts: accounts.map(row => ({ id: row._id, asset: row.asset, subjectType: row.subjectType,
      subjectId: row.subjectId, policy: row.policy, balance: row.balance, correctionDebt: row.correctionDebt || 0 })),
    ledger: ledger.map(row => ({ id: row._id, accountId: row.accountId, eventKey: row.eventKey,
      kind: row.kind, asset: row.asset, amount: row.amount, balanceAfter: row.balanceAfter,
      policy: row.policy, createdAt: row.createdAt, nominalAmount: row.nominalAmount ?? row.amount, debtDelta: row.debtDelta || 0, debtAfter: row.debtAfter || 0 })),
  };
  });
}

export async function bubV2Inbox(actor,runId,now=new Date(),context={}){
  const detail=await bubV2Snapshot(actor,{runId},now,context),user=await identity(actor),db=await bubV2Models();
  return bubV2InboxSnapshot(db,user,detail,now);
}

export async function bubV2PreparationOptions(actor) {
  await bubV2Models();
  const user = await identity(actor, null, true);
  const roster=await loadV2TeamRoster(user);
  const runs=await (await bubV2Models()).BubV2Run.find({cohortId:cohortOf(user),...programmeFields,state:{$ne:"DELETED"}}).select("name").lean();
  return {...roster,sessionNames:runs.map(run=>run.name)};
}

export async function bubV2Action(actor, action, body, now = new Date(), context = {}) {
  if(!body?.runId)return performBubV2Action(actor,action,body,now,context);
  const user=await identity(actor),db=await bubV2Models();
  const run=await db.BubV2Run.findOne({_id:body.runId,cohortId:cohortOf(user),...programmeFields,state:{$ne:'DELETED'}}).lean();
  return withV2TestingTime(run,now,()=>performBubV2Action(actor,action,body,now,context));
}
async function performBubV2Action(actor, action, body, now = new Date(), context = {}) {
  if(action==='inbox-read'){
    const inbox=await bubV2Inbox(actor,body.runId,now,context),user=await identity(actor);
    return markV2InboxRead(await bubV2Models(),user,body,inbox,now);
  }
  if (bubV2StageActions.has(action)) return bubV2StageAction(actor,action,body,now);
  if (action === "advance-release") return authorizeV2Advance(actor,body,now);
  if (action === "roster-update") return updateV2SessionRoster(actor,body,now);
  if (action === "session-delete") return deleteV2Session(actor,body,now);
  if (action === "group-name-update") return updateV2GroupName(actor, body, now);
  if (bubV2QuestActions.has(action)) return bubV2QuestAction(actor, action, body, now);
  if (bubV2CompletionActions.has(action)) return bubV2CompletionAction(actor, action, body, now);
  if (bubV2DailyActions.has(action)) return bubV2DailyAction(actor, action, body, now, context);
  if (bubV2DemoActions.has(action)) return bubV2DemoAction(actor,action,body,now);
  if (bubV2TeachingActions.has(action)) return bubV2TeachingAction(actor,action,body,now);
  if (bubV2ForestActions.has(action)) return bubV2ForestAction(actor, action, body, now);
  if (bubV2DiscoveryActions.has(action)) return bubV2DiscoveryAction(actor, action, body, now);
  if (bubV2DayActions.has(action)) return bubV2DayAction(actor, action, body, now);
  need(action === "prepare", "Unsupported Version 2 action. Energy spending is unavailable.", 409);
  return prepareBubV2(actor, body, now);
}
