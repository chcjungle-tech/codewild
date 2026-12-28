"use client";
import {ArrowLeft,Clock3,Map,Settings2,ShieldCheck,HelpCircle} from 'lucide-react';
import {ForestGameHud} from './BubV2ForestLobby';

export default function ForestMapControls({user,journey,disabled,setPopup,sessionName,navigate,visit,step,stop,dirty,timer}){
 return <div className="vfm-controls">
  <ForestGameHud showProfile={false} user={user} journey={journey} disabled={disabled} setPopup={setPopup} sessionName={sessionName}/>
  {timer&&<div className="vfm-clock" role="timer" aria-label={`${timer.label} time remaining`}><Clock3 size={20} aria-hidden="true"/><span><small>{timer.label}</small><strong>{timer.value}</strong></span></div>}
  <div className="vfm-map-caption"><p>WEEK 1 · DAY 1</p><h2>Discover &amp; connect</h2><span><ShieldCheck size={12} aria-hidden="true"/>{dirty?'Unsaved work kept on this page':'Your saved forest journey'}</span></div>
  <footer className="vfm-map-footer"><div><button type="button" disabled={disabled} onClick={()=>navigate('week')} aria-label="Back to Week 1"><ArrowLeft size={16} aria-hidden="true"/>Week 1</button><button type="button" disabled={disabled} aria-label="Help & Question Quest" onClick={()=>setPopup('help')}><HelpCircle size={16} aria-hidden="true"/>Help</button><button type="button" disabled={disabled} aria-label="Journey settings" onClick={()=>setPopup('settings')}><Settings2 size={17} aria-hidden="true"/></button><button type="button" disabled={disabled} onClick={()=>setPopup('route')}><Map size={16} aria-hidden="true"/>All checkpoints</button></div><button type="button" className="vfm-continue" disabled={disabled} onClick={()=>visit(step,stop.topic)}>{(stop.complete??journey.complete[step])?'Review':'Open'} {stop.short}</button></footer>
 </div>;
}
