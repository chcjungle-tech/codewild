"use client";
import { useEffect, useRef, useState } from "react";
import { BubV2Info, BubV2Readiness, BubV2Tabs } from "./BubV2Guidance";
import { Panel, Badge } from "./ui";
import { useCommand } from "./BubV2DiscoveryPanel";
import { v2DayTime } from "./BubV2DayPanel";
import BubV2ForestPromptEditor from "./BubV2ForestPromptEditor";

const labels = { NETWORK: "Network", CACHE: "Cache", CONNECTION: "Connect the Dots" };
export default function BubV2ForestPanel({ user, detail, busy, onAction }) {
  const forest = detail.forest, command = useCommand(onAction);
  if (!forest) return null;
  const act = (action, body) => command(action, { packVersion: forest.packVersion, ...body });
  return <Panel className="bubv2-section bubv2-forest" title="Knowledge Forest and connections" action={<Badge>{forest.state === "UNCONFIGURED" ? "Content needed" : `Pack ${forest.packVersion}`}</Badge>}>
    {user.role === "CENTRE_COMMAND" && <BubV2ForestEditor forest={forest} busy={busy} act={act} />}
    {user.role === "GAMER" ? <BubV2ForestPlayer forest={forest} busy={busy} act={act} zone={detail.day.schedule?.timeZone} />
      : <BubV2ForestStaff forest={forest} detail={detail} busy={busy} act={act} />}
  </Panel>;
}

