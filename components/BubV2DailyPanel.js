"use client";
import { useEffect, useRef, useState } from "react";
import { BubV2Info, BubV2Readiness, BubV2Tabs } from "./BubV2Guidance";
import { Panel, Badge } from "./ui";
import { useCommand, useDiscoveryRemaining, v2DiscoveryClock } from "./BubV2DiscoveryPanel";
import { v2DayTime } from "./BubV2DayPanel";

export default function BubV2DailyPanel({ user, detail, busy, onAction }) {
  const daily = detail.daily, command = useCommand(onAction);
  if (!daily) return null;
  const act = (action, body = {}) => command(action, { packVersion: daily.packVersion, ...body });
  return <Panel className="bubv2-section bubv2-daily" title="Worked examples and Daily Five" action={<Badge>{user.role === "GAMER" ? daily.mainGame ? "Main game" : "Read-only companion" : `Pack ${daily.packVersion}`}</Badge>}>
    {user.role === "CENTRE_COMMAND" && <BubV2DailyEditor daily={daily} busy={busy} act={act} />}
    {user.role === "GAMER" ? <BubV2DailyPlayer daily={daily} busy={busy} act={act} zone={detail.day.schedule?.timeZone} /> : <BubV2DailyStaff detail={detail} daily={daily} busy={busy} act={act} />}
  </Panel>;
}

export function BubV2DailyEditor({ daily, busy, act, initialItem = "example-0" }) {
  const [content, setContent] = useState(() => structuredClone(daily.draft)), [version, setVersion] = useState(daily.packVersion), [dirty, setDirty] = useState(false), [reviewed, setReviewed] = useState(false), [reason, setReason] = useState("");
  const [item, setItem] = useState(initialItem);
  const dirtyRef = useRef(false), frozen = !daily.canConfigure, conflict = dirty && version !== daily.packVersion;
  useEffect(() => { if (!dirtyRef.current || daily.state === "RELEASED") { if (version !== daily.packVersion || daily.state === "RELEASED") setReviewed(false); setContent(structuredClone(daily.draft)); setVersion(daily.packVersion); dirtyRef.current = false; setDirty(false); } }, [daily.draft, daily.packVersion, daily.state, dirty]);
  function edit(update) { dirtyRef.current = true; setDirty(true); setReviewed(false); setContent(old => update(structuredClone(old))); }
  return <section className="bubv2-daily-editor"><h3>CC example and question content</h3><BubV2Info label="Example and quiz guidance"><p>Two unscored ten-minute demonstrations must be distinct from the five scored-attempt questions. Approved answer equivalents stay private to staff. The first example release freezes this pack.</p></BubV2Info>
    {conflict && <div className="bubv2-message bubv2-error" role="alert">A newer Daily Five draft exists. Your edits are retained; copy them before loading the saved draft.<button type="button" className="btn bubv2-button bubv2-secondary" onClick={() => { dirtyRef.current = false; setDirty(false); setContent(structuredClone(daily.draft)); setVersion(daily.packVersion); }}>Reload saved Daily Five draft</button></div>}
    <form onSubmit={async event => { event.preventDefault(); const result = await act("daily-content-save", { packVersion: version, content }); if (result) { dirtyRef.current = false; setDirty(false); setVersion(result.packVersion); } }}>
      <BubV2Tabs label="Example or question to edit" items={[...content.examples.map((row,index)=>[`example-${index}`,`Worked example ${index+1}`]),...content.questions.map((row,index)=>[`question-${index}`,`Question ${index+1}`])]} value={item} onChange={setItem} />
      <div className="bubv2-daily-example-grid">{content.examples.map((row, index) => item === `example-${index}` && <article key={row.id}><h4>Unscored worked example {index + 1}</h4>{[["title", "title", 120], ["prompt", "prompt", 4000], ["walkthrough", "walkthrough", 6000]].map(([key, label, max]) => <label key={key}>{label}<textarea aria-label={`Worked example ${index + 1} ${label}`} value={row[key]} maxLength={max} readOnly={frozen} disabled={busy} onChange={event => edit(next => { next.examples[index][key] = event.target.value; return next; })} /></label>)}</article>)}</div>
      <div className="bubv2-daily-question-grid">{content.questions.map((row, index) => item === `question-${index}` && <article key={row.id}><h4>Daily Five question {index + 1}</h4><label>Question prompt<textarea aria-label={`Daily Five question ${index + 1} prompt`} value={row.prompt} maxLength={3000} readOnly={frozen} disabled={busy} onChange={event => edit(next => { next.questions[index].prompt = event.target.value; return next; })} /></label>
        <label>Approved answer equivalents · one per line<textarea aria-label={`Daily Five question ${index + 1} answer equivalents`} value={row.acceptedAnswers.join("\n")} readOnly={frozen} disabled={busy} onChange={event => edit(next => { next.questions[index].acceptedAnswers = event.target.value.split("\n"); return next; })} /></label></article>)}</div>
      {!frozen && <button className="btn primary bubv2-button" disabled={busy || conflict}>Save Daily Five draft</button>}
    </form>
    <p className="bubv2-muted">Saved pack {daily.packVersion || "not saved"}{dirty ? " · Unsaved changes" : ""}{daily.state === "RELEASED" ? " · Frozen after release" : ""}</p>
    <BubV2Readiness issues={daily.issues} />
    {daily.state === "APPROVED" && <p className="bubv2-message">Daily Five pack approved for MC group release.</p>}
    {daily.canConfigure && daily.state !== "APPROVED" && <div className="bubv2-approval"><label className="bubv2-checkbox"><input type="checkbox" checked={reviewed} disabled={busy || dirty || !daily.packVersion} onChange={event => setReviewed(event.target.checked)} />I reviewed both distinct examples, five questions and approved answer equivalents.</label><label>Daily Five approval note<textarea aria-label="Daily Five approval note" value={reason} minLength={10} maxLength={2000} disabled={busy} onChange={event => setReason(event.target.value)} /></label>
      <button type="button" className="btn primary bubv2-button" disabled={busy || dirty || !reviewed || reason.trim().length < 10 || daily.issues.length > 0 || !daily.packVersion} onClick={() => act("daily-content-approve", { packVersion: version, reviewed, reason })}>Approve Daily Five pack</button></div>}
  </section>;
}

