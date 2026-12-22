import {spawnSync} from 'node:child_process';
const env={...process.env,GIT_TERMINAL_PROMPT:'0'};
function git(args,input){const r=spawnSync('git',['-c','credential.interactive=never',...args],{input,env,encoding:'utf8',windowsHide:true,maxBuffer:2*1024*1024});if(r.status)throw Error(r.stderr||'Git command failed');return r.stdout.trim();}
const tip='9a78e53208af7764a01da7f8e0d95c3b4c3ad392',stage='refs/heads/codex/transfer-v2-day1',stageTip='3fcd0b440df2e6f2e1341c8cc82cf1d99b6e6f5c';
function heads(){return new Map(git(['ls-remote','--heads','codewild']).split('\n').filter(Boolean).map(row=>{const [sha,ref]=row.split(/\s+/);return [ref,sha];}));}
const before=heads();
for(const branch of ['main','karun'])if(before.get('refs/heads/'+branch)!==tip)throw Error(branch+' has not been verified at v2-day1; no cleanup performed');
if(before.has(stage)&&before.get(stage)!==stageTip)throw Error('Temporary branch changed unexpectedly; preserving it');
const credential=git(['credential','fill'],'protocol=https\nhost=github.com\nusername=chcjungle-tech\npath=chcjungle-tech/codewild.git\n\n');
const fields=Object.fromEntries(credential.split('\n').map(row=>{const i=row.indexOf('=');return [row.slice(0,i),row.slice(i+1)];}));
if(!fields.password||fields.username?.toLowerCase()!=='chcjungle-tech')throw Error('Expected repository-owner credentials');
async function api(path='',method='GET',body){const response=await fetch('https://api.github.com/repos/chcjungle-tech/codewild'+path,{method,headers:{Authorization:`Bearer ${fields.password}`,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28',...body?{'Content-Type':'application/json'}:{}},body:body?JSON.stringify(body):undefined,redirect:'error',signal:AbortSignal.timeout(30000)});const data=await response.json();if(!response.ok)throw Error('GitHub API '+response.status+': '+data.message);return data;}
let repo=await api();
if(repo.owner?.login.toLowerCase()!=='chcjungle-tech')throw Error('Unexpected repository owner');
if(repo.default_branch!=='main'){
 if(repo.default_branch!=='codex/transfer-v2-day1')throw Error('Unexpected default branch; preserving settings');
 await api('','PATCH',{default_branch:'main'});repo=await api();
 if(repo.default_branch!=='main')throw Error('Default branch confirmation failed');
}
if(before.has(stage)){
 if(heads().get(stage)!==stageTip)throw Error('Temporary branch changed before cleanup');
 git(['push','--force-with-lease='+stage+':'+stageTip,'codewild',':'+stage]);
}
const after=heads();
if(after.size!==2||['main','karun'].some(branch=>after.get('refs/heads/'+branch)!==tip))throw Error('Final remote branch verification failed');
const branches={};
for(const branch of ['main','karun']){const commit=await api('/commits/'+branch);if(commit.sha!==tip)throw Error('GitHub API branch mismatch');branches[branch]={sha:commit.sha,message:commit.commit.message,url:'https://github.com/chcjungle-tech/codewild/tree/'+branch};}
console.log(JSON.stringify({repository:repo.html_url,defaultBranch:repo.default_branch,visibility:repo.private?'private':'public',branches,temporaryBranchRemoved:true},null,2));
