// Browser-engine accessibility, responsive, motion and recovery checks.
// Invoked only from the disposable CC/MC/Player rehearsal, never a live cohort.
import {resolve} from "node:path";
import {writeFile} from "node:fs/promises";
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function key(page,key,code,virtual,shift=false){for(const type of ["keyDown","keyUp"])await page.command("Input.dispatchKeyEvent",{type,key,code,windowsVirtualKeyCode:virtual,modifiers:shift?8:0,...(key==="Enter"&&type==="keyDown"?{text:"\r",unmodifiedText:"\r"}:{})});await pause(40);}
export async function keyboardAudit(page,check,label){
  const missing=await page.evaluate(`Array.from(document.querySelectorAll('input:not([type=hidden]),textarea,select')).filter(e=>e.getClientRects().length&&!e.closest('[hidden],[inert]')&&!e.getAttribute('aria-label')&&!e.getAttribute('aria-labelledby')&&!e.labels?.length).map(e=>e.outerHTML.slice(0,160))`);
  check(`${label}: visible fields have accessible labels`,missing.length===0);
  const duplicate=await page.evaluate(`{const ids=Array.from(document.querySelectorAll('[id]')).map(e=>e.id);ids.filter((id,index)=>ids.indexOf(id)!==index);}`);
  check(`${label}: no duplicate element IDs`,duplicate.length===0);
  await page.command("Accessibility.enable");
  const tree=await page.command("Accessibility.getFullAXTree");
  const unnamed=tree.nodes.filter(node=>!node.ignored&&["button","link","textbox","combobox","checkbox"].includes(node.role?.value)&&!node.name?.value?.trim());
  check(`${label}: browser accessibility tree names interactive controls`,unnamed.length===0);
}

export async function auditV2StaffPolish({page,role,check,until,output}){
  await page.command("Page.bringToFront");
  await page.command("Emulation.setFocusEmulationEnabled",{enabled:true});
  await until(()=>page.evaluate("document.querySelector('.live-private-region')?.hidden===false&&!document.querySelector('.bubv2-heading button')?.disabled"),`${role} access did not recover`);
  await keyboardAudit(page,check,role);
  const trigger=await page.evaluate("Array.from(document.querySelectorAll('.bubv2-info-button')).findIndex(e=>e.getClientRects().length>0)");
  if(trigger>=0){
    await page.evaluate(`document.querySelectorAll('.bubv2-info-button')[${trigger}].focus()`);
    await key(page,"Enter","Enter",13);
    await until(()=>page.evaluate("!!document.querySelector('[role=dialog][aria-modal=true]')"),`${role} information dialog did not open`);
    for(let i=0;i<5;i++)await key(page,"Tab","Tab",9);
    check(`${role}: keyboard stays inside the information dialog`,await page.evaluate("document.activeElement.closest('[role=dialog]')===document.querySelector('[role=dialog][aria-modal=true]')"));
    await key(page,"Escape","Escape",27);
    await until(()=>page.evaluate("!document.querySelector('[role=dialog][aria-modal=true]')"),`${role} Escape did not close the dialog`);
    check(`${role}: closing information restores its trigger`,await page.evaluate(`document.activeElement===document.querySelectorAll('.bubv2-info-button')[${trigger}]`));
  }
  for(const [width,height] of [[1440,960],[768,1024],[390,844],[320,740],[568,320]]){
    await page.command("Emulation.setDeviceMetricsOverride",{width,height,mobile:width<600,deviceScaleFactor:1});await pause(100);
    check(`${role}: ${width}x${height} reflows without page overflow`,await page.evaluate("document.documentElement.scrollWidth<=innerWidth"));
  }
  await page.screenshot(resolve(output,`p4-${role.toLowerCase()}-landscape.png`));
  await page.command("Emulation.setDeviceMetricsOverride",{width:1440,height:1050,mobile:false,deviceScaleFactor:1});
}

