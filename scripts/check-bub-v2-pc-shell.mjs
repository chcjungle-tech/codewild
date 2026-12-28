import {resolve} from "node:path";

export async function auditV2PcShell({player,pageAs,origin,click,until,check,output,db}){
  const settled=()=>until(()=>player.evaluate("!document.querySelector('.vpp-cloud-curtain.is-closing,.vpp-cloud-curtain.is-opening')"),"Cloud transition did not finish");
  check("PC game fills the available viewport without requiring browser full screen",await player.evaluate("!!document.querySelector('.vpp-game-shell')&&!document.fullscreenElement&&Math.abs(document.querySelector('.vpp-game-shell').getBoundingClientRect().height-innerHeight)<2"));
  check("Game opens on the expedition map with keyboard-labelled icon navigation",await player.evaluate("document.querySelector('.vpp-world').dataset.scene==='journey'&&document.querySelectorAll('.vpp-game-navigation button').length===3&&!!document.querySelector('[aria-label=\"Enter full screen\"]')"));
  await player.screenshot(resolve(output,"pc-expedition.png"));
  await click(player,"Show Week 1");await settled();
  check("Week 1 shows three day destinations",await player.evaluate("document.querySelector('.vpp-world').dataset.scene==='week'&&document.querySelectorAll('.vpp-destination').length===3"));
  await player.screenshot(resolve(output,"pc-week-one.png"));
  await click(player,"Day 2 locked");
  check("Future days explain their lock without entering gameplay",await player.evaluate("document.querySelector('.vpp-dialog[open]')?.textContent.includes('Day 2')&&document.querySelector('.vpp-world').dataset.scene==='week'"));
  await click(player,"Close dialog");await click(player,"Show Day 1");await settled();
  await player.command("Runtime.evaluate",{expression:"document.querySelector('[aria-label=\"Enter full screen\"]').click()",userGesture:true});
  await until(()=>player.evaluate("!!document.querySelector('[aria-label=\"Exit full screen\"]')"),"Player full-screen request did not complete");
  check("Full screen opens only on player request",await player.evaluate("document.fullscreenElement===document.documentElement"));
  await player.evaluate("document.querySelector('[aria-label=\"Journey settings\"]').focus()");
  await click(player,"Journey settings");
  check("Settings remain accessible inside browser full screen",await player.evaluate("!!document.querySelector('.vpp-dialog[open]')&&document.fullscreenElement.contains(document.querySelector('.vpp-dialog[open]'))"));
  await click(player,"Reduced motion");
  check("Reduced motion stops every game animation and transition",await player.evaluate("document.querySelector('.vpp-live').classList.contains('vpp-still')&&Array.from(document.querySelectorAll('.vpp-aircraft-track,.vpp-aircraft img,.vpp-cloud')).every(node=>getComputedStyle(node).animationName==='none'&&getComputedStyle(node).transitionDuration==='0s')"));
  await click(player,"Close dialog");
  check("Closing settings returns keyboard focus to its trigger",await player.evaluate("document.activeElement?.getAttribute('aria-label')==='Journey settings'"));
  await player.evaluate("document.querySelector('.vpp-activity-scroll').focus()");
  check("Activity reading area is keyboard focusable and named",await player.evaluate("document.activeElement?.getAttribute('aria-label')==='Activity reading and writing area'"));
  await click(player,"Journey settings");await click(player,"Use device setting");
  await click(player,"Close dialog");await click(player,"Exit full screen");
  await until(()=>player.evaluate("!document.fullscreenElement"),"Player could not leave browser full screen");
  for(const [width,height]of [[1920,1080],[1440,900],[1280,720],[1024,600]]){
    await player.command("Emulation.setDeviceMetricsOverride",{width,height,mobile:false,deviceScaleFactor:1});
    await until(()=>player.evaluate("document.querySelector('.vpg-root').dataset.deviceState==='ready'"),"PC viewport was unexpectedly blocked");
    check(`Game shell fits ${width}×${height} without page overflow`,await player.evaluate("document.documentElement.scrollWidth<=innerWidth&&document.documentElement.scrollHeight<=innerHeight+1&&document.querySelector('.vpp-world').getBoundingClientRect().height>200"));
    check(`Activity scroll area and navigation remain usable at ${width}×${height}`,await player.evaluate("document.querySelector('.vpp-activity-scroll').clientHeight>80&&Array.from(document.querySelectorAll('.vpp-game-navigation button')).every(button=>{const r=button.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight;})"));
    await player.screenshot(resolve(output,`pc-day-one-${width}.png`));
  }
  await player.evaluate("(()=>{window.__pcActivity=document.querySelector('.vpp-activity');return true;})()");
  await player.command("Emulation.setDeviceMetricsOverride",{width:800,height:900,mobile:false,deviceScaleFactor:1});
  await until(()=>player.evaluate("document.querySelector('.vpg-root').dataset.deviceState==='small-window'"),"Small desktop gate did not appear");
  check("Small PC windows hide and disable game controls while keeping the current activity mounted",await player.evaluate("document.querySelector('.vpg-content').hidden&&document.querySelector('.vpg-content').inert&&window.__pcActivity===document.querySelector('.vpp-activity')"));
  await player.command("Emulation.setDeviceMetricsOverride",{width:1440,height:900,mobile:false,deviceScaleFactor:1});
  await until(()=>player.evaluate("document.querySelector('.vpg-root').dataset.deviceState==='ready'"),"PC game did not resume");
  check("Restoring PC window size resumes the same activity",await player.evaluate("window.__pcActivity===document.querySelector('.vpp-activity')&&document.querySelector('.vpp-world').dataset.scene==='day'"));
  await player.evaluate("delete window.__pcActivity");
  const phone=await pageAs("g0",390,844);let writes=0;phone.listen(event=>{if(event.method==="Network.requestWillBeSent"&&event.params.request.method==="POST"&&event.params.request.url.includes('/v2/bub/day1'))writes++;});
  await phone.command("Network.setUserAgentOverride",{userAgent:"Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1",platform:"iPhone"});
  for(const [width,height]of [[390,844],[844,390],[1440,900]]){
    await phone.command("Emulation.setDeviceMetricsOverride",{width,height,mobile:true,deviceScaleFactor:1});await phone.navigate(origin+"/bub-v2/day1");
    await until(()=>phone.evaluate("document.querySelector('.vpg-root')?.dataset.deviceState==='mobile'"),"Phone gameplay was not blocked");
    check(`Phone cannot open gameplay at ${width}×${height}`,await phone.evaluate("document.body.innerText.includes('Your adventure belongs on a PC')&&!document.querySelector('.vpp-live')&&!document.querySelector('.landscape-required[open]')"));
    if(width===390)await phone.screenshot(resolve(output,"pc-only-phone-message.png"));
  }
  check("Blocked phones submit no game actions and cannot create completion receipts",writes===0&&await db.BubV2LearnerDay.countDocuments({userId:"g0"})===0);
  await player.command("Page.bringToFront");await click(player,"Refresh");
  await until(()=>player.evaluate("!document.querySelector('.live-private-region').hidden"),"PC access did not refresh");
  check("PC HUD keeps saved V2 energy and group credits",await player.evaluate("document.querySelector('.vpp-energy strong').textContent.includes('5')&&document.querySelector('.vpp-hud>button:nth-child(2) strong').textContent==='500'"));
}
