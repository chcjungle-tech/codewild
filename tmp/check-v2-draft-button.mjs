import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import assert from 'node:assert/strict';
import {qaChrome} from '../scripts/qa-chrome.mjs';
const output=resolve('tmp/v2-draft-button');await mkdir(output,{recursive:true});
const built=await build({entryPoints:['components/BubV2DiscoveryPanel.js'],bundle:true,packages:'external',platform:'node',format:'cjs',write:false,alias:{'@':resolve('.')},loader:{'.js':'jsx'},jsx:'automatic'});
const loaded={exports:{}};new Function('require','module','exports',built.outputFiles[0].text)(createRequire(import.meta.url),loaded,loaded.exports);
const markup=renderToStaticMarkup(React.createElement(loaded.exports.BubV2DiscoveryEvidence,{attempt:{userId:'preview',draftVersion:1,draft:{conversationUrl:'',findings:''}},expired:false,busy:false}));
const pageSource=await readFile('app/bub-v2/day1/page.js','utf8');
const files=['app/globals.css',...Array.from(pageSource.matchAll(/import "\.\/(.+\.css)"/g),m=>'app/bub-v2/day1/'+m[1])];
const css=(await Promise.all(files.map(f=>readFile(f,'utf8')))).join('\n');
const browser=await qaChrome({executable:'C:/Program Files/Google/Chrome/Application/chrome.exe',profile:resolve('.data/v2-draft-button-chrome')});
try{
 const page=await browser.page({width:1440,height:900,mobile:false});
 const {frameTree}=await page.command('Page.getFrameTree');
 await page.command('Page.setDocumentContent',{frameId:frameTree.frame.id,html:'<!doctype html><html><head><style>'+css+'</style></head><body style="margin:0;background:#10281e"><main class="vpp-game-shell vpp-live vff" style="padding:24px"><div class="vfm-game-frame"><div class="vpp-native-controls">'+markup+'</div></div></main></body></html>'});
 const results=[];
 for(const width of [1920,1440,1280,1024]){
  await page.command('Emulation.setDeviceMetricsOverride',{width,height:900,mobile:false,deviceScaleFactor:1});
  const state=await page.evaluate("(()=>{const b=document.querySelector('.bubv2-actions button'),svg=b.querySelector('svg'),t=[...b.childNodes].find(n=>n.nodeType===Node.TEXT_NODE&&n.textContent.trim()),r=document.createRange();r.selectNodeContents(t);const a=svg.getBoundingClientRect(),z=r.getBoundingClientRect(),box=b.getBoundingClientRect();return {offset:Math.abs((Math.min(a.left,z.left)+Math.max(a.right,z.right))/2-(box.left+box.width/2)),iconMargin:getComputedStyle(svg).marginLeft,justify:getComputedStyle(b).justifyContent};})()");
  assert.ok(state.offset<=2&&state.iconMargin==='0px'&&state.justify==='center',JSON.stringify(state));results.push({width,...state});
 }
 await writeFile(resolve(output,'results.json'),JSON.stringify(results,null,2));await page.screenshot(resolve(output,'draft-centered.png'));console.log(JSON.stringify({passed:results.length,results}));
}finally{await browser.close();}
