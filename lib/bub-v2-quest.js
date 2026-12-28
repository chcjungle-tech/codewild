import {v2ClockAllowed,v2TestingTimeActive} from './bub-v2-testing-time.js';
import {projectV2Advance} from './bub-v2-advance-release.js';
import { createHash } from "node:crypto";
import { transaction } from "./db.js";
import { permitted } from "./access-scope.js";
import { bubV2Models } from "./bub-v2-models.js";
import { bubV2Identity } from "./bub-v2-access.js";
import { bubV2AuthorisedRun } from "./bub-v2-day.js";
import { BUB_V2_PROGRAMME, BUB_V2_COMPETITION_STAKE, BUB_V2_GOOD_QUESTION_AWARD, v2Require as need } from "./bub-v2-policy.js";
import { v2ExactKeys, v2Text, v2Schedule } from "./bub-v2-content-rules.js";

const CC = "CENTRE_COMMAND", MC = "MISSION_COMMANDER", PLAYER = "GAMER", programme = { programmeId: BUB_V2_PROGRAMME, programmeVersion: 2 };
const hash = value => createHash("sha256").update(JSON.stringify(value)).digest("hex"), id = (...parts) => hash(parts);
const fields = { "quest-release": ["groupId"], "quest-submit": ["kind", "text", "acceptStake", "publicConsent"], "quest-judge": ["entryId", "judgmentVersion", "verdict", "reason"], "quest-correct": ["entryId", "judgmentVersion", "verdict", "reason"], "quest-reply": ["entryId", "text"], "quest-publish": ["entryId", "reason"] };
export const bubV2QuestActions = new Set(Object.keys(fields));
export async function bubV2QuestAction(actor, action, body, now = new Date()) {
  need(bubV2QuestActions.has(action), "Unknown Question Quest action.", 404); v2ExactKeys(body, ["runId", "contentVersion", "requestId", ...fields[action]]);
  const runId = v2Text(body.runId, "Run ID", 100, 1), requestId = v2Text(body.requestId, "Request ID", 100, 1);
  need(/^[A-Za-z0-9-]+$/.test(requestId) && Number.isSafeInteger(body.contentVersion) && body.contentVersion > 0 && now instanceof Date && Number.isFinite(+now), "Supply the saved content version, valid request identity and server time.");
  function authority(user) { need(action === "quest-submit" ? user.role === PLAYER : action === "quest-correct" ? user.role === CC && permitted(user, "game:write") : action === "quest-reply" ? [CC, MC].includes(user.role) && permitted(user, "game:write") : user.role === MC && permitted(user, "game:write"), "Your role cannot perform this Question Quest action.", 403); }
  const db = await bubV2Models(); authority(await bubV2Identity(actor));
  await Promise.all([db.BubV2QuestRelease, db.BubV2QuestEntry, db.BubV2QuestReply, db.BubV2QuestEvent, db.BubV2Account, db.BubV2Ledger].map(model => model.init()));
  const payloadHash = hash({ action, ...body });
  return transaction(async session => {
    const user = await bubV2Identity(actor, session); authority(user); const { scope, groups } = await bubV2AuthorisedRun(db, user, runId, session, now);
    const day = await db.BubV2Day.findOneAndUpdate({ ...scope, contentVersion: body.contentVersion, state: { $in: ["OPEN", "CLOSED"] } }, { $inc: { fence: 1 } }, { session, returnDocument: "after" }); need(day, "MC must open the saved Day 1 first.", 409);
    const entry = body.entryId ? await db.BubV2QuestEntry.findOne({ ...scope, _id: v2Text(body.entryId, "Entry ID", 100, 1) }).session(session) : null;
    if (body.entryId) need(entry, "Question entry not found.", 404);
    const group = entry ? groups.find(row => row.members.includes(entry.userId)) : action === "quest-release" ? groups.find(row => row._id === body.groupId) : groups.find(row => row.members.includes(user._id)); need(group, "Question or group is outside your current assignment.", 404);
    const target = entry?.userId || (user.role === PLAYER ? user._id : null);
    const enrolment=target?await db.BubV2Enrollment.findOne({...scope,userId:target,groupId:group._id}).session(session).lean():null;
    if(target)need(enrolment,"Current enrolment is required.",403);
    const prior = await db.BubV2QuestEvent.findOne({ ...scope, actorId: user._id, requestId }).session(session).lean(); if (prior) { need(prior.payloadHash === payloadHash, "This Question Quest command ID was already used for another request.", 409); return prior.receipt; }
    const saved = await db.BubV2ContentRevision.findOne({ ...scope, contentVersion: day.contentVersion }).session(session).lean(), schedule = v2Schedule(saved.content);
    const inClass = day.state === "OPEN" && v2ClockAllowed(now >= new Date(schedule.startAt) && now < new Date(schedule.endAt)), result = { success: true, at: now.toISOString() }; let reason;
    if (action === "quest-release") {
      need(inClass && v2ClockAllowed(+now >= +new Date(schedule.startAt) + 220 * 60000), "Release Question Quest from class minute 220 inside the class window.", 409);
      const quiz = await db.BubV2DailyRelease.findOne({ ...scope, groupId: group._id, stage: "QUIZ" }).session(session).lean(); need(quiz && v2ClockAllowed(now >= quiz.deadline), "Give the group's Daily Five window its full time before Question Quest.", 409);
      const release = await db.BubV2QuestRelease.findOne({ ...scope, groupId: group._id }).session(session).lean();
      if (!release) await db.BubV2QuestRelease.create([{ ...scope, _id: id(runId, group._id, "quest-release"), groupId: group._id, at: now, actorId: user._id }], { session }); else result.at = release.at.toISOString();
    } else if (action === "quest-submit") {
      need(["HELP", "COMPETITION"].includes(body.kind), "Choose ordinary help or a competition question.");
      need(body.kind === "HELP" ? v2ClockAllowed(now >= new Date(schedule.startAt)) : inClass,
        "Competition entry is closed; free ordinary help and saved replies remain available after class.", 409);
      const text = v2Text(body.text, "Your question", 4000, 1), entryId = id(runId, user._id, requestId, "question");
      if (body.kind === "COMPETITION") {
        if(enrolment.retainedAccess){const quiz=await db.BubV2DailyAttempt.findOne({...scope,userId:target}).session(session).lean();need(!quiz||v2ClockAllowed(now>=quiz.deadline),"Finish your preserved Daily Five window before entering Question Quest.",409);}
        need(body.acceptStake === true && typeof body.publicConsent === "boolean", "Confirm the 30-credit shared-group stake and choose whether public selection is allowed.");
        need(await db.BubV2QuestRelease.exists({ ...scope, groupId: group._id }).session(session), "Wait for your MC to release competition entry.", 409);
        await creditDelta(db, scope, group._id, -BUB_V2_COMPETITION_STAKE, "STAKE", `quest-stake:${entryId}`, entryId, user._id, "Confirmed competition stake.", now, session);
      }
      await db.BubV2QuestEntry.create([{ ...scope, _id: entryId, userId: user._id, groupId: group._id, kind: body.kind, text, publicConsent: body.kind === "COMPETITION" && body.publicConsent, state: "PENDING", judgmentVersion: 0, at: now }], { session }); result.entryId = entryId;
    } else if (action === "quest-reply") {
      await db.BubV2QuestReply.create([{ ...scope, _id: id(runId, user._id, requestId), entryId: entry._id, userId: entry.userId, groupId: group._id, text: v2Text(body.text, "Private reply", 6000, 1), actorId: user._id, at: now }], { session }); result.entryId = entry._id;
    } else if (action === "quest-publish") {
      need(entry.kind === "COMPETITION" && entry.state === "GOOD" && entry.publicConsent === true, "Select a Good competition entry whose author explicitly allowed public selection.", 409); reason = v2Text(body.reason, "Public selection note", 2000, 10);
      const release = await db.BubV2QuestRelease.findOne({ ...scope, groupId: group._id }).session(session); need(release, "Release the group's Question Quest first.", 409); release.publicEntryId = entry._id; await release.save({ session });
    } else {
      need(entry.kind === "COMPETITION" && ["GOOD", "NOT_GOOD"].includes(body.verdict), "Judge a competition question as Good or non-Good."); reason = v2Text(body.reason, "Judgment or correction reason", 2000, 10);
      need(Number.isSafeInteger(body.judgmentVersion) && body.judgmentVersion === entry.judgmentVersion, "The question judgment changed. Refresh before continuing.", 409);
      if (action === "quest-judge") need(entry.state === "PENDING", "This entry was already judged. CC corrections preserve the original ledger history.", 409);
      else need(entry.state !== "PENDING", "MC must record the initial judgment before a CC correction.", 409);
      if (entry.state !== body.verdict) {
        const delta = body.verdict === "GOOD" ? BUB_V2_GOOD_QUESTION_AWARD : entry.state === "GOOD" ? -BUB_V2_GOOD_QUESTION_AWARD : 0;
        entry.judgmentVersion++;
        if (delta) await creditDelta(db, scope, entry.groupId, delta, action === "quest-judge" ? "GOOD_AWARD" : "CREDIT_CORRECTION", action === "quest-judge" ? `quest-award:${entry._id}` : `quest-correction:${entry._id}:${entry.judgmentVersion}`, entry._id, user._id, reason, now, session);
        entry.state = body.verdict; entry.judgedAt = now; entry.judgedBy = user._id; await entry.save({ session });
      }
      result.entryId = entry._id; result.judgmentVersion = entry.judgmentVersion; result.state = entry.state;
    }
    await db.BubV2QuestEvent.create([{ ...scope, _id: id(runId, user._id, requestId), actorId: user._id, userId: target, groupId: group._id, requestId, action, payloadHash, receipt: result, reason, at: now }], { session }); return result;
  }, { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" }, readPreference: "primary" });
}

async function creditDelta(db, scope, groupId, delta, kind, eventKey, referenceId, actorId, reason, now, session) {
  const account = await db.BubV2Account.findOne({ ...scope, asset: "QUESTION_CREDITS", subjectType: "GROUP", subjectId: groupId }).session(session); need(account, "The saved group Question Credit account is missing.", 409);
  const before = account.balance, oldDebt = account.correctionDebt || 0;
  if (kind === "STAKE") { need(oldDebt === 0, "Competition spending is blocked while correction debt remains. Ordinary help is free.", 409); need(before >= -delta, "Your group does not have the 30 available credits required for this entry.", 409); account.balance += delta; }
  else if (delta < 0) { const debit = Math.min(account.balance, -delta); account.balance -= debit; account.correctionDebt = oldDebt + (-delta - debit); }
  else { const repaid = Math.min(oldDebt, delta); account.correctionDebt = oldDebt - repaid; account.balance += delta - repaid; }
  need(Number.isSafeInteger(account.balance) && Number.isSafeInteger(account.correctionDebt || 0), "Credit arithmetic is outside the supported range.", 409); await account.save({ session });
  await db.BubV2Ledger.create([{ ...scope, _id: id(account._id, eventKey), accountId: account._id, eventKey, kind, asset: "QUESTION_CREDITS", amount: account.balance - before, nominalAmount: delta, balanceAfter: account.balance, debtDelta: (account.correctionDebt || 0) - oldDebt, debtAfter: account.correctionDebt || 0, referenceId, policy: account.policy, actorId, reason, createdAt: now }], { session });
}

export async function bubV2QuestSnapshot(db, run, user, enrollments, groups, now = new Date(),advanceProjection=undefined) {
  const scope = { cohortId: run.cohortId, runId: run._id, ...programme }, player = user.role === PLAYER, mc = user.role === MC, cc = user.role === CC, write = permitted(user, "game:write"), ids = enrollments.map(row => row.userId), groupIds = groups.map(row => row._id);
  const advance=advanceProjection===undefined?await projectV2Advance(db,run,scope,now):advanceProjection;
  const day = advance?.day || await db.BubV2Day.findOne(scope).lean(), saved = day ? await db.BubV2ContentRevision.findOne({ ...scope, contentVersion: day.contentVersion }).lean() : null; let schedule; try { schedule = v2Schedule(saved.content); } catch {}
  const inClass = Boolean(day?.state === "OPEN" && schedule && v2ClockAllowed(now >= new Date(schedule.startAt) && now < new Date(schedule.endAt)));
  const releases = advance ? advance.quest.filter(row=>groupIds.includes(row.groupId)) : await db.BubV2QuestRelease.find({ ...scope, groupId: { $in: groupIds } }).lean(), quizzes = advance ? advance.daily.filter(row=>groupIds.includes(row.groupId)&&row.stage==="QUIZ") : await db.BubV2DailyRelease.find({ ...scope, groupId: { $in: groupIds }, stage: "QUIZ" }).lean();
  const entries = await db.BubV2QuestEntry.find({ ...scope, userId:{$in:ids} }).sort({ at: -1, _id: 1 }).lean();
  const replies = await db.BubV2QuestReply.find({ ...scope, entryId: { $in: entries.map(row => row._id) } }).sort({ at: 1, _id: 1 }).lean();
  const publicRows = await db.BubV2QuestEntry.find({ ...scope, _id: { $in: releases.map(row => row.publicEntryId).filter(Boolean) }, state: "GOOD", publicConsent: true, kind: "COMPETITION" }).lean();
  const account = player ? await db.BubV2Account.findOne({ ...scope, subjectId: groupIds[0], asset: "QUESTION_CREDITS" }).lean() : null;
  const personalQuiz=player&&enrollments[0]?.retainedAccess?await db.BubV2DailyAttempt.findOne({...scope,userId:user._id}).lean():null;
  return { stake: 30, goodAward: 50, canHelp: Boolean(player && schedule && ["OPEN", "CLOSED"].includes(day?.state) && v2ClockAllowed(now >= new Date(schedule.startAt))), canCompete: Boolean(player && inClass && releases.length && account?.balance >= 30 && !account.correctionDebt&&(!personalQuiz||v2ClockAllowed(now>=personalQuiz.deadline))), creditDebt: account?.correctionDebt || 0,
    canJudge: mc && write, canCorrect: cc && write, canReply: !player && write, canPublish: mc && write,
    groups: !player ? groups.map(group => ({ id: group._id, name: group.name, releasedAt: releases.find(row => row.groupId === group._id)?.at,
      canRelease: Boolean(mc && write && inClass && v2ClockAllowed(+now >= +new Date(schedule.startAt) + 220 * 60000) && quizzes.some(row => row.groupId === group._id && v2ClockAllowed(now >= row.deadline)) && !releases.some(row => row.groupId === group._id)) })) : [],
    entries: entries.map(row => ({ id: row._id, userId: row.userId, groupId:enrollments.find(item=>item.userId===row.userId)?.groupId,creditGroupId:row.groupId, kind: row.kind, text: row.text, state: row.state, judgmentVersion: row.judgmentVersion, publicConsent: row.publicConsent, at: row.at, replies: replies.filter(reply => reply.entryId === row._id).map(reply => ({ text: reply.text, at: reply.at })) })),
    publicQuestions: publicRows.map(row => ({ groupId: row.groupId, text: row.text, selected: true })),
  };
}