export async function auditV2OfflineDraft({page,click,until,check,db,runId}){
  const before=await db.BubV2DiscoveryAttempt.findOne({runId,userId:"g0"}).lean(),ledger=await db.BubV2Ledger.countDocuments({runId});
  const text=await page.evaluate("document.querySelector('[aria-label=\"Discovery individual findings\"]').value");
  await page.command("Network.emulateNetworkConditions",{offline:true,latency:0,downloadThroughput:-1,uploadThroughput:-1});
  try{
    // The shared freshness guard reacts to Chromium's offline event immediately.
    await until(()=>page.evaluate("document.querySelector('.live-private-region')?.hidden===true"),"Offline private content was not hidden");
    check("Offline verification hides personal activity content",await page.evaluate("!!document.querySelector('.vpp-access-ended')"));
    await until(()=>page.evaluate("document.activeElement===document.querySelector('.vpp-access-ended h1')"),"Offline status did not receive focus");
    check("Keyboard focus moves to the connection/access status",true);
  }finally{
    await page.command("Network.emulateNetworkConditions",{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});await page.evaluate("window.dispatchEvent(new Event('online'))");
  }
  await until(()=>page.evaluate("document.querySelector('.live-private-region')?.hidden===false"),"Online access was not verified");
  check("Reconnect preserves unsaved individual findings",await page.evaluate(`document.querySelector('[aria-label="Discovery individual findings"]').value===${JSON.stringify(text)}`));
  const after=await db.BubV2DiscoveryAttempt.findOne({runId,userId:"g0"}).lean();
  check("Reconnect neither restarts discovery nor replays a mutation",+after.deadline===+before.deadline&&after.draftVersion===before.draftVersion&&await db.BubV2Ledger.countDocuments({runId})===ledger);
}

