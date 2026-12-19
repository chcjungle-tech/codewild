"use client";
import { scheduledBaseline } from "@/lib/day-one-policy.js";
import fetch from "@/lib/college-fetch.js";
import PlayerVitals from "./PlayerVitals";
import ResearchGenrePicker from "./ResearchGenrePicker";
import LevelOneJourney from "./LevelOneJourney";
import FlightMissionBriefing from "./FlightMissionBriefing";
import DayOneReviewEvidence from "./DayOneReviewEvidence";
import LevelOneResult from "./LevelOneResult";
import LevelOneControls from "./LevelOneControls";
import SavedReflectionForm from "./SavedReflectionForm";
import useSavedWork from "./useSavedWork";
import { useEffect, useRef, useState } from "react";
import Link from "./WorkspaceLink";
import {
  Clock3,
  Trophy,
  LockKeyhole,
  Mic,
  Search,
  Compass,
  Radio,
  ArrowRight,
  Check,
  Link2,
  Send,
} from "lucide-react";
import {
  Panel as ExistingPanel,
  Badge,
  Form,
  Receipt,
  Empty,
  Modal,
} from "./ui";

function Panel({ children, bare = false, ...props }) {
  if (bare) return <div className="sky-research-content">{children}</div>;
  return (
    <ExistingPanel {...props}>
      <div
        style={{ padding: "18px 22px", display: "grid", gap: 16, minWidth: 0 }}
      >
        {children}
      </div>
    </ExistingPanel>
  );
}
const fmt = (date, zone = "Asia/Kolkata") => {
  if (!date) return "Pending";
  try {
    return new Date(date).toLocaleString("en-IN", {
      timeZone: zone,
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return new Date(date).toISOString();
  }
};
const own = (data) =>
  data.dayOne?.records.find((r) => r.userId === data.user._id);
const send = (act, action, record, values = {}) =>
  act(`day1/${action}`, {
    ...values,
    ...(record ? { version: record.version } : {}),
  });
export function isDayOne(data, now = new Date()) {
  return (
    ["OPEN", "CLOSED"].includes(data.dayOne?.state) &&
    !data.weekOne?.days.some((d) => d.day > 1 && d.state === "OPEN")
  );
}
const textField = (name, label, min = 10) => ({
  name,
  label,
  type: "textarea",
  min,
});

function EvidenceSection({ title, children }) {
  const [visible, setVisible] = useState(false);
  return <section className="day-one-evidence-section"><button type="button" className="btn small" aria-expanded={visible} onClick={() => setVisible(value => !value)}>{visible ? "Hide" : "Show"} {title}</button>{visible && <div>{children}</div>}</section>;
}

export function DayOneCheckIn({ data, act, now }) {
  const r = own(data),
    c = r?.config || data.dayOne?.config;
  if (!c) return null;
  if(data.playSession?.attendanceRequired===false || data.weekOne?.progressionMode==="COMPLETION" || data.weekOneProgram?.flightLaunch?.openedAt)return <Panel title="Begin your flight" kicker="LEVEL 1 / DISCOVERY MISSION"><p className="muted">Play whenever you are ready. Attendance shifts do not interrupt the first part; the research timer starts when you begin the research mission.</p>{r?.clockAt?<Receipt>You have entered the flight.</Receipt>:<button className="btn primary full" data-pip-target="day-check-in" disabled={data.dayOne?.state!=="OPEN"} onClick={()=>send(act,"clock",r)}>Enter Level 1</button>}</Panel>;
  return (
    <Panel
      title="Daily camp check-in"
      kicker="DAY 1 / DISCOVERY MISSION"
      className="punch-panel"
      action={<Clock3 size={19} />}
    >
      <div className="punch-clock">
        {new Date(now).toLocaleTimeString("en-GB", {
          timeZone: c.timeZone,
          hour: "2-digit",
          minute: "2-digit",
        })}
        <span>{c.timeZone}</span>
      </div>
      <p className="muted">
        Clock-in cut-off: {fmt(c.clockCutoff, c.timeZone)}. Your player balance
        is shared across all programme stages.
      </p>
      {r?.clockAt ? (
        <Receipt>
          Clocked in {fmt(r.clockAt, c.timeZone)}. {r.trophies}/20 Day 1
          trophies.
        </Receipt>
      ) : (
        <button
          className="btn primary full"
          data-pip-target="day-check-in"
          disabled={data.dayOne?.state !== "OPEN"}
          onClick={() => send(act, "clock", r)}
        >
          Check in at camp
        </button>
      )}
    </Panel>
  );
}
export function DayOneRewards({ data }) {
  const r = own(data);
  if (!r) return null;
  if (r.levelOne) return <LevelOneResult level={r.levelOne} />;
  const names = {
    clock: "On-time clock-in",
    sod: "Start-of-day plan",
    agenda: "Agenda acknowledged within 30 official minutes",
    acknowledge: "Challenge acknowledgement",
    submission: "Verified on-time AI thread",
    eod: "On-time EOD",
  };
  return (
    <Panel
      title="Day 1 discovery rewards"
      kicker="PERSONAL / SEPARATE FROM YOUR RESEARCH BASELINE"
      action={<Badge tone="amber">{r.trophies}/20 TROPHIES</Badge>}
    >
      <div className="button-row">
        <PlayerVitals player={data.user} />
        <Badge tone={r.badge ? "lime" : ""}>
          FIRST DISCOVERY · {r.badge ? "EARNED" : "PENDING LINK VERIFICATION"}
        </Badge>
        <Badge>
          <LockKeyhole size={12} /> RESEARCH CHAMPION ·{" "}
          {r.champion ? "AWARDED" : "WEEK 1 REVEAL"}
        </Badge>
      </div>
      {r.champion && (
        <div className="journal-entry">
          <h3>Your Research Champion verification prompt</h3>
          <p>{r.champion.prompt}</p>
        </div>
      )}
      <EvidenceSection title="trophy evidence and amendment history">
        {r.ledger.map((l) => (
          <div className="ledger-row" key={l.id}>
            <Trophy size={17} />
            <span>
              <strong>{names[l.rule]}</strong>
              <small>
                {fmt(l.eventTime, r.config.timeZone)} · {l.reason}
              </small>
            </span>
            <b className="lime-text">
              {l.amount > 0 ? "+" : ""}
              {l.amount}
            </b>
          </div>
        ))}
        {!r.ledger.length && (
          <p className="muted">
            Qualifying events appear here as your day progresses.
          </p>
        )}
      </EvidenceSection>
    </Panel>
  );
}
export function DiscoveryMission({
  data,
  act,
  now,
  game = false,
  nextLevel,
  onContinue,
}) {
  const r = own(data),
    c = r?.config || data.dayOne?.config;
  if (!c)
    return (
      <Empty title="Discovery mission is being prepared">
        Centre Command can configure and release Day 1 from the existing
        Expedition Setup page.
      </Empty>
    );
  if (!r) return <DayOneCheckIn data={data} act={act} now={now} />;
  // The scheduled independent baseline uses the task-only interface; flight
  // star coaching and guided checkpoints retain their completion policy.
  if (scheduledBaseline(c)) game = false;
  if (r.levelOne?.result?.completed && !r.genreId)
    return <LevelOneResult level={r.levelOne} />;
  const g = c.genres.find((g) => g.id === r.genreId),
    s = r.submissions.at(-1);
  const remaining = r.startedAt
    ? Math.max(0, new Date(r.deadline) - new Date(now))
    : (c.durationMinutes||30) * 60000;
  const timer = `${String(Math.floor(remaining / 60000)).padStart(2, "0")}:${String(Math.floor(remaining / 1000) % 60).padStart(2, "0")}`;
  if (game)
    return (
      <LevelOneJourneyGate
        record={r}
        act={act}
        now={now}
        open={data.dayOne?.state === "OPEN"}
        nextLevel={nextLevel}
        onContinue={onContinue}
      >
        {(onClaimCheck) => (
          <fieldset
            disabled={data.dayOne?.state !== "OPEN"}
            className="flight-discovery-fieldset"
          >
            {!g ? (
              data.dayOne?.state === "OPEN" ? (
                c.selectionMode === "research-2026-11-12" ? <ResearchGenrePicker
                  act={act}
                  recordId={r._id}
                  interactive={c.questionSelection === "PLAYER_CHOICE"}
                  game
                /> : <div className="discovery-mission-hub" data-pip-target="genres"><h3>Choose your research world</h3><div className="button-row">{c.genres.map(genre => <button className="btn" key={genre.id} onClick={() => send(act, "genre", r, { genreId: genre.id })}>{genre.name}</button>)}</div></div>
              ) : (
                <p className="flight-closed-notice">
                  This mission is closed. Your saved work remains in your
                  profile.
                </p>
              )
            ) : (
              <FlightResearchMission
                onClaimCheck={onClaimCheck}
                record={r}
                config={c}
                question={g}
                act={act}
                timer={timer}
                remaining={remaining}
                now={now}
                nextLevel={nextLevel}
                onContinue={onContinue}
                open={data.dayOne?.state === "OPEN"}
              />
            )}
          </fieldset>
        )}
      </LevelOneJourneyGate>
    );
  return (
    <fieldset
      disabled={data.dayOne?.state !== "OPEN"}
      style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}
    >
      <Panel
        bare={game && !g}
        title={game ? "Your discovery mission" : "Individual discovery mission"}
        kicker={
          game
            ? "LEVEL 1 / RESEARCH CHECKPOINT"
            : `DAY 1 / EXTERNAL AI / ${c.durationMinutes||30} MINUTES`
        }
        action={
          <Badge tone="cyan">
            <Clock3 size={14} />
            {timer}
          </Badge>
        }
      >
        {!game && (
          <p className="muted">
            {c.questionSelection === "PLAYER_CHOICE"
              ? "Choose a genre, select and lock one of its three questions, then acknowledge it and begin your research."
              : "Choose a genre, acknowledge the question, then begin your research."}{" "}
            Your timer persists after refresh and re-login.
          </p>
        )}
        {c.selectionMode === "research-2026-11-12" &&
          !r.researchAssignment &&
          data.dayOne?.state === "OPEN" && (
            <ResearchGenrePicker
              act={act}
              recordId={r._id}
              interactive={c.questionSelection === "PLAYER_CHOICE"}
              game={game}
            />
          )}
        {c.selectionMode !== "research-2026-11-12" && !r.acknowledgedAt && (
          <section aria-label="Choose your research genre"><h3>Choose one research genre</h3><p>Genres may be shared with other learners. Your selected question is locked when you acknowledge the challenge.</p><div className="button-row">{c.genres.map(genre => <button key={genre.id} type="button" className={`btn ${r.genreId===genre.id?"primary":""}`} aria-pressed={r.genreId===genre.id} onClick={() => send(act,"genre",r,{genreId:genre.id})}>{genre.name}</button>)}</div></section>
        )}
        {g && (
          <>
            <div className="journal-entry">
              <Badge>QUESTION V{g.version}</Badge>
              {c.questionSelection === "PLAYER_CHOICE" &&
                r.researchAssignment && (
                  <Receipt>
                    Question locked{" "}
                    {fmt(r.researchAssignment.assignedAt, c.timeZone)}
                  </Receipt>
                )}
              <h3>{g.name}</h3>
              <p>{g.question}</p>
            </div>
            {!r.acknowledgedAt ? (
              <>
                <p className="muted">
                  Available {fmt(r.availableAt, c.timeZone)}. Acknowledge within
                  30 working minutes for +5 trophies, or within 60 for +2.
                </p>
                <button
                  className="btn primary"
                  onClick={() => send(act, "acknowledge", r)}
                >
                  Acknowledge challenge
                </button>
              </>
            ) : (
              <Receipt>
                Acknowledged {fmt(r.acknowledgedAt, c.timeZone)}
              </Receipt>
            )}
          </>
        )}
        {r.acknowledgedAt && !r.startedAt && (
          <>
            <p className="muted">
              Find today's agenda in{" "}
              <Link href="/gamer/week-one-announcements">
                Meeting Announcements
              </Link>
              . Acknowledge within 30 minutes of the official start for 4
              trophies.
            </p>
            <button
              className="btn primary"
              onClick={() => send(act, "start", r)}
            >
              Begin {c.durationMinutes||30}-minute {scheduledBaseline(c) ? "baseline" : "level"}
            </button>
          </>
        )}
        {r.startedAt && (
          <>
            <Receipt>
              Research began {fmt(r.startedAt, c.timeZone)}.{" "}
              {remaining > 0
                ? `${timer} remaining.`
                : scheduledBaseline(c) ? "The baseline timer has ended. Saved evidence is retained; contact CC for an authorised extension."
                : "The level timer has ended; late work can still earn First Discovery after verification."}
            </Receipt>
            <p className="muted">
              Use an external AI tool and submit one shareable
              conversation-thread URL. Centre Command checks access and enters
              ratings manually.
            </p>
            {scheduledBaseline(c) && <p>Work independently on your assigned question. MC can help with access or submission problems; answers and coaching wait until the baseline is sealed.</p>}
            {r.questSeal && <p role="status">Your independent baseline is sealed for Question Quest. Its submitted evidence is retained and cannot be revised.</p>}
            <ResearchThreadForm
              key={s?.id || r._id}
              record={r}
              act={act}
              open={!r.questSeal && data.dayOne?.state === "OPEN" && (!scheduledBaseline(c) || remaining > 0)}
            />
          </>
        )}
        {s && (
          <>
            <p>
              <Badge
                tone={r.verification?.status === "VERIFIED" ? "lime" : "amber"}
              >
                {r.verification?.status}
              </Badge>{" "}
              <a
                className="text-link"
                href={s.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                View submitted AI thread
              </a>
            </p>
            {r.verification?.reason && (
              <p className="muted">{r.verification.reason}</p>
            )}
            <EvidenceSection title="submission revision history">
              {[...r.submissions].reverse().map((s) => (
                <div className="history-entry" key={s.id}>
                  <a href={s.url} target="_blank" rel="noopener noreferrer">
                    {s.url}
                  </a>
                  <p>{s.reason}</p>
                  <small>{fmt(s.at, c.timeZone)}</small>
                </div>
              ))}
            </EvidenceSection>
          </>
        )}
      </Panel>
      {!game && <DayOneRewards data={data} />}
      <p className="muted">
        <LockKeyhole size={13} /> Your research baseline and ranking remain
        private. Trophies never change your research score.
      </p>
    </fieldset>
  );
}
function LevelOneJourneyGate({ children, record, ...props }) {
  return record.levelOne ? (
    <LevelOneJourney record={record} {...props}>
      {children}
    </LevelOneJourney>
  ) : (
    children(undefined)
  );
}
function FlightResearchMission({
  onClaimCheck,
  record: r,
  config: c,
  question: g,
  act,
  timer,
  remaining,
  now,
  nextLevel,
  onContinue,
  open,
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const submission = r.submissions.at(-1);
  const run = async (action) => {
    setBusy(true);
    setError("");
    try {
      if (
        !(await send(
          act,
          action,
          r,
          action === "review-link"
            ? { revisionId: r.submissions.at(-1)?.id }
            : {},
        ))
      )
        setError("Your action was not confirmed. Please try again.");
    } catch (e) {
      setError(e.message || "Could not save your mission. Please try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <FlightMissionBriefing
      onClaimCheck={onClaimCheck}
      record={r}
      question={g}
      timer={timer}
      remaining={remaining}
      now={now}
      nextLevel={nextLevel}
      onContinue={onContinue}
      busy={busy}
      error={error}
      onAction={run}
      formatDate={(at) => fmt(at, c.timeZone)}
    >
      {r.startedAt && (
        <ResearchThreadForm
          key={submission?.id || r._id}
          record={r}
          act={act}
          open={open}
          game
        />
      )}
    </FlightMissionBriefing>
  );
}
function ResearchThreadForm({ record, act, open, game = false }) {
  const submission = record.submissions.at(-1);
  const initial = record.draft?.url ?? submission?.url ?? "";
  const [url, setUrl] = useState(initial),
    [reason, setReason] = useState("");
  const automatic =
    record.config.selectionMode === "research-2026-11-12" ||
    Boolean(record.levelOne);
  const [status, setStatus] = useState(record.draft ? "Draft restored" : "");
  const [submitting, setSubmitting] = useState(false);
  const work = useSavedWork({
    value: { url },
    initialValue: { url: initial },
    initialVersion: record.draft?.revision || 0,
    enabled: open && !submitting,
    ownerId: record.userId,
    endpoint: "/api/day1/draft",
  });
  return (
    <form
      className={`field-form ${game ? "mission-transmission-form" : ""}`}
      aria-busy={submitting}
      onSubmit={async (event) => {
        event.preventDefault();
        if (submitting) return;
        try {
          const pending = work.flush();
          setSubmitting(true);
          await pending;
          const confirmed = await send(act, "submit", record, {
            url,
            ...(submission ? { reason } : {}),
          });
          if (!confirmed)
            throw new Error(
              "Transmission was not confirmed. Your link is still here; please try again.",
            );
        } catch (error) {
          setStatus(error.message);
        } finally {
          setSubmitting(false);
        }
      }}
    >
      {game && (
        <div className="mission-transmission-heading">
          <Radio size={15} /> TRANSMISSION BAY
        </div>
      )}
      <label>
        {game ? (
          <span className="mission-link-label">
            <Link2 size={14} /> Shared AI conversation
          </span>
        ) : (
          "External AI conversation-thread URL"
        )}
        <input
          type="url"
          data-pip-target="chat"
          required
          minLength={10}
          maxLength={2000}
          value={url}
          disabled={submitting || !open}
          placeholder={game ? "Paste your shared chat link" : undefined}
          onChange={(event) => {
            setStatus("");
            setUrl(event.target.value);
          }}
        />
      </label>
      {automatic && (
        <small>
          Use a public ChatGPT Share link for the full conversation. Kiko reads
          it automatically; no transcript is needed.
        </small>
      )}
      {submission && (
        <label>
          Reason for revising the link
          <textarea
            required
            minLength={10}
            maxLength={2000}
            value={reason}
            disabled={submitting || !open}
            onChange={(event) => setReason(event.target.value)}
          />
        </label>
      )}
      <small role="status">
        {status.startsWith("Draft")
          ? work.status || status
          : status || work.status}
      </small>
      <button
        className="btn primary"
        data-pip-target="transmit"
        disabled={submitting || !open}
        type="submit"
      >
        {submitting
          ? automatic
            ? "Checking your discovery…"
            : game
              ? "Transmitting…"
              : "Saving…"
          : submission
            ? "Save revised AI thread"
            : game
              ? "Transmit research chat"
              : "Submit AI thread"}
        {game && <Send size={16} />}
      </button>
    </form>
  );
}
function DayOneReflection({ data, act }) {
  const r = own(data),
    [transcript, setTranscript] = useState(""),
    [voice, setVoice] = useState(false),
    [listening, setListening] = useState(false),
    [error, setError] = useState("");
  const recognition = useRef(null),
    root = useRef(null);
  useEffect(() => () => recognition.current?.abort(), []);
  function dictate() {
    if (listening) {
      recognition.current?.stop();
      return;
    }
    const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Speech) {
      setError(
        "Voice dictation is unavailable in this browser. Please type your reflection.",
      );
      return;
    }
    const speech = new Speech();
    recognition.current = speech;
    speech.lang = "en-IN";
    speech.continuous = true;
    setTranscript(
      root.current?.querySelector('textarea[name="text"]')?.value || "",
    );
    speech.onresult = (e) => {
      let words = "";
      for (let i = e.resultIndex; i < e.results.length; i++)
        if (e.results[i].isFinal) words += e.results[i][0].transcript + " ";
      setTranscript((t) => `${t} ${words}`.trim());
      setVoice(true);
    };
    speech.onend = () => setListening(false);
    speech.onerror = (e) => {
      setError(`Voice dictation: ${e.error}. You can type instead.`);
      setListening(false);
    };
    setListening(true);
    setError("");
    try {
      speech.start();
    } catch {
      setListening(false);
      setError("Dictation could not start. Please use text.");
    }
  }
  return (
    <Panel
      title="Day 1 EOD reflection"
      kicker="TEXT OR REVIEWED VOICE TRANSCRIPT"
    >
      {r.eod ? (
        <>
          <Receipt>
            Saved {fmt(r.eod.at, r.config.timeZone)} · {r.eod.mode}
          </Receipt>
          <p>{r.eod.text}</p>
        </>
      ) : (
        <div ref={root}>
          <p className="muted">
            What did you explore today? What surprised you? What did you verify?
            What would you investigate differently next time?
          </p>
          <button className="btn small" onClick={dictate}>
            <Mic size={14} />
            {listening ? "Stop dictation" : "Dictate reflection"}
          </button>
          {error && (
            <p role="alert" className="danger-text">
              {error}
            </p>
          )}
          {listening && (
            <p role="status">
              Listening. Stop dictation, review the transcript, then save.
            </p>
          )}
          <SavedReflectionForm
            ownerId={data.user._id}
            draft={r.reflectionDrafts?.eod}
            kind="eod"
            externalText={transcript}
            mode={voice ? "VOICE" : "TEXT"}
            fields={[textField("text", "Day 1 reflection")]}
            submit="Save Day 1 EOD"
            onSubmit={(v) =>
              listening
                ? false
                : send(act, "eod", r, { ...v, mode: voice ? "VOICE" : "TEXT" })
            }
          />
        </div>
      )}
    </Panel>
  );
}
export function DayOneDaily({ data, act, now }) {
  const r = own(data);
  if (!r) return <DayOneCheckIn data={data} act={act} now={now} />;
  return (
    <fieldset
      disabled={data.dayOne?.state !== "OPEN"}
      style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}
    >
      <Panel title="Meeting Announcements" kicker="DAY 1 AGENDA">
        {data.dayOne.agenda ? (
          <>
            {!r.agendaViewedAt ? (
              <button
                className="btn"
                onClick={() => send(act, "agenda-view", r)}
              >
                Open today's agenda
              </button>
            ) : (
              <>
                <p style={{ whiteSpace: "pre-wrap" }}>
                  {data.dayOne.agenda.text}
                </p>
                {r.agendaAcknowledgedAt ? (
                  <Receipt>
                    Agenda acknowledged{" "}
                    {fmt(r.agendaAcknowledgedAt, r.config.timeZone)}
                  </Receipt>
                ) : (
                  <button
                    className="btn primary"
                    onClick={() => send(act, "agenda-ack", r)}
                  >
                    I have read today's agenda
                  </button>
                )}
              </>
            )}
          </>
        ) : (
          <p className="muted">Today's agenda has not been published yet.</p>
        )}
      </Panel>
      <div className="two-columns">
        <Panel title="Day 1 start-of-day plan" kicker="YOUR RESEARCH PLAN">
          {r.sod ? (
            <>
              <Receipt>Saved {fmt(r.sod.at, r.config.timeZone)}</Receipt>
              <p>{r.sod.text}</p>
            </>
          ) : (
            <SavedReflectionForm
              key={`${data.user._id}:${r._id}:sod`}
              ownerId={data.user._id}
              draft={r.reflectionDrafts?.sod}
              kind="sod"
              fields={[textField("text", "What will you focus on today?")]}
              submit="Save Day 1 SOD"
              onSubmit={(v) => send(act, "sod", r, v)}
            />
          )}
        </Panel>
        <DayOneReflection data={data} act={act} />
      </div>
      <Panel title="Class by MC" kicker="CLASSROOM PLACEHOLDER">
        <p className="muted">
          Your Mission Commander delivers the class outside VOW. This
          placeholder does not host lesson content.
        </p>
        {r.classAt ? (
          <Receipt>
            Attendance recorded {fmt(r.classAt, r.config.timeZone)}
          </Receipt>
        ) : (
          <button className="btn" onClick={() => send(act, "class", r)}>
            Record class attendance
          </button>
        )}
      </Panel>
      <Panel
        title="Workplace communication"
        kicker="PROVISIONAL MARKER / MC REVIEW"
      >
        <Form
          fields={[textField("text", "Useful response and its context", 20)]}
          submit="Record workplace response"
          onSubmit={(v) => send(act, "response", r, v)}
        />
        {r.responses.map((x, i) => (
          <div className="history-entry" key={i}>
            <p>{x.text}</p>
            <small>{fmt(x.at, r.config.timeZone)}</small>
          </div>
        ))}
      </Panel>
      <DayOneRewards data={data} />
    </fieldset>
  );
}

export { default as DayOneGameSetup } from "./DayOneSetup";

function DayOneReview({ person, record: r, data, act }) {
  const cc = data.user.role === "CENTRE_COMMAND",
    s = r.submissions.at(-1);
  const review = (action, v) =>
    send(act, action, r, { ...v, userId: r.userId });
  const ratings = (cc ? r.config.rubric || [] : []).flatMap((c, i) => [
    {
      name: `ai${i}`,
      label: `External AI: ${c.name} (0–4, max ${c.max} marks)`,
      type: "number",
      min: 0,
      max: 4,
    },
    {
      name: `human${i}`,
      label: `Human: ${c.name} (0–4, max ${c.max} marks)`,
      type: "number",
      min: 0,
      max: 4,
    },
  ]);
  return (
    <Panel
      title={`${person.name} · Day 1 review`}
      kicker={
        cc
          ? "PRIVATE EVIDENCE / 50-50 BASELINE"
          : "OPERATIONAL MARKERS / AUTHORISED REVIEW"
      }
    >
      <div className="button-row">
        <Badge>{r.trophies}/20 TROPHIES</Badge>
        <Badge tone={r.badge ? "lime" : "amber"}>
          {r.verification?.status || "NO SUBMISSION"}
        </Badge>
        <PlayerVitals player={person} />
      </div>
      <DayOneReviewEvidence
        record={r}
        canVerify={cc}
        formatDate={(at) => fmt(at, r.config.timeZone)}
      />
      <LevelOneControls data={data} act={act} initialUserId={person._id} />
      {s && !s.evidence && !scheduledBaseline(r.config) && (
        <Form
          fields={[]}
          submit="Read shared chat and score automatically"
          onSubmit={() => review("review-link", { revisionId: s.id })}
        />
      )}
      {cc && s && (
        <Form
          key={`verify-${r.version}`}
          fields={[
            {
              name: "status",
              label: "Link access",
              options: [
                { value: "VERIFIED", label: "Accessible / verified" },
                {
                  value: "INACCESSIBLE",
                  label: "Inaccessible / correction needed",
                },
              ],
            },
            textField("reason", "Verification note"),
          ]}
          initial={{ status: r.verification?.status }}
          submit="Save link verification"
          onSubmit={(v) => review("verify", { ...v, revisionId: s.id })}
        />
      )}
      <p className="muted">
        Genre:{" "}
        {r.config.genres.find((g) => g.id === r.genreId)?.name ||
          (r.researchSelection
            ? `${r.researchSelection.genreName} · question not confirmed`
            : "Pending")}
        . SOD: {fmt(r.sod?.at, r.config.timeZone)}. EOD:{" "}
        {fmt(r.eod?.at, r.config.timeZone)}.
      </p>
      <EvidenceSection title="SOD, EOD and workplace evidence">
        <p>{r.sod?.text || "No SOD"}</p>
        <p>{r.eod?.text || "No EOD"}</p>
        {r.responses.map((x, i) => (
          <p key={i}>
            {x.text} · {fmt(x.at, r.config.timeZone)}
          </p>
        ))}
      </EvidenceSection>
      <Form
        key={`markers-${r.version}`}
        fields={[
          {
            name: "marker",
            label: "Behaviour marker",
            options: [
              { value: "sod", label: "Timely SOD" },
              { value: "eod", label: "Timely EOD" },
              { value: "acknowledged", label: "Challenge acknowledgement" },
              { value: "usefulResponse", label: "Useful workplace response" },
            ],
          },
          {
            name: "value",
            label: "Authorised decision",
            options: [
              { value: "true", label: "Observed / met" },
              { value: "false", label: "Not observed / not met" },
            ],
          },
          textField("reason", "Reason and supporting evidence"),
        ]}
        submit="Save marker review"
        onSubmit={(v) => review("markers", { ...v, value: v.value === "true" })}
      />
      {r.startedAt && (cc || !scheduledBaseline(r.config)) && (
        <Form
          fields={[
            {
              name: "deadline",
              label:
                "Authorised extension deadline (ISO with time-zone offset)",
            },
            textField("reason", "Extension evidence and reason"),
          ]}
          submit="Extend the Day 1 research window"
          onSubmit={(values) => review("extend", values)}
        />
      )}
      {cc && s && (
        <>
          {r.verification?.status === "VERIFIED" && (
            <>
              <EvidenceSection title="external-AI marking instructions">
                <p>{r.config.markingInstructions}</p>
              </EvidenceSection>
              <Form
                key={`assessment-${r.version}`}
                fields={[
                  ...ratings,
                  textField("notes", "Assessment evidence and rationale"),
                ]}
                initial={{
                  ...Object.fromEntries(
                    r.config.rubric.flatMap((c, i) => [
                      [`ai${i}`, r.assessment?.ai[i] ?? ""],
                      [`human${i}`, r.assessment?.human[i] ?? ""],
                    ]),
                  ),
                  notes: r.assessment?.notes,
                }}
                submit="Save private baseline ratings"
                onSubmit={(v) =>
                  review("assessment", {
                    ai: r.config.rubric.map((_, i) => v[`ai${i}`]),
                    human: r.config.rubric.map((_, i) => v[`human${i}`]),
                    notes: v.notes,
                  })
                }
              />
            </>
          )}
          {r.assessment && (
            <>
              <Receipt>
                Private baseline {r.assessment.total.toFixed(2)}/
                {r.assessment.max}. Other eight criteria Not Assessed.
              </Receipt>
              {r.assessment.approvedAt ? (
                <Badge tone="lime">BASELINE APPROVED</Badge>
              ) : (
                <button
                  className="btn primary"
                  onClick={() => review("approve", {})}
                >
                  Approve private baseline
                </button>
              )}
            </>
          )}
        </>
      )}
      <EvidenceSection title="submission revisions and reward audit">
        {r.submissions.map((s) => (
          <div className="history-entry" key={s.id}>
            <a href={s.url} target="_blank" rel="noopener noreferrer">
              {s.url}
            </a>
            <p>
              {fmt(s.at, r.config.timeZone)} · {s.reason}
            </p>
          </div>
        ))}
        {r.ledger.map((l) => (
          <div className="ledger-row" key={l.id}>
            <span>
              {l.rule} · {l.reason}
            </span>
            <b>
              {l.amount > 0 ? "+" : ""}
              {l.amount}
            </b>
          </div>
        ))}
      </EvidenceSection>
    </Panel>
  );
}
function DayOneDecisionAudit({ d }) {
  const [open, setOpen] = useState(false);
  const [events, setEvents] = useState(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    let disposed = false;
    setEvents(null);
    setError("");
    const deadline = setTimeout(() => controller.abort(), 20000);
    (async () => {
      try {
        const response = await fetch("/api/day1/state", { cache: "no-store", signal: controller.signal });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Unable to load the decision audit.");
        if (!controller.signal.aborted) setEvents(result.events || []);
      } catch (error) {
        if (disposed) return;
        if (!controller.signal.aborted) setError(error.message);
        else setError("Loading took too long. Please try again.");
      } finally {
        clearTimeout(deadline);
      }
    })();
    return () => { disposed = true; clearTimeout(deadline); controller.abort(); };
  }, [open, retry, d.cohortId]);
  return <Panel title="Day 1 decision audit" kicker="ORIGINAL EVENTS / OLD & NEW VALUES / ACTOR & REASON">
    <section>
      <button type="button" className="btn" aria-expanded={open} onClick={() => setOpen(value => !value)}>{open ? "Hide" : "View"} full decision audit</button>
      {open && <>
        {error ? <p role="alert">{error} <button onClick={() => setRetry(value => value + 1)}>Retry</button></p> : events === null ? <p role="status">Loading decision audit…</p> : <>
          {!events.length && <p className="muted">No decisions recorded yet.</p>}
          {events.slice(0, 40).map(e => <EvidenceSection key={e._id} title={`${e.kind} · ${d.roster.find(p => p._id === e.userId)?.name || "Cohort"} · ${fmt(e.createdAt, d.config.timeZone)}`}>
            <p className="muted">Actor {e.actorId} · Event {e._id}</p>
            <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", maxHeight: 280, overflow: "auto" }}>{JSON.stringify(e.details, null, 2)}</pre>
          </EvidenceSection>)}
        </>}
      </>}
    </section>
  </Panel>;
}
export function DayOneCohort({ data, act, now }) {
  const d = data.dayOne,
    [selected, setSelected] = useState(""),
    [search, setSearch] = useState(""),
    [filter, setFilter] = useState("all");
  if (!d?.config) return null;
  const cc = data.user.role === "CENTRE_COMMAND",
    people = d.roster
      .filter((p) => p.name.toLowerCase().includes(search.toLowerCase()))
      .map((p) => ({ ...p, r: d.records.find((r) => r.userId === p._id) }))
      .filter(
        (p) =>
          filter === "all" ||
          (filter === "missing" && !p.r?.submissions.length) ||
          (filter === "eod" && !p.r?.eod) ||
          (filter === "review" &&
            p.r?.submissions.length &&
            (!cc || !p.r.assessment?.approvedAt)),
      );
  const person = d.roster.find((p) => p._id === selected),
    record = d.records.find((r) => r.userId === selected),
    champion = d.champion;
  const ranks = [...d.records]
    .filter((r) => r.assessment?.approvedAt)
    .sort((a, b) => b.assessment.total - a.assessment.total);
  return (
    <Panel
      title="Day 1 discovery overview"
      kicker={
        cc
          ? "CENTRE COMMAND / PRIVATE BASELINE & RESULTS"
          : "MISSION COMMANDER / COHORT OPERATIONS"
      }
      action={<Badge>{d.roster.length} GAMERS</Badge>}
    >
      <LevelOneControls data={data} act={act} />
      <section aria-label="Day 1 submissions, markers and reviews">
        <h3>Day 1 submissions, markers and reviews</h3>
        <div className="filter-row">
          <label>
            <Search size={14} /> Gamer name
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search cohort"
            />
          </label>
          <label>
            Status
            <select value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="all">All Gamers</option>
              <option value="missing">Missing submission</option>
              <option value="eod">Missing EOD</option>
              <option value="review">Review submissions</option>
            </select>
          </label>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Gamer</th>
                <th>Clock-in</th>
                <th>SOD</th>
                <th>Genre</th>
                <th>Submission</th>
                <th>EOD</th>
                <th>Trophies</th>
                {cc && <th>Private baseline</th>}
                <th>Review</th>
              </tr>
            </thead>
            <tbody>
              {people.map((p) => (
                <tr key={p._id}>
                  <td>{p.name}</td>
                  <td>{p.r?.clockAt ? "Yes" : "Pending"}</td>
                  <td>{p.r?.markers.sod ? "Met" : "Review"}</td>
                  <td>
                    {p.r?.config.genres.find((g) => g.id === p.r.genreId)
                      ?.name ||
                      (p.r?.researchSelection
                        ? `${p.r.researchSelection.genreName} · question not confirmed`
                        : "Pending")}
                  </td>
                  <td>{p.r?.verification?.status || "Not submitted"}</td>
                  <td>{p.r?.eod ? "Saved" : "Pending"}</td>
                  <td>{p.r?.trophies || 0}/20</td>
                  {cc && (
                    <td>
                      {p.r?.assessment
                        ? `${p.r.assessment.total.toFixed(2)}/${p.r.assessment.max}`
                        : "Not assessed"}
                    </td>
                  )}
                  <td>
                    <button
                      type="button"
                      className="btn small"
                      onClick={() => setSelected(p._id)}
                      aria-label={`Review ${p.name}'s Day 1 submission`}
                      aria-haspopup="dialog"
                      disabled={!p.r}
                    >
                      Review
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {person && record && (
          <Modal
            title={`${person.name} · Day 1 review`}
            kicker={
              cc
                ? "CENTRE COMMAND / SUBMISSION REVIEW"
                : "MISSION COMMANDER / OPERATIONAL REVIEW"
            }
            close={() => setSelected("")}
            wide
            portal
          >
            <DayOneReview
              key={record._id}
              person={person}
              record={record}
              data={data}
              act={act}
            />
          </Modal>
        )}
        {cc && (
          <>
            <Panel title="Approved baseline ranking" kicker="PRIVATE / CC ONLY">
              {ranks.map((r) => (
                <div className="ledger-row" key={r.userId}>
                  <b>
                    #
                    {ranks.findIndex(
                      (x) =>
                        Math.abs(x.assessment.total - r.assessment.total) <
                        1e-9,
                    ) + 1}
                  </b>
                  <span>{d.roster.find((p) => p._id === r.userId)?.name}</span>
                  <strong>
                    {r.assessment.total.toFixed(2)}/{r.assessment.max}
                  </strong>
                </div>
              ))}
              {!ranks.length && (
                <p className="muted">No approved baselines yet.</p>
              )}
            </Panel>
            <Panel
              title="Research Champion"
              kicker="PRIVATE DECISION / WEEK 1 RELEASE"
            >
              <p className="muted">
                {d.candidates.length > 1
                  ? "Top baselines are tied. Document the Centre Command selection; no automatic tie-break applies."
                  : "Select only after Day 1 closes and all submitted links have been reviewed."}
              </p>
              {champion?.releasedAt ? (
                <Receipt>
                  Badge and advanced verification prompt released together{" "}
                  {fmt(champion.releasedAt, d.config.timeZone)}.
                </Receipt>
              ) : (
                <>
                  <Form
                    fields={[
                      {
                        name: "userId",
                        label: "Highest approved baseline candidate",
                        options: [
                          { value: "", label: "Choose a candidate" },
                          ...d.roster
                            .filter((p) => d.candidates.includes(p._id))
                            .map((p) => ({ value: p._id, label: p.name })),
                        ],
                      },
                      textField(
                        "reason",
                        "Documented Champion selection reason",
                      ),
                    ]}
                    initial={{
                      userId: champion?.userId,
                      reason: champion?.reason,
                    }}
                    submit="Save private Champion decision"
                    onSubmit={(v) => act("day1/select-champion", v)}
                  />
                  {champion && (
                    <>
                      <p className="muted">
                        Earliest reveal:{" "}
                        {fmt(champion.revealAfter, d.config.timeZone)}.
                      </p>
                      {new Date(now) >= new Date(champion.revealAfter) ? (
                        <Form
                          fields={[
                            textField(
                              "reason",
                              "Confirm Week 1 winner announcement",
                            ),
                          ]}
                          submit="Release Champion badge and prompt together"
                          onSubmit={(v) => act("day1/reveal-champion", v)}
                        />
                      ) : (
                        <Badge>
                          <LockKeyhole size={12} /> LOCKED UNTIL WEEK 1 CLOSE
                        </Badge>
                      )}
                    </>
                  )}
                </>
              )}
            </Panel>
          </>
        )}
        <DayOneDecisionAudit d={d} />
      </section>
    </Panel>
  );
}
