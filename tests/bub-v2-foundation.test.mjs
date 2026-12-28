import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { connect, models, createModels } from "../lib/db.js";
import { runWithCollege } from "../lib/college-context.js";
import { createBubV2Models, bubV2Models } from "../lib/bub-v2-models.js";
import { prepareBubV2, bubV2Snapshot, bubV2Action, bubV2PreparationOptions } from "../lib/bub-v2-foundation.js";
import { programmeVersion, BUB_V2_GENRES, BUB_V2_PROGRAMME } from "../lib/bub-v2-policy.js";
import { bubV2SessionUser } from "../lib/bub-v2-session.js";
import { signToken } from "../lib/session-token.js";
import { createBubV2Handler } from "../lib/bub-v2-http.js";
import { baselineScore, frozenRubric, desiredRewards } from "../lib/day-one-rules.js";
import { playerEnergy, spendPlayerEnergy } from "../lib/rules.js";
import { fixtureConfig } from "./day-one-fixture.mjs";

test("Version 2 never infers a programme from a historical policy name", () => {
  for (const record of [undefined, {}, { rubricVersion: "wild6-day1-v2-33" }, { programmeVersion: 1 }])
    assert.equal(programmeVersion(record), 1);
  assert.throws(() => programmeVersion({ programmeVersion: 2 }), /unsupported/);
  assert.throws(() => programmeVersion({ programmeId: "unknown" }), /unsupported/);
  assert.deepEqual(BUB_V2_GENRES.map(genre => genre.name), ["Automobiles", "Nature", "Economics", "Space"]);
});

const account = (id, role, cohortId = "v2-cohort", extra = {}) => ({
  _id: id, name: id, email: `${id}@v2.invalid`, role, cohortId, rewardVersion: 2, ...extra,
});
const cc = account("cc", "CENTRE_COMMAND"), mc = account("mc", "MISSION_COMMANDER"),
  otherMC = account("other-mc", "MISSION_COMMANDER"), g0 = account("g0", "GAMER"),
  g1 = account("g1", "GAMER"), g2 = account("g2", "GAMER"),
  outsider = account("outside", "GAMER", "other-cohort");
const preparation = (runKey = "day-one") => ({
  runKey, name: "Version 2 Day 1 fixture", reason: "Explicit synthetic CC preparation, preserving Version 1.",
  groups: [
    { id: "a", name: "Temporary A", members: ["g0", "g1"], commanderId: "mc" },
    { id: "b", name: "Temporary B", members: ["g2"], commanderId: "other-mc" },
  ],
});
async function users() {
  await models.User.insertMany([cc, mc, otherMC, g0, g1, g2, outsider]);
  await models.Cohort.create({ _id: cc.cohortId, name: "Synthetic", college: "Fixture", startDate: "2026-12-17" });
}

