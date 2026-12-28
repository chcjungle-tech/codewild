import { playerStops } from "./bub-v2-player-journey.js";
import {nextForestTopic} from "./bub-v2-map-tasks.js";

const locations = [
  ["Forest gate",150,780],
  ["Ranger lodge",322,597],
  ["Notice board",292,354],
  ["Trail junction",500,190],
  ["Research camp",685,270],
  ["Explorer’s desk",550,440],
  ["Rest clearing",895,390],
  ["Knowledge grove",1245,410],
  ["Guide’s clearing",1345,651],
  ["Challenge clearing",1050,750],
  ["Base camp",940,815]
].map(([name,x,y])=>[name,x/15.36,y/10.24]);

// Visual coordinates only. Locks, completion and the active stage still come
// from playerJourney's authorised receipts, never from scene navigation.
export const forestPlayerStops = playerStops.map((stop,index)=>({
  ...stop, location:locations[index][0], x:locations[index][1], y:locations[index][2],
  title:index===0?"Welcome to the forest":index===4?"Ready to explore?":stop.title,
}));

export const forestMapStops = forestPlayerStops.flatMap((stop,index)=>[
  {...stop,target:index,topic:index===7?"NETWORK":undefined},
  ...(index===7?[{id:"discussion",title:"Gather around the campfire",short:"Discussion",icon:"Flame",location:"Campfire",x:1290/15.36,y:520/10.24,target:7,topic:"DISCUSSION"}]:[]),
]);
export function forestMapState(journey,detail,activityKey=""){
  const userId=journey.learner?.userId||journey.attempt?.userId;
  return forestMapStops.map(row=>({...row,
    ...(row.id==="forest"&&userId?{topic:nextForestTopic(detail,userId),progress:`${["NETWORK","CACHE","CONNECTION"].filter(activity=>detail?.forest?.responses?.some(response=>response.userId===userId&&response.activity===activity&&response.originalId)).length}/3 originals`}:{}),
    unlocked:row.id==="discussion"?Boolean(detail?.forest?.content?.discussionGuide):journey.unlocked[row.target],
    complete:row.id==="discussion"?Boolean(journey.discussionComplete):journey.complete[row.target],
    current:row.target===journey.active&&(row.id==="discussion"?activityKey==="forest:DISCUSSION":row.id!=="forest"||activityKey!=="forest:DISCUSSION"),
  }));
}

export function forestActivityOffset(key=""){
  const fixed={"forest:CACHE":[2,1],"forest:CONNECTION":[-2,2],"forest:EXPLORE":[1,-2],"practice:1":[2,-1],"daily:review":[0,2],"eod:summary":[2,0],"eod:rewards":[-2,1]};
  if(fixed[key])return fixed[key];
  if(/^daily:[0-4]$/.test(key)){const n=Number(key.slice(-1));return [(n%3-1)*1.5,Math.floor(n/3)*1.5];}
  return [0,0];
}
