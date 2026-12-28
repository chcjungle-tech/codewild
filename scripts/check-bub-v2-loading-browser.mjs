import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {resolve} from 'node:path';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import assert from 'node:assert/strict';
import {qaChrome} from './qa-chrome.mjs';

const output=resolve('tmp/v2-responsive-loading');await mkdir(output,{recursive:true});
const bundle=await build({entryPoints:['components/BubV2LoadingScreen.js'],bundle:true,packages:'external',platform:'node',format:'cjs',write:false,loader:{'.js':'jsx'},jsx:'automatic'});
const module={exports:{}};new Function('require','module','exports',bundle.outputFiles[0].text)(createRequire(import.meta.url),module,module.exports);
// No global or route stylesheet and no hydration: exercise first paint itself.
const html='<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body>'+renderToStaticMarkup(React.createElement(module.exports.default))+'</body></html>';
const server=createServer(async(req,res)=>{try{if(req.url==='/'){res.setHeader('Content-Type','text/html; charset=utf-8');res.end(html);}else if(req.url.startsWith('/brand/')||req.url.startsWith('/images/')){const path=resolve('public','.'+req.url);res.setHeader('Content-Type',path.endsWith('.svg')?'image/svg+xml':'image/webp');res.end(await readFile(path));}else{res.statusCode=404;res.end();}}catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(3204,'127.0.0.1',r));let browser;const checks=[];
try{
 browser=await qaChrome({executable:'C:/Program Files/Google/Chrome/Application/chrome.exe',profile:resolve('.data/v2-loading-responsive-chrome')});
 const page=await browser.page({width:1280,height:800,mobile:false});await page.navigate('http://127.0.0.1:3204/');
 for(const [width,height] of [[320,568],[568,320],[1024,600],[1280,800],[1280,1024],[1024,1366],[1920,1080],[3440,1440]]){
  await page.command('Emulation.setDeviceMetricsOverride',{width,height,mobile:false,deviceScaleFactor:1});
  const state=await page.evaluate("(()=>{const root=document.querySelector('.v2-entry-loading'),r=root.getBoundingClientRect(),section=root.querySelector('section').getBoundingClientRect();return {fixed:getComputedStyle(root).position==='fixed',fills:r.x===0&&r.y===0&&r.width===innerWidth&&r.height===innerHeight,centred:Math.abs(section.x+section.width/2-innerWidth/2)<1,contentFits:[...root.querySelectorAll('img,h1,p,.v2-entry-track')].every(e=>{const b=e.getBoundingClientRect();return b.left>=0&&b.right<=innerWidth&&b.top>=0&&b.bottom<=innerHeight;}),externalStyles:document.querySelectorAll('link[rel=stylesheet]').length};})()");
  assert.ok(state.fixed&&state.fills&&state.centred&&state.contentFits&&state.externalStyles===0,`${width}×${height} ${JSON.stringify(state)}`);checks.push(`Loading first paint fits ${width}×${height} without external CSS`);await page.screenshot(resolve(output,`loading-${width}x${height}.png`));
 }
 await page.command('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});assert.equal(await page.evaluate("getComputedStyle(document.querySelector('.v2-entry-track span')).animationName"),'none');checks.push('Loading respects reduced motion');
 await writeFile(resolve(output,'results.json'),JSON.stringify({passed:checks.length,checks,scope:'Static browser verification of the real V2 streamed fallback; gameplay device gate is unchanged.'},null,2));console.log(JSON.stringify({passed:checks.length,output}));
}finally{await browser?.close();server.close();}
