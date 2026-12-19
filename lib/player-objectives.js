import { connect, models } from "./db.js";
import { completionBased, flightProgress } from "./flight-progression.js";
import { objectiveJourney, levelObjectives } from "./level-objectives.js";
import { scheduledBaseline } from "./day-one-policy.js";
import { originalLevelOneObjective } from "./original-level-one.js";

export async function playerObjectives(user) {
  if (!user || user.role !== "GAMER" || user.active === false) throw new Error("Player access required");
  await connect();
  const cohortId = user.cohortId || "alpha", own = {cohortId,userId:user._id};
  const [release, original, attempts, levels, program] = await Promise.all([
    models.WeekOneRelease.findById(cohortId).lean(),
    models.DayOneRecord.findOne(own).lean(),
    models.WeekOneAttempt.find(own).lean(),
    models.WeekOneLevel.find(own).lean(),
    models.WeekOneProgram.findById(cohortId).lean(),
  ]);
  if (!completionBased(program?.data)) {
    const progress = (release?.days || []).map(day => ({
      day: day.day,
      available: ["OPEN", "CLOSED"].includes(day.state),
      completed: day.day === 1 ? original?.data.verification?.status === "VERIFIED" :
        Boolean(levels.find(level => level.day === day.day)?.data.automatic?.completed),
    }));
    const objectives = levelObjectives.map(objective => objective.day === 1 &&
      scheduledBaseline(original?.data.config || release?.days?.[0]?.content)
        ? originalLevelOneObjective : objective);
    return objectiveJourney(progress, { staffReleased: true, objectives });
  }
  return objectiveJourney(flightProgress(release?.days || [], original?.data, attempts, levels));
}
