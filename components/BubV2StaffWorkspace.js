"use client";
import BubV2AdvanceReleases from "./BubV2AdvanceReleases";
import {V2UnreadDot} from './BubV2Inbox';
import {v2InboxDestination,v2InboxIndicators} from '@/lib/bub-v2-inbox-ui.js';
import BubV2StageProgress from './BubV2StageProgress';
import BubV2DemoWorkspace from './BubV2DemoWorkspace';
import {advanceEnabled} from "@/lib/bub-v2-advance-ui.js";
import { useEffect, useImperativeHandle, useRef, useState } from "react";
import { ArrowRight, CalendarDays, Users, Wallet } from "lucide-react";
import BubV2GroupNameReview from "./BubV2GroupNameReview";
import BubV2RosterEditor from "./BubV2RosterEditor";
import BubV2DeleteSession,{BubV2DeleteSessionDialog} from "./BubV2DeleteSession";
import BubV2SessionChoices from "./BubV2SessionChoices";
import { Badge } from "./ui";
import { BubV2Info, BubV2Tabs, BubV2KeptPane, BubV2StaffPanel as Panel, BubV2Dialog as Modal } from "./BubV2Guidance";
import { BubV2ContentEditor, BubV2McOpening, BubV2InductionSupport, v2DayTime } from "./BubV2DayPanel";
import { BubV2ForestEditor, BubV2ForestStaff } from "./BubV2ForestPanel";
import { BubV2DailyEditor, BubV2DailyStaff } from "./BubV2DailyPanel";
import { BubV2DiscoveryStaff, useCommand } from "./BubV2DiscoveryPanel";
import BubV2CompletionPanel, { BubV2PrivateReview } from "./BubV2CompletionPanel";
import BubV2CompletionPolicy from "./BubV2CompletionPolicy";
import BubV2QuestPanel from "./BubV2QuestPanel";
import { scopeV2StaffDetail, v2StaffReadiness, v2StaffInitialLearner,v2CurrentStaffSelection } from "@/lib/bub-v2-staff-ui.js";

const ccTabs = [["overview","Overview"],["content","Content"],["groups","Groups"],["reviews","Reviews"],["rewards","Rewards"]];
const mcTabs = [["overview","Today"],["learners","Learners"],["releases","Releases"],["demonstrations","Demonstrations"],["questions","Questions"],["close","Close day"]];
const copyState = value => ({ UNCONFIGURED:"Not configured", DRAFT:"Draft", APPROVED:"Approved", RELEASED:"Released", OPEN:"Open", CLOSED:"Closed" })[value] || "Not configured";

