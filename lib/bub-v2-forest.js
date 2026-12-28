import {v2ClockAllowed,v2TestingTimeActive} from './bub-v2-testing-time.js';
import {projectV2Advance} from './bub-v2-advance-release.js';
import { createHash } from "node:crypto";
import { transaction } from "./db.js";
import { permitted } from "./access-scope.js";
import { bubV2Models } from "./bub-v2-models.js";
import { bubV2Identity } from "./bub-v2-access.js";
import { bubV2AuthorisedRun } from "./bub-v2-day.js";
import {mergeV2ReleaseAccess} from "./bub-v2-transfer-access.js";
import { BUB_V2_PROGRAMME, v2Require as need } from "./bub-v2-policy.js";
import { v2ExactKeys, v2Text, v2Schedule } from "./bub-v2-content-rules.js";
import { blankV2Forest, normaliseV2Forest, v2ForestReadiness, v2ForestTiming, V2_FOREST_ACTIVITIES } from "./bub-v2-forest-rules.js";

const CC = "CENTRE_COMMAND", MC = "MISSION_COMMANDER", PLAYER = "GAMER";
const hash = value => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const id = (...parts) => hash(parts);
const programme = { programmeId: BUB_V2_PROGRAMME, programmeVersion: 2 };
export const bubV2ForestActions = new Set(["forest-content-save", "forest-content-approve", "forest-release", "forest-discover", "forest-save", "forest-submit", "forest-feedback"]);
const releaseMinutes = { FOREST: 145, CONNECTION: 165, DISCUSSION: 170 };

