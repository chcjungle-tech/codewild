"use client";
import { useEffect, useRef, useState } from "react";
import { MonitorUp, Square, Users } from "lucide-react";
import FoundationPanel from "./FoundationPanel";
import CrewStatus from "./CrewStatus";
import CrewTeamBuild from "./CrewTeamBuild";
import { monitorApi } from "./monitor-api.js";

export default function PlayerMonitorAgent({ user, screen }) {
  const [pulse, setPulse] = useState(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [crew, setCrew] = useState(false),
    [sharing, setSharing] = useState(false);
  const [build, setBuild] = useState(false);
  const current = useRef({}),
    lastActivity = useRef(Date.now()),
    media = useRef(null),
    disposed = useRef(false),
    screenRef = useRef(screen),
    capturePending = useRef(false),
    stopping = useRef(false);
  screenRef.current = screen;
  async function stop() {
    const captured = media.current;
    media.current = null;
    setSharing(false);
    if (captured?.sessionId) setPulse((current) =>
      current?.session?.id === captured.sessionId ? { ...current, session: null } : current,
    );
    captured?.stream?.getTracks().forEach((t) => t.stop());
    captured?.room?.disconnect();
    if (captured?.sessionId && !stopping.current) {
      stopping.current = true;
      try {
        await monitorApi({ action: "stop", sessionId: captured.sessionId });
      } catch (e) {
        if (!disposed.current) setError(e.message);
      } finally {
        stopping.current = false;
      }
    }
  }
  useEffect(() => {
    disposed.current = false;
    let gone = false,
      timer;
    const activity = () => {
      lastActivity.current = Date.now();
    };
    const task = (e) => {
      current.current.workId = e.detail?.workId;
      current.current.level = e.detail?.level;
    };
    const help = (e) => {
      current.current.help = e.detail;
    };
    const openBuild = () => {
      setCrew(false);
      setBuild(true);
    };
    const openCrew = () => { setBuild(false); setCrew(true); };
    for (const type of ["pointerdown", "keydown", "touchstart"])
      window.addEventListener(type, activity, { passive: true });
    window.addEventListener("vow-monitor-task", task);
    window.addEventListener("vow-monitor-help", help);
    window.addEventListener("vow-monitor-open-build", openBuild);
    window.addEventListener("vow-monitor-open-crew", openCrew);
    async function tick() {
      const activeMedia = media.current;
      try {
        const result = await monitorApi({
          action: "pulse",
          ...current.current,
          visible: !document.hidden,
          active: !document.hidden && Date.now() - lastActivity.current < 30000,
          page: screenRef.current === "ide" ? "CODE_LAB" : "MAP",
        });
        if (!gone) {
          setPulse(result);
          if (
            activeMedia &&
            media.current === activeMedia &&
            result.session?.id !== activeMedia.sessionId
          )
            await stop();
        }
      } catch (e) {
        if (!gone && media.current) {
          setError(e.message);
          await stop();
        }
      }
      if (!gone) timer = setTimeout(tick, 10000);
    }
    tick();
    return () => {
      gone = true;
      disposed.current = true;
      clearTimeout(timer);
      for (const type of ["pointerdown", "keydown", "touchstart"])
        window.removeEventListener(type, activity);
      window.removeEventListener("vow-monitor-task", task);
      window.removeEventListener("vow-monitor-help", help);
      window.removeEventListener("vow-monitor-open-build", openBuild);
      window.removeEventListener("vow-monitor-open-crew", openCrew);
      stop();
    };
  }, [user._id, user.teamId]);
  async function share() {
    if (busy || sharing || media.current || capturePending.current) return;
    if (pulse?.session?.state !== "REQUESTED") return;
    if (pulse?.configuration.live === false) {
      setError(
        "Live gameplay is not configured on this deployment. Your CC can set it up; your game is unaffected.",
      );
      return;
    }
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setError(
        "This browser cannot share a screen. Use a desktop browser; you can keep playing here.",
      );
      return;
    }
    // Capture starts directly in this click, before any network await.
    capturePending.current = true;
    const sessionId = pulse.session.id;
    setBusy(true);
    setError("");
    let stream, room, claimed = false;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: 10 },
        audio: false,
        preferCurrentTab: true,
      });
      if (disposed.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const sdk = await import("livekit-client");
      const credentials = await monitorApi({
        action: "share",
        sessionId,
        consent: true,
        recording: false,
      });
      claimed = true;
      if (disposed.current) {
        stream.getTracks().forEach((t) => t.stop());
        await monitorApi({ action: "stop", sessionId }).catch(() => {});
        return;
      }
      room = new sdk.Room({ adaptiveStream: true, dynacast: true });
      media.current = { stream, room, sessionId };
      await room.connect(credentials.url, credentials.token, {
        autoSubscribe: false,
      });
      if (disposed.current || media.current?.room !== room) {
        room.disconnect();
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const track = new sdk.LocalVideoTrack(
        stream.getVideoTracks()[0],
        undefined,
        true,
      );
      track.mediaStreamTrack.addEventListener("ended", () => stop(), {
        once: true,
      });
      room.on(sdk.RoomEvent.Disconnected, () => {
        if (media.current?.room === room) stop();
      });
      await room.localParticipant.publishTrack(track, {
        source: sdk.Track.Source.ScreenShare,
      });
      await monitorApi({ action: "published", sessionId });
      if (disposed.current) {
        await stop();
        return;
      }
      setSharing(true);
    } catch (e) {
      stream?.getTracks().forEach((t) => t.stop());
      room?.disconnect();
      await stop();
      if (sessionId && !media.current)
        await monitorApi({ action: claimed ? "stop" : "decline", sessionId }).catch(() => {});
      if (!disposed.current) setPulse((current) =>
        current?.session?.id === sessionId ? { ...current, session: null } : current,
      );
      if (!disposed.current)
        setError(
          e.name === "NotAllowedError"
            ? "Sharing cancelled. You can keep playing."
            : e.message,
        );
    } finally {
      capturePending.current = false;
      if (!disposed.current) setBusy(false);
    }
  }
  async function decline() {
    if (busy || pulse?.session?.state !== "REQUESTED") return;
    const sessionId = pulse.session.id;
    setBusy(true);
    try {
      await monitorApi({ action: "decline", sessionId });
      setPulse((current) => current?.session?.id === sessionId
        ? { ...current, session: null } : current);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {(screen === "dashboard" || sharing) && <div className="monitor-player-tools">
        {screen === "dashboard" && <button
          type="button"
          className="lab-tool"
          onClick={() => setCrew(true)}
        >
          <Users size={18} /> Crew
        </button>}
        {sharing && (
          <span role="status">
            <MonitorUp size={16} /> Sharing game tab ·{" "}
            {pulse?.session?.recording && <span>Recording (earlier session) · </span>}
            {pulse?.viewers?.length
              ? pulse.viewers.join(", ")
              : "Waiting for staff"}{" "}
            <button className="lab-tool" onClick={stop}>
              <Square size={14} /> Stop sharing
            </button>
          </span>
        )}
      </div>}
      {!sharing && pulse?.session?.state === "REQUESTED" && (
        <section className="monitor-notice" aria-label="Screen-sharing request" role="status">
          <p>
            {pulse.session.requestedName || "Your CC or MC"} would like to view your gameplay live.
            Share your game tab to let them watch. Your camera and microphone stay off; no recording is started.
          </p>
          <button type="button" className="lab-tool" disabled={busy} onClick={share}>
            <MonitorUp size={18} />{busy ? "Connecting…" : "Share game tab"}
          </button>
          <button type="button" className="lab-tool" disabled={busy} onClick={decline}>
            Not now
          </button>
        </section>
      )}
      {error && (
        <div className="monitor-notice" role="status">
          {error}
          <button className="lab-tool" onClick={() => setError("")}>
            Dismiss
          </button>
        </div>
      )}
      {crew && (
        <FoundationPanel title="Your crew" onClose={() => setCrew(false)}>
          <CrewStatus
            onBuild={() => {
              setCrew(false);
              setBuild(true);
            }}
          />
        </FoundationPanel>
      )}
      {build && (
        <FoundationPanel
          title="Published team build"
          onClose={() => setBuild(false)}
        >
          <CrewTeamBuild
            teamId={user.teamId}
            level={current.current.level || 1}
          />
        </FoundationPanel>
      )}
    </>
  );
}
