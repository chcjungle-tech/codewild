import { randomUUID } from "node:crypto";
import { missionStartBalance } from "./mission-energy.js";
import { FLIGHT_LEVEL_MINUTES } from "./flight-timing.js";
import { SCHEDULED_BASELINE_POLICY, baselineMinutes, baselineTimerPolicy, scheduledBaseline } from "./day-one-policy.js";
import { currentProgrammeStaff } from "./programme-authority.js";
import { originalLevelOne, ORIGINAL_LEVEL_ONE_WORKFLOW } from "./original-level-one.js";
import { models, connect, transaction } from "./db.js";
import { cohortOf, prepareDay, dayVisible } from "./week-one-rules.js";
import { ensureWeekOne, lockWeekOne } from "./week-one.js";
import { playerBalance, playerEnergy } from "./rules.js";
import { eodQuestions } from "./week-one-catalog.js";
import { levelOneStaffAction, reconcileLevelOne } from "./level-one.js";
import { claimCheckAnswers } from "./first-discovery-check.js";
import { scoreLevelOne } from "./level-one-rules.js";
import { newLevelOne, applySharedChatReview } from "./level-one-rules.js";
import { readSharedChat } from "./shared-chat-reader.js";
import { completionBased } from "./flight-progression.js";
import { requireWorkingDay } from "./cohort-calendar.js";
import { closeCompletedFlightLevels } from "./flight-progress-store.js";
import { scope as staffScope, permitted } from "./access-scope.js";
import {
  researchMode,
  researchConfig,
  provisionResearch,
  selectResearch,
} from "./research.js";
import {
  defaultSetup,
  validateSetup,
  fail,
  requiredText,
  threadUrl,
  baselineScore,
  desiredRewards,
  championCandidates,
  projectRecord,
  publicConfig,
  localParts,
} from "./day-one-rules.js";

const plain = (value) => JSON.parse(JSON.stringify(value));
const dayOneTransaction = (fn) =>
  transaction(fn, {
    readPreference: "primary",
    writeConcern: { w: "majority" },
  });
const scope = (cohortId) =>
  cohortId === "alpha"
    ? { $or: [{ cohortId }, { cohortId: { $exists: false } }] }
    : { cohortId };
