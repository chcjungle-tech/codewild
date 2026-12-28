"use client";
import { useEffect, useRef, useState } from "react";
import { BubV2Info, BubV2Readiness, BubV2Tabs, BubV2BankPreview } from "./BubV2Guidance";
import { BookOpen, CheckCircle2, Clock3, Radio, Save } from "lucide-react";
import { BUB_V2_GENRES } from "@/lib/bub-v2-policy.js";
import { Panel, Badge } from "./ui";
import { v2DiscoverySource, V2_PREDEFINED_DISCOVERY, V2_CUSTOM_DISCOVERY } from "@/lib/bub-v2-content-rules.js";
import { dayV2RequirementGroups } from "@/lib/bub-v2-requirement-ui.js";
import BubV2TimeZonePicker from "./BubV2TimeZonePicker";
import BubV2GamerCode,{BubV2GamerCodeEditor} from "./BubV2GamerCode";
import BubV2AnnouncementEditor from "./BubV2AnnouncementEditor";

export function BubV2ScheduleField({ label, type, value, readOnly, busy, onChange }) {
  const input = useRef(null);
  useEffect(() => {
    // Keep partially typed native date/time segments intact across polling and
    // local renders. Explicit reloads and frozen server values still synchronise.
    if (input.current && (document.activeElement !== input.current || readOnly)) input.current.value = value;
  }, [value,readOnly]);
  return <div className="bubv2-schedule-field"><label>{label}<input ref={input} aria-label={label} type={type} defaultValue={value} readOnly={readOnly} disabled={busy} onInput={event => onChange(event.currentTarget.value)} /></label>
    <button type="button" className="btn bubv2-secondary" disabled={readOnly || busy} onClick={() => { input.current.focus(); try { input.current.showPicker?.(); } catch { /* Keyboard editing remains available. */ } }}>Choose {type === "date" ? "date" : "time"}</button>
  </div>;
}

export function v2DayTime(value, zone = "Asia/Kolkata") {
  return value ? new Date(value).toLocaleString("en-GB", { timeZone: zone, day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: false }) : "Not yet";
}

export default function BubV2DayPanel({ user, detail, busy, onAction = async () => false }) {
  const day = detail.day;
  if (!day) return null;
  return <Panel className="bubv2-section bubv2-day-panel" title={user.role === "CENTRE_COMMAND" ? "Content and readiness" : user.role === "MISSION_COMMANDER" ? "Open Day 1" : "Your first steps"}
    action={<Badge>{day.state === "UNCONFIGURED" ? "Content needed" : day.state === "DRAFT" ? "Draft" : day.state === "APPROVED" ? "Approved for opening" : day.state === "CLOSED" ? "Day 1 closed" : "Day 1 open"}</Badge>}>
    {user.role === "CENTRE_COMMAND" && <BubV2ContentEditor key={detail.programme.id} day={day} busy={busy} onAction={onAction} />}
    {user.role === "MISSION_COMMANDER" && <BubV2McOpening day={day} busy={busy} onAction={onAction} />}
    {user.role === "GAMER" && <BubV2PlayerInduction day={day} busy={busy} onAction={onAction} />}
    {user.role !== "GAMER" && <div className="bubv2-day-register"><h3>Check-in and acknowledgement register</h3>
      <div className="bubv2-register-head" aria-hidden="true"><span>Learner</span><span>Check-in</span><span>Handbook</span><span>SOD</span></div>
      {detail.enrollments.map(enrolment => { const saved = day.learners.find(row => row.userId === enrolment.userId);
        return <div className="bubv2-register-row" key={enrolment.id || enrolment.userId}><strong>{detail.people?.find(row => row.id === enrolment.userId)?.name || "Learner"}</strong>
          <span><small>Check-in</small>{saved?.clockAt ? "Checked in" : "Waiting"}</span><span><small>Handbook</small>{saved?.handbookAckAt ? "Acknowledged" : "Waiting"}</span><span><small>SOD</small>{saved?.sodAckAt ? "Acknowledged" : "Waiting"}</span></div>;
      })}</div>}
    {user.role !== "GAMER" && day.state === "OPEN" && <BubV2InductionSupport day={day} people={detail.people || []} enrollments={detail.enrollments} busy={busy} onAction={onAction} />}
  </Panel>;
}

