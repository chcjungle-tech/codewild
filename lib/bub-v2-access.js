import { models } from "./db.js";
import { cohortOf, permitted } from "./access-scope.js";
import { v2Require as need } from "./bub-v2-policy.js";

// Recheck persisted authority for every V2 operation without migrating V1 data.
export async function bubV2Identity(actor, session = null, write = false) {
  need(actor?._id, "Please sign in.", 401);
  const user = await models.User.findOne({ _id: actor._id, active: { $ne: false } }).session(session).lean();
  need(user && user.role === actor.role && cohortOf(user) === cohortOf(actor) &&
    (user.authVersion ?? 1) === (actor.authVersion ?? 1), "Current account access is required.", 401);
  need(["CENTRE_COMMAND", "MISSION_COMMANDER", "GAMER"].includes(user.role), "This account cannot access Version 2.", 403);
  const credential = await models.Credential.findById(user._id).select("mustChangePassword").session(session).lean();
  need(!actor.mustChangePassword && (!credential || credential.mustChangePassword === false),
    "Set your permanent password before using Version 2.", 403);
  if (write) need(user.role === "CENTRE_COMMAND" && permitted(user, "game:write"), "Only CC with game access can prepare Version 2.", 403);
  else if (user.role !== "GAMER") need(permitted(user, "reports:read"), "Version 2 accounts are outside your report permissions.", 403);
  return user;
}
