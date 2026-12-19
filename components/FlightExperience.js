"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Lightbulb,
  Target,
  ChevronDown,
  Star,
  Trophy,
  Sparkles,
} from "lucide-react";
import { pipImage } from "@/lib/pip-expressions.js";
import { gameAudio } from "@/lib/game-audio.js";
import { pipTutorial } from "@/lib/pip-tutorial.js";
import { findPipTarget } from "@/lib/pip-pointer.js";
import { scheduledBaseline } from "@/lib/day-one-policy.js";
import {
  flightObservation,
  flightReaction,
  flightHelp,
  reactionMessage,
  FLIGHT_REACTION_MS,
  KIKO_COOLDOWN_MS,
} from "@/lib/flight-feedback.js";
import RewardOverlay from "./RewardOverlay";

const typing = () =>
  Boolean(
    document.activeElement?.matches(
      'input,textarea,[contenteditable="true"],[role="textbox"]',
    ),
  );

export default function FlightExperience({
  data,
  connected = true,
  ready = true,
}) {
  const [level, setLevel] = useState(0),
    [expanded, setExpanded] = useState(false),
    [hint, setHint] = useState(false);
  const [reaction, setReaction] = useState(null),
    [target, setTarget] = useState(null);
  const previous = useRef(null),
    baseline = useRef(true),
    pending = useRef(null),
    gather = useRef(null),
    finish = useRef(null),
    lastSpeech = useRef(-Infinity);
  const readyRef = useRef(ready);
  readyRef.current = ready;
  const [speech, setSpeech] = useState("");
  const highlight = useRef(null),
    highlightTimer = useRef(null);
  const sequence = useRef(0);
  const scope = flightObservation(data).scope;
  useEffect(() => {
    document.body.dataset.flightExperience = "true";
    function reset() {
      baseline.current = true;
      pending.current = null;
      clearTimeout(gather.current);
      clearTimeout(finish.current);
      setReaction(null);
      setSpeech("");
    }
    function scopeChange(event) {
      setLevel(event.detail?.level || 0);
      setExpanded(false);
      setHint(false);
    }
    function feedback(event) {
      if (
        event.detail?.type !== "retry" ||
        event.detail?.playerId !== data.user._id ||
        !readyRef.current ||
        document.hidden
      )
        return;
      setSpeech(
        `Fresh attempt ready for Level ${event.detail.day}. One energy used. I’m with you—let’s try again.`,
      );
      lastSpeech.current = Date.now();
      clearTimeout(finish.current);
      finish.current = setTimeout(() => {
        setReaction(null);
        setSpeech("");
      }, FLIGHT_REACTION_MS);
    }
    function click(event) {
      const button = event.target.closest?.('button,a,[role="button"]');
      if (
        !event.isTrusted ||
        !button ||
        button.matches(':disabled,[aria-disabled="true"]') ||
        button.closest("[data-no-game-sound]") ||
        !readyRef.current
      )
        return;
      gameAudio.cue(
        button.matches('[aria-pressed],[role="option"],[role="radio"]')
          ? "select"
          : "click",
      );
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
        button.animate?.(
          [
            { filter: "brightness(1)" },
            { filter: "brightness(1.16)" },
            { filter: "brightness(1)" },
          ],
          { duration: 180 },
        );
      }
    }
    let portal = document.body;
    function findTarget() {
      const modal = document.querySelector('[aria-modal="true"]');
      const next = modal ? null : document.querySelector('[data-flight-companion-slot]') || document.body;
      portal = next || document.body;
      setTarget((old) => (old === next ? old : next));
    }
    const observer = new MutationObserver((records) => {
      if (
        !portal.isConnected ||
        records.some((record) =>
          [...record.addedNodes, ...record.removedNodes].some(
            (node) =>
              node.nodeType === 1 &&
              (node.matches('[aria-modal="true"],[data-flight-companion-slot]') ||
                node.querySelector('[aria-modal="true"],[data-flight-companion-slot]')),
          ),
        )
      )
        findTarget();
    });
    observer.observe(document.body, { childList: true, subtree: true });
    findTarget();
    const focus = () => {
      if (typing()) {
        setExpanded(false);
        setSpeech("");
      }
    };
    document.addEventListener("focusin", focus);
    document.addEventListener("click", click);
    document.addEventListener("visibilitychange", reset);
    window.addEventListener("offline", reset);
    window.addEventListener("online", reset);
    window.addEventListener("vow:flight-scene", scopeChange);
    window.addEventListener("vow:flight-feedback", feedback);
    return () => {
      reset();
      delete document.body.dataset.flightExperience;
      clearTimeout(highlightTimer.current);
      highlight.current?.classList.remove("pip-spotlight");
      observer.disconnect();
      document.removeEventListener("focusin", focus);
      document.removeEventListener("click", click);
      document.removeEventListener("visibilitychange", reset);
      window.removeEventListener("offline", reset);
      window.removeEventListener("online", reset);
      window.removeEventListener("vow:flight-scene", scopeChange);
      window.removeEventListener("vow:flight-feedback", feedback);
    };
  }, [scope, data.user._id, ready]);
  useEffect(() => {
    if (!connected || !ready) {
      baseline.current = true;
      pending.current = null;
      clearTimeout(gather.current);
      setReaction(null);
      setSpeech("");
    }
  }, [connected, ready]);
  useEffect(() => {
    const next = flightObservation(data);
    if (!connected || !ready || document.hidden || baseline.current) {
      previous.current = next;
      baseline.current = false;
      return;
    }
    if (
      previous.current &&
      next.scope === previous.current.scope &&
      next.time <= previous.current.time
    )
      return;
    const event = flightReaction(previous.current, next);
    previous.current = next;
    if (!event) return;
    // Optimistic receipts and the following snapshot can split one award.
    const old = pending.current;
    pending.current = old
      ? {
          ...event,
          kind:
            old.life || event.life
              ? "life"
              : old.energy || event.energy
                ? "energy"
                : event.kind,
          life: old.life + event.life,
          energy: old.energy + event.energy,
          xp: old.xp + event.xp,
          trophies: old.trophies + event.trophies,
          levelUp: event.levelUp || old.levelUp,
          league: event.league || old.league,
          levels: [
            ...new Map(
              [...old.levels, ...event.levels].map((row) => [row.day, row]),
            ).values(),
          ],
        }
      : event;
    clearTimeout(gather.current);
    gather.current = setTimeout(() => {
      const current = pending.current;
      pending.current = null;
      if (!current || document.hidden || !readyRef.current) return;
      setReaction({
        ...current,
        id: ++sequence.current,
        showOverlay: !typing(),
      });
      const meaningful =
        current.life ||
        current.energy ||
        current.levels.length ||
        current.levelUp ||
        current.league;
      if (
        meaningful &&
        (current.life || Date.now() - lastSpeech.current > KIKO_COOLDOWN_MS) &&
        !typing()
      ) {
        setSpeech(reactionMessage(current));
        lastSpeech.current = Date.now();
      }
      gameAudio.reaction(
        current.kind === "reward"
          ? "reward"
          : current.kind === "life"
            ? "life"
            : current.kind === "energy"
              ? "energy"
              : current.kind === "demotion"
                ? "demotion"
                : "select",
      );
      clearTimeout(finish.current);
      finish.current = setTimeout(() => {
        setReaction(null);
        setSpeech("");
      }, FLIGHT_REACTION_MS);
    }, 280);
  }, [data, connected, ready]);
  useEffect(() => {
    if (!reaction) return;
    const selector = reaction.life
      ? ".life-counter"
      : reaction.energy
        ? ".energy-counter"
        : ".player-honours";
    const element = document.querySelector(selector);
    element?.classList.add("flight-vital-react");
    return () => element?.classList.remove("flight-vital-react");
  }, [reaction]);
  if (!target || !ready) return null;
  const loss =
    reaction && ["life", "energy", "demotion"].includes(reaction.kind);
  const expression = loss
    ? "concerned"
    : reaction?.kind === "reward"
      ? "celebrating"
      : expanded
        ? "guiding"
        : "welcoming";
  const independent = level <= 1 && scheduledBaseline(data.dayOne?.records?.find(row => row.userId === data.user._id)?.config || data.dayOne?.config);
  const help = independent ? ["Independent baseline", "Choose a genre, acknowledge the question and begin your 90-minute independent research. Submit one shareable conversation URL.", "MC can help with sign-in, access or submission problems. Research answers and coaching wait until your independent baseline is sealed."] : flightHelp[level] || flightHelp[0];
  const tutorial =
    level <= 1 && !independent
      ? pipTutorial(data, { missionOpen: level === 1, now: new Date() })
      : null;
  const showTarget = () => {
    const control = tutorial && findPipTarget(document, tutorial);
    if (!control) return;
    highlight.current?.classList.remove("pip-spotlight");
    highlight.current = control;
    control.classList.add("pip-spotlight");
    control.scrollIntoView({ block: "nearest", behavior: "auto" });
    clearTimeout(highlightTimer.current);
    highlightTimer.current = setTimeout(
      () => control.classList.remove("pip-spotlight"),
      2500,
    );
    setExpanded(false);
  };
  const title =
    reaction?.kind === "demotion"
      ? `Now ${reaction.league.to}`
      : reaction?.reviewed
        ? "Result updated"
        : reaction?.levelUp
          ? `Level ${reaction.levelUp}!`
          : reaction?.league?.direction === "promotion"
            ? `Promoted to ${reaction.league.to}`
            : reaction?.levels.length
              ? "Discovery secured!"
              : "Reward earned!";
  const showAward =
    reaction?.showOverlay &&
    (reaction.kind === "demotion" ||
      (!loss &&
        (reaction.levels.length || reaction.levelUp || reaction.league)));
  const dock = (
    <aside
      className={`flight-companion ${loss ? "is-concerned" : ""} ${reaction?.kind === "reward" ? "is-celebrating" : ""}`}
      aria-label="Kiko, your flight companion"
      data-no-game-sound
    >
      {(expanded || (speech && !typing())) && (
        <section className="flight-kiko-message" aria-label="Kiko guidance">
          <div>
            <strong>
              Kiko <small>{expanded ? help[0] : "Your flight buddy"}</small>
            </strong>
            {expanded && (
              <button
                type="button"
                aria-label="Minimize Kiko guidance"
                onClick={() => setExpanded(false)}
              >
                <ChevronDown size={17} />
              </button>
            )}
          </div>
          <p role="status">
            {speech ||
              (tutorial && !hint ? tutorial.message : help[hint ? 2 : 1])}
          </p>
          {expanded && (
            <nav aria-label="Ask Kiko">
              <button
                type="button"
                aria-pressed={!hint}
                onClick={() => setHint(false)}
              >
                <Target size={14} /> Goal
              </button>
              <button
                type="button"
                aria-pressed={hint}
                onClick={() => setHint(true)}
              >
                <Lightbulb size={14} /> Hint
              </button>
              {tutorial && findPipTarget(document, tutorial) && (
                <button type="button" onClick={showTarget}>
                  Show me
                </button>
              )}
            </nav>
          )}
        </section>
      )}
      <button
        type="button"
        className="flight-kiko-avatar"
        aria-label={expanded ? "Minimize Kiko" : "Ask Kiko for help"}
        aria-expanded={expanded}
        onClick={() => {
          setExpanded(!expanded);
          setSpeech("");
          if (!expanded) gameAudio.cue("arrival", "kiko");
        }}
      >
        <img
          src={pipImage(expression)}
          width="120"
          height="80"
          alt=""
          draggable="false"
        />
        <span>
          Kiko <small>{expanded ? "Here with you" : "Need a hint?"}</small>
        </span>
      </button>
    </aside>
  );
  return (
    <>
      {createPortal(dock, target)}
      {showAward && (
        <RewardOverlay
          key={reaction.id}
          title={title}
          duration={FLIGHT_REACTION_MS}
        >
          <div
            className={`flight-earned-animation ${loss ? "is-demotion" : ""}`}
          >
            <div className="flight-earned-orbit" aria-hidden="true" />
            <img
              src={pipImage(loss ? "concerned" : "celebrating")}
              width="240"
              height="160"
              alt=""
            />
            <span className="flight-earned-caption">
              {reaction.reviewed ? "STAFF REVIEW" : "FLIGHT / DISCOVERY"}
            </span>
            <h2>{title}</h2>
            {reaction.league && reaction.levelUp && (
              <p>
                {reaction.league.direction === "promotion"
                  ? "Promoted to"
                  : "Now"}{" "}
                {reaction.league.to}
              </p>
            )}
            {reaction.levels.map((row) => (
              <div
                className="flight-earned-stars"
                key={row.day}
                aria-label={`Level ${row.day}: ${row.stars} of 3 stars`}
              >
                <small>LEVEL {row.day}</small>
                {[1, 2, 3].map((star) => (
                  <Star
                    key={star}
                    size={32}
                    fill={star <= row.stars ? "currentColor" : "none"}
                    style={{ "--star": star }}
                  />
                ))}
              </div>
            ))}
            <div className="flight-earned-totals">
              {reaction.xp > 0 && (
                <span>
                  <Sparkles size={17} /> +{reaction.xp} XP
                </span>
              )}
              {reaction.trophies > 0 && (
                <span>
                  <Trophy size={17} /> +{reaction.trophies} trophies
                </span>
              )}
            </div>
          </div>
        </RewardOverlay>
      )}
    </>
  );
}
