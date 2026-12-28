"use client";
import {useEffect,useRef} from 'react';
import {RefreshCw,X,Clock3,MapPin,BookOpen,Radio,Compass,Flag,Search,Coffee,Trees,Lightbulb,ListChecks,Tent} from 'lucide-react';
import {usePcGameplayReady} from './BubV2PcGate';

// Keep the same forms mounted while the native dialog is closed on the map.
export default function ForestTaskFrame({forest,open,onClose,onRefresh,busy,error,taskKey,id,children,timer,title,checkpoint,status,...props}){
 const dialog=useRef(null),positions=useRef(new Map());
 const pcReady=usePcGameplayReady();
 const Icon=[MapPin,BookOpen,Radio,Compass,Flag,Search,Coffee,Trees,Lightbulb,ListChecks,Tent][Number(taskKey)]||Compass;
 useEffect(()=>{
  if(!forest)return;
  const node=dialog.current,previous=document.activeElement;
  if(open&&pcReady&&!node.open){node.showModal();const region=node.querySelector('.vpp-activity-scroll');if(region)region.scrollTop=positions.current.get(taskKey)||0;node.querySelector('.vpp-activity-scroll>h1')?.focus({preventScroll:true});}
  if((!open||!pcReady)&&node.open)node.close();
  return()=>{positions.current.set(taskKey,node.querySelector('.vpp-activity-scroll')?.scrollTop||0);if(node.open)node.close();if(previous?.isConnected&&!previous.closest('[hidden],[inert]')&&previous.getClientRects().length)previous.focus({preventScroll:true});};
 },[forest,open,taskKey,pcReady]);
 if(!forest)return <section {...props} id={id}>{children}</section>;
 return <dialog {...props} id={id} ref={dialog} className={`${props.className} vfm-task-dialog vfm-game-frame vfm-task-size-${Number(taskKey)<3?'medium':'large'}`} data-task={taskKey} aria-label="Day 1 task" aria-labelledby="vfm-task-title" onCancel={event=>{event.preventDefault();if(!busy)onClose();}} onClick={event=>{if(event.target===event.currentTarget&&!busy)onClose();}}>
  <div className="vfm-task-toolbar"><div className="vfm-game-heading"><span className="vfm-game-emblem"><Icon size={27} aria-hidden="true"/></span><div><small>WEEK 1 · DAY 1 <span> / {checkpoint}</span></small><strong aria-hidden="true">{title}</strong></div></div>{timer&&<span className="vfm-task-clock" role="timer" aria-label={`${timer.label} time remaining`}><Clock3 size={15} aria-hidden="true"/>{timer.label}<strong>{timer.value}</strong></span>}<span className="vpp-status">{status}</span><div className="vfm-game-tools"><button type="button" disabled={busy} aria-label="Refresh task" title="Refresh task" onClick={onRefresh}><RefreshCw size={17} aria-hidden="true"/></button><button type="button" disabled={busy} aria-label="Return to forest map" title="Return to forest map" onClick={onClose}><X size={21} aria-hidden="true"/></button></div></div>
  {error&&<p className="vfm-task-error" role="alert">{error}</p>}
  {children}
 </dialog>;
}
