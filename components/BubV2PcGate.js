"use client";
import {createContext,useContext,useEffect,useRef,useState} from "react";
import {Monitor,Maximize2,ShieldCheck} from "lucide-react";
import {VowEmblem} from "./VowBrand";
import {v2PcScreen} from "@/lib/bub-v2-pc.js";

const PcGameplayReady=createContext(true);
export function usePcGameplayReady(){return useContext(PcGameplayReady);}

export default function BubV2PcGate({children}){
  const [screen,setScreen]=useState({reason:"checking",hasDesktop:false});
  useEffect(()=>{
    const check=()=>{const reason=v2PcScreen({userAgent:navigator.userAgent,platform:navigator.platform,mobile:navigator.userAgentData?.mobile===true,touchPoints:navigator.maxTouchPoints,width:innerWidth,height:innerHeight});if(reason!=="ready"&&root.current?.querySelector(".vpg-content")?.contains(document.activeElement))previousFocus.current=document.activeElement;setScreen(previous=>({reason,hasDesktop:previous.hasDesktop||reason==="ready"}));};
    check();window.addEventListener("resize",check);window.addEventListener("orientationchange",check);
    return()=>{window.removeEventListener("resize",check);window.removeEventListener("orientationchange",check);};
  },[]);
  const root=useRef(null),previousFocus=useRef(null);
  useEffect(()=>{if(screen.reason==="checking")return;const content=root.current?.querySelector(".vpg-content");if(screen.reason!=="ready"){if(content?.contains(document.activeElement))previousFocus.current=document.activeElement;root.current?.querySelector(".vpg-screen h1")?.focus({preventScroll:true});}else{const node=previousFocus.current;if(node?.isConnected&&node.getClientRects().length&&!node.closest("[hidden],[inert]"))node.focus({preventScroll:true});previousFocus.current=null;}},[screen.reason]);
  const allowed=screen.reason==="ready",small=screen.reason==="small-window";
  return <div ref={root} className="vpg-root" data-device-state={screen.reason}>
    {!allowed&&<main className="vpg-screen" aria-labelledby="vpg-title"><VowEmblem eager decorative/><div className="vpg-symbol">{small?<Maximize2 size={38} aria-hidden="true"/>:<Monitor size={38} aria-hidden="true"/>}</div><p className="vpg-kicker">VOW 2.0 · PLAYER EXPEDITION</p><h1 id="vpg-title" tabIndex={-1}>{screen.reason==="checking"?"Preparing your game":small?"Give your adventure more room":"Your adventure belongs on a PC"}</h1><p>{screen.reason==="checking"?"Checking your screen before opening Day 1.":small?"Maximise this window or use a screen with at least 1024 × 600 available space.":"Open your college’s VOW link on a desktop or laptop. Day 1 gameplay is not available on phones or tablets."}</p><span className="vpg-progress-note"><ShieldCheck size={17} aria-hidden="true"/>{screen.hasDesktop?"Your work stays here. Any active game timer continues.":"Your saved progress stays with your account."}</span></main>}
    <div className="vpg-content" hidden={!allowed} inert={!allowed||undefined}><PcGameplayReady.Provider value={allowed}>{screen.hasDesktop?children:null}</PcGameplayReady.Provider></div>
  </div>;
}
