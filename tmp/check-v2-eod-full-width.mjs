import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import assert from 'node:assert/strict';
import {qaChrome} from '../scripts/qa-chrome.mjs';
const output=resolve('tmp/v2-eod-full-width');await mkdir(output,{recursive:true});
const built=await build({entryPoints:['components/BubV2PlayerActivities.js'],bundle:true,packages:'external',platform:'node',format:'cjs',write:false,alias:{'@':resolve('.')},loader:{'.js':'jsx'},jsx:'automatic'});
const loaded={exports:{}};new Function('require','module','exports',built.outputFiles[0].text)(createRequire(import.meta.url),loaded,loaded.exports);
const markup=renderToStaticMarkup(React.createElement(loaded.exports.PlayerEod,{forestTheme:true,user:{_id:'preview',name:'Test Explorer'},detail:{day:{state:'OPEN'},completion:{canEod:true,eods:[]},groups:[],accounts:[]},onDirty:()=>{},onAction:()=>{},onTravel:()=>{}}));
const source=await readFile('app/bub-v2/day1/page.js','utf8');
const paths=['app/globals.css',...Array.from(source.matchAll(/import\s+['"]([^'"]+\.css)['"]/g),m=>m[1].startsWith('@/')?m[1].slice(2):resolve('app/bub-v2/day1',m[1]))];
const css=(await Promise.all(paths.map(p=>readFile(p,'utf8')))).join('\n');
const browser=await qaChrome({executable:'C:/Program Files/Google/Chrome/Application/chrome.exe',profile:resolve('.data/v2-eod-width-chrome')});
try{
 const page=await browser.page({width:1920,height:1080,mobile:false});
 const {frameTree}=await page.command('Page.getFrameTree');
 await page.command('Page.setDocumentContent',{frameId:frameTree.frame.id,html:`<!doctype html><html><head><base href="http://127.0.0.1:3000/"><style>${css}</style></head><body style="margin:0;background:#10281e"><main class="vpp vpp-game-shell vpp-live vff vff-day-open"><div class="vpp-day-scene"><dialog data-task="10" class="vpp-activity vfm-task-dialog vfm-game-frame vfm-task-size-large"><div class="vfm-task-toolbar"><div class="vfm-game-heading"><strong>Back to base camp</strong></div></div><div class="vpp-activity-scroll"><div class="vpp-native-controls bubv2"><section class="bubv2-working-pane">${markup}</section></div></div><footer class="vpp-activity-footer">Your saved forest journey</footer></dialog></div></main></body></html>`});
 await page.evaluate("document.querySelector('dialog').showModal()");
 const results=[];
 for(const [width,height] of [[1920,1080],[1440,900],[1280,720],[1024,600]]){
  await page.command('Emulation.setDeviceMetricsOverride',{width,height,mobile:false,deviceScaleFactor:1});
  const state=await page.evaluate("(()=>{const box=e=>e.getBoundingClientRect(),pane=box(document.querySelector('.bubv2-working-pane')),journal=box(document.querySelector('.vej')),header=box(document.querySelector('.vej-header')),form=box(document.querySelector('.vej-journal')),scroller=document.querySelector('.vpp-activity-scroll');return {modal:box(document.querySelector('dialog')).width,available:pane.width,journal:journal.width,leftGap:Math.abs(journal.left-pane.left),rightGap:Math.abs(journal.right-pane.right),header:header.width,form:form.width,overflow:scroller.scrollWidth>scroller.clientWidth+1};})()");
  assert.ok(state.modal>=width-34&&state.leftGap<2&&state.rightGap<2&&Math.abs(state.header-state.journal)<2&&Math.abs(state.form-state.journal)<2&&!state.overflow,JSON.stringify({width,...state}));
  results.push({width,height,...state});await page.screenshot(resolve(output,`eod-full-width-${width}.png`));
 }
 await writeFile(resolve(output,'results.json'),JSON.stringify(results,null,2));console.log(JSON.stringify({passed:results.length,results}));
}finally{await browser.close();}
