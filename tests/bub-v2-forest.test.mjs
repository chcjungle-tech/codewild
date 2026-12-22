import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import { models, createModels } from "../lib/db.js";
import { runWithCollege } from "../lib/college-context.js";
import { bubV2Models } from "../lib/bub-v2-models.js";
import { prepareBubV2, bubV2Action, bubV2Snapshot } from "../lib/bub-v2-foundation.js";
import { blankV2Forest, normaliseV2Forest, v2ForestReadiness, v2ForestTiming } from "../lib/bub-v2-forest-rules.js";
import {V2_DEFAULT_FOREST_PROMPTS,V2_DEFAULT_DISCUSSION_GUIDE} from "../lib/bub-v2-forest-defaults.js";
import { v2ContentFixture, v2ForestFixture } from "./bub-v2-content-fixture.mjs";

test("Forest content validates separately and protects fixed and late personal breaks", () => {
  assert.deepEqual(v2ForestReadiness(normaliseV2Forest(v2ForestFixture())), []);
  assert.deepEqual(v2ForestReadiness(blankV2Forest()),[]);
  assert.equal(v2ForestReadiness(blankV2Forest({prompts:{},discussionGuide:""})).length,4);
  assert.throws(() => normaliseV2Forest({ ...v2ForestFixture(), seedAward: 20 }), /Unknown/);
  assert.throws(() => normaliseV2Forest({ ...v2ForestFixture(), fruits: [v2ForestFixture().fruits[0], v2ForestFixture().fruits[0]] }), /unique/);
  const at = minute => new Date(minute * 60000), schedule = { startAt: at(0).toISOString(), endAt: at(240).toISOString() };
  assert.equal(v2ForestTiming(schedule, null, at(135)).state, "BREAK");
  assert.equal(v2ForestTiming(schedule, null, at(144.99)).canParticipate, false);
  assert.equal(v2ForestTiming(schedule, null, at(145)).canParticipate, true);
  const late = { startedAt: at(60), deadline: at(150) };
  assert.equal(v2ForestTiming(schedule, late, at(145)).state, "DISCOVERY_ACTIVE");
  assert.equal(v2ForestTiming(schedule, late, at(150)).state, "BREAK");
  assert.equal(v2ForestTiming(schedule, late, at(159.99)).canParticipate, false);
  assert.equal(v2ForestTiming(schedule, late, at(160)).canParticipate, true);
  assert.equal(v2ForestTiming(schedule, { ...late, submittedAt: at(140) }, at(149)).state, "BREAK");
  assert.equal(v2ForestTiming(schedule, late, at(240)).state, "CLASS_ENDED");
});