export function BubV2InductionSupport({ day, people, enrollments, busy, onAction }) {
  const [target, setTarget] = useState(null), [reason, setReason] = useState("");
  const request = useRef(null);
  const name = id => people.find(person => person.id === id)?.name || "Learner";
  function choose(value) { setTarget(value); setReason(""); request.current = null; }
  async function save(event) {
    event.preventDefault();
    const body = target.issueId ? { issueId: target.issueId, reason } : { userId: target.userId, reason, requestId: request.current ||= globalThis.crypto.randomUUID() };
    const result = await onAction(target.issueId ? "induction-issue-resolve" : "induction-issue-open", body);
    if (result) choose(null);
  }
  return <section className="bubv2-induction-support" aria-label="Induction support">
    <h3>Induction support</h3><p className="bubv2-muted">Record access, late arrival or technical problems and how they were resolved. These notes do not check anyone in, acknowledge content, extend the schedule or change balances. Keep notes factual and avoid sensitive personal details.</p>
    {day.canManageIssues && <div className="bubv2-choice-row" aria-label="Record support for a learner">{enrollments.map(row => <button key={row.userId} type="button" disabled={busy} onClick={() => choose({ userId: row.userId })}>Record issue for {name(row.userId)}</button>)}</div>}
    {target && <form className="bubv2-support-form" onSubmit={save}><h4>{target.issueId ? "Resolve issue" : "Record issue"} · {name(target.userId)}</h4>
      <label>{target.issueId ? "Resolution note" : "Support note"}<textarea aria-label={target.issueId ? "Resolution note" : "Support note"} value={reason} minLength={10} maxLength={2000} required disabled={busy || !day.canManageIssues} onChange={event => setReason(event.target.value)} /></label>
      <div className="bubv2-actions"><button className="btn primary bubv2-button" disabled={busy || !day.canManageIssues || reason.trim().length < 10}>{target.issueId ? "Save resolution" : "Save support note"}</button><button type="button" className="btn bubv2-button bubv2-secondary" disabled={busy} onClick={() => choose(null)}>Cancel support note</button></div>
    </form>}
    {!(day.inductionIssues || []).length && <p className="bubv2-muted">No induction issues recorded.</p>}
    <div className="bubv2-support-records">{(day.inductionIssues || []).map(issue => <article key={issue.id}><h4>{name(issue.userId)} · {issue.status === "OPEN" ? "Open issue" : "Resolved"}</h4><p>{issue.reason}</p><small>Recorded {v2DayTime(issue.openedAt, day.schedule?.timeZone)}</small>
      {issue.status === "RESOLVED" ? <><p>Resolution: {issue.resolution}</p><small>Resolved {v2DayTime(issue.resolvedAt, day.schedule?.timeZone)}</small></> : day.canManageIssues && <button type="button" className="btn bubv2-button bubv2-secondary" disabled={busy} onClick={() => choose({ userId: issue.userId, issueId: issue.id })}>Resolve issue for {name(issue.userId)}</button>}
    </article>)}</div>
  </section>;
}

