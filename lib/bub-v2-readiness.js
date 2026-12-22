// Read-only pre-launch inspection. This module never initializes models/indexes,
// opens a day, seeds a user, grants a reward or changes a release.
import { BUB_V2_PROGRAMME, BUB_V2_GENRES, programmeVersion } from "./bub-v2-policy.js";
import { normaliseV2Content, v2ContentReadiness, v2Schedule, v2DiscoverySource } from "./bub-v2-content-rules.js";
import { normaliseV2Forest, v2ForestReadiness } from "./bub-v2-forest-rules.js";
import { normaliseV2Daily, v2DailyReadiness } from "./bub-v2-daily-rules.js";
import { normaliseV2CompletionPolicy, v2CompletionPolicyIssues } from "./bub-v2-completion-rules.js";
import { permitted } from "./access-scope.js";

export async function inspectBubV2Readiness(database, { cohortId, runId, expectedLearners = 25 }, indexRequirements = [], now = new Date()) {
  if (typeof cohortId !== "string" || !cohortId || typeof runId !== "string" || !runId || !Number.isSafeInteger(expectedLearners) || expectedLearners < 1)
    throw new Error("Explicit cohort, run and positive expected learner count are required.");
  const checks = [], add = (id, pass, detail) => checks.push({ id, status: pass ? "PASS" : "BLOCKED", detail });
  const scope = { cohortId, runId, programmeId: BUB_V2_PROGRAMME, programmeVersion: 2 };
  const one = (name, query = scope) => database.collection(`cw${name}`).findOne(query);
  const rows = name => database.collection(`cw${name}`).find(scope).toArray();
  const cohort = await database.collection("cohorts").findOne({ _id: cohortId });
  const run = await one("BubV2Run", { _id: runId, cohortId, programmeId: BUB_V2_PROGRAMME, programmeVersion: 2 });
  add("target", Boolean(cohort && run && run.state !== "DELETED"), "The explicit cohort and active V2 session must exist in this database. Deleted sessions cannot be used for launch.");
  if (!run || !cohort || run.state === "DELETED") return result();
  let versionValid = true; try { programmeVersion(run); } catch { versionValid = false; }
  add("version", versionValid && JSON.stringify(run.genres) === JSON.stringify(BUB_V2_GENRES), "Saved V2 policies and optional custom-genre identifiers must match.");
  const [day, groups, enrollments, accounts, ledger] = await Promise.all([one("BubV2Day"), rows("BubV2Group"), rows("BubV2Enrollment"), rows("BubV2Account"), rows("BubV2Ledger")]);
  const content = day ? await one("BubV2ContentRevision", { ...scope, contentVersion: day.contentVersion }) : null;
  add("day-approval", day?.state === "APPROVED" && Boolean(day.approval && content), "CC must approve the saved Day 1 revision; MC must not open the real batch during preflight.");
  let schedule;
  try { const normalized = normaliseV2Content(content?.content); const issues = v2ContentReadiness(normalized); schedule = v2Schedule(normalized); add("curriculum", issues.length === 0, issues.join(" ") || "Handbook, SOD and the selected discovery source are ready."); }
  catch { add("curriculum", false, "Valid handbook, SOD, a discovery source and a class schedule are required."); }
  if (content?.content && v2DiscoverySource(content.content) === "PREDEFINED_7") {
    const approvedBank=day?.approval?.discoveryBank;
    add("predefined-bank",Boolean(approvedBank?.version && approvedBank.genres?.length===17 && new Set(approvedBank.genres.map(row=>row.id)).size===17 && approvedBank.genres.every(row=>row.questions?.length===3 && row.questions.every(question=>question.id && question.title && question.prompt))),"CC approval must pin the complete predefined bank for this V2 class.");
  }
  add("future-class", Boolean(schedule && now < new Date(schedule.startAt)), "Verify the actual class date, start time and time zone; a pre-launch class must be in the future.");
  for (const [label, model, revision, normalize, readiness] of [
    ["forest", "BubV2ForestPack", "BubV2ForestContent", normaliseV2Forest, v2ForestReadiness],
    ["daily", "BubV2DailyPack", "BubV2DailyContent", normaliseV2Daily, v2DailyReadiness],
  ]) {
    const pack = await one(model), saved = pack ? await one(revision, { ...scope, packVersion: pack.packVersion }) : null;
    let valid = false; try { valid = readiness(normalize(saved.content)).length === 0; } catch {}
    add(`${label}-approval`, pack?.state === "APPROVED" && Boolean(pack.approval) && valid, `Real ${label} content needs explicit CC approval and must not already be released.`);
  }
  const policy = await one("BubV2CompletionPolicy"), policyRevision = policy ? await one("BubV2CompletionPolicyRevision", { ...scope, policyVersion: policy.policyVersion }) : null;
  let policyValid = false; try { policyValid = v2CompletionPolicyIssues(normaliseV2CompletionPolicy(policyRevision.data)).length === 0; } catch {}
  add("marking-and-rewards", policy?.state === "APPROVED" && Boolean(policy.approval) && !policy.frozen && policyValid, "Approve the actual /34 rubric, seed amounts, trophy timing and optional evidence rules before the first assessment/settlement.");
  const members = groups.flatMap(group => group.members || []), uniqueMembers = [...new Set(members)];
  add("groups", groups.length > 0 && groups.every(group => group.members?.length >= 1 && group.members.length <= 5 && group.commanderId) && uniqueMembers.length === members.length && members.length === expectedLearners,
    `Require exactly ${expectedLearners} distinct learners, groups of 1–5 and an assigned MC for every group.`);
  add("enrollments", enrollments.length === uniqueMembers.length && uniqueMembers.every(userId => {
    const enrolled = enrollments.filter(row => row.userId === userId), group = groups.find(row => row.members.includes(userId));
    try { return enrolled.length === 1 && enrolled[0].groupId === group._id && programmeVersion(enrolled[0]) === 2; } catch { return false; }
  }), "Every member needs exactly one matching V2 enrollment; V1 membership is insufficient.");
  const userIds = [...new Set([...uniqueMembers, ...groups.map(group => group.commanderId)])];
  const users = await database.collection("users").find({ _id: { $in: userIds } }).toArray();
  add("learner-access", uniqueMembers.every(id => users.some(user => user._id === id && user.role === "GAMER" && user.cohortId === cohortId && user.active !== false)), "Every learner must be active and in the selected cohort.");
  add("mc-access", groups.every(group => users.some(user => user._id === group.commanderId && user.role === "MISSION_COMMANDER" && user.cohortId === cohortId && user.active !== false && permitted(user, "game:write") && permitted(user, "reports:read"))), "Every assigned MC needs current read/write access in the selected cohort.");
  const credentials = await database.collection("credentials").find({ _id: { $in: userIds } }, { projection: { _id: 1, passwordHash: 1, mustChangePassword: 1, lockedUntil: 1 } }).toArray();
  add("credentials", userIds.every(id => credentials.some(row => row._id === id && /^[a-f0-9]{32}:[a-f0-9]{128}$/i.test(row.passwordHash || "") && row.mustChangePassword === false && (!row.lockedUntil || now >= row.lockedUntil))), "Complete individual account provisioning/password changes and resolve active login lockouts before the classroom rehearsal. Hashes/passwords are never reported.");
  const wanted = [...uniqueMembers.map(subjectId => ({ subjectId, subjectType: "LEARNER", asset: "ENERGY", balance: 5 })), ...groups.map(group => ({ subjectId: group._id, subjectType: "GROUP", asset: "QUESTION_CREDITS", balance: 500 }))];
  add("opening-accounts", accounts.length === wanted.length && wanted.every(target => accounts.filter(account => Object.entries(target).every(([key, value]) => account[key] === value) && !(account.correctionDebt || 0)).length === 1), "A fresh batch requires exactly one 5-energy learner account and one 500-credit group account; no trial rewards, spending or debt.");
  add("opening-ledgers", ledger.length === wanted.length && accounts.every(account => {
    const entries = ledger.filter(row => row.accountId === account._id);
    return entries.length === 1 && entries[0].kind === "OPENING" && entries[0].amount === account.balance && entries[0].balanceAfter === account.balance;
  }), "Opening entries must match their accounts exactly once.");
  const used = await Promise.all(["BubV2LearnerDay", "BubV2DiscoveryAttempt", "BubV2ForestRelease", "BubV2ForestResponse", "BubV2DailyRelease", "BubV2DailyAttempt", "BubV2QuestEntry", "BubV2Eod", "BubV2Assessment", "BubV2RewardState"].map(name => database.collection(`cw${name}`).countDocuments(scope)));
  add("fresh-run", used.every(count => count === 0), "Use a fresh run; never reset a rehearsal or a used cohort's evidence/balances for launch.");
  add("index-manifest", indexRequirements.length > 0, "A model-derived index manifest is required; omitting index verification cannot produce a passing preflight.");
  for (const { collection, indexes } of indexRequirements) {
    let actual = []; try { actual = await database.collection(collection).indexes(); } catch {}
    add(`indexes:${collection}`, actual.some(row => row.name === "_id_") && indexes.every(([key, options]) => actual.some(row => JSON.stringify(row.key) === JSON.stringify(key) && Boolean(row.unique) === Boolean(options?.unique))), "Required V2 indexes must already exist; this read-only check never creates them.");
  }
  return result();
  function result() { return { schema: "vow-v2-day1-preflight-v1", checkedAt: now.toISOString(), target: { database: database.databaseName, cohortId, runId }, automatedChecksPassed: checks.every(row => row.status === "PASS"), checks,
    humanSignOffPending: ["CC validates real curriculum and policy values against the requirement/approved decisions; completeness does not prove curricular quality.", "Staff complete hosted sign-in, CC/MC/Player UAT, device pairing and AI evidence capture on the actual classroom network.", "Operator verifies the actual target's backup/restore, rollback and release/build identity before MC opens the real batch."] }; }
}
