import {writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {keyboardAudit,auditV2OfflineDraft,auditV2StaffPolish} from "./check-bub-v2-polish.mjs";
import {auditForestMapPolish} from "./check-bub-v2-map-polish.mjs";
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function key(page,key,code,virtual,shift=false){for(const type of ["keyDown","keyUp"])await page.command("Input.dispatchKeyEvent",{type,key,code,windowsVirtualKeyCode:virtual,modifiers:shift?8:0,...(key==="Enter"&&type==="keyDown"?{text:"\r",unmodifiedText:"\r"}:{})});await pause(60);}
export async function auditForestStaff(context){
 await auditV2StaffPolish(context);
}
export async function auditForestAccess({player,kind,name,check,until}){
 await keyboardAudit(player,check,name);
 if(kind==="daily"){
  await player.evaluate("document.querySelector('[aria-label=\"Question 1\"]').click()");
  await until(()=>player.evaluate("document.activeElement?.getAttribute('aria-label')==='Daily Five answer 1'"),"Question switch did not focus the selected answer");
  check("Question navigation focuses the answer without returning to the scene heading",true);
  await player.evaluate("document.querySelector('[aria-label=\"Question 5\"]').click()");
 }
 if(kind==="eod")check("Base camp has one visible skip destination",await player.evaluate("document.querySelectorAll('#vpp-content').length===1&&document.querySelector('#vpp-content').getClientRects().length>0"));
}
export async function auditForestPlayer({player,click,until,check,output,db,runId}){
 if(await player.evaluate("!!document.querySelector('.vff-day-open')"))return auditForestMapPolish({player,click,until,check,output,db,runId});
 await player.command("Page.bringToFront");await player.command("Emulation.setFocusEmulationEnabled",{enabled:true});
 await until(()=>player.evaluate("!document.querySelector('[aria-label=\"Refresh\"]').disabled"),"Player refresh pending");
 await keyboardAudit(player,check,"Forest Player research");
 const state=async()=>JSON.stringify(await db.BubV2Account.find({runId}).select('_id asset balance correctionDebt').sort({_id:1}).lean()),beforeAccounts=await state(),before=await db.BubV2DiscoveryAttempt.findOne({runId,userId:"g0"}).lean();
 const draft=await player.evaluate("document.querySelector('[aria-label=\"Discovery individual findings\"]').value");
 await player.evaluate("document.querySelector('[aria-label=\"Journey settings\"]').focus()");await key(player,"Enter","Enter",13);
 await until(()=>player.evaluate("!!document.querySelector('.vpp-dialog[open]')"),"Keyboard settings missing");
 check("Settings opens with focus on Close",await player.evaluate("document.activeElement?.getAttribute('aria-label')==='Close dialog'"));
 for(let i=0;i<9;i++)await key(player,"Tab","Tab",9);await key(player,"Tab","Tab",9,true);
 check("Forward and reverse Tab remain inside the dialog",await player.evaluate("!!document.activeElement.closest('.vpp-dialog[open]')"));
 await click(player,"Reduced motion");await key(player,"Escape","Escape",27);
 check("Escape restores the settings trigger",await player.evaluate("document.activeElement?.getAttribute('aria-label')==='Journey settings'"));
 await click(player,"Back to Week 1");
 check("Reduced motion switches scenes immediately without mist",await player.evaluate("document.querySelector('.vpp-world').dataset.scene==='week'&&!document.querySelector('.vff-mist.is-closing,.vff-mist.is-opening')"));
 await click(player,"Open Day 1");
 await player.command("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
 await click(player,"Journey settings");await click(player,"Use device setting");await click(player,"Close dialog");
 check("Device reduced motion disables explorer transitions",await player.evaluate("document.querySelector('.vff').classList.contains('vpp-still')&&getComputedStyle(document.querySelector('.vfl-explorer-track')).transitionDuration==='0s'"));
 await click(player,"Journey settings");await click(player,"Full animation");await click(player,"Close dialog");
 check("Explicit full motion overrides the device preference without changing progress",await player.evaluate("document.querySelector('.vff').classList.contains('vpp-motion-full')&&!document.querySelector('.vff').classList.contains('vpp-still')&&parseFloat(getComputedStyle(document.querySelector('.vfl-explorer-track')).transitionDuration)>0"));
 await player.command("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"no-preference"}]});
 await click(player,"Journey settings");await click(player,"Use device setting");await click(player,"Close dialog");
 for(const [width,height]of [[1920,1080],[1440,900],[1280,720],[1024,600]]){
  await player.command("Emulation.setDeviceMetricsOverride",{width,height,mobile:false,deviceScaleFactor:1});await pause(150);
  check(`Forest PC controls fit ${width}×${height}`,await player.evaluate("document.documentElement.scrollWidth<=innerWidth&&document.documentElement.scrollHeight<=innerHeight+1&&[...document.querySelectorAll('.vpp-game-navigation button,.vpp-hud button,.vpp-activity-footer button')].filter(e=>e.getClientRects().length).every(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight;})"));
  check(`Selected checkpoint stays visible in the ${width}px rail`,await player.evaluate("(()=>{const n=document.querySelector('.vfl-stage-rail'),b=n.querySelector('[aria-current=step]');const a=n.getBoundingClientRect(),r=b.getBoundingClientRect();return r.top>=a.top-1&&r.bottom<=a.bottom+1;})()"));
  await player.screenshot(resolve(output,`f4-research-${width}.png`));
 }
 await player.evaluate("void(window.__forestDraft=document.querySelector('[aria-label=\"Discovery individual findings\"]'))");
 await player.evaluate("window.__forestDraft.focus()");
 await player.command("Emulation.setDeviceMetricsOverride",{width:800,height:900,mobile:false,deviceScaleFactor:1});await until(()=>player.evaluate("document.querySelector('.vpg-root').dataset.deviceState==='small-window'"),"Small window gate missing");
 await until(()=>player.evaluate("document.activeElement===document.querySelector('.vpg-screen h1')"),"Small-window status did not receive focus");
 check("Small PC windows hide and disable gameplay",await player.evaluate("document.querySelector('.vpg-content').hidden&&document.querySelector('.vpg-content').inert"));
 check("Small-window restriction receives keyboard focus",await player.evaluate("document.activeElement===document.querySelector('.vpg-screen h1')"));
 await player.command("Emulation.setDeviceMetricsOverride",{width:1440,height:900,mobile:false,deviceScaleFactor:1});await until(()=>player.evaluate("document.querySelector('.vpg-root').dataset.deviceState==='ready'"),"PC did not resume");
 await until(()=>player.evaluate("document.activeElement?.getAttribute('aria-label')==='Discovery individual findings'"),"Draft input focus did not return");
 check("Resizing restores the same draft element",await player.evaluate(`window.__forestDraft===document.querySelector('[aria-label="Discovery individual findings"]')&&window.__forestDraft.value===${JSON.stringify(draft)}`));await player.evaluate("delete window.__forestDraft");
 check("Returning to a supported PC size restores the input focus",await player.evaluate("document.activeElement?.getAttribute('aria-label')==='Discovery individual findings'"));
 await player.command("Page.bringToFront");
 const fullscreenButton=await player.evaluate("(()=>{const r=document.querySelector('[aria-label=\"Enter full screen\"]').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()");
 for(const type of ["mousePressed","mouseReleased"])await player.command("Input.dispatchMouseEvent",{type,...fullscreenButton,button:"left",clickCount:1});
 await until(()=>player.evaluate("!!document.fullscreenElement"),"Full screen unavailable after a direct user click");
 await click(player,"Journey settings");check("Dialogs remain inside the user-requested full screen",await player.evaluate("document.fullscreenElement.contains(document.querySelector('.vpp-dialog[open]'))"));await click(player,"Close dialog");await click(player,"Exit full screen");
 await until(()=>player.evaluate("!document.fullscreenElement"),"Full screen did not close");
 await click(player,"Forest map");await player.command("Performance.enable");const first=await player.command("Performance.getMetrics");
 await player.evaluate("(()=>{const b=document.querySelector('.vfp-node[aria-label=\"Open Handbook\"]');b.focus();b.click();})()");await pause(90);
 check("Map navigation shows explorer movement before entering the activity",await player.evaluate("document.querySelector('.vff').classList.contains('vff-map-open')&&document.querySelector('.vfl-explorer-track').classList.contains('is-walking')"));
 check("Explorer animates a transform track rather than left/top",await player.evaluate("getComputedStyle(document.querySelector('.vfl-explorer-track')).transitionProperty==='transform'&&document.querySelector('.vfl-explorer-track').style.transform.includes('translate3d')&&!document.querySelector('.vfl-explorer-track').style.left"));
 await until(()=>player.evaluate("!document.querySelector('.vff').classList.contains('vff-map-open')&&!document.querySelector('.vfl-explorer-track.is-walking')"),"Explorer did not finish its bounded walk");
 const last=await player.command("Performance.getMetrics"),metric=(r,n)=>r.metrics.find(x=>x.name===n)?.value||0,profile={layoutCount:metric(last,'LayoutCount')-metric(first,'LayoutCount'),layoutSeconds:metric(last,'LayoutDuration')-metric(first,'LayoutDuration')};
 check("Explorer movement does not trigger continuous layout",profile.layoutCount<35);
 await until(()=>player.evaluate("document.activeElement===document.querySelector('.vpp-activity-scroll>h1')"),"Map destination did not receive focus");
 await player.evaluate("document.querySelector('.vpp-skip').focus()");await key(player,"Enter","Enter",13);
 check("Keyboard skip reaches the visible activity",await player.evaluate("document.activeElement?.id==='vpp-content'&&document.activeElement.getClientRects().length>0"));
 await click(player,"All checkpoints");await click(player,"Open Discovery");
 check("Map travel preserves unsaved research",await player.evaluate(`document.querySelector('[aria-label="Discovery individual findings"]').value===${JSON.stringify(draft)}`));
 await player.evaluate("(()=>{const e=document.querySelector('[aria-label=\"Journey settings\"]');e.focus();})()");
 check("Keyboard controls have a visible focus outline",await player.evaluate("getComputedStyle(document.activeElement).outlineStyle!=='none'"));
 const ratio=await player.evaluate("(()=>{const rgb=v=>v.match(/[\\d.]+/g).slice(0,3).map(Number),lum=v=>rgb(v).map(x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4}).reduce((s,x,i)=>s+x*[.2126,.7152,.0722][i],0),a=lum(getComputedStyle(document.querySelector('.vpp-hud>button>span')).color),b=lum(getComputedStyle(document.querySelector('.vpp-cockpit')).backgroundColor);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);})()");check("Forest HUD text exceeds 4.5:1 contrast",ratio>=4.5);
 await player.command("Emulation.setDeviceMetricsOverride",{width:1024,height:600,mobile:false,deviceScaleFactor:1});
 await player.evaluate("(()=>{const s=document.createElement('style');s.id='forest-spacing-check';s.textContent='.vff *{letter-spacing:.12em!important;word-spacing:.16em!important}.vff p{line-height:1.5!important;margin-bottom:1.5em!important}';document.head.append(s);})()");
 check("Increased text spacing does not create horizontal page overflow",await player.evaluate("document.documentElement.scrollWidth<=innerWidth"));await player.evaluate("document.querySelector('#forest-spacing-check').remove()");
 await player.command("Emulation.setDeviceMetricsOverride",{width:1440,height:900,mobile:false,deviceScaleFactor:1});
 await player.command("Emulation.setEmulatedMedia",{features:[{name:"forced-colors",value:"active"}]});
 check("High-contrast mode retains named navigation and borders",await player.evaluate("document.querySelectorAll('.vfp-node[aria-label]').length===12&&getComputedStyle(document.querySelector('.vfp-node>span')).borderTopStyle==='solid'"));await player.command("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"no-preference"}]});
 await auditV2OfflineDraft({page:player,click,until,check,db,runId});
 await player.command("Network.emulateNetworkConditions",{offline:false,latency:500,downloadThroughput:128*1024,uploadThroughput:64*1024});
 try{
  await click(player,"Refresh");
  await until(()=>player.evaluate("document.querySelector('.live-private-region')?.hidden!==true&&!document.querySelector('[aria-label=\"Refresh\"]').disabled"),"Slow-network refresh did not recover");
  check("Slow-network refresh retains unsaved findings",await player.evaluate(`document.querySelector('[aria-label="Discovery individual findings"]').value===${JSON.stringify(draft)}`));
 }finally{await player.command("Network.emulateNetworkConditions",{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});}
 const after=await db.BubV2DiscoveryAttempt.findOne({runId,userId:"g0"}).lean();
 check("Polish interactions preserve discovery deadlines and all V2 accounts",+before.deadline===+after.deadline&&before.draftVersion===after.draftVersion&&beforeAccounts===await state());
 await writeFile(resolve(output,'f4-performance.json'),JSON.stringify({profile,contrast:ratio,scope:'Local Chromium layout sample; not a physical-device frame-rate or human accessibility guarantee.'},null,2));
}

export async function auditForestResources({player,check,output}){
 const resources=await player.evaluate("performance.getEntriesByType('resource').filter(e=>/\\/(images|brand)\\//.test(new URL(e.name).pathname)).map(e=>({name:new URL(e.name).pathname,bytes:e.encodedBodySize}))");
 check("Forest uses optimized assets without original flight images",resources.some(r=>r.name.includes('deep-forest-overhead-v1.webp'))&&!resources.some(r=>/helicopter|aerial-clouds|flight-.*\.png/.test(r.name)));
 check("Forest image transfers stay below one megabyte per resource",resources.every(r=>r.bytes<1024*1024));
 await writeFile(resolve(output,'f4-resources.json'),JSON.stringify(resources,null,2));
}
