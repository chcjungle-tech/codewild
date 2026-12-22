import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { models, connect, createModels } from "../lib/db.js";
import { runWithCollege } from "../lib/college-context.js";
import { prepareBubV2, bubV2Action, bubV2Snapshot } from "../lib/bub-v2-foundation.js";
import { bubV2Models } from "../lib/bub-v2-models.js";
import { blankV2Content, normaliseV2Content, v2ContentReadiness, v2Schedule } from "../lib/bub-v2-content-rules.js";
import {V2_DEFAULT_GAMER_CODE} from "../lib/bub-v2-gamer-code.js";
import {V2_DEFAULT_ANNOUNCEMENT} from "../lib/bub-v2-announcement.js";
import { v2ContentFixture } from "./bub-v2-content-fixture.mjs";

test("V2 content validation retains four genres and exactly 12 stable scenario slots", () => {
  const content = normaliseV2Content(v2ContentFixture());
  assert.equal(content.genres.flatMap(genre => genre.scenarios).length, 12);
  assert.deepEqual(v2ContentReadiness(content), []);
  assert.ok(v2ContentReadiness({...blankV2Content(),discoverySource:"CUSTOM_12"}).length >= 14);
  assert.ok(v2ContentReadiness(blankV2Content()).every(issue=>!issue.includes("scenario")));
  const bad = structuredClone(content); bad.genres[0].scenarios.pop();
  assert.throws(() => normaliseV2Content(bad), /three scenario/);
  assert.throws(() => normaliseV2Content({ ...content, approved: true }), /Unknown/);
  assert.throws(() => normaliseV2Content({ ...content, genres: [null, ...content.genres.slice(1)] }), /JSON object/);
  assert.throws(() => normaliseV2Content({ ...content, schedule: { ...content.schedule, date: "2026-02-30" } }), /valid class date/);
  assert.throws(() => normaliseV2Content({ ...content, schedule: { ...content.schedule, date: "9999-99-99" } }), /valid class date/);
  assert.throws(() => normaliseV2Content({ ...content, schedule: { ...content.schedule, timeZone: "invalid-zone" } }), /time zone/);
  const duplicates = structuredClone(content); duplicates.genres[0].scenarios[1].prompt = duplicates.genres[0].scenarios[0].prompt;
  assert.match(v2ContentReadiness(duplicates).join(" "), /distinct scenario prompts/);
  assert.deepEqual(v2Schedule(content), { ...content.schedule, startAt: "2026-12-17T03:30:00.000Z", endAt: "2026-12-17T07:30:00.000Z", sodAvailableAt: "2026-12-17T04:05:00.000Z" });
});

