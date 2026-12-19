import { prefix } from "./catalog.js";
import { collegePortalHref } from "./college-portal-path.js";
import { globalCCPath } from "./global-cc-path.js";
import { workspaceNavigation } from "./workspace-navigation.js";

export function v2WorkspaceLinks(role, workspace = {}) {
  const global = workspace.globalCC;
  const destination = path => global
    ? globalCCPath(global.collegeId, global.cohortId, path)
    : collegePortalHref(`/${prefix(role)}/${path}`, workspace.portal);
  return [
    ...workspaceNavigation(role, { includeManagement: role !== "GAMER" }).map(([code, path, label, icon]) => ({ code, label, icon, href: destination(path), active: false })),
    { code: "V2", label: "Version 2 · Day 1", icon: "Compass", active: true,
      href: global ? v2GlobalDayHref(global.collegeId, global.cohortId) : collegePortalHref("/bub-v2/day1", workspace.portal) },
  ];
}

export function v2GlobalDayHref(collegeId, cohortId) {
  return `/bub-v2/day1?${new URLSearchParams({ collegeId, cohortId })}`;
}