export async function bubV2ForestAction(actor, action, body, now = new Date()) {
  need(bubV2ForestActions.has(action), "Unknown Forest command.", 404);
  const contentAction = action.startsWith("forest-content-"), releaseAction = action === "forest-release", feedbackAction = action === "forest-feedback";
  const extra = action === "forest-content-save" ? ["content"] : action === "forest-content-approve" ? ["reviewed", "reason"] : releaseAction ? ["groupId", "stage"]
    : action === "forest-discover" ? ["itemId"] : feedbackAction ? ["userId", "activity", "evidenceId", "text"] : ["activity", "kind", "draftVersion", "text"];
  v2ExactKeys(body, ["runId", "contentVersion", "packVersion", "requestId", ...extra]);
  const runId = v2Text(body.runId, "Run ID", 100, 1), requestId = v2Text(body.requestId, "Request ID", 100, 1);
  need(/^[A-Za-z0-9-]+$/.test(requestId), "Supply a valid Forest request ID.");
  need(Number.isSafeInteger(body.contentVersion) && body.contentVersion > 0 && Number.isSafeInteger(body.packVersion) && body.packVersion >= 0, "Supply the saved Day 1 and Forest versions.");
  need(now instanceof Date && Number.isFinite(+now), "A valid server time is required.");
  function authority(user) {
    need(contentAction ? user.role === CC && permitted(user, "game:write") : releaseAction ? user.role === MC && permitted(user, "game:write")
      : feedbackAction ? [CC, MC].includes(user.role) && permitted(user, "game:write") : user.role === PLAYER, "Your role cannot perform this Forest command.", 403);
  }
  const db = await bubV2Models(); authority(await bubV2Identity(actor));
  await Promise.all(Object.entries(db).filter(([name]) => name.startsWith("BubV2Forest")).map(([, model]) => model.init()));
  const payloadHash = hash({ action, ...body });
  return transaction(async session => {
    const user = await bubV2Identity(actor, session); authority(user);
    const { scope, groups } = await bubV2AuthorisedRun(db, user, runId, session, now);
    const day = await db.BubV2Day.findOneAndUpdate({ ...scope, contentVersion: body.contentVersion }, { $inc: { fence: 1 } }, { returnDocument: "after", session });
    need(day && (contentAction || day.state === "OPEN"), "Save the Day 1 content first; MC must open Day 1 before activities.", 409);
    if (releaseAction) need(groups.some(row => row._id === body.groupId), "This group is outside your current MC assignment.", 404);
    if (feedbackAction) need(groups.some(row => row.members.includes(body.userId)) && await db.BubV2Enrollment.exists({ ...scope, userId: body.userId, groupId: { $in: groups.map(row => row._id) } }).session(session), "Learner is outside your assigned groups.", 404);
    const prior = await db.BubV2ForestEvent.findOne({ ...scope, actorId: user._id, requestId }).session(session).lean();
    if (prior) { need(prior.payloadHash === payloadHash, "This Forest command ID was already used for a different request.", 409); return prior.receipt; }
    const dayContent = await db.BubV2ContentRevision.findOne({ ...scope, contentVersion: day.contentVersion }).session(session).lean();
    let pack = await db.BubV2ForestPack.findOne(scope).session(session);
    if (!pack) {
      need(action === "forest-content-save" && body.packVersion === 0, "CC must configure and approve the Forest pack first.", 409);
      pack = new db.BubV2ForestPack({ ...scope, _id: id(runId, "forest-pack"), packVersion: 0, state: "DRAFT" });
    }
    const saved = pack.packVersion ? await db.BubV2ForestContent.findOne({ ...scope, packVersion: pack.packVersion }).session(session).lean() : null;
    const result = { success: true, at: now.toISOString(), packVersion: pack.packVersion };
    let userId, groupId, reason;
    if (action === "forest-content-save") {
      need(pack.state !== "RELEASED", "The released Forest content is frozen.", 409);
      const content = normaliseV2Forest(body.content);
      if (saved?.payloadHash !== hash(content)) {
        need(body.packVersion === pack.packVersion, "The Forest draft changed in another tab. Reload the saved draft first.", 409);
        pack.packVersion++; pack.state = "DRAFT"; pack.approval = undefined;
        await db.BubV2ForestContent.create([{ ...scope, _id: id(runId, "forest-content", pack.packVersion), packVersion: pack.packVersion,
          content, payloadHash: hash(content), actorId: user._id, at: now }], { session });
      }
      await pack.save({ session }); result.packVersion = pack.packVersion;
    } else {
      need(saved && body.packVersion === pack.packVersion, "The Forest version changed. Refresh before continuing.", 409);
      if (action === "forest-content-approve") {
        need(pack.state !== "RELEASED", "The released Forest content is frozen.", 409);
        need(body.reviewed === true, "Confirm review of both core prompts, the connection prompt, discussion guide and optional cards.");
        reason = v2Text(body.reason, "Forest approval note", 2000, 10);
        const issues = v2ForestReadiness(saved.content); need(!issues.length, issues.join(" "));
        if (pack.state !== "APPROVED") { pack.state = "APPROVED"; pack.approval = { actorId: user._id, at: now, reason }; await pack.save({ session }); }
      } else {
        need(["APPROVED", "RELEASED"].includes(pack.state), "CC must approve the current Forest content first.", 409);
        const schedule = v2Schedule(dayContent.content);
        const releases = await db.BubV2ForestRelease.find(scope).session(session).lean();
        if (releaseAction) {
          const group = groups.find(row => row._id === body.groupId); need(group, "This group is outside your current MC assignment.", 404); groupId = group._id;
          need(Object.hasOwn(releaseMinutes, body.stage), "Choose a supported Forest stage.");
          const existing = releases.find(row => row.groupId === groupId && row.stage === body.stage);
          if (existing) result.at = existing.at.toISOString();
          else {
            need(v2ClockAllowed(+now >= +new Date(schedule.startAt) + releaseMinutes[body.stage] * 60000) && v2ClockAllowed(now < new Date(schedule.endAt)), "Release this activity inside its scheduled class stage, after the protected break.", 409);
            const previous = body.stage === "CONNECTION" ? "FOREST" : body.stage === "DISCUSSION" ? "CONNECTION" : null;
            need(!previous || releases.some(row => row.groupId === groupId && row.stage === previous), "Release the previous Forest stage first.", 409);
            if (body.stage === "DISCUSSION") {
              const enrolled = await db.BubV2Enrollment.find({ ...scope, groupId }).session(session).lean();
              const responses = await db.BubV2ForestResponse.find({ ...scope, userId:{$in:enrolled.map(row=>row.userId)}, originalId: { $exists: true } }).session(session).lean();
              need(enrolled.every(learner => V2_FOREST_ACTIVITIES.every(activity => responses.some(row => row.userId === learner.userId && row.activity === activity))),
                "Every learner in this group must submit original Network, Cache and connection responses before discussion. Missing responses are pending, not zero.", 409);
            }
            await db.BubV2ForestRelease.create([{ ...scope, _id: id(runId, groupId, body.stage), packVersion: pack.packVersion, groupId, stage: body.stage, actorId: user._id, at: now }], { session });
            if (pack.state !== "RELEASED") { pack.state = "RELEASED"; await pack.save({ session }); }
          }
        } else {
          userId = feedbackAction ? v2Text(body.userId, "Learner ID", 100, 1) : user._id;
          const group = groups.find(row => row.members.includes(userId)); need(group, "Learner is outside your assigned groups.", 404); groupId = group._id;
          const enrolment=await db.BubV2Enrollment.findOne({...scope,userId,groupId}).session(session).lean();need(enrolment,"Current enrolment is required.",403);
          const groupReleases = mergeV2ReleaseAccess(releases.filter(row=>row.groupId===groupId),enrolment.retainedAccess?.forest,pack.packVersion), released = stage => groupReleases.some(row => row.stage === stage);
          if(enrolment.retainedAccess){
            const originals=await db.BubV2ForestResponse.countDocuments({...scope,userId,activity:{$in:V2_FOREST_ACTIVITIES},originalId:{$exists:true}}).session(session);
            if(originals!==3)groupReleases.splice(0,groupReleases.length,...groupReleases.filter(row=>row.stage!=="DISCUSSION"));
          }
          const attempt = await db.BubV2DiscoveryAttempt.findOne({ ...scope, userId }).session(session).lean();
          const timing = v2ForestTiming(schedule, attempt, now, {timingDisabled:v2TestingTimeActive()});
          need(feedbackAction || timing.canParticipate, "Your protected break or discovery window is still in progress, or the class has ended. No Forest task is due during your break.", 409);
          need(released("FOREST"), "Waiting for your MC to release the Forest.", 409);
          if (action === "forest-discover") {
            const itemId = v2Text(body.itemId, "Discovery item", 60, 1);
            need(["NETWORK", "CACHE", ...saved.content.fruits.map(row => row.id)].includes(itemId), "Choose a released core concept or optional exploration card.");
            const visit = await db.BubV2ForestDiscovery.findOne({ ...scope, userId, itemId }).session(session).lean();
            if (!visit) await db.BubV2ForestDiscovery.create([{ ...scope, _id: id(runId, userId, "visit", itemId), packVersion: pack.packVersion, userId, groupId, itemId, at: now }], { session });
            else result.at = visit.at.toISOString();
            result.rewardStatus = "NOT_CONFIGURED";
          } else {
            need(V2_FOREST_ACTIVITIES.includes(body.activity), "Choose Network, Cache or connection.");
            let response = await db.BubV2ForestResponse.findOne({ ...scope, userId, activity: body.activity }).session(session);
            if (feedbackAction) {
              need(released("DISCUSSION"), "Collect independent originals before releasing discussion and feedback.", 409);
              need(v2ClockAllowed(now < new Date(schedule.endAt)), "Record this activity feedback inside the class window.", 409);
              const evidence = await db.BubV2ForestEvidence.findOne({ ...scope, _id: body.evidenceId, userId, activity: body.activity, kind: { $in: ["ORIGINAL", "SUPPORTED"] } }).session(session).lean();
              need(evidence, "Select the learner's original or supported response for feedback.", 409);
              const text = v2Text(body.text, "Feedback", 4000, 10);
              result.evidenceId = id(runId, user._id, requestId);
              await db.BubV2ForestEvidence.create([{ ...scope, _id: result.evidenceId, packVersion: pack.packVersion, userId, groupId, activity: body.activity,
                kind: "FEEDBACK", text, evidenceId: evidence._id, actorId: user._id, at: now }], { session });
            } else {
              need(["ORIGINAL", "SUPPORTED"].includes(body.kind), "Choose original work or a supported revision.");
              need(Number.isSafeInteger(body.draftVersion) && body.draftVersion >= 0, "Supply the saved response draft version.");
              if (body.activity === "CONNECTION") {
                need(released("CONNECTION"), "Waiting for your MC to release Connect the Dots.", 409);
                const cores = await db.BubV2ForestResponse.countDocuments({ ...scope, userId, activity: { $in: ["NETWORK", "CACHE"] }, originalId: { $exists: true } }).session(session);
                need(cores === 2, "Submit your original Network and Cache responses before connecting them.", 409);
              }
              need(body.kind !== "SUPPORTED" || released("DISCUSSION") && response?.originalId, "Supported revision opens after your original response and the group discussion release.", 409);
              const text = v2Text(body.text, "Individual response", 6000, action === "forest-submit" ? 1 : 0);
              if (!response) response = new db.BubV2ForestResponse({ ...scope, _id: id(runId, userId, body.activity), packVersion: pack.packVersion,
                userId, groupId, activity: body.activity, draftVersion: 0, draft: "", draftKind: "ORIGINAL" });
              const originalRetry = action === "forest-submit" && body.kind === "ORIGINAL" && response.originalId;
              const supportedRetry = action === "forest-submit" && body.kind === "SUPPORTED" && response.latestRevisionId && response.latestRevisionText === text;
              if (originalRetry) need(response.originalText === text, "The original response is immutable. Save a separate supported revision after discussion.", 409);
              else if (!supportedRetry) {
                need(body.kind !== "ORIGINAL" || !response.originalId, "The original response is immutable. Use a supported revision after discussion.", 409);
                const identical = action === "forest-save" && response.draft === text && response.draftKind === body.kind;
                need(identical || body.draftVersion === response.draftVersion, "A newer response draft exists. Refresh it before saving; retain your local edits.", 409);
                if (!identical) {
                  response.draftVersion++; response.draft = text; response.draftKind = body.kind;
                  const evidenceId = id(runId, user._id, requestId);
                  await db.BubV2ForestEvidence.create([{ ...scope, _id: evidenceId, packVersion: pack.packVersion, userId, groupId, activity: body.activity,
                    kind: action === "forest-save" ? "DRAFT" : body.kind, text, actorId: user._id, at: now }], { session });
                  if (action === "forest-submit") {
                    if (body.kind === "ORIGINAL") { response.originalId = evidenceId; response.originalText = text; response.originalAt = now; }
                    else { response.latestRevisionId = evidenceId; response.latestRevisionText = text; response.latestRevisionAt = now; }
                  }
                }
                await response.save({ session });
              }
              result.draftVersion = response.draftVersion; result.evidenceId = body.kind === "ORIGINAL" ? response.originalId : response.latestRevisionId;
              if (originalRetry) result.at = response.originalAt.toISOString();
              if (supportedRetry) result.at = response.latestRevisionAt.toISOString();
            }
          }
        }
      }
    }
    await db.BubV2ForestEvent.create([{ ...scope, _id: id(runId, user._id, requestId), packVersion: pack.packVersion, contentVersion: day.contentVersion,
      actorId: user._id, userId, groupId, requestId, action, payloadHash, receipt: result, reason, at: now }], { session });
    return result;
  }, { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" }, readPreference: "primary" });
}

export async function bubV2ForestSnapshot(db, run, user, enrollments, groups, now = new Date(),advanceProjection=undefined) {
  const scope = { cohortId: run.cohortId, runId: run._id, ...programme }, ids = enrollments.map(row => row.userId), groupIds = groups.map(row => row._id);
  const pack = await db.BubV2ForestPack.findOne(scope).lean(), saved = pack ? await db.BubV2ForestContent.findOne({ ...scope, packVersion: pack.packVersion }).lean() : null;
  const advance=advanceProjection===undefined?await projectV2Advance(db,run,scope,now):advanceProjection;
  const day = advance?.day || await db.BubV2Day.findOne(scope).lean(), dayContent = day ? await db.BubV2ContentRevision.findOne({ ...scope, contentVersion: day.contentVersion }).lean() : null;
  let schedule; try { schedule = v2Schedule(dayContent.content); } catch {}
  const player = user.role === PLAYER, cc = user.role === CC, mc = user.role === MC;
  const responses = await db.BubV2ForestResponse.find({ ...scope, userId: { $in: ids } }).lean();
  let releases = advance ? advance.forest.filter(row=>groupIds.includes(row.groupId)) : await db.BubV2ForestRelease.find({ ...scope, groupId: { $in: groupIds } }).lean();
  if(player&&enrollments[0]?.retainedAccess){
    releases=mergeV2ReleaseAccess(releases,enrollments[0].retainedAccess.forest,pack?.packVersion);
    if(responses.filter(row=>row.originalId&&V2_FOREST_ACTIVITIES.includes(row.activity)).length!==3)releases=releases.filter(row=>row.stage!=="DISCUSSION");
  }
  const discoveries = await db.BubV2ForestDiscovery.find({ ...scope, userId: { $in: ids } }).lean();
  const evidence = await db.BubV2ForestEvidence.find({ ...scope, userId: { $in: ids }, kind: { $in: ["ORIGINAL", "SUPPORTED", "FEEDBACK"] } }).sort({ at: 1, _id: 1 }).lean();
  const attempts = await db.BubV2DiscoveryAttempt.find({ ...scope, userId: { $in: ids } }).lean();
  const content = saved?.content || blankV2Forest({prompts:run.forestPromptDefaults??{},discussionGuide:run.forestDiscussionDefault??""}), approved = pack && pack.state !== "DRAFT", writable = permitted(user, "game:write"), inClass = schedule && v2ClockAllowed(now < new Date(schedule.endAt));
  const timing = v2ForestTiming(schedule, attempts.find(row => row.userId === user._id), now, {timingDisabled:v2TestingTimeActive()});
  const hasStage = stage => releases.some(row => row.stage === stage);
  const ownCores = responses.filter(row => row.originalId && ["NETWORK", "CACHE"].includes(row.activity)).length === 2;
  return { serverTime: now.toISOString(), state: pack?.state || "UNCONFIGURED", packVersion: pack?.packVersion || 0, timing,
    canConfigure: Boolean(cc && writable && day?.contentVersion && pack?.state !== "RELEASED"),
    canParticipate: Boolean(player && day?.state === "OPEN" && timing.canParticipate && hasStage("FOREST")),
    ...(cc ? { draft: content, issues: v2ForestReadiness(content) } : {}),
    ...(mc && approved ? { briefing: content } : {}),
    content: player && hasStage("FOREST") && timing.breakEndAt && now >= new Date(timing.breakEndAt) ? { networkPrompt: content.networkPrompt, cachePrompt: content.cachePrompt, fruits: content.fruits,
      connectionPrompt: hasStage("CONNECTION") && ownCores ? content.connectionPrompt : null, discussionGuide: hasStage("DISCUSSION") ? content.discussionGuide : null } : null,
    groups: !player ? groups.map(group => ({ id: group._id, name: group.name, releases: releases.filter(row => row.groupId === group._id).map(row => ({ stage: row.stage, at: row.at })),
      missingOriginals: enrollments.filter(row => row.groupId === group._id).flatMap(row => V2_FOREST_ACTIVITIES.filter(activity => !responses.some(response => response.userId === row.userId && response.activity === activity && response.originalId)).map(activity => ({ userId: row.userId, activity }))),
      canRelease: Object.fromEntries(Object.entries(releaseMinutes).map(([stage, minute]) => [stage, Boolean(mc && writable && approved && day?.state === "OPEN" && inClass && v2ClockAllowed(+now >= +new Date(schedule.startAt) + minute * 60000) &&
        !releases.some(row => row.groupId === group._id && row.stage === stage) && (stage === "FOREST" || releases.some(row => row.groupId === group._id && row.stage === (stage === "CONNECTION" ? "FOREST" : "CONNECTION"))) &&
        (stage !== "DISCUSSION" || enrollments.filter(row => row.groupId === group._id).every(learner => V2_FOREST_ACTIVITIES.every(activity => responses.some(response => response.userId === learner.userId && response.activity === activity && response.originalId)))))])),
    })) : [],
    releases: releases.map(row => ({ groupId: row.groupId, stage: row.stage, at: row.at })),
    responses: responses.map(row => ({ userId: row.userId, activity: row.activity, draftVersion: row.draftVersion, originalId: row.originalId, originalText: row.originalText, originalAt: row.originalAt,
      latestRevisionId: row.latestRevisionId, latestRevisionText: row.latestRevisionText, latestRevisionAt: row.latestRevisionAt, ...(player ? { draft: row.draft, draftKind: row.draftKind } : {}) })),
    evidence: evidence.map(row => ({ id: row._id, userId: row.userId, activity: row.activity, kind: row.kind, text: row.text, evidenceId: row.evidenceId, at: row.at })),
    discoveries: discoveries.map(row => ({ userId: row.userId, itemId: row.itemId, at: row.at, rewardStatus: "NOT_CONFIGURED" })),
    canFeedback: Boolean(!player && writable && day?.state === "OPEN" && inClass),
  };
}