test("25 concurrent learners finish induction with one receipt per event and unchanged balances", {
  skip: !process.env.TEST_MONGODB_URI, timeout: 120000,
}, async () => {
  const connection = await mongoose.createConnection(process.env.TEST_MONGODB_URI, { dbName: `bub_v2_induction_${Date.now()}` }).asPromise();
  const context = { college: { _id: "synthetic-induction" }, connection, models: createModels(connection) };
  try {
    await runWithCollege(context, async () => {
      const db = await bubV2Models();
      await Promise.all([models.User, models.Credential, models.Cohort, ...Object.values(db)].map(model => model.init()));
      const make = (id, role) => ({ _id: id, name: id, email: `${id}@induction.invalid`, role, cohortId: "class", rewardVersion: 2 });
      const cc = make("cc", "CENTRE_COMMAND"), mc = make("mc", "MISSION_COMMANDER"), gamers = Array.from({ length: 25 }, (_, i) => make(`g${i}`, "GAMER"));
      await models.User.insertMany([cc, mc, ...gamers]);
      await models.Cohort.create({ _id: "class", name: "25 concurrent learners", college: "Fixture", startDate: "2026-12-17" });
      const start = Date.parse("2026-12-17T03:30:00Z"), at = minute => new Date(start + minute * 60000);
      const runId = (await prepareBubV2(cc, { runKey: "class", name: "Class induction", reason: "Synthetic 25-learner induction rehearsal.",
        groups: Array.from({ length: 5 }, (_, i) => ({ id: `group-${i}`, name: `Group ${i + 1}`, commanderId: "mc", members: gamers.slice(i * 5, i * 5 + 5).map(g => g._id) })) }, at(-30))).programme.id;
      const before = JSON.stringify(await Promise.all([models.User.find().sort({ _id: 1 }).lean(), db.BubV2Account.find().sort({ _id: 1 }).lean(), db.BubV2Ledger.find().sort({ _id: 1 }).lean()]));
      await bubV2Action(cc, "content-save", { runId, contentVersion: 0, content: v2ContentFixture() }, at(-20));
      const call = (actor, action, body = {}, minute = 0) => bubV2Action(actor, action, { runId, contentVersion: 1, ...body }, at(minute));
      await call(cc, "content-approve", { reviewed: true, reason: "Approve the fictional class fixture." }, -10);
      await call(mc, "day-open");
      await Promise.all(gamers.map(g => call(g, "check-in", {}, 1)));
      await Promise.all(gamers.map(g => call(g, "handbook-view", {}, 20)));
      await Promise.all(gamers.map(g => call(g, "handbook-ack", { understood: true }, 30)));
      await call(mc, "sod-release", {}, 36);
      const sodReleaseId = (await bubV2Snapshot(gamers[0], { runId }, at(36))).day.sod.id;
      await Promise.all(gamers.map(g => call(g, "sod-view", { sodReleaseId }, 36.1)));
      await Promise.all(gamers.map(g => call(g, "sod-ack", { sodReleaseId }, 36.2)));
      await Promise.all(gamers.map(g => call(g, "sod-ack", { sodReleaseId }, 37)));
      assert.equal(await db.BubV2LearnerDay.countDocuments({ handbookAckAt: { $exists: true }, sodAckAt: { $exists: true } }), 25);
      assert.equal(await db.BubV2DayEvent.countDocuments(), 129);
      assert.equal((await bubV2Snapshot(mc, { runId }, at(37))).day.learners.length, 25);
      assert.equal((await bubV2Snapshot(gamers[0], { runId }, at(37))).day.learners.length, 1);
      assert.equal(JSON.stringify(await Promise.all([models.User.find().sort({ _id: 1 }).lean(), db.BubV2Account.find().sort({ _id: 1 }).lean(), db.BubV2Ledger.find().sort({ _id: 1 }).lean()])), before);
    });
  } finally { await connection.dropDatabase(); await connection.close(); }
});

