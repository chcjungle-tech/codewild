"use client";
import {useEffect,useRef,useState} from 'react';
import {BookOpen,MonitorPlay,Save,Share2,ExternalLink} from 'lucide-react';
import {BubV2Tabs,BubV2Dialog,BubV2KeptPane} from './BubV2Guidance';
import BubV2SharedDemo from './BubV2SharedDemo';
import {v2DemoFlow,v2DemoPublishIssues} from '@/lib/bub-v2-demo-rules.js';

const blank=()=>({prompt:'',notes:'',understanding:'',chatLink:''});
export default function BubV2DemoWorkspace({daily,groupId,busy,onAction,onDirty=()=>{},readOnly=false,allTeams=false,requestedExample}){
 const examples=daily?.briefing?.examples||daily?.draft?.examples||[],[index,setIndex]=useState(0),[preview,setPreview]=useState(null),dirtyExamples=useRef({});
 useEffect(()=>{if(!requestedExample?.exampleId)return;const selected=examples.findIndex(row=>row.id===requestedExample.exampleId);if(selected>=0)setIndex(selected);},[requestedExample?.nonce,requestedExample?.exampleId]);
 if(!examples.length)return <section className="v2-demo-workspace"><h2>MC demonstrations</h2><p>CC must save and approve both worked examples first.</p></section>;
 function reportDirty(id,value){dirtyExamples.current={...dirtyExamples.current,[id]:value};onDirty(Object.values(dirtyExamples.current).some(Boolean));}
 return <section className="v2-demo-workspace"><header className="v2-demo-heading"><BookOpen size={24} aria-hidden="true"/><div><h2>MC demo workspace</h2><p>Demonstrate on the projector. Save your work, then publish it to your teams.</p></div></header><BubV2Tabs label="Demonstration example" items={examples.map((row,i)=>[i,`Worked example ${i+1} · ${v2DemoFlow(i).short}`])} value={index} onChange={setIndex}/>
 {examples.map((example,i)=>{
  const record=allTeams?daily.teaching?.find(row=>row.exampleId===example.id):daily.demonstrations?.find(row=>row.groupId===groupId&&row.exampleId===example.id);
  const audience=allTeams?(record?.audience||daily.groups?.map(group=>({id:group.id,name:group.name,completed:daily.demonstrations?.some(row=>row.groupId===group.id&&row.exampleId===example.id&&row.finishedAt),shared:false,ready:group.releases.some(row=>row.stage===`EXAMPLE_${i+1}`&&new Date(row.at)<=new Date(daily.serverTime))}))||[]):[];
  return <BubV2KeptPane key={`${allTeams?'my-teams':groupId}:${example.id}`} active={index===i} label={`Worked example ${i+1} form`}><DemoEditor example={example} index={i} record={record} groupId={groupId} daily={daily} busy={busy} onAction={onAction} onDirty={value=>reportDirty(example.id,value)} readOnly={readOnly} allTeams={allTeams} audience={audience} audienceView={allTeams&&<section className="v2-demo-audience" aria-label="My demonstration teams"><h3>All my teams · {audience.length}</h3><p>Publish once for every team assigned to you. Teams waiting for their release can view it when their example opens.</p><ul>{audience.map(team=><li key={team.id}><strong>{team.name}</strong><span>{team.shared?team.ready?'Published':'Published · waiting for release':team.completed?'Previous publication':team.ready?'Ready to view':'Waiting for release'}</span>{team.completed&&daily.demonstrations?.some(row=>row.groupId===team.id&&row.exampleId===example.id)&&<button type="button" className="btn" onClick={()=>setPreview({...team,exampleId:example.id,index:i})}>View saved</button>}</li>)}</ul></section>}/></BubV2KeptPane>;
 })}
 {preview&&<BubV2Dialog title={`${preview.name} · saved demonstration`} kicker="WORKED EXAMPLE" portal close={()=>setPreview(null)}><BubV2SharedDemo flow={v2DemoFlow(preview.index)} demo={daily.demonstrations?.find(row=>row.groupId===preview.id&&row.exampleId===preview.exampleId)} timeZone={daily.timeZone}/></BubV2Dialog>}
 </section>;
}

