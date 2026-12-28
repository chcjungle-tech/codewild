import { collegeRedirect } from "@/lib/college-redirect.js";
import { collegePage } from "@/lib/college-request.js";
import { tenancyEnabled, collegeContext } from "@/lib/college-context.js";
import { notFound } from "next/navigation";
import { currentUser, demoEnabled } from "@/lib/auth.js";
import { navigation, prefix } from "@/lib/catalog.js";
import WorkspaceShell from "@/components/WorkspaceShell";
import { publicPlayer } from "@/lib/player-stage.js";
import { headers } from "next/headers";
import { collegePathHeader,collegeRequestPathHeader } from "@/lib/college-routing.js";
import {v2PlayerHome} from '@/lib/player-entry.js';
import VowWelcome from '@/components/VowWelcome';

export const dynamic = "force-dynamic";
async function renderWorkspaceLayout({ children, params }, college) {
  const { workspace } = await params;
  const role = Object.keys(navigation).find(
    (value) => prefix(value) === workspace,
  );
  if (!role) notFound();
  // Missing/expired college context renders the college sign-in guidance below.
  // It is not a reason to move a player or MC into the separate CMS portal.
  const user = tenancyEnabled() && !college ? null : await currentUser();
  const globalWorkspace = collegeContext()?.globalCC || null;
  if (user?.role === "CENTRE_COMMAND" && tenancyEnabled() && !globalWorkspace)
    await collegeRedirect("/platform");
  if (user && user.role !== role)
    await collegeRedirect(`/${prefix(user.role)}/dashboard`);
  const v2Entry=await v2PlayerHome(user);
  const incoming=await headers(),requested=incoming.get(collegeRequestPathHeader);
  if(role==='GAMER'&&tenancyEnabled()&&!college&&!user&&requested?.split('?')[0]==='/gamer/dashboard')return <VowWelcome/>;
  if(v2Entry&&requested){const target=new URL(requested,'http://vow.local');if(target.pathname.endsWith('/gamer/dashboard')&&target.searchParams.get('journey')!=='v1')await collegeRedirect(v2Entry);}
  return (
    <WorkspaceShell
      college={
        college
          ? { id: college._id, name: college.name, slug: college.slug }
          : null
      }
      collegePortal={
        college
          ? {
              slug: college.slug,
              pathBased: incoming.get(collegePathHeader) === "1",
            }
          : null
      }
      tenancy={Boolean(globalWorkspace) || tenancyEnabled()}
      globalWorkspace={globalWorkspace}
      workspace={workspace}
      initialUser={
        user ? JSON.parse(JSON.stringify(await publicPlayer(user))) : null
      }
      initialTime={new Date().toISOString()}
      demo={demoEnabled()}
    >
      {children}
    </WorkspaceShell>
  );
}

export default function WorkspaceLayout(props) {
  return collegePage((college) => renderWorkspaceLayout(props, college));
}
