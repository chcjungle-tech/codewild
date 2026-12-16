"use client";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Compass,
  MessagesSquare,
  Search,
  ShieldCheck,
  LockKeyhole,
  Send,
  ExternalLink,
} from "lucide-react";
import useSavedWork, { flushPendingWork } from "./useSavedWork";
import LevelOneResult from "./LevelOneResult";
import LevelOneStarGuide from "./LevelOneStarGuide";
import { claimCheckIssues, claimFindingWords } from "@/lib/first-discovery-check.js";
import { submitClaimCheck } from "@/lib/claim-check-client.js";

export function ClaimCheckBrief({ record, now }) {
  const researchQuestion = record.researchAssignment?.question?.prompt ||
    record.config?.genres?.find(genre => genre.id === record.genreId)?.question;
  return <section className="claim-check-brief" aria-label="Mission 2 requirements">
    <h4>Your Mission 2 question</h4>
    <p>Which specific claim from your Mission 1 research should you trust? Check it against an independent source. Does the source support it, challenge it, or leave it uncertain? Explain what you found and why.</p>
    {researchQuestion && <div><h4>Your original research question</h4><p>{researchQuestion}</p></div>}
    <p>Choose a claim from your own submitted chat about that question. You are checking the evidence behind that claim; you do not need to investigate a new topic.</p>
    <LevelOneStarGuide record={record} now={now} />
    <p>Stars cover both missions together. Mission 2 uses the same timer and saved deadline as Mission 1.</p>
    <h4>How to complete Mission 2</h4>
    <ol>
      <li>Copy one specific factual claim from your Mission 1 chat: 20–600 characters.</li>
      <li>Read an independent source and paste its full https:// link. Use an article, official page or study, not another AI chat.</li>
      <li>Choose Supported, Challenged or Still uncertain. Any of the three is valid when explained.</li>
      <li>Write at least 20 words (up to 1,200 characters). Explain what the source says, how it compares with the claim, and what you would trust now.</li>
      <li>Choose Complete the claim check. Wait for confirmation and your Level 1 result.</li>
    </ol>
    <section className="claim-check-example" aria-label="Complete example answer">
      <h4>Complete example answer</h4>
      <p>This fictional example shows the answer format. For your submission, choose a claim from your own Mission 1 chat, read a relevant source and write your own explanation.</p>
      <p><strong>Example research question:</strong> How should a college portal protect students’ private records?</p>
      <dl>
        <dt>Claim</dt>
        <dd>Once a person signs in to a college portal, they should be allowed to view every student’s private records.</dd>
        <dt>Source link</dt>
        <dd><a href="https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html" target="_blank" rel="noopener noreferrer">https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html</a></dd>
        <dt>Verdict</dt>
        <dd>Challenged</dd>
        <dt>Explanation</dt>
        <dd>I checked OWASP’s guidance on authorization. It explains that signing in establishes someone’s identity but does not give them permission to access every record. The application must check whether that person is allowed to access the requested information. Therefore, I would not trust the claim. A student should only see records they are authorized to view, and teachers should receive access according to their responsibilities.</dd>
      </dl>
      <p><strong>Why this is complete:</strong> it names a specific claim, gives an independent HTTPS source, selects a verdict and explains the evidence in more than 20 words. Three stars still depend on both missions and the shared deadline.</p>
    </section>
  </section>;
}

