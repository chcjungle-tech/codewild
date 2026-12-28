"use client";
import { useEffect, useRef } from "react";
import { X,Compass,UserRound,Users,Coins,Settings2,Map,CalendarDays,LockKeyhole,ShieldCheck,MessageCircle,Trees } from "lucide-react";
import {usePcGameplayReady} from "./BubV2PcGate";

export function PlayerPopup({title,close,children,open=true,forest=false}) {
  const pcReady=usePcGameplayReady();
  const Icon=({"Your gamer profile":UserRound,"Your expedition group":Users,"Team Camp":Users,"Your V2 accounts":Coins,"Journey settings":Settings2,"Day 1 checkpoints":Map,"Your V2 sessions":CalendarDays,"This stop is waiting":LockKeyhole,"Keep your unsaved work?":ShieldCheck,"Help & Question Quest":MessageCircle,"Further along the trail":Trees})[title]||Compass;
  const ref=useRef(null);
  useEffect(()=>{const node=ref.current,previous=document.activeElement;if(open&&pcReady&&!node.open){node.showModal();node.scrollTop=0;node.querySelector('button')?.focus({preventScroll:true});}else if((!open||!pcReady)&&node.open)node.close();return()=>{if(!node.open)return;node.close();if(previous?.isConnected&&!previous.closest('[hidden],[inert]')&&previous.getClientRects().length)previous.focus({preventScroll:true});};},[open,pcReady]);
  // A chooser can become a confirmation without closing the native dialog.
  // Move focus to the new heading controls instead of leaving it on a removed row.
  useEffect(()=>{if(open&&ref.current?.open){ref.current.scrollTop=0;ref.current.querySelector('header button')?.focus({preventScroll:true});}},[open,title]);
  return <dialog ref={ref} className={forest?"vpp-dialog vfm-game-popup":"vpp-dialog"} aria-label={title} onCancel={event=>{event.preventDefault();close();}} onClick={event=>{if(event.target===ref.current)close();}}><header>{forest?<div className="vfm-popup-heading"><span className="vfm-game-emblem"><Icon size={25} aria-hidden="true"/></span><div><small>VOW · WEEK 1</small><h2>{title}</h2></div></div>:<h2>{title}</h2>}<button type="button" aria-label="Close dialog" onClick={close}><X size={20}/></button></header><div className="vpp-dialog-content">{children}</div></dialog>;
}
export function PlayerAircraft({position,flying}) {
  return <div className={`vpp-aircraft-track ${flying?"is-travelling":""}`} style={{transform:`translate3d(${position.x}%,${position.y}%,0)`}} aria-hidden="true"><div className={`vpp-aircraft ${flying?"is-flying":""}`}><div className="vpp-aircraft-shadow"/><img src="/images/vow-v2/helicopter-right.webp" alt="" width="320" height="160" decoding="async" draggable="false"/></div></div>;
}
