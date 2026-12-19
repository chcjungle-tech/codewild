import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { randomUUID, randomBytes } from "node:crypto";
import { models, createModels } from "../lib/db.js";
import { runWithCollege } from "../lib/college-context.js";
import { bubV2Models } from "../lib/bub-v2-models.js";
import { prepareBubV2, bubV2Action, bubV2Snapshot } from "../lib/bub-v2-foundation.js";
import { createBubV2Handler } from "../lib/bub-v2-http.js";
import { blankV2Daily, blankV2DailyAnswers, normaliseV2Daily, v2DailyReadiness, v2DailyAnswers, v2DailyGrade } from "../lib/bub-v2-daily-rules.js";
import { v2ContentFixture, v2DailyFixture } from "./bub-v2-content-fixture.mjs";

test("Daily Five requires two distinct demonstrations and five approved questions with explicit equivalents", () => {
  assert.deepEqual(v2DailyReadiness(normaliseV2Daily(v2DailyFixture())), []);
  assert.ok(v2DailyReadiness(blankV2Daily()).length >= 7);
  const duplicate = v2DailyFixture(); duplicate.questions[0].prompt = duplicate.examples[0].prompt;
  assert.match(v2DailyReadiness(duplicate).join(" "), /distinct/);
  assert.throws(() => normaliseV2Daily({ ...v2DailyFixture(), questions: [] }), /exactly/);
  assert.throws(() => v2DailyAnswers({ ...blankV2DailyAnswers(), "daily-6": "extra" }), /Unknown/);
  assert.throws(() => v2DailyAnswers(blankV2DailyAnswers(), true), /Attempt at least one/);
  const answers = { ...blankV2DailyAnswers(), "daily-1": " private_approved_key_1 ", "daily-2": "An incorrect genuine attempt." };
  assert.deepEqual(v2DailyGrade(v2DailyFixture(), answers), { "daily-1": "MATCHED", "daily-2": "NEEDS_REVIEW", "daily-3": "UNANSWERED", "daily-4": "UNANSWERED", "daily-5": "UNANSWERED" });
});

