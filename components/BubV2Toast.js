"use client";
import {useEffect,useState} from "react";
import {createPortal} from "react-dom";
import {AlertCircle,CheckCircle2,TriangleAlert,X} from "lucide-react";

export function BubV2ToastView({notice,onDismiss,onPause,onResume}){
  const type=notice.type||"success",Icon=type==="error"?AlertCircle:type==="warning"?TriangleAlert:CheckCircle2;
  return <div className={`toast bubv2-toast ${type}`} data-notification-id={notice.id} role={type==="error"?"alert":"status"} aria-live={type==="error"?"assertive":"polite"} aria-atomic="true" onMouseEnter={()=>onPause?.("pointer")} onMouseLeave={()=>onResume?.("pointer")} onFocusCapture={()=>onPause?.("focus")} onBlurCapture={event=>{if(!event.currentTarget.contains(event.relatedTarget))onResume?.("focus");}}>
    <Icon size={21} aria-hidden="true"/><div><strong>{type==="error"?"Action failed":type==="warning"?"Please check":"Success"}</strong><p>{notice.message}</p></div><button type="button" className="icon-btn" aria-label="Dismiss notification" onClick={onDismiss}><X size={18} aria-hidden="true"/></button>
  </div>;
}

export default function BubV2Toast({notice,onDismiss}){
  const [mounted,setMounted]=useState(false),[paused,setPaused]=useState({});
  useEffect(()=>{setMounted(true);},[]);
  useEffect(()=>{setPaused({});},[notice?.id]);
  useEffect(()=>{if(!notice||paused.pointer||paused.focus)return;const timer=setTimeout(onDismiss,notice.type==="success"?5000:8000);return()=>clearTimeout(timer);},[notice?.id,notice?.type,paused,onDismiss]);
  if(!mounted||!notice)return null;
  return createPortal(<BubV2ToastView key={notice.id} notice={notice} onDismiss={onDismiss} onPause={kind=>setPaused(value=>({...value,[kind]:true}))} onResume={kind=>setPaused(value=>({...value,[kind]:false}))}/>,document.body);
}
