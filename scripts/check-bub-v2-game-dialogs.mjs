import {resolve} from 'node:path';
import {keyboardAudit} from './check-bub-v2-polish.mjs';

export async function auditTeamCamp({player,click,check,until,output}){
 await click(player,'Open gamer profile');await click(player,'Team details');
 await until(()=>player.evaluate("document.querySelectorAll('.vtc-roster>li').length===5"),'Team Camp members did not load');
 await keyboardAudit(player,check,'Team Camp');
 check('Team Camp shows five real energy values, one current-player badge and saved checkpoints',await player.evaluate("document.querySelectorAll('.vtc-roster>li').length===5&&document.querySelectorAll('.vtc-you').length===1&&document.querySelectorAll('.vtc-energy-segments i.is-filled').length===25&&document.querySelectorAll('.vtc-checkpoint').length===5&&!document.querySelector('.vtc').textContent.includes('Online')"));
 for(const [width,height]of [[1920,1080],[1440,900],[1280,720],[1024,600]]){
  await player.command('Emulation.setDeviceMetricsOverride',{width,height,mobile:false,deviceScaleFactor:1});
  check(`Team Camp fits ${width}x${height} with a reachable footer`,await player.evaluate("(()=>{const d=document.querySelector('.vfm-game-popup[open]'),r=d.getBoundingClientRect(),b=d.querySelector('.vtc-footer button').getBoundingClientRect(),list=d.querySelector('.vtc-roster');return r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth&&b.bottom<=r.bottom&&list.clientHeight>90&&d.scrollWidth<=d.clientWidth+1;})()"));
  await player.screenshot(resolve(output,`team-camp-${width}.png`));
 }
 await player.command('Emulation.setDeviceMetricsOverride',{width:1440,height:900,mobile:false,deviceScaleFactor:1});await click(player,'Back to map');
 check('Leaving Team Camp returns to the existing map',await player.evaluate("!document.querySelector('.vfm-game-popup[open]')&&!!document.querySelector('.vfp-terrain')"));
}

export async function auditForestHandbook({player,check,output}){
 await keyboardAudit(player,check,'Forest handbook');
 for(const [width,height] of [[1920,1080],[1440,900],[1280,720],[1024,600]]){
  await player.command('Emulation.setDeviceMetricsOverride',{width,height,mobile:false,deviceScaleFactor:1});
  check(`Forest handbook fits ${width}x${height} with compact readable rules`,await player.evaluate("(()=>{const d=document.querySelector('.vfm-game-frame[open]'),s=d.querySelector('.vpp-activity-scroll'),r=d.getBoundingClientRect(),list=d.querySelector('.bubv2-gamer-code ol');return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight&&s.scrollWidth<=s.clientWidth+1&&list.children.length===8&&getComputedStyle(list).whiteSpace==='normal'&&getComputedStyle(d.querySelector('.vpb-journal-page')).backgroundColor==='rgb(20, 47, 34)';})()"));
  check(`Handbook text contrast passes at ${width}x${height}`,await player.evaluate("(()=>{const lum=color=>{const rgb=color.match(/[\\d.]+/g).slice(0,3).map(Number).map(n=>n/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4);return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;};const bg=lum(getComputedStyle(document.querySelector('.vpb-journal-page')).backgroundColor);return ['.vpb-journal-page h2','.vpb-journal-page li'].every(selector=>{const fg=lum(getComputedStyle(document.querySelector(selector)).color);return (Math.max(bg,fg)+.05)/(Math.min(bg,fg)+.05)>=4.5;});})()"));
  await player.screenshot(resolve(output,`forest-handbook-rules-${width}.png`));
  await player.evaluate("document.querySelector('.vpb-journal .bubv2-checkbox').scrollIntoView({block:'center'})");
  check(`Handbook acknowledgement remains reachable at ${width}x${height}`,await player.evaluate("(()=>{const e=document.querySelector('.vpb-journal .bubv2-checkbox input'),r=e.getBoundingClientRect(),d=document.querySelector('.vfm-game-frame[open]').getBoundingClientRect();return !e.disabled&&r.top>=d.top&&r.bottom<d.bottom;})()"));
  await player.evaluate("document.querySelector('.vpp-activity-scroll').scrollTop=0");
 }
 await player.command('Emulation.setDeviceMetricsOverride',{width:1440,height:900,mobile:false,deviceScaleFactor:1});
}