function DemoEditor({example,index,record,groupId,daily,busy,onAction,onDirty,readOnly,allTeams=false,audience=[],audienceView}){
 const flow=v2DemoFlow(index);
 const [draft,setDraft]=useState(()=>record?.draft||blank()),[baseline,setBaseline]=useState(()=>JSON.stringify(record?.draft||blank())),[error,setError]=useState(''),[present,setPresent]=useState(false),[savedAt,setSavedAt]=useState(record?.savedAt),saving=useRef(false),revision=useRef(record?.revision||0);
 const dirty=JSON.stringify(draft)!==baseline,dirtyRef=useRef(dirty);dirtyRef.current=dirty;
 const frozen=readOnly||!daily.canDemonstrate||!allTeams;
 useEffect(()=>{if(!dirtyRef.current&&!saving.current){revision.current=record?.revision||0;setDraft(record?.draft||blank());setBaseline(JSON.stringify(record?.draft||blank()));setSavedAt(record?.savedAt);}},[record?.revision]);
 useEffect(()=>{onDirty(dirty);},[dirty]);
 async function run(action){
  if(busy||saving.current)return false;saving.current=true;setError('');
  try{
   const result=await onAction(allTeams?action.replace('daily-demo-','daily-teaching-'):action,{...(!allTeams?{groupId}:{}),exampleId:example.id,packVersion:daily.packVersion,revision:revision.current,...(action==='daily-demo-save'?{draft}:{})});
   if(result){revision.current=result.revision;if(action==='daily-demo-save'){const saved=result.draft||draft;setDraft(saved);setBaseline(JSON.stringify(saved));setSavedAt(result.at);onDirty(false);}else onDirty(dirtyRef.current);return result;}
   setError('The change was not saved. Your notes are still here. Refresh the saved status before retrying.');return false;
  }catch(failure){setError(failure.message);return false;}finally{saving.current=false;}
 }
 const sameShared=record?.shared&&Object.keys(blank()).every(key=>record.shared[key]===draft[key])&&(!allTeams||audience.every(team=>team.shared));
 const published=Boolean(sameShared)&&!dirty;
 const publishHint=busy?'Saving your change…':dirty?'Save your changes before publishing.':published?'This version is already published to all your teams. You can switch examples or edit it to publish an update.':!record?'Save your draft before publishing.':v2DemoPublishIssues(draft,index).join(' ')||'Your saved draft is ready to publish.';
 return <><article className="v2-demo-question" aria-label="Approved demonstration question"><header><span className="bubv2-eyebrow">WORKED EXAMPLE {index+1} · {flow.short.toUpperCase()} · UNSCORED</span><span className="v2-demo-question-state">{record?.shared?'Published':'Draft'}</span></header><h3>{example.title}</h3><p className="v2-demo-question-prompt">{example.prompt}</p><footer>{flow.chatRequired&&<a className="btn" href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer">Open ChatGPT <ExternalLink size={16} aria-hidden="true"/></a>}<button type="button" className="btn v2-demo-present" onClick={()=>setPresent(true)}><MonitorPlay size={17}/>Present published demonstration</button><small>Use a projector or screen sharing for live research.</small></footer></article>{audienceView}<div className="v2-demo-status" role="status"><strong>{record?.shared?'Published':'Private draft'}</strong><span>{dirty?'Unsaved changes · click Save draft':savedAt?'Draft saved':'No notes saved yet'}</span><span>{record?.shared?'Published copy available to players':'Draft is private'}</span></div>
 <section className="v2-demo-response"><header><span className="v2-demo-flow-label">{flow.label}</span><h3>Your demonstration</h3><p>{flow.guidance}</p></header>
 <div className="v2-demo-editors">{flow.chatRequired&&<><label>Full conversation link <small>Required</small><input aria-label="Demo Full conversation link" aria-required="true" type="text" value={draft.chatLink} maxLength={2048} readOnly={frozen} disabled={busy} onChange={event=>{setError('');setDraft(old=>({...old,chatLink:event.target.value}));}}/></label><p className="bubv2-muted">Both ChatGPT /c/ and /share/ conversation links are accepted. Use a shared link when players need to open the conversation.</p></>}<label>{flow.findingsLabel}<small>Required to publish</small><textarea aria-label={`Demo ${flow.findingsLabel}`} aria-required="true" placeholder={flow.understandingHint} value={draft.understanding} maxLength={flow.chatRequired?12000:6000} readOnly={frozen} disabled={busy} onChange={event=>{setError('');setDraft(old=>({...old,understanding:event.target.value}));}}/></label></div></section>
 {error&&<p role="alert" className="bubv2-message">{error}</p>}
 {!frozen&&<><div className="bubv2-actions v2-demo-actions"><button type="button" className="btn" disabled={busy||!dirty} onClick={()=>run('daily-demo-save')}><Save size={16}/>{!dirty&&savedAt?'Draft saved':'Save draft'}</button><button type="button" className="btn primary" disabled={busy||dirty||!record||sameShared||!!v2DemoPublishIssues(draft,index).length} onClick={()=>run('daily-demo-publish')}><Share2 size={16}/>{published?'Published':record?.shared?'Publish updates':'Publish to my teams'}</button></div><p className="v2-demo-publish-note" role="status">{publishHint}</p></>}
 <BubV2SharedDemo demo={record} flow={flow} timeZone={daily.timeZone}/>
 {present&&<BubV2Dialog title={example.title} kicker={`${flow.short.toUpperCase()} · PRESENTATION`} portal close={()=>setPresent(false)}><div className="v2-demo-presentation"><p>{example.prompt}</p><BubV2SharedDemo demo={record} flow={flow}/></div></BubV2Dialog>}
 </>;
}