test("25 learners submit independent originals and supported revisions with once-only optional discoveries", { skip: !process.env.TEST_MONGODB_URI, timeout: 120000 }, async () => {
  const connection = await mongoose.createConnection(process.env.TEST_MONGODB_URI, { dbName: `v2_forest_25_${Date.now()}` }).asPromise();
  try { await runWithCollege({ college: { _id: "synthetic-forest-25" }, connection, models: createModels(connection) }, async () => {
    const db = await bubV2Models(); await Promise.all([models.User, models.Credential, models.Cohort, ...Object.values(db)].map(model => model.init()));
    const make = (id, role) => ({ _id: id, name: id, email: `${id}@forest-25.invalid`, role, cohortId: "class", rewardVersion: 2 });
    const cc = make("cc", "CENTRE_COMMAND"), mc = make("mc", "MISSION_COMMANDER"), gamers = Array.from({ length: 25 }, (_, i) => make(`g${i}`, "GAMER"));
    await models.User.insertMany([cc, mc, ...gamers]); await models.Cohort.create({ _id: "class", name: "25 Forest learners", college: "Fixture", startDate: "2026-12-17" });
    const at = minute => new Date(Date.parse("2026-12-17T03:30:00Z") + minute * 60000);
    const runId = (await prepareBubV2(cc, { runKey: "forest-25", name: "VOW Forest concurrency", reason: "Prepare fictional 25-player Forest rehearsal.", groups: Array.from({ length: 5 }, (_, i) => ({ id: `group-${i}`, name: `Group ${i}`, members: gamers.slice(i * 5, i * 5 + 5).map(g => g._id), commanderId: "mc" })) }, at(-30))).programme.id;
    const protect = () => Promise.all([models.User.find().sort({ _id: 1 }).lean(), db.BubV2Account.find().sort({ _id: 1 }).lean(), db.BubV2Ledger.find().sort({ _id: 1 }).lean()]).then(JSON.stringify);
    const before = await protect(), groups = await db.BubV2Group.find({ runId }).lean();
    const call = (actor, action, body = {}, minute = 145) => bubV2Action(actor, action, { runId, contentVersion: 1, ...(action.startsWith("forest-") ? { packVersion: 1, requestId: randomUUID() } : {}), ...body }, at(minute));
    await call(cc, "content-save", { contentVersion: 0, content: v2ContentFixture() }, -20); await call(cc, "content-approve", { reviewed: true, reason: "Approve fictional 25-player Day 1 content." }, -10); await call(mc, "day-open", {}, 0);
    await call(cc, "forest-content-save", { packVersion: 0, content: v2ForestFixture() }); await call(cc, "forest-content-approve", { reviewed: true, reason: "Approve fictional core prompts and discussion guide." });
    await Promise.all(groups.map(group => call(mc, "forest-release", { groupId: group._id, stage: "FOREST" })));
    await Promise.all(gamers.flatMap(g => [call(g, "forest-discover", { itemId: "fruit-synthetic" }), call(g, "forest-discover", { itemId: "fruit-synthetic" })]));
    for (const activity of ["NETWORK", "CACHE"]) await Promise.all(gamers.map(g => call(g, "forest-submit", { activity, kind: "ORIGINAL", draftVersion: 0, text: `Independent ${activity} response from ${g._id}.` }, 160)));
    await Promise.all(groups.map(group => call(mc, "forest-release", { groupId: group._id, stage: "CONNECTION" }, 165)));
    await Promise.all(gamers.map(g => call(g, "forest-submit", { activity: "CONNECTION", kind: "ORIGINAL", draftVersion: 0, text: `Independent connection from ${g._id}.` }, 168)));
    await Promise.all(groups.map(group => call(mc, "forest-release", { groupId: group._id, stage: "DISCUSSION" }, 170)));
    await Promise.all(gamers.map(g => call(g, "forest-submit", { activity: "NETWORK", kind: "SUPPORTED", draftVersion: 1, text: `Supported revision from ${g._id}.` }, 175)));
    assert.equal(await db.BubV2ForestEvidence.countDocuments({ kind: "ORIGINAL" }), 75);
    assert.equal(await db.BubV2ForestEvidence.countDocuments({ kind: "SUPPORTED" }), 25);
    assert.equal(await db.BubV2ForestDiscovery.countDocuments(), 25);
    assert.equal((await bubV2Snapshot(gamers[0], { runId }, at(180))).forest.responses.length, 3);
    assert.equal((await bubV2Snapshot(mc, { runId }, at(180))).forest.responses.length, 75);
    assert.equal((await db.BubV2ForestResponse.findOne({ userId: "g0", activity: "NETWORK" }).lean()).originalText, "Independent NETWORK response from g0.");
    assert.equal(await protect(), before);
  }); } finally { await connection.dropDatabase(); await connection.close(); }
});

