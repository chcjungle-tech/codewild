import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { connect, models } from "../lib/db.js";
import { academyLevels } from "../lib/academy-curriculum.js";
import { buildAcademyMap, defaultPhaseTwoTrail } from "../lib/academy-map.js";
import {
  academyMapSnapshot,
  scopedAcademyMap,
} from "../lib/academy-map-store.js";
import { academyAction } from "../lib/academy.js";
import { foundationReference } from "../lib/academy-foundation-project.js";
import { chooseGaps, referencePuzzle } from "../lib/academy-puzzles.js";
import { pilotFixture } from "./academy-fixture.mjs";
import { saveMapLayout, mapLayoutSnapshot } from "../lib/mission-map-store.js";
import {approveFixtureLevel} from "./academy-review-fixture.mjs";
import { workflowGuidance } from "../lib/workflow-guidance.js";
import { playerMapLevels } from "../lib/player-map-levels.js";

test("the real map presents ten sequential full-stack levels and never leaks repair answers or source", () => {
  const user = { _id: "p", teamId: "t" },
    fresh = buildAcademyMap(user, null);
  assert.equal(fresh.length, 10);
  assert.equal(fresh[0].state, "AVAILABLE");
  assert.equal(fresh[1].state, "LOCKED");
  assert.equal(fresh.at(-1).name, "Administration and release");
  assert.equal(fresh[2].name, "Membership and onboarding");
  assert.ok(fresh.slice(3).every(level => level.released === true && !level.canOpen),"Published modules still require previous-level clearance");
  const works = Array.from({ length: 5 }, (_, slot) => ({
    _id: `w${slot}`,
    userId: "p",
    slot,
    level: 1,
    core: true,
    state: "ACCEPTED",
    answers: { secret: "Do not send repair code to the map" },
    evidence: { files: { "secret.js": "Private source" } },
  }));
  const progress = buildAcademyMap(
    user,
    { teamId: "t", definition: { levels: academyLevels } },
    works,
  );
  assert.equal(progress[0].state, "CLEARED");
  assert.equal(progress[1].state, "AVAILABLE");
  assert.equal(progress[2].state, "LOCKED");
  assert.equal(progress[0].acceptedTasks, 5);
  assert.ok(!JSON.stringify(progress).includes("Do not send"));
  assert.ok(!JSON.stringify(progress).includes("Private source"));
  assert.equal(progress[0].lesson, undefined);
  const guidance = workflowGuidance({
    user: { ...user, role: "GAMER" },
    academyMap: progress,
    tasks: [],
  });
  assert.ok(
    JSON.stringify(guidance).includes("dashboard?phase2=fullstack&level=2"),
  );
  assert.deepEqual(
    playerMapLevels({ academyMap: progress, projectLevels: [] }).map((l) => [
      l._id,
      l.state,
    ]),
    progress.map((l) => [l._id, l.state]),
  );
});
test("saved expeditions retain their trail while new and already-started full-stack games use the ten-level trail", () => {
  assert.equal(defaultPhaseTwoTrail({}), "academy");
  const ongoing = { alumniMap: [{ sprintId: "old", state: "ACTIVE" }] };
  assert.equal(defaultPhaseTwoTrail(ongoing), "legacy");
  assert.equal(
    defaultPhaseTwoTrail({ ...ongoing, academyMap: [{ state: "ACTIVE" }] }),
    "academy",
  );
  assert.equal(
    defaultPhaseTwoTrail({
      alumniMap: [{ sprintId: "old", state: "CLEARED" }],
    }),
    "legacy",
    "Completed sprint history remains on its saved programme rather than being reassigned",
  );
  assert.equal(
    defaultPhaseTwoTrail({ projectAttempts: [{ status: "ACTIVE" }] }),
    "legacy",
  );
});