export function BubV2DailyPlayer({ daily, busy, act, zone }) {
  const attempt = daily.attempts[0], clockRemaining = useDiscoveryRemaining(daily.quiz?.deadline, daily.serverTime, !daily.timingDisabled), remaining=daily.timingDisabled?Number.MAX_SAFE_INTEGER:clockRemaining;
  return <div className="bubv2-daily-player">
    <section className="bubv2-daily-session"><h3>{daily.mainGame ? "Your main-game answer session" : "Read-only companion"}</h3><p>{daily.mainGame ? "MC enabled this browser for answer entry. Resuming elsewhere needs a new MC approval and keeps the original group deadline." : "Released examples and questions are available to read. MC must enable this specific browser before you can start, save or submit answers; screen size does not grant access."}</p>
      {daily.browserSession && <p className="bubv2-receipt">Browser code {daily.browserSession.code} · {daily.browserSession.state.toLowerCase()}</p>}
      {!daily.mainGame && daily.canRequestSession && daily.browserSession?.state !== "REQUESTED" && <button type="button" className="btn bubv2-button bubv2-secondary" disabled={busy} onClick={() => act("daily-session-request", { requestId: crypto.randomUUID() })}>Request main-game answer access</button>}
      {daily.browserSession?.state === "REQUESTED" && <p className="bubv2-message">Show this browser code to your MC. This session remains read-only until approved.</p>}
    </section>
    <section className="bubv2-daily-demonstrations"><h3>Worked examples · unscored</h3>{!daily.examples.length && <p className="bubv2-message">Waiting for MC to release the first worked example after Forest discussion.</p>}{daily.examples.map((example, index) => <article key={example.id}><Badge>Unscored · example {index + 1}</Badge><h4>{example.title}</h4><p>{example.prompt}</p><div className="bubv2-handbook-copy">{example.walkthrough}</div></article>)}</section>
    <section className="bubv2-daily-quiz"><h3>Daily Five</h3>{!daily.quiz ? <p className="bubv2-message">Waiting for both ten-minute examples and MC's Daily Five release.</p> : <>
      <p className="bubv2-muted">One group window: released {v2DayTime(daily.quiz.releasedAt, zone)}, deadline {v2DayTime(daily.quiz.deadline, zone)}. Joining late or changing browser does not restart the 15 minutes. AI is permitted.</p>
      {!daily.timingDisabled && !attempt?.submittedAt && <p className="bubv2-discovery-clock" role="timer" aria-label="Daily Five time remaining">{v2DiscoveryClock(remaining)} remaining</p>}
      {(!daily.mainGame || !attempt) && <div className="bubv2-daily-readonly-questions">{daily.questions.map((row, index) => <article key={row.id}><h4>Question {index + 1}</h4><p>{row.prompt}</p></article>)}</div>}
      {daily.mainGame && !attempt && <button type="button" className="btn primary bubv2-button" disabled={busy || !daily.canStart || remaining === 0} onClick={() => act("daily-start")}>Start Daily Five answers</button>}
      {daily.mainGame && attempt && <BubV2DailyAnswers key={attempt.userId} daily={daily} attempt={attempt} expired={remaining === 0} busy={busy} act={act} zone={zone} />}
      {!daily.mainGame && attempt && <p className="bubv2-muted">Attempt status: {attempt.state.toLowerCase()}. Answer entry and saved answers stay in the approved main-game session.</p>}
    </>}</section>
  </div>;
}