test("Version 2 preparation, account isolation, permissions and API boundary", {
  skip: !process.env.TEST_MONGODB_URI, timeout: 120000,
}, async t => {
  const uri = new URL(process.env.TEST_MONGODB_URI);
  uri.pathname = `/bub_v2_${Date.now()}`;
  process.env.MONGODB_URI = uri.toString();
  await connect();
  const db = await bubV2Models();
  await Promise.all([...Object.values(db), models.User, models.Cohort, models.Credential,
    models.DayOneRecord, models.DayOneSetup, models.WeekOneProgram, models.WeekOneRelease,
    models.QuestWeek, models.QuestQuestion].map(model => model.init()));
  let runId, beforeV1;
  const legacySnapshot = async () => JSON.stringify(await Promise.all([
    models.User.find().sort({ _id: 1 }).lean(), models.DayOneRecord.find().sort({ _id: 1 }).lean(),
    models.DayOneSetup.find().lean(), models.WeekOneProgram.find().lean(),
    models.WeekOneRelease.find().lean(), models.QuestWeek.find().lean(), models.QuestQuestion.find().lean(),
  ]));
  try {
    await users();
    await models.DayOneRecord.create({ _id: "v1-original", cohortId: cc.cohortId, userId: "g0", version: 3,
      data: { config: fixtureConfig(), deadline: "2026-12-17T07:00:00Z", genreId: "genre-1",
        assessment: { total: 27, max: 33 }, submissions: [{ id: "original", url: "https://example.invalid/v1" }],
        ledger: [{ key: "acknowledge", amount: 2 }], extensions: [] } });
    await models.DayOneSetup.create({ _id: cc.cohortId, draft: fixtureConfig(), revision: 4 });
    await models.WeekOneProgram.create({ _id: cc.cohortId, data: { progressionMode: "SCHEDULED", groups: [] } });
    beforeV1 = await legacySnapshot();

    await t.test("CC preparation options expose names only within the current cohort", async () => {
      const options = await bubV2PreparationOptions(cc);
      assert.deepEqual(options.learners.map(row => row.id), ["g0", "g1", "g2"]);
      assert.equal(options.commanders.length, 2);
      assert.equal(JSON.stringify(options).includes("permissions"), false);
      assert.equal(JSON.stringify(options).includes("outside"), false);
      await assert.rejects(bubV2PreparationOptions(mc), error => error.status === 403);
      await assert.rejects(bubV2PreparationOptions(g0), error => error.status === 403);
    });

    await t.test("legacy reads do not opt in or create accounts; callers cannot override policies", async () => {
      assert.deepEqual(await bubV2Snapshot(g0), { defaultProgrammeVersion: 1, programmes: [] });
      assert.equal(await db.BubV2Account.countDocuments(), 0);
      assert.equal(await db.BubV2Run.countDocuments(), 0);
      await assert.rejects(prepareBubV2(g0, preparation()), error => error.status === 403);
      await assert.rejects(prepareBubV2(mc, preparation()), error => error.status === 403);
      for (const field of ["programmeVersion", "policies", "energy", "credits", "genres", "cohortId"])
        await assert.rejects(prepareBubV2(cc, { ...preparation(), [field]: 999 }), /server-controlled/);
      await assert.rejects(bubV2Snapshot(g0, { programmeVersion: 2 }), /server-controlled/);
      await assert.rejects(bubV2Snapshot(g0, { runId: "" }), /Run ID/);
      await assert.rejects(prepareBubV2(cc, { ...preparation(), groups: [preparation().groups[0]] }), /every active/);
      assert.equal(await db.BubV2Account.countDocuments(), 0);
    });

    await t.test("a failed opening ledger write rolls back the run, enrolments and every account", async () => {
      const create = db.BubV2Ledger.create;
      db.BubV2Ledger.create = async () => { throw new Error("Synthetic opening-write failure"); };
      try {
        await assert.rejects(prepareBubV2(cc, preparation("failed-run")), /Synthetic opening-write failure/);
      } finally {
        db.BubV2Ledger.create = create;
      }
      for (const model of Object.values(db)) assert.equal(await model.countDocuments(), 0);
    });

    await t.test("concurrent identical CC preparations create one run and one opening per account", async () => {
      const [first, second] = await Promise.all([prepareBubV2(cc, preparation()), prepareBubV2(cc, preparation())]);
      runId = first.programme.id;
      assert.equal(second.programme.id, runId);
      assert.equal(Number(first.created) + Number(second.created), 1);
      assert.equal(await db.BubV2Run.countDocuments(), 1);
      assert.equal(await db.BubV2Enrollment.countDocuments(), 3);
      assert.equal(await db.BubV2Group.countDocuments(), 2);
      assert.equal(await db.BubV2Account.countDocuments(), 5);
      assert.equal(await db.BubV2Ledger.countDocuments(), 5);
      assert.equal(await db.BubV2Audit.countDocuments(), 1);
      assert.equal(first.programme.state, "PREPARED");
      assert.deepEqual(first.programme.genres, BUB_V2_GENRES);
      await assert.rejects(prepareBubV2(cc, { ...preparation(), name: "Changed configuration" }), /different saved preparation/);
      await prepareBubV2(cc, { ...preparation(), groups: preparation().groups.reverse().map(g => ({ ...g, members: [...g.members].reverse() })) });
      assert.equal(await db.BubV2Ledger.countDocuments(), 5);
    });

    await t.test("learner, group and MC account projections are isolated", async () => {
      const own = await bubV2Snapshot(g0, { runId });
      assert.equal(own.programme.programmeVersion, 2);
      assert.equal(own.programme.capabilities.energy.spendingEnabled, false);
      assert.equal(own.programme.capabilities.questionCredits.spendingEnabled, true);
      assert.equal(own.accounts.length, 2);
      assert.equal(own.accounts.find(a => a.asset === "ENERGY").balance, 5);
      assert.equal(own.accounts.find(a => a.asset === "QUESTION_CREDITS").balance, 500);
      assert.deepEqual(own.enrollments.map(e => e.userId), ["g0"]);
      assert.equal(own.ledger.length, 2);
      assert.equal(own.groups.length, 1);
      assert.deepEqual(own.people.map(person => person.id).sort(), ["g0", "g1", "mc"]);
      assert.equal((await bubV2Snapshot(g1, { runId })).accounts.find(a => a.asset === "QUESTION_CREDITS").id,
        own.accounts.find(a => a.asset === "QUESTION_CREDITS").id);
      const staff = await bubV2Snapshot(mc, { runId });
      assert.equal(staff.groups.length, 1);
      assert.equal(staff.accounts.length, 3);
      assert.equal(staff.accounts.some(a => a.subjectId === "g2"), false);
      assert.equal((await bubV2Snapshot(cc, { runId })).accounts.length, 5);
      await assert.rejects(bubV2Snapshot(outsider, { runId }), error => error.status === 404);
      await assert.rejects(bubV2Snapshot(g0, { runId: "v1-original" }), error => error.status === 404);
      for (const action of ["spend-energy", "spend-credits", "refund", "award", "release"])
        await assert.rejects(bubV2Action(cc, action, { runId, amount: 1 }), /unavailable/);
    });

    await t.test("Team Camp shares only own-team energy and safe progress without broadening account access", async () => {
      const group=await db.BubV2Group.findOne({runId,members:'g0'}).lean();
      const scope={runId,cohortId:cc.cohortId,programmeId:BUB_V2_PROGRAMME,programmeVersion:2};
      const peerEnergy=await db.BubV2Account.findOne({runId,subjectId:'g1',asset:'ENERGY'}).lean();
      const ledgerBefore=JSON.stringify(await db.BubV2Ledger.find({runId}).sort({_id:1}).lean());
      await db.BubV2Account.updateOne({_id:peerEnergy._id},{$set:{balance:3}});
      await db.BubV2ForestResponse.create({...scope,_id:'private-peer-original',packVersion:1,userId:'g1',groupId:group._id,activity:'NETWORK',draftVersion:1,draft:'SECRET PEER DRAFT',originalId:'peer-evidence',originalText:'SECRET PEER ANSWER',originalAt:new Date()});
      try{
        const view=await bubV2Snapshot(g0,{runId}),team=view.teamCamp;
        assert.deepEqual(team.members.map(row=>row.id).sort(),['g0','g1']);
        assert.equal(team.members.find(row=>row.id==='g1').energy,3);
        assert.equal(team.members.find(row=>row.id==='g1').checkpoint,'Forest · 1/3 originals');
        assert.deepEqual(Object.keys(team.members[0]).sort(),['checkpoint','energy','id','name']);
        assert.equal(team.credits.balance,500);assert.equal(team.commanderName,'mc');
        assert.ok(!JSON.stringify(team).includes('SECRET'));assert.ok(!JSON.stringify(team).includes('g2'));
        assert.deepEqual(view.accounts.filter(row=>row.subjectType==='LEARNER').map(row=>row.subjectId),['g0']);
        assert.ok(!view.ledger.some(row=>row.accountId===peerEnergy._id));
        assert.equal((await bubV2Snapshot(mc,{runId})).teamCamp,undefined);
        assert.equal(JSON.stringify(await db.BubV2Ledger.find({runId}).sort({_id:1}).lean()),ledgerBefore);
      }finally{await db.BubV2Account.updateOne({_id:peerEnergy._id},{$set:{balance:5}});await db.BubV2ForestResponse.deleteOne({_id:'private-peer-original'});}
    });

    await t.test("second V2 run does not reset or duplicate first-run balances", async () => {
      const before = await db.BubV2Account.find({ runId }).sort({ _id: 1 }).lean();
      const next = await prepareBubV2(cc, {...preparation("another-run"),name:"Version 2 Day 1 second fixture"});
      assert.notEqual(next.programme.id, runId);
      assert.deepEqual(await db.BubV2Account.find({ runId }).sort({ _id: 1 }).lean(), before);
      assert.equal((await bubV2Snapshot(g0)).defaultProgrammeVersion, 2);
      assert.equal((await bubV2Snapshot(g0)).programmes.length, 2);
    });

    await t.test("revoked and stale identities cannot read or prepare Version 2", async () => {
      await models.User.updateOne({ _id: "mc" }, { $set: { permissions: [] } });
      await assert.rejects(bubV2Snapshot(mc, { runId }), error => error.status === 403);
      await models.User.updateOne({ _id: "mc" }, { $unset: { permissions: 1 } });
      await models.User.updateOne({ _id: "g0" }, { $set: { authVersion: 2 } });
      await assert.rejects(bubV2Snapshot(g0, { runId }), error => error.status === 401);
      await models.User.updateOne({ _id: "g0" }, { $set: { authVersion: 1 } });
      await models.Credential.create({ _id: "g0", passwordHash: "fixture", mustChangePassword: true });
      await assert.rejects(bubV2Snapshot(g0, { runId }), error => error.status === 403);
      await models.Credential.deleteOne({ _id: "g0" });
      await models.User.updateOne({ _id: "cc" }, { $set: { permissions: ["reports:read"] } });
      await assert.rejects(prepareBubV2(cc, preparation()), error => error.status === 403);
      await models.User.updateOne({ _id: "cc" }, { $unset: { permissions: 1 } });
    });

    await t.test("signed session lookup performs no legacy reward migration", async () => {
      await models.User.updateOne({ _id: "g0" }, { $set: { rewardVersion: 1 } });
      const before = await models.User.findById("g0").lean();
      assert.equal((await bubV2SessionUser(signToken("g0")))._id, "g0");
      assert.deepEqual(await models.User.findById("g0").lean(), before);
      assert.equal(await bubV2SessionUser("invalid-token"), null);
      assert.equal(await bubV2SessionUser(signToken("g0", null, 999)), null);
      await models.User.updateOne({ _id: "g0" }, { $set: { rewardVersion: 2 } });
    });

    await t.test("HTTP requests enforce authentication, origin, bounds and stored selectors", async () => {
      const handler = createBubV2Handler(async () => g0);
      const request = (method, body, origin) => new Request("http://localhost/api/v2/bub/day1", {
        method, ...(method === "POST" ? { body, headers: { "content-type": "application/json", ...(origin ? { origin } : {}) } } : {}),
      });
      const unauth = await createBubV2Handler(async () => null)(request("GET"));
      assert.equal(unauth.status, 401);
      assert.equal(unauth.headers.get("cache-control"), "private, no-store");
      assert.equal((await handler(request("POST", "{}", "https://outside.invalid"))).status, 403);
      assert.equal((await handler(request("POST", "{"))).status, 400);
      assert.equal((await handler(request("POST", "null"))).status, 400);
      assert.equal((await handler(request("POST", "[]"))).status, 400);
      assert.equal((await handler(request("POST", "x".repeat(1048577)))).status, 413);
      assert.equal((await handler(request("POST", JSON.stringify({ action: "prepare", ...preparation() })))).status, 403);
      assert.equal((await handler(new Request(`http://localhost/api/v2/bub/day1?runId=${runId}`))).status, 200);
      assert.equal((await handler(new Request(`http://localhost/api/v2/bub/day1?runId=${runId}&programmeVersion=2`))).status, 400);
      assert.equal((await handler(request("DELETE"))).status, 405);
      assert.equal((await handler(new Request("http://localhost/api/v2/bub/day1?view=setup"))).status, 403);
      const ccHandler = createBubV2Handler(async () => cc);
      assert.equal((await ccHandler(new Request("http://localhost/api/v2/bub/day1?view=setup"))).status, 200);
      assert.equal((await ccHandler(new Request("http://localhost/api/v2/bub/day1?view=setup&runId=x"))).status, 400);
      assert.equal((await ccHandler(request("POST", JSON.stringify({ action: "prepare", ...preparation() })))).status, 200);
    });

    await t.test("Version 1 records, energy, scoring and acknowledgement rules remain unchanged", async () => {
      assert.equal(await legacySnapshot(), beforeV1);
      assert.equal(playerEnergy({ hp: 5, energy: 5 }), 3);
      assert.deepEqual(spendPlayerEnergy({ hp: 5, energy: 1 }), { hp: 4, energy: 3, spent: 1, lifeChange: -1 });
      assert.equal(baselineScore(Array(5).fill(4), Array(5).fill(4), frozenRubric).max, 33);
      const config = fixtureConfig();
      assert.equal(desiredRewards({ data: { config, availableAt: config.availableAt,
        acknowledgedAt: new Date(Date.parse(config.availableAt) + 45 * 60000).toISOString() } }).acknowledge, 2);
      assert.equal((await bubV2Snapshot(g0, { runId })).accounts.find(a => a.asset === "ENERGY").balance, 5);
    });
  } finally {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
    globalThis.__codewildMongo = null;
  }
});

