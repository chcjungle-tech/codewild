// Asset composition check only; uses the isolated preview, no college data.
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {qaChrome} from '../scripts/qa-chrome.mjs';
const output=resolve('tmp/v2-forest-week-background');await mkdir(output,{recursive:true});
const browser=await qaChrome({executable:'C:/Program Files/Google/Chrome/Application/chrome.exe',profile:resolve('.data/forest-week-background-chrome')});
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn){for(let i=0;i<200;i++){if(await fn())return;await pause(150);}throw Error('Preview did not settle');}
try{
 const page=await browser.page({width:1440,height:900,mobile:false});
 await page.navigate('http://127.0.0.1:3000/bub-v2/forest-prototype');
 await until(()=>page.evaluate("!!document.querySelector('.vfp-region')&&Object.keys(document.querySelector('.vfp-primary')||{}).some(k=>k.startsWith('__reactProps'))"));
 const css=await readFile('app/bub-v2/day1/player-forest.css','utf8');
 await page.evaluate(`(()=>{document.querySelector('.vfp-page').classList.add('vff');document.querySelector('.vfp-region').classList.add('vfl-region');const style=document.createElement('style');style.textContent=${JSON.stringify(css)};document.head.append(style);})()`);
 const welcome=await page.evaluate("getComputedStyle(document.querySelector('.vfl-region')).backgroundImage");
 await page.evaluate("document.querySelector('.vfp-primary').click()");
 await until(()=>page.evaluate("!!document.querySelector('.vfp-week')&&!document.querySelector('.vfp-canopy.is-changing')"));
 await page.evaluate("document.querySelector('.vfp-week').classList.add('vfl-week')");
 assert.equal(await page.evaluate("getComputedStyle(document.querySelector('.vfl-week')).backgroundImage"),welcome);
 await page.evaluate("new Promise((r,j)=>{const i=new Image();i.onload=r;i.onerror=j;i.src='/images/vow-v2/deep-forest-welcome-v2.webp';})");
 for(const [width,height] of [[1920,1080],[1440,900],[1024,600]]){
  await page.command('Emulation.setDeviceMetricsOverride',{width,height,mobile:false,deviceScaleFactor:1});await pause(200);
  assert.ok(await page.evaluate("document.documentElement.scrollWidth<=innerWidth&&document.documentElement.scrollHeight<=innerHeight+1&&[...document.querySelectorAll('.vfp-day')].every(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight;})"));
  await page.screenshot(resolve(output,`week-${width}.png`));
 }
 await page.evaluate("document.querySelector('[aria-label=\"Explore Day 1\"]').click()");
 await until(()=>page.evaluate("!!document.querySelector('.vfp-terrain')&&!document.querySelector('.vfp-canopy.is-changing')"));
 assert.equal(await page.evaluate("document.querySelector('.vfp-terrain').getAttribute('src')"),'/images/vow-v2/deep-forest-overhead-v1.webp');
 assert.equal(page.errors.length,0);
 await writeFile(resolve(output,'results.json'),JSON.stringify({matchingWelcomeAndWeek:true,layouts:[1920,1440,1024],dayOneMapUnchanged:true,runtimeErrors:page.errors,scope:'Asset-only isolated preview with connected CSS; no workflow regression rerun.'},null,2));
 console.log('Matching welcome/Week artwork; three PC layouts, Day 1 map and runtime checks passed.');
}finally{await browser.close();}
