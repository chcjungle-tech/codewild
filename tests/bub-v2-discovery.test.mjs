import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import { models, createModels } from "../lib/db.js";
import { runWithCollege } from "../lib/college-context.js";
import { bubV2Models } from "../lib/bub-v2-models.js";
import { prepareBubV2, bubV2Action, bubV2Snapshot } from "../lib/bub-v2-foundation.js";
import { v2Evidence, v2DiscoveryState } from "../lib/bub-v2-discovery-rules.js";
import { v2ContentFixture } from "./bub-v2-content-fixture.mjs";

test("discovery validates shared evidence without fetching links or inferring scores", () => {
  const data = { conversationUrl: "https://chatgpt.com/share/fictional-proof", findings: "My own checked findings." };
  assert.deepEqual(v2Evidence(data, true), data);
  for (const url of ["javascript:alert(1)", "http://chatgpt.com/share/a", "https://chatgpt.com.evil.example/share/a", "https://user:pass@chatgpt.com/share/a", "https://chatgpt.com/share/a?secret=x", "https://example.com/share/a"])
    assert.throws(() => v2Evidence({ ...data, conversationUrl: url }, true), /conversation/);
  assert.throws(() => v2Evidence({ ...data, findings: "" }, true), /individual findings/);
  assert.deepEqual(v2Evidence({ conversationUrl: "unfinished", findings: "" }), { conversationUrl: "unfinished", findings: "" });
  assert.throws(() => v2Evidence({ ...data, grade: 100 }), /Unknown/);
  assert.equal(v2DiscoveryState(null), "NOT_SELECTED");
  assert.equal(v2DiscoveryState({ startedAt: new Date(0), deadline: new Date(1000) }, new Date(1000)), "EXPIRED");
});

test("25 concurrent V2 learners can share a genre, pin one scenario each and submit once without changing balances", { skip: !process.env.TEST_MONGODB_URI, timeout: 120000 }, async () => {
  const connection = await mongoose.createConnection(process.env.TEST_MONGODB_URI, { dbName: `v2_discovery_25_${Date.now()}` }).asPromise();
  try { await runWithCollege({ college: { _id: "synthetic-25" }, connection, models: createModels(connection) }, async () => {
    const db = await bubV2Models(); await Promise.all([models.User, models.Credential, models.Cohort, ...Object.values(db)].map(model => model.init()));
    const user = (id, role) => ({ _id: id, name: id, email: `${id}@v2-25.invalid`, role, cohortId: "class", rewardVersion: 2 });
    const cc = user("cc", "CENTRE_COMMAND"), mc = user("mc", "MISSION_COMMANDER"), gamers = Array.from({ length: 25 }, (_, i) => user(`g${i}`, "GAMER"));
    await models.User.insertMany([cc, mc, ...gamers]); await models.Cohort.create({ _id: "class", name: "25 discoveries", college: "Fixture", startDate: "2026-12-17" });
    const at = minute => new Date(Date.parse("2026-12-17T03:30:00Z") + minute * 60000);
    const runId = (await prepareBubV2(cc, { runKey: "class", name: "VOW 25-player rehearsal", reason: "Synthetic concurrent discovery rehearsal.", groups: Array.from({ length: 5 }, (_, i) => ({ id: `group-${i}`, name: `Group ${i}`, members: gamers.slice(i * 5, i * 5 + 5).map(g => g._id), commanderId: "mc" })) }, at(-30))).programme.id;
    const protect = () => Promise.all([models.User.find().sort({ _id: 1 }).lean(), db.BubV2Account.find().sort({ _id: 1 }).lean(), db.BubV2Ledger.find().sort({ _id: 1 }).lean()]).then(JSON.stringify);
    const before = await protect();
    const call = (g, action, body = {}, minute = 40) => bubV2Action(g, action, { runId, contentVersion: 1, ...(action.startsWith("discovery-") ? { requestId: randomUUID() } : {}), ...body }, at(minute));
    await call(cc, "content-save", { contentVersion: 0, content: v2ContentFixture() }, -20);
    await call(cc, "content-approve", { reviewed: true, reason: "Approve all fictional class scenarios." }, -10); await call(mc, "day-open", {}, 0);
    await call(mc, "sod-release", {}, 36); const sodReleaseId = (await bubV2Snapshot(gamers[0], { runId }, at(36))).day.sod.id;
    // Induction receipts are setup fixtures here; the separate Phase 2 concurrency test exercises their commands.
    const groups = await db.BubV2Group.find({ runId }).lean();
    await db.BubV2LearnerDay.insertMany(gamers.map((g, i) => ({ _id: `induction-${i}`, cohortId: "class", runId, programmeId: "codewild-bub-v2", programmeVersion: 2,
      userId: g._id, groupId: groups.find(group => group.members.includes(g._id))._id, contentVersion: 1, clockAt: at(1), handbookViewedAt: at(20), handbookAckAt: at(30), sodViewedAt: at(36), sodAckAt: at(36), sodReleaseId })));
    await Promise.all(gamers.map(g => call(g, "discovery-select", { choiceVersion: 0, genreId: "genre-1" })));
    await Promise.all(gamers.map(g => call(g, "discovery-ready", { choiceVersion: 1, understood: true, freshChat: true }, 43)));
    await Promise.all(gamers.map(g => call(g, "discovery-start", { choiceVersion: 1 }, 45)));
    assert.equal(await db.BubV2DiscoveryAttempt.countDocuments({ genreId: "genre-1", deadline: at(135) }), 25);
    await Promise.all(gamers.map(g => call(g, "discovery-submit", { draftVersion: 0, ownWork: true,
      data: { conversationUrl: `https://chatgpt.com/share/fictional-${g._id}`, findings: `Independent findings for ${g._id}.` } }, 130)));
    assert.equal(await db.BubV2DiscoveryRevision.countDocuments({ kind: "SUBMISSION" }), 25);
    assert.equal((await bubV2Snapshot(mc, { runId }, at(131))).discovery.attempts.length, 25);
    const player = (await bubV2Snapshot(gamers[0], { runId }, at(131))).discovery;
    assert.equal(player.attempts.length, 1); assert.equal(player.attempts[0].state, "SUBMITTED");
    assert.equal(await protect(), before);
  }); } finally { await connection.dropDatabase(); await connection.close(); }
});

