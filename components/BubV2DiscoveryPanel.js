"use client";
import { useEffect, useId, useRef, useState } from "react";
import { BookOpen, CheckCircle2, Clock3, Save } from "lucide-react";
import { Panel, Badge } from "./ui";
import { BUB_V2_GENRES } from "@/lib/bub-v2-policy.js";
import { createV2DeadlineClock } from "@/lib/bub-v2-deadline-clock.js";
import { chatGptConversationStatus } from "@/lib/conversation-link.js";
import { v2DayTime } from "./BubV2DayPanel";

export function useCommand(onAction) {
  const commands = useRef(new Map());
  return (action, body) => {
    // A caller-owned intent must keep its identity even if local fields change
    // after an uncertain response; the server can then reject conflicting reuse.
    if (body.requestId) return onAction(action, body);
    const key = JSON.stringify([action, body]);
    if (!commands.current.has(key)) commands.current.set(key, globalThis.crypto.randomUUID());
    return onAction(action, { ...body, requestId: commands.current.get(key) });
  };
}

export default function BubV2DiscoveryPanel({ user, detail, busy, onAction }) {
  if (!detail.discovery) return null;
  return <Panel className="bubv2-section bubv2-discovery" title="Independent discovery" action={<Badge>90 minutes · VOW 2.0</Badge>}>
    {user.role === "GAMER" ? <BubV2DiscoveryPlayer discovery={detail.discovery} busy={busy} onAction={onAction} zone={detail.day.schedule?.timeZone} />
      : <BubV2DiscoveryStaff detail={detail} busy={busy} onAction={onAction} />}
  </Panel>;
}

export function useDiscoveryRemaining(deadline, serverTime, active = true) {
  const [elapsed, setElapsed] = useState(0);
  const anchor=useRef(null);
  useEffect(() => {
    if(!anchor.current||anchor.current.deadline!==deadline||anchor.current.serverTime!==serverTime){anchor.current={deadline,serverTime,at:performance.now()};setElapsed(0);}
    if(!active)return;
    return createV2DeadlineClock({deadline,serverTime,onTick:setElapsed,elapsedOffset:performance.now()-anchor.current.at});
  }, [deadline, serverTime, active]);
  return deadline ? Math.max(0, Date.parse(deadline) - Date.parse(serverTime) - elapsed) : null;
}

