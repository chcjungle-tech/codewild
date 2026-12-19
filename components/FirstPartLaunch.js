"use client";
import {useRef,useState} from "react";
import {Play,CheckCircle2} from "lucide-react";
import {Panel} from "./ui";
import Link from "./WorkspaceLink";
import { programmePath } from "@/lib/workspace-navigation.js";
import { originalLevelOne } from "@/lib/original-level-one.js";

export default function FirstPartLaunch({data,act}) {
  const pending=useRef(false),[busy,setBusy]=useState(false),[error,setError]=useState("");
  if(data.user.role!=="CENTRE_COMMAND")return null;
  const programme=data.weekOneProgram,core=originalLevelOne(programme),locked=Boolean(programme?.locked);
  const hasWork=Boolean(data.dayOne?.records?.length || programme?.attempts?.length);
  async function open(){
    if(pending.current)return;pending.current=true;setBusy(true);setError("");
    try{const result=await act("week1/program/prepare-core-level-one",{},"Original Level 1 workflow selected. Configure and review its four questions and schedule before opening Day 1.");if(result===false)setError("Level 1 could not be prepared. Check the error and try again.");}
    catch(failure){setError(failure.message);}
    finally{pending.current=false;setBusy(false);}
  }
  return <Panel title="Level 1 · Original Phase 1 workflow" kicker="ONE INDEPENDENT RESEARCH BASELINE" className="first-part-launch">
    <div className="first-part-launch-content"><div><h3>{locked?"Results are finalised":core?"Prepare, review and release":"Restore the original Level 1 workflow"}</h3><p>One research mission, four configurable genres and 90 minutes from Begin. Learners submit one shared AI conversation; CC verifies the link and records the private 50/50 AI and human baseline.</p><small>{hasWork&&!core?"This cohort already has learner work and retains its saved workflow. Use a new cohort for the original baseline.":"CC reviews the schedule and questions and publishes Game Rules. MC or CC opens and closes Day 1, then explicitly releases Day 2. Marking may remain pending."}</small></div><button type="button" className="btn primary" disabled={busy||core||hasWork||locked} onClick={open}>{core?<CheckCircle2 size={18}/>:<Play size={18}/>} {busy?"Preparing…":locked?"Results finalised":core?"Original workflow selected":"Set up original Level 1"}</button></div>
    <div className="button-row"><Link className="btn" href={`${programmePath("CENTRE_COMMAND","setup")}#level-one-setup`}>Schedule & four questions</Link><Link className="btn" href={programmePath("CENTRE_COMMAND","rules-approvals")}>Game Rules & day release</Link></div>
    {error&&<p className="danger-text" role="alert">{error}</p>}
  </Panel>;
}
