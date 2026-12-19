import { models, connect } from "./db.js";
import { cohortOf, permitted } from "./access-scope.js";
import { runProgram, event, rosterQuery, copy } from "./week-one-store.js";
import { defaultSetup, fail } from "./day-one-rules.js";
import { SCHEDULED_BASELINE_POLICY, SCHEDULED_BASELINE_MINUTES } from "./day-one-policy.js";
import { ORIGINAL_LEVEL_ONE_WORKFLOW, originalLevelOne } from "./original-level-one.js";
import { firstPartIsOpen } from "./flight-progression.js";

// Prepare a draft; never invent curriculum approval or migrate pinned attempts.
export async function prepareOriginalLevelOne(actor, body = {}, now = new Date()) {
  if (!body || typeof body !== "object" || Array.isArray(body) || Object.keys(body).length)
    fail("Prepare Level 1 for your current college and cohort without overriding its settings.");
  await connect();
  const current = await models.User.findOne({ _id: actor?._id, active: { $ne: false } }).lean();
  if (!current || current.role !== "CENTRE_COMMAND" || cohortOf(current) !== cohortOf(actor) || !permitted(current, "game:write"))
    fail("Only Centre Command with game access can prepare the original Level 1 workflow.", 403);
  return runProgram(actor, "PREPARE_ORIGINAL_LEVEL_ONE", {}, now, async ctx => {
    const user = await models.User.findOne({ _id: actor._id, active: { $ne: false } }).session(ctx.session).lean();
    if (!user || user.role !== "CENTRE_COMMAND" || cohortOf(user) !== ctx.cohortId || !permitted(user, "game:write"))
      fail("Only Centre Command with game access can prepare the original Level 1 workflow.", 403);
    if (ctx.p.locked || ctx.p.correction || ctx.p.publications?.length || ctx.p.flightGraduation?.publications?.length)
      fail("This cohort has finalised or published results. Preserve its existing workflow.", 409);
    if (originalLevelOne(ctx.p)) return { prepared: true, alreadyPrepared: true };
    if (await models.DayOneRecord.exists({ cohortId: ctx.cohortId }).session(ctx.session) ||
        await models.WeekOneAttempt.exists({ cohortId: ctx.cohortId }).session(ctx.session))
      fail("This cohort already has learner work. Use a new cohort for the original Level 1 workflow; existing attempts and results must keep their saved rules.", 409);
    if (!await models.User.exists(rosterQuery(ctx.cohortId)).session(ctx.session))
      fail("Add at least one active player before preparing Level 1.", 409);
    let setup = await models.DayOneSetup.findById(ctx.cohortId).session(ctx.session);
    const previousDay = copy(ctx.release.days[0]);
    const previousProgram = { progressionMode: ctx.p.progressionMode, flightLaunch: ctx.p.flightLaunch };
    const base = defaultSetup();
    const saved = setup?.draft || previousDay.content || {};
    const draft = {
      ...base, ...saved,
      selectionMode: "legacy",
      durationMinutes: SCHEDULED_BASELINE_MINUTES,
      baselinePolicy: SCHEDULED_BASELINE_POLICY,
      workflowPolicy: ORIGINAL_LEVEL_ONE_WORKFLOW,
      genres: saved.genres?.length === 4 ? copy(saved.genres) : base.genres,
      rubric: base.rubric,
      rubricVersion: base.rubricVersion,
      rewardVersion: base.rewardVersion,
    };
    for (const key of ["researchGroups", "researchRoundId", "questionSelection", "bankVersion", "bankApproval"])
      delete draft[key];
    if (!setup) setup = new models.DayOneSetup({ _id: ctx.cohortId, versions: [] });
    setup.draft = draft;
    setup.released = undefined;
    setup.editVersion = (setup.editVersion || 0) + 1;
    setup.revision = (setup.revision || 0) + 1;
    setup.markModified("draft");
    await setup.save({ session: ctx.session });
    ctx.release.days[0] = { day: 1, title: "Discover", state: "DRAFT", draft };
    ctx.p.levelOneWorkflow = ORIGINAL_LEVEL_ONE_WORKFLOW;
    ctx.p.progressionMode = "SCHEDULED";
    delete ctx.p.flightLaunch;
    await event(ctx, "ORIGINAL_LEVEL_ONE_PREPARED", {
      workflow: ORIGINAL_LEVEL_ONE_WORKFLOW, previousDay, previousProgram,
      requirements: { minutes: 90, genres: 4, missions: 1, staffRelease: true },
    });
    return { prepared: true, setupRequired: true, mode: "SCHEDULED" };
  });
}

// Preserve receipts for historical launches. New runs use reviewed setup.
export async function openFirstPart(actor, body = {}, now = new Date()) {
  if (!body || typeof body !== "object" || Array.isArray(body) || Object.keys(body).length)
    fail("Prepare Level 1 for your current college and cohort without overriding its settings.");
  await connect();
  const current = await models.User.findOne({ _id: actor?._id, active: { $ne: false } }).lean();
  if (!current || current.role !== "CENTRE_COMMAND" || cohortOf(current) !== cohortOf(actor) || !permitted(current, "game:write"))
    fail("Only Centre Command with game access can prepare Level 1.", 403);
  const program = await models.WeekOneProgram.findById(cohortOf(current)).lean();
  if (firstPartIsOpen(program?.data)) return { alreadyOpen: true, legacy: true };
  return prepareOriginalLevelOne(actor, body, now);
}
