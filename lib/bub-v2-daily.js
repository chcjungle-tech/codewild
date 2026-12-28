import {v2ClockAllowed,v2TestingTimeActive} from './bub-v2-testing-time.js';
import {projectV2Advance} from './bub-v2-advance-release.js';
import {v2DemoSnapshot} from './bub-v2-demo.js';
import {v2TeachingView} from './bub-v2-teaching-demo.js';
import { createHash } from "node:crypto";
import { models, transaction } from "./db.js";
import { permitted, cohortOf } from "./access-scope.js";
import { bubV2Models } from "./bub-v2-models.js";
import { bubV2Identity } from "./bub-v2-access.js";
import { bubV2AuthorisedRun } from "./bub-v2-day.js";
import {v2PersonalDailyReleases,v2TransferredDailyReady,v2TransferredForestReady} from "./bub-v2-transfer-access.js";
import { BUB_V2_PROGRAMME, v2Require as need } from "./bub-v2-policy.js";
import { v2ExactKeys, v2Text, v2Schedule } from "./bub-v2-content-rules.js";
import { blankV2Daily, blankV2DailyAnswers, normaliseV2Daily, v2DailyReadiness, v2DailyAnswers, v2DailyGrade, V2_DAILY_DURATION, V2_EXAMPLE_DURATION, V2_DAILY_POLICY } from "./bub-v2-daily-rules.js";

const CC = "CENTRE_COMMAND", MC = "MISSION_COMMANDER", PLAYER = "GAMER";
const hash = value => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const id = (...parts) => hash(parts);
const programme = { programmeId: BUB_V2_PROGRAMME, programmeVersion: 2 };
export const bubV2DailyActions = new Set(["daily-content-save", "daily-content-approve", "daily-release", "daily-session-request", "daily-session-approve", "daily-session-revoke", "daily-start", "daily-save", "daily-submit", "daily-review", "daily-expiry-review"]);
export const dailyTokenHash = context => typeof context?.dailySessionToken === "string" && /^[a-f0-9]{64}$/.test(context.dailySessionToken) ? hash(context.dailySessionToken) : null;