export function v2DiscoveryClock(milliseconds) {
  const seconds = Math.ceil(Math.max(0, milliseconds) / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export function BubV2DiscoveryPlayer({ discovery, busy, onAction, zone }) {
  const attempt = discovery.attempts[0], command = useCommand(onAction);
  const [understood, setUnderstood] = useState(false), [freshChat, setFreshChat] = useState(false), [pendingGenre,setPendingGenre] = useState("");
  const remaining = useDiscoveryRemaining(attempt?.deadline, discovery.serverTime);
  const predefined = discovery.discoverySource === "PREDEFINED_7";
  const locked = Boolean(attempt?.missionAckAt), genre = predefined ? {name:attempt?.genreName} : BUB_V2_GENRES.find(row => row.id === attempt?.genreId);
  const offerKey = (discovery.offeredGenres || []).map(row=>row.id).join(',');
  const offerRequest = useRef("");
  useEffect(()=>{
    const key=`${discovery.contentVersion}:${discovery.offerVersion}:${offerKey}`;
    if(!busy && predefined && discovery.inductionReady && discovery.canChoose && !attempt && (discovery.offeredGenres?.length || 0)<7 && offerRequest.current!==key){
      offerRequest.current=key;command("discovery-offers",{offerVersion:discovery.offerVersion || 0});
    }
  },[busy,predefined,discovery.inductionReady,discovery.canChoose,attempt?.genreId,offerKey,discovery.offerVersion,discovery.contentVersion]);
  if (!discovery.inductionReady) return <p className="bubv2-message">Complete your check-in, handbook and SOD acknowledgements above. Your discovery timer has not started.</p>;
  return <div className="bubv2-discovery-player">
    {!attempt?.startedAt ? <>
      {predefined ? <section className="discovery-mission-hub"><h3>Choose from your seven research genres</h3><p>Lock one available genre, then choose one of its three questions. Each genre belongs to one player in your group. Your offers stay saved; genres taken by teammates are replaced.</p>
        {!attempt && <><div className="button-row bubv2-genre-tabs" aria-label="Seven research genre choices">{discovery.offeredGenres?.map(row=><button type="button" className="btn" key={row.id} disabled={busy || !discovery.canChoose} aria-pressed={pendingGenre===row.id} onClick={()=>setPendingGenre(row.id)}>{row.name}</button>)}</div><button type="button" className="btn primary bubv2-button" disabled={busy || !discovery.canChoose || !discovery.offeredGenres?.some(row=>row.id===pendingGenre)} onClick={()=>command("discovery-select",{genreId:pendingGenre,choiceVersion:0})}>Lock selected genre</button><button type="button" className="btn bubv2-secondary" disabled={busy || !discovery.canChoose} onClick={()=>command("discovery-offers",{offerVersion:discovery.offerVersion || 0})}>Refresh available genres</button></>}
        {attempt && <><p className="bubv2-receipt">{attempt.genreName} · genre locked</p>{!attempt.questionChosenAt ? <div className="bubv2-predefined-questions">{discovery.questionOptions?.map(row=><article key={row.id}><h4>{row.title}</h4><p>{row.prompt}</p><button type="button" className="btn primary bubv2-button" disabled={busy || !discovery.canChoose} onClick={()=>command("discovery-question",{choiceVersion:attempt.choiceVersion,questionId:row.id})}>Confirm {row.title}</button></article>)}</div> : <article className="bubv2-pinned-scenario"><h4>{attempt.scenario?.title}</h4><p>{attempt.scenario?.prompt}</p><small>Question confirmed. Your timer begins only at Start.</small></article>}</>}
      </section> : <section className="discovery-mission-hub"><h3>Choose your research world</h3><p>Genres may be shared with other learners. You can change your genre once before acknowledging the mission. Acknowledgement locks the genre; Start reveals one of its three approved scenarios.</p>
        <div className="button-row bubv2-genre-tabs" aria-label="Choose your research genre">{BUB_V2_GENRES.map(row => <button type="button" className={`btn ${row.id === attempt?.genreId ? "primary" : ""}`} key={row.id} aria-pressed={row.id === attempt?.genreId} disabled={busy || locked || !discovery.canChoose || Boolean(attempt?.changesUsed >= discovery.maxChanges && row.id !== attempt.genreId)} onClick={async () => { if (await command("discovery-select", { genreId: row.id, choiceVersion: attempt?.choiceVersion || 0 })) { setUnderstood(false); setFreshChat(false); } }}>{row.name}</button>)}</div>
        {genre && <p className="bubv2-receipt"><CheckCircle2 size={17} />{genre.name} selected · {attempt.changesUsed}/{discovery.maxChanges} changes used{locked ? " · Locked" : ""}</p>}
      </section>}
      {attempt && (!predefined || attempt.questionChosenAt) && <section className="bubv2-discovery-mission"><h3>Read and acknowledge your mission</h3><p>Investigate independently using a fresh, unpersonalised ChatGPT conversation. Develop and verify your understanding, retain the full conversation, and submit its shared link with your own findings. Ask MC for technical help; the baseline is not coached or automatically graded.</p>
        {locked ? <p className="bubv2-receipt"><CheckCircle2 size={17} />Mission acknowledged {v2DayTime(attempt.missionAckAt, zone)}</p> : <>
          <label className="bubv2-checkbox"><input type="checkbox" checked={understood} disabled={busy || !discovery.canChoose} onChange={event => setUnderstood(event.target.checked)} />I understand the independent mission and the 90-minute timer.</label>
          <label className="bubv2-checkbox"><input type="checkbox" checked={freshChat} disabled={busy || !discovery.canChoose} onChange={event => setFreshChat(event.target.checked)} />I have a fresh, unpersonalised ChatGPT chat ready.</label>
          <button type="button" className="btn primary bubv2-button" disabled={busy || !discovery.canChoose || !understood || !freshChat} onClick={() => command("discovery-ready", { choiceVersion: attempt.choiceVersion, understood: true, freshChat: true })}>Acknowledge discovery mission</button>
        </>}
        <p className="bubv2-muted">Discovery opens {v2DayTime(discovery.opensAt, zone)}. Start by {v2DayTime(discovery.latestStartAt, zone)} to keep the full 90 minutes inside the class window. If you miss this window, ask MC to record the issue.</p>
        {discovery.independentStartBlocked && <p className="bubv2-message">You have already started Forest work. Ask staff to resolve a missing independent baseline; your activity evidence is preserved.</p>}
        <button type="button" className="btn primary bubv2-button" disabled={busy || !locked || !discovery.canStart} onClick={() => command("discovery-start", { choiceVersion: attempt.choiceVersion })}>Start independent discovery</button>
      </section>}
    </> : <>
      <section className="bubv2-pinned-scenario"><Badge>{genre?.name} · Content revision {attempt.contentVersion}</Badge><h3>{attempt.scenario.title}</h3><p>{attempt.scenario.prompt}</p>
        <p className="bubv2-muted">Started {v2DayTime(attempt.startedAt, zone)} · Deadline {v2DayTime(attempt.deadline, zone)}. Refreshing keeps the same scenario and deadline.</p>
        {!attempt.submittedAt && <p className="bubv2-discovery-clock" role="timer" aria-label="Discovery time remaining"><Clock3 size={18} />{v2DiscoveryClock(remaining)} remaining</p>}
      </section>
      <BubV2DiscoveryEvidence key={attempt.userId} attempt={attempt} expired={remaining === 0 || attempt.state === "EXPIRED"} busy={busy} command={command} zone={zone} />
    </>}
  </div>;
}

export function BubV2DiscoveryEvidence({ attempt, expired, busy, command, zone, onDirtyChange }) {
  const linkNoteId=useId(),linkInput=useRef(null),[linkChecked,setLinkChecked]=useState(false);
  const [data, setData] = useState(() => ({ ...attempt.draft })), [baseVersion, setBaseVersion] = useState(attempt.draftVersion), [dirty, setDirty] = useState(false), [ownWork, setOwnWork] = useState(false);
  const dirtyRef = useRef(false), conflict = dirty && baseVersion !== attempt.draftVersion, frozen = Boolean(attempt.submittedAt);
  useEffect(()=>{onDirtyChange?.(dirty&&!frozen);},[dirty,frozen,onDirtyChange]);
  useEffect(() => {
    if (!dirtyRef.current || attempt.submittedAt) { setData({ ...attempt.draft }); setBaseVersion(attempt.draftVersion); setDirty(false); dirtyRef.current = false; }
  }, [attempt.draft, attempt.draftVersion, attempt.submittedAt, dirty]);
  function edit(key, value) { dirtyRef.current = true; setDirty(true); setOwnWork(false); setData(old => ({ ...old, [key]: value })); }
  async function send(action) {
    if(action === "discovery-submit" && !chatGptConversationStatus(data.conversationUrl).valid){setLinkChecked(true);linkInput.current?.focus();return;}
    const result = await command(action, { draftVersion: baseVersion, data, ...(action === "discovery-submit" ? { ownWork } : {}) });
    if (result) { setBaseVersion(result.draftVersion); dirtyRef.current = false; setDirty(false); }
  }
  return <section className="bubv2-discovery-evidence"><h3>Your conversation and individual findings</h3>
    {frozen && <p className="bubv2-receipt"><CheckCircle2 size={17} />Submitted {v2DayTime(attempt.submittedAt, zone)} · receipt {attempt.submissionId.slice(0, 10)}. Your original evidence is saved.</p>}
    {expired && !frozen && <p className="bubv2-message" role="status">Your 90-minute window has ended. Your last saved draft remains available. Unsaved text stays here until you leave; copy it if needed and ask MC to record any technical problem. An expired draft is not a submission or a zero score.</p>}
    {conflict && !frozen && <div className="bubv2-message bubv2-error" role="alert">Another tab saved a newer draft. Your local edits are retained. Copy them before loading the saved draft.<button type="button" className="btn bubv2-button bubv2-secondary" onClick={() => { dirtyRef.current = false; setDirty(false); setData({ ...attempt.draft }); setBaseVersion(attempt.draftVersion); }}>Load saved discovery draft</button></div>}
    <form onSubmit={event => { event.preventDefault(); send("discovery-submit"); }}><label>Full conversation link<input ref={linkInput} aria-label="Discovery conversation link" aria-describedby={linkNoteId} aria-invalid={linkChecked&&!chatGptConversationStatus(data.conversationUrl).valid||undefined} value={data.conversationUrl || ""} maxLength={2048} readOnly={frozen || expired} disabled={busy} onBlur={()=>setLinkChecked(true)} onChange={event => {setLinkChecked(false);edit("conversationUrl", event.target.value);}} placeholder="https://chatgpt.com/share/…" /></label>
      <p id={linkNoteId} className={linkChecked&&!chatGptConversationStatus(data.conversationUrl).valid?"bubv2-message bubv2-error":"bubv2-muted"} role={linkChecked&&!chatGptConversationStatus(data.conversationUrl).valid?"alert":undefined}>{linkChecked&&!chatGptConversationStatus(data.conversationUrl).valid?chatGptConversationStatus(data.conversationUrl).message:chatGptConversationStatus(data.conversationUrl).access==="PRIVATE"?"Private ChatGPT link accepted. You can submit and continue. Staff cannot automatically read this link and may ask for a shared copy during review.":"Both ChatGPT /c/ and /share/ conversation links are accepted. Share → Copy link provides a public copy that staff can read."}</p>
      <label>Individual findings<textarea aria-label="Discovery individual findings" value={data.findings || ""} maxLength={12000} readOnly={frozen || expired} disabled={busy} onChange={event => edit("findings", event.target.value)} placeholder="Explain what you found, how you checked it, and what remains uncertain." /></label>
      {!frozen && <><p className="bubv2-muted">{dirty ? "Unsaved changes" : `Saved draft revision ${baseVersion}`} · Saving a draft does not submit it.</p>
        <label className="bubv2-checkbox"><input type="checkbox" checked={ownWork} disabled={busy || expired} onChange={event => setOwnWork(event.target.checked)} />These are my own independent findings and this link contains my full conversation.</label>
        <div className="bubv2-actions"><button type="button" className="btn bubv2-button bubv2-secondary" disabled={busy || expired || conflict} onClick={() => send("discovery-save")}><Save size={16} />Save discovery draft</button>
          <button className="btn primary bubv2-button" disabled={busy || expired || conflict || !ownWork || !data.conversationUrl?.trim() || !data.findings?.trim()}>Submit discovery evidence</button></div></>}
    </form>
    {frozen && <p className="bubv2-muted">{chatGptConversationStatus(attempt.draft?.conversationUrl).access==="PRIVATE"&&"Private ChatGPT link saved. Staff may ask for a shared copy during review; you can continue. "}Conversation usability: {usabilityLabel(attempt.usability)}. This is separate from your private assessment. Continue to your protected break and Forest below. Worked examples, Daily Five, Question Quest and EOD appear below as your MC releases them.</p>}
  </section>;
}

const usabilityLabel = status => ({ PENDING: "Pending CC review", USABLE: "Usable conversation", INACCESSIBLE: "Staff follow-up: link inaccessible", NEEDS_CLARIFICATION: "Staff follow-up needed" })[status] || "Pending CC review";

export function BubV2DiscoveryStaff({ detail, busy, onAction }) {
  const { discovery, enrollments, people = [] } = detail, command = useCommand(onAction);
  const [target, setTarget] = useState(null), [reason, setReason] = useState(""), [verdict, setVerdict] = useState("USABLE"), [reviewed, setReviewed] = useState(false);
  const name = id => people.find(row => row.id === id)?.name || "Learner", zone = detail.day.schedule?.timeZone;
  const selected = discovery.attempts.find(row => row.userId === target?.userId);
  function choose(value) { setTarget(value); setReason(""); setReviewed(false); }
  async function save(event) {
    event.preventDefault();
    const result = await command(target.kind === "review" ? "discovery-review" : "discovery-support", { userId: target.userId, reason,
      ...(target.kind === "review" ? { submissionId: selected.submissionId, reviewed, verdict } : {}) });
    if (result) choose(null);
  }
  return <div className="bubv2-discovery-staff"><p className="bubv2-muted">Monitor independent work and record technical help. No automatic grading, reward or deadline change is performed here. Conversation usability is reviewed independently by CC.</p>
    <div className="bubv2-discovery-register">{enrollments.map(row => { const attempt = discovery.attempts.find(item => item.userId === row.userId);
      return <article key={row.userId}><div><h3>{name(row.userId)}</h3><Badge>{attempt?.state?.replaceAll("_", " ") || "Not selected"}</Badge></div>
        <p>{attempt?.genreName || BUB_V2_GENRES.find(genre => genre.id === attempt?.genreId)?.name || "No genre selected"}{attempt?.deadline ? ` · Deadline ${v2DayTime(attempt.deadline, zone)}` : " · Timer not started"}</p>
        {attempt?.submittedAt && <p>Submitted {v2DayTime(attempt.submittedAt, zone)} · {usabilityLabel(attempt.usability)}</p>}
        <div className="bubv2-actions">{discovery.canSupport && <button type="button" className="btn bubv2-button bubv2-secondary" disabled={busy} onClick={() => choose({ userId: row.userId, kind: "support" })}>Record technical support for {name(row.userId)}</button>}
          {discovery.canReview && attempt?.submittedAt && <button type="button" className="btn bubv2-button bubv2-secondary" disabled={busy} onClick={() => choose({ userId: row.userId, kind: "review" })}><BookOpen size={16} />Review evidence for {name(row.userId)}</button>}</div>
      </article>;
    })}</div>
    {target && <form className="bubv2-discovery-review" onSubmit={save}><h3>{target.kind === "review" ? "Conversation usability review" : "Technical support record"} · {name(target.userId)}</h3>
      {target.kind === "review" && selected && <><a className="btn bubv2-button bubv2-secondary" href={selected.draft.conversationUrl} target="_blank" rel="noopener noreferrer">Open submitted conversation</a><div className="bubv2-handbook-copy">{selected.draft.findings}</div>
        {chatGptConversationStatus(selected.draft.conversationUrl).access==="PRIVATE"&&<p className="bubv2-message" role="status">Private ChatGPT link submitted. This address is not publicly readable. Request a shared copy or review the conversation with the learner before marking it usable. Submission and progression remain saved.</p>}
        <div className="bubv2-genre-tabs" aria-label="Conversation usability status">{[["USABLE", "Usable"], ["INACCESSIBLE", "Inaccessible"], ["NEEDS_CLARIFICATION", "Needs clarification"]].map(([value, label]) => <button key={value} type="button" aria-pressed={value === verdict} onClick={() => setVerdict(value)}>{label}</button>)}</div>
        <label className="bubv2-checkbox"><input type="checkbox" checked={reviewed} disabled={busy} onChange={event => setReviewed(event.target.checked)} />I independently checked this submitted conversation. This is a usability check, not a score.</label>
        {(selected.reviews || []).map((review, index) => <p key={index} className="bubv2-muted">{v2DayTime(review.at, zone)} · {usabilityLabel(review.verdict)} · {review.reason}</p>)}</>}
      <label>{target.kind === "review" ? "Usability review note" : "Technical support note"}<textarea aria-label={target.kind === "review" ? "Usability review note" : "Discovery technical support note"} value={reason} minLength={10} maxLength={2000} disabled={busy} onChange={event => setReason(event.target.value)} required placeholder="Record factual access or technical details; do not coach the learner's reasoning." /></label>
      <div className="bubv2-actions"><button className="btn primary bubv2-button" disabled={busy || reason.trim().length < 10 || (target.kind === "review" && !reviewed)}>{target.kind === "review" ? "Save usability review" : "Save technical support"}</button><button type="button" className="btn bubv2-button bubv2-secondary" disabled={busy} onClick={() => choose(null)}>Cancel discovery note</button></div>
    </form>}
    {discovery.support.length > 0 && <section className="bubv2-support-records"><h3>Technical support history</h3>{discovery.support.map(row => <article key={row.id}><strong>{name(row.userId)}</strong><p>{row.reason}</p><small>{v2DayTime(row.at, zone)}</small></article>)}</section>}
  </div>;
}
