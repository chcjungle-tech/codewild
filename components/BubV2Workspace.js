"use client";
import BubV2Inbox from './BubV2Inbox';
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, Check, Clock3, RefreshCw, ShieldCheck, Users, Wallet, Zap } from "lucide-react";
import fetch from "@/lib/college-fetch.js";
import { createForegroundUpdates } from "@/lib/foreground-updates.js";
import { watchBubV2SessionEnd } from "@/lib/bub-v2-session-watch.js";
import PrivateLiveRegion from "./PrivateLiveRegion";
import BubV2DayPanel from "./BubV2DayPanel";
import BubV2DiscoveryPanel from "./BubV2DiscoveryPanel";
import BubV2ForestPanel from "./BubV2ForestPanel";
import BubV2DailyPanel from "./BubV2DailyPanel";
import BubV2QuestPanel from "./BubV2QuestPanel";
import BubV2CompletionPanel from "./BubV2CompletionPanel";
import BubV2StaffWorkspace from "./BubV2StaffWorkspace";
import BubV2Shell from "./BubV2Shell";
import BubV2PlayerJourney from "./BubV2PlayerJourney";
import { BUB_V2_GENRES } from "@/lib/bub-v2-policy.js";
import { BUB_V2_TIMELINE, v2PreparationProblems } from "@/lib/bub-v2-ui.js";
import WorkspaceLink from "./WorkspaceLink";
import { nextV2SessionName, v2SessionNameKey } from "@/lib/bub-v2-session-rules.js";
import BubV2RosterEditor from "./BubV2RosterEditor";
import BubV2SessionChoices from "./BubV2SessionChoices";
import BubV2Toast from "./BubV2Toast";

const roleNames = { CENTRE_COMMAND: "Centre Command", MISSION_COMMANDER: "Mission Commander", GAMER: "Player" };
const noop = () => {};

