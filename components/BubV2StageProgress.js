"use client";
import {useEffect,useState} from 'react';
import {CheckCircle2,Flame,Lightbulb,Send} from 'lucide-react';
import {useCommand} from './BubV2DiscoveryPanel';
import {v2StageState} from '@/lib/bub-v2-stage-state.js';
import {v2DayTime} from './BubV2DayPanel';

export function BubV2PracticeTakeaway({example,index,stages,userId,packVersion,busy,onAction,onDirty}){
 const [text,setText]=useState(''),[sending,setSending]=useState(false),command=useCommand(onAction);
 const saved=v2StageState(stages,userId).reviews[index],publication=stages?.publications?.find(row=>row.exampleId===example.id),dirty=Boolean(text.trim()&&!saved);
 useEffect(()=>{onDirty?.(`practice:${example.id}`,dirty);return()=>onDirty?.(`practice:${example.id}`,false);},[dirty,example.id,onDirty]);
 return <section className="v2-stage-evidence v2-practice-takeaway" aria-label={`Worked example ${index+1} takeaway`}>
  <h3><Lightbulb size={21}/>Your takeaway · example {index+1}</h3>
  {saved?<div role="status"><p><CheckCircle2 size={18}/>Takeaway submitted</p><p className="vpp-approved-copy">{saved.text}</p></div>:<>
   <p>After watching MC and reading the published example, explain one thing you learned in your own words. Both takeaways complete Practice. This is unscored.</p>
   <label htmlFor={`takeaway-${example.id}`}>What did you learn?</label>
   <textarea id={`takeaway-${example.id}`} aria-label={`Your takeaway for example ${index+1}`} value={text} maxLength={2000} rows={4} disabled={busy||sending} onChange={event=>setText(event.target.value)}/>
   {!publication&&<p role="status">Waiting for MC to publish this example before you can submit your takeaway.</p>}
   <button type="button" className="vpp-primary" disabled={busy||sending||!publication||text.trim().length<20} onClick={async()=>{setSending(true);try{const result=await command('practice-review-submit',{packVersion,exampleId:example.id,publicationKey:publication.key,text});if(result){setText('');onDirty?.(`practice:${example.id}`,false);}}finally{setSending(false);}}}><Send size={17}/>Submit takeaway {index+1}</button>
   <small>At least 20 characters · your submitted takeaway is kept as evidence.</small>
  </>}
 </section>;
}

export default function BubV2StageProgress({detail,user,busy,onAction}){
 const userId=detail.enrollments?.[0]?.userId,command=useCommand(onAction),[text,setText]=useState(''),[observed,setObserved]=useState(false),[sending,setSending]=useState(false);
 const {discussion,reviews,practice}=v2StageState(detail.stages,userId),name=detail.people?.find(row=>row.id===userId)?.name||'Learner';
 const allowed=user.role==='MISSION_COMMANDER'&&detail.stages?.discussionReady?.includes(userId);
 return <section className="v2-stage-evidence v2-stage-review" aria-label="Stage completion evidence">
  <header className="v2-stage-review-heading"><span>LEARNER COMPLETION</span><h2>{name}</h2><p>Discussion and Practice</p></header>
  <article className="v2-stage-card" aria-label="Discussion completion">
   <header className="v2-stage-card-heading"><div><span className="v2-stage-card-icon"><Flame size={22} aria-hidden="true"/></span><h3>Discussion</h3></div><span className={`v2-stage-badge ${discussion?'is-complete':'is-pending'}`}>{discussion?<CheckCircle2 size={15} aria-hidden="true"/>:null}{discussion?'Completed':'Awaiting confirmation'}</span></header>
   {discussion?<div className="v2-stage-confirmed"><p role="status"><CheckCircle2 size={18} aria-hidden="true"/>Participation confirmed by MC · {v2DayTime(discussion.completedAt,detail.day?.schedule?.timeZone)}</p><p className="vpp-approved-copy">{discussion.text}</p></div>:allowed?<div className="v2-stage-confirmation-form">
    <p className="v2-stage-help">Confirm a spoken or written contribution. Reading the guide alone does not complete Discussion.</p>
    <label className="v2-stage-check"><input type="checkbox" checked={observed} onChange={event=>setObserved(event.target.checked)} disabled={busy||sending}/><span>I observed this learner’s spoken or written contribution.</span></label>
    <div className="v2-stage-note-field"><label htmlFor="discussion-note">Participation note <span>Required</span></label><textarea id="discussion-note" aria-label="Discussion participation note" aria-describedby="discussion-note-help" value={text} rows={3} maxLength={2000} disabled={busy||sending} placeholder="Briefly describe the learner’s contribution." onChange={event=>setText(event.target.value)}/><small id="discussion-note-help">At least 10 characters. Record what you observed.</small></div>
    <div className="v2-stage-card-actions"><button type="button" className="btn primary" aria-label="Confirm discussion participation" disabled={busy||sending||!observed||text.trim().length<10} onClick={async()=>{setSending(true);try{await command('stage-discussion-confirm',{packVersion:detail.forest.packVersion,userId,observed,text});}finally{setSending(false);}}}><CheckCircle2 size={17} aria-hidden="true"/>{sending?'Confirming…':'Confirm participation'}</button></div>
   </div>:<p className="v2-stage-help">{user.role==='CENTRE_COMMAND'?'The assigned MC confirms participation after observing it.':'Waiting for the learner’s three originals and the Discussion release.'}</p>}
  </article>
  <article className="v2-stage-card" aria-label="Practice completion">
   <header className="v2-stage-card-heading"><div><span className="v2-stage-card-icon"><Lightbulb size={22} aria-hidden="true"/></span><h3>Practice</h3></div><span className={`v2-stage-badge ${practice?'is-complete':'is-pending'}`}>{practice?<CheckCircle2 size={15} aria-hidden="true"/>:null}{practice?'Completed':`${reviews.filter(Boolean).length} of 2 submitted`}</span></header>
   <p className="v2-stage-help">Each player submits a takeaway for both published examples. Opening or publishing an example does not complete Practice.</p>
   <div className="v2-stage-takeaways">{reviews.map((row,index)=><section className="v2-stage-takeaway-card" key={index} aria-label={`Example ${index+1} takeaway`}><header><span className="v2-stage-example-number">0{index+1}</span><div><h4>Example {index+1}</h4><span className={`v2-stage-takeaway-status ${row?'is-complete':''}`}>{row&&<CheckCircle2 size={14} aria-hidden="true"/>}{row?'Takeaway submitted':'Not submitted'}</span></div></header>{row?<p className="vpp-approved-copy">{row.text}</p>:<p className="v2-stage-empty">The player’s takeaway will appear here after submission.</p>}</section>)}</div>
  </article>
 </section>;
}
