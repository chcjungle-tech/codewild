// Browser-engine regression for tab/app switching, using disposable sessions.
export async function auditV2ForegroundResume({page,role,until,check,draftSelector}) {
  await page.command("Page.bringToFront");
  await until(()=>page.evaluate("document.querySelector('.live-private-region')?.hidden===false&&!document.querySelector('.bubv2-heading button')?.disabled"),`${role} workspace did not settle`);
  await page.evaluate(`(()=>{
    const a=window.__v2Resume={nativeFetch:window.fetch,visibility:Object.getOwnPropertyDescriptor(document,'visibilityState'),hidden:Object.getOwnPropertyDescriptor(document,'hidden'),state:'visible',hold:true,waiters:[],reads:0,fail:false,flashed:false,region:document.querySelector('.live-private-region'),draft:document.querySelector(${JSON.stringify(draftSelector||"[data-no-draft]")})};
    a.draftValue=a.draft?.value;
    a.observe=new MutationObserver(()=>{if(a.region.hidden||document.querySelector('.vpp-access-ended'))a.flashed=true;});
    a.observe.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden']});
    Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>a.state});
    Object.defineProperty(document,'hidden',{configurable:true,get:()=>a.state==='hidden'});
    window.fetch=async function(input,options){
      const url=typeof input==='string'?input:input.url||String(input);
      if(url.includes('/v2/bub/day1')&&(!options?.method||options.method==='GET')){
        a.reads++;if(a.hold)await new Promise(resolve=>a.waiters.push(resolve));
        if(a.fail){a.fail=false;return new Response(JSON.stringify({error:'Synthetic resume read failure'}),{status:503,headers:{'Content-Type':'application/json'}});}
      }
      return a.nativeFetch.call(window,input,options);
    };
    a.switch=()=>{a.state='hidden';document.dispatchEvent(new Event('visibilitychange'));a.state='visible';document.dispatchEvent(new Event('visibilitychange'));window.dispatchEvent(new Event('focus'));};
    a.switch();
  })()`);
  try {
    await until(()=>page.evaluate("window.__v2Resume.reads>0"),`${role} did not check for updates after returning`);
    check(`${role}: slow resume read keeps the verified workspace usable`,await page.evaluate("!__v2Resume.region.hidden&&!document.querySelector('.vpp-access-ended')&&!document.querySelector('.bubv2-heading button').disabled"));
    await page.evaluate("for(let i=0;i<5;i++){window.dispatchEvent(new Event('blur'));window.dispatchEvent(new Event('focus'));}");
    check(`${role}: repeated app focus does not overlap resume requests`,await page.evaluate("__v2Resume.reads===1"));
    await page.evaluate("__v2Resume.hold=false;__v2Resume.waiters.splice(0).forEach(resolve=>resolve());");
    await until(()=>page.evaluate("!__v2Resume.region.hidden&&!document.querySelector('.bubv2-heading button').disabled"),`${role} did not resume silently`);
    check(`${role}: tab switching never flashes the access/loading screen`,await page.evaluate("!__v2Resume.flashed"));
    if(draftSelector)check(`${role}: unsaved draft and input stay mounted across tab switches`,await page.evaluate(`__v2Resume.draft===document.querySelector(${JSON.stringify(draftSelector)})&&__v2Resume.draft.value===__v2Resume.draftValue`));
    // Wait for the first successful read to finish before starting a new one.
    await until(()=>page.evaluate("!document.querySelector('[role=alert]')"),`${role} first read failed`);
    await new Promise(resolve=>setTimeout(resolve,250));
    await page.evaluate("__v2Resume.fail=true;window.dispatchEvent(new Event('focus'));");
    await until(()=>page.evaluate("document.body.textContent.includes('Synthetic resume read failure')"),`${role} synthetic read failure was not observed`);
    check(`${role}: a temporary server failure keeps the current screen and draft`,await page.evaluate("!__v2Resume.region.hidden&&!document.querySelector('.vpp-access-ended')&&(!__v2Resume.draft||__v2Resume.draft.value===__v2Resume.draftValue)"));
    await page.evaluate("window.dispatchEvent(new Event('focus'));");
    await until(()=>page.evaluate("!document.body.textContent.includes('Synthetic resume read failure')"),`${role} did not recover without a reload`);
    check(`${role}: resume errors recover automatically without reloading`,true);
    await page.evaluate("__v2Resume.observe.disconnect();window.dispatchEvent(new Event('pagehide'));");
    await until(()=>page.evaluate("__v2Resume.region.hidden"),`${role} navigation did not hide private content`);
    await page.evaluate("window.dispatchEvent(new Event('pageshow'));");
    await until(()=>page.evaluate("!__v2Resume.region.hidden"),`${role} history restoration did not recover automatically`);
    check(`${role}: history navigation still revalidates private access`,true);
  } finally {
    await page.evaluate("(()=>{const a=window.__v2Resume;a.hold=false;a.waiters.splice(0).forEach(resolve=>resolve());a.observe.disconnect();window.fetch=a.nativeFetch;for(const [key,descriptor]of [['visibilityState',a.visibility],['hidden',a.hidden]]){if(descriptor)Object.defineProperty(document,key,descriptor);else delete document[key];}delete window.__v2Resume;})()");
  }
}
