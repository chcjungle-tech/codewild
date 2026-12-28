import {resolve} from 'node:path';
import {writeFile} from 'node:fs/promises';
import {keyboardAudit,auditV2OfflineDraft} from './check-bub-v2-polish.mjs';
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function key(page,key,code,virtual,shift=false){for(const type of ['keyDown','keyUp'])await page.command('Input.dispatchKeyEvent',{type,key,code,windowsVirtualKeyCode:virtual,modifiers:shift?8:0,...(key==='Enter'&&type==='keyDown'?{text:'\r',unmodifiedText:'\r'}:{})});await pause(70);}
export async function auditForestMapPolish({player,click,until,check,output,db,runId}){
 await player.command('Page.bringToFront');await player.command('Emulation.setFocusEmulationEnabled',{enabled:true});
 await until(()=>player.evaluate("!!document.querySelector('.vfm-task-dialog[open] .bubv2-discovery-evidence')"),'Discovery task modal missing');
 await keyboardAudit(player,check,'Map research dialog');
 const accountState=async()=>JSON.stringify(await db.BubV2Account.find({runId}).select('_id asset balance correctionDebt').sort({_id:1}).lean()),beforeAccounts=await accountState(),before=await db.BubV2DiscoveryAttempt.findOne({runId,userId:'g0'}).lean();
 const draft=await player.evaluate("document.querySelector('[aria-label=\"Discovery individual findings\"]').value");
 await player.evaluate("void(window.__mapDraft=document.querySelector('[aria-label=\"Discovery individual findings\"]'))");
 for(let i=0;i<9;i++)await key(player,'Tab','Tab',9);await key(player,'Tab','Tab',9,true);
 check('Task modal traps forward and reverse keyboard navigation',await player.evaluate("!!document.activeElement.closest('.vfm-task-dialog[open]')"));
 await key(player,'Escape','Escape',27);
 await until(()=>player.evaluate("!document.querySelector('.vfm-task-dialog[open]')&&document.activeElement?.classList.contains('vfp-node')"),'Escape did not restore the map checkpoint');
 check('Escape closes the task without destroying its unsaved draft',await player.evaluate(`window.__mapDraft.isConnected&&window.__mapDraft.value===${JSON.stringify(draft)}`));
 check('The map keeps the running discovery timer visible',await player.evaluate("!!document.querySelector('.vfm-clock[aria-label=\"Discovery time remaining\"]')&&document.querySelector('.vfm-clock strong').textContent!=='90:00'"));
 await keyboardAudit(player,check,'Full-screen Day 1 map');
 check('The header shows one player profile instead of the VOW corner logo',await player.evaluate("document.querySelectorAll('.vwl-profile-trigger').length===1&&!!document.querySelector('.vpp-topbar>.vwl-profile-trigger')&&!document.querySelector('.vpp-topbar .vpp-brand')"));
 for(const [width,height] of [[1920,1080],[1920,900],[1536,864],[1440,900],[1366,768],[1280,800],[1280,720],[1280,1024],[1024,600],[1024,1366],[2560,1080],[3440,1440]]){
  await player.command('Emulation.setDeviceMetricsOverride',{width,height,mobile:false,deviceScaleFactor:1});await pause(150);
  const geometry=await player.evaluate("(()=>{const r=document.querySelector('.vfp-map-area').getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,vw:innerWidth,vh:innerHeight,sw:document.documentElement.scrollWidth,sh:document.documentElement.scrollHeight};})()");
  console.log('Map geometry',JSON.stringify(geometry));
  check(`Day 1 map fills ${width}×${height}`,geometry.x<=1&&geometry.y<=1&&geometry.x+geometry.width>=geometry.vw-1&&geometry.y+geometry.height>=geometry.vh-1&&geometry.sw<=geometry.vw&&geometry.sh<=geometry.vh+1);
  check(`Task centres stay anchored to the terrain image at ${width}×${height}`,await player.evaluate("(()=>{const r=document.querySelector('.vfp-terrain').getBoundingClientRect();return Math.abs(r.width/r.height-1.5)<.001&&[...document.querySelectorAll('.vfp-node')].every(e=>{const n=e.querySelector('span').getBoundingClientRect();return Math.abs(n.x+n.width/2-r.x-r.width*Number(e.dataset.terrainX)/100)<1&&Math.abs(n.y+n.height/2-r.y-r.height*Number(e.dataset.terrainY)/100)<1;});})()"));
  check(`All map checkpoints and compact controls fit ${width}×${height}`,await player.evaluate("[...document.querySelectorAll('.vfp-node,.vfm-map-footer button,.vfm-controls .vwl-counter,.vpp-topbar>.vwl-profile-trigger')].filter(e=>e.getClientRects().length).every(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight;})"));
  await player.screenshot(resolve(output,`map-full-${width}x${height}.png`));
 }
 await player.command('Emulation.setDeviceMetricsOverride',{width:1440,height:900,mobile:false,deviceScaleFactor:1});
 await click(player,'Journey settings');await click(player,'Reduced motion');await click(player,'Close dialog');
 await click(player,'Open Handbook');
 check('Reduced motion opens tasks without a walking delay',await player.evaluate("!!document.querySelector('.vfm-task-dialog[open]')&&!document.querySelector('.vfl-explorer-track.is-walking')"));await click(player,'Return to forest map');
 await click(player,'Journey settings');await click(player,'Full animation');await click(player,'Close dialog');
 await player.command('Performance.enable');const first=await player.command('Performance.getMetrics');
 await player.evaluate("document.querySelector('.vfp-node[aria-label=\"Open Discovery\"]').click()");await pause(90);
 check('Explorer walks over the map before the requested task opens',await player.evaluate("!!document.querySelector('.vfl-explorer-track.is-walking')&&!document.querySelector('.vfm-task-dialog[open]')"));
 await until(()=>player.evaluate("!!document.querySelector('.vfm-task-dialog[open]')&&!document.querySelector('.vfl-explorer-track.is-walking')"),'Walking did not finish at the task');
 const last=await player.command('Performance.getMetrics'),metric=(r,k)=>r.metrics.find(x=>x.name===k)?.value||0,profile={layoutCount:metric(last,'LayoutCount')-metric(first,'LayoutCount'),layoutSeconds:metric(last,'LayoutDuration')-metric(first,'LayoutDuration')};
 check('Map movement avoids continuous layout work',profile.layoutCount<35);
 check('Reopening restores the exact same discovery input and unsaved text',await player.evaluate(`window.__mapDraft===document.querySelector('[aria-label="Discovery individual findings"]')&&window.__mapDraft.value===${JSON.stringify(draft)}`));
 for(const [width,height] of [[1440,900],[1280,720],[1024,600]]){
  await player.command('Emulation.setDeviceMetricsOverride',{width,height,mobile:false,deviceScaleFactor:1});await pause(100);
  check(`Research modal fits ${width}×${height} above its map`,await player.evaluate("(()=>{const d=document.querySelector('.vfm-task-dialog[open]'),r=d.getBoundingClientRect(),s=d.querySelector('.vpp-activity-scroll');return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight&&s.clientHeight>100&&s.scrollHeight>s.clientHeight;})()"));await player.screenshot(resolve(output,`map-research-modal-${width}.png`));
 }
 await player.command('Emulation.setDeviceMetricsOverride',{width:1440,height:900,mobile:false,deviceScaleFactor:1});
 // Simulate a failed closing command at the transport boundary. No service or
 // database mutation is made; the draft must remain open and unchanged.
 let rejected=false;
 const remove=player.listen(event=>{if(event.method!=='Fetch.requestPaused')return;const {requestId,request}=event.params;let action;try{action=JSON.parse(request.postData||'{}').action;}catch{}
  if(!rejected&&action==='discovery-submit'){rejected=true;void player.command('Fetch.fulfillRequest',{requestId,responseCode:503,responseHeaders:[{name:'Content-Type',value:'application/json'}],body:Buffer.from(JSON.stringify({error:'Synthetic connection failure; draft retained.'})).toString('base64')});}
  else void player.command('Fetch.continueRequest',{requestId});
 });
 await player.command('Fetch.enable',{patterns:[{urlPattern:'*/api/v2/bub/day1*',requestStage:'Request'}]});
 try{
  await player.evaluate("(()=>{const c=document.querySelector('.bubv2-discovery-evidence input[type=checkbox]');if(!c.checked)c.click();})()");await click(player,'Submit discovery evidence');
  await until(()=>player.evaluate("document.querySelector('.vfm-task-dialog[open] .vfm-task-error')?.textContent.includes('Synthetic connection failure')"),'Failed submission did not stay in its task');
  check('Failed submission keeps its task open and the unsaved evidence intact',rejected&&await player.evaluate(`document.querySelector('[aria-label="Discovery individual findings"]').value===${JSON.stringify(draft)}`));
 }finally{await player.command('Fetch.disable');remove();}
 await player.evaluate("(()=>{const c=document.querySelector('.bubv2-discovery-evidence input[type=checkbox]');if(c.checked)c.click();})()");await click(player,'Refresh');
 await until(()=>player.evaluate("!document.querySelector('.vfm-task-error')"),'Read refresh did not clear the test error');
 await player.command('Emulation.setDeviceMetricsOverride',{width:800,height:900,mobile:false,deviceScaleFactor:1});
 await until(()=>player.evaluate("document.querySelector('.vpg-root').dataset.deviceState==='small-window'"),'Small-PC window was not blocked');
 await until(()=>player.evaluate("!document.querySelector('.vfm-task-dialog[open]')&&document.activeElement===document.querySelector('.vpg-screen h1')"),'PC gate did not dismiss its native task and receive focus');
 check('Small PC window blocks gameplay with its task draft retained',await player.evaluate("document.querySelector('.vpg-content').hidden&&window.__mapDraft.value.length>0"));
 await player.command('Emulation.setDeviceMetricsOverride',{width:1440,height:900,mobile:false,deviceScaleFactor:1});await until(()=>player.evaluate("document.querySelector('.vpg-root').dataset.deviceState==='ready'"),'PC did not resume');
 await until(()=>player.evaluate("!!document.querySelector('.vfm-task-dialog[open]')"),'PC recovery did not reopen the suspended task');
 check('PC recovery retains the same task draft',await player.evaluate(`window.__mapDraft.value===${JSON.stringify(draft)}`));
 await auditV2OfflineDraft({page:player,click,until,check,db,runId});await until(()=>player.evaluate("!!document.querySelector('.vfm-task-dialog[open]')"),'Task did not recover after offline verification');
 await player.command('Network.emulateNetworkConditions',{offline:false,latency:500,downloadThroughput:128*1024,uploadThroughput:64*1024});
 try{await click(player,'Refresh');await until(()=>player.evaluate("!document.querySelector('[aria-label=\"Refresh task\"]').disabled"),'Slow task refresh did not complete');check('Slow refresh preserves the open research task and unsaved draft',await player.evaluate(`!!document.querySelector('.vfm-task-dialog[open]')&&window.__mapDraft.value===${JSON.stringify(draft)}`));}
 finally{await player.command('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});}
 const after=await db.BubV2DiscoveryAttempt.findOne({runId,userId:'g0'}).lean();
 check('Map, dialog, failure and recovery checks preserve deadlines and all V2 accounts',+before.deadline===+after.deadline&&before.draftVersion===after.draftVersion&&beforeAccounts===await accountState());
 await player.evaluate("delete window.__mapDraft");await writeFile(resolve(output,'map-performance.json'),JSON.stringify({profile,scope:'Local Chromium layout sample, not a physical-device frame-rate guarantee.'},null,2));
}
