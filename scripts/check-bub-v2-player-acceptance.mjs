// Local P5 gate. Child harnesses provision disposable databases; no real batch is reset.
import {spawn} from 'node:child_process';
import {mkdir,readFile,writeFile,open} from 'node:fs/promises';
import {resolve} from 'node:path';

const resume=process.argv.find(arg=>arg.startsWith('--resume='))?.slice(9);
const directory=resume?resolve(resume):resolve('tmp',`v2-player-acceptance-${new Date().toISOString().replaceAll(/[:.]/g,'-')}`);
await mkdir(directory,{recursive:true});
const report=resume?JSON.parse(await readFile(resolve(directory,'results.json'),'utf8')):{startedAt:new Date().toISOString(),status:'RUNNING',scope:'Local automated acceptance only; disposable data. No deployment or real-batch approval.',build:process.argv.includes('--skip-build')?'Previously built .next-check reused':'Fresh production build',stages:[],manualChecks:['Hosted sign-in and environment configuration','Physical PC and human screen-reader review','CC-approved batch content, schedule, roster and reward policy']};
if(resume){report.previousRuns=[...(report.previousRuns||[]),{status:report.status,finishedAt:report.finishedAt,error:report.error}];report.status='RUNNING';delete report.error;delete report.finishedAt;console.log('Resuming only unfinished stages. Use only while the application build and product source are unchanged.');}
const save=()=>writeFile(resolve(directory,'results.json'),JSON.stringify(report,null,2));
const pkg=JSON.parse(await readFile('package.json','utf8'));
const v2Args=pkg.scripts['test:v2:day1'].split(' ').slice(1);
const stages=[
  ...(!(process.argv.includes('--skip-build')||resume&&report.build.startsWith('Previously'))?[
    ['prepare',['scripts/prepare-lab.mjs']],
    ['build',['node_modules/next/dist/bin/next','build','--webpack']]
  ]:[]),
  ['v2-regression',v2Args],
  ['v1-day1-regression',['scripts/check-day-one.mjs']],
  ['advance-scheduled-ui',['scripts/check-bub-v2-workspace-browser.mjs','--advance',`--output-dir=${directory}/advance`]],
  ['arrival-discovery-break',['scripts/check-bub-v2-workspace-browser.mjs','--predefined','--boarding','--fieldwork',`--output-dir=${directory}/arrival`]],
  ['forest-practice-daily',['scripts/check-bub-v2-workspace-browser.mjs','--phase5','--fieldwork','--pc-shell',`--output-dir=${directory}/daily`]],
  ['quest-eod-rewards',['scripts/check-bub-v2-workspace-browser.mjs','--phase8','--fieldwork',`--output-dir=${directory}/eod`]],
  ['tenant-password-navigation',['scripts/check-bub-v2-tenant-http.mjs','--ui-phase1']]
];
console.log(`P5 acceptance evidence: ${directory}`);
await save();
try{
  for(const [name,args]of stages){
    const previous=report.stages.find(row=>row.name===name);
    if(previous?.status==='PASSED'){console.log(`Previously passed: ${name}`);continue;}
    const row={name,status:'RUNNING',startedAt:new Date().toISOString(),log:resolve(directory,`${name}.log`)};
    if(previous){row.previousAttempts=[...(previous.previousAttempts||[]),{...previous,previousAttempts:undefined}];report.stages[report.stages.indexOf(previous)]=row;row.log=resolve(directory,`${name}-retry-${row.previousAttempts.length}.log`);}else report.stages.push(row);
    await save();console.log(`Starting ${name}`);
    const log=await open(row.log,'w');
    try{
      const child=spawn(process.execPath,['--use-system-ca',...args],{windowsHide:true,env:{...process.env,CODEWILD_BUILD_CHECK:'1'},stdio:['ignore',log.fd,log.fd]});
      row.exitCode=await new Promise((resolve,reject)=>{child.once('error',reject);child.once('exit',code=>resolve(code??1));});
    }catch(error){row.status='FAILED';row.error=error.message;row.finishedAt=new Date().toISOString();throw error;}
    finally{await log.close();}
    row.finishedAt=new Date().toISOString();row.status=row.exitCode===0?'PASSED':'FAILED';await save();
    console.log(`${row.status}: ${name}`);
    if(row.status==='FAILED')throw new Error(`${name} failed. See ${row.log}`);
  }
  report.status='PASSED';
}catch(error){report.status='FAILED';report.error=error.message;console.error(error.message);process.exitCode=1;}
finally{report.finishedAt=new Date().toISOString();await save();console.log(`Report: ${resolve(directory,'results.json')}`);}
