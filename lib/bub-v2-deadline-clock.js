// Display-only: the server deadline and server-time snapshot remain authoritative.
export function createV2DeadlineClock({deadline,serverTime,onTick,elapsedOffset=0,environment=globalThis}) {
  const duration=Date.parse(deadline)-Date.parse(serverTime);
  if(!Number.isFinite(duration)||duration<=0)return ()=>{};
  const anchor=environment.performance.now()-elapsedOffset;
  let timer=null,stopped=false;
  function clear(){if(timer!==null)environment.clearTimeout(timer);timer=null;}
  function tick(){
    clear();if(stopped||environment.document.hidden)return;
    const elapsed=Math.min(duration,Math.max(0,environment.performance.now()-anchor));
    onTick(elapsed);
    if(elapsed<duration)timer=environment.setTimeout(tick,Math.min(1000,duration-elapsed));
  }
  environment.document.addEventListener("visibilitychange",tick);
  tick();
  return ()=>{stopped=true;clear();environment.document.removeEventListener("visibilitychange",tick);};
}
