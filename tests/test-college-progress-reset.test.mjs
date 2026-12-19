import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { inventoryDatabase } from "../lib/college-admin.js";
import { prepareTestCollegeProgressReset, applyTestCollegeProgressReset, testCollegeResetPlan, documentDigest } from "../lib/test-college-progress-reset.js";

test("test-college reset preserves accounts and content, clears progress and rolls back failures", async () => {
  const client = new mongoose.mongo.MongoClient(process.env.TEST_MONGODB_URI);
  await client.connect();
  const db = client.db("isolated_progress_reset_test");
  try {
    await db.collection("users").insertMany(Array.from({ length: 33 }, (_, i) => ({ _id: `u${i}`, role: i < 27 ? "GAMER" : "CENTRE_COMMAND", cohortId: "alpha", email: `u${i}@example.test`, hp: 1, energy: 1, xp: 100, characterKey: "old", authVersion: 4 })));
    await db.collection("credentials").insertOne({ _id: "credential", hash: "unchanged-secret-hash" });
    await db.collection("teams").insertOne({ _id: "team", members: ["u1", "u2"] });
    await db.collection("cohorts").insertOne({ _id: "alpha", attendanceAssessedThrough: "2026-12-01", workingCalendar: { timeZone: "Asia/Kolkata" } });
    await db.collection("weekonereleases").insertOne({ _id: "release", days: [{ day: 1, state: "OPEN", openedAt: new Date(), content: { title: "Keep authored content" }, draft: { title: "Keep draft" } }] });
    await db.collection("dayonesetups").insertOne({ _id: "setup", draft: { genres: ["Automobiles", "Nature", "Economics", "Space"] }, released: { old: true }, versions: [1] });
    await db.collection("weekoneprograms").insertOne({ _id: "program", data: { rules: [{ version: 1, text: "Keep rules", publishedAt: new Date() }], rounds: [], challenges: [] } });
    await db.collection("researchselections").insertOne({ _id: "selection", bank: "keep", assignments: ["u1"], offers: ["old"] });
    for (const name of ["attendanceresults", "dayonerecords", "energy", "pipprogresses", "cwBubV2Runs"]) await db.collection(name).insertOne({ _id: "old-progress" });
    const plan = await testCollegeResetPlan(db);
    assert.equal(plan.players, 27);
    const backup = await inventoryDatabase({ db, name: db.databaseName });
    const credentials = documentDigest(await db.collection("credentials").find().toArray());
    const session = client.startSession();
    const options = { expectedDatabase: db.databaseName, backupInventory: backup, session, now: new Date("2026-12-17T06:00:00Z") };
    try {
      await assert.rejects(session.withTransaction(async () => { await applyTestCollegeProgressReset(db, options); throw new Error("Simulated failure"); }), /Simulated failure/);
      assert.deepEqual((await inventoryDatabase({ db, name: db.databaseName })).collections, backup.collections);
      await assert.rejects(session.withTransaction(() => applyTestCollegeProgressReset(db, { ...options, expectedDatabase: "other-college" })), /reviewed target/);
      const changed = structuredClone(backup); changed.collections.find(c => c.name === "users").sha256 = "invalid";
      await assert.rejects(session.withTransaction(() => applyTestCollegeProgressReset(db, { ...options, backupInventory: changed })), /Data changed after backup/);
      let result;
      const preparedState = await prepareTestCollegeProgressReset(db, options);
      await session.withTransaction(async () => { result = await applyTestCollegeProgressReset(db, { ...options, preparedState }); });
      assert.equal(result.playersReset, 27);
      for (const item of plan.collections.filter(c => c.action === "CLEAR_PROGRESS")) assert.equal(await db.collection(item.name).countDocuments(), 0);
      const player = await db.collection("users").findOne({ _id: "u0" });
      assert.equal(player.hp, 5); assert.equal(player.energy, 3); assert.equal(player.xp, 0); assert.equal(player.authVersion, 5); assert.equal(player.characterKey, undefined);
      assert.equal(player.attendanceTrackingStartDay, "2026-12-17");
      assert.equal((await db.collection("users").findOne({ _id: "u32" })).xp, 100);
      assert.equal(await db.collection("users").countDocuments(), 33);
      assert.equal(documentDigest(await db.collection("credentials").find().toArray()), credentials);
      const day = (await db.collection("weekonereleases").findOne()).days[0];
      assert.equal(day.state, "DRAFT"); assert.equal(day.openedAt, undefined); assert.equal(day.content.title, "Keep authored content"); assert.equal(day.draft.title, "Keep draft");
      assert.equal((await db.collection("dayonesetups").findOne()).draft.genres.length, 4);
      assert.equal((await db.collection("weekoneprograms").findOne()).data.rules[0].publishedAt, undefined);
      assert.deepEqual((await db.collection("researchselections").findOne()).assignments, []);
      assert.equal((await db.collection("cohorts").findOne()).attendanceAssessedThrough, undefined);
      await db.collection("unknown_authored_content").insertOne({ _id: "preserve" });
      await assert.rejects(testCollegeResetPlan(db), /Unclassified nonempty collection/);
    } finally { await session.endSession(); }
  } finally { await db.dropDatabase(); await client.close(); }
});
