import {auditV2FieldScene} from "./check-bub-v2-fieldwork.mjs";
import {auditForestAccess} from "./check-bub-v2-forest-polish.mjs";

export async function auditForestChapter(context,kind,name){
 const {player,check,until}=context;
 await until(()=>player.evaluate(`!!document.querySelector('[data-forest-scene="${kind}"]')&&document.querySelector('[data-forest-scene="${kind}"]').getClientRects().length>0`),`${name} forest location missing`);
 await auditV2FieldScene({...context,name,selector:`[data-forest-scene="${kind}"]`});
 check(`${name} keeps the PC forest shell without aircraft`,await player.evaluate("!!document.querySelector('.vff')&&!document.querySelector('.vpp-aircraft')"));
 if(process.argv.includes('--forest-polish'))await auditForestAccess({...context,kind,name});
}
