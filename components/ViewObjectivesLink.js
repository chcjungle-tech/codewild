"use client";
import { useState } from "react";
import { Target } from "lucide-react";
import { flushPendingWork } from "./useSavedWork";
import { WorkspaceAnchor } from "./WorkspaceLink";

export default function ViewObjectivesLink({level=1,ownerId,phase="1"}) {
  const [error,setError]=useState(""), [busy,setBusy]=useState(false);
  const href=`/gamer/objectives?level=${level}${phase === "1" ? "&phase=1" : ""}`;
  return <span className="view-objectives-link"><WorkspaceAnchor className="btn" href={href} aria-disabled={busy} onClick={async(e)=>{
    e.preventDefault(); if(busy)return; setBusy(true); setError("");
    const destination = e.currentTarget.href;
    try {await flushPendingWork(ownerId); window.location.assign(destination);}
    catch {setError("Your work could not be saved. Try opening objectives again.");setBusy(false);}
  }}><Target size={16}/>{busy?"Saving…":"View objectives"}</WorkspaceAnchor>{error&&<span role="alert">{error}</span>}</span>;
}
