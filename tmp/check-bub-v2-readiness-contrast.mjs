import {readFile,writeFile,mkdir,readdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import {build} from 'esbuild';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import assert from 'node:assert/strict';
import {qaChrome} from '../scripts/qa-chrome.mjs';
const out=resolve('tmp/bub-v2-readiness-contrast');await mkdir(out,{recursive:true});
const bundle=await build({entryPoints:['components/BubV2Guidance.js'],bundle:true,packages:'external',platform:'node',format:'cjs',write:false,alias:{'@':resolve('.')},loader:{'.js':'jsx'},jsx:'automatic'});
const module={exports:{}};new Function('require','module','exports',bundle.outputFiles[0].text)(createRequire(import.meta.url),module,module.exports);
const markup=renderToStaticMarkup(React.createElement(module.exports.BubV2Readiness,{issues:Array.from({length:15},(_,i)=>`Required content item ${i+1}`)}));
const files=(await readdir('.next/static/css')).filter(x=>x.endsWith('.css'));
const css=(await Promise.all(files.map(x=>readFile('.next/static/css/'+x,'utf8')))).join('\n')+'\n'+await readFile('app/bub-v2/day1/workspace.css','utf8');
await writeFile(out+'/fixture.html',`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head><body class="jungle-world"><main class="bubv2" style="padding:24px;min-height:100vh"><section class="bubv2-staff-workspace"><h3>Review and approve</h3>${markup}</section></main></body></html>`);
const browser=await qaChrome({executable:'C:/Program Files/Google/Chrome/Application/chrome.exe',profile:resolve('.data/v2-readiness-contrast-chrome')});
const results=[];
try{for(const width of [1440,390,320]){
 const page=await browser.page({width,height:550,mobile:width<600});await page.navigate(pathToFileURL(out+'/fixture.html').href);
 for(let i=0;i<50&&!await page.evaluate("!!document.querySelector('.bubv2-readiness-summary')");i++)await new Promise(r=>setTimeout(r,100));
 const result=await page.evaluate(`(()=>{const box=document.querySelector('.bubv2-readiness-summary'),span=box.querySelector('span'),button=box.querySelector('button');const rgb=value=>value.match(/[\\d.]+/g).slice(0,3).map(Number);const luminance=value=>rgb(value).map(x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4}).reduce((sum,x,i)=>sum+x*[.2126,.7152,.0722][i],0);const bg=getComputedStyle(box).backgroundColor;const contrast=el=>{const a=luminance(getComputedStyle(el).color),b=luminance(bg);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)};return {background:bg,text:getComputedStyle(span).color,button:getComputedStyle(button).color,textContrast:contrast(span),buttonContrast:contrast(button),fits:document.documentElement.scrollWidth<=innerWidth}})()`);
 assert.ok(result.textContrast>=4.5&&result.buttonContrast>=4.5,`Readable text at ${width}px`);assert.ok(result.fits,`No overflow at ${width}px`);
 await page.evaluate("document.querySelector('.bubv2-readiness-summary button').focus()");
 await page.screenshot(out+`/warning-${width}.png`);results.push({width,...result});
}await writeFile(out+'/results.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results));}finally{await browser.close();}