export function firstResearchReady(record) {
  const c = record.levelOne?.automatic?.checks;
  return Boolean(c?.checkpoints && c?.readable && c?.related);
}
export default function LevelOneJourney({
  record,
  act,
  now,
  open,
  onContinue,
  nextLevel,
  children,
}) {
  const [mission, setMission] = useState(null),
    [error, setError] = useState("");
  const journey = useRef(null);
  useEffect(() => {
    // Mission cards can be clicked after scrolling. Start the next mission at
    // its heading instead of retaining that unrelated scroll position.
    const scroller = journey.current?.closest(".sky-mission");
    if (scroller) scroller.scrollTop = 0;
  }, [mission]);
  const researchReady = firstResearchReady(record),
    checkReady = Boolean(
      record.claimCheck?.at &&
      record.claimCheck.researchRevisionId === record.submissions.at(-1)?.id,
    ),
    completed = Boolean(record.levelOne?.result?.completed);
  const go = async (value) => {
    setError("");
    try {
      await flushPendingWork(record.userId);
      setMission(value);
    } catch (e) {
      setError(e.message);
    }
  };
  return (
    <section
      ref={journey}
      className={`first-discovery-journey ${mission ? "has-mission" : ""}`}
      aria-label="Level 1 two-mission journey"
    >
      {error && <p role="alert">{error}</p>}
      {mission && (
        <button className="discovery-back" onClick={() => go(null)}>
          <ArrowLeft size={14} /> Level 1 missions
        </button>
      )}
      {!mission ? (
        <div className="discovery-mission-hub">
          <header>
            <span>LEVEL 1 / FIRST DISCOVERY</span>
            <h3>Curiosity needs a second look.</h3>
            <p>Explore with AI. Then decide what deserves your trust.</p>
          </header>
          <div className="discovery-concept-cards">
            <button onClick={() => go(1)} data-pip-target="genres">
              <MessagesSquare size={44} />
              <span>MISSION 01 / EXPLORE</span>
              <h4>Ask. Follow up. Discover.</h4>
              <p>
                Choose your question, use AI to investigate, and bring back your
                shared conversation.
              </p>
              <strong>
                {researchReady ? (
                  <>
                    <Check size={16} /> Research secured
                  </>
                ) : record.startedAt ? (
                  "Continue your investigation"
                ) : (
                  "Chart your discovery"
                )}
                <ArrowRight size={17} />
              </strong>
            </button>
            <button
              data-pip-target="claim-check"
              disabled={!researchReady}
              onClick={() => go(2)}
            >
              <ShieldCheck size={44} />
              <span>MISSION 02 / VERIFY</span>
              <h4>Check before you trust.</h4>
              <p>
                Which claim from your research should you trust? Check it
                against an independent source and explain your conclusion.
              </p>
              <strong>
                {!researchReady ? (
                  <>
                    <LockKeyhole size={15} /> Complete Mission 1 first
                  </>
                ) : checkReady ? (
                  <>
                    <Check size={16} /> Claim check recorded
                  </>
                ) : (
                  <>
                    Investigate one claim <ArrowRight size={17} />
                  </>
                )}
              </strong>
            </button>
          </div>
          <footer>
            <Search size={16} /> Two short missions. One discovery you can
            explain.
          </footer>
          {completed && (
            <div className="discovery-hub-result">
              <LevelOneResult level={record.levelOne} compact />
              {nextLevel?.available && (
                <button className="discovery-submit" onClick={onContinue}>
                  Continue to Level 2 <ArrowRight size={16} />
                </button>
              )}
            </div>
          )}
        </div>
      ) : mission === 1 ? (
        children(() => go(2))
      ) : (
        <ClaimCheck
          key={record.submissions.at(-1)?.id}
          record={record}
          act={act}
          now={now}
          open={open}
          onContinue={onContinue}
          nextLevel={nextLevel}
        />
      )}
    </section>
  );
}

