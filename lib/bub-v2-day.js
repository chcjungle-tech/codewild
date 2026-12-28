import {v2ClockAllowed,v2TestingTimeActive} from './bub-v2-testing-time.js';
import {projectV2Advance} from './bub-v2-advance-release.js';
import { createHash } from "node:crypto";
import { transaction } from "./db.js";
import { cohortOf, permitted } from "./access-scope.js";
import { bubV2Models } from "./bub-v2-models.js";
import { bubV2Identity } from "./bub-v2-access.js";
import { BUB_V2_PROGRAMME, programmeVersion, v2Require as need } from "./bub-v2-policy.js";
import { blankV2Content, normaliseV2Content, v2ContentReadiness, v2Schedule, v2ExactKeys, v2Text, v2DiscoverySource, V2_PREDEFINED_DISCOVERY } from "./bub-v2-content-rules.js";
import { bank as predefinedBank, version as predefinedBankVersion } from "./research-bank.js";
import { requireActiveV2Run } from "./bub-v2-session-lifecycle.js";

const CC = "CENTRE_COMMAND", MC = "MISSION_COMMANDER", GAMER = "GAMER";
const hash = value => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const id = (...parts) => hash(parts);
const programme = { programmeId: BUB_V2_PROGRAMME, programmeVersion: 2 };
export const bubV2DayActions = new Set(["content-save", "content-approve", "day-open", "sod-release", "check-in", "handbook-view", "handbook-ack", "sod-view", "sod-ack", "induction-issue-open", "induction-issue-resolve"]);

export async function bubV2AuthorisedRun(db, user, runId, session, now = new Date()) {
  const scope = { cohortId: cohortOf(user), runId, ...programme };
  const run = await requireActiveV2Run(db,user,runId,session);
  need(run && programmeVersion(run) === 2, "Version 2 programme not found in your scope.", 404);
  const groups = await db.BubV2Group.find({ ...scope,
    ...(user.role === MC ? { commanderId: user._id } : user.role === GAMER ? { members: user._id } : {}),
  }).session(session).lean();
  need(user.role === CC || groups.length, "Version 2 programme not found in your scope.", 404);
  if (user.role === GAMER) need(await db.BubV2Enrollment.exists({ ...scope, userId: user._id, groupId: { $in: groups.map(group => group._id) } }).session(session), "No current Version 2 enrolment is available.", 403);
  await projectV2Advance(db,run,scope,now,session,true);
  return { scope, groups };
}

