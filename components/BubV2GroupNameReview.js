"use client";
import { useState, useRef } from "react";
import { BubV2StaffPanel as Panel } from "./BubV2Guidance";
import WorkspaceLink from "./WorkspaceLink";

export default function BubV2GroupNameReview({busy,onPreview,onAction}) {
  const [rows,setRows] = useState(null), [loading,setLoading] = useState(false), [error,setError] = useState("");
  const pending = useRef(false);
  async function refresh() {
    if(pending.current || busy) return; pending.current = true; setLoading(true); setError("");
    try { const result = await onPreview(); setRows(result.rows); } catch(failure) { setError(failure.message); setRows(null); }
    finally { pending.current = false; setLoading(false); }
  }
  return <Panel title="Review team names" className="bubv2-team-name-review"><p>Use the name CC saved in Manage teams when the players and MC match exactly. Each correction is recorded for review.</p>
    <button type="button" className="btn" disabled={busy || loading} onClick={refresh}>{loading ? "Checking teams…" : "Review team names"}</button>
    <WorkspaceLink className="btn" href="/centre-command/college-management">Manage teams</WorkspaceLink>
    {error && <p className="bubv2-message bubv2-error" role="alert">{error}</p>}
    {rows && <div className="bubv2-staff-group-list">{rows.map(row=><Correction key={`${row.groupId}-${row.previewHash}`} row={row} busy={busy || loading} onAction={onAction} onSaved={()=>setRows(old=>old.map(item=>item.groupId===row.groupId?{...item,currentName:item.newName,status:"CURRENT"}:item))}/>)}</div>}
  </Panel>;
}

export function Correction({row,busy,onAction,onSaved}) {
  const [reason,setReason] = useState(""), [reviewed,setReviewed] = useState(false);
  const request = useRef(null), pending = useRef(false);
  return <article><h3>{row.currentName}</h3><p>{row.status === "CURRENT" ? "Team name is current." : row.status === "READY" ? <>Suggested team name: <strong>{row.newName}</strong></> : "Manual review needed"}</p><p>{row.explanation}</p>
    <p>Players: {row.matchingPlayers?.join(", ") || "No active matching players"}</p><p>MC: {row.commanderName}</p>
    {row.status === "READY" && <form onSubmit={async event=>{event.preventDefault(); if(pending.current || busy || !reviewed) return;
      const body = {groupId:row.groupId,sourceTeamId:row.sourceTeamId,labelVersion:row.labelVersion,previewHash:row.previewHash,reason,reviewed};
      const signature=JSON.stringify(body); if(request.current?.signature !== signature) request.current={signature,id:globalThis.crypto.randomUUID()};
      pending.current=true; try { if(await onAction("group-name-update",{...body,requestId:request.current.id})) onSaved(); } finally {pending.current=false;}
    }}><fieldset disabled={busy}><legend className="bubv2-sr">Confirm {row.currentName} team name</legend><label>Correction reason<textarea aria-label="Correction reason" required minLength={10} maxLength={2000} value={reason} onChange={e=>setReason(e.target.value)}/></label>
      <label className="bubv2-check"><input type="checkbox" checked={reviewed} onChange={e=>setReviewed(e.target.checked)}/>I reviewed the matching players, MC and team name.</label>
      <button type="submit" className="btn primary" disabled={busy || !reviewed || reason.trim().length<10}>Confirm team name</button>
    </fieldset></form>}
  </article>;
}
