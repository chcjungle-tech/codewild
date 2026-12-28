import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {qaChrome} from '../scripts/qa-chrome.mjs';
const output=resolve('tmp/v2-deep-forest-map');await mkdir(output,{recursive:true});
const browser=await qaChrome({executable:'C:/Program Files/Google/Chrome/Application/chrome.exe',profile:resolve('.data/v2-deep-forest-map-chrome')});
const checks=[],requests=[];const pause=ms=>new Promise(r=>setTimeout(r,ms));
const until=async(fn,message)=>{const end=Date.now()+60000;while(Date.now()<end){if(await fn())return;await pause(120);}throw Error(message);};
const check=(label,value)=>{assert.ok(value,label);checks.push(label);console.log('PASS '+label);};
try{
 const page=await browser.page({width:1440,height:900,mobile:false});page.listen(e=>{if(e.method==='Network.requestWillBeSent')requests.push(e.params.request);});
 await page.command('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
 await page.navigate('http://127.0.0.1:3000/bub-v2/forest-prototype');
 await until(()=>page.evaluate("!!document.querySelector('.vfp-game')"),'Prototype unavailable');
 const click=async(label)=>{const expr=`[...document.querySelectorAll('button')].find(e=>e.getClientRects().length&&!e.disabled&&(e.textContent.trim()===${JSON.stringify(label)}||e.getAttribute('aria-label')===${JSON.stringify(label)}))`;await until(()=>page.evaluate(`!!(${expr})`),'Button unavailable: '+label);await page.evaluate(`(()=>{const e=${expr};e.focus();e.click();})()`);await pause(150);};
 await click('Explore Week 1');await click('Explore Day 1');
 await until(()=>page.evaluate("document.querySelector('.vfp-terrain')?.complete&&document.querySelector('.vfp-terrain')?.naturalWidth>0&&document.fonts.status==='loaded'"),'Terrain unavailable');
 check('New deep-forest terrain is loaded',await page.evaluate("document.querySelector('.vfp-terrain').getAttribute('src')==='/images/vow-v2/deep-forest-overhead-v1.webp'&&document.querySelector('.vfp-terrain').naturalWidth===1536&&document.querySelector('.vfp-terrain').naturalHeight===1024"));
 for(const [width,height]of [[1920,1080],[1440,900],[1280,720],[1024,600]]){
  await page.command('Emulation.setDeviceMetricsOverride',{width,height,mobile:false,deviceScaleFactor:1});await pause(180);
  check(`Top-view map stays aligned and fits ${width}×${height}`,await page.evaluate("(()=>{const m=document.querySelector('.vfp-map').getBoundingClientRect();return Math.abs(m.width/m.height-1.5)<.03&&document.documentElement.scrollWidth<=innerWidth&&document.documentElement.scrollHeight<=innerHeight+1&&document.querySelectorAll('.vfp-node').length===12;})()"));
  await page.screenshot(resolve(output,`deep-forest-map-${width}.png`));
 }
 await click('Preview Discovery');await pause(180);await click('Open research workspace');
 check('Research preview still opens',await page.evaluate("!!document.querySelector('.vfp-research-fields textarea')"));
 check('No client runtime exceptions',page.errors.length===0);
 check('No game API calls or mutations',requests.every(r=>r.method!=='POST'&&!new URL(r.url).pathname.startsWith('/api/')));
 await writeFile(resolve(output,'results.json'),JSON.stringify({passed:checks.length,checks},null,2));console.log(JSON.stringify({passed:checks.length,output}));
}finally{await browser.close();}
