import {resolve} from 'node:path';
import {randomUUID} from 'node:crypto';
import {bubV2Action} from '../lib/bub-v2-foundation.js';

export async function rehearseInbox({db,models,runId,player,mc,reviewer,click,field,until,check,output}){
 const fingerprint=async()=>JSON.stringify(await Promise.all([db.BubV2Account.find({runId}).sort({_id:1}).lean(),db.BubV2Ledger.find({runId}).sort({_id:1}).lean(),db.BubV2LearnerDay.find({runId}).sort({_id:1}).lean(),db.BubV2DiscoveryAttempt.find({runId}).sort({_id:1}).lean(),db.BubV2ForestResponse.find({runId}).sort({_id:1}).lean(),db.BubV2StageProgress.find({runId}).sort({_id:1}).lean(),db.BubV2DailyAttempt.find({runId}).sort({_id:1}).lean(),db.BubV2Eod.find({runId}).sort({_id:1}).lean()]));
 async function open(page){await until(()=>page.evaluate("!!document.querySelector('.v2-inbox-trigger')"),'Inbox launcher missing');await page.evaluate("document.querySelector('.v2-inbox-trigger').click()");await until(()=>page.evaluate("!!document.querySelector('.v2-inbox-dialog[open]')"),'Inbox did not open');}
 async function settled(page){await until(()=>page.evaluate("![...document.querySelectorAll('.v2-inbox-message')].some(button=>button.disabled)"),'Inbox read is still saving');}
 await player.command('Page.bringToFront');await click(player,'Refresh');
 check('Player unread mail stays on the inbox badge, with clean map and navigation and completion ticks intact',await player.evaluate('!!document.querySelector(".v2-inbox-count")&&!document.querySelector(".vfp-node .v2-unread-dot,.vpp-game-navigation .v2-unread-dot")&&document.querySelectorAll(".vfp-node.is-explored").length>=2'));
 let before=await fingerprint();await open(player);await field(player,'Search inbox','Discussion confirmed');
 await until(()=>player.evaluate("!!document.querySelector('.v2-inbox-message')"),'Discussion notification missing');await player.evaluate("document.querySelector('.v2-inbox-message').click()");await settled(player);
 check('Player receives a named MC approval message in a mail-style reader',await player.evaluate("document.querySelector('.v2-inbox-reader h3')?.textContent==='Discussion confirmed'&&document.querySelector('.v2-inbox-meta')?.textContent.includes('Maya')"));
 if(await player.evaluate("[...document.querySelectorAll('.v2-inbox-history button')].some(button=>button.textContent==='Mark these read')"))await click(player,'Mark these read');await settled(player);
 await click(player,'Close inbox');
 check('Reading a thread keeps remaining unread mail in the inbox without adding map dots',await player.evaluate('!!document.querySelector(".v2-inbox-count")&&!document.querySelector(".vfp-node .v2-unread-dot,.vpp-game-navigation .v2-unread-dot")'));
 await open(player);await field(player,'Search inbox','Discussion confirmed');await player.evaluate("document.querySelector('.v2-inbox-message').click()");await settled(player);await click(player,'Open related activity');
 await until(()=>player.evaluate("!!document.querySelector('.vfm-task-dialog[open]')&&!document.querySelector('.v2-inbox-dialog[open]')"),'Inbox did not navigate to the Discussion checkpoint');
 check('Player message opens the correct map activity with saved progress intact',await player.evaluate("document.querySelector('.vfm-task-dialog')?.textContent.includes('Campfire discussion')"));await click(player,'Return to forest map');
 await click(player,'Open Practice');await until(()=>player.evaluate("!!document.querySelector('.vfm-task-dialog[open]')"),'Practice did not open');await click(player,'Worked example 1');await click(player,'Return to forest map');
 await open(player);await field(player,'Search inbox','MC demonstration published');await until(()=>player.evaluate("!!document.querySelector('.v2-inbox-message')"),'Published demonstration mail missing');await player.evaluate("document.querySelector('.v2-inbox-message').click()");await settled(player);await click(player,'Open related activity');
 await until(()=>player.evaluate("!!document.querySelector('.vfm-task-dialog[open]')&&document.querySelector('.vpa-practice [aria-label=\"Worked examples\"] button[aria-pressed=true]')?.textContent==='Worked example 2'"),'Publication mail did not select the actual second example');
 check('Publication mail opens the exact worked example',true);await click(player,'Return to forest map');
 await open(player);
 await player.evaluate("window.__inboxFetch=window.fetch;window.__delayInbox=true;window.fetch=async(...args)=>{const response=await window.__inboxFetch(...args);if(window.__delayInbox&&String(args[0]).includes('view=inbox')){window.__delayInbox=false;window.__heldInbox=true;await new Promise(resolve=>window.__releaseInbox=resolve);}return response;};const button=document.querySelector('.vpp-topbar button[aria-label=\"Refresh\"]'),props=Object.keys(button).find(key=>key.startsWith('__reactProps'));void button[props].onClick();");
 await until(()=>player.evaluate("!!window.__heldInbox"),'Could not hold the older inbox refresh');
 await click(player,'Mark all read');await settled(player);await player.evaluate("window.__releaseInbox()");
 await until(()=>player.evaluate("!document.querySelector('.vpp-topbar button[aria-label=\"Refresh\"]').disabled"),'Older inbox refresh did not finish');
 check('An older background response cannot restore unread dots after marking mail read',await player.evaluate("!document.querySelector('.v2-inbox-count')"));
 await player.evaluate("window.fetch=window.__inboxFetch");await click(player,'Close inbox');await click(player,'Refresh');
 check('Inbox read state survives refresh while the Player map stays free of notification dots',await player.evaluate("!document.querySelector('.v2-inbox-count')&&!document.querySelector('.vfp-node .v2-unread-dot')"));
 check('Inbox reads and deep links preserve every player receipt and both balance ledgers',await fingerprint()===before);

 // A real pending request remains pending after MC reads its mail.
 const peer=await models.User.findById('g1').lean();await bubV2Action(peer,'daily-session-request',{runId,contentVersion:1,packVersion:1,requestId:randomUUID()},new Date(),{dailySessionToken:'b'.repeat(64)});
 const request=await db.BubV2DailySession.findOne({runId,userId:'g1',state:'REQUESTED'}).lean();before=await fingerprint();
 await mc.command('Page.bringToFront');await click(mc,'Refresh');
 check('MC sections and learners show unread update dots',await mc.evaluate("!!document.querySelector('[aria-label=\"Day 1 workspace sections\"] .v2-unread-dot')&&!!document.querySelector('.v2-inbox-count')"));
 await open(mc);await click(mc,'Needs action');await field(mc,'Search inbox','Browser answer access requested');await until(()=>mc.evaluate("!!document.querySelector('.v2-inbox-message')"),'Pending browser request missing from Needs action');await mc.evaluate("document.querySelector('.v2-inbox-message').click()");await settled(mc);await click(mc,'Mark all read');await settled(mc);
 check('Reading mail clears unread counts but keeps an outstanding MC action visible',await mc.evaluate("!!document.querySelector('.v2-inbox-message')&&!document.querySelector('.v2-inbox-count')")&&(await db.BubV2DailySession.findById(request._id).lean()).state==='REQUESTED');
 await mc.screenshot(resolve(output,'mc-inbox-needs-action.png'));await click(mc,'Open related activity');
 await until(()=>mc.evaluate("[...document.querySelectorAll('[aria-label=\"Learner details\"] button')].some(button=>button.getAttribute('aria-pressed')==='true'&&button.textContent==='Browser access')"),'MC inbox did not select Browser access');
 check('MC mail selects the correct learner and Browser access tab without approving access',await mc.evaluate("document.querySelector('.bubv2-roster-rows button[aria-pressed=true] strong')?.textContent==='Gamer 02'")&&(await db.BubV2DailySession.findById(request._id).lean()).state==='REQUESTED');
 check('MC inbox navigation leaves player work and finances untouched',await fingerprint()===before);

 await reviewer.command('Page.bringToFront');await click(reviewer,'Refresh');await open(reviewer);await field(reviewer,'Search inbox','Discovery submitted');await until(()=>reviewer.evaluate("!!document.querySelector('.v2-inbox-message')"),'CC completion activity missing');await reviewer.evaluate("document.querySelector('.v2-inbox-message').click()");await settled(reviewer);
 for(const width of [1440,1280,1024]){await reviewer.command('Emulation.setDeviceMetricsOverride',{width,height:900,mobile:false,deviceScaleFactor:1});check('Mail inbox fits PC width '+width+'px',await reviewer.evaluate("(()=>{const dialog=document.querySelector('.v2-inbox-dialog'),rect=dialog.getBoundingClientRect();return rect.left>=0&&rect.right<=innerWidth&&rect.bottom<=innerHeight&&dialog.scrollWidth<=dialog.clientWidth+1})()"));await reviewer.screenshot(resolve(output,'cc-inbox-'+width+'.png'));}
 await click(reviewer,'Open related activity');await until(()=>reviewer.evaluate("[...document.querySelectorAll('[aria-label=\"Evidence reviews\"] button')].some(button=>button.getAttribute('aria-pressed')==='true'&&button.textContent==='Conversation usability')"),'CC inbox did not open the review screen');
 check('CC message opens the matching evidence review',true);
}
