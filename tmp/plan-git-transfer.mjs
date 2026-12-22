import {spawnSync} from 'node:child_process';
function git(args,input){const r=spawnSync('git',args,{input,encoding:'utf8',windowsHide:true,maxBuffer:8*1024*1024});if(r.status)throw Error(r.stderr||'Git read failed');return r.stdout.trim();}
const tip=git(['rev-parse','main']);
const objects=git(['rev-list','--objects','--no-object-names',tip]).split('\n');
const rows=git(['cat-file','--batch-check=%(objectname) %(objectsize:disk)'],objects.join('\n')+'\n').split('\n');
const sizes=new Map(rows.map(row=>{const [sha,size]=row.split(' ');return [sha,Number(size)];}));
const commits=git(['rev-list','--first-parent','--reverse',tip]).split('\n');
const batches=[];let previous=null,last=null,bytes=0;const limit=64*1024*1024;
for(const sha of commits){const ids=git(['rev-list','--objects','--no-object-names',sha,...previous?['^'+previous]:[]]).split('\n');const addition=ids.reduce((sum,id)=>sum+(sizes.get(id)||0),0);if(bytes&&bytes+addition>limit){batches.push({sha:last,bytes});bytes=0;}bytes+=addition;last=sha;previous=sha;}
if(bytes)batches.push({sha:last,bytes});
console.log(JSON.stringify({tip,batches:batches.map(b=>({...b,MiB:Math.round(b.bytes/1024/1024*10)/10,subject:git(['show','-s','--format=%s',b.sha])}))},null,2));