test("Version 2 prepares 25 learners and five groups without rewriting their Version 1 balances", {
  skip: !process.env.TEST_MONGODB_URI, timeout: 120000,
}, async () => {
  const uri = new URL(process.env.TEST_MONGODB_URI);
  uri.pathname = `/bub_v2_class_${Date.now()}`;
  process.env.MONGODB_URI = uri.toString();
  await connect();
  try {
    const db = await bubV2Models();
    await Promise.all([models.User.init(), models.Cohort.init(), models.Credential.init(),
      ...Object.values(db).map(model => model.init())]);
    const classCC = account("class-cc", "CENTRE_COMMAND", "class"),
      classMC = account("class-mc", "MISSION_COMMANDER", "class"),
      gamers = Array.from({ length: 25 }, (_, i) => account(`class-g${i}`, "GAMER", "class", { energy: i % 4 }));
    await models.User.insertMany([classCC, classMC, ...gamers]);
    await models.Cohort.create({ _id: "class", name: "25 learners", college: "Fixture", startDate: "2026-12-17" });
    const before = await models.User.find().sort({ _id: 1 }).lean();
    const result = await prepareBubV2(classCC, { runKey: "day-one", name: "25-learner Version 2 rehearsal",
      reason: "Synthetic classroom-sized foundation rehearsal.", groups: Array.from({ length: 5 }, (_, i) => ({
        id: `group-${i}`, name: `Group ${i + 1}`, commanderId: classMC._id,
        members: gamers.slice(i * 5, i * 5 + 5).map(user => user._id),
      })) });
    assert.equal(await db.BubV2Enrollment.countDocuments(), 25);
    assert.equal(await db.BubV2Account.countDocuments({ asset: "ENERGY", balance: 5 }), 25);
    assert.equal(await db.BubV2Account.countDocuments({ asset: "QUESTION_CREDITS", balance: 500 }), 5);
    assert.equal(await db.BubV2Ledger.countDocuments(), 30);
    const views = await Promise.all(gamers.map(user => bubV2Snapshot(user, { runId: result.programme.id })));
    for (const view of views) {
      assert.equal(view.accounts.length, 2);
      assert.equal(view.ledger.length, 2);
      assert.equal(view.groups[0].members.length, 5);
    }
    assert.deepEqual(await models.User.find().sort({ _id: 1 }).lean(), before);
    // An ordinary Version 1 balance update cannot spend or clamp V2 energy.
    await models.User.updateOne({ _id: gamers[0]._id }, { $set: { energy: 0, hp: 0 } });
    assert.equal((await bubV2Snapshot(gamers[0], { runId: result.programme.id })).accounts.find(a => a.asset === "ENERGY").balance, 5);
  } finally {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
    globalThis.__codewildMongo = null;
  }
});

