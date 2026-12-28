import {auditResearchGame,auditSupportingGame,auditGameDraftGuard,auditForestHandbook,auditTeamCamp} from './check-bub-v2-game-dialogs.mjs';
import {auditForestStaff,auditForestPlayer,auditForestResources} from "./check-bub-v2-forest-polish.mjs";
import {auditForestChapter} from "./check-bub-v2-forest-chapters.mjs";
import {auditWeekLobby} from "./check-bub-v2-week-lobby.mjs";
import {resolve} from 'node:path';
import {rehearseUntimedPlayer} from './check-bub-v2-untimed-browser.mjs';
import {randomUUID} from 'node:crypto';
import {bubV2Action} from '../lib/bub-v2-foundation.js';
import {v2DailyFixture} from '../tests/bub-v2-content-fixture.mjs';

export async function rehearseAdvanceReleases({cc,pageAs,db,models,first,click,field,until,check,output,origin,playerGo,rosterSwap}){
 const runId=first._id;
 const forestChapters=process.argv.includes("--forest-chapters");
 const forestPolish=process.argv.includes("--forest-polish");
 const audit=(kind,name)=>auditForestChapter({player,kind,name,until,check,output},kind,name);
 async function selectSession(page){await until(()=>page.evaluate("!!document.querySelector('.bubv2-session,.bubv2-session-context')&&Object.keys(document.querySelector('.bubv2-heading button')||{}).some(key=>key.startsWith('__reactProps'))"),'Session did not hydrate');await page.evaluate("document.querySelector('.bubv2-session')?.click()");await until(()=>page.evaluate("!!document.querySelector('.bubv2-session-context')"),'Session selection failed');}
 await cc.navigate(origin+'/bub-v2/day1');await selectSession(cc);
 await click(cc,'Content');await click(cc,'Forest');await click(cc,'Save Forest draft');
 await until(()=>cc.evaluate("!!document.querySelector('.bubv2-forest-editor input[type=checkbox]:not(:disabled)')"),'Forest save pending');
 await cc.evaluate("document.querySelector('.bubv2-forest-editor input[type=checkbox]').click()");await field(cc,'Forest approval note','Approve the default research prompts and discussion guide for this disposable class.');await click(cc,'Approve Forest pack');
 await click(cc,'Daily Five');const content=v2DailyFixture();
 for(const [index,row]of content.examples.entries()){
  await click(cc,`Worked example ${index+1}`);for(const key of ['title','prompt','walkthrough'])await field(cc,`Worked example ${index+1} ${key}`,row[key]);
 }
 for(const [index,row]of content.questions.entries()){
  await click(cc,`Question ${index+1}`);await field(cc,`Daily Five question ${index+1} prompt`,row.prompt);await field(cc,`Daily Five question ${index+1} answer equivalents`,row.acceptedAnswers.join('\n'));
 }
 await click(cc,'Save Daily Five draft');await until(()=>cc.evaluate("!!document.querySelector('.bubv2-daily-editor input[type=checkbox]:not(:disabled)')"),'Daily draft pending');
 await cc.evaluate("document.querySelector('.bubv2-daily-editor input[type=checkbox]').click()");await field(cc,'Daily Five approval note','Review both fictional demonstrations and five private question keys.');await click(cc,'Approve Daily Five pack');
 await until(async()=>(await db.BubV2DailyPack.findOne({runId}).lean()).state==='APPROVED','Daily approval missing');
 check('CC approves all required packs before advance releases',await db.BubV2ForestPack.countDocuments({runId,state:'APPROVED'})===1);
 if(forestPolish)await auditForestStaff({page:cc,role:"CC",check,until,output});
 const mc=await pageAs('mc');await selectSession(mc);await click(mc,'Releases');await until(()=>mc.evaluate("!!document.querySelector('.v2-advance-panel')"),'Advance panel missing');
 check('New session uses advance controls rather than disabled clock-gated release buttons',await mc.evaluate("!!document.querySelector('.v2-advance-panel')&&!Array.from(document.querySelectorAll('button')).some(b=>b.getClientRects().length&&b.textContent.trim()==='Open Day 1')"));
 await click(mc,'Forest stages');await click(mc,'Approved Forest briefing');
 check('MC can still open the approved Forest discussion guide',await mc.evaluate("document.querySelector('[role=dialog]').textContent.includes('Discussion guide:')"));
 await mc.command('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape'});await click(mc,'Examples and quiz');await click(mc,'Approved staff briefing');
 check('MC teaching briefing retains both demonstrations and private answer equivalents',await mc.evaluate("document.querySelector('[role=dialog]').textContent.includes('UNSCORED WALKTHROUGH 2')&&document.querySelector('[role=dialog]').textContent.includes('PRIVATE_APPROVED_KEY_5')"));
 await mc.command('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape'});await click(mc,'Induction and SOD');
 for(const width of [1440,768,390,320]){await mc.command('Emulation.setDeviceMetricsOverride',{width,height:900,mobile:width<600,deviceScaleFactor:1});check(`Advance controls fit ${width}px`,await mc.evaluate('document.documentElement.scrollWidth<=innerWidth'));await mc.screenshot(resolve(output,`advance-mc-${width}.png`));}
 await mc.command('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,mobile:false,deviceScaleFactor:1});
 if(forestPolish)await auditForestStaff({page:mc,role:"MC",check,until,output});
 await mc.evaluate("document.querySelector('.v2-advance-rows article[data-stage=DAY_OPEN] button').click()");
 await click(mc,'Confirm advance releases');await until(async()=>await db.BubV2AdvanceRelease.countDocuments({runId})===1,'Individual advance release failed');
 check('One individual release schedules the day without opening it early',(await db.BubV2Day.findOne({runId}).lean()).state==='APPROVED');
 await click(mc,'All my groups');await click(mc,'Release all approved tasks');
 check('Bulk confirmation names all assigned groups and the scheduled tasks',await mc.evaluate("document.querySelector('[role=dialog]').textContent.includes('Group 5')&&document.querySelector('[role=dialog]').textContent.includes('Daily Five')"));
 await mc.command('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape'});
 await until(()=>mc.evaluate("!document.querySelector('[role=dialog]')&&document.activeElement.textContent.includes('Release all approved tasks')"),'Bulk cancellation lost keyboard focus');
 check('Cancelling bulk confirmation schedules no additional task',await db.BubV2AdvanceRelease.countDocuments({runId})===1);
 await click(mc,'Release all approved tasks');await click(mc,'Confirm advance releases');
 await until(async()=>await db.BubV2AdvanceRelease.countDocuments({runId})===42,'All-group advance records missing');
 check('Bulk scheduling creates two session releases and eight releases for each of five groups',await db.BubV2AdvanceEvent.countDocuments({runId})===2);
 check('Successful scheduling shows a positive save notice',await mc.evaluate("document.body.innerText.includes('Approved tasks scheduled')"));
 await cc.command('Page.bringToFront');await click(cc,'Refresh');await click(cc,'Content');await click(cc,'Day 1 basics');
 await until(()=>cc.evaluate("document.querySelector('[aria-label=\"Class date\"]')?.readOnly"),'CC did not receive the frozen schedule');
 check('CC schedule is frozen after advance authorization',await cc.evaluate("document.querySelector('[aria-label=\"Class date\"]').readOnly"));
 if(process.argv.includes('--untimed-testing')){await rehearseUntimedPlayer({db,models,first,pageAs,click,field,playerGo,until,check,output,mc});return;}
 // A temporary second list entry exercises deferred session selection. It is
 // never played and is removed before the normal learning/account rehearsal.
 let entryRun,entryGroup;
 if(forestPolish){
  const original=await db.BubV2Run.findById(runId).lean(),group=await db.BubV2Group.findOne({runId,members:'g0'}).lean();
  entryRun=`entry-${randomUUID()}`;entryGroup=`entry-group-${randomUUID()}`;
  await db.BubV2Run.create({...original,_id:entryRun,key:entryRun,name:'Alternative session for entry navigation'});
  await db.BubV2Group.create({...group,_id:entryGroup,runId:entryRun});
 }
 const player=await pageAs('g0',1440,900);
 check('Player starts on the VOW title with one Play action',await player.evaluate("!!document.querySelector('.vfl-title-screen')&&document.querySelector('.vfl-title-screen h1').textContent.includes('VOW')&&document.querySelectorAll('.vfl-play-button').length===1&&!document.querySelector('.vpp-select-session')"));
 await player.screenshot(resolve(output,'forest-title-1440.png'));
 if(forestPolish)for(const [width,height] of [[1920,1080],[1024,600]]){
  await player.command('Emulation.setDeviceMetricsOverride',{width,height,mobile:false,deviceScaleFactor:1});
  check(`VOW title and Play fit ${width}×${height}`,await player.evaluate("(()=>{const r=document.querySelector('.vfl-play-button').getBoundingClientRect();return document.documentElement.scrollWidth<=innerWidth&&document.documentElement.scrollHeight<=innerHeight+1&&r.top>=0&&r.bottom<=innerHeight;})()"));
  await player.screenshot(resolve(output,`forest-title-${width}.png`));
 }
 await player.command('Emulation.setDeviceMetricsOverride',{width:1440,height:900,mobile:false,deviceScaleFactor:1});
 await click(player,'Play');
 await until(()=>player.evaluate("document.querySelector('.vpp-world').dataset.scene==='week'&&!document.querySelector('.vff-mist.is-opening,.vff-mist.is-closing')"),'Play did not open Week 1');
 check('Play opens Week 1 days without a second Week 1 selection',await player.evaluate("document.querySelectorAll('.vwl-destination').length===3&&!document.querySelector('.vfp-region-marker')&&!document.querySelector('.vfl-play-button')"));
 if(forestPolish)await auditWeekLobby({player,click,until,check,output,db,runId});
 await player.screenshot(resolve(output,'forest-week-1440.png'));await click(player,'Open Day 1');
 if(forestPolish){
  await until(()=>player.evaluate("!!document.querySelector('.vpp-dialog[open] .vpp-session')"),'Day 1 session chooser missing');
  check('Multiple sessions are offered only after opening Day 1',await player.evaluate("document.querySelector('.vpp-world').dataset.scene==='week'&&document.querySelectorAll('.vpp-dialog[open] .vpp-session').length===2&&!document.querySelector('.vpp-select-session')"));
  await click(player,first.name);
  await db.BubV2Group.deleteOne({_id:entryGroup});await db.BubV2Run.deleteOne({_id:entryRun});
 }
 await until(()=>player.evaluate("document.querySelector('.vpp-world').dataset.scene==='day'&&!document.querySelector('.vpp-cloud-curtain.is-opening,.vpp-cloud-curtain.is-closing,.vff-mist.is-opening,.vff-mist.is-closing')"),'Player day missing');
 check('Choosing a Day 1 session opens its map without repeating Play or Week 1',await player.evaluate("!!document.querySelector('.vfp-terrain')&&!document.querySelector('.vfl-title-screen')"));
 if(forestPolish){await click(player,'Back to Week 1');await auditWeekLobby({player,click,until,check,output,db,runId,selected:true});await click(player,'Open Day 1');}
 check('Scheduled forest map has one visible keyboard skip target',await player.evaluate("document.querySelectorAll('#vpp-content').length===1&&document.querySelector('#vpp-content').getClientRects().length>0&&!!document.querySelector('.vff')"));
 if(process.argv.includes('--team-camp'))await auditTeamCamp({player,click,check,until,output});
 await playerGo(player,'Check-in');
 check('Player sees the future opening and cannot check in early',await player.evaluate("document.querySelector('.v2-player-stage-time').textContent.includes('Scheduled')&&Array.from(document.querySelectorAll('button')).find(b=>b.textContent.includes('Check in to Day 1')).disabled"));
 await player.screenshot(resolve(output,'advance-player-waiting.png'));
 const accountState=async()=>JSON.stringify(await db.BubV2Account.find({runId}).select('_id asset balance correctionDebt policy').sort({_id:1}).lean()),before=await accountState();
 let saved=await db.BubV2ContentRevision.findOne({runId,contentVersion:1}).lean();
 let classStart=Date.parse(`${saved.content.schedule.date}T${saved.content.schedule.startTime}:00Z`);
 // Disposable elapsed-class fixtures only. No production endpoint accepts a
 // client clock. Shift scoped V2 dates together, preserving every duration.
 async function minute(value){
  const next=Math.floor((Date.now()-value*60000)/60000)*60000,delta=next-classStart;
  const shift=value=>value instanceof Date?new Date(+value+delta):typeof value==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(value)?new Date(Date.parse(value)+delta).toISOString():Array.isArray(value)?value.map(shift):value&&typeof value==='object'?Object.fromEntries(Object.entries(value).map(([key,item])=>[key,shift(item)])):value;
  for(const model of Object.values(db))if(model.schema.path('runId'))for(const row of await model.find({runId}).lean()){const {_id,...body}=shift(row);await model.updateOne({_id},{$set:body});}
  const date=new Date(next).toISOString();await db.BubV2ContentRevision.updateOne({runId,contentVersion:1},{$set:{'content.schedule.date':date.slice(0,10),'content.schedule.startTime':date.slice(11,16)}});classStart=next;
  await player.command('Page.bringToFront');await click(player,'Refresh');
  await until(()=>player.evaluate("document.querySelector('[aria-label=\"Refresh\"]')?.disabled===false"),'Player clock refresh is still pending');
 }
 async function mapSaved(label){await until(()=>player.evaluate("!document.querySelector('.vfm-task-dialog[open]')&&!document.querySelector('.bubv2-heading button')?.disabled"),label+" did not return to the map");check(label+" returns to the map only after a confirmed receipt",true);}
 const api=()=>player.evaluate(`fetch('/api/v2/bub/day1?runId=${runId}').then(r=>r.json())`);
 await minute(1);await click(player,'Check in to Day 1');await mapSaved('Check-in');await click(player,'Open handbook');
 if(process.argv.includes('--gamer-code')){await until(()=>player.evaluate("document.querySelectorAll('.vpb-journal-page .bubv2-gamer-code li').length===8"),'Approved handbook rules did not finish loading');await auditForestHandbook({player,check,output});}
 await click(player,'BUB Day 1');
 await player.evaluate("Array.from(document.querySelectorAll('.bubv2-player-induction input[type=checkbox]')).find(e=>e.getClientRects().length&&!e.disabled).click()");await click(player,'Yes, I understand');await mapSaved('Handbook acknowledgement');
 await minute(34);check('Advance SOD remains hidden before minute 35',!(await api()).day.sod);
 await minute(36);await click(player,'Read SOD');await click(player,'Acknowledge SOD');await mapSaved('SOD acknowledgement');
 await until(async()=>await db.BubV2LearnerDay.countDocuments({runId,userId:'g0',sodAckAt:{$exists:true}})===1,'Scheduled SOD acknowledgement is still saving');
 check('Scheduled SOD opens without another MC click',await db.BubV2LearnerDay.countDocuments({runId,userId:'g0',sodAckAt:{$exists:true}})===1);
 await minute(46);await playerGo(player,'Your route');
 await until(()=>player.evaluate("document.querySelectorAll('[aria-label=\"Seven research genre choices\"] button').length===7"),'Seven offers missing');
 if(process.argv.includes("--game-dialogs")){await auditSupportingGame({player,click,playerGo,check,output});await auditResearchGame({player,check,until,output,db,runId});}
 await player.evaluate("document.querySelector('[aria-label=\"Seven research genre choices\"] button').click()");await click(player,'Lock selected genre');
 await until(()=>player.evaluate("!!document.querySelector('.bubv2-predefined-questions button')"),'Question choices missing');if(process.argv.includes('--game-dialogs'))await auditResearchGame({player,check,until,output,db,runId,questions:true});await player.evaluate("(document.querySelector('[data-confirm-question]')||document.querySelector('.bubv2-predefined-questions button')).click()");await mapSaved("Question confirmation");await playerGo(player,"Mission");
 await until(()=>player.evaluate("document.querySelectorAll('.vpb-mission input[type=checkbox]').length===2&&Array.from(document.querySelectorAll('.vpb-mission input[type=checkbox]')).every(e=>!e.disabled)"),'Mission acknowledgement did not finish loading');
 await player.evaluate("document.querySelectorAll('.vpb-mission input[type=checkbox]').forEach(e=>e.click())");await click(player,'Acknowledge discovery mission');await click(player,'Start independent discovery');await mapSaved('Explicit discovery start');await playerGo(player,'Discovery');
 await field(player,'Discovery conversation link','https://chatgpt.com/share/6b21e8c1-0d80-83ec-b1f4-12530a931e94');await field(player,'Discovery individual findings','Independent research findings, checked evidence and an uncertainty.');await click(player,'Save discovery draft');
 await until(()=>player.evaluate("document.body.innerText.includes('Saved draft revision 1')&&!document.querySelector('.vpp-activity-footer').textContent.includes('Unsaved work')"),'Discovery draft receipt is still pending');
 if(forestPolish){await field(player,"Discovery individual findings","Independent research findings retained across offline verification and forest navigation.");await auditForestPlayer({player,click,until,check,output,db,runId});if(process.argv.includes("--game-dialogs"))await auditGameDraftGuard({player,click,playerGo,check,until,output});await click(player,"Save discovery draft");await until(()=>player.evaluate("document.body.innerText.includes('Saved draft revision 2')"),"Recovered draft did not save");}
 const deadline=(await db.BubV2DiscoveryAttempt.findOne({runId,userId:'g0'}).lean()).deadline;
 await player.navigate(origin+'/bub-v2/day1');await playerGo(player,'Discovery');
 check('Refresh keeps the saved discovery evidence and its original deadline',+(await db.BubV2DiscoveryAttempt.findOne({runId,userId:'g0'}).lean()).deadline===+deadline&&await player.evaluate("document.querySelector('[aria-label=\"Discovery individual findings\"]').value.includes('Independent research')"));
 await minute(134);await player.evaluate("document.querySelector('.bubv2-discovery-evidence input[type=checkbox]').click()");await click(player,'Submit discovery evidence');await mapSaved('Discovery submission');
 await minute(144);check('Forest stays hidden through the protected break',!(await api()).forest.content);
 if(forestChapters){await playerGo(player,"Break");await audit("break","Rest clearing");}
 await minute(146);await playerGo(player,'Forest');await click(player,'Open Network activity');await field(player,'Network original response','Independent Network explanation with my own researched example.');if(forestChapters){await audit('forest','Knowledge grove');check('Forest scene resize preserves the independent response',await player.evaluate("document.querySelector('[aria-label=\"Network original response\"]').value.includes('Independent Network explanation')"));}await click(player,'Submit Network original');await mapSaved('Network original');
 await click(player,'Open Cache activity');await field(player,'Cache original response','Independent Cache explanation with my own researched example.');await click(player,'Submit Cache original');await mapSaved('Cache original');
 await minute(166);await playerGo(player,'Forest');await click(player,'Connect the Dots');await field(player,'Connect the Dots original response','A researched connection between Network and Cache with my own example.');await click(player,'Submit Connect the Dots original');await mapSaved('Connection original');
 const group=await db.BubV2Group.findOne({runId,members:'g0'}).lean();
 await minute(171);check('Missing peer originals block discussion despite advance release',!(await api()).forest.content.discussionGuide);
 if(forestChapters){await click(player,"Forest map");await click(player,"Open Discussion, locked");check("Campfire marker explains its lock without revealing the guide",await player.evaluate("document.querySelector('.vpp-dialog[open]').textContent.includes('every group member')"));await click(player,"Close dialog");await click(player,"Open Forest");}
 for(const userId of group.members.filter(id=>id!=='g0'))for(const activity of ['NETWORK','CACHE','CONNECTION'])await bubV2Action(await models.User.findById(userId).lean(),'forest-submit',{runId,contentVersion:1,packVersion:1,requestId:randomUUID(),activity,kind:'ORIGINAL',draftVersion:0,text:`Own ${activity} research from ${userId}, with evidence and uncertainty.`});
 await click(player,'Refresh');check('Discussion opens after the last required original, without another MC release',Boolean((await api()).forest.content.discussionGuide));
 if(forestChapters){await click(player,"Forest map");await click(player,"Open Discussion");await audit("discussion","Campfire");check("Campfire shows only real saved originals",await player.evaluate("document.querySelectorAll('.vfc-original-checks li[data-saved=true]').length===3&&document.querySelector('.vpp-activity h1').textContent==='Campfire discussion'&&!document.querySelector('.vpp-status').textContent.includes('Saved')"));}
 await minute(186);await playerGo(player,'Practice');check('Only worked example one opens at its time',(await api()).daily.examples.length===1);
 if(forestChapters)await audit("practice","Guide clearing");
 await minute(196);await click(player,'Worked example 2');check('Worked example two retains its separate ten-minute window',(await api()).daily.examples.length===2);
 await minute(206);await playerGo(player,'Daily Five');await click(player,'Request main-game answer access');
 await until(async()=>await db.BubV2DailySession.countDocuments({runId,userId:'g0',state:'REQUESTED'})===1,'Main-game browser request is still saving');
 await until(()=>player.evaluate("document.querySelector('.vpf-device-pass').textContent.includes('Browser code:')"),'Saved browser code has not reached the Player screen');
 await mc.command('Page.bringToFront');await click(mc,'Refresh');const pending=await db.BubV2DailySession.findOne({runId,userId:'g0',state:'REQUESTED'}).lean();await click(mc,`Enable main game for Gamer 01 ${pending.code}`);await field(mc,'Daily Five staff note','Match the displayed browser code to this learner PC.');await click(mc,'Save Daily Five staff action');
 await until(async()=>await db.BubV2DailySession.countDocuments({runId,userId:'g0',state:'APPROVED'})===1,'MC browser approval is still saving');
 await player.command('Page.bringToFront');await click(player,'Refresh');await click(player,'Start Daily Five answers');
 for(let i=1;i<=5;i++){await click(player,`Question ${i}`);await field(player,`Daily Five answer ${i}`,`My own answer for question ${i}.`);}
 if(forestChapters){await audit("daily","Challenge clearing");check("Question-scene navigation preserves all five unsaved answers",await player.evaluate("Array.from(document.querySelectorAll('.bubv2-daily-answers textarea')).length===5&&Array.from(document.querySelectorAll('.bubv2-daily-answers textarea')).every(e=>e.value.includes('My own answer'))"));}
 await click(player,'Review & submit');await player.evaluate("document.querySelector('.bubv2-daily-answers input[type=checkbox]').click()");await click(player,'Submit Daily Five');await mapSaved('Daily Five submission');
 await until(async()=>await db.BubV2DailyAttempt.countDocuments({runId,userId:'g0',submittedAt:{$exists:true}})===1,'Daily Five submission is still saving');
 check('Approved PC submits once to the scheduled group quiz window',await db.BubV2DailyAttempt.countDocuments({runId,userId:'g0',submittedAt:{$exists:true}})===1);
 const companion=await pageAs('g0',1440,900);await playerGo(companion,'Daily Five');
 check('Another PC stays a read-only companion and receives no saved quiz answers',await companion.evaluate(`fetch('/api/v2/bub/day1?runId=${runId}').then(r=>r.json()).then(d=>!d.daily.mainGame&&d.daily.attempts.every(row=>!row.answers))`)&&await companion.evaluate("document.querySelector('.vpf-device-pass').textContent.includes('Read-only companion')"));
 await minute(221);check('Question Quest opens automatically after the quiz deadline',(await api()).quest.canCompete);
 await minute(231);await playerGo(player,'EOD');await click(player,'Partial progress');await field(player,'What I learned','I learned the mechanisms and checked my own research evidence.');await field(player,'What remains uncertain','I still need practice with some edge cases.');await field(player,'My next step','Review the uncertainty and test another independent example.');
 await player.evaluate("document.querySelector('.bubv2-eod-form input[type=checkbox]').click()");await click(player,'Submit truthful EOD');await mapSaved('EOD submission');
 await until(async()=>await db.BubV2Eod.countDocuments({runId,userId:'g0',submittedAt:{$exists:true}})===1,'EOD submission is still saving');
 if(forestChapters){await playerGo(player,"EOD");await audit("eod","Base camp");await click(player,"Day summary");check("Base camp summary preserves actual submitted evidence",await player.evaluate("document.querySelector('.vpa-summary').textContent.includes('Original answers submitted')&&document.querySelector('.vpa-summary').textContent.includes('Reflection submitted')"));await click(player,"Rewards");check("Scene completion does not manufacture seed or trophy rewards",await player.evaluate("document.querySelectorAll('.vpa-rewards .is-pending').length===2")&&await db.BubV2Account.countDocuments({runId,asset:{$in:['SEEDS','TROPHIES']}})===0);await click(player,"Help & Question Quest");await audit("help","Ranger station");await click(player,"Close dialog");}
 check('EOD opens on schedule and preserves the truthful receipt',await db.BubV2Eod.countDocuments({runId,userId:'g0',submittedAt:{$exists:true}})===1);
 const receipts=async()=>JSON.stringify([await db.BubV2LearnerDay.findOne({runId,userId:'g0'}).lean(),await db.BubV2DiscoveryAttempt.findOne({runId,userId:'g0'}).lean(),await db.BubV2DailyAttempt.findOne({runId,userId:'g0'}).lean(),await db.BubV2Eod.findOne({runId,userId:'g0'}).lean()]);
 const receiptBefore=await receipts();
 await cc.command('Page.bringToFront');await click(cc,'Refresh');await click(cc,'Manage teams and MCs');await rosterSwap(cc,'Group 1','Group 2','Gamer 01','Gamer 06');await click(cc,'Review changes');await field(cc,'Roster change note','Swap two active learners while retaining their work, deadlines and accounts.');await click(cc,'Save session changes');
 await until(()=>cc.evaluate("!document.querySelector('.bubv2-roster-editor')"),'Roster save is still pending');
 await player.command('Page.bringToFront');await click(player,'Refresh');await click(player,'Meet your group');
 await until(()=>player.evaluate("document.querySelector('.vpp-dialog[open]')?.textContent.includes('Group 2')"),'Moved Player group did not update');await click(player,'Close dialog');
 check('Team change retains submitted work, acknowledgements and both deadlines',await receipts()===receiptBefore&&await accountState()===before);
 await cc.command('Page.bringToFront');await click(cc,'Manage teams and MCs');await rosterSwap(cc,'Group 2','Group 1','Gamer 01','Gamer 06');await click(cc,'Review changes');await field(cc,'Roster change note','Restore the disposable roster while retaining all saved Player receipts.');await click(cc,'Save session changes');
 await until(()=>cc.evaluate("!document.querySelector('.bubv2-roster-editor')"),'Roster restore is still saving');
 await player.command('Page.bringToFront');await click(player,'Refresh');
 for(const [width,height]of [[1440,900],[1280,720],[1024,600]]){await player.command('Emulation.setDeviceMetricsOverride',{width,height,mobile:false,deviceScaleFactor:1});check(`Timed Player activity fits PC ${width}×${height}`,await player.evaluate('document.documentElement.scrollWidth<=innerWidth&&document.documentElement.scrollHeight<=innerHeight+1'));await player.screenshot(resolve(output,`advance-player-eod-${width}.png`));}
 check('Scheduling and gameplay preserve V2 energy and group credits',await accountState()===before);
 if(forestPolish)await auditForestResources({player,check,output});
 const phone=await pageAs('g0',390,844);await phone.command('Network.setUserAgentOverride',{userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1',platform:'iPhone'});await phone.navigate(origin+'/bub-v2/day1');await until(()=>phone.evaluate("document.querySelector('.vpg-root')?.dataset.deviceState==='mobile'"),'Phone was not blocked');check('Advance releases do not enable phone gameplay',await phone.evaluate("!document.querySelector('.vpp-live')"));
 await minute(241);await mc.command('Page.bringToFront');await click(mc,'Refresh');await click(mc,'Close day');await click(mc,`Close Day 1 for ${group.name}`);await field(mc,'Completion staff note','Close the disposable group while keeping pending reviews explicit.');await click(mc,'Save completion staff action');
 await until(async()=>await db.BubV2CompletionGroup.countDocuments({runId,groupId:group._id,closedAt:{$exists:true}})===1,'Group closure is still saving');
 check('MC can still close the group separately after class end',await db.BubV2CompletionGroup.countDocuments({runId,groupId:group._id,closedAt:{$exists:true}})===1);
 await player.command('Page.bringToFront');await click(player,'Refresh');await playerGo(player,'EOD');
 await until(()=>player.evaluate("[...document.querySelectorAll('.vfm-task-dialog[open] .v2-player-stage-time')].some(e=>e.getClientRects().length&&e.textContent.includes('Class ended'))"),'Visible EOD has not received the ended class');
 await click(player,'Day summary');
 check('Ended class keeps submitted EOD read-only',await player.evaluate("!document.querySelector('.vfm-task-dialog[open] button[type=submit]:enabled')&&document.querySelector('.vfm-task-dialog[open]').textContent.includes('Reflection submitted')"));
 await click(player,'Return to forest map');await click(player,'Back to Week 1');await click(player,'Day 2 locked');
 check('Ended Day 1 does not unlock Day 2',await player.evaluate("document.querySelector('.vpp-dialog[open]')?.textContent.includes('Day 2 and Day 3 remain locked')"));await click(player,'Close dialog');
 await player.evaluate("window.dispatchEvent(new CustomEvent('codewild:session-ended',{detail:{kind:'platform'}}))");await until(()=>player.evaluate("!document.body.innerText.includes('Your group credits')"),'Private account remained after logout');
 check('New-flow logout clears private account content',true);
}