export function BubV2ContentEditor({ day, busy, onAction, onDirty }) {
  const editor = useRef(null), pendingFocus = useRef(null);
  const [content, setContent] = useState(() => structuredClone(day.draft)), [baseVersion, setBaseVersion] = useState(day.contentVersion),
    [dirty, setDirty] = useState(false), [tab, setTab] = useState("schedule"), [genreId, setGenreId] = useState("genre-1"), [scenarioIndex, setScenarioIndex] = useState(0),
    [reviewed, setReviewed] = useState(false), [note, setNote] = useState(""),[rulesEditing,setRulesEditing]=useState(false),[announcementEditing,setAnnouncementEditing]=useState(false);
  const dirtyRef = useRef(false);
  useEffect(() => {
    if (!dirtyRef.current || ["OPEN", "CLOSED"].includes(day.state)) { if (baseVersion !== day.contentVersion) setReviewed(false); setContent(structuredClone(day.draft)); setBaseVersion(day.contentVersion);
      if (day.state === "OPEN") { dirtyRef.current = false; setDirty(false); setReviewed(false); }
    }
  }, [day.draft, day.contentVersion, day.state]);
  if (!content) return <p className="bubv2-muted">Content configuration is unavailable for this account.</p>;
  const frozen = ["OPEN", "CLOSED"].includes(day.state) || day.canConfigure === false, conflict = dirty && baseVersion !== day.contentVersion;
  function edit(update) { dirtyRef.current = true; onDirty?.(); setDirty(true); setReviewed(false); setContent(old => update(structuredClone(old))); }
  function field(section, key, value) { edit(next => { next[section][key] = value; return next; }); }
  async function save(event) {
    event.preventDefault();
    const result = await onAction("content-save", { content, contentVersion: baseVersion });
    if (result) { dirtyRef.current = false; setDirty(false); setBaseVersion(result.contentVersion); setReviewed(false); }
  }
  const complete = content.genres.flatMap(genre => genre.scenarios).filter(scenario => scenario.title.trim().length >= 3 && scenario.prompt.trim().length >= 20).length;
  const predefined = v2DiscoverySource(content) === V2_PREDEFINED_DISCOVERY;
  const requirements = dayV2RequirementGroups(content), localIssues = requirements.flatMap(group => group.items.map(item => item.description));
  function fixRequirement(target) {
    pendingFocus.current = target.field; setTab(target.section);
    if(target.field==="Gamer Code of Conduct")setRulesEditing(true);
    if(target.field==="Approved SOD announcement")setAnnouncementEditing(true);
    if (target.genreId) setGenreId(target.genreId);
    if (target.scenarioIndex !== undefined) setScenarioIndex(target.scenarioIndex);
    // Modal cleanup restores its trigger first, then focus the selected editor.
    setTimeout(() => { const field = Array.from(editor.current?.querySelectorAll("input,textarea,button") || []).find(node => node.getAttribute("aria-label") === pendingFocus.current); field?.focus(); field?.scrollIntoView({ block: "center", behavior: "instant" }); },0);
  }
  return <div ref={editor} className="bubv2-content-editor">
    <BubV2Info label="Content approval guidance"><p className="bubv2-muted">{day.contentFrozen ? "MC has scheduled approved tasks. This content and schedule are frozen." : day.canConfigure === false ? "You have read-only access to this content." : frozen ? "This approved content is frozen because Day 1 is open." : "Review the handbook, SOD and chosen discovery source, then approve the saved revision for MC opening. Custom scenarios are optional."}</p></BubV2Info>
    {day.canConfigure === false && <p className="bubv2-muted">You have read-only access to this content.</p>}
    {["OPEN","CLOSED"].includes(day.state) && <p className="bubv2-message" role="status">Schedule and content are locked because MC has opened Day 1. Saved deadlines and learner receipts must keep their original schedule.</p>}
    <div className="bubv2-editor-summary"><span><BookOpen size={16} /> Revision {day.contentVersion || "not saved"}</span><span>{predefined ? "Predefined bank · seven random genres per player" : `${complete}/12 scenarios complete`}</span>{dirty && <span>Unsaved changes</span>}</div>
    {conflict && <div className="bubv2-message bubv2-error" role="alert">Another tab saved a newer revision. Your edits are retained. Reload the saved draft before continuing.<button type="button" className="btn bubv2-button bubv2-secondary" onClick={() => { dirtyRef.current = false; setDirty(false); setContent(structuredClone(day.draft)); setBaseVersion(day.contentVersion); }}>Reload saved draft</button></div>}
    <nav className="bubv2-editor-tabs" aria-label="Content sections">{[["schedule", "Class schedule"], ["handbook", "Handbook and SOD"], ["scenarios", "Discovery questions"]].map(([key, label]) => <button type="button" key={key} aria-pressed={tab === key} onClick={() => setTab(key)}>{label}</button>)}</nav>
    <form onSubmit={save}><fieldset disabled={busy}><legend className="bubv2-sr">Configure Day 1 content</legend>
      {tab === "schedule" && <div className="bubv2-form-fields bubv2-schedule-fields"><BubV2ScheduleField label="Class date" type="date" readOnly={frozen} busy={busy} value={content.schedule.date} onChange={value => field("schedule", "date", value)} />
        <BubV2ScheduleField label="Class start time" type="time" readOnly={frozen} busy={busy} value={content.schedule.startTime} onChange={value => field("schedule", "startTime", value)} />
        <BubV2TimeZonePicker value={content.schedule.timeZone} readOnly={frozen} busy={busy} onChange={value=>field("schedule","timeZone",value)}/>
        <p className="bubv2-muted">{day.advanceReleaseEnabled?"Day 1 lasts 240 minutes. MC can schedule approved tasks in advance. Players keep their scheduled openings; SOD opens from minute 35.":"Day 1 lasts 240 minutes. SOD can be released after induction, from minute 35. MC must open the day inside this approved schedule."}</p></div>}
      {tab === "handbook" && <div className="bubv2-handbook-fields"><label>Handbook version label<input aria-label="Handbook version label" readOnly={frozen} value={content.handbook.versionLabel} maxLength={100} onChange={e => field("handbook", "versionLabel", e.target.value)} /></label>
        <BubV2GamerCodeEditor value={content.handbook.gamerCode} readOnly={frozen} busy={busy} editing={rulesEditing} onEditingChange={setRulesEditing} onChange={value=>field("handbook","gamerCode",value)}/>
        <label>Day 1 BUB chapter<textarea aria-label="Day 1 BUB chapter" readOnly={frozen} value={content.handbook.bubChapter} maxLength={8000} onChange={e => field("handbook", "bubChapter", e.target.value)} placeholder="Explain the Day 1 journey, independent discovery, SOD, EOD and how to ask for help." /></label>
        <BubV2AnnouncementEditor value={content.sod} readOnly={frozen} busy={busy} editing={announcementEditing} onEditingChange={setAnnouncementEditing} onChange={value=>edit(next=>{next.sod=value;return next;})}/></div>}
      {tab === "scenarios" && <><BubV2Tabs label="Discovery question source" disabled={frozen || busy} items={[[V2_PREDEFINED_DISCOVERY,"Predefined · seven random genres"],[V2_CUSTOM_DISCOVERY,"Custom · 12 scenarios (optional)"]]} value={v2DiscoverySource(content)} onChange={value=>edit(next=>({...next,discoverySource:value}))}/><p className="bubv2-muted">Your saved custom scenarios are retained when you switch sources. Changing the source requires saving and a new approval.</p>
        {predefined ? <section className="bubv2-predefined-guide"><h3>Old Level 1 question bank</h3><p>Each player receives seven random genres from the 17-genre bank. They lock an available genre, then confirm one of its three predefined questions. Teammates reserve different genres. V2 induction, explicit Start and the full 90-minute timer still apply.</p><p className="bubv2-muted">CC approval pins this bank version for the session. No custom scenarios are required.</p><p className="bubv2-muted">17 predefined genres · three questions per genre · bank {day.predefinedBank?.version || "awaiting refresh"}</p><BubV2Info label="Review predefined questions"><BubV2BankPreview bank={day.predefinedBank}/></BubV2Info></section> : <><div className="bubv2-genre-tabs" aria-label="Scenario genres">{BUB_V2_GENRES.map(genre => <button type="button" key={genre.id} aria-pressed={genreId === genre.id} onClick={() => setGenreId(genre.id)}>{genre.name}</button>)}</div>
        <p className="bubv2-muted">Write three distinct scenarios for this genre. One scenario is assigned at Start. Players see only their own assigned prompt; MC receives operational status.</p>
        <BubV2Tabs label="Scenario to edit" items={[[0,"Scenario 1"],[1,"Scenario 2"],[2,"Scenario 3"]]} value={scenarioIndex} onChange={setScenarioIndex} /><div className="bubv2-scenario-fields">{content.genres.find(genre => genre.id === genreId).scenarios.map((scenario, index) => scenarioIndex === index && <article key={scenario.id}><h3>Scenario {index + 1}</h3>
          <label>Title<input aria-label={`Scenario ${index + 1} title`} readOnly={frozen} value={scenario.title} maxLength={120} onChange={e => edit(next => { next.genres.find(genre => genre.id === genreId).scenarios[index].title = e.target.value; return next; })} /></label>
          <label>Research prompt<textarea aria-label={`Scenario ${index + 1} prompt`} readOnly={frozen} value={scenario.prompt} maxLength={2000} onChange={e => edit(next => { next.genres.find(genre => genre.id === genreId).scenarios[index].prompt = e.target.value; return next; })} /></label>
        </article>)}</div></>}</>}
      {!frozen && <div className="bubv2-actions"><button className="btn primary bubv2-button" type="submit" disabled={busy || conflict}><Save size={16} />{busy ? "Saving…" : "Save content draft"}</button></div>}
    </fieldset></form>
    {!frozen && <div className="bubv2-approval"><h3>Review and approve</h3>
      <BubV2Readiness issues={localIssues} groups={requirements} onNavigate={fixRequirement} unsaved={dirty} />
      {day.state === "APPROVED" ? <p className="bubv2-message" role="status">Revision {day.contentVersion} approved. MC can open it during the class window. Saving any edits requires a new approval.</p> : <>
        <label className="bubv2-checkbox"><input type="checkbox" checked={reviewed} onChange={e => setReviewed(e.target.checked)} disabled={busy || dirty || !day.contentVersion} />I reviewed the handbook, SOD and the selected discovery source.</label>
        <label className="bubv2-approval-note">Approval note<textarea aria-label="Approval note" value={note} minLength={10} maxLength={2000} onChange={e => setNote(e.target.value)} disabled={busy} /></label>
        <button type="button" className="btn primary bubv2-button" disabled={busy || dirty || !reviewed || note.trim().length < 10 || day.issues?.length > 0 || !day.contentVersion}
          onClick={() => onAction("content-approve", { reviewed, reason: note, contentVersion: baseVersion })}><CheckCircle2 size={16} /> Approve current content</button>
      </>}
    </div>}
    {day.history?.length > 0 && <p className="bubv2-muted bubv2-revisions">Saved history: {day.history.map(row => `revision ${row.version}`).join(", ")}. Earlier revisions are retained.</p>}
  </div>;
}

