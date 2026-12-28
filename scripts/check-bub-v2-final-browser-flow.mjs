import { resolve } from "node:path";
import { createHash } from "node:crypto";
import { writeFile } from "node:fs/promises";
import {auditV2FieldScene} from "./check-bub-v2-fieldwork.mjs";

export async function rehearseFinalPhases({ cc, mc, player, pageAs, click, field, until, db, first, check, output }) {
  // Disposable stage fixtures only: production commands never accept client clock overrides.
  const runId = first._id, scope = { cohortId: "ui-cohort", runId, programmeId: "codewild-bub-v2", programmeVersion: 2 };
  async function elapsed(minutes) {
    const start = new Date(Date.now() - minutes * 60000), schedule = { date: start.toISOString().slice(0, 10), startTime: start.toISOString().slice(11, 16), timeZone: "UTC" };
    await db.BubV2ContentRevision.updateOne({ runId, contentVersion: 1 }, { $set: { "content.schedule": schedule } });
    return minute => new Date(Date.parse(`${schedule.date}T${schedule.startTime}:00Z`) + minute * 60000);
  }
  const at = await elapsed(231), group = await db.BubV2Group.findOne({ runId, members: "g0" }).lean();
  await db.BubV2DailyRelease.create({ ...scope, _id: "final-quiz-window", packVersion: 1, groupId: group._id, stage: "QUIZ", actorId: "mc", at: at(205), deadline: at(220) });
  const original = { conversationUrl: "https://chatgpt.com/share/synthetic-browser-baseline", findings: "Original baseline evidence for separate private review; no later teaching overwrites this." };
  await db.BubV2DiscoveryRevision.create({ ...scope, _id: "final-baseline-original", userId: "g0", contentVersion: 1, revision: 1, kind: "SUBMISSION", data: original, payloadHash: createHash("sha256").update(JSON.stringify(original)).digest("hex"), at: at(130) });
  await db.BubV2DiscoveryAttempt.create({ ...scope, _id: "final-baseline-attempt", userId: "g0", groupId: group._id, contentVersion: 1, policy: "bub-v2-day1-baseline-90m-v1", genreId: "genre-1", choiceVersion: 1, changesUsed: 0, scenario: { id: "genre-1-scenario-1", title: "Synthetic original baseline", prompt: "Investigate a fictional mechanism independently." }, missionAckAt: at(43), startedAt: at(45), deadline: at(135), submittedAt: at(130), submissionId: "final-baseline-original", submissionHash: createHash("sha256").update(JSON.stringify(original)).digest("hex"), draftVersion: 1, reviewVersion: 0, draft: original });
  async function foreground(page) { await page.command("Page.bringToFront"); await click(page, "Refresh"); await until(() => page.evaluate("document.querySelector('.bubv2-heading button')?.disabled===false&&document.querySelector('.live-private-region')?.hidden===false"), "Refresh did not finish."); }
  async function tick(page, label) { await until(() => page.evaluate(`document.querySelector('input[aria-label=${JSON.stringify(label)}]')?.disabled===false`), `Checkbox unavailable: ${label}`); await page.evaluate(`document.querySelector('input[aria-label=${JSON.stringify(label)}]').click()`); }
  async function questStaff(page, label, note) { await click(page, label); await field(page, "Question Quest staff note", note); await click(page, "Save Question Quest staff action"); await until(() => page.evaluate("!document.querySelector('.bubv2-quest .bubv2-final-note')"), "Quest staff action did not finish."); }
  async function balance(amount) { return (await db.BubV2Account.findOne({ runId, subjectId: group._id, asset: "QUESTION_CREDITS" }).lean()).balance === amount; }
  await foreground(mc); await click(mc, `Release Question Quest for ${group.name}`);
  await until(async () => await db.BubV2QuestRelease.countDocuments({ groupId: group._id }) === 1, "Quest release did not persist.");
  await foreground(player);
  await writeFile(resolve(output, "final-checkpoint.json"), JSON.stringify(await player.evaluate(`fetch('/api/v2/bub/day1?runId=${runId}').then(r=>r.json()).then(data=>({body:document.body.innerText,ready:document.querySelector(".live-private-region")?.hidden,day:data.day,quest:data.quest,errors:document.querySelector('.vpp-dialog[open] [role=alert]')?.textContent,text:document.querySelector('.bubv2-quest')?.textContent,fields:[...document.querySelectorAll('.bubv2-quest textarea')].map(n=>({label:n.getAttribute('aria-label'),disabled:n.disabled,readOnly:n.readOnly}))}))`), null, 2));
  await field(player, "Version 2 question", "PRIVATE FREE HELP: please clarify this technical issue.");
  await click(player,"Close dialog");await click(player,"Help & Question Quest");
  check("Closing and reopening help retains its unsent question without spending credits",await player.evaluate("document.querySelector('[aria-label=\"Version 2 question\"]').value==='PRIVATE FREE HELP: please clarify this technical issue.'")&&await balance(500));
  await click(player,"Credit rules");check("Credit guidance opens inside the help dialog",await player.evaluate("document.querySelector('.vpp-dialog[open] [role=note]')?.textContent.includes('successful competition submission')"));
  await click(player, "Send free help question");
  await until(async () => await db.BubV2QuestEntry.countDocuments({ userId: "g0", kind: "HELP" }) === 1, "Free question did not save.");
  check("Free ordinary help saves without a credit debit", await balance(500));
  await until(() => player.evaluate("!document.querySelector('.bubv2-heading button')?.disabled"), "Help save remained busy.");
  await click(player, "Competition · 30 credits"); await field(player, "Version 2 question", "A consented Good question about an unresolved network mechanism.");
  await until(() => player.evaluate("document.querySelectorAll('.bubv2-quest form input[type=checkbox]').length===2"), "Competition confirmations did not render.");
  check("Competition submit requires explicit shared-account stake confirmation", await player.evaluate("[...document.querySelectorAll('.bubv2-quest button')].find(b=>b.textContent.includes('Submit competition question')).disabled"));
  await player.evaluate("document.querySelectorAll('.bubv2-quest form input[type=checkbox]').forEach(node=>node.click());window.finalOriginalFetch=window.fetch;window.finalLoseReceipt=true;window.fetch=async(...args)=>{const response=await window.finalOriginalFetch(...args);let body;try{body=JSON.parse(args[1]?.body||'{}')}catch{}if(window.finalLoseReceipt&&body?.action==='quest-submit'&&body?.kind==='COMPETITION'&&response.ok){window.finalLoseReceipt=false;throw new TypeError('Synthetic lost competition receipt after commit')}return response;}");
  await click(player, "Submit competition question · 30 credits");
  await until(() => balance(470), "Competition stake was not debited.");
  await until(() => player.evaluate("document.querySelector('.vpp-dialog[open] [role=alert]')?.textContent.includes('Synthetic lost competition receipt')"), "The simulated lost receipt did not reach the form.");
  await field(player, "Version 2 question", "Edited while the first competition receipt is uncertain."); await click(player, "Submit competition question · 30 credits");
  await until(() => player.evaluate("document.querySelector('.vpp-dialog[open] [role=alert]')?.textContent.includes('already used')"), "Edited financial-intent reuse was not rejected.");
  check("An edited retry after a lost receipt cannot create a second charge", await balance(470) && await db.BubV2QuestEntry.countDocuments({ kind: "COMPETITION" }) === 1);
  await field(player, "Version 2 question", "A consented Good question about an unresolved network mechanism."); await click(player, "Submit competition question · 30 credits");
  await until(() => player.evaluate("document.querySelector('[aria-label=\"Version 2 question\"]')?.value===''"), "Exact retry did not recover the original receipt.");
  await player.evaluate("window.fetch=window.finalOriginalFetch;delete window.finalOriginalFetch;delete window.finalLoseReceipt");
  check("Exact retry recovers the original competition receipt without charging twice", await balance(470) && await db.BubV2QuestEntry.countDocuments({ kind: "COMPETITION" }) === 1);
  await foreground(mc); await questStaff(mc, "Reply to Gamer 01 help question", "PRIVATE TECHNICAL REPLY: this is a clarification, not baseline coaching.");
  await questStaff(mc, "Judge Gamer 01 Good", "The question identifies a clear unresolved mechanism supported by the learner's explanation.");
  await until(() => balance(520), "Good award was not applied.");
  await questStaff(mc, "Select Gamer 01 public question", "Select the Good question with the learner's explicit public-consent choice.");
  await foreground(player);
  check("MC Good judgment yields +50 after the separate -30 stake and displays the private reply", await balance(520) && await player.evaluate("document.querySelector('.bubv2-quest').textContent.includes('PRIVATE TECHNICAL REPLY')"));
  const peer = await pageAs("g1", 1440, 900);
  check("A peer receives only the selected consented Good question, without private questions or replies", await peer.evaluate(`fetch('/api/v2/bub/day1?runId=${runId}').then(r=>r.json()).then(data=>data.quest.publicQuestions.length===1&&data.quest.entries.length===0&&!JSON.stringify(data.quest).includes('PRIVATE FREE HELP')&&!JSON.stringify(data.quest).includes('PRIVATE TECHNICAL REPLY'))`));
  await foreground(player);
  await player.evaluate("document.querySelector('.vpp-brand').focus()");
  for (const type of ["keyDown", "keyUp"]) await player.command("Input.dispatchKeyEvent", { type, key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
  check("Keyboard Tab reaches the workspace Refresh button", await player.evaluate("document.activeElement===document.querySelector('.bubv2-heading button')"));
  await click(player,"Help & Question Quest");
  await player.evaluate("document.querySelector('.bubv2-quest').scrollIntoView()"); await player.screenshot(resolve(output, "player-question-quest-mobile.png"));
  check("Question Quest fits 320px without disclosure controls", await player.evaluate("document.documentElement.scrollWidth<=innerWidth&&document.querySelectorAll('.bubv2-quest select,.bubv2-quest details,.bubv2-quest summary').length===0"));
  await foreground(cc); await questStaff(cc, "Correct Gamer 01 judgment", "Independent CC review corrects this judgment while preserving the original stake and award history.");
  await until(() => balance(470), "CC correction did not compensate the Good award.");
  check("CC correction appends compensation without deleting the original ledger events", await db.BubV2Ledger.countDocuments({ kind: "STAKE" }) === 1 && await db.BubV2Ledger.countDocuments({ kind: "GOOD_AWARD" }) === 1 && await db.BubV2Ledger.countDocuments({ kind: "CREDIT_CORRECTION" }) === 1);
  check("A corrected non-Good question disappears from the peer's public selection", await peer.evaluate(`fetch('/api/v2/bub/day1?runId=${runId}').then(r=>r.json()).then(data=>data.quest.publicQuestions.length===0)`));

  await click(cc, "Rubric and rewards");
  for (const [i, max] of [6, 7, 7, 8, 6].entries()) { await field(cc, `Criterion ${i + 1} label`, `Synthetic reviewed criterion ${i + 1}`); await field(cc, `Criterion ${i + 1} maximum`, String(max)); }
  await click(cc, "Trophies"); await tick(cc, "Enable eod trophy"); await field(cc, "eod trophy amount", "4"); await field(cc, "eod trophy deadline", "240"); await field(cc, "NETWORK seed amount", "3");
  await click(cc, "Save rubric and reward draft");
  await until(() => cc.evaluate("document.querySelector('.bubv2-completion-policy')?.textContent.includes('Policy 1 · DRAFT')"), "Policy draft did not persist.");
  await tick(cc, "Review rubric and reward policy"); await field(cc, "Completion policy approval note", "Explicit synthetic test policy: five /34 maxima, EOD four trophies by minute 240 and three seeds for reviewed Network evidence. No production defaults.");
  await click(cc, "Approve rubric and reward policy");
  await until(async () => (await db.BubV2CompletionPolicy.findOne({ runId }).lean())?.state === "APPROVED", "Policy approval failed.");
  check("CC authors and approves the explicit rubric and reward policy through the VOW editor", (await db.BubV2CompletionPolicyRevision.findOne({ runId }).lean()).data.rubric.reduce((s, r) => s + r.max, 0) === 34);
  await cc.evaluate("document.querySelector('.bubv2-completion-policy').scrollIntoView()"); await cc.screenshot(resolve(output, "cc-rubric-policy.png"));
  await cc.command("Emulation.setDeviceMetricsOverride", { width: 768, height: 1024, mobile: false, deviceScaleFactor: 1 });
  check("CC rubric editor fits a tablet", await cc.evaluate("document.documentElement.scrollWidth<=innerWidth"));

  await elapsed(232); await foreground(mc); await click(mc, `Release EOD for ${group.name}`);
  await until(async () => Boolean((await db.BubV2CompletionGroup.findOne({ groupId: group._id }).lean())?.eodAt), "EOD release failed.");
  await foreground(player); await click(player, "Partial progress"); await field(player, "What I learned", "I can explain the evidence I gathered and distinguish a supported revision."); await field(player, "What remains uncertain", "Some mechanisms still need practice."); await field(player, "My next step", "Review these uncertainties without pretending all work is complete."); await click(player, "Save EOD draft");
  await until(async () => (await db.BubV2Eod.findOne({ userId: "g0" }).lean())?.draftVersion === 1, "EOD draft did not persist.");
  if(process.argv.includes("--fieldwork"))await auditV2FieldScene({player,name:"EOD base camp",selector:".vpf-eod .bubv2-eod-form",until,check,output});
  await foreground(player);
  check("EOD draft survives refresh and truthful confirmation starts unchecked", await player.evaluate("document.querySelector('[aria-label=\"What I learned\"]').value.includes('distinguish a supported revision')&&!document.querySelector('.bubv2-eod-form input[type=checkbox]').checked"));
  await player.evaluate("document.querySelector('.bubv2-eod-form input[type=checkbox]').focus()");
  for (const type of ["keyDown", "keyUp"]) await player.command("Input.dispatchKeyEvent", { type, key: " ", code: "Space", windowsVirtualKeyCode: 32 });
  check("The truthful EOD confirmation works with the keyboard", await player.evaluate("document.querySelector('.bubv2-eod-form input[type=checkbox]').checked"));
  await click(player, "Submit truthful EOD");
  await until(() => player.evaluate("document.querySelector('.bubv2-eod-form')?.textContent.includes('original reflection preserved')"), "EOD submission failed.");
  check("Truthful partial progress yields one immutable EOD receipt", (await db.BubV2Eod.findOne({ userId: "g0" }).lean()).data.progress === "PARTIAL");
  await player.evaluate("document.querySelector('.bubv2-eod-form').scrollIntoView()"); await player.screenshot(resolve(output, "player-eod-mobile.png"));
  check("EOD receipt fits 320px", await player.evaluate("document.documentElement.scrollWidth<=innerWidth"));

  await elapsed(241); await foreground(mc);
  for (const item of await db.BubV2Group.find({ runId }).lean()) {
    await click(mc, `Close Day 1 for ${item.name}`); await field(mc, "Completion staff note", "Close this classroom group operationally; pending reflections and private marking remain recorded as pending."); await click(mc, "Save completion staff action");
    await until(async () => Boolean((await db.BubV2CompletionGroup.findOne({ groupId: item._id }).lean())?.closedAt), "Group closure did not persist.");
    await until(() => mc.evaluate("!document.querySelector('.bubv2-completion .bubv2-final-note')"), "Closure action did not finish.");
  }
  check("MC closes all groups with missing EOD and private marking still pending", (await db.BubV2Day.findOne({ runId }).lean()).state === "CLOSED" && await db.BubV2Assessment.countDocuments() === 0);
  await foreground(cc); await click(cc, "Review evidence for Gamer 01");
  await field(cc, "Usability review note", "Independently verified the preserved original shared conversation for this synthetic baseline."); await cc.evaluate("document.querySelector('.bubv2-discovery-review input[type=checkbox]').click()"); await click(cc, "Save usability review");
  await until(async () => await db.BubV2DiscoveryReview.countDocuments({ userId: "g0", verdict: "USABLE" }) === 1, "After-class usability review failed.");
  await click(cc, "Private assessment");
  for (const [i, max] of [6, 7, 7, 8, 6].entries()) { await field(cc, `AI criterion-${i + 1} score`, String(max)); await field(cc, `Independent human criterion-${i + 1} score`, String(max - 1)); }
  await field(cc, "Private AI evidence source", "Synthetic reviewed AI evidence reference retained with the original submission."); await field(cc, "Private baseline review note", "PRIVATE CC BROWSER NOTE: independent human judgment of the preserved original evidence."); await tick(cc, "Independent human baseline review"); await field(cc, "Private assessment reason", "Save the private original-baseline assessment after operational class closure."); await click(cc, "Save private assessment draft");
  await until(async () => await db.BubV2Assessment.countDocuments({ userId: "g0", state: "DRAFT" }) === 1, "Private assessment draft failed.");
  await tick(cc, "Approve current private baseline review"); await field(cc, "Private assessment reason", "Approve the current independent AI and human review against the explicit saved /34 rubric."); await click(cc, "Approve private assessment");
  await until(async () => await db.BubV2Assessment.countDocuments({ userId: "g0", state: "APPROVED" }) === 1, "Private baseline approval failed.");
  await click(cc, "Review NETWORK original"); await field(cc, "Mastery evidence reason", "The learner's submitted original Network explanation demonstrates the required mechanism with an example.");
  await cc.evaluate("[...document.querySelectorAll('.bubv2-private-learner form input[type=checkbox]')].find(node=>node.parentElement.textContent.includes('I checked this submitted evidence')).click()"); await click(cc, "Save verified mastery review");
  await until(async () => await db.BubV2Mastery.countDocuments({ userId: "g0", mastered: true }) === 1, "Verified mastery did not persist.");
  await field(cc, "Reward settlement reason", "Reconcile only the explicitly approved receipt trophy and human-verified submitted mastery evidence.");
  await cc.evaluate("[...document.querySelectorAll('.bubv2-private-learner input[type=checkbox]')].find(node=>node.parentElement.textContent.includes('Reconcile rewards under this approved policy')).click()"); await click(cc, "Reconcile approved rewards");
  await until(async () => await db.BubV2Account.countDocuments({ asset: "SEEDS", subjectId: "g0", balance: 3 }) === 1, "Approved seed settlement failed.");
  check("CC private /34 review is 50:50 and seeds require reviewed submitted evidence", (await db.BubV2AssessmentRevision.findOne({ userId: "g0" }).lean()).data.total === 31.5 && await db.BubV2Mastery.countDocuments({ userId: "g0", mastered: true }) === 1);
  await cc.evaluate("document.querySelector('.bubv2-private-review').scrollIntoView()"); await cc.screenshot(resolve(output, "cc-private-review.png"));
  check("Private assessment fits tablet width without disclosure widgets", await cc.evaluate("document.documentElement.scrollWidth<=innerWidth&&document.querySelectorAll('.bubv2-completion select,.bubv2-completion details,.bubv2-completion summary').length===0"));
  await foreground(player);
  check("After closure Player retains EOD, approved balances and Day 2 lock without private marks", await player.evaluate(`fetch('/api/v2/bub/day1?runId=${runId}').then(r=>r.json()).then(data=>data.day.state==='CLOSED'&&data.completion.day2Locked&&!JSON.stringify(data).includes('PRIVATE CC BROWSER NOTE')&&data.accounts.some(a=>a.asset==='SEEDS'&&a.balance===3))`));
  const rewardEvents=await db.BubV2Ledger.countDocuments({runId});
  await click(player,"Day summary");check("Day summary preserves pending work after operational closure",await player.evaluate("document.querySelector('.vpa-summary').textContent.includes('Operationally closed')&&document.querySelector('.vpa-summary').textContent.includes('Not submitted')"));
  await click(player,"Rewards");check("Player rewards show settled own-account seeds without awarding on view",await player.evaluate("document.querySelector('.vpa-rewards article').textContent.includes('3')")&&await db.BubV2Ledger.countDocuments({runId})===rewardEvents);
  await player.evaluate("document.querySelector('.vpa-rewards').scrollIntoView()");await player.screenshot(resolve(output,"player-approved-rewards-mobile.png"));
  await click(player, "Free ordinary help"); await field(player, "Version 2 question", "PRIVATE AFTER CLASS HELP: I would like clarification during staff working hours."); await click(player, "Send free help question");
  await until(async () => await db.BubV2QuestEntry.countDocuments({ userId: "g0", text: { $regex: "^PRIVATE AFTER CLASS HELP" } }) === 1, "After-class free help did not save.");
  check("After-class help stays free and private while competition stays closed", await balance(470) && await peer.evaluate(`fetch('/api/v2/bub/day1?runId=${runId}').then(r=>r.json()).then(data=>data.quest.canHelp&&!data.quest.canCompete&&!JSON.stringify(data.quest).includes('PRIVATE AFTER CLASS HELP'))`));
  await foreground(mc);
  check("MC never receives CC private scores or notes", await mc.evaluate(`fetch('/api/v2/bub/day1?runId=${runId}').then(r=>r.json()).then(data=>!JSON.stringify(data).includes('PRIVATE CC BROWSER NOTE')&&!('assessments' in data.completion))`));
  check("Version 2 energy remains fixed and credits stay separate from seeds/trophies", await db.BubV2Account.countDocuments({ asset: "ENERGY", balance: 5 }) === 25 && await balance(470));
  check("The additional peer session has no runtime errors", peer.errors.length === 0);
}
