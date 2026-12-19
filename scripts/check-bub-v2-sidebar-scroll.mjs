// Real browser input checks; only used by the disposable navigation rehearsal.
import {resolve} from 'node:path';
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
export async function checkV2SidebarScroll({page,role,check,until,directory}){
  const cms=role==="CC",selector=cms?".cms-nav-scroll":".sidebar-scroll-area";
  const aside=cms?".cms-sidebar":"#bubv2-navigation",opener=cms?'[aria-label="Open CMS navigation"]':'[aria-label="Open navigation"]';
  await page.command("Page.bringToFront");
  await page.command("Emulation.setFocusEmulationEnabled",{enabled:true});
  for(const [width,height] of [[1440,600],[390,400],[568,320]]){
    await page.command("Emulation.setDeviceMetricsOverride",{width,height,mobile:width<600,deviceScaleFactor:1});await pause(120);
    if(width<960){await page.evaluate(`document.querySelector(${JSON.stringify(opener)}).click()`);await until(()=>page.evaluate(`document.querySelector(${JSON.stringify(aside)}).classList.contains(${JSON.stringify(cms?"is-open":"open")})`),`${role} short-screen menu did not open`);await pause(180);}
    const metrics=await page.evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)return null;e.scrollTop=0;const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,overflow:e.scrollHeight-e.clientHeight,height:e.clientHeight,pageY:scrollY};})()`);
    check(`${role}: ${width}x${height} menu has a bounded, usable scroll region`,metrics&&metrics.height>35&&metrics.overflow>0);
    await page.command("Input.dispatchMouseEvent",{type:"mouseWheel",x:metrics.x,y:metrics.y,deltaX:0,deltaY:600});await pause(200);
    check(`${role}: ${width}x${height} wheel scrolls navigation without moving the page`,await page.evaluate(`document.querySelector(${JSON.stringify(selector)}).scrollTop>0&&scrollY===${metrics.pageY}`));
    await page.evaluate(`{const e=document.querySelector(${JSON.stringify(selector)});e.scrollTop=0;e.focus({preventScroll:true});}`);
    for(const type of ["keyDown","keyUp"])await page.command("Input.dispatchKeyEvent",{type,key:"PageDown",code:"PageDown",windowsVirtualKeyCode:34});await pause(220);
    check(`${role}: ${width}x${height} keyboard scrolls the focused menu`,await page.evaluate(`document.querySelector(${JSON.stringify(selector)}).scrollTop>0`));
    if(width<600){
      await page.evaluate(`document.querySelector(${JSON.stringify(selector)}).scrollTop=0`);await pause(60);
      const start=metrics.y+Math.min(40,metrics.height/4);
      await page.command("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:metrics.x,y:start}]});
      for(let i=1;i<=5;i++){await page.command("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:metrics.x,y:start-i*Math.min(16,metrics.height/12)}]});await pause(25);}
      await page.command("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});await pause(180);
      check(`${role}: ${width}x${height} touch swipe scrolls navigation`,await page.evaluate(`document.querySelector(${JSON.stringify(selector)}).scrollTop>0`));
    }
    await page.evaluate(`{const e=document.querySelector(${JSON.stringify(selector)});e.querySelectorAll('a[href],button:not(:disabled)')[e.querySelectorAll('a[href],button:not(:disabled)').length-1].focus();}`);await pause(100);
    check(`${role}: ${width}x${height} final menu item and logout stay reachable`,await page.evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)}),r=e.getBoundingClientRect(),link=document.activeElement.getBoundingClientRect(),logout=document.querySelector(${JSON.stringify(aside+" .nav-logout")}).getBoundingClientRect();return link.top>=r.top-1&&link.bottom<=r.bottom+1&&logout.top>=0&&logout.bottom<=innerHeight+1&&document.documentElement.scrollWidth<=innerWidth;})()`));
    if(directory)await page.screenshot(resolve(directory,`${role.toLowerCase()}-sidebar-${width}x${height}.png`));
    if(width<960){await page.command("Input.dispatchKeyEvent",{type:"keyDown",key:"Escape",code:"Escape",windowsVirtualKeyCode:27});await page.command("Input.dispatchKeyEvent",{type:"keyUp",key:"Escape",code:"Escape",windowsVirtualKeyCode:27});await pause(80);}
  }
  await page.command("Emulation.setDeviceMetricsOverride",{width:1440,height:1000,mobile:false,deviceScaleFactor:1});
  await page.evaluate(`document.querySelector(${JSON.stringify(selector)}).scrollTop=0`);await pause(100);
}
