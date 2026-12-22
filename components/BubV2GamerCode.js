"use client";
import {V2_DEFAULT_GAMER_CODE,v2GamerCodeItems} from "@/lib/bub-v2-gamer-code.js";

export default function BubV2GamerCode({text}){
  const rules=v2GamerCodeItems(text);
  return <div className="bubv2-gamer-code">{rules?<ol aria-label="VOW Gamer Code rules">{rules.map((rule,index)=><li key={index}>{rule}</li>)}</ol>:<p className="bubv2-gamer-code-text">{text||"No rules saved."}</p>}</div>;
}

export function BubV2GamerCodeEditor({value,onChange,editing,onEditingChange,readOnly,busy}){
  return <section className="bubv2-gamer-code-editor" aria-label="Gamer Code of Conduct"><div className="bubv2-gamer-code-heading"><h3>VOW Gamer Code</h3>{!readOnly&&<div className="bubv2-actions"><button type="button" className="btn" disabled={busy} onClick={()=>onEditingChange(!editing)}>{editing?"Done editing":"Edit rules"}</button><button type="button" className="btn" disabled={busy||value===V2_DEFAULT_GAMER_CODE} onClick={()=>{onChange(V2_DEFAULT_GAMER_CODE);onEditingChange(false);}}>Restore default</button></div>}</div>
    {editing&&!readOnly?<label>Gamer Code of Conduct<textarea aria-label="Gamer Code of Conduct" value={value} maxLength={8000} disabled={busy} onChange={event=>onChange(event.target.value)}/><small>Use short, clear rules. Save the draft when you finish.</small></label>:<BubV2GamerCode text={value}/>}
    <p className="bubv2-muted">{readOnly?"These are the saved rules for this session.":"Review these rules before approving Day 1. Players will read and acknowledge the approved rules."}</p>
  </section>;
}
