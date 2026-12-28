import {resolve} from 'node:path';
import {keyboardAudit} from './check-bub-v2-polish.mjs';
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function key(page,key,code,virtual){for(const type of ['keyDown','keyUp'])await page.command('Input.dispatchKeyEvent',{type,key,code,windowsVirtualKeyCode:virtual,...(key==='Enter'&&type==='keyDown'?{text:'\r',unmodifiedText:'\r'}:{})});await pause(70);}

export async function auditWeekLobby({player,click,until,check,output,selected=false,db,runId}){
 await player.command('Page.bringToFront');await player.command('Emulation.setFocusEmulationEnabled',{enabled:true});
 await until(()=>player.evaluate("document.querySelector('.vff-week-open')&&!document.querySelector('.vff-mist.is-opening,.vff-mist.is-closing')"),'Week lobby did not settle');
 const balances=()=>db.BubV2Account.find({runId}).select('_id asset balance correctionDebt').sort({_id:1}).lean().then(JSON.stringify),before=await balances();
 await keyboardAudit(player,check,selected?'Selected Week lobby':'Unselected Week lobby');
 for(const [width,height] of [[1920,1080],[1440,900],[1280,720],[1024,600]]){
  await player.command('Emulation.setDeviceMetricsOverride',{width,height,mobile:false,deviceScaleFactor:1});await pause(140);
  check(`Week lobby fills ${width}×${height} without a form bar`,await player.evaluate("(()=>{const r=document.querySelector('.vpp-world').getBoundingClientRect();return r.x===0&&r.y===0&&r.width===innerWidth&&r.height===innerHeight&&getComputedStyle(document.querySelector('.vpp-world')).borderTopWidth==='0px'&&document.documentElement.scrollWidth<=innerWidth&&document.documentElement.scrollHeight<=innerHeight+1&&(!document.querySelector('.vpp-cockpit')||!document.querySelector('.vpp-cockpit').getClientRects().length);})()"));
  const layout=await player.evaluate("(()=>{const nodes=[...document.querySelectorAll('.vwl-profile-trigger,.vwl-counter,.vwl-destination,.vwl-lobby-footer button')].map(e=>({name:e.getAttribute('aria-label')||e.textContent.trim(),...Object.fromEntries(['left','top','right','bottom'].map(k=>[k,e.getBoundingClientRect()[k]]))}));return {nodes,fit:nodes.every(r=>r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight),hudSeparated:document.querySelector('.vwl-profile-trigger').getBoundingClientRect().right+8<=document.querySelector('.vwl-counters').getBoundingClientRect().left};})()");
  check(`Profile, counters and three day markers fit ${width}×${height}`,layout.fit&&layout.hudSeparated);
  await player.screenshot(resolve(output,`week-lobby-${selected?'selected':'unselected'}-${width}.png`));
 }
 await player.command('Emulation.setDeviceMetricsOverride',{width:1440,height:900,mobile:false,deviceScaleFactor:1});
 await until(()=>player.evaluate("[...document.querySelectorAll('.vwl-badge-art img')].every(i=>i.complete&&i.naturalWidth>0)"),'Game badge images failed');
 check('Energy, coin and trophy badges load as game art',await player.evaluate("document.querySelectorAll('.vwl-badge-art img').length===3"));
 if(!selected)check('Unselected lobby does not fabricate energy or group credits',await player.evaluate("document.querySelector('.vwl-counter-energy').disabled&&document.querySelector('.vwl-counter-energy').textContent.includes('Not loaded')&&document.querySelector('.vwl-counter-credits').textContent.includes('Not loaded')"));
 else check('Selected lobby shows real V2 energy and shared credits; trophies remain pending',await player.evaluate("document.querySelector('.vwl-counter-energy').textContent.includes('5 / 5')&&document.querySelectorAll('.vwl-energy-pips .is-filled').length===5&&document.querySelector('.vwl-counter-credits').textContent.includes('500')&&document.querySelector('.vwl-counter-trophies').textContent.includes('Pending')"));
 await player.evaluate("document.querySelector('.vwl-profile-trigger').focus()");await key(player,'Enter','Enter',13);
 await until(()=>player.evaluate("!!document.querySelector('.vpp-dialog[open] .vwl-profile-detail')"),'Gamer profile did not open');
 check('Gamer profile has clear team, settings and sign-out actions',await player.evaluate("(()=>{const d=document.querySelector('.vpp-dialog[open]');return ['Team details','Settings','Log out'].every(s=>d.textContent.includes(s));})()"));
 if(selected){await click(player,'Team details');check('Profile opens the current V2 team roster',await player.evaluate("document.querySelector('.vpp-dialog[open] .bubv2-group')?.textContent.includes('Group 1')"));await click(player,'Close dialog');await click(player,'Open gamer profile');}
 await click(player,'Settings');check('Profile settings keep reduced-motion controls',await player.evaluate("!!document.querySelector('.vpp-dialog[open] .vpp-motion-options')"));await key(player,'Escape','Escape',27);
 check('Closing profile/settings restores the floating profile trigger',await player.evaluate("document.activeElement===document.querySelector('.vwl-profile-trigger')"));
 if(selected){
  await player.evaluate("document.querySelector('.vwl-counter-credits').focus();document.querySelector('.vwl-counter-credits').click()");
  await until(()=>player.evaluate("!!document.querySelector('.vpp-dialog[open] .vpp-ledger')"),'Counter details did not open');
  check('Game counter opens existing V2 account rules and history',await player.evaluate("document.querySelector('.vpp-dialog[open]').textContent.includes('30-credit stake')&&document.querySelector('.vpp-dialog[open]').textContent.includes('500')"));await key(player,'Escape','Escape',27);
 }
 await click(player,'Day 2 locked');check('Locked day markers explain the lock without entering gameplay',await player.evaluate("document.querySelector('.vpp-world').dataset.scene==='week'&&document.querySelector('.vpp-dialog[open]').textContent.includes('Day 2')"));await click(player,'Close dialog');
 check('Lobby navigation and profile never change V2 account balances',before===await balances());
}
