// Real local UI/API rehearsal against disposable data, not the user's database.
process.env.TENANCY_ENABLED = "false";
process.env.SESSION_SECRET = (await import("node:crypto")).randomBytes(48).toString("hex");
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { models, connect } from "../lib/db.js";
import { bubV2Models } from "../lib/bub-v2-models.js";
import { signToken } from "../lib/session-token.js";
import { qaChrome } from "./qa-chrome.mjs";
import { v2ContentFixture, v2ForestFixture } from "../tests/bub-v2-content-fixture.mjs";
import { bubV2Action } from "../lib/bub-v2-foundation.js";
import { randomUUID } from "node:crypto";
import { rehearseDailyFive } from "./check-bub-v2-daily-browser-flow.mjs";
import { rehearseFinalPhases } from "./check-bub-v2-final-browser-flow.mjs";
import { auditV2StaffPolish, auditV2OfflineDraft, auditV2PlayerPolish } from "./check-bub-v2-polish.mjs";

const predefined = process.argv.includes("--predefined");
const phase3 = process.argv.includes("--phase3");
const phase5 = process.argv.includes("--phase5");
const phase8 = process.argv.includes("--phase8");
const phase4 = process.argv.includes("--phase4") || phase5 || phase8;
const phase2 = process.argv.includes("--phase2") || phase3 || phase4 || predefined;
const output = resolve(predefined ? "tmp/bub-v2-predefined-browser" : phase8 ? "tmp/bub-v2-phase8-browser" : phase5 ? "tmp/bub-v2-phase5-browser" : phase4 ? "tmp/bub-v2-phase4-browser" : phase3 ? "tmp/bub-v2-phase3-browser" : phase2 ? "tmp/bub-v2-phase2-browser" : "tmp/bub-v2-workspace-browser");
await mkdir(output, { recursive: true });
const replica = await MongoMemoryReplSet.create({ binary: { version: "7.0.24" }, replSet: { count: 1, storageEngine: "wiredTiger" } });
process.env.MONGODB_URI = replica.getUri("bub_v2_ui_rehearsal");
const port = 3198, origin = `http://127.0.0.1:${port}`;
let server, browser, logs = "";
const checks = [];
const pages = [];
const check = (name, condition) => { assert.ok(condition, name); checks.push(name); console.log(`PASS ${name}`); };
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(fn, message, timeout = 30000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) { const result = await fn(); if (result) return result; await pause(150); }
  throw new Error(message);
}
try {
  await connect();
  const people = [{ _id: "cc", name: "Leena", role: "CENTRE_COMMAND" }, { _id: "mc", name: "Maya", role: "MISSION_COMMANDER" },
    ...Array.from({ length: 25 }, (_, i) => ({ _id: `g${i}`, name: `Gamer ${String(i + 1).padStart(2, "0")}`, role: "GAMER" }))];
  for (const model of [models.User, models.Cohort, models.Credential]) await model.init();
  await models.User.insertMany(people.map(person => ({ ...person, cohortId: "ui-cohort", email: `${person._id}@v2-ui.invalid`, rewardVersion: 2 })));
  await models.Credential.insertMany(people.map(person => ({ _id: person._id, passwordHash: "synthetic-no-login", mustChangePassword: false })));
  await models.Cohort.create({ _id: "ui-cohort", name: "Version 2 classroom rehearsal", college: "Synthetic", startDate: "2026-12-17" });
  const before = JSON.stringify(await models.User.find().sort({ _id: 1 }).lean());
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(port)], {
    windowsHide: true, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, NODE_ENV: "production", CODEWILD_BUILD_CHECK: "1", APP_ORIGIN: origin },
  });
  server.stdout.on("data", data => { logs += data; }); server.stderr.on("data", data => { logs += data; });
  await until(async () => { try { return (await fetch(origin + "/bub-v2/day1")).ok; } catch { return false; } }, "Local Version 2 server did not start.", 45000);
  browser = await qaChrome({ executable: "C:/Program Files/Google/Chrome/Application/chrome.exe", profile: resolve(".data/bub-v2-ui-chrome") });
  async function pageAs(id, width = 1440, height = 1050) {
    const page = await browser.page({ width, height, mobile: width < 600 });
    pages.push(page);
    await page.command("Network.setCookie", { name: "codewild_session", value: signToken(id, null, 1), url: origin, httpOnly: true, sameSite: "Lax" });
    await page.navigate(origin + "/bub-v2/day1");
    await until(() => page.evaluate("!!document.querySelector('.bubv2-heading')"), "Workspace did not render.");
    await until(() => page.evaluate("Object.keys(document.querySelector('.bubv2-heading button')||{}).some(key=>key.startsWith('__reactProps'))"), "Workspace did not hydrate.");
    return page;
  }
  const cc = await pageAs("cc");
  check("Workspace uses VOW branding and the existing expedition theme", await cc.evaluate("document.querySelector('.bubv2-brand')?.textContent.includes('VOW')&&!/CodeWild/i.test(document.body.innerText)&&getComputedStyle(document.querySelector('.bubv2')).getPropertyValue('--exp-canvas').trim()==='#0c211b'"));
  const visibleButton = text => `[...(document.querySelector('.vpp-dialog[open]')||document).querySelectorAll('button')].find(button=>button.getClientRects().length&&!button.closest('[hidden]')&&(button.textContent.trim()===${JSON.stringify(text)}||button.getAttribute("aria-label")===${JSON.stringify(text)})&&!button.disabled)`;
  async function staffPath(page,...labels) { for(const label of labels){await until(()=>page.evaluate(`!!(${visibleButton(label)})`),"Navigation missing: "+label);await page.evaluate(`(${visibleButton(label)}).click()`);await pause(60);} }
  async function staffTarget(page,text) {
    if(!await page.evaluate("!!document.querySelector('.bubv2-staff-workspace')"))return;
    await until(()=>page.evaluate("!document.querySelector('.bubv2-heading button').disabled"),"Staff refresh or save still pending");
    const role=await page.evaluate("document.querySelector('.bubv2').dataset.role"), isCC=role==="CENTRE_COMMAND";
    const learner=text.match(/Gamer \d+/)?.[0], groupName=text.match(/ for (Group \d+)$/)?.[1];
    if(!isCC && groupName)await staffPath(page,groupName);
    let path;
    if(isCC) {
      if(text==="Rubric and rewards")path=["Rewards","Rubric and rules"];
      else if(/^Review evidence for/.test(text))path=["Reviews","Conversation usability"];
      else if(/^Correct .*judgment|^Reply to|^Judge |^Select .*public question/.test(text))path=["Reviews","Question Quest"];
      else if(text==="Private assessment")path=["Reviews"];
      else if(/^Review (NETWORK|CACHE|CONNECTION|Daily|Optional)/.test(text))path=["Rewards","Mastery review"];
    } else {
      if(/^(Approved SOD|Open Day 1|Release SOD)$/.test(text))path=["Releases","Induction and SOD"];
      else if(/^Release (Forest|connection|discussion)/.test(text))path=["Releases","Forest stages"];
      else if(/^Release (worked example|Daily Five)/.test(text))path=["Releases","Examples and quiz"];
      else if(/^Release Question Quest|^Judge |^Reply to|^Select .*public question/.test(text))path=["Questions"];
      else if(/^Release EOD|^Close Day 1/.test(text))path=["Close day"];
      else if(learner){
        const member=people.find(row=>row.name===learner), group=await db.BubV2Group.findOne({members:member?._id}).lean();
        if(group)await staffPath(page,group.name);
        await staffPath(page,"Learners");
        await page.evaluate(`{const e=document.querySelector('[aria-label="Find learner"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,${JSON.stringify(learner)});e.dispatchEvent(new Event('input',{bubbles:true}));}`);
        await until(()=>page.evaluate(`!!Array.from(document.querySelectorAll('.bubv2-roster-rows button')).find(e=>e.getClientRects().length&&!e.disabled&&e.querySelector('strong').textContent===${JSON.stringify(learner)})`),"Learner choice missing");
        await page.evaluate(`Array.from(document.querySelectorAll('.bubv2-roster-rows button')).find(e=>e.getClientRects().length&&e.querySelector('strong').textContent===${JSON.stringify(learner)}).click()`);
        await pause(70);
        path=[/^Record issue|^Resolve issue/.test(text)?"Induction":/^Record technical/.test(text)?"Discovery":/^Feedback/.test(text)?"Forest":/^Enable main|^Revoke browser/.test(text)?"Browser access":"Daily Five"];
      }
    }
    if(path)await staffPath(page,...path);
  }
  async function playerGo(page,label){
    await until(()=>page.evaluate("document.querySelector('.bubv2-heading button')?.disabled===false"),"Player refresh is pending");
    if(await page.evaluate("!!document.querySelector('.vpp-dialog[open]')"))await click(page,"Close dialog");
    const current=await page.evaluate("document.querySelector('.vpp-world')?.dataset.scene");
    if(current==="journey")await click(page,"Explore Week 1");
    if(current!=="day"){await until(()=>page.evaluate("!document.querySelector('.vpp-cloud-curtain.is-closing,.vpp-cloud-curtain.is-opening')"),"Week scene is opening");const button=await page.evaluate("[...document.querySelectorAll('button')].find(e=>e.getClientRects().length&&/^(Board|Return to) Day 1$/.test(e.textContent.trim()))?.textContent.trim()");await click(page,button);await until(()=>page.evaluate("!document.querySelector('.vpp-cloud-curtain.is-closing,.vpp-cloud-curtain.is-opening')"),"Day scene is opening");}
    await click(page,"All checkpoints");await click(page,`Open ${label}`);
  }
  async function playerTarget(page,text){
    if(!await page.evaluate("!!document.querySelector('.vpp-live')"))return;
    if(text==="Refresh"){if(await page.evaluate("!!document.querySelector('.vpp-dialog[open]')"))await click(page,"Close dialog");return;}
    let stop,topic;
    if(/Network|Cache|Connect the Dots|^Explore /.test(text)){stop="Forest";topic=/^Explore /.test(text)?"Exploration":text.includes("Connect the Dots")?"Connect the Dots":text.includes("Cache")?"Cache":"Network";}
    else if(/Daily Five|main-game|main game|Review & submit/.test(text))stop="Daily Five";
    else if(/Worked example/.test(text))stop="Practice";
    else if(/EOD|What I learned|What remains uncertain|My next step|Partial progress|Completed my planned work|I need help/.test(text))stop="EOD";
    else if(/Version 2 question|Free ordinary help|Competition|competition question|Send free help/.test(text)){await click(page,"Help & Question Quest");return;}
    if(!stop)return;await playerGo(page,stop);
    if(topic){await page.evaluate(`Array.from(document.querySelectorAll('[aria-label="Forest stops"] button')).find(e=>e.getClientRects().length&&e.textContent.includes(${JSON.stringify(topic)})).click()`);await pause(60);}
    if(stop==="Daily Five"){const answer=text.match(/Daily Five answer (\d)/);if(answer)await click(page,`Question ${answer[1]}`);if(text==="Submit Daily Five")await click(page,"Review & submit");}
    if(stop==="EOD"&&await page.evaluate("!!document.querySelector('[aria-label=\"End of Day sections\"]')"))await click(page,"Reflection");
  }
  async function click(page, text) {
    if(text==="Refresh")await playerTarget(page,text);
    if(!await page.evaluate(`!!(${visibleButton(text)})`)){await playerTarget(page,text);await staffTarget(page,text);}
    if(text === 'Rubric and rewards')return;
    const expression = visibleButton(text);
    await until(() => page.evaluate(`!!(${expression})`), `Enabled control missing: ${text}`);
    await page.evaluate(`(${expression}).click()`); await pause(60);
  }
  async function field(page, label, value) {
    if(await page.evaluate("!!document.querySelector('.vpp-live')")&&!await page.evaluate(`!!Array.from(document.querySelectorAll('input,textarea')).find(e=>e.getAttribute('aria-label')===${JSON.stringify(label)}&&e.getClientRects().length)`))await playerTarget(page,label);
    if(page===cc && !await page.evaluate(`!!Array.from(document.querySelectorAll('input,textarea')).find(e=>e.getAttribute('aria-label')===${JSON.stringify(label)}&&e.getClientRects().length&&!e.closest('[hidden]'))`)){
      const forest={"Network research prompt":"Network prompt","Cache research prompt":"Cache prompt","Connect the Dots prompt":"Connection prompt","Discussion and clarification guide":"Discussion guide"};
      if(forest[label]||label.startsWith("Exploration "))await staffPath(cc,"Content","Forest",forest[label]||"Exploration cards");
      else if(label.startsWith("Worked example "))await staffPath(cc,"Content","Daily Five",label.match(/^Worked example \d+/)[0]);
      else if(label.startsWith("Daily Five question "))await staffPath(cc,"Content","Daily Five","Question "+label.match(/question (\d+)/)[1]);
      else if(label==="Reward settlement reason")await staffPath(cc,"Rewards","Settlement");
      else if(label.includes("trophy"))await staffPath(cc,"Rewards","Rubric and rules","Trophies");
      else if(label.includes("seed amount"))await staffPath(cc,"Rewards","Rubric and rules","Seeds and evidence");
    }
    await until(() => page.evaluate(`[...document.querySelectorAll('input,textarea')].some(node=>node.getAttribute('aria-label')===${JSON.stringify(label)}&&!node.disabled&&!node.readOnly)`), `Editable field did not appear: ${label}`);
    const type=await page.evaluate(`Array.from(document.querySelectorAll('input,textarea')).find(node=>node.getAttribute('aria-label')===${JSON.stringify(label)}&&node.getClientRects().length).type`);
    if(['date','time'].includes(type)){
      await page.evaluate(`{const node=Array.from(document.querySelectorAll('input')).find(node=>node.getAttribute('aria-label')===${JSON.stringify(label)}&&node.getClientRects().length);Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(node,${JSON.stringify(value)});node.dispatchEvent(new Event('input',{bubbles:true}));node.dispatchEvent(new Event('change',{bubbles:true}));}`);
    }else{
      await page.evaluate(`Array.from(document.querySelectorAll('input,textarea')).find(node=>node.getAttribute('aria-label')===${JSON.stringify(label)}&&node.getClientRects().length).focus()`);
      for(const keyType of ['keyDown','keyUp'])await page.command('Input.dispatchKeyEvent',{type:keyType,key:'a',code:'KeyA',modifiers:2,windowsVirtualKeyCode:65});
      if(String(value))await page.command('Input.insertText',{text:String(value)});
      else for(const keyType of ['keyDown','keyUp'])await page.command('Input.dispatchKeyEvent',{type:keyType,key:'Backspace',code:'Backspace',windowsVirtualKeyCode:8});
      await until(()=>page.evaluate(`Array.from(document.querySelectorAll('input,textarea')).find(node=>node.getAttribute('aria-label')===${JSON.stringify(label)}&&node.getClientRects().length)?.value===${JSON.stringify(String(value))}`),'Native typing did not persist: '+label);
    }
  }
  await cc.evaluate("[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Prepare a new session')).click()");
  await until(() => cc.evaluate("document.querySelectorAll('.bubv2-setup-group').length===5"), "CC group preparation did not load.");
  check("CC sees five named groups for 25 learners", await cc.evaluate("document.body.innerText.includes('25 learners in 5 groups')"));
  await cc.evaluate("(()=>{document.querySelectorAll('.bubv2-choice-row button').forEach(button=>button.click()); const node=document.querySelector('textarea');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(node,'Reviewed all cohort learners and assigned MC groups.');node.dispatchEvent(new Event('input',{bubbles:true}));})()");
  await cc.screenshot(resolve(output, "cc-preparation-desktop.png"));
  await cc.evaluate("document.querySelector('button[type=submit]').click()");
  await until(() => cc.evaluate("!!document.querySelector('.bubv2-session-context')"), "CC preparation did not save.");
  check("CC preparation saves and opens the actual saved account view", await cc.evaluate("document.body.innerText.includes('Session and opening accounts saved')"));
  const db = await bubV2Models();
  check("UI preparation created exactly 25 energy and five credit accounts", await db.BubV2Account.countDocuments() === 30);
  const first = await db.BubV2Run.findOne().lean();
  check("One UI save created one prepared run", await db.BubV2Run.countDocuments() === 1);
  check("No dropdowns or disclosure controls", await cc.evaluate("document.querySelectorAll('select,details,summary').length===0"));
  check("CC desktop has no horizontal overflow", await cc.evaluate("document.documentElement.scrollWidth<=innerWidth"));
  if (phase2) {
    const earlier = new Date(Date.now() - (phase5 ? 222 : phase4 ? 180 : phase3 || predefined ? 50 : 40) * 60000);
    const content = v2ContentFixture({ date: earlier.toISOString().slice(0, 10), startTime: earlier.toISOString().slice(11, 16), timeZone: "UTC" });
    await staffPath(cc,"Content");
    await field(cc, "Class date", content.schedule.date);
    await field(cc, "Class start time", content.schedule.startTime);
    await field(cc, "Classroom time zone", "UTC");
    await click(cc, "Handbook and SOD");
    await field(cc, "Permanent Gamer Code", content.handbook.gamerCode);
    await field(cc, "Day 1 BUB chapter", content.handbook.bubChapter);
    await field(cc, "Approved SOD announcement", content.sod);
    await click(cc, "Discovery questions");
    if(!predefined){
    await click(cc,"Custom · 12 scenarios (optional)");
    for (const [index, name] of ["Automobiles", "Nature", "Economics", "Space"].entries()) {
      await click(cc, name);
      for (const [i, scenario] of content.genres[index].scenarios.entries()) {
        await click(cc, `Scenario ${i + 1}`);
        await field(cc, `Scenario ${i + 1} title`, scenario.title);
        await field(cc, `Scenario ${i + 1} prompt`, scenario.prompt);
      }
    }
    await until(() => cc.evaluate("document.body.innerText.includes('12/12 scenarios complete')"), "Twelve scenarios did not remain in the editor.");
    }else{await click(cc,"Predefined · seven random genres");check("Predefined bank replaces mandatory CC scenario authoring",await cc.evaluate("document.body.innerText.includes('No custom scenarios are required')&&!document.querySelector('.bubv2-scenario-fields')"));}
    if(predefined){
      await click(cc,"Review predefined questions");
      check("CC reviews the bank one question at a time",await cc.evaluate("document.querySelectorAll('.bubv2-bank-preview article').length===1"));
      await click(cc,"Question 2");await click(cc,"Next genres");
      await cc.command("Emulation.setDeviceMetricsOverride",{width:390,height:900,mobile:true,deviceScaleFactor:1});
      check("Predefined bank review fits a phone",await cc.evaluate("document.documentElement.scrollWidth<=innerWidth"));
      await cc.screenshot(resolve(output,"cc-bank-review-mobile.png"));await cc.command("Input.dispatchKeyEvent",{type:"keyDown",key:"Escape",code:"Escape"});
      await cc.command("Emulation.setDeviceMetricsOverride",{width:1440,height:1050,mobile:false,deviceScaleFactor:1});
    }
    await click(cc, "Save content draft");
    await until(() => cc.evaluate("document.body.innerText.includes('Content draft saved.')&&!document.querySelector('.bubv2-status')?.textContent.includes('Saving')"), "Content draft save failed.");
    await until(() => cc.evaluate("!document.querySelector('.bubv2-approval input[type=checkbox]')?.disabled"), "Review confirmation is not ready.");
    await cc.evaluate("document.querySelector('.bubv2-approval input[type=checkbox]').click()");
    await field(cc, "Approval note", predefined ? "Reviewed the handbook, SOD and the predefined seven-genre selection bank." : "Reviewed the synthetic handbook, SOD and all twelve fictional scenarios.");
    await click(cc, "Approve current content");
    await until(() => cc.evaluate("document.body.innerText.includes('Revision 1 approved.')"), "CC approval did not persist.");
    check(predefined ? "CC approves induction and the predefined bank without twelve scenarios" : "CC authored and approved twelve scenarios through the actual editor", await db.BubV2ContentRevision.countDocuments() === 1 && (await db.BubV2Day.findOne().lean()).state === "APPROVED");
    await cc.screenshot(resolve(output, "cc-approved-content.png"));
    if(!predefined)await cc.evaluate("document.querySelector('.bubv2-scenario-fields').scrollIntoView()");
    await cc.screenshot(resolve(output, "cc-scenarios-desktop.png"));
    await click(cc, "Handbook and SOD");
    await cc.evaluate("document.querySelector('.bubv2-handbook-fields').scrollIntoView()");
    await cc.screenshot(resolve(output, "cc-handbook-desktop.png"));
    await cc.command("Emulation.setDeviceMetricsOverride", { width: 768, height: 1024, mobile: false, deviceScaleFactor: 1 });
    check("CC content editor fits a 768px tablet", await cc.evaluate("document.documentElement.scrollWidth<=innerWidth"));
    await cc.evaluate("(()=>{const node=document.querySelector('[aria-label=\"Permanent Gamer Code\"]');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(node,node.value+' UNSAVED LOCAL EDIT');node.dispatchEvent(new Event('input',{bubbles:true}));})()");
    await until(() => cc.evaluate("document.body.innerText.includes('Unsaved changes')"), "Unsaved CC edit was not retained before opening.");
    await cc.screenshot(resolve(output, "cc-content-tablet.png"));
  }
  const mc = await pageAs("mc");
  await until(() => mc.evaluate("!!document.querySelector('.bubv2-session,.bubv2-welcome')"), "MC session missing.");
  await mc.evaluate("document.querySelector('.bubv2-session')?.click()");
  await until(() => mc.evaluate("!!document.querySelector('.bubv2-session-context')"), "MC groups did not load.");
  check("MC sees five assigned groups without CC preparation controls", await mc.evaluate("document.querySelectorAll('.bubv2-group-selector button').length===5 && !document.body.innerText.includes('Prepare a new session')"));
  if (phase2) {
    check("MC never receives scenario prompts", await mc.evaluate("fetch('/api/v2/bub/day1?runId=" + first._id + "').then(r=>r.text()).then(text=>!text.includes('PRIVATE SCENARIO'))"));
    await click(mc, "Approved SOD");
    check("MC previews approved SOD before releasing it", await mc.evaluate("document.querySelector('.bubv2-mc-briefing .bubv2-handbook-copy')?.textContent.includes('Synthetic SOD')"));
    await click(mc, "Open Day 1");
    await until(() => mc.evaluate("document.body.innerText.includes('Day 1 opened at')"), "MC opening did not persist.");
    check("MC opens the approved day through its scheduled control", (await db.BubV2Day.findOne().lean()).state === "OPEN");
    await click(mc, "Record issue for Gamer 02");
    await field(mc,"Support note","Synthetic device problem reported; waiting for connection.");
    await click(mc, "Save support note");
    await until(() => mc.evaluate("document.querySelector('.bubv2-support-records')?.textContent.includes('Synthetic device problem')"), "Support note did not persist.");
    check("MC support note persists without checking in the learner", await db.BubV2InductionIssue.countDocuments({ userId: "g1", status: "OPEN" }) === 1 && await db.BubV2LearnerDay.countDocuments({ userId: "g1" }) === 0);
    if(process.argv.includes("--cancel-check")){
      await click(mc,"Resolve issue for Gamer 02");await field(mc,"Resolution note","Unsaved resolution deliberately cancelled in the UI.");
      await click(mc,"Cancel support note");
      check("Cancelling a support draft removes the unsaved guard without resolving the issue",await mc.evaluate("!document.querySelector('.bubv2-unsaved-note')")&&await db.BubV2InductionIssue.countDocuments({userId:"g1",status:"OPEN"})===1);
    }
  }
  await mc.screenshot(resolve(output, "mc-desktop.png"));
  const player = await pageAs("g0", 390, 844);
  await until(() => player.evaluate("!!document.querySelector('.bubv2-session,.bubv2-welcome')"), "Player session missing.");
  await player.evaluate("document.querySelector('.bubv2-session')?.click()");
  await until(() => player.evaluate("!!document.querySelector('.bubv2-welcome')"), "Player account view did not load.");
  await player.screenshot(resolve(output, "player-mobile.png"));
  await writeFile(resolve(output, "player-checkpoint.json"), JSON.stringify(await player.evaluate("({text:document.body.innerText,role:document.querySelector('.bubv2')?.dataset.role,groups:document.querySelectorAll('.bubv2-group').length,hidden:document.querySelector('.live-private-region')?.hidden,errors:document.querySelector('[role=alert]')?.textContent})"), null, 2));
  await click(player,"Meet your group"); check("Player sees own energy and only one group", await player.evaluate("document.body.innerText.includes('Your energy')&&document.querySelectorAll('.bubv2-group').length===1")); await click(player,"Close dialog");
  check("Player shows five energy and 500 group credits", await player.evaluate("document.querySelector('.vpp-energy strong').textContent.includes('5')&&document.querySelector('.vpp-hud>button:nth-child(2) strong').textContent==='500'"));
  check("Player mobile has no horizontal overflow", await player.evaluate("document.documentElement.scrollWidth<=innerWidth"));
  if (phase2) {
    check("Player never receives scenario prompts", await player.evaluate("fetch('/api/v2/bub/day1?runId=" + first._id + "').then(r=>r.text()).then(text=>!text.includes('PRIVATE SCENARIO'))"));
    check("Player does not receive staff support notes or unreleased SOD", await player.evaluate("fetch('/api/v2/bub/day1?runId=" + first._id + "').then(r=>r.text()).then(text=>!text.includes('Synthetic device problem')&&!text.includes('Synthetic SOD'))"));
    if(await player.evaluate("document.querySelector('.vpp-world').dataset.scene!=='day'")){await click(player,"Explore Week 1");await click(player,"Board Day 1");} await until(()=>player.evaluate("document.querySelector('.vpp-world').dataset.scene==='day'&&!document.querySelector('.vpp-cloud-curtain.is-opening,.vpp-cloud-curtain.is-closing')"),"Player clouds did not open");
    await click(player, "Check in to Day 1");
    await until(() => player.evaluate("document.querySelector('.vpp-activity h1')?.textContent==='Your field handbook'"), "Player check-in failed.");
    await click(player, "Open handbook");
    await until(() => player.evaluate("!!document.querySelector('.bubv2-handbook-copy')"), "Handbook did not open.");
    await click(player, "BUB Day 1");
    check("Player can read the approved BUB chapter on mobile", await player.evaluate("document.querySelector('.bubv2-handbook-copy').textContent.includes('Synthetic BUB chapter')"));
    await player.evaluate("document.querySelector('.bubv2-checkbox input').click()");
    await click(player, "Yes, I understand");
    await until(() => player.evaluate("document.querySelector('.vpp-activity h1')?.textContent==='A message from base'"), "Handbook acknowledgement failed.");
    check("SOD has an honest waiting state before MC release", await player.evaluate("document.body.innerText.includes('Waiting for MC to release SOD')"));
    await mc.command("Page.bringToFront");
    await click(mc, "Refresh");
    await until(() => mc.evaluate("!document.querySelector('.live-private-region').hidden"), "MC access was not refreshed.");
    await click(mc, "Resolve issue for Gamer 02");
    await field(mc,"Resolution note","Synthetic connection restored; learner will check in personally.");
    await click(mc, "Save resolution");
    await until(() => mc.evaluate("document.querySelector('.bubv2-support-records')?.textContent.includes('connection restored')"), "Support resolution did not persist.");
    check("Support resolution is audited without altering learner receipts", await db.BubV2InductionIssue.countDocuments({ userId: "g1", status: "RESOLVED" }) === 1 && await db.BubV2DayEvent.countDocuments({ action: { $in: ["induction-issue-open", "induction-issue-resolve"] } }) === 2 && await db.BubV2LearnerDay.countDocuments({ userId: "g1" }) === 0);
    await mc.evaluate("document.querySelector('.bubv2-induction-support').scrollIntoView()");
    await mc.screenshot(resolve(output, "mc-induction-support-desktop.png"));
    await staffPath(mc,"Releases","Induction and SOD");
    await click(mc, "Release SOD");
    await until(() => mc.evaluate("document.body.innerText.includes('SOD released')"), "MC SOD release failed.");
    await mc.evaluate("document.querySelector('.bubv2-mc-opening').scrollIntoView()");
    await mc.screenshot(resolve(output, "mc-sod-release-desktop.png"));
    await player.command("Page.bringToFront");
    await click(player, "Refresh");
    await until(() => player.evaluate("!document.querySelector('.live-private-region').hidden"), "Player access was not refreshed.");
    await click(player, "Read SOD");
    await click(player, "Acknowledge SOD");
    await until(() => player.evaluate("document.querySelector('.vpp-activity h1')?.textContent==='Choose your research route'"), "SOD acknowledgement failed.");
    check("Player check-in and both acknowledgements persist in the V2 database", !!(await db.BubV2LearnerDay.findOne({ userId: "g0" }).lean()).sodAckAt);
    check("SOD release creates one immutable release event", await db.BubV2DayEvent.countDocuments({ action: "sod-release" }) === 1);
    await player.evaluate("document.querySelector('.vpp-activity').scrollIntoView()");
    await player.screenshot(resolve(output, "player-induction-mobile.png"));
    check("Phase 2 mobile controls do not overflow", await player.evaluate("document.documentElement.scrollWidth<=innerWidth"));
  }
  await player.screenshot(resolve(output, "player-mobile.png"));
  await player.evaluate("document.querySelector('.vpp-route-world').scrollIntoView()");
  await player.screenshot(resolve(output, "player-journey-mobile.png"));
  await player.command("Emulation.setDeviceMetricsOverride", { width: 320, height: 740, mobile: true, deviceScaleFactor: 1 });
  check("320px layout has no horizontal overflow", await player.evaluate("document.documentElement.scrollWidth<=innerWidth"));
  await player.navigate(origin + "/bub-v2/day1");
  await until(() => player.evaluate("!!document.querySelector('.bubv2-session,.bubv2-welcome')"), "Player reload lost the saved session.");
  await until(() => player.evaluate("Object.keys(document.querySelector('.bubv2-session,.bubv2-welcome')||{}).some(key=>key.startsWith('__reactProps'))"), "Reloaded Player view did not hydrate.");
  check("Reload retains the database accounts without opening credits twice", await db.BubV2Ledger.countDocuments() === 30);
  await player.evaluate("document.querySelector('.bubv2-session')?.click()");
  await until(() => player.evaluate("!!document.querySelector('.bubv2-welcome')"), "Player session reload failed.");
  if (phase2) {
    await until(() => player.evaluate("document.querySelector('.vpp-activity h1')?.textContent==='Choose your research route'"), "Reload lost acknowledgement receipts.");
    check("Reload preserves check-in and acknowledgement receipts without duplicates", await db.BubV2DayEvent.countDocuments({ userId: "g0" }) === 5);
    await cc.command("Page.bringToFront");
    await click(cc, "Refresh");
    await until(() => cc.evaluate("document.querySelector('[aria-label=\"Permanent Gamer Code\"]')?.readOnly===true"), "Opened content did not become read-only for CC.");
    await click(cc,"Discovery questions");
    check("Opened discovery source cannot be changed in the UI",await cc.evaluate("Array.from(document.querySelectorAll('[aria-label=\"Discovery question source\"] button')).every(e=>e.disabled)"));
    await click(cc,"Handbook and SOD");
    check("Opened content is read-only in the actual CC screen", await cc.evaluate("![...document.querySelectorAll('button')].some(button=>button.textContent.includes('Save content draft'))"));
    check("Opening displays the approved revision instead of an unsaved local draft", await cc.evaluate("!document.querySelector('[aria-label=\"Permanent Gamer Code\"]').value.includes('UNSAVED LOCAL EDIT')&&!document.body.innerText.includes('Unsaved changes')"));
    await player.command("Page.bringToFront");
  }
  if(predefined){
    if(process.argv.includes("--polish")){await auditV2StaffPolish({page:cc,role:"CC",check,until,output});await auditV2StaffPolish({page:mc,role:"MC",check,until,output});await player.command("Page.bringToFront");await click(player,"Refresh");}
    await player.command("Emulation.setDeviceMetricsOverride",{width:390,height:844,mobile:true,deviceScaleFactor:1});
    await until(()=>player.evaluate("document.querySelectorAll('[aria-label=\"Seven research genre choices\"] button').length===7"),"Seven predefined genres did not appear");
    const offered=await player.evaluate("Array.from(document.querySelectorAll('[aria-label=\"Seven research genre choices\"] button')).map(e=>e.textContent)");
    await player.evaluate("document.querySelector('[aria-label=\"Seven research genre choices\"]').scrollIntoView()");await player.screenshot(resolve(output,"player-seven-genres.png"));
    await player.navigate(origin+"/bub-v2/day1");await until(()=>player.evaluate("Object.keys(document.querySelector('.bubv2-session,.bubv2-welcome')||{}).some(key=>key.startsWith('__reactProps'))"),"Reload hydration pending");await player.evaluate("document.querySelector('.bubv2-session')?.click()");
    await until(()=>player.evaluate("document.querySelectorAll('[aria-label=\"Seven research genre choices\"] button').length===7"),"Reload lost genre offers");
    check("Seven random offers persist through reload",JSON.stringify(await player.evaluate("Array.from(document.querySelectorAll('[aria-label=\"Seven research genre choices\"] button')).map(e=>e.textContent)"))===JSON.stringify(offered));
    await click(player,offered[0]);await click(player,"Lock selected genre");
    await until(()=>player.evaluate("document.querySelectorAll('.bubv2-predefined-questions article').length===3"),"Three predefined questions did not appear");
    check("Locking a genre reveals exactly its three questions",await player.evaluate("!document.querySelector('[aria-label=\"Seven research genre choices\"]')&&document.querySelectorAll('.bubv2-predefined-questions article').length===3"));
    const confirm=await player.evaluate("document.querySelector('.bubv2-predefined-questions button').textContent.trim()");await click(player,confirm);
    await until(()=>player.evaluate("document.body.innerText.includes('Question confirmed. Your timer begins only at Start.')"),"Question confirmation failed");
    const chosen=await db.BubV2DiscoveryAttempt.findOne({userId:"g0"}).lean();check("Question confirmation preserves an unstarted timer",chosen.questionChosenAt&&!chosen.startedAt);
    await player.evaluate("document.querySelectorAll('.bubv2-discovery-mission input[type=checkbox]').forEach(e=>e.click())");await click(player,"Acknowledge discovery mission");await click(player,"Start independent discovery");
    await until(()=>player.evaluate("!!document.querySelector('.bubv2-discovery-evidence')"),"V2 discovery did not start");
    const started=await db.BubV2DiscoveryAttempt.findOne({userId:"g0"}).lean();check("V2 Start keeps the chosen question and the full 90-minute deadline",started.scenario.id===chosen.scenario.id&&+started.deadline-+started.startedAt===90*60000);
    await field(player,"Discovery conversation link","https://chatgpt.com/share/predefined-browser");await field(player,"Discovery individual findings","My independent findings from the predefined question remain separate from Version 1.");await click(player,"Save discovery draft");
    await until(()=>player.evaluate("document.body.innerText.includes('Saved draft revision 1')"),"Predefined discovery draft did not save");
    check("Predefined selection leaves V2 energy and credits untouched",await db.BubV2Ledger.countDocuments()===30);
    await player.evaluate("document.querySelector('.bubv2-pinned-scenario').scrollIntoView()");await player.screenshot(resolve(output,"player-predefined-start.png"));
    check("Predefined Player controls fit mobile",await player.evaluate("document.documentElement.scrollWidth<=innerWidth"));
    for(const width of [1440,768,390]){
      await player.command("Emulation.setDeviceMetricsOverride",{width,height:width<600?844:960,mobile:width<600,deviceScaleFactor:1});
      await player.evaluate("window.scrollTo(0,0)");
      check(`Connected discovery fits ${width}px`,await player.evaluate("document.documentElement.scrollWidth<=innerWidth&&document.querySelector('.vpp-activity').getClientRects().length>0"));
      await player.screenshot(resolve(output,`player-p2-discovery-${width}.png`));
    }
    await field(player,"Discovery individual findings","Unsaved findings retained while visiting the flight map.");
    await click(player,"Back to Week 1");await click(player,"Return to Day 1");
    await until(()=>player.evaluate("document.querySelector('.vpp-world').dataset.scene==='day'&&!document.querySelector('.vpp-cloud-curtain.is-opening,.vpp-cloud-curtain.is-closing')"),"Return clouds did not finish");
    check("Returning from the week map preserves unsaved discovery text",await player.evaluate("document.querySelector('[aria-label=\"Discovery individual findings\"]').value==='Unsaved findings retained while visiting the flight map.'"));
    if(process.argv.includes("--polish"))await auditV2OfflineDraft({page:player,click,until,check,db,runId:first._id});
    const remoteBody={action:"discovery-save",runId:first._id,contentVersion:chosen.contentVersion,requestId:"p2-other-browser-save",draftVersion:1,data:{conversationUrl:"https://chatgpt.com/share/predefined-browser",findings:"A newer saved finding from another browser tab."}};
    check("Second-tab V2 draft save succeeds",await player.evaluate(`fetch('/api/v2/bub/day1',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(${JSON.stringify(remoteBody)})}).then(r=>r.ok)`));
    await click(player,"Refresh");await until(()=>player.evaluate("document.body.innerText.includes('Another tab saved a newer draft')"),"Live journey did not show draft conflict");
    check("A refresh retains unsaved text on conflict",await player.evaluate("document.querySelector('[aria-label=\"Discovery individual findings\"]').value==='Unsaved findings retained while visiting the flight map.'"));
    await click(player,"Load saved discovery draft");await until(()=>player.evaluate("document.querySelector('[aria-label=\"Discovery individual findings\"]').value==='A newer saved finding from another browser tab.'"),"Saved-draft recovery failed");
    await field(player,"Discovery individual findings","Final independent findings verified and submitted through the new VOW player journey.");
    await click(player,"Journey settings");
    await player.evaluate("document.querySelector('dialog a').click()");
    await until(()=>player.evaluate("document.querySelector('.vpp-dialog')?.textContent.includes('Keep your unsaved work?')"),"Unsaved exit guard missing");
    check("Leaving the workspace requires an explicit unsaved-draft choice",await player.evaluate("document.querySelector('.vpp-world').dataset.scene==='day'"));await click(player,"Keep working");
    await field(player,"Discovery conversation link","https://other.example/c/private-chat");
    await player.evaluate("document.querySelector('.bubv2-discovery-evidence input[type=checkbox]').click()");await click(player,"Submit discovery evidence");
    await until(()=>player.evaluate("document.querySelector('[aria-label=\"Discovery conversation link\"]')?.getAttribute('aria-invalid')==='true'"),"Invalid link was not rejected beside the field");
    check("Invalid provider link receives an inline explanation and keyboard focus",await player.evaluate("document.activeElement===document.querySelector('[aria-label=\"Discovery conversation link\"]')&&document.body.innerText.includes('Use an HTTPS ChatGPT')"));
    check("Rejected submission preserves local evidence without advancing or charging",await player.evaluate("document.querySelector('.vpp-activity h1').textContent==='Independent discovery'&&document.querySelector('[aria-label=\"Discovery individual findings\"]').value.includes('Final independent findings')")&&await db.BubV2DiscoveryRevision.countDocuments({userId:"g0",kind:"SUBMISSION"})===0&&await db.BubV2Ledger.countDocuments()===30);
    await field(player,"Discovery conversation link","[My research](https://chatgpt.com/c/12345678-1234-1234-1234-123456789abc?locale=en-US&utm_source=copy#conversation)");
    await player.evaluate("document.querySelector('[aria-label=\"Discovery individual findings\"]').focus()");
    check("Private chat link shows a nonblocking review note",await player.evaluate("document.body.innerText.includes('Private ChatGPT link accepted')&&!document.querySelector('[aria-label=\"Discovery conversation link\"]').hasAttribute('aria-invalid')"));
    const submissions=[];const stopListen=player.listen(event=>{if(event.method==='Network.requestWillBeSent'&&event.params.request.postData){try{const body=JSON.parse(event.params.request.postData);if(body.action==='discovery-submit')submissions.push(body);}catch{}}});
    await player.evaluate("document.querySelector('.bubv2-discovery-evidence input[type=checkbox]').click()");await click(player,"Submit discovery evidence");
    await until(()=>player.evaluate("document.body.innerText.includes('Your original evidence is saved')"),"Player submission did not reach the break checkpoint");stopListen();
    const original=await db.BubV2DiscoveryAttempt.findOne({userId:"g0"}).lean();
    check("Private chat submission retains its private address and pending review",original.draft.conversationUrl==="https://chatgpt.com/c/12345678-1234-1234-1234-123456789abc"&&original.reviewVersion===0);
    check("Discovery submission saves one immutable original and moves to the protected break",!!original.submittedAt&&await db.BubV2DiscoveryRevision.countDocuments({userId:"g0",kind:"SUBMISSION"})===1&&await player.evaluate("document.querySelector('.vpp-activity h1').textContent==='The rest clearing'"));
    check("Retrying the same submitted command is idempotent",submissions.length===1&&await player.evaluate(`fetch('/api/v2/bub/day1',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(${JSON.stringify(submissions[0])})}).then(r=>r.ok)`)&&await db.BubV2DiscoveryRevision.countDocuments({userId:"g0",kind:"SUBMISSION"})===1);
    check("The complete arrival-to-submission journey does not spend energy or credits",await db.BubV2Ledger.countDocuments()===30);
    await player.screenshot(resolve(output,"player-p2-submitted-mobile.png"));
    await cc.command("Page.bringToFront");await click(cc,"Refresh");await click(cc,"Review evidence for Gamer 01");
    check("CC sees a private-link review notice without an automatic usable verdict",await cc.evaluate("document.body.innerText.includes('Private ChatGPT link submitted')&&!document.querySelector('.bubv2-discovery-review input[type=checkbox]').checked")&&original.reviewVersion===0);
    await player.command("Page.bringToFront");
  }
  if (phase3) {
    await player.command("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, mobile: true, deviceScaleFactor: 1 });
    await click(player, "Automobiles");
    await until(async () => (await db.BubV2DiscoveryAttempt.findOne({userId:"g0"}).lean())?.genreId==="genre-1", "First genre was not saved.");
    await click(player,"All checkpoints"); await click(player,"Open Your route"); await click(player, "Nature");
    await until(async () => (await db.BubV2DiscoveryAttempt.findOne({userId:"g0"}).lean())?.genreId==="genre-2", "Genre change was not saved.");
    await click(player,"Continue your journey");
    check("V1-style genre buttons save exactly one V2 change", (await db.BubV2DiscoveryAttempt.findOne({ userId: "g0" }).lean()).changesUsed === 1);
    check("No scenario is sent before actual Start", await player.evaluate("fetch('/api/v2/bub/day1?runId=" + first._id + "').then(r=>r.text()).then(text=>!text.includes('PRIVATE SCENARIO'))"));
    await player.evaluate("document.querySelectorAll('.bubv2-discovery-mission input[type=checkbox]').forEach(node=>node.click())");
    await click(player, "Acknowledge discovery mission");
    await until(() => player.evaluate("document.body.innerText.includes('Mission acknowledged')"), "Mission acknowledgement was not saved.");
    await click(player, "Start independent discovery");
    await until(() => player.evaluate("!!document.querySelector('.bubv2-pinned-scenario')"), "Discovery did not start.");
    const pinned = await db.BubV2DiscoveryAttempt.findOne({ userId: "g0" }).lean();
    check("Start pins one Nature scenario and a full 90-minute deadline", pinned.genreId === "genre-2" && pinned.scenario.id.startsWith("genre-2-") && +pinned.deadline - +pinned.startedAt === 90 * 60000);
    await player.evaluate("document.querySelector('.bubv2-pinned-scenario').scrollIntoView()");
    await player.screenshot(resolve(output, "player-discovery-mobile.png"));
    await field(player, "Discovery conversation link", "https://chatgpt.com/share/fictional-browser-evidence");
    await field(player, "Discovery individual findings", "Independent browser findings, with checked evidence and uncertainty.");
    await click(player, "Save discovery draft");
    await until(() => player.evaluate("document.body.innerText.includes('Saved draft revision 1')"), "Discovery draft save failed.");
    await player.navigate(origin + "/bub-v2/day1");
    await until(() => player.evaluate("Object.keys(document.querySelector('.bubv2-session,.bubv2-welcome')||{}).some(key=>key.startsWith('__reactProps'))"), "Discovery reload did not hydrate.");
    await player.evaluate("document.querySelector('.bubv2-session')?.click()");
    await until(() => player.evaluate("document.querySelector('[aria-label=\"Discovery individual findings\"]')?.value.includes('Independent browser findings')"), "Reload lost discovery evidence.");
    const resumed = await db.BubV2DiscoveryAttempt.findOne({ userId: "g0" }).lean();
    check("Reload resumes the same prompt, deadline and saved draft", resumed.scenario.id === pinned.scenario.id && +resumed.deadline === +pinned.deadline && resumed.draftVersion === 1);
    await field(player, "Discovery individual findings", "Unsaved local work that must survive a conflicting save.");
    const remoteSave = await player.evaluate("fetch('/api/v2/bub/day1',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'discovery-save',runId:'" + first._id + "',contentVersion:1,requestId:'browser-other-tab',draftVersion:1,data:{conversationUrl:'https://chatgpt.com/share/fictional-browser-evidence',findings:'A newer saved discovery draft from the other tab.'}})}).then(r=>r.ok)");
    check("A real second-tab draft save succeeds", remoteSave);
    await click(player, "Refresh");
    await until(() => player.evaluate("document.body.innerText.includes('Another tab saved a newer draft')"), "Stale draft conflict was not shown.");
    check("A conflict preserves unsaved local findings", await player.evaluate("document.querySelector('[aria-label=\"Discovery individual findings\"]').value.includes('Unsaved local work')"));
    await click(player, "Load saved discovery draft");
    await until(() => player.evaluate("document.querySelector('[aria-label=\"Discovery individual findings\"]').value.includes('newer saved discovery draft')"), "Explicit saved-draft recovery failed.");
    await field(player, "Discovery individual findings", "Final independent findings submitted through the VOW UI.");
    await player.evaluate("document.querySelector('.bubv2-discovery-evidence input[type=checkbox]').click()");
    await click(player, "Submit discovery evidence");
    await until(() => player.evaluate("document.body.innerText.includes('Your original evidence is saved')"), "Discovery submission was not saved.");
    check("One immutable original submission is stored", await db.BubV2DiscoveryRevision.countDocuments({ userId: "g0", kind: "SUBMISSION" }) === 1);
    check("Submitted discovery remains usable at 390px", await player.evaluate("document.documentElement.scrollWidth<=innerWidth"));
    await player.evaluate("document.querySelector('.bubv2-discovery-evidence').scrollIntoView()");
    await player.screenshot(resolve(output, "player-discovery-submitted-mobile.png"));
    await mc.command("Page.bringToFront"); await click(mc, "Refresh");
    await until(() => mc.evaluate("!document.querySelector('.live-private-region').hidden"), "MC monitor did not refresh.");
    check("MC monitor receives status without private prompts or findings", await mc.evaluate("fetch('/api/v2/bub/day1?runId=" + first._id + "').then(r=>r.text()).then(text=>!text.includes('PRIVATE SCENARIO')&&!text.includes('Final independent findings'))"));
    await click(mc, "Record technical support for Gamer 01");
    await field(mc, "Discovery technical support note", "Synthetic network support only; no reasoning assistance was given.");
    await click(mc, "Save technical support");
    await until(() => mc.evaluate("document.querySelector('.bubv2-discovery-staff')?.textContent.includes('Synthetic network support')"), "Technical support was not saved.");
    await mc.evaluate("document.querySelector('.bubv2-discovery-staff').scrollIntoView()");
    await mc.screenshot(resolve(output, "mc-discovery-monitor.png"));
    await cc.command("Page.bringToFront"); await click(cc, "Refresh");
    await click(cc, "Review evidence for Gamer 01");
    await field(cc, "Usability review note", "Synthetic independent CC usability review; this is not a score.");
    await cc.evaluate("document.querySelector('.bubv2-discovery-review input[type=checkbox]').click()");
    await cc.evaluate("document.querySelector('.bubv2-discovery-review').scrollIntoView()");
    await cc.screenshot(resolve(output, "cc-discovery-review.png"));
    await click(cc, "Save usability review");
    await until(() => cc.evaluate("document.body.innerText.includes('Conversation usability review saved')"), "CC usability review did not persist.");
    check("Technical support and CC usability review persist separately", await db.BubV2DiscoveryEvent.countDocuments({ action: "discovery-support" }) === 1 && await db.BubV2DiscoveryReview.countDocuments({ verdict: "USABLE" }) === 1);
    await player.command("Page.bringToFront"); await click(player, "Refresh");
    await click(player,"Review saved discovery");
    await until(() => player.evaluate("document.body.innerText.includes('Conversation usability: Usable conversation')"), "Player usability status did not refresh.");
    check("Player sees usability status without private staff notes", await player.evaluate("fetch('/api/v2/bub/day1?runId=" + first._id + "').then(r=>r.text()).then(text=>!text.includes('independent CC usability')&&!text.includes('Synthetic network support'))"));
    check("Phase 3 does not spend energy or credits", await db.BubV2Ledger.countDocuments() === 30 && await db.BubV2Account.countDocuments({ asset: "ENERGY", balance: 5 }) === 25 && await db.BubV2Account.countDocuments({ asset: "QUESTION_CREDITS", balance: 500 }) === 5);
    await player.command("Emulation.setDeviceMetricsOverride", { width: 320, height: 740, mobile: true, deviceScaleFactor: 1 });
    check("Submitted discovery fits 320px without overflow", await player.evaluate("document.documentElement.scrollWidth<=innerWidth"));
  }
  if (phase4) {
    await cc.command("Page.bringToFront"); await click(cc, "Refresh");
    const content = v2ForestFixture();
    for (const [label, key] of [["Network research prompt", "networkPrompt"], ["Cache research prompt", "cachePrompt"], ["Connect the Dots prompt", "connectionPrompt"], ["Discussion and clarification guide", "discussionGuide"]]) await field(cc, label, content[key]);
    await staffPath(cc,"Content","Forest","Exploration cards");
    await click(cc, "Add optional exploration");
    await field(cc, "Exploration 1 title", "Browser curiosity"); await field(cc, "Exploration 1 text", content.fruits[0].text);
    await click(cc, "Save Forest draft");
    await until(() => cc.evaluate("document.body.innerText.includes('Forest content draft saved')"), "Forest content save failed.");
    await until(() => cc.evaluate("document.querySelector('.bubv2-forest-editor .bubv2-approval input[type=checkbox]')?.disabled===false"), "Forest approval confirmation is not ready.");
    await cc.evaluate("document.querySelector('.bubv2-forest-editor .bubv2-approval input[type=checkbox]').click()");
    await field(cc, "Forest approval note", "Reviewed independent prompts, separate discussion guide and optional exploration.");
    await click(cc, "Approve Forest pack");
    await until(() => cc.evaluate("document.body.innerText.includes('Forest pack approved. MC releases')"), "Forest approval failed.");
    check("CC configures and approves a separate Forest content pack through the UI", await db.BubV2ForestContent.countDocuments() === 1 && (await db.BubV2ForestPack.findOne().lean()).state === "APPROVED");
    await cc.evaluate("document.querySelector('.bubv2-forest-editor').scrollIntoView()"); await cc.screenshot(resolve(output, "cc-forest-content.png"));
    const group = await db.BubV2Group.findOne({ runId: first._id, members: "g0" }).lean();
    await mc.command("Page.bringToFront"); await click(mc, "Refresh");
    await click(mc, `Release Forest for ${group.name}`);
    await until(() => mc.evaluate("document.querySelector('.bubv2-forest-staff')?.textContent.includes('Forest released')"), "Forest group release failed.");
    check("MC discussion release waits for every original in its group", await mc.evaluate(`[...document.querySelectorAll('button')].find(node=>node.textContent.trim()===${JSON.stringify(`Release discussion for ${group.name}`)}).disabled`));
    await player.command("Page.bringToFront"); await click(player, "Refresh");
    await player.command("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, mobile: true, deviceScaleFactor: 1 });
    await click(player, "Open Network activity");
    await field(player, "Network original response", "My independent original Network explanation before discussion.");
    await click(player, "Save Network draft");
    await until(() => player.evaluate("document.querySelector('.bubv2-forest-response')?.textContent.includes('Draft version 1')"), "Network draft save failed.");
    await player.navigate(origin + "/bub-v2/day1");
    await until(() => player.evaluate("Object.keys(document.querySelector('.bubv2-session,.bubv2-welcome')||{}).some(key=>key.startsWith('__reactProps'))"), "Forest reload did not hydrate.");
    await player.evaluate("document.querySelector('.bubv2-session')?.click()");
    await playerGo(player,"Forest");
    await until(() => player.evaluate("document.querySelector('[aria-label=\"Network original response\"]')?.value.includes('independent original Network')"), "Reload lost the Forest response draft.");
    check("Network discovery and its saved draft survive a real reload", await db.BubV2ForestDiscovery.countDocuments({ userId: "g0", itemId: "NETWORK" }) === 1);
    await click(player, "Submit Network original");
    await until(async()=>Boolean((await db.BubV2ForestResponse.findOne({userId:"g0",activity:"NETWORK"}).lean())?.originalId), "Network original was not saved.");
    await click(player, "Open Cache activity"); await field(player, "Cache original response", "My independent original Cache explanation before discussion."); await click(player, "Submit Cache original");
    await until(async()=>Boolean((await db.BubV2ForestResponse.findOne({userId:"g0",activity:"CACHE"}).lean())?.originalId), "Cache original was not saved.");
    check("Unreleased connection and discussion remain absent from Player API data", await player.evaluate("fetch('/api/v2/bub/day1?runId=" + first._id + "').then(r=>r.text()).then(text=>!text.includes('PRIVATE CONNECTION')&&!text.includes('DISCUSSION SECRET'))"));
    await mc.command("Page.bringToFront"); await click(mc, "Refresh"); await click(mc, `Release connection for ${group.name}`);
    await player.command("Page.bringToFront"); await click(player, "Refresh");
    await field(player, "Connect the Dots original response", "My independent connection between Network and Cache before discussion."); await click(player, "Submit Connect the Dots original");
    await until(async()=>Boolean((await db.BubV2ForestResponse.findOne({userId:"g0",activity:"CONNECTION"}).lean())?.originalId), "Original connection was not saved.");
    const original = await db.BubV2ForestResponse.findOne({ userId: "g0", activity: "NETWORK" }).lean();
    // Other fictional group members use the real service to prepare the group release gate.
    for (const userId of group.members.filter(id => id !== "g0")) {
      const actor = await models.User.findById(userId).lean();
      for (const activity of ["NETWORK", "CACHE", "CONNECTION"]) await bubV2Action(actor, "forest-submit", { runId: first._id, contentVersion: 1, packVersion: 1, requestId: randomUUID(), activity, kind: "ORIGINAL", draftVersion: 0, text: `Synthetic independent ${activity} response from ${userId}.` });
    }
    await mc.command("Page.bringToFront"); await click(mc, "Refresh"); await click(mc, `Release discussion for ${group.name}`);
    await until(() => mc.evaluate("document.querySelector('.bubv2-forest-staff')?.textContent.includes('discussion released')"), "Group discussion release failed.");
    await mc.evaluate("document.querySelector('.bubv2-forest-staff').scrollIntoView()"); await mc.screenshot(resolve(output, "mc-forest-release.png"));
    await player.command("Page.bringToFront"); await click(player, "Refresh");
    await field(player, "Network supported response", "My supported Network revision after discussion; the original stays saved."); await click(player, "Submit Network revision");
    await until(() => player.evaluate("document.body.innerText.includes('Supported Network revision')"), "Supported revision was not saved.");
    const revised = await db.BubV2ForestResponse.findById(original._id).lean();
    check("Supported revision appends while preserving the original text and evidence ID", revised.originalId === original.originalId && revised.originalText === original.originalText && revised.latestRevisionText.includes('supported Network revision'));
    await click(player, "Explore Browser curiosity"); await click(player, "Explore Browser curiosity");
    await until(() => player.evaluate("document.body.innerText.includes('Synthetic optional exploration')"), "Optional exploration did not open.");
    check("Repeated optional exploration is one visit with no seed payout", await db.BubV2ForestDiscovery.countDocuments({ userId: "g0", itemId: { $regex: "^fruit-" } }) === 1 && await db.BubV2Ledger.countDocuments() === 30);
    await mc.command("Page.bringToFront"); await click(mc, "Refresh"); await click(mc, "Feedback on Gamer 01 Network");
    await field(mc, "Forest activity feedback", "Factual staff feedback linked to the supported evidence, separate from the original."); await click(mc, "Save activity feedback");
    await until(() => mc.evaluate("document.body.innerText.includes('Activity feedback saved separately')"), "Activity feedback did not persist.");
    await player.command("Page.bringToFront"); await click(player, "Refresh");
    await playerTarget(player,"Network supported response");
    await until(() => player.evaluate("document.body.innerText.includes('Factual staff feedback linked')"), "Player did not receive their own activity feedback.");
    check("Player feedback and both original/revised responses persist separately", await db.BubV2ForestEvidence.countDocuments({ userId: "g0", activity: "NETWORK", kind: { $in: ["ORIGINAL", "SUPPORTED", "FEEDBACK"] } }) === 3);
    await player.evaluate("document.querySelector('.vpa-concept').scrollIntoView()"); await player.screenshot(resolve(output, "player-forest-mobile.png"));
    check("Phase 4 response forms fit 390px", await player.evaluate("document.documentElement.scrollWidth<=innerWidth"));
    await player.command("Emulation.setDeviceMetricsOverride", { width: 320, height: 740, mobile: true, deviceScaleFactor: 1 });
    check("Phase 4 response forms fit 320px", await player.evaluate("document.documentElement.scrollWidth<=innerWidth"));
    await cc.command("Page.bringToFront"); await click(cc, "Refresh");
    await staffPath(cc,"Content","Forest","Network prompt");
    await until(() => cc.evaluate("document.querySelector('[aria-label=\"Network research prompt\"]')?.readOnly===true"), "Released Forest content did not freeze.");
    check("CC sees the released pack frozen in the UI", await cc.evaluate("![...document.querySelectorAll('button')].some(node=>node.textContent.trim()==='Save Forest draft')"));
    check("Phase 4 leaves V2 energy and group credits unchanged", await db.BubV2Account.countDocuments({ asset: "ENERGY", balance: 5 }) === 25 && await db.BubV2Account.countDocuments({ asset: "QUESTION_CREDITS", balance: 500 }) === 5);
    await player.command("Page.bringToFront");
  }
  if (phase5) await rehearseDailyFive({ cc, mc, player, pageAs, playerGo, click, field, until, db, first, check, output, origin });
  if (phase8) await rehearseFinalPhases({ cc, mc, player, pageAs, click, field, until, db, first, check, output, origin });
  if(process.argv.includes("--polish"))await auditV2PlayerPolish({page:player,click,until,check,output});
  await player.evaluate("window.dispatchEvent(new CustomEvent('codewild:session-ended',{detail:{kind:'platform'}}))");
  await until(() => player.evaluate("!document.body.innerText.includes('Your group credits')"), "Private accounts remained visible after session ended.");
  check("Logout clears private account content", true);
  check("Version 1 user records remain byte-for-byte unchanged", JSON.stringify(await models.User.find().sort({ _id: 1 }).lean()) === before);
  check("No client runtime errors", [cc, mc, player].every(page => page.errors.length === 0));
  await writeFile(resolve(output, "results.json"), JSON.stringify({ passed: checks.length, checks, runId: first._id, scope: phase8 ? "Local Phases 2/4/6/7 browser rehearsal, with disposable elapsed-class, completed-quiz and original-baseline fixtures. Separate 25-player service acceptance traverses every actual Day 1 command without stage fixtures. No real cohort or deployment." : phase5 ? "Local Phases 2/4/5 browser rehearsal with real MC device pairing and distinct companion browser. Elapsed worked-example time and an expired second-group draft use disposable clock fixtures; full timing and 25-player concurrency use database tests." : phase4 ? "Local authenticated Phase 4 Forest rehearsal; other fictional group members submit through the real backend service. Break boundaries and 25-player concurrency are covered by database tests." : phase3 ? "Local authenticated Phases 1-3 discovery rehearsal." : phase2 ? "Local authenticated Phase 2 content/induction rehearsal." : "Local authenticated Phase 1 UI/API rehearsal." }, null, 2));
  console.log(JSON.stringify({ passed: checks.length, output }, null, 2));
} catch (error) {
  await writeFile(resolve(output, "failure.json"), JSON.stringify({ message: error.message, checks, pages: await Promise.all(pages.map(async (page,index) => {
    await page.screenshot(resolve(output,`failure-${index}.png`)).catch(()=>{});
    return { errors: page.errors, state: await page.evaluate("({text:document.body.innerText,alerts:Array.from(document.querySelectorAll('[role=alert]')).map(e=>e.textContent)})").catch(()=>null) };
  })) }, null, 2));
  throw error;
} finally {
  if (browser) await browser.close();
  server?.kill();
  await writeFile(resolve(output, "server.log"), logs);
  if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  await replica.stop();
}
