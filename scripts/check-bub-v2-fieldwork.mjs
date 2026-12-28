import {resolve} from "node:path";

export async function auditV2FieldScene({player,name,selector,until,check,output}){
  await until(()=>player.evaluate(`!!document.querySelector(${JSON.stringify(selector)})&&document.querySelector(${JSON.stringify(selector)}).getClientRects().length>0`),`${name} scene did not open`);
  for(const [width,height]of [...(process.argv.includes('--forest-polish')?[[1920,1080]]:[]),[1440,900],[1280,720],[1024,600]]){
    await player.command("Emulation.setDeviceMetricsOverride",{width,height,mobile:false,deviceScaleFactor:1});
    await until(()=>player.evaluate("document.querySelector('.vpg-root').dataset.deviceState==='ready'"),"PC scene did not resume");
    check(`${name} fits ${width}×${height} with an accessible activity scroll area`,await player.evaluate("document.documentElement.scrollWidth<=innerWidth&&document.documentElement.scrollHeight<=innerHeight+1&&document.querySelector('.vpp-activity-scroll').clientHeight>80"));
    await player.screenshot(resolve(output,`p3-${name.toLowerCase().replaceAll(' ','-')}-${width}.png`));
  }
  await player.command("Emulation.setDeviceMetricsOverride",{width:1440,height:900,mobile:false,deviceScaleFactor:1});
}