const gradeLabel = value => ({ MATCHED: "Approved-answer match", CORRECT: "Equivalent answer accepted", INCORRECT: "Reviewed: not correct", UNANSWERED: "Unanswered", NEEDS_REVIEW: "Pending equivalent-answer review" })[value] || "Pending review";
export function BubV2DailyAnswers({ daily, attempt, expired, busy, act, zone, focusedQuestion, onDirtyChange }) {
  const [answers, setAnswers] = useState(() => ({ ...attempt.answers })), [version, setVersion] = useState(attempt.draftVersion), [dirty, setDirty] = useState(false), [attempted, setAttempted] = useState(false);
  const dirtyRef = useRef(false), conflict = dirty && version !== attempt.draftVersion, frozen = Boolean(attempt.submittedAt);
  useEffect(()=>{onDirtyChange?.(dirty&&!frozen);},[dirty,frozen,onDirtyChange]);
  useEffect(() => { if (!dirtyRef.current || frozen) { setAnswers({ ...attempt.answers }); setVersion(attempt.draftVersion); dirtyRef.current = false; setDirty(false); } }, [attempt.answers, attempt.draftVersion, frozen, dirty]);
  async function send(action) { const result = await act(action, { draftVersion: version, answers, ...(action === "daily-submit" ? { attempted } : {}) }); if (result) { dirtyRef.current = false; setDirty(false); setVersion(result.draftVersion); } }
  return <div className="bubv2-daily-answers">{frozen && <p className="bubv2-receipt">Daily Five submitted {v2DayTime(attempt.submittedAt, zone)} · receipt {attempt.submissionId.slice(0, 10)}. Original answers preserved.</p>}
    {expired && !frozen && <p className="bubv2-message">Daily Five has expired. Your saved draft remains available; it is not a submitted or on-time attempt. Ask MC for an expiry review. Unsaved local answers can be copied before leaving.</p>}
    {attempt.expiryReviewed && <p className="bubv2-muted">Staff recorded an expiry review. The original deadline and saved draft remain unchanged.</p>}
    {conflict && !frozen && <div className="bubv2-message bubv2-error" role="alert">A newer Daily Five draft exists. Your local answers are retained; copy them before reloading.<button type="button" className="btn bubv2-button bubv2-secondary" onClick={() => { dirtyRef.current = false; setDirty(false); setAnswers({ ...attempt.answers }); setVersion(attempt.draftVersion); }}>Reload Daily Five answers</button></div>}
    <form onSubmit={event => { event.preventDefault(); send("daily-submit"); }}>{daily.questions.map((row, index) => <article key={row.id} hidden={focusedQuestion!==undefined&&focusedQuestion!==index}><label>Question {index + 1}: {row.prompt}<textarea aria-label={`Daily Five answer ${index + 1}`} value={answers[row.id] || ""} maxLength={2000} readOnly={frozen || expired || !daily.canAnswer} disabled={busy} onChange={event => { dirtyRef.current = true; setDirty(true); setAttempted(false); setAnswers(old => ({ ...old, [row.id]: event.target.value })); }} /></label>
      {attempt.grading && <p className="bubv2-muted">{gradeLabel(attempt.grading[row.id])}</p>}</article>)}
      {focusedQuestion==="review"&&<section className="vpa-answer-review" aria-label="Your answer review">{daily.questions.map((row,index)=><article key={row.id}><strong>Question {index+1}</strong><p>{row.prompt}</p><p>{answers[row.id]?.trim()||"Unanswered"}</p>{attempt.grading&&<small>{gradeLabel(attempt.grading[row.id])}</small>}</article>)}</section>}
      {!frozen && <><p className="bubv2-muted">{dirty ? "Unsaved changes" : `Saved answer draft ${version}`} · Blanks remain unanswered; incorrect genuine attempts are retained.</p><label className="bubv2-checkbox" hidden={focusedQuestion!==undefined&&focusedQuestion!=="review"}><input type="checkbox" checked={attempted} disabled={busy || expired || !daily.canAnswer} onChange={event => setAttempted(event.target.checked)} />These are my own Daily Five attempts. Submit the answers shown.</label><div className="bubv2-actions"><button type="button" className="btn bubv2-button bubv2-secondary" disabled={busy || expired || !daily.canAnswer || conflict} onClick={() => send("daily-save")}>Save Daily Five answers</button><button className="btn primary bubv2-button" hidden={focusedQuestion!==undefined&&focusedQuestion!=="review"} disabled={busy || expired || !daily.canAnswer || conflict || !attempted || !Object.values(answers).some(value => value.trim())}>Submit Daily Five</button></div></>}
    </form>
    {frozen && !attempt.grading && <p className="bubv2-muted">Answer review status appears after the group window closes. Answer keys stay private.</p>}
    {attempt.grading && <p className="bubv2-muted">{Object.values(attempt.grading).filter(value => ["MATCHED", "CORRECT"].includes(value)).length}/5 approved matches or accepted answers · {Object.values(attempt.grading).filter(value => value === "NEEDS_REVIEW").length} pending review. This is separate from final assessment and rewards.</p>}
  </div>;
}