test("Version 2 identical IDs stay isolated across college databases", {
  skip: !process.env.TEST_MONGODB_URI, timeout: 120000,
}, async () => {
  const contexts = [];
  try {
    for (let i = 0; i < 2; i++) {
      const connection = await mongoose.createConnection(process.env.TEST_MONGODB_URI, {
        dbName: `bub_v2_college_${i}_${Date.now()}`,
      }).asPromise();
      contexts.push({ college: { _id: `college-${i}`, accessRevision: 1 }, connection, models: createModels(connection) });
    }
    await Promise.all(contexts.map(context => runWithCollege(context, async () => {
      const db = createBubV2Models(context.connection);
      await Promise.all([models.User.init(), models.Cohort.init(), models.Credential.init(),
        ...Object.values(db).map(model => model.init())]);
      await users();
      const result = await prepareBubV2(cc, { ...preparation(), name: context.college._id });
      assert.equal((await bubV2Snapshot(g0, { runId: result.programme.id })).programme.name, context.college._id);
      assert.equal(await db.BubV2Run.countDocuments(), 1);
      assert.equal(await db.BubV2Ledger.countDocuments(), 5);
      const token = signToken("g0", context.college, 1);
      assert.equal((await bubV2SessionUser(token))._id, "g0");
    })));
    const token = signToken("g0", contexts[0].college, 1);
    const oldTenancy = process.env.TENANCY_ENABLED;
    process.env.TENANCY_ENABLED = "true";
    try {
      await runWithCollege(contexts[1], async () => assert.equal(await bubV2SessionUser(token), null));
    } finally {
      if (oldTenancy === undefined) delete process.env.TENANCY_ENABLED;
      else process.env.TENANCY_ENABLED = oldTenancy;
    }
  } finally {
    for (const context of contexts) {
      await context.connection.dropDatabase();
      await context.connection.close();
    }
  }
});