export function ClaimCheck({ record, act, now, open, onContinue, nextLevel }) {
  const submitting = useRef(false);
  const claimInput = useRef(null), resultPanel = useRef(null);
  const current = record.submissions.at(-1),
    draft = record.claimCheckDraft,
    initial =
      draft?.researchRevisionId === current?.id
        ? draft.answers
        : record.claimCheck?.researchRevisionId === current?.id
          ? record.claimCheck
          : {};
  const [answers, setAnswers] = useState(() => ({
    claim: initial.claim || "",
    source: initial.source || "",
    verdict: initial.verdict || "",
    finding: initial.finding || "",
  }));
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [revising, setRevising] = useState(false);
  const done = Boolean(
      record.claimCheck?.at &&
      record.claimCheck.researchRevisionId === current?.id,
    ),
    expired = new Date(now) > new Date(record.deadline),
    needsStart = ["mission-start-v1", "free-missions-v2"].includes(record.missionEnergy?.policy) && !record.missionEnergy.claim,
    readOnly = needsStart || !open || (done && !revising);
  const work = useSavedWork({
    value: answers,
    initialValue: answers,
    initialVersion: draft?.revision || 0,
    ownerId: record.userId,
    enabled: !busy && !readOnly,
    endpoint: "/api/day1/claim-check-draft",
    buildBody: (value, version) => ({
      ownerId: record.userId,
      researchRevisionId: current?.id,
      answers: value,
      draftVersion: version,
    }),
  });
  useEffect(() => work.syncVersion(draft?.revision || 0), [draft?.revision]);
  useEffect(() => { if (done && !revising) resultPanel.current?.focus(); }, [done, revising]);
  const visible = answers;
  const issues = claimCheckIssues(answers);
  const update = (key, value) => { setError(""); setAnswers((a) => ({ ...a, [key]: value })); };
  const submit = async () => {
    if (busy || submitting.current || !open || readOnly) return;
    setError("");
    try {
      submitting.current = true;
      setBusy(true);
      await submitClaimCheck({ answers: visible, work, act, ownerId: record.userId, researchRevisionId: current?.id });
      setRevising(false);
    } catch (e) {
      setError(e.message);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };
  if (!firstResearchReady(record))
    return (
      <div className="claim-check-locked">
        <LockKeyhole size={36} />
        <h3>Bring back your research first.</h3>
        <p>
          The system needs readable research about your question before you can
          check a claim.
        </p>
      </div>
    );
  if (needsStart) return (
    <div className="claim-check-board">
      <ShieldCheck size={45} />
      <h3>Check before you trust.</h3>
      <p>Starting, continuing and saving this mission are free. Energy is only deducted for confirmed rule breaches.</p>
      {error && <p role="alert">{error}</p>}
      <button className="discovery-submit" disabled={busy || !open} onClick={async () => {
        setBusy(true);
        setError("");
        try {
          if (!await act("day1/claim-check-start", { ownerId: record.userId, researchRevisionId: current?.id }, "Mission 2 started. Your energy is unchanged.", { throwOnError: true }))
            setError("Mission start was not confirmed. Try again or ask Help Desk for recovery.");
        } catch (failure) { setError(failure.message);
        } finally { setBusy(false); }
      }}>{busy ? "Starting…" : "Start Mission 2"}</button>
      <ClaimCheckBrief record={record} now={now} />
    </div>
  );
  return (
    <div className="claim-check-board">
      <header>
        <div>
          <span>MISSION 02 / INDEPENDENT CHECK</span>
          <h3>Would you trust that answer?</h3>
          <p>
            Pick one specific claim from your chat. Investigate it beyond the
            AI’s answer.
          </p>
          {(!done || revising) && <button type="button" className="btn" onClick={() => claimInput.current?.focus()}>Go to answer fields</button>}
        </div>
        <img
          src="/images/pip/pip-thinking.webp"
          alt="Kiko thinking"
          width="110"
          height="110"
        />
        <small
          className="claim-check-timer"
          role="timer"
          aria-label="Research time remaining"
        >
          {Math.max(
            0,
            Math.ceil((new Date(record.deadline) - new Date(now)) / 60000),
          )}{" "}
          min left
        </small>
      </header>
      <ClaimCheckBrief record={record} now={now} />
      {!open && <p role="status">This mission is currently read-only. Your saved notes remain available; ask MC or CC about reopening it.</p>}
      {error && (
        <p className="claim-error" role="alert">
          {error}
        </p>
      )}
      {expired && !done && open && (
        <p className="claim-error">
          Your research window has ended. You can still finish this check; a
          late completion does not earn the on-time star.
        </p>
      )}
      {done && !revising ? (
        <div className="claim-check-result" ref={resultPanel} tabIndex={-1} aria-label="Saved claim-check result">
          <ShieldCheck size={45} />
          <h4>Your judgement is recorded.</h4>
          <p>{record.claimCheck.finding}</p>
          <LevelOneResult level={record.levelOne} compact />
          <div>
            <button onClick={() => setRevising(true)} disabled={!open}>
              Refine your check
            </button>
            {nextLevel?.available && onContinue && (
              <button className="discovery-submit" onClick={onContinue}>
                Continue to Level 2 <ArrowRight size={16} />
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          <div className="claim-evidence-pair">
            <section>
              <span>01 / THE CLAIM</span>
              <label htmlFor="claim-statement">What did the AI claim?</label>
              <textarea
                id="claim-statement"
                ref={claimInput}
                aria-describedby="claim-statement-help"
                data-pip-target="claim-check"
                rows={2}
                maxLength={600}
                value={visible.claim}
                readOnly={readOnly}
                disabled={busy}
                onChange={(e) => update("claim", e.target.value)}
                placeholder="Choose one specific statement from your research…"
              />
              <small id="claim-statement-help">{visible.claim.trim().length}/600 characters; minimum 20.</small>
              {current?.url && (
                <a href={current.url} target="_blank" rel="noopener noreferrer">
                  <ExternalLink size={13} /> Open your research chat
                </a>
              )}
            </section>
            <span className="claim-bridge" aria-hidden="true">
              <Search size={25} />
            </span>
            <section>
              <span>02 / YOUR CHECK</span>
              <label htmlFor="claim-source">Which source did you check?</label>
              <input
                id="claim-source"
                aria-describedby="claim-source-help"
                type="url"
                maxLength={2000}
                value={visible.source}
                readOnly={readOnly}
                disabled={busy}
                onChange={(e) => update("source", e.target.value)}
                placeholder="https://… independent source"
              />
              <p id="claim-source-help">
                Read the source yourself. Another AI conversation is not an
                independent check.
              </p>
            </section>
          </div>
          <section className="claim-judgement">
            <span>03 / MAKE YOUR CALL</span>
            <div role="group" aria-label="Your claim verdict">
              {[
                ["SUPPORTED", "Supported", "The source backs the claim."],
                [
                  "CHALLENGED",
                  "Challenged",
                  "The source contradicts or limits it.",
                ],
                [
                  "UNCERTAIN",
                  "Still uncertain",
                  "There is not enough evidence yet.",
                ],
              ].map(([id, title, description]) => (
                <button
                  key={id}
                  aria-pressed={visible.verdict === id}
                  disabled={readOnly || busy}
                  onClick={() => update("verdict", id)}
                >
                  <strong>{title}</strong>
                  <small>{description}</small>
                </button>
              ))}
            </div>
            <label htmlFor="claim-finding">
              What did you find, and what would you trust now?
            </label>
            <textarea
              id="claim-finding"
              aria-describedby="claim-finding-help"
              rows={2}
              maxLength={1200}
              value={visible.finding}
              readOnly={readOnly}
              disabled={busy}
              onChange={(e) => update("finding", e.target.value)}
              placeholder="Explain the check and your judgement in a few sentences (at least 20 words)…"
            />
            <small id="claim-finding-help">
              {claimFindingWords(visible.finding)} words; minimum 20. {visible.finding.length}/1,200 characters. “Still uncertain” is valid when you explain why.
            </small>
          </section>
          {Object.keys(issues).length > 0 && <section aria-label="Before you submit"><h4>Still needed before submission</h4><ul>{Object.entries(issues).map(([key,message])=><li key={key}>{message}</li>)}</ul></section>}
          <footer>
            <small role="status">
              {busy
                ? "Saving your judgement…"
                : work.status ||
                  (draft
                    ? "Saved check restored"
                    : "Your notes save to your account")}
            </small>
            <button
              className="discovery-submit"
              disabled={busy || !open}
              onClick={submit}
            >
              <Send size={16} />
              Complete the claim check
            </button>
          </footer>
        </>
      )}
    </div>
  );
}
