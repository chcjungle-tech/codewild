import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import { models, createModels } from "../lib/db.js";
import { runWithCollege } from "../lib/college-context.js";
import { bubV2Models } from "../lib/bub-v2-models.js";
import { prepareBubV2, bubV2Action, bubV2Snapshot } from "../lib/bub-v2-foundation.js";
import { v2ContentFixture, v2ForestFixture } from "./bub-v2-content-fixture.mjs";
import { v2ApprovedPolicyFixture, v2AssessmentFixture } from "./bub-v2-final-fixture.mjs";
import { blankV2CompletionPolicy, normaliseV2CompletionPolicy, v2CompletionPolicyIssues, v2AssessmentData } from "../lib/bub-v2-completion-rules.js";

test("CC policy approval never invents rubric maxima, eligibility, awards or missing marks", () => {
  assert.ok(v2CompletionPolicyIssues(blankV2CompletionPolicy()).length);
  const policy = normaliseV2CompletionPolicy(v2ApprovedPolicyFixture()); assert.deepEqual(v2CompletionPolicyIssues(policy), []);
  assert.equal(policy.rubric.reduce((sum, row) => sum + row.max, 0), 34);
  assert.equal(v2AssessmentData(v2AssessmentFixture(policy), policy).total, 31.5);
  assert.throws(() => v2AssessmentData({ ...v2AssessmentFixture(), aiScores: {} }, policy), /scores inside/);
  assert.throws(() => normaliseV2CompletionPolicy({ ...policy, energyCost: 3 }), /Unknown/);
});