test(
  "entering a map level atomically starts or resumes the same saved attempt without altering old games or positions",
  { skip: !process.env.TEST_MONGODB_URI, timeout: 120000 },
  async () => {
    const uri = new URL(process.env.TEST_MONGODB_URI);
    uri.pathname = `phase2map_${Date.now()}`;
    process.env.MONGODB_URI = uri.toString();
    await connect();
    try {
      const { cc, mc, otherMC, gamers, teams } = await pilotFixture(1),
        teamId = teams[0].id;
      await models.ProjectAttempt.create({
        _id: "old-project",
        teamId,
        levelId: "project_1",
        status: "ACTIVE",
        version: 4,
        dueAt: new Date("2026-12-20T10:00:00Z"),
        definitionSnapshot: { name: "Original project", version: 1 },
      });
      await models.PilotSprint.create({
        _id: "old-sprint",
        cohortId: "alpha",
        state: "ACTIVE",
        version: 8,
        data: {
          number: 1,
          teams: [{ teamId, members: gamers.map((g) => g._id), kickoff: true }],
          dueAt: "2026-12-15T10:00:00Z",
        },
      });
      await models.TeamLab.create({
        _id: "old-code",
        cohortId: "alpha",
        teamId,
        version: 3,
        files: [{ path: "src/App.jsx", content: "Keep my original code" }],
      });
      const original = JSON.stringify(
        await Promise.all([
          models.ProjectAttempt.findById("old-project").lean(),
          models.PilotSprint.findById("old-sprint").lean(),
          models.TeamLab.findById("old-code").lean(),
        ]),
      );
      await saveMapLayout(cc, {
        revision: 0,
        positions: {
          "alumni-sprint-1": { x: 620, y: 35 },
          "academy-1": { x: 240, y: 65 },
        },
      });
      await assert.rejects(
        academyAction(gamers[0], { action: "ENTER_LEVEL", teamId, level: 2 }),
        (e) => e.status === 409,
      );
      assert.equal(
        await models.AcademyEnrollment.countDocuments(),
        0,
        "A rejected skip must not create a new course or project",
      );
      await assert.rejects(
        scopedAcademyMap(otherMC, teamId),
        (e) => e.status === 403,
      );
      const first = await academyMapSnapshot(gamers[0]);
      assert.equal(first.length, 10);
      assert.equal(first[0].canOpen, true);
      await academyAction(gamers[0], {
        action: "ENTER_LEVEL",
        teamId,
        level: 1,
      });
      assert.equal(await models.AcademyEnrollment.countDocuments(), 1);
      assert.equal(
        await models.AcademyWork.countDocuments({ teamId, level: 1 }),
        25,
      );
      let work = await models.AcademyWork.findOne({
        teamId,
        level: 1,
        userId: gamers[0]._id,
      }).lean();
      const files = foundationReference(work).files;
      await academyAction(gamers[0], {
        action: "SAVE_REPAIR",
        teamId,
        workId: work._id,
        version: work.version,
        files,
      });
      const saved = JSON.stringify(
        await models.AcademyWork.findById(work._id).lean(),
      );
      await academyAction(gamers[0], {
        action: "ENTER_LEVEL",
        teamId,
        level: 1,
      });
      assert.equal(
        JSON.stringify(await models.AcademyWork.findById(work._id).lean()),
        saved,
        "Resume must keep the same individual source, seed, role and version",
      );
      assert.equal(
        (await scopedAcademyMap(mc, teamId)).levels[0].state,
        "ACTIVE",
      );
      assert.equal(
        (await scopedAcademyMap(gamers[0], teamId)).levels[1].state,
        "LOCKED",
      );
      for (const row of await models.AcademyWork.find({
        teamId,
        level: 1,
      }).sort({taskIndex:1,slot:1}).lean()) {
        const player = gamers.find((g) => g._id === row.userId);
        await academyAction(player, {
          action: "SUBMIT",
          teamId,
          workId: row._id,
          version: row.version,
          files: foundationReference(row).files,
          evidence: {
            explanation:
              "This line restores the labelled input and correct accessible screen structure.",
          },
        });
      }
      assert.equal((await academyMapSnapshot(gamers[0]))[0].state,"REVIEW");
      assert.equal((await academyMapSnapshot(gamers[0]))[1].state,"LOCKED");
      await approveFixtureLevel(mc,teamId,1);
      const updated = await academyMapSnapshot(gamers[0]);
      assert.equal(updated[0].state, "CLEARED");
      assert.equal(updated[1].state, "AVAILABLE");
      await academyAction(gamers[0], {
        action: "ENTER_LEVEL",
        teamId,
        level: 2,
      });
      assert.equal((await academyMapSnapshot(gamers[0]))[1].state, "ACTIVE");
      await saveMapLayout(cc, {
        revision: 1,
        positions: {
          ...(await mapLayoutSnapshot(cc)).positions,
          "academy-2": { x: 900, y: 25 },
        },
      });
      assert.deepEqual(
        (await mapLayoutSnapshot(cc)).positions["alumni-sprint-1"],
        { x: 620, y: 35 },
      );
      assert.equal(
        JSON.stringify(
          await Promise.all([
            models.ProjectAttempt.findById("old-project").lean(),
            models.PilotSprint.findById("old-sprint").lean(),
            models.TeamLab.findById("old-code").lean(),
          ]),
        ),
        original,
      );
    } finally {
      await mongoose.disconnect();
    }
  },
);
