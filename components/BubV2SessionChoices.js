"use client";
import { ArrowRight } from "lucide-react";
import BubV2DeleteSession,{BubV2DeleteSessionButton} from "./BubV2DeleteSession";

export default function BubV2SessionChoices({list,selectedId,busy,canDelete=false,onSelect,onAction,onDelete}) {
  return <div className="bubv2-session-list">{list.map(run=><article className="bubv2-session-card" key={run.id} aria-label={run.name}>
    <button type="button" className={`bubv2-session ${selectedId===run.id?"is-active":""}`} onClick={()=>onSelect(run.id)} disabled={busy} aria-pressed={selectedId===run.id}>
      <span><strong>{run.name}</strong><small>Version 2 · Day 1</small></span><ArrowRight size={18} aria-hidden="true"/>
    </button>
    {canDelete&&<div className="bubv2-session-card-actions">{onDelete?<BubV2DeleteSessionButton programme={run} busy={busy} onClick={()=>onDelete(run)}/>:<BubV2DeleteSession programme={run} busy={busy} onAction={(action,body)=>onAction(action,{...body,runId:run.id})}/>}</div>}
  </article>)}</div>;
}