test("Phases 6/7 atomic credits, private review, approved rewards and operational closure", { skip: !process.env.TEST_MONGODB_URI, timeout: 120000 }, async t => {
  const connection = await mongoose.createConnection(process.env.TEST_MONGODB_URI, { dbName: `v2_final_${Date.now()}` }).asPromise();
  try { await runWithCollege({ college: { _id: "synthetic-final" }, connection, models: createModels(connection) }, async () => {
    const db = await bubV2Models(); await Promise.all([models.User, models.Credential, models.Cohort, models.DayOneRecord, ...Object.values(db)].map(model => model.init()));
    const make = (id, role) => ({ _id: id, name: id, email: `${id}@final.invalid`, role, cohortId: "class", rewardVersion: 2 });
    const cc = make("cc", "CENTRE_COMMAND"), mc = make("mc", "MISSION_COMMANDER"), other = make("other", "MISSION_COMMANDER"), g0 = make("g0", "GAMER"), g1 = make("g1", "GAMER"), g2 = make("g2", "GAMER");
    await models.User.insertMany([cc, mc, other, g0, g1, g2]); await models.Cohort.create({ _id: "class", name: "Final phases", college: "Fixture", startDate: "2026-12-17" });
    await models.DayOneRecord.create({ _id: "v1-protected", cohortId: "class", userId: "g0", data: { marks: 29, max: 33, energy: 3, history: ["preserve"] } });
    const at = minute => new Date(Date.parse("2026-12-17T03:30:00Z") + minute * 60000);
    const runId = (await prepareBubV2(cc, { runKey: "final", name: "VOW final phases", reason: "Prepare synthetic final-phase acceptance.", groups: [
      { id: "a", name: "Group A", members: ["g0", "g1"], commanderId: "mc" }, { id: "b", name: "Group B", members: ["g2"], commanderId: "other" },
    ] }, at(-30))).programme.id;
    const call = (actor, action, body = {}, minute = 220) => bubV2Action(actor, action, { runId, contentVersion: 1, requestId: randomUUID(), ...body }, at(minute));
    const dayCall = (actor, action, body, minute) => bubV2Action(actor, action, { runId, contentVersion: 1, ...body }, at(minute));
    const view = (actor, minute = 220) => bubV2Snapshot(actor, { runId }, at(minute));
    const protectedData = () => Promise.all([models.User.find().sort({ _id: 1 }).lean(), models.DayOneRecord.find().lean(), db.BubV2Account.find({ asset: "ENERGY" }).sort({ _id: 1 }).lean()]).then(JSON.stringify);
    const before = await protectedData();
    await dayCall(cc, "content-save", { contentVersion: 0, content: v2ContentFixture() }, -20); await dayCall(cc, "content-approve", { reviewed: true, reason: "Approve synthetic content pack." }, -10); await dayCall(mc, "day-open", {}, 0);
    const groupA = (await view(mc)).groups[0].id, groupB = (await view(other)).groups[0].id;
    await db.BubV2DailyRelease.insertMany([groupA, groupB].map((groupId, i) => ({ _id: `quiz-${i}`, cohortId: "class", runId, programmeId: "codewild-bub-v2", programmeVersion: 2, packVersion: 1, groupId, stage: "QUIZ", actorId: "mc", at: at(205), deadline: at(220) })));
    const budget = () => db.BubV2Account.findOne({ runId, asset: "QUESTION_CREDITS", subjectId: groupA }).lean();
    let entryId;
    await t.test("free help stays private and cannot debit even before competition release", async () => {
      await assert.rejects(call(g0, "quest-submit", { kind: "COMPETITION", text: "Unreleased competition", acceptStake: true, publicConsent: false }, 219), /release/);
      const result = await call(g0, "quest-submit", { kind: "HELP", text: "PRIVATE FREE HELP: a technical question.", acceptStake: false, publicConsent: false }, 20);
      await call(mc, "quest-reply", { entryId: result.entryId, text: "PRIVATE HELP REPLY: technical clarification only." }, 21);
      assert.equal((await budget()).balance, 500);
      assert.equal(JSON.stringify(await view(g1)).includes("PRIVATE FREE HELP"), false); assert.equal(JSON.stringify(await view(g2)).includes("PRIVATE HELP REPLY"), false);
    });
    await t.test("competition debits and Good awards commit once; public selection requires consent", async () => {
      await assert.rejects(call(other, "quest-release", { groupId: groupA }), e => e.status === 404);
      await assert.rejects(call(mc, "quest-release", { groupId: groupA }, 219.99), /minute 220/);
      await call(mc, "quest-release", { groupId: groupA });
      const submit = { requestId: "once-entry", kind: "COMPETITION", text: "A thoughtful original question.", acceptStake: true, publicConsent: true };
      const receipts = await Promise.all([call(g0, "quest-submit", submit), call(g0, "quest-submit", submit)]); entryId = receipts[0].entryId;
      assert.equal(receipts[1].entryId, entryId); assert.equal((await budget()).balance, 470);
      await assert.rejects(call(g0, "quest-submit", { ...submit, text: "Changed text cannot turn an uncertain retry into a second charge." }), /already used/);
      assert.equal((await budget()).balance, 470);
      const judge = { requestId: "once-good", entryId, judgmentVersion: 0, verdict: "GOOD", reason: "The question identifies a meaningful unresolved mechanism." };
      await Promise.all([call(mc, "quest-judge", judge), call(mc, "quest-judge", judge)]); assert.equal((await budget()).balance, 520);
      await call(mc, "quest-publish", { entryId, reason: "Select the consented Good question for group discussion." });
      assert.equal((await view(g1)).quest.publicQuestions[0].text, submit.text);
      assert.equal((await view(g1)).quest.entries.length, 0);
      const noConsent = await call(g1, "quest-submit", { ...submit, requestId: randomUUID(), publicConsent: false });
      await call(mc, "quest-judge", { ...judge, requestId: randomUUID(), entryId: noConsent.entryId });
      await assert.rejects(call(mc, "quest-publish", { entryId: noConsent.entryId, reason: "No consent must never become a public question." }), /explicitly allowed/);
    });
    await t.test("concurrent budget spends cannot overspend; CC reversal records debt and future awards repay it", async () => {
      // Spend down the genuine opening/award balance through real competition entries.
      while ((await budget()).balance >= 60) await call(g1, "quest-submit", { kind: "COMPETITION", text: `Budget question ${randomUUID()}`, acceptStake: true, publicConsent: false });
      const remaining = (await budget()).balance;
      const spend = () => call(g1, "quest-submit", { kind: "COMPETITION", text: "Concurrent last-budget question.", acceptStake: true, publicConsent: false });
      const attempts = await Promise.allSettled([spend(), spend()]); assert.equal(attempts.filter(row => row.status === "fulfilled").length, Math.floor(remaining / 30));
      const available = (await budget()).balance;
      await call(cc, "quest-correct", { entryId, judgmentVersion: 1, verdict: "NOT_GOOD", reason: "Correct the original Good judgment after independent evidence review." }, 241);
      assert.equal((await budget()).balance, 0); assert.equal((await budget()).correctionDebt, 50 - available);
      await assert.rejects(call(g0, "quest-submit", { kind: "COMPETITION", text: "Blocked by debt.", acceptStake: true, publicConsent: false }, 225), /correction debt/);
      assert.equal((await view(g1)).quest.publicQuestions.length, 0);
      const pending = await db.BubV2QuestEntry.findOne({ runId, state: "PENDING", kind: "COMPETITION" }).lean();
      await call(mc, "quest-judge", { entryId: pending._id, judgmentVersion: 0, verdict: "GOOD", reason: "This pending question is genuinely Good and repays existing correction debt." }, 242);
      assert.equal((await budget()).correctionDebt, 0); assert.equal((await budget()).balance, available);
      const goodRows = await db.BubV2QuestEntry.find({ runId, state: "GOOD", kind: "COMPETITION" }).lean();
      for (const row of goodRows) await call(cc, "quest-correct", { entryId: row._id, judgmentVersion: row.judgmentVersion, verdict: "NOT_GOOD", reason: "Audited independent correction after the earlier award was spent." }, 243);
      assert.equal((await budget()).correctionDebt, 100 - available);
      const awaiting = await db.BubV2QuestEntry.find({ runId, state: "PENDING", kind: "COMPETITION" }).limit(2).lean();
      await call(mc, "quest-judge", { entryId: awaiting[0]._id, judgmentVersion: 0, verdict: "GOOD", reason: "A later verified Good award repays only part of the outstanding correction debt." }, 244);
      assert.equal((await budget()).correctionDebt, 50 - available); assert.equal((await budget()).balance, 0);
      await assert.rejects(call(g0, "quest-submit", { kind: "COMPETITION", text: "Still blocked after partial repayment.", acceptStake: true, publicConsent: false }, 226), /correction debt/);
      await call(mc, "quest-judge", { entryId: awaiting[1]._id, judgmentVersion: 0, verdict: "GOOD", reason: "This verified Good question clears the remaining debt before adding available credits." }, 245);
      assert.equal((await budget()).correctionDebt, 0); assert.equal((await budget()).balance, available);
      const ledger = await db.BubV2Ledger.find({ runId, accountId: (await budget())._id }).lean();
      assert.equal(ledger.reduce((sum, row) => sum + row.amount, 0), (await budget()).balance);
      assert.equal(ledger.reduce((sum, row) => sum + (row.nominalAmount ?? row.amount), 0), (await budget()).balance - (await budget()).correctionDebt);
    });
    await t.test("audit failure rolls back a debit and all entries; no V1 balances are involved", async () => {
      await call(other, "quest-release", { groupId: groupB });
      const account = () => db.BubV2Account.findOne({ runId, asset: "QUESTION_CREDITS", subjectId: groupB }).lean();
      const previous = await account(), count = await db.BubV2QuestEntry.countDocuments(), ledgers = await db.BubV2Ledger.countDocuments();
      const original = db.BubV2QuestEvent.create; db.BubV2QuestEvent.create = async () => { throw new Error("Synthetic final audit failure"); };
      try { await assert.rejects(call(g2, "quest-submit", { kind: "COMPETITION", text: "Should roll back.", acceptStake: true, publicConsent: false }), /audit failure/); }
      finally { db.BubV2QuestEvent.create = original; }
      assert.deepEqual(await account(), previous); assert.equal(await db.BubV2QuestEntry.countDocuments(), count); assert.equal(await db.BubV2Ledger.countDocuments(), ledgers); assert.equal(await protectedData(), before);
    });
    await t.test("EOD is truthful, versioned and private until submitted; unconfigured policy cannot mint or grade", async () => {
      await assert.rejects(call(mc, "completion-eod-release", { groupId: groupA }, 229.99), /minute 230/);
      await call(mc, "completion-eod-release", { groupId: groupA }, 230);
      const data = { progress: "PARTIAL", learned: "PRIVATE UNSUBMITTED EOD", uncertain: "I still need help.", nextStep: "Check my evidence." };
      await call(g0, "completion-eod-save", { draftVersion: 0, data }, 231);
      assert.equal(JSON.stringify((await view(mc, 231)).completion).includes("PRIVATE UNSUBMITTED EOD"), false);
      await assert.rejects(call(g0, "completion-eod-submit", { draftVersion: 0, data, truthful: true }, 232), /newer EOD/);
      await assert.rejects(call(g0, "completion-eod-submit", { draftVersion: 1, data, truthful: false }, 232), /truthful/);
      const submit = { requestId: "eod-once", draftVersion: 1, data, truthful: true }; await Promise.all([call(g0, "completion-eod-submit", submit, 235), call(g0, "completion-eod-submit", submit, 235)]);
      assert.equal((await view(g0, 235)).completion.eods[0].data.progress, "PARTIAL");
      await assert.rejects(call(cc, "completion-rewards", { userId: "g0", policyVersion: 0, reason: "Cannot mint unapproved awards." }, 235), /explicitly approve/);
      assert.equal(await db.BubV2Account.countDocuments({ asset: { $in: ["SEEDS", "TROPHIES"] } }), 0);
    });
    await t.test("closure is independent of marking and missing EOD; later staff review remains possible", async () => {
      await assert.rejects(call(mc, "completion-group-close", { groupId: groupA, reason: "Cannot close before the class ends." }, 239.99), /class end/);
      await call(mc, "completion-group-close", { groupId: groupA, reason: "Close the group operationally while private marking remains pending." }, 240);
      assert.equal((await view(cc, 240)).day.state, "OPEN");
      await call(other, "completion-group-close", { groupId: groupB, reason: "Close this group without fabricating a missing EOD or score." }, 240);
      assert.equal((await view(g1, 240)).day.state, "CLOSED"); assert.equal((await view(g1, 240)).completion.day2Locked, true);
      await assert.rejects(call(g0, "quest-submit", { kind: "COMPETITION", text: "After closure", acceptStake: true, publicConsent: false }, 241), /closed/);
      const beforeHelp = await budget(), post = { requestId: "after-class-help", kind: "HELP", text: "PRIVATE AFTER CLASS DOUBT: clarify a released concept during working hours.", acceptStake: false, publicConsent: false };
      const replies = await Promise.all([call(g0, "quest-submit", post, 241), call(g0, "quest-submit", post, 241)]);
      assert.equal(replies[0].entryId, replies[1].entryId); assert.deepEqual(await budget(), beforeHelp);
      assert.equal((await view(g0, 241)).quest.canHelp, true); assert.equal((await view(g0, 241)).quest.canCompete, false);
      assert.equal(JSON.stringify((await view(g1, 241)).quest).includes("PRIVATE AFTER CLASS DOUBT"), false);
      await assert.rejects(call(g0, "completion-eod-save", { draftVersion: 2, data: { progress: "PARTIAL", learned: "No late replacement", uncertain: "", nextStep: "Ask free help" } }, 241), /ended/);
      await assert.rejects(dayCall(cc, "content-save", { content: v2ContentFixture() }, 241), /frozen/);
      await call(mc, "completion-note", { userId: "g0", text: "PRIVATE MC EVIDENCE REVIEW: follow up on the original independent evidence." }, 250);
      assert.equal(JSON.stringify((await view(g0, 250)).completion).includes("PRIVATE MC EVIDENCE"), false);
    });
    await t.test("CC configures /34 privately; assessment approval and reward settlement preserve originals", async () => {
      const policy = v2ApprovedPolicyFixture(); await call(cc, "completion-policy-save", { policyVersion: 0, data: policy }, 250);
      await assert.rejects(call(mc, "completion-policy-approve", { policyVersion: 1, reviewed: true, reason: "MC cannot approve private scoring rules." }, 250), e => e.status === 403);
      await call(cc, "completion-policy-approve", { policyVersion: 1, reviewed: true, reason: "Approve these explicitly synthetic maxima, timing anchors and rewards." }, 250);
      const common = { cohortId: "class", runId, programmeId: "codewild-bub-v2", programmeVersion: 2, userId: "g0", groupId: groupA };
      await db.BubV2LearnerDay.create({ ...common, _id: "learner-receipts", contentVersion: 1, clockAt: at(1), handbookViewedAt: at(20), handbookAckAt: at(30), sodAckAt: at(36) });
      await db.BubV2DiscoveryAttempt.create({ ...common, _id: "baseline", contentVersion: 1, policy: "bub-v2-day1-baseline-90m-v1", genreId: "genre-1", choiceVersion: 1, changesUsed: 0, missionAckAt: at(44), startedAt: at(45), deadline: at(135), submittedAt: at(130), submissionId: "baseline-original", draftVersion: 1, reviewVersion: 1, draft: { conversationUrl: "https://chatgpt.com/share/fictional-original", findings: "Original findings." } });
      const { groupId: ignored, ...reviewScope } = common;
      await db.BubV2DiscoveryReview.create({ ...reviewScope, _id: "usable-review", submissionId: "baseline-original", requestId: "usable-review", revision: 1, verdict: "USABLE", reason: "Independently checked the original conversation.", actorId: "cc", at: at(245) });
      const data = v2AssessmentFixture(policy); await call(cc, "completion-assessment-save", { userId: "g0", policyVersion: 1, assessmentVersion: 0, submissionId: "baseline-original", data, reason: "Private initial evidence-based baseline review." }, 251);
      await call(cc, "completion-assessment-approve", { userId: "g0", policyVersion: 1, assessmentVersion: 1, reviewed: true, reason: "Approve the independent private baseline using the reviewed rubric." }, 252);
      assert.equal((await view(cc, 252)).completion.assessments[0].data.total, 31.5);
      for (const actor of [mc, g0, g1]) assert.equal(JSON.stringify((await view(actor, 252)).completion).includes("PRIVATE CC ASSESSMENT"), false);
      const priorLedgers = await db.BubV2Ledger.countDocuments(), createEvent = db.BubV2CompletionEvent.create;
      db.BubV2CompletionEvent.create = async () => { throw new Error("Synthetic settlement audit failure"); };
      try { await assert.rejects(call(cc, "completion-rewards", { userId: "g0", policyVersion: 1, reason: "All accounts, reward states and ledger writes must roll back if auditing fails." }, 253), /audit failure/); }
      finally { db.BubV2CompletionEvent.create = createEvent; }
      assert.equal(await db.BubV2Account.countDocuments({ asset: { $in: ["TROPHIES", "SEEDS"] } }), 0); assert.equal(await db.BubV2RewardState.countDocuments(), 0); assert.equal(await db.BubV2Ledger.countDocuments(), priorLedgers);
      await Promise.all([call(cc, "completion-rewards", { userId: "g0", policyVersion: 1, reason: "Settle explicitly approved, eligible receipt awards." }, 253), call(cc, "completion-rewards", { userId: "g0", policyVersion: 1, reason: "Repeat settlement must not pay twice." }, 253)]);
      assert.equal((await db.BubV2Account.findOne({ subjectId: "g0", asset: "TROPHIES" }).lean()).balance, 20);
      assert.equal((await db.BubV2Account.findOne({ subjectId: "g0", asset: "SEEDS" }).lean()).balance, 0);
      await assert.rejects(call(cc, "completion-policy-save", { policyVersion: 1, data: policy }, 254), /frozen/);
      await assert.rejects(call(cc, "completion-mastery", { userId: "g0", itemId: "NETWORK", evidenceId: "a-visit-only", mastered: true, reviewed: true, reason: "A visit must never qualify as submitted understanding evidence." }, 254), /submitted explanation/);
      await call(cc, "discovery-review", { requestId: randomUUID(), userId: "g0", submissionId: "baseline-original", verdict: "INACCESSIBLE", reviewed: true, reason: "The source is now inaccessible; retain earlier review history." }, 255);
      await call(cc, "completion-rewards", { userId: "g0", policyVersion: 1, reason: "Reconcile changed discovery eligibility with a compensating event." }, 256);
      assert.equal((await db.BubV2Account.findOne({ subjectId: "g0", asset: "TROPHIES" }).lean()).balance, 14);
      assert.equal(await db.BubV2Ledger.countDocuments({ asset: "TROPHIES", kind: "REWARD_REVERSAL" }), 1);
      assert.equal(await protectedData(), before);
    });
  }); } finally { await connection.dropDatabase(); await connection.close(); }
});
