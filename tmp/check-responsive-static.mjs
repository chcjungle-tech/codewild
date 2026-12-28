// Static presentation audit of the actual lobby with current development CSS.
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {resolve} from 'node:path';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import assert from 'node:assert/strict';
import {qaChrome} from '../scripts/qa-chrome.mjs';
const output=resolve('tmp/v2-responsive-preview');await mkdir(output,{recursive:true});
const built=await build({entryPoints:['components/BubV2PlayerJourney.js'],bundle:true,packages:'external',platform:'node',format:'cjs',write:false,alias:{'@':resolve('.')},loader:{'.js':'jsx'},jsx:'automatic'});
const loaded={exports:{}};new Function('require','module','exports',built.outputFiles[0].text)(createRequire(import.meta.url),loaded,loaded.exports);
const browser=await qaChrome({executable:'C:/Program Files/Google/Chrome/Application/chrome.exe',profile:resolve('.data/v2-responsive-preview-chrome')});
let html='';const server=createServer(async(req,res)=>{try{if(req.url==='/'){res.setHeader('Content-Type','text/html; charset=utf-8');res.end(html);}else{const path=resolve('public','.'+req.url.split('?')[0]);res.setHeader('Content-Type',path.endsWith('.svg')?'image/svg+xml':path.endsWith('.webp')?'image/webp':'application/octet-stream');res.end(await readFile(path));}}catch{res.statusCode=404;res.end();}});await new Promise(r=>server.listen(3203,'127.0.0.1',r));
const pause=ms=>new Promise(r=>setTimeout(r,ms));
try{
 const page=await browser.page({width:1440,height:900,mobile:false});
 const props={forest:true,initialScene:'day',user:{_id:'preview',name:'Aarav Patel',role:'GAMER'},detail:{programme:{id:'preview',name:'VOW Day 1'},day:{contentVersion:1,state:'OPEN',learners:[{userId:'preview',contentVersion:1,clockAt:'saved',handbookAckAt:'saved',sodAckAt:'saved'}]},discovery:{discoverySource:'PREDEFINED_7',inductionReady:true,canChoose:true,attempts:[],offeredGenres:['Travel','Food','Gaming','Fitness','Music','Space','Nature'].map(name=>({id:name.toLowerCase(),name}))},enrollments:[{userId:'preview',groupId:'team'}],groups:[{id:'team',name:'Viper Syndicate',members:['preview']}],accounts:[{asset:'ENERGY',subjectType:'LEARNER',subjectId:'preview',balance:5},{asset:'QUESTION_CREDITS',subjectType:'GROUP',subjectId:'team',balance:500}]},fresh:true};
 const markup=renderToStaticMarkup(React.createElement(loaded.exports.default,props));
 const source=await readFile('app/bub-v2/day1/page.js','utf8');const paths=['app/globals.css',...[...source.matchAll(/import "([^"]+\.css)"/g)].map(m=>m[1].startsWith('@/')?resolve(m[1].slice(2)):resolve('app/bub-v2/day1',m[1]))];const css=(await Promise.all(paths.map(p=>readFile(p,'utf8')))).join('\n');
 html='<!doctype html><html><head><style>'+css+'</style></head><body><div class="vpg-root"><div class="vpg-content">'+markup+'</div></div></body></html>';await page.navigate('http://127.0.0.1:3203/');await pause(1000);
 const results=[];
 for(const [width,height] of [[1280,800],[1280,1024],[1024,1366],[2560,1080],[3440,1440],[1024,600]]){
  await page.command('Emulation.setDeviceMetricsOverride',{width,height,mobile:false,deviceScaleFactor:1});await pause(200);
  const state=await page.evaluate("(()=>{const p=document.querySelector('.vwl-profile-trigger').getBoundingClientRect(),c=[...document.querySelectorAll('.vwl-counter')].map(e=>e.getBoundingClientRect());return {profileHeight:p.height,counterHeights:c.map(r=>r.height),fit:p.left>=0&&p.bottom<=innerHeight&&c.every(r=>r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight),separated:p.right+8<=c[0].left,overflow:document.documentElement.scrollWidth>innerWidth||document.documentElement.scrollHeight>innerHeight+1};})()");
  assert.ok(state.profileHeight<=56&&state.counterHeights.every(h=>h>=44&&h<=60)&&state.fit&&state.separated&&!state.overflow,JSON.stringify(state));assert.ok(await page.evaluate("[...document.querySelectorAll('.vfp-node')].every(e=>{const r=e.getBoundingClientRect();return r.x>=0&&r.y>=0&&r.right<=innerWidth&&r.bottom<=innerHeight;})"),`Checkpoint clipped at ${width}x${height}`);results.push({width,height,...state});await page.screenshot(resolve(output,`map-${width}x${height}.png`));await page.evaluate("document.querySelector('.vfm-task-dialog').showModal()");await pause(80);assert.ok(await page.evaluate("(()=>{const r=document.querySelector('.vfm-task-dialog[open]').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight&&document.querySelector('.vpp-activity-scroll').clientHeight>100;})()"));await page.screenshot(resolve(output,`task-${width}x${height}.png`));await page.evaluate("document.querySelector('.vfm-task-dialog').close()");
 }
 await writeFile(resolve(output,'results.json'),JSON.stringify({results,scope:'CSS-only static layout check; no workflow/build rerun.'},null,2));console.log('Compact HUD fits all four PC sizes; click targets stay at least 44px high.');
}finally{await browser.close();server.close();}
