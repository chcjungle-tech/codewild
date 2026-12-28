import test from "node:test";
import assert from "node:assert/strict";
import {forestWalkPlan} from "../lib/bub-v2-forest-polish.js";
test("every trail move reaches its destination in order within a bounded presentation window",()=>{
 for(let from=0;from<12;from++)for(let to=0;to<12;to++){
  const plan=forestWalkPlan(from,to);assert.equal(plan.points.at(-1),to);assert.ok(plan.totalMs<=540);
  for(let i=0;i<plan.points.length;i++)assert.equal(plan.points[i],from===to?to:from+(i+1)*Math.sign(to-from));
 }
});
test("reduced motion and repeated destinations never enqueue a walking sequence",()=>{
 assert.deepEqual(forestWalkPlan(0,11,true),{points:[11],hopMs:0,totalMs:0});
 assert.deepEqual(forestWalkPlan(7,7),{points:[7],hopMs:0,totalMs:0});
});