const safeUser = (u) => ({
  _id: u._id,
  name: u.name,
  role: u.role,
  cohortId: cohortOf(u),
  ...playerBalance(u),
});
export async function activeDayOne(user, session) {
  const release = await models.WeekOneRelease.findById(cohortOf(user))
    .session(session || null)
    .lean();
  const program = await models.WeekOneProgram.findById(cohortOf(user))
    .session(session || null)
    .lean();
  return (
    release?.days[0]?.state === "OPEN" ||
    (completionBased(program?.data) && Boolean(release?.days[0]?.content))
  );
}
function permit(user, roles) {
  if (!roles.includes(user.role))
    fail("Your role cannot perform this action.", 403);
}
async function audit(user, kind, details, session, userId = user._id) {
  const event = {
    _id: randomUUID(),
    cohortId: cohortOf(user),
    userId,
    actorId: user._id,
    kind,
    createdAt: new Date(),
    details,
  };
  await models.DayOneEvent.create([event], { session });
  return event._id;
}
export async function dayOneSignIn(user) {
  await audit(user, "SIGN_IN", { role: user.role, cohortId: cohortOf(user) });
}
export async function dayOneSnapshot(user, now = new Date(), known = null) {
  await connect();
  const sharedAccess=known?.access?.user?._id===user._id && cohortOf(known.access.user)===cohortOf(user)?known.access:null;
  user = sharedAccess?.user || (await models.User.findById(user._id).lean()) || user;
  const cohortId = cohortOf(user),
    cc = user.role === "CENTRE_COMMAND",
    gamer = user.role === "GAMER";
  if(known?.cohortId!==cohortId)known=null;
  const [setup, release, program] = await Promise.all([
    models.DayOneSetup.findById(cohortId).lean(),
    known ? known.release : models.WeekOneRelease.findById(cohortId).lean(),
    known ? known.program : models.WeekOneProgram.findById(cohortId).lean(),
  ]);
  const day = release?.days[0];
  const selfPaced = completionBased(program?.data);
  const visible = dayVisible(day) || (selfPaced && Boolean(day?.content));
  if (gamer && !visible)
    return {
      user: safeUser(user),
      cohortId,
      serverTime: now,
      state: "LOCKED",
      config: null,
      records: [],
      roster: [safeUser(user)],
      events: [],
    };
  const roster = (
    await models.User.find({
      role: "GAMER",
      active: { $ne: false },
      ...scope(cohortId),
      ...(gamer ? { _id: user._id } : {}),
    })
      .select("_id name role cohortId hp energy teamId")
      .sort({ name: 1 })
      .lean()
  ).map(safeUser);
  const staffAccess = !gamer ? sharedAccess || await staffScope(user) : null;
  const raw = known?.dayOneRecords ? await known.dayOneRecords : await models.DayOneRecord.find({
    cohortId,
    ...(gamer ? { userId: user._id } : {}),
  }).lean();
  const events = await models.DayOneEvent.find({
    cohortId,
    ...(gamer ? { userId: user._id } : {}),
    ...(!cc
      ? {
          kind: {
            $nin: [
              "ASSESSMENT_SAVED",
              "BASELINE_APPROVED",
              "CHAMPION_SELECTED",
              "CHAMPION_RELEASED",
              "SETUP_SAVED",
              "GAME_RELEASED",
            ],
          },
        }
      : {}),
  })
    .select(known?.compact?"_id cohortId userId actorId kind createdAt details.reason":undefined)
    .sort({ createdAt: -1 })
    .limit(300)
    .lean();
  return plain({
    user: safeUser(user),
    cohortId,
    serverTime: now,
    state: selfPaced && visible ? "OPEN" : day?.state || "DRAFT",
    progressionMode: selfPaced ? "COMPLETION" : "SCHEDULED",
    agenda: visible ? day.agenda || null : null,
    roster,
    ...(!gamer
      ? {
          levelOneTargets: {
            members: await models.User.find({
              _id: { $in: staffAccess.userIds },
              active: { $ne: false },
            })
              .select("_id name teamId")
              .lean(),
            teams: staffAccess.teams.map((t) => ({ _id: t._id, name: t.name })),
          },
        }
      : {}),
    config: publicConfig(
      visible ? (selfPaced ? { ...day.content, durationMinutes: FLIGHT_LEVEL_MINUTES } : day.content) : gamer ? null : setup?.released,
      !gamer,
    ),
    revision: setup?.editVersion || 0,
    ...(cc
      ? {
          draft: setup?.draft || defaultSetup(),
          setupPolicy: selfPaced ? "COMPLETION" : SCHEDULED_BASELINE_POLICY,
          preparedConfig: setup?.released || null,
          needsBaselineUpgrade: Boolean(
            setup?.draft &&
            setup.draft.rubricVersion !== defaultSetup().rubricVersion,
          ),
          versions: (setup?.versions || []).map((c) => ({
            version: c.version,
            releasedAt: c.releasedAt,
          })),
          champion: setup?.champion || null,
          candidates: championCandidates(raw),
        }
      : {}),
    records: raw.map((r) =>
      projectRecord(
        r,
        user.role,
        setup?.champion,
        roster.find((person) => person._id === r.userId),
        { completion: selfPaced },
      ),
    ),
    events: cc
      ? events
      : events.map((e) => ({
          ...e,
          details: e.details?.before
            ? {
                before: projectRecord(
                  {
                    _id: e.userId,
                    userId: e.userId,
                    data: e.details.before,
                  },
                  user.role,
                  undefined, undefined, { completion: selfPaced },
                ),
                after: projectRecord(
                  {
                    _id: e.userId,
                    userId: e.userId,
                    data: e.details.after,
                  },
                  user.role,
                  undefined, undefined, { completion: selfPaced },
                ),
                reason: e.details.reason,
              }
            : e.details,
        })),
  });
}
function reconcileRewards(record, eventId, actorId, now) {
  const desired = desiredRewards(record),
    d = record.data;
  d.ledger ||= [];
  for (const [rule, amount] of Object.entries(desired)) {
    const current = d.ledger
      .filter((l) => l.rule === rule)
      .reduce((sum, l) => sum + l.amount, 0);
    if (current === amount) continue;
    d.ledger.push({
      id: randomUUID(),
      rule,
      amount: amount - current,
      eventId,
      ruleVersion: d.config.rewardVersion,
      eventTime:
        rule === "clock"
          ? d.clockAt
          : rule === "sod"
            ? d.sod?.at
            : rule === "agenda"
              ? d.agendaAcknowledgedAt
              : rule === "acknowledge"
                ? d.acknowledgedAt
                : rule === "submission"
                  ? d.submissions.at(-1)?.at
                  : d.eod?.at,
      verification:
        rule === "submission" ? d.verification?.status : "EVENT_CONFIRMED",
      actorId,
      at: now,
      reason: current
        ? "Amended eligibility; previous ledger entries retained."
        : "Qualifying Day 1 event.",
    });
  }
}
export async function dayOneAction(
  user,
  action,
  body,
  now = new Date(),
  { sharedChatReader = readSharedChat } = {},
) {
  const gamerActions = [
    "clock",
    "sod",
    "genre",
    "genre-offer",
    "question",
    "acknowledge",
    "start",
    "submit",
    "class",
    "eod",
    "response",
    "agenda-view",
    "agenda-ack",
    "draft",
    "reflection-draft",
    "claim-check-draft",
    "claim-check-start",
    "claim-check-submit",
  ];
  const ccActions = [
    "research-bank",
    "save-setup",
    "release",
    "select-champion",
    "reveal-champion",
    "verify",
    "assessment",
    "approve",
  ];
  if (gamerActions.includes(action)) permit(user, ["GAMER"]);
  else if (action === "review-link")
    permit(user, ["GAMER", "MISSION_COMMANDER", "CENTRE_COMMAND"]);
  else if (ccActions.includes(action)) permit(user, ["CENTRE_COMMAND"]);
  else if (["markers", "extend", "level-result"].includes(action))
    permit(user, ["MISSION_COMMANDER", "CENTRE_COMMAND"]);
  else fail("Unknown Day 1 action.", 404);
  if (action === "research-bank") return researchConfig({});
  const cohortId = cohortOf(user),
    at = now.toISOString();
  // Public-provider I/O happens before the transaction; retries never repeat a
  // network request while holding game locks. Recheck the revision on commit.
  let reading = null,
    expectedSubmissionId;
  if (["submit", "review-link"].includes(action)) {
    await connect();
    const targetId =
      user.role === "GAMER"
        ? user._id
        : requiredText(body.userId, "Gamer ID", 1, 100);
    if (action === "review-link" && user.role !== "GAMER") {
      const access = await staffScope(user);
      if (
        !access.userIds.includes(targetId) ||
        !permitted(access.user, "game:write")
      )
        fail("This member is outside your review scope.", 403);
    }
    const saved = await models.DayOneRecord.findById(
      `${cohortId}:${targetId}`,
    ).lean();
    if (!saved) fail("The Gamer must clock in first.", 409);
    if (action === "review-link" && scheduledBaseline(saved.data.config))
      fail("Scheduled baselines use CC link verification and private assessment, without automatic flight scoring.", 409);
    if (action === "submit" && scheduledBaseline(saved.data.config) && saved.data.deadline && now >= new Date(saved.data.deadline))
      fail("The baseline timer has ended. Saved evidence is retained; contact CC for an authorised extension.", 409);
    if (body.version !== undefined && body.version !== saved.version)
      fail("This record changed. Refresh before reviewing.", 409);
    const latest = saved.data.submissions.at(-1);
    expectedSubmissionId = latest?.id;
    if (action === "review-link" && (!latest || body.revisionId !== latest.id))
      fail("Review the current submission revision.", 409);
    if (action === "review-link" || saved.data.levelOne || dResearch(saved)) {
      if (action === "submit" && !saved.data.startedAt)
        fail("Start your research mission first.");
      const url = action === "review-link" ? latest.url : threadUrl(body.url);
      // A successful snapshot is immutable for a revision. Updated conversations
      // must be resubmitted, giving new work its actual server submission time.
      const cached =
        latest?.evidence &&
        latest.transcript &&
        latest.url === url &&
        (action === "review-link" || !body.reason);
      reading = cached
        ? { ok: true, transcript: latest.transcript, evidence: latest.evidence }
        : await sharedChatReader(url);
    }
  }
  // Always acquire the release lock before the Day 1 lock so closing and
  // participant writes cannot race, including requests from separate servers.
  await ensureWeekOne(cohortId);
  await models.DayOneSetup.updateOne(
    { _id: cohortId },
    { $setOnInsert: { revision: 0, draft: defaultSetup(), versions: [] } },
    { upsert: true },
  );
  return dayOneTransaction(async (session) => {
    const release = await lockWeekOne(cohortId, session);
    const program = await models.WeekOneProgram.findById(cohortId)
      .session(session)
      .lean();
    const selfPaced = completionBased(program?.data);
    const day =
      selfPaced && release.days[0].content
        ? {
            ...(release.days[0].toObject?.() || release.days[0]),
            state: "OPEN",
            scheduledEnd: "9999-12-31T00:00:00.000Z",
          }
        : release.days[0];
    const setup = await models.DayOneSetup.findOneAndUpdate(
      { _id: cohortId },
      { $inc: { revision: 1 } },
      { new: true, session },
    );
    if (action === "level-result") {
      if (program?.data?.locked && !program.data.correction)
        fail("Results are locked. CC must authorise an audited correction first.", 409);
      if (setup.champion?.releasedAt)
        fail("Day 1 results are locked after the winner announcement.", 409);
      const result = await levelOneStaffAction(user, body, session, now, day, setup);
      await models.WeekOneProgram.updateOne({ _id: cohortId }, { $set: { "data.signoff": null }, $inc: { version: 1 } }, { session });
      return result;
    }
    if (["save-setup", "release"].includes(action)) {
      permit(user, ["CENTRE_COMMAND"]);
      if (!selfPaced) await currentProgrammeStaff({ cohortId, session }, user._id, "CENTRE_COMMAND");
      if (body.revision !== (setup.editVersion || 0))
        fail("Setup changed in another session. Refresh before saving.", 409);
      setup.editVersion = (setup.editVersion || 0) + 1;
      if (setup.champion?.releasedAt)
        fail("This cohort has completed its Day 1 release.", 409);
      if (!body.config || typeof body.config !== "object")
        fail("Supply a game configuration.");
      const draft = plain(body.config);
      if (!draft || JSON.stringify(draft).length > 50000)
        fail("Invalid game configuration.");
      if (action === "release" && (["OPEN", "CLOSED"].includes(day.state) || day.completionPinnedAt))
        fail("An opened day is version-locked. Existing assignments and deadlines are preserved.", 409);
      if (!selfPaced && draft.selectionMode && draft.selectionMode !== "legacy")
        fail("New scheduled six-week baselines require four CC-approved configurable genres/questions. Existing bank-based assignments are preserved.");
      if (originalLevelOne(program?.data)) draft.workflowPolicy = ORIGINAL_LEVEL_ONE_WORKFLOW;
      setup.draft = draft;
      if (action === "release") {
        if (
          draft.selectionMode &&
          !["legacy", researchMode].includes(draft.selectionMode)
        )
          fail("Unknown research selection mode.");
        if (draft.selectionMode === researchMode)
          requiredText(
            draft.bankApproval,
            "Approval of all 51 research questions, including Movies, Social Media and Relationships",
            20,
            2000,
          );
        const c = validateSetup(
          draft.selectionMode === researchMode ? researchConfig(draft) : draft,
          { scheduled: !selfPaced },
        );
        c.version = Math.max(setup.released?.version || 0, ...(setup.versions || []).map(version => version.version || 0)) + 1;
        c.genres = c.genres.map((g) => ({ ...g, version: c.version }));
        if (c.selectionMode === researchMode)
          await provisionResearch(c, cohortId, session);
        c.releasedAt = at;
        const previousState = day.state;
        prepareDay(release, 1, c, user._id, at);
        release.markModified("days");
        await release.save({ session });
        await models.WeekOneEvent.create(
          [
            {
              _id: randomUUID(),
              cohortId,
              actorId: user._id,
              kind: "PREPARE",
              createdAt: now,
              details: {
                day: 1,
                previousState,
                state: "PREPARED",
                contentVersion: c.version,
              },
            },
          ],
          { session },
        );
        setup.released = c;
        setup.draft = c;
        setup.versions.push(c);
      }
      setup.markModified("draft");
      setup.markModified("released");
      await setup.save({ session });
      await audit(
        user,
        action === "release" ? "GAME_RELEASED" : "SETUP_SAVED",
        { version: setup.released?.version, config: publicConfig(draft) },
        session,
      );
      return { success: true };
    }
    if (["select-champion", "reveal-champion"].includes(action)) {
      permit(user, ["CENTRE_COMMAND"]);
      const records = await models.DayOneRecord.find({ cohortId })
        .session(session)
        .lean();
      const outstanding = records.some(
        (r) =>
          r.data.submissions?.length &&
          r.data.verification?.status !== "INACCESSIBLE" &&
          (!r.data.assessment?.approvedAt ||
            r.data.verification?.status !== "VERIFIED"),
      );
      if (outstanding)
        fail(
          "Resolve or approve every submitted baseline before selecting the Champion.",
          409,
        );
      if (day.state !== "CLOSED")
        fail("Champion selection is available after Day 1 closes.", 409);
      const candidates = championCandidates(records);
      if (action === "select-champion") {
        if (setup.champion?.releasedAt)
          fail("Champion has already been revealed.", 409);
        if (!candidates.includes(body.userId))
          fail("Choose a Gamer with the highest approved baseline.");
        const reason = requiredText(
          body.reason,
          "Champion decision reason",
          10,
          2000,
        );
        setup.champion = {
          userId: body.userId,
          reason,
          selectedBy: user._id,
          selectedAt: at,
          prompt: setup.released.championPrompt,
          revealAfter: setup.released.revealAfter,
        };
      } else {
        if (setup.champion?.releasedAt) return { success: true };
        const outcomes = await models.WeekOneProgram.findById(cohortId)
          .session(session)
          .lean();
        if (!outcomes?.data.locked || !outcomes.data.publications?.length)
          fail(
            "Research Champion release requires MC signoff and CC publication of Week 1 results.",
            409,
          );
        if (!setup.champion || !candidates.includes(setup.champion.userId))
          fail("Select and document an eligible Champion first.", 409);
        if (
          release.days[4].state !== "CLOSED" ||
          now < new Date(setup.champion.revealAfter)
        )
          fail(
            "The Champion badge and prompt stay locked until the end of Week 1.",
            409,
          );
        requiredText(body.reason, "Week 1 announcement confirmation", 10, 2000);
        setup.champion = {
          ...setup.champion,
          releasedAt: at,
          releasedBy: user._id,
          releaseReason: body.reason,
        };
      }
      setup.markModified("champion");
      await setup.save({ session });
      await audit(
        user,
        action === "select-champion"
          ? "CHAMPION_SELECTED"
          : "CHAMPION_RELEASED",
        setup.champion,
        session,
        setup.champion.userId,
      );
      return { success: true };
    }
    if (
      gamerActions.includes(action) &&
      day.state !== "OPEN" &&
      !["submit", "draft", "claim-check-draft", "claim-check-submit"].includes(action)
    )
      fail("Day 1 is not open. Closed days are read-only.", 409);
    const userId =
      user.role === "GAMER"
        ? user._id
        : requiredText(body.userId, "Gamer ID", 1, 100);
    const target = await models.User.findOne({
      _id: userId,
      role: "GAMER",
      active: { $ne: false },
      ...scope(cohortId),
    }).session(session);
    if (!target) fail("Gamer not found in your cohort.", 404);
    let record = await models.DayOneRecord.findById(
      `${cohortId}:${userId}`,
    ).session(session);
    if (action === "clock" && !record) {
      if (!day.content) fail("MC or CC has not opened the game yet.", 409);
      if (
        !selfPaced &&
        localParts(now, day.content.timeZone).day !== day.content.day
      )
        fail("Clock-in is available on the configured Day 1 date.", 409);
      record = new models.DayOneRecord({
        _id: `${cohortId}:${userId}`,
        cohortId,
        userId,
        energy: playerEnergy(target),
        initializedAt: now,
        version: 0,
        data: {
          config: plain(day.content),
          availableAt: selfPaced
            ? at
            : new Date(
                Math.max(
                  Date.parse(day.content.availableAt),
                  Date.parse(day.openedAt),
                ),
              ).toISOString(),
          submissions: [],
          ledger: [],
          ...(selfPaced || day.content.selectionMode === researchMode
            ? { levelOne: newLevelOne() }
            : {}),
        },
      });
    }
    if (!record) fail("The Gamer must clock in first.", 409);
    if (
      ["submit", "review-link"].includes(action) &&
      record.data.submissions.at(-1)?.id !== expectedSubmissionId
    )
      fail(
        "The submission changed while the shared chat was being read. Refresh and retry.",
        409,
      );
    // Research claims are idempotent even when a retried request has an old UI version.
    const researchSelection =
      dResearch(record) &&
      ["genre", "genre-offer", "question"].includes(action);
    if (
      action === "question" &&
      (!researchSelection ||
        record.data.config.questionSelection !== "PLAYER_CHOICE")
    )
      fail("This release does not allow question selection.", 409);
    if (action === "genre-offer" && !researchSelection)
      fail("This release uses the existing genre selector.", 409);
    if (
      !researchSelection &&
      body.version !== undefined &&
      body.version !== record.version
    )
      fail("This record changed. Refresh and review it before saving.", 409);
    const d = record.data,
      before = plain(d);
    if (d.questSeal && ["draft", "submit", "genre", "genre-offer", "question", "claim-check-draft", "claim-check-start", "claim-check-submit"].includes(action))
      fail("This independent baseline is sealed for Question Quest. Its submitted evidence must remain unchanged.", 409);
    if (scheduledBaseline(d.config) && user.role !== "GAMER")
      await currentProgrammeStaff({ cohortId, session }, user._id, user.role);
    if (scheduledBaseline(d.config) && ["draft", "submit"].includes(action) && d.deadline && now >= new Date(d.deadline))
      fail("The baseline timer has ended. Saved evidence is retained; contact CC for an authorised extension.", 409);
    let draftVersion;
    if (
      gamerActions.includes(action) &&
      day.state !== "OPEN" &&
      !(
        ["submit", "draft", "claim-check-draft", "claim-check-submit"].includes(action) &&
        d.extensions?.at(-1) &&
        now <= new Date(d.deadline)
      )
    )
      fail(
        "Day 1 is not open. Closed days are read-only without an authorised extension.",
        409,
      );
    const locked = Boolean(setup.champion?.releasedAt);
    if (locked && !["clock", "class"].includes(action))
      fail("Day 1 records are locked after the Week 1 announcement.", 409);
    if (action === "clock") {
      if (d.clockAt) return { success: true };
      if(completionBased(program?.data)){
        // Entering a self-paced game is separate from official school attendance.
        d.clockAt=at;
        if(d.config.selectionMode===researchMode&&!d.config.researchGroups?.some(group=>group.members.includes(userId))){
          const group={id:`player-${userId}`,members:[userId]};
          await models.ResearchSelection.create([{_id:JSON.stringify([d.config.researchRoundId,group.id]),cohortId,roundId:d.config.researchRoundId,teamId:group.id,bankVersion:d.config.bankVersion,questionSelection:d.config.questionSelection,flexibleGroup:true,members:group.members,revision:0,offers:[],assignments:[]}],{session});
          d.config.researchGroups=[...(d.config.researchGroups||[]),group];
        }
      } else {
      const schedule = await requireWorkingDay(user, now, session, true);
      const attendanceDay = selfPaced
        ? localParts(now, d.config.timeZone).day
        : d.config.day;
      const existing = await models.Attendance.findOne({
        userId,
        day: attendanceDay,
      })
        .session(session)
        .lean();
      d.clockAt = existing?.clockAt
        ? new Date(existing.clockAt).toISOString()
        : at;
      if (!schedule.uat && !schedule.configured) await models.Attendance.updateOne(
        { userId, day: attendanceDay },
        {
          $setOnInsert: {
            _id: randomUUID(),
            userId,
            day: attendanceDay,
            officialStartAt: schedule.startAt,
            cohortId: user.cohortId || "alpha", timeZone: schedule.timeZone,
            sessionState: "ACTIVE", cutoffAt: schedule.cutoffAt, checkDueAt: schedule.cutoffAt,
            sessionEvents: [{ type: "IN", at: now, source: "PLAYER" }],
            clockAt: new Date(d.clockAt),
            onTime:
              selfPaced ||
              Date.parse(d.clockAt) <= Date.parse(d.config.clockCutoff),
          },
        },
        { upsert: true, session },
      );
      }
    }
    if (action === "sod") {
      if (d.sod) return { success: true };
      d.sod = {
        text: requiredText(body.text, "Start-of-day plan", 10, 4000),
        at,
      };
      if (d.reflectionDrafts) delete d.reflectionDrafts.sod;
    }
    if (["agenda-view", "agenda-ack"].includes(action)) {
      if (!day.agenda)
        fail("The MC has not published today's agenda yet.", 409);
      if (action === "agenda-view") {
        if (d.agendaViewedAt) return { success: true };
        d.agendaViewedAt = at;
        d.agendaVersion = day.agenda.version;
      } else {
        if (d.agendaAcknowledgedAt) return { success: true };
        if (!d.agendaViewedAt)
          fail("Open and read the agenda before acknowledging it.", 409);
        d.agendaAcknowledgedAt = at;
      }
    }
    let researchResult;
    if (researchSelection) {
      const allowed =
        action === "question"
          ? ["questionId", "version"]
          : action === "genre"
            ? ["genreId", "version"]
            : ["version"];
      if (Object.keys(body).some((k) => !allowed.includes(k)))
        fail("Send only your selection and record version.");
      if (now < new Date(d.availableAt))
        fail("The challenge is not yet available.", 409);
      if (action === "genre" && typeof body.genreId !== "string")
        fail("Choose a genre.");
      if (action === "question" && typeof body.questionId !== "string")
        fail("Choose a question.");
      const result = await selectResearch(
        d.config,
        target._id,
        action === "genre" ? body.genreId : undefined,
        session,
        action === "question" ? body.questionId : undefined,
      );
      researchResult = result;
      if (["genre", "question"].includes(action) && d.researchAssignment)
        return { success: true, ...result };
      if (
        action === "genre" &&
        result.selection &&
        d.researchSelection?.genreId === result.selection.genreId
      )
        return { success: true, ...result };
      if (result.assignment) {
        d.researchAssignment ||= {
          ...result.assignment,
          bankVersion: d.config.bankVersion,
          roundId: d.config.researchRoundId,
        };
        d.genreId = result.assignment.questionId;
        d.researchOffer = [];
      } else if (result.selection) {
        const { questions, ...claim } = result.selection;
        d.researchSelection = claim;
        d.researchOffer = [];
      } else d.researchOffer = result.genres;
      if (action === "genre-offer") {
        record.markModified("data");
        await record.save({ session });
        return result;
      }
    } else if (action === "genre") {
      if (d.startedAt || d.acknowledgedAt)
        fail("Your genre is locked after challenge acknowledgement.", 409);
      if (!d.config.genres.some((g) => g.id === body.genreId))
        fail("Choose one of the four released genres.");
      d.genreId = body.genreId;
    }
    if (action === "acknowledge") {
      if (d.acknowledgedAt) return { success: true };
      if (!d.genreId)
        fail(
          d.researchSelection
            ? "Confirm your research question first."
            : "Choose a genre first.",
        );
      if (now < new Date(d.availableAt))
        fail("The challenge is not yet available.", 409);
      d.acknowledgedAt = at;
    }
    if (action === "start") {
      if (d.startedAt) return { success: true };
      if (!d.acknowledgedAt) fail("Read and acknowledge your challenge first.");
      if (scheduledBaseline(d.config) && now.getTime() + baselineMinutes(d.config) * 60000 > Date.parse(day.scheduledEnd))
        fail("A full 90-minute baseline window is required before closing. Contact CC for an approved baseline window.", 409);
      d.missionEnergy = { policy: "free-missions-v2", research: { at,
        ...await missionStartBalance(userId, session),
      } };
      d.startedAt = at;
      if (selfPaced) d.config = { ...d.config, durationMinutes: FLIGHT_LEVEL_MINUTES };
      d.timerPolicy=baselineTimerPolicy(d.config, selfPaced);
      d.deadline = new Date(
        now.getTime() + baselineMinutes(d.config) * 60000,
      ).toISOString();
      if (selfPaced) d.levelOne ||= newLevelOne();
      if (d.levelOne) { d.levelOne.replayPending = false; d.levelOne.claimCheckRequired = false; }
      if (d.baselineRetry) d.baselineRetry.replayPending = false;
    }
    if (action === "extend") {
      if (scheduledBaseline(d.config))
        await currentProgrammeStaff({ cohortId, session }, user._id, "CENTRE_COMMAND");
      const deadline = Date.parse(body.deadline);
      if (
        typeof body.deadline !== "string" ||
        !/(Z|[+-]\d{2}:\d{2})$/.test(body.deadline) ||
        !Number.isFinite(deadline) ||
        !d.startedAt ||
        deadline <=
          Math.max(
            now.getTime(),
            Date.parse(
              d.deadline ||
                new Date(Date.parse(d.startedAt) + d.config.durationMinutes * 60000).toISOString(),
            ),
          )
      )
        fail(
          "Extend a started attempt to a valid future deadline with a time-zone offset.",
        );
      (d.extensions ||= []).push({
        previousDeadline: d.deadline,
        deadline: new Date(deadline).toISOString(),
        reason: requiredText(body.reason, "Extension reason", 10, 2000),
        actorId: user._id,
        at,
      });
      d.deadline = new Date(deadline).toISOString();
    }
    if (action === "draft") {
      if (!d.startedAt) fail("Start your research mission first.", 409);
      if (body.ownerId != null && body.ownerId !== user._id)
        fail("This draft belongs to another signed-in player.", 403);
      if (typeof body.url !== "string" || body.url.length > 2000)
        fail("Draft URL must contain at most 2000 characters.");
      if (
        body.transcript != null &&
        (typeof body.transcript !== "string" || body.transcript.length > 40000)
      )
        fail("Conversation evidence must contain at most 40,000 characters.");
      if (
        d.draft?.url === body.url &&
        (body.transcript == null ||
          (d.draft?.transcript || "") === body.transcript)
      )
        return { success: true, draftVersion: d.draft.revision || 0 };
      if (
        body.draftVersion != null &&
        body.draftVersion !== (d.draft?.revision || 0)
      )
        fail(
          "This research draft changed in another tab. Copy your unsaved link before reopening the saved draft.",
          409,
        );
      draftVersion = (d.draft?.revision || 0) + 1;
      d.draft = {
        url: body.url,
        transcript: body.transcript ?? d.draft?.transcript ?? "",
        savedAt: at,
        revision: draftVersion,
      };
    }
    if (["claim-check-start", "claim-check-draft", "claim-check-submit"].includes(action)) {
      if(body.ownerId !== user._id) fail("This claim check belongs to another player.",403);
      const current = d.submissions.at(-1);
      if(!d.levelOne?.claimCheckRequired || !current || current.id!==body.researchRevisionId || d.verification?.revision!==current.id || d.verification?.status!=="VERIFIED" || !scoreLevelOne({...d,levelOne:{...d.levelOne,claimCheckRequired:false}},current).completed)
        fail("Complete the research mission before checking a claim.",409);
      if (["mission-start-v1", "free-missions-v2"].includes(d.missionEnergy?.policy)) {
        if (action === "claim-check-start" && !d.missionEnergy.claim) {
          d.missionEnergy.claim = { at,
            ...await missionStartBalance(userId, session),
          };
        } else if (!d.missionEnergy.claim)
          fail("Start Mission 2 before saving your claim check.", 409);
      }
      if (action !== "claim-check-start") {
      const old=d.claimCheckDraft;
      const answers=claimCheckAnswers(body.answers,action==="claim-check-submit");
      if(action==="claim-check-draft" && old?.researchRevisionId===current.id && JSON.stringify(old.answers)===JSON.stringify(answers))return {success:true,draftVersion:old.revision};
      if(body.draftVersion!==(old?.revision||0))fail("Your claim check changed in another tab. Reopen the saved check before editing.",409);
      if(action==="claim-check-submit" && d.claimCheck?.researchRevisionId===current.id && JSON.stringify(claimCheckAnswers(d.claimCheck))===JSON.stringify(answers))return {success:true};
      if(action==="claim-check-draft") {
        draftVersion=(old?.revision||0)+1;
        d.claimCheckDraft={answers,revision:draftVersion,researchRevisionId:current.id,savedAt:at};
      } else {
        d.claimCheck={...answers,researchRevisionId:current.id,at};
        d.levelOne.automatic=scoreLevelOne(d,current);
        d.levelOne.automatic.checkedAt=at;
      }
      }
    }
    if (action === "reflection-draft") {
      if (body.ownerId !== user._id)
        fail("This draft belongs to another signed-in player.", 403);
      if (!["sod", "eod"].includes(body.kind))
        fail("Choose a SOD or EOD draft.");
      if (d[body.kind])
        fail("This reflection has already been submitted.", 409);
      const limit = body.kind === "sod" ? 4000 : 6000;
      if (typeof body.text !== "string" || body.text.length > limit)
        fail(`Draft text must contain at most ${limit} characters.`);
      d.reflectionDrafts ||= {};
      const old = d.reflectionDrafts[body.kind];
      const mode = body.mode === "VOICE" ? "VOICE" : "TEXT";
      if (
        body.answers != null &&
        (body.kind !== "eod" ||
          !Array.isArray(body.answers) ||
          body.answers.length !== eodQuestions[1].length ||
          body.answers.some((v) => typeof v !== "string" || v.length > 2000))
      )
        fail("Save one draft answer for each EOD prompt.");
      if (
        old?.text === body.text &&
        old?.mode === mode &&
        JSON.stringify(old?.answers) === JSON.stringify(body.answers)
      )
        return { success: true, draftVersion: old.revision };
      if (body.draftVersion !== (old?.revision || 0))
        fail(
          "This draft changed in another tab. Reopen the saved reflection before editing.",
          409,
        );
      draftVersion = (old?.revision || 0) + 1;
      d.reflectionDrafts[body.kind] = {
        text: body.text,
        mode,
        savedAt: at,
        revision: draftVersion,
        ...(body.answers ? { answers: body.answers } : {}),
      };
    }
    if (action === "submit") {
      if (!d.startedAt) fail("Start your research mission first.");
      // Restore the single research mission for older flight packs on submission.
      // Historical attempts without the mission energy policy keep their rules.
      if (selfPaced && ["mission-start-v1", "free-missions-v2"].includes(d.missionEnergy?.policy) && !d.levelOne)
        d.levelOne = newLevelOne();
      const url = threadUrl(body.url);
      if (
        body.transcript != null &&
        (typeof body.transcript !== "string" || body.transcript.length > 40000)
      )
        fail("Conversation evidence must contain at most 40,000 characters.");
      const transcript = reading?.ok
        ? reading.transcript
        : reading
          ? ""
          : (body.transcript || "").trim();
      if (
        d.submissions.at(-1)?.url === url &&
        (d.submissions.at(-1)?.transcript || "") === transcript &&
        (!reading || d.levelOne?.automatic) &&
        (!body.reason || body.reason === d.submissions.at(-1)?.reason)
      )
        return { success: true };
      const reason = d.submissions.length
        ? requiredText(body.reason, "Link revision reason", 10, 2000)
        : "Initial submission";
      d.submissions.push({
        id: randomUUID(),
        url,
        ...(transcript ? { transcript } : {}),
        at,
        reason,
        actorId: user._id,
        configVersion: d.config.version,
        late:
          now >
          new Date(
            d.deadline ||
              Date.parse(d.startedAt) + d.config.durationMinutes * 60000,
          ),
      });
      d.verification = {
        status: "PENDING",
        revision: d.submissions.at(-1).id,
      };
      d.draft = null;
      d.assessment = null;
      if (reading)
        applySharedChatReview(d, d.submissions.at(-1), reading, now, {
          clearReopen: true,
        });
    }
    if (action === "review-link") {
      const current = d.submissions.at(-1);
      if (!current || current.id !== body.revisionId)
        fail("Review the current submission revision.", 409);
      if (
        reading.ok &&
        current.evidence?.sha256 === reading.evidence.sha256 &&
        d.levelOne?.automatic?.revisionId === current.id
      )
        return { success: true };
      applySharedChatReview(d, current, reading, now);
    }
    if (action === "class") {
      if (d.classAt) return { success: true };
      d.classAt = at;
    }
    if (action === "eod") {
      if (d.eod) return { success: true };
      d.eod = {
        text: requiredText(body.text, "End-of-day reflection", 10, 6000),
        mode: body.mode === "VOICE" ? "VOICE" : "TEXT",
        at,
      };
      if (d.reflectionDrafts) delete d.reflectionDrafts.eod;
    }
    if (action === "response") {
      const text = requiredText(body.text, "Workplace response", 20, 2000);
      if (d.responses?.at(-1)?.text === text) return { success: true };
      d.responses = [...(d.responses || []), { text, at, actorId: user._id }];
    }
    if (action === "verify") {
      const current = d.submissions.at(-1);
      if (!current || body.revisionId !== current.id)
        fail("Review the current submission revision.", 409);
      if (!["VERIFIED", "INACCESSIBLE"].includes(body.status))
        fail("Choose accessible or inaccessible.");
      d.verification = {
        status: body.status,
        revision: current.id,
        actorId: user._id,
        at,
        reason: requiredText(body.reason, "Verification note", 10, 2000),
      };
      if (
        body.status === "VERIFIED" &&
        !d.firstQualifyingSubmissionAt &&
        Date.parse(current.at) >= Date.parse(d.startedAt) &&
        Date.parse(current.at) <=
          Date.parse(
            d.deadline ||
              new Date(
                Date.parse(d.startedAt) + d.config.durationMinutes * 60000,
              ).toISOString(),
          )
      )
        d.firstQualifyingSubmissionAt = current.at;
      if (body.status !== "VERIFIED") d.assessment = null;
    }
    if (action === "assessment") {
      if (d.verification?.status !== "VERIFIED")
        fail("Verify link access before entering ratings.", 409);
      const score = baselineScore(body.ai, body.human, d.config.rubric);
      d.assessment = {
        ...score,
        ai: body.ai,
        human: body.human,
        revisionId: d.submissions.at(-1).id,
        rubricVersion: d.config.rubricVersion,
        version: (d.assessment?.version || 0) + 1,
        actorId: user._id,
        at,
        notes: requiredText(
          body.notes,
          "Assessment evidence / reason",
          10,
          4000,
        ),
      };
    }
    if (action === "approve") {
      if (
        !d.assessment ||
        d.verification?.status !== "VERIFIED" ||
        d.assessment.revisionId !== d.submissions.at(-1)?.id
      )
        fail("Save a verified assessment of the current link first.", 409);
      if (d.assessment.approvedAt) return { success: true };
      d.assessment = {
        ...d.assessment,
        approvedAt: at,
        approvedBy: user._id,
      };
      d.originalBaseline ||= plain(d.assessment);
    }
    if (action === "markers") {
      if (
        !["sod", "eod", "acknowledged", "usefulResponse"].includes(
          body.marker,
        ) ||
        typeof body.value !== "boolean"
      )
        fail("Choose a valid behaviour marker.");
      requiredText(body.reason, "Override reason", 10, 2000);
      d.markerOverrides = { ...d.markerOverrides, [body.marker]: body.value };
    }
    if (
      ["submit", "review-link", "verify", "assessment", "approve"].includes(
        action,
      ) &&
      setup.champion
    ) {
      setup.champion = null;
      setup.markModified("champion");
      await setup.save({ session });
    }
    const kind =
      action === "assessment"
        ? "ASSESSMENT_SAVED"
        : action === "approve"
          ? "BASELINE_APPROVED"
          : action.toUpperCase();
    const eventId = await audit(
      user,
      kind,
      { before, after: plain(d), reason: body.reason },
      session,
      userId,
    );
    reconcileRewards(record, eventId, user._id, at);
    await reconcileLevelOne(record, user, session, now);
    // Autosaving a URL must not invalidate the learner's submission form.
    if (!["draft", "reflection-draft", "claim-check-draft"].includes(action)) record.version += 1;
    record.markModified("data");
    await record.save({ session });
    if (
      ["submit", "review-link", "verify", "claim-check-submit"].includes(action) &&
      (await closeCompletedFlightLevels(
        cohortId,
        release,
        program?.data,
        session,
        now,
      ))
    )
      await release.save({ session });
    return {
      success: true,
      ...(researchResult || {}),
      ...(draftVersion ? { draftVersion } : {}),
    };
  });
}
function dResearch(record) {
  return record.data.config.selectionMode === researchMode;
}
