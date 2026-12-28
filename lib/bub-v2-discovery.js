import {v2ClockAllowed,v2TestingTimeActive} from './bub-v2-testing-time.js';
import {projectV2Advance} from './bub-v2-advance-release.js';
import { createHash, randomInt } from "node:crypto";
import { transaction } from "./db.js";
import { permitted } from "./access-scope.js";
import { bubV2Models } from "./bub-v2-models.js";
import { bubV2Identity } from "./bub-v2-access.js";
import { bubV2AuthorisedRun } from "./bub-v2-day.js";
import { BUB_V2_PROGRAMME, v2Require as need } from "./bub-v2-policy.js";
import { v2ExactKeys, v2Text, v2Schedule, v2DiscoverySource, V2_PREDEFINED_DISCOVERY } from "./bub-v2-content-rules.js";
import { offerV2Genres, v2GenreState } from "./bub-v2-predefined.js";
import { v2Evidence, v2DiscoveryState, V2_DISCOVERY_POLICY, V2_DISCOVERY_DURATION_MS, V2_DISCOVERY_MAX_CHANGES } from "./bub-v2-discovery-rules.js";

const CC = "CENTRE_COMMAND", MC = "MISSION_COMMANDER", PLAYER = "GAMER";
const hash = value => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const id = (...parts) => hash(parts);
const programme = { programmeId: BUB_V2_PROGRAMME, programmeVersion: 2 };
export const bubV2DiscoveryActions = new Set(["discovery-offers", "discovery-question", "discovery-select", "discovery-start", "discovery-ready", "discovery-save", "discovery-submit", "discovery-support", "discovery-review"]);

