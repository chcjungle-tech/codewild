import {v2ClockAllowed,v2TestingTimeActive} from './bub-v2-testing-time.js';
import {projectV2Advance} from './bub-v2-advance-release.js';
import { createHash } from "node:crypto";
import { transaction } from "./db.js";
import { permitted } from "./access-scope.js";
import { bubV2Models } from "./bub-v2-models.js";
import { bubV2Identity } from "./bub-v2-access.js";
import { bubV2AuthorisedRun } from "./bub-v2-day.js";
import {v2PersonalForestReleases} from "./bub-v2-transfer-access.js";
import { BUB_V2_PROGRAMME, v2Require as need } from "./bub-v2-policy.js";
import { v2ExactKeys, v2Text, v2Schedule } from "./bub-v2-content-rules.js";
import { v2ForestTiming } from "./bub-v2-forest-rules.js";
import { blankV2CompletionPolicy, normaliseV2CompletionPolicy, v2CompletionPolicyIssues, v2EodData, v2AssessmentData, TROPHY_EVENTS } from "./bub-v2-completion-rules.js";

const CC = "CENTRE_COMMAND", MC = "MISSION_COMMANDER", PLAYER = "GAMER";
const hash = value => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const id = (...values) => hash(values), programme = { programmeId: BUB_V2_PROGRAMME, programmeVersion: 2 };
const fields = {
  "completion-policy-save": ["policyVersion", "data"], "completion-policy-approve": ["policyVersion", "reviewed", "reason"],
  "completion-eod-release": ["groupId"], "completion-group-close": ["groupId", "reason"], "completion-eod-save": ["draftVersion", "data"], "completion-eod-submit": ["draftVersion", "data", "truthful"],
  "completion-note": ["userId", "text"], "completion-assessment-save": ["userId", "policyVersion", "assessmentVersion", "submissionId", "data", "reason"],
  "completion-assessment-approve": ["userId", "policyVersion", "assessmentVersion", "reviewed", "reason"], "completion-mastery": ["userId", "itemId", "evidenceId", "mastered", "reviewed", "reason"],
  "completion-exploration": ["policyVersion", "itemId", "text"], "completion-rewards": ["userId", "policyVersion", "reason"],
};
export const bubV2CompletionActions = new Set(Object.keys(fields));