test("Phase 4 approvals, scoped releases, original responses, discussion and revisions preserve V1 and balances", { skip: !process.env.TEST_MONGODB_URI, timeout: 120000 }, async t => {
  const connection = await mongoose.createConnection(process.env.TEST_MONGODB_URI, { dbName: `v2_forest_${Date.now()}` }).asPromise();
  try { await runWithCollege({ college: { _id: "synthetic-forest" }, connection, models: createModels(connection) }, async () => {
    const db = await bubV2Models(); await Promise.all([models.User, models.Credential, models.Cohort, models.DayOneRecord, ...Object.values(db)].map(model => model.init()));
    const make = (id, role) => ({ _id: id, name: id, email: `${id}@forest.invalid`, role, cohortId: "class", rewardVersion: 2 });
    const cc = make("cc", "CENTRE_COMMAND"), mc = make("mc", "MISSION_COMMANDER"), other = make("other", "MISSION_COMMANDER"), gamers = Array.from({ length: 5 }, (_, i) => make(`g${i}`, "GAMER"));
    await models.User.insertMany([cc, mc, other, ...gamers]); await models.Cohort.create({ _id: "class", name: "Forest fixture", college: "Fixture", startDate: "2026-12-17" });
    await models.DayOneRecord.create({ _id: "v1-forest", cohortId: "class", userId: "g0", data: { genreId: "genre-4", oldEvidence: "keep", energy: 3 } });
    const at = minute => new Date(Date.parse("2026-12-17T03:30:00Z") + minute * 60000);
    const runId = (await prepareBubV2(cc, { runKey: "forest", name: "VOW Phase 4", reason: "Prepare fictional Forest acceptance fixture.", groups: [
      { id: "a", name: "Group A", members: ["g0", "g1", "g2"], commanderId: "mc" }, { id: "b", name: "Group B", members: ["g3", "g4"], commanderId: "other" },
    ] }, at(-30))).programme.id;
    const protectedData = () => Promise.all([models.User.find().sort({ _id: 1 }).lean(), models.DayOneRecord.find().lean(), db.BubV2Account.find().sort({ _id: 1 }).lean(), db.BubV2Ledger.find().sort({ _id: 1 }).lean()]).then(JSON.stringify);
    const before = await protectedData(); let packVersion = 0;
    const call = (actor, action, body = {}, minute = 145) => bubV2Action(actor, action, { runId, contentVersion: 1, ...(action.startsWith("forest-") ? { packVersion, requestId: randomUUID() } : {}), ...body }, at(minute));
    const view = (actor, minute = 145) => bubV2Snapshot(actor, { runId }, at(minute));
    await call(cc, "content-save", { contentVersion: 0, content: v2ContentFixture() }, -20);
    await call(cc, "content-approve", { reviewed: true, reason: "Approve fictional Day 1 content." }, -10); await call(mc, "day-open", {}, 0);
    const groupA = (await view(mc)).groups[0].id, groupB = (await view(other)).groups[0].id;
    const release = (actor, groupId, stage, minute) => call(actor, "forest-release", { groupId, stage }, minute);

    await t.test("new runs have the agreed prompts but old empty sessions are never backfilled",async()=>{
      const initial=(await view(cc)).forest;
      for(const [key,text]of Object.entries(V2_DEFAULT_FOREST_PROMPTS))assert.equal(initial.draft[key],text);
      assert.equal(initial.draft.discussionGuide,V2_DEFAULT_DISCUSSION_GUIDE);
      assert.equal(initial.packVersion,0);assert.equal((await view(mc)).forest.briefing,undefined);
      await db.BubV2Run.updateOne({_id:runId},{$unset:{forestDiscussionDefault:1}});
      assert.equal((await view(cc)).forest.draft.discussionGuide,"");
      assert.equal((await view(cc)).forest.draft.networkPrompt,V2_DEFAULT_FOREST_PROMPTS.networkPrompt);
      await db.BubV2Run.updateOne({_id:runId},{$unset:{forestPromptDefaults:1}});
      const before=JSON.stringify(await db.BubV2Run.findById(runId).lean());
      const legacy=(await view(cc)).forest.draft;for(const key of Object.keys(V2_DEFAULT_FOREST_PROMPTS))assert.equal(legacy[key],"");
      assert.equal(legacy.discussionGuide,"");
      assert.equal(JSON.stringify(await db.BubV2Run.findById(runId).lean()),before);
      assert.equal(await db.BubV2ForestPack.countDocuments({runId}),0);
      await db.BubV2Run.updateOne({_id:runId},{$set:{forestPromptDefaults:{...V2_DEFAULT_FOREST_PROMPTS},forestDiscussionDefault:V2_DEFAULT_DISCUSSION_GUIDE}});
    });

    await t.test("drafts and approvals are CC-only, versioned and invalidate on edits", async () => {
      await assert.rejects(call(mc, "forest-content-save", { content: v2ForestFixture() }), e => e.status === 403);
      await call(cc, "forest-content-save", { content: blankV2Forest({prompts:{},discussionGuide:""}) }); packVersion = 1;
      assert.equal((await view(cc)).forest.draft.networkPrompt,"");
      assert.equal((await view(cc)).forest.draft.discussionGuide,"");
      await assert.rejects(call(cc, "forest-content-approve", { reviewed: true, reason: "Incomplete Forest cannot be approved." }), /Complete/);
      assert.equal((await view(mc)).forest.briefing, undefined);
      assert.equal(JSON.stringify((await view(gamers[0])).forest).includes("PRIVATE FOREST"), false);
      await call(cc, "forest-content-save", { content: v2ForestFixture() }); packVersion = 2;
      await assert.rejects(call(cc, "forest-content-save", { packVersion: 1, content: { ...v2ForestFixture(), networkPrompt: "A changed draft must not overwrite a newer version." } }), /another tab/);
      await call(cc, "forest-content-approve", { reviewed: true, reason: "Review core prompts and withheld discussion guide." });
      assert.match((await view(mc)).forest.briefing.networkPrompt, /PRIVATE FOREST/);
      await call(cc, "forest-content-save", { content: { ...v2ForestFixture(), networkPrompt: v2ForestFixture().networkPrompt + " Revised." } }); packVersion = 3;
      assert.equal((await view(mc)).forest.state, "DRAFT");
      await assert.rejects(release(mc, groupA, "FOREST", 145), /approve/);
      await call(cc, "forest-content-approve", { reviewed: true, reason: "Approve the revised Forest activity content." });
    });

    await t.test("group release cannot bypass break, role or assignment; released packs freeze", async () => {
      await assert.rejects(release(cc, groupA, "FOREST", 145), e => e.status === 403);
      await assert.rejects(release(other, groupA, "FOREST", 145), e => e.status === 404);
      await assert.rejects(release(mc, groupA, "FOREST", 144.99), /protected break/);
      const command = { groupId: groupA, stage: "FOREST", requestId: "release-forest" };
      await Promise.all([call(mc, "forest-release", command), call(mc, "forest-release", command)]);
      assert.equal(await db.BubV2ForestRelease.countDocuments({ groupId: groupA, stage: "FOREST" }), 1);
      assert.equal((await view(gamers[3])).forest.content, null, "an unreleased group sees no prompts");
      assert.match((await view(gamers[0])).forest.content.networkPrompt, /PRIVATE FOREST/);
      assert.equal((await view(gamers[0])).forest.content.connectionPrompt, null);
      assert.equal((await view(gamers[0])).forest.content.discussionGuide, null);
      await assert.rejects(call(cc, "forest-content-save", { content: v2ForestFixture() }), /frozen/);
      await assert.rejects(call(gamers[0], "forest-discover", { itemId: "NETWORK" }, 140), /protected break/);
    });

    await t.test("discovery records unique visits without awarding seeds or asserting understanding", async () => {
      await Promise.all([call(gamers[0], "forest-discover", { itemId: "NETWORK" }), call(gamers[0], "forest-discover", { itemId: "NETWORK" })]);
      await Promise.all([call(gamers[0], "forest-discover", { itemId: "fruit-synthetic" }), call(gamers[0], "forest-discover", { itemId: "fruit-synthetic" })]);
      assert.equal(await db.BubV2ForestDiscovery.countDocuments({ userId: "g0" }), 2);
      assert.equal((await view(gamers[0])).forest.discoveries[0].rewardStatus, "NOT_CONFIGURED");
      assert.equal((await view(gamers[1])).forest.discoveries.length, 0);
      await assert.rejects(call(gamers[0], "forest-discover", { itemId: "unapproved-fruit" }), /released core/);
      await call(mc, "sod-release", {}, 36); const sodReleaseId = (await view(gamers[0], 36)).day.sod.id;
      await call(gamers[0], "check-in", {}, 1); await call(gamers[0], "handbook-view", {}, 20); await call(gamers[0], "handbook-ack", { understood: true }, 30);
      await call(gamers[0], "sod-view", { sodReleaseId }, 36); await call(gamers[0], "sod-ack", { sodReleaseId }, 36);
      await call(gamers[0], "discovery-select", { requestId: randomUUID(), choiceVersion: 0, genreId: "genre-1" }, 146);
      await call(gamers[0], "discovery-ready", { requestId: randomUUID(), choiceVersion: 1, understood: true, freshChat: true }, 146);
      await assert.rejects(call(gamers[0], "discovery-start", { requestId: randomUUID(), choiceVersion: 1 }, 146), /Forest work has already begun/);
      assert.equal((await view(gamers[0], 146)).discovery.independentStartBlocked, true);
      assert.equal(await protectedData(), before);
    });

    await t.test("original drafts conflict safely and connection waits for two submitted core responses", async () => {
      await assert.rejects(call(gamers[0], "forest-submit", { activity: "CONNECTION", kind: "ORIGINAL", draftVersion: 0, text: "Too early connection." }, 164), /Connect the Dots/);
      await call(gamers[0], "forest-save", { activity: "NETWORK", kind: "ORIGINAL", draftVersion: 0, text: "Network draft." });
      await assert.rejects(call(gamers[0], "forest-save", { activity: "NETWORK", kind: "ORIGINAL", draftVersion: 0, text: "Conflicting draft." }), /newer response draft/);
      const body = { activity: "NETWORK", kind: "ORIGINAL", draftVersion: 1, text: "My original Network explanation.", requestId: "network-original" };
      await assert.rejects(call(gamers[0], "forest-submit", { ...body, userId: "g1" }), /Unknown/);
      await Promise.all([call(gamers[0], "forest-submit", body), call(gamers[0], "forest-submit", body)]);
      assert.equal(await db.BubV2ForestEvidence.countDocuments({ userId: "g0", kind: "ORIGINAL", activity: "NETWORK" }), 1);
      await assert.rejects(call(gamers[0], "forest-submit", { ...body, requestId: randomUUID(), text: "Trying to rewrite an original." }), /immutable/);
      await assert.rejects(call(gamers[0], "forest-submit", { activity: "NETWORK", kind: "SUPPORTED", draftVersion: 2, text: "Premature supported revision." }), /group discussion/);
      await assert.rejects(release(mc, groupA, "CONNECTION", 164.99), /scheduled class stage/);
      await release(mc, groupA, "CONNECTION", 165);
      assert.equal((await view(gamers[0], 165)).forest.content.connectionPrompt, null);
      await call(gamers[0], "forest-submit", { activity: "CACHE", kind: "ORIGINAL", draftVersion: 0, text: "My original Cache explanation." }, 165);
      assert.match((await view(gamers[0], 165)).forest.content.connectionPrompt, /PRIVATE CONNECTION/);
      await call(gamers[0], "forest-submit", { activity: "CONNECTION", kind: "ORIGINAL", draftVersion: 0, text: "My original connection before discussion." }, 167);
      assert.equal((await view(gamers[1], 167)).forest.responses.length, 0);
      assert.equal(JSON.stringify((await view(other, 167)).forest).includes("My original Network"), false);
      await assert.rejects(release(mc, groupA, "DISCUSSION", 170), /Every learner/);
    });

    await t.test("discussion requires every group original; feedback and revisions append without overwriting", async () => {
      for (const g of [gamers[1], gamers[2]]) for (const activity of ["NETWORK", "CACHE", "CONNECTION"])
        await call(g, "forest-submit", { activity, kind: "ORIGINAL", draftVersion: 0, text: `${g._id} independent ${activity} explanation.` }, 168);
      const response = await db.BubV2ForestResponse.findOne({ userId: "g0", activity: "NETWORK" }).lean();
      const feedback = { userId: "g0", activity: "NETWORK", evidenceId: response.originalId, text: "Clarify the distinction using your own example." };
      await assert.rejects(call(mc, "forest-feedback", feedback, 169), /before releasing discussion/);
      await assert.rejects(release(mc, groupA, "DISCUSSION", 169.99), /scheduled class stage/);
      await release(mc, groupA, "DISCUSSION", 170);
      assert.match((await view(gamers[0], 170)).forest.content.discussionGuide, /DISCUSSION SECRET/);
      assert.equal(JSON.stringify((await view(gamers[3], 170)).forest).includes("DISCUSSION SECRET"), false);
      const originalEvidence = await db.BubV2ForestEvidence.findById(response.originalId).lean();
      const createEvent = db.BubV2ForestEvent.create; db.BubV2ForestEvent.create = async () => { throw new Error("Synthetic Forest audit failure"); };
      try { await assert.rejects(call(mc, "forest-feedback", feedback, 171), /audit failure/); } finally { db.BubV2ForestEvent.create = createEvent; }
      assert.equal(await db.BubV2ForestEvidence.countDocuments({ kind: "FEEDBACK" }), 0);
      await call(mc, "forest-feedback", feedback, 171);
      await assert.rejects(call(other, "forest-feedback", feedback, 171), e => e.status === 404);
      await assert.rejects(call(gamers[0], "forest-feedback", feedback, 171), e => e.status === 403);
      await call(gamers[0], "forest-submit", { activity: "NETWORK", kind: "SUPPORTED", draftVersion: response.draftVersion, text: "Supported Network revision after discussion." }, 172);
      const updated = await db.BubV2ForestResponse.findById(response._id).lean();
      assert.equal(updated.originalText, response.originalText); assert.equal(updated.originalId, response.originalId);
      assert.match(updated.latestRevisionText, /Supported Network/);
      assert.deepEqual(await db.BubV2ForestEvidence.findById(response.originalId).lean(), originalEvidence);
      assert.equal((await view(gamers[0], 173)).forest.evidence.filter(row => row.kind === "FEEDBACK").length, 1);
      assert.equal((await view(gamers[1], 173)).forest.evidence.filter(row => row.kind === "FEEDBACK").length, 0);
    });

    await t.test("late learners keep their full personal break; class end and current permissions are enforced", async () => {
      await release(other, groupB, "FOREST", 145);
      const originalDeadline = at(150);
      // A synthetic Phase 3 late-start fixture; production attempts are created only by discovery-start.
      await db.BubV2DiscoveryAttempt.create({ _id: "late-baseline", cohortId: "class", runId, programmeId: "codewild-bub-v2", programmeVersion: 2, userId: "g3", groupId: groupB,
        contentVersion: 1, policy: "bub-v2-day1-baseline-90m-v1", genreId: "genre-1", choiceVersion: 1, changesUsed: 0, draftVersion: 0, reviewVersion: 0, startedAt: at(60), deadline: originalDeadline });
      assert.equal((await view(gamers[3], 145)).forest.content, null);
      assert.equal((await view(gamers[3], 155)).forest.timing.state, "BREAK");
      await assert.rejects(call(gamers[3], "forest-discover", { itemId: "NETWORK" }, 159.99), /protected break/);
      await call(gamers[3], "forest-discover", { itemId: "NETWORK" }, 160);
      assert.equal(+(await db.BubV2DiscoveryAttempt.findById("late-baseline").lean()).deadline, +originalDeadline);
      await assert.rejects(call(gamers[3], "forest-save", { activity: "NETWORK", kind: "ORIGINAL", draftVersion: 0, text: "After class draft." }, 240), /class has ended/);
      assert.match((await view(gamers[3], 241)).forest.content.networkPrompt, /PRIVATE FOREST/);
      await models.User.updateOne({ _id: "other" }, { $set: { permissions: ["reports:read"] } });
      await assert.rejects(release(other, groupB, "CONNECTION", 165), e => e.status === 403);
      await models.User.updateOne({ _id: "other" }, { $unset: { permissions: 1 } });
      assert.equal(await protectedData(), before);
    });
  }); } finally { await connection.dropDatabase(); await connection.close(); }
});