export async function auditResearchGame({player,check,until,output,db,runId,questions=false}){
 const before=await db.BubV2DiscoveryAttempt.findOne({runId,userId:'g0'}).lean();
 await keyboardAudit(player,check,questions?'Game question board':'Game genre board');
 if(questions){
  check('Genre lock reveals three question controls and one readable mission',await player.evaluate("document.querySelectorAll('.vgr-question-board nav button').length===3&&document.querySelectorAll('.vgr-question-board article').length===1"));
  for(let index=0;index<3;index++){
   await player.evaluate(`document.querySelectorAll('.vgr-question-board nav button')[${index}].click()`);
   await until(()=>player.evaluate(`document.querySelectorAll('.vgr-question-board nav button')[${index}].getAttribute('aria-pressed')==='true'`),'Question switch did not select the requested mission');
  }
 }else{
  check('Genre board has seven distinct game emblems with no premature question content',await player.evaluate("document.querySelectorAll('.vgr-genre .vgr-emblem svg').length===7&&!document.querySelector('.vgr-question-board')"));
  await player.evaluate("document.querySelector('[aria-label=\"Research selection information\"]').click()");
  check('Info explains genre reservations and the unchanged Start rule',await player.evaluate("document.querySelector('#vgr-selection-info').textContent.includes('teammates reserve different genres')&&document.querySelector('#vgr-selection-info').textContent.includes('only when you press Start')"));
  await player.evaluate("document.querySelector('[aria-label=\"Research selection information\"]').click()");
  await player.evaluate("document.querySelector('.vgr-genre').click()");
  await until(()=>player.evaluate("!!document.querySelector('.vgr-genre[aria-pressed=true]')"),'Local genre selection did not update');
  check('Selected route is shown before a separate server lock',await player.evaluate("!!document.querySelector('.vgr-actions .vgr-current strong')&&!document.querySelector('.vgr-actions .vpp-primary').disabled"));
 }
 for(const [width,height] of [[1920,1080],[1440,900],[1280,800],[1024,600]]){
  await player.command('Emulation.setDeviceMetricsOverride',{width,height,mobile:false,deviceScaleFactor:1});
  check(`Game ${questions?'mission':'genre'} modal fits ${width}×${height}`,await player.evaluate("(()=>{const d=document.querySelector('.vfm-game-frame[open]'),r=d.getBoundingClientRect(),s=d.querySelector('.vpp-activity-scroll');return r.x>=0&&r.y>=0&&r.right<=innerWidth&&r.bottom<=innerHeight&&s.clientHeight>100&&s.scrollWidth<=s.clientWidth+1&&[...d.querySelectorAll('.vfm-game-tools button')].every(e=>{const b=e.getBoundingClientRect();return b.x>=r.x&&b.right<=r.right;});})()"));
  await player.screenshot(resolve(output,`g1-${questions?'questions':'genres'}-${width}.png`));
 }
 const after=await db.BubV2DiscoveryAttempt.findOne({runId,userId:'g0'}).lean();
 check('Reading, selecting and resizing the game board never confirm a question or start discovery',JSON.stringify(before)===JSON.stringify(after));
 await player.command('Emulation.setDeviceMetricsOverride',{width:1440,height:900,mobile:false,deviceScaleFactor:1});
}

export async function auditSupportingGame({player,click,playerGo,check,output}){
 await click(player,'Return to forest map');
 async function inspect(name){
  await keyboardAudit(player,check,`Game ${name} dialog`);
  for(const [width,height] of [[1440,900],[1024,600]]){
   await player.command('Emulation.setDeviceMetricsOverride',{width,height,mobile:false,deviceScaleFactor:1});
   check(`Game ${name} dialog fits ${width}×${height}`,await player.evaluate("(()=>{const d=document.querySelector('.vfm-game-popup[open]'),r=d.getBoundingClientRect(),h=d.querySelector('header').getBoundingClientRect(),c=d.querySelector('.vpp-dialog-content');return r.x>=0&&r.y>=0&&r.right<=innerWidth&&r.bottom<=innerHeight&&h.right<=r.right+1&&c.scrollWidth<=c.clientWidth+1&&!!d.querySelector('.vfm-game-emblem');})()"));
   await player.screenshot(resolve(output,`game-${name}-${width}.png`));
  }
  await player.command('Emulation.setDeviceMetricsOverride',{width:1440,height:900,mobile:false,deviceScaleFactor:1});
 }
 await click(player,'Open gamer profile');await inspect('profile');await click(player,'Team details');await inspect('team');await click(player,'Close dialog');
 await click(player,'Journey settings');await inspect('settings');await click(player,'Close dialog');
 await click(player,'All checkpoints');await inspect('checkpoints');await click(player,'Close dialog');
 const label=await player.evaluate("document.querySelector('.vfm-controls .vwl-counter-energy').getAttribute('aria-label')");await click(player,label);await inspect('accounts');await click(player,'Close dialog');
 await click(player,'Help & Question Quest');await inspect('help');await click(player,'Close dialog');
 await click(player,'Open EOD, locked');await inspect('locked-task');await click(player,'Close dialog');
 await click(player,'Back to Week 1');await click(player,'Day 2 locked');await inspect('future-day');await click(player,'Close dialog');
 const sessionLabel=await player.evaluate("document.querySelector('.vwl-lobby-footer button:last-child').textContent.trim()");await click(player,sessionLabel);await inspect('sessions');await click(player,'Close dialog');
 await playerGo(player,'Your route');
}

export async function auditGameDraftGuard({player,click,playerGo,check,until,output}){
 const draft=await player.evaluate("document.querySelector('[aria-label=\"Discovery individual findings\"]').value");
 check('Game exit guard starts with an actual unsaved draft',await player.evaluate("document.querySelector('.vpp-activity-footer').textContent.includes('Unsaved work')"));
 await click(player,'Journey settings');await player.evaluate("document.querySelector('.vfm-game-popup[open] a.vpp-secondary').click()");
 await until(()=>player.evaluate("document.querySelector('.vfm-game-popup[open]')?.getAttribute('aria-label')==='Keep your unsaved work?'"),'Unsaved work guard did not open');
 check('Exit confirmation uses the game frame and offers Keep working',await player.evaluate("!!document.querySelector('.vfm-game-popup[open] .vfm-game-emblem')&&document.querySelector('.vfm-game-popup[open]').textContent.includes('Keep working')"));
 await player.screenshot(resolve(output,'game-exit-guard.png'));await click(player,'Keep working');await playerGo(player,'Discovery');
 check('Keeping work preserves the original research text',await player.evaluate(`document.querySelector('[aria-label="Discovery individual findings"]').value===${JSON.stringify(draft)}`));
}