test("Phase 3 discovery freezes assignment, timer and original evidence with scoped support and review", { skip: !process.env.TEST_MONGODB_URI, timeout: 120000 }, async t => {
  const connection = await mongoose.createConnection(process.env.TEST_MONGODB_URI, { dbName: `v2_discovery_${Date.now()}` }).asPromise();
  const context = { college: { _id: "synthetic-discovery" }, connection, models: createModels(connection) };
  try { await runWithCollege(context, async () => {
    const db = await bubV2Models(); await Promise.all([models.User, models.Credential, models.Cohort, models.DayOneRecord, ...Object.values(db)].map(model => model.init()));
    const make = (id, role) => ({ _id: id, name: id, email: `${id}@discovery.invalid`, role, cohortId: "class", rewardVersion: 2 });
    const cc = make("cc", "CENTRE_COMMAND"), mc = make("mc", "MISSION_COMMANDER"), other = make("other", "MISSION_COMMANDER"), gamers = Array.from({ length: 5 }, (_, i) => make(`g${i}`, "GAMER"));
    await models.User.insertMany([cc, mc, other, ...gamers]);
    await models.Cohort.create({ _id: "class", name: "Discovery fixture", college: "Fixture", startDate: "2026-12-17" });
    await models.DayOneRecord.create({ _id: "v1-baseline", cohortId: "class", userId: "g0", data: { genreId: "genre-4", deadline: "old-deadline", marks: 27 } });
    const at = minute => new Date(Date.parse("2026-12-17T03:30:00Z") + minute * 60000);
    const runId = (await prepareBubV2(cc, { runKey: "discovery", name: "VOW Phase 3", reason: "Review fictional Phase 3 cohort fixture.", groups: [
      { id: "a", name: "Group A", members: ["g0", "g1", "g2"], commanderId: "mc" },
      { id: "b", name: "Group B", members: ["g3", "g4"], commanderId: "other" },
    ] }, at(-30))).programme.id;
    const protectedData = () => Promise.all([models.User.find().sort({ _id: 1 }).lean(), models.DayOneRecord.find().lean(), db.BubV2Account.find().sort({ _id: 1 }).lean(), db.BubV2Ledger.find().sort({ _id: 1 }).lean()]).then(JSON.stringify);
    const before = await protectedData();
    const call = (actor, action, body = {}, minute = 40) => bubV2Action(actor, action, { runId, contentVersion: 1, ...(action.startsWith("discovery-") ? { requestId: randomUUID() } : {}), ...body }, at(minute));
    const view = (actor, minute = 40) => bubV2Snapshot(actor, { runId }, at(minute));
    await call(cc, "content-save", { contentVersion: 0, content: v2ContentFixture() }, -20);
    await call(cc, "content-approve", { reviewed: true, reason: "Approve twelve fictional discovery scenarios." }, -10);
    await call(mc, "day-open", {}, 0);

    await t.test("induction must precede genre choice; private content does not leak before Start", async () => {
      await assert.rejects(call(gamers[0], "discovery-select", { choiceVersion: 0, genreId: "genre-1" }), /acknowledgements first/);
      assert.equal((await view(gamers[0])).discovery.inductionReady, false);
      await call(mc, "sod-release", {}, 36);
      const sodReleaseId = (await view(gamers[0])).day.sod.id;
      for (const g of gamers) {
        await call(g, "check-in", {}, 1); await call(g, "handbook-view", {}, 20); await call(g, "handbook-ack", { understood: true }, 30);
        await call(g, "sod-view", { sodReleaseId }, 36); await call(g, "sod-ack", { sodReleaseId }, 36);
      }
      assert.equal((await view(gamers[0])).discovery.inductionReady, true);
      assert.equal(JSON.stringify(await view(gamers[0])).includes("PRIVATE SCENARIO"), false);
      await assert.rejects(call(mc, "discovery-select", { choiceVersion: 0, genreId: "genre-1" }), e => e.status === 403);
    });

    await t.test("V1-style shared genre buttons have one audited V2 change before mission acknowledgement", async () => {
      const body = { choiceVersion: 0, genreId: "genre-1", requestId: "first-genre" };
      await Promise.all([call(gamers[0], "discovery-select", body), call(gamers[0], "discovery-select", body)]);
      await call(gamers[1], "discovery-select", { choiceVersion: 0, genreId: "genre-1" });
      await call(gamers[2], "discovery-select", { choiceVersion: 0, genreId: "genre-1" });
      assert.equal(await db.BubV2DiscoveryAttempt.countDocuments({ genreId: "genre-1" }), 3);
      const switchBody = { choiceVersion: 1, genreId: "genre-2", requestId: "only-switch" };
      await Promise.all([call(gamers[0], "discovery-select", switchBody), call(gamers[0], "discovery-select", switchBody)]);
      // A lost response to the original command must not switch the genre back.
      await call(gamers[0], "discovery-select", body);
      const attempt = (await view(gamers[0])).discovery.attempts[0];
      assert.equal(attempt.genreId, "genre-2"); assert.equal(attempt.changesUsed, 1); assert.equal(attempt.scenario, null);
      await assert.rejects(call(gamers[0], "discovery-select", { choiceVersion: 1, genreId: "genre-3" }), /another tab/);
      await assert.rejects(call(gamers[0], "discovery-select", { choiceVersion: 2, genreId: "genre-3" }), /one genre change/);
      await assert.rejects(call(gamers[0], "discovery-ready", { choiceVersion: 1, understood: true, freshChat: true }), /genre changed/);
      await assert.rejects(call(gamers[0], "discovery-ready", { choiceVersion: 2, understood: true, freshChat: false }), /fresh/);
      await call(gamers[0], "discovery-ready", { choiceVersion: 2, understood: true, freshChat: true }, 43);
      await assert.rejects(call(gamers[0], "discovery-select", { choiceVersion: 2, genreId: "genre-2" }), /locked/);
      await call(gamers[4], "discovery-select", { choiceVersion: 0, genreId: "genre-1" });
      const race = await Promise.allSettled([call(gamers[4], "discovery-select", { choiceVersion: 1, genreId: "genre-3" }), call(gamers[4], "discovery-select", { choiceVersion: 1, genreId: "genre-4" })]);
      assert.equal(race.filter(row => row.status === "fulfilled").length, 1);
      assert.equal((await view(gamers[4])).discovery.attempts[0].changesUsed, 1);
    });

    await t.test("Start reveals one pinned approved scenario and preserves an actual-start 90-minute deadline", async () => {
      await assert.rejects(call(gamers[0], "discovery-start", { choiceVersion: 2 }, 44.99), /minute 45/);
      const start = { choiceVersion: 2, requestId: "start-once" };
      const outcomes = await Promise.all([call(gamers[0], "discovery-start", start, 45), call(gamers[0], "discovery-start", start, 45)]);
      assert.equal(outcomes[0].deadline, at(135).toISOString()); assert.deepEqual(outcomes[0], outcomes[1]);
      const original = (await view(gamers[0], 46)).discovery.attempts[0];
      assert.ok(v2ContentFixture().genres[1].scenarios.some(row => row.id === original.scenario.id && row.prompt === original.scenario.prompt));
      assert.equal(JSON.stringify((await view(mc, 46)).discovery).includes("PRIVATE SCENARIO"), false);
      assert.equal((await view(gamers[1], 46)).discovery.attempts.length, 1);
      await call(gamers[0], "discovery-start", { choiceVersion: 2 }, 200);
      assert.deepEqual((await view(gamers[0], 46)).discovery.attempts[0], original);
      assert.equal(await db.BubV2DiscoveryEvent.countDocuments({ userId: "g0", action: "discovery-start", requestId: "start-once" }), 1);
    });

    await t.test("drafts survive reload, stale edits conflict, and submission freezes original evidence", async () => {
      const data = { conversationUrl: "https://chatgpt.com/c/12345678-1234-1234-1234-123456789abc", findings: "Original independent findings and uncertainty." };
      await call(gamers[0], "discovery-save", { draftVersion: 0, data: { conversationUrl: "partial", findings: "working draft" } }, 50);
      assert.equal((await view(gamers[0], 51)).discovery.attempts[0].draft.findings, "working draft");
      await assert.rejects(call(gamers[0], "discovery-save", { draftVersion: 0, data }, 51), /newer draft/);
      await assert.rejects(call(gamers[0], "discovery-submit", { draftVersion: 1, data: { ...data, conversationUrl: "https://other.example/c/private" }, ownWork: true }, 60), /conversation/);
      await assert.rejects(call(gamers[0], "discovery-submit", { draftVersion: 1, data, ownWork: false }, 60), /own independent/);
      const submit = { draftVersion: 1, data: {...data,conversationUrl:`[My chat](${data.conversationUrl}?locale=en-US&utm_source=copy#conversation)`}, ownWork: true, requestId: "submit-once" };
      const receipts = await Promise.all([call(gamers[0], "discovery-submit", submit, 90), call(gamers[0], "discovery-submit", submit, 90)]);
      assert.deepEqual(receipts[0], receipts[1]);
      assert.equal((await view(gamers[0], 91)).discovery.attempts[0].draft.conversationUrl,data.conversationUrl);
      await call(gamers[0], "discovery-submit", { ...submit, requestId: "retry-same-evidence" }, 140);
      await assert.rejects(call(gamers[0], "discovery-submit", { draftVersion: 2, data: { ...data, findings: "Changed after teaching." }, ownWork: true }, 140), /original submission/);
      assert.equal(await db.BubV2DiscoveryRevision.countDocuments({ userId: "g0", kind: "SUBMISSION" }), 1);
      assert.equal((await view(gamers[0], 140)).discovery.attempts[0].usability, "PENDING");
      assert.equal(JSON.stringify((await view(mc, 100)).discovery).includes("Original independent findings"), false);
    });

    await t.test("late starts retain 90 minutes and expired drafts never become a submission or a score", async () => {
      for (const index of [1, 2]) await call(gamers[index], "discovery-ready", { choiceVersion: 1, understood: true, freshChat: true }, 43);
      await call(gamers[1], "discovery-start", { choiceVersion: 1 }, 150);
      assert.equal(new Date((await view(gamers[1], 151)).discovery.attempts[0].deadline).toISOString(), at(240).toISOString());
      await assert.rejects(call(gamers[2], "discovery-start", { choiceVersion: 1 }, 150.001), /full 90-minute/);
      await call(gamers[3], "discovery-select", { choiceVersion: 0, genreId: "genre-4" });
      await call(gamers[3], "discovery-ready", { choiceVersion: 1, understood: true, freshChat: true }, 43);
      await call(gamers[3], "discovery-start", { choiceVersion: 1 }, 45);
      const draft = { conversationUrl: "unfinished", findings: "Saved before outage." };
      await call(gamers[3], "discovery-save", { draftVersion: 0, data: draft }, 134);
      await assert.rejects(call(gamers[3], "discovery-save", { draftVersion: 1, data: { ...draft, findings: "Late change" } }, 135), /window has ended/);
      const saved = (await view(gamers[3], 136)).discovery.attempts[0];
      assert.equal(saved.state, "EXPIRED"); assert.equal(saved.draft.findings, draft.findings); assert.equal(saved.submittedAt, undefined);
      assert.equal(Object.hasOwn(saved, "score"), false);
    });

    await t.test("technical support is scoped, staff-only, idempotent and cannot extend the deadline", async () => {
      const note = { userId: "g2", reason: "Late device access prevented a full 90-minute start window.", requestId: "technical-note" };
      await assert.rejects(call(other, "discovery-support", note, 151), e => e.status === 404);
      await assert.rejects(call(gamers[2], "discovery-support", note, 151), e => e.status === 403);
      await assert.rejects(call(mc, "discovery-support", { ...note, deadline: at(300).toISOString() }, 151), /Unknown/);
      await Promise.all([call(mc, "discovery-support", note, 151), call(mc, "discovery-support", note, 151)]);
      assert.equal((await view(gamers[2], 151)).discovery.support.length, 0);
      assert.equal((await view(other, 151)).discovery.support.length, 0);
      assert.equal((await view(mc, 151)).discovery.support.length, 1);
      assert.equal((await view(gamers[2], 151)).discovery.attempts[0].startedAt, undefined);
    });

    await t.test("CC usability reviews are versioned and private; audit failure rolls back a review", async () => {
      const submissionId = (await view(gamers[0], 100)).discovery.attempts[0].submissionId;
      const review = { userId: "g0", submissionId, verdict: "USABLE", reviewed: true, reason: "Independently checked the full submitted conversation.", requestId: "review-1" };
      await assert.rejects(call(mc, "discovery-review", review, 160), e => e.status === 403);
      await assert.rejects(call(cc, "discovery-review", { ...review, reviewed: false }, 160), /independently/);
      await assert.rejects(call(cc, "discovery-review", { ...review, submissionId: "different" }, 160), /saved submission/);
      const originalCreate = db.BubV2DiscoveryEvent.create;
      db.BubV2DiscoveryEvent.create = async () => { throw new Error("Synthetic discovery audit failure"); };
      try { await assert.rejects(call(cc, "discovery-review", review, 160), /audit failure/); }
      finally { db.BubV2DiscoveryEvent.create = originalCreate; }
      assert.equal(await db.BubV2DiscoveryReview.countDocuments(), 0);
      await Promise.all([call(cc, "discovery-review", review, 160), call(cc, "discovery-review", review, 160)]);
      await call(cc, "discovery-review", { ...review, verdict: "INACCESSIBLE", reason: "The link is now inaccessible; a factual follow-up is required.", requestId: "review-2" }, 160);
      assert.equal((await view(cc, 161)).discovery.attempts.find(row => row.userId === "g0").reviews.length, 2);
      assert.equal((await view(gamers[0], 161)).discovery.attempts[0].usability, "INACCESSIBLE");
      assert.equal(JSON.stringify((await view(gamers[0], 161)).discovery).includes("factual follow-up"), false);
      assert.equal(JSON.stringify((await view(mc, 161)).discovery).includes("factual follow-up"), false);
      await models.User.updateOne({ _id: "cc" }, { $set: { permissions: ["reports:read"] } });
      await assert.rejects(call(cc, "discovery-review", { ...review, requestId: "revoked-review" }, 170), e => e.status === 403);
      await models.User.updateOne({ _id: "cc" }, { $unset: { permissions: 1 } });
      assert.equal(await protectedData(), before);
    });
  }); } finally { await connection.dropDatabase(); await connection.close(); }
});
