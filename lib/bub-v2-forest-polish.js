// Presentation only: these helpers cannot authorize or complete a task.
export function forestWalkPlan(from,to,reduced=false){
  const distance=Math.abs(to-from);
  if(reduced||!distance)return {points:[to],hopMs:0,totalMs:0};
  const hopMs=Math.min(180,Math.floor(540/distance));
  return {points:Array.from({length:distance},(_,i)=>from+(i+1)*(to>from?1:-1)),hopMs,totalMs:hopMs*distance};
}

export function focusForestActivity(root,key){
  if(!root)return false;
  const [area,item]=key.split(":"),visible=selector=>Array.from(root.querySelectorAll(selector)).find(node=>node.getClientRects().length&&!node.closest('[hidden],[inert]'));
  let node;
  if(area==="daily")node=item==="review"?visible('.vpa-answer-review'):visible(`textarea[aria-label="Daily Five answer ${Number(item)+1}"]`)||visible('.bubv2-daily-readonly-questions');
  else if(area==="forest")node=visible(item==="DISCUSSION"?'.vpf-discussion h2':item==="EXPLORE"?'.vpf-exploration-intro h3':'.vpa-concept-banner h2');
  else if(area==="practice")node=visible('.vpf-demo-board h2')||visible('.vpf-station-wait');
  else if(area==="eod")node=visible(item==="summary"?'.vpf-summary-title':item==="rewards"?'.vpa-rewards h2':'.bubv2-eod-form');
  if(!node)return false;
  if(!node.matches('input,textarea,button,a,[tabindex]'))node.tabIndex=-1;
  node.focus({preventScroll:true});
  const region=root.querySelector('.vpp-activity-scroll');
  if(region)region.scrollTop+=node.getBoundingClientRect().top-region.getBoundingClientRect().top-18;
  return true;
}