export function BubV2McOpening({ day, busy, onAction,hideReleaseControls=false }) {
  const zone = day.schedule?.timeZone;
  if(hideReleaseControls)return day.briefing?<BubV2McBriefing briefing={day.briefing} contentVersion={day.contentVersion}/>:null;
  return <div className="bubv2-mc-opening">
    {day.briefing && <BubV2McBriefing briefing={day.briefing} contentVersion={day.contentVersion} />}
    {day.schedule && <p><Clock3 size={16} /> {v2DayTime(day.schedule.startAt, zone)} to {v2DayTime(day.schedule.endAt, zone)} ({zone})</p>}
    {!["OPEN", "CLOSED"].includes(day.state) ? <><p>{day.state === "APPROVED" ? "CC approved this content. Open Day 1 when the scheduled classroom window begins." : "Waiting for CC to approve the handbook, SOD and selected discovery source."}</p>
      <button type="button" className="btn primary bubv2-button" disabled={busy || !day.canOpen} onClick={() => onAction("day-open")}><Radio size={16} /> Open Day 1</button></>
      : <><p className="bubv2-message">Day 1 opened at {v2DayTime(day.openedAt, zone)}. Learners can check in and read the released handbook.</p>
        {day.sod ? <div className="bubv2-announcement"><h3>SOD released</h3><p>{day.sod.text}</p><small>Released {v2DayTime(day.sod.at, zone)}</small></div>
          : <><p>SOD is waiting. Finish induction before releasing the approved announcement. Available from {v2DayTime(day.schedule.sodAvailableAt, zone)}.</p>
            <button type="button" className="btn primary bubv2-button" disabled={busy || !day.canReleaseSod} onClick={() => onAction("sod-release")}>Release SOD</button></>}
      </>}
  </div>;
}

