"use client";
import Link from "./WorkspaceLink";
import dynamic from "next/dynamic";
import { Radio, ShieldCheck, Radar } from "lucide-react";
import { programmeScreen } from "@/lib/workspace-navigation.js";
import { useWorkspace } from "./WorkspaceContext";
import { defaultPhaseTwoTrail } from "@/lib/academy-map.js";
import { Busy, Empty } from "./ui";
import WorkflowOverview from "./WorkflowOverview";
import ProgrammeObjectives from "./ProgrammeObjectives";
import PhaseTwoFieldGuidePage from "./PhaseTwoFieldGuidePage";
import PlayerObjectives from "./PlayerObjectives";
import { flightScreens } from "@/lib/flight-rules.js";
import FlightLockedPage from "./FlightLockedPage";
import QuestionQuest from "./QuestionQuest";
import GroupDiscussion from "./GroupDiscussion";

const GamerView = dynamic(() => import("./Views").then((m) => m.GamerView), {
  loading: () => <Busy label="Opening this page…" />,
});
const SkyFlightMap = dynamic(() => import("./SkyFlightMap"), {
  loading: () => <Busy label="Opening your flight…" />,
});
const CrashArrival = dynamic(() => import("./CrashArrival"), {
  loading: () => <Busy label="Arriving at camp…" />,
});
const StaffView = dynamic(() => import("./Views").then((m) => m.StaffView), {
  loading: () => <Busy label="Opening this page…" />,
});
const CodeLab = dynamic(() => import("./CodeLab"), {
  loading: () => <Busy label="Opening the workshop…" />,
});
const StaffTeamLab = dynamic(() => import("./StaffTeamLab.js"), {
  loading: () => <Busy label="Opening project reviews…" />,
});
const StaffCodeWorkspace = dynamic(() => import("./StaffCodeWorkspace.js"), {
  loading: () => <Busy label="Opening full-stack learning…" />,
});
const NotificationInbox = dynamic(() => import("./NotificationInbox"), {
  loading: () => <Busy label="Opening notifications…" />,
});
const CohortCalendar = dynamic(() => import("./CohortCalendar"), {
  loading: () => <Busy label="Opening calendar…" />,
});
const AttendanceRegister = dynamic(() => import("./AttendanceRegister"), {
  loading: () => <Busy label="Opening attendance…" />,
});
const PlayerMonitor = dynamic(() => import("./PlayerMonitor"), {
  loading: () => <Busy label="Opening player monitor…" />,
});
const TeamMessages = dynamic(() => import("./TeamMessages"), {
  loading: () => <Busy label="Opening team messages…" />,
});

export default function WorkspaceScreen(props) {
  const { user } = useWorkspace();
  return (
    <>
      {props.screen !== "question-quest" && <WorkspaceBody {...props} />}
      {user &&
        ["dashboard", "setup", "week-one-ask-mc", "question-quest"].includes(
          props.screen,
        ) && (
          <>
            <QuestionQuest
              key={`${user._id}:${user.cohortId}:${user.role}`}
              user={user}
            />
            <GroupDiscussion
              key={`discussion:${user._id}:${user.cohortId}:${user.role}`}
              user={user}
            />
          </>
        )}
    </>
  );
}
function WorkspaceBody({ screen, objectives, objectiveLevel, objectivePhase }) {
  const { data, user, act, clock, notify, error, refresh } = useWorkspace();
  // These staff tools load their own scoped data and do not need the game snapshot.
  if (user && user.role !== "GAMER") {
    if (screen === "messages")
      return <TeamMessages key={user._id} user={user} />;
    if (screen === "monitor") return <PlayerMonitor key={user._id} />;
    if (screen === "attendance") return <AttendanceRegister key={user._id} />;
    if (screen === "calendar") return <CohortCalendar key={user._id} />;
    if (screen === "ide")
      return <StaffCodeWorkspace key={user._id} user={user} notify={notify} />;
  }
  if (!data) {
    if (error)
      return (
        <Empty title="Your workspace couldn't be loaded">
          <p>{error}</p>
          <button className="btn" onClick={() => refresh(true)}>
            Try again
          </button>
        </Empty>
      );
    return null;
  }
  const role = user.role;
  if (
    data.story?.crashReady &&
    !["notifications", "week-one-ask-mc"].includes(screen)
  )
    return <CrashArrival act={act} />;
  if (data.story?.flight && !flightScreens.has(screen))
    return <FlightLockedPage />;
  if (
    data.story?.flight &&
    (screen === "dashboard" ||
      !flightScreens.has(screen) ||
      (!data.story.introComplete &&
        !["week-one-ask-mc", "notifications"].includes(screen)))
  )
    return <SkyFlightMap data={data} act={act} now={clock} />;
  if (role === "GAMER" && screen === "week-one-games")
    return <SkyFlightMap data={data} act={act} now={clock} />;
  if (screen === "objectives" && role === "GAMER" && objectivePhase === "1")
    return <PlayerObjectives key={user._id} levels={objectives || []} initialLevel={objectiveLevel} />;
  if (screen === "before-you-board" && role === "GAMER" && !data.story?.flight)
    return <PhaseTwoFieldGuidePage key={user._id} data={data} />;
  if (screen === "objectives" && role === "GAMER" && !data.story?.flight)
    return (
      <ProgrammeObjectives
        key={user._id}
        data={data}
        act={act}
        now={clock}
        initialLevel={objectiveLevel}
      />
    );
  if (screen === "objectives" && role === "GAMER")
    return (
      <PlayerObjectives
        key={user._id}
        levels={objectives || []}
        initialLevel={objectiveLevel}
      />
    );
  if (screen === "calendar") return <CohortCalendar key={user._id} />;
  if (screen === "attendance" && role !== "GAMER")
    return <AttendanceRegister key={user._id} />;
  const squad = data.teams.find((team) => team._id === user.teamId);
  const academyTrail = defaultPhaseTwoTrail(data) === "academy";
  const phaseTwoLevels = academyTrail
    ? data.academyMap || []
    : data.alumniMap || [];
  return (
    <>
      {!data.story?.flight &&
        ["dashboard", "setup", "week-one"].includes(screen) &&
        screen !== "dashboard" && <WorkflowOverview data={data} now={clock} />}
      {role === "GAMER" &&
        screen !== "dashboard" &&
        programmeScreen(screen) === null && (
          <div className="field-brief" aria-label="Expedition briefing">
            <span>
              <Radio size={13} /> {squad?.name || "Your expedition"}
            </span>
            <span>
              <ShieldCheck size={13} />{" "}
              {
                phaseTwoLevels.filter((entry) => entry.state === "CLEARED")
                  .length
              }
              {academyTrail
                ? " / 10 full-stack levels"
                : " /5 helicopter assemblies"}
            </span>
            <Link href="/gamer/dashboard">
              <Radar size={13} /> Return to map
            </Link>
          </div>
        )}
      {screen === "notifications" ? (
        <NotificationInbox />
      ) : screen === "ide" ? (
        role === "GAMER" ? (
          <CodeLab key={data.user._id} data={data} act={act} notify={notify} />
        ) : (
          <StaffCodeWorkspace user={user} notify={notify} />
        )
      ) : role === "GAMER" ? (
        <GamerView screen={screen} data={data} act={act} now={clock} />
      ) : (
        <StaffView screen={screen} data={data} act={act} now={clock} />
      )}
    </>
  );
}
