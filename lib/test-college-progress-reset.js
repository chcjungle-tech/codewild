// Operator-only data reset helpers; not imported by any application route.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import mongoose from "mongoose";
import { MAX_ENERGY, MAX_LIVES } from "./rules.js";
import { blankProgram } from "./week-one-program-rules.js";
import { localParts } from "./day-one-rules.js";

const progress = new Set([
  "pipprogresses", "levelonerewards", "flightopenings", "crasharrivals", "notificationreceipts", "weekonedeliveries", "weekonelearners", "weekoneattempts", "weekonelevels", "weekonetickets", "weekonebatches", "weekoneevents", "dayonerecords", "dayoneevents",
  "privatereportfiles", "tasks", "taskevents", "projectattempts", "projectevents", "attendances", "attendanceresults", "attendanceevents", "extraplaysessions", "trophies", "experiences", "rewardmigrations", "energy", "rescues", "progresses", "journals", "messages", "proposals", "clientevents", "coachings", "clearances", "labs", "labcheckpoints", "helptickets", "supportevents", "supportinterventions", "supportattempts", "technicalissues", "discoverybaselines", "effortsessions", "effortwrites", "verifiedcomparisons", "growthreports", "playerresultnotices",
]);
const adjusted = new Set(["users", "cohorts", "weekonereleases", "dayonesetups", "weekoneprograms", "researchselections"]);
const preserved = new Set(["credentials", "teams", "calendarevents", "platformmanagementevents", "teammembershipevents"]);
const playerFields = ["hp", "energy", "xp", "trophies", "streak", "drops", "dailyXp", "dailyTrophies", "rewardVersion", "effortLock", "pipGeneration", "characterKey", "characterVariant", "lastSettledDay", "xpDay", "trophyDay", "attendanceTrackingStartDay"];
const clearedDayFields = ["openedAt", "openedBy", "closedAt", "closedBy", "agenda", "rulesVersion", "preparedAt", "preparedBy", "completionPinnedAt", "champion", "releasedAt"];
export const resetProgressCollection = name => progress.has(name) || name.startsWith("cwBubV2");
export const documentDigest = documents => {
  const hash = createHash("sha256");
  for (const document of [...documents].sort((a, b) => String(a._id).localeCompare(String(b._id)))) hash.update(mongoose.mongo.BSON.serialize(document));
  return hash.digest("hex");
};
async function collectionRows(db, name, session) { return db.collection(name).find({}, { session }).toArray(); }
function identity(rows) {
  return rows.map(row => { const copy = { ...row }; delete copy.authVersion; if (row.role === "GAMER") for (const field of playerFields) delete copy[field]; return copy; });
}

export async function testCollegeResetPlan(database) {
  const collections = [];
  for (const item of await database.listCollections({}, { nameOnly: false }).toArray()) {
    if (item.name.startsWith("system.")) continue;
    assert.equal(item.type, "collection", "Review views/time-series collections separately before reset.");
    const count = await database.collection(item.name).countDocuments();
    assert.ok(!count || resetProgressCollection(item.name) || adjusted.has(item.name) || preserved.has(item.name), `Unclassified nonempty collection: ${item.name}; reset aborted before deletion.`);
    collections.push({ name: item.name, count, action: resetProgressCollection(item.name) ? "CLEAR_PROGRESS" : adjusted.has(item.name) ? "RESET_STATE_PRESERVE_CONTENT" : "PRESERVE" });
  }
  const users = await collectionRows(database, "users");
  return { database: database.databaseName, accountCount: users.length, players: users.filter(row => row.role === "GAMER").length, credentials: await database.collection("credentials").countDocuments(), progressDocuments: collections.filter(row => row.action === "CLEAR_PROGRESS").reduce((sum, row) => sum + row.count, 0), collections };
}

const preparedStates = new WeakSet();
export async function prepareTestCollegeProgressReset(database, { expectedDatabase, backupInventory, session }) {
  assert.equal(database.databaseName, expectedDatabase, "The resolved database must match the reviewed target.");
  assert.equal(backupInventory?.dbName, expectedDatabase, "A verified backup of the exact target is required.");
  const mutable = backupInventory.collections.filter(row => row.count > 0 && (adjusted.has(row.name) || resetProgressCollection(row.name)));
  // Match all changed collections against the backup before making any mutation.
  for (const item of mutable) {
    const rows = await database.collection(item.name).find({}, { session }).sort({ _id: 1 }).toArray();
    const hash = createHash("sha256"); for (const row of rows) hash.update(mongoose.mongo.BSON.serialize(row));
    assert.equal(hash.digest("hex"), item.sha256, `Data changed after backup: ${item.name}; transaction aborted.`);
  }
  const users = await collectionRows(database, "users", session);
  const cohorts = await collectionRows(database, "cohorts", session);
  const programs = await collectionRows(database, "weekoneprograms", session);
  const originalIdentities = documentDigest(identity(users));
  for (const program of programs) {
    const keys = new Set([...Object.keys(blankProgram()), "progressionMode", "signoff"]);
    assert.ok(Object.keys(program.data || {}).every(key => keys.has(key)), "Review additional authored programme fields before resetting.");
    assert.equal(program.data?.rounds?.length || 0, 0, "Review authored rounds before resetting.");
    assert.equal(program.data?.challenges?.length || 0, 0, "Review authored challenges before resetting.");
  }
  const releases = await collectionRows(database, "weekonereleases", session);
  const state = { database, backupInventory, mutable, users, cohorts, programs, releases, originalIdentities };
  preparedStates.add(state);
  return state;
}

