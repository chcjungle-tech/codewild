import {spawn,spawnSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
const env={...process.env,GIT_TERMINAL_PROMPT:'0'};
function read(args){const r=spawnSync('git',args,{env,encoding:'utf8',windowsHide:true,maxBuffer:2*1024*1024});if(r.status)throw Error(r.stderr||'Git read failed');return r.stdout.trim();}
const planned=spawnSync(process.execPath,['tmp/plan-git-transfer.mjs'],{encoding:'utf8',windowsHide:true,maxBuffer:2*1024*1024});
if(planned.status)throw Error('Cannot plan Git history transfer');
const plan=JSON.parse(planned.stdout),stage='refs/heads/codex/transfer-v2-day1';
const config=['-c','credential.interactive=never','-c','http.postBuffer=524288000','-c','http.version=HTTP/1.1'];
function status(phase,details={}){const value={at:new Date().toISOString(),phase,...details};writeFileSync('tmp/codewild-push-status.json',JSON.stringify(value,null,2));console.log(JSON.stringify(value));}
async function push(refs){await new Promise((resolve,reject)=>{const p=spawn('git',[...config,'push','--no-progress','--atomic','codewild',...refs],{env,windowsHide:true,stdio:'inherit'});p.on('error',reject);p.on('close',code=>code===0?resolve():reject(Error('Git push failed with exit code '+code)));});}
try{
 if(read(['rev-parse','main'])!==plan.tip||read(['rev-parse','karun'])!==plan.tip)throw Error('Local branches differ from planned tip');
 const remoteStage=read([...config,'ls-remote','--heads','codewild',stage]).split(/\s+/)[0];
 let completed=remoteStage?plan.batches.findIndex(b=>b.sha===remoteStage):-1;
 if(remoteStage&&completed<0)throw Error('Unexpected temporary transfer branch; preserving it');
 for(let i=completed+1;i<plan.batches.length-1;i++){
  const batch=plan.batches[i];status('uploading-history-batch',{batch:i+1,total:plan.batches.length,sha:batch.sha,MiB:batch.MiB});
  await push([batch.sha+':'+stage]);status('history-batch-accepted',{batch:i+1,sha:batch.sha});
 }
 status('publishing-main-and-karun',{sha:plan.tip});
 await push(['refs/heads/main:refs/heads/main','refs/heads/karun:refs/heads/karun']);
 const heads=read([...config,'ls-remote','--heads','codewild','main','karun']).split('\n').filter(Boolean).map(r=>r.split(/\s+/));
 if(heads.length!==2||heads.some(([sha])=>sha!==plan.tip))throw Error('Remote branch verification failed');
 status('both-branches-verified',{sha:plan.tip,heads});
}catch(error){status('failed',{message:error.message});process.exitCode=1;}