export function BubV2WorkspaceView({ user, workspace, list = [], detail, busy = false, error = "", status = "", fresh = true,
  preparing = false, options, onSelect = noop, onRefresh = noop, onPrepare = noop, onOpenSetup = noop,
  onRefreshTeams = noop, onGroupNamePreview = noop, onRosterLoad = noop, onCancelSetup = noop, canPrepare = false, onDayAction = noop, returnHref = "/gamer/dashboard" }) {
  const player = user.role === "GAMER";
  const [rosterEditing,setRosterEditing]=useState(false);
  const playerEntry=useRef("journey"),inboxNavigation=useRef(null);
  const inboxControl=detail?<BubV2Inbox key={detail.programme.id} inbox={detail.inbox} user={user} sessionName={detail.programme.name} zone={detail.day?.schedule?.timeZone} ready={fresh} onRead={body=>onDayAction("inbox-read",body)} onNavigate={(target,message)=>inboxNavigation.current?.navigate(target,message)??false}/>:null;
  if(player)return <BubV2PlayerJourney forest initialScene={detail?playerEntry.current:"journey"} onSceneChange={next=>{playerEntry.current=next;}} key={detail?.programme.id||"choose-session"} user={user} workspace={workspace} list={list} detail={detail} busy={busy} error={error} status={status} fresh={fresh} onSelect={id=>{playerEntry.current="day";onSelect(id);}} onRefresh={onRefresh} onAction={onDayAction} returnHref={returnHref}/>;
  return <BubV2Shell user={user} workspace={workspace} inboxControl={inboxControl} unreadCount={detail?.inbox?.unread||0}><div className="bubv2" data-role={user.role}>
    <div id="bubv2-main" className="bubv2-main" data-roster-editing={rosterEditing}>
      <div className="page-heading bubv2-heading"><div><p className="bubv2-eyebrow">BEFORE YOU BOARD / DAY 1</p>
        <h1>VOW 2.0 · Day 1</h1>
        <p>{player ? "Follow your released activities and keep track of your work." : "Prepare, release and review your classroom day."}</p></div>
        <div className="v2-inbox-heading-actions"><button className="btn bubv2-button bubv2-secondary" onClick={onRefresh} disabled={busy}><RefreshCw size={16} /> Refresh</button></div></div>
      {error && <div className="bubv2-message bubv2-error" role="alert">{error}</div>}
      {status && <p className="bubv2-status" role="status">{status}</p>}
      {detail?.testingTime?.active&&<p className="bubv2-message" role="status">Temporary testing mode: clock waits and time limits are paused for this session. Required work and approvals still apply.</p>}
      {!fresh && <p className="bubv2-message" role="status">Checking your current access. Saved session details will return after verification.</p>}
      <PrivateLiveRegion ready={fresh} hideOnBackground={false}>
        {!player && detail && !preparing ? <BubV2StaffWorkspace inboxNavigationRef={inboxNavigation} key={detail.programme.id} user={user} detail={detail} list={list} busy={busy} canPrepare={canPrepare} onAction={onDayAction} onGroupNamePreview={onGroupNamePreview} onRosterLoad={onRosterLoad} onSelect={onSelect} onOpenSetup={onOpenSetup} onRosterOpenChange={setRosterEditing} /> : <>
        <section className="bubv2-section bubv2-session-picker" aria-label="Version 2 sessions"><div className="bubv2-section-head"><div><h2>Choose your Day 1 session</h2></div>
          {canPrepare && <button className="btn primary bubv2-button" onClick={onOpenSetup} disabled={busy || preparing}>Prepare a new session <ArrowRight size={16} /></button>}</div>
          {canPrepare && list.length>0 && <p className="bubv2-session-help">Open a session to review it, or use Delete session beside the session you want to remove.</p>}
          {list.length > 0 ? <BubV2SessionChoices list={list} selectedId={detail?.programme.id} busy={busy} canDelete={user.role==="CENTRE_COMMAND"&&canPrepare} onSelect={onSelect} onAction={onDayAction}/>
            : <div className="bubv2-empty"><Users size={28} /><h3>{player ? "Your session is being prepared." : "No Version 2 session yet."}</h3>
              <p>{canPrepare ? "Arrange your learners into groups and assign their MCs to prepare the first session." : "Your assigned session will appear here when Centre Command prepares it."}</p></div>}
        </section>
        {preparing && options && <BubV2PreparationForm key={options.key} options={options} busy={busy} onSubmit={onPrepare} onRefreshTeams={onRefreshTeams} onCancel={onCancelSetup} onRosterOpenChange={setRosterEditing} />}
        {player && detail && <>
          {detail.day?.state === "CLOSED" && <p className="bubv2-message" role="status">Day 1 is operationally closed. Saved work remains available; private staff marking may still be pending. Day 2 stays locked.</p>}
          <div className="bubv2-overview"><section className="bubv2-welcome"><span className="bubv2-tag"><Check size={14} /> {detail.day?.state === "CLOSED" ? "Day 1 closed" : detail.day?.state === "OPEN" ? "Day 1 open" : "Session prepared"}</span>
            <h2>{detail.programme.name}</h2><p>{detail.day?.state === "CLOSED" ? "Saved work remains available. Staff review may still be pending." : detail.day?.state === "OPEN" ? "Follow the released activities below." : "Prepared. Waiting for MC to open the approved day."}</p>
            <span className="bubv2-duration"><Clock3 size={17} /> 240 minutes, including a 10-minute break</span></section>
            <section className="bubv2-balances" aria-label="Version 2 balances">
              {player ? <Balance icon={Zap} label="Your energy" amount={detail.accounts.find(row => row.asset === "ENERGY")?.balance ?? "—"} note="Stays at 5 during Week 1" />
                : <Balance icon={Users} label="Learners in your view" amount={detail.enrollments.length} note={`${detail.groups.length} assigned ${detail.groups.length === 1 ? "group" : "groups"}`} />}
              <Balance icon={Wallet} label={player ? "Your group credits" : "Group credits available"} amount={detail.accounts.filter(row => row.asset === "QUESTION_CREDITS").reduce((total, row) => total + row.balance, 0)} note={player ? "Shared by your group" : "500 opening credits per group"} />
            </section></div>
          <BubV2DayPanel key={detail.programme.id} user={user} detail={detail} busy={busy} onAction={onDayAction} />
          <BubV2DiscoveryPanel key={`discovery-${detail.programme.id}`} user={user} detail={detail} busy={busy} onAction={onDayAction} />
          <BubV2ForestPanel key={`forest-${detail.programme.id}`} user={user} detail={detail} busy={busy} onAction={onDayAction} />
          <BubV2DailyPanel key={`daily-${detail.programme.id}`} user={user} detail={detail} busy={busy} onAction={onDayAction} />
          <BubV2QuestPanel key={`quest-${detail.programme.id}`} user={user} detail={detail} busy={busy} onAction={onDayAction} />
          <BubV2CompletionPanel key={`completion-${detail.programme.id}`} user={user} detail={detail} busy={busy} onAction={onDayAction} />
          <div className="bubv2-columns"><section className="bubv2-section"><div className="bubv2-section-head"><div><h2>Your Day 1 journey</h2></div><span className="bubv2-muted">{detail.day?.state === "CLOSED" ? "Day 1 closed · saved journey" : detail.day?.state === "OPEN" ? "Your MC releases each stage" : "Awaiting release"}</span></div>
            <ol className="bubv2-timeline">{BUB_V2_TIMELINE.map(([time, title, description], index) => <li key={title}><span className="bubv2-step">{index + 1}</span><div><small>MIN {time}</small><h3>{title}</h3><p>{description}</p></div></li>)}</ol></section>
            <div className="bubv2-side"><section className="bubv2-section">{detail.discovery?.discoverySource === "PREDEFINED_7" ? <><h2>Seven research routes</h2><p>Choose from seven saved random genres from the 17-genre bank. Lock an available genre, then confirm one of its three predefined questions.</p></> : <><h2>Four ways to get curious.</h2><div className="bubv2-genres">{BUB_V2_GENRES.map(genre => <span key={genre.id}>{genre.name}</span>)}</div><p className="bubv2-muted">Discovery uses three approved scenarios per genre. One is assigned when you start.</p></>}</section>
              <section className="bubv2-section"><ShieldCheck size={23} /><h2>Your balances have their own rules.</h2><p>Energy stays at five during Week 1. Question Credits belong to the group.</p><p className="bubv2-muted">Competition uses a 30-credit stake and +50 for a Good question. Only competition entries spend credits. Ordinary help stays free.</p></section></div></div>
          <section className="bubv2-section"><h2>{player ? "Meet your group" : "Prepared groups"}</h2><div className="bubv2-groups">{detail.groups.map(group => {
            const name = id => detail.people?.find(person => person.id === id)?.name || "Group member";
            const balance = detail.accounts.find(row => row.subjectId === group.id && row.asset === "QUESTION_CREDITS");
            return <article className="bubv2-group" key={group.id}><div><h3>{group.name}</h3><span>{balance?.balance ?? "—"} credits</span></div>{balance?.correctionDebt > 0 && <p className="bubv2-message">Correction debt: {balance.correctionDebt} credits · competition spending blocked</p>}<p>MC: <strong>{name(group.commanderId)}</strong></p><ul>{group.members.map(id => <li key={id}>{name(id)}{id === user._id ? " (you)" : ""}</li>)}</ul></article>;
          })}</div></section>
          <section className="bubv2-section"><div className="bubv2-section-head"><div><h2>Account transaction history</h2></div><span className="bubv2-muted">Latest 200 entries · separate Version 2 ledger</span></div>
            <ul className="bubv2-history">{detail.ledger.map(row => { const account = detail.accounts.find(account => account.id === row.accountId);
              const owner = account?.subjectType === "GROUP" ? detail.groups.find(group => group.id === account.subjectId)?.name : detail.people?.find(person => person.id === account?.subjectId)?.name;
              const labels = { ENERGY: "Energy", QUESTION_CREDITS: "Question Credits", TROPHIES: "Trophies", SEEDS: "Seeds" }, kinds = { OPENING: "Opening balance", STAKE: "Competition stake", GOOD_AWARD: "Good question award", CREDIT_CORRECTION: "CC credit correction", REWARD: "Approved reward", REWARD_REVERSAL: "Reward correction" }, amount = row.nominalAmount ?? row.amount;
              return <li key={row.id}><span>{labels[row.asset]}<small>{owner || "Your account"} · {kinds[row.kind] || row.kind}</small>{row.kind !== "OPENING" && <small>Available balance {row.balanceAfter}{row.debtAfter > 0 ? ` · Correction debt ${row.debtAfter}` : ""}</small>}</span><strong>{amount >= 0 ? "+" : ""}{amount}</strong></li>; })}</ul>
          </section>
        </>}
        </>}
      </PrivateLiveRegion>
    </div><footer className="bubv2-footer">VOW 2.0 · Before You Board <span>Version 1 remains a separate journey.</span></footer>
  </div></BubV2Shell>;
}

