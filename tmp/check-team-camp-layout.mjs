import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import assert from 'node:assert/strict';
import {qaChrome} from '../scripts/qa-chrome.mjs';
const output=resolve('tmp/v2-team-camp-preview');await mkdir(output,{recursive:true});
const built=await build({stdin:{contents:"export {default as Camp} from './components/BubV2TeamCamp.js';export {PlayerPopup as Popup} from './components/BubV2PlayerScenery.js';",resolveDir:resolve('.')},bundle:true,packages:'external',platform:'node',format:'cjs',write:false,alias:{'@':resolve('.')},loader:{'.js':'jsx'},jsx:'automatic'});
const loaded={exports:{}};new Function('require','module','exports',built.outputFiles[0].text)(createRequire(import.meta.url),loaded,loaded.exports);
const team={name:'Viper Syndicate',commanderName:'Commander Vikramaditya',credits:{balance:500},members:['Aarav Patel','Priya Sharma','Rohan Gupta','Ananya Reddy','Kabir Khan'].map((name,i)=>({id:'g'+i,name,energy:5,checkpoint:i===0?'Discovery':'Not checked in'}))};
const markup=renderToStaticMarkup(React.createElement(loaded.exports.Popup,{forest:true,title:'Team Camp'},React.createElement(loaded.exports.Camp,{team,userId:'g0'})));
const pageSource=await readFile('app/bub-v2/day1/page.js','utf8'),files=['app/globals.css','app/bub-v2/player-prototype/prototype.css',...Array.from(pageSource.matchAll(/import "\.\/(.+\.css)"/g),m=>'app/bub-v2/day1/'+m[1])];
const css=(await Promise.all(files.map(f=>readFile(f,'utf8')))).join('\n');
const browser=await qaChrome({executable:'C:/Program Files/Google/Chrome/Application/chrome.exe',profile:resolve('.data/v2-team-camp-preview-chrome')});
try{const page=await browser.page({width:1440,height:900,mobile:false}),{frameTree}=await page.command('Page.getFrameTree');
 await page.command('Page.setDocumentContent',{frameId:frameTree.frame.id,html:'<!doctype html><html><head><style>'+css+'</style></head><body style="margin:0;background:#10281e"><main class="vpp-game-shell vpp-live vff">'+markup+'</main></body></html>'});await page.evaluate("document.querySelector('dialog').showModal()");
 for(const [width,height]of [[1920,1080],[1440,900],[1280,720],[1024,600]]){await page.command('Emulation.setDeviceMetricsOverride',{width,height,mobile:false,deviceScaleFactor:1});
  const result=await page.evaluate("(()=>{const d=document.querySelector('dialog'),r=d.getBoundingClientRect(),f=d.querySelector('.vtc-footer').getBoundingClientRect(),l=d.querySelector('.vtc-roster');return {fit:r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight&&f.bottom<=r.bottom&&d.scrollWidth<=d.clientWidth+1,listHeight:l.clientHeight};})()");assert.ok(result.fit&&result.listHeight>90,JSON.stringify({width,height,...result}));await page.screenshot(resolve(output,`team-camp-${width}.png`));console.log(JSON.stringify({width,height,...result}));}
}finally{await browser.close();}
