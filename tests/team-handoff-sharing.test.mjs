import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import { connect, models } from "../lib/db.js";
import { pilotFixture, sprintConfig } from "./academy-fixture.mjs";
import { teamMembershipChange } from "../lib/team-membership.js";
import { pilotAction, pilotSnapshot } from "../lib/pilot-engine.js";
import { recordTeamContribution } from "../lib/team-contributions.js";
import { projectAction } from "../lib/projects.js";
import {
  sprintContributor,
  projectContributor,
} from "../lib/shared-team-work.js";
import {
  projectMissionProgress,
  sprintMissionProgress,
} from "../lib/mission-experience.js";

test("shared access follows current active membership rather than the handoff's old roster", () => {
  const task = {
    teamId: "team",
    userId: "owner",
    assigneeId: "owner",
    sharedWithTeam: true,
    data: { sharedWithTeam: true, collaboratorIds: ["old"] },
  };
  const player = { _id: "new", teamId: "team", role: "GAMER", active: true };
  assert.ok(sprintContributor(task, player));
  assert.ok(projectContributor(task, player));
  assert.equal(
    projectMissionProgress(
      { tasks: [{}] },
      { teamId: "team" },
      [{ ...task, status: "In Progress" }],
      player._id,
    ).nextTask.teamId,
    "team",
  );
  assert.equal(
    sprintMissionProgress(
      null,
      [{ ...task, state: "Working" }],
      player._id,
      "team",
    ).nextTask.teamId,
    "team",
  );
  for (const user of [
    { ...player, active: false },
    { ...player, teamId: "other" },
    { ...player, role: "MISSION_COMMANDER" },
    { ...player, _id: "owner", active: false },
    { ...player, _id: "owner", teamMembershipStatus: "DISCONTINUED" },
  ]) {
    assert.equal(sprintContributor(task, user), false);
    assert.equal(projectContributor(task, user), false);
  }
});

