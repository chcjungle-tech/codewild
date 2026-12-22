"use client";
import {useState} from "react";
import {V2_DEFAULT_FOREST_PROMPTS,V2_DEFAULT_DISCUSSION_GUIDE} from "@/lib/bub-v2-forest-defaults.js";

export default function BubV2ForestPromptEditor({promptKey,label,value,onChange,readOnly,busy}){
  const [editing,setEditing]=useState(false),guide=promptKey==="discussionGuide",defaultPrompt=guide?V2_DEFAULT_DISCUSSION_GUIDE:V2_DEFAULT_FOREST_PROMPTS[promptKey],kind=guide?"guide":"prompt";
  return <section className={`bubv2-forest-prompt bubv2-gamer-code-editor${guide?" bubv2-discussion-guide":""}`} data-read-only={Boolean(readOnly)} aria-label={label}><div className="bubv2-gamer-code-heading"><h3>{label}</h3>{!readOnly&&<div className="bubv2-actions"><button type="button" className="btn" disabled={busy} onClick={()=>setEditing(!editing)}>{editing?`Done editing ${kind}`:`Edit ${kind}`}</button><button type="button" className="btn" aria-label={guide?"Restore default discussion guide":`Restore default ${label}`} disabled={busy||value===defaultPrompt} onClick={()=>{onChange(defaultPrompt);setEditing(false);}}>Restore default</button></div>}</div>
    {editing&&!readOnly?<label>{label}<textarea aria-label={label} value={value} maxLength={6000} disabled={busy} onChange={event=>onChange(event.target.value)}/></label>:<p className="bubv2-gamer-code-text">{value||`No ${kind} saved.`}</p>}
    <p className="bubv2-muted">{readOnly?(value?`Saved ${kind} for this session.`:`This session has no saved ${kind}.`):guide?"MC uses these questions after everyone submits their own work. Players see the guide after MC releases discussion.":"Players research the topic and find their own examples. Review the prompt before approving Forest."}</p>
  </section>;
}
