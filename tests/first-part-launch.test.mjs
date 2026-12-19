import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { connect, models } from "../lib/db.js";
import { programAction, programSnapshot } from "../lib/week-one-program.js";
import { dayOneAction, dayOneSnapshot } from "../lib/day-one.js";
import { weekOneAction, weekOneSnapshot } from "../lib/week-one.js";
import { fixtureConfig } from "./day-one-fixture.mjs";
import { fixtureRules, programFixture } from "./week-one-program-fixture.mjs";
import { ORIGINAL_LEVEL_ONE_WORKFLOW } from "../lib/original-level-one.js";
import { playerObjectives } from "../lib/player-objectives.js";
import { submissionHistory } from "../lib/submission-history.js";

test("original Level 1: reviewed setup, independent baseline, preserved retries and explicit MC/CC release", {
  skip: !process.env.TEST_MONGODB_URI, timeout: 120000,
}, async t => {
  const uri = new URL(process.env.TEST_MONGODB_URI);
  uri.pathname = `original_level_one_${Date.now()}`;
  process.env.MONGODB_URI = uri.toString();
  await connect();
  const config = fixtureConfig(), start = new Date(config.officialStart);
  const at = minute => new Date(+start + minute * 60000);
  const why = "Synthetic evidence and reason for this isolated original-baseline workflow check.";
  const cc = { _id: "cc", role: "CENTRE_COMMAND", name: "Centre Command", email: "cc@core.invalid" };
  const mc = { _id: "mc", role: "MISSION_COMMANDER", name: "Mission Commander", email: "mc@core.invalid" };
  const players = [0, 1].map(i => ({ _id: `g${i}`, role: "GAMER", name: `Player ${i}`, email: `g${i}@core.invalid`, hp: 5, energy: 3 }));
  const record = player => models.DayOneRecord.findById(`alpha:${player._id}`).lean();
  const day = async (actor, action, number, minute = 0, values = {}) => weekOneAction(actor, action, {
    ...values, day: number, revision: (await weekOneSnapshot(actor)).revision,
  }, at(minute));
  try {
    for (const model of Object.values(models)) await model.init();
    await models.Cohort.create({ _id: "alpha", name: "Original baseline", college: "Fixture", startDate: config.day, currentWeek: 1 });
    await models.User.insertMany([cc, mc, ...players, { ...cc, _id: "limited", email: "limited@core.invalid", permissions: [] }]);
    await t.test("selection is CC-only, creates hidden drafts and never invents questions or opens games", async () => {
      for (const actor of [mc, players[0], { ...players[0], role: "CENTRE_COMMAND" }, { ...cc, _id: "limited" }, { ...cc, cohortId: "other" }])
        await assert.rejects(programAction(actor, "prepare-core-level-one", {}, start), e => e.status === 403);
      assert.equal(await models.WeekOneRelease.countDocuments(), 0);
      await assert.rejects(programAction(cc, "prepare-core-level-one", { cohortId: "other" }, start), /without overriding/);
      await programAction(cc, "open-first-part", {}, start);
      const p = await models.WeekOneProgram.findById("alpha").lean();
      const release = await models.WeekOneRelease.findById("alpha").lean();
      const setup = await models.DayOneSetup.findById("alpha").lean();
      assert.equal(p.data.levelOneWorkflow, ORIGINAL_LEVEL_ONE_WORKFLOW);
      assert.equal(p.data.progressionMode, "SCHEDULED");
      assert.equal(p.data.flightLaunch, undefined);
      assert.equal(p.data.rules.length, 0);
      assert.ok(release.days.every(d => d.state === "DRAFT" && !d.content));
      assert.equal(setup.draft.durationMinutes, 90);
      assert.deepEqual(setup.draft.genres.map(g => g.name), ["Automobiles", "Nature", "Economics", "Space"]);
      assert.ok(setup.draft.genres.every(g => !g.question));
      assert.equal((await dayOneSnapshot(players[0], start)).config, null);
      await assert.rejects(dayOneAction(players[0], "clock", {}, start), /not open|not been released|not released/i);
      assert.equal(await models.ResearchSelection.countDocuments(), 0);
    });
    await t.test("CC prepares four questions; MC opens Day 1 and publishes its agenda", async () => {
      const setup = await models.DayOneSetup.findById("alpha").lean();
      await dayOneAction(cc, "release", { config: { ...setup.draft, ...config, workflowPolicy: ORIGINAL_LEVEL_ONE_WORKFLOW, selectionMode: "legacy" }, revision: setup.editVersion }, start);
      await assert.rejects(day(mc, "open", 1), /Game Rules/);
      await programAction(cc, "publish-rules", fixtureRules, start);
      await day(mc, "open", 1);
      await day(mc, "publish-agenda", 1, 0, { text: "Complete your independent research before the class and finish your EOD reflection." });
      for (const player of players) {
        await dayOneAction(player, "clock", {}, start);
        await dayOneAction(player, "genre", { genreId: "genre-1" }, start);
        await dayOneAction(player, "acknowledge", {}, start);
        await dayOneAction(player, "start", {}, at(1));
      }
      for (const player of players) {
        const saved = await record(player);
        assert.equal(saved.data.config.durationMinutes, 90);
        assert.equal(saved.data.deadline, at(91).toISOString());
        assert.equal(saved.data.genreId, "genre-1", "genres are not exclusive");
        assert.equal(saved.data.levelOne, undefined);
      }
      const objectives = await playerObjectives(players[0]);
      assert.equal(objectives[0].objective.missions.length, 1);
      assert.equal(objectives[1].unlocked, false);
    });
    await t.test("one shared link yields pending private assessment, not automatic stars or a second mission", async () => {
      await dayOneAction(players[0], "submit", { url: "https://example.invalid/original-conversation" }, at(20));
      let saved = await record(players[0]);
      assert.equal(saved.data.verification.status, "PENDING");
      assert.equal(saved.data.levelOne, undefined);
      await dayOneAction(cc, "verify", { userId: "g0", revisionId: saved.data.submissions[0].id, status: "VERIFIED", reason: why }, at(21));
      await dayOneAction(cc, "assessment", { userId: "g0", ai: Array(5).fill(2), human: Array(5).fill(4), notes: why }, at(22));
      await dayOneAction(cc, "approve", { userId: "g0" }, at(23));
      saved = await record(players[0]);
      assert.equal(saved.data.assessment.max, 33);
      assert.equal(saved.data.assessment.total, 24.75);
      assert.ok(saved.data.originalBaseline.approvedAt);
      const own = (await dayOneSnapshot(players[0], at(24))).records[0];
      assert.equal(own.assessment, undefined);
      assert.equal(own.assessmentStatus, "Approved privately");
      assert.equal((await playerObjectives(players[0]))[1].unlocked, false);
      const before = await record(players[0]);
      assert.equal((await programAction(cc, "prepare-core-level-one", {}, at(24))).alreadyPrepared, true);
      assert.deepEqual(await record(players[0]), before);
    });
    await t.test("retry charges once, archives evidence/marks, preserves earned rewards and starts 90 minutes on Begin", async () => {
      const before = await record(players[0]);
      const earned = (await dayOneSnapshot(players[0], at(25))).records[0].trophies;
      const replies = await Promise.all([0, 1].map(() => programAction(players[0], "level-retry", { day: 1, attempt: 1 }, at(25))));
      assert.ok(replies.some(r => r.alreadyRetried));
      let saved = await record(players[0]);
      assert.equal(saved.data.baselineRetry.attempt, 2);
      assert.equal(saved.data.baselineRetry.history[0].submissions[0].url, before.data.submissions[0].url);
      assert.deepEqual(saved.data.baselineRetry.history[0].assessment, before.data.assessment);
      assert.deepEqual(saved.data.originalBaseline, before.data.originalBaseline);
      assert.equal(saved.data.startedAt, undefined);
      assert.equal(saved.data.levelOne, undefined, "retry never introduces claim checks or star grading");
      assert.equal((await models.User.findById("g0").lean()).energy, 2);
      assert.equal((await dayOneSnapshot(players[0], at(25))).records[0].trophies, earned);
      await assert.rejects(programAction(players[0], "level-retry", { day: 1, attempt: 2 }, at(26)), /attempt changed/);
      await dayOneAction(players[0], "acknowledge", {}, at(26));
      await dayOneAction(players[0], "start", {}, at(27));
      saved = await record(players[0]);
      assert.equal(saved.data.deadline, at(117).toISOString());
      assert.equal(saved.data.baselineRetry.replayPending, false);
      await dayOneAction(players[0], "submit", { url: "https://example.invalid/retry-conversation" }, at(30));
      const history = await submissionHistory(cc, "g0", 1);
      assert.equal(history.attempts.length, 2);
      assert.ok(history.attempts.every(a => a.missions.length === 1));
      const privateView = JSON.stringify((await dayOneSnapshot(players[0], at(31))).records[0]);
      assert.ok(!privateView.includes('"human"') && !privateView.includes('"ai"'));
      await assert.rejects(programAction(players[0], "level-retry", { day: 1, attempt: 2 }, at(450)), /full 90-minute/);
      assert.equal((await models.User.findById("g0").lean()).energy, 2, "an unavailable timer window cannot spend energy");
    });
    await t.test("MC closes after the scheduled window and releases prepared Day 2 even with baseline marking pending", async () => {
      await programAction(cc, "prepare-day", { day: 2, content: programFixture(2) }, at(31));
      await assert.rejects(day(mc, "open", 2, 31), /Close the previous|Close the currently/);
      await assert.rejects(day(mc, "close", 1, 31), /window has not ended/);
      await day(mc, "close", 1, 480);
      await day(mc, "open", 2, 481);
      const view = await weekOneSnapshot(players[1]);
      assert.equal(view.days[1].state, "OPEN");
      assert.equal((await record(players[0])).data.assessment, null);
      assert.equal((await playerObjectives(players[1]))[1].unlocked, true);
      assert.equal((await programSnapshot(players[1], at(481))).progression.mode, "SCHEDULED");
    });
    await t.test("switching an existing historical cohort cannot rewrite learner work", async () => {
      await models.WeekOneProgram.updateOne({ _id: "alpha" }, { $unset: { "data.levelOneWorkflow": 1 } });
      const before = await record(players[0]);
      await assert.rejects(programAction(cc, "prepare-core-level-one", {}, at(482)), /already has learner work/);
      assert.deepEqual(await record(players[0]), before);
    });
  } finally {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});