export default function BubV2StaffWorkspace({ user, detail, list, busy, canPrepare, onAction, onGroupNamePreview, onRosterLoad, onSelect, onOpenSetup,onRosterOpenChange, inboxNavigationRef }) {
  const [rosterOpen,setRosterOpen]=useState(false),rosterTrigger=useRef(null);
  useEffect(()=>{onRosterOpenChange?.(rosterOpen);return()=>onRosterOpenChange?.(false);},[rosterOpen,onRosterOpenChange]);
  const closeRoster=()=>{setRosterOpen(false);setTimeout(()=>rosterTrigger.current?.focus({preventScroll:true}),0);};
  const [deleteTarget,setDeleteTarget]=useState(null);
  const cc = user.role === "CENTRE_COMMAND", [section,setSection] = useState("overview"), [content,setContent] = useState("base"), [review,setReview] = useState("discovery"), [reward,setReward] = useState("policy"), [release,setRelease] = useState("day"), [learnerTab,setLearnerTab] = useState("induction"), [chooser,setChooser] = useState(false);
  const [groupId,setGroupId] = useState(detail.groups?.[0]?.id || ""), [learnerId,setLearnerId] = useState(() => v2StaffInitialLearner(detail,cc)), [dirty,setDirty] = useState({});
  const dirtyRef = useRef({}), act = useCommand(onAction);
  const selection=v2CurrentStaffSelection(detail,cc,groupId,learnerId);
  const selected = cc ? detail : scopeV2StaffDetail(detail, selection.groupId), learner = scopeV2StaffDetail(detail, cc ? null : selection.groupId, selection.learnerId);
  useEffect(()=>{
    if(selection.groupId!==groupId||selection.learnerId!==learnerId){
      setGroupId(selection.groupId);setLearnerId(selection.learnerId);dirtyRef.current={};setDirty({});
    }
  },[selection.groupId,selection.learnerId,groupId,learnerId]);
  const mark = (key,value) => { dirtyRef.current = { ...dirtyRef.current, [key]: value }; setDirty(dirtyRef.current); };
  function markEdited(key) {
    if (dirtyRef.current[key]) return;
    // Protect navigation immediately, but let the input's own change handler
    // commit its value before rerendering its parent. Updating during capture
    // restores controlled inputs too early and swallows native keystrokes.
    dirtyRef.current = { ...dirtyRef.current, [key]: true };
    // A microtask can still run between native capture and bubble listeners.
    // A new task lets the complete browser input/change event finish first.
    setTimeout(() => setDirty({ ...dirtyRef.current }),0);
  }
  function discard() {
    if (Object.values(dirtyRef.current).some(Boolean) && !window.confirm("You have unsaved work in this session. Discard it and change context?")) return false;
    return true;
  }
  useEffect(() => {
    const scopeValues = new Map(Array.from(document.querySelectorAll('select[aria-label="Switch college"],select[aria-label="Switch cohort"]')).map(node => [node, node.value]));
    const changingScope = event => {
      const control = event.target;
      if (!scopeValues.has(control)) return;
      if (Object.values(dirtyRef.current).some(Boolean) && !discard()) {
        control.value = scopeValues.get(control); event.preventDefault(); event.stopPropagation();
      } else scopeValues.set(control, control.value);
    };
    const unload = event => { if (Object.values(dirtyRef.current).some(Boolean)) { event.preventDefault(); event.returnValue = ""; } };
    const leaving = event => {
      const link = event.target.closest?.("a[href]");
      if (!link || event.defaultPrevented || link.target === "_blank" || link.href === location.href || link.getAttribute("href").startsWith("#")) return;
      if (Object.values(dirtyRef.current).some(Boolean) && !discard()) { event.preventDefault(); event.stopPropagation(); }
    };
    window.addEventListener("beforeunload",unload); document.addEventListener("click",leaving,true); document.addEventListener("change",changingScope,true);
    return () => { window.removeEventListener("beforeunload",unload); document.removeEventListener("click",leaving,true); document.removeEventListener("change",changingScope,true); };
  }, []);
  function action(key) { return async (name,body = {}) => {
    // Activity services require an idempotent intent. Induction commands retain
    // their existing exact payload shape; their panels own any support intent.
    const result = await (/^(forest-|daily-|completion-|quest-|discovery-)/.test(name) ? act(name,body) : onAction(name,body));
    if (result) mark(key,false); return result;
  }; }
  function pane(key, active, label, children) { return <BubV2KeptPane key={key} active={active} label={label} onDiscard={() => mark(key,false)} onEdit={event => { if (!["Find learner","Search Classroom time zone"].includes(event.target.getAttribute("aria-label"))) markEdited(key); }}>{children}</BubV2KeptPane>; }
  useEffect(() => {
    const frozen = { "content-base": Boolean(detail.day?.contentFrozen)||["OPEN","CLOSED"].includes(detail.day?.state), "content-forest": detail.forest?.state === "RELEASED", "content-daily": detail.daily?.state === "RELEASED", "reward-policy": detail.completion?.policyFrozen };
    for (const [key,value] of Object.entries(frozen)) if (value && dirtyRef.current[key]) mark(key,false);
  }, [detail.day?.contentFrozen,detail.day?.state,detail.forest?.state,detail.daily?.state,detail.completion?.policyFrozen]);
  function chooseLearner(id) {
    if (busy || id === learnerId) return;
    const keys = Object.keys(dirtyRef.current).filter(key => /^(review-|learner-|reward-mastery|reward-settlement)/.test(key));
    if (keys.some(key => dirtyRef.current[key]) && !window.confirm("Discard unsaved reviews for this learner and choose another learner?")) return;
    keys.forEach(key => { dirtyRef.current[key] = false; }); setDirty({ ...dirtyRef.current }); setLearnerId(id);
  }
  function chooseGroup(id) { if (!busy && id !== groupId && discard()) { dirtyRef.current = {}; setDirty({}); setGroupId(id); setLearnerId(detail.enrollments.find(row => row.groupId === id)?.userId || ""); } }
  const [inboxExample,setInboxExample]=useState(null);
  const unread=v2InboxIndicators(detail.inbox,user.role),[inboxFocus,setInboxFocus]=useState(''),inboxHeading=useRef(null);
  const tabDots=(name)=>Object.fromEntries(Object.entries(unread.tabs).filter(([key])=>key.startsWith(name+':')).map(([key,count])=>[key.slice(name.length+1),count]));
  useImperativeHandle(inboxNavigationRef,()=>({navigate(target,message){
    if(busy||rosterOpen)return false;
    const next=v2InboxDestination(user.role,target),enrolled=target.userId?detail.enrollments.find(row=>row.userId===target.userId):null;
    if(target.userId&&!enrolled)return false;
    const nextGroup=enrolled?.groupId||target.groupId;
    if((nextGroup&&nextGroup!==selection.groupId||target.userId&&target.userId!==selection.learnerId)&&!discard())return false;
    if(nextGroup&&detail.groups.some(row=>row.id===nextGroup))setGroupId(nextGroup);
    if(target.userId)setLearnerId(target.userId);else if(nextGroup)setLearnerId(detail.enrollments.find(row=>row.groupId===nextGroup)?.userId||'');
    if(nextGroup&&nextGroup!==selection.groupId||target.userId&&target.userId!==selection.learnerId){dirtyRef.current={};setDirty({});}
    if(target.exampleId)setInboxExample(old=>({exampleId:target.exampleId,nonce:(old?.nonce||0)+1}));
    setSection(next.section||'overview');
    if(next.section==='content')setContent(next.tab);
    if(next.section==='reviews')setReview(next.tab);
    if(next.section==='learners')setLearnerTab(next.tab);
    if(next.section==='releases')setRelease(next.tab==='base'?'day':next.tab);
    if(next.section==='rewards')setReward(next.tab||'history');
    setInboxFocus(message?.title||'Activity update');setTimeout(()=>{inboxHeading.current?.focus({preventScroll:true});inboxHeading.current?.scrollIntoView({block:'nearest'});},80);return true;
  }}));
  const advance=advanceEnabled(detail);
  const ready = v2StaffReadiness(detail);
  const configure = id => { if (id === "policy") { setSection("rewards"); setReward("policy"); } else { setSection("content"); setContent(id); } };
  const zone = detail.day?.schedule?.timeZone;
  return <div className="bubv2-staff-workspace" data-roster-open={rosterOpen}>
    <div className="bubv2-roster-host">{cc&&canPrepare&&rosterOpen&&<BubV2RosterEditor busy={busy} onLoad={onRosterLoad} onClose={closeRoster} onSave={body=>onAction("roster-update",body)}/>}</div>
    <section className="bubv2-session-context" aria-label="Current Day 1 session"><div><span className="eyebrow">CURRENT SESSION</span><h2>{detail.programme.name}</h2><p><CalendarDays size={14} />{detail.day?.schedule ? `${v2DayTime(detail.day.schedule.startAt,zone)} – ${v2DayTime(detail.day.schedule.endAt,zone)}` : "Set the class schedule in Content"}</p></div>
      <div className="bubv2-session-actions"><Badge>{copyState(detail.day?.state)}</Badge><button type="button" className="btn" disabled={busy} onClick={() => setChooser(true)}>Change session</button>{cc && canPrepare && <button ref={rosterTrigger} type="button" className="btn bubv2-button bubv2-secondary" disabled={busy} onClick={()=>setRosterOpen(true)}>Manage teams and MCs</button>} {cc && canPrepare && <BubV2DeleteSession programme={detail.programme} busy={busy} onAction={onAction} onBeforeOpen={discard}/>}<BubV2Info label="Session and balance rules"><p>This is the selected Version 2 session. Energy stays at five in Week 1. Each temporary group starts with 500 Question Credits. Ordinary help is free. Competition uses a 30-credit stake and a separate +50 for Good.</p><p>Marks, seeds and trophies need their own approved rules and evidence. Pending marking does not prevent operational closure.</p></BubV2Info></div>
    </section>
    <BubV2Tabs label="Day 1 workspace sections" unread={unread.sections} items={cc ? ccTabs : mcTabs} value={section} onChange={setSection} />
    {!cc && section!=="demonstrations" && <div className="bubv2-group-selector"><span>Group in view</span>{detail.groups.map(group => <button type="button" className="btn" key={group.id} disabled={busy} aria-pressed={selection.groupId === group.id} onClick={() => chooseGroup(group.id)}>{group.name}<V2UnreadDot count={unread.groups[group.id]}/></button>)}</div>}
    {inboxFocus&&<p ref={inboxHeading} tabIndex={-1} className="bubv2-inbox-context" role="status">Opened from inbox: {inboxFocus}</p>}
    {Object.values(dirty).some(Boolean) && <p className="bubv2-unsaved-note" role="status">Unsaved work is kept when you switch sections. Save it before leaving this session.</p>}
    {pane("overview",section === "overview",cc ? "Session overview" : "Today overview",<>
      <div className="bubv2-staff-stats"><span><Users size={17} />Learners in your view <strong>{selected.enrollments.length}</strong></span><span>{selected.groups.length} {selected.groups.length === 1 ? "group" : "groups"}</span><span><Wallet size={17} />Group credits available <strong>{detail.accounts.filter(row => row.asset === "QUESTION_CREDITS" && (cc || row.subjectId === selection.groupId)).reduce((sum,row) => sum+row.balance,0)}</strong></span></div>
      {cc ? <><div className="bubv2-staff-section-title"><div><h2>Prepare your classroom day</h2><p>Open the item you want to configure or review.</p></div><BubV2Info label="How readiness works"><p>Day 1 basics controls whether MC can open induction. Forest and Daily Five have separate approvals and releases. The rubric/reward policy is required for marks and payouts, not for induction.</p><p>Saving an edited pack invalidates its approval. Review and approve its saved revision explicitly.</p></BubV2Info></div>
        <div className="bubv2-readiness-grid">{ready.map(item => <article key={item.id}><div><h3>{item.title}</h3><Badge>{copyState(item.state)}</Badge></div><p>{item.note}</p><small>{item.issues.length ? `${item.issues.length} requirements need attention` : item.state === "UNCONFIGURED" ? "Start with a draft" : "Saved state is up to date"}</small><button type="button" className="btn" onClick={() => configure(item.id)}>{["APPROVED","OPEN","RELEASED","CLOSED"].includes(item.state) ? "Review" : "Configure"} {item.title}<ArrowRight size={16} /></button></article>)}</div></>
      : <Panel title="Your classroom today"><p>{detail.day?.state === "CLOSED" ? "Day 1 is closed. Saved work and staff review remain available." : detail.day?.state === "OPEN" ? "Open Releases for the next stage, or Learners to see who needs help." : advance?"Schedule approved tasks in Releases. Players keep their scheduled opening times and deadlines.":"Awaiting release. Open the approved day when its saved class window begins."}</p><div className="bubv2-actions"><button className="btn primary" onClick={() => setSection("releases")}>Open classroom releases<ArrowRight size={16}/></button><button className="btn" onClick={() => setSection("learners")}>Review learners</button></div><p className="bubv2-muted">{selected.day?.learners.filter(row=>row.clockAt).length || 0}/{selected.enrollments.length} checked in · {selected.discovery?.attempts.filter(row=>row.submittedAt).length || 0} discovery originals submitted</p></Panel>}
    </>)}
    {cc && <>
      {pane("content-nav",section === "content","Content navigation",<BubV2Tabs unread={tabDots("content")} label="Content packs" items={[["base","Day 1 basics"],["forest","Forest"],["daily","Daily Five"]]} value={content} onChange={setContent} />)}
      {pane("content-base",section === "content" && content === "base","Day 1 content editor",detail.day && <Panel title="Day 1 basics" className="bubv2-day-panel"><BubV2ContentEditor day={detail.day} busy={busy} onDirty={()=>markEdited("content-base")} onAction={action("content-base")} /></Panel>)}
      {pane("content-forest",section === "content" && content === "forest","Forest content editor",detail.forest && <Panel title="Knowledge Forest" className="bubv2-forest"><BubV2ForestEditor forest={detail.forest} busy={busy} act={(name,body)=>action("content-forest")(name,{packVersion:detail.forest.packVersion,...body})}/></Panel>)}
      {pane("content-daily",section === "content" && content === "daily","Daily Five content editor",detail.daily && <Panel title="Worked examples and Daily Five" className="bubv2-daily"><BubV2DailyEditor daily={detail.daily} busy={busy} act={(name,body)=>action("content-daily")(name,{packVersion:detail.daily.packVersion,...body})}/></Panel>)}
      {pane("groups",section === "groups","Prepared groups",<><BubV2Groups detail={detail} /><BubV2GroupNameReview busy={busy} onPreview={onGroupNamePreview} onAction={action("groups")}/></>)}
      {pane("reviews-nav",section === "reviews","Review navigation",<><BubV2Roster busy={busy} detail={detail} selected={selection.learnerId} onSelect={chooseLearner}/><BubV2Tabs unread={tabDots("reviews")} label="Evidence reviews" items={[["induction","Induction"],["access","Browser access"],["stages","Stage completion"],["discovery","Conversation usability"],["forest","Forest evidence"],["daily","Daily Five results"],["assessment","Private assessment"],["questions","Question Quest"],["eod","EOD and notes"]]} value={review} onChange={setReview}/></>)}
      {pane("review-questions",section === "reviews" && review === "questions","Question Quest review",<BubV2QuestPanel user={user} detail={detail} busy={busy} onAction={action("review-questions")}/>)}
      {pane("review-eod",section === "reviews" && review === "eod","EOD evidence and notes",<BubV2CompletionPanel key={selection.learnerId} user={user} detail={learner} busy={busy} view="operations" onAction={action("review-eod")}/>)}
      {pane("review-induction",section==='reviews'&&review==='induction','Induction receipts',<Panel title="Induction receipts">{learner.day?.learners.map(row=><p key={row.userId}>Check-in: {row.clockAt?'Saved':'Waiting'} · Handbook: {row.handbookAckAt?'Acknowledged':'Waiting'} · SOD: {row.sodAckAt?'Acknowledged':'Waiting'}</p>)}</Panel>)}
      {pane("review-access",section==='reviews'&&review==='access','Browser access review',learner.daily&&<BubV2DailyStaff view="sessions" daily={learner.daily} detail={learner} busy={busy} act={(name,body)=>action('review-access')(name,{packVersion:detail.daily.packVersion,...body})}/>)}
      {pane("review-stages",section === "reviews" && review === "stages","Stage completion",<BubV2StageProgress key={selection.learnerId} detail={learner} user={user} busy={busy}/>)}
      {pane("review-discovery",section === "reviews" && review === "discovery","Conversation usability",<BubV2DiscoveryStaff key={selection.learnerId} detail={learner} busy={busy} onAction={action("review-discovery")}/>)}
      {pane("review-forest",section === "reviews" && review === "forest","Forest evidence",detail.forest && <BubV2ForestStaff key={selection.learnerId} view="evidence" forest={learner.forest} detail={learner} busy={busy} act={(name,body)=>act(name,{packVersion:detail.forest.packVersion,...body})}/>)}
      {pane("review-daily",section === "reviews" && review === "daily","Daily Five results",detail.daily && <><BubV2DailyStaff key={selection.learnerId} view="attempts" daily={learner.daily} detail={learner} busy={busy} act={(name,body)=>action("review-daily")(name,{packVersion:detail.daily.packVersion,...body})}/><BubV2DemoWorkspace requestedExample={inboxExample} key={`demo-${selection.learnerId}`} daily={learner.daily} groupId={learner.enrollments?.[0]?.groupId} busy={busy} readOnly/></>)}
      {pane("review-assessment",section === "reviews" && review === "assessment","Private baseline assessment",detail.completion && <BubV2PrivateReview key={selection.learnerId} view="assessment" detail={learner} completion={learner.completion} busy={busy} act={action("review-assessment")}/>)}
      {pane("rewards-nav",section === "rewards","Reward navigation",<BubV2Tabs unread={tabDots("rewards")} label="Reward sections" items={[["policy","Rubric and rules"],["mastery","Mastery review"],["settlement","Settlement"],["history","Transactions"]]} value={reward} onChange={setReward}/>)}
      {pane("reward-policy",section === "rewards" && reward === "policy","Rubric and reward policy",detail.completion && <Panel title="Rubric and reward policy"><BubV2CompletionPolicy completion={detail.completion} busy={busy} act={action("reward-policy")}/></Panel>)}
      {["mastery","settlement"].map(kind=>pane(`reward-${kind}`,section === "rewards" && reward === kind,kind === "mastery" ? "Mastery review" : "Reward settlement",<><BubV2Roster busy={busy} detail={detail} selected={learnerId} onSelect={chooseLearner}/>{detail.completion && <BubV2PrivateReview key={selection.learnerId} view={kind} detail={learner} completion={learner.completion} busy={busy} act={action(`reward-${kind}`)}/>}</>))}
      {pane("history",section === "rewards" && reward === "history","Transactions",<BubV2History detail={detail}/>)}
    </>}
    {!cc && <div key={selection.groupId}>
      {pane("learners-nav",section === "learners","Learner navigation",<><BubV2Roster busy={busy} detail={selected} selected={learnerId} onSelect={chooseLearner}/><BubV2Tabs unread={tabDots("learners")} label="Learner details" items={[["stages","Completion"],["induction","Induction"],["discovery","Discovery"],["forest","Forest"],["daily","Daily Five"],["access","Browser access"]]} value={learnerTab} onChange={setLearnerTab}/></>)}
      {pane("learner-stages",section === "learners" && learnerTab === "stages","Stage completion",<BubV2StageProgress key={selection.learnerId} detail={learner} user={user} busy={busy} onAction={action("learner-stages")}/>)}
      {pane("learner-induction",section === "learners" && learnerTab === "induction","Induction receipts and support",<Panel title="Induction and support"><div className="bubv2-staff-stats">{learner.day?.learners.map(row=><span key={row.userId}>Check-in: {row.clockAt ? "Saved" : "Waiting"} · Handbook: {row.handbookAckAt ? "Acknowledged" : "Waiting"} · SOD: {row.sodAckAt ? "Acknowledged" : "Waiting"}</span>)}</div>{learner.day && <BubV2InductionSupport key={selection.learnerId} day={learner.day} people={detail.people} enrollments={learner.enrollments} busy={busy} onAction={action("learner-induction")}/>}</Panel>)}
      {pane("learner-discovery",section === "learners" && learnerTab === "discovery","Discovery progress",<BubV2DiscoveryStaff key={selection.learnerId} detail={learner} busy={busy} onAction={action("learner-discovery")}/>)}
      {pane("learner-forest",section === "learners" && learnerTab === "forest","Forest originals and revisions",learner.forest && <BubV2ForestStaff key={selection.learnerId} view="evidence" forest={learner.forest} detail={learner} busy={busy} act={(name,body)=>action("learner-forest")(name,{packVersion:detail.forest.packVersion,...body})}/>)}
      {["daily","access"].map(kind=>pane(`learner-${kind}`,section === "learners" && learnerTab === kind,kind === "daily" ? "Daily Five attempts" : "Browser requests",learner.daily && <BubV2DailyStaff key={selection.learnerId} view={kind === "daily" ? "attempts" : "sessions"} daily={learner.daily} detail={learner} busy={busy} act={(name,body)=>action(`learner-${kind}`)(name,{packVersion:detail.daily.packVersion,...body})}/>))}
      {advance&&pane("advance-releases",section === "releases","Advance classroom releases",<BubV2AdvanceReleases detail={detail} groupId={selection.groupId} busy={busy} onAction={action("advance-releases")}/>)}
      {!advance&&pane("releases-nav",section === "releases","Release navigation",<BubV2Tabs unread={tabDots("releases")} label="Classroom release stages" items={[["day","Induction and SOD"],["forest","Forest stages"],["daily","Examples and quiz"]]} value={release} onChange={setRelease}/>)}
      {!advance&&pane("release-day",section === "releases" && release === "day","Open Day 1 and SOD",selected.day && <Panel title="Open Day 1 and release SOD"><BubV2McOpening day={selected.day} busy={busy} onAction={action("release-day")}/></Panel>)}
      {!advance&&pane("release-forest",section === "releases" && release === "forest","Forest releases",selected.forest && <BubV2ForestStaff view="releases" forest={selected.forest} detail={selected} busy={busy} act={(name,body)=>act(name,{packVersion:detail.forest.packVersion,...body})}/>)}
      {!advance&&pane("release-daily",section === "releases" && release === "daily","Teaching and quiz releases",selected.daily && <BubV2DailyStaff view="releases" daily={selected.daily} detail={selected} busy={busy} act={(name,body)=>act(name,{packVersion:detail.daily.packVersion,...body})}/>)}
      {pane("questions",section === "questions","Question Quest and help",<BubV2QuestPanel user={user} detail={selected} busy={busy} onAction={action("questions")}/>)}

      {pane("close",section === "close","EOD and closure",<BubV2CompletionPanel user={user} detail={selected} busy={busy} view="operations" onAction={action("close")}/>)}
    </div>}
    {!cc&&pane('demonstrations',section==='demonstrations','MC demonstrations',<BubV2DemoWorkspace requestedExample={inboxExample} daily={detail.daily} allTeams busy={busy} onAction={action('demonstrations')} onDirty={value=>mark('demonstrations',value)}/>)}
    {chooser && <Modal title="Choose a Day 1 session" kicker="VOW 2.0 / SESSIONS" portal close={()=>setChooser(false)}><div className="bubv2-session-choices">
      {cc&&canPrepare&&<p>Open a session to review it, or delete an unused session below. Check its name before confirming deletion.</p>}
      <BubV2SessionChoices list={list} selectedId={detail.programme.id} busy={busy} canDelete={cc&&canPrepare} onDelete={run=>{if(discard()){setChooser(false);setDeleteTarget(run);}}} onSelect={id=>{if(id===detail.programme.id||discard()){setChooser(false);onSelect(id);}}}/>
      {canPrepare && <button type="button" className="btn primary" onClick={()=>{if(discard()){setChooser(false);onOpenSetup();}}}>Prepare a new session</button>}</div></Modal>}
    {cc&&canPrepare&&deleteTarget&&<BubV2DeleteSessionDialog key={deleteTarget.id} programme={deleteTarget} busy={busy} onAction={(action,body)=>onAction(action,{...body,runId:deleteTarget.id})} onClose={()=>setDeleteTarget(null)}/>}
  </div>;
}

