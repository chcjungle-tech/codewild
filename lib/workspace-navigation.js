import { navigation, prefix } from "./catalog.js";
import { weekOneNavigation } from "./week-one-catalog.js";
import { programmeFlow } from "./programme-flow.js";

// Programme pages are additions to the existing workspace. Original URLs always
// retain their original meaning, including dashboard, setup and rewards.
export const programmeScreen = (screen) =>
  screen === "week-one"
    ? "dashboard"
    : screen?.startsWith("week-one-")
      ? screen.slice(9)
      : null;
export const programmePath = (role, screen = "dashboard") =>
  `/${prefix(role)}/${screen === "dashboard" ? "week-one" : `week-one-${screen}`}`;
export const workspaceNavigation = (role, { includeManagement = false, data } = {}) => {
  let entries = [
    ...navigation[role],
    ...(role === "GAMER" ? [["O1", "objectives", "Level objectives", "BookOpen"]] : []),
    ["W1", "week-one", "Week 1 & Recovery", "BookOpen"],
    ["C1", "calendar", "Calendar", "CalendarDays"],
    ...(role === "GAMER" ? [] : [["A1", "attendance", "Attendance", "CalendarDays"]]),
    ["N1", "notifications", "Notifications", "Bell"],
  ];
  if (role === "GAMER" && data && !data.story?.flight) {
    entries.push(["P1", "week-one-games", "Phase 1 · Flight levels", "Compass"]);
    const flow = programmeFlow(data);
    entries = entries.filter(entry => entry[1] !== "sprint-board").map(entry =>
      entry[1] === "objectives" ? [...entry.slice(0, 2), flow.trail === "legacy" ? (flow.hasSprints ? "Sprint objectives" : "Project objectives") : "Level objectives", entry[3]] : entry);
  }
  if (includeManagement && role !== "GAMER") {
    entries.splice(1, 0, [
      "CM",
      "college-management",
      role === "CENTRE_COMMAND" ? "Manage college" : "Manage players",
      "ShieldCheck",
    ]);
  }
  return entries;
};
export const isWorkspaceScreen = (role, screen) =>
  (["GAMER","MISSION_COMMANDER","CENTRE_COMMAND"].includes(role)&&screen==="question-quest") ||
  (["CENTRE_COMMAND", "MISSION_COMMANDER"].includes(role) && screen === "college-management") ||
  workspaceNavigation(role).some((entry) => entry[1] === screen);
export const validProgrammeScreen = (role, screen) =>
  weekOneNavigation[role]?.some(
    (entry) => entry[1] === programmeScreen(screen),
  );
export function legacyWorkspaceData(data) {
  const {
    weekOneEnergy,
    weekOneTrophies,
    dayOneEnergy,
    dayOneTrophies,
    ...user
  } = data.user;
  return { ...data, user };
}