function Balance({ icon: Icon, label, amount, note }) {
  return <div className="bubv2-balance"><span><Icon size={18} />{label}</span><strong>{amount}</strong><small>{note}</small></div>;
}

export function BubV2PreparationForm({ options, busy, onSubmit, onCancel, onRefreshTeams,onRosterOpenChange }) {
  const [rosterOpen,setRosterOpen]=useState(false),rosterTrigger=useRef(null);
  useEffect(()=>{onRosterOpenChange?.(rosterOpen);return()=>onRosterOpenChange?.(false);},[rosterOpen,onRosterOpenChange]);
  const closeRoster=()=>{setRosterOpen(false);setTimeout(()=>rosterTrigger.current?.focus({preventScroll:true}),0);};
  const [name, setName] = useState(()=>nextV2SessionName(options.sessionNames)), [reason, setReason] = useState(""),
    [errors, setErrors] = useState([]),[draft,setDraft]=useState(null);
  const groups = draft?.groups || options.groups || [], rosterProblems = draft ? [] : options.problems || [];
  const runKey = useRef(null), pending = useRef(false);
  return <section className="bubv2-section bubv2-preparation" data-roster-open={rosterOpen}><div className="bubv2-roster-host">{rosterOpen&&<BubV2RosterEditor busy={busy} initial={{groups,learners:options.learners,commanders:options.commanders,canEdit:true}} onClose={closeRoster} onSave={async changes=>{setDraft(changes);if(!reason)setReason(changes.reason);setErrors([]);return true;}}/>}</div><p className="bubv2-eyebrow">CENTRE COMMAND / PREPARATION</p><h2>Bring your cohort together.</h2>
    <p>Start with your college teams, then use Manage teams and MCs to adjust players and MCs for this V2 session.</p>
    <div className="bubv2-actions"><button ref={rosterTrigger} type="button" className="btn bubv2-button bubv2-secondary" disabled={busy} onClick={()=>setRosterOpen(true)}>Manage teams and MCs</button>
      <button type="button" className="btn bubv2-button bubv2-secondary" disabled={busy} onClick={()=>{if(draft&&!window.confirm("Discard the session roster adjustments and reload college teams?"))return;setDraft(null);onRefreshTeams();}}><RefreshCw size={16}/>Refresh teams</button></div>
    {draft&&<p className="bubv2-status" role="status">Session roster adjusted. College teams and V1 remain unchanged.</p>}
    <form onSubmit={async event => { event.preventDefault(); if (pending.current || busy) return;
      const problems = [...rosterProblems,...v2PreparationProblems({ name, reason, groups }, options.learners, options.commanders)];
      if(options.sessionNames?.some(existing=>v2SessionNameKey(existing)===v2SessionNameKey(name)))problems.push("A session with this name already exists. Choose another session name.");
      if (!options.rosterRevision) problems.push("Refresh teams before preparing this session."); setErrors(problems);
      if (problems.length) return;
      runKey.current ||= `day1-${globalThis.crypto.randomUUID()}`; pending.current = true;
      try { await onSubmit({ runKey: runKey.current, name, reason, groups, rosterRevision:options.rosterRevision,...(draft?{rosterMode:"SESSION",rosterReason:draft.reason}:{}) }); } finally { pending.current = false; }
    }}><fieldset disabled={busy}><legend className="bubv2-sr">Prepare Version 2 Day 1</legend>
      <div className="bubv2-form-fields"><label>Session name<input value={name} maxLength={120} required onChange={e => setName(e.target.value)} /></label>
        <label>Preparation note<textarea value={reason} minLength={10} maxLength={2000} required onChange={e => setReason(e.target.value)} placeholder="Record what you reviewed before preparing this session." /></label></div>
      <h3>{options.learners.length} learners in {groups.length} groups</h3>
      {rosterProblems.length>0 && <div className="bubv2-message bubv2-error" role="alert"><strong>Review team setup</strong><ul>{rosterProblems.map(message=><li key={message}>{message}</li>)}</ul></div>}
      {options.emptyTeamCount>0 && <p className="bubv2-muted">{options.emptyTeamCount} empty teams excluded from this session.</p>}
      <div className="bubv2-setup-groups">{groups.map(group => <article className="bubv2-setup-group" key={group.id}><h3>{group.name} <small>{group.members.length}/5 learners</small></h3>
        <p>MC: <strong>{options.commanders.find(person=>person.id===group.commanderId)?.name || "Not assigned"}</strong></p>
        <ul>{group.members.map(id => <li key={id}>{options.learners.find(person => person.id === id)?.name}</li>)}</ul>
      </article>)}</div>
      {errors.length > 0 && <ul className="bubv2-message bubv2-error" role="alert">{errors.map(error => <li key={error}>{error}</li>)}</ul>}
      <div className="bubv2-actions"><button className="btn primary bubv2-button" type="submit" disabled={busy || !!rosterProblems.length || !options.rosterRevision}>{busy ? "Saving session…" : "Prepare session and opening accounts"}<ArrowRight size={16} /></button><button type="button" className="btn bubv2-button bubv2-secondary" onClick={onCancel}>Cancel</button></div>
    </fieldset></form>
  </section>;
}

