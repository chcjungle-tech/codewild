import './inbox.css';
import './stage-progress.css';
import { cookies } from "next/headers";
import { collegePage } from "@/lib/college-request.js";
import { collegeContext, runWithCollege } from "@/lib/college-context.js";
import { globalCCPageContext } from "@/lib/global-cc-page-context.js";
import { globalCCPath } from "@/lib/global-cc-path.js";
import { collegePortalHref } from "@/lib/college-portal-path.js";
import { bubV2SessionUser } from "@/lib/bub-v2-session.js";
import { bubV2Snapshot } from "@/lib/bub-v2-foundation.js";
import { permitted } from "@/lib/access-scope.js";
import { prefix } from "@/lib/catalog.js";
import BubV2Workspace from "@/components/BubV2Workspace";
import BubV2PcGate from "@/components/BubV2PcGate";
import { models } from "@/lib/db.js";
import { avatarFor, avatarImage } from "@/lib/avatar.js";
import "@/app/platform/platform.css";
import "./workspace.css";
import "../player-prototype/prototype.css";
import "./player-journey.css";
import "./player-activities.css";
import "./player-polish.css";
import "./player-game.css";
import "./player-boarding.css";
import "./player-fieldwork.css";
import "./advance-release.css";
import "../forest-prototype/forest.css";
import "./player-forest.css";
import "./player-forest-chapters.css";
import "./player-forest-polish.css";
import "./player-forest-lobby.css";
import "./player-forest-map.css";
import "./player-game-dialogs.css";
import "./player-team-camp.css";
import './mc-demo.css';
import './player-eod.css';

export const dynamic = "force-dynamic";

async function renderDayOne() {
  const context = collegeContext();
  const user = context?.globalCCUser || await bubV2SessionUser((await cookies()).get("codewild_session")?.value || "");
  const portal = context?.college?.slug ? { slug: context.college.slug, pathBased: true } : null;
  if (!user || !["GAMER", "MISSION_COMMANDER", "CENTRE_COMMAND"].includes(user.role))
    return <main className="bubv2 bubv2-signin"><h1>Sign in to your VOW workspace.</h1><p>Use your college sign-in or open Version 2 from your selected CC college workspace.</p><a href={collegePortalHref("/gamer/dashboard", portal)}>Open college sign-in</a><a href="/platform">Open CC sign-in</a></main>;
  let initialList = [], initialError = "", cohortName = context?.globalCC?.cohortName || "";
  try { initialList = (await bubV2Snapshot(user)).programmes;
    if (!cohortName) cohortName = (await models.Cohort.findById(user.cohortId || "alpha").select("name").lean())?.name || "Your cohort";
  }
  catch (error) { initialError = error.status ? error.message : "Unable to load Version 2. Please refresh."; }
  const global = context?.globalCC;
  const content = <BubV2Workspace user={{ _id: user._id, name: user.name, role: user.role, cohortId: user.cohortId,
    ...(user.role==="GAMER"&&user.avatar?{avatarPortrait:avatarImage(avatarFor(user))}:{}) }}
    workspace={{ college: context?.college ? { id: context.college._id, name: context.college.name, slug: context.college.slug, status: context.college.status } : null,
      cohort: { id: user.cohortId || "alpha", name: cohortName || "Your cohort" }, portal, globalCC: context?.globalCC || null }}
    initialList={initialList} initialError={initialError} collegeId={context?.college?._id}
    endpoint={global ? `/api/cc-workspace/${encodeURIComponent(global.collegeId)}/${encodeURIComponent(global.cohortId)}/v2/bub/day1` : "/api/v2/bub/day1"}
    canPrepare={user.role === "CENTRE_COMMAND" && permitted(user, "game:write") && !initialError}
    returnHref={global ? globalCCPath(global.collegeId, global.cohortId) : collegePortalHref(`/${prefix(user.role)}/dashboard${user.role==='GAMER'?'?journey=v1':''}`, portal)} />;
  return user.role === "GAMER" ? <BubV2PcGate>{content}</BubV2PcGate> : content;
}

export default async function Page({ searchParams }) {
  const query = await searchParams;
  if (query.collegeId || query.cohortId) {
    if (typeof query.collegeId !== "string" || typeof query.cohortId !== "string")
      return <main className="bubv2-signin"><h1>Choose a college and cohort in CMS.</h1><a href="/platform">Return to CMS</a></main>;
    const context = await globalCCPageContext(query.collegeId, query.cohortId);
    if (!context) return <main className="bubv2-signin"><h1>Your CC session needs verification.</h1><a href="/platform">Return to CMS</a></main>;
    return runWithCollege(context, renderDayOne);
  }
  return collegePage(renderDayOne);
}
