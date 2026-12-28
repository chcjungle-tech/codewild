import {resolve} from 'node:path';
import {models} from '../lib/db.js';
export async function rehearseDemoWorkspace({mc,player,db,runId,groupId,click,field,until,check,output}){
 await click(mc,'Demonstrations');
 const group=await db.BubV2Group.findById(groupId).lean(),assigned=await db.BubV2Group.find({runId,commanderId:group.commanderId}).lean();
 const commander=await models.User.findById(group.commanderId).lean();
 check('MC sees all assigned teams together without a team-by-team demonstration selector',await mc.evaluate(`document.querySelector('[aria-label="My demonstration teams"]')?.textContent.includes(${JSON.stringify(`All my teams · ${assigned.length}`)})&&!document.querySelector('.bubv2-group-selector')`));
 check('MC has Save and Publish without Start or Finish demonstration controls',await mc.evaluate("Array.from(document.querySelectorAll('.v2-demo-workspace button')).some(b=>b.textContent.trim()==='Publish to my teams')&&!Array.from(document.querySelectorAll('.v2-demo-workspace button')).some(b=>/Start demonstration|Finish demonstration/.test(b.textContent))"));
 for(const width of [1440,1280,1024]){
  await mc.command('Emulation.setDeviceMetricsOverride',{width,height:800,mobile:false,deviceScaleFactor:1});
  await mc.evaluate("document.querySelector('.v2-demo-question').scrollIntoView({block:'start',behavior:'instant'})");
  check(`MC question is prominent and full width at ${width}px`,await mc.evaluate("(()=>{const w=document.querySelector('.v2-demo-workspace'),q=document.querySelector('.v2-demo-question'),a=document.querySelector('.v2-demo-audience'),s=getComputedStyle(w),r=q.getBoundingClientRect();return r.width>=w.clientWidth-parseFloat(s.paddingLeft)-parseFloat(s.paddingRight)-2&&r.top<a.getBoundingClientRect().top&&parseFloat(getComputedStyle(q.querySelector('h3')).fontSize)>=26&&parseFloat(getComputedStyle(q.querySelector('.v2-demo-question-prompt')).fontSize)>=16&&document.documentElement.scrollWidth<=innerWidth})()"));
  await mc.screenshot(resolve(output,`mc-question-focus-${width}.png`));
 }
 await mc.command('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,mobile:false,deviceScaleFactor:1});
 for(const number of [1,2]){
  if(number===2)await click(mc,'Worked example 2 · Forest');
  if(number===1){
   await field(mc,'Demo Full conversation link','https://chatgpt.com/c/');
   await field(mc,'Demo Individual findings','Typing pause test');
   await new Promise(resolve=>setTimeout(resolve,2800));
   check('Pausing while typing an incomplete link does not auto-save, disable inputs or show an error',await db.BubV2TeachingDemo.countDocuments({runId,ownerId:group.commanderId})===0&&await mc.evaluate("document.querySelector('[aria-label=\"Demo Individual findings\"]').value==='Typing pause test'&&!document.querySelector('[aria-label=\"Demo Individual findings\"]').disabled&&!document.querySelector('.v2-demo-workspace [role=alert]')&&document.querySelector('.v2-demo-status').textContent.includes('click Save draft')"));
  }
  await field(mc,number===1?'Demo Individual findings':'Demo Your independent explanation',`Shared demo understanding ${number}`);
  if(number===1)await field(mc,'Demo Full conversation link',' [chat](https://chatgpt.com/share/demo-example-1) ');
  await click(mc,'Save draft');
  await until(async()=>!!await db.BubV2TeachingDemo.findOne({runId,ownerId:group.commanderId,'draft.understanding':`Shared demo understanding ${number}`}).lean(),'Explicit Save draft did not save the demonstration');
  if(number===1)await until(()=>mc.evaluate("document.querySelector('[aria-label=\"Demo Full conversation link\"]')?.value==='https://chatgpt.com/share/demo-example-1'"),'Editor did not retain the expected conversation link');
  check(`Example ${number} has only the player-matching fields`,await mc.evaluate(number===1?"document.querySelectorAll('.v2-demo-workspace>.bubv2-working-pane:not([hidden]) .v2-demo-editors input').length===1&&document.querySelectorAll('.v2-demo-workspace>.bubv2-working-pane:not([hidden]) .v2-demo-editors textarea').length===1&&!!document.querySelector('[aria-label=\"Demo Individual findings\"]')":"document.querySelectorAll('.v2-demo-workspace>.bubv2-working-pane:not([hidden]) .v2-demo-editors input').length===0&&document.querySelectorAll('.v2-demo-workspace>.bubv2-working-pane:not([hidden]) .v2-demo-editors textarea').length===1&&!!document.querySelector('[aria-label=\"Demo Your independent explanation\"]')"));
  check(`Example ${number} saves privately before publishing`,!await db.BubV2TeachingDemo.exists({runId,ownerId:group.commanderId,'draft.understanding':`Shared demo understanding ${number}`,shared:{$exists:true}}));
  await click(mc,'Publish to my teams');
  await until(async()=>!!await db.BubV2TeachingDemo.findOne({runId,ownerId:group.commanderId,'shared.understanding':`Shared demo understanding ${number}`}).lean(),'Shared demonstration was not saved');
  const published=await db.BubV2TeachingDemo.findOne({runId,ownerId:group.commanderId,'shared.understanding':`Shared demo understanding ${number}`}).lean();
  check(`Example ${number} is published to every assigned team with the MC name`,published.publications.length===assigned.length&&assigned.every(team=>published.publications.some(pub=>pub.groupId===team._id))&&published.shared.mcName===commander.name);
  await click(mc,'Present published demonstration');
  await until(()=>mc.evaluate(`Array.from(document.querySelectorAll('[role=dialog]')).some(e=>e.textContent.includes(${JSON.stringify(`Shared demo understanding ${number}`)}))`),'Shared presentation did not open');
  check(`Example ${number} presentation shows the shared question and notes`,await mc.evaluate(`Array.from(document.querySelectorAll('[role=dialog]')).some(e=>e.textContent.includes(${JSON.stringify(`Shared demo understanding ${number}`)})&&!e.textContent.includes('Private equivalents'))`));
  await click(mc,'Close dialog');
  await until(()=>mc.evaluate("Array.from(document.querySelectorAll('.v2-demo-workspace>.bubv2-working-pane:not([hidden]) button')).some(b=>b.textContent.trim()==='Published'&&b.disabled)&&document.querySelector('.v2-demo-workspace>.bubv2-working-pane:not([hidden]) .v2-demo-publish-note')?.textContent.includes('already published')"),'Published state did not settle');
  check(`Example ${number} explains its Published state and leaves both example tabs enabled`,await mc.evaluate("document.querySelector('.v2-demo-workspace>.bubv2-working-pane:not([hidden]) .v2-demo-publish-note')?.textContent.includes('already published')&&Array.from(document.querySelectorAll('[aria-label=\"Demonstration example\"] button')).every(tab=>!tab.disabled)"));
  if(number===1){
   await field(mc,'Demo Individual findings','Keep this Discovery draft');
   await click(mc,'Worked example 2 · Forest');await field(mc,'Demo Your independent explanation','Keep this Forest draft');
   await click(mc,'Worked example 1 · Discovery');
   check('Switching examples preserves the Discovery draft and the previous published copy',await mc.evaluate("document.querySelector('[aria-label=\"Demo Individual findings\"]').value==='Keep this Discovery draft'&&document.querySelector('.v2-demo-workspace>.bubv2-working-pane:not([hidden]) .v2-shared-demo').textContent.includes('Shared demo understanding 1')"));
   await click(mc,'Worked example 2 · Forest');
   check('Switching back also preserves the unsaved Forest draft',await mc.evaluate("document.querySelector('[aria-label=\"Demo Your independent explanation\"]').value==='Keep this Forest draft'"));
   await click(mc,'Save draft');
   await until(()=>mc.evaluate("Array.from(document.querySelectorAll('.v2-demo-workspace>.bubv2-working-pane:not([hidden]) button')).some(b=>b.textContent.trim()==='Draft saved'&&b.disabled)&&document.querySelector('.bubv2-heading button')?.disabled!==true"),'Forest draft did not save');
   check('Saving one example keeps navigation protection for unsaved work in the other',await mc.evaluate("!!document.querySelector('.bubv2-unsaved-note')"));
   await click(mc,'Worked example 1 · Discovery');
   await field(mc,'Demo Individual findings','Shared demo understanding 1 correction');
   await mc.evaluate("(()=>{const original=window.fetch;window.__demoRestoreFetch=()=>{window.fetch=original};window.fetch=async(input,options)=>{const response=await original(input,options);let action;try{action=JSON.parse(options?.body||'{}').action}catch{}if(action==='daily-teaching-save')await new Promise(resolve=>setTimeout(resolve,1800));return response}})()");
   await click(mc,'Save draft');await click(mc,'Worked example 2 · Forest');
   check('MC can switch examples while an explicit save is still returning',await mc.evaluate("document.querySelector('.v2-demo-workspace>.bubv2-working-pane:not([hidden])')?.getAttribute('aria-label')==='Worked example 2 form'&&document.querySelector('.bubv2-heading button')?.disabled===true"));
   await until(()=>mc.evaluate("document.querySelector('.bubv2-heading button')?.disabled!==true"),'Save did not finish after switching examples');
   await mc.evaluate("window.__demoRestoreFetch?.();delete window.__demoRestoreFetch");await click(mc,'Worked example 1 · Discovery');
   await click(mc,'Publish updates');
   await until(async()=>!!await db.BubV2TeachingDemo.findOne({runId,ownerId:group.commanderId,'shared.understanding':'Shared demo understanding 1 correction'}).lean(),'Updated demonstration was not published');
   await until(()=>mc.evaluate("document.querySelector('.bubv2-heading button')?.disabled!==true"),'Publication refresh did not finish');
   check('Saved changes can be published again without locking example navigation',true);
   await field(mc,'Demo Individual findings','Shared demo understanding 1');await click(mc,'Save draft');await click(mc,'Publish updates');
   await until(()=>mc.evaluate("Array.from(document.querySelectorAll('.v2-demo-workspace>.bubv2-working-pane:not([hidden]) button')).some(b=>b.textContent.trim()==='Published'&&b.disabled)"),'Restored publication did not settle');
  }

 }
 await mc.screenshot(resolve(output,'mc-demo-workspace.png'));
 check('Both examples publish without creating teaching Start or Finish records',await db.BubV2TeachingDemo.countDocuments({runId,ownerId:group.commanderId,shared:{$exists:true},startedAt:{$exists:false},finishedAt:{$exists:false}})===2&&await db.BubV2TeachingEvent.countDocuments({runId,action:{$in:['daily-teaching-start','daily-teaching-finish']}})===0);
}
