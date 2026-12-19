import assert from "node:assert/strict";
import mongoose from "mongoose";
import { randomUUID, createHash } from "node:crypto";
import { mkdir, writeFile, chmod, readdir, readFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { backupDatabase, restoreBackup, inventoryDatabase } from "../lib/college-admin.js";
import { testCollegeResetPlan, prepareTestCollegeProgressReset, applyTestCollegeProgressReset } from "../lib/test-college-progress-reset.js";
import { mongoNetworkOptions } from "../lib/mongo-network.js";

const args = Object.fromEntries(process.argv.slice(2).map(arg => arg === "--apply" ? ["apply", true] : (() => { const match = /^--(expected-college-id|expected-database|verified-backup)=(.+)$/.exec(arg); assert.ok(match, "Use --expected-college-id=ID --expected-database=NAME [--apply] [--verified-backup=PATH]."); return [match[1], match[2]]; })()));
const registryClient = new mongoose.mongo.MongoClient(process.env.MASTER_MONGODB_URI || process.env.MONGODB_URI, { ...mongoNetworkOptions(), serverSelectionTimeoutMS: 8000, maxPoolSize: 2 });
let tenantClient, maintenance, replica, verifyClient, registry, college, outcome, resetCommitted = false, verified = false;
const operationId = randomUUID(), reason = "User requested clearing existing college-for-test progress to restart CC, MC and Player testing from scratch.";
try {
  await registryClient.connect(); registry = registryClient.db(process.env.MASTER_DB_NAME || "jungle_platform");
  college = await registry.collection("colleges").findOne({ slug: "college-for-test" });
  assert.ok(college && college.status === "ACTIVE", "The named test college must exist and be ACTIVE.");
  assert.equal(String(college._id), args["expected-college-id"], "College identity does not match the reviewed target.");
  assert.equal(college.dbName, args["expected-database"], "Database does not match the reviewed target.");
  assert.notEqual(college.dbName, registry.databaseName, "Never reset the registry database.");
  assert.equal(await registry.collection("colleges").countDocuments({ dbName: college.dbName }), 1, "The test database must not be shared by registered colleges.");
  const uri = college.connectionProfile === "LEGACY" ? process.env.MONGODB_URI : process.env.TENANT_MONGODB_URI || process.env.MONGODB_URI;
  tenantClient = new mongoose.mongo.MongoClient(uri, { ...mongoNetworkOptions(), dbName: college.dbName, serverSelectionTimeoutMS: 8000, maxPoolSize: 3 });
  await tenantClient.connect(); const database = tenantClient.db(), source = { db: database, name: database.databaseName };
  const plan = await testCollegeResetPlan(database);
  if (!args.apply) { console.log(JSON.stringify({ mode: "READ_ONLY", college: college.slug, ...plan }, null, 2)); }
  else {
    const revision = college.accessRevision ?? 1;
    maintenance = await registry.collection("colleges").findOneAndUpdate({ _id: college._id, slug: "college-for-test", dbName: college.dbName, status: "ACTIVE", ...(college.accessRevision === undefined ? { accessRevision: { $exists: false } } : { accessRevision: revision }) }, { $set: { status: "MAINTENANCE", accessRevision: revision + 1 } }, { returnDocument: "after" });
    assert.ok(maintenance, "College state changed before reset; no data was removed.");
    console.log("Test college is temporarily in maintenance. Backing up all collections before reset.");
    const folder = args["verified-backup"] ? resolve(args["verified-backup"]) : resolve(".data/backups", `college-for-test-progress-${Date.now()}-${operationId}`);
    assert.ok(folder.startsWith(resolve(".data/backups") + "\\college-for-test-progress-"), "Backup must be a named test-college backup inside this workspace.");
    await mkdir(folder, { recursive: true });
    const backup = args["verified-backup"] ? mongoose.mongo.BSON.deserialize(await readFile(join(folder, "manifest.bson"))) : await backupDatabase(source, folder);
    assert.equal(backup.dbName, college.dbName, "Backup must belong to the exact reset target.");
    if (args["verified-backup"]) assert.equal(JSON.parse(await readFile(join(folder, "restore-verified.json"), "utf8")).localDisposableRestore, true);
    for (const file of await readdir(folder)) await chmod(join(folder, file), 0o600);
    console.log("Backup written and integrity checked. Verifying restore in a local disposable database.");
    replica = await MongoMemoryReplSet.create({ binary: { version: "7.0.24" }, replSet: { count: 1 } });
    verifyClient = new mongoose.mongo.MongoClient(replica.getUri("test_college_reset_restore")); await verifyClient.connect();
    const restored = await restoreBackup({ db: verifyClient.db(), name: verifyClient.db().databaseName }, folder);
    assert.deepEqual(restored.collections, backup.collections, "Backup restore did not match the source.");
    if (!args["verified-backup"]) await writeFile(join(folder, "restore-verified.json"), JSON.stringify({ verifiedAt: new Date(), localDisposableRestore: true, collections: restored.collections.length }, null, 2), { flag: "wx", mode: 0o600 });
    console.log("Backup restore verified. Comparing live progress with the backup while the college remains in maintenance.");
    const preparedState = await prepareTestCollegeProgressReset(database, { expectedDatabase: college.dbName, backupInventory: backup });
    console.log("Live progress matches the verified backup. Resetting test progress in one transaction.");
    const session = tenantClient.startSession();
    try { await session.withTransaction(async () => { outcome = await applyTestCollegeProgressReset(database, { expectedDatabase: college.dbName, backupInventory: backup, session, preparedState }); }, { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" }, readPreference: "primary" }); resetCommitted = true; } finally { await session.endSession(); }
    console.log("Reset transaction committed. Verifying all cleared and preserved collections.");
    const after = await inventoryDatabase(source), beforeByName = new Map(backup.collections.map(row => [row.name, row]));
    for (const item of after.collections) {
      const action = plan.collections.find(row => row.name === item.name)?.action;
      if (action === "CLEAR_PROGRESS") assert.equal(item.count, 0, `Progress reappeared: ${item.name}`);
      if (action === "PRESERVE") assert.equal(item.sha256, beforeByName.get(item.name)?.sha256, `Preserved collection changed: ${item.name}`);
    }
    assert.equal(await database.collection("credentials").countDocuments(), plan.credentials);
    const report = { operationId, college: college.slug, database: college.dbName, reason, ...outcome, credentialsPreserved: plan.credentials, backup: folder, backupManifestSha256: createHash("sha256").update(mongoose.mongo.BSON.serialize(backup)).digest("hex"), verifiedAt: new Date() };
    await writeFile(join(folder, "reset-result.json"), JSON.stringify(report, null, 2), { flag: "wx", mode: 0o600 });
    await registry.collection("platformaudits").insertOne({ _id: operationId, actor: "operator:user-request", collegeId: college._id, action: "TEST_COLLEGE_PROGRESS_RESET", detail: { reason, backup: folder, players: outcome.playersReset }, createdAt: new Date() });
    verified = true;
    console.log(JSON.stringify(report, null, 2));
  }
} catch (error) {
  console.error(`${error.name}: ${/^(Mongo|Mongoose)/.test(error.name) ? `Database operation failed (code ${error.code ?? "unknown"}, ${error.codeName ?? "unknown"}); inspect the backup/result before retrying.` : error.message}`);
  process.exitCode = 1;
} finally {
  if (maintenance && (!resetCommitted || verified)) {
    const restored = await registry.collection("colleges").updateOne({ _id: maintenance._id, slug: "college-for-test", dbName: college.dbName, status: "MAINTENANCE", accessRevision: maintenance.accessRevision }, { $set: { status: "ACTIVE" } });
    if (restored.modifiedCount !== 1) { console.error("College status changed externally; automatic reactivation was not performed."); process.exitCode = 1; }
  }
  if (maintenance && resetCommitted && !verified) console.error("Reset committed but verification is incomplete; college remains in MAINTENANCE pending inspection of the backup and reset result.");
  await verifyClient?.close(); await replica?.stop(); await tenantClient?.close(); await registryClient.close();
}
