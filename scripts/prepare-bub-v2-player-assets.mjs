// V2-only delivery copies. The original VOW assets used by V1 are never changed.
import sharp from "sharp";
import {mkdir,stat} from "node:fs/promises";
import {fileURLToPath} from "node:url";
const root=new URL("../public/images/",import.meta.url),output=new URL("vow-v2/",root);
await mkdir(output,{recursive:true});
const results=[];
for(const [source,target,width,quality] of [["flight-aerial-clouds.png","aerial-clouds.webp",1600,82],["flight-mission-ground-v2.png","mission-ground.webp",1600,82],["flight-helicopter-right.png","helicopter-right.webp",320,88]]){
  const input=new URL(source,root),destination=new URL(target,output);
  await sharp(fileURLToPath(input)).resize({width,withoutEnlargement:true}).webp({quality,alphaQuality:100}).toFile(fileURLToPath(destination));
  results.push({source,target,originalBytes:(await stat(input)).size,bytes:(await stat(destination)).size});
}
console.log(JSON.stringify(results,null,2));
