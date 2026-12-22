import { BUB_V2_GENRES, v2Require as need } from "./bub-v2-policy.js";
import { scheduleInstant } from "./day-one-setup.js";
import {V2_DEFAULT_GAMER_CODE} from "./bub-v2-gamer-code.js";
import {V2_DEFAULT_ANNOUNCEMENT} from "./bub-v2-announcement.js";

export const V2_PREDEFINED_DISCOVERY = "PREDEFINED_7";
export const V2_CUSTOM_DISCOVERY = "CUSTOM_12";
export function v2DiscoverySource(content) {
  if (content.discoverySource) return content.discoverySource;
  // Preserve already approved legacy packs. Incomplete older drafts can use
  // the predefined bank without deleting any CC-authored scenario content.
  return content.genres?.length === 4 && content.genres.every(genre => genre.scenarios?.length === 3 && genre.scenarios.every(row => row.title?.trim().length >= 3 && row.prompt?.trim().length >= 20)) ? V2_CUSTOM_DISCOVERY : V2_PREDEFINED_DISCOVERY;
}

export function v2ExactKeys(value, keys) {
  need(value && typeof value === "object" && !Array.isArray(value), "Supply a JSON object.");
  need(Object.keys(value).every(key => keys.includes(key)), "Unknown Day 1 field; saved versions and timestamps are server-controlled.");
}
export function v2Text(value, label, max, min = 0) {
  need(typeof value === "string" && value.trim().length >= min && value.length <= max,
    `${label} must contain ${min}-${max} characters.`);
  return value.trim();
}
export function blankV2Content({gamerCode=V2_DEFAULT_GAMER_CODE,sod=V2_DEFAULT_ANNOUNCEMENT}={}) {
  return {
    discoverySource: V2_PREDEFINED_DISCOVERY,
    schedule: { date: "", startTime: "", timeZone: "Asia/Kolkata" },
    handbook: { versionLabel: "VOW Day 1 - 2.0", gamerCode, bubChapter: "" },
    sod,
    genres: BUB_V2_GENRES.map(genre => ({ id: genre.id, scenarios: Array.from({ length: 3 }, (_, i) => ({
      id: `${genre.id}-scenario-${i + 1}`, title: "", prompt: "",
    })) })),
  };
}
export function normaliseV2Content(value) {
  v2ExactKeys(value, ["schedule", "handbook", "sod", "genres", "discoverySource"]);
  const discoverySource = v2DiscoverySource(value);
  need([V2_PREDEFINED_DISCOVERY,V2_CUSTOM_DISCOVERY].includes(discoverySource), "Choose predefined genres or the optional custom scenario pack.");
  v2ExactKeys(value.schedule, ["date", "startTime", "timeZone"]);
  v2ExactKeys(value.handbook, ["versionLabel", "gamerCode", "bubChapter"]);
  const schedule = {
    date: v2Text(value.schedule.date, "Class date", 10), startTime: v2Text(value.schedule.startTime, "Start time", 5),
    timeZone: v2Text(value.schedule.timeZone, "Time zone", 80, 1),
  };
  try { new Intl.DateTimeFormat("en", { timeZone: schedule.timeZone }).format(); }
  catch { need(false, "Choose a valid IANA time zone, such as Asia/Kolkata."); }
  const dateValue = Date.parse(`${schedule.date}T12:00:00Z`);
  need(!schedule.date || /^\d{4}-\d{2}-\d{2}$/.test(schedule.date) && Number.isFinite(dateValue) && new Date(dateValue).toISOString().slice(0, 10) === schedule.date, "Choose a valid class date.");
  need(!schedule.startTime || /^([01]\d|2[0-3]):[0-5]\d$/.test(schedule.startTime), "Choose a valid start time.");
  need(Array.isArray(value.genres) && value.genres.length === 4, "Retain all four genres and three scenarios per genre.");
  const genres = BUB_V2_GENRES.map(genre => {
    const input = value.genres.find(row => row?.id === genre.id);
    v2ExactKeys(input, ["id", "scenarios"]);
    need(Array.isArray(input.scenarios) && input.scenarios.length === 3, "Each retained genre needs exactly three scenario slots.");
    return { id: genre.id, scenarios: Array.from({ length: 3 }, (_, i) => {
      const id = `${genre.id}-scenario-${i + 1}`, scenario = input.scenarios.find(row => row?.id === id);
      v2ExactKeys(scenario, ["id", "title", "prompt"]);
      return { id, title: v2Text(scenario.title, "Scenario title", 120), prompt: v2Text(scenario.prompt, "Scenario prompt", 2000) };
    }) };
  });
  return {
    ...(value.discoverySource !== undefined ? { discoverySource } : {}), schedule, genres, sod: v2Text(value.sod, "SOD announcement", 4000),
    handbook: {
      versionLabel: v2Text(value.handbook.versionLabel, "Handbook version label", 100),
      gamerCode: v2Text(value.handbook.gamerCode, "Gamer Code", 8000),
      bubChapter: v2Text(value.handbook.bubChapter, "BUB chapter", 8000),
    },
  };
}
export function v2Schedule(content) {
  const { date, startTime, timeZone } = content.schedule;
  need(date && startTime, "Set the class date and start time.");
  let startAt;
  try { startAt = scheduleInstant(date, startTime, timeZone); }
  catch { need(false, "That class time does not exist in the selected time zone."); }
  return {
    ...content.schedule, startAt,
    endAt: new Date(Date.parse(startAt) + 240 * 60000).toISOString(),
    sodAvailableAt: new Date(Date.parse(startAt) + 35 * 60000).toISOString(),
  };
}
export function v2ContentReadiness(content) {
  const issues = [];
  try { v2Schedule(content); } catch (error) { issues.push(error.message); }
  if (!content.handbook.versionLabel) issues.push("Name the handbook version.");
  if (content.handbook.gamerCode.length < 20) issues.push("Write the permanent Gamer Code (at least 20 characters).");
  if (content.handbook.bubChapter.length < 20) issues.push("Write the Day 1 BUB chapter (at least 20 characters).");
  if (content.sod.length < 10) issues.push("Write the approved SOD announcement (at least 10 characters).");
  if (v2DiscoverySource(content) === V2_PREDEFINED_DISCOVERY) return issues;
  for (const genre of content.genres) for (const scenario of genre.scenarios)
    if (scenario.title.length < 3 || scenario.prompt.length < 20)
      issues.push(`Complete ${BUB_V2_GENRES.find(row => row.id === genre.id).name}, scenario ${scenario.id.at(-1)} (title 3+, prompt 20+ characters).`);
  for (const genre of content.genres)
    if (genre.scenarios.every(row => row.prompt.length >= 20) && new Set(genre.scenarios.map(row => row.prompt.toLowerCase())).size < 3)
      issues.push(`Use three distinct scenario prompts for ${BUB_V2_GENRES.find(row => row.id === genre.id).name}.`);
  return issues;
}