export async function auditV2PlayerPolish({page,click,until,check,output}){
  await page.command("Page.bringToFront");await until(()=>page.evaluate("document.querySelector('.live-private-region')?.hidden===false&&!document.querySelector('.bubv2-heading button')?.disabled"),"Player access did not recover");
  await page.command("Emulation.setFocusEmulationEnabled",{enabled:true});
  await keyboardAudit(page,check,"Player");
  const contrast=await page.evaluate(`(()=>{const rgb=value=>value.match(/[\\d.]+/g).slice(0,3).map(Number),lum=values=>values.map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4}).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0),ink=lum(rgb(getComputedStyle(document.querySelector('.vpp-hud>button>span')).color)),paper=lum(rgb(getComputedStyle(document.querySelector('.vpp-cockpit')).backgroundColor));return (Math.max(ink,paper)+.05)/(Math.min(ink,paper)+.05);})()`);
  check("Player HUD labels exceed 4.5:1 text contrast",contrast>=4.5);
  for(const [width,height] of [[1440,960],[1024,768],[768,1024],[390,844],[360,800],[320,740],[568,320],[720,500]]){
    await page.command("Emulation.setDeviceMetricsOverride",{width,height,mobile:width<600,deviceScaleFactor:1});await pause(80);
    check(`Player: ${width}x${height} reflows without page overflow`,await page.evaluate("document.documentElement.scrollWidth<=innerWidth"));
  }
  await page.command("Emulation.setDeviceMetricsOverride",{width:320,height:740,mobile:true,deviceScaleFactor:1});
  const undersized=await page.evaluate(`Array.from(document.querySelectorAll('.vpp-cockpit button,.vpp-refresh,.vpp-map-footer button,.vpp-activity-footer button')).filter(e=>e.getClientRects().length&&!e.disabled).filter(e=>e.getBoundingClientRect().height<43.5||e.getBoundingClientRect().width<23.5).map(e=>e.textContent||e.getAttribute('aria-label'))`);
  check("Player: primary mobile controls meet the enlarged touch target",undersized.length===0);
  check("Compact helicopter stays below the map heading",await page.evaluate("{const image=document.querySelector('.vpp-compact-route .vpp-aircraft img').getBoundingClientRect(),heading=document.querySelector('.vpp-map-heading').getBoundingClientRect();image.width<=76.5&&image.top>=heading.bottom;}"));
  await page.evaluate("document.querySelector('[aria-label=\"Journey settings\"]').focus()");await key(page,"Enter","Enter",13);
  await until(()=>page.evaluate("!!document.querySelector('.vpp-dialog[open]')"),"Keyboard settings did not open");
  check("Player: opening settings focuses Close",await page.evaluate("document.activeElement.getAttribute('aria-label')==='Close dialog'"));
  for(let i=0;i<7;i++)await key(page,"Tab","Tab",9);await key(page,"Tab","Tab",9,true);
  check("Player: forward and reverse Tab stay inside the modal",await page.evaluate("document.activeElement.closest('.vpp-dialog')===document.querySelector('.vpp-dialog[open]')"));
  await click(page,"Reduced motion");await key(page,"Escape","Escape",27);
  check("Player: Escape restores focus to the settings trigger",await page.evaluate("document.activeElement.getAttribute('aria-label')==='Journey settings'"));
  await click(page,"Back to Week 1");
  check("Reduced motion changes scenes without a cloud sweep",await page.evaluate("document.querySelector('.vpp-world').dataset.scene==='week'&&!document.querySelector('.vpp-cloud-curtain.is-closing,.vpp-cloud-curtain.is-opening')"));
  await click(page,"Return to Day 1");
  await page.command("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  await click(page,"Journey settings");await click(page,"Use device setting");
  check("Device reduced motion disables decorative animation",await page.evaluate("document.querySelector('.vpp-live').classList.contains('vpp-still')&&getComputedStyle(document.querySelector('.vpp-day-scene .vpp-aircraft img')).animationName==='none'"));
  await click(page,"Full animation");await key(page,"Escape","Escape",27);
  check("Explicit full motion works while the device preference is reduced",await page.evaluate("document.querySelector('.vpp-live').classList.contains('vpp-motion-full')&&getComputedStyle(document.querySelector('.vpp-day-scene .vpp-aircraft img')).animationName!=='none'"));
  check("Motion preference is stored separately from learning progress",await page.evaluate("localStorage.getItem('vow-v2-player-motion')==='full'"));
  await page.command("Emulation.setDeviceMetricsOverride",{width:1440,height:960,mobile:false,deviceScaleFactor:1});
  await page.command("Performance.enable");const before=await page.command("Performance.getMetrics");
  await click(page,"All checkpoints");await click(page,"Open Check-in");await pause(1100);
  const after=await page.command("Performance.getMetrics"),value=(metrics,name)=>metrics.metrics.find(row=>row.name===name)?.value||0;
  const profile={layoutCount:value(after,"LayoutCount")-value(before,"LayoutCount"),layoutSeconds:value(after,"LayoutDuration")-value(before,"LayoutDuration"),taskSeconds:value(after,"TaskDuration")-value(before,"TaskDuration")};
  check("Helicopter flight uses a transform track, not animated left/top",await page.evaluate("getComputedStyle(document.querySelector('.vpp-day-scene .vpp-aircraft-track')).transitionProperty==='transform'&&document.querySelector('.vpp-day-scene .vpp-aircraft-track').style.transform.includes('12%')"));
  check("A helicopter flight does not cause continuous frame-by-frame layout",profile.layoutCount<15);
  await page.screenshot(resolve(output,"p4-player-flight-desktop.png"));
  await page.command("Emulation.setDeviceMetricsOverride",{width:568,height:320,mobile:true,deviceScaleFactor:1});
  await page.evaluate("document.querySelector('.vpp-energy').focus()");await key(page,"Enter","Enter",13);
  await until(()=>page.evaluate("!!document.querySelector('.vpp-dialog[open]')"),"Balance dialog did not open");
  await page.evaluate("{const d=document.querySelector('.vpp-dialog[open]');d.scrollTop=d.scrollHeight;}");await pause(80);
  check("Short landscape dialogs keep Close visible while content scrolls",await page.evaluate("{const d=document.querySelector('.vpp-dialog[open]').getBoundingClientRect(),b=document.querySelector('.vpp-dialog[open] header button').getBoundingClientRect();b.top>=d.top&&b.bottom<=d.bottom&&b.height>=44;}"));
  await page.screenshot(resolve(output,"p4-player-short-dialog.png"));await key(page,"Escape","Escape",27);
  await page.command("Emulation.setDeviceMetricsOverride",{width:320,height:740,mobile:true,deviceScaleFactor:1});
  await page.evaluate("{const style=document.createElement('style');style.id='p4-text-spacing';style.textContent='.vpp-live p{line-height:1.5!important;margin-bottom:2em!important}.vpp-live *{letter-spacing:.12em!important;word-spacing:.16em!important}';document.head.appendChild(style);}");
  check("Player text-spacing overrides retain a usable page width",await page.evaluate("document.documentElement.scrollWidth<=innerWidth"));
  await page.evaluate("document.querySelector('#p4-text-spacing').remove()");
  const resources=await page.evaluate("performance.getEntriesByType('resource').filter(e=>e.name.includes('/images/')).map(e=>({name:new URL(e.name).pathname,bytes:e.encodedBodySize}))");
  check("Live Player requests optimized map images and no original flight PNGs",resources.some(row=>row.name.includes('/vow-v2/'))&&!resources.some(row=>/flight-(aerial-clouds|mission-ground-v2|helicopter-right)\.png/.test(row.name)));
  await page.command("Emulation.setEmulatedMedia",{features:[]});
  await click(page,"Journey settings");await click(page,"Use device setting");await key(page,"Escape","Escape",27);
  await writeFile(resolve(output,"p4-performance.json"),JSON.stringify({profile,resources,scope:"Local Chromium flight profile, not a cross-device frame-rate guarantee."},null,2));
}
