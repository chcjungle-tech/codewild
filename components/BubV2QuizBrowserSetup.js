"use client";
import {ShieldCheck} from 'lucide-react';
export default function BubV2QuizBrowserSetup({daily,busy,onRequest}){
 if(!daily||daily.quiz||!daily.canRequestSession&&!daily.browserSession)return null;
 const pending=daily.browserSession?.state==='REQUESTED';
 return <section className="vpf-quiz-setup" aria-label="Prepare Daily Five browser"><h3><ShieldCheck size={18} aria-hidden="true"/>Prepare your quiz browser</h3><p>This only asks MC to approve this browser. It does not start or unlock Daily Five. Finish the required Forest stages first.</p>
  {daily.browserSession&&<p>Browser code: <strong>{daily.browserSession.code}</strong></p>}
  {daily.mainGame?<p className="bubv2-receipt">This browser is approved. Daily Five still needs its quiz release.</p>:pending?<p>Show this code to MC. Your place on the map stays the same.</p>:<button type="button" className="vpp-secondary" disabled={busy||!daily.canRequestSession} onClick={onRequest}>Request main-game answer access</button>}
 </section>;
}
