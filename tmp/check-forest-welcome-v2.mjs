// Asset-only composition check using the isolated preview; no gameplay data.
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {qaChrome} from '../scripts/qa-chrome.mjs';
const output=resolve('tmp/v2-forest-welcome-v2');await mkdir(output,{recursive:true});
const browser=await qaChrome({executable:'C:/Program Files/Google/Chrome/Application/chrome.exe',profile:resolve('.data/forest-welcome-v2-chrome')});
const pause=ms=>new Promise(r=>setTimeout(r,ms));
try{
 const page=await browser.page({width:1440,height:900,mobile:false});
 await page.navigate('http://127.0.0.1:3000/bub-v2/forest-prototype');
 for(let i=0;i<150&&!await page.evaluate("!!document.querySelector('.vfp-region')");i++)await pause(200);
 assert.ok(await page.evaluate("!!document.querySelector('.vfp-region')"),'Isolated welcome preview available');
 const css=await readFile('app/bub-v2/day1/player-forest.css','utf8');
 await page.evaluate(`(()=>{document.querySelector('.vfp-page').classList.add('vff');document.querySelector('.vfp-region').classList.add('vfl-region');const style=document.createElement('style');style.textContent=${JSON.stringify(css)};document.head.append(style);})()`);
 const asset=await page.evaluate("new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve({width:image.naturalWidth,height:image.naturalHeight});image.onerror=reject;image.src='/images/vow-v2/deep-forest-welcome-v2.webp';})");
 assert.equal(asset.width,1672);assert.equal(asset.height,941);
 for(const [width,height] of [[1920,1080],[1440,900],[1024,600]]){
  await page.command('Emulation.setDeviceMetricsOverride',{width,height,mobile:false,deviceScaleFactor:1});await pause(180);
  assert.ok(await page.evaluate("getComputedStyle(document.querySelector('.vfl-region')).backgroundImage.includes('deep-forest-welcome-v2.webp')&&document.documentElement.scrollWidth<=innerWidth&&document.documentElement.scrollHeight<=innerHeight+1"));
  await page.screenshot(resolve(output,`welcome-${width}.png`));
 }
 assert.equal(page.errors.length,0);
 await writeFile(resolve(output,'results.json'),JSON.stringify({asset,layouts:[1920,1440,1024],runtimeErrors:page.errors,scope:'Asset-only welcome composition preview with connected stylesheet; no workflow regression rerun.'},null,2));
 console.log('New image loaded; three PC compositions and runtime checks passed.');
}finally{await browser.close();}