test(
  "deadline preview and shared handoff are atomic, bounded, attributed and sealed",
  { skip: !process.env.TEST_MONGODB_URI, timeout: 120000 },
  async () => {
    const uri = new URL(process.env.TEST_MONGODB_URI);
    uri.pathname = `shared_handoff_${Date.now()}`;
    process.env.MONGODB_URI = uri.toString();
    await connect();
    try {
      const { cc, mc, gamers, teams } = await pilotFixture(1),
        teamId = teams[0].id,
        now = new Date("2026-11-10T10:00:00Z");
      const pilot = (user, action, body = {}, actionTime = now) =>
        pilotAction(user, action, { ...body, requestId: randomUUID() }, actionTime);
      // Load the fixture on its actual Saturday preview date. The handoff
      // remains on Tuesday; it must not bypass the current schedule guard.
      const previewAt = new Date("2026-11-07T07:00:00Z");
      await pilot(cc, "draft", { config: sprintConfig(teams, mc) }, previewAt);
      await pilot(cc, "approve", {
        reason: "Approve fictional shared handoff fixture",
      }, previewAt);
      await pilot(cc, "load", {
        reason: "Load fictional shared handoff fixture",
      }, previewAt);
      const sprint = await models.PilotSprint.findOne().lean();
      await models.PilotSprint.updateOne(
        { _id: sprint._id },
        { $set: { state: "ACTIVE", "data.teams.0.kickoff": true } },
      );
      const card = await models.PilotTask.findOne({
        userId: gamers[0]._id,
      }).lean();
      const expired = "2026-11-09T10:00:00.000Z",
        extended = "2026-11-16T10:00:00.000Z";
      await models.PilotTask.updateOne(
        { _id: card._id },
        {
          $set: {
            "data.dueAt": expired,
            "data.savedDraft": "Keep this implementation",
            "data.depends": [],
          },
        },
      );
      await models.ProjectAttempt.create({
        _id: "project",
        teamId,
        levelId: "project_1",
        status: "ACTIVE",
        dueAt: new Date("2026-12-01T10:00:00Z"),
        startedAt: now,
      });
      await models.Task.create({
        _id: "project-task",
        teamId,
        projectAttemptId: "project",
        assigneeId: gamers[0]._id,
        title: "Shared implementation",
        status: "In Progress",
        dueAt: new Date(expired),
        submissionSummary: "Keep saved notes",
        evidenceReferences: ["saved-reference"],
      });
      const before = JSON.stringify(
        await models.Task.findById("project-task").lean(),
      );
      const body = {
        teamId,
        userId: gamers[0]._id,
        action: "DISCONTINUE",
        reason: "Fictional discontinuation with shared work",
        preview: true,
      };
      const initial = await teamMembershipChange(mc, body, now);
      const deadlines = {
        [`SPRINT:${card._id}`]: extended,
        "PROJECT:project-task": extended,
      };
      await assert.rejects(
        teamMembershipChange(
          mc,
          { ...body, preview: false, token: initial.token, deadlines },
          now,
        ),
        (e) => e.status === 403,
      );
      await assert.rejects(
        teamMembershipChange(cc, { ...body, preview: false, token: initial.token, deadlines }, now),
        (e) => e.status === 409,
        "CC must obtain its own current preview; an MC recommendation token is not an approval",
      );
      assert.equal(
        JSON.stringify(await models.Task.findById("project-task").lean()),
        before,
      );
      for (const bad of [
        { "PROJECT:foreign": extended },
        { "PROJECT:project-task": expired },
        { "PROJECT:project-task": "2026-11-11T10:00:00" },
      ]) {
        await assert.rejects(
          teamMembershipChange(mc, { ...body, deadlines: bad }, now),
        );
      }
      const ccLater = await teamMembershipChange(
        cc,
        {
          ...body,
          deadlines: { [`SPRINT:${card._id}`]: "2026-11-16T10:00:00Z" },
        },
        now,
      );
      assert.equal(ccLater.moves.find((m) => m.id === card._id).maxDueAt, null);
      const mcLater = await teamMembershipChange(
        mc,
        {
          ...body,
          deadlines: { [`SPRINT:${card._id}`]: "2026-11-16T10:00:00Z" },
        },
        now,
      );
      assert.equal(
        mcLater.moves.find((m) => m.id === card._id).newDueAt,
        "2026-11-16T10:00:00.000Z",
      );
      const preview = await teamMembershipChange(
        cc,
        { ...body, deadlines },
        now,
      );
      assert.equal(
        preview.moves.find((m) => m.id === card._id).newDueAt,
        extended,
      );
      assert.equal(
        preview.moves.find((m) => m.id === card._id).sharedWith.length,
        4,
      );
      assert.equal(
        JSON.stringify(await models.Task.findById("project-task").lean()),
        before,
      );
      await teamMembershipChange(
        cc,
        { ...body, preview: false, deadlines, token: preview.token },
        now,
      );
      let project = await models.Task.findById("project-task").lean(),
        work = await models.PilotTask.findById(card._id).lean();
      assert.equal(project.sharedWithTeam, true);
      assert.equal(project.dueAt.toISOString(), extended);
      assert.equal(project.submissionSummary, "Keep saved notes");
      assert.equal(project.dueHistory.length, 1);
      assert.equal(project.deadlineChecked, false);
      assert.equal(work.data.sharedWithTeam, true);
      assert.equal(work.data.dueAt, extended);
      assert.equal(work.data.savedDraft, "Keep this implementation");
      assert.equal(
        (await models.ProjectAttempt.findById("project")).dueAt.toISOString(),
        "2026-12-01T10:00:00.000Z",
      );
      assert.equal(
        (await models.PilotSprint.findById(sprint._id)).data.dueAt,
        sprint.data.dueAt,
      );
      for (const player of gamers.slice(1)) {
        const current = await models.User.findById(player._id).lean();
        project = await models.Task.findById("project-task").lean();
        await recordTeamContribution(
          current,
          {
            taskId: project._id,
            version: project.workVersion,
            summary: `Built and tested shared work by ${player._id}`,
            evidenceReferences: [`https://example.invalid/${player._id}`],
          },
          now,
        );
      }
      project = await models.Task.findById("project-task").lean();
      assert.equal(project.contributionHistory.length, 4);
      const simultaneous = await Promise.allSettled(
        gamers.slice(1, 3).map((player) =>
          recordTeamContribution(
            player,
            {
              taskId: project._id,
              version: project.workVersion,
              summary: "A concurrent teammate adds independently verified work",
              evidenceReferences: ["https://example.invalid/concurrent"],
            },
            now,
          ),
        ),
      );
      assert.equal(
        simultaneous.filter((result) => result.status === "fulfilled").length,
        1,
      );
      assert.ok(
        simultaneous.some(
          (result) =>
            result.status === "rejected" && result.reason.status === 409,
        ),
      );
      project = await models.Task.findById("project-task").lean();
      assert.equal(project.contributionHistory.length, 5);
      await assert.rejects(
        recordTeamContribution(
          gamers[0],
          {
            taskId: project._id,
            version: project.workVersion,
            summary: "Former member must not change this task",
            evidenceReferences: ["test-reference"],
          },
          now,
        ),
        (e) => e.status === 403,
      );
      await assert.rejects(
        recordTeamContribution(
          gamers[2],
          {
            taskId: project._id,
            version: 0,
            summary: "Stale page cannot overwrite a contribution",
            evidenceReferences: ["test-reference"],
          },
          now,
        ),
        (e) => e.status === 409,
      );
      const helper = gamers.find(
        (p) => p._id !== project.assigneeId && p._id !== gamers[0]._id,
      );
      await projectAction(helper, "task", {
        taskId: project._id,
        workVersion: project.workVersion,
        status: "Review",
        submissionSummary:
          "Team implementation verified with every contribution retained",
        evidenceReferences: ["team-test-reference"],
      });
      project = await models.Task.findById(project._id).lean();
      assert.equal(project.submittedBy, helper._id);
      assert.equal(project.contributionHistory.length, 5);
      await assert.rejects(
        recordTeamContribution(
          helper,
          {
            taskId: project._id,
            version: project.workVersion,
            summary: "Submitted work must stay sealed for review",
            evidenceReferences: ["test-reference"],
          },
          now,
        ),
        (e) => e.status === 409,
      );
      await assert.rejects(
        projectAction(helper, "task", {
          taskId: project._id,
          workVersion: project.workVersion,
          status: "Review",
          submissionSummary: "Duplicate submission must not go through",
          evidenceReferences: ["test-reference"],
        }),
        (e) => e.status === 409,
      );
      work = await models.PilotTask.findById(card._id).lean();
      const partner = gamers.find(
        (p) => p._id !== work.userId && p._id !== gamers[0]._id,
      );
      await pilot(partner, "task", {
        taskId: work._id,
        cardVersion: work.version,
        next: "Working",
      });
      await assert.rejects(
        pilot(partner, "task", {
          taskId: work._id,
          cardVersion: work.version,
          evidence: "https://example.invalid/stale",
          summary: "Stale contribution must be rejected",
        }),
        (e) => e.status === 409,
      );
      for (const player of gamers.slice(1)) {
        work = await models.PilotTask.findById(card._id).lean();
        await pilot(player, "task", {
          taskId: work._id,
          cardVersion: work.version,
          evidence: `https://example.invalid/${player._id}`,
          summary: "Built and verified one part of the shared implementation",
        });
      }
      work = await models.PilotTask.findById(card._id).lean();
      assert.equal(work.data.evidence.length, 4);
      await pilot(partner, "task", {
        taskId: work._id,
        cardVersion: work.version,
        stage: 0,
        complete: true,
        note: "Investigated the scenario and captured implementation evidence",
      });
      const review = await models.PilotReview.findOne({
        "data.taskId": work._id,
        state: "PENDING",
      }).lean();
      assert.equal(review.data.reviewerId, mc._id);
      work = await models.PilotTask.findById(card._id).lean();
      await models.PilotTask.updateOne(
        { _id: work._id },
        {
          $set: {
            "data.stages": work.data.stages.map((s) => ({
              ...s,
              state: "Complete",
              review: "OK",
            })),
          },
        },
      );
      work = await models.PilotTask.findById(card._id).lean();
      await pilot(partner, "task", {
        taskId: work._id,
        cardVersion: work.version,
        next: "In Review",
      });
      const final = await models.PilotTask.findById(card._id).lean();
      assert.equal(final.data.submittedBy, partner._id);
      assert.equal(final.state, "In Review");
      await assert.rejects(
        pilot(partner, "task", {
          taskId: work._id,
          cardVersion: final.version,
          evidence: "https://example.invalid/sealed",
          summary: "Cannot edit a shared submitted task",
        }),
        (e) => e.status === 409,
      );
      await assert.rejects(
        pilotSnapshot(gamers[0], now, sprint._id),
        (e) => e.status === 401,
      );
      assert.equal(
        await models.Task.countDocuments({ _id: "project-task" }),
        1,
      );
      assert.equal(await models.PilotTask.countDocuments({ _id: card._id }), 1);
      assert.equal(await models.Experience.countDocuments({}), 0);
    } finally {
      await mongoose.disconnect();
    }
  },
);
