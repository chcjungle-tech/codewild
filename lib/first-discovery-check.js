export const claimVerdicts = ["SUPPORTED", "CHALLENGED", "UNCERTAIN"];
export const claimFindingWords = value => (String(value || "").match(/[\p{L}\p{N}]+/gu) || []).length;
export function claimCheckIssues(raw = {}) {
  const issues = {};
  if (typeof raw.claim !== "string" || raw.claim.trim().length < 20)
    issues.claim = "Choose one specific claim from your research, at least 20 characters.";
  let url;
  try { url = new URL(raw.source); } catch {}
  if (!url || url.protocol !== "https:" || url.username || url.password || !url.hostname.includes(".") || /^(?:localhost|127\.)/i.test(url.hostname) || /(^|\.)(chatgpt\.com|chat\.openai\.com|gemini\.google\.com|claude\.ai|copilot\.microsoft\.com|perplexity\.ai)$/i.test(url.hostname))
    issues.source = "Use an independent HTTPS source rather than another AI chat.";
  if (!claimVerdicts.includes(raw.verdict)) issues.verdict = "Choose supported, challenged or uncertain.";
  if (claimFindingWords(raw.finding) < 20)
    issues.finding = "Explain what you checked and what you trust in at least 20 words.";
  return issues;
}
export function claimCheckAnswers(raw, complete = false) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    throw Error("Record your claim check.");
  const result = {};
  for (const [key, max] of Object.entries({
    claim: 600,
    source: 2000,
    finding: 1200,
    verdict: 20,
  })) {
    const value = raw[key] ?? "";
    if (typeof value !== "string" || value.length > max)
      throw Error("Keep your claim check within the field limits.");
    result[key] = value.trim();
  }
  if (result.verdict && !claimVerdicts.includes(result.verdict))
    throw Error("Choose supported, challenged or uncertain.");
  if (complete) {
    const issues = claimCheckIssues(result);
    const first = Object.entries(issues)[0];
    if (first) throw Object.assign(Error(first[1]), { status: 400, field: first[0] });
  }
  return result;
}
export function completedClaimCheck(data, submission) {
  if (data.levelOne?.claimCheckRequired !== true) return true;
  const check = data.claimCheck;
  if (!check?.at || check.researchRevisionId !== submission?.id) return false;
  try {
    claimCheckAnswers(check, true);
    return true;
  } catch {
    return false;
  }
}
