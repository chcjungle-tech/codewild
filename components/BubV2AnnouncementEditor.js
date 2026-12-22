"use client";
import {V2_DEFAULT_ANNOUNCEMENT} from "@/lib/bub-v2-announcement.js";

export default function BubV2AnnouncementEditor({value,onChange,editing,onEditingChange,readOnly,busy}){
  return <section className="bubv2-sod-editor bubv2-gamer-code-editor" aria-label="Day 1 announcement"><div className="bubv2-gamer-code-heading"><h3>Day 1 announcement</h3>{!readOnly&&<div className="bubv2-actions"><button type="button" className="btn" disabled={busy} onClick={()=>onEditingChange(!editing)}>{editing?"Done editing message":"Edit message"}</button><button type="button" className="btn" aria-label="Restore default announcement" disabled={busy||value===V2_DEFAULT_ANNOUNCEMENT} onClick={()=>{onChange(V2_DEFAULT_ANNOUNCEMENT);onEditingChange(false);}}>Restore default</button></div>}</div>
    {editing&&!readOnly?<label>Announcement message<textarea aria-label="Approved SOD announcement" value={value} maxLength={4000} disabled={busy} onChange={event=>onChange(event.target.value)}/><small>Keep it short and clear. Save the draft when you finish.</small></label>:<p className="bubv2-gamer-code-text">{value||"No announcement saved."}</p>}
    <p className="bubv2-muted">{readOnly?"This is the saved announcement for this session.":"Review and approve this message. Players see it after MC releases SOD."}</p>
  </section>;
}
