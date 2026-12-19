import { models, connect } from "./db.js";
import { collegeContext, tenancyEnabled } from "./college-context.js";
import { tokenClaims } from "./session-token.js";

// Use the existing signed session without currentUser()'s legacy reward
// migration side effect. Merely opening Version 2 must not rewrite Version 1.
export async function bubV2SessionUser(token) {
  const claims = tokenClaims(token);
  if (!claims) return null;
  if (tenancyEnabled()) {
    const college = collegeContext()?.college;
    if (!college || claims.collegeId !== college._id || claims.collegeRevision !== college.accessRevision) return null;
  }
  await connect();
  const user = await models.User.findOne({ _id: claims.sub, active: { $ne: false } }).lean();
  if (!user || (claims.accountVersion ?? 1) !== (user.authVersion ?? 1)) return null;
  if (tenancyEnabled() && user.role === "CENTRE_COMMAND") return null;
  return user;
}