export async function bubV2DayAction(actor, action, body, now = new Date()) {
  need(bubV2DayActions.has(action), "Unsupported Day 1 action.", 404);
  const fields = action === "content-save" ? ["runId", "contentVersion", "content"]
    : action === "content-approve" ? ["runId", "contentVersion", "reviewed", "reason"]
    : action === "induction-issue-open" ? ["runId", "contentVersion", "requestId", "userId", "reason"]
    : action === "induction-issue-resolve" ? ["runId", "contentVersion", "issueId", "reason"]
    : action.startsWith("sod-") && !["sod-release"].includes(action) ? ["runId", "contentVersion", "sodReleaseId"]
    : action === "handbook-ack" ? ["runId", "contentVersion", "understood"] : ["runId", "contentVersion"];
  v2ExactKeys(body, fields);
  const runId = v2Text(body.runId, "Run ID", 100, 1);
  need(Number.isSafeInteger(body.contentVersion) && body.contentVersion >= 0, "Supply the saved content version.");
  need(now instanceof Date && Number.isFinite(+now), "A valid server time is required.");
  const content = action === "content-save" ? normaliseV2Content(body.content) : null;
  const db = await bubV2Models();
  const initial = await bubV2Identity(actor);
  const ccAction = action.startsWith("content-");
  const issueAction = action.startsWith("induction-issue-");
  need(issueAction ? [CC, MC].includes(initial.role) && permitted(initial, "game:write")
    : ccAction ? initial.role === CC && permitted(initial, "game:write")
    : ["day-open", "sod-release"].includes(action) ? initial.role === MC && permitted(initial, "game:write")
      : initial.role === GAMER, "Your role cannot perform this Day 1 action.", 403);
  await Promise.all([db.BubV2Day, db.BubV2ContentRevision, db.BubV2LearnerDay, db.BubV2DayEvent, db.BubV2InductionIssue].map(model => model.init()));
  const execute = () => transaction(async session => {
    const user = await bubV2Identity(actor, session);
    need(issueAction ? [CC, MC].includes(user.role) && permitted(user, "game:write")
      : ccAction ? user.role === CC && permitted(user, "game:write")
      : ["day-open", "sod-release"].includes(action) ? user.role === MC && permitted(user, "game:write")
        : user.role === GAMER, "Your current permissions cannot perform this action.", 403);
    const { scope, groups } = await bubV2AuthorisedRun(db, user, runId, session, now);
    // One V2-only fence serialises approval/opening/SOD and learner receipts.
    let day = await db.BubV2Day.findOneAndUpdate({ ...scope, _id: id(runId, "day1") },
      { $inc: { fence: 1 } }, { returnDocument: "after", session });
    if (!day) {
      need(action === "content-save", "CC must save and approve the Day 1 content first.", 409);
      [day] = await db.BubV2Day.create([{ ...scope, _id: id(runId, "day1"), state: "DRAFT", contentVersion: 0, fence: 1 }], { session });
    }
    const saved = day.contentVersion ? await db.BubV2ContentRevision.findOne({ ...scope, contentVersion: day.contentVersion }).session(session).lean() : null;
    let eventKey = action, receipt, issue;
    const result = () => ({ success: true, contentVersion: day.contentVersion, state: day.state, ...(receipt ? { receipt } : {}) });
    if (issueAction) {
      need(day.state === "OPEN" && saved && body.contentVersion === day.contentVersion, "Refresh the opened Day 1 before recording support.", 409);
      const reason = v2Text(body.reason, "Support note", 2000, 10);
      if (action === "induction-issue-open") {
        const requestId = v2Text(body.requestId, "Support request ID", 100, 1);
        need(/^[a-zA-Z0-9-]+$/.test(requestId), "Supply a valid support request ID.");
        const userId = v2Text(body.userId, "Learner ID", 100, 1);
        const group = groups.find(row => row.members.includes(userId));
        need(group && await db.BubV2Enrollment.exists({ ...scope, groupId: group._id, userId }).session(session), "Learner is not in your assigned groups.", 404);
        const existing = await db.BubV2InductionIssue.findOne({ ...scope, requestId }).session(session).lean();
        if (existing) {
          need(existing.openedBy === user._id && existing.userId === userId && existing.reason === reason, "This support request was already used for a different note.", 409);
          receipt = { issueId: existing._id, at: existing.openedAt }; return result();
        }
        [issue] = await db.BubV2InductionIssue.create([{ ...scope, _id: id(runId, "issue", requestId), requestId,
          userId, groupId: group._id, contentVersion: day.contentVersion, status: "OPEN", reason, openedBy: user._id, openedAt: now }], { session });
      } else {
        const issueId = v2Text(body.issueId, "Support issue ID", 100, 1);
        issue = await db.BubV2InductionIssue.findOne({ ...scope, _id: issueId, groupId: { $in: groups.map(row => row._id) } }).session(session);
        need(issue, "Support record not found in your scope.", 404);
        if (issue.status === "RESOLVED") {
          need(issue.resolvedBy === user._id && issue.resolution === reason, "This support record already has a saved resolution.", 409);
          receipt = { issueId: issue._id, at: issue.resolvedAt }; return result();
        }
        issue.status = "RESOLVED"; issue.resolution = reason; issue.resolvedBy = user._id; issue.resolvedAt = now;
        await issue.save({ session });
      }
      eventKey = `${action}:${issue._id}`;
      receipt = { issueId: issue._id, at: now.toISOString() };
    } else if (action === "content-save") {
      need(!["OPEN", "CLOSED"].includes(day.state), "Day 1 is open. Its approved content and schedule are frozen.", 409);
      if (saved?.contentHash === hash(content)) return result();
      need(!await db.BubV2AdvanceRelease.exists(scope).session(session), "Advance releases froze this approved schedule and content. Create a new session to change them.",409);
      need(day.contentVersion === body.contentVersion, "The content changed in another tab. Reload the saved draft before saving.", 409);
      day.contentVersion++;
      await db.BubV2ContentRevision.create([{ ...scope, _id: id(runId, "content", day.contentVersion),
        contentVersion: day.contentVersion, content, contentHash: hash(content), savedBy: user._id, savedAt: now }], { session });
      day.state = "DRAFT"; day.approval = undefined;
      eventKey = `${action}:${day.contentVersion}`;
    } else {
      need(saved && body.contentVersion === day.contentVersion, "The released content version changed. Refresh before continuing.", 409);
      if (action === "content-approve") {
        need(!["OPEN", "CLOSED"].includes(day.state), "The opened content is frozen.", 409);
        need(body.reviewed === true, "Confirm review of the handbook, SOD and selected discovery question source.");
        v2Text(body.reason, "Approval note", 2000, 10);
        const issues = v2ContentReadiness(saved.content);
        need(!issues.length, issues.join(" "));
        if (day.state === "APPROVED") return result();
        day.approval = { contentVersion: day.contentVersion, by: user._id, at: now.toISOString(), reason: body.reason.trim(),
          discoverySource: v2DiscoverySource(saved.content),
          ...(v2DiscoverySource(saved.content) === V2_PREDEFINED_DISCOVERY ? { discoveryBank: { version: predefinedBankVersion, genres: structuredClone(predefinedBank) } } : {}) };
        day.state = "APPROVED"; eventKey = `${action}:${day.contentVersion}`;
      } else if (action === "day-open") {
        if (day.state === "OPEN") return result();
        need(day.state === "APPROVED" && day.approval?.contentVersion === day.contentVersion, "CC must approve the current content before opening Day 1.", 409);
        const schedule = v2Schedule(saved.content);
        need(v2ClockAllowed(now >= new Date(schedule.startAt) && now < new Date(schedule.endAt)), "Open Day 1 within its approved four-hour schedule.", 409);
        day.state = "OPEN"; day.openedAt = now; day.openedBy = user._id;
      } else {
        need(day.state === "OPEN", "Waiting for the MC to open Day 1.", 409);
        const schedule = v2Schedule(saved.content);
        if (action === "sod-release" && day.sod) return result();
        const learnerId = id(runId, "learner-day", user._id);
        let learner = user.role === GAMER ? await db.BubV2LearnerDay.findById(learnerId).session(session) : null;
        const field = { "check-in": "clockAt", "handbook-view": "handbookViewedAt", "handbook-ack": "handbookAckAt", "sod-view": "sodViewedAt", "sod-ack": "sodAckAt" }[action];
        if (action === "handbook-ack") need(body.understood === true, 'Explicitly select "Yes, I understand".');
        if (["sod-view", "sod-ack"].includes(action)) need(day.sod && body.sodReleaseId === day.sod.id, "Waiting for the current SOD release. No penalty applies.", 409);
        if (field && learner?.[field]) { receipt = { at: learner[field], contentVersion: learner.contentVersion }; return result(); }
        need(v2ClockAllowed(now >= new Date(schedule.startAt) && now < new Date(schedule.endAt)), "This Day 1 action is outside the approved class window.", 409);
        if (action === "sod-release") {
          need(v2ClockAllowed(now >= new Date(schedule.sodAvailableAt)), "Release SOD after induction, at or after class minute 35.", 409);
          day.sod = { id: id(runId, "sod", day.contentVersion), at: now.toISOString(), by: user._id, contentVersion: day.contentVersion };
        } else {
          need(action === "check-in" || learner?.clockAt, "Check in before acknowledging Day 1 content.", 409);
          if (action === "handbook-ack") need(learner?.handbookViewedAt, "Open the current handbook before acknowledging it.", 409);
          if (["sod-view", "sod-ack"].includes(action)) need(learner?.handbookAckAt, "Acknowledge the current handbook before reading SOD.", 409);
          if (action === "sod-ack") need(learner?.sodViewedAt && learner.sodReleaseId === day.sod.id, "Read the current SOD before acknowledging it.", 409);
          if (!learner) learner = new db.BubV2LearnerDay({ ...scope, _id: learnerId, userId: user._id, groupId: groups[0]._id, contentVersion: day.contentVersion });
          learner[field] = now;
          if (action.startsWith("sod-")) learner.sodReleaseId = day.sod.id;
          await learner.save({ session });
          eventKey = `${action}:${user._id}`; receipt = { at: now.toISOString(), contentVersion: day.contentVersion };
        }
      }
    }
    await db.BubV2DayEvent.create([{ ...scope, _id: id(runId, eventKey), eventKey, action, actorId: user._id,
      ...(user.role === GAMER ? { userId: user._id } : {}), contentVersion: day.contentVersion, at: now,
      ...(action === "content-approve" || issueAction ? { reason: body.reason.trim() } : {}),
      ...(issue ? { issueId: issue._id, userId: issue.userId } : {}) }], { session });
    await day.save({ session });
    return result();
  }, { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" }, readPreference: "primary" });
  try { return await execute(); }
  catch (error) { if (error.code === 11000) return execute(); throw error; }
}

export async function bubV2DaySnapshot(db, run, user, enrollments, now = new Date(),advanceProjection=undefined) {
  const scope = { cohortId: run.cohortId, runId: run._id, ...programme };
  const advance=advanceProjection===undefined?await projectV2Advance(db,run,scope,now):advanceProjection;
  const day = advance?.day || await db.BubV2Day.findOne(scope).lean();
  const saved = day?.contentVersion ? await db.BubV2ContentRevision.findOne({ ...scope, contentVersion: day.contentVersion }).lean() : null;
  const cc = user.role === CC, mc = user.role === MC;
  // Only new runs carry a pinned default. Never backfill old sessions or replace
  // a CC-authored saved revision, including an intentionally empty Gamer Code.
  const content = saved?.content || blankV2Content({gamerCode:run.gamerCodeDefault??"",sod:run.sodDefault??""});
  let schedule = null;
  try { schedule = v2Schedule(content); } catch {}
  const open = day?.state === "OPEN", inWindow = schedule && v2ClockAllowed(now >= new Date(schedule.startAt) && now < new Date(schedule.endAt));
  const learners = await db.BubV2LearnerDay.find({ ...scope, userId: { $in: enrollments.map(row => row.userId) } }).lean();
  const history = cc ? await db.BubV2ContentRevision.find(scope).select("contentVersion savedAt savedBy").sort({ contentVersion: -1 }).limit(30).lean() : [];
  const issues = cc || mc ? await db.BubV2InductionIssue.find({ ...scope, userId: { $in: enrollments.map(row => row.userId) } }).sort({ openedAt: -1, _id: 1 }).lean() : [];
  return {
    state: day?.state || "UNCONFIGURED", contentVersion: day?.contentVersion || 0, serverTime: now.toISOString(),
    schedule: schedule && (cc || day?.approval || open) ? schedule : null,
    approvedAt: day?.approval?.at || null, openedAt: day?.openedAt || null,
    canOpen: Boolean(mc && permitted(user, "game:write") && day?.state === "APPROVED" && inWindow),
    canReleaseSod: Boolean(mc && permitted(user, "game:write") && open && inWindow && !day.sod && v2ClockAllowed(now >= new Date(schedule.sodAvailableAt))),
    canParticipate: Boolean(open && inWindow),
    canConfigure: Boolean(cc && permitted(user, "game:write")),
    canManageIssues: Boolean((cc || mc) && permitted(user, "game:write") && open),
    inductionIssues: issues.map(row => ({ id: row._id, userId: row.userId, status: row.status, reason: row.reason, openedAt: row.openedAt,
      resolution: row.resolution, resolvedAt: row.resolvedAt })),
    briefing: mc && (day?.state === "APPROVED" || open) ? { handbook: { ...content.handbook }, sod: content.sod } : null,
    discoverySource: day?.approval?.discoverySource || v2DiscoverySource(content),
    ...(cc ? { draft: content, predefinedBank: day?.approval?.discoveryBank || { version: predefinedBankVersion, genres: predefinedBank }, issues: v2ContentReadiness(content), history: history.map(row => ({ version: row.contentVersion, savedAt: row.savedAt })) } : {}),
    handbook: open || day?.state === "CLOSED" ? { ...content.handbook, contentVersion: day.contentVersion } : null,
    sod: (open || day?.state === "CLOSED") && day.sod ? { ...day.sod, text: content.sod } : null,
    learners: learners.map(row => ({ userId: row.userId, contentVersion: row.contentVersion, clockAt: row.clockAt,
      handbookViewedAt: row.handbookViewedAt, handbookAckAt: row.handbookAckAt,
      sodViewedAt: row.sodViewedAt, sodAckAt: row.sodAckAt, sodReleaseId: row.sodReleaseId })),
  };
}
