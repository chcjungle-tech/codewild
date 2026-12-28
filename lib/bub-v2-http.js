import { boundedJson } from "./request-body.js";
import { allowedWriteOrigin } from "./request-origin.js";
import { bubV2Action, bubV2Snapshot, bubV2PreparationOptions, bubV2Inbox } from "./bub-v2-foundation.js";
import { v2Require as need } from "./bub-v2-policy.js";
import { randomBytes } from "node:crypto";
import { bubV2GroupNamePreview } from "./bub-v2-team-roster.js";
import { bubV2SessionRoster } from "./bub-v2-session-roster.js";

const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};
export function createBubV2Handler(authenticate) {
  return async request => {
    try {
      if (request.method !== "GET" && request.method !== "POST")
        return Response.json({ error: "Method not allowed." }, { status: 405, headers: { ...headers, Allow: "GET, POST" } });
      if (request.method === "POST")
        need(allowedWriteOrigin(request), "Cross-origin commands denied.", 403);
      const user = await authenticate();
      need(user, "Please sign in.", 401);
      const supplied = (request.headers.get("cookie") || "").split(";").map(value => value.trim()).find(value => value.startsWith("vow_v2_daily_device="))?.slice("vow_v2_daily_device=".length);
      const token = supplied && /^[a-f0-9]{64}$/.test(supplied) ? supplied : randomBytes(32).toString("hex");
      const context = { dailySessionToken: token }, responseHeaders = { ...headers };
      if (token !== supplied) responseHeaders["Set-Cookie"] = `vow_v2_daily_device=${token}; Path=/; HttpOnly; SameSite=Strict${new URL(request.url).protocol === "https:" ? "; Secure" : ""}`;
      if (request.method === "GET") {
        const params = new URL(request.url).searchParams;
        need(params.getAll("runId").length <= 1, "Supply one programme selector.");
        if (params.has("view")) {
          if(params.get('view')==='inbox'){
            need(params.size===2&&params.getAll('view').length===1&&params.has('runId'),'Choose one session for the inbox.');
            return Response.json(await bubV2Inbox(user,params.get('runId'),new Date(),context),{headers:responseHeaders});
          }
          if(params.get("view")==="roster"){
            need(params.size===2&&params.getAll("view").length===1&&params.has("runId"),"Choose one session to manage teams and MCs.");
            return Response.json(await bubV2SessionRoster(user,params.get("runId")),{headers:responseHeaders});
          }
          if (params.get("view") === "group-names") {
            need(params.size === 2 && params.getAll("view").length === 1 && params.has("runId"), "Choose one session for team name review.");
            return Response.json(await bubV2GroupNamePreview(user, params.get("runId")), { headers: responseHeaders });
          }
          need(params.size === 1 && params.get("view") === "setup", "Choose a supported Version 2 view.");
          return Response.json(await bubV2PreparationOptions(user), { headers: responseHeaders });
        }
        return Response.json(await bubV2Snapshot(user, Object.fromEntries(params), new Date(), context), { headers: responseHeaders });
      }
      const value = await boundedJson(request, 1048576);
      need(value && typeof value === "object" && !Array.isArray(value), "Supply a JSON object.");
      const { action, ...body } = value;
      return Response.json(await bubV2Action(user, action, body, new Date(), context), { headers: responseHeaders });
    } catch (error) {
      const status = error instanceof SyntaxError ? 400 : error.status || 503;
      return Response.json({ error: status === 400 && error instanceof SyntaxError
        ? "Supply valid JSON." : error.status ? error.message : "Version 2 is unavailable. Please retry." },
      { status, headers });
    }
  };
}
