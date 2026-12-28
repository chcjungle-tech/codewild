"use client";

import {useState} from "react";
import {ArrowLeft,ArrowRight,Footprints,LockKeyhole,Settings2,ShieldCheck,Users} from "lucide-react";

function Portrait({user={}}){
  const [failed,setFailed]=useState(false);
  const initials=(user.name||"Player").trim().split(/\s+/).slice(0,2).map(word=>word[0]).join("");
  return <span className="vwl-portrait" aria-hidden="true">{user.avatarPortrait&&!failed?<img src={user.avatarPortrait} width="80" height="80" alt="" onError={()=>setFailed(true)}/>:<span>{initials}</span>}</span>;
}

export function ForestGamerProfile({user={},group,workspace}){
  return <section className="vwl-profile-detail" aria-label="Gamer details"><Portrait user={user}/><p className="vwl-eyebrow">YOUR FOREST EXPLORER</p><h3>{user.name||"Player"}</h3><dl><div><dt>Team</dt><dd>{group?.name||"Choose Day 1 to see your team"}</dd></div><div><dt>College</dt><dd>{workspace?.college?.name||"Your college"}</dd></div><div><dt>Cohort</dt><dd>{workspace?.cohort?.name||"Your cohort"}</dd></div></dl></section>;
}

export default function ForestWeekLobby({heading,day={},learner,disabled,navigate,setPopup,user={},journey={},workspace,sessionName,active=true,headerProfile=false}){
  const message=day.state==="OPEN"?"Day 1 is open. Your saved trail is ready.":day.state==="CLOSED"?"Day 1 is closed. Revisit your saved discoveries.":day.openingScheduled?"Day 1 is scheduled. Its opening time stays on your trail.":"Choose Day 1 to find your session and its opening time.";
  return <section className="vfl-week vwl-lobby" aria-label="Week 1 forest lobby">
    <ForestGameHud showProfile={!headerProfile} user={user} journey={journey} disabled={disabled} setPopup={setPopup} sessionName={sessionName}/>
    <div className="vwl-week-heading"><p className="vwl-eyebrow">WEEK 01</p><h1 id={active?"vpp-content":undefined} ref={active?heading:undefined} tabIndex={-1}>Into the wild.</h1><p>{message}</p></div>
    <nav className="vwl-destinations" aria-label="Week 1 day destinations">
      <svg className="vwl-walking-trail" viewBox="0 0 1000 600" preserveAspectRatio="none" aria-hidden="true"><polyline points="290,330 590,396 810,312"/></svg>
      {[1,2,3].map(number=><button key={number} type="button" className={`vwl-destination vwl-destination-${number} ${number===1?"is-available":"is-locked"}`} aria-label={number===1?"Open Day 1":`Day ${number} locked`} disabled={disabled} onClick={()=>number===1?navigate("day"):setPopup("later-day")}><span className="vwl-day-medallion">{number===1?<Footprints size={43} aria-hidden="true"/>:<LockKeyhole size={34} aria-hidden="true"/>}<span className="vwl-day-number">0{number}</span></span><span className="vwl-day-label"><strong>Day {number}</strong><span>{number===1?"Discover & connect":"More adventures await"}</span><span className="vwl-day-action">{number===1?<>{learner?.clockAt?"Continue":"Enter Day 1"}<ArrowRight size={15} aria-hidden="true"/></>:<><LockKeyhole size={12} aria-hidden="true"/>Locked</>}</span></span></button>)}
    </nav>
    <footer className="vwl-lobby-footer"><button type="button" disabled={disabled} onClick={()=>navigate("journey")}><ArrowLeft size={16} aria-hidden="true"/>Back to VOW</button><span><ShieldCheck size={14} aria-hidden="true"/>Saved progress stays with you</span><button type="button" disabled={disabled} onClick={()=>setPopup("sessions")}><Users size={15} aria-hidden="true"/>{sessionName||"Day 1 sessions"}</button></footer>
  </section>;
}

export function ForestGameHud({user={},journey={},disabled,setPopup,sessionName,showProfile=true}){
 const {energy,credits,trophies,group}=journey;
  const counters=[
    {id:"energy",label:"Your energy",value:energy?`${energy.balance} / 5`:"Not loaded",art:"energy",note:"Week 1 energy"},
    {id:"credits",label:"Group credits",value:credits?credits.balance:"Not loaded",art:"credits",note:credits?.correctionDebt>0?"Spending on hold":"Shared with your team"},
    {id:"trophies",label:"Trophies",value:trophies?trophies.balance:"Pending",art:"trophy",note:trophies?"Settled rewards":"Awaiting approval"},
  ];

 return (<div className={`vwl-floating-hud ${!showProfile?"vwl-hud-counters-only":""}`}>
      {showProfile&&<ForestProfileButton user={user} group={group} disabled={disabled} setPopup={setPopup}/>}
      <nav className="vwl-counters" aria-label="Version 2 game balances">{counters.map(counter=><button type="button" key={counter.id} className={`vwl-counter vwl-counter-${counter.id}`} disabled={disabled||!sessionName} aria-label={`${counter.label}: ${counter.value}. ${counter.note}. Open account details`} onClick={()=>setPopup("balances")}><span className="vwl-badge-art" aria-hidden="true"><img src={`/images/vow-v2/lobby-${counter.art}.webp`} width="80" height="80" alt=""/></span><span className="vwl-counter-copy"><small>{counter.label}</small><strong className={typeof counter.value==="string"&&counter.value.length>8?"vwl-counter-word":""}>{counter.value}</strong>{counter.id==="energy"&&<span className="vwl-energy-pips" aria-hidden="true">{[1,2,3,4,5].map(n=><i key={n} className={energy&&n<=energy.balance?"is-filled":""}/>)}</span>}<span>{counter.note}</span></span></button>)}</nav>
    </div>);
}

export function ForestProfileButton({user={},group,disabled,setPopup}){return <button type="button" className="vwl-profile-trigger" aria-label="Open gamer profile" aria-haspopup="dialog" disabled={disabled} onClick={()=>setPopup("profile")}><Portrait user={user}/><span className="vwl-profile-copy"><small>PLAYER</small><strong>{user.name||"Player"}</strong><span>{group?.name||"Your forest expedition"}</span></span><Settings2 size={15} aria-hidden="true"/></button>;}