function BubV2McBriefing({ briefing, contentVersion }) {
  const [tab, setTab] = useState("gamerCode");
  return <section className="bubv2-mc-briefing" aria-label="Approved MC briefing"><h3>Approved MC briefing · revision {contentVersion}</h3>
    <p className="bubv2-muted">Review the approved handbook and announcement before welcoming learners. Players see SOD only after you release it.</p>
    <nav className="bubv2-editor-tabs" aria-label="MC briefing sections">{[["gamerCode", "Gamer Code"], ["bubChapter", "BUB Day 1"], ["sod", "Approved SOD"]].map(([key, label]) => <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)}>{label}</button>)}</nav>
    <div className="bubv2-handbook-copy">{tab==="gamerCode"?<BubV2GamerCode text={briefing.handbook.gamerCode}/>:tab === "sod" ? briefing.sod : briefing.handbook[tab]}</div>
  </section>;
}

export function BubV2PlayerInduction({ day, busy, onAction }) {
  const [understood, setUnderstood] = useState(false), [chapter, setChapter] = useState("gamerCode");
  const learner = day.learners[0], zone = day.schedule?.timeZone;
  if (!["OPEN", "CLOSED"].includes(day.state)) return <div className="bubv2-message"><h3>Waiting for Day 1 to open</h3><p>Your MC will open the approved day. The handbook and SOD will appear here when released. No penalty applies while they are unavailable.</p></div>;
  return <div className="bubv2-player-induction">
    {!day.canParticipate && <p className="bubv2-message">The scheduled class window has ended. Your saved acknowledgements remain available; ask your MC about any outstanding steps.</p>}
    <div className="bubv2-induction-step"><h3>1. Check in</h3>{learner?.clockAt ? <p className="bubv2-receipt"><CheckCircle2 size={17} /> Checked in {v2DayTime(learner.clockAt, zone)}</p>
      : <><p>Record your attendance for this Version 2 session.</p><button type="button" className="btn primary bubv2-button" disabled={busy || !day.canParticipate} onClick={() => onAction("check-in")}>Check in to Day 1</button></>}</div>
    <div className="bubv2-induction-step"><h3>2. Read the Gamer Code and BUB chapter</h3>
      {!learner?.handbookViewedAt ? <button type="button" className="btn bubv2-button bubv2-secondary" disabled={busy || !day.canParticipate || !learner?.clockAt} onClick={() => onAction("handbook-view")}><BookOpen size={16} /> Open handbook</button>
        : <><p className="bubv2-muted">{day.handbook.versionLabel} · Content revision {day.contentVersion}</p><nav className="bubv2-editor-tabs" aria-label="Handbook chapters">{[["gamerCode", "Gamer Code"], ["bubChapter", "BUB Day 1"]].map(([key, label]) => <button type="button" key={key} aria-pressed={chapter === key} onClick={() => setChapter(key)}>{label}</button>)}</nav>
          <div className="bubv2-handbook-copy">{chapter==="gamerCode"?<BubV2GamerCode text={day.handbook.gamerCode}/>:day.handbook[chapter]}</div>
          {learner.handbookAckAt ? <p className="bubv2-receipt"><CheckCircle2 size={17} /> Handbook acknowledged {v2DayTime(learner.handbookAckAt, zone)} · revision {learner.contentVersion}</p>
            : <><label className="bubv2-checkbox"><input type="checkbox" checked={understood} onChange={e => setUnderstood(e.target.checked)} disabled={busy || !day.canParticipate} />I have read the Gamer Code and BUB chapter.</label>
              <button type="button" className="btn primary bubv2-button" disabled={busy || !day.canParticipate || !understood} onClick={() => onAction("handbook-ack", { understood: true })}>Yes, I understand</button></>}
        </>}
    </div>
    <div className="bubv2-induction-step"><h3>3. Read and acknowledge SOD</h3>
      {!day.sod ? <p className="bubv2-message">Waiting for MC to release SOD after induction. No penalty applies.</p>
        : !learner?.sodViewedAt ? <button type="button" className="btn bubv2-button bubv2-secondary" disabled={busy || !day.canParticipate || !learner?.handbookAckAt} onClick={() => onAction("sod-view", { sodReleaseId: day.sod.id })}>Read SOD</button>
          : <><div className="bubv2-announcement"><p>{day.sod.text}</p><small>Released {v2DayTime(day.sod.at, zone)}</small></div>
            {learner.sodAckAt ? <><p className="bubv2-receipt"><CheckCircle2 size={17} /> SOD acknowledged {v2DayTime(learner.sodAckAt, zone)}</p><p className="bubv2-muted">Your induction steps are saved. Continue to Independent discovery below.</p></>
              : <button type="button" className="btn primary bubv2-button" disabled={busy || !day.canParticipate} onClick={() => onAction("sod-ack", { sodReleaseId: day.sod.id })}>Acknowledge SOD</button>}
          </>}
    </div>
  </div>;
}
