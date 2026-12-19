"use client";
import { useEffect, useRef } from "react";
import { X } from "lucide-react";

export function PlayerPopup({title,close,children,open=true}) {
  const ref=useRef(null);
  useEffect(()=>{const node=ref.current,previous=document.activeElement;if(open&&!node.open){node.showModal();node.scrollTop=0;node.querySelector('button')?.focus({preventScroll:true});}else if(!open&&node.open)node.close();return()=>{if(!node.open)return;node.close();if(previous?.isConnected&&!previous.closest('[hidden],[inert]')&&previous.getClientRects().length)previous.focus({preventScroll:true});};},[open]);
  return <dialog ref={ref} className="vpp-dialog" aria-label={title} onCancel={event=>{event.preventDefault();close();}} onClick={event=>{if(event.target===ref.current)close();}}><header><h2>{title}</h2><button type="button" aria-label="Close dialog" onClick={close}><X size={20}/></button></header><div className="vpp-dialog-content">{children}</div></dialog>;
}
export function PlayerAircraft({position,flying}) {
  return <div className={`vpp-aircraft-track ${flying?"is-travelling":""}`} style={{transform:`translate3d(${position.x}%,${position.y}%,0)`}} aria-hidden="true"><div className={`vpp-aircraft ${flying?"is-flying":""}`}><div className="vpp-aircraft-shadow"/><img src="/images/vow-v2/helicopter-right.webp" alt="" width="320" height="160" decoding="async" draggable="false"/></div></div>;
}
