import {auditEodJournal} from './check-bub-v2-eod-browser.mjs';
import {rehearseInbox} from './check-bub-v2-inbox-browser.mjs';
import {writeFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {resolve} from 'node:path';
import {bubV2Action} from '../lib/bub-v2-foundation.js';
import {rehearseDemoWorkspace} from './check-bub-v2-demo-browser.mjs';

// Disposable fixture only. Production has no client endpoint to set this flag.
export async function rehearseUntimedPlayer({db,models,first,pageAs,click,field,playerGo,until,check,output,mc}){
 const runId=first._id;
 await db.BubV2Run.updateOne({_id:runId},{$set:{testingTime:{enabled:true,enabledAt:new Date(),expiresAt:new Date(Date.now()+3600000),enabledBy:'synthetic-operator',reason:'Disposable untimed browser rehearsal'}}});
 const accounts=JSON.stringify(await db.BubV2Account.find({runId}).sort({_id:1}).lean());
 const player=await pageAs('g0',1440,900);await click(player,'Play');await click(player,'Open Day 1');
 await until(()=>player.evaluate("!!document.querySelector('.vfp-terrain')"),'Untimed map did not open');
 check('Player sees a temporary testing notice before the scheduled class opening',await player.evaluate("document.querySelector('.v2-testing-time-banner')?.textContent.includes('no clock waits')"));
 await playerGo(player,'Check-in');await click(player,'Check in to Day 1');await click(player,'Open handbook');await click(player,'BUB Day 1');
 await player.evaluate("document.querySelector('.vpb-journal input[type=checkbox]').click()");await click(player,'Yes, I understand');await click(player,'Read SOD');await click(player,'Acknowledge SOD');
 await until(()=>player.evaluate("!document.querySelector('.vfm-task-dialog[open]')"),'SOD did not return to map');
 check('Check-in, handbook and SOD complete without the 35-minute wait',await db.BubV2LearnerDay.countDocuments({runId,userId:'g0',sodAckAt:{$exists:true}})===1);
 await playerGo(player,'Your route');await until(()=>player.evaluate("document.querySelectorAll('.vgr-genre').length===7"),'Genre choices missing');await player.evaluate("document.querySelector('.vgr-genre').click()");await click(player,'Lock selected genre');
 await until(()=>player.evaluate("!!document.querySelector('[data-confirm-question]')"),'Question controls missing');await player.evaluate("document.querySelector('[data-confirm-question]').click()");await playerGo(player,'Mission');
 await until(()=>player.evaluate("document.querySelectorAll('.vpb-mission input[type=checkbox]').length===2"),'Mission not loaded');await player.evaluate("document.querySelectorAll('.vpb-mission input[type=checkbox]').forEach(e=>e.click())");await click(player,'Acknowledge discovery mission');await click(player,'Start independent discovery');await playerGo(player,'Discovery');
 check('Discovery has no visible countdown and keeps its independent submission form',await player.evaluate("!Array.from(document.querySelectorAll('[role=timer]')).some(e=>e.getClientRects().length)&&!!document.querySelector('[aria-label=\"Discovery individual findings\"]')"));
 await field(player,'Discovery conversation link','https://chatgpt.com/share/6b21e8c1-0d80-83ec-b1f4-12530a931e94');await field(player,'Discovery individual findings','My own explanation with checked evidence and uncertainty.');await player.evaluate("document.querySelector('.bubv2-discovery-evidence input[type=checkbox]').click()");await click(player,'Submit discovery evidence');
 await playerGo(player,'Break');check('Testing break is explicitly skipped rather than pretending ten minutes elapsed',await player.evaluate("document.querySelector('.vpp-activity').textContent.includes('Break skipped for testing')"));await click(player,'Return to forest map');
 for(const [label,activity]of [['Network','NETWORK'],['Cache','CACHE'],['Connect the Dots','CONNECTION']]){await playerGo(player,'Forest');if(activity!=='NETWORK')await click(player,label);if(activity!=='CONNECTION')await click(player,`Open ${label} activity`);await field(player,`${label} original response`,'My independent research, explanation and example.');await click(player,`Submit ${label} original`);await until(()=>player.evaluate("!document.querySelector('.vfm-task-dialog[open]')"),'Forest original did not return to the map: '+activity);}
 const group=await db.BubV2Group.findOne({runId,members:'g0'}).lean();
 await until(()=>player.evaluate("!document.querySelector('.vfm-task-dialog[open]')"),'Third Forest original did not return to map');
 check('Three originals keep the explorer at Forest while Discussion, Practice and Daily Five are locked',await player.evaluate("['Open Discussion, locked','Open Practice, locked','Open Daily Five, locked'].every(label=>[...document.querySelectorAll('button')].some(b=>b.getAttribute('aria-label')===label))&&[...document.querySelectorAll('.vfm-controls button')].some(b=>b.textContent.trim()==='Review Forest')&&!!document.querySelector('.vfp-node.is-current[aria-label=\"Open Forest\"]')"));
 await player.screenshot(resolve(output,'forest-waiting-does-not-skip.png'));
 await playerGo(player,'Forest');check('Forest explains the group wait and hides exploration when no cards are configured',await player.evaluate("document.querySelector('.vpf-next-discussion').textContent.includes('every group member')&&!document.querySelector('[aria-label=\"Exploration\"]')&&!document.querySelector('.vpf-exploration-intro')"));await click(player,'Return to forest map');
 await click(player,'Open gamer profile');await click(player,'Request main-game answer access');
 await until(async()=>await db.BubV2DailySession.countDocuments({runId,userId:'g0',state:'REQUESTED'})===1,'Early browser setup did not save');
 const earlyBrowser=await db.BubV2DailySession.findOne({runId,userId:'g0'}).lean();await bubV2Action(await models.User.findById('mc').lean(),'daily-session-approve',{runId,contentVersion:1,packVersion:1,requestId:randomUUID(),sessionId:earlyBrowser._id,reason:'Prepare this fictional workstation before the quiz release.'});
 await click(player,'Refresh');await click(player,'Open gamer profile');await until(()=>player.evaluate("document.querySelector('.vpf-quiz-setup')?.textContent.includes('This browser is approved')"),'Approved early browser status did not update');
 check('Early browser approval leaves Daily Five locked and creates no quiz attempt',await player.evaluate("!!document.querySelector('.vfp-node[aria-label=\"Open Daily Five, locked\"]')")&&await db.BubV2DailyAttempt.countDocuments({runId,userId:'g0'})===0);await click(player,'Close dialog');
 for(const userId of group.members.filter(id=>id!=='g0'))for(const activity of ['NETWORK','CACHE','CONNECTION'])await bubV2Action(await models.User.findById(userId).lean(),'forest-submit',{runId,contentVersion:1,packVersion:1,requestId:randomUUID(),activity,kind:'ORIGINAL',draftVersion:0,text:'My own independent research and explanation.'});
 await click(player,'Refresh');await until(()=>player.evaluate("document.querySelector('.vfp-node.is-current')?.getAttribute('aria-label')==='Open Discussion'"),'All-group readiness skipped the Discussion checkpoint');
 check('Simultaneous later releases keep the explorer and Continue button at Discussion',await player.evaluate("document.querySelector('.vfm-continue')?.textContent.trim()==='Open Discussion'"));
 await rehearseDemoWorkspace({mc,player,db,runId,groupId:group._id,click,field,until,check,output});
 await click(player,'Refresh');
 check('Publishing both examples earns no Discussion or Practice ticks',await player.evaluate("['Discussion','Practice'].every(label=>!document.querySelector('.vfp-node[aria-label=\"Open '+label+'\"]')?.classList.contains('is-explored'))"));
 await click(player,'Open Discussion');
 check('Player sees that Discussion needs an observed contribution',await player.evaluate("document.querySelector('.vpf-discussion')?.textContent.includes('MC will confirm')"));
 await click(player,'Return to forest map');
 await mc.command('Page.bringToFront');await click(mc,'Learners');await click(mc,group.name);
 await mc.evaluate("[...document.querySelectorAll('.bubv2-roster-rows button')].find(button=>button.getClientRects().length&&button.querySelector('strong')?.textContent==='Gamer 01').click()");await click(mc,'Completion');
 await field(mc,'Discussion participation note','Gamer 01 shared a written comparison and answered a follow-up question.');
 for(const width of [1440,1280,1024]){
  await mc.command('Emulation.setDeviceMetricsOverride',{width,height:900,mobile:false,deviceScaleFactor:1});
  await mc.evaluate("document.querySelector('.v2-stage-review').scrollIntoView({block:'start',behavior:'instant'})");
  check('Completion cards and checkbox stay aligned at '+width+'px',await mc.evaluate("(()=>{const root=document.querySelector('.v2-stage-review'),input=root.querySelector('input[type=checkbox]'),label=input.closest('label'),text=label.querySelector('span'),box=input.getBoundingClientRect(),copy=text.getBoundingClientRect(),note=root.querySelector('textarea'),button=root.querySelector('.v2-stage-card-actions button');return Math.abs(box.width-20)<1&&Math.abs(box.height-20)<1&&Math.abs(copy.left-box.right-12)<2&&Math.abs(copy.top-box.top)<4&&label.getBoundingClientRect().height>=44&&Math.abs(label.getBoundingClientRect().left-note.getBoundingClientRect().left)<2&&button.getBoundingClientRect().width<280&&root.querySelectorAll(':scope>.v2-stage-card').length===2&&document.documentElement.scrollWidth<=innerWidth})()"));
  await mc.screenshot(resolve(output,'mc-completion-cards-'+width+'.png'));
 }
 await mc.command('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,mobile:false,deviceScaleFactor:1});
 await mc.evaluate("document.querySelector('.v2-stage-check input').focus()");
 check('Discussion checkbox has a visible keyboard focus outline',await mc.evaluate("parseFloat(getComputedStyle(document.activeElement).outlineWidth)>=3"));
 for(const type of ['keyDown','keyUp'])await mc.command('Input.dispatchKeyEvent',{type,key:' ',code:'Space',windowsVirtualKeyCode:32});
 check('Keyboard Space toggles the Discussion checkbox',await mc.evaluate("document.querySelector('.v2-stage-check input').checked"));await click(mc,'Confirm discussion participation');
 await until(async()=>await db.BubV2StageProgress.countDocuments({runId,userId:'g0',stage:'DISCUSSION'})===1,'MC discussion confirmation did not save');
 await player.command('Page.bringToFront');await click(player,'Refresh');
 await until(()=>player.evaluate("!!document.querySelector('.vfp-node.is-explored[aria-label=\"Open Discussion\"]')"),'Discussion tick did not update');
 check('MC confirmation creates the Discussion tick and recommends Practice',await player.evaluate("!!document.querySelector('.vfp-node.is-explored[aria-label=\"Open Discussion\"]')&&!!document.querySelector('.vfp-node.is-current[aria-label=\"Open Practice\"]')"));
 await playerGo(player,'Practice');
 await until(()=>player.evaluate("document.querySelector('.v2-shared-demo')?.textContent.includes('Shared demo understanding 1')"),'Player did not render example one shared demonstration');
 check('Player sees published Discovery work with the MC name and publication time',await player.evaluate("document.querySelector('.v2-shared-demo')?.textContent.includes('Shared demo understanding 1')&&document.querySelector('.v2-shared-demo')?.textContent.includes('Published demonstration')&&document.querySelector('.v2-demo-author')?.textContent.includes('Maya')&&!!document.querySelector('.v2-demo-author time[datetime]')"));
 await player.screenshot(resolve(output,'player-shared-demo.png'));
 await player.evaluate("window.__stageRequests=[];const originalFetch=window.fetch;window.fetch=async(...args)=>{let body;try{body=JSON.parse(args[1]?.body||'null')}catch{};const entry=body?.action==='practice-review-submit'?{body}:null;if(entry)window.__stageRequests.push(entry);const response=await originalFetch(...args);if(entry)entry.response=await response.clone().json();return response;}");
 await field(player,'Your takeaway for example 1','I learned to verify a Discovery finding against evidence and describe what remains uncertain.');await click(player,'Submit takeaway 1');
 await until(async()=>await db.BubV2StageProgress.countDocuments({runId,userId:'g0',stage:'PRACTICE_1'})===1,'First takeaway did not save');
 await until(()=>player.evaluate("document.querySelector('[aria-label=\"Worked example 1 takeaway\"]')?.textContent.includes('Takeaway submitted')"),'First takeaway UI did not settle');
 check('One takeaway leaves Practice incomplete and keeps its modal open',await player.evaluate("!!document.querySelector('.vfm-task-dialog[open]')&&!document.querySelector('.vfp-node[aria-label=\"Open Practice\"]')?.classList.contains('is-explored')"));
 await click(player,'Next worked example');
 await until(()=>player.evaluate("document.querySelector('.v2-shared-demo')?.textContent.includes('Shared demo understanding 2')"),'Player did not render example two shared demonstration');
 check('Player sees the completed Forest example with only the independent explanation',await player.evaluate("document.querySelector('.v2-shared-demo')?.textContent.includes('Shared demo understanding 2')&&document.querySelector('.v2-shared-demo')?.textContent.includes('Your independent explanation')&&!document.querySelector('.v2-shared-demo a')"));
 check('Both worked examples are readable without demonstration timers',await player.evaluate("document.querySelector('.vpf-demo-board')?.textContent.includes('Synthetic worked example 2')&&!Array.from(document.querySelectorAll('[role=timer]')).some(e=>e.getClientRects().length)"));
 await field(player,'Your takeaway for example 2','I learned to explain the Network and Cache connection in my own words using a checked example.');await click(player,'Submit takeaway 2');
 try{
  await until(async()=>await db.BubV2StageProgress.countDocuments({runId,userId:'g0',stage:'PRACTICE_2'})===1,'Second takeaway did not save');
  await until(()=>player.evaluate("!document.querySelector('.vfm-task-dialog[open]')&&!!document.querySelector('.vfp-node.is-explored[aria-label=\"Open Practice\"]')"),'Second takeaway did not close the modal and tick Practice');
 }catch(error){
  await writeFile(resolve(output,'stage-debug.json'),JSON.stringify({rows:await db.BubV2StageProgress.find({runId,userId:'g0'}).lean(),client:await player.evaluate("({requests:window.__stageRequests,buttons:[...document.querySelectorAll('.v2-practice-takeaway button')].map(button=>({label:button.textContent,disabled:button.disabled,inert:button.closest('[inert]')?.outerHTML.slice(0,200),hidden:!!button.closest('[hidden]')}))})")},null,2));throw error;
 }
 check('Two submitted takeaways complete Practice and return to the map',true);
 await click(player,'Refresh');
 check('Discussion and Practice ticks survive reload',await player.evaluate("['Discussion','Practice'].every(label=>document.querySelector('.vfp-node[aria-label=\"Open '+label+'\"]')?.classList.contains('is-explored'))"));
 await player.screenshot(resolve(output,'stage-completion-ticks.png'));
 await playerGo(player,'Daily Five');await click(player,'Start Daily Five answers');await field(player,'Daily Five answer 1','My own attempted answer');
 check('Approved Daily Five browser has editable answers and no timer',await player.evaluate("!document.querySelector('[aria-label=\"Daily Five answer 1\"]').readOnly&&!Array.from(document.querySelectorAll('[role=timer]')).some(e=>e.getClientRects().length)&&document.querySelector('.vpa-quiz-header').textContent.includes('no time limit')"));
 await player.screenshot(resolve(output,'untimed-daily.png'));await click(player,'Review & submit');await player.evaluate("document.querySelector('.bubv2-daily-answers input[type=checkbox]').click()");await click(player,'Submit Daily Five');
 await playerGo(player,'EOD');await auditEodJournal({player,click,check,output});await click(player,'Partial progress');await field(player,'What I learned','I checked my independent research.');await field(player,'What remains uncertain','I need more practice.');await field(player,'My next step','Review the uncertainty.');await player.evaluate("document.querySelector('.bubv2-eod-form input[type=checkbox]').click()");await click(player,'Submit truthful EOD');
 await until(async()=>await db.BubV2Eod.countDocuments({runId,userId:'g0',submittedAt:{$exists:true}})===1,'Untimed EOD was not saved');
 check('Full Player flow reaches a real EOD submission without clock fixtures',true);
 check('Untimed play preserves energy and shared credits',JSON.stringify(await db.BubV2Account.find({runId}).sort({_id:1}).lean())===accounts);
 await mc.command('Page.bringToFront');await click(mc,'Refresh');check('MC also sees the temporary testing notice',await mc.evaluate("document.body.textContent.includes('Temporary testing mode')"));
 const reviewer=await pageAs('cc',1440,900);await reviewer.evaluate("document.querySelector('.bubv2-session')?.click()");
 await until(()=>reviewer.evaluate("!!document.querySelector('.bubv2-session-context')"),'CC review session did not open');await click(reviewer,'Reviews');await field(reviewer,'Find learner','Gamer 01');
 await reviewer.evaluate("[...document.querySelectorAll('.bubv2-roster-rows button')].find(button=>button.getClientRects().length&&button.querySelector('strong')?.textContent==='Gamer 01').click()");await click(reviewer,'Stage completion');
 check('CC can review Discussion and both Practice takeaways without confirming on MC behalf',await reviewer.evaluate("(()=>{const panel=document.querySelector('[aria-label=\"Stage completion evidence\"]');return panel?.querySelector('[aria-label=\"Discussion completion\"] .v2-stage-badge')?.textContent==='Completed'&&panel.querySelector('[aria-label=\"Practice completion\"] .v2-stage-badge')?.textContent==='Completed'&&panel.textContent.includes('verify a Discovery finding')&&panel.textContent.includes('Network and Cache connection')&&![...panel.querySelectorAll('button')].some(button=>button.textContent.includes('Confirm discussion'))})()"));
 await reviewer.screenshot(resolve(output,'cc-stage-completion-review.png'));
 await rehearseInbox({db,models,runId,player,mc,reviewer,click,field,until,check,output});
}
