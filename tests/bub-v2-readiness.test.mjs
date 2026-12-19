import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import { models, createModels } from "../lib/db.js";
import { runWithCollege } from "../lib/college-context.js";
import { bubV2Models } from "../lib/bub-v2-models.js";
import { prepareBubV2, bubV2Action } from "../lib/bub-v2-foundation.js";
import { inspectBubV2Readiness } from "../lib/bub-v2-readiness.js";
import { v2ContentFixture, v2ForestFixture, v2DailyFixture } from "./bub-v2-content-fixture.mjs";
import { v2ApprovedPolicyFixture } from "./bub-v2-final-fixture.mjs";
import { hashPassword } from "../lib/password.js";
import { inventoryDatabase } from "../lib/college-admin.js";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

test("batch readiness is read-only, validates exact targets/accounts/indexes and cannot stand in for human approval", { skip: !process.env.TEST_MONGODB_URI, timeout: 120000 }, async () => {
  const connection = await mongoose.createConnection(process.env.TEST_MONGODB_URI, { dbName: `v2_readiness_${Date.now()}` }).asPromise();
  try { await runWithCollege({ college: { _id: "readiness" }, connection, models: createModels(connection) }, async () => {
    const db = await bubV2Models(); await Promise.all([models.User, models.Credential, models.Cohort, ...Object.values(db)].map(model => model.init()));
    const make = (id, role) => ({ _id: id, name: id, role, cohortId: "batch", email: `${id}@readiness.invalid` });
    const cc = make("cc", "CENTRE_COMMAND"), mc = make("mc", "MISSION_COMMANDER"), g0 = make("g0", "GAMER"), g1 = make("g1", "GAMER");
    await models.User.insertMany([cc, mc, g0, g1]); await models.Cohort.create({ _id: "batch", name: "Readiness only", college: "Synthetic", startDate: "2026-12-17" });
    const passwordHash = await hashPassword("Synthetic-only-private-password");
    await models.Credential.insertMany([mc, g0, g1].map(user => ({ _id: user._id, passwordHash, mustChangePassword: false })));
    const now = new Date();
    const runId = (await prepareBubV2(cc, { runKey: "fresh", name: "Fresh class", reason: "Synthetic read-only preflight acceptance.", groups: [{ id: "group", name: "Group", members: ["g0", "g1"], commanderId: "mc" }] }, now)).programme.id;
    const target = { cohortId: "batch", runId, expectedLearners: 2 }, indexes = Object.values(db).map(model => ({ collection: model.collection.name, indexes: model.schema.indexes() }));
    const inspect = async (options = target) => inspectBubV2Readiness(connection.db, options, indexes, now);
    const action = (name, body) => bubV2Action(cc, name, { runId, contentVersion: 1, ...(/^(forest|daily)-/.test(name) ? { packVersion: 1 } : {}), ...(/^(forest|daily|completion)-/.test(name) ? { requestId: randomUUID() } : {}), ...body }, now);
    const incomplete = await inspect(); assert.equal(incomplete.automatedChecksPassed, false); assert.ok(incomplete.checks.some(row => row.id === "curriculum" && row.status === "BLOCKED"));
    const futureDate = new Date(+now + 86400000).toISOString().slice(0, 10);
    await action("content-save", { contentVersion: 0, content: v2ContentFixture({ date: futureDate, startTime: "09:00", timeZone: "UTC" }) }); await action("content-approve", { reviewed: true, reason: "Explicit synthetic approval, not real-batch content." });
    for (const [prefix, content] of [["forest", v2ForestFixture()], ["daily", v2DailyFixture()]]) { await action(`${prefix}-content-save`, { packVersion: 0, content }); await action(`${prefix}-content-approve`, { reviewed: true, reason: "Approve complete synthetic content for preflight tests." }); }
    await action("completion-policy-save", { policyVersion: 0, data: v2ApprovedPolicyFixture() }); await action("completion-policy-approve", { policyVersion: 1, reviewed: true, reason: "Approve explicit synthetic amounts and maxima for this test only." });
    const before = await inventoryDatabase(connection), report = await inspect();
    assert.equal(report.automatedChecksPassed, true, JSON.stringify(report.checks.filter(row => row.status !== "PASS")));
    assert.equal(report.humanSignOffPending.length, 3); assert.equal(JSON.stringify(report).includes(passwordHash), false);
    const cli = await promisify(execFile)(process.execPath, ["scripts/check-bub-v2-batch-readiness.mjs", `--database=${connection.name}`, "--cohort=batch", `--run=${runId}`, "--learners=2"], { env: { ...process.env, MONGODB_URI: process.env.TEST_MONGODB_URI }, windowsHide: true });
    const cliReport = JSON.parse(cli.stdout);
    assert.equal(cliReport.schema, "vow-v2-day1-preflight-v1");
    assert.equal(cliReport.automatedChecksPassed, true);
    assert.deepEqual((await inventoryDatabase(connection)).collections, before.collections, "inspection creates no documents, collections or indexes");
    assert.equal((await inspect({ ...target, cohortId: "foreign" })).automatedChecksPassed, false);
    assert.equal((await inspect({ ...target, expectedLearners: 25 })).automatedChecksPassed, false);
    await models.Credential.updateOne({ _id: "g0" }, { $set: { mustChangePassword: true } });
    assert.equal((await inspect()).checks.find(row => row.id === "credentials").status, "BLOCKED");
    await models.Credential.updateOne({ _id: "g0" }, { $set: { mustChangePassword: false } });
    const groupAccount = await db.BubV2Account.findOne({ asset: "QUESTION_CREDITS" }); groupAccount.correctionDebt = 1; await groupAccount.save();
    assert.equal((await inspect()).checks.find(row => row.id === "opening-accounts").status, "BLOCKED");
    groupAccount.correctionDebt = 0; await groupAccount.save();
    const ledgerModel = db.BubV2Ledger, required = ledgerModel.schema.indexes()[0][0], actual = await ledgerModel.collection.indexes();
    const index = actual.find(row => JSON.stringify(row.key) === JSON.stringify(required)); await ledgerModel.collection.dropIndex(index.name);
    const countBeforeMissingIndex = await ledgerModel.countDocuments();
    assert.equal((await inspect()).checks.find(row => row.id === `indexes:${ledgerModel.collection.name}`).status, "BLOCKED");
    assert.equal(await ledgerModel.countDocuments(), countBeforeMissingIndex); assert.equal((await ledgerModel.collection.indexes()).some(row => row.name === index.name), false, "readiness must not repair indexes implicitly");
  }); } finally { await connection.dropDatabase(); await connection.close(); }
});
