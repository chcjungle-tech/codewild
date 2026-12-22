// Invoked inside the disposable, authenticated V2 browser rehearsal.
export async function auditV2SaveToasts({page,click,until,check}){
  await until(()=>page.evaluate("!!document.querySelector('.bubv2-toast.success')"),"Success toast missing after CC save.");
  check("CC content save shows a green success notification",await page.evaluate("document.querySelector('.bubv2-toast.success').textContent.includes('Content draft saved.')"));
  await click(page,"Dismiss notification");
  check("Save notification can be dismissed",await page.evaluate("!document.querySelector('.bubv2-toast')"));
  await page.evaluate(`(()=>{
    window.__toastQA={nativeFetch:window.fetch,mode:'hold',release:null,postCount:0,failRead:false};
    window.fetch=async function(input,options){const qa=window.__toastQA,url=String(input),post=options?.method==='POST';
      if(url.includes('/v2/bub/day1')&&post&&JSON.parse(options.body||'{}').action==='content-save'){
        qa.postCount++;if(qa.mode==='hold')await new Promise(resolve=>{qa.release=resolve;});
        if(qa.mode==='reject')return new Response(JSON.stringify({error:'Test save rejected. Your draft has not been saved.'}),{status:503,headers:{'Content-Type':'application/json'}});
        const response=await qa.nativeFetch.call(this,input,options);if(qa.mode==='refresh-fail'&&response.ok)qa.failRead=true;return response;
      }
      if(url.includes('/v2/bub/day1')&&!post&&qa.failRead){qa.failRead=false;return new Response(JSON.stringify({error:'Test refresh failed'}),{status:503,headers:{'Content-Type':'application/json'}});}
      return qa.nativeFetch.call(this,input,options);
    };
  })()`);
  try{
    await click(page,"Save content draft");
    await until(()=>page.evaluate("!!__toastQA.release"),"Pending save did not start.");
    check("Pending save does not claim success before the server responds",await page.evaluate("!document.querySelector('.bubv2-toast')"));
    await page.evaluate("__toastQA.mode='reject';__toastQA.release()");
    await until(()=>page.evaluate("!!document.querySelector('.bubv2-toast.error')"),"Failed save toast missing.");
    check("Rejected save shows red feedback and keeps CC content",await page.evaluate("document.querySelector('.bubv2-toast.error').textContent.includes('Test save rejected')&&document.body.innerText.includes('12/12 scenarios complete')"));
    await page.command("Emulation.setDeviceMetricsOverride",{width:320,height:844,mobile:true,deviceScaleFactor:1});
    check("Error notification fits a 320px screen",await page.evaluate("(()=>{const r=document.querySelector('.bubv2-toast').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight;})()"));
    await page.command("Emulation.setDeviceMetricsOverride",{width:1440,height:1050,mobile:false,deviceScaleFactor:1});
    await page.evaluate("__toastQA.mode='refresh-fail'");
    await click(page,"Save content draft");
    await until(()=>page.evaluate("!!document.querySelector('.bubv2-toast.warning')"),"Saved-but-refresh-failed warning missing.");
    check("Confirmed save plus failed refresh gives honest warning without retrying the write",await page.evaluate("document.querySelector('.bubv2-toast.warning').textContent.includes('Saved successfully')&&__toastQA.postCount===2"));
    await page.evaluate("window.fetch=__toastQA.nativeFetch");
    await click(page,"Refresh");
    await until(()=>page.evaluate("!document.querySelector('.bubv2-error')"),"Read recovery failed.");
    await click(page,"Save content draft");
    await until(()=>page.evaluate("!!document.querySelector('.bubv2-toast.success')"),"Retry success missing.");
    const id=await page.evaluate("document.querySelector('.bubv2-toast').dataset.notificationId");
    await click(page,"Save content draft");
    await until(()=>page.evaluate(`document.querySelector('.bubv2-toast.success')?.dataset.notificationId!==${JSON.stringify(id)}&&!!document.querySelector('.bubv2-toast.success')`),"Repeated save notification did not renew.");
    check("Repeated saves renew the same success message",true);
    await page.evaluate("document.querySelector('.bubv2-toast button').focus()");
    await new Promise(resolve=>setTimeout(resolve,5200));
    check("Keyboard focus keeps the notification available for reading",await page.evaluate("!!document.querySelector('.bubv2-toast.success')"));
    await page.evaluate("document.activeElement.blur()");
    await until(()=>page.evaluate("!document.querySelector('.bubv2-toast')"),"Success notification did not auto-dismiss.",8000);
    check("Success notifications automatically close after reading",true);
    await click(page,"Refresh");
    check("Read-only refresh does not generate a save notification",await page.evaluate("!document.querySelector('.bubv2-toast')"));
  }finally{await page.evaluate("if(window.__toastQA){__toastQA.release?.();window.fetch=__toastQA.nativeFetch;delete window.__toastQA;}");}
}