export async function applyTestCollegeProgressReset(database, { expectedDatabase, backupInventory, session, now = new Date(), preparedState }) {
  assert.equal(database.databaseName, expectedDatabase, "The resolved database must match the reviewed target.");
  assert.ok(session?.inTransaction(), "Reset requires a transaction.");
  const state = preparedState || await prepareTestCollegeProgressReset(database, { expectedDatabase, backupInventory, session });
  assert.ok(preparedStates.has(state) && state.database === database && state.backupInventory === backupInventory, "A verified state of this exact database and backup is required.");
  const { mutable, users, cohorts, programs, releases, originalIdentities } = state;
  const removed = {};
  for (const item of mutable.filter(row => resetProgressCollection(row.name))) {
    removed[item.name] = (await database.collection(item.name).deleteMany({}, { session })).deletedCount;
    assert.equal(removed[item.name], item.count, `Progress changed after backup: ${item.name}`);
  }
  for (const release of releases) {
    const days = release.days.map(saved => {
      const day = { ...saved, state: "DRAFT" }; for (const key of clearedDayFields) delete day[key]; return day;
    });
    await database.collection("weekonereleases").updateOne({ _id: release._id }, { $set: { days }, $inc: { revision: 1 } }, { session });
  }
  await database.collection("dayonesetups").updateMany({}, { $unset: { released: "", champion: "" }, $set: { versions: [] }, $inc: { revision: 1, editVersion: 1 } }, { session });
  await database.collection("researchselections").updateMany({}, { $set: { offers: [], assignments: [] }, $inc: { revision: 1 } }, { session });
  for (const program of programs) {
    const data = blankProgram();
    for (const key of ["settings", "faq", "groups", "progressionMode"]) if (program.data?.[key] !== undefined) data[key] = program.data[key];
    data.rules = (program.data?.rules || []).map(saved => { const rule = { ...saved }; delete rule.publishedAt; delete rule.publishedBy; return rule; });
    await database.collection("weekoneprograms").updateOne({ _id: program._id }, { $set: { data }, $inc: { version: 1 } }, { session });
  }
  const tracking = new Map(cohorts.map(cohort => [cohort._id, localParts(now, cohort.workingCalendar?.timeZone || "Asia/Kolkata").day]));
  for (const cohort of cohorts) await database.collection("cohorts").updateOne({ _id: cohort._id }, { $set: { currentWeek: 1, attendanceTrackingStartDay: tracking.get(cohort._id) }, $unset: { attendanceAssessedThrough: "" }, $inc: { version: 1, rosterVersion: 1, accessRevision: 1, calendarAttendanceLock: 1 } }, { session });
  const userUpdates = [];
  for (const user of users) {
    const values = { authVersion: (user.authVersion ?? 1) + 1 }, unset = {};
    if (user.role === "GAMER") {
      Object.assign(values, { hp: MAX_LIVES, energy: MAX_ENERGY, xp: 0, trophies: 0, streak: 0, drops: 0, dailyXp: 0, dailyTrophies: 0, rewardVersion: 2, effortLock: 0, pipGeneration: (user.pipGeneration ?? 1) + 1, attendanceTrackingStartDay: tracking.get(user.cohortId || "alpha") });
      assert.ok(values.attendanceTrackingStartDay, "Every player needs a known cohort before reset.");
      for (const field of ["characterKey", "characterVariant", "lastSettledDay", "xpDay", "trophyDay"]) unset[field] = "";
    }
    userUpdates.push({ updateOne: { filter: { _id: user._id }, update: { $set: values, ...(Object.keys(unset).length ? { $unset: unset } : {}) } } });
  }
  if (userUpdates.length) await database.collection("users").bulkWrite(userUpdates, { session });
  const after = await collectionRows(database, "users", session);
  assert.equal(documentDigest(identity(after)), originalIdentities, "Account identity, roles, permissions, avatar or roster changed.");
  return { playersReset: users.filter(row => row.role === "GAMER").length, accountsPreserved: users.length, removed, hp: MAX_LIVES, legacyEnergy: MAX_ENERGY, xp: 0, trophies: 0, days: "DRAFT", oldSessionsInvalidated: true, v2: "No V2 session is opened or funded; CC prepares the new V2 run explicitly." };
}
