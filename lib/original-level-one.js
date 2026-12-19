// Version the original Day 1 workflow separately from historical flight runs.
export const ORIGINAL_LEVEL_ONE_WORKFLOW = "phase-one-original-level-one-v1";
export const originalLevelOne = program =>
  program?.levelOneWorkflow === ORIGINAL_LEVEL_ONE_WORKFLOW;

export const originalLevelOneObjective = {
  day: 1,
  title: "Discover · Independent baseline",
  goal: "Investigate one question independently before STORY or FIRE teaching.",
  learn: "Use an external AI conversation to investigate, verify and explain your findings. Your research establishes a private baseline, not a pass/fail result.",
  missions: [{
    title: "Discovery Research",
    steps: [
      "Clock in, read and acknowledge the published agenda, then choose one of four research genres.",
      "Acknowledge your question and choose Begin 90-minute baseline. Refreshing does not restart the timer.",
      "Investigate, verify and explain within your AI conversation. Submit one shareable conversation URL.",
      "CC verifies the link and records private external-AI and human ratings. Complete your EOD reflection and the released Showcase activities.",
    ],
  }],
  finish: "There is no second mission. MC or CC closes Day 1 after the scheduled window and explicitly opens prepared Day 2. Baseline marking may remain pending.",
};
