import { cookies } from "next/headers";
import { collegeRoute } from "@/lib/college-request.js";
import { collegeContext } from "@/lib/college-context.js";
import { bubV2SessionUser } from "@/lib/bub-v2-session.js";
import { createBubV2Handler } from "@/lib/bub-v2-http.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const handle = createBubV2Handler(async () => {
  if (collegeContext()?.globalCCUser) return collegeContext().globalCCUser;
  return bubV2SessionUser((await cookies()).get("codewild_session")?.value || "");
});

export const GET = collegeRoute(handle);
export const POST = collegeRoute(handle);
