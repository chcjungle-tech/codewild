import {resolve} from 'node:path';
import {keyboardAudit} from './check-bub-v2-polish.mjs';

export async function auditEodJournal({player,click,check,output}){
 await keyboardAudit(player,check,'EOD journal');
 check('EOD journal shows the real player and V2 energy and credits',await player.evaluate("!!document.querySelector('.vej-explorer strong')?.textContent.trim()&&document.querySelector('.vej-hud').textContent.includes('5 / 5')&&document.querySelector('.vej-hud').textContent.includes('500')"));
 for(const [width,height] of [[1920,1080],[1440,900],[1280,720],[1024,600]]){
  await player.command('Emulation.setDeviceMetricsOverride',{width,height,mobile:false,deviceScaleFactor:1});
  await player.evaluate("document.querySelector('.vpp-activity-scroll').scrollTop=0");
  check(`EOD header, tabs and fields fit ${width}x${height}`,await player.evaluate("(()=>{const d=document.querySelector('.vfm-game-frame[open]'),s=d.querySelector('.vpp-activity-scroll'),r=d.getBoundingClientRect(),tabs=[...document.querySelectorAll('.vej .vpf-eod-stops button')].map(b=>b.getBoundingClientRect());return r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1&&s.scrollWidth<=s.clientWidth+1&&Math.max(...tabs.map(t=>t.height))-Math.min(...tabs.map(t=>t.height))<1&&[...document.querySelectorAll('.vej-field textarea')].every(e=>e.clientWidth>250);})()"));
  await player.screenshot(resolve(output,`eod-journal-${width}.png`));
  await player.evaluate("document.querySelector('.vej-journal .bubv2-checkbox').scrollIntoView({block:'center'})");
  check(`EOD checkbox stays small and beside its text at ${width}x${height}`,await player.evaluate("(()=>{const l=document.querySelector('.vej-journal .bubv2-checkbox'),i=l.querySelector('input').getBoundingClientRect(),t=l.querySelector('span').getBoundingClientRect(),d=document.querySelector('.vfm-game-frame[open]').getBoundingClientRect();return i.width<=20&&i.height<=20&&t.left-i.right>=6&&t.left-i.right<=15&&Math.abs(t.top-i.top)<=5&&i.top>=d.top&&i.bottom<=d.bottom;})()"));
  check(`EOD action icons and text are centred at ${width}x${height}`,await player.evaluate("[...document.querySelectorAll('.vej-journal .bubv2-actions button')].every(b=>getComputedStyle(b).justifyContent==='center'&&getComputedStyle(b.querySelector('svg')).marginLeft==='0px')"));
  check(`EOD actions do not cover reflection fields at ${width}x${height}`,await player.evaluate("(()=>{const actions=document.querySelector('.vej-journal .bubv2-actions').getBoundingClientRect(),fields=[...document.querySelectorAll('.vej-field textarea')].map(e=>e.getBoundingClientRect());return fields.every(r=>r.bottom<=actions.top);})()"));
  await player.screenshot(resolve(output,`eod-actions-${width}.png`));
 }
 await click(player,'Day summary');
 check('EOD summary uses saved Discussion and Practice completion',await player.evaluate("['Discussion','Practice'].every(name=>[...document.querySelectorAll('.vej-missions li')].some(row=>row.querySelector('strong').textContent===name&&row.dataset.complete==='true'))&&[...document.querySelectorAll('.vej-missions li')].some(row=>row.querySelector('strong').textContent==='EOD'&&row.dataset.complete==='false')"));
 await player.screenshot(resolve(output,'eod-mission-summary.png'));
 await click(player,'Rewards');
 check('EOD rewards keep pending distinct from zero and do not invent an award',await player.evaluate("document.querySelectorAll('.vej .is-pending').length===2&&document.querySelector('.vej-reward-panel').textContent.includes('Pending approval')"));
 await player.screenshot(resolve(output,'eod-rewards-pending.png'));
 await click(player,'Reflection');
 await player.command('Emulation.setDeviceMetricsOverride',{width:1440,height:900,mobile:false,deviceScaleFactor:1});
}
