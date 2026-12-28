import {readFile,writeFile} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {qaChrome} from '../scripts/qa-chrome.mjs';
const root=resolve('.'),pagePath=resolve('app/bub-v2/day1/page.js');
const source=await readFile(pagePath,'utf8');
const cssPaths=[resolve('app/globals.css'),...[...source.matchAll(/import\s+["']([^"']+\.css)["']/g)].map(match=>match[1].startsWith('@/')?resolve(root,match[1].slice(2)):resolve(dirname(pagePath),match[1]))];
const css=(await Promise.all(cssPaths.map(path=>readFile(path,'utf8')))).join('\n');
const file=resolve('tmp/v2-inbox-contrast.html');
await writeFile(file,`<!doctype html><meta charset="utf-8"><style>${css}</style><main class="vpp vpp-live vpp-game-shell vff vff-day-open"><header class="vpp-topbar bubv2-heading"><div class="vpp-account"><div class="v2-inbox-root"><dialog open class="v2-inbox-dialog"><section class="v2-inbox-reader"><button class="v2-inbox-open-task">Open related activity</button></section></dialog></div></div></header></main>`);
const browser=await qaChrome({executable:'C:/Program Files/Google/Chrome/Application/chrome.exe',profile:resolve('.data/v2-inbox-contrast-chrome')});
try{const page=await browser.page({width:1440,height:900,mobile:false});await page.navigate(pathToFileURL(file).href);for(let i=0;i<50&&!await page.evaluate("!!document.querySelector('.v2-inbox-open-task')");i++)await new Promise(resolve=>setTimeout(resolve,100));const colors=await page.evaluate("(()=>{const style=getComputedStyle(document.querySelector('.v2-inbox-open-task'));return {color:style.color,background:style.backgroundColor}})()");assert.equal(colors.color,'rgb(20, 39, 27)');assert.equal(colors.background,'rgb(234, 215, 125)');console.log(JSON.stringify({passed:true,colors}));}finally{await browser.close();}
