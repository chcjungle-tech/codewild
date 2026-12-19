// Presentation fixtures only. This module does not read or write learning records.
export const PROTOTYPE_STORAGE = "vow-v2-player-p1";
export const prototypeStops = [
  { id: "checkin", title: "Arrival pad", short: "Check-in", icon: "MapPin", x: 12, y: 78, action: "Check in · demo", intro: "Every expedition starts with showing up." },
  { id: "handbook", title: "Your field handbook", short: "Handbook", icon: "BookOpen", x: 27, y: 64, action: "Acknowledge handbook", intro: "A few ground rules before we leave base camp." },
  { id: "sod", title: "A message from base", short: "SOD", icon: "Radio", x: 17, y: 43, action: "Acknowledge SOD", intro: "Read your Start of Day briefing. Know the mission before you fly." },
  { id: "routes", title: "Choose your research route", short: "Your route", icon: "Compass", x: 34, y: 25, action: "Continue to mission", intro: "Seven random genres. One route that sparks your curiosity." },
  { id: "mission", title: "Ready for take-off?", short: "Mission", icon: "Flag", x: 49, y: 42, action: "Start discovery · demo", intro: "Your question is ready. Your 90 minutes begin only when you press Start." },
  { id: "discovery", title: "Independent discovery", short: "Discovery", icon: "Search", x: 44, y: 66, action: "Submit discovery · demo", intro: "Investigate, challenge the answers and explain what you found." },
  { id: "break", title: "The rest clearing", short: "Break", icon: "Coffee", x: 62, y: 80, action: "Preview after the break", intro: "Step away. Stretch. Your next destination can wait ten minutes." },
  { id: "forest", title: "Knowledge Forest", short: "Forest", icon: "Trees", x: 78, y: 63, action: "Finish Forest preview", intro: "Explore Network and Cache. Connect the dots in your own words." },
  { id: "examples", title: "See the thinking", short: "Practice", icon: "Lightbulb", x: 69, y: 40, action: "Continue to Daily Five", intro: "Two worked examples show how to reason through a problem. Practice, without a score." },
  { id: "daily", title: "Your Daily Five", short: "Daily Five", icon: "ListChecks", x: 83, y: 23, action: "Submit Daily Five · demo", intro: "Five questions. Your own thinking. One focused answer session." },
  { id: "eod", title: "Back to base camp", short: "EOD", icon: "Tent", x: 91, y: 10, action: "Submit EOD · demo", intro: "Take a moment to reflect on the ground you covered today." },
];

export const demoGenres = ["Travel", "Food", "Gaming", "Fitness", "Space", "Social Media", "Sustainability"];
export const demoQuestions = ["Plan a weekend adventure", "Balance different interests", "Find a better backup plan"];
export const emptyPrototype = () => ({ scene: "journey", stop: 0, completed: [], genre: "", question: "", genreLocked: false, questionLocked: false, startedAt: null, draft: "", eod: "", answers: ["", "", "", "", ""] });

export function restorePrototype(value) {
  const initial = emptyPrototype();
  if (!value || typeof value !== "object") return initial;
  return { ...initial,
    scene: ["journey", "week", "day"].includes(value.scene) ? value.scene : "journey",
    stop: Number.isInteger(value.stop) && value.stop >= 0 && value.stop < prototypeStops.length ? value.stop : 0,
    completed: [...new Set(Array.isArray(value.completed) ? value.completed.filter(id => prototypeStops.some(stop => stop.id === id)) : [])],
    genre: demoGenres.includes(value.genre) ? value.genre : "",
    question: demoQuestions.includes(value.question) ? value.question : "",
    genreLocked: Boolean(value.genreLocked && demoGenres.includes(value.genre)),
    questionLocked: Boolean(value.questionLocked && value.genreLocked && demoGenres.includes(value.genre) && demoQuestions.includes(value.question)),
    startedAt: Number.isFinite(value.startedAt) && value.startedAt > 0 ? value.startedAt : null,
    draft: typeof value.draft === "string" ? value.draft.slice(0,6000) : "",
    eod: typeof value.eod === "string" ? value.eod.slice(0,2000) : "",
    answers: Array.isArray(value.answers) && value.answers.length === 5 ? value.answers.map(answer => typeof answer === "string" ? answer.slice(0,500) : "") : initial.answers,
  };
}

export function prototypeTimer(startedAt, now) {
  if (!startedAt) return "90:00";
  const remaining = Math.max(0,Math.ceil((startedAt + 90*60000 - now)/1000));
  return `${Math.floor(remaining/60).toString().padStart(2,"0")}:${(remaining%60).toString().padStart(2,"0")}`;
}
