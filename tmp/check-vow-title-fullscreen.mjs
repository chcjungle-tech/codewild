// Presentation-only check of the actual component markup and development CSS.
// Isolated unauthenticated browser; no actions or real college data.
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import assert from 'node:assert/strict';
import {qaChrome} from '../scripts/qa-chrome.mjs';
const output=resolve('tmp/v2-title-fullscreen');await mkdir(output,{recursive:true});
const built=await build({entryPoints:['components/BubV2PlayerJourney.js'],bundle:true,packages:'external',platform:'node',format:'cjs',write:false,alias:{'@':resolve('.')},loader:{'.js':'jsx'},jsx:'automatic'});
const loaded={exports:{}};new Function('require','module','exports',built.outputFiles[0].text)(createRequire(import.meta.url),loaded,loaded.exports);
const browser=await qaChrome({executable:'C:/Program Files/Google/Chrome/Application/chrome.exe',profile:resolve('.data/v2-title-fullscreen-chrome')});
const pause=ms=>new Promise(r=>setTimeout(r,ms));
try{
 const page=await browser.page({width:1440,height:900,mobile:false});
 await page.navigate('http://127.0.0.1:3000/bub-v2/day1');
 for(let i=0;i<200&&!await page.evaluate("!!document.querySelector('.bubv2-signin')");i++)await pause(150);
 assert.ok(await page.evaluate("!!document.querySelector('.bubv2-signin')"),'Owned browser stays unauthenticated');
 const markup=renderToStaticMarkup(React.createElement(loaded.exports.default,{forest:true,user:{_id:'preview',name:'Explorer',role:'GAMER'},workspace:{college:{name:'VOW visual preview'},cohort:{name:'PC edition'}},list:[],fresh:true}));
 const styles=await page.evaluate("[...document.querySelectorAll('link[rel=stylesheet]')].map(e=>'<link rel=\"stylesheet\" href=\"'+e.href+'\">').join('')");
 const html='<!doctype html><html><head><base href="http://127.0.0.1:3000/">'+styles+'</head><body><div class="vpg-root"><div class="vpg-content">'+markup+'</div></div></body></html>';
 page.listen(event=>{if(event.method==='Fetch.requestPaused')void page.command('Fetch.fulfillRequest',{requestId:event.params.requestId,responseCode:200,responseHeaders:[{name:'Content-Type',value:'text/html; charset=utf-8'}],body:Buffer.from(html).toString('base64')});});
 await page.command('Fetch.enable',{patterns:[{urlPattern:'http://127.0.0.1:3000/__vow_title_visual',resourceType:'Document',requestStage:'Request'}]});
 await page.navigate('http://127.0.0.1:3000/__vow_title_visual');await pause(300);
 for(let i=0;i<100&&!await page.evaluate("getComputedStyle(document.querySelector('.vff-title-open')).backgroundImage.includes('deep-forest-title-v3.webp')");i++)await pause(100);
 await page.evaluate("new Promise((r,j)=>{const i=new Image();i.onload=()=>r(true);i.onerror=()=>j(Error('Image failed'));i.src='/images/vow-v2/deep-forest-title-v3.webp';})");
 const checks=[];
 for(const [width,height] of [[1920,1080],[1440,900],[1024,600]]){
  await page.command('Emulation.setDeviceMetricsOverride',{width,height,mobile:false,deviceScaleFactor:1});await pause(200);
  const state=await page.evaluate("(()=>{const root=document.querySelector('.vff-title-open'),world=root.querySelector('.vpp-world'),r=root.getBoundingClientRect(),w=world.getBoundingClientRect(),p=root.querySelector('.vfl-play-button').getBoundingClientRect();return {image:getComputedStyle(root).backgroundImage,edge:r.x===0&&r.y===0&&r.width===innerWidth&&r.height===innerHeight,world:w.x===0&&w.y===0&&w.width===innerWidth&&w.height===innerHeight,frame:getComputedStyle(world).borderTopWidth,play:p.top>=0&&p.bottom<=innerHeight,overflow:document.documentElement.scrollWidth>innerWidth||document.documentElement.scrollHeight>innerHeight+1};})()");
  assert.ok(state.image.includes('deep-forest-title-v3.webp'));assert.ok(state.edge&&state.world&&state.play&&!state.overflow,JSON.stringify(state));assert.equal(state.frame,'0px');
  checks.push({width,height,...state});await page.screenshot(resolve(output,`title-${width}.png`));
 }
 await writeFile(resolve(output,'results.json'),JSON.stringify({checks,scope:'Actual component static markup with current development styles; layout/image check only, no hydrated workflow or production build rerun.'},null,2));
 console.log('New forest loaded edge-to-edge with no frame at all three PC sizes.');
}finally{await browser.close();}