test("25 browser-approved learners share fixed group windows and submit once without changing V1 or V2 balances", { skip: !process.env.TEST_MONGODB_URI, timeout: 120000 }, async () => {
  const connection = await mongoose.createConnection(process.env.TEST_MONGODB_URI, { dbName: `v2_daily_25_${Date.now()}` }).asPromise();
  try { await runWithCollege({ college: { _id: "synthetic-daily-25" }, connection, models: createModels(connection) }, async () => {
    const db = await bubV2Models(); await Promise.all([models.User, models.Credential, models.Cohort, ...Object.values(db)].map(model => model.init()));
    const make = (id, role) => ({ _id: id, name: id, email: `${id}@daily-25.invalid`, role, cohortId: "class", rewardVersion: 2 });
    const cc = make("cc", "CENTRE_COMMAND"), mc = make("mc", "MISSION_COMMANDER"), gamers = Array.from({ length: 25 }, (_, i) => make(`g${i}`, "GAMER"));
    await models.User.insertMany([cc, mc, ...gamers]); await models.Cohort.create({ _id: "class", name: "25 Daily Five learners", college: "Fixture", startDate: "2026-12-17" });
    const at = minute => new Date(Date.parse("2026-12-17T03:30:00Z") + minute * 60000);
    const runId = (await prepareBubV2(cc, { runKey: "daily-25", name: "VOW quiz concurrency", reason: "Prepare fictional main-game browser rehearsal.", groups: Array.from({ length: 5 }, (_, i) => ({ id: `group-${i}`, name: `Group ${i}`, members: gamers.slice(i * 5, i * 5 + 5).map(g => g._id), commanderId: "mc" })) }, at(-30))).programme.id;
    const protect = () => Promise.all([models.User.find().sort({ _id: 1 }).lean(), db.BubV2Account.find().sort({ _id: 1 }).lean(), db.BubV2Ledger.find().sort({ _id: 1 }).lean()]).then(JSON.stringify);
    const before = await protect(), groups = await db.BubV2Group.find({ runId }).lean(), contexts = new Map(gamers.map(g => [g._id, { dailySessionToken: randomBytes(32).toString("hex") }]));
    const call = (actor, action, body = {}, minute = 205) => bubV2Action(actor, action, { runId, contentVersion: 1, ...(action.startsWith("daily-") ? { packVersion: 1, requestId: randomUUID() } : {}), ...body }, at(minute), contexts.get(actor._id) || {});
    await call(cc, "content-save", { contentVersion: 0, content: v2ContentFixture() }, -20); await call(cc, "content-approve", { reviewed: true, reason: "Approve fictional Day 1." }, -10); await call(mc, "day-open", {}, 0);
    await db.BubV2ForestRelease.insertMany(groups.map((group, i) => ({ _id: `forest-${i}`, cohortId: "class", runId, programmeId: "codewild-bub-v2", programmeVersion: 2, packVersion: 1, groupId: group._id, stage: "DISCUSSION", actorId: "mc", at: at(170) })));
    await call(cc, "daily-content-save", { packVersion: 0, content: v2DailyFixture() }, 180); await call(cc, "daily-content-approve", { reviewed: true, reason: "Approve distinct demonstrations and explicit answer equivalents." }, 180);
    await Promise.all(gamers.map(g => call(g, "daily-session-request", {}, 181)));
    const sessions = await db.BubV2DailySession.find({ runId }).lean();
    await Promise.all(sessions.map(row => call(mc, "daily-session-approve", { sessionId: row._id, reason: "Matched the intended learner workstation browser code." }, 182)));
    for (const [stage, minute] of [["EXAMPLE_1", 185], ["EXAMPLE_2", 195], ["QUIZ", 205]]) await Promise.all(groups.map(group => call(mc, "daily-release", { groupId: group._id, stage }, minute)));
    await Promise.all(gamers.map(g => call(g, "daily-start", {}, 206)));
    await Promise.all(gamers.map(g => call(g, "daily-save", { draftVersion: 0, answers: { ...blankV2DailyAnswers(), "daily-1": `Genuine attempted answer from ${g._id}.` } }, 210)));
    await Promise.all(gamers.flatMap(g => { const body = { draftVersion: 1, answers: { ...blankV2DailyAnswers(), "daily-1": `Genuine attempted answer from ${g._id}.` }, attempted: true, requestId: "once-only-submit" }; return [call(g, "daily-submit", body, 219), call(g, "daily-submit", body, 219)]; }));
    assert.equal(await db.BubV2DailyAttempt.countDocuments({ deadline: at(220), submittedAt: { $exists: true } }), 25);
    assert.equal(await db.BubV2DailyRevision.countDocuments({ kind: "SUBMISSION" }), 25);
    assert.equal((await bubV2Snapshot(mc, { runId }, at(221))).daily.attempts.length, 25);
    const companion = (await bubV2Snapshot(gamers[0], { runId }, at(221), { dailySessionToken: "f".repeat(64) })).daily;
    assert.equal(companion.mainGame, false); assert.equal(companion.attempts[0].answers, undefined);
    assert.equal(await protect(), before);
  }); } finally { await connection.dropDatabase(); await connection.close(); }
});