export function BubV2DailyStaff({ detail, daily, busy, act, view = "all" }) {
  const [target, setTarget] = useState(null), [reason, setReason] = useState(""), [verdict, setVerdict] = useState("CORRECT");
  const name = userId => detail.people?.find(row => row.id === userId)?.name || "Learner", zone = detail.day.schedule?.timeZone;
  function choose(value) { setTarget(value); setReason(""); }
  async function save(event) { event.preventDefault(); const { action, label, ...body } = target; if (await act(action, { ...body, reason, ...(action === "daily-review" ? { verdict } : {}) })) choose(null); }
  return <div className="bubv2-daily-staff">
    {view !== "attempts" && view !== "sessions" && <>
    {daily.briefing && <BubV2Info label="Approved staff briefing"><section className="bubv2-daily-briefing"><h3>Approved staff briefing</h3>{daily.briefing.examples.map(row => <article key={row.id}><h4>Unscored: {row.title}</h4><p>{row.prompt}</p><p>{row.walkthrough}</p></article>)}{daily.briefing.questions.map((row, index) => <p key={row.id}>Question {index + 1}: {row.prompt} · Private equivalents: {row.acceptedAnswers.join(" / ")}</p>)}</section></BubV2Info>}
    <h3>Group teaching and quiz releases</h3><p className="bubv2-muted">Begin after Forest discussion. Each unscored example keeps ten full minutes. Daily Five opens one fixed 15-minute group window.</p>
    <div className="bubv2-daily-group-grid">{daily.groups.map(group => <article key={group.id}><h4>{group.name}</h4>{[["EXAMPLE_1", "worked example 1"], ["EXAMPLE_2", "worked example 2"], ["QUIZ", "Daily Five"]].map(([stage, label]) => { const saved = group.releases.find(row => row.stage === stage); return saved ? <p className="bubv2-receipt" key={stage}>{label} released {v2DayTime(saved.at, zone)}{saved.deadline ? ` · Deadline ${v2DayTime(saved.deadline, zone)}` : ""}</p> : <button key={stage} type="button" className="btn bubv2-button bubv2-secondary" disabled={busy || !group.canRelease[stage]} onClick={() => act("daily-release", { groupId: group.id, stage })}>Release {label} for {group.name}</button>; })}</article>)}</div>
    </>}
    {(view === "all" || view === "sessions") && <>
    <h3>Main-game browser access</h3><p className="bubv2-muted">Match the code shown on the learner's intended workstation. MC approval enables only that browser and replaces any previous main-game approval without resetting answers or the deadline.</p>
    {!daily.sessions.length && <p className="bubv2-muted">No browser requests yet.</p>}
    <div className="bubv2-daily-session-grid">{daily.sessions.map(row => <article key={row.id}><strong>{name(row.userId)} · {row.code}</strong><p>{row.state.toLowerCase()}</p>{row.state === "REQUESTED" && daily.canGrant && <button type="button" className="btn bubv2-button bubv2-secondary" disabled={busy} onClick={() => choose({ action: "daily-session-approve", sessionId: row.id, label: `Enable ${name(row.userId)} · ${row.code}` })}>Enable main game for {name(row.userId)} {row.code}</button>}
      {row.state !== "REVOKED" && daily.canRevoke && <button type="button" className="btn bubv2-button bubv2-secondary" disabled={busy} onClick={() => choose({ action: "daily-session-revoke", sessionId: row.id, label: `Revoke ${name(row.userId)} · ${row.code}` })}>Revoke browser {row.code}</button>}</article>)}</div>
    </>}
    {(view === "all" || view === "attempts") && <>
    <h3>Attempts and review</h3><div className="bubv2-daily-attempt-grid">{detail.enrollments.map(learner => { const attempt = daily.attempts.find(row => row.userId === learner.userId); return <article key={learner.userId}><h4>{name(learner.userId)}</h4><p>{attempt?.state?.toLowerCase() || "Not started"}{attempt ? ` · Deadline ${v2DayTime(attempt.deadline, zone)}` : ""}</p>
      {attempt?.answers && Object.entries(attempt.answers).map(([questionId, answer]) => <div className="bubv2-daily-reviewed-answer" key={questionId}><strong>Question {questionId.at(-1)}</strong><p>{answer || "Unanswered"}</p>{attempt.grading && <p className="bubv2-muted">{gradeLabel(attempt.grading[questionId])}</p>}
        {attempt.submissionId && daily.canReview && <button type="button" className="btn bubv2-button bubv2-secondary" disabled={busy} onClick={() => choose({ action: "daily-review", userId: learner.userId, submissionId: attempt.submissionId, questionId, label: `Review ${name(learner.userId)} question ${questionId.at(-1)}` })}>Review {name(learner.userId)} question {questionId.at(-1)}</button>}</div>)}
      {attempt?.state === "EXPIRED" && daily.canReview && <button type="button" className="btn bubv2-button bubv2-secondary" disabled={busy} onClick={() => choose({ action: "daily-expiry-review", userId: learner.userId, label: `Expiry review · ${name(learner.userId)}` })}>Record expiry review for {name(learner.userId)}</button>}
      {attempt?.reviews?.map((row, index) => <p className="bubv2-muted" key={index}>{row.kind === "EXPIRY" ? "Expiry note" : `${row.questionId}: ${row.verdict}`} · {row.reason} · {v2DayTime(row.at, zone)}</p>)}
    </article>; })}</div>
    </>}
    {target && <form className="bubv2-daily-review-form" onSubmit={save}><h3>{target.label}</h3>{target.action === "daily-review" && <div className="bubv2-genre-tabs" aria-label="Daily Five review verdict">{[["CORRECT", "Accept equivalent"], ["INCORRECT", "Not correct"]].map(([value, label]) => <button type="button" key={value} aria-pressed={verdict === value} onClick={() => setVerdict(value)}>{label}</button>)}</div>}
      {target.action === "daily-expiry-review" && <p className="bubv2-muted">Record factual context. This does not submit the draft, change the deadline or award marks.</p>}
      <label>Daily Five staff note<textarea aria-label="Daily Five staff note" value={reason} minLength={10} maxLength={2000} disabled={busy} required onChange={event => setReason(event.target.value)} /></label><div className="bubv2-actions"><button className="btn primary bubv2-button" disabled={busy || reason.trim().length < 10}>Save Daily Five staff action</button><button type="button" className="btn bubv2-button bubv2-secondary" disabled={busy} onClick={() => choose(null)}>Cancel Daily Five staff action</button></div></form>}
  </div>;
}