export function BubV2ForestEditor({ forest, busy, act, initialItem = "networkPrompt" }) {
  const [content, setContent] = useState(() => structuredClone(forest.draft)), [version, setVersion] = useState(forest.packVersion), [dirty, setDirty] = useState(false), [reviewed, setReviewed] = useState(false), [reason, setReason] = useState("");
  const [item,setItem] = useState(initialItem);
  const dirtyRef = useRef(false), frozen = forest.state === "RELEASED" || !forest.canConfigure, conflict = dirty && forest.packVersion !== version;
  useEffect(() => { if (!dirtyRef.current || forest.state === "RELEASED") { if (version !== forest.packVersion || forest.state === "RELEASED") setReviewed(false); setContent(structuredClone(forest.draft)); setVersion(forest.packVersion); dirtyRef.current = false; setDirty(false); } }, [forest.draft, forest.packVersion, forest.state, dirty]);
  function edit(update) { dirtyRef.current = true; setDirty(true); setReviewed(false); setContent(old => update(structuredClone(old))); }
  async function save(event) { event.preventDefault(); const result = await act("forest-content-save", { packVersion: version, content }); if (result) { dirtyRef.current = false; setDirty(false); setVersion(result.packVersion); } }
  return <section className="bubv2-forest-editor"><h3>CC activity content</h3><BubV2Info label="Forest content guidance"><p className="bubv2-muted">Configure independent prompts separately from the discussion guide. Approval does not release content to Players. Once any group starts Forest, this pack is frozen.</p></BubV2Info>
    {conflict && <div className="bubv2-message bubv2-error" role="alert">Another tab saved a newer Forest draft. Your edits are retained; copy them before reloading.<button type="button" className="btn bubv2-button bubv2-secondary" onClick={() => { dirtyRef.current = false; setDirty(false); setContent(structuredClone(forest.draft)); setVersion(forest.packVersion); }}>Reload saved Forest draft</button></div>}
    <form onSubmit={save}><BubV2Tabs label="Forest content item" items={[["networkPrompt","Network prompt"],["cachePrompt","Cache prompt"],["connectionPrompt","Connection prompt"],["discussionGuide","Discussion guide"],["exploration","Exploration cards"]]} value={item} onChange={setItem}/><div className="bubv2-forest-content-fields">{[["networkPrompt", "Network research prompt"], ["cachePrompt", "Cache research prompt"], ["connectionPrompt", "Connect the Dots prompt"], ["discussionGuide", "Discussion and clarification guide"]].map(([key, label]) => item === key && <BubV2ForestPromptEditor key={key} promptKey={key} label={label} value={content[key]} readOnly={frozen} busy={busy} onChange={value=>edit(next=>{next[key]=value;return next;})}/>)}</div>
      {item === "exploration" && <><h4>Optional exploration</h4><p className="bubv2-muted">Optional cards record unique visits, not understanding. Seed rewards and challenge grading are not configured.</p>
      {content.fruits.map((fruit, index) => <article className="bubv2-forest-fruit-editor" key={fruit.id}><label>Exploration title<input aria-label={`Exploration ${index + 1} title`} value={fruit.title} maxLength={120} readOnly={frozen} disabled={busy} onChange={event => edit(next => { next.fruits[index].title = event.target.value; return next; })} /></label>
        <label>Exploration text<textarea aria-label={`Exploration ${index + 1} text`} value={fruit.text} maxLength={4000} readOnly={frozen} disabled={busy} onChange={event => edit(next => { next.fruits[index].text = event.target.value; return next; })} /></label>
        {!frozen && <button type="button" className="btn bubv2-button bubv2-secondary" disabled={busy} onClick={() => edit(next => { next.fruits.splice(index, 1); return next; })}>Remove exploration {index + 1}</button>}</article>)}
      {!frozen && <div className="bubv2-actions"><button type="button" className="btn bubv2-button bubv2-secondary" disabled={busy || content.fruits.length >= 6} onClick={() => edit(next => { next.fruits.push({ id: `fruit-${crypto.randomUUID()}`, title: "", text: "" }); return next; })}>Add optional exploration</button></div>}</>}
      {!frozen && <div className="bubv2-actions"><button className="btn primary bubv2-button" disabled={busy || conflict}>Save Forest draft</button></div>}
    </form>
    <p className="bubv2-muted">Saved pack {forest.packVersion || "not saved"}{dirty ? " · Unsaved changes" : ""}{forest.state === "RELEASED" ? " · Frozen after release" : ""}</p>
    <BubV2Readiness issues={forest.issues} />
    {forest.state === "APPROVED" && <p className="bubv2-message">Forest pack approved. MC releases each assigned group's stages at the scheduled times.</p>}
    {forest.canConfigure && forest.state !== "APPROVED" && <div className="bubv2-approval"><label className="bubv2-checkbox"><input type="checkbox" checked={reviewed} disabled={busy || dirty || !forest.packVersion} onChange={event => setReviewed(event.target.checked)} />I reviewed the core prompts, connection prompt, discussion guide and optional cards.</label>
      <label>Forest approval note<textarea aria-label="Forest approval note" value={reason} minLength={10} maxLength={2000} disabled={busy} onChange={event => setReason(event.target.value)} /></label>
      <button type="button" className="btn primary bubv2-button" disabled={busy || dirty || !reviewed || !forest.packVersion || reason.trim().length < 10 || forest.issues.length > 0} onClick={() => act("forest-content-approve", { packVersion: version, reviewed, reason })}>Approve Forest pack</button></div>}
    {!forest.canConfigure && forest.state !== "RELEASED" && <p className="bubv2-muted">Save the Day 1 schedule first, or use an account with CC write access, to configure Forest content.</p>}
  </section>;
}

export function BubV2ForestPlayer({ forest, busy, act, zone }) {
  const [preview, setPreview] = useState({});
  const time = forest.timing;
  if (!forest.content) return <div className="bubv2-message bubv2-forest-break" role="status"><h3>{time.state === "BREAK" ? "Your protected ten-minute break" : time.state === "DISCOVERY_ACTIVE" ? "Finish your independent discovery first" : time.state === "CLASS_ENDED" ? "Class window ended" : "Forest is waiting"}</h3>
    <p>{time.state === "BREAK" ? "Take your break. No Forest response or exploration is required during this time." : time.state === "DISCOVERY_ACTIVE" ? "Your saved discovery timer stays unchanged. You get ten minutes after discovery finishes before Forest unlocks." : "Your MC releases the approved activities after your break. Missing or pending discovery marks do not become a zero or block learning."}</p>
    {time.breakStartAt && <p>Break: {v2DayTime(time.breakStartAt, zone)} to {v2DayTime(time.breakEndAt, zone)}. The class end stays unchanged.</p>}</div>;
  const opened = item => forest.discoveries.some(row => row.itemId === item) || preview[item];
  async function open(itemId) { if (!forest.canParticipate || await act("forest-discover", { itemId })) setPreview(old => ({ ...old, [itemId]: true })); }
  return <div className="bubv2-forest-player"><p className="bubv2-muted">Research each concept and submit your own explanation. Written responses are available to everyone; speaking publicly is not required. Opening a card records a visit, not understanding or a reward.</p>
    {!forest.canParticipate && <p className="bubv2-message">The class window has ended. Released material and saved evidence remain available to read.</p>}
    <div className="bubv2-forest-core-grid">{["NETWORK", "CACHE"].map(activity => <section className="bubv2-forest-concept" key={activity}><h3>{labels[activity]}</h3><button type="button" className="btn bubv2-button bubv2-secondary" disabled={busy} onClick={() => open(activity)}>Open {labels[activity]} activity</button>
      {opened(activity) && <><p className="bubv2-forest-prompt">{forest.content[activity === "NETWORK" ? "networkPrompt" : "cachePrompt"]}</p><BubV2ForestResponseEditor activity={activity} forest={forest} busy={busy} act={act} zone={zone} /></>}</section>)}</div>
    <section className="bubv2-forest-connection"><h3>Connect the Dots</h3>{forest.content.connectionPrompt ? <><p className="bubv2-forest-prompt">{forest.content.connectionPrompt}</p><BubV2ForestResponseEditor activity="CONNECTION" forest={forest} busy={busy} act={act} zone={zone} /></> : <p className="bubv2-message">Submit your original Network and Cache explanations, then wait for MC to release the connection prompt. Your original connection is saved before group discussion.</p>}</section>
    {forest.content.discussionGuide && <section className="bubv2-forest-discussion"><h3>Discussion and clarification</h3><p className="bubv2-forest-prompt">{forest.content.discussionGuide}</p><p className="bubv2-muted">Your group's original responses are saved. You may now add supported revisions below each response. Originals remain visible.</p></section>}
    {forest.content.fruits.length > 0 && <section className="bubv2-forest-optional"><h3>Optional exploration</h3><p className="bubv2-muted">Explore if you have time. These visits do not award seeds or affect assessment.</p>{forest.content.fruits.map(fruit => <article key={fruit.id}><button type="button" className="btn bubv2-button bubv2-secondary" disabled={busy} onClick={() => open(fruit.id)}>Explore {fruit.title}</button>{opened(fruit.id) && <p className="bubv2-forest-prompt">{fruit.text}</p>}</article>)}</section>}
  </div>;
}

export function BubV2ForestResponseEditor({ activity, forest, busy, act, zone, onDirtyChange }) {
  const response = forest.responses.find(row => row.activity === activity), kind = response?.originalId ? "SUPPORTED" : "ORIGINAL";
  const savedText = response?.draftKind === kind ? response.draft : response?.latestRevisionText || response?.originalText || "";
  const [text, setText] = useState(savedText || ""), [version, setVersion] = useState(response?.draftVersion || 0), [dirty, setDirty] = useState(false);
  const dirtyRef = useRef(false), canEdit = forest.canParticipate && (kind === "ORIGINAL" || Boolean(forest.content.discussionGuide)), conflict = dirty && version !== (response?.draftVersion || 0);
  useEffect(()=>{onDirtyChange?.(dirty);},[dirty,onDirtyChange]);
  useEffect(() => { if (!dirtyRef.current) { setText(savedText || ""); setVersion(response?.draftVersion || 0); } }, [savedText, response?.draftVersion, kind, dirty]);
  async function send(action) { const result = await act(action, { activity, kind, draftVersion: version, text }); if (result) { dirtyRef.current = false; setDirty(false); setVersion(result.draftVersion); } }
  return <div className="bubv2-forest-response">
    {response?.originalId && <div className="bubv2-forest-original"><h4>Original {labels[activity]} response</h4><p>{response.originalText}</p><small>Submitted {v2DayTime(response.originalAt, zone)}</small></div>}
    {response?.latestRevisionId && <div className="bubv2-forest-supported"><h4>Supported {labels[activity]} revision</h4><p>{response.latestRevisionText}</p><small>Saved separately {v2DayTime(response.latestRevisionAt, zone)}</small></div>}
    {forest.evidence.filter(row => row.activity === activity && row.kind === "FEEDBACK").map(row => <div className="bubv2-message" key={row.id}><strong>Staff feedback</strong><p>{row.text}</p><small>{v2DayTime(row.at, zone)}</small></div>)}
    {kind === "ORIGINAL" || forest.content.discussionGuide ? <form onSubmit={event => { event.preventDefault(); send("forest-submit"); }}>
      {conflict && <div className="bubv2-message bubv2-error" role="alert">Another tab saved a newer {labels[activity]} draft. Your local text is retained; copy it before reloading.<button type="button" className="btn bubv2-button bubv2-secondary" onClick={() => { dirtyRef.current = false; setDirty(false); setText(savedText || ""); setVersion(response?.draftVersion || 0); }}>Reload {labels[activity]} draft</button></div>}
      <label>{kind === "ORIGINAL" ? "Your independent explanation" : "Your supported revision"}<textarea aria-label={`${labels[activity]} ${kind === "ORIGINAL" ? "original" : "supported"} response`} value={text} maxLength={6000} readOnly={!canEdit} disabled={busy} onChange={event => { dirtyRef.current = true; setDirty(true); setText(event.target.value); }} /></label>
      <p className="bubv2-muted">{dirty ? "Unsaved changes" : `Draft version ${version}`} · {kind === "ORIGINAL" ? "Submit your own response before discussion." : "This revision will not replace your original."}</p>
      <div className="bubv2-actions"><button type="button" className="btn bubv2-button bubv2-secondary" disabled={busy || !canEdit || conflict} onClick={() => send("forest-save")}>Save {labels[activity]} draft</button><button className="btn primary bubv2-button" disabled={busy || !canEdit || conflict || !text.trim()}>Submit {labels[activity]} {kind === "ORIGINAL" ? "original" : "revision"}</button></div>
    </form> : <p className="bubv2-muted">Original saved. Supported revision opens after your group submits all originals and MC releases discussion.</p>}
  </div>;
}

export function BubV2ForestStaff({ forest, detail, busy, act, view = "all" }) {
  const [target, setTarget] = useState(null), [text, setText] = useState("");
  const name = userId => detail.people?.find(row => row.id === userId)?.name || "Learner", zone = detail.day.schedule?.timeZone;
  return <div className="bubv2-forest-staff">
    {view !== "evidence" && <>
    {forest.briefing && <BubV2Info label="Approved Forest briefing"><section className="bubv2-forest-briefing"><h3>Approved Forest briefing</h3><p>Network: {forest.briefing.networkPrompt}</p><p>Cache: {forest.briefing.cachePrompt}</p><p>Connection: {forest.briefing.connectionPrompt}</p><p>Discussion guide: {forest.briefing.discussionGuide}</p></section></BubV2Info>}
    <h3>Group releases</h3><p className="bubv2-muted">Forest from class minute 145, connection from 165, discussion from 170. A late learner keeps a full personal break. Every group member must submit all three originals before discussion; pending evidence is not a score.</p>
    <div className="bubv2-forest-group-grid">{forest.groups.map(group => <article key={group.id}><h4>{group.name}</h4><div className="bubv2-actions">{[["FOREST", "Forest"], ["CONNECTION", "connection"], ["DISCUSSION", "discussion"]].map(([stage, label]) => { const saved = group.releases.find(row => row.stage === stage); return saved ? <p key={stage} className="bubv2-receipt">{label} released {v2DayTime(saved.at, zone)}</p> : <button key={stage} type="button" className="btn bubv2-button bubv2-secondary" disabled={busy || !group.canRelease[stage]} onClick={() => act("forest-release", { groupId: group.id, stage })}>Release {label} for {group.name}</button>; })}</div>
      {group.missingOriginals.length > 0 && <p className="bubv2-muted">{group.missingOriginals.length} original responses pending: {group.missingOriginals.map(row => `${name(row.userId)} (${labels[row.activity]})`).join(", ")}</p>}</article>)}</div>
    </>}
    {view !== "releases" && <section className="bubv2-forest-register"><h3>Original and revised evidence</h3>{detail.enrollments.map(learner => <article key={learner.userId}><h4>{name(learner.userId)}</h4>{["NETWORK", "CACHE", "CONNECTION"].map(activity => { const response = forest.responses.find(row => row.userId === learner.userId && row.activity === activity), group = forest.groups.find(row => row.id === learner.groupId), discussed = group?.releases.some(row => row.stage === "DISCUSSION");
      return <div className="bubv2-forest-evidence-row" key={activity}><strong>{labels[activity]}</strong>{response?.originalId ? <><p>Original: {response.originalText}</p><small>{v2DayTime(response.originalAt, zone)}</small>{response.latestRevisionId && <p>Supported revision: {response.latestRevisionText}</p>}
        {forest.canFeedback && discussed && <button type="button" className="btn bubv2-button bubv2-secondary" disabled={busy} onClick={() => { setTarget({ userId: learner.userId, activity, evidenceId: response.latestRevisionId || response.originalId }); setText(""); }}>Feedback on {name(learner.userId)} {labels[activity]}</button>}</> : <p className="bubv2-muted">Original pending</p>}
        {forest.evidence.filter(row => row.userId === learner.userId && row.activity === activity && row.kind === "FEEDBACK").map(row => <p className="bubv2-muted" key={row.id}>Feedback: {row.text}</p>)}
      </div>;
    })}</article>)}</section>}
    {target && <form className="bubv2-forest-feedback" onSubmit={async event => { event.preventDefault(); if (await act("forest-feedback", { ...target, text })) { setTarget(null); setText(""); } }}><h3>Feedback · {name(target.userId)} · {labels[target.activity]}</h3><label>Activity feedback<textarea aria-label="Forest activity feedback" value={text} minLength={10} maxLength={4000} disabled={busy || !forest.canFeedback} onChange={event => setText(event.target.value)} required /></label><div className="bubv2-actions"><button className="btn primary bubv2-button" disabled={busy || !forest.canFeedback || text.trim().length < 10}>Save activity feedback</button><button type="button" className="btn bubv2-button bubv2-secondary" disabled={busy} onClick={() => setTarget(null)}>Cancel activity feedback</button></div></form>}
  </div>;
}