test("Phase 5 teaching, browser-bound access, original answers and reviews preserve V1 and balances", { skip: !process.env.TEST_MONGODB_URI, timeout: 120000 }, async t => {
  const connection = await mongoose.createConnection(process.env.TEST_MONGODB_URI, { dbName: `v2_daily_${Date.now()}` }).asPromise();
  try { await runWithCollege({ college: { _id: "synthetic-daily" }, connection, models: createModels(connection) }, async () => {
    const db = await bubV2Models(); await Promise.all([models.User, models.Credential, models.Cohort, models.DayOneRecord, ...Object.values(db)].map(model => model.init()));
    const make = (id, role) => ({ _id: id, name: id, email: `${id}@daily.invalid`, role, cohortId: "class", rewardVersion: 2 });
    const cc = make("cc", "CENTRE_COMMAND"), mc = make("mc", "MISSION_COMMANDER"), other = make("other", "MISSION_COMMANDER"), gamers = Array.from({ length: 3 }, (_, i) => make(`g${i}`, "GAMER"));
    await models.User.insertMany([cc, mc, other, ...gamers]); await models.Cohort.create({ _id: "class", name: "Daily fixture", college: "Fixture", startDate: "2026-12-17" });
    await models.DayOneRecord.create({ _id: "v1-daily", cohortId: "class", userId: "g0", data: { oldQuiz: ["keep"], marks: 31 } });
    const at = minute => new Date(Date.parse("2026-12-17T03:30:00Z") + minute * 60000);
    const runId = (await prepareBubV2(cc, { runKey: "daily", name: "VOW Phase 5", reason: "Prepare fictional Daily Five acceptance.", groups: [
      { id: "a", name: "Group A", members: ["g0", "g1"], commanderId: "mc" }, { id: "b", name: "Group B", members: ["g2"], commanderId: "other" },
    ] }, at(-30))).programme.id;
    const protect = () => Promise.all([models.User.find().sort({ _id: 1 }).lean(), models.DayOneRecord.find().lean(), db.BubV2Account.find().sort({ _id: 1 }).lean(), db.BubV2Ledger.find().sort({ _id: 1 }).lean()]).then(JSON.stringify);
    const before = await protect(), main = { dailySessionToken: "a".repeat(64) }, companion = { dailySessionToken: "b".repeat(64) }, second = { dailySessionToken: "c".repeat(64) };
    let packVersion = 0;
    const call = (actor, action, body = {}, minute = 205, browser = main) => bubV2Action(actor, action, { runId, contentVersion: 1, ...(action.startsWith("daily-") ? { packVersion, requestId: randomUUID() } : {}), ...body }, at(minute), browser);
    const view = (actor, minute = 205, browser = main) => bubV2Snapshot(actor, { runId }, at(minute), browser);
    await call(cc, "content-save", { contentVersion: 0, content: v2ContentFixture() }, -20); await call(cc, "content-approve", { reviewed: true, reason: "Approve fictional classroom content." }, -10); await call(mc, "day-open", {}, 0);
    const groupA = (await view(mc)).groups[0].id, groupB = (await view(other)).groups[0].id;
    const release = (actor, groupId, stage, minute) => call(actor, "daily-release", { groupId, stage }, minute);
    // Phase 4 sequencing is tested separately. These represent completed Forest discussion releases.
    await db.BubV2ForestRelease.insertMany([groupA, groupB].map((groupId, i) => ({ _id: `forest-discussion-${i}`, cohortId: "class", runId, programmeId: "codewild-bub-v2", programmeVersion: 2, packVersion: 1, groupId, stage: "DISCUSSION", actorId: "mc", at: at(170) })));

    await t.test("CC content approval is versioned; demos and answer keys do not leak before release", async () => {
      await assert.rejects(call(mc, "daily-content-save", { content: v2DailyFixture() }), e => e.status === 403);
      await call(cc, "daily-content-save", { content: blankV2Daily() }); packVersion = 1;
      await assert.rejects(call(cc, "daily-content-approve", { reviewed: true, reason: "Cannot approve incomplete questions." }), /Complete/);
      assert.equal((await view(mc)).daily.briefing, undefined);
      await call(cc, "daily-content-save", { content: v2DailyFixture() }); packVersion = 2;
      await assert.rejects(call(cc, "daily-content-save", { packVersion: 1, content: { ...v2DailyFixture(), examples: v2DailyFixture().examples.map(row => ({ ...row, title: row.title + " changed" })) } }), /newer/);
      await call(cc, "daily-content-approve", { reviewed: true, reason: "Review demonstrations, questions and explicit answer equivalents." });
      assert.equal((await view(gamers[0])).daily.examples.length, 0); assert.equal((await view(gamers[0])).daily.questions.length, 0);
      assert.equal(JSON.stringify(await view(gamers[0])).includes("PRIVATE_APPROVED_KEY"), false);
      assert.match((await view(mc)).daily.briefing.questions[0].acceptedAnswers[0], /PRIVATE_APPROVED_KEY/);
    });

    await t.test("each worked example keeps ten minutes and quiz release preserves the full group window", async () => {
      await assert.rejects(release(cc, groupA, "EXAMPLE_1", 185), e => e.status === 403);
      await assert.rejects(release(other, groupA, "EXAMPLE_1", 185), e => e.status === 404);
      await assert.rejects(release(mc, groupA, "EXAMPLE_1", 184.99), /scheduled/);
      await release(mc, groupA, "EXAMPLE_1", 185);
      assert.equal((await view(gamers[0], 185)).daily.examples.length, 1); assert.equal((await view(gamers[0], 185)).daily.examples[0].unscored, true);
      const releasedExample=(await view(gamers[0],185)).daily.examples[0];
      assert.equal(+new Date(releasedExample.releasedAt),+at(185));
      assert.equal(+new Date(releasedExample.endsAt)-+new Date(releasedExample.releasedAt),10*60000);
      await assert.rejects(release(mc, groupA, "EXAMPLE_2", 194.99), /scheduled/);
      await release(mc, groupA, "EXAMPLE_2", 195);
      await assert.rejects(release(mc, groupA, "QUIZ", 204.99), /scheduled/);
      const body = { groupId: groupA, stage: "QUIZ", requestId: "quiz-release-once" };
      const result = await Promise.all([call(mc, "daily-release", body, 205), call(mc, "daily-release", body, 205)]);
      assert.equal(result[0].deadline, at(220).toISOString()); assert.deepEqual(result[0], result[1]);
      assert.equal((await view(gamers[0], 205)).daily.questions.length, 5); assert.equal((await view(gamers[2], 205)).daily.questions.length, 0);
      assert.equal(JSON.stringify(await view(gamers[0], 205)).includes("PRIVATE_APPROVED_KEY"), false);
      await assert.rejects(call(cc, "daily-content-save", { content: v2DailyFixture() }), /frozen/);
      // A later first release cannot compress the two actual ten-minute demonstrations.
      await release(other, groupB, "EXAMPLE_1", 200);
      await assert.rejects(release(other, groupB, "EXAMPLE_2", 205), /full ten minutes/);
      await release(other, groupB, "EXAMPLE_2", 210);
      await assert.rejects(release(other, groupB, "QUIZ", 215), /full ten minutes/);
      await assert.rejects(release(other, groupB, "QUIZ", 225.01), /full 15-minute/);
      await release(other, groupB, "QUIZ", 220);
    });

    await t.test("only the MC-approved browser can start, save or submit; request flags cannot bypass companion mode", async () => {
      await assert.rejects(call(gamers[0], "daily-start", {}, 206, companion), e => e.status === 403);
      await assert.rejects(call(gamers[0], "daily-start", { mainGame: true }, 206, companion), /Unknown/);
      await call(gamers[0], "daily-session-request", {}, 204, main);
      const pending = (await view(mc, 204)).daily.sessions.find(row => row.userId === "g0");
      await assert.rejects(call(other, "daily-session-approve", { sessionId: pending.id, reason: "Wrong commander must not enable access." }, 204), e => e.status === 404);
      await assert.rejects(call(cc, "daily-session-approve", { sessionId: pending.id, reason: "Only MC enables answer sessions." }, 204), e => e.status === 403);
      await call(mc, "daily-session-approve", { sessionId: pending.id, reason: "Matched the code on the intended workstation." }, 204);
      const body = { requestId: "daily-start-once" };
      await Promise.all([call(gamers[0], "daily-start", body, 206), call(gamers[0], "daily-start", body, 206)]);
      assert.equal(new Date((await view(gamers[0], 206)).daily.attempts[0].deadline).toISOString(), at(220).toISOString());
      assert.equal((await view(gamers[0], 206, companion)).daily.mainGame, false);
      assert.equal((await view(gamers[0], 206, companion)).daily.attempts[0].answers, undefined);
      await assert.rejects(call(gamers[0], "daily-save", { draftVersion: 0, answers: blankV2DailyAnswers() }, 207, companion), e => e.status === 403);
    });

    await t.test("draft conflicts and incorrect genuine answers preserve one original submission without exposing grading early", async () => {
      const answers = { ...blankV2DailyAnswers(), "daily-1": " private_approved_key_1 ", "daily-2": "My semantically equivalent wording.", "daily-3": "A genuine but incorrect response." };
      await call(gamers[0], "daily-save", { draftVersion: 0, answers }, 208);
      await assert.rejects(call(gamers[0], "daily-save", { draftVersion: 0, answers: { ...answers, "daily-3": "Conflicting answer." } }, 209), /newer Daily Five draft/);
      assert.equal((await view(gamers[0], 209)).daily.attempts[0].grading, null);
      const submit = { requestId: "submit-daily-once", draftVersion: 1, answers, attempted: true };
      await Promise.all([call(gamers[0], "daily-submit", submit, 210), call(gamers[0], "daily-submit", submit, 210)]);
      assert.equal(await db.BubV2DailyRevision.countDocuments({ userId: "g0", kind: "SUBMISSION" }), 1);
      assert.equal((await view(gamers[0], 219)).daily.attempts[0].grading, null);
      const grading = (await view(gamers[0], 220)).daily.attempts[0].grading;
      assert.equal(grading["daily-1"], "MATCHED"); assert.equal(grading["daily-2"], "NEEDS_REVIEW"); assert.equal(grading["daily-4"], "UNANSWERED");
      await assert.rejects(call(gamers[0], "daily-submit", { ...submit, requestId: randomUUID(), answers: { ...answers, "daily-2": "Changed after seeing results." } }, 221), /original Daily Five answers/);
    });

    await t.test("MC accepted-equivalent review is separate, scoped and rolled back if auditing fails", async () => {
      const attempt = await db.BubV2DailyAttempt.findOne({ userId: "g0" }).lean(), original = await db.BubV2DailyRevision.findById(attempt.submissionId).lean();
      const body = { userId: "g0", submissionId: attempt.submissionId, questionId: "daily-2", verdict: "CORRECT", reason: "Accept the preserved wording as an equivalent explanation.", requestId: "equivalent-review" };
      await assert.rejects(call(other, "daily-review", body, 221), e => e.status === 404);
      await assert.rejects(call(gamers[0], "daily-review", body, 221), e => e.status === 403);
      const originalCreate = db.BubV2DailyEvent.create; db.BubV2DailyEvent.create = async () => { throw new Error("Synthetic Daily Five audit failure"); };
      try { await assert.rejects(call(mc, "daily-review", body, 221), /audit failure/); } finally { db.BubV2DailyEvent.create = originalCreate; }
      assert.equal(await db.BubV2DailyReview.countDocuments(), 0);
      await Promise.all([call(mc, "daily-review", body, 221), call(mc, "daily-review", body, 221)]);
      assert.equal((await view(gamers[0], 222)).daily.attempts[0].grading["daily-2"], "CORRECT");
      assert.equal(JSON.stringify((await view(gamers[0], 222)).daily).includes("Accept the preserved wording"), false);
      await assert.rejects(call(mc, "daily-review", { ...body, requestId: randomUUID(), questionId: "daily-4" }, 222), /unanswered/);
      await call(mc, "daily-review", { ...body, requestId: randomUUID(), verdict: "INCORRECT", reason: "A second review corrects the earlier equivalent judgement with an audit trail." }, 221);
      assert.equal((await view(gamers[0], 222)).daily.attempts[0].grading["daily-2"], "INCORRECT", "ordered revisions win even with equal timestamps");
      assert.equal((await view(mc, 222)).daily.attempts[0].reviews.length, 2);
      assert.deepEqual(await db.BubV2DailyRevision.findById(attempt.submissionId).lean(), original);
    });

    await t.test("browser transfer and account revocation cannot reset time or revive an old answer session", async () => {
      await call(gamers[0], "daily-session-request", {}, 212, second);
      const pending = (await view(mc, 212)).daily.sessions.find(row => row.userId === "g0" && row.state === "REQUESTED");
      await call(mc, "daily-session-approve", { sessionId: pending.id, reason: "Move to another workstation without resetting the attempt." }, 212);
      await assert.rejects(call(gamers[0], "daily-start", { requestId: "daily-start-once" }, 213, main), e => e.status === 403);
      await call(gamers[0], "daily-start", {}, 213, second);
      assert.equal(new Date((await view(gamers[0], 213, second)).daily.attempts[0].deadline).toISOString(), at(220).toISOString());
      await models.User.updateOne({ _id: "g0" }, { $set: { authVersion: 2 } });
      await assert.rejects(call({ ...gamers[0], authVersion: 2 }, "daily-start", {}, 213, second), e => e.status === 403);
      await models.User.updateOne({ _id: "g0" }, { $set: { authVersion: 1 } });
    });

    await t.test("expiry reviews preserve unsent answers and never fabricate an on-time submission", async () => {
      await call(gamers[1], "daily-session-request", {}, 204, companion);
      const pending = (await view(mc, 204)).daily.sessions.find(row => row.userId === "g1");
      await call(mc, "daily-session-approve", { sessionId: pending.id, reason: "Enable the second learner's intended browser." }, 204);
      await call(gamers[1], "daily-start", {}, 215, companion);
      const answers = { ...blankV2DailyAnswers(), "daily-1": "Saved during an interrupted attempt." };
      await call(gamers[1], "daily-save", { draftVersion: 0, answers }, 219, companion);
      await assert.rejects(call(gamers[1], "daily-submit", { draftVersion: 1, answers, attempted: true }, 220, companion), /deadline has passed/);
      await call(mc, "daily-expiry-review", { userId: "g1", reason: "Device interruption recorded; the saved draft was never submitted." }, 230);
      const expired = (await view(gamers[1], 230, companion)).daily.attempts[0];
      assert.equal(expired.state, "EXPIRED"); assert.equal(expired.expiryReviewed, true); assert.equal(expired.submissionId, undefined); assert.equal(expired.grading, null);
      assert.deepEqual(expired.answers, answers); assert.equal(await db.BubV2DailyRevision.countDocuments({ userId: "g1", kind: "SUBMISSION" }), 0);
      assert.equal(await protect(), before);
    });

    await t.test("HTTP establishes an opaque HttpOnly browser cookie, without trusting client mode or leaking secrets", async () => {
      const handler = createBubV2Handler(async () => gamers[1]);
      const response = await handler(new Request(`https://example.test/api/v2/bub/day1?runId=${runId}`));
      const cookie = response.headers.get("set-cookie"); assert.match(cookie, /vow_v2_daily_device=[a-f0-9]{64}/); assert.match(cookie, /HttpOnly/); assert.match(cookie, /SameSite=Strict/); assert.match(cookie, /Secure/);
      const text = await response.text(); assert.equal(text.includes("PRIVATE_APPROVED_KEY"), false); assert.equal(text.includes("tokenHash"), false); assert.equal(text.includes(cookie.split(";")[0].split("=")[1]), false);
    });

    await t.test("HTTP accepts a bounded multilingual content pack with full approved-answer alternatives", async () => {
      const largeRun = (await prepareBubV2(cc, { runKey: "large-daily", name: "Multilingual content", reason: "Test bounded Unicode content over the former transport limit.", groups: [
        { id: "a", name: "Group A", members: ["g0", "g1"], commanderId: "mc" }, { id: "b", name: "Group B", members: ["g2"], commanderId: "other" },
      ] }, at(-30))).programme.id;
      await bubV2Action(cc, "content-save", { runId: largeRun, contentVersion: 0, content: v2ContentFixture() }, at(-20));
      const content = v2DailyFixture(); for (const row of content.questions) row.acceptedAnswers = Array.from({ length: 12 }, (_, i) => "漢".repeat(1990) + i);
      const body = JSON.stringify({ action: "daily-content-save", runId: largeRun, contentVersion: 1, packVersion: 0, requestId: "unicode-pack", content });
      assert.ok(Buffer.byteLength(body) > 256000 && Buffer.byteLength(body) < 1048576);
      const handler = createBubV2Handler(async () => cc);
      const response = await handler(new Request("https://example.test/api/v2/bub/day1", { method: "POST", headers: { Origin: "https://example.test", "Content-Type": "application/json" }, body }));
      assert.equal(response.status, 200, await response.text());
      assert.equal(await db.BubV2DailyContent.countDocuments({ runId: largeRun }), 1);
    });
  }); } finally { await connection.dropDatabase(); await connection.close(); }
});