export async function bubV2DailyAction(actor, action, body, now = new Date(), context = {}) {
  const config = action.startsWith("daily-content-"), requestSession = action === "daily-session-request", grant = action === "daily-session-approve", revoke = action === "daily-session-revoke";
  const release = action === "daily-release", review = ["daily-review", "daily-expiry-review"].includes(action), writing = ["daily-start", "daily-save", "daily-submit"].includes(action);
  need(bubV2DailyActions.has(action), "Unsupported Daily Five command.", 404);
  const fields = action === "daily-content-save" ? ["content"] : action === "daily-content-approve" ? ["reviewed", "reason"] : release ? ["groupId", "stage"]
    : grant || revoke ? ["sessionId", "reason"] : action === "daily-review" ? ["userId", "submissionId", "questionId", "verdict", "reason"] : action === "daily-expiry-review" ? ["userId", "reason"]
      : ["daily-save", "daily-submit"].includes(action) ? ["draftVersion", "answers", ...(action === "daily-submit" ? ["attempted"] : [])] : [];
  v2ExactKeys(body, ["runId", "contentVersion", "packVersion", "requestId", ...fields]);
  const runId = v2Text(body.runId, "Run ID", 100, 1), requestId = v2Text(body.requestId, "Request ID", 100, 1);
  need(/^[A-Za-z0-9-]+$/.test(requestId) && Number.isSafeInteger(body.packVersion) && body.packVersion >= 0 && Number.isSafeInteger(body.contentVersion) && body.contentVersion > 0, "Supply saved Daily Five versions and a valid request ID.");
  need(now instanceof Date && Number.isFinite(+now), "A valid server time is required.");
  const tokenHash = dailyTokenHash(context);
  function authority(user) {
    need(config ? user.role === CC && permitted(user, "game:write") : release || grant ? user.role === MC && permitted(user, "game:write")
      : review || revoke ? [CC, MC].includes(user.role) && permitted(user, "game:write") : user.role === PLAYER, "Your role cannot perform this Daily Five command.", 403);
    if (writing || requestSession) need(tokenHash, "Refresh this browser before requesting or using a main-game session.", 403);
  }
  const db = await bubV2Models(); authority(await bubV2Identity(actor));
  await Promise.all(Object.entries(db).filter(([name]) => name.startsWith("BubV2Daily")).map(([, model]) => model.init()));
  const payloadHash = hash({ action, ...body, ...(writing || requestSession ? { browser: tokenHash } : {}) });
  return transaction(async session => {
    const user = await bubV2Identity(actor, session); authority(user);
    const { scope, groups } = await bubV2AuthorisedRun(db, user, runId, session, now);
    const day = await db.BubV2Day.findOneAndUpdate({ ...scope, contentVersion: body.contentVersion }, { $inc: { fence: 1 } }, { returnDocument: "after", session });
    need(day && (config || day.state === "OPEN" || day.state === "CLOSED" && (review || revoke)), "Save Day 1 content first. MC must open the day before Daily Five activities.", 409);
    let userId = user.role === PLAYER ? user._id : review ? v2Text(body.userId, "Learner ID", 100, 1) : null;
    let browserSession = grant || revoke ? await db.BubV2DailySession.findOne({ ...scope, _id: v2Text(body.sessionId, "Session ID", 100, 1) }).session(session) : user.role === PLAYER && tokenHash ? await db.BubV2DailySession.findOne({ ...scope, userId, tokenHash }).session(session) : null;
    if (grant || revoke) { need(browserSession, "Answer-session request not found.", 404); userId = browserSession.userId; }
    const group = release ? groups.find(row => row._id === body.groupId) : userId ? groups.find(row => row.members.includes(userId)) : null;
    need(!release && !userId || group, "This learner or group is outside your current assignment.", 404);
    const enrolment=userId?await db.BubV2Enrollment.findOne({...scope,userId,groupId:group._id}).session(session).lean():null;
    if(userId)need(enrolment,"Current learner enrolment is required.",403);
    if (writing) need(browserSession?.state === "APPROVED" && browserSession.authVersion === (user.authVersion ?? 1), "This is a read-only companion. MC must enable this browser's main-game answer session.", 403);
    const prior = await db.BubV2DailyEvent.findOne({ ...scope, actorId: user._id, requestId }).session(session).lean();
    if (prior) { need(prior.payloadHash === payloadHash, "This Daily Five command ID was already used for another request.", 409); return prior.receipt; }
    const dayContent = await db.BubV2ContentRevision.findOne({ ...scope, contentVersion: day.contentVersion }).session(session).lean();
    let pack = await db.BubV2DailyPack.findOne(scope).session(session);
    if (!pack) { need(action === "daily-content-save" && body.packVersion === 0, "CC must save and approve the Daily Five pack first.", 409);
      pack = new db.BubV2DailyPack({ ...scope, _id: id(runId, "daily-pack"), packVersion: 0, state: "DRAFT" }); }
    const saved = pack.packVersion ? await db.BubV2DailyContent.findOne({ ...scope, packVersion: pack.packVersion }).session(session).lean() : null;
    const result = { success: true, at: now.toISOString(), packVersion: pack.packVersion }; let reason;
    if (action === "daily-content-save") {
      need(pack.state !== "RELEASED", "The released worked examples and Daily Five pack are frozen.", 409);
      const content = normaliseV2Daily(body.content);
      if (saved?.payloadHash !== hash(content)) { need(body.packVersion === pack.packVersion, "A newer Daily Five draft exists. Reload it before saving.", 409);
        pack.packVersion++; pack.state = "DRAFT"; pack.approval = undefined;
        await db.BubV2DailyContent.create([{ ...scope, _id: id(runId, "daily-content", pack.packVersion), packVersion: pack.packVersion, content, payloadHash: hash(content), actorId: user._id, at: now }], { session }); }
      await pack.save({ session }); result.packVersion = pack.packVersion;
    } else {
      need(saved && body.packVersion === pack.packVersion, "The Daily Five pack changed. Refresh before continuing.", 409);
      if (action === "daily-content-approve") {
        need(pack.state !== "RELEASED", "The released Daily Five pack is frozen.", 409); need(body.reviewed === true, "Confirm review of both examples, five questions and approved answer equivalents.");
        reason = v2Text(body.reason, "Daily Five approval note", 2000, 10); const issues = v2DailyReadiness(saved.content); need(!issues.length, issues.join(" "));
        if (pack.state !== "APPROVED") { pack.state = "APPROVED"; pack.approval = { actorId: user._id, at: now, reason }; await pack.save({ session }); }
      } else {
        need(pack.state !== "DRAFT", "CC must approve the current Daily Five content first.", 409);
        const schedule = v2Schedule(dayContent.content), inClass = v2ClockAllowed(now >= new Date(schedule.startAt) && now < new Date(schedule.endAt));
        if (requestSession) {
          need(inClass, "Request main-game access inside the class window.", 409);
          if (!browserSession) {
            need(await db.BubV2DailySession.countDocuments({ ...scope, userId, state: "REQUESTED" }).session(session) < 5, "Ask MC to clear an old pending session before requesting another.", 409);
            browserSession = new db.BubV2DailySession({ ...scope, _id: id(runId, userId, tokenHash), userId, groupId: group._id, tokenHash,
              code: id(runId, userId, tokenHash).slice(0, 8).toUpperCase(), authVersion: user.authVersion ?? 1, state: "REQUESTED", requestedAt: now });
          } else if (browserSession.state === "REVOKED" || browserSession.authVersion !== (user.authVersion ?? 1)) {
            need(await db.BubV2DailySession.countDocuments({ ...scope, userId, state: "REQUESTED", _id: { $ne: browserSession._id } }).session(session) < 5, "Ask MC to clear an old pending session before requesting another.", 409);
            browserSession.state = "REQUESTED"; browserSession.authVersion = user.authVersion ?? 1; browserSession.requestedAt = now; browserSession.approvedAt = undefined; browserSession.approvedBy = undefined;
          }
          await browserSession.save({ session }); result.code = browserSession.code;
        } else if (grant || revoke) {
          reason = v2Text(body.reason, "Session access note", 2000, 10);
          if (grant) {
            need(inClass, "Enable main-game access inside the class window.", 409);
            const learner = await models.User.findById(userId).session(session).lean();
            need(learner?.active !== false && learner?.role === PLAYER && cohortOf(learner) === scope.cohortId && browserSession.authVersion === (learner.authVersion ?? 1), "The learner must request a current session after account access changes.", 409);
            need(browserSession.state !== "REVOKED", "The learner must request access again for a revoked browser.", 409);
            await db.BubV2DailySession.updateMany({ ...scope, userId, state: "APPROVED", _id: { $ne: browserSession._id } }, { $set: { state: "REVOKED", revokedAt: now, revokedBy: user._id } }, { session });
            browserSession.state = "APPROVED"; browserSession.approvedAt ||= now; browserSession.approvedBy = user._id;
          } else { browserSession.state = "REVOKED"; browserSession.revokedAt = now; browserSession.revokedBy = user._id; }
          await browserSession.save({ session }); result.code = browserSession.code;
        } else if (release) {
          need(["EXAMPLE_1", "EXAMPLE_2", "QUIZ"].includes(body.stage), "Choose a worked example or Daily Five release.");
          const existing = await db.BubV2DailyRelease.findOne({ ...scope, groupId: group._id, stage: body.stage }).session(session).lean();
          if (existing) { result.at = existing.at.toISOString(); if (existing.deadline) result.deadline = existing.deadline.toISOString(); }
          else {
            const minute = { EXAMPLE_1: 185, EXAMPLE_2: 195, QUIZ: 205 }[body.stage];
            need(inClass && v2ClockAllowed(+now >= +new Date(schedule.startAt) + minute * 60000), "Release this stage inside its scheduled class window.", 409);
            if (body.stage === "EXAMPLE_1") need(await db.BubV2ForestRelease.exists({ ...scope, groupId: group._id, stage: "DISCUSSION" }).session(session), "Complete the group's Forest discussion release before worked examples.", 409);
            else { const previous = await db.BubV2DailyRelease.findOne({ ...scope, groupId: group._id, stage: body.stage === "EXAMPLE_2" ? "EXAMPLE_1" : "EXAMPLE_2" }).session(session).lean();
              need(previous && v2ClockAllowed(+now >= +previous.at + V2_EXAMPLE_DURATION), "Give the previous unscored worked example its full ten minutes.", 409); }
            const deadline = body.stage === "QUIZ" ? new Date(+now + V2_DAILY_DURATION) : undefined;
            need(!deadline || v2ClockAllowed(deadline <= new Date(schedule.endAt)), "A full 15-minute Daily Five window must fit before class ends.", 409);
            await db.BubV2DailyRelease.create([{ ...scope, _id: id(runId, group._id, body.stage), packVersion: pack.packVersion, groupId: group._id, stage: body.stage, actorId: user._id, at: now, deadline }], { session });
            if (pack.state !== "RELEASED") { pack.state = "RELEASED"; await pack.save({ session }); }
            if (deadline) result.deadline = deadline.toISOString();
          }
        } else {
          const quiz=enrolment.retainedAccess?(await v2PersonalDailyReleases(db,scope,userId,group._id,pack.packVersion,session)).find(row=>row.stage==="QUIZ"):
            await db.BubV2DailyRelease.findOne({...scope,groupId:group._id,stage:"QUIZ"}).session(session).lean();need(quiz,"Waiting for MC to release Daily Five for this group.",409);
          need(review||!enrolment.retainedAccess||await v2TransferredDailyReady(db,scope,userId,group._id,session,now),"Finish your independent Forest originals, discussion and worked examples before starting Daily Five in the new group.",409);
          let attempt = await db.BubV2DailyAttempt.findOne({ ...scope, userId }).session(session);
          need(!attempt || attempt.policy === V2_DAILY_POLICY && attempt.releaseId === quiz._id, "The saved Daily Five attempt uses a different policy or release.", 409);
          if (action === "daily-start") {
            if (!attempt) { need(v2ClockAllowed(now < quiz.deadline), "The group's 15-minute Daily Five window has ended.", 409);
              attempt = new db.BubV2DailyAttempt({ ...scope, _id: id(runId, userId, "daily-attempt"), packVersion: pack.packVersion, userId, groupId: group._id,
                releaseId: quiz._id, policy: V2_DAILY_POLICY, startedAt: now, deadline: quiz.deadline, draftVersion: 0, reviewVersion: 0, answers: blankV2DailyAnswers() }); await attempt.save({ session }); }
            result.deadline = attempt.deadline.toISOString();
          } else {
            need(attempt, "Start the main-game Daily Five attempt first.", 409);
            if (review) {
              reason = v2Text(body.reason, "Daily Five review note", 2000, 10);
              if (action === "daily-review") {
                need(attempt.submissionId === body.submissionId && attempt.submittedAt, "Review the preserved original submission.", 409);
                need(Object.hasOwn(blankV2DailyAnswers(), body.questionId) && ["CORRECT", "INCORRECT"].includes(body.verdict), "Choose a question and an accepted-equivalent verdict.");
                need(body.verdict !== "CORRECT" || attempt.answers[body.questionId]?.trim(), "An unanswered question cannot be accepted as an equivalent answer.");
              } else need(!attempt.submittedAt && now >= attempt.deadline, "Expiry review is for a started, expired attempt without a submission.", 409);
              attempt.reviewVersion++;
              await db.BubV2DailyReview.create([{ ...scope, _id: id(runId, user._id, requestId), userId, groupId: group._id, submissionId: attempt.submissionId,
                questionId: action === "daily-review" ? body.questionId : undefined, revision: attempt.reviewVersion, kind: action === "daily-review" ? "ANSWER" : "EXPIRY",
                verdict: action === "daily-review" ? body.verdict : "NOTE", reason, actorId: user._id, at: now }], { session }); await attempt.save({ session });
            } else {
              const answers = v2DailyAnswers(body.answers, action === "daily-submit"), answersHash = hash(answers);
              need(Number.isSafeInteger(body.draftVersion) && body.draftVersion >= 0, "Supply the saved Daily Five draft version.");
              if (action === "daily-submit") need(body.attempted === true, "Confirm this is your own Daily Five attempt.");
              if (attempt.submittedAt) {
                need(action === "daily-submit" && attempt.submissionHash === answersHash, "The original Daily Five answers are frozen.", 409); result.at = attempt.submittedAt.toISOString();
              } else {
                need(v2ClockAllowed(now < attempt.deadline), "The group's Daily Five deadline has passed. Saved drafts remain available for an expiry review.", 409);
                const sameDraft = action === "daily-save" && hash(attempt.answers) === answersHash;
                need(sameDraft || body.draftVersion === attempt.draftVersion, "A newer Daily Five draft exists. Retain local answers and reload the saved draft.", 409);
                if (!sameDraft) {
                  attempt.draftVersion++; attempt.answers = answers; attempt.savedAt = now;
                  const revisionId = id(runId, userId, "daily-evidence", attempt.draftVersion);
                  await db.BubV2DailyRevision.create([{ ...scope, _id: revisionId, packVersion: pack.packVersion, userId, groupId: group._id, revision: attempt.draftVersion,
                    kind: action === "daily-submit" ? "SUBMISSION" : "DRAFT", answers, provisional: action === "daily-submit" ? v2DailyGrade(saved.content, answers) : undefined, payloadHash: answersHash, at: now }], { session });
                  if (action === "daily-submit") { attempt.submittedAt = now; attempt.submissionId = revisionId; attempt.submissionHash = answersHash; }
                  await attempt.save({ session });
                }
              }
              result.draftVersion = attempt.draftVersion; if (attempt.submissionId) result.submissionId = attempt.submissionId;
            }
          }
        }
      }
    }
    await db.BubV2DailyEvent.create([{ ...scope, _id: id(runId, user._id, requestId), actorId: user._id, userId, groupId: group?._id, requestId, action, payloadHash, receipt: result, reason, at: now }], { session });
    return result;
  }, { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" }, readPreference: "primary" });
}

export async function bubV2DailySnapshot(db, run, user, enrollments, groups, now = new Date(), context = {},advanceProjection=undefined) {
  const scope = { cohortId: run.cohortId, runId: run._id, ...programme }, ids = enrollments.map(row => row.userId), groupIds = groups.map(row => row._id);
  const pack = await db.BubV2DailyPack.findOne(scope).lean(), saved = pack ? await db.BubV2DailyContent.findOne({ ...scope, packVersion: pack.packVersion }).lean() : null;
  const advance=advanceProjection===undefined?await projectV2Advance(db,run,scope,now):advanceProjection;
  const day = advance?.day || await db.BubV2Day.findOne(scope).lean(), dayContent = day ? await db.BubV2ContentRevision.findOne({ ...scope, contentVersion: day.contentVersion }).lean() : null;
  let schedule; try { schedule = v2Schedule(dayContent.content); } catch {}
  const player = user.role === PLAYER, cc = user.role === CC, mc = user.role === MC, writable = permitted(user, "game:write"), approved = pack && pack.state !== "DRAFT";
  const content = saved?.content || blankV2Daily(), inClass = Boolean(day?.state === "OPEN" && schedule && v2ClockAllowed(now >= new Date(schedule.startAt) && now < new Date(schedule.endAt)));
  let releases = advance ? advance.daily.filter(row=>groupIds.includes(row.groupId)) : await db.BubV2DailyRelease.find({ ...scope, groupId: { $in: groupIds } }).lean();
  if(player&&enrollments[0]?.retainedAccess){
    releases=await v2PersonalDailyReleases(db,scope,user._id,groupIds[0],pack?.packVersion,null,advance);
    const access=await v2TransferredDailyReady(db,scope,user._id,groupIds[0],null,now,advance);
    if(!await v2TransferredForestReady(db,scope,user._id,groupIds[0],null,advance))releases=[];
    else if(!access)releases=releases.filter(row=>row.stage!=="QUIZ");
  }
  const forest = advance ? advance.forest.filter(row=>groupIds.includes(row.groupId)&&row.stage==="DISCUSSION") : await db.BubV2ForestRelease.find({ ...scope, groupId: { $in: groupIds }, stage: "DISCUSSION" }).lean();
  const sessions = await db.BubV2DailySession.find({ ...scope, userId: { $in: ids } }).lean();
  const ownSession = player && dailyTokenHash(context) ? sessions.find(row => row.tokenHash === dailyTokenHash(context) && row.authVersion === (user.authVersion ?? 1)) : null;
  const mainGame = ownSession?.state === "APPROVED";
  const attempts = await db.BubV2DailyAttempt.find({ ...scope, userId: { $in: ids } }).lean();
  const reviews = await db.BubV2DailyReview.find({ ...scope, userId: { $in: ids } }).sort({ revision: -1 }).lean();
  const submissions = await db.BubV2DailyRevision.find({ ...scope, userId: { $in: ids }, kind: "SUBMISSION" }).lean();
  const quiz = player ? releases.find(row => row.stage === "QUIZ") : null;
  const legacyDemos=await v2DemoSnapshot(db,scope,groups,pack?.packVersion||0,player);
  const {records:demonstrations,teaching}=await v2TeachingView(db,scope,groups,pack?.packVersion||0,user,legacyDemos,releases,content.examples,now);
  return { demonstrations,teaching,timeZone:schedule?.timeZone||'Asia/Kolkata',canDemonstrate:Boolean(mc&&writable&&approved&&['APPROVED','OPEN'].includes(day?.state)),timingDisabled:v2TestingTimeActive(), packVersion: pack?.packVersion || 0, state: pack?.state || "UNCONFIGURED", serverTime: now.toISOString(), mainGame: Boolean(mainGame),
    browserSession: player && ownSession ? { code: ownSession.code, state: ownSession.state } : null,
    canRequestSession: Boolean(player && inClass && approved), canGrant: Boolean(mc && writable && inClass), canRevoke: Boolean(!player && writable && ["OPEN", "CLOSED"].includes(day?.state)), canReview: Boolean(!player && writable && ["OPEN", "CLOSED"].includes(day?.state)),
    canStart: Boolean(player && mainGame && quiz && v2ClockAllowed(now < quiz.deadline)), canAnswer: Boolean(player && mainGame && quiz && v2ClockAllowed(now < quiz.deadline)),
    ...(cc ? { draft: content, issues: v2DailyReadiness(content), canConfigure: Boolean(writable && day?.contentVersion && pack?.state !== "RELEASED") } : {}),
    ...(mc && approved ? { briefing: content } : {}),
    examples: player ? content.examples.flatMap((row,index)=>{const release=releases.find(item=>item.stage===`EXAMPLE_${index+1}`);return release&&now>=new Date(release.at)?[{...row,unscored:true,releasedAt:release.at,endsAt:new Date(+new Date(release.at)+V2_EXAMPLE_DURATION).toISOString()}]:[];}) : [],
    questions: player && quiz ? content.questions.map(row => ({ id: row.id, prompt: row.prompt })) : [], quiz: quiz ? { releasedAt: quiz.at, deadline: quiz.deadline } : null,
    groups: !player ? groups.map(group => ({ id: group._id, name: group.name, releases: releases.filter(row => row.groupId === group._id).map(row => ({ stage: row.stage, at: row.at, deadline: row.deadline })),
      canRelease: Object.fromEntries(["EXAMPLE_1", "EXAMPLE_2", "QUIZ"].map((stage, index) => { const previous = releases.find(row => row.groupId === group._id && row.stage === (index === 1 ? "EXAMPLE_1" : "EXAMPLE_2"));
        return [stage, Boolean(mc && writable && approved && inClass && v2ClockAllowed(+now >= +new Date(schedule.startAt) + (185 + index * 10) * 60000) && !releases.some(row => row.groupId === group._id && row.stage === stage) &&
          (index === 0 ? forest.some(row => row.groupId === group._id) : previous && v2ClockAllowed(+now >= +previous.at + V2_EXAMPLE_DURATION)) && (stage !== "QUIZ" || v2ClockAllowed(+now + V2_DAILY_DURATION <= +new Date(schedule.endAt))))]; })),
    })) : [],
    sessions: !player ? sessions.map(row => ({ id: row._id, userId: row.userId, code: row.code, state: row.state, requestedAt: row.requestedAt })) : [],
    attempts: attempts.map(row => {
      const past = !v2TestingTimeActive() && now >= row.deadline, submission = submissions.find(item => item._id === row.submissionId), answerReviews = reviews.filter(item => item.submissionId === row.submissionId && item.kind === "ANSWER");
      const grading = submission && (!player || past) ? Object.fromEntries(content.questions.map(question => [question.id, answerReviews.find(review => review.questionId === question.id)?.verdict || submission.provisional[question.id]])) : null;
      return { userId: row.userId, deadline: row.deadline, startedAt: row.startedAt, draftVersion: row.draftVersion, savedAt: row.savedAt, submittedAt: row.submittedAt, submissionId: row.submissionId,
        state: row.submittedAt ? "SUBMITTED" : past ? "EXPIRED" : "RUNNING", grading,
        ...(player && mainGame || !player && (row.submittedAt || past) ? { answers: row.answers } : {}),
        expiryReviewed: reviews.some(item => item.userId === row.userId && item.kind === "EXPIRY"),
        ...(!player ? { reviews: reviews.filter(item => item.userId === row.userId).map(item => ({ questionId: item.questionId, verdict: item.verdict, kind: item.kind, reason: item.reason, at: item.at })) } : {}),
      };
    }),
  };
}