function BubV2Roster({detail,selected,onSelect,busy}) {
  const [query,setQuery]=useState(""),[page,setPage]=useState(0), name=id=>detail.people?.find(row=>row.id===id)?.name || "Learner";
  const rows=detail.enrollments.filter(row=>name(row.userId).toLowerCase().includes(query.toLowerCase())), last=Math.max(0,Math.ceil(rows.length/8)-1), current=Math.min(page,last);
  return <section className="bubv2-roster"><div className="bubv2-staff-section-title"><h3>Choose a learner</h3><label>Find learner<input aria-label="Find learner" value={query} onChange={event=>{setQuery(event.target.value);setPage(0);}}/></label></div><div className="bubv2-roster-rows">{rows.slice(current*8,current*8+8).map(row=><button type="button" key={row.userId} disabled={busy} aria-pressed={selected===row.userId} onClick={()=>onSelect(row.userId)}><strong>{name(row.userId)}<V2UnreadDot count={(detail.inbox?.messages||[]).filter(item=>!item.readAt&&item.target?.userId===row.userId).length}/></strong><span>{detail.groups.find(group=>group.id===row.groupId)?.name}</span></button>)}</div>{!rows.length&&<p>No matching learners.</p>}{rows.length>8&&<div className="bubv2-pagination"><button className="btn" disabled={!current} onClick={()=>setPage(current-1)}>Previous learners</button><span>{current+1} / {last+1}</span><button className="btn" disabled={current>=last} onClick={()=>setPage(current+1)}>Next learners</button></div>}</section>;
}
function BubV2Groups({detail}) {
  const [page,setPage]=useState(0), rows=detail.groups.slice(page*4,page*4+4);
  return <Panel title="Prepared groups"><p className="bubv2-muted">{detail.enrollments.length} learners · {detail.groups.length} groups. Members and MC assignments are saved for this session. Review team names below to correct a matching team label.</p><div className="bubv2-staff-group-list">{rows.map(group=><article key={group.id}><h3>{group.name}</h3><p>MC: {detail.people?.find(row=>row.id===group.commanderId)?.name || "Assigned MC"}</p><p>{group.members.map(id=>detail.people?.find(row=>row.id===id)?.name || "Learner").join(", ")}</p></article>)}</div>{detail.groups.length>4&&<div className="bubv2-pagination"><button className="btn" disabled={!page} onClick={()=>setPage(page-1)}>Previous groups</button><span>Page {page+1}</span><button className="btn" disabled={(page+1)*4>=detail.groups.length} onClick={()=>setPage(page+1)}>Next groups</button></div>}</Panel>;
}
function BubV2History({detail}) {
  const [page,setPage]=useState(0), rows=detail.ledger || [];
  return <Panel title="Account transaction history"><p className="bubv2-muted">Latest 200 entries · separate Version 2 ledger</p><ul className="bubv2-history">{rows.slice(page*12,page*12+12).map(row=><li key={row.id}><span>{row.asset.replaceAll("_"," ")}<small>{row.kind.replaceAll("_"," ")}</small><small>{(()=>{const account=detail.accounts.find(account=>account.id===row.accountId);return account?.subjectType==="GROUP"?detail.groups.find(group=>group.id===account.subjectId)?.name:detail.people?.find(person=>person.id===account?.subjectId)?.name;})() || "Account"} · Available {row.balanceAfter ?? "—"}{row.debtAfter>0?` · Correction debt ${row.debtAfter}`:""}</small></span><strong>{row.nominalAmount??row.amount}</strong></li>)}</ul>{rows.length>12&&<div className="bubv2-pagination"><button className="btn" disabled={!page} onClick={()=>setPage(page-1)}>Previous transactions</button><span>Page {page+1}</span><button className="btn" disabled={(page+1)*12>=rows.length} onClick={()=>setPage(page+1)}>Next transactions</button></div>}</Panel>;
}
