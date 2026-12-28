import {resolve} from "node:path";

export async function auditForestDevices({pageAs,origin,check,until,output,db}){
  const phone=await pageAs("g1",390,844);let writes=0;
  phone.listen(event=>{if(event.method==="Network.requestWillBeSent"&&event.params.request.method==="POST"&&event.params.request.url.includes("/api/v2/bub/day1"))writes++;});
  await phone.command("Network.setUserAgentOverride",{userAgent:"Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1",platform:"iPhone"});
  for(const [width,height]of [[390,844],[1440,900]]){
    await phone.command("Emulation.setDeviceMetricsOverride",{width,height,mobile:true,deviceScaleFactor:1});await phone.navigate(origin+"/bub-v2/day1");
    await until(()=>phone.evaluate("document.querySelector('.vpg-root')?.dataset.deviceState==='mobile'"),"Phone game restriction missing");
    check("Connected forest blocks phone gameplay at "+width+"px",await phone.evaluate("!document.querySelector('.vpp-live')&&!document.querySelector('.landscape-required[open]')&&document.body.innerText.includes('Your adventure belongs on a PC')"));
    if(width===390)await phone.screenshot(resolve(output,"forest-phone-blocked.png"));
  }
  const tablet=await pageAs("g2",1440,900);
  await tablet.command("Network.setUserAgentOverride",{userAgent:"Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1",platform:"iPad"});
  await tablet.navigate(origin+"/bub-v2/day1");await until(()=>tablet.evaluate("document.querySelector('.vpg-root')?.dataset.deviceState==='mobile'"),"Tablet restriction missing");
  check("Connected forest blocks tablets even in a PC-sized viewport",await tablet.evaluate("!document.querySelector('.vpp-live')"));
  check("Blocked phone makes no game writes and creates no check-in",writes===0&&await db.BubV2LearnerDay.countDocuments({userId:"g1"})===0&&await db.BubV2LearnerDay.countDocuments({userId:"g2"})===0);
}
