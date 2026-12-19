import { blankV2Content } from "../lib/bub-v2-content-rules.js";

// Synthetic curriculum used only in disposable tests and local browser UAT.
export function v2ContentFixture(schedule = { date: "2026-12-17", startTime: "09:00", timeZone: "Asia/Kolkata" }) {
  const content = blankV2Content();
  content.discoverySource = "CUSTOM_12";
  content.schedule = schedule;
  content.handbook.gamerCode = "Synthetic Gamer Code: use your own account, respect others and ask for clarification when a rule is unclear.";
  content.handbook.bubChapter = "Synthetic BUB chapter: complete induction, work independently during discovery and submit your own findings. No baseline coaching.";
  content.sod = "Synthetic SOD: acknowledge this announcement, then return to My Missions. Discovery opens at class minute 45 after mission readiness.";
  for (const genre of content.genres) for (const [index, scenario] of genre.scenarios.entries()) {
    scenario.title = `Synthetic ${genre.id} scenario ${index + 1}`;
    scenario.prompt = `PRIVATE SCENARIO ${scenario.id}: investigate a fictional situation independently and explain your evidence and uncertainty.`;
  }
  return content;
}

export function v2ForestFixture() {
  return {
    networkPrompt: "PRIVATE FOREST NETWORK: independently explain how a network connects devices, using your own example and an uncertainty.",
    cachePrompt: "PRIVATE FOREST CACHE: independently investigate a cache and explain when reusing a stored result is helpful or stale.",
    connectionPrompt: "PRIVATE CONNECTION: explain how Network and Cache interact in an example, then state a limitation before group discussion.",
    discussionGuide: "DISCUSSION SECRET: compare the original explanations, clarify misconceptions and distinguish an original response from a supported revision.",
    fruits: [{ id: "fruit-synthetic", title: "Optional curiosity", text: "Synthetic optional exploration: investigate a new example if you have spare time. No seed award is configured." }],
  };
}

export function v2DailyFixture() {
  return {
    examples: [1, 2].map(i => ({ id: `example-${i}`, title: `Synthetic worked example ${i}`, prompt: `UNSCORED DEMO ${i}: investigate a distinct fictional teaching example.`, walkthrough: `UNSCORED WALKTHROUGH ${i}: demonstrate a reasoned approach, checks and limitations. This is not a Daily Five answer key.` })),
    questions: [1, 2, 3, 4, 5].map(i => ({ id: `daily-${i}`, prompt: `QUIZ PRIVATE PROMPT ${i}: explain the fictional concept in your own words.`, acceptedAnswers: [`PRIVATE_APPROVED_KEY_${i}`] })),
  };
}