export async function bubV2DiscoveryAction(actor, action, body, now = new Date()) {
  need(bubV2DiscoveryActions.has(action), "Unknown discovery command.", 404);
  const fields = action === "discovery-offers" ? ["offerVersion"] : action === "discovery-question" ? ["choiceVersion","questionId"] : action === "discovery-select" ? ["choiceVersion", "genreId"] : action === "discovery-start" ? ["choiceVersion"]
    : action === "discovery-ready" ? ["choiceVersion", "understood", "freshChat"]
    : ["discovery-save", "discovery-submit"].includes(action) ? ["draftVersion", "data", ...(action === "discovery-submit" ? ["ownWork"] : [])]
      : action === "discovery-support" ? ["userId", "reason"] : ["userId", "submissionId", "reviewed", "verdict", "reason"];
  v2ExactKeys(body, ["runId", "contentVersion", "requestId", ...fields]);
  const runId = v2Text(body.runId, "Run ID", 100, 1), requestId = v2Text(body.requestId, "Request ID", 100, 1);
  need(/^[A-Za-z0-9-]+$/.test(requestId), "Supply a valid request ID.");
  need(Number.isSafeInteger(body.contentVersion) && body.contentVersion > 0, "Supply the approved content version.");
  need(now instanceof Date && Number.isFinite(+now), "A valid server time is required.");
  const staffAction = ["discovery-support", "discovery-review"].includes(action);
  function authority(user) {
    need(staffAction ? permitted(user, "game:write") && (action === "discovery-review" ? user.role === CC : [CC, MC].includes(user.role)) : user.role === PLAYER,
      "Your role cannot perform this discovery command.", 403);
  }
  const db = await bubV2Models(); authority(await bubV2Identity(actor));
  await Promise.all([db.BubV2GenreChoices, db.BubV2DiscoveryAttempt, db.BubV2DiscoveryRevision, db.BubV2DiscoveryEvent, db.BubV2DiscoveryReview].map(model => model.init()));
  const payloadHash = hash({ action, ...body });
  return transaction(async session => {
    const user = await bubV2Identity(actor, session); authority(user);
    const { scope, groups } = await bubV2AuthorisedRun(db, user, runId, session, now);
    const day = await db.BubV2Day.findOneAndUpdate({ ...scope, state: { $in: staffAction ? ["OPEN", "CLOSED"] : ["OPEN"] }, contentVersion: body.contentVersion }, { $inc: { fence: 1 } }, { returnDocument: "after", session });
    need(day, "The approved Day 1 must be open. Refresh before continuing.", 409);
    const target = staffAction ? v2Text(body.userId, "Learner ID", 100, 1) : user._id;
    const group = groups.find(row => row.members.includes(target));
    need(group && await db.BubV2Enrollment.exists({ ...scope, userId: target, groupId: group._id }).session(session), "Learner is outside your assigned groups.", 404);
    const prior = await db.BubV2DiscoveryEvent.findOne({ ...scope, actorId: user._id, requestId }).session(session).lean();
    if (prior) { need(prior.payloadHash === payloadHash, "This command ID was already used for a different request.", 409); return prior.receipt; }
    const saved = await db.BubV2ContentRevision.findOne({ ...scope, contentVersion: day.contentVersion }).session(session).lean();
    need(saved, "Approved content is unavailable.", 409);
    const schedule = v2Schedule(saved.content);
    const predefined = (day.approval?.discoverySource || v2DiscoverySource(saved.content)) === V2_PREDEFINED_DISCOVERY;
    let attempt = await db.BubV2DiscoveryAttempt.findOne({ ...scope, userId: target }).session(session);
    need(!attempt || attempt.policy === V2_DISCOVERY_POLICY, "This attempt uses an unsupported saved discovery policy.", 409);
    const result = { success: true, at: now.toISOString(), contentVersion: day.contentVersion };
    let details = {};
    if (["discovery-offers","discovery-question"].includes(action) || predefined && action === "discovery-select") {
      need(predefined,"This class uses CC custom scenarios.",409);
      const induction = await db.BubV2LearnerDay.findOne({ ...scope,userId:target }).session(session).lean();
      need(induction?.sodAckAt,"Complete check-in, handbook and SOD acknowledgements first.",409);
      need(v2ClockAllowed(now >= new Date(schedule.startAt) && now < new Date(schedule.endAt)),"Genre selection is outside the class window.",409);
      const {state,bank} = await v2GenreState(db,scope,group,day,session);
      if (action === "discovery-offers") {
        need(Number.isSafeInteger(body.offerVersion) && body.offerVersion >= 0,"Supply the saved offer version.");
        if (!attempt) {
          let offer=state.offers.find(row=>row.userId===target);
          const genreIds=offerV2Genres(bank.genres,offer?.genreIds || [],state.claims);
          if (!offer || JSON.stringify(offer.genreIds)!==JSON.stringify(genreIds)) {
            if (offer) offer.genreIds=genreIds; else state.offers.push({userId:target,genreIds});
            state.markModified("offers");state.revision++;await state.save({session});
          }
        }
        result.offerVersion=state.revision;
      } else if (action === "discovery-select") {
        need(Number.isSafeInteger(body.choiceVersion) && body.choiceVersion>=0,"Supply the saved genre choice version.");
        if (attempt) need(attempt.genreId===body.genreId,"Your genre is locked. Continue with its three questions.",409);
        else {
          need(body.choiceVersion===0,"Refresh before choosing a genre.",409);
          need(state.offers.find(row=>row.userId===target)?.genreIds.includes(body.genreId),"Choose one of your seven displayed genres.",409);
          need(!state.claims.some(row=>row.genreId===body.genreId),"A teammate picked this genre. Refresh your available genres.",409);
          need(bank.genres.some(row=>row.id===body.genreId),"Choose an approved genre.");
          state.claims.push({userId:target,genreId:body.genreId,at:now});state.revision++;await state.save({session});
          attempt=new db.BubV2DiscoveryAttempt({...scope,_id:id(runId,target,"discovery"),userId:target,groupId:group._id,contentVersion:day.contentVersion,policy:V2_DISCOVERY_POLICY,
            genreId:body.genreId,bankVersion:bank.version,choiceVersion:1,changesUsed:0,draftVersion:0,reviewVersion:0,draft:{conversationUrl:"",findings:""}});
          await attempt.save({session});
        }
        result.choiceVersion=attempt.choiceVersion;
      } else {
        need(attempt && body.choiceVersion===attempt.choiceVersion,"Select and lock a genre before choosing a question.",409);
        need(!attempt.missionAckAt && !attempt.startedAt,"Your question is locked after mission acknowledgement.",409);
        const question=bank.genres.find(row=>row.id===attempt.genreId)?.questions.find(row=>row.id===body.questionId);
        need(question,"Choose one of the three questions in your locked genre.");
        if (attempt.questionChosenAt) need(attempt.scenario.id===question.id,"Your confirmed question is locked.",409);
        else { attempt.scenario=structuredClone(question);attempt.questionChosenAt=now;attempt.choiceVersion++;await attempt.save({session}); }
        result.choiceVersion=attempt.choiceVersion;
      }
      details={source:V2_PREDEFINED_DISCOVERY,bankVersion:bank.version,...(attempt ? {genreId:attempt.genreId,questionId:attempt.scenario?.id || null} : {})};
    } else if (action === "discovery-support") {
      details = { reason: v2Text(body.reason, "Technical support note", 2000, 10) };
    } else if (action === "discovery-review") {
      need(attempt?.submittedAt && attempt.submissionId === body.submissionId, "Select the saved submission before reviewing its usability.", 409);
      need(body.reviewed === true, "Confirm you independently checked the shared conversation.");
      need(["USABLE", "INACCESSIBLE", "NEEDS_CLARIFICATION"].includes(body.verdict), "Select a conversation usability status.");
      const reason = v2Text(body.reason, "Usability review note", 2000, 10);
      attempt.reviewVersion++;
      await db.BubV2DiscoveryReview.create([{ ...scope, _id: id(runId, user._id, requestId), userId: target, submissionId: attempt.submissionId,
        requestId: id(user._id, requestId), revision: attempt.reviewVersion, verdict: body.verdict, reason, actorId: user._id, at: now }], { session });
      await attempt.save({ session });
      details = { submissionId: attempt.submissionId, verdict: body.verdict };
    } else if (action === "discovery-select") {
      const induction = await db.BubV2LearnerDay.findOne({ ...scope, userId: target }).session(session).lean();
      need(induction?.sodAckAt, "Complete check-in, handbook and SOD acknowledgements first.", 409);
      need(v2ClockAllowed(now >= new Date(schedule.startAt) && now < new Date(schedule.endAt)), "Genre selection is outside the class window.", 409);
      need(saved.content.genres.some(genre => genre.id === body.genreId), "Choose one of the four approved genres.");
      need(Number.isSafeInteger(body.choiceVersion) && body.choiceVersion >= 0, "Supply the saved genre choice version.");
      if (!attempt) {
        need(body.choiceVersion === 0, "Refresh before choosing your genre.", 409);
        attempt = new db.BubV2DiscoveryAttempt({ ...scope, _id: id(runId, target, "discovery"), userId: target, groupId: group._id,
          contentVersion: day.contentVersion, policy: V2_DISCOVERY_POLICY, genreId: body.genreId, choiceVersion: 1, changesUsed: 0,
          draftVersion: 0, reviewVersion: 0, draft: { conversationUrl: "", findings: "" } });
      } else {
        need(!attempt.missionAckAt && !attempt.startedAt, "Your genre is locked after mission acknowledgement.", 409);
        need(body.choiceVersion === attempt.choiceVersion, "Your genre changed in another tab. Refresh before choosing again.", 409);
        if (attempt.genreId !== body.genreId) {
          need(attempt.changesUsed < V2_DISCOVERY_MAX_CHANGES, "Your one genre change has already been used.", 409);
          details = { previousGenreId: attempt.genreId, genreId: body.genreId };
          attempt.genreId = body.genreId; attempt.changesUsed++; attempt.choiceVersion++;
        }
      }
      if (!details.genreId) details = { genreId: body.genreId };
      result.choiceVersion = attempt.choiceVersion;
      await attempt.save({ session });
    } else {
      need(attempt, "Choose your discovery genre first.", 409);
      need(attempt.contentVersion === day.contentVersion, "This attempt belongs to a different approved revision.", 409);
      if (action === "discovery-ready") {
        need(!predefined || attempt.questionChosenAt && attempt.scenario?.id,"Choose and confirm your predefined question first.",409);
        need(body.understood === true && body.freshChat === true, "Acknowledge the mission and confirm your fresh, unpersonalised ChatGPT chat.");
        need(body.choiceVersion === attempt.choiceVersion, "Your genre changed. Refresh the mission before acknowledging it.", 409);
        if (!attempt.missionAckAt) {
          need(!attempt.startedAt && v2ClockAllowed(now >= new Date(schedule.startAt) && now < new Date(schedule.endAt)), "Mission acknowledgement is outside the class window.", 409);
          attempt.missionAckAt = now; attempt.freshChatDeclaredAt = now;
        }
        result.at = attempt.missionAckAt.toISOString();
      } else if (action === "discovery-start") {
        need(body.choiceVersion === attempt.choiceVersion, "Your genre changed. Refresh before starting.", 409);
        need(attempt.missionAckAt && attempt.freshChatDeclaredAt, "Acknowledge the mission and fresh chat readiness first.", 409);
        if (!attempt.startedAt) {
          need(!await db.BubV2ForestDiscovery.exists({ ...scope, userId: target }).session(session) && !await db.BubV2ForestResponse.exists({ ...scope, userId: target }).session(session), "Forest work has already begun. Ask staff to resolve the missing independent baseline; a fresh attempt cannot follow teaching activity.", 409);
          need(v2ClockAllowed(now >= new Date(+new Date(schedule.startAt) + 45 * 60000)), "Independent discovery opens at class minute 45.", 409);
          need(v2ClockAllowed(+now + V2_DISCOVERY_DURATION_MS <= +new Date(schedule.endAt)), "A full 90-minute discovery window is required before class ends. Ask staff to record the late-start issue.", 409);
          if (predefined) need(attempt.questionChosenAt && attempt.scenario?.id && attempt.bankVersion===day.approval.discoveryBank.version,"Confirm your question from the approved bank before starting.",409);
          else {
            const genre = saved.content.genres.find(row => row.id === attempt.genreId);
            need(genre?.scenarios.length === 3, "The approved genre must contain three scenarios.", 409);
            attempt.scenario = { ...genre.scenarios[randomInt(3)] };
          }
          attempt.startedAt = now; attempt.deadline = new Date(+now + V2_DISCOVERY_DURATION_MS);
        }
        result.startedAt = attempt.startedAt.toISOString(); result.deadline = attempt.deadline.toISOString();
      } else {
        need(attempt.startedAt, "Start discovery before saving or submitting evidence.", 409);
        const data = v2Evidence(body.data, action === "discovery-submit"), dataHash = hash(data);
        need(Number.isSafeInteger(body.draftVersion) && body.draftVersion >= 0, "Supply the saved draft version.");
        if (action === "discovery-submit") need(body.ownWork === true, "Confirm these are your own independent findings.");
        if (attempt.submittedAt) {
          need(action === "discovery-submit" && attempt.submissionHash === dataHash, "The original submission is frozen; staff can record follow-up separately.", 409);
          result.at = attempt.submittedAt.toISOString(); result.submissionId = attempt.submissionId;
        } else {
          need(v2ClockAllowed(now < attempt.deadline), "Your 90-minute discovery window has ended. Your saved draft remains available; ask MC to record a technical issue.", 409);
          const identicalDraft = action === "discovery-save" && hash(attempt.draft) === dataHash;
          need(identicalDraft || body.draftVersion === attempt.draftVersion, "A newer draft exists. Refresh it before saving; your local edits are retained.", 409);
          if (!identicalDraft) {
            attempt.draftVersion++;
            const revisionId = id(runId, target, "evidence", attempt.draftVersion);
            await db.BubV2DiscoveryRevision.create([{ ...scope, _id: revisionId, userId: target, contentVersion: day.contentVersion,
              revision: attempt.draftVersion, kind: action === "discovery-submit" ? "SUBMISSION" : "DRAFT", data, payloadHash: dataHash, at: now }], { session });
            attempt.draft = data;
            if (action === "discovery-submit") { attempt.submissionId = revisionId; attempt.submissionHash = dataHash; attempt.submittedAt = now; }
          }
          if (attempt.submissionId) result.submissionId = attempt.submissionId;
        }
        result.draftVersion = attempt.draftVersion;
      }
      await attempt.save({ session });
    }
    await db.BubV2DiscoveryEvent.create([{ ...scope, _id: id(runId, user._id, requestId), userId: target, actorId: user._id, action, requestId,
      payloadHash, details, receipt: result, at: now }], { session });
    return result;
  }, { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" }, readPreference: "primary" });
}

export async function bubV2DiscoverySnapshot(db, run, user, enrollments, now = new Date(),advanceProjection=undefined) {
  const scope = { cohortId: run.cohortId, runId: run._id, ...programme }, ids = enrollments.map(row => row.userId);
  const attempts = await db.BubV2DiscoveryAttempt.find({ ...scope, userId: { $in: ids } }).lean();
  const advance=advanceProjection===undefined?await projectV2Advance(db,run,scope,now):advanceProjection;
  const day = advance?.day || await db.BubV2Day.findOne(scope).lean();
  const saved = ["OPEN", "CLOSED"].includes(day?.state) ? await db.BubV2ContentRevision.findOne({ ...scope, contentVersion: day.contentVersion }).lean() : null;
  const schedule = saved ? v2Schedule(saved.content) : null;
  const predefined = Boolean(day?.approval?.discoverySource === V2_PREDEFINED_DISCOVERY || saved && v2DiscoverySource(saved.content) === V2_PREDEFINED_DISCOVERY);
  const bank = predefined ? day.approval?.discoveryBank : null;
  const own = playerAttempt(attempts,user._id);
  const choices = predefined && user.role === PLAYER ? await db.BubV2GenreChoices.findOne({...scope,contentVersion:day.contentVersion,groupId:enrollments[0]?.groupId}).lean() : null;
  const taken = new Set(choices?.claims.map(row=>row.genreId) || []);
  const offers = choices?.offers.find(row=>row.userId===user._id)?.genreIds || [];
  const selectedGenre = bank?.genres.find(row=>row.id===own?.genreId);
  const induction = playerInduction(await db.BubV2LearnerDay.find({ ...scope, userId: { $in: ids } }).lean());
  const cc = user.role === CC, player = user.role === PLAYER;
  const independentStartBlocked = player && Boolean(await db.BubV2ForestDiscovery.exists({ ...scope, userId: user._id }) || await db.BubV2ForestResponse.exists({ ...scope, userId: user._id }));
  const reviews = await db.BubV2DiscoveryReview.find({ ...scope, userId: { $in: ids } }).sort({ revision: -1 }).lean();
  const support = !player ? await db.BubV2DiscoveryEvent.find({ ...scope, userId: { $in: ids }, action: "discovery-support" }).sort({ at: -1, _id: -1 }).lean() : [];
  return {
    timingDisabled:v2TestingTimeActive(), serverTime: now.toISOString(), canSupport: Boolean(["OPEN", "CLOSED"].includes(day?.state) && !player && permitted(user, "game:write")), canReview: Boolean(["OPEN", "CLOSED"].includes(day?.state) && cc && permitted(user, "game:write")),
    contentVersion: day?.contentVersion || 0, opensAt: schedule ? new Date(+new Date(schedule.startAt) + 45 * 60000).toISOString() : null,
    latestStartAt: schedule ? new Date(+new Date(schedule.endAt) - V2_DISCOVERY_DURATION_MS).toISOString() : null,
    discoverySource: predefined ? V2_PREDEFINED_DISCOVERY : "CUSTOM_12",
    ...(predefined && player ? {bankVersion:bank?.version,offerVersion:choices?.revision || 0,
      offeredGenres: offers.filter(id=>!taken.has(id)).map(id=>({id,name:bank.genres.find(row=>row.id===id)?.name})),
      questionOptions: selectedGenre && !own.questionChosenAt ? selectedGenre.questions : [] } : {}),
    inductionReady: player && Boolean(induction.get(user._id)), maxChanges: predefined ? 0 : V2_DISCOVERY_MAX_CHANGES, lockAt: predefined ? "GENRE_SELECTION" : "MISSION_ACKNOWLEDGEMENT",
    canChoose: Boolean(player && day?.state === "OPEN" && induction.get(user._id) && schedule && v2ClockAllowed(now >= new Date(schedule.startAt) && now < new Date(schedule.endAt))),
    independentStartBlocked,
    canStart: Boolean(player && !independentStartBlocked && schedule && v2ClockAllowed(now >= new Date(+new Date(schedule.startAt) + 45 * 60000)) && v2ClockAllowed(+now + V2_DISCOVERY_DURATION_MS <= +new Date(schedule.endAt))),
    attempts: attempts.map(row => {
      const review = reviews.find(item => item.submissionId === row.submissionId);
      return { userId: row.userId, contentVersion: row.contentVersion, genreId: row.genreId, genreName: predefined ? bank?.genres.find(genre=>genre.id===row.genreId)?.name : undefined, questionChosenAt: row.questionChosenAt, choiceVersion: row.choiceVersion, changesUsed: row.changesUsed,
        state: v2TestingTimeActive()&&row.startedAt&&!row.submittedAt?"RUNNING":v2DiscoveryState(row, now), missionAckAt: row.missionAckAt, startedAt: row.startedAt, deadline: row.deadline,
        draftVersion: row.draftVersion, submittedAt: row.submittedAt, submissionId: row.submissionId,
        usability: review?.verdict || "PENDING", ...(player || cc ? { scenario: row.startedAt || predefined && row.questionChosenAt ? row.scenario : null, draft: row.draft } : {}),
        ...(cc ? { reviews: reviews.filter(item => item.submissionId === row.submissionId).map(item => ({ verdict: item.verdict, reason: item.reason, at: item.at })) } : {}),
      };
    }),
    support: support.map(row => ({ id: row._id, userId: row.userId, reason: row.details.reason, at: row.at })),
  };
}

function playerInduction(rows) { return new Map(rows.map(row => [row.userId, Boolean(row.sodAckAt)])); }
function playerAttempt(rows,userId) { return rows.find(row=>row.userId===userId); }
