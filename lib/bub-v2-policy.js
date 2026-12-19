// Product Version 2 is independent of older policy names containing "v2".
export const BUB_V2_PROGRAMME = "codewild-bub-v2";
export const BUB_V2_WORKFLOW = "bub-v2-day1-240m-v1";
export const BUB_V2_ENERGY = "bub-v2-week1-energy-fixed5-v1";
export const BUB_V2_CREDITS = "bub-v2-question-credits-v1";
export const BUB_V2_GENRES = Object.freeze([
  Object.freeze({ id: "genre-1", name: "Automobiles" }),
  Object.freeze({ id: "genre-2", name: "Nature" }),
  Object.freeze({ id: "genre-3", name: "Economics" }),
  Object.freeze({ id: "genre-4", name: "Space" }),
]);
export const BUB_V2_POLICIES = Object.freeze({
  workflow: BUB_V2_WORKFLOW,
  energy: BUB_V2_ENERGY,
  questionCredits: BUB_V2_CREDITS,
});
export const BUB_V2_OPENING_ENERGY = 5;
export const BUB_V2_OPENING_CREDITS = 500;
export const BUB_V2_COMPETITION_STAKE = 30;
export const BUB_V2_GOOD_QUESTION_AWARD = 50;
export const BUB_V2_SCENARIOS_PER_GENRE = 3;

export function v2Require(condition, message, status = 400) {
  if (!condition) throw Object.assign(new Error(message), { status });
}

// Only persisted enrolment/run records select a version. Legacy records default
// to Version 1; an unknown explicit selector fails instead of choosing a policy.
export function programmeVersion(record) {
  if (!record || (record.programmeId == null && record.programmeVersion == null)) return 1;
  if (record.programmeVersion === 1 && record.programmeId !== BUB_V2_PROGRAMME) return 1;
  v2Require(
    record.programmeId === BUB_V2_PROGRAMME && record.programmeVersion === 2 &&
      record.policies?.workflow === BUB_V2_WORKFLOW &&
      record.policies?.energy === BUB_V2_ENERGY &&
      record.policies?.questionCredits === BUB_V2_CREDITS,
    "This programme has an unsupported saved version or policy.", 409,
  );
  return 2;
}

export function v2Capabilities() {
  return {
    dayReleaseEnabled: true,
    baselineEnabled: true,
    forestEnabled: true,
    dailyFiveEnabled: true,
    questEnabled: true, completionEnabled: true,
    energy: { openingBalance: 5, week: 1, fixed: true, spendingEnabled: false },
    questionCredits: {
      openingBalance: 500, owner: "GROUP", spendingEnabled: true,
      rewardsEnabled: true, refundsEnabled: false,
      stake: BUB_V2_COMPETITION_STAKE, goodQuestionAward: BUB_V2_GOOD_QUESTION_AWARD,
      reason: "30-credit competition stakes and +50 Good awards stay in this V2 run; ordinary help is free. Correction debt blocks spending until repaid.",
    },
  };
}
