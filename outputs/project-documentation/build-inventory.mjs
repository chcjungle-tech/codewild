import fs from 'node:fs';
import path from 'node:path';
import {createModels} from '../../lib/db.js';
import {academyLevels,academyFeatures,academyVersion} from '../../lib/academy-curriculum.js';
import {learningCatalog} from '../../lib/academy-learning-catalog.js';
import {taskRequirementDetails,taskRequirementsVersion} from '../../lib/academy-task-requirements.js';
const root=process.cwd(), out=path.join(root,'outputs/project-documentation');
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name)):[path.join(d,e.name)]);
const relative=p=>path.relative(root,p).replaceAll('\\','/');
const models=Object.entries(createModels()).map(([name,m])=>({name,collection:m.collection.name,fields:Object.entries(m.schema.paths).filter(([n])=>n!=='__v').map(([n,s])=>({name:n,type:s.instance,required:!!s.isRequired,enum:s.enumValues?.length?s.enumValues:undefined,default:typeof s.defaultValue==='function'?'function':s.defaultValue,private:s.options.select===false})),indexes:m.schema.indexes()}));
const routes=walk(path.join(root,'app')).filter(p=>/route\.js$/.test(p)).map(p=>{const s=fs.readFileSync(p,'utf8');return {file:relative(p),methods:[...s.matchAll(/export (?:const|async function|function) (GET|POST|PATCH|PUT|DELETE)/g)].map(m=>m[1]),paths:[...new Set([...s.matchAll(/route\s*===\s*["']([^"']+)["']/g)].map(m=>m[1]))],views:[...new Set([...s.matchAll(/q\.get\(["']view["']\)\s*===\s*["']([^"']+)["']/g)].map(m=>m[1]))]}});
const actions=walk(path.join(root,'lib')).filter(p=>/\.js$/.test(p)).map(p=>{const s=fs.readFileSync(p,'utf8');return {file:relative(p),actions:[...new Set([...s.matchAll(/(?:body\.)?action\s*===\s*["']([^"']+)["']/g)].map(m=>m[1]))]}}).filter(r=>r.actions.length);
const rawModels=createModels();
for (const entry of models) for (const field of entry.fields) {
 const schemaPath=rawModels[entry.name].schema.paths[field.name];
 field.elementType=schemaPath.$embeddedSchemaType?.instance;
 field.constraints=Object.fromEntries(['min','max','minlength','maxlength','trim','lowercase','uppercase','match'].filter(k=>schemaPath.options[k]!==undefined).map(k=>[k,schemaPath.options[k] instanceof RegExp?String(schemaPath.options[k]):schemaPath.options[k]]));
}
const lock=JSON.parse(fs.readFileSync('package-lock.json'));const pkg=JSON.parse(fs.readFileSync('package.json'));
const versions=Object.keys(pkg.dependencies).map(name=>({name,requested:pkg.dependencies[name],resolved:lock.packages?.['node_modules/'+name]?.version||'unresolved'}));
const tasks=learningCatalog.map(({id,level,role,title,goal,file,kind,args,expected,status,request})=>({id,level,role,title,goal,file,kind,args,expected,status,request,requirements:taskRequirementDetails[id]||[]}));
fs.writeFileSync(path.join(out,'inventory.json'),JSON.stringify({models,routes,actions,versions,academyLevels,academyFeatures,academyVersion,tasks,taskRequirementsVersion},null,2));
console.log(JSON.stringify({models:models.length,routes:routes.length,actionModules:actions.length,levels:academyLevels.map(x=>({n:x.number,name:x.name}))}));
process.exit(0);
