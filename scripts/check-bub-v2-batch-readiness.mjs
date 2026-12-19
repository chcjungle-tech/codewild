import mongoose from "mongoose";
import { writeFile } from "node:fs/promises";
import { createBubV2Models } from "../lib/bub-v2-models.js";
import { inspectBubV2Readiness } from "../lib/bub-v2-readiness.js";
import { mongoNetworkOptions } from "../lib/mongo-network.js";

const args = Object.fromEntries(process.argv.slice(2).map(value => {
  const match = /^--(database|cohort|run|learners|output|uri-env)=(.+)$/.exec(value);
  if (!match) throw new Error("Use --database=NAME --cohort=ID --run=ID [--learners=25] [--uri-env=MONGODB_URI] [--output=PRIVATE_PATH].");
  return [match[1], match[2]];
}));
if (!args.database || !/^[A-Za-z0-9_-]{1,63}$/.test(args.database) || !args.cohort || !args.run) throw new Error("Specify the exact tenant database, cohort and saved V2 run. No default/live batch is selected automatically.");
const variable = args["uri-env"] || "MONGODB_URI";
if (!["MONGODB_URI", "TENANT_MONGODB_URI", "MASTER_MONGODB_URI"].includes(variable) || !process.env[variable]) throw new Error("Select a configured server-only MongoDB environment variable; never pass a credential URI in command arguments.");
let client;
const metadata = mongoose.createConnection(); metadata.config.autoCreate = false; metadata.config.autoIndex = false;
try {
  const schemas = Object.values(createBubV2Models(metadata));
  const indexRequirements = schemas.map(model => ({ collection: model.collection.name, indexes: model.schema.indexes() }));
  client = new mongoose.mongo.MongoClient(process.env[variable], { ...mongoNetworkOptions(), dbName: args.database, serverSelectionTimeoutMS: 8000, maxPoolSize: 2 });
  await client.connect(); const database = client.db();
  const hello = await database.admin().command({ hello: 1 });
  if (!hello.setName && hello.msg !== "isdbgrid") throw new Error("Transaction-capable replica set/sharded cluster required.");
  const session = client.startSession();
  try { await session.withTransaction(async () => { await database.collection("users").findOne({}, { projection: { _id: 1 }, session }); }); } finally { await session.endSession(); }
  const report = await inspectBubV2Readiness(database, { cohortId: args.cohort, runId: args.run, expectedLearners: Number(args.learners || 25) }, indexRequirements);
  if (args.output) await writeFile(args.output, JSON.stringify(report, null, 2), { flag: "wx", mode: 0o600 });
  console.log(JSON.stringify(report, null, 2)); process.exitCode = report.automatedChecksPassed ? 0 : 1;
} catch (error) {
  // Native driver messages may contain deployment/connection details.
  console.error(`Readiness inspection could not complete (${error.codeName || error.code || error.name}). No initialization/release command was run.`); process.exitCode = 1;
} finally { await client?.close(); await metadata.close(); }