export default function BubV2Workspace({ user, workspace, initialList, initialError = "", endpoint = "/api/v2/bub/day1", collegeId, canPrepare, returnHref }) {
  const [notice,setNotice]=useState(null),noticeId=useRef(0);
  const notify=useCallback((message,type="success")=>setNotice({id:++noticeId.current,message,type}),[]);
  const dismissNotice=useCallback(()=>setNotice(null),[]);
  const [list, setList] = useState(initialList || []), [detail, setDetail] = useState(null), [options, setOptions] = useState(null),
    [error, setError] = useState(initialError), [status, setStatus] = useState(""), [busy, setBusy] = useState(false), [fresh, setFresh] = useState(true);
  const inboxReads=useRef(new Map());
  const mergeInbox=useCallback(inbox=>{if(!inbox?.messages)return inbox;const messages=inbox.messages.map(row=>!row.readAt&&inboxReads.current.has(row.id)?{...row,readAt:inboxReads.current.get(row.id)}:row);return {...inbox,messages,unread:messages.filter(row=>!row.readAt).length};},[]);
  const selected = useRef(user.role==='GAMER'&&initialList?.length===1?initialList[0].id:""), generation = useRef(0), pending = useRef(false), live = useRef(null), ended = useRef(false);
  const request = useCallback(async (suffix = "", body, signal) => {
    const headers = { ...(collegeId ? { "x-codewild-college": collegeId } : {}), ...(body ? { "Content-Type": "application/json" } : {}) };
    const response = await fetch(endpoint + suffix, { cache: "no-store", signal, headers, ...(body ? { method: "POST", body: JSON.stringify(body) } : {}) });
    const result = await response.json(); if (!response.ok) throw Object.assign(new Error(result.error || "Unable to load Day 1."), { status: response.status }); return result;
  }, [endpoint, collegeId]);
  const load = useCallback(async (signal, alive = () => true) => {
    if (ended.current) return;
    const token = ++generation.current; const runId = selected.current;
    const result = await request("", null, signal);
    const available=runId&&result.programmes.some(run=>run.id===runId);
    let current=null;
    if(available){
      const [snapshot,inbox]=await Promise.allSettled([request(`?runId=${encodeURIComponent(runId)}`,null,signal),request(`?view=inbox&runId=${encodeURIComponent(runId)}`,null,signal)]);
      if(snapshot.status==='rejected')throw snapshot.reason;
      if(inbox.status==='rejected'&&[401,403,404].includes(inbox.reason.status))throw inbox.reason;
      current={...snapshot.value,inbox:inbox.status==='fulfilled'?inbox.value:{messages:[],unread:0,error:'Inbox is temporarily unavailable. Use Refresh to retry.'}};
    }
    if (ended.current || !alive() || token !== generation.current) return;
    if(runId&&!available){selected.current="";setOptions(null);setStatus("The selected session is no longer available. Choose another session or ask CC to prepare one.");}
    setList(result.programmes); setDetail(current?{...current,inbox:mergeInbox(current.inbox)}:null); setFresh(true); setError("");
  }, [request]);
  useEffect(() => {
    const updates = createForegroundUpdates({ read: load, interval: 15000, watch: watchBubV2SessionEnd, blocked: () => pending.current,
      // A tab/app switch pauses polling, not the learner's access. Keep the
      // verified screen and drafts mounted while the resume read runs silently.
      // Navigation/BFCache and real access loss still hide private content.
      onStatus: (value,context) => { if (["offline", "access-ended"].includes(value)||(value==="paused"&&context?.reason==="pagehide")) setFresh(false); },
      onError: failure => { setError(failure.message); },
      onSessionEnd: () => { ended.current = true; generation.current++; setNotice(null); setDetail(null); setList([]); setOptions(null); setFresh(false); setError("Your access changed. Return to your workspace and sign in again."); },
    }); live.current = updates; return () => { updates.stop(); generation.current++; };
  }, [load]);
  async function refresh() { try { setBusy(true); await load(); } catch (failure) { setError(failure.message); setFresh(false); } finally { setBusy(false); } }
  async function select(runId) { setNotice(null); selected.current = runId; generation.current++; setDetail(null); await refresh(); }
  async function reloadAfterSave(){
    try{await load();}catch(failure){
      if(ended.current)return;
      const message="Saved successfully, but the latest view could not refresh. Use Refresh to see it.";
      setError(message);notify(message,"warning");if([401,403].includes(failure.status))setFresh(false);
    }
  }
  async function openSetup(refreshTeams = false) { if (ended.current) return; try { setBusy(true); setError(""); const result = await request("?view=setup"); if (!ended.current) setOptions(previous => ({ ...result, key: refreshTeams === true && previous ? previous.key : Date.now() })); } catch (failure) { setError(failure.message); if ([401, 403].includes(failure.status)) setFresh(false); } finally { setBusy(false); } }
  async function prepare(body) {
    if (pending.current || ended.current) return; pending.current = true; setBusy(true); setError("");setNotice(null);
    try { const result = await request("", { action: "prepare", ...body }); if (ended.current) return; selected.current = result.programme.id;
      const message="Session and opening accounts saved. Classroom activities remain closed.";
      setOptions(null); setStatus(message);notify(message);await reloadAfterSave();
    } catch (failure) { setError(failure.message);notify(failure.message,"error"); if ([401, 403].includes(failure.status)) setFresh(false); }
    finally { pending.current = false; setBusy(false); }
  }
  async function dayAction(action, body = {}) {
    if(action==='inbox-read'){
      const runId=detail?.programme.id;if(!runId||ended.current)throw new Error('Choose an active session first.');
      try{
        const result=await request('',{action,...body,runId});
        for(const id of body.all?(detail.inbox?.messages||[]).map(row=>row.id):(body.ids||[]))inboxReads.current.set(id,result.readAt||new Date().toISOString());
        const inbox=await request(`?view=inbox&runId=${encodeURIComponent(runId)}`);
        for(const row of inbox.messages||[])if(row.readAt)inboxReads.current.set(row.id,row.readAt);
        if(!ended.current&&selected.current===runId)setDetail(current=>current?.programme.id===runId?{...current,inbox:mergeInbox(inbox)}:current);
        return result;
      }catch(failure){if([401,403,404].includes(failure.status))setFresh(false);throw failure;}
    }
    const deleting=action==="session-delete",runId=deleting?(body.runId||detail?.programme.id):detail?.programme.id;
    if (pending.current || ended.current || !runId || (!detail&&!deleting)) return false;
    // Session selection can delete a specific run without opening its activity
    // snapshot. The server still rechecks CC authority and tenant/cohort scope.
    if(deleting&&!list.some(run=>run.id===runId))return false;
    pending.current = true; setBusy(true); setError("");
    if(!["handbook-view","sod-view","forest-discover","discovery-offers"].includes(action))setNotice(null);
    try {
      const result = await request("", { action, ...(!deleting?{contentVersion:detail.day.contentVersion}:{}), ...body, runId });
      if (ended.current) return false;
      if(action==="session-delete"){
        selected.current="";generation.current++;setDetail(null);setOptions(null);
        const message="Session deleted. You can prepare a new session; saved work and account history are retained for audit.";
        setStatus(message);notify(message);await reloadAfterSave();return result;
      }
      const messages = { "advance-release":"Approved tasks scheduled. Players keep their opening times, deadlines and prerequisites.", "roster-update":"Session teams and MCs saved. Energy and credit accounts are unchanged.", "group-name-update": "Team name updated. Saved progress and balances are preserved.", "content-save": "Content draft saved.", "content-approve": "Current content approved for MC opening.",
        'daily-demo-save':'Demonstration draft saved privately.','daily-demo-start':'Demonstration started.','daily-demo-share':'Demonstration shared with players.','daily-demo-finish':'MC demonstration finished. Player attendance and balances are unchanged.',
        'daily-teaching-save':'Demonstration draft saved privately for your teams.','daily-teaching-start':'Demonstration started for your teams.','daily-teaching-share':'Demonstration shared with your assigned teams. Teams keep their release requirements.','daily-teaching-finish':'Demonstration finished for your teams. Player attendance and balances are unchanged.',
        'daily-teaching-publish':'Demonstration published to your assigned teams.',
        'stage-discussion-confirm':'Discussion participation confirmed.','practice-review-submit':'Your takeaway is submitted. Practice completes after both takeaways.',
        "day-open": "Day 1 opened.", "sod-release": "SOD released.", "check-in": "Your check-in receipt is saved.",
        "handbook-view": "Current handbook opened.", "handbook-ack": "Your handbook acknowledgement is saved.",
        "sod-view": "Released SOD opened.", "sod-ack": "Your SOD acknowledgement is saved.",
        "induction-issue-open": "Induction support note saved.", "induction-issue-resolve": "Induction support resolution saved.",
        "discovery-offers": "Your saved genre choices are ready.", "discovery-question": "Your question is confirmed. The timer has not started.", "discovery-select": "Discovery genre saved.", "discovery-ready": "Discovery mission acknowledged. Your genre is locked.",
        "discovery-start": "Discovery started. Your scenario and deadline are saved.", "discovery-save": "Discovery draft saved.",
        "discovery-submit": "Discovery evidence submitted.", "discovery-support": "Discovery technical support saved.", "discovery-review": "Conversation usability review saved.",
        "forest-content-save": "Forest content draft saved.", "forest-content-approve": "Forest pack approved for MC release.", "forest-release": "Forest stage release saved.",
        "forest-discover": "Exploration visit saved. No rewards were awarded.", "forest-save": "Forest response draft saved.", "forest-submit": "Forest response submitted with its original evidence preserved.", "forest-feedback": "Activity feedback saved separately.",
        "daily-content-save": "Daily Five content draft saved.", "daily-content-approve": "Daily Five pack approved for MC release.", "daily-release": "Worked example or Daily Five release saved.",
        "daily-session-request": "Main-game browser request saved. Show your code to MC.", "daily-session-approve": "Main-game browser access enabled.", "daily-session-revoke": "Main-game browser access revoked.",
        "daily-start": "Daily Five started with the fixed group deadline.", "daily-save": "Daily Five answer draft saved.", "daily-submit": "Daily Five original answers submitted.",
        "daily-review": "Daily Five answer review saved separately.", "daily-expiry-review": "Daily Five expiry review recorded without changing the draft or deadline.",
        "quest-release": "Question Quest released.", "quest-submit": "Question saved. Only confirmed competition entries spend credits.", "quest-judge": "Question judgment and credit receipt saved.", "quest-correct": "CC correction and compensating credit event saved.", "quest-reply": "Private question reply saved.", "quest-publish": "Consented Good question selected for group discussion.",
        "completion-policy-save": "Rubric and reward draft saved.", "completion-policy-approve": "Rubric and reward policy explicitly approved.", "completion-eod-release": "EOD released for the group.", "completion-eod-save": "EOD reflection draft saved.", "completion-eod-submit": "Truthful EOD submitted and preserved.", "completion-group-close": "Group operational closure saved. Pending marking remains pending.",
        "completion-note": "Private evidence note saved.", "completion-assessment-save": "Private baseline assessment draft saved.", "completion-assessment-approve": "Private baseline assessment revision approved.", "completion-mastery": "Evidence-based mastery review saved.", "completion-exploration": "Optional written evidence saved; no automatic award.", "completion-rewards": "Approved rewards reconciled with once-only or compensating ledger entries." };
      const message=messages[action]||"Day 1 action saved.";setStatus(message);
      // Visits and automatic offer generation have inline status, without noisy
      // popups. Explicit saves, submissions, approvals and releases get a toast.
      if(!["handbook-view","sod-view","forest-discover","discovery-offers"].includes(action))notify(message);
      await reloadAfterSave();return result;
    } catch (failure) { setError(failure.message);notify(failure.message,"error"); if ([401, 403].includes(failure.status)) setFresh(false); if(action==="roster-update")throw failure; return false; }
    finally { pending.current = false; setBusy(false); }
  }
  return <><BubV2WorkspaceView user={user} workspace={workspace} list={list} detail={detail} options={options} preparing={!!options} busy={busy} error={error} status={status} fresh={fresh}
    canPrepare={canPrepare} returnHref={returnHref} onSelect={select} onRefresh={refresh} onPrepare={prepare} onOpenSetup={openSetup} onRefreshTeams={() => openSetup(true)} onGroupNamePreview={() => request(`?view=group-names&runId=${encodeURIComponent(selected.current)}`)} onRosterLoad={() => request(`?view=roster&runId=${encodeURIComponent(selected.current)}`)} onDayAction={dayAction} onCancelSetup={() => setOptions(null)} /><BubV2Toast notice={notice} onDismiss={dismissNotice}/></>;
}
