// Optional onboarding can be reopened explicitly. Remember a dismissal across
// workspace page loads without changing attendance or character requirements.
export function uiPromptDismissed(key) {
  try { return Boolean(key && typeof window !== "undefined" && sessionStorage.getItem(key) === "1"); }
  catch { return false; }
}
export function dismissUiPrompt(key) {
  try { if (key) sessionStorage.setItem(key, "1"); } catch { /* Storage may be disabled. */ }
}
export function clearUiPrompt(key) {
  try { if (key) sessionStorage.removeItem(key); } catch { /* Storage may be disabled. */ }
}
