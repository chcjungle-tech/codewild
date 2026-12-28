import {spawn} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {qaChrome} from '../scripts/qa-chrome.mjs';
const cwd=resolve('.local-backups/pilot-regression-fix-check'),out=resolve('tmp/vow-welcome-preview');await mkdir(out,{recursive:true});
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','dev','--webpack','--hostname','127.0.0.1','--port','3197'],{cwd,windowsHide:true,env:{...process.env,TENANCY_ENABLED:'true',CODEWILD_BUILD_CHECK:'1'},stdio:['ignore','pipe','pipe']});
let logs='',browser;server.stdout.on('data',b=>logs+=b);server.stderr.on('data',b=>logs+=b);
async function until(fn,label,ms=90000){const end=Date.now()+ms;while(Date.now()<end){if(await fn())return;await new Promise(r=>setTimeout(r,250));}throw Error(label);}
let passed=0;function check(label,value){assert.ok(value,label);console.log('PASS '+label);passed++;}
try{
 await until(()=>logs.includes('Ready'),'Preview server did not start.');
 const response=await fetch('http://127.0.0.1:3197/gamer/dashboard');check('Public welcome route returns HTTP 200',response.status===200);const html=await response.text();check('Welcome and Coming soon are rendered on the server',html.includes('vow-welcome-title')&&html.includes('Coming soon'));
 browser=await qaChrome({executable:'C:/Program Files/Google/Chrome/Application/chrome.exe',profile:resolve(out,'chrome')});
 const page=await browser.page({width:1440,height:1000,mobile:false});await page.navigate('http://127.0.0.1:3197/gamer/dashboard');await until(()=>page.evaluate("!!document.querySelector('#vow-welcome-title')"),'Welcome not rendered');await page.evaluate('document.fonts.ready');
 for(const width of [1440,768,390,320]){await page.command('Emulation.setDeviceMetricsOverride',{width,height:width<600?900:1000,mobile:width<600,deviceScaleFactor:1});await new Promise(r=>setTimeout(r,850));check('Welcome fits '+width+'px',await page.evaluate('document.documentElement.scrollWidth<=innerWidth'));check('Artwork loads at '+width+'px',await page.evaluate("Array.from(document.querySelectorAll('main img')).every(i=>i.complete&&i.naturalWidth>0)"));await page.screenshot(resolve(out,'welcome-'+width+'.png'));}
 await page.command('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});check('Reduced motion stops decorative animations',await page.evaluate("Array.from(document.querySelectorAll('main *')).every(e=>getComputedStyle(e).animationName==='none')"));
 check('Public welcome stays available in portrait without a game rotation prompt',await page.evaluate("!document.querySelector('.landscape-required').open&&document.querySelector('[data-vow-welcome]').getBoundingClientRect().height>0"));
 check('Original forest background and VOW identity are displayed',await page.evaluate("getComputedStyle(document.querySelector('[data-vow-welcome]')).backgroundImage.includes('vow-login-wilderness-v1.webp')&&document.querySelector('#vow-welcome-title').textContent==='VOW'&&document.body.textContent.includes('Voyage of Wilderness')"));
 check('No client runtime errors',page.errors.length===0);await writeFile(resolve(out,'results.json'),JSON.stringify({passed},null,2));console.log(JSON.stringify({passed,out}));
}finally{await writeFile(resolve(out,'server.log'),logs);await browser?.close();server.kill();}
