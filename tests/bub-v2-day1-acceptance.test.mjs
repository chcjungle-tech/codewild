import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { randomBytes, randomUUID } from "node:crypto";
import { models, createModels } from "../lib/db.js";
import { runWithCollege } from "../lib/college-context.js";
import { bubV2Models } from "../lib/bub-v2-models.js";
import { prepareBubV2, bubV2Action, bubV2Snapshot } from "../lib/bub-v2-foundation.js";
import { v2ContentFixture, v2ForestFixture, v2DailyFixture } from "./bub-v2-content-fixture.mjs";
import { v2ApprovedPolicyFixture, v2AssessmentFixture } from "./bub-v2-final-fixture.mjs";
import { blankV2DailyAnswers } from "../lib/bub-v2-daily-rules.js";
import { backupDatabase, restoreBackup } from "../lib/college-admin.js";
import { mkdtemp, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { hashPassword, checkPassword } from "../lib/password.js";

test("Phase 8: 25 learners complete the real 240-minute V2 Day 1 command sequence with isolated V1 and tenant data", { skip: !process.env.TEST_MONGODB_URI, timeout: 240000 }, async t => {
  const connection = await mongoose.createConnection(process.env.TEST_MONGODB_URI, { dbName: `v2_acceptance_${Date.now()}` }).asPromise();
  const otherConnection = await mongoose.createConnection(process.env.TEST_MONGODB_URI, { dbName: `v2_acceptance_other_${Date.now()}` }).asPromise();
  try { await runWithCollege({ college: { _id: "acceptance" }, connection, models: createModels(connection) }, async () => {
    const db = await bubV2Models(); await Promise.all([models.User, models.Credential, models.Cohort, models.DayOneRecord, ...Object.values(db)].map(model => model.init()));
    const make = (id, role) => ({ _id: id, name: id, email: `${id}@acceptance.invalid`, role, cohortId: "class", rewardVersion: 2 });
    const cc = make("cc", "CENTRE_COMMAND"), mc = make("mc", "MISSION_COMMANDER"), gamers = Array.from({ length: 25 }, (_, i) => make(`g${i}`, "GAMER"));
    await models.User.insertMany([cc, mc, ...gamers]); await models.Cohort.create({ _id: "class", name: "Complete Day 1", college: "Synthetic", startDate: "2026-12-17" });
    const fixturePassword = "Disposable-Day1-restore-only-password", passwordHash = await hashPassword(fixturePassword);
    await models.Credential.insertMany([cc, mc, ...gamers].map(user => ({ _id: user._id, passwordHash, mustChangePassword: false })));
    await models.DayOneRecord.create({ _id: "v1-original", cohortId: "class", userId: "g0", data: { genreId: "genre-4", energy: 3, marks: 27, max: 33, history: ["keep original V1"] } });
    const protect = () => Promise.all([models.User.find().sort({ _id: 1 }).lean(), models.DayOneRecord.find().lean(), db.BubV2Account.find({ asset: "ENERGY" }).sort({ _id: 1 }).lean()]).then(JSON.stringify);
    const at = minute => new Date(Date.parse("2026-12-17T03:30:00Z") + minute * 60000);
    const runId = (await prepareBubV2(cc, { runKey: "whole-day", name: "VOW full Day 1", reason: "Synthetic full-service acceptance; no production curriculum or balances.", groups: Array.from({ length: 5 }, (_, i) => ({ id: `group-${i}`, name: `Group ${i}`, members: gamers.slice(i * 5, i * 5 + 5).map(g => g._id), commanderId: "mc" })) }, at(-30))).programme.id;
    const before = await protect(), groups = await db.BubV2Group.find({ runId }).lean();
    const contexts = new Map(gamers.map(g => [g._id, { dailySessionToken: randomBytes(32).toString("hex") }]));
    const call = (actor, action, body = {}, minute = 0) => bubV2Action(actor, action, { runId, contentVersion: 1,
      ...(/^(discovery|forest|daily|quest|completion)-/.test(action) ? { requestId: randomUUID() } : {}),
      ...(/^(forest|daily)-/.test(action) ? { packVersion: 1 } : {}), ...body }, at(minute), contexts.get(actor._id) || {});
    const all = (action, body, minute) => Promise.all(gamers.map((g, i) => call(g, action, typeof body === "function" ? body(g, i) : body, minute)));
    const release = (action, body, minute) => Promise.all(groups.map(group => call(mc, action, { groupId: group._id, ...body }, minute)));
    const view = (actor, minute) => bubV2Snapshot(actor, { runId }, at(minute), contexts.get(actor._id) || {});

    await t.test("CC approval, MC opening and 25 real induction receipts", async () => {
      await call(cc, "content-save", { contentVersion: 0, content: v2ContentFixture() }, -20);
      await call(cc, "content-approve", { reviewed: true, reason: "Approve the synthetic handbook, four genres and all twelve scenarios." }, -10);
      await call(cc, "forest-content-save", { packVersion: 0, content: v2ForestFixture() }, -9);
      await call(cc, "forest-content-approve", { reviewed: true, reason: "Approve synthetic independent activities and the separate discussion guide." }, -8);
      await call(cc, "daily-content-save", { packVersion: 0, content: v2DailyFixture() }, -7);
      await call(cc, "daily-content-approve", { reviewed: true, reason: "Approve distinct demonstrations and synthetic private answer equivalents." }, -6);
      await call(cc, "completion-policy-save", { policyVersion: 0, data: v2ApprovedPolicyFixture() }, -5);
      await call(cc, "completion-policy-approve", { policyVersion: 1, reviewed: true, reason: "Explicitly approve test-only maxima, reward amounts, timing and evidence rules." }, -4);
      await call(mc, "day-open", {}, 0);
      await all("check-in", {}, 1); await all("handbook-view", {}, 20); await all("handbook-ack", { understood: true }, 30);
      await call(mc, "sod-release", {}, 35); const sodReleaseId = (await view(gamers[0], 35)).day.sod.id;
      await all("sod-view", { sodReleaseId }, 36); await all("sod-ack", { sodReleaseId }, 36);
      assert.equal(await db.BubV2LearnerDay.countDocuments({ sodAckAt: at(36) }), 25);
    });
    await t.test("retained four genres, pinned 90-minute discovery and protected break", async () => {
      await all("discovery-select", (_g, i) => ({ choiceVersion: 0, genreId: `genre-${i % 4 + 1}` }), 40);
      await all("discovery-ready", { choiceVersion: 1, understood: true, freshChat: true }, 43);
      await all("discovery-start", { choiceVersion: 1 }, 45);
      await all("discovery-save", g => ({ draftVersion: 0, data: { conversationUrl: `https://chatgpt.com/share/fictional-${g._id}`, findings: `Independent baseline findings by ${g._id}.` } }), 90);
      await all("discovery-submit", g => ({ draftVersion: 1, ownWork: true, data: { conversationUrl: `https://chatgpt.com/share/fictional-${g._id}`, findings: `Independent baseline findings by ${g._id}.` } }), 130);
      assert.equal(await db.BubV2DiscoveryAttempt.countDocuments({ deadline: at(135), submittedAt: at(130) }), 25);
      assert.equal(await db.BubV2DiscoveryRevision.countDocuments({ kind: "SUBMISSION" }), 25);
      assert.equal((await view(gamers[0], 140)).forest.timing.canParticipate, false);
      await assert.rejects(call(mc, "forest-release", { groupId: groups[0]._id, stage: "FOREST" }, 144), /protected break/);
    });
    await t.test("all independent Forest originals precede discussion; optional written evidence remains unmarked", async () => {
      await release("forest-release", { stage: "FOREST" }, 145);
      for (const activity of ["NETWORK", "CACHE"]) await all("forest-submit", g => ({ activity, kind: "ORIGINAL", draftVersion: 0, text: `Independent ${activity} evidence by ${g._id}.` }), 160);
      await release("forest-release", { stage: "CONNECTION" }, 165);
      await all("forest-submit", g => ({ activity: "CONNECTION", kind: "ORIGINAL", draftVersion: 0, text: `Independent connection evidence by ${g._id}.` }), 168);
      await release("forest-release", { stage: "DISCUSSION" }, 170);
      await all("forest-submit", g => ({ activity: "NETWORK", kind: "SUPPORTED", draftVersion: 1, text: `Supported revision by ${g._id}; original remains intact.` }), 175);
      await all("completion-exploration", g => ({ policyVersion: 1, itemId: "fruit-synthetic", text: `Optional written evidence by ${g._id}.` }), 180);
      assert.equal(await db.BubV2ForestEvidence.countDocuments({ kind: "ORIGINAL" }), 75);
      assert.equal(await db.BubV2Mastery.countDocuments(), 0); assert.equal(await db.BubV2Account.countDocuments({ asset: "SEEDS" }), 0);
    });
    await t.test("MC pairs 25 browsers; actual demonstration and quiz windows protect companion access", async () => {
      await all("daily-session-request", {}, 181);
      for (const row of await db.BubV2DailySession.find({ runId }).lean()) await call(mc, "daily-session-approve", { sessionId: row._id, reason: "Matched the intended learner workstation code in this synthetic class." }, 182);
      for (const [stage, minute] of [["EXAMPLE_1", 185], ["EXAMPLE_2", 195], ["QUIZ", 205]]) await release("daily-release", { stage }, minute);
      await all("daily-start", {}, 206);
      await all("daily-save", { draftVersion: 0, answers: { ...blankV2DailyAnswers(), "daily-1": "PRIVATE_APPROVED_KEY_1", "daily-2": "My genuine but possibly incorrect answer." } }, 210);
      await all("daily-submit", { draftVersion: 1, attempted: true, answers: { ...blankV2DailyAnswers(), "daily-1": "PRIVATE_APPROVED_KEY_1", "daily-2": "My genuine but possibly incorrect answer." } }, 219);
      assert.equal(await db.BubV2DailyAttempt.countDocuments({ deadline: at(220), submittedAt: at(219) }), 25);
      assert.equal((await bubV2Snapshot(gamers[0], { runId }, at(219), { dailySessionToken: "f".repeat(64) })).daily.mainGame, false);
      assert.equal((await view(gamers[0], 219)).daily.attempts[0].grading, null);
    });
    await t.test("25 shared-budget competitions and free help, followed by truthful EOD without fabricated marks", async () => {
      await release("quest-release", {}, 220);
      await all("quest-submit", g => ({ kind: "HELP", text: `PRIVATE help from ${g._id}`, acceptStake: false, publicConsent: false }), 221);
      await all("quest-submit", g => ({ kind: "COMPETITION", text: `Original competition question from ${g._id}.`, acceptStake: true, publicConsent: false }), 222);
      const entries = await db.BubV2QuestEntry.find({ kind: "COMPETITION" }).lean();
      await Promise.all(entries.map(entry => call(mc, "quest-judge", { entryId: entry._id, judgmentVersion: 0, verdict: "GOOD", reason: "Independent review finds the synthetic question demonstrates a useful unresolved mechanism." }, 225)));
      assert.equal(await db.BubV2Account.countDocuments({ asset: "QUESTION_CREDITS", balance: 600 }), 5);
      assert.equal((await view(gamers[0], 226)).quest.entries.length, 2);
      await release("completion-eod-release", {}, 230);
      await all("completion-eod-save", { draftVersion: 0, data: { progress: "PARTIAL", learned: "I can explain my evidence.", uncertain: "I need more practice.", nextStep: "Review the uncertainties." } }, 231);
      await all("completion-eod-submit", { draftVersion: 1, truthful: true, data: { progress: "PARTIAL", learned: "I can explain my evidence.", uncertain: "I need more practice.", nextStep: "Review the uncertainties." } }, 235);
      assert.equal(await db.BubV2Eod.countDocuments({ submittedAt: at(235) }), 25);
      assert.equal(await db.BubV2Assessment.countDocuments(), 0);
      await release("completion-group-close", { reason: "Close this completed classroom window; private marking remains pending." }, 240);
      assert.equal((await view(gamers[0], 241)).day.state, "CLOSED"); assert.equal((await view(gamers[0], 241)).completion.day2Locked, true);
    });
    await t.test("after-class CC review, once-only rewards and mastery correction retain private originals", async () => {
      const originals = JSON.stringify(await db.BubV2DiscoveryRevision.find({ kind: "SUBMISSION" }).sort({ _id: 1 }).lean());
      for (const attempt of await db.BubV2DiscoveryAttempt.find({ runId }).lean()) {
        await call(cc, "discovery-review", { userId: attempt.userId, submissionId: attempt.submissionId, verdict: "USABLE", reviewed: true, reason: "Independently verified the preserved original synthetic conversation." }, 245);
        await call(cc, "completion-assessment-save", { userId: attempt.userId, policyVersion: 1, assessmentVersion: 0, submissionId: attempt.submissionId, data: v2AssessmentFixture(), reason: "Evidence-based private review of the preserved original baseline." }, 246);
        await call(cc, "completion-assessment-approve", { userId: attempt.userId, policyVersion: 1, assessmentVersion: 1, reviewed: true, reason: "Approve this independent AI and human review against the approved synthetic rubric." }, 247);
      }
      const evidence = await db.BubV2ForestEvidence.findOne({ userId: "g0", activity: "NETWORK", kind: "ORIGINAL" }).lean();
      const mastery = { userId: "g0", itemId: "NETWORK", evidenceId: evidence._id, mastered: true, reviewed: true, reason: "The original explanation demonstrates the mechanism with checks and limitations." };
      await call(cc, "completion-mastery", mastery, 248);
      await Promise.all(gamers.map(g => call(cc, "completion-rewards", { userId: g._id, policyVersion: 1, reason: "Settle only explicitly configured awards from verified original receipts." }, 249)));
      await call(cc, "completion-rewards", { userId: "g0", policyVersion: 1, reason: "Re-running the same eligible awards must pay nothing extra." }, 250);
      assert.equal(await db.BubV2Account.countDocuments({ asset: "TROPHIES", balance: 20 }), 25);
      assert.equal((await db.BubV2Account.findOne({ asset: "SEEDS", subjectId: "g0" }).lean()).balance, 3);
      await call(cc, "completion-mastery", { ...mastery, mastered: false, reason: "A reviewed misconception means mastery is no longer evidenced; retain the earlier review." }, 251);
      await call(cc, "completion-rewards", { userId: "g0", policyVersion: 1, reason: "Compensate the earlier seed award after the audited mastery correction." }, 252);
      assert.equal((await db.BubV2Account.findOne({ asset: "SEEDS", subjectId: "g0" }).lean()).balance, 0);
      for (const actor of [mc, gamers[0], gamers[1]]) assert.equal(JSON.stringify(await view(actor, 253)).includes("PRIVATE CC ASSESSMENT"), false);
      assert.equal(JSON.stringify(await db.BubV2DiscoveryRevision.find({ kind: "SUBMISSION" }).sort({ _id: 1 }).lean()), originals);
      assert.equal(await protect(), before);
      for (const account of await db.BubV2Account.find({ runId }).lean()) assert.equal((await db.BubV2Ledger.find({ accountId: account._id }).lean()).reduce((sum, row) => sum + row.amount, 0), account.balance);
    });
    await t.test("BSON backup restores every collection/index and replayed financial commands cannot pay twice", async () => {
      await mkdir(".data", { recursive: true });
      const directory = await mkdtemp(resolve(".data/v2-day1-restore-"));
      const inventory = await backupDatabase(connection, directory);
      assert.ok(inventory.collections.some(row => row.name === "cwBubV2Ledger" && row.count > 30));
      assert.ok(inventory.collections.some(row => row.name === "dayonerecords" && row.count === 1));
      assert.ok(inventory.collections.some(row => row.name === "credentials" && row.count === 27));
      await assert.rejects(restoreBackup(connection, directory), /empty disposable database/);
      const restoreName = `v2_qa_restore_${randomUUID().replaceAll("-", "")}`;
      const restored = await mongoose.createConnection(process.env.TEST_MONGODB_URI, { dbName: restoreName }).asPromise();
      try {
        const manifest = await restoreBackup(restored, directory);
        assert.deepEqual(manifest.collections, inventory.collections);
        await runWithCollege({ college: { _id: "acceptance" }, connection: restored, models: createModels(restored) }, async () => {
          const saved = await bubV2Models(), ledgerCount = await saved.BubV2Ledger.countDocuments();
          assert.equal(await checkPassword(fixturePassword, (await models.Credential.findById("g0").lean()).passwordHash), true);
          const beforeRestoreRetry = JSON.stringify(await saved.BubV2Account.find().sort({ _id: 1 }).lean());
          const entry = await saved.BubV2QuestEntry.findOne({ userId: "g0", kind: "COMPETITION" }).lean();
          const event = await saved.BubV2QuestEvent.findOne({ action: "quest-submit", actorId: "g0", "receipt.entryId": entry._id }).lean();
          const retry = await call(gamers[0], "quest-submit", { requestId: event.requestId, kind: "COMPETITION", text: "Original competition question from g0.", acceptStake: true, publicConsent: false }, 253);
          assert.equal(retry.entryId, entry._id);
          await call(cc, "completion-rewards", { userId: "g0", policyVersion: 1, reason: "Restored reward states must prevent duplicate grants after service recovery." }, 254);
          assert.equal(await saved.BubV2Ledger.countDocuments(), ledgerCount);
          assert.equal(JSON.stringify(await saved.BubV2Account.find().sort({ _id: 1 }).lean()), beforeRestoreRetry);
          const snapshot = await view(gamers[0], 254); assert.equal(snapshot.day.state, "CLOSED"); assert.equal(snapshot.completion.day2Locked, true);
          assert.equal(JSON.stringify(snapshot).includes("PRIVATE CC ASSESSMENT"), false);
          assert.equal((await saved.BubV2DiscoveryRevision.countDocuments({ kind: "SUBMISSION" })), 25);
        });
      } finally {
        assert.equal(restored.name, restoreName); assert.notEqual(restored.name, connection.name);
        await restored.dropDatabase(); await restored.close();
      }
      assert.equal(await protect(), before);
    });
    await t.test("the same user/cohort IDs in a second college cannot read or mutate this run", async () => {
      await runWithCollege({ college: { _id: "other-acceptance" }, connection: otherConnection, models: createModels(otherConnection) }, async () => {
        await models.User.create(cc); const isolated = await bubV2Models();
        await assert.rejects(bubV2Snapshot(cc, { runId }, at(254)), e => e.status === 404);
        await assert.rejects(call(cc, "completion-rewards", { userId: "g0", policyVersion: 1, reason: "A foreign college cannot settle rewards in another tenant." }, 254), e => e.status === 404);
        assert.equal(await isolated.BubV2QuestEntry.countDocuments(), 0); assert.equal(await isolated.BubV2Assessment.countDocuments(), 0); assert.equal(await isolated.BubV2Ledger.countDocuments(), 0);
      });
      assert.equal(await protect(), before);
    });
  }); } finally { await connection.dropDatabase(); await otherConnection.dropDatabase(); await connection.close(); await otherConnection.close(); }
});