test("Phase 2 V2 content approval, MC releases and attributable Player receipts", {
  skip: !process.env.TEST_MONGODB_URI, timeout: 120000,
}, async t => {
  const uri = new URL(process.env.TEST_MONGODB_URI); uri.pathname = `/bub_v2_day_${Date.now()}`;
  process.env.MONGODB_URI = uri.toString(); await connect();
  const db = await bubV2Models();
  await Promise.all([models.User, models.Cohort, models.Credential, models.DayOneRecord,
    ...Object.values(db)].map(model => model.init()));
  const user = (id, role, cohortId = "phase2") => ({ _id: id, name: id, email: `${id}@phase2.invalid`, role, cohortId, rewardVersion: 2 });
  const cc = user("cc", "CENTRE_COMMAND"), mc = user("mc", "MISSION_COMMANDER"), other = user("other", "MISSION_COMMANDER"),
    g0 = user("g0", "GAMER"), g1 = user("g1", "GAMER"), outside = user("outside", "GAMER", "elsewhere");
  const start = Date.parse("2026-12-17T03:30:00Z"), at = minute => new Date(start + minute * 60000);
  const preparation = key => ({ runKey: key, name: `Synthetic Phase 2 ${key}`, reason: "Reviewed synthetic Phase 2 preparation.",
    groups: [{ id: "a", name: "Group A", members: ["g0", "g1"], commanderId: "mc" }] });
  let runId, version = 0;
  const call = (actor, action, body = {}, minute = 0) => bubV2Action(actor, action, { runId, contentVersion: version, ...body }, at(minute));
  const view = (actor, minute = 0) => bubV2Snapshot(actor, { runId }, at(minute));
  const protectedV1 = async () => JSON.stringify(await Promise.all([
    models.User.find().sort({ _id: 1 }).lean(), models.DayOneRecord.find().lean(),
    db.BubV2Account.find().sort({ _id: 1 }).lean(), db.BubV2Ledger.find().sort({ _id: 1 }).lean(),
  ]));
  try {
    await models.User.insertMany([cc, mc, other, g0, g1, outside]);
    await models.Cohort.create({ _id: "phase2", name: "Phase 2", college: "Synthetic", startDate: "2026-12-17" });
    await models.DayOneRecord.create({ _id: "v1-work", cohortId: "phase2", userId: "g0", data: {
      genreId: "genre-2", deadline: "2026-12-17T09:00:00Z", assessment: { total: 27, max: 33 }, submissions: [{ id: "v1-evidence" }],
    } });
    runId = (await prepareBubV2(cc, preparation("day1"), at(-30))).programme.id;
    const before = await protectedV1();

    await t.test("only new sessions receive the pinned default; reading old empty sessions does not backfill them",async()=>{
      assert.equal((await view(cc)).day.draft.handbook.gamerCode,V2_DEFAULT_GAMER_CODE);
      assert.equal((await view(cc)).day.draft.sod,V2_DEFAULT_ANNOUNCEMENT);
      assert.equal((await view(cc)).day.contentVersion,0);
      await db.BubV2Run.updateOne({_id:runId},{$unset:{gamerCodeDefault:1,sodDefault:1}});
      const original=JSON.stringify(await db.BubV2Run.findById(runId).lean());
      assert.equal((await view(cc)).day.draft.handbook.gamerCode,"");
      assert.equal((await view(cc)).day.draft.sod,"");
      assert.equal(JSON.stringify(await db.BubV2Run.findById(runId).lean()),original);
      assert.equal(await db.BubV2ContentRevision.countDocuments({runId}),0);
      await db.BubV2Run.updateOne({_id:runId},{$set:{gamerCodeDefault:V2_DEFAULT_GAMER_CODE,sodDefault:V2_DEFAULT_ANNOUNCEMENT}});
    });

    await t.test("drafts persist incomplete content, remain CC-only and reject stale saves", async () => {
      assert.equal((await view(g0)).day.state, "UNCONFIGURED");
      await assert.rejects(call(mc, "content-save", { content: v2ContentFixture() }), e => e.status === 403);
      await assert.rejects(call(outside, "check-in"), e => e.status === 404);
      await assert.rejects(call(other, "day-open"), e => e.status === 404);
      await call(cc, "content-save", { content: blankV2Content({gamerCode:"",sod:""}) }); version = 1;
      assert.equal((await view(cc)).day.draft.handbook.gamerCode,"");
      assert.equal((await view(cc)).day.draft.sod,"");
      assert.ok((await view(cc)).day.issues.length);
      await assert.rejects(call(cc, "content-approve", { reviewed: true, reason: "Reviewing incomplete draft." }), /Set the class date/);
      assert.equal((await view(mc)).day.draft, undefined);
      assert.equal((await view(mc)).day.briefing, null);
      assert.equal((await view(g0)).day.draft, undefined);
      await call(cc, "content-save", { content: v2ContentFixture() }); version = 2;
      await call(cc, "content-save", { contentVersion: 1, content: v2ContentFixture() }); // same-content retry
      const changed = v2ContentFixture(); changed.sod += " changed";
      await assert.rejects(call(cc, "content-save", { contentVersion: 1, content: changed }), /another tab/);
      assert.equal(await db.BubV2ContentRevision.countDocuments(), 2);
      for (const actor of [mc, g0]) assert.equal(JSON.stringify(await view(actor)).includes("PRIVATE SCENARIO"), false);
    });

    await t.test("approval is explicit; edits invalidate it; MC opening pins the reviewed revision", async () => {
      await assert.rejects(call(mc, "day-open"), /approve/);
      await assert.rejects(call(cc, "content-approve", { reviewed: false, reason: "Explicit synthetic content review." }), /Confirm review/);
      await call(cc, "content-approve", { reviewed: true, reason: "Explicit synthetic content review." });
      assert.match((await view(mc)).day.briefing.sod, /Synthetic SOD/);
      assert.equal((await view(g0)).day.briefing, null);
      assert.equal((await view(g0)).day.sod, null);
      const revised = v2ContentFixture(); revised.handbook.bubChapter += " Revised before opening.";
      await call(cc, "content-save", { content: revised }); version = 3;
      assert.equal((await view(cc)).day.state, "DRAFT");
      await assert.rejects(call(mc, "day-open"), /approve/);
      await call(cc, "content-approve", { reviewed: true, reason: "Review the revised handbook and twelve scenarios." });
      await assert.rejects(call(mc, "day-open", {}, -1), /four-hour schedule/);
      await assert.rejects(call(cc, "day-open"), e => e.status === 403);
      const createEvent = db.BubV2DayEvent.create;
      db.BubV2DayEvent.create = async () => { throw new Error("Synthetic audit failure"); };
      try { await assert.rejects(call(mc, "day-open"), /Synthetic audit failure/); }
      finally { db.BubV2DayEvent.create = createEvent; }
      assert.equal((await view(cc)).day.state, "APPROVED", "opening rolls back if its audit cannot be saved");
      await Promise.all([call(mc, "day-open"), call(mc, "day-open")]);
      assert.equal((await view(g0)).day.state, "OPEN");
      assert.equal((await view(g0)).day.handbook.contentVersion, 3);
      assert.equal((await view(g0)).day.handbook.bubChapter, revised.handbook.bubChapter);
      assert.equal(JSON.stringify(await view(mc)).includes("PRIVATE SCENARIO"), false);
      assert.equal(JSON.stringify(await view(g0)).includes("PRIVATE SCENARIO"), false);
      await assert.rejects(call(cc, "content-save", { content: v2ContentFixture() }), /frozen/);
      assert.equal(await db.BubV2DayEvent.countDocuments({ action: "day-open" }), 1);
    });

    await t.test("check-in and handbook acknowledgements are ordered, versioned and idempotent", async () => {
      await assert.rejects(call(g0, "handbook-view", {}, 5), /Check in/);
      await Promise.all([call(g0, "check-in", {}, 2), call(g0, "check-in", {}, 2)]);
      await assert.rejects(call(g0, "handbook-ack", { understood: true }, 20), /Open the current handbook/);
      await call(g0, "handbook-view", {}, 20);
      await assert.rejects(call(g0, "handbook-ack", { understood: false }, 30), /Explicitly/);
      await assert.rejects(call(g0, "handbook-ack", { understood: true, contentVersion: 2 }, 30), /version changed/);
      await Promise.all([call(g0, "handbook-ack", { understood: true }, 30), call(g0, "handbook-ack", { understood: true }, 30)]);
      const saved = (await view(g0, 31)).day.learners;
      assert.equal(saved.length, 1); assert.equal(saved[0].userId, "g0");
      assert.equal(new Date(saved[0].clockAt).toISOString(), at(2).toISOString());
      assert.equal(new Date(saved[0].handbookAckAt).toISOString(), at(30).toISOString());
      assert.equal(await db.BubV2DayEvent.countDocuments({ action: "check-in" }), 1);
      assert.equal(await db.BubV2DayEvent.countDocuments({ action: "handbook-ack" }), 1);
      await assert.rejects(call(g1, "check-in", { userId: "g0" }, 30), /Unknown Day 1 field/);
    });

    await t.test("SOD waits through induction and requires the actual released/read receipt", async () => {
      assert.equal((await view(g0, 30)).day.sod, null);
      await assert.rejects(call(g0, "sod-ack", { sodReleaseId: "unreleased" }, 30), /Waiting/);
      await assert.rejects(call(mc, "sod-release", {}, 34.99), /after induction/);
      await Promise.all([call(mc, "sod-release", {}, 36), call(mc, "sod-release", {}, 36)]);
      const release = (await view(g0, 36)).day.sod;
      assert.match(release.text, /Synthetic SOD/);
      await assert.rejects(call(g0, "sod-ack", { sodReleaseId: release.id }, 36), /Read the current SOD/);
      await call(g0, "sod-view", { sodReleaseId: release.id }, 36);
      await assert.rejects(call(g0, "sod-ack", { sodReleaseId: "wrong" }, 36), /current SOD/);
      await Promise.all([call(g0, "sod-ack", { sodReleaseId: release.id }, 36), call(g0, "sod-ack", { sodReleaseId: release.id }, 36)]);
      assert.equal(await db.BubV2DayEvent.countDocuments({ action: "sod-release" }), 1);
      assert.equal(await db.BubV2DayEvent.countDocuments({ action: "sod-ack" }), 1);
      assert.ok((await view(g0, 37)).day.learners[0].sodAckAt);
      await assert.rejects(call(g1, "check-in", {}, 240), /outside/);
      assert.equal(await protectedV1(), before);
    });

    await t.test("current write permissions are required even for repeated release commands", async () => {
      await models.User.updateOne({ _id: "mc" }, { $set: { permissions: ["reports:read"] } });
      await assert.rejects(call(mc, "sod-release", {}, 40), e => e.status === 403);
      await assert.rejects(call(mc, "induction-issue-open", { userId: "g1", requestId: "revoked-support", reason: "A read-only MC must not record this note." }, 40), e => e.status === 403);
      await models.User.updateOne({ _id: "mc" }, { $unset: { permissions: 1 } });
      await models.User.updateOne({ _id: "cc" }, { $set: { permissions: ["reports:read"] } });
      assert.equal((await view(cc, 40)).day.canConfigure, false);
      assert.equal((await view(cc, 40)).day.canManageIssues, false);
      await assert.rejects(call(cc, "induction-issue-open", { userId: "g1", requestId: "readonly-support", reason: "A read-only CC must not record this note." }, 40), e => e.status === 403);
      await models.User.updateOne({ _id: "cc" }, { $unset: { permissions: 1 } });
      await models.User.updateOne({ _id: "g1" }, { $set: { active: false } });
      await assert.rejects(call(g1, "check-in", {}, 40), e => e.status === 401);
      await models.User.updateOne({ _id: "g1" }, { $set: { active: true } });
      assert.equal(await protectedV1(), before);
    });

    await t.test("induction support is staff-scoped, attributable, idempotent and cannot fabricate receipts", async () => {
      const notesBefore = JSON.stringify(await db.BubV2LearnerDay.find().sort({ _id: 1 }).lean());
      const body = { userId: "g1", requestId: "support-1", reason: "Learner reported a device connection problem." };
      await assert.rejects(call(g1, "induction-issue-open", body, 40), e => e.status === 403);
      await assert.rejects(call(other, "induction-issue-open", body, 40), e => e.status === 404);
      await assert.rejects(call(mc, "induction-issue-open", { ...body, userId: "outside" }, 40), e => e.status === 404);
      await assert.rejects(call(mc, "induction-issue-open", { ...body, clockAt: at(1) }, 40), /Unknown/);
      const opened = await Promise.all([call(mc, "induction-issue-open", body, 40), call(mc, "induction-issue-open", body, 40)]);
      const issueId = opened[0].receipt.issueId;
      assert.equal(opened[1].receipt.issueId, issueId);
      assert.equal(await db.BubV2InductionIssue.countDocuments(), 1);
      assert.equal(await db.BubV2DayEvent.countDocuments({ action: "induction-issue-open" }), 1);
      await assert.rejects(call(mc, "induction-issue-open", { ...body, reason: "A different note must not overwrite the original." }, 41), e => e.status === 409);
      assert.equal((await view(g1, 41)).day.inductionIssues.length, 0);
      await assert.rejects(view(other, 41), e => e.status === 404);
      assert.match((await view(mc, 41)).day.inductionIssues[0].reason, /connection problem/);
      const resolution = { issueId, reason: "Connection restored; learner will complete their own acknowledgements." };
      const createEvent = db.BubV2DayEvent.create;
      db.BubV2DayEvent.create = async () => { throw new Error("Synthetic support audit failure"); };
      try { await assert.rejects(call(cc, "induction-issue-resolve", resolution, 250), /support audit failure/); }
      finally { db.BubV2DayEvent.create = createEvent; }
      assert.equal((await db.BubV2InductionIssue.findById(issueId).lean()).status, "OPEN");
      // Staff can record what happened after the class window; no learner step is backdated.
      await Promise.all([call(cc, "induction-issue-resolve", resolution, 250), call(cc, "induction-issue-resolve", resolution, 250)]);
      const issue = await db.BubV2InductionIssue.findById(issueId).lean();
      assert.equal(issue.status, "RESOLVED"); assert.equal(issue.openedBy, "mc"); assert.equal(issue.resolvedBy, "cc");
      assert.equal(new Date(issue.resolvedAt).toISOString(), at(250).toISOString());
      assert.equal(await db.BubV2DayEvent.countDocuments({ action: "induction-issue-resolve" }), 1);
      await assert.rejects(call(mc, "induction-issue-resolve", resolution, 251), e => e.status === 409);
      assert.equal(JSON.stringify(await db.BubV2LearnerDay.find().sort({ _id: 1 }).lean()), notesBefore);
      assert.equal(await protectedV1(), before);
    });

    await t.test("concurrent draft replacement and MC opening cannot release unapproved content", async () => {
      runId = (await prepareBubV2(cc, preparation("race"), at(-20))).programme.id; version = 0;
      await call(cc, "content-save", { content: v2ContentFixture() }); version = 1;
      await call(cc, "content-approve", { reviewed: true, reason: "Review synthetic concurrent-opening fixture." });
      const changed = v2ContentFixture(); changed.sod += " new unsanctioned content";
      const outcomes = await Promise.allSettled([call(mc, "day-open"), call(cc, "content-save", { content: changed })]);
      assert.equal(outcomes.filter(row => row.status === "fulfilled").length, 1);
      const state = (await view(cc)).day;
      if (state.state === "OPEN") { assert.equal(state.contentVersion, 1); assert.equal(state.sod, null); }
      else { assert.equal(state.state, "DRAFT"); assert.equal(state.contentVersion, 2); }
    });

    await t.test("MC support reads and resolutions stay within assigned groups in the same run", async () => {
      runId = (await prepareBubV2(cc, { ...preparation("support-scope"), groups: [
        { id: "a", name: "Group A", members: ["g0"], commanderId: "mc" },
        { id: "b", name: "Group B", members: ["g1"], commanderId: "other" },
      ] }, at(-20))).programme.id; version = 0;
      await call(cc, "content-save", { content: v2ContentFixture() }); version = 1;
      await call(cc, "content-approve", { reviewed: true, reason: "Review the two-commander support fixture." });
      await call(mc, "day-open");
      const baseline = await protectedV1();
      const opened = await call(cc, "induction-issue-open", { userId: "g1", requestId: "private-group-b", reason: "Group B learner needs help opening the handbook." }, 10);
      assert.equal((await view(mc, 10)).day.inductionIssues.length, 0);
      assert.equal((await view(other, 10)).day.inductionIssues.length, 1);
      assert.equal((await view(cc, 10)).day.inductionIssues.length, 1);
      await assert.rejects(call(mc, "induction-issue-resolve", { issueId: opened.receipt.issueId, reason: "Unassigned staff must not resolve this support note." }, 11), e => e.status === 404);
      await assert.rejects(call(other, "induction-issue-resolve", { contentVersion: 0, issueId: opened.receipt.issueId, reason: "A stale revision must not resolve this support note." }, 11), e => e.status === 409);
      await call(other, "induction-issue-resolve", { issueId: opened.receipt.issueId, reason: "Learner can now open and read their own handbook." }, 12);
      assert.equal((await view(other, 12)).day.inductionIssues[0].status, "RESOLVED");
      assert.equal(await protectedV1(), baseline);
    });
  } finally {
    await mongoose.connection.dropDatabase(); await mongoose.disconnect(); globalThis.__codewildMongo = null;
  }
});
