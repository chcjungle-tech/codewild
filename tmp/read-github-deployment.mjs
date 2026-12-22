import {spawnSync} from 'node:child_process';
const result=spawnSync('git',['credential','fill'],{input:'protocol=https\nhost=github.com\npath=Cloudlabel-2025/jungle\n\n',encoding:'utf8',windowsHide:true,env:{...process.env,GIT_TERMINAL_PROMPT:'0'}});
if(result.status!==0)throw Error('Stored GitHub authentication is unavailable');
const fields=Object.fromEntries(result.stdout.trim().split('\n').map(line=>{const i=line.indexOf('=');return [line.slice(0,i),line.slice(i+1)];}));
if(!fields.password)throw Error('Stored GitHub authentication is unavailable');
const root='https://api.github.com/repos/Cloudlabel-2025/jungle';
if(process.argv.includes('--ci')){
 for(const path of ['/check-runs/155718406829/annotations','/actions/jobs/155718406829']){
 const response=await fetch(root+path,{headers:{Authorization:`Bearer ${fields.password}`,Accept:'application/vnd.github+json'},redirect:'error',signal:AbortSignal.timeout(30000)});
 const data=await response.json();
 console.log(JSON.stringify({path,status:response.status,result:Array.isArray(data)?data.map(r=>({title:r.title,message:r.message,path:r.path})):data.steps?.map(s=>({name:s.name,conclusion:s.conclusion}))}));
 }process.exit(0);
}
if(process.argv.includes('--repository')){
 const response=await fetch(root,{headers:{Authorization:`Bearer ${fields.password}`,Accept:'application/vnd.github+json'},redirect:'error',signal:AbortSignal.timeout(30000)});
 const data=await response.json();
 console.log(JSON.stringify({httpStatus:response.status,name:data.full_name,private:data.private,ownerType:data.owner?.type,owner:data.owner?.login}));
 process.exit(0);
}
const sha=process.argv[2]||'9a78e53208af7764a01da7f8e0d95c3b4c3ad392';
for(const path of [`/commits/${sha}/comments`,`/commits/${sha}`,`/commits/${sha}/status`,`/commits/${sha}/check-runs`,`/actions/runs?head_sha=${sha}&event=push`,`/deployments?sha=${sha}`]){
 const response=await fetch(root+path,{headers:{Authorization:`Bearer ${fields.password}`,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},redirect:'error',signal:AbortSignal.timeout(30000)});
 const data=await response.json();
 let value;
 if(path.endsWith('/comments'))value=Array.isArray(data)?data.map(row=>({author:row.user?.login,body:row.body,url:row.html_url})):data;
 else if(path===`/commits/${sha}`)value={sha:data.sha,author:data.author?.login,committer:data.committer?.login,commit:data.commit};
 else if(path.endsWith('/status'))value={state:data.state,statuses:data.statuses?.map(row=>({context:row.context,state:row.state,description:row.description,target_url:row.target_url,creator:row.creator?.login}))};
 else if(path.endsWith('/check-runs'))value=data.check_runs?.map(row=>({id:row.id,name:row.name,status:row.status,conclusion:row.conclusion,details_url:row.details_url,output:row.output,app:row.app?.slug}));
 else if(path.startsWith('/actions/'))value=data.workflow_runs?.map(row=>({id:row.id,name:row.name,status:row.status,conclusion:row.conclusion,html_url:row.html_url,head_branch:row.head_branch}));
 else value=Array.isArray(data)?data.map(row=>({id:row.id,environment:row.environment,created_at:row.created_at,statuses_url:row.statuses_url,creator:row.creator?.login})):null;
 console.log(JSON.stringify({path,httpStatus:response.status,result:value??{message:data.message}},null,2));
 if(Array.isArray(data)&&path.startsWith('/deployments?'))for(const row of data.slice(0,4)){
  const statuses=await fetch(row.statuses_url,{headers:{Authorization:`Bearer ${fields.password}`,Accept:'application/vnd.github+json'},redirect:'error',signal:AbortSignal.timeout(30000)}).then(r=>r.json());
  console.log(JSON.stringify({deployment:row.id,statuses:Array.isArray(statuses)?statuses.map(s=>({state:s.state,description:s.description,target_url:s.target_url,environment_url:s.environment_url,log_url:s.log_url})):statuses},null,2));
 }
}