export async function bubV2CompletionAction(actor, action, body, now = new Date()) {
  need(bubV2CompletionActions.has(action), "Unknown completion action.", 404); v2ExactKeys(body, ["runId", "contentVersion", "requestId", ...fields[action]]);
  const runId = v2Text(body.runId, "Run ID", 100, 1), requestId = v2Text(body.requestId, "Request ID", 100, 1);
  need(/^[A-Za-z0-9-]+$/.test(requestId) && Number.isSafeInteger(body.contentVersion) && body.contentVersion > 0, "Use the saved content version and a valid request ID."); need(now instanceof Date && Number.isFinite(+now), "Use a valid server time.");
  const learnerAction = ["completion-eod-save", "completion-eod-submit", "completion-exploration"].includes(action), mcAction = ["completion-eod-release", "completion-group-close"].includes(action), noteAction = action === "completion-note";
  function authority(user) { need(learnerAction ? user.role === PLAYER : mcAction ? user.role === MC && permitted(user, "game:write") : noteAction ? [CC, MC].includes(user.role) && permitted(user, "game:write") : user.role === CC && permitted(user, "game:write"), "Your current role cannot perform this completion action.", 403); }
  const db = await bubV2Models(); authority(await bubV2Identity(actor));
  await Promise.all(Object.entries(db).filter(([name]) => /BubV2(Completion|Eod|Assessment|EvidenceNote|Mastery|ExplorationEvidence|RewardState|Account|Ledger)/.test(name)).map(([, model]) => model.init()));
  const payloadHash = hash({ action, ...body });
  return transaction(async session => {
    const user = await bubV2Identity(actor, session); authority(user); const { scope, groups } = await bubV2AuthorisedRun(db, user, runId, session, now);
    const day = await db.BubV2Day.findOneAndUpdate({ ...scope, contentVersion: body.contentVersion }, { $inc: { fence: 1 } }, { session, returnDocument: "after" }); need(day, "Save Day 1 content first.", 409);
    const targeted = ["completion-note", "completion-assessment-save", "completion-assessment-approve", "completion-mastery", "completion-rewards"].includes(action);
    const target = learnerAction ? user._id : targeted ? v2Text(body.userId, "Learner ID", 100, 1) : null;
    if (mcAction) v2Text(body.groupId, "Group ID", 100, 1);
    const group = target ? groups.find(row => row.members.includes(target)) : body.groupId ? groups.find(row => row._id === body.groupId) : null;
    need(!target && !body.groupId || group, "Learner or group is outside your assignment.", 404);
    const enrolment=target?await db.BubV2Enrollment.findOne({...scope,userId:target,groupId:group._id}).session(session).lean():null;
    if(target)need(enrolment,"Current enrolment is required.",403);
    const prior = await db.BubV2CompletionEvent.findOne({ ...scope, actorId: user._id, requestId }).session(session).lean(); if (prior) { need(prior.payloadHash === payloadHash, "This completion command ID was already used.", 409); return prior.receipt; }
    const dayContent = await db.BubV2ContentRevision.findOne({ ...scope, contentVersion: day.contentVersion }).session(session).lean();
    let schedule; try { schedule = v2Schedule(dayContent.content); } catch {}
    const inClass = schedule && day.state === "OPEN" && v2ClockAllowed(now >= new Date(schedule.startAt) && now < new Date(schedule.endAt));
    let policy = await db.BubV2CompletionPolicy.findOne(scope).session(session);
    const savedPolicy = policy ? await db.BubV2CompletionPolicyRevision.findOne({ ...scope, policyVersion: policy.policyVersion }).session(session).lean() : null;
    const approvedPolicy = () => { need(policy?.state === "APPROVED" && policy.policyVersion === body.policyVersion && savedPolicy, "CC must explicitly approve the current rubric and reward configuration first.", 409); return savedPolicy.data; };
    const result = { success: true, at: now.toISOString() }; let reason;
    if (action === "completion-policy-save") {
      need(!policy?.frozen, "Approved marks or reward settlements have frozen this policy. Historical policy cannot be rewritten.", 409);
      const data = normaliseV2CompletionPolicy(body.data);
      if (!policy) policy = new db.BubV2CompletionPolicy({ ...scope, _id: id(runId, "completion-policy"), policyVersion: 0, state: "DRAFT", frozen: false });
      if (savedPolicy?.payloadHash !== hash(data)) { need(body.policyVersion === policy.policyVersion, "A newer rubric/reward draft exists. Refresh before saving.", 409); policy.policyVersion++; policy.state = "DRAFT"; policy.approval = undefined;
        await db.BubV2CompletionPolicyRevision.create([{ ...scope, _id: id(runId, "completion-policy", policy.policyVersion), policyVersion: policy.policyVersion, data, payloadHash: hash(data), actorId: user._id, at: now }], { session }); await policy.save({ session }); }
      result.policyVersion = policy.policyVersion;
    } else if (action === "completion-policy-approve") {
      need(policy && body.policyVersion === policy.policyVersion && body.reviewed === true, "Review the saved rubric, trophy deadlines, seed amounts and optional evidence rules.", 409);
      const issues = v2CompletionPolicyIssues(savedPolicy.data); need(!issues.length, issues.join(" ")); reason = v2Text(body.reason, "Policy approval note", 2000, 10);
      policy.state = "APPROVED"; policy.approval ||= { actorId: user._id, at: now, reason }; await policy.save({ session });
    } else if (mcAction) {
      need(day.state === "OPEN" || action === "completion-group-close" && day.state === "CLOSED", "The classroom day is not open.", 409);
      let record = await db.BubV2CompletionGroup.findOne({ ...scope, groupId: group._id }).session(session);
      if (!record) record = new db.BubV2CompletionGroup({ ...scope, _id: id(runId, group._id, "completion"), groupId: group._id });
      if (action === "completion-eod-release") {
        const quiz = await db.BubV2DailyRelease.findOne({ ...scope, groupId: group._id, stage: "QUIZ" }).session(session).lean();
        need(inClass && v2ClockAllowed(+now >= +new Date(schedule.startAt) + 230 * 60000) && quiz && v2ClockAllowed(now >= quiz.deadline), "Release EOD from minute 230, after the group's Daily Five window ends.", 409);
        record.eodAt ||= now; record.eodBy ||= user._id; result.at = record.eodAt.toISOString();
      } else {
        need(schedule && v2ClockAllowed(now >= new Date(schedule.endAt)), "Close the group at or after the approved class end; pending marking does not block closure.", 409); reason = v2Text(body.reason, "Operational closure note", 2000, 10);
        record.closedAt ||= now; record.closedBy ||= user._id;
      }
      await record.save({ session });
      if (action === "completion-group-close") {
        const allGroups = await db.BubV2Group.find(scope).session(session).lean(), closed = await db.BubV2CompletionGroup.find({ ...scope, closedAt: { $exists: true } }).session(session).lean();
        if (allGroups.every(item => closed.some(row => row.groupId === item._id))) { day.state = "CLOSED"; await day.save({ session }); }
        result.state = day.state;
      }
    } else if (action.startsWith("completion-eod-")) {
      const released = await db.BubV2CompletionGroup.findOne({ ...scope, groupId: group._id }).session(session).lean(); need(inClass && (released?.eodAt||enrolment.retainedAccess?.eodAt) && !released?.closedAt, "EOD is waiting, or the class window has ended. Saved reflections remain available.", 409);
      if(enrolment.retainedAccess){const quiz=await db.BubV2DailyAttempt.findOne({...scope,userId:target}).session(session).lean();need(!quiz||v2ClockAllowed(now>=quiz.deadline),"Your preserved Daily Five window must finish before EOD.",409);}
      const data = v2EodData(body.data, action === "completion-eod-submit"); if (action === "completion-eod-submit") need(body.truthful === true, "Confirm a truthful reflection; partial progress is allowed.");
      let record = await db.BubV2Eod.findOne({ ...scope, userId: target }).session(session);
      if (!record) record = new db.BubV2Eod({ ...scope, _id: id(runId, target, "eod"), userId: target, groupId: group._id, draftVersion: 0 });
      if (record.submittedAt) { need(action === "completion-eod-submit" && record.submittedHash === hash(data), "The original reflection is preserved and cannot be overwritten.", 409); result.at = record.submittedAt.toISOString(); }
      else { need(Number.isSafeInteger(body.draftVersion) && body.draftVersion === record.draftVersion, "A newer EOD draft exists. Keep local edits and reload the saved reflection.", 409); record.data = data; record.draftVersion++;
        if (action === "completion-eod-submit") { record.submittedAt = now; record.submittedHash = hash(data); } await record.save({ session }); }
      result.draftVersion = record.draftVersion;
    } else if (action === "completion-note") {
      await db.BubV2EvidenceNote.create([{ ...scope, _id: id(runId, user._id, requestId), userId: target, groupId: group._id, text: v2Text(body.text, "Evidence review note", 6000, 10), actorId: user._id, at: now }], { session });
    } else if (action === "completion-assessment-save" || action === "completion-assessment-approve") {
      const rules = approvedPolicy(); reason = v2Text(body.reason, "Assessment reason", 2000, 10);
      const attempt = await db.BubV2DiscoveryAttempt.findOne({ ...scope, userId: target }).session(session).lean(); need(attempt?.submissionId, "The original discovery submission is missing. Leave the private baseline pending.", 409);
      let record = await db.BubV2Assessment.findOne({ ...scope, userId: target }).session(session);
      need(Number.isSafeInteger(body.assessmentVersion) && body.assessmentVersion === (record?.assessmentVersion || 0), "A newer private assessment exists. Refresh before continuing.", 409);
      if (action === "completion-assessment-save") {
        need(body.submissionId === attempt.submissionId, "Assess the preserved original discovery submission.", 409);
        const data = v2AssessmentData(body.data, rules);
        if (!record) record = new db.BubV2Assessment({ ...scope, _id: id(runId, target, "assessment"), userId: target, groupId: group._id, assessmentVersion: 0, state: "DRAFT", policyVersion: policy.policyVersion, submissionId: attempt.submissionId });
        record.assessmentVersion++; record.state = "DRAFT"; record.policyVersion = policy.policyVersion; record.approvedAt = undefined; record.approvedBy = undefined;
        await db.BubV2AssessmentRevision.create([{ ...scope, _id: id(runId, target, "assessment", record.assessmentVersion), userId: target, assessmentVersion: record.assessmentVersion, policyVersion: policy.policyVersion, submissionId: attempt.submissionId, data, actorId: user._id, at: now, reason }], { session });
      } else {
        need(record && record.policyVersion === policy.policyVersion && body.reviewed === true, "Review the current private assessment against the approved rubric.", 409);
        const usability = await db.BubV2DiscoveryReview.findOne({ ...scope, userId: target, submissionId: attempt.submissionId }).sort({ revision: -1 }).session(session).lean(); need(usability?.verdict === "USABLE", "Independently verify conversation usability before approving baseline marks.", 409);
        record.state = "APPROVED"; record.approvedAt ||= now; record.approvedBy = user._id; policy.frozen = true; await policy.save({ session });
      }
      await record.save({ session }); result.assessmentVersion = record.assessmentVersion;
    } else if (action === "completion-exploration") {
      const rules = approvedPolicy(); need(rules.optionalAnswersEnabled, "Optional written exploration evidence is not enabled by the approved policy.", 409);
      const baseline = await db.BubV2DiscoveryAttempt.findOne({ ...scope, userId: target }).session(session).lean(); need(inClass && v2ForestTiming(schedule, baseline, now, {timingDisabled:v2TestingTimeActive()}).canParticipate, "Optional evidence is unavailable during your protected break or outside class.", 409);
      need((await v2PersonalForestReleases(db,scope,target,group._id,undefined,session)).some(row=>row.stage==="FOREST"), "Wait for the Forest release.", 409);
      const forest = await db.BubV2ForestPack.findOne(scope).session(session).lean(), content = forest ? await db.BubV2ForestContent.findOne({ ...scope, packVersion: forest.packVersion }).session(session).lean() : null;
      need(content?.content.fruits.some(row => row.id === body.itemId), "Choose a released optional exploration card.");
      const text = v2Text(body.text, "Optional independent explanation", 6000, 1), existing = await db.BubV2ExplorationEvidence.findOne({ ...scope, userId: target, itemId: body.itemId }).session(session).lean();
      if (existing) need(existing.text === text, "The original optional explanation is preserved.", 409);
      else await db.BubV2ExplorationEvidence.create([{ ...scope, _id: id(runId, target, body.itemId, "exploration"), userId: target, groupId: group._id, itemId: body.itemId, text, at: now }], { session });
    } else if (action === "completion-mastery") {
      need(typeof body.mastered === "boolean" && body.reviewed === true, "Confirm a human review of the submitted mastery evidence."); reason = v2Text(body.reason, "Mastery evidence note", 4000, 10);
      const itemId = v2Text(body.itemId, "Learning item", 80, 1), evidenceId = v2Text(body.evidenceId, "Submitted evidence ID", 100, 1);
      const forest = ["NETWORK", "CACHE", "CONNECTION"].includes(itemId) ? await db.BubV2ForestEvidence.findOne({ ...scope, _id: evidenceId, userId: target, activity: itemId, kind: { $in: ["ORIGINAL", "SUPPORTED"] } }).session(session).lean() : null;
      const daily = itemId === "DAILY" ? await db.BubV2DailyRevision.findOne({ ...scope, _id: evidenceId, userId: target, kind: "SUBMISSION" }).session(session).lean() : null;
      const optional = itemId.startsWith("fruit-") ? await db.BubV2ExplorationEvidence.findOne({ ...scope, _id: evidenceId, userId: target, itemId }).session(session).lean() : null;
      need(forest || daily || optional, "Select a submitted explanation or Daily Five original; opening a card is not mastery evidence.", 409);
      if (forest) need((await v2PersonalForestReleases(db,scope,target,group._id,undefined,session)).some(row=>row.stage==="DISCUSSION"), "Collect the group's independent originals before mastery review.", 409);
      if (daily) { const quizAttempt = await db.BubV2DailyAttempt.findOne({ ...scope, userId: target }).session(session).lean(); need(quizAttempt && (v2TestingTimeActive()?Boolean(quizAttempt.submittedAt):now >= quizAttempt.deadline), "Review Daily Five mastery after the group answer window closes.", 409); }
      const last = await db.BubV2Mastery.findOne({ ...scope, userId: target, itemId }).sort({ revision: -1 }).session(session).lean();
      await db.BubV2Mastery.create([{ ...scope, _id: id(runId, user._id, requestId), userId: target, groupId: group._id, itemId, evidenceId, revision: (last?.revision || 0) + 1, mastered: body.mastered, reason, actorId: user._id, at: now }], { session });
    } else if (action === "completion-rewards") {
      const rules = approvedPolicy(); reason = v2Text(body.reason, "Reward settlement note", 2000, 10);
      await settleRewards(db, scope, target, user._id, rules, policy.policyVersion, schedule, now, reason, session);
      policy.frozen = true; await policy.save({ session });
    }
    await db.BubV2CompletionEvent.create([{ ...scope, _id: id(runId, user._id, requestId), actorId: user._id, userId: target, groupId: group?._id, requestId, action, payloadHash, receipt: result, reason, at: now }], { session }); return result;
  }, { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" }, readPreference: "primary" });
}

async function settleRewards(db, scope, userId, actorId, rules, policyVersion, schedule, now, reason, session) {
  const learner = await db.BubV2LearnerDay.findOne({ ...scope, userId }).session(session).lean(), baseline = await db.BubV2DiscoveryAttempt.findOne({ ...scope, userId }).session(session).lean(), eod = await db.BubV2Eod.findOne({ ...scope, userId }).session(session).lean();
  const usable = baseline?.submissionId ? await db.BubV2DiscoveryReview.findOne({ ...scope, userId, submissionId: baseline.submissionId }).sort({ revision: -1 }).session(session).lean() : null;
  const receipts = { checkin: learner?.clockAt, sod: learner?.sodAckAt, mission: baseline?.missionAckAt, discovery: baseline?.submittedAt && usable?.verdict === "USABLE" && baseline.submittedAt <= baseline.deadline ? baseline.submittedAt : null, eod: eod?.submittedAt };
  const desired = TROPHY_EVENTS.map(key => ({ asset: "TROPHIES", key, amount: rules.trophies[key].enabled && receipts[key] && +receipts[key] <= +new Date(schedule.startAt) + rules.trophies[key].deadlineMinute * 60000 ? rules.trophies[key].amount : 0 }));
  const mastery = await db.BubV2Mastery.find({ ...scope, userId }).sort({ revision: -1 }).session(session).lean(), latest = new Map(); for (const row of mastery) if (!latest.has(row.itemId)) latest.set(row.itemId, row);
  for (const [key, row] of latest) desired.push({ asset: "SEEDS", key, amount: row.mastered ? rules.seeds[key.startsWith("fruit-") ? "OPTIONAL" : key] || 0 : 0, evidenceId: row.evidenceId });
  const oldStates = await db.BubV2RewardState.find({ ...scope, userId }).session(session).lean(); for (const state of oldStates) if (!desired.some(row => row.asset === state.asset && row.key === state.key)) desired.push({ asset: state.asset, key: state.key, amount: 0 });
  for (const asset of ["TROPHIES", "SEEDS"]) {
    let account = await db.BubV2Account.findOne({ ...scope, subjectId: userId, subjectType: "LEARNER", asset }).session(session);
    if (!account) { [account] = await db.BubV2Account.create([{ ...scope, _id: id(scope.runId, userId, asset), asset, subjectType: "LEARNER", subjectId: userId, policy: "bub-v2-approved-rewards-v1", balance: 0, createdAt: now }], { session });
      await db.BubV2Ledger.create([{ ...scope, _id: id(account._id, "opening"), accountId: account._id, eventKey: "opening", kind: "OPENING", asset, amount: 0, balanceAfter: 0, policy: account.policy, actorId, reason: "Explicit approved reward-account opening.", createdAt: now }], { session }); }
    for (const row of desired.filter(item => item.asset === asset)) {
      let state = await db.BubV2RewardState.findOne({ ...scope, userId, asset, key: row.key }).session(session); const delta = row.amount - (state?.amount || 0); if (!delta) continue;
      if (!state) state = new db.BubV2RewardState({ ...scope, _id: id(scope.runId, userId, asset, row.key), userId, asset, key: row.key, amount: 0, revision: 0, policyVersion });
      need(account.balance + delta >= 0, "The approved reward correction cannot make the balance negative.", 409); account.balance += delta; state.amount = row.amount; state.revision++; state.evidenceId = row.evidenceId; await state.save({ session });
      await db.BubV2Ledger.create([{ ...scope, _id: id(account._id, row.key, state.revision), accountId: account._id, eventKey: `reward:${row.key}:${state.revision}`, kind: delta > 0 ? "REWARD" : "REWARD_REVERSAL", asset, amount: delta, balanceAfter: account.balance, policy: account.policy, actorId, reason, referenceId: row.evidenceId, createdAt: now }], { session });
    } await account.save({ session });
  }
}

export async function bubV2CompletionSnapshot(db, run, user, enrollments, groups, now = new Date(),advanceProjection=undefined) {
  const scope = { cohortId: run.cohortId, runId: run._id, ...programme }, ids = enrollments.map(row => row.userId), groupIds = groups.map(row => row._id), cc = user.role === CC, mc = user.role === MC, player = user.role === PLAYER, write = permitted(user, "game:write");
  const advance=advanceProjection===undefined?await projectV2Advance(db,run,scope,now):advanceProjection;
  const day = advance?.day || await db.BubV2Day.findOne(scope).lean(), content = day ? await db.BubV2ContentRevision.findOne({ ...scope, contentVersion: day.contentVersion }).lean() : null; let schedule; try { schedule = v2Schedule(content.content); } catch {}
  const policy = await db.BubV2CompletionPolicy.findOne(scope).lean(), saved = policy ? await db.BubV2CompletionPolicyRevision.findOne({ ...scope, policyVersion: policy.policyVersion }).lean() : null;
  const groupRecords = advance ? advance.completion.filter(row=>groupIds.includes(row.groupId)) : await db.BubV2CompletionGroup.find({ ...scope, groupId: { $in: groupIds } }).lean(), quizzes = advance ? advance.daily.filter(row=>groupIds.includes(row.groupId)&&row.stage==="QUIZ") : await db.BubV2DailyRelease.find({ ...scope, groupId: { $in: groupIds }, stage: "QUIZ" }).lean();
  const eods = await db.BubV2Eod.find({ ...scope, userId: { $in: ids } }).lean(), assessments = cc ? await db.BubV2Assessment.find({ ...scope, userId: { $in: ids } }).lean() : [], assessmentHistory = cc ? await db.BubV2AssessmentRevision.find({ ...scope, userId: { $in: ids } }).sort({ assessmentVersion: -1 }).lean() : [];
  const notes = !player ? await db.BubV2EvidenceNote.find({ ...scope, userId: { $in: ids } }).sort({ at: -1 }).lean() : [], mastery = cc ? await db.BubV2Mastery.find({ ...scope, userId: { $in: ids } }).sort({ revision: -1 }).lean() : [], optional = await db.BubV2ExplorationEvidence.find({ ...scope, userId: { $in: ids } }).lean();
  const inClass = schedule && day.state === "OPEN" && v2ClockAllowed(now >= new Date(schedule.startAt) && now < new Date(schedule.endAt)), ownGroup = groupRecords.find(row => row.groupId === groupIds[0]);
  const access=player?enrollments[0]?.retainedAccess:null;
  const personalQuiz=access?await db.BubV2DailyAttempt.findOne({...scope,userId:user._id}).lean():null;
  return { serverTime: now.toISOString(), state: day?.state || "UNCONFIGURED", policyState: policy?.state || "UNCONFIGURED", policyVersion: policy?.policyVersion || 0,
    canConfigure: Boolean(cc && write && day?.contentVersion && !policy?.frozen), canReview: Boolean(cc && write), canNote: Boolean(!player && write), canEod: Boolean(player && inClass && (ownGroup?.eodAt||access?.eodAt) && !ownGroup?.closedAt && (!personalQuiz||v2ClockAllowed(now>=personalQuiz.deadline))),
    optionalAnswersEnabled: Boolean(policy?.state === "APPROVED" && saved?.data.optionalAnswersEnabled && inClass),
    ...(cc ? { policy: saved?.data || blankV2CompletionPolicy(), policyIssues: v2CompletionPolicyIssues(saved?.data || blankV2CompletionPolicy()), policyFrozen: Boolean(policy?.frozen), assessments: assessments.map(row => ({ userId: row.userId, state: row.state, assessmentVersion: row.assessmentVersion, policyVersion: row.policyVersion, submissionId: row.submissionId, approvedAt: row.approvedAt, data: assessmentHistory.find(item => item.userId === row.userId && item.assessmentVersion === row.assessmentVersion)?.data })), assessmentHistory: assessmentHistory.map(row => ({ userId: row.userId, assessmentVersion: row.assessmentVersion, policyVersion: row.policyVersion, data: row.data, reason: row.reason, at: row.at })), mastery: mastery.map(row => ({ userId: row.userId, itemId: row.itemId, evidenceId: row.evidenceId, mastered: row.mastered, reason: row.reason, revision: row.revision })) } : {}),
    groups: !player ? groups.map(group => { const record = groupRecords.find(row => row.groupId === group._id), quiz = quizzes.find(row => row.groupId === group._id); return { id: group._id, name: group.name, eodAt: record?.eodAt, closedAt: record?.closedAt,
      canReleaseEod: Boolean(mc && write && inClass && v2ClockAllowed(+now >= +new Date(schedule.startAt) + 230 * 60000) && quiz && v2ClockAllowed(now >= quiz.deadline) && !record?.eodAt), canClose: Boolean(mc && write && schedule && v2ClockAllowed(now >= new Date(schedule.endAt)) && !record?.closedAt && day?.state === "OPEN") }; }) : [],
    eods: eods.map(row => ({ userId: row.userId, draftVersion: row.draftVersion, ...(player || row.submittedAt ? { data: row.data } : {}), submittedAt: row.submittedAt })), notes: notes.map(row => ({ userId: row.userId, text: row.text, at: row.at })), optional: optional.map(row => ({ id: row._id, userId: row.userId, itemId: row.itemId, text: row.text, at: row.at })),
    day2Locked: true,
  };
}
